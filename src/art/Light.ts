import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { XMAS } from '../season/Season';
import { SKY_DATA } from './skydata';
import { HeightMap } from './Sight';
import { SUN_DIR, SUN_LIGHT, lightUniforms } from './Shade';

/**
 * Works out the light of a course once it's built: draws the whole town from straight above as a map
 * of heights, then, on the graphics card,
 *
 *  - sweeps that map along the sun's direction, for how high the shadow reaches at every spot;
 *  - looks round the horizon from every spot at street level: how much sky there is, which way it
 *    lies, and how much sunshine and lamplight comes back off the walls and the paving.
 *
 * Shade.ts reads both. It takes a fraction of a second and costs nothing after that.
 */
const LAYER = 7;

const V = /* glsl */ `out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const pass = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string) =>
  new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, vertexShader: V, fragmentShader: `precision highp sampler2D; in vec2 vUv; ${fragmentShader}`, depthTest: false, depthWrite: false, toneMapped: false });

/** Draws things from above: `what` goes in the picture, the tallest thing wins. */
const plan = (what: string, attr = '') =>
  new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    toneMapped: false,
    uniforms: { uBox: { value: new THREE.Vector4() } },
    vertexShader: /* glsl */ `
      uniform vec4 uBox;
      ${attr}
      varying vec4 vOut;
      void main() {
        vec4 p = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
        #endif
        p = modelMatrix * p;
        vOut = ${what};
        gl_Position = vec4((p.xz - uBox.xy) * uBox.zw * 2.0 - 1.0, 1.0 - (p.y + 100.0) / 300.0, 1.0);
      }`,
    fragmentShader: 'varying vec4 vOut; void main() { gl_FragColor = vOut; }',
  });

export interface LightSpec {
  /** Everything that throws a shadow and stays put. */
  town: THREE.Object3D[];
  /** The ground alone. */
  ground: THREE.Object3D[];
  /** The area to cover: x0, z0, x1, z1. */
  box: [number, number, number, number];
}

export class TownLight {
  private made: THREE.WebGLRenderTarget[] = [];

  constructor(private renderer: THREE.WebGLRenderer) {}

  dispose() {
    for (const t of this.made) t.dispose();
    this.made = [];
  }

  /** How high the town stands at any spot, to the nearest metre and a bit: read back so things can be kept out of its way. */
  survey(scene: THREE.Scene, town: THREE.Object3D[], box: LightSpec['box'], cell = 1.25) {
    const r = this.renderer, [x0, z0, x1, z1] = box, w = Math.ceil((x1 - x0) / cell), h = Math.ceil((z1 - z0) / cell);
    const t = new THREE.WebGLRenderTarget(w, h, { magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter });
    const was = { rt: r.getRenderTarget(), override: scene.overrideMaterial, bg: scene.background, auto: r.shadowMap.autoUpdate, tone: r.toneMapping, c: r.getClearColor(new THREE.Color()), a: r.getClearAlpha() };
    const mat = plan('vec4(floor((p.y + 100.0) * 100.0 / 256.0) / 255.0, mod(floor((p.y + 100.0) * 100.0), 256.0) / 255.0, 0.0, 1.0)');
    mat.uniforms.uBox.value = new THREE.Vector4(x0, z0, 1 / (x1 - x0), 1 / (z1 - z0));
    const cam = new THREE.OrthographicCamera(-9000, 9000, 9000, -9000, -9000, 9000), on: THREE.Object3D[] = [];
    cam.layers.set(LAYER);
    for (const root of town) root.traverse((m) => { if ((m as THREE.Mesh).isMesh) { m.layers.enable(LAYER); on.push(m); } });
    r.shadowMap.autoUpdate = false;
    r.toneMapping = THREE.NoToneMapping;
    r.setClearColor(0x000000, 0);
    scene.background = null;
    scene.overrideMaterial = mat;
    r.setRenderTarget(t);
    r.clear();
    r.render(scene, cam);
    const px = new Uint8Array(w * h * 4);
    r.readRenderTargetPixels(t, 0, 0, w, h, px);
    for (const m of on) m.layers.disable(LAYER);
    scene.overrideMaterial = was.override;
    scene.background = was.bg;
    r.setRenderTarget(was.rt);
    r.shadowMap.autoUpdate = was.auto;
    r.toneMapping = was.tone;
    r.setClearColor(was.c, was.a);
    t.dispose();
    mat.dispose();
    /** The tallest thing within `wide` metres, or -Infinity. */
    const top = (x: number, z: number, wide = 0) => {
      const n = Math.ceil(wide / cell), i0 = Math.floor((x - x0) / cell), j0 = Math.floor((z - z0) / cell);
      let top = -Infinity;
      for (let j = Math.max(0, j0 - n); j <= Math.min(h - 1, j0 + n); j++) for (let i = Math.max(0, i0 - n); i <= Math.min(w - 1, i0 + n); i++) {
        const k = (j * w + i) * 4;
        if (px[k + 3]) top = Math.max(top, (px[k] * 256 + px[k + 1]) / 100 - 100);
      }
      return top;
    };
    /** The whole map. */
    top.map = (): HeightMap => {
      const y = new Float32Array(w * h);
      for (let k = 0; k < y.length; k++) y[k] = px[k * 4 + 3] ? (px[k * 4] * 256 + px[k * 4 + 1]) / 100 - 100 : -1e9;
      return { x0, z0, w, h, cell, y };
    };
    return top;
  }

  bake(scene: THREE.Scene, o: LightSpec, fine: boolean) {
    const r = this.renderer;
    if (!r.extensions.has('EXT_color_buffer_float') && !r.extensions.has('EXT_color_buffer_half_float')) return false;
    this.dispose();
    const [x0, z0, x1, z1] = o.box, sx = x1 - x0, sz = z1 - z0;
    const cell = Math.max(fine ? 0.5 : 1, Math.max(sx, sz) / (fine ? 2048 : 1024));
    const w = Math.ceil(sx / cell), h = Math.ceil(sz / cell);
    const gw = Math.ceil(sx / (fine ? 2 : 3)), gh = Math.ceil(sz / (fine ? 2 : 3));
    const box = new THREE.Vector4(x0, z0, 1 / sx, 1 / sz);
    const mk = (W: number, H: number, format: THREE.PixelFormat, keep = false, count = 1, depthBuffer = false) => {
      const t = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, format, depthBuffer, count, generateMipmaps: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter });
      if (keep) this.made.push(t);
      return t;
    };

    const was = { rt: r.getRenderTarget(), override: scene.overrideMaterial, bg: scene.background, env: scene.environment, auto: r.shadowMap.autoUpdate, tone: r.toneMapping, c: r.getClearColor(new THREE.Color()), a: r.getClearAlpha() };
    r.shadowMap.autoUpdate = false;
    r.toneMapping = THREE.NoToneMapping;
    r.setClearColor(0x000000, 0);
    scene.background = null;
    const cam = new THREE.OrthographicCamera(-9000, 9000, 9000, -9000, -9000, 9000);
    cam.layers.set(LAYER);
    /** Draw only these, from above. */
    const above = (list: THREE.Object3D[], mat: THREE.ShaderMaterial, W: number, H: number, format: THREE.PixelFormat) => {
      const t = mk(W, H, format, false, 1, true);
      const on: THREE.Object3D[] = [];
      for (const root of list) root.traverse((m) => { if ((m as THREE.Mesh).isMesh) { m.layers.enable(LAYER); on.push(m); } });
      mat.uniforms.uBox.value = box;
      scene.overrideMaterial = mat;
      r.setRenderTarget(t);
      r.clear();
      r.render(scene, cam);
      for (const m of on) m.layers.disable(LAYER);
      return t;
    };
    const heightMat = plan('vec4(p.y, 0.0, 0.0, 1.0)');
    const all = above([...o.town, ...o.ground], heightMat, w, h, THREE.RedFormat);
    const gnd = above(o.ground, heightMat, gw, gh, THREE.RedFormat);
    const lamps = XMAS ? above(o.ground.filter((m) => (m as THREE.Mesh).geometry?.getAttribute('glow')), plan('vec4(glow, 1.0)', 'attribute vec3 glow;'), gw, gh, THREE.RGBAFormat) : null;
    scene.overrideMaterial = was.override;
    scene.background = was.bg;

    const quad = new FullScreenQuad();
    const draw = (m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget) => {
      quad.material = m;
      r.setRenderTarget(t);
      quad.render(r);
    };

    // ---- the sun: each pass reaches twice as far as the last
    const flat = Math.hypot(SUN_DIR.x, SUN_DIR.z), tan = SUN_DIR.y / flat;
    const step = new THREE.Vector2(SUN_DIR.x / flat / sx, SUN_DIR.z / flat / sz);
    const first = pass({ tH: { value: all.texture }, uD: { value: step.clone().multiplyScalar(cell * 1.5) }, uDrop: { value: cell * 1.5 * tan }, uFar: { value: cell * 1.5 } }, /* glsl */ `
      uniform sampler2D tH; uniform vec2 uD; uniform float uDrop, uFar; out vec4 o;
      void main() { o = vec4(texture(tH, vUv + uD).r - uDrop, uFar, 0.0, 1.0); }`);
    const sweep = pass({ tS: { value: null }, uD: { value: new THREE.Vector2() }, uDrop: { value: 0 }, uFar: { value: 0 } }, /* glsl */ `
      uniform sampler2D tS; uniform vec2 uD; uniform float uDrop, uFar; out vec4 o;
      void main() {
        vec2 a = texture(tS, vUv).rg, q = vUv + uD, b = texture(tS, q).rg + vec2(-uDrop, uFar);
        if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) b.r = -999.0;
        o = vec4(b.r > a.r ? b : a, 0.0, 1.0);
      }`);
    let s0 = mk(w, h, THREE.RGFormat), s1 = mk(w, h, THREE.RGFormat);
    draw(first, s0);
    for (let k = 1; k * cell < 260; k *= 2) {
      sweep.uniforms.tS.value = s0.texture;
      (sweep.uniforms.uD.value as THREE.Vector2).copy(step).multiplyScalar(cell * k);
      sweep.uniforms.uDrop.value = cell * k * tan;
      sweep.uniforms.uFar.value = cell * k;
      draw(sweep, s1);
      [s0, s1] = [s1, s0];
    }
    // the further off whatever casts it, the softer the edge
    const soft = mk(w, h, THREE.RGFormat, true);
    draw(pass({ tS: { value: s0.texture } }, 'uniform sampler2D tS; out vec4 o; void main() { vec2 s = texture(tS, vUv).rg; o = vec4(s.r, s.g * 0.013, 0.0, 1.0); }'), soft);

    // ---- the sky, and what comes back off the street
    const up = SKY_DATA[XMAS ? 'dusk' : 'day'].up;
    const sun = SUN_LIGHT;
    const gi = pass({
      tH: { value: all.texture }, tG: { value: gnd.texture }, tS: { value: s0.texture }, tL: { value: lamps?.texture ?? null },
      uSize: { value: new THREE.Vector2(sx, sz) }, uSun: { value: new THREE.Vector3(sun.r, sun.g, sun.b) }, uSky: { value: new THREE.Vector3(...up) }, uL: { value: SUN_DIR },
      uPx: { value: new THREE.Vector2(1 / gw, 1 / gh) },
    }, /* glsl */ `
      uniform sampler2D tH, tG, tS, tL;
      uniform vec2 uSize, uPx;
      uniform vec3 uSun, uSky, uL;
      layout(location = 0) out vec4 oA;
      layout(location = 1) out vec4 oB;
      const vec3 WALL = ${XMAS ? 'vec3(0.34, 0.33, 0.33)' : 'vec3(0.36, 0.31, 0.25)'}, FLOOR = ${XMAS ? 'vec3(0.56, 0.58, 0.62)' : 'vec3(0.22, 0.21, 0.195)'};
      void main() {
        float g0 = texture(tG, vUv).r, sum = 0.0, high = 0.0, open = 0.0, seenFloor = 0.0;
        vec2 lean = vec2(0.0);
        vec3 wall = vec3(0.0), floorL = vec3(0.0);
        for (int i = 0; i < 16; i++) {
          float a = (float(i) + 0.5) * 0.3926991;
          vec2 d = vec2(cos(a), sin(a));
          float best = 0.0, at = 60.0, topY = g0, t = 1.1;
          for (int j = 0; j < 20; j++) {
            vec2 q = vUv + d * t / uSize;
            if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) break;
            float y = texture(tH, q).r, k = (y - g0 - 0.2) / t;
            if (k > best) { best = k; at = t; topY = y; }
            if (best < 0.6) {
              float gy = texture(tG, q).r, lit = smoothstep(0.5, -0.3, texture(tS, q).r - gy), w = 1.0 / (1.0 + t * 0.12);
              floorL += lit * w * uSun * uL.y;
              seenFloor += w;
            }
            t *= 1.27;
          }
          float s = best / sqrt(1.0 + best * best);
          sum += s;
          lean += s * d;
          open += 1.0 - s * s;
          high += s * (topY - g0);
          vec2 foot = vUv + d * max(0.6, at - 1.6) / uSize;
          float dark = clamp((texture(tS, foot).r - g0) / max(1.0, topY - g0), 0.0, 1.0);
          wall += s * (uSun * max(0.0, dot(-d, uL.xz)) * (1.0 - dark) + uSky * 0.34);
        }
        open /= 16.0;
        wall *= WALL / (3.14159 * max(sum, 0.4));
        floorL = (floorL / max(seenFloor, 0.5) + uSky * open) * FLOOR / 3.14159;
        ${XMAS ? `{
          vec3 l = vec3(0.0);
          float n = 0.0;
          for (int y = -3; y <= 3; y++) for (int x = -3; x <= 3; x++) {
            float w = exp(-float(x * x + y * y) * 0.16);
            l += texture(tL, vUv + vec2(float(x), float(y)) * uPx * 1.7).rgb * w;
            n += w;
          }
          floorL += l / n * FLOOR * 0.8;
          wall += l / n * WALL * 0.45;
        }` : ''}
        // light that's been round more than once
        vec3 back = mix(floorL, wall, 0.45) * (1.0 + 0.45 * (1.0 - open));
        oA = vec4(sum / 16.0, lean / 8.0, high / max(sum, 0.01));
        oB = vec4(back, g0);
      }`);
    const raw = mk(gw, gh, THREE.RGBAFormat, false, 2);
    draw(gi, raw);
    // smooth it, over open ground only; spots with a building on them take after the street outside, so a
    // wall that runs across the grid doesn't come out in stripes
    const out = mk(gw, gh, THREE.RGBAFormat, true, 2);
    draw(pass({ tA: { value: raw.textures[0] }, tB: { value: raw.textures[1] }, tH: { value: all.texture }, uPx: { value: new THREE.Vector2(1 / gw, 1 / gh) } }, /* glsl */ `
      uniform sampler2D tA, tB, tH; uniform vec2 uPx;
      layout(location = 0) out vec4 oA;
      layout(location = 1) out vec4 oB;
      float shut(vec2 q, float g) {
        float h = 0.0;
        for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) h = max(h, texture(tH, q + (vec2(float(x), float(y)) - 0.5) * 0.7 * uPx).r - g);
        return smoothstep(2.0, 3.5, h);
      }
      void main() {
        vec4 a0 = texture(tA, vUv), b0 = texture(tB, vUv), a = vec4(0.0), b = vec4(0.0);
        float n = 0.0, in0 = shut(vUv, b0.a), k = mix(0.55, 0.22, in0);
        for (int y = -3; y <= 3; y++) for (int x = -3; x <= 3; x++) {
          vec2 q = vUv + vec2(float(x), float(y)) * uPx;
          vec4 aa = texture(tA, q), bb = texture(tB, q);
          float w = exp(-float(x * x + y * y) * k) * (1.0 - 0.9995 * shut(q, bb.a));
          a += aa * w;
          b += bb * w;
          n += w;
        }
        oA = a / n;
        oB = vec4(b.rgb / n, mix(b0.a, b.a / n, in0));
      }`), out);

    lightUniforms.uGiA.value = out.textures[0];
    lightUniforms.uGiB.value = out.textures[1];
    lightUniforms.uSunH.value = soft.texture;
    lightUniforms.uGiBox.value.copy(box);

    r.setRenderTarget(was.rt);
    r.shadowMap.autoUpdate = was.auto;
    r.toneMapping = was.tone;
    r.setClearColor(was.c, was.a);
    for (const t of [all, gnd, lamps, s0, s1, raw]) t?.dispose();
    quad.dispose();
    return true;
  }
}
