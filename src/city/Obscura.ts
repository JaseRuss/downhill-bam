import { BK, City, F, LF, P2, P3, Pen, RT, TP, UN } from './Mesher';
import { HI, Skin } from './Front';
import { LEAD, mul, P } from './Styles';
import { crenels } from './Gothic';
import type { Special } from './Town';

/**
 * What Maria Theresa Short put on top of an old tenement in 1853 to throw a picture of the town on to
 * a table: battlements with a turret to each corner, and up in the middle an eight-sided lantern of
 * white boards and black timbers under a black dome, with the lens on top.
 */
const WHITE = P('#e9e7e0'), BLACK = P('#17181a'), BRICK = P('#5b3f33'), DOME = P('#232527'), BRASS = P('#b08a3e');

export function obscura(city: City, pens: Pen[], k: Skin, W: number[], fronts: boolean[], poly: P2[], ye: number) {
  const w = new Pen(city).face(0, 0, 1, 0), n = poly.length, wall = k.wall, trim = k.trim, Y = ye + 0.42;
  w.du = pens[0].du;
  const at = (x: number, z: number): P2 => [x, z];
  // battlements, standing out on corbels
  for (let i = 0; i < n; i++) {
    const p = pens[i], l = W[i];
    if (l < 0.05) continue;
    const out = fronts[i] ? 0.26 : 0;
    p.box(wall, 0, l, ye - 0.05, Y + 0.35, -0.2, out, F | BK | TP | UN, 1);
    if (fronts[i]) {
      city.small(() => { const m = Math.max(1, Math.round(l / 0.55)), g = l / m; for (let j = 0; j < m; j++) p.box(trim, (j + 0.28) * g, (j + 0.72) * g, ye - 0.42, ye - 0.05, 0, 0.24, F | LF | RT | UN, 0.92); });
      p.front({ m: trim.m, t: mul(trim.t, 0.62) }, 0, l, ye - 0.42, ye - 0.05, 0.012, 0.8);
    }
    crenels(p, wall, trim, 0.1, l - 0.1, Y + 0.3, 0.95, out, 0.4, 1.35);
  }
  w.poly(LEAD, poly.map(([x, z]) => [x, ye + 0.12, z] as P3), 0.6);
  // a turret at each proper corner
  let cx = poly.reduce((a, q) => a + q[0], 0) / n; let cz = poly.reduce((a, q) => a + q[1], 0) / n;
  const done: P2[] = [];
  poly.forEach(([x, z], i) => {
    if (!fronts[i] && !fronts[(i + n - 1) % n]) return;
    if (done.some((q) => Math.hypot(q[0] - x, q[1] - z) < 2.4)) return;
    done.push(at(x, z));
    const d = Math.hypot(cx - x, cz - z), X = x + ((cx - x) / d) * 0.42, Z = z + ((cz - z) / d) * 0.42, r = 0.94, seg = HI ? 18 : 10;
    w.turn(trim, X, Z, [[0.08, ye - 2.5], [0.4, ye - 2.1], [0.46, ye - 1.95], [0.66, ye - 1.7], [0.7, ye - 1.52], [r - 0.04, ye - 1.3], [r + 0.05, ye - 1.12], [r + 0.05, ye - 0.98], [r, ye - 0.94]], seg, [0.55, 0.7, 0.85, 0.72, 0.9, 0.78, 0.95, 1.02, 0.95]);
    w.turn(wall, X, Z, [[r, ye - 0.95], [r, Y + 1.5]], seg, [0.95, 1.02]);
    w.turn(trim, X, Z, [[r, Y + 1.3], [r + 0.12, Y + 1.42], [r + 0.12, Y + 1.58], [r, Y + 1.62], [r - 0.3, Y + 1.62], [r - 0.32, Y + 1.0]], seg, [0.7, 1, 1.05, 1.05, 0.9, 0.5]);
    w.poly(LEAD, Array.from({ length: 10 }, (_, j): P3 => { const a = (-j / 10) * Math.PI * 2; return [X + Math.cos(a) * (r - 0.3), Y + 1.1, Z + Math.sin(a) * (r - 0.3)]; }), 0.5);
    for (let j = 0; j < 6; j++) { const q = w.turned(X, Z, (j / 6) * Math.PI * 2); q.box(wall, -0.3, 0.3, Y + 1.6, Y + 2.12, r - 0.34, r + 0.02, F | LF | RT | BK, 1); q.box(trim, -0.34, 0.34, Y + 2.12, Y + 2.22, r - 0.4, r + 0.08, F | LF | RT | BK | TP | UN, 1.04); }
    for (let j = 0; j < 3; j++) { const q = w.turned(X, Z, Math.atan2(cx - x, cz - z) * -1 + Math.PI + (j - 1) * 1.1); q.front(P('#0c0c0d'), -0.06, 0.06, Y - 0.1, Y + 0.9, r + 0.02); }
  });
  // ---- the lantern, up above the battlements and near enough the front to be seen from the street
  const lift = 2.7, C = poly[0], D = poly[1], fx = (C[0] + D[0]) / 2 - cx, fz = (C[1] + D[1]) / 2 - cz, fl = Math.hypot(fx, fz) || 1, ox = cx, oz = cz;
  let room = 9;
  for (let i = 0; i < n; i++) if (W[i] > 0.05) room = Math.min(room, -pens[i].local(ox, oz)[1]);
  const a = Math.max(1.7, Math.min(2.55, room * 0.66)), T = Math.tan(Math.PI / 8), y1 = ye + 5.6 + lift, y2 = y1 + 1.6;
  cx += (fx / fl) * Math.max(0, fl - a - 0.95);
  cz += (fz / fl) * Math.max(0, fl - a - 0.95);
  const face = pens[0], turn0 = Math.atan2(face.ax * w.az - face.az * w.ax, face.ax * w.ax + face.az * w.az);
  for (let i = 0; i < 8; i++) {
    const q = w.turned(cx, cz, turn0 + (i * Math.PI) / 4), h = a * T;
    // boards between posts, cross rails, and a wee window to every other side
    q.front(WHITE, -h, h, ye, y1, a, [0.72, 0.72, 0.98, 0.98]);
    for (const x of [-h, 0, h]) q.box(BLACK, x - 0.07, x + 0.07, ye, y1, a - 0.02, a + 0.06, F | LF | RT, 1);
    for (const y of [ye + 1.7, ye + 3.1, ye + 4.5, ye + 5.9, ye + 7.2]) q.box(BLACK, -h, h, y, y + 0.11, a - 0.02, a + 0.05, F | TP | UN, 1);
    if (i % 2 === 0) for (const o of [-1, 1]) {
      const x = (o * h) / 2, b = h / 2 - 0.16;
      q.box(WHITE, x - b, x + b, ye + 5.98, ye + 7.12, a, a + 0.05, F | LF | RT | TP | UN, 1.02);
      q.sash(x - b + 0.06, x + b - 0.06, ye + 6.05, ye + 7.05, a + 0.056, WHITE.t, 2 * 16 + 2, i * 7 + o + 3, 0.9);
    }
    // the gallery, jettied out on black brackets
    const A = a + 0.42, H = A * T;
    for (let j = 0; j < 4; j++) { const x = -H + ((j + 0.5) / 4) * 2 * H; q.box(BLACK, x - 0.07, x + 0.07, y1 - 0.34, y1, a, A - 0.04, F | LF | RT | UN, 1); }
    q.poly(BLACK, [[-h, y1 - 0.02, a], [-H, y1 - 0.02, A], [H, y1 - 0.02, A], [h, y1 - 0.02, a]], 0.5);
    q.box(BLACK, -H, H, y1, y1 + 0.16, A - 0.1, A + 0.05, F | UN | TP, 1);
    q.front(WHITE, -H, H, y1 + 0.16, y2 - 0.22, A, [0.9, 0.9, 1, 1]);
    q.poly(WHITE, [[H, y1 + 0.1, A - 0.14], [-H, y1 + 0.1, A - 0.14], [-H, y2 - 0.2, A - 0.14], [H, y2 - 0.2, A - 0.14]], 0.8);
    q.box(BLACK, -H, H, y2 - 0.24, y2 - 0.12, A - 0.18, A + 0.05, F | BK | TP | UN, 1);
    // the panels stand up higher at the corners
    for (const o of [-1, 1]) { const x0 = o < 0 ? -H : H - 0.62, x1 = x0 + 0.62; q.box(WHITE, x0, x1, y2 - 0.14, y2 + 0.34, A - 0.12, A, F | LF | RT | BK, 1); q.box(BLACK, x0 - 0.03, x1 + 0.03, y2 + 0.34, y2 + 0.44, A - 0.17, A + 0.05, F | LF | RT | BK | TP | UN, 1); }
    for (const x of [-H, -H + 0.6, H - 0.6, H]) q.box(BLACK, x - 0.055, x + 0.055, y1 + 0.1, y2 + (Math.abs(x) > H - 0.3 ? 0.4 : 0.36), A - 0.02, A + 0.045, F | LF | RT, 1);
    q.poly(LEAD, [[-H, y1 + 0.18, A - 0.1], [H, y1 + 0.18, A - 0.1], [0, y1 + 0.18, 0]], 0.7);
    // the drum the dome sits on
    const B = a * 0.86, b = B * T;
    q.front(BRICK, -b, b, y1, y2 + 0.62, B, [0.75, 0.75, 1, 1]);
    for (const x of [-b, -b * 0.34, b * 0.34, b]) q.box(BLACK, x - 0.05, x + 0.05, y1, y2 + 0.62, B - 0.02, B + 0.04, F | LF | RT, 1);
    q.run(BLACK, [[B, y2 + 0.5], [B + 0.12, y2 + 0.56], [B + 0.22, y2 + 0.7], [B + 0.24, y2 + 0.84], [B - 0.1, y2 + 0.94]], -b - 0.1, b + 0.1, 0, [0.6, 0.8, 1, 1.1, 1.1]);
  }
  const R = a * 0.86, yd = y2 + 0.9, seg = HI ? 24 : 14;
  const prof: P2[] = [[R + 0.02, yd], [R + 0.0, yd + 0.24]];
  for (let i = 1; i <= 7; i++) { const t = (i / 7) * 1.38; prof.push([Math.max(0.42, R * Math.cos(t) ** 0.82), yd + 0.24 + Math.sin(t) * R * 0.95]); }
  w.turn(DOME, cx, cz, prof, seg, 1);
  const yt = prof[prof.length - 1][1];
  city.small(() => { for (let i = 0; i < 8; i++) { const q = w.turned(cx, cz, turn0 + ((i + 0.5) * Math.PI) / 4); for (let j = 1; j < prof.length - 1; j++) q.poly(BLACK, [[-0.03, prof[j][1], prof[j][0] + 0.02], [0.03, prof[j][1], prof[j][0] + 0.02], [0.03, prof[j + 1][1], prof[j + 1][0] + 0.02], [-0.03, prof[j + 1][1], prof[j + 1][0] + 0.02]], 1.5); } });
  // the lens house, and the mirror that turns to look about
  w.turn(BLACK, cx, cz, [[0.55, yt - 0.06], [0.55, yt + 0.06], [0.42, yt + 0.1], [0.4, yt + 0.72], [0.5, yt + 0.78], [0.5, yt + 0.86], [0.2, yt + 1.02], [0.001, yt + 1.04]], 12, 1.2);
  w.turn(BRASS, cx, cz, [[0.16, yt + 1.0], [0.16, yt + 1.3], [0.22, yt + 1.34], [0.22, yt + 1.42], [0.001, yt + 1.44]], 10);
  const m = w.turned(cx, cz, turn0 + 0.6);
  m.poly(P('#aeb8bd'), [[-0.22, yt + 1.42, 0.16], [0.22, yt + 1.42, 0.16], [0.22, yt + 1.84, -0.16], [-0.22, yt + 1.84, -0.16]], 1.2);
  m.poly(BLACK, [[0.22, yt + 1.41, 0.14], [-0.22, yt + 1.41, 0.14], [-0.22, yt + 1.83, -0.18], [0.22, yt + 1.83, -0.18]], 1);
  // a rail round the roof, so nobody goes over backwards taking a picture
  return yt + 1.9;
}
export type Crown = (city: City, pens: Pen[], k: Skin, W: number[], fronts: boolean[], poly: P2[], ye: number) => number;
/** For `corners` in Town.ts. */
export const OBSCURA: Special = { name: 'CAMERA OBSCURER', kind: 'shops', single: true, wall: 'rubble', floors: 4, noAwning: true, crown: obscura };
