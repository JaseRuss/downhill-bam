import * as THREE from 'three';
import { barrelTex, tartanTex, TARTANS, stripeTex, jumperTex, withRelief } from './Textures';
import { isDry } from '../season/Winter';
import { surfaceMat, SurfaceName, SurfaceOpts } from './Surfaces';
import { skyReflection } from './Sky';
import { BRONZE } from './Shade';

const cache = new Map<string, THREE.Material>();
/** Sawn wood. Whatever it's put on gets its texture laid along the grain (see `grained` in Model.ts). */
const timber = (tint: THREE.ColorRepresentation) => { const x = surfaceMat('timber', { tint }); x.userData.grain = true; return x; };

function m(key: string, make: () => THREE.Material) {
  const dry = isDry();
  if (dry) key += '|dry';
  let v = cache.get(key);
  if (!v) {
    v = make();
    if (dry) v.userData.win = 'dry';
    cache.set(key, v);
  }
  return v as THREE.MeshStandardMaterial;
}

// ------------------------------------------------------------------ reflections
const envMats = new Map<THREE.MeshStandardMaterial, number>();
let envTex: THREE.Texture | null = null;

/** Shiny and metallic materials pick up the sky once there is one to reflect. */
export function envReady<T extends THREE.MeshStandardMaterial>(mat: T, strength = 1) {
  envMats.set(mat, strength);
  if (envTex) {
    mat.envMap = envTex;
    mat.envMapIntensity = strength;
  }
  return mat;
}

/** What shiny things reflect: the season's sky (the street's own light is added by Shade.ts). */
export function makeEnv(renderer: THREE.WebGLRenderer) {
  if (envTex) return envTex;
  envTex = skyReflection(renderer);
  for (const [mat, k] of envMats) {
    mat.envMap = envTex;
    mat.envMapIntensity = k;
    mat.needsUpdate = true;
  }
  return envTex;
}

export function color(hex: number | string, rough = 0.8, metal = 0) {
  return m(`c_${hex}_${rough}_${metal}`, () => {
    const mat = new THREE.MeshStandardMaterial({ color: hex as any, roughness: rough, metalness: metal });
    if (metal >= 0.5) envReady(mat, 1);
    else if (metal >= 0.2 || rough <= 0.3) envReady(mat, 0.5);
    return mat;
  });
}

/** What the street is laid with: coloured at its corners (grime, soot), and known to the shader as ground. */
const street = (name: SurfaceName, ground: string, win: string, bump: number) =>
  m(`street_${name}`, () => {
    const mat = surfaceMat(name, { vertexColors: true, bump });
    mat.userData.ground = ground;
    mat.userData.win = win;
    return mat;
  });

export const M = {
  /** Squared and coursed sandstone. Texture coordinates run in eights of metres (see TILE in Architecture.ts). */
  stone: (hue = 35, light = 52, _seed = 1, rx = 1, ry = 1) =>
    m(`stone${hue}_${light}_${rx}_${ry}`, () => {
      const c = new THREE.Color().setHSL(hue / 360, 0.17, (light / 100) * 1.02);
      const mat = surfaceMat('ashlar', { uv: 8, tint: c });
      if (rx !== 1 || ry !== 1) for (const t of [mat.map, mat.normalMap]) if (t) t.repeat.set(t.repeat.x * rx, t.repeat.y * ry);
      return mat;
    }),
  /** Any scanned surface, in metres. */
  surface: (name: SurfaceName, o: SurfaceOpts = {}) => m(`surf_${name}_${JSON.stringify(o)}`, () => surfaceMat(name, o)),
  setts: () => street('setts', 'setts', 'road', 1),
  asphalt: () => street('asphalt', 'tar', 'road', 0.9),
  pavement: () => street('paving', 'pave', 'pave', 0.8),
  kerb: () => street('kerb', 'pave', 'pave', 0.8),
  /** Setts dug out of the road: basalt and granite, no two quite alike. */
  cobbleChunk: (i = 0) => color([0x66625e, 0x57585c, 0x75695f, 0x4b4c50][i & 3], 0.8),
  /** Lumps of tarmac, with the paler stone that was under it. */
  tarChunk: (i = 0) => color([0x35363a, 0x3f4043, 0x2f3033, 0x7d7466][i & 3], 0.95),
  slate: () => m('slate', () => surfaceMat('slate', { uv: 5 })),
  wood: (hue = 28, light = 30, seed = 5) =>
    m(`wood${hue}_${light}`, () => timber(new THREE.Color().setHSL(((hue % 360) + 4) / 360, 0.3, (light + 4) / 100, THREE.SRGBColorSpace))),
  /** Scaffold boards and benches: out in all weathers. */
  planks: () => m('planks', () => timber('#9b8b74')),
  barrel: () => m('barrel', () => new THREE.MeshStandardMaterial({ map: barrelTex(), roughness: 0.7 })),
  barrelEnd: () => m('barrelEnd', () => new THREE.MeshStandardMaterial({ color: 0x5a3a20, roughness: 0.8 })),
  /** Dressed stone in any colour: plinths, copes, old wall stones. */
  granite: (hex: number) => m(`granite${hex}`, () => surfaceMat('dressed', { uv: 1.2, tint: hex })),
  /** A plain colour seen from both sides: linings, cones, anything you can look into. */
  both: (hex: number, rough = 0.8, metal = 0) => m(`both_${hex}_${rough}_${metal}`, () => new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal, side: THREE.DoubleSide })),
  metal: () => color(0x2a2c30, 0.45, 0.7),
  steel: () => color(0x9aa3ad, 0.35, 0.8),
  /** Statues: the colour is worked out in the shader (see BRONZE in Shade.ts). */
  bronze: () => color(0x808080, 0.42, BRONZE),
  gold: () => color(0xd8a93a, 0.3, 0.9),
  red: () => color(0xc4161c, 0.45, 0.1),
  white: () => color(0xf2efe8, 0.7),
  black: () => color(0x161616, 0.6),
  glass: () =>
    m('glass', () => new THREE.MeshStandardMaterial({ color: 0x8fa9b2, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.16, depthWrite: false })),
  skin: (i = 0) => color([0xf1c7a5, 0xd9a07a, 0x8d5a3b, 0xf6d6c0, 0xb57a52][i % 5], 0.7),
  tartan: (name: keyof typeof TARTANS) =>
    m(`tartan_${name}`, () => {
      const mat = new THREE.MeshStandardMaterial({ map: tartanTex(name, TARTANS[name]), roughness: 0.9, side: THREE.DoubleSide });
      mat.userData.tint = new THREE.Color(TARTANS[name][0][0]).getHex(); // the ground colour, for anything that has to match it
      return mat;
    }),
  stripes: (a: string, b: string) => m(`str${a}${b}`, () => new THREE.MeshStandardMaterial({ map: stripeTex(a, b), roughness: 0.8, side: THREE.DoubleSide })),
  /** A Christmas jumper, 0-3. */
  jumper: (i = 0) => m(`jumper${i}`, () => {
    const j = new THREE.MeshStandardMaterial({ map: jumperTex(i), roughness: 0.95 });
    j.userData.tint = [0xb3121c, 0x1b3f7a, 0x17573a, 0xefe9dc][i % 4];
    return j;
  }),
  emissive: (hex: number, intensity = 1) =>
    m(`em${hex}_${intensity}`, () => new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: intensity })),
  basic: (hex: number) => m(`basic${hex}`, () => new THREE.MeshBasicMaterial({ color: hex }) as any),
};

export function mapMat(map: THREE.Texture, opts: THREE.MeshStandardMaterialParameters = {}) {
  return new THREE.MeshStandardMaterial({ map, roughness: 0.8, ...opts });
}
