import * as THREE from 'three';
import { Posy } from '../art/Blooms';
import { color } from '../art/Materials';
import { Parts, pipe, torus } from '../art/Model';
import { rng } from '../art/Textures';
import type { Pen } from './Mesher';
import type { ShopSpot } from './Front';

/**
 * What an Edinburgh pub puts on its front from May to October: a trough of petunias the length of the
 * fascia, spilling over, and a hanging basket by each end of the shopfront.
 */
export function baskets(pen: Pen, spot: ShopSpot, seed: number) {
  const r = rng(seed * 7 + 5), g = new THREE.Group(), at = pen.world(0, 0, 0), ax = pen.world(1, 0, 0).sub(at).normalize(), out = pen.world(0, 0, 1).sub(at).normalize();
  const iron = color(0x17191b, 0.55, 0.5), p = new Parts(), posy = new Posy(), kinds = [[2, 2, 3], [2, 2, 2], [3, 2, 2]][seed % 3];
  const kind = () => kinds[Math.floor(r() * 3)];
  g.position.copy(at);
  g.rotation.y = Math.atan2(-ax.z, ax.x);
  // everything in the wall's own terms: x along it, z out from it
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  if (seed % 4 !== 3) {
    const x0 = spot.x0 + 0.3, x1 = spot.x1 - 0.3, y = spot.top + 0.03;
    p.add(new THREE.BoxGeometry(x1 - x0, 0.17, 0.2), color(0x2a2420, 0.85), [(x0 + x1) / 2, y + 0.085, 0.2]);
    for (let x = x0 + 0.1; x < x1; x += 0.17) {
      const w = 0.42 + r() * 0.12, a = (r() - 0.5) * 1.3;
      posy.add(V(x, y + 0.1, 0.17 + r() * 0.08), V((r() - 0.5) * 0.3, 1, 0.1 + r() * 0.25).normalize(), V(Math.cos(a), 0, Math.sin(a)), V(0, 0.8, 0.6), w, 0.3 + r() * 0.18, kind(), r() < 0.5);
      // and over the front of it
      posy.add(V(x + 0.08, y + 0.2, 0.27), V((r() - 0.5) * 0.4, -0.75 - r() * 0.25, 0.42).normalize(), V(1, 0, (r() - 0.5) * 0.5).normalize(), V(0, 0.4, 0.92), w, 0.26 + r() * 0.2, kind(), r() < 0.5);
    }
  }
  if (seed % 3 !== 1) for (const x of [spot.x0 + 0.1, spot.x1 - 0.1]) {
    const y = spot.top - 0.98, z = 0.5, R = 0.17;
    p.add(pipe([[x, y + 0.42, 0.1], [x, y + 0.72, 0.16], [x, y + 0.74, z], [x, y + 0.66, z + 0.05]], 0.012, { seg: 5, bend: 0.08 }), iron);
    for (let k = 0; k < 3; k++) p.add(pipe([[x, y + 0.67, z], [x + Math.cos(k * 2.09) * R, y + 0.12, z + Math.sin(k * 2.09) * R]], 0.004, { seg: 3 }), iron);
    p.add(torus(R, 0.012, 12, 4), iron, [x, y + 0.12, z], [Math.PI / 2, 0, 0]);
    for (let k = 0; k < 24; k++) {
      const a = k * 2.39996, d = V(Math.cos(a), 0, Math.sin(a)), side = V(-d.z, 0, d.x), low = k % 2;
      if (low) posy.add(V(x + d.x * R * 0.75, y + 0.2, z + d.z * R * 0.75), V(d.x * 0.45, -0.9, d.z * 0.45).normalize(), side, d.clone().multiplyScalar(0.9).add(V(0, 0.4, 0)), 0.36 + r() * 0.08, 0.34 + r() * 0.2, kind(), r() < 0.5);
      else posy.add(V(x + d.x * R * 0.3, y + 0.1, z + d.z * R * 0.3), V(d.x * 0.6, 0.8, d.z * 0.6).normalize(), side, d.clone().multiplyScalar(0.6).add(V(0, 0.8, 0)), 0.36 + r() * 0.08, 0.28 + r() * 0.1, kind(), r() < 0.5);
    }
  }
  const blooms = posy.build(), iron_ = p.build();
  // too small to make out from the far end of the street
  for (const m of [blooms, iron_]) m.traverse((o) => { o.userData.near = 110; o.userData.casts = true; });
  g.add(blooms, iron_);
  return g;
}
