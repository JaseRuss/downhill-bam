import { clearSigns } from './Signs';
import * as THREE from 'three';
import { G } from '../ctx';
import { RAPIER } from '../core/Physics';
import { addBaked, addStatic, standing } from '../world/Batcher';
import * as Road from '../world/Road';
import { along, baseH, curvature, edge, flat, fromStreet, gaps, KERB, MARKS, Street, streetGround, STREETS, theta, toRoad, wall as wallLine } from '../world/Road';
import type { Look } from '../world/StreetMap';
import { XMAS } from '../season/Season';
import { dressShop } from '../season/Dressing';
import { ice, icicles } from '../season/Decor';
import { Parts } from '../art/Model';
import { HI } from './Front';
import { addLamp } from '../season/Lamps';
import { smokes } from '../season/Weather';
import { rng } from '../art/Textures';
import { City, P2 } from './Mesher';
import { cityMaterial } from './Skin';
import { baskets } from './Baskets';
import { closeStreets } from './Barriers';
import { Edge, land, LandInfo, LandSpec } from './Land';
import { STYLES } from './Styles';
import { boundary, WallSpec } from './Walls';

/**
 * Lines the streets: works out a plot of ground for every building along the route, at the corners
 * and up the streets that lead off it, checks none of them stands in a street or in another, then
 * builds on each.
 */
export interface Reserved {
  side: 1 | -1;
  s0: number;
  s1: number;
}
export interface TownOpts {
  from: number;
  to: number;
  reserved: Reserved[];
  /** Ground somebody else is building on, from `u0` to `u1` out from the middle of the road. */
  plots?: (Reserved & { u0: number; u1: number })[];
  /** What a stretch of the route looks like. */
  look: (s: number, side: 1 | -1) => Look;
  names?: Partial<Record<Look, readonly string[]>>;
  /** Names for closes: which one, if any, at this spot. */
  close?: (s: number, side: 1 | -1) => string | undefined;
  /** Stretches with something up against the shops, where an awning would come through it. */
  plain?: Reserved[];
  /** Particular buildings along the route, each on a plot of its own. */
  named?: (Reserved & Special)[];
  /** Particular buildings on a corner: `STREET NAME|lo` stands before its mouth, `|hi` after. */
  corners?: Record<string, Special>;
  /** A level walk over a row of shops, with the buildings behind it set back (Victoria Terrace). */
  terraces?: (Reserved & { depth: number; look: Look })[];
  /** Walls and railings where nothing's built. */
  walls?: WallSpec[];
  /** Side streets with nothing up them on one side or both: open ground. */
  bare?: readonly string[];
  /** Anything else to be built of the same stuff. */
  also?: (city: City) => void;
}
export interface Special {
  name?: string;
  kind?: string;
  floors?: number;
  wall?: 'ashlar' | 'rubble' | 'harl';
  tone?: string;
  look?: Look;
  single?: boolean;
  noAwning?: boolean;
  roof?: LandSpec['roof'];
  crown?: LandSpec['crown'];
}

/** Every footprint built, for checking (see debug.ts). */
export const PLAN: { poly: P2[]; look: string; kind: string; names?: readonly string[] }[] = [];

const _v = new THREE.Vector3();
const pt = (s: number, u: number): P2 => {
  flat(s, u, _v);
  return [_v.x, _v.z];
};
const add = (a: P2, d: P2, k: number): P2 => [a[0] + d[0] * k, a[1] + d[1] * k];
const dist = (a: P2, b: P2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Do two convex footprints overlap by more than a hand's breadth? */
function overlap(a: P2[], b: P2[], slack = 0.12) {
  for (const [p, q] of [[a, b], [b, a]]) {
    for (let i = 0; i < p.length; i++) {
      const u = p[i], v = p[(i + 1) % p.length], l = dist(u, v);
      if (l < 0.02) continue;
      const nx = -(v[1] - u[1]) / l, nz = (v[0] - u[0]) / l; // outwards
      let lo = Infinity, hi = -Infinity;
      for (const w of q) lo = Math.min(lo, (w[0] - u[0]) * nx + (w[1] - u[1]) * nz);
      for (const w of p) hi = Math.max(hi, (w[0] - u[0]) * nx + (w[1] - u[1]) * nz);
      if (lo > hi - slack) return false;
    }
  }
  return true;
}

/** Straight out from the route at s, away from it on one side. */
const out = (s: number, side: number): P2 => [-Math.cos(theta(s)) * side, Math.sin(theta(s)) * side];

const inside = (q: P2[], x: number, z: number) => {
  let on = false;
  for (let i = 0, j = q.length - 1; i < q.length; j = i++) if (q[i][1] > z !== q[j][1] > z && x < ((q[j][0] - q[i][0]) * (z - q[i][1])) / (q[j][1] - q[i][1]) + q[i][0]) on = !on;
  return on;
};

class Planner {
  taken: P2[][] = [];
  /** Would this stand in a street? */
  inStreet(poly: P2[], slack = 0.3, but?: Street) {
    const cx = poly.reduce((a, p) => a + p[0], 0) / poly.length, cz = poly.reduce((a, p) => a + p[1], 0) / poly.length;
    const bad = (x: number, z: number) => {
      const r = toRoad(x, z);
      if (r.s > Road.S_MIN + 1 && r.s < Road.S_MAX - 1 && Math.abs(r.u) < edge(r.s, r.u) - slack) return true;
      for (const st of STREETS) {
        const [t, v] = along(st, x, z);
        if (t > 0 && t < st.len && Math.abs(v) < st.w - (st === but ? slack + 0.2 : slack)) return true;
      }
      return false;
    };
    if (bad(cx, cz)) return true;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], n = Math.max(2, Math.ceil(dist(a, b) / 1.2));
      for (let j = 0; j < n; j++) if (bad(a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n)) return true;
    }
    return false;
  }
  clash(poly: P2[]) {
    return this.taken.some((q) => dist(q[0], poly[0]) < 70 && overlap(poly, q));
  }
  fits(poly: P2[], but?: Street) {
    return !this.clash(poly) && !this.inStreet(poly, 0.3, but);
  }
  take(poly: P2[]) {
    this.taken.push(poly);
  }
}

/** What the last town was built of. */
let drawn: LandInfo[] | null = null;

export function buildTown(o: TownOpts) {
  const city = new City(), plan = new Planner(), jobs: { spec: LandSpec; look: Look; s: number }[] = [];
  PLAN.length = 0;
  if (!standing()) clearSigns();
  let seed = Math.round(Math.abs(o.from)) * 3 + 1;

  for (const { side, s0, s1, u0, u1 } of o.plots ?? []) {
    const [a, b] = side > 0 ? [s1, s0] : [s0, s1], poly = [pt(a, side * u0), pt(b, side * u0), pt(b, side * u1), pt(a, side * u1)];
    plan.take(poly);
    PLAN.push({ poly, look: 'princes', kind: 'land' });
  }

  /** Height of the pavement at a spot on the route's side, or up a side street. */
  const routeGround = (x: number, z: number) => baseH(toRoad(x, z).s) + KERB;
  const streetGnd = (st: Street) => (x: number, z: number) => streetGround(st, x, z) + KERB;
  const edgeOf = (a: P2, b: P2, side: Edge['side'], g: (x: number, z: number) => number): Edge => {
    const l = dist(a, b) || 1, dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l;
    return { a, b, side, ground: (x) => g(a[0] + dx * x, a[1] + dz * x) };
  };
  // the names over the shops: whichever's furthest away from this door, though one that's out of sight
  // will do again before a new one's lettered
  const used = new Map<string, P2[]>();
  for (const q of o.named ?? []) if (q.name) { const v = flat((q.s0 + q.s1) / 2, 0); used.set(q.name, [[v.x, v.z]]); }
  const namesFor = (look: Look, n: number, edges: Edge[], far?: boolean) => {
    const list = o.names?.[look] ?? STYLES[look].names, [a, b] = [edges[0].a, edges[0].b], x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2;
    const gap = (q: string) => Math.min(999, ...(used.get(q) ?? []).map((v) => Math.hypot(v[0] - x, v[1] - z)));
    const out = list.map((q, i) => ({ q, d: gap(q), i })).sort((a, b) => Math.min(b.d, 58) - Math.min(a.d, 58) || a.d - b.d || a.i - b.i).slice(0, n).map((v) => v.q);
    if (!far) for (const q of out) used.set(q, [...(used.get(q) ?? []), [x, z]]);
    return out;
  };
  // no more names than there's room for over the shops, or they come round again too soon
  const room = (edges: Edge[]) => Math.min(5, Math.ceil(edges.filter((e) => e.side === 'front').reduce((n, e) => n + Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) / 4.4, 0)) || 1);
  const put = (edges: Edge[], look: Look, s: number, more: Partial<LandSpec> = {}) => {
    const poly = edges.map((e) => e.a);
    plan.take(poly);
    const names = more.names ?? namesFor(look, room(edges), edges, more.far);
    PLAN.push({ poly, look, kind: more.turret ? 'turret' : more.far ? 'far' : 'land', names });
    jobs.push({ spec: { edges, style: STYLES[look], seed: seed++, names, ...more }, look, s });
  };

  // ---------------------------------------------------------------- corners
  const usedV = new Map<string, number>(); // how far up each side of a street its corner building goes
  interface End {
    s: number;
    kind: 'corner' | 'open';
  }
  const corner = (st: Street, side: 1 | -1, which: 'lo' | 'hi', limit: number): number | null => {
    // where the two building lines meet
    const f = (s: number) => {
      const p = pt(s, side * edge(s, side));
      return along(st, p[0], p[1]);
    };
    let a = which === 'lo' ? st.mA : st.mB, dir = which === 'lo' ? -1 : 1;
    const vs = Math.sign(f(a)[1]) || 1;
    let lo = a, hi = a + dir * 0.6;
    for (let i = 0; i < 16; i++) {
      const m = (lo + hi) / 2;
      if (Math.abs(f(m)[1]) < st.w) lo = m;
      else hi = m;
    }
    a = (lo + hi) / 2;
    const C = pt(a, side * edge(a, side)), tc = along(st, C[0], C[1])[0], d: P2 = [st.dx, st.dz];
    const look = o.look(a + dir * 4, side), stl = STYLES[look], r = rng(Math.round(a * 13) + side * 7);
    const room = Math.abs(limit - a);
    if (room < 4) return null;
    const th = theta(a), along0: P2 = [Math.sin(th) * dir, Math.cos(th) * dir], cosA = along0[0] * d[0] + along0[1] * d[1], ang = (Math.acos(Math.max(-1, Math.min(1, cosA))) * 180) / Math.PI;
    for (const [wc, D, ds] of [[11, 10, 12], [9.5, 9.5, 10.5], [8, 9, 9.5], [7, 7.5, 8.5], [5.5, 6, 7], [4.2, 5, 6]]) {
      let w = Math.min(wc + r() * 1.5, room);
      if (room - w < 5) w = room > 14 ? room - 5.5 : room;
      const sE = a + dir * w, E = straight(a, sE, side), C1 = E.C, P = E.E;
      const n = out(sE, side);
      let G1 = add(P, n, D), S = add(C1, d, ds), tri = false;
      // where the side street's line runs across behind (a sharp corner), the plot comes to a point
      const det = d[0] * n[1] - d[1] * n[0];
      if (Math.abs(det) > 1e-3) {
        const q: P2 = [P[0] - C1[0], P[1] - C1[1]], t = (q[0] * n[1] - q[1] * n[0]) / det, h = (q[0] * d[1] - q[1] * d[0]) / det;
        if (h > 0 && h < D + 1.5 && t > 0) {
          tri = true;
          S = add(C1, d, t);
          G1 = S;
        }
      }
      const sharp = ang < 64, cut = sharp ? Math.min(2.6, 1.2 + (64 - ang) * 0.05) : ang < 78 && r() < 0.6 ? 1.6 : 0;
      const g = routeGround, gs = streetGnd(st), left = side > 0 === (which === 'lo');
      const Cr = cut ? add(C1, along0, cut) : C1, Cs = cut ? add(C1, d, cut) : C1;
      const edges: Edge[] = [];
      if (left) {
        edges.push(edgeOf(Cr, P, 'front', g), edgeOf(P, G1, w >= room - 0.01 ? 'plain' : 'party', g));
        if (!tri) edges.push(edgeOf(G1, S, 'back', gs));
        edges.push(edgeOf(S, Cs, 'front', gs));
        if (cut) edges.push(edgeOf(Cs, Cr, 'front', g));
      } else {
        edges.push(edgeOf(P, Cr, 'front', g));
        if (cut) edges.push(edgeOf(Cr, Cs, 'front', g));
        edges.push(edgeOf(Cs, S, 'front', gs));
        if (!tri) edges.push(edgeOf(S, G1, 'back', gs));
        edges.push(edgeOf(G1, P, w >= room - 0.01 ? 'plain' : 'party', g));
      }
      const poly = edges.map((e) => e.a);
      if (!plan.fits(poly, st)) continue;
      const sp = o.corners?.[`${st.name}|${which}`];
      put(edges, look, a, { ...special(sp), plates: [{ edge: 0, left, text: st.name }],
        turret: !cut && ang > 74 && ang < 112 && r() < (stl.turret ?? 0), kind: stl.ground.house && r() < 0.5 ? 'shops' : undefined, stacks: [false, false] });
      usedV.set(`${st.name}|${vs}`, tc + dist(C1, S));
      return sE;
    }
    return null;
  };

  const special = (sp?: Special): Partial<LandSpec> => (sp ? { ...(sp.name ? { names: [sp.name] } : {}), kind: sp.kind, floors: sp.floors, wall: sp.wall, tone: sp.tone, single: sp.single, noAwning: sp.noAwning, roof: sp.roof, crown: sp.crown } : {});

  /** A straight front between two points on the building line, moved back till none of it is in the street. */
  function straight(a: number, b: number, side: 1 | -1) {
    let back = 0;
    const A = pt(a, side * edge(a, side)), B = pt(b, side * edge(b, side)), n = Math.max(4, Math.ceil(Math.abs(b - a)));
    for (let i = 1; i < n; i++) {
      const q = toRoad(A[0] + ((B[0] - A[0]) * i) / n, A[1] + ((B[1] - A[1]) * i) / n);
      back = Math.max(back, edge(q.s, side) - q.u * side);
    }
    return { C: pt(a, side * (edge(a, side) + back)), E: pt(b, side * (edge(b, side) + back)), back };
  }

  // ---------------------------------------------------------------- along the route
  const terrace = (a: number, b: number, side: 1 | -1, ends: [boolean, boolean]) => {
    if (b - a < 1.2) return;
    const r = rng(Math.round(a * 7) + side * 3 + 11);
    // break it where the building line starts or stops moving, then share out each piece
    const moving = (s: number) => Math.abs(edge(s + 0.4, side) - edge(s - 0.4, side)) > 0.05;
    const cuts = [a];
    let was = moving(a + 0.5);
    for (let s = a + 0.5; s < b - 0.5; s += 0.5) {
      if (moving(s) !== was && s - cuts[cuts.length - 1] > 3 && b - s > 3) {
        cuts.push(s);
        was = moving(s);
      }
    }
    cuts.push(b);
    const marks: number[] = [];
    for (let c = 0; c < cuts.length - 1; c++) {
      const [p, q] = [cuts[c], cuts[c + 1]], L = q - p, st = STYLES[o.look((p + q) / 2, side)], ws: number[] = [];
      let sum = 0, s = p;
      while (sum < L - 0.01) {
        let w = st.width[0] + (st.width[1] - st.width[0]) * r();
        const k = curvature(s + 3) * side, R = Math.abs(k) > 1e-4 ? 1 / Math.abs(k) + (k > 0 ? 1 : -1) * edge(s, side) : 1e4;
        w = Math.min(w, Math.max(3.6, Math.sqrt(8 * (k > 0 ? 0.32 : 0.5) * Math.max(1, R))));
        if (L - sum < w * 1.45) w = L - sum;
        ws.push(w);
        sum += w;
        s += w;
      }
      let at = p;
      for (const w of ws) {
        marks.push(at);
        at += (w * L) / sum;
      }
    }
    marks.push(b);
    for (let i = 0; i < marks.length - 1; i++) {
      const s0 = marks[i], s1 = marks[i + 1], mid = (s0 + s1) / 2, look = o.look(mid, side);
      const { C, E } = straight(s0, s1, side), n0 = out(s0, side), n1 = out(s1, side);
      for (const D of [10, 8.5, 7, 5.5, 4, 2.6]) {
        const Cb = add(C, n0, D), Eb = add(E, n1, D);
        // on the inside of a tight bend the party walls run together
        if ((Eb[0] - Cb[0]) * (E[0] - C[0]) + (Eb[1] - Cb[1]) * (E[1] - C[1]) < 0.35 * dist(C, E) ** 2) continue;
        const loSide: Edge['side'] = i === 0 && ends[0] ? 'plain' : 'party', hiSide: Edge['side'] = i === marks.length - 2 && ends[1] ? 'plain' : 'party', g = routeGround;
        const edges = side > 0
          ? [edgeOf(E, C, 'front', g), edgeOf(C, Cb, loSide, g), edgeOf(Cb, Eb, 'back', g), edgeOf(Eb, E, hiSide, g)]
          : [edgeOf(C, E, 'front', g), edgeOf(E, Eb, hiSide, g), edgeOf(Eb, Cb, 'back', g), edgeOf(Cb, C, loSide, g)];
        const poly = edges.map((e) => e.a);
        if (D > 2.6 && !plan.fits(poly)) continue;
        if (D <= 2.6 && plan.inStreet(poly)) break;
        const w = s1 - s0, name = w > 7.5 ? o.close?.(mid, side) : undefined;
        put(edges, look, mid, { close: name, stacks: [true, side > 0 ? i === marks.length - 2 : i === 0], noAwning: o.plain?.some((q) => q.side === side && q.s0 < s1 && q.s1 > s0) });
        break;
      }
    }
  };

  // the particular ones first, each on the ground kept for it
  for (const q of o.named ?? []) {
    const { C, E } = straight(q.s0, q.s1, q.side), n0 = out(q.s0, q.side), n1 = out(q.s1, q.side), D = 10, g = routeGround;
    const Cb = add(C, n0, D), Eb = add(E, n1, D), look = q.look ?? o.look((q.s0 + q.s1) / 2, q.side);
    const edges = q.side > 0
      ? [edgeOf(E, C, 'front', g), edgeOf(C, Cb, 'party', g), edgeOf(Cb, Eb, 'back', g), edgeOf(Eb, E, 'party', g)]
      : [edgeOf(C, E, 'front', g), edgeOf(E, Eb, 'party', g), edgeOf(Eb, Cb, 'back', g), edgeOf(Cb, C, 'party', g)];
    put(edges, look, (q.s0 + q.s1) / 2, { ...special(q), stacks: [true, false] });
  }

  // a row of shops with a walk along the top, and the lands that open off it
  const decks: { side: number; s0: number; s1: number; y: number }[] = [];
  for (const q of o.terraces ?? []) {
    const n = Math.max(2, Math.round((q.s1 - q.s0) / 6.4)), g = routeGround, top = Math.max(baseH(q.s0), baseH(q.s1)) + KERB + 4.15;
    const S = (i: number) => q.s0 + ((q.s1 - q.s0) * i) / n;
    decks.push({ side: q.side, s0: q.s0, s1: q.s1, y: top });
    for (let i = 0; i < n; i++) {
      const s0 = S(i), s1 = S(i + 1), { C, E } = straight(s0, s1, q.side), n0 = out(s0, q.side), n1 = out(s1, q.side);
      const row = (c: P2, e: P2, D: number, gr: (x: number, z: number) => number, lo: Edge['side'], hi: Edge['side']) => {
        const cb = add(c, n0, D), eb = add(e, n1, D);
        return q.side > 0
          ? [edgeOf(e, c, 'front', gr), edgeOf(c, cb, lo, gr), edgeOf(cb, eb, 'back', gr), edgeOf(eb, e, hi, gr)]
          : [edgeOf(c, e, 'front', gr), edgeOf(e, eb, hi, gr), edgeOf(eb, cb, 'back', gr), edgeOf(cb, c, lo, gr)];
      };
      put(row(C, E, q.depth, g, i ? 'party' : 'plain', i < n - 1 ? 'party' : 'plain'), q.look, (s0 + s1) / 2, { deck: top, kind: i % 3 === 1 ? 'arches' : 'shops', noAwning: false });
      // the lands behind stand on the walk
      const up = () => top;
      put(row(add(C, n0, q.depth), add(E, n1, q.depth), 9, up, i ? 'party' : 'plain', i < n - 1 ? 'party' : 'plain'), q.look, (s0 + s1) / 2, { kind: i % 2 ? 'house' : 'shops', noAwning: true, floors: 2 + ((i * 7) % 3 === 0 ? 1 : 0), stacks: [true, i === 0] });
    }
  }

  for (const side of [1, -1] as const) {
    // stretches between the mouths and whatever's been kept clear
    const blocks: { a: number; b: number; lo?: Street; hi?: Street }[] = [];
    for (const g of gaps()) {
      if (g.side !== side) continue;
      const first = g.streets.reduce((p, q) => (q.mA < p.mA ? q : p)), last = g.streets.reduce((p, q) => (q.mB > p.mB ? q : p));
      blocks.push({ a: g.a, b: g.b, lo: first, hi: last });
    }
    for (const q of [...o.reserved, ...(o.named ?? []), ...(o.terraces ?? [])]) if (q.side === side) blocks.push({ a: q.s0, b: q.s1 });
    blocks.sort((p, q) => p.a - q.a);
    const named = (at: number) => (o.named ?? []).some((q) => q.side === side && (Math.abs(q.s0 - at) < 0.3 || Math.abs(q.s1 - at) < 0.3));
    let s = o.from, prev: (typeof blocks)[number] | null = null;
    for (const b of [...blocks, { a: o.to, b: o.to } as (typeof blocks)[number]]) {
      let a = s, z = Math.min(b.a, o.to), e0 = !named(s), e1 = !named(z);
      if (z > a) {
        // corners first: they take what they need
        if (prev?.hi) {
          const e = corner(prev.hi, side, 'hi', z);
          if (e !== null) {
            a = e;
            e0 = false;
          }
        }
        if (b.lo && z > a + 3) {
          const e = corner(b.lo, side, 'lo', a);
          if (e !== null) {
            z = e;
            e1 = false;
          }
        }
        terrace(a, z, side, [e0, e1]);
      }
      // (a mouth in the middle of a stretch that's been kept clear has no corners to build)
      if (b.b > s) prev = b;
      s = Math.max(s, b.b);
      if (s >= o.to) break;
    }
  }

  // ---------------------------------------------------------------- where two streets leave together, the wedge between them
  for (const g of gaps()) {
    if (g.streets.length < 2 || g.a > o.to) continue;
    const l = [...g.streets].sort((a, b) => a.mA - b.mA);
    for (let i = 0; i < l.length - 1; i++) wedge(l[i], l[i + 1]);
  }
  function wedge(p: Street, q: Street) {
    // p's line on the side nearest q, and q's nearest p
    const side = p.side, vp = side > 0 ? -p.w : p.w, vq = side > 0 ? q.w : -q.w; // forward is to the left of a street leaving on the right
    const P0 = fromStreet(p, 0, vp).clone(), Q0 = fromStreet(q, 0, vq).clone();
    const dp: P2 = [p.dx, p.dz], dq: P2 = [q.dx, q.dz];
    const gap = (t: number) => {
      const a = add([P0.x, P0.z], dp, t);
      // the matching point on q's line, square across
      const [tq] = along(q, a[0], a[1]);
      const b = fromStreet(q, tq, vq);
      return { a, b: [b.x, b.z] as P2, tq, w: ((b.x - a[0]) * -p.dz + (b.z - a[1]) * p.dx) * (side > 0 ? -1 : 1) };
    };
    for (let t = 4; t < Math.min(p.len, q.len) - 8; t += 0.5) {
      const m = gap(t);
      if (m.w < 4.2) continue;
      const r = toRoad(m.a[0], m.a[1]);
      if (Math.abs(r.u) < edge(r.s, r.u) + 0.3) continue;
      const far = gap(t + 12), ga = streetGnd(p), gb = streetGnd(q);
      const edges = side > 0
        ? [edgeOf(m.b, m.a, 'front', ga), edgeOf(m.a, far.a, 'front', ga), edgeOf(far.a, far.b, 'back', ga), edgeOf(far.b, m.b, 'front', gb)]
        : [edgeOf(m.a, m.b, 'front', ga), edgeOf(m.b, far.b, 'front', gb), edgeOf(far.b, far.a, 'back', ga), edgeOf(far.a, m.a, 'front', ga)];
      const poly = edges.map((e) => e.a);
      if (!plan.fits(poly)) continue;
      put(edges, p.look ?? 'oldtown', p.s, { stacks: [false, false], turret: false });
      usedV.set(`${p.name}|${Math.sign(vp)}`, t + 12);
      usedV.set(`${q.name}|${Math.sign(vq)}`, far.tq);
      return;
    }
  }

  // ---------------------------------------------------------------- up the side streets
  for (const st of STREETS) {
    if (st.mA > o.to || o.bare?.includes(st.name)) continue;
    const look = st.look ?? 'oldtown', sty = STYLES[look], g = streetGnd(st);
    for (const vs of [-1, 1] as const) {
      const r = rng(Math.round(st.s * 11) + vs * 5 + 77);
      let t = usedV.get(`${st.name}|${vs}`);
      const first = t !== undefined;
      if (t === undefined) {
        // nothing on the corner: start where the line comes clear of the route
        for (t = 2; t < st.len; t += 0.5) {
          const p = fromStreet(st, t, vs * (st.w + 0.2)), q = toRoad(p.x, p.z);
          if (Math.abs(q.u) > edge(q.s, q.u) + 1) break;
        }
      }
      let open = !first; // the first one back from the route shows its end to it
      while (t < st.len - 3) {
        let w = sty.width[0] + (sty.width[1] - sty.width[0]) * r();
        if (st.len - t < w * 1.5) w = st.len - t;
        let done = false;
        for (const D of [9, 7.5, 6, 4.5, 3]) {
          const P = (tt: number, v: number): P2 => {
            const p = fromStreet(st, tt, vs * v);
            return [p.x, p.z];
          };
          const a = P(t, st.w), b = P(t + w, st.w), a2 = P(t, st.w + D), b2 = P(t + w, st.w + D);
          // facing the street from its middle, right of travel reads from far to near
          const end: Edge['side'] = 'party', near: Edge['side'] = open ? 'front' : 'party';
          const edges = vs > 0
            ? [edgeOf(b, a, 'front', g), edgeOf(a, a2, near, g), edgeOf(a2, b2, 'back', g), edgeOf(b2, b, end, g)]
            : [edgeOf(a, b, 'front', g), edgeOf(b, b2, end, g), edgeOf(b2, a2, 'back', g), edgeOf(a2, a, near, g)];
          if (!plan.fits(edges.map((e) => e.a), st)) continue;
          open = false;
          put(edges, look, st.s, { stacks: [true, false], far: t > 40 && !st.end, noAwning: t > 30 });
          done = true;
          break;
        }
        t += done ? w : 1.5;
      }
    }
    if (st.end !== 'open') {
      // a building across the far end, so the view up the street stops at something
      const W = st.w + 7, a = fromStreet(st, st.len + 0.4, -W).clone(), b = fromStreet(st, st.len + 0.4, W).clone(), D = 9;
      const A: P2 = [a.x, a.z], B: P2 = [b.x, b.z], d: P2 = [st.dx, st.dz];
      const n = 2, gx = g;
      for (let i = 0; i < n; i++) {
        const p = add(A, [(B[0] - A[0]) / n, (B[1] - A[1]) / n], i), q = add(A, [(B[0] - A[0]) / n, (B[1] - A[1]) / n], i + 1);
        const edges = [edgeOf(p, q, 'front', gx), edgeOf(q, add(q, d, D), 'party', gx), edgeOf(add(q, d, D), add(p, d, D), 'back', gx), edgeOf(add(p, d, D), p, 'party', gx)];
        if (plan.clash(edges.map((e) => e.a)) || plan.inStreet(edges.map((e) => e.a), 0.3)) continue;
        put(edges, look, st.s, { far: true, stacks: [true, i === 0] });
      }
    }
  }

  // ---------------------------------------------------------------- build
  // a party wall nobody's built against, or only a wee thing well off from it, gets windows like any other
  const built = (x: number, z: number) => plan.taken.some((q) => Math.abs(q[0][0] - x) < 60 && Math.abs(q[0][1] - z) < 60 && inside(q, x, z));
  for (const { spec } of jobs) for (const e of spec.edges) {
    const l = dist(e.a, e.b);
    if (e.side !== 'party' || l < 4) continue;
    const nx = -(e.b[1] - e.a[1]) / l, nz = (e.b[0] - e.a[0]) / l;
    let open = 0;
    for (const t of [0.15, 0.5, 0.85]) if (![0.6, 2].some((d) => built(e.a[0] + (e.b[0] - e.a[0]) * t + nx * d, e.a[1] + (e.b[1] - e.a[1]) * t + nz * d))) open++;
    if (open >= 2) e.side = 'plain';
  }
  // (the same course again has the same houses)
  const last = standing() ? drawn : null, infos: LandInfo[] = [];
  for (const [i, { spec, s }] of jobs.entries()) {
    const info = last?.[i] ?? land(city, spec);
    infos.push(info);
    if (XMAS) festoon(info, spec, s);
    else if (!spec.far && !last) for (const { pen, spot } of info.shops) if (spot.pub && spot.x1 - spot.x0 > 3) addStatic(baskets(pen, spot, spec.seed + Math.round(spot.x0)));
  }
  drawn = infos;
  closeStreets(city, o.from, o.to);
  for (const w of o.walls ?? []) boundary(city, w);
  o.also?.(city);
  const { meshes, tris } = standing() ? { meshes: [], tris: 0 } : city.build(cityMaterial);
  addBaked(meshes);
  return { lands: infos.length, tris, meshes: meshes.length, decks };
}

/** Greenery and lights on the shops, light from their windows on the pavement, smoke from the odd chimney. */
function festoon(info: LandInfo, spec: LandSpec, s: number) {
  if (!spec.far && HI && !standing()) for (const { pen, w, y, z } of info.eaves) {
    const seed = spec.seed + Math.round(w * 7);
    if (seed % 4 === 0 || w < 2) continue;
    // ice along the drip edge, as long as the wall it's on and no longer
    const g = new THREE.Group(), p = new Parts();
    g.position.copy(pen.world(w / 2, y, z));
    g.rotation.y = Math.atan2(-pen.nz, pen.nx);
    p.add(icicles(w - 0.3, 0.7, seed), ice());
    p.build(g);
    for (const m of g.children) m.userData.near = 110;
    addStatic(g);
  }
  for (const { pen, spot, y1 } of info.shops) {
    if (spec.far) continue;
    const w = spot.x1 - spot.x0, xc = (spot.x0 + spot.x1) / 2, g = new THREE.Group();
    // Dressing.ts lays things out with the shop's face looking along +x and z running along it
    g.position.copy(pen.world(xc, spot.y, 0));
    g.rotation.y = Math.atan2(-pen.nz, pen.nx);
    g.updateMatrixWorld(true);
    dressShop(g, { X: 0.12, f: 1, y: 0, w, door: xc - spot.door, x0: spot.x0 - xc, x1: spot.x1 - xc, y0: y1 - spot.y }, spec.seed + Math.round(xc));
    addStatic(g);
    for (const k of w > 5 ? [-0.25, 0.25] : [0]) addLamp(pen.world(xc + k * w, spot.y + 1.9, 1.3), 0xffbe68, 1.1, 6.5, true);
  }
  if (info.smoke && spec.seed % 3 === 0) smokes(new THREE.Vector3(...info.smoke));
  void s;
}

// ------------------------------------------------------------------ what you can't drive through
/**
 * One continuous, slippery rail along each side: the building line, and across the mouths of the
 * shut streets a gentle curve behind the barriers. Glancing blows slide along it instead of catching.
 */
export function rails(from: number, to: number, sides: (1 | -1)[] = [1, -1], line = wallLine) {
  const body = G.physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed()), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (const side of sides) {
    const at = (s: number) => flat(s, side * line(s, side), new THREE.Vector3());
    let s = from, A = at(from);
    while (s < to - 0.01) {
      // short pieces where the line bends, longer where it's straight
      let step = 3;
      const bend = (d: number) => {
        const B = at(Math.min(to, s + d)), M = at(Math.min(to, s + d / 2));
        return Math.hypot((A.x + B.x) / 2 - M.x, (A.z + B.z) / 2 - M.z);
      };
      while (step > 0.75 && bend(step) > 0.012) step /= 2;
      const s2 = Math.min(to, s + step), B = at(s2), dx = B.x - A.x, dz = B.z - A.z, l = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz), n = right(yaw, side);
      q.setFromAxisAngle(up, yaw);
      G.physics.world.createCollider(
        RAPIER.ColliderDesc.cuboid(0.4, 4, l / 2 + 0.05).setTranslation((A.x + B.x) / 2 + n.x * 0.4, (baseH(s) + baseH(s2)) / 2 + 3, (A.z + B.z) / 2 + n.z * 0.4)
          .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }).setFriction(0).setRestitution(0.05),
        body,
      );
      s = s2;
      A = B;
    }
  }
}
const right = (yaw: number, side: number) => new THREE.Vector3(-Math.cos(yaw) * side, 0, Math.sin(yaw) * side);

export { MARKS };
