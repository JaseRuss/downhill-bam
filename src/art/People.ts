import * as THREE from 'three';
import { unzlibSync } from 'three/examples/jsm/libs/fflate.module.js';
import { PLATFORM } from '../core/Platform';
import { shade, shadeKey } from './Shade';

/**
 * The bodies, clothes, faces and hair that people are put together from (built by tools/people).
 * Every piece is modelled in the same rest pose on the same skeleton, comes at two levels of
 * detail, and is painted from one atlas that holds only the *detail* of each surface (folds, seams,
 * pores) so that any colour can go over it.
 */
export interface Piece {
  n: number;
  pos: Float32Array;
  nor: Float32Array;
  uv: Float32Array;
  slot: Uint8Array;
  shade: Float32Array;
  /** Two bones a vertex, and the first one's share. */
  bone: Uint8Array;
  w0: Float32Array;
  index: ArrayLike<number>;
  /** What it's made up of, for a whole outfit. */
  key?: string;
}
interface Entry {
  n: number; group: string; pos: number; thin?: number; fat?: number; nor: number; uv: number; slot: number; shade: number; bone: number; w: number;
  lod: [number, number][]; cloth?: number;
}
interface Meta {
  joints: [number, number, number][];
  slots: string[];
  plain: [number, number];
  parts: Record<string, Entry>;
  extra: { fit: Record<string, Record<string, number[]>>; sex: Record<string, 'm' | 'f'>; frame: Record<string, { eye: number; tip: number[]; chin: number[]; top: number; ear: number }> };
}

let meta: Meta, data: ArrayBuffer;
let atlas: THREE.Texture, folds: THREE.Texture;

export async function loadPeople() {
  const base = `${import.meta.env.BASE_URL}people/`, dir = base + (PLATFORM.mobile ? 's/' : '');
  const get = async (u: string) => {
    const r = await fetch(u);
    if (!r.ok) throw new Error(`people: ${r.status}`);
    return r;
  };
  const pic = async (u: string, srgb: boolean) => {
    const t = new THREE.Texture(await createImageBitmap(await (await get(u)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
    t.flipY = false;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = PLATFORM.mobile ? 2 : 4;
    t.needsUpdate = true;
    return t;
  };
  const [bin, a, n] = await Promise.all([get(`${base}people.bin`).then((r) => r.arrayBuffer()), pic(`${dir}people.webp`, true), pic(`${dir}people_n.webp`, false)]);
  const raw = unzlibSync(new Uint8Array(bin)), hl = new DataView(raw.buffer, raw.byteOffset).getUint32(0, true);
  meta = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + hl)));
  data = raw.buffer.slice(raw.byteOffset + 4 + hl, raw.byteOffset + raw.byteLength) as ArrayBuffer;
  atlas = a;
  folds = n;
}

export const peopleMeta = () => meta;
export const slotOf = (name: string) => meta.slots.indexOf(name);
export const hasPart = (name: string) => !!meta.parts[name];

const cache = new Map<string, Piece>();
export const forgetPieces = () => cache.clear();
/**
 * One piece at a level of detail (0 near, 1 far), for a build from -1 (thin) through 0 to 1 (heavy).
 * `fit` stretches hair and beards from the head they were cut on to somebody else's.
 */
export function piece(name: string, lod: 0 | 1, build = 0, head?: string): Piece {
  const e = meta.parts[name];
  if (!e) throw new Error(`no such piece: ${name}`);
  const k = e.thin === undefined ? 0 : Math.max(-1, Math.min(1, Math.round(build * 4) / 4));
  const key = `${name}|${lod}|${k}|${head ?? ''}`;
  let p = cache.get(key);
  if (p) return p;
  const N = e.n;
  const P = new Int16Array(data, e.pos, N * 3), M = k ? new Int16Array(data, k < 0 ? e.thin! : e.fat!, N * 3) : null, a = Math.abs(k);
  const Q = new Int8Array(data, e.nor, N * 3), U = new Uint16Array(data, e.uv, N * 2), S = new Uint8Array(data, e.slot, N), H = new Uint8Array(data, e.shade, N), B = new Uint8Array(data, e.bone, N * 2), W = new Uint8Array(data, e.w, N);
  const [io, ic] = e.lod[lod], I = new Uint16Array(data, io, ic);
  // only what this level uses
  const map = new Int32Array(N).fill(-1), used: number[] = [], index = new Uint16Array(ic);
  for (let i = 0; i < ic; i++) {
    const v = I[i];
    if (map[v] < 0) (map[v] = used.length), used.push(v);
    index[i] = map[v];
  }
  const n = used.length, f = head ? meta.extra.fit[head]?.[name.replace(/^hair_/, '')] : undefined, J = meta.joints[2];
  p = { n, pos: new Float32Array(n * 3), nor: new Float32Array(n * 3), uv: new Float32Array(n * 2), slot: new Uint8Array(n), shade: new Float32Array(n), bone: new Uint8Array(n * 2), w0: new Float32Array(n), index };
  for (let i = 0; i < n; i++) {
    const v = used[i];
    for (let c = 0; c < 3; c++) {
      let x = (P[c * N + v] + (M ? M[c * N + v] * a : 0)) * 1e-4;
      if (f) x = (x - J[c]) * f[c * 2] + f[c * 2 + 1] + J[c];
      p.pos[i * 3 + c] = x;
      p.nor[i * 3 + c] = Q[c * N + v] / 127;
    }
    p.uv[i * 2] = U[v] / 65535;
    p.uv[i * 2 + 1] = U[N + v] / 65535;
    p.slot[i] = S[v];
    p.shade[i] = H[v] / 255;
    p.bone[i * 2] = B[v];
    p.bone[i * 2 + 1] = B[N + v];
    p.w0[i] = W[v] / 255;
  }
  cache.set(key, p);
  return p;
}

/** Several pieces as one. */
export function join(ps: Piece[]): Piece {
  let n = 0, m = 0;
  for (const p of ps) (n += p.n), (m += p.index.length);
  const o: Piece = { n, pos: new Float32Array(n * 3), nor: new Float32Array(n * 3), uv: new Float32Array(n * 2), slot: new Uint8Array(n), shade: new Float32Array(n), bone: new Uint8Array(n * 2), w0: new Float32Array(n), index: n > 65535 ? new Uint32Array(m) : new Uint16Array(m) };
  let b = 0, j = 0;
  for (const p of ps) {
    o.pos.set(p.pos, b * 3);
    o.nor.set(p.nor, b * 3);
    o.uv.set(p.uv, b * 2);
    o.slot.set(p.slot, b);
    o.shade.set(p.shade, b);
    o.bone.set(p.bone, b * 2);
    o.w0.set(p.w0, b);
    for (let i = 0; i < p.index.length; i++) (o.index as Uint16Array)[j++] = p.index[i] + b;
    b += p.n;
  }
  return o;
}

const mats = new Map<string, THREE.MeshStandardMaterial>();
/** What people are made of: the atlas's detail under vertex colours. `cast`: one colour all over, for statues. */
export function peopleMat(rough = 0.82, metal = 0, cast = false) {
  const key = `${rough}|${metal}|${cast}`;
  let m = mats.get(key);
  if (m) return m;
  m = new THREE.MeshStandardMaterial({
    map: atlas, normalMap: folds, normalScale: new THREE.Vector2(1, -1), vertexColors: true, roughness: rough, metalness: metal,
    side: THREE.DoubleSide, shadowSide: THREE.BackSide, alphaTest: 0.5, alphaToCoverage: !PLATFORM.mobile,
  });
  const mat = m, [w, h] = PLATFORM.mobile ? ['1024.0', '1280.0'] : ['2048.0', '2560.0'];
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_COLOR\n\tvColor.rgb *= vColor.rgb;\n#endif');
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', /* glsl */ `
      {
        vec4 d = texture2D(map, vMapUv);
        vec2 px = fwidth(vMapUv) * vec2(${w}, ${h});
        // hair far off closes up instead of thinning out
        d.a *= 1.0 + 0.28 * max(0.0, log2(max(max(px.x, px.y), 1e-3)));
        ${cast ? 'd.rgb = mix(vec3(0.5), vec3(dot(d.rgb, vec3(0.3, 0.59, 0.11))), 0.6);' : ''}
        diffuseColor *= vec4(d.rgb * 2.0, d.a);
      }`);
    shade(mat, sh);
  };
  m.customProgramCacheKey = () => `people|${cast}|${shadeKey(mat)}`;
  m.userData.win = 'dry';
  m.userData.fill = !cast;
  m.userData.vc = true;
  mats.set(key, m);
  return m;
}
