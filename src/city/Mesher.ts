import { PLATFORM } from '../core/Platform';
import * as THREE from 'three';
import { flooded } from '../season/Flood';
import { XMAS } from '../season/Season';

/**
 * Where the town's buildings are drawn. A `Pen` lays faces in the plane of whatever wall it has been
 * set up against (x along the wall, left to right as seen from the street; y up, in world height; z
 * out towards the street), and a `City` collects them, a mesh for each material in each part of town.
 * Texture coordinates are in metres and every face carries its own colour.
 */
export type Mat =
  | 'ashlar' | 'rubble' | 'harl' | 'dressed' | 'slate' | 'pantile' | 'crag' // scanned surfaces
  | 'paint' // joinery, ironwork, lead, clay
  | 'window' // sashes, drawn in the shader
  | 'sign'
  | 'leaded' // church glass
  | 'shop'; // a room behind glass
export type Tint = readonly [number, number, number];
export interface Stuff {
  m: Mat;
  /** Multiplies the surface (linear light, up to 2). */
  t: Tint;
}
export type P3 = readonly [number, number, number];
export type P2 = readonly [number, number];

/** Which faces of a box: front, left, right, top, underside, back. */
export const F = 1, LF = 2, RT = 4, TP = 8, UN = 16, BK = 32;

const CELL = 64;
/** How far off the small stuff is still drawn. */
const NEAR = PLATFORM.mobile ? 48 : 95;

export class Bag {
  pos = new Float32Array(3 * 512);
  nor = new Int8Array(4 * 512);
  uv = new Float32Array(2 * 512);
  col = new Uint8Array(4 * 512);
  ext: Float32Array | null;
  idx = new Uint32Array(1536);
  n = 0;
  ni = 0;
  constructor(readonly mat: Mat) {
    this.ext = mat === 'window' ? new Float32Array(4 * 512) : null;
  }
  need(v: number, i: number) {
    if ((this.n + v) * 3 > this.pos.length) {
      const k = Math.max(this.n + v, (this.pos.length / 3) * 2);
      const grow = <T extends Float32Array | Int8Array | Uint8Array>(a: T, w: number): T => {
        const b = new (a.constructor as new (n: number) => T)(k * w);
        b.set(a);
        return b;
      };
      this.pos = grow(this.pos, 3);
      this.nor = grow(this.nor, 4);
      this.uv = grow(this.uv, 2);
      this.col = grow(this.col, 4);
      if (this.ext) this.ext = grow(this.ext, 4);
    }
    if (this.ni + i > this.idx.length) {
      const b = new Uint32Array(Math.max(this.ni + i, this.idx.length * 2));
      b.set(this.idx);
      this.idx = b;
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry(), n = this.n;
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nor.slice(0, n * 4), 4, true));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv.slice(0, n * 2), 2));
    if (this.mat !== 'shop') g.setAttribute('color', new THREE.BufferAttribute(this.col.slice(0, n * 4), 4, true));
    if (this.ext) g.setAttribute('aWin', new THREE.BufferAttribute(this.ext.slice(0, n * 4), 4));
    g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(this.idx.subarray(0, this.ni)) : this.idx.slice(0, this.ni), 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

export class City {
  private cells = new Map<string, Map<string, Bag>>();
  private cur!: Map<string, Bag>;
  /** Set while drawing things too small to be seen from far off. */
  fine = false;
  constructor() {
    this.at(0, 0);
  }
  /** Everything drawn from here on goes in with this part of town. */
  at(x: number, z: number) {
    const k = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
    let c = this.cells.get(k);
    if (!c) this.cells.set(k, (c = new Map()));
    this.cur = c;
  }
  /** Draw something the council lights from the ground at Christmas (see Flood.ts). */
  floodlit(hex: number, k: number, h: number, y: number, f: () => void) {
    if (!XMAS) return f();
    this.flood = [hex, k, h, Math.round(y)];
    f();
    this.flood = null;
  }
  private flood: [number, number, number, number] | null = null;
  bag(m: Mat) {
    const k = `${m}|${this.flood ?? ''}${this.fine ? '*' : ''}`;
    let b = this.cur.get(k);
    if (!b) this.cur.set(k, (b = new Bag(m)));
    return b;
  }
  /** Draw something small. */
  small(f: () => void) {
    const was = this.fine;
    this.fine = true;
    f();
    this.fine = was;
  }
  build(material: (m: Mat) => THREE.Material) {
    const out: THREE.Mesh[] = [];
    let tris = 0;
    for (const c of this.cells.values()) {
      for (const [k, b] of c) {
        if (!b.ni) continue;
        const fine = k.endsWith('*'), fl = k.slice(b.mat.length + 1, fine ? -1 : undefined).split(',').map(Number), mat = material(b.mat);
        const m = new THREE.Mesh(b.geometry(), fl.length > 3 && b.mat !== 'window' && b.mat !== 'leaded' ? flooded(mat, fl[0], fl[1], fl[2], fl[3]) : mat);
        m.castShadow = b.mat !== 'sign' && !fine;
        // walls cast from both faces: with only the shaded one casting, the sun crept in along every inside corner
        if (m.castShadow) (m.material as THREE.Material).shadowSide = THREE.DoubleSide;
        m.receiveShadow = b.mat !== 'shop';
        m.matrixAutoUpdate = false;
        m.userData.batch = true;
        m.userData.city = b.mat;
        if (fine) m.userData.near = NEAR;
        tris += b.ni / 3;
        out.push(m);
      }
    }
    this.cells.clear();
    this.at(0, 0);
    return { meshes: out, tris };
  }
}

const enc = (x: number) => Math.min(255, Math.round(Math.sqrt(Math.max(0, x) * 0.5) * 255));

export class Pen {
  ox = 0; oz = 0;
  /** Lifts everything drawn by this much. */
  oy = 0;
  ax = 1; az = 0;
  nx = 0; nz = 1;
  /** Shifts the texture, so next door isn't laid stone for stone the same. */
  du = 0; dv = 0;
  constructor(readonly city: City) {}

  /** Stand facing a wall whose bottom left corner is at x, z and which runs along (ax, az). */
  face(ox: number, oz: number, ax: number, az: number) {
    this.ox = ox;
    this.oz = oz;
    this.ax = ax;
    this.az = az;
    this.nx = -az;
    this.nz = ax;
    return this;
  }
  /** A pen for another wall of the same building: starts at local (x, z), turned by `a` (+ = away from the street at its right-hand end). */
  turned(x: number, z: number, a: number) {
    const p = new Pen(this.city), c = Math.cos(a), s = Math.sin(a);
    p.du = this.du + x;
    p.dv = this.dv;
    p.oy = this.oy;
    // turning clockwise seen from above takes +x towards -z
    return p.face(this.wx(x, z), this.wz(x, z), this.ax * c - this.nx * s, this.az * c - this.nz * s);
  }
  wx(x: number, z: number) { return this.ox + x * this.ax + z * this.nx; }
  wz(x: number, z: number) { return this.oz + x * this.az + z * this.nz; }
  world(x: number, y: number, z: number, out = new THREE.Vector3()) { return out.set(this.wx(x, z), y + this.oy, this.wz(x, z)); }
  /** World to this wall's own coordinates. */
  local(wx: number, wz: number): P2 {
    const dx = wx - this.ox, dz = wz - this.oz;
    return [dx * this.ax + dz * this.az, dx * this.nx + dz * this.nz];
  }

  vert(b: Bag, x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, t: Tint, k: number, a = 1) {
    const i = b.n++;
    b.pos[i * 3] = this.ox + x * this.ax + z * this.nx;
    b.pos[i * 3 + 1] = y + this.oy;
    b.pos[i * 3 + 2] = this.oz + x * this.az + z * this.nz;
    b.nor[i * 4] = Math.round((nx * this.ax + nz * this.nx) * 127);
    b.nor[i * 4 + 1] = Math.round(ny * 127);
    b.nor[i * 4 + 2] = Math.round((nx * this.az + nz * this.nz) * 127);
    b.uv[i * 2] = u;
    b.uv[i * 2 + 1] = v;
    b.col[i * 4] = enc(t[0] * k);
    b.col[i * 4 + 1] = enc(t[1] * k);
    b.col[i * 4 + 2] = enc(t[2] * k);
    b.col[i * 4 + 3] = Math.round(a * 255);
    return i;
  }

  /** Four corners, anticlockwise as seen from outside, with a shade for each. */
  quad(s: Stuff, a: P3, b: P3, c: P3, d: P3, n: P3, uv: readonly [P2, P2, P2, P2], k: number | readonly number[] = 1) {
    const g = this.city.bag(s.m);
    g.need(4, 6);
    const kk = typeof k === 'number' ? [k, k, k, k] : k;
    const i = this.vert(g, a[0], a[1], a[2], n[0], n[1], n[2], uv[0][0] + this.du, uv[0][1] + this.dv, s.t, kk[0]);
    this.vert(g, b[0], b[1], b[2], n[0], n[1], n[2], uv[1][0] + this.du, uv[1][1] + this.dv, s.t, kk[1]);
    this.vert(g, c[0], c[1], c[2], n[0], n[1], n[2], uv[2][0] + this.du, uv[2][1] + this.dv, s.t, kk[2]);
    this.vert(g, d[0], d[1], d[2], n[0], n[1], n[2], uv[3][0] + this.du, uv[3][1] + this.dv, s.t, kk[3]);
    // split along the diagonal that keeps the shading smooth
    const q = g.idx;
    if (Math.abs(kk[0] - kk[2]) <= Math.abs(kk[1] - kk[3])) {
      q[g.ni++] = i; q[g.ni++] = i + 1; q[g.ni++] = i + 2; q[g.ni++] = i; q[g.ni++] = i + 2; q[g.ni++] = i + 3;
    } else {
      q[g.ni++] = i; q[g.ni++] = i + 1; q[g.ni++] = i + 3; q[g.ni++] = i + 1; q[g.ni++] = i + 2; q[g.ni++] = i + 3;
    }
  }

  /** Facing the street. `k` shades the corners: bottom left, bottom right, top right, top left. */
  front(s: Stuff, x0: number, x1: number, y0: number, y1: number, z = 0, k: number | readonly number[] = 1) {
    this.quad(s, [x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], [0, 0, 1], [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], k);
  }
  /** The same with a sloping foot. */
  footed(s: Stuff, x0: number, x1: number, ya: number, yb: number, y1: number, z = 0, k: number | readonly number[] = 1) {
    this.quad(s, [x0, ya, z], [x1, yb, z], [x1, y1, z], [x0, y1, z], [0, 0, 1], [[x0, ya], [x1, yb], [x1, y1], [x0, y1]], k);
  }
  /** Facing right (+x). */
  right(s: Stuff, x: number, y0: number, y1: number, z0: number, z1: number, k: number | readonly number[] = 1) {
    this.quad(s, [x, y0, z1], [x, y0, z0], [x, y1, z0], [x, y1, z1], [1, 0, 0], [[-z1, y0], [-z0, y0], [-z0, y1], [-z1, y1]], k);
  }
  /** Facing left. */
  left(s: Stuff, x: number, y0: number, y1: number, z0: number, z1: number, k: number | readonly number[] = 1) {
    this.quad(s, [x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0], [-1, 0, 0], [[z0, y0], [z1, y0], [z1, y1], [z0, y1]], k);
  }
  top(s: Stuff, x0: number, x1: number, y: number, z0: number, z1: number, k: number | readonly number[] = 1) {
    this.quad(s, [x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0], [[x0, -z1], [x1, -z1], [x1, -z0], [x0, -z0]], k);
  }
  under(s: Stuff, x0: number, x1: number, y: number, z0: number, z1: number, k: number | readonly number[] = 1) {
    this.quad(s, [x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [0, -1, 0], [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], k);
  }
  box(s: Stuff, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, faces = F | LF | RT | TP, k = 1) {
    if (faces & F) this.front(s, x0, x1, y0, y1, z1, k);
    if (faces & LF) this.left(s, x0, y0, y1, z0, z1, k);
    if (faces & RT) this.right(s, x1, y0, y1, z0, z1, k);
    if (faces & TP) this.top(s, x0, x1, y1, z0, z1, k);
    if (faces & UN) this.under(s, x0, x1, y0, z0, z1, k * 0.8);
    if (faces & BK) this.quad(s, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], [[-x1, y0], [-x0, y0], [-x0, y1], [-x1, y1]], k);
  }

  /** Any flat polygon, anticlockwise from outside, its texture laid by `uv` or across its slope. */
  poly(s: Stuff, pts: readonly P3[], k: number | readonly number[] = 1, uv?: (p: P3) => P2) {
    const g = this.city.bag(s.m), n = pts.length;
    if (n < 3) return;
    // Newell's normal copes with corners that aren't quite level
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      nx += (a[1] - b[1]) * (a[2] + b[2]);
      ny += (a[2] - b[2]) * (a[0] + b[0]);
      nz += (a[0] - b[0]) * (a[1] + b[1]);
    }
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    const hl = Math.hypot(nx, nz);
    // u runs level across the face, v up it
    const ux = hl > 0.02 ? nz / hl : 1, uz = hl > 0.02 ? -nx / hl : 0;
    const vx = ny * uz, vy = nz * ux - nx * uz, vz = -ny * ux;
    g.need(n, (n - 2) * 3);
    let i0 = 0;
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = uv ? uv(p) : ([p[0] * ux + p[2] * uz, p[0] * vx + p[1] * vy + p[2] * vz] as const);
      const id = this.vert(g, p[0], p[1], p[2], nx, ny, nz, q[0] + this.du, q[1] + this.dv, s.t, typeof k === 'number' ? k : k[i]);
      if (!i) i0 = id;
    }
    for (let i = 2; i < n; i++) {
      g.idx[g.ni++] = i0; g.idx[g.ni++] = i0 + i - 1; g.idx[g.ni++] = i0 + i;
    }
  }

  /** A moulding: a profile of [z, y] from the bottom up, run along the wall. */
  run(s: Stuff, prof: readonly P2[], x0: number, x1: number, ends = LF | RT, shade?: readonly number[]) {
    let v = 0;
    for (let i = 0; i < prof.length - 1; i++) {
      const [z0, y0] = prof[i], [z1, y1] = prof[i + 1], dz = z1 - z0, dy = y1 - y0, l = Math.hypot(dz, dy);
      if (l < 1e-5) continue;
      const k0 = shade ? shade[i] : 1, k1 = shade ? shade[i + 1] : 1;
      this.quad(s, [x0, y0, z0], [x1, y0, z0], [x1, y1, z1], [x0, y1, z1], [0, -dz / l, dy / l], [[x0, y0 + v], [x1, y0 + v], [x1, y0 + v + l], [x0, y0 + v + l]], [k0, k0, k1, k1]);
      v += l - dy;
    }
    // ends: back to the wall
    const zb = Math.min(...prof.map((p) => p[0]));
    if (ends & LF) this.poly(s, [[x0, prof[0][1], zb], ...prof.map(([z, y]) => [x0, y, z] as P3), [x0, prof[prof.length - 1][1], zb]]);
    if (ends & RT) this.poly(s, [[x1, prof[prof.length - 1][1], zb], ...[...prof].reverse().map(([z, y]) => [x1, y, z] as P3), [x1, prof[0][1], zb]]);
  }

  /** Something turned about an upright axis at (x, z): a profile of [radius, y] from the bottom up. */
  turn(s: Stuff, x: number, z: number, prof: readonly P2[], seg: number, k: number | readonly number[] = 1, a0 = 0, a1 = Math.PI * 2, around = 0) {
    const g = this.city.bag(s.m), full = a1 - a0 > 6.28;
    let v = prof[0][1];
    for (let i = 0; i < prof.length - 1; i++) {
      const [r0, y0] = prof[i], [r1, y1] = prof[i + 1], dr = r1 - r0, dy = y1 - y0, l = Math.hypot(dr, dy) || 1;
      const nr = dy / l, ny = -dr / l;
      const k0 = typeof k === 'number' ? k : k[i], k1 = typeof k === 'number' ? k : k[i + 1];
      g.need((seg + 1) * 2, seg * 6);
      const rm = around || Math.max(r0, r1);
      let first = 0;
      for (let j = 0; j <= seg; j++) {
        // from the left as seen from the street, round the front
        const a = a0 + ((a1 - a0) * j) / seg, c = -Math.cos(a), q = Math.sin(a);
        const id = this.vert(g, x + c * r0, y0, z + q * r0, c * nr, ny, q * nr, a * rm + this.du, v + this.dv, s.t, k0);
        this.vert(g, x + c * r1, y1, z + q * r1, c * nr, ny, q * nr, a * rm + this.du, v + l + this.dv, s.t, k1);
        if (!j) first = id;
      }
      for (let j = 0; j < seg; j++) {
        const a = first + j * 2;
        if (r0 > 1e-4) { g.idx[g.ni++] = a; g.idx[g.ni++] = a + 2; g.idx[g.ni++] = a + 3; }
        if (r1 > 1e-4) { g.idx[g.ni++] = a; g.idx[g.ni++] = a + 3; g.idx[g.ni++] = a + 1; }
      }
      v += l;
    }
    void full;
  }

  /** A sash window filling the rectangle: how it's glazed, what's behind it and how bright are worked out in the shader. */
  sash(x0: number, x1: number, y0: number, y1: number, z: number, frame: Tint, code: number, seed: number, lit = 0) {
    seed = Math.round(Math.abs(seed)) % 4096;
    const g = this.city.bag('window');
    g.need(4, 6);
    const w = x1 - x0, h = y1 - y0;
    const i = g.n;
    this.vert(g, x0, y0, z, 0, 0, 1, 0, 0, frame, 1, lit);
    this.vert(g, x1, y0, z, 0, 0, 1, w, 0, frame, 1, lit);
    this.vert(g, x1, y1, z, 0, 0, 1, w, h, frame, 1, lit);
    this.vert(g, x0, y1, z, 0, 0, 1, 0, h, frame, 1, lit);
    for (let q = 0; q < 4; q++) {
      g.ext![(i + q) * 4] = w;
      g.ext![(i + q) * 4 + 1] = h;
      g.ext![(i + q) * 4 + 2] = code;
      g.ext![(i + q) * 4 + 3] = seed;
    }
    g.idx[g.ni++] = i; g.idx[g.ni++] = i + 1; g.idx[g.ni++] = i + 2; g.idx[g.ni++] = i; g.idx[g.ni++] = i + 2; g.idx[g.ni++] = i + 3;
  }

  /** A shop's window: room `kind` seen through it (see Interiors.ts), a whole number of rooms wide, starting with this `half` of the shop. */
  room(x0: number, x1: number, y0: number, y1: number, z: number, kind: number, W: number, kinds: number, sill: number, half = 0) {
    const g = this.city.bag('shop');
    g.need(4, 6);
    const w = x1 - x0, n = Math.max(1, Math.round(w / 3)), k = W / (w / n), o = (((kind % kinds) + kinds) % kinds) * W * 8 + W * (n < 4 ? 4 + (half & 1) : 4);
    const i = this.vert(g, x0, y0, z, 0, 0, 1, o, sill, ONE, 1);
    this.vert(g, x1, y0, z, 0, 0, 1, o + w * k, sill, ONE, 1);
    this.vert(g, x1, y1, z, 0, 0, 1, o + w * k, sill + y1 - y0, ONE, 1);
    this.vert(g, x0, y1, z, 0, 0, 1, o, sill + y1 - y0, ONE, 1);
    g.idx[g.ni++] = i; g.idx[g.ni++] = i + 1; g.idx[g.ni++] = i + 2; g.idx[g.ni++] = i; g.idx[g.ni++] = i + 2; g.idx[g.ni++] = i + 3;
  }

  /** Lettering that reads from the bottom up, for banners. */
  lettersUp(x0: number, x1: number, y0: number, y1: number, z: number, ground: Tint, ink: number, uv: readonly [number, number, number, number]) {
    const g = this.city.bag('sign');
    g.need(4, 6);
    const a = (ink + 0.5) / 16;
    const i = this.vert(g, x0, y0, z, 0, 0, 1, uv[0], uv[3], ground, 1, a);
    this.vert(g, x1, y0, z, 0, 0, 1, uv[0], uv[1], ground, 1, a);
    this.vert(g, x1, y1, z, 0, 0, 1, uv[2], uv[1], ground, 1, a);
    this.vert(g, x0, y1, z, 0, 0, 1, uv[2], uv[3], ground, 1, a);
    g.idx[g.ni++] = i; g.idx[g.ni++] = i + 1; g.idx[g.ni++] = i + 2; g.idx[g.ni++] = i; g.idx[g.ni++] = i + 2; g.idx[g.ni++] = i + 3;
  }

  /** Lettering: a rectangle of the sign atlas over a painted ground, in one of the shader's inks. */
  letters(x0: number, x1: number, y0: number, y1: number, z: number, ground: Tint, ink: number, uv: readonly [number, number, number, number], yaw?: Pen) {
    const g = this.city.bag('sign'), pen = yaw ?? this;
    g.need(4, 6);
    const a = (ink + 0.5) / 16;
    const i = pen.vert(g, x0, y0, z, 0, 0, 1, uv[0], uv[1], ground, 1, a);
    pen.vert(g, x1, y0, z, 0, 0, 1, uv[2], uv[1], ground, 1, a);
    pen.vert(g, x1, y1, z, 0, 0, 1, uv[2], uv[3], ground, 1, a);
    pen.vert(g, x0, y1, z, 0, 0, 1, uv[0], uv[3], ground, 1, a);
    g.idx[g.ni++] = i; g.idx[g.ni++] = i + 1; g.idx[g.ni++] = i + 2; g.idx[g.ni++] = i; g.idx[g.ni++] = i + 2; g.idx[g.ni++] = i + 3;
  }
}
export const ONE: Tint = [1, 1, 1];
