import * as THREE from 'three';
import { M, color } from './Materials';
import { canvas, rng } from './Textures';
import { ball, cyl, extrude, lathe, loft, Parts, pipe, rbox, torus, V3 } from './Model';
import { UNIT } from './Architecture';
import { buildHuman, D as BODY, Outfit } from './Humanoid';
import { apron, phone } from './Accessories';
import { barber, bookshop, boutique, grocer } from './Rooms';
import { ROOM_D, ROOM_H, ROOM_W } from './RoomSize';
import { QUALITY } from '../core/Platform';
import { dry } from '../season/Winter';
import { LIGHT_GLSL, lightUniforms } from './Shade';
import { SKY_GLSL, skyUniforms } from './Sky';
import { XMAS } from '../season/Season';

export { ROOM_W };

/**
 * Fake shop interiors ("interior mapping"). A few little rooms are built and rendered once into
 * cubemaps at start-up; every ground-floor shop window then uses one shader that traces the view ray
 * into an imaginary box room behind the glass and looks the hit point up in a cubemap. Rooms show
 * proper depth and parallax as you drive past, for the cost of one flat quad per window.
 *
 * Room space (metres): x across the window, y up from the floor, z out of the window (the glass
 * is at z = 0, the back wall at z = -ROOM_D). Each window is split into tiles ROOM_W wide.
 */
/** The window's bottom edge sits this far above the room's floor. */
const SILL = 0.5;
export const KINDS = 8;
/** Rooms with words in them, which can't just be turned round for the shop next door. */
const WORDY = [2, 3];
/** Where whoever's serving stands in each kind (metres across from the middle). */
const STAFF = [0.3, 0.12, 0.1, 0.12, -0.55, -0.42, 0.36, 0.3];

let cubes: THREE.Texture[] = [];
let material: THREE.ShaderMaterial | null = null;

const TAU = Math.PI * 2, HALF = Math.PI / 2;
/** Tables, shelves and goods are built with this, a metre to the metre, straight into the room. */
type Room = { g: THREE.Scene; p: Parts };

function box(g: THREE.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.userData.words = !!(mat as THREE.MeshStandardMaterial).emissiveMap;
  m.position.set(x, y, z);
  g.add(m);
  return m;
}

/** A lettered board, lit like the wall it's on. */
function boardTex(lines: string[], bg: string, fg: string) {
  const c = canvas(256, 160);
  const g = c.getContext('2d')!;
  g.fillStyle = bg;
  g.fillRect(0, 0, 256, 160);
  g.strokeStyle = fg;
  g.globalAlpha = 0.5;
  g.lineWidth = 2;
  g.strokeRect(8, 8, 240, 144);
  g.globalAlpha = 1;
  g.fillStyle = fg;
  g.font = 'bold 26px Georgia';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const lh = 132 / lines.length;
  lines.forEach((l, i) => g.fillText(l, 128, 14 + lh * (i + 0.5), 224));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.8, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.25 });
}

type Paper = 'damask' | 'boards' | 'tiles' | 'stripe';
/** What's on the walls, top to bottom: a frieze, the paper, a dado rail, and panelling or tiles below. */
export function wallTex(kind: Paper, paper: string, ink: string, dado: string) {
  const c = canvas(512, 440), g = c.getContext('2d')!, r = rng(paper.length + ink.charCodeAt(2) + ink.charCodeAt(4));
  g.fillStyle = paper;
  g.fillRect(0, 0, 512, 440);
  g.fillStyle = g.strokeStyle = ink;
  if (kind === 'damask') {
    for (let y = 0, j = 0; y < 330; y += 27, j++) for (let x = (j % 2) * 16; x < 512; x += 32) {
      g.beginPath();
      g.ellipse(x + 8, y + 12, 3.2, 9, 0, 0, TAU);
      g.ellipse(x + 8, y + 12, 8, 2.6, 0, 0, TAU);
      g.arc(x + 8, y + 1, 2.4, 0, TAU);
      g.fill();
    }
  } else if (kind === 'stripe') {
    for (let x = 0; x < 512; x += 32) {
      g.fillRect(x, 0, 14, 440);
      g.fillRect(x + 20, 0, 2, 440);
    }
  } else if (kind === 'boards') {
    for (let x = 0; x < 512; x += 24) {
      g.fillStyle = `rgba(0,0,0,${r() * 0.07})`;
      g.fillRect(x, 0, 24, 440);
      g.fillStyle = ink;
      g.fillRect(x, 0, 1.6, 440);
    }
  } else {
    // metro tiles to head height
    for (let y = 150, j = 0; y < 440; y += 14, j++) for (let x = -(j % 2) * 15; x < 512; x += 30) {
      g.fillStyle = `hsl(40, 12%, ${83 + r() * 9}%)`;
      g.fillRect(x + 0.7, y + 0.7, 28.6, 12.6);
    }
    g.fillStyle = dado;
    g.fillRect(0, 143, 512, 8);
  }
  if (kind !== 'tiles') {
    // panelling
    g.fillStyle = dado;
    g.fillRect(0, 296, 512, 144);
    for (let x = 6; x < 512; x += 63.5) {
      g.fillStyle = 'rgba(0,0,0,.35)';
      g.fillRect(x, 314, 52, 96);
      g.fillStyle = 'rgba(255,235,205,.13)';
      g.fillRect(x + 3, 317, 49, 93);
      g.fillStyle = dado;
      g.fillRect(x + 3, 317, 46, 90);
    }
    g.fillStyle = 'rgba(255,235,205,.2)';
    g.fillRect(0, 296, 512, 3);
    g.fillStyle = 'rgba(0,0,0,.4)';
    g.fillRect(0, 303, 512, 3);
  }
  g.fillStyle = 'rgba(0,0,0,.4)';
  g.fillRect(0, 418, 512, 3);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, side: THREE.BackSide });
}

/** An empty room: floor, walls and ceiling, seen from inside, plus lights. */
export function shell(wallM: THREE.Material, floor: THREE.Material, ceil: number, trim: number, light: number, intensity: number): Room {
  const g = new THREE.Scene(), p = new Parts();
  g.background = new THREE.Color(0x111111);
  const W = ROOM_W, H = ROOM_H, D = ROOM_D;
  const room = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), [wallM, wallM, new THREE.MeshStandardMaterial({ color: ceil, roughness: 0.9, side: THREE.BackSide }), floor, wallM, wallM]);
  room.position.set(0, H / 2, -D / 2);
  room.receiveShadow = true;
  g.add(room);
  g.add(new THREE.HemisphereLight(XMAS ? 0xffd9a8 : 0xfff4e0, 0x403020, XMAS ? 0.5 : 0.75));
  if (XMAS) {
    light = 0xffc27a;
    intensity *= 0.8;
  }
  // skirting, and a cornice round the top
  const t = color(trim, 0.6);
  for (const [y, h, d] of [[0.07, 0.14, 0.03], [H - 0.05, 0.1, 0.12], [H - 0.14, 0.08, 0.06]]) {
    p.add(UNIT, t, [0, y, -D + d / 2], null, [W, h, d]);
    for (const x of [-1, 1]) p.add(UNIT, t, [x * (W / 2 - d / 2), y, -D / 2], null, [d, h, D]);
  }
  const glow = M.emissive(light, 2.2);
  for (const x of [-0.9, 0.9]) {
    const l = new THREE.PointLight(light, intensity, 7, 1.6);
    l.position.set(x, H - 0.34, -D / 2);
    if (QUALITY.detail >= 1) {
      l.castShadow = true;
      l.shadow.mapSize.set(512, 512);
      l.shadow.bias = -0.004;
      l.shadow.normalBias = 0.02;
      l.shadow.camera.near = 0.08;
      l.shadow.radius = 3;
      l.shadow.autoUpdate = false;
      l.shadow.needsUpdate = true;
    }
    g.add(l);
    // a flush fitting: a brass ring and an opal glass bowl
    p.add(torus(0.17, 0.018, 20, 6), color(0xb8923a, 0.4, 0.7), [x, H - 0.03, -D / 2], [HALF, 0, 0]);
    p.add(ball(0.16, 14, 0.42), glow, [x, H - 0.03, -D / 2]);
  }
  return { g, p };
}

export function floorMat(hex: number, boards: boolean) {
  const c = canvas(256, 256);
  const g = c.getContext('2d')!, r = rng(hex);
  const base = new THREE.Color(hex), v = new THREE.Color();
  const tone = (k: number) => `#${v.copy(base).multiplyScalar(k).getHexString()}`;
  if (boards) {
    for (let y = 0; y < 256; y += 32) {
      const split = 40 + r() * 170;
      for (const [x0, x1] of [[0, split], [split, 256]]) {
        g.fillStyle = tone(0.78 + r() * 0.45);
        g.fillRect(x0, y, x1 - x0, 32);
        g.fillStyle = 'rgba(0,0,0,.45)';
        g.fillRect(x0, y, 1.5, 32);
        for (let k = 0; k < 5; k++) {
          g.fillStyle = `rgba(0,0,0,${r() * 0.14})`;
          g.fillRect(x0, y + r() * 30, x1 - x0, 1.4);
        }
      }
      g.fillStyle = 'rgba(0,0,0,.5)';
      g.fillRect(0, y, 256, 1.8);
    }
  } else {
    // chequered tiles
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      g.fillStyle = (i + j) % 2 ? tone(0.9 + r() * 0.2) : `hsl(38, 20%, ${74 + r() * 8}%)`;
      g.fillRect(i * 64, j * 64, 64, 64);
      g.strokeStyle = 'rgba(0,0,0,.35)';
      g.strokeRect(i * 64, j * 64, 64, 64);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1.5, 1.5);
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.75, side: THREE.BackSide });
}

let folk = 0, half = 0;
const SHIRTS = [0x7a2f3a, 0x35506a, 0xd8c9a4, 0x4a6a3f, 0x5a4a6a, 0xb9b4aa];
/**
 * Somebody in the shop, the same sort of body as the folk out on the street. `yaw` 0 looks out of the window.
 * Keep them by a wall: the trick that makes the room deep stretches anything standing in the middle of it.
 */
export function person(g: THREE.Object3D, x: number, z: number, yaw: number, shirt: number, o: Partial<Outfit> & { seat?: number; arms?: [number, number, number, number]; nod?: number; apron?: number } = {}) {
  const i = folk++;
  const rig = buildHuman({
    skin: M.skin(i * 2 + 1 + (i > 7 ? 3 : 0)), shirt: color(half && x * x > 0.5 ? SHIRTS[i % 6] : shirt, 0.85), longSleeves: i % 2 === 0, legs: 'trousers', legMat: color([0x2a2c38, 0x3b4a66, 0x4a3a2c][i % 3], 0.85),
    shoes: color(0x1a1614, 0.6), hair: color([0x2a1a10, 0x6b3a1c, 0xb98a44, 0x8a8a8a, 0x141012][(i + (i > 7 ? 2 : 0)) % 5], 0.9), hairStyle: (['short', 'long', 'bun', 'short', 'wild'] as const)[(i + (i > 7 ? 3 : 0)) % 5],
    height: 1.62 + (i % 3) * 0.05, build: 0.94 + (i % 4) * 0.05,
    hat: XMAS && i % 2 === 0 ? 'santa' : null, ...o,
  });
  if (o.apron) apron(rig, o.apron);
  const s = rig.height / 1.75;
  if (o.seat !== undefined) {
    rig.root.position.y = o.seat + 0.1 - BODY.pelvisY * s;
    for (const [hip, knee, k] of [[rig.hipL, rig.kneeL, -0.1], [rig.hipR, rig.kneeR, 0.1]] as const) {
      hip.rotation.set(k, 0, 1.5);
      knee.rotation.set(0, 0, -1.5);
    }
  }
  const [sl, el, sr, er] = o.arms ?? [0.12, 0.3, 0.12, 0.3];
  rig.shoulderL.rotation.set(-0.12, 0, sl);
  rig.elbowL.rotation.z = el;
  rig.shoulderR.rotation.set(0.12, 0, sr);
  rig.elbowR.rotation.z = er;
  rig.head.rotation.z = o.nod ?? 0;
  const at = new THREE.Group();
  at.position.set(x, 0, z);
  at.rotation.y = yaw - HALF;
  at.add(rig.root);
  g.add(at);
  return rig;
}

// ------------------------------------------------------------------ fittings
/** A bottle standing on `at`, `h` tall, with a label. */
export function bottle(p: Parts, at: V3, glass: THREE.Material, h = 0.29) {
  const k = h / 0.29;
  p.add(lathe([[0.034, 0], [0.037, 0.015], [0.037, 0.165], [0.03, 0.19], [0.014, 0.215], [0.013, 0.262], [0.017, 0.265], [0.017, 0.288], [0.0001, 0.29]], 10, { cap: 'none' }), glass, at, null, [1, k, 1]);
  p.add(cyl(0.0385, 0.0385, 0.075, 10, true), color(0xeadfc2, 0.8), [at[0], at[1] + 0.09 * k, at[2]]);
}
/** A chair facing local +Z, its seat at 0.45. */
export function chair(p: Parts, x: number, z: number, yaw: number, wood: THREE.Material) {
  const s = new Parts();
  s.add(rbox(0.38, 0.045, 0.38, 0.015), wood, [0, 0.45, 0]);
  for (const sx of [-1, 1]) {
    s.add(cyl(0.017, 0.013, 0.44, 6), wood, [sx * 0.16, 0.22, 0.16]);
    s.add(pipe([[sx * 0.16, 0, -0.18], [sx * 0.16, 0.45, -0.16], [sx * 0.15, 0.92, -0.23]], 0.017, { curve: true, seg: 6 }), wood);
  }
  for (const y of [0.66, 0.77, 0.88]) s.add(rbox(0.31, 0.055, 0.018, 0.006), wood, [0, y, -0.175 - (y - 0.45) * 0.12]);
  p.sub(s, [x, 0, z], [0, yaw, 0]);
}
/** A framed picture on a wall: a wee view of hills, or a stag if you squint. */
export function picture(p: Parts, at: V3, yaw: number, w: number, h: number, sky: number, hill: number) {
  const s = new Parts(), gilt = color(0xb8923a, 0.4, 0.6);
  s.add(rbox(w + 0.09, h + 0.09, 0.04, 0.015), gilt, [0, 0, 0]);
  s.add(UNIT, color(sky, 0.8), [0, 0, 0.018], null, [w, h, 0.01]);
  s.add(extrude([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, -h * 0.05], [w * 0.22, h * 0.24], [0, -h * 0.04], [-w * 0.24, h * 0.14], [-w / 2, -h * 0.1]], 0.004), color(hill, 0.8), [0, 0, 0.025]);
  s.add(UNIT, color(0x3f5a3a, 0.8), [0, -h * 0.36, 0.028], null, [w, h * 0.28, 0.004]);
  p.sub(s, at, [0, yaw, 0]);
}

const BULBS = [0xff3b30, 0x3ddc5a, 0xffd23f, 0x4a90ff, 0xff6ad5];

/** A room dressed for Christmas: the tree, what's under it, and lights and greenery all round. */
export function festoon(g: THREE.Object3D, treeX: number, treeZ: number) {
  if (!XMAS) return;
  const D = ROOM_D, W = ROOM_W, H = ROOM_H;
  const green = color(0x1d5a30, 0.95), lo = color(0x143f22, 0.95);
  const ball = new THREE.SphereGeometry(0.045, 8, 6);
  const put = (geo: THREE.BufferGeometry, x: number, y: number, z: number, m: THREE.Material) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    g.add(o);
    return o;
  };
  for (let k = 0; k < 5; k++) put(new THREE.ConeGeometry(0.5 - k * 0.085, 0.55, 14), treeX, 0.5 + k * 0.32, treeZ, k % 2 ? green : lo);
  put(new THREE.CylinderGeometry(0.13, 0.1, 0.25, 10), treeX, 0.12, treeZ, color(0xb23a22, 0.8));
  for (let i = 0; i < 46; i++) {
    const t = i / 46, a = i * 2.4, r = (1 - t) * 0.46 + 0.04;
    put(ball, treeX + Math.cos(a) * r, 0.36 + t * 1.62, treeZ + Math.sin(a) * r, i % 3 ? M.emissive(BULBS[i % 5], 1.6) : color(0xd8a93a, 0.3));
  }
  put(new THREE.OctahedronGeometry(0.12), treeX, 2.16, treeZ, M.emissive(0xffe27a, 3));
  // presents
  const wraps = [0xc4161c, 0x1b7a3d, 0x2456c4, 0xd8a93a, 0xf2efe8];
  for (let i = 0; i < 6; i++) {
    const s = 0.18 + (i % 3) * 0.05, x = treeX + Math.cos(i * 1.3 + 0.4) * 0.55, z = treeZ + 0.12 + Math.sin(i * 1.3 + 0.4) * 0.42;
    box(g, s, s * 0.8, s, x, s * 0.4, z, color(wraps[i % 5], 0.5));
    box(g, s * 1.03, s * 0.82, 0.035, x, s * 0.41, z, color(wraps[(i + 3) % 5], 0.4));
    box(g, 0.035, s * 0.82, s * 1.03, x, s * 0.41, z, color(wraps[(i + 3) % 5], 0.4));
  }
  // tinsel swags and lights round the top of the walls
  const swag = (x0: number, z0: number, x1: number, z1: number) => {
    const n = 26;
    for (let i = 0; i <= n; i++) {
      const t = i / n, dip = 0.22 * Math.abs(Math.sin(t * Math.PI * 3));
      const x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
      put(new THREE.IcosahedronGeometry(0.075), x, H - 0.28 - dip, z, green);
      if (i % 2) put(ball, x * 0.98, H - 0.36 - dip, z + 0.05, M.emissive(BULBS[(i >> 1) % 5], 2));
    }
  };
  swag(-W / 2 + 0.06, -D + 0.08, W / 2 - 0.06, -D + 0.08);
  swag(-W / 2 + 0.08, -D + 0.1, -W / 2 + 0.08, -0.1);
  swag(W / 2 - 0.08, -D + 0.1, W / 2 - 0.08, -0.1);
}

function pub() {
  const { g, p } = shell(wallTex('damask', '#1f3d30', '#2b5342', '#3f2413'), floorMat(0x6a4527, true), 0x9c7f58, 0x35200f, 0xffb468, 6.5);
  const wood = color(0x4a2a15, 0.5), dark = color(0x2c190c, 0.6), top = color(0x7a4522, 0.35), brass = color(0xd8a93a, 0.3, 0.8), D = ROOM_D;
  // the gantry: a mirrored back lit from behind the shelves, three deep in malts
  p.add(UNIT, dark, [0, 1.55, -D + 0.05], null, [3.1, 2.4, 0.1]);
  p.add(UNIT, M.emissive(0xffa24a, 0.85), [0, 1.82, -D + 0.105], null, [2.76, 1.3, 0.01]);
  for (const x of [-1.5, -0.5, 0.5, 1.5]) {
    p.add(lathe([[0.075, 0], [0.075, 0.08], [0.05, 0.12], [0.045, 1.42], [0.07, 1.47], [0.075, 1.54]], 12, { cap: 'none' }), wood, [x, 1.03, -D + 0.2]);
  }
  p.add(rbox(3.2, 0.2, 0.42, 0.03), wood, [0, 2.63, -D + 0.2]);
  p.add(rbox(3.26, 0.06, 0.48, 0.02), top, [0, 2.75, -D + 0.22]);
  const cols = [0x2f5d2a, 0x8a4a1a, 0xc98a2a, 0x24406e, 0x6e1a34, 0xd8c890, 0x1d1a18];
  for (let row = 0; row < 3; row++) {
    const y = 1.16 + row * 0.44;
    p.add(UNIT, top, [0, y, -D + 0.2], null, [3.0, 0.03, 0.3]);
    for (let i = 0; i < 21; i++) {
      const x = -1.36 + i * 0.136;
      if (Math.abs(Math.abs(x) - 0.5) < 0.07) continue;
      bottle(p, [x, y + 0.015, -D + 0.22 + (i % 2) * 0.05], color(cols[(i * 3 + row * 2) % 7], 0.22), 0.25 + ((i * 5 + row) % 4) * 0.022);
    }
  }
  // the bar: panelled front, a rounded top, a brass foot rail, beer taps
  p.add(UNIT, wood, [0, 0.52, -2.5], null, [2.9, 1.04, 0.44]);
  p.add(rbox(3.05, 0.07, 0.62, 0.03), top, [0, 1.07, -2.47]);
  for (let i = 0; i < 6; i++) {
    p.add(rbox(0.4, 0.62, 0.03, 0.012), dark, [-1.2 + i * 0.48, 0.58, -2.27]);
    p.add(rbox(0.31, 0.5, 0.03, 0.012), wood, [-1.2 + i * 0.48, 0.58, -2.258]);
  }
  p.add(cyl(0.022, 0.022, 2.9, 8), brass, [0, 0.17, -2.14], [0, 0, HALF]);
  for (let i = 0; i < 5; i++) {
    const x = -0.72 + i * 0.36;
    p.add(lathe([[0.034, 0], [0.034, 0.03], [0.017, 0.05], [0.016, 0.12], [0.026, 0.14], [0.02, 0.2], [0.03, 0.34], [0.018, 0.4], [0.0001, 0.41]], 10, { cap: 'none' }), i % 2 ? brass : color(0x201410, 0.3), [x, 1.1, -2.46]);
    p.add(rbox(0.075, 0.085, 0.02, 0.01), color([0xc4161c, 0x1b4f9c, 0xf2c14e, 0x2e7d32, 0xf2efe8][i], 0.5), [x, 1.36, -2.42]);
  }
  for (const [x, n] of [[1.12, 3], [-1.16, 2]]) for (let i = 0; i < n; i++) {
    p.add(cyl(0.036, 0.029, 0.13, 10), color(0xb06a1a, 0.2), [x + i * 0.1, 1.17, -2.38 - (i % 2) * 0.08]);
    p.add(cyl(0.037, 0.036, 0.02, 10), color(0xf6f0dc, 0.9), [x + i * 0.1, 1.243, -2.38 - (i % 2) * 0.08]);
  }
  person(g, 0.3, -2.86, 0.1, 0x1a1a1c, { longSleeves: true, arms: [0.7, 0.75, 0.55, 0.9] });
  // two at the bar with their backs to you, more or less
  person(g, -1.12, -2.02, Math.PI - 0.5, 0x2e5fa8, { seat: 0.72, arms: [0.8, 0.8, 0.5, 1.3] });
  person(g, 1.14, -2.08, Math.PI + 0.7, 0x2e7d32, { arms: [0.9, 0.7, 0.2, 0.4] });
  for (const x of [-1.12, -0.35, 0.4]) {
    p.add(cyl(0.17, 0.155, 0.07, 14), color(0x7a1f2d, 0.6), [x, 0.74, -2.02]);
    p.add(torus(0.168, 0.012, 16, 5), brass, [x, 0.71, -2.02], [HALF, 0, 0]);
    p.add(cyl(0.022, 0.03, 0.7, 8), dark, [x, 0.35, -2.02]);
    p.add(cyl(0.15, 0.17, 0.03, 14), dark, [x, 0.015, -2.02]);
  }
  // a fire on the right-hand wall, brasses on the mantel, a stag over it
  const X = ROOM_W / 2, stone = color(0x8d8272, 0.9);
  for (const z of [-0.5, -1.5]) p.add(rbox(0.26, 1.06, 0.24, 0.02), stone, [X - 0.13, 0.53, z]);
  p.add(rbox(0.28, 0.24, 1.3, 0.02), stone, [X - 0.14, 1.1, -1.0]);
  p.add(rbox(0.38, 0.06, 1.46, 0.02), top, [X - 0.18, 1.25, -1.0]);
  p.add(UNIT, color(0x0c0a09, 0.95), [X - 0.05, 0.5, -1.0], null, [0.06, 1.0, 0.8]);
  for (const [z, h, c] of [[-0.86, 0.26, 0xff5a10], [-1.0, 0.36, 0xff8a1e], [-1.13, 0.24, 0xff5a10], [-1.02, 0.2, 0xffd060]] as const) p.add(lathe([[0.02, 0], [0.075, h * 0.3], [0.045, h * 0.65], [0.0001, h]], 8, { cap: 'none' }), M.emissive(c, 2.4), [X - 0.17, 0.2, z]);
  for (const [y, z, a] of [[0.13, -0.98, 0.1], [0.15, -1.02, -0.25], [0.21, -1.0, 0.3]]) p.add(cyl(0.045, 0.045, 0.5, 8), color(0x2a1a10, 0.9), [X - 0.17, y, z], [HALF, 0, a]);
  picture(p, [X - 0.03, 1.8, -1.0], -HALF, 0.72, 0.5, 0xc7b48a, 0x6b4f36);
  const fire = new THREE.PointLight(0xff7a28, 1.6, 3, 1.8);
  fire.position.set(X - 0.5, 0.5, -1.0);
  g.add(fire);
  // a buttoned settle down the left
  p.add(rbox(0.46, 0.14, 1.3, 0.05), color(0x7a1f2d, 0.55), [-X + 0.26, 0.42, -1.1]);
  p.add(UNIT, dark, [-X + 0.26, 0.18, -1.1], null, [0.42, 0.36, 1.26]);
  p.add(rbox(0.12, 0.66, 1.3, 0.05), color(0x7a1f2d, 0.55), [-X + 0.08, 0.82, -1.1]);
  for (let i = 0; i < 12; i++) p.add(ball(0.016, 6), brass, [-X + 0.145, 0.7 + (i % 2) * 0.24, -1.64 + Math.floor(i / 2) * 0.216]);
  for (const z of [-0.75, -1.6]) picture(p, [-X + 0.03, 1.75, z], HALF, 0.4, 0.5, 0x9fb4bc, 0x56684c);
  box(g, 0.92, 0.36, 0.04, 0, 2.34 + 0.29, -D + 0.44, boardTex(['REAL ALE · HEAVY £4.50'], '#1c1c1c', '#f2c14e'));
  p.build(g);
  festoon(g, -1.2, -0.62);
  return g;
}

function giftShop() {
  const { g, p } = shell(wallTex('boards', '#e6dcc2', '#c9bd9e', '#8fa7a0'), floorMat(0xa5825a, true), 0xf0e9da, 0xf4eee0, 0xfff0d0, 5.5);
  const shelf = color(0x7a5432, 0.65), D = ROOM_D, X = ROOM_W / 2, r = rng(12);
  const cheery = [0xd7263d, 0x1b4f9c, 0xf2c14e, 0x2e7d32, 0xf4f0e6, 0x8e44ad, 0xe67e22];
  const pick = () => color(cheery[Math.floor(r() * cheery.length)], 0.55);
  /** One of the things tourists buy, standing on `at`. */
  const tat = (at: V3, kind: number, yaw: number) => {
    const s = new Parts();
    if (kind === 0) {
      // a mug
      const c = pick();
      s.add(lathe([[0.04, 0], [0.043, 0.01], [0.043, 0.1], [0.036, 0.1]], 12, { cap: 'none' }), c);
      s.add(cyl(0.0435, 0.0435, 0.03, 12, true), color(0xf4f0e6, 0.6), [0, 0.055, 0]);
      s.add(torus(0.026, 0.007, 10, 5), c, [0.055, 0.052, 0]);
    } else if (kind === 1) {
      // a Highland coo, cuddly
      const c = color(0xb5622a, 0.95), horn = color(0xeadfc2, 0.7);
      s.add(ball(0.075, 12, 0.85, 1, 1.25), c, [0, 0.08, 0]);
      s.add(ball(0.055, 12), c, [0, 0.145, 0.07]);
      s.add(ball(0.03, 8, 0.7), color(0xe2b48c, 0.9), [0, 0.125, 0.115]);
      s.add(pipe([[-0.1, 0.225, 0.06], [-0.075, 0.185, 0.065], [0, 0.175, 0.065], [0.075, 0.185, 0.065], [0.1, 0.225, 0.06]], [0.004, 0.011, 0.012, 0.011, 0.004], { curve: true, seg: 6 }), horn);
      s.add(ball(0.035, 8, 0.6), c, [0, 0.185, 0.09], [0.5, 0, 0]);
      for (const x of [-0.045, 0.045]) for (const z of [-0.05, 0.05]) s.add(cyl(0.02, 0.022, 0.05, 7), c, [x, 0.02, z]);
    } else if (kind === 2) {
      // a snow globe
      s.add(lathe([[0.055, 0], [0.055, 0.02], [0.04, 0.04]], 14, { cap: 'none' }), color(0x3a2212, 0.5));
      s.add(ball(0.052, 14), color(0xbfd8e6, 0.15), [0, 0.08, 0]);
    } else if (kind === 3) {
      // a stack of shortbread tins
      const t = M.tartan((['red', 'green', 'blue'] as const)[Math.floor(r() * 3)]);
      for (let k = 0; k < 3; k++) s.add(rbox(0.17, 0.052, 0.12, 0.01), t, [(k % 2) * 0.008, 0.027 + k * 0.055, 0]);
    } else if (kind === 4) {
      // folded jumpers
      for (let k = 0; k < 4; k++) s.add(rbox(0.19, 0.036, 0.15, 0.016), pick(), [0, 0.02 + k * 0.038, 0]);
    } else {
      // Nessie
      const c = color(0x3f8f5a, 0.8);
      s.add(pipe([[-0.09, 0, 0], [-0.07, 0.045, 0], [-0.045, 0, 0]], 0.02, { curve: true, seg: 7 }), c);
      s.add(pipe([[-0.03, 0, 0], [0.0, 0.06, 0], [0.03, 0, 0]], 0.024, { curve: true, seg: 7 }), c);
      s.add(pipe([[0.05, 0, 0], [0.06, 0.09, 0], [0.075, 0.13, 0], [0.105, 0.125, 0]], [0.024, 0.018, 0.018, 0.012], { curve: true, seg: 7 }), c);
    }
    p.sub(s, at, [0, yaw, 0], 1.15);
  };
  for (const sx of [-1, 1]) {
    p.add(UNIT, color(0x5f7a72, 0.8), [sx * (X - 0.02), 1.25, -1.9], null, [0.03, 2.3, 2.9]);
    for (const z of [-3.32, -2.4, -1.45, -0.5]) p.add(rbox(0.36, 2.36, 0.045, 0.01), shelf, [sx * (X - 0.19), 1.18, z]);
    for (let k = 0; k < 5; k++) {
      const y = 0.32 + k * 0.46;
      p.add(rbox(0.38, 0.035, 2.84, 0.01), shelf, [sx * (X - 0.19), y, -1.91]);
      if (k < 4) for (let i = 0; i < 12; i++) tat([sx * (X - 0.2), y + 0.02, -3.17 + i * 0.232 + Math.floor(i / 4) * 0.02], (k * 2 + Math.floor(i / 4) + (sx > 0 ? 3 : 0)) % 6, -sx * HALF + (r() - 0.5) * 0.5);
    }
  }
  // scarves on a rail along the back, a counter with a till, and somebody who's heard every joke
  p.add(cyl(0.015, 0.015, 2.5, 8), M.steel(), [0, 2.28, -D + 0.2], [0, 0, HALF]);
  const names = ['red', 'green', 'blue', 'dress'] as const;
  for (let i = 0; i < 11; i++) {
    const x = -1.1 + i * 0.22;
    p.add(rbox(0.17, 0.92 + (i % 3) * 0.09, 0.035, 0.015), M.tartan(names[(i * 3) % 4]), [x, 1.8 - (i % 3) * 0.045, -D + 0.2]);
    p.add(torus(0.026, 0.005, 10, 4), M.steel(), [x, 2.28, -D + 0.2], [0, HALF, 0]);
  }
  p.add(UNIT, color(0x4d6b64, 0.65), [0.2, 0.46, -2.35], null, [1.7, 0.92, 0.5]);
  for (let i = 0; i < 4; i++) p.add(rbox(0.35, 0.64, 0.03, 0.012), color(0x5f7a72, 0.65), [-0.4 + i * 0.4, 0.48, -2.09]);
  p.add(rbox(1.82, 0.055, 0.6, 0.02), shelf, [0.2, 0.945, -2.35]);
  p.add(rbox(0.3, 0.13, 0.26, 0.02), color(0x22252b, 0.5), [0.72, 1.04, -2.38]);
  p.add(rbox(0.26, 0.17, 0.03, 0.01), color(0x22252b, 0.4), [0.72, 1.2, -2.42], [-0.3, 0, 0]);
  p.add(UNIT, M.emissive(0x9fd8ff, 0.9), [0.72, 1.205, -2.402], [-0.3, 0, 0], [0.22, 0.13, 0.002]);
  for (let i = 0; i < 4; i++) tat([-0.48 + i * 0.24, 0.975, -2.28], [3, 1, 2, 5][i], 0.2 - i * 0.12);
  person(g, 0.12, -2.86, -0.1, 0xb3182a, { arms: [0.6, 0.9, 0.5, 1.0] });
  p.build(g);
  festoon(g, -0.95, -2.75);
  return g;
}

function cafe() {
  const { g, p } = shell(wallTex('tiles', '#cfe0d6', '#cfe0d6', '#2f5a4a'), floorMat(0x35524a, false), 0xf4efe4, 0xf4efe4, 0xffe8c8, 4.6);
  const D = ROOM_D, X = ROOM_W / 2, wood = color(0x9a6a3a, 0.6), green = color(0x2f5a4a, 0.55), white = color(0xf4f1ea, 0.5), chrome = color(0xc8ced4, 0.25, 0.75), brass = color(0xc79a3c, 0.35, 0.7);
  // the counter: boarded front, a marble top, a glass case full of cakes
  p.add(UNIT, green, [0, 0.45, -2.5], null, [2.9, 0.9, 0.5]);
  for (let i = 0; i < 24; i++) p.add(UNIT, green, [-1.38 + i * 0.12, 0.47, -2.245], null, [0.1, 0.8, 0.02], i % 2 ? 1.12 : 0.92);
  p.add(rbox(3.02, 0.05, 0.62, 0.015), color(0xe8e6e2, 0.25), [0, 0.925, -2.48]);
  const cake = (x: number, y: number, c: number, icing: number, r = 0.13) => {
    p.add(lathe([[0.05, 0], [0.018, 0.02], [0.016, 0.07], [r + 0.03, 0.08], [r + 0.032, 0.09]], 18, { cap: 'none' }), white, [x, y, -2.44]);
    p.add(cyl(r, r, 0.075, 20), color(c, 0.8), [x, y + 0.127, -2.44]);
    p.add(lathe([[r + 0.004, 0], [r + 0.008, 0.03], [r - 0.01, 0.045], [0.0001, 0.05]], 20, { cap: 'none' }), color(icing, 0.55), [x, y + 0.15, -2.44]);
    for (let k = 0; k < 7; k++) p.add(ball(0.013, 6), color(0xc4161c, 0.4), [x + Math.cos((k / 7) * TAU) * r * 0.75, y + 0.203, -2.44 + Math.sin((k / 7) * TAU) * r * 0.75]);
  };
  cake(-1.12, 0.95, 0xe8c98e, 0xf7efe2);
  cake(-0.72, 0.95, 0x5b3420, 0x3a1f12, 0.115);
  cake(-0.34, 0.95, 0xe8c98e, 0xe8a0b4);
  // scones, a pile of them
  for (let i = 0; i < 9; i++) p.add(ball(0.045, 9, 0.7), color(0xd9a45e, 0.9), [-1.0 + (i % 5) * 0.12 + (i > 4 ? 0.06 : 0), i > 4 ? 1.325 : 1.28, -2.44]);
  p.add(rbox(0.72, 0.02, 0.24, 0.008), white, [-0.76, 1.24, -2.44]);
  for (const x of [-1.38, -0.12]) p.add(UNIT, brass, [x, 1.17, -2.22], null, [0.018, 0.46, 0.018]);
  for (const y of [0.955, 1.4]) p.add(UNIT, brass, [-0.75, y, -2.22], null, [1.27, 0.016, 0.016]);
  // the machine, hissing away, with cups on top
  p.add(rbox(0.72, 0.36, 0.4, 0.05), chrome, [0.62, 1.2, -2.5]);
  p.add(rbox(0.66, 0.1, 0.02, 0.01), color(0xb3182a, 0.35), [0.62, 1.31, -2.295]);
  for (const x of [0.44, 0.62, 0.8]) {
    p.add(cyl(0.035, 0.04, 0.06, 10), chrome, [x, 1.15, -2.27]);
    p.add(cyl(0.012, 0.016, 0.13, 6), color(0x201410, 0.5), [x, 1.12, -2.2], [HALF, 0, 0]);
  }
  for (let i = 0; i < 10; i++) p.add(lathe([[0.02, 0], [0.036, 0.02], [0.04, 0.05]], 10, { cap: 'none' }), white, [0.36 + (i % 5) * 0.13, 1.385 + (i > 4 ? 0.045 : 0), -2.44 - (i % 2) * 0.05]);
  // shelves behind, with jars, and the menu
  for (const y of [1.62, 1.98]) {
    p.add(rbox(1.2, 0.035, 0.2, 0.01), wood, [1.0, y, -D + 0.12]);
    for (let i = 0; i < 7; i++) {
      p.add(cyl(0.05, 0.05, 0.13, 12), color([0x5b3420, 0xd9a45e, 0x8a9a4a, 0xc4562a][(i + (y > 1.8 ? 2 : 0)) % 4], 0.3), [0.5 + i * 0.165, y + 0.085, -D + 0.13]);
      p.add(cyl(0.04, 0.05, 0.025, 12), wood, [0.5 + i * 0.165, y + 0.16, -D + 0.13]);
    }
  }
  box(g, 1.7, 0.86, 0.04, -0.65, 2.05, -D + 0.04, boardTex(['FLAT WHITE £3.80', 'TABLET · SCONES', 'SOUP OF THE DAY', '(IT\'S LENTIL)'], '#1d1d1d', '#f4f1ea'));
  p.add(rbox(1.8, 0.05, 0.05, 0.01), wood, [-0.65, 2.5, -D + 0.05]);
  p.add(rbox(1.8, 0.05, 0.05, 0.01), wood, [-0.65, 1.6, -D + 0.05]);
  person(g, 0.1, -2.9, 0.05, 0xcfc4ae, { apron: 0x2f5a4a, arms: [0.7, 0.8, 0.5, 1.1] });
  // a table down each side
  for (const [sx, z] of [[-1, -1.25], [1, -1.35]]) {
    const x = sx * (X - 0.42);
    p.add(lathe([[0.18, 0], [0.18, 0.02], [0.03, 0.05], [0.026, 0.7], [0.12, 0.72]], 14, { cap: 'none' }), color(0x202225, 0.5), [x, 0, z]);
    p.add(cyl(0.33, 0.33, 0.03, 24), color(0xe8e6e2, 0.3), [x, 0.735, z]);
    for (const dz of [-0.55, 0.55]) chair(p, x, z + dz, dz > 0 ? Math.PI : 0, wood);
    p.add(cyl(0.06, 0.05, 0.012, 14), white, [x - sx * 0.1, 0.757, z + 0.12]);
    p.add(lathe([[0.02, 0], [0.036, 0.02], [0.042, 0.055]], 12, { cap: 'none' }), white, [x - sx * 0.1, 0.763, z + 0.12]);
    p.add(cyl(0.038, 0.038, 0.004, 12), color(0x5b3420, 0.4), [x - sx * 0.1, 0.81, z + 0.12]);
    p.add(lathe([[0.02, 0], [0.032, 0.04], [0.016, 0.1], [0.02, 0.11]], 10, { cap: 'none' }), color(0x3a6fa8, 0.3), [x, 0.75, z - 0.02]);
    for (let k = 0; k < 3; k++) p.add(ball(0.022, 7), color([0xf2c14e, 0xe8607a, 0xf4f1ea][k], 0.8), [x + (k - 1) * 0.03, 0.9 + (k % 2) * 0.03, z - 0.02]);
  }
  person(g, -X + 0.42, -1.82, 0.15, 0xd9912a, { seat: 0.47, arms: [0.7, 1.0, 0.6, 1.3], nod: -0.12 });
  person(g, X - 0.42, -1.9, -0.2, 0x3a7fd0, { seat: 0.47, arms: [0.6, 1.2, 0.8, 0.9], nod: -0.15 });
  // enamel pendants over the counter
  for (const x of [-1.0, 0, 1.0]) {
    p.add(cyl(0.006, 0.006, 0.6, 4), color(0x161616, 0.6), [x, 2.7, -2.35]);
    p.add(lathe([[0.16, 0], [0.15, 0.03], [0.06, 0.1], [0.04, 0.17], [0.0001, 0.18]], 18, { cap: 'none' }), green, [x, 2.25, -2.35]);
    p.add(ball(0.055, 10), M.emissive(0xffd9a0, 2.4), [x, 2.25, -2.35]);
  }
  for (const [z, a, b] of [[-0.8, 0xe8d8b8, 0x6a8a7a], [-1.7, 0xc9d8e2, 0x4a6a8a]] as const) for (const sx of [-1, 1]) picture(p, [sx * (X - 0.03), 2.2, z], -sx * HALF, 0.44, 0.34, a, b);
  p.build(g);
  festoon(g, 1.2, -2.98);
  return g;
}

function kiltShop() {
  const { g, p } = shell(wallTex('stripe', '#6a1a24', '#7a2430', '#3a2212'), floorMat(0x6a4c30, true), 0xf2ead8, 0x4a2c16, 0xfff0d8, 6.5);
  const names = ['red', 'green', 'blue', 'dress'] as const, D = ROOM_D, X = ROOM_W / 2, wood = color(0x4a2c16, 0.5), gilt = color(0xb8923a, 0.4, 0.6);
  const pleat = (a: number, v: number) => (Math.abs(a > Math.PI ? a - TAU : a) < 0.8 ? 1 : 1 + 0.05 * Math.sin(a * 22) * (1 - v * 0.6));
  const kilt = (at: V3, t: (typeof names)[number], yaw: number, k = 1) =>
    p.add(loft([{ t: -0.34, w: 0.23, d: 0.16 }, { t: -0.05, w: 0.185, d: 0.12 }, { t: 0.24, w: 0.15, d: 0.09 }], { seg: 44, cap: 'none', uv: [2, 0.7], mod: pleat, crease: 40 }), M.tartan(t), at, [0, yaw, 0], k);
  // kilts on rails down both sides, bolts of cloth on the shelf above
  for (const sx of [-1, 1]) {
    p.add(cyl(0.016, 0.016, 2.7, 8), gilt, [sx * (X - 0.3), 1.62, -1.85], [HALF, 0, 0]);
    for (const z of [-3.1, -1.85, -0.6]) p.add(pipe([[sx * X, 1.74, z], [sx * (X - 0.14), 1.74, z], [sx * (X - 0.3), 1.64, z]], 0.014, { curve: true, seg: 6 }), gilt);
    for (let i = 0; i < 9; i++) {
      const z = -3.05 + i * 0.3;
      kilt([sx * (X - 0.3), 1.24, z], names[(i * 3 + (sx > 0 ? 2 : 0)) % 4], (i % 3 - 1) * 0.12, 0.92);
      p.add(pipe([[sx * (X - 0.3) - 0.14, 1.46, z], [sx * (X - 0.3), 1.56, z], [sx * (X - 0.3) + 0.14, 1.46, z]], 0.007, { seg: 5 }), wood);
    }
    p.add(rbox(0.4, 0.04, 2.9, 0.01), wood, [sx * (X - 0.2), 2.02, -1.85]);
    for (let i = 0; i < 18; i++) p.add(cyl(0.062, 0.062, 0.34, 12), M.tartan(names[(i * 5 + (sx > 0 ? 1 : 0)) % 4]), [sx * (X - 0.2), 2.1 + (i % 2) * 0.1, -3.15 + i * 0.152], [0, 0, HALF]);
  }
  // a tailor's dummy in the full rig: jacket, waistcoat, sporran, hose
  const dummy = (x: number, z: number, t: (typeof names)[number]) => {
    const s = new Parts(), black = color(0x17171c, 0.7), silver = color(0xc8ced4, 0.3, 0.7);
    s.add(loft([{ t: 1.02, w: 0.19, d: 0.12 }, { t: 1.2, w: 0.175, d: 0.115 }, { t: 1.4, w: 0.22, d: 0.13 }, { t: 1.5, w: 0.2, d: 0.1 }, { t: 1.55, w: 0.07, d: 0.06 }], { seg: 24, sub: 2, cap: 'round' }), black);
    s.add(extrude([[-0.06, 1.48], [0.06, 1.48], [0.035, 1.12], [-0.035, 1.12]], 0.02), color(0xf4f1ea, 0.8), [0, 0, 0.125], [-0.03, 0, 0]);
    s.add(extrude([[-0.045, 1.49], [0.045, 1.49], [0.045, 1.45], [0.01, 1.47], [-0.01, 1.47], [-0.045, 1.45]], 0.02), black, [0, 0, 0.14]);
    for (const sx of [-1, 1]) {
      s.add(pipe([[sx * 0.2, 1.46, 0], [sx * 0.27, 1.22, 0], [sx * 0.24, 0.98, 0.06]], [0.055, 0.05, 0.04], { curve: true, seg: 10 }), black);
      for (const y of [1.14, 1.22, 1.3]) s.add(ball(0.011, 6), silver, [sx * 0.07, y, 0.13]);
      s.add(lathe([[0.045, 0.1], [0.055, 0.24], [0.04, 0.42], [0.05, 0.44], [0.05, 0.48]], 12, { cap: 'none' }), color(0xe9e2d0, 0.9), [sx * 0.08, 0, 0]);
      s.add(rbox(0.09, 0.07, 0.24, 0.03), black, [sx * 0.08, 0.08, 0.05]);
    }
    s.add(loft([{ t: 0.5, w: 0.25, d: 0.18 }, { t: 0.8, w: 0.2, d: 0.14 }, { t: 1.06, w: 0.17, d: 0.115 }], { seg: 44, cap: 'none', uv: [2, 0.7], mod: pleat, crease: 40 }), M.tartan(t));
    s.add(rbox(0.13, 0.15, 0.05, 0.03), color(0xf2efe8, 0.95), [0, 0.78, 0.17]);
    s.add(rbox(0.12, 0.035, 0.055, 0.012), silver, [0, 0.86, 0.172]);
    s.add(lathe([[0.04, 1.55], [0.045, 1.6], [0.02, 1.62], [0.035, 1.66], [0.0001, 1.68]], 10, { cap: 'none' }), wood);
    s.add(cyl(0.22, 0.24, 0.05, 20), wood, [0, 0.025, 0]);
    p.sub(s, [x, 0, z], [0, -x * 0.25, 0]);
  };
  dummy(0.62, -3.0, 'red');
  dummy(-0.98, -2.9, 'green');
  // a long glass in a gilt frame, a cutting table, the tailor with a tape round their neck
  const c = canvas(32, 128), q = c.getContext('2d')!, sheen = q.createLinearGradient(0, 0, 32, 128);
  sheen.addColorStop(0, '#dfe8ea');
  sheen.addColorStop(0.45, '#8f9c9e');
  sheen.addColorStop(0.55, '#c4ced0');
  sheen.addColorStop(1, '#5a5550');
  q.fillStyle = sheen;
  q.fillRect(0, 0, 32, 128);
  const mt = new THREE.CanvasTexture(c);
  mt.colorSpace = THREE.SRGBColorSpace;
  p.add(rbox(0.7, 1.9, 0.06, 0.02), gilt, [-0.2, 1.25, -D + 0.05]);
  box(g, 0.58, 1.78, 0.02, -0.2, 1.25, -D + 0.09, new THREE.MeshStandardMaterial({ map: mt, roughness: 0.3 }));
  box(g, 1.15, 0.36, 0.04, 0.95, 2.45, -D + 0.05, boardTex(['KILT HIRE'], '#f2c14e', '#5a1420'));
  person(g, 0.12, -2.95, -0.1, 0xb9c4d2, { arms: [0.4, 1.4, 0.4, 1.4] });
  p.add(rbox(1.0, 0.05, 0.42, 0.012), color(0x7a5432, 0.5), [0.1, 0.84, -2.5]);
  p.add(UNIT, wood, [0.1, 0.42, -2.5], null, [0.92, 0.8, 0.34]);
  for (let i = 0; i < 3; i++) p.add(cyl(0.055, 0.055, 0.44, 12), M.tartan(names[i]), [-0.12 + i * 0.13, 0.92, -2.5], [HALF, 0, 0]);
  p.build(g);
  festoon(g, 1.02, -2.62);
  return g;
}

/** Which room goes behind a shop's window, going by what's over the door. */
export function roomFor(name: string): number {
  const n = name.toUpperCase();
  if (/\b(PUB|BAR|INN|ARMS|WHISKY|DRAM|DROP|BULL|DEN|SHAKESPEARE|OLD CHAIN PIER|HOTEL|CALEDONIAN|PEACOCK|DICKSON'S|ORDERS|JUDGE|REST|TOP DECK|MONKEY|BIDDY.S|STARBANK|CLARET|CLUB|WINE)\b|TODDY|UNICORN/.test(n) && !/FUDGE JUDGE|LUNCH/.test(n)) return 0;
  if (/CAF|BISTRO|HAGGIS|EGG|FRIED|GRILL|GRUB|CHIPPY|CHIPS|KEBAB|FISH BAR|ROAST|TABLET|TOFFEE|SHORTBREAD|SCONE|SARNIE|FLAT WHITE|LUNCH|NOODLE|BAO|PHO |WOK|THAI|PIZZA|SLICE|BURRITO|BURGER|SPOON|ELEVENSES|OYSTER|LOBSTER|DOUGHNUT|ICE CREAM|STOVIES|OINK|ROLLS|KIPPER|COD ALM|HADDOCK|PEAR TREE|TEA/.test(n)) return 2;
  if (/TARTAN|KILT|SPORRAN|CLAN|BRAWS|TWEED|BAGPIPE LOFT|WOOLLEN|PLAID|TAILOR|BREEKS|KNOT SHOP/.test(n)) return 3;
  if (/BOOK|LIBRARY|WRITERS|QUILLS|TOME|CHAPTER|MAPS|STAMPS|VINYL|VIDEO|FILM|GALLERY|SOLICIT|LETTING|BANK|MARGIN|INSURANCE|OFFICE|MUSEUM|CURIOUS|WIZARD|WAND|MAGIC|GHOST|SPOOKY|POSTCARD|TICKETS|GAME|MONEY|CLOCKS|LAND\b|CONDUCTOR|USHER|ANTIQ|FURNITURE|PAWN|MOUSE|CRYPT|HERITAGE|STAIR|SHELF|TOURS/.test(n)) return 4;
  if (/HAIR|FADES|CURL UP|TATTOO|TANNING|GYM|PILATES|NAILS|BONES|GOTH|FRANKENSTEIN|BARBER|CLOSE ENC/.test(n)) return 5;
  if (/OPTICIAN|SPECS|MONOCLE|SHOES|BOOTS|SOCKS|CLOTHES|CLOSET|CASHMERE|GOWNS|PRIMARNI|JENN|VINTAGE|CHARITY|HAT\b|BOATER|UMBRELLA|PHONE|QUILT|RUG|CARPET|LAUNDER|DEPARTMENT|ST JAMES|OMNI|THREADS|BOBS|GROOMS|YARN|OUTLET|FASHION|SECONDS/.test(n)) return 6;
  if (/CORNER|NEWSAGENT|CHANDLER|FISH|CREEL|NETS|LOAF|BAKER|BISCUIT|BUTTER|CHEESE|DELI|ORGANIC|SKLEP|FLOWER|HARDWARE|ROPES|SAILOR|LIFEBOAT|BUOYS|ELECTRIC|JUNK|REPAIR|KEYS|LOCKS|VAPE|BOOKIES|BIKE|M\.O\.T|TOLL|JUNCTION|DOCK|SHORE|IMPORTED|LOCAL|GREGGS|MARKET|FARRIER|LIVERY|FUDGE|TAT\b/.test(n)) return 7;
  return 1;
}

/** Build the rooms and render them into cubemaps (once; they survive restarts). */
export function initInteriors(renderer: THREE.WebGLRenderer) {
  if (cubes.length) return;
  if (!passengers) seatPassengers(renderer);
  const builders = [pub, giftShop, cafe, kiltShop, bookshop, barber, boutique, grocer], sharp = QUALITY.detail >= 1;
  // each shop has two halves, the second the other way round, so that windows side by side don't show
  // the same thing twice. The shader turns most of them; the ones with words in are built again
  const jobs: [number, () => THREE.Scene][] = [...builders.map((b): [number, () => THREE.Scene] => [0, b]), ...WORDY.map((k): [number, () => THREE.Scene] => [1, builders[k]])];
  for (const [turned, build] of jobs) {
    half = turned;
    const scene = dry(build);
    if (half) {
      const other = new THREE.Group();
      for (const o of [...scene.children]) {
        if (o.userData.words) o.position.x *= -1;
        else other.add(o);
      }
      other.scale.x = -1;
      scene.add(other);
    }
    scene.traverse((o: any) => {
      if (o.material) [o.material].flat().forEach((m: THREE.Material) => (m.userData.win ??= 'dry'));
      if (o.isMesh && o.material.length === undefined) o.castShadow = o.receiveShadow = !o.material.emissive || o.material.emissive.getHex() === 0;
    });
    const rt = new THREE.WebGLCubeRenderTarget(sharp ? 384 : 200, sharp ? { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type } : { type: THREE.HalfFloatType });
    const cam = new THREE.CubeCamera(0.05, 20, rt);
    cam.position.set(0, ROOM_H / 2, -ROOM_D / 2);
    scene.add(cam);
    const shadows = renderer.shadowMap.enabled;
    renderer.shadowMap.enabled = sharp; // once, here, so it costs nothing later
    cam.update(renderer, scene);
    renderer.shadowMap.enabled = shadows;
    cubes.push(rt.texture);
    scene.traverse((o: any) => {
      o.geometry?.dispose();
      o.shadow?.dispose();
    });
  }
}

/**
 * Folk sitting on a bus, for painting behind its windows: eight of them, side on (facing right), from
 * the front and from behind, one row each. A cell is SEAT_W across and a metre high, from 0.1 above the seat.
 */
export const SEAT_W = 1.1, SEATS = 8;
export let passengers: HTMLCanvasElement | null = null;
function seatPassengers(renderer: THREE.WebGLRenderer) {
  const px = QUALITY.detail >= 1 ? 200 : 110, w = Math.round(SEAT_W * SEATS * px), keep = folk, at = half;
  const rt = new THREE.WebGLRenderTarget(w, px, { samples: 4 }), buf = new Uint8Array(w * px * 4), out = document.createElement('canvas');
  const clear = new THREE.Color(), alpha = renderer.getClearAlpha();
  renderer.getClearColor(clear);
  renderer.setClearColor(0x000000, 0);
  out.width = w;
  out.height = px * 3;
  const g = out.getContext('2d')!, cam = new THREE.OrthographicCamera(-(SEAT_W * SEATS) / 2, (SEAT_W * SEATS) / 2, 1.1, 0.1, 0.1, 10);
  cam.position.z = 5;
  const coats = [0x3b4a6a, 0x7a2f2a, 0xc9a13a, 0x2f4d3c, 0x8a8478, 0x55306a, 0x23252c, 0x2f6f8a];
  half = 0;
  [Math.PI / 2, 0, Math.PI].forEach((yaw, row) => {
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xfff4e0, 0x8a6a50, 2.2));
    const top = new THREE.DirectionalLight(0xfff0d8, 1.6);
    top.position.set(0.6, 2, 1.6);
    scene.add(top);
    folk = 3;
    for (let i = 0; i < SEATS; i++) {
      const scrolling = i % 3 === 0;
      const rig = dry(() => person(scene, (i - (SEATS - 1) / 2) * SEAT_W - (row ? 0 : 0.06), 0, yaw + ((i % 4) - 1.5) * 0.12, coats[i], { seat: 0, legs: 'trousers', top: i % 2 ? 'jacket' : 'coat', longSleeves: true, arms: scrolling ? [0.35, 0.75, 0.62, 1.5] : [0.45, 0.8, 0.4, 0.9], nod: scrolling ? -0.42 : i === 5 ? -0.25 : -0.03 }));
      if (scrolling) phone(rig, false, true);
    }
    scene.traverse((o: any) => { if (o.material) [o.material].flat().forEach((m: THREE.Material) => (m.userData.win ??= 'dry')); });
    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.render(scene, cam);
    renderer.readRenderTargetPixels(rt, 0, 0, w, px, buf);
    const im = g.createImageData(w, px);
    for (let y = 0; y < px; y++) for (let x = 0; x < w; x++) {
      const s = ((px - 1 - y) * w + x) * 4, d = (y * w + x) * 4, a = buf[s + 3] / 255;
      if (a) for (let c = 0; c < 3; c++) im.data[d + c] = 255 * Math.pow(Math.min(1, buf[s + c] / 255 / a), 1 / 2.2);
      im.data[d + 3] = buf[s + 3];
    }
    g.putImageData(im, 0, row * px);
    scene.traverse((o: any) => o.geometry?.dispose());
  });
  renderer.setRenderTarget(null);
  renderer.setClearColor(clear, alpha);
  rt.dispose();
  folk = keep;
  half = at;
  passengers = out;
}

/** Every room there's a picture of: one of each kind, then the wordy ones turned round. */
const ROOMS = Array.from({ length: KINDS + WORDY.length }, (_, i) => i);

const vert = /* glsl */ `
  varying vec3 vWorld;
  varying vec3 vN;
  varying vec2 vUv;
  #include <fog_pars_vertex>
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    vN = normalize(mat3(modelMatrix) * normal);
    vUv = uv;
    vec4 mvPosition = viewMatrix * w;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const frag = /* glsl */ `
${ROOMS.map((_, i) => `uniform samplerCube uRoom${i};`).join('\n  ')}
  varying vec3 vWorld;
  varying vec3 vN;
  varying vec2 vUv;
  #include <fog_pars_fragment>
  ${LIGHT_GLSL}
  ${SKY_GLSL}
  void main() {
    const float W = ${ROOM_W.toFixed(2)}, H = ${ROOM_H.toFixed(2)}, D = ${ROOM_D.toFixed(2)};
    vec3 N = normalize(vN);
    vec3 T = normalize(cross(vec3(0.0, 1.0, 0.0), N));
    vec3 V = normalize(vWorld - cameraPosition);
    // view ray in room space (z < 0 heads into the room)
    vec3 d = vec3(dot(V, T), V.y, dot(V, N));
    float tile = floor(vUv.x / W);
    vec3 p = vec3(vUv.x - tile * W - W * 0.5, vUv.y + ${SILL.toFixed(2)}, 0.0);
    vec3 inv = 1.0 / d;
    float tx = ((d.x > 0.0 ? W * 0.5 : -W * 0.5) - p.x) * inv.x;
    float ty = ((d.y > 0.0 ? H : 0.0) - p.y) * inv.y;
    float tz = (-D - p.z) * inv.z;
    float t = min(min(tx, ty), tz);
    vec3 hit = p + d * t;
    vec3 dir = vec3(hit.x, hit.y - H * 0.5, hit.z + D * 0.5);
    // which room it is comes in with the UVs
    float kind = floor(vUv.x / (W * 8.0) + 0.001);
    bool turned = mod(tile, 2.0) > 0.5;
    if (turned && !(kind > ${WORDY[0]}.0 - 0.5 && kind < ${WORDY[1]}.0 + 0.5)) dir.x = -dir.x;
    // one of whoever's serving is enough for a shop: in its other rooms they're out of sight, behind
    // more of what's on the wall either side of them
    if (dir.z < -0.1 && mod(tile, 8.0) > 4.5) {
      vec2 w = dir.xy * (D * 0.5 / -dir.z);
      float sx = 1.52 * (${STAFF.slice(0, -1).map((x, i) => `kind < ${i}.5 ? ${x.toFixed(2)} : `).join('')}${STAFF[STAFF.length - 1].toFixed(2)});
      if (turned && kind > ${WORDY[0]}.0 - 0.5 && kind < ${WORDY[1]}.0 + 0.5) sx = -sx;
      float off = w.x - sx;
      if (abs(off) < 0.52 && w.y < 0.72) dir = vec3(sx + (off < 0.0 ? -1.04 : 1.04) - off, w.y, -D * 0.5);
    }
    vec3 c;
${ROOMS.map((_, i) => `    ${i ? 'else ' : ''}if (${i < KINDS ? `abs(kind - ${i}.0) < 0.5${WORDY.includes(i) ? ' && !turned' : ''}` : `abs(kind - ${WORDY[i - KINDS]}.0) < 0.5`}) c = textureCube(uRoom${i}, dir).rgb;`).join('\n')}
    // what the glass mirrors: the sky over the roofs opposite, or the front of them
    vec3 R = reflect(V, N);
    // old plate glass ripples a little
    vec2 wob = textureLod(uNoise, vec2(vWorld.x + vWorld.z, vWorld.y) * 0.09, 5.0).gb - 0.5;
    R = normalize(R + T * wob.x * 0.09 + vec3(0.0, wob.y * 0.07, 0.0));
    vec4 sl = streetLight(vWorld, normalize(vec3(R.x, 0.0, R.z) + 1e-4));
    float roofs = 1.0 - sl.x, seenSky = smoothstep(roofs - 0.05, roofs + 0.05, R.y);
    float bay = texture2D(uNoise, vec2((R.x / max(0.2, abs(dot(R, N))) + vWorld.x + vWorld.z) * 0.05, R.y * 0.8)).r;
    vec3 mirror = mix(sl.yzw * (0.7 + 0.9 * bay) * (R.y < 0.0 ? 0.8 : 1.0), skyRaw(R), seenSky);
    float fr = 0.085 + 0.915 * pow(1.0 - abs(dot(V, N)), 5.0);
    c = mix(c * ${XMAS ? '1.7' : '0.4'}, mirror, fr);
    // glazing bars between the rooms and a transom across the top
    float lx = abs(vUv.x - tile * W - W * 0.5);
    if (mod(tile, 8.0) < 3.5 && (lx > W * 0.5 - 0.045 || abs(vUv.y - 1.45) < 0.03)) c = vec3(0.02) + sl.yzw * 0.04;
    ${XMAS ? `// frost creeping in from the corners of each pane, and the snow it stands on
    vec2 q = vec2(W * 0.5 - lx, min(vUv.y, vUv.y > 1.45 ? 9.0 : 1.45 - vUv.y + 0.25));
    float fern = 0.5 + 0.5 * sin(vUv.x * 31.0 + sin(vUv.y * 23.0) * 2.0) * sin(vUv.y * 37.0 + sin(vUv.x * 19.0) * 2.5);
    float fr2 = smoothstep(0.62, 0.0, q.x * 0.9 + q.y * 1.5 + fern * 0.22);
    c = mix(c, vec3(0.62, 0.74, 0.95) * (0.5 + 0.35 * fern), fr2 * 0.8);
    if (vUv.y < 0.05 + 0.02 * sin(vUv.x * 5.0)) c = vec3(0.55, 0.60, 0.72);` : ''}
    gl_FragColor = vec4(throughAir(c), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** The one shared window material (so all shop windows batch together). */
export function windowMaterial() {
  if (material) return material;
  const fallback = cubes[0] ?? null;
  material = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      Object.fromEntries(ROOMS.map((i) => [`uRoom${i}`, { value: null }])),
    ]),
    vertexShader: vert,
    fragmentShader: frag,
    fog: true,
  });
  for (const i of ROOMS) material.uniforms[`uRoom${i}`].value = cubes[i] ?? fallback;
  Object.assign(material.uniforms, lightUniforms, { uSky: skyUniforms.uSky });
  return material;
}

export function interiorsReady() {
  return cubes.length > 0;
}
