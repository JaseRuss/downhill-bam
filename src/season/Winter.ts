import * as THREE from 'three';
import { PLATFORM } from '../core/Platform';
import { XMAS } from './Season';
import { N_LAMPS, lampUniforms } from './Lamps';

/**
 * Winter for every surface at once. Three.js's standard and Lambert shaders are extended with:
 *
 *  - snow lying on whatever faces up. It's worked out in the mesh's own space, so it settles on the
 *    baked scenery like weather, and stays stuck to the top of a bin while the bin tumbles;
 *  - the road and pavements: ploughed banks, slushy wheel tracks, wet setts, snow in the joints;
 *  - lamplight, from the nearest few lamps (see Lamps.ts) and from what's baked into the street;
 *  - haze that glows where the sun has just gone down.
 *
 * A material can say how it's treated in `userData.win`: 'road', 'pave', 'rock' (strata and cracks),
 * 'fir' (needles, with snow caught in them),
 * 'paint' (markings, half snowed over), 'sea' (reflects the sky and the moon), or 'dry' (no snow:
 * people, vehicles, anything under cover). See-through and glowing materials are dry anyway. A
 * texture with `userData.sign` set is lit well enough to read.
 */
export type Surface = 'road' | 'pave' | 'dry' | 'snow' | 'rock' | 'fir' | 'paint' | 'sea';

/** Where the sun went down (west-south-west, up the Royal Mile), as a direction on the ground. */
export const DUSK_DIR = new THREE.Vector2(-0.42, -0.9).normalize();
/** The moon hangs over the foot of the Royal Mile. */
export const MOON_DIR = new THREE.Vector3(0.16, 0.37, 1).normalize();
/** The winter palette, linear light. */
export const DUSK = {
  haze: new THREE.Color(0x66749f),
  glow: new THREE.Color(0xe59a86),
};

/** A tiling noise texture: r = height, g/b = its slope, a = white noise for the glints. */
function noiseTex() {
  const N = 256;
  let seed = 90125;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const h = new Float32Array(N * N);
  let amp = 1;
  for (const cells of [6, 13, 29, 61]) {
    const g = new Float32Array(cells * cells).map(() => rnd());
    for (let y = 0; y < N; y++) {
      const fy = (y / N) * cells, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < N; x++) {
        const fx = (x / N) * cells, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx);
        const at = (i: number, j: number) => g[(j % cells) * cells + (i % cells)];
        const a = at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx, b = at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx;
        h[y * N + x] += (a * (1 - sy) + b * sy) * amp;
      }
    }
    amp *= 0.55;
  }
  // stretched so it uses the whole range, evenly
  const sorted = Float32Array.from(h).sort();
  const lo = sorted[Math.floor(sorted.length * 0.02)], hi = sorted[Math.floor(sorted.length * 0.98)];
  const px = new Uint8Array(N * N * 4);
  const v = (x: number, y: number) => Math.min(1, Math.max(0, (h[((y + N) % N) * N + ((x + N) % N)] - lo) / (hi - lo)));
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4;
      px[i] = v(x, y) * 255;
      px[i + 1] = Math.min(255, Math.max(0, 127.5 + (v(x + 1, y) - v(x - 1, y)) * 900));
      px[i + 2] = Math.min(255, Math.max(0, 127.5 + (v(x, y + 1) - v(x, y - 1)) * 900));
      px[i + 3] = rnd() * 255;
    }
  }
  const t = new THREE.DataTexture(px, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

export const winterUniforms = {
  uWinNoise: { value: null as THREE.Texture | null },
  uWinHaze: { value: DUSK.haze },
  uWinGlow: { value: DUSK.glow },
  uWinDusk: { value: DUSK_DIR },
  uWinMoon: { value: MOON_DIR },
  ...lampUniforms,
};

/** Shared by the sky, so land and sky meet in the same colour. */
export const HAZE_GLSL = /* glsl */ `
  uniform vec3 uWinHaze;
  uniform vec3 uWinGlow;
  uniform vec2 uWinDusk;
  vec3 winHaze(vec3 dir) {
    float k = max(0.0, dot(normalize(dir.xz + 1e-5), uWinDusk));
    return mix(uWinHaze, uWinGlow, k * k * 0.85);
  }
`;

const VERT_PARS = /* glsl */ `
#include <common>
varying vec3 vWinP;
#ifdef WIN_SNOW
  varying vec3 vWinO;
  varying vec3 vWinN;
#endif
#ifdef WIN_GROUND
  attribute vec3 glow;
  varying vec3 vWinGlow;
  varying vec2 vWinUv;
#endif
`;

const VERT = /* glsl */ `
#include <fog_vertex>
{
  vec4 wp = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    wp = instanceMatrix * wp;
  #endif
  vWinP = (modelMatrix * wp).xyz;
  #ifdef WIN_SNOW
    vWinO = position;
    vWinN = normal;
    #ifdef USE_INSTANCING
      mat3 im = mat3(instanceMatrix);
      vWinN = im * (normal / vec3(dot(im[0], im[0]), dot(im[1], im[1]), dot(im[2], im[2])));
      vWinO = wp.xyz;
    #endif
  #endif
  #ifdef WIN_GROUND
    vWinGlow = glow;
    vWinUv = uv * 2.0;
  #endif
}
`;

const FRAG_PARS = /* glsl */ `
#include <common>
varying vec3 vWinP;
uniform sampler2D uWinNoise;
uniform vec3 uWinMoon;
uniform vec4 uLampP[${N_LAMPS}];
uniform vec4 uLampC[${N_LAMPS}];
#ifdef WIN_FLOOD
  uniform vec4 uFloodC; // colour, how far up it reaches
  uniform float uFloodY; // where the lamps are
#endif
${HAZE_GLSL}
#ifdef WIN_SNOW
  varying vec3 vWinO;
  varying vec3 vWinN;
#endif
#ifdef WIN_GROUND
  varying vec3 vWinGlow;
  varying vec2 vWinUv;
#endif
`;

const SNOW = /* glsl */ `
#include <normal_fragment_maps>
float winSnow = 0.0;
#ifdef WIN_SIGN
  totalEmissiveRadiance += diffuseColor.rgb * 0.34;
#endif
#ifdef WIN_ROCK
{
  // basalt: beds that dip a little, broken by upright joints, lichen in the hollows
  vec2 ra = vec2(vWinP.x + vWinP.z, vWinP.y + (vWinP.x - vWinP.z) * 0.12);
  vec4 r1 = texture2D(uWinNoise, ra * vec2(0.017, 0.055));
  vec4 r2 = texture2D(uWinNoise, ra * vec2(0.13, 0.071) + 0.37);
  vec4 r3 = texture2D(uWinNoise, ra * vec2(0.41, 0.33) + 0.11);
  float rv = r1.r * 0.45 + r2.r * 0.35 + r3.r * 0.2;
  float crack = smoothstep(0.045, 0.0, abs(r2.r - 0.47)) * 0.65 + smoothstep(0.03, 0.0, abs(r1.r - 0.55)) * 0.6;
  diffuseColor.rgb *= mix(vec3(0.42, 0.43, 0.47), vec3(1.18, 1.12, 1.02), smoothstep(0.2, 0.8, rv)) * (1.0 - 0.75 * min(1.0, crack));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.15, 0.08), smoothstep(0.62, 0.85, r1.b * 0.4 + r3.r * 0.6) * 0.45);
  vec3 side = normalize(cross(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz) + 1e-4), upv = cross(side, normal);
  normal = normalize(normal + side * ((r2.g - 0.5) * 0.7 + (r3.g - 0.5) * 0.45) + upv * ((r1.b - 0.5) * 0.6 + (r2.b - 0.5) * 0.5 + (r3.b - 0.5) * 0.4));
}
#endif
#ifdef WIN_SNOW
{
  vec2 wq;
  float cover;
  #ifdef WIN_GROUND
    // the street: ru.x across it, ru.y along it, in metres
    vec2 ru = vWinUv;
    float au = abs(ru.x);
    wq = vWinO.xz;
    // turned off the street's own line, so the pattern never repeats straight down it
    vec4 nA = texture2D(uWinNoise, mat2(0.80, 0.60, -0.60, 0.80) * wq * 0.083);
    vec4 nB = texture2D(uWinNoise, mat2(0.92, -0.39, 0.39, 0.92) * wq * 0.61);
    float nz = nA.r * 0.55 + nB.r * 0.45;
    float lum = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
    // the joints between the setts hold snow after the tops have worn clear
    float joint = 1.0 - smoothstep(0.035, 0.12, lum);
    #ifdef WIN_ROAD
      float x = ru.x + (texture2D(uWinNoise, vec2(0.37, ru.y * 0.013)).r - 0.5) * 1.3;
      float t = min(abs(abs(x) - 0.95), abs(abs(x) - 2.7));
      float track = 1.0 - smoothstep(0.15, 0.85, t + (nB.r - 0.5) * 0.4);
      float broad = texture2D(uWinNoise, wq.yx * 0.0217 + 0.3).r;
      cover = mix(0.70, 0.2, track) + (nz - 0.5) * 0.62 + (broad - 0.5) * 0.5 + joint * 0.3;
      cover = mix(cover, 1.0, smoothstep(3.55, 4.35, au + (nB.r - 0.5) * 0.5));
    #else
      // pavements: a trodden path down the middle, deeper at the kerb and against the walls
      float path = 1.0 - smoothstep(0.25, 1.15, abs(au - 6.05) + (nA.r - 0.5) * 0.9);
      cover = mix(0.98, 0.42, path) + (nz - 0.5) * 0.7 + joint * 0.2;
    #endif
    // craters are dug through it
    cover *= smoothstep(0.42, 0.66, vColor.r);
    winSnow = smoothstep(0.40, 0.82, cover);
    // what isn't snow is wet: darker, and shiny enough to catch the lamps
    float wet = 1.0 - winSnow;
    diffuseColor.rgb *= mix(1.0, 0.8, wet);
    #ifdef STANDARD
      roughnessFactor = mix(roughnessFactor, 0.34 + nB.r * 0.22, wet * WIN_WET);
    #endif
    vec3 snowCol = mix(vec3(0.60, 0.61, 0.64), vec3(0.84, 0.885, 0.95), smoothstep(0.35, 1.0, cover));
  #else
    vec3 on = normalize(vWinN);
    #ifdef DOUBLE_SIDED
      on *= faceDirection;
    #endif
    wq = vWinO.xz + vWinO.y * vec2(0.31, 0.17);
    vec4 nA = texture2D(uWinNoise, wq * 0.083);
    vec4 nB = texture2D(uWinNoise, wq * 0.61);
    float nz = nA.r * 0.5 + nB.r * 0.5;
    cover = on.y + (nz - 0.5) * 0.5;
    #ifdef WIN_FIR
      vec2 fq = vWinO.xz * 1.9 + vWinO.y * vec2(1.3, -0.9);
      vec4 nC = texture2D(uWinNoise, fq * vec2(1.0, 0.36)), nD = texture2D(uWinNoise, fq.yx * vec2(1.7, 0.5) + 0.4);
      float needle = nC.r * 0.5 + nD.r * 0.5;
      diffuseColor.rgb *= mix(vec3(0.38, 0.42, 0.45), vec3(1.75, 1.6, 1.15), smoothstep(0.25, 0.75, needle));
      normal = normalize(normal + (viewMatrix * vec4(nC.g - 0.5, 0.0, nD.g - 0.5, 0.0)).xyz * 1.5);
      cover = on.y * 0.5 + (nA.r - 0.5) * 0.42 + (needle - 0.5) * 0.95 + 0.03;
    #endif
    #ifdef WIN_PAINT
      cover = 0.42 + (nz - 0.5) * 1.3;
    #endif
    winSnow = smoothstep(0.38, 0.56, cover);
    // a shadow line where it stops
    diffuseColor.rgb *= 1.0 - 0.3 * smoothstep(0.22, 0.4, cover) * (1.0 - winSnow);
    vec3 snowCol = vec3(0.84, 0.885, 0.95);
  #endif
  vec3 lumpy = nonPerturbedNormal - (viewMatrix * vec4(nA.g - 0.5, 0.0, nA.b - 0.5, 0.0)).xyz * 0.7 - (viewMatrix * vec4(nB.g - 0.5, 0.0, nB.b - 0.5, 0.0)).xyz * 0.5;
  normal = normalize(mix(normal, lumpy, winSnow));
  diffuseColor.rgb = mix(diffuseColor.rgb, snowCol, winSnow);
  #ifdef STANDARD
    roughnessFactor = mix(roughnessFactor, 0.86, winSnow);
    metalnessFactor *= 1.0 - winSnow;
  #endif
  #ifdef WIN_FINE
    // glints: single grains that catch the light as you move past
    float wd = length(vViewPosition);
    if (wd < 16.0) {
      float g = texelFetch(uWinNoise, ivec2(mod(floor(wq * 70.0), 256.0)), 0).a;
      float tw = fract(g * 37.0 + dot(normalize(vViewPosition), vec3(5.1, 3.7, 4.3)) * 2.2);
      totalEmissiveRadiance += vec3(0.75, 0.85, 1.0) * step(0.8, g) * pow(tw, 22.0) * winSnow * (1.0 - wd / 16.0) * 1.1;
    }
  #endif
}
#endif
#ifdef STANDARD
  vec3 winAlb = diffuseColor.rgb * (1.0 - metalnessFactor);
  float winGloss = 1.0 - roughnessFactor;
#else
  vec3 winAlb = diffuseColor.rgb;
  float winGloss = 0.0;
#endif
`;

const LAMPS = /* glsl */ `
#include <lights_fragment_end>
{
  vec3 wn = inverseTransformDirection(normal, viewMatrix);
  vec3 wv = normalize(cameraPosition - vWinP);
  float shin = exp2(2.0 + 7.0 * winGloss);
  vec3 dif = vec3(0.0), spc = vec3(0.0);
  for (int i = 0; i < ${N_LAMPS}; i++) {
    vec3 L = uLampP[i].xyz - vWinP;
    float d2 = dot(L, L);
    float k = 1.0 - d2 * uLampC[i].w;
    if (k > 0.0) {
      vec3 l = L * inversesqrt(d2 + 1e-4);
      vec3 c = uLampC[i].rgb * (k * k * uLampP[i].w / (1.0 + d2 * 0.09));
      #ifndef WIN_GROUND
        dif += c * max(0.0, dot(wn, l) * 0.75 + 0.25);
      #endif
      spc += c * pow(max(0.0, dot(wn, normalize(l + wv))), shin) * (0.06 + winGloss * winGloss * 2.6);
    }
  }
  #ifdef WIN_GROUND
    dif += vWinGlow;
  #endif
  #ifdef WIN_FLOOD
    // lamps on the ground pointing up: brightest at the foot, and nothing on the tops of ledges
    dif += uFloodC.rgb * (0.16 + 0.84 * exp(-max(0.0, vWinP.y - uFloodY) / uFloodC.w)) * (0.12 + 0.88 * smoothstep(0.85, -0.15, wn.y));
  #endif
  #ifdef WIN_SEA
  {
    vec3 R = reflect(-wv, wn);
    R.y = abs(R.y);
    float fr = 0.025 + 0.975 * pow(1.0 - max(0.0, dot(wn, wv)), 5.0);
    spc += mix(winHaze(R), vec3(0.02, 0.04, 0.13), smoothstep(0.0, 0.5, R.y)) * fr * 0.85;
    float mg = max(0.0, dot(normalize(R), uWinMoon));
    spc += vec3(0.8, 0.88, 1.0) * (pow(mg, 160.0) * 3.2 + pow(mg, 18.0) * 0.09);
  }
  #endif
  reflectedLight.directDiffuse += dif * winAlb;
  reflectedLight.directSpecular += spc;
}
`;

const FOG = /* glsl */ `
#ifdef USE_FOG
  {
    #ifdef FOG_EXP2
      float ff = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      float ff = smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    vec3 fc = winHaze(vWinP - cameraPosition);
    #ifdef TONE_MAPPING
      fc = toneMapping(fc);
    #endif
    gl_FragColor.rgb = mix(gl_FragColor.rgb, linearToOutputTexel(vec4(fc, 1.0)).rgb, ff);
  }
#endif
`;

function surface(m: any): Surface {
  if (m.userData.win) return m.userData.win;
  if (m.polygonOffset && !m.transparent) return 'paint';
  if (m.transparent || (m.emissive && m.emissive.getHex() !== 0 && !m.emissiveMap)) return 'dry';
  return 'snow';
}

/** Floodlighting: linear r, g, b, the height it fades over, and the height it starts from. */
export type Flood = [number, number, number, number, number];

/** What makes one winter shader different from another. */
export const winterKey = (m: THREE.Material) => (XMAS ? `win|${surface(m)}${m.userData.flood ? '|f' : ''}${isSign(m) ? '|s' : ''}` : '');
const isSign = (m: any) => !!m.map?.userData.sign && !m.emissiveMap;

type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];

/** Extend a shader that's about to be compiled for `m`. */
export function winterize(m: THREE.Material, sh: Shader) {
  if (!XMAS) return;
  winterUniforms.uWinNoise.value ??= noiseTex();
  Object.assign(sh.uniforms, winterUniforms);
  const s = surface(m);
  const defs: string[] = [];
  if (s !== 'dry' && s !== 'sea') defs.push('WIN_SNOW');
  if (s === 'rock' || s === 'fir' || s === 'paint' || s === 'sea') defs.push(`WIN_${s.toUpperCase()}`);
  if (isSign(m)) defs.push('WIN_SIGN');
  if (s === 'road' || s === 'pave') defs.push('WIN_GROUND', `WIN_WET ${s === 'road' ? '1.0' : '0.75'}`);
  if (s === 'road') defs.push('WIN_ROAD');
  const fl = m.userData.flood as Flood | undefined;
  if (fl) {
    defs.push('WIN_FLOOD');
    sh.uniforms.uFloodC = { value: new THREE.Vector4(fl[0], fl[1], fl[2], fl[3]) };
    sh.uniforms.uFloodY = { value: fl[4] };
  }
  if (!PLATFORM.mobile) defs.push('WIN_FINE');
  const head = defs.map((d) => `#define ${d}\n`).join('');
  sh.vertexShader = head + sh.vertexShader.replace('#include <common>', VERT_PARS).replace('#include <fog_vertex>', VERT);
  sh.fragmentShader = head + sh.fragmentShader
    .replace('#include <common>', FRAG_PARS)
    .replace('#include <normal_fragment_maps>', SNOW)
    .replace('#include <lights_fragment_end>', LAMPS)
    .replace('#include <fog_fragment>', FOG);
}

if (XMAS) {
  // on the prototypes, so copies of a material get it too
  for (const C of [THREE.MeshStandardMaterial, THREE.MeshLambertMaterial]) {
    C.prototype.onBeforeCompile = function (this: THREE.Material, sh: Shader) {
      winterize(this, sh);
    };
    C.prototype.customProgramCacheKey = function (this: THREE.Material) {
      return winterKey(this);
    };
  }
}

// ------------------------------------------------------------------ keeping things dry
let dryDepth = 0;
/** Anything whose materials are fetched while `make` runs gets no snow on it. */
export function dry<T>(make: () => T): T {
  if (!XMAS) return make();
  dryDepth++;
  try {
    return make();
  } finally {
    dryDepth--;
  }
}
export const isDry = () => dryDepth > 0;

const dryCopies = new WeakMap<THREE.Material, THREE.Material>();
/** A copy of a material that snow doesn't stick to. */
export function dryOf<T extends THREE.Material>(m: T): T {
  if (!XMAS || m.userData.win === 'dry' || m.userData.vc) return m;
  let d = dryCopies.get(m);
  if (!d) {
    d = m.clone();
    d.userData.win = 'dry';
    dryCopies.set(m, d);
  }
  return d as T;
}
