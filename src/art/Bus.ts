import * as THREE from 'three';
import { PLATFORM, QUALITY } from '../core/Platform';
import { XMAS } from '../season/Season';
import { envReady } from './Materials';
import { color } from './Materials';
import { passengers, SEAT_W, SEATS } from './Interiors';
import { cyl, model, Parts, q, rbox, V3 } from './Model';
import { wheel } from './Cars';
import { shade, shadeKey } from './Shade';
import { canvas, rng } from './Textures';

/**
 * A double-decker in madder and white, 10.6 m long, facing +X with its wheels on y = 0. The sides are
 * one skin wrapped round the plan and painted; the blind over the windscreen says where it thinks
 * it's going.
 */
const F = 5.3, R = -5.3, W = 1.275, Y0 = 0.27, Y1 = 4.02, TOP = 4.3;
const WHEELS = [-3.15, 2.72], WR = 0.49;
const MADDER = '#6d1220', WHITE = '#efeade', GOLD = '#e0b653';
export const BLINDS = ['22 ON DIVERSION', '16 SORRY', '35 NOT IN SERVICE', '11 STUCK', '7 VIA FIFE', 'X25 TOMORROW'];

/** The plan, rear middle round by the right (+Z) to the front middle and back by the left. */
function plan() {
  const p: [number, number][] = [], n = q(6, 3), rb = 0.22, rf = 0.42;
  const arc = (cx: number, cz: number, r: number, a0: number, a1: number) => { for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; p.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); } };
  p.push([R, 0]);
  arc(R + rb, W - rb, rb, Math.PI, Math.PI / 2);
  arc(F - rf - 0.1, W - rf, rf, Math.PI / 2, 0.12);
  p.push([F, 0]);
  for (let i = p.length - 2; i > 0; i--) p.push([p[i][0], -p[i][1]]);
  p.push([R, 0]);
  return p;
}
const PLAN = plan();
const ARC = PLAN.reduce<number[]>((a, p, i) => (a.push(i ? a[i - 1] + Math.hypot(p[0] - PLAN[i - 1][0], p[1] - PLAN[i - 1][1]) : 0), a), []);
const ROUND = ARC[ARC.length - 1], HALF = ROUND / 2;
/** How far the front leans back at this height, and how the top draws in. */
const lean = (x: number, y: number) => { const k = Math.max(0, Math.min(1, (x - F + 1.2) / 1.2)), t = Math.max(0, (y - 2.3) / 1.9); return -k * 0.42 * t * t; };
const RS = PLAN.findIndex((p) => p[1] > W - 0.001), SIDE0 = ARC[RS] - PLAN[RS][0]; // where the right side's straight starts

function skin() {
  const pos: number[] = [], uv: number[] = [], ix: number[] = [], n = PLAN.length;
  const rows = [Y0, 1.1, 2.3, 2.8, 3.3, 3.7, Y1];
  for (const y of rows) PLAN.forEach(([x, z], i) => { pos.push(x + lean(x, y), y, z); uv.push(ARC[i] / ROUND, 1 - (y - Y0) / (Y1 - Y0)); });
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; ix.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}
function lid() {
  const pos: number[] = [], ix: number[] = [], n = PLAN.length, steps: [number, number][] = [[0, Y1], [0.035, Y1 + 0.13], [0.11, Y1 + 0.22], [0.26, TOP]];
  for (const [d, y] of steps) for (const [x, z] of PLAN) pos.push(x * (1 - d / F) + lean(x, Math.min(y, Y1)), y, z * (1 - d / W));
  for (let j = 0; j < steps.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; ix.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
  const c = pos.length / 3, last = (steps.length - 1) * n;
  pos.push(-0.1, TOP + 0.03, 0);
  for (let i = 0; i < n - 1; i++) ix.push(last + i, last + i + 1, c);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}

let paintwork: THREE.MeshStandardMaterial | null = null;
function livery() {
  if (paintwork) return paintwork;
  const CW = 3072, CH = 512, c = canvas(CW, CH), g = c.getContext('2d')!, e = canvas(CW, CH), l = e.getContext('2d')!, o = canvas(CW, CH), m = o.getContext('2d')!;
  const k = CW / ROUND, v = CH / (Y1 - Y0), r = rng(77);
  const Y = (y: number) => CH - (y - Y0) * v;
  g.fillStyle = MADDER; g.fillRect(0, 0, CW, CH);
  l.fillStyle = '#000'; l.fillRect(0, 0, CW, CH);
  m.fillStyle = 'rgb(0,70,0)'; m.fillRect(0, 0, CW, CH);
  const box = (x: CanvasRenderingContext2D, a: number, b: number, y0: number, y1: number, fill: string | CanvasGradient, rad = 0) => {
    x.fillStyle = fill;
    x.beginPath();
    x.roundRect(Math.min(a, b) * k, Y(y1), Math.abs(b - a) * k, (y1 - y0) * v, rad * k);
    x.fill();
  };
  // white round both rows of windows, a thin gold line where it meets the red
  for (const [y0, y1] of [[1.1, 2.16], [2.62, 3.74]]) {
    box(g, 0, ROUND, y0, y1, WHITE);
    for (const y of [y0 - 0.035, y1 + 0.02]) box(g, 0, ROUND, y, y + 0.014, GOLD);
  }
  /** A run of glass with the inside of the bus behind it. `way`: which way they're facing in the picture; `end`: 1 seen from the front, 2 from the back. */
  const glass = (a: number, b: number, y0: number, y1: number, seats: boolean, posts: number[] = [], way = 1, end = 0) => {
    const x0 = Math.min(a, b), w = Math.abs(b - a);
    box(g, x0 - 0.03, x0 + w + 0.03, y0 - 0.03, y1 + 0.03, '#0b0c0e', 0.07);
    box(m, x0 - 0.03, x0 + w + 0.03, y0 - 0.03, y1 + 0.03, 'rgb(0,18,0)', 0.07);
    for (const [x, night] of [[g, false], [l, true]] as const) {
      x.save();
      x.beginPath(); x.roundRect(x0 * k, Y(y1), w * k, (y1 - y0) * v, 0.05 * k); x.clip();
      const sky = x.createLinearGradient(0, Y(y1), 0, Y(y0));
      if (night) { sky.addColorStop(0, '#f6e4bb'); sky.addColorStop(0.08, '#dcc18c'); sky.addColorStop(0.6, '#94784f'); sky.addColorStop(1, '#40311f'); }
      else { sky.addColorStop(0, '#3b444c'); sky.addColorStop(0.5, '#23292f'); sky.addColorStop(1, '#12161a'); }
      x.fillStyle = sky; x.fillRect(x0 * k, Y(y1), w * k, (y1 - y0) * v);
      if (seats) {
        const rr = rng(end === 2 ? 12 : Math.round(x0 * 7 + y0 * 91));
        for (let s = x0 + 0.25; s < x0 + w - 0.2; s += 0.74) {
          // seat backs, and the folk who wish they'd walked
          x.fillStyle = night ? '#5b2530' : '#2b1a20';
          x.beginPath(); x.roundRect((s - 0.21) * k, Y(y0 + 0.36), 0.42 * k, 0.5 * v, 0.08 * k); x.fill();
          x.fillStyle = night ? '#c98a2c' : '#4a3a20'; x.fillRect((s - 0.2) * k, Y(y0 + 0.36), 0.4 * k, 0.03 * v);
        }
        const who: number[] = [];
        for (let s = x0 + 0.25; s < x0 + w - 0.2; s += 0.74) {
          if (rr() > 0.55 || !passengers) continue;
          let i = Math.floor(rr() * SEATS);
          if (who.includes(i)) i = (i + 3) % SEATS;
          who.push(i);
          if (who.length > 3) who.shift();
          // the picture's a metre high, and starts a little way up from the seat
          const cw = passengers.width / SEATS, ch = passengers.height / 3;
          x.save();
          x.globalAlpha = night ? 1 : 0.62;
          x.translate((s + 0.03 * way) * k, Y(y0 + 0.86));
          if (way < 0 && !end) x.scale(-1, 1);
          x.drawImage(passengers, i * cw, end * ch, cw, ch, -SEAT_W * 0.5 * k, 0, SEAT_W * k, v);
          x.restore();
        }
        x.strokeStyle = night ? '#ffd23c' : '#7a6420'; x.lineWidth = 0.028 * k;
        for (let s = x0 + 1.1; s < x0 + w; s += 2.22) { x.beginPath(); x.moveTo(s * k, Y(y1)); x.lineTo(s * k, Y(y0)); x.stroke(); }
      }
      // the odd streak of what's across the road
      if (!night) { x.globalAlpha = 0.10; x.fillStyle = '#cfe0ea'; for (let i = 0; i < w * 1.2; i++) { const s = (x0 + r() * w) * k, d = (0.2 + r() * 0.5) * k; x.beginPath(); x.moveTo(s, Y(y1)); x.lineTo(s + d, Y(y1)); x.lineTo(s + d - 0.4 * k, Y(y0)); x.lineTo(s - 0.4 * k, Y(y0)); x.fill(); } x.globalAlpha = 1; }
      x.restore();
    }
    for (const p of posts) { box(g, p - 0.025, p + 0.025, y0 - 0.02, y1 + 0.02, '#0b0c0e'); box(l, p - 0.025, p + 0.025, y0 - 0.02, y1 + 0.02, '#000'); }
  };
  const text = (s: string, a: number, y: number, h: number, fill: string, w = 9) => {
    g.fillStyle = fill; g.font = `700 ${h * v}px "Playfair Display", Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.save(); g.translate(a * k, Y(y)); g.scale(k / v, 1); g.fillText(s, 0, 0, w * v); g.restore();
  };
  for (const right of [true, false]) {
    const X = right ? (x: number) => SIDE0 + x : (x: number) => ROUND - SIDE0 - x;
    const run = (x0: number, x1: number, n: number) => Array.from({ length: n - 1 }, (_, i) => X(x0 + ((x1 - x0) * (i + 1)) / n));
    glass(X(-4.55), X(right ? 4.6 : 3.0), 1.22, 2.05, true, run(-4.55, right ? 4.6 : 3.0, right ? 6 : 5), right ? 1 : -1);
    glass(X(-4.95), X(4.85), 2.74, 3.55, true, run(-4.95, 4.85, 7), right ? 1 : -1);
    if (!right) {
      // the doors
      box(g, X(3.22), X(4.72), 0.33, 2.32, '#15171a', 0.05);
      for (const x of [3.27, 4.0]) glass(X(x), X(x + 0.67), 0.42, 2.22, false);
      box(g, X(3.225), X(4.715), 0.29, 0.34, GOLD);
    }
    text('LOATHIAN BUSES', X(0.1), 2.39, 0.25, GOLD);
    text('late since 1919', X(-3.4), 0.86, 0.13, GOLD, 3);
    // skirts: panel joins, a filler flap, grime along the bottom
    g.strokeStyle = 'rgba(0,0,0,0.4)'; g.lineWidth = 1.6;
    for (let x = -4.4; x < 4.6; x += 1.12) { g.beginPath(); g.moveTo(X(x) * k, Y(1.05)); g.lineTo(X(x) * k, Y(Y0)); g.stroke(); }
    g.beginPath(); g.moveTo(X(-4.9) * k, Y(0.66)); g.lineTo(X(4.9) * k, Y(0.66)); g.stroke();
    for (const x of WHEELS) {
      g.fillStyle = '#050506'; g.beginPath(); g.ellipse(X(x) * k, Y(WR), 0.6 * k, 0.6 * v, 0, 0, 7); g.fill();
      m.fillStyle = 'rgb(0,230,0)'; m.beginPath(); m.ellipse(X(x) * k, Y(WR), 0.6 * k, 0.6 * v, 0, 0, 7); m.fill();
    }
    for (const x of [-4.2, -1.2, 1.4]) { box(g, X(x) - 0.05, X(x) + 0.05, 0.98, 1.03, '#ff9a1e'); box(l, X(x) - 0.05, X(x) + 0.05, 0.98, 1.03, '#c86a10'); }
  }
  // ---- the front
  const A = HALF;
  glass(A - 1.08, A + 1.08, 1.18, 2.24, false);
  // a driver, resigned
  for (const [x, a] of [[g, 0.55], [l, 1]] as const) {
    x.globalAlpha = a;
    if (passengers) x.drawImage(passengers, 6 * passengers.width / SEATS, passengers.height / 3, passengers.width / SEATS, passengers.height / 3, (A - 0.5 - SEAT_W * 0.55) * k, Y(2.06), SEAT_W * 1.1 * k, 1.1 * v);
    x.globalAlpha = 1;
  }
  g.strokeStyle = '#08090a'; g.lineWidth = 5;
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo((A + s * 0.06) * k, Y(1.18)); g.lineTo((A + s * 0.62) * k, Y(1.32)); g.stroke(); }
  box(g, A - 1.08, A + 1.08, 2.27, 2.6, '#0b0c0e', 0.05);
  box(m, A - 1.08, A + 1.08, 2.27, 2.6, 'rgb(0,30,0)', 0.05);
  glass(A - 1.06, A + 1.06, 2.74, 3.6, true, [A], 1, 1);
  box(g, A - 0.95, A + 0.95, 0.36, 0.58, '#141518', 0.04);
  text('LOATHIAN', A, 0.98, 0.15, GOLD, 2);
  for (const s of [-1, 1]) {
    box(g, A + s * 0.62, A + s * 1.12, 0.66, 0.9, '#0e0f11', 0.08);
    for (const d of [0.74, 0.98]) for (const [x, col] of [[g, '#e8eef2'], [l, '#fff0cc']] as const) { x.fillStyle = col; x.beginPath(); x.ellipse((A + s * d) * k, Y(0.78), 0.085 * k, 0.085 * v, 0, 0, 7); x.fill(); }
  }
  // ---- the back
  for (const A0 of [0, ROUND]) {
    const b = (a0: number, a1: number, y0: number, y1: number, col: string, rad = 0) => box(g, A0 + a0, A0 + a1, y0, y1, col, rad);
    b(-1.0, 1.0, 1.02, 2.3, MADDER);
    glass(A0 - 0.95, A0 + 0.95, 2.78, 3.5, true, [], 1, 2);
    for (let i = 0; i < 9; i++) b(-0.8, 0.8, 0.52 + i * 0.05, 0.545 + i * 0.05, '#1b1113');
    b(-0.86, 0.86, 1.3, 2.1, WHITE, 0.03);
    for (const s of [-1, 1]) for (const [y0, y1, col, lit] of [[0.72, 1.12, '#a30d12', '#d01418'], [1.14, 1.28, '#d8791a', '#000'], [0.56, 0.7, '#d8d8d2', '#000']] as const) { b(s * 1.0, s * 1.14, y0, y1, col, 0.03); box(l, A0 + s * 1.0, A0 + s * 1.14, y0, y1, lit, 0.03); }
  }
  text('THE TRAM GOT HERE FIRST', 0, 1.7, 0.2, '#6d1220', 1.6);
  text('THE TRAM GOT HERE FIRST', ROUND, 1.7, 0.2, '#6d1220', 1.6);
  // road dirt
  const dirt = g.createLinearGradient(0, Y(1.0), 0, Y(Y0));
  dirt.addColorStop(0, 'rgba(70,62,52,0)'); dirt.addColorStop(1, 'rgba(70,62,52,0.5)');
  g.fillStyle = dirt; g.fillRect(0, Y(1.0), CW, CH - Y(1.0));
  const tex = (cv: HTMLCanvasElement, srgb: boolean, s = 1) => {
    let from = cv;
    if (s < 1) { from = canvas(CW * s, CH * s); from.getContext('2d')!.drawImage(cv, 0, 0, CW * s, CH * s); }
    const t = new THREE.CanvasTexture(from);
    t.flipY = false; t.anisotropy = PLATFORM.mobile ? 2 : 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const s = QUALITY.texScale < 1 ? 0.5 : 1;
  const mat = new THREE.MeshStandardMaterial({ map: tex(c, true, s), roughnessMap: tex(o, false, 0.5), roughness: 1, metalness: 0, emissive: 0xffffff, emissiveMap: tex(e, true, s / 2), emissiveIntensity: XMAS ? 0.95 : 0.06 });
  mat.userData.win = 'dry';
  mat.onBeforeCompile = (p) => shade(mat, p);
  mat.customProgramCacheKey = () => `bus|${shadeKey(mat)}`;
  envReady(mat, 1);
  return (paintwork = mat);
}

let blindMat: THREE.MeshStandardMaterial | null = null;
function blinds() {
  if (blindMat) return blindMat;
  const c = canvas(1024, 128 * BLINDS.length), g = c.getContext('2d')!;
  g.fillStyle = '#08080a'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#ffb02a'; g.font = '700 104px "Barlow Condensed", "Oswald", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  BLINDS.forEach((t, i) => g.fillText(t, 512, i * 128 + 68, 960));
  // made of dots
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = 'rgba(0,0,0,0.55)';
  for (let x = 0; x < c.width; x += 7) g.fillRect(x, 0, 2, c.height);
  for (let y = 0; y < c.height; y += 7) g.fillRect(0, y, c.width, 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return (blindMat = new THREE.MeshStandardMaterial({ color: 0x0a0a0a, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: XMAS ? 2.2 : 1.3, roughness: 0.2 }));
}

/** One bus. `n` picks what's on its blind. */
export function bus(n = 0) {
  return model(`bus|${n % BLINDS.length}`, () => {
    const p = new Parts(), black = color(0x111214, 0.7), under = color(0x08090a, 0.95);
    p.add(lid(), color(0x5c0f1b, 0.4));
    p.add(rbox(F - R - 0.4, 0.4, W * 2 - 0.5, 0.05, 1), under, [0, 0.42, 0]);
    for (const x of WHEELS) for (const z of [1, -1]) p.sub(wheel(WR, 0.3, 'steel'), [x, WR, z * (W - 0.12)], z > 0 ? null : [0, Math.PI, 0]);
    // mirrors out on arms
    for (const z of [1, -1]) {
      p.add(cyl(0.018, 0.018, 0.5, 6), black, [F - 0.12, 2.32, z * (W + 0.02)], [z * 1.1, 0, -0.5]);
      p.add(rbox(0.1, 0.42, 0.22, 0.04), black, [F + 0.06, 2.02, z * (W + 0.2)]);
    }
    const g = p.build();
    const m = new THREE.Mesh(skin(), livery());
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    const pl = new THREE.PlaneGeometry(1.62, 0.25), uv = pl.getAttribute('uv') as THREE.BufferAttribute, i = n % BLINDS.length;
    for (let k = 0; k < 4; k++) uv.setY(k, 1 - (i + 1 - uv.getY(k)) / BLINDS.length);
    const b = new THREE.Mesh(pl, blinds());
    b.position.set(F + 0.006, 2.435, 0);
    b.rotation.y = Math.PI / 2;
    g.add(b);
    return g;
  });
}
export const BUS_SIZE: V3 = [F - R, TOP, W * 2];
