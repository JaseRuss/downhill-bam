import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

/**
 * Glow round anything bright. It works on the finished picture: copy it, shrink and blur the bright
 * parts of it, and add those back on top, with a slight darkening into the corners. The frame itself
 * is still drawn straight to the screen, so switching this off mid-game changes nothing else.
 */
const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const LEVELS = 5;

export class Bloom {
  on = true;
  private frame: THREE.FramebufferTexture | null = null;
  private down: THREE.WebGLRenderTarget[] = [];
  private up: THREE.WebGLRenderTarget[] = [];
  private w = 0;
  private h = 0;
  private slow = 0;
  private quad: FullScreenQuad;
  private mats: Record<'pick' | 'shrink' | 'grow' | 'add', THREE.ShaderMaterial>;

  constructor() {
    const mk = (uniforms: Record<string, THREE.IUniform>, frag: string, extra: Partial<THREE.ShaderMaterialParameters> = {}) =>
      new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: `varying vec2 vUv; ${frag}`, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
    const box = /* glsl */ `
      uniform sampler2D tMap; uniform vec2 uPx;
      vec3 tap(vec2 o) { return texture2D(tMap, vUv + o * uPx).rgb; }
    `;
    this.mats = {
      // bright things, and coloured things more than white ones (or the snow would glow)
      pick: mk({ tMap: { value: null }, uPx: { value: new THREE.Vector2() } }, `${box}
        vec3 lit(vec2 o) {
          vec3 c = tap(o);
          float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b));
          float k = smoothstep(0.66, 1.0, hi) * (0.22 + 0.78 * smoothstep(0.12, 0.6, hi - lo)) + smoothstep(0.93, 1.0, lo) * 0.7;
          return c * c * k;
        }
        void main() { gl_FragColor = vec4((lit(vec2(-1.0, -1.0)) + lit(vec2(1.0, -1.0)) + lit(vec2(-1.0, 1.0)) + lit(vec2(1.0))) * 0.25, 1.0); }`),
      shrink: mk({ tMap: { value: null }, uPx: { value: new THREE.Vector2() } }, `${box}
        void main() {
          vec3 c = tap(vec2(0.0)) * 4.0 + tap(vec2(-1.0)) + tap(vec2(1.0)) + tap(vec2(1.0, -1.0)) + tap(vec2(-1.0, 1.0));
          gl_FragColor = vec4(c / 8.0, 1.0);
        }`),
      grow: mk({ tMap: { value: null }, tAdd: { value: null }, uPx: { value: new THREE.Vector2() } }, `${box}
        uniform sampler2D tAdd;
        void main() {
          vec3 c = (tap(vec2(-1.0)) + tap(vec2(1.0)) + tap(vec2(1.0, -1.0)) + tap(vec2(-1.0, 1.0))) * 2.0
            + tap(vec2(-2.0, 0.0)) + tap(vec2(2.0, 0.0)) + tap(vec2(0.0, -2.0)) + tap(vec2(0.0, 2.0));
          gl_FragColor = vec4(c / 12.0 * 0.86 + texture2D(tAdd, vUv).rgb * 0.62, 1.0);
        }`),
      // out = glow + picture × alpha
      add: mk({ tMap: { value: null }, uAmt: { value: 0.62 } }, `
        uniform sampler2D tMap; uniform float uAmt;
        void main() {
          vec2 d = vUv - 0.5;
          float dark = 1.0 - smoothstep(0.18, 0.62, dot(d, d) * 1.35) * 0.42;
          vec3 g = texture2D(tMap, vUv).rgb * uAmt;
          gl_FragColor = vec4(g / (1.0 + g * 0.55), dark);
        }`, { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor }),
    };
    this.quad = new FullScreenQuad(this.mats.pick);
  }

  private resize(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.free();
    this.frame = new THREE.FramebufferTexture(w, h);
    this.frame.minFilter = this.frame.magFilter = THREE.LinearFilter;
    for (let i = 0; i < LEVELS; i++) {
      const k = 2 ** (i + 1);
      const mk = () => new THREE.WebGLRenderTarget(Math.max(2, Math.round(w / k)), Math.max(2, Math.round(h / k)), { type: THREE.HalfFloatType, depthBuffer: false });
      this.down.push(mk());
      if (i < LEVELS - 1) this.up.push(mk());
    }
  }

  private free() {
    this.frame?.dispose();
    for (const t of [...this.down, ...this.up]) t.dispose();
    this.down = [];
    this.up = [];
  }

  private pass(r: THREE.WebGLRenderer, m: THREE.ShaderMaterial, src: THREE.Texture, w: number, h: number, to: THREE.WebGLRenderTarget | null) {
    m.uniforms.tMap.value = src;
    m.uniforms.uPx?.value.set(1 / w, 1 / h);
    this.quad.material = m;
    r.setRenderTarget(to);
    this.quad.render(r);
  }

  /** Call straight after the scene has been drawn to the screen. */
  render(r: THREE.WebGLRenderer) {
    if (!this.on) return;
    const { width: w, height: h } = r.domElement;
    if (w < 8 || h < 8) return;
    if (w !== this.w || h !== this.h) this.resize(w, h);
    const auto = r.autoClear, count = r.info.autoReset;
    r.autoClear = false;
    r.info.autoReset = false;
    r.copyFramebufferToTexture(this.frame!);
    this.pass(r, this.mats.pick, this.frame!, w, h, this.down[0]);
    for (let i = 1; i < LEVELS; i++) this.pass(r, this.mats.shrink, this.down[i - 1].texture, this.down[i - 1].width, this.down[i - 1].height, this.down[i]);
    let from = this.down[LEVELS - 1];
    for (let i = LEVELS - 2; i >= 0; i--) {
      this.mats.grow.uniforms.tAdd.value = this.down[i].texture;
      this.pass(r, this.mats.grow, from.texture, from.width, from.height, this.up[i]);
      from = this.up[i];
    }
    this.pass(r, this.mats.add, from.texture, w, h, null);
    r.autoClear = auto;
    r.info.autoReset = count;
  }

  /** A machine that can't keep up does without. */
  watch(fps: number, dt: number) {
    // one very long "frame" is a tab that's been in the background, or a course being built
    if (!this.on || dt > 1.2 || (window as any).__paused) return;
    this.slow = fps < 42 ? this.slow + dt : Math.max(0, this.slow - dt);
    if (this.slow > 6) {
      this.on = false;
      this.free();
    }
  }
}
