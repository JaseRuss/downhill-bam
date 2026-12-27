import * as THREE from 'three';
import { GLOWING } from '../art/Shade';
import { color, M } from '../art/Materials';
import { ball, cyl, lathe, loft, Parts, pipe, q, V3 } from '../art/Model';
import type { VehicleId } from '../vehicle/Vehicles';
import { FINE } from '../art/Architecture';
import { canvas } from '../art/Textures';
import { G } from '../ctx';
import { Bulb, bulbPoints, FESTIVE, WARM } from './Bulbs';
import { bow, garland, ice, icicles, wreath } from './Decor';
import { dry } from './Winter';

/**
 * Lights for things that move: whatever he's riding, and the Boot. The bulbs are proper wee glass
 * ones on a cable, near enough to be looked at, each with a glow over it from the same shader as
 * the lights in the street.
 */

// ------------------------------------------------------------------ strings of lights
let glass: THREE.MeshBasicMaterial | null = null;
/** The bulbs themselves, hanging: one mesh, coloured per bulb. */
function glassBulbs(list: Bulb[], size: number) {
  const tpl = lathe([[0.0001, -1.5], [0.42, -1.15], [0.62, -0.6], [0.5, -0.05], [0.3, 0.12], [0.3, 0.5], [0.0001, 0.5]], q(8, 5), { cap: 'none' });
  const p0 = tpl.getAttribute('position'), n = p0.count, ix = tpl.index!.array;
  const pos = new Float32Array(list.length * n * 3), col = new Float32Array(list.length * n * 3), idx: number[] = [];
  const c = new THREE.Color();
  list.forEach((b, k) => {
    c.setHex(b.hex);
    // each hangs at its own angle
    const a = b.phase * 6.28, lx = Math.cos(a) * 0.3, lz = Math.sin(a) * 0.3;
    for (let i = 0; i < n; i++) {
      const o = (k * n + i) * 3, y = p0.getY(i);
      pos[o] = b.p.x + (p0.getX(i) - y * lx) * size;
      pos[o + 1] = b.p.y + y * size;
      pos[o + 2] = b.p.z + (p0.getZ(i) - y * lz) * size;
      // the cap is dark, the glass is brightest in the middle
      const s = y > 0.05 ? 0.05 : 1.15 - Math.abs(y + 0.6) * 0.35;
      const w = y > 0.05 ? 0 : 0.1;
      col[o] = c.r * s + w;
      col[o + 1] = c.g * s + w;
      col[o + 2] = c.b * s + w;
    }
    for (let i = 0; i < ix.length; i++) idx.push(ix[i] + k * n);
  });
  tpl.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  glass ??= new THREE.MeshBasicMaterial({ vertexColors: true });
  return new THREE.Mesh(g, glass);
}

export interface DrapeOpts {
  /** Colours, in order. */
  cols?: number[];
  /** Metres between bulbs, how far the cable sags between hooks, and how far apart those are. */
  gap?: number;
  dip?: number;
  hook?: number;
  /** Bulb size and glow, metres. */
  size?: number;
  glow?: number;
  closed?: boolean;
}

/** Cable draped along a path (hooked up every so often), and the bulbs on it. */
class Lights {
  private bulbs: Bulb[] = [];
  private p = new Parts();
  private size = 0.014;

  drape(path: V3[], o: DrapeOpts = {}) {
    const { cols = FESTIVE, gap = 0.085, dip = 0.03, hook = 0.24, glow = 0.15 } = o;
    this.size = o.size ?? this.size;
    const pts = path.map((v) => new THREE.Vector3(...v));
    if (o.closed) pts.push(pts[0].clone());
    // measured out, so the bulbs come evenly round the corners
    const at: number[] = [0];
    for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + pts[i].distanceTo(pts[i - 1]));
    const len = at[at.length - 1];
    const point = (d: number) => {
      let i = 1;
      while (i < pts.length - 1 && at[i] < d) i++;
      return new THREE.Vector3().lerpVectors(pts[i - 1], pts[i], Math.min(1, (d - at[i - 1]) / Math.max(1e-6, at[i] - at[i - 1])));
    };
    const hooks = Math.max(1, Math.round(len / hook));
    const hang = (d: number) => {
      const t = ((d / len) * hooks) % 1, v = point(d);
      v.y -= dip * 4 * t * (1 - t);
      return v;
    };
    const steps = Math.max(6, Math.round(len / (FINE ? 0.045 : 0.09)));
    this.p.add(pipe(Array.from({ length: steps + 1 }, (_, i) => hang((i / steps) * len)), this.size * 0.32, { seg: FINE ? 5 : 3 }), color(0x0f3a20, 0.7));
    const n = Math.max(2, Math.round(len / (FINE ? gap : gap * 1.5)));
    for (let i = 0; i < n; i++) {
      const p = hang(((i + 0.5) / n) * len);
      p.y -= this.size * 0.5;
      const k = this.bulbs.length;
      this.bulbs.push({ p, hex: cols[k % cols.length], size: glow, speed: k % 4 === 0 ? 0 : 0.35 + (k % 3) * 0.17, phase: (k * 0.618) % 1 });
    }
    return this;
  }

  build(g: THREE.Object3D) {
    const cable = this.p.build();
    g.add(cable, glassBulbs(this.bulbs, this.size), bulbPoints(this.bulbs.map((b) => ({ ...b, p: b.p.clone().setY(b.p.y - this.size * 0.6) }))));
  }
}

/** Round and round a post (or a shin): `turns` times from `a` up to `b`, at radius r. */
function coilRound(a: V3, b: V3, r: number | ((t: number) => [number, number]), turns: number, steps = 14): V3[] {
  const n = Math.max(4, Math.round(turns * steps));
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, k = t * turns * Math.PI * 2;
    const [rx, rz] = typeof r === 'number' ? [r, r] : r(t);
    return [a[0] + (b[0] - a[0]) * t + Math.cos(k) * rx, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t + Math.sin(k) * rz] as V3;
  });
}

// ------------------------------------------------------------------ whatever he's riding
/** Antlers on the front corners and a big red nose. Four wheels count as a reindeer. */
function reindeer(p: Parts, nose: V3, horn: V3, s: number) {
  const bone = color(0x7a5230, 0.8);
  for (const z of [1, -1]) {
    const a = new Parts();
    a.add(pipe([[0, 0, 0], [-0.03, 0.14, 0.05], [-0.02, 0.3, 0.13], [0.04, 0.44, 0.15]], [0.018, 0.017, 0.013, 0.006], { seg: 6, curve: true }), bone);
    a.add(pipe([[-0.03, 0.15, 0.05], [0.07, 0.22, 0.05], [0.11, 0.32, 0.04]], [0.013, 0.011, 0.005], { seg: 5, curve: true }), bone);
    a.add(pipe([[-0.02, 0.27, 0.12], [-0.08, 0.35, 0.2], [-0.07, 0.43, 0.22]], [0.012, 0.01, 0.005], { seg: 5, curve: true }), bone);
    p.sub(a, [horn[0], horn[1], horn[2] * z], null, [s, s, s * z]);
  }
  p.add(ball(0.062 * s, q(16, 8)), M.emissive(0xff1a1a, 1.5), nose);
}

/** String the lights up. Called once, when the vehicle's built; they stay on it whatever happens. */
export function lightUp(g: THREE.Object3D, id: VehicleId) {
  const l = new Lights();
  const extra = new Parts();
  dry(() => {
    if (id === 'trolley' || id === 'blower') {
      // wound round the basket from the rim down, three times, hung on the wires
      const out = 0.02;
      const corner = (i: number, k: number): V3 => {
        const front = i === 1 || i === 2, z = (i === 0 || i === 1 ? 1 : -1) * ((front ? 0.265 : 0.31) + out);
        return [front ? 0.5 + out : -0.5 - out, front ? 0.25 + 0.47 * k : 0.2 + 0.56 * k, z];
      };
      const wind: V3[] = [];
      for (let i = 0; i <= 12; i++) wind.push(corner(i % 4, 1.03 - (i / 12) * 0.86));
      l.drape(wind, { dip: 0.042, hook: 0.26, gap: 0.082 });
      // up the back rails and along the handle
      for (const z of [1, -1]) l.drape(coilRound([-0.54, 0.24, z * 0.3], [-0.69, 1.03, z * 0.3], 0.026, 5), { dip: 0, gap: 0.075, glow: 0.12 });
      l.drape(Array.from({ length: 41 }, (_, i): V3 => [-0.7 + Math.cos(i * 0.9) * 0.033, 1.06 + Math.sin(i * 0.9) * 0.033, -0.29 + i * 0.0145]), { dip: 0, gap: 0.07, glow: 0.12 });
      bow(extra, [0.535, 0.7, 0], 1.0, [0, Math.PI / 2, 0]);
    } else if (id === 'scooter') {
      const e = 0.35;
      l.drape([[-0.76, 0.5, -0.24], [-0.68, 0.53, -e], [-0.2, 0.55, -e], [0.1, 0.4, -e], [0.5, 0.4, -e], [0.62, 0.52, -0.3], [0.79, 0.5, -0.18], [0.79, 0.5, 0.18], [0.62, 0.52, 0.3], [0.5, 0.4, e], [0.1, 0.4, e], [-0.2, 0.55, e], [-0.68, 0.53, e], [-0.76, 0.5, 0.24]], { closed: true, dip: 0.035 });
      l.drape([[0.6, 1.03, 0.2], [0.88, 1.03, 0.2], [0.88, 1.03, -0.2], [0.6, 1.03, -0.2]], { closed: true, dip: 0.03 });
      l.drape(coilRound([0.62, 0.56, 0], [0.46, 1.04, 0], 0.045, 5), { dip: 0, glow: 0.12 });
      l.drape(coilRound([-0.62, 0.6, 0.26], [-0.67, 1.9, 0.26], 0.018, 9), { dip: 0, gap: 0.1, glow: 0.12 });
      l.drape([[-0.54, 0.64, 0.235], [-0.6, 1.07, 0.23], [-0.6, 1.07, -0.23], [-0.54, 0.64, -0.235]], { dip: 0.02 });
      reindeer(extra, [0.84, 0.42, 0], [0.42, 1.14, 0.2], 0.7);
    } else if (id === 'buggy') {
      l.drape([[-0.98, 1.88, 0.66], [0.78, 1.88, 0.66], [0.78, 1.88, -0.66], [-0.98, 1.88, -0.66]], { closed: true, dip: 0.07, hook: 0.42, gap: 0.095, glow: 0.18, size: 0.017 });
      l.drape([[-1.0, 0.72, -0.6], [-0.2, 0.66, -0.61], [0.5, 0.6, -0.61], [0.66, 0.86, -0.58], [1.08, 0.62, -0.42], [1.13, 0.6, 0], [1.08, 0.62, 0.42], [0.66, 0.86, 0.58], [0.5, 0.6, 0.61], [-0.2, 0.66, 0.61], [-1.0, 0.72, 0.6], [-1.12, 0.66, 0.4], [-1.12, 0.66, -0.4]], { closed: true, dip: 0.05, hook: 0.34, gap: 0.1, glow: 0.17 });
      for (const z of [1, -1]) {
        l.drape(coilRound([0.6, 0.9, z * 0.54], [0.5, 1.86, z * 0.56], 0.03, 6), { dip: 0, gap: 0.1, glow: 0.13 });
        l.drape(coilRound([-0.84, 0.74, z * 0.54], [-0.74, 1.86, z * 0.56], 0.03, 7), { dip: 0, gap: 0.1, glow: 0.13 });
      }
      reindeer(extra, [1.16, 0.5, 0], [0.62, 1.96, 0.34], 1.15);
    } else {
      l.drape([[-1.92, 1.4, 0.95], [0.08, 1.4, 0.95], [0.08, 1.4, -0.95], [-1.92, 1.4, -0.95]], { closed: true, dip: 0.12, hook: 0.6, gap: 0.12, glow: 0.24, size: 0.024 });
      l.drape([[-1.92, 0.95, 0.96], [0.08, 0.95, 0.96], [0.24, 1.05, 1.02], [1.5, 1.05, 1.02], [1.76, 1.03, 0.94], [1.82, 1.02, 0.8], [1.82, 1.02, -0.8], [1.76, 1.03, -0.94], [1.5, 1.05, -1.02], [0.24, 1.05, -1.02], [0.08, 0.95, -0.96], [-1.92, 0.95, -0.96]], { closed: true, dip: 0.1, hook: 0.55, gap: 0.12, glow: 0.24 });
      l.drape([[2.37, 0.58, -1.16], [2.37, 0.58, 1.16]], { dip: 0.05, hook: 0.4, gap: 0.11, glow: 0.2 });
      reindeer(extra, [1.86, 0.8, 0], [1.6, 1.46, 0.9], 1.5);
    }
    extra.build(g as THREE.Group);
    l.build(g);
  });
  g.traverse((o: any) => o.isMesh && (o.castShadow = o.material !== glass));
  g.userData.pool = pool(id === 'gritter' ? 3.1 : id === 'buggy' ? 2.2 : 1.6);
}

/** The colours the lights throw on the snow round about, turning slowly. */
function pool(r: number) {
  const c = canvas(128, 128), x = c.getContext('2d')!;
  FESTIVE.forEach((hex, i) => {
    const a = (i / 5) * Math.PI * 2, X = 64 + Math.cos(a) * 26, Y = 64 + Math.sin(a) * 26;
    const g = x.createRadialGradient(X, Y, 0, X, Y, 37), css = `#${hex.toString(16).padStart(6, '0')}`;
    g.addColorStop(0, css);
    g.addColorStop(0.4, `${css}70`);
    g.addColorStop(1, `${css}00`);
    x.globalCompositeOperation = 'lighter';
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: t, ...GLOWING, premultipliedAlpha: true, opacity: 0.3, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, fog: false }),
  );
  m.renderOrder = 1;
  return m;
}

const up = new THREE.Vector3(0, 1, 0), tilt = new THREE.Quaternion(), turn = new THREE.Quaternion();
/** Keep the pool of colour on the ground under the vehicle. */
export function lightPool(g: THREE.Object3D, scene: THREE.Scene) {
  const m = g.userData.pool as THREE.Mesh | undefined;
  if (!m) return;
  if (m.parent !== scene) scene.add(m);
  const { x, y, z } = g.position, h = G.terrain.heightAt(x, z);
  const lift = Math.max(0, y - h);
  (m.material as THREE.MeshBasicMaterial).opacity = 0.3 * Math.max(0, 1 - lift / 3.5);
  m.visible = lift < 3.5;
  m.position.set(x, h + 0.05, z);
  // lie along the slope
  const d = 0.8;
  const n = new THREE.Vector3(G.terrain.heightAt(x - d, z) - G.terrain.heightAt(x + d, z), d * 2, G.terrain.heightAt(x, z - d) - G.terrain.heightAt(x, z + d)).normalize();
  m.quaternion.copy(tilt.setFromUnitVectors(up, n)).multiply(turn.setFromAxisAngle(up, G.time * 0.4));
}

// ------------------------------------------------------------------ the Big Boot
const fluff = (a: number, v: number) => 1 + 0.05 * Math.sin(a * 17 + v * 9) * Math.sin(a * 11 - v * 6);

/** Fur and bells for the leg, in the space it's modelled in (facing +X). */
export function furBoot(p: Parts, sole: number) {
  const fur = color(0xf7f7f5, 0.98);
  // round the hem of the kilt, the top of the hose and the ankle
  p.add(loft([{ t: -2.08, w: 1.06 }, { t: -1.98, w: 1.17 }, { t: -1.84, w: 1.15 }, { t: -1.76, w: 1.0 }], { seg: q(60, 26), sub: 1, cap: 'none', mod: fluff }), fur);
  p.add(loft([{ t: -3.8, w: 0.4, d: [0.38, 0.46] }, { t: -3.74, w: 0.5, d: [0.48, 0.56] }, { t: -3.5, w: 0.5, d: [0.48, 0.55] }, { t: -3.42, w: 0.38, d: [0.37, 0.44] }], { seg: q(40, 16), sub: 1, cap: 'none', mod: fluff }), fur);
  p.add(loft([{ t: sole + 0.9, w: 0.42, d: [0.44, 0.43] }, { t: sole + 0.95, w: 0.53, d: [0.55, 0.54] }, { t: sole + 1.17, w: 0.53, d: [0.55, 0.54] }, { t: sole + 1.24, w: 0.38, d: [0.4, 0.4] }], { seg: q(40, 16), sub: 1, cap: 'none', mod: fluff }), fur, [-0.04, 0, 0]);
  // jingle bells on a big bow at the ankle
  bow(p, [0.53, sole + 1.0, 0], 2.3, [0, Math.PI / 2, 0]);
  const gold = M.gold(), slot = color(0x1a1208, 0.8);
  for (const z of [-0.17, 0, 0.17]) {
    const y = sole + 0.72 - (z ? 0 : 0.08), x = 0.62;
    p.add(ball(0.095, q(14, 8)), gold, [x, y, z]);
    p.add(cyl(0.097, 0.097, 0.014, q(14, 8)), gold, [x, y, z]);
    p.add(ball(0.02, 5), slot, [x + 0.08, y - 0.045, z]);
    p.add(pipe([[x - 0.06, sole + 0.98, z * 0.5], [x, y + 0.09, z]], 0.012, { seg: 4 }), M.red());
  }
}

/** Lights wound up a very hairy shin, and round the hem. `leg` faces +Z. */
export function lightLeg(leg: THREE.Object3D) {
  const g = new THREE.Group(), l = new Lights();
  g.rotation.y = -Math.PI / 2;
  dry(() => {
    l.drape(coilRound([0.02, -3.36, 0], [0, -2.12, 0], (t) => [0.44 + t * 0.05, 0.42 + t * 0.03], 4, 18), { dip: 0.03, hook: 0.5, gap: 0.16, size: 0.032, glow: 0.3 });
    l.drape(Array.from({ length: 33 }, (_, i): V3 => [Math.cos((i / 32) * 6.2832) * 1.19, -1.78, Math.sin((i / 32) * 6.2832) * 1.19]), { dip: 0.1, hook: 0.62, gap: 0.2, glow: 0.32 });
    l.build(g);
  });
  leg.add(g);
}

/** The gantry: `px` is where its post stands, `topY` the middle of its arm. */
export function dressGantry(g: THREE.Group, px: number, topY: number) {
  const p = new Parts(), l = new Lights();
  garland(p, coilRound([px, 0.5, 0], [px, topY - 0.3, 0], 0.33, 5), 0.11, 5);
  garland(p, Array.from({ length: 41 }, (_, i): V3 => [-1.55 + ((px + 1.5) * i) / 40, topY - 0.24 - 0.16 * Math.abs(Math.sin((i / 40) * Math.PI * 5)), -0.27]), 0.1, 6);
  wreath(p, [px, topY - 1.15, -0.34], 0.52, [0, Math.PI, 0], 4);
  bow(p, [-1.55, topY, -0.24], 1.7, [0, Math.PI, 0]);
  if (FINE) p.add(icicles(px + 0.4, 0.6, 8), ice(), [(px - 1.6) / 2, topY - 0.18, 0.12], [0, Math.PI / 2, 0]);
  p.build(g);
  dry(() => {
    l.drape(coilRound([px, 0.7, 0], [px, topY - 0.2, 0], 0.37, 6), { dip: 0.02, gap: 0.2, size: 0.03, glow: 0.3 });
    for (const z of [-0.26, 0.26]) l.drape([[-1.6, topY + 0.2, z], [px + 0.25, topY + 0.2, z]], { dip: 0.12, hook: 0.7, gap: 0.19, size: 0.03, glow: 0.3 });
    l.drape([[px - 0.25, topY + 0.84, 0], [px - 4.9, topY + 0.84, 0]], { cols: WARM, dip: 0, gap: 0.22, glow: 0.26, size: 0.024 });
    l.build(g);
  });
}

/** A hot-headed star for the top of anything. */
export const starLamp = (r: number) => new THREE.Mesh(lathe([[0.0001, -r], [r * 0.3, 0], [0.0001, r]], 5), M.emissive(0xffd77a, 2.4));
