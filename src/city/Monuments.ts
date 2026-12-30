import { openwork } from '../art/Sight';
import { baseH, flat, KERB } from '../world/Road';
import { BK, City, F, LF, P2, P3, Pen, RT, Stuff, Tint, TP, UN } from './Mesher';
import { HI, sash } from './Front';
import { LEAD, mul, P, STONES, StoneName, tint } from './Styles';

/**
 * Temples. The two galleries on the Mound, Doric in front and Ionic behind, laid out in the same
 * way as the rest of the town (see Mesher.ts) so the stone matches.
 */
type Order = 'doric' | 'ionic';
interface Stone { wall: Stuff; cut: Stuff; dark: Stuff }
const stone = (n: StoneName, k = 1): Stone => ({ wall: { m: 'ashlar', t: mul(tint('ashlar', STONES[n]), k) }, cut: { m: 'dressed', t: mul(tint('dressed', STONES[n]), k) }, dark: { m: 'dressed', t: mul(tint('dressed', STONES[n]), k * 0.42) } });

/** Anything rounded: a squashed ball. */
export function blob(p: Pen, s: Stuff, x: number, y: number, z: number, rx: number, ry: number, rz: number, seg = 10, rows = 6, yaw = 0, k = 1) {
  const g = p.city.bag(s.m), c = Math.cos(yaw), q = Math.sin(yaw);
  g.need((seg + 1) * (rows + 1), seg * rows * 6);
  let first = 0;
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= seg; j++) {
    const a = (i / rows) * Math.PI, b = (j / seg) * Math.PI * 2, nx = Math.sin(a) * Math.cos(b), ny = -Math.cos(a), nz = Math.sin(a) * Math.sin(b);
    const lx = nx * rx, lz = nz * rz, l = Math.hypot(nx / rx, ny / ry, nz / rz) || 1, mx = nx / rx / l, mz = nz / rz / l;
    const id = p.vert(g, x + lx * c + lz * q, y + ny * ry, z + lz * c - lx * q, mx * c + mz * q, ny / ry / l, mz * c - mx * q, b * rx, a * ry, s.t, k * (0.72 + 0.28 * (ny * 0.5 + 0.5)));
    if (!i && !j) first = id;
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) {
    const a = first + i * (seg + 1) + j, b = a + seg + 1;
    g.idx[g.ni++] = a; g.idx[g.ni++] = b; g.idx[g.ni++] = b + 1; g.idx[g.ni++] = a; g.idx[g.ni++] = b + 1; g.idx[g.ni++] = a + 1;
  }
}

/** A fluted column on its own spot, base, capital and all. */
export function column(p: Pen, s: Stuff, x: number, z: number, y0: number, h: number, r: number, order: Order, fine = HI) {
  const cap = order === 'doric' ? r * 0.95 : r * 0.8, base = order === 'doric' ? 0 : r * 0.62;
  const n = fine ? 16 : 9, a = y0 + base, b = y0 + h - cap, top = order === 'doric' ? 0.8 : 0.86;
  const rings: P2[] = fine ? [[0, 1], [0.34, 0.985], [0.7, 0.92], [1, top]] : [[0, 1], [1, top]];
  const g = p.city.bag(s.m), dep = 0.10;
  for (let i = 0; i < rings.length - 1; i++) {
    const [t0, k0] = rings[i], [t1, k1] = rings[i + 1], ya = a + (b - a) * t0, yb = a + (b - a) * t1;
    g.need(n * 8, n * 12);
    for (let j = 0; j < n; j++) {
      // each flute is a pair of faces leaning in to a hollow
      const A = (j / n) * Math.PI * 2, step = (Math.PI * 2) / n;
      for (const [f0, f1, e0, e1] of [[0, 0.5, 0, 1], [0.5, 1, 1, 0]] as const) {
        const p0 = A + step * f0, p1 = A + step * f1, q0 = 1 - dep * e0, q1 = 1 - dep * e1;
        // arrises lean towards the hollow, the hollow looks straight out
        const lean = 0.72, m0 = p0 + (f0 === 0 ? lean : 0), m1 = p1 - (f1 === 1 ? lean : 0), s0 = e0 ? 0.68 : 1.04, s1 = e1 ? 0.68 : 1.04;
        const v = (an: number, k: number, y: number, na: number, sh: number) => p.vert(g, x - Math.cos(an) * r * k, y, z + Math.sin(an) * r * k, -Math.cos(na), 0.03, Math.sin(na), an * r, y, s.t, sh);
        const i0 = v(p0, q0 * k0, ya, m0, s0 * (i ? 1 : 0.9)), i1 = v(p1, q1 * k0, ya, m1, s1 * (i ? 1 : 0.9)), i2 = v(p1, q1 * k1, yb, m1, s1), i3 = v(p0, q0 * k1, yb, m0, s0);
        g.idx[g.ni++] = i0; g.idx[g.ni++] = i1; g.idx[g.ni++] = i2; g.idx[g.ni++] = i0; g.idx[g.ni++] = i2; g.idx[g.ni++] = i3;
      }
    }
  }
  const seg = fine ? 18 : 9;
  if (order === 'doric') {
    p.turn(s, x, z, [[r * top, b], [r * (top + 0.05), b + cap * 0.12], [r * 1.16, b + cap * 0.52], [r * 1.2, b + cap * 0.6]], seg, [0.8, 0.8, 0.7, 0.75]);
    p.box(s, x - r * 1.26, x + r * 1.26, b + cap * 0.6, y0 + h, z - r * 1.26, z + r * 1.26, F | LF | RT | UN | BK, 1);
  } else {
    p.box(s, x - r * 1.36, x + r * 1.36, y0, y0 + r * 0.2, z - r * 1.36, z + r * 1.36, F | LF | RT | TP | BK, 0.92);
    p.turn(s, x, z, [[r * 1.3, y0 + r * 0.2], [r * 1.38, y0 + r * 0.32], [r * 1.28, y0 + r * 0.42], [r * 1.12, y0 + r * 0.46], [r * 1.18, y0 + r * 0.55], [r * 1.02, y0 + base]], seg, [0.7, 0.95, 0.9, 0.7, 0.95, 0.85]);
    // the scrolls: a bolster each side, seen end on from the front
    const yc = b + cap * 0.3, q = r * 0.42;
    for (const sx of [-1, 1]) {
      const cx = x + sx * r * 0.98, m = fine ? 12 : 7;
      for (const sz of [1, -1]) {
        const pts: P3[] = [], zf = z + sz * r * 1.04;
        for (let j = 0; j < m; j++) pts.push([cx + Math.cos((j / m) * Math.PI * 2) * q * sz, yc + Math.sin((j / m) * Math.PI * 2) * q, zf]);
        p.poly(s, pts, 0.92);
        if (fine) {
          const eye: P3[] = [];
          for (let j = 0; j < 8; j++) eye.push([cx + Math.cos((j / 8) * Math.PI * 2) * q * 0.55 * sz, yc + Math.sin((j / 8) * Math.PI * 2) * q * 0.55, zf + sz * 0.02]);
          p.poly(s, eye, 0.6);
        }
      }
      for (let j = 0; j < m; j++) {
        const a0 = (j / m) * Math.PI * 2, a1 = ((j + 1) / m) * Math.PI * 2, P0: P2 = [cx + Math.cos(a0) * q, yc + Math.sin(a0) * q], P1: P2 = [cx + Math.cos(a1) * q, yc + Math.sin(a1) * q], na = (a0 + a1) / 2;
        p.quad(s, [P0[0], P0[1], z + r * 1.04], [P0[0], P0[1], z - r * 1.04], [P1[0], P1[1], z - r * 1.04], [P1[0], P1[1], z + r * 1.04], [Math.cos(na), Math.sin(na), 0], [[0, 0], [2 * r, 0], [2 * r, 0.1], [0, 0.1]], 0.8 + 0.15 * Math.sin(na));
      }
    }
    p.box(s, x - r * 0.95, x + r * 0.95, yc, b + cap * 0.72, z - r * 1.0, z + r * 1.0, F | LF | RT | UN | BK, 0.9);
    p.box(s, x - r * 1.18, x + r * 1.18, b + cap * 0.72, y0 + h, z - r * 1.12, z + r * 1.12, F | LF | RT | UN | BK, 1);
  }
}

/** The beam over the columns, `T` high in all, its face in the plane of the pen's wall. */
function beam(p: Pen, k: Stone, x0: number, x1: number, y: number, T: number, z: number, order: Order, grid: number, ends = LF | RT, xg = x0) {
  const a = y + T * 0.36, f = y + T * 0.7;
  p.front(k.cut, x0, x1, y, a, z, [0.86, 0.86, 1, 1]);
  p.run(k.cut, [[z, a - 0.02], [z + 0.06, a], [z + 0.06, a + 0.09], [z, a + 0.1]], x0, x1, ends, [0.7, 1, 1, 0.8]);
  p.front(k.wall, x0, x1, a, f, z - 0.02, [0.8, 0.8, 0.94, 0.94]);
  const over: P2[] = [[z, f - 0.02], [z + 0.10, f + T * 0.05], [z + 0.13, f + T * 0.05], [z + 0.40, f + T * 0.08], [z + 0.44, f + T * 0.09], [z + 0.44, f + T * 0.19], [z + 0.56, f + T * 0.28], [z + 0.56, f + T * 0.3], [z - 0.2, f + T * 0.32]];
  p.run(k.cut, over, x0 - (ends & LF ? 0.5 : 0), x1 + (ends & RT ? 0.5 : 0), ends, [0.6, 0.7, 0.55, 0.6, 0.95, 1, 1.05, 1.08, 1.08]);
  if (order === 'doric') {
    // three upright bars over every column and between
    const w = grid * 0.36, n = Math.floor((x1 - xg) / (grid / 2) + 0.01);
    p.city.small(() => {
      for (let i = 0; i <= n; i++) {
        const xc = xg + (i * grid) / 2;
        if (xc < x0 + 0.1 || xc > x1 - 0.1) continue;
        for (const o of [-1, 0, 1]) p.box(k.cut, xc + o * w * 0.33 - w * 0.115, xc + o * w * 0.33 + w * 0.115, a + 0.1, f - 0.04, z - 0.02, z + 0.07, F | LF | RT, 1.02);
        p.box(k.cut, xc - w * 0.52, xc + w * 0.52, f - 0.09, f - 0.02, z, z + 0.09, F | LF | RT | UN, 1);
        p.box(k.cut, xc - w * 0.5, xc + w * 0.5, a - 0.09, a - 0.02, z, z + 0.05, F | LF | RT | UN, 0.95);
      }
    });
  } else p.city.small(() => {
    // dentils
    const n = Math.floor((x1 - x0) / 0.3);
    for (let i = 0; i < n; i++) p.box(k.cut, x0 + 0.08 + i * 0.3, x0 + 0.24 + i * 0.3, f - 0.02, f + T * 0.07, z, z + 0.24, F | LF | RT | UN, 0.95);
  });
}

/** The gable over a portico: its face, the sloping mouldings, and the roof running `deep` back from it. */
function pediment(p: Pen, k: Stone, x0: number, x1: number, y: number, rise: number, z: number, deep: number, carved = false) {
  const m = (x0 + x1) / 2, h = (x1 - x0) / 2, zb = z - deep;
  p.poly(k.wall, [[x0, y, z - 0.05], [x1, y, z - 0.05], [m, y + rise, z - 0.05]], [0.62, 0.62, 0.85]);
  const l = Math.hypot(h, rise), t = 0.34, over = 0.5;
  for (const s of [-1, 1] as const) {
    // a point on the slope: d along it from the eaves, e off it, z
    const at = (d: number, e: number, zz: number): P3 => [m + s * (h - (d / l) * h) + ((s * e * rise) / l), y + (d / l) * rise + (e * h) / l, zz];
    const strip = (e0: number, z0: number, e1: number, z1: number, kk: number) => {
      const q: P3[] = [at(-0.62, e0, z0), at(l, e0, z0), at(l, e1, z1), at(-0.62, e1, z1)];
      p.poly(k.cut, s < 0 ? q : [...q].reverse(), kk);
    };
    strip(-0.12, z - 0.05, 0.02, z + 0.12, 0.6);
    strip(0.02, z + 0.12, 0.05, z + over - 0.1, 0.5);
    strip(0.05, z + over - 0.1, t * 0.6, z + over - 0.08, 0.95);
    strip(t * 0.6, z + over - 0.08, t, z + over, 1.04);
    // and over the top, back to the building behind
    const roof: P3[] = [at(-0.62, t, z + over), at(l, t, z + over), at(l, t, zb), at(-0.62, t, zb)];
    p.poly(LEAD, s < 0 ? roof : [...roof].reverse(), 0.92);
    const eave: P3[] = [at(-0.62, 0, zb), at(-0.62, 0, z + over), at(-0.62, t, z + over), at(-0.62, t, zb)];
    p.poly(k.cut, s < 0 ? eave : [...eave].reverse(), 0.9);
  }
  if (carved) p.city.small(() => {
    // scrolling leaves
    for (const s of [-1, 1]) for (let i = 0; i < 7; i++) {
      const x = m + s * (0.7 + i * h * 0.115), r = Math.max(0.12, (rise - 0.55) * (1 - Math.abs(x - m) / h) * 0.42);
      blob(p, k.cut, x, y + 0.2 + r, z - 0.04, r * 0.8, r, 0.16, 8, 5);
      blob(p, k.cut, x + s * r * 0.9, y + 0.14 + r * 0.4, z - 0.04, r * 0.5, r * 0.42, 0.12, 7, 4);
    }
    blob(p, k.cut, m, y + rise * 0.42, z - 0.02, 0.36, rise * 0.36, 0.22, 9, 6);
  });
}

function steps(p: Pen, s: Stuff, x0: number, x1: number, y0: number, y1: number, z: number, n: number, tread: number) {
  const h = (y1 - y0) / n;
  for (let i = 0; i < n; i++) {
    const zz = z + (n - i) * tread, e = (n - 1 - i) * tread;
    p.box(s, x0 - e, x1 + e, y0 + i * h, y0 + (i + 1) * h, z - 1, zz, F | LF | RT | TP, 0.96);
  }
}

function sphinx(p: Pen, s: Stuff, x: number, y: number, z: number) {
  p.box(s, x - 0.42, x + 0.42, y, y + 0.3, z - 1.05, z + 1.05, F | LF | RT | TP | BK, 0.95);
  blob(p, s, x, y + 0.62, z - 0.3, 0.34, 0.36, 0.78, 10, 6);
  blob(p, s, x, y + 0.92, z + 0.36, 0.3, 0.5, 0.32, 10, 6);
  blob(p, s, x, y + 1.42, z + 0.42, 0.27, 0.3, 0.25, 10, 6);
  blob(p, s, x, y + 1.22, z + 0.36, 0.33, 0.36, 0.18, 8, 5);
  for (const o of [-1, 1]) p.box(s, x + o * 0.2 - 0.09, x + o * 0.2 + 0.09, y + 0.3, y + 0.5, z + 0.3, z + 0.98, F | LF | RT | TP, 0.95);
}

/** Queen Victoria, enthroned over her own street. */
function victoria(p: Pen, x: number, y: number, z: number) {
  const b = P('#5b5f52'), c = P('#6b6a58');
  p.box(b, x - 0.75, x + 0.75, y, y + 0.35, z - 0.7, z + 0.75, F | LF | RT | TP | BK);
  p.box(b, x - 0.6, x + 0.6, y + 0.35, y + 2.5, z - 0.62, z - 0.3, F | LF | RT | TP | BK, 0.9);
  for (const o of [-1, 1]) p.box(b, x + o * 0.58 - 0.09, x + o * 0.58 + 0.09, y + 0.35, y + 1.3, z - 0.4, z + 0.45, F | LF | RT | TP | BK, 0.9);
  p.turn(c, x, z + 0.18, [[0.72, y + 0.35], [0.62, y + 0.7], [0.5, y + 1.2], [0.36, y + 1.36]], 12, [0.7, 0.9, 1, 1]);
  blob(p, c, x, y + 1.72, z - 0.08, 0.38, 0.55, 0.3, 10, 7);
  blob(p, c, x, y + 2.42, z - 0.02, 0.2, 0.25, 0.22, 10, 7);
  p.turn(c, x, z - 0.02, [[0.17, y + 2.6], [0.2, y + 2.78], [0.12, y + 2.74]], 9);
  blob(p, c, x + 0.42, y + 1.45, z + 0.22, 0.13, 0.13, 0.4, 7, 5);
  blob(p, c, x - 0.42, y + 1.45, z + 0.22, 0.13, 0.13, 0.4, 7, 5);
  p.box(c, x + 0.5, x + 0.55, y + 1.3, y + 2.7, z + 0.5, z + 0.55, F | LF | RT | BK);
}

/** Pens for the four sides of a W x D block whose front is `p`: front, right, back, left. */
export function around(p: Pen, W: number, D: number): [Pen, Pen, Pen, Pen] {
  const h = Math.PI / 2, r = p.turned(W, 0, h), b = r.turned(D, 0, h), l = b.turned(W, 0, h);
  return [p, r, b, l];
}
/** Stand facing the route's right-hand (or left-hand) side, `back` metres behind the building line's own u. */
export function plot(city: City, side: 1 | -1, s0: number, s1: number, u: number) {
  const A = flat(side > 0 ? s1 : s0, side * u).clone(), B = flat(side > 0 ? s0 : s1, side * u).clone(), l = Math.hypot(B.x - A.x, B.z - A.z);
  city.at((A.x + B.x) / 2, (A.z + B.z) / 2);
  return { p: new Pen(city).face(A.x, A.z, (B.x - A.x) / l, (B.z - A.z) / l), W: l };
}

/** The Royal Scottish Academy, square on to the end of Hanover Street. */
export function academy(city: City, s0: number, s1: number, u: number) {
  const { p, W } = plot(city, 1, s0, s1, u), k = stone('buff', 0.86), D = 28, g = baseH((s0 + s1) / 2) + KERB, y = g + 1.05;
  const n = 8, r = 0.5, gap = (W - 2 * r) / (n - 1), H = 6.7, T = 1.75, dep = 4.2, rise = 2.5, top = y + H + T;
  const [f, rt, bk, lf] = around(p, W, D);
  // the Old Town shows between the end columns
  for (let s = Math.min(s0, s1); s <= Math.max(s0, s1); s += 3) { const c = flat(s, u + dep / 2); openwork.push({ x: c.x, z: c.z, r: 3 }); }
  // solid ground under it, whatever the hill's doing
  for (const [q, L] of [[f, W], [rt, D], [bk, W], [lf, D]] as const) q.front(k.wall, -0.2, L + 0.2, g - 4, y, 0.2, [0.7, 0.7, 0.9, 0.9]);
  p.top(k.cut, -0.2, W + 0.2, y, -D - 0.2, 0.2, 0.9);
  steps(f, k.cut, -0.2, W + 0.2, g - 0.1, y, 0.2, 4, 0.36);
  // the walls behind the columns
  const wz = -dep;
  f.front(k.wall, 0.5, W - 0.5, y, y + H, wz, [0.5, 0.5, 0.42, 0.42]);
  for (const x of [W / 2, W / 2 - 2 * gap, W / 2 + 2 * gap]) {
    const w = x === W / 2 ? 1.05 : 0.8, h = x === W / 2 ? 4.4 : 3.8;
    f.box(k.cut, x - w - 0.28, x + w + 0.28, y, y + h + 0.45, wz, wz + 0.14, F | LF | RT, 0.62);
    f.front(P('#2b1b12'), x - w, x + w, y + 0.02, y + h, wz + 0.16, 0.8);
    f.city.small(() => { for (const o of [-1, 1]) for (let i = 0; i < 4; i++) f.box(P('#3a261a'), x + o * w * 0.5 - w * 0.36, x + o * w * 0.5 + w * 0.36, y + 0.25 + (i * h) / 4, y + ((i + 0.82) * h) / 4, wz + 0.16, wz + 0.2, F, 0.9); });
  }
  f.under(k.cut, 0, W, y + H, wz, 0, 0.42);
  for (let i = 0; i < n; i++) {
    column(f, k.cut, r + i * gap, -r, y, H, r, 'doric');
    if (i === 0 || i === n - 1 || i === 2 || i === n - 3) column(f, k.dark, r + i * gap, -r - gap, y, H, r, 'doric', false);
  }
  beam(f, k, 0, W, y + H, T, 0, 'doric', gap, LF | RT, r);
  pediment(f, k, 0, W, top, rise, 0, 6, true);
  victoria(f, W / 2, top + rise + 0.2, -1.2);
  // the sides: a pavilion at each end, and columns between them
  for (const q of [rt, lf]) {
    const first = q === rt, L = D, pv = 6.2;
    const at = (x: number) => (first ? x : L - x); // measured from the street end
    const span = (a: number, b: number): [number, number] => (first ? [a, b] : [L - b, L - a]);
    // the end of the portico is open
    const [w0, w1] = span(dep, L);
    q.front(k.wall, w0, w1, y, y + H, -0.55, [0.6, 0.6, 0.74, 0.74]);
    for (const [a, b] of [[dep, dep + pv], [L - pv, L]]) {
      const [x0, x1] = span(a, b);
      q.front(k.wall, x0, x1, y, y + H, 0, [0.86, 0.86, 1, 1]);
      q.left(k.wall, x0, y, y + H, -0.55, 0, 0.8);
      q.right(k.wall, x1, y, y + H, -0.55, 0, 0.8);
      for (const x of [x0 + 0.45, x1 - 0.45]) {
        q.box(k.cut, x - 0.45, x + 0.45, y, y + H - 0.4, 0, 0.14, F | LF | RT, 1);
        q.box(k.cut, x - 0.52, x + 0.52, y + H - 0.4, y + H, 0, 0.22, F | LF | RT | UN, 1);
      }
      const xm = (x0 + x1) / 2;
      q.box(k.cut, xm - 0.95, xm + 0.95, y + 1.0, y + 4.6, 0, 0.1, F | LF | RT, 0.95);
      q.sash(xm - 0.72, xm + 0.72, y + 1.2, y + 4.2, 0.12, tint('dressed', '#4a4a44'), sash(2, 4, 2), Math.round(x0 * 7) + 5, 0);
      q.run(k.cut, [[0.1, y + 4.5], [0.3, y + 4.65], [0.3, y + 4.8], [0.1, y + 4.9]], xm - 1.1, xm + 1.1);
      pediment(q, k, x0 - 0.1, x1 + 0.1, top, 1.0, 0.02, 1.6);
      sphinx(q, k.cut, x0 + 0.6, top + 0.35, -0.6);
      sphinx(q, k.cut, x1 - 0.6, top + 0.35, -0.6);
    }
    const c0 = dep + pv + 0.9, c1 = L - pv - 0.9, m = Math.round((c1 - c0) / gap);
    for (let i = 0; i <= m; i++) column(q, k.cut, at(c0 + ((c1 - c0) * i) / m), -0.02, y, H, r * 0.92, 'doric', HI);
    beam(q, k, 0, L, y + H, T, 0, 'doric', gap, 0, r);
  }
  bk.front(k.wall, 0, W, y, y + H, 0, 0.85);
  beam(bk, k, 0, W, y + H, T, 0, 'doric', gap, LF | RT, r);
  pediment(bk, k, 0, W, top, rise, 0, 6);
  // leads and rooflights
  p.top(LEAD, 0.2, W - 0.2, top + 0.45, -D + 5, -5, 0.8);
  p.box(k.wall, 3.4, W - 3.4, top + 0.3, top + 1.5, -D + 6, -6.5, F | LF | RT | BK, 0.8);
  const m = W / 2, gl = P('#5f7078');
  p.poly(gl, [[3.2, top + 1.5, -D + 5.8], [3.2, top + 1.5, -6.3], [m, top + 2.7, -8], [m, top + 2.7, -D + 7.5]], 0.9);
  p.poly(gl, [[W - 3.2, top + 1.5, -6.3], [W - 3.2, top + 1.5, -D + 5.8], [m, top + 2.7, -D + 7.5], [m, top + 2.7, -8]], 0.9);
  p.poly(gl, [[3.2, top + 1.5, -6.3], [W - 3.2, top + 1.5, -6.3], [m, top + 2.7, -8]], 0.9);
  // Victoria's flagless pole; there's always one
  return { y, top: top + rise };
}

/** The National Gallery behind it: a pair of Ionic porches at each end, one in the middle of each side. */
export function gallery(city: City, s0: number, s1: number, u: number, ground: number) {
  const { p, W } = plot(city, 1, s0, s1, u), k = stone('buff', 0.92), D = 30, g = ground, y = g + 0.7, H = 6.2, T = 1.5, top = y + H + T, r = 0.4;
  const [f, rt, bk, lf] = around(p, W, D);
  for (const [q, L] of [[f, W], [rt, D], [bk, W], [lf, D]] as const) {
    q.front(k.wall, -0.15, L + 0.15, g - 5, y, 0.15, [0.7, 0.7, 0.9, 0.9]);
    q.run(k.cut, [[0.15, y - 0.12], [0.24, y - 0.1], [0.24, y], [0.0, y + 0.02]], -0.2, L + 0.2, LF | RT, [0.8, 1, 1, 1]);
  }
  const porch = (q: Pen, x0: number, n: number, gap: number, out: number, rise: number) => {
    const w = gap * (n - 1) + 2 * r + 0.3, x1 = x0 + w, a = x0 + r + 0.15;
    q.box(k.wall, x0 - 0.1, x1 + 0.1, g - 5, y, 0, out, F | LF | RT, 0.85);
    q.top(k.cut, x0 - 0.1, x1 + 0.1, y, 0, out, 0.85);
    for (let i = 0; i < n; i++) column(q, k.cut, a + i * gap, out - r - 0.1, y, H, r, 'ionic');
    if (out > 2.4) for (const i of [0, n - 1]) column(q, k.cut, a + i * gap, out - r - 0.1 - gap, y, H, r, 'ionic', false);
    q.under(k.cut, x0, x1, y + H, 0, out, 0.45);
    q.right(k.wall, x1, y + H, top, 0, out, 0.9);
    q.left(k.wall, x0, y + H, top, 0, out, 0.9);
    beam(q, k, x0, x1, y + H, T, out, 'ionic', gap);
    pediment(q, k, x0, x1, top, rise, out, out + 2.5);
    return w;
  };
  for (const [q, L, side] of [[f, W, 0], [rt, D, 1], [bk, W, 0], [lf, D, 1]] as const) {
    q.front(k.wall, 0, L, y, y + H, 0, [0.84, 0.84, 1, 1]);
    beam(q, k, 0, L, y + H, T, 0, 'ionic', 2);
    // pilasters
    const n = Math.round(L / 2.6);
    for (let i = 0; i <= n; i++) {
      const x = 0.35 + ((L - 0.7) * i) / n;
      q.box(k.cut, x - 0.33, x + 0.33, y, y + H - 0.3, 0, 0.1, F | LF | RT, 1);
      q.box(k.cut, x - 0.4, x + 0.4, y + H - 0.3, y + H, 0, 0.17, F | LF | RT | UN, 1);
    }
    if (side) porch(q, L / 2 - (1.75 * 5 + 1.1) / 2, 6, 1.75, 2.0, 1.45);
    else {
      const w = 1.7 * 3 + 1.1;
      porch(q, 0.1, 4, 1.7, 2.6, 1.15);
      porch(q, L - w - 0.1, 4, 1.7, 2.6, 1.15);
      for (const o of [-0.85, 0.85]) column(q, k.cut, L / 2 + o * 1.5, r, y, H, r, 'ionic', false);
      q.front(P('#241812'), L / 2 - 0.8, L / 2 + 0.8, y, y + 3.6, 0.03);
      // a balustrade between them
      q.box(k.cut, w + 0.4, L - w - 0.4, top + 0.45, top + 0.6, -0.3, 0.05, F | TP | BK);
      q.box(k.cut, w + 0.4, L - w - 0.4, top + 1.15, top + 1.32, -0.34, 0.08, F | TP | UN | BK);
      q.city.small(() => { for (let x = w + 0.6; x < L - w - 0.5; x += 0.34) q.turn(k.cut, x, -0.12, [[0.06, top + 0.6], [0.12, top + 0.76], [0.05, top + 1.02], [0.09, top + 1.15]], 6); });
    }
  }
  p.top(LEAD, 0.2, W - 0.2, top + 0.4, -D + 0.2, -0.2, 0.8);
  // the big lit halls standing up out of the roof
  p.box(k.wall, 2.6, W - 2.6, top + 0.3, top + 2.1, -D + 3.4, -3.4, F | LF | RT | BK, 0.86);
  p.run(k.cut, [[-3.4, top + 1.95], [-3.18, top + 2.05], [-3.18, top + 2.2], [-3.5, top + 2.25]], 2.4, W - 2.4);
  const gl = P('#66777f'), m = W / 2;
  p.poly(gl, [[2.6, top + 2.1, -D + 3.4], [2.6, top + 2.1, -3.4], [m, top + 3.3, -5], [m, top + 3.3, -D + 5]], 0.9);
  p.poly(gl, [[W - 2.6, top + 2.1, -3.4], [W - 2.6, top + 2.1, -D + 3.4], [m, top + 3.3, -D + 5], [m, top + 3.3, -5]], 0.9);
  p.poly(gl, [[2.6, top + 2.1, -3.4], [W - 2.6, top + 2.1, -3.4], [m, top + 3.3, -5]], 0.9);
  return { y, top };
}
export type { Tint };
