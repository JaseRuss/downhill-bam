import * as THREE from 'three';
import { G } from '../ctx';
import { resetLamps, updateLamps } from './Lamps';
import { hangBulbs, resetBulbs, updateBulbs } from './Bulbs';
import { Fireworks, resetSmoke, Smoke, Snowfall, Tracks } from './Weather';
import { Sleigh } from './Sleigh';
import { bigTree, lightsAlong, nutcracker, presents, scatterCheer } from './Dressing';

/** Everything that's only there at Christmas, for one course. Rebuilt with the world. */
export class Festive {
  private snow: Snowfall;
  private smoke: Smoke | null = null;
  private tracks: Tracks;
  readonly fireworks: Fireworks;
  readonly sleigh: Sleigh;
  private sprayT = 0;

  constructor(private scene: THREE.Scene) {
    resetLamps();
    resetBulbs();
    resetSmoke();
    this.snow = new Snowfall(scene);
    this.tracks = new Tracks(scene);
    this.fireworks = new Fireworks(scene);
    this.sleigh = new Sleigh(scene);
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
    this.smoke = new Smoke(this.scene);
    G.terrain.bakeLamps();
  }

  /** `dt` is real time, `sdt` the game's (slower in a slow-motion moment). */
  update(dt: number, sdt: number, camera: THREE.PerspectiveCamera, pixels: number) {
    const fog = (this.scene.fog as THREE.FogExp2).density;
    updateLamps(camera);
    updateBulbs(dt, camera, pixels, fog);
    this.snow.update(sdt, camera, pixels);
    this.smoke?.update(dt, camera, pixels, fog);
    this.tracks.update();
    this.fireworks.update(sdt, camera, pixels);
    this.sleigh.update(sdt, camera);
    this.spray(sdt);
  }

  /** Snow thrown up by the wheels. */
  private spray(dt: number) {
    const t = G.trolley;
    if (!t || !t.launched || t.ejected || t.splashed || !t.grounded || t.speed < 4) return;
    this.sprayT -= dt * Math.min(3, t.speed / 9);
    if (this.sprayT > 0) return;
    this.sprayT = 0.09;
    const back = t.forwardDir.multiplyScalar(-0.55).add(t.position);
    back.y = G.terrain.heightAt(back.x, back.z) + 0.12;
    G.fx.dust(back, 0.28 + Math.min(0.4, t.speed * 0.016), 0xcfdaf0, 1);
  }
}
