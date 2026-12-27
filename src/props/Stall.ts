import * as THREE from 'three';
import { G } from '../ctx';
import { M, color, mapMat } from '../art/Materials';
import { ball, cyl, lathe, loft, model as shared, Parts, pipe, q, rbox, torus, V3 } from '../art/Model';
import { FINE } from '../art/Architecture';
import { hatMesh } from '../art/Humanoid';
import * as F from '../art/Fixtures';
import * as LM2 from '../art/Landmarks2';
import { signTex } from '../art/Textures';
import type { Part } from '../destruction/Destruction';
import { XMAS } from '../season/Season';
import { stallLamp, stallLights } from '../season/Rides';
import { dry } from '../season/Winter';
import { edgeL, edgeR, theta, toWorld } from '../world/Road';
import { haggis, yawQ } from './Props';

/** What a market stall sells. */
export type Wares = 'haggis' | 'scarf' | 'fudge' | 'wine' | 'hat' | 'churro' | 'bauble' | 'pie';

const model = (key: string, make: () => THREE.Object3D) => shared(key, () => dry(make));
const TAU = Math.PI * 2, WOOL = [0xb3121c, 0x17573a, 0x24407c, 0xe2b23c, 0x6a2a5c, 0xe8e4da], GLASS_BALLS = [0xc4121a, 0xd9a520, 0x1c6b3c, 0x2a4fa8, 0xd8dce4];

/** A mug of something hot: 0.09 across, centred. */
const mugModel = (hex: number) => model(`mug|${hex}`, () => {
  const p = new Parts(), china = color(hex, 0.35);
  p.add(lathe([[0.0001, -0.052], [0.036, -0.052], [0.042, -0.046], [0.044, 0.05], [0.039, 0.05], [0.038, 0.034]], q(18, 9), { cap: 'none' }), china);
  p.add(cyl(0.038, 0.038, 0.002, q(18, 9)), color(0x3d0a12, 0.12), [0, 0.035, 0]);
  p.add(torus(0.026, 0.006, q(14, 8), 6, Math.PI), china, [0, 0, 0.042], [Math.PI / 2, 0, Math.PI / 2]);
  return p.build();
});

/** The urn it comes out of: copper, with a brass tap and a lid. 0.44 tall, centred. */
const urnModel = () => model('urn', () => {
  const p = new Parts(), copper = color(0xb5653a, 0.3, 0.85), brass = M.gold();
  p.add(lathe([[0.13, -0.22], [0.145, -0.2], [0.145, -0.17], [0.13, -0.15], [0.135, 0.1], [0.12, 0.14], [0.125, 0.15], [0.09, 0.19], [0.03, 0.205], [0.0001, 0.206]], q(24, 12), { cap: 'none' }), copper);
  p.add(ball(0.022, 10), color(0x1a1410, 0.5), [0, 0.225, 0]);
  p.add(pipe([[0.13, -0.1, 0], [0.185, -0.1, 0], [0.19, -0.13, 0]], 0.011, { seg: 8 }), brass);
  p.add(rbox(0.012, 0.05, 0.012, 0.004, 1), brass, [0.165, -0.07, 0]);
  for (const z of [-1, 1]) p.add(torus(0.035, 0.007, 12, 6, Math.PI), brass, [0, 0.06, z * 0.133], [0, Math.PI / 2, z * 0.6]);
  return p.build();
});

/** A paper cone of churros, standing up: 0.26 tall, centred. */
const churroModel = () => model('churro', () => {
  const p = new Parts(), dough = color(0xb87434, 0.8), sugar = color(0xd9a86a, 0.95);
  p.add(lathe([[0.012, -0.13], [0.052, 0.03], [0.05, 0.03]], q(16, 8), { cap: 'none' }), M.stripes('#f4ecd8', '#c4161c'));
  const ridged = (a: number) => 1 + 0.16 * Math.cos(a * 6);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU, x = Math.cos(a) * 0.024, z = Math.sin(a) * 0.024;
    p.add(loft([{ t: -0.05, w: 0.011 }, { t: 0.11 + (i % 3) * 0.012, w: 0.012 }], { axis: 'y', seg: q(18, 6), cap: 'round', dome: 0.006, mod: ridged }), i % 2 ? dough : sugar, [x, 0, z], [Math.sin(a) * 0.16, 0, -Math.cos(a) * 0.16]);
  }
  return p.build();
});

/** A tray of four glass balls: 0.24 square, centred. */
const baubleModel = (i: number) => model(`baubles|${i}`, () => {
  const p = new Parts(), card = color(0x5a3a24, 0.9);
  p.add(rbox(0.24, 0.012, 0.24, 0.003, 1), card, [0, -0.055, 0]);
  for (const [x, z, a] of [[0.118, 0, 0], [-0.118, 0, 0], [0, 0.118, Math.PI / 2], [0, -0.118, Math.PI / 2]]) p.add(rbox(0.006, 0.055, 0.24, 0.002, 1), card, [x, -0.03, z], [0, a, 0]);
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([x, z], k) => {
    const c = color(GLASS_BALLS[(i + k) % GLASS_BALLS.length], 0.14, 0.45);
    p.add(ball(0.05, q(18, 9)), c, [x * 0.054, 0.0, z * 0.054]);
    p.add(cyl(0.012, 0.012, 0.016, 8), M.gold(), [x * 0.054, 0.052, z * 0.054]);
  });
  return p.build();
});

/** A pie in its foil: 0.13 across, centred. */
const pieModel = () => model('pie', () => {
  const p = new Parts();
  p.add(lathe([[0.045, -0.03], [0.062, 0.012], [0.067, 0.014], [0.06, 0.016]], q(20, 10), { cap: 'none', shade: (a) => 0.88 + 0.12 * Math.cos(a * 20) }), color(0xc4c8cc, 0.3, 0.9));
  p.add(lathe([[0.063, 0.014], [0.064, 0.024], [0.056, 0.03], [0.03, 0.036], [0.006, 0.037], [0.0001, 0.03]], q(20, 10), { cap: 'none', shade: (a) => 0.93 + 0.07 * Math.cos(a * 16) }), color(0xc07a2c, 0.55));
  return p.build();
});

const hatModel = (i: number) => model(`stallhat|${i}`, () => {
  const g = new THREE.Group(), h = hatMesh('bobble', color(WOOL[i % WOOL.length], 0.95), 1)!;
  const b = new THREE.Box3().setFromObject(h), c = b.getCenter(new THREE.Vector3());
  h.position.sub(c);
  g.add(h);
  return g;
});

/** What hangs from the rail along the front of the canopy: `x` is the street side. */
function hangings(kind: Wares, x: number) {
  const g = new THREE.Group(), p = new Parts(), cord = color(0x2a2018, 0.9);
  const row = (n: number, f: (z: number, i: number) => void) => { for (let i = 0; i < n; i++) f(-0.84 + (1.68 * i) / (n - 1), i); };
  if (kind === 'scarf') row(FINE ? 7 : 4, (z, i) => {
    if (Math.abs(z) < 0.2) return;
    const t = M.tartan((['red', 'green', 'blue', 'dress'] as const)[i % 4]);
    p.add(loft([{ t: -0.62, w: 0.095, d: 0.008 }, { t: -0.3, w: 0.08, d: 0.012 }, { t: 0, w: 0.03, d: 0.02 }], { axis: 'y', seg: 8, sub: 2, cap: 'flat', uv: [0.5, 1.6] }), t, [-x * 0.8, -0.1, z], [0, Math.PI / 2, 0]);
  });
  if (kind === 'hat') row(FINE ? 6 : 3, (z, i) => {
    const h = hatModel(i + 2).clone();
    h.position.set(-x * 0.78, -0.3, z);
    g.add(h);
    p.add(cyl(0.003, 0.003, 0.16, 4), cord, [-x * 0.78, -0.12, z]);
  });
  if (kind === 'bauble') row(FINE ? 11 : 6, (z, i) => {
    const drop = 0.14 + ((i * 7) % 5) * 0.05, r = 0.038 + ((i * 3) % 3) * 0.009;
    p.add(cyl(0.0015, 0.0015, drop, 3), cord, [x * 0.72, -0.1 - drop / 2, z]);
    p.add(ball(r, q(16, 8)), color(GLASS_BALLS[i % GLASS_BALLS.length], 0.14, 0.45), [x * 0.72, -0.1 - drop - r, z]);
  });
  if (kind === 'haggis' || kind === 'pie') row(FINE ? 5 : 3, (z, i) => {
    // a string of sausages, or of haggis
    const at: V3[] = [];
    for (let k = 0; k <= 4; k++) at.push([-x * 0.78, -0.12 - k * 0.12, z + (k % 2 ? 0.02 : -0.02)]);
    p.add(pipe(at, 0.004, { seg: 4 }), cord);
    for (let k = 0; k < 3 + (i % 2); k++) p.add(ball(0.04, q(12, 6), 1.35, 0.85, 0.85), color(kind === 'pie' ? 0x9a4a30 : 0x6b3b22, 0.6), [-x * 0.78, -0.2 - k * 0.115, z], [0, 0, (k % 2 ? 1 : -1) * 0.25]);
  });
  p.build(g);
  return g;
}

/** A market stall: striped canopy on four posts, a counter with its wares laid out, and whoever's minding it. */
export function stall(s: number, u: number, kind: Wares, title: string, stripe: [string, string]) {
  const posts: Part[] = [], qy = yawQ(theta(s)), side = u > 0 ? 1 : -1;
  const ctr = toWorld(s, u, 0);
  // x across the street (+ = right), z along it
  const off = (x: number, y: number, z: number) => new THREE.Vector3(-x, y, z).applyQuaternion(qy).add(ctr);
  for (const [x, z] of [[-0.7, -0.9], [0.7, -0.9], [-0.7, 0.9], [0.7, 0.9]]) {
    posts.push(G.destruction.add(off(x, 1.15, z), qy, [0.04, 1.15, 0.04], { shape: 'cyl', mat: M.wood(28, 30, 2), density: 700, release: 12, sound: 'wood', points: 30, label: 'Market Stall' }));
  }
  const top = LM2.stallCanopyModel(M.stripes(stripe[0], stripe[1]));
  dry(() => top.add(hangings(kind, side)));
  if (XMAS) {
    stallLights(top, Math.round(s));
    stallLamp(s, u);
  }
  const canopy = G.destruction.add(off(0, 2.38, 0), qy, [0.85, 0.06, 1.05], {
    visual: top, pieceMat: M.stripes(stripe[0], stripe[1]), density: 200, release: 40, supports: posts, sound: 'soft', points: 60, label: 'Market Stall',
  });
  const counter = G.destruction.add(off(0, 0.48, 0), qy, [0.62, 0.45, 0.85], {
    visual: LM2.stallCounterModel(), pieceMat: M.wood(30, 36, 7), density: 250, release: 25, fracture: [2, 2, 3], fractureLoad: 120, sound: 'wood', points: 80, label: 'Market Stall', retain: 0.85,
  });
  // sign
  const sg = new THREE.Group();
  const sm = mapMat(signTex([title], '#14284a', '#f2c14e', 256, 64));
  const board = F.shopBoard(1.6, 0.4, sm);
  board.rotation.y = (side * Math.PI) / 2;
  sg.add(board);
  G.destruction.add(off(-side * 0.88, 2.0, 0), qy, [0.02, 0.2, 0.8], { visual: sg, density: 100, release: 20, supports: [canopy], sound: 'wood' });

  const goods: Part[] = [], TOP = 0.93, n = kind === 'haggis' ? 6 : FINE ? 10 : 6;
  const put = (x: number, z: number, half: V3, visual: THREE.Object3D, density: number, label: string, yaw = 0, o = {}) =>
    goods.push(G.destruction.add(off(x, TOP + half[1] + 0.004, z), qy.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw)), half, { visual, dynamic: true, density, points: 20, label, sound: 'soft', ...o }));
  if (kind === 'wine') put(side * 0.28, 0.5, [0.14, 0.22, 0.14], urnModel(), 300, 'Glühwein Urn', side > 0 ? 0 : Math.PI, { sound: 'metal', points: 60 });
  for (let i = 0; i < n; i++) {
    // two rows, not too tidy
    const back = i % 2, z = -0.68 + ((i + 0.3) * 1.42) / n + (Math.random() - 0.5) * 0.03, x = side * (back ? 0.2 : -0.28) + (Math.random() - 0.5) * 0.05, a = (Math.random() - 0.5) * 0.5;
    if (kind === 'wine' && back && z > 0.2) continue;
    if (kind === 'haggis') goods.push(haggis(off(x, 1.06, z)));
    else if (kind === 'scarf') put(x, z, [0.15, 0.08, 0.1], F.scarfModel((['red', 'green', 'blue', 'dress'] as const)[i % 4]), 150, 'Scarf', a * 0.4);
    else if (kind === 'fudge') put(x, z, [0.1, 0.06, 0.1], F.fudgeModel([0xf3d9a4, 0xd9a066, 0x7b4a2a][i % 3]), 400, 'Fudge', a * 0.4);
    else if (kind === 'hat') put(x, z, [0.11, 0.1, 0.11], hatModel(i), 90, 'Woolly Hat', a * 3);
    else if (kind === 'wine') put(x, z, [0.045, 0.052, 0.045], mugModel(i % 3 ? 0xa3161f : 0x1d4a34), 500, 'Glühwein', a * 5, { sound: 'glass' });
    else if (kind === 'churro') put(x, z, [0.05, 0.13, 0.05], churroModel(), 120, 'Churros', a * 3);
    else if (kind === 'bauble') put(x, z, [0.12, 0.06, 0.12], baubleModel(i), 90, 'Baubles', a * 0.4, { sound: 'glass' });
    else put(x, z, [0.062, 0.034, 0.062], pieModel(), 500, 'Scotch Pie', a * 3);
  }
  // somebody to mind it, if there's room behind the counter
  if ((side > 0 ? edgeR(s) : edgeL(s)) - Math.abs(u) > 1.4) G.crowd.tourist(s + (Math.random() - 0.5) * 0.5, u + side * 1.0, 'vendor', 0, 'Stallholder Bowled', 200);
  return { posts, canopy, counter, goods };
}
