import { baseH, flat, KERB } from '../world/Road';
import { BK, City, F, LF, P2, P3, Pen, RT, Stuff, TP, UN } from './Mesher';
import { HI, sash } from './Front';
import { LEAD, mul, P, tint } from './Styles';
import { around, blob, column, plot } from './Monuments';
import { arched, ring } from './Gatehouse';
import { Arch, bar, buttress, crenels, crown, gothic, louvred, moulded, openwork, outline, pierced, pinnacle, portal, roundel } from './Gothic';
import type { Dial } from './Balmoral';

/** St Giles', the Tron Kirk and the Canongate Tolbooth: the three big old things on the Royal Mile. */
const GILT = P('#c89a3c'), DARK = P('#0d0c0b'), IRON = P('#17191b');
const SLATE: Stuff = { m: 'slate', t: tint('slate', '#5f6062') };
const PIPE = P('#24282b');

// =====================================================================
// St Giles'
// =====================================================================
const ASH: Stuff = { m: 'ashlar', t: tint('ashlar', '#8b8374') }, CUT: Stuff = { m: 'dressed', t: tint('dressed', '#968d7c') };
const OLD: Stuff = { m: 'ashlar', t: tint('ashlar', '#82786a') }, OLDCUT: Stuff = { m: 'dressed', t: tint('dressed', '#8b8070') };
/** Darkness inside, so no daylight shows at a joint in the stonework. */
export const inside = (p: Pen, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => p.box(DARK, x0, x1, y0, y1, z0, z1, F | LF | RT | BK | TP, 1);
export const string = (p: Pen, s: Stuff, x0: number, x1: number, y: number, z = 0, d = 0.16, ends = LF | RT) => p.run(s, [[z, y - 0.16], [z + d, y - 0.05], [z + d, y + 0.06], [z, y + 0.2]], x0, x1, ends, [0.55, 0.95, 1.08, 1.04]);

/**
 * Smooth grey ashlar, as Burn left it in 1833, round a tower three hundred and fifty years older.
 * The tower stands on the street at `sT`, `uT`, its top (where the crown goes) at `yT`.
 */
export function stGiles(city: City, s0: number, s1: number, sT: number, uT: number, yT: number) {
  const U = 12.75, { p, W } = plot(city, 1, s0, s1, U), D = 22, y0 = baseH(s0) + KERB, yb = baseH(s1) - 2;
  const [, wq, bq, eq] = around(p, W, D);
  const gAt = (x: number) => baseH(s1 + ((s0 - s1) * x) / W) + KERB;
  const yA = y0 + 8.7, yN = y0 + 15.2, yR = y0 + 20.0, aisle = 5.5;
  const mid = flat(sT, uT), xT = p.local(mid.x, mid.z)[0], h = 3.2;
  // ---- the aisle along the street, five bays either side of the tower
  const win = (q: Pen, a: number, b: number, i: number, z = 0) => {
    const w: Arch = { x: (a + b) / 2, ys: y0 + 5.0, w: 2.7, k: 1 }, sill = y0 + 2.5;
    pierced(q, ASH, a, b, yb, yA, w, sill, 0.42, z, [0.72, 0.97]);
    gothic(q, CUT, z, { a: w, sill, lights: i % 2 ? 3 : 4, style: i % 2 ? 'crossing' : 'paired', off: 0.42, seed: i * 3 + 1 });
  };
  const bay = W / 11.2, sides: [number, number][] = [[0, xT - h], [xT + h, W]];
  inside(p, 1.4, W - 1.4, yb, yA - 0.3, -D + 0.6, -1.0);
  inside(p, 0.8, W - 0.8, yA - 0.4, yN, -D + aisle + 0.6, -aisle - 0.5);
  let n = 0;
  for (const [a, b] of sides) {
    const m = Math.max(1, Math.round((b - a) / bay)), g = (b - a) / m;
    for (let i = 0; i < m; i++) {
      const x0 = a + i * g, x1 = x0 + g, door = a === 0 && i === m - 1;
      // each bay's plinth is level, so it steps down with the hill
      const yp = gAt(x1) + 0.62;
      if (door) {
        const gy = gAt((x0 + x1) / 2) + 0.12, d: Arch = { x: (x0 + x1) / 2, ys: gy + 2.7, w: 1.9, k: 0.85 };
        pierced(p, ASH, x0, x1, yb, yA, d, gy, 0.62, 0, [0.72, 0.97]);
        portal(p, ASH, CUT, d, gy, 0, { off: 0.62, deep: 0.75, gable: 1.7 });
        p.box(CUT, d.x - 2.1, d.x + 2.1, gy - 1.2, gy - 0.1, -0.2, 0.34, F | LF | RT | TP, 0.95);
      } else {
        win(p, x0, x1, n);
        p.box(ASH, x0, x1, yb, yp, 0, 0.13, F, 0.78);
        p.run(CUT, [[0.13, yp], [0.17, yp + 0.02], [0.17, yp + 0.08], [0, yp + 0.24]], x0, x1, 0, [0.7, 1, 1.05, 1]);
      }
      n++;
    }
    for (let i = 0; i <= m; i++) {
      const x = Math.min(W - 0.42, Math.max(0.42, a + i * g));
      if (Math.abs(x - xT) < h + 0.6) continue;
      buttress(p, ASH, CUT, x, 0.84, yb, 0, [[gAt(x) + 1.1, 0.5], [y0 + 5.4, 0.42], [yA - 0.6, 0.3]]);
      pinnacle(p, CUT, x, 0.02, yA + 0.05, 0.56, 3.5);
    }
    string(p, CUT, a, b, yA, 0, 0.2, 0);
    openwork(p, CUT, a, b, yA + 0.2, 1.05, -0.02);
    // lead from the gutter up to the wall of the nave
    p.poly(LEAD, [[a, yA + 0.12, -0.3], [b, yA + 0.12, -0.3], [b, y0 + 10.4, -aisle], [a, y0 + 10.4, -aisle]], 0.7);
    if (HI) p.city.small(() => { for (let x = a + 0.7; x < b; x += 0.75) p.poly(LEAD, [[x - 0.03, yA + 0.18, -0.3], [x + 0.03, yA + 0.18, -0.3], [x + 0.03, y0 + 10.46, -aisle], [x - 0.03, y0 + 10.46, -aisle]], 0.95); });
    // ---- and the nave over it
    const c = Math.max(1, Math.round((b - a) / bay)), gc = (b - a) / c;
    for (let i = 0; i < c; i++) {
      const x0 = a + i * gc, x1 = x0 + gc, w: Arch = { x: (x0 + x1) / 2, ys: y0 + 12.5, w: 2.0, k: 1 };
      pierced(p, ASH, x0, x1, y0 + 10.2, yN, w, y0 + 11.2, 0.3, -aisle, [0.8, 1]);
      gothic(p, CUT, -aisle, { a: w, sill: y0 + 11.2, lights: 2, style: 'paired', off: 0.3, deep: 0.36, seed: i * 2 + n });
      if (i) buttress(p, ASH, CUT, x0, 0.6, y0 + 10.2, -aisle, [[yN - 1.2, 0.26]]);
    }
    string(p, CUT, a, b, yN, -aisle, 0.22, 0);
    crenels(p, ASH, CUT, a, b, yN + 0.2, 0.95, -aisle);
  }
  // the nave roof
  const nz = [-aisle, -(D - aisle)], rz = -D / 2;
  for (const [za, zb, k] of [[nz[0] - 0.35, rz, 0.95], [nz[1] + 0.35, rz, 0.8]] as const) {
    const pts: P3[] = [[0.3, yN + 0.3, za], [W - 0.3, yN + 0.3, za], [W - 0.3, yR - 0.35, zb], [0.3, yR - 0.35, zb]];
    p.poly(LEAD, za > zb ? pts : [pts[1], pts[0], pts[3], pts[2]], k);
    if (HI) p.city.small(() => { for (let x = 1; x < W; x += 0.8) { const q: P3[] = [[x - 0.03, yN + 0.35, za], [x + 0.03, yN + 0.35, za], [x + 0.03, yR - 0.3, zb], [x - 0.03, yR - 0.3, zb]]; p.poly(LEAD, za > zb ? q : [q[1], q[0], q[3], q[2]], k * 1.25); } });
  }
  p.box(LEAD, 0.3, W - 0.3, yR - 0.42, yR - 0.24, rz - 0.13, rz + 0.13, F | BK | TP, 1);
  // ---- the ends: a tall gable between two low ones
  const end = (q: Pen, west: boolean) => {
    for (const [a, b] of [[0, aisle], [D - aisle, D]]) {
      win(q, a, b, west ? 5 : 8);
      string(q, CUT, a, b, yA, 0, 0.2);
      openwork(q, CUT, a, b, yA + 0.2, 1.05, -0.02);
      q.box(ASH, a, b, yb, y0 + 0.62, 0, 0.13, F, 0.78);
      q.run(CUT, [[0.13, y0 + 0.62], [0.17, y0 + 0.64], [0.17, y0 + 0.7], [0, y0 + 0.86]], a, b, 0, [0.7, 1, 1.05, 1]);
    }
    const a = aisle, b = D - aisle, m = D / 2, big: Arch = { x: m, ys: y0 + (west ? 9.6 : 8.4), w: 5.4, k: 1 }, sill = y0 + (west ? 6.9 : 3.4), split = y0 + 6.4;
    if (west) {
      const d: Arch = { x: m, ys: y0 + 2.9, w: 2.5, k: 0.85 };
      pierced(q, ASH, a, b, yb, split, d, y0 + 0.1, 0.95, 0, [0.72, 0.97]);
      portal(q, ASH, CUT, d, y0 + 0.1, 0, { off: 0.95, deep: 1.15, gable: 0.7 });
      pierced(q, ASH, a, b, split, yN + 0.02, big, sill, 0.55, 0, [0.97, 1]);
    } else pierced(q, ASH, a, b, yb, yN + 0.02, big, sill, 0.55, 0, [0.72, 1]);
    gothic(q, CUT, 0, { a: big, sill, lights: 4, style: 'paired', off: 0.55, deep: 0.65, seed: west ? 0 : 4, bar: 0.24 });
    // the gable itself, coped, with a foiled opening
    q.poly(ASH, [[a, yN, 0], [b, yN, 0], [m, yR + 0.5, 0]], 1);
    q.poly(ASH, [[b, yN, -0.5], [a, yN, -0.5], [m, yR + 0.5, -0.5]], 0.8);
    q.poly(DARK, Array.from({ length: 12 }, (_, i): P3 => { const t = (i / 12) * Math.PI * 2; return [m + Math.cos(t) * 0.62, yN + 1.75 + Math.sin(t) * 0.62, 0.02]; }), 1);
    roundel(q, CUT, m, yN + 1.75, 0.8, 0.2, 0, 0.14, 4, Math.PI / 4);
    string(q, CUT, a, b, yN, 0, 0.2, 0);
    for (const o of [-1, 1]) {
      const A: P2 = [m + o * (m - a + 0.1), yN + 0.15], B: P2 = [m, yR + 0.75];
      bar(q, CUT, o > 0 ? [B, A] : [A, B], 0.42, -0.6, 0.16, 1.04);
      if (HI) city.small(() => { for (let i = 1; i < 9; i++) { const f = i / 9, x = A[0] + (B[0] - A[0]) * f + o * 0.16, y = A[1] + (B[1] - A[1]) * f + 0.2; q.turn(CUT, x, -0.1, [[0.001, y - 0.08], [0.15, y + 0.08], [0.001, y + 0.26]], 5); } });
      const x = m + o * (m - a);
      buttress(q, ASH, CUT, x, 1.15, yb, 0, [[y0 + 1.6, 0.95], [y0 + 8.8, 0.72], [yN - 0.4, 0.48]]);
      pinnacle(q, CUT, x, 0.05, yN - 0.1, 0.95, 5.0);
      pinnacle(q, CUT, m + o * (m - 0.42), -0.1, yA + 0.05, 0.56, 3.5);
    }
    pinnacle(q, CUT, m, -0.2, yR + 0.55, 0.3, 1.9);
  };
  end(wq, true);
  end(eq, false);
  bq.front(ASH, 0, W, yb, yA + 1, 0, [0.6, 0.6, 0.9, 0.9]);
  bq.front(ASH, 0, W, yA, yN + 1, -aisle, 0.9);
  bq.poly(LEAD, [[0, yA + 1, 0], [W, yA + 1, 0], [W, y0 + 10.4, -aisle], [0, y0 + 10.4, -aisle]], 0.7);

  // ---- the tower
  const t = p.turned(xT - h, U - (uT - h), 0), T = 2 * h, c = 1.1, r = -0.34;
  const y1 = yA + 0.9, y2 = yT - 8.4;
  inside(t, 1.0, T - 1.0, yb, yT - 0.4, -T + 1.0, -1.0);
  around(t, T, T).forEach((q, side) => {
    const m = T / 2;
    // clasping buttresses at the corners, the wall between them set back
    for (const [a, b] of [[0, c], [T - c, T]]) {
      q.front(OLD, a, b, yb, yT, 0, [0.72, 0.72, 1, 1]);
      if (a) q.left(OLD, a, yb, yT, r, 0, 0.7); else q.right(OLD, b, yb, yT, r, 0, 0.7);
    }
    const a = c, b = T - c;
    if (side === 0) {
      const w: Arch = { x: m, ys: y0 + 5.2, w: 2.9, k: 1 }, sill = y0 + 2.4;
      pierced(q, OLD, a, b, yb, y1, w, sill, 0.42, r, [0.72, 0.95]);
      gothic(q, OLDCUT, r, { a: w, sill, lights: 4, style: 'paired', off: 0.42, deep: 0.55, seed: 2 });
      const yp = gAt(xT) + 0.62;
      q.box(OLD, a, b, yb, yp, r, r + 0.13, F, 0.78);
      q.run(OLDCUT, [[r + 0.13, yp], [r + 0.17, yp + 0.08], [r, yp + 0.24]], a, b, 0, [0.7, 1.05, 1]);
    } else q.front(OLD, a, b, yb, y1, r, 0.9);
    // the plain middle: a slit or two and a small window
    const s: Arch = { x: m, ys: y2 - 2.4, w: 1.0, k: 1 };
    pierced(q, OLD, a, b, y1, y2, s, y2 - 4.3, 0.24, r, [0.95, 1]);
    louvred(q, OLDCUT, r, s, y2 - 4.3);
    // three lancets to let the bells out
    const lw = (b - a) / 3;
    for (let i = 0; i < 3; i++) {
      const l: Arch = { x: a + (i + 0.5) * lw, ys: yT - 3.6, w: 0.78, k: 1.05 };
      pierced(q, OLD, a + i * lw, a + (i + 1) * lw, y2, yT - 1.0, l, yT - 7.2, 0.24, r, [0.95, 1]);
      louvred(q, OLDCUT, r, l, yT - 7.2);
      moulded(q, OLDCUT, l, l.ys - 0.1, [[0.4, r], [0.37, r + 0.09], [0.27, r + 0.1], [0.23, r]], [0.9, 1.06, 1, 0.55]);
    }
    q.front(OLD, a, b, yT - 1.0, yT, r, 0.95);
    for (const y of [y1, y2]) q.run(OLDCUT, [[0, y - 0.18], [0.17, y - 0.05], [0.17, y + 0.06], [0, y + 0.24]], -0.02, T + 0.02, LF | RT, [0.55, 0.95, 1.08, 1.04]), q.front(OLDCUT, a, b, y - 0.18, y + 0.24, -0.005, 0.8);
    // corbels, and the course the crown stands on
    q.under(OLDCUT, a, b, yT - 0.62, r, 0, 0.4);
    q.front(OLDCUT, a, b, yT - 0.62, yT, 0.0, 0.95);
    if (HI) city.small(() => { for (let i = 0; i < 11; i++) { const x = 0.32 + (i * (T - 0.64)) / 10; q.box(OLDCUT, x - 0.14, x + 0.14, yT - 0.86, yT - 0.42, 0, 0.26, F | LF | RT | UN, 0.95); } });
    q.run(OLDCUT, [[0, yT - 0.5], [0.24, yT - 0.4], [0.34, yT - 0.28], [0.34, yT - 0.06], [0, yT]], -0.3, T + 0.3, LF | RT, [0.6, 0.75, 0.95, 1.06, 1.06]);
    // a spout at each corner to throw the rain clear
    q.box(OLDCUT, 0.44, 0.68, yT - 0.42, yT - 0.18, 0, 0.85, F | LF | RT | TP | UN, 0.9);
    q.box(OLDCUT, T - 0.68, T - 0.44, yT - 0.42, yT - 0.18, 0, 0.85, F | LF | RT | TP | UN, 0.9);
  });
  t.top(LEAD, 0, T, yT + 0.01, -T, 0, 0.7);
}

// =====================================================================
// The Tron Kirk
// =====================================================================
const TR: Stuff = { m: 'ashlar', t: tint('ashlar', '#8f8069') }, TC: Stuff = { m: 'dressed', t: tint('dressed', '#9a8a71') }, TD: Stuff = { m: 'dressed', t: mul(tint('dressed', '#9a8a71'), 0.5) };

/** A round-headed window of two lights, its middle bar forking at the top. */
export function forked(p: Pen, wall: Stuff, cut: Stuff, x0: number, x1: number, y0: number, y1: number, a: Arch, sill: number, z: number, seed: number) {
  const o = 0.34, zb = z - 0.36, zf = zb + 0.18;
  pierced(p, wall, x0, x1, y0, y1, a, sill, o, z, [0.76, 0.98]);
  moulded(p, cut, a, sill, [[o, z], [o, z + 0.09], [0.2, z + 0.09], [0.18, z + 0.04], [0, z + 0.04], [0, zb]], [0.9, 1.04, 1, 0.8, 0.98, 0.6]);
  p.box(cut, a.x - a.w / 2 - o - 0.08, a.x + a.w / 2 + o + 0.08, sill - 0.22, sill, zb, z + 0.16, F | LF | RT | TP | UN, 1);
  p.poly({ m: 'leaded', t: [1, 1, 1] }, [...outline(a, sill, 0.02)].reverse().map(([x, y]) => [x, y, zb + 0.02] as P3), 1, ([x, y]) => [((seed % 8) + (x - a.x + a.w / 2) / (a.w / 3)) / 8 - p.du, (y - sill) / 6.4 - p.dv]);
  const R = a.w / 2;
  for (const f of [-1, 1]) bar(p, cut, [[a.x + (f * a.w) / 6, sill], [a.x + (f * a.w) / 6, a.ys]], 0.12, zb, zf);
  bar(p, cut, [[a.x - R, a.ys], [a.x + R, a.ys]], 0.12, zb, zf - 0.01);
  bar(p, cut, outline({ x: a.x, ys: a.ys, w: a.w / 3, k: 0.5 }, a.ys, 0.02, 5), 0.11, zb, zf - 0.02);
  for (const f of [-1, 1]) bar(p, cut, outline({ x: a.x + (f * a.w) / 3, ys: a.ys, w: a.w / 3, k: 0.5 }, a.ys, 0.02, 4), 0.1, zb, zf - 0.03);
  // a keystone
  p.poly(cut, [[a.x - 0.17, crown(a) - 0.02, z + 0.17], [a.x + 0.17, crown(a) - 0.02, z + 0.17], [a.x + 0.27, crown(a) + 0.62, z + 0.2], [a.x - 0.27, crown(a) + 0.62, z + 0.2]], 1.05);
  p.poly(cut, [[a.x - 0.27, crown(a) + 0.62, z], [a.x - 0.17, crown(a) - 0.02, z], [a.x - 0.17, crown(a) - 0.02, z + 0.17], [a.x - 0.27, crown(a) + 0.62, z + 0.2]], 0.9);
  p.poly(cut, [[a.x + 0.17, crown(a) - 0.02, z], [a.x + 0.27, crown(a) + 0.62, z], [a.x + 0.27, crown(a) + 0.62, z + 0.2], [a.x + 0.17, crown(a) - 0.02, z + 0.17]], 0.9);
}
/** A flat pilaster with a scrolled capital. */
export function pilaster(p: Pen, s: Stuff, x: number, w: number, y0: number, y1: number, z: number, d = 0.16) {
  const h = w / 2;
  p.box(s, x - h, x + h, y0 + 0.3, y1 - 0.42, z, z + d, F | LF | RT, 1);
  p.box(s, x - h - 0.07, x + h + 0.07, y0, y0 + 0.3, z, z + d + 0.07, F | LF | RT | TP, 0.95);
  p.box(s, x - h - 0.1, x + h + 0.1, y1 - 0.12, y1, z, z + d + 0.12, F | LF | RT | UN, 1.04);
  p.box(s, x - h - 0.02, x + h + 0.02, y1 - 0.42, y1 - 0.12, z, z + d + 0.05, F | LF | RT, 0.9);
  if (HI) p.city.small(() => { for (const o of [-1, 1]) blob(p, s, x + o * h * 0.86, y1 - 0.27, z + d + 0.05, 0.15, 0.15, 0.06, 8, 5); });
}
export const entab = (p: Pen, s: Stuff, x0: number, x1: number, y: number, z: number, ends = LF | RT) => {
  p.run(s, [[z + 0.04, y], [z + 0.08, y + 0.26], [z + 0.12, y + 0.28], [z + 0.04, y + 0.34], [z + 0.04, y + 0.74], [z + 0.12, y + 0.8], [z + 0.34, y + 0.9], [z + 0.44, y + 0.96], [z + 0.44, y + 1.08], [z + 0.5, y + 1.2], [z, y + 1.28]], x0, x1, ends, [0.85, 0.95, 1, 0.8, 0.85, 0.7, 0.72, 0.95, 1, 1.08, 1.05]);
};
const obelisk = (p: Pen, s: Stuff, x: number, z: number, y: number, w: number, h: number) => {
  const r = w / 2;
  p.box(s, x - r, x + r, y, y + w * 1.1, z - r, z + r, F | LF | RT | BK, 1);
  p.box(s, x - r * 1.2, x + r * 1.2, y + w * 1.1, y + w * 1.3, z - r * 1.2, z + r * 1.2, F | LF | RT | BK | TP | UN, 1.03);
  const b = y + w * 1.3, q = r * 0.72, T: P3 = [x, y + h, z], c: P3[] = [[x - q, b, z + q], [x + q, b, z + q], [x + q, b, z - q], [x - q, b, z - q]];
  for (let i = 0; i < 4; i++) p.poly(s, [c[i], c[(i + 1) % 4], T], [0.92, 0.92, 1.04]);
  blob(p, s, x, y + h, z, r * 0.36, r * 0.36, r * 0.36, 7, 5);
};

export function tron(city: City, s0: number, s1: number, u: number): Dial[] {
  const { p, W } = plot(city, 1, s0, s1, u), D = 13, y0 = baseH(s0) + KERB, yb = baseH(s1) - 2, yE = y0 + 9.6, top = yE + 1.28;
  const [, rt, bk, lf] = around(p, W, D), m = W / 2, B = 3.1, dials: Dial[] = [];
  inside(p, 0.7, W - 0.7, yb, top, -D + 0.7, -0.62);
  // ---- the front: a window either side of the bay with the door in it
  for (const [i, [a, b]] of [[0, m - B], [m + B, W]].entries()) {
    forked(p, TR, TC, a, b, yb, yE, { x: (a + b) / 2, ys: y0 + 5.6, w: 3.3, k: 0.5 }, y0 + 2.3, 0, i * 4 + 1);
    for (const x of [a + 0.55, b - 0.55]) pilaster(p, TC, x, 0.86, y0 + 0.9, yE, 0);
    p.box(TR, a, b, yb, y0 + 0.75, 0, 0.2, F | LF | RT, 0.78);
    p.run(TC, [[0.2, y0 + 0.75], [0.24, y0 + 0.8], [0.24, y0 + 0.86], [0, y0 + 0.92]], a, b, LF | RT, [0.8, 1, 1.05, 1]);
    entab(p, TC, a - (i ? 0 : 0.0), b, yE, 0);
    p.box(TC, a, b, top, top + 0.75, -0.4, 0.04, F | LF | RT | TP | BK, 1);
    obelisk(p, TC, i ? W - 0.6 : 0.6, -0.5, top + 0.7, 0.8, 3.6);
  }
  // the middle bay, forward a wee bit
  const zf = 0.34, door: Arch = { x: m, ys: y0 + 5.7, w: 2.7, k: 0.5 };
  const l = m - B, r = m + B, g = baseH(352) + KERB + 0.1;
  pierced(p, TR, l, r, yb, yE, door, g, 0.36, zf, [0.76, 0.98]);
  p.left(TR, l, yb, yE + 0.02, 0, zf, 0.9);
  p.right(TR, r, yb, yE + 0.02, 0, zf, 0.9);
  moulded(p, TC, door, g, [[0.36, zf], [0.36, zf + 0.1], [0.2, zf + 0.1], [0.18, zf + 0.04], [0, zf + 0.04], [0, zf - 0.5]], [0.9, 1.04, 1, 0.8, 0.98, 0.55]);
  // red doors, a lintel, and a fan of glass over them
  const yd = g + 3.5, zd = zf - 0.5, red = P('#7d1d18');
  p.front(DARK, m - 1.4, m + 1.4, g, yd, zd, 1);
  for (const o of [-1, 1]) {
    p.box(red, o < 0 ? m - 1.32 : m + 0.02, o < 0 ? m - 0.02 : m + 1.32, g + 0.04, yd, zd, zd + 0.06, F | LF | RT, 0.95);
    if (HI) city.small(() => { for (let i = 0; i < 4; i++) for (const q of [0.34, 0.98]) p.box(red, m + o * q - 0.25, m + o * q + 0.25, g + 0.22 + i * 0.82, g + 0.86 + i * 0.82, zd + 0.06, zd + 0.09, F | LF | RT | TP | UN, 0.8 + 0.16 * (i % 2)); });
  }
  p.box(TC, m - 1.42, m + 1.42, yd, yd + 0.34, zd, zd + 0.22, F | UN | TP, 0.95);
  p.poly({ m: 'leaded', t: [1, 1, 1] }, [...outline(door, yd + 0.3, 0.02)].reverse().map(([x, y]) => [x, y, zd + 0.02] as P3), 1, ([x, y]) => [(5 + (x - m + 1.35) / 0.9) / 8 - p.du, (y - yd) / 7.2 - p.dv]);
  bar(p, TC, [[m - 1.35, door.ys], [m + 1.35, door.ys]], 0.12, zd, zd + 0.16);
  for (const o of [-1, 1]) bar(p, TC, [[m + o * 0.45, yd + 0.3], [m + o * 0.45, door.ys]], 0.12, zd, zd + 0.17);
  bar(p, TC, outline({ x: m, ys: door.ys, w: 1.1, k: 0.5 }, door.ys, 0, 6), 0.12, zd, zd + 0.15);
  for (const t of [45, 90, 135]) { const c = Math.cos((t * Math.PI) / 180), q = Math.sin((t * Math.PI) / 180); bar(p, TC, c > 0.1 ? [[m + c * 1.35, door.ys + q * 1.35], [m + c * 0.55, door.ys + q * 0.55]] : [[m + c * 0.55, door.ys + q * 0.55], [m + c * 1.35, door.ys + q * 1.35]], 0.1, zd, zd + 0.14); }
  for (const o of [-1, 1]) { pilaster(p, TC, m + o * 2.18, 0.5, y0 + 0.9, yE, zf, 0.2); pilaster(p, TC, m + o * 2.8, 0.42, y0 + 0.9, yE, zf, 0.14); }
  p.box(TR, l, m - 1.75, yb, y0 + 0.75, zf, zf + 0.2, F | LF | RT | TP, 0.78);
  p.box(TR, m + 1.75, r, yb, y0 + 0.75, zf, zf + 0.2, F | LF | RT | TP, 0.78);
  p.box(TC, m - 1.8, m + 1.8, yb, g + 0.03, zf - 0.5, zf + 0.36, F | LF | RT | TP, 0.95);
  entab(p, TC, l - 0.02, r + 0.02, yE, zf);
  // a pediment over it
  const yp = top, ph = 1.5;
  p.poly(TC, [[l, yp, zf], [r, yp, zf], [m, yp + ph, zf]], 0.85);
  for (const o of [-1, 1]) { const A: P2 = [m + o * (B + 0.45), yp + 0.02], C: P2 = [m, yp + ph + 0.18]; bar(p, TC, o > 0 ? [C, A] : [A, C], 0.36, zf - 0.6, zf + 0.46, 1.05); }
  // the burgh's arms in the middle of it
  p.poly(TC, Array.from({ length: 14 }, (_, i): P3 => { const t = (i / 14) * Math.PI * 2; return [m + Math.cos(t) * 0.5, yp + 0.62 + Math.sin(t) * 0.44, zf + 0.08]; }), 1.1);
  // ---- the other three sides
  for (const [q, L, k] of [[rt, D, 0], [lf, D, 1], [bk, W, 2]] as const) {
    if (k < 2) forked(q, TR, TC, 0, L, yb, yE, { x: L / 2, ys: y0 + 5.6, w: 3.6, k: 0.5 }, y0 + 2.3, 0, k * 3 + 2);
    else q.front(TR, 0, L, yb, yE, 0, 0.85);
    for (const x of [0.55, L - 0.55]) pilaster(q, TC, x, 0.86, y0 + 0.9, yE, 0);
    entab(q, TC, 0, L, yE, 0);
    // the gable, broken in the middle
    if (k < 2) {
      q.poly(TR, [[0, top, 0], [L, top, 0], [L * 0.74, top + 2.7, 0], [L * 0.26, top + 2.7, 0]], 0.95);
      for (const o of [-1, 1]) { const A: P2 = [L / 2 + o * (L / 2 + 0.1), top + 0.05], C: P2 = [L / 2 + o * L * 0.24, top + 2.8]; bar(q, TC, o > 0 ? [C, A] : [A, C], 0.34, -0.5, 0.2, 1.05); obelisk(q, TC, L / 2 + o * L * 0.24, -0.3, top + 2.6, 0.6, 2.6); }
      q.box(TC, L * 0.26, L * 0.74, top + 2.7, top + 2.95, -0.5, 0.2, F | LF | RT | TP | UN, 1);
    }
  }
  // roof
  const e = -0.45, zr = -D / 2, yr = top + 4.2;
  p.poly(SLATE, [[0.3, top + 0.3, e], [W - 0.3, top + 0.3, e], [W - 2.4, yr, zr], [2.4, yr, zr]], 1);
  p.poly(SLATE, [[W - 0.3, top + 0.3, -D - e], [0.3, top + 0.3, -D - e], [2.4, yr, zr], [W - 2.4, yr, zr]], 0.85);
  p.poly(SLATE, [[W - 0.3, top + 0.3, e], [W - 0.3, top + 0.3, -D - e], [W - 2.4, yr, zr]], 0.9);
  p.poly(SLATE, [[0.3, top + 0.3, -D - e], [0.3, top + 0.3, e], [2.4, yr, zr]], 0.9);
  p.box(LEAD, 2.4, W - 2.4, yr - 0.06, yr + 0.1, zr - 0.13, zr + 0.13, F | LF | RT | TP | BK, 1);

  // ---- the steeple
  const h = 2.75, zc = zf - 0.5 - h, y1 = top + 0.2, y2 = y1 + 8.8;
  p.box(TR, m - h - 0.25, m + h + 0.25, yE, y1 + 1.7, zc - h - 0.25, zc + h + 0.25, F | LF | RT | BK | TP, 0.92);
  const t = p.turned(m - h, zc + h, 0), S = 2 * h, h3 = 2.02, y3 = y2 + 7.2;
  inside(t, 0.62, S - 0.62, y1, y2, -S + 0.62, -0.62);
  inside(t, S / 2 - h3 + 0.25, S / 2 + h3 - 0.25, y2, y3, -S / 2 - h3 + 0.25, -S / 2 + h3 - 0.25);
  around(t, S, S).forEach((q, side) => {
    const c = S / 2;
    // belfry: a tall pair of louvred lights under one hood
    for (const x of [0.36, S - 0.36]) q.box(TC, x - 0.36, x + 0.36, y1, y2, -0.3, 0.12, F | LF | RT, 1);
    const w: Arch = { x: c, ys: y1 + 5.4, w: 2.5, k: 0.5 }, sill = y1 + 2.3;
    pierced(q, TR, 0.7, S - 0.7, y1, y2, w, sill, 0.26, 0, [0.92, 1]);
    moulded(q, TC, w, sill, [[0.26, 0], [0.26, 0.1], [0.1, 0.12], [0, 0.04], [0, -0.45]], [0.9, 1.05, 1, 0.9, 0.55]);
    q.poly(TD, [...outline(w, sill, 0.02)].reverse().map(([x, y]) => [x, y, -0.45] as P3), 0.8);
    for (const o of [-1, 1]) louvred(q, TC, -0.24, { x: c + o * 0.62, ys: w.ys - 0.1, w: 0.86, k: 0.5 }, sill + 0.12, 0.12, 0.3);
    bar(q, TC, [[c, sill], [c, w.ys + 0.3]], 0.24, -0.45, -0.08);
    q.poly(P('#0c0c0d'), Array.from({ length: 12 }, (_, i): P3 => { const a = (i / 12) * Math.PI * 2; return [c + Math.cos(a) * 0.26, w.ys + 0.72 + Math.sin(a) * 0.26, -0.43]; }), 1);
    q.box(TC, c - 1.7, c + 1.7, sill - 0.2, sill, -0.45, 0.2, F | LF | RT | TP | UN, 1);
    q.poly(TC, [[c - 0.2, crown(w) - 0.05, 0.18], [c + 0.2, crown(w) - 0.05, 0.18], [c + 0.3, crown(w) + 0.6, 0.2], [c - 0.3, crown(w) + 0.6, 0.2]], 1.05);
    q.run(TC, [[0, y2 - 0.45], [0.14, y2 - 0.36], [0.2, y2 - 0.2], [0.42, y2 - 0.08], [0.5, y2], [0.5, y2 + 0.16], [0, y2 + 0.3]], -0.4, S + 0.4, LF | RT, [0.7, 0.9, 0.7, 0.8, 1, 1.06, 1.05]);
    // the clock, and two slits over it, between columns that stand clear of the corners
    const f = q.turned(c - h3, -(h - h3), 0), w3 = 2 * h3, yc = y2 + 1.75, R = 1.12;
    f.front(TR, 0, w3, y2, y3, 0, [0.9, 0.9, 1, 1]);
    f.box(TC, h3 - 1.35, h3 + 1.35, y2 + 0.3, y2 + 3.2, 0, 0.1, F | LF | RT | TP, 1);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2, b = ((i + 1) / 24) * Math.PI * 2, at = (g: number, r: number, z: number): P3 => [h3 + Math.cos(g) * r, yc + Math.sin(g) * r, z];
      f.poly(GILT, [at(a, R - 0.02, 0.2), at(a, R + 0.07, 0.2), at(b, R + 0.07, 0.2), at(b, R - 0.02, 0.2)], 1);
      f.poly(TC, [at(a, R + 0.07, 0.2), at(a, R + 0.2, 0.1), at(b, R + 0.2, 0.1), at(b, R + 0.07, 0.2)], 1.02);
    }
    if (side !== 2) dials.push({ pos: f.world(h3, yc, 0.17).clone(), dir: f.world(h3, yc, 1.17).clone().sub(f.world(h3, yc, 0.17)), r: R });
    for (const o of [-1, 1]) {
      const a: Arch = { x: h3 + o * 0.62, ys: y3 - 1.7, w: 0.62, k: 0.5 };
      f.poly(P('#0c0c0d'), [...outline(a, y2 + 3.55, 0)].reverse().map(([x, y]) => [x, y, 0.02] as P3), 1);
      moulded(f, TC, a, y2 + 3.55, [[0.16, 0], [0.16, 0.12], [0, 0.12], [0, 0.0]], [0.9, 1.04, 1, 0.6]);
      f.box(TC, a.x - 0.5, a.x + 0.5, y2 + 3.42, y2 + 3.55, 0, 0.18, F | LF | RT | TP | UN, 1);
      for (let y = y2 + 3.7; y < a.ys; y += 0.34) f.poly(P('#5b5a55'), [[a.x - 0.31, y, 0.1], [a.x + 0.31, y, 0.1], [a.x + 0.31, y + 0.24, 0.02], [a.x - 0.31, y + 0.24, 0.02]], 0.9);
    }
    // the cornice breaks forward over each column
    f.run(TC, [[0, y3 - 0.6], [0.06, y3 - 0.55], [0.06, y3 - 0.3], [0.3, y3 - 0.15], [0.36, y3 - 0.05], [0.36, y3 + 0.1], [0, y3 + 0.24]], -0.3, w3 + 0.3, LF | RT, [0.8, 0.95, 0.85, 0.75, 1, 1.06, 1.05]);
    const cx = c - h + 0.42, cz = -0.42;
    column(q, TC, cx, cz, y2 + 1.3, y3 - 0.62 - (y2 + 1.3), 0.3, 'ionic');
    q.box(TC, cx - 0.42, cx + 0.42, y2 + 0.2, y2 + 1.3, cz - 0.42, cz + 0.42, F | LF | RT | BK | TP, 0.97);
    q.box(TC, cx - 0.4, cx + 0.4, y3 - 0.62, y3 - 0.05, cz - 0.4, cz + 0.4, F | LF | RT | BK | UN, 0.95);
    q.box(TC, cx - 0.56, cx + 0.56, y3 - 0.05, y3 + 0.14, cz - 0.56, cz + 0.56, F | LF | RT | BK | UN | TP, 1.04);
    q.turn(TC, cx, cz, [[0.26, y3 + 0.14], [0.26, y3 + 0.4], [0.12, y3 + 0.52], [0.32, y3 + 0.8], [0.36, y3 + 1.05], [0.22, y3 + 1.2], [0.26, y3 + 1.28], [0.05, y3 + 1.6], [0.001, y3 + 1.72]], 10, [0.95, 1, 0.75, 0.9, 1, 0.85, 1, 1.05, 1.05]);
  });
  // an eight-sided stage, with a scrolled buttress to each corner
  const oc = Math.PI / 8, y4 = y3 + 3.6, r8 = 1.62 / Math.cos(oc);
  p.turn(TR, m, zc, [[r8, y3], [r8, y4]], 8, [0.9, 1], oc, Math.PI * 2 + oc);
  p.turn(TC, m, zc, [[r8, y4 - 0.35], [r8 + 0.12, y4 - 0.24], [r8 + 0.3, y4 - 0.1], [r8 + 0.34, y4 + 0.08], [r8 - 0.1, y4 + 0.22]], 8, [0.65, 0.8, 0.95, 1.05, 1.05], oc, Math.PI * 2 + oc);
  for (let i = 0; i < 8; i++) {
    const q = p.turned(m, zc, (i * Math.PI) / 4);
    if (i % 2 === 0) {
      const a: Arch = { x: 0, ys: y4 - 1.5, w: 0.66, k: 0.5 };
      q.poly(P('#0c0c0d'), [...outline(a, y3 + 0.8, 0)].reverse().map(([x, y]) => [x, y, 1.64] as P3), 1);
      moulded(q, TC, a, y3 + 0.8, [[0.14, 1.6], [0.14, 1.74], [0, 1.74], [0, 1.63]], [0.9, 1.04, 1, 0.6]);
    } else {
      // the scroll: thick at the foot, curling in at the top
      const pr: P2[] = [[2.6, y3 + 0.2], [2.62, y3 + 0.7], [2.3, y3 + 1.0], [2.02, y3 + 1.5], [1.9, y3 + 2.2], [1.86, y3 + 2.8], [1.6, y3 + 3.0]];
      for (let j = 0; j < pr.length - 1; j++) {
        const [a0, b0] = pr[j], [a1, b1] = pr[j + 1], v = 0.17;
        q.poly(TC, [[-v, b0, a0], [v, b0, a0], [v, b1, a1], [-v, b1, a1]], 1);
        q.poly(TC, [[v, b0, a0], [v, b0, 1.5], [v, b1, 1.5], [v, b1, a1]], 0.88);
        q.poly(TC, [[-v, b0, 1.5], [-v, b0, a0], [-v, b1, a1], [-v, b1, 1.5]], 0.88);
      }
    }
    // little gabled lights on the way up the spire
    if (i % 2 === 0) for (const [fr, s] of [[0.1, 1], [0.42, 0.62]] as const) {
      const y = y4 + 0.3 + fr * 9.6, R = 1.42 * (1 - fr) * 0.96;
      q.box(TC, -0.3 * s, 0.3 * s, y, y + 0.85 * s, R - 0.5, R + 0.14, F | LF | RT, 1);
      q.front(DARK, -0.17 * s, 0.17 * s, y + 0.12 * s, y + 0.78 * s, R + 0.15);
      q.poly(TC, [[-0.4 * s, y + 0.85 * s, R + 0.2], [0.4 * s, y + 0.85 * s, R + 0.2], [0, y + 1.45 * s, R + 0.2]], 1.04);
      q.poly(TC, [[0.4 * s, y + 0.85 * s, R + 0.2], [0.4 * s, y + 0.85 * s, R - 0.6], [0, y + 1.45 * s, R - 0.6], [0, y + 1.45 * s, R + 0.2]], 0.95);
      q.poly(TC, [[-0.4 * s, y + 0.85 * s, R - 0.6], [-0.4 * s, y + 0.85 * s, R + 0.2], [0, y + 1.45 * s, R + 0.2], [0, y + 1.45 * s, R - 0.6]], 0.95);
    }
  }
  const yS = y4 + 0.2, H = 10.2, q8 = 1.5 / Math.cos(oc);
  p.turn(TC, m, zc, [[q8, yS], [q8 * 0.96, yS + 0.3], [0.13, yS + H], [0.001, yS + H + 0.05]], 8, [0.85, 1, 1.04, 1], oc, Math.PI * 2 + oc);
  for (const f of [0.34, 0.66]) p.turn(TC, m, zc, [[q8 * (1 - f) + 0.02, yS + H * f - 0.07], [q8 * (1 - f) + 0.12, yS + H * f], [q8 * (1 - f) - 0.02, yS + H * f + 0.1]], 8, [0.75, 1.05, 1.05], oc, Math.PI * 2 + oc);
  vane(p, m, zc, yS + H);
  return dials;
}
/** A gilt ball, a rod and a cockerel. */
export function vane(p: Pen, x: number, z: number, y: number, k = 1) {
  blob(p, GILT, x, y + 0.24 * k, z, 0.22 * k, 0.22 * k, 0.22 * k, 10, 7);
  p.turn(GILT, x, z, [[0.03 * k, y + 0.4 * k], [0.022 * k, y + 1.6 * k]], 5);
  for (const [c, s] of [[1, 0], [0, 1]]) p.box(GILT, x - 0.34 * k * c - 0.012, x + 0.34 * k * c + 0.012, y + 0.86 * k, y + 0.9 * k, z - 0.34 * k * s - 0.012, z + 0.34 * k * s + 0.012, F | LF | RT | BK | TP | UN);
  const c: P2[] = [[0.3, 0.02], [0.36, 0.12], [0.3, 0.2], [0.27, 0.3], [0.2, 0.26], [0.16, 0.14], [0.02, 0.1], [-0.12, 0.2], [-0.3, 0.36], [-0.34, 0.2], [-0.26, 0.04], [-0.1, -0.08], [0.12, -0.1], [0.24, -0.04]];
  const at = c.map(([a, b]): P3 => [x + a * k, y + (1.55 + b) * k, z]);
  // drawn as a fan from its middle, both sides
  for (let i = 0; i < at.length; i++) { const a = at[i], b = at[(i + 1) % at.length], m: P3 = [x + 0.02 * k, y + 1.58 * k, z]; p.poly(GILT, [m, a, b], 1); p.poly(GILT, [m, b, a], 1); }
}

// =====================================================================
// The Canongate Tolbooth
// =====================================================================
const RUB: Stuff = { m: 'rubble', t: tint('rubble', '#80736a') }, QU: Stuff = { m: 'dressed', t: tint('dressed', '#8d8072') }, QD: Stuff = { m: 'dressed', t: tint('dressed', '#5d554c') };
const FR = tint('dressed', '#cfcabb');

/** A sash in a plain stone surround. */
function light(p: Pen, x: number, y: number, w: number, h: number, z: number, seed: number, cols = 3, rows = 4) {
  p.box(QU, x - w / 2 - 0.17, x + w / 2 + 0.17, y - 0.2, y + h + 0.24, z - 0.3, z + 0.045, F | LF | RT | TP | UN, 0.98);
  p.front(DARK, x - w / 2, x + w / 2, y, y + h, z + 0.05, 1);
  p.sash(x - w / 2, x + w / 2, y, y + h, z + 0.055, FR, sash(cols, rows, 0), seed, seed % 3 ? 0.9 : 0);
}
/** Rough wall with dressed stones up a corner. */
const quoins = (p: Pen, x: number, o: number, y0: number, y1: number, z: number) => { let i = 0; for (let y = y0; y < y1 - 0.1; y += 0.36, i++) { const w = i % 2 ? 0.52 : 0.32; p.box(QU, o > 0 ? x : x - w, o > 0 ? x + w : x, y, Math.min(y1, y + 0.35), z - 0.05, z + 0.025, F | (o > 0 ? RT : LF), 0.9 + ((i * 7) % 5) * 0.035); } };

/**
 * The tower at the uphill end, with a way through its foot and a turret on each corner; then the
 * council's own block, a stair up the front of it and four carved dormers along the top.
 */
export function tolbooth(city: City, s0: number, s1: number, u: number) {
  const { p, W } = plot(city, -1, s0, s1, u), TW = 6, D = 10, y0 = baseH(s0 + 3) + KERB, yb = baseH(s1) - 2;
  const gy = (x: number) => baseH(s0 + ((s1 - s0) * x) / W) + KERB;
  // ------------------------------------------------ the tower
  const Y = y0 + 16.4, xc = TW / 2, ga = gy(xc);
  // the pend, vaulted, and dark at the far end
  const aw = 3.0, ys = ga + 2.1;
  arched(p, RUB, 0, TW, ga - 0.2, y0 + 5.2, xc, aw + 0.5, ys, 0, [0.72, 0.98]);
  p.front(RUB, 0, TW, yb, ga - 0.2, 0, 0.7);
  ring(p, QU, xc, ys, aw / 2, aw / 2 + 0.26, ga - 0.1, 0.05, 0.4, 1);
  ring(p, RUB, xc, ys, aw / 2, aw / 2 + 0.05, ga - 0.1, -0.3, 6, 0.62);
  p.front(DARK, xc - aw / 2 - 0.1, xc + aw / 2 + 0.1, ga - 0.3, ys + aw / 2 + 0.1, -5.9, 0.5);
  p.top({ m: 'dressed', t: tint('dressed', '#4a4744') }, xc - aw / 2, xc + aw / 2, ga + 0.02, -5.9, 0.02, [0.9, 0.9, 0.2, 0.2]);
  p.front(RUB, 0, TW, y0 + 5.2, Y, 0, [0.98, 0.98, 1, 1]);
  const [, tr, tb, tl] = around(p, TW, D * 0.62);
  for (const [q, L] of [[tr, D * 0.62], [tb, TW], [tl, D * 0.62]] as const) { q.front(RUB, 0, L, yb, Y, 0, [0.7, 0.7, 1, 1]); quoins(q, 0, 1, y0 + 6, Y, 0); quoins(q, L, -1, y0 + 6, Y, 0); }
  quoins(p, 0, 1, y0 - 0.4, Y, 0);
  quoins(p, TW, -1, y0 - 0.4, Y, 0);
  for (const y of [y0 + 5.35, y0 + 10.7]) string(p, QU, 0, TW, y, 0, 0.13);
  light(p, xc, y0 + 6.3, 1.15, 1.9, 0, 11);
  light(p, xc, y0 + 11.6, 0.95, 1.6, 0, 13, 2, 4);
  for (const x of [1.05, TW - 1.05]) { p.box(QU, x - 0.26, x + 0.26, y0 + 12.1, y0 + 13.5, 0, 0.04, F | LF | RT | TP | UN); p.front(DARK, x - 0.09, x + 0.09, y0 + 12.3, y0 + 13.3, 0.045); }
  // parapet on corbels between the turrets
  const corbelled = (q: Pen, a: number, b: number, y: number, z = 0) => { city.small(() => { const n = Math.max(1, Math.round((b - a) / 0.5)), g = (b - a) / n; for (let i = 0; i < n; i++) q.box(QU, a + g * (i + 0.25), a + g * (i + 0.75), y, y + 0.32, z, z + 0.26, F | LF | RT | UN, 0.95); }); q.front(QD, a, b, y, y + 0.32, z + 0.01, 0.8); };
  corbelled(p, 1.2, TW - 1.2, Y - 0.3);
  p.box(RUB, 1.0, TW - 1.0, Y, Y + 0.95, -0.2, 0.28, F | LF | RT | BK | UN, 1);
  p.box(QU, 0.95, TW - 0.95, Y + 0.95, Y + 1.1, -0.28, 0.36, F | LF | RT | BK | UN | TP, 1.04);
  for (const x of [0.72, TW - 0.72]) {
    const z = -0.5, r = 1.02;
    p.turn(QU, x, z, [[0.1, Y - 3.7], [0.45, Y - 3.2], [0.5, Y - 3.05], [0.72, Y - 2.8], [0.76, Y - 2.6], [0.94, Y - 2.4], [r + 0.04, Y - 2.2], [r + 0.04, Y - 2.05], [r, Y - 2.0]], 16, [0.55, 0.7, 0.85, 0.72, 0.9, 0.78, 0.95, 1.02, 0.95]);
    p.turn(RUB, x, z, [[r, Y - 2.0], [r, Y + 1.7]], 16, [0.95, 1.02]);
    p.turn(QU, x, z, [[r, Y + 1.5], [r + 0.13, Y + 1.62], [r + 0.13, Y + 1.8], [r, Y + 1.84]], 16, [0.7, 1, 1.05, 1]);
    p.turn(SLATE, x, z, [[r + 0.16, Y + 1.78], [r * 0.78, Y + 2.5], [0.07, Y + 4.6]], 16, [0.95, 1, 1.05]);
    blob(p, GILT, x, Y + 4.72, z, 0.12, 0.14, 0.12, 8, 6);
    p.turn(IRON, x, z, [[0.02, Y + 4.8], [0.012, Y + 5.5]], 5);
    const q = p.turned(x, z, x < xc ? 0.4 : -0.4);
    q.box(QU, -0.24, 0.24, Y - 0.9, Y + 0.6, r - 0.1, r + 0.05, F | LF | RT | TP | UN);
    q.front(DARK, -0.12, 0.12, Y - 0.75, Y + 0.45, r + 0.055);
  }
  // the spire: four-sided, steep, kicked out at the foot, a louvre in the front of it
  const zc = -D * 0.31, kick = Y + 1.7, tip = Y + 11.2, a = TW / 2 - 0.35, b = D * 0.31 - 0.2;
  const sq = (r: number, y: number): P3[] => [[xc - a * r, y, zc + b * r], [xc + a * r, y, zc + b * r], [xc + a * r, y, zc - b * r], [xc - a * r, y, zc - b * r]];
  const R = [sq(1, Y + 0.2), sq(0.78, kick), sq(0.36, Y + 6.1), sq(0.025, tip)];
  for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) p.poly(SLATE, [R[j][i], R[j][(i + 1) % 4], R[j + 1][(i + 1) % 4], R[j + 1][i]], i % 2 ? 0.92 : 1);
  city.small(() => { for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) { const A = R[j][i], B = R[j + 1][i], e = 0.06; p.poly(LEAD, [[A[0] - e, A[1], A[2] + e * (i < 2 ? 1.5 : -1.5)], [A[0] + e, A[1], A[2] + e * (i < 2 ? 1.5 : -1.5)], [B[0] + e, B[1], B[2] + e * (i < 2 ? 1.5 : -1.5)], [B[0] - e, B[1], B[2] + e * (i < 2 ? 1.5 : -1.5)]], 1); } });
  const zl = zc + b * 0.62;
  p.box(P('#4b3f35'), xc - 0.55, xc + 0.55, Y + 2.7, Y + 4.2, zl - 1, zl + 0.35, F | LF | RT, 0.9);
  for (let i = 0; i < 5; i++) p.poly(P('#6a5a4a'), [[xc - 0.46, Y + 2.8 + i * 0.27, zl + 0.46], [xc + 0.46, Y + 2.8 + i * 0.27, zl + 0.46], [xc + 0.46, Y + 3.04 + i * 0.27, zl + 0.36], [xc - 0.46, Y + 3.04 + i * 0.27, zl + 0.36]], 1);
  p.poly(SLATE, [[xc - 0.75, Y + 4.1, zl + 0.6], [xc, Y + 5.0, zl + 0.6], [xc, Y + 5.0, zl - 0.9], [xc - 0.75, Y + 4.1, zl - 0.9]], 1);
  p.poly(SLATE, [[xc, Y + 5.0, zl + 0.6], [xc + 0.75, Y + 4.1, zl + 0.6], [xc + 0.75, Y + 4.1, zl - 0.9], [xc, Y + 5.0, zl - 0.9]], 1);
  p.poly(P('#4b3f35'), [[xc - 0.68, Y + 4.12, zl + 0.5], [xc + 0.68, Y + 4.12, zl + 0.5], [xc, Y + 4.95, zl + 0.5]], 1);
  vane(p, xc, zc, tip - 0.1, 0.8);
  // ------------------------------------------------ the block
  const zb = -1.35, x0 = TW, x1 = W, L = x1 - x0, g = p.turned(x0, zb, 0), yf = y0 + 3.5, yw = y0 + 7.2, B = D + zb;
  g.front(RUB, 0, L, yb, yw, 0, [0.7, 0.7, 1, 1]);
  quoins(g, L, -1, gy(W) - 0.3, yw, 0);
  string(g, QU, 0, L, yf, 0, 0.1, RT);
  const bay = L / 4.15, xs = [0.62, 1.62, 2.62, 3.62].map((i) => i * bay);
  xs.forEach((x, i) => {
    if (i > 0 && i < 3) light(g, x, y0 + 0.75, 1.15, 1.85, 0, 21 + i);
    if (i < 3) light(g, x, yf + 0.75, 1.15, 2.0, 0, 27 + i);
    // the dormers: stone, a carved pediment and a finial to each
    const w = 0.86, yd = yw + 0.42;
    g.box(QU, x - w, x + w, yw + 0.3, yd + 1.95, -1.9, 0.14, F | LF | RT, 0.98);
    g.front(DARK, x - 0.52, x + 0.52, yd + 0.22, yd + 1.75, 0.145);
    g.sash(x - 0.52, x + 0.52, yd + 0.22, yd + 1.75, 0.15, FR, sash(3, 4, 0), 41 + i, i % 2 ? 0.9 : 0);
    g.run(QU, [[0.14, yd + 1.85], [0.28, yd + 1.95], [0.28, yd + 2.06], [0.1, yd + 2.12]], x - w - 0.12, x + w + 0.12, LF | RT, [0.6, 0.95, 1.05, 1]);
    const yp = yd + 2.05, ph = 1.35;
    g.poly(QU, [[x - w - 0.05, yp, 0.12], [x + w + 0.05, yp, 0.12], [x, yp + ph, 0.12]], 0.86);
    for (const o of [-1, 1]) { const A: P2 = [x + o * (w + 0.12), yp + 0.02], C: P2 = [x, yp + ph + 0.12]; bar(g, QU, o > 0 ? [C, A] : [A, C], 0.2, -0.1, 0.26, 1.04); }
    g.turn(QU, x, 0.13, [[0.001, yp + 0.2], [0.27, yp + 0.24], [0.3, yp + 0.5], [0.18, yp + 0.72], [0.001, yp + 0.78]], 8, 1.02); // a thistle, or the arms of the Regality; it's been out in the rain since 1879
    g.turn(QU, x, 0.05, [[0.07, yp + ph + 0.1], [0.13, yp + ph + 0.3], [0.06, yp + ph + 0.4], [0.17, yp + ph + 0.62], [0.001, yp + ph + 0.95]], 6, 1);
    // its own wee roof running back
    g.poly(SLATE, [[x - w - 0.1, yp, 0.05], [x, yp + ph, 0.05], [x, yp + ph, -2.6], [x - w - 0.1, yp, -1.9]], 0.95);
    g.poly(SLATE, [[x, yp + ph, 0.05], [x + w + 0.1, yp, 0.05], [x + w + 0.1, yp, -1.9], [x, yp + ph, -2.6]], 0.95);
  });
  // the oriel, on its bracket, over the door
  {
    const x = xs[3], w = 0.95, ya = yf + 0.35, yz = yf + 3.0;
    g.turn(QU, x, 0, [[0.1, ya - 1.0], [0.45, ya - 0.7], [0.5, ya - 0.5], [0.85, ya - 0.2], [0.95, ya]], 8, [0.55, 0.75, 0.8, 0.8, 0.95], 0, Math.PI);
    g.box(QU, x - w, x + w, ya, yz, 0, 0.75, F | LF | RT | UN, 0.98);
    g.sash(x - w + 0.2, x + w - 0.2, ya + 0.45, yz - 0.25, 0.755, FR, sash(4, 5, 0), 35, 0.9);
    g.run(QU, [[0.75, yz - 0.1], [0.92, yz], [0.92, yz + 0.14], [0.6, yz + 0.24]], x - w - 0.16, x + w + 0.16, LF | RT, [0.7, 1, 1.05, 1]);
    g.poly(LEAD, [[x - w - 0.1, yz + 0.2, 0.85], [x + w + 0.1, yz + 0.2, 0.85], [x + w * 0.7, yz + 0.75, 0], [x - w * 0.7, yz + 0.75, 0]], 1);
    const gd = gy(x0 + x), dr: Arch = { x, ys: gd + 1.75, w: 1.05, k: 0.5 };
    moulded(g, QU, dr, gd, [[0.3, 0], [0.3, 0.08], [0.06, 0.08], [0, 0.02]], [0.95, 1.05, 1, 0.8]);
    g.poly(P('#4a2f1b'), [...outline(dr, gd, 0.02)].reverse().map(([a, b]) => [a, b, 0.03] as P3), 0.95);
    city.small(() => { for (let i = 1; i < 6; i++) g.front(P('#2a1a0f'), x - 0.52 + i * 0.175, x - 0.505 + i * 0.175, gd, dr.ys + 0.35, 0.035); });
  }
  // the town's arms between the first pair of windows, in a frame
  {
    const x = (xs[1] + xs[2]) / 2 - 0.02, y = yf + 1.0;
    g.box(QU, x - 0.62, x + 0.62, y, y + 1.55, 0, 0.14, F | LF | RT | TP | UN, 1);
    g.front(QD, x - 0.46, x + 0.46, y + 0.16, y + 1.4, 0.145, 0.9);
    g.turn(QU, x, 0.12, [[0.001, y + 0.3], [0.3, y + 0.5], [0.34, y + 1.0], [0.001, y + 1.14]], 7, 1);
    g.run(QU, [[0.14, y + 1.5], [0.26, y + 1.6], [0.26, y + 1.7], [0.05, y + 1.8]], x - 0.72, x + 0.72, LF | RT, [0.7, 1, 1.05, 1]);
  }
  // corbel table and cornice along the wallhead
  corbelled(g, 0, L, yw);
  g.box(QU, 0, L, yw + 0.32, yw + 0.52, -0.4, 0.32, F | RT | TP | UN, 1.04);
  // roof, and the gable over the lane
  const rz = -B / 2, rr = yw + 5.4, e = yw + 0.5;
  g.poly(SLATE, [[0, e, -0.3], [L, e, -0.3], [L, rr, rz], [0, rr, rz]], 1);
  g.poly(SLATE, [[L, e, -B], [0, e, -B], [0, rr, rz], [L, rr, rz]], 0.85);
  g.box(LEAD, 0, L, rr - 0.05, rr + 0.1, rz - 0.12, rz + 0.12, F | BK | TP, 1);
  const q = g.turned(L, 0, Math.PI / 2);
  q.front(RUB, 0, B, yb, e, 0, [0.7, 0.7, 1, 1]);
  q.poly(RUB, [[0, e - 0.02, 0], [B, e - 0.02, 0], [B / 2, rr + 0.35, 0]], 1);
  quoins(q, 0, 1, y0 - 1, yw, 0);
  for (const o of [-1, 1]) { const A: P2 = [B / 2 + o * (B / 2 + 0.05), e], C: P2 = [B / 2, rr + 0.42]; bar(q, QU, o > 0 ? [C, A] : [A, C], 0.24, -0.45, 0.06, 1.03); }
  q.box(RUB, B / 2 - 1.1, B / 2 + 1.1, rr - 0.9, rr + 2.1, -0.8, 0.02, F | LF | RT | BK, 1);
  q.box(QU, B / 2 - 1.22, B / 2 + 1.22, rr + 2.1, rr + 2.3, -0.92, 0.14, F | LF | RT | BK | TP | UN, 1.04);
  for (const x of [-0.7, 0, 0.7]) q.turn(P('#a9673f'), B / 2 + x, -0.39, [[0.15, rr + 2.3], [0.13, rr + 2.85], [0.17, rr + 2.88], [0.17, rr + 2.95], [0.1, rr + 2.95]], 9);
  light(q, B * 0.3, yf + 0.8, 0.9, 1.6, 0, 51, 2, 4);
  g.turned(L, 0, Math.PI / 2).turned(B, 0, Math.PI / 2).front(RUB, 0, L, yb, e, 0, [0.7, 0.7, 1, 1]);
  // ------------------------------------------------ the stair, up to the council chamber
  const n = 15, up = yf + 0.2, run = 0.29, len = 1.5 + n * run, base = gy(TW + len) - 0.02, rise = (up - base) / n;
  p.box(RUB, x0, x0 + 1.5, yb, up, zb, -0.03, F | TP, 0.92);
  for (let i = 0; i < n; i++) {
    const a = x0 + 1.5 + i * run, y = up - (i + 1) * rise;
    p.box(QU, a - 0.02, a + run, y - 0.1, y, zb, -0.0, F | RT | TP, 1);
    p.front(RUB, a, a + run, yb, y - 0.1, -0.03, 0.88);
  }
  city.small(() => {
    // railings, worn shiny
    const rail = (xa: number, ya: number, xb: number, yb: number) => p.poly(IRON, [[xa, ya, -0.1], [xb, yb, -0.1], [xb, yb + 0.05, -0.1], [xa, ya + 0.05, -0.1]], 1.2);
    rail(x0, up + 0.95, x0 + 1.5, up + 0.95);
    rail(x0 + 1.5, up + 0.95, x0 + len, base + 0.95);
    for (let i = 0; i <= n; i++) { const a = x0 + 1.5 + i * run, y = up - i * rise; p.box(IRON, a - 0.012, a + 0.012, y - 0.05, y + 0.96, -0.11, -0.085, F | LF | RT, 1); }
    for (let x = x0 + 0.1; x < x0 + 1.5; x += 0.28) p.box(IRON, x - 0.012, x + 0.012, up, up + 0.96, -0.11, -0.085, F | LF | RT, 1);
  });
  tr.box(P('#4a2f1b'), 0.3, 1.2, up, up + 2.05, 0, 0.04, F, 0.9);
  p.turn(PIPE, x0 + 0.14, zb + 0.09, [[0.055, base], [0.055, yw + 0.3]], 7);
  return { front: u };
}
