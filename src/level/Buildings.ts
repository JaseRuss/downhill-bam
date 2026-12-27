import * as THREE from 'three';
import { RAPIER } from '../core/Physics';
import { G } from '../ctx';
import { theta, toWorld } from '../world/Road';

/** Static box collider in road space. */
export function staticBox(s: number, u: number, yCenterAbs: number, halfAcross: number, halfY: number, halfAlong: number, yaw = theta(s)) {
  const p = toWorld(s, u, 0);
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  const body = G.physics.world.createRigidBody(
    RAPIER.RigidBodyDesc.fixed().setTranslation(p.x, yCenterAbs, p.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }),
  );
  G.physics.world.createCollider(RAPIER.ColliderDesc.cuboid(halfAcross, halfY, halfAlong).setFriction(0.05).setRestitution(0.25), body);
  return body;
}
