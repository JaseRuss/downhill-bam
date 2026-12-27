import * as THREE from 'three';
import { PLATFORM, QUALITY } from '../core/Platform';
import { color, envReady, M } from './Materials';
import { cyl, lathe, loft, model, paint, Parts, pipe, q, rbox, V3 } from './Model';
import { shade, shadeKey } from './Shade';
import { canvas } from './Textures';

/**
 * Ordinary traffic: hatchbacks, a 4x4, white vans and black cabs. A car is a skin stretched over
 * five outlines seen from above (sill, shoulder, foot of the glass, edge of the roof, ridge), with
 * proper wheel arches cut out of it. Everything flat (shut lines, lamps, windows, grilles) is
 * painted on a sheet that wraps round it from the badge on the nose to the one on the tail; the two
 * sides share it. Where the sheet says it's paint, it takes the colour of the car.
 *
 * Cars face +X with their wheels on y = 0.
 */
type P2 = [number, number];
type G2 = CanvasRenderingContext2D;
const TAU = Math.PI * 2, lerp = (a: number, b: number, t: number) => a + (b - a) * t, clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const step = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** A smooth line through some points, by x (given in rising order). */
function curve(pts: P2[]) {
  return (x: number) => {
    if (x <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) {
      if (x > pts[i][0]) continue;
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], h = x1 - x0, t = (x - x0) / h;
      const s = (j: number) => (pts[j + 1][1] - pts[j][1]) / (pts[j + 1][0] - pts[j][0]);
      const m = (j: number) => { if (j === 0) return s(0); if (j === pts.length - 1) return s(j - 1); const a = s(j - 1), b = s(j); return a * b <= 0 ? 0 : (2 * a * b) / (a + b); };
      const t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * m(i - 1) + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * h * m(i);
    }
    return pts[pts.length - 1][1];
  };
}

/** An outline from above: how far it reaches, how wide, and how its corners turn. */
interface Outline { f: number; r: number; w: number; cf: P2; cr: P2; bf: number; br: number }

interface Shape {
  /** Nose and tail, half the width. */
  f: number; r: number; w: number;
  /** Corner sizes at the front and back [along, across], and how much the ends bow. */
  cf: P2; cr: P2; bf: number; br: number;
  wheels: P2; wheel: number; arch: number; sill: number;
  /** Height of the shoulder and of the foot of the glass, along the car. */
  shoulder: P2[]; belt: P2[];
  /** How far the nose and the tail draw back, from the sill (0) to the shoulder (1). */
  nose: P2[]; tail: P2[];
  /** Foot of the windscreen and the back window, their tops, the width there. */
  glass: { f: number; r: number; w: number; f1: number; r1: number; w1: number; top: number; crown: number; bulge: number; bow: number };
  bonnet: number;
  /** How much the shoulder's rounded over. */
  round?: number;
  spokes: 'twin' | 'five' | 'steel';
}

// ------------------------------------------------------------------ the skin
const NF = q(7, 4), NC = q(6, 3), NS = q(9, 5), ARCH = q(12, 7);

function skin(s: Shape) {
  const [xr, xf] = s.wheels, A = s.arch, x0 = s.f - s.bf - s.cf[0], x1 = s.r + s.br + s.cr[0];
  // columns down the side: dense round the arches, sparse between
  const xs: number[] = [];
  const run = (a: number, b: number, n: number) => { for (let i = 0; i <= n; i++) xs.push(lerp(a, b, i / n)); };
  const arc = (c: number) => { for (let i = 0; i <= ARCH; i++) xs.push(c + A * Math.cos((i / ARCH) * Math.PI)); };
  run(x0, xf + A + 0.006, Math.max(1, Math.round((x0 - xf - A) / 0.1)));
  arc(xf);
  run(xf - A - 0.006, xr + A + 0.006, NS);
  arc(xr);
  run(xr - A - 0.006, x1, Math.max(1, Math.round((xr - A - x1) / 0.12)));
  const n0 = NF, n1 = n0 + NC, n2 = n1 + xs.length - 1, n3 = n2 + NC, N = n3 + NF;
  /** Column c (0 = middle of the nose, N = middle of the tail) of an outline. */
  const at = (o: Outline, c: number): P2 => {
    const zf = o.w - o.cf[1], zr = o.w - o.cr[1];
    if (c <= n0) { const z = zf * (c / n0); return [o.f - o.bf * (z / zf) ** 2, z]; }
    if (c < n1) { const a = ((c - n0) / NC) * (Math.PI / 2); return [o.f - o.bf - o.cf[0] * (1 - Math.cos(a)), zf + o.cf[1] * Math.sin(a)]; }
    const fx = o.f - o.bf - o.cf[0], rx = o.r + o.br + o.cr[0];
    if (c <= n2) { const t = (xs[c - n1] - x0) / (x1 - x0); return [lerp(fx, rx, t), o.w]; }
    if (c < n3) { const a = ((n3 - c) / NC) * (Math.PI / 2); return [o.r + o.br + o.cr[0] * (1 - Math.cos(a)), zr + o.cr[1] * Math.sin(a)]; }
    const z = zr * ((N - c) / NF);
    return [o.r + o.br * (z / zr) ** 2, z];
  };
  const nose = curve(s.nose), tail = curve(s.tail), shoulder = curve(s.shoulder), belt = curve(s.belt);
  /** Tucked in at the sill, a crease along the doors, rounded over at the top. */
  const inset = (h: number) => 0.055 * (1 - clamp(h / 0.16, 0, 1)) ** 2 + 0.014 * (1 - Math.abs(clamp((h - 0.45) / 0.22, -1, 1))) + 0.03 * h * h + (s.round ?? 0.06) * (1 - Math.sqrt(1 - clamp((h - 0.86) / 0.14, 0, 1) ** 2));
  const low = (h: number): Outline => ({ f: s.f - nose(h), r: s.r + tail(h), w: s.w - inset(h), cf: s.cf, cr: s.cr, bf: s.bf, br: s.br });
  const wide = low(0.3);
  const sh = Array.from({ length: N + 1 }, (_, c) => shoulder(at(wide, c)[0]));
  const lower = (c: number, h: number): V3 => { const [x, z] = at(low(h), c); return [x, lerp(s.sill, sh[c], h), z]; };
  const g = s.glass;
  const foot: Outline = { f: g.f, r: g.r, w: g.w, cf: [0.16, 0.16], cr: [0.14, 0.14], bf: g.bow, br: 0.05 };
  const edge: Outline = { f: g.f1, r: g.r1, w: g.w1, cf: [0.13, 0.13], cr: [0.12, 0.12], bf: g.bow * 0.7, br: 0.04 };
  const footAt = (c: number): V3 => { const [x, z] = at(foot, c); return [x, belt(x), z]; };
  const mid = (g.f1 + g.r1) / 2, half = (g.f1 - g.r1) / 2;
  const edgeAt = (c: number): V3 => { const [x, z] = at(edge, c); return [x, g.top - 0.035 * ((x - mid) / half) ** 4, z]; };
  // bonnet, boot and the ledge under the windows: from the shoulder in to the glass
  const shelf = (c: number, t: number): V3 => {
    const a = lower(c, 1), b = footAt(c), d = Math.hypot(a[0] - b[0], a[2] - b[2]);
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t) + s.bonnet * d * 4 * t * (1 - t) * (0.35 + 0.65 * (1 - t)), lerp(a[2], b[2], t)];
  };
  const pane = (c: number, t: number): V3 => {
    const a = footAt(c), b = edgeAt(c), k = g.bulge * 4 * t * (1 - t), n = Math.hypot(b[2] || 1e-6, 0.4);
    return [lerp(a[0], b[0], t) + (c <= n1 ? k * 0.7 : c >= n2 ? -k * 0.4 : 0), lerp(a[1], b[1], t), lerp(a[2], b[2], t) + (k * Math.abs(b[2])) / n];
  };
  const roof = (c: number, t: number): V3 => {
    const e = edgeAt(c), cx = clamp(e[0], g.r1 + 0.32, g.f1 - 0.34);
    return [lerp(e[0], cx, t), e[1] + g.crown * (1 - (1 - t) ** 2.2) * (1 - 0.75 * Math.abs((cx - mid) / half) ** 3), e[2] * (1 - t)];
  };

  // lengths round the car, to lay the sheet out by
  const lenOf = (f: (c: number) => V3) => { const u = [0]; for (let c = 1; c <= N; c++) { const a = f(c - 1), b = f(c); u.push(u[c - 1] + Math.hypot(a[0] - b[0], a[2] - b[2])); } return u; };
  const uLow = lenOf((c) => lower(c, 0.3)), uGlass = lenOf((c) => pane(c, 0.5));
  const tall = Math.max(...s.shoulder.map((p) => p[1])) + 0.05, gh = g.top - belt((g.f + g.r) / 2) + 0.06, wide2 = s.w + 0.03;
  const PX = Math.min(2032 / Math.max(uLow[N], s.f - s.r), 988 / (tall - s.sill + 0.05 + gh + wide2));
  const rowG = 6 + (tall - s.sill + 0.05) * PX + 14, rowT = rowG + gh * PX + 6;
  const find = (us: number[], f: (c: number) => V3, k: 0 | 2, lo: number, hi: number) => (v: number) => {
    for (let c = lo + 1; c <= hi; c++) { const a = f(c - 1)[k], b = f(c)[k]; if ((v - a) * (v - b) <= 0 && a !== b) return us[c - 1] + ((us[c] - us[c - 1]) * (v - a)) / (b - a); }
    return Math.abs(f(lo)[k] - v) < Math.abs(f(hi)[k] - v) ? us[lo] : us[hi];
  };
  const L = (c: number) => lower(c, 0.3), P = (c: number) => pane(c, 0.5);
  /** Where things are on the sheet, in pixels. */
  const map: SheetMap = {
    PX, rowG, rowT,
    y: (y) => Math.min(rowG - 9, 6 + (tall - y) * PX),
    side: ((f) => (x: number) => 8 + f(x) * PX)(find(uLow, L, 0, n0, n3)),
    front: ((f) => (z: number) => 8 + f(z) * PX)(find(uLow, L, 2, 0, n1)),
    rear: ((f) => (z: number) => 8 + f(z) * PX)(find(uLow, L, 2, n2, N)),
    v: (t) => rowG + (1 - t) * gh * PX,
    gside: ((f) => (x: number) => 8 + f(x) * PX)(find(uGlass, P, 0, n0, n3)),
    gfront: ((f) => (z: number) => 8 + f(z) * PX)(find(uGlass, P, 2, 0, n1)),
    grear: ((f) => (z: number) => 8 + f(z) * PX)(find(uGlass, P, 2, n2, N)),
    tx: (x) => 8 + (s.f - x) * PX,
    tz: (z) => rowT + z * PX,
    lid: Array.from({ length: n2 + 1 }, (_, c) => c).filter((c) => shelf(c, 0.2)[0] > g.f + 0.28).map((c) => { const p = shelf(c, c < n0 ? 0.05 : lerp(0.05, 0.22, Math.min(1, (c - n0) / 6))); return [8 + (s.f - p[0]) * PX, rowT + p[2] * PX] as P2; }),
    end: 8 + uLow[N] * PX, gend: 8 + uGlass[N] * PX, corner: 8 + uLow[n1] * PX, tailCorner: 8 + uLow[n2] * PX, gcorner: 8 + uGlass[n1] * PX, gtail: 8 + uGlass[n2] * PX,
  };

  // the mesh
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3();
  const strip = (f: (c: number, t: number) => V3, ts: (c: number) => number[], uvs: (p: V3, c: number, t: number) => P2, levels: number) => {
    const F = (c: number, t: number): V3 => { if (c < 0) { const p = f(-c, t); return [p[0], p[1], -p[2]]; } if (c > N) { const p = f(2 * N - c, t); return [p[0], p[1], -p[2]]; } return f(c, t); };
    for (const m of [1, -1]) {
      const base = pos.length / 3;
      for (let c = 0; c <= N; c++) {
        const tt = ts(c);
        for (let k = 0; k < levels; k++) {
          const t = tt[k], p = f(c, t), e = 0.012;
          a.set(...F(c + 1, t)).sub(b.set(...F(c - 1, t)));
          b.set(...F(c, Math.min(1, t + e))).sub(n.set(...F(c, Math.max(0, t - e))));
          n.crossVectors(a, b).normalize();
          if (n.lengthSq() < 0.5 || (f === roof && t > 0.99)) n.set(0, -1, 0);
          pos.push(p[0], p[1], p[2] * m);
          nor.push(-n.x, -n.y, -n.z * m);
          const w = uvs(p, c, t);
          uv.push(w[0] / 2048, w[1] / 1024);
        }
      }
      for (let c = 0; c < N; c++) for (let k = 0; k < levels - 1; k++) {
        const i = base + c * levels + k, j = i + levels;
        if (m > 0) idx.push(i, i + 1, j, j, i + 1, j + 1);
        else idx.push(i, j, i + 1, j, j + 1, i + 1);
      }
    }
  };
  const HS = PLATFORM.mobile ? [0, 0.08, 0.3, 0.45, 0.68, 0.86, 0.95, 1] : [0, 0.05, 0.1, 0.17, 0.24, 0.34, 0.45, 0.56, 0.67, 0.78, 0.86, 0.91, 0.96, 1];
  const top = (c: number) => {
    if (c < n1 || c > n2) return 0;
    const x = at(wide, c)[0];
    for (const w of s.wheels) if (Math.abs(x - w) <= A + 1e-4) return (s.wheel + Math.sqrt(Math.max(0, A * A - (x - w) ** 2)) - s.sill) / (sh[c] - s.sill);
    return 0;
  };
  strip(lower, (c) => { const t = top(c); return HS.map((h) => Math.max(h, t)); }, (p, c) => [8 + uLow[c] * PX, map.y(p[1])], HS.length);
  const even = (k: number) => Array.from({ length: k }, (_, i) => i / (k - 1));
  const S1 = even(q(7, 4)), S2 = even(q(6, 4)), S3 = even(q(6, 4));
  strip(shelf, () => S1, (p) => [map.tx(p[0]), map.tz(Math.abs(p[2]))], S1.length);
  strip(pane, () => S2, (_p, c, t) => [8 + uGlass[c] * PX, map.v(t)], S2.length);
  strip(roof, () => S3, (p) => [map.tx(p[0]), map.tz(Math.abs(p[2]))], S3.length);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return { geo, map, at: { lower, shoulder, belt, zAt: (h: number) => s.w - inset(h) } };
}

interface SheetMap {
  PX: number; rowG: number; rowT: number;
  /** Height on the lower body; along the side; across the nose; across the tail. */
  y(y: number): number; side(x: number): number; front(z: number): number; rear(z: number): number;
  /** The same for the glass: v runs from its foot (0) to the roof (1). */
  v(t: number): number; gside(x: number): number; gfront(z: number): number; grear(z: number): number;
  /** Seen from above. */
  tx(x: number): number; tz(z: number): number;
  /** The edge of the bonnet, seen from above. */
  lid: P2[];
  end: number; gend: number; corner: number; tailCorner: number; gcorner: number; gtail: number;
}

// ------------------------------------------------------------------ the sheet
interface Ink { paint?: number; rough?: number; metal?: number }
/** Two pictures drawn together: the colours, and what they're made of (paint, roughness, metal). */
class Sheet {
  readonly c = canvas(2048, 1024);
  readonly m = canvas(2048, 1024);
  readonly g: G2 = this.c.getContext('2d')!;
  readonly h: G2 = this.m.getContext('2d')!;
  constructor() {
    this.rect(0, 0, 2048, 1024, '#ffffff', { paint: 1, rough: 0.24 });
  }
  private mask(o: Ink, al = 1) { return `rgba(${Math.round((o.paint ?? 0) * 255)},${Math.round((o.rough ?? 0.5) * 255)},${Math.round((o.metal ?? 0) * 255)},${al})`; }
  rect(x0: number, y0: number, x1: number, y1: number, col: string | CanvasGradient, o: Ink = {}) {
    this.shape((g) => g.rect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0)), col, o);
  }
  /** Rounded corners. */
  box(x0: number, y0: number, x1: number, y1: number, r: number, col: string | CanvasGradient, o: Ink = {}) {
    this.shape((g) => g.roundRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0), Math.min(r, Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2)), col, o);
  }
  shape(path: (g: G2) => void, col: string | CanvasGradient, o: Ink = {}) {
    for (const [g, f] of [[this.g, col], [this.h, this.mask(o)]] as [G2, string | CanvasGradient][]) { g.beginPath(); path(g); g.fillStyle = f; g.fill(); }
  }
  line(path: (g: G2) => void, w: number, col: string, o: Ink = {}) {
    for (const [g, f] of [[this.g, col], [this.h, this.mask(o)]] as [G2, string][]) { g.beginPath(); path(g); g.strokeStyle = f; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(); }
  }
  /** Only on the colours: shading, dirt. */
  wash(path: (g: G2) => void, col: string | CanvasGradient) { this.g.beginPath(); path(this.g); this.g.fillStyle = col; this.g.fill(); }
  /** The gap between two panels: dark, with the light catching the edge beyond it. */
  gap(pts: P2[], w = 3, r = 14) {
    const run = (dx: number, dy: number) => (g: G2) => { if (r) smooth(g, pts.map(([x, y]) => [x + dx, y + dy]), r); else pts.forEach(([x, y], i) => (i ? g.lineTo(x + dx, y + dy) : g.moveTo(x + dx, y + dy))); };
    this.g.save();
    this.g.globalAlpha = 0.25;
    this.g.beginPath(); run(w * 0.8, w * 0.8)(this.g); this.g.strokeStyle = '#ffffff'; this.g.lineWidth = w * 0.7; this.g.stroke();
    this.g.restore();
    this.line(run(0, 0), w, '#08090a', { rough: 0.9 });
  }
}
/** A line through points with its corners eased. */
function smooth(g: G2, pts: P2[], r = 14) {
  g.moveTo(...pts[0]);
  for (let i = 1; i < pts.length - 1; i++) g.arcTo(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], r);
  g.lineTo(...pts[pts.length - 1]);
}
const blob = (pts: P2[], r = 10) => (g: G2) => {
  const n = pts.length, m = (i: number): P2 => [(pts[i % n][0] + pts[(i + 1) % n][0]) / 2, (pts[i % n][1] + pts[(i + 1) % n][1]) / 2];
  g.moveTo(...m(n - 1));
  for (let i = 0; i < n; i++) g.arcTo(pts[i][0], pts[i][1], ...m(i), r), g.lineTo(...m(i));
  g.closePath();
};
const GLASS: Ink = { rough: 0.05 }, TRIM: Ink = { rough: 0.72 }, CHROME: Ink = { rough: 0.16, metal: 1 };

/** A window: black round the edge, dark within, with a hint of seats and somebody's coat. */
function pane(s: Sheet, pts: P2[], y0: number, y1: number, seats: P2[] = [], r = 12, seal = 7) {
  s.shape(blob(pts, r), '#07080a', { rough: 0.55 });
  const g = s.g, sky = g.createLinearGradient(0, y0, 0, y1);
  sky.addColorStop(0, '#1b2126'); sky.addColorStop(0.5, '#12171b'); sky.addColorStop(1, '#0b0e11');
  const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  const w = Math.max(...pts.map((p) => Math.abs(p[0] - cx))), h = Math.max(...pts.map((p) => Math.abs(p[1] - cy)));
  const inner = pts.map(([x, y]) => [cx + (x - cx) * (1 - seal / w), cy + (y - cy) * (1 - seal / h)] as P2);
  s.shape(blob(inner, r * 0.8), sky, GLASS);
  g.save();
  g.beginPath(); blob(inner, r * 0.8)(g); g.clip();
  g.fillStyle = '#23272b';
  for (const [x, k] of seats) {
    g.beginPath(); g.roundRect(x - 26 * k, y1 - h * 1.02, 52 * k, h * 2, 14 * k); g.fill();
    g.beginPath(); g.roundRect(x - 15 * k, y1 - h * 1.5, 30 * k, h * 0.5, 9 * k); g.fill();
  }
  g.restore();
}

/** A headlamp: a clear cover over black, with a projector and a reflector in it, and the running light. */
function headlamp(s: Sheet, pts: P2[], bulbs: [number, number, number][], drl: P2[]) {
  s.shape(blob(pts, 9), '#14171a', { rough: 0.08 });
  for (const [x, y, r] of bulbs) {
    const g = s.g.createRadialGradient(x, y, r * 0.1, x, y, r);
    g.addColorStop(0, '#f8fafc'); g.addColorStop(0.3, '#c9d0d6'); g.addColorStop(0.55, '#59626a'); g.addColorStop(0.8, '#dfe5ea'); g.addColorStop(1, '#30363b');
    s.shape((c) => c.arc(x, y, r, 0, TAU), g, { rough: 0.1, metal: 0.5 });
  }
  s.line((g) => smooth(g, drl, 8), 5, '#f2f6fa', { rough: 0.1 });
}
/** A tail lamp: red, ribbed, with a clear bit for reversing. */
function tailLamp(s: Sheet, pts: P2[], clear: [number, number, number, number]) {
  s.shape(blob(pts, 9), '#7d0a10', { rough: 0.1 });
  const g = s.g;
  g.save(); g.beginPath(); blob(pts, 9)(g); g.clip();
  g.globalAlpha = 0.45;
  for (let i = -30; i < 60; i++) { g.fillStyle = i % 2 ? '#d1202a' : '#4c0408'; g.fillRect(pts[0][0] - 300 + i * 9, pts[0][1] - 300, 5, 600); }
  g.restore();
  s.box(clear[0], clear[1], clear[2], clear[3], 5, '#e9ecee', { rough: 0.1 });
  s.line(blob(pts, 9), 2.5, '#1c0304', { rough: 0.3 });
}
function mesh(s: Sheet, x0: number, y0: number, x1: number, y1: number, r: number, slats = 7) {
  s.box(x0, y0, x1, y1, r, '#0a0b0c', { rough: 0.8 });
  s.g.save(); s.g.beginPath(); s.g.roundRect(x0, y0, x1 - x0, y1 - y0, r); s.g.clip();
  s.g.fillStyle = '#25282b';
  for (let y = y0 + 3; y < y1; y += slats) s.g.fillRect(x0, y, x1 - x0, Math.max(1.5, slats * 0.35));
  s.g.restore();
}
/** Road dirt: thrown up behind the wheels and along the sills. */
function grime(s: Sheet, m: SheetMap, sh: Shape) {
  for (const [g, k] of [[s.g, 1], [s.h, 0]] as [G2, number][]) {
    const yb = m.y(sh.sill), t = g.createLinearGradient(0, yb - 0.34 * m.PX, 0, yb);
    const c = (a: number) => (k ? `rgba(74,66,54,${a})` : `rgba(90,190,0,${a})`);
    t.addColorStop(0, c(0)); t.addColorStop(0.55, c(0.12)); t.addColorStop(1, c(0.5));
    g.fillStyle = t;
    g.fillRect(0, yb - 0.34 * m.PX, 2048, m.rowG - 8 - yb + 0.34 * m.PX);
    for (const w of sh.wheels) {
      const x = m.side(w - sh.arch - 0.04), y = m.y(sh.sill + 0.12), r = 0.3 * m.PX, q0 = g.createRadialGradient(x, y, 4, x, y, r);
      q0.addColorStop(0, c(0.4)); q0.addColorStop(1, c(0));
      g.fillStyle = q0;
      g.fillRect(x - r, y - r, r * 2, m.rowG - 8 - y + r);
    }
  }
}

// ------------------------------------------------------------------ what's what
export type CarKind = 'hatch' | 'suv' | 'van' | 'taxi';
const SHAPES: Record<CarKind, Shape> = {
  hatch: {
    f: 2.1, r: -2.0, w: 0.885, cf: [0.3, 0.36], cr: [0.3, 0.26], bf: 0.1, br: 0.05, wheels: [-1.27, 1.31], wheel: 0.315, arch: 0.362, sill: 0.19,
    shoulder: [[-2, 0.93], [-1.2, 0.925], [0, 0.885], [1.0, 0.845], [1.6, 0.79], [2.1, 0.7]],
    belt: [[-1.95, 1.0], [-1.0, 0.975], [0.2, 0.93], [0.9, 0.92]],
    nose: [[0, 0.07], [0.2, 0.015], [0.4, 0], [0.62, 0.03], [0.85, 0.1], [1, 0.2]], tail: [[0, 0.08], [0.22, 0.0], [0.42, 0.01], [0.6, 0.07], [1, 0.11]],
    glass: { f: 0.93, r: -1.83, w: 0.762, f1: 0.2, r1: -1.5, w1: 0.585, top: 1.415, crown: 0.055, bulge: 0.028, bow: 0.16 }, bonnet: 0.052, spokes: 'twin',
  },
  suv: {
    f: 2.24, r: -2.18, w: 0.93, cf: [0.33, 0.32], cr: [0.28, 0.24], bf: 0.07, br: 0.04, wheels: [-1.33, 1.38], wheel: 0.365, arch: 0.425, sill: 0.27,
    shoulder: [[-2.2, 1.1], [-1.2, 1.09], [0, 1.06], [1.0, 1.03], [1.7, 0.99], [2.24, 0.9]],
    belt: [[-2.1, 1.16], [-1.0, 1.14], [0.2, 1.11], [1.0, 1.1]],
    nose: [[0, 0.1], [0.2, 0.02], [0.4, 0], [0.7, 0.02], [0.88, 0.06], [1, 0.15]], tail: [[0, 0.12], [0.2, 0.01], [0.4, 0], [0.6, 0.05], [1, 0.08]],
    glass: { f: 1.02, r: -2.04, w: 0.805, f1: 0.34, r1: -1.8, w1: 0.63, top: 1.64, crown: 0.05, bulge: 0.026, bow: 0.14 }, bonnet: 0.05, spokes: 'five',
  },
  van: {
    f: 2.72, r: -2.6, w: 1.0, cf: [0.45, 0.36], cr: [0.09, 0.09], bf: 0.1, br: 0.0, wheels: [-1.55, 1.75], wheel: 0.345, arch: 0.41, sill: 0.3,
    shoulder: [[-2.6, 1.17], [0.4, 1.17], [1.4, 1.14], [2.1, 1.08], [2.72, 0.98]],
    belt: [[-2.55, 1.2], [0.4, 1.2], [1.6, 1.2], [2.2, 1.22]],
    nose: [[0, 0.08], [0.2, 0.01], [0.4, 0], [0.7, 0.05], [1, 0.2]], tail: [[0, 0.0], [1, 0.0]],
    glass: { f: 1.92, r: -2.58, w: 0.948, f1: 1.12, r1: -2.54, w1: 0.84, top: 2.2, crown: 0.07, bulge: 0.02, bow: 0.17 }, bonnet: 0.04, round: 0.012, spokes: 'steel',
  },
  taxi: {
    f: 2.28, r: -2.22, w: 0.89, cf: [0.34, 0.34], cr: [0.34, 0.3], bf: 0.1, br: 0.06, wheels: [-1.36, 1.44], wheel: 0.335, arch: 0.385, sill: 0.25,
    shoulder: [[-2.2, 1.0], [-1.4, 1.05], [0, 1.045], [1.0, 1.02], [1.75, 0.97], [2.28, 0.88]],
    belt: [[-2.1, 1.1], [-1.0, 1.1], [0.5, 1.09], [1.0, 1.09]],
    nose: [[0, 0.02], [0.18, 0], [0.36, 0.02], [0.42, 0.08], [0.85, 0.1], [1, 0.19]], tail: [[0, 0.03], [0.2, 0], [0.38, 0.02], [0.46, 0.08], [1, 0.16]],
    glass: { f: 0.98, r: -1.98, w: 0.768, f1: 0.62, r1: -1.72, w1: 0.67, top: 1.72, crown: 0.1, bulge: 0.03, bow: 0.13 }, bonnet: 0.06, spokes: 'steel',
  },
};

type Artist = (s: Sheet, m: SheetMap, sh: Shape) => void;
/** Doors, sills and flaps: what every side has. */
function doors(s: Sheet, m: SheetMap, sh: Shape, posts: number[], o: { flap?: number; black?: number } = {}) {
  const lo = sh.sill + 0.075, hi = (x: number) => curve(sh.shoulder)(x) - 0.004;
  s.rect(m.side(sh.wheels[1] - sh.arch), m.y(sh.sill + (o.black ?? 0.05)), m.side(sh.wheels[0] + sh.arch), m.y(sh.sill - 0.05), '#121315', TRIM);
  posts.forEach((x, i) => {
    const last = i === posts.length - 1 && x < sh.wheels[0] + sh.arch + 0.32;
    if (last) {
      // the back door's cut round the wheel
      const w = sh.wheels[0], R = sh.arch + 0.07, a: P2[] = [[m.side(x), m.y(hi(x))]], t0 = Math.acos(clamp((x - w) / R, -1, 1)), t1 = Math.asin(clamp((lo - sh.wheel) / R, -1, 1));
      for (let k = 0; k <= 10; k++) { const t = lerp(t0, t1, k / 10); a.push([m.side(w + R * Math.cos(t)), m.y(sh.wheel + R * Math.sin(t))]); }
      s.gap(a, 3, 0);
    } else s.gap([[m.side(x), m.y(hi(x))], [m.side(x + 0.01), m.y(lerp(lo, hi(x), 0.5))], [m.side(x), m.y(lo)]]);
  });
  s.gap([[m.side(posts[0]), m.y(lo)], [m.side(sh.wheels[0] + sh.arch + 0.06), m.y(lo)]], 2.5);
  if (o.flap) s.line((g) => g.roundRect(m.side(o.flap!) - 0.075 * m.PX, m.y(hi(o.flap!) - 0.06), 0.15 * m.PX, 0.15 * m.PX, 16), 2.4, '#101112', { rough: 0.8 });
}

const ART: Record<CarKind, Artist> = {
  hatch(s, m, sh) {
    const Y = m.y, F = m.front, S = m.side, R = m.rear;
    // the nose
    s.rect(0, Y(0.225), S(1.7), Y(0.1), '#15171a', TRIM);
    mesh(s, 0, Y(0.42), F(0.5), Y(0.27), 14);
    s.shape(blob([[F(0.55), Y(0.43)], [F(0.76), Y(0.42)], [F(0.73), Y(0.29)], [F(0.55), Y(0.27)]], 9), '#0c0d0f', TRIM);
    s.shape((g) => g.arc(F(0.66), Y(0.35), 0.035 * m.PX, 0, TAU), '#c9d1d8', { rough: 0.1, metal: 0.4 });
    mesh(s, 0, Y(0.645), F(0.46), Y(0.565), 5, 6);
    s.line((g) => { g.moveTo(0, Y(0.605)); g.lineTo(F(0.45), Y(0.61)); }, 4, '#d6dade', CHROME);
    headlamp(s, [[F(0.47), Y(0.665)], [F(0.74), Y(0.69)], [S(1.64), Y(0.755)], [S(1.7), Y(0.7)], [F(0.8), Y(0.585)], [F(0.5), Y(0.56)]], [[F(0.585), Y(0.62), 0.043 * m.PX], [F(0.72), Y(0.64), 0.04 * m.PX]], [[F(0.5), Y(0.572)], [F(0.79), Y(0.6)], [S(1.69), Y(0.7)]]);
    s.gap([[0, Y(0.685)], [F(0.45), Y(0.69)]], 3);
    s.gap([[S(1.735), Y(0.66)], [S(1.7), Y(0.5)]], 3);
    // the sides
    doors(s, m, sh, [0.86, -0.2, -1.0], { flap: -1.5 });
    s.box(S(1.02) - 14, Y(0.72) - 7, S(1.02) + 14, Y(0.72) + 7, 6, '#e88420', { rough: 0.15 });
    // the tail
    s.rect(R(0.8), Y(0.33), m.end + 20, Y(0.1), '#141618', TRIM);
    s.gap([[m.tailCorner - 0.12 * m.PX, Y(0.53)], [R(0.66), Y(0.53)], [m.end, Y(0.5)]], 3);
    s.gap([[R(0.62), Y(0.96)], [R(0.64), Y(0.7)], [R(0.6), Y(0.52)]], 3);
    s.shape(blob([[R(0.31), Y(0.68)], [m.end + 40, Y(0.68)], [m.end + 40, Y(0.545)], [R(0.31), Y(0.545)]], 10), 'rgba(0,0,0,0.35)', { paint: 1, rough: 0.4 });
    tailLamp(s, [[S(-1.72), Y(0.9)], [R(0.5), Y(0.86)], [R(0.5), Y(0.7)], [R(0.78), Y(0.67)], [S(-1.76), Y(0.74)]], [R(0.6), Y(0.755), R(0.52), Y(0.715)]);
    s.box(R(0.72), Y(0.4), R(0.52), Y(0.37), 4, '#a0141a', { rough: 0.1 });
    s.shape((g) => g.arc(m.end, Y(0.79), 0.045 * m.PX, 0, TAU), '#cfd4d8', CHROME);
    s.line((g) => { g.moveTo(R(0.24), Y(0.715)); g.lineTo(m.end, Y(0.715)); }, 7, '#d3d7da', CHROME);
    // glass
    const V = m.v, B = m.gside, W = m.gfront, K = m.grear;
    pane(s, [[-60, V(0.98)], [W(0.6), V(0.97)], [W(0.655), V(0.02)], [-60, V(0.0)]], V(1), V(0), [[W(0.36), 1.25]], 20, 8);
    for (const z of [0.02, 0.5]) s.line((g) => { g.moveTo(W(z), V(0.03)); g.lineTo(W(z + 0.36) - 40, V(0.09)); }, 4, '#050506', { rough: 0.8 });
    pane(s, [[B(0.5), V(0.13)], [B(0.19), V(0.94)], [B(-0.21), V(0.95)], [B(-0.21), V(0.06)]], V(1), V(0), [[B(-0.12), 1]], 9);
    pane(s, [[B(-0.27), V(0.95)], [B(-1.16), V(0.92)], [B(-1.2), V(0.12)], [B(-0.95), V(0.06)], [B(-0.27), V(0.06)]], V(1), V(0), [[B(-0.95), 1]], 14);
    pane(s, [[K(0.52), V(0.9)], [m.gend + 60, V(0.92)], [m.gend + 60, V(0.1)], [K(0.6), V(0.12)]], V(1), V(0), [[K(0.36), 1.1]], 18);
    for (let i = 1; i < 9; i++) s.wash((g) => g.rect(K(0.56), V(0.1 + i * 0.085), 400, 1), 'rgba(150,90,50,0.35)');
    s.line((g) => { g.moveTo(m.gend - 4, V(0.04)); g.lineTo(K(0.34), V(0.14)); }, 6, '#050506', { rough: 0.8 });
    s.gap([[B(0.62), V(-0.02)], [B(0.3), V(1)]], 2);
  },
  suv(s, m, sh) {
    const Y = m.y, F = m.front, S = m.side, R = m.rear;
    // black round the arches and along the bottom
    s.rect(0, Y(0.36), m.end + 20, Y(0.1), '#17191b', TRIM);
    for (const w of sh.wheels) for (const g of [0]) s.line((c) => c.arc(S(w), Y(sh.wheel), (sh.arch + 0.02 + g) * m.PX, Math.PI, TAU), 0.09 * m.PX, '#17191b', TRIM);
    mesh(s, 0, Y(0.56), F(0.46), Y(0.4), 10);
    s.box(0, Y(0.355), F(0.36), Y(0.29), 8, '#b9bdc0', { rough: 0.4, metal: 0.6 });
    s.shape((g) => g.arc(F(0.67), Y(0.46), 0.05 * m.PX, 0, TAU), '#c9d1d8', { rough: 0.1, metal: 0.4 });
    mesh(s, 0, Y(0.83), F(0.42), Y(0.67), 14, 12);
    s.line((g) => g.roundRect(-60, Y(0.83), F(0.42) + 60, 0.16 * m.PX, 14), 6, '#d6dade', CHROME);
    headlamp(s, [[F(0.45), Y(0.85)], [F(0.76), Y(0.87)], [S(1.78), Y(0.88)], [S(1.84), Y(0.8)], [F(0.8), Y(0.72)], [F(0.45), Y(0.71)]], [[F(0.56), Y(0.785), 0.048 * m.PX], [F(0.71), Y(0.795), 0.045 * m.PX]], [[F(0.47), Y(0.724)], [F(0.79), Y(0.735)], [S(1.83), Y(0.8)]]);
    s.gap([[0, Y(0.88)], [F(0.5), Y(0.885)]], 3);
    s.gap([[S(1.85), Y(0.8)], [S(1.84), Y(0.6)]], 3);
    doors(s, m, sh, [0.96, -0.14, -1.06], { flap: -1.62, black: 0.13 });
    s.gap([[m.tailCorner - 0.12 * m.PX, Y(0.64)], [R(0.7), Y(0.64)], [m.end, Y(0.6)]], 3);
    s.gap([[R(0.68), Y(1.14)], [R(0.7), Y(0.85)], [R(0.66), Y(0.63)]], 3);
    tailLamp(s, [[S(-1.88), Y(1.06)], [R(0.52), Y(1.03)], [R(0.52), Y(0.88)], [R(0.8), Y(0.84)], [S(-1.92), Y(0.88)]], [R(0.64), Y(0.94), R(0.54), Y(0.9)]);
    s.shape(blob([[R(0.33), Y(0.84)], [m.end + 40, Y(0.84)], [m.end + 40, Y(0.69)], [R(0.33), Y(0.69)]], 10), 'rgba(0,0,0,0.35)', { paint: 1, rough: 0.4 });
    s.box(R(0.74), Y(0.5), R(0.5), Y(0.465), 4, '#a0141a', { rough: 0.1 });
    s.shape((g) => g.arc(m.end, Y(0.96), 0.045 * m.PX, 0, TAU), '#cfd4d8', CHROME);
    const V = m.v, B = m.gside, W = m.gfront, K = m.grear;
    pane(s, [[-60, V(0.98)], [W(0.66), V(0.97)], [W(0.71), V(0.02)], [-60, V(0.0)]], V(1), V(0), [[W(0.38), 1.25]], 20, 8);
    for (const z of [0.02, 0.5]) s.line((g) => { g.moveTo(W(z), V(0.03)); g.lineTo(W(z + 0.38) - 40, V(0.09)); }, 4, '#050506', { rough: 0.8 });
    pane(s, [[B(0.62), V(0.1)], [B(0.32), V(0.93)], [B(-0.15), V(0.94)], [B(-0.15), V(0.06)]], V(1), V(0), [[B(-0.05), 1]], 9);
    pane(s, [[B(-0.21), V(0.94)], [B(-1.1), V(0.93)], [B(-1.16), V(0.06)], [B(-0.21), V(0.06)]], V(1), V(0), [[B(-0.98), 1]], 9);
    pane(s, [[B(-1.24), V(0.93)], [B(-1.68), V(0.9)], [B(-1.76), V(0.14)], [B(-1.28), V(0.06)]], V(1), V(0), [], 14);
    pane(s, [[K(0.6), V(0.9)], [m.gend + 60, V(0.92)], [m.gend + 60, V(0.1)], [K(0.68), V(0.12)]], V(1), V(0), [[K(0.38), 1.1]], 18);
    s.line((g) => { g.moveTo(m.gend - 4, V(0.04)); g.lineTo(K(0.36), V(0.14)); }, 6, '#050506', { rough: 0.8 });
  },
  van(s, m, sh) {
    const Y = m.y, F = m.front, S = m.side, R = m.rear, V = m.v, B = m.gside, W = m.gfront, K = m.grear;
    s.rect(0, Y(0.62), S(2.3), Y(0.1), '#1c1e20', TRIM);
    s.rect(S(1.2), Y(0.38), m.end + 20, Y(0.1), '#1c1e20', TRIM);
    mesh(s, 0, Y(0.52), F(0.6), Y(0.4), 10);
    mesh(s, 0, Y(0.86), F(0.5), Y(0.68), 12, 13);
    s.shape((g) => g.ellipse(0, Y(0.77), 0.09 * m.PX, 0.05 * m.PX, 0, 0, TAU), '#c3cad0', CHROME);
    headlamp(s, [[F(0.55), Y(0.93)], [F(0.82), Y(0.99)], [S(2.24), Y(1.03)], [S(2.32), Y(0.86)], [F(0.8), Y(0.7)], [F(0.56), Y(0.68)]], [[F(0.67), Y(0.81), 0.07 * m.PX], [F(0.82), Y(0.88), 0.05 * m.PX]], [[F(0.58), Y(0.695)], [F(0.8), Y(0.715)]]);
    s.gap([[0, Y(0.95)], [F(0.5), Y(0.96)]], 3);
    // the cab door, the slider on its rail, a rubbing strip
    for (const x of [1.24, 0.28]) s.gap([[S(x), Y(1.18)], [S(x), Y(0.36)]], 3);
    s.gap([[S(-0.98), Y(1.18)], [S(-0.98), Y(0.42)]], 3);
    s.gap([[S(1.24), Y(0.4)], [S(-0.98), Y(0.42)]], 3);
    s.rect(S(1.24), Y(0.68), S(-2.45), Y(0.6), '#1c1e20', TRIM);
    s.line((g) => { g.moveTo(S(-0.98), Y(1.02)); g.lineTo(S(-2.4), Y(1.02)); }, 9, '#2a2d30', TRIM);
    // the back doors and tall lamps
    s.gap([[m.end - 2, Y(1.2)], [m.end - 2, Y(0.42)]], 4);
    s.gap([[R(0.86), Y(1.2)], [R(0.86), Y(0.44)], [m.end, Y(0.44)]], 3);
    tailLamp(s, [[R(0.985), Y(1.12)], [R(0.88), Y(1.12)], [R(0.88), Y(0.66)], [R(0.985), Y(0.66)]], [R(0.97), Y(0.86), R(0.89), Y(0.8)]);
    s.rect(R(0.16), Y(0.95), m.end - 14, Y(0.9), '#0d0e0f', TRIM);
    pane(s, [[-60, V(0.72)], [W(0.7), V(0.7)], [W(0.8), V(0.04)], [-60, V(0.02)]], V(0.8), V(0), [[W(0.48), 1.7]], 24, 9);
    for (const z of [0.05, 0.55]) s.line((g) => { g.moveTo(W(z), V(0.05)); g.lineTo(W(z + 0.4) - 30, V(0.1)); }, 5, '#050506', { rough: 0.8 });
    pane(s, [[B(1.28), V(0.12)], [B(1.0), V(0.66)], [B(0.36), V(0.66)], [B(0.36), V(0.04)], [B(1.24), V(0.04)]], V(0.7), V(0), [[B(0.52), 1.5]], 12, 7);
    s.gap([[B(1.38), V(0)], [B(1.06), V(0.76)], [B(0.28), V(0.76)], [B(0.28), V(0)]], 3);
    s.gap([[B(0.22), V(0)], [B(0.22), V(0.84)], [B(-0.98), V(0.84)], [B(-0.98), V(0)]], 3);
    s.line((g) => { g.moveTo(B(0.3), V(0.86)); g.lineTo(B(-1.0), V(0.86)); }, 6, '#2a2d30', TRIM);
    s.gap([[m.gend - 2, V(0)], [m.gend - 2, V(0.93)]], 4);
    s.gap([[K(0.8), V(0)], [K(0.76), V(0.93)], [m.gend, V(0.93)]], 3);
    pane(s, [[K(0.62), V(0.62)], [K(0.12), V(0.62)], [K(0.12), V(0.1)], [K(0.66), V(0.1)]], V(0.65), V(0), [], 14);
  },
  taxi(s, m, sh) {
    const Y = m.y, F = m.front, S = m.side, R = m.rear, V = m.v, B = m.gside, W = m.gfront, K = m.grear;
    s.rect(0, Y(0.56), S(1.86), Y(0.53), '#c9ced2', CHROME);
    s.rect(R(0.86), Y(0.56), m.end + 20, Y(0.53), '#c9ced2', CHROME);
    mesh(s, 0, Y(0.47), F(0.5), Y(0.34), 12);
    s.shape((g) => g.arc(F(0.68), Y(0.4), 0.05 * m.PX, 0, TAU), '#c9d1d8', { rough: 0.1, metal: 0.4 });
    // the proud chrome grille, and round lamps either side of it
    s.box(-40, Y(0.9), F(0.33), Y(0.59), 22, '#d4d8db', CHROME);
    mesh(s, -40, Y(0.875), F(0.29), Y(0.61), 16, 11);
    s.line((g) => { g.moveTo(0, Y(0.875)); g.lineTo(0, Y(0.61)); }, 7, '#d4d8db', CHROME);
    s.shape((g) => g.arc(F(0.585), Y(0.74), 0.125 * m.PX, 0, TAU), '#d4d8db', CHROME);
    const x = F(0.585), y = Y(0.74), r = 0.108 * m.PX, gr = s.g.createRadialGradient(x, y - 6, 2, x, y, r);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.25, '#a9b3ba'); gr.addColorStop(0.6, '#e8edf0'); gr.addColorStop(0.85, '#7c868d'); gr.addColorStop(1, '#2a2e31');
    s.shape((g) => g.arc(x, y, r, 0, TAU), gr, { rough: 0.08, metal: 0.3 });
    s.box(F(0.75), Y(0.79), F(0.82), Y(0.69), 12, '#e88420', { rough: 0.12 });
    s.gap([[F(0.36), Y(0.905)], [F(0.5), Y(0.91)], [S(1.7), Y(0.93)]], 3);
    doors(s, m, sh, [1.0, 0.02, -1.0], { flap: -1.75 });
    tailLamp(s, [[R(0.86), Y(0.92)], [R(0.7), Y(0.92)], [R(0.68), Y(0.66)], [R(0.86), Y(0.66)]], [R(0.83), Y(0.73), R(0.72), Y(0.68)]);
    s.gap([[R(0.62), Y(1.06)], [R(0.64), Y(0.8)], [R(0.6), Y(0.6)], [m.end, Y(0.58)]], 3);
    s.box(R(0.76), Y(0.42), R(0.56), Y(0.385), 4, '#a0141a', { rough: 0.1 });
    pane(s, [[-60, V(0.94)], [W(0.64), V(0.93)], [W(0.68), V(0.04)], [-60, V(0.02)]], V(1), V(0), [[W(0.4), 1.3]], 26, 8);
    for (const z of [0.02, 0.46]) s.line((g) => { g.moveTo(W(z), V(0.05)); g.lineTo(W(z + 0.36) - 30, V(0.1)); }, 4, '#050506', { rough: 0.8 });
    pane(s, [[B(0.74), V(0.07)], [B(0.62), V(0.9)], [B(0.09), V(0.91)], [B(0.09), V(0.07)]], V(1), V(0), [[B(0.2), 1]], 14);
    pane(s, [[B(-0.05), V(0.91)], [B(-0.94), V(0.91)], [B(-0.94), V(0.07)], [B(-0.05), V(0.07)]], V(1), V(0), [], 14);
    pane(s, [[B(-1.06), V(0.9)], [B(-1.46), V(0.86)], [B(-1.5), V(0.12)], [B(-1.06), V(0.07)]], V(1), V(0), [[B(-1.35), 1]], 18);
    pane(s, [[K(0.46), V(0.84)], [m.gend + 60, V(0.86)], [m.gend + 60, V(0.12)], [K(0.52), V(0.14)]], V(1), V(0), [[K(0.3), 1.1]], 24);
    for (const px of [1.0, 0.02, -1.0]) s.gap([[B(px * 0.93 + 0.02), V(0)], [B(px * 0.86 + 0.02), V(0.96)]], 2.4);
  },
};

// ------------------------------------------------------------------ putting one together
const skins = new Map<string, { geo: THREE.BufferGeometry; mat: THREE.Material; at: ReturnType<typeof skin>['at']; map: SheetMap }>();
function skinOf(kind: CarKind, livery = '') {
  const key = `${kind}|${livery}`;
  let v = skins.get(key);
  if (v) return v;
  const sh = SHAPES[kind], k = skin(sh), s = new Sheet();
  ART[kind](s, k.map, sh);
  s.line((g) => k.map.lid.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y - 9))), 2.4, '#08090a', { rough: 0.9 });
  if (new URLSearchParams(location.search).has('sheet')) (window as any).sheet = s.c.toDataURL('image/png');
  if (livery === 'polis') battenburg(s, k.map, sh);
  grime(s, k.map, sh);
  const tex = (c: HTMLCanvasElement, srgb: boolean) => {
    let from = c;
    if (QUALITY.texScale < 1) { from = canvas(c.width / 2, c.height / 2); from.getContext('2d')!.drawImage(c, 0, 0, c.width / 2, c.height / 2); }
    const t = new THREE.CanvasTexture(from);
    t.flipY = false;
    t.anisotropy = PLATFORM.mobile ? 4 : 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const map = tex(s.c, true), orm = tex(s.m, false);
  const mat = new THREE.MeshStandardMaterial({ map, roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1, vertexColors: true });
  mat.userData.both = true;
  mat.onBeforeCompile = (p) => {
    p.vertexShader = p.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n\tvColor.rgb *= vColor.rgb;');
    p.fragmentShader = p.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb *= texture2D(map, vMapUv).rgb * mix(vec3(1.0), vColor.rgb, min(1.0, texture2D(roughnessMap, vRoughnessMapUv).r * 2.4));').replace('#include <color_fragment>', '');
    shade(mat, p);
  };
  mat.customProgramCacheKey = () => `car|${shadeKey(mat)}`;
  envReady(mat, 1);
  v = { geo: k.geo, mat, at: k.at, map: k.map };
  skins.set(key, v);
  return v;
}

/** The polis colours: big blue and yellow checks down the side, red and yellow chevrons on the back. */
function battenburg(s: Sheet, m: SheetMap, sh: Shape) {
  const top = 0.83, h = 0.15, x0 = sh.wheels[1] + 0.1, w = 0.4, ink: Ink = { rough: 0.3 };
  const g = [s.g, s.h];
  for (const c of g) c.save();
  // leave the lamps and the arches alone
  for (const c of g) { c.beginPath(); c.rect(m.side(1.62), 0, m.side(-1.7) - m.side(1.62), 1024); c.clip(); }
  for (let i = -1; i < 9; i++) for (const j of [0, 1]) s.rect(m.side(x0 - i * w), m.y(top - j * h), m.side(x0 - (i + 1) * w), m.y(top - (j + 1) * h), (i + j) % 2 ? '#1c3fae' : '#d8ea1c', ink);
  for (const c of g) c.restore();
  for (const c of g) { c.save(); c.beginPath(); c.rect(m.rear(0.6), m.y(0.52), m.end - m.rear(0.6) + 8, m.y(0.36) - m.y(0.52)); c.clip(); }
  for (let i = 0; i < 12; i++) {
    const x = m.end - i * 60, y0 = m.y(0.53), y1 = m.y(0.35);
    s.shape(blob([[x, y0], [x - 30, y0], [x - 90, y1], [x - 60, y1]], 1), '#d01c1c', ink);
    s.shape(blob([[x - 30, y0], [x - 60, y0], [x - 120, y1], [x - 90, y1]], 1), '#e8e01c', ink);
  }
  for (const c of g) c.restore();
  // shut lines over the top of it
  doors(s, m, sh, sh === SHAPES.suv ? [0.96, -0.14, -1.06] : [0.86, -0.2, -1.0], { black: sh === SHAPES.suv ? 0.13 : 0.05 });
}

/** A wheel standing upright with its axle along Z and its good side out (+Z). */
function wheel(r: number, w: number, kind: Shape['spokes']) {
  const p = new Parts(), h = w / 2, tyre = color(0x141517, 0.9), alloy = color(kind === 'steel' ? 0x9da3a8 : 0xb7bcc1, 0.34, 0.75), dark = color(0x1b1d1f, 0.7), disc = color(0x8d9296, 0.35, 0.8);
  const R = r * 0.665, X: V3 = [Math.PI / 2, 0, 0];
  // tyre: beads, bulging walls, squared shoulders, three grooves round the tread
  p.add(lathe([[R, -h * 0.78], [R * 1.02, -h * 0.92], [r * 0.84, -h * 1.03], [r * 0.95, -h * 0.98], [r * 0.99, -h * 0.84], [r, -h * 0.5], [r * 0.975, -h * 0.46], [r * 0.975, -h * 0.4], [r, -h * 0.36], [r, -h * 0.06], [r * 0.975, -h * 0.03], [r * 0.975, h * 0.03], [r, h * 0.06], [r, h * 0.36], [r * 0.975, h * 0.4], [r * 0.975, h * 0.46], [r, h * 0.5], [r * 0.99, h * 0.84], [r * 0.95, h * 0.98], [r * 0.84, h * 1.03], [R * 1.02, h * 0.92], [R, h * 0.78]], q(36, 16), { cap: 'none', crease: 40 }), tyre, null, X);
  // the rim: its lip, and the barrel going back into the dark
  const barrel = lathe([[R * 0.9, -h * 0.7], [R * 0.88, h * 0.3], [R * 0.93, h * 0.8], [R * 0.985, h * 0.94], [R * 1.03, h * 0.93], [R * 1.03, h * 0.84]], q(32, 16), { cap: 'none', crease: 40 });
  // seen from inside
  const ix = barrel.index!.array as Uint16Array, nn = barrel.getAttribute('normal').array as Float32Array;
  for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; }
  for (let i = 0; i < nn.length; i++) nn[i] *= -1;
  p.add(barrel, alloy, null, X);
  p.add(cyl(R * 0.9, R * 0.9, 0.01, q(24, 12)), dark, [0, 0, -h * 0.5], X);
  p.add(cyl(R * 0.68, R * 0.68, 0.02, q(24, 12)), disc, [0, 0, -h * 0.05], X);
  p.add(cyl(R * 0.36, R * 0.36, 0.06, q(16, 10)), dark, [0, 0, 0], X);
  const at = (a: number) => new THREE.Matrix4().makeRotationZ(a);
  if (kind === 'steel') {
    // a plastic trim: a dish with slots
    p.add(lathe([[R * 0.93, h * 0.8], [R * 0.8, h * 0.94], [R * 0.45, h * 0.98], [R * 0.3, h * 1.06], [0.0001, h * 1.08]], q(30, 14), { cap: 'none' }), alloy, null, X);
    for (let i = 0; i < 9; i++) p.add(rbox(R * 0.3, R * 0.13, 0.012, 0.005, 1), dark, at((i / 9) * TAU).multiply(new THREE.Matrix4().makeTranslation(R * 0.68, 0, h * 0.955)));
    return p;
  }
  const n = 5, twin = kind === 'twin';
  for (let i = 0; i < n; i++) for (const e of twin ? [-1, 1] : [0]) {
    const spoke = loft([
      { t: R * 0.16, w: twin ? 0.018 : 0.034, d: 0.02, x: h * 0.8 }, { t: R * 0.4, w: twin ? 0.0135 : 0.026, d: 0.017, x: h * 0.76 }, { t: R * 0.75, w: twin ? 0.0125 : 0.024, d: 0.015, x: h * 0.78 }, { t: R * 0.965, w: twin ? 0.018 : 0.036, d: 0.014, x: h * 0.86 },
    ], { seg: 8, sub: PLATFORM.mobile ? 0 : 1, n: 3.4, cap: 'none' });
    // the loft's front (+X) turned to face out along the axle
    p.add(spoke, alloy, at((i / n) * TAU + e * (twin ? 0.13 : 0)).multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2)).multiply(new THREE.Matrix4().makeRotationX(0)));
  }
  p.add(lathe([[R * 0.24, h * 0.55], [R * 0.23, h * 0.84], [R * 0.13, h * 0.9], [0.0001, h * 0.92]], q(18, 10), { cap: 'none', crease: 40 }), alloy, null, X);
  for (let i = 0; i < 5; i++) p.add(cyl(0.008, 0.008, 0.012, 6), dark, [Math.cos((i / 5) * TAU + 0.6) * R * 0.18, Math.sin((i / 5) * TAU + 0.6) * R * 0.18, h * 0.88], X);
  return p;
}

// number plates, all on the one sheet: white for the front, yellow for the back
const PLATES = ['SC07 TCH', 'H44 GGS', 'SK00 SHH', 'BR43 SNW', 'SN05 BAM', 'W33 JMY', 'L31 THH', 'N0 BRKS'];
let plateMat: THREE.Material | null = null;
function plates() {
  if (plateMat) return plateMat;
  const c = canvas(1024, 1024), g = c.getContext('2d')!;
  PLATES.forEach((t, i) => [0, 1].forEach((k) => {
    const x = k * 512, y = i * 128;
    g.fillStyle = k ? '#f0c619' : '#f3f3ee';
    g.fillRect(x, y, 512, 128);
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 3; g.strokeRect(x + 5, y + 5, 502, 118);
    g.fillStyle = '#0c0d0e';
    g.font = '700 98px "Barlow Condensed", "Oswald", "Arial Narrow", Arial, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(t, x + 256, y + 68, 450);
  }));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return (plateMat = envReady(new THREE.MeshStandardMaterial({ map: t, roughness: 0.35 }), 0.4));
}
function plate(p: Parts, i: number, rear: boolean, at: V3, lean = 0) {
  const g = new THREE.PlaneGeometry(0.52, 0.111), uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let k = 0; k < 4; k++) uv.setXY(k, (uv.getX(k) + (rear ? 1 : 0)) / 2, 1 - ((1 - uv.getY(k)) + (i % PLATES.length)) / PLATES.length);
  p.add(rbox(0.014, 0.12, 0.535, 0.004, 1), color(0x111214, 0.6), [at[0] - (rear ? -0.008 : 0.008), at[1], at[2]], [0, 0, rear ? -lean : lean]);
  p.add(g, plates(), at, [0, rear ? -Math.PI / 2 : Math.PI / 2, 0]);
}

/** One car, standing on its wheels. `n` picks its number plate. */
export function car(kind: CarKind, tint: number, n = 0, livery = '') {
  return model(`car|${kind}|${tint}|${n % PLATES.length}|${livery}`, () => {
    const s = SHAPES[kind], k = skinOf(kind, livery), p = new Parts();
    const black = color(0x131416, 0.75), under = color(0x0a0b0c, 0.95), chrome = color(0xc4c9cf, 0.2, 0.85), body = color(tint, 0.24), mirror = color(0x9fb0bd, 0.05, 1);
    // underneath: a dark tray, and the arches going in over the wheels
    const [xr, xf] = s.wheels, A = s.arch, zi = s.w - 0.42;
    p.add(rbox(s.f - s.r - 0.3, 0.12, s.w * 2 - 0.86, 0.03, 1), under, [(s.f + s.r) / 2, s.sill + 0.07, 0]).add(rbox(s.f - s.r - 0.95, 0.12, s.w * 2 - 0.2, 0.03, 1), under, [(s.f + s.r) / 2, s.sill + 0.06, 0]);
    p.add(rbox(xf - xr - A * 2, 0.5, s.w * 2 - 0.16, 0.02, 1), under, [(xf + xr) / 2, s.sill + 0.25, 0]);
    for (const x of [xr, xf]) {
      p.add(rbox(A * 2 + 0.1, A + 0.12, zi * 2, 0.02, 1), under, [x, s.wheel + A / 2, 0]);
      for (const z of [1, -1]) {
        const arch: [number, number][] = [];
        for (let i = 0; i <= q(14, 8); i++) { const a = (i / q(14, 8)) * Math.PI; arch.push([x + Math.cos(a) * A, s.wheel + Math.sin(a) * A]); }
        arch.unshift([x + A, s.sill]); arch.push([x - A, s.sill]);
        p.add(liner(arch, zi, s.w - 0.012, z), under);
        // the lip of the arch, turned in
        const lip = arch.map(([ax, ay]) => [ax, ay, z * (k.at.zAt(clamp((ay - s.sill) / (k.at.shoulder(ax) - s.sill), 0, 1)) - 0.008)] as V3);
        p.add(pipe(lip, 0.011, { seg: 5, cap: false }), kind === 'suv' ? black : body);
        p.sub(wheel(s.wheel, kind === 'van' ? 0.21 : 0.205, s.spokes), [x, s.wheel, z * (s.w - 0.135)], z > 0 ? null : [0, Math.PI, 0]);
      }
    }
    // door mirrors and handles
    const mx = s.glass.f - (kind === 'van' ? 0.62 : kind === 'taxi' ? 0.2 : 0.36), my = k.at.belt(mx) + (kind === 'van' ? 0.2 : 0.075), shell = kind === 'van' ? black : body;
    for (const z of [1, -1]) {
      const zb = s.glass.w + 0.005, out = kind === 'van' ? 0.2 : 0.15;
      p.add(pipe([[mx - 0.01, my - 0.07, z * zb], [mx, my - 0.045, z * (zb + 0.07)], [mx, my - 0.02, z * (zb + out * 0.8)]], [0.022, 0.015, 0.018], { seg: 6 }), black);
      const tall = kind === 'van' ? 0.15 : 0.062;
      p.add(loft([{ t: -0.05, w: 0.095, d: tall * 0.92 }, { t: 0.0, w: 0.11, d: tall }, { t: 0.045, w: 0.085, d: tall * 0.75 }, { t: 0.07, w: 0.04, d: tall * 0.35 }], { axis: 'x', seg: q(14, 8), n: kind === 'van' ? 5 : 2.7, cap: ['flat', 'round'], sub: 1 }), shell, [mx, my, z * (zb + out)]);
      p.add(rbox(0.004, tall * 1.6, 0.17, 0.002, 1), mirror, [mx - 0.053, my, z * (zb + out)]);
    }
    const grips: Record<CarKind, number[]> = { hatch: [-0.05, -1.06], suv: [0.03, -0.94], van: [0.42, 0.06], taxi: [0.14, -0.14] };
    for (const x of grips[kind]) for (const z of [1, -1]) {
      const y = k.at.shoulder(x) - 0.115, h = (y - s.sill) / (k.at.shoulder(x) - s.sill), zz = k.at.zAt(h);
      p.add(rbox(0.19, 0.05, 0.006, 0.02), under, [x, y - 0.004, z * (zz - 0.001)]);
      p.add(pipe([[x - 0.09, y, z * (zz + 0.002)], [x - 0.055, y + 0.004, z * (zz + 0.03)], [x + 0.055, y + 0.004, z * (zz + 0.03)], [x + 0.09, y, z * (zz + 0.002)]], 0.0125, { seg: 6, bend: 0.03 }), kind === 'van' ? black : kind === 'taxi' ? chrome : body);
    }
    // plates
    const front: Record<CarKind, V3> = { hatch: [s.f - 0.026, 0.49, 0], suv: [s.f - 0.012, 0.62, 0], van: [s.f - 0.02, 0.61, 0], taxi: [s.f - 0.02, 0.555 - 0.02, 0] };
    const back: Record<CarKind, V3> = { hatch: [s.r + 0.012, 0.615, 0], suv: [s.r + 0.02, 0.765, 0], van: [s.r - 0.012, 0.55, 0], taxi: [s.r + 0.05, 0.7, 0] };
    plate(p, n, false, [front[kind][0] + 0.012, front[kind][1], 0]);
    plate(p, n, true, [back[kind][0] - 0.022, back[kind][1], 0]);
    // the odds and ends: aerial, exhaust, roof rails, a lit sign
    const rt = s.glass.top + s.glass.crown;
    if (kind === 'hatch' || kind === 'suv') p.add(loft([{ t: 0, w: 0.026, d: [0.03, 0.08] }, { t: 0.03, w: 0.016, d: [0.0, 0.07] }, { t: 0.055, w: 0.006, d: [-0.03, 0.065] }], { seg: 8, cap: 'round' }), body, [s.glass.r1 + 0.24, rt - 0.03, 0]);
    if (kind === 'suv') for (const z of [1, -1]) p.add(pipe([[0.12, s.glass.top - 0.005, z * 0.6], [0.05, s.glass.top + 0.06, z * 0.6], [-1.45, s.glass.top + 0.06, z * 0.6], [-1.54, s.glass.top - 0.005, z * 0.6]], 0.014, { seg: 6, bend: 0.05 }), chrome);
    if (kind === 'van') {
      p.add(rbox(0.36, 0.13, 1.9, 0.03), black, [s.r - 0.02, 0.36, 0]);
      for (const z of [-0.055, 0.055]) p.add(rbox(0.02, 0.05, 0.06, 0.01, 1), black, [s.r - 0.012, 1.0, z]);
    } else p.add(cyl(0.03, 0.03, 0.14, q(12, 8), true), color(0x8d9296, 0.3, 0.85), [s.r + 0.08, s.sill + 0.02, -0.5], [0, 0, Math.PI / 2]).add(cyl(0.024, 0.024, 0.01, 8), under, [s.r + 0.05, s.sill + 0.02, -0.5], [0, 0, Math.PI / 2]);
    if (kind === 'taxi') {
      p.add(loft([{ t: 0, w: 0.2, d: 0.055 }, { t: 0.09, w: 0.17, d: 0.03 }], { seg: q(20, 10), n: 3.4, cap: 'round', dome: 0.01 }), M.emissive(0xff9a2a, 1.5), [0.36, rt - 0.028, 0]);
      p.add(rbox(0.13, 0.02, 0.44, 0.01, 1), black, [0.36, rt - 0.03, 0]);
    }
    const g = p.build(), geo = k.geo.clone();
    geo.setAttribute('color', paint(geo.getAttribute('position').count, new THREE.Color(tint)));
    const m = new THREE.Mesh(geo, k.mat);
    m.castShadow = m.receiveShadow = true;
    m.userData.tint = tint;
    g.add(m);
    g.userData.tint = tint;
    return g;
  });
}
/** A band running in from an outline (in x, y) between two depths, facing inwards (down and into the wheel). */
function liner(line: P2[], z0: number, z1: number, side: number) {
  const pos: number[] = [], idx: number[] = [];
  line.forEach(([x, y]) => pos.push(x, y, z0 * side, x, y, z1 * side));
  for (let i = 0; i < line.length - 1; i++) { const a = i * 2; if (side > 0) idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); else idx.push(a, a + 2, a + 1, a + 2, a + 3, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** The polis: a hatchback in white with the checks, a light bar and somebody's lunch on the dash. Returns its two lamps. */
export function polisCar(n = 0) {
  const g = car('hatch', 0xf2f3f1, n, 'polis'), p = new Parts(), top = SHAPES.hatch.glass.top + SHAPES.hatch.glass.crown;
  const black = color(0x101113, 0.5);
  p.add(rbox(0.3, 0.035, 1.12, 0.015), black, [-0.42, top + 0.035, 0]);
  for (const z of [-0.42, 0.42]) p.add(rbox(0.1, 0.05, 0.05, 0.01), black, [-0.42, top + 0.005, z]);
  p.add(rbox(0.22, 0.075, 0.14, 0.02), color(0xdfe6ea, 0.15), [-0.42, top + 0.09, 0]);
  for (const z of [-0.3, 0.3]) p.add(rbox(0.12, 0.04, 0.1, 0.01, 1), color(0x1a3ea0, 0.2), [1.99, 0.605, z * 0.7]);
  p.build(g);
  const lamps = [-1, 1].map((z) => {
    const mat = new THREE.MeshStandardMaterial({ color: 0x1c46d8, emissive: 0x2a5bff, emissiveIntensity: 2, roughness: 0.18 });
    const m = new THREE.Mesh(loft([{ t: 0, w: 0.24, d: 0.135 }, { t: 0.07, w: 0.235, d: 0.13 }, { t: 0.095, w: 0.2, d: 0.1 }], { seg: q(20, 10), n: 5, cap: 'round', dome: 0.004 }), mat);
    m.position.set(-0.42, top + 0.05, z * 0.32);
    g.add(m);
    return mat;
  });
  return { group: g, lamps };
}

export const carLength = (k: CarKind) => SHAPES[k].f - SHAPES[k].r;
export const carWidth = (k: CarKind) => SHAPES[k].w * 2;
