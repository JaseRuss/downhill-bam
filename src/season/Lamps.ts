import * as THREE from 'three';
import { PLATFORM } from '../core/Platform';

/**
 * Everything that throws light on a winter's evening: street lamps, shop windows, fairy lights.
 *
 * There can be hundreds on a course, far too many for real point lights, so they're used two ways.
 * The street surface has the light of every one of them baked into its vertices (`bakeInto`), and the
 * few nearest the camera also go to the shader as uniforms, to light walls, people and props and to
 * glint on wet cobbles.
 */
export interface Lamp {
  pos: THREE.Vector3;
  color: THREE.Color;
  power: number;
  radius: number;
  on: boolean;
  /** Light for the street surface only: never worth one of the shader's few slots. */
  groundOnly: boolean;
}

/** How many the shader lights things with at once. */
export const N_LAMPS = PLATFORM.mobile ? 3 : 7;

export const lampUniforms = {
  /** xyz = position, w = power. */
  uLampP: { value: Array.from({ length: N_LAMPS }, () => new THREE.Vector4(0, -999, 0, 0)) },
  /** rgb = colour, w = 1 / radius². */
  uLampC: { value: Array.from({ length: N_LAMPS }, () => new THREE.Vector4(0, 0, 0, 1)) },
};

let lamps: Lamp[] = [];
/** Told when a lamp goes out, so the street under it can go dark. */
let onOut: ((l: Lamp) => void) | null = null;

export function resetLamps() {
  lamps = [];
  onOut = null;
  for (const v of lampUniforms.uLampP.value) v.set(0, -999, 0, 0);
}

export function addLamp(pos: THREE.Vector3, hex: number, power = 1, radius = 11, groundOnly = false): Lamp {
  const l: Lamp = { pos: pos.clone(), color: new THREE.Color(hex), power, radius, on: true, groundOnly };
  lamps.push(l);
  return l;
}

export function lampOut(l: Lamp) {
  if (!l.on) return;
  l.on = false;
  onOut?.(l);
}
export const onLampOut = (f: (l: Lamp) => void) => (onOut = f);
export const allLamps = () => lamps;

const near: { l: Lamp; d: number }[] = [];
const _look = new THREE.Vector3();

/** Give the shader's slots to the lamps nearest what the camera's looking at. */
export function updateLamps(camera: THREE.Camera) {
  camera.getWorldDirection(_look).setY(0);
  if (_look.lengthSq() > 1e-4) _look.normalize();
  // measured from a little ahead of the camera: what's behind it can't be seen being lit
  const x = camera.position.x + _look.x * 9, z = camera.position.z + _look.z * 9;
  near.length = 0;
  for (const l of lamps) {
    if (!l.on || l.groundOnly) continue;
    const d = Math.hypot(l.pos.x - x, l.pos.z - z);
    if (d < 70) near.push({ l, d });
  }
  near.sort((a, b) => a.d - b.d);
  // lamps fade out as they near the back of the queue, so losing a slot is never seen as a pop
  const edge = near.length > N_LAMPS ? near[N_LAMPS].d : 70;
  for (let i = 0; i < N_LAMPS; i++) {
    const p = lampUniforms.uLampP.value[i], c = lampUniforms.uLampC.value[i];
    const n = near[i];
    if (!n) {
      p.w = 0;
      continue;
    }
    const f = Math.min(1, Math.max(0, (edge - n.d) / (edge * 0.3)));
    p.set(n.l.pos.x, n.l.pos.y, n.l.pos.z, n.l.power * f);
    c.set(n.l.color.r, n.l.color.g, n.l.color.b, 1 / (n.l.radius * n.l.radius));
  }
}

/** The same falloff as the shader's: light from `l` on something level at this distance. */
export function falloff(l: Lamp, dx: number, dy: number, dz: number) {
  const d2 = dx * dx + dy * dy + dz * dz;
  const k = 1 - d2 / (l.radius * l.radius);
  if (k <= 0) return 0;
  const nl = Math.max(0, (dy / Math.sqrt(d2 + 1e-4)) * 0.75 + 0.25);
  return ((k * k * l.power) / (1 + d2 * 0.09)) * nl;
}

/** Adds up the lamplight falling at a point, as the street under it has it. */
export function lampLight(at: THREE.Vector3, out: THREE.Color) {
  for (const l of lamps) {
    if (!l.on) continue;
    const f = falloff(l, l.pos.x - at.x, l.pos.y - at.y, l.pos.z - at.z);
    if (f) { out.r += l.color.r * f; out.g += l.color.g * f; out.b += l.color.b * f; }
  }
  return out;
}
