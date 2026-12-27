import * as THREE from 'three';
import { baseH, edge, flat } from '../world/Road';
import { BK, City, F, LF, P2, P3, Pen, RT, Stuff, TP, UN } from './Mesher';
import { board, sash } from './Front';
import { mul, P, tint } from './Styles';
import { blob } from './Monuments';
import type { WallSpec } from './Walls';
import { INK } from './Signs';

/**
 * The castle's front door, as it was put up in 1888: a square block with an arch through it, Bruce
 * and Wallace in niches on either side, the royal arms over the top and lower wings running out to
 * the ditch. Everything's in metres at about four fifths of full size.
 */
const RUB: Stuff = { m: 'rubble', t: mul(tint('rubble', '#96785a'), 1) }, OLD: Stuff = { m: 'rubble', t: tint('rubble', '#776a58') };
const CUT: Stuff = { m: 'dressed', t: tint('dressed', '#9c7f62') }, DIM: Stuff = { m: 'dressed', t: mul(tint('dressed', '#9c7f62'), 0.55) };
const SLATE: Stuff = { m: 'slate', t: tint('slate', '#6b6a66') }, GOLD = P('#c89a3c'), GULES = P('#8e1f1c'), DARK = P('#100e0c');

/** Wall with a round-headed way through it: x0..x1 by y0..y1, the arch w wide springing at ys. */
export function arched(p: Pen, s: Stuff, x0: number, x1: number, y0: number, y1: number, xc: number, w: number, ys: number, z: number, k: readonly [number, number] = [0.8, 1]) {
  const r = w / 2, a = xc - r, b = xc + r, n = 14, sh = (y: number) => k[0] + (k[1] - k[0]) * Math.min(1, (y - y0) / 2.5);
  p.front(s, x0, a, y0, ys, z, [sh(y0), sh(y0), sh(ys), sh(ys)]);
  p.front(s, b, x1, y0, ys, z, [sh(y0), sh(y0), sh(ys), sh(ys)]);
  p.front(s, x0, a, ys, y1, z, sh(ys));
  p.front(s, b, x1, ys, y1, z, sh(ys));
  for (let i = 0; i < n; i++) {
    const t0 = Math.PI - (i / n) * Math.PI, t1 = Math.PI - ((i + 1) / n) * Math.PI;
    const p0: P2 = [xc + Math.cos(t0) * r, ys + Math.sin(t0) * r], p1: P2 = [xc + Math.cos(t1) * r, ys + Math.sin(t1) * r];
    p.poly(s, [[p0[0], p0[1], z], [p1[0], p1[1], z], [p1[0], y1, z], [p0[0], y1, z]], 1);
  }
}
/** The arch's own stones: a ring between two radii, and the soffit running back from it. */
export function ring(p: Pen, s: Stuff, xc: number, ys: number, r0: number, r1: number, y0: number, z: number, back: number, k = 1, n = 14) {
  const at = (t: number, r: number, zz: number): P3 => [xc + Math.cos(t) * r, ys + Math.sin(t) * r, zz];
  for (let i = 0; i < n; i++) {
    const a = Math.PI - (i / n) * Math.PI, b = Math.PI - ((i + 1) / n) * Math.PI;
    p.poly(s, [at(a, r0, z), at(b, r0, z), at(b, r1, z), at(a, r1, z)], k * (0.94 + 0.12 * ((i * 7) % 3) / 2));
    p.poly(s, [at(b, r0, z), at(a, r0, z), at(a, r0, z - back), at(b, r0, z - back)], k * 0.62);
    p.poly(s, [at(a, r1, z), at(b, r1, z), at(b, r1, z - back), at(a, r1, z - back)], k);
  }
  for (const o of [-1, 1]) {
    const a = xc + o * r0, b = xc + o * r1;
    p.front(s, Math.min(a, b), Math.max(a, b), y0, ys, z, k * 0.96);
    if (o < 0) { p.right(s, a, y0, ys, z - back, z, k * 0.7); p.left(s, b, y0, ys, z - back, z, k * 0.9); }
    else { p.left(s, a, y0, ys, z - back, z, k * 0.7); p.right(s, b, y0, ys, z - back, z, k * 0.9); }
  }
}

/** A row of little corbels under a parapet. */
const corbels = (p: Pen, x0: number, x1: number, y: number, z: number, gap = 0.52) => {
  const n = Math.max(1, Math.round((x1 - x0) / gap)), g = (x1 - x0) / n;
  p.city.small(() => { for (let i = 0; i < n; i++) p.box(CUT, x0 + g * (i + 0.24), x0 + g * (i + 0.76), y, y + 0.3, z, z + 0.24, F | LF | RT | UN, 0.95); });
  p.front(DIM, x0, x1, y, y + 0.3, z + 0.01, 0.8);
};
/** Parapet on corbels: solid, coped, with a gap every so often. */
function parapet(p: Pen, x0: number, x1: number, y: number, z: number, h: number, gaps: readonly number[] = [], T = 0.5) {
  corbels(p, x0, x1, y, z);
  const zf = z + 0.26, yb = y + 0.3;
  p.box(RUB, x0, x1, yb, yb + h * 0.55, zf - T, zf, F | LF | RT | BK | UN | TP, 1);
  const cuts = [x0, ...gaps.flatMap((g) => [g - 0.34, g + 0.34]), x1];
  for (let i = 0; i < cuts.length; i += 2) {
    const a = cuts[i], b = cuts[i + 1];
    p.box(RUB, a, b, yb + h * 0.55, yb + h, zf - T, zf, F | LF | RT | BK, 1);
    p.run(CUT, [[zf, yb + h], [zf + 0.09, yb + h + 0.03], [zf + 0.09, yb + h + 0.14], [zf - T * 0.6, yb + h + 0.34], [zf - T - 0.06, yb + h + 0.14], [zf - T - 0.06, yb + h]], a - 0.05, b + 0.05, LF | RT, [0.6, 0.95, 1.05, 1.1, 1, 0.8]);
  }
}
/** A corner round, corbelled out in steps, with cannon spouts. */
function round(p: Pen, x: number, z: number, y: number, r: number, h: number) {
  p.turn(CUT, x, z, [[r * 0.3, y - 1.1], [r * 0.62, y - 0.8], [r * 0.62, y - 0.62], [r * 0.84, y - 0.5], [r * 0.84, y - 0.3], [r, y - 0.18], [r, y]], 14, [0.5, 0.7, 0.8, 0.72, 0.85, 0.78, 0.95]);
  p.turn(RUB, x, z, [[r, y], [r, y + h]], 14, [0.95, 1.02]);
  p.turn(CUT, x, z, [[r, y + h * 0.5], [r + 0.07, y + h * 0.52], [r + 0.07, y + h * 0.6], [r, y + h * 0.62]], 14, [0.7, 1, 1, 0.85]);
  p.turn(CUT, x, z, [[r, y + h], [r + 0.09, y + h + 0.03], [r + 0.09, y + h + 0.13], [r * 0.7, y + h + 0.28], [0.01, y + h + 0.3]], 14, [0.6, 0.95, 1.05, 1.1, 1.05]);
}

/** The lion, rampant, near enough. */
export function arms(p: Pen, x: number, y: number, z: number, k = 1) {
  const sh: P2[] = [[-0.42, 0.5], [-0.42, 0.0], [-0.36, -0.26], [-0.2, -0.46], [0, -0.58], [0.2, -0.46], [0.36, -0.26], [0.42, 0.0], [0.42, 0.5]];
  const out = (g: number, zz: number, s: Stuff) => p.poly(s, sh.map(([a, b]) => [x + a * k * g, y + b * k * g, zz] as P3), 1);
  out(1.16, z + 0.05, GOLD);
  out(1, z + 0.07, GULES);
  const b = (dx: number, dy: number, rx: number, ry: number, a = 0) => {
    const c = Math.cos(a), s = Math.sin(a), pts: P3[] = Array.from({ length: 9 }, (_, i) => { const t = (i / 9) * Math.PI * 2, u = Math.cos(t) * rx, v = Math.sin(t) * ry; return [x + (dx + u * c - v * s) * k, y + (dy + u * s + v * c) * k, z + 0.09]; });
    p.poly(GOLD, pts, 1);
  };
  b(-0.02, 0.0, 0.1, 0.2, 0.35); b(-0.12, 0.24, 0.1, 0.09); b(-0.02, 0.2, 0.09, 0.1); b(-0.2, 0.08, 0.13, 0.035, 0.7); b(-0.16, -0.02, 0.12, 0.035, 0.2);
  b(0.06, -0.22, 0.05, 0.14, -0.4); b(-0.06, -0.26, 0.04, 0.13, 0.5); b(0.2, 0.0, 0.03, 0.16, -0.3); b(0.24, 0.18, 0.06, 0.05);
  // crown over it, supporters each side
  p.box(GOLD, x - 0.34 * k, x + 0.34 * k, y + 0.64 * k, y + 0.74 * k, z, z + 0.14, F | LF | RT | TP);
  for (let i = -2; i <= 2; i++) blob(p, GOLD, x + i * 0.15 * k, y + (0.86 - Math.abs(i) * 0.03) * k, z + 0.08, 0.055 * k, 0.12 * k, 0.05, 7, 5);
}

/** The walls down either side of the esplanade. */
export const ESPLANADE: WallSpec[] = [-1, 1].map((side) => ({ side: side as 1 | -1, s0: -48.5, s1: -4.5, h: 0.95, t: 0.62, drop: 4, back: 8.6 - edge(-28, side), piers: 9, stone: 'soot' }));

/** `s` is where the front of it stands; it faces down the route. Returns where the flag flies from. */
export function gatehouse(city: City, s: number) {
  const O = flat(s, 0).clone(), g = baseH(s);
  city.at(O.x, O.z);
  // the right-hand end of the front, as you face it, is the north
  const p = new Pen(city).face(O.x, O.z, 1, 0), H = 8.3, C = 5.1, AW = 3.3, ys = g + 2.75, y0 = g - 5;
  // ------------------------------------------------ the block in the middle
  const zp = 0;
  arched(p, RUB, -C, C, g - 0.3, g + 5.05, 0, AW + 1.24, ys, zp, [0.72, 1]);
  p.front(RUB, -C, C, y0, g - 0.3, zp, 0.7);
  // three orders of moulding, stepping in, and the way through
  ring(p, CUT, 0, ys, AW / 2 + 0.62, AW / 2 + 0.84, g - 0.1, zp + 0.09, 0.09, 1.02);
  ring(p, CUT, 0, ys, AW / 2 + 0.4, AW / 2 + 0.62, g - 0.1, zp - 0.02, 0.3, 0.9);
  ring(p, CUT, 0, ys, AW / 2 + 0.2, AW / 2 + 0.4, g - 0.1, zp - 0.22, 0.3, 0.8);
  ring(p, CUT, 0, ys, AW / 2, AW / 2 + 0.2, g - 0.1, zp - 0.42, 3.4, 0.7);
  // doors, studded, standing half open on the dark
  const zd = zp - 3.6;
  p.front(DARK, -AW / 2 - 0.1, AW / 2 + 0.1, g - 0.1, ys + AW / 2, zd, 0.5);
  for (const o of [-1, 1]) {
    const q = p.turned(o < 0 ? -AW / 2 + 0.02 : AW / 2 - 0.62, o < 0 ? zd + 1.6 : zd + 0.1, o < 0 ? 1.2 : -1.2), oak = P('#3a281a');
    q.box(oak, 0, 1.6, g + 0.05, ys + 0.5, -0.05, 0.05, F | LF | RT | BK | TP, 0.8);
    city.small(() => { for (let i = 0; i < 5; i++) for (let j = 0; j < 7; j++) q.box(P('#15130f'), 0.12 + i * 0.32, 0.2 + i * 0.32, g + 0.3 + j * 0.42, g + 0.38 + j * 0.42, 0.05, 0.08, F | LF | RT | TP); });
  }
  // over the arch: motto, and a framed panel with the arms between two wee windows
  p.box(P('#1d2f4d'), -1.62, 1.62, g + 5.3, g + 5.62, zp, zp + 0.14, F | LF | RT | TP | UN);
  board(p, -1.62, 1.62, g + 5.3, g + 5.62, zp + 0.142, P('#1d2f4d').t, INK.gold, 'NEMO ME IMPUNE LACESSIT', 'serif', 0.62, 0.92);
  const pa = g + 5.72, pb = g + 7.3, pw = 1.95;
  p.front(RUB, -C, -pw, g + 5.05, H + g, zp, 1);
  p.front(RUB, pw, C, g + 5.05, H + g, zp, 1);
  p.front(RUB, -pw, pw, g + 5.05, pa, zp, 1);
  p.front(RUB, -pw, pw, pb, H + g, zp, 1);
  p.front(CUT, -pw, pw, pa, pb, zp - 0.24, [0.75, 0.75, 0.55, 0.55]);
  p.left(CUT, pw, pa, pb, zp - 0.24, zp, 0.75);
  p.right(CUT, -pw, pa, pb, zp - 0.24, zp, 0.75);
  p.top(CUT, -pw, pw, pa, zp - 0.24, zp, 0.95);
  p.under(CUT, -pw, pw, pb, zp - 0.24, zp, 0.5);
  for (const o of [-1, 1]) {
    p.box(CUT, o * 1.28 - 0.52, o * 1.28 + 0.52, pa + 0.1, pb - 0.1, zp - 0.24, zp - 0.1, F | LF | RT, 0.95);
    p.sash(o * 1.28 - 0.36, o * 1.28 + 0.36, pa + 0.28, pb - 0.28, zp - 0.09, tint('dressed', '#4d4030'), sash(2, 3, 2), 31 + o, 0.5);
    p.box(CUT, o * 1.95 - 0.16, o * 1.95 + 0.16, pa - 0.15, pb + 0.1, zp, zp + 0.16, F | LF | RT | UN, 1);
  }
  arms(p, 0, (pa + pb) / 2 - 0.05, zp - 0.2, 0.98);
  p.run(CUT, [[zp, pb + 0.02], [zp + 0.3, pb + 0.16], [zp + 0.3, pb + 0.3], [zp, pb + 0.5]], -pw - 0.3, pw + 0.3, LF | RT, [0.5, 0.9, 1.05, 1.1]);
  corbels(p, -pw - 0.1, pw + 0.1, pb - 0.16, zp + 0.02, 0.4);
  // the niches
  for (const o of [-1, 1]) {
    const x = o * 3.35, n0 = g + 1.7, n1 = g + 4.1;
    p.box(CUT, x - 0.62, x + 0.62, n0 - 0.05, n1 + 0.1, zp, zp + 0.1, F | LF | RT, 1);
    p.front(DARK, x - 0.46, x + 0.46, n0, n1, zp + 0.105, 0.9);
    p.turn(CUT, x, zp + 0.1, [[0.05, n0 - 0.95], [0.18, n0 - 0.7], [0.2, n0 - 0.56], [0.4, n0 - 0.3], [0.5, n0 - 0.24], [0.56, n0 - 0.14], [0.56, n0], [0.02, n0 + 0.01]], 12, [0.5, 0.75, 0.8, 0.7, 0.8, 0.9, 1.05, 1.05], 0, Math.PI);
    // the canopy, a little crown of gables
    p.turn(CUT, x, zp + 0.1, [[0.5, n1 - 0.14], [0.6, n1 + 0.02], [0.6, n1 + 0.2], [0.44, n1 + 0.3], [0.4, n1 + 0.58], [0.2, n1 + 0.7], [0.05, n1 + 1.25], [0.01, n1 + 1.3]], 8, [0.45, 0.9, 1, 1.05, 0.95, 1, 1, 1], 0, Math.PI);
    city.small(() => { for (let i = 0; i <= 4; i++) { const t = (i / 4) * Math.PI; p.box(CUT, x - Math.cos(t) * 0.58 - 0.05, x - Math.cos(t) * 0.58 + 0.05, n1 - 0.05, n1 + 0.62, zp + 0.1 + Math.sin(t) * 0.58 - 0.05, zp + 0.1 + Math.sin(t) * 0.58 + 0.05, F | LF | RT | TP | BK, 1); } });
  }
  // arrow slits
  const slit = (x: number, y: number, z: number, w = 0.13, h = 1.0) => { p.box(CUT, x - w / 2 - 0.14, x + w / 2 + 0.14, y - 0.14, y + h + 0.14, z, z + 0.05, F | LF | RT | TP | UN, 1); p.front(DARK, x - w / 2, x + w / 2, y, y + h, z + 0.055); };
  for (const o of [-1, 1]) slit(o * 4.55, g + 5.9, zp, 0.16, 0.9);
  // parapet, corner rounds and the roof behind
  parapet(p, -C + 0.75, C - 0.75, g + H, zp, 1.25, [-2.2, 0, 2.2]);
  const D = 7.5, [, rt, bk, lf] = [p, p.turned(C, 0, Math.PI / 2), p.turned(C, 0, Math.PI / 2).turned(D, 0, Math.PI / 2), p.turned(C, 0, Math.PI / 2).turned(D, 0, Math.PI / 2).turned(2 * C, 0, Math.PI / 2)];
  for (const [q, L] of [[rt, D], [bk, 2 * C], [lf, D]] as const) { q.front(RUB, 0, L, y0, g + H, 0, [0.7, 0.7, 1, 1]); parapet(q, 0.6, L - 0.6, g + H, 0, 1.25, [L * 0.33, L * 0.67]); }
  for (const [x, z] of [[-C, 0], [C, 0], [-C, -D], [C, -D]]) round(p, x + (x < 0 ? 0.25 : -0.25), z + (z < 0 ? 0.25 : -0.25), g + H + 0.3, 0.98, 1.5);
  p.top({ m: 'dressed', t: tint('dressed', '#6c665c') }, -C, C, g + H + 0.3, -D, 0, 0.7);
  city.small(() => { for (const x of [-3.2, -1.1, 1.1, 3.2]) { p.turn(P('#23211d'), x, zp + 0.55, [[0.001, g + H + 0.36], [0.07, g + H + 0.36], [0.07, g + H + 0.5], [0.001, g + H + 0.5]], 7); p.box(P('#23211d'), x - 0.055, x + 0.055, g + H + 0.36, g + H + 0.48, zp + 0.2, zp + 0.8, F | LF | RT | TP | UN); } });
  // the crow-stepped guardhouse, looking over the top
  const roof = (x0: number, x1: number, z0: number, z1: number, e: number, r: number, end: boolean) => {
    const m = (z0 + z1) / 2, d = (z1 - z0) / 2;
    p.poly(SLATE, [[x0, e, z1], [x1, e, z1], [x1, r, m], [x0, r, m]], 1);
    p.poly(SLATE, [[x1, e, z0], [x0, e, z0], [x0, r, m], [x1, r, m]], 0.9);
    p.box(OLD, x0, x1, y0, e, z0, z1, F | LF | RT | BK, 0.95);
    for (const x of end ? [x0, x1] : [x1]) for (let i = 0, n = 7; i < n; i++) p.box(CUT, x - 0.22, x + 0.22, e - 0.1, e + ((r - e) * (i + 1)) / n + 0.12, m - d * (1 - i / n), m + d * (1 - i / n), F | LF | RT | BK | TP, 0.95);
  };
  roof(-4.2, 2.6, -13.5, -8.2, g + 8.6, g + 12, true);
  p.box(OLD, -3.0, -1.7, g + 10, g + 13.4, -11.4, -10.4, F | LF | RT | BK, 1);
  p.box(CUT, -3.1, -1.6, g + 13.4, g + 13.65, -11.5, -10.3, F | LF | RT | BK | TP, 1);
  roof(4.4, 11.5, -10.5, -5.5, g + 5.6, g + 8.8, true);
  // ------------------------------------------------ the wings
  const wing = (x0: number, x1: number, h: number, z: number, cuts: number[]) => {
    p.front(RUB, x0, x1, g - 0.3, g + h, z, [0.74, 0.74, 1, 1]);
    p.front(RUB, x0, x1, y0, g - 0.3, z, 0.7);
    p.box(RUB, x0, x1, y0, g + h, z - 3.6, z, LF | RT | BK | TP, 0.86);
    parapet(p, x0, x1, g + h, z, 0.85, cuts);
  };
  wing(-12.6, -C, 5.0, -0.5, [-11, -8.8, -6.7]);
  wing(C, 10.2, 5.4, -0.5, [6.6, 8.6]);
  for (const x of [-10.8, -8.0, 6.7]) slit(x, g + 1.5, -0.5, 0.16, 1.1);
  for (const x of [8.0, 8.9]) slit(x, g + 1.7, -0.5, 0.42, 0.95);
  round(p, 10.0, -0.7, g + 5.4 + 0.3, 0.8, 1.0);
  round(p, -12.4, -0.7, g + 5.0 + 0.3, 0.8, 1.0);
  // walls out to the edges of the ditch
  for (const [a, b, h, z] of [[10.2, 20, 3.2, 1.6], [-19, -12.6, 2.9, -0.8]] as const) {
    const st: Stuff = a > 0 ? { m: 'ashlar', t: tint('ashlar', '#ad9470') } : OLD;
    p.box(st, a, b, y0, g + h, z - 0.8, z, F | LF | RT | BK, 1);
    p.run(CUT, [[z, g + h], [z + 0.1, g + h + 0.03], [z + 0.1, g + h + 0.16], [z - 0.4, g + h + 0.4], [z - 0.9, g + h + 0.16], [z - 0.9, g + h]], a - 0.05, b + 0.05, LF | RT, [0.6, 0.95, 1.05, 1.1, 1, 0.8]);
  }
  // cressets burning either side of the bridge
  for (const o of [-1, 1]) {
    const x = o * 5.9, z = 1.1, i = P('#191a1b');
    p.turn(i, x, z, [[0.2, g - 0.1], [0.2, g + 0.12], [0.06, g + 0.2], [0.05, g + 1.75], [0.1, g + 1.8], [0.26, g + 2.15], [0.3, g + 2.45]], 9);
    for (let j = 0; j < 8; j++) { const t = (j / 8) * Math.PI * 2; p.box(i, x + Math.cos(t) * 0.29 - 0.02, x + Math.cos(t) * 0.29 + 0.02, g + 2.1, g + 2.62, z + Math.sin(t) * 0.29 - 0.02, z + Math.sin(t) * 0.29 + 0.02, F | LF | RT | BK | TP); }
  }
  return new THREE.Vector3(O.x, g + H + 1.4, O.z - 2.2);
}
