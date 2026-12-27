import type { Crown } from './Obscura';
import { City, F, LF, P2, P3, Pen, RT, Stuff, TP, UN, BK } from './Mesher';
import {
  aerial, board, cantedBay, cornice, dormer, downpipe, flip, gablet, groundFloor, gutter, HI, Hood, Levels, Opening, paneCode, quoins, railings, sash, ShopSpot, skew, Skin, stack, stringCourse, turret, units, upper, UpperOpts, wall, dress,
} from './Front';
import { INK } from './Signs';
import { HARLS, LEAD, mul, paint, pick, Rng, STONES, Style, tint, WHITE, weigh, within } from './Styles';
import { rng } from '../art/Textures';

/** A whole building: a footprint, what's on each side of it, and a roof. */
export type Side = 'front' | 'party' | 'back' | 'plain';
export interface Edge {
  /** Ends of this wall on the ground (world x, z), left to right as seen from outside. */
  a: P2;
  b: P2;
  side: Side;
  /** Height of the ground along it. */
  ground: (x: number) => number;
  /** Something is built hard up against it, to this height. */
  next?: number;
}
export interface LandSpec {
  /** Round the building, in order, the main front first. */
  edges: Edge[];
  style: Style;
  seed: number;
  /** Shop names to use, in order. */
  names?: string[];
  close?: string;
  /** Put a stack on the party wall at the right-hand end (and the left). */
  stacks?: [boolean, boolean];
  floors?: number;
  turret?: boolean;
  /** For streets seen only from afar: no shops worth naming. */
  far?: boolean;
  kind?: string;
  wall?: 'ashlar' | 'rubble' | 'harl';
  tone?: string;
  noAwning?: boolean;
  /** One shop the whole way across. */
  single?: boolean;
  roof?: 'along' | 'gablets' | 'gable' | 'mansard' | 'flat' | 'modern' | 'terrace';
  /** Something of its own on top instead of a roof; says how high it comes. */
  crown?: Crown;
  /** The height its roof has to come to: a walk along the top of a row of shops. */
  deck?: number;
  /** Street name plates: on which wall, and at which end of it. */
  plates?: { edge: number; left: boolean; text: string }[];
}
export interface LandInfo {
  shops: { pen: Pen; spot: ShopSpot; W: number; top: number; y1: number }[];
  top: number;
  y1: number;
  /** The cornices and eaves that ice might hang from: the wall they're on, its length, and the height and reach of the drip edge. */
  eaves: { pen: Pen; w: number; y: number; z: number }[];
  /** Where smoke might come from. */
  smoke?: [number, number, number];
  poly: P2[];
}

const len = (a: P2, b: P2) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** Move the sides of a convex footprint in by so much each. */
export function inset(poly: P2[], d: number[]): P2[] {
  const n = poly.length, L = poly.map((p, i) => {
    const q = poly[(i + 1) % n], l = len(p, q) || 1, ax = (q[0] - p[0]) / l, az = (q[1] - p[1]) / l;
    // outwards is (-az, ax)
    return { x: p[0] + az * d[i], z: p[1] - ax * d[i], ax, az };
  });
  return L.map((b, i) => {
    const a = L[(i + n - 1) % n], det = a.ax * b.az - a.az * b.ax;
    if (Math.abs(det) < 1e-4) return [b.x, b.z];
    const t = ((b.x - a.x) * b.az - (b.z - a.z) * b.ax) / det;
    return [a.x + a.ax * t, a.z + a.az * t];
  });
}

export function skinFor(st: Style, r: Rng, o: { wall?: string; tone?: string } = {}): Skin {
  const w = (o.wall as 'ashlar') ?? weigh(r, st.wall), age = 0.86 + r() * 0.24;
  const stoneHex = o.tone && w !== 'harl' ? o.tone : STONES[weigh(r, st.stone)];
  const harl = o.tone && w === 'harl' ? o.tone : HARLS[weigh(r, st.harl ?? { white: 1, buff: 1 })];
  const wallS: Stuff = w === 'harl' ? { m: 'harl', t: mul(tint('harl', harl), age) } : { m: w, t: mul(tint(w, stoneHex), age) };
  const trimT = mul(tint('dressed', stoneHex), age * (w === 'rubble' ? 1.16 : 1.1));
  const roofM = st.roofing === 'pantile' && r() < 0.62 ? 'pantile' : 'slate';
  const f = r();
  const joinery = f < 0.72 ? WHITE.t : f < 0.86 ? paint('#d8d2c0') : f < 0.93 ? paint('#20342b') : paint('#23272b');
  return {
    wall: wallS, trim: { m: 'dressed', t: trimT }, low: { m: w === 'harl' ? 'rubble' : w, t: mul(tint(w === 'harl' ? 'rubble' : w, stoneHex), age * 0.88) },
    slates: { m: roofM, t: mul([1, 1, 1], roofM === 'pantile' ? 0.8 + r() * 0.5 : 0.85 + r() * 0.4) }, frame: joinery, joinery: { m: 'paint', t: joinery }, margin: w === 'ashlar' ? (r() < 0.6 ? 0.14 : 0) : 0.17,
  };
}

export function land(city: City, spec: LandSpec): LandInfo {
  const { edges, style: st, seed } = spec, r = rng(seed * 7919 + 13), k = skinFor(st, r, spec);
  const n = edges.length, poly = edges.map((e) => e.a);
  const cx = poly.reduce((s, p) => s + p[0], 0) / n, cz = poly.reduce((s, p) => s + p[1], 0) / n;
  city.at(cx, cz);
  const W = edges.map((e) => len(e.a, e.b));
  const pens = edges.map((e, i) => {
    const p = new Pen(city), l = W[i] || 1;
    p.du = Math.floor(r() * 40) * 0.37;
    return p.face(e.a[0], e.a[1], (e.b[0] - e.a[0]) / l, (e.b[1] - e.a[1]) / l);
  });
  // levels, from the highest ground along the fronts
  let gmax = -Infinity, gmin = Infinity;
  edges.forEach((e, i) => {
    if (e.side !== 'front') return;
    for (const x of [0, W[i] / 2, W[i]]) {
      gmax = Math.max(gmax, e.ground(x));
      gmin = Math.min(gmin, e.ground(x));
    }
  });
  const gf = within(r, st.gf), foot = Math.max(edges[0].ground(0), edges[0].ground(W[0]), gmax - 0.9);
  let nf = spec.floors ?? Math.round(within(r, st.floors)), fh = within(r, st.fh), y1 = foot + gf;
  if (spec.deck !== undefined) {
    // as many floors as fit under the walk, and a taller shop if none does
    const room = spec.deck - 0.24 - y1;
    nf = room > 2.3 ? Math.round(room / 3) || 1 : 0;
    if (nf) fh = room / nf;
    else y1 = spec.deck - 0.24;
  }
  const yf: number[] = [];
  let y = y1 + 0.06;
  for (let i = 0; i < nf; i++) {
    yf.push(y);
    y += fh * (i === 0 && nf > 2 ? 1.06 : i === nf - 1 && nf > 2 ? 0.92 : 1);
  }
  const lv: Levels = { y1, yf, top: y + 0.18 };
  const code = paneCode(r, st), winH = within(r, st.winH), winW = within(r, st.win);
  let roof: NonNullable<LandSpec['roof']> = weigh(r, st.roof);
  if (spec.roof) roof = spec.roof;
  const quad = n === 4 && edges[1].side !== 'front' && edges[3].side !== 'front';
  if (spec.deck !== undefined || spec.crown) roof = 'terrace';
  if (!quad && (roof === 'along' || roof === 'gable' || roof === 'gablets')) roof = 'mansard';
  if (roof === 'gable' && (W[0] > 8.6 || W[0] < 4.5)) roof = W[0] > 6 ? 'gablets' : 'along';
  if (roof === 'gablets' && W[0] < 4.5) roof = 'along';
  const modern = roof === 'modern';
  const kind = spec.kind ?? weigh(r, st.ground), hasStrings = !modern && r() < st.strings, hasQuoins = !modern && r() < st.quoins && k.wall.m !== 'ashlar', hoods = pick(r, ['none', 'none', 'cornice', 'drip'] as Hood[]);
  const useBays = !modern && r() < st.bays, bal = !modern && r() < st.balcony;
  const corn = roof === 'along' || roof === 'gablets' || roof === 'gable' ? (r() < 0.75 ? st.cornice : 'eaves') : st.cornice === 'eaves' ? 'plain' : st.cornice;
  const info: LandInfo = { shops: [], eaves: [], top: lv.top, y1, poly };
  let nm = 0;
  const name = () => (spec.names?.length ? spec.names[nm++ % spec.names.length] : pick(r, st.names.length ? st.names : ['SHOP']));
  let ov = 0.2;

  edges.forEach((e, i) => {
    const p = pens[i], w = W[i];
    if (w < 0.05) return;
    if (e.side === 'front') {
      const small = w < 3.4, us = small ? (w > 2.2 && kind !== 'garage' && kind !== 'house' ? [{ kind: 'shop' as const, x0: 0.2, x1: w - 0.2, name: name() }] : []) : spec.single && i === 0 ? [{ kind: kind === 'pub' ? 'pub' as const : 'shop' as const, x0: 0.5, x1: w - 0.5, name: name() }] : units(w, st, r, spec.far ? 'blank' : kind, name, i === 0 ? spec.close : undefined);
      const spots: ShopSpot[] = [];
      groundFloor(p, k, w, y1, { units: us, ground: e.ground, style: st, r, seed: seed * 13 + i * 5, code, shops: spots, clear: !spec.noAwning && !spec.far });
      for (const s of spots) info.shops.push({ pen: p, spot: s, W: w, top: lv.top, y1 });
      if (modern) modernFront(p, k, w, lv, r, seed + i);
      else {
        const nb = small ? 1 : Math.max(1, Math.round(w / within(r, st.bay))), bw = w / nb;
        // bays in pairs, or one in the middle
        const canted = new Set<number>();
        if (useBays && !small && bw > 2.35 && nb >= 2) for (let b = r() < 0.5 ? 0 : 1; b < nb; b += 2) canted.add(b);
        const o: UpperOpts = {
          bays: nb, code, seed: seed * 3 + i, winH, winW: Math.min(winW, small ? w - 1 : 9), strings: hasStrings, skip: canted.size ? (b) => canted.has(b) : undefined,
          hood: (f) => (small ? 'none' : f === 0 ? hoods : 'none'), balcony: bal && !small ? (b, f) => f === 0 && !canted.has(b) : undefined, blind: 0.03,
        };
        upper(p, k, st, w, lv, o);
        for (const b of canted) cantedBay(p, k, st, (b + 0.5) * bw, lv, nf, { code, seed: seed * 5 + b, winH: winH, roof: roof === 'along' ? 'slate' : 'parapet', wide: Math.min(1.34, bw - 1.75) });
        stringCourse(p, k, 0, w, y1, 0, 0.1);
        if (hasQuoins) {
          quoins(p, k, 0, 1, y1 + 0.1, lv.top);
          quoins(p, k, w, -1, y1 + 0.1, lv.top);
        }
      }
      if (!modern && roof !== 'terrace' && !(roof === 'gable' && i === 0)) {
        const out = cornice(p, k, corn, 0, w, lv.top);
        ov = Math.max(ov, out);
        if (out > 0.2) info.eaves.push({ pen: p, w, y: lv.top - (out > 0.4 ? 0.22 : 0.08), z: out - 0.04 });
      }
      if (i === 0 && !modern && roof !== 'terrace') downpipe(p, r() < 0.5 ? 0.14 : w - 0.14, Math.min(e.ground(0), e.ground(w)) - 0.1, lv.top - 0.2);
    } else if (e.side === 'back') {
      const yb = Math.min(e.ground(0), e.ground(w)) - 1;
      upper(p, { ...k, wall: k.low }, st, w, { ...lv, yf: [y1 - gf + 0.6, ...yf] }, { code, seed: seed * 11 + i, winH: Math.min(winH, 1.6), winW: Math.min(winW, 1.05), bare: true, y0: yb, blind: 0.3, bays: Math.max(1, Math.round(w / 3.2)), shade: 0.9 });
    } else if (e.side === 'plain') {
      // a gable nobody has built against: harled or bare, with a window or two
      const yb = Math.min(e.ground(0), e.ground(w)) - 0.6;
      upper(p, { ...k, wall: k.wall.m === 'ashlar' ? k.low : k.wall }, st, w, { ...lv, yf }, { code, seed: seed * 11 + i, winH: Math.min(winH, 1.5), winW: 0.9, y0: yb, blind: 0.3, bays: Math.max(1, Math.round(w / 3.4)), shade: 0.95 });
    } else {
      const yb = Math.min(e.ground(0), e.ground(w), e.next ?? Infinity) - 1;
      p.front(k.low, 0, w, yb, lv.top, 0, [0.7, 0.7, 0.9, 0.9]);
    }
  });

  for (const q of spec.plates ?? []) {
    const p = pens[q.edge], w = Math.min(2.6, 0.34 + q.text.length * 0.135), h = 0.3, x = q.left ? 0.35 : W[q.edge] - 0.35 - w, yp = y1 + 0.24;
    p.box({ m: 'paint', t: paint('#0c0d0e') }, x, x + w, yp, yp + h, 0, 0.035, LF | RT | TP);
    board(p, x, x + w, yp, yp + h, 0.035, paint('#0c0d0e'), INK.white, q.text, 'condensed', 0.66, 0.9);
  }

  if (spec.crown) info.top = spec.crown(city, pens, k, W, edges.map((e) => e.side !== 'party'), poly, lv.top);
  else if (roof === 'terrace') {
    // flagged, with a railing along the edge
    const w = new Pen(city).face(0, 0, 1, 0);
    w.poly({ m: 'ashlar', t: mul(tint('ashlar', STONES.grey), 1.0) }, poly.map(([x, z]) => [x, lv.top, z] as P3), 0.96);
    edges.forEach((e, i) => {
      if (e.side !== 'front' && e.side !== 'plain') return;
      const p = pens[i];
      p.run(k.trim, [[0, lv.top - 0.2], [0.07, lv.top - 0.14], [0.1, lv.top - 0.12], [0.1, lv.top], [0.04, lv.top + 0.05], [-0.3, lv.top + 0.05], [-0.3, lv.top]], 0, W[i], LF | RT, [0.7, 0.9, 0.95, 1, 1.05, 1.05, 0.9]);
      railings(p, 0.05, W[i] - 0.02, lv.top + 0.05, lv.top + 0.05, -0.12, 1.05);
    });
    info.top = lv.top;
  } else if (quad && (roof === 'along' || roof === 'gablets' || roof === 'gable')) gabled(pens, k, st, edges, W, lv, r, { roof, ov, code, winH, seed, info, stacks: spec.stacks ?? [true, false] });
  else ringed(city, pens, k, st, edges, W, lv, r, { roof, ov, code, seed, info });

  if (spec.turret) {
    // where the main front meets the side street
    const i = edges[1].side === 'front' ? 0 : edges[n - 1].side === 'front' ? n - 1 : -1;
    if (i >= 0) {
      const p = pens[i], q = pens[(i + 1) % n], x = W[i] - 0.25, turn = Math.atan2(p.nx * q.ax + p.nz * q.az, p.ax * q.ax + p.az * q.az);
      turret(p, k, x, -0.25, yf[0] + 0.2, lv, { r: 1.28, code: sash(1, 1), seed: seed * 17, winH: Math.min(winH, 1.9), facing: -turn / 2, floors: [0, nf], cone: 3.3 + r() });
    }
  }
  return info;
}

/** Slates between two gables, the ridge running along the street (or, for 'gable', back from it). */
function gabled(pens: Pen[], k: Skin, st: Style, edges: Edge[], W: number[], lv: Levels, r: Rng, o: { roof: string; ov: number; code: number; winH: number; seed: number; info: LandInfo; stacks: [boolean, boolean] }) {
  const p = pens[0], w = W[0], ye = lv.top;
  const loc = (q: P2) => p.local(q[0], q[1]);
  const [brx, brz] = loc(edges[1].b), [blx, blz] = loc(edges[3].a), D = Math.min(-brz, -blz);
  const crow = r() < st.crow, pitch = o.roof === 'gable' ? 1.12 : Math.min(1.1, 0.82 + r() * 0.2);
  const T = 0.34;
  if (o.roof === 'gable') {
    // the whole front is a gable
    const rise = (w / 2) * pitch, xc = w / 2, ya = ye + rise;
    const holes: Opening[] = [], two = w > 6.4, ww = 0.92, wh = Math.min(o.winH * 0.85, rise * 0.42);
    for (const x of two ? [xc - 0.95, xc + 0.95] : [xc]) holes.push({ x0: x - ww / 2, x1: x + ww / 2, y0: ye + 0.42, y1: ye + 0.42 + wh, code: o.code, seed: o.seed * 19 + x * 3 });
    const ys = ye + 0.42 + wh + 0.3, half = (w / 2) * (1 - (ys - ye) / rise), x0 = xc - half, x1 = xc + half;
    // a square piece holding the windows, and the rest of the gable round it
    wall(p, k.wall, x0, x1, ye, ys, holes, () => 0.97);
    for (const h of holes) dress(p, k, h);
    p.poly(k.wall, [[0, ye, 0], [x0, ye, 0], [x0, ys, 0]], 0.94);
    p.poly(k.wall, [[x1, ye, 0], [w, ye, 0], [x1, ys, 0]], 0.94);
    if (ya - ys > 1.7) {
      const s = 0.24, y0 = ys + 0.35;
      wall(p, k.wall, xc - 0.45, xc + 0.45, ys, ys + 1.1, [{ x0: xc - s, x1: xc + s, y0, y1: y0 + 0.5 }], () => 0.94);
      dress(p, { ...k, margin: 0.1 }, { x0: xc - s, x1: xc + s, y0, y1: y0 + 0.5, code: sash(1, 1, 1), seed: o.seed });
      p.poly(k.wall, [[x0, ys, 0], [xc - 0.45, ys, 0], [xc - 0.45, ys + 1.1, 0], [xc - 0.45, ye + rise * (1 - 0.45 / (w / 2)), 0]], 0.92);
      p.poly(k.wall, [[xc + 0.45, ys, 0], [x1, ys, 0], [xc + 0.45, ye + rise * (1 - 0.45 / (w / 2)), 0], [xc + 0.45, ys + 1.1, 0]], 0.92);
      p.poly(k.wall, [[xc - 0.45, ys + 1.1, 0], [xc + 0.45, ys + 1.1, 0], [xc + 0.45, ye + rise * (1 - 0.45 / (w / 2)), 0], [xc, ya, 0], [xc - 0.45, ye + rise * (1 - 0.45 / (w / 2)), 0]], 0.9);
    } else p.poly(k.wall, [[x0, ys, 0], [x1, ys, 0], [xc, ya, 0]], 0.92);
    stringCourse(p, k, 0, w, ye, 0, 0.06);
    skew(p, k, -0.05, ye - 0.02, xc, ya, 0.04, 0.36, crow || r() < 0.4);
    skew(p, k, w + 0.05, ye - 0.02, xc, ya, 0.04, 0.36, crow || r() < 0.4);
    const f: P3 = [xc, ya, -0.1], g: P3 = [(brx + blx) / 2, ya, (brz + blz) / 2];
    p.poly(k.slates, [[blx - 0.05, ye - 0.05, blz], [-0.05, ye - 0.05, -0.1], f, g]);
    p.poly(k.slates, [[w + 0.05, ye - 0.05, -0.1], [brx + 0.05, ye - 0.05, brz], g, f]);
    // the gable at the back
    p.poly(k.low, [[brx, ye, brz], [blx, ye, blz], [g[0], ya, g[2]]]);
    stack(p, k, xc, -1.0 - r() * 0.6, ya - 1.0, ya + 1.5, 1.35 + r() * 0.5, 0.72, 3 + Math.floor(r() * 2), o.seed);
    if (r() < 0.4) stack(p, k, g[0], g[2] + 0.7, ya - 0.9, ya + 1.4, 1.5, 0.72, 4, o.seed + 3);
    o.info.smoke = [p.wx(xc, -1.2), ya + 2.2, p.wz(xc, -1.2)];
    if (r() < 0.45) aerial(p, xc + 0.3, -1.2, ya + 1.6, o.seed);
    return;
  }
  const half = D / 2, rise = half * pitch, yr = ye + rise + 0.06, ov = o.ov;
  const rl: P3 = [blx / 2, yr, blz / 2], rr: P3 = [(w + brx) / 2, yr, brz / 2];
  const yov = ye + 0.06 - ov * pitch * 0.35; // the slates kick out a little over the wallhead
  // front slope: a sprocket over the cornice, then up to the ridge
  p.poly(k.slates, [[0, yov, ov + 0.06], [w, yov, ov + 0.06], [w, ye + 0.06, 0], [0, ye + 0.06, 0]]);
  p.poly(k.slates, [[0, ye + 0.06, 0], [w, ye + 0.06, 0], rr, rl]);
  gutter(p, 0, w, yov - 0.1, ov + 0.02);
  // back slope
  p.poly(k.slates, [[brx, ye - 0.05, brz - 0.2], [blx, ye - 0.05, blz - 0.2], rl, rr]);
  // ridge
  if (HI) {
    const y = yr + 0.05;
    p.poly(LEAD, [[rl[0], yr - 0.06, rl[2] + 0.13], [rr[0], yr - 0.06, rr[2] + 0.13], [rr[0], y, rr[2]], [rl[0], y, rl[2]]]);
    p.poly(LEAD, [[rr[0], yr - 0.06, rr[2] - 0.13], [rl[0], yr - 0.06, rl[2] - 0.13], [rl[0], y, rl[2]], [rr[0], y, rr[2]]]);
  }
  // gable walls, seen wherever next door is lower, with a coped or stepped skew on each
  p.poly(k.low, [[0, ye - 0.01, 0], [0, ye + 0.06, 0], rl, [blx, ye - 0.05, blz]], 0.9);
  p.poly(k.low, flip([w, ye - 0.01, 0], [w, ye + 0.06, 0], rr, [brx, ye - 0.05, brz]), 0.9);
  for (const [px, ridge, back, pen] of [[0, rl, [blx, blz], pens[3]], [w, rr, [brx, brz], pens[1]]] as const) {
    // in the plane of the party wall
    const lx = (x: number, z: number) => {
      const q = pen.local(p.wx(x, z), p.wz(x, z));
      return q[0];
    };
    const a = lx(px, ov * 0.6), m = lx(ridge[0], ridge[2]), b = lx(back[0], back[1]);
    skew(pen, k, a, ye + 0.02, m, yr + 0.1, 0.0, T, crow);
    skew(pen, k, b, ye - 0.04, m, yr + 0.1, 0.0, T, false);
  }
  // chimneys on the party walls
  const cans = 4 + Math.floor(r() * 5), cd = 1.2 + cans * 0.22;
  const put = (x: number, z: number, i: number) => {
    const h = 1.5 + r() * 0.8;
    stack(p, k, x, z, yr - 1.3, yr + h, 0.74, cd, cans, o.seed + i);
    if (r() < 0.42) aerial(p, x, z + (r() - 0.5) * cd, yr + h + 0.15, o.seed + i);
    o.info.smoke = [p.wx(x, z), yr + h + 0.9, p.wz(x, z)];
  };
  if (o.stacks[0]) put(rr[0] - 0.37, rr[2], 1);
  if (o.stacks[1]) put(rl[0] + 0.37, rl[2], 2);
  if (w > 10.5 && r() < 0.6) put(w / 2 + (r() - 0.5) * 2, (rl[2] + rr[2]) / 2, 3);
  // things standing on the front slope
  const nb = Math.max(1, Math.round(w / ((st.bay[0] + st.bay[1]) / 2))), bw = w / nb;
  if (o.roof === 'gablets') {
    const two = nb >= 4 || (nb === 3 && r() < 0.5), xs = two ? [bw * 0.5 + (nb > 4 ? bw : 0), w - bw * 0.5 - (nb > 4 ? bw : 0)] : [bw * (Math.floor(nb / 2) + 0.5)], gw = Math.min(2.7, two ? bw * 1.05 : 3.0);
    for (const x of xs) gablet(p, k, x, gw, ye + 0.02, (gw / 2) * 1.15, { code: o.code, seed: o.seed * 23 + x, winH: o.winH, crow: crow || r() < 0.5, pitch, zs: 0, ye: ye + 0.06, chimney: r() < 0.2 });
    if (!two && nb >= 5) for (const b of [0, nb - 1]) dormer(p, k, (b + 0.5) * bw, ye + 0.06, 0, pitch, o.seed + b, 'piend', o.code);
  } else if (r() < st.dormers && rise > 2.6) {
    const kd = pick(r, ['piend', 'piend', 'gable', 'lead'] as const), every = nb > 3 ? 1 + Math.floor(r() * 2) : 1;
    for (let b = 0; b < nb; b += every) dormer(p, k, (b + 0.5) * bw, ye + 0.06, 0, pitch, o.seed * 29 + b, kd, o.code);
  } else if (r() < 0.6) {
    // rooflights
    for (let b = 0; b < nb; b++) {
      if (r() < 0.5) continue;
      const x = (b + 0.5) * bw, z0 = -1.4, z1 = -2.3, y = (z: number) => ye + 0.06 - z * ((rise) / half) + 0.05;
      p.poly({ m: 'paint', t: paint('#2a3138') }, [[x - 0.36, y(z0), z0], [x + 0.36, y(z0), z0], [x + 0.36, y(z1), z1], [x - 0.36, y(z1), z1]]);
    }
  }
}

/** Slopes in from every street, up to a flat: mansards, piended corners, and flat roofs behind a parapet. */
function ringed(city: City, pens: Pen[], k: Skin, st: Style, edges: Edge[], W: number[], lv: Levels, r: Rng, o: { roof: string; ov: number; code: number; seed: number; info: LandInfo }) {
  const n = edges.length, poly = edges.map((e) => e.a), ye = lv.top;
  const w = new Pen(city).face(0, 0, 1, 0);
  w.du = pens[0].du;
  const flatRoof = o.roof === 'flat' || o.roof === 'modern';
  if (flatRoof) {
    // a parapet, a flat, and whatever's been put up there since
    const hp = o.roof === 'modern' ? 0.55 : 0.85;
    edges.forEach((e, i) => {
      const p = pens[i], s = e.side === 'front' ? k.trim : k.low;
      p.box(s, 0, W[i], ye, ye + hp, -0.28, 0, F | TP | BK, 0.97);
      if (e.side === 'front') p.run(k.trim, [[0, ye + hp - 0.14], [0.06, ye + hp - 0.1], [0.06, ye + hp], [-0.3, ye + hp + 0.04]], 0, W[i], LF | RT, [0.8, 0.95, 1.05, 1.05]);
    });
    w.poly(LEAD, poly.map(([x, z]) => [x, ye + 0.12, z] as P3), 0.62);
    const p = pens[0], D = Math.min(9, Math.abs(p.local(...edges[1].b)[1]));
    // a stair-head with its door, some plant behind louvres, a duct or two, and a rail to stop you falling off
    const bw = Math.min(3.2, W[0] * 0.3), x = W[0] * (0.2 + r() * 0.3), z1 = -D * 0.42, z0 = -D * 0.42 - 2.6, grey: Stuff = { m: 'paint', t: paint('#878d90') }, harl: Stuff = o.roof === 'modern' ? { m: 'paint', t: paint('#a3a49f') } : k.low;
    p.box(harl, x, x + bw, ye, ye + 2.25, z0, z1, F | LF | RT | BK, 0.85);
    p.box(LEAD, x - 0.14, x + bw + 0.14, ye + 2.25, ye + 2.4, z0 - 0.14, z1 + 0.14, F | LF | RT | TP | BK | UN, 0.95);
    city.small(() => {
      p.box(grey, x + 0.35, x + 1.2, ye + 0.15, ye + 2.0, z1, z1 + 0.04, F | LF | RT | TP, 0.7);
      const px = x + bw + 1.0, pw = Math.min(3.0, W[0] - px - 1.2);
      if (pw > 1.2) {
        for (let q = 0; q < 6; q++) p.box(grey, px, px + pw, ye + 0.3 + q * 0.24, ye + 0.46 + q * 0.24, z1 - 1.7, z1 - 0.2, F | LF | RT | BK | TP, 1 - q * 0.02);
        p.box(grey, px + 0.05, px + pw - 0.05, ye + 0.1, ye + 1.7, z1 - 1.6, z1 - 0.3, F | LF | RT | BK, 0.35);
        for (let q = 0; q < Math.floor(pw / 1.2); q++) p.turn(grey, px + 0.6 + q * 1.2, z1 - 0.95, [[0.46, ye + 1.64], [0.46, ye + 1.86], [0.36, ye + 1.86], [0.34, ye + 1.72], [0.01, ye + 1.72]], 10, [0.8, 1, 1, 0.4, 0.3]);
      }
      p.turn(grey, x - 0.6, z1 - 1, [[0.16, ye], [0.16, ye + 1.1], [0.3, ye + 1.15], [0.3, ye + 1.24], [0.02, ye + 1.4]], 8);
    });
    if (o.roof === 'flat') for (const e of [0.3, W[0] - 1.1]) if (r() < 0.8) stack(p, k, e + 0.4, -D * 0.5, ye, ye + 2.6, 0.74, 2.2, 6, o.seed + e);
    o.info.top = ye + hp;
    return;
  }
  const inn = edges.map((e) => (e.side === 'party' ? 0 : 1)), steep = 2.1, run = 1.25, up = run * steep;
  const eaves = inset(poly, inn.map((v) => -v * (o.ov + 0.04))), a = inset(poly, inn.map((v) => v * 0.05)), b = inset(poly, inn.map((v) => v * run));
  const c = inset(poly, inn.map((v) => v * (run + 1.5)));
  const y0 = ye + 0.05, y1 = y0 + up, y2 = y1 + 0.62;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    if (edges[i].side === 'party') {
      // the wall next door, up to the line of the roof
      const q: P3[] = [[poly[i][0], ye - 0.01, poly[i][1]], [poly[j][0], ye - 0.01, poly[j][1]], [b[j][0], y1, b[j][1]], [c[j][0], y2, c[j][1]], [c[i][0], y2, c[i][1]], [b[i][0], y1, b[i][1]]];
      w.poly(k.low, q, 0.88);
      continue;
    }
    w.poly(LEAD, [[eaves[i][0], ye + 0.05, eaves[i][1]], [eaves[j][0], ye + 0.05, eaves[j][1]], [a[j][0], y0 + 0.02, a[j][1]], [a[i][0], y0 + 0.02, a[i][1]]]);
    w.poly(k.slates, [[a[i][0], y0, a[i][1]], [a[j][0], y0, a[j][1]], [b[j][0], y1, b[j][1]], [b[i][0], y1, b[i][1]]]);
    w.poly(k.slates, [[b[i][0], y1, b[i][1]], [b[j][0], y1, b[j][1]], [c[j][0], y2, c[j][1]], [c[i][0], y2, c[i][1]]]);
    // dormers up the steep part
    if (edges[i].side === 'front' && W[i] > 3.4) {
      const nb = Math.max(1, Math.round(W[i] / ((st.bay[0] + st.bay[1]) / 2))), bw = W[i] / nb, kd = pick(r, ['piend', 'lead', 'gable', 'canted'] as const);
      const first = r() < 0.3 && nb > 3 ? 1 : 0;
      for (let q = first; q < nb; q += nb > 5 && kd === 'canted' ? 2 : 1) {
        const x = (q + 0.5) * bw;
        if (x < 1.5 || x > W[i] - 1.5) continue;
        dormer(pens[i], k, x, y0, -0.05, steep, o.seed * 31 + q + i * 9, kd, o.code, 0.12);
      }
    }
  }
  w.poly(LEAD, c.map(([x, z]) => [x, y2, z] as P3));
  // stacks on the party walls and somewhere in the middle
  edges.forEach((e, i) => {
    if (e.side !== 'party' && !(e.side === 'back' && r() < 0.5)) return;
    const q = pens[i], cans = 5 + Math.floor(r() * 4), h = y2 + 1.3 + r() * 0.8;
    stack(q, k, W[i] * 0.5, -0.4, y1 - 0.6, h, 1.1 + cans * 0.22, 0.74, cans, o.seed + i);
    if (r() < 0.4) aerial(q, W[i] * 0.5, -0.4, h + 0.1, o.seed + i);
    o.info.smoke = [q.wx(W[i] * 0.5, -0.4), h + 0.7, q.wz(W[i] * 0.5, -0.4)];
  });
  o.info.top = y2;
}

/** Concrete or stone fins with big plain windows between: what the 1960s and since have put up. */
function modernFront(p: Pen, k: Skin, W: number, lv: Levels, r: Rng, seed: number) {
  const nb = Math.max(2, Math.round(W / (1.7 + r() * 1.6))), bw = W / nb, band = 0.62 + r() * 0.4, fin = r() < 0.6 ? 0.16 : 0.05;
  const dark: Skin = { ...k, margin: 0, frame: paint(pick(r, ['#2a2e33', '#3b3f42', '#8b9094', '#1b1c1e'])) };
  const holes: Opening[] = [], n = lv.yf.length;
  for (let f = 0; f < n; f++) {
    const y0 = lv.yf[f] + band * 0.6, y1 = (f + 1 < n ? lv.yf[f + 1] : lv.top) - band * 0.4;
    for (let b = 0; b < nb; b++) holes.push({ x0: b * bw + 0.14, x1: (b + 1) * bw - 0.14, y0, y1, code: sash(1 + (bw > 2.2 ? 1 : 0), 1, 1), seed: seed * 37 + f * 11 + b, bare: true, deep: 0.26 });
  }
  wall(p, k.wall, 0, W, lv.y1, lv.top, holes, (x, y) => 0.92 + 0.06 * Math.sin(x * 3 + y));
  for (const h of holes) dress(p, dark, h);
  for (let b = 0; b <= nb; b++) {
    const x = Math.min(W - 0.07, Math.max(0.07, b * bw));
    p.box(k.trim, x - 0.07, x + 0.07, lv.y1 + 0.2, lv.top, 0, fin, F | LF | RT | TP);
  }
  p.box(k.trim, 0, W, lv.y1 - 0.12, lv.y1 + 0.2, 0, 0.12, F | LF | RT | TP, 0.96);
}
