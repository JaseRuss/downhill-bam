import { FarMesh, Kind, Look, type P2 } from '../city/FarCity';
import { mason } from '../city/Mason';
import { landAt } from '../world/Country';
import { COURSE } from '../world/Road';
import spots from './skyline.json';

/**
 * The buildings that make Edinburgh's skyline, put up by hand where the survey says they stand
 * (skyline.json, from tools/land/marks.py). Each is drawn in real metres about its own middle: e along
 * its long side, n to the left of that, heights from the ground.
 */
type Spot = [z: number, x: number, turn: number, k: number];
type Tools = ReturnType<typeof mason>;

export function buildSkyline(M: FarMesh) {
  const all = (spots as unknown as Record<string, Record<string, Spot>>)[COURSE] ?? {};
  for (const [name, make] of Object.entries(MAKE)) {
    const s = all[name];
    if (!s) continue;
    M.place({ e: 0, n: 0, h: 0, z: s[0], x: s[1], y: landAt(s[1], s[0]), turn: s[2], kh: s[3], kv: s[3] * 1.12 });
    M.at(0, 0);
    make(M);
  }
  M.place(null);
}

const start = (M: FarMesh, look: Look, tone = 0.35, seed = 0.31) => {
  M.look = look;
  M.tone = tone;
  M.seed = seed;
  return mason(M, look, tone, seed);
};
const sq = (e: number, n: number, w: number, d = w): P2[] => [[e - w / 2, n - d / 2], [e + w / 2, n - d / 2], [e + w / 2, n + d / 2], [e - w / 2, n + d / 2]];
const ORT: P2[] = [[1, 0], [0, 1], [-1, 0], [0, -1]];

/** A church tower: stepped buttresses at the corners, belfry openings, a parapet and pinnacles, and whatever goes on top. */
function steeple(M: FarMesh, T: Tools, e: number, n: number, w: number, y1: number, o: { spire?: number; pin?: number; belfry?: number; k?: Kind; louvres?: number; clock?: number } = {}) {
  const { pin = w * 1.1, belfry = w * 1.15, louvres = 2, k = Kind.Trim } = o, a = w / 2;
  const v = sq(e, n, w);
  M.poly(Kind.Lead, v.map((p) => [p[1], y1 - 0.2, p[0], p[0], p[1]]), [0, 1, 0]);
  for (let i = 0; i < 4; i++) {
    const p = v[i], q = v[(i + 1) % 4];
    T.face(Kind.Plain, p, q, -6, -6, y1, y1);
    T.lancets(p, q, y1 - belfry - 1.2, louvres, (w * 0.62) / louvres - 0.5, belfry);
    T.lancets(p, q, y1 - belfry * 2 - 4, 1, w * 0.2, belfry * 0.7);
    T.merlons(p, q, y1 + 0.5, y1 + 0.5, { long: 0.9, gap: 0.6, h: 0.7, t: 0.5 });
    for (const y of [y1 - belfry - 2, y1 - 0.4]) M.box(Kind.Trim, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, y, y + 0.45, (q[0] - p[0]) / w, (q[1] - p[1]) / w, w + 0.5, 0.6, 1);
    // buttresses, in two set-offs
    const sx = Math.sign(p[0] - e), sy = Math.sign(p[1] - n), b = Math.max(1.1, w * 0.17);
    for (const [out, top] of [[1.0, y1 * 0.5], [0.55, y1 * 0.82], [0.1, y1 + 0.4]]) M.box(Kind.Plain, p[0] + sx * (out - b * 0.35), p[1] + sy * (out - b * 0.35), -6, top, 1, 0, b, b, 1);
    if (pin) T.pinnacle(p[0] - sx * b * 0.3, p[1] - sy * b * 0.3, y1 + 0.3, b * 0.9, pin);
    if (o.clock) {
      const c: P2 = [e + ORT[i][0] * (a + 0.14), n + ORT[i][1] * (a + 0.14)], d: P2 = [-ORT[i][1], ORT[i][0]], pts = (r: number, z: number) => Array.from({ length: 12 }, (_, j) => { const t = (j / 12) * Math.PI * 2; return [c[1] + d[1] * Math.cos(t) * r + ORT[i][1] * z, o.clock! + Math.sin(t) * r, c[0] + d[0] * Math.cos(t) * r + ORT[i][0] * z, 0, 0]; });
      M.poly(Kind.Trim, pts(w * 0.2, 0));
      M.poly(Kind.Dark, pts(w * 0.16, 0.04));
    }
  }
  if (o.spire) {
    const r = a * 0.86, h = o.spire - y1;
    T.facets(k, e, n, [[r, y1 - 0.2], [r * 0.985, y1 + h * 0.02], [0.05, o.spire]], 8);
    for (const y of [0.3, 0.62]) T.facets(Kind.Plain, e, n, [[r * (1 - y) + 0.22, y1 + h * y], [r * (1 - y) + 0.2, y1 + h * y + 0.5]], 8);
    // lucarnes
    for (let i = 0; i < 4; i++) for (const [y, s] of [[0.10, 1], [0.40, 0.6]]) {
      const rr = r * (1 - y), c: P2 = [e + ORT[i][0] * rr, n + ORT[i][1] * rr], d: P2 = [-ORT[i][1], ORT[i][0]], hw = 0.62 * s * (w / 9);
      M.box(Kind.Plain, c[0] - ORT[i][0] * 0.35 * s, c[1] - ORT[i][1] * 0.35 * s, y1 + h * y, y1 + h * y + 2.6 * s, d[0], d[1], hw * 2.4, 1.4 * s, 1, false);
      T.facets(k, c[0] - ORT[i][0] * 0.35 * s, c[1] - ORT[i][1] * 0.35 * s, [[hw * 1.3, y1 + h * y + 2.5 * s], [0, y1 + h * y + 5.6 * s]], 4);
      T.lancets([c[0] - d[0] * hw + ORT[i][0] * 0.35 * s, c[1] - d[1] * hw + ORT[i][1] * 0.35 * s], [c[0] + d[0] * hw + ORT[i][0] * 0.35 * s, c[1] + d[1] * hw + ORT[i][1] * 0.35 * s], y1 + h * y + 0.4 * s, 1, hw, 1.8 * s);
    }
  }
}

/** A church's body along e from a to b: nave, lower aisles, buttresses between the windows. */
function nave(M: FarMesh, T: Tools, a: number, b: number, w: number, eave: number, ridge: number, aisle: number, low: number, bays: number, ends: [number, number] = [1, 1]) {
  T.house([[a, -w / 2], [b, -w / 2], [b, w / 2], [a, w / 2]], [0, ends[1], 0, ends[0]], -5, eave, ridge, (ridge - eave) / (w / 2), { y: 0, stacks: false, pots: false });
  if (aisle) for (const s of [-1, 1]) {
    const y0 = Math.min(s * w / 2, s * (w / 2 + aisle)), y1 = Math.max(s * w / 2, s * (w / 2 + aisle));
    T.house([[a, y0], [b, y0], [b, y1], [a, y1]], s > 0 ? [2, 0, 0, 0] : [0, 0, 2, 0], -5, low, low + 2.2, 0.5, { y: 0, stacks: false, pots: false });
  }
  const o = w / 2 + aisle;
  for (const s of [-1, 1]) for (let i = 0; i <= bays; i++) {
    const e = a + ((b - a) * i) / bays;
    M.box(Kind.Plain, e, s * (o + 0.5), -5, (aisle ? low : eave) * 0.86, 0, 1, 1.3, 1.0, 1);
    T.pinnacle(e, s * (o + 0.1), (aisle ? low : eave) * 0.86, 0.85, 4.4);
  }
}

/** Four sides of flat wall with a pediment on some, and columns: near enough a temple from this far off. */
function temple(M: FarMesh, T: Tools, e: number, n: number, L: number, W: number, base: number, H: number, cols: number, o: { r?: number; rise?: number; ends?: [boolean, boolean]; side?: boolean; hall?: number } = {}) {
  const { r = 0.8, rise = 3.2, ends = [true, true], side = false } = o, x0 = e - L / 2, x1 = e + L / 2, y = base + H;
  M.box(Kind.Trim, e, n, -8, base, 1, 0, L + 1.6, W + 1.6, 1);
  const p0 = ends[0] ? x0 + 4.4 : x0, p1 = ends[1] ? x1 - 4.4 : x1;
  M.box(Kind.Plain, (p0 + p1) / 2, n, base, y, 1, 0, p1 - p0, W - 1.4, 1, false);
  M.box(Kind.Trim, e, n, y, y + 1.1, 1, 0, L, W, 1);
  M.box(Kind.Plain, e, n, y + 1.1, y + 2.2, 1, 0, L - 0.2, W - 0.2, 1);
  M.box(Kind.Trim, e, n, y + 2.2, y + 2.8, 1, 0, L + 1.2, W + 1.2, 1);
  const c = (a: number, b: number) => T.column(a, b, base, y, r);
  for (const [k, x] of [[0, x0 + r * 1.3], [1, x1 - r * 1.3]] as const) if (ends[k]) for (let i = 0; i < cols; i++) c(x, n - W / 2 + r * 1.3 + ((W - 2.6 * r) * i) / (cols - 1));
  if (side) for (const s of [-1, 1]) for (let i = 1, m = Math.round(L / 4.4); i < m; i++) c(x0 + (L * i) / m, n + s * (W / 2 - 0.75));
  // the roof, its gable to each end
  const z = y + 2.8, h = W / 2 + 0.6, a = x0 - 0.6, b = x1 + 0.6;
  M.poly(Kind.Lead, [[n - h, z, a, 0, 0], [n - h, z, b, L, 0], [n, z + rise, b, L, h], [n, z + rise, a, 0, h]]);
  M.poly(Kind.Lead, [[n + h, z, b, 0, 0], [n + h, z, a, L, 0], [n, z + rise, a, L, h], [n, z + rise, b, 0, h]]);
  M.poly(Kind.Trim, [[n - h, z, b, 0, 0], [n + h, z, b, 2 * h, 0], [n, z + rise, b, h, rise]]);
  M.poly(Kind.Trim, [[n + h, z, a, 0, 0], [n - h, z, a, 2 * h, 0], [n, z + rise, a, h, rise]]);
  if (o.hall) M.box(Kind.Wall, e, n, z - 1, z + o.hall, 1, 0, L * 0.6, W * 0.5, 1);
}

/** Round temples on steps, with something on the lid. */
function rotunda(M: FarMesh, T: Tools, R: number, base: number, H: number, n: number, r: number) {
  T.lathe(Kind.Plain, 0, 0, [[R + 2.2, -5], [R + 2.2, base * 0.4], [R + 1.4, base * 0.42], [R + 1.4, base * 0.7], [R + 0.8, base * 0.72], [R + 0.8, base]], 20);
  M.poly(Kind.Trim, Array.from({ length: 20 }, (_, i) => { const t = (i / 20) * Math.PI * 2; return [Math.sin(t) * (R + 0.8), base, Math.cos(t) * (R + 0.8), 0, 0]; }), [0, 1, 0]);
  T.lathe(Kind.Plain, 0, 0, [[R * 0.52, base], [R * 0.52, base + H]], 14);
  for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2; T.column(Math.cos(t) * (R - r), Math.sin(t) * (R - r), base, base + H, r); }
  const y = base + H;
  T.lathe(Kind.Trim, 0, 0, [[R * 0.8, y], [R + 0.1, y], [R + 0.1, y + 0.8], [R, y + 0.85], [R, y + 1.5], [R + 0.6, y + 1.8], [R + 0.6, y + 2.1], [R * 0.5, y + 2.6]], 20);
  return y + 2.4;
}

const RED = 0.95; // tone that turns harl's roofs to red tile and its trimmings to red paint, and lead to old copper

const MAKE: Record<string, (M: FarMesh) => void> = {
  /** The Tolbooth Kirk, now the Hub: the tallest thing in the Old Town. */
  hub(M) {
    const T = start(M, Look.Church, 0.1);
    nave(M, T, -26, 14, 15, 14, 23, 5.2, 8.5, 7);
    steeple(M, T, 20, 0, 10.5, 41, { spire: 73, pin: 12, belfry: 11, clock: 27 });
    for (const s of [-1, 1]) { M.box(Kind.Plain, 17.5, s * 8.4, -5, 15, 1, 0, 4.4, 4.4, 1); T.pinnacle(17.5, s * 8.4, 15, 2.2, 9); }
  },
  /** New College: the pair of towers over its gate, square on to the Mound. */
  newCollege(M) {
    const T = start(M, Look.Rubble, 0.8);
    const wing = (v: P2[], k: number[], ea: number, ri: number) => T.house(v, k, -9, ea, ri, 0.95, { y: 0, floors: 3, look: Look.Rubble });
    wing([[-34, 20], [-9, 20], [-9, 31], [-34, 31]], [0, 2, 0, 1], 13.5, 19);
    wing([[9, 20], [34, 20], [34, 31], [9, 31]], [0, 1, 0, 2], 13.5, 19);
    wing([[-34, -30], [-23, -30], [-23, 20], [-34, 20]], [1, 0, 2, 0], 12.5, 18);
    wing([[23, -30], [34, -30], [34, 20], [23, 20]], [1, 0, 2, 0], 12.5, 18);
    M.look = Look.Church; M.tone = 0.2;
    M.box(Kind.Plain, 0, 25, -9, 19, 1, 0, 9, 10, 1);
    T.lancets([4.5, 30.1], [-4.5, 30.1], 0, 1, 4.2, 8.4);
    T.lancets([4.5, 30.1], [-4.5, 30.1], 10.6, 2, 1.5, 5.6);
    for (const s of [-1, 1]) {
      steeple(M, T, s * 8, 28, 7.4, 35.5, { pin: 0, belfry: 10, louvres: 2 });
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        T.facets(Kind.Plain, s * 8 + i * 3.9, 28 + j * 3.9, [[1.25, -6], [1.25, 38.5]], 8);
        T.facets(Kind.Trim, s * 8 + i * 3.9, 28 + j * 3.9, [[1.45, 38.4], [1.45, 39], [1.05, 39.2], [0.02, 45]], 8);
      }
      // smaller ones at the ends of the front
      M.box(Kind.Plain, s * 34, 30, -9, 19, 1, 0, 5.4, 5.4, 1);
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) T.pinnacle(s * 34 + i * 2.5, 30 + j * 2.5, 18.8, 1.1, 5.4);
    }
  },
  assembly(M) {
    const T = start(M, Look.Church, 0.5);
    T.house([[-20, -12], [18, -12], [18, 12], [-20, 12]], [0, 1, 0, 1], -7, 14, 23, 0.78, { y: 0, stacks: false, pots: false });
    for (const s of [-1, 1]) { T.facets(Kind.Plain, 19, s * 11, [[2, -7], [2, 22]], 8); T.facets(Kind.Trim, 19, s * 11, [[2.2, 22], [2.2, 22.6], [0.02, 30]], 8); }
  },
  /** The Bank of Scotland's head office, on top of its own cliff of a wall. */
  bank(M) {
    const T = start(M, Look.Ashlar, 0.25);
    const deep = -16;
    M.box(Kind.Plain, 0, 3, deep, -1.2, 1, 0, 66, 40, 1);
    for (let i = 0; i < 8; i++) M.box(Kind.Trim, 0, 3, deep + i * 2, deep + i * 2 + 0.3, 1, 0, 66.4, 40.4, 1, false);
    M.box(Kind.Trim, 0, 3, -1.2, 0, 1, 0, 67, 41, 1);
    for (let i = 0; i < 34; i++) M.box(Kind.Trim, -33 + i * 2, 23, 0, 1.4, 1, 0, 0.5, 0.5, 1, false);
    M.box(Kind.Trim, 0, 23, 1.4, 1.8, 1, 0, 67, 0.9, 1);
    const block = (e: number, n: number, w: number, d: number, h: number, fl: number) => {
      const v = sq(e, n, w, d);
      T.tower(v, 0, h, { y: 0, seed: 0.3, crenel: false });
      for (let f = 1; f <= fl; f++) M.box(Kind.Trim, e, n, (h * f) / fl - 0.55, (h * f) / fl + (f === fl ? 0.35 : -0.1), 1, 0, w + (f === fl ? 1.5 : 0.7), d + (f === fl ? 1.5 : 0.7), 1);
      for (let i = 0; i < 4; i++) { const p = v[i], q = v[(i + 1) % 4], L = Math.hypot(q[0] - p[0], q[1] - p[1]), m = Math.round(L / 2.2); for (let j = 0; j <= m; j++) M.box(Kind.Trim, p[0] + ((q[0] - p[0]) * j) / m, p[1] + ((q[1] - p[1]) * j) / m, h + 0.3, h + 1.5, 1, 0, 0.4, 0.4, 1, false); M.box(Kind.Trim, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, h + 1.5, h + 1.85, (q[0] - p[0]) / L, (q[1] - p[1]) / L, L + 0.5, 0.6, 1); }
    };
    block(-15, 0, 14, 23, 17.5, 4);
    block(15, 0, 14, 23, 17.5, 4);
    block(-26, 0, 10, 27, 20, 4);
    block(26, 0, 10, 27, 20, 4);
    block(0, 0, 18, 29, 23.5, 5);
    for (let i = 0; i < 6; i++) T.column(-7.5 + i * 3, 15.2, 9.4, 19, 0.55);
    M.poly(Kind.Trim, [[15.4, 23.8, 6.5, 0, 0], [15.4, 23.8, -6.5, 13, 0], [15.4, 28, 0, 6.5, 4]]);
    // cupolas on the ends, the dome, and Fame on top of it
    M.tone = RED;
    for (const s of [-1, 1]) {
      M.tone = 0.25; T.lathe(Kind.Plain, s * 26, 9, [[2.6, 20], [2.6, 24.4], [3, 24.6], [3, 25]], 10);
      for (let i = 0; i < 5; i++) M.box(Kind.Dark, s * 26 + Math.cos(i * 1.257) * 2.5, 9 + Math.sin(i * 1.257) * 2.5, 21.2, 23.8, -Math.sin(i * 1.257), Math.cos(i * 1.257), 1, 0.3, 1);
      M.tone = RED; T.lathe(Kind.Lead, s * 26, 9, [[2.9, 25], [2.6, 26.6], [1.6, 28], [0.5, 28.6], [0.4, 29.8], [0.02, 30.8]], 12);
    }
    M.tone = 0.25;
    T.lathe(Kind.Plain, 0, 0, [[6.6, 23], [6.6, 30], [7.2, 30.4], [7.2, 31]], 18);
    for (let i = 0; i < 12; i++) { const t = (i / 12) * Math.PI * 2; M.box(Kind.Dark, Math.cos(t) * 6.5, Math.sin(t) * 6.5, 25.4, 29, -Math.sin(t), Math.cos(t), 1.5, 0.4, 1); T.column(Math.cos(t + 0.26) * 6.9, Math.sin(t + 0.26) * 6.9, 24.4, 30.2, 0.42, 6); }
    M.tone = RED;
    T.lathe(Kind.Lead, 0, 0, [[6.8, 31], [6.6, 32.6], [5.9, 34.6], [4.5, 36.6], [2.6, 38], [1.5, 38.4]], 18);
    M.tone = 0.25;
    T.lathe(Kind.Trim, 0, 0, [[1.5, 38.3], [1.5, 40.8], [1.8, 41], [1.2, 41.8], [0.5, 42.2]], 10);
    M.tone = RED;
    T.lathe(Kind.Lead, 0, 0, [[0.7, 42.1], [0.5, 43.4], [0.6, 44.4], [0.2, 45], [0.32, 45.4], [0.02, 45.9]], 7);
    for (const [e, n] of [[-8, 14], [8, 14], [-29, 13], [29, 13], [-21, 11], [21, 11]]) T.lathe(Kind.Trim, e, n, [[0.7, 21], [0.5, 25.2], [0.6, 26.2], [0.2, 26.8], [0.3, 27.2], [0.02, 27.6]], 6);
  },
  /** Ramsay Garden: white harl, red gables, balconies, all of it leaning out over the gardens. */
  ramsay(M) {
    const T = start(M, Look.Harl, RED, 0.2);
    const gab = (e: number, n: number, w: number, d: number, h: number, up: number) => {
      T.house([[e - w / 2, n - d / 2], [e + w / 2, n - d / 2], [e + w / 2, n + d / 2], [e - w / 2, n + d / 2]], [1, 0, 1, 0], -12, h, h + up, (2 * up) / w, { y: -4, floors: Math.round((h + 4) / 3.4), seed: 0.2 });
      // the gable itself is half timber
      const y = h, z = n + d / 2 + 0.12;
      M.tone = RED;
      for (const x of [-0.3, 0, 0.3]) M.box(Kind.Trim, e + x * w, z, y - 0.2, y + up * (1 - Math.abs(x) * 2) * 0.96, 1, 0, 0.32, 0.2, 1);
      M.box(Kind.Trim, e, z, y - 0.25, y + 0.15, 1, 0, w * 0.98, 0.3, 1);
      // a bay window running up it, and balconies
      for (let f = 0; f < 3; f++) {
        const yy = h - 3.1 - f * 3.4;
        M.tone = 0.3;
        M.box(Kind.Plain, e, n + d / 2 + 0.6, yy - 0.6, yy + 2.4, 1, 0, w * 0.44, 1.4, 1);
        T.windows([e + w * 0.2, n + d / 2 + 1.28], [e - w * 0.2, n + d / 2 + 1.28], yy + 1.1, 2, w * 0.16, 1.6, 2, 3);
        M.tone = RED;
        M.box(Kind.Trim, e, n + d / 2 + 0.7, yy + 2.35, yy + 2.6, 1, 0, w * 0.5, 1.8, 1);
        M.box(Kind.Trim, e, n + d / 2 + 0.7, yy - 0.85, yy - 0.55, 1, 0, w * 0.48, 1.7, 1);
      }
    };
    gab(-24, 3, 8.5, 12, 11, 5);
    gab(-15, 5, 9, 14, 13.5, 5.6);
    gab(-5, 7, 10, 15, 17, 6.4);
    gab(6, 5, 9, 15, 19.5, 6);
    gab(16, 7, 9.5, 16, 16, 6.2);
    gab(25, 3, 8.5, 13, 12.5, 5.2);
    T.house([[-28, -10], [29, -10], [29, 0], [-28, 0]], [0, 1, 0, 1], -6, 16, 22, 1.15, { y: 0, floors: 5, seed: 0.2 });
    // the octagon with its lantern, and a round stair
    M.tone = 0.3;
    T.facets(Kind.Plain, 11, -4, [[4.2, -4], [4.2, 23]], 8);
    M.tone = RED;
    T.facets(Kind.Slate, 11, -4, [[4.8, 22.8], [2.6, 26.4], [2.4, 26.6]], 8);
    M.tone = 0.3; T.facets(Kind.Plain, 11, -4, [[1.8, 26.4], [1.8, 28.6]], 8);
    M.tone = RED; T.facets(Kind.Slate, 11, -4, [[2.2, 28.5], [0.02, 32]], 8);
    M.tone = 0.3; T.lathe(Kind.Plain, -10, 11, [[1.9, -9], [1.9, 19]], 12);
    M.tone = RED; T.lathe(Kind.Slate, -10, 11, [[2.3, 18.8], [0.02, 25]], 12);
  },
  /** St Giles' crown, seen over the roofs. */
  stGiles(M) {
    const T = start(M, Look.Church, 0.15);
    nave(M, T, -32, 32, 15, 14, 18, 9, 9, 9);
    T.house([[-9, -22], [9, -22], [9, 22], [-9, 22]], [1, 0, 1, 0], -4, 14, 18.4, 0.5, { y: 0, stacks: false, pots: false });
    steeple(M, T, 0, 0, 11.5, 28, { pin: 0, belfry: 8, louvres: 3 });
    for (let i = 0; i < 8; i++) {
      const t = (i / 8) * Math.PI * 2, c: P2 = [Math.cos(t), Math.sin(t)], R = i % 2 ? 7.6 : 5.6, N = 7;
      T.pinnacle(c[0] * R, c[1] * R, 28, 1.3, 7.5);
      // a rib springing in to the middle
      for (let j = 0; j < N; j++) {
        const at = (q: number): P2 => { const a = (q / N) * Math.PI / 2; return [R * (1 - Math.sin(a) * 0.86), 28.6 + 10.4 * (1 - Math.cos(a)) * 0.55 + 7 * Math.sin(a) * 0.8]; };
        const [r0, y0] = at(j), [r1, y1] = at(j + 1), s: P2 = [-c[1] * 0.42, c[0] * 0.42], th = 1.1;
        const P = (r: number, y: number, k: number) => [c[1] * r + s[1] * k, y, c[0] * r + s[0] * k, r, y];
        for (const k of [-1, 1]) { const q = [P(r0, y0 - th, k), P(r0, y0, k), P(r1, y1, k), P(r1, y1 - th, k)]; M.poly(Kind.Plain, k < 0 ? q : q.reverse()); }
        M.poly(Kind.Trim, [P(r0, y0, -1), P(r0, y0, 1), P(r1, y1, 1), P(r1, y1, -1)]);
        M.poly(Kind.Plain, [P(r0, y0 - th, 1), P(r0, y0 - th, -1), P(r1, y1 - th, -1), P(r1, y1 - th, 1)]);
        if (j === 2 || j === 4) T.pinnacle(c[0] * r0, c[1] * r0, y0, 0.6, 3.4);
      }
    }
    T.facets(Kind.Plain, 0, 0, [[1.5, 37], [1.5, 42]], 8);
    T.facets(Kind.Trim, 0, 0, [[1.9, 42], [1.9, 42.6], [1.2, 43], [0.02, 50]], 8);
  },
  /** Nelson's upturned telescope. */
  nelson(M) {
    const T = start(M, Look.Castle, 0.7);
    M.look = Look.Church;
    for (let i = 0; i < 5; i++) { const t = (i / 5) * Math.PI * 2 + 0.3; T.tower(sq(Math.cos(t) * 6.5, Math.sin(t) * 6.5, 5), -5, 7, { y: 0, bare: true }); }
    T.facets(Kind.Plain, 0, 0, [[7.4, -5], [7.4, 9]], 10);
    T.lathe(Kind.Trim, 0, 0, [[7.4, 8.8], [7.9, 9.1], [7.9, 9.8], [4.2, 10.4]], 20);
    T.lathe(Kind.Plain, 0, 0, [[4.2, 9], [3.8, 14], [3.4, 24]], 18);
    for (const y of [14, 19]) T.lathe(Kind.Trim, 0, 0, [[3.8 - (y - 14) * 0.04, y], [4.15 - (y - 14) * 0.04, y + 0.2], [4.15 - (y - 14) * 0.04, y + 0.6], [3.7 - (y - 14) * 0.04, y + 0.8]], 18);
    T.lathe(Kind.Trim, 0, 0, [[3.4, 23], [4.4, 24.4], [4.4, 25.8]], 18);
    for (let i = 0; i < 12; i++) { const t = (i / 12) * Math.PI * 2; M.box(Kind.Plain, Math.cos(t) * 4.2, Math.sin(t) * 4.2, 25.8, 26.8, -Math.sin(t), Math.cos(t), 1.4, 0.5, 1); }
    T.lathe(Kind.Plain, 0, 0, [[2.5, 24.4], [2.4, 30], [2.8, 30.4], [2.8, 31.2]], 14);
    for (let i = 0; i < 6; i++) { const t = (i / 6) * Math.PI * 2; M.box(Kind.Dark, Math.cos(t) * 2.4, Math.sin(t) * 2.4, 26.6, 28.8, -Math.sin(t), Math.cos(t), 0.9, 0.3, 1); }
    T.lathe(Kind.Lead, 0, 0, [[2.6, 31.2], [0.4, 32.2], [0.3, 40], [0.02, 40.2]], 8);
    M.box(Kind.Lead, 0, 0, 36.4, 36.8, 0.7, 0.7, 5, 0.3, 1);
    M.box(Kind.Lead, 0, 0, 38.4, 38.8, -0.7, 0.7, 3.4, 0.3, 1);
    T.lathe(Kind.Trim, 0, 0, [[0.02, 33.4], [0.8, 34], [0.8, 34.6], [0.02, 35.2]], 9);
  },
  /** "Edinburgh's Disgrace": twelve columns of a Parthenon nobody paid for. */
  national(M) {
    const T = start(M, Look.Church, 0.9);
    for (let i = 0; i < 4; i++) M.box(Kind.Trim, 0, 0, i ? i * 0.9 - 0.9 : -6, i * 0.9, 1, 0, 34 - i * 1.6, 17 - i * 1.6, 1);
    const y = 2.7, r = 1.0, H = 10.4, step = 27.6 / 7;
    for (let i = 0; i < 8; i++) T.column(-13.8 + i * step, 5.2, y, y + H, r, 10);
    for (const s of [-1, 1]) for (const n of [1.3, -2.6]) T.column(s * 13.8, n, y, y + H, r, 10);
    M.box(Kind.Trim, 0, 5.2, y + H, y + H + 1.5, 1, 0, 30, 2.1, 1);
    M.box(Kind.Plain, 0, 5.2, y + H + 1.5, y + H + 2.8, 1, 0, 29.6, 1.8, 1);
    for (const s of [-1, 1]) { M.box(Kind.Trim, s * 13.8, 0.8, y + H, y + H + 1.5, 0, 1, 9, 2.1, 1); M.box(Kind.Plain, s * 13.8, 0.8, y + H + 1.5, y + H + 2.8, 0, 1, 8.6, 1.8, 1); }
  },
  observatory(M) {
    const T = start(M, Look.Ashlar, 0.5);
    for (const [e, n, l, w] of [[0, 0, 20, 8], [0, 0, 8, 20]]) M.box(Kind.Trim, e, n, -4, 1, 1, 0, l + 1, w + 1, 1);
    for (let i = 0; i < 4; i++) {
      const o = ORT[i], d: P2 = [-o[1], o[0]];
      M.box(Kind.Plain, o[0] * 4.4, o[1] * 4.4, 1, 6.4, d[0], d[1], 7.4, 8.4, 1, false);
      for (let j = 0; j < 6; j++) T.column(o[0] * 9.6 + d[0] * (-3.4 + j * 1.36), o[1] * 9.6 + d[1] * (-3.4 + j * 1.36), 1, 6.4, 0.42, 7);
      M.box(Kind.Trim, o[0] * 5.2, o[1] * 5.2, 6.4, 7.9, d[0], d[1], 8.2, 10.2, 1);
      const a = o[0] * 10.4, b = o[1] * 10.4, P = (k: number, y: number, q = 0) => [b * (1 - q) + d[1] * k, y, a * (1 - q) + d[0] * k, k, y];
      M.poly(Kind.Trim, [P(-4.3, 7.9), P(4.3, 7.9), P(0, 9.8)]);
      M.poly(Kind.Lead, [P(4.3, 7.9), P(4.3, 7.9, 0.9), P(0, 9.8, 0.9), P(0, 9.8)]);
      M.poly(Kind.Lead, [P(-4.3, 7.9, 0.9), P(-4.3, 7.9), P(0, 9.8), P(0, 9.8, 0.9)]);
    }
    T.lathe(Kind.Plain, 0, 0, [[3.7, 7], [3.7, 10.6], [4, 10.8], [4, 11.2]], 16);
    M.tone = RED;
    T.lathe(Kind.Lead, 0, 0, [[3.8, 11.2], [3.6, 12.6], [2.8, 14], [1.6, 14.8], [0.02, 15.1]], 16);
  },
  cityDome(M) {
    const T = start(M, Look.Ashlar, 0.5);
    T.lathe(Kind.Plain, 0, 0, [[6, -4], [6, 6], [6.5, 6.3], [6.5, 6.9]], 20);
    M.tone = RED;
    T.lathe(Kind.Lead, 0, 0, [[6.3, 6.9], [6.1, 8.8], [5, 11], [3.2, 12.4], [1.4, 13], [0.02, 13.1]], 20);
  },
  playfair(M) {
    const T = start(M, Look.Church, 0.8);
    M.box(Kind.Trim, 0, 0, -3, 1, 1, 0, 7, 7, 1);
    M.box(Kind.Plain, 0, 0, 1, 5.4, 1, 0, 4, 4, 1);
    for (const a of [-1, -0.33, 0.33, 1]) for (const s of [-1, 1]) { T.column(a * 2.5, s * 2.5, 1, 5.4, 0.34, 6); T.column(s * 2.5, a * 2.5, 1, 5.4, 0.34, 6); }
    M.box(Kind.Trim, 0, 0, 5.4, 7, 1, 0, 6, 6, 1);
    M.box(Kind.Plain, 0, 0, 7, 8, 1, 0, 4, 4, 1);
  },
  observatoryHouse(M) {
    const T = start(M, Look.Rubble, 0.7);
    T.house([[-6, -5], [7, -5], [7, 5], [-6, 5]], [0, 1, 0, 1], -5, 7.5, 12, 0.9, { y: 0, floors: 2 });
    M.look = Look.Castle;
    M.look = Look.Church;
    T.lathe(Kind.Plain, -6, 3, [[3.6, -6], [3.4, 13], [3.8, 13.4], [3.8, 14.4]], 14);
    for (let i = 0; i < 9; i++) { const t = (i / 9) * Math.PI * 2; M.box(Kind.Plain, -6 + Math.cos(t) * 3.5, 3 + Math.sin(t) * 3.5, 14.4, 15.3, -Math.sin(t), Math.cos(t), 1.3, 0.5, 1); }
  },
  dugald(M) {
    const T = start(M, Look.Church, 0.9), y = rotunda(M, T, 3.7, 1.8, 6.2, 9, 0.42);
    T.lathe(Kind.Trim, 0, 0, [[2, y - 0.3], [1.6, y + 0.6], [0.7, y + 1], [0.6, y + 2], [1.1, y + 2.8], [0.9, y + 3], [0.02, y + 3.1]], 12);
  },
  burns(M) {
    const T = start(M, Look.Church, 0.9), y = rotunda(M, T, 4.2, 4, 6, 12, 0.42);
    T.lathe(Kind.Trim, 0, 0, [[3, y - 0.4], [2.8, y + 1.8], [3.1, y + 2.1], [1, y + 3], [0.5, y + 4.6], [1, y + 5.4], [0.02, y + 6]], 14);
  },
  /** The old Royal High School, all columns. */
  royalHigh(M) {
    const T = start(M, Look.Ashlar, 0.7);
    M.box(Kind.Plain, 0, -2, -9, -0.5, 1, 0, 92, 34, 1);
    M.place; // (its front looks south, across the long side)
    M.box(Kind.Plain, 0, 4, 0, 8.4, 1, 0, 84, 11, 1, false);
    M.box(Kind.Trim, 0, 4, 8.4, 9.9, 1, 0, 85, 12, 1);
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) T.column(s * (13 + i * 2.8), -3.6, 0, 7, 0.5, 7);
    for (const s of [-1, 1]) { M.box(Kind.Trim, s * 24, -2.2, 7, 8.5, 1, 0, 25, 4.4, 1); M.box(Kind.Plain, s * 40, 0, 0, 8.6, 1, 0, 8, 16, 1); M.box(Kind.Trim, s * 40, 0, 8.6, 10, 1, 0, 9, 17, 1); }
    // the hall, a temple end on to the road
    const W = 17, H = 9.6;
    M.box(Kind.Plain, 0, 2, 0, H, 1, 0, W - 1, 20, 1, false);
    for (let i = 0; i < 6; i++) { T.column(-W / 2 + 0.9 + (i * (W - 1.8)) / 5, -12, 0, H, 0.75, 10); if (i === 0 || i === 5) T.column(-W / 2 + 0.9 + (i * (W - 1.8)) / 5, -9, 0, H, 0.75, 8); }
    M.box(Kind.Trim, 0, -0.5, H, H + 2.6, 1, 0, W + 0.6, 25, 1);
    const z = H + 2.6, h = W / 2 + 0.8;
    M.poly(Kind.Trim, [[-13.2, z, -h, 0, 0], [-13.2, z, h, 2 * h, 0], [-13.2, z + 3.4, 0, h, 3.4]]);
    M.poly(Kind.Lead, [[-13.2, z, h, 0, 0], [12.4, z, h, 25, 0], [12.4, z + 3.4, 0, 25, h], [-13.2, z + 3.4, 0, 0, h]]);
    M.poly(Kind.Lead, [[12.4, z, -h, 0, 0], [-13.2, z, -h, 25, 0], [-13.2, z + 3.4, 0, 25, h], [12.4, z + 3.4, 0, 0, h]]);
  },
  /** The Governor's House: all that's left of the jail, and forever taken for the castle. */
  governor(M) {
    const T = start(M, Look.Rubble, 0.6);
    T.tower(sq(3, 0, 13, 13), -9, 13, { y: 0 });
    T.tower(sq(-7, 2, 9, 10), -9, 9.5, { y: 0 });
    T.lathe(Kind.Plain, 11, -1, [[4.6, -9], [4.4, 17], [4.9, 17.4], [4.9, 18.4]], 16);
    for (let i = 0; i < 11; i++) { const t = (i / 11) * Math.PI * 2; M.box(Kind.Plain, 11 + Math.cos(t) * 4.6, -1 + Math.sin(t) * 4.6, 18.4, 19.4, -Math.sin(t), Math.cos(t), 1.5, 0.6, 1); }
    for (const y of [3, 8, 13]) for (let i = 0; i < 6; i++) { const t = (i / 6) * Math.PI * 2 + 0.4; M.box(Kind.Dark, 11 + Math.cos(t) * 4.45, -1 + Math.sin(t) * 4.45, y, y + 2, -Math.sin(t), Math.cos(t), 0.9, 0.3, 1); }
    T.lathe(Kind.Plain, 4, 5, [[2, 10], [2, 20], [2.3, 20.4], [2.3, 21.4]], 10);
    for (const [e, n] of [[-3.5, -6.5], [9.5, 6.5], [-11.5, 7], [-11.5, -3]]) T.lathe(Kind.Plain, e, n, [[0.4, 7], [1.2, 9], [1.2, 14.6], [1.5, 14.9], [1.5, 15.6], [0.1, 15.7]], 8);
  },
  /** St Cuthbert's: a plain old steeple at the west, a pair of baroque ones at the east. */
  stCuthbert(M) {
    const T = start(M, Look.Church, 0.6);
    T.house([[-19, -13], [20, -13], [20, 13], [-19, 13]], [0, 0, 0, 0], -4, 11.5, 17.5, 0.6, { y: 0, stacks: false, pots: false });
    M.look = Look.Church; M.tone = 0.6;
    steeple(M, T, -23, 0, 7.8, 27, { pin: 0, belfry: 5, louvres: 1, clock: 17 });
    T.facets(Kind.Plain, -23, 0, [[3.1, 27], [3.1, 32.5], [3.5, 32.8], [3.5, 33.3]], 8);
    T.facets(Kind.Trim, -23, 0, [[3, 33.2], [2.7, 35.5], [0.03, 52]], 8);
    for (const s of [-1, 1]) {
      steeple(M, T, 24, s * 11.5, 6.4, 24, { pin: 0, belfry: 5.5, louvres: 1 });
      T.facets(Kind.Plain, 24, s * 11.5, [[2.3, 24], [2.3, 27.6], [2.7, 27.8], [2.7, 28.2]], 8);
      M.tone = RED;
      T.lathe(Kind.Lead, 24, s * 11.5, [[2.5, 28.2], [2.2, 29.8], [1.2, 31], [0.4, 31.6], [0.3, 33], [0.02, 34]], 10);
      M.tone = 0.6;
    }
    T.lathe(Kind.Plain, 21, 0, [[8, -4], [8, 11]], 18);
    T.lathe(Kind.Lead, 21, 0, [[8.3, 11], [6.5, 13.6], [3, 15.4], [0.02, 16]], 18);
  },
  /** St John's, on the corner of Lothian Road: a prickle of pinnacles. */
  stJohn(M) {
    const T = start(M, Look.Church, 0.35);
    nave(M, T, -13, 20, 11.5, 13.5, 16.5, 5, 8.4, 8);
    steeple(M, T, -17, 0, 8, 31, { pin: 8.5, belfry: 7.5, louvres: 2, clock: 17.5 });
    for (let i = 0; i <= 8; i++) for (const s of [-1, 1]) T.pinnacle(-13 + (33 * i) / 8, s * 5.6, 13.2, 0.7, 4.2);
  },
  /** St Mary's Cathedral, and its three spires. */
  stMary(M) {
    const T = start(M, Look.Church, 0.3);
    nave(M, T, -36, 38, 12, 18.5, 28, 5.5, 10, 11);
    T.house([[-6.5, -25], [6.5, -25], [6.5, 25], [-6.5, 25]], [1, 0, 1, 0], -4, 18.5, 28, 1.45, { y: 0, stacks: false, pots: false });
    M.look = Look.Church; M.tone = 0.3;
    steeple(M, T, 0, 0, 13, 44, { spire: 90, pin: 15, belfry: 12, louvres: 2 });
    for (const s of [-1, 1]) steeple(M, T, -37, s * 10.5, 8.5, 33, { spire: 63, pin: 10, belfry: 9, louvres: 2 });
  },
  /** Waverley: acres of glass in ridges, down in the valley. */
  waverley(M) {
    const T = start(M, Look.Glass, 0.5, 0.2);
    const L = 300, W = 96, m = 20, w = L / m, y = 9.5, up = 3.4;
    for (let i = 0; i < m; i++) {
      const e = -L / 2 + (i + 0.5) * w, a = w / 2, n0 = -W / 2, n1 = W / 2;
      M.at(e, 0);
      M.poly(Kind.Slate, [[n0, y, e - a, 0, 0], [n0, y + up, e, 0, 8], [n1, y + up, e, W, 8], [n1, y, e - a, W, 0]].reverse());
      M.poly(Kind.Slate, [[n1, y, e + a, 0, 0], [n1, y + up, e, 0, 8], [n0, y + up, e, W, 8], [n0, y, e + a, W, 0]].reverse());
      for (const [n, s] of [[n0, 1], [n1, -1]]) {
        const g = [[n, y - 1.4, e - a, 0, 0], [n, y - 1.4, e + a, w, 0], [n, y, e + a, w, 1.4], [n, y + up, e, w / 2, 5], [n, y, e - a, 0, 1.4]];
        M.poly(Kind.Slate, s > 0 ? g : g.reverse());
        M.box(Kind.Lead, e - a, n, -4, y, 1, 0, 0.5, 0.5, 1, false);
      }
    }
    M.look = Look.Rubble;
    for (const s of [-1, 1]) T.face(Kind.Plain, [s * -L / 2, s * -W / 2 - s * 0.6], [s * L / 2, s * -W / 2 - s * 0.6], -4, -4, 5.4, 5.4);
    // the old booking hall in the middle of it
    M.look = Look.Ashlar;
    T.house([[-40, -14], [30, -14], [30, 14], [-40, 14]], [0, 0, 0, 0], -4, 15.5, 19, 0.6, { y: 0, floors: 3, look: Look.Ashlar });
  },
  /** The Balmoral, for when you're looking down on it from the North Bridge. */
  balmoral(M) {
    const T = start(M, Look.Ashlar, 0.6);
    for (const v of [[[-29, -28], [29, -28], [29, -14], [-29, -14]], [[-29, 14], [29, 14], [29, 28], [-29, 28]], [[-29, -14], [-15, -14], [-15, 14], [-29, 14]], [[15, -14], [29, -14], [29, 14], [15, 14]]] as P2[][])
      T.house(v, v[0][0] === v[3][0] && Math.abs(v[0][1] - v[3][1]) === 28 ? [2, 0, 2, 0] : [0, 0, 0, 0], -14, 25, 32, 1.0, { y: 0, floors: 7 });
    for (const [e, n] of [[-29, -28], [29, -28], [29, 28], [-29, 28]]) { T.lathe(Kind.Plain, e, n, [[3, -4], [3, 28], [3.4, 28.4], [3.4, 29]], 12); M.tone = RED; T.lathe(Kind.Lead, e, n, [[3.2, 29], [2.8, 31.5], [1.2, 33.6], [0.3, 34.4], [0.02, 37]], 12); M.tone = 0.6; }
    T.tower(sq(0, -23, 11), 20, 46, { y: 20, crenel: false });
    for (let i = 0; i < 4; i++) { const v = sq(0, -23, 11.1), p = v[i], q = v[(i + 1) % 4]; T.lancets(p, q, 33, 3, 1.6, 6, Kind.Dark, true); M.box(Kind.Trim, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 45, 46.4, (q[0] - p[0]) / 11.1, (q[1] - p[1]) / 11.1, 12.6, 1, 1); T.pinnacle(p[0], p[1], 46, 1.6, 7); }
    T.facets(Kind.Plain, 0, -23, [[3.6, 46], [3.6, 51]], 8);
    M.tone = RED;
    T.facets(Kind.Lead, 0, -23, [[4.2, 51], [3.2, 54], [1.2, 56], [1, 58], [0.02, 61]], 8);
  },
  /** The Scott Monument, from afar. */
  scott(M) {
    const T = start(M, Look.Church, 0.1);
    M.box(Kind.Trim, 0, 0, -3, 1.4, 1, 0, 17, 17, 1);
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      M.box(Kind.Plain, i * 6, j * 6, 1, 16, 1, 0, 3.4, 3.4, 1);
      T.pinnacle(i * 7.4, j * 7.4, 15, 1.8, 12);
      T.facets(Kind.Plain, i * 5, j * 5, [[1.4, 14], [1.1, 34]], 4);
      T.pinnacle(i * 4.6, j * 4.6, 30, 1.4, 11);
    }
    for (let i = 0; i < 4; i++) { const v = sq(0, 0, 13.4), p = v[i], q = v[(i + 1) % 4]; T.face(Kind.Plain, p, q, 12.4, 12.4, 19, 19); }
    M.poly(Kind.Trim, sq(0, 0, 15).map((p) => [p[1], 19, p[0], 0, 0]), [0, 1, 0]);
    for (const [w, y0, y1] of [[9, 19, 32], [6.6, 32, 42], [4.6, 42, 49]]) for (let i = 0; i < 4; i++) { const v = sq(0, 0, w), p = v[i], q = v[(i + 1) % 4]; T.face(Kind.Plain, p, q, y0, y0, y1, y1); T.lancets(p, q, y0 + 1.6, w > 8 ? 2 : 1, w > 8 ? 2.2 : w * 0.34, (y1 - y0) * 0.72); M.box(Kind.Trim, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, y1 - 0.5, y1 + 0.5, (q[0] - p[0]) / w, (q[1] - p[1]) / w, w + 1.4, 1, 1); T.pinnacle(p[0], p[1], y1, 1, 6); }
    T.facets(Kind.Trim, 0, 0, [[2, 49], [0.03, 61]], 8);
  },
  academy(M) { const T = start(M, Look.Ashlar, 0.9); temple(M, T, 0, 0, 62, 36, 2, 9, 8, { r: 0.95, rise: 4, side: true, hall: 3.4 }); },
  gallery(M) { const T = start(M, Look.Ashlar, 0.8); temple(M, T, 0, 0, 62, 32, 1.4, 8.4, 6, { r: 0.7, rise: 3, side: true, hall: 3.6 }); },
};
