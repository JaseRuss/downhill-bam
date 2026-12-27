import * as THREE from 'three';
import { M, color } from './Materials';
import { rng } from './Textures';
import { ball, cyl, lathe, loft, Parts, pipe, rbox, torus, V3 } from './Model';
import { UNIT } from './Architecture';
import { bottle, chair, festoon, floorMat, person, picture, shell, wallTex } from './Interiors';
import { ROOM_D, ROOM_W } from './RoomSize';

/** More of the rooms behind the shop windows (see Interiors.ts): a bookshop, a barber's, a clothes shop and a grocer's. */

const HALF = Math.PI / 2, D = ROOM_D, X = ROOM_W / 2;

/** Books, maps, records, games, and any office with more paper than it can use. */
export function bookshop() {
  const { g, p } = shell(wallTex('boards', '#5f3f28', '#4a2f1c', '#4a2f1c'), floorMat(0x7a5432, true), 0xe9dcc0, 0x4a2f1c, 0xffe2b0, 5.6);
  const oak = color(0x6a4527, 0.6), r = rng(71), COVERS = [0x7a2026, 0x1f3d63, 0x2e5a3c, 0xc79a3c, 0x2a2622, 0xe2d6b8, 0x8a4a24, 0x5a3560, 0x3a7a86, 0xb8462a];
  const spine = () => color(COVERS[Math.floor(r() * COVERS.length)], 0.7);
  /** A run of books along local +x, `len` long, standing on y = 0. */
  const books = (len: number, room: number) => {
    const s = new Parts();
    let x = 0;
    while (x < len - 0.05) {
      const w = 0.022 + r() * 0.034, h = room * (0.62 + r() * 0.3), d = 0.15 + r() * 0.05, lean = r() < 0.06 ? 0.16 : 0;
      if (r() < 0.05) { x += 0.07; continue; }
      s.add(UNIT, spine(), [x + w / 2 + lean * 0.05, h / 2, d / 2], [0, 0, -lean], [w * 0.94, h, d]);
      if (r() < 0.5) s.add(UNIT, color(0xd8b45a, 0.5), [x + w / 2, h * (0.7 + r() * 0.15), d + 0.0006], null, [w * 0.7, 0.012, 0.001]);
      x += w;
    }
    return s;
  };
  // floor to ceiling, on three sides
  const bank = (at: V3, yaw: number, len: number, bays: number) => {
    const s = new Parts();
    s.add(UNIT, oak, [len / 2, 1.3, 0.015], null, [len, 2.6, 0.03], 0.6);
    for (let i = 0; i <= bays; i++) s.add(rbox(0.045, 2.62, 0.27, 0.01), oak, [(len * i) / bays, 1.31, 0.135]);
    for (let k = 0; k < 7; k++) {
      const y = 0.12 + k * 0.38;
      s.add(rbox(len, 0.03, 0.27, 0.008), oak, [len / 2, y, 0.135]);
      if (k < 6) for (let i = 0; i < bays; i++) s.sub(books(len / bays - 0.07, 0.34), [(len * i) / bays + 0.035, y + 0.015, 0.04]);
    }
    s.add(rbox(len + 0.06, 0.09, 0.32, 0.02), oak, [len / 2, 2.66, 0.14]);
    p.sub(s, at, [0, yaw, 0]);
  };
  bank([-X + 0.01, 0, -0.5], HALF, 2.6, 3);
  bank([X - 0.01, 0, -3.1], -HALF, 2.6, 3);
  bank([-1.2, 0, -D + 0.01], 0, 2.4, 3);
  // a ladder on its rail
  for (const x of [0.62, 0.98]) p.add(pipe([[x, 0.02, -2.72], [x, 2.35, -3.16]], 0.02, { seg: 6 }), oak);
  for (let k = 0; k < 7; k++) p.add(cyl(0.014, 0.014, 0.36, 6), oak, [0.8, 0.28 + k * 0.32, -2.77 - k * 0.0605], [0, 0, HALF]);
  // a table of things somebody thinks you should read
  p.add(rbox(1.3, 0.05, 0.62, 0.02), oak, [-0.12, 0.74, -2.25]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.add(lathe([[0.03, 0], [0.022, 0.1], [0.035, 0.3], [0.024, 0.5], [0.035, 0.72]], 10, { cap: 'none' }), oak, [-0.12 + sx * 0.58, 0, -2.25 + sz * 0.24]);
  for (let i = 0; i < 6; i++) {
    const n = 2 + Math.floor(r() * 5), x = -0.62 + i * 0.2, z = -2.25 + (i % 2 ? 0.13 : -0.12);
    for (let k = 0; k < n; k++) p.add(rbox(0.15, 0.028, 0.21, 0.004, 1), spine(), [x, 0.78 + k * 0.029, z], [0, (r() - 0.5) * 0.3, 0]);
  }
  p.add(lathe([[0.07, 0], [0.07, 0.015], [0.012, 0.03], [0.01, 0.3]], 14, { cap: 'none' }), color(0xb8923a, 0.35, 0.7), [0.38, 0.765, -2.2]);
  p.add(lathe([[0.13, 0], [0.07, 0.13]], 18, { cap: 'none' }), M.emissive(0xcfe8b8, 1.4), [0.38, 1.0, -2.2]);
  // a rug, a globe, and somebody who has been in that chair since Tuesday
  p.add(rbox(2.2, 0.012, 1.3, 0.005), color(0x7a2430, 0.95), [0, 0.008, -1.3]);
  p.add(rbox(2.0, 0.014, 1.1, 0.005), color(0xc9a36a, 0.95), [0, 0.009, -1.3]);
  p.add(rbox(1.9, 0.016, 1.0, 0.005), color(0x2c3f5a, 0.95), [0, 0.01, -1.3]);
  const cx = X - 0.72, hide = color(0x5a2a1c, 0.45);
  p.add(rbox(0.62, 0.2, 0.6, 0.07), hide, [cx, 0.36, -1.75]);
  p.add(rbox(0.66, 0.62, 0.18, 0.08), hide, [cx, 0.74, -2.05], [-0.18, 0, 0]);
  for (const sx of [-1, 1]) p.add(rbox(0.14, 0.34, 0.62, 0.06), hide, [cx + sx * 0.33, 0.5, -1.76]);
  person(g, cx, -1.88, -0.25, 0x35506a, { seat: 0.46, arms: [0.75, 1.35, 0.75, 1.35], nod: -0.3 });
  p.add(rbox(0.2, 0.02, 0.26, 0.005, 1), color(0x7a2026, 0.7), [cx - 0.05, 0.86, -1.5], [0.7, -0.25, 0]);
  p.add(ball(0.17, 22), color(0x3a7a86, 0.4), [-0.98, 1.02, -1.0]);
  p.add(torus(0.195, 0.01, 26, 6), color(0xb8923a, 0.4, 0.7), [-0.98, 1.02, -1.0], [0, 0.4, 0.35]);
  p.add(lathe([[0.17, 0], [0.16, 0.03], [0.03, 0.08], [0.025, 0.7], [0.05, 0.82]], 14, { cap: 'none' }), oak, [-0.98, 0, -1.0]);
  person(g, -0.55, -2.92, 0.15, 0x4a6a3f, { arms: [0.55, 1.1, 0.4, 0.9] });
  p.build(g);
  festoon(g, 1.25, -2.8);
  return g;
}

/** Hair, tattoos, tans and anything else that's done to you in a chair. */
export function barber() {
  const { g, p } = shell(wallTex('tiles', '#e9e6dc', '#e9e6dc', '#1f4a52'), floorMat(0x1e2226, false), 0xf4f1e8, 0x1f4a52, 0xfff2de, 5.4);
  const teal = color(0x1f4a52, 0.55), chrome = color(0xc8ced4, 0.22, 0.8), red = color(0x8a1f24, 0.42), wood = color(0x7a5432, 0.55), r = rng(33);
  const glass = [0x3a6fa8, 0x2f8f5a, 0xb8692a, 0xd8d2c4, 0x8a2a4a].map((h) => color(h, 0.18));
  /** A chair you can be pumped up in, facing local +Z. */
  const throne = (at: V3, yaw: number) => {
    const s = new Parts();
    s.add(lathe([[0.27, 0], [0.27, 0.03], [0.06, 0.07], [0.05, 0.36]], 22, { cap: 'none' }), chrome);
    s.add(rbox(0.52, 0.13, 0.52, 0.05), red, [0, 0.45, 0]);
    s.add(rbox(0.48, 0.56, 0.11, 0.05), red, [0, 0.8, -0.27], [-0.14, 0, 0]);
    s.add(rbox(0.24, 0.14, 0.09, 0.04), red, [0, 1.2, -0.33], [-0.14, 0, 0]);
    for (const x of [-1, 1]) {
      s.add(pipe([[x * 0.29, 0.45, 0.18], [x * 0.31, 0.68, 0.18], [x * 0.31, 0.68, -0.2], [x * 0.28, 0.6, -0.26]], 0.017, { seg: 8 }), chrome);
      s.add(rbox(0.07, 0.04, 0.32, 0.015), red, [x * 0.31, 0.7, 0]);
    }
    s.add(rbox(0.36, 0.02, 0.2, 0.008), chrome, [0, 0.2, 0.44], [0.3, 0, 0]);
    p.sub(s, at, [0, yaw, 0]);
  };
  // stations down the left: mirror with bulbs round it, a shelf of bottles, a chair
  for (const z of [-2.55, -1.15]) {
    p.add(rbox(0.05, 1.12, 0.86, 0.02), wood, [-X + 0.03, 1.62, z]);
    p.add(UNIT, color(0xaec4c8, 0.12, 0.35), [-X + 0.06, 1.62, z], null, [0.012, 1.0, 0.74]);
    for (const s of [-1, 1]) for (let k = 0; k < 5; k++) p.add(ball(0.03, 10), M.emissive(0xfff0cf, 1.7), [-X + 0.07, 1.2 + k * 0.21, z + s * 0.4]);
    p.add(rbox(0.32, 0.05, 1.0, 0.015), wood, [-X + 0.17, 0.92, z]);
    p.add(rbox(0.28, 0.2, 0.9, 0.015), teal, [-X + 0.15, 0.79, z]);
    for (let k = 0; k < 9; k++) {
      const h = 0.11 + r() * 0.13, m = glass[Math.floor(r() * glass.length)];
      p.add(lathe([[0.026, 0], [0.028, 0.01], [0.028, h * 0.7], [0.01, h * 0.84], [0.011, h], [0.0001, h]], 10, { cap: 'none' }), m, [-X + 0.1 + (k % 2) * 0.09, 0.946, z - 0.4 + k * 0.1]);
    }
  }
  throne([-0.92, 0, -2.5], -HALF + 0.45);
  throne([-0.92, 0, -1.1], -HALF + 0.25);
  // one in the chair under a sheet, and one with the scissors
  person(g, -0.92, -2.5, -HALF + 0.45, 0xf0eee8, { seat: 0.5, arms: [0.3, 1.1, 0.3, 1.1] });
  person(g, -0.42, -2.92, -0.95, 0x20252a, { apron: 0x7a5432, arms: [0.95, 1.0, 0.8, 1.15], nod: -0.1 });
  // the back: a bench for waiting on, a hat stand, framed styles nobody has asked for since 1986
  p.add(rbox(1.3, 0.09, 0.42, 0.03), red, [0.95, 0.46, -D + 0.28]);
  p.add(rbox(1.3, 0.4, 0.08, 0.03), red, [0.95, 0.78, -D + 0.09]);
  for (const x of [0.36, 1.54]) for (const z of [-D + 0.12, -D + 0.44]) p.add(cyl(0.018, 0.018, 0.42, 8), chrome, [x, 0.21, z]);
  person(g, 1.18, -D + 0.42, 0.1, 0x7a2f3a, { seat: 0.5, arms: [0.7, 1.4, 0.7, 1.4], nod: -0.28 });
  for (let i = 0; i < 4; i++) {
    const x = -0.35 + i * 0.5, y = 1.95 + (i % 2) * 0.05, hair = [0x3a2212, 0xb98a44, 0x141012, 0x8a3a1c][i], skin = [0xdfb7a0, 0xcf9f83, 0x6c4836, 0xd9ab91][i];
    p.add(rbox(0.38, 0.5, 0.03, 0.01), color(0x17171a, 0.5), [x, y, -D + 0.03]);
    p.add(UNIT, color([0xe2d6b8, 0xc4d6d4, 0xe8c9b0, 0xd2d8c0][i], 0.8), [x, y, -D + 0.047], null, [0.32, 0.44, 0.004]);
    p.add(ball(0.075, 14, 1.25, 1, 0.12), color(skin, 0.8), [x, y - 0.01, -D + 0.055]);
    p.add(ball(0.085, 14, 0.9, 1.05 + (i % 2) * 0.25, 0.14), color(hair, 0.9), [x, y + 0.07, -D + 0.058]);
    p.add(rbox(0.2, 0.09, 0.01, 0.02), color(0x2c3f5a, 0.8), [x, y - 0.165, -D + 0.054]);
  }
  // the pole, a till on a counter down the right, towels
  p.add(cyl(0.075, 0.075, 0.62, 18), M.stripes('#c4161c', '#f4f1ea'), [X - 0.2, 1.75, -0.7], [0, 0, 0]);
  for (const y of [1.42, 2.08]) p.add(lathe([[0.09, -0.03], [0.095, 0], [0.07, 0.04], [0.0001, 0.06]], 16, { cap: 'none' }), chrome, [X - 0.2, y, -0.7]);
  p.add(rbox(0.5, 0.92, 1.1, 0.02), teal, [X - 0.27, 0.46, -1.55]);
  p.add(rbox(0.56, 0.05, 1.18, 0.015), wood, [X - 0.28, 0.945, -1.55]);
  p.add(rbox(0.24, 0.12, 0.26, 0.02), color(0x22252b, 0.5), [X - 0.3, 1.03, -1.3]);
  p.add(UNIT, M.emissive(0x9fd8ff, 0.9), [X - 0.33, 1.16, -1.32], [0, -HALF, 0], [0.2, 0.12, 0.01]);
  for (let k = 0; k < 6; k++) p.add(cyl(0.05, 0.05, 0.3, 12), color(k % 2 ? 0xf4f1ea : 0x3a7a86, 0.95), [X - 0.3 + (k % 3 - 1) * 0.105, 1.02 + Math.floor(k / 3) * 0.09, -1.85], [HALF, 0, 0]);
  for (const y of [1.55, 1.95]) {
    p.add(rbox(0.22, 0.03, 1.5, 0.01), wood, [X - 0.12, y, -2.3]);
    for (let k = 0; k < 13; k++) bottle(p, [X - 0.12, y + 0.015, -2.98 + k * 0.112], glass[Math.floor(r() * glass.length)], 0.17 + r() * 0.08);
  }
  p.build(g);
  festoon(g, 0.35, -2.98);
  return g;
}

/** Clothes, shoes, spectacles, phones: white walls, pale wood, not much on the shelves. */
export function boutique() {
  const { g, p } = shell(wallTex('stripe', '#ece7de', '#e6e0d5', '#d8d0c2'), floorMat(0xb98f62, true), 0xf6f3ec, 0xf4f1ea, 0xfff4e2, 6.2);
  const ash = color(0xc9a77a, 0.6), white = color(0xf2efe8, 0.6), brass = color(0xb8923a, 0.35, 0.75), r = rng(57);
  const CLOTH = [0x2c3f5a, 0x8a2f3a, 0xc9a36a, 0x4a6a4f, 0xe2d6c4, 0x3a3a40, 0xb8603a, 0x6a4a6a, 0x7a98a8];
  const cloth = (i = Math.floor(r() * CLOTH.length)) => color(CLOTH[i % CLOTH.length], 0.95);
  // coats and frocks on a rail down the left
  p.add(cyl(0.016, 0.016, 2.7, 8), brass, [-X + 0.34, 1.78, -1.85], [HALF, 0, 0]);
  for (const z of [-3.15, -0.55]) p.add(pipe([[-X, 1.92, z], [-X + 0.2, 1.92, z], [-X + 0.34, 1.8, z]], 0.014, { curve: true, seg: 6 }), brass);
  for (let i = 0; i < 26; i++) {
    const z = -3.08 + i * 0.097, long = 0.62 + ((i * 5) % 7) * 0.075;
    p.add(loft([{ t: -long, w: 0.2 + (i % 3) * 0.02, d: 0.028 }, { t: -0.3, w: 0.18, d: 0.03 }, { t: -0.05, w: 0.2, d: 0.03 }, { t: 0, w: 0.06, d: 0.022 }], { seg: 12, sub: 1, cap: 'flat' }), cloth((i * 3) >> 1), [-X + 0.34, 1.7, z], [0, (r() - 0.5) * 0.16, 0]);
    p.add(torus(0.022, 0.004, 8, 4), brass, [-X + 0.34, 1.76, z], [0, 0, 0]);
  }
  p.add(rbox(0.42, 0.04, 2.8, 0.01), ash, [-X + 0.22, 2.12, -1.85]);
  for (let i = 0; i < 8; i++) {
    // hat boxes and folded blankets along the top
    if (i % 3 === 0) p.add(cyl(0.15, 0.15, 0.19, 22), cloth(), [-X + 0.22, 2.235, -3.0 + i * 0.33]);
    else for (let k = 0; k < 3; k++) p.add(rbox(0.32, 0.055, 0.26, 0.024), cloth(), [-X + 0.22, 2.17 + k * 0.057, -3.0 + i * 0.33]);
  }
  // shelves along the back, each niche lit: shoes, bags, spectacles
  p.add(UNIT, white, [0.25, 1.45, -D + 0.02], null, [2.7, 1.9, 0.04]);
  for (let k = 0; k <= 4; k++) p.add(rbox(2.74, 0.035, 0.26, 0.008), ash, [0.25, 0.56 + k * 0.44, -D + 0.14]);
  for (let i = 0; i <= 5; i++) p.add(rbox(0.035, 1.8, 0.26, 0.008), ash, [-1.1 + i * 0.54, 1.44, -D + 0.14]);
  const shoe = (s: Parts, x: number, z: number, m: THREE.Material, heel: boolean) => {
    s.add(loft([{ t: -0.12, w: 0.03, d: [0.03, 0.035] }, { t: -0.07, w: 0.036, d: [0.034, 0.065] }, { t: 0.0, w: 0.036, d: [0.03, 0.05] }, { t: 0.08, w: 0.042, d: [0.026, 0.026] }, { t: 0.135, w: 0.026, d: [0.02, 0.012] }], { axis: 'z', seg: 12, sub: 2, cap: 'round', dome: 0.012 }), m, [x, heel ? 0.06 : 0.036, z]);
    if (heel) s.add(cyl(0.008, 0.014, 0.05, 6), m, [x, 0.025, z - 0.1]);
    else s.add(rbox(0.082, 0.02, 0.27, 0.008, 1), color(0xf0ece2, 0.7), [x, 0.012, z]);
  };
  for (let k = 0; k < 4; k++) for (let i = 0; i < 5; i++) {
    const s = new Parts(), kind = (k + i * 2) % 4, m = cloth();
    p.add(UNIT, M.emissive(0xfff0d0, 1.0), [-0.83 + i * 0.54, 0.97 + k * 0.44, -D + 0.05], null, [0.42, 0.012, 0.02]);
    if (kind < 2) for (const x of [-0.06, 0.06]) shoe(s, x, 0, m, kind === 1);
    else if (kind === 2) {
      s.add(loft([{ t: 0, w: 0.13, d: 0.055 }, { t: 0.17, w: 0.1, d: 0.035 }], { axis: 'y', seg: 16, sub: 1, cap: 'flat' }), m);
      s.add(pipe([[-0.06, 0.16, 0], [-0.05, 0.27, 0], [0.05, 0.27, 0], [0.06, 0.16, 0]], 0.008, { curve: true, seg: 6 }), m);
    } else for (let q = 0; q < 3; q++) for (const x of [-0.034, 0.034]) s.add(torus(0.028, 0.004, 16, 5), color([0x2a1a10, 0xb8923a, 0x7a2026][q], 0.3), [x + (q - 1) * 0.16, 0.05, 0.05], [-0.3, 0, 0]);
    p.sub(s, [-0.83 + i * 0.54, 0.585 + k * 0.44, -D + 0.14], [0, (r() - 0.5) * 0.5, 0]);
  }
  // a dressed dummy each side of the window
  const dummy = (x: number, z: number, top: THREE.Material, skirt: THREE.Material, yaw: number) => {
    const s = new Parts(), shell_ = color(0xe6dccb, 0.5);
    s.add(cyl(0.2, 0.22, 0.03, 24), ash, [0, 0.015, 0]);
    s.add(cyl(0.014, 0.014, 0.8, 8), brass, [0, 0.42, 0]);
    s.add(loft([{ t: 0.62, w: 0.24, d: 0.2 }, { t: 0.9, w: 0.185, d: 0.15 }, { t: 1.08, w: 0.14, d: 0.105 }], { seg: 30, sub: 2, cap: 'none', mod: (a, v) => 1 + 0.05 * Math.sin(a * 9) * (1 - v) }), skirt);
    s.add(loft([{ t: 1.04, w: 0.15, d: 0.11 }, { t: 1.18, w: 0.15, d: 0.115 }, { t: 1.34, w: 0.18, d: 0.13 }, { t: 1.46, w: 0.17, d: 0.095 }, { t: 1.52, w: 0.06, d: 0.055 }], { seg: 24, sub: 2, cap: 'round' }), top);
    s.add(lathe([[0.05, 1.5], [0.042, 1.58], [0.0001, 1.6]], 14, { cap: 'none' }), shell_);
    s.add(torus(0.075, 0.022, 20, 8), cloth(2), [0, 1.52, 0.01], [HALF - 0.2, 0, 0]);
    p.sub(s, [x, 0, z], [0, yaw, 0]);
  };
  dummy(X - 0.42, -2.55, cloth(1), cloth(5), -0.7);
  dummy(X - 0.42, -1.35, cloth(6), cloth(0), -0.8);
  // the table in the middle with jumpers on it, and the counter
  p.add(rbox(1.35, 0.9, 0.46, 0.02), white, [-0.1, 0.45, -2.6]);
  p.add(rbox(1.45, 0.045, 0.54, 0.012), ash, [-0.1, 0.92, -2.6]);
  for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) p.add(rbox(0.27, 0.042, 0.22, 0.02), cloth(i * 2 + k), [-0.56 + i * 0.32, 0.965 + k * 0.044, -2.56], [0, (r() - 0.5) * 0.12, 0]);
  p.add(rbox(0.2, 0.14, 0.02, 0.008), color(0xf2f2f0, 0.4), [0.42, 1.05, -2.6], [-0.25, 0, 0]);
  p.add(UNIT, M.emissive(0xdfeeff, 0.8), [0.42, 1.05, -2.588], [-0.25, 0, 0], [0.18, 0.12, 0.003]);
  person(g, 0.36, -3.0, -0.1, 0x2a2c34, { arms: [0.5, 0.9, 0.35, 1.2] });
  // a long glass
  p.add(rbox(0.04, 1.8, 0.62, 0.015), brass, [X - 0.03, 1.2, -0.55]);
  p.add(UNIT, color(0xb4c4c8, 0.12, 0.3), [X - 0.055, 1.2, -0.55], null, [0.01, 1.68, 0.52]);
  p.build(g);
  festoon(g, -0.75, -2.98);
  return g;
}

/** Bread, fish, tins, fruit, a lottery ticket and a mop: the corner shop. */
export function grocer() {
  const { g, p } = shell(wallTex('boards', '#dfe4dc', '#c4ccc2', '#7a9a86'), floorMat(0xb8b2a4, false), 0xf0efe8, 0xe8e6dc, 0xf6fbff, 6.0);
  const steel = color(0xd4d6d4, 0.5), r = rng(91), wood = color(0x9a6f42, 0.7);
  const PACK = [0xc4161c, 0xe2a51c, 0x2456a4, 0x2e7d32, 0xf0ece0, 0x6a2a7a, 0xd8602a, 0x1f8a8a, 0x3a2418];
  const pack = () => color(PACK[Math.floor(r() * PACK.length)], 0.5);
  // tins, boxes and packets up both sides
  for (const sx of [-1, 1]) {
    p.add(UNIT, steel, [sx * (X - 0.015), 1.15, -1.95], null, [0.03, 2.2, 2.7]);
    for (let k = 0; k < 6; k++) {
      const y = 0.16 + k * 0.38;
      p.add(rbox(0.34, 0.025, 2.7, 0.006), steel, [sx * (X - 0.18), y, -1.95]);
      p.add(UNIT, color([0xe2c81c, 0xf4f4f0][k % 2], 0.6), [sx * (X - 0.352), y, -1.95], null, [0.004, 0.034, 2.68]);
      for (let z = -3.24; z < -0.72;) {
        // half a dozen of whatever it is, side by side
        const m = pack(), lid = pack(), kind = Math.floor(r() * 3), n = 3 + Math.floor(r() * 4), w = kind === 0 ? 0.078 : kind === 1 ? 0.1 : 0.085, h = kind === 0 ? 0.11 : 0.18 + r() * 0.11;
        for (let i = 0; i < n && z < -0.72; i++, z += w + 0.006) {
          const at: V3 = [sx * (X - 0.24), y + 0.014 + h / 2, z + w / 2];
          if (kind === 0) for (const up of [0, 1]) {
            p.add(cyl(0.037, 0.037, h * 0.92, 12), m, [at[0], at[1] + up * h, at[2]]);
            p.add(cyl(0.0375, 0.0375, h * 0.4, 12, true), color(0xf4f1e6, 0.6), [at[0], at[1] + up * h, at[2]]);
          } else if (kind === 1) {
            p.add(rbox(0.16, h, w * 0.96, 0.004, 1), m, at);
            p.add(UNIT, lid, [at[0] - sx * 0.0805, at[1] + h * 0.12, at[2]], null, [0.002, h * 0.34, w * 0.74]);
          } else bottle(p, [at[0], y + 0.014, at[2]], m, h + 0.05);
        }
        z += 0.03;
      }
    }
  }
  // fridges along the back, lit from inside
  for (let i = 0; i < 3; i++) {
    const x = -0.78 + i * 0.78;
    p.add(rbox(0.76, 2.1, 0.1, 0.01), color(0x2a2e32, 0.5), [x, 1.05, -D + 0.05]);
    p.add(UNIT, M.emissive(0xdcefff, 0.62), [x, 1.08, -D + 0.105], null, [0.66, 1.82, 0.004]);
    for (let k = 0; k < 5; k++) {
      p.add(UNIT, steel, [x, 0.24 + k * 0.36, -D + 0.17], null, [0.66, 0.012, 0.13]);
      let m = pack();
      for (let j = 0; j < 8; j++) {
        if (j % 3 === 0) m = pack();
        bottle(p, [x - 0.29 + j * 0.083, 0.247 + k * 0.36, -D + 0.17], m, 0.27);
      }
    }
    for (const s of [-1, 1]) p.add(rbox(0.035, 1.92, 0.03, 0.008), color(0x2a2e32, 0.4), [x + s * 0.345, 1.08, -D + 0.25]);
    p.add(rbox(0.02, 0.5, 0.03, 0.008), steel, [x + 0.3, 1.08, -D + 0.28]);
    p.add(rbox(0.74, 0.22, 0.12, 0.02), color([0xc4161c, 0x2456a4, 0x2e7d32][i], 0.5), [x, 2.24, -D + 0.08]);
    p.add(rbox(0.5, 0.05, 0.01, 0.004), color(0xf4f1e6, 0.6), [x, 2.24, -D + 0.145]);
  }
  // the counter: papers, sweeties, a till, whoever's been on since six
  p.add(rbox(1.5, 0.92, 0.46, 0.015), color(0x7a9a86, 0.65), [0.2, 0.46, -2.35]);
  p.add(rbox(1.6, 0.045, 0.54, 0.012), wood, [0.2, 0.94, -2.35]);
  for (let i = 0; i < 9; i++) p.add(rbox(0.15, 0.2, 0.03, 0.01), pack(), [-0.42 + i * 0.158, 0.34 + (i % 2) * 0.26, -2.1], [-0.15, 0, 0]);
  p.add(rbox(0.3, 0.15, 0.28, 0.02), color(0x22252b, 0.5), [0.62, 1.04, -2.4]);
  p.add(UNIT, M.emissive(0x9fd8ff, 0.9), [0.62, 1.2, -2.38], [-0.3, 0, 0], [0.22, 0.13, 0.01]);
  for (let i = 0; i < 5; i++) {
    const x = -0.5 + i * 0.17;
    p.add(lathe([[0.055, 0], [0.062, 0.02], [0.062, 0.15], [0.045, 0.18]], 14, { cap: 'none' }), color([0xd8602a, 0xc4161c, 0xe2c81c, 0x6a2a7a, 0x2e7d32][i], 0.2), [x, 0.963, -2.42]);
    p.add(cyl(0.05, 0.05, 0.035, 14), color(0xc4161c, 0.5), [x, 1.16, -2.42]);
  }
  for (let k = 0; k < 7; k++) p.add(rbox(0.26, 0.012, 0.34, 0.003, 1), color(0xe8e6de, 0.9), [0.18, 0.97 + k * 0.013, -2.28], [0, (r() - 0.5) * 0.08, 0]);
  person(g, 0.3, -2.86, -0.05, 0x3a6fa8, { apron: 0x2f5a4a, arms: [0.55, 0.9, 0.5, 1.0] });
  // boxes of fruit by the window
  const fruit = [0xe27a1c, 0x8ab82e, 0xc4261c, 0xe2c23a, 0x4a8a3a];
  for (let i = 0; i < 5; i++) {
    const x = -1.02 + i * 0.5, tilt = 0.42;
    const s = new Parts();
    s.add(rbox(0.46, 0.02, 0.36, 0.004), wood, [0, 0, 0]);
    for (const z of [-0.18, 0.18]) s.add(rbox(0.46, 0.12, 0.014, 0.004), wood, [0, 0.06, z]);
    for (const q of [-0.226, 0.226]) s.add(rbox(0.014, 0.12, 0.36, 0.004), wood, [q, 0.06, 0]);
    for (let a = 0; a < 5; a++) for (let b = 0; b < 4; b++) s.add(ball(0.046, 10, 0.95), color(fruit[i], 0.5), [-0.178 + a * 0.089 + (b % 2) * 0.01, 0.075 + ((a * 3 + b) % 3) * 0.012, -0.132 + b * 0.087], null, null, 0.86 + r() * 0.24);
    p.sub(s, [x, 0.62, -0.72], [tilt, 0, 0]);
  }
  for (const x of [-1.2, 0, 1.2]) p.add(rbox(0.05, 0.6, 0.3, 0.01), wood, [x, 0.3, -0.74]);
  chair(p, -1.02, -2.9, 0.5, wood);
  picture(p, [-1.2, 2.45, -D + 0.03], 0, 0.3, 0.22, 0xc9d8e2, 0x4a6a8a);
  p.build(g);
  festoon(g, -1.0, -2.55);
  return g;
}
