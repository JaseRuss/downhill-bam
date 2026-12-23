import * as THREE from 'three';
import { G } from '../ctx';
import { resetLamps, updateLamps } from './Lamps';
import { hangBulbs, resetBulbs, updateBulbs } from './Bulbs';
import { bigTree, lightsAlong, nutcracker, presents, scatterCheer } from './Dressing';

/** Everything that's only there at Christmas, for one course. Rebuilt with the world. */
export class Festive {
  constructor(private scene: THREE.Scene) {
    resetLamps();
    resetBulbs();
  }

  /** Put the decorations up, once the course is built and before its scenery is merged. */
  dress(tier: number) {
    if (tier === 1) this.royalMile();
  }

  private royalMile() {
    lightsAlong(14, 566, 18.5);
    for (const [i, u] of [-5.6, 5.6].entries()) {
      nutcracker(-4, u, i);
      nutcracker(3, u, i + 1);
    }
    bigTree(203.5, 10.6, 11, 3);
    presents(201, 8.4, 5);
    scatterCheer(20, 566, [[36, 56], [88, 106], [200, 214], [224, 232], [280, 310], [334, 368], [418, 434], [484, 506]]);
  }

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
