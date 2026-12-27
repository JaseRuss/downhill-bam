import * as THREE from 'three';
import { copyMat } from '../art/Model';
import { XMAS } from './Season';
import type { Flood } from './Winter';

const lit = new Map<string, THREE.Material>();

/** One material's floodlit copy. */
export function flooded(m: any, hex: number, k: number, h: number, y: number): THREE.Material {
  if (!XMAS || !m.isMeshStandardMaterial || m.transparent || m.userData.flood || (m.emissive.getHex() !== 0 && !m.emissiveMap)) return m;
  const key = `${m.uuid}|${hex}|${k}|${h}|${y}`;
  let f = lit.get(key);
  if (!f) {
    const c = new THREE.Color(hex).multiplyScalar(k);
    f = copyMat(m as THREE.MeshStandardMaterial);
    // black basalt drinks it up
    const e = m.userData.win === 'rock' ? [0.5, 0.62, 0.7] : [1, 1, 1];
    f.userData.flood = [c.r * e[0], c.g * e[1], c.b * e[2], h, y] satisfies Flood;
    lit.set(key, f);
  }
  return f;
}

/**
 * Light a landmark from the ground, as the council does: `hex` at strength `k`, fading over `h`
 * metres up from `y0` (the bottom of the thing, unless told otherwise). Call it once the model is in
 * place. Its materials are swapped for floodlit copies; glass, bulbs and signs are left alone.
 */
export function floodlight<T extends THREE.Object3D>(o: T, hex: number, k = 1, h = 14, y0?: number): T {
  if (!XMAS) return o;
  o.updateWorldMatrix(true, true);
  const y = Math.round(y0 ?? new THREE.Box3().setFromObject(o).min.y);
  const swap = (m: THREE.Material) => flooded(m, hex, k, h, y);
  o.traverse((x: any) => {
    if (x.isMesh) x.material = Array.isArray(x.material) ? x.material.map(swap) : swap(x.material);
  });
  return o;
}
