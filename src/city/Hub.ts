import { baseH, flat, fromStreet, KERB, STREETS, toRoad } from '../world/Road';
import { BK, City, F, LF, P2, P3, Pen, RT, Stuff, TP, UN } from './Mesher';
import { HI, railings } from './Front';
import { mul, P, tint } from './Styles';
import { around, plot } from './Monuments';
import type { WallSpec } from './Walls';
import { Arch, bar, buttress, crown, gothic, louvred, moulded, openwork, outline, pierced, pinnacle, portal, roundel } from './Gothic';

/**
 * The Highland Tolbooth Kirk, black as the Earl of Hell's waistcoat, and since 1999 the Hub. It
 * stands where Castlehill and Johnston Terrace part, its steeple looking down the Lawnmarket:
 * Gillespie Graham and Pugin's, 1845, and at 74 metres the tallest thing in the Old Town.
 */
const SOOT: Stuff = { m: 'ashlar', t: tint('ashlar', '#5d5344') }, CUT: Stuff = { m: 'dressed', t: tint('dressed', '#64594a') }, BLACK: Stuff = { m: 'dressed', t: tint('dressed', '#464038') };
import { BLANK, INK, letter } from './Signs';
const SLATE: Stuff = { m: 'slate', t: tint('slate', '#4f5055') }, FLAG: Stuff = { m: 'dressed', t: tint('dressed', '#8b8577') };
const DARK = P('#0b0a09'), GILT = P('#d2a23f'), IRON = P('#17191b'), RUST = P('#c2521f');
const string = (p: Pen, x0: number, x1: number, y: number, z = 0, d = 0.16, ends = LF | RT) => p.run(CUT, [[z, y - 0.16], [z + d, y - 0.05], [z + d, y + 0.06], [z, y + 0.2]], x0, x1, ends, [0.55, 0.95, 1.08, 1.04]);
const inside = (p: Pen, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => p.box(DARK, x0, x1, y0, y1, z0, z1, F | LF | RT | BK | TP, 1);

export const HUB = { s0: 46, s1: 68, u: 8.6, D: 11, tip: 78 } as const;

/** Kept clear for it: `plots` and `walls` in Town.ts. */
export const HUB_PLOT = { side: 1 as const, s0: HUB.s0, s1: HUB.tip, u0: 7, u1: 30 };
export const HUB_WALL: WallSpec = { side: 1, s0: HUB.s1 + 0.3, s1: HUB.tip, h: 0.28, t: 0.3, rail: 1.0, drop: 0.1, stone: 'grey', mat: 'ashlar' };

export function hub(city: City) {
  const { s0, s1, u, D } = HUB, { p, W } = plot(city, 1, s0, s1, u);
  const g = baseH(s1) + KERB + 0.12, yb = g - 2.6, h = 2.8, S = 2 * h, x0 = 1.7, eave = g + 10.2, ridge = eave + 6, mid = D / 2;
  const [, rt, bk, lf] = around(p, W, D);
  inside(p, x0 + 0.7, W - 0.7, yb, eave, -D + 0.7, -0.7);

  // ---- the body: tall two-light windows between buttresses, down both sides
  const T0 = x0 + 1.5, T1 = W - 1.5, n = 5, bay = (T1 - T0) / n;
  for (const [q, north] of [[p, true], [bk, false]] as const) {
    const at = (x: number) => (north ? x : W - x), span = (a: number, b: number): P2 => (north ? [a, b] : [W - b, W - a]);
    for (let i = 0; i < n; i++) {
      const [a, b] = span(T0 + i * bay, T0 + (i + 1) * bay), w: Arch = { x: (a + b) / 2, ys: g + 7.0, w: 1.9, k: 1 }, sill = g + 3.5;
      pierced(q, SOOT, a, b, yb, eave, w, sill, 0.36, 0, [0.6, 0.95]);
      gothic(q, CUT, 0, { a: w, sill, lights: 2, style: 'paired', off: 0.36, seed: i * 2 + (north ? 0 : 3) });
    }
    for (let i = 0; i <= n; i++) {
      const x = at(T0 + i * bay);
      if (i > 0 && i < n) {
        buttress(q, SOOT, CUT, x, 0.78, yb, 0, [[g + 3.4, 0.86], [g + 6.9, 0.66], [g + 9.7, 0.42]]);
        q.box(SOOT, x - 0.31, x + 0.31, g + 9.6, eave + 0.7, -0.1, 0.5, F | LF | RT, 0.95);
        pinnacle(q, CUT, x, 0.2, eave + 0.7, 0.58, 4.3);
      }
    }
    const [l, r] = span(T0, T1);
    string(q, l, r, g + 3.1, 0, 0.14);
    q.box(SOOT, l, r, yb, g + 2.6, 0, 0.12, F | TP, 0.66);
    string(q, l, r, eave, 0, 0.24);
    openwork(q, CUT, l, r, eave + 0.16, 0.85, 0.12);
    // the roof
    const [ra, rb] = span(x0 + 0.1, W - 0.25);
    q.poly(SLATE, [[ra, eave + 0.35, -0.3], [rb, eave + 0.35, -0.3], [rb, ridge, -mid], [ra, ridge, -mid]], [0.8, 0.8, 1, 1]);
  }
  p.box(BLACK, x0 + 0.1, W - 0.2, ridge - 0.08, ridge + 0.12, -mid - 0.14, -mid + 0.14, F | BK | TP | LF | RT, 1);

  // ---- the corner turrets, square and panelled, with a spire to each
  for (const [x, z] of [[x0 + 0.75, -0.75], [x0 + 0.75, -D + 0.75], [W - 0.75, -0.75], [W - 0.75, -D + 0.75]] as P2[]) {
    const y1 = g + 11.7, r = 0.86;
    p.box(SOOT, x - r - 0.16, x + r + 0.16, yb, g + 3.2, z - r - 0.16, z + r + 0.16, F | LF | RT | BK | TP, 0.72);
    p.box(SOOT, x - r, x + r, g + 3.2, y1, z - r, z + r, F | LF | RT | BK, 0.92);
    for (const q of around(p.turned(x - r, z + r, 0), 2 * r, 2 * r)) {
      // two long blind panels to a face
      for (const o of [-1, 1]) {
        const a: Arch = { x: r + o * 0.37, ys: y1 - 0.9, w: 0.42, k: 1 };
        moulded(q, CUT, a, g + 6.9, [[0.13, 0], [0.11, 0.09], [0, 0.03]], [0.9, 1.05, 0.7]);
        q.poly(BLACK, [...outline(a, g + 6.9, 0.01)].reverse().map(([vx, vy]) => [vx, vy, 0.012] as P3), 0.6);
      }
      string(q, -0.02, 2 * r + 0.02, g + 6.6, 0, 0.12);
      string(q, -0.02, 2 * r + 0.02, y1, 0, 0.2);
    }
    pinnacle(p, CUT, x, z, y1 + 0.1, 1.28, 6.6);
  }

  // ---- the west gable
  rt.front(SOOT, 0, D, yb, eave, 0, [0.6, 0.6, 0.95, 0.95]);
  rt.poly(SOOT, [[0, eave, 0], [D, eave, 0], [mid, ridge + 0.4, 0]], 0.95);
  for (const o of [-1, 1]) { const A: P2 = [mid + o * (mid - 0.2), eave + 0.3], C: P2 = [mid, ridge + 0.55]; bar(rt, CUT, o > 0 ? [C, A] : [A, C], 0.34, -0.45, 0.14, 1.05); }
  pinnacle(rt, CUT, mid, -0.15, ridge + 0.4, 0.4, 2.2);

  // ---- the ends of the aisles, either side of the steeple
  const slope = (ridge - eave) / mid;
  for (const [a, b, o] of [[0, mid - h, 1], [mid + h, D, -1]] as const) {
    const q = lf.turned(0, -x0, 0), w: Arch = { x: o > 0 ? b - 0.72 : a + 0.72, ys: g + 6.2, w: 0.62, k: 1.1 };
    q.du = o * 3;
    pierced(q, SOOT, a, b, yb, eave, w, g + 2.6, 0.2, 0, [0.6, 0.95]);
    gothic(q, CUT, 0, { a: w, sill: g + 2.6, lights: 1, off: 0.2, deep: 0.36, seed: 6 });
    const yo = eave, yi = eave + (mid - h) * slope;
    q.poly(SOOT, o > 0 ? [[a, yo, 0], [b, yo, 0], [b, yi, 0]] : [[a, yo, 0], [b, yo, 0], [a, yi, 0]], 0.95);
    const A: P2 = o > 0 ? [a, yo + 0.25] : [a, yi + 0.3], B: P2 = o > 0 ? [b, yi + 0.3] : [b, yo + 0.25];
    bar(q, CUT, [A, B], 0.34, -0.5, 0.16, 1.05);
    string(q, a, b, g + 8.4);
  }

  // ---- the steeple
  const t = lf.turned(mid - h, 0, 0), c = mid - (mid - h), yc = g + 15.45, y2 = g + 17.1, y3 = g + 24.4;
  inside(t, 0.6, S - 0.6, yb, y3, -S + 0.6, -1.3);
  around(t, S, S).forEach((q, side) => {
    const east = side === 0, foot = side === 2 ? eave + 2 : yb, e = 1.02;
    q.du = side * 5.3;
    // the corners are all buttress, stepping back as they go up
    for (const x of [0.5, S - 0.5]) {
      buttress(q, SOOT, CUT, x, e, foot, 0, side === 2 ? [[g + 16.6, 0.66], [g + 20.6, 0.36]] : [[g + 4.6, 1.5], [g + 10.2, 1.12], [g + 16.6, 0.72], [g + 20.6, 0.38]]);
      for (const [y, w, z, H] of [[g + 16.9, 0.5, 0.42, 3.0], [g + 20.8, 0.46, 0.16, 3.0]]) pinnacle(q, CUT, x, z, y, w, H, false);
      if (side !== 2) string(q, x - e / 2 - 0.03, x + e / 2 + 0.03, g + 2.3, 1.5, 0.14);
      if (side !== 2) q.box(SOOT, x - e / 2 - 0.1, x + e / 2 + 0.1, yb, g + 0.7, 0, 1.62, F | LF | RT | TP, 0.66);
    }
    const a0 = 1.0, a1 = S - 1.0;
    if (east) {
      // the door, deep between the buttresses, under its own gable
      const d: Arch = { x: c, ys: g + 2.7, w: 2.1, k: 1 }, zp = 0.78;
      pierced(q, SOOT, a0, a1, yb, g + 5.6, d, g + 0.05, 0.72, zp, [0.6, 0.9]);
      q.poly(CUT, [[a0, g + 5.6, zp], [a1, g + 5.6, zp], [a1, g + 6.5, 0], [a0, g + 6.5, 0]], 1);
      portal(q, SOOT, CUT, d, g + 0.05, zp, { off: 0.72, deep: 1.15, gable: 1.2, red: true });
      const w: Arch = { x: c, ys: g + 10.9, w: 2.7, k: 0.92 }, sill = g + 6.9;
      pierced(q, SOOT, a0, a1, g + 5.5, g + 13.9, w, sill, 0.4, 0, [0.85, 0.95]);
      gothic(q, CUT, 0, { a: w, sill, lights: 5, style: 'crossing', off: 0.4, deep: 0.6, seed: 1 });
    } else {
      q.front(SOOT, a0, a1, foot, g + 13.9, 0, [0.65, 0.65, 0.95, 0.95]);
      if (side !== 2) {
        const w: Arch = { x: c, ys: g + 11.6, w: 1.5, k: 1 };
        moulded(q, CUT, w, g + 8.2, [[0.3, 0], [0.26, 0.1], [0.1, 0.12], [0, 0.03]], [0.9, 1.05, 1, 0.7]);
        q.poly(BLACK, [...outline(w, g + 8.2, 0.01)].reverse().map(([vx, vy]) => [vx, vy, 0.014] as P3), 0.6);
        bar(q, CUT, [[c, g + 8.2], [c, g + 12]], 0.12, 0.01, 0.1);
      }
    }
    string(q, a0, a1, g + 13.9, 0, 0.18, 0);
    // the clock stage: black dial, gilt figures, on the front; a row of blind arches round the rest
    q.front(SOOT, a0, a1, g + 13.9, y2, 0, 0.95);
    if (east) clock(q, c, yc, 1.02);
    else for (let i = 0; i < 4; i++) {
      const w: Arch = { x: a0 + 0.45 + i * 0.9, ys: g + 15.8, w: 0.6, k: 1 };
      moulded(q, CUT, w, g + 14.4, [[0.13, 0], [0.11, 0.1], [0, 0.03]], [0.9, 1.05, 0.7]);
      q.poly(BLACK, [...outline(w, g + 14.4, 0.01)].reverse().map(([vx, vy]) => [vx, vy, 0.014] as P3), 0.55);
    }
    string(q, a0, a1, y2, 0, 0.2, 0);
    // the bells, behind boards somebody painted orange
    const lo: Arch = { x: c, ys: g + 18.9, w: 0.98, k: 1 }, hi: Arch = { x: c, ys: g + 22.8, w: 0.98, k: 1 }, ym = g + 20.35;
    pierced(q, SOOT, a0, a1, y2, ym, lo, y2 + 0.45, 0.28, 0, [0.95, 0.95]);
    louvred(q, CUT, 0, lo, y2 + 0.45, 0.28, 0.5, RUST);
    pierced(q, SOOT, a0, a1, ym, y3, hi, ym + 0.4, 0.28, 0, [0.95, 1]);
    louvred(q, CUT, 0, hi, ym + 0.4, 0.28, 0.5, RUST);
    for (const a of [lo, hi]) {
      const top = crown(a, 0.28) + 0.55, b = a.w / 2 + 0.4, y = a.ys + 0.1;
      for (const o of [-1, 1]) bar(q, CUT, o > 0 ? [[c, top], [c + b, y]] : [[c - b, y], [c, top]], 0.13, 0, 0.17, 1.04);
      pinnacle(q, CUT, c, 0.1, top - 0.1, 0.14, 0.7, false);
      for (const o of [-1, 1]) {
        const v: Arch = { x: c + o * 1.28, ys: a.ys + 0.2, w: 0.5, k: 1 }, vb = a === lo ? y2 + 0.45 : ym + 0.4;
        moulded(q, CUT, v, vb, [[0.12, 0], [0.1, 0.09], [0, 0.03]], [0.9, 1.05, 0.7]);
        q.poly(BLACK, [...outline(v, vb, 0.01)].reverse().map(([vx, vy]) => [vx, vy, 0.014] as P3), 0.55);
      }
    }
    string(q, a0, a1, ym, 0, 0.14, 0);
    // the corners go on up as shafts, the parapet runs between them
    q.run(CUT, [[0, y3 - 0.4], [0.12, y3 - 0.3], [0.16, y3 - 0.16], [0.36, y3 - 0.04], [0.36, y3 + 0.1], [0.04, y3 + 0.2]], -0.05, S + 0.05, LF | RT, [0.6, 0.85, 0.7, 0.95, 1.06, 1.04]);
    openwork(q, CUT, 1.15, S - 1.15, y3 + 0.16, 0.95, 0.2);
    q.box(SOOT, 0, 1.2, g + 20.5, y3 + 0.2, -1.2, 0, F | LF, 0.97);
    q.box(SOOT, S - 1.2, S, g + 20.5, y3 + 0.2, -1.2, 0, F | RT, 0.97);
    pinnacle(q, CUT, 0.62, -0.62, y3 + 0.15, 1.16, 7.2);
  });
  t.top(BLACK, 0.4, S - 0.4, y3 + 0.1, -S + 0.4, -0.4, 0.8);

  // the spire: eight sides, a roll up every corner, three bands, two tiers of gabled lights
  const oc = Math.PI / 8, R = 1.86 / Math.cos(oc), H = 19.4, zs = -h, at = (f: number) => R * (1 - f) + 0.09 * f;
  for (let i = 0; i < 8; i++) {
    const q = t.turned(c, zs, (i * Math.PI) / 4), r0 = 1.86, w0 = r0 * Math.tan(oc);
    const f = (k: number): [number, number, number] => [w0 * (1 - k) + 0.035 * k, y3 + H * k, r0 * (1 - k) + 0.085 * k];
    // in courses, so the stones lie level all the way up
    for (let j = 0; j < 6; j++) {
      const [a, ya, za] = f(j / 6), [b, yb2, zb] = f((j + 1) / 6);
      q.poly(SOOT, [[-a, ya, za], [a, ya, za], [b, yb2, zb], [-b, yb2, zb]], 0.96 + (j % 2) * 0.05);
    }
    for (const k of [0.3, 0.52, 0.72]) { const [a, y, z] = f(k); q.run(CUT, [[z, y - 0.16], [z + 0.1, y - 0.06], [z + 0.1, y + 0.08], [z - 0.05, y + 0.2]], -a - 0.05, a + 0.05, 0, [0.6, 1, 1.06, 1]); }
    // the rolls
    if (HI) { const [a, ya, za] = f(0.02), [b, yb2, zb] = f(0.98); q.poly(CUT, [[a - 0.1, ya, za + 0.045], [a + 0.05, ya, za - 0.0], [b + 0.02, yb2, zb], [b - 0.02, yb2, zb + 0.02]], 1.06); }
    if (i % 2 === 0) for (const [k, s] of [[0.03, 1], [0.36, 0.5]] as const) {
      const y = y3 + H * k, z = r0 * (1 - k), a: Arch = { x: 0, ys: y + 2.0 * s, w: 0.62 * s, k: 1 }, hw = 0.6 * s, top = y + 3.6 * s;
      const zf = z + 0.14 * s;
      q.box(CUT, -hw, hw, y, y + 2.2 * s, z - 1.0 * s, zf, F | LF | RT, 0.95);
      q.poly(CUT, [[-hw, y + 2.2 * s, zf], [hw, y + 2.2 * s, zf], [0, top, zf]], 1);
      q.poly(CUT, [[hw + 0.06, y + 2.1 * s, zf + 0.05], [hw + 0.06, y + 2.1 * s, zf - 1.1 * s], [0, top + 0.08, zf - 1.1 * s], [0, top + 0.08, zf + 0.05]], 1.02);
      q.poly(CUT, [[-hw - 0.06, y + 2.1 * s, zf - 1.1 * s], [-hw - 0.06, y + 2.1 * s, zf + 0.05], [0, top + 0.08, zf + 0.05], [0, top + 0.08, zf - 1.1 * s]], 1.02);
      q.poly(DARK, [...outline(a, y + 0.5 * s, 0)].reverse().map(([vx, vy]) => [vx, vy, zf + 0.012] as P3), 1);
      moulded(q, CUT, a, y + 0.5 * s, [[0.12 * s, zf], [0.1 * s, zf + 0.06], [0, zf + 0.02]], [0.9, 1.05, 0.7]);
      if (s === 1) for (let v = y + 0.6; v < a.ys + 0.1; v += 0.3) q.poly(RUST, [[-0.29, v, zf + 0.05], [0.29, v, zf + 0.05], [0.29, v + 0.22, zf + 0.018], [-0.29, v + 0.22, zf + 0.018]], [0.95, 0.95, 0.5, 0.5]);
    }
  }
  // the cross
  const yt = y3 + H, X = t.turned(c, zs, 0);
  X.turn(CUT, 0, 0, [[0.09, yt - 0.3], [0.2, yt - 0.1], [0.1, yt + 0.1], [0.14, yt + 0.22], [0.001, yt + 0.4]], 8);
  X.box(IRON, -0.03, 0.03, yt + 0.3, yt + 2.3, -0.03, 0.03, F | LF | RT | BK | TP);
  X.box(IRON, -0.55, 0.55, yt + 1.55, yt + 1.62, -0.03, 0.03, F | BK | TP | UN | LF | RT);
  for (const o of [-1, 0, 1]) roundel(X, IRON, o * 0.55, yt + (o ? 1.585 : 2.3), 0.12, 0.05, -0.03, 0.03, 0);
  void at;
  forecourt(city, g);
}

/** A clock face in black iron: gilt ring, batons for the hours, hands at ten to two. */
function clock(q: Pen, x: number, y: number, R: number) {
  const at = (a: number, r: number, z: number): P3 => [x + Math.sin(a) * r, y + Math.cos(a) * r, z], N = HI ? 32 : 18;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2, b = ((i + 1) / N) * Math.PI * 2;
    // clockwise is right to left here: wind them the other way
    q.poly(CUT, [at(b, R + 0.02, 0.1), at(a, R + 0.02, 0.1), at(a, R + 0.24, 0.02), at(b, R + 0.24, 0.02)], 1.05);
    q.poly(GILT, [at(b, R - 0.05, 0.12), at(a, R - 0.05, 0.12), at(a, R + 0.03, 0.12), at(b, R + 0.03, 0.12)], 1);
    q.poly(GILT, [at(b, R * 0.6, 0.12), at(a, R * 0.6, 0.12), at(a, R * 0.63, 0.12), at(b, R * 0.63, 0.12)], 1);
  }
  q.poly(P('#111317'), Array.from({ length: N }, (_, i) => at(-(i / N) * Math.PI * 2, R, 0.1)), 1);
  const rod = (a: number, r0: number, r1: number, w0: number, w1: number, z: number, k = 1) => {
    const c = Math.cos(a), s = Math.sin(a), v = (r: number, o: number): P3 => [x + s * r + c * o, y + c * r - s * o, z];
    q.poly(GILT, [v(r0, -w0), v(r0, w0), v(r1, w1), v(r1, -w1)], k);
  };
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    for (const o of i % 3 ? [0] : [-0.045, 0.045]) rod(a + o, R * 0.67, R * 0.9, 0.022, 0.034, 0.125);
  }
  rod((1 + 50 / 60) * (Math.PI / 6), -0.12, R * 0.52, 0.045, 0.02, 0.15, 1.1);
  rod((50 / 60) * Math.PI * 2, -0.16, R * 0.84, 0.035, 0.014, 0.17, 1.1);
}

/** The flags in front, the wall that holds them up over Johnston Terrace, the railings, the café. */
function forecourt(city: City, g: number) {
  const st = STREETS.find((q) => q.name === 'JOHNSTON TERRACE');
  if (!st) return;
  // along the terrace's near side, from the tip back
  const line: { x: number; z: number; s: number; u: number; y: number }[] = [];
  for (let t = 0; t < st.len - 4; t += 2.2) {
    const v = fromStreet(st, t, st.w), r = toRoad(v.x, v.z);
    if (r.u < 7.9) continue;
    if (r.u > 34) break;
    line.push({ x: v.x, z: v.z, s: r.s, u: r.u, y: baseH(Math.min(HUB.tip, r.s)) + KERB });
  }
  const road = (s: number) => { const v = flat(Math.min(HUB.tip - 0.4, Math.max(HUB.s0, s)), 7.62); return { x: v.x, z: v.z, y: baseH(Math.min(HUB.tip - 0.4, Math.max(HUB.s0, s))) + KERB }; };
  city.at(line[4].x, line[4].z);
  const w = new Pen(city).face(0, 0, 1, 0), wy = (q: { x: number; y: number; z: number }): P3 => [q.x, q.y, q.z];
  // flags, strip by strip between the pavement and the terrace wall
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i], b = line[i + 1], A = road(a.s), B = road(b.s);
    w.poly(FLAG, [wy(A), wy(a), wy(b), wy(B)], [1, 0.95, 0.95, 1], ([x, , z]) => [x, z]);
    if (i === 0) w.poly(FLAG, [wy(road(HUB.tip)), wy(a), wy(A)], 1, ([x, , z]) => [x, z]);
  }
  // the wall below, seen from the terrace, with railings along the top of it
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i], b = line[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z);
    const q = new Pen(city).face(a.x, a.z, (b.x - a.x) / l, (b.z - a.z) / l), out = q.local(st.ox + st.dx * 12, st.oz + st.dz * 12)[1] > 0;
    const v = out ? q : new Pen(city).face(b.x, b.z, (a.x - b.x) / l, (a.z - b.z) / l), ya = out ? a.y : b.y, yb = out ? b.y : a.y;
    v.du = i * 2.2 * (out ? 1 : -1);
    v.poly(SOOT, [[0, ya - 7, 0], [l, yb - 7, 0], [l, yb + 0.05, 0], [0, ya + 0.05, 0]], [0.75, 0.75, 1, 1]);
    v.poly(CUT, [[0, ya + 0.0, 0.08], [l, yb + 0.0, 0.08], [l, yb + 0.2, 0.08], [0, ya + 0.2, 0.08]], 1);
    v.poly(CUT, [[0, ya + 0.2, 0.08], [l, yb + 0.2, 0.08], [l, yb + 0.2, -0.36], [0, ya + 0.2, -0.36]], 1.05);
    v.poly(CUT, [[l, yb - 0.1, -0.36], [0, ya - 0.1, -0.36], [0, ya + 0.2, -0.36], [l, yb + 0.2, -0.36]], 0.9);
    railings(v, 0, l, ya + 0.2, yb + 0.2, -0.14, 1.05);
  }
  // steps up to the door
  const { p } = plot(city, 1, HUB.s0, HUB.s1, HUB.u), lf = around(p, plotW(p), HUB.D)[3], m = HUB.D / 2;
  for (let i = 0; i < 3; i++) lf.box(FLAG, m - 1.9 - i * 0.32, m + 1.9 + i * 0.32, g - 1.4, g + 0.02 - i * 0.16, 0, 1.4 + i * 0.34, F | LF | RT | TP, 1);
  cafe(city, g);
}
const plotW = (p: Pen) => { const e = flat(HUB.s0, HUB.u); return p.local(e.x, e.z)[0]; };

/** Three tables under parasols, and nobody daft enough to be sat out at them. */
function cafe(city: City, g: number) {
  const red = P('#a3231d'), cream = P('#e6dcc4'), steel = P('#8b9094'), wood = P('#6f4c2e');
  city.small(() => {
    for (const [s, u, a] of [[71.2, 9.9, 0.3], [71.0, 13.4, 1.1], [73.9, 9.6, 0.8]]) {
      const v = flat(s, u), y = baseH(s) + KERB, q = new Pen(city).face(v.x, v.z, Math.cos(a), Math.sin(a));
      q.turn(IRON, 0, 0, [[0.3, y], [0.3, y + 0.05], [0.035, y + 0.08], [0.03, y + 2.5]], 8);
      q.turn(wood, 0, 0, [[0.44, y + 0.71], [0.46, y + 0.73], [0.44, y + 0.755], [0.001, y + 0.757]], 14);
      // eight panels, sagging between the ribs, a scalloped skirt
      for (let i = 0; i < 8; i++) {
        const A = (i / 8) * Math.PI * 2, B = ((i + 1) / 8) * Math.PI * 2, M = (A + B) / 2, pt = (t: number, r: number, h: number): P3 => [Math.cos(t) * r, y + h, -Math.sin(t) * r], c = i % 2 ? red : cream;
        q.poly(c, [pt(A, 1.35, 2.12), pt(M, 1.24, 2.1), pt(B, 1.35, 2.12), pt(B, 0.06, 2.62), pt(A, 0.06, 2.62)], [0.95, 0.9, 0.95, 1.06, 1.06]);
        q.poly(c, [pt(B, 1.34, 2.11), pt(M, 1.23, 2.09), pt(A, 1.34, 2.11), pt(A, 0.06, 2.58), pt(B, 0.06, 2.58)], 0.5);
        q.poly(c, [pt(A, 1.35, 1.96), pt(M, 1.24, 1.92), pt(M, 1.24, 2.1), pt(A, 1.35, 2.12)], 0.92);
        q.poly(c, [pt(M, 1.24, 1.92), pt(B, 1.35, 1.96), pt(B, 1.35, 2.12), pt(M, 1.24, 2.1)], 0.92);
      }
      for (let i = 0; i < 3; i++) {
        const t = i * 2.1 + 0.5, k = q.turned(Math.cos(t) * 0.78, -Math.sin(t) * 0.78, t + Math.PI / 2);
        k.box(steel, -0.2, 0.2, y + 0.44, y + 0.465, -0.2, 0.2, F | BK | LF | RT | TP | UN);
        for (const [x, z] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) k.box(steel, x - 0.011, x + 0.011, y, y + (z > 0 ? 0.86 : 0.44), z - 0.011, z + 0.011, F | BK | LF | RT);
        for (const h of [0.6, 0.7, 0.8]) k.box(steel, -0.19, 0.19, y + h, y + h + 0.045, 0.185, 0.2, F | BK | TP | UN);
      }
    }
  });
  // banners on poles, one a colour
  const poles: [number, number, string, string, number][] = [[69.6, 8.1, '#4a2d73', 'THE HUB', INK.cream], [72.6, 8.1, '#a8231c', 'FESTIVAL', INK.cream], [75.4, 8.1, '#c99318', 'CAFÉ OPEN', INK.black]];
  for (const [s, u, hex, text, ink] of poles) {
    const v = flat(s, u), y = baseH(s) + KERB, w = flat(s + 1, u), l = Math.hypot(w.x - v.x, w.z - v.z), q = new Pen(city).face(v.x, v.z, (v.x - w.x) / l, (v.z - w.z) / l), c = P(hex).t;
    q.turn(steel, 0, 0, [[0.09, y], [0.09, y + 0.3], [0.045, y + 0.36], [0.035, y + 6.2], [0.06, y + 6.24], [0.001, y + 6.36]], 8);
    const L = letter(text, 'deco'), W = 0.66, H = 2.94, h = Math.min(2.5, 0.42 * L.aspect), t = h / L.aspect, y0 = y + 3.03;
    for (const f of [q.turned(0.06, 0.006, 0), q.turned(0.72, -0.006, Math.PI)]) {
      const a = (W - t) / 2, b = (H - h) / 2;
      f.lettersUp(a, W - a, y0 + b, y0 + H - b, 0, c, ink, L.uv);
      f.letters(0, a, y0, y0 + H, 0, c, ink, BLANK);
      f.letters(W - a, W, y0, y0 + H, 0, c, ink, BLANK);
      f.letters(a, W - a, y0, y0 + b, 0, c, ink, BLANK);
      f.letters(a, W - a, y0 + H - b, y0 + H, 0, c, ink, BLANK);
    }
    for (const e of [3.0, 5.98]) q.box(steel, 0, 0.76, y + e, y + e + 0.025, -0.012, 0.012, F | BK | TP | UN | RT);
  }
  void mul; void g;
}
