import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { PLATFORM } from '../core/Platform';
import { XMAS } from '../season/Season';
import { shade, shadeKey } from './Shade';
import { noiseTex } from './Noise';
import { surf } from './Surfaces';
import { rng } from './Textures';

/**
 * Trees, grown rather than drawn. The crown is a heap of domes, as a big garden tree's is; boughs
 * feel their way out towards every part of it, thickening as they carry more; and each twig ends in
 * a sprig of leaves (or, in winter, of bare twigs). Every tree comes in two weights for looking at
 * close to, and is photographed from eight sides for everywhere further off.
 */
export interface TreeKind {
  /** Height, crown radius and height of the lowest leaves, in metres. */
  h: number; r: number; low: number;
  /** Domes in the crown, and how big they are next to it. */
  domes: number; fat: number;
  /** Which sprig: oak, ash, pine (and in winter everything but the pine is bare). */
  leaf: 0 | 1 | 2; sprig: number;
  /** How closely the twigs are set, how much wider the crown is above the middle than below it. */
  gap: number; lift: number;
  green: [number, number, number];
}
/** What turns a green tree into a copper beech: wine red where the sun's on it, near purple where it isn't. */
export const COPPER = [0.66, 0.23, 1.25];

export const KINDS: TreeKind[] = [
  // a lime: tall, dense, egg-shaped
  { h: 15, r: 5.0, low: 2.6, domes: 17, fat: 0.40, leaf: 0, sprig: 1.75, gap: 1.0, lift: -0.12, green: [0.80, 0.92, 0.62] },
  // a sycamore: broad and heavy
  { h: 14, r: 6.6, low: 2.8, domes: 19, fat: 0.38, leaf: 0, sprig: 1.9, gap: 1.05, lift: 0.05, green: [0.62, 0.74, 0.52] },
  // an ash: open, lighter, reaching up
  { h: 15, r: 5.6, low: 3.8, domes: 15, fat: 0.36, leaf: 1, sprig: 2.0, gap: 1.12, lift: 0.18, green: [0.86, 0.96, 0.72] },
  // an elm: a fan on a tall stem
  { h: 17, r: 5.4, low: 4.2, domes: 16, fat: 0.36, leaf: 1, sprig: 1.8, gap: 1.0, lift: 0.3, green: [0.60, 0.72, 0.50] },
  // a yew: dark, dense and down to the ground
  { h: 8, r: 4.2, low: 0.6, domes: 13, fat: 0.44, leaf: 2, sprig: 1.35, gap: 0.95, lift: -0.15, green: [0.62, 0.70, 0.55] },
  // a pine
  { h: 15, r: 4.0, low: 4.6, domes: 11, fat: 0.36, leaf: 2, sprig: 1.7, gap: 1.05, lift: 0.1, green: [0.80, 0.92, 0.82] },
];
const EVERGREEN = 4;
export const isBare = (k: number) => XMAS && k < EVERGREEN;

export interface Growth {
  /** Boughs: a run of points, thickest first. */
  runs: { p: THREE.Vector3[]; r: number[] }[];
  /** Where the sprigs go: the spot, the way out of the crown there, how deep inside it is (0 = the surface). */
  tips: { p: THREE.Vector3; out: THREE.Vector3; deep: number; dome: number }[];
  mid: THREE.Vector3;
}
const grown = new Map<number, Growth>();

export function grow(kind: number): Growth {
  const had = grown.get(kind);
  if (had) return had;
  const K = KINDS[kind], r = rng(kind * 977 + 41), V = THREE.Vector3;
  const cy = (K.h + K.low) / 2, a = (K.h - K.low) / 2, mid = new V(0, cy, 0);
  // the domes sit on an egg, bigger low down
  const domes: { c: THREE.Vector3; r: number }[] = [{ c: new V(0, cy, 0), r: K.r * 0.62 }];
  for (let i = 0; i < K.domes; i++) {
    const y = 1 - (2 * (i + 0.5)) / K.domes, w = Math.sqrt(1 - y * y), t = i * 2.39996 + r() * 0.7;
    if (y < -0.75) continue;
    const wide = 1 + K.lift * y, rad = K.r * K.fat * (0.82 + r() * 0.36), reach = 1 - K.fat * 0.92 + (r() - 0.5) * 0.12;
    domes.push({ c: new V(Math.cos(t) * w * K.r * wide * reach, cy + y * a * (1 - (K.fat * K.r * 0.85) / a), Math.sin(t) * w * K.r * wide * reach), r: rad });
  }
  // sprigs all over the outside of the heap
  const tips: Growth['tips'] = [], d = new V();
  domes.forEach((dm, q) => {
    const n = Math.round((4 * Math.PI * dm.r * dm.r) / (K.gap * K.gap) * (q ? 1 : 0.35));
    for (let i = 0; i < n; i++) {
      const y = 1 - (2 * (i + r())) / n, w = Math.sqrt(Math.max(0, 1 - y * y)), t = i * 2.39996 + r() * 0.8;
      d.set(Math.cos(t) * w, y, Math.sin(t) * w);
      const p = dm.c.clone().addScaledVector(d, dm.r * (0.8 + r() * 0.24));
      if (p.y < K.low * 0.8) continue;
      let deep = 0;
      for (const o of domes) if (o !== dm) deep = Math.max(deep, 1 - p.distanceTo(o.c) / o.r);
      if (deep > 0.3) continue;
      const out = d.clone().multiplyScalar(0.62).addScaledVector(p.clone().sub(mid).divide(new V(K.r, a, K.r)), 0.6).normalize();
      tips.push({ p, out, deep, dome: q });
    }
  });
  // the wood: each step, every twig that's still waiting pulls on the nearest bit of bough
  const D = 0.42, nodes: THREE.Vector3[] = [], up: number[] = [];
  const stem = K.low + (cy - K.low) * (kind === 5 ? 1.2 : 0.35);
  for (let y = 0, x = 0, z = 0; y < stem; y += D) {
    nodes.push(new V(x, y, z));
    up.push(nodes.length - 2);
    x += (r() - 0.5) * 0.09;
    z += (r() - 0.5) * 0.09;
  }
  const wait = tips.map((t) => ({ p: t.p, n: 0, d: Infinity, live: true }));
  const near = (from: number) => {
    for (const w of wait) if (w.live) for (let i = from; i < nodes.length; i++) {
      const q = w.p.distanceToSquared(nodes[i]);
      if (q < w.d) { w.d = q; w.n = i; }
    }
  };
  near(Math.max(0, Math.floor(nodes.length * 0.45)));
  const pull = new Map<number, THREE.Vector3>();
  for (let it = 0; it < 60; it++) {
    pull.clear();
    for (const w of wait) {
      if (!w.live) continue;
      if (w.d < D * D * 1.7) { w.live = false; continue; }
      let v = pull.get(w.n);
      if (!v) pull.set(w.n, (v = new V()));
      v.add(d.subVectors(w.p, nodes[w.n]).normalize());
    }
    if (!pull.size) break;
    const from = nodes.length;
    for (const [n, v] of pull) {
      const b = up[n] >= 0 ? d.subVectors(nodes[n], nodes[up[n]]).normalize() : d.set(0, 1, 0);
      v.normalize().addScaledVector(b, 0.45);
      v.x += (r() - 0.5) * 0.5;
      v.y += (r() - 0.5) * 0.5 + 0.06;
      v.z += (r() - 0.5) * 0.5;
      nodes.push(nodes[n].clone().addScaledVector(v.normalize(), D));
      up.push(n);
    }
    near(from);
  }
  // each bough is as thick as what it carries needs
  const E = 2.35, load = new Float64Array(nodes.length), kids: number[][] = nodes.map(() => []);
  for (let i = nodes.length - 1; i > 0; i--) kids[up[i]].push(i);
  const thick = new Float32Array(nodes.length);
  for (let i = nodes.length - 1; i >= 0; i--) {
    if (!kids[i].length) load[i] = 0.013 ** E;
    thick[i] = load[i] ** (1 / E);
    if (up[i] >= 0) load[up[i]] += load[i] * 1.004;
  }
  const runs: Growth['runs'] = [];
  const follow = (i: number, start: number) => {
    const p = [nodes[start].clone()], q = [Math.min(thick[start], thick[i] * 1.25)];
    for (let n = i; ;) {
      p.push(nodes[n].clone());
      q.push(thick[n]);
      const k = kids[n];
      if (!k.length) break;
      let best = k[0];
      for (const c of k) if (thick[c] > thick[best]) best = c;
      for (const c of k) if (c !== best) follow(c, n);
      n = best;
    }
    runs.push({ p, r: q });
  };
  follow(1, 0);
  runs.sort((x, y) => y.r[0] - x.r[0]);
  // the foot spreads into the ground
  const t0 = runs[0];
  t0.p[0].y -= 0.3;
  t0.r[0] = t0.r[1] * 1.55;
  t0.r[1] *= 1.12;
  const g = { runs, tips, mid };
  grown.set(kind, g);
  return g;
}

// ------------------------------------------------------------------ the shape
/**
 * uv points at the sprig; `bark` is metres round and along the wood; `fol` = shade, warmth, brightness,
 * 1 for leaves; `root` = the way back to where a sprig is fixed on, and whether the lighter tree has it too.
 */
class Shape {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; bark: number[] = []; fol: number[] = []; root: number[] = []; ix: number[] = [];
  put(p: THREE.Vector3, n: THREE.Vector3, u: number, v: number, bu: number, bv: number, f: [number, number, number, number], root?: THREE.Vector3, both = 1) {
    this.pos.push(p.x, p.y, p.z);
    this.nor.push(n.x, n.y, n.z);
    this.uv.push(u, v);
    this.bark.push(bu, bv);
    this.fol.push(...f);
    if (root) this.root.push(root.x - p.x, root.y - p.y, root.z - p.z, both);
    else this.root.push(0, 0, 0, 1);
    return this.pos.length / 3 - 1;
  }
  build() {
    const g = new THREE.BufferGeometry(), f = (a: number[], n: number) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(this.nor, (v) => Math.round(v * 127)), 3, true));
    g.setAttribute('uv', f(this.uv, 2));
    g.setAttribute('aBark', f(this.bark, 2));
    g.setAttribute('aRoot', f(this.root, 4));
    g.setAttribute('aFol', new THREE.BufferAttribute(Uint8Array.from(this.fol, (v) => Math.round(Math.max(0, Math.min(1, v)) * 255)), 4, true));
    g.setIndex(this.ix);
    return g;
  }
}

/** How much bigger the sprigs are on the lighter tree. */
const LESS = 1.6;
/** `fine` 1 = to stand under, 0 = across the road. */
export function treeShape(kind: number, fine: number) {
  const K = KINDS[kind], G = grow(kind), S = new Shape(), r = rng(kind * 131 + 7), V = THREE.Vector3;
  const bare = isBare(kind), least = bare ? (fine ? 0.013 : 0.03) : fine ? 0.03 : 0.07;
  const t = new V(), side = new V(), fwd = new V(), n = new V(), p = new V();
  for (const run of G.runs) {
    let len = 0, end = run.p.length;
    while (end > 1 && run.r[end - 1] < least) end--;
    if (end < 2 || (!bare && run.r[1] < least)) continue;
    const r0 = run.r[1], seg = r0 > 0.14 ? (fine ? 9 : 6) : r0 > 0.05 ? (fine ? 6 : 4) : 3, round = Math.max(1, Math.round((r0 * 6.28) / 1.2)) * 1.2;
    side.set(1, 0, 0);
    let row: number[] = [];
    for (let i = 0; i < end; i++) {
      // thin wood doesn't need every joint
      if (!fine && i && i < end - 1 && i % 2) { len += run.p[i].distanceTo(run.p[i - 1]); continue; }
      t.subVectors(run.p[Math.min(end - 1, i + 1)], run.p[Math.max(0, i - 1)]).normalize();
      side.addScaledVector(t, -side.dot(t)).normalize();
      fwd.crossVectors(t, side);
      if (i) len += run.p[i].distanceTo(run.p[i - 1]);
      const inside = THREE.MathUtils.smoothstep(run.p[i].y, K.low, K.low + 2.5), rad = run.r[i], shut = bare ? 1 - inside * 0.18 : 1 - inside * 0.55;
      const now: number[] = [];
      for (let k = 0; k <= seg; k++) {
        const a = (k / seg) * Math.PI * 2;
        n.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(fwd, Math.sin(a));
        // big trunks aren't quite round
        const lump = rad > 0.12 ? 1 + 0.07 * Math.sin(a * 3 + kind) + 0.05 * Math.sin(a * 5 + len) : 1;
        p.copy(run.p[i]).addScaledVector(n, rad * lump);
        now.push(S.put(p, n, 0.004, 0.004, (k / seg) * round, len, [shut, 0.5, 0.5, 0]));
      }
      if (row.length) for (let k = 0; k < seg; k++) S.ix.push(row[k], row[k + 1], now[k], now[k], row[k + 1], now[k + 1]);
      row = now;
    }
  }
  // ---- the sprigs
  const cell = bare ? 3 : K.leaf, u0 = (cell % 2) * 0.5, v0 = Math.floor(cell / 2) * 0.5;
  const a = (K.h - K.low) / 2, sets = bare ? 1 : 2;
  const x = new V(), y = new V(), z = new V(), up = new V(0, 1, 0), base = new V(), warm: number[] = [];
  for (let i = 0; i < 40; i++) warm.push(r());
  G.tips.forEach((tip, i) => {
    // bare, there's no call for so many: you see through a winter tree
    if (bare && i % 6 !== 0 && i % 6 !== 3 && i % 6 !== 2) return;
    for (let c = 0; c < sets; c++) {
      // the lighter tree has one in three of these, half as big again
      const both = i % 3 === 0 && c === 0;
      const size = K.sprig * (fine ? 1 : LESS) * (0.78 + r() * 0.5) * (bare ? 1.15 : 1);
      // grows out and up; droops underneath
      y.copy(tip.out).addScaledVector(up, bare ? 0.55 : 0.35);
      y.x += (r() - 0.5) * 1.3;
      y.y += (r() - 0.5) * 0.9;
      y.z += (r() - 0.5) * 1.3;
      y.normalize();
      // face more or less outwards, so there are few cards seen edge on from outside
      z.set(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(1.3).add(tip.out);
      z.addScaledVector(y, -z.dot(y)).normalize();
      x.crossVectors(y, z);
      if (r() < 0.5) x.negate();
      const h = Math.min(1, Math.hypot(tip.p.x / K.r, (tip.p.y - G.mid.y) / a, tip.p.z / K.r));
      const under = THREE.MathUtils.smoothstep(tip.out.y, -0.9, 0.35);
      const shut = Math.min(1, (0.46 + 0.54 * THREE.MathUtils.smoothstep(h, 0.45, 1)) * (0.74 + 0.26 * under) * (1 - Math.max(0, tip.deep) * 1.3));
      const f: [number, number, number, number] = [bare ? 0.62 + 0.38 * shut : shut, warm[tip.dome % 40] * 0.6 + r() * 0.4, 0.3 + r() * 0.4, 1];
      if (!fine && !both) continue;
      base.copy(tip.p).addScaledVector(y, -K.sprig * 0.45);
      const e = 0.014, q: number[] = [];
      for (const [sx, sy] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]] as const) {
        t.copy(base).addScaledVector(x, sx * size).addScaledVector(y, sy * size);
        // bend the light round the dome
        n.copy(tip.out).addScaledVector(x, sx * 0.5).addScaledVector(y, (sy - 0.5) * 0.5).normalize();
        q.push(S.put(t, n, u0 + (sx + 0.5) * (0.5 - 2 * e) + e, v0 + (1 - sy) * (0.5 - 2 * e) + e, 0, 0, sy ? f : [f[0] * 0.8, f[1], f[2], 1], base, both ? 1 : 0));
      }
      S.ix.push(q[0], q[1], q[2], q[0], q[2], q[3]);
    }
  });
  return S.build();
}

// ------------------------------------------------------------------ what they're made of
let sheet: THREE.Texture | null = null;
export const leafSheet = () => sheet;
export async function loadLeaves() {
  const r = await fetch(`${import.meta.env.BASE_URL}tex/${PLATFORM.mobile ? 's/' : ''}leaves.webp`);
  if (!r.ok) throw new Error(`leaves: ${r.status}`);
  const t = new THREE.Texture(await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
  t.flipY = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = PLATFORM.mobile ? 2 : 8;
  t.needsUpdate = true;
  sheet = t;
}

export const treeUniforms = {
  uBark: { value: null as THREE.Texture | null },
  uBreeze: { value: 0 },
  /** Where one weight hands over to the next: near, far, and over how many metres. */
  uSwap: { value: new THREE.Vector3(26, 70, 9) },
  uAtlasC: { value: null as THREE.Texture | null },
  uAtlasN: { value: null as THREE.Texture | null },
};
export const breathe = (dt: number) => { treeUniforms.uBreeze.value += dt; };

const NOISE = /* glsl */ `float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`;
/** Snow caught in the twigs, or lying along the branches of something evergreen. */
const FROST = XMAS ? /* glsl */ `
  float frost(vec3 n, vec3 p, float leaf) {
    float k = texture2D(uNoise, p.xz * 0.083 + p.y * 0.05).r * 0.5 + texture2D(uNoise, p.xz * 0.47 + p.y * vec2(0.31, 0.17)).r * 0.5;
    return smoothstep(0.25, 0.95, n.y * 0.75 + (k - 0.5) * 1.5 + 0.12) * mix(0.75, 0.62, leaf);
  }` : '';

/** For trees near enough to have branches. */
export function treeMaterial(kind: number, fine: boolean) {
  const K = KINDS[kind], bare = isBare(kind), g = bare ? [0.62, 0.62, 0.66] : K.green;
  const m = new THREE.MeshStandardMaterial({ map: sheet, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.82, alphaToCoverage: !PLATFORM.mobile });
  m.userData.win = 'dry';
  m.onBeforeCompile = (sh) => {
    shade(m, sh);
    Object.assign(sh.uniforms, treeUniforms);
    sh.vertexShader = sh.vertexShader
      .replace('void main() {', `attribute vec2 aBark; attribute vec4 aFol, aRoot; attribute vec3 aTint;
        varying vec2 vBark; varying vec4 vFol; varying vec3 vTint; varying float vFade;
        uniform float uBreeze; uniform vec3 uSwap;
        void main() {`)
      .replace('#include <begin_vertex>', /* glsl */ `
        #include <begin_vertex>
        vBark = aBark;
        vFol = aFol;
        vTint = aTint;
        {
          vec3 ip = instanceMatrix[3].xyz;
          float d = distance(ip.xz, cameraPosition.xz), g = uBreeze + dot(ip.xz, vec2(0.11, 0.17));
          vFade = ${fine ? '1.0' : 'clamp(2.0 - 2.0 * (d - uSwap.y) / uSwap.z, 0.0, 1.0)'};
          ${fine ? `{
            // turn into the lighter tree a sprig at a time
            float t = clamp((d - uSwap.x) / uSwap.z, 0.0, 1.0);
            transformed += aRoot.xyz * (aRoot.w > 0.5 ? ${(1 - LESS).toFixed(2)} * t : smoothstep(0.0, 0.35, t * 1.35 - 0.35 * fract(aFol.z * 7.31)));
          }` : ''}
          float gust = 0.6 + 0.4 * sin(g * 0.31 + ip.x * 0.021), y = max(0.0, position.y - 1.5);
          transformed.xz += vec2(sin(g * 1.13), cos(g * 0.87)) * y * y * 0.00045 * gust;
          transformed += normal * sin(g * 3.1 + dot(position, vec3(1.7, 2.3, 1.9))) * 0.035 * aFol.w * gust;
        }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `${NOISE}${FROST}
        uniform sampler2D uBark;
        varying vec2 vBark; varying vec4 vFol; varying vec3 vTint; varying float vFade;
        void main() {
          ${fine || !PLATFORM.mobile ? '' : '{ if (ign(gl_FragCoord.xy) > vFade) discard; }'}`)
      .replace('#include <map_fragment>', /* glsl */ `
        vec3 treeN = normalize(vNormal);
        {
          vec4 leaf = texture2D(map, vMapUv, -0.6);
          vec2 px = fwidth(vMapUv) * ${PLATFORM.mobile ? '1024.0' : '2048.0'};
          // small and far away, leaves close up instead of thinning out
          leaf.a *= 1.0 + ${bare ? '0.05' : '0.16'} * max(0.0, log2(max(max(px.x, px.y), 1e-3)));
          // a card seen edge on is only a streak
          vec3 flat_ = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
          leaf.a *= smoothstep(0.16, 0.62, abs(dot(flat_, normalize(vViewPosition))));
          ${bare ? '' : `// every leaf is turned its own way, so some catch the light and some don't
          vec3 turn = texture2D(uNoise, vMapUv * 6.0 + vFol.yz * 3.7).rgb + texture2D(uNoise, vMapUv.yx * 2.7 - vFol.zy * 5.1).brg - 1.0;
          treeN = normalize(treeN + turn * ${fine ? '2.4' : '1.9'} * vFol.w);`}
          vec3 wood = texture2D(uBark, vBark / 1.2).rgb * vec3(${bare ? '1.25, 1.2, 1.15' : '0.95, 0.95, 0.9'});
          vec3 green = leaf.rgb * vec3(${g.map((v) => v.toFixed(3)).join(', ')});
          ${bare ? 'green = wood * 1.1 + leaf.rgb * 0.12;' : 'green *= mix(vec3(0.74, 0.79, 0.76), vec3(1.02, 0.86, 0.62), vFol.y);'}
          diffuseColor = vec4(mix(wood * dot(vTint, vec3(0.333)), green * (0.72 + 0.56 * vFol.z) * vTint, vFol.w) * vFol.x, mix(1.0, leaf.a, vFol.w));
          ${XMAS ? 'float fr = frost(inverseTransformDirection(treeN, viewMatrix), vWinP, vFol.w); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.85, 0.93) * (0.55 + 0.45 * vFol.x), fr);' : ''}
        }`)
      .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>\n${fine || PLATFORM.mobile ? '' : 'diffuseColor.a *= vFade;'}`)
      .replace('#include <normal_fragment_begin>', /* glsl */ `
        float faceDirection = gl_FrontFacing ? 1.0 : -1.0;
        vec3 normal = treeN * mix(faceDirection, 1.0, vFol.w);
        vec3 nonPerturbedNormal = normal;`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n${matt('vFol.w')}`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${bare ? '' : THROUGH('vFol.w')}`);
  };
  m.customProgramCacheKey = () => `${shadeKey(m)}|tree${kind}${fine}`;
  return m;
}
/** Leaves are lit as part of a round crown, so plenty face away from you: no sheen for those, or they go chalky. */
const matt = (leaf: string) => `material.specularF90 = mix(material.specularF90, 0.06, ${leaf});`;
/** Sun shining through the leaves from behind. */
const THROUGH = (leaf: string, self = false) => /* glsl */ `
  reflectedLight.indirectDiffuse *= 1.0 + 0.3 * (${leaf});
  #if NUM_DIR_LIGHTS > 0
    ${self ? 'reflectedLight.directDiffuse *= 0.42 + 0.5 * smoothstep(0.1, 0.95, dot(normal, directLight.direction));' : ''}
    reflectedLight.directDiffuse += directLight.color * material.diffuseColor * vec3(0.30, 0.34, 0.13) * (${leaf}) * (0.25 + 0.75 * max(0.0, dot(-normal, directLight.direction)));
  #endif`;

// ------------------------------------------------------------------ the photographs
const VIEWS = 8;
const FRAME = PLATFORM.mobile ? 128 : 256;
/** Half the width and the height of the picture frame round each kind, and how far below the ground it starts. */
export const frameOf = (k: number) => { const K = KINDS[k], w = K.r + K.sprig * 0.9 + 0.3, h = K.h + K.sprig * 0.8 + 0.6; return { w: Math.max(w, h / 2), h: Math.max(h, 2 * w), y: -0.5 }; };
let atlas: THREE.WebGLRenderTarget | null = null;

export function photographTrees(r: THREE.WebGLRenderer, shapes: THREE.BufferGeometry[]) {
  if (atlas) return;
  const bark = surf('bark');
  treeUniforms.uBark.value = bark?.map ?? null;
  const W = VIEWS * FRAME, H = KINDS.length * FRAME;
  const shot = new THREE.WebGLRenderTarget(W, H, { count: 2, samples: 4, generateMipmaps: false });
  atlas = new THREE.WebGLRenderTarget(W, H, { count: 2, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.DoubleSide, toneMapped: false,
    uniforms: { map: { value: sheet }, uBark: treeUniforms.uBark, uGreen: { value: new THREE.Vector3() }, uBare: { value: 0 }, uNoise: { value: noiseTex() } },
    vertexShader: /* glsl */ `
      in vec2 aBark; in vec4 aFol; out vec2 vUv, vB; out vec4 vF; out vec3 vN;
      void main() { vUv = uv; vB = aBark; vF = aFol; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D map, uBark, uNoise; uniform vec3 uGreen; uniform float uBare;
      in vec2 vUv, vB; in vec4 vF; in vec3 vN;
      layout(location = 0) out vec4 oC; layout(location = 1) out vec4 oN;
      void main() {
        vec4 leaf = texture(map, vUv);
        vec2 px = fwidth(vUv) * ${PLATFORM.mobile ? '1024.0' : '2048.0'};
        leaf.a *= 1.0 + mix(0.16, 0.05, uBare) * max(0.0, log2(max(max(px.x, px.y), 1e-3)));
        if (vF.w > 0.5 && leaf.a < 0.42) discard;
        vec3 wood = texture(uBark, vB / 1.2).rgb * mix(vec3(0.95, 0.95, 0.9), vec3(1.25, 1.2, 1.15), uBare);
        vec3 green = mix(leaf.rgb * uGreen * mix(vec3(0.74, 0.79, 0.76), vec3(1.02, 0.86, 0.62), vF.y), wood * 1.1 + leaf.rgb * 0.12, uBare);
        vec3 c = mix(wood, green * (0.72 + 0.56 * vF.z), vF.w) * vF.x;
        oC = vec4(sqrt(clamp(c * 1.6, 0.0, 1.0)), 1.0);
        vec3 n = normalize(vN);
        if (vF.w < 0.5 && !gl_FrontFacing) n = -n;
        vec3 turn = texture(uNoise, vUv * 6.0 + vF.yz * 3.7).rgb + texture(uNoise, vUv.yx * 2.7 - vF.zy * 5.1).brg - 1.0;
        n = normalize(n + turn * 1.9 * vF.w * (1.0 - uBare));
        oN = vec4(n * 0.5 + 0.5, vF.w);
      }`,
  });
  const was = { rt: r.getRenderTarget(), c: r.getClearColor(new THREE.Color()), a: r.getClearAlpha(), auto: r.autoClear };
  const scene = new THREE.Scene(), mesh = new THREE.Mesh(shapes[0], mat);
  mesh.frustumCulled = false;
  scene.add(mesh);
  r.autoClear = false;
  shot.scissorTest = true;
  KINDS.forEach((K, k) => {
    const bare = isBare(k), f = frameOf(k), cam = new THREE.OrthographicCamera(-f.w, f.w, f.h + f.y, f.y, 0.1, 200);
    mesh.geometry = shapes[k];
    mat.uniforms.uGreen.value.set(...K.green);
    mat.uniforms.uBare.value = bare ? 1 : 0;
    for (let v = 0; v < VIEWS; v++) {
      const a = (v / VIEWS) * Math.PI * 2;
      cam.position.set(Math.sin(a) * 60, 0, Math.cos(a) * 60);
      cam.lookAt(0, 0, 0);
      shot.viewport.set(v * FRAME, k * FRAME, FRAME, FRAME);
      shot.scissor.copy(shot.viewport);
      r.setRenderTarget(shot);
      // round the edges, the tree's own colour
      r.setClearColor(bare ? 0x9a938c : k >= EVERGREEN ? 0x6a7a55 : 0x7d8f55, 0);
      r.clear();
      r.render(scene, cam);
    }
  });
  // spread the colours outwards a little, so the edges don't pick up the background as they shrink
  const quad = new FullScreenQuad(new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, toneMapped: false, depthTest: false, depthWrite: false,
    uniforms: { a: { value: shot.textures[0] }, b: { value: shot.textures[1] }, px: { value: new THREE.Vector2(1 / W, 1 / H) } },
    vertexShader: 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform sampler2D a, b; uniform vec2 px; in vec2 vUv;
      layout(location = 0) out vec4 oC; layout(location = 1) out vec4 oN;
      void main() {
        vec4 c = texture(a, vUv), n = texture(b, vUv), cs = vec4(0.0), ns = vec4(0.0);
        for (int y = -3; y <= 3; y++) for (int x = -3; x <= 3; x++) {
          vec2 q = vUv + vec2(float(x), float(y)) * px * 1.5;
          float w = texture(a, q).a * exp(-float(x * x + y * y) * 0.12);
          cs += vec4(texture(a, q).rgb * w, w);
          ns += vec4(texture(b, q).rgb * w, w);
        }
        float k = smoothstep(0.0, 0.05, cs.a);
        oC = vec4(mix(c.rgb, cs.rgb / max(cs.a, 1e-4), k * (1.0 - c.a)), c.a);
        oN = vec4(mix(vec3(0.5, 0.75, 0.5), mix(ns.rgb / max(ns.a, 1e-4), n.rgb, c.a), k), n.a);
      }`,
  }));
  r.setRenderTarget(atlas);
  quad.render(r);
  (quad.material as THREE.Material).dispose();
  quad.dispose();
  shot.dispose();
  mat.dispose();
  r.setRenderTarget(was.rt);
  r.setClearColor(was.c, was.a);
  r.autoClear = was.auto;
  treeUniforms.uAtlasC.value = atlas.textures[0];
  treeUniforms.uAtlasN.value = atlas.textures[1];
}

let far: THREE.MeshStandardMaterial | null = null;
/** For the trees that are photographs. */
export function farTreeMaterial() {
  if (far) return far;
  const m = (far = new THREE.MeshStandardMaterial({ roughness: 0.85, alphaTest: 0.4, alphaToCoverage: !PLATFORM.mobile }));
  m.userData.win = 'dry';
  const dims = KINDS.map((_, k) => frameOf(k));
  const list = (f: (d: ReturnType<typeof frameOf>, k: number) => number) => `float[${dims.length}](${dims.map((d, k) => f(d, k).toFixed(3)).join(', ')})`;
  m.onBeforeCompile = (sh) => {
    shade(m, sh);
    Object.assign(sh.uniforms, treeUniforms);
    sh.vertexShader = sh.vertexShader
      .replace('void main() {', /* glsl */ `
        attribute vec4 iPos; attribute vec4 iVar;
        varying vec2 vQ; varying vec3 vView; varying vec4 vHow; varying vec3 vYaw;
        uniform vec3 uSwap;
        void main() {`)
      .replace('#include <begin_vertex>', /* glsl */ `
        int kind = int(iVar.y + 0.5);
        float W = ${list((d) => d.w)}[kind], Ht = ${list((d) => d.h)}[kind], Lo = ${list((d) => d.y)}[kind], R = ${list((_, k) => KINDS[k].r)}[kind];
        vec3 to = cameraPosition - iPos.xyz;
        float d = length(to.xz);
        vec2 f = to.xz / max(d, 1e-3);
        float seen = clamp(2.0 * (d - uSwap.y) / uSwap.z, 0.0, 1.0);
        // from above, lean back to face whoever's looking
        vec3 up = normalize(vec3(-f.x, 0.0, -f.y) * clamp(to.y / max(d, 1.0), 0.0, 0.5) + vec3(0.0, 1.0, 0.0));
        vec3 transformed = iPos.xyz + (vec3(f.y, 0.0, -f.x) * position.x * W + up * (position.y * Ht + Lo)) * iPos.w;
        if (seen <= 0.0) transformed = iPos.xyz;
        float a = (atan(f.x, f.y) - iVar.x) / 6.2831853 * ${VIEWS}.0;
        a = mod(a, ${VIEWS}.0);
        float a0 = floor(a);
        vView = vec3(a0, mod(a0 + 1.0, ${VIEWS}.0), smoothstep(0.25, 0.75, a - a0));
        vQ = vec2(position.x * 0.5 + 0.5, position.y);
        vHow = vec4(float(kind), seen, iVar.zw);
        vYaw = vec3(sin(iVar.x), cos(iVar.x), R * iPos.w);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `${NOISE}${FROST}
        uniform sampler2D uAtlasC, uAtlasN;
        varying vec2 vQ; varying vec3 vView; varying vec4 vHow; varying vec3 vYaw;
        void main() {
          ${PLATFORM.mobile ? '{ if (ign(gl_FragCoord.xy) > vHow.y) discard; }' : ''}`)
      .replace('#include <map_fragment>', /* glsl */ `
        vec2 cell = 1.0 / vec2(${VIEWS}.0, ${KINDS.length}.0), qq = clamp(vQ, 0.01, 0.99);
        vec2 q0 = (vec2(vView.x, vHow.x) + qq) * cell, q1 = (vec2(vView.y, vHow.x) + qq) * cell;
        vec4 tc = mix(texture2D(uAtlasC, q0), texture2D(uAtlasC, q1), vView.z);
        vec3 tn = mix(texture2D(uAtlasN, q0).rgb, texture2D(uAtlasN, q1).rgb, vView.z) * 2.0 - 1.0;
        vec2 px = fwidth(vQ) * ${FRAME}.0;
        tc.a *= 1.0 + 0.2 * max(0.0, log2(max(max(px.x, px.y), 1e-3)));
        tn = normalize(vec3(tn.x * vYaw.y + tn.z * vYaw.x, tn.y, tn.z * vYaw.y - tn.x * vYaw.x));
        diffuseColor = vec4(tc.rgb * tc.rgb / 1.6 * mix(vec3(0.86, 0.98, 0.95), vec3(1.22, 1.06, 0.78), vHow.z > 1.5 ? vHow.z - 2.0 : vHow.z) * (vHow.z > 1.5 ? vec3(${COPPER.map((v) => v.toFixed(2)).join(', ')}) : vec3(1.0)) * (0.72 + 0.56 * vHow.w), tc.a);
        // light it where the leaves are, not where the card is
        vec3 treeP = vWinP + tn * vYaw.z * vec3(0.8, 0.45, 0.8);
        ${XMAS ? 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.85, 0.93) * 0.8, frost(tn, treeP, 1.0));' : ''}
        #define vWinP treeP`)
      .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>\n${PLATFORM.mobile ? '' : 'diffuseColor.a *= vHow.y;'}`)
      .replace('#include <normal_fragment_begin>', /* glsl */ `
        float faceDirection = 1.0;
        vec3 normal = normalize((viewMatrix * vec4(tn, 0.0)).xyz);
        vec3 nonPerturbedNormal = normal;`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n${matt('1.0')}`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${XMAS ? '' : THROUGH('0.55', true)}`);
  };
  m.customProgramCacheKey = () => `${shadeKey(m)}|fartree`;
  return m;
}
