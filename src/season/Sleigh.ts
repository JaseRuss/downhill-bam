import * as THREE from 'three';
import { G } from '../ctx';
import { M, color } from '../art/Materials';
import { ball, cyl, extrude, loft, model, Parts, pipe, q, rbox, V3 } from '../art/Model';
import { FESTIVE, Bulb, bulbPoints } from './Bulbs';
import { presentModel } from './Decor';
import { dry } from './Winter';

/**
 * Himself, on his rounds. Every so often the sleigh crosses the sky ahead of you: eight reindeer in
 * pairs at a flying gallop, Rudolph out in front with his nose lit, and stardust off the runners.
 */
const HALF = Math.PI / 2;

/** One reindeer facing +X, hooves at y = 0, with legs that swing from the hip. */
function reindeer(rudolph: boolean) {
  const g = new THREE.Group();
  g.add(model('reindeer', () => {
    const p = new Parts();
    const coat = color(0x8a5a34, 0.9), pale = color(0xd9c4a4, 0.95), dark = color(0x3a2415, 0.9), red = color(0xc4161c, 0.6), horn = color(0xd8c49a, 0.7);
    p.add(loft([{ t: -0.62, w: 0.1, d: 0.12 }, { t: -0.5, w: 0.2, d: 0.23 }, { t: -0.15, w: 0.22, d: [0.22, 0.26] }, { t: 0.3, w: 0.23, d: [0.24, 0.3] }, { t: 0.55, w: 0.16, d: [0.24, 0.2] }], { axis: 'x', seg: q(12, 7), sub: 1, cap: 'round' }), coat, [0, 1.08, 0]);
    p.add(pipe([[0.42, 1.16, 0], [0.66, 1.42, 0], [0.8, 1.68, 0]], [0.19, 0.13, 0.11], { seg: q(9, 6), curve: true, steps: 3 }), pale);
    p.add(loft([{ t: -0.12, w: 0.09 }, { t: 0.04, w: 0.11, d: 0.12 }, { t: 0.24, w: 0.065 }, { t: 0.34, w: 0.055 }], { axis: 'x', seg: q(10, 6), sub: 1, cap: 'round' }), coat, [0.82, 1.73, 0], [0, 0, -0.32]);
    p.add(ball(0.08, 8, 1, 1.3, 1), pale, [-0.68, 1.18, 0]);
    for (const z of [-1, 1]) {
      p.add(ball(0.02, 6), dark, [0.93, 1.77, z * 0.085]);
      p.add(cyl(0.005, 0.045, 0.17, 5), coat, [0.72, 1.85, z * 0.13], [z * 1.1, 0, 0.3]);
      // antlers
      p.add(pipe([[0.76, 1.83, z * 0.05], [0.62, 2.1, z * 0.2], [0.68, 2.38, z * 0.3], [0.82, 2.55, z * 0.3]], [0.024, 0.02, 0.016, 0.008], { seg: 5, curve: true, steps: 2 }), horn);
      for (const [x, y, zz, dx, dy] of [[0.65, 2.04, 0.17, 0.2, 0.14], [0.63, 2.2, 0.25, 0.2, 0.16], [0.7, 2.4, 0.3, -0.14, 0.15]]) p.add(pipe([[x, y, z * zz], [x + dx, y + dy, z * (zz + 0.04)]], [0.016, 0.006], { seg: 4 }), horn);
    }
    // harness, with bells on
    p.add(pipe(Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * 6.283; return [0.36 + Math.sin(a) * 0.03, 1.07 + Math.cos(a) * 0.29, Math.sin(a) * 0.25] as V3; }), 0.03, { seg: 4 }), red);
    for (let i = 0; i < 5; i++) p.add(ball(0.03, 6), M.gold(), [0.38, 1.07 + Math.cos(2 + i * 0.57) * 0.33, Math.sin(2 + i * 0.57) * 0.29]);
    return p.build();
  }));
  const leg = () => model('reindeerleg', () => {
    const p = new Parts();
    p.add(pipe([[0, 0, 0], [0.04, -0.42, 0], [-0.02, -0.92, 0]], [0.085, 0.045, 0.032], { seg: 6 }), color(0x7a4e2c, 0.9));
    p.add(cyl(0.04, 0.05, 0.08, 6), color(0x1a1411, 0.7), [-0.02, -0.95, 0]);
    return p.build();
  });
  const legs = [[0.36, -0.12], [0.36, 0.12], [-0.45, -0.12], [-0.45, 0.12]].map(([x, z]) => {
    const l = leg();
    l.position.set(x, 0.98, z);
    g.add(l);
    return l;
  });
  const nose = new THREE.Mesh(new THREE.SphereGeometry(rudolph ? 0.07 : 0.035, 8, 6), rudolph ? M.emissive(0xff2010, 5) : color(0x1a1411, 0.5));
  nose.position.set(1.14, 1.63, 0);
  g.add(nose);
  if (rudolph) {
    const glow = bulbPoints([{ p: nose.position.clone(), hex: 0xff3018, size: 2.2, speed: 0.6, phase: 0 }]);
    glow.frustumCulled = false;
    g.add(glow);
  }
  return { g, legs };
}

function sleighBody() {
  return model('sleigh', () => {
    const p = new Parts();
    const red = color(0xb0121a, 0.3), gold = M.gold(), dark = color(0x4a0c10, 0.6), fur = color(0xf4f4f0, 0.95), suit = color(0xc4161c, 0.8), skin = color(0xf1c7a5, 0.7), blk = color(0x161616, 0.5);
    const outline: [number, number][] = [[-1.2, 0.35], [1.0, 0.35], [1.45, 0.6], [1.6, 1.15], [1.42, 1.3], [1.25, 0.95], [0.75, 0.8], [0.1, 0.78], [-0.3, 1.05], [-0.8, 1.55], [-1.35, 1.7], [-1.5, 1.45], [-1.38, 0.8]];
    for (const z of [-0.55, 0.55]) {
      p.add(extrude(outline, 0.07, 0.02), red, [0, 0, z]);
      p.add(pipe(outline.slice(3, 12).map(([x, y]) => [x, y + 0.02, z] as V3), 0.035, { seg: 6 }), gold);
      p.add(pipe([[-1.6, 0.06, z], [1.4, 0.06, z], [1.85, 0.25, z], [1.95, 0.6, z], [1.75, 0.78, z], [1.6, 0.66, z]], 0.035, { seg: 6, curve: true, steps: 5 }), gold);
      for (const x of [-0.9, 0.7]) p.add(pipe([[x, 0.06, z], [x + 0.08, 0.36, z]], 0.028, { seg: 5 }), gold);
    }
    p.add(rbox(2.4, 0.06, 1.1, 0.02), dark, [-0.05, 0.38, 0]);
    p.add(rbox(0.07, 1.1, 1.1, 0.02), red, [-1.3, 1.05, 0], [0, 0, 0.18]);
    p.add(rbox(0.6, 0.35, 1.05, 0.08), dark, [0.05, 0.62, 0]);
    // the man himself
    p.add(loft([{ t: 0.7, w: 0.33, d: [0.4, 0.3] }, { t: 1.0, w: 0.36, d: [0.44, 0.32] }, { t: 1.35, w: 0.26, d: 0.24 }, { t: 1.48, w: 0.12 }], { seg: q(14, 8), sub: 1, cap: 'round' }), suit, [0.05, 0, 0]);
    p.add(cyl(0.4, 0.4, 0.09, q(14, 8), true), blk, [0.08, 0.92, 0]);
    p.add(rbox(0.03, 0.1, 0.13, 0.01), gold, [0.48, 0.92, 0]);
    p.add(ball(0.16, q(12, 7)), skin, [0.1, 1.64, 0]);
    p.add(loft([{ t: 1.2, w: 0.03 }, { t: 1.36, w: 0.13, d: 0.09 }, { t: 1.55, w: 0.16, d: 0.1 }, { t: 1.62, w: 0.13, d: 0.06 }], { seg: q(10, 6), sub: 1, cap: 'round' }), fur, [0.2, 0, 0]);
    p.add(pipe([[0.08, 1.74, 0], [0.0, 1.95, 0], [-0.16, 2.0, 0], [-0.26, 1.86, 0]], [0.17, 0.12, 0.07, 0.03], { seg: 8, curve: true, steps: 3 }), suit);
    p.add(cyl(0.18, 0.18, 0.07, q(12, 7)), fur, [0.09, 1.75, 0], [0, 0, 0.12]);
    p.add(ball(0.06, 7), fur, [-0.28, 1.83, 0]);
    for (const z of [-1, 1]) {
      p.add(pipe([[0.05, 1.36, z * 0.26], [0.32, 1.12, z * 0.32], [0.62, 1.2, z * 0.16]], [0.1, 0.085, 0.07], { seg: 7 }), suit);
      p.add(cyl(0.085, 0.085, 0.07, 8), fur, [0.57, 1.19, z * 0.18], [0, z * 0.4, HALF]);
      p.add(ball(0.07, 7), blk, [0.67, 1.21, z * 0.14]);
    }
    // the sack
    p.add(loft([{ t: 0.42, w: 0.4 }, { t: 0.9, w: 0.5 }, { t: 1.45, w: 0.36 }, { t: 1.75, w: 0.16 }, { t: 1.88, w: 0.24 }], { seg: q(14, 8), sub: 1, cap: 'round' }), color(0x6b4a2a, 0.95), [-0.75, 0, 0]);
    p.add(cyl(0.18, 0.18, 0.06, 10), gold, [-0.75, 1.74, 0]);
    return p.build();
  });
}

export class Sleigh {
  private g = new THREE.Group();
  private deer: ReturnType<typeof reindeer>[] = [];
  private t = 0;
  private wait = 7;
  private from = new THREE.Vector3();
  private to = new THREE.Vector3();
  private dur = 1;
  private trail: THREE.Points;
  private trailPos: Float32Array;
  private trailAt = 0;
  private trailAge: Float32Array;
  private tm: THREE.ShaderMaterial;
  private jingleT = 0;

  constructor(scene: THREE.Scene) {
    dry(() => {
      const s = sleighBody();
      this.g.add(s);
      [[-0.9, 1.75, 0.3], [-0.5, 1.6, -0.32], [-1.0, 1.45, -0.3]].forEach(([x, y, z], i) => {
        const b = presentModel(i, [0.17, 0.15, 0.17]);
        b.position.set(x, y, z);
        b.rotation.set(0.2 * i, i, 0.15);
        this.g.add(b);
      });
      for (let i = 0; i < 9; i++) {
        const d = i === 8 ? reindeer(true) : reindeer(false);
        const row = Math.floor(i / 2);
        d.g.position.set(3.4 + row * 2.1, -0.1, i === 8 ? 0 : i % 2 ? 0.55 : -0.55);
        this.g.add(d.g);
        this.deer.push(d);
      }
      const reins = new Parts();
      for (const z of [-0.26, 0.26]) reins.add(pipe([[0.65, 1.2, z * 0.5], [3.2, 1.25, z], [11.2, 1.25, z * 0.9]], 0.018, { seg: 4 }), color(0x5a1014, 0.6));
      this.g.add(reins.build());
    });
    const lights: Bulb[] = [];
    for (const z of [-0.6, 0.6]) for (let i = 0; i < 16; i++) lights.push({ p: new THREE.Vector3(-1.3 + i * 0.18, 0.55 + Math.sin(i * 0.8) * 0.06, z), hex: FESTIVE[i % 5], size: 0.35, speed: 0.8, phase: i * 0.2 });
    this.g.add(bulbPoints(lights));
    this.g.scale.setScalar(1.7);
    this.g.visible = false;
    this.g.traverse((o) => (o.frustumCulled = false));
    scene.add(this.g);

    const n = 320;
    this.trailPos = new Float32Array(n * 3).fill(-9999);
    this.trailAge = new Float32Array(n).fill(-99);
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(this.trailPos, 3));
    tg.setAttribute('aT', new THREE.BufferAttribute(this.trailAge, 1));
    this.tm = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 } },
      vertexShader: `uniform float uT; attribute float aT; varying float vK;
        void main(){ float a = uT - aT; vK = clamp(1.0 - a / 3.2, 0.0, 1.0); vec3 p = position; p.y -= a * a * 0.5;
        vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = vK <= 0.0 ? 0.0 : clamp(520.0 / -mv.z, 1.5, 9.0) * (0.5 + 0.5 * fract(aT * 77.7)); vK *= 0.5 + 0.5 * sin(uT * 17.0 + aT * 91.0); }`,
      fragmentShader: `varying float vK; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard;
        gl_FragColor = vec4(vec3(1.0, 0.86, 0.5) * vK * (1.0 - r) * 1.6, 1.0); }`,
    });
    this.trail = new THREE.Points(tg, this.tm);
    this.trail.frustumCulled = false;
    scene.add(this.trail);
  }

  /** Cross the view from one side to the other, well ahead of the camera. */
  fly(camera: THREE.Camera) {
    const f = camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize(), r = new THREE.Vector3(-f.z, 0, f.x);
    const side = Math.random() < 0.5 ? -1 : 1;
    // it has to clear the rooftops from down in the street, so: high, and across the gap ahead
    const c = camera.position.clone().addScaledVector(f, 105);
    this.from.copy(c).addScaledVector(r, -side * 115).setY(camera.position.y + 37);
    this.to.copy(c).addScaledVector(r, side * 115).addScaledVector(f, 40).setY(camera.position.y + 55);
    this.dur = 11;
    this.t = 0;
    this.g.visible = true;
  }

  private p = new THREE.Vector3();
  private p2 = new THREE.Vector3();
  private path(t: number, out: THREE.Vector3) {
    out.lerpVectors(this.from, this.to, t);
    out.y += Math.sin(t * Math.PI * 3) * 3.5 + Math.sin(t * Math.PI) * 6;
    return out;
  }

  update(dt: number, camera: THREE.Camera) {
    this.tm.uniforms.uT.value += dt;
    if (!this.g.visible) {
      this.wait -= dt;
      if (this.wait <= 0) this.fly(camera);
      return;
    }
    this.t += dt / this.dur;
    if (this.t >= 1) {
      this.g.visible = false;
      this.wait = 24 + Math.random() * 22;
      return;
    }
    this.path(this.t, this.p);
    this.path(this.t + 0.01, this.p2);
    this.g.position.copy(this.p);
    const d = this.p2.sub(this.p);
    this.g.rotation.set(0, Math.atan2(-d.z, d.x), 0);
    this.g.rotateZ(Math.atan2(d.y, Math.hypot(d.x, d.z)));
    const T = this.tm.uniforms.uT.value;
    this.deer.forEach(({ g, legs }, i) => {
      const a = T * 9 - Math.floor(i / 2) * 0.9;
      g.position.y = -0.1 + Math.sin(a) * 0.12;
      g.rotation.z = Math.cos(a) * 0.08;
      legs[0].rotation.z = 0.35 + Math.sin(a) * 0.75;
      legs[1].rotation.z = 0.35 + Math.sin(a - 0.5) * 0.75;
      legs[2].rotation.z = -0.35 + Math.sin(a + 2.4) * 0.75;
      legs[3].rotation.z = -0.35 + Math.sin(a + 1.9) * 0.75;
    });
    for (let k = 0; k < 2; k++) {
      this.trailPos.set([this.p.x + (Math.random() - 0.5) * 2, this.p.y + Math.random() * 0.8, this.p.z + (Math.random() - 0.5) * 2], this.trailAt * 3);
      this.trailAge[this.trailAt] = T + Math.random() * 0.01;
      this.trailAt = (this.trailAt + 1) % this.trailAge.length;
    }
    this.trail.geometry.attributes.position.needsUpdate = true;
    this.trail.geometry.attributes.aT.needsUpdate = true;
    this.jingleT -= dt;
    if (this.jingleT <= 0) {
      this.jingleT = 0.36;
      G.sfx.sleighBells(0.05 * Math.sin(this.t * Math.PI));
    }
  }
}
