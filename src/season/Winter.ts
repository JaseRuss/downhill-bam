import * as THREE from 'three';
import { PLATFORM } from '../core/Platform';
import { noiseTex } from '../art/Noise';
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
#ifdef WIN_SNOW
  varying vec3 vWinO;
  varying vec3 vWinN;
#endif
#ifdef WIN_GROUND
  attribute vec3 glow;
  varying vec3 vWinGlow;
#endif
`;

const VERT = /* glsl */ `
#include <fog_vertex>
{
  #ifdef WIN_SNOW
    vWinO = position;
    vWinN = normal;
    #ifdef USE_INSTANCING
      mat3 im = mat3(instanceMatrix);
      vWinN = im * (normal / vec3(dot(im[0], im[0]), dot(im[1], im[1]), dot(im[2], im[2])));
      vWinO = (instanceMatrix * vec4(transformed, 1.0)).xyz;
    #endif
  #endif
  #ifdef WIN_GROUND
    vWinGlow = glow;
  #endif
}
`;

const FRAG_PARS = /* glsl */ `
#include <common>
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
  /** One shoe to a stride, heel and sole, going one way or the other. */
  float footprint(vec2 p, float seed, float keen) {
    vec2 c = vec2(0.46, 0.74), id = floor(p / c), q = p - (id + 0.5) * c;
    float a = fract(sin(dot(id, vec2(127.1, 311.7)) + seed) * 43758.5453), b = fract(a * 57.31), e = fract(a * 911.7);
    if (e > keen * 0.92) return 0.0;
    q -= (vec2(a, b) - 0.5) * vec2(0.24, 0.40);
    float t = (b - 0.5) * 0.9, cs = cos(t), sn = sin(t);
    q = vec2(cs * q.x - sn * q.y, sn * q.x + cs * q.y);
    if (a > 0.5) q.y = -q.y;
    q.x -= 0.012 * sin(q.y * 14.0) * (e > 0.45 ? 1.0 : -1.0);
    float w = 0.031 + 0.015 * smoothstep(-0.03, 0.06, q.y), d = length(vec2(q.x / w, max(0.0, abs(q.y) - 0.098) / 0.042));
    float instep = (q.y + 0.032) / 0.024;
    return (1.0 - smoothstep(0.6, 1.15, d)) * (1.0 - 0.45 * exp(-instep * instep));
  }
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
    // the street: ru.x across it, ru.y along it, in metres; ek is the way out from the kerb
    vec2 ru = vRoad.xy;
    float ek = vRoad.z;
    wq = vWinO.xz;
    // turned off the street's own line, so the pattern never repeats straight down it
    vec4 nA = texture2D(uWinNoise, mat2(0.80, 0.60, -0.60, 0.80) * wq * 0.083);
    vec4 nB = texture2D(uWinNoise, mat2(0.92, -0.39, 0.39, 0.92) * wq * 0.61);
    float nz = nA.r * 0.55 + nB.r * 0.45;
    float lum = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
    // the joints between the setts hold snow after the tops have worn clear
    float joint = 1.0 - smoothstep(0.035, 0.12, lum);
    float dirt, bank = 0.0; // how grubby it is, and how much of it is heaped up
    #ifdef WIN_ROAD
      // whatever's driven on is drawn out along the road
      vec4 nS = texture2D(uWinNoise, vec2(ru.x * 0.83, ru.y * 0.041));
      vec2 way = texture2D(uWinNoise, vec2(0.37, ru.y * 0.011)).rb - 0.5;
      float broad = texture2D(uWinNoise, wq.yx * 0.0217 + 0.3).r;
      // two ruts in each lane, not everyone keeping quite to the same ones
      float lane = vRoad.w * 0.5;
      float t1 = abs(abs(abs(ru.x + way.x * 0.7) - lane) - 0.82), t2 = abs(abs(abs(ru.x - way.y * 1.1 + 0.12) - lane) - 0.74);
      float rut = 1.0 - smoothstep(0.12, 0.46, t1 + (nS.r - 0.5) * 0.22 + (nB.r - 0.5) * 0.10);
      rut = max(rut, 0.75 * (1.0 - smoothstep(0.06, 0.34, t2 + (nS.r - 0.5) * 0.26 + (nB.r - 0.5) * 0.10)));
      // thin where it's been scattered between them, thicker down the crown of the road
      cover = 0.50 + 0.22 * (1.0 - smoothstep(0.2, 0.9, abs(ru.x + way.x * 0.6))) + (broad - 0.5) * 0.55 + (nS.r - 0.5) * 0.42 + (nz - 0.5) * 0.42;
      cover = mix(cover, 0.02 + (nS.r - 0.5) * 0.3 + (broad - 0.5) * 0.2, rut) + joint * 0.22;
      // and what the plough put by the kerb
      float in0 = ek + (nA.r - 0.5) * 0.55 + (nB.r - 0.5) * 0.22;
      bank = smoothstep(-1.15, -0.62, in0);
      cover = mix(cover, 1.25, bank);
      dirt = 0.62 - 0.42 * bank + 0.35 * (nS.r - 0.5) + 0.4 * smoothstep(-0.5, -1.0, in0) * bank;
    #else
      // pavements: a trodden path down the middle, deeper at the kerb and against the walls
      float mid = (ek - vRoad.w) * 0.5; // how far this is from halfway between the kerb and the wall
      float wide = 0.45 + 0.42 * max(0.0, ek + vRoad.w - 2.2), off = abs(mid) + (nA.r - 0.5) * 0.7 + (nB.r - 0.5) * 0.2;
      float path = 1.0 - smoothstep(wide * 0.45, wide + 0.55, off);
      cover = mix(1.12, 0.56, path) + (nz - 0.5) * 0.46 + joint * 0.16;
      dirt = 0.42 * path;
      // footprints: all through each other on the path, one by one at the sides
      float fw = max(fwidth(ru.x), fwidth(ru.y)), clear = 1.0 - smoothstep(0.018, 0.05, fw);
      if (clear > 0.0) {
        float keen = 1.0 - smoothstep(wide * 0.7 + 0.2, wide + 1.3, abs(mid));
        float pr = max(footprint(ru, 0.0, keen), max(footprint(ru + vec2(0.19, 0.37), 7.0, keen), footprint(ru * vec2(1.0, -1.0) + vec2(0.31, 0.13), 13.0, keen))) * clear;
        cover -= pr * mix(0.26, 0.38, path);
        dirt += pr * 0.3;
      }
    #endif
    // craters are dug through it
    cover *= smoothstep(0.42, 0.62, vColor.r);
    #ifdef WIN_ROAD
      cover *= 1.0 - min(1.0, gBare);
    #endif
    winSnow = smoothstep(0.36, 0.60, cover);
    // what isn't snow is wet: darker, and shiny enough to catch the lamps. Between the two, slush
    float wet = 1.0 - winSnow, slush = smoothstep(0.14, 0.40, cover) * wet;
    diffuseColor.rgb = mix(diffuseColor.rgb * mix(1.0, 0.72, wet), vec3(0.235, 0.235, 0.245), slush * 0.62);
    #ifdef STANDARD
      // slush doesn't shine, so the moon's reflection dies away before it gets to the snow
      roughnessFactor = mix(max(roughnessFactor, 0.8 * slush), 0.36 + nB.r * 0.24 + nA.r * 0.1, wet * WIN_WET * (1.0 - 0.9 * smoothstep(0.02, 0.3, cover)));
    #endif
    vec3 snowCol = mix(vec3(0.84, 0.885, 0.95), vec3(0.47, 0.465, 0.475), clamp(dirt, 0.0, 1.0) * (1.0 - 0.55 * smoothstep(0.6, 1.1, cover)));
    // how deep it lies, for the light to pick out: lumps, the lip of a rut, the bank by the kerb
    float deep = 0.022 * smoothstep(0.30, 0.95, cover) + bank * (0.05 + 0.035 * nB.r) + 0.012 * nB.r * winSnow;
    float seen = 1.0 - smoothstep(0.03, 0.16, fwidth(wq.x) + fwidth(wq.y));
    if (seen > 0.0) {
      vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, nonPerturbedNormal), r2 = cross(nonPerturbedNormal, px);
      float det = dot(px, r1);
      vec3 tilt = sign(det) * (dFdx(deep) * r1 + dFdy(deep) * r2);
      normal = normalize(normal - clamp(tilt / max(abs(det), 1e-7), -1.2, 1.2) * seen * smoothstep(0.1, 0.4, cover));
    }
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
  #ifdef WIN_GROUND
    normal = normalize(mix(normal, normal + (lumpy - nonPerturbedNormal) * 0.45, winSnow));
  #else
    normal = normalize(mix(normal, lumpy, winSnow));
  #endif
  diffuseColor.rgb = mix(diffuseColor.rgb, snowCol, winSnow);
  #ifdef STANDARD
    roughnessFactor = mix(roughnessFactor, 0.86, winSnow);
    metalnessFactor *= 1.0 - winSnow;
  #endif
  #ifdef WIN_FINE
    // glints: single grains that catch the light as you move past, one here and there
    float wd = length(vViewPosition);
    if (wd < 11.0) {
      float g = texelFetch(uWinNoise, ivec2(mod(floor(wq * 130.0), 256.0)), 0).a, flat_ = inverseTransformDirection(nonPerturbedNormal, viewMatrix).y;
      float tw = fract(g * 37.0 + dot(normalize(vViewPosition), vec3(5.1, 3.7, 4.3)) * 2.2);
      totalEmissiveRadiance += vec3(0.75, 0.85, 1.0) * step(0.972, g) * pow(tw, 14.0) * winSnow * winSnow * (1.0 - wd / 11.0) * smoothstep(0.55, 0.9, flat_) * 0.8;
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
    // one every six metres or so along the foot of the wall, each a cone that spreads as it climbs
    {
      float up = max(0.0, vWinP.y - uFloodY);
      vec2 a = (abs(fract(vWinP.zx / 6.4) - 0.5) * 6.4) / (0.9 + 0.36 * up), fan = exp(-a * a), w2 = wn.xz * wn.xz + 1e-3;
      float cone = dot(fan, w2) / (w2.x + w2.y), far = exp(-up / uFloodC.w);
      float wash = 0.1 + far * mix(0.34, 1.06, cone) * smoothstep(-0.6, 1.2, up);
      dif += uFloodC.rgb * vec3(1.0, 0.94 + 0.06 * far, 0.88 + 0.12 * far) * wash * (0.12 + 0.88 * smoothstep(0.85, -0.15, wn.y));
    }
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
    .replace('#include <lights_fragment_end>', LAMPS);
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
