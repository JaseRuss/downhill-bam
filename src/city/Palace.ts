import { baseH, flat } from '../world/Road';
import { BK, City, F, LF, P3, Pen, RT, Stuff, TP, UN } from './Mesher';
import { HI, lit, sash, stack } from './Front';
import { mul, P, tint } from './Styles';
import { blob, column } from './Monuments';
import { arched, arms, ring } from './Gatehouse';
import type { WallSpec } from './Walls';

/**
 * The Palace of Holyroodhouse, seen as it is from the forecourt: James V's tower on the left, the
 * copy Charles II put up to match it on the right, a low screen with the door in it between them,
 * and what's left of the abbey behind. About four fifths of full size.
 */
const OLD: Stuff = { m: 'rubble', t: tint('rubble', '#96805f') }, NEW: Stuff = { m: 'ashlar', t: tint('ashlar', '#93866b') };
const CUT: Stuff = { m: 'dressed', t: tint('dressed', '#a09074') }, DIM: Stuff = { m: 'dressed', t: mul(tint('dressed', '#a09074'), 0.5) };
const LEADS = P('#8b949b'), SLATE: Stuff = { m: 'slate', t: tint('slate', '#6d7175') }, GILT = P('#c89a3c'), DARK = P('#0e0d0c'), WHITE = P('#e9e6dc');
const FRAME = tint('dressed', '#efece2'), GREY: Stuff = { m: 'rubble', t: tint('rubble', '#8a8478') };

/** The forecourt's own walls, once you're through the gates. */
export const FORECOURT: WallSpec[] = [
  ...([-1, 1] as const).map((side): WallSpec => ({ side, s0: 570.5, s1: 583, h: 0.8, rail: 1.5, t: 0.5, drop: 2, piers: 6.5, stone: 'buff', mat: 'ashlar' })),
  ...([-1, 1] as const).map((side): WallSpec => ({ side, s0: 585, s1: 639, h: 0.75, rail: 1.7, t: 0.5, drop: 3, piers: 9, stone: 'buff', mat: 'ashlar' })),
];

/** A window with a stone margin, on a flat wall. */
function window_(p: Pen, x: number, y: number, w: number, h: number, cols: number, rows: number, seed: number, z = 0) {
  const m = 0.17;
  p.box(CUT, x - w / 2 - m, x + w / 2 + m, y - m, y + h + m, z, z + 0.05, F | LF | RT | TP | UN, 1);
  p.sash(x - w / 2, x + w / 2, y, y + h, z + 0.055, FRAME, sash(cols, rows, 0), seed, lit(seed));
  p.box(CUT, x - w / 2 - m - 0.05, x + w / 2 + m + 0.05, y - m - 0.12, y - m, z, z + 0.13, F | LF | RT | TP | UN, 1.05);
}

const merlons = (p: Pen, s: Stuff, x0: number, x1: number, y: number, z: number, h = 0.75, w = 0.9, gap = 0.6, T = 0.45) => {
  const n = Math.max(1, Math.round((x1 - x0 + gap) / (w + gap))), g = (x1 - x0 + gap) / n;
  for (let i = 0; i < n; i++) {
    const a = x0 + i * g, b = a + g - gap;
    p.box(s, a, b, y, y + h, z - T, z, F | LF | RT | BK, 1);
    p.run(CUT, [[z, y + h], [z + 0.06, y + h + 0.02], [z + 0.06, y + h + 0.1], [z - T / 2, y + h + 0.18], [z - T - 0.06, y + h + 0.1], [z - T, y + h]], a - 0.04, b + 0.04, LF | RT, [0.7, 1, 1.05, 1.1, 1, 0.8]);
  }
};

/** One of the two tower blocks: `x` its middle, `z` the front of the flat wall between its drums. */
function tower(p: Pen, x: number, z: number, g: number, s: Stuff, seed: number) {
  const R = 3.05, C = 3.75, D = 13.5, H = 14.6, seg = HI ? 26 : 16, zc = z - 0.9, y0 = g - 4;
  // the block itself
  p.box(s, x - C - R * 0.75, x + C + R * 0.75, y0, g + H, z - D, z, F | LF | RT | BK, 1);
  p.top(LEADS, x - C - R * 0.75, x + C + R * 0.75, g + H, z - D, z, 0.8);
  const string = (y: number, z0: number, a: number, b: number) => p.run(CUT, [[z0, y], [z0 + 0.12, y + 0.05], [z0 + 0.12, y + 0.2], [z0, y + 0.3]], a, b, 0, [0.6, 1, 1.05, 0.95]);
  for (const y of [g + 4.3, g + 9.1]) string(y, z, x - C + R * 0.8, x + C - R * 0.8);
  // tall windows up the middle, a door at the foot
  window_(p, x, g + 5.3, 1.05, 2.7, 3, 6, seed + 1, z);
  window_(p, x, g + 10.0, 1.05, 2.1, 3, 5, seed + 2, z);
  window_(p, x, g + 12.7, 0.85, 0.8, 3, 2, seed + 3, z);
  window_(p, x, g + 1.9, 0.8, 1.2, 3, 3, seed + 4, z);
  for (const sx of [-1, 1]) {
    const cx = x + sx * C;
    p.turn(s, cx, zc, [[R + 0.18, y0], [R + 0.18, g + 0.7], [R, g + 0.95], [R, g + H - 1.1]], seg, [0.66, 0.92, 0.95, 1]);
    for (const y of [g + 4.3, g + 9.1]) p.turn(CUT, cx, zc, [[R, y], [R + 0.12, y + 0.05], [R + 0.12, y + 0.2], [R, y + 0.3]], seg, [0.6, 1, 1.05, 0.95]);
    // corbelled parapet
    p.turn(DIM, cx, zc, [[R + 0.02, g + H - 1.15], [R + 0.02, g + H - 0.8]], seg, 0.9);
    const n = HI ? 30 : 16;
    p.city.small(() => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, q = p.turned(cx - Math.cos(a) * (R + 0.12), zc + Math.sin(a) * (R + 0.12), a - Math.PI / 2); q.box(CUT, -0.13, 0.13, g + H - 1.2, g + H - 0.82, -0.2, 0.2, F | LF | RT | UN, 1); } });
    p.turn(s, cx, zc, [[R + 0.05, g + H - 0.82], [R + 0.34, g + H - 0.8], [R + 0.34, g + H + 0.35]], seg, [0.5, 0.9, 1]);
    p.turn(CUT, cx, zc, [[R + 0.34, g + H + 0.3], [R + 0.4, g + H + 0.34], [R + 0.4, g + H + 0.46], [R - 0.1, g + H + 0.5], [R - 0.1, g + H - 0.1], [0.01, g + H - 0.08]], seg, [0.7, 1, 1.05, 1, 0.6, 0.7]);
    const m = 9;
    for (let i = 0; i < m; i++) {
      const a = ((i + 0.5) / m) * Math.PI * 2, q = p.turned(cx - Math.cos(a) * (R + 0.34), zc + Math.sin(a) * (R + 0.34), a - Math.PI / 2);
      q.box(s, -0.72, 0.72, g + H + 0.4, g + H + 1.15, -0.45, 0.02, F | LF | RT | BK, 1);
      q.run(CUT, [[0.02, g + H + 1.15], [0.08, g + H + 1.18], [0.08, g + H + 1.27], [-0.2, g + H + 1.36], [-0.5, g + H + 1.27], [-0.5, g + H + 1.15]], -0.76, 0.76, LF | RT, [0.7, 1, 1.05, 1.1, 1, 0.8]);
    }
    // the caphouse and its cone of lead, ribbed
    p.turn(s, cx, zc, [[2.05, g + H], [2.05, g + H + 1.5]], seg, 0.95);
    p.turn(LEADS, cx, zc, [[2.05, g + H + 1.42], [2.42, g + H + 1.5], [2.38, g + H + 1.62], [1.72, g + H + 3.0], [0.98, g + H + 4.8], [0.12, g + H + 6.9]], seg, [0.45, 0.8, 1, 1, 1, 1.02]);
    p.city.small(() => { for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, q = p.turned(cx, zc, a), w = 0.035; q.poly(LEADS, [[-w, g + H + 1.62, 2.41], [w, g + H + 1.62, 2.41], [w * 0.4, g + H + 6.8, 0.16], [-w * 0.4, g + H + 6.8, 0.16]], 1.15); } });
    p.turn(GILT, cx, zc, [[0.1, g + H + 6.8], [0.05, g + H + 7.1], [0.17, g + H + 7.25], [0.19, g + H + 7.38], [0.1, g + H + 7.52], [0.03, g + H + 7.6], [0.02, g + H + 8.5]], 8);
    // windows round it
    for (const [a, y, w, h, r] of [[0.62, 5.4, 0.92, 2.2, 5], [0.62, 10.1, 0.92, 1.9, 4], [0.62, 1.6, 0.7, 1.0, 3], [-0.72, 5.4, 0.92, 2.2, 5], [-0.72, 10.1, 0.92, 1.9, 4], [1.75, 5.4, 0.92, 2.2, 5], [1.75, 10.1, 0.92, 1.9, 4], [0.62, 12.6, 0.8, 0.62, 2]] as const) {
      // the outward sides mirror one another
      const t = sx * a, q = p.turned(cx + Math.sin(t) * (R - 0.05), zc + Math.cos(t) * (R - 0.05), -t);
      if (Math.abs(a) > 1.2 && sx * a * sx < 0) continue;
      window_(q, 0, g + y, w, h, 3, r, seed + Math.round(a * 40 + y * 9) + (sx > 0 ? 500 : 0), 0.06);
    }
  }
  // the parapet between the drums, and the sides
  p.box(s, x - C + 2, x + C - 2, g + H - 0.82, g + H + 0.38, z - 0.3, z + 0.28, F | TP | BK | UN, 1);
  merlons(p, s, x - C + 2.9, x + C - 2.9, g + H + 0.38, z + 0.28);
  const h = Math.PI / 2, W = 2 * (C + R * 0.75), rt = p.turned(x + W / 2, z, h), lf = p.turned(x + W / 2, z, h).turned(D, 0, h).turned(W, 0, h);
  for (const [q, o] of [[rt, 1], [lf, -1]] as const) {
    q.box(s, 0, D, g + H - 0.6, g + H + 0.3, -0.4, 0.2, F | TP | BK | UN, 1);
    merlons(q, s, 0.5, D - 0.2, g + H + 0.3, 0.2);
    for (const a of [5.8, 10.2]) for (const [y, hh, r] of [[5.4, 2.3, 5], [10.1, 1.9, 4], [1.6, 1.0, 3]] as const) window_(q, o > 0 ? a : D - a, g + y, 0.95, hh, 3, r, seed + Math.round(a * 13 + y * 7) + (o > 0 ? 900 : 0));
  }
  // a stack or two standing up behind
  p.box(s, x - 1.6, x + 1.6, g + H, g + H + 2.6, z - D + 1.2, z - D + 2.6, F | LF | RT | BK, 1);
  p.box(CUT, x - 1.75, x + 1.75, g + H + 2.6, g + H + 2.85, z - D + 1.05, z - D + 2.75, F | LF | RT | BK | TP | UN, 1);
  for (let i = 0; i < 5; i++) p.turn(P('#b0784e'), x - 1.2 + i * 0.6, z - D + 1.9, [[0.13, g + H + 2.8], [0.12, g + H + 3.5], [0.02, g + H + 3.52]], 7);
}

/** A balustrade along a wall head. */
function balustrade(p: Pen, x0: number, x1: number, y: number, z: number, every = 4) {
  p.box(CUT, x0, x1, y, y + 0.14, z - 0.34, z, F | TP | BK, 1);
  p.box(CUT, x0, x1, y + 0.78, y + 0.94, z - 0.36, z + 0.03, F | TP | BK | UN, 1.04);
  const n = Math.round((x1 - x0) / every);
  for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n; p.box(CUT, x - 0.24, x + 0.24, y, y + 1.0, z - 0.4, z + 0.05, F | LF | RT | BK | TP, 1); }
  p.city.small(() => { for (let x = x0 + 0.42; x < x1 - 0.3; x += 0.3) p.turn(CUT, x, z - 0.17, [[0.05, y + 0.14], [0.1, y + 0.3], [0.045, y + 0.56], [0.075, y + 0.78]], 6); });
}

/** `s` is where the door is. */
export function palace(city: City, s: number, u = 3.2) {
  const O = flat(s, u).clone(), g = baseH(s) + 0.02;
  city.at(O.x, O.z);
  // you look at it down the route, so left to right runs from the abbey (north) to the park
  const p = new Pen(city).face(O.x, O.z, -1, 0), L = 13.2, H = 7.1, y0 = g - 4;
  // ------------------------------------------------ the screen
  p.front(NEW, -L, L, g - 0.3, g + H, 0, [0.82, 0.82, 1, 1]);
  p.front(NEW, -L, L, y0, g - 0.3, 0, 0.7);
  p.run(CUT, [[0.14, g - 0.3], [0.12, g + 0.1], [0.1, g + 0.5], [0, g + 0.55]], -L, L, 0, [0.7, 0.85, 1, 1.05]);
  p.run(CUT, [[0, g + 3.35], [0.1, g + 3.4], [0.1, g + 3.55], [0, g + 3.65]], -L, L, 0, [0.6, 1, 1.05, 0.95]);
  p.run(CUT, [[0, g + H - 0.75], [0.05, g + H - 0.72], [0.05, g + H - 0.42], [0.2, g + H - 0.32], [0.42, g + H - 0.26], [0.42, g + H - 0.12], [0.5, g + H], [-0.4, g + H + 0.04]], -L, L, 0, [0.7, 0.9, 0.8, 0.6, 0.9, 1, 1.06, 1.06]);
  balustrade(p, -L, -2.4, g + H + 0.04, 0.1);
  balustrade(p, 2.4, L, g + H + 0.04, 0.1);
  p.top(LEADS, -L, L, g + H + 0.02, -8, 0, 0.8);
  for (const o of [-1, 1]) for (let i = 0; i < 4; i++) {
    const x = o * (3.9 + i * 2.5);
    window_(p, x, g + 1.05, 1.0, 1.25, 3, 3, 71 + i + (o > 0 ? 40 : 0));
    window_(p, x, g + 4.2, 1.05, 1.95, 3, 5, 91 + i + (o > 0 ? 40 : 0));
  }
  // ------------------------------------------------ the door: coupled columns, the arms, and a clock under a crown
  const zf = 0.55;
  p.box(CUT, -2.55, 2.55, g - 0.3, g + 7.6, 0, zf, F | LF | RT | TP, 0.96);
  p.box(CUT, -2.75, 2.75, g - 0.3, g + 0.5, 0, 1.45, F | LF | RT | TP, 0.9);
  p.front(P('#3f2415'), -0.95, 0.95, g + 0.02, g + 3.0, zf + 1.0 - 0.95, 0.9);
  p.box(DIM, -1.12, 1.12, g + 0.5, g + 3.2, zf, zf + 0.03, F, 1);
  p.box(P('#54301c'), -0.95, 0.95, g + 0.5, g + 3.05, zf + 0.03, zf + 0.05, F, 1);
  city.small(() => { for (const o of [-1, 1]) for (let j = 0; j < 4; j++) p.box(P('#5e3822'), o * 0.47 - 0.34, o * 0.47 + 0.34, g + 0.68 + j * 0.6, g + 1.14 + j * 0.6, zf + 0.05, zf + 0.09, F | LF | RT | TP | UN, 1); });
  p.box(CUT, -0.95, 0.95, g - 0.3, g + 0.5, 1.4, 1.95, F | LF | RT | TP, 0.95);
  for (const x of [-2.25, -1.5, 1.5, 2.25]) column(p, CUT, x, zf + 0.45, g + 0.5, 3.35, 0.3, 'doric');
  for (const o of [-1, 1]) {
    p.box(CUT, o * 1.88 - 0.85, o * 1.88 + 0.85, g + 3.85, g + 4.15, 0, zf + 0.82, F | LF | RT | UN, 1);
    p.box(DIM, o * 1.88 - 0.83, o * 1.88 + 0.83, g + 4.15, g + 4.5, 0, zf + 0.78, F | LF | RT, 1.7);
    p.run(CUT, [[zf + 0.78, g + 4.5], [zf + 1.06, g + 4.62], [zf + 1.06, g + 4.76], [zf, g + 4.86]], o * 1.88 - 1.1, o * 1.88 + 1.1, LF | RT, [0.55, 1, 1.05, 1.08]);
    // the pair of figures reclining on it
    city.small(() => { for (const [dx, dy, r, h] of [[0.42, 0.22, 0.36, 0.16], [0.02, 0.32, 0.22, 0.24], [-0.16, 0.62, 0.12, 0.14], [0.8, 0.16, 0.26, 0.1]] as const) blob(p, CUT, o * (1.7 + dx), g + 4.85 + dy, zf + 0.6, r, h, 0.2, 8, 6); });
  }
  p.box(CUT, -1.15, 1.15, g + 3.9, g + 7.2, zf, zf + 0.12, F | LF | RT | TP, 1);
  p.box(DIM, -0.92, 0.92, g + 4.15, g + 6.85, zf + 0.12, zf + 0.14, F, 1.5);
  arms(p, 0, g + 5.35, zf + 0.14, 1.35);
  p.run(CUT, [[zf, g + 7.2], [zf + 0.3, g + 7.32], [zf + 0.34, g + 7.5], [zf - 0.5, g + 7.62]], -2.8, 2.8, LF | RT, [0.55, 1, 1.05, 1.08]);
  // clock: an eight-sided drum, faces to the front and sides, gilt crown over
  const yc = g + 7.55, zc = -0.75;
  p.turn(CUT, 0, zc, [[1.5, yc], [1.5, yc + 0.35], [1.22, yc + 0.45], [1.22, yc + 2.15], [1.5, yc + 2.3], [1.5, yc + 2.48], [1.1, yc + 2.55]], 8, [0.8, 0.95, 0.9, 1, 0.7, 1.05, 1.05], Math.PI / 8, Math.PI * 2 + Math.PI / 8);
  for (const a of [0, Math.PI / 2, -Math.PI / 2]) {
    const q = p.turned(Math.sin(a) * 1.13, zc + Math.cos(a) * 1.13, -a), disc = (st: Stuff, r: number, z: number) => q.poly(st, Array.from({ length: 20 }, (_, i): P3 => { const t = (i / 20) * Math.PI * 2; return [Math.cos(t) * r, yc + 1.3 + Math.sin(t) * r, z]; }), 1);
    disc(GILT, 0.6, 0.03);
    disc(P('#10151d'), 0.54, 0.05);
    city.small(() => { for (let i = 0; i < 12; i++) { const t = (i / 12) * Math.PI * 2; q.poly(GILT, [[Math.cos(t - 0.06) * 0.38, yc + 1.3 + Math.sin(t - 0.06) * 0.38, 0.06], [Math.cos(t - 0.05) * 0.5, yc + 1.3 + Math.sin(t - 0.05) * 0.5, 0.06], [Math.cos(t + 0.05) * 0.5, yc + 1.3 + Math.sin(t + 0.05) * 0.5, 0.06], [Math.cos(t + 0.06) * 0.38, yc + 1.3 + Math.sin(t + 0.06) * 0.38, 0.06]], 1); } });
    q.poly(GILT, [[-0.03, yc + 1.3, 0.07], [0.03, yc + 1.3, 0.07], [0.012, yc + 1.75, 0.07], [-0.012, yc + 1.75, 0.07]], 1);
    q.poly(GILT, [[0, yc + 1.27, 0.07], [0.3, yc + 1.42, 0.07], [0.29, yc + 1.45, 0.07], [0, yc + 1.33, 0.07]], 1);
  }
  const yr = yc + 2.55;
  p.turn(CUT, 0, zc, [[1.12, yr], [1.18, yr + 0.08], [1.12, yr + 0.3], [1.0, yr + 0.3]], 16, [0.8, 1, 1.05, 0.7]);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, c = Math.cos(a), d = Math.sin(a), N = 6;
    if (i % 2) blob(p, CUT, c * 1.08, yr + 0.46, zc + d * 1.08, 0.13, 0.2, 0.13, 7, 5);
    else for (let j = 0; j < N; j++) { const t0 = (j / N) * (Math.PI / 2), t1 = ((j + 1) / N) * (Math.PI / 2), r = (t: number) => 0.14 + 1.0 * Math.cos(t) + 0.16 * Math.sin(2 * t), y = (t: number) => yr + 0.3 + 1.15 * Math.sin(t); blob(p, CUT, (c * (r(t0) + r(t1))) / 2, (y(t0) + y(t1)) / 2, zc + (d * (r(t0) + r(t1))) / 2, 0.12, 0.17, 0.12, 6, 4); }
  }
  blob(p, GILT, 0, yr + 1.62, zc, 0.17, 0.17, 0.17, 9, 6);
  p.box(GILT, -0.03, 0.03, yr + 1.75, yr + 2.15, zc - 0.03, zc + 0.03, F | LF | RT | BK | TP);
  p.box(GILT, -0.13, 0.13, yr + 1.92, yr + 1.98, zc - 0.03, zc + 0.03, F | LF | RT | BK | TP);
  // a sentry box each side of it
  for (const o of [-1, 1]) {
    const x = o * 3.5, c = P('#2a3a34');
    p.box(c, x - 0.5, x + 0.5, g, g + 2.15, 0.7, 1.6, LF | RT | BK, 1);
    p.front(WHITE, x - 0.4, x + 0.4, g + 0.05, g + 1.95, 1.05, 0.55);
    p.box(c, x - 0.5, x - 0.38, g, g + 2.15, 1.5, 1.6, F | RT, 1);
    p.box(c, x + 0.38, x + 0.5, g, g + 2.15, 1.5, 1.6, F | LF, 1);
    p.box(c, x - 0.5, x + 0.5, g + 1.92, g + 2.15, 1.5, 1.6, F | UN, 1);
    for (const [a, b, d, e, f] of [[-0.58, 0.58, 1.68, 1.68, 1]] as const) { void f; p.poly(c, [[x + a, g + 2.13, d], [x + b, g + 2.13, e], [x, g + 2.75, 1.15]]); p.poly(c, [[x + b, g + 2.13, d], [x + b, g + 2.13, 0.62], [x, g + 2.75, 1.15]], 0.9); p.poly(c, [[x + a, g + 2.13, 0.62], [x + a, g + 2.13, d], [x, g + 2.75, 1.15]], 0.9); }
  }
  // ------------------------------------------------ the towers
  tower(p, -L - 5.0, 6.2, g, OLD, 210);
  tower(p, L + 5.0, 6.2, g, { m: 'ashlar', t: tint('ashlar', '#988a6c') }, 330);
  // ------------------------------------------------ the great square behind
  const range = (x0: number, x1: number, z0: number, z1: number, h: number, up: number, along: 'x' | 'z', seed: number) => {
    p.box(NEW, x0, x1, y0, g + h, z0, z1, F | LF | RT | BK, 1);
    for (const y of [4.1, 8.2]) p.box(CUT, x0 - 0.08, x1 + 0.08, g + y, g + y + 0.24, z0 - 0.08, z1 + 0.08, F | LF | RT, 1);
    p.box(CUT, x0 - 0.35, x1 + 0.35, g + h - 0.3, g + h, z0 - 0.35, z1 + 0.35, F | LF | RT | BK | TP | UN, 1);
    const e = 0.3, a0 = x0 - e, a1 = x1 + e, b0 = z0 - e, b1 = z1 + e, xm = (a0 + a1) / 2, zm = (b0 + b1) / 2, y = g + h, t = y + up;
    if (along === 'z') {
      const c = (a1 - a0) / 2, A: P3 = [xm, t, b1 - c], B: P3 = [xm, t, b0 + c];
      p.poly(SLATE, [[a0, y, b1], [a1, y, b1], A]);
      p.poly(SLATE, [[a1, y, b1], [a1, y, b0], B, A]);
      p.poly(SLATE, [[a0, y, b0], [a0, y, b1], A, B]);
      p.poly(SLATE, [[a1, y, b0], [a0, y, b0], B]);
    } else {
      const c = (b1 - b0) / 2, A: P3 = [a0 + c, t, zm], B: P3 = [a1 - c, t, zm];
      p.poly(SLATE, [[a0, y, b1], [a1, y, b1], B, A]);
      p.poly(SLATE, [[a1, y, b1], [a1, y, b0], B]);
      p.poly(SLATE, [[a1, y, b0], [a0, y, b0], A, B]);
      p.poly(SLATE, [[a0, y, b0], [a0, y, b1], A]);
    }
    const n = Math.round((x1 - x0) / 2.5);
    for (let i = 0; i < n; i++) for (const [yy, hh, r] of [[5.0, 2.2, 5], [9.1, 1.6, 4]] as const) if (g + yy > g + H) window_(p, x0 + ((x1 - x0) * (i + 0.5)) / n, g + yy, 1.0, hh, 3, r, seed + i * 3 + Math.round(yy), z1);
  };
  range(-L - 4, -L + 3.5, -34, -7, 11.8, 3.2, 'z', 510);
  range(L - 3.5, L + 4, -34, -7, 11.8, 3.2, 'z', 560);
  range(-L - 4, L + 4, -41, -33, 12.4, 3.4, 'x', 610);
  // its pediment, over the far side of the court
  p.poly(CUT, [[-3.6, g + 12.5, -32.6], [3.6, g + 12.5, -32.6], [0, g + 14.7, -32.6]], 1);
  // the mast the standard flies from
  p.turn(WHITE, 0, -30, [[0.09, g + 15.2], [0.05, g + 24], [0.01, g + 24.05]], 8);
  p.turn(GILT, 0, -30, [[0.02, g + 24], [0.13, g + 24.12], [0.02, g + 24.26]], 8);
  // chimneys, a forest of them
  const k = { wall: NEW, low: NEW, trim: CUT, quoin: CUT, frame: FRAME, slates: SLATE, margin: 0.15 } as unknown as Parameters<typeof stack>[1];
  for (const [x, z, w, d, n] of [[-L - 0.2, -10, 0.95, 3.4, 7], [L + 0.2, -10, 0.95, 3.4, 7], [-L - 0.2, -21, 0.95, 2.8, 6], [L + 0.2, -21, 0.95, 2.8, 6], [-7, -37, 2.6, 0.95, 6], [7, -37, 2.6, 0.95, 6], [-L + 3, -8.4, 2.2, 0.9, 5], [L - 3, -8.4, 2.2, 0.9, 5]] as const) stack(p, k, x, z, g + 12, g + 17.6, w, d, n, Math.round(x * 7 + z));
  // ------------------------------------------------ the abbey: one tower, and the end of the nave with the sky through it
  const ax = -L - 21, az = -14, q = p.turned(ax, az, 0);
  arched(q, GREY, 0, 6, g + 7, g + 14.2, 3, 2.2, g + 10.4, 0, [1, 1]);
  ring(q, GREY, 3, g + 10.4, 1.1, 1.4, g + 7.6, 0.08, 0.7, 1.05);
  q.front(DARK, 1.6, 4.4, g + 7.4, g + 12, -1.6, 0.8);
  q.box(CUT, 2.88, 3.12, g + 7.6, g + 11.4, -0.5, -0.3, F | LF | RT, 0.8);
  q.front(GREY, 0, 6, y0, g + 7, 0, [0.7, 0.7, 1, 1]);
  q.box(GREY, 0, 6, y0, g + 14.2, -6, 0, LF | RT | BK | TP, 0.95);
  for (const y of [3.2, 6.6, 14.0]) q.box(CUT, -0.12, 6.12, g + y, g + y + 0.24, -6.12, 0.12, F | LF | RT | TP | BK | UN, 0.9);
  // blind arcades across the front of it
  city.small(() => { for (const y of [0.9, 3.9]) for (let i = 0; i < 5; i++) { ring(q, CUT, 0.75 + i * 1.12, g + y + 1.5, 0.38, 0.5, g + y, 0.08, 0.08, 0.95, 7); q.front(DIM, 0.4 + i * 1.12, 1.1 + i * 1.12, g + y, g + y + 1.5, 0.02, 0.8); } });
  // the west doorway and the broken gable next to it
  const w = p.turned(ax + 6, az - 1, 0);
  arched(w, GREY, 0, 7.4, g - 0.3, g + 6.6, 3.7, 3.0, g + 2.6, 0, [0.75, 1]);
  for (let i = 0; i < 4; i++) ring(w, CUT, 3.7, g + 2.6, 1.5 - i * 0.2, 1.7 - i * 0.2, g - 0.2, 0.1 - i * 0.22, 0.26, 1 - i * 0.12);
  w.front(DARK, 2.6, 4.8, g - 0.2, g + 4, -0.8, 1);
  arched(w, GREY, 0, 3.7, g + 6.6, g + 11.2, 2.0, 1.7, g + 9, 0, [1, 1]);
  arched(w, GREY, 3.7, 7.4, g + 6.6, g + 11.2, 5.4, 1.7, g + 9, 0, [1, 1]);
  for (const [x0, x1, y] of [[0, 1.3, 13.2], [1.3, 2.3, 12.4], [2.3, 3.5, 11.9], [5.6, 6.6, 12.0], [6.6, 7.4, 13.6]]) w.box(GREY, x0, x1, g + 11.2, g + y, -0.7, 0, F | LF | RT | TP | BK, 1);
  w.box(GREY, 0, 7.4, g - 1, g + 6.6, -0.7, -0.68, BK, 0.9);
  return { x: O.x, z: O.z, g };
}
