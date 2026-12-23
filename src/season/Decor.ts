import * as THREE from 'three';
import { M, color } from '../art/Materials';
import { aim, ball, cyl, extrude, lathe, loft, model, Parts, pipe, q, rbox, torus, V3 } from '../art/Model';
import { QUALITY } from '../core/Platform';
import { rng } from '../art/Textures';
import { Bulb, bulbPoints, FESTIVE, WARM } from './Bulbs';

/**
 * Christmas decorations, as models. Plain ones are cached and cloned like every other prop; their
 * fairy lights come along as children, so a snowman's or a lamp post's lights go flying with it.
 */
const FINE = QUALITY.detail >= 1;
const HALF = Math.PI / 2;
const PINE = 0x1f5a34, PINE_LO = 0x123a22, PINE_HI = 0x3a7a48, BERRY = 0xc4161c, GILT = 0xe2b23c;

// ------------------------------------------------------------------ greenery
/** Wee three-sided spikes set along a path, for tinsel, garlands and wreaths. */
function needles(path: THREE.Vector3[], r: number, gap: number, around: number, len: number, seed: number) {
  const rnd = rng(seed);
  const pos: number[] = [];
  const t = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), p = new THREE.Vector3();
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let carry = 0;
  for (let i = 0; i < path.length - 1; i++) {
    t.subVectors(path[i + 1], path[i]);
    const L = t.length();
    if (L < 1e-5) continue;
    t.divideScalar(L);
    a.set(Math.abs(t.y) > 0.9 ? 1 : 0, Math.abs(t.y) > 0.9 ? 0 : 1, 0).cross(t).normalize();
    b.crossVectors(t, a);
    for (let s = carry; s < L; s += gap) {
      carry = s + gap - L;
      const off = rnd() * 6.28;
      for (let k = 0; k < around; k++) {
        const an = off + ((k + rnd() * 0.5) / around) * Math.PI * 2;
        d.copy(a).multiplyScalar(Math.cos(an)).addScaledVector(b, Math.sin(an));
        p.copy(path[i]).addScaledVector(t, s).addScaledVector(d, r * 0.4);
        const side = v[0].crossVectors(d, t), w = len * 0.3;
        const tip = v[3].copy(p).addScaledVector(d, len * (0.75 + rnd() * 0.5)).addScaledVector(t, (rnd() - 0.3) * len * 1.1);
        const A = p.clone().addScaledVector(side, w), B = p.clone().addScaledVector(side, -w), C = p.clone().addScaledVector(t, w);
        for (const tri of [[A, B, tip], [B, C, tip], [C, A, tip]]) for (const q3 of tri) pos.push(q3.x, q3.y, q3.z);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** A rope of evergreen along a path. Adds itself to `p`. */
export function garland(p: Parts, path: V3[], r = 0.09, seed = 1) {
  const pts = path.map((v) => new THREE.Vector3(...v));
  p.add(pipe(pts, r * 0.62, { seg: FINE ? 5 : 4 }), color(PINE_LO, 0.95));
  if (!FINE) return;
  p.add(needles(pts, r, 0.11, 4, r * 1.3, seed), color(PINE, 0.95));
  p.add(needles(pts, r, 0.24, 3, r * 1.4, seed + 9), color(PINE_HI, 0.95));
}

/** A swag: hangs from `a` to `b`, `dip` lower in the middle. */
export function swag(a: V3, b: V3, dip: number, n = FINE ? 8 : 4): V3[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - dip * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t] as V3;
  });
}

/** A big red bow, facing +Z. */
export function bow(p: Parts, at: V3, s = 1, rot: V3 = [0, 0, 0], hex = BERRY) {
  const b = new Parts(), red = color(hex, 0.45), lo = color(hex, 0.6);
  for (const k of [-1, 1]) {
    b.add(loft([{ t: 0, w: 0.02, d: 0.03 }, { t: 0.09, w: 0.075, d: 0.045 }, { t: 0.17, w: 0.085, d: 0.05 }, { t: 0.2, w: 0.05, d: 0.03 }], { axis: 'x', seg: q(10, 6), sub: 1, cap: 'round', dome: 0.01 }), red, null, null, [k, 1, 1]);
    b.add(extrude([[0, 0], [k * 0.05, 0.02], [k * 0.15, -0.25], [k * 0.1, -0.23], [k * 0.06, -0.27]], 0.012), lo, [0, 0, -0.005]);
  }
  b.add(ball(0.035, 8), red, [0, 0, 0.02]);
  p.sub(b, at, rot, s);
}

/** A wreath facing +Z. */
export function wreath(p: Parts, at: V3, R = 0.3, rot: V3 = [0, 0, 0], seed = 3) {
  const w = new Parts();
  const ring: V3[] = Array.from({ length: 17 }, (_, i) => [Math.cos((i / 16) * 6.2832) * R, Math.sin((i / 16) * 6.2832) * R, 0]);
  garland(w, ring, R * 0.3, seed);
  const r = rng(seed);
  for (let i = 0; i < (FINE ? 14 : 6); i++) {
    const a = r() * 6.28, rr = R * (0.86 + r() * 0.28);
    w.add(ball(R * 0.075, 6), color(i % 4 ? BERRY : GILT, 0.35), [Math.cos(a) * rr, Math.sin(a) * rr, R * 0.27]);
  }
  bow(w, [0, -R * 0.98, R * 0.3], R * 2.4);
  p.sub(w, at, rot);
}

// ------------------------------------------------------------------ the tree
export interface TreeOpts { h: number; seed?: number; trunk?: number; baubles?: boolean; lights?: boolean }

/** Drooping boughs in tiers, each a wee ridged blade: thousands of flat faces for the snow to sit on. */
function boughs(h: number, R: number, y0: number, seed: number, dense: number) {
  const r = rng(seed);
  const tiers = Math.max(6, Math.round(h * 1.5 * dense) + 3);
  const pos: number[] = [];
  const V = (a: number, rr: number, y: number) => [Math.cos(a) * rr, y, Math.sin(a) * rr];
  for (let k = 0; k < tiers; k++) {
    const t = k / tiers;
    const reach = R * Math.pow(1 - t, 0.92) + 0.05 * h * 0.3;
    const y = y0 + (h - y0) * t + 0.02 * h;
    const n = Math.max(6, Math.round((8 + reach * 5.5) * dense));
    const drop = reach * 0.42;
    for (let i = 0; i < n; i++) {
      const a = ((i + (k % 2) * 0.5 + r() * 0.35) / n) * Math.PI * 2;
      const L = reach * (0.82 + r() * 0.3), wd = (Math.PI * 0.85) / n + 0.05;
      const yy = y + (r() - 0.5) * 0.1 * reach;
      const root = V(a, L * 0.12, yy + drop * 0.35), tip = V(a, L, yy - drop * (0.75 + r() * 0.4));
      const m = L * 0.62, l = V(a - wd, m, yy - drop * 0.55), rt = V(a + wd, m, yy - drop * 0.55), ridge = V(a, m * 0.95, yy - drop * 0.12);
      // split tips, so the outline is feathery
      const l2 = V(a - wd * 0.75, L * 0.92, yy - drop * 0.95), r2 = V(a + wd * 0.75, L * 0.92, yy - drop * 0.95);
      for (const tri of [[root, ridge, l], [root, rt, ridge], [l, ridge, l2], [ridge, tip, l2], [ridge, r2, tip], [rt, r2, ridge]]) for (const v of tri) pos.push(...v);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

const treeRadius = (h: number) => h * 0.3;

/** A Christmas tree standing on y = 0, with its lights on (or, with neither baubles nor lights, just a tree). */
export function treeModel({ h, seed = 1, trunk = 0.1, baubles = true, lights = true }: TreeOpts): THREE.Object3D {
  const g = model(`xtree|${h}|${seed}|${trunk}|${baubles}`, () => {
    const p = new Parts();
    const R = treeRadius(h), y0 = h * trunk;
    const d = FINE ? 1 : 0.6;
    p.add(cyl(h * 0.012, h * 0.03, h * 0.9, q(10, 5)), color(0x4a3020, 0.95), [0, h * 0.45, 0]);
    p.add(lathe([[R * 0.62, y0], [R * 0.4, y0 + h * 0.2], [R * 0.2, h * 0.6], [0.0001, h * 0.97]], q(12, 7), { cap: 'flat' }), color(0x0d2a18, 1));
    p.add(boughs(h, R, y0, seed, d), fir());
    p.add(boughs(h * 0.985, R * 0.9, y0 + h * 0.03, seed + 40, d * 0.8), fir());
    if (baubles) {
      const r = rng(seed + 7), cols = [BERRY, GILT, 0xd8dde6, 0x2456c4, BERRY, GILT];
      const n = Math.round((FINE ? 26 : 12) + h * (FINE ? 9 : 3));
      const s = Math.min(0.16, 0.045 + h * 0.009);
      for (let i = 0; i < n; i++) {
        const t = Math.pow(r(), 1.4) * 0.9, a = i * 2.39996;
        const rr = R * Math.pow(1 - t, 0.92) * 0.97;
        const y = y0 + (h - y0) * t - rr * 0.33;
        p.add(ball(s, FINE ? 9 : 6), color(cols[i % 6], 0.18, 0.55), [Math.cos(a) * rr, y, Math.sin(a) * rr]);
      }
      // the star
      const S = 0.09 + h * 0.035, out: [number, number][] = [];
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + HALF, rr = i % 2 ? S * 0.42 : S;
        out.push([Math.cos(a) * rr, Math.sin(a) * rr]);
      }
      p.add(extrude(out, S * 0.3, S * 0.08), M.emissive(0xffd77a, 2.6), [0, h + S * 0.75, 0]);
    }
    return p.build();
  });
  if (lights) g.add(treeLights(h, seed, trunk));
  return g;
}

let _fir: THREE.MeshStandardMaterial | null = null;
/** Needles: the winter shader does the rest. */
function fir() {
  if (!_fir) {
    _fir = new THREE.MeshStandardMaterial({ color: PINE, roughness: 0.95 });
    _fir.userData.win = 'fir';
  }
  return _fir;
}

const lightGeo = new Map<string, THREE.Points>();
/** The same string of lights again, sharing its geometry. */
function again(key: string, make: () => Bulb[]) {
  let p = lightGeo.get(key);
  if (!p) lightGeo.set(key, (p = bulbPoints(make())));
  const c = new THREE.Points(p.geometry, p.material);
  c.renderOrder = p.renderOrder;
  return c;
}

function treeLights(h: number, seed: number, trunk: number) {
  return again(`tree|${h}|${seed}|${trunk}`, () => {
    const out: Bulb[] = [], R = treeRadius(h), y0 = h * trunk;
    const turns = 4 + h * 0.75, gap = (FINE ? 0.2 : 0.34) * (0.6 + h * 0.055);
    // round and round, from the bottom to the top
    let t = 0, i = 0;
    const warm = seed % 2 === 0;
    while (t < 1) {
      const rr = R * Math.pow(1 - t, 0.92) * 1.02 + 0.03;
      const a = t * turns * Math.PI * 2;
      out.push({
        p: new THREE.Vector3(Math.cos(a) * rr, y0 + (h - y0) * t - rr * 0.36, Math.sin(a) * rr),
        hex: warm ? WARM[0] : FESTIVE[i % 5], size: 0.14 + h * 0.012, speed: i % 3 ? 0.25 + (i % 7) * 0.06 : 0, phase: (i * 0.618) % 1,
      });
      t += gap / Math.max(gap * 2, turns * Math.PI * 2 * rr * 0.55 + h * 0.25);
      i++;
    }
    out.push({ p: new THREE.Vector3(0, h + 0.1 + h * 0.03, 0), hex: 0xffd77a, size: 0.7 + h * 0.12, speed: 0, phase: 0 });
    return out;
  });
}

// ------------------------------------------------------------------ on the street
const SCARVES = [[BERRY, 0xf2efe8], [0x7a1f3d, 0xf2f2f2], [0x0b6b3a, 0xf2f2f2], [0x1b4f9c, 0xf2c14e]];

/** A snowman, 1.7 m to the top of his hat, centred on the origin and facing +Z. */
export function snowmanModel(i = 0) {
  return model(`snowman|${i % 8}`, () => {
    const p = new Parts();
    const snow = color(0xe9eff8, 0.92), coal = color(0x17171a, 0.8), wood = color(0x4a3020, 0.95);
    const s = q(18, 9);
    const lump = (r: number, y: number, k: number) => p.add(ball(r, s, 0.92, 1 + 0.03 * Math.sin(k * 5), 1), snow, [Math.sin(k * 3) * 0.015, y, 0]);
    lump(0.42, -0.5, i);
    lump(0.31, 0.06, i + 1);
    lump(0.22, 0.48, i + 2);
    // coal eyes, a crooked smile, buttons, and the carrot
    for (const x of [-0.075, 0.075]) p.add(ball(0.026, 7), coal, [x, 0.54, 0.2]);
    for (let k = -2; k <= 2; k++) p.add(ball(0.015, 5), coal, [k * 0.04, 0.4 + Math.abs(k) * 0.016 + (i % 2 ? 0 : k * 0.006), 0.2]);
    for (const y of [0.18, 0.05, -0.08]) p.add(ball(0.024, 6), coal, [0, y, 0.305 - Math.abs(y - 0.05) * 0.1]);
    p.add(cyl(0.004, 0.034, 0.24, 7), color(0xff7a1a, 0.7), [0, 0.475, 0.3], [HALF, 0, 0.1]);
    // twigs for arms
    for (const k of [-1, 1]) {
      p.add(pipe([[k * 0.26, 0.14, 0.02], [k * 0.5, 0.26 + (i % 3) * 0.05, 0.08], [k * 0.68, 0.44, 0.1]], [0.016, 0.013, 0.008], { seg: 5, curve: true, steps: 2 }), wood);
      for (const [dx, dy] of [[0.05, 0.1], [0.11, 0.02]]) p.add(pipe([[k * 0.6, 0.36, 0.095], [k * (0.6 + dx), 0.38 + dy, 0.12]], [0.008, 0.004], { seg: 4 }), wood);
    }
    const [a, b] = SCARVES[i % 4].map((c) => color(c, 0.95));
    for (let k = 0; k < 12; k++) {
      const an = (k / 12) * 6.2832;
      p.add(ball(0.062, FINE ? 7 : 5, 0.9, 1.15, 1), k % 2 ? a : b, [Math.cos(an) * 0.2, 0.29, Math.sin(an) * 0.2]);
    }
    for (let k = 0; k < 4; k++) p.add(rbox(0.1, 0.085, 0.035, 0.012), k % 2 ? a : b, [0.13 + k * 0.008, 0.24 - k * 0.083, 0.245 + (k < 2 ? k * 0.03 : 0.045)], [-0.12, 0, 0.1]);
    // hats: a topper, a tammy, a bobble hat, a traffic cone (this is Scotland)
    const h = i % 4;
    if (h === 0) {
      p.add(cyl(0.27, 0.27, 0.025, s), coal, [0, 0.64, 0], [0, 0, 0.08]);
      p.add(cyl(0.175, 0.165, 0.26, s), coal, [-0.01, 0.78, 0], [0, 0, 0.08]);
      p.add(cyl(0.176, 0.174, 0.05, s, true), a, [0, 0.68, 0], [0, 0, 0.08]);
    } else if (h === 1) {
      p.add(loft([{ t: 0, w: 0.19 }, { t: 0.05, w: 0.29 }, { t: 0.11, w: 0.27 }, { t: 0.16, w: 0.12 }], { seg: s, sub: 1, cap: ['flat', 'round'], uv: [3, 0.6] }), M.tartan('red'), [-0.02, 0.6, 0], [0.1, 0, 0.12]);
      p.add(ball(0.05, 8), color(BERRY, 0.95), [-0.04, 0.78, 0.01]);
    } else if (h === 2) {
      p.add(lathe([[0.205, 0], [0.21, 0.07], [0.19, 0.12], [0.12, 0.22], [0.0001, 0.25]], s, { cap: 'none' }), b, [0, 0.55, 0]);
      p.add(cyl(0.213, 0.213, 0.065, s, true), a, [0, 0.59, 0]);
      p.add(ball(0.065, 8), a, [0, 0.82, 0]);
    } else {
      p.add(lathe([[0.17, 0], [0.142, 0.03], [0.075, 0.25], [0.03, 0.42], [0.0001, 0.42]], s, { cap: 'none' }), color(0xff6a13, 0.55), [0, 0.58, 0], [0.06, 0, 0.1]);
      p.add(lathe([[0.117, 0.12], [0.075, 0.26]], s, { cap: 'none' }), color(0xf4f4f0, 0.35), [0, 0.58, 0], [0.06, 0, 0.1]);
    }
    return p.build();
  });
}

const WRAPS: [number, number][] = [[BERRY, GILT], [0x1b7a3d, BERRY], [0x2456c4, 0xe9eff8], [0xe9eff8, BERRY], [0x6a2a8a, GILT], [GILT, 0x1b7a3d]];

/** A present, w x h x d half-sizes, centred. */
export function presentModel(i: number, [w, h, d]: V3) {
  return model(`present|${i % 6}|${w}|${h}|${d}`, () => {
    const p = new Parts();
    const [a, b] = WRAPS[i % 6], paper = color(a, 0.42), rib = color(b, 0.3, 0.25);
    p.add(rbox(w * 2, h * 1.6, d * 2, 0.012), paper, [0, -h * 0.2, 0]);
    p.add(rbox(w * 2.1, h * 0.42, d * 2.1, 0.012), paper, [0, h * 0.79, 0], null, null, 1.1);
    const t = Math.min(w, d) * 0.3;
    p.add(rbox(t, h * 1.62, d * 2.02, 0.004), rib, [0, -h * 0.2, 0]);
    p.add(rbox(w * 2.02, h * 1.62, t, 0.004), rib, [0, -h * 0.2, 0]);
    p.add(rbox(t, h * 0.44, d * 2.12, 0.004), rib, [0, h * 0.79, 0]);
    p.add(rbox(w * 2.12, h * 0.44, t, 0.004), rib, [0, h * 0.79, 0]);
    for (let k = 0; k < 4; k++) {
      const an = k * HALF + 0.785, s = Math.min(w, d) * 0.55;
      p.add(torus(s * 0.55, s * 0.13, q(12, 7), 5), rib, [Math.cos(an) * s * 0.55, h + s * 0.42, Math.sin(an) * s * 0.55], [0, -an, 0], [1, 0.75, 1]);
    }
    return p.build();
  });
}

/** A nutcracker in the uniform of the Castle guard, 2.3 m, centred, facing +Z. */
export function nutcrackerModel(i = 0) {
  return model(`nutcracker|${i % 2}`, () => {
    const p = new Parts();
    const s = q(16, 9);
    const coat = color(i % 2 ? 0x1b3f8a : 0xb3141b, 0.4), blk = color(0x141416, 0.35), gold = M.gold(), wht = color(0xf4f1ea, 0.5), face = color(0xf0c49c, 0.55);
    p.add(cyl(0.36, 0.38, 0.12, s), color(0x5a3a20, 0.6), [0, -1.09, 0]);
    for (const x of [-0.13, 0.13]) {
      p.add(cyl(0.1, 0.085, 0.62, s), wht, [x, -0.55, 0]);
      p.add(cyl(0.11, 0.1, 0.34, s), blk, [x, -0.86, 0]);
      p.add(rbox(0.19, 0.09, 0.3, 0.04), blk, [x, -0.99, 0.06]);
    }
    p.add(lathe([[0.27, -0.28], [0.25, 0], [0.21, 0.1], [0.27, 0.42], [0.2, 0.5], [0.12, 0.54]], s), coat);
    p.add(cyl(0.225, 0.235, 0.09, s, true), blk, [0, 0.08, 0]);
    p.add(rbox(0.1, 0.085, 0.03, 0.01), gold, [0, 0.08, 0.225]);
    for (const y of [0.18, 0.27, 0.36]) {
      p.add(rbox(0.26 - Math.abs(y - 0.27) * 0.6, 0.025, 0.02, 0.006), gold, [0, y, 0.245]);
      for (const x of [-0.09, 0.09]) p.add(ball(0.022, 6), gold, [x, y, 0.25]);
    }
    for (const x of [-1, 1]) {
      p.add(cyl(0.075, 0.07, 0.56, s), coat, [x * 0.33, 0.16, 0], [0, 0, x * 0.07]);
      p.add(cyl(0.12, 0.05, 0.06, s), gold, [x * 0.29, 0.46, 0]);
      p.add(ball(0.07, 8), wht, [x * 0.35, -0.16, 0]);
    }
    // the head: a lever jaw, a moustache, and a beard of white fluff
    p.add(cyl(0.17, 0.165, 0.3, s), face, [0, 0.68, 0]);
    p.add(rbox(0.15, 0.09, 0.05, 0.01), wht, [0, 0.6, 0.155]);
    p.add(rbox(0.16, 0.012, 0.055, 0.002), blk, [0, 0.6, 0.158]);
    p.add(loft([{ t: -0.12, w: 0.03, d: 0.02 }, { t: 0, w: 0.09, d: 0.05 }, { t: 0.1, w: 0.12, d: 0.05 }], { seg: q(10, 6), sub: 1, cap: 'round', n: 2.5 }), wht, [0, 0.47, 0.15]);
    for (const x of [-1, 1]) {
      p.add(pipe([[x * 0.01, 0.665, 0.175], [x * 0.08, 0.66, 0.17], [x * 0.13, 0.7, 0.13]], [0.02, 0.018, 0.004], { seg: 5 }), wht);
      p.add(ball(0.026, 7), wht, [x * 0.065, 0.75, 0.15]);
      p.add(ball(0.014, 6), blk, [x * 0.065, 0.75, 0.172]);
      p.add(rbox(0.07, 0.014, 0.02, 0.004), blk, [x * 0.065, 0.795, 0.16], [0, 0, x * 0.2]);
      p.add(ball(0.03, 6), color(0xe8705a, 0.6), [x * 0.105, 0.69, 0.13]);
    }
    p.add(ball(0.03, 7), color(0xe8906a, 0.6), [0, 0.71, 0.18]);
    // the shako
    p.add(cyl(0.2, 0.18, 0.32, s), blk, [0, 0.98, 0]);
    p.add(cyl(0.205, 0.205, 0.03, s), gold, [0, 1.13, 0]);
    p.add(cyl(0.186, 0.186, 0.03, s), gold, [0, 0.84, 0]);
    p.add(extrude([[0, 0.09], [0.06, 0], [0, -0.09], [-0.06, 0]], 0.02), gold, [0, 0.99, 0.195]);
    p.add(extrude([[-0.16, 0], [-0.1, 0.1], [0, 0.13], [0.1, 0.1], [0.16, 0]], 0.02), blk, [0, 0.83, 0.12], [HALF, 0, 0]);
    p.add(loft([{ t: 0, w: 0.03 }, { t: 0.1, w: 0.06 }, { t: 0.2, w: 0.02 }], { seg: 8, sub: 1, cap: 'round' }), color(BERRY, 0.9), [0, 1.14, 0.14]);
    return p.build();
  });
}

/** Candy-cane post, 1.5 m, standing on y = 0. */
export function candyCaneModel() {
  return model('candycane', () => {
    const p = new Parts();
    const path: V3[] = [[0, 0, 0]];
    for (let i = 1; i <= 8; i++) path.push([0, i * 0.145, 0]);
    for (let i = 1; i <= 8; i++) {
      const a = (i / 8) * Math.PI * 1.1;
      path.push([0.17 - Math.cos(a) * 0.17, 1.16 + Math.sin(a) * 0.17, 0]);
    }
    for (let i = 0; i < path.length - 1; i++) p.add(pipe([path[i], path[i + 1]], 0.05, { seg: q(10, 6) }), color(i % 2 ? BERRY : 0xf6f3ee, 0.25));
    return p.build();
  });
}

/** What a lamp post wears: a spiral of lights, a wreath with a bow, and a lit star on a bracket. */
export function lampDressing(kind: number, side: number) {
  const g = model(`lampdress|${kind % 2}`, () => {
    const p = new Parts();
    wreath(p, [0, 1.28, -0.1], 0.27, [0, Math.PI, 0], 5 + kind);
    // evergreen wound up the shaft
    const path: V3[] = [];
    const n = FINE ? 44 : 20;
    for (let i = 0; i <= n; i++) {
      const t = i / n, a = t * Math.PI * 9;
      path.push([Math.cos(a) * 0.085, -1.7 + t * 2.7, Math.sin(a) * 0.085]);
    }
    p.add(pipe(path, 0.028, { seg: 4 }), color(PINE_LO, 0.95));
    if (FINE) p.add(needles(path.map((v) => new THREE.Vector3(...v)), 0.03, 0.07, 4, 0.06, 3), color(PINE, 0.95));
    // the bracket the motif hangs from
    p.add(pipe([[0, 1.55, 0], [0.75, 1.9, 0]], 0.018, { seg: 4 }), color(0x1d2226, 0.5, 0.6));
    return p.build();
  });
  g.add(again(`lamp|${kind % 2}`, () => {
    const out: Bulb[] = [];
    const n = FINE ? 56 : 24;
    for (let i = 0; i < n; i++) {
      const t = i / n, a = t * Math.PI * 9 + 0.6;
      out.push({ p: new THREE.Vector3(Math.cos(a) * 0.13, -1.65 + t * 2.6, Math.sin(a) * 0.13), hex: WARM[0], size: 0.13, speed: i % 4 ? 0 : 0.5, phase: (i * 0.618) % 1 });
    }
    for (const [x, y] of shape(kind % 2 ? 'snowflake' : 'star', 0.52, FINE ? 0.075 : 0.15)) {
      out.push({ p: new THREE.Vector3(0.78 + x, 1.62 + y, 0), hex: kind % 2 ? 0xbfe0ff : 0xffc04a, size: 0.15, speed: 0, phase: 0 });
    }
    return out;
  }));
  g.scale.x = side;
  return g;
}

// ------------------------------------------------------------------ light motifs
export type Motif = 'star' | 'snowflake' | 'thistle' | 'bell' | 'tree' | 'trolley' | 'bauble' | 'saltire' | 'comet';

/** Points along the outline of a motif about `R` metres in half-height, `gap` apart. */
export function shape(kind: Motif, R: number, gap: number): [number, number, number?][] {
  const lines: [number, number][][] = [];
  const tone: number[] = [];
  const add = (l: [number, number][], c = 0) => {
    lines.push(l);
    tone.push(c);
  };
  const arc = (cx: number, cy: number, r: number, a0: number, a1: number, n = 24, ry = r): [number, number][] =>
    Array.from({ length: n + 1 }, (_, i) => [cx + Math.cos(a0 + ((a1 - a0) * i) / n) * r, cy + Math.sin(a0 + ((a1 - a0) * i) / n) * ry]);
  const T = Math.PI * 2;
  switch (kind) {
    case 'star':
    case 'comet': {
      const pts = (k: number): [number, number][] => Array.from({ length: 11 }, (_, i) => {
        const a = (i / 10) * T + HALF, r = i % 2 ? 0.42 * k : k;
        return [Math.cos(a) * r, Math.sin(a) * r];
      });
      add(pts(1));
      add(pts(0.55), 1);
      if (kind === 'comet') for (const dy of [-0.28, 0, 0.28]) add(Array.from({ length: 12 }, (_, i) => [1 + i * 0.17 - Math.abs(dy) * 0.6, dy * (1 + i * 0.07) + Math.sin(i * 0.28) * 0.28] as [number, number]), 1);
      break;
    }
    case 'snowflake':
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * T + HALF, c = Math.cos(a), s = Math.sin(a);
        add([[0, 0], [c, s]]);
        for (const [d, l] of [[0.45, 0.3], [0.72, 0.22]]) for (const e of [-1, 1]) {
          const b = a + e * 0.95;
          add([[c * d, s * d], [c * d + Math.cos(b) * l, s * d + Math.sin(b) * l]], 1);
        }
      }
      break;
    case 'thistle':
      add([...arc(0, -0.05, 0.42, -HALF - 1.9, -HALF + 1.9, 18, 0.38)], 0);
      for (let k = -4; k <= 4; k++) add([[k * 0.085, 0.12], [k * 0.17, 0.95 - Math.abs(k) * 0.055]], 1);
      add([[0, -0.43], [0, -1]], 0);
      for (const e of [-1, 1]) add([[0, -0.62], [e * 0.35, -0.42], [e * 0.72, -0.38], [e * 0.44, -0.62], [e * 0.62, -0.82], [0, -0.86]], 0);
      break;
    case 'bell':
      for (const e of [-1, 1]) {
        const o = e * 0.5, lean = e * 0.28;
        const B = ([x, y]: [number, number]): [number, number] => [o + x * Math.cos(lean) - y * Math.sin(lean), y * Math.cos(lean) + x * Math.sin(lean)];
        add(([[-0.5, -0.5], [-0.36, -0.36], [-0.3, 0.12], [-0.2, 0.42], [0, 0.54], [0.2, 0.42], [0.3, 0.12], [0.36, -0.36], [0.5, -0.5], [-0.5, -0.5]] as [number, number][]).map(B), 0);
        add(arc(0, -0.62, 0.1, 0, T, 8).map(B), 0);
      }
      add([...arc(-0.24, 0.72, 0.22, 0, T, 12, 0.13)], 1);
      add([...arc(0.24, 0.72, 0.22, 0, T, 12, 0.13)], 1);
      break;
    case 'tree':
      add([[0, 1], [0.3, 0.52], [0.16, 0.52], [0.48, 0.06], [0.26, 0.06], [0.68, -0.6], [0.12, -0.6], [0.12, -0.92], [-0.12, -0.92], [-0.12, -0.6], [-0.68, -0.6], [-0.26, 0.06], [-0.48, 0.06], [-0.16, 0.52], [-0.3, 0.52], [0, 1]], 0);
      for (const [x, y] of [[0, 0.4], [0.16, 0.12], [-0.2, -0.12], [0.24, -0.36], [-0.3, -0.42], [0, -0.22]]) add([[x, y], [x + 0.001, y]], 1);
      break;
    case 'trolley':
      // the local hero
      add([[-1.1, 0.7], [-0.82, 0.66], [-0.52, -0.3], [0.72, -0.3]], 0);
      add([[-0.8, 0.5], [0.95, 0.36], [0.72, -0.1], [-0.6, -0.06]], 0);
      for (let k = 0; k < 5; k++) add([[-0.5 + k * 0.29, 0.44 - k * 0.02], [-0.42 + k * 0.245, -0.06]], 1);
      add([[-0.68, 0.2], [0.84, 0.13]], 1);
      add(arc(-0.38, -0.52, 0.14, 0, T, 9), 0);
      add(arc(0.58, -0.52, 0.14, 0, T, 9), 0);
      break;
    case 'bauble':
      add(arc(0, -0.15, 0.72, 0, T, 30), 0);
      add([[-0.16, 0.6], [-0.16, 0.76], [0.16, 0.76], [0.16, 0.6]], 1);
      add(arc(0, 0.86, 0.1, 0, T, 8), 1);
      add(Array.from({ length: 13 }, (_, i) => [-0.7 + (i / 12) * 1.4, -0.15 + (i % 2 ? 0.15 : -0.15)] as [number, number]), 1);
      break;
    case 'saltire':
      add([[-1.1, -0.68], [1.1, -0.68], [1.1, 0.68], [-1.1, 0.68], [-1.1, -0.68]], 0);
      for (const o of [-0.09, 0.09]) {
        add([[-1.0, -0.6 + o], [1.0, 0.6 + o]], 1);
        add([[-1.0, 0.6 + o], [1.0, -0.6 + o]], 1);
      }
      break;
  }
  const out: [number, number, number?][] = [];
  lines.forEach((l, li) => {
    let carry = 0;
    for (let i = 0; i < l.length - 1; i++) {
      const dx = (l[i + 1][0] - l[i][0]) * R, dy = (l[i + 1][1] - l[i][1]) * R, L = Math.hypot(dx, dy);
      let s = carry;
      for (; s <= L; s += gap) out.push([l[i][0] * R + (dx * s) / Math.max(L, 1e-6), l[i][1] * R + (dy * s) / Math.max(L, 1e-6), tone[li]]);
      carry = s - L;
    }
  });
  return out;
}

/** Colours for each motif: outline, detail. */
export const MOTIF_COLS: Record<Motif, [number, number]> = {
  star: [0xffc04a, 0xfff0c8], comet: [0xffc04a, 0xcfe6ff], snowflake: [0xe6f3ff, 0x86c2ff], thistle: [0x36d860, 0xc060ff], bell: [0xffc04a, 0xff3040],
  tree: [0x36e060, 0xff4030], trolley: [0xe6f3ff, 0xff4030], bauble: [0xff3040, 0xffc04a], saltire: [0x3a7bff, 0xf2f8ff],
};

// ------------------------------------------------------------------ ice
/** A row of icicles hanging from z = -w/2 to w/2 at y = 0, on x = 0. */
export function icicles(w: number, len: number, seed: number) {
  const r = rng(seed);
  const pos: number[] = [];
  for (let z = -w / 2 + 0.05; z < w / 2; z += 0.1 + r() * 0.22) {
    const l = len * (0.25 + r() * r() * 1.1), a = 0.016 + l * 0.032, tx = (r() - 0.5) * 0.02;
    const c = [[-a, 0], [0, a], [a, 0], [0, -a]];
    for (let k = 0; k < 4; k++) {
      const [x0, z0] = c[k], [x1, z1] = c[(k + 1) % 4];
      pos.push(x0, 0, z + z0, tx, -l, z, x1, 0, z + z1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
export const ice = () => color(0xc3d8f2, 0.14, 0.35);

export { aim };

// ------------------------------------------------------------------ bare trees
interface Limb { a: THREE.Vector3; b: THREE.Vector3; r: number; end: boolean }
const limbs = new Map<number, Limb[]>();
/** A winter tree as a list of branches: each forks into two or three, thinner and shorter. */
export function treeLimbs(kind: number) {
  let out = limbs.get(kind);
  if (out) return out;
  limbs.set(kind, (out = []));
  const r = rng(kind * 31 + 5), depth = FINE ? 5 : 4;
  const go = (a: THREE.Vector3, d: THREE.Vector3, len: number, rad: number, n: number) => {
    const b = a.clone().addScaledVector(d, len);
    out!.push({ a, b, r: rad, end: n >= depth - 2 });
    if (n >= depth) return;
    const k = n === 0 ? 4 : r() < 0.4 ? 3 : 2, off = r() * 6.28;
    for (let i = 0; i < k; i++) {
      const s = 0.42 + r() * 0.4, t = off + (i / k) * 6.28 + r() * 0.5;
      const side = new THREE.Vector3(Math.cos(t), 0, Math.sin(t));
      const nd = d.clone().multiplyScalar(Math.cos(s)).addScaledVector(side, Math.sin(s)).add(new THREE.Vector3(0, 0.12, 0)).normalize();
      go(b, nd, len * (0.66 + r() * 0.16), rad * 0.62, n + 1);
    }
  };
  go(new THREE.Vector3(), new THREE.Vector3((r() - 0.5) * 0.1, 1, (r() - 0.5) * 0.1).normalize(), 2.3 + r() * 0.7, 0.24, 0);
  return out;
}

/** One of five bare trees, 7 m or so high, standing on the origin. */
export function winterTreeModel(kind: number) {
  return model(`bare|${kind}`, () => {
    const p = new Parts(), bark = color(0x3a2d26, 0.95);
    for (const l of treeLimbs(kind)) p.add(pipe([l.a, l.b], [l.r, l.r * 0.64], { seg: l.r > 0.1 ? 6 : 3 }), bark);
    return p.build();
  });
}

/** Where the lights go: up the trunk and along the outer branches. */
export function winterTreeTips(kind: number) {
  const out: THREE.Vector3[] = [], gap = FINE ? 0.42 : 0.9;
  for (const l of treeLimbs(kind)) {
    const len = l.a.distanceTo(l.b), n = Math.max(1, Math.round(len / gap));
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3().lerpVectors(l.a, l.b, (i + 0.5) / n), t = out.length * 1.9;
      out.push(v.add(new THREE.Vector3(Math.cos(t), 0.2, Math.sin(t)).multiplyScalar(l.r + 0.03)));
    }
  }
  return out;
}
