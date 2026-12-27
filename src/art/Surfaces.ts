import * as THREE from 'three';
import { PLATFORM } from '../core/Platform';

/**
 * The real surfaces: stone, setts, tarmac, slate and so on, from scans (see tools/textures). Each is
 * a colour map and a second picture holding its bumps and its roughness, loaded before the game is
 * built. Texture coordinates are in metres everywhere, so a stone is the same size on every wall.
 */
export const SIZE = {
  ashlar: 4.8, rubble: 4.8, harl: 4, dressed: 1.6, setts: 2.4, asphalt: 2.56, paving: 3.6, kerb: 3.6, slate: 3.2, pantile: 2.4, crag: 9, turf: 2.4, bark: 1.2, timber: 1.2,
} as const;
export type SurfaceName = keyof typeof SIZE;

/** Mean colour of each, in linear light, so a tint can be worked out from the colour wanted. */
export const MEAN: Record<SurfaceName, [number, number, number]> = {
  ashlar: [0.368, 0.326, 0.256], rubble: [0.281, 0.247, 0.197], harl: [0.569, 0.557, 0.543], dressed: [0.4, 0.36, 0.292], setts: [0.147, 0.146, 0.143], asphalt: [0.104, 0.104, 0.104],
  paving: [0.249, 0.234, 0.205], kerb: [0.263, 0.264, 0.253], slate: [0.107, 0.113, 0.119], pantile: [0.263, 0.095, 0.048], crag: [0.056, 0.052, 0.045], turf: [0.095, 0.129, 0.038], bark: [0.108, 0.096, 0.069], timber: [0.290, 0.228, 0.175],
};

export interface Surface {
  map: THREE.Texture;
  /** r, g = the bumps, b = roughness, a = how upright the normal is (which says how rough it looks from afar). */
  nr: THREE.Texture;
}
const store = new Map<string, Surface>();

const url = (f: string) => `${import.meta.env.BASE_URL}tex/${PLATFORM.mobile ? 's/' : ''}${f}.webp`;

async function bitmap(f: string) {
  const r = await fetch(url(f));
  if (!r.ok) throw new Error(`${f}: ${r.status}`);
  return createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
}

function pixels(b: ImageBitmap) {
  const c = document.createElement('canvas');
  c.width = b.width;
  c.height = b.height;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(b, 0, 0);
  return g.getImageData(0, 0, b.width, b.height).data;
}

function finish(t: THREE.Texture, name: SurfaceName) {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = PLATFORM.mobile ? 4 : 12;
  // the kerb is a strip: across it once, along it in metres
  t.repeat.set(name === 'kerb' ? 1 : 1 / SIZE[name], 1 / SIZE[name]);
  t.needsUpdate = true;
  return t;
}

async function load(name: SurfaceName) {
  const [a, n] = await Promise.all([bitmap(name), bitmap(`${name}_n`)]);
  const map = new THREE.Texture(a);
  map.flipY = false;
  map.colorSpace = THREE.SRGBColorSpace;
  // normal x, normal y and roughness lie side by side as three grey pictures
  const w = n.width / 3, h = n.height, p = pixels(n), out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * n.width + x) * 4, o = (y * w + x) * 4;
      const nx = p[i], ny = p[i + w * 4], fx = nx / 127.5 - 1, fy = ny / 127.5 - 1;
      out[o] = nx;
      out[o + 1] = ny;
      out[o + 2] = p[i + w * 8];
      out[o + 3] = Math.sqrt(Math.max(0, 1 - fx * fx - fy * fy)) * 255;
    }
  }
  n.close();
  const nr = new THREE.DataTexture(out, w, h, THREE.RGBAFormat);
  store.set(name, { map: finish(map, name), nr: finish(nr, name) });
}

let ready: Promise<void> | null = null;
/** Fetch every surface. If one won't come, its painted stand-in is used instead. */
export function loadSurfaces() {
  return (ready ??= Promise.all((Object.keys(SIZE) as SurfaceName[]).map((n) => load(n).catch((e) => console.warn('surface', n, e)))).then(() => {}));
}

export const surf = (name: SurfaceName) => store.get(name) ?? null;

/** What to multiply a surface by to bring its average to this colour. */
export function tintFor(name: SurfaceName, c: THREE.ColorRepresentation, out = new THREE.Color()) {
  out.set(c);
  const m = MEAN[name];
  return out.setRGB(Math.min(2.2, out.r / m[0]), Math.min(2.2, out.g / m[1]), Math.min(2.2, out.b / m[2]));
}

export interface SurfaceOpts {
  tint?: THREE.ColorRepresentation;
  rough?: number;
  bump?: number;
  /** Texture coordinates in this many metres instead of one. */
  uv?: number;
  /** Colours at the corners multiply the tint. */
  vertexColors?: boolean;
  side?: THREE.Side;
}
/** A material wearing one of the surfaces. */
export function surfaceMat(name: SurfaceName, o: SurfaceOpts = {}) {
  const s = surf(name), k = o.uv ?? 1;
  const mat = new THREE.MeshStandardMaterial({ roughness: o.rough ?? 1, metalness: 0, vertexColors: !!o.vertexColors, side: o.side ?? THREE.FrontSide });
  if (s) {
    mat.map = s.map;
    mat.normalMap = s.nr;
    if (k !== 1) {
      mat.map = s.map.clone();
      mat.normalMap = s.nr.clone();
      mat.map.repeat.multiplyScalar(k);
      mat.normalMap.repeat.multiplyScalar(k);
    }
    mat.normalScale.setScalar(o.bump ?? 1);
    mat.userData.nr = true;
    if (o.tint !== undefined) tintFor(name, o.tint, mat.color);
  } else {
    mat.roughness = 0.85;
    mat.color.set(o.tint ?? new THREE.Color(...MEAN[name]));
  }
  mat.userData.surface = name;
  return mat;
}
