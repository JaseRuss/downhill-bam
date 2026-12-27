import * as THREE from 'three';
import { cast, statue } from './Architecture';
import { reach } from './Humanoid';
import { color } from './Materials';
import { ball, cyl, extrude, lathe, loft, model, Parts, pipe, q, V3 } from './Model';
import { XMAS } from '../season/Season';

const TAU = Math.PI * 2;

/**
 * The Ross Fountain: thirty-odd feet of French cast iron shown at the 1862 Exhibition and bought by
 * a gunmaker for the gardens, painted bronze and gold. From the bottom: a wide low basin, a drum on
 * scrolls with mermaids at their shells, a great lobed bowl, four seated ladies (Science, Arts, Poetry
 * and Industry), and one more on tiptoe holding up a torch. Its foot is the origin.
 */
export function rossFountain() {
  return model('rossfountain', () => {
    const p = new Parts();
    const gold = color(0x9a7a45, 0.42, 0.5), deep = color(0x70572f, 0.5, 0.45), dark = color(0x24262a, 0.5, 0.2), water = color(XMAS ? 0x9fb8c8 : 0x2c3a3a, 0.06, 0.1);
    const S = q(24, 12);
    // the basin: twelve straight sides, masks where they meet
    const flat = (v: [number, number][]) => lathe(v, 12, { crease: 20 });
    p.add(flat([[5.75, -0.6], [5.75, 0.16], [5.6, 0.22]]), dark);
    p.add(flat([[5.6, 0.2], [5.5, 0.3], [5.32, 0.36], [5.3, 0.74], [5.42, 0.8], [5.62, 0.9], [5.66, 1.0], [5.6, 1.06], [5.16, 1.06], [5.1, 0.98], [5.1, 0.6]]), gold);
    p.add(cyl(5.12, 5.12, 0.02, 12), water, [0, 0.84, 0]);
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * TAU, c = Math.cos(a), s = Math.sin(a);
      p.add(ball(0.17, q(8, 5), 1.15), deep, [c * 5.5, 0.62, s * 5.5]);
      p.add(cyl(0.12, 0.16, 0.7, 6), gold, [c * 5.48, 0.55, s * 5.48]);
      // a sunk panel along each side
      const b = a + TAU / 24, m = 5.3 * Math.cos(TAU / 24) + 0.012;
      p.add(new THREE.BoxGeometry(0.02, 0.24, 2.0), deep, [Math.cos(b) * m, 0.56, Math.sin(b) * m], [0, -b, 0]);
    }
    // a dark step, then the foot and the drum
    p.add(lathe([[2.35, 0.5], [2.35, 1.22], [2.2, 1.28]], S), dark);
    p.add(lathe([[2.2, 1.26], [2.16, 1.4], [2.02, 1.46], [1.98, 1.62], [1.8, 1.72], [1.76, 1.8], [1.2, 1.84]], S), gold);
    p.add(lathe([[1.2, 1.8], [1.12, 2.1], [1.08, 3.2], [1.2, 3.42]], S), deep);
    const scroll: [number, number][] = [];
    for (let i = 0; i <= 14; i++) { const a = -1.9 + (i / 14) * 4.4; scroll.push([1.72 + Math.cos(a) * 0.42, 2.2 + Math.sin(a) * 0.42]); }
    scroll.push([1.36, 2.72], [1.42, 3.1], [1.62, 3.3], [1.62, 3.46], [0.9, 3.46], [0.9, 1.8], [1.6, 1.8]);
    const console_ = extrude(scroll, 0.5, 0.04);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TAU, c = Math.cos(a), s = Math.sin(a);
      p.add(console_, gold, null, [0, -a, 0]);
      p.add(cyl(0.2, 0.2, 0.62, q(10, 6)), deep, [c * 1.78, 2.2, s * 1.78], [0, -a, 0, ] as V3).add(ball(0.1, 6), gold, [c * 1.6, 2.95, s * 1.6]);
      for (const y of [2.75, 2.95, 3.12]) p.add(ball(0.13, 6), gold, [c * 1.52, y, s * 1.52]);
      // between the scrolls, a shell and two mermaids blowing over it
      const b = a + TAU / 8, cb = Math.cos(b), sb = Math.sin(b);
      p.add(lathe([[0.08, 2.0], [0.3, 2.08], [0.56, 2.34], [0.64, 2.5], [0.56, 2.48], [0.3, 2.3]], q(16, 9), { mod: (x, v) => 1 + (v > 0.25 ? 0.07 * Math.cos(x * 10) : 0) }), gold, [cb * 1.45, 0, sb * 1.45]);
      for (const e of [-1, 1]) {
        const f = b + e * 0.4, cf = Math.cos(f), sf = Math.sin(f);
        p.add(loft([{ t: 1.95, w: 0.2 }, { t: 2.35, w: 0.17, d: 0.15 }, { t: 2.62, w: 0.12, d: 0.1 }, { t: 2.86, w: 0.15, d: 0.12 }, { t: 3.0, w: 0.05 }], { seg: q(9, 6), sub: 1, cap: 'round' }), gold, [cf * 1.36, 0, sf * 1.36], [0, -f, 0]);
        p.add(ball(0.115, q(9, 6), 1.12), gold, [cf * 1.4, 3.1, sf * 1.4]);
        p.add(pipe([[cf * 1.38, 2.92, sf * 1.38], [Math.cos(f - e * 0.1) * 1.6, 2.8, Math.sin(f - e * 0.1) * 1.6], [Math.cos(b + e * 0.14) * 1.55, 3.0, Math.sin(b + e * 0.14) * 1.55]], 0.045, { seg: 5, bend: 0.06 }), gold);
        p.add(pipe([[cf * 1.36, 2.05, sf * 1.36], [Math.cos(f + e * 0.2) * 1.62, 2.2, Math.sin(f + e * 0.2) * 1.62], [Math.cos(f + e * 0.3) * 1.5, 1.95, Math.sin(f + e * 0.3) * 1.5]], [0.17, 0.12, 0.05], { seg: 6, curve: true, steps: 3 }), gold);
      }
    }
    // the great bowl, eight lobes and an egg-and-dart rim
    const lobes = (x: number, v: number) => 1 + 0.045 * Math.cos(x * 8) * Math.min(1, v * 1.6);
    p.add(lathe([[1.2, 3.4], [1.5, 3.46], [1.62, 3.6], [2.3, 3.78], [2.95, 4.02], [3.12, 4.16], [3.3, 4.22], [3.32, 4.36], [3.18, 4.4], [2.9, 4.3], [1.2, 4.22]], q(56, 24), { mod: lobes }), gold);
    for (let k = 0; k < q(48, 20); k++) {
      const a = (k / q(48, 20)) * TAU, r = 3.05 * (1 + 0.045 * Math.cos(a * 8));
      p.add(ball(0.09, 5, 1.5), deep, [Math.cos(a) * r, 4.06, Math.sin(a) * r]);
    }
    // the pedestal in the middle of it
    p.add(lathe([[1.1, 4.2], [1.1, 4.42], [0.85, 4.5], [0.78, 5.1], [0.86, 5.2], [0.62, 5.3], [0.55, 6.1], [0.66, 6.2]], S), deep);
    const ladies = [gold, gold, gold, gold], seated: THREE.Mesh[] = [];
    ladies.forEach((m, k) => {
      const a = (k / 4) * TAU + TAU / 8, l = new Parts(), left = k % 2 ? 1 : -1;
      const folds = (x: number, v: number) => 1 + 0.05 * Math.cos(x * 9 + v * 5) * (v < 0.6 ? 1 : 0.35);
      // the skirts over her knees; the rest of her is a real figure, posed
      l.add(loft([{ t: 0, w: 0.34, d: [0.66, -0.12] as [number, number] }, { t: 0.3, w: 0.27, d: [0.6, -0.08] }, { t: 0.5, w: 0.28, d: [0.66, 0.2] }, { t: 0.62, w: 0.27, d: [0.6, 0.22] }, { t: 0.72, w: 0.2, d: [0.24, 0.18] }, { t: 0.84, w: 0.15, d: 0.11 }], { seg: q(30, 12), sub: q(2, 1), cap: 'round', mod: folds }), m);
      l.add([ball(0.13, 8), cyl(0.05, 0.05, 0.42, 7), lathe([[0.04, 0], [0.13, 0.06], [0.15, 0.14]], 9), cyl(0.09, 0.09, 0.26, 7)][k], m, [0.45, 0.98, left * 0.22]);
      p.sub(l, [Math.cos(a) * 0.72, 4.74, Math.sin(a) * 0.72], [0, -a, 0], 1.16);
      const her = statue(cast(m, 1.74, { build: 0.9, sex: 'f', hairStyle: 'bun', legs: 'trousers', top: 'long' }), (r) => {
        for (const [hip, knee] of [[r.hipL, r.kneeL], [r.hipR, r.kneeR]]) { hip.rotation.z = 1.35; knee.rotation.z = -1.35; }
        reach(r, left > 0, [0.36, 0.02, left * 0.1]);
        reach(r, left < 0, k < 2 ? [0.36, 0.3, -left * 0.2] : [0.3, 0.06, -left * 0.26]);
        r.head.rotation.set(0, left * 0.25, -0.1);
        r.chest.rotation.y = left * 0.1;
      }, 1);
      her.position.set(Math.cos(a) * 0.68, 4.74 + 0.6 - 0.95 * 0.995 + 0.05, Math.sin(a) * 0.68);
      her.rotation.y = -a;
      seated.push(her);
      p.add(cyl(0.42, 0.5, 0.75, q(10, 6)), deep, [Math.cos(a) * 0.8, 4.76, Math.sin(a) * 0.8]);
      const b = a + TAU / 8;
      p.add(lathe([[0.1, 5.0], [0.16, 5.1], [0.5, 5.3], [0.6, 5.42], [0.6, 5.48], [0.5, 5.46]], q(16, 9), { mod: (x) => 1 + 0.03 * Math.cos(x * 12) }), gold, [Math.cos(b) * 1.1, -0.1, Math.sin(b) * 1.1]);
      p.add(loft([{ t: 4.4, w: 0.12 }, { t: 4.7, w: 0.15 }, { t: 4.92, w: 0.07 }], { seg: 7, cap: 'round' }), gold, [Math.cos(b) * 1.1, 0, Math.sin(b) * 1.1]).add(ball(0.09, 6), gold, [Math.cos(b) * 1.1, 4.98, Math.sin(b) * 1.1]);
    });
    // a sheaf of leaves, then the ball she stands on
    p.add(lathe([[0.5, 6.1], [0.62, 6.3], [0.34, 6.45], [0.3, 6.62], [0.52, 6.86], [0.46, 6.98], [0.22, 7.02], [0.24, 7.12], [0.36, 7.2], [0.3, 7.3]], q(16, 9), { mod: (x, v) => 1 + 0.09 * Math.cos(x * 8 + v * 9), cap: ['none', 'flat'] }), gold);
    const g = p.build();
    const girl = statue(cast(gold, 1.95, { build: 0.86, sex: 'f', hairStyle: 'long', legs: 'robe' }), (r) => {
      reach(r, true, [0.2, 0.78, 0.13], [0, -0.4, 1]);
      reach(r, false, [0.3, 0.1, -0.24]);
      r.head.rotation.z = 0.25;
      r.chest.rotation.z = -0.06;
    });
    girl.position.y = 7.24;
    g.add(girl, ...seated);
    const t = new Parts();
    t.add(lathe([[0.035, 0], [0.04, 0.5], [0.09, 0.58], [0.13, 0.72], [0.06, 0.76], [0.08, 0.86], [0.02, 1.02]], 9, { cap: 'round' }), gold, [0.18, 9.06, 0.12]);
    // a scarf blowing round her
    t.add(pipe([[-0.1, 8.75, -0.26], [-0.42, 8.6, -0.2], [-0.5, 8.1, 0.05], [-0.36, 7.7, 0.24], [0.05, 7.6, 0.26]], [0.03, 0.09, 0.1, 0.09, 0.03], { seg: 6, curve: true, steps: 4, flat: [1, 0.35] }), gold);
    t.build(g);
    // water off the lobes; ice, in December
    const w = new Parts(), wet = new THREE.MeshStandardMaterial({ color: 0xe8f4fb, roughness: 0.15, transparent: true, opacity: XMAS ? 0.72 : 0.34, depthWrite: false });
    wet.userData.win = 'dry';
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU, n = XMAS ? 7 : 3;
      for (let i = 0; i < n; i++) {
        const b = a + (i - (n - 1) / 2) * (XMAS ? 0.085 : 0.05), r = 3.4, c = Math.cos(b), s = Math.sin(b);
        if (XMAS) w.add(cyl(0.05, 0.005, 0.5 + ((i * 7 + k * 3) % 5) * 0.2, 5), wet, [c * r * 0.985, 4.02 - ((i * 7 + k * 3) % 5) * 0.1, s * r * 0.985]);
        else w.add(pipe([[c * r, 4.36, s * r], [c * (r + 0.22), 4.1, s * (r + 0.22)], [c * (r + 0.42), 2.6, s * (r + 0.42)], [c * (r + 0.52), 0.86, s * (r + 0.52)]], [0.025, 0.03, 0.05, 0.09], { seg: 5, curve: true, steps: 3, cap: false }), wet);
      }
    }
    w.build(g);
    return g;
  });
}
