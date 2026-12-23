import * as THREE from 'three';
import { G } from '../ctx';
import { resetLamps, updateLamps } from './Lamps';
import { hangBulbs, resetBulbs, updateBulbs } from './Bulbs';

/** Everything that's only there at Christmas, for one course. Rebuilt with the world. */
export class Festive {
  constructor(private scene: THREE.Scene) {
    resetLamps();
    resetBulbs();
  }

  /** Put the decorations up, once the course is built and before its scenery is merged. */
  dress(_tier: number) {}

  /** Once everything's placed: hang the lights and bake their glow into the street. */
  finish() {
    hangBulbs(this.scene);
    G.terrain.bakeLamps();
  }

  update(dt: number, _sdt: number, camera: THREE.PerspectiveCamera, pixels: number) {
    updateLamps(camera);
    updateBulbs(dt, camera, pixels, (this.scene.fog as THREE.FogExp2).density);
  }
}
