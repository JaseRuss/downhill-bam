import * as THREE from 'three';
import { City, F, LF, P2, P3, Pen, RT, Stuff, TP, UN } from '../city/Mesher';
import { cityMaterial } from '../city/Skin';
import { outline } from '../city/Gothic';
import { ring } from '../city/Gatehouse';
import { blob } from '../city/Monuments';
import { mul, P, tint } from '../city/Styles';
import { ball, cyl, lathe, loft, model, Parts, pipe, q } from './Model';
import { color } from './Materials';
import { saltireTex } from './Textures';

/** The Mercat Cross, off the photographs: eight sides, a column on every corner, and a gallery to shout from. */
const WALL: Stuff = { m: 'ashlar', t: tint('ashlar', '#8c7d69') }, CUT: Stuff = { m: 'dressed', t: tint('dressed', '#978771') }, MOSS: Stuff = { m: 'dressed', t: mul(tint('dressed', '#807a65'), 0.95) };
const PI = Math.PI, OCT = PI / 8, C8 = Math.cos(OCT);
const done = (c: City) => {
  const g = new THREE.Group();
  for (const m of c.build(cityMaterial).meshes) { m.matrixAutoUpdate = true; m.userData = {}; g.add(m); }
  return g;
};
const oct = (p: Pen, s: Stuff, prof: readonly P2[], k: readonly number[]) => p.turn(s, 0, 0, prof.map(([a, y]) => [a / C8, y] as P2), 8, k, OCT, PI * 2 + OCT);

/** The drum: `H` tall, standing on y = 0. */
export const DRUM_H = 4.0;
export function mercatDrum() {
  const c = new City(), p = new Pen(c), H = DRUM_H, y1 = 2.3;
  oct(p, CUT, [[2.24, -0.6], [2.24, 0.14], [2.0, 0.16], [2.0, 0.3], [1.72, 0.32], [1.72, 0.48], [1.6, 0.56]], [0.6, 0.95, 1.05, 0.9, 1.05, 0.95, 1.02]);
  for (let i = 0; i < 8; i++) {
    const q = p.turned(0, 0, (i * PI) / 4), z = 1.6, hw = z * Math.tan(OCT);
    // a blind arch in each face, one of them with a door in it
    const a = { x: 0, ys: 1.5, w: 0.86, k: 0.5 }, r = a.w / 2;
    q.front(WALL, -hw, -r, 0.5, a.ys, z, [0.82, 0.82, 0.98, 0.98]);
    q.front(WALL, r, hw, 0.5, a.ys, z, [0.82, 0.82, 0.98, 0.98]);
    const L = outline(a, a.ys, 0, 8);
    for (let j = 0; j < L.length - 1; j++) q.poly(WALL, [[L[j][0], L[j][1], z], [L[j + 1][0], L[j + 1][1], z], [L[j + 1][0], y1, z], [L[j][0], y1, z]], 0.98);
    q.front(WALL, -hw, -r, a.ys, y1, z, 0.98);
    q.front(WALL, r, hw, a.ys, y1, z, 0.98);
    ring(q, CUT, 0, a.ys, r, r + 0.13, 0.5, z + 0.05, 0.2, 1.02, 12);
    q.front(i === 2 ? P('#3a2618') : WALL, -r, r, 0.5, a.ys, z - 0.14, [0.7, 0.7, 0.82, 0.82]);
    if (i === 2) for (let j = 1; j < 6; j++) q.front(P('#1b120b'), -r + j * 0.143, -r + j * 0.143 + 0.012, 0.52, a.ys, z - 0.135);
    q.box(CUT, -r, r, a.ys - 0.02, a.ys + 0.07, z - 0.15, z - 0.02, F | TP | UN, 1);
    q.poly(CUT, outline(a, a.ys, 0, 8).reverse().map(([x, y]) => [x, y, z - 0.14] as P3), 0.86);
    q.turn(CUT, 0, z - 0.14, [[0.001, a.ys + 0.12], [0.11, a.ys + 0.16], [0.13, a.ys + 0.25], [0.001, a.ys + 0.36]], 8, 0.9, 0, PI);
    q.poly(CUT, [[-0.07, a.ys + r - 0.04, z + 0.12], [0.07, a.ys + r - 0.04, z + 0.12], [0.11, a.ys + r + 0.28, z + 0.16], [-0.11, a.ys + r + 0.28, z + 0.16]], 1.05);
    // the corner: a column, its capital, and everything swelling out over it to a round bastion
    const e = p.turned(0, 0, (i * PI) / 4 + OCT), zc = z / C8 + 0.02;
    e.turn(CUT, 0, zc, [[0.2, 0.48], [0.2, 0.62], [0.16, 0.66], [0.17, 0.72], [0.125, 0.78], [0.118, 1.72], [0.15, 1.75], [0.12, 1.8], [0.2, 1.98], [0.2, 2.03]], 12, [0.8, 0.95, 0.85, 1, 0.9, 1, 1.02, 0.8, 0.95, 1.02]);
    for (const o of [-1, 1]) blob(e, CUT, o * 0.13, 1.93, zc + 0.12, 0.06, 0.06, 0.05, 7, 5);
    const zb = 2.0;
    e.turn(CUT, 0, zb - 0.16, [[0.14, 2.03], [0.24, 2.12], [0.26, 2.22], [0.34, 2.3], [0.36, 2.44], [0.44, 2.52], [0.45, 2.64], [0.5, 2.7], [0.5, 2.78], [0.42, 2.82]], 14, [0.6, 0.72, 0.9, 0.75, 0.92, 0.78, 0.95, 0.9, 1.05, 1.02]);
    e.turn(WALL, 0, zb - 0.16, [[0.42, 2.8], [0.42, H - 0.1]], 14, [0.92, 1.02]);
    e.turn(MOSS, 0, zb - 0.16, [[0.42, H - 0.16], [0.49, H - 0.1], [0.49, H - 0.02], [0.4, H + 0.05], [0.001, H + 0.05]], 14, [0.65, 1, 1.05, 1.08, 1]);
    e.box(CUT, -0.045, 0.045, 2.74, 2.84, zb + 0.2, zb + 0.62, F | LF | RT | TP | UN, 0.8);
  }
  // mouldings under the gallery, and its wall
  oct(p, CUT, [[1.6, y1 - 0.02], [1.66, y1 + 0.04], [1.66, y1 + 0.12], [1.74, y1 + 0.2], [1.76, y1 + 0.32], [1.9, y1 + 0.38], [1.92, y1 + 0.48], [1.84, y1 + 0.54]], [0.7, 0.95, 0.9, 0.8, 0.95, 0.75, 1.02, 1]);
  oct(p, WALL, [[1.84, y1 + 0.5], [1.84, H - 0.1]], [0.92, 1]);
  oct(p, MOSS, [[1.84, H - 0.16], [1.92, H - 0.1], [1.92, H - 0.02], [1.8, H + 0.04], [1.62, H + 0.04], [1.6, H - 0.3], [0.001, H - 0.3]], [0.65, 1, 1.05, 1.08, 1.05, 0.6, 0.75]);
  // the block the shaft stands on
  oct(p, CUT, [[0.62, H - 0.3], [0.62, H - 0.12], [0.44, H - 0.02], [0.4, H]], [0.7, 1, 1, 1]);
  const g = done(c);
  const mat = new THREE.MeshStandardMaterial({ map: armsTex(), roughness: 0.5, alphaTest: 0.5 });
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(0.45, 28), mat), a = (i * PI) / 4, uv = m.geometry.attributes.uv as THREE.BufferAttribute, k = i % 4;
    for (let j = 0; j < uv.count; j++) uv.setXY(j, (uv.getX(j) + (k % 2)) / 2, (uv.getY(j) + (k > 1 ? 1 : 0)) / 2);
    // proud of the wall a hair, square on to its face (a pen's faces run clockwise from +z)
    const q = p.turned(0, 0, a);
    m.position.copy(q.world(0, 3.34, 1.862));
    m.lookAt(q.world(0, 3.34, 3));
    m.receiveShadow = true;
    g.add(m);
  }
  return g;
}

/** A length of the shaft, `h` long, centred; eight-sided, stop-chamfered. */
export function mercatShaft(h: number) {
  const c = new City(), p = new Pen(c);
  oct(p, CUT, [[0.001, -h / 2], [0.23, -h / 2], [0.23, h / 2], [0.001, h / 2]], [1, 0.95, 1, 1]);
  return done(c);
}
/** The carved capital, 0.7 tall, centred: a wreath of leaves, a wee battlement, a block. */
export function mercatCapital() {
  const c = new City(), p = new Pen(c);
  oct(p, CUT, [[0.23, -0.35], [0.3, -0.3], [0.3, -0.24], [0.26, -0.2]], [0.8, 1, 1, 0.8]);
  for (let i = 0; i < 16; i++) { const q = p.turned(0, 0, (i * PI) / 8); blob(q, MOSS, 0, -0.12 + (i % 2) * 0.1, 0.3, 0.075, 0.09, 0.07, 7, 5, 0, 0.95); blob(q, CUT, 0.03, 0.02 - (i % 2) * 0.1, 0.32, 0.05, 0.05, 0.05, 6, 4); }
  oct(p, CUT, [[0.28, -0.22], [0.31, -0.05], [0.33, 0.06], [0.42, 0.1], [0.42, 0.2], [0.36, 0.22], [0.36, 0.3], [0.22, 0.31], [0.2, 0.35], [0.001, 0.35]], [0.5, 0.6, 0.6, 0.95, 1.04, 1, 0.95, 1.05, 1, 1]);
  for (let i = 0; i < 8; i++) { const q = p.turned(0, 0, (i * PI) / 4); q.box(CUT, -0.09, 0.09, 0.2, 0.28, 0.34, 0.41, F | LF | RT | TP, 1); }
  return done(c);
}

let arms: THREE.CanvasTexture | undefined;
/** Four painted shields: Canongate, Edinburgh, Leith and Scotland. The mottoes have been let go a bit. */
function armsTex() {
  if (arms) return arms;
  const S = 512, c = document.createElement('canvas');
  c.width = c.height = S * 2;
  const g = c.getContext('2d')!, T = PI * 2;
  const GOLD = '#d6a63a', LIT = '#f6dc8c', DK = '#7c5716';
  /** Fill a shape as if it stood out from the ground: shadow below, light along its top edge. */
  const raised = (path: () => void, fill: string, d = 7, hi = 'rgba(255,255,255,.35)') => {
    g.save();
    g.shadowColor = 'rgba(0,0,0,.65)'; g.shadowBlur = d * 1.4; g.shadowOffsetY = d; g.shadowOffsetX = d * 0.4;
    g.beginPath(); path(); g.fillStyle = fill; g.fill();
    g.restore();
    g.save();
    g.beginPath(); path(); g.clip();
    g.lineWidth = 6; g.strokeStyle = hi; g.translate(2, 4); g.beginPath(); path(); g.stroke();
    g.translate(-4, -8); g.strokeStyle = 'rgba(0,0,0,.3)'; g.beginPath(); path(); g.stroke();
    g.restore();
  };
  const poly = (pts: number[][]) => () => { pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
  const shield = () => { g.moveTo(-112, -118); g.quadraticCurveTo(-60, -104, 0, -122); g.quadraticCurveTo(60, -104, 112, -118); g.bezierCurveTo(128, -60, 104, -20, 112, 30); g.bezierCurveTo(108, 84, 44, 104, 0, 136); g.bezierCurveTo(-44, 104, -108, 84, -112, 30); g.bezierCurveTo(-104, -20, -128, -60, -112, -118); g.closePath(); };
  const words = ['SIC ITUR AD CHIPPY', 'NISI DOMINUS FRUSTRATA', 'PERSEVERE, PAL', 'NAE MESSIN'];
  const grounds = ['#b3201c', '#dcd9cc', '#2d5f98', '#dfae33'];
  for (let i = 0; i < 4; i++) {
    g.save();
    g.translate(S * (i % 2) + S / 2, S * (i > 1 ? 0 : 1) + S / 2);
    g.fillStyle = '#6d6253'; g.beginPath(); g.arc(0, 0, S / 2 - 1, 0, T); g.fill();
    const sh = g.createRadialGradient(0, -30, 120, 0, 0, 250); sh.addColorStop(0, 'rgba(0,0,0,.05)'); sh.addColorStop(1, 'rgba(0,0,0,.45)'); g.fillStyle = sh; g.fill();
    for (const [r, w, col] of [[240, 20, DK], [240, 12, GOLD], [237, 4, LIT]] as const) { g.lineWidth = w; g.strokeStyle = col; g.beginPath(); g.arc(0, 0, r, 0, T); g.stroke(); }
    // laurel up both sides
    for (const s of [-1, 1]) for (let j = 0; j < 9; j++) {
      const a = 0.42 + j * 0.235, x = Math.sin(a) * 186 * s, y = Math.cos(a) * 186 - 8;
      for (const t of [-0.75, 0.75]) { g.save(); g.translate(x, y); g.rotate(-a * s + (s > 0 ? 0 : 0) + t + (s > 0 ? PI / 2 : -PI / 2)); raised(() => g.ellipse(s * 20, 0, 24, 9, 0, 0, T), j % 2 ? '#2f6a4c' : '#3f7c5a', 4); g.restore(); }
      if (j % 3 === 1) raised(() => g.arc(x * 0.93, y * 0.93, 6, 0, T), '#a51d1a', 3);
    }
    raised(shield, grounds[i], 9);
    if (i === 0) {
      // a stag's head, a cross between its antlers
      raised(poly([[-26, 96], [-40, 60], [-18, 20], [-26, -12], [-10, -30], [16, -32], [56, -4], [60, 12], [34, 18], [20, 22], [28, 60], [36, 92], [16, 84], [4, 104], [-8, 86]]), GOLD, 6, LIT);
      for (const s of [-1, 1]) { g.save(); g.lineCap = 'round'; g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 6; g.shadowOffsetY = 4; g.strokeStyle = GOLD; g.lineWidth = 9; g.beginPath(); g.moveTo(2 + s * 8, -30); g.quadraticCurveTo(s * 60, -40, s * 64, -92); g.moveTo(s * 44, -48); g.lineTo(s * 76, -58); g.moveTo(s * 58, -68); g.lineTo(s * 36, -92); g.stroke(); g.restore(); }
      raised(poly([[-5, -46], [-5, -70], [-20, -70], [-20, -80], [-5, -80], [-5, -98], [5, -98], [5, -80], [20, -80], [20, -70], [5, -70], [5, -46]]), LIT, 4);
      g.fillStyle = '#2a1a08'; g.beginPath(); g.arc(18, -10, 4, 0, T); g.fill();
    } else if (i === 1) {
      // the castle on its rock
      raised(poly([[-100, 40], [-60, 24], [-30, 36], [20, 22], [64, 34], [98, 44], [80, 74], [0, 122], [-80, 78]]), '#4c5648', 5);
      for (const [x, w, t] of [[-58, 34, -44], [0, 42, -76], [58, 34, -44]]) {
        raised(poly([[x - w / 2, 36], [x - w / 2, t], [x - w / 2 - 5, t], [x - w / 2 - 5, t - 18], [x - w / 4, t - 18], [x - w / 4, t - 8], [x - 5, t - 8], [x - 5, t - 18], [x + 5, t - 18], [x + 5, t - 8], [x + w / 4, t - 8], [x + w / 4, t - 18], [x + w / 2 + 5, t - 18], [x + w / 2 + 5, t], [x + w / 2, t], [x + w / 2, 36]]), '#23211f', 6, 'rgba(255,255,255,.2)');
        raised(poly([[x - 1, t - 18], [x - 1, t - 44], [x + 22, t - 36], [x + 1, t - 28], [x + 1, t - 18]]), '#b3201c', 3);
      }
      raised(poly([[-60, 36], [-60, 2], [60, 2], [60, 36]]), '#2b2926', 4, 'rgba(255,255,255,.2)');
      g.fillStyle = '#b3201c'; g.beginPath(); g.moveTo(-12, 36); g.lineTo(-12, 12); g.arc(0, 12, 12, PI, 0); g.lineTo(12, 36); g.fill();
    } else if (i === 2) {
      // a ship, going nowhere
      g.save(); g.beginPath(); shield(); g.clip(); g.fillStyle = '#dfe6e2'; for (let j = 0; j < 5; j++) { g.beginPath(); for (let x = -130; x <= 130; x += 6) g.lineTo(x, 66 + j * 16 + Math.sin(x * 0.09 + j) * 5); for (let x = 130; x >= -130; x -= 6) g.lineTo(x, 73 + j * 16 + Math.sin(x * 0.09 + j) * 5); g.fill(); } g.restore();
      raised(poly([[-84, 20], [-62, 26], [60, 26], [92, 8], [74, 58], [40, 72], [-44, 72], [-70, 56]]), '#6d3d1b', 6);
      for (const x of [-34, 26]) { raised(poly([[x - 3, 26], [x - 3, -98], [x + 3, -98], [x + 3, 26]]), GOLD, 3); raised(() => { g.moveTo(x - 34, -78); g.quadraticCurveTo(x, -66, x + 34, -78); g.quadraticCurveTo(x + 46, -30, x + 30, 8); g.quadraticCurveTo(x, 20, x - 30, 8); g.quadraticCurveTo(x - 44, -30, x - 34, -78); g.closePath(); }, '#f2efe4', 6); }
    } else {
      // the lion
      g.save(); g.translate(0, 8); g.scale(0.94, 0.94); g.lineWidth = 7; g.strokeStyle = '#a3201b'; g.beginPath(); shield(); g.save(); g.scale(0.84, 0.84); g.stroke(); g.restore();
      const red = '#ab1d19';
      raised(poly([[-26, 78], [-34, 44], [-14, 20], [-22, -8], [-10, -34], [-20, -52], [-4, -72], [22, -76], [40, -62], [54, -56], [46, -42], [30, -38], [26, -24], [58, -34], [70, -26], [62, -16], [34, -8], [28, 4], [60, 8], [70, 18], [58, 26], [22, 20], [14, 34], [30, 52], [20, 82], [32, 92], [6, 92], [4, 66], [-6, 54], [-14, 80], [-2, 94], [-34, 94]]), red, 6);
      g.lineCap = 'round'; g.lineWidth = 9; g.strokeStyle = red; g.beginPath(); g.moveTo(-30, 46); g.bezierCurveTo(-84, 40, -34, -6, -70, -28); g.stroke(); raised(() => g.ellipse(-70, -36, 11, 16, 0.4, 0, T), red, 3);
      g.fillStyle = '#2b57a5'; for (const [x, y] of [[74, -24], [74, 20], [34, 94], [0, 97]]) { g.beginPath(); g.arc(x, y, 4, 0, T); g.fill(); }
      g.restore();
    }
    // the motto, on a gilt ribbon round the foot
    g.save(); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 8; g.shadowOffsetY = 6; g.lineWidth = 42; g.strokeStyle = GOLD; g.beginPath(); g.arc(0, 0, 188, 0.62, PI - 0.62); g.stroke(); g.restore();
    g.lineWidth = 3; g.strokeStyle = LIT; g.beginPath(); g.arc(0, 0, 168, 0.62, PI - 0.62); g.stroke(); g.strokeStyle = DK; g.beginPath(); g.arc(0, 0, 208, 0.62, PI - 0.62); g.stroke();
    g.fillStyle = '#7a1713'; g.font = '700 27px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const w = words[i], ws = [...w].map((ch) => g.measureText(ch).width + 2), tw = ws.reduce((a, b) => a + b, 0), k = Math.min(1, (1.78 * 188) / tw);
    let a = PI / 2 + (tw * k) / 188 / 2;
    [...w].forEach((ch, j) => { a -= (ws[j] * k) / 188 / 2; g.save(); g.translate(Math.cos(a) * 188, Math.sin(a) * 188); g.rotate(a - PI / 2); g.scale(k, 1); g.fillText(ch, 0, 0); g.restore(); a -= (ws[j] * k) / 188 / 2; });
    g.restore();
  }
  arms = new THREE.CanvasTexture(c);
  arms.colorSpace = THREE.SRGBColorSpace;
  arms.anisotropy = 8;
  return arms;
}

/**
 * The unicorn, sat up like a dog begging with a lance between its hooves, as it does on the real
 * one: white, with gilt on its mane, horn, hooves and collar. 1.2 m, centred, looking along +Z.
 */
export function mercatUnicorn() {
  return model('mercatUnicorn', () => {
    const p = new Parts(), white = color(0xe9e5da, 0.55), gilt = color(0xc8952f, 0.36, 0.75), dark = color(0x1a1712, 0.5), pole = color(0x23262a, 0.5, 0.4), n = q(14, 8);
    // the back, straight up from the haunches to the withers, with a deep chest
    p.add(loft([{ t: 0, w: 0.15, d: [0.15, 0.17], z: -0.2 }, { t: 0.12, w: 0.2, d: [0.18, 0.18], z: -0.19 }, { t: 0.32, w: 0.165, d: [0.17, 0.14], z: -0.13 }, { t: 0.5, w: 0.17, d: [0.17, 0.13], z: -0.05 }, { t: 0.66, w: 0.145, d: [0.14, 0.12], z: 0.015 }, { t: 0.78, w: 0.09, d: [0.1, 0.09], z: 0.03 }], { seg: n, sub: 2, cap: 'round' }), white, [0, 0.03, 0]);
    // neck and head, chin tucked in
    p.add(pipe([[0, 0.7, 0.0], [0, 0.84, 0.0], [0, 0.96, 0.03], [0, 1.03, 0.09]], [0.115, 0.095, 0.078, 0.06], { seg: n, curve: true, steps: 3 }), white);
    p.add(loft([{ t: -0.06, w: 0.05, d: [0.055, 0.065] }, { t: 0.03, w: 0.062, d: [0.058, 0.085] }, { t: 0.13, w: 0.046, d: [0.043, 0.062] }, { t: 0.23, w: 0.034, d: [0.034, 0.042] }, { t: 0.29, w: 0.036, d: [0.034, 0.04] }], { axis: 'x', seg: n, sub: 2, cap: 'round' }), white, [0, 1.03, 0.08], [0, -Math.PI / 2, -0.42]);
    for (const x of [-1, 1]) {
      p.add(loft([{ t: 0, w: 0.022, d: 0.012 }, { t: 0.05, w: 0.02, d: 0.01 }, { t: 0.11, w: 0.002, d: 0.002 }], { seg: 6 }), white, [x * 0.04, 1.07, 0.045], [-0.25, 0, x * -0.3]);
      p.add(ball(0.011, 6), dark, [x * 0.052, 1.035, 0.135]);
      p.add(ball(0.007, 5), dark, [x * 0.022, 0.925, 0.335]);
      // the haunch, folded, and the foot out in front of it
      p.add(ball(0.17, n, 1.0, 0.6, 1.12), white, [x * 0.14, 0.19, -0.14]);
      p.add(pipe([[x * 0.18, 0.2, -0.02], [x * 0.2, 0.17, 0.09], [x * 0.2, 0.07, 0.02], [x * 0.2, 0.045, 0.14], [x * 0.2, 0.05, 0.22]], [0.11, 0.075, 0.046, 0.034, 0.038], { seg: 9, curve: true, steps: 3 }), white);
      p.add(loft([{ t: 0, w: 0.052, d: 0.062 }, { t: 0.06, w: 0.036, d: 0.042 }], { seg: 10, cap: 'flat' }), gilt, [x * 0.2, 0, 0.245]);
      // forelegs: down from the shoulder, bent, hooves clasping the lance
      p.add(pipe([[x * 0.1, 0.6, 0.03], [x * 0.115, 0.5, 0.13], [x * 0.095, 0.4, 0.22], [x * 0.055, 0.47, 0.285], [x * 0.036, 0.55, 0.305]], [0.075, 0.058, 0.04, 0.028, 0.03], { seg: 9, curve: true, steps: 3 }), white);
      p.add(ball(0.036, 8, 1.2, 0.8, 1), gilt, [x * 0.03, 0.58, 0.31]);
    }
    // beard, mane in locks, tail curled round
    p.add(pipe([[0, 0.955, 0.2], [0, 0.9, 0.2], [0, 0.85, 0.225]], [0.022, 0.018, 0.002], { seg: 6, curve: true, steps: 2 }), gilt);
    for (let i = 0; i < 8; i++) {
      const y = 1.08 - i * 0.052, z = 0.03 - 0.05 * Math.sin(i * 0.42) - i * 0.006;
      for (const x of [-1, 1]) p.add(pipe([[x * 0.012, y, z], [x * 0.055, y - 0.02, z - 0.05], [x * 0.075, y - 0.075, z - 0.035], [x * 0.06, y - 0.12, z - 0.06]], [0.024, 0.026, 0.018, 0.002], { seg: 6, curve: true, steps: 3 }), gilt);
    }
    p.add(pipe([[0, 1.08, 0.06], [0, 1.1, 0.12], [0.02, 1.06, 0.18]], [0.022, 0.02, 0.002], { seg: 6, curve: true, steps: 2 }), gilt);
    p.add(pipe([[0, 0.14, -0.36], [0.06, 0.09, -0.46], [0.2, 0.1, -0.42], [0.31, 0.2, -0.28], [0.3, 0.33, -0.2], [0.33, 0.4, -0.27]], [0.03, 0.034, 0.03, 0.03, 0.045, 0.003], { seg: 8, curve: true, steps: 4 }), white);
    p.add(pipe([[0.3, 0.27, -0.22], [0.3, 0.34, -0.2], [0.335, 0.41, -0.275]], [0.046, 0.055, 0.003], { seg: 8, curve: true, steps: 3 }), gilt);
    // the horn, twisted
    p.add(loft(Array.from({ length: 11 }, (_, i) => ({ t: i * 0.036, w: 0.02 * (1 - i / 10.4) + 0.001, d: 0.02 * (1 - i / 10.4) + 0.001 })), { seg: 10, mod: (a, v) => 1 + 0.2 * Math.cos(a * 2 + v * 60) }), gilt, [0, 1.075, 0.12], [0.72, 0, 0]);
    // a coronet round its neck, and the chain
    p.add(lathe([[0.094, 0], [0.103, 0.004], [0.103, 0.034], [0.094, 0.038]], n), gilt, [0, 0.79, 0.0], [0.1, 0, 0]);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; p.add(ball(0.02, 6), gilt, [Math.sin(a) * 0.1, 0.845, Math.cos(a) * 0.1]); }
    p.add(pipe([[0, 0.79, 0.1], [0.09, 0.62, 0.15], [0.17, 0.42, 0.03], [0.24, 0.18, -0.02], [0.14, 0.02, 0.2]], 0.0095, { seg: 5, curve: true, steps: 5 }), gilt);
    // the lance, and a saltire on it
    p.add(cyl(0.013, 0.013, 1.72, 8), pole, [0, 0.86, 0.33]);
    p.add(loft([{ t: 0, w: 0.022, d: 0.008 }, { t: 0.04, w: 0.026, d: 0.01 }, { t: 0.13, w: 0.001, d: 0.001 }], { seg: 6 }), gilt, [0, 1.71, 0.33]);
    p.add(vaneFlag(), new THREE.MeshStandardMaterial({ map: saltireTex(), roughness: 0.75, side: THREE.DoubleSide }), [0, 1.5, 0.33]);
    const g = new THREE.Group(), u = p.build();
    u.position.y = -0.6;
    g.add(u);
    g.userData.tint = 0xe9e5da;
    return g;
  });
}
/** Tin, cut to look as if it's blowing. */
function vaneFlag() {
  const g = new THREE.PlaneGeometry(0.34, 0.23, 8, 1), a = g.getAttribute('position');
  for (let i = 0; i < a.count; i++) { const x = a.getX(i) + 0.17; a.setXYZ(i, Math.sin(x * 14) * 0.018, a.getY(i) + 0.03, -x - 0.01); }
  g.computeVertexNormals();
  return g;
}
