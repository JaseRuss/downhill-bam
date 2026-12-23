import * as THREE from 'three';
import { G } from '../ctx';
import { PLATFORM, QUALITY } from '../core/Platform';
import { N_LAMPS, lampUniforms } from './Lamps';
import { MOON_DIR } from './Winter';

/** The shared soft-round sprite, as GLSL: `r` runs 0 at the middle to 1 at the rim. */
const POINT = 'float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard;';

// ------------------------------------------------------------------ falling snow
/**
 * Snow, falling in a box that follows the camera. Every flake lives in the vertex shader: it wraps
 * round the box as the camera moves, sways as it falls, and lights up as it drifts past a lamp.
 */
export class Snowfall {
  private mat: THREE.ShaderMaterial;
  readonly points: THREE.Points;
  private wind = new THREE.Vector3();
  private off = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    const n = PLATFORM.mobile ? 1500 : 7000;
    const pos = new Float32Array(n * 3), k = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      pos.set([Math.random(), Math.random(), Math.random()], i * 3);
      k.set([Math.random(), Math.random()], i * 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aK', new THREE.BufferAttribute(k, 2));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uOff: { value: this.off }, uScale: { value: 600 }, uBox: { value: new THREE.Vector3(34, 20, 34) }, ...lampUniforms },
      vertexShader: /* glsl */ `
        uniform float uTime, uScale;
        uniform vec3 uCam, uOff, uBox;
        uniform vec4 uLampP[${N_LAMPS}];
        uniform vec4 uLampC[${N_LAMPS}];
        attribute vec2 aK;
        varying vec4 vC;
        void main() {
          // each flake falls at its own rate, so the box is offset per flake before it wraps
          vec3 p = position * uBox + uOff * (0.7 + 0.6 * aK.x);
          p += vec3(sin(uTime * (0.7 + aK.y) + aK.x * 40.0), 0.0, cos(uTime * (0.6 + aK.x) + aK.y * 40.0)) * 0.35;
          p = mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5;
          float edge = max(max(abs(p.x) / uBox.x, abs(p.z) / uBox.z), abs(p.y) / uBox.y) * 2.0;
          vec3 w = p + uCam;
          vec4 mv = viewMatrix * vec4(w, 1.0);
          gl_Position = projectionMatrix * mv;
          float size = 0.034 + 0.042 * aK.y * aK.y;
          float px = size * uScale / max(0.2, -mv.z);
          gl_PointSize = clamp(px, 1.5, 26.0);
          vec3 lit = vec3(0.62, 0.72, 0.95);
          for (int i = 0; i < ${N_LAMPS}; i++) {
            vec3 L = uLampP[i].xyz - w;
            float d2 = dot(L, L), k = max(0.0, 1.0 - d2 * uLampC[i].w);
            lit += uLampC[i].rgb * k * k * uLampP[i].w * 1.5 / (1.0 + d2 * 0.16);
          }
          float a = min(1.0, px / 1.5) * smoothstep(1.0, 0.8, edge) * smoothstep(0.4, 1.4, -mv.z);
          // flakes right by the lens are out of focus
          vC = vec4(lit, a * mix(0.9, 0.35, smoothstep(8.0, 26.0, px)));
        }`,
      fragmentShader: /* glsl */ `
        varying vec4 vC;
        void main() {
          ${POINT}
          gl_FragColor = vec4(vC.rgb, vC.a * smoothstep(1.0, 0.35, r));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 8;
    scene.add(this.points);
  }

  update(dt: number, camera: THREE.PerspectiveCamera, pixels: number) {
    const u = this.mat.uniforms, t = (u.uTime.value += dt);
    // gusts
    this.wind.set(0.9 * Math.sin(t * 0.13) + 0.5 * Math.sin(t * 0.41), -1.25, 0.7 * Math.sin(t * 0.17 + 2));
    this.off.addScaledVector(this.wind, dt);
    u.uCam.value.copy(camera.position);
    u.uScale.value = pixels / (2 * Math.tan((camera.fov * Math.PI) / 360));
  }
}

// ------------------------------------------------------------------ chimney smoke
let chimneys: THREE.Vector3[] = [];
export const resetSmoke = () => (chimneys = []);
/** Somebody's got a fire on. `p` = the top of the cans. */
export const smokes = (p: THREE.Vector3) => chimneys.push(p.clone());

export class Smoke {
  private mat: THREE.ShaderMaterial | null = null;
  constructor(scene: THREE.Scene) {
    const per = PLATFORM.mobile ? 5 : 11, n = chimneys.length * per;
    if (!n) return;
    const pos = new Float32Array(n * 3), k = new Float32Array(n * 2);
    chimneys.forEach((c, i) => {
      for (let j = 0; j < per; j++) {
        c.toArray(pos, (i * per + j) * 3);
        k.set([(j + Math.random() * 0.4) / per, Math.random()], (i * per + j) * 2);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aK', new THREE.BufferAttribute(k, 2));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: { value: 0 }, uScale: { value: 600 }, uFog: { value: 0.005 }, uMoon: { value: MOON_DIR } },
      vertexShader: /* glsl */ `
        uniform float uTime, uScale, uFog;
        attribute vec2 aK;
        varying float vA;
        void main() {
          float t = fract(aK.x + uTime * 0.075);
          vec3 p = position;
          p.y += t * 6.5;
          p.xz += vec2(0.9, 0.35) * t * t * 5.0 + vec2(sin(t * 9.0 + aK.y * 6.0), cos(t * 7.0 + aK.y * 6.0)) * 0.3 * t;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = min(220.0, (0.5 + 2.4 * t) * uScale / max(1.0, -mv.z));
          float f = uFog * -mv.z;
          vA = smoothstep(0.0, 0.08, t) * (1.0 - t) * (1.0 - t) * 0.34 * exp(-f * f);
        }`,
      fragmentShader: /* glsl */ `
        varying float vA;
        void main() {
          ${POINT}
          gl_FragColor = vec4(0.34, 0.37, 0.50, vA * (1.0 - r) * (1.0 - r * r));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const p = new THREE.Points(g, this.mat);
    p.frustumCulled = false;
    p.renderOrder = 4;
    scene.add(p);
  }
  update(dt: number, camera: THREE.PerspectiveCamera, pixels: number, fog: number) {
    if (!this.mat) return;
    const u = this.mat.uniforms;
    u.uTime.value += dt;
    u.uFog.value = fog;
    u.uScale.value = pixels / (2 * Math.tan((camera.fov * Math.PI) / 360));
  }
}

// ------------------------------------------------------------------ tracks in the snow
const TRACK_N = QUALITY.detail >= 1 ? 360 : 140;
/** Two ruts behind the vehicle, laid on the street as it rolls and trodden out at the far end. */
export class Tracks {
  private pos = new Float32Array(TRACK_N * 2 * 2 * 3);
  private alpha = new Float32Array(TRACK_N * 2 * 2);
  private geo = new THREE.BufferGeometry();
  /** Each wheel keeps its own place: they don't always step on the same frame. */
  private head = [0, 0];
  private last: THREE.Vector3[] = [new THREE.Vector3(1e9, 0, 0), new THREE.Vector3(1e9, 0, 0)];
  private side = new THREE.Vector3();
  private p = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('aA', new THREE.BufferAttribute(this.alpha, 1));
    const idx: number[] = [];
    for (let k = 0; k < 2; k++) for (let i = 0; i < TRACK_N; i++) {
      const a = (k * TRACK_N + i) * 2, b = (k * TRACK_N + ((i + 1) % TRACK_N)) * 2;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    this.geo.setIndex(idx);
    const m = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -30, side: THREE.DoubleSide,
      vertexShader: 'attribute float aA; varying float vA; void main(){ vA = aA; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying float vA; void main(){ gl_FragColor = vec4(0.0, 0.0, 0.01, vA); }',
    }));
    m.frustumCulled = false;
    m.renderOrder = 1;
    scene.add(m);
  }

  update() {
    const t = G.trolley;
    if (!t || t.ejected || !t.launched) return;
    const v = t.body.linvel();
    const sp = Math.hypot(v.x, v.z);
    if (sp < 0.5) return;
    this.side.set(-v.z / sp, 0, v.x / sp);
    const rear = t.wheels.slice(-2);
    let moved = false;
    rear.forEach((w, k) => {
      w.getWorldPosition(this.p);
      if (this.last[k].distanceToSquared(this.p) < 0.16) return;
      const jump = this.last[k].distanceToSquared(this.p) > 9;
      this.last[k].copy(this.p);
      const y = G.terrain.heightAt(this.p.x, this.p.z) + 0.03;
      const on = !jump && t.grounded && this.p.y - y < 0.5;
      const i = (k * TRACK_N + this.head[k]) * 2;
      for (const [j, s] of [[0, -0.055], [1, 0.055]]) {
        this.pos.set([this.p.x + this.side.x * s, y, this.p.z + this.side.z * s], (i + j) * 3);
        this.alpha[i + j] = on ? 0.34 : 0;
      }
      // the slot after the newest joins the newest to the oldest: keep it invisible
      this.head[k] = (this.head[k] + 1) % TRACK_N;
      const n = (k * TRACK_N + this.head[k]) * 2;
      this.alpha[n] = this.alpha[n + 1] = 0;
      this.pos.copyWithin(n * 3, i * 3, i * 3 + 6);
      moved = true;
    });
    if (moved) {
      this.geo.attributes.position.needsUpdate = true;
      this.geo.attributes.aA.needsUpdate = true;
    }
  }
}

// ------------------------------------------------------------------ fireworks
const SPARKS = PLATFORM.mobile ? 900 : 2600;
/** Rockets over the finish. All points, moved on the graphics card from where and when they burst. */
export class Fireworks {
  private o = new Float32Array(SPARKS * 4); // origin, birth time
  private v = new Float32Array(SPARKS * 4); // velocity, life
  private c = new Float32Array(SPARKS * 4); // colour, size
  private at = 0;
  private geo = new THREE.BufferGeometry();
  private mat: THREE.ShaderMaterial;
  private t = 0;
  private queue: { t: number; p: THREE.Vector3; kind: number }[] = [];

  constructor(scene: THREE.Scene) {
    this.o.fill(-99);
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3));
    this.geo.setAttribute('aO', new THREE.BufferAttribute(this.o, 4));
    this.geo.setAttribute('aV', new THREE.BufferAttribute(this.v, 4));
    this.geo.setAttribute('aC', new THREE.BufferAttribute(this.c, 4));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uScale: { value: 600 } },
      vertexShader: /* glsl */ `
        uniform float uTime, uScale;
        attribute vec4 aO, aV, aC;
        varying vec3 vC;
        void main() {
          float t = uTime - aO.w, k = t / aV.w;
          if (k < 0.0 || k > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
          // fast out, dragged to a stop, then drifting down
          float drag = 1.9;
          vec3 p = aO.xyz + aV.xyz * (1.0 - exp(-drag * t)) / drag - vec3(0.0, 1.1 * t * t, 0.0);
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float tw = k > 0.55 ? 0.35 + 0.65 * step(0.5, fract(t * 11.0 + aV.x * 3.1)) : 1.0;
          gl_PointSize = clamp(aC.w * uScale / max(1.0, -mv.z), 2.0, 40.0);
          vC = mix(aC.rgb, vec3(1.0, 0.95, 0.85), exp(-t * 5.0)) * (1.0 - k) * tw * 2.2;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vC;
        void main() {
          ${POINT}
          gl_FragColor = vec4(vC * (pow(1.0 - r, 2.0) * 1.2 + smoothstep(0.4, 0.0, r) * 1.6), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const p = new THREE.Points(this.geo, this.mat);
    p.frustumCulled = false;
    p.renderOrder = 6;
    scene.add(p);
  }

  private spark(p: THREE.Vector3, vx: number, vy: number, vz: number, life: number, c: THREE.Color, size: number, delay = 0) {
    const i = this.at;
    this.at = (this.at + 1) % SPARKS;
    this.o.set([p.x, p.y, p.z, this.t + delay], i * 4);
    this.v.set([vx, vy, vz, life], i * 4);
    this.c.set([c.r, c.g, c.b, size], i * 4);
  }

  burst(p: THREE.Vector3, kind = Math.floor(Math.random() * 4)) {
    const HUES = [0xff3a2a, 0x3dff6a, 0xffc040, 0x5a9bff, 0xff5ad0, 0xf4f6ff];
    const a = new THREE.Color(HUES[Math.floor(Math.random() * 6)]), b = new THREE.Color(HUES[Math.floor(Math.random() * 6)]);
    const n = PLATFORM.mobile ? 90 : 190, V = 26 + Math.random() * 10;
    for (let i = 0; i < n; i++) {
      // evenly over a sphere
      const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), th = i * 2.39996;
      let x = Math.cos(th) * r, z = Math.sin(th) * r, yy = y, v = V * (0.92 + Math.random() * 0.16), c = a;
      if (kind === 1) {
        // a ring round a ball
        if (i % 3 === 0) {
          const an = (i / n) * Math.PI * 2 * 3;
          x = Math.cos(an) * 1.25;
          z = Math.sin(an) * 1.25;
          yy = 0.25 * Math.sin(an + 1);
          c = b;
        } else v *= 0.6;
      } else if (kind === 2) {
        v *= i % 2 ? 1 : 0.55;
        c = i % 2 ? a : b;
      }
      this.spark(p, x * v, yy * v, z * v, (kind === 3 ? 3.4 : 2) + Math.random() * 0.8, kind === 3 ? HOLD : c, 0.85);
    }
    this.dirty();
    G.sfx.firework(1);
  }

  /** A display over (roughly) `at`, `n` rockets, for the next `dur` seconds. */
  show(at: THREE.Vector3, n = 12, dur = 6, wide = 70) {
    for (let i = 0; i < n; i++) {
      this.queue.push({ t: this.t + (i / n) * dur + Math.random() * 0.3, p: at.clone().add(new THREE.Vector3((Math.random() - 0.5) * wide, 30 + Math.random() * 24, (Math.random() - 0.5) * wide)), kind: Math.floor(Math.random() * 4) });
    }
  }

  private dirty() {
    for (const k of ['aO', 'aV', 'aC']) (this.geo.attributes[k] as THREE.BufferAttribute).needsUpdate = true;
  }

  update(dt: number, camera: THREE.PerspectiveCamera, pixels: number) {
    this.t += dt;
    this.mat.uniforms.uTime.value = this.t;
    this.mat.uniforms.uScale.value = pixels / (2 * Math.tan((camera.fov * Math.PI) / 360));
    for (let i = this.queue.length - 1; i >= 0; i--) {
      if (this.queue[i].t > this.t) continue;
      this.burst(this.queue[i].p, this.queue[i].kind);
      this.queue.splice(i, 1);
    }
  }
}
const HOLD = new THREE.Color(0xffb84a);
