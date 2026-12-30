import * as THREE from 'three';
import { XMAS } from '../season/Season';
import { lampLight } from '../season/Lamps';
import { canvas } from '../art/Textures';
import { G } from '../ctx';

interface Particle {
  obj: THREE.Object3D;
  vel: THREE.Vector3;
  life: number;
  max: number;
  gravity: number;
  drag: number;
  grow: number;
  spin: number;
  /** Whether it fades away, and the stages it goes through if it shares its materials. */
  fade: boolean | THREE.Material[];
  flutter?: number;
  follow?: THREE.Object3D;
  /** It billows up off the ground at this height, rather than being sliced through by it. */
  floor?: number;
  offset?: THREE.Vector3;
}

/** Billows of dust: a heap of soft lobes, lit from above and thinning out raggedly at the edge. A few, so no two side by side match. */
const puffTex: THREE.Texture[] = [];
function puff() {
  if (!puffTex.length) for (let k = 0; k < 4; k++) {
    const c = canvas(128, 128), g = c.getContext('2d')!;
    const lobe = (x: number, y: number, r: number, l: number, a: number) => {
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      for (const [t, f] of [[0, 1], [0.35, 0.72], [0.7, 0.2], [1, 0]]) grad.addColorStop(t, `rgba(${l},${l},${l},${a * f})`);
      g.fillStyle = grad;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    };
    lobe(64, 66, 52, 214, 0.5);
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4 + k * 1.7, d = 34 * Math.sqrt((i + 0.5) / 26), r = 13 + ((i * 7 + k * 5) % 9) * 1.5;
      const x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d * 0.9;
      lobe(x, y + 3, r, 176, 0.17);
      lobe(x - 1, y - 3, r * 0.8, 255, 0.24);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    puffTex.push(t);
  }
  return puffTex[Math.floor(Math.random() * puffTex.length)];
}

/** A puff's a ball, though it's drawn flat: judged by its front, things it's wrapped round don't cut slices out of it. */
const round = (sh: THREE.WebGLProgramParametersWithUniforms) => {
  sh.vertexShader = sh.vertexShader.replace('gl_Position = projectionMatrix * mvPosition;', `gl_Position = projectionMatrix * mvPosition;
    vec4 front = projectionMatrix * vec4(mvPosition.xy, mvPosition.z + min(scale.x * 0.5, -mvPosition.z * 0.5), 1.0);
    gl_Position.z = front.z / front.w * gl_Position.w;`);
};

let starTex: THREE.Texture | null = null;
function star() {
  if (starTex) return starTex;
  const c = canvas(64, 64);
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffd23f';
  g.strokeStyle = '#000';
  g.lineWidth = 3;
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 12 : 28, a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r);
  }
  g.closePath();
  g.fill();
  g.stroke();
  starTex = new THREE.CanvasTexture(c);
  starTex.colorSpace = THREE.SRGBColorSpace;
  return starTex;
}

/** A pigeon's feather: a pale quill, close grey barbs with a split or two in them, darker at the tip, down at the root. */
let featherTex: THREE.Texture | null = null;
function feather() {
  if (featherTex) return featherTex;
  const c = canvas(64, 192), g = c.getContext('2d')!;
  const edge = (t: number) => 23 * Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.95)) ** 0.7, bend = (t: number) => 32 + 5 * Math.sin(t * 2.4);
  for (let i = 0; i < 230; i++) {
    const t = i / 230, y = 8 + t * 150, w = edge(t), split = Math.abs(t - 0.36) < 0.012 || Math.abs(t - 0.62) < 0.01;
    for (const q of [-1, 1]) {
      const l = w * (q < 0 ? 0.72 : 1) * (0.94 + 0.06 * Math.sin(i * 2.1 + q)) * (split && q > 0 ? 0.35 : 1), k = 150 + 70 * t + 14 * Math.sin(i * 1.7) - (t < 0.17 ? 70 : 0);
      g.strokeStyle = `rgba(${k},${k + 3},${k + 8},${t > 0.86 ? 0.35 : 0.95})`;
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(bend(t), y + 9);
      g.quadraticCurveTo(bend(t) + q * l * 0.6, y + 4, bend(t) + q * l, y - 6);
      g.stroke();
    }
  }
  g.strokeStyle = '#e9e2d2';
  g.lineWidth = 2.2;
  g.beginPath();
  for (let i = 0; i <= 20; i++) g.lineTo(bend(i / 20), 10 + (i / 20) * 178);
  g.stroke();
  featherTex = new THREE.CanvasTexture(c);
  featherTex.colorSpace = THREE.SRGBColorSpace;
  featherTex.anisotropy = 4;
  return featherTex;
}

const GRIT = new THREE.Color(0x9a8f80);
const DUSK = new THREE.Color(0.46, 0.54, 0.74), _lit = new THREE.Color();

/** Splinters of glass, each a different broken shape. */
const splinter = (k: number) => {
  const pts: number[] = [], n = 3 + (k % 3), g = new THREE.BufferGeometry();
  const at = (i: number) => { const a = (i / n) * Math.PI * 2 + 0.5 * Math.sin(k * 3.1 + i * 2.3), r = 0.03 + 0.045 * Math.abs(Math.sin(k * 1.7 + i * 4.1)); return [Math.cos(a) * r * 1.5, Math.sin(a) * r, 0]; };
  for (let i = 1; i < n - 1; i++) pts.push(...at(0), ...at(i), ...at(i + 1));
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  g.computeVertexNormals();
  return g;
};
/** A feather's blade, curling a little along its length and across it. */
const plume = () => {
  const g = new THREE.PlaneGeometry(0.055, 0.165, 2, 5), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.022 * Math.cos((p.getY(i) / 0.165) * 3) - 5 * p.getX(i) ** 2);
  g.computeVertexNormals();
  return g;
};

/**
 * A material at each stage of fading away. A smash sends hundreds of bits flying, and everything that
 * went up together fades together, so they can share: setting up a material apiece cost more than drawing them.
 */
const STAGES = 16;
const fading = new Map<string, THREE.Material[]>();
const fades = (key: string, make: () => THREE.Material) => {
  let l = fading.get(key);
  if (!l) {
    l = Array.from({ length: STAGES }, (_, i) => {
      const m = make();
      m.opacity *= 1 - (i + 0.5) / STAGES;
      return m;
    });
    fading.set(key, l);
  }
  return l;
};

/** Lightweight particles: dust puffs, glass glints, feathers, whisky, dizzy stars. */
export class Fx {
  list: Particle[] = [];
  private shards = [0, 1, 2, 3, 4, 5].map(splinter);
  private featherGeo = plume();
  private dropGeo = new THREE.SphereGeometry(0.05, 6, 4);

  constructor(private scene: THREE.Scene) {}

  private add(p: Particle) {
    this.scene.add(p.obj);
    this.list.push(p);
    if (this.list.length > 600) this.kill(0);
  }

  private kill(i: number) {
    const p = this.list[i];
    this.scene.remove(p.obj);
    const m: any = (p.obj as any).material;
    if (m && m !== undefined && m.userData?.own) m.dispose();
    this.list.splice(i, 1);
  }

  dust(pos: THREE.Vector3, size = 1, color = 0x9a8f80, n = 9) {
    // dust is mostly plaster and grit, whatever the paint was; snow stays white. And it's no brighter than the light on it
    const tone = new THREE.Color(color), hsl = { h: 0, s: 0, l: 0 };
    tone.getHSL(hsl);
    if (hsl.l < 0.85) tone.lerp(GRIT, 0.45 + 0.45 * hsl.s);
    // by night what lights it is the blue of the sky and the snow, and whatever lamps are near
    if (XMAS) tone.multiply(lampLight(pos, _lit.copy(DUSK))).multiplyScalar(hsl.l < 0.85 ? 1 : 1.25);
    for (let i = 0; i < n; i++) {
      const mat = new THREE.SpriteMaterial({ map: puff(), color: tone, transparent: true, opacity: 0.85, depthWrite: false, rotation: (Math.random() - 0.5) * 1.2 });
      mat.onBeforeCompile = round;
      mat.userData.own = true;
      const s = new THREE.Sprite(mat);
      s.scale.setScalar(size * (0.5 + Math.random() * 0.5));
      s.position.copy(pos).add(new THREE.Vector3((Math.random() - 0.5) * size, Math.random() * size * 0.5, (Math.random() - 0.5) * size));
      this.add({
        obj: s, vel: new THREE.Vector3((Math.random() - 0.5) * 2, 0.6 + Math.random() * 1.4, (Math.random() - 0.5) * 2),
        life: 0, max: 1.2 + Math.random() * 0.8, gravity: -0.4, drag: 1.5, grow: size * 1.4, spin: 0, fade: true, floor: G.terrain?.heightAt(pos.x, pos.z),
      });
    }
  }

  sparkle(pos: THREE.Vector3, n = 14) {
    for (let i = 0; i < n; i++) {
      // it's the sky and the lights in them that make them glitter
      const mats = fades('glass', () => new THREE.MeshStandardMaterial({ color: 0xaac4c8, roughness: 0.04, metalness: 0.75, envMapIntensity: 1.5, transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
      const m = new THREE.Mesh(this.shards[i % 6], mats[0]);
      m.position.copy(pos);
      m.rotation.set(Math.random() * 6, Math.random() * 6, 0);
      this.add({
        obj: m, vel: new THREE.Vector3((Math.random() - 0.5) * 6, Math.random() * 5, (Math.random() - 0.5) * 6),
        life: 0, max: 1 + Math.random(), gravity: 9.8, drag: 0.3, grow: 0, spin: 12, fade: mats,
      });
    }
  }

  feathers(pos: THREE.Vector3, n = 12) {
    for (let i = 0; i < n; i++) {
      const color = [0x8d929c, 0xf2f2f2, 0x5d6370][i % 3], mats = fades(`feather${color}`, () => new THREE.MeshLambertMaterial({ map: feather(), color, side: THREE.DoubleSide, transparent: true, alphaTest: 0.02 }));
      const m = new THREE.Mesh(this.featherGeo, mats[0]);
      m.scale.setScalar(0.55 + Math.random() * 0.6);
      m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      m.position.copy(pos);
      this.add({
        obj: m, vel: new THREE.Vector3((Math.random() - 0.5) * 3, 1 + Math.random() * 3, (Math.random() - 0.5) * 3),
        life: 0, max: 3 + Math.random() * 2, gravity: 1.2, drag: 2.2, grow: 0, spin: 3, fade: mats, flutter: Math.random() * 6,
      });
    }
  }

  splash(pos: THREE.Vector3, color = 0xc77a1a, n = 20) {
    const mats = fades(`drop${color}`, () => new THREE.MeshStandardMaterial({ color, roughness: 0.1, transparent: true, opacity: 0.85 }));
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(this.dropGeo, mats[0]);
      m.position.copy(pos);
      this.add({
        obj: m, vel: new THREE.Vector3((Math.random() - 0.5) * 5, 2 + Math.random() * 4, (Math.random() - 0.5) * 5),
        life: 0, max: 0.9 + Math.random() * 0.5, gravity: 9.8, drag: 0.2, grow: 0, spin: 0, fade: mats,
      });
    }
  }

  /** One of everything, for getting ready beforehand. */
  samples() {
    const had = this.list, at = new THREE.Vector3(0, -500, 0);
    this.list = [];
    this.dust(at, 1, 0xffffff, 1);
    this.sparkle(at, 1);
    this.feathers(at, 1);
    this.splash(at, 0xffffff, 1);
    const out = this.list.map((p) => p.obj);
    for (const o of out) this.scene.remove(o);
    this.list = had;
    return out;
  }

  /** Cartoon dizzy stars circling above an object. */
  dizzy(target: THREE.Object3D, height = 1.9, duration = 3) {
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.SpriteMaterial({ map: star(), transparent: true, depthWrite: false });
      mat.userData.own = true;
      const s = new THREE.Sprite(mat);
      s.scale.setScalar(0.28);
      this.add({
        obj: s, vel: new THREE.Vector3(), life: 0, max: duration, gravity: 0, drag: 0, grow: 0, spin: 0, fade: false,
        follow: target, offset: new THREE.Vector3(i * (Math.PI / 2), height, 0),
      });
    }
  }

  update(dt: number) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.life += dt;
      if (p.life >= p.max) {
        this.kill(i);
        continue;
      }
      const k = p.life / p.max;
      if (p.follow) {
        const a = p.offset!.x + p.life * 4;
        p.obj.position.copy(p.follow.position).add(new THREE.Vector3(Math.cos(a) * 0.35, p.offset!.y, Math.sin(a) * 0.35));
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.vel.multiplyScalar(Math.max(0, 1 - p.drag * dt));
      if (p.flutter !== undefined) {
        p.obj.position.x += Math.sin(p.life * 5 + p.flutter) * dt * 0.8;
      }
      p.obj.position.addScaledVector(p.vel, dt);
      if (p.spin) {
        p.obj.rotation.x += p.spin * dt;
        p.obj.rotation.y += p.spin * dt * 0.7;
      }
      if (p.grow) p.obj.scale.addScalar(p.grow * dt);
      if (p.floor !== undefined && p.obj.position.y > p.floor - 0.5) p.obj.position.y = Math.max(p.obj.position.y, p.floor + p.obj.scale.y * 0.36);
      if (Array.isArray(p.fade)) (p.obj as THREE.Mesh).material = p.fade[Math.min(STAGES - 1, Math.floor(k * STAGES))];
      else if (p.fade) {
        const m: any = (p.obj as any).material;
        if (m) m.opacity = (m.userData.baseOpacity ??= m.opacity) * (1 - k);
      }
    }
  }

  clear() {
    while (this.list.length) this.kill(this.list.length - 1);
  }
}
