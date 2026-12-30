import * as THREE from 'three';

/**
 * What can be seen from where you are. A street in the Old Town hides nearly all of the rest of it,
 * and there's no sense in drawing what's behind the houses. The town is kept as a map of heights;
 * all round the camera, it's worked out how high the skyline stands at each distance, and if every one
 * of the highest points of a chunk of scenery is below what stands in front of it the chunk is left
 * out. As it's all tested against a height map, anything lower down in the chunk is behind the same wall.
 */
export interface HeightMap { x0: number; z0: number; w: number; h: number; cell: number; y: Float32Array }

/** Things you can see through, whatever their height: arches, lattice, a monument on four legs. */
export const openwork: { x: number; z: number; r: number }[] = [];

interface Seen { m: THREE.Object3D; pts: Float32Array; r: number; c: THREE.Vector3; last: number; was: boolean }

const SLACK = 0.7;
/** The skyline: this many ways round, at these distances. */
const WAYS = 1024;
const FAR = 400;
const step = (d: number) => (d < 63 ? 1.25 : 2.5);
const DIST: number[] = [];
for (let d = 3; d < FAR; d += step(d)) DIST.push(d);
const K = DIST.length, FINE = DIST.findIndex((d) => d >= 63);
const COS = Float32Array.from({ length: WAYS }, (_, i) => Math.cos((i / WAYS) * 2 * Math.PI)), SIN = Float32Array.from({ length: WAYS }, (_, i) => Math.sin((i / WAYS) * 2 * Math.PI));
/** How steeply you have to look up, from `eye`, to see over everything up to each distance. */
interface Skyline { eye: THREE.Vector3; rise: Float32Array }

export class Sight {
  private y: Float32Array;
  private things: Seen[] = [];
  private at = 0;
  private eye = new THREE.Vector3(1e9, 0, 0);
  private vel = new THREE.Vector3();
  on = true;

  constructor(private map: HeightMap, open: { x: number; z: number; r: number }[] = []) {
    const { w, h, y } = map, out = new Float32Array(w * h), src = y.slice();
    // things you can see through don't hide anything
    for (const o of open) {
      const i0 = Math.floor((o.x - map.x0) / map.cell), j0 = Math.floor((o.z - map.z0) / map.cell), n = Math.ceil(o.r / map.cell);
      for (let j = Math.max(0, j0 - n); j <= Math.min(h - 1, j0 + n); j++) for (let i = Math.max(0, i0 - n); i <= Math.min(w - 1, i0 + n); i++) if ((i - i0) ** 2 + (j - j0) ** 2 <= n * n) src[j * w + i] = -1e9;
    }
    // only as tall as the lowest bit of each spot and the ones round it, so a corner never hides what it only nearly hides
    const row = new Float32Array(w * h).fill(-1e9);
    for (let j = 0; j < h; j++) for (let i = 1; i < w - 1; i++) { const k = j * w + i; row[k] = Math.min(src[k - 1], src[k], src[k + 1]); }
    out.fill(-1e9);
    for (let j = 1; j < h - 1; j++) for (let i = 0; i < w; i++) { const k = j * w + i; out[k] = Math.min(row[k - w], row[k], row[k + w]); }
    this.y = out;
    this.map = { ...map, y: new Float32Array(0) };
  }

  /** Keep an eye on some scenery: sets `userData.unseen` on each. */
  watch(list: THREE.Object3D[]) {
    const v = new THREE.Vector3();
    for (const o of list) {
      const m = o as THREE.Mesh, p = m.geometry?.getAttribute('position');
      if (!p) continue;
      if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      m.updateMatrixWorld();
      const box = m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld), sx = box.max.x - box.min.x, sz = box.max.z - box.min.z;
      const cell = Math.max(4, Math.sqrt((sx * sz) / 220)), nx = Math.max(1, Math.ceil(sx / cell)), tops = new Map<number, number[]>();
      const put = (x: number, y: number, z: number) => {
        const k = Math.floor((z - box.min.z) / cell) * nx + Math.floor((x - box.min.x) / cell), had = tops.get(k);
        if (!had) tops.set(k, [x, y, z]);
        else if (y > had[1]) { had[0] = x; had[1] = y; had[2] = z; }
      };
      if (m.userData.trees) {
        // a field of pictures of trees: their feet and heights
        const a = m.geometry.getAttribute('iPos') as THREE.BufferAttribute;
        for (let i = 0; i < a.count; i++) put(a.getX(i), a.getY(i) + a.getW(i) * 17, a.getZ(i));
      } else {
        const ix = m.geometry.index, n = ix ? ix.count : p.count, t = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
        for (let i = 0; i < n; i += 3) {
          for (let k = 0; k < 3; k++) { t[k].fromBufferAttribute(p as THREE.BufferAttribute, ix ? ix.getX(i + k) : i + k).applyMatrix4(m.matrixWorld); put(t[k].x, t[k].y, t[k].z); }
          // and along any long edge, so a wide wall's middle counts as well as its ends
          for (let k = 0; k < 3; k++) {
            const a = t[k], b = t[(k + 1) % 3], L = Math.hypot(a.x - b.x, a.z - b.z), s = Math.min(24, Math.floor(L / cell));
            for (let q = 1; q <= s; q++) { v.lerpVectors(a, b, q / (s + 1)); put(v.x, v.y, v.z); }
          }
        }
      }
      const c = box.getCenter(new THREE.Vector3());
      this.things.push({ m, pts: Float32Array.from([...tops.values()].flat()), r: Math.hypot(sx, sz) / 2, c, last: 0, was: false });
    }
  }

  /** The same things made again, in the same places. */
  swap(was: THREE.Object3D[], now: THREE.Object3D[]) {
    const to = new Map(was.map((m, i) => [m, now[i]]));
    for (const t of this.things) t.m = to.get(t.m) ?? t.m;
  }

  private lines: Skyline[] = [0, 1, 2].map(() => ({ eye: new THREE.Vector3(), rise: new Float32Array(WAYS * K) }));
  /** How much of the next skyline is drawn. */
  private drawn = 0;

  private sweep(l: Skyline, from: number, to: number) {
    const { x0, z0, w, h, cell } = this.map, H = this.y, ey = l.eye.y + SLACK, a = (l.eye.x - x0) / cell, b = (l.eye.z - z0) / cell;
    for (let q = from; q < to; q++) {
      const ux = COS[q] / cell, uz = SIN[q] / cell;
      let top = -1e9;
      for (let k = 0, o = q * K; k < K; k++, o++) {
        const d = DIST[k], i = Math.floor(a + ux * d), j = Math.floor(b + uz * d);
        // off the edge of the map nothing's known to hide anything
        if (i >= 0 && j >= 0 && i < w && j < h) {
          const up = (H[j * w + i] - ey) / d;
          if (up > top) top = up;
        }
        l.rise[o] = top;
      }
    }
  }

  private under(l: Skyline, x: number, y: number, z: number) {
    const dx = x - l.eye.x, dz = z - l.eye.z, L = Math.hypot(dx, dz);
    if (L < 6) return false;
    const d = Math.min(L - 2.5, FAR - 3), k = d < 63 ? Math.floor((d - 3) / 1.25) : FINE + Math.floor((d - DIST[FINE]) / 2.5);
    const a = (Math.atan2(dz, dx) / (2 * Math.PI) + 1) * WAYS, i = Math.floor(a), up = (y - l.eye.y) / L, q = Math.max(0, k);
    return l.rise[(i % WAYS) * K + q] > up && l.rise[((i + 1) % WAYS) * K + q] > up;
  }

  /** Whether a spot's behind something, both from where the camera was just now and from where it'll soon be. */
  hides(x: number, y: number, z: number) {
    return this.under(this.lines[0], x, y, z) && this.under(this.lines[1], x, y, z);
  }

  /** Whether any of it can be seen over the latest skyline. */
  private look(t: Seen, cam: THREE.Vector3) {
    const d = Math.hypot(t.c.x - cam.x, t.c.z - cam.z);
    // right here, or too far off to be drawn anyway
    if (d < t.r + 8 || d > t.r + (t.m.userData.near || 1e9) + 10) return true;
    const p = t.pts, n = p.length / 3, l = this.lines[0];
    // whatever was in view last time most likely still is
    for (let k = 0; k < n; k++) {
      const i = ((t.last + k) % n) * 3;
      if (!this.under(l, p[i], p[i + 1] + 0.6, p[i + 2])) { t.last = i / 3; return true; }
    }
    return false;
  }

  private check(t: Seen, cam: THREE.Vector3, sure: boolean) {
    const hid = !this.look(t, cam);
    // it has to be behind something twice running, from here and from a bit further on
    t.m.userData.unseen = hid && (sure || t.was);
    t.was = hid;
  }

  /** A few of them each frame, or the lot if the camera's jumped (which it says). */
  update(cam: THREE.Vector3): boolean {
    const N = this.things.length;
    if (!this.on || !N) return false;
    const go = this.vel.copy(cam).sub(this.eye).length(), jump = go > 5, [now, , next] = this.lines;
    this.eye.copy(cam);
    if (jump) {
      now.eye.copy(cam).y += 0.5;
      this.sweep(now, 0, WAYS);
      this.lines[1].eye.copy(now.eye);
      this.lines[1].rise.set(now.rise);
      for (const t of this.things) this.check(t, cam, true);
      this.at = this.drawn = 0;
      return true;
    }
    // the faster the camera's going the oftener they all get another look
    const share = Math.min(0.125, go / 1.2 + 1 / 120);
    if (!this.drawn) {
      // drawn from where the camera will be while it's in use
      const ahead = 2 / share;
      next.eye.copy(cam).addScaledVector(this.vel, ahead).y = cam.y + Math.max(0, this.vel.y * ahead) + 0.5;
    }
    const to = Math.min(WAYS, this.drawn + Math.ceil(WAYS * share)), upto = Math.min(N, this.at + Math.ceil(N * share));
    this.sweep(next, this.drawn, to);
    this.drawn = to;
    for (; this.at < upto; this.at++) this.check(this.things[this.at], cam, false);
    if (to === WAYS && upto === N) {
      this.lines = [next, now, this.lines[1]];
      this.at = this.drawn = 0;
    }
    return false;
  }
}
