import * as THREE from 'three';
import { PLATFORM } from '../core/Platform';
import { XMAS } from '../season/Season';
import { MOON_DIR } from '../season/Winter';
import { SKY_DATA } from './skydata';
import { AIR, SUN_DIR, SUN_LIGHT } from './Shade';

/**
 * The sky: a painted panorama of real cloud (tools/sky), with the sun, or the moon, the stars and the
 * northern lights, put in behind it. Everything shiny reflects it and everything in shade is lit by it.
 */
const blank = () => {
  const t = new THREE.DataTexture(new Uint8Array([150, 170, 190, 255]), 1, 1);
  t.needsUpdate = true;
  return t as THREE.Texture;
};
export const skyUniforms = {
  uSky: { value: blank() },
  /** How clear it is, for whatever's beyond the cloud. */
  uClear: { value: blank() },
  /** The same, out of focus: what rough water makes of it. */
  uSkySoft: { value: blank() },
};

async function picture(name: string, most: number, soft?: (t: THREE.Texture) => void) {
  const res = await fetch(`${import.meta.env.BASE_URL}tex/${name}.webp`);
  const blob = await res.blob();
  let bmp = await createImageBitmap(blob, { colorSpaceConversion: 'none', imageOrientation: 'flipY' });
  if (bmp.width > most) {
    const small = await createImageBitmap(bmp, { resizeWidth: most, resizeHeight: Math.round((bmp.height * most) / bmp.width), resizeQuality: 'high' });
    bmp.close();
    bmp = small;
  }
  const wrap = (b: ImageBitmap) => {
    const t = new THREE.Texture(b);
    t.flipY = false;
    t.colorSpace = THREE.NoColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.generateMipmaps = false;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  };
  soft?.(blurred(bmp));
  return wrap(bmp);
}

/** The sky out of focus, averaged as light rather than as the squeezed-up numbers it's kept in. */
function blurred(bmp: ImageBitmap) {
  const K = 6, W = 96, H = Math.max(8, Math.round((bmp.height * W) / bmp.width)), cv = document.createElement('canvas');
  cv.width = W * K;
  cv.height = H * K;
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(bmp, 0, 0, W * K, H * K);
  const p = g.getImageData(0, 0, W * K, H * K).data, lin = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2), a = new Float32Array(W * H * 3), out = new Uint16Array(W * H * 4);
  for (let y = 0; y < H * K; y++) for (let x = 0; x < W * K; x++) {
    const i = (y * W * K + x) * 4, r = lin[p[i]], gg = lin[p[i + 1]], b = lin[p[i + 2]], k = 1 / (1 - Math.min(0.4, Math.max(r, gg, b))) / (K * K), o = (Math.floor(y / K) * W + Math.floor(x / K)) * 3;
    a[o] += r * k; a[o + 1] += gg * k; a[o + 2] += b * k;
  }
  // and once more, over the neighbours
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) {
    let s = 0, n = 0;
    for (let j = -1; j <= 1; j++) for (let i = -2; i <= 2; i++) {
      const w = (2 - Math.abs(j)) * (3 - Math.abs(i));
      s += w * a[(Math.max(0, Math.min(H - 1, y + j)) * W + ((x + i + W) % W)) * 3 + c];
      n += w;
    }
    out[(y * W + x) * 4 + c] = THREE.DataUtils.toHalfFloat(s / n);
    out[(y * W + x) * 4 + 3] = THREE.DataUtils.toHalfFloat(1);
  }
  const t = new THREE.DataTexture(out, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
  t.wrapS = THREE.RepeatWrapping;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** Fetch the panorama for the season. */
export async function loadSky() {
  const most = PLATFORM.mobile ? 3072 : 6144;
  try {
    const [a, b] = await Promise.all([picture(XMAS ? 'sky_dusk' : 'sky_day', most, (t) => (skyUniforms.uSkySoft.value = t)), XMAS ? picture('sky_dusk_clear', most) : null]);
    skyUniforms.uSky.value = a;
    if (b) skyUniforms.uClear.value = b;
  } catch (e) {
    console.warn('sky', e);
  }
}

/** Reads the panorama. */
export const SKY_GLSL = /* glsl */ `
  uniform sampler2D uSky;
  vec2 skyUv(vec3 d) {
    return vec2(atan(d.x, d.z) * 0.15915494 + 0.5, (asin(clamp(d.y, -1.0, 1.0)) + 0.035) / 1.6057963);
  }
  vec3 skyRaw(vec3 d) {
    vec3 e = pow(texture2D(uSky, clamp(skyUv(d), vec2(-1.0, 0.002), vec2(2.0, 0.998))).rgb, vec3(2.2));
    return e / (1.0 - min(0.985, max(e.r, max(e.g, e.b))));
  }
`;

const f = (x: number) => x.toFixed(5);
const FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uDisc;
  varying vec3 vDir;
  ${SKY_GLSL}
  ${XMAS ? /* glsl */ `
  uniform sampler2D uClear;
  const vec3 MOON = vec3(${f(MOON_DIR.x)}, ${f(MOON_DIR.y)}, ${f(MOON_DIR.z)});
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 11.7; a *= 0.5; }
    return v;
  }
  /** Stars of all magnitudes: mostly faint. */
  vec3 stars(vec2 p, float dens, float px) {
    vec2 i = floor(p), f = fract(p) - 0.5;
    float h = hash(i);
    if (h > dens) return vec3(0.0);
    vec2 o = vec2(hash(i + 7.1), hash(i + 3.7)) - 0.5;
    float d = length(f - o * 0.7), mag = pow(hash(i + 9.2), 5.0);
    float tw = 0.75 + 0.25 * sin(uTime * (1.5 + 4.0 * hash(i + 1.3)) + h * 900.0);
    float r = max(px, 0.03 + 0.05 * mag);
    vec3 tint = mix(vec3(0.72, 0.84, 1.15), vec3(1.15, 0.92, 0.72), hash(i + 5.5));
    return tint * smoothstep(r, r * 0.25, d) * tw * (0.10 + 1.9 * mag) * min(1.0, 0.0016 / (r * r));
  }` : ''}
  void main() {
    vec3 d = normalize(vDir);
    vec3 col = skyRaw(d);
    ${XMAS ? /* glsl */ `
    float clear = texture2D(uClear, clamp(skyUv(d), vec2(-1.0, 0.002), vec2(2.0, 0.998))).r;
    if (uDisc > 0.5 && d.y > -0.03) {
      float h = max(d.y, 0.0);
      vec2 dome = d.xz / (d.y + 0.35);
      float px = length(fwidth(dome)) * 46.0;
      vec3 st = stars(dome * 46.0, 0.16, px) + stars(dome * 88.0 + 31.0, 0.18, px * 1.9) * 0.6;
      // aurora: folded curtains low in the north
      vec3 au = vec3(0.0);
      float north = smoothstep(0.35, 0.95, d.x / length(d.xz + 1e-5));
      if (north > 0.0 && d.y > 0.03) {
        float a = atan(d.z, d.x);
        float fold = fbm(vec2(a * 5.0 + uTime * 0.02, uTime * 0.03));
        float base = 0.17 + 0.10 * fold;
        float ray = 0.55 + 0.45 * noise(vec2(a * 70.0 + fold * 14.0, uTime * 0.35));
        float curtain = smoothstep(base - 0.05, base, h) * exp(-(h - base) * 7.5) * ray;
        au = mix(vec3(0.03, 0.42, 0.22), vec3(0.30, 0.09, 0.42), smoothstep(base, base + 0.3, h)) * max(0.0, curtain) * north * (0.35 + 0.5 * fold) * 0.42;
      }
      // the moon, with its seas, a little past full
      float m = dot(d, MOON);
      vec3 mx = normalize(cross(vec3(0, 1, 0), MOON)), my = cross(MOON, mx);
      vec2 mp = vec2(dot(d, mx), dot(d, my)) / 0.030;
      float mr = length(mp), aa = fwidth(mr) * 1.2;
      float disc = smoothstep(1.0, 1.0 - max(aa, 0.03), mr) * step(0.0, m);
      vec3 ball = vec3(mp, sqrt(max(0.0, 1.0 - mr * mr)));
      float sun = smoothstep(-0.08, 0.5, dot(ball, normalize(vec3(-0.72, 0.18, 0.72))));
      float seas = fbm(mp * 1.5 + 4.0) * 0.65 + fbm(mp * 5.0 + 9.0) * 0.35;
      vec3 moon = mix(vec3(1.05, 1.05, 1.08), vec3(3.3, 3.15, 2.8), smoothstep(0.36, 0.58, seas)) * sun;
      float halo = pow(max(m, 0.0), 900.0) * 0.5 + pow(max(m, 0.0), 60.0) * 0.09;
      col += (st * smoothstep(0.03, 0.3, h) * (1.0 - disc) * 0.9 + au) * clear + moon * disc * clear;
      col += vec3(0.62, 0.72, 0.95) * halo * (0.35 + 0.65 * clear);
    }` : /* glsl */ `
    if (uDisc > 0.5) {
      const vec3 SUN = vec3(${f(SUN_DIR.x)}, ${f(SUN_DIR.y)}, ${f(SUN_DIR.z)});
      float m = max(0.0, dot(d, SUN));
      col += vec3(${f(SUN_LIGHT.r)}, ${f(SUN_LIGHT.g)}, ${f(SUN_LIGHT.b)}) * (smoothstep(0.99996, 0.99998, m) * 60.0 + pow(m, 5000.0) * 1.6 + pow(m, 420.0) * 0.11);
    }`}
    // the foot of the sky is the colour of the air, so the land fades into it
    vec3 air = mix(vec3(${f(AIR.haze.r)}, ${f(AIR.haze.g)}, ${f(AIR.haze.b)}), vec3(${f(AIR.glow.r)}, ${f(AIR.glow.g)}, ${f(AIR.glow.b)}), pow(max(0.0, dot(normalize(d.xz + 1e-5), vec2(${f(AIR.dir.x)}, ${f(AIR.dir.y)}))), ${f(AIR.power)}));
    col = mix(air, col, smoothstep(-0.01, 0.07, d.y));
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const material = (disc: boolean) =>
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { uTime: { value: 0 }, uDisc: { value: disc ? 1 : 0 }, ...skyUniforms },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = (modelMatrix * vec4(position, 0.0)).xyz;
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * vDir, 1.0);
        gl_Position.z = gl_Position.w; // always at the far plane
      }
    `,
    fragmentShader: FRAG,
  });

export class Sky {
  readonly mesh: THREE.Mesh;
  private mat = material(true);

  constructor(scene: THREE.Scene) {
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -10;
    scene.add(this.mesh);
  }

  update(dt: number) {
    this.mat.uniforms.uTime.value += dt;
  }
}

/** The light of the whole sky, as three.js likes it. */
export function skyProbe() {
  const p = new THREE.LightProbe();
  const sh = SKY_DATA[XMAS ? 'dusk' : 'day'].sh;
  sh.forEach((c, i) => p.sh.coefficients[i].set(c[0], c[1], c[2]));
  return p;
}

/** The sky as something to be reflected, blurred to every degree of roughness. */
export function skyReflection(renderer: THREE.WebGLRenderer) {
  const s = new THREE.Scene();
  const m = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), material(false));
  m.frustumCulled = false;
  s.add(m);
  // what little comes up from below: the street's own light is put in by Shade.ts
  const c = AIR.haze.clone().multiplyScalar(0.25);
  const floor = new THREE.Mesh(new THREE.SphereGeometry(8, 24, 12, 0, Math.PI * 2, Math.PI * 0.51, Math.PI * 0.49), new THREE.MeshBasicMaterial({ color: c, side: THREE.BackSide, toneMapped: false }));
  s.add(floor);
  const pm = new THREE.PMREMGenerator(renderer);
  const t = pm.fromScene(s, 0, 0.1, 50).texture;
  pm.dispose();
  for (const o of [m, floor]) {
    o.geometry.dispose();
    (o.material as THREE.Material).dispose();
  }
  return t;
}
