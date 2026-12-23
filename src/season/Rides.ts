import * as THREE from 'three';
import { G } from '../ctx';
import { color, M } from '../art/Materials';
import { ball, cyl, lathe, loft, Parts, pipe, q, rbox, V3 } from '../art/Model';
import { canvas, rng } from '../art/Textures';
import { SEA_Y, theta, toWorld } from '../world/Road';
import { addStatic } from '../world/Batcher';
import { QUALITY } from '../core/Platform';
import { addLamp } from './Lamps';
import { Bulb, bulb, bulbPoints, FESTIVE, ICE, string, WARM } from './Bulbs';
import { bow, garland } from './Decor';
import { dry } from './Winter';

/** The moving parts of an Edinburgh Christmas: the market, the wheel, the Star Flyer, the tram. */
const TAU = Math.PI * 2;
const GAP = QUALITY.detail >= 1 ? 1 : 1.8;
const B = (x: number, y: number, z: number, hex: number, size: number, speed = 0, phase = 0): Bulb => ({ p: new THREE.Vector3(x, y, z), hex, size, speed, phase });

// ------------------------------------------------------------------ the big wheel
/** Lights for the wheel (axis along Y): chasing round the rims, running out along the spokes. */
export function wheelLights(R: number) {
  const out: Bulb[] = [];
  const n = Math.round(96 / GAP);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, c = Math.cos(a), s = Math.sin(a);
    for (const y of [-0.58, 0.58]) {
      out.push(B(c * (R + 0.16), y, s * (R + 0.16), FESTIVE[Math.floor((i / n) * 20) % 5], 0.42, 0.5, (i / n) * 6));
      if (i % 2 === 0) out.push(B(c * R * 0.9, y, s * R * 0.9, 0xffffff, 0.26, 0.5, 1 - (i / n) * 6));
    }
  }
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * TAU, m = Math.round(11 / GAP);
    for (let i = 1; i < m; i++) {
      const r = (i / m) * R * 0.88 + 0.5;
      for (const y of [-0.6, 0.6]) out.push(B(Math.cos(a) * r, y, Math.sin(a) * r, k % 2 ? 0xff3b5c : 0xffc46a, 0.28, 0.6, 1 - i / m));
    }
  }
  // a star at the hub
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * TAU, r = 0.6 + 0.75 * Math.abs(((i / 30) * 5) % 1 - 0.5) * 2;
    for (const y of [-1.05, 1.05]) out.push(B(Math.cos(a) * r, y, Math.sin(a) * r, 0xffe08a, 0.3));
  }
  return bulbPoints(out);
}

// ------------------------------------------------------------------ market stalls
/** Greenery, lights and a lantern for a stall's canopy, in the canopy's own space. */
export function stallLights(canopy: THREE.Object3D, seed: number) {
  const p = new Parts(), list: Bulb[] = [];
  const cols = seed % 3 === 0 ? WARM : FESTIVE;
  const edge: V3[] = [];
  for (const [a, b] of [[[-0.93, -1.12], [0.93, -1.12]], [[0.93, -1.12], [0.93, 1.12]], [[0.93, 1.12], [-0.93, 1.12]], [[-0.93, 1.12], [-0.93, -1.12]]]) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(len / (0.13 * GAP));
    for (let i = 0; i < n; i++) {
      const t = i / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, y = -0.13 - 0.12 * Math.abs(Math.sin(t * Math.PI * 3));
      list.push(B(x * 1.02, y - 0.03, z * 1.02, cols[list.length % cols.length], 0.17, list.length % 3 ? 0 : 0.4, (list.length * 0.618) % 1));
      if (i % 2 === 0) edge.push([x, y, z]);
    }
  }
  edge.push(edge[0]);
  garland(p, edge, 0.055, seed);
  bow(p, [0.96, -0.1, 0], 1, [0, Math.PI / 2, 0]);
  bow(p, [-0.96, -0.1, 0], 1, [0, -Math.PI / 2, 0]);
  // a star over the roof
  p.add(cyl(0.012, 0.012, 0.4, 5), color(0x222222, 0.6), [0, 0.5, 0]);
  list.push(B(0, 0.72, 0, 0xffd77a, 0.75));
  canopy.add(p.build(), bulbPoints(list));
}
/** The warm light under a stall's canopy. */
export const stallLamp = (s: number, u: number) => addLamp(toWorld(s, u, 1.95), 0xffb766, 1.7, 7.5);

// ------------------------------------------------------------------ the tram
/** Lit windows with the last shoppers home in them, and lights along its roof. */
export function dressTram(vis: THREE.Object3D, n: number, len: number, gap: number) {
  const c = canvas(512, 64), x = c.getContext('2d')!, r = rng(77);
  const g = x.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, '#fff0cf');
  g.addColorStop(0.35, '#ffd592');
  g.addColorStop(1, '#8a5a2c');
  x.fillStyle = g;
  x.fillRect(0, 0, 512, 64);
  for (let i = 0; i < 17; i++) {
    const X = 12 + i * 30 + r() * 12, h = 20 + r() * 12, sit = r() < 0.6 ? 14 : 0;
    x.fillStyle = `rgba(${20 + r() * 30},${16 + r() * 18},${22 + r() * 24},.86)`;
    x.beginPath();
    x.arc(X, 64 - h - 6 + sit * 0.4, 5.4, 0, 7);
    x.ellipse(X, 66, 10, h, 0, 0, 7);
    x.fill();
    if (r() < 0.4) {
      const y = 64 - h - 9 + sit * 0.4;
      x.fillStyle = '#c4121a';
      x.beginPath();
      x.moveTo(X - 6, y);
      x.quadraticCurveTo(X, y - 13, X + 9, y - 1);
      x.lineTo(X + 6, y);
      x.fill();
      x.fillStyle = '#fff';
      x.fillRect(X - 6.5, y - 1, 13, 3);
      x.beginPath();
      x.arc(X + 9, y, 2.2, 0, 7);
      x.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  const glow = new THREE.MeshBasicMaterial({ map: t });
  glow.color.setScalar(1.15);
  const list: Bulb[] = [], p = new Parts();
  for (let i = 0; i < n; i++) {
    const z = (i - (n - 1) / 2) * (len + gap);
    for (const side of [1, -1]) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(len - 0.9, 1.16), glow);
      w.position.set(side * 1.3425, 2.02, z);
      w.rotation.y = (side * Math.PI) / 2;
      vis.add(w);
      const m = Math.round(len / (0.2 * GAP));
      for (let k = 0; k <= m; k++) {
        const kz = z - len / 2 + (len * k) / m;
        list.push(B(side * 1.36, 2.98 - 0.1 * Math.abs(Math.sin((k / m) * Math.PI * 5)), kz, FESTIVE[k % 5], 0.26, k % 2 ? 0.7 : 0, (k * 0.618) % 1));
      }
      garland(p, Array.from({ length: 21 }, (_, k): V3 => [side * 1.35, 3.02 - 0.1 * Math.abs(Math.sin((k / 20) * Math.PI * 5)), z - len / 2 + (len * k) / 20]), 0.09, i + 3);
    }
  }
  const nose = (n * (len + gap)) / 2 + 0.85;
  for (const s of [1, -1]) bow(p, [0, 1.25, s * (nose + 0.16)], 3, [0, s > 0 ? 0 : Math.PI, 0]);
  vis.add(p.build(), bulbPoints(list));
}

// ------------------------------------------------------------------ the Star Flyer
/** The swing ride by the Scott Monument: a lit mast, and chairs whirling round it, up and down. */
export function starFlyer(s: number, u: number, base: number) {
  const at = toWorld(s, u, base), H = 40, w = 0.8;
  const mast = new Parts(), steel = color(0xe9ecf2, 0.4, 0.4), red = color(0xc4161c, 0.5);
  for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) mast.add(cyl(0.08, 0.1, H, q(6, 4)), steel, [x * w, H / 2, z * w]);
  for (let y = 0, i = 0; y < H - 1; y += 1.6, i++) {
    for (const k of [0, 1, 2, 3]) {
      const a = (k * Math.PI) / 2, m = i % 2 ? 1 : -1;
      const c = Math.cos(a), n = Math.sin(a);
      const P = (v: number, yy: number): V3 => [c * w - n * v * w, yy, n * w + c * v * w];
      mast.add(pipe([P(-m, y), P(m, y + 1.6)], 0.04, { seg: 3 }), i % 4 < 2 ? red : steel);
    }
  }
  mast.add(cyl(3.1, 3.4, 0.6, q(24, 12)), red, [0, 0.3, 0]);
  const g = new THREE.Group();
  g.position.copy(at);
  g.rotation.y = theta(s);
  mast.build(g);
  addStatic(g);
  const post = (y: number, k: number, hex: number, sp: number, ph: number) => {
    const a = (k * Math.PI) / 2 + Math.PI / 4;
    bulb(g.localToWorld(new THREE.Vector3(Math.cos(a) * w * 1.5, y, Math.sin(a) * w * 1.5)), hex, 0.5, sp, ph);
  };
  g.updateMatrixWorld(true);
  const n = Math.round(56 / GAP);
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) post((i / n) * H, k, FESTIVE[(Math.floor((i / n) * 14) + k) % 5], 0.55, 1 - ((i / n) * 5) % 1);
  bulb(g.localToWorld(new THREE.Vector3(0, H + 1.4, 0)), 0xffe08a, 5);
  addLamp(at.clone().setY(at.y + 5), 0xff9ac0, 3, 24);

  // the carousel: a crown of arms, chains, chairs with folk in them
  const spin = new THREE.Group(), p = new Parts(), list: Bulb[] = [];
  const chain = color(0x8a9099, 0.4, 0.7), N = 14;
  dry(() => {
    p.add(lathe([[1.3, 0], [3.4, 0.15], [3.5, 0.6], [2.2, 1.3], [1.3, 1.9]], q(28, 12), { cap: 'none' }), red);
    p.add(lathe([[3.42, 0.1], [3.62, 0.3], [3.42, 0.52]], q(28, 12), { cap: 'none' }), color(0xf2c14e, 0.35, 0.5));
    const r = rng(9), hats = [0xc4121a, 0x1d6b3a, 0x24459c, 0xf2efe8], coats = [0x7a2430, 0x2f4a36, 0x1f3a5a, 0xc9a24a, 0x8e44ad];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU, c = Math.cos(a), sn = Math.sin(a);
      const out = (rr: number, y: number, o = 0): V3 => [c * rr - sn * o, y, sn * rr + c * o];
      p.add(pipe([out(3.3, 0.35), out(4.3, 0.2)], 0.05, { seg: 4 }), steel);
      // flung out at the angle a proper speed gives you
      const L = 4.6, lean = 0.92, seat = [4.3 + Math.sin(lean) * L, 0.2 - Math.cos(lean) * L];
      for (const o of [-0.22, 0.22]) p.add(pipe([out(4.3, 0.2, o), out(seat[0], seat[1] + 0.5, o)], 0.014, { seg: 3 }), chain);
      const m = new Parts();
      m.add(rbox(0.42, 0.06, 0.5, 0.02, 1), color(0xf2c14e, 0.5));
      m.add(rbox(0.06, 0.5, 0.5, 0.02, 1), color(0xf2c14e, 0.5), [-0.2, 0.25, 0]);
      const coat = color(coats[Math.floor(r() * 5)], 0.85), hat = color(hats[i % 4], 0.9);
      m.add(loft([{ t: 0.02, w: 0.16, d: 0.12 }, { t: 0.32, w: 0.19, d: 0.13 }, { t: 0.5, w: 0.12, d: 0.1 }], { seg: 7, cap: 'round' }), coat);
      m.add(ball(0.12, 7), color(0xf1c7a5, 0.7), [0.02, 0.66, 0]);
      m.add(lathe([[0.125, 0.68], [0.13, 0.74], [0.08, 0.86], [0.0001, 0.92]], 7, { cap: 'none' }), hat);
      for (const z of [0.09, -0.09]) m.add(pipe([[0, 0.05, z], [0.34, 0.06, z], [0.44, -0.3, z]], 0.06, { seg: 5 }), color(0x22283a, 0.9));
      p.sub(m, out(seat[0], seat[1]), [0, -a - Math.PI / 2, 0.0]);
      for (let k = 0; k < 4 / GAP; k++) {
        const t = k / 4;
        list.push(B(...out(4.3 + (seat[0] - 4.3) * t, 0.2 + (seat[1] + 0.4) * t, 0), ICE[k % 2], 0.24, 0.8, t));
      }
      list.push(B(...out(4.35, 0.12), FESTIVE[i % 5], 0.6));
    }
  });
  const m = Math.round(48 / GAP);
  for (let i = 0; i < m; i++) list.push(B(Math.cos((i / m) * TAU) * 3.66, 0.3, Math.sin((i / m) * TAU) * 3.66, i % 2 ? 0xffc46a : 0xff3b5c, 0.42, 1, (i / m) * 8));
  p.build(spin);
  spin.add(bulbPoints(list));
  spin.position.copy(at);
  spin.traverse((o: any) => o.isMesh && (o.castShadow = false));
  G.scene.add(spin);
  let t = 0;
  G.updaters.push((dt) => {
    t += dt;
    // up slowly, a good long look at the castle, down slowly
    const k = 0.5 - 0.5 * Math.cos(t * 0.16);
    spin.position.y = at.y + 13 + 22 * k;
    spin.rotation.y = t * 1.05;
  });
}

// ------------------------------------------------------------------ the harbour
/** A fishing boat dressed overall for Christmas, riding at her mooring in the Forth. */
export function litBoat(s: number, u: number, yaw: number, seed = 1) {
  const g = new THREE.Group(), p = new Parts(), list: Bulb[] = [];
  const hull = color([0x1b4f9c, 0xa3122a, 0x17573a][seed % 3], 0.5), white = color(0xf2efe8, 0.5), wood = color(0x7a5230, 0.8), dark = color(0x1a1c22, 0.6);
  p.add(loft([
    { t: -3.6, w: 0.95, d: 0.5, x: 0.55, n: 3 }, { t: -2.4, w: 1.25, d: 0.72, x: 0.38, n: 3 }, { t: 0.6, w: 1.3, d: 0.78, x: 0.36, n: 3 }, { t: 2.6, w: 0.9, d: 0.8, x: 0.55, n: 2.4 }, { t: 3.9, w: 0.12, d: 0.62, x: 0.92, n: 2 },
  ], { axis: 'z', seg: q(16, 9), sub: 1, cap: 'round', dome: 0.06 }), hull);
  p.add(rbox(2.3, 0.08, 5.4, 0.03, 1), wood, [0, 1.12, -0.6]);
  p.add(rbox(1.5, 1.5, 1.7, 0.08), white, [0, 1.85, -1.6]);
  p.add(rbox(1.7, 0.1, 2.0, 0.04), hull, [0, 2.65, -1.55]);
  for (const [x, z, ry] of [[0, -0.74, 0], [0.76, -1.6, Math.PI / 2], [-0.76, -1.6, Math.PI / 2]]) p.add(rbox(1.1, 0.5, 0.03, 0.01, 1), M.emissive(0xffc873, 1.3), [x, 2.12, z], [0, ry, 0]);
  p.add(cyl(0.05, 0.08, 5.2, 7), wood, [0, 3.6, 0.7]);
  p.add(cyl(0.035, 0.05, 2.6, 6), wood, [0, 2.6, 1.7], [0.95, 0, 0]);
  p.add(cyl(0.05, 0.06, 2.2, 6), wood, [0, 3.6, -2.3]);
  for (const x of [1, -1]) p.add(lathe([[0.18, 0], [0.24, 0.08], [0.24, 0.3], [0.18, 0.38]], 9), dark, [x * 1.25, 0.6, 0.4]);
  p.build(g);
  const run = (a: V3, b: V3, sag: number, cols: number[]) => {
    const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b), n = Math.round(A.distanceTo(D) / (0.22 * GAP));
    for (let i = 0; i <= n; i++) {
      const t = i / n, v = new THREE.Vector3().lerpVectors(A, D, t);
      list.push(B(v.x, v.y - sag * 4 * t * (1 - t), v.z, cols[i % cols.length], 0.32, i % 3 ? 0 : 0.5, (i * 0.618) % 1));
    }
  };
  run([0, 1.7, 3.9], [0, 6.2, 0.7], 0.2, FESTIVE);
  run([0, 6.2, 0.7], [0, 4.7, -2.3], 0.2, FESTIVE);
  run([0, 4.7, -2.3], [0, 1.4, -3.7], 0.1, FESTIVE);
  for (const x of [1, -1]) {
    run([0, 6.1, 0.7], [x * 1.2, 1.2, 0.2], 0.1, WARM);
    run([x * 0.3, 1.42, 3.6], [x * 1.28, 1.2, 1.0], 0, WARM);
    run([x * 1.28, 1.2, 1.0], [x * 1.0, 1.2, -3.5], 0.08, WARM);
  }
  list.push(B(0, 6.5, 0.7, 0xffe08a, 1.6));
  g.add(bulbPoints(list));
  const at = toWorld(s, u, 0);
  g.position.set(at.x, SEA_Y, at.z);
  g.scale.setScalar(1.25);
  G.scene.add(g);
  let t = seed * 2;
  G.updaters.push((dt) => {
    t += dt;
    g.position.y = SEA_Y - 0.25 + Math.sin(t * 0.9) * 0.12;
    g.rotation.set(Math.sin(t * 0.7) * 0.035, yaw, Math.sin(t * 1.1 + 1) * 0.06);
  });
}

/** The lighthouse's beam, sweeping round over the Forth. `at` is the lamp. */
export function beam(at: THREE.Vector3) {
  const L = 95, n = 10;
  const geo = new THREE.BufferGeometry(), pos: number[] = [], k: number[] = [];
  // crossed blades: a cone would show its edges
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI, c = Math.cos(a), s = Math.sin(a), R = 6.5, r0 = 0.25;
    pos.push(0.8, c * r0, s * r0, 0.8, -c * r0, -s * r0, L, c * R, s * R, L, -c * R, -s * R);
    k.push(1, 0, 1, 1, 0, 0, 0, 1);
  }
  const idx: number[] = [];
  for (let i = 0; i < n; i++) idx.push(i * 4, i * 4 + 2, i * 4 + 1, i * 4 + 1, i * 4 + 2, i * 4 + 3);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(k, 2));
  geo.setIndex(idx);
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vK; void main() { vK = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vK; void main() { float e = 1.0 - abs(vK.y * 2.0 - 1.0); gl_FragColor = vec4(vec3(1.0, 0.92, 0.72) * vK.x * vK.x * e * e * 0.075, 1.0); }',
  }));
  const g = new THREE.Group();
  g.add(m);
  const back = m.clone();
  back.rotation.y = Math.PI;
  g.add(back);
  g.position.copy(at);
  g.renderOrder = 4;
  G.scene.add(g);
  bulb(at, 0xfff0c0, 5);
  let t = 0;
  G.updaters.push((dt) => {
    t += dt;
    g.rotation.y = t * 0.55;
  });
}

/** Lights strung along one side of a street, from pole to pole. */
export function alongside(from: number, to: number, side: (s: number) => number, o: { h?: number; every?: number; cols?: number[]; poles?: boolean } = {}) {
  const { h = 4.6, every = 9, cols = FESTIVE, poles = true } = o;
  const iron = color(0x23262b, 0.6, 0.5);
  let prev: THREE.Vector3 | null = null;
  for (let s = from; s <= to; s += every) {
    const p = toWorld(s, side(s), h);
    if (prev) string(prev, p, 0.55, 0.34 * GAP, cols, { size: 0.24, speed: 0.35 });
    if (poles) {
      const g = new THREE.Group(), m = new Parts();
      m.add(cyl(0.05, 0.075, h + 0.6, 7), iron, [0, (h - 0.6) / 2, 0]);
      m.add(ball(0.1, 7), M.gold(), [0, h + 0.08, 0]);
      m.build(g);
      g.position.copy(toWorld(s, side(s), 0));
      addStatic(g);
    }
    prev = p;
  }
}
