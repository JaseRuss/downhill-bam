import { landAt } from '../world/Country';
import type { Dial } from './Balmoral';
import { ring } from './Gatehouse';
import { type Arch, bar, buttress, crenels, crown, gothic, louvred, moulded, openwork, outline, pierced, pinnacle, portal } from './Gothic';
import { HI } from './Front';
import { entab, forked, inside, pilaster, string, vane } from './Kirks';
import { BK, City, F, LF, P2, P3, Pen, RT, Stuff, TP, UN } from './Mesher';
import { around, blob, column } from './Monuments';
import { LEAD, P, tint } from './Styles';

/**
 * The two kirks at the West End. St John's stands up on Princes Street on a terrace of burial vaults;
 * St Cuthbert's is down in the hollow behind it, with its kirkyard round it, and on the corner of
 * King's Stables Road is the wee round tower they built to watch for body-snatchers.
 */
const DARK = P('#0d0c0b'), TAU = Math.PI * 2;
const ALL = F | LF | RT | BK;
/** Stand facing east-west along the course's own north: the wall's left end at (x, z), running west, looking north. */
const north = (city: City, x: number, z: number) => { city.at(x - 6, z - 12); return new Pen(city).face(x, z, 0, -1); };

// =====================================================================
// St John's: Burn's Perpendicular, 1818
// =====================================================================
const J: Stuff = { m: 'ashlar', t: tint('ashlar', '#746c5f') }, JC: Stuff = { m: 'dressed', t: tint('dressed', '#857c6c') }, FLAG: Stuff = { m: 'dressed', t: tint('dressed', '#8d8a82') };

export const ST_JOHN = { x: 114.5, z: -199, W: 26, D: 13, y: 30.75 };
export function stJohns(city: City) {
  const { W, D, y: y0 } = ST_JOHN, p = north(city, ST_JOHN.x + D / 2, ST_JOHN.z + W / 2), yb = 22.5;
  const yA = y0 + 6.5, yN = y0 + 10.6, yR = y0 + 12.1, A = 3, n = 8, g = W / n;
  const [nq, wq, sq, eq] = around(p, W, D);
  inside(p, 0.9, W - 0.9, yb, yA - 0.3, -D + 0.6, -0.6);
  inside(p, 0.7, W - 0.7, yA - 0.4, yN, -D + A + 0.5, -A - 0.5);

  // ---- the terrace, and the vaults under it along the south side
  const x0 = -3.4, x1 = W + 0.6, z0 = -D - 3.6;
  p.top(FLAG, x0, x1, y0 - 0.06, z0, 0.9, 0.92);
  p.front(J, x0, x1, yb, y0, 0.9, [0.6, 0.6, 0.95, 0.95]);
  const T = p.turned(x1, z0, Math.PI), L = x1 - x0, E = p.turned(x0, z0, -Math.PI / 2), M = 0.9 - z0;
  for (const [q, l, k] of [[T, L, 7], [E, M, 4]] as const) {
    const v = l / k;
    for (let i = 0; i < k; i++) {
      const a: Arch = { x: (i + 0.5) * v, ys: y0 - 2.2, w: 1.7, k: 0.72 };
      pierced(q, J, i * v, (i + 1) * v, yb, y0, a, y0 - 5.6, 0.3, 0, [0.66, 0.96]);
      moulded(q, JC, a, y0 - 5.6, [[0.3, 0], [0.3, 0.06], [0.16, 0.06], [0, -0.1], [0, -0.55]], [0.9, 1.04, 1, 0.8, 0.5]);
      // a gate on each, and a dead worthy behind it
      q.poly(DARK, [...outline(a, y0 - 5.6, 0.02)].reverse().map(([x, y]): P3 => [x, y, -0.55]), 0.8);
      q.box(JC, a.x - 0.5, a.x + 0.5, y0 - 4.9, y0 - 2.7, -0.55, -0.45, F | LF | RT | TP, 0.75);
      if (HI) city.small(() => { for (let j = -4; j <= 4; j++) q.box(P('#17191b'), a.x + j * 0.19 - 0.012, a.x + j * 0.19 + 0.012, y0 - 5.6, y0 - 3.4 - Math.abs(j) * 0.03, -0.14, -0.11, F | LF | RT, 1); for (const y of [y0 - 5.3, y0 - 3.7]) q.box(P('#17191b'), a.x - 0.85, a.x + 0.85, y, y + 0.05, -0.14, -0.1, F | TP | UN, 1); });
      buttress(q, J, JC, i * v || 0.35, 0.7, yb, 0, [[y0 - 1.1, 0.4]]);
    }
    string(q, JC, 0, l, y0, 0, 0.18);
    openwork(q, JC, 0, l, y0 + 0.16, 0.95, 0.02);
  }

  // ---- the long sides
  for (const [q, side] of [[nq, 0], [sq, 1]] as const) {
    for (let i = 0; i < n; i++) {
      const a = i * g, b = a + g, w: Arch = { x: a + g / 2, ys: y0 + 4.2, w: 1.9, k: 0.8 }, sill = y0 + 1.75;
      pierced(q, J, a, b, yb, yA, w, sill, 0.28, 0, [0.7, 0.98]);
      gothic(q, JC, 0, { a: w, sill, lights: 3, style: 'crossing', off: 0.28, deep: 0.42, seed: i * 3 + side * 5, bar: 0.1 });
      q.box(J, a, b, yb, y0 + 0.7, 0, 0.1, F, 0.78);
      q.run(JC, [[0.1, y0 + 0.7], [0.15, y0 + 0.74], [0.15, y0 + 0.8], [0, y0 + 0.95]], a, b, 0, [0.7, 1, 1.05, 1]);
      const c: Arch = { x: a + g / 2, ys: y0 + 8.9, w: 1.5, k: 0.7 };
      pierced(q, J, a, b, yA + 0.6, yN, c, y0 + 7.85, 0.2, -A, [0.85, 1]);
      gothic(q, JC, -A, { a: c, sill: y0 + 7.85, lights: 2, style: 'paired', off: 0.2, deep: 0.3, seed: i * 5 + side, bar: 0.085 });
    }
    for (let i = 0; i <= n; i++) {
      const x = Math.min(W - 0.3, Math.max(0.3, i * g));
      buttress(q, J, JC, x, 0.62, yb, 0, [[y0 + 1.5, 0.62], [y0 + 4.4, 0.46], [yA - 0.5, 0.28]]);
      pinnacle(q, JC, x, 0.05, yA - 0.1, 0.5, 3.4);
      buttress(q, J, JC, x, 0.4, yA + 0.6, -A, [[yN - 0.8, 0.2]]);
      pinnacle(q, JC, x, -A, yN + 0.1, 0.4, 2.7);
    }
    string(q, JC, 0, W, yA, 0, 0.18, 0);
    crenels(q, J, JC, 0, W, yA + 0.2, 0.75, -0.02, 0.28, 1.08);
    q.poly(LEAD, [[0, yA + 0.12, -0.3], [W, yA + 0.12, -0.3], [W, yA + 0.95, -A], [0, yA + 0.95, -A]], 0.7);
    string(q, JC, 0, W, yN, -A, 0.18, 0);
    crenels(q, J, JC, 0, W, yN + 0.2, 0.7, -A, 0.28, 1.08);
    q.poly(LEAD, [[0.2, yN + 0.3, -A - 0.25], [W - 0.2, yN + 0.3, -A - 0.25], [W - 0.2, yR, -D / 2], [0.2, yR, -D / 2]], 0.9);
  }

  // ---- the east end: one great window
  for (const [q, east] of [[eq, true], [wq, false]] as const) {
    for (const [a, b, o] of [[0, A, 0], [D - A, D, 1]] as const) {
      const w: Arch = { x: (a + b) / 2, ys: y0 + 4.2, w: 1.5, k: 0.8 }, sill = y0 + 1.75;
      pierced(q, J, a, b, yb, yA, w, sill, 0.28, 0, [0.7, 0.98]);
      gothic(q, JC, 0, { a: w, sill, lights: 2, style: 'paired', off: 0.28, deep: 0.42, seed: o * 3 + (east ? 1 : 4), bar: 0.1 });
      string(q, JC, a, b, yA, 0, 0.18);
      crenels(q, J, JC, a, b, yA + 0.2, 0.75, -0.02, 0.28, 1.0);
    }
    const a = A, b = D - A, m = D / 2;
    if (east) {
      const w: Arch = { x: m, ys: y0 + 6.3, w: 4.4, k: 0.72 }, sill = y0 + 2.6;
      pierced(q, J, a, b, yb, yN, w, sill, 0.42, 0, [0.7, 1]);
      gothic(q, JC, 0, { a: w, sill, lights: 4, style: 'paired', off: 0.42, deep: 0.55, seed: 3, bar: 0.17 });
    } else q.front(J, a, b, yb, yN, 0, [0.7, 0.7, 1, 1]);
    string(q, JC, a, b, yN, 0, 0.18, 0);
    // a low gable behind the notches
    for (let i = 0; i < 6; i++) { const f = (x: number) => yN + 0.2 + (1 - Math.abs(x - m) / (m - a)) * 1.5, c = a + ((b - a) * i) / 6, d = a + ((b - a) * (i + 1)) / 6; crenels(q, J, JC, c, d, Math.min(f(c), f(d)), 0.9, 0, 0.3, 1.2); q.front(J, c, d, yN, Math.min(f(c), f(d)) + 0.1, 0, 1); }
    for (const x of [a, b]) { buttress(q, J, JC, x, 0.8, yb, 0, [[y0 + 1.5, 0.7], [y0 + 6, 0.52], [yN - 0.6, 0.34]]); pinnacle(q, JC, x, 0.05, yN, 0.62, 4.2); }
    for (const x of [0.3, D - 0.3]) buttress(q, J, JC, x, 0.62, yb, 0, [[y0 + 1.5, 0.62], [y0 + 4.4, 0.46], [yA - 0.5, 0.28]]);
  }

  // ---- the tower
  const S = 6.2, t = wq.turned(D / 2 - S / 2, 4.6, 0), y1 = y0 + 8.4, y2 = y0 + 13.6, yT = y0 + 22.6;
  inside(t, 0.7, S - 0.7, yb, yT - 0.3, -S + 0.7, -0.7);
  around(t, S, S).forEach((q, side) => {
    const m = S / 2;
    if (side === 0) {
      const d: Arch = { x: m, ys: y0 + 2.3, w: 1.9, k: 0.72 }, w: Arch = { x: m, ys: y0 + 6.3, w: 2.3, k: 0.75 };
      pierced(q, J, 0, S, yb, y0 + 4.2, d, y0 + 0.02, 0.6, 0, [0.7, 0.95]);
      portal(q, J, JC, d, y0 + 0.02, 0, { off: 0.6, deep: 0.7, red: true });
      pierced(q, J, 0, S, y0 + 4.2, y1, w, y0 + 4.75, 0.34, 0, [0.95, 1]);
      gothic(q, JC, 0, { a: w, sill: y0 + 4.75, lights: 4, style: 'paired', off: 0.34, deep: 0.45, seed: 6, bar: 0.11 });
    } else q.front(J, 0, S, yb, y1, 0, [0.7, 0.7, 0.96, 0.96]);
    const s: Arch = { x: m, ys: y2 - 1.9, w: 1.5, k: 0.75 };
    pierced(q, J, 0, S, y1, y2, s, y2 - 3.9, 0.26, 0, [0.96, 1]);
    gothic(q, JC, 0, { a: s, sill: y2 - 3.9, lights: 2, style: 'paired', off: 0.26, deep: 0.36, seed: side + 2, bar: 0.1 });
    // the bells: a pair of tall openings a side
    for (const o of [0, 1]) {
      const l: Arch = { x: m + (o - 0.5) * 2.05, ys: yT - 3.4, w: 1.15, k: 0.85 };
      pierced(q, J, o ? m : 0, o ? S : m, y2, yT, l, y2 + 1.1, 0.24, 0, [0.96, 1]);
      louvred(q, JC, 0, l, y2 + 1.1);
      moulded(q, JC, l, l.ys - 0.1, [[0.42, 0], [0.39, 0.1], [0.28, 0.11], [0.23, 0]], [0.9, 1.06, 1, 0.55]);
      bar(q, JC, [[l.x, y2 + 1.1], [l.x, crown(l) - 0.3]], 0.13, -0.3, -0.04);
      bar(q, JC, [[l.x - 0.55, y2 + 3.6], [l.x + 0.55, y2 + 3.6]], 0.16, -0.3, -0.05);
    }
    for (const y of [y1, y2]) string(q, JC, -0.02, S + 0.02, y, 0, 0.2);
    for (const x of [0.52, S - 0.52]) buttress(q, J, JC, x, 0.86, yb, 0, [[y0 + 3.2, 1.0], [y1 - 0.2, 0.8], [y2 + 0.4, 0.56], [yT - 2.2, 0.32]]);
    q.run(JC, [[0, yT - 0.4], [0.26, yT - 0.16], [0.26, yT + 0.02], [0, yT + 0.16]], -0.2, S + 0.2, LF | RT, [0.6, 0.95, 1.06, 1.04]);
    openwork(q, JC, 0.4, S - 0.4, yT + 0.12, 1.25, 0.02);
    pinnacle(q, JC, m, -0.1, yT + 0.2, 0.5, 3.6);
    pinnacle(q, JC, 0.35, -0.35, yT, 1.0, 6.4);
  });
  t.top(LEAD, 0, S, yT + 0.1, -S, 0, 0.7);
}

// =====================================================================
// St Cuthbert's
// =====================================================================
const C: Stuff = { m: 'ashlar', t: tint('ashlar', '#8b7a62') }, CC: Stuff = { m: 'dressed', t: tint('dressed', '#9a8a70') };
/** The steeple's a hundred years older than the rest, and blacker. */
const O: Stuff = { m: 'ashlar', t: tint('ashlar', '#6f6557') }, OC: Stuff = { m: 'dressed', t: tint('dressed', '#7d7262') };
const SLATE: Stuff = { m: 'slate', t: tint('slate', '#5f6062') }, FR = tint('dressed', '#cfcabb');
const MARBLE: Stuff = { m: 'dressed', t: tint('dressed', '#cfccc4') };

const cornice = (p: Pen, s: Stuff, x0: number, x1: number, y: number, z = 0, d = 0.42) => p.run(s, [[z, y - 0.5], [z + d * 0.3, y - 0.4], [z + d * 0.36, y - 0.22], [z + d * 0.85, y - 0.08], [z + d, y], [z + d, y + 0.14], [z, y + 0.3]], x0 - d * 0.8, x1 + d * 0.8, LF | RT, [0.65, 0.85, 0.72, 0.8, 1, 1.07, 1.05]);
/** A square window in a stone frame. */
function square(p: Pen, x: number, y: number, w: number, h: number, z: number, seed: number) {
  p.box(CC, x - w / 2 - 0.2, x + w / 2 + 0.2, y - 0.22, y + h + 0.26, z - 0.3, z + 0.07, F | LF | RT | TP | UN, 0.98);
  p.front(DARK, x - w / 2, x + w / 2, y, y + h, z + 0.075, 1);
  p.sash(x - w / 2, x + w / 2, y, y + h, z + 0.08, FR, 0, seed, 0);
  for (const f of [-1, 1]) p.box(CC, x + (f * w) / 6 - 0.05, x + (f * w) / 6 + 0.05, y, y + h, z + 0.08, z + 0.12, F | LF | RT, 0.95);
}
/** An urn to finish off a corner. */
const urn = (p: Pen, s: Stuff, x: number, z: number, y: number, k: number) => {
  p.box(s, x - 0.3 * k, x + 0.3 * k, y, y + 0.5 * k, z - 0.3 * k, z + 0.3 * k, ALL | TP, 1);
  p.turn(s, x, z, [[0.12 * k, y + 0.5 * k], [0.1 * k, y + 0.62 * k], [0.34 * k, y + 0.95 * k], [0.36 * k, y + 1.15 * k], [0.2 * k, y + 1.32 * k], [0.24 * k, y + 1.4 * k], [0.06 * k, y + 1.66 * k], [0.001, y + 1.84 * k]], 10, [0.8, 0.75, 0.9, 1, 0.8, 1, 1.05, 1.05]);
};

export const ST_CUTHBERT = { x: 80, z: -203, W: 26, D: 14, y: 27.7 };
export function stCuthberts(city: City): Dial[] {
  const { W, D, y: y0 } = ST_CUTHBERT, p = north(city, ST_CUTHBERT.x + D / 2, ST_CUTHBERT.z + W / 2), yb = 21.5, m = D / 2;
  const yE = y0 + 8.9, top = yE + 1.28, yR = top + 4.2, dials: Dial[] = [];
  const [nq, wq, sq, eq] = around(p, W, D);
  inside(p, 0.7, W - 0.7, yb, top, -D + 0.7, -0.7);
  // ---- the long sides: two rows of windows for two rows of pews
  const n = 6, g = W / n;
  for (const [q, side] of [[nq, 0], [sq, 1]] as const) {
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * g, door = i === (side ? 0 : n - 1);
      forked(q, C, CC, i * g, (i + 1) * g, y0 + 3.9, yE, { x, ys: y0 + 6.9, w: 2.0, k: 0.5 }, y0 + 4.9, 0, i * 3 + side);
      q.front(C, i * g, (i + 1) * g, yb, y0 + 3.92, 0, [0.68, 0.68, 0.95, 0.95]);
      if (door) {
        q.box(CC, x - 1.15, x + 1.15, y0 - 0.3, y0 + 3.2, -0.3, 0.12, F | LF | RT | TP, 1);
        q.front(DARK, x - 0.75, x + 0.75, y0, y0 + 2.75, 0.125, 1);
        for (const o of [-1, 1]) q.box(P('#7a1c17'), o < 0 ? x - 0.73 : x + 0.01, o < 0 ? x - 0.01 : x + 0.73, y0 + 0.02, y0 + 2.7, 0.12, 0.17, F | LF | RT | TP, 0.95);
        cornice(q, CC, x - 1.2, x + 1.2, y0 + 3.3, 0.1, 0.3);
        q.box(CC, x - 1.7, x + 1.7, y0 - 3, y0, 0, 1.5, F | LF | RT | TP, 0.9);
      } else square(q, x, y0 + 1.5, 1.35, 1.6, 0, i * 2 + side);
    }
    for (let i = 0; i <= n; i++) pilaster(q, CC, Math.min(W - 0.45, Math.max(0.45, i * g)), 0.7, y0 + 0.8, yE, 0, 0.18);
    q.box(C, 0, W, yb, y0 + 0.75, 0, 0.22, F | LF | RT, 0.76);
    q.run(CC, [[0.22, y0 + 0.75], [0.27, y0 + 0.8], [0.27, y0 + 0.88], [0, y0 + 0.96]], 0, W, LF | RT, [0.8, 1, 1.05, 1]);
    string(q, CC, 0, W, y0 + 4.0, 0, 0.14);
    entab(q, CC, 0, W, yE, 0);
    q.poly(SLATE, [[0, top - 0.02, 0.2], [W, top - 0.02, 0.2], [W, yR, -m], [0, yR, -m]], side ? 0.85 : 1);
  }
  p.box(LEAD, 0, W, yR - 0.08, yR + 0.1, -m - 0.14, -m + 0.14, F | BK | TP, 1);
  // ---- the gables
  for (const q of [wq, eq]) {
    q.poly(C, [[0, top, 0], [D, top, 0], [m, yR + 0.1, 0]], 0.95);
    for (const o of [-1, 1]) { const a: P2 = [m + o * (m + 0.5), top + 0.02], b: P2 = [m, yR + 0.42]; bar(q, CC, o > 0 ? [b, a] : [a, b], 0.44, -0.6, 0.44, 1.04); }
    entab(q, CC, 0, D, yE, 0);
  }

  // ---- the west front
  const B = 2.9, zf = 1.0;
  for (const [i, [a, b]] of [[0, m - B], [m + B, D]].entries()) {
    const x = (a + b) / 2;
    wq.front(C, a, b, yb, y0 + 3.92, 0, [0.68, 0.68, 0.95, 0.95]);
    forked(wq, C, CC, a, b, y0 + 3.9, yE, { x, ys: y0 + 6.9, w: 1.9, k: 0.5 }, y0 + 4.9, 0, i * 5 + 1);
    square(wq, x, y0 + 1.5, 1.35, 1.6, 0, i + 7);
    pilaster(wq, CC, i ? D - 0.45 : 0.45, 0.7, y0 + 0.8, yE, 0, 0.18);
    wq.box(C, a, b, yb, y0 + 0.75, 0, 0.22, F, 0.76);
    wq.run(CC, [[0.22, y0 + 0.75], [0.27, y0 + 0.8], [0.27, y0 + 0.88], [0, y0 + 0.96]], a, b, 0, [0.8, 1, 1.05, 1]);
    string(wq, CC, a, b, y0 + 4.0, 0, 0.14);
  }
  // the old kirk's front, kept: a niche with a marble minister in it, a Venetian window and a pediment
  const l = m - B, r = m + B, yP = yE + 0.4;
  wq.left(O, l, yb, yP, 0, zf, 0.85);
  wq.right(O, r, yb, yP, 0, zf, 0.85);
  const ni: Arch = { x: m, ys: y0 + 2.5, w: 2.1, k: 0.5 };
  pierced(wq, O, l, r, yb, y0 + 4.4, ni, y0 + 0.9, 0.5, zf, [0.7, 0.95]);
  // white rusticated blocks round it
  for (let i = 0; i < 7; i++) for (const o of [-1, 1]) wq.box(MARBLE, o < 0 ? m - 1.05 - (i % 2 ? 0.62 : 0.42) : m + 1.05, o < 0 ? m - 1.05 : m + 1.05 + (i % 2 ? 0.62 : 0.42), y0 + 0.9 + i * 0.245, y0 + 1.13 + i * 0.245, zf - 0.5, zf + 0.07, F | LF | RT | TP | UN, 0.95);
  ring(wq, MARBLE, m, ni.ys, 1.05, 1.62, ni.ys, zf + 0.07, zf - 0.5, 1);
  wq.poly({ m: 'dressed', t: tint('dressed', '#3a4147') }, [...outline(ni, y0 + 0.9, 0.04)].reverse().map(([x, y]): P3 => [x, y, zf - 0.55]), 0.9);
  wq.box(MARBLE, m - 1.6, m + 1.6, y0 + 0.5, y0 + 0.92, zf - 0.5, zf + 0.25, F | LF | RT | TP | UN, 0.98);
  for (const [x, h, w] of [[-0.52, 1.75, 0.27], [0.48, 1.85, 0.28], [-0.08, 1.12, 0.2], [0.14, 0.95, 0.18]] as const) {
    wq.turn(MARBLE, m + x, zf - 0.2, [[w * 1.25, y0 + 0.92], [w, y0 + 0.92 + h * 0.45], [w * 1.05, y0 + 0.92 + h * 0.72], [w * 0.45, y0 + 0.92 + h * 0.83], [0.001, y0 + 0.92 + h * 0.84]], 10, [0.8, 0.95, 1, 0.9, 0.85]);
    blob(wq, MARBLE, m + x, y0 + 0.92 + h * 0.91, zf - 0.16, 0.115, 0.145, 0.125, 9, 7);
  }
  const v: Arch = { x: m, ys: y0 + 6.7, w: 1.1, k: 0.5 };
  pierced(wq, O, l, r, y0 + 4.4, yP, v, y0 + 5.3, 0.16, zf, [0.95, 1]);
  moulded(wq, OC, v, y0 + 5.3, [[0.16, zf], [0.16, zf + 0.1], [0, zf + 0.1], [0, zf - 0.3]], [0.9, 1.04, 1, 0.6]);
  wq.poly(DARK, [...outline(v, y0 + 5.3, 0.02)].reverse().map(([x, y]): P3 => [x, y, zf - 0.3]), 0.9);
  for (const o of [-1, 1]) {
    const x = m + o * 1.25;
    wq.box(OC, x - 0.42, x + 0.42, y0 + 5.14, y0 + 6.86, zf - 0.2, zf + 0.08, F | LF | RT | TP | UN, 0.98);
    wq.front(DARK, x - 0.3, x + 0.3, y0 + 5.3, y0 + 6.66, zf + 0.085, 1);
    wq.sash(x - 0.3, x + 0.3, y0 + 5.3, y0 + 6.66, zf + 0.09, FR, 0, o + 4, 0);
    pilaster(wq, OC, m + o * (B - 0.35), 0.6, y0 + 4.5, yP, zf, 0.14);
  }
  wq.box(OC, m - 1.8, m + 1.8, y0 + 5.0, y0 + 5.16, zf, zf + 0.16, F | LF | RT | TP | UN, 1);
  cornice(wq, OC, l, r, y0 + 4.4, zf, 0.3);
  cornice(wq, OC, l, r, yP, zf, 0.4);
  wq.poly(O, [[l, yP + 0.2, zf], [r, yP + 0.2, zf], [m, yP + 2.1, zf]], 0.92);
  for (const o of [-1, 1]) { const a: P2 = [m + o * (B + 0.42), yP + 0.24], b: P2 = [m, yP + 2.32]; bar(wq, OC, o > 0 ? [b, a] : [a, b], 0.36, zf - 0.7, zf + 0.4, 1.04); }
  wq.box(O, l, r, yb, yP + 0.2, zf - 1.2, zf - 0.02, LF | RT | TP, 0.85);

  // ---- the steeple on top of it
  const S = 4.7, t = wq.turned(m - S / 2, zf - 0.5, 0), a1 = top + 5.4, S2 = 3.9, a2 = a1 + 3.9;
  inside(t, 0.5, S - 0.5, yE, a1, -S + 0.5, -0.5);
  around(t, S, S).forEach((q, side) => {
    const c = S / 2, w: Arch = { x: c, ys: a1 - 2.1, w: 1.5, k: 0.5 };
    pierced(q, O, 0, S, yE, a1, w, a1 - 3.9, 0.3, 0, [0.9, 1]);
    louvred(q, OC, 0, w, a1 - 3.9, 0.3);
    moulded(q, OC, w, w.ys - 0.05, [[0.44, 0], [0.44, 0.12], [0.2, 0.12], [0.2, 0]], [0.9, 1.05, 1, 0.6]);
    for (const x of [0.42, S - 0.42]) q.box(OC, x - 0.3, x + 0.3, yE, a1 - 0.4, 0, 0.12, F | LF | RT, 1);
    cornice(q, OC, 0, S, a1, 0, 0.42);
    // the clock
    const f = q.turned((S - S2) / 2, -(S - S2) / 2, 0), h = S2 / 2, yc = a1 + 1.85, R = 0.98;
    f.front(O, 0, S2, a1, a2, 0, [0.9, 0.9, 1, 1]);
    for (const x of [0.3, S2 - 0.3]) f.box(OC, x - 0.24, x + 0.24, a1 + 0.2, a2 - 0.3, 0, 0.1, F | LF | RT, 1);
    for (let i = 0; i < 24; i++) {
      const A = (i / 24) * TAU, B2 = ((i + 1) / 24) * TAU, at = (th: number, rr: number, z: number): P3 => [h + Math.cos(th) * rr, yc + Math.sin(th) * rr, z];
      f.poly(OC, [at(A, R - 0.03, 0.16), at(A, R + 0.2, 0.1), at(B2, R + 0.2, 0.1), at(B2, R - 0.03, 0.16)], 1.03);
      f.poly(OC, [at(A, R + 0.2, 0.1), at(A, R + 0.24, 0), at(B2, R + 0.24, 0), at(B2, R + 0.2, 0.1)], 0.8);
    }
    dials.push({ pos: f.world(h, yc, 0.12).clone(), dir: f.world(h, yc, 1.12).clone().sub(f.world(h, yc, 0.12)), r: R });
    // a wee pediment to each side of the clock stage
    cornice(f, OC, 0, S2, a2, 0, 0.34);
    f.poly(OC, [[h - 1.2, a2 + 0.25, 0.1], [h + 1.2, a2 + 0.25, 0.1], [h, a2 + 0.95, 0.1]], 1);
    urn(f, OC, 0.32, -0.32, a2 + 0.1, 0.95);
  });
  t.top(OC, 0, S, a1 + 0.2, -S, 0, 0.8);
  t.top(OC, 0.3, S - 0.3, a2 + 0.22, -S + 0.3, -0.3, 0.8);
  const cx = S / 2, cz = -S / 2, oc = Math.PI / 8, R8 = 1.42 / Math.cos(oc), a3 = a2 + 3.7;
  t.turn(O, cx, cz, [[R8, a2], [R8, a3]], 8, [0.9, 1], oc, TAU + oc);
  t.turn(OC, cx, cz, [[R8, a3 - 0.4], [R8 + 0.1, a3 - 0.3], [R8 + 0.32, a3 - 0.08], [R8 + 0.34, a3 + 0.08], [R8 - 0.2, a3 + 0.24]], 8, [0.65, 0.8, 1, 1.05, 1.05], oc, TAU + oc);
  for (let i = 0; i < 8; i++) {
    const q = t.turned(cx, cz, (i * Math.PI) / 4), a: Arch = { x: 0, ys: a3 - 1.45, w: 0.62, k: 0.5 };
    q.poly(P('#0c0c0d'), [...outline(a, a2 + 0.9, 0)].reverse().map(([x, y]): P3 => [x, y, 1.44]), 1);
    moulded(q, OC, a, a2 + 0.9, [[0.13, 1.4], [0.13, 1.52], [0, 1.52], [0, 1.42]], [0.9, 1.04, 1, 0.6]);
    for (let y = a2 + 1.05; y < a.ys; y += 0.32) q.poly(P('#5b5a55'), [[-0.31, y, 1.52], [0.31, y, 1.52], [0.31, y + 0.22, 1.44], [-0.31, y + 0.22, 1.44]], 0.9);
    if (i % 2 === 0) for (const [fr, s] of [[0.1, 1], [0.45, 0.6]] as const) {
      const y = a3 + 0.3 + fr * 10, d = 1.3 * (1 - fr) * 0.96;
      q.box(OC, -0.28 * s, 0.28 * s, y, y + 0.9 * s, d - 0.5, d + 0.12, F | LF | RT, 1);
      q.front(DARK, -0.15 * s, 0.15 * s, y + 0.12 * s, y + 0.8 * s, d + 0.13);
      q.poly(OC, [[-0.36 * s, y + 0.9 * s, d + 0.17], [0.36 * s, y + 0.9 * s, d + 0.17], [0, y + 1.4 * s, d + 0.17]], 1.04);
      q.poly(OC, [[0.36 * s, y + 0.9 * s, d + 0.17], [0.36 * s, y + 0.9 * s, d - 0.6], [0, y + 1.4 * s, d - 0.6], [0, y + 1.4 * s, d + 0.17]], 0.95);
      q.poly(OC, [[-0.36 * s, y + 0.9 * s, d - 0.6], [-0.36 * s, y + 0.9 * s, d + 0.17], [0, y + 1.4 * s, d + 0.17], [0, y + 1.4 * s, d - 0.6]], 0.95);
    }
  }
  const yS = a3 + 0.2, H = 10.6, q8 = 1.36 / Math.cos(oc);
  t.turn(O, cx, cz, [[q8, yS], [q8 * 0.96, yS + 0.3], [0.11, yS + H], [0.001, yS + H + 0.05]], 8, [0.85, 1, 1.04, 1], oc, TAU + oc);
  for (const f of [0.3, 0.62]) t.turn(OC, cx, cz, [[q8 * (1 - f) + 0.02, yS + H * f - 0.07], [q8 * (1 - f) + 0.11, yS + H * f], [q8 * (1 - f) - 0.02, yS + H * f + 0.1]], 8, [0.75, 1.05, 1.05], oc, TAU + oc);
  vane(t, cx, cz, yS + H, 0.9);

  // ---- the east end: a great round apse between a pair of towers
  eq.front(C, 0, D, yb, yE, 0, [0.68, 0.68, 1, 1]);
  const R = 4.3, seg = HI ? 28 : 16;
  eq.turn(C, m, 0, [[R + 0.35, yb], [R + 0.35, y0 + 0.9], [R + 0.12, y0 + 1.05], [R, y0 + 1.1], [R, yE - 0.5]], seg, [0.66, 0.8, 1, 0.9, 0.98], 0, Math.PI);
  eq.turn(CC, m, 0, [[R, y0 + 3.86], [R + 0.16, y0 + 3.94], [R + 0.16, y0 + 4.05], [R, y0 + 4.2]], seg, [0.6, 0.95, 1.06, 1.04], 0, Math.PI);
  eq.turn(CC, m, 0, [[R, yE - 0.5], [R + 0.1, yE - 0.4], [R + 0.1, yE - 0.1], [R + 0.18, yE], [R + 0.08, yE + 0.06], [R + 0.08, yE + 0.5], [R + 0.4, yE + 0.7], [R + 0.5, yE + 0.8], [R + 0.5, yE + 0.96], [R - 0.05, yE + 1.12], [R - 0.05, yE + 1.5], [R + 0.06, yE + 1.56], [R + 0.06, yE + 1.66], [R - 0.3, yE + 1.7]], seg, [0.7, 0.95, 0.95, 1, 0.8, 0.88, 0.72, 0.98, 1.06, 0.95, 0.98, 1.02, 1.06, 0.9], 0, Math.PI);
  const dome: P2[] = Array.from({ length: 8 }, (_, i) => { const a = (i / 7) * (Math.PI / 2); return [Math.max(0.001, (R - 0.3) * Math.cos(a)), yE + 1.66 + 2.6 * Math.sin(a)]; });
  const PALE: Stuff = { m: LEAD.m, t: LEAD.t.map((v) => Math.min(1.6, v * 1.35)) as unknown as Stuff['t'] };
  eq.turn(PALE, m, 0, dome, seg, 1, 0, Math.PI);
  if (HI) for (let i = 1; i < 10; i++) { const q = eq.turned(m, 0, (i / 10 - 0.5) * Math.PI); for (let j = 0; j < dome.length - 1; j++) q.poly(PALE, [[-0.03, dome[j][1], dome[j][0] + 0.03], [0.03, dome[j][1], dome[j][0] + 0.03], [0.03, dome[j + 1][1] + 0.03, dome[j + 1][0] + 0.03], [-0.03, dome[j + 1][1] + 0.03, dome[j + 1][0] + 0.03]], 1.12); }
  for (const [i, a] of [-0.95, 0, 0.95].entries()) {
    const q = eq.turned(m, 0, a);
    square(q, 0, y0 + 5.2, 1.3, 1.9, R + 0.02, i + 3);
    cornice(q, CC, -0.85, 0.85, y0 + 7.55, R, 0.24);
    square(q, 0, y0 + 1.7, 0.9, 1.2, R + 0.02, i + 8);
  }
  for (const a of [-1.36, -0.5, 0.5, 1.36]) { const q = eq.turned(m, 0, a); pilaster(q, CC, 0, 0.66, y0 + 4.2, yE - 0.5, R - 0.06, 0.22); }

  const Q = 4.0, h1 = y0 + 13.6, h2 = h1 + 4.1;
  for (const o of [0, 1]) {
    const e = eq.turned(o ? D - Q + 0.9 : -0.9, 0.9, 0), c = Q / 2;
    inside(e, 0.4, Q - 0.4, yb, h1, -Q + 0.4, -0.4);
    around(e, Q, Q).forEach((q, side) => {
      q.front(C, 0, Q, yb, h1, 0, [0.62, 0.62, 1, 1]);
      q.box(C, -0.2, Q + 0.2, yb, y0 + 0.75, -0.5, 0.2, F | LF | RT | TP, 0.76);
      for (const x of [0.36, Q - 0.36]) q.box(CC, x - 0.36, x + 0.36, y0 + 0.75, h1 - 0.4, 0, 0.12, F | LF | RT, 1);
      if (side !== 2) {
        square(q, c, y0 + 1.6, 0.8, 1.3, 0, side + 2);
        const w: Arch = { x: c, ys: y0 + 6.9, w: 0.95, k: 0.5 };
        q.poly({ m: 'leaded', t: [1, 1, 1] }, [...outline(w, y0 + 5, 0)].reverse().map(([x, y]): P3 => [x, y, 0.02]), 1, ([x, y]) => [(side + (x - c + 0.5)) / 8 - q.du, (y - y0 - 5) / 6.4 - q.dv]);
        moulded(q, CC, w, y0 + 5, [[0.26, 0], [0.26, 0.12], [0.08, 0.12], [0, 0.02]], [0.9, 1.04, 1, 0.6]);
      }
      string(q, CC, 0, Q, y0 + 4.0, 0, 0.14);
      cornice(q, CC, 0, Q, yE + 0.96, 0, 0.42);
      cornice(q, CC, 0, Q, h1, 0, 0.4);
      // the bell stage, open on every side
      const K = 3.2, f = q.turned((Q - K) / 2, -(Q - K) / 2, 0), k = K / 2, w: Arch = { x: k, ys: h2 - 1.5, w: 1.05, k: 0.5 };
      pierced(f, C, 0.35, K - 0.35, h1, h2, w, h1 + 0.9, 0.16, 0, [0.92, 1]);
      louvred(f, CC, 0, w, h1 + 0.9, 0.16, 0.5);
      moulded(f, CC, w, h1 + 0.9, [[0.3, 0], [0.3, 0.1], [0.12, 0.1], [0.12, 0]], [0.9, 1.04, 1, 0.6]);
      f.box(CC, 0.35, K - 0.35, h1 + 0.2, h1 + 0.9, 0, 0.16, F | LF | RT | TP, 1);
      for (const x of [0.62, K - 0.62]) column(f, CC, x, 0.2, h1 + 0.9, h2 - 0.45 - h1 - 0.9, 0.19, 'ionic', false);
      // the corner cut off, with a scroll leaning on it
      f.poly(C, [[0, h1, -0.35], [0.35, h1, 0], [0.35, h2, 0], [0, h2, -0.35]], [0.88, 0.95, 1, 0.95]);
      f.run(CC, [[0, h2 - 0.45], [0.42, h2 - 0.4], [0.42, h2 - 0.16], [0.56, h2 - 0.02], [0.56, h2 + 0.14], [0, h2 + 0.28]], 0.1, K - 0.1, LF | RT, [0.7, 0.95, 0.85, 0.98, 1.06, 1.05]);
      // a segment of a pediment over each opening, and an urn to each corner
      f.poly(CC, Array.from({ length: 9 }, (_, i): P3 => { const a = (i / 8) * Math.PI; return [k + Math.cos(a) * 1.15, h2 + 0.2 + Math.sin(a) * 0.62, 0.4]; }), 1);
      for (let i = 0; i < 8; i++) { const a = Math.PI - (i / 8) * Math.PI, b = Math.PI - ((i + 1) / 8) * Math.PI; f.poly(CC, [[k + Math.cos(a) * 1.15, h2 + 0.2 + Math.sin(a) * 0.62, 0.4], [k + Math.cos(b) * 1.15, h2 + 0.2 + Math.sin(b) * 0.62, 0.4], [k + Math.cos(b) * 1.15, h2 + 0.2 + Math.sin(b) * 0.62, -0.7], [k + Math.cos(a) * 1.15, h2 + 0.2 + Math.sin(a) * 0.62, -0.7]], 1.04); }
      urn(f, CC, 0.22, -0.22, h2 + 0.1, 0.72);
    });
    e.top(CC, 0, Q, h1 + 0.2, -Q, 0, 0.8);
    e.top(CC, 0.3, Q - 0.3, h2 + 0.2, -Q + 0.3, -0.3, 0.8);
    e.turn(CC, c, -c, [[1.3, h2 + 0.2], [1.3, h2 + 0.85], [1.44, h2 + 0.95], [1.4, h2 + 1.1], [1.26, h2 + 1.7], [0.98, h2 + 2.35], [0.6, h2 + 2.85], [0.42, h2 + 3.0], [0.42, h2 + 3.75], [0.54, h2 + 3.85], [0.5, h2 + 3.98], [0.26, h2 + 4.4], [0.07, h2 + 4.65], [0.16, h2 + 4.85], [0.12, h2 + 5.05], [0.001, h2 + 5.2]], 16, [0.8, 0.95, 1, 1.02, 1, 1.02, 1.04, 0.8, 0.9, 1, 1.04, 1.04, 0.9, 1, 1.05, 1.05]);
  }
  return dials;
}

// =====================================================================
// The watch tower, and the kirkyard it watched
// =====================================================================
const TW: Stuff = { m: 'ashlar', t: tint('ashlar', '#b3a586') }, TWC: Stuff = { m: 'dressed', t: tint('dressed', '#bcae90') };
/** The turret of 1827 on the corner of King's Stables Road. */
export function watchTower(city: City, x: number, z: number, y: number, facing: number) {
  city.at(x, z);
  const p = new Pen(city).face(x, z, Math.cos(facing), -Math.sin(facing)), R = 2.55, H = 7.6, seg = 28;
  p.turn(TW, 0, 0, [[R + 0.22, y - 5], [R + 0.22, y + 2.5], [R + 0.3, y + 2.58], [R + 0.3, y + 2.7], [R, y + 2.86], [R, y + H - 1.1]], seg, [0.7, 0.95, 1, 1.05, 1, 1]);
  p.turn(TWC, 0, 0, [[R, y + H - 1.5], [R + 0.1, y + H - 1.44], [R + 0.1, y + H - 1.32], [R, y + H - 1.24], [R + 0.05, y + H - 1.1], [R + 0.34, y + H - 0.8], [R + 0.38, y + H - 0.72], [R + 0.38, y + H - 0.1], [R + 0.02, y + H - 0.1], [R + 0.02, y + H - 0.9]], seg, [0.7, 1, 1.05, 0.9, 0.7, 0.95, 1, 1.02, 1.06, 0.6]);
  p.turn(LEAD, 0, 0, [[R + 0.05, y + H - 0.8], [0.001, y + H - 0.55]], 16, 0.7);
  const n = 12, w = (TAU * (R + 0.2)) / n;
  for (let i = 0; i < n; i++) {
    const q = p.turned(0, 0, (i / n) * TAU);
    q.box(TWC, -w * 0.27, w * 0.27, y + H - 0.12, y + H + 0.42, R + 0.03, R + 0.36, ALL, 1);
    q.box(TWC, -w * 0.31, w * 0.31, y + H + 0.42, y + H + 0.54, R - 0.02, R + 0.42, ALL | TP | UN, 1.05);
  }
  // blind arches, two by two, and one with a window in it
  for (let i = 0; i < 6; i++) for (const o of [-1, 1]) {
    const q = p.turned(0, 0, (i / 6) * TAU + o * 0.215), a: Arch = { x: 0, ys: y + 4.7, w: 0.72, k: 0.5 }, z1 = R + 0.02;
    q.poly(i === 0 ? P('#14161a') : TW, [...outline(a, y + 3.2, 0)].reverse().map(([u, v]): P3 => [u, v, z1]), i === 0 ? 1 : 0.62);
    moulded(q, TWC, a, y + 3.2, [[0.16, R - 0.04], [0.16, R + 0.1], [0.02, R + 0.1], [0, R + 0.02]], [0.9, 1.05, 1, 0.55]);
    q.box(TWC, -0.55, 0.55, y + 3.04, y + 3.2, R - 0.1, R + 0.16, F | LF | RT | TP | UN, 1);
  }
}

const TONES = ['#7d7a72', '#6b665c', '#8a8578', '#5d5a55', '#7b6f60', '#756158'].map((h): Stuff => ({ m: 'dressed', t: tint('dressed', h) }));
/** A leaning slab with a shaped head. */
function slab(p: Pen, s: Stuff, w: number, h: number, t: number, head: number, lean: number) {
  const r = w / 2, pts: P2[] = [[-r, -0.4]];
  if (head === 0) for (let i = 0; i <= 8; i++) { const a = Math.PI - (i / 8) * Math.PI; pts.push([Math.cos(a) * r, h - r * 0.7 + Math.sin(a) * r * 0.7]); } // round
  else if (head === 1) for (let i = 0; i <= 8; i++) { const a = Math.PI - (i / 8) * Math.PI; if (!i) pts.push([-r, h - r * 0.8]); pts.push([Math.cos(a) * r * 0.74, h - r * 0.8 + Math.sin(a) * r * 0.8]); if (i === 8) pts.push([r, h - r * 0.8]); } // shouldered
  else if (head === 2) pts.push([-r, h - r * 0.9], [0, h], [r, h - r * 0.9]); // peaked
  else pts.push([-r, h], [r, h]);
  pts.push([r, -0.4]);
  const at = ([x, y]: P2, z: number): P3 => [x, y, z + y * lean], c: P2 = [0, h * 0.45];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], k = (y: number) => (y < 0.1 ? 0.6 : 1);
    p.poly(s, [at(b, t / 2), at(a, t / 2), at(c, t / 2)], [k(b[1]), k(a[1]), 1]);
    p.poly(s, [at(a, -t / 2), at(b, -t / 2), at(c, -t / 2)], [k(a[1]), k(b[1]), 1]);
    p.poly(s, [at(a, t / 2), at(b, t / 2), at(b, -t / 2), at(a, -t / 2)], 1.03);
  }
}
/** Two hundred years of worthies, on the grass between the kirks. */
export function kirkyard(city: City, from: P2, to: P2, clear: (x: number, z: number) => boolean) {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let x = from[0]; x < to[0]; x += 2.5) for (let z = from[1]; z < to[1]; z += 1.75) {
    const px = x + (rnd() - 0.5) * 0.9, pz = z + (rnd() - 0.5) * 0.7, kind = rnd(), s = TONES[Math.floor(rnd() * TONES.length)], yaw = (rnd() - 0.5) * 0.22, q = rnd(), w = rnd();
    if (q < 0.3 || !clear(px, pz)) continue;
    const y = landAt(px, pz);
    city.at(px, pz);
    const p = new Pen(city).face(px, pz, Math.sin(yaw), -Math.cos(yaw)); // faces up the hill
    p.du = q * 9;
    p.oy = y;
    city.small(() => {
      if (kind < 0.72) slab(p, s, 0.62 + w * 0.36, 0.85 + q * 0.95, 0.13 + w * 0.05, Math.floor(w * 3.99), (rnd() - 0.55) * 0.16);
      else if (kind < 0.84) { // an obelisk on a block
        p.box(s, -0.42, 0.42, -0.4, 0.62, -0.42, 0.42, ALL | TP, 0.92);
        p.box(s, -0.48, 0.48, 0.62, 0.74, -0.48, 0.48, ALL | TP | UN, 1.03);
        const h = 2.4 + w * 1.2, a = 0.27, c: P3[] = [[-a, 0.74, a], [a, 0.74, a], [a, 0.74, -a], [-a, 0.74, -a]], d: P3[] = c.map(([i, , k]) => [i * 0.62, h, k * 0.62]);
        for (let i = 0; i < 4; i++) { p.poly(s, [c[i], c[(i + 1) % 4], d[(i + 1) % 4], d[i]], [0.9, 0.9, 1, 1]); p.poly(s, [d[i], d[(i + 1) % 4], [0, h + 0.3, 0]], 1.03); }
      } else if (kind < 0.93) { // a table tomb
        p.box(s, -0.42, 0.42, -0.4, 0.6, -0.85, 0.85, ALL, 0.8);
        p.box(s, -0.52, 0.52, 0.6, 0.72, -0.97, 0.97, ALL | TP | UN, 1.03);
      } else { // a Celtic cross
        p.box(s, -0.4, 0.4, -0.4, 0.4, -0.3, 0.3, ALL | TP, 0.92);
        p.box(s, -0.14, 0.14, 0.4, 2.35, -0.09, 0.09, ALL | TP, 1);
        p.box(s, -0.48, 0.48, 1.68, 1.92, -0.085, 0.085, ALL | TP | UN, 1);
        for (const z1 of [1, -1]) ring(z1 > 0 ? p : p.turned(0, 0, Math.PI), s, 0, 1.8, 0.27, 0.37, 1.8, 0.07, -0.07, 1, 10);
        for (let i = 0; i < 10; i++) { const a = Math.PI + (i / 10) * Math.PI, b2 = Math.PI + ((i + 1) / 10) * Math.PI, e = (t: number, r: number, zz: number): P3 => [Math.cos(t) * r, 1.8 + Math.sin(t) * r, zz]; for (const zz of [0.07, -0.07]) p.poly(s, zz > 0 ? [e(a, 0.27, zz), e(a, 0.37, zz), e(b2, 0.37, zz), e(b2, 0.27, zz)] : [e(b2, 0.27, zz), e(b2, 0.37, zz), e(a, 0.37, zz), e(a, 0.27, zz)], 1); p.poly(s, [e(b2, 0.37, 0.07), e(a, 0.37, 0.07), e(a, 0.37, -0.07), e(b2, 0.37, -0.07)], 0.8); }
      }
    });
  }
}
