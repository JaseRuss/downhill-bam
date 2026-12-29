import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { M, color, mapMat } from './Materials';
import { ball, crease, cyl, extrude, lathe, loft, model, Parts, pipe, q, rbox, torus, V3, Ring } from './Model';
import {
  FINE, OCTA, UNIT, archFrame, archSlab, band, battlements, corbels, dressed, drum, gable, moulding, pinnacle, planar, ringBattlements, roof, sbox, spire,
} from './Architecture';
import { clockTex, rng, saltireTex } from './Textures';
import { XMAS } from '../season/Season';
import { dry } from '../season/Winter';
import { passengers, SEAT_W, SEATS } from './Interiors';

/**
 * More landmarks: the Mercat Cross, the Tron, the Tolbooth, Holyrood, the market stalls, and the
 * long course's hotels, wheel, lighthouse, train, fountain and galleries. Same rule as Landmarks.ts:
 * each model keeps the local frame and footprint its set piece always had.
 */
const HALF = Math.PI / 2;
const DARK = () => color(0x0b0c0e, 0.9);
const GLASS = () => color(0x1e2a33, 0.2, 0.4);
let clockMat: THREE.Material | null = null;
export const clock = () => (clockMat ??= new THREE.MeshStandardMaterial({ map: clockTex(), roughness: 0.5, ...(XMAS ? { emissive: 0xffe2b4, emissiveMap: clockTex(), emissiveIntensity: 0.85 } : null) }));

/** A sash window standing on `at`, looking out along `yaw` (0 = +Z): glass, sill, lintel, and on desktop a surround. */
export function win(p: Parts, at: V3, yaw: number, w: number, h: number, trim: THREE.Material, o: { ped?: boolean; round?: boolean } = {}) {
  const s = new Parts();
  if (o.round) {
    s.add(archSlab(w, h - w / 2, 0.05, 0.5), GLASS(), [0, 0, 0.02]);
    s.add(archFrame(w, h - w / 2, 0.14, 0.14, 0.5), trim, [0, 0, 0.05]);
  } else {
    s.add(UNIT, GLASS(), [0, h / 2, 0.02], null, [w, h, 0.04]);
    s.add(UNIT, trim, [0, h + 0.08, 0.05], null, [w + 0.26, 0.16, 0.12]);
    if (FINE) for (const sx of [-1, 1]) s.add(UNIT, trim, [sx * (w / 2 + 0.06), h / 2, 0.04], null, [0.12, h, 0.08]);
  }
  s.add(UNIT, trim, [0, -0.06, 0.07], null, [w + 0.3, 0.12, 0.18]);
  if (FINE) {
    s.add(UNIT, trim, [0, h * 0.5, 0.045], null, [0.05, o.round ? h * 0.8 : h, 0.04]);
    s.add(UNIT, trim, [0, h * 0.5, 0.045], null, [w, 0.05, 0.04]);
    if (o.ped) s.add(extrude([[-w / 2 - 0.22, 0], [w / 2 + 0.22, 0], [0, 0.42]], 0.12), trim, [0, h + 0.16, 0.06]);
  }
  p.sub(s, at, [0, yaw, 0]);
}

/** A round column with a base, a little entasis and a square abacus, `h` tall from y = 0. */
export function column(r: number, h: number, seg = q(12, 7)) {
  return lathe([[r * 1.35, 0], [r * 1.35, h * 0.02], [r * 1.12, h * 0.04], [r, h * 0.06], [r * 1.02, h * 0.4], [r * 0.86, h * 0.93], [r * 1.05, h * 0.95], [r * 1.25, h * 0.975], [r * 1.25, h]], seg, { cap: 'none' });
}

/** An iron railing along X: bars with spear heads between two rails, `h` tall from y = 0. */
export function railing(p: Parts, len: number, h: number, at: V3, yaw = 0, o: { gap?: number; tip?: THREE.Material; mat?: THREE.Material } = {}) {
  const iron = o.mat ?? M.black(), gap = (o.gap ?? 0.18) * (FINE ? 1 : 2);
  const s = new Parts();
  const n = Math.max(2, Math.round(len / gap));
  for (let i = 0; i <= n; i++) {
    const x = -len / 2 + (i / n) * len;
    s.add(UNIT, iron, [x, h / 2, 0], null, [0.03, h, 0.03]);
    if (o.tip) s.add(OCTA, o.tip, [x, h + 0.05, 0], null, [0.035, 0.1, 0.035]);
  }
  for (const y of [0.18, h - 0.14]) s.add(UNIT, iron, [0, y, 0], null, [len, 0.05, 0.045]);
  p.sub(s, at, [0, yaw, 0]);
}

// =====================================================================
// The Mercat Cross
// =====================================================================
/** The eight-sided drum: arcaded panels with painted medallions. 2.6 m tall, centred. */
export function mercatDrumModel() {
  return model('mercatdrum', () => {
    const p = new Parts();
    const stone = M.stone(36, 54, 31), pale = dressed(36, 62), gold = M.gold();
    p.add(lathe([[2.14, -1.3], [2.14, -1.1], [2.0, -1.0], [2.0, 1.0], [2.14, 1.14], [2.14, 1.3]], 8, { cap: 'flat', crease: 30, uv: [2, 0.35] }), stone);
    p.add(cyl(2.24, 2.24, 0.16, 8), pale, [0, 1.38, 0]);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8, c = Math.cos(a), s = Math.sin(a);
      p.add(cyl(0.42, 0.42, 0.06, q(14, 8)), color([0xc4161c, 0x1b4f9c, 0xd8a93a, 0x2b8a3e][i % 4], 0.5), [c * 1.86, 0.3, s * 1.86], [0, -a, HALF]);
      if (FINE) {
        p.add(torus(0.44, 0.035, q(14, 8), 4), gold, [c * 1.88, 0.3, s * 1.88], [0, HALF - a, 0]);
        p.add(archFrame(1.2, 0.95, 0.08, 0.08, 0.5), pale, [c * 1.85, -0.75, s * 1.85], [0, HALF - a, 0]);
      }
      // a wee turret on each corner
      const va = (i / 8) * Math.PI * 2;
      p.add(lathe([[0.16, 1.3], [0.16, 1.7], [0.2, 1.74], [0.0001, 2.0]], 6, { cap: 'none' }), pale, [Math.cos(va) * 2.05, 0, Math.sin(va) * 2.05]);
    }
    return p.build();
  });
}

/** A drum of the shaft, 1.7 m tall, centred. */
export function mercatShaftModel() {
  return model('mercatshaft', () => {
    const p = new Parts();
    p.add(lathe([[0.3, -0.85], [0.3, -0.76], [0.25, -0.7], [0.24, 0.72], [0.29, 0.78], [0.29, 0.85]], 8, { cap: 'flat', crease: 30, uv: [1, 0.25] }), M.stone(36, 60, 32));
    return p.build();
  });
}

/** The capital the unicorn stands on. 0.4 m tall, centred. */
export function mercatCapitalModel() {
  return model('mercatcap', () => {
    const p = new Parts();
    const pale = dressed(36, 66);
    p.add(lathe([[0.26, -0.2], [0.3, -0.12], [0.36, -0.08], [0.52, 0.06], [0.52, 0.1]], q(12, 8), { cap: 'flat' }), pale);
    p.add(rbox(1.0, 0.1, 1.0, 0.02, 1), pale, [0, 0.15, 0]);
    return p.build();
  });
}

/** The unicorn, rampant, gilt horn and mane, a saltire shield at its chest. Faces +Z; 1.2 m, centred. */
export function unicornModel() {
  const g = model('unicorn', () => {
    const p = new Parts();
    const white = M.white(), gold = M.gold();
    // haunches to chest, reared up
    p.add(loft([{ t: -0.42, w: 0.13, d: 0.14 }, { t: -0.28, w: 0.19, d: 0.21 }, { t: 0.05, w: 0.16, d: 0.18 }, { t: 0.3, w: 0.17, d: 0.2 }, { t: 0.42, w: 0.12, d: 0.14 }], { axis: 'z', seg: q(12, 6), sub: 1, cap: 'round' }), white, [0, 0.08, -0.02], [-0.95, 0, 0]);
    p.add(pipe([[0, 0.38, 0.2], [0, 0.6, 0.3], [0, 0.82, 0.34]], [0.13, 0.1, 0.085], { curve: true, seg: q(8, 5) }), white);
    p.add(loft([{ t: -0.1, w: 0.085, d: 0.1 }, { t: 0.06, w: 0.08, d: 0.095 }, { t: 0.26, w: 0.05, d: 0.06 }], { axis: 'z', seg: q(10, 6), sub: 1, cap: 'round' }), white, [0, 0.86, 0.4], [0.35, 0, 0]);
    for (const x of [-0.06, 0.06]) p.add(OCTA, white, [x, 0.98, 0.34], null, [0.025, 0.07, 0.025]);
    // the horn, with a twist to it
    p.add(lathe([[0.035, 0], [0.0001, 0.46]], 6, { mod: (a, v) => 1 + 0.25 * Math.sin(a * 2 + v * 14) }), gold, [0, 0.96, 0.46], [0.75, 0, 0]);
    p.add(pipe([[0, 0.95, 0.3], [0, 0.72, 0.18], [0, 0.5, 0.06]], [0.03, 0.045, 0.03], { curve: true, seg: 5, flat: [0.5, 1.4] }), gold);
    for (const x of [-0.1, 0.1]) {
      // forelegs pawing the air, hind legs braced
      p.add(pipe([[x, 0.32, 0.26], [x, 0.36, 0.5], [x, 0.2, 0.56]], [0.05, 0.04, 0.03], { seg: 5, bend: 0.06 }), white);
      p.add(pipe([[x * 1.3, -0.2, -0.18], [x * 1.3, -0.36, -0.02], [x * 1.3, -0.58, -0.1]], [0.07, 0.05, 0.035], { seg: 5, bend: 0.06 }), white);
      p.add(rbox(0.07, 0.05, 0.1, 0.015, 1), gold, [x * 1.3, -0.585, -0.07]);
    }
    p.add(pipe([[0, -0.2, -0.28], [0, 0.0, -0.46], [0, -0.3, -0.52]], [0.025, 0.03, 0.05], { curve: true, seg: 5 }), white);
    p.add(extrude([[-0.24, 0.26], [0.24, 0.26], [0.24, 0], [0, -0.3], [-0.24, 0]], 0.04, 0.008), gold, [0, 0.2, 0.5]);
    return p.build();
  });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.3), mapMat(saltireTex()));
  face.position.set(0, 0.3, 0.523);
  g.add(face);
  return g;
}

// =====================================================================
// The Tron Kirk
// =====================================================================
/**
 * Nave 12 m across (the street is on -X), `len` long, walls `top` high; the steeple stands forward
 * of it at x = -3.25, 46 m to the ball. Its clock looks over the street.
 */
export function tronKirkModel(len: number, top: number) {
  const p = new Parts();
  const stone = M.stone(25, 36, 41), pale = dressed(27, 46), mid = dressed(25, 38), leadC = color(0x2f3a45, 0.6, 0.3), dark = DARK();
  // built with the street on +X, then mirrored
  p.add(sbox(12, top, len), stone, [0, top / 2, 0]);
  p.add(roof(12.6, 4.6, len, { ends: false }), M.slate(), [0, top + 0.3, 0]);
  for (const sz of [-1, 1]) p.add(gable(12.3, 4.6, 0.5, false, 0.65), stone, [0, top, sz * (len / 2 - 0.25)]);
  p.add(moulding(len, 0.34, 0.44), pale, [6, top - 0.44, 0]);
  p.add(planar(extrude([[0, 0], [0.3, 0], [0.1, 1.3], [0, 1.3]], len)), stone, [6, 0, 0]);
  for (let z = -len / 2 + 3; z < len / 2 - 2; z += 4) {
    p.add(sbox(0.35, top - 0.5, 0.8), stone, [6.1, (top - 0.5) / 2, z - 2]);
    if (Math.abs(z) < 4) continue;
    win(p, [6.02, top * 0.55 - 3, z], HALF, 1.6, 6.8, pale, { round: true });
    if (FINE) p.add(UNIT, pale, [6.12, top * 0.55 + 3.9, z], null, [0.16, 0.5, 0.36]);
  }
  // the steeple
  const t = new Parts();
  t.add(sbox(5.5, 26, 5.5), stone, [0, 13, 0]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) t.add(sbox(0.8, 25.4, 0.8), stone, [sx * 2.5, 12.7, sz * 2.5]);
  for (const y of [9, 17.6]) band(t, pale, y, 5.5, 0.22, 0.3);
  band(t, pale, 25.3, 5.5, 0.4, 0.7);
  for (let k = 0; k < 4; k++) {
    const f = new Parts();
    for (const x of [-0.9, 0.9]) {
      f.add(archSlab(1.0, 2.6, 0.1, 0.5), dark, [x, 11.6, 2.75]);
      f.add(archFrame(1.0, 2.6, 0.14, 0.2, 0.5), pale, [x, 11.6, 2.8]);
      if (FINE) for (let i = 0; i < 5; i++) f.add(UNIT, mid, [x, 11.9 + i * 0.5, 2.78], [0.6, 0, 0], [0.95, 0.05, 0.28]);
    }
    f.add(torus(1.1, 0.1, q(20, 12), 5), M.gold(), [0, 21, 2.8]);
    if (k !== 1) f.add(cyl(1.0, 1.0, 0.06, q(20, 12)), color(0xe8e2d0, 0.6), [0, 21, 2.76], [HALF, 0, 0]);
    // a balustrade between corner obelisks
    for (let i = -4; i <= 4; i++) f.add(lathe([[0.07, 26], [0.11, 26.25], [0.06, 26.6], [0.09, 26.8]], 5, { cap: 'none' }), pale, [i * 0.52, 0, 2.6]);
    f.add(UNIT, pale, [0, 26.86, 2.6], null, [5.0, 0.12, 0.26]);
    t.sub(f, null, [0, (k * Math.PI) / 2, 0]);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) pinnacle(t, pale, [sx * 2.55, 26, sz * 2.55], 0.6, 2.6, { plain: true });
  // the doorway to the street
  t.add(archSlab(2.0, 2.9, 0.1, 0.5), M.wood(24, 22, 6), [2.76, 0.6, 0], [0, HALF, 0]);
  t.add(archFrame(2.0, 2.9, 0.3, 0.3, 0.5), pale, [2.78, 0.6, 0], [0, HALF, 0]);
  t.add(extrude([[-1.7, 0], [1.7, 0], [0, 1.0]], 0.3), pale, [2.8, 5.0, 0], [0, HALF, 0]);
  // an eight-sided stage, then the spire and its gilt ball
  const o8: V3 = [0, Math.PI / 8, 0];
  t.add(lathe([[2.6, 26], [2.35, 26.5], [2.05, 31.4], [2.3, 31.7], [2.3, 32]], 8, { cap: 'none', crease: 30, uv: [2, 0.75] }), stone, null, o8);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    t.add(archSlab(0.7, 2.2, 0.08, 0.5), dark, [Math.sin(a) * 2.06, 27.6, Math.cos(a) * 2.06], [0, a, 0]);
  }
  t.add(lathe([[2.2, 32], [1.7, 33], [0.16, 45.6], [0.0001, 45.9]], 8, { cap: 'none', crease: 30 }), leadC, null, o8);
  t.add(ball(0.32, q(12, 8)), M.gold(), [0, 46.2, 0]);
  t.add(cyl(0.03, 0.03, 1.6, 5), M.gold(), [0, 47.2, 0]);
  t.add(extrude([[-0.5, 0], [0.3, 0], [0.3, 0.12], [0.55, -0.02], [0.3, -0.16], [0.3, -0.04], [-0.5, -0.04]], 0.03), M.gold(), [0, 47.6, 0]);
  p.sub(t, [3.25, 0, 0]);
  const out = new Parts();
  out.sub(p, null, null, [-1, 1, 1]);
  const g = out.build();
  const cf = new THREE.Mesh(new THREE.CircleGeometry(1.0, 24), clock());
  cf.position.set(-6.07, 21, 0);
  cf.rotation.y = -HALF;
  g.add(cf);
  return g;
}

// =====================================================================
// The Canongate Tolbooth
// =====================================================================
/** The Tolbooth: a 10 x 20 m block `top` high (street on +X) and its turreted tower at (3, -4). */
export function tolboothModel(top: number) {
  const p = new Parts();
  const stone = M.stone(32, 42, 71), pale = dressed(32, 52), dark = DARK(), slate = M.slate();
  p.add(sbox(10, top, 20), stone, [0, top / 2, 0]);
  p.add(roof(10.5, 4, 20, { ends: false }), slate, [0, top + 0.3, 0]);
  for (const sz of [-1, 1]) p.add(gable(10.3, 4, 0.5, true, 0.65), stone, [0, top, sz * 9.75]);
  p.add(moulding(20, 0.3, 0.4), pale, [5, top - 0.4, 0]);
  for (const z of [1.5, 5, 8.2]) {
    for (const y of [top - 3.4, top - 7.2]) if (y > 3) win(p, [5.02, y, z], HALF, 1.1, 1.9, pale);
    // dormers breaking the wallhead
    p.add(gable(1.8, 1.5, 0.4, true, 0.2), stone, [4.9, top, z], [0, HALF, 0]);
    p.add(UNIT, GLASS(), [5.11, top + 0.75, z], null, [0.04, 0.9, 0.7]);
  }
  // the forestair up to the first-floor door
  p.add(sbox(1.4, 3.2, 4.6), stone, [5.7, 1.6, 5.4]);
  for (let i = 0; i < 6; i++) p.add(sbox(1.4, 3.2 - i * 0.5, 0.6), stone, [5.7, (3.2 - i * 0.5) / 2, 8 + i * 0.6]);
  p.add(UNIT, M.wood(24, 22, 6), [5.03, 4.3, 5], null, [0.06, 2.1, 1.1]);
  // the tower: a pend through its foot, a bell-cast spire between two corbelled turrets
  const t = new Parts();
  t.add(sbox(4, 20, 6), stone, [0, 10, 0]);
  t.add(archSlab(2.4, 2.4, 0.1, 0.5), dark, [2.02, 0.5, 0], [0, HALF, 0]);
  t.add(archFrame(2.4, 2.4, 0.3, 0.26, 0.5), pale, [2.03, 0.5, 0], [0, HALF, 0]);
  for (const y of [6.4, 13.2]) t.add(moulding(6, 0.2, 0.28), pale, [2, y, 0]);
  for (const y of [7.5, 10.8, 14.4]) win(t, [2.02, y, 0], HALF, 0.8, 1.5, pale);
  corbels(t, pale, [2.15, 19.5, -3], [2.15, 19.5, 3], 0.3, 0.6);
  battlements(t, stone, [2.2, 19.7, -3], [2.2, 19.7, 3], { h: 0.5, base: 0.5, t: 0.35, w: 0.6, gap: 0.4 });
  for (const z of [-2.6, 2.6]) {
    t.add(lathe([[0.1, 15.4], [0.5, 16], [0.9, 16.6], [0.9, 19.6], [1.0, 19.7], [1.0, 19.9]], q(12, 7), { cap: 'none', uv: [1, 0.6] }), stone, [2.2, 0, z]);
    t.add(spire(1.02, 2.8, q(12, 7)), slate, [2.2, 19.9, z]);
    t.add(ball(0.1, 6), M.gold(), [2.2, 22.8, z]);
    t.add(UNIT, dark, [3.1, 18, z], null, [0.06, 0.9, 0.14]);
  }
  t.add(roof(4.3, 7, 6.3, { hip: 2.7 }), slate, [0, 20, 0]);
  t.add(cyl(0.03, 0.03, 1.2, 5), M.gold(), [0, 27.5, 0]);
  t.add(ball(0.12, 6), M.gold(), [0, 27.1, 0]);
  p.sub(t, [3, 0, -4]);
  return p.build();
}

/** The Tolbooth's clock on its bracket: a gilt case, a face each side. 1.3 m square, centred. */
export function tolboothClockModel() {
  const g = model('tolclock', () => {
    const p = new Parts();
    const gold = M.gold(), iron = color(0x18211e, 0.42, 0.2), lead = color(0x6f7a80, 0.55, 0.3);
    p.add(rbox(1.16, 1.16, 0.4, 0.03, 1), iron, [0, -0.04, 0]);
    // gilt fillets round each face, a moulded base and cornice, an ogee lead roof with a finial
    for (const sz of [-1, 1]) for (const [x, y, w, h] of [[0, 0.5, 1.12, 0.045], [0, -0.58, 1.12, 0.045], [-0.54, -0.04, 0.045, 1.12], [0.54, -0.04, 0.045, 1.12]]) p.add(UNIT, gold, [x, y, sz * 0.205], null, [w, h, 0.03]);
    p.add(rbox(1.26, 0.09, 0.5, 0.02, 1), iron, [0, -0.66, 0]);
    p.add(rbox(1.3, 0.1, 0.54, 0.02, 1), iron, [0, 0.58, 0]);
    p.add(rbox(1.22, 0.04, 0.46, 0.01, 1), gold, [0, 0.52, 0]);
    p.add(loft([{ t: 0.62, w: 0.26, d: 0.64 }, { t: 0.7, w: 0.22, d: 0.52 }, { t: 0.84, w: 0.19, d: 0.42 }, { t: 0.96, w: 0.13, d: 0.22 }, { t: 1.02, w: 0.06, d: 0.07 }], { seg: 16, cap: 'flat' }), lead);
    p.add(ball(0.075, 10), gold, [0, 1.09, 0]);
    p.add(lathe([[0.025, 1.14], [0.012, 1.34], [0.0001, 1.36]], 5, { cap: 'none' }), gold);
    for (const sz of [-1, 1]) p.add(torus(0.5, 0.03, q(24, 12), 5), gold, [0, -0.04, sz * 0.21]);
    return p.build();
  });
  for (const sz of [-1, 1]) {
    const f = new THREE.Mesh(new THREE.CircleGeometry(0.5, 32), clock());
    f.position.set(0, -0.04, sz * 0.206);
    if (sz < 0) f.rotation.y = Math.PI;
    g.add(f);
  }
  return g;
}

// =====================================================================
// Holyrood
// =====================================================================
/** A thistle in the flat, about 0.8 m high about its middle: a scaly bulb, a tuft, a stem and a pair of jagged leaves. */
function thistle(p: Parts, body: THREE.Material, tuft: THREE.Material, at: V3, k = 1, leaves = true) {
  const s = new Parts();
  s.add(pipe([[0, -0.42, 0], [0.012, -0.28, 0], [0, -0.1, 0]], 0.022, { seg: 6, curve: true, steps: 3 }), body);
  s.add(ball(0.135, q(16, 9), 1, 0.95, 0.62), body, [0, -0.02, 0]);
  if (FINE) for (let r = 0; r < 3; r++) for (let i = -2; i <= 2; i++) {
    // its scales, each row set between the ones below
    const a = (i + (r % 2) * 0.5) * 0.52, y = -0.09 + r * 0.065, w = 0.135 * Math.cos((y + 0.02) * 6);
    if (Math.abs(a) < 1.4) for (const z of [-1, 1]) s.add(OCTA, body, [Math.sin(a) * w, y, z * Math.cos(a) * w * 0.62], null, [0.016, 0.03, 0.012]);
  }
  s.add(lathe([[0.06, 0.09], [0.1, 0.115], [0.1, 0.13], [0.07, 0.15]], q(14, 8), { cap: 'none' }), body, [0, 0, 0], null, [1, 1, 0.62]);
  s.add(lathe([[0.075, 0.11], [0.09, 0.19], [0.12, 0.27], [0.0001, 0.29]], q(14, 8), { cap: 'none', crease: 30 }), tuft, [0, 0, 0], null, [1, 1, 0.6]);
  // the bristles, splaying out of it
  for (const [n, r0, h, o] of FINE ? [[14, 0.115, 0.33, 0], [9, 0.07, 0.35, 0.3], [1, 0, 0.36, 0]] : [[8, 0.1, 0.33, 0]]) for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + o, c = Math.cos(a) * r0, d = Math.sin(a) * r0 * 0.6;
    s.add(cyl(0.004, 0.024, 0.2, 5), tuft, [c * 1.12, h - 0.06, d * 1.12], [(d / 0.1) * 0.3, 0, -(c / 0.1) * 0.3]);
  }
  if (leaves) for (const m of [-1, 1]) {
    const leaf: [number, number][] = [[0, -0.36], [0.1, -0.33], [0.13, -0.38], [0.2, -0.27], [0.26, -0.29], [0.28, -0.17], [0.35, -0.16], [0.32, -0.04], [0.37, 0.05], [0.27, 0.02], [0.24, -0.07], [0.18, -0.05], [0.16, -0.15], [0.1, -0.14], [0.07, -0.23], [0, -0.27]];
    s.add(extrude(m > 0 ? leaf : leaf.map(([x, y]) => [-x, y] as [number, number]).reverse(), 0.03), body);
    s.add(pipe([[0, -0.32, 0], [m * 0.17, -0.21, 0], [m * 0.33, 0.0, 0]], [0.02, 0.018, 0.006], { seg: 5, curve: true, steps: 4 }), body);
  }
  p.sub(s, at, [0, 0, 0], k);
}

/** A pair of scrolls that meet in a heart, w wide and h high about their middle: what a smith fills a frieze with. */
function heart(p: Parts, m: THREE.Material, at: V3, w: number, h: number, t: number) {
  for (const s of [-1, 1]) p.add(pipe(([[0, -0.5], [-0.34, -0.12], [-0.46, 0.24], [-0.27, 0.48], [-0.08, 0.3], [-0.15, 0.08], [-0.28, 0.14], [-0.25, 0.26]] as const).map(([x, y]) => [at[0] + s * x * w, at[1] + y * h, at[2]] as V3), [t, t, t, t, t * 0.9, t * 0.8, t * 0.8, t * 1.5], { seg: q(6, 4), curve: true, steps: q(4, 2) }), m);
}

/** A gate pier: panelled stone, a moulded cap, a gilt urn. 3.8 m of stone, centred. */
export function gatePostModel() {
  return model('gatepost', () => {
    const p = new Parts();
    const stone = M.stone(36, 52, 81), pale = dressed(36, 60), gold = M.gold();
    p.add(sbox(0.9, 3.8, 0.9), stone);
    p.add(sbox(1.06, 0.5, 1.06), stone, [0, -1.65, 0]);
    // on each face a sunk panel in a moulded frame, and down it a drop of thistles hung from a ribbon
    const sunk = dressed(36, 38);
    for (let k = 0; k < 4; k++) {
      const f = new Parts();
      f.add(UNIT, sunk, [0, 0, 0], null, [0.5, 2.2, 0.03]);
      for (const m of [-1, 1]) {
        f.add(rbox(0.06, 2.32, 0.07, 0.015, 1), pale, [m * 0.27, 0, 0.012]);
        f.add(rbox(0.6, 0.06, 0.07, 0.015, 1), pale, [0, m * 1.13, 0.012]);
        // the ribbon's two loops and its tails
        f.add(pipe([[0, 0.86, 0.03], [m * 0.1, 0.95, 0.045], [m * 0.17, 0.89, 0.04], [m * 0.1, 0.82, 0.045], [0, 0.86, 0.03]], 0.018, { seg: 5, curve: true, steps: 3 }), pale);
        f.add(pipe([[0, 0.86, 0.03], [m * 0.08, 0.74, 0.04], [m * 0.06, 0.64, 0.03], [m * 0.12, 0.54, 0.03]], [0.018, 0.018, 0.016, 0.008], { seg: 5, curve: true, steps: 3 }), pale);
      }
      f.add(ball(0.04, 8), pale, [0, 0.86, 0.04]);
      f.add(pipe([[0, 0.86, 0.02], [0, -0.98, 0.02]], 0.014, { seg: 5 }), pale);
      for (const [y, z] of [[0.42, 0.52], [-0.1, 0.6], [-0.66, 0.52]]) thistle(f, pale, pale, [0, y, 0.025], z);
      f.add(lathe([[0.012, -0.94], [0.045, -0.97], [0.03, -1.0], [0.05, -1.06], [0.0001, -1.06]], 8, { cap: 'none' }), pale, [0, 0, 0.02]);
      p.sub(f, [Math.sin(k * HALF) * 0.455, 0.1, Math.cos(k * HALF) * 0.455], [0, k * HALF, 0]);
    }
    band(p, pale, 1.72, 0.9, 0.14, 0.32);
    // joints cut into the pier, and an open stone crown on top with a gilt orb and cross
    for (const y of [-1.0, -0.4, 0.2, 0.8, 1.4]) p.add(UNIT, color(0x5d564a, 0.95), [0, y, 0], null, [0.906, 0.025, 0.906]);
    p.add(sbox(0.78, 0.16, 0.78), pale, [0, 2.12, 0]);
    const n = q(20, 12), Y = 2.2;
    p.add(lathe([[0.36, Y], [0.4, Y + 0.02], [0.4, Y + 0.07], [0.35, Y + 0.09], [0.35, Y + 0.2], [0.4, Y + 0.22], [0.4, Y + 0.27], [0.33, Y + 0.29], [0.33, Y + 0.12], [0.0001, Y + 0.12]], n, { cap: 'none' }), pale);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      // fleurs-de-lis and crosses round the rim, by turns, and an arch springing from behind each cross
      p.add(rbox(0.05, i % 2 ? 0.17 : 0.24, 0.13, 0.02, 1), pale, [c * 0.37, Y + (i % 2 ? 0.34 : 0.38), s * 0.37], [0, -a, 0]);
      p.add(ball(i % 2 ? 0.05 : 0.06, 7), pale, [c * 0.38, Y + (i % 2 ? 0.45 : 0.53), s * 0.38]);
      p.add(ball(0.034, 6), gold, [c * 0.355, Y + 0.145, s * 0.355]);
      if (i % 2 === 0) p.add(pipe([[c * 0.35, Y + 0.28, s * 0.35], [c * 0.45, Y + 0.56, s * 0.45], [c * 0.33, Y + 0.8, s * 0.33], [0, Y + 0.76, 0]], [0.05, 0.046, 0.042, 0.05], { seg: 7, curve: true, steps: 4 }), pale);
    }
    p.add(ball(0.12, 12), gold, [0, Y + 0.9, 0]);
    p.add(rbox(0.035, 0.24, 0.035, 0.008, 1), gold, [0, Y + 1.12, 0]);
    p.add(rbox(0.16, 0.035, 0.035, 0.008, 1), gold, [0, Y + 1.14, 0]);
    return p.build();
  });
}

/** The fixed railings beside the gates: 3.9 m along X, 2.2 m high, standing on y = 0. */
export function sideRailingModel() {
  return model('siderail', () => {
    const p = new Parts();
    railing(p, 3.9, 2.2, [0, 0, 0], 0, { gap: 0.2, tip: M.gold() });
    return p.build();
  });
}

/** One leaf of the palace gates: 3.2 x 2.8 m of wrought iron, a crowned thistle in a gilt roundel at its heart, centred. */
export function gateLeafModel() {
  return model('gateleaf', () => {
    const p = new Parts(), N = 20, R = 0.5, CY = 0.62;
    const iron = M.black(), gold = M.gold(), bar = (x: number, y0: number, y1: number, t = 0.015) => p.add(cyl(t, t, y1 - y0, q(7, 5)), iron, [x, (y0 + y1) / 2, 0]);
    // the hanging and the meeting stiles, square and stout
    for (const x of [-1.56, 1.56]) {
      p.add(rbox(0.075, 3.0, 0.075, 0.01, 1), iron, [x, 0.08, 0]);
      p.add(ball(0.055, q(12, 8)), gold, [x, 1.63, 0]);
    }
    for (let i = 1; i < N; i++) {
      // the tops sweep up to the middle of the leaf, and the bars stop at the roundel
      const x = -1.55 + i * 0.155, top = 1.42 + 0.26 * Math.sin((i / N) * Math.PI), d = Math.abs(x) < R ? Math.sqrt(R * R - x * x) : 0;
      if (d) {
        bar(x, 0.02, CY - d);
        if (Math.abs(x) > 0.24) bar(x, CY + d, top);
      } else bar(x, 0.02, top);
      bar(x, -1.34, -0.36);
      if (Math.abs(x) > 0.24) {
        p.add(lathe([[0.016, 0], [0.028, 0.012], [0.016, 0.03], [0.034, 0.075], [0.0001, 0.19]], q(8, 4), { cap: 'none' }), gold, [x, top - 0.01, 0]);
      }
      // dog bars between, to keep out anything lower than a trolley
      if (FINE) {
        bar(x + 0.0775, -1.34, -0.62, 0.011);
        p.add(OCTA, iron, [x + 0.0775, -0.56, 0], null, [0.026, 0.09, 0.026]);
      }
    }
    for (const [y, h] of [[-1.34, 0.08], [-0.72, 0.035], [-0.36, 0.05], [0.02, 0.05], [1.24, 0.05]]) for (const m of y > 1 ? [-1, 1] : [0]) {
      // (the top one's broken by the roundel's crown)
      p.add(rbox(m ? 1.27 : 3.12, h, 0.06, 0.008, 1), iron, [m * 0.925, y, 0]);
    }
    // a frieze of scrolls between the two middle rails, a gilt collar on each
    for (let i = 0; i < 8; i++) {
      const x = -1.365 + i * 0.39;
      heart(p, iron, [x, -0.17, 0], 0.37, 0.3, 0.013);
      p.add(rbox(0.05, 0.04, 0.05, 0.008, 1), gold, [x, -0.31, 0]);
      if (FINE && i) p.add(ball(0.02, 7), gold, [x - 0.195, -0.17, 0]);
    }
    // the roundel: two rings with beads between them
    p.add(torus(R, 0.034, q(40, 22), q(8, 5)), gold, [0, CY, 0]);
    p.add(torus(R - 0.085, 0.014, q(36, 20), 5), gold, [0, CY, 0]);
    if (FINE) for (let i = 0; i < 32; i++) p.add(ball(0.016, 6), gold, [Math.cos((i / 16) * Math.PI) * (R - 0.05), CY + Math.sin((i / 16) * Math.PI) * (R - 0.05), 0]);
    thistle(p, gold, color(0x5a2468, 0.6), [0, CY + 0.01, 0], 0.94);
    // the crown over it: a jewelled band, fleurs, a crimson cap and two arches to the orb
    const Y = CY + R + 0.03, crown = new Parts();
    crown.add(lathe([[0.2, 0], [0.215, 0.012], [0.2, 0.025], [0.2, 0.06], [0.215, 0.07], [0.205, 0.085], [0.18, 0.085], [0.18, 0]], q(20, 12), { cap: 'none' }), gold);
    crown.add(lathe([[0.18, 0.05], [0.185, 0.12], [0.165, 0.19], [0.11, 0.25], [0.0001, 0.275]], q(16, 10), { cap: 'none' }), color(0x6e0f1c, 0.85));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, c = Math.cos(a), d = Math.sin(a);
      crown.add(OCTA, gold, [c * 0.205, 0.13, d * 0.205], [0, -a, 0], i % 2 ? [0.02, 0.05, 0.035] : [0.022, 0.07, 0.05]);
      crown.add(ball(0.017, 6), i % 2 ? color(0x16407c, 0.2, 0.3) : color(0x9c1224, 0.2, 0.3), [c * 0.205, 0.043, d * 0.205]);
      if (i % 2 === 0) crown.add(pipe([[c * 0.2, 0.09, d * 0.2], [c * 0.235, 0.2, d * 0.235], [c * 0.16, 0.32, d * 0.16], [0, 0.3, 0]], 0.017, { seg: 6, curve: true, steps: 4 }), gold);
    }
    crown.add(ball(0.045, 10), gold, [0, 0.345, 0]);
    crown.add(rbox(0.018, 0.1, 0.018, 0.004, 1), gold, [0, 0.43, 0]);
    crown.add(rbox(0.065, 0.018, 0.018, 0.004, 1), gold, [0, 0.44, 0]);
    p.sub(crown, [0, Y, 0]);
    return p.build();
  });
}

/** The forecourt fountain, after the one at Linlithgow: weathered nearly black where the water runs. */
const FOUNT = () => M.stone(36, 19, 81), FOUNT_LIT = () => dressed(36, 25);
/** Its basin: eight-sided, 0.7 m high with a pier at each corner, standing on y = 0. */
export function fountainBasinModel() {
  return model('basin', () => {
    const p = new Parts();
    p.add(lathe([[3.3, 0], [3.3, 0.14], [3.05, 0.16], [3.05, 0.3], [2.78, 0.32], [2.7, 0.42], [2.66, 0.6], [2.84, 0.66], [2.84, 0.78], [2.5, 0.8], [2.44, 0.4]], 8, { cap: 'none', crease: 30, uv: [2, 0.2] }), FOUNT());
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, x = Math.cos(a) * 2.72, z = Math.sin(a) * 2.72;
      p.add(UNIT, FOUNT(), [x, 0.5, z], [0, -a, 0], [0.42, 0.9, 0.36]);
      p.add(lathe([[0.3, 0.92], [0.33, 0.98], [0.2, 1.06], [0.12, 1.16], [0.2, 1.3], [0.12, 1.44], [0.01, 1.5]], q(9, 6), { cap: 'none' }), FOUNT_LIT(), [x, 0, z]);
      // panels between them, carved
      const b = a + Math.PI / 8, r = 2.62;
      if (FINE) for (const o of [-0.52, 0, 0.52]) p.add(cyl(0.17, 0.2, 0.06, 4), FOUNT_LIT(), [Math.cos(b) * (r - 0.1) - Math.sin(b) * o, 0.5, Math.sin(b) * (r - 0.1) + Math.cos(b) * o], [0, -b, -Math.PI / 2]);
    }
    return p.build();
  });
}
/** Its stem (2 m: a ring of little buttresses round a drum), bowl (2.4 m across) and crown, each centred on its collider. */
export function fountainStemModel() {
  return model('fstem', () => {
    const p = new Parts();
    p.add(lathe([[0.52, -1.3], [0.52, -0.9], [0.4, -0.84], [0.34, -0.7], [0.34, 0.1], [0.46, 0.2], [0.46, 0.3], [0.26, 0.4], [0.24, 0.78], [0.42, 0.95], [0.46, 1]], 8, { cap: 'none', crease: 30, uv: [1, 0.3] }), FOUNT());
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * Math.PI * 2, c = Math.cos(a), d = Math.sin(a);
      // a figure on a pedestal, under a canopy, tied back to the drum by a flyer
      p.add(UNIT, FOUNT(), [c * 0.72, -0.98, d * 0.72], [0, -a, 0], [0.24, 0.5, 0.24]);
      p.add(lathe([[0.1, -0.74], [0.115, -0.6], [0.08, -0.42], [0.1, -0.28], [0.04, -0.2], [0.07, -0.13], [0.05, -0.05], [0.005, -0.03]], q(8, 5), { cap: 'none' }), FOUNT_LIT(), [c * 0.72, 0, d * 0.72]);
      if (FINE) p.add(pipe([[c * 0.72, 0.02, d * 0.72], [c * 0.6, 0.2, d * 0.6], [c * 0.42, 0.26, d * 0.42]], 0.045, { curve: true, seg: 4, steps: 3 }), FOUNT_LIT());
      p.add(lathe([[0.13, 0.0], [0.14, 0.05], [0.07, 0.1], [0.05, 0.3], [0.08, 0.34], [0.005, 0.48]], 4, { cap: 'none' }), FOUNT_LIT(), [c * 0.72, 0, d * 0.72], [0, -a, 0]);
    }
    return p.build();
  });
}
export function fountainBowlModel() {
  return model('fbowl', () => {
    const p = new Parts();
    const lip = (a: number, v: number) => 1 + (v > 0.35 ? 0.045 * Math.abs(Math.cos(a * 6)) : 0);
    p.add(lathe([[0.3, -0.15], [0.5, -0.1], [1.0, 0.04], [1.14, 0.1], [1.2, 0.2], [1.14, 0.22], [1.04, 0.14]], q(36, 16), { cap: ['flat', 'none'], mod: lip }), FOUNT_LIT());
    p.add(cyl(1.06, 1.06, 0.02, q(24, 12)), color(0x2f3f42, 0.06, 0.2), [0, 0.13, 0]);
    if (FINE) for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * Math.PI * 2; p.add(ball(0.075, 7), FOUNT(), [Math.cos(a) * 1.14, 0.03, Math.sin(a) * 1.14]); }
    return p.build();
  });
}
export function fountainCrownModel() {
  return model('fcrown', () => {
    const p = new Parts(), s = FOUNT_LIT(), gold = M.gold();
    p.add(lathe([[0.24, -0.3], [0.2, -0.2], [0.34, -0.06], [0.42, 0.0], [0.45, 0.06], [0.45, 0.14], [0.4, 0.16]], q(16, 8), { cap: ['flat', 'none'] }), s);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, c = Math.cos(a), d = Math.sin(a);
      p.add(OCTA, s, [c * 0.42, 0.27, d * 0.42], [0, -a, 0], [0.06, i % 2 ? 0.1 : 0.17, 0.08]);
      if (i % 2 === 0) p.add(pipe([[c * 0.41, 0.2, d * 0.41], [c * 0.4, 0.55, d * 0.4], [c * 0.2, 0.74, d * 0.2], [0, 0.72, 0]], 0.045, { curve: true, seg: 5, steps: 5 }), s);
    }
    p.add(ball(0.1, 9), gold, [0, 0.82, 0]);
    p.add(UNIT, gold, [0, 1.0, 0], null, [0.035, 0.22, 0.035]);
    p.add(UNIT, gold, [0, 1.02, 0], null, [0.14, 0.035, 0.035]);
    return p.build();
  });
}

// =====================================================================
// Market stalls
// =====================================================================
/** A stall's striped canopy: pitched, with a scalloped valance. 1.7 x 2.1 m, centred on its eaves. */
export function stallCanopyModel(stripes: THREE.Material) {
  const p = new Parts();
  p.add(roof(1.8, 0.42, 2.2, { tile: 1.1 }), stripes, [0, -0.06, 0]);
  const n = FINE ? 8 : 4;
  for (const sx of [-1, 1]) for (let i = 0; i < n; i++) {
    p.add(extrude([[-1.1 / n, 0], [1.1 / n, 0], [0, -0.16]], 0.02), i % 2 ? M.white() : color(0xd8d2c2, 0.8), [sx * 0.9, -0.06, -1.1 + (i + 0.5) * (2.2 / n)], [0, HALF, 0]);
  }
  return p.build();
}

/** A stall's counter: boarded front, a worn top, a crate underneath. 1.24 x 0.9 x 1.7 m, centred. */
export function stallCounterModel() {
  return model('stallcounter', () => dry(() => {
    const p = new Parts();
    const wood = M.wood(30, 36, 7), top = M.wood(28, 30, 2);
    p.add(rbox(1.1, 0.8, 1.6, 0.02, 1), wood, [0, -0.05, 0]);
    p.add(rbox(1.26, 0.07, 1.72, 0.02, 1), top, [0, 0.41, 0]);
    for (const sx of [-1, 1]) for (const z of [-0.5, 0, 0.5]) p.add(rbox(0.03, 0.74, 0.06, 0.008, 1), top, [sx * 0.56, -0.05, z]);
    p.add(rbox(1.2, 0.06, 0.06, 0.01, 1), top, [0, -0.42, 0.8]);
    return p.build();
  }));
}

// =====================================================================
// The long course
// =====================================================================
/** The Caledonian's corner turret: 26 m of red sandstone under a copper-green dome. The street is on -X. */
export function caledonianModel() {
  return model('caley', () => {
    const p = new Parts();
    const red = color(0xa4513b, 0.9), pale = color(0xc98a6f, 0.9), green = color(0x3f6b5a, 0.6, 0.4), gold = M.gold();
    const courses = (_a: number, v: number) => (Math.floor(v * 52) % 2 ? 0.93 : 1);
    p.add(lathe([[4.5, 0], [4.5, 1.2], [4.2, 1.6], [4.2, 26]], q(26, 12), { cap: 'none', shade: courses }), red);
    for (const y of [5.2, 12.2, 19.2]) p.add(lathe([[4.2, y], [4.4, y + 0.08], [4.4, y + 0.32], [4.2, y + 0.42]], q(26, 12), { cap: 'none' }), pale);
    p.add(lathe([[4.2, 24.6], [4.5, 25.0], [4.85, 25.7], [4.85, 26.1]], q(26, 12), { cap: 'none' }), pale);
    for (let i = -3; i <= 3; i++) {
      const a = -HALF + i * 0.42;
      [1.8, 6.6, 9.6, 13.6, 16.6, 20.6].forEach((y, k) => win(p, [Math.sin(a) * 4.2, y, Math.cos(a) * 4.2], a, 1.2, k === 0 ? 2.6 : 2.1, pale, { round: k === 0 || k === 5, ped: k === 1 || k === 3 }));
    }
    // a balcony at the first floor, the dome, its lantern and finial
    p.add(lathe([[4.2, 5.7], [4.9, 6.0], [4.9, 6.14]], q(26, 12), { cap: 'none' }), pale);
    for (let i = 0; i < (FINE ? 40 : 20); i++) {
      const a = (i / (FINE ? 40 : 20)) * Math.PI * 2;
      p.add(UNIT, M.black(), [Math.sin(a) * 4.82, 6.6, Math.cos(a) * 4.82], null, [0.04, 0.95, 0.04]);
    }
    p.add(torus(4.82, 0.035, q(40, 16), 4), M.black(), [0, 7.08, 0], [HALF, 0, 0]);
    p.add(lathe([[4.95, 26.1], [4.6, 27.2], [3.9, 29.4], [2.6, 31.6], [1.3, 32.9], [1.1, 33.2]], q(26, 12), { cap: 'none', shade: (a) => 0.92 + 0.08 * Math.cos(a * 12) }), green);
    for (let k = 0; k < 4; k++) {
      const a = k * HALF + 0.4;
      p.add(UNIT, green, [Math.sin(a) * 3.9, 28.2, Math.cos(a) * 3.9], [0, a, 0], [1.2, 1.5, 1.4]);
      p.add(UNIT, GLASS(), [Math.sin(a) * 4.6, 28.2, Math.cos(a) * 4.6], [0, a, 0], [0.8, 1.0, 0.06]);
      p.add(roof(1.4, 0.6, 1.6), green, [Math.sin(a) * 3.9, 28.95, Math.cos(a) * 3.9], [0, a, 0]);
    }
    p.add(lathe([[1.1, 33.2], [1.1, 34.6], [1.3, 34.7], [0.7, 35.5], [0.12, 36], [0.08, 39], [0.0001, 39.2]], q(12, 8), { cap: 'none' }), green);
    p.add(ball(0.22, 8), gold, [0, 36.3, 0]);
    return p.build();
  });
}

/** The "Walnut Whip": a glass drum in a coil of bronze ribbon, 48 m to its tip. */
export function walnutWhipModel() {
  return model('whip', () => {
    const p = new Parts();
    const glass = color(0x2a3540, 0.2, 0.5);
    // a drum of glass with its floors showing, for the ribbon to wind round
    const slab = color(0xb9a68c, 0.5, 0.2), lamp = XMAS ? [M.emissive(0xffc873, 0.9), M.emissive(0xffe2b0, 0.65)] : [];
    p.add(lathe([[9.3, 0], [9.3, 14.6], [9.1, 24], [8.2, 33], [6.6, 39.6], [0.0001, 40]], q(40, 18), { cap: 'none' }), glass);
    const rr = rng(77);
    for (let y = 11.4; y < 39; y += 3.0) {
      const r = 9.3 - 2.6 * Math.max(0, (y - 14.6) / 25) ** 2.4;
      p.add(lathe([[r - 0.4, y - 0.2], [r + 0.16, y - 0.2], [r + 0.16, y + 0.14], [r - 0.4, y + 0.14]], q(40, 18), { cap: 'none' }), slab);
      const m = 26;
      for (let i = 0; i < m; i++) {
        const t = (i / m) * Math.PI * 2;
        p.add(UNIT, slab, [Math.cos(t) * r, y - 1.5, Math.sin(t) * r], [0, -t, 0], [0.2, 2.7, 0.09]);
        if (XMAS && rr() < 0.5) p.add(UNIT, lamp[rr() < 0.6 ? 0 : 1], [Math.cos(t + 0.12) * (r - 0.02), y - 1.45, Math.sin(t + 0.12) * (r - 0.02)], [0, -t - 0.12, 0], [0.12, 2.3, 1.7]);
      }
    }
    // the ribbon: one long band of bronze steel, coiled a bit carelessly, its two loose ends in the air
    const band = (turns: number, a0: number, y0: number, y1: number, tail: number, wide: number) => {
      const n = Math.round(turns * q(44, 20)), pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
      const at = (t: number) => {
        const a = a0 + t * turns * Math.PI * 2, end = Math.max(0, (t - 0.86) / 0.14), y = y0 + (y1 - y0) * t + tail * end * end;
        const r = (10.5 - 3.4 * t * t + 0.55 * Math.sin(a * 0.31 + a0) + 0.3 * Math.sin(a * 0.83)) * (1 - 0.72 * end ** 1.4);
        return { a, y, r, lean: 0.16 * Math.sin(a * 0.47 + 1) + 0.12 + end * 0.5, w: wide * (0.9 + 0.14 * Math.sin(a * 0.23)) * (1 - 0.35 * end) };
      };
      for (let i = 0; i <= n; i++) {
        const { a, y, r, lean, w } = at(i / n), c = Math.cos(a), s = Math.sin(a), up = [Math.sin(lean), Math.cos(lean)], th = 0.3;
        const P = (d: number, h: number): V3 => { const R = r + d * up[1] + h * up[0], Y = y - d * up[0] + h * up[1]; return [c * R, Y, s * R]; };
        const N = (d: number, h: number): V3 => { const R = d * up[1] + h * up[0], Y = -d * up[0] + h * up[1]; return [c * R, Y, s * R]; };
        // outside (bowed a little), top, inside, underside
        for (const [d0, h0, d1, h1, nx, ny] of [[0, 0, 0, w, 1, 0], [0, w, -th, w, 0, 1], [-th, w, -th, 0, -1, 0], [-th, 0, 0, 0, 0, -1]] as const) {
          pos.push(...P(d0, h0), ...P(d1, h1));
          nor.push(...N(nx, ny), ...N(nx, ny));
          uv.push((a * r) / 4, h0 / 4, (a * r) / 4, h1 / 4);
        }
        if (i < n) for (let k = 0; k < 4; k++) { const A = i * 8 + k * 2, B = A + 8; idx.push(A, A + 1, B, B, A + 1, B + 1); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      return g;
    };
    const steel = color(0x9c6b41, 0.42, 0.55);
    p.add(band(8.6, 0.4, 9.5, 39.5, 7.5, 2.15), steel);
    p.add(band(1.5, 3.4, 36.6, 41.2, 8.5, 1.9), steel);
    return p.build();
  });
}

/** How many cabins the big wheel carries, and how far out from the hub they hang. */
const CABINS = 16, HUNG = 1.35;
/** The big wheel, radius `R`, turning about its local Y axis. Its cabins are separate: see `wheelCabins`. */
export function bigWheelModel(R: number) {
  return model(`wheel|${R}`, () => {
    const p = new Parts(), I = R - HUNG;
    const white = color(0xf2efe8, 0.4, 0.5), steel = M.steel(), flat: V3 = [HALF, 0, 0];
    for (const y of [-0.5, 0.5]) {
      p.add(torus(R, 0.11, q(64, 32), 6), white, [0, y, 0], flat);
      p.add(torus(I, 0.07, q(56, 32), 5), white, [0, y, 0], flat);
      p.add(torus(R * 0.45, 0.05, q(32, 16), 5), white, [0, y * 0.8, 0], flat);
    }
    const N = CABINS, step = (Math.PI * 2) / N;
    const at = (a: number, r: number, y: number): V3 => [Math.cos(a) * r, y, Math.sin(a) * r];
    for (let i = 0; i < N; i++) {
      const a = i * step, a2 = a + step / 2;
      for (const y of [-1, 1]) {
        // spokes fan out from the hub flanges to the two rims, and a zigzag ties the inner rim to the outer
        p.add(pipe([at(a, 0.6, y * 0.65), at(a, R, y * 0.5)], 0.04, { seg: 5 }), white);
        p.add(pipe([at(a, I, y * 0.5), at(a2, R, y * 0.5), at(a + step, I, y * 0.5)], 0.03, { seg: 4 }), white);
        p.add(cyl(0.12, 0.12, 0.07, q(12, 8)), steel, at(a, I, y * 0.53));
      }
      // across from rim to rim, halfway between the cabins, and the pin each cabin swings on
      p.add(pipe([at(a2, R, -0.5), at(a2, R, 0.5)], 0.045, { seg: 5 }), white);
      p.add(pipe([at(a, I, -0.55), at(a, I, 0.55)], 0.035, { seg: 6 }), steel);
    }
    p.add(lathe([[0.3, -1.0], [0.75, -0.7], [0.75, -0.55], [0.45, -0.4], [0.45, 0.4], [0.75, 0.55], [0.75, 0.7], [0.3, 1.0], [0.0001, 1.02]], q(24, 12), { cap: 'none' }), steel);
    for (let i = 0; i < 12; i++) for (const y of [-0.78, 0.78]) p.add(cyl(0.035, 0.035, 0.08, 6), steel, [Math.cos(i / 12 * Math.PI * 2) * 0.6, y, Math.sin(i / 12 * Math.PI * 2) * 0.6]);
    if (!XMAS) {
      // cream bulbs round both rims (at Christmas there are a great many more: see Rides.ts)
      const bulb = color(0xfff0cc, 0.25), nb = FINE ? 96 : 48;
      for (let i = 0; i < nb; i++) for (const y of [-0.6, 0.6]) p.add(ball(0.055, FINE ? 7 : 5), bulb, at((i / nb) * Math.PI * 2, R + 0.02, y));
    }
    return p.build();
  });
}

/**
 * The cabins of the big wheel: glazed, roofed, two folk to a cabin, each hung from a pin so it stays
 * upright as the wheel goes round. `update(dt, wild)` rights them, whichever way up the wheel is;
 * `wild` 0…1 is how much they're thrown about.
 */
export function wheelCabins(R: number) {
  const group = new THREE.Group(), I = R - HUNG, up = new THREE.Vector3(), quat = new THREE.Quaternion(), m = new THREE.Matrix4(), sets: { mesh: THREE.InstancedMesh; first: number }[] = [];
  const L = 1.24, D = 0.8;
  const cabin = (paint: number, who: [number, number]) => model(`cabin|${paint}`, () => {
    const p = new Parts(), body = color(paint, 0.35, 0.1), white = color(0xf4f1ea, 0.4, 0.1), steel = M.steel(), seat = color(0x2a2624, 0.8);
    // yoke, roof, posts
    for (const z of [-1, 1]) for (const x of [-1, 1]) p.add(pipe([[0, 0, z * 0.36], [x * 0.3, -0.2, z * 0.34]], 0.022, { seg: 5 }), steel);
    p.add(cyl(0.06, 0.06, D - 0.04, q(10, 6)), steel, [0, 0, 0], [HALF, 0, 0]);
    p.add(loft([{ t: -0.3, w: D / 2 + 0.03, d: L / 2 + 0.03 }, { t: -0.25, w: D / 2 + 0.03, d: L / 2 + 0.03 }, { t: -0.18, w: D / 2 - 0.08, d: L / 2 - 0.12 }, { t: -0.165, w: 0.14, d: 0.2 }], { seg: q(28, 14), n: 4 }), white);
    for (const x of [-1, 1]) for (const z of [-1, 1]) p.add(UNIT, white, [x * (L / 2 - 0.05), -0.62, z * (D / 2 - 0.04)], null, [0.05, 0.68, 0.045]);
    for (const z of [-1, 1]) p.add(UNIT, white, [0, -0.62, z * (D / 2 - 0.035)], null, [0.035, 0.68, 0.03]);
    // the tub, its stripe and rail
    p.add(loft([{ t: -1.52, w: D / 2 - 0.16, d: L / 2 - 0.26 }, { t: -1.5, w: D / 2 - 0.1, d: L / 2 - 0.18 }, { t: -1.4, w: D / 2 - 0.02, d: L / 2 - 0.05 }, { t: -1.25, w: D / 2, d: L / 2 }, { t: -0.95, w: D / 2, d: L / 2 }], { seg: q(32, 16), n: 4 }), body);
    p.add(loft([{ t: -1.18, w: D / 2 + 0.006, d: L / 2 + 0.006 }, { t: -1.1, w: D / 2 + 0.006, d: L / 2 + 0.006 }], { seg: q(32, 16), n: 4, cap: 'none' }), white);
    p.add(loft([{ t: -0.975, w: D / 2 + 0.02, d: L / 2 + 0.02 }, { t: -0.93, w: D / 2 + 0.02, d: L / 2 + 0.02 }], { seg: q(32, 16), n: 4 }), white);
    for (const x of [-1, 1]) p.add(rbox(0.1, 0.5, D - 0.2, 0.03, 1), seat, [x * (L / 2 - 0.1), -0.92, 0]);
    // glass all round, and a wee lamp in the roof
    for (const z of [-1, 1]) p.add(UNIT, M.glass(), [0, -0.62, z * (D / 2 - 0.05)], null, [L - 0.14, 0.64, 0.008]);
    for (const x of [-1, 1]) p.add(UNIT, M.glass(), [x * (L / 2 - 0.06), -0.62, 0], null, [0.008, 0.64, D - 0.12]);
    if (XMAS) p.add(cyl(0.12, 0.12, 0.02, 12), M.emissive(0xffdf9e, 2.2), [0, -0.31, 0]);
    const g = p.build();
    // who's in it: two of the folk off the buses, sitting facing
    if (passengers) {
      const t = (folkTex ??= Object.assign(new THREE.CanvasTexture(passengers), { colorSpace: THREE.SRGBColorSpace, anisotropy: 4 }));
      const mat = (folkMat ??= new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, alphaTest: 0.5, side: THREE.DoubleSide, ...(XMAS ? { emissive: 0xffd9a0, emissiveMap: t, emissiveIntensity: 0.55 } : null) }));
      mat.userData.win = 'dry';
      const cards = who.map((n, k) => {
        const c = new THREE.PlaneGeometry(SEAT_W * 0.92, 0.92), uv = c.getAttribute('uv');
        for (let i = 0; i < uv.count; i++) uv.setXY(i, (n + (k ? 1 - uv.getX(i) : uv.getX(i))) / SEATS, (2 + uv.getY(i)) / 3);
        return c.translate((k ? 1 : -1) * 0.34, -0.79, (k ? 1 : -1) * 0.13);
      });
      const card = new THREE.Mesh(mergeGeometries(cards)!, mat);
      g.add(card);
    }
    return g;
  });
  ([[0xb3151c, [4, 2]], [0x1b4a94, [1, 7]], [0xb3151c - 1, [6, 3]], [0x1b4a94 - 1, [5, 0]]] as [number, [number, number]][]).forEach(([paint, who], first) => {
    const src = cabin(paint, who);
    src.updateMatrixWorld(true);
    src.traverse((o) => {
      const from = o as THREE.Mesh;
      if (!from.isMesh) return;
      const mesh = new THREE.InstancedMesh(from.geometry, from.material, CABINS / 4);
      mesh.castShadow = from.castShadow;
      mesh.receiveShadow = true;
      mesh.renderOrder = from.renderOrder;
      mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), R + 0.6);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      sets.push({ mesh, first });
      group.add(mesh);
    });
  });
  let hang = -HALF, t = 0, loose = 0;
  const update = (dt: number, wild = 0) => {
    t += dt;
    loose += (wild - loose) * Math.min(1, dt * 1.5);
    group.updateWorldMatrix(true, false);
    up.set(0, 1, 0).applyQuaternion(quat.setFromRotationMatrix(group.matrixWorld).invert());
    if (Math.hypot(up.x, up.z) > 0.3) hang = Math.atan2(up.z, up.x);
    for (const { mesh, first } of sets) {
      for (let k = 0; k < CABINS / 4; k++) {
        const i = first + k * 4, a = (i / CABINS) * Math.PI * 2, h = hang + (0.018 + 0.5 * loose) * Math.sin(t * (2.1 + (i % 5) * 0.13) + i * 2.4), c = Math.cos(h), s = Math.sin(h);
        // the cabin's up is the wheel's (c, 0, s), and its pin lies along the wheel's axle
        m.set(-s, c, 0, Math.cos(a) * I, 0, 0, 1, 0, c, s, 0, Math.sin(a) * I, 0, 0, 0, 1);
        mesh.setMatrixAt(k, m);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  };
  update(0);
  return { group, update };
}
let folkTex: THREE.CanvasTexture | null = null, folkMat: THREE.MeshStandardMaterial | null = null;

/** Newhaven's pier and lighthouse. The pier is 18 x 6 x 5 m at (5, 2, 0); the tower stands at x = -2. */
export function lighthouseModel() {
  return model('lighthouse', () => {
    const p = new Parts();
    const stone = M.surface('ashlar', { uv: 3.2 }), white = M.white(), red = color(0xc4161c, 0.5), iron = M.black();
    p.add(sbox(18, 6, 5), stone, [5, 2, 0]);
    // flags on top inside a run of big coping stones, and the furniture of a working harbour
    p.add(sbox(17.4, 0.16, 4.3, 1), M.surface('paving'), [5, 5.08, 0]);
    for (const z of [-2.4, 2.4]) for (let x = -4.15, i = 0; x < 14.1; i++) {
      const l = 1.2 + 0.5 * Math.abs(Math.sin(i * 2.3 + z));
      p.add(sbox(Math.min(l, 14.15 - x) - 0.02, 0.3, 0.56, 1), M.surface('dressed', { uv: 1.6 }), [x + Math.min(l, 14.15 - x) / 2, 5.05, z]);
      x += l;
    }
    for (const x of [-3.9, 13.9]) p.add(sbox(0.56, 0.3, 4.3, 1), M.surface('dressed', { uv: 1.6 }), [x, 5.05, 0]);
    const wood = M.surface('timber', { uv: 1.2 }), rust = color(0x5a3a2a, 0.8, 0.3), net = color(0x2f5a4a, 0.9), rope = color(0xb9a67c, 0.95);
    for (const z of [-2.62, 2.62]) for (let x = -3; x <= 13.2; x += 2.7) p.add(sbox(0.26, 4.6, 0.24, 1), wood, [x, 2.6, z]);
    for (const x of [6.3, 6.75]) p.add(cyl(0.025, 0.025, 5.6, 6), rust, [x, 3, -2.68]);
    for (let y = 0.6; y < 5.8; y += 0.32) p.add(cyl(0.018, 0.018, 0.45, 5), rust, [6.52, y, -2.68], [0, 0, HALF]);
    // creels in a stack: a slatted base, three hoops and the netting over them
    const creel = (x: number, y: number, z: number, a: number) => {
      const c = new Parts();
      for (const k of [-0.2, -0.07, 0.07, 0.2]) c.add(UNIT, wood, [0, 0.015, k], null, [0.72, 0.03, 0.06]);
      c.add(new THREE.CylinderGeometry(0.215, 0.215, 0.69, q(10, 6), 1, false, 0, Math.PI).rotateZ(HALF), net, [0, 0.03, 0]);
      for (const k of [-0.34, 0, 0.34]) c.add(torus(0.225, 0.014, q(12, 7), 4, Math.PI), rope, [k, 0.03, 0], [0, HALF, 0]);
      p.sub(c, [x, y, z], [0, a, 0]);
    };
    for (let i = 0; i < 9; i++) creel(4.2 + (i % 3) * 0.78 + (i > 5 ? 0.3 : 0), 5.16 + Math.floor(i / 3) * 0.265, 1.35 - 0.06 * Math.floor(i / 3), 0.05 * Math.sin(i * 4.1));
    for (let i = 0; i < 5; i++) creel(4.0 + i * 0.82, 5.16, 0.72, 0.12 * Math.sin(i * 2.7));
    for (const [x, z, k] of [[2.4, -1.3, 1], [8.6, 1.1, 0.8]]) for (let i = 0; i < 4; i++) p.add(torus(0.3 * k - i * 0.02, 0.035, q(18, 9), 5), rope, [x, 5.2 + i * 0.06, z], [HALF, 0, 0]);
    for (let x = -3; x <= 13; x += 5) for (const z of [-2.02, 2.02]) p.add(lathe([[0.16, 5.16], [0.13, 5.5], [0.2, 5.56], [0.2, 5.7], [0.0001, 5.74]], 8, { cap: 'none' }), iron, [x + 1.5, 0, z]);
    // the tide's mark: weed and slime up to where it reaches
    p.add(sbox(18.06, 1.0, 5.06), color(0x23261a, 0.75), [5, 0.1, 0]);
    // the real one's white from the plinth up: six-sided, a belt two thirds of the way, an iron lantern
    const t = new Parts(), hex = (pr: [number, number][]) => crease(lathe(pr, 6, { cap: 'none' }).rotateY(Math.PI / 6), 25), base = M.surface('dressed', { uv: 1.8 }), ink = color(0x20262b, 0.25, 0.4);
    t.add(hex([[1.78, 5.1], [1.78, 5.5], [1.68, 5.62], [1.66, 6.6], [1.6, 6.68]]), base);
    t.add(hex([[1.5, 6.6], [1.2, 12.0]]), white);
    t.add(hex([[1.2, 11.9], [1.42, 12.1], [1.42, 12.24], [1.18, 12.5]]), white);
    t.add(hex([[1.12, 12.4], [1.04, 14.3]]), white);
    t.add(hex([[1.04, 14.2], [1.5, 14.62], [1.56, 14.7], [1.56, 14.86], [0.6, 14.88]]), white);
    for (let i = 0; i < 6; i++) {
      // the ribs down its corners, and the panels of the gallery's parapet
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6, b = a + Math.PI / 6;
      t.add(cyl(0.05, 0.07, 5.4, 6), white, [Math.sin(a) * 1.35, 9.3, Math.cos(a) * 1.35], [Math.cos(a) * -0.055, 0, Math.sin(a) * 0.055]);
      t.add(sbox(1.5, 0.62, 0.07, 1), white, [Math.sin(b) * 1.3, 15.16, Math.cos(b) * 1.3], [0, b, 0]);
      t.add(sbox(1.6, 0.08, 0.13, 1), white, [Math.sin(b) * 1.3, 15.5, Math.cos(b) * 1.3], [0, b, 0]);
      t.add(sbox(0.15, 0.8, 0.15, 1), white, [Math.sin(a) * 1.48, 15.24, Math.cos(a) * 1.48], [0, a, 0]);
    }
    // a door up a few steps, and slits up the shaft
    t.add(archSlab(0.74, 1.35, 0.12, 0.4), color(0x7a1a1a, 0.6), [0, 5.72, 1.42]);
    for (let i = 0; i < 3; i++) t.add(sbox(1.1, 0.2, 0.32 * (3 - i), 1), base, [0, 5.22 + i * 0.2, 1.7 + 0.16 * (2 - i)]);
    for (const [y, a] of [[8.8, 0], [10.9, 0], [9.9, 2.094], [13.4, 0]]) {
      const r = 1.5 - (y - 6.6) * 0.056;
      t.add(UNIT, ink, [Math.sin(a) * r * 0.87, y, Math.cos(a) * r * 0.87], [0, a, 0], [0.2, 0.62, 0.07]);
      t.add(UNIT, white, [Math.sin(a) * r * 0.875, y - 0.36, Math.cos(a) * r * 0.875], [0, a, 0], [0.36, 0.08, 0.16]);
    }
    // the lantern: glass in crossed bars, and a white dome with a ball on it
    t.add(cyl(0.72, 0.76, 1.15, 12, true), color(0x2a3540, 0.15, 0.5), [0, 15.95, 0]);
    t.add(cyl(0.22, 0.22, 0.6, 8), M.emissive(0xfff2c0, 1.6), [0, 15.95, 0]);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      t.add(UNIT, white, [Math.sin(a) * 0.76, 15.95, Math.cos(a) * 0.76], [0, a, i % 2 ? 0.32 : -0.32], [0.035, 1.2, 0.035]);
    }
    t.add(lathe([[0.78, 15.32], [0.84, 15.38], [0.8, 15.46]], q(16, 10), { cap: 'none' }), white);
    t.add(lathe([[0.8, 16.5], [0.94, 16.54], [0.94, 16.64], [0.72, 16.92], [0.34, 17.16], [0.14, 17.24], [0.12, 17.36], [0.0001, 17.37]], q(16, 10), { cap: 'none' }), white);
    t.add(ball(0.16, 8), white, [0, 17.48, 0]);
    t.add(cyl(0.015, 0.015, 0.9, 4), iron, [0, 17.95, 0]);
    // the watch house along the pier from it: a wee round tower under a gilded-looking dome
    const w = new Parts(), g = q(24, 14);
    w.add(lathe([[1.12, 5.1], [1.12, 5.3], [1.02, 5.36], [1.02, 7.5]], g, { cap: 'none', uv: [2, 0.75] }), M.surface('ashlar'));
    w.add(lathe([[1.02, 7.44], [1.16, 7.52], [1.16, 7.62], [1.04, 7.66]], g, { cap: 'none' }), base);
    w.add(lathe([[1.05, 7.64], [1.05, 7.92]], g, { cap: 'none' }), color(0x1c1d1f, 0.6));
    w.add(lathe([[1.05, 7.9], [1.17, 7.96], [1.17, 8.04], [1.04, 8.08]], g, { cap: 'none' }), white);
    w.add(lathe([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => [Math.max(0.0001, 1.04 * Math.cos((k / 9) * HALF)), 8.06 + 1.07 * Math.sin((k / 9) * HALF)] as [number, number]), g, { cap: 'none' }), color(0x9c8452, 0.82));
    // the ribs over it, and the stub of a mast
    for (let i = 0; i < 8; i++) w.add(torus(1.05, 0.028, q(14, 8), 4, HALF), color(0x85703f, 0.8), [0, 8.06, 0], [0, (i / 8) * Math.PI * 2, 0], [1, 1.03, 1]);
    w.add(lathe([[0.17, 9.06], [0.19, 9.12], [0.09, 9.2], [0.04, 9.24], [0.03, 9.75], [0.0001, 9.78]], 10, { cap: 'none' }), iron);
    w.add(sbox(0.62, 1.7, 0.2, 1), ink, [0, 5.98, 0.96]);
    p.sub(w, [11.4, 0, -1.0]);
    // rails along both edges
    for (const z of [-2.3, 2.3]) {
      for (const y of [5.62, 6.05]) p.add(cyl(0.022, 0.022, 13.6, 6), iron, [7.0, y, z], [0, 0, HALF]);
      for (let x = 0.2; x < 13.9; x += 1.51) p.add(cyl(0.026, 0.03, 0.9, 6), iron, [x, 5.62, z]);
    }
    p.sub(t, [-2, 0, 0]);
    return p.build();
  });
}

/** A railway carriage along Z: 20 m, rails at y = 0. `cab` gives it a yellow driving end at +Z. */
export function trainCarModel(cab: boolean) {
  return model(`traincar|${cab}`, () => {
    const p = new Parts();
    const body = color(0x2a4b8d, 0.4, 0.3), stripe = color(0xf2c14e, 0.5), glass = color(0x1d2630, 0.1, 0.6), grey = color(0x8a9097, 0.5, 0.3), dark = color(0x1b1c1f, 0.7);
    const sec = (t: number, w: number, y0: number, y1: number, n = 5): Ring => ({ t, w, x: (y0 + y1) / 2, d: (y1 - y0) / 2, n });
    const seg = q(16, 8);
    p.add(loft([sec(-10, 1.4, 0.9, 3.5), sec(10, 1.4, 0.9, 3.5)], { axis: 'z', seg }), body);
    p.add(loft([sec(-10, 1.3, 3.2, 3.82, 3), sec(10, 1.3, 3.2, 3.82, 3)], { axis: 'z', seg }), grey);
    p.add(loft([sec(-9.2, 1.41, 2.05, 2.95, 9), sec(9.2, 1.41, 2.05, 2.95, 9)], { axis: 'z', seg }), glass);
    p.add(loft([sec(-10, 1.42, 1.0, 1.25, 9), sec(10, 1.42, 1.0, 1.25, 9)], { axis: 'z', seg }), stripe);
    for (const x of [-1, 1]) {
      for (let z = -7.5; z <= 7.6; z += 1.5) p.add(UNIT, body, [x * 1.42, 2.5, z], null, [0.03, 0.92, 0.16]);
      for (const z of [-6.4, 6.4]) {
        p.add(UNIT, stripe, [x * 1.425, 2.2, z], null, [0.03, 2.3, 1.3]);
        p.add(UNIT, glass, [x * 1.43, 2.6, z], null, [0.03, 0.9, 0.9]);
      }
    }
    // bogies and underframe gear
    for (const z of [-6.8, 6.8]) {
      p.add(rbox(2.3, 0.5, 3.4, 0.1, 1), dark, [0, 0.55, z]);
      for (const dz of [-1, 1]) for (const x of [-0.75, 0.75]) p.add(cyl(0.42, 0.42, 0.14, q(12, 8)), dark, [x, 0.42, z + dz], [0, 0, HALF]);
    }
    p.add(rbox(2.2, 0.5, 5, 0.1, 1), dark, [0, 0.65, 0]);
    if (FINE) for (const z of [-3, 3]) p.add(rbox(1.6, 0.3, 1.4, 0.08, 1), grey, [0, 3.9, z]);
    if (cab) {
      p.add(loft([sec(0, 1.4, 0.9, 3.5), sec(0.5, 1.3, 1.0, 3.3, 4), sec(0.9, 1.1, 1.1, 2.4, 3.5)], { axis: 'z', seg, cap: ['flat', 'round'], dome: 0.1 }), stripe, [0, 0, 10]);
      p.add(loft([sec(0.3, 1.2, 2.1, 3.1, 5), sec(0.75, 1.05, 2.0, 2.7, 4)], { axis: 'z', seg, cap: ['flat', 'round'], dome: 0.05 }), glass, [0, 0, 10]);
      for (const x of [-0.8, 0.8]) p.add(rbox(0.3, 0.16, 0.08, 0.04, 1), M.emissive(0xfff2c0, 1.2), [x, 1.5, 10.86]);
    }
    return p.build();
  });
}

/** The Ross Fountain: cast iron in teal and gilt, three tiers and a figure on top. 7 m, on y = 0. */
export function rossFountainModel() {
  return model('ross', () => {
    const p = new Parts();
    const teal = color(0x2f8f83, 0.4, 0.5), gold = M.gold(), stone = M.stone(36, 56, 131);
    const scallop = (n: number) => (a: number, v: number) => 1 + (v > 0.55 ? 0.05 * Math.cos(a * n) : 0);
    p.add(lathe([[4.5, 0], [4.5, 0.2], [4.25, 0.3], [4.2, 0.58], [4.4, 0.64], [4.4, 0.74], [3.95, 0.74]], q(28, 14), { cap: 'none', uv: [3, 0.2] }), stone);
    p.add(cyl(3.95, 3.95, 0.02, q(28, 14)), color(0x6d9fb4, 0.1, 0.3), [0, 0.62, 0]);
    p.add(lathe([[1.3, 0.4], [1.2, 0.9], [0.8, 1.3], [0.62, 2.0], [0.8, 2.5], [0.7, 2.7]], q(16, 9), { cap: 'none', mod: (a) => 1 + 0.04 * Math.cos(a * 8) }), teal);
    p.add(lathe([[0.7, 2.7], [1.4, 2.82], [2.2, 3.0], [2.4, 3.14], [2.4, 3.2], [2.2, 3.2]], q(28, 14), { cap: 'none', mod: scallop(12) }), teal);
    p.add(torus(2.4, 0.05, q(28, 14), 5), gold, [0, 3.2, 0], [HALF, 0, 0]);
    p.add(lathe([[0.5, 3.1], [0.4, 3.6], [0.55, 4.2], [0.4, 4.7], [0.5, 4.9]], q(14, 8), { cap: 'none' }), teal);
    p.add(lathe([[0.5, 4.9], [0.9, 5.0], [1.3, 5.14], [1.4, 5.26], [1.3, 5.3]], q(24, 12), { cap: 'none', mod: scallop(8) }), teal);
    p.add(torus(1.4, 0.04, q(24, 12), 5), gold, [0, 5.28, 0], [HALF, 0, 0]);
    p.add(lathe([[0.3, 5.2], [0.26, 5.6], [0.36, 5.8], [0.3, 5.9]], q(10, 6), { cap: ['none', 'flat'] }), teal);
    // gilt figures: four seated round the stem, four mermaids below, a lady on top
    const fig = (h: number) => {
      const f = new Parts();
      f.add(loft([{ t: 0, w: 0.2 * h, d: 0.17 * h }, { t: 0.35 * h, w: 0.13 * h, d: 0.11 * h }, { t: 0.62 * h, w: 0.17 * h, d: 0.12 * h }, { t: 0.76 * h, w: 0.06 * h }], { seg: q(8, 5), sub: 1, cap: 'round' }), gold);
      f.add(ball(0.09 * h, q(8, 5)), gold, [0, 0.86 * h, 0]);
      for (const z of [-1, 1]) f.add(pipe([[0, 0.66 * h, z * 0.15 * h], [0.08 * h, 0.46 * h, z * 0.2 * h], [0.2 * h, 0.42 * h, z * 0.1 * h]], 0.035 * h, { seg: 4, bend: 0.03 }), gold);
      return f;
    };
    for (let k = 0; k < 4; k++) {
      const a = k * HALF + Math.PI / 4;
      p.sub(fig(1.2), [Math.cos(a) * 1.75, 3.2, Math.sin(a) * 1.75], [0, -a, 0]);
      p.sub(fig(1.0), [Math.cos(a + 0.78) * 1.25, 0.9, Math.sin(a + 0.78) * 1.25], [0, -a - 0.78, 0.3]);
      p.add(lathe([[0.2, 0], [0.34, 0.12], [0.3, 0.3], [0.12, 0.4]], 8, { cap: 'none' }), gold, [Math.cos(a) * 0.95, 5.3, Math.sin(a) * 0.95]);
    }
    p.sub(fig(1.3), [0, 5.9, 0]);
    return p.build();
  });
}

