import * as THREE from 'three';
import { dry } from '../season/Winter';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { M, color, mapMat } from './Materials';
import { tintFor } from './Surfaces';
import { rng, signTex } from './Textures';
import { FINE, OCTA, UNIT, band, planar, sbox } from './Architecture';
import { aim, ball, crease, cyl, extrude, lathe, loft, matrix, model, Parts, pipe, Place, q, rbox, torus, V3 } from './Model';

/**
 * The bits and pieces the set pieces are made of: gantries and banners, ramps, the Fringe stage,
 * plinths, signs, stalls' neighbours. Each fits the collision box its set piece gives it, so a model
 * here can change without changing how anything falls over.
 *
 * As everywhere on the street: local -Z faces the traffic coming down the hill, +X is to its left.
 */
const HALF = Math.PI / 2, TAU = Math.PI * 2;

// ------------------------------------------------------------------ helpers
/** A block with its edges eased, or on a phone, where there are hundreds of them, just a block. */
export const block = (w: number, h: number, d: number, r: number): THREE.BufferGeometry => (FINE ? rbox(w, h, d, r) : new THREE.BoxGeometry(w, h, d));

/** One board of `w` x `h`, `l` long (along Z), with the grain of board `k` running its length. */
function plank(w: number, h: number, l: number, k: number) {
  const g = new THREE.BoxGeometry(w, h, l);
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), uv = g.getAttribute('uv') as THREE.BufferAttribute;
  const row = ((k * 5) % 6 + 6) % 6;
  for (let i = 0; i < p.count; i++) {
    const across = Math.abs(n.getX(i)) > 0.5 ? p.getY(i) / h : p.getX(i) / w;
    const along = Math.abs(n.getZ(i)) > 0.5 ? p.getY(i) : p.getZ(i);
    uv.setXY(i, along / 1.8 + k * 0.37, (row + 0.015 + 0.97 * (across + 0.5)) / 6);
  }
  return g;
}

/** Stretch a shape's texture: `u` repeats across, `v` up. */
function repeatUV(g: THREE.BufferGeometry, u: number, v: number) {
  const a = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * u, a.getY(i) * v);
  return g;
}

/** A square lattice mast, `len` tall from y = 0 and `w` across: four chords, zigzag bracing. */
export function truss(p: Parts, len: number, w: number, mat: THREE.Material, at: Place = null, rot: V3 | null = null, r = 0.022) {
  const s = new Parts(), h = w / 2;
  for (const x of [-h, h]) for (const z of [-h, h]) s.add(cyl(r, r, len, q(6, 4)), mat, [x, len / 2, z]);
  const n = Math.max(2, Math.round(len / (w * (FINE ? 1.7 : 3)))), b = len / n;
  const rod = cyl(r * 0.5, r * 0.5, Math.hypot(w, b), 4, true);
  for (let i = 0; i < n; i++) {
    const sg = i % 2 ? 1 : -1, y = (i + 0.5) * b;
    for (const k of [-h, h]) {
      s.add(rod, mat, aim([0, y, k], [sg * w, b, 0]));
      s.add(rod, mat, aim([k, y, 0], [0, b, sg * w]));
    }
  }
  p.sub(s, at, rot);
}

// ------------------------------------------------------------------ banners and flags
/**
 * A banner of printed cloth facing the traffic, slack in the middle and creased by the wind. It has
 * two printed sides, so it reads the right way round from behind as well.
 */
export function cloth(face: THREE.Texture, w: number, h: number, o: { sag?: number; billow?: number } = {}) {
  const sag = o.sag ?? w * 0.01, billow = o.billow ?? 0.09, p = new Parts();
  const mat = mapMat(face, { roughness: 0.9 });
  for (const back of [false, true]) {
    const g = new THREE.PlaneGeometry(w, h, q(Math.max(8, Math.round(w * 2.2)), 6), 3);
    if (!back) g.rotateY(Math.PI);
    const a = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < a.count; i++) {
      const x = a.getX(i), y = a.getY(i), f = x / w + 0.5, v = 0.5 - y / h, arch = 4 * f * (1 - f);
      const z = billow * (0.35 * Math.sin((f * TAU * w) / 2.6) * (0.3 + 0.7 * v) + arch * (0.3 + 0.7 * v));
      a.setXYZ(i, x, y - sag * arch, z + (back ? 0.007 : -0.007));
    }
    g.computeVertexNormals();
    p.add(g, mat);
  }
  return p.build();
}

/** A flag flying along +X from its hoist at the origin, reading the right way round from both sides. `wave(t)` moves it. */
export function flag(map: THREE.Texture, w: number, h: number) {
  const one = new THREE.PlaneGeometry(w, h, 14, 5);
  one.translate(w / 2, 0, 0);
  // the back is the same sheet again, wound the other way and printed the other way
  const n = one.getAttribute('position').count, ix = Array.from(one.index!.array), uv = Array.from(one.getAttribute('uv').array);
  const g = new THREE.BufferGeometry(), pos = Array.from(one.getAttribute('position').array);
  g.setAttribute('position', new THREE.Float32BufferAttribute([...pos, ...pos], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([...uv, ...uv.map((v, i) => (i % 2 ? v : 1 - v))], 2));
  const back: number[] = [];
  for (let i = 0; i < ix.length; i += 3) back.push(ix[i] + n, ix[i + 2] + n, ix[i + 1] + n);
  g.setIndex([...ix, ...back]);
  const rest = (g.getAttribute('position').array as Float32Array).slice();
  const a = g.getAttribute('position') as THREE.BufferAttribute;
  const mesh = new THREE.Mesh(g, mapMat(map, { roughness: 0.9 }));
  mesh.castShadow = true;
  const wave = (t: number) => {
    for (let i = 0; i < a.count; i++) {
      const x = rest[i * 3], y = rest[i * 3 + 1], k = x / w;
      const ph = x * 2.6 - t * 5.5 + y * 0.7;
      a.setXYZ(i, x * (1 - 0.05 * k), y - 0.12 * w * k * k * 0.5 + Math.sin(ph * 0.8 + 1) * 0.03 * k, Math.sin(ph) * 0.13 * w * k * (0.6 + 0.4 * k));
    }
    a.needsUpdate = true;
    g.computeVertexNormals();
  };
  wave(0);
  return { mesh, wave };
}

/**
 * A gantry over the street: two lattice masts on concrete blocks, a lattice beam, and either a
 * banner slung under it (centred at `by`) or, with `board`, a rigid sign on top.
 */
export function gantryModel(xa: number, xb: number, H: number, face: THREE.Texture, o: { by: number; bw: number; bh: number; board?: boolean }) {
  const p = new Parts(), steel = M.steel(), w = 0.28, block = color(0xa8a49a, 0.9), mid = (xa + xb) / 2;
  for (const x of [xa, xb]) {
    truss(p, H + w / 2, w, steel, [x, 0, 0]);
    p.add(rbox(0.46, 0.03, 0.46, 0.008), steel, [x, 0.02, 0]);
    // kentledge, front and back, chained to the foot
    for (const z of [-0.46, 0.46]) {
      p.add(rbox(0.62, 0.34, 0.42, 0.03), block, [x, 0.17, z]);
      p.add(torus(0.05, 0.012, q(10, 6), 4, Math.PI), steel, [x, 0.34, z]);
    }
  }
  truss(p, xb - xa - w, w, steel, [xa + w / 2, H, 0], [0, 0, -HALF]);
  const g = new THREE.Group();
  if (o.board) {
    // a rigid sign in a frame, on two struts
    p.add(rbox(o.bw + 0.12, o.bh + 0.12, 0.08, 0.02), color(0x23262b, 0.5, 0.6), [mid, o.by, 0.02]);
    for (const x of [-0.36, 0, 0.36]) {
      p.add(cyl(0.025, 0.025, o.by + o.bh / 2 - H, 6), steel, [mid + x * o.bw, (o.by + o.bh / 2 + H) / 2, 0.08]);
      p.add(cyl(0.018, 0.018, 0.9, 5), steel, aim([mid + x * o.bw, H + 0.42, 0.3], [0, 0.8, -0.45]));
    }
    const f = new THREE.Mesh(new THREE.PlaneGeometry(o.bw, o.bh), mapMat(face, { roughness: 0.55 }));
    f.position.set(mid, o.by, -0.026);
    f.rotation.y = Math.PI;
    g.add(f);
  } else {
    const c = cloth(face, o.bw, o.bh);
    c.position.set(mid, o.by, 0);
    g.add(c);
    // lashed to the beam above and the masts either side
    const rope = color(0xe6dfcc, 0.9), n = 7, sag = o.bw * 0.01;
    for (let i = 0; i < n; i++) {
      const f = 0.01 + (0.98 * i) / (n - 1), y = o.by + o.bh / 2 - sag * 4 * f * (1 - f) - 0.03;
      p.add(cyl(0.009, 0.009, H - w / 2 - y, 4, true), rope, [mid + (f - 0.5) * o.bw, (H - w / 2 + y) / 2, 0]);
    }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const from: V3 = [mid + (sx * o.bw) / 2, o.by + (sy * o.bh * 0.96) / 2, 0], to: V3 = [sx < 0 ? xa + w / 2 : xb - w / 2, from[1] + sy * 0.12, 0];
      p.add(pipe([from, to], 0.009, { seg: 4 }), rope);
    }
  }
  p.build(g);
  return g;
}

/** A banner strung between two posts at `xa` and `xb` on a rope at height `H`, centred at `by`. `ropes` is the posts' radius. */
export function bannerModel(xa: number, xb: number, H: number, face: THREE.Texture, o: { by: number; bw: number; bh: number; ropes: number }) {
  const p = new Parts(), rope = color(0xe6dfcc, 0.9), mid = (xa + xb) / 2, sag = o.bw * 0.01, n = 12;
  // the rope hangs in the same curve as the cloth, so the lashings are all one length
  const line = (f: number) => -sag * 4 * f * (1 - f);
  p.add(pipe(Array.from({ length: 9 }, (_, i) => [xa + ((xb - xa) * i) / 8, H + line(i / 8), 0] as V3), 0.014, { seg: 5 }), rope);
  for (let i = 0; i <= n; i++) {
    const f = 0.01 + (0.98 * i) / n, x = mid + (f - 0.5) * o.bw, y0 = o.by + o.bh / 2 + line(f) - 0.04, y1 = H + line((x - xa) / (xb - xa));
    if (y1 - y0 > 0.02) p.add(cyl(0.008, 0.008, y1 - y0, 4, true), rope, [x, (y0 + y1) / 2, 0]);
  }
  for (const sx of [-1, 1]) p.add(pipe([[mid + (sx * o.bw) / 2, o.by - o.bh * 0.47, 0], [sx < 0 ? xa + o.ropes : xb - o.ropes, o.by - o.bh * 0.47 - 0.1, 0]], 0.01, { seg: 4 }), rope);
  const g = p.build(), c = cloth(face, o.bw, o.bh);
  c.position.set(mid, o.by, 0);
  g.add(c);
  return g;
}

// ------------------------------------------------------------------ signs
/** A framed board lettered on the front (+Z), `w` x `h`, centred. */
export function shopBoard(w: number, h: number, face: THREE.Material) {
  const p = new Parts(), wood = M.wood(28, 30, 2);
  p.add(UNIT, wood, [0, 0, -0.012], null, [w, h, 0.02]);
  for (const s of [-1, 1]) {
    p.add(rbox(w + 0.05, 0.035, 0.045, 0.008), wood, [0, (s * h) / 2, 0]);
    p.add(rbox(0.035, h + 0.05, 0.045, 0.008), wood, [(s * w) / 2, 0, 0]);
  }
  const g = p.build(), f = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.02, h - 0.02), face);
  g.add(f);
  return g;
}

/** A painted board nailed to a sharpened stake, facing the traffic. Stands on y = 0. */
export function stakeSign(face: THREE.Texture, w = 0.9, h = 0.55, at = 1.65) {
  const p = new Parts(), wood = M.wood(28, 30, 2);
  p.add(rbox(0.075, at + 0.32, 0.06, 0.01), wood, [0, (at + 0.32) / 2, 0.035]);
  p.add(rbox(w, h, 0.03, 0.008), M.wood(30, 40, 3), [0, at, -0.012]);
  for (const x of [-0.36, 0.36]) p.add(rbox(0.06, h * 0.86, 0.025, 0.006), wood, [x * w, at, 0.014]);
  const g = p.build();
  const f = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.03, h - 0.03), mapMat(face, { roughness: 0.75 }));
  f.position.set(0, at, -0.029);
  f.rotation.y = Math.PI;
  g.add(f);
  return g;
}

/** A road-works sign on folding legs, feet weighed down with sandbags. Origin `at` above the ground, its face at `y`. */
export function siteSign(face: THREE.Texture, w: number, h: number, at: number, y: number, bags = true) {
  const p = new Parts(), steel = M.steel(), sack = color(0xb79a66, 0.95), top = y + h / 2 - 0.05;
  p.add(rbox(w, h, 0.025, 0.01), color(0x2a2c30, 0.6, 0.3), [0, y, 0]);
  for (const x of [-w * 0.36, w * 0.36]) {
    p.add(pipe([[x, top, 0.03], [x, -at + 0.03, 0.1], [x, -at + 0.02, 0.3]], 0.016, { seg: q(6, 4), bend: 0.05 }), steel);
    p.add(pipe([[x, y - h * 0.3, 0.03], [x, -at + 0.03, -0.12], [x, -at + 0.02, -0.28]], 0.016, { seg: q(6, 4), bend: 0.05 }), steel);
  }
  p.add(cyl(0.012, 0.012, w * 0.72, 5), steel, [0, -at + 0.35, 0.07], [0, 0, HALF]);
  if (bags) for (const sx of [-1, 1]) {
    p.add(loft([{ t: -0.2, w: 0.05, d: 0.03 }, { t: -0.15, w: 0.1, d: 0.055 }, { t: 0.12, w: 0.11, d: 0.06 }, { t: 0.18, w: 0.04, d: 0.03 }, { t: 0.23, w: 0.06, d: 0.02 }], { seg: q(10, 6), sub: 1, cap: 'round' }), sack, [sx * w * 0.36, -at + 0.08, 0.2], [0, sx * 0.3, HALF]);
  }
  const g = p.build();
  const f = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.02, h - 0.02), mapMat(face, { roughness: 0.6 }));
  f.position.set(0, y, -0.0135);
  f.rotation.y = Math.PI;
  g.add(f);
  return g;
}

/** A painted pub sign swinging from a wrought-iron bracket. The wall is at x = 0, on +X; it hangs out over -X. */
export function hangingSign(face: THREE.Texture, w = 0.95, h = 1.2) {
  const p = new Parts(), iron = M.black(), gold = M.gold(), out = w + 0.35, y = h / 2 + 0.22;
  p.add(pipe([[0.05, y, 0], [-out, y, 0]], 0.028, { seg: q(8, 5) }), iron);
  p.add(ball(0.05, 8), gold, [-out - 0.03, y, 0]);
  p.add(rbox(0.05, 0.7, 0.14, 0.015), iron, [0, y + 0.12, 0]);
  p.add(pipe([[0, y + 0.42, 0], [-out * 0.45, y + 0.34, 0], [-out * 0.92, y + 0.02, 0]], 0.018, { curve: true, seg: 5 }), iron);
  for (const [x, r] of [[-0.26, 0.13], [-0.58, 0.08]]) p.add(torus(r, 0.013, q(14, 8), 4, TAU * 0.86), iron, [x, y + 0.02 + r, 0], [0, 0, 0.6]);
  const cx = -0.22 - w / 2;
  for (const x of [cx - w * 0.36, cx + w * 0.36]) for (const k of [0, 1]) p.add(torus(0.032, 0.008, 8, 4), iron, [x, y - 0.05 - k * 0.055, 0], [0, k * HALF, 0]);
  p.add(rbox(w, h, 0.07, 0.02), iron, [cx, 0, 0]);
  for (const sy of [-1, 1]) p.add(rbox(w + 0.06, 0.05, 0.1, 0.015), gold, [cx, sy * (h / 2), 0]);
  const g = p.build();
  for (const s of [-1, 1]) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.08, h - 0.08), mapMat(face, { roughness: 0.6 }));
    f.position.set(cx, 0, s * 0.037);
    if (s < 0) f.rotation.y = Math.PI;
    g.add(f);
  }
  return g;
}

// ------------------------------------------------------------------ ramps
/**
 * A ramp's deck: scaffold boards on stringers, arrows painted up it, a steel lip. Centred, `len` up
 * its slope (+Z) and 0.25 thick, the same as the slab it rolls like. Swept clear of snow.
 */
export function rampDeck(hw: number, len: number, arrows = true) {
  return dry(() => {
    const p = new Parts(), planks = M.planks(), n = Math.max(4, Math.round((hw * 2) / 0.235)), w = (hw * 2) / n;
    const r = rng(Math.round(len * 100 + hw * 10));
    for (let i = 0; i < n; i++) p.add(plank(w - 0.014, 0.05, len - 0.02 - r() * 0.05, i + 3), planks, [-hw + (i + 0.5) * w, 0.1, (r() - 0.5) * 0.03], null, null, 1);
    const joist = M.wood(28, 30, 2);
    for (const x of hw > 1.5 ? [-hw + 0.06, 0, hw - 0.06] : [-hw + 0.06, hw - 0.06]) p.add(plank(0.09, 0.19, len - 0.12, 1), joist, [x, -0.02, 0]);
    for (let z = -len / 2 + 0.35; z < len / 2 - 0.2; z += 1.1) p.add(UNIT, joist, [0, 0.045, z], null, [hw * 2 - 0.1, 0.06, 0.12]);
    const steel = M.steel();
    p.add(UNIT, steel, [0, 0.122, len / 2 - 0.09], null, [hw * 2, 0.012, 0.2]);
    p.add(UNIT, steel, [0, 0.122, -len / 2 + 0.12], null, [hw * 2, 0.012, 0.26]);
    if (arrows) {
      const paint = color(0xf2c14e, 0.7), a = hw * 0.62, k = Math.max(2, Math.round(len / 1.5));
      const chev = extrude([[-a, 0], [0, a * 0.62], [a, 0], [a, 0.2], [0, a * 0.62 + 0.2], [-a, 0.2]], 0.008);
      for (let i = 0; i < k; i++) p.add(chev, paint, [0, 0.126, -len / 2 + ((i + 0.42) * len) / k - a * 0.3], [HALF, 0, 0]);
    }
    return p.build();
  });
}

/** A beer crate: slatted sides, hand holes. 0.5 x 0.28 x 0.4 m, centred. */
function crate(p: Parts, col: THREE.Material, at: V3) {
  const [x, y, z] = at, dark = color(0x120c08, 0.9);
  p.add(UNIT, col, [x, y - 0.01, z], null, [0.46, 0.24, 0.36], 0.72);
  for (const sy of [-0.115, 0.115]) p.add(UNIT, col, [x, y + sy, z], null, [0.5, 0.045, 0.4]);
  for (const sx of [-0.225, 0, 0.225]) p.add(UNIT, col, [x + sx, y, z], null, [0.045, 0.2, 0.392]);
  for (const sx of [-1, 1]) p.add(UNIT, dark, [x + sx * 0.235, y + 0.05, z], null, [0.008, 0.05, 0.14]);
}

/** Beer crates stacked `height` high under a ramp's lip, `hw` either side. Stands on y = 0. */
export function crateStack(hw: number, height: number) {
  return dry(() => {
    const p = new Parts(), n = Math.max(1, Math.floor((height - 0.02) / 0.29)), r = rng(Math.round(height * 100));
    const cols = [0xb22222, 0x2b6a3a, 0x1f4f8a, 0xd08a1c].map((c) => color(c, 0.6));
    for (let x = -hw + 0.3; x <= hw - 0.27; x += 0.54) {
      for (let k = 0; k < n; k++) crate(p, cols[Math.floor(r() * 4)], [x + (r() - 0.5) * 0.03, 0.14 + k * 0.285, (r() - 0.5) * 0.04]);
      // whatever's left, packed out with offcuts
      const gap = height - n * 0.285;
      if (gap > 0.04) p.add(UNIT, M.wood(28, 30, 2), [x, n * 0.285 + gap / 2, 0], null, [0.42, gap, 0.3]);
    }
    return p.build();
  });
}

// ------------------------------------------------------------------ the Fringe stage
/** Cloth hanging in pleats, `len` along X, from y = 0 down to -h, facing +Z. */
function pleats(len: number, h: number, depth: number, every = 0.24) {
  const n = Math.max(3, Math.round(len / every)) * (FINE ? 4 : 2), pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const x = -len / 2 + (len * i) / n, s = FINE ? Math.sin((i / 4) * TAU) : i % 2 ? 1 : -1;
    pos.push(x, 0, s * depth * 0.45, x, -h, s * depth);
    if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * The platform: `w` across, `len` along, `h` tall from y = 0. The audience is on -X, where the skirt
 * has a swagged valance, footlights along the top and bills pasted on it; a curtain hangs on +X.
 */
export function stageModel(w: number, len: number, h: number) {
  const p = new Parts();
  const velvet = color(0x4a2568, 0.9), black = color(0x17151c, 0.8), gold = color(0xd9a92f, 0.5), wine = color(0x7d1a2c, 0.92);
  // boards across the stage, on a steel deck
  dry(() => {
    const n = Math.round(len / 0.25), planks = M.planks();
    for (let i = 0; i < n; i++) p.add(plank(len / n - 0.012, 0.05, w, i), planks, [0, h - 0.025, -len / 2 + ((i + 0.5) * len) / n], [0, HALF, 0]);
  });
  p.add(UNIT, black, [0, h - 0.1, 0], null, [w - 0.02, 0.1, len - 0.02]);
  p.add(UNIT, black, [0, (h - 0.1) / 2, 0], null, [w - 0.3, h - 0.1, len - 0.3]);
  // the skirt, all round
  p.add(pleats(len, h - 0.1, 0.04), velvet, [-w / 2 + 0.03, h - 0.1, 0], [0, -HALF, 0]);
  p.add(pleats(len, h - 0.1, 0.04), velvet, [w / 2 - 0.03, h - 0.1, 0], [0, HALF, 0]);
  p.add(pleats(w, h - 0.1, 0.04), velvet, [0, h - 0.1, len / 2 - 0.03]);
  p.add(pleats(w, h - 0.1, 0.04), velvet, [0, h - 0.1, -len / 2 + 0.03], [0, Math.PI, 0]);
  // a scalloped valance in gold along the front and the far end
  const swag = (l: number) => {
    const s = new Parts(), k = Math.round(l / 0.62), sw = l / k, pts: [number, number][] = [[-sw / 2, 0]];
    for (let i = 0; i <= 8; i++) pts.push([-sw / 2 + (sw * i) / 8, -0.1 - 0.13 * Math.sin((i / 8) * Math.PI)]);
    pts.push([sw / 2, 0]);
    const one = extrude(pts, 0.02);
    for (let i = 0; i < k; i++) {
      s.add(one, i % 2 ? gold : wine, [-l / 2 + (i + 0.5) * sw, 0, 0]);
      s.add(cyl(0.012, 0.03, 0.09, 5), gold, [-l / 2 + i * sw, -0.15, 0.015]);
    }
    s.add(UNIT, gold, [0, -0.02, 0.012], null, [l, 0.04, 0.02]);
    return s;
  };
  p.sub(swag(len), [-w / 2 - 0.025, h - 0.045, 0], [0, -HALF, 0]);
  p.sub(swag(w), [0, h - 0.045, len / 2 + 0.025]);
  // footlights in their scallop shells
  const lens = M.emissive(0xffd58a, 1.7);
  for (let i = 0; i < 9; i++) {
    const z = -len / 2 + 1.1 + (i * (len - 2.2)) / 8;
    p.add(ball(0.085, q(8, 6), 1, 0.55, 1), gold, [-w / 2 + 0.07, h + 0.03, z]);
    p.add(ball(0.05, 6), lens, [-w / 2 + 0.115, h + 0.055, z]);
  }
  // the curtain behind, on its rail
  const ch = 2.7, rail = h + ch + 0.05;
  for (const z of [-len / 2 + 0.25, len / 2 - 0.25]) p.add(cyl(0.03, 0.03, ch + 0.1, 6), M.steel(), [w / 2 - 0.12, h + ch / 2 + 0.05, z]);
  p.add(cyl(0.025, 0.025, len - 0.4, 6), M.steel(), [w / 2 - 0.12, rail, 0], [HALF, 0, 0]);
  p.add(pleats(len - 0.6, ch - 0.05, 0.075, 0.34), wine, [w / 2 - 0.16, rail - 0.02, 0], [0, -HALF, 0]);
  p.add(pleats(len - 0.6, ch - 0.05, 0.075, 0.34), black, [w / 2 - 0.09, rail - 0.02, 0], [0, HALF, 0]);
  p.add(pleats(len - 0.6, 0.42, 0.05, 0.3), gold, [w / 2 - 0.25, rail, 0], [0, -HALF, 0]);
  const g = p.build();
  // bills pasted along the skirt
  const bills: [string[], string, string][] = [
    [['FRINGE 2026', '3,412 SHOWS', 'AUDIENCE: 4'], '#e63946', '#fff'],
    [['ONE-MIME SHOW', '★☆☆☆☆', '"LOUD"'], '#f2c14e', '#1b1b1b'],
    [['HAMLET', 'BUT IT\'S', 'ALL GULLS'], '#1f6f8b', '#fff'],
    [['FREE*', 'COMEDY', '*£14'], '#2b8a3e', '#fff'],
  ];
  bills.forEach(([t, bg, fg], i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.78), mapMat(signTex(t, bg, fg, 192, 240)));
    m.position.set(-w / 2 - 0.055, h - 0.74, -len / 2 + 1.5 + i * ((len - 3) / 3));
    m.rotation.set(0, -HALF, 0);
    m.rotateZ([0.05, -0.04, 0.02, -0.06][i]);
    g.add(m);
  });
  return g;
}

/** A speaker cabinet, 0.7 x 1 x 0.6 m, its grille on +Z. */
export function speakerModel() {
  return model('speaker', () => {
    const p = new Parts(), box = color(0x1c1c1f, 0.75), grille = color(0x34363b, 0.5, 0.5), cone = color(0x0d0d0f, 0.6), metal = M.steel();
    p.add(rbox(0.7, 1.0, 0.56, 0.02), box, [0, 0, -0.02]);
    p.add(rbox(0.64, 0.94, 0.02, 0.006), color(0x111113, 0.9), [0, 0, 0.262]);
    // the woofer in its rubber surround
    p.add(torus(0.225, 0.022, q(24, 12), 6), grille, [0, -0.17, 0.278]);
    p.add(lathe([[0.05, 0], [0.12, 0.03], [0.205, 0.075]], q(22, 12), { cap: 'none' }), M.both(0x1b1c20, 0.6), [0, -0.17, 0.205], [HALF, 0, 0]);
    p.add(ball(0.065, q(12, 8), 1, 1, 0.5), grille, [0, -0.17, 0.225]);
    // a horn above it, flared
    p.add(loft([{ t: 0, w: 0.05, d: 0.035 }, { t: 0.03, w: 0.11, d: 0.055 }, { t: 0.055, w: 0.24, d: 0.1 }], { seg: q(16, 8), n: 5, cap: 'none' }), M.both(0x1b1c20, 0.6), [0, 0.27, 0.225], [HALF, 0, 0]);
    p.add(rbox(0.52, 0.25, 0.012, 0.004), grille, [0, 0.27, 0.268], null, null, 0.7);
    for (const sx of [-1, 1]) {
      p.add(rbox(0.012, 0.11, 0.2, 0.004), cone, [sx * 0.349, 0.1, -0.02]);
      p.add(cyl(0.011, 0.011, 0.17, 5), metal, [sx * 0.362, 0.1, -0.02], [HALF, 0, 0]);
      for (const sy of [-1, 1]) for (const z of [-0.28, 0.24]) p.add(rbox(0.07, 0.07, 0.05, 0.012), metal, [sx * 0.325, sy * 0.475, z]);
    }
    return p.build();
  });
}

/** One of the lattice posts holding up the lights: 4 m, centred. */
export const stagePostModel = () => model('stagepost', () => {
  const p = new Parts();
  truss(p, 4, 0.19, M.steel(), [0, -2, 0], null, 0.017);
  return p.build();
});

/** The lighting bar over the stage, `len` along Z, with a row of coloured cans aimed at the boards (+X). */
export function lightBarModel(len: number) {
  return dry(() => {
    const p = new Parts(), can = color(0x141416, 0.5, 0.5);
    truss(p, len, 0.2, M.steel(), [0, 0, -len / 2], [HALF, 0, 0], 0.017);
    [0xff5b6e, 0xffd27a, 0x6fb6ff, 0xffd27a, 0xb87aff, 0xff5b6e].forEach((c, i) => {
      const z = -len / 2 + 0.8 + (i * (len - 1.6)) / 5, tilt = 0.75;
      p.add(pipe([[0.1, -0.1, z - 0.11], [0.1, -0.3, z - 0.11], [0.1, -0.3, z + 0.11], [0.1, -0.1, z + 0.11]], 0.01, { seg: 4 }), can);
      p.add(cyl(0.1, 0.085, 0.3, q(12, 7)), can, [0.14, -0.3, z], [0, 0, Math.PI - tilt]);
      p.add(cyl(0.085, 0.085, 0.02, q(12, 7)), M.emissive(c, 2.2), aim([0.14 + Math.sin(tilt) * 0.155, -0.3 - Math.cos(tilt) * 0.155, z], [Math.sin(tilt), -Math.cos(tilt), 0]));
    });
    return p.build();
  });
}

/** A moulded plastic garden chair, 0.46 square and 0.94 tall, centred. The sitter faces +Z. */
export function plasticChairModel(hex: number) {
  return model(`plasticchair|${hex}`, () => {
    const p = new Parts(), c = color(hex, 0.45);
    p.add(rbox(0.43, 0.035, 0.42, 0.016), c, [0, -0.03, 0.01]);
    p.add(rbox(0.4, 0.05, 0.03, 0.012), c, [0, -0.055, 0.21]);
    // a back with slots in it, leaning
    const o = 0.205, slot = (x: number): [number, number][] => [[x - 0.022, 0.1], [x + 0.022, 0.1], [x + 0.026, 0.38], [x - 0.026, 0.38]];
    p.add(extrude([[-o, 0], [o, 0], [o + 0.012, 0.36], [o - 0.03, 0.46], [0, 0.49], [-o + 0.03, 0.46], [-o - 0.012, 0.36]], 0.024, 0.005, [slot(-0.12), slot(-0.04), slot(0.04), slot(0.12)]), c, [0, -0.04, -0.185], [-0.17, 0, 0]);
    for (const sx of [-1, 1]) {
      p.add(pipe([[sx * 0.21, 0.2, -0.22], [sx * 0.225, 0.19, 0.08], [sx * 0.215, 0.1, 0.2], [sx * 0.21, -0.03, 0.2]], 0.017, { bend: 0.07, seg: q(6, 4), flat: [1.5, 0.8] }), c);
      for (const sz of [-1, 1]) p.add(cyl(0.024, 0.017, 0.44, q(6, 4)), c, aim([sx * 0.198, -0.25, sz * 0.19], [-sx * 0.05, 1, -sz * 0.06]));
    }
    return p.build();
  });
}

// ------------------------------------------------------------------ outside the shops
/** The frame of a plate-glass display: a sill to stand it on and a head rail, `len` along Z. */
export function displayFrame(len: number, h: number, paint: number) {
  const p = new Parts(), wood = color(paint, 0.55), brass = color(0xc79a3c, 0.35, 0.8);
  p.add(rbox(0.16, 0.16, len, 0.02), wood, [0, h, 0]);
  p.add(UNIT, brass, [-0.085, h - 0.05, 0], null, [0.012, 0.03, len]);
  return p.build();
}

/** The step a shop window's goods stand on: `d` deep along X, `h` high, `len` along Z, panelled on its -X face. Centred. */
export function windowStepModel(d: number, h: number, len: number, paint: number) {
  // it's indoors, whatever the weather's doing
  return model(`windowstep|${d}|${h}|${len}|${paint}`, () => dry(() => {
    const p = new Parts(), wood = color(paint, 0.55), brass = color(0xc79a3c, 0.35, 0.8);
    p.add(UNIT, wood, [0.02, -0.02, 0], null, [d - 0.04, h - 0.04, len]);
    p.add(sbox(d, 0.04, len, 1), M.surface('timber', { tint: 0xb08d62 }), [0, h / 2 - 0.02, 0]);
    p.add(rbox(0.05, 0.05, len, 0.012), brass, [-d / 2, h / 2 - 0.015, 0]);
    // skirting, stiles and rail round two sunk panels
    p.add(UNIT, wood, [-d / 2 + 0.02, -h / 2 + 0.05, 0], null, [0.05, 0.12, len]);
    p.add(UNIT, wood, [-d / 2 + 0.025, h / 2 - 0.075, 0], null, [0.03, 0.06, len]);
    for (const z of [-len / 2 + 0.04, 0, len / 2 - 0.04]) p.add(UNIT, wood, [-d / 2 + 0.025, 0, z], null, [0.03, h - 0.08, 0.08]);
    return p.build();
  }));
}

/** A canvas awning `len` along Z sloping down to a scalloped valance `out` over -X. The wall edge is at the origin. */
export function awningModel(len: number, out: number, a: string, b: string, drop = out * 0.32) {
  const p = new Parts(), iron = M.black();
  const n = Math.round(len / 0.45), sw = len / n, slope = Math.hypot(out, drop), tilt = Math.atan2(drop, out);
  const pts: [number, number][] = [[-sw / 2, 0], [-sw / 2, -0.12]];
  for (let i = 1; i < 6; i++) pts.push([-sw / 2 + (sw * i) / 6, -0.12 - 0.07 * Math.sin((i / 6) * Math.PI)]);
  pts.push([sw / 2, -0.12], [sw / 2, 0]);
  const scallop = extrude(pts, 0.012), ca = color(a, 0.85), cb = color(b, 0.85);
  for (let i = 0; i < n; i++) {
    const z = -len / 2 + (i + 0.5) * sw, c = i % 2 ? ca : cb;
    p.add(UNIT, c, [-out / 2, -drop / 2, z], [0, 0, tilt], [slope, 0.02, sw]);
    p.add(scallop, c, [-out, -drop, z], [0, HALF, 0]);
  }
  p.add(cyl(0.018, 0.018, len, 6), iron, [-out + 0.01, -drop - 0.015, 0], [HALF, 0, 0]);
  for (let z = -len / 2 + 0.1; z <= len / 2; z += (len - 0.2) / Math.max(1, Math.round(len / 3.6))) {
    p.add(pipe([[0, -drop - 0.25, z], [-out, -drop - 0.02, z]], 0.012, { seg: 4 }), iron);
  }
  return p.build();
}

/** The tartan seller's handcart: a barrow with spoked wheels, a flat bed at y = 0.3. Fits 0.9 x 0.6 x 1.8 m, its wheels 0.45 below centre. */
export function handcartModel() {
  const g = model('handcart', () => {
    const p = new Parts(), green = color(0x1f4a35, 0.6), wood = M.wood(30, 35, 8), iron = M.metal(), gold = color(0xd9a92f, 0.5);
    for (let i = 0; i < 5; i++) p.add(plank(0.176, 0.035, 1.8, i), wood, [-0.36 + i * 0.18, 0.282, 0]);
    // painted sides, a gilt line, a lip to keep the rolls on
    for (const x of [-1, 1]) {
      p.add(rbox(0.035, 0.24, 1.76, 0.01), green, [x * 0.42, 0.145, 0]);
      p.add(UNIT, gold, [x * 0.439, 0.225, 0], null, [0.004, 0.015, 1.66]);
      p.add(UNIT, gold, [x * 0.439, 0.065, 0], null, [0.004, 0.015, 1.66]);
      // a wheel each side: felloe, iron tyre, spokes
      const wx = x * 0.4, wy = -0.15;
      p.add(torus(0.265, 0.026, q(24, 12), 6), green, [wx, wy, 0], [0, HALF, 0]);
      p.add(cyl(0.3, 0.3, 0.045, q(24, 12), true), iron, [wx, wy, 0], [0, 0, HALF]);
      p.add(cyl(0.05, 0.05, 0.11, q(10, 6)), green, [wx, wy, 0], [0, 0, HALF]);
      const ns = FINE ? 10 : 6;
      for (let k = 0; k < ns; k++) p.add(cyl(0.012, 0.016, 0.24, 5, true), green, aim([wx, wy + Math.cos((k / ns) * TAU) * 0.15, Math.sin((k / ns) * TAU) * 0.15], [0, Math.cos((k / ns) * TAU), Math.sin((k / ns) * TAU)]));
      p.add(rbox(0.04, 0.2, 0.06, 0.01), iron, [x * 0.33, -0.05, 0]);
      // shafts at one end, legs at the other
      p.add(pipe([[x * 0.36, 0.1, 0.6], [x * 0.34, 0.14, 1.0], [x * 0.32, 0.24, 1.3]], 0.022, { curve: true, seg: 6 }), wood);
      p.add(rbox(0.05, 0.52, 0.05, 0.01), green, [x * 0.38, -0.2, -0.74]);
    }
    for (const z of [-1, 1]) p.add(rbox(0.84, 0.24, 0.035, 0.01), green, [0, 0.145, z * 0.87]);
    p.add(cyl(0.02, 0.02, 0.8, 6), iron, [0, -0.15, 0], [0, 0, HALF]);
    p.add(cyl(0.02, 0.02, 0.64, 6), wood, [0, 0.24, 1.3], [0, 0, HALF]);
    return p.build();
  });
  const s = mapMat(signTex(['TARTAN · £5 A YARD'], '#1f4a35', '#e8c45a', 320, 48, 'Georgia'));
  const f = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.115), s);
  f.position.set(-0.4395, 0.145, 0);
  f.rotation.y = -HALF;
  g.add(f);
  return g;
}

/** A roll of tartan on a cardboard tube, 0.14 in radius and 0.84 long, axis up. */
export function tartanBoltModel(name: 'red' | 'green' | 'blue' | 'dress') {
  return model(`tartanbolt|${name}`, () => {
    const p = new Parts(), t = M.tartan(name), edge = color(new THREE.Color(t.userData.tint as number).lerp(new THREE.Color(0xe8e0d0), 0.35).getHex(), 0.95);
    p.add(repeatUV(cyl(0.136, 0.136, 0.84, q(18, 10), true), 3, 3), t);
    // the loose end of the cloth, folded over
    p.add(repeatUV(new THREE.CylinderGeometry(0.142, 0.142, 0.84, q(6, 3), 1, true, 0, 1.0), 0.5, 3), t);
    for (const s of [-1, 1]) {
      // you can see the turns of the cloth in the end, round the tube
      for (let k = 0; k < 4; k++) p.add(lathe([[0.034 + (k + 1) * 0.026, 0], [0.034 + k * 0.026, 0.003]], q(16, 9), { cap: 'none' }), edge, [0, s * 0.418, 0], s < 0 ? [Math.PI, 0, 0] : null, null, k % 2 ? 0.75 : 1);
      p.add(lathe([[0.037, 0], [0.034, 0.008], [0.022, 0.009]], q(10, 6), { cap: 'none' }), color(0xa9825a, 0.9), [0, s * 0.42, 0], s < 0 ? [Math.PI, 0, 0] : null);
      p.add(cyl(0.024, 0.024, 0.01, q(10, 6)), color(0x1d140c, 0.9), [0, s * 0.413, 0]);
    }
    return p.build();
  });
}

/** A pleated curtain `len` along Z and `h` high, hung from a brass rail along the back of a window display. Its foot's at the origin. */
export function windowDrapeModel(len: number, h: number, name: 'red' | 'green' | 'blue' | 'dress') {
  return model(`drape|${len}|${h}|${name}`, () => dry(() => {
    const p = new Parts(), brass = color(0xc79a3c, 0.35, 0.8), folds = 13, n = folds * q(8, 4);
    const g = new THREE.PlaneGeometry(len, h, n, 3), at = g.getAttribute('position'), uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < at.count; i++) {
      // the folds are pinched at the rail, and open out and wander a little on the way down
      const z = at.getX(i), y = at.getY(i) + h / 2, down = 1 - y / h, a = (z / len + 0.5) * folds * TAU + Math.sin(z * 3.1) * down * 0.9;
      at.setXYZ(i, Math.sin(a) * (0.014 + 0.026 * down), y, z + Math.cos(a) * 0.012 * down);
      uv.setXY(i, uv.getX(i) * len * 1.5, uv.getY(i) * h * 1.15);
    }
    g.computeVertexNormals();
    p.add(g, M.tartan(name));
    p.add(cyl(0.016, 0.016, len, q(8, 5)), brass, [0, h + 0.012, 0], [HALF, 0, 0]);
    for (let i = 0; i < folds; i++) p.add(torus(0.024, 0.005, q(6, 4), q(12, 6)), brass, [0, h + 0.004, ((i + 0.5) / folds - 0.5) * len]);
    return p.build();
  }));
}

/** A stand draped in cloth, for the goods to sit on. Centred. */
export function clothStandModel(w: number, h: number, len: number, hex: number) {
  return model(`clothstand|${w}|${h}|${len}|${hex}`, () => dry(() => {
    const p = new Parts(), cloth = color(hex, 0.95), rad = 0.05, a = w / 2 - rad, b = len / 2 - rad, round = 4 * (a + b) + TAU * rad, n = q(150, 48);
    // the cloth hangs in folds all the way round, opening out towards the floor
    const g = new THREE.PlaneGeometry(1, h, n, 4), at = g.getAttribute('position');
    for (let i = 0; i < at.count; i++) {
      const down = 0.5 - at.getY(i) / h;
      let d = (at.getX(i) + 0.5) * round, x = 0, z = 0, nx = 0, nz = 0;
      // round the edge from the middle of one end: straight, corner, straight, corner...
      const legs: [number, number, number, number, number][] = [[2 * a, -a, b, 1, 0], [2 * b, a, b, 0, -1], [2 * a, a, -b, -1, 0], [2 * b, -a, -b, 0, 1]];
      for (const [l, x0, z0, dx, dz] of legs) {
        if (d <= l) { x = x0 + dx * d - dz * rad; z = z0 + dz * d + dx * rad; nx = -dz; nz = dx; break; }
        d -= l;
        const turn = (HALF * rad);
        if (d <= turn) { const t = d / rad, c = Math.cos(t), s_ = Math.sin(t); nx = -dz * c + dx * s_; nz = dx * c + dz * s_; x = x0 + dx * l + nx * rad; z = z0 + dz * l + nz * rad; break; }
        d -= turn;
        x = x0; z = z0 + rad;
      }
      const fold = down * down * (0.012 + 0.016 * Math.sin((at.getX(i) + 0.5) * TAU * 26 + Math.sin(at.getX(i) * 31) * 0.8));
      at.setXYZ(i, x + nx * fold, at.getY(i), z + nz * fold);
    }
    g.computeVertexNormals();
    p.add(g, cloth);
    p.add(rbox(w - 0.004, 0.03, len - 0.004, 0.012), cloth, [0, h / 2 - 0.013, 0]);
    return p.build();
  }));
}

/** A round tin of shortbread, 0.17 in radius and 0.2 high, tartan with a gilt lid. Centred. */
export function shortbreadTinModel(name: 'red' | 'green' | 'blue' | 'dress') {
  return model(`shortbread|${name}`, () => dry(() => {
    const p = new Parts(), gilt = color(0xd0a040, 0.3, 0.85), seg = q(28, 12);
    p.add(repeatUV(cyl(0.166, 0.166, 0.15, seg, true), 3, 0.45), M.tartan(name), [0, -0.022, 0]);
    p.add(lathe([[0.0001, 0.1], [0.12, 0.1], [0.128, 0.094], [0.158, 0.094], [0.17, 0.086], [0.17, 0.05], [0.166, 0.05]], seg, { cap: 'none', crease: 30 }), gilt);
    p.add(lathe([[0.166, -0.088], [0.17, -0.092], [0.166, -0.1], [0.0001, -0.1]], seg, { cap: 'none' }), gilt);
    // a thistle on the lid, as near as makes no odds
    p.add(cyl(0.085, 0.085, 0.004, seg), color(0x5a1620, 0.5), [0, 0.101, 0]);
    p.add(ball(0.03, q(10, 6), 0.35), color(0x3f6b3a, 0.7), [0, 0.104, 0.012]);
    p.add(ball(0.03, q(10, 6), 0.35), color(0x8a4fb0, 0.7), [0, 0.105, -0.022]);
    return p.build();
  }));
}

/** A wee fluffy coo, 0.4 high, sitting up and facing -X. Centred. */
export function fluffyCooModel(hex: number) {
  return model(`coo|${hex}`, () => dry(() => {
    const p = new Parts(), base = new THREE.Color(hex), fur = color(hex, 1), lit = color(base.clone().lerp(new THREE.Color(0xffe0a8), 0.28).getHex(), 1), r = rng(hex & 1023);
    const horn = color(0xe9dcc0, 0.55), nose = color(0xd9a48c, 0.8), dark = color(0x17120f, 0.35), hoof = color(0x3a2a20, 0.8), s = q(18, 9);
    p.add(ball(0.13, s, 1.02), fur, [0.03, -0.07, 0]);
    p.add(ball(0.1, s, 0.95), fur, [-0.05, 0.085, 0]);
    p.add(ball(0.058, s, 0.78), nose, [-0.135, 0.052, 0]);
    for (const k of [-1, 1]) {
      p.add(ball(0.009, q(8, 5)), dark, [-0.188, 0.06, k * 0.02]);
      p.add(ball(0.013, q(8, 5)), dark, [-0.136, 0.108, k * 0.042]);
      p.add(pipe([[-0.04, 0.15, k * 0.05], [-0.045, 0.165, k * 0.13], [-0.06, 0.2, k * 0.175], [-0.07, 0.25, k * 0.185]], 0.015, { curve: true, seg: q(8, 5) }), horn);
      p.add(ball(0.034, q(10, 6), 0.45), lit, [-0.03, 0.115, k * 0.105], [k * 0.5, 0, 0]);
      // feet stuck out in front
      p.add(ball(0.05, q(12, 7), 0.85), fur, [-0.09, -0.155, k * 0.085]);
      p.add(cyl(0.036, 0.04, 0.024, q(12, 7)), hoof, [-0.142, -0.158, k * 0.088], [0, 0, HALF]);
    }
    // shaggy: locks all over, longest over the eyes
    const lock = new THREE.ConeGeometry(0.0135, 0.075, q(6, 4));
    lock.translate(0, -0.0375, 0);
    for (let i = 0, n = q(22, 8); i < n; i++) {
      const z = ((i + 0.5) / n - 0.5) * 0.13;
      p.add(lock, i % 2 ? lit : fur, [-0.085 - 0.05 * (1 - (z / 0.075) ** 2) - r() * 0.008, 0.175 - Math.abs(z) * 0.25, z], [z * 2.2, 0, -0.32 - r() * 0.2], [1, 0.9 + r() * 0.35, 1]);
    }
    for (let i = 0, n = q(120, 20); i < n; i++) {
      const y = 0.95 - 1.6 * ((i + 0.5) / n), a = i * 2.39996, c = Math.sqrt(Math.max(0, 1 - y * y));
      p.add(lock, i % 3 ? fur : lit, [0.03 + Math.cos(a) * c * 0.128, -0.07 + y * 0.13 + 0.014, Math.sin(a) * c * 0.128], [Math.sin(a) * -0.42, 0, Math.cos(a) * 0.42], [0.95, 0.85 + r() * 0.3, 0.95]);
    }
    p.add(torus(0.088, 0.014, q(8, 5), q(20, 10)), M.tartan('red'), [-0.015, 0.012, 0], [HALF, 0.25, 0]);
    return p.build();
  }));
}

/** The big cask over the whisky shop's door, slung from an iron bracket. The wall is on -X at `wall`. */
export function caskSignModel(barrel: THREE.Object3D, wall: number, head: THREE.Texture) {
  const g = new THREE.Group(), p = new Parts(), iron = M.metal(), top = 1.62;
  // on its side, with the lettered head to the traffic
  barrel.scale.set(2.95, 2.2, 2.95);
  barrel.rotation.set(-HALF, 0, 0);
  g.add(barrel);
  const lid = new THREE.Mesh(new THREE.CircleGeometry(0.845, q(28, 14)), mapMat(head));
  lid.position.z = -0.927;
  lid.rotation.y = Math.PI;
  g.add(lid);
  for (const z of [-0.62, 0.62]) {
    p.add(rbox(1.0 - wall + 0.1, 0.12, 0.1, 0.02), iron, [(1.0 + wall) / 2, top, z]);
    p.add(rbox(0.08, 1.3, 0.16, 0.02), iron, [wall + 0.04, top - 0.45, z]);
    p.add(pipe([[wall + 0.05, top - 1.0, z], [wall * 0.62, top - 0.62, z], [wall * 0.3, top - 0.06, z]], 0.035, { curve: true, seg: 6 }), iron);
    for (const x of [-0.5, 0.5]) p.add(cyl(0.022, 0.022, top - 0.86, 5), iron, [x, (top + 0.86) / 2, z]);
  }
  p.add(rbox(0.1, 0.1, 1.5, 0.02), iron, [0.92, top, 0]);
  p.build(g);
  return g;
}

/** The piper's upturned Balmoral bonnet, with the day's takings in it. */
export function buskingHatModel() {
  return model('buskinghat', () => {
    const p = new Parts(), wool = color(0x1d2a4a, 0.95), band_ = color(0xb3182a, 0.9);
    p.add(lathe([[0.0001, 0.012], [0.12, 0.012], [0.19, 0.035], [0.21, 0.06], [0.175, 0.085], [0.155, 0.1], [0.155, 0.135]], q(22, 12), { cap: 'none' }), wool);
    p.add(cyl(0.153, 0.142, 0.088, q(22, 12), true), M.both(0x0e1526, 0.95), [0, 0.092, 0]);
    p.add(cyl(0.143, 0.143, 0.004, q(22, 12)), color(0x0e1526, 0.95), [0, 0.05, 0]);
    p.add(cyl(0.158, 0.158, 0.03, q(22, 12), true), band_, [0, 0.118, 0]);
    p.add(ball(0.035, 8), band_, [0.2, 0.03, 0.06]);
    const r = rng(5);
    for (let i = 0; i < 13; i++) {
      const a = r() * TAU, d = r() * 0.1;
      p.add(cyl(0.021, 0.021, 0.005, q(10, 6)), i % 3 ? M.gold() : M.steel(), [Math.cos(a) * d, 0.056 + r() * 0.02, Math.sin(a) * d], [r() * 0.7 - 0.35, 0, r() * 0.7 - 0.35]);
    }
    return p.build();
  });
}

/** A besom: an ash handle and a bundle of twigs bound twice. 2 m, centred, brush down. */
export function besomModel() {
  return model('besom', () => {
    const p = new Parts(), twig = color(0x8a6232, 0.95), pale = color(0xb48a4c, 0.95), cord = color(0x3a2a1c, 0.9);
    p.add(pipe([[0, 1.0, 0], [0.012, 0.45, 0.006], [0, -0.55, 0]], [0.016, 0.019, 0.021], { curve: true, seg: q(8, 5) }), M.wood(30, 40, 3));
    p.add(loft([{ t: -0.93, w: 0.115 }, { t: -0.82, w: 0.11 }, { t: -0.66, w: 0.065 }, { t: -0.5, w: 0.044 }, { t: -0.42, w: 0.03 }], { seg: q(14, 8), sub: 1, mod: (a, v) => 1 + 0.14 * Math.sin(a * 9 + v * 4) }), twig);
    const n = FINE ? 18 : 8;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, r = 0.05 + ((i * 7) % 5) * 0.02, l = 0.42 + ((i * 3) % 4) * 0.035;
      p.add(cyl(0.007, 0.003, l, 4, true), i % 3 ? pale : twig, aim([Math.cos(a) * (0.035 + r * 0.55), -0.57 - l / 2, Math.sin(a) * (0.035 + r * 0.55)], [-Math.cos(a) * r * 1.5, l, -Math.sin(a) * r * 1.5]));
    }
    for (const y of [-0.5, -0.6]) p.add(torus(y < -0.55 ? 0.056 : 0.046, 0.008, q(12, 7), 4), cord, [0, y, 0], [HALF, 0, 0]);
    return p.build();
  });
}

/** The rail the brooms lean against, `len` along Z. Stands on y = 0. */
export function broomRackModel(len: number) {
  const p = new Parts(), wood = M.wood(28, 30, 2);
  for (const z of [-len / 2, len / 2]) {
    p.add(rbox(0.07, 1.5, 0.07, 0.012), wood, [0, 0.75, z]);
    p.add(rbox(0.5, 0.06, 0.08, 0.012), wood, [0, 0.03, z]);
  }
  for (const y of [0.55, 1.42]) p.add(rbox(0.05, 0.08, len, 0.012), wood, [0, y, 0]);
  return p.build();
}

/** A pint of heavy: a nonic glass, 0.1 across and 0.2 tall, centred. */
export function pintModel(beer: THREE.Material, foam: THREE.Material) {
  return model('pint', () => {
    const p = new Parts();
    p.add(lathe([[0.0001, -0.098], [0.031, -0.098], [0.033, -0.08], [0.041, 0.03], [0.047, 0.045], [0.045, 0.06], [0.046, 0.072]], q(12, 8), { cap: 'none' }), beer);
    p.add(lathe([[0.046, 0.07], [0.048, 0.085], [0.04, 0.098], [0.0001, 0.102]], q(12, 8), { cap: 'none' }), foam);
    return p.build();
  });
}

// ------------------------------------------------------------------ plinths and memorials
/**
 * A statue's plinth, `w` square and `h` tall from y = 0: a step, a moulded base, a die with sunk
 * panels and a cornice. The step and mouldings stand a wee bit proud of `w`.
 */
export function plinthModel(w: number, h: number, hex: number, o: { step?: boolean; panels?: boolean } = {}) {
  const p = new Parts(), stone = M.granite(hex), T = 1.4, k = Math.min(1, h / 1.6);
  const step = o.step === false ? 0 : 0.16 * k;
  if (step) p.add(planar(rbox(w + 0.36, step, w + 0.36, 0.02), T), stone, [0, step / 2, 0]);
  const base = 0.26 * k, cap = 0.3 * k, dw = w * 0.9;
  p.add(planar(rbox(w + 0.08, base, w + 0.08, 0.02), T), stone, [0, step + base / 2, 0]);
  band(p, stone, step + base, dw, 0.06, 0.09 * k);
  p.add(sbox(dw, h - step - base, dw, T), stone, [0, (h + step + base) / 2, 0]);
  // cornice: two courses, corbelled out
  p.add(planar(rbox(dw + 0.1, cap * 0.35, dw + 0.1, 0.012), T), stone, [0, h - cap * 0.82, 0]);
  p.add(planar(rbox(w + 0.12, cap * 0.45, w + 0.12, 0.03), T), stone, [0, h - cap * 0.42, 0]);
  p.add(planar(rbox(w - 0.04, cap * 0.22, w - 0.04, 0.02), T), stone, [0, h - cap * 0.11, 0]);
  if (o.panels !== false && h > 1.2) {
    // raised frames on each side of the die
    const y0 = step + base + 0.2, y1 = h - cap - 0.16, ph = y1 - y0, pw = dw - 0.24;
    for (let i = 0; i < 4; i++) {
      const s = new Parts();
      for (const sy of [y0, y1]) s.add(UNIT, stone, [0, sy, dw / 2 + 0.012], null, [pw, 0.05, 0.03]);
      for (const sx of [-1, 1]) s.add(UNIT, stone, [(sx * pw) / 2, (y0 + y1) / 2, dw / 2 + 0.012], null, [0.05, ph + 0.05, 0.03]);
      p.sub(s, null, [0, (i * Math.PI) / 2, 0]);
    }
  }
  return p.build();
}

/** A bronze plaque with a moulded rim and a bolt in each corner, facing +Z. */
export function plaqueModel(face: THREE.Texture, w: number, h: number) {
  const p = new Parts(), bronze = color(0x7a5c1e, 0.42, 0.7);
  p.add(rbox(w + 0.09, h + 0.09, 0.05, 0.018), bronze, [0, 0, 0]);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) p.add(ball(0.018, 6), M.gold(), [sx * (w / 2 + 0.018), sy * (h / 2 + 0.018), 0.026]);
  const g = p.build();
  const f = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mapMat(face, { roughness: 0.45, metalness: 0.25 }));
  f.position.z = 0.0265;
  g.add(f);
  return g;
}

/** The Wealth of Nations: 0.32 tall, its spine towards -Z. */
export function bookModel(mat: THREE.Material) {
  const p = new Parts();
  for (const s of [-1, 1]) p.add(rbox(0.012, 0.32, 0.24, 0.004), mat, [s * 0.034, 0, 0]);
  p.add(rbox(0.056, 0.3, 0.22, 0.004), mat, [0, 0, 0.004], null, null, 1.35);
  p.add(rbox(0.08, 0.32, 0.02, 0.008), mat, [0, 0, -0.118]);
  for (const y of [-0.1, 0, 0.1]) p.add(rbox(0.086, 0.014, 0.028, 0.004), mat, [0, y, -0.118]);
  return p.build();
}

/** A straw skep of a beehive, coil on coil, 0.6 across and half a metre tall from y = 0. */
export function skepModel(mat: THREE.Material) {
  const p = new Parts(), n = 8;
  for (let k = 0; k < n; k++) {
    const f = k / (n - 0.2);
    p.add(torus(0.27 * Math.sqrt(1 - f * f), 0.034, q(24, 12), q(7, 5)), mat, [0, 0.034 + k * 0.056, 0], [HALF, 0, 0], null, k % 2 ? 0.92 : 1);
  }
  p.add(ball(0.05, 8), mat, [0, 0.47, 0]);
  p.add(cyl(0.045, 0.045, 0.03, q(10, 6)), mat, [0.285, 0.06, 0], [0, 0, HALF], null, 0.25);
  return p.build();
}

/** Adam Smith's plough, in bronze: about 0.9 m along X. */
export function ploughModel(mat: THREE.Material) {
  const p = new Parts();
  p.add(pipe([[-0.45, 0.02, 0], [-0.05, 0.12, 0], [0.42, 0.2, 0]], [0.03, 0.035, 0.024], { curve: true, seg: 6 }), mat);
  for (const z of [-1, 1]) p.add(pipe([[-0.08, 0.08, z * 0.02], [-0.3, 0.2, z * 0.08], [-0.5, 0.42, z * 0.13]], 0.018, { curve: true, seg: 5 }), mat);
  p.add(extrude([[-0.12, -0.1], [0.2, -0.1], [0.08, 0.02], [-0.06, 0.08]], 0.03), mat, [0, 0, 0.03], [0.25, 0.2, 0]);
  p.add(cyl(0.012, 0.02, 0.2, 5), mat, [0.2, 0.05, 0]);
  p.add(torus(0.09, 0.014, q(14, 8), 5), mat, [0.38, 0.0, 0]);
  return p.build();
}

/** The Covenanters' Memorial's round of setts, `r` across from its middle: a raised kerb, a saltire picked out in white. */
export function memorialGroundModel(r: number) {
  const p = new Parts(), kerb = M.granite(0x9a948a), rnd = rng(1661);
  const dark = [0x6d6862, 0x7a746c, 0x625d58].map((c) => color(c, 0.85)), white = color(0xe9e5da, 0.75);
  p.add(repeatUV(lathe([[r - 0.22, 0.1], [r - 0.2, 0.17], [r - 0.03, 0.17], [r, 0.14], [r + 0.02, 0]].reverse() as [number, number][], q(48, 20), { cap: 'none', uv: [9, 0.3] }), 1, 1), kerb);
  p.add(cyl(r - 0.21, r - 0.21, 0.1, q(48, 20), true), M.both(0x7d776d, 0.9), [0, 0.13, 0]);
  p.add(cyl(r - 0.18, r - 0.18, 0.1, q(40, 18)), color(0x4a4641, 0.95), [0, 0.05, 0]);
  const c = 0.17, sett = block(c - 0.02, 0.06, c - 0.02, 0.016);
  for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) {
    const x = i * c, z = j * c;
    if (Math.hypot(x, z) > r - 0.31) continue;
    // laid square to the cross, so its arms run true
    p.add(sett, Math.abs(i) <= 1 || Math.abs(j) <= 1 ? white : dark[Math.floor(rnd() * 3)], matrix([(x - z) * Math.SQRT1_2, 0.105 + rnd() * 0.008, (x + z) * Math.SQRT1_2], [0, -Math.PI / 4, 0]).clone(), null, null, 0.86 + rnd() * 0.2);
  }
  return p.build();
}

/** The stone in the middle: 0.7 x 0.9 x 0.7 m, centred, a saltire cut in each side. */
export function memorialStoneModel() {
  const p = new Parts(), stone = M.granite(0xa79c8c), cut = color(0xeee9dd, 0.7);
  p.add(planar(rbox(0.7, 0.14, 0.7, 0.02), 1.2), stone, [0, -0.38, 0]);
  p.add(planar(loft([{ t: -0.31, w: 0.3 }, { t: 0.26, w: 0.255 }], { seg: 4, n: 2, cap: 'flat' }).rotateY(Math.PI / 4).scale(1.4142, 1, 1.4142) as any, 1.2), stone);
  p.add(planar(rbox(0.64, 0.1, 0.64, 0.02), 1.2), stone, [0, 0.31, 0]);
  p.add(lathe([[0.42, 0.36], [0.0001, 0.45]], 4, { cap: 'none' }), color(0x9a8f80, 0.9), null, [0, Math.PI / 4, 0]);
  for (let i = 0; i < 4; i++) {
    const s = new Parts();
    for (const k of [-1, 1]) s.add(UNIT, cut, [0, -0.02, 0.296], [-0.08, 0, k * 0.88], [0.4, 0.05, 0.03]);
    p.sub(s, null, [0, (i * Math.PI) / 2, 0]);
  }
  return p.build();
}

/** A spear-headed rail, a metre tall, centred. */
export const spearRailModel = () => model('spearrail', () => {
  const p = new Parts(), iron = M.black();
  p.add(cyl(0.017, 0.02, 0.9, q(7, 5)), iron, [0, -0.05, 0]);
  p.add(ball(0.03, 7), iron, [0, 0.38, 0]);
  p.add(OCTA, M.gold(), [0, 0.45, 0], null, [0.032, 0.075, 0.032]);
  p.add(cyl(0.032, 0.04, 0.05, 7), iron, [0, -0.475, 0]);
  return p.build();
});

// ------------------------------------------------------------------ cabins
/** An event toilet, 1.2 square and 2.3 tall, centred: ribbed walls, a door to the traffic, a light roof. */
export function portalooModel() {
  const g = model('portaloo', () => {
    const p = new Parts(), blue = color(0x1f55a8, 0.5), deep = color(0x173f7d, 0.55), grey = color(0xc9ced3, 0.55), dark = color(0x14181d, 0.8), steel = M.steel();
    p.add(rbox(1.2, 0.1, 1.2, 0.02), dark, [0, -1.08, 0]);
    for (const x of [-0.42, 0.42]) p.add(rbox(0.12, 0.06, 1.2, 0.02), dark, [x, -1.12, 0]);
    p.add(UNIT, blue, [0, -0.08, 0], null, [1.1, 1.94, 1.1]);
    for (const x of [-1, 1]) for (const z of [-1, 1]) p.add(rbox(0.1, 1.96, 0.1, 0.02), grey, [x * 0.545, -0.08, z * 0.545]);
    // ribs on three sides
    for (let k = -3; k <= 3; k++) {
      for (const x of [-1, 1]) p.add(UNIT, blue, [x * 0.56, -0.12, k * 0.135], null, [0.03, 1.72, 0.06]);
      p.add(UNIT, blue, [k * 0.135, -0.12, 0.56], null, [0.06, 1.72, 0.03]);
    }
    // the door: a frame, two sunk panels, a handle, a vent
    p.add(rbox(0.92, 1.84, 0.04, 0.012), grey, [0, -0.12, -0.55]);
    p.add(rbox(0.8, 1.74, 0.04, 0.02), blue, [0, -0.12, -0.565]);
    for (const y of [-0.62, 0.2]) p.add(rbox(0.6, 0.62, 0.02, 0.01), deep, [0, y, -0.582]);
    p.add(pipe([[0.32, -0.22, -0.585], [0.32, -0.22, -0.63], [0.32, -0.02, -0.63], [0.32, -0.02, -0.585]], 0.012, { seg: 5, bend: 0.02 }), steel);
    for (let k = 0; k < 4; k++) p.add(UNIT, dark, [0, 0.56 + k * 0.035, -0.587], null, [0.5, 0.014, 0.01]);
    for (const y of [-0.8, -0.1, 0.6]) p.add(cyl(0.018, 0.018, 0.12, 6), steel, [-0.43, y, -0.58]);
    // a pale roof that lets the light in, and the pipe everybody's grateful for
    p.add(rbox(1.24, 0.08, 1.24, 0.03), grey, [0, 0.93, 0]);
    p.add(loft([{ t: 0.96, w: 0.6 }, { t: 1.02, w: 0.56 }, { t: 1.1, w: 0.36 }], { seg: q(24, 12), sub: 1, n: 6, cap: ['flat', 'round'], dome: 0.02 }), color(0xeef1f2, 0.4));
    p.add(cyl(0.035, 0.035, 0.24, q(8, 6)), grey, [0.4, 1.07, 0.4]);
    p.add(cyl(0.05, 0.05, 0.02, q(8, 6)), dark, [0.4, 1.19, 0.4]);
    return p.build();
  });
  const label = (t: string[], bg: string, fg: string, w: number, h: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mapMat(signTex(t, bg, fg, 256, Math.round((256 * h) / w))));
    m.position.set(x, y, z);
    m.rotation.y = Math.PI;
    g.add(m);
  };
  label(['THE WEE HOOSE'], '#ffffff', '#173f7d', 0.78, 0.13, 0, 0.815, -0.606);
  label(['OCCUPIED'], '#c4161c', '#ffffff', 0.26, 0.07, 0.24, 0.12, -0.594);
  return g;
}

/** A fairground ticket kiosk, 1.4 square and 2.4 tall, centred: striped boards, a hatch to the street (+X) and to the traffic. */
export function ticketBoothModel() {
  const g = model('ticketbooth', () => {
    const p = new Parts(), red = color(0xc4161c, 0.6), white = color(0xf2efe8, 0.6), dark = color(0x1a1010, 0.9), gold = color(0xd9a92f, 0.45);
    p.add(rbox(1.4, 0.1, 1.4, 0.02), dark, [0, -1.15, 0]);
    p.add(UNIT, dark, [0, -0.25, 0], null, [1.16, 1.7, 1.16]);
    // boards striped red and white up to the counter; the back two sides are boarded to the top
    for (let i = 0; i < 4; i++) {
      const s = new Parts(), open = i === 1 || i === 2, n = 9, bw = 1.24 / n, top = open ? -0.18 : 0.62;
      for (let k = 0; k < n; k++) s.add(UNIT, k % 2 ? white : red, [-0.62 + (k + 0.5) * bw, (top - 1.1) / 2, 0.6], null, [bw - 0.006, top + 1.1, 0.05]);
      if (open) {
        s.add(rbox(1.36, 0.05, 0.26, 0.015), white, [0, -0.16, 0.6]);
        s.add(UNIT, red, [0, 0.52, 0.6], null, [1.24, 0.2, 0.05]);
        // a warm wee light on over the counter
        s.add(UNIT, M.emissive(0xffd9a0, 0.5), [0, 0.13, 0.585], null, [1.1, 0.54, 0.005]);
        s.add(rbox(0.05, 0.56, 0.04, 0.01), white, [0, 0.13, 0.6]);
      }
      p.sub(s, null, [0, (i * Math.PI) / 2, 0]);
    }
    for (const x of [-1, 1]) for (const z of [-1, 1]) p.add(rbox(0.09, 1.8, 0.09, 0.015), white, [x * 0.62, -0.23, z * 0.62]);
    // a tented roof, scalloped, with a gilt ball
    const n = 16, R = 1.02;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * TAU + Math.PI / 4, a1 = ((i + 1) / n) * TAU + Math.PI / 4;
      const at = (a: number, r: number, y: number): V3 => {
        const k = r / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) * 0.76;
        return [Math.cos(a) * k, y, Math.sin(a) * k];
      };
      const A = at(a0, R, 0.66), B = at(a1, R, 0.66), T: V3 = [0, 1.12, 0], A2 = at(a0, R * 1.0, 0.56), B2 = at(a1, R * 1.0, 0.56);
      const f = new THREE.BufferGeometry();
      const mid: V3 = [(A[0] + B[0]) / 2, 0.52, (A[2] + B[2]) / 2];
      f.setAttribute('position', new THREE.Float32BufferAttribute([...A, ...T, ...B, ...A, ...B, ...A2, ...B, ...B2, ...A2, ...A2, ...B2, ...mid], 3));
      f.computeVertexNormals();
      p.add(f, i % 2 ? white : red);
    }
    p.add(ball(0.06, q(10, 6)), gold, [0, 1.14, 0]);
    return p.build();
  });
  const face = mapMat(signTex(['TICKETS'], '#c4161c', '#ffe9b8', 256, 48));
  for (const yaw of [HALF, Math.PI]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.19), face);
    m.position.set(Math.sin(yaw) * 0.628, 0.52, Math.cos(yaw) * 0.628);
    m.rotation.y = yaw;
    g.add(m);
  }
  return g;
}

/** A leg of the big wheel: a lattice strut `h` tall, centred. */
export function wheelLegModel(h: number) {
  const p = new Parts();
  truss(p, h, 0.24, color(0xe8e6e0, 0.45, 0.2), [0, -h / 2, 0], null, 0.026);
  p.add(rbox(0.42, 0.06, 0.42, 0.01), M.steel(), [0, -h / 2 + 0.03, 0]);
  return p.build();
}

// ------------------------------------------------------------------ walls
/** Stone and the lime it's bedded in, one material for both: coloured at the corners. */
const walling = () => M.surface('dressed', { uv: 1.2, vertexColors: true, bump: 1.5 });
const STONES = [0x6f675a, 0x5d564c, 0x7d7262, 0x655c51, 0x54504a, 0x746a5c, 0x887a65, 0x6a5e4d].map((h) => tintFor('dressed', h));
const LIME = tintFor('dressed', 0x7a7061);
/**
 * A stone of the old town wall, `w` x `h` x `d` with the mortar round it, centred. `kind` picks how
 * it's broken and what colour it is; the top course gets rough rounded copes.
 */
export function rubbleModel(w: number, h: number, d: number, kind: number, cope = false) {
  const k = ((kind % 16) + 16) % 16, long = Math.round(Math.min(2.6, Math.max(0.8, w / h)) * 2.5) / 2.5, deep = Math.round((d / h) * 4) / 4;
  const src = model(`stone|${k}|${long}|${deep}|${cope}`, () => {
    const r = rng(k * 71 + long * 13 + (cope ? 5 : 0)), J = 0.045; // half a joint, in heights
    const g = new THREE.BoxGeometry(1, 1, 1, FINE ? 7 : 3, FINE ? 5 : 3, FINE ? 5 : 2), p = g.getAttribute('position') as THREE.BufferAttribute;
    const ph = [r() * 9, r() * 9, r() * 9], chop = [0, 1, 2, 3].map(() => r() * 0.16), lean = (r() - 0.5) * 0.07, lean2 = (r() - 0.5) * 0.09;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i) * 2, y = p.getY(i) * 2, z = p.getZ(i) * 2;
      // corners knocked off, each by its own amount
      const cn = chop[(x > 0 ? 1 : 0) + (y > 0 ? 2 : 0)], e = Math.max(0, Math.abs(x) - 1 + 0.55) / 0.55, f = Math.max(0, Math.abs(y) - 1 + 0.7) / 0.7, m = Math.max(0, Math.abs(z) - 1 + 0.5) / 0.5;
      const kx = 1 - (0.05 + cn) * f * f * (long > 1.3 ? 0.6 : 1), ky = 1 - (0.05 + cn * 1.1) * e * e, kz = 1 - 0.1 * Math.max(e, f) ** 3;
      x *= kx * (1 - 0.06 * m * m); y *= ky * (1 - 0.08 * m * m); z *= kz;
      if (cope && y > 0) y *= 1 - 0.62 * Math.abs(p.getZ(i) * 2) ** 2.4;
      // and the faces left as the hammer left them
      const a = x * 2.1 * long + ph[0], b = y * 2.6 + ph[1], c = z * 2.3 + ph[2];
      const bump = Math.sin(a + 1.7 * Math.sin(b)) * Math.cos(b * 1.3 + c) + 0.5 * Math.sin(a * 2.7 - c * 1.9 + b * 2.2);
      const X = x * (0.5 * long - J) + bump * 0.012, Y = y * (0.5 - J) + bump * 0.012 + lean * x * 0.5, Z = z * (0.5 * deep - 0.012) * (1 + lean2 * y) + Math.sign(z) * bump * 0.032 * m;
      p.setXYZ(i, X, Math.max(-0.5, Math.min(cope ? 0.62 : 0.5, Y)), Z);
    }
    const tint = (geo: THREE.BufferGeometry, c: THREE.Color, vary: number) => {
      const q = geo.getAttribute('position'), a = new Float32Array(q.count * 3);
      for (let i = 0; i < q.count; i++) {
        const v = 1 + vary * (Math.sin(q.getX(i) * 5 + ph[0]) * Math.sin(q.getY(i) * 7 + ph[1]) + 0.6 * Math.sin(q.getZ(i) * 9 + ph[2])) - 0.12 * Math.max(0, -q.getY(i) * 2 - 0.6);
        a[i * 3] = c.r * v; a[i * 3 + 1] = c.g * v; a[i * 3 + 2] = c.b * v;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
      return geo;
    };
    const stone = tint(planar(crease(g, 24), 1), STONES[k % STONES.length], 0.16);
    const lime = tint(planar(new THREE.BoxGeometry(long * 1.035, cope ? 0.8 : 1.03, deep * 0.86), 1), LIME, 0.05);
    if (cope) lime.translate(0, -0.1, 0);
    const both = mergeGeometries([stone, lime].map((x) => (x.index ? x.toNonIndexed() : x)))!;
    both.computeBoundingSphere();
    const mesh = new THREE.Mesh(both, walling());
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  });
  src.scale.set(w / long, h, d / deep);
  // things get hung on these, so the stretching stays inside
  return new THREE.Group().add(src);
}

/** Coping stones along the top of a wall: `len` along Z, `w` across, `h` thick, sitting on y = 0. */
export function copingModel(len: number, w: number, h: number, hex: number, n = Math.max(1, Math.round(len / 1.0)), face = 0) {
  const p = new Parts(), stone = M.granite(hex), l = len / n;
  const hw = w / 2;
  const s = extrude([[-hw, 0], [hw, 0], [hw, h * 0.55], [hw * 0.72, h], [-hw * 0.72, h], [-hw, h * 0.55]], l - 0.018, 0.006);
  for (let i = 0; i < n; i++) p.add(planar(s.clone(), 1.6), stone, [0, 0, -len / 2 + (i + 0.5) * l], null, null, i % 2 ? 0.94 : 1);
  // the dressed blocks under it on the +X side, `face` of them showing, breaking joint with the copes
  if (face) for (let i = 0; i <= n; i++) {
    const a = Math.max(-len / 2, -len / 2 + (i - 0.5) * l), b = Math.min(len / 2, -len / 2 + (i + 0.5) * l);
    p.add(planar(rbox(0.1, face, b - a - 0.016, 0.012), 1.6), stone, [hw - 0.115, -face / 2, (a + b) / 2], null, null, [0.8, 0.88, 0.76][i % 3]);
  }
  return p.build();
}

/** The slipway into the Forth: big worn slabs with treads across them and baulks of timber down the edges. Centred, 0.25 thick. */
export function slipwayModel(hw: number, len: number) {
  const p = new Parts(), slabs = [0x7d776c, 0x928b7e, 0x6a655d].map((c) => M.granite(c)), wood = M.wood(28, 24, 6), iron = M.metal(), n = Math.round((hw * 2) / 1.65), w = (hw * 2) / n, rows = Math.round(len / 1.3), l = len / rows;
  p.add(UNIT, color(0x3b3833, 0.95), [0, -0.02, 0], null, [hw * 2 - 0.04, 0.2, len - 0.04]);
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
    const off = j % 2 ? w / 2 : 0, a = Math.max(-hw, -hw + i * w - off), b = Math.min(hw, -hw + (i + 1) * w - off);
    p.add(planar(block(b - a - 0.02, 0.1, l - 0.02, 0.018), 1.5), slabs[(i * 7 + j * 5 + ((i * j) % 2)) % 3], [(a + b) / 2, 0.075, -len / 2 + (j + 0.5) * l]);
    if (j % 2 && i === n - 1) p.add(planar(block(hw - b - 0.02, 0.1, l - 0.02, 0.018), 1.5), slabs[j % 3], [(b + hw) / 2, 0.075, -len / 2 + (j + 0.5) * l]);
  }
  for (let z = -len / 2 + 0.65; z < len / 2; z += 0.65) p.add(block(hw * 2 - 0.7, 0.05, 0.09, 0.015), color(0x453a2c, 0.95), [0, 0.135, z]);
  for (const x of [-1, 1]) {
    p.add(plank(0.24, 0.34, len, 2), wood, [x * (hw - 0.12), 0.07, 0]);
    for (let z = -len / 2 + 0.5; z < len / 2; z += 1.4) p.add(cyl(0.035, 0.035, 0.03, 6), iron, [x * (hw - 0.12), 0.25, z]);
  }
  return p.build();
}

/** A cast-iron mooring bollard with a painted band, 0.95 tall from y = 0. */
export const mooringModel = () => model('mooring', () => {
  const p = new Parts(), iron = color(0x1c1e21, 0.5, 0.4);
  p.add(lathe([[0.3, 0], [0.3, 0.05], [0.2, 0.12], [0.17, 0.3], [0.16, 0.6], [0.2, 0.7], [0.29, 0.76], [0.3, 0.84], [0.22, 0.93], [0.0001, 0.96]], q(18, 10), { cap: 'none' }), iron);
  p.add(cyl(0.17, 0.175, 0.16, q(18, 10), true), color(0xf2c14e, 0.6), [0, 0.42, 0]);
  p.add(cyl(0.04, 0.04, 0.86, q(8, 5)), iron, [0, 0.52, 0], [HALF, 0, 0]);
  return p.build();
});

/**
 * A site hoarding right across the street, `w` wide and `h` tall from y = 0: painted panels between
 * posts, a kickboard, a capping rail, lamps along the top, and `face` lettered across the middle.
 */
export function hoardingModel(w: number, h: number, face: THREE.Texture) {
  const p = new Parts(), n = Math.round(w / 1.25), pw = w / n, blue = color(0x23508f, 0.75), white = color(0xe9e7df, 0.75), post = M.wood(28, 30, 2), amber = M.emissive(0xffa21f, 1.8);
  for (let i = 0; i < n; i++) p.add(rbox(pw - 0.015, h - 0.34, 0.05, 0.008), blue, [-w / 2 + (i + 0.5) * pw, (h + 0.24) / 2, -0.12], null, null, i % 2 ? 0.93 : 1);
  p.add(UNIT, white, [0, 0.14, -0.14], null, [w, 0.28, 0.06]);
  p.add(UNIT, white, [0, h - 0.04, -0.1], null, [w, 0.1, 0.14]);
  for (let i = 0; i <= n; i++) {
    const x = -w / 2 + i * pw;
    p.add(rbox(0.09, h, 0.09, 0.01), post, [x, h / 2, -0.03]);
    p.add(UNIT, post, [x, h * 0.36, 0.42], [-0.62, 0, 0], [0.07, h * 0.9, 0.05]);
    if (i % 2 === 0) {
      p.add(cyl(0.05, 0.06, 0.06, 8), color(0x1b1b1b, 0.7), [x, h + 0.04, -0.1]);
      p.add(ball(0.075, q(10, 6), 1.2), amber, [x, h + 0.13, -0.1]);
    }
  }
  const g = p.build(), fw = Math.min(w * 0.8, 9), f = new THREE.Mesh(new THREE.PlaneGeometry(fw, fw / 4), mapMat(face, { roughness: 0.6 }));
  f.position.set(0, h * 0.56, -0.15);
  f.rotation.y = Math.PI;
  g.add(f);
  return g;
}

/** A sliver of broken water: a low lens, a metre across X before scaling. */
export function crestGeo() {
  const g = extrude([[-0.5, 0], [-0.2, -0.32], [0.15, -0.36], [0.5, 0], [0.22, 0.1], [-0.18, 0.14]], 0.05, 0);
  return g.rotateX(-HALF);
}

/** The scrolled iron arm the Tolbooth clock hangs from: `len` along X, the wall on -X, centred on its top bar. */
export function clockBracketModel(len: number) {
  const p = new Parts(), iron = M.black(), gold = M.gold(), h = len / 2;
  p.add(rbox(len, 0.1, 0.1, 0.02), iron);
  p.add(rbox(0.08, 1.1, 0.3, 0.02), iron, [-h + 0.04, -0.2, 0]);
  p.add(pipe([[-h + 0.05, -0.66, 0], [-h * 0.45, -0.58, 0], [-h * 0.05, -0.32, 0], [h * 0.1, -0.05, 0]], 0.036, { curve: true, seg: 6 }), iron);
  for (const [x, y, r, a] of [[-h * 0.62, -0.24, 0.16, 0.4], [-h * 0.22, -0.17, 0.1, 2.2]]) p.add(torus(r, 0.02, q(18, 10), 5, TAU * 0.86), iron, [x, y, 0], [0, 0, a]);
  for (const x of [-h * 0.6, -h * 0.1, h * 0.4]) p.add(rbox(0.05, 0.13, 0.13, 0.02), gold, [x, 0, 0]);
  p.add(ball(0.08, 10), gold, [h, 0.02, 0]);
  return p.build();
}

/** A tartan scarf folded for the stall: 0.3 x 0.16 x 0.2 m, centred. */
export function scarfModel(name: 'red' | 'green' | 'blue' | 'dress') {
  return model(`scarf|${name}`, () => {
    const p = new Parts(), t = M.tartan(name), wool = color(new THREE.Color(t.userData.tint as number).lerp(new THREE.Color(0xffffff), 0.25).getHex(), 0.95);
    p.add(repeatUV(rbox(0.3, 0.052, 0.2, 0.024, 2), 0.7, 0.6), t, [0, -0.053, 0]);
    p.add(repeatUV(rbox(0.29, 0.052, 0.195, 0.024, 2), 0.7, 0.6), t, [0.004, 0, 0.002], [0, 0.03, 0]);
    p.add(repeatUV(rbox(0.28, 0.05, 0.19, 0.024, 2), 0.7, 0.6), t, [-0.003, 0.05, 0], [0, -0.03, 0]);
    // the fringe hanging out the end
    const n = FINE ? 11 : 6;
    for (let i = 0; i < n; i++) p.add(UNIT, wool, [-0.155, 0.038 + (i % 3) * 0.004, -0.08 + (0.16 * i) / (n - 1)], [0, 0, 0.45], [0.04, 0.006, 0.007]);
    p.add(UNIT, M.white(), [0.09, 0.077, 0.03], [0, 0.2, 0], [0.05, 0.003, 0.035]);
    return p.build();
  });
}

/** A slab of fudge on greaseproof, scored into squares: 0.2 x 0.12 x 0.2 m, centred. */
export function fudgeModel(hex: number) {
  return model(`fudge|${hex}`, () => {
    const p = new Parts(), f = color(hex, 0.6), paper = color(0xf4efe2, 0.9), bit = rbox(0.058, 0.075, 0.058, 0.01);
    p.add(rbox(0.2, 0.012, 0.2, 0.004), paper, [0, -0.054, 0]);
    for (const [x, z, a] of [[0.1, 0, 0], [-0.1, 0, Math.PI], [0, 0.1, -HALF], [0, -0.1, HALF]]) p.add(UNIT, paper, [x, -0.035, z], [0, a, -0.35], [0.004, 0.045, 0.19]);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) p.add(bit, f, [i * 0.06, -0.01, j * 0.06], null, null, 0.93 + ((i * 2 + j * 5 + 9) % 4) * 0.035);
    for (const [x, z] of [[-0.03, 0.02], [0.045, -0.035]]) p.add(bit, f, [x, 0.043, z], [0, x * 9, 0], [0.92, 0.45, 0.92], 1.04);
    return p.build();
  });
}

/** A corner of a telephone box: a fluted cast-iron post, 2.5 tall, centred. */
export const phoneBoxPostModel = () => model('phonepost', () => {
  const p = new Parts(), red = M.red();
  p.add(rbox(0.12, 2.5, 0.12, 0.014), red);
  p.add(rbox(0.145, 0.22, 0.145, 0.015), red, [0, -1.14, 0]);
  p.add(UNIT, red, [0, 0.12, 0], null, [0.128, 1.9, 0.05], 0.82);
  p.add(UNIT, red, [0, 0.12, 0], null, [0.05, 1.9, 0.128], 0.82);
  return p.build();
});

/** A telephone box's glazed side, 0.8 wide and 2.2 tall, centred, facing +Z: bars, a kick panel, a frame. */
export function phoneBoxSideModel() {
  return model('phoneside', () => {
    const p = new Parts(), red = M.red();
    p.add(rbox(0.86, 0.5, 0.035, 0.008), red, [0, -0.98, 0]);
    p.add(rbox(0.64, 0.28, 0.045, 0.012), red, [0, -0.96, 0], null, null, 0.85);
    p.add(UNIT, red, [0, 1.1, 0], null, [0.86, 0.28, 0.04]);
    for (let k = 0; k < 7; k++) p.add(UNIT, red, [0, -0.52 + k * 0.215, 0], null, [0.84, 0.022, 0.03]);
    for (const x of [-0.24, 0.24]) p.add(UNIT, red, [x, 0.12, 0], null, [0.022, 1.74, 0.03]);
    for (const x of [-0.41, 0.41]) p.add(UNIT, red, [x, 0.0, 0], null, [0.04, 2.1, 0.04]);
    return p.build();
  });
}

/** The telephone itself: a coin box, a dial, a receiver on its hook. 0.24 x 0.36 x 0.2 m, centred. */
export function telephoneModel() {
  return model('telephone', () => {
    const p = new Parts(), black = color(0x141416, 0.35), chrome = M.steel();
    p.add(rbox(0.22, 0.34, 0.13, 0.015), black, [0, 0, 0.02]);
    p.add(cyl(0.055, 0.055, 0.015, q(14, 8)), chrome, [0.03, 0.04, -0.05], [HALF, 0, 0]);
    p.add(cyl(0.022, 0.022, 0.02, 8), black, [0.03, 0.04, -0.054], [HALF, 0, 0]);
    p.add(rbox(0.1, 0.03, 0.02, 0.006), chrome, [0.03, -0.1, -0.05]);
    p.add(pipe([[-0.09, 0.13, -0.07], [-0.1, 0.0, -0.09], [-0.09, -0.12, -0.07]], [0.03, 0.017, 0.03], { curve: true, seg: 7 }), black);
    return p.build();
  });
}
