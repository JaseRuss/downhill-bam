import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { XMAS } from '../season/Season';
import { EXPOSURE, FILM_GLSL } from './Shade';

/**
 * Developing the picture. The scene is drawn into a buffer that holds far brighter light than a
 * screen can show, squeezed into 0..1 so that edges between bright and dark smooth properly (see
 * CustomToneMapping in Shade.ts). Then: soft shading in corners and under things, glow round whatever
 * is brighter than white, a film curve, a light grade, and a touch of sharpening and grain.
 *
 * Phones skip all this and draw straight to the screen through the same film curve.
 */
const V = /* glsl */ `out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const pass = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string) =>
  new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms, vertexShader: V, fragmentShader: `precision highp sampler2D; in vec2 vUv; out vec4 o; ${fragmentShader}`, depthTest: false, depthWrite: false, toneMapped: false });
const tex = () => ({ value: null as THREE.Texture | null });
const v2 = () => ({ value: new THREE.Vector2() });

const UNSQUEEZE = /* glsl */ `vec3 open(vec3 c) { return c / (1.0 - min(0.95, max(c.r, max(c.g, c.b)))); }`;
const LEVELS = 6;

/** What gets turned down first when a machine can't keep up. */
export interface Effort {
  /** Times the screen's own pixels, at most. */
  scale: number;
  samples: number;
  corners: boolean;
  glow: boolean;
  /** How much sooner than it needs to a thing changes to its lighter models (see Lod.ts). */
  ease: number;
}
export const LADDER: Effort[] = [
  { scale: 1.75, samples: 4, corners: true, glow: true, ease: 1 },
  { scale: 1.25, samples: 4, corners: true, glow: true, ease: 1 },
  { scale: 1, samples: 4, corners: true, glow: true, ease: 1 },
  { scale: 1, samples: 2, corners: false, glow: true, ease: 1.4 },
  { scale: 0.8, samples: 2, corners: false, glow: true, ease: 1.7 },
  { scale: 0.65, samples: 0, corners: false, glow: false, ease: 2.2 },
];

export class Post {
  effort: Effort = LADDER[0];
  private rt: THREE.WebGLRenderTarget | null = null;
  private ao: THREE.WebGLRenderTarget[] = [];
  private down: THREE.WebGLRenderTarget[] = [];
  private up: THREE.WebGLRenderTarget[] = [];
  private size = '';
  private quad = new FullScreenQuad();
  private frame = 0;

  private corner = pass({ tD: tex(), uInv: { value: new THREE.Matrix4() }, uProj: v2(), uPx: v2(), uNF: v2() }, /* glsl */ `
    uniform sampler2D tD; uniform mat4 uInv; uniform vec2 uProj, uPx, uNF;
    // a pixel of this half-size picture has its middle right on the edge between two of the depth's: settle on
    // one of them, or rounding will, differently every few columns, and leave pale stripes down the screen
    vec3 at(vec2 uv) {
      ivec2 n = textureSize(tD, 0), i = clamp(ivec2(floor(uv * vec2(n) + 0.02)), ivec2(0), n - 1);
      float d = texelFetch(tD, i, 0).r, z = uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x));
      return vec3(((vec2(i) + 0.5) / vec2(n) * 2.0 - 1.0) * uProj * z, -z);
    }
    void main() {
      vec3 p = at(vUv);
      float far = -p.z;
      if (far > 130.0) { o = vec4(1.0, 0.0, 0.0, 1.0); return; }
      vec3 l = p - at(vUv - vec2(uPx.x, 0.0)), r = at(vUv + vec2(uPx.x, 0.0)) - p, b = p - at(vUv - vec2(0.0, uPx.y)), t = at(vUv + vec2(0.0, uPx.y)) - p;
      vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));
      // the pattern repeats every 4 x 4 pixels, and is smoothed away over the same square
      ivec2 px = ivec2(gl_FragCoord.xy) & 3;
      float turn = float((px.x * 4 + px.y * 7 + ((px.x ^ px.y) & 1) * 2) % 16) / 16.0, off = float((px.x * 5 + px.y * 11) % 16) / 16.0;
      float reach = mix(0.75, 3.2, clamp(far / 70.0, 0.0, 1.0));
      vec2 rad = reach / (uProj * far) * 0.5;
      float cap = 0.09 / max(rad.y, 1e-5);
      if (cap < 1.0) { rad *= cap; reach *= max(cap, 0.35); }
      float dark = 0.0;
      for (int i = 0; i < 4; i++) {
        float a = (float(i) + turn) * 0.7853982;
        vec2 d = vec2(cos(a), sin(a));
        for (int s = -1; s <= 1; s += 2) {
          float top = 0.0;
          for (int j = 0; j < 3; j++) {
            float k = (float(j) + 0.25 + off * 0.75) / 3.0;
            vec3 q = at(vUv + d * rad * float(s) * k * k) - p;
            float len = length(q);
            float h = dot(q, n) / max(len, 1e-4) - 0.12;
            top = max(top, h * (1.0 - smoothstep(reach * 0.35, reach * 1.4, len)));
          }
          dark += top;
        }
      }
      o = vec4(clamp(1.0 - dark / 8.0 * 1.55, 0.0, 1.0), far / 200.0, 0.0, 1.0);
    }`);
  private smooth = pass({ tA: tex(), uPx: v2() }, /* glsl */ `
    uniform sampler2D tA; uniform vec2 uPx;
    void main() {
      vec2 c = texture(tA, vUv).rg;
      float s = 0.0, n = 0.0;
      for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) {
        vec2 q = texture(tA, vUv + (vec2(float(x), float(y)) + 0.5) * uPx).rg;
        float w = max(0.002, 1.0 - abs(q.g - c.g) / (c.g * 0.05 + 0.0006));
        s += q.r * w;
        n += w;
      }
      o = vec4(s / n, c.g, 0.0, 1.0);
    }`);
  private first = pass({ tC: tex(), uPx: v2() }, /* glsl */ `
    uniform sampler2D tC; uniform vec2 uPx;
    ${UNSQUEEZE}
    // single bright pixels are held back, or they'd sparkle
    vec4 tap(vec2 d) { vec3 c = open(texture(tC, vUv + d * uPx).rgb); float w = 1.0 / (1.0 + max(c.r, max(c.g, c.b))); return vec4(c * w, w); }
    void main() {
      vec4 s = tap(vec2(-1.0)) + tap(vec2(1.0)) + tap(vec2(1.0, -1.0)) + tap(vec2(-1.0, 1.0)) + tap(vec2(0.0)) * 2.0;
      o = vec4(s.rgb / s.a, 1.0);
    }`);
  private shrink = pass({ tC: tex(), uPx: v2() }, /* glsl */ `
    uniform sampler2D tC; uniform vec2 uPx;
    vec3 t(float x, float y) { return texture(tC, vUv + vec2(x, y) * uPx).rgb; }
    void main() {
      vec3 c = (t(-1.0, -1.0) + t(1.0, -1.0) + t(-1.0, 1.0) + t(1.0, 1.0)) * 0.125 + t(0.0, 0.0) * 0.125
        + (t(-2.0, 0.0) + t(2.0, 0.0) + t(0.0, -2.0) + t(0.0, 2.0)) * 0.0625 + (t(-2.0, -2.0) + t(2.0, -2.0) + t(-2.0, 2.0) + t(2.0, 2.0)) * 0.03125;
      o = vec4(c, 1.0);
    }`);
  private grow = pass({ tC: tex(), tAdd: tex(), uPx: v2(), uK: { value: 0.6 } }, /* glsl */ `
    uniform sampler2D tC, tAdd; uniform vec2 uPx; uniform float uK;
    vec3 t(float x, float y) { return texture(tC, vUv + vec2(x, y) * uPx).rgb; }
    void main() {
      vec3 c = (t(0.0, 0.0) * 4.0 + (t(-1.0, 0.0) + t(1.0, 0.0) + t(0.0, -1.0) + t(0.0, 1.0)) * 2.0 + t(-1.0, -1.0) + t(1.0, -1.0) + t(-1.0, 1.0) + t(1.0, 1.0)) / 16.0;
      o = vec4(mix(texture(tAdd, vUv).rgb, c, uK), 1.0);
    }`);
  private last = pass({ tC: tex(), tA: tex(), tG: tex(), tBase: tex(), uPx: v2(), uAo: { value: 1 }, uGlow: { value: 0 }, uTime: { value: 0 } }, /* glsl */ `
    uniform sampler2D tC, tA, tG, tBase; uniform vec2 uPx; uniform float uAo, uGlow, uTime;
    ${UNSQUEEZE}
    ${FILM_GLSL}
    // the wee blurred copy, read back along smooth curves: plain interpolation leaves its pixels showing as a faint plaid
    float baseAt(vec2 uv) {
      vec2 n = vec2(textureSize(tBase, 0)), p = uv * n - 0.5, i = floor(p), f = p - i, g = 1.0 - f;
      vec2 w0 = g * g * g / 6.0, w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0, w3 = f * f * f / 6.0, w2 = 1.0 - w0 - w1 - w3;
      vec2 a = w0 + w1, b = w2 + w3, s = (i - 0.5 + w1 / a) / n, t = (i + 1.5 + w3 / b) / n;
      vec3 c = (texture(tBase, s).rgb * a.x + texture(tBase, vec2(t.x, s.y)).rgb * b.x) * a.y + (texture(tBase, vec2(s.x, t.y)).rgb * a.x + texture(tBase, t).rgb * b.x) * b.y;
      return dot(c, vec3(0.2126, 0.7152, 0.0722));
    }
    float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
    void main() {
      vec3 c = texture(tC, vUv).rgb;
      // sharpen, but never past what's there already
      vec3 a = texture(tC, vUv + vec2(uPx.x, 0.0)).rgb, b = texture(tC, vUv - vec2(uPx.x, 0.0)).rgb, d = texture(tC, vUv + vec2(0.0, uPx.y)).rgb, e = texture(tC, vUv - vec2(0.0, uPx.y)).rgb;
      vec3 lo = min(c, min(min(a, b), min(d, e))), hi = max(c, max(max(a, b), max(d, e)));
      c = clamp(c + (c * 4.0 - a - b - d - e) * 0.13, lo, hi);
      c = open(c);
      if (uAo > 0.0) {
        vec2 q = texture(tA, vUv).rg;
        float k = (1.0 - q.r) * uAo * (1.0 - smoothstep(0.25, 0.62, q.g));
        // it's the light of the sky that corners lose, not the sun's or a lamp's
        float l = dot(c, vec3(0.3, 0.59, 0.11));
        c *= 1.0 - k * mix(1.0, 0.45, smoothstep(${XMAS ? '0.25, 1.2' : '0.5, 2.0'}, l));
      }
      if (uGlow > 0.0) {
        c = mix(c, texture(tG, vUv).rgb, uGlow);
        // open up the dark parts of the picture and hold back the bright ones, the way an eye does
        float base = baseAt(vUv) + 0.01;
        c *= clamp(pow(${XMAS ? '0.30' : '0.55'} / base, ${XMAS ? '0.16' : '0.30'}), 0.6, 1.9);
      }
      vec2 v = vUv - 0.5;
      c *= 1.0 - smoothstep(0.12, 0.75, dot(v, v) * 1.5) * ${XMAS ? '0.42' : '0.28'};
      c = develop(c * ${EXPOSURE.toFixed(3)});
      // the grade: a little warmth in the lights, a little blue in the darks
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, ${XMAS ? '1.08' : '1.06'});
      c *= mix(${XMAS ? 'vec3(0.97, 0.99, 1.06), vec3(1.02, 1.0, 0.97)' : 'vec3(0.975, 0.995, 1.04), vec3(1.015, 1.0, 0.975)'}, smoothstep(0.02, 0.45, l));
      c = clamp(c, 0.0, 1.0);
      c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
      float g = grain(gl_FragCoord.xy + mod(uTime, 64.0) * 5.588238) + grain(gl_FragCoord.xy + 31.7 + mod(uTime, 64.0) * 3.37) - 1.0;
      o = vec4(c + g / 255.0 * 1.2, 1.0);
    }`);

  constructor(private renderer: THREE.WebGLRenderer) {}

  private resize(w: number, h: number) {
    const e = this.effort, key = `${w}x${h}|${e.samples}|${e.corners}|${e.glow}`;
    if (key === this.size) return;
    this.size = key;
    this.free();
    const half = (k: number, format: THREE.PixelFormat = THREE.RGBAFormat, type: THREE.TextureDataType = THREE.HalfFloatType) =>
      new THREE.WebGLRenderTarget(Math.max(2, Math.ceil(w / k)), Math.max(2, Math.ceil(h / k)), { type, format, depthBuffer: false });
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: e.samples, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
    this.rt.texture.colorSpace = THREE.LinearSRGBColorSpace;
    // the only way to have three.js tone map into a buffer: our "tone mapping" is the squeeze
    (this.rt as any).isXRRenderTarget = true;
    if (e.corners) this.ao = [half(2, THREE.RGFormat), half(2, THREE.RGFormat)];
    if (e.glow)
      for (let i = 0; i < LEVELS; i++) {
        this.down.push(half(2 ** (i + 1)));
        if (i < LEVELS - 1) this.up.push(half(2 ** (i + 1)));
      }
  }

  private free() {
    this.rt?.depthTexture?.dispose();
    this.rt?.dispose();
    for (const t of [...this.ao, ...this.down, ...this.up]) t.dispose();
    this.ao = [];
    this.down = [];
    this.up = [];
  }

  private draw(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) {
    this.quad.material = m;
    this.renderer.setRenderTarget(to);
    this.quad.render(this.renderer);
  }

  /** Do something with the renderer set up as it is for drawing the scene. */
  within(f: () => void) {
    const r = this.renderer, s = r.getDrawingBufferSize(new THREE.Vector2()), out = r.getRenderTarget();
    this.resize(s.x, s.y);
    r.setRenderTarget(this.rt);
    f();
    r.setRenderTarget(out);
  }

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    const r = this.renderer, s = r.getDrawingBufferSize(new THREE.Vector2()), out = r.getRenderTarget();
    this.resize(s.x, s.y);
    const rt = this.rt!, e = this.effort;
    const tone = r.toneMapping, exp = r.toneMappingExposure;
    r.toneMapping = THREE.CustomToneMapping;
    r.toneMappingExposure = -1;
    r.setRenderTarget(rt);
    r.clear();
    r.render(scene, camera);
    r.toneMapping = tone;
    r.toneMappingExposure = exp;
    const auto = r.autoClear;
    r.autoClear = false;
    if (e.corners) {
      const u = this.corner.uniforms, t = Math.tan((camera.fov * Math.PI) / 360) / camera.zoom;
      u.tD.value = rt.depthTexture;
      u.uProj.value.set(t * camera.aspect, t);
      u.uPx.value.set(1 / this.ao[0].width, 1 / this.ao[0].height);
      u.uNF.value.set(camera.near, camera.far);
      this.draw(this.corner, this.ao[0]);
      this.smooth.uniforms.tA.value = this.ao[0].texture;
      this.smooth.uniforms.uPx.value.copy(u.uPx.value);
      this.draw(this.smooth, this.ao[1]);
    }
    if (e.glow) {
      let from: THREE.Texture = rt.texture, fw = s.x, fh = s.y;
      this.down.forEach((t, i) => {
        const m = i ? this.shrink : this.first;
        m.uniforms.tC.value = from;
        m.uniforms.uPx.value.set(1 / fw, 1 / fh);
        this.draw(m, t);
        from = t.texture;
        fw = t.width;
        fh = t.height;
      });
      for (let i = LEVELS - 2; i >= 0; i--) {
        this.grow.uniforms.tC.value = from;
        this.grow.uniforms.tAdd.value = this.down[i].texture;
        this.grow.uniforms.uPx.value.set(1 / fw, 1 / fh);
        this.draw(this.grow, this.up[i]);
        from = this.up[i].texture;
        fw = this.up[i].width;
        fh = this.up[i].height;
      }
      this.last.uniforms.tG.value = from;
      this.last.uniforms.tBase.value = this.up[3].texture;
    }
    const u = this.last.uniforms;
    u.tC.value = rt.texture;
    u.tA.value = e.corners ? this.ao[1].texture : null;
    u.uAo.value = e.corners ? 1 : 0;
    u.uGlow.value = e.glow ? (XMAS ? 0.11 : 0.045) : 0;
    u.uPx.value.set(1 / s.x, 1 / s.y);
    u.uTime.value = this.frame++ % 64;
    this.draw(this.last, out);
    r.autoClear = auto;
  }
}
