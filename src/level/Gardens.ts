import * as THREE from 'three';
import { G } from '../ctx';
import { QUALITY, PLATFORM } from '../core/Platform';
import { addStatic } from '../world/Batcher';
import { landAt } from '../world/Country';
import { glades } from '../world/Forest';
import { baseH, MARKS, theta, toWorld } from '../world/Road';
import { color, M } from '../art/Materials';
import { ball, cyl, lathe, loft, model, Parts, pipe, q, rbox, V3 } from '../art/Model';
import { cast, statue } from '../art/Architecture';
import { poseStand, reach } from '../art/Humanoid';
import { canvas, rng } from '../art/Textures';
import { rossFountain } from '../art/Fountain';
import { galloper, horse } from '../art/Horse';
import { trainCarModel } from '../art/Landmarks2';
import { XMAS } from '../season/Season';
import { floodlight } from '../season/Flood';
import { starFlyer } from '../season/Rides';
import { dry } from '../season/Winter';
import { addLamp } from '../season/Lamps';
import { Bulb, bulb, bulbPoints, FESTIVE, string, WARM, wire } from '../season/Bulbs';

/**
 * Princes Street Gardens, on the ground as surveyed: the railway in its cutting, the Ross Fountain,
 * the Ross Bandstand, the floral clock and the gardener's cottage, the benches, the bedding, the
 * statues along the railings; and in December the funfair in the East Gardens.
 */
const TAU = Math.PI * 2;
type P2 = [number, number]; // z along the valley, x across it (Princes Street is the high side)
const FINE = QUALITY.detail >= 1;
const add = <T extends THREE.Object3D>(o: T) => addStatic(o);

/** Even steps along a smooth line through some points: position and the way it's heading. */
function walk(pts: P2[], step: number, closed = false) {
  const c = new THREE.CatmullRomCurve3(pts.map(([z, x]) => new THREE.Vector3(x, 0, z)), closed, 'centripetal');
  const n = Math.max(2, Math.round(c.getLength() / step)), out: { x: number; z: number; tx: number; tz: number; d: number }[] = [];
  const len = c.getLength();
  for (let i = 0; i <= n; i++) {
    const p = c.getPointAt(i / n), t = c.getTangentAt(i / n);
    out.push({ x: p.x, z: p.z, tx: t.x, tz: t.z, d: (i / n) * len });
  }
  return out;
}

/** A strip along a line: `section` gives [out to the left, height above datum] points across it. */
function strip(line: ReturnType<typeof walk>, section: (p: ReturnType<typeof walk>[number], i: number) => P2[], uv: P2, across = true) {
  const pos: number[] = [], tex: number[] = [], idx: number[] = [];
  let m = 0;
  line.forEach((p, i) => {
    const sec = section(p, i);
    m = sec.length;
    let run = 0;
    sec.forEach(([o, y], j) => {
      if (j) run += Math.hypot(o - sec[j - 1][0], y - sec[j - 1][1]);
      pos.push(p.x + p.tz * o, y, p.z - p.tx * o);
      tex.push(across ? j / (m - 1) : run / uv[0], p.d / uv[1]);
    });
    if (i) for (let j = 0; j < m - 1; j++) {
      const a = (i - 1) * m + j, b = a + 1, c = a + m, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(tex, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function mesh(g: THREE.BufferGeometry, mat: THREE.Material, shadow = false) {
  const m = new THREE.Mesh(g, mat);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return add(m);
}

function paper(c: HTMLCanvasElement, wrap = true) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = PLATFORM.mobile ? 2 : 8;
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const mats = new Map<string, THREE.MeshStandardMaterial>();
function once(key: string, make: () => THREE.MeshStandardMaterial) {
  let m = mats.get(key);
  if (!m) mats.set(key, (m = make()));
  return m;
}

// =====================================================================
// the railway
// =====================================================================
/** One track's worth of ballast with its sleepers, 3.6 m across and 2.8 along. */
const permanentWay = () => once('way', () => {
  const W = 256, H = 256, c = canvas(W, H), g = c.getContext('2d')!, r = rng(77);
  g.fillStyle = '#6a625a';
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 9000; i++) {
    const v = 58 + r() * 96, w = v * (0.9 + r() * 0.12);
    g.fillStyle = `rgb(${v * 1.05 | 0},${w | 0},${w * 0.92 | 0})`;
    g.fillRect(r() * W, r() * H, 2 + r() * 3, 2 + r() * 2);
  }
  for (let k = 0; k < 4; k++) {
    const y = (k + 0.5) * (H / 4), x0 = W * 0.15, x1 = W * 0.85;
    g.fillStyle = 'rgba(20,16,12,0.5)';
    g.fillRect(x0 - 2, y - 11, x1 - x0 + 4, 23);
    g.fillStyle = '#a19a8d';
    g.fillRect(x0, y - 9, x1 - x0, 18);
    for (let i = 0; i < 150; i++) {
      g.fillStyle = r() < 0.5 ? 'rgba(70,55,40,0.28)' : 'rgba(230,225,210,0.2)';
      g.fillRect(x0 + r() * (x1 - x0), y - 9 + r() * 16, 3, 2);
    }
  }
  // rust and oil under and beside the rails
  for (const x of [0.3, 0.7]) {
    const s = g.createLinearGradient(W * (x - 0.07), 0, W * (x + 0.07), 0);
    s.addColorStop(0, 'rgba(74,42,24,0)'); s.addColorStop(0.5, 'rgba(70,38,20,0.75)'); s.addColorStop(1, 'rgba(74,42,24,0)');
    g.fillStyle = s;
    g.fillRect(W * (x - 0.07), 0, W * 0.14, H);
  }
  return new THREE.MeshStandardMaterial({ map: paper(c), roughness: 0.96 });
});

/** West Gardens (from the bridge to the Mound tunnels) and East (from the Mound to Waverley). */
const LINES: P2[][] = [
  [[-168, 77], [-150, 81], [-128, 84.4], [-100, 85.6], [-60, 86], [-20, 85.6], [6, 85.4]],
  [[62, 88], [90, 86], [112, 81], [132, 80], [152, 83], [178, 85]],
];
interface Line { pts: ReturnType<typeof walk>; y: number[] }

function railway(): Line[] {
  const rust = color(0x5b3d2a, 0.75, 0.3), shine = color(0xb9bfc6, 0.28, 0.85), steel = color(0x7d868c, 0.55, 0.5);
  return LINES.map((L) => {
    const pts = walk(L, 4), raw = pts.map((p) => Math.min(landAt(p.x, p.z), landAt(p.x + 1.8, p.z), landAt(p.x - 1.8, p.z)) + 0.35);
    // trains don't do bumps
    const y = raw.map((_, i) => { let a = 0, w = 0; raw.forEach((v, j) => { const k = Math.exp(-(((i - j) * 4) ** 2) / 1200); a += v * k; w += k; }); return a / w; });
    for (const o of [-1.8, 1.8]) {
      mesh(strip(pts, (_p, i) => [[o - 1.8, y[i] - (o < 0 ? 0.5 : 0)], [o - 1.35, y[i]], [o + 1.35, y[i]], [o + 1.8, y[i] - (o > 0 ? 0.5 : 0)]], [1, 2.8]), permanentWay());
      for (const e of [-0.72, 0.72]) {
        const a = o + e;
        mesh(strip(pts, (_p, i) => [[a - 0.05, y[i] - 0.02], [a - 0.035, y[i] + 0.15]], [1, 1]), rust);
        mesh(strip(pts, (_p, i) => [[a - 0.035, y[i] + 0.15], [a + 0.035, y[i] + 0.15]], [1, 1]), shine);
        mesh(strip(pts, (_p, i) => [[a + 0.035, y[i] + 0.15], [a + 0.05, y[i] - 0.02]], [1, 1]), rust);
      }
    }
    // portals over the line for the wires, every fifty metres or so
    const p = new Parts(), hang: THREE.Vector3[][] = [[], []];
    pts.forEach((a, i) => {
      const at = (o: number, h: number): V3 => [a.x + a.tz * o, y[i] + h, a.z - a.tx * o];
      if (i % 12 === 4) {
        const yaw = Math.atan2(a.tx, a.tz);
        for (const e of [-1, 1]) {
          p.add(rbox(0.22, 7.4, 0.22, 0.03), steel, at(e * 4.7, 2.7), [0, yaw, 0]);
          p.add(pipe([at(e * 4.7, 5.4), at(e * 3.6, 6.2)], 0.05, { seg: 4 }), steel);
        }
        for (const h of [5.85, 6.3]) p.add(pipe([at(-4.7, h), at(4.7, h)], 0.055, { seg: 4 }), steel);
        for (let k = 0; k < 12; k++) p.add(pipe([at(-4.6 + k * 0.767, k % 2 ? 5.85 : 6.3), at(-4.6 + (k + 1) * 0.767, k % 2 ? 6.3 : 5.85)], 0.03, { seg: 3 }), steel);
        for (const o of [-1.8, 1.8]) p.add(pipe([at(o + 0.9, 5.85), at(o + 0.9, 5.3), at(o, 4.95)], 0.03, { seg: 4 }), steel).add(cyl(0.07, 0.07, 0.3, 6), color(0x6b2f1f, 0.4), at(o + 0.9, 5.5));
      }
      if (i % 2 === 0) for (const k of [0, 1]) hang[k].push(new THREE.Vector3(...at(k ? 1.8 : -1.8, 4.9)));
    });
    for (const w of hang) {
      wire(w);
      wire(w.map((v, i) => v.clone().setY(v.y + 0.45 + 0.75 * (0.5 + 0.5 * Math.cos(((i * 2 - 4) / 12) * TAU)))));
    }
    add(p.build());
    return { pts, y };
  });
}

/** The Glasgow train: out of one tunnel, through the gardens, into the other. */
function train({ pts, y }: Line) {
  const cars: THREE.Object3D[] = dry(() => [trainCarModel(true), trainCarModel(false), trainCarModel(true)]);
  cars.forEach((c) => { c.visible = false; G.scene.add(c); });
  const len = pts[pts.length - 1].d, step = len / (pts.length - 1), LONG = 20.6, SPEED = 11, GAP = 26;
  const put = (o: THREE.Object3D, d: number, back: boolean) => {
    const f = Math.max(0, Math.min(pts.length - 1.001, d / step)), i = Math.floor(f), t = f - i, a = pts[i], b = pts[i + 1];
    const tx = a.tx + (b.tx - a.tx) * t, tz = a.tz + (b.tz - a.tz) * t;
    o.position.set(a.x + (b.x - a.x) * t - tz * 1.8, y[i] + (y[i + 1] - y[i]) * t + 0.15, a.z + (b.z - a.z) * t + tx * 1.8);
    o.rotation.y = Math.atan2(tx, tz) + (back ? Math.PI : 0);
    o.visible = d > 2 && d < len - 2;
  };
  let d = len * 0.62;
  const move = () => cars.forEach((c, k) => put(c, d - k * LONG, k === 2));
  move();
  G.updaters.push((dt) => {
    d += dt * SPEED;
    if (d - LONG * 3 > len + SPEED * GAP) d = -LONG;
    move();
  });
}

// =====================================================================
// beds, benches and rails
// =====================================================================
/** Clumps of flowers to stand in the beds: tulips two ways, a mixed low carpet, and marigolds. */
const flowers = () => once('flowers', () => {
  const C = 256, c = canvas(C * 4, C), g = c.getContext('2d')!, r = rng(31);
  const sets = XMAS ? [['#5b3340', '#8a5a68'], ['#7d7a5a', '#9c9a78'], ['#5d3a66', '#8b6a92'], ['#6a4a3a', '#8a6450']]
    : [['#c8142e', '#e8344a', '#f2b8c4'], ['#f2b81a', '#f6d04a', '#f4efe2'], ['#6a2fa0', '#e8c22a', '#f3f0ea', '#c02a6a', '#3a4fc0'], ['#ef7a14', '#f59a2a', '#d8480f']];
  for (let k = 0; k < 4; k++) {
    const tulip = k < 2, n = tulip ? 26 : 46;
    g.save();
    g.beginPath(); g.rect(k * C + 2, 0, C - 4, C); g.clip();
    for (let i = 0; i < 260; i++) {
      const x = k * C + r() * C, h = C * (tulip ? 0.3 + r() * 0.42 : 0.22 + r() * 0.3), v = 60 + r() * 75;
      g.strokeStyle = `rgb(${v * 0.62 | 0},${v | 0},${v * 0.4 | 0})`;
      g.lineWidth = 3 + r() * 6;
      g.beginPath();
      g.moveTo(x, C);
      g.quadraticCurveTo(x + (r() - 0.5) * 20, C - h * 0.6, x + (r() - 0.5) * 70, C - h);
      g.stroke();
    }
    for (let i = 0; i < n; i++) {
      const x = k * C + 14 + r() * (C - 28), y = C * (tulip ? 0.1 + r() * 0.36 : 0.36 + r() * 0.42), s = tulip ? 13 + r() * 5 : 10 + r() * 6, col = sets[k][Math.floor(r() * sets[k].length)];
      if (tulip) {
        g.strokeStyle = '#4d7a34'; g.lineWidth = 3.5;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 12, C); g.stroke();
        g.fillStyle = col;
        g.beginPath(); g.ellipse(x, y, s * 0.72, s, 0, 0, TAU); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.2)';
        g.beginPath(); g.ellipse(x - s * 0.22, y - s * 0.1, s * 0.2, s * 0.7, 0.12, 0, TAU); g.fill();
        g.fillStyle = 'rgba(40,0,10,0.24)';
        g.beginPath(); g.ellipse(x + s * 0.3, y + s * 0.15, s * 0.24, s * 0.8, -0.1, 0, TAU); g.fill();
      } else {
        g.fillStyle = col;
        for (let a = 0; a < 6; a++) { g.beginPath(); g.arc(x + Math.cos(a * 1.047) * s * 0.55, y + Math.sin(a * 1.047) * s * 0.5, s * 0.5, 0, TAU); g.fill(); }
        g.fillStyle = k === 2 ? '#2a1830' : '#7a3208';
        g.beginPath(); g.arc(x, y, s * 0.24, 0, TAU); g.fill();
      }
    }
    g.restore();
  }
  // bleed colour into the clear parts so the edges don't go dark further off
  const d = g.getImageData(0, 0, C * 4, C), px = d.data;
  for (let x = 0; x < C * 4; x++) {
    let last = [70, 100, 48];
    for (let y = C - 1; y >= 0; y--) {
      const i = (y * C * 4 + x) * 4;
      if (px[i + 3] > 200) last = [px[i], px[i + 1], px[i + 2]];
      else if (px[i + 3] < 30) { px[i] = last[0]; px[i + 1] = last[1]; px[i + 2] = last[2]; px[i + 3] = 1; }
    }
  }
  g.putImageData(d, 0, 0);
  return new THREE.MeshStandardMaterial({ map: paper(c, false), roughness: 0.9, alphaTest: 0.42, side: THREE.DoubleSide });
});

/** A flower bed following a line over the ground, `w` wide, planted in bands of `kinds` from one side to the other. */
function bed(pts: P2[], w: number, kinds: number[], closed = false, seed = 1) {
  const line = walk(pts, 0.8, closed), soil = color(0x3b2a1e, 0.98), r = rng(seed * 97);
  const g0 = (x: number, z: number) => landAt(x, z);
  mesh(strip(line, (p, i) => {
    const end = closed ? 1 : Math.min(1, Math.sqrt(Math.max(0, Math.min(i, line.length - 1 - i)) / 2.2) + 0.04), out: P2[] = [];
    for (let k = 0; k <= 4; k++) {
      const o = (k / 4 - 0.5) * w * end, x = p.x + p.tz * o, z = p.z - p.tx * o;
      out.push([o, g0(x, z) + (k % 4 ? 0.2 * end : -0.02)]);
    }
    return out;
  }, [1, 1]), soil);
  const pos: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = [];
  const gap = FINE ? 0.3 : 0.5, bands = kinds.length;
  for (const p of walk(pts, gap, closed)) {
    const L = line[line.length - 1].d, end = closed ? 1 : Math.min(1, Math.sqrt(Math.min(p.d, L - p.d) / 1.8));
    const n = Math.max(1, Math.round((w * end) / gap));
    for (let k = 0; k < n; k++) {
      const f = (k + 0.5 + (r() - 0.5) * 0.5) / n, o = (f - 0.5) * w * end * 0.94, kind = kinds[Math.min(bands - 1, Math.floor(f * bands))];
      const x = p.x + p.tz * o + (r() - 0.5) * 0.1, z = p.z - p.tx * o + (r() - 0.5) * 0.1, y = g0(x, z) + 0.13;
      const hw = 0.3 + r() * 0.08, h = (kind < 2 ? 0.5 : 0.36) * (0.85 + r() * 0.3) * (XMAS ? 0.6 : 1), a = r() * TAU, c = Math.cos(a) * hw, s = Math.sin(a) * hw, b = pos.length / 3;
      pos.push(x - c, y, z - s, x + c, y, z + s, x + c, y + h, z + s, x - c, y + h, z - s);
      const u0 = kind / 4 + 0.01, u1 = (kind + 1) / 4 - 0.01, flip = r() < 0.5;
      uv.push(flip ? u1 : u0, 0, flip ? u0 : u1, 0, flip ? u0 : u1, 0.98, flip ? u1 : u0, 0.98);
      for (let j = 0; j < 4; j++) nor.push(0, 1, 0);
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  mesh(g, flowers());
}

/** The knee-high iron rail that keeps feet off the grass. */
function kneeRail(pts: P2[], closed = false) {
  const p = new Parts(), iron = color(0x17191b, 0.55, 0.5), line = walk(pts, 1.6, closed);
  const y = line.map((a) => landAt(a.x, a.z));
  for (const h of [0.4, 0.22]) p.add(pipe(line.map((a, i) => [a.x, y[i] + h, a.z] as V3), 0.017, { seg: 4, cap: false }), iron);
  line.forEach((a, i) => p.add(new THREE.BoxGeometry(0.035, 0.62, 0.035), iron, [a.x, y[i] + 0.14, a.z]));
  add(p.build());
}

/** A park bench of dark slats, 1.9 m long, its back to -Z. */
const parkBench = () => model('parkbench', () => {
  const p = new Parts(), wood = color(0x4a3222, 0.75), iron = color(0x17191b, 0.55, 0.5);
  for (let k = 0; k < 4; k++) p.add(rbox(1.9, 0.035, 0.09, 0.01), wood, [0, 0.44, -0.12 + k * 0.115]);
  for (let k = 0; k < 4; k++) p.add(rbox(1.9, 0.085, 0.03, 0.01), wood, [0, 0.55 + k * 0.115, -0.2 - k * 0.028], [-0.24, 0, 0]);
  for (const x of [-0.85, 0, 0.85]) {
    p.add(pipe([[x, 0, 0.24], [x, 0.42, 0.24], [x, 0.42, -0.16], [x, 0.98, -0.31]], 0.022, { seg: 5, bend: 0.05 }), iron);
    p.add(pipe([[x, 0, -0.3], [x, 0.42, -0.16]], 0.022, { seg: 5 }), iron);
    if (x) p.add(pipe([[x, 0.42, 0.24], [x, 0.66, 0.2], [x, 0.66, -0.22]], 0.02, { seg: 5, bend: 0.05 }), iron);
  }
  return p.build();
});

/** Benches along a path, `out` metres to its left (negative for the right), looking across it. */
function benches(pts: P2[], every: number, out: number, from = 3) {
  for (const a of walk(pts, every)) {
    if (a.d < from) continue;
    const x = a.x + a.tz * out, z = a.z - a.tx * out, b = parkBench();
    b.position.set(x, landAt(x, z) + 0.02, z);
    b.rotation.y = Math.atan2(-a.tz * Math.sign(out), a.tx * Math.sign(out));
    add(b);
  }
}

// =====================================================================
// the floral clock and the gardener's cottage
// =====================================================================
function floralClock(z: number, x: number) {
  const N = PLATFORM.mobile ? 512 : 1024, c = canvas(N, N), g = c.getContext('2d')!, r = rng(1903), H = N / 2;
  const S = N / 1024;
  g.fillStyle = '#4c3a24';
  g.fillRect(0, 0, N, N);
  // plants, one dab each: `where` says what grows at a spot, if anything
  const dabs = (n: number, where: (a: number, rr: number, px: number, py: number) => string[] | null, size: number) => {
    for (let i = 0; i < n; i++) {
      const px = r() * 2 - 1, py = r() * 2 - 1, rr = Math.hypot(px, py), set = where(Math.atan2(py, px), rr, px, py);
      if (!set) continue;
      g.fillStyle = set[Math.floor(r() * set.length)];
      g.beginPath();
      g.arc(H + px * H, H + py * H, (size * 0.6 + r() * size) * S, 0, TAU);
      g.fill();
    }
  };
  const box = ['#a9c23c', '#94b033', '#bdd152', '#86a02c'], moss = ['#3c5f2a', '#4a6e30', '#35521f', '#567c36'], red = ['#a3182c', '#c02338', '#7d1020', '#d23b4a'], plum = ['#5b2140', '#732c52', '#4a1833'], silver = ['#b9c4b6', '#a3b0a2', '#cfd8cb'], yellow = ['#e8b92c', '#f0cc4a', '#d8a31c'];
  dabs(90000, (a, rr) => (rr > 1.02 ? null : rr > 0.94 ? box : rr > 0.72 ? moss : rr > 0.67 ? silver : rr > 0.36 ? (Math.floor(((a + Math.PI) / TAU) * 24) % 2 ? red : plum) : rr > 0.32 ? box : Math.cos(a * 6) * 0.1 + 0.2 > rr ? yellow : moss), 5);
  dabs(26000, (a, rr) => (rr > 0.67 && rr < 0.36 ? null : rr < 0.67 && rr > 0.36 && Math.abs(((((a + Math.PI) / TAU) * 24) % 1) - 0.0) < 0.07 ? silver : null), 4);
  // the hours, clipped out of the box
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `900 ${118 * S}px Georgia, 'Times New Roman', serif`;
  ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((t, k) => {
    const a = (k / 12) * TAU;
    g.save();
    g.translate(H + Math.sin(a) * H * 0.83, H - Math.cos(a) * H * 0.83);
    g.rotate(a);
    g.scale(t.length > 3 ? 0.7 : 0.9, 1);
    g.lineWidth = 12 * S; g.strokeStyle = 'rgba(30,20,8,0.75)';
    g.strokeText(t, 0, 0);
    g.fillStyle = '#d9e08a';
    g.fillText(t, 0, 0);
    g.restore();
  });
  g.globalCompositeOperation = 'overlay';
  dabs(30000, () => ['rgba(255,255,255,0.35)', 'rgba(0,0,0,0.4)'], 3);
  const face = new THREE.MeshStandardMaterial({ map: paper(c, false), roughness: 0.95 });
  // laid on the slope, tipped a bit further up than it is, to face the street
  const e = 1.5, nx = landAt(x - e, z) - landAt(x + e, z), nz = landAt(x, z - e) - landAt(x, z + e), n = new THREE.Vector3(nx, 2 * e, nz).normalize();
  n.add(new THREE.Vector3(0.1, -0.12, -0.28)).normalize();
  const g3 = new THREE.Group(), up = new THREE.Vector3(0, 1, 0).addScaledVector(n, -n.y).normalize(), side = new THREE.Vector3().crossVectors(up, n);
  g3.matrixAutoUpdate = false;
  const R = 2.5, y = landAt(x, z) + 0.55;
  g3.matrix.makeBasis(side, up, n).setPosition(x, y, z);
  g3.matrix.decompose(g3.position, g3.quaternion, g3.scale);
  g3.matrixAutoUpdate = true;
  const disc = new THREE.Mesh(new THREE.CircleGeometry(R, 48), face);
  disc.receiveShadow = true;
  g3.add(disc);
  const p = new Parts(), hedge = color(0x5f7a2c, 0.95), white = color(0xf1ede2, 0.6), rim = q(48, 24);
  p.add(lathe([[R - 0.16, -0.05], [R - 0.12, 0.13], [R + 0.04, 0.17], [R + 0.16, 0.06], [R + 0.2, -0.3]], rim, { mod: (a) => 1 + 0.006 * Math.sin(a * 53) + 0.004 * Math.sin(a * 91) }), hedge, null, [Math.PI / 2, 0, 0]);
  // banked up out of the lawn
  p.add(lathe([[R + 0.2, -0.02], [R + 0.5, -0.05], [R + 1.2, -0.5], [R + 2.6, -1.7]], rim, { uv: [TAU * R, 3.6] }), M.surface('turf'), null, [Math.PI / 2, 0, 0]);
  // the hands are troughs of plants on a steel frame, and they're right
  const now = new Date(), min = (now.getMinutes() / 60) * TAU, hr = ((now.getHours() % 12) / 12) * TAU + min / 12;
  for (const [a, len, w] of [[hr, 1.45, 0.2], [min, 2.1, 0.15]] as [number, number, number][]) {
    const h = new Parts();
    h.add(rbox(w + 0.06, len, 0.07, 0.02), white, [0, len / 2 - 0.25, 0]);
    h.add(rbox(w, len - 0.08, 0.1, 0.03), color(0x8fa84a, 0.95), [0, len / 2 - 0.25, 0.02]);
    h.add(cyl(0.001, w * 0.9, 0.3, 4), white, [0, len - 0.12, 0], null, [1, 1, 0.25]);
    p.sub(h, [0, 0, 0.17 + (w < 0.18 ? 0.09 : 0)], [0, 0, -a]);
  }
  p.add(cyl(0.16, 0.16, 0.42, 16), white, [0, 0, 0.12], [Math.PI / 2, 0, 0]);
  p.build(g3);
  add(g3);
  glades.push({ x, z, r: 6.5 });
}

/** The gardener's cottage: pink rubble, bargeboards like lace, a slate roof as steep as a hat. */
function cottage(z: number, x: number, yaw: number) {
  const p = new Parts(), wall = M.surface('rubble', { tint: new THREE.Color(0xd9b39a) } as any), slate = M.slate(), board = color(0xf0eadc, 0.7), dark = color(0x2c3c34, 0.6), glass = XMAS ? M.emissive(0xffb45a, 1.1) : color(0x1c2328, 0.12, 0.2), stone = color(0xb79c84, 0.9);
  const W = 4.6, D = 6.4, H = 2.7, R = 3.2;
  const gable = (w: number, d: number, at: V3, rot: number) => {
    const s = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [w / 2, H], [0, H + R * (w / W)], [-w / 2, H]].map(([a, b]) => new THREE.Vector2(a, b)));
    const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
    g.translate(0, 0, -d / 2);
    p.add(g, wall, at, [0, rot, 0]);
    const h = R * (w / W), run = Math.hypot(w / 2 + 0.35, h * ((w / 2 + 0.35) / (w / 2))), pitch = Math.atan2(h, w / 2);
    for (const e of [-1, 1]) {
      const r = new Parts();
      r.add(new THREE.BoxGeometry(run, 0.09, d + 0.8), slate, [run / 2 - 0.02, 0, 0]);
      for (const f of [-1, 1]) {
        r.add(new THREE.BoxGeometry(run, 0.2, 0.05), board, [run / 2, -0.06, f * (d / 2 + 0.41)]);
        for (let k = 0; k < 9; k++) r.add(cyl(0.09, 0.09, 0.045, 8), board, [0.3 + (k * (run - 0.4)) / 8, -0.17, f * (d / 2 + 0.41)], [Math.PI / 2, 0, 0]);
      }
      const tilted = new Parts(), side = new Parts();
      tilted.sub(r, null, [0, 0, -pitch]);
      side.sub(tilted, [0, H + h + 0.05, 0], [0, e > 0 ? 0 : Math.PI, 0]);
      p.sub(side, at, [0, rot, 0]);
    }
    p.add(rbox(0.16, 0.12, d + 0.82, 0.03), stone, [at[0], H + h + 0.1, at[2]], [0, rot, 0]);
    for (const f of [-1, 1]) p.add(cyl(0.02, 0.05, 0.7, 6), board, [at[0] + Math.sin(rot) * f * (d / 2 + 0.4), H + h + 0.42, at[2] + Math.cos(rot) * f * (d / 2 + 0.4)]);
  };
  gable(W, D, [0, 0, 0], 0);
  gable(3.4, 5.4, [0.9, 0, -0.4], Math.PI / 2);
  const window_ = (at: V3, rot: number, w = 0.9, h = 1.2) => {
    const m = new Parts();
    m.add(rbox(w + 0.3, h + 0.3, 0.1, 0.02), stone, [0, 0, 0]);
    m.add(new THREE.BoxGeometry(w, h, 0.12), glass, [0, 0, 0.01]);
    for (let k = 0; k <= 2; k++) m.add(new THREE.BoxGeometry(0.05, h, 0.15), board, [(k / 2 - 0.5) * w, 0, 0.01]);
    for (const y of [-0.5, 0.05, 0.5]) m.add(new THREE.BoxGeometry(w, 0.05, 0.15), board, [0, y * h, 0.01]);
    p.sub(m, at, [0, rot, 0]);
  };
  for (const f of [0, Math.PI]) { window_([0, 1.4, Math.cos(f) * (D / 2 + 0.03)], f); window_([0, 3.6, Math.cos(f) * (D / 2 + 0.03)], f, 0.6, 0.9); }
  window_([3.63, 1.4, -0.4], Math.PI / 2);
  window_([W / 2 + 0.03, 1.4, 2.2], Math.PI / 2, 0.7, 1.1);
  p.add(rbox(0.12, 2.1, 0.95, 0.02), dark, [-W / 2 - 0.02, 1.05, 0.8]);
  p.add(rbox(0.9, 6.9, 0.7, 0.05), wall, [-0.9, 3.45, -1.2]).add(rbox(1.05, 0.14, 0.85, 0.03), stone, [-0.9, 6.9, -1.2]);
  for (const e of [-0.2, 0.2]) p.add(cyl(0.11, 0.14, 0.55, 8), color(0xb5673f, 0.8), [-0.9 + e, 7.2, -1.2]);
  const g = p.build();
  let y = 1e9;
  for (const [a, b] of [[-3, -3.6], [3, -3.6], [3, 3.6], [-3, 3.6]]) y = Math.min(y, landAt(x + a, z + b));
  g.position.set(x, y + 0.15, z);
  g.rotation.y = yaw;
  add(g);
  glades.push({ x, z, r: 6 });
}

// =====================================================================
// the Ross Bandstand
// =====================================================================
function bandstand(z: number, x: number) {
  const p = new Parts(), con = color(0xb9b3a6, 0.9), dark = color(0x15171a, 0.8), roof = color(0x7f9186, 0.55, 0.3), rib = color(0x5d6b64, 0.6, 0.3), boards = color(0x6a4c33, 0.8);
  // a stage facing the bank, wings either side, one long lifted roof over the lot; +Z is the audience
  p.add(rbox(24, 3.2, 9, 0.05), con, [0, -0.9, 0]);
  p.add(new THREE.BoxGeometry(23.4, 0.05, 8.6), boards, [0, 0.72, 0.1]);
  p.add(new THREE.BoxGeometry(24, 5.6, 0.4), con, [0, 3.4, -4.3]);
  p.add(new THREE.BoxGeometry(15.2, 4.6, 0.1), dark, [0, 3.0, -4.05]);
  for (const e of [-1, 1]) {
    p.add(new THREE.BoxGeometry(3.6, 4.8, 7.6), con, [e * 10.1, 3.1, -0.4]);
    for (let k = 0; k < 4; k++) p.add(new THREE.BoxGeometry(0.12, 4.8, 0.1), rib, [e * (8.7 + k * 0.95), 3.1, 3.44]);
    p.add(new THREE.BoxGeometry(1.0, 2.1, 0.08), dark, [e * 10.6, 1.75, 3.43]);
    p.add(rbox(0.7, 2.6, 0.7, 0.05), dark, [e * 7.4, 4.4, 3.2]); // line arrays
  }
  const wave: [number, number][] = [];
  for (let k = 0; k <= 20; k++) wave.push([-13.4 + k * 1.34, 6.1 + 1.7 * Math.sin((k / 20) * Math.PI)]);
  const sh = new THREE.Shape([...wave, ...[...wave].reverse().map(([a, b]) => [a, b - 0.35] as [number, number])].map(([a, b]) => new THREE.Vector2(a, b)));
  const rg = new THREE.ExtrudeGeometry(sh, { depth: 12.4, bevelEnabled: false });
  p.add(rg, roof, [0, 0, -5.6], [-0.05, 0, 0]);
  for (let k = 0; k <= 10; k++) { const a = wave[k * 2]; p.add(new THREE.BoxGeometry(0.1, 0.14, 12.5), rib, [a[0], a[1] + 0.05 + 0.03, 0.6], [-0.05, 0, 0]); }
  p.add(new THREE.BoxGeometry(17, 0.35, 0.3), rib, [0, 5.55, 3.2]);
  for (let k = 0; k < 9; k++) p.add(cyl(0.13, 0.18, 0.34, 8), dark, [-6.4 + k * 1.6, 5.3, 3.4], [0.6, 0, 0]);
  const g = p.build();
  g.position.set(x, Math.max(landAt(x + 4, z), landAt(x, z), landAt(x - 4, z - 8), landAt(x - 4, z + 8)) - 0.1, z);
  g.rotation.y = Math.PI / 2;
  if (XMAS) addLamp(new THREE.Vector3(x + 1, g.position.y + 3.4, z), 0x9a5cff, 3.2, 17);
  add(g);
  glades.push({ x: x + 5, z, r: 15 }, { x: x + 15, z, r: 11 });
  // rows of benches up the bank
  for (let k = 0; k < 5; k++) for (let i = -4; i <= 4; i++) {
    if (Math.abs(i) === 2) continue;
    const a = i * 0.13, rr = 13 + k * 2.1, bx = x + Math.cos(a) * rr, bz = z + Math.sin(a) * rr, b = parkBench();
    b.position.set(bx, landAt(bx, bz) + 0.02, bz);
    b.rotation.y = -a - Math.PI / 2;
    add(b);
  }
}

// =====================================================================
// statues along the railings
// =====================================================================
type Pose = Parameters<typeof statue>[1];
const hold = (r: Parameters<Pose>[0], left: boolean, ...at: V3) => reach(r, left, at.map((v) => (v * r.height) / 1.75) as V3);
/** A worthy on a plinth just inside the railings, back to the view and face to the shops. */
function worthy(s: number, u: number, marble: boolean, h: number, beard: boolean, pose: Pose) {
  const mat = marble ? color(0xb9b2a4, 0.62) : color(0x4a4a38, 0.5, 0.55), at = toWorld(s, u, 0), base = baseH(s), foot = landAt(at.x, at.z);
  const p = new Parts(), stone = M.granite(marble ? 0xd8d0c0 : 0xa89c8c);
  const top = base + 1.9, sq = (w: number, y0: number, y1: number) => p.add(rbox(w, y1 - y0, w, 0.04), stone, [0, (y0 + y1) / 2, 0]);
  sq(2.6, foot - 0.4, base - 0.1);
  sq(2.2, base - 0.1, base + 0.25);
  sq(1.95, base + 0.25, base + 0.5);
  sq(1.45, base + 0.5, top - 0.28);
  sq(1.75, top - 0.28, top - 0.12);
  sq(1.55, top - 0.12, top);
  const g = p.build();
  g.position.set(at.x, 0, at.z);
  g.rotation.y = theta(s);
  const fig = statue(cast(mat, h, { build: 1.1, legs: 'trousers', top: 'coat', smart: true, ...(beard ? { beard: mat } : {}) }), pose);
  fig.position.y = top;
  g.add(fig);
  // something to lean on: a pile of books, as they all wrote some
  const k = h / 1.75, coat = new Parts();
  coat.add(rbox(0.36 * k, 0.34 * k, 0.32 * k, 0.03), mat, [-0.2 * k, top + 0.17 * k, -0.22 * k]);
  for (let i = 0; i < 3; i++) coat.add(rbox(0.29 * k, 0.06 * k, 0.21 * k, 0.012), mat, [-0.2 * k, top + (0.37 + i * 0.062) * k, -0.22 * k], [0, 0.2 - i * 0.24, 0]);
  coat.build(g);
  floodlight(g, 0xffd9a8, 1.1, 6, base);
  add(g);
  glades.push({ x: at.x, z: at.z, r: 4 });
}

/** The Royal Scots Greys: a trooper on his horse, on top of a rock. */
function greys(s: number, u: number) {
  const at = toWorld(s, u, 0), base = baseH(s), foot = landAt(at.x, at.z), bronze = color(0x3f4034, 0.45, 0.6), p = new Parts(), rock = M.surface('crag', { tint: new THREE.Color(2.1, 2, 1.85), uv: 5 });
  const craggy = (a: number, v: number) => 1 + 0.07 * Math.sin(a * 5 + v * 9) + 0.05 * Math.sin(a * 11 - v * 17);
  p.add(loft([{ t: foot - 0.5 - base, w: 2.6, d: 1.9 }, { t: 0.4, w: 2.2, d: 1.5 }, { t: 1.6, w: 1.75, d: 1.05 }, { t: 2.4, w: 1.5, d: 0.75 }], { seg: 11, n: 3.4, cap: 'none', crease: 14, mod: craggy, uv: [14, 4] }), rock);
  const lid = new THREE.ShapeGeometry(new THREE.Shape(Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * TAU, c = Math.cos(a), t = Math.sin(a), k = (Math.abs(c) ** 3.4 + Math.abs(t) ** 3.4) ** (-1 / 3.4) * craggy(a, 1); return new THREE.Vector2(c * 0.75 * k, t * 1.5 * k); })));
  const tile = lid.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < tile.count; i++) tile.setXY(i, tile.getX(i) / 5, tile.getY(i) / 5);
  p.add(lid, rock, [0, 2.4, 0], [-Math.PI / 2, 0, 0]);
  p.sub(horse({ coat: bronze, mane: bronze, hoof: bronze, legs: [[0.16, 0.05], [-0.08, 0], [-0.16, 0.05], [0.14, 0]] }), [0, 2.38, 0], null, 1.25);
  const g = p.build();
  g.position.set(at.x, base, at.z);
  g.rotation.y = theta(s) - Math.PI / 2 - 0.25;
  const man = statue(cast(bronze, 2.35, { legs: 'trousers', top: 'jacket', smart: true, build: 1.1 }), (r) => {
    r.hipL.rotation.set(-0.45, 0, 1.0); r.hipR.rotation.set(0.45, 0, 1.0);
    r.kneeL.rotation.z = -1.15; r.kneeR.rotation.z = -1.15;
    r.shoulderL.rotation.set(-0.12, 0, 0.55); r.elbowL.rotation.z = 0.9;
    r.shoulderR.rotation.set(0.15, 0, 0.35); r.elbowR.rotation.z = 1.2;
  });
  man.position.set(-0.12, 2.38 + 2.0 - 1.22, 0);
  g.add(man);
  const k = new Parts();
  man.updateMatrixWorld(true);
  const crown = new THREE.Box3().setFromObject(man).max.y;
  k.add(lathe([[0.165, -0.16], [0.185, -0.02], [0.185, 0.16], [0.14, 0.27]], 12, { cap: ['none', 'round'] }), bronze, [-0.1, crown, 0]); // the bearskin
  k.add(pipe([[0.35, 4.3, -0.34], [0.2, 3.2, -0.5], [0, 2.9, -0.52]], 0.03, { seg: 5 }), bronze);
  k.build(g);
  floodlight(g, 0xffd9a8, 1.1, 7, base);
  add(g);
  glades.push({ x: at.x, z: at.z, r: 5 });
}

// =====================================================================
// the Christmas funfair
// =====================================================================
const striped = (key: string, a: string, b: string, draw: (g: CanvasRenderingContext2D, W: number, H: number) => void) => once(key, () => {
  const c = canvas(512, 512), g = c.getContext('2d')!;
  g.fillStyle = a; g.fillRect(0, 0, 512, 512);
  g.fillStyle = b;
  draw(g, 512, 512);
  const m = new THREE.MeshStandardMaterial({ map: paper(c), roughness: 0.55, emissive: 0xffffff, emissiveIntensity: 0.16 });
  m.emissiveMap = m.map;
  m.userData.win = 'dry';
  return m;
});

/** Forty feet of gallopers, going round and up and down. */
function carousel(z: number, x: number) {
  const y = landAt(x, z) + 0.25, still = new Parts(), R = 5.2;
  const red = color(0xb3121c, 0.45), gold = color(0xe0ac3c, 0.35, 0.6), cream = color(0xf4ead2, 0.6), mirror = color(0xcfd8e0, 0.1, 0.9);
  const canopy = striped('canopy', '#f4ead2', '#b3121c', (g, W, H) => { for (let k = 0; k < 8; k++) g.fillRect((k * W) / 8, 0, W / 16, H); });
  const list: Bulb[] = [], turn = new THREE.Group(), top = new Parts(), B = (px: number, py: number, pz: number, hex: number, size: number, speed = 0, phase = 0): Bulb => ({ p: new THREE.Vector3(px, py, pz), hex, size, speed, phase });
  dry(() => {
    still.add(cyl(R + 0.5, R + 0.7, 0.9, 40), red, [0, -0.2, 0]);
    still.add(cyl(R + 0.35, R + 0.35, 0.1, 40), color(0x7a5232, 0.7), [0, 0.3, 0]);
    top.add(lathe([[R + 0.35, 4.3], [R * 0.55, 5.0], [0.7, 5.9], [0.12, 6.5]], q(48, 24), { uv: [2, 1] }), canopy);
    top.add(lathe([[R + 0.2, 3.4], [R + 0.32, 3.5], [R + 0.38, 3.85], [R + 0.42, 4.25], [R + 0.3, 4.35]], q(48, 24), { mod: (a, v) => 1 + (v > 0.5 ? 0.012 * Math.cos(a * 16) : 0) }), red);
    for (const h of [3.45, 4.3]) top.add(new THREE.TorusGeometry(R + 0.36, 0.05, 5, q(48, 24)), gold, [0, h, 0], [Math.PI / 2, 0, 0]);
    top.add(lathe([[1.5, 0.35], [1.35, 0.6], [1.3, 3.2], [1.6, 3.5]], 12, { crease: 20 }), mirror);
    for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; top.add(cyl(0.07, 0.07, 3.2, 6), gold, [Math.cos(a) * 1.4, 1.9, Math.sin(a) * 1.4]); }
    top.add(ball(0.2, 10), gold, [0, 6.6, 0]).add(cyl(0.02, 0.02, 1.0, 5), gold, [0, 7.1, 0]);
    for (let k = 0; k < 16; k++) { const a = (k / 16) * TAU; top.add(rbox(0.05, 0.5, 1.3, 0.02), cream, [Math.cos(a) * (R + 0.41), 3.9, Math.sin(a) * (R + 0.41)], [0, -a, 0]); }
  });
  const deck = still.build();
  deck.position.set(x, y, z);
  add(deck);
  top.build(turn);
  const coats = [0xf0ece2, 0x2a2624, 0x8a5a34, 0xd8c7a8, 0x5a4a44], tack = [0xb3121c, 0x1f4fa0, 0x1d6b3a, 0xe0ac3c];
  const rows: THREE.Group[] = [];
  dry(() => {
    for (let ph = 0; ph < 3; ph++) {
      const g = new Parts();
      for (let k = ph; k < 18; k += 3) {
        const a = (k / 18) * TAU, rr = k % 2 ? 4.4 : 2.9, i = (k * 7) % 5;
        g.sub(galloper(color(coats[i], 0.4), color(i === 1 ? 0xf0ece2 : 0x3a2a20, 0.7), color(tack[k % 4], 0.4), gold, color(0x111111, 0.3)), [Math.cos(a) * rr, 0.42, Math.sin(a) * rr], [0, -a - Math.PI / 2, 0], 0.86);
        g.add(cyl(0.025, 0.025, 3.6, 6), gold, [Math.cos(a) * rr, 2.0, Math.sin(a) * rr]);
      }
      const o = new THREE.Group();
      g.build(o);
      rows.push(o);
      turn.add(o);
    }
  });
  const n = FINE ? 96 : 48;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, c = Math.cos(a), sn = Math.sin(a);
    list.push(B(c * (R + 0.48), 4.3, sn * (R + 0.48), 0xffd9a0, 0.3, i % 2 ? 0.6 : 0, (i / n) * 6), B(c * (R + 0.42), 3.42, sn * (R + 0.42), 0xffc070, 0.26));
    if (i % 6 === 0) for (let k = 1; k < 9; k++) { const t = k / 9; list.push(B(c * (R + 0.35) * (1 - t * 0.9), 4.42 + t * 2.0 + Math.sin(t * Math.PI) * -0.12, sn * (R + 0.35) * (1 - t * 0.9), k % 2 ? 0xffd9a0 : 0xff5a4a, 0.24, 0.5, t)); }
  }
  turn.add(bulbPoints(list));
  turn.position.set(x, y, z);
  G.scene.add(turn);
  addLamp(new THREE.Vector3(x, y + 2.6, z), 0xffb060, 3.6, 14);
  let t = 0;
  G.updaters.push((dt) => {
    t += dt;
    turn.rotation.y = t * 0.62;
    rows.forEach((o, k) => (o.position.y = 0.22 * Math.sin(t * 2.6 + (k * TAU) / 3) + 0.1));
  });
}

/** The helter-skelter: a striped lighthouse with a slide wound round it. */
function helter(z: number, x: number) {
  const y = landAt(x, z) - 0.2, H = 12.5, p = new Parts(), r = (h: number) => 2.55 - (h / H) * 1.25;
  const skin = striped('helter', '#e8b422', '#b3121c', (g, W, HH) => {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const cx = (i + 0.5) * (W / 4), cy = (j + 0.5) * (HH / 4), w = W / 8 - 3, h = HH / 8 - 3;
      g.beginPath(); g.moveTo(cx, cy - h); g.lineTo(cx + w, cy); g.lineTo(cx, cy + h); g.lineTo(cx - w, cy); g.fill();
    }
  });
  const red = color(0xb3121c, 0.45), gold = color(0xe0ac3c, 0.35, 0.6), blue = color(0x1f4fa0, 0.45), slide = color(0xd8dce2, 0.3, 0.5);
  dry(() => {
    p.add(lathe([[r(0), 0], [r(H), H]], q(24, 12), { uv: [3, 4] }), skin);
    p.add(lathe([[1.3, H], [1.9, H + 0.1], [1.95, H + 0.3], [1.85, H + 0.35]], 16), red);
    for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU; p.add(cyl(0.04, 0.04, 1.0, 5), gold, [Math.cos(a) * 1.8, H + 0.85, Math.sin(a) * 1.8]); if (k % 2) p.add(cyl(0.06, 0.06, 2.3, 5), gold, [Math.cos(a) * 1.25, H + 1.4, Math.sin(a) * 1.25]); }
    p.add(new THREE.TorusGeometry(1.8, 0.05, 5, 20), gold, [0, H + 1.35, 0], [Math.PI / 2, 0, 0]);
    p.add(lathe([[1.75, H + 2.4], [1.3, H + 2.9], [0.5, H + 3.8], [0.08, H + 4.9]], 16, { uv: [2, 1] }), striped('canopy', '#f4ead2', '#b3121c', () => {}));
    p.add(ball(0.16, 8), gold, [0, H + 5, 0]);
    // the slide: four times round, with sides to keep you in
    const n = 120, floor: V3[] = [], rim: V3[] = [], turns = 3.6;
    for (let i = 0; i <= n; i++) {
      const t = i / n, a = -t * turns * TAU, h = H - 0.4 - t * (H - 1.0), rr = r(h);
      floor.push([Math.cos(a) * (rr + 0.42), h, Math.sin(a) * (rr + 0.42)]);
      rim.push([Math.cos(a) * (rr + 0.9), h + 0.34, Math.sin(a) * (rr + 0.9)]);
      if (i % (FINE ? 1 : 2) === 0) bulb(new THREE.Vector3(x + Math.cos(a) * (rr + 0.96), y + h + 0.42, z + Math.sin(a) * (rr + 0.96)), i % 2 ? 0xffd070 : 0xff5a3a, 0.3, 0.5, t * 9);
    }
    p.add(pipe(floor, 0.42, { seg: 6, flat: [1, 0.22], cap: false }), slide);
    p.add(pipe(rim, 0.06, { seg: 5, cap: false }), red);
    p.add(rbox(1.6, 2.4, 0.5, 0.06), blue, [0, 1.3, r(1) + 0.05]);
  });
  const g = p.build();
  g.position.set(x, y, z);
  add(g);
  for (let k = 0; k < 14; k++) { const a = (k / 14) * TAU; bulb(new THREE.Vector3(x + Math.cos(a) * 1.85, y + H + 2.36, z + Math.sin(a) * 1.85), 0xffe0a0, 0.34); }
  bulb(new THREE.Vector3(x, y + H + 5.2, z), 0xffe08a, 1.4);
  addLamp(new THREE.Vector3(x + 2.5, y + 4, z), 0xffa050, 2.6, 14);
}

/** A row of wooden market chalets, red roofs under snow, lit from inside. */
function chalets(pts: P2[], every: number, turn: number) {
  const wood = color(0x6b4326, 0.8), dark = color(0x3f2818, 0.85), roof = color(0x8d1c1c, 0.7), glow = M.emissive(0xffb45e, 1.3), goods = [0xc4161c, 0x1d6b3a, 0xe0ac3c, 0xf4ead2, 0x1f4fa0];
  let n = 0;
  for (const a of walk(pts, every)) {
    const p = new Parts(), r = rng(++n * 31);
    p.add(new THREE.BoxGeometry(3.4, 0.95, 0.12), wood, [0, 0.55, 1.0]);
    p.add(new THREE.BoxGeometry(3.4, 2.5, 0.1), wood, [0, 1.3, -1.0]);
    for (const e of [-1, 1]) { p.add(new THREE.BoxGeometry(0.1, 2.5, 2.1), wood, [e * 1.68, 1.3, 0]); p.add(rbox(0.14, 2.6, 0.14, 0.02), dark, [e * 1.66, 1.3, 1.02]); }
    p.add(new THREE.BoxGeometry(3.5, 0.07, 0.6), dark, [0, 1.06, 1.12]);
    p.add(new THREE.BoxGeometry(3.2, 0.9, 0.04), glow, [0, 1.75, -0.9]);
    for (let k = 0; k < 12; k++) p.add(rbox(0.2, 0.16 + r() * 0.2, 0.2, 0.05), color(goods[Math.floor(r() * 5)], 0.7), [-1.5 + k * 0.27, 1.2, 1.0 + (r() - 0.5) * 0.2]);
    for (const e of [-1, 1]) p.add(new THREE.BoxGeometry(4.0, 0.08, 1.75), roof, [0, 2.92, e * 0.72], [e * 0.52, 0, 0]);
    p.add(rbox(3.4, 0.36, 0.06, 0.02), color(0xf4ead2, 0.7), [0, 2.32, 1.12]);
    const g = p.build();
    g.position.set(a.x, landAt(a.x, a.z), a.z);
    g.rotation.y = Math.atan2(a.tx, a.tz) + turn;
    g.updateMatrixWorld(true);
    add(g);
    const w = (px: number, py: number, pz: number) => g.localToWorld(new THREE.Vector3(px, py, pz));
    string(w(-2, 2.5, 1.5), w(2, 2.5, 1.5), 0.08, FINE ? 0.22 : 0.4, n % 2 ? WARM : FESTIVE, { size: 0.2, wire: false });
    if (n % 2) addLamp(w(0, 1.7, 1.2), 0xffb060, 1.9, 7);
  }
}

// =====================================================================
export function gardens() {
  const [west] = railway();
  train(west);

  // ---- West Gardens
  const f = rossFountain();
  f.position.set(103, landAt(103, -166) + 0.35, -166);
  floodlight(f, 0xffc46a, 1.9, 7, f.position.y);
  add(f);
  glades.push({ x: 103, z: -166, r: 13 }, { x: 116, z: -160, r: 9 }, { x: 124, z: -156, r: 7 });
  const ring = (r: number, a0 = 0, a1 = TAU): P2[] => Array.from({ length: 13 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / 12; return [-166 + Math.sin(a) * r, 103 + Math.cos(a) * r]; });
  for (let k = 0; k < 4; k++) {
    bed(ring(7.0, k * (TAU / 4) + 0.12, (k + 1) * (TAU / 4) - 0.12), 1.3, k % 2 ? [3, 0] : [1, 0], false, k + 1);
    kneeRail(ring(7.9, k * (TAU / 4) + 0.1, (k + 1) * (TAU / 4) - 0.1));
  }
  const walkway: P2[] = [[-154, 105.4], [-133, 107.6], [-108, 109], [-84, 109.9], [-58, 110.4], [-38, 111.2], [-14, 112.6], [2, 114]];
  benches(walkway, 5.2, 2.0);
  kneeRail(walkway.map(([a, b]) => [a, b - 1.9]));
  for (const [a, b, k] of [[-150, -128, [0, 1, 2]], [-112, -96, [2, 3]], [-50, -30, [1, 0]], [-24, -11, [3, 2]]] as [number, number, number[]][]) bed([[a, 120.4], [(a + b) / 2, 121.2], [b, 120.6]], 2.2, k, false, Math.abs(a));
  bandstand(-71, 99.5);
  floralClock(4.5, 122.5);
  bed([[-3, 126.6], [1, 127.2], [5, 127.4]], 1.0, [0, 1], false, 5);
  cottage(-8, 113.5, 0.35);

  // ---- the great and the good
  const P = MARKS.princes, stand: Pose = (r) => { poseStand(r, 1); hold(r, false, 0.15, 0.16, 0.03); };
  const bless: Pose = (r) => { poseStand(r, 2); hold(r, true, 0.42, 0.22, 0.26); hold(r, false, 0.16, 0.12, 0.02); r.head.rotation.z = -0.12; };
  worthy(P + 32, 15.4, false, 2.9, false, stand);
  worthy(P + 96, 15.4, true, 3.0, true, bless);
  greys(P + 178, 16);
  worthy(P + 224, 15.2, true, 3.1, false, stand);
  worthy(P + 282, 15.4, false, 2.8, false, bless);
  worthy(P + 300, 15.4, false, 2.7, true, stand);

  // ---- East Gardens
  const terrace: P2[] = [[64, 121.8], [84, 121.6], [104, 122], [124, 123]];
  if (!XMAS) {
    benches(terrace, 5.6, -1.9);
    bed([[74, 115.6], [92, 114.6], [104, 115]], 2.2, [0, 1, 2], false, 9);
    bed([[60, 126.6], [72, 126.8], [86, 126.6]], 1.3, [2, 3], false, 10);
    glades.push({ x: 111, z: 84, r: 9 }, { x: 111, z: 100, r: 9 }, { x: 121, z: 92, r: 8 });
    return;
  }
  const flyer = { x: 106, z: 74 };
  for (const [x, z, r] of [[flyer.x, flyer.z, 13], [108, 95, 9], [101, 110, 8], [119, 84, 10], [120, 102, 9], [125, 92, 7]] as const) glades.push({ x, z, r });
  // it wants its place as distances along and across the street
  const s = P + 266 + (flyer.z - 57), at = toWorld(s, 0, 0);
  starFlyer(s, at.x - flyer.x, landAt(flyer.x, flyer.z) - baseH(s) + 0.2);
  carousel(95, 108);
  helter(110, 101);
  chalets(terrace, 6.2, Math.PI / 2);
  // lights strung over the lawn from pole to pole
  const pole = color(0x23262a, 0.6), poles: P2[] = [[66, 114], [84, 117.5], [103, 117], [122, 116], [84, 99], [103, 99.5], [124, 104]], tops = poles.map(([z, x]) => new THREE.Vector3(x, landAt(x, z) + 5.4, z)), pp = new Parts();
  for (const t of tops) pp.add(cyl(0.05, 0.07, 5.6, 6), pole, [t.x, t.y - 2.7, t.z]);
  add(pp.build());
  for (const [a, b, c] of [[0, 1, 0], [1, 2, 1], [2, 3, 0], [1, 4, 1], [4, 5, 0], [5, 6, 1], [2, 5, 0], [3, 6, 1], [0, 4, 0]]) string(tops[a], tops[b], 1.0, 0.6, c ? FESTIVE : WARM, { size: 0.32, speed: 0.2 });
}
