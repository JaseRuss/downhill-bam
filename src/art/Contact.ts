import * as THREE from 'three';
import { PLATFORM } from '../core/Platform';
import { H, theta, toRoad } from '../world/Road';
import { canvas } from './Textures';

/**
 * The soft dark patch where something meets the ground: feet, bins, the underside of a parked car.
 * Light from the sky can't get in there, and without it things in the shade seem to hover. One soft
 * square each, all drawn in one go, fading as the thing leaves the ground.
 */
interface Spot {
  /** Its body's middle and how it's turned. */
  at: THREE.Object3D;
  /** Half its size along and across, and how far its foot is below its middle. */
  hx: number; hz: number; foot: number;
  k: number;
  alive: () => boolean;
  // where it was last frame, and what was worked out for it then
  x: number; y: number; z: number; qy: number; m: THREE.Matrix4; a: number;
}
const FAR = PLATFORM.mobile ? 26 : 48, MAX = PLATFORM.mobile ? 90 : 260;
let tex: THREE.Texture | null = null;
function soft() {
  if (tex) return tex;
  const N = 64, c = canvas(N, N), g = c.getContext('2d')!, d = g.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = Math.abs((x + 0.5) / N - 0.5) * 2, v = Math.abs((y + 0.5) / N - 0.5) * 2;
    // darkest within the outline (two thirds of the way out), then a quick fade
    const r = (u ** 3 + v ** 3) ** (1 / 3), t = Math.min(1, Math.max(0, (1 - r) / 0.62)), i = (y * N + x) * 4;
    d.data[i] = d.data[i + 1] = d.data[i + 2] = 255 * t * t * (3 - 2 * t);
    d.data[i + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  return (tex = new THREE.CanvasTexture(c));
}

const _x = new THREE.Vector3(), _z = new THREE.Vector3(), _n = new THREE.Vector3();

export class Contacts {
  private list: Spot[] = [];
  private mesh: THREE.InstancedMesh;
  private dark: THREE.InstancedBufferAttribute;

  constructor(scene: THREE.Scene) {
    const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    this.dark = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('dark', this.dark);
    const mat = new THREE.ShaderMaterial({
      uniforms: { t: { value: soft() } },
      vertexShader: 'attribute float dark; varying float vK; varying vec2 vUv; void main() { vUv = uv; vK = dark; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform sampler2D t; varying float vK; varying vec2 vUv; void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, texture2D(t, vUv).r * vK); }',
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6,
    });
    this.mesh = new THREE.InstancedMesh(g, mat, MAX);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1;
    this.mesh.count = 0;
    scene.add(this.mesh);
  }

  add(at: THREE.Object3D, hx: number, hz: number, foot: number, k = 0.6, alive: () => boolean = () => true) {
    this.list.push({ at, hx, hz, foot, k, alive, x: 1e9, y: 0, z: 0, qy: 9, m: new THREE.Matrix4(), a: 0 });
  }

  private place(s: Spot) {
    const p = s.at.position, r = toRoad(p.x, p.z), y = H(r.s, r.u), q = s.at.quaternion;
    // upright and on the ground, or it has no footprint to speak of
    const up = 1 - 2 * (q.x * q.x + q.z * q.z), gap = p.y - s.foot - y;
    s.a = s.k * Math.max(0, 1 - Math.max(0, gap - 0.02) / 0.4) * Math.max(0, Math.min(1, (up - 0.8) * 6)) * (gap < -0.6 ? 0 : 1);
    if (s.a < 0.01) return;
    _x.set(1, 0, 0).applyQuaternion(q).setY(0).normalize();
    _z.set(-_x.z, 0, _x.x);
    // lie along the slope
    const e = Math.max(0.3, s.hx), f = Math.max(0.3, s.hz);
    const h = (dx: number, dz: number) => { const w = toRoad(p.x + dx, p.z + dz); return H(w.s, w.u); };
    if (s.hx < 0.5) {
      // small things, and there are a lot of them: the lie of the ground right here will do
      const th = theta(r.s), ds = (H(r.s + 0.3, r.u) - H(r.s - 0.3, r.u)) / 0.6, du = (H(r.s, r.u + 0.25) - H(r.s, r.u - 0.25)) / 0.5;
      const gx = ds * Math.sin(th) - du * Math.cos(th), gz = ds * Math.cos(th) + du * Math.sin(th);
      _x.y = Math.max(-0.3, Math.min(0.3, gx * _x.x + gz * _x.z));
      _z.y = Math.max(-0.3, Math.min(0.3, gx * _z.x + gz * _z.z));
    } else {
      _x.y = Math.max(-0.4, Math.min(0.4, (h(_x.x * e, _x.z * e) - h(-_x.x * e, -_x.z * e)) / (2 * e)));
      _z.y = Math.max(-0.4, Math.min(0.4, (h(_z.x * f, _z.z * f) - h(-_z.x * f, -_z.z * f)) / (2 * f)));
    }
    _n.crossVectors(_z, _x).normalize();
    // the patch reaches half as far again as the thing itself
    _x.multiplyScalar(s.hx + 0.16 + s.hx * 0.22);
    _z.multiplyScalar(s.hz + 0.16 + s.hz * 0.22);
    s.m.makeBasis(_x, _n, _z).setPosition(p.x, y + 0.014, p.z);
  }

  update(cam: THREE.Vector3) {
    let n = 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const s = this.list[i];
      if (!s.alive()) { this.list.splice(i, 1); continue; }
      const p = s.at.position, d = Math.hypot(p.x - cam.x, p.z - cam.z);
      if (d > FAR || n >= MAX) continue;
      if (Math.abs(p.x - s.x) + Math.abs(p.y - s.y) + Math.abs(p.z - s.z) + Math.abs(s.at.quaternion.y - s.qy) > 0.002) {
        this.place(s);
        s.x = p.x; s.y = p.y; s.z = p.z; s.qy = s.at.quaternion.y;
      }
      const a = s.a * Math.min(1, (FAR - d) / 8);
      if (a < 0.01) continue;
      this.mesh.setMatrixAt(n, s.m);
      this.dark.setX(n++, a);
    }
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.dark.needsUpdate = true;
  }
  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
    this.list.length = 0;
  }
}
