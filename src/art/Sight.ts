import * as THREE from 'three';

/**
 * What can be seen from where you are. A street in the Old Town hides nearly all of the rest of it,
 * and there's no sense in drawing what's behind the houses. The town is kept as a map of heights;
 * from the camera, lines are drawn to the highest points of each chunk of scenery, and if every one
 * of them runs into something taller on the way the chunk is left out. As it's all tested against a
 * height map, anything lower down in the chunk is behind the same wall.
 */
export interface HeightMap { x0: number; z0: number; w: number; h: number; cell: number; y: Float32Array }

/** Things you can see through, whatever their height: arches, lattice, a monument on four legs. */
export const openwork: { x: number; z: number; r: number }[] = [];

interface Seen { m: THREE.Object3D; pts: Float32Array; r: number; c: THREE.Vector3; last: number }

const SLACK = 0.7;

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
      this.things.push({ m, pts: Float32Array.from([...tops.values()].flat()), r: Math.hypot(sx, sz) / 2, c, last: 0 });
    }
  }

  /** The same things made again, in the same places. */
  swap(was: THREE.Object3D[], now: THREE.Object3D[]) {
    const to = new Map(was.map((m, i) => [m, now[i]]));
    for (const t of this.things) t.m = to.get(t.m) ?? t.m;
  }

  /** Whether there's a clear line from the eye to a spot. */
  clear(ex: number, ey: number, ez: number, x: number, y: number, z: number) {
    const { x0, z0, w, h, cell } = this.map, H = this.y;
    const dx = x - ex, dz = z - ez, L = Math.hypot(dx, dz);
    if (L < 6) return true;
    const ux = dx / L / cell, uz = dz / L / cell, slope = (y - ey) / L, a = (ex - x0) / cell, b = (ez - z0) / cell;
    for (let d = 3, step = 1.25; d < L - 2.5; d += step) {
      const i = Math.floor(a + ux * d), j = Math.floor(b + uz * d);
      if (i < 0 || j < 0 || i >= w || j >= h) {
        // off the edge of the map: nothing out there is known to hide anything, but the line may still come in
        if (d > 400) return true;
        continue;
      }
      if (H[j * w + i] > ey + slope * d + SLACK) return false;
      step = d > 120 ? 2.5 : 1.25;
    }
    return true;
  }

  private look(t: Seen, ex: number, ey: number, ez: number) {
    const d = Math.hypot(t.c.x - ex, t.c.z - ez);
    if (d < t.r + 8) return true;
    const p = t.pts, n = p.length / 3;
    // whatever was in view last time most likely still is
    for (let k = 0; k < n; k++) {
      const i = ((t.last + k * 7) % n) * 3;
      if (this.clear(ex, ey, ez, p[i], p[i + 1] + 0.6, p[i + 2])) { t.last = i / 3; return true; }
    }
    // 7 and the number of points may share a factor
    if (n % 7 === 0) for (let k = 0; k < n; k++) if (this.clear(ex, ey, ez, p[k * 3], p[k * 3 + 1] + 0.6, p[k * 3 + 2])) { t.last = k; return true; }
    return false;
  }

  /** A few of them each frame, or the lot if the camera's jumped (which it says). */
  update(cam: THREE.Vector3): boolean {
    if (!this.on || !this.things.length) return false;
    const jump = this.eye.distanceTo(cam) > 5;
    this.vel.copy(cam).sub(this.eye);
    if (jump) this.vel.setScalar(0);
    this.eye.copy(cam);
    // look from where the camera will be by the time they've all had a turn
    const N = this.things.length, turns = 10, m = jump ? N : Math.ceil(N / turns);
    const ex = cam.x + this.vel.x * turns * 0.75, ey = cam.y + Math.max(0, this.vel.y * turns * 0.75) + 0.5, ez = cam.z + this.vel.z * turns * 0.75;
    for (let i = 0; i < m; i++) {
      const t = this.things[(this.at = (this.at + 1) % N)];
      t.m.userData.unseen = !this.look(t, ex, ey, ez);
    }
    return jump;
  }
}
