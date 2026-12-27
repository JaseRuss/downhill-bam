import { BK, F, LF, P2, P3, Pen, RT, Stuff, TP, UN } from './Mesher';
import { HI } from './Front';
import { mul, P } from './Styles';
import { XMAS } from '../season/Season';

/**
 * Church work: pointed (and round) openings with moulded reveals, bar tracery, leaded glass, stepped
 * buttresses and crocketed pinnacles. Drawn with the same pens as the rest of the town.
 */
export interface Arch {
  /** Middle, springing line, clear width. */
  x: number; ys: number; w: number;
  /** How sharp: the radius over the width. 1 is equilateral, 0.5 a plain half circle. */
  k: number;
}
const N = HI ? 9 : 6;

/** The line of an opening, from the foot of its left side, over the top and down, `off` outside the clear width. */
export function outline(a: Arch, y0: number, off = 0, n = N): P2[] {
  const R = a.w * a.k, c = R - a.w / 2, r = R + off, t1 = Math.acos(Math.max(-1, -c / r)), out: P2[] = [];
  if (y0 < a.ys - 1e-3) out.push([a.x - a.w / 2 - off, y0]);
  for (let i = 0; i <= n; i++) { const t = Math.PI + ((t1 - Math.PI) * i) / n; out.push([a.x + c + Math.cos(t) * r, a.ys + Math.sin(t) * r]); }
  for (let i = n - 1; i >= 0; i--) out.push([2 * a.x - out[out.length - 1 - 2 * (n - 1 - i) - 1][0], out[out.length - 1 - 2 * (n - 1 - i) - 1][1]]);
  if (y0 < a.ys - 1e-3) out.push([a.x + a.w / 2 + off, y0]);
  return out;
}
/** The top of an opening. */
export const crown = (a: Arch, off = 0) => { const R = a.w * a.k, c = R - a.w / 2; return a.ys + Math.sqrt((R + off) ** 2 - c * c); };

/** Mouldings run round an opening: [distance outside the clear width, z], from the outside in. */
export function moulded(p: Pen, s: Stuff, a: Arch, y0: number, prof: readonly P2[], ks: readonly number[]) {
  const lines = prof.map(([o]) => outline(a, y0, o));
  for (let j = 0; j < prof.length - 1; j++) {
    const A = lines[j], B = lines[j + 1], za = prof[j][1], zb = prof[j + 1][1];
    for (let i = 0; i < A.length - 1; i++) {
      p.poly(s, [[B[i][0], B[i][1], zb], [B[i + 1][0], B[i + 1][1], zb], [A[i + 1][0], A[i + 1][1], za], [A[i][0], A[i][1], za]], [ks[j + 1], ks[j + 1], ks[j], ks[j]]);
    }
  }
}

/** A wall with one opening in it, `off` clear of the arch. */
export function pierced(p: Pen, s: Stuff, x0: number, x1: number, y0: number, y1: number, a: Arch, sill: number, off: number, z: number, k: readonly [number, number] = [0.84, 1]) {
  const L = outline(a, sill, off), xl = a.x - a.w / 2 - off, xr = a.x + a.w / 2 + off, e = 0.02;
  const sh = (y: number) => k[0] + (k[1] - k[0]) * Math.min(1, Math.max(0, (y - y0) / 3));
  if (sill > y0) p.front(s, x0, x1, y0, sill, z, [sh(y0), sh(y0), sh(sill), sh(sill)]);
  for (const [xa, xb] of [[x0, xl], [xr, x1]]) {
    p.front(s, xa, xb, sill - (sill > y0 ? e : 0), a.ys, z, [sh(sill), sh(sill), sh(a.ys), sh(a.ys)]);
    p.front(s, xa, xb, a.ys, y1, z, sh(a.ys));
  }
  for (let i = 1; i < L.length - 2; i++) if (L[i + 1][0] - L[i][0] > 1e-4) p.poly(s, [[L[i][0], L[i][1], z], [L[i + 1][0], L[i + 1][1], z], [L[i + 1][0], y1, z], [L[i][0], y1, z]], sh(a.ys));
}

/** A stone bar along a line, bevelled to a narrow face. */
export function bar(p: Pen, s: Stuff, pts: readonly P2[], w: number, zb: number, zf: number, k = 1) {
  const zm = zb + (zf - zb) * 0.45, prof: P2[] = HI ? [[-0.5, zb], [-0.5, zm], [-0.17, zf], [0.17, zf], [0.5, zm], [0.5, zb]] : [[-0.5, zb], [-0.25, zf], [0.25, zf], [0.5, zb]];
  const nn = pts.map((_, i): P2 => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
  });
  const at = (i: number, j: number): P3 => [pts[i][0] + nn[i][0] * prof[j][0] * w, pts[i][1] + nn[i][1] * prof[j][0] * w, prof[j][1]];
  const m = prof.length - 1;
  for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < m; j++) {
    const face = j === (m >> 1) ? 1 : j === 0 || j === m - 1 ? 0.62 : 0.86;
    p.poly(s, [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)], k * face);
  }
}
/** A point of stone sticking into an opening. */
function cusp(p: Pen, s: Stuff, a: P2, b: P2, tip: P2, z: number, k = 0.95) {
  const c = (b[0] - a[0]) * (tip[1] - a[1]) - (b[1] - a[1]) * (tip[0] - a[0]);
  const t = c > 0 ? [a, b, tip] : [b, a, tip];
  p.poly(s, t.map(([x, y]) => [x, y, z] as P3), k);
}
const arcOf = (cx: number, cy: number, r: number, a: number, b: number, n: number): P2[] => Array.from({ length: n + 1 }, (_, i) => { const t = a + ((b - a) * i) / n; return [cx + Math.cos(t) * r, cy + Math.sin(t) * r] as P2; });

/** The cusped head of one light. */
function trefoil(p: Pen, s: Stuff, x: number, w: number, ys: number, t: number, zb: number, zf: number) {
  const a: Arch = { x, ys, w, k: 0.68 }, L = outline(a, ys, 0, 4);
  bar(p, s, L, t * 0.62, zb, zf - 0.03, 0.96);
  if (!HI) return;
  for (const o of [-1, 1]) {
    const q = o < 0 ? L.slice(1, 3) : L.slice(-3, -1), m: P2 = [(q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2];
    cusp(p, s, q[0], q[1], [m[0] - o * w * 0.2, m[1] - w * 0.13], zf - 0.06);
  }
}
/** A ring of stone, foiled. */
export function roundel(p: Pen, s: Stuff, x: number, y: number, r: number, t: number, zb: number, zf: number, foils = 4, turn = 0) {
  bar(p, s, arcOf(x, y, r - t * 0.3, 0, Math.PI * 2, HI ? 16 : 10), t * 0.8, zb, zf);
  if (HI) for (let i = 0; i < foils; i++) {
    const a = turn + (i / foils) * Math.PI * 2, d = 0.34, R = r - t * 0.5;
    cusp(p, s, [x + Math.cos(a - d) * R, y + Math.sin(a - d) * R], [x + Math.cos(a + d) * R, y + Math.sin(a + d) * R], [x + Math.cos(a) * R * 0.52, y + Math.sin(a) * R * 0.52], zf - 0.05);
  }
}

/** Mullions that carry on up in curves and cross: `n` lights. */
function crossing(p: Pen, s: Stuff, a: Arch, sill: number, n: number, t: number, zb: number, zf: number) {
  const lw = a.w / n, R = a.w * a.k, c = R - a.w / 2, x0 = a.x - a.w / 2;
  for (let i = 0; i < n; i++) trefoil(p, s, x0 + (i + 0.5) * lw, lw, a.ys, t, zb, zf);
  for (let i = 1; i < n; i++) {
    const x = x0 + i * lw;
    bar(p, s, [[x, sill], [x, a.ys]], t, zb, zf);
    // one leaning right, one leaning left, each until it meets the arch
    const xr = (x + R + a.x - c) / 2, xl = (x - R + a.x + c) / 2;
    bar(p, s, arcOf(x + R, a.ys, R, Math.PI, Math.acos(Math.max(-1, (xr - x - R) / R)), 5), t, zb, zf - 0.004);
    bar(p, s, arcOf(x - R, a.ys, R, 0, Math.acos(Math.min(1, (xl - x + R) / R)), 5), t, zb, zf - 0.008);
  }
}
/** A pair of lights under a foiled circle, and pairs of pairs. Only for equilateral arches. */
function paired(p: Pen, s: Stuff, x: number, w: number, ys: number, sill: number, depth: number, t: number, zb: number, zf: number) {
  const h = w / 2;
  bar(p, s, [[x, sill], [x, ys]], t, zb, zf);
  roundel(p, s, x, ys + w * 0.559, w / 4, t, zb, zf, depth > 1 ? 6 : 4, depth > 1 ? Math.PI / 6 : Math.PI / 4);
  for (const o of [-1, 1]) {
    const c: Arch = { x: x + (o * h) / 2, ys, w: h, k: 1 };
    bar(p, s, outline(c, ys, 0, 6), t, zb, zf - 0.006);
    if (depth > 1) paired(p, s, c.x, h, ys, sill, depth - 1, t * 0.8, zb, zf - 0.02);
    else trefoil(p, s, c.x, h - t, ys, t, zb, zf - 0.03);
  }
}

const LITE = 7.2; // metres of glass from the bottom of the picture to the top
/** Glass, leaded, filling an opening: eight lights to the picture, `at` the first of them. */
export function leaded(p: Pen, a: Arch, sill: number, z: number, lw: number, at: number, lit = 1) {
  const L = outline(a, sill, 0.02), x0 = a.x - a.w / 2, k = 0.9 / lw;
  p.poly({ m: 'leaded', t: [1, 1, 1] }, [...L].reverse().map(([x, y]) => [x, y, z] as P3), lit, ([x, y]) => [(at + ((x - x0) / lw)) / 8 - p.du, ((y - sill) * k) / LITE - p.dv]);
}

export interface WindowSpec {
  a: Arch; sill: number; lights: number;
  style?: 'crossing' | 'paired';
  /** How deep the glass sits, and how far outside it the mouldings start. */
  deep?: number; off?: number;
  seed?: number; hood?: boolean; bar?: number; blank?: Stuff;
}
/** The whole window: reveal, hood, sill, tracery and glass. The wall round it is `pierced`. */
export function gothic(p: Pen, cut: Stuff, z: number, w: WindowSpec) {
  const { a, sill, lights } = w, deep = w.deep ?? 0.5, off = w.off ?? 0.4, zb = z - deep, t = w.bar ?? Math.min(0.17, 0.07 + a.w * 0.025), zf = zb + 0.24;
  const o = off;
  moulded(p, cut, a, sill, [[o, z], [o, z - 0.05], [o * 0.72, z - 0.09], [o * 0.66, z - deep * 0.34], [o * 0.4, z - deep * 0.4], [o * 0.3, z - deep * 0.68], [0, z - deep * 0.76], [0, zb]], [1, 0.8, 1, 0.72, 0.95, 0.66, 0.86, 0.6]);
  if (w.hood !== false) {
    moulded(p, cut, a, a.ys - 0.12, [[o + 0.2, z], [o + 0.17, z + 0.12], [o + 0.05, z + 0.14], [o - 0.01, z]], [0.95, 1.08, 1, 0.55]);
    if (HI) p.city.small(() => { for (const q of [-1, 1]) p.turn(cut, a.x + q * (a.w / 2 + o + 0.1), z + 0.06, [[0.001, a.ys - 0.38], [0.11, a.ys - 0.28], [0.13, a.ys - 0.16], [0.08, a.ys - 0.08]], 6, 0.95); });
  }
  // the sill, sloped to throw the wet off
  p.poly(cut, [[a.x - a.w / 2 - o, sill - 0.2, z + 0.07], [a.x + a.w / 2 + o, sill - 0.2, z + 0.07], [a.x + a.w / 2 + o, sill + 0.1, zb + 0.02], [a.x - a.w / 2 - o, sill + 0.1, zb + 0.02]], 1.05);
  p.box(cut, a.x - a.w / 2 - o, a.x + a.w / 2 + o, sill - 0.34, sill - 0.2, z, z + 0.07, F | LF | RT | UN, 0.86);
  if (w.blank) p.poly(w.blank, [...outline(a, sill, 0.02)].reverse().map(([x, y]) => [x, y, zb] as P3), 0.8);
  else leaded(p, a, sill, zb + 0.02, a.w / lights, (w.seed ?? 0) % 8, 1);
  if (lights < 2) return trefoil(p, cut, a.x, a.w, a.ys, t, zb, zf);
  if (w.style === 'paired' && (lights === 2 || lights === 4)) paired(p, cut, a.x, a.w, a.ys, sill, lights / 2, t, zb, zf);
  else crossing(p, cut, a, sill, lights, t, zb, zf);
  // saddle bars across the glass
  if (HI) p.city.small(() => { for (let y = sill + 0.75; y < a.ys; y += 0.75) p.front(P('#1a1c1e'), a.x - a.w / 2, a.x + a.w / 2, y, y + 0.025, zb + 0.05, 1); });
}

/** Boards sloping across an opening to let the bells out. */
export function louvred(p: Pen, cut: Stuff, z: number, a: Arch, sill: number, off = 0.22, deep = 0.45, boards = P('#5b5a55')) {
  moulded(p, cut, a, sill, [[off, z], [off * 0.8, z - 0.1], [off * 0.45, z - 0.14], [0, z - deep * 0.6], [0, z - deep]], [1, 0.85, 1, 0.7, 0.5]);
  p.poly(P('#0c0c0d'), [...outline(a, sill, 0.02)].reverse().map(([x, y]) => [x, y, z - deep] as P3), 1);
  p.box(cut, a.x - a.w / 2 - off, a.x + a.w / 2 + off, sill - 0.12, sill, z - 0.1, z + 0.07, F | LF | RT | TP | UN, 1);
  const top = crown(a), grey = boards;
  for (let y = sill + 0.1; y < top - 0.35; y += 0.42) {
    // narrower as the arch closes in
    const R = a.w * a.k, c = R - a.w / 2, d = Math.max(0, y + 0.2 - a.ys), h = d > 0 ? Math.sqrt(Math.max(0, R * R - d * d)) - c : a.w / 2;
    p.poly(grey, [[a.x - h, y, z - deep * 0.35], [a.x + h, y, z - deep * 0.35], [a.x + h, y + 0.3, z - deep * 0.95], [a.x - h, y + 0.3, z - deep * 0.95]], [0.95, 0.95, 0.4, 0.4]);
  }
}

/** A square pinnacle: panelled shaft, a gablet to each side, crockets up the corners, and a finial. */
export function pinnacle(p: Pen, s: Stuff, x: number, z: number, y: number, w: number, h: number, crockets = HI) {
  const sh = h * 0.34, r = w / 2, ys = y + sh, g = w * 0.95;
  p.box(s, x - r, x + r, y, ys, z - r, z + r, F | LF | RT | BK, 0.96);
  p.box(s, x - r * 1.16, x + r * 1.16, y - 0.02, y + 0.1, z - r * 1.16, z + r * 1.16, F | LF | RT | BK | TP | UN, 1);
  const q = r * 0.86, e = r * 1.12;
  p.poly(s, [[x - e, ys, z + e], [x + e, ys, z + e], [x, ys + g, z + r * 0.62]], 1.04);
  p.poly(s, [[x + e, ys, z - e], [x - e, ys, z - e], [x, ys + g, z - r * 0.62]], 1);
  p.poly(s, [[x + e, ys, z + e], [x + e, ys, z - e], [x + r * 0.62, ys + g, z]], 1);
  p.poly(s, [[x - e, ys, z - e], [x - e, ys, z + e], [x - r * 0.62, ys + g, z]], 1);
  p.under(s, x - e, x + e, ys, z - e, z + e, 0.55);
  const T: P3 = [x, y + h, z];
  p.poly(s, [[x - q, ys, z + q], [x + q, ys, z + q], T], [0.9, 0.9, 1.05]);
  p.poly(s, [[x + q, ys, z - q], [x - q, ys, z - q], T], [0.9, 0.9, 1.05]);
  p.poly(s, [[x + q, ys, z + q], [x + q, ys, z - q], T], [0.9, 0.9, 1.05]);
  p.poly(s, [[x - q, ys, z - q], [x - q, ys, z + q], T], [0.9, 0.9, 1.05]);
  const c = Math.max(0.05, w * 0.14);
  p.turn(s, x, z, [[0.001, y + h - c * 2.6], [c * 1.25, y + h - c * 1.1], [c * 0.6, y + h - c * 0.4], [c * 0.9, y + h + c * 0.5], [0.001, y + h + c * 1.8]], 5, 1);
  if (crockets) p.city.small(() => {
    const n = Math.max(3, Math.round((h - sh) / (w * 0.72)));
    for (let i = 1; i < n; i++) { const f = i / n, d = q * (1 - f) + c * 0.4; for (const [i0, j0] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) p.turn(s, x + i0 * d, z + j0 * d, [[0.001, ys + (h - sh) * f - c * 0.7], [c, ys + (h - sh) * f + c * 0.2], [0.001, ys + (h - sh) * f + c * 1.1]], 4, 1); }
  });
}

/** A stepped buttress against a wall at `z`: each stage [top, depth]. */
export function buttress(p: Pen, s: Stuff, cut: Stuff, x: number, w: number, y0: number, z: number, stages: readonly P2[]) {
  let y = y0;
  stages.forEach(([top, d], i) => {
    const nd = stages[i + 1]?.[1] ?? 0, a = x - w / 2, b = x + w / 2, rise = (d - nd) * 1.7;
    p.front(s, a, b, y, top, z + d, [i ? 1 : 0.8, i ? 1 : 0.8, 1, 1]);
    p.left(s, a, y, top, z, z + d, [0.7, 0.92, 0.95, 0.72]);
    p.right(s, b, y, top, z, z + d, [0.92, 0.7, 0.72, 0.95]);
    if (rise > 0.02) p.run(cut, [[z + d, top], [z + d + 0.05, top + 0.02], [z + d + 0.05, top + 0.1], [z + nd, top + 0.1 + rise]], a - 0.03, b + 0.03, LF | RT, [0.6, 0.95, 1.08, 1.02]);
    y = top;
  });
}

/** A parapet cut through in a row of cusped openings. */
export function openwork(p: Pen, s: Stuff, x0: number, x1: number, y: number, h: number, z: number, T = 0.22) {
  p.box(s, x0, x1, y, y + 0.16, z - T, z, F | BK | TP, 0.95);
  p.run(s, [[z, y + h - 0.16], [z + 0.06, y + h - 0.12], [z + 0.06, y + h - 0.03], [z - T / 2, y + h + 0.06], [z - T - 0.06, y + h - 0.03], [z - T - 0.06, y + h - 0.12], [z - T, y + h - 0.16]], x0, x1, LF | RT, [0.6, 0.95, 1.05, 1.1, 1, 0.8, 0.6]);
  const n = Math.max(1, Math.round((x1 - x0) / 0.66)), g = (x1 - x0) / n, ya = y + 0.12, yb = y + h - 0.12;
  if (!HI) return p.front(s, x0, x1, ya, yb, z - T / 2, 0.7);
  const zb = z - T + 0.02, zf = z - 0.03;
  for (let i = 0; i <= n; i++) bar(p, s, [[x0 + i * g, ya], [x0 + i * g, yb]], 0.12, zb, zf);
  for (let i = 0; i < n; i++) {
    const xc = x0 + (i + 0.5) * g, r = g / 2;
    // a quatrefoil, near enough: a lozenge with its sides pushed in
    const ym = (ya + yb) / 2, H = (yb - ya) / 2;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) bar(p, s, a * b > 0 ? [[xc + a * r, ym + b * H * 0.1], [xc + a * r * 0.42, ym + b * H * 0.4], [xc + a * r * 0.1, ym + b * H]] : [[xc + a * r * 0.1, ym + b * H], [xc + a * r * 0.42, ym + b * H * 0.4], [xc + a * r, ym + b * H * 0.1]], 0.085, zb + 0.02, zf - 0.02);
  }
}
/** Notched, coped, solid. */
export function crenels(p: Pen, s: Stuff, cut: Stuff, x0: number, x1: number, y: number, h: number, z: number, T = 0.35, step = 1.5) {
  const n = Math.max(1, Math.round((x1 - x0) / step)), g = (x1 - x0) / n;
  p.box(s, x0, x1, y, y + h * 0.5, z - T, z, F | BK | TP, 0.97);
  for (let i = 0; i < n; i++) {
    const a = x0 + i * g + g * 0.2, b = x0 + (i + 1) * g - g * 0.2;
    p.box(s, a, b, y + h * 0.5, y + h, z - T, z, F | LF | RT | BK, 1);
    p.box(cut, a - 0.05, b + 0.05, y + h, y + h + 0.12, z - T - 0.05, z + 0.06, F | LF | RT | BK | TP | UN, 1.04);
  }
}

/** The way in: orders of moulding stepping back to a pair of oak doors, and a tall gable over. */
export function portal(p: Pen, wall: Stuff, cut: Stuff, a: Arch, y0: number, z: number, o: { off: number; deep: number; gable?: number; red?: boolean }) {
  const { off, deep } = o, prof: P2[] = [], ks: number[] = [], n = 4;
  for (let i = 0; i < n; i++) {
    const f0 = 1 - i / n, f1 = 1 - (i + 0.55) / n, z0 = z - (deep * i) / n;
    prof.push([off * f0, z0], [off * f1, z0 - 0.03], [off * f1 - 0.03, z0 - deep / n + 0.03]);
    ks.push(1.02 - i * 0.08, 0.98 - i * 0.08, 0.55);
  }
  prof.push([0, z - deep]); ks.push(0.6);
  moulded(p, cut, a, y0, prof, ks);
  const zd = z - deep - 0.02, oak = P(o.red ? '#7a1c17' : '#3b2717'), dark = P('#140f0b');
  p.poly(dark, [...outline(a, y0, 0.03)].reverse().map(([x, y]) => [x, y, zd] as P3), 0.9);
  // boarded doors, with the head filled in above them
  const lin = a.ys + 0.02, m = 6;
  for (const q of [-1, 1]) {
    for (let i = 0; i < m; i++) { const w = a.w / 2 / m, xa = a.x + (q < 0 ? -a.w / 2 + i * w : i * w); p.box(oak, xa + 0.012, xa + w - 0.012, y0 + 0.04, lin, zd, zd + 0.05, F | LF | RT, 0.9 + ((i * 7) % 3) * 0.06); }
    if (HI) p.city.small(() => {
      for (const v of [0.22, 0.72]) { const y = y0 + (lin - y0) * v; p.box(P('#17181a'), q < 0 ? a.x - a.w / 2 + 0.02 : a.x + 0.16, q < 0 ? a.x - 0.16 : a.x + a.w / 2 - 0.02, y, y + 0.07, zd + 0.05, zd + 0.075, F | TP | UN | LF | RT, 1); p.turn(P('#17181a'), a.x + q * 0.17, zd + 0.06, [[0.001, y - 0.06], [0.07, y + 0.035], [0.001, y + 0.13]], 5); }
      p.turn(P('#17181a'), a.x + q * 0.1, zd + 0.09, [[0.03, y0 + 1.05], [0.06, y0 + 1.1], [0.03, y0 + 1.15]], 6);
    });
  }
  p.box(cut, a.x - a.w / 2, a.x + a.w / 2, lin, lin + 0.16, zd, zd + 0.12, F | UN | TP, 0.9);
  if (crown(a) > lin + 0.7) roundel(p, cut, a.x, lin + 0.16 + (crown(a) - lin - 0.16) * 0.42, (crown(a) - lin) * 0.33, 0.09, zd, zd + 0.1, 5, Math.PI / 2);
  p.box(cut, a.x - a.w / 2 - off - 0.3, a.x + a.w / 2 + off + 0.3, y0 - 0.5, y0 + 0.03, z - deep, z + 0.18, F | LF | RT | TP, 0.95);
  if (o.gable) {
    // the gable: raking mouldings, crockets, a finial
    const h = crown(a, off) + o.gable, b = a.w / 2 + off + 0.28, y = a.ys + a.w * 0.12, zg = z + 0.24;
    for (const q of [-1, 1]) {
      const A: P2 = [a.x + q * b, y], B: P2 = [a.x, h];
      bar(p, cut, q > 0 ? [B, A] : [A, B], 0.26, z - 0.02, zg, 1.03);
      if (HI) p.city.small(() => { for (let i = 1; i < 6; i++) { const f = i / 6, x = A[0] + (B[0] - A[0]) * f + q * 0.13, v = A[1] + (B[1] - A[1]) * f + 0.1; p.turn(cut, x, z + 0.12, [[0.001, v - 0.05], [0.1, v + 0.06], [0.001, v + 0.18]], 5); } });
      pinnacle(p, cut, a.x + q * (b + 0.12), z + 0.12, y - 0.4, 0.3, 2.0);
    }
    pinnacle(p, cut, a.x, z + 0.12, h - 0.1, 0.2, 1.1, false);
    void wall;
  }
}
/** What the floodlights leave of a stone. */
export const darker = (s: Stuff, k: number): Stuff => ({ m: s.m, t: mul(s.t, k) });
export const LIT = XMAS;
