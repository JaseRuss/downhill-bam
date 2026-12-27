import { ROOM_W, KINDS, roomFor } from '../art/Interiors';
import { XMAS } from '../season/Season';
import { QUALITY } from '../core/Platform';
import { BK, F, LF, P2, P3, Pen, RT, Stuff, Tint, TP, UN } from './Mesher';
import { BLANK, Face, INK, Lettering, letter, snippet } from './Signs';
import { CAST, CLAY, CLAY2, DARK, IRON, LEAD, mul, P, paint, pick, Rng, Style, weigh, WHITE } from './Styles';

/**
 * The parts of a building's face: walls with real holes in them, sashes set back in the stone,
 * margins, sills and string courses, bays, dormers, gablets, chimneys and shopfronts. Everything is
 * laid out in the plane of the wall by a Pen (x along it, z out to the street, y up in the world).
 */
export const HI = QUALITY.detail >= 1;
/** How far the sashes stand back from the face of the wall. */
const DEEP = 0.18;
/** How far margins and bands stand proud of it. */
const PROUD = 0.028;

export interface Skin {
  wall: Stuff;
  trim: Stuff;
  /** The same stone, in shade or stained. */
  low: Stuff;
  slates: Stuff;
  /** Colour of the sashes. */
  frame: Tint;
  joinery: Stuff;
  margin: number;
}

/** Heights of a building, all in the world. */
export interface Levels {
  /** Top of the ground floor. */
  y1: number;
  /** Floor line of each storey above it. */
  yf: number[];
  /** Wallhead. */
  top: number;
}

/** The same corners the other way round. */
export const flip = (...pts: P3[]): P3[] => pts.reverse();

const sm = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
export const sash = (cols: number, rows: number, kind = 0) => cols + rows * 8 + kind * 64;
export function paneCode(r: Rng, st: Style) {
  const k = weigh(r, st.panes);
  return sash(+k[0], +k[2]);
}
/** Is somebody in? */
export const lit = (n: number) => (hash(n) < (XMAS ? 0.44 : 0.035) ? 0.55 + 0.45 * hash(n + 9) : 0);

export interface Hole {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/**
 * A wall with holes in it. It's cut into a grid along every edge of every hole, so no corner ever
 * lies part way along another face's edge (which sparkles).
 */
export function wall(p: Pen, s: Stuff, x0: number, x1: number, y0: number, y1: number, holes: readonly Hole[], shade0: (x: number, y: number) => number, z = 0) {
  // the soot the rain never reaches: under every sill, and along the top under the eaves
  const stained = HI && y1 - y0 > 2.2, sills = stained ? holes.filter((h) => h.y0 - y0 > 0.7) : [];
  const shade = (x: number, y: number) => {
    let k = shade0(x, y);
    if (!stained) return k;
    k *= 1 - 0.22 * sm(y1 - 1.1, y1, y);
    for (const h of sills) if (x > h.x0 - 1e-3 && x < h.x1 + 1e-3 && y <= h.y0 + 1e-3 && y > h.y0 - 0.02) k *= 0.74;
    return k;
  };
  const uniq = (a: number[]) => a.sort((q, w) => q - w).filter((v, i) => !i || v - a[i - 1] > 1e-4);
  const xs = uniq([x0, x1, ...holes.flatMap((h) => [h.x0, h.x1])].filter((v) => v >= x0 && v <= x1));
  const ys = uniq([y0, y1, ...(stained ? [y1 - 1.1, ...sills.map((h) => h.y0 - 0.55)] : []), ...holes.flatMap((h) => [h.y0, h.y1])].filter((v) => v >= y0 && v <= y1));
  for (let j = 0; j < ys.length - 1; j++) {
    for (let i = 0; i < xs.length - 1; i++) {
      const cx = (xs[i] + xs[i + 1]) / 2, cy = (ys[j] + ys[j + 1]) / 2;
      if (holes.some((h) => cx > h.x0 && cx < h.x1 && cy > h.y0 && cy < h.y1)) continue;
      p.front(s, xs[i], xs[i + 1], ys[j], ys[j + 1], z, [shade(xs[i], ys[j]), shade(xs[i + 1], ys[j]), shade(xs[i + 1], ys[j + 1]), shade(xs[i], ys[j + 1])]);
    }
  }
}

export type Hood = 'none' | 'cornice' | 'pediment' | 'drip';
export interface Opening extends Hole {
  code: number;
  seed: number;
  /** How brightly lit, if it isn't left to chance. */
  glow?: number;
  /** Bare: no margins or sill (backs of buildings). */
  bare?: boolean;
  hood?: Hood;
  /** Its own iron balcony. */
  balcony?: boolean;
  deep?: number;
}

/** What goes in and round a window's hole. */
export function dress(p: Pen, k: Skin, o: Opening, z = 0) {
  const { x0, x1, y0, y1 } = o, d = z - (o.deep ?? DEEP), t = k.trim, m = k.margin;
  const zm = o.bare || !m ? z : z + PROUD;
  p.right(t, x0, y0, y1, d, zm, [0.95, 0.62, 0.5, 0.8]);
  p.left(t, x1, y0, y1, d, zm, [0.62, 0.95, 0.8, 0.5]);
  p.under(t, x0, x1, y1, d, zm, [0.42, 0.42, 0.7, 0.7]);
  p.sash(x0, x1, y0, y1, d, k.frame, o.code, o.seed % 4096, o.glow ?? lit(o.seed));
  if (o.bare) {
    p.top(t, x0, x1, y0, d, z, 0.85);
    return;
  }
  if (m) {
    p.front(t, x0 - m, x0, y0, y1 + m, zm);
    p.front(t, x1, x1 + m, y0, y1 + m, zm);
    p.front(t, x0, x1, y1, y1 + m, zm, [0.94, 0.94, 1.04, 1.04]);
    if (HI) p.city.small(() => {
      p.left(t, x0 - m, y0, y1 + m, z, zm, 0.8);
      p.right(t, x1 + m, y0, y1 + m, z, zm, 0.8);
      p.top(t, x0 - m, x1 + m, y1 + m, z, zm, 1.05);
    });
  }
  // the sill, weathered where the rain comes off it
  const s0 = x0 - m - 0.03, s1 = x1 + m + 0.03, so = z + 0.085;
  p.quad(t, [x0, y0 + 0.03, d], [x0, y0, zm], [x1, y0, zm], [x1, y0 + 0.03, d], [0, 1, 0], [[x0, 0], [x0, 0.2], [x1, 0.2], [x1, 0]], [0.6, 0.95, 0.95, 0.6]);
  p.front(t, s0, s1, y0 - 0.12, y0, so, [0.86, 0.86, 1.02, 1.02]);
  p.top(t, s0, s1, y0, z, so, 1.06);
  if (HI) p.city.small(() => {
    p.under(t, s0, s1, y0 - 0.12, z, so, 0.45);
    p.left(t, s0, y0 - 0.12, y0, z, so, 0.85);
    p.right(t, s1, y0 - 0.12, y0, z, so, 0.85);
  });
  if (o.hood === 'cornice' || o.hood === 'pediment') {
    const a = x0 - m - 0.06, b = x1 + m + 0.06, y = y1 + m + 0.12;
    p.front(t, a + 0.06, b - 0.06, y1 + m, y, zm, 0.92);
    p.run(t, [[z, y], [z + 0.07, y + 0.03], [z + 0.07, y + 0.07], [z + 0.2, y + 0.15], [z + 0.2, y + 0.2], [z, y + 0.24]], a, b, LF | RT, [0.6, 0.66, 0.8, 0.9, 1.04, 1.04]);
    if (o.hood === 'pediment') {
      const h = (b - a) * 0.2, c = (a + b) / 2, yb = y + 0.2;
      p.poly(t, [[a, yb, z + 0.05], [b, yb, z + 0.05], [c, yb + h, z + 0.05]], 0.9);
      for (const [q, w] of [[a, c], [c, b]] as const) {
        const ya = q === a ? yb : yb + h, yw = w === b ? yb : yb + h;
        p.quad(t, [q, ya, z + 0.18], [w, yw, z + 0.18], [w, yw + 0.09, z + 0.2], [q, ya + 0.09, z + 0.2], [0, 0, 1], [[0, 0], [1, 0], [1, 0.1], [0, 0.1]]);
        p.poly(t, [[q, ya + 0.09, z + 0.2], [w, yw + 0.09, z + 0.2], [w, yw + 0.09, z], [q, ya + 0.09, z]]);
      }
    }
  } else if (o.hood === 'drip') {
    p.run(t, [[z, y1 + m], [z + 0.09, y1 + m + 0.04], [z + 0.09, y1 + m + 0.1], [z, y1 + m + 0.14]], x0 - m - 0.05, x1 + m + 0.05, LF | RT, [0.6, 0.85, 1, 1]);
  }
  if (o.balcony) balcony(p, x0 - 0.25, x1 + 0.25, y0, z);
}

/** An iron balcony on a stone slab. */
/** Cast-iron railings along a wall top or a kerb: stout posts, spiked bars, a rail top and bottom. */
export function railings(p: Pen, x0: number, x1: number, ya: number, yb: number, z: number, h = 1.1, post = 1.9, finial = true) {
  const w = x1 - x0;
  if (w < 0.2) return;
  const n = Math.max(1, Math.round(w / post)), at = (x: number) => ya + ((yb - ya) * (x - x0)) / w;
  const bar = (y: number, t: number, d: number) => {
    const y0 = ya + y, y1 = yb + y;
    p.quad(IRON, [x0, y0, z + d], [x1, y1, z + d], [x1, y1 + t, z + d], [x0, y0 + t, z + d], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]);
    p.quad(IRON, [x1, y1, z - d], [x0, y0, z - d], [x0, y0 + t, z - d], [x1, y1 + t, z - d], [0, 0, -1], [[0, 0], [1, 0], [1, 1], [0, 1]]);
    p.quad(IRON, [x0, y0 + t, z + d], [x1, y1 + t, z + d], [x1, y1 + t, z - d], [x0, y0 + t, z - d], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], 1.25);
  };
  bar(h - 0.16, 0.045, 0.022);
  bar(0.1, 0.04, 0.018);
  for (let i = 0; i <= n; i++) {
    const x = x0 + (w * i) / n, y = at(x);
    p.box(IRON, x - 0.028, x + 0.028, y - 0.02, y + h + 0.04, z - 0.028, z + 0.028, F | LF | RT | BK | TP);
    if (finial) p.city.small(() => p.turn(IRON, x, z, [[0.02, y + h + 0.03], [0.05, y + h + 0.08], [0.045, y + h + 0.13], [0.0001, y + h + 0.2]], 6));
  }
  if (!HI) return;
  p.city.small(() => {
    const m = Math.round(w / 0.125), d = 0.011;
    for (let i = 1; i < m; i++) {
      const x = x0 + (w * i) / m, y = at(x), t = y + h - 0.02;
      // two crossed blades read as a round bar and cost four triangles
      p.quad(IRON, [x - d, y + 0.02, z], [x + d, y + 0.02, z], [x + d, t, z], [x - d, t, z], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]);
      p.quad(IRON, [x + d, y + 0.02, z], [x - d, y + 0.02, z], [x - d, t, z], [x + d, t, z], [0, 0, -1], [[0, 0], [1, 0], [1, 1], [0, 1]]);
      p.quad(IRON, [x, y + 0.02, z + d], [x, y + 0.02, z - d], [x, t, z - d], [x, t, z + d], [1, 0, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
      p.quad(IRON, [x, y + 0.02, z - d], [x, y + 0.02, z + d], [x, t, z + d], [x, t, z - d], [-1, 0, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
    }
  });
}

export function balcony(p: Pen, x0: number, x1: number, y: number, z = 0, out = 0.62) {
  const st = LEAD;
  p.box(st, x0, x1, y - 0.16, y - 0.02, z, z + out, F | LF | RT | TP | UN, 0.8);
  const h = 0.92, zz = z + out - 0.05, bar = (x: number, w = 0.016) => p.box(IRON, x - w / 2, x + w / 2, y, y + h, zz - w / 2, zz + w / 2, F | LF | RT);
  p.box(IRON, x0, x1, y + h - 0.03, y + h + 0.02, zz - 0.03, zz + 0.03, F | TP | UN);
  p.box(IRON, x0, x1, y + 0.07, y + 0.1, zz - 0.012, zz + 0.012, F);
  p.box(IRON, x0, x1, y + h - 0.2, y + h - 0.175, zz - 0.012, zz + 0.012, F);
  for (const x of [x0, x1]) p.box(IRON, x - 0.02, x + 0.02, y, y + h, z, zz, x === x0 ? LF : RT, 0.6);
  if (HI) p.city.small(() => {
    const n = Math.round((x1 - x0) / 0.13);
    for (let i = 0; i <= n; i++) bar(x0 + ((x1 - x0) * i) / n);
  });
}

export interface UpperOpts {
  /** Number of windows across, or as many as the style wants. */
  bays?: number;
  /** Bays taken up by something else (a projecting bay). */
  skip?: (bay: number, floor: number) => boolean;
  bare?: boolean;
  /** Narrower piers at the ends (canted bays). */
  tight?: boolean;
  winW?: number;
  hood?: (floor: number) => Hood;
  balcony?: (bay: number, floor: number) => boolean;
  code: number;
  seed: number;
  /** Where the foot of the wall is, if not the top of the ground floor. */
  y0?: number;
  /** A bay left blind now and then (a stair, or the window tax). */
  blind?: number;
  strings?: boolean;
  shade?: number;
  winH: number;
  deep?: number;
  sill?: number;
}

/** The wall above the shops. Returns the middle of each bay. */
export function upper(p: Pen, k: Skin, st: Style, W: number, lv: Levels, o: UpperOpts, z = 0) {
  const nb = o.bays ?? Math.max(1, Math.round(W / ((st.bay[0] + st.bay[1]) / 2))), bw = W / nb;
  const ww = Math.min(o.winW ?? (st.win[0] + st.win[1]) / 2, bw - (o.tight ? 0.32 : 0.78));
  const y0 = o.y0 ?? lv.y1, holes: Opening[] = [];
  const n = lv.yf.length, dim = o.shade ?? 1;
  for (let f = 0; f < n; f++) {
    const fh = (f + 1 < n ? lv.yf[f + 1] : lv.top) - lv.yf[f];
    const last = f === n - 1 && n > 1, wh = Math.min(o.winH * (last ? 0.88 : 1), fh - 0.86);
    const sill = lv.yf[f] + Math.min(o.sill ?? 0.72, Math.max(0.3, fh - wh - 0.5));
    for (let b = 0; b < nb; b++) {
      if (ww < 0.3 || o.skip?.(b, f)) continue;
      const seed = o.seed * 31 + f * 17 + b * 5 + 1;
      if (o.blind && hash(seed + b * 40) < o.blind) continue;
      const xc = (b + 0.5) * bw;
      holes.push({ x0: xc - ww / 2, x1: xc + ww / 2, y0: sill, y1: sill + wh, code: o.code, seed, bare: o.bare, hood: o.hood?.(f), balcony: o.balcony?.(b, f), deep: o.deep });
    }
  }
  const shade = (x: number, y: number) => dim * (1 - 0.2 * sm(lv.top - 1.4, lv.top, y) - 0.1 * (1 - sm(y0, y0 + 2, y)) + 0.09 * (hash(Math.round(x * 7) + Math.round(y * 13) + o.seed) - 0.5));
  wall(p, k.wall, 0, W, y0, lv.top, holes, shade, z);
  for (const h of holes) dress(p, k, h, z);
  if (o.strings) for (let f = 0; f < n; f++) if (f || o.y0 !== undefined) stringCourse(p, k, 0, W, lv.yf[f], z);
  return Array.from({ length: nb }, (_, b) => (b + 0.5) * bw);
}

export function stringCourse(p: Pen, k: Skin, x0: number, x1: number, y: number, z = 0, out = 0.075) {
  p.run(k.trim, [[z, y - 0.14], [z + out * 0.55, y - 0.12], [z + out * 0.55, y - 0.05], [z + out, y - 0.02], [z + out, y + 0.05], [z, y + 0.09]], x0, x1, LF | RT, [0.7, 0.8, 0.9, 0.95, 1.05, 1.05]);
}

/** The cornice at the wallhead. Returns how far it stands out. */
export function cornice(p: Pen, k: Skin, kind: Style['cornice'], x0: number, x1: number, y: number, z = 0) {
  if (kind === 'eaves') {
    p.run(k.trim, [[z, y - 0.16], [z + 0.06, y - 0.14], [z + 0.06, y]], x0, x1, LF | RT, [0.7, 0.8, 0.9]);
    return 0.06;
  }
  if (kind === 'heavy') {
    p.run(k.trim, [[z, y - 0.62], [z + 0.05, y - 0.6], [z + 0.05, y - 0.38], [z + 0.12, y - 0.34], [z + 0.16, y - 0.27], [z + 0.4, y - 0.24], [z + 0.4, y - 0.12], [z + 0.48, y - 0.03], [z + 0.48, y + 0.02], [z, y + 0.08]], x0, x1, LF | RT, [0.72, 0.82, 0.8, 0.62, 0.58, 0.55, 0.92, 1.0, 1.04, 1.04]);
    // the blocks that carry it
    if (HI) {
      const n = Math.max(2, Math.round((x1 - x0) / 0.62));
      p.city.small(() => {
        for (let i = 0; i < n; i++) {
          const x = x0 + ((i + 0.5) / n) * (x1 - x0);
          p.box(k.trim, x - 0.09, x + 0.09, y - 0.36, y - 0.24, z + 0.05, z + 0.36, F | LF | RT | UN, 0.86);
        }
      });
    }
    return 0.48;
  }
  p.run(k.trim, [[z, y - 0.34], [z + 0.05, y - 0.32], [z + 0.05, y - 0.22], [z + 0.2, y - 0.1], [z + 0.23, y - 0.08], [z + 0.23, y + 0.02], [z, y + 0.06]], x0, x1, LF | RT, [0.66, 0.76, 0.7, 0.76, 0.94, 1.04, 1.04]);
  return 0.23;
}

/** Long and short stones up a corner. */
export function quoins(p: Pen, k: Skin, x: number, dir: 1 | -1, y0: number, y1: number, z = 0) {
  const h = 0.33;
  let i = 0;
  for (let y = y0; y + h <= y1 - 0.4; y += h, i++) {
    const w = i % 2 ? 0.28 : 0.5, a = dir > 0 ? x : x - w, b = dir > 0 ? x + w : x, sh = 0.93 + 0.12 * hash(i * 3 + x);
    p.front(k.trim, a, b, y + 0.008, y + h - 0.008, z + PROUD * 0.8, sh);
  }
}

/** A cast-iron rainwater pipe with its hopper. */
export function downpipe(p: Pen, x: number, y0: number, y1: number, z = 0) {
  const w = 0.05;
  p.box(CAST, x - w, x + w, y0, y1 - 0.3, z + 0.03, z + 0.03 + w * 2, F | LF | RT);
  p.box(CAST, x - 0.13, x + 0.13, y1 - 0.36, y1 - 0.08, z, z + 0.22, F | LF | RT | TP | UN);
  if (HI) p.city.small(() => {
    for (let y = y0 + 0.6; y < y1 - 0.8; y += 1.8) p.box(CAST, x - 0.08, x + 0.08, y, y + 0.06, z, z + 0.15, F | LF | RT | TP | UN);
  });
}

/** A gutter along the eaves. */
export const gutter = (p: Pen, x0: number, x1: number, y: number, z: number) =>
  p.run(CAST, [[z, y], [z + 0.07, y + 0.015], [z + 0.12, y + 0.06], [z + 0.12, y + 0.12]], x0, x1, 0, [0.6, 0.8, 1, 1]);

// ------------------------------------------------------------------ canted bays
/** A bay window up the front from `lv`'s first floor (or the ground) to `top`. */
export function cantedBay(p: Pen, k: Skin, st: Style, xc: number, lv: Levels, floors: number, o: { code: number; seed: number; winH: number; y0?: number; out?: number; wide?: number; roof: 'lead' | 'slate' | 'parapet'; ground?: boolean }) {
  const out = o.out ?? 0.72, fw = o.wide ?? 1.34, x0 = xc - fw / 2 - out, x3 = xc + fw / 2 + out;
  const y0 = o.y0 ?? lv.yf[0] - 0.1, yt = floors < lv.yf.length ? lv.yf[floors] + 0.12 : lv.top;
  const bare: Skin = { ...k, wall: k.trim, margin: 0 };
  const sub: Levels = { y1: y0, yf: lv.yf.slice(0, floors), top: yt };
  const side = Math.hypot(out, out);
  const faces: [Pen, number, number][] = [
    [p.turned(x0, 0, -Math.PI / 4), side, 0.58],
    [p.turned(xc - fw / 2, out, 0), fw, 0.98],
    [p.turned(xc + fw / 2, out, Math.PI / 4), side, 0.58],
  ];
  faces.forEach(([q, w, ww], i) => {
    upper(q, bare, st, w, sub, { bays: 1, winW: ww, tight: true, code: i === 1 ? o.code : sash(1, Math.max(1, Math.floor(o.code / 8) % 8)), seed: o.seed + i * 3, y0, winH: o.winH, deep: 0.13 });
    const ext = 0.03;
    for (let f = 0; f < floors; f++) q.run(k.trim, [[0, lv.yf[f] - 0.1], [0.06, lv.yf[f] - 0.06], [0.06, lv.yf[f] + 0.04], [0, lv.yf[f] + 0.08]], -ext, w + ext, 0, [0.75, 0.95, 1.05, 1.05]);
    q.run(k.trim, [[0, yt - 0.26], [0.06, yt - 0.22], [0.15, yt - 0.08], [0.15, yt], [0, yt + 0.03]], -0.06, w + 0.06, 0, [0.65, 0.75, 0.9, 1.05, 1.05]);
  });
  const ring = (y: number, e: number): P3[] => [[x0 - e, y, 0], [xc - fw / 2 - e * 0.4, y, out + e], [xc + fw / 2 + e * 0.4, y, out + e], [x3 + e, y, 0]];
  if (o.y0 === undefined) {
    // corbelled out from the wall
    const a = ring(y0, 0), b: P3[] = [[xc - 0.7, y0 - 0.85, 0], [xc - 0.35, y0 - 0.85, 0.05], [xc + 0.35, y0 - 0.85, 0.05], [xc + 0.7, y0 - 0.85, 0]];
    for (let i = 0; i < 3; i++) p.poly(k.trim, [b[i], b[i + 1], a[i + 1], a[i]], [0.8, 0.8, 0.62, 0.62]);
  }
  const e = ring(yt + 0.02, 0.15);
  if (o.roof === 'parapet') {
    p.poly(LEAD, e);
    faces.forEach(([q, w]) => q.box(k.trim, 0, w, yt, yt + 0.5, -0.16, 0, F | TP | BK));
  } else if (o.roof === 'lead') p.poly(LEAD, e);
  else {
    const h = 1.25, a: P3 = [xc - 0.22, yt + h, 0.02], b: P3 = [xc + 0.22, yt + h, 0.02];
    p.poly(k.slates, [e[0], e[1], a]);
    p.poly(k.slates, [e[1], e[2], b, a]);
    p.poly(k.slates, [e[2], e[3], b]);
  }
}

// ------------------------------------------------------------------ on the roof
/**
 * A dormer on a slope that starts at height `ye` where z = `zs` and climbs `pitch` for each metre
 * back. Its face stands `back` metres up the slope.
 */
export function dormer(p: Pen, k: Skin, xc: number, ye: number, zs: number, pitch: number, seed: number, kind: 'piend' | 'gable' | 'lead' | 'canted', code: number, back = 0.55) {
  const w = kind === 'canted' ? 1.9 : 1.24, h = kind === 'canted' ? 1.5 : 1.42, z = zs - back, y = ye + back * pitch, x0 = xc - w / 2, x1 = xc + w / 2;
  const at = (yy: number) => zs - (yy - ye) / pitch; // where the slope reaches a height
  const yt = y + h, cheek = LEAD, front: Skin = { ...k, trim: k.joinery, margin: 0 };
  const zb = at(yt);
  const hole: Opening = { x0: x0 + 0.16, x1: x1 - 0.16, y0: y + 0.16, y1: yt - 0.12, code, seed, bare: true, deep: 0.07 };
  wall(p, k.joinery, x0, x1, y, yt, [hole], () => 1, z);
  dress(p, front, hole, z);
  // cheeks
  p.poly(cheek, flip([x0, y, z], [x0, yt, z], [x0, yt, zb]), 0.75);
  p.poly(cheek, [[x1, y, z], [x1, yt, z], [x1, yt, zb]], 0.75);
  const o = 0.13, a0 = x0 - o, a1 = x1 + o, zf = z + 0.16, under = () => p.under(k.joinery, a0, a1, yt, z, zf, 0.5);
  under();
  if (kind === 'lead' || kind === 'canted') {
    const y2 = yt + 0.12;
    p.front(LEAD, a0, a1, yt, y2, zf, 0.9);
    p.poly(LEAD, [[a0, y2, zf], [a1, y2, zf], [a1, y2 + 0.03, at(y2 + 0.03)], [a0, y2 + 0.03, at(y2 + 0.03)]]);
    p.left(LEAD, a0, yt, y2, zb, zf, 0.7);
    p.right(LEAD, a1, yt, y2, zb, zf, 0.7);
  } else {
    const rise = (w / 2 + o) * (kind === 'gable' ? 1.0 : 0.85), yr = yt + rise, zr = at(yr);
    const hip = kind === 'piend' ? 0.62 : 0;
    const f: P3 = [xc, yr, zf - hip * rise], g: P3 = [xc, yr, zr];
    p.poly(k.slates, [[a0, yt, at(yt)], [a0, yt, zf], f, g]);
    p.poly(k.slates, [[a1, yt, zf], [a1, yt, at(yt)], g, f]);
    if (kind === 'piend') p.poly(k.slates, [[a0, yt, zf], [a1, yt, zf], f]);
    else {
      p.poly(k.joinery, [[x0, yt, z], [x1, yt, z], [xc, yt + (w / 2) * 1.0, z]], 0.95);
      // bargeboards
      for (const s of [-1, 1]) {
        const xa = xc + s * (w / 2 + o);
        const q: P3[] = [[xa, yt - 0.1, zf], [xc, yr - 0.1, zf], [xc, yr + 0.02, zf], [xa, yt + 0.02, zf]];
        p.poly(k.joinery, s < 0 ? q : flip(...q));
      }
    }
  }
}

/** Stone steps (or a plain coped skew) up a gable from (x0, y0) to (x1, y1), `t` thick, its outer face at z. */
export function skew(p: Pen, k: Skin, x0: number, y0: number, x1: number, y1: number, z: number, t: number, stepped: boolean) {
  if (stepped) {
    const n = Math.max(3, Math.round(Math.abs(y1 - y0) / 0.42)), dx = (x1 - x0) / n, dy = (y1 - y0) / n;
    for (let i = 0; i < n; i++) {
      const a = x0 + dx * i, b = a + dx, y = y0 + dy * (i + 1) + 0.12, lo = Math.min(a, b), hi = Math.max(a, b);
      const yb = y0 + dy * i - 0.05;
      p.box(k.trim, lo, hi, yb, y, z - t, z, F | TP | BK | (dx > 0 ? LF : RT), 0.96);
      p.top(k.trim, lo - 0.02, hi + 0.02, y + 0.001, z - t - 0.02, z + 0.02, 1.05);
    }
    return;
  }
  const o = 0.16;
  const q: P3[] = [[x0, y0 - 0.02, z], [x1, y1 - 0.02, z], [x1, y1 + o, z], [x0, y0 + o, z]];
  p.poly(k.trim, x1 > x0 ? q : flip(...q));
  const top: P3[] = [[x0, y0 + o, z + 0.02], [x1, y1 + o, z + 0.02], [x1, y1 + o, z - t], [x0, y0 + o, z - t]];
  p.poly(k.trim, x1 > x0 ? top : flip(...top), 1.05);
  const bk: P3[] = [[x1, y1 - 0.02, z - t], [x0, y0 - 0.02, z - t], [x0, y0 + o, z - t], [x1, y1 + o, z - t]];
  p.poly(k.trim, x1 > x0 ? bk : flip(...bk), 0.8);
}

/**
 * Part of the front carried up past the eaves to a gable of its own, with an attic window, and a
 * little roof running back into the main one.
 */
export function gablet(p: Pen, k: Skin, xc: number, w: number, y: number, rise: number, o: { code: number; seed: number; winH: number; crow: boolean; pitch: number; zs: number; ye: number; chimney?: boolean }) {
  const x0 = xc - w / 2, x1 = xc + w / 2, up = Math.min(o.winH * 0.62, 1.25), ys = y + up;
  const ww = Math.min(1.0, w - 1.0), wh = Math.min(o.winH * 0.86, up + rise * 0.42);
  const hole: Opening = { x0: xc - ww / 2, x1: xc + ww / 2, y0: y + 0.12, y1: y + 0.12 + wh, code: o.code, seed: o.seed };
  // the wall: square to the springing, then the gable, cut round the window
  const top = (x: number) => ys + rise * (1 - Math.abs(x - xc) / (w / 2));
  if (hole.y1 <= ys - 0.05) {
    wall(p, k.wall, x0, x1, y, ys, [hole], () => 1);
    p.poly(k.wall, [[x0, ys, 0], [x1, ys, 0], [xc, ys + rise, 0]], [0.95, 0.95, 0.9]);
  } else {
    wall(p, k.wall, x0, x1, y, ys, [{ ...hole, y1: ys }], () => 1);
    const h = hole.y1;
    p.poly(k.wall, [[x0, ys, 0], [hole.x0, ys, 0], [hole.x0, h, 0], [hole.x0, Math.max(h, top(hole.x0)), 0]]);
    p.poly(k.wall, [[hole.x1, ys, 0], [x1, ys, 0], [hole.x1, Math.max(h, top(hole.x1)), 0], [hole.x1, h, 0]]);
    p.poly(k.wall, [[hole.x0, h, 0], [hole.x1, h, 0], [hole.x1, Math.max(h, top(hole.x1)), 0], [xc, ys + rise, 0], [hole.x0, Math.max(h, top(hole.x0)), 0]]);
  }
  dress(p, k, hole);
  const at = (yy: number) => o.zs - (yy - o.ye) / o.pitch;
  // cheeks down to the main slope, and its own slates
  p.poly(k.wall, flip([x0, y, 0], [x0, ys, 0], [x0, ys, Math.min(0, at(ys))]), 0.8);
  p.poly(k.wall, [[x1, y, 0], [x1, ys, 0], [x1, ys, Math.min(0, at(ys))]], 0.8);
  const f: P3 = [xc, ys + rise, -0.02], g: P3 = [xc, ys + rise, at(ys + rise)];
  p.poly(k.slates, [[x0, ys, at(ys)], [x0, ys, -0.02], f, g]);
  p.poly(k.slates, [[x1, ys, -0.02], [x1, ys, at(ys)], g, f]);
  skew(p, k, x0 - 0.04, ys, xc, ys + rise, 0.03, 0.3, o.crow);
  skew(p, k, x1 + 0.04, ys, xc, ys + rise, 0.03, 0.3, o.crow);
  const ya = ys + rise;
  if (o.chimney) stack(p, k, xc, -0.32, ya - 0.5, ya + 1.5, 0.62, 1.0, 2, 1);
  else {
    p.box(k.trim, xc - 0.16, xc + 0.16, ya - 0.05, ya + 0.3, -0.28, 0.04, F | LF | RT | TP | BK);
    p.turn(k.trim, xc, -0.12, [[0.05, ya + 0.3], [0.07, ya + 0.42], [0.13, ya + 0.54], [0.09, ya + 0.66], [0.0001, ya + 0.86]], 6);
  }
}

/** A chimney stack `w` along the wall by `d` deep, centred on (x, z), with its cans in a row the longer way. */
export function stack(p: Pen, k: Skin, x: number, z: number, y0: number, y1: number, w: number, d: number, cans: number, seed: number) {
  const s = k.wall.m === 'harl' ? k.wall : k.low, x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
  p.box(s, x0, x1, y0, y1, z0, z1, F | LF | RT | BK, 0.92);
  p.box(k.trim, x0 - 0.08, x1 + 0.08, y1 - 0.02, y1 + 0.16, z0 - 0.08, z1 + 0.08, F | LF | RT | BK | TP | UN, 0.95);
  p.box(k.trim, x0 - 0.05, x1 + 0.05, y1 - 0.5, y1 - 0.4, z0 - 0.05, z1 + 0.05, F | LF | RT | BK | TP | UN, 0.9);
  const long = d > w, L = (long ? d : w) - 0.3;
  for (let i = 0; i < cans; i++) {
    const q = cans > 1 ? (i / (cans - 1) - 0.5) * L : 0, h = 0.5 + 0.28 * hash(seed * 3 + i), b = hash(seed + i * 7), c = b < 0.62 ? CLAY : b < 0.92 ? CLAY2 : DARK;
    if (b > 0.97) continue; // gone
    p.turn(c, long ? x : x + q, long ? z + q : z, [[0.135, y1 + 0.16], [0.1, y1 + 0.26], [0.095, y1 + 0.1 + h], [0.125, y1 + 0.14 + h], [0.07, y1 + 0.15 + h]], HI ? 7 : 5, [0.8, 0.95, 1, 1, 0.25]);
  }
}

/** A telly aerial. */
export function aerial(p: Pen, x: number, z: number, y: number, seed: number) {
  const h = 1.5 + hash(seed), q = p.turned(x, z, hash(seed + 4) * 3.1);
  p.city.small(() => {
    p.box(IRON, x - 0.018, x + 0.018, y, y + h, z - 0.018, z + 0.018, F | LF | RT | BK);
    q.box(P('#8d9296'), -0.55, 0.45, y + h - 0.12, y + h - 0.09, -0.012, 0.012, F | BK | TP | UN);
    for (let i = 0; i < 7; i++) {
      const t = -0.5 + i * 0.15, l = 0.13 + i * 0.022;
      q.box(P('#8d9296'), t - 0.006, t + 0.006, y + h - 0.115, y + h - 0.1, -l, l, LF | RT | TP | UN);
    }
  });
}

// ------------------------------------------------------------------ corner turrets
/** A round turret corbelled out at (x, z), with a slated cone on top. */
export function turret(p: Pen, k: Skin, x: number, z: number, y0: number, lv: Levels, o: { r: number; code: number; seed: number; winH: number; facing: number; floors: [number, number]; cone: number }) {
  const { r } = o, n = HI ? 20 : 12, yt = lv.top + 0.9;
  p.turn(k.trim, x, z, [[0.12, y0 - 1.5], [r * 0.38, y0 - 1.2], [r * 0.42, y0 - 1.02], [r * 0.68, y0 - 0.72], [r * 0.73, y0 - 0.52], [r * 0.94, y0 - 0.2], [r, y0 - 0.16], [r + 0.05, y0 - 0.12], [r + 0.05, y0], [r, y0 + 0.04]], n, [0.7, 0.6, 0.8, 0.62, 0.85, 0.66, 0.85, 0.95, 1.04, 1]);
  p.turn(k.wall, x, z, [[r, y0], [r, yt]], n, [1, 0.86]);
  for (let f = o.floors[0]; f < o.floors[1]; f++) {
    const y = lv.yf[f];
    p.turn(k.trim, x, z, [[r, y - 0.1], [r + 0.06, y - 0.06], [r + 0.06, y + 0.04], [r, y + 0.08]], n, [0.75, 0.95, 1.05, 1.05]);
    for (const a of [-0.95, 0, 0.95]) {
      const w = 0.62, wh = Math.min(o.winH, (f + 1 < lv.yf.length ? lv.yf[f + 1] : lv.top + 0.6) - y - 1.05);
      // a pen standing on the drum, looking outwards along `facing + a`
      const c = o.facing + a, rr = Math.sqrt(r * r - 0.16) + 0.01;
      const q = p.turned(x, z, c);
      const m: Skin = { ...k, margin: 0.11 };
      const g = q.turned(0, rr, 0);
      const hy = y + 0.72;
      // margins, then the sash just proud of the drum (there's no hole to set it in)
      for (const [xa, xb, ya, yb] of [[-w / 2 - 0.12, -w / 2, hy, hy + wh + 0.12], [w / 2, w / 2 + 0.12, hy, hy + wh + 0.12], [-w / 2, w / 2, hy + wh, hy + wh + 0.12]]) g.box(m.trim, xa, xb, ya, yb, -0.1, 0.075, F | LF | RT | TP | UN);
      g.box(m.trim, -w / 2 - 0.15, w / 2 + 0.15, hy - 0.1, hy, -0.1, 0.12, F | LF | RT | TP | UN);
      const seed = o.seed + f * 11 + Math.round(a * 10);
      g.sash(-w / 2, w / 2, hy, hy + wh, 0.012, k.frame, o.code, seed & 4095, lit(seed));
    }
  }
  p.turn(k.trim, x, z, [[r, yt - 0.34], [r + 0.05, yt - 0.3], [r + 0.05, yt - 0.18], [r + 0.2, yt - 0.04], [r + 0.2, yt + 0.04], [r + 0.02, yt + 0.06]], n, [0.7, 0.8, 0.72, 0.85, 1.04, 1.04]);
  p.turn(k.slates, x, z, [[r + 0.24, yt + 0.03], [r * 0.62, yt + o.cone * 0.4], [0.05, yt + o.cone]], n, [0.85, 1, 1.05], 0, Math.PI * 2, r * 0.7);
  p.turn(LEAD, x, z, [[0.09, yt + o.cone - 0.18], [0.07, yt + o.cone + 0.05], [0.13, yt + o.cone + 0.17], [0.03, yt + o.cone + 0.32], [0.012, yt + o.cone + 1.0]], 6);
}

// ------------------------------------------------------------------ the ground floor
export type UnitKind = 'shop' | 'pub' | 'arch' | 'stair' | 'close' | 'windows' | 'garage' | 'blank' | 'door';
export interface Unit {
  kind: UnitKind;
  x0: number;
  x1: number;
  name?: string;
}
export interface ShopSpot {
  x0: number;
  x1: number;
  /** Floor level, top of the shopfront, the middle of its door. */
  y: number;
  top: number;
  door: number;
  name: string;
  pub?: boolean;
}
export interface GroundOpts {
  units: Unit[];
  ground: (x: number) => number;
  style: Style;
  r: Rng;
  seed: number;
  code: number;
  /** Room for an awning or a hanging sign out front. */
  clear?: boolean;
  shops?: ShopSpot[];
}

const CREAM = P('#efe6d0');
const STRIPES = ['#8e1c1c', '#1d5c3a', '#1b4f9c', '#2b2d31', '#b5651d'];

/** Everything at street level, up to the string course at `y1`. */
export function groundFloor(p: Pen, k: Skin, W: number, y1: number, o: GroundOpts) {
  const { ground } = o, foot = (x: number) => ground(x) - 0.35;
  const dim = (x: number, y: number) => 0.80 + 0.2 * sm(0.0, 2.2, y - ground(x));
  /** Plain walling between two uprights, from the pavement (or from `y`) up. */
  const pier = (x0: number, x1: number, y?: number, z = 0) => {
    if (x1 - x0 < 0.01) return;
    if (y === undefined) {
      const m = Math.min(y1, Math.max(ground(x0), ground(x1)) + 2.2);
      p.footed(k.wall, x0, x1, foot(x0), foot(x1), m, z, [0.72, 0.72, 1, 1]);
      if (m < y1) p.front(k.wall, x0, x1, m, y1, z, [1, 1, 0.92, 0.92]);
    } else p.front(k.wall, x0, x1, y, y1, z, [0.96, 0.96, 0.88, 0.88]);
  };
  let x = 0;
  for (const u of o.units) {
    pier(x, u.x0);
    x = u.x1;
    const gl = ground(u.x0), gr = ground(u.x1), up = gl > gr ? -1 : 1, gy = Math.max(gl, gr) + 0.02;
    switch (u.kind) {
      case 'shop':
      case 'pub': {
        const H = Math.min(y1 - gy - 0.12, u.kind === 'pub' ? 3.3 : 3.45);
        const doorAt = Math.abs(gl - gr) > 0.12 ? up : o.r() < 0.5 ? -1 : 1;
        const s = shopfront(p, k, u.x0, u.x1, gy, H, { ...o, name: u.name ?? 'SHOP', doorAt, pub: u.kind === 'pub' });
        o.shops?.push(s);
        pier(u.x0, u.x1, gy + H);
        break;
      }
      case 'arch': {
        const s = arch(p, k, u.x0, u.x1, gy, y1, o, u.name ?? 'SHOP');
        o.shops?.push(s);
        break;
      }
      case 'stair':
      case 'door':
        stairDoor(p, k, u.x0, u.x1, gy, y1, o, u.kind === 'door', pier);
        break;
      case 'close':
        pend(p, k, u.x0, u.x1, gy, y1, o, u.name);
        break;
      case 'garage':
        garage(p, k, u.x0, u.x1, gy, y1, o, pier, u.name);
        break;
      case 'windows': {
        const n = Math.max(1, Math.round((u.x1 - u.x0) / 2.5)), bw = (u.x1 - u.x0) / n, holes: Opening[] = [];
        const yb = gy + 0.95, wh = Math.min(1.95, y1 - yb - 0.55);
        for (let i = 0; i < n; i++) holes.push({ x0: u.x0 + (i + 0.5) * bw - 0.55, x1: u.x0 + (i + 0.5) * bw + 0.55, y0: yb, y1: yb + wh, code: o.code, seed: o.seed * 7 + i });
        const lo = Math.max(gl, gr) + 0.12;
        p.footed(k.wall, u.x0, u.x1, foot(u.x0), foot(u.x1), lo, 0, [0.7, 0.7, 0.86, 0.86]);
        wall(p, k.wall, u.x0, u.x1, lo, y1, holes, dim);
        for (const h of holes) dress(p, k, h);
        break;
      }
      default:
        pier(u.x0, u.x1);
    }
  }
  pier(x, W);
}

interface ShopOpts extends GroundOpts {
  name: string;
  doorAt: number;
  pub: boolean;
}

/** Letters across a board, as big as will fit; the rest of the board is filled in round them. */
export function board(p: Pen, x0: number, x1: number, y0: number, y1: number, z: number, ground: Tint, ink: number, text: string | Lettering, face: Face, fill = 0.66, room = 0.82) {
  const l = typeof text === 'string' ? letter(text, face) : text, h = (y1 - y0) * fill;
  let w = h * l.aspect, hh = h;
  const max = (x1 - x0) * room;
  if (w > max) {
    hh *= max / w;
    w = max;
  }
  const xc = (x0 + x1) / 2, yc = (y0 + y1) / 2, a = xc - w / 2, b = xc + w / 2, c = yc - hh / 2, d = yc + hh / 2;
  p.letters(a, b, c, d, z, ground, ink, l.uv);
  p.letters(x0, a, y0, y1, z, ground, ink, BLANK);
  p.letters(b, x1, y0, y1, z, ground, ink, BLANK);
  p.letters(a, b, y0, c, z, ground, ink, BLANK);
  p.letters(a, b, d, y1, z, ground, ink, BLANK);
}

const nameHash = (t: string) => {
  let h = 7;
  for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0;
  return Math.abs(h);
};
/** Every business has its own style of lettering. */
const faceOf = (name: string, st: Style) => st.faces[nameHash(name) % st.faces.length];

const luma = (t: Tint) => t[0] * 0.21 + t[1] * 0.72 + t[2] * 0.07;

function shopfront(p: Pen, k: Skin, x0: number, x1: number, gy: number, H: number, o: ShopOpts): ShopSpot {
  const { r, style, ground } = o, w = x1 - x0;
  const hex = pick(r, style.shopPaint), col = paint(hex), body: Stuff = { m: 'paint', t: col }, lo: Stuff = { m: 'paint', t: mul(col, 0.72) };
  const pale = luma(col) > 0.25;
  const fascia = r() < 0.3 ? paint(pale ? '#1b1c1e' : '#e8e2d2') : mul(col, 0.92), dark = luma(fascia) < 0.25;
  const ink = dark ? pick(r, o.pub ? [INK.gold, INK.gold, INK.cream] : [INK.gold, INK.cream, INK.white, INK.gold]) : pick(r, [INK.black, INK.red, INK.navy, INK.green]);
  const face = faceOf(o.name, style);
  const pil = w > 3 ? 0.27 : 0.2, yt = gy + H, yF1 = yt - 0.2, yF0 = yF1 - (o.pub ? 0.52 : 0.56), sillH = o.pub ? 0.86 : 0.5 + 0.2 * r();
  const foot = (x: number) => ground(x) - 0.3;
  const zg = -0.1; // the glass
  // pilasters, their plinths and consoles
  for (const a of [x0, x1 - pil]) {
    p.box(body, a, a + pil, Math.min(foot(a), foot(a + pil)), yF0, 0, 0.1, F | LF | RT);
    p.city.small(() => {
      p.box(lo, a - 0.03, a + pil + 0.03, Math.min(foot(a), foot(a + pil)), Math.max(ground(a), ground(a + pil)) + 0.34, 0, 0.14, F | LF | RT | TP);
      p.box(lo, a + 0.06, a + pil - 0.06, gy + 0.62, yF0 - 0.24, 0.1, 0.112, F | LF | RT, 0.9);
      p.box(body, a - 0.02, a + pil + 0.02, yF0 - 0.14, yF0 - 0.04, 0, 0.15, F | LF | RT | TP | UN);
    });
    // console bracket: a scroll in profile
    const prof: P2[] = [[0.1, yF0 - 0.04], [0.17, yF0 + 0.04], [0.15, yF0 + 0.2], [0.24, yF1 - 0.16], [0.32, yF1 - 0.04], [0.32, yF1]];
    p.run(body, prof, a, a + pil, LF | RT, [0.7, 0.85, 0.9, 0.95, 1, 1]);
    p.box(body, a, a + pil, yF0 - 0.05, yF1 + 0.02, -0.02, 0.115, LF | RT);
  }
  // fascia, leaning out a little, and the cornice that keeps the rain off it
  const zf = 0.2;
  board(p, x0 + pil, x1 - pil, yF0, yF1, zf, fascia, ink, o.name, face);
  p.under(lo, x0 + pil, x1 - pil, yF0, zg, zf, 0.5);
  // nothing showing through the joints: a dark board behind it all, and the soffit past its ends
  p.front(lo, x0, x1, yF0 - 0.02, yF1 + 0.1, 0.1, 0.4);
  p.under(lo, x0, x1, yF0 + 0.02, zg - 0.7, 0.1, 0.3);
  p.under(lo, x0 - 0.05, x0, yF1, 0, zf + 0.02, 0.6);
  p.under(lo, x1, x1 + 0.05, yF1, 0, zf + 0.02, 0.6);
  p.left(lo, x0 + pil, yF0, yF1, 0.1, zf);
  p.right(lo, x1 - pil, yF0, yF1, 0.1, zf);
  p.run(body, [[zf, yF1], [zf + 0.06, yF1 + 0.03], [zf + 0.18, yF1 + 0.09], [zf + 0.18, yF1 + 0.15], [-0.03, yF1 + 0.206]], x0 - 0.05, x1 + 0.05, LF | RT, [0.6, 0.7, 0.9, 1, 1]);
  // where the door goes
  const inner0 = x0 + pil, inner1 = x1 - pil, iw = inner1 - inner0, dw = Math.min(1.18, iw * 0.45);
  const middle = o.pub ? r() < 0.35 : iw > 5 && r() < 0.35;
  const d0 = middle ? (inner0 + inner1) / 2 - dw / 2 : o.doorAt < 0 ? inner0 : inner1 - dw, d1 = d0 + dw;
  const glass: [number, number][] = [];
  if (d0 - inner0 > 0.4) glass.push([inner0, d0]);
  if (inner1 - d1 > 0.4) glass.push([d1, inner1]);
  const ys = gy + sillH, kind = roomFor(o.name) + (r() < 0.12 ? 1 : 0);
  for (const [i, [a, b]] of glass.entries()) {
    // stall riser down to the slope of the pavement
    p.footed(body, a, b, foot(a), foot(b), ys, 0, [0.62, 0.62, 0.95, 0.95]);
    p.box(lo, a, b, ys, ys + 0.06, zg, 0.05, F | TP | UN, 1.1);
    const n = Math.max(1, Math.round((b - a) / (o.pub ? 0.95 : 1.55))), pw = (b - a) / n;
    p.city.small(() => {
      for (let i = 0; i < n; i++) p.box(lo, a + i * pw + 0.1, a + (i + 1) * pw - 0.1, Math.max(ground(a), ground(b)) + 0.16, ys - 0.1, 0, 0.014, F | LF | RT | TP | UN, 0.92);
    });
    const yg = ys + 0.06, tr = yF0 - (o.pub ? 0.62 : 0.5);
    p.room(a + 0.025, b - 0.025, yg, yF0, zg, kind, ROOM_W, KINDS, 0, Math.round(x0 * 1.7) + i);
    for (let i = 0; i <= n; i++) {
      const xx = Math.min(b - 0.034, Math.max(a + 0.034, a + i * pw));
      p.box(body, xx - 0.035, xx + 0.035, yg, yF0, zg, 0.02, F | LF | RT);
    }
    p.box(body, a, b, tr - 0.03, tr + 0.03, zg, 0.0, F | TP | UN);
    if (o.pub) {
      // small panes over the transom
      p.city.small(() => {
        const m = n * 3;
        for (let i = 1; i < m; i++) if (i % 3) p.box(body, a + (i * pw) / 3 - 0.012, a + (i * pw) / 3 + 0.012, tr, yF0, zg, zg + 0.03, F | LF | RT);
        p.box(body, a, b, (tr + yF0) / 2 - 0.012, (tr + yF0) / 2 + 0.012, zg, zg + 0.03, F | TP | UN);
      });
    }
  }
  // the door, back in a lobby
  const zd = -0.78, dt = yF0 - 0.42;
  p.top({ m: 'dressed', t: [0.75, 0.75, 0.78] }, d0, d1, gy + 0.03, zd, 0.02, [0.95, 0.95, 0.5, 0.5]);
  p.footed(k.trim, d0, d1, foot(d0), foot(d1), gy + 0.03, 0.02, 0.8);
  p.right(body, d0, gy, yF0, zd, 0, [0.85, 0.4, 0.4, 0.8]);
  p.left(body, d1, gy, yF0, zd, 0, [0.4, 0.85, 0.8, 0.4]);
  p.under(lo, d0, d1, yF0, zd, 0, 0.35);
  p.front(body, d0 - 0.02, d1 + 0.02, gy, yF0 + 0.02, zd, 0.42); // the frame, and nothing showing round it
  door(p, d0 + 0.05, d1 - 0.05, gy + 0.03, dt, zd, body, true, o.seed);
  p.sash(d0 + 0.05, d1 - 0.05, dt + 0.06, yF0 - 0.02, zd + 0.012, col, sash(1, 1, 2), (o.seed * 3 + 11) & 4095, XMAS ? 0.8 : 0.1);
  p.box(body, d0, d1, dt, dt + 0.06, zd, zd + 0.05, F | TP | UN, 0.7);
  if (o.clear !== false) {
    const v = r();
    if (v < 0.16 && w > 3.4) awning(p, inner0 + 0.05, inner1 - 0.05, yF0 - 0.02, 0.16, pick(r, STRIPES), r() < 0.6);
    if (r() < (o.pub ? 0.8 : 0.42)) hangingSign(p, o.doorAt < 0 ? x1 - pil / 2 : x0 + pil / 2, yt + 0.28, fascia, ink, o.name, face, o.pub);
    if (o.pub) p.city.small(() => {
      for (const xx of [d0 - 0.12, d1 + 0.12]) lantern(p, xx, yF0 - 0.5, 0.12);
    });
  }
  return { x0, x1, y: gy, top: yt, door: (d0 + d1) / 2, name: o.name, pub: o.pub };
}

/** A panelled door, glazed in its top half or not. */
function door(p: Pen, x0: number, x1: number, y0: number, y1: number, z: number, s: Stuff, glazed: boolean, seed: number) {
  const w = x1 - x0, lo: Stuff = { m: s.m, t: mul(s.t, 0.7) };
  if (glazed) {
    const g0 = y0 + 0.85, g1 = y1 - 0.14;
    wall(p, s, x0, x1, y0, y1, [{ x0: x0 + 0.13, x1: x1 - 0.13, y0: g0, y1: g1 }], () => 0.72, z + 0.02);
    p.sash(x0 + 0.13, x1 - 0.13, g0, g1, z + 0.005, s.t, sash(1, 1, 2), (seed + 5) & 4095, XMAS ? 0.7 : 0.06);
    p.city.small(() => {
      p.box(lo, x0 + 0.16, x1 - 0.16, y0 + 0.16, g0 - 0.12, z + 0.02, z + 0.03, F | TP | UN | LF | RT, 0.8);
      p.box(P('#b9923e'), x0 + 0.06, x0 + 0.09, y0 + 0.86, y0 + 1.22, z + 0.02, z + 0.07, F | LF | RT);
    });
    return;
  }
  p.front(s, x0, x1, y0, y1, z + 0.02, 0.85);
  p.city.small(() => {
    const cx = (x0 + x1) / 2, pw = w / 2 - 0.16;
    for (const c of [cx - w / 4 + 0.01, cx + w / 4 - 0.01]) {
      for (const [a, b] of [[0.16, 0.72], [0.9, y1 - y0 - 0.16]]) p.box(lo, c - pw / 2, c + pw / 2, y0 + a, y0 + b, z + 0.02, z + 0.034, F | TP | UN | LF | RT, 0.95);
    }
    p.box(P('#c49a42'), cx - 0.13, cx + 0.13, y0 + 0.78, y0 + 0.84, z + 0.02, z + 0.045, F | TP | UN);
    p.box(P('#c49a42'), x1 - 0.14, x1 - 0.08, y0 + 1.02, y0 + 1.08, z + 0.02, z + 0.08, F | TP | UN | LF | RT);
  });
}

function lantern(p: Pen, x: number, y: number, z: number) {
  p.box(IRON, x - 0.015, x + 0.015, y + 0.3, y + 0.33, z, z + 0.2, LF | RT | TP | UN);
  p.box(P('#ffd9a0'), x - 0.07, x + 0.07, y, y + 0.24, z + 0.12, z + 0.26, F | LF | RT, XMAS ? 1.6 : 0.8);
  p.box(IRON, x - 0.09, x + 0.09, y + 0.24, y + 0.3, z + 0.1, z + 0.28, F | LF | RT | TP | UN);
  p.box(IRON, x - 0.08, x + 0.08, y - 0.03, y, z + 0.11, z + 0.27, F | LF | RT | UN);
}

/** Canvas out over the pavement. */
function awning(p: Pen, x0: number, x1: number, y: number, z: number, hex: string, striped: boolean) {
  const out = 1.15, drop = 0.42, a = P(hex), n = striped ? Math.max(4, Math.round((x1 - x0) / 0.36)) : 1;
  for (let i = 0; i < n; i++) {
    const xa = x0 + ((x1 - x0) * i) / n, xb = x0 + ((x1 - x0) * (i + 1)) / n, s = i % 2 ? CREAM : a;
    p.poly(s, [[xa, y - drop, z + out], [xb, y - drop, z + out], [xb, y, z], [xa, y, z]], [0.95, 0.95, 1.05, 1.05]);
    const xm = (xa + xb) / 2;
    // a scalloped valance
    p.poly(s, [[xa, y - drop - 0.17, z + out], [xm, y - drop - 0.24, z + out], [xb, y - drop - 0.17, z + out], [xb, y - drop, z + out], [xa, y - drop, z + out]]);
  }
  p.poly({ m: 'paint', t: mul(a.t, 0.6) }, [[x0, y - 0.01, z], [x1, y - 0.01, z], [x1, y - drop - 0.01, z + out], [x0, y - drop - 0.01, z + out]], 0.6);
  p.quad({ m: 'paint', t: mul(a.t, 0.6) }, [x1, y - drop - 0.18, z + out - 0.01], [x0, y - drop - 0.18, z + out - 0.01], [x0, y - drop, z + out - 0.01], [x1, y - drop, z + out - 0.01], [0, 0, -1], [[0, 0], [1, 0], [1, 1], [0, 1]], 0.6);
}

/** A name broken into at most `most` lines of about the same length, without splitting "of the" from what it belongs to. */
function stacked(name: string, most: number) {
  const words = name.replace(/\(.*?\)|,.*$| — .*$/g, '').trim().split(/\s+/), bits: string[] = [];
  for (const w of words) {
    const last = bits[bits.length - 1];
    if (last && /(^|\s)(THE|A|OF|YE|&|AND|TO|IN|ST|R|NAE|FOR)$/.test(last) && bits.length > 1 - +/^(THE|YE|A)$/.test(last)) bits[bits.length - 1] += ` ${w}`;
    else bits.push(w);
  }
  while (bits.length > most) {
    let at = 0;
    for (let i = 1; i < bits.length - 1; i++) if (bits[i].length + bits[i + 1].length < bits[at].length + bits[at + 1].length) at = i;
    bits.splice(at, 2, `${bits[at]} ${bits[at + 1]}`);
  }
  return bits;
}

/** A board on an iron bracket, end-on to the street. */
function hangingSign(p: Pen, x: number, y: number, ground: Tint, ink: number, name: string, face: Face, pub: boolean) {
  let from = 0;
  const lines = stacked(name, pub ? 3 : 2).map((t) => {
    const a = name.indexOf(t, from);
    from = a + t.length;
    return snippet(name, face, a, from);
  });
  const w = pub ? 0.78 : 0.74, h = pub ? 0.95 : 0.5, z0 = 0.16, z1 = z0 + w, t = 0.03;
  p.box(IRON, x - 0.018, x + 0.018, y + h + 0.05, y + h + 0.09, 0, z1 + 0.08, LF | RT | TP | UN | F);
  p.city.small(() => {
    p.box(IRON, x - 0.012, x + 0.012, y + h, y + h + 0.05, z0 + 0.1, z0 + 0.12, F | LF | RT);
    p.box(IRON, x - 0.012, x + 0.012, y + h, y + h + 0.05, z1 - 0.12, z1 - 0.1, F | LF | RT);
    p.poly(IRON, [[x + 0.01, y + h - 0.42, 0], [x + 0.01, y + h - 0.38, 0], [x + 0.01, y + h + 0.05, 0.4], [x + 0.01, y + h + 0.05, 0.34]]);
    p.poly(IRON, [[x - 0.01, y + h - 0.38, 0], [x - 0.01, y + h - 0.42, 0], [x - 0.01, y + h + 0.05, 0.34], [x - 0.01, y + h + 0.05, 0.4]]);
  });
  const frame: Stuff = { m: 'paint', t: mul(ground, 0.8) };
  p.box(frame, x - t, x + t, y, y + h, z0, z1, F | TP | UN | BK);
  const r = p.turned(x + t + 0.002, z1, Math.PI / 2), l = p.turned(x - t - 0.002, z0, -Math.PI / 2);
  const top = y + h, n = lines.length, pad = pub ? 0.13 : 0.05, step = (h - pad * 2) / n;
  for (const q of [r, l]) {
    q.letters(0, w, y, y + pad, 0, ground, ink, BLANK);
    q.letters(0, w, top - pad, top, 0, ground, ink, BLANK);
    lines.forEach((t, i) => board(q, 0, w, top - pad - step * (i + 1), top - pad - step * i, 0, ground, ink, t, face, n > 1 ? 0.84 : 0.56, 0.86));
    // a gilded line round the edge of a pub's
    if (pub) p.city.small(() => {
      const e = 0.045, g = 0.012, gold = P('#b98f3c');
      for (const [a, b, c, d] of [[e, w - e, y + e, y + e + g], [e, w - e, top - e - g, top - e], [e, e + g, y + e, top - e], [w - e - g, w - e, y + e, top - e]]) q.front(gold, a, b, c, d, 0.004);
    });
  }
}

/** A stone arch with a shop behind it. */
function arch(p: Pen, k: Skin, x0: number, x1: number, gy: number, y1: number, o: GroundOpts, name: string): ShopSpot {
  const { ground, r, style } = o, foot = (x: number) => ground(x) - 0.3;
  const w = x1 - x0, H = y1 - gy, rad = Math.min(w / 2, H - 2.3);
  const spring = gy + H - 0.38 - rad, xc = (x0 + x1) / 2, N = HI ? 14 : 8, d = -0.3;
  const pt = (i: number, e = 0): P2 => {
    const a = Math.PI - (Math.PI * i) / N;
    return [xc + Math.cos(a) * (w / 2 + e), spring + Math.sin(a) * (rad + e)];
  };
  for (let i = 0; i < N; i++) {
    const a = pt(i), b = pt(i + 1), a2 = pt(i, 0.24), b2 = pt(i + 1, 0.24);
    p.poly(k.trim, [[a[0], a[1], 0.035], [b[0], b[1], 0.035], [b2[0], b2[1], 0.035], [a2[0], a2[1], 0.035]], i % 2 ? 0.93 : 1.03, (q) => [q[0], q[1]]);
    // the wall above it
    const aw = pt(i, 0.05), bw = pt(i + 1, 0.05), xa = Math.max(x0, aw[0]), xb = Math.min(x1, bw[0]);
    if (xb > xa + 1e-3) p.poly(k.wall, [[xa, aw[1], 0], [xb, bw[1], 0], [xb, y1, 0], [xa, y1, 0]], [1, 1, 0.9, 0.9], (q) => [q[0], q[1]]);
    // its underside
    p.poly(k.trim, [[a[0], a[1], d], [b[0], b[1], d], [b[0], b[1], 0.035], [a[0], a[1], 0.035]], [0.42, 0.42, 0.75, 0.75]);
  }
  p.right(k.trim, x0, Math.min(foot(x0), gy), spring, d, 0, [0.9, 0.5, 0.5, 0.9]);
  p.left(k.trim, x1, Math.min(foot(x1), gy), spring, d, 0, [0.5, 0.9, 0.9, 0.5]);
  // timber front filling it: a door in the middle, glass either side, a fanlight above
  const col = paint(pick(r, style.shopPaint)), body: Stuff = { m: 'paint', t: col }, lo: Stuff = { m: 'paint', t: mul(col, 0.7) };
  const kind = roomFor(name), dw = 0.98, tr = spring + 0.02, d0 = xc - dw / 2, d1 = xc + dw / 2, fasc = 0.36;
  const face = faceOf(name, style), fc = mul(col, 0.9), ink = luma(fc) < 0.25 ? pick(r, [INK.gold, INK.cream, INK.white]) : INK.black;
  board(p, x0, x1, tr - fasc, tr, d + 0.06, fc, ink, name, face, 0.7);
  p.box(body, x0, x1, tr, tr + 0.07, d, d + 0.12, F | TP | UN);
  for (const [i, [a, b]] of [[x0, d0], [d1, x1]].entries()) {
    p.footed(body, a, b, foot(a), foot(b), gy + 0.55, d + 0.03, [0.6, 0.6, 0.9, 0.9]);
    p.room(a + 0.02, b - 0.02, gy + 0.55, tr - fasc, d, kind, ROOM_W, KINDS, 0, Math.round(x0 * 1.7) + i);
    for (const xx of [a + 0.04, b - 0.04]) p.box(body, xx - 0.04, xx + 0.04, gy + 0.55, tr - fasc, d, d + 0.07, F | LF | RT);
  }
  p.footed(k.trim, d0, d1, foot(d0), foot(d1), gy + 0.03, d + 0.03, 0.8);
  door(p, d0, d1, gy + 0.03, tr - fasc, d, body, true, o.seed + 3);
  // fanlight, with bars fanning out from the middle
  p.city.small(() => {
    for (let i = 1; i < 6; i++) {
      const a0 = Math.PI - (Math.PI * i) / 6, c = Math.cos(a0), q = Math.sin(a0), t = 0.016, yb = tr + 0.07, ex = xc + (c * w) / 2, ey = Math.max(yb + 0.05, spring + q * rad);
      p.poly(body, [[xc + q * t, yb, d + 0.03], [ex + q * t, ey - c * t, d + 0.03], [ex - q * t, ey + c * t, d + 0.03], [xc - q * t, yb, d + 0.03]]);
    }
  });
  p.sash(x0, x1, tr + 0.07, spring + rad, d + 0.005, col, sash(1, 1, 3), (o.seed * 5 + 1) & 4095, XMAS ? 0.8 : 0.05);
  void lo;
  return { x0, x1, y: gy, top: y1, door: xc, name };
}

/** The way up to the flats. */
function stairDoor(p: Pen, k: Skin, x0: number, x1: number, gy: number, y1: number, o: GroundOpts, grand: boolean, pier: (x0: number, x1: number, y?: number) => void) {
  const { ground, r } = o, foot = (x: number) => ground(x) - 0.3, xc = (x0 + x1) / 2, dw = grand ? 1.12 : 0.98, d0 = xc - dw / 2, d1 = xc + dw / 2;
  const hd = grand ? 2.35 : 2.12, fan = grand ? 0.62 : 0.42, yt = Math.min(y1 - 0.25, gy + hd + fan), d = -0.34;
  pier(x0, d0);
  pier(d1, x1);
  pier(d0, d1, yt);
  const s = P(pick(r, ['#1b2b45', '#5b1016', '#143528', '#141414', '#2f5f7a', '#7a1b1b', '#3e4146', '#254a3a']));
  p.right(k.trim, d0, foot(d0), yt, d, PROUD, [0.8, 0.5, 0.5, 0.8]);
  p.left(k.trim, d1, foot(d1), yt, d, PROUD, [0.5, 0.8, 0.8, 0.5]);
  p.under(k.trim, d0, d1, yt, d, PROUD, [0.4, 0.4, 0.7, 0.7]);
  p.footed(k.trim, d0, d1, foot(d0), foot(d1), gy + 0.05, 0.05, 0.85);
  p.top(k.trim, d0, d1, gy + 0.05, d, 0.05, 0.9);
  door(p, d0, d1, gy + 0.05, gy + hd, d, s, false, o.seed);
  p.box(s, d0, d1, gy + hd, gy + hd + 0.07, d, d + 0.08, F | TP | UN, 0.9);
  p.sash(d0, d1, gy + hd + 0.07, yt, d + 0.01, WHITE.t, sash(grand ? 5 : 3, 1, 3), (o.seed * 9 + 2) & 4095, XMAS ? 0.75 : 0.12);
  const m = 0.17;
  if (grand) {
    // columns, an entablature, two steps
    for (const x of [d0 - 0.24, d1 + 0.24]) {
      p.turn(k.trim, x, 0.2, [[0.17, gy + 0.05], [0.17, gy + 0.15], [0.135, gy + 0.2], [0.12, yt - 0.1], [0.16, yt], [0.17, yt + 0.05]], HI ? 10 : 6, [0.8, 0.95, 1, 1, 0.9, 1]);
      p.box(k.trim, x - 0.19, x + 0.19, foot(x), gy + 0.05, 0, 0.42, F | LF | RT | TP);
    }
    p.box(k.trim, d0 - 0.45, d1 + 0.45, yt + 0.05, yt + 0.3, 0, 0.4, F | LF | RT | UN);
    p.run(k.trim, [[0.4, yt + 0.3], [0.52, yt + 0.38], [0.52, yt + 0.44], [0, yt + 0.5]], d0 - 0.55, d1 + 0.55, LF | RT, [0.7, 0.95, 1.05, 1.05]);
  } else {
    p.front(k.trim, d0 - m, d0, foot(d0), yt + m, PROUD);
    p.front(k.trim, d1, d1 + m, foot(d1), yt + m, PROUD);
    p.front(k.trim, d0, d1, yt, yt + m, PROUD, [0.94, 0.94, 1.04, 1.04]);
  }
  // the buzzers
  p.city.small(() => {
    const b = d1 + m + 0.1;
    if (b + 0.13 < x1) p.box(P('#b8bcc0'), b, b + 0.13, gy + 1.25, gy + 1.62, 0, 0.03, F | LF | RT | TP | UN);
  });
}

/** A close: a low vaulted passage through the building, with its name over the way in. */
function pend(p: Pen, k: Skin, x0: number, x1: number, gy: number, y1: number, o: GroundOpts, name?: string) {
  const { ground } = o, foot = (x: number) => ground(x) - 0.3, w = x1 - x0, rad = w / 2, spring = gy + 1.75, N = 8, xc = (x0 + x1) / 2, back = -7;
  const pt = (i: number, e = 0): P2 => {
    const a = Math.PI - (Math.PI * i) / N;
    return [xc + Math.cos(a) * (rad + e), spring + Math.sin(a) * (rad + e)];
  };
  for (let i = 0; i < N; i++) {
    const a = pt(i), b = pt(i + 1), a2 = pt(i, 0.22), b2 = pt(i + 1, 0.22);
    p.poly(k.trim, [[a[0], a[1], 0.03], [b[0], b[1], 0.03], [b2[0], b2[1], 0.03], [a2[0], a2[1], 0.03]], i % 2 ? 0.92 : 1.02, (q) => [q[0], q[1]]);
    p.poly(k.wall, [[a[0], a[1], 0], [b[0], b[1], 0], [b[0], y1, 0], [a[0], y1, 0]], [0.95, 0.95, 0.9, 0.9], (q) => [q[0], q[1]]);
    p.poly(k.low, [[a[0], a[1], back], [b[0], b[1], back], [b[0], b[1], 0.03], [a[0], a[1], 0.03]], [0.05, 0.05, 0.7, 0.7]);
  }
  p.right(k.low, x0, foot(x0), spring, back, 0.03, [0.75, 0.06, 0.05, 0.75]);
  p.left(k.low, x1, foot(x1), spring, back, 0.03, [0.06, 0.75, 0.75, 0.05]);
  p.top(k.low, x0, x1, gy - 0.02, back, 0.05, [0.7, 0.7, 0.05, 0.05]);
  p.front(DARK, x0, x1, foot(x0), spring + rad, back, 0.5);
  if (name) {
    const yb = spring + rad + 0.3, l = Math.min(1.7, w + 0.6);
    p.box(P('#101214'), xc - l / 2, xc + l / 2, yb, yb + 0.3, 0, 0.05, F | LF | RT | TP | UN);
    board(p, xc - l / 2 + 0.01, xc + l / 2 - 0.01, yb + 0.01, yb + 0.29, 0.052, paint('#101214'), INK.gold, name, 'roman', 0.6, 0.9);
  }
}

/** Big timber doors, for a yard or a garage. */
function garage(p: Pen, k: Skin, x0: number, x1: number, gy: number, y1: number, o: GroundOpts, pier: (x0: number, x1: number, y?: number) => void, name?: string) {
  const { ground, r } = o, foot = (x: number) => ground(x) - 0.3, w = Math.min(3.2, x1 - x0 - 0.8), xc = (x0 + x1) / 2, a = xc - w / 2, b = xc + w / 2, yt = Math.min(gy + 2.75, y1 - 0.4), d = -0.22;
  pier(x0, a);
  pier(b, x1);
  pier(a, b, yt);
  const col = paint(pick(r, o.style.shopPaint)), s: Stuff = { m: 'paint', t: col }, lo: Stuff = { m: 'paint', t: mul(col, 0.62) };
  p.right(k.trim, a, foot(a), yt, d, 0, [0.8, 0.5, 0.5, 0.8]);
  p.left(k.trim, b, foot(b), yt, d, 0, [0.5, 0.8, 0.8, 0.5]);
  p.under(k.trim, a, b, yt, d, 0, 0.5);
  p.footed(s, a, b, foot(a), foot(b), yt, d, [0.6, 0.6, 0.95, 0.95]);
  p.front(k.trim, a - 0.2, b + 0.2, yt, yt + 0.28, PROUD);
  p.city.small(() => {
    const n = Math.round(w / 0.16);
    for (let i = 1; i < n; i++) p.box(lo, a + (w * i) / n - 0.006, a + (w * i) / n + 0.006, gy, yt, d, d + 0.006, F);
    p.box(DARK, xc - 0.012, xc + 0.012, gy - 0.05, yt, d, d + 0.01, F);
    for (const y of [gy + 0.45, yt - 0.5]) p.box(lo, a, b, y, y + 0.14, d, d + 0.03, F | TP | UN);
  });
  if (name) {
    const yb = yt + 0.42;
    if (yb + 0.42 < y1) board(p, a - 0.3, b + 0.3, yb, yb + 0.42, 0.03, paint('#e8e4d8'), INK.navy, name, faceOf(name, o.style), 0.6, 0.9);
  }
}

/** Split a frontage into shops, a stair door and so on. */
export function units(W: number, st: Style, r: Rng, kind: string, name: () => string, closeName?: string): Unit[] {
  const out: Unit[] = [], e = W > 5 ? 0.42 : 0.3;
  let a = e, b = W - e;
  const stair = (atLeft: boolean) => {
    const w = 1.5;
    if (atLeft) {
      out.push({ kind: 'stair', x0: a, x1: a + w });
      a += w + 0.12;
    } else {
      out.push({ kind: 'stair', x0: b - w, x1: b });
      b -= w + 0.12;
    }
  };
  if (closeName && b - a > 5) {
    const w = 1.45, left = r() < 0.5;
    if (left) {
      out.push({ kind: 'close', x0: a + 0.1, x1: a + 0.1 + w, name: closeName });
      a += w + 0.55;
    } else {
      out.push({ kind: 'close', x0: b - 0.1 - w, x1: b - 0.1, name: closeName });
      b -= w + 0.55;
    }
  }
  if (kind === 'garage') out.push({ kind: 'garage', x0: a, x1: Math.min(b, a + 6), name: r() < 0.5 ? name() : undefined }, ...(b - a > 8 ? [{ kind: 'windows', x0: a + 6.2, x1: b } as Unit] : []));
  else if (kind === 'blank') out.push({ kind: 'windows', x0: a, x1: b });
  else if (kind === 'house') {
    const w = 2.0, left = r() < 0.5;
    if (left) out.push({ kind: 'door', x0: a, x1: a + w }, { kind: 'windows', x0: a + w, x1: b });
    else out.push({ kind: 'windows', x0: a, x1: b - w }, { kind: 'door', x0: b - w, x1: b });
  } else {
    if (b - a > 6 && r() < 0.72) stair(r() < 0.5);
    const w = b - a, n = kind === 'pub' ? (w > 9 ? 2 : 1) : kind === 'arches' ? Math.max(1, Math.round(w / 2.9)) : Math.max(1, Math.round(w / (4.4 + r() * 1.4))), g = kind === 'arches' ? 0.55 : 0.3, u = (w - g * (n - 1)) / n;
    for (let i = 0; i < n; i++) {
      const x0 = a + i * (u + g);
      if (kind === 'arches') {
        const aw = Math.min(u, 2.7), c = x0 + u / 2;
        out.push({ kind: 'arch', x0: c - aw / 2, x1: c + aw / 2, name: name() });
      } else out.push({ kind: kind === 'pub' && i === 0 ? 'pub' : 'shop', x0, x1: x0 + u, name: name() });
    }
  }
  return out.sort((q, w) => q.x0 - w.x0);
}
