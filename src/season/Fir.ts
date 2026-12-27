import * as THREE from 'three';
import { ball, cyl, extrude, lathe, model, Parts, q } from '../art/Model';
import { color, M } from '../art/Materials';
import { PLATFORM, QUALITY } from '../core/Platform';
import { shade, shadeKey } from '../art/Shade';
import { rng } from '../art/Textures';
import { Bulb, FESTIVE, WARM } from './Bulbs';

/**
 * Christmas trees: a spruce, whorl upon whorl of boughs off a straight stem, each bough a run of
 * bristly twigs. The baubles hang from the boughs and the
 * lights are wound along them, so nothing floats.
 */
const FINE = QUALITY.detail >= 1;
export interface TreeOpts { h: number; seed?: number; trunk?: number; baubles?: boolean; lights?: boolean }

interface Bough { a: number; y: number; reach: number; rise: number; sag: number }
const widthOf = (h: number) => h * (h < 3 ? 0.31 : 0.285);
const sprigOf = (h: number) => Math.min(1.05, 0.12 + 0.15 * Math.sqrt(h) + h * 0.02) * (FINE ? 1 : 1.35);

function boughs(h: number, seed: number, trunk: number): Bough[] {
  const r = rng(seed * 31 + 5), out: Bough[] = [], R = widthOf(h), y0 = h * trunk, S = sprigOf(h);
  let y = y0, k = 0;
  while (y < h * 0.955) {
    const t = (y - y0) / (h - y0);
    const reach = R * Math.pow(1 - t, 0.86) * (t < 0.06 ? 0.93 : 1) + S * 0.1;
    const n = Math.max(4, Math.round((2 * Math.PI * reach) / (S * 0.78)));
    for (let i = 0; i < n; i++) {
      out.push({
        a: ((i + (k % 2) * 0.5 + (r() - 0.5) * 0.5) / n) * Math.PI * 2, y: y + (r() - 0.5) * S * 0.3,
        reach: reach * (0.88 + r() * 0.2), rise: THREE.MathUtils.lerp(-0.12, 0.75, t * t), sag: 0.28 * (1 - t * 0.8) + r() * 0.08,
      });
    }
    y += S * THREE.MathUtils.lerp(0.5, 0.34, t);
    k++;
  }
  return out;
}
/** A point `t` of the way along a bough: down with its own weight, then up again at the tip. */
function along(b: Bough, t: number, v = new THREE.Vector3()) {
  const d = b.reach * t;
  return v.set(Math.cos(b.a) * d, b.y + b.rise * d - b.sag * b.reach * (t * t * 1.25 - t * t * t * t * 0.45), Math.sin(b.a) * d);
}

// ------------------------------------------------------------------ twigs
const STRIPS = 4;
let twigs: THREE.DataTexture | null = null;
/** Four twigs, needles and all, one above another: base at the left, tip at the right, a quarter as wide as they're long. */
function twigSheet() {
  if (twigs) return twigs;
  const W = PLATFORM.mobile ? 512 : 1024, H = W / 4, k = W / 1024, c = document.createElement('canvas'), r = rng(77);
  c.width = W;
  c.height = H * STRIPS;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.lineCap = 'round';
  const needle = (x: number, y: number, a: number, l: number, v: number, w: number) => {
    const x2 = x + Math.cos(a) * l, y2 = y + Math.sin(a) * l, gr = g.createLinearGradient(x, y, x2, y2), warm = r() * 0.25;
    const at = (q_: number) => `rgb(${(52 + 34 * warm) * q_ | 0},${(98 + 10 * warm) * q_ | 0},${(66 - 26 * warm) * q_ | 0})`;
    gr.addColorStop(0, at(v * 0.55));
    gr.addColorStop(0.5, at(v));
    gr.addColorStop(1, at(v * 1.25));
    g.strokeStyle = gr;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a + 0.12) * l * 0.55, y + Math.sin(a + 0.12) * l * 0.55, x2, y2);
    g.stroke();
  };
  // one shoot: needles underneath, then the stalk, then the needles lying over it
  const shoot = (x: number, y: number, a: number, L: number, nl: number, v: number) => {
    const n = Math.round(L / (1.9 * k));
    for (const layer of [0, 1]) {
      for (let i = 0; i < n; i++) {
        const t = i / n, px = x + Math.cos(a) * L * t, py = y + Math.sin(a) * L * t, side = i % 2 ? 1 : -1;
        const lean = (layer ? 0.28 + r() * 0.55 : 0.75 + r() * 0.45) * (1 - 0.55 * t ** 3), l = nl * (0.8 + r() * 0.35) * (1 - 0.35 * t ** 4) * Math.min(1, 0.5 + t * 5);
        needle(px, py, a + side * lean, l, v * (layer ? 0.95 + r() * 0.45 : 0.42 + r() * 0.25), (layer ? 2.7 : 3.1) * k);
      }
      if (!layer) {
        g.strokeStyle = `rgb(${92 * v | 0},${66 * v | 0},${42 * v | 0})`;
        g.lineWidth = 5 * k;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(a) * L * 0.94, y + Math.sin(a) * L * 0.94);
        g.stroke();
      }
    }
  };
  for (let j = 0; j < STRIPS; j++) {
    const y = H * (j + 0.5), nl = 40 * k;
    g.save();
    g.beginPath();
    g.rect(0, H * j + 2, W, H - 4);
    g.clip();
    // side shoots first, shorter towards the tip, then the leader over them
    const m = 7 + (j % 2);
    for (let i = 0; i < m; i++) {
      const t = 0.1 + (0.72 * (i + r() * 0.35)) / m, side = (i + j) % 2 ? 1 : -1;
      shoot(W * t, y, side * (0.5 + r() * 0.16), Math.min(W * 0.21 * (1.12 - t * 0.62), (H * 0.5 - nl * 0.62) / Math.sin(0.55)), nl * 0.8, 0.74 + r() * 0.2);
    }
    shoot(2, y, (r() - 0.5) * 0.02, W * 0.955 - nl * 0.6, nl, 1);
    g.restore();
  }
  // green right out past the needles, so nothing dark creeps in as it shrinks
  const im = g.getImageData(0, 0, W, H * STRIPS).data, out = new Uint8Array(im.length), sum = [0, 0, 0, 0];
  for (let i = 0; i < im.length; i += 4) if (im[i + 3] > 200) { for (let q_ = 0; q_ < 3; q_++) sum[q_] += im[i + q_]; sum[3]++; }
  for (let i = 0; i < im.length; i += 4) {
    const al = im[i + 3] / 255;
    for (let q_ = 0; q_ < 3; q_++) out[i + q_] = al > 0.98 ? im[i + q_] : im[i + q_] * al + (sum[q_] / sum[3]) * (1 - al);
    out[i + 3] = im[i + 3];
  }
  const t = new THREE.DataTexture(out, W, H * STRIPS, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = PLATFORM.mobile ? 2 : 8;
  t.needsUpdate = true;
  return (twigs = t);
}

/** Twigs as geometry: narrow strips along each one, crossed, so there's always one facing you. */
class Twigs {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; col: number[] = []; ix: number[] = [];
  private x = new THREE.Vector3(); private f = new THREE.Vector3(); private p = new THREE.Vector3(); private n = new THREE.Vector3(); private e = new THREE.Vector3();
  constructor(private r: () => number) {}
  /** From `at` along unit `d` for `L`: `n` strips round it. `out` is the way the light sees it; `lit` how far out of the dark it is, base and tip.
   *  `snow` (0..1) is how much is lying on it: it rides along as a shift between red and blue. */
  add(at: THREE.Vector3, d: THREE.Vector3, L: number, n: number, out: THREE.Vector3, lit: [number, number], droop: number, wide = 0.27, bend = true, snow = 0.5) {
    const { r, x, f, p, e } = this, row = Math.floor(r() * STRIPS), W = L * wide, rows = bend ? 2 : 1;
    e.set(0, Math.abs(d.y) > 0.95 ? 0 : 1, Math.abs(d.y) > 0.95 ? 1 : 0);
    const a0 = r() * 0.7 - 0.35;
    for (let s = 0; s < n; s++) {
      // the first lies flat, the others stand up through it
      const an = a0 + (s / n) * Math.PI;
      x.crossVectors(d, e).normalize();
      f.crossVectors(x, d);
      x.multiplyScalar(Math.cos(an)).addScaledVector(f, Math.sin(an));
      const b = this.pos.length / 3, flip = (r() < 0.5 ? 1 : 0), tone = snow * (s ? 0.55 : 1);
      for (let j = 0; j <= rows; j++) {
        const t = j / rows, l = lit[0] + (lit[1] - lit[0]) * t;
        for (const k of [-0.5, 0.5]) {
          p.copy(at).addScaledVector(d, t * L).addScaledVector(x, k * W);
          p.y -= droop * L * t * t;
          this.pos.push(p.x, p.y, p.z);
          this.n.copy(out).addScaledVector(x, k * 1.1).normalize();
          this.nor.push(this.n.x, this.n.y, this.n.z);
          this.uv.push(0.004 + t * 0.99, (((row + s) % STRIPS) + (flip ? 0.5 - k * 0.97 : 0.5 + k * 0.97)) / STRIPS);
          this.col.push(l * (0.9 + tone * 0.2), l, l * (1.05 - tone * 0.25));
        }
      }
      for (let j = 0; j < rows; j++) { const a = b + j * 2; this.ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
  }
  build() {
    const g = new THREE.BufferGeometry(), f = (a: number[], k: number) => new THREE.Float32BufferAttribute(a, k);
    g.setAttribute('position', f(this.pos, 3));
    g.setAttribute('normal', f(this.nor, 3));
    g.setAttribute('uv', f(this.uv, 2));
    g.setAttribute('color', f(this.col, 3));
    g.setIndex(this.ix);
    g.computeBoundingSphere();
    return g;
  }
}

/** All the twigs on a tree: down both sides of every bough and along the top, longest in the middle, and one at the tip. */
function needleGeo(h: number, seed: number, trunk: number) {
  const r = rng(seed * 57 + 11), S = sprigOf(h), T = new Twigs(r), V = () => new THREE.Vector3();
  const base = V(), dir = V(), side = V(), up = V(), d = V(), out = V(), q0 = V(), Y = V().set(0, 1, 0), R = widthOf(h), n = 2;
  for (const b of boughs(h, seed, trunk)) {
    const drift = r() ** 1.6, L = b.reach, long = S * 0.74, from = Math.max(0.12, 1 - (S * 2.5) / L), m = Math.max(2, Math.round((L * (1 - from)) / (S * 0.2)));
    for (let i = 0; i <= m; i++) {
      const t = from + (1 - from) * (i / m), end = i === m;
      along(b, Math.min(t, 0.985), base);
      along(b, Math.min(1, t + 0.08), dir).sub(along(b, t - 0.05, q0)).normalize();
      side.crossVectors(dir, Y).normalize();
      up.crossVectors(side, dir).normalize();
      const o = t * t, l0 = 0.22 + 0.5 * o, l1 = 0.4 + 0.6 * o;
      out.set(base.x, 0, base.z).normalize().multiplyScalar(0.75).addScaledVector(Y, 0.62);
      for (const k of end ? [0] : [-1, 1, ...(i % 3 === 1 ? [2] : [])]) {
        const an = end ? (r() - 0.5) * 0.3 : 0.62 + r() * 0.4, lift = k === 2 ? 0.55 : 0.12 + (r() - 0.5) * 0.4;
        const len = Math.min(long * (end ? 0.95 : k === 2 ? 0.55 : (0.72 + 0.4 * r()) * (1.06 - 0.45 * (i / m))), L * 0.95);
        d.copy(dir).multiplyScalar(Math.cos(an)).addScaledVector(side, k === 2 ? (r() - 0.5) * 0.5 : k * Math.sin(an)).addScaledVector(up, lift).normalize();
        T.add(base, d, len, n, out, [l0 * (0.85 + 0.3 * r()), l1 * (0.85 + 0.3 * r())], k === 2 ? 0 : 0.16, 0.27, FINE && h > 3, Math.min(1, drift * (0.35 + 0.75 * o) + (k === 2 ? 0.2 : 0) + (r() - 0.5) * 0.3));
      }
    }
  }
  // the leader, straight up, and what's gathered round it
  out.set(0, 1, 0);
  const lead = Math.min(S * 0.85, R);
  T.add(q0.set(0, h * 0.99 - lead * 0.97, 0), Y, lead, 3, out, [0.8, 1], 0);
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4;
    T.add(q0.set(0, h - lead * (0.95 - i * 0.05), 0), d.set(Math.cos(a) * 0.75, 0.7, Math.sin(a) * 0.75).normalize(), lead * (0.62 - i * 0.04), n, out.set(Math.cos(a) * 0.6, 0.7, Math.sin(a) * 0.6), [0.55, 1], 0.05);
  }
  return T.build();
}

/** A rope of the same stuff along a path, `r` thick: twigs laid along it, splaying out all round. */
export function greenery(path: THREE.Vector3[], r: number, seed: number) {
  const rnd = rng(seed * 13 + 5), T = new Twigs(rnd), gap = r * (FINE ? 0.55 : 0.8), S = r * 2.7, at = (v: number) => 0.5 + 0.5 * Math.sin(v * 5.3 + seed) * Math.sin(v * 2.1 + seed * 3), V = () => new THREE.Vector3(), t = V(), a = V(), b = V(), d = V(), p = V(), o = V();
  let carry = 0, turn = 0, gone = 0;
  for (let i = 0; i < path.length - 1; i++) {
    t.subVectors(path[i + 1], path[i]);
    const L = t.length();
    if (L < 1e-5) continue;
    t.divideScalar(L);
    a.set(0, Math.abs(t.y) > 0.9 ? 0 : 1, Math.abs(t.y) > 0.9 ? 1 : 0).cross(t).normalize();
    b.crossVectors(t, a);
    let s = carry;
    for (; s < L; s += gap) for (let k = 0; k < 3; k++) {
      const an = (turn += 2.4 + rnd() * 0.5), z = S * (0.75 + rnd() * 0.45);
      o.copy(a).multiplyScalar(Math.cos(an)).addScaledVector(b, Math.sin(an));
      d.copy(t).multiplyScalar(rnd() < 0.2 ? -0.7 : 0.8).addScaledVector(o, 0.5 + rnd() * 0.55).normalize();
      p.copy(path[i]).addScaledVector(t, s).addScaledVector(d, -z * 0.12);
      const l = 0.82 + 0.18 * o.y;
      T.add(p, d, z, 1, V().copy(o).addScaledVector(V().set(0, 1, 0), 0.35), [0.4 * l, l], 0, 0.42, false, Math.max(0, o.y * 0.6 + 0.35) * at(gone + s));
    }
    carry = s - L;
    gone += L;
  }
  return T.build().toNonIndexed();
}

const mats: (THREE.MeshStandardMaterial | undefined)[] = [];
/** Needles. `lit`: the wee bulbs wound through them light them up from close by. */
export function needleMat(lit: boolean) {
  const had = mats[+lit];
  if (had) return had;
  const m = new THREE.MeshStandardMaterial({ map: twigSheet(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8, vertexColors: true, alphaToCoverage: !PLATFORM.mobile });
  m.userData.win = 'dry';
  m.userData.vc = m.userData.both = true;
  m.onBeforeCompile = (sh) => {
    shade(m, sh);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_fragment>', /* glsl */ `
        vec4 leaf = texture2D(map, vMapUv);
        {
          vec2 px = fwidth(vMapUv) * ${PLATFORM.mobile ? '512.0' : '1024.0'};
          leaf.a *= 1.0 + 0.45 * max(0.0, log2(max(max(px.x, px.y), 1e-3)));
          diffuseColor = leaf;
        }`)
      .replace('#include <color_fragment>', /* glsl */ `
        diffuseColor.rgb *= vColor.rgb;
        float open = clamp(vColor.g, 0.0, 1.0);
        {
          // snow lies along the tops of the boughs, thickest out at the ends: clots of it, broken up by the needles
          float k = texture2D(uNoise, vMapUv * vec2(1.1, 2.1) + vColor.rb * 3.0).r;
          float k2 = texture2D(uNoise, vMapUv * vec2(7.0, 15.0) + vColor.br * 5.0).g;
          float mid = 1.0 - abs(fract(vMapUv.y * ${STRIPS}.0) - 0.5) * 2.0;
          float lying = clamp((vColor.r / max(vColor.g, 0.02) - 0.9) * 5.0, 0.0, 1.0);
          float fr = smoothstep(0.5, 0.66, k * 0.5 + k2 * 0.2 + mid * 0.22 + lying * 0.62 - 0.385);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.85, 0.93) * (0.3 + 0.7 * open), fr * 0.85);
        }`)
      .replace('#include <emissivemap_fragment>', lit ? /* glsl */ `
        {
          float g = texture2D(uNoise, vMapUv * vec2(1.7, 3.0) + vColor.br * 7.0).r;
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.62, 0.28) * (0.25 + 2.4 * smoothstep(0.5, 0.8, g)) * (0.3 + 0.7 * open);
        }` : '')
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularF90 = 0.08;');
  };
  m.customProgramCacheKey = () => `${shadeKey(m)}|fir${lit}`;
  return (mats[+lit] = m);
}

const RED = 0xb3121c, GOLD = 0xe2b23c;
const SETS = [[RED, GOLD, RED, 0xd8dde6], [GOLD, RED, 0x1f6b45, GOLD], [0xd8dde6, 0x2456c4, 0xd8dde6, 0x7fb4e6], [RED, 0x1f6b45, GOLD, 0x7a2a86]];

/** A Christmas tree standing on y = 0 (its lights are separate, see below). */
export function spruce(h: number, seed: number, trunk: number, dressed: boolean) {
  return model(`spruce|${h}|${seed}|${trunk}|${dressed}`, () => {
    const p = new Parts(), R = widthOf(h), y0 = h * trunk;
    p.add(cyl(h * 0.003, h < 3 ? 0.032 : h * 0.017, h * 0.97, q(9, 5)), color(0x3a281a, 0.95), [0, h * 0.485, 0]);
    // the dark of the inside
    p.add(lathe([[0.0001, y0 + R * 0.2], [R * 0.36, y0 + R * 0.1], [R * 0.2, y0 + (h - y0) * 0.3], [R * 0.06, y0 + (h - y0) * 0.62], [0.0001, h * 0.8]], q(12, 7), { cap: 'none' }), color(0x0b1a11, 1));
    if (dressed) {
      const r = rng(seed + 7), cols = SETS[seed % SETS.length], s = Math.min(0.17, 0.026 + h * 0.0105), cap = color(0xc9a24a, 0.3, 0.8);
      const all = boughs(h, seed, trunk), n = Math.round((FINE ? 26 : 12) + h * (FINE ? 9 : 3)), v = new THREE.Vector3();
      for (let i = 0; i < n; i++) {
        const b = all[Math.floor(((i + r() * 0.9) / n) ** 1.05 * all.length)] ?? all[0], k = s * (0.8 + r() * 0.45);
        along(b, 0.93 + r() * 0.12, v);
        v.y -= k * 1.7;
        p.add(ball(k, FINE ? 14 : 7), color(cols[i % 4], i % 3 ? 0.12 : 0.5, i % 3 ? 0.7 : 0.35), [v.x, v.y, v.z]);
        if (FINE) p.add(cyl(k * 0.22, k * 0.22, k * 0.24, 6), cap, [v.x, v.y + k * 1.05, v.z]);
      }
      // the star
      const S = 0.07 + h * 0.03, out: [number, number][] = [];
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + Math.PI / 2, rr = i % 2 ? S * 0.42 : S;
        out.push([Math.cos(a) * rr, Math.sin(a) * rr]);
      }
      p.add(extrude(out, S * 0.26, S * 0.08), M.emissive(0xffc95a, 1.7), [0, h + S * 0.75, 0]);
    }
    const g = p.build();
    const m = new THREE.Mesh(needleGeo(h, seed, trunk), needleMat(dressed));
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    return g;
  });
}

/** Strings of lights, wound out along one bough and in along the next. */
export function spruceLights(h: number, seed: number, trunk: number): Bulb[] {
  const out: Bulb[] = [], r = rng(seed + 91), all = boughs(h, seed, trunk), warm = seed % 2 === 0 || h > 8;
  const gap = (FINE ? 0.19 : 0.34) * (0.55 + h * 0.075), v = new THREE.Vector3();
  let i = 0, carry = 0;
  for (const b of all) {
    // only the outer part shows
    for (let d = b.reach * 0.55 + carry; d < b.reach * 0.97; d += gap) {
      along(b, d / b.reach, v);
      const s = (r() - 0.5) * 0.16 * sprigOf(h);
      out.push({
        p: new THREE.Vector3(v.x - Math.sin(b.a) * s, v.y + 0.03 + 0.05 * sprigOf(h), v.z + Math.cos(b.a) * s),
        hex: warm ? (i % 9 ? WARM[0] : 0xfff0d0) : FESTIVE[i % 5], size: 0.1 + h * 0.008, speed: i % 4 ? 0 : 0.25 + (i % 7) * 0.05, phase: (i * 0.618) % 1,
      });
      i++;
    }
    carry = r() * gap;
  }
  out.push({ p: new THREE.Vector3(0, h + 0.1 + h * 0.03, 0), hex: 0xffd77a, size: 0.28 + h * 0.06, speed: 0, phase: 0 });
  return out;
}
