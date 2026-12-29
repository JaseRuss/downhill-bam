import * as THREE from 'three';
import { PLATFORM } from '../core/Platform';
import { XMAS } from '../season/Season';
import { winterize, winterKey } from '../season/Winter';
import { noiseTex } from './Noise';
import { SKY_DATA } from './skydata';

/**
 * How everything in the world is lit, on top of three.js's own materials:
 *
 *  - light from the sky is cut down by whatever stands around (a street is a canyon), and light that
 *    comes off sunny walls and paving fills in the shade. Both are read from two small maps of the
 *    town, worked out when a course is built (see Light.ts);
 *  - beyond the shadow map's reach, shadows come from a map of how high the sun has got up each wall;
 *  - haze thickens downhill and glows towards the sun;
 *  - scanned surfaces carry bumps and roughness in one texture, and glint less the smaller they get;
 *  - big surfaces are weathered in patches metres across, so no texture is seen to repeat;
 *  - the picture is written in a squeezed range and developed afterwards (see Post.ts).
 */

// ------------------------------------------------------------------ the weather
/** Direction to the sun (or, at Christmas, to the moon that lights the street). */
export const SUN_DIR = XMAS ? new THREE.Vector3(0.16, 0.62, 1).normalize() : new THREE.Vector3(-0.3, 0.6, -0.78).normalize();

const SKY = SKY_DATA[XMAS ? 'dusk' : 'day'];
const col = (c: readonly number[]) => new THREE.Color().setRGB(c[0], c[1], c[2], THREE.LinearSRGBColorSpace);
/** What the sun (or the moon) gives, square on. The sky is in the same units: see tools/sky. */
export const SUN_LIGHT = XMAS ? col([0.5, 0.62, 1.0]) : col([7.1, 6.2, 4.9]);
/** How far the lens is opened. */
export const EXPOSURE = XMAS ? 1.4 : 1.35;
/** Where the haze glows: under the sun, or where it's just gone down. */
const LOW_SUN = XMAS ? new THREE.Vector2(-0.42, -0.9) : new THREE.Vector2(SUN_DIR.x, SUN_DIR.z);
export const AIR = {
  haze: col(SKY.haze), glow: col(SKY.glow), power: SKY.power, dir: LOW_SUN.normalize(),
  density: XMAS ? 0.0021 : 0.0011, fall: 70, base: 0,
};

const f = (x: number) => (Number.isInteger(x) ? `${x}.0` : `${+x.toFixed(6)}`);
const v3 = (c: THREE.Color) => `vec3(${f(c.r)}, ${f(c.g)}, ${f(c.b)})`;

/** The colour the air takes looking along `dir`: the sky meets the land in it. */
export const AIR_GLSL = /* glsl */ `
  vec3 airColor(vec3 dir) {
    float k = max(0.0, dot(normalize(dir.xz + 1e-5), vec2(${f(AIR.dir.x)}, ${f(AIR.dir.y)})));
    return mix(${v3(AIR.haze)}, ${v3(AIR.glow)}, pow(k, ${f(AIR.power)}));
  }
  /** How much of what's at \`d\` (from the camera at height \`y0\`) is lost in the air. */
  float airAmount(vec3 d, float y0, float density) {
    float dist = length(d), a = d.y / ${f(AIR.fall)};
    float k = abs(a) < 0.01 ? 1.0 - a * 0.5 : (1.0 - exp(-a)) / a;
    float t = density * dist * clamp(exp(-(y0 - ${f(AIR.base)}) / ${f(AIR.fall)}) * k * 1.6, 0.2, 2.2);
    return 1.0 - exp(-t * (0.35 + 0.65 * min(1.0, t * 1.4)));
  }
`;

// haze goes on before the picture is developed, whatever kind of material it is
const C = THREE.ShaderChunk as unknown as Record<string, string>;
C.fog_pars_vertex = /* glsl */ `
#ifdef USE_FOG
  varying vec3 vAir;
#endif
`;
C.fog_vertex = /* glsl */ `
#ifdef USE_FOG
  vAir = mvPosition.xyz;
#endif
`;
C.fog_pars_fragment = /* glsl */ `
#ifdef USE_FOG
  uniform vec3 fogColor;
  uniform float fogDensity;
  varying vec3 vAir;
  ${AIR_GLSL}
  vec3 throughAir(vec3 c) {
    vec3 d = vAir * mat3(viewMatrix);
    float lost = airAmount(d, cameraPosition.y, fogDensity);
    #ifdef HORIZON
      lost = min(lost, 0.80); // the hills across the Firth never quite go
    #endif
    return mix(c, airColor(d), lost);
  }
#endif
`;
C.fog_fragment = '';
C.opaque_fragment = `${C.opaque_fragment}
#ifdef USE_FOG
  gl_FragColor.rgb = throughAir(gl_FragColor.rgb);
#endif
`;

// ------------------------------------------------------------------ developing the picture
/**
 * A film curve (Uchimura's), with a touch of colour lost in the brightest parts. Written out twice:
 * here for phones, which draw straight to the screen, and in Post.ts for everything else.
 */
export const FILM_GLSL = /* glsl */ `
  vec3 filmCurve(vec3 x) {
    const float P = 1.0, a = 1.06, m = 0.2, l = 0.38, c = 1.14, b = 0.0;
    const float l0 = ((P - m) * l) / a, S0 = m + l0, S1 = m + a * l0, C2 = (a * P) / (P - S1), CP = -C2 / P;
    vec3 w0 = 1.0 - smoothstep(0.0, m, x), w2 = step(m + l0, x), w1 = 1.0 - w0 - w2;
    vec3 T = m * pow(max(x, 1e-6) / m, vec3(c)) + b, S = P - (P - S1) * exp(CP * (x - S0)), L = m + a * (x - m);
    return T * w0 + L * w1 + S * w2;
  }
  vec3 develop(vec3 c) {
    float pk = max(c.r, max(c.g, c.b));
    float grey = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(c, vec3(grey), 0.55 * smoothstep(1.0, 9.0, pk));
    return clamp(filmCurve(c), 0.0, 1.0);
  }
`;
// exposure below zero means "squeeze it": the brightest channel goes from 0..inf to 0..1, and Post.ts undoes that
C.tonemapping_pars_fragment = C.tonemapping_pars_fragment.replace(
  'vec3 CustomToneMapping( vec3 color ) { return color; }',
  /* glsl */ `
  ${FILM_GLSL}
  vec3 CustomToneMapping(vec3 color) {
    color = max(color, 0.0);
    if (toneMappingExposure < 0.0) return color / (1.0 + max(color.r, max(color.g, color.b)));
    return develop(color * toneMappingExposure);
  }`,
);

/**
 * Light laid over the picture: glows, sparks, flakes that shine. In the squeezed picture adding is
 * done like this, so a hundred fairy lights on top of each other stay fairy lights.
 */
export const GLOWING: THREE.MaterialParameters = {
  transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor,
};

// ------------------------------------------------------------------ light
const flat = (px: number[]) => {
  const t = new THREE.DataTexture(new Uint8Array(px), 1, 1, THREE.RGBAFormat);
  t.needsUpdate = true;
  return t;
};
/** Until a course's light has been worked out: open sky all round. */
const OPEN = { a: flat([0, 0, 0, 0]), b: flat([60, 58, 54, 0]), s: flat([0, 0, 0, 0]) };

export const lightUniforms = {
  uNoise: { value: null as THREE.Texture | null },
  /** Sine of the horizon all round, its lean (x, z), and how tall the surroundings are. */
  uGiA: { value: OPEN.a as THREE.Texture },
  /** Light coming off the surroundings, and the height of the ground. */
  uGiB: { value: OPEN.b as THREE.Texture },
  /** How high the sun's shadow reaches, and how soft its edge is. */
  uSunH: { value: OPEN.s as THREE.Texture },
  /** Origin x, z and 1 / size of the area the maps cover. */
  uGiBox: { value: new THREE.Vector4(1e6, 1e6, 1, 1) },
};
export function clearLight() {
  lightUniforms.uGiA.value = OPEN.a;
  lightUniforms.uGiB.value = OPEN.b;
  lightUniforms.uSunH.value = OPEN.s;
  lightUniforms.uGiBox.value.set(1e6, 1e6, 1, 1);
}

// the sun, past the edge of the near shadow map
C.lights_fragment_begin = C.lights_fragment_begin.replace(
  'getDirectionalLightInfo( directionalLight, directLight );',
  /* glsl */ `getDirectionalLightInfo( directionalLight, directLight );
		#ifdef SHADE
			#if UNROLLED_LOOP_INDEX == 0
				directLight.color *= farSun( vWinP + inverseTransformDirection( geometryNormal, viewMatrix ) * 0.8, vDirectionalShadowCoordNear() );
			#endif
		#endif`,
);

// slate, stone and harling don't turn to mirrors seen edge-on (the street does, a little, with the sun on it)
C.lights_physical_fragment = `${C.lights_physical_fragment}
#if defined(SHADE) && !defined(GROUND)
  material.specularF90 = mix(material.specularF90, 0.22, smoothstep(0.42, 0.72, roughnessFactor) * (1.0 - metalnessFactor));
#endif
`;

// what the sky gives comes from the light probe, for every kind of material: reflections only from the map
C.lights_fragment_maps = C.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometryNormal );', '');

const VERT_PARS = /* glsl */ `
#include <common>
varying vec3 vWinP;
#ifdef GROUND
  attribute vec4 aRoad;
  varying vec4 vRoad;
  #ifdef GROUND_ROAD
    attribute vec3 aMark;
    varying vec3 vMark;
  #endif
#endif
`;
const VERT = /* glsl */ `
{
  vec4 wp = vec4(transformed, 1.0);
  #ifdef USE_BATCHING
    wp = batchingMatrix * wp;
  #endif
  #ifdef USE_INSTANCING
    wp = instanceMatrix * wp;
  #endif
  vWinP = (modelMatrix * wp).xyz;
  #ifdef GROUND
    vRoad = aRoad;
    #ifdef GROUND_ROAD
      vMark = aMark;
    #endif
  #endif
  #ifdef TINTED
    // tints are kept as square roots, over twice their range
    vColor.rgb *= vColor.rgb * 2.0;
  #endif
}
#include <fog_vertex>
`;

/** Reads the maps of the street's light. Needs `lightUniforms`. */
export const LIGHT_GLSL = /* glsl */ `
uniform sampler2D uNoise;
uniform sampler2D uGiA;
uniform sampler2D uGiB;
uniform sampler2D uSunH;
uniform vec4 uGiBox;
float farSun(vec3 p, float near) {
  if (near >= 1.0) return 1.0;
  vec2 uv = (p.xz - uGiBox.xy) * uGiBox.zw;
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 1.0;
  vec2 h = texture2D(uSunH, uv).rg;
  return mix(smoothstep(h.x - 0.25 - h.y, h.x + 0.35 + h.y, p.y), 1.0, near);
}
/** What reaches a surface here: x = share of the sky's light, yzw = light off the surroundings. */
vec4 streetLight(vec3 p, vec3 n) {
  vec2 uv = (p.xz + n.xz * 1.7 - uGiBox.xy) * uGiBox.zw;
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec4(1.0, ${XMAS ? 'vec3(0.05, 0.055, 0.09)' : 'vec3(0.20, 0.19, 0.17)'});
  vec4 a = texture2D(uGiA, uv), b = texture2D(uGiB, uv);
  vec2 lean = a.yz;
  float up = clamp(1.0 - (p.y - b.w) / max(a.w, 1.0), 0.0, 1.0);
  float hl = length(n.xz);
  float s = clamp(mix(sqrt(a.x * a.x + dot(lean, lean) * 0.5), a.x + dot(lean, n.xz / max(hl, 1e-3)), smoothstep(0.2, 0.75, hl)), 0.0, 0.985);
  float t = s / sqrt(1.0 - s * s) * up;
  s = t / sqrt(1.0 + t * t);
  float flatV = 1.0 - s * s, wallV = 1.0 - s;
  float vis = mix(flatV, wallV, smoothstep(0.2, 0.75, hl));
  // looking level, half of what's in view is street; looking up, only what stands above the skyline
  float seen = mix(1.0 - flatV, 0.5 + 0.5 * (1.0 - wallV), smoothstep(0.2, 0.75, hl));
  seen = mix(seen, 1.0, smoothstep(-0.2, -0.9, n.y));
  return vec4(vis, b.rgb * seen);
}
`;

const FRAG_PARS = /* glsl */ `
#include <common>
varying vec3 vWinP;
#ifdef GROUND
  varying vec4 vRoad;
  #ifdef GROUND_ROAD
    varying vec3 vMark;
    /** A line this far from its middle, w wide either way, as much of the pixel as it covers. */
    float gBare = 0.0; // how far something keeps the snow off
    float ln(float d, float w) { float f = fwidth(d) + 1e-4; return clamp((w - abs(d)) / f + 0.5, 0.0, 1.0) * min(1.0, w * 2.0 / f); }
    float ln2(float d, float w, float f) { return clamp((w - abs(d)) / f + 0.5, 0.0, 1.0) * min(1.0, w * 2.0 / f); }
  #endif
#endif
${LIGHT_GLSL}
`;

const NR = /* glsl */ `
#ifdef PACKED_NR
  vec4 nrT = texture2D(normalMap, vNormalMapUv);
  float roughnessFactor = roughness * nrT.b;
  {
    // bumps too small to see still scatter the light
    float l = clamp(length(vec3(nrT.xy * 2.0 - 1.0, nrT.w)), 0.3, 1.0), r2 = roughnessFactor * roughnessFactor;
    roughnessFactor = sqrt(sqrt(min(1.0, r2 * r2 + min(0.35, 0.9 * (1.0 - l) / l))));
  }
#else
  #include <roughnessmap_fragment>
#endif
`;

const MAPS = /* glsl */ `
#ifdef PACKED_NR
  {
    vec3 mapN = vec3(nrT.xy * 2.0 - 1.0, 0.0);
    mapN.xy *= normalScale;
    mapN.z = sqrt(max(0.05, 1.0 - dot(mapN.xy, mapN.xy)));
    normal = normalize(tbn * mapN);
  }
#else
  #include <normal_fragment_maps>
#endif
#ifdef WEATHERED
{
  // patches of lighter and darker, metres across, laid over the wall or the ground
  vec2 wq = abs(nonPerturbedNormal.y) > 2.0 ? vWinP.xz : vec2(vWinP.x + vWinP.z * 0.83, vWinP.y * 1.3 + (vWinP.z - vWinP.x) * 0.21);
  #ifdef GROUND
    wq = vWinP.xz;
  #endif
  vec4 w1 = texture2D(uNoise, wq * 0.0173), w2 = texture2D(uNoise, mat2(0.8, 0.6, -0.6, 0.8) * wq * 0.071 + 0.31);
  float w = (w1.r - 0.5) * 0.6 + (w2.r - 0.5) * 0.5;
  diffuseColor.rgb *= 1.0 + w * WEATHERED;
  diffuseColor.rgb *= 1.0 + vec3(0.05, 0.0, -0.07) * (w1.g - 0.5 + w2.b - 0.5) * 2.0;
}
#endif
#ifdef SOOT
{
  // a hundred years of coal fires: the darker blocks took it worst, and it runs down in streaks
  vec3 gn = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
  vec2 sq = vec2(vWinP.x * gn.z - vWinP.z * gn.x, vWinP.y);
  float s1 = texture2D(uNoise, sq * 0.031 + 0.17).r, s2 = texture2D(uNoise, sq * vec2(0.27, 0.035) + 0.4).r;
  float mean = dot(texture2D(map, vMapUv, 6.0).rgb, vec3(0.3, 0.59, 0.11)), here = dot(texture2D(map, vMapUv, 1.0).rgb, vec3(0.3, 0.59, 0.11));
  float took = s1 * 0.55 + s2 * 0.45 + (1.0 - here / max(mean, 0.01)) * 0.7 + (SOOT - 0.5) * 0.9;
  float soot = smoothstep(0.42, 0.92, took) * min(1.0, SOOT * 1.5);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))) * vec3(0.33, 0.32, 0.315), soot);
}
#endif
#ifdef BRONZE
{
  // the shape's own shading, off a base colour of mid grey
  float sh = clamp(diffuseColor.g / 0.2159, 0.25, 1.3), up = inverseTransformDirection(normal, viewMatrix).y;
  float a1 = texture2D(uNoise, vec2(vWinP.x + vWinP.z, vWinP.y * 0.22) * 0.83).r, a2 = texture2D(uNoise, vec2(vWinP.z - vWinP.x, vWinP.y) * 0.47 + 0.3).g;
  // rain settles on the shoulders and runs down from there in streaks
  float a3 = texture2D(uNoise, vec2(vWinP.x + vWinP.z, vWinP.y * 0.3) * 2.9 + 0.6).b;
  float wet = a1 * 0.5 + a2 * 0.2 + a3 * 0.3 + 0.3 * max(up, 0.0) - 0.12 * max(-up, 0.0) + 0.16 * (1.0 - sh);
  float green = 0.85 * smoothstep(0.5, 0.74, wet);
  // near black where it's sheltered, brown where the weather and hands have kept it bare, verdigris in the runs
  vec3 bare = mix(vec3(0.034, 0.027, 0.021), vec3(0.092, 0.062, 0.036), smoothstep(0.35, 0.6, a2 * 0.7 + 0.3 * a3));
  diffuseColor.rgb = mix(bare, vec3(0.135, 0.225, 0.185) * (0.75 + 0.5 * a3), green) * mix(0.45, 1.0, sh);
  roughnessFactor = mix(0.36, 0.85, green);
  metalnessFactor = mix(0.65, 0.05, green);
}
#endif
#ifdef GROUND
{
  float gx = vRoad.x, gy = vRoad.y, gd = vRoad.z, ge = vRoad.w;
  vec4 g1 = texture2D(uNoise, vec2(gx * 0.11, gy * 0.019)), g2 = texture2D(uNoise, vec2(gx, gy) * 0.33 + 0.2);
  #ifdef GROUND_ROAD
    float hw = ge, lane = abs(abs(gx) - hw * 0.5) + (g1.r - 0.5) * 0.5;
    float track = 1.0 - smoothstep(0.12, 0.5, abs(lane - 0.78));
    float drip = 1.0 - smoothstep(0.1, 0.6, lane);
    float gut = smoothstep(-0.75, -0.04, gd + (g2.r - 0.5) * 0.4);
    #ifdef GROUND_TAR
      diffuseColor.rgb *= 1.0 + 0.10 * track - 0.16 * drip * smoothstep(0.3, 0.8, g1.r);
      roughnessFactor *= 1.0 - 0.10 * track;
      // where it's been dug up and filled in again
      float cell = floor(gy / 9.0), h1 = fract(sin(cell * 91.7 + step(0.0, gx) * 17.3) * 43758.5), h2 = fract(h1 * 57.3), h3 = fract(h1 * 911.1);
      if (h1 > 0.62) {
        vec2 c = vec2((h2 - 0.5) * hw * 0.9 + (gx > 0.0 ? hw * 0.45 : -hw * 0.45), (cell + 0.5) * 9.0 + (h3 - 0.5) * 4.0);
        vec2 q = abs(vec2(gx, gy) - c) - vec2(0.35 + h3 * 0.9, 0.7 + h2 * 2.4);
        float e = max(q.x, q.y) + (g2.r - 0.5) * 0.03;
        diffuseColor.rgb *= 1.0 - (h3 > 0.5 ? 0.27 : 0.12) * (1.0 - smoothstep(-0.01, 0.01, e));
        diffuseColor.rgb *= 1.0 - 0.45 * (1.0 - smoothstep(0.015, 0.045, abs(e)));
      }
    #else
      diffuseColor.rgb *= 1.0 + 0.09 * track - 0.10 * drip * g1.r;
      roughnessFactor *= 1.0 - 0.16 * track;
    #endif
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.60, 0.56, 0.50), gut * (0.55 + 0.45 * g2.r));
    {
      // ironwork: a gully by the kerb every so often, and the odd manhole
      vec2 fw = fwidth(vRoad.xy) + 1e-4;
      float gc = floor(gy / 23.0), gh = fract(sin(gc * 37.7 + step(0.0, gx) * 91.3) * 43758.5);
      vec2 gq = vec2(gd + 0.30, gy - (gc + 0.2 + gh * 0.6) * 23.0), ga = abs(gq) - vec2(0.2, 0.22);
      float gf = max(fw.x, fw.y), gin = clamp(0.5 - max(ga.x, ga.y) / gf, 0.0, 1.0);
      float bars = mix(smoothstep(-0.2, 0.35, sin(gq.y * 78.0)), 0.55, smoothstep(0.012, 0.05, gf));
      bars = max(bars, clamp(0.5 + (max(ga.x, ga.y) + 0.035) / gf, 0.0, 1.0));
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.004), vec3(0.075, 0.07, 0.066), bars), gin);
      roughnessFactor = mix(roughnessFactor, mix(1.0, 0.5, bars), gin);
      float mc = floor(gy / 19.0 + 0.37), m1 = fract(sin(mc * 71.3) * 43758.5), m2 = fract(m1 * 77.7), m3 = fract(m1 * 517.0);
      if (m1 > 0.45) {
        vec2 q = vec2(gx - (m2 - 0.5) * hw * 1.1, gy - (mc - 0.37 + 0.3 + m3 * 0.4) * 19.0);
        float md = m3 > 0.45 ? length(q) - 0.32 : max(abs(q.x), abs(q.y)) - 0.3, cover = clamp(0.5 - md / gf, 0.0, 1.0);
        float tread = mix(step(0.0, sin(q.x * 90.0) * sin(q.y * 90.0)), 0.5, smoothstep(0.01, 0.04, gf));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.06, 0.057, 0.055) * (0.7 + 0.6 * tread), cover);
        diffuseColor.rgb *= 1.0 - 0.7 * ln2(md, 0.018, gf);
        roughnessFactor = mix(roughnessFactor, 0.42 + 0.2 * tread, cover);
      }
    }
    int kind = int(vMark.x + 0.5);
    if (kind > 0) {
      float yel = 0.0, whi = 0.0, cd = vMark.y, along = fwidth(gy) + 1e-4;
      if ((kind & 128) != 0) {
        // tram lines: a grooved rail either side, sealed into a slab of concrete a shade off the tarmac
        float tc = abs(abs(gx) - 2.4), tq = tc - 0.72, tf = fwidth(gx) + 1e-4;
        float slab = clamp(0.5 + (1.12 - tc) / tf, 0.0, 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.118, 0.113, 0.104) * (0.72 + 0.35 * g2.r + 0.25 * g1.g) + diffuseColor.rgb * 0.18, slab * 0.8);
        diffuseColor.rgb *= 1.0 - 0.4 * slab * ln2(mod(gy + 3.0, 6.0) - 3.0, 0.012, along) - 0.35 * ln2(tc - 1.12, 0.014, tf);
        diffuseColor.rgb *= 1.0 - 0.72 * ln2(tq, 0.075, tf);
        float head = ln2(tq - 0.014, 0.034, tf), slot = ln2(tq + 0.034, 0.014, tf);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.33, 0.32, 0.31), head);
        diffuseColor.rgb *= 1.0 - 0.9 * slot;
        roughnessFactor = mix(roughnessFactor, 0.3, head);
        gBare = max(head, slot) + 0.75 * ln2(tq, 0.1, tf);
        metalnessFactor = mix(metalnessFactor, 0.8, head);
        #ifdef USE_NORMALMAP
          normal = normalize(mix(normal, nonPerturbedNormal, head));
        #endif
      }
      bool route = (kind & 32) != 0, left = gx < 0.0;
      float zig = route && cd < 26.0 ? 1.0 : 0.0;
      if (((kind & 4) != 0 && left) || ((kind & 8) != 0 && !left)) yel = (ln(gd + 0.30, 0.03) + ln(gd + 0.42, 0.03)) * (1.0 - zig);
      float off = route ? smoothstep(3.76, 3.8, cd) : 1.0, dash = clamp((1.0 - abs(mod(gy, 6.0) - 3.0)) / along + 0.5, 0.0, 1.0);
      if ((kind & 1) != 0) whi = max(whi, ln(gx, 0.05) * mix(dash, clamp((2.0 - abs(mod(gy, 6.0) - 3.0)) / along + 0.5, 0.0, 1.0), step(cd, 30.0)) * off * (zig > 0.0 ? smoothstep(21.0, 21.1, cd) + step(cd, 5.0) : 1.0));
      if ((kind & 2) != 0) whi = max(whi, ln(abs(gx) - hw * 0.5, 0.05) * dash * off);
      if ((kind & 16) != 0 && left) {
        // parking down the left: a broken line, and a bar across at each end of a car's length
        float len = mod(gy, 6.0);
        whi = max(whi, ln(gd + 2.05, 0.04) * step(0.35, fract(gy * 1.0)) * 0.9);
      }
      if ((kind & 64) != 0 && left && gd < -0.02) {
        // a cycle lane: green chippings, gone thin where buses pull across it, with bikes stencilled on
        float in0 = hw - 1.75 + gx, grn = clamp(0.5 - in0 / (fwidth(gx) + 1e-4), 0.0, 1.0) * step(-hw, gx);
        float thin = smoothstep(0.2, 0.75, g1.r * 0.6 + g2.g * 0.5), grit = 0.75 + 0.5 * dot(diffuseColor.rgb, vec3(3.2));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.036, 0.135, 0.062) * grit, grn * (0.5 + 0.42 * thin));
        whi = max(whi, ln(in0, 0.05));
        vec2 b = vec2(gx + hw - 0.875, mod(gy, 20.0) - 10.0);
        if (abs(b.y) < 1.4 && abs(b.x) < 0.7) {
          // stretched along the road, so it looks right from the saddle
          vec2 e = vec2(b.y / 1.7, -b.x), f = fwidth(e) + 1e-4;
          float af = max(f.x, f.y), w = 0.036;
          #define SEG(A, B) (length(e - (A) - ((B) - (A)) * clamp(dot(e - (A), (B) - (A)) / dot((B) - (A), (B) - (A)), 0.0, 1.0)))
          float bd = min(abs(length(e - vec2(-0.36, -0.2)) - 0.235), abs(length(e - vec2(0.36, -0.2)) - 0.235));
          vec2 hub = vec2(-0.02, -0.2), seat = vec2(-0.13, 0.2), head = vec2(0.25, 0.2);
          bd = min(bd, min(SEG(vec2(-0.36, -0.2), hub), min(SEG(hub, seat), min(SEG(hub, head), SEG(vec2(-0.1, 0.13), head)))));
          bd = min(bd, min(SEG(vec2(0.36, -0.2), vec2(0.22, 0.32)), min(SEG(vec2(0.22, 0.32), vec2(0.34, 0.34)), min(SEG(vec2(-0.22, 0.22), vec2(-0.05, 0.22)), SEG(vec2(-0.36, -0.2), vec2(-0.11, 0.1))))));
          whi = max(whi, clamp(0.5 + (w - bd) / af, 0.0, 1.0));
        }
      }
      if (zig > 0.0) {
        // up to the crossing: zigzags, a line to stop at, and two rows of studs
        float t = fract(gy * 0.5), back = step(0.84, t), kd = abs(gx) - hw, run = smoothstep(5.0, 5.1, cd) * (1.0 - smoothstep(21.0, 21.1, cd));
        float w = mix(t / 0.84, (1.0 - t) / 0.16, back) * 0.36 - 0.18, lean = mix(0.21, 1.12, back), sq = sqrt(1.0 + lean * lean);
        float zf = fwidth(kd) + lean * along;
        whi = max(whi, ln2((gx + w) / sq, 0.05, zf / sq) * run * ((kind & 128) == 0 ? 1.0 : 0.0));
        run *= 1.0 - smoothstep(0.08, 0.2, abs(gd - kd)); // not across the mouth of a side street
        if ((kind & 64) == 0 || !left) whi = max(whi, ln2((kd + 0.52 + w) / sq, 0.05, zf / sq) * run);
        if (vMark.z > 0.5 ? left : !left) whi = max(whi, ln2(cd - 3.6, 0.11, along) * step(gd, -0.12));
        whi = max(whi, ln2(cd - 1.5, 0.05, along) * smoothstep(0.0, 0.1, 0.2 - abs(fract(gx * 2.0) - 0.5)) * step(gd, -0.1));
      }
      // give way at the mouths of the side streets
      if (route && gd < -0.35) whi = max(whi, max(ln(abs(gx) - hw - 0.12, 0.07), ln(abs(gx) - hw - 0.42, 0.07)) * step(0.33, fract(gy * 1.11)));
      // worn down to the stones where it's driven on
      float worn = smoothstep(0.16, 0.62, g2.r * 0.55 + g1.g * 0.35 + dot(diffuseColor.rgb, vec3(0.8)) - 0.12 * track);
      vec3 pc = diffuseColor.rgb * 0.5;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.60, 0.60, 0.57) * 0.82 + pc, whi * (0.35 + 0.6 * worn));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.42, 0.055) * 0.85 + pc * 0.5, yel * (0.35 + 0.6 * worn));
      roughnessFactor = mix(roughnessFactor, 0.62, max(whi, yel) * 0.7);
    }
  #else
    // grubby along the foot of the buildings, scuffed pale where folk walk
    float foot = 1.0 - smoothstep(0.05, 0.8, ge + (g2.r - 0.5) * 0.6);
    diffuseColor.rgb *= (1.0 - 0.34 * foot) * (1.0 + 0.10 * smoothstep(0.4, 1.4, gd) * smoothstep(0.6, 1.8, ge) * g1.r);
  #endif
}
#endif
`;

const GI = /* glsl */ `
#if defined(RE_IndirectDiffuse)
{
  vec3 wn = inverseTransformDirection(normal, viewMatrix);
  vec4 sl = streetLight(vWinP, wn);
  float shut = sl.x;
  irradiance = (irradiance * shut + sl.yzw * PI) * ${f(XMAS ? 1.08 : 1.32)};
  #ifdef FILL
    // people catch a bit more than the walls behind them do, or faces are lost in the shade
    irradiance *= 1.35;
  #endif
  iblIrradiance *= shut;
  #if defined(RE_IndirectSpecular)
    // what a shiny surface mirrors is the far side of the street until it's looking up past the roofs
    vec3 wr = inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix);
    float sky = clamp(streetLight(vWinP, normalize(vec3(wr.x, 0.0, wr.z) + 1e-4)).x, 0.0, 1.0);
    float open = smoothstep(1.0 - sky - 0.12, 1.0 - sky + 0.12, wr.y);
    radiance = mix(sl.yzw * 1.25, radiance, max(open, 0.0));
  #endif
}
#endif
#include <lights_fragment_end>
`;

/** Whether a fragment is inside the near shadow map (and how far): three.js has already worked out where. */
const NEAR = /* glsl */ `
#include <shadowmap_pars_fragment>
float vDirectionalShadowCoordNear() {
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    vec3 c = vDirectionalShadowCoord[0].xyz / vDirectionalShadowCoord[0].w;
    vec2 e = abs(c.xy - 0.5) * 2.0;
    return receiveShadow && c.z < 1.0 && c.z > 0.0 ? 1.0 - smoothstep(0.86, 0.98, max(e.x, e.y)) : 0.0;
  #else
    return 0.0;
  #endif
}
`;

type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];

/** Anything exactly this metallic is bronze that's stood out in the rain: brown-black, gone green where it's wet. */
export const BRONZE = 0.58;
const bronzed = (m: any) => m.metalness === BRONZE;

/** What sort of ground a material is, if any. */
const ground = (m: any) => m.userData.ground as 'setts' | 'tar' | 'pave' | undefined;
const weathered = (m: any): number => m.userData.weather ?? (m.userData.surface ? 0.42 : 0);

/** How sooty: 0.5 is any old wall in the town, 1 is the Scott Monument. */
const SOOTY: Partial<Record<string, number>> = { ashlar: 0.5, rubble: 0.5, dressed: 0.42, harl: 0.2 };
const sooty = (m: any): number => (m.map ? m.userData.soot ?? SOOTY[m.userData.surface] ?? 0 : 0);

/** What makes one shader different from another. */
export const shadeKey = (m: THREE.Material) => `sh|${m.userData.nr ? 'n' : ''}${m.userData.tinted ? 't' : ''}${m.userData.fill ? 'f' : ''}${bronzed(m) ? 'b' : ''}|${ground(m) ?? ''}|${weathered(m)}|${sooty(m)}|${winterKey(m)}`;

/** Extend a shader that's about to be compiled for `m`. */
export function shade(m: THREE.Material, sh: Shader) {
  winterize(m, sh);
  lightUniforms.uNoise.value ??= noiseTex();
  Object.assign(sh.uniforms, lightUniforms);
  const defs = ['SHADE'];
  if (m.userData.nr && (m as THREE.MeshStandardMaterial).normalMap) defs.push('PACKED_NR');
  const g = ground(m), w = weathered(m), so = sooty(m);
  if (m.userData.tinted) defs.push('TINTED');
  if (m.userData.fill) defs.push('FILL');
  if (bronzed(m)) defs.push('BRONZE');
  if (g) defs.push('GROUND');
  if (g === 'setts' || g === 'tar') defs.push('GROUND_ROAD');
  if (g === 'tar') defs.push('GROUND_TAR');
  if (w) defs.push(`WEATHERED ${f(w)}`);
  if (so) defs.push(`SOOT ${f(so)}`);
  const head = defs.map((d) => `#define ${d}\n`).join('');
  sh.vertexShader = head + sh.vertexShader.replace('#include <common>', VERT_PARS).replace('#include <fog_vertex>', VERT);
  let fs = sh.fragmentShader
    .replace('#include <common>', FRAG_PARS)
    .replace('#include <roughnessmap_fragment>', NR)
    .replace('#include <normal_fragment_maps>', MAPS)
    .replace('#include <lights_fragment_end>', GI);
  // shadows have to be declared before the lights that use them
  fs = fs.replace('#include <shadowmap_pars_fragment>', NEAR);
  sh.fragmentShader = head + fs;
}

// on the prototypes, so copies of a material get it too
for (const K of [THREE.MeshStandardMaterial, THREE.MeshLambertMaterial]) {
  K.prototype.onBeforeCompile = function (this: THREE.Material, sh: Shader) {
    shade(this, sh);
  };
  K.prototype.customProgramCacheKey = function (this: THREE.Material) {
    return shadeKey(this);
  };
}

export const HQ = !PLATFORM.mobile;
