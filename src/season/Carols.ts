import * as THREE from 'three';
import { G } from '../ctx';
import { toWorld } from '../world/Road';
import { QUALITY } from '../core/Platform';
import type { Tourist } from '../props/Crowd';
import { addLamp } from './Lamps';

/** Carol singers. They sing in parts until you hit them, and each one you hit takes a voice away. */

/** [note, beats, chord root]: MIDI numbers; the chord carries on until the next one's given. */
type Note = [number, number, string?];
interface Tune { bpm: number; notes: Note[] }

const N: Record<string, number> = { c: 60, d: 62, e: 64, f: 65, g: 67, a: 69, b: 71, C: 72, D: 74, E: 76, F: 77, G: 79, G_: 55, B_: 59, A_: 57 };
/** "g:1.5/C a:.5 …": a note, how long, and the chord under it. */
const tune = (bpm: number, src: string): Tune => ({
  bpm,
  notes: src.trim().split(/\s+/).map((w) => {
    const [, n, b, c] = w.match(/^([^:]+):([\d.]+)(?:\/(\w+))?$/)!;
    return [n === '-' ? 0 : N[n], +b, c] as Note;
  }),
});

/** All long out of copyright: 1818, 1857, traditional, traditional. */
export const TUNES: Tune[] = [
  tune(112, `g:1.5/C a:.5 g:1 e:3 g:1.5 a:.5 g:1 e:3 D:2/G D:1 b:3 C:2/C C:1 g:3
    a:2/F a:1 C:1.5 b:.5 a:1 g:1.5/C a:.5 g:1 e:3 a:2/F a:1 C:1.5 b:.5 a:1 g:1.5/C a:.5 g:1 e:3
    D:2/G D:1 F:1.5 D:.5 b:1 C:3/C E:3 C:1.5 g:.5 e:1 g:1.5/G f:.5 d:1 c:5/C -:4`),
  tune(200, `e:1/C e:1 e:2 e:1 e:1 e:2 e:1 g:1 c:1.5 d:.5 e:4 f:1/F f:1 f:1.5 f:.5 f:1/C e:1 e:1 e:.5 e:.5 e:1/D d:1 d:1 e:1 d:2/G g:2
    e:1/C e:1 e:2 e:1 e:1 e:2 e:1 g:1 c:1.5 d:.5 e:4 f:1/F f:1 f:1.5 f:.5 f:1/C e:1 e:1 e:.5 e:.5 g:1/G g:1 f:1 d:1 c:4/C -:4`),
  tune(172, `g:1.5/C f:.5 e:1 d:1 c:1 d:1/G e:1/C c:1 d:.5/G e:.5 f:.5 d:.5 e:1.5/C d:.5 c:1 B_:1/G c:2/C
    g:1.5/C f:.5 e:1 d:1 c:1 d:1/G e:1/C c:1 d:.5/G e:.5 f:.5 d:.5 e:1.5/C d:.5 c:1 B_:1/G c:2/C
    d:1.5/G e:.5 f:1 d:1 e:1.5/C f:.5 g:1 d:1/G e:.5/C f:.5 g:1 a:.5/D b:.5 C:1 b:1/G a:1/D g:2/G
    g:1.5/C f:.5 e:1 d:1 c:1 d:1/G e:1/C c:1 a:.5/F a:.5 a:.5 a:.5 g:1.5/C f:.5 e:1 d:1/G c:3/C -:4`),
  tune(156, `g:1/C C:1 C:.5 D:.5 C:.5 b:.5 a:1/F a:1 a:1 D:1/D D:.5 E:.5 D:.5 C:.5 b:1/G g:1 g:1
    E:1/E E:.5 F:.5 E:.5 D:.5 C:1/A a:1 g:.5/C g:.5 a:1/F D:1/G b:1 C:3/C -:3`),
];

const CHORDS: Record<string, number[]> = {
  C: [48, 55, 60, 64], F: [53, 57, 60, 65], G: [43, 55, 59, 62], D: [50, 57, 60, 66], E: [52, 56, 59, 64], A: [45, 57, 60, 64],
};
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);

export class Choir {
  private at: THREE.Vector3;
  private singers: Tourist[] = [];
  private tune: Tune;
  private i = 0;
  private wait = 1;
  private chord = 'C';
  private done = false;

  constructor(s: number, u: number, n: number, which: number) {
    this.at = toWorld(s, u, 1.5);
    this.tune = TUNES[which % TUNES.length];
    n = Math.max(3, Math.round(n * QUALITY.crowd));
    const side = Math.sign(u) || 1, R = 0.42 * n;
    for (let i = 0; i < n; i++) {
      // an arc, open towards the traffic
      const a = (i / (n - 1) - 0.5) * 2.3;
      const t = G.crowd.tourist(s + Math.sin(a) * R, u + side * (Math.cos(a) * R * 0.55 - 0.4), 'caroller', 0, 'Carol Singer', 150);
      t.lookAt(toWorld(s - R * 0.6, u - side * R * 1.6, 0));
      this.singers.push(t);
    }
    addLamp(toWorld(s, u - side * 0.5, 1.7), 0xffb35c, 1.3, 6.5);
  }

  update(dt: number, ear: THREE.Vector3) {
    if (!this.done && this.singers.every((t) => t.scored)) {
      this.done = true;
      G.scoring.award('SILENT NIGHT!', 1500, this.at.clone().add(new THREE.Vector3(0, 1.4, 0)), true, 'big');
      G.commentary.say('silentnight', true);
    }
    const d = this.at.distanceTo(ear);
    const up = this.singers.filter((t) => t.standing).length;
    if (d > 85) return;
    this.wait -= dt;
    if (this.wait > 0) return;
    const [note, beats, chord] = this.tune.notes[this.i];
    this.i = (this.i + 1) % this.tune.notes.length;
    const len = (beats * 60) / this.tune.bpm;
    this.wait += len;
    if (chord) this.chord = chord;
    if (!note || !up) return;
    const vol = (0.085 / (1 + (d / 16) ** 2)) * (up / this.singers.length);
    if (vol < 0.002) return;
    // the tune on top, then as many parts under it as there are folk left to sing them
    G.sfx.sing(hz(note), len, vol);
    const under = CHORDS[this.chord].filter((c) => c < note);
    const parts = under.length > 2 ? [under[under.length - 1], under[0], under[1]] : under;
    parts.slice(0, up - 1).forEach((c, k) => G.sfx.sing(hz(c), len, vol * (k === 1 ? 0.8 : 0.5)));
  }
}

/** A tune on handbells, once through. Returns how long it lasts. */
export function ringCarol(which: number, gain: number, speed = 1, bars = Infinity) {
  let t = 0.1, beats = 0;
  for (const [note, b] of TUNES[which % TUNES.length].notes) {
    if (beats > bars * 4) break;
    if (note) {
      G.sfx.bell(hz(note + 12), gain, t, 1.6);
      if (Number.isInteger(beats) && beats % 4 === 0) G.sfx.bell(hz(note), gain * 0.7, t, 2.2);
    }
    t += (b * 60) / TUNES[which % TUNES.length].bpm / speed;
    beats += b;
  }
  return t;
}
