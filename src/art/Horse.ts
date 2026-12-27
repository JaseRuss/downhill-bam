import * as THREE from 'three';
import { ball, loft, Parts, pipe, q, rbox, Ring, V3 } from './Model';

/**
 * A horse, standing on the origin and facing +X, a shade over 2.2 m to the ears: for monuments, and
 * for going round and round. `legs` are [shoulder or hip, knee] swings in radians, forwards being
 * positive, in the order near fore, off fore, near hind, off hind.
 */
export interface HorseLook { coat: THREE.Material; mane: THREE.Material; hoof: THREE.Material; legs?: [number, number][]; rear?: number; neck?: number; seg?: number }

const along = (pts: V3[], r: number[]): [V3[], number[]] => [pts, r];

export function horse(o: HorseLook) {
  const p = new Parts(), body = new Parts(), seg = o.seg ?? q(10, 6), legs = o.legs ?? [[0.08, 0], [-0.05, 0], [-0.1, 0], [0.12, 0]];
  const R = (t: number, w: number, up: number, down: number, x = 0): Ring => ({ t, w, d: [up, down], x });
  // barrel, withers, croup and chest
  body.add(loft([R(-0.92, 0.1, 0.13, 0.16, 0.06), R(-0.78, 0.24, 0.24, 0.27, 0.04), R(-0.5, 0.29, 0.28, 0.32, 0.02), R(-0.1, 0.28, 0.24, 0.33, -0.01), R(0.3, 0.27, 0.26, 0.33, 0.02), R(0.58, 0.23, 0.28, 0.28, 0.05), R(0.78, 0.12, 0.17, 0.17, 0.08)], { axis: 'x', seg, sub: 1, cap: 'round' }), o.coat, [0, 1.32, 0]);
  // the neck arches up out of the shoulders; the head hangs off the end of it
  const up = o.neck ?? 0.86, nx = Math.cos(up), ny = Math.sin(up);
  const at = (d: number, lift = 0): V3 => [0.52 + nx * d - ny * lift, 1.46 + ny * d + nx * lift, 0];
  const poll = at(0.86);
  const neck = new Parts();
  neck.add(loft([{ t: -0.12, w: 0.17, d: [0.3, 0.26] }, { t: 0.2, w: 0.13, d: [0.24, 0.2] }, { t: 0.55, w: 0.095, d: [0.16, 0.15] }, { t: 0.88, w: 0.08, d: [0.12, 0.11] }], { axis: 'x', seg, sub: 1, cap: 'round' }), o.coat);
  neck.add(loft([{ t: 0, w: 0.035, d: 0.1 }, { t: 0.4, w: 0.045, d: 0.12 }, { t: 0.92, w: 0.035, d: 0.08 }], { axis: 'x', seg: 6, sub: 1, cap: 'round', mod: (a, v) => 1 + 0.18 * Math.sin(v * 40 + a) }), o.mane, [0, 0.19, 0], [0, 0, -0.13]);
  body.sub(neck, [0.52, 1.46, 0], [0, 0, up]);
  const head = new Parts();
  head.add(loft([{ t: -0.08, w: 0.085, d: [0.1, 0.12] }, { t: 0.1, w: 0.095, d: [0.1, 0.15] }, { t: 0.3, w: 0.07, d: [0.07, 0.1] }, { t: 0.5, w: 0.055, d: [0.055, 0.065] }, { t: 0.6, w: 0.05, d: [0.05, 0.06] }], { axis: 'x', seg, sub: 1, cap: 'round' }), o.coat);
  for (const z of [-1, 1]) {
    head.add(loft([{ t: 0, w: 0.035, d: 0.025 }, { t: 0.07, w: 0.03, d: 0.02 }, { t: 0.15, w: 0.004, d: 0.004 }], { seg: 5 }), o.coat, [-0.05, 0.08, z * 0.055], [z * 0.2, 0, -0.1]);
    head.add(ball(0.02, 5), o.hoof, [0.12, 0.05, z * 0.088]);
  }
  head.add(pipe([[-0.06, 0.13, 0], [0.06, 0.12, 0], [0.18, 0.09, 0.01]], [0.05, 0.045, 0.01], { seg: 5 }), o.mane);
  body.sub(head, [poll[0] + 0.02, poll[1] - 0.02, 0], [0, 0, up - 1.75]);
  // tail
  body.add(pipe([[-0.9, 1.42, 0], [-1.06, 1.4, 0], [-1.16, 1.15, 0], [-1.15, 0.75, 0.02], [-1.08, 0.5, 0]], [0.05, 0.07, 0.09, 0.08, 0.015], { seg: 6, curve: true, steps: 3 }), o.mane);
  // legs: upper, cannon, pastern and hoof
  const leg = (x: number, z: number, fore: boolean, hip: number, knee: number) => {
    const L1 = fore ? 0.5 : 0.52, L2 = 0.42, top = 1.18, s = fore ? -1 : 1;
    const kx = x + Math.sin(hip) * L1, ky = top - Math.cos(hip) * L1, a2 = hip + s * knee;
    const fx = kx + Math.sin(a2) * L2, fy = ky - Math.cos(a2) * L2, ex = fx + Math.sin(a2 + 0.5) * 0.13, ey = fy - Math.cos(a2 + 0.5) * 0.13;
    const hock = fore ? 0 : -0.05;
    body.add(pipe(...along([[x - (fore ? 0.02 : 0.05), top + 0.18, z * 0.85], [x + (kx - x) * 0.45, top - (top - ky) * 0.45, z], [kx + hock, ky, z], [fx, fy, z], [ex, ey, z]], fore ? [0.15, 0.095, 0.062, 0.043, 0.05] : [0.2, 0.125, 0.066, 0.045, 0.052]), { seg: Math.max(5, seg - 3), curve: true, steps: 2 }), o.coat);
    body.add(loft([{ t: -0.09, w: 0.075, d: 0.085 }, { t: 0, w: 0.055, d: 0.06 }], { seg: 7, cap: 'flat' }), o.hoof, [ex, ey, z], [0, 0, a2 * 0.8]);
  };
  leg(0.5, 0.15, true, legs[0][0], legs[0][1]);
  leg(0.5, -0.15, true, legs[1][0], legs[1][1]);
  leg(-0.62, 0.16, false, legs[2][0], legs[2][1]);
  leg(-0.62, -0.16, false, legs[3][0], legs[3][1]);
  // rearing pivots on the hind feet
  const a = o.rear ?? 0;
  if (a) p.sub(body, [-0.62 + 0.62 * Math.cos(a), -(-0.62) * -Math.sin(a) + 0, 0], [0, 0, a]);
  else p.sub(body);
  return p;
}

/** Saddle, girth, bridle and a brass pole through the middle: a galloper off the carousel. */
export function galloper(coat: THREE.Material, mane: THREE.Material, saddle: THREE.Material, trim: THREE.Material, dark: THREE.Material) {
  const p = horse({ coat, mane, hoof: trim, legs: [[0.85, 1.1], [0.45, 1.3], [-0.55, 0.1], [-0.85, 0.2]], neck: 0.95, seg: 7 });
  p.add(rbox(0.5, 0.1, 0.5, 0.05, 1), saddle, [-0.05, 1.6, 0]);
  p.add(rbox(0.1, 0.2, 0.42, 0.04, 1), saddle, [-0.28, 1.7, 0]);
  for (const z of [-1, 1]) p.add(rbox(0.34, 0.4, 0.03, 0.01, 1), saddle, [-0.05, 1.42, z * 0.29], [z * -0.12, 0, 0]);
  p.add(rbox(0.09, 0.14, 0.5, 0.04, 1), trim, [0.68, 1.45, 0], [0, 0, 0.4]);
  p.add(ball(0.03, 5), dark, [1.2, 1.9, 0]);
  return p;
}
