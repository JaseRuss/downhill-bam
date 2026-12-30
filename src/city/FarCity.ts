import * as THREE from 'three';
import { unzlibSync } from 'three/examples/jsm/libs/fflate.module.js';
import { PLATFORM } from '../core/Platform';
import { XMAS } from '../season/Season';
import { shade, shadeKey } from '../art/Shade';
import { surf } from '../art/Surfaces';
import { COURSE, MARKS, SEA_Y, flat, toRoad } from '../world/Road';
import { landAt } from '../world/Country';

/**
 * The rest of Edinburgh, off the streets that are driven down: a few thousand real buildings, where
 * they really stand and as tall as they really are, at a bit under half size (see tools/land/far.py).
 * Each comes as a flat outline, its eaves and its ridge; roofs, gables, chimneys and walls are put up
 * from those here. Windows are drawn by the shader.
 */
interface Far { count: number; n: Uint8Array; v: Int16Array; k: Uint8Array; h: Int16Array; b: Uint8Array }
const store = new Map<string, Far>();

const words = (b: Uint8Array) => {
  const n = b.length / 2, o = new Int16Array(n);
  for (let i = 0; i < n; i++) o[i] = b[i] | (b[i + n] << 8);
  return o;
};
async function fetchFar(name: string) {
  const r = await fetch(`${import.meta.env.BASE_URL}land/${name}.far`);
  if (!r.ok) throw new Error(`${r.status}`);
  const raw = unzlibSync(new Uint8Array(await r.arrayBuffer())), hl = new DataView(raw.buffer, raw.byteOffset).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + hl))), part: Record<string, Uint8Array> = {};
  let at = 4 + hl;
  for (const [k, len] of head.parts as [string, number][]) {
    part[k] = raw.subarray(at, at + len);
    at += len;
  }
  store.set(name, { count: head.count, n: part.n, v: words(part.v), k: part.k, h: words(part.h), b: part.b });
}
let ready: Promise<void> | null = null;
export const loadFar = () => (ready ??= Promise.all(['royalmile', 'diversion'].map((n) => fetchFar(n).catch((e) => console.warn('far city', n, e)))).then(() => {}));

export const enum Kind { Wall, Plain, Slate, Trim, Lead, Pot, Window, Dark }
export const enum Look { Rubble, Ashlar, Modern, Harl, Church, Castle, Brick, Glass }

export type P2 = [number, number]; // z, x
/** Where something modelled in real metres (east, north, height above the sea) goes in the game. */
export interface Placing { e: number; n: number; h: number; z: number; x: number; y: number; turn: number; kh: number; kv: number }
export const placed = (p: Placing) => {
  const c = Math.cos(p.turn), s = Math.sin(p.turn);
  return (e: number, n: number, h: number): [number, number, number] => [p.x + p.kh * ((n - p.n) * c - (e - p.e) * s), p.y + p.kv * (h - p.h), p.z + p.kh * ((e - p.e) * c + (n - p.n) * s)];
};

/** Gathers triangles a neighbourhood at a time. */
export class FarMesh {
  private cells = new Map<number, { pos: number[]; nor: number[]; uv: number[]; far: number[]; bay: number[]; ix: number[] }>();
  private c!: { pos: number[]; nor: number[]; uv: number[]; far: number[]; bay: number[]; ix: number[] };
  look = 0; seed = 0; tone = 0;
  bay: [number, number, number, number] = [3, 3.3, 1, 1];
  private to: ((e: number, n: number, h: number) => [number, number, number]) | null = null;
  private pl: Placing | null = null;

  /** From here on, everything's given in real metres: z is east, x is north, y is height above the sea. */
  place(p: Placing | null) {
    this.pl = p;
    this.to = p && placed(p);
  }
  at(z: number, x: number) {
    if (this.to) [x, , z] = this.to(z, x, 0);
    const k = (Math.floor(z / 130) + 512) * 1024 + Math.floor(x / 130) + 512;
    let c = this.cells.get(k);
    if (!c) this.cells.set(k, (c = { pos: [], nor: [], uv: [], far: [], bay: [], ix: [] }));
    this.c = c;
  }
  /** A flat shape: corners as x, y, z, u, v (metres, full size), anticlockwise from outside. */
  poly(kind: Kind, p: number[][], n?: [number, number, number], smooth?: [number, number, number][]) {
    const c = this.c, b = c.pos.length / 3;
    let [nx, ny, nz] = n ?? [0, 0, 0];
    if (!n) {
      for (let i = 0; i < p.length; i++) {
        const q = p[i], r = p[(i + 1) % p.length];
        nx += (q[1] - r[1]) * (q[2] + r[2]);
        ny += (q[2] - r[2]) * (q[0] + r[0]);
        nz += (q[0] - r[0]) * (q[1] + r[1]);
      }
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l; ny /= l; nz /= l;
    }
    for (let i = 0; i < p.length; i++) {
      const q = p[i];
      if (smooth) [nx, ny, nz] = smooth[i];
      if (this.to) {
        const { turn, kh, kv } = this.pl!, C = Math.cos(turn), S = Math.sin(turn), l = Math.hypot(nx / kh, ny / kv, nz / kh) || 1;
        c.pos.push(...this.to(q[2], q[0], q[1]));
        c.nor.push((nx * C - nz * S) / kh / l, ny / kv / l, (nz * C + nx * S) / kh / l);
      } else {
        c.pos.push(q[0], q[1], q[2]);
        c.nor.push(nx, ny, nz);
      }
      c.uv.push(q[3], q[4]);
      c.far.push(this.look / 16, this.seed, this.tone, kind / 8);
      c.bay.push(...this.bay);
    }
    for (let i = 1; i < p.length - 1; i++) c.ix.push(b, b + i, b + i + 1);
  }
  /** A box standing at (z, x), turned so its length lies along (dz, dx). */
  box(kind: Kind, z: number, x: number, y0: number, y1: number, dz: number, dx: number, long: number, wide: number, ks: number, top = true) {
    const a = long / 2, w = wide / 2, P = (i: number, j: number): P2 => [z + dz * a * i - dx * w * j, x + dx * a * i + dz * w * j];
    const c = [P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)], h = (y1 - y0) / ks;
    for (let i = 0; i < 4; i++) {
      const p = c[i], q = c[(i + 1) % 4], l = (i % 2 ? wide : long) / ks;
      this.poly(kind, [[p[1], y0, p[0], 0, 0], [p[1], y1, p[0], 0, h], [q[1], y1, q[0], l, h], [q[1], y0, q[0], l, 0]].reverse());
    }
    if (top) this.poly(kind === Kind.Pot ? Kind.Pot : Kind.Trim, c.map((p, i) => [p[1], y1, p[0], i % 3 ? long / ks : 0, i > 1 ? wide / ks : 0]), [0, 1, 0]);
  }
  build(mat: THREE.Material) {
    const out: THREE.Mesh[] = [];
    for (const c of this.cells.values()) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(c.pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(c.nor, (v) => Math.round(v * 127)), 3, true));
      g.setAttribute('aM', new THREE.Float32BufferAttribute(c.uv, 2));
      g.setAttribute('aFar', new THREE.BufferAttribute(Uint8Array.from(c.far, (v) => Math.round(v * 255)), 4, true));
      g.setAttribute('aBay', new THREE.Float32BufferAttribute(c.bay, 4));
      g.setIndex(c.ix);
      const m = new THREE.Mesh(g, mat);
      m.receiveShadow = true;
      m.castShadow = true;
      m.matrixAutoUpdate = false;
      m.userData.far = true;
      out.push(m);
    }
    return out;
  }
}

/** Keep the part of a convex shape where f >= 0. */
function clip(p: P2[], f: (q: P2) => number): P2[] {
  const o: P2[] = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], x = f(a), y = f(b);
    if (x >= -1e-6) o.push(a);
    if ((x > 1e-6 && y < -1e-6) || (x < -1e-6 && y > 1e-6)) {
      const t = x / (x - y);
      o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return o;
}
const hash = (n: number) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

/** Put up one piece of a building. Edge kinds: 0 eaves, 1 gable, 2 shared, 3 runs on into the next piece, 4 shared eaves. */
export function putUp(M: FarMesh, v: P2[], kinds: ArrayLike<number>, o: { base: number; y: number; eave: number; ridge: number; pitch: number; ks: number; look: Look; seed: number; floors: number; pots: boolean; id: number; stacks?: boolean }) {
  const { ks, look } = o, n = v.length, H = (o.eave - o.y) / ks;
  M.look = look;
  M.seed = o.seed;
  M.tone = hash(o.seed * 251 + 3);
  M.at(v[0][0], v[0][1]);
  const out: P2[] = [], len: number[] = [], dir: P2[] = [];
  for (let i = 0; i < n; i++) {
    const a = v[i], b = v[(i + 1) % n], dz = b[0] - a[0], dx = b[1] - a[1], l = Math.hypot(dz, dx) || 1e-6;
    len.push(l);
    dir.push([dz / l, dx / l]);
    out.push([dx / l, -dz / l]);
  }
  if (!(o.pitch > 0) && (look === Look.Rubble || look === Look.Ashlar || look === Look.Harl) && H > 4) {
    // the survey couldn't make out a roof: an old house has one all the same, so give it a low hipped one
    const k0 = Array.from(kinds, (k) => (k === 1 ? 0 : k)), mz = v.reduce((s, p) => s + p[0], 0) / n, mx = v.reduce((s, p) => s + p[1], 0) / n;
    let deep = Infinity;
    for (let i = 0; i < n; i++) if (k0[i] === 0 || k0[i] === 4) deep = Math.min(deep, -((mz - v[i][0]) * out[i][0] + (mx - v[i][1]) * out[i][1]));
    if (deep < Infinity && deep > 0.8 * ks) { kinds = k0; o = { ...o, pitch: 0.62, ridge: o.eave + 0.62 * Math.min(deep, 4.6 * ks) }; }
  }
  // ---- the roof: whichever slope is lowest, up to the ridge
  const slopes: number[] = [];
  if (o.pitch > 0) for (let i = 0; i < n; i++) if (kinds[i] === 0 || kinds[i] === 4) slopes.push(i);
  const inward = (i: number, p: P2) => -((p[0] - v[i][0]) * out[i][0] + (p[1] - v[i][1]) * out[i][1]);
  const plane = (i: number, p: P2) => o.eave + o.pitch * inward(i, p);
  const roof = (p: P2) => { let y = o.ridge; for (const i of slopes) y = Math.min(y, plane(i, p)); return y; };
  const run = Math.min(3.6 * ks, (o.ridge - o.eave) / Math.max(0.3, o.pitch));
  let whole: P2[] = v.slice();
  for (let i = 0; i < n; i++) if (kinds[i] === 3 && slopes.length) {
    // carry on into the piece next door, so the two roofs run together
    const k = whole.length;
    whole = whole.map((p) => (Math.abs(inward(i, p)) < 0.02 ? [p[0] + out[i][0] * run, p[1] + out[i][1] * run] as P2 : p));
    if (whole.length !== k) break;
  }
  if (slopes.length) {
    for (const i of slopes) {
      let f = clip(whole, (p) => o.ridge - plane(i, p));
      for (const j of slopes) if (j !== i && f.length > 2) f = clip(f, (p) => plane(j, p) - plane(i, p));
      if (f.length < 3) continue;
      const k = Math.hypot(1, o.pitch) / ks;
      M.poly(Kind.Slate, f.map((p) => [p[1], plane(i, p), p[0], ((p[0] - v[i][0]) * dir[i][0] + (p[1] - v[i][1]) * dir[i][1]) / ks, inward(i, p) * k]));
    }
    let top = whole;
    for (const i of slopes) top = clip(top, (p) => plane(i, p) - o.ridge);
    if (top.length > 2) M.poly(Kind.Lead, top.map((p) => [p[1], o.ridge, p[0], p[0] / ks, p[1] / ks]), [0, 1, 0]);
  } else M.poly(Kind.Lead, v.map((p) => [p[1], o.eave - 0.45 * ks, p[0], p[0] / ks, p[1] / ks]), [0, 1, 0]);

  // ---- the walls
  const storey = look === Look.Church ? Math.max(5, H - 1.4) : look === Look.Modern || look === Look.Glass ? 3.5 : look === Look.Castle ? 3.9 : o.floors > 1 ? Math.max(2.9, Math.min(4.2, H / o.floors)) : 3.35;
  const floors = Math.max(1, Math.round(H / storey)), sh = H / floors;
  for (let i = 0; i < n; i++) {
    const a = v[i], b = v[(i + 1) % n], L = len[i] / ks, kind = kinds[i], d = dir[i];
    if (L < 0.4) continue;
    const at = (t: number, y: number): number[] => [a[1] + d[1] * t, y, a[0] + d[0] * t, t / ks, (y - o.y) / ks];
    const party = kind === 2 || kind === 4, base = kind === 3 && slopes.length ? o.eave - 1 * ks : o.base;
    const want = look === Look.Church ? 4.4 : look === Look.Modern ? 3.2 : look === Look.Glass ? 1.6 : look === Look.Castle ? 3.4 : 2.7;
    const bays = kind === 1 ? Math.max(1, Math.min(3, Math.round(L / 5))) : Math.max(1, Math.round((L - 0.6) / want));
    M.bay = [L / bays, sh, bays, floors];
    const face = kind === 0 || kind === 1 ? Kind.Wall : Kind.Plain;
    if (!slopes.length) {
      M.poly(face, [at(0, base), at(len[i], base), at(len[i], o.eave), at(0, o.eave)]);
      if (!party && kind !== 3) {
        // a parapet, or battlements
        if (look === Look.Castle) {
          const m = Math.max(2, Math.round(L / 2.2));
          for (let q = 0; q < m; q++) {
            const t = ((q + 0.5) / m) * len[i];
            M.box(Kind.Plain, a[0] + d[0] * t - out[i][0] * 0.3 * ks, a[1] + d[1] * t - out[i][1] * 0.3 * ks, o.eave, o.eave + 0.95 * ks, d[0], d[1], (len[i] / m) * 0.62, 0.6 * ks, ks);
          }
        } else M.box(Kind.Trim, (a[0] + b[0]) / 2 - out[i][0] * 0.16 * ks, (a[1] + b[1]) / 2 - out[i][1] * 0.16 * ks, o.eave - 0.45 * ks, o.eave + 0.12 * ks, d[0], d[1], len[i], 0.36 * ks, ks);
      }
      continue;
    }
    if (kind === 0 || kind === 4) {
      M.poly(face, [at(0, base), at(len[i], base), at(len[i], o.eave), at(0, o.eave)]);
      // the gutter's shadow line
      if (kind === 0 && !PLATFORM.mobile) M.box(Kind.Trim, (a[0] + b[0]) / 2 + out[i][0] * 0.14 * ks, (a[1] + b[1]) / 2 + out[i][1] * 0.14 * ks, o.eave - 0.32 * ks, o.eave + 0.06 * ks, d[0], d[1], len[i], 0.36 * ks, ks);
      continue;
    }
    // ---- a gable: up to the roof, wherever that is along here
    const push = kind === 3 ? run : 0, q = (t: number): P2 => [a[0] + d[0] * t + out[i][0] * push, a[1] + d[1] * t + out[i][1] * push];
    const ts = [0, len[i]], lin = slopes.map((s) => { const y0 = plane(s, q(0)), y1 = plane(s, q(len[i])); return [y0, (y1 - y0) / len[i]]; });
    lin.push([o.ridge, 0]);
    for (let x = 0; x < lin.length; x++) for (let y = x + 1; y < lin.length; y++) {
      const k = lin[x][1] - lin[y][1];
      if (Math.abs(k) < 1e-5) continue;
      const t = (lin[y][0] - lin[x][0]) / k;
      if (t > 0.02 && t < len[i] - 0.02 && Math.abs(roof(q(t)) - (lin[x][0] + lin[x][1] * t)) < 0.01) ts.push(t);
    }
    ts.sort((x, y) => x - y);
    const line = ts.filter((t, j) => !j || t - ts[j - 1] > 0.03).map((t) => [t, roof(q(t))]);
    const up = (kind === 3 ? 0 : 0.28) * ks, P = (t: number, y: number): number[] => { const g = q(t); return [g[1], y, g[0], t / ks, (y - o.y) / ks]; };
    M.poly(face, [P(0, base), P(len[i], base), ...line.slice().reverse().map(([t, y]) => P(t, y + up))]);
    if (kind === 3) continue;
    // the coping on top of it, with a face to the roof as well
    const th = 0.42 * ks, In = (t: number, y: number): number[] => { const g = q(t); return [g[1] - out[i][1] * th, y, g[0] - out[i][0] * th, t / ks, 0]; };
    const steps = (look === Look.Castle || (look === Look.Rubble && o.seed > 0.7)) && kind === 1;
    for (let j = 0; j < line.length - 1; j++) {
      const [t0, y0] = line[j], [t1, y1] = line[j + 1];
      if (steps && Math.abs(y1 - y0) > 0.5 * ks) {
        const m = Math.max(2, Math.round(Math.abs(y1 - y0) / (0.8 * ks)));
        for (let s = 0; s < m; s++) {
          const c0 = t0 + ((t1 - t0) * s) / m, c1 = t0 + ((t1 - t0) * (s + 1)) / m, hi = Math.max(y0 + ((y1 - y0) * s) / m, y0 + ((y1 - y0) * (s + 1)) / m) + up + 0.12 * ks, g = q((c0 + c1) / 2);
          M.box(Kind.Plain, g[0] - out[i][0] * th * 0.5, g[1] - out[i][1] * th * 0.5, hi - 1.2 * ks, hi, d[0], d[1], c1 - c0, th, ks);
        }
        continue;
      }
      M.poly(Kind.Trim, [P(t0, y0 + up), P(t1, y1 + up), In(t1, y1 + up), In(t0, y0 + up)]);
      M.poly(Kind.Plain, [In(t0, y0 + up), In(t1, y1 + up), In(t1, y1 - 0.2 * ks), In(t0, y0 - 0.2 * ks)]);
    }
    // ---- a stack of chimneys at the top of it (a shared wall has one between two)
    if (o.stacks === false || look === Look.Modern || look === Look.Glass || look === Look.Church || L < 4) continue;
    if (kind === 2 && (out[i][0] < 0 || (out[i][0] === 0 && out[i][1] < 0))) continue;
    let peak = line[0];
    for (const l of line) if (l[1] > peak[1] + 0.01) peak = l;
    const flatTop = line.filter((l) => Math.abs(l[1] - peak[1]) < 0.02), mid = (flatTop[0][0] + flatTop[flatTop.length - 1][0]) / 2, r = hash(o.id * 7 + i);
    const long = Math.min(L * 0.5, 1.9 + r * 2.2) * ks, tall = (1.5 + hash(o.id * 3 + i) * 1.1) * ks, g = q(Math.max(long / 2, Math.min(len[i] - long / 2, mid))), y = peak[1];
    const cz = g[0] - out[i][0] * 0.42 * ks, cx = g[1] - out[i][1] * 0.42 * ks;
    M.box(Kind.Plain, cz, cx, y - 1.4 * ks, y + tall, d[0], d[1], long, 0.85 * ks, ks, false);
    M.box(Kind.Trim, cz, cx, y + tall, y + tall + 0.18 * ks, d[0], d[1], long + 0.22 * ks, 1.07 * ks, ks);
    if (o.pots) {
      const m = Math.max(2, Math.round(long / ks / 0.62));
      for (let j = 0; j < m; j++) {
        const t = ((j + 0.5) / m - 0.5) * long * 0.94, hh = (0.5 + hash(o.id + j * 5) * 0.35) * ks;
        M.box(Kind.Pot, cz + d[0] * t, cx + d[1] * t, y + tall + 0.18 * ks, y + tall + 0.18 * ks + hh, d[0], d[1], 0.3 * ks, 0.3 * ks, ks, false);
      }
    }
  }
}

// ------------------------------------------------------------------ what it's made of
const T = { uAshlar: { value: null as THREE.Texture | null }, uRubble: { value: null as THREE.Texture | null }, uSlate: { value: null as THREE.Texture | null } };
let mat: THREE.MeshStandardMaterial | null = null;
export function farMaterial() {
  if (mat) return mat;
  const m = (mat = new THREE.MeshStandardMaterial({ roughness: 0.9 }));
  m.onBeforeCompile = (sh) => {
    T.uAshlar.value = surf('ashlar')?.map ?? null;
    T.uRubble.value = surf('rubble')?.map ?? null;
    T.uSlate.value = surf('slate')?.map ?? null;
    shade(m, sh);
    Object.assign(sh.uniforms, T);
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'attribute vec2 aM; attribute vec4 aFar; attribute vec4 aBay; varying vec2 vM; varying vec4 vFar; varying vec4 vBay; void main() { vM = aM; vFar = aFar; vBay = aBay;');
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', /* glsl */ `
        uniform sampler2D uAshlar, uRubble, uSlate;
        varying vec2 vM; varying vec4 vFar; varying vec4 vBay;
        float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        /** Inside a box round the middle, with a soft edge a pixel wide. */
        float inBox(vec2 p, vec2 h, vec2 w) { vec2 q = clamp((h - abs(p)) / w + 0.5, 0.0, 1.0); return q.x * q.y; }
        void main() {
          float farRough = 0.9; vec3 farGlow = vec3(0.0);`)
      .replace('#include <map_fragment>', /* glsl */ `
        {
          float look = floor(vFar.x * 16.0 + 0.5), kind = floor(vFar.w * 8.0 + 0.5), seed = floor(vFar.y * 255.0 + 0.5) / 255.0, tone = floor(vFar.z * 255.0 + 0.5) / 255.0; // (snapped, or the odds drawn from them change from pixel to pixel)
          vec4 big = texture2D(uNoise, (vWinP.xz + vWinP.y * vec2(0.7, 0.4)) * 0.021);
          vec3 ash = texture2D(uAshlar, vM / 4.8).rgb / vec3(0.368, 0.326, 0.256), rub = texture2D(uRubble, vM / 4.8).rgb / vec3(0.281, 0.247, 0.197);
          vec3 stone, trim;
          if (look < 0.5) { stone = mix(vec3(0.215, 0.180, 0.135), vec3(0.150, 0.138, 0.120), tone) * rub; trim = vec3(0.27, 0.235, 0.185); }
          else if (look < 1.5) { stone = mix(vec3(0.345, 0.292, 0.212), vec3(0.232, 0.215, 0.185), tone) * ash; trim = vec3(0.36, 0.32, 0.25); }
          else if (look < 2.5) { stone = mix(vec3(0.36, 0.34, 0.30), vec3(0.24, 0.235, 0.225), tone) * mix(vec3(1.0), ash, 0.3); trim = vec3(0.30, 0.30, 0.29); }
          else if (look < 3.5) { stone = mix(vec3(0.60, 0.57, 0.50), vec3(0.52, 0.43, 0.31), step(0.7, tone)); trim = vec3(0.26, 0.23, 0.19); }
          else if (look < 4.5) { stone = mix(vec3(0.17, 0.152, 0.125), vec3(0.24, 0.21, 0.165), tone) * mix(rub, ash, 0.6); trim = vec3(0.24, 0.21, 0.165); }
          else if (look < 5.5) { stone = mix(vec3(0.262, 0.218, 0.160), vec3(0.205, 0.178, 0.142), tone) * rub; trim = vec3(0.29, 0.25, 0.19); }
          else if (look < 6.5) { stone = mix(vec3(0.24, 0.105, 0.062), vec3(0.20, 0.13, 0.085), tone) * mix(vec3(1.0), rub, 0.35); trim = vec3(0.34, 0.30, 0.24); }
          else { stone = vec3(0.17, 0.18, 0.18); trim = vec3(0.22, 0.23, 0.23); }
          // a century and a half of coal smoke, worst under the eaves
          stone *= 0.80 + 0.42 * big.r;
          stone *= mix(vec3(1.0), vec3(0.70, 0.71, 0.74), smoothstep(0.45, 0.75, big.g) * 0.55);
          vec3 c = stone;
          if (kind < 0.5) {
            vec2 g = vec2(vM.x / vBay.x, vM.y / vBay.y), cell = floor(g), f = (g - cell - 0.5) * vBay.xy;
            vec2 w = fwidth(vM) + 1e-4;
            float clear = smoothstep(0.55, 0.22, max(w.x / vBay.x, w.y / vBay.y)); // too small to make out: just a tint
            bool in_ = cell.x >= 0.0 && cell.x < vBay.z && cell.y >= 0.0 && cell.y < vBay.w && vM.y < vBay.y * vBay.w;
            float rnd = h1(cell + seed * 97.0), up = cell.y;
            vec2 half_ = vec2(0.56, 0.92); float here = 1.0, lift = 0.10, bars = 1.0, edge = 0.16;
            if (look > 0.5 && look < 1.5) { half_ = vec2(0.58, up == 1.0 ? 1.22 : 0.95); edge = 0.13; }
            if (look > 1.5 && look < 2.5) { half_ = vec2(vBay.x * 0.42, 0.92); bars = 0.0; edge = 0.05; }
            if (look > 3.5 && look < 4.5) { half_ = vec2(0.75, min(4.0, vBay.y * 0.36)); bars = 0.4; f.x *= 1.0 + 0.9 * smoothstep(half_.y - 1.3, half_.y, f.y); edge = 0.22; }
            if (look > 4.5 && look < 5.5) { half_ = vec2(0.50, 0.82); here = seed > 0.9 ? 1.0 : step(0.42, rnd); }
            if (look > 6.5) { half_ = vBay.xy * 0.47; bars = 0.0; edge = 0.0; }
            if (vBay.z < 3.5 && look < 1.5) here = step(0.45, h1(cell.xx + seed * 13.0));
            if (!in_) here = 0.0;
            float win = inBox(f - vec2(0.0, lift), half_, w) * here, sur = inBox(f - vec2(0.0, lift), half_ + edge, w) * here;
            c = mix(c, trim * (0.8 + 0.4 * big.r), sur * clear * 0.8);
            // the frame, and the pane set back in the wall with the lintel's shadow on it
            vec2 fr = f - vec2(0.0, lift);
            float pane = inBox(fr, half_ - 0.075, w) * (1.0 - bars * clamp(1.0 - (abs(fr.y) - 0.035) / w.y, 0.0, 1.0));
            if (bars > 0.5) pane *= 1.0 - 0.75 * clamp(1.0 - (abs(fr.x) - 0.018) / w.x, 0.0, 1.0);
            vec3 frame = look > 1.5 && look < 2.5 || look > 6.5 ? vec3(0.10) : mix(vec3(0.62, 0.62, 0.59), vec3(0.30, 0.29, 0.26), step(0.8, tone));
            float deep = smoothstep(half_.y - 0.05, half_.y - 0.5, fr.y);
            vec3 glass = vec3(0.022, 0.026, 0.030) + (rnd > 0.55 ? vec3(0.13, 0.125, 0.11) * smoothstep(-0.2, 0.3, fr.y + rnd * 1.2 - 0.9) : vec3(0.0));
            vec3 wn_ = mix(frame * (0.45 + 0.55 * deep), glass, pane);
            float area = 4.0 * half_.x * half_.y / (vBay.x * vBay.y) * here;
            c = mix(mix(c, mix(c, vec3(0.045), 0.75), area), mix(c, wn_, win), clear);
            farRough = mix(0.9, 0.10, win * pane * clear);
            ${XMAS ? /* glsl */ `
            {
              float on = step(look > 3.5 && look < 4.5 ? 0.0 : 0.60, h1(cell * 1.7 + seed * 41.0));
              vec3 warm = mix(vec3(1.0, 0.52, 0.18), vec3(1.0, 0.74, 0.42), h1(cell + 7.0));
              farGlow += warm * on * (0.55 + 0.9 * h1(cell + 3.0)) * mix(area * 0.8, win * pane * (0.55 + 0.45 * smoothstep(-0.9, 0.6, fr.y)), clear) * 1.3;
            }` : ''}
          } else if (kind > 1.5 && kind < 2.5) {
            vec3 sl = texture2D(uSlate, vM / 3.2).rgb / vec3(0.107, 0.113, 0.119);
            c = mix(vec3(0.085, 0.090, 0.098), vec3(0.125, 0.120, 0.115), tone) * mix(vec3(1.0), sl, 0.8) * (0.75 + 0.5 * big.b);
            c = mix(c, vec3(0.10, 0.105, 0.055), smoothstep(0.60, 0.80, big.a * 0.5 + big.g * 0.5) * 0.5);
            farRough = 0.62;
            if (look > 2.5 && look < 3.5 && tone > 0.9) c = vec3(0.30, 0.112, 0.062) * mix(vec3(1.0), sl, 0.7) * (0.7 + 0.6 * big.b);
            if (look > 6.5) {
              // station glass: bars every metre and a bit, panes gone green
              vec2 w = fwidth(vM) + 1e-4, q = abs(fract(vM / vec2(1.3, 2.6)) - 0.5) * vec2(1.3, 2.6);
              float bar = clamp((0.09 - (0.65 - q.x)) / w.x + 0.5, 0.0, min(1.0, 0.18 / w.x));
              c = mix(vec3(0.115, 0.135, 0.130) * (0.6 + 0.8 * big.r), vec3(0.30, 0.31, 0.30), bar * 0.8);
              farRough = mix(0.22, 0.6, bar);
              ${XMAS ? 'farGlow += vec3(1.0, 0.72, 0.42) * 0.16 * (1.0 - bar) * (0.5 + big.b);' : ''}
            }
          } else if (kind > 2.5 && kind < 3.5) c = (look > 2.5 && look < 3.5 && tone > 0.9 ? vec3(0.27, 0.060, 0.045) : trim) * (0.72 + 0.4 * big.r);
          else if (kind > 3.5 && kind < 4.5) { c = (tone > 0.9 ? vec3(0.125, 0.205, 0.170) : vec3(0.155, 0.160, 0.165)) * (0.7 + 0.6 * big.r); farRough = 0.7; }
          else if (kind > 6.5) c = vec3(0.010, 0.009, 0.008);
          else if (kind > 5.5) {
            // a window put in by hand: vM from its middle; vBay is its width and height, and how many panes across and up
            vec2 w = fwidth(vM) + 1e-4, half_ = vBay.xy * 0.5, cellW = vBay.xy / vBay.zw;
            float win = inBox(vM, half_, w);
            vec2 q = abs(fract((vM + half_) / cellW) - 0.5) * cellW;
            float bar = 1.0 - inBox(q, cellW * 0.5 - 0.045, w);
            float rnd = h1(vec2(seed, tone) * 91.0 + floor(vBay.xy * 16.0 + 0.5) / 16.0);
            vec3 pane = mix(vec3(0.022, 0.026, 0.030), vec3(0.42, 0.42, 0.39), max(bar, 1.0 - inBox(vM, half_ - 0.09, w)));
            c = mix(trim * (0.85 + 0.3 * big.r), pane, win);
            farRough = mix(0.9, 0.12, win * (1.0 - bar));
            ${XMAS ? 'farGlow += vec3(1.0, 0.60, 0.24) * win * (1.0 - bar * 0.85) * (0.35 + 1.1 * rnd);' : ''}
          }
          else if (kind > 4.5) c = mix(vec3(0.36, 0.16, 0.08), vec3(0.45, 0.36, 0.22), step(0.6, fract(seed * 7.3))) * 0.8;
          // grubby at the foot
          if (kind < 1.5) c *= 0.80 + 0.20 * smoothstep(0.0, 2.5, vM.y);
          ${XMAS ? /* glsl */ `
          // the castle's lit up from below
          if (look > 4.5 && look < 5.5 && kind < 3.5) farGlow += c * vec3(5.2, 2.9, 1.25) * (0.30 + 0.70 * exp(-max(0.0, vM.y) * 0.085)) * (0.65 + 0.7 * big.b) * (kind > 1.5 ? 0.25 : 1.0);` : ''}
          diffuseColor.rgb = c;
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = farRough;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += farGlow;');
  };
  m.customProgramCacheKey = () => `${shadeKey(m)}|far`;
  return m;
}

/** `top` says how high anything already built stands; `byHand` adds what's not just another house. */
export function buildFar(scene: THREE.Scene, top: (x: number, z: number, wide?: number) => number, byHand?: (M: FarMesh) => void, only?: (i: number) => boolean) {
  const F = store.get(COURSE);
  if (!F) return null;
  const M = new FarMesh(), group = new THREE.Group(), C = F.v.length / 2, N = F.count;
  byHand?.(M);
  // what's left out: something's been built there already, or it's gone in the sea
  const end = SEA_Y > -500 ? flat(MARKS.end, 0) : null; // nothing but trees on the bluff over the slipway
  const gone: P2[][] = [], stay: [number, number, P2[], number, number][] = [];
  let at = 0;
  for (let i = 0; i < N; i++) {
    const n = F.n[i], a = at;
    at += n;
    if (only && !only(i)) continue;
    const v: P2[] = [], h = (c: number) => F.h[c * N + i] * 0.02, y = h(1);
    let mz = 0, mx = 0;
    for (let j = 0; j < n; j++) {
      v.push([F.v[a + j] * 0.05, F.v[C + a + j] * 0.05]);
      mz += v[j][0] / n;
      mx += v[j][1] / n;
    }
    if (top(mx, mz, 1.5) > y + 1 || v.some((p) => top(p[1], p[0]) > y + 1) || (SEA_Y > -500 && y > SEA_Y && v.some((p) => landAt(p[1], p[0]) < SEA_Y + 1.5)) || (end && Math.hypot(mx - end.x, mz - end.z) < 150 && toRoad(mx, mz).s > MARKS.end - 1)) gone.push(v);
    else stay.push([i, a, v, mz, mx]);
  }
  const within = (p: P2[], z: number, x: number) => p.every((q, j) => { const w = p[(j + 1) % p.length]; return (w[1] - q[1]) * (z - q[0]) - (w[0] - q[0]) * (x - q[1]) < 0.02; });
  // how high the walls of whatever stands at a point go, if anything does
  const near = new Map<string, number[]>();
  stay.forEach(([, , v], j) => {
    const zs = v.map((p) => Math.floor(p[0] / 16)), xs = v.map((p) => Math.floor(p[1] / 16));
    for (let z = Math.min(...zs); z <= Math.max(...zs); z++) for (let x = Math.min(...xs); x <= Math.max(...xs); x++) {
      const k = `${z},${x}`, l = near.get(k);
      if (l) l.push(j); else near.set(k, [j]);
    }
  });
  const eaveAt = (z: number, x: number, not: number) => {
    let y = -Infinity;
    for (const j of near.get(`${Math.floor(z / 16)},${Math.floor(x / 16)}`) ?? []) if (stay[j][0] !== not && within(stay[j][2], z, x)) y = Math.max(y, F.h[2 * N + stay[j][0]] * 0.02);
    return y;
  };
  for (const [i, a, v, mz, mx] of stay) {
    const n = v.length, h = (c: number) => F.h[c * N + i] * 0.02, b = (c: number) => F.b[c * N + i], y = h(1), r = toRoad(mx, mz);
    // a wall that was shared with something that isn't there any more has to go down to the ground
    const kinds = F.k.slice(a, a + n);
    for (let j = 0; j < n; j++) if (kinds[j] > 1) {
      const p = v[j], q = v[(j + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, z = (p[0] + q[0]) / 2 + ((q[1] - p[1]) / l) * 0.6, x = (p[1] + q[1]) / 2 - ((q[0] - p[0]) / l) * 0.6;
      if (gone.some((g) => Math.abs(g[0][0] - z) < 60 && Math.abs(g[0][1] - x) < 60 && within(g, z, x))) kinds[j] = kinds[j] === 4 ? 0 : 1;
      // nor can a roof run on into something that's lower than it is
      else if (kinds[j] === 3 && eaveAt(z, x, i) < h(2) - 0.9 * (b(1) / 200)) kinds[j] = 1;
    }
    putUp(M, v, kinds, { base: h(0), y, eave: h(2), ridge: h(3), pitch: b(0) / 100, ks: b(1) / 200, look: b(2), seed: b(3) / 255, floors: b(4), pots: !PLATFORM.mobile && Math.abs(r.u) < 170, id: i });
  }
  for (const m of M.build(farMaterial())) group.add(m);
  scene.add(group);
  return group;
}
export const farCount = () => store.get(COURSE)?.count ?? 0;
