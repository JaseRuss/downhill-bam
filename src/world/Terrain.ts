import * as THREE from 'three';
import { RAPIER, Physics, Entity } from '../core/Physics';
import { G } from '../ctx';
import { M } from '../art/Materials';
import { allLamps, falloff, Lamp, onLampOut } from '../season/Lamps';
import { Ground } from './Ground';
import { RAMP, S_MAX, S_MIN, curvature, flat, groundBase, halfRoad, kerbAt, overSea, profile, surface, toRoad } from './Road';

const DS = 0.5;
const CHUNK_ROWS = 40;
/** Columns of the grid across the street: this many each side of the crown, then these far out from each kerb. */
const ROAD_N = 10;
const OUT = [RAMP, 0.9, 1.5, 2.1, 2.8, 3.6, 4.5, 5.6, 7, 8.6, 10.4, 12.4, 14.6, 17, 19.8];
const LEFT_N = 12, RIGHT_N = OUT.length;
const COLS = LEFT_N + ROAD_N * 2 + 1 + RIGHT_N;

export interface Chunk {
  r0: number;
  r1: number;
  collider: RAPIER.Collider | null;
}

/**
 * The ground as far as the physics is concerned: a grid in road space whose columns follow the
 * kerbs, split into chunks with a trimesh collider each, so a crater only rebuilds the bit that
 * changed. What it looks like (kerbstones, setts, side streets) is Ground's job.
 */
export class Terrain implements Entity {
  kind = 'terrain';
  rows: number;
  cols = COLS;
  /** Across-street position of every grid point. */
  us: Float32Array;
  heights: Float32Array;
  /** The ground as laid, before anything landed on it; and without its camber and kerbs. */
  laid: Float32Array;
  base: Float32Array;
  /** Distance from the nearest kerb (negative on the carriageway). */
  kerb: Float32Array;
  xs: Float32Array;
  zs: Float32Array;
  /** How much a crater has blackened each point (1 = not at all). */
  soot: Float32Array;
  /** Lamplight on the street, per grid point (Christmas only). */
  glow: Float32Array | null = null;
  chunks: Chunk[] = [];
  body: RAPIER.RigidBody;
  look: Ground;
  private lastCrater = 0;

  constructor(scene: THREE.Scene, private physics: Physics) {
    this.rows = Math.floor((S_MAX - S_MIN) / DS) + 1;
    const n = this.rows * COLS;
    this.us = new Float32Array(n);
    this.heights = new Float32Array(n);
    this.xs = new Float32Array(n);
    this.zs = new Float32Array(n);
    this.soot = new Float32Array(n).fill(1);
    this.base = new Float32Array(n);
    this.kerb = new Float32Array(n);
    const v = new THREE.Vector3();
    for (let i = 0; i < this.rows; i++) {
      const s = S_MIN + i * DS, hw = halfRoad(s), k = curvature(s);
      // on the inside of a bend the grid must stop short of the centre of the curve, or it folds over
      const maxL = k > 1e-3 ? 0.82 / k : 99, maxR = k < -1e-3 ? -0.82 / k : 99;
      for (let j = 0; j < COLS; j++) {
        let u: number;
        if (j < LEFT_N) u = -Math.min(maxL + (LEFT_N - j) * 0.002, hw + OUT[LEFT_N - 1 - j]);
        else if (j <= LEFT_N + 2 * ROAD_N) u = (hw * (j - LEFT_N - ROAD_N)) / ROAD_N;
        else u = Math.min(maxR + j * 0.002, hw + OUT[j - LEFT_N - 2 * ROAD_N - 1]);
        flat(s, u, v);
        const p = i * COLS + j;
        this.us[p] = u;
        this.xs[p] = v.x;
        this.zs[p] = v.z;
        const d = (this.kerb[p] = kerbAt(s, u));
        this.base[p] = groundBase(s, u);
        this.heights[p] = this.base[p] + (overSea(s, u) ? 0 : profile(d, hw));
      }
    }
    this.laid = this.heights.slice();
    this.body = physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    for (let r0 = 0; r0 < this.rows - 1; r0 += CHUNK_ROWS) {
      const ch: Chunk = { r0, r1: Math.min(r0 + CHUNK_ROWS, this.rows - 1), collider: null };
      this.chunks.push(ch);
      this.rebuildCollider(ch);
    }
    this.look = new Ground(scene, this);
    for (const { pos, idx } of this.look.offRoute()) this.collide(pos, idx);
  }

  rowS(i: number) {
    return S_MIN + i * DS;
  }

  private collide(pos: Float32Array, idx: Uint32Array) {
    const desc = RAPIER.ColliderDesc.trimesh(pos, idx, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES)
      .setFriction(0.9)
      .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS)
      .setContactForceEventThreshold(90000);
    const c = this.physics.world.createCollider(desc, this.body);
    this.physics.register(c, this);
    c.clearShapeCache(); // the engine has its own copy
    return c;
  }

  private rebuildCollider(ch: Chunk) {
    if (ch.collider) {
      this.physics.unregister(ch.collider);
      this.physics.world.removeCollider(ch.collider, false);
    }
    const nr = ch.r1 - ch.r0 + 1, off = ch.r0 * COLS;
    const pos = new Float32Array(nr * COLS * 3);
    for (let i = 0; i < nr * COLS; i++) {
      pos[i * 3] = this.xs[off + i];
      pos[i * 3 + 1] = this.heights[off + i];
      pos[i * 3 + 2] = this.zs[off + i];
    }
    const idx = new Uint32Array((nr - 1) * (COLS - 1) * 6);
    let q = 0;
    for (let i = 0; i < nr - 1; i++) {
      for (let j = 0; j < COLS - 1; j++) {
        const a = i * COLS + j, b = a + 1, c = a + COLS, d = c + 1;
        idx[q++] = a; idx[q++] = b; idx[q++] = c;
        idx[q++] = b; idx[q++] = d; idx[q++] = c;
      }
    }
    ch.collider = this.collide(pos, idx);
  }

  /** Bake the light of every lamp on the course into the street. Call once they're all placed. */
  bakeLamps() {
    this.glow = new Float32Array(this.rows * COLS * 3);
    for (const l of allLamps()) this.shine(l, 1);
    this.look.relight();
    onLampOut((l) => {
      const [i0, i1] = this.shine(l, -1);
      this.look.relight(i0, i1);
    });
  }

  /** Add (or take away) one lamp's light. Returns the rows it reached. */
  private shine(l: Lamp, sign: 1 | -1): [number, number] {
    const { s, u } = toRoad(l.pos.x, l.pos.z);
    const R = l.radius;
    const i0 = Math.max(0, Math.floor((s - R - S_MIN) / DS)), i1 = Math.min(this.rows - 1, Math.ceil((s + R - S_MIN) / DS));
    const g = this.glow!;
    for (let i = i0; i <= i1; i++) {
      for (let j = 0; j < COLS; j++) {
        const k = i * COLS + j;
        if (Math.abs(this.us[k] - u) > R) continue;
        const f = falloff(l, l.pos.x - this.xs[k], l.pos.y - this.heights[k], l.pos.z - this.zs[k]) * sign;
        if (!f) continue;
        g[k * 3] += l.color.r * f;
        g[k * 3 + 1] += l.color.g * f;
        g[k * 3 + 2] += l.color.b * f;
      }
    }
    return [i0, i1];
  }

  /** Heavy things landing on the street dig a crater. */
  onForce(force: number, other: Entity | undefined, otherCol: RAPIER.Collider) {
    if (!G.armed || !other || other.kind === 'trolley' || other.kind === 'tourist') return;
    if (force < 140000) return;
    if (G.time - this.lastCrater < 0.12) return;
    this.lastCrater = G.time;
    const p = otherCol.translation();
    const r = Math.min(3.6, 0.7 + Math.sqrt(force / 140000) * 0.7);
    this.crater(p.x, p.z, r, r * 0.32);
  }

  crater(x: number, z: number, radius: number, depth: number, spawnCobbles = true) {
    const { s, u } = toRoad(x, z);
    const i0 = Math.max(0, Math.floor((s - radius * 1.3 - S_MIN) / DS));
    const i1 = Math.min(this.rows - 1, Math.ceil((s + radius * 1.3 - S_MIN) / DS));
    for (let i = i0; i <= i1; i++) {
      for (let j = 0; j < COLS; j++) {
        const k = i * COLS + j;
        const d = Math.hypot(this.rowS(i) - s, this.us[k] - u) / radius;
        if (d < 1) {
          this.heights[k] = Math.max(this.laid[k] - 2.5, this.heights[k] - depth * (1 - d * d));
          this.soot[k] = Math.min(this.soot[k], 0.45 + 0.4 * d);
        } else if (d < 1.3) {
          this.heights[k] += depth * 0.18 * (1 - (d - 1) / 0.3); // rim
        }
      }
    }
    for (const ch of this.chunks) if (ch.r1 >= i0 && ch.r0 <= i1) this.rebuildCollider(ch);
    this.look.dig(i0, i1);
    if (spawnCobbles && G.destruction) {
      const n = Math.min(14, Math.round(radius * 4));
      const y = this.heightAt(x, z), setts = surface(s) === 'setts';
      for (let k = 0; k < n; k++) {
        const a = Math.random() * Math.PI * 2, rr = Math.random() * radius * 0.7;
        const pos = new THREE.Vector3(x + Math.cos(a) * rr, y + 0.4, z + Math.sin(a) * rr);
        const vel = new THREE.Vector3(Math.cos(a) * (2 + Math.random() * 3), 4 + Math.random() * 5, Math.sin(a) * (2 + Math.random() * 3));
        const z0 = 0.75 + Math.random() * 0.75;
        if (setts) G.destruction.spawnDebris(pos, new THREE.Vector3(0.11, 0.07, 0.09), M.cobbleChunk(k), vel, 2600);
        else G.destruction.spawnDebris(pos, new THREE.Vector3(0.14 * z0, 0.055, 0.11 * z0), M.tarChunk(k), vel, 2300);
      }
      G.fx.dust(new THREE.Vector3(x, y + 0.3, z), radius * 1.2, 0x8a7f72);
      G.sfx.crunch(Math.min(1, radius / 3));
      G.shake(Math.min(1, radius / 3));
    }
  }

  /** Something kept on the grid, read off at (s, u). */
  sample(a: Float32Array, s: number, u: number) {
    const fi = (s - S_MIN) / DS;
    const i = Math.max(0, Math.min(this.rows - 2, Math.floor(fi)));
    const ti = Math.min(1, Math.max(0, fi - i));
    const at = (row: number) => {
      const o = row * COLS;
      let lo = 0, hi = COLS - 1;
      while (hi - lo > 1) {
        const m = (lo + hi) >> 1;
        if (this.us[o + m] <= u) lo = m;
        else hi = m;
      }
      const t = Math.min(1, Math.max(0, (u - this.us[o + lo]) / (this.us[o + hi] - this.us[o + lo])));
      return a[o + lo] * (1 - t) + a[o + hi] * t;
    };
    return at(i) * (1 - ti) + at(i + 1) * ti;
  }

  /** The same for three numbers a point. */
  sample3(a: Float32Array, s: number, u: number, out: Float32Array, at: number) {
    const fi = (s - S_MIN) / DS;
    const i = Math.max(0, Math.min(this.rows - 2, Math.floor(fi)));
    const ti = Math.min(1, Math.max(0, fi - i));
    out[at] = out[at + 1] = out[at + 2] = 0;
    for (const [row, w] of [[i, 1 - ti], [i + 1, ti]]) {
      const o = row * COLS;
      let lo = 0, hi = COLS - 1;
      while (hi - lo > 1) {
        const m = (lo + hi) >> 1;
        if (this.us[o + m] <= u) lo = m;
        else hi = m;
      }
      const t = Math.min(1, Math.max(0, (u - this.us[o + lo]) / (this.us[o + hi] - this.us[o + lo])));
      for (let c = 0; c < 3; c++) out[at + c] += w * Math.max(0, a[(o + lo) * 3 + c] * (1 - t) + a[(o + hi) * 3 + c] * t);
    }
  }

  heightAt(x: number, z: number) {
    const { s, u } = toRoad(x, z);
    return this.sample(this.heights, s, u);
  }
}
