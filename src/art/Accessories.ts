import * as THREE from 'three';
import { M, color } from './Materials';
import { aim, ball, cyl, lathe, loft, model as shared, Parts, pipe, q, rbox, torus, V3 } from './Model';
import { D, faceOf, girthOf, hatMesh, Rig, seatHat, Shape, shapeOf } from './Humanoid';
import { dry, dryOf } from '../season/Winter';

/**
 * What people carry and wear on top of their clothes: specs, scarves, cameras, bagpipes.
 * Each one is modelled life size for an average build, then scaled to whoever is wearing it.
 */
const R = D.headR; // head space is in head radii, like the head itself
/** People keep the snow off themselves. */
const model = (key: string, make: () => THREE.Object3D) => shared(key, () => dry(make));
const scaleOf = (r: Rig) => r.height / 1.75;

/** Fit to the head. */
function onHead(r: Rig, g: THREE.Object3D) {
  g.scale.setScalar(scaleOf(r));
  r.head.add(g);
  return g;
}
/** Fit to the trunk, over the clothes: modelled from the ground up like the clothes themselves. */
function onTrunk(r: Rig, bone: THREE.Object3D, g: THREE.Object3D, from = 0) {
  const s = scaleOf(r), k = girthOf(r);
  g.scale.set(s * k, s, s * k);
  g.position.y = -from * s;
  bone.add(g);
  return g;
}
const CHEST_Y = D.pelvisY + D.abdomen;

/** A strip of cloth lying on somebody: `path` runs over their clothes as [height, way round], and it stands `off` proud. */
function strip(sh: Shape, path: [number, number][], wide: number, off: number, thick: number, rep: number) {
  const pos: number[] = [], uv: number[] = [], ix: number[] = [], n = path.length;
  let run = 0;
  const mid = path.map(([y, a]) => new THREE.Vector3(...sh.on(y, a, off)));
  // cross-section: up over the front and round the edges
  const cs: [number, number][] = [[-0.5, 0], [-0.5, 0.6], [-0.4, 1], [0.4, 1], [0.5, 0.6], [0.5, 0]];
  for (let i = 0; i < n; i++) {
    const p = mid[i], d = mid[Math.min(n - 1, i + 1)].clone().sub(mid[Math.max(0, i - 1)]).normalize();
    const out = new THREE.Vector3(p.x, 0, p.z).normalize();
    out.addScaledVector(d, -out.dot(d)).normalize();
    const side = new THREE.Vector3().crossVectors(d, out);
    if (i) run += p.distanceTo(mid[i - 1]);
    cs.forEach(([w, t], k) => {
      const v = p.clone().addScaledVector(side, w * wide), a = Math.atan2(v.z, v.x), r0 = Math.max(Math.hypot(v.x, v.z), sh.at(v.y, a) + off);
      v.set(Math.cos(a) * r0, v.y, Math.sin(a) * r0).addScaledVector(out, t * thick);
      pos.push(v.x, v.y, v.z);
      uv.push(run * rep, k / (cs.length - 1));
      if (i && k) { const b = i * cs.length + k; ix.push(b - 1 - cs.length, b - 1, b, b - 1 - cs.length, b, b - cs.length); }
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}
/** A closed roll of striped wool. */
function roll(at: V3[], r: number, rep: number, seg = q(12, 5)) {
  const n = at.length, pos: number[] = [], uv: number[] = [], ix: number[] = [], P = at.map((a) => new THREE.Vector3(...a)), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i <= n; i++) {
    const p = P[i % n], d = P[(i + 1) % n].clone().sub(P[(i - 1 + n) % n]).normalize(), out = new THREE.Vector3().crossVectors(d, up).normalize(), v = new THREE.Vector3().crossVectors(out, d);
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2, k = r * (1 + 0.07 * Math.sin(a * 3 + i * 0.7) + 0.05 * Math.sin(i * 1.3));
      const q3 = p.clone().addScaledVector(out, Math.cos(a) * k).addScaledVector(v, Math.sin(a) * k * 1.12);
      pos.push(q3.x, q3.y, q3.z);
      uv.push((i / n) * rep / 4, j / seg);
      if (i && j) { const b = i * (seg + 1) + j; ix.push(b - seg - 2, b - 1, b, b - seg - 2, b, b - seg - 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}
/** The same all the way round, between two heights. */
function band(sh: Shape, y0: number, y1: number, off: number, rep = 0, tilt = 0, seg = q(36, 14)) {
  const pos: number[] = [], uv: number[] = [], ix: number[] = [], rows: [number, number][] = [[0, -0.004], [0.12, 0.7], [0.5, 1], [0.88, 0.7], [1, -0.004]];
  for (let j = 0; j < rows.length; j++) for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2, y = y0 + (y1 - y0) * rows[j][0] + tilt * Math.cos(a);
    pos.push(...sh.on(y, a, off * rows[j][1] + 0.002));
    uv.push((i / seg) * rep, rows[j][0]);
    if (i && j) { const b = j * (seg + 1) + i; ix.push(b - 1 - (seg + 1), b - 1, b, b - 1 - (seg + 1), b, b - (seg + 1)); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}
function inHand(r: Rig, g: THREE.Object3D) {
  g.scale.setScalar(scaleOf(r));
  r.elbowR.add(g);
  return g;
}
const hr = (x: number, y: number, z: number): V3 => [x * R, y * R, z * R];

/** The arms of a pair of glasses, back over the ears. */
function temples(p: Parts, mat: THREE.Material, f: ReturnType<typeof faceOf>, x: number, half: number) {
  const [ex, ey, ez] = f.ear;
  for (const z of [-1, 1]) p.add(pipe([[x - 0.004, ey + 0.004, z * half], [x - 0.03, ey + 0.004, z * Math.max(half, ez - 0.004)], [ex + 0.004, ey + 0.004, z * (ez - 0.001)], [ex - 0.014, ey - 0.018, z * (ez - 0.004)]], 0.0015, { seg: 4 }), mat);
}

/** Round wire-rimmed specs. */
export function specs(r: Rig) {
  const f = faceOf(r);
  return onHead(r, model(`specs|${f.bridge}|${f.eye[2]}|${f.ear[2]}`, () => {
    const p = new Parts(), wire = color(0x15120f, 0.4, 0.6), x = f.bridge + 0.004;
    for (const z of [-1, 1]) p.add(torus(0.0215, 0.0016, q(24, 10), 5), wire, [x - 0.006, f.eye[1] - 0.003, z * (f.eye[2] + 0.001)], [0, Math.PI / 2 + z * 0.14, 0]);
    p.add(pipe([[x - 0.005, f.eye[1] + 0.002, -0.011], [x + 0.002, f.eye[1] + 0.006, 0], [x - 0.005, f.eye[1] + 0.002, 0.011]], 0.0014, { seg: 4, curve: true }), wire);
    temples(p, wire, f, x - 0.008, f.eye[2] + 0.0225);
    return p.build();
  }));
}

/** Big dark sunglasses. */
export function shades(r: Rig) {
  const f = faceOf(r);
  return onHead(r, model(`shades|${f.bridge}|${f.eye[2]}|${f.ear[2]}`, () => {
    const p = new Parts(), lens = color(0x0a0a0a, 0.12, 0.6), frame = color(0x111111, 0.4), x = f.bridge + 0.003;
    // lenses bowed round the face
    for (const z of [-1, 1]) p.add(ball(0.0265, q(16, 8), 0.84, 0.2, 1.04), lens, [x - 0.006, f.eye[1] - 0.004, z * (f.eye[2] + 0.002)], [0, -z * 0.2, 0]);
    p.add(pipe([[x - 0.012, f.eye[1] + 0.017, -(f.eye[2] + 0.027)], [x + 0.002, f.eye[1] + 0.016, -0.02], [x + 0.002, f.eye[1] + 0.013, 0], [x + 0.002, f.eye[1] + 0.016, 0.02], [x - 0.012, f.eye[1] + 0.017, f.eye[2] + 0.027]], 0.0026, { seg: 5, curve: true }), frame);
    temples(p, frame, f, x - 0.009, f.eye[2] + 0.027);
    return p.build();
  }));
}

/** A striped scarf: a couple of loose turns round the neck, one end down the front. */
export function scarf(r: Rig, a: string, b: string, side = 1) {
  const mat = dryOf(M.stripes(a, b)), sh = shapeOf(r);
  const g = model(`scarf|${a}|${b}|${side}|${sh.id}`, () => {
    const p = new Parts();
    // two rolls of wool, snug to the neck at the top and lying on the collar below
    const turn = (y: number, thick: number, tilt: number, ph: number, lean: number) => {
      const N = q(30, 12), at: V3[] = [];
      for (let i = 0; i < N; i++) {
        const t = (i / N) * Math.PI * 2, yy = y + tilt * Math.cos(t) + 0.006 * Math.sin(t * 3 + ph);
        const k = Math.min(0.112, Math.max(0.066, sh.at(yy, t) * 0.92)) + lean;
        at.push([Math.cos(t) * k - 0.004, yy, Math.sin(t) * k * 0.98]);
      }
      p.add(roll(at, thick, 11), mat);
    };
    turn(1.452, 0.031, -0.03, side, 0.008);
    turn(1.492, 0.027, -0.022, side + 2, 0.0);
    // the loose end
    const path: [number, number][] = [];
    const M0 = q(14, 5);
    for (let i = 0; i <= M0; i++) { const t = i / M0; path.push([1.43 - t * 0.38, side * (0.42 - 0.02 * t + 0.025 * Math.sin(t * 5))]); }
    p.add(strip(sh, path, 0.105, 0.012, 0.013, 3.2), mat);
    const wool = color(b, 0.95), [ey, ea] = path[path.length - 1];
    for (let i = -3; i <= 3; i++) {
      const c = new THREE.Vector3(...sh.on(ey - 0.024, ea + i * 0.075, 0.017));
      p.add(cyl(0.004, 0.0055, 0.055, 4), wool, [c.x, c.y, c.z], [0, 0, 0.06]);
    }
    return p.build();
  });
  return onTrunk(r, r.chest, g, CHEST_Y);
}

/** A wand, held out in front. */
export function wand(r: Rig) {
  const g = model('wand', () => {
    const p = new Parts();
    p.add(lathe([[0.0001, 0], [0.012, 0.004], [0.014, 0.05], [0.009, 0.1], [0.011, 0.11], [0.008, 0.12], [0.004, 0.37], [0.0001, 0.375]]), color(0x5a3a22, 0.6));
    return p.build();
  });
  g.position.set(-0.03, -0.35, 0.026);
  g.rotation.z = -1.3;
  return inHand(r, g);
}

/** A tall pointy hat with a bent tip. */
export function pointyHat(r: Rig, dark: boolean) {
  const g = model(`pointy|${dark}`, () => {
    const p = new Parts();
    const felt = color(dark ? 0x161616 : 0x2a1d3a, 0.9);
    p.add(lathe([[0.9, -0.54], [1.95, -0.52], [1.9, -0.45], [1.0, -0.42]].map(([x, y]) => [x * R, y * R] as [number, number]), q(24, 10), { cap: 'none' }), felt);
    p.add(loft([
      { t: -0.46, w: 1.0, d: [1.05, 1.1] },
      { t: 0.5, w: 0.74, x: -0.04 },
      { t: 1.5, w: 0.44, x: -0.22 },
      { t: 2.4, w: 0.18, x: -0.58 },
      { t: 2.95, w: 0, x: -0.98 },
    ].map((k) => ({ ...k, t: k.t * R, w: k.w * R, x: (k.x ?? 0) * R, d: k.d ? [k.d[0] * R, k.d[1] * R] as [number, number] : undefined })), { seg: q(18, 8), sub: 2 }), felt);
    p.add(cyl(0.99 * R, 1.03 * R, 0.16 * R, q(18, 8), true), color(0x7a5a1e, 0.5, 0.3), hr(0, -0.36, 0.04));
    return p.build();
  });
  seatHat(g, scaleOf(r));
  r.head.add(g);
  return g;
}

/** A halo: a gold ring floating over the crown. */
export function halo(r: Rig) {
  const g = model('halo', () => {
    const p = new Parts();
    const gold = new THREE.MeshStandardMaterial({ color: 0xffd23f, emissive: 0xffc21a, emissiveIntensity: 1.6, roughness: 0.3 });
    p.add(torus(0.95 * R, 0.08 * R, q(28, 14), 8), gold, hr(0, 1.0, 0), [Math.PI / 2, 0, 0]);
    return p.build();
  });
  seatHat(g, scaleOf(r));
  r.head.add(g);
  return g;
}

/** A crash helmet: a red dome with a white stripe and a peak. */
export function crashHelmet(r: Rig) {
  const g = model('crashhelmet', () => {
    const p = new Parts();
    const shell = color(0xc8202a, 0.3, 0.1), stripe = color(0xf4f1ea, 0.4);
    const dome: [number, number][] = [[1.12, -0.95], [1.16, -0.5], [1.12, -0.1], [0.95, 0.3], [0.6, 0.6], [0, 0.72]];
    p.add(lathe(dome.map(([x, y]) => [x * R, y * R] as [number, number]), q(24, 12), { cap: 'none' }), shell);
    p.add(rbox(2.0 * R, 0.06 * R, 0.3 * R, 0.02 * R, 1), stripe, hr(0, 0.66, 0));
    p.add(rbox(0.5 * R, 0.06 * R, 1.5 * R, 0.02 * R, 1), shell, hr(1.25, -0.1, 0));
    return p.build();
  });
  seatHat(g, scaleOf(r));
  r.head.add(g);
  return g;
}

/** Great Highland bagpipes: tartan bag under the arm, three drones over the shoulder. */
export function bagpipes(r: Rig) {
  const g = model('bagpipes', () => {
    const p = new Parts();
    const wood = color(0x15110e, 0.45), ivory = color(0xe9e2cf, 0.5);
    p.add(ball(0.14, q(14, 8), 0.8, 0.9, 1.15), M.tartan('green'), [0.13, 0.1, 0.14], [0.2, 0, 0.3]);
    const drone = (len: number, at: V3, dir: V3) => {
      const d = new Parts();
      d.add(cyl(0.013, 0.016, len, 7), wood, [0, len / 2, 0]);
      for (const k of [0.32, 0.62]) d.add(cyl(0.019, 0.019, 0.022, 7), ivory, [0, len * k, 0]);
      d.add(cyl(0.024, 0.016, 0.05, 8), wood, [0, len + 0.02, 0]);
      d.add(cyl(0.025, 0.025, 0.012, 8), ivory, [0, len + 0.05, 0]);
      p.sub(d, aim(at, dir));
    };
    drone(0.82, [0.04, 0.2, 0.2], [-0.42, 1, 0.1]);
    drone(0.5, [0.08, 0.2, 0.17], [-0.3, 1, 0.02]);
    drone(0.5, [0.0, 0.2, 0.22], [-0.52, 1, 0.2]);
    p.add(pipe([[0.16, 0.19, 0.1], [0.2, 0.33, 0.04], [0.15, 0.43, 0]], 0.011, { seg: 6, curve: true }), wood);
    p.add(pipe([[0.2, 0.1, 0.09], [0.25, -0.04, 0.03], [0.27, -0.2, 0]], [0.012, 0.014, 0.02], { seg: 6, curve: true }), wood);
    p.add(cyl(0.024, 0.024, 0.012, 8), ivory, aim([0.271, -0.2, 0], [0.1, -1, -0.12]));
    return p.build();
  });
  return onTrunk(r, r.chest, g);
}

/** The ghost-tour guide's lantern, swinging from the hand. */
export function lantern(r: Rig) {
  const g = model('lantern', () => {
    const p = new Parts();
    const iron = color(0x1a1a1c, 0.5, 0.5);
    p.add(rbox(0.086, 0.13, 0.086, 0.01, 1), M.emissive(0xffb84d, 2), [0, -0.12, 0]);
    p.add(lathe([[0.062, -0.05], [0.066, -0.04], [0.03, -0.01], [0.012, 0.0], [0.0001, 0.004]], 4), iron, null, [0, Math.PI / 4, 0]);
    p.add(rbox(0.11, 0.016, 0.11, 0.005, 1), iron, [0, -0.192, 0]);
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) p.add(cyl(0.005, 0.005, 0.14, 4), iron, [x * 0.045, -0.12, z * 0.045]);
    p.add(torus(0.03, 0.005, 10, 4), iron, [0, 0.03, 0]);
    return p.build();
  });
  g.position.set(0, -0.385, 0.026);
  return inHand(r, g);
}

/** A tourist's camera: round the neck, or up in one hand. */
function cameraParts(p: Parts) {
  const body = color(0x18181a, 0.5), chrome = color(0xb9bec4, 0.3, 0.8), glass = color(0x0c1420, 0.1, 0.6);
  p.add(rbox(0.044, 0.078, 0.13, 0.01, 1), body);
  p.add(rbox(0.036, 0.022, 0.046, 0.007, 1), body, [0, 0.046, 0]);
  p.add(rbox(0.046, 0.012, 0.126, 0.004, 1), chrome, [0, 0.036, 0]);
  p.add(cyl(0.033, 0.036, 0.05, q(20, 8)), body, [0.045, -0.006, 0], [0, 0, -Math.PI / 2]);
  p.add(cyl(0.037, 0.037, 0.014, q(20, 8)), color(0x26262a, 0.8), [0.05, -0.006, 0], [0, 0, -Math.PI / 2]);
  p.add(cyl(0.027, 0.027, 0.006, q(20, 8)), glass, [0.07, -0.006, 0], [0, 0, -Math.PI / 2]);
  p.add(cyl(0.008, 0.008, 0.01, 8), chrome, [0, 0.046, 0.045]);
}
export function camera(r: Rig, held: boolean) {
  if (held) {
    const g = model('camera|held', () => {
      const p = new Parts();
      cameraParts(p);
      return p.build();
    });
    g.position.set(0.05, -0.33, 0);
    return inHand(r, g);
  }
  const sh = shapeOf(r);
  const g = model(`camera|${sh.id}`, () => {
    const p = new Parts(), c = new Parts(), y = 1.2, x = sh.at(y, 0);
    cameraParts(c);
    p.sub(c, [x + 0.026, y, 0], [0, 0, -0.08]);
    // the strap, over the clothes and round the back of the neck
    const web = color(0x202024, 0.8);
    for (const z of [1, -1]) {
      const path: V3[] = [[x + 0.02, y + 0.03, z * 0.064]];
      for (const [yy, a] of [[1.29, 0.42], [1.36, 0.62], [1.42, 0.95]] as [number, number][]) path.push(sh.on(yy, z * a, 0.006));
      path.push([0.02, 1.475, z * 0.082], [-0.045, 1.488, z * 0.062], [-0.075, 1.486, 0]);
      p.add(pipe(path, 0.0055, { seg: 4, curve: true, steps: q(3, 2) }), web);
    }
    return p.build();
  });
  return onTrunk(r, r.chest, g, CHEST_Y);
}

/** A bum bag, worn at the front like a pro. */
export function bumbag(r: Rig, hex = 0x31508a) {
  const sh = shapeOf(r);
  const g = model(`bumbag|${hex}|${sh.id}`, () => {
    const p = new Parts(), nylon = color(hex, 0.75), y = 1.0, x = sh.at(y, 0.1);
    p.add(band(sh, y - 0.015, y + 0.015, 0.005), color(0x16161a, 0.7));
    p.add(ball(0.066, q(16, 8), 0.62, 0.75, 1.75), nylon, [x + 0.008, y - 0.012, 0.03]);
    p.add(ball(0.05, q(14, 6), 0.55, 0.62, 1.6), nylon, [x + 0.032, y - 0.026, 0.03]);
    p.add(rbox(0.004, 0.005, 0.15, 0.002, 1), color(0x16161a, 0.5), [x + 0.047, y + 0.012, 0.03], [0, 0, 0.3]);
    return p.build();
  });
  return onTrunk(r, r.pelvis, g, D.pelvisY);
}

/** A stallholder's bib apron, tied at the waist: the bib moves with the chest and the skirt with the hips. */
export function apron(r: Rig, hex: number) {
  const sh = shapeOf(r), WAIST = 1.06;
  // wide at the hem, in at the waist, narrow at the bib
  const half = (y: number) => (y > WAIST ? 0.72 - 0.3 * Math.min(1, (y - WAIST) / 0.16) : 0.98);
  const panel = (y0: number, y1: number, ny: number) => {
    const na = q(16, 8), pos: number[] = [], ix: number[] = [];
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= na; i++) {
      const y = y0 + ((y1 - y0) * j) / ny, t = (i / na) * 2 - 1, a = t * half(y);
      // cloth hangs straight down from the widest place above it
      let k = 0;
      for (let yy = y; yy < Math.min(1.12, y + 0.4); yy += 0.04) k = Math.max(k, sh.at(yy, a));
      k = Math.max(k, sh.at(y, a)) + 0.009 + (y < 1 ? 0.004 * Math.sin(t * 9 + 1) * (1 - y) * 4 : 0);
      pos.push(Math.cos(a) * k, y, Math.sin(a) * k);
      if (i && j) { const b = j * (na + 1) + i, c = b - na - 1; ix.push(c - 1, b - 1, b, c - 1, b, c); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(ix);
    g.computeVertexNormals();
    return g;
  };
  const cloth = color(hex, 0.9), tape = color(hex, 0.9);
  cloth.side = THREE.DoubleSide;
  onTrunk(r, r.chest, model(`apron-bib|${hex}|${sh.id}`, () => {
    const p = new Parts();
    p.add(panel(WAIST, 1.34, q(10, 5)), cloth);
    for (const z of [-1, 1]) p.add(strip(sh, [[1.33, z * 0.36], [1.4, z * 0.5], [1.45, z * 0.9], [1.47, z * 1.5], [1.47, z * 2.3]], 0.022, 0.006, 0.004, 1), tape);
    return p.build();
  }), CHEST_Y);
  return onTrunk(r, r.pelvis, model(`apron|${hex}|${sh.id}`, () => {
    const p = new Parts();
    p.add(panel(0.72, WAIST + 0.01, q(12, 6)), cloth);
    p.add(band(sh, WAIST - 0.016, WAIST + 0.012, 0.012), tape);
    return p.build();
  }), D.pelvisY);
}

/** A phone at arm's length (on a stick, if `len` says so). Returns the screen, which can flash. */
/** Carols, by candlelight: an open book held in front of the chest. */
export function songbook(r: Rig) {
  const g = model('songbook', () => {
    const p = new Parts(), cover = color(0x8a1420, 0.6), page = color(0xf6f0de, 0.9), ink = color(0x2a2622, 0.9);
    for (const k of [-1, 1]) {
      const leaf = new Parts();
      leaf.add(rbox(0.2, 0.012, 0.135, 0.004, 1), cover, [0, 0, k * 0.07]);
      leaf.add(rbox(0.186, 0.012, 0.125, 0.004, 1), page, [0, 0.009, k * 0.069]);
      for (let i = 0; i < 6; i++) leaf.add(rbox(0.006, 0.002, 0.1, 0.0005, 1), ink, [-0.072 + i * 0.029, 0.0162, k * 0.069]);
      p.sub(leaf, null, [k * 0.24, 0, 0]);
    }
    return p.build();
  });
  g.position.set(0.37, 0.13, 0);
  g.rotation.z = 0.75;
  r.chest.add(g);
  return g;
}

export function phone(r: Rig, stick: boolean, palm = false) {
  if (palm) {
    // lying in the hand, screen up, thumb over the edge of it
    const g = model('phone|palm', () => {
      const p = new Parts();
      p.add(rbox(0.074, 0.152, 0.009, 0.004, 2), color(0x101012, 0.35), [0.012, -0.35, 0.034]);
      return p.build();
    });
    const lit = new THREE.Mesh(new THREE.PlaneGeometry(0.066, 0.14), new THREE.MeshBasicMaterial({ color: 0x8fa9c4 }));
    lit.position.set(0.012, -0.35, 0.0392);
    g.add(lit);
    inHand(r, g);
    return lit;
  }
  const len = stick ? 0.75 : 0.02;
  const g = model(`phone|${stick}`, () => {
    const p = new Parts();
    const black = color(0x101012, 0.35);
    if (stick) {
      p.add(cyl(0.013, 0.014, 0.13, 8), color(0x1a1a1a, 0.8));
      p.add(cyl(0.007, 0.008, len, 6), M.steel(), [0, -len / 2, 0]);
      p.add(rbox(0.09, 0.02, 0.024, 0.006, 1), black, [0, -len + 0.004, 0]);
    }
    // the phone lies across the end, screen back towards its owner
    p.add(rbox(0.075, 0.011, 0.152, 0.005, 1), black, [0, -len, 0]);
    p.add(cyl(0.011, 0.011, 0.004, 8), color(0x30343a, 0.2, 0.6), [0.02, -0.008 - len, 0.05]);
    return p.build();
  });
  const flash = new THREE.Mesh(new THREE.PlaneGeometry(0.065, 0.138), new THREE.MeshBasicMaterial({ color: 0x223344 }));
  // a stick comes out past the thumb; a phone on its own stands up out of the fingers
  g.position.set(stick ? 0.0 : 0.035, -0.35, 0.026);
  if (stick) g.rotation.z = 0.75;
  flash.position.set(0, -len + 0.006, 0);
  flash.rotation.x = -Math.PI / 2;
  g.add(flash);
  inHand(r, g);
  return flash;
}

/** A brolly to float down under. */
export function umbrella() {
  return model('brolly', () => {
    const p = new Parts();
    const cloth = new THREE.MeshStandardMaterial({ color: 0xd7263d, roughness: 0.6, side: THREE.DoubleSide });
    const panels = (a: number) => 1 - 0.05 * Math.abs(Math.sin(a * 4));
    p.add(loft([
      { t: 0, w: 0.34 },
      { t: 0.07, w: 0.3 },
      { t: 0.14, w: 0.2 },
      { t: 0.175, w: 0.08 },
      { t: 0.185, w: 0 },
    ], { seg: 16, sub: 1, cap: 'none', mod: panels }), cloth);
    p.add(cyl(0.007, 0.007, 0.46, 5), M.black(), [0, -0.04, 0]);
    p.add(cyl(0.004, 0.008, 0.05, 5), M.steel(), [0, 0.205, 0]);
    p.add(pipe([[0, -0.27, 0], [0, -0.31, 0], [0.03, -0.33, 0], [0.055, -0.3, 0]], 0.011, { seg: 5, curve: true }), color(0x5a3a22, 0.6));
    return p.build();
  });
}

/** A cycle helmet: a vented shell with a peak. */
export function helmet(r: Rig, hex: number) {
  if (r.hat) r.hat.visible = false;
  const g = model(`helmet|${hex}`, () => {
    const p = new Parts();
    const shell = color(hex, 0.3, 0.2), black = color(0x161616, 0.5);
    const vents = (a: number, v: number) => (v > 0.35 && v < 0.85 && Math.sin(a * 5) > 0.6 ? 0.93 : 1);
    p.add(loft([
      { t: -0.62, w: 1.02, d: [1.06, 1.16] },
      { t: -0.3, w: 1.1, d: [1.16, 1.28] },
      { t: 0.1, w: 1.0, d: [1.08, 1.24], x: -0.06 },
      { t: 0.32, w: 0.66, d: [0.7, 0.86], x: -0.1 },
    ].map((k) => ({ ...k, t: k.t * R, w: k.w * R, x: (k.x ?? 0) * R, d: [k.d[0] * R, k.d[1] * R] as [number, number] })), { seg: q(18, 8), sub: 1, cap: ['flat', 'round'], dome: 0.1 * R, mod: vents }), shell);
    p.add(rbox(0.5 * R, 0.06 * R, 1.3 * R, 0.03 * R, 1), black, hr(1.1, -0.42, 0), [0, 0, -0.25]);
    for (const z of [-1, 1]) p.add(pipe([hr(0.2, -0.6, z * 0.95), hr(0.45, -1.3, z * 0.75), hr(0.55, -1.55, 0)], 0.025 * R, { seg: 4, curve: true }), black);
    return p.build();
  });
  seatHat(g, scaleOf(r));
  r.head.add(g);
  return g;
}

/**
 * A town bike for a rider of this height: wheels, a diamond frame, bars, saddle and a basket now
 * and then. Built in the rider's space (feet at y = 0, facing +X); the cranks are named so they spin.
 */
export function bicycle(r: Rig, hex: number, basket: boolean) {
  const s = scaleOf(r);
  const g = model(`bike|${hex}|${basket}`, () => {
    const p = new Parts();
    const frame = color(hex, 0.3, 0.4), black = color(0x141416, 0.6), chrome = color(0xc4c9cf, 0.28, 0.85);
    const R0 = 0.34, wy = R0, wx = 0.52;
    for (const x of [-wx, wx]) {
      p.add(torus(R0 - 0.02, 0.025, q(24, 12), 6), black, [x, wy, 0]);
      p.add(torus(R0 - 0.05, 0.008, q(24, 12), 4), chrome, [x, wy, 0]);
      for (let i = 0; i < 6; i++) p.add(cyl(0.003, 0.003, (R0 - 0.06) * 2, 3), chrome, [x, wy, 0], [0, 0, (i / 6) * Math.PI]);
      p.add(cyl(0.025, 0.025, 0.08, 8), chrome, [x, wy, 0], [Math.PI / 2, 0, 0]);
    }
    // the diamond frame: seat tube, top tube, down tube, stays, fork, head tube
    const BB: [number, number, number] = [-0.02, 0.3, 0], SEAT: [number, number, number] = [-0.16, 0.86, 0], HEAD: [number, number, number] = [0.4, 0.82, 0], HEADLO: [number, number, number] = [0.43, 0.66, 0];
    for (const [a, b2] of [[BB, SEAT], [SEAT, HEAD], [BB, HEADLO], [HEAD, HEADLO]] as [number, number, number][][]) p.add(pipe([a, b2], 0.02, { seg: 6 }), frame);
    for (const z of [-0.05, 0.05]) {
      p.add(pipe([BB, [-wx, wy, z]], 0.012, { seg: 5 }), frame);
      p.add(pipe([[SEAT[0] + 0.02, SEAT[1] - 0.04, 0], [-wx, wy, z]], 0.011, { seg: 5 }), frame);
      p.add(pipe([HEADLO, [wx, wy, z]], 0.014, { seg: 5 }), chrome);
    }
    // saddle and post, bars and stem
    p.add(pipe([SEAT, [SEAT[0] - 0.03, 0.97, 0]], 0.012, { seg: 5 }), chrome);
    p.add(loft([{ t: -0.12, w: 0.08, d: 0.025 }, { t: 0.0, w: 0.07, d: 0.025 }, { t: 0.1, w: 0.025, d: 0.02 }], { axis: 'x', seg: 8, sub: 1, cap: 'round' }), black, [-0.2, 0.99, 0]);
    p.add(pipe([HEAD, [0.37, 0.98, 0], [0.33, 1.0, 0]], 0.014, { seg: 5, bend: 0.03 }), chrome);
    p.add(pipe([[0.36, 1.0, -0.27], [0.33, 1.0, 0], [0.36, 1.0, 0.27]], 0.012, { seg: 5, curve: true }), chrome);
    for (const z of [-1, 1]) p.add(cyl(0.017, 0.017, 0.1, 8), black, [0.37, 1.0, z * 0.25], [Math.PI / 2, 0, 0]);
    // mudguards and a bell
    for (const x of [-wx, wx]) p.add(torus(R0 + 0.03, 0.012, q(16, 8), 4, Math.PI * 0.6), black, [x, wy, 0], [0, 0, x > 0 ? 0.6 : Math.PI * 0.4]);
    p.add(cyl(0.022, 0.026, 0.02, 8), chrome, [0.34, 1.02, -0.17]);
    if (basket) {
      p.add(rbox(0.22, 0.16, 0.3, 0.02), color(0xb08a55, 0.85), [0.62, 0.93, 0]);
      p.add(ball(0.06, 8), color(0x3a9a3a, 0.8), [0.62, 1.03, 0.05]);
      p.add(cyl(0.025, 0.03, 0.2, 6), color(0xd8c070, 0.8), [0.6, 1.05, -0.07], [0.4, 0, 0.2]);
    }
    return p.build();
  });
  // the cranks and pedals turn
  const crank = model('crank', () => {
    const p = new Parts();
    const black = color(0x141416, 0.6), chrome = color(0xc4c9cf, 0.28, 0.85);
    p.add(cyl(0.09, 0.09, 0.012, q(16, 8)), chrome, [0, 0, 0.05], [Math.PI / 2, 0, 0]);
    for (const z of [1, -1]) {
      p.add(rbox(0.03, 0.17, 0.015, 0.006, 1), chrome, [0, z * 0.085, z * 0.08]);
      p.add(rbox(0.1, 0.02, 0.07, 0.006, 1), black, [0, z * 0.17, z * 0.12]);
    }
    return p.build();
  });
  crank.name = 'crank';
  crank.position.set(-0.02, 0.3, 0);
  g.add(crank);
  g.scale.setScalar(s);
  return g;
}

/** Reflective tape round a hi-vis jacket (see workerOutfit), and a hard hat or a cap. */
export function hiVis(r: Rig, cap: number, hard = false) {
  const sh = shapeOf(r);
  const g = model(`hivis|${sh.id}`, () => {
    const p = new Parts(), tape = color(0xdfe3e6, 0.25, 0.35);
    p.add(band(sh, 1.0, 1.05, 0.004), tape);
    p.add(band(sh, 1.13, 1.18, 0.004), tape);
    for (const z of [1, -1]) {
      const path: [number, number][] = [];
      for (let i = 0; i <= 8; i++) path.push([1.18 + i * 0.027, z * (0.62 + i * 0.012)]);
      p.add(strip(sh, path, 0.05, 0.002, 0.003, 1), tape);
      p.add(strip(sh, path.map(([y, a]) => [y, Math.PI - a] as [number, number]).reverse(), 0.05, 0.002, 0.003, 1), tape);
    }
    return p.build();
  });
  onTrunk(r, r.chest, g, CHEST_Y);
  if (r.hat) r.hat.visible = false;
  if (hard) {
    const h = seatHat(model(`hardhat|${cap}`, () => {
      const p = new Parts(), shell = color(cap, 0.35);
      p.add(lathe([[1.12, -0.5], [1.14, -0.42], [1.1, -0.15], [0.94, 0.12], [0.62, 0.34], [0.0001, 0.44]].map(([x, y]) => [x * R, y * R] as [number, number]), q(26, 12), { cap: 'none' }), shell);
      p.add(loft([{ t: -0.5 * R, w: 1.16 * R, d: [1.5 * R, 1.2 * R] }, { t: -0.44 * R, w: 1.16 * R, d: [1.48 * R, 1.2 * R] }], { seg: q(26, 12) }), shell);
      p.add(pipe([hr(1.02, -0.05, 0), hr(0.6, 0.4, 0), hr(0, 0.5, 0), hr(-0.6, 0.4, 0), hr(-1.02, -0.05, 0)], 0.07 * R, { seg: 6, curve: true }), shell);
      return p.build();
    }), scaleOf(r));
    r.head.add(h);
    return;
  }
  const h = hatMesh('cap', color(cap, 0.6), scaleOf(r));
  if (h) r.head.add(h);
}
