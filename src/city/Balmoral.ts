import * as THREE from 'three';
import { baseH, KERB } from '../world/Road';
import { BK, City, F, LF, P3, Pen, RT, Stuff, TP, UN } from './Mesher';
import { board, dress, HI, Hole, Opening, sash, Skin, stack, wall } from './Front';
import { IRON, mul, P, tint } from './Styles';
import { XMAS } from '../season/Season';
import { around, blob, plot } from './Monuments';
import { arched, ring } from './Gatehouse';
import { INK } from './Signs';

/**
 * The Balmoral, which was the North British Hotel: five tall storeys of browned sandstone round a
 * court, a domed pavilion on each corner, and the clock tower rising sheer from the middle of the
 * Princes Street front to its open iron crown. About three quarters of full size.
 */
const WALL: Stuff = { m: 'ashlar', t: tint('ashlar', '#837561') }, CUT: Stuff = { m: 'dressed', t: tint('dressed', '#8e806c') };
const DIM: Stuff = { m: 'dressed', t: mul(tint('dressed', '#837561'), 0.55) }, SLATE: Stuff = { m: 'slate', t: tint('slate', '#6c7076') };
const LEADS = P('#8d959b'), GILT = P('#c89a3c'), DARK = P('#0f0e0d'), FRAME = tint('dressed', '#c9c4b6');
const K: Skin = { wall: WALL, trim: CUT, low: WALL, slates: SLATE, frame: FRAME, joinery: CUT, margin: 0.13 };

/** Floors, from the pavement: five to the wallhead. */
const FL = [0, 5.1, 9.5, 12.9, 16.3, 19.8] as const, TOP = FL[5];
type Bit = { w: number; kind: 'pavilion' | 'bays' | 'gable' | 'blank'; out?: number };

/** Most of the rooms are taken, at Christmas. */
const glow = (n: number) => { const v = Math.sin(n * 91.7) * 43758.5, h = v - Math.floor(v); return h < (XMAS ? 0.68 : 0.03) ? 0.6 + 0.4 * (((h * 97) % 1) + 0) : 0; };

/** A window of two or three lights with stone between them. */
function lights(p: Pen, x: number, y0: number, w: number, h: number, n: number, seed: number, z: number, hood: Opening['hood'] = 'none', transom = true): Opening {
  const o: Opening = { x0: x - w / 2, x1: x + w / 2, y0, y1: y0 + h, code: sash(n * 2, 2, 0), seed, hood, deep: 0.24, glow: glow(seed) };
  for (let i = 1; i < n; i++) p.box(CUT, x - w / 2 + (w * i) / n - 0.075, x - w / 2 + (w * i) / n + 0.075, y0, y0 + h, z - 0.24, z - 0.04, F | LF | RT, 0.95);
  if (transom) p.box(CUT, x - w / 2, x + w / 2, y0 + h * 0.66, y0 + h * 0.66 + 0.12, z - 0.24, z - 0.06, F | TP | UN, 0.95);
  return o;
}
const hole = (o: Opening): Hole => ({ x0: o.x0, x1: o.x1, y0: o.y0, y1: o.y1 });

/** Little stone pepperpot: a round corbelled out at the corner, with a domed cap and a finial. */
function pot(p: Pen, x: number, z: number, y0: number, y1: number, r: number) {
  const n = HI ? 14 : 9;
  p.turn(CUT, x, z, [[0.05, y0 - r * 1.9], [r * 0.4, y0 - r * 1.3], [r * 0.46, y0 - r * 0.9], [r * 0.8, y0 - r * 0.5], [r * 0.86, y0 - r * 0.2], [r + 0.06, y0], [r + 0.06, y0 + 0.12], [r, y0 + 0.16]], n, [0.55, 0.7, 0.75, 0.75, 0.8, 1, 1.02, 0.95]);
  p.turn(WALL, x, z, [[r, y0 + 0.16], [r, y1]], n, [0.95, 1]);
  p.city.small(() => { for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, q = p.turned(x - Math.cos(a) * (r + 0.005), z + Math.sin(a) * (r + 0.005), a - Math.PI / 2); q.front(DARK, -r * 0.17, r * 0.17, y0 + 0.4, y1 - 0.4, 0.01, 0.9); } });
  p.turn(CUT, x, z, [[r, y1 - 0.1], [r + 0.13, y1], [r + 0.13, y1 + 0.14], [r * 0.98, y1 + 0.2], [r * 0.86, y1 + r * 0.7], [r * 0.5, y1 + r * 1.15], [r * 0.17, y1 + r * 1.3], [r * 0.14, y1 + r * 1.5], [r * 0.26, y1 + r * 1.68], [r * 0.12, y1 + r * 1.9], [0.01, y1 + r * 2.1]], n, [0.6, 1, 1.05, 0.9, 1, 1.06, 0.9, 0.9, 1, 1, 1]);
}

function balusters(p: Pen, x0: number, x1: number, y: number, z: number, h = 0.85) {
  if (x1 - x0 < 0.6) return;
  p.box(CUT, x0, x1, y, y + 0.12, z - 0.26, z, F | TP | BK, 1);
  p.box(CUT, x0, x1, y + h - 0.14, y + h, z - 0.28, z + 0.03, F | TP | BK | UN, 1.04);
  const n = Math.max(1, Math.round((x1 - x0) / 2.8));
  for (let i = 0; i <= n; i++) { const x = x0 + 0.17 + ((x1 - x0 - 0.34) * i) / n; p.box(CUT, x - 0.17, x + 0.17, y, y + h + 0.05, z - 0.3, z + 0.04, F | LF | RT | BK | TP, 1); }
  p.city.small(() => { for (let x = x0 + 0.45; x < x1 - 0.35; x += 0.27) p.turn(CUT, x, z - 0.13, [[0.045, y + 0.12], [0.085, y + 0.3], [0.04, y + h - 0.32], [0.065, y + h - 0.14]], 5); });
}

/** A gable head: segmental or pointed, with a round window in it, on a pair of little pilasters. */
function head(p: Pen, x: number, w: number, y: number, z: number, round: boolean, seed: number) {
  const h = w * (round ? 0.5 : 0.46), n = 10, d = 1.6;
  const pts: P3[] = round ? Array.from({ length: n + 1 }, (_, i): P3 => { const t = Math.PI * (i / n); return [x + Math.cos(t) * (w / 2), y + Math.sin(t) * h, z]; }) : [[x + w / 2, y, z], [x, y + h, z], [x - w / 2, y, z]];
  p.poly(WALL, [[x - w / 2, y, z], ...pts.slice(0, -1)], 0.98);
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], up = (q: P3, g: number): P3 => [x + (q[0] - x) * (1 + g / (w / 2)), y + (q[1] - y) * (1 + g / h) + g * 0.2, q[2]];
    const A = up(a, 0.16), B = up(b, 0.16), fz = (q: P3, zz: number): P3 => [q[0], q[1], zz];
    p.poly(CUT, [fz(a, z + 0.14), fz(A, z + 0.14), fz(B, z + 0.14), fz(b, z + 0.14)], 1.02);
    p.poly(CUT, [fz(A, z + 0.14), fz(A, z - d), fz(B, z - d), fz(B, z + 0.14)], 1.05);
    p.poly(CUT, [fz(a, z), fz(a, z + 0.14), fz(b, z + 0.14), fz(b, z)], 0.6);
  }
  p.box(CUT, x - w / 2 - 0.2, x + w / 2 + 0.2, y - 0.2, y, z - 0.3, z + 0.18, F | LF | RT | TP | UN, 0.98);
  const r = w * 0.13, yc = y + h * (round ? 0.46 : 0.38), disc = (s: Stuff, rr: number, zz: number, k: number) => p.poly(s, Array.from({ length: 12 }, (_, i): P3 => { const t = (i / 12) * Math.PI * 2; return [x + Math.cos(t) * rr, yc + Math.sin(t) * rr, zz]; }), k);
  disc(CUT, r + 0.12, z + 0.05, 1);
  disc(seed % 3 ? DIM : DARK, r, z + 0.06, 0.7);
  blob(p, CUT, x, y + h + 0.42, z - 0.1, 0.13, 0.24, 0.13, 7, 5);
}

/** One side of the block, `L` long, out of `bits` from left to right. */
function side(p: Pen, L: number, g: number, bits: readonly Bit[], seed: number) {
  const y = (f: number) => g + FL[f], sh = (_: number, yy: number) => (yy < g ? 0.65 : yy < g + 1.4 ? 0.8 : yy > g + TOP - 0.7 ? 0.82 : 1);
  let x = 0;
  for (const [i, b] of bits.entries()) {
    const a = x, e = x + b.w, z = b.out ?? 0, xc = (a + e) / 2, sd = seed + i * 40;
    x = e;
    if (z) { p.left(WALL, a, g - 9, g + TOP, 0, z, 0.9); p.right(WALL, e, g - 9, g + TOP, 0, z, 0.9); p.top(LEADS, a, e, g + TOP, 0, z, 0.8); }
    p.front(WALL, a, e, g - 9, g - 0.2, z, 0.7);
    if (b.kind === 'blank') { p.front(WALL, a, e, g - 0.2, g + TOP, z, 0.9); continue; }
    const wide = b.kind !== 'bays', n = wide ? 1 : Math.max(1, Math.round(b.w / 2.9)), bw = b.w / n;
    // ---- two storeys of round-headed windows, or a great bay
    if (!wide) {
      for (let j = 0; j < n; j++) for (const f of [0, 1]) {
        const c = a + (j + 0.5) * bw, w = 1.55, r = w / 2, h = f ? 1.75 : 2.15, y0 = y(f) + (f ? 1.0 : 1.1), ys = y0 + h, u0 = c - bw / 2, u1 = c + bw / 2, yt = y(f + 1);
        p.front(WALL, u0, u1, f ? y(f) : g - 0.2, y0, z, f ? 1 : 0.85);
        arched(p, WALL, u0, u1, y0, yt, c, w, ys, z, [1, 1]);
        ring(p, CUT, c, ys, r - 0.01, r + 0.2, y0, z + 0.05, 0.3, 1);
        p.sash(c - r, c + r, y0, ys, z - 0.24, FRAME, sash(2, 1, 0), sd + j * 5 + f * 70, f ? glow(sd + j * 5) : XMAS ? 0.95 : 0);
        p.poly(XMAS && (!f || glow(sd + j * 5)) ? P('#e8b566') : P('#26303a'), Array.from({ length: 11 }, (_, q): P3 => { const t = (Math.PI * q) / 10; return [c + Math.cos(t) * r, ys + Math.sin(t) * r, z - 0.24]; }), 0.9);
        p.box({ m: 'dressed', t: FRAME }, c - r, c + r, ys - 0.05, ys + 0.05, z - 0.24, z - 0.18, F | TP | UN, 1);
        p.box({ m: 'dressed', t: FRAME }, c - 0.04, c + 0.04, ys, ys + r - 0.02, z - 0.24, z - 0.19, F | LF | RT, 1);
        p.box(CUT, c - r - 0.24, c + r + 0.24, y0 - 0.16, y0, z - 0.24, z + 0.1, F | LF | RT | TP | UN, 1);
        p.box(CUT, c - 0.15, c + 0.15, ys + r + 0.02, ys + r + 0.42, z, z + 0.13, F | LF | RT | TP | UN, 1.05);
      }
      balusters(p, a + 0.1, e - 0.1, y(1) + 0.05, z + 0.32);
      p.top(CUT, a, e, y(1) + 0.05, z, z + 0.32, 1);
      p.under(CUT, a, e, y(1) + 0.05, z, z + 0.32, 0.5);
    } else {
      // a bow: five sides, standing out from the wall, two storeys of it
      const R = b.w * 0.33, out = 1.05, V: [number, number][] = [[xc - R, z], [xc - R * 0.62, z + out], [xc + R * 0.62, z + out], [xc + R, z]];
      p.front(WALL, a, xc - R, g - 0.2, y(2), z, 0.95);
      p.front(WALL, xc + R, e, g - 0.2, y(2), z, 0.95);
      for (let q = 0; q < 3; q++) {
        const [x0, z0] = V[q], [x1, z1] = V[q + 1], l = Math.hypot(x1 - x0, z1 - z0), f = p.turned(x0, z0, -Math.atan2(z1 - z0, x1 - x0));
        const os = [0, 1].map((k) => lights(f, l / 2, y(k) + 1.05, l * (q === 1 ? 0.76 : 0.62), k ? 2.3 : 2.75, q === 1 ? 3 : 1, sd + q * 9 + k * 50, 0));
        wall(f, WALL, 0, l, g - 0.2, y(2), os.map(hole), sh);
        for (const o of os) dress(f, K, o);
        for (const yy of [y(1) - 0.1, y(2) - 0.25]) f.run(CUT, [[0, yy - 0.12], [0.16, yy], [0.16, yy + 0.16], [0, yy + 0.24]], -0.06, l + 0.06, LF | RT, [0.6, 0.95, 1.05, 1.05]);
        if (q === 1 || HI) balusters(f, 0.05, l - 0.05, y(2), 0.06);
      }
      p.poly(LEADS, V.map(([vx, vz]): P3 => [vx, y(2) + 0.02, vz]), 0.8);
      // slits on either side of it
      const so: Opening[] = [];
      for (const o of [-1, 1]) for (const f of [0, 1]) { const c = xc + o * (R + (b.w / 2 - R) / 2); void f; so.push({ glow: glow(sd + f + o * 3), x0: c - 0.3, x1: c + 0.3, y0: y(f) + 1.2, y1: y(f) + 3.0, code: sash(1, 2, 0), seed: sd + f, deep: 0.2 }); }
      if (b.w > 7) for (const o of so) { p.box(CUT, o.x0 - 0.12, o.x1 + 0.12, o.y0 - 0.12, o.y1 + 0.12, z, z + 0.04, F | LF | RT | TP, 1); p.sash(o.x0, o.x1, o.y0, o.y1, z + 0.045, FRAME, o.code, o.seed, o.glow!); }
    }
    // ---- the two storeys under the cornice, and the one over it
    const os: Opening[] = [];
    for (const f of [2, 3, 4]) {
      const h = f === 4 ? 1.95 : 2.05, y0 = y(f) + 0.75;
      if (wide) {
        os.push(lights(p, xc, y0, 2.3, h, 3, sd + f * 7, z, f === 3 ? 'cornice' : 'none'));
        for (const o of [-1, 1]) os.push(lights(p, xc + o * b.w * 0.335, y0, 0.78, h, 1, sd + f * 7 + 1 + o, z, 'none'));
      } else for (let j = 0; j < n; j++) os.push(lights(p, a + (j + 0.5) * bw, y0, f === 4 ? 1.2 : 1.45, h, 2, sd + f * 7 + j * 3, z, f === 2 ? 'cornice' : 'none'));
    }
    wall(p, WALL, a, e, y(2), g + TOP, os.map(hole), sh, z);
    for (const o of os) dress(p, K, o, z);
    // pilaster strips
    for (const xx of wide ? [a + 0.24, e - 0.24] : Array.from({ length: n - 1 }, (_, j) => a + (j + 1) * bw)) p.box(CUT, xx - 0.2, xx + 0.2, y(2) + 0.2, y(4) - 0.55, z, z + 0.12, F | LF | RT, 1);
  }
  // ---- strings, the big cornice, the wallhead
  const line = (yy: number, prof: (z: number) => [number, number][], k: number[]) => { let q = 0; for (const b of bits) { p.run(CUT, prof(b.out ?? 0).map(([z, h]) => [z, yy + h] as const), q - (b.out ? 0.02 : 0), q + b.w + (b.out ? 0.02 : 0), LF | RT, k); q += b.w; } };
  line(y(2), (z) => [[z, -0.2], [z + 0.12, -0.1], [z + 0.12, 0.08], [z, 0.14]], [0.6, 0.95, 1.05, 1.05]);
  line(y(3) + 0.1, (z) => [[z, -0.12], [z + 0.08, -0.06], [z + 0.08, 0.05], [z, 0.1]], [0.6, 0.95, 1.05, 1.05]);
  line(y(4), (z) => [[z, -0.6], [z + 0.08, -0.56], [z + 0.08, -0.34], [z + 0.3, -0.18], [z + 0.52, -0.14], [z + 0.58, 0.04], [z, 0.14]], [0.7, 0.9, 0.6, 0.7, 0.95, 1.05, 1.08]);
  line(g + TOP, (z) => [[z, -0.35], [z + 0.08, -0.3], [z + 0.08, -0.18], [z + 0.34, -0.02], [z + 0.34, 0.1], [z, 0.16]], [0.7, 0.9, 0.65, 0.95, 1.05, 1.06]);
  if (HI) p.city.small(() => { let q = 0; for (const b of bits) { const z = b.out ?? 0, n = Math.round(b.w / 0.44); for (let i = 0; i < n; i++) p.box(CUT, q + ((i + 0.28) * b.w) / n, q + ((i + 0.72) * b.w) / n, y(4) - 0.36, y(4) - 0.17, z + 0.06, z + 0.42, F | LF | RT | UN, 0.95); q += b.w; } });
  // ---- above it
  x = 0;
  for (const [i, b] of bits.entries()) {
    const a = x, e = x + b.w, xc = (a + e) / 2, z = b.out ?? 0, yt = g + TOP + 0.12;
    x = e;
    if (b.kind === 'bays') {
      const n = Math.max(1, Math.round(b.w / 2.9)), bw = b.w / n;
      balusters(p, a + 0.1, e - 0.1, yt, z + 0.12);
      for (let j = 0; j < n; j++) {
        const c = a + (j + 0.5) * bw, big = n < 3 ? j === 0 : j === 1;
        const w = big ? 1.9 : 1.05, h = big ? 1.75 : 1.45, zz = z - 0.55, o = lights(p, c, yt + 0.55, w * 0.62, h, big ? 2 : 1, seed + i * 40 + j + 300, zz, 'none', false);
        wall(p, WALL, c - w / 2, c + w / 2, yt - 0.3, yt + h + 0.75, [hole(o)], () => 1, zz);
        dress(p, K, o, zz);
        for (const [q, xx] of [[p.turned(c + w / 2, zz, Math.PI / 2), 0], [p.turned(c - w / 2, zz - 2.4, -Math.PI / 2), 0]] as const) q.front(LEADS, xx, 2.4, yt - 0.3, yt + h + 0.75, 0, 0.8);
        head(p, c, w + 0.1, yt + h + 0.78, zz, !big, seed + j);
        p.poly(LEADS, [[c - w / 2, yt + h + 0.75, zz], [c + w / 2, yt + h + 0.75, zz], [c + w / 2, yt + h + 0.8, zz - 2.4], [c - w / 2, yt + h + 0.8, zz - 2.4]], 0.9);
      }
    } else if (b.kind !== 'blank') {
      // the attic of a pavilion: a low wall, a pedimented window, a pepperpot at each end
      const h = b.kind === 'gable' ? 4.6 : 1.5, o1 = lights(p, xc, yt + 0.5, 1.7, 1.7, 2, seed + i * 40 + 333, z, 'none', false), w = b.w * 0.5;
      p.front(WALL, a + 0.4, e - 0.4, yt, yt + 0.55, z, 1);
      p.box(CUT, a + 0.4, e - 0.4, yt + 0.5, yt + 0.64, z - 0.4, z + 0.05, F | TP | UN | BK, 1);
      wall(p, WALL, xc - w / 2, xc + w / 2, yt, yt + h + 1.2, [hole(o1)], () => 1, z + 0.02);
      dress(p, K, o1, z + 0.02);
      p.box(WALL, xc - w / 2, xc + w / 2, yt, yt + h + 1.2, z - 2.6, z + 0.02, LF | RT | BK | TP, 0.9);
      if (b.kind === 'gable') { const o2 = { ...o1, y0: yt + 3.2, y1: yt + 5.0 }; p.box(CUT, xc - 0.9, xc + 0.9, o2.y0 - 0.1, o2.y1 + 0.1, z + 0.02, z + 0.06, F | LF | RT | TP, 1); p.sash(xc - 0.78, xc - 0.07, o2.y0, o2.y1, z + 0.065, FRAME, sash(2, 2, 0), seed + 7, 0); p.sash(xc + 0.07, xc + 0.78, o2.y0, o2.y1, z + 0.065, FRAME, sash(2, 2, 0), seed + 8, 0); }
      head(p, xc, w + 0.3, yt + h + 1.25, z + 0.02, b.kind === 'gable', 1);
      for (const xx of [a + 0.55, e - 0.55]) pot(p, xx, z - 0.05, g + FL[4] + 1.0, yt + 1.5, 0.62);
    }
  }
}

export interface Dial { pos: THREE.Vector3; dir: THREE.Vector3; r: number }

/** From `s0` to `s1` on the right-hand side, its front `u` out from the middle of the road. */
export function balmoral(city: City, s0: number, s1: number, u: number): { dials: Dial[]; mast: THREE.Vector3; dir: THREE.Vector3 } {
  const { p, W } = plot(city, 1, s0, s1, u), D = 34, g = baseH((s0 + s1) / 2) + KERB + 0.05, T = 8.4, PV = 8;
  const [f, rt, bk, lf] = around(p, W, D), bays = (W - T - 2 * PV) / 2;
  side(f, W, g, [{ w: PV, kind: 'pavilion', out: 0.35 }, { w: bays, kind: 'bays' }, { w: T, kind: 'blank' }, { w: bays, kind: 'bays' }, { w: PV, kind: 'pavilion', out: 0.35 }], 1100);
  const flank: Bit[] = [{ w: PV, kind: 'pavilion', out: 0.35 }, { w: 5.6, kind: 'bays' }, { w: D - 2 * PV - 11.2, kind: 'gable', out: 0.2 }, { w: 5.6, kind: 'bays' }, { w: PV, kind: 'pavilion', out: 0.35 }];
  side(rt, D, g, flank, 1900);
  side(lf, D, g, flank, 2700);
  // round the back it's plainer
  {
    const os: Opening[] = [], n = 12;
    for (let i = 0; i < n; i++) for (let k = -1; k < 5; k++) { const c = ((i + 0.5) * W) / n, y0 = k < 0 ? g - 3.4 : g + FL[k] + 0.9; os.push({ x0: c - 0.65, x1: c + 0.65, y0, y1: y0 + 2.1, code: sash(2, 2, 0), seed: 3300 + i * 7 + k, glow: glow(3300 + i * 7 + k), deep: 0.2 }); }
    wall(bk, WALL, 0, W, g - 9, g + TOP, os.map(hole), (_, y) => (y < g ? 0.7 : 0.92));
    for (const o of os) dress(bk, K, o);
    bk.run(CUT, [[0, g + TOP - 0.3], [0.3, g + TOP], [0.3, g + TOP + 0.12], [0, g + TOP + 0.2]], 0, W, LF | RT, [0.6, 0.95, 1.05, 1.05]);
  }
  // ------------------------------------------------ roofs: steep slate up from the gutter, lead over the top
  const e = 0.6, up = 3.0, back = 1.9, y = g + TOP + 0.1;
  for (const [q, L] of [[f, W], [rt, D], [lf, D], [bk, W]] as const) {
    q.poly(SLATE, [[e, y, -e], [L - e, y, -e], [L - e - back, y + up, -e - back], [e + back, y + up, -e - back]], 1);
    q.poly(LEADS, [[0, y, 0], [L, y, 0], [L - e, y, -e], [e, y, -e]], 0.75);
  }
  p.top(LEADS, e + back, W - e - back, y + up, -D + e + back, -e - back, 0.85);
  for (const [cx, cz] of [[PV / 2, -PV / 2], [W - PV / 2, -PV / 2], [PV / 2, -D + PV / 2], [W - PV / 2, -D + PV / 2]]) {
    // a square dome in stone, stepped at the foot, with a stack beside it
    const h = 3.35, n = 6, yb = y + 0.4, H = 5.4, at = (t: number) => h * Math.cos(t * 1.32) ** 0.8, yy = (t: number) => yb + H * Math.sin(t * 1.5);
    p.box(WALL, cx - h, cx + h, y - 0.3, yb, cz - h, cz + h, F | LF | RT | BK, 0.95);
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) {
      const q = p.turned(cx, cz, (k * Math.PI) / 2), a = at(i / n), b = at((i + 1) / n);
      q.poly({ m: 'dressed', t: mul(CUT.t, 0.86) }, [[-a, yy(i / n), a], [a, yy(i / n), a], [b, yy((i + 1) / n), b], [-b, yy((i + 1) / n), b]], 1);
    }
    const yt = yy(1);
    p.box(CUT, cx - at(1) - 0.1, cx + at(1) + 0.1, yt - 0.05, yt + 0.28, cz - at(1) - 0.1, cz + at(1) + 0.1, F | LF | RT | BK | TP, 1);
    blob(p, CUT, cx, yt + 0.6, cz, 0.3, 0.42, 0.3, 9, 6);
  }
  const sk = (x: number, z: number, w: number, d: number, h: number, n: number) => stack(p, K, x, z, y + 0.8, y + h, w, d, n, Math.round(x * 5 - z));
  for (const [x, z] of [[PV + 0.4, -2.6], [W - PV - 0.4, -2.6]]) sk(x, z, 1.0, 3.0, 7.8, 6);
  for (const x of [2.7, W - 2.7]) for (const z of [-PV - 0.5, -D / 2 + 4.2, -D / 2 - 4.2, -D + PV + 0.5]) sk(x, z, 3.0, 1.0, 7.2, 6);
  for (const x of [W * 0.3, W * 0.7]) sk(x, -D + 2.6, 1.0, 3.0, 6.8, 6);
  // ------------------------------------------------ the tower
  const tx = W / 2, tz = -T / 2 + 0.9, h = T / 2, yS = g + 33.4, yC = yS + 8.4, dials: Dial[] = [];
  const doorY = g + 4.0;
  for (let k = 0; k < 4; k++) {
    const q = p.turned(tx, tz, (k * Math.PI) / 2), low = k ? g + TOP - 1 : g - 9;
    if (k) q.front(WALL, -h, h, low, yS, h, 0.95);
    else {
      // the front door, with windows over it matching the rest
      q.front(WALL, -h, h, g - 9, g - 0.2, h, 0.7);
      arched(q, WALL, -h, h, g - 0.2, g + FL[1], 0, 2.6, g + 2.9, h, [0.85, 1]);
      ring(q, CUT, 0, g + 2.9, 1.29, 1.6, g - 0.1, h + 0.09, 1.0, 1);
      q.front(P('#2a1a10'), -1.3, 1.3, g - 0.1, g + 4.3, h - 0.9, 0.9);
      q.box(P('#6b4526'), -1.05, 1.05, g, g + 2.7, h - 0.9, h - 0.84, F | TP, 1);
      q.sash(-0.95, -0.08, g + 0.7, g + 2.5, h - 0.82, P('#7a5230').t, sash(1, 2, 0), 91, 0.9);
      q.sash(0.08, 0.95, g + 0.7, g + 2.5, h - 0.82, P('#7a5230').t, sash(1, 2, 0), 92, 0.9);
      const os = [1, 2, 3, 4].map((n) => lights(q, 0, g + FL[n] + (n === 1 ? 1.0 : 0.75), 2.7, n === 1 ? 2.6 : 2.0, 3, 960 + n, h, n === 1 ? 'pediment' : n === 3 ? 'cornice' : 'none'));
      wall(q, WALL, -h, h, g + FL[1], yS, os.map(hole), () => 0.97, h);
      for (const o of os) dress(q, K, o, h);
    }
    // clasping buttresses, strings, slits up the stair
    for (const o of [-1, 1]) q.box(WALL, o > 0 ? h - 1.35 : -h, o > 0 ? h : -h + 1.35, low, yS, h, h + 0.3, F | LF | RT, 1);
    for (const v of [FL[2], FL[4], TOP]) if (!k) q.run(CUT, [[h, g + v - 0.2], [h + 0.42, g + v - 0.05], [h + 0.42, g + v + 0.12], [h, g + v + 0.2]], -h - 0.35, h + 0.35, LF | RT, [0.6, 0.95, 1.05, 1.05]);
    q.run(CUT, [[h, g + 24.4], [h + 0.42, g + 24.55], [h + 0.42, g + 24.75], [h, g + 24.85]], -h - 0.35, h + 0.35, LF | RT, [0.6, 0.95, 1.05, 1.05]);
    for (const v of [22.6, 26.6, 29.4]) for (const o of [-1, 1]) q.box(DARK, o * (h - 0.68) - 0.16, o * (h - 0.68) + 0.16, g + v - 0.6, g + v + 0.6, h + 0.3, h + 0.31, F, 0.8);
    // blind arches between the buttresses, then the great corbelled gallery
    const a0 = -h + 1.35, wA = (T - 2.7) / 5;
    for (let i = 0; i < 5; i++) ring(q, CUT, a0 + (i + 0.5) * wA, yS - 1.9, wA * 0.34, wA * 0.5, yS - 2.7, h + 0.24, 0.24, 0.95, 8);
    q.box(WALL, a0, -a0, yS - 1.35, yS - 0.5, h, h + 0.26, F | UN, 0.95);
    q.run(CUT, [[h + 0.3, yS - 0.9], [h + 0.42, yS - 0.8], [h + 0.42, yS - 0.55], [h + 0.8, yS - 0.2], [h + 0.95, yS - 0.14], [h + 0.95, yS + 0.1], [h, yS + 0.2]], -h - 0.9, h + 0.9, LF | RT, [0.6, 0.85, 0.7, 0.8, 1, 1.06, 1.06]);
    if (HI) city.small(() => { for (let i = 0; i < 15; i++) q.box(CUT, -h + 0.05 + i * 0.59, -h + 0.3 + i * 0.59, yS - 0.6, yS - 0.2, h + 0.36, h + 0.78, F | LF | RT | UN, 0.95); });
    // ---- the clock stage
    const c = h - 0.25;
    q.front(WALL, -c, c, yS + 0.1, yC, c, [0.9, 0.9, 1, 1]);
    q.run(CUT, [[c, yS + 1.1], [c + 0.14, yS + 1.18], [c + 0.14, yS + 1.38], [c, yS + 1.5]], -c, c, 0, [0.6, 0.95, 1.05, 1.05]);
    for (const o of [-1, 1]) { q.box(CUT, o * 2.62 - 0.3, o * 2.62 + 0.3, yS + 1.5, yS + 6.6, c, c + 0.3, F | LF | RT, 1); q.box(CUT, o * 2.62 - 0.4, o * 2.62 + 0.4, yS + 6.6, yS + 6.95, c, c + 0.42, F | LF | RT | UN, 1); }
    const yd = yS + 4.05, R = 2.05;
    q.poly(CUT, Array.from({ length: 32 }, (_, i): P3 => { const t = (i / 32) * Math.PI * 2; return [Math.cos(t) * (R + 0.3), yd + Math.sin(t) * (R + 0.3), c + 0.1]; }), 1);
    for (let i = 0; i < 32; i++) { const t0 = (i / 32) * Math.PI * 2, t1 = ((i + 1) / 32) * Math.PI * 2, P_ = (t: number, r: number, z: number): P3 => [Math.cos(t) * r, yd + Math.sin(t) * r, z]; q.poly(CUT, [P_(t0, R + 0.02, c + 0.22), P_(t0, R + 0.34, c + 0.16), P_(t1, R + 0.34, c + 0.16), P_(t1, R + 0.02, c + 0.22)], 1.05); q.poly(CUT, [P_(t0, R + 0.34, c + 0.16), P_(t0, R + 0.34, c), P_(t1, R + 0.34, c), P_(t1, R + 0.34, c + 0.16)], 0.8); }
    dials.push({ pos: q.world(0, yd, c + 0.15).clone(), dir: q.world(0, yd, c + 1.15).clone().sub(q.world(0, yd, c + 0.15)), r: R });
    q.run(CUT, [[c, yC - 1.35], [c + 0.4, yC - 1.2], [c + 0.5, yC - 1.1], [c + 0.5, yC - 0.9], [c, yC - 0.8]], -c - 0.1, c + 0.1, LF | RT, [0.6, 0.85, 1, 1.05, 1.05]);
    // a gable over each face, a pier at each corner
    q.box(WALL, -1.9, 1.9, yC - 0.85, yC + 1.6, c - 0.7, c + 0.12, F | LF | RT | BK | TP, 1);
    head(q, 0, 3.6, yC + 1.65, c + 0.1, true, 1);
    balusters(q, -c + 0.9, -1.9, yC, c + 0.05);
    balusters(q, 1.9, c - 0.9, yC, c + 0.05);
    pot(q, -c - 0.1, c + 0.1, yS + 2.5, yS + 5.6, 0.88);
    q.box(WALL, -c - 0.42, -c + 0.5, yC - 1.6, yC + 2.0, c - 0.5, c + 0.42, F | LF | RT | BK, 1);
    q.box(CUT, -c - 0.5, -c + 0.58, yC + 2.0, yC + 2.18, c - 0.58, c + 0.5, F | LF | RT | BK | TP | UN, 1);
    blob(q, CUT, -c + 0.04, yC + 2.6, c - 0.04, 0.27, 0.42, 0.27, 9, 6);
    // ---- the roof: swept in, with lead rolls, and a railed platform
    const prof: [number, number][] = [[c - 0.5, yC], [2.7, yC + 2.2], [2.05, yC + 4.2], [1.72, yC + 5.8]];
    for (let i = 0; i < 3; i++) {
      const [r0, y0] = prof[i], [r1, y1] = prof[i + 1];
      q.poly(LEADS, [[-r0, y0, r0], [r0, y0, r0], [r1, y1, r1], [-r1, y1, r1]], 0.95);
      for (let j = -3; j <= 3; j++) q.poly(LEADS, [[(j / 3.4) * r0 - 0.04, y0, r0 + 0.05], [(j / 3.4) * r0 + 0.04, y0, r0 + 0.05], [(j / 3.4) * r1 + 0.04, y1, r1 + 0.05], [(j / 3.4) * r1 - 0.04, y1, r1 + 0.05]], 1.15);
    }
    q.box(LEADS, -1.95, 1.95, yC + 5.75, yC + 5.95, 1.6, 1.95, F | LF | RT | TP | UN, 1);
    q.box(IRON, -1.9, 1.9, yC + 6.65, yC + 6.72, 1.84, 1.91, F | TP | UN | BK, 1);
    for (let i = 0; i <= 8; i++) q.box(IRON, -1.89 + i * 0.4725 - 0.025, -1.89 + i * 0.4725 + 0.025, yC + 5.95, yC + 6.66, 1.85, 1.9, F | LF | RT | BK, 1);
  }
  p.top(LEADS, tx - h, tx + h, yS + 0.1, tz - h, tz + h, 0.8);
  // the crown: eight iron ribs bellied out round a glazed lantern
  const y0 = yC + 5.95, IR = P('#5d6870');
  p.turn(IR, tx, tz, [[0.95, y0], [0.95, y0 + 2.3], [1.1, y0 + 2.4], [1.1, y0 + 2.55], [0.85, y0 + 2.7], [0.62, y0 + 3.3], [0.2, y0 + 4.4], [0.12, y0 + 5.2]], 8, [0.8, 0.9, 1, 1, 1, 1, 1, 1], Math.PI / 8, Math.PI * 2 + Math.PI / 8);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, q = p.turned(tx, tz, a); q.front(P('#26303a'), -0.24, 0.24, y0 + 0.5, y0 + 2.1, 0.9, 1); }
  const rib = (t: number) => (t < 0.45 ? 1.55 + 0.42 * Math.sin((t / 0.45) * Math.PI * 0.75) : 0.14 + 1.7 * Math.cos(((t - 0.45) / 0.55) * (Math.PI / 2)) ** 0.9), ry = (t: number) => y0 + 0.1 + 5.5 * t;
  for (let i = 0; i < 8; i++) {
    const q = p.turned(tx, tz, (i / 8) * Math.PI * 2 + Math.PI / 8), N = 12, w = 0.07;
    for (let j = 0; j < N; j++) {
      const a = j / N, b = (j + 1) / N, r0 = rib(a), r1 = rib(b), v0 = ry(a), v1 = ry(b), d = 0.13;
      q.poly(IR, [[-w, v0, r0], [w, v0, r0], [w, v1, r1], [-w, v1, r1]], 1.1);
      q.poly(IR, [[w, v0, r0 - d], [-w, v0, r0 - d], [-w, v1, r1 - d], [w, v1, r1 - d]], 0.7);
      q.poly(IR, [[w, v0, r0], [w, v0, r0 - d], [w, v1, r1 - d], [w, v1, r1]], 0.9);
      q.poly(IR, [[-w, v0, r0 - d], [-w, v0, r0], [-w, v1, r1], [-w, v1, r1 - d]], 0.9);
      if (j > 1 && j < 11 && j % 2 === 0) blob(q, IR, 0, v0, r0 + 0.1, 0.09, 0.13, 0.1, 6, 4, 0, 1.1); // crockets
    }
  }
  for (const t of [0.22, 0.52, 0.76]) p.turn(IR, tx, tz, [[rib(t) - 0.08, ry(t) - 0.05], [rib(t) + 0.03, ry(t) - 0.05], [rib(t) + 0.03, ry(t) + 0.05], [rib(t) - 0.08, ry(t) + 0.05]], 16, 1);
  blob(p, GILT, tx, y0 + 5.95, tz, 0.3, 0.34, 0.3, 10, 7);
  p.turn(P('#e9e6dc'), tx, tz, [[0.075, y0 + 6.2], [0.05, y0 + 10.6], [0.01, y0 + 10.65]], 7);
  blob(p, GILT, tx, y0 + 10.75, tz, 0.11, 0.11, 0.11, 7, 5);
  // ------------------------------------------------ a glass canopy over the door, and the name
  const fz = tz + h;
  f.box(IRON, tx - 2.6, tx + 2.6, doorY + 0.5, doorY + 0.95, fz + 0.3, fz + 2.9, LF | RT | UN | TP, 0.9);
  board(f, tx - 2.6, tx + 2.6, doorY + 0.5, doorY + 0.95, fz + 2.91, P('#12181f').t, INK.gold, 'THE BALMORAL', 'roman', 0.72, 0.8);
  for (const o of [-1, 1]) f.turn(IRON, tx + o * 2.45, fz + 2.75, [[0.09, g], [0.09, g + 0.2], [0.05, g + 0.3], [0.05, doorY + 0.5]], 8);
  return { dials, mast: p.world(tx, y0 + 10.2, tz).clone(), dir: p.world(tx + 1, 0, tz).clone().sub(p.world(tx, 0, tz)).setY(0) };
}
