import * as THREE from 'three';
import { G } from '../ctx';
import { resetLamps, updateLamps } from './Lamps';
import { FESTIVE, hangBulbs, ICE, resetBulbs, string, updateBulbs, WARM } from './Bulbs';
import { Fireworks, resetSmoke, Smoke, Snowfall, Tracks } from './Weather';
import { Sleigh } from './Sleigh';
import { acrossStreet, bigTree, lightPole, lightsAlong, nutcracker, presents, scatterCheer } from './Dressing';
import { alongside } from './Rides';
import { Choir, ringCarol } from './Carols';
import { Bloom } from './Bloom';
import { PLATFORM } from '../core/Platform';
import { edgeL, edgeR, MARKS, S_MAX, SEA_S0, toWorld } from '../world/Road';

let glow: Bloom | null = null;

/** Everything that's only there at Christmas, for one course. Rebuilt with the world. */
export class Festive {
  private snow: Snowfall;
  private smoke: Smoke | null = null;
  private tracks: Tracks;
  readonly fireworks: Fireworks;
  readonly sleigh: Sleigh;
  /** One for the whole session: it outlives any one course. */
  readonly bloom = PLATFORM.mobile ? null : (glow ??= new Bloom());
  private choirs: Choir[] = [];
  private encore = 0;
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
    else this.longWay(tier);
  }

  /** The Diversion: as much of it as this stage reaches. */
  private longWay(tier: number) {
    const m = MARKS, end = Math.min(S_MAX - 4, m.end);
    const on = (s: number) => s < end;
    const lights = (a: number, b: number, step: number, skip: [number, number][] = []) => lightsAlong(a, Math.min(b, end), step, skip);
    // down from the castle, round George IV Bridge and Victoria Street
    lights(14, m.junction - 4, 18.5);
    lights(m.givb + 4, m.grassmarket - 4, 15);
    for (const [i, u] of [-5.6, 5.6].entries()) nutcracker(-4, u, i);
    // the Grassmarket: a tree on the square, and lights from it to the lands across the road
    const gs = m.grassmarket + 92, gu = 14.5;
    bigTree(gs, gu, 13, 5);
    for (const d of [-22, -11, 0, 11, 22]) string(toWorld(gs + d * 0.05, gu, 11.2), toWorld(gs + d, -edgeL(gs + d) + 0.1, 8), 1.6, 0.42, d % 2 ? WARM : FESTIVE, { size: 0.26, speed: 0.35 });
    lights(m.grassmarket + 20, m.grassmarket + 64, 21);
    presents(gs - 3, gu - 4.6, 5);
    this.choir(gs - 9, 9.6, 6, 0);
    const skip: [number, number][] = [[36, 56], [88, 118], [m.junction - 6, m.givb + 6], [m.grassmarket + 18, m.grassmarket + 74], [m.ksr - 8, m.lothian + 6]];
    if (tier === 2) return scatterCheer(20, end - 14, skip);

    // under the castle rock, and up Lothian Road
    for (let s = m.ksr + 8; s < m.lothianbend - 6; s += 17) acrossStreet(s, null, s % 2 ? WARM : ICE, 6.8, undefined, edgeR(s) + 1.2);
    lights(m.lothian + 4, m.westend - 2, 14);
    // Princes Street has nothing on its right but the gardens, so the lights hang from poles there
    for (let s = m.princes + 16, k = 0; s < m.eastend - 6 && on(s); s += 22, k++) {
      const pole = edgeR(s) + 0.5;
      const near = s > m.princes + 134 && s < m.princes + 158; // the wheel's in the way
      if (!near) {
        lightPole(s, pole, 7.4);
        acrossStreet(s, k % 2 ? (['snowflake', 'star', 'thistle', 'bell', 'bauble'] as const)[(k >> 1) % 5] : null, k % 2 ? WARM : FESTIVE, 7.6, undefined, pole);
      }
    }
    for (const [a, b] of [[m.princes + 16, m.princes + 92], [m.princes + 158, m.eastend - 8]]) alongside(a, Math.min(b, end), (s) => edgeR(s) + 0.32, { h: 2.9, every: 8, poles: true });
    // the tree Norway sends every year, on the Mound
    if (on(m.princes + 170)) {
      bigTree(m.princes + 166.5, 18.4, 17, 2, 0.2);
      this.choir(m.princes + 171, edgeR(m.princes + 171) - 2.2, 6, 3);
    }
    skip.push([m.princes + 88, m.princes + 158], [m.eastend - 8, m.leithst + 6]);
    if (tier === 3) return scatterCheer(20, end - 14, skip);

    // Leith Street, the Walk, and down to the shore
    lights(m.leithst + 6, m.picardy - 6, 17);
    lights(m.leithwalk + 21, m.foot - 8, 26);
    bigTree(m.foot + 20, -edgeL(m.foot + 20) + 2.6, 12, 7);
    this.choir(m.foot + 27, -edgeL(m.foot + 27) + 2.4, 5, 2);
    lights(m.foot + 30, m.newhaven - 4, 18);
    alongside(SEA_S0 + 2, m.end - 14, (s) => edgeR(s) + 0.28, { h: 3.4, every: 8.5 });
    skip.push([m.leithwalk + 16, m.foot - 16], [m.foot - 2, m.foot + 34], [m.end - 24, m.end + 10]);
    scatterCheer(20, m.end - 24, skip);
  }

  private royalMile() {
    lightsAlong(14, 566, 18.5);
    for (const [i, u] of [-5.6, 5.6].entries()) {
      nutcracker(-4, u, i);
      nutcracker(3, u, i + 1);
    }
    bigTree(203.5, 10.6, 11, 3);
    presents(201, 8.4, 5);
    this.choir(196.5, 7.3, 6, 0);
    this.choir(452, -6.3, 5, 1);
    scatterCheer(20, 566, [[36, 56], [88, 106], [192, 214], [224, 232], [280, 310], [334, 368], [418, 434], [484, 506]]);
  }

  private choir(s: number, u: number, n: number, tune: number) {
    this.choirs.push(new Choir(s, u, n, tune));
  }

  /** The end of a run: fireworks over the finish, and the bells. */
  celebrate(at: THREE.Vector3, big = true) {
    this.fireworks.show(at, big ? 30 : 10, big ? 14 : 7, 120);
    if (big) this.encore = 1.4;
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
    for (const c of this.choirs) c.update(sdt, camera.position);
    if (this.encore > 0 && (this.encore -= dt) <= 0) ringCarol(1, 0.035, 1.05, 8);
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
