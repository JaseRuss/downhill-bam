import * as THREE from 'three';
import { Bay, LONG, longStreets, longZones, RM_BAYS, RM_STREETS, SideStreet, Surf, surfaceAt, crossingsOf, paintAt } from './StreetMap';

/**
 * The course in "road space": s = distance along the street (metres), u = sideways offset
 * (positive = right when looking along the course). The centre line is a sampled path so the
 * course can wind through Edinburgh: the Royal Mile is a gentle S-bend, the long course takes the
 * diversion down Victoria Street, through the Grassmarket, up to Princes Street and down Leith Walk.
 * The map itself (stretches, widths, side streets) is in StreetMap.ts.
 */
export type CourseId = 'royalmile' | 'diversion';

/** Carriageway half width and distance to the building line, where a stretch doesn't say otherwise. */
export const HALF_ROAD = 4.6;
export const HALF_STREET = 7.6;
/** How far the pavement stands above the road, how far the road falls from its crown to the kerb. */
export const KERB = 0.1;
export const CROWN = 0.05;
/** The kerb is a short ramp to anything rolling over it. */
export const RAMP = 0.35;
export const BAY_T = 8;

export let COURSE: CourseId = 'royalmile';
/** 1 = Royal Mile, 2 = to the Grassmarket, 3 = to Princes Street, 4 = Leith Walk and the sea. */
export let TIER = 1;
export let S_MIN = -52;
export let S_MAX = 660;
export let START_S = -14;
export let FINISH_S = 590;
/** The ground is worked out between these. */
export const U_MIN = -16;
export const U_MAX = 24;
/** Engines start here (Infinity = never). */
export let ENGINE_S = Infinity;
/** The cheeky downhill nudge for stalled vehicles stops here. */
export let ASSIST_END = 600;
/** Building lines / guide rails run between these. */
export let WALL_S0 = -4;
export let WALL_S1 = 570;
/** Height of the Firth of Forth (only on the full course). */
export let SEA_Y = -1000;
/** From here on, the ground right of the sea wall drops into the Forth. */
export let SEA_S0 = Infinity;
export let BAYS: Bay[] = RM_BAYS;
/** Named places along the course (start of each stretch). */
export const MARKS: Record<string, number> = {};
export type { Bay, SideStreet, Surf };

/** Building line on the north (right) side of the Grassmarket, across its pedestrian square. */
export const GRASSMARKET_R = 21;

/** Where the long course leaves the Royal Mile (the George IV Bridge junction). */
export const JOIN_S = 112;

function smooth(e0: number, e1: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

// ------------------------------------------------------------------ widths
/** A width along the street: a run of values, eased from one to the next. */
interface Step {
  s: number;
  v: number;
  t: number;
}
let stepsL: Step[] = [], stepsR: Step[] = [], stepsW: Step[] = [];

function eased(steps: Step[], from: number, s: number) {
  let v = from, prev = from;
  for (const k of steps) {
    if (s <= k.s - k.t / 2) break;
    v += (k.v - prev) * smooth(k.s - k.t / 2, k.s + k.t / 2, s);
    prev = k.v;
  }
  return v;
}

function bay(side: 1 | -1, s: number, v: number) {
  for (const b of BAYS) {
    if (b.side !== side || s <= b.s0 || s >= b.s1) continue;
    return v + (b.w - v) * smooth(0, BAY_T, Math.min(s - b.s0, b.s1 - s));
  }
  return v;
}

/** Distance from the centre line to the building line on the right (+u) side. */
export const edgeR = (s: number) => bay(1, s, eased(stepsR, HALF_STREET, s));
/** Distance from the centre line to the building line on the left (-u) side. */
export const edgeL = (s: number) => bay(-1, s, eased(stepsL, HALF_STREET, s));
export const edge = (s: number, side: number) => (side > 0 ? edgeR(s) : edgeL(s));
/** Half the width of the carriageway: the kerbs are at u = +/- this. */
export const halfRoad = (s: number) => eased(stepsW, HALF_ROAD, s);
/** The middle of the pavement on one side. */
export const pavement = (s: number, side: number) => (side * (halfRoad(s) + edge(s, side))) / 2;
/** What the carriageway is laid with. */
export const surface = (s: number): Surf => surfaceAt(COURSE === 'royalmile' ? null : MARKS, s);
/** What's painted on it (see `PAINT`), then how far it is to the nearest crossing and which side of that this is. */
export function painted(s: number): [number, number, number] {
  const m = COURSE === 'royalmile' ? null : MARKS;
  let d = 60, before = 0;
  for (const c of crossingsOf(m)) if (Math.abs(s - c) < d) { d = Math.abs(s - c); before = s < c ? 1 : 0; }
  return [paintAt(m, s), d, before];
}

// ------------------------------------------------------------------ the Royal Mile profile
function rmGrade(s: number) {
  if (s < -11) return 0.0; // Castle Esplanade (flat)
  if (s < 4) return 0.09 * smooth(-11, 0, s); // gentle roll-off from the launch pad
  if (s > 600) return 0.008; // palace forecourt
  const g = 0.078 + 0.032 * Math.sin(s / 47) + 0.014 * Math.sin(s / 13 + 2);
  return g * (1 - smooth(585, 600, s)) + 0.008 * smooth(585, 600, s);
}

function rmCx(s: number) {
  const k = smooth(0, 70, s) * (1 - smooth(545, 595, s));
  return k * (6 * Math.sin(s / 95) + 3.2 * Math.sin(s / 41 + 1));
}

// ------------------------------------------------------------------ sampled tables
const TS = 0.25;
let N = 0;
let PX = new Float32Array(0);
let PZ = new Float32Array(0);
let TH = new Float32Array(0);
let HB = new Float32Array(0);
let GR = new Float32Array(0);

/** Rebuild the road for a course. Must run before anything is placed. */
export function setCourse(course: CourseId, tier: number) {
  COURSE = course;
  TIER = tier;
  for (const k of Object.keys(MARKS)) delete MARKS[k];
  S_MIN = -52;
  START_S = -14;
  stepsL = [];
  stepsR = [];
  stepsW = [];
  if (course === 'royalmile') {
    S_MAX = 660;
    FINISH_S = 590;
    ENGINE_S = Infinity;
    ASSIST_END = 600;
    WALL_S0 = -4;
    WALL_S1 = 570;
    SEA_Y = -1000;
    SEA_S0 = Infinity;
    BAYS = RM_BAYS;
    stepsW = [{ s: 592, v: 13.4, t: 12 }]; // the palace forecourt
  } else {
    // the stretch marks along the path
    let s = JOIN_S;
    for (const k of LONG) {
      if (k.name) MARKS[k.name] = s;
      s += k.len;
    }
    MARKS.end = s;
    MARKS.westbow = MARKS.bow;
    BAYS = [];
    ENGINE_S = MARKS.grassmarket + 10;
    ASSIST_END = ENGINE_S;
    WALL_S0 = -4;
    SEA_Y = -1000;
    SEA_S0 = Infinity;
    if (tier <= 2) FINISH_S = MARKS.westport - 2;
    else if (tier === 3) FINISH_S = MARKS.eastend - 6;
    else FINISH_S = MARKS.end - 1;
    S_MAX = tier >= 4 ? MARKS.end + 0.5 : FINISH_S + 40;
    WALL_S1 = S_MAX - (tier >= 4 ? 14 : 0);
    for (const z of longZones(MARKS)) {
      const t = z.t ?? BAY_T;
      if (z.l !== undefined) stepsL.push({ s: z.s0, v: z.l, t });
      if (z.r !== undefined) stepsR.push({ s: z.s0, v: z.r, t });
      if (z.hw !== undefined) stepsW.push({ s: z.s0, v: z.hw, t });
    }
  }
  STREETS = [];
  buildTables();
  buildHash();
  if (course === 'diversion' && tier >= 4) {
    SEA_Y = baseH(MARKS.end) - 5.5;
    SEA_S0 = MARKS.starbank + 6;
  }
  buildStreets();
}

function gradeAt(s: number) {
  if (COURSE === 'royalmile' || s < JOIN_S - 6) return rmGrade(s);
  // blend between the stretches over a few metres
  let s0 = JOIN_S, prev = rmGrade(JOIN_S - 6), g = s < JOIN_S + 6 ? rmGrade(Math.min(s, JOIN_S)) : prev;
  for (const k of LONG) {
    if (s < s0 - 6) break;
    g = g + (k.grade - g) * smooth(s0 - 6, s0 + 6, s);
    prev = k.grade;
    s0 += k.len;
  }
  return g;
}

function buildTables() {
  N = Math.ceil((S_MAX - S_MIN) / TS) + 2;
  PX = new Float32Array(N);
  PZ = new Float32Array(N);
  TH = new Float32Array(N);
  HB = new Float32Array(N);
  GR = new Float32Array(N);
  // the bends of the long course, eased in and out so the kerbs and building lines have no kinks
  const J = Math.round((JOIN_S - S_MIN) / TS);
  const K = new Float32Array(N + 80);
  if (COURSE !== 'royalmile') {
    const raw = new Float32Array(N + 80);
    let q = 0;
    for (const k of LONG) {
      const a = Math.round(q / TS), b = Math.round((q + k.len) / TS);
      for (let i = a; i < b && J + i < raw.length; i++) raw[J + i] = (k.turn * Math.PI) / 180 / k.len;
      q += k.len;
    }
    const W = 18; // 4.5 m either way
    let sum = 0;
    const w: number[] = [];
    for (let k = -W; k <= W; k++) sum += w[k + W] = 0.5 + 0.5 * Math.cos((k / (W + 1)) * Math.PI);
    for (let i = 0; i < K.length; i++) {
      let v = 0;
      for (let k = -W; k <= W; k++) v += (raw[i + k] ?? 0) * w[k + W];
      K[i] = v / sum;
    }
  }
  let h = 52;
  let x = 0, z = 0, th = 0;
  const j0 = J - 18;
  for (let i = 0; i < N; i++) {
    const s = S_MIN + i * TS;
    if (COURSE === 'royalmile' || i <= j0) {
      x = rmCx(s);
      z = s;
      th = Math.atan(rmCx(s + 0.5) - rmCx(s - 0.5));
    } else {
      const k = K[i];
      th += k * TS;
      x += Math.sin(th - k * TS * 0.5) * TS;
      z += Math.cos(th - k * TS * 0.5) * TS;
    }
    PX[i] = x;
    PZ[i] = z;
    TH[i] = th;
    HB[i] = h;
    const g = gradeAt(s + TS * 0.5);
    GR[i] = g;
    h -= g * TS;
  }
}

function lerpTable(t: Float32Array, s: number) {
  const f = (s - S_MIN) / TS;
  const i = Math.max(0, Math.min(N - 2, Math.floor(f)));
  const k = Math.min(1, Math.max(0, f - i));
  // past the ends: extrapolate along the heading so things placed just off the end still work
  return t[i] * (1 - k) + t[i + 1] * k;
}

export function grade(s: number) {
  return lerpTable(GR, s);
}

export function baseH(s: number) {
  if (s > S_MAX) return lerpTable(HB, S_MAX) - grade(S_MAX) * (s - S_MAX);
  return lerpTable(HB, s);
}

export function theta(s: number) {
  return lerpTable(TH, s);
}

function centre(s: number, out: { x: number; z: number }) {
  const sc = Math.max(S_MIN, Math.min(S_MAX, s));
  out.x = lerpTable(PX, sc);
  out.z = lerpTable(PZ, sc);
  const extra = s - sc;
  if (extra !== 0) {
    const t = theta(sc);
    out.x += Math.sin(t) * extra;
    out.z += Math.cos(t) * extra;
  }
  return out;
}

// ------------------------------------------------------------------ side streets
/** A side street laid out on the ground. */
export interface Street extends SideStreet {
  /** Its centre line: a point on it (level with the route's centre line) and the way it runs. */
  ox: number;
  oz: number;
  dx: number;
  dz: number;
  yaw: number;
  /** The gap it leaves in the route's building line. */
  mA: number;
  mB: number;
  /** Height of the route where it joins, and how far along the street that is. */
  h0: number;
  t0: number;
}
export let STREETS: Street[] = [];
/** Runs of the building line that are open, side by side mouths taken together. */
let GAPS: { side: number; a: number; b: number; streets: Street[] }[] = [];
const BUCKET = 8;
let near = new Map<number, Street[]>();

function buildStreets() {
  near = new Map();
  GAPS = [];
  const list = COURSE === 'royalmile' ? RM_STREETS : longStreets(MARKS, JOIN_S);
  const p = { x: 0, z: 0 };
  for (const d of list) {
    if (d.s > S_MAX - 8) continue;
    const at = d.ref ?? d.s, th = theta(at);
    centre(at, p);
    const yaw = th - (d.side * d.ang * Math.PI) / 180;
    const st: Street = {
      ...d, yaw, dx: Math.sin(yaw), dz: Math.cos(yaw), h0: baseH(d.s), t0: 0, mA: Infinity, mB: -Infinity,
      ox: p.x + Math.sin(th) * (d.s - at), oz: p.z + Math.cos(th) * (d.s - at),
    };
    // where its building lines cut the route's
    for (let s = Math.max(S_MIN, d.s - 70); s < Math.min(S_MAX, d.s + 90); s += 0.25) {
      centre(s, p);
      const t = theta(s), e = d.side * edge(s, d.side);
      const [a, v] = along(st, p.x - e * Math.cos(t), p.z + e * Math.sin(t));
      if (a > 0 && a < st.len && Math.abs(v) < st.w) {
        st.mA = Math.min(st.mA, s);
        st.mB = Math.max(st.mB, s);
      }
    }
    if (st.mB < st.mA) continue;
    // where its own centre line crosses the building line
    for (let t = 0; t < st.len; t += 0.25) {
      const r = toRoad(st.ox + st.dx * t, st.oz + st.dz * t);
      if (r.u * d.side >= edge(r.s, d.side)) {
        st.t0 = t;
        st.h0 = baseH(r.s);
        break;
      }
    }
    STREETS.push(st);
    for (let b = Math.floor((st.mA - 14) / BUCKET); b <= Math.floor((st.mB + 14) / BUCKET); b++) {
      const l = near.get(b);
      if (l) l.push(st);
      else near.set(b, [st]);
    }
  }
  for (const side of [-1, 1]) {
    for (const st of STREETS.filter((x) => x.side === side).sort((a, b) => a.mA - b.mA)) {
      const last = GAPS[GAPS.length - 1];
      if (last && last.side === side && st.mA < last.b + 1.2) {
        last.b = Math.max(last.b, st.mB);
        last.streets.push(st);
      } else GAPS.push({ side, a: st.mA, b: st.mB, streets: [st] });
    }
  }
}

/** World x/z in a side street's own terms: how far along it, how far to the right of its centre line. */
export function along(st: Street, x: number, z: number): [number, number] {
  const x0 = x - st.ox, z0 = z - st.oz;
  return [x0 * st.dx + z0 * st.dz, -x0 * st.dz + z0 * st.dx];
}
/** A side street's (t, v) back in the world. */
export function fromStreet(st: Street, t: number, v: number, out = new THREE.Vector3()) {
  return out.set(st.ox + st.dx * t - st.dz * v, 0, st.oz + st.dz * t + st.dx * v);
}
export const gaps = () => GAPS;
/** Is this bit of the building line the mouth of a side street? */
export const inMouth = (s: number, side: number, pad = 0) => GAPS.some((g) => g.side === side && s > g.a - pad && s < g.b + pad);

/**
 * The line you can't cross: the fronts of the buildings and, over the mouth of each shut street, a
 * barrier that leaves the building line at a tangent, sweeps back a little and rejoins it at one.
 */
export function wall(s: number, side: number) {
  let e = edge(s, side);
  for (const g of GAPS) {
    if (g.side !== side || s <= g.a || s >= g.b) continue;
    const w = g.b - g.a, k = Math.sin((Math.PI * (s - g.a)) / w);
    e += Math.min(2.2, w * 0.085) * k * k;
  }
  return e;
}

/** Two kerb lines meeting, with the corner rounded off to radius r. */
const join = (a: number, b: number, r: number) => Math.max(r, Math.min(a, b)) - Math.hypot(Math.max(r - a, 0), Math.max(r - b, 0));

/** Distance from a side street's kerb, in the open. */
export function streetKerb(st: Street, x: number, z: number) {
  const [t, v] = along(st, x, z);
  return Math.max(Math.abs(v) - st.hw, -t);
}

const _k = { x: 0, z: 0 };
/** Distance to the nearest kerb: negative on the carriageway, positive on the pavement. */
export function kerbAt(s: number, u: number) {
  let d = Math.abs(u) - halfRoad(s);
  const l = near.get(Math.floor(s / BUCKET));
  if (l && Math.abs(u) > 0.5) {
    const t = theta(s);
    centre(s, _k);
    const x = _k.x - u * Math.cos(t), z = _k.z + u * Math.sin(t);
    for (const st of l) if (st.side * u > 0) d = join(d, streetKerb(st, x, z), st.r ?? 4);
  }
  return d;
}

/** Kerb distance anywhere on the ground, side streets included. */
export function kerbWorld(x: number, z: number) {
  const r = toRoad(x, z);
  let d = Math.abs(r.u) - halfRoad(r.s);
  for (const st of STREETS) {
    if ((x - st.ox) ** 2 + (z - st.oz) ** 2 > (st.len + 30) ** 2) continue;
    d = join(d, streetKerb(st, x, z), st.r ?? 4);
  }
  return d;
}

/** Height of the ground over the line of the street, `d` from the kerb. */
export function profile(d: number, hw: number, ramp = RAMP) {
  if (d >= ramp) return KERB;
  if (d > 0) return -CROWN + (KERB + CROWN) * (d / ramp); // easy to mount
  const k = 1 - Math.min(1, -d / hw);
  return -CROWN * k * k;
}

/** The height a side street has got to, `t` along it. */
export const streetBase = (st: Street, t: number) => st.h0 - (st.grade ?? 0) * (t - st.t0);

/** Height of the ground at a point beyond the building line, in the mouth of a side street or up it (without its kerbs). */
export function streetGround(st: Street, x: number, z: number, r = toRoad(x, z)) {
  const [t] = along(st, x, z);
  const out = r.u * st.side - edge(r.s, st.side);
  const k = Math.abs(r.u) > 60 ? 1 : smooth(0, 13, out);
  return baseH(r.s) * (1 - k) + streetBase(st, t) * k;
}

/** The side street this spot is in, if it's beyond the building line. */
function streetNear(s: number, u: number, x: number, z: number) {
  let best: Street | null = null, bd = 2.5;
  for (const st of near.get(Math.floor(s / BUCKET)) ?? []) {
    if (st.side * u <= 0) continue;
    const v = Math.abs(along(st, x, z)[1]) - st.w;
    if (v < bd) {
      bd = v;
      best = st;
    }
  }
  return best;
}

/** Is this out over the water, past the sea wall? */
export const overSea = (s: number, u: number) => s > SEA_S0 && u > edgeR(s) + 0.4;

/** Height of the ground before its camber and kerbs. */
export function groundBase(s: number, u: number) {
  if (overSea(s, u)) return SEA_Y - 3;
  if (Math.abs(u) > edge(s, u)) {
    const t = theta(s);
    centre(s, _k);
    const x = _k.x - u * Math.cos(t), z = _k.z + u * Math.sin(t);
    const st = streetNear(s, u, x, z);
    if (st) return streetGround(st, x, z, { s, u });
  }
  return baseH(s);
}

export function H(s: number, u: number) {
  return groundBase(s, u) + (overSea(s, u) ? 0 : profile(kerbAt(s, u), halfRoad(s)));
}

/** Curvature at s (radians per metre, + = bending left). */
export function curvature(s: number) {
  return theta(s + 0.5) - theta(s - 0.5);
}

const _c = { x: 0, z: 0 };

/** Road coords → world x and z. */
export function flat(s: number, u: number, out = new THREE.Vector3()) {
  const t = theta(s);
  centre(s, _c);
  return out.set(_c.x - u * Math.cos(t), 0, _c.z + u * Math.sin(t));
}

/** Road coords → world position. y is added on top of the ground height. */
export function toWorld(s: number, u: number, y = 0, out = new THREE.Vector3()) {
  const t = theta(s);
  centre(s, _c);
  return out.set(_c.x - u * Math.cos(t), H(s, u) + y, _c.z + u * Math.sin(t));
}

/** Road coords → world position at an absolute height. */
export function toWorldAbs(s: number, u: number, y: number, out = new THREE.Vector3()) {
  toWorld(s, u, 0, out);
  out.y = y;
  return out;
}

// ------------------------------------------------------------------ world → road lookup
const CELL = 8;
const REACH = 34; // a query this close to the centre line always finds a candidate
let hash = new Map<number, number[]>();
const key = (cx: number, cz: number) => (cx + 4096) * 8192 + (cz + 4096);

function buildHash() {
  hash = new Map();
  const r = Math.ceil(REACH / CELL);
  for (let i = 0; i < N; i += 4) {
    const cx = Math.floor(PX[i] / CELL), cz = Math.floor(PZ[i] / CELL);
    for (let a = -r; a <= r; a++) {
      for (let b = -r; b <= r; b++) {
        const k = key(cx + a, cz + b);
        let l = hash.get(k);
        if (!l) hash.set(k, (l = []));
        l.push(i);
      }
    }
  }
}

/** World x/z → road coords (nearest point on the centre line). */
export function toRoad(x: number, z: number) {
  const list = hash.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
  let best = -1, bd = Infinity;
  if (list) {
    for (const i of list) {
      const dx = x - PX[i], dz = z - PZ[i];
      const d = dx * dx + dz * dz;
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
  } else {
    for (let i = 0; i < N; i += 16) {
      const dx = x - PX[i], dz = z - PZ[i];
      const d = dx * dx + dz * dz;
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
  }
  let s = S_MIN + best * TS;
  // slide along the heading to the foot of the perpendicular (twice for curves)
  for (let k = 0; k < 2; k++) {
    centre(s, _c);
    const t = theta(s);
    s += (x - _c.x) * Math.sin(t) + (z - _c.z) * Math.cos(t);
  }
  centre(s, _c);
  const t = theta(s);
  const u = -(x - _c.x) * Math.cos(t) + (z - _c.z) * Math.sin(t);
  return { s, u };
}

/** Unit forward (along the course) vector at s. */
export function forward(s: number, out = new THREE.Vector3()) {
  const t = theta(s);
  return out.set(Math.sin(t), 0, Math.cos(t));
}

/** Unit right vector (when looking along the course) at s. */
export function right(s: number, out = new THREE.Vector3()) {
  const t = theta(s);
  return out.set(-Math.cos(t), 0, Math.sin(t));
}

/**
 * Group placed at (s,u) on the ground and rotated to the street. Children use local coords where
 * +Z = along the course, -X = right (+u). Use L(u, y, ds) to build child positions.
 */
export function roadGroup(s: number, u: number, y = 0) {
  const g = new THREE.Group();
  toWorld(s, u, y, g.position);
  g.rotation.y = theta(s);
  return g;
}

/** Local vector inside a roadGroup: u to the right, y up, ds along. */
export function L(u: number, y: number, ds: number) {
  return new THREE.Vector3(-u, y, ds);
}

export { smooth };

setCourse('royalmile', 1);
