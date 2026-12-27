import * as THREE from 'three';
import { G } from '../ctx';
import { RAPIER } from '../core/Physics';
import { color, M } from '../art/Materials';
import { sbox } from '../art/Architecture';
import { Parts } from '../art/Model';
import { rng } from '../art/Textures';
import { grow, isBare, KINDS } from '../art/Trees';
import { bulb, WARM } from '../season/Bulbs';
import { XMAS } from '../season/Season';
import { addStatic } from './Batcher';
import { planted } from './Forest';
import { theta, toWorld } from './Road';

/** A tree in the pavement, in its square of setts: `h` metres tall, with lights along the boughs in December. */
export function streetTree(s: number, u: number, h: number, kind: number, seed: number) {
  const r = rng(seed * 53 + 9), at = toWorld(s, u, 0), yaw = r() * 6.283, k = h / KINDS[kind].h;
  planted.push({ x: at.x, y: at.y - 0.08, z: at.z, h, kind, yaw, warm: 0.15 + r() * 0.5, light: 0.4 + r() * 0.6 });

  // the pit: a granite edge, setts, and bare earth round the foot
  const g = new THREE.Group(), p = new Parts(), W = 0.95, edge = M.surface('kerb', { uv: 1.2 });
  g.position.copy(at);
  g.rotation.y = theta(s);
  p.add(sbox(W * 2, 0.12, W * 2, 1), M.surface('setts', { uv: 2.4 }), [0, -0.035, 0]);
  for (const q of [-1, 1]) {
    p.add(sbox(0.14, 0.14, W * 2 + 0.28, 1), edge, [q * (W + 0.07), -0.03, 0]);
    p.add(sbox(W * 2, 0.14, 0.14, 1), edge, [0, -0.03, q * (W + 0.07)]);
  }
  p.add(new THREE.CylinderGeometry(0.4, 0.46, 0.1, 14), color(0x33261a, 1), [0, 0.0, 0]);
  p.build(g);
  addStatic(g);

  const b = G.physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(at.x, at.y + 2, at.z));
  G.physics.world.createCollider(RAPIER.ColliderDesc.cylinder(2, 0.2 * k + 0.08).setFriction(0.05).setRestitution(0.3), b);

  if (!XMAS || !isBare(kind)) return;
  // warm lights wound up the stem and out along the bigger boughs
  const m = new THREE.Matrix4().compose(new THREE.Vector3(at.x, at.y - 0.08, at.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(k, k, k));
  const q = new THREE.Vector3(), d = new THREE.Vector3(), e = new THREE.Vector3(), f = new THREE.Vector3();
  let left = 420;
  for (const run of grow(kind).runs) {
    if (run.p.length < 3 || left < 0) continue;
    let turn = r() * 6, over = 0;
    for (let i = 0; i < run.p.length - 1 && left > 0; i++) {
      const a = run.p[i], c = run.p[i + 1], len = a.distanceTo(c) * k, rad = (run.r[i] + run.r[i + 1]) / 2;
      if (rad * k < 0.012) break;
      const gap = rad > 0.12 ? 0.075 : 0.16;
      d.subVectors(c, a).normalize();
      e.set(d.y, -d.x, 0.3).cross(d).normalize();
      f.crossVectors(d, e);
      for (over += len; over > gap; over -= gap) {
        const t = 1 - over / Math.max(len, 1e-3);
        turn += rad > 0.12 ? 0.95 : 1.9;
        q.lerpVectors(a, c, Math.max(0, Math.min(1, t))).addScaledVector(e, Math.cos(turn) * (rad + 0.02 / k)).addScaledVector(f, Math.sin(turn) * (rad + 0.02 / k)).applyMatrix4(m);
        if (q.y > at.y + 0.5) { bulb(q, WARM[0], 0.075, 0, r()); left--; }
      }
    }
  }
}
