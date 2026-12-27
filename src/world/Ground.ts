import * as THREE from 'three';
import { M } from '../art/Materials';
import { XMAS } from '../season/Season';
import type { Terrain } from './Terrain';
import {
  CROWN, KERB, S_MAX, S_MIN, STREETS, SEA_S0, WALL_S0, Street, Surf, along, edge, flat, fromStreet, gaps, halfRoad, kerbWorld, profile, streetGround, surface, toRoad, groundBase, kerbAt, painted,
} from './Road';

/** Width of a kerbstone. */
export const STONE = 0.16;
/** How far the carriageway carries on under the kerb: enough that a corner cut short by the grid leaves no crack. */
const UNDER = 0.3;
/** Where the paving starts, just under the back of the kerbstones. */
const LAP = STONE - 0.015;
import { PAINT } from './StreetMap';

/** How far past the building line the route's own ground runs into the mouth of a side street. */
const MOUTH = 2.7;

/** One vertex: position, normal, then across / along / from the kerb / from the building line, then where it is on the route. */
type V = number[];
const D = 8;

/** Triangles with the ground's own attributes, which can be sunk into a crater later. */
class Patch {
  pos: number[] = [];
  nor: number[] = [];
  road: number[] | Float32Array = [];
  at: number[] | Float32Array = [];
  mark: number[] = [];
  idx: number[] = [];
  s0 = Infinity;
  s1 = -Infinity;
  mesh: THREE.Mesh | null = null;
  y0!: Float32Array;
  constructor(readonly mat: () => THREE.Material) {}

  put(v: V) {
    this.pos.push(v[0], v[1], v[2]);
    this.nor.push(v[3], v[4], v[5]);
    (this.road as number[]).push(v[6], v[7], v[8], v[9]);
    (this.at as number[]).push(v[10], v[11]);
    this.mark.push(v[12], v[13], v[14]);
    if (v[10] < this.s0) this.s0 = v[10];
    if (v[10] > this.s1) this.s1 = v[10];
    return this.pos.length / 3 - 1;
  }

  build(scene: THREE.Scene, t: Terrain) {
    if (!this.idx.length) return this;
    const n = this.pos.length / 3;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('aRoad', new THREE.BufferAttribute((this.road = Float32Array.from(this.road)), 4));
    this.at = Float32Array.from(this.at);
    g.setAttribute('aMark', new THREE.Float32BufferAttribute(this.mark, 3));
    const uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      uv[i * 2] = this.road[i * 4];
      uv[i * 2 + 1] = this.road[i * 4 + 1];
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    if (XMAS) g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setIndex(this.idx);
    this.y0 = new Float32Array(n);
    for (let i = 0; i < n; i++) this.y0[i] = this.pos[i * 3 + 1];
    this.mesh = new THREE.Mesh(g, this.mat());
    this.mesh.receiveShadow = true;
    this.mesh.userData.ground = true;
    this.shade(t);
    scene.add(this.mesh);
    this.pos = this.nor = this.mark = this.idx = [];
    return this;
  }

  /** Grime in the gutters, a bit of life everywhere, soot in the craters. */
  shade(t: Terrain) {
    const c = this.mesh!.geometry.getAttribute('color') as THREE.BufferAttribute;
    for (let i = 0; i < c.count; i++) {
      const s = this.at[i * 2], u = this.at[i * 2 + 1], d = this.road[i * 4 + 2];
      const h = Math.sin(this.road[i * 4 + 1] * 12.9898 + this.road[i * 4] * 78.233) * 43758.5453;
      let k = 0.95 + (h - Math.floor(h)) * 0.08;
      if (d < 0.05 && d > -0.7) k *= 0.78;
      const b = t.sample(t.soot, s, u);
      c.setXYZ(i, k * b, k * b * (0.9 + 0.1 * b), k * b * (0.82 + 0.18 * b));
    }
    c.needsUpdate = true;
  }

  sink(t: Terrain) {
    const g = this.mesh!.geometry, p = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const s = this.at[i * 2], u = this.at[i * 2 + 1];
      p.setY(i, this.y0[i] + t.sample(t.heights, s, u) - t.sample(t.laid, s, u));
    }
    p.needsUpdate = true;
    g.computeVertexNormals();
    g.computeBoundingSphere();
    this.shade(t);
  }

  light(t: Terrain) {
    const a = this.mesh!.geometry.getAttribute('glow') as THREE.BufferAttribute, g = t.glow!, out = a.array as Float32Array;
    for (let i = 0; i < a.count; i++) t.sample3(g, this.at[i * 2], this.at[i * 2 + 1], out, i * 3);
    a.needsUpdate = true;
  }
}

/** Keep the part of a polygon where `f` is positive. */
function clip(poly: V[], f: (v: V) => number): V[] {
  const out: V[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], fa = f(a), fb = f(b);
    if (fa > 0) out.push(a);
    if (fa > 0 !== fb > 0) {
      const k = fa / (fa - fb);
      out.push(a.map((x, j) => x + (b[j] - x) * k) as V);
    }
  }
  return out;
}

/** A kerb line: points along it, each with the direction to the pavement and how far along it is. */
export interface Kerb {
  x: number[];
  z: number[];
  nx: number[];
  nz: number[];
  len: number[];
  y: number[];
  s: number[];
  u: number[];
  /** On the route itself (rather than round a corner or up a side street). */
  main: boolean[];
}
const newKerb = (): Kerb => ({ x: [], z: [], nx: [], nz: [], len: [], y: [], s: [], u: [], main: [] });

/**
 * What the ground looks like: the carriageway up to its kerbs, kerbstones that turn the corner into
 * every side street, pavements behind them, and the side streets themselves.
 */
export class Ground {
  patches: Patch[] = [];
  kerbs: Kerb[] = [];
  private coarse: { pos: Float32Array; idx: Uint32Array }[] = [];

  constructor(private scene: THREE.Scene, private t: Terrain) {
    this.route();
    for (const st of STREETS) this.street(st);
    this.traceKerbs();
    this.stones();
    this.patches = this.patches.filter((p) => p.idx.length).map((p) => p.build(scene, t));
  }

  /** Colliders for the ground beyond the route's own grid. */
  offRoute() {
    return this.coarse;
  }
  /** Everything there is to see of it. */
  meshes() {
    return this.patches.map((p) => p.mesh!).filter(Boolean);
  }
  relight(i0 = 0, i1 = Infinity) {
    const a = this.t.rowS(i0) - 1, b = this.t.rowS(Math.min(i1, this.t.rows)) + 1;
    for (const p of this.patches) if (p.s1 >= a && p.s0 <= b) p.light(this.t);
  }
  dig(i0: number, i1: number) {
    const a = this.t.rowS(i0) - 1, b = this.t.rowS(i1) + 1;
    for (const p of this.patches) if (p.s1 >= a && p.s0 <= b) p.sink(this.t);
  }

  // ---------------------------------------------------------------- the route
  /** How far out from the centre line the route's own ground is drawn. */
  private limit(s: number, side: number) {
    if (s < WALL_S0) return 9; // the esplanade, between its walls
    if (s > SEA_S0 && side > 0) return edge(s, side) + 0.4;
    const e = edge(s, side);
    for (const g of gaps()) if (g.side === side && s > g.a - 6 && s < g.b + 6) return e + MOUTH;
    return e + 0.7;
  }

  private route() {
    const t = this.t, C = t.cols, CH = 80;
    // heights of the two surfaces over the grid: the road carries on level under the kerb, the pavement stays up
    const n = t.rows * C;
    const yR = new Float32Array(n), yP = new Float32Array(n);
    for (let i = 0; i < t.rows; i++) {
      const hw = halfRoad(t.rowS(i));
      for (let k = i * C; k < (i + 1) * C; k++) {
        yR[k] = t.base[k] + (t.kerb[k] < 0 ? profile(t.kerb[k], hw) : -CROWN);
        yP[k] = t.base[k] + KERB;
      }
    }
    const normal = (y: Float32Array, i: number, j: number): [number, number, number] => {
      const a = Math.max(0, i - 1) * C + j, b = Math.min(t.rows - 1, i + 1) * C + j;
      const c = i * C + Math.max(0, j - 1), d = i * C + Math.min(C - 1, j + 1);
      const sx = t.xs[b] - t.xs[a], sy = y[b] - y[a], sz = t.zs[b] - t.zs[a];
      const ux = t.xs[d] - t.xs[c], uy = y[d] - y[c], uz = t.zs[d] - t.zs[c];
      const nx = sy * uz - sz * uy, ny = sz * ux - sx * uz, nz = sx * uy - sy * ux;
      const l = Math.hypot(nx, ny, nz) * (ny < 0 ? -1 : 1) || 1;
      return ny === 0 ? [0, 1, 0] : [nx / l, ny / l, nz / l];
    };
    const hws = Float32Array.from({ length: t.rows }, (_, i) => halfRoad(t.rowS(i)));
    const marks = Array.from({ length: t.rows }, (_, i) => painted(t.rowS(i)));
    const lims = [-1, 1].map((side) => Float32Array.from({ length: t.rows }, (_, i) => this.limit(t.rowS(i), side)));
    for (let r0 = 0; r0 < t.rows - 1; r0 += CH) {
      const r1 = Math.min(r0 + CH, t.rows - 1);
      const setts = new Patch(M.setts), tar = new Patch(M.asphalt), pave = new Patch(M.pavement);
      const maps = [new Map<number, number>(), new Map<number, number>(), new Map<number, number>()];
      const make = (y: Float32Array, i: number, j: number): V => {
        const k = i * C + j, s = t.rowS(i), u = t.us[k];
        const nn = normal(y, i, j);
        return [t.xs[k], y[k], t.zs[k], nn[0], nn[1], nn[2], u, s, t.kerb[k], y === yR ? hws[i] : edge(s, u < 0 ? -1 : 1) - Math.abs(u), s, u, ...marks[i]];
      };
      const emit = (p: Patch, map: Map<number, number>, y: Float32Array, quad: [number, number][], keep: ((v: V) => number) | null, trim: number) => {
        if (!keep && !trim) {
          const v = quad.map(([i, j]) => {
            const k = i * C + j;
            let q = map.get(k);
            if (q === undefined) map.set(k, (q = p.put(make(y, i, j))));
            return q;
          });
          p.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]);
          return;
        }
        let poly = quad.map(([i, j]) => make(y, i, j));
        if (keep) poly = clip(poly, keep);
        if (trim) poly = clip(poly, (v) => trim - Math.abs(v[11]));
        if (poly.length < 3) return;
        const v = poly.map((x) => p.put(x));
        for (let q = 2; q < v.length; q++) p.idx.push(v[0], v[q - 1], v[q]);
      };
      for (let i = r0; i < r1; i++) {
        const surf = surface(t.rowS(i) + 0.25) === 'setts' ? 0 : 1;
        for (let j = 0; j < C - 1; j++) {
          const k = i * C + j, ks = [k, k + 1, k + C + 1, k + C];
          const uu = ks.map((x) => Math.abs(t.us[x]));
          const side = t.us[k] + t.us[k + 1] < 0 ? 0 : 1;
          const lim = Math.min(lims[side][i], lims[side][i + 1]);
          const near = Math.min(...uu), far = Math.max(...uu);
          if (near >= lim || far - near < 0.01) continue;
          const ds = ks.map((x) => t.kerb[x]), lo = Math.min(...ds), hi = Math.max(...ds);
          const trim = far > lim ? lim : 0;
          // seen from above, this winding faces up
          const quad: [number, number][] = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]];
          if (lo < UNDER) emit(surf ? tar : setts, maps[surf], yR, quad, hi > UNDER ? (v) => UNDER - v[D] : null, trim);
          if (hi > LAP) emit(pave, maps[2], yP, quad, lo < LAP ? (v) => v[D] - LAP : null, trim);
        }
      }
      this.patches.push(setts, tar, pave);
    }
  }

  // ---------------------------------------------------------------- side streets
  private street(st: Street) {
    const road = new Patch(st.surf === 'setts' ? M.setts : M.asphalt), pave = new Patch(M.pavement);
    const vs: number[] = [];
    const out = st.w + 1.2;
    vs.push(-out, -(st.w + st.hw) / 2, -st.hw - 0.35);
    for (let i = 0; i <= 8; i++) vs.push(st.hw * (i / 4 - 1));
    vs.push(st.hw + 0.35, (st.w + st.hw) / 2, out);
    // start well back inside the route, and drop whatever is on the route's own ground
    const ts: number[] = [];
    const tA = Math.max(0, st.t0 - st.w * 1.6 - 14), fine = st.t0 + st.w + (st.r ?? 4) + 6;
    for (let t = tA; t < st.len; t += t < fine ? 0.8 : 3) ts.push(t);
    ts.push(st.len + 1);
    const p = new THREE.Vector3();
    const C = vs.length;
    interface P { v: V; vp: V; f: number }
    const grid: P[] = [], mk = st.surf === 'setts' ? [0, 60, 0] : [PAINT.CENTRE | PAINT.YELLOW_L | PAINT.YELLOW_R, 60, 0];
    for (const t of ts) for (const v of vs) {
      fromStreet(st, t, v, p);
      const r = toRoad(p.x, p.z);
      const d = kerbWorld(p.x, p.z);
      const b = streetGround(st, p.x, p.z, r);
      const y = b + (d < 0 ? profile(d, st.hw) : -CROWN);
      const side = r.u < 0 ? -1 : 1;
      // where the route's own ground stops (and only on this side of it)
      const f = side === st.side ? Math.abs(r.u) - (edge(r.s, side) + MOUTH - 0.3) : -5;
      grid.push({
        v: [p.x, y, p.z, 0, 1, 0, v, t, d, st.hw, r.s, r.u, ...mk],
        vp: [p.x, b + KERB, p.z, 0, 1, 0, v, t, d, st.w - Math.abs(v), r.s, r.u, ...mk],
        f: Math.abs(r.u) > 60 ? 50 : f,
      });
    }
    // normals from the grid itself
    for (const key of ['v', 'vp'] as const) for (let i = 0; i < ts.length; i++) for (let j = 0; j < C; j++) {
      const a = grid[Math.max(0, i - 1) * C + j][key], b = grid[Math.min(ts.length - 1, i + 1) * C + j][key];
      const c = grid[i * C + Math.max(0, j - 1)][key], e = grid[i * C + Math.min(C - 1, j + 1)][key];
      const nx = (b[1] - a[1]) * (e[2] - c[2]) - (b[2] - a[2]) * (e[1] - c[1]);
      const ny = (b[2] - a[2]) * (e[0] - c[0]) - (b[0] - a[0]) * (e[2] - c[2]);
      const nz = (b[0] - a[0]) * (e[1] - c[1]) - (b[1] - a[1]) * (e[0] - c[0]);
      const l = Math.hypot(nx, ny, nz) * Math.sign(ny || 1) || 1, w = grid[i * C + j][key];
      w[3] = nx / l; w[4] = ny / l; w[5] = nz / l;
    }
    const cpos: number[] = [], cidx: number[] = [];
    for (let i = 0; i < ts.length - 1; i++) for (let j = 0; j < C - 1; j++) {
      const q = [grid[i * C + j], grid[i * C + j + 1], grid[(i + 1) * C + j + 1], grid[(i + 1) * C + j]];
      if (q.every((x) => x.f <= 0)) continue;
      const cut = q.some((x) => x.f <= 0);
      const fs = new Map<V, number>();
      q.forEach((x) => (fs.set(x.v, x.f), fs.set(x.vp, x.f)));
      const emit = (pt: Patch, key: 'v' | 'vp', keep: (v: V) => number) => {
        let poly = q.map((x) => x[key]);
        if (cut) {
          // clip against the route's ground, then forget the field
          const o: V[] = [];
          for (let a = 0; a < 4; a++) {
            const A = poly[a], B = poly[(a + 1) % 4], fa = fs.get(A)!, fb = fs.get(B)!;
            if (fa > 0) o.push(A);
            if (fa > 0 !== fb > 0) o.push(A.map((x, m) => x + (B[m] - x) * (fa / (fa - fb))) as V);
          }
          poly = o;
        }
        poly = clip(poly, keep);
        if (poly.length < 3) return;
        const ids = poly.map((x) => {
          const y = [...x] as V;
          y[1] -= 0.012; // tucked just under the route's ground where the two meet
          return pt.put(y);
        });
        for (let a = 2; a < ids.length; a++) pt.idx.push(ids[0], ids[a - 1], ids[a]);
      };
      emit(road, 'v', (v) => UNDER - v[D]);
      emit(pave, 'vp', (v) => v[D] - LAP);
      // and something to land on
      const b0 = cpos.length / 3;
      for (const x of q) cpos.push(x.v[0], x.v[D] > 0.2 ? x.vp[1] : x.v[1], x.v[2]);
      cidx.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3);
    }
    if (cidx.length) this.coarse.push({ pos: new Float32Array(cpos), idx: new Uint32Array(cidx) });
    this.patches.push(road, pave);
  }

  // ---------------------------------------------------------------- kerbs
  /** Follow every kerb, pavement on the right: along the route, round the corners and up the side streets. */
  private traceKerbs() {
    const p = new THREE.Vector3();
    const plain = (s: number, side: number) => Math.abs(kerbAt(s, side * halfRoad(s))) < 0.002;
    const push = (k: Kerb, x: number, z: number, nx: number, nz: number, main: boolean) => {
      const n = k.x.length, r = toRoad(x, z);
      k.len.push(n ? k.len[n - 1] + Math.hypot(x - k.x[n - 1], z - k.z[n - 1]) : 0);
      k.x.push(x); k.z.push(z); k.nx.push(nx); k.nz.push(nz); k.main.push(main);
      k.s.push(r.s); k.u.push(r.u);
      k.y.push(this.baseAt(x, z, r));
    };
    const grad = (x: number, z: number): [number, number] => {
      const e = 0.04, gx = kerbWorld(x + e, z) - kerbWorld(x - e, z), gz = kerbWorld(x, z + e) - kerbWorld(x, z - e);
      const l = Math.hypot(gx, gz) || 1;
      return [gx / l, gz / l];
    };
    const snap = (x: number, z: number): [number, number, number, number] => {
      let g = grad(x, z);
      for (let i = 0; i < 2; i++) {
        const d = kerbWorld(x, z);
        x -= g[0] * d;
        z -= g[1] * d;
      }
      g = grad(x, z);
      return [x, z, g[0], g[1]];
    };
    const atEnd = (x: number, z: number) => STREETS.some((st) => {
      const [t, v] = along(st, x, z);
      return t > st.len + 0.5 && t < st.len + 2 && Math.abs(Math.abs(v) - st.hw) < 1.5;
    });
    /** Follow the line from a point until it's back on a plain stretch of the route (returns where) or runs out up a street. */
    const follow = (k: Kerb, x: number, z: number): { s: number; side: number } | null => {
      let [px, pz, nx, nz] = snap(x, z);
      push(k, px, pz, nx, nz, false);
      let back = 0;
      for (let i = 0; i < 700; i++) {
        // the pavement is on the right: the way on is the pavement direction turned a quarter left
        const h = 0.4, tx = nz, tz = -nx;
        [px, pz, nx, nz] = snap(px + tx * h, pz + tz * h);
        push(k, px, pz, nx, nz, false);
        if (atEnd(px, pz)) return null;
        const r = toRoad(px, pz), side = Math.sign(r.u);
        back = Math.abs(Math.abs(r.u) - halfRoad(r.s)) < 0.004 && plain(r.s, side) && plain(r.s + side * 1, side) ? back + 1 : 0;
        // off either end of the course, if this is still the course's own kerb and not one up a street beside it
        const off = (r.s < S_MIN + 1 || r.s > S_MAX - 1) && Math.abs(r.u) < halfRoad(r.s) + 1;
        if (back >= 3 || off) return { s: r.s, side };
      }
      return null;
    };
    const run = (k: Kerb, s: number, side: number) => {
      // pavement on the right means down the course on the right-hand side, up it on the left
      for (let tries = 0; tries < 9000 && s > S_MIN - 0.01 && s < S_MAX + 0.01; tries++) {
        const hw = halfRoad(s), u = side * hw;
        if (!plain(s, side)) {
          flat(s - side * 0.5, side * halfRoad(s - side * 0.5), p);
          const r = follow(k, p.x, p.z);
          if (!r) return;
          s = r.s + side * 0.5;
          continue;
        }
        flat(s, u, p);
        const o = flat(s, u + side, new THREE.Vector3()).sub(p);
        push(k, p.x, p.z, o.x, o.z, true);
        s += side * 0.5;
      }
    };
    for (const side of [1, -1]) {
      const k = newKerb();
      run(k, side > 0 ? S_MIN : S_MAX, side);
      this.kerbs.push(k);
    }
    for (const st of STREETS) {
      const k = newKerb();
      fromStreet(st, st.len, -st.hw, p);
      const r = follow(k, p.x, p.z);
      if (r) run(k, r.s + r.side * 0.5, r.side);
      this.kerbs.push(k);
    }
  }

  /** Ground height, without camber or kerbs, anywhere on the route or up a side street. */
  baseAt(x: number, z: number, r = toRoad(x, z)) {
    const out = Math.abs(r.u) - edge(r.s, r.u < 0 ? -1 : 1);
    if (out < 0) return groundBase(r.s, r.u);
    let best: Street | null = null, bd = 6;
    for (const st of STREETS) {
      const [t, v] = along(st, x, z);
      if (t < -2 || t > st.len + 3) continue;
      const e = Math.abs(v) - st.w;
      if (e < bd) {
        bd = e;
        best = st;
      }
    }
    return best ? streetGround(best, x, z, r) : groundBase(r.s, r.u);
  }

  /** Kerbstones along every kerb. */
  private stones() {
    // across the stone: [out from the kerb line, height, texture v, how much the normal faces the road]
    const prof: [number, number, number, number][] = [
      [0, -CROWN - 0.03, 0, 1], [0, KERB - 0.018, 0.4, 0.9], [0.018, KERB + 0.006, 0.5, 0.25], [STONE, KERB + 0.007, 0.95, 0], [STONE + 0.004, KERB - 0.03, 1, 0],
    ];
    for (const k of this.kerbs) {
      const n = k.x.length;
      if (n < 2) continue;
      let pt = new Patch(M.kerb);
      const stone = (i: number) => {
        const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
        const dl = Math.hypot(k.x[b] - k.x[a], k.z[b] - k.z[a]) || 1, slope = (k.y[b] - k.y[a]) / dl;
        const tx = (k.x[b] - k.x[a]) / dl, tz = (k.z[b] - k.z[a]) / dl;
        return prof.map(([o, y, v, f]) => {
          const up = Math.sqrt(Math.max(0, 1 - f * f));
          let nx = -k.nx[i] * f - tx * slope * up, ny = up, nz = -k.nz[i] * f - tz * slope * up;
          const l = Math.hypot(nx, ny, nz);
          nx /= l; ny /= l; nz /= l;
          return pt.put([k.x[i] + k.nx[i] * o, k.y[i] + y, k.z[i] + k.nz[i] * o, nx, ny, nz, v, k.len[i], o, 3, k.s[i], k.u[i]]);
        });
      };
      let row = stone(0);
      for (let i = 1; i < n; i++) {
        if (i % 90 === 0) {
          this.patches.push(pt);
          pt = new Patch(M.kerb);
          row = stone(i - 1);
        }
        const ids = stone(i);
        for (let j = 0; j < prof.length - 1; j++) pt.idx.push(row[j], row[j + 1], ids[j], ids[j], row[j + 1], ids[j + 1]);
        row = ids;
      }
      this.patches.push(pt);
    }
  }
}

export type { Surf };
