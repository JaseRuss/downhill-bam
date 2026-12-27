import * as THREE from 'three';
import { unzlibSync } from 'three/examples/jsm/libs/fflate.module.js';
import { PLATFORM } from '../core/Platform';
import { XMAS } from '../season/Season';
import { shade, shadeKey } from '../art/Shade';
import { surf } from '../art/Surfaces';
import { COURSE, S_MAX, S_MIN, edgeL, edgeR, flat } from './Road';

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
  /** x, z, how tall it really is, 1 if it keeps its needles. */
  trees: Float32Array; tall: Uint8Array;
  cover: THREE.Texture | null;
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
export const land = () => lands.get(COURSE) ?? null;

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

const coverUniforms = { uCover: { value: null as THREE.Texture | null }, uCoverBox: { value: new THREE.Vector4() }, uTurf: { value: null as THREE.Texture | null }, uTurfN: { value: null as THREE.Texture | null }, uCrag: { value: null as THREE.Texture | null }, uCragN: { value: null as THREE.Texture | null } };

const LAND_PARS = /* glsl */ `
uniform sampler2D uCover, uTurf, uTurfN, uCrag, uCragN;
uniform vec4 uCoverBox;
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
    vec3 far = mix(vec3(0.105, 0.125, 0.045), vec3(0.17, 0.155, 0.075), smoothstep(0.45, 0.6, f2.r));
    far = mix(far, vec3(0.035, 0.055, 0.025), smoothstep(0.56, 0.64, f1.b * 0.5 + f2.g * 0.5));
    far = mix(far, vec3(0.115, 0.085, 0.055), smoothstep(60.0, 130.0, vWinP.y + f2.r * 40.0));
    diffuseColor.rgb = far;
    landN = gn;
    landR = 0.95;
  #else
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
  vec3 town = vec3(0.135, 0.128, 0.118) * (0.75 + 0.5 * n2.r) * (0.85 + 0.3 * n3.r);
  float green = smoothstep(0.35, 0.65, cov.r + (n3.b - 0.5) * 0.22);
  diffuseColor.rgb = mix(town, grass, green);
  float path = smoothstep(0.38, 0.62, cov.b + (n3.r - 0.5) * 0.1);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.215, 0.200, 0.180) * (0.86 + 0.28 * n3.r) * (0.9 + 0.2 * n2.g), path * 0.92);
  green *= 1.0 - path;
  vec3 t2 = vec3(tn.xy * 2.0 - 1.0, 0.0);
  float fine = 1.0 - smoothstep(12.0, 60.0, dist);
  landN = gn + vec3(t2.x, 0.0, -t2.y) * 0.8 * green * fine;
  // lumps you'd feel underfoot
  landN += vec3(n3.g - 0.5, 0.0, n3.b - 0.5) * (0.35 * green + 0.06);
  landR = mix(0.92, 0.88, green);

  // bare rock where it's too steep for anything else
  float steep = smoothstep(0.80, 0.66, gn.y + (n2.r - 0.5) * 0.22 + (n3.r - 0.5) * 0.10);
  if (steep > 0.004) {
    vec3 w = pow(abs(gn), vec3(3.0));
    w.y *= 0.6;
    w /= w.x + w.y + w.z;
    // the beds dip a little to the east
    vec3 rp = vec3(vWinP.x, vWinP.y + vWinP.z * 0.16 + vWinP.x * 0.05, vWinP.z) / ${XMAS ? '9.0' : '9.0'};
    vec3 rock = texture2D(uCrag, rp.zy).rgb * w.x + texture2D(uCrag, rp.xz).rgb * w.y + texture2D(uCrag, rp.xy + 0.37).rgb * w.z;
    vec3 big = texture2D(uCrag, rp.zy * 0.31 + 0.2).rgb * w.x + texture2D(uCrag, rp.xz * 0.31).rgb * w.y + texture2D(uCrag, rp.xy * 0.31 + 0.6).rgb * w.z;
    float bl = dot(big, vec3(0.33)) / 0.108;
    rock *= mix(0.62, 1.25, clamp(bl, 0.0, 1.4)) * 1.2;
    vec2 a = texture2D(uCragN, rp.zy).xy * 2.0 - 1.0, b = texture2D(uCragN, rp.xz).xy * 2.0 - 1.0, c = texture2D(uCragN, rp.xy + 0.37).xy * 2.0 - 1.0;
    vec2 A = texture2D(uCragN, rp.zy * 0.31 + 0.2).xy * 2.0 - 1.0, C = texture2D(uCragN, rp.xy * 0.31 + 0.6).xy * 2.0 - 1.0;
    a = a + A * 1.5;
    c = c + C * 1.5;
    vec3 rn = gn + vec3(0.0, a.y, a.x) * w.x + vec3(b.x, 0.0, -b.y) * w.y + vec3(c.x, c.y, 0.0) * w.z;
    // grass gets a hold on every ledge
    float ledge = smoothstep(0.55, 0.85, normalize(rn).y + (n3.r - 0.5) * 0.5) * smoothstep(0.25, 0.5, gn.y);
    rock = mix(rock, grass * 0.8, ledge * 0.85);
    // rain streaks and lichen
    rock *= 0.82 + 0.36 * texture2D(uNoise, vec2((vWinP.x + vWinP.z) * 0.09, vWinP.y * 0.012)).r;
    diffuseColor.rgb = mix(diffuseColor.rgb, rock, steep);
    landN = mix(landN, rn, steep);
    landR = mix(landR, 0.88, steep);
  }
  #endif
  landN = normalize(landN);
}
`;

let mats: { near: THREE.MeshStandardMaterial; far: THREE.MeshStandardMaterial } | null = null;
export function landMaterials() {
  if (mats) return mats;
  const make = (far: boolean) => {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0 });
    m.onBeforeCompile = (sh) => {
      shade(m, sh);
      Object.assign(sh.uniforms, coverUniforms);
      sh.fragmentShader = (far ? '#define HORIZON\n' : '') + sh.fragmentShader
        .replace('uniform sampler2D uGiA;', `uniform sampler2D uGiA;\n${LAND_PARS}`)
        .replace('#include <map_fragment>', LAND)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = landR;')
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(landN, 0.0)).xyz);');
    };
    m.customProgramCacheKey = () => `${shadeKey(m)}|land${far}`;
    return m;
  };
  return (mats = { near: make(false), far: make(true) });
}

/** Lay the ground out to the horizon. */
export function buildCountry(scene: THREE.Scene) {
  const L = land();
  if (!L) return null;
  coverUniforms.uCover.value = L.cover;
  const wide = 1024 * 1.5;
  coverUniforms.uCoverBox.value.set(L.x0, L.z0, 1 / wide, 1 / wide);
  const T = surf('turf'), C = surf('crag');
  if (T && C) {
    coverUniforms.uTurf.value = T.map;
    coverUniforms.uTurfN.value = T.nr;
    coverUniforms.uCrag.value = C.map;
    coverUniforms.uCragN.value = C.nr;
  }
  const { near, far } = landMaterials();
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
  scene.add(group);
  return group;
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
