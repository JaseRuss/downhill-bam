import * as THREE from 'three';
import { unzlibSync } from 'three/examples/jsm/libs/fflate.module.js';
import { PLATFORM } from '../core/Platform';
import { XMAS } from '../season/Season';
import { shade, shadeKey } from '../art/Shade';
import { surf } from '../art/Surfaces';
import { COURSE, MARKS, S_MAX, S_MIN, SEA_S0, SEA_Y, edgeL, edgeR, flat, toRoad } from './Road';

/**
 * The real Edinburgh the streets run through: the castle's rock, the valley the gardens lie in, the
 * Mound, Calton Hill, Arthur's Seat and the hills beyond. The ground comes from laser scans and the
 * parks, paths and trees from the map, bent offline to fit the game's shortened streets (tools/land).
 */
export interface Land {
  n: number; step: number; x0: number; z0: number;
  h: Float32Array;
  sea: number;
  rings: [number, number]; rad: number[]; mid: [number, number]; ring: Float32Array;
  /** z, x of each; how tall it really is in eighths of a metre, odd if it keeps its needles. */
  trees: Float32Array; tall: Uint8Array;
  cover: THREE.Texture | null;
  /** The coast's been cut back to the end of the road. */
  bay?: boolean;
}
const lands = new Map<string, Land>();

function words(b: Uint8Array) {
  // low bytes, then high bytes
  const n = b.length / 2, o = new Int16Array(n);
  for (let i = 0; i < n; i++) o[i] = b[i] | (b[i + n] << 8);
  return o;
}

async function fetchLand(name: string) {
  const base = `${import.meta.env.BASE_URL}land/`;
  const [bin, img] = await Promise.all([
    fetch(`${base}${name}.land`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${r.status}`)))),
    fetch(`${base}${name}_cover.webp`).then((r) => r.blob()).then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })),
  ]);
  const raw = unzlibSync(new Uint8Array(bin)), hl = new DataView(raw.buffer, raw.byteOffset).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + hl)));
  const part: Record<string, Uint8Array> = {};
  let at = 4 + hl;
  for (const [k, len] of head.parts as [string, number][]) {
    part[k] = raw.subarray(at, at + len);
    at += len;
  }
  const n: number = head.n, dh = words(part.h), h = new Float32Array(n * n);
  let row = 0;
  for (let i = 0; i < n; i++) {
    row += dh[i * n];
    let v = row;
    for (let j = 0; j < n; j++) {
      if (j) v += dh[i * n + j];
      h[i * n + j] = v * 0.02;
    }
  }
  const cover = new THREE.Texture(img);
  cover.flipY = false;
  cover.generateMipmaps = true;
  cover.minFilter = THREE.LinearMipmapLinearFilter;
  cover.anisotropy = PLATFORM.mobile ? 2 : 8;
  cover.needsUpdate = true;
  lands.set(name, {
    n, step: head.step, x0: head.x0, z0: head.z0, h, sea: head.sea, rings: head.rings, rad: head.rad, mid: head.mid,
    ring: Float32Array.from(words(part.ring), (v) => v * 0.05), trees: Float32Array.from(words(part.tree), (v) => v * 0.05), tall: part.tall, cover,
  });
}

let ready: Promise<void> | null = null;
export function loadLand() {
  return (ready ??= Promise.all(['royalmile', 'diversion'].map((n) => fetchLand(n).catch((e) => console.warn('land', n, e)))).then(() => {}));
}
export const land = () => {
  const L = lands.get(COURSE) ?? null;
  if (L && !L.bay && COURSE === 'diversion' && S_MAX >= MARKS.end) bay(L);
  return L;
};

/**
 * Starbank Road really runs on along the shore to Granton. Here it stops at a slipway, so the coast
 * turns away to the left of it: open water ahead, a bluff to one side, and the sea right up to the
 * foot of the wall.
 */
function bay(L: Land) {
  L.bay = true;
  const e = flat(MARKS.end, 0), b = flat(MARKS.end - 2, 0), dx = (e.x - b.x) / 2, dz = (e.z - b.z) / 2, hl = edgeL(MARKS.end) + 2.2;
  /** How far inland a spot is of the new coast. */
  const inland = (x: number, z: number) => {
    const X = x - e.x, Z = z - e.z, a = X * dx + Z * dz, u = X * -dz + Z * dx;
    if (a > 700) return 99;
    if (a > 0) return (-hl - 0.52 * a - 4 * Math.sin(a * 0.055) - 2.2 * Math.sin(a * 0.143 + 1) - u) * 0.87;
    if (a < -170 || u < 0 || u > 700) return 99;
    const r = toRoad(x, z);
    return r.s < SEA_S0 + 2 || r.s > MARKS.end ? (a > -20 ? -1 : 99) : edgeR(r.s) + 0.9 - r.u;
  };
  const floor = SEA_Y - 3, lower = (h: number, x: number, z: number) => {
    const d = inland(x, z);
    return d > 40 ? h : Math.min(h, d <= 0 ? floor : floor + d * 1.75);
  };
  for (let i = 0; i < L.n; i++) for (let j = 0; j < L.n; j++) {
    const x = L.x0 + j * L.step, z = L.z0 + i * L.step;
    if (Math.abs(x - e.x) < 900 && Math.abs(z - e.z) < 900 && L.h[i * L.n + j] > floor) L.h[i * L.n + j] = lower(L.h[i * L.n + j], x, z);
  }
  const [R, A] = L.rings;
  for (let r = 0; r < R; r++) for (let a = 0; a < A; a++) {
    const t = (a / A) * Math.PI * 2, z = L.mid[0] + Math.cos(t) * L.rad[r], x = L.mid[1] + Math.sin(t) * L.rad[r];
    if (Math.abs(x - e.x) < 900 && Math.abs(z - e.z) < 900) L.ring[r * A + a] = lower(L.ring[r * A + a], x, z);
  }
}

/** Height of the natural ground at a spot (well below the road itself, wherever there is one). */
export function landAt(x: number, z: number) {
  const L = land();
  if (!L) return 0;
  const u = Math.max(0, Math.min(L.n - 1.001, (x - L.x0) / L.step)), v = Math.max(0, Math.min(L.n - 1.001, (z - L.z0) / L.step));
  const j = Math.floor(u), i = Math.floor(v), a = u - j, b = v - i, k = i * L.n + j;
  return (L.h[k] * (1 - a) + L.h[k + 1] * a) * (1 - b) + (L.h[k + L.n] * (1 - a) + L.h[k + L.n + 1] * a) * b;
}

// ------------------------------------------------------------------ the ground
/** Metres from each coarse cell to the street, so detail can be spent where it's seen from close by. */
function nearness(L: Land) {
  const q = 4, m = Math.floor((L.n - 1) / q) + 1, d = new Float32Array(m * m).fill(1e9), pts: [number, number][] = [];
  const p = new THREE.Vector3();
  for (let s = S_MIN; s <= S_MAX; s += 8) {
    flat(s, 0, p);
    pts.push([p.x, p.z]);
  }
  for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) {
    const x = L.x0 + j * q * L.step, z = L.z0 + i * q * L.step;
    let b = 1e9;
    for (const [a, c] of pts) b = Math.min(b, (a - x) ** 2 + (c - z) ** 2);
    d[i * m + j] = Math.sqrt(b);
  }
  return (i: number, j: number) => d[Math.min(m - 1, Math.round(i / q)) * m + Math.min(m - 1, Math.round(j / q))];
}

/** Split right-angled triangles in half wherever the ground bends more than can be got away with there. */
function triangles(L: Land) {
  const n = L.n, t = n - 1, h = L.h, err = new Float32Array(n * n), near = nearness(L);
  const slack = (i: number, j: number) => (PLATFORM.mobile ? 0.1 : 0.05) + near(i, j) * (PLATFORM.mobile ? 0.008 : 0.004);
  const parents = t * t * 2 - 2, last = parents - t * t;
  for (let k = parents - 1; k >= 0; k--) {
    let id = k + 2, ax = 0, ay = 0, bx = 0, by = 0, cx = 0, cy = 0;
    if (id & 1) bx = by = cx = t;
    else ax = ay = cy = t;
    while ((id >>= 1) > 1) {
      const mx = (ax + bx) >> 1, my = (ay + by) >> 1;
      if (id & 1) { bx = ax; by = ay; ax = cx; ay = cy; } else { ax = bx; ay = by; bx = cx; by = cy; }
      cx = mx;
      cy = my;
    }
    const mx = (ax + bx) >> 1, my = (ay + by) >> 1, mi = my * n + mx;
    err[mi] = Math.max(err[mi], Math.abs((h[ay * n + ax] + h[by * n + bx]) / 2 - h[mi]) / slack(my, mx));
    if (k < last) {
      const l = ((ay + cy) >> 1) * n + ((ax + cx) >> 1), r = ((by + cy) >> 1) * n + ((bx + cx) >> 1);
      err[mi] = Math.max(err[mi], err[l], err[r]);
    }
  }
  const out: number[] = [];
  const go = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => {
    const mx = (ax + bx) >> 1, my = (ay + by) >> 1;
    if (Math.abs(ax - cx) + Math.abs(ay - cy) > 1 && err[my * n + mx] > 1) {
      go(cx, cy, ax, ay, mx, my);
      go(bx, by, cx, cy, mx, my);
    } else out.push(ay * n + ax, by * n + bx, cy * n + cx);
  };
  go(0, 0, t, t, t, 0);
  go(t, t, 0, 0, 0, t);
  return out;
}

const coverUniforms = { uCover: { value: null as THREE.Texture | null }, uCoverBox: { value: new THREE.Vector4() }, uTurf: { value: null as THREE.Texture | null }, uTurfN: { value: null as THREE.Texture | null }, uCrag: { value: null as THREE.Texture | null }, uCragN: { value: null as THREE.Texture | null }, uLandN: { value: null as THREE.Texture | null }, uPave: { value: null as THREE.Texture | null }, uLandBox: { value: new THREE.Vector4() } };

const LAND_PARS = /* glsl */ `
uniform sampler2D uCover, uTurf, uTurfN, uCrag, uCragN, uLandN, uPave;
uniform vec4 uCoverBox, uLandBox;
#ifdef CRAG
  varying float vNook;
#endif
vec3 landN;
float landR;
`;
const LAND = /* glsl */ `
{
  vec3 gn = normalize(inverseTransformDirection(normalize(vNormal), viewMatrix));
  vec2 lp = vWinP.xz;
  float dist = length(vViewPosition);
  vec4 n1 = texture2D(uNoise, lp * 0.0061), n2 = texture2D(uNoise, mat2(0.8, 0.6, -0.6, 0.8) * lp * 0.031), n3 = texture2D(uNoise, lp * 0.17);
  #ifdef HORIZON
    // fields, woods and heather, miles away
    vec4 f1 = texture2D(uNoise, lp * 0.0016), f2 = texture2D(uNoise, mat2(0.8, 0.6, -0.6, 0.8) * lp * 0.0061);
    vec3 far = mix(vec3(0.085, 0.108, 0.038), vec3(0.150, 0.142, 0.068), smoothstep(0.45, 0.6, f2.r));
    far = mix(far, vec3(0.026, 0.044, 0.020), smoothstep(0.55, 0.62, f1.b * 0.5 + f2.g * 0.5));
    // rough grazing and heather higher up, scree and crag where it's steep, and the odd cloud's shadow over all of it
    vec3 moor = mix(vec3(0.072, 0.080, 0.036), vec3(0.070, 0.050, 0.042), smoothstep(0.44, 0.6, f2.b * 0.6 + f1.g * 0.4));
    far = mix(far, moor, smoothstep(45.0, 105.0, vWinP.y + f2.r * 40.0));
    far = mix(far, vec3(0.062, 0.058, 0.052) * (0.7 + 0.7 * f2.a), smoothstep(0.80, 0.64, gn.y + (f2.g - 0.5) * 0.14));
    far *= 0.62 + 0.62 * smoothstep(0.36, 0.56, f1.r);
    diffuseColor.rgb = far;
    landN = gn;
    landR = 0.95;
  #else
  #ifndef CRAG
    // how the ground really lies here, however few triangles it's drawn with
    vec2 ln = texture2D(uLandN, (lp - uLandBox.xy) * uLandBox.zw).xy * 2.0 - 1.0;
    gn = normalize(vec3(ln.x, sqrt(max(0.02, 1.0 - dot(ln, ln))), ln.y));
  #endif
  vec3 cov = texture2D(uCover, (lp - uCoverBox.xy) * uCoverBox.zw + (n3.rg - 0.5) * 0.0012).rgb;
  vec2 g1 = lp / 2.4, g2 = mat2(0.6, 0.8, -0.8, 0.6) * lp / 6.1;
  vec3 turf = mix(texture2D(uTurf, g1).rgb, texture2D(uTurf, g2).rgb, 0.35 + 0.3 * smoothstep(20.0, 90.0, dist));
  vec3 tn = texture2D(uTurfN, g1).rgb;
  // lusher here, thinner there, and yellower where it dries out on the banks
  float lush = (n1.r - 0.5) * 0.9 + (n2.r - 0.5) * 0.8;
  vec3 grass = turf * (1.0 + lush * 0.38) * mix(vec3(1.22, 1.06, 0.92), vec3(0.88, 1.0, 0.94), smoothstep(-0.35, 0.35, lush + (gn.y - 0.9) * 2.0));
  grass = mix(grass, vec3(0.20, 0.165, 0.085) * (0.7 + 0.6 * n3.r), 0.35 * smoothstep(0.62, 0.78, n2.b * 0.6 + n1.g * 0.4));
  // under the trees and bushes: leaf mould, ivy, bare earth
  vec3 floorC = mix(vec3(0.050, 0.044, 0.026), vec3(0.036, 0.058, 0.020), smoothstep(0.42, 0.62, n2.g)) * (0.6 + 0.9 * n3.r);
  grass = mix(grass, floorC, cov.g * 0.85);
  // tarmac, swept and unswept
  vec3 tar = (texture2D(uPave, lp / 2.56).rgb * 0.55 + texture2D(uPave, mat2(0.8, 0.6, -0.6, 0.8) * lp / 7.3).rgb * 0.45) / 0.104;
  vec3 town = vec3(0.112, 0.108, 0.101) * tar * (0.70 + 0.6 * n2.r);
  float soft = 0.045 + 0.0009 * dist, green = smoothstep(0.5 - soft, 0.5 + soft, cov.r + (n3.b - 0.5) * 0.13);
  float path = smoothstep(0.5 - soft, 0.5 + soft, cov.b + (n3.r - 0.5) * 0.05);
  // the turf's worn, and the soil shows, where the two meet
  grass = mix(grass, vec3(0.088, 0.070, 0.044) * (0.6 + 0.8 * n3.r), 0.75 * smoothstep(0.16, 0.0, abs(cov.b - 0.40 + (n3.g - 0.5) * 0.16)) + 0.5 * smoothstep(0.20, 0.0, cov.r - 0.52 + (n3.g - 0.5) * 0.2));
  diffuseColor.rgb = mix(town, grass, green);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.150, 0.142, 0.130) * tar * (0.86 + 0.28 * n2.g), path);
  green *= 1.0 - path;
  vec3 t2 = vec3(tn.xy * 2.0 - 1.0, 0.0);
  float fine = 1.0 - smoothstep(12.0, 60.0, dist);
  landN = gn + vec3(t2.x, 0.0, -t2.y) * 0.8 * green * fine;
  // lumps you'd feel underfoot
  landN += vec3(n3.g - 0.5, 0.0, n3.b - 0.5) * (0.35 * green + 0.06);
  landR = mix(0.92, 0.88, green);

  // bare rock where it's too steep for anything else
  #ifdef CRAG
    float steep = smoothstep(0.90, 0.74, gn.y + (n2.r - 0.5) * 0.24 + (n3.r - 0.5) * 0.16);
  #else
    float steep = smoothstep(0.80, 0.66, gn.y + (n2.r - 0.5) * 0.22 + (n3.r - 0.5) * 0.10);
  #endif
  if (steep > 0.004) {
    #ifdef CRAG
      // broken faces are flat: take the face's own direction, not the smoothed one, until it's too far off to tell
      vec3 fn = normalize(cross(dFdx(vWinP), dFdy(vWinP)));
      fn *= sign(dot(fn, gn));
      gn = normalize(mix(gn, fn, 0.62 * (1.0 - smoothstep(110.0, 240.0, dist))));
    #endif
    vec3 w = pow(abs(gn), vec3(5.0));
    w /= w.x + w.y + w.z;
    vec3 rp = vec3(vWinP.x, vWinP.y + vWinP.z * 0.10 + vWinP.x * 0.05, vWinP.z) / 9.0;
    vec3 rock = texture2D(uCrag, rp.zy).rgb * w.x + texture2D(uCrag, rp.xz).rgb * w.y + texture2D(uCrag, rp.xy + 0.37).rgb * w.z;
    vec2 a = texture2D(uCragN, rp.zy).xy * 2.0 - 1.0, b = texture2D(uCragN, rp.xz).xy * 2.0 - 1.0, c = texture2D(uCragN, rp.xy + 0.37).xy * 2.0 - 1.0;
    vec3 rn = gn + (vec3(0.0, a.y, a.x) * w.x + vec3(b.x, 0.0, -b.y) * w.y + vec3(c.x, c.y, 0.0) * w.z) * 0.9;
    ${PLATFORM.mobile ? '' : /* glsl */ `
    {
      // and the same again four times the size, turned: the shape of the cliff itself
      vec2 sw = w.xz / max(1e-3, w.x + w.z);
      mat2 tn2 = mat2(0.94, 0.34, -0.34, 0.94);
      vec2 q1 = tn2 * rp.zy / 4.3 + 0.21, q2 = tn2 * rp.xy / 4.3 + 0.66;
      vec3 rock2 = texture2D(uCrag, q1).rgb * sw.x + texture2D(uCrag, q2).rgb * sw.y;
      vec2 a2 = (texture2D(uCragN, q1).xy * 2.0 - 1.0) * tn2, c2 = (texture2D(uCragN, q2).xy * 2.0 - 1.0) * tn2;
      rn += (vec3(0.0, a2.y, a2.x) * sw.x + vec3(c2.x, c2.y, 0.0) * sw.y) * 1.05 * (1.0 - w.y);
      rock *= mix(vec3(1.0), clamp(rock2 / vec3(0.056, 0.052, 0.045), 0.12, 2.6), 0.8 * (1.0 - w.y));
    }`}
    // paler where the weather's got at it, rust running down from the seeps
    vec4 k1 = texture2D(uNoise, vec2((vWinP.x + vWinP.z) * 0.021, vWinP.y * 0.013)), k2 = texture2D(uNoise, vec2((vWinP.x - vWinP.z) * 0.11, vWinP.y * 0.031));
    rock *= 1.05 + 1.1 * smoothstep(0.42, 0.68, k1.r);
    rock = mix(rock, rock * vec3(1.55, 1.16, 0.74), smoothstep(0.55, 0.75, k1.g * 0.7 + k2.b * 0.3) * 0.6);
    // tufts wherever there's a ledge to hold them
    vec3 ln_ = normalize(rn);
    float ledge = smoothstep(0.46, 0.74, ln_.y + (n3.g - 0.5) * 0.35) * smoothstep(0.40, 0.58, k2.g * 0.45 + n2.r * 0.55);
    rock = mix(rock, mix(vec3(0.085, 0.100, 0.030), vec3(0.165, 0.150, 0.070), n3.b) * (0.55 + 0.9 * n3.r), ledge * 0.85);
    #ifdef CRAG
      rock *= mix(0.50, 1.18, vNook);
    #endif
    diffuseColor.rgb = mix(diffuseColor.rgb, rock, steep);
    landN = mix(landN, rn, steep);
    landR = mix(landR, mix(0.72, 0.9, ledge), steep);
  }
  #ifdef CRAG
    diffuseColor.rgb *= mix(0.62, 1.08, vNook);
  #endif
  #endif
  landN = normalize(landN);
  ${XMAS ? /* glsl */ `
  {
    vec4 s1 = texture2D(uNoise, lp * 0.047 + vWinP.y * 0.02), s2 = texture2D(uNoise, mat2(0.8, 0.6, -0.6, 0.8) * lp * 0.29 + vWinP.y * 0.05);
    float lie = (s1.r - 0.5) * 0.30 + (s2.r - 0.5) * 0.34;
    #ifdef HORIZON
      float deep = smoothstep(0.55, 0.78, gn.y + lie * 0.6) * (1.0 - 0.72 * smoothstep(0.56, 0.64, texture2D(uNoise, lp * 0.0016).b * 0.5 + texture2D(uNoise, mat2(0.8, 0.6, -0.6, 0.8) * lp * 0.0061).g * 0.5));
    #else
      float deep = smoothstep(0.60, 0.80, mix(gn.y, landN.y, 0.6) + lie);
      // thin under the trees, trodden along the paths, and the longer grass comes through
      deep *= 1.0 - 0.55 * cov.g * smoothstep(0.35, 0.7, s2.g) - 0.45 * path * smoothstep(0.4, 0.62, s1.g * 0.5 + s2.b * 0.5);
      deep *= 1.0 - 0.55 * green * smoothstep(0.13, 0.26, dot(turf, vec3(0.333)) + (s2.b - 0.5) * 0.16) * (1.0 - smoothstep(20.0, 70.0, dist));
    #endif
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.84, 0.885, 0.95), deep);
    landN = normalize(mix(landN, gn + vec3(s2.g - 0.5, 0.0, s2.b - 0.5) * 0.35 + vec3(s1.g - 0.5, 0.0, s1.b - 0.5) * 0.4, deep));
    landR = mix(landR, 0.88, deep);
  }` : ''}
}
`;

let mats: { near: THREE.MeshStandardMaterial; crag: THREE.MeshStandardMaterial; far: THREE.MeshStandardMaterial } | null = null;
export function landMaterials() {
  if (mats) return mats;
  const make = (kind: '' | 'CRAG' | 'HORIZON') => {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0 });
    m.userData.win = 'dry';
    m.onBeforeCompile = (sh) => {
      shade(m, sh);
      Object.assign(sh.uniforms, coverUniforms);
      if (kind === 'CRAG') sh.vertexShader = sh.vertexShader.replace('void main() {', 'attribute float aNook; varying float vNook; void main() { vNook = aNook;');
      sh.fragmentShader = (kind ? `#define ${kind}\n` : '') + sh.fragmentShader
        .replace('uniform sampler2D uGiA;', `uniform sampler2D uGiA;\n${LAND_PARS}`)
        .replace('#include <map_fragment>', LAND)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = landR;')
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(landN, 0.0)).xyz);');
    };
    m.customProgramCacheKey = () => `${shadeKey(m)}|land${kind}`;
    return m;
  };
  return (mats = { near: make(''), crag: make('CRAG'), far: make('HORIZON') });
}

/** Lay the ground out to the horizon. */
export function buildCountry(scene: THREE.Scene) {
  const L = land();
  if (!L) return null;
  coverUniforms.uCover.value = L.cover;
  const wide = 1024 * 1.5;
  coverUniforms.uCoverBox.value.set(L.x0, L.z0, 1 / wide, 1 / wide);
  const T = surf('turf'), C = surf('crag');
  coverUniforms.uPave.value = surf('asphalt')?.map ?? null;
  if (T && C) {
    coverUniforms.uTurf.value = T.map;
    coverUniforms.uTurfN.value = T.nr;
    coverUniforms.uCrag.value = C.map;
    coverUniforms.uCragN.value = C.nr;
  }
  layNormals(L);
  const { near, crag, far } = landMaterials();
  const group = new THREE.Group(), n = L.n, h = L.h, idx = triangles(L), CELL = 48;
  const cells = new Map<number, number[]>();
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    const j = ((a % n) + (b % n) + (c % n)) / 3, i = (Math.floor(a / n) + Math.floor(b / n) + Math.floor(c / n)) / 3;
    const k = Math.floor(i / CELL) * 64 + Math.floor(j / CELL);
    let l = cells.get(k);
    if (!l) cells.set(k, (l = []));
    l.push(a, b, c);
  }
  const at = (i: number, j: number) => h[Math.max(0, Math.min(n - 1, i)) * n + Math.max(0, Math.min(n - 1, j))];
  for (const l of cells.values()) {
    const map = new Map<number, number>(), pos: number[] = [], nor: number[] = [], ix: number[] = [];
    for (let t = 0; t < l.length; t++) {
      const v = l[t];
      let q = map.get(v);
      if (q === undefined) {
        map.set(v, (q = pos.length / 3));
        const i = Math.floor(v / n), j = v % n;
        pos.push(L.x0 + j * L.step, h[v], L.z0 + i * L.step);
        const gx = (at(i, j + 1) - at(i, j - 1)) / (2 * L.step), gz = (at(i + 1, j) - at(i - 1, j)) / (2 * L.step), k = 1 / Math.hypot(gx, 1, gz);
        nor.push(-gx * k, k, -gz * k);
      }
      ix.push(q);
    }
    // the way round that faces up
    for (let t = 0; t < ix.length; t += 3) {
      const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3;
      if ((pos[b + 2] - pos[a + 2]) * (pos[c] - pos[a]) - (pos[b] - pos[a]) * (pos[c + 2] - pos[a + 2]) < 0) [ix[t + 1], ix[t + 2]] = [ix[t + 2], ix[t + 1]];
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setIndex(ix);
    const m = new THREE.Mesh(g, near);
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    m.userData.land = true;
    group.add(m);
  }
  group.add(horizon(L, far));
  for (const m of crags(L, crag)) group.add(m);
  scene.add(group);
  return group;
}

/** Which way every bit of the ground faces, as a picture. */
function layNormals(L: Land) {
  const n = L.n, px = new Uint8Array(n * n * 4), at = (i: number, j: number) => L.h[Math.max(0, Math.min(n - 1, i)) * n + Math.max(0, Math.min(n - 1, j))];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const gx = (at(i, j + 1) - at(i, j - 1)) / (2 * L.step), gz = (at(i + 1, j) - at(i - 1, j)) / (2 * L.step), k = 1 / Math.hypot(gx, 1, gz), o = (i * n + j) * 4;
    px[o] = (-gx * k * 0.5 + 0.5) * 255;
    px[o + 1] = (-gz * k * 0.5 + 0.5) * 255;
    px[o + 3] = 255;
  }
  coverUniforms.uLandN.value?.dispose();
  const t = new THREE.DataTexture(px, n, n, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  coverUniforms.uLandN.value = t;
  const w = n * L.step;
  coverUniforms.uLandBox.value.set(L.x0 - L.step / 2, L.z0 - L.step / 2, 1 / w, 1 / w);
}

/** Repeatable noise, 0 to 1. */
const h3 = (x: number, y: number, z: number, k: number) => { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + k * 19.19) * 43758.5453; return v - Math.floor(v); };
function smooth3(x: number, y: number, z: number, k: number) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = (t: number) => t * t * (3 - 2 * t), a = f(x - X), b = f(y - Y), c = f(z - Z);
  let o = 0;
  for (let q = 0; q < 8; q++) o += h3(X + (q & 1), Y + ((q >> 1) & 1), Z + (q >> 2), k) * (q & 1 ? a : 1 - a) * (q & 2 ? b : 1 - b) * (q & 4 ? c : 1 - c);
  return o;
}
/** Broken rock: blocks, each pushed out or in and tilted its own way. */
function blocks(x: number, y: number, z: number, k: number) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  let d1 = 9, v = 0;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
    const i = X + a, j = Y + b, l = Z + c, px = i + h3(i, j, l, k), py = j + h3(i, j, l, k + 1), pz = l + h3(i, j, l, k + 2);
    const dx = x - px, dy = y - py, dz = z - pz, d = dx * dx + dy * dy + dz * dz;
    if (d < d1) {
      d1 = d;
      v = h3(i, j, l, k + 3) + (dx * (h3(i, j, l, k + 4) - 0.5) + dy * (h3(i, j, l, k + 5) - 0.5) + dz * (h3(i, j, l, k + 6) - 0.5)) * 0.9;
    }
  }
  return v;
}

/** Cliffs worth looking at: wherever the ground's steep and near enough to the street, broken up into real rock. */
function crags(L: Land, mat: THREE.Material) {
  const n = L.n, near = nearness(L), q = PLATFORM.mobile ? 2 : 4, out: THREE.Mesh[] = [];
  const at = (i: number, j: number) => L.h[Math.max(0, Math.min(n - 1, i)) * n + Math.max(0, Math.min(n - 1, j))];
  // how much each post is rock: 1 on the cliffs, nothing on the slopes round them
  const w = new Float32Array(n * n);
  for (let i = 1; i < n - 1; i++) for (let j = 1; j < n - 1; j++) {
    const d = near(i, j);
    if (d > (PLATFORM.mobile ? 160 : 300)) continue;
    const gx = (at(i, j + 1) - at(i, j - 1)) / (2 * L.step), gz = (at(i + 1, j) - at(i - 1, j)) / (2 * L.step), g = Math.hypot(gx, gz);
    w[i * n + j] = Math.max(0, Math.min(1, (g - 0.62) / 0.5)) * Math.max(0, Math.min(1, (d - 13) / 6));
  }
  const soft = new Float32Array(n * n);
  for (let i = 1; i < n - 1; i++) for (let j = 1; j < n - 1; j++) {
    let s = 0, m = 1;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { s += w[(i + a) * n + j + b]; m = Math.min(m, w[(i + a) * n + j + b]); }
    soft[i * n + j] = Math.min(1, (s / 9) * 0.7 + m * 0.6);
  }
  const lerp = (a: Float32Array, y: number, x: number) => {
    const i = Math.min(n - 2, Math.floor(y)), j = Math.min(n - 2, Math.floor(x)), b = y - i, c = x - j, k = i * n + j;
    return (a[k] * (1 - c) + a[k + 1] * c) * (1 - b) + (a[k + n] * (1 - c) + a[k + n + 1] * c) * b;
  };
  /** The ground without the 3 m facets. */
  const cubic = (y: number, x: number) => {
    const i = Math.floor(y), j = Math.floor(x), b = y - i, c = x - j;
    const f = (p0: number, p1: number, p2: number, p3: number, t: number) => p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
    const r = [0, 0, 0, 0];
    for (let a = -1; a < 3; a++) r[a + 1] = f(at(i + a, j - 1), at(i + a, j), at(i + a, j + 1), at(i + a, j + 2), c);
    return f(r[0], r[1], r[2], r[3], b);
  };
  const CELL = 24, m = CELL * q;
  for (let ci = 0; ci < n - 1; ci += CELL) for (let cj = 0; cj < n - 1; cj += CELL) {
    let any = false;
    for (let i = ci; i < Math.min(n - 1, ci + CELL) && !any; i++) for (let j = cj; j < Math.min(n - 1, cj + CELL); j++) if (soft[i * n + j] > 0.12) { any = true; break; }
    if (!any) continue;
    // one extra row all round, for the normals
    const W = m + 3, P = new Float32Array(W * W * 3), K = new Float32Array(W * W), S = new Float32Array(W * W);
    for (let a = 0; a < W; a++) for (let b = 0; b < W; b++) {
      const y = ci + (a - 1) / q, x = cj + (b - 1) / q, o = a * W + b;
      const X = L.x0 + x * L.step, Z = L.z0 + y * L.step, on = y >= 1 && x >= 1 && y < n - 2 && x < n - 2 ? lerp(soft, y, x) : 0;
      let h = on || (y >= 1 && x >= 1 && y < n - 2 && x < n - 2) ? cubic(y, x) : at(Math.round(y), Math.round(x));
      let px = X, pz = Z, k = 0.5;
      if (on > 0.01) {
        const e = 0.35, gx = (cubic(y, x + e) - cubic(y, x - e)) / (2 * e * L.step), gz = (cubic(y + e, x) - cubic(y - e, x)) / (2 * e * L.step), l = 1 / Math.hypot(gx, 1, gz);
        // beds lean over a little, joints run up and down
        const u = X * 0.93 + Z * 0.37, v = -X * 0.37 + Z * 0.93, t = h + u * 0.18;
        const big = blocks(u / 7.5, t / 6.2, v / 7.5, 3), mid = blocks(u / 2.9, t / 2.3, v / 2.9, 11), fine = blocks(u / 1.25, t / 1.0, v / 1.25, 23);
        const rib = Math.abs(smooth3(u / 13, t / 40, v / 13, 31) - 0.5) * 2;
        const out = (big - 0.4) * 2.6 + (mid - 0.45) * 1.35 + (fine - 0.5) * 0.42 + (0.45 - rib) * 2.4;
        const push = on * Math.max(-0.2, out + 0.9);
        k = Math.max(0, Math.min(1, 0.52 + (big - 0.5) * 0.25 + (mid - 0.5) * 0.45 + (fine - 0.5) * 0.35 - (rib - 0.4) * 0.35));
        px -= gx * l * push;
        pz -= gz * l * push;
        h += l * push * 0.75;
      }
      // sinks out of sight round the edges
      h -= (1 - Math.min(1, on * 5)) * 0.9;
      P[o * 3] = px; P[o * 3 + 1] = h; P[o * 3 + 2] = pz;
      K[o] = 0.5 + (k - 0.5) * Math.min(1, on * 1.6);
      S[o] = on;
    }
    const pos: number[] = [], nor: number[] = [], nook: number[] = [], ix: number[] = [], id = new Int32Array(W * W).fill(-1);
    const put = (o: number) => {
      if (id[o] >= 0) return id[o];
      const a = (o - 1) * 3, b = (o + 1) * 3, c = (o - W) * 3, d = (o + W) * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[d] - P[c], vy = P[d + 1] - P[c + 1], vz = P[d + 2] - P[c + 2];
      let nx = vy * uz - vz * uy, ny = vz * ux - vx * uz, nz = vx * uy - vy * ux;
      const l = 1 / (Math.hypot(nx, ny, nz) || 1);
      nx *= l; ny *= l; nz *= l;
      id[o] = pos.length / 3;
      pos.push(P[o * 3], P[o * 3 + 1], P[o * 3 + 2]);
      nor.push(nx, ny, nz);
      nook.push(K[o]);
      return id[o];
    };
    for (let a = 1; a <= m; a++) for (let b = 1; b <= m; b++) {
      const o = a * W + b;
      if (Math.max(S[o], S[o + 1], S[o + W], S[o + W + 1]) < 0.02) continue;
      const p0 = put(o), p1 = put(o + 1), p2 = put(o + W), p3 = put(o + W + 1);
      // split across the shorter way
      if (Math.abs(P[o * 3 + 1] - P[(o + W + 1) * 3 + 1]) < Math.abs(P[(o + 1) * 3 + 1] - P[(o + W) * 3 + 1])) ix.push(p0, p2, p3, p0, p3, p1);
      else ix.push(p0, p2, p1, p1, p2, p3);
    }
    if (!ix.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('aNook', new THREE.Float32BufferAttribute(nook, 1));
    g.setIndex(ix);
    const me = new THREE.Mesh(g, mat);
    me.castShadow = me.receiveShadow = true;
    me.matrixAutoUpdate = false;
    me.userData.land = me.userData.crag = true;
    out.push(me);
  }
  return out;
}

/** The hills all round, further off than they're drawn but standing just as high. */
function horizon(L: Land, mat: THREE.Material) {
  const [R, A] = L.rings, pos: number[] = [], ix: number[] = [];
  const wide = (L.n - 1) * L.step;
  for (let r = 0; r < R; r++) for (let a = 0; a < A; a++) {
    const t = (a / A) * Math.PI * 2, z = L.mid[0] + Math.cos(t) * L.rad[r], x = L.mid[1] + Math.sin(t) * L.rad[r];
    // keep it underneath the detailed ground wherever there is some
    const inside = Math.min(x - L.x0, L.x0 + wide - x, z - L.z0, L.z0 + wide - z);
    pos.push(x, L.ring[r * A + a] - Math.max(0, Math.min(1, inside / 40)) * 14, z);
  }
  for (let r = 0; r < R - 1; r++) for (let a = 0; a < A; a++) {
    const b = (a + 1) % A, p = r * A;
    ix.push(p + a, p + A + a, p + A + b, p + a, p + A + b, p + b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(ix);
  g.computeVertexNormals();
  if ((g.getAttribute('normal') as THREE.BufferAttribute).getY(A * 5) < 0) {
    for (let t = 0; t < ix.length; t += 3) [ix[t + 1], ix[t + 2]] = [ix[t + 2], ix[t + 1]];
    g.setIndex(ix);
    g.computeVertexNormals();
  }
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false;
  m.userData.horizon = true;
  return m;
}

/** How far the street reaches at `s`, on whichever side: handy for keeping things clear of it. */
export const clearOf = (s: number, u: number) => (u >= 0 ? u - edgeR(s) : -u - edgeL(s));
