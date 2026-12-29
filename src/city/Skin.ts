import * as THREE from 'three';
import { surfaceMat } from '../art/Surfaces';
import { shade, shadeKey } from '../art/Shade';
import { windowMaterial } from '../art/Interiors';
import { envReady } from '../art/Materials';
import { XMAS } from '../season/Season';
import type { Mat } from './Mesher';
import { leadedTex } from '../art/Leaded';
import { SIGN_INKS, signSheet } from './Signs';

/** The materials the town is drawn in: one for each kind of surface, tinted corner by corner. */
const mats = new Map<Mat, THREE.Material>();

type Shader = Parameters<THREE.Material['onBeforeCompile']>[0];
const own = (m: THREE.MeshStandardMaterial, key: string, patch: (sh: Shader) => void) => {
  m.onBeforeCompile = (sh) => {
    shade(m, sh);
    patch(sh);
  };
  m.customProgramCacheKey = () => `${shadeKey(m)}|${key}`;
  return m;
};

// ------------------------------------------------------------------ sash windows
const WIN_PARS = /* glsl */ `
varying vec4 vWin;
varying vec2 vWinUv;
float wh(float n) { return fract(sin(n * 127.1 + 3.7) * 43758.5453); }
/** How much of this pixel a bar \`hw\` either side of a line covers. */
float wbar(float d, float hw, float aa) { return clamp((hw - abs(d)) / aa + 0.5, 0.0, min(1.0, 2.0 * hw / aa)); }
`;
const WIN = /* glsl */ `
float glass = 0.0;
{
  vec2 q = vWinUv, sz = vWin.xy;
  float code = floor(vWin.z + 0.5), seed = floor(vWin.w + 0.5);
  float cols = mod(code, 8.0), rows = mod(floor(code / 8.0), 8.0), kind = floor(code / 64.0);
  vec3 wn = inverseTransformDirection(nonPerturbedNormal, viewMatrix), wv = normalize(cameraPosition - vWinP), wt = normalize(vec3(wn.z, 0.0, -wn.x));
  vec3 e = vec3(dot(wv, wt), wv.y, max(dot(wv, wn), 0.12));
  vec2 slant = e.xy / e.z; // how far the line of sight slips sideways for each metre in
  float aa = max(length(dFdx(q)), length(dFdy(q))) + 1e-4;
  float h1 = wh(seed), h2 = wh(seed + 1.7), h3 = wh(seed + 3.1), h4 = wh(seed + 5.9), lit = vColor.a;

  // which sash: the top one stands in front of the bottom one
  bool sash = kind < 0.5;
  float mid = sz.y * 0.5;
  float up = sash ? smoothstep(-0.5, 0.5, (q.y - mid + 0.02) / aa) : 1.0;
  vec2 g = q - slant * 0.045 * (1.0 - up);
  float lo = sash && up > 0.5 ? mid - 0.02 : 0.0, hi = sash && up < 0.5 ? mid + 0.02 : sz.y;
  float stile = kind > 1.5 ? 0.035 : 0.052;
  float bot = lo > 0.0 ? 0.038 : kind > 1.5 ? 0.04 : 0.085, topR = hi < sz.y ? 0.038 : 0.05;
  vec2 a = vec2(stile, lo + bot), b = vec2(sz.x - stile, hi - topR);
  float inX = min(g.x - a.x, b.x - g.x), inY = min(g.y - a.y, b.y - g.y);
  float open = clamp(min(inX, inY) / aa + 0.5, 0.0, 1.0);
  // astragals
  vec2 cell = (b - a) / vec2(max(cols, 1.0), max(rows, 1.0)), f = (g - a) / cell, fi = floor(f + 0.5);
  float bars = 0.0;
  if (fi.x > 0.5 && fi.x < cols - 0.5) bars = max(bars, wbar((f.x - fi.x) * cell.x, 0.011, aa));
  if (fi.y > 0.5 && fi.y < rows - 0.5) bars = max(bars, wbar((f.y - fi.y) * cell.y, 0.011, aa));
  glass = open * (1.0 - bars);

  // joinery: a bevel round each pane, a shadow where one sash slides behind the other
  float edge = 1.0 - smoothstep(0.0, 0.016 + aa, abs(min(inX, inY)));
  vec3 wood = diffuseColor.rgb * vColor.rgb * (0.94 + 0.10 * texture2D(uNoise, vWinP.xy * 1.7 + vWinP.z).r);
  wood *= 1.0 - 0.28 * edge * smoothstep(0.03, 0.0, aa);
  wood *= 1.0 - (1.0 - up) * (sash ? 0.55 * smoothstep(0.075, 0.0, mid - 0.02 - q.y) : 0.0);
  wood *= 1.0 - 0.35 * smoothstep(0.05, 0.0, sz.y - q.y);

  // what hangs just inside
  vec2 c = g - slant * 0.10, cu = c / sz;
  vec3 room;
  float cloth = 0.0;
  vec3 stuff = vec3(0.0);
  if (kind > 0.5 && kind < 1.5) {
    // an office or a stair: grey, with a blind now and then
    if (h1 < 0.3) { cloth = smoothstep(0.0, 0.01 + aa, c.y - sz.y * (0.25 + 0.6 * h2)); stuff = vec3(0.52, 0.52, 0.49); }
  } else {
    float folds = 0.80 + 0.20 * sin(c.x * 46.0 + sin(c.x * 13.0 + h3 * 9.0) * 1.7);
    vec3 dye = h3 < 0.42 ? vec3(0.62, 0.58, 0.50) : h3 < 0.62 ? vec3(0.33, 0.10, 0.09) : h3 < 0.78 ? vec3(0.12, 0.17, 0.24) : h3 < 0.9 ? vec3(0.38, 0.32, 0.20) : vec3(0.16, 0.22, 0.14);
    if (h1 < 0.30) {
      // roller blind, part way down
      cloth = smoothstep(0.0, 0.006 + aa, c.y - sz.y * (0.30 + 0.62 * h2));
      stuff = mix(vec3(0.68, 0.64, 0.55), dye * 1.3, step(0.72, h4));
    } else if (h1 < 0.62) {
      // curtains, held back
      float w = 0.13 + 0.12 * h2, x = min(cu.x, 1.0 - cu.x) - w - 0.10 * cu.y * cu.y;
      cloth = 1.0 - smoothstep(-0.012 - aa, 0.012 + aa, x);
      stuff = dye * folds;
      if (h4 > 0.45) {
        // and a net across the bottom half
        float net = (1.0 - smoothstep(0.0, 0.01 + aa, c.y - sz.y * 0.52)) * 0.72;
        stuff = mix(vec3(0.66, 0.66, 0.63) * (0.86 + 0.14 * sin(c.x * 78.0)), stuff, cloth);
        cloth = max(cloth, net);
      }
    } else if (h1 < 0.70) {
      // shutters closed
      vec2 pn = abs(fract(cu * vec2(4.0, 3.0)) - 0.5);
      cloth = 1.0;
      stuff = vec3(0.60, 0.58, 0.52) * (1.0 - 0.30 * smoothstep(0.40, 0.43, max(pn.x, pn.y)));
    } else if (h1 < 0.86) {
      float net = h2 * 0.5 + 0.35;
      cloth = net * (h4 > 0.5 ? 1.0 - smoothstep(0.0, 0.01 + aa, c.y - sz.y * 0.5) : 1.0);
      stuff = vec3(0.64, 0.64, 0.61) * (0.86 + 0.14 * sin(c.x * 70.0 + sin(c.y * 3.0)));
    }
  }
  // the room behind: ceiling, back wall, a lamp
  if (kind > 0.5 && kind < 1.5) {
    // an office: rows of ceiling lights running back, a far wall with a door and shelves, desks and screens by the window
    float ceil = sz.y + 0.12, deep = 6.5, t = slant.y < -0.02 ? (ceil - g.y) / -slant.y : 99.0;
    vec2 p = g - slant * min(t, deep);
    float x = p.x + seed * 1.37;
    if (t < deep) {
      vec2 k = abs(fract(vec2(x / 1.8, t / 2.1 + 0.2)) - 0.5) * vec2(1.8, 2.1), w = vec2(aa * (1.0 + t * 0.4));
      float panel = clamp((0.62 - k.x) / w.x + 0.5, 0.0, 1.0) * clamp((0.16 - k.y) / (w.y * 2.0) + 0.5, 0.0, 1.0);
      room = mix(vec3(0.46, 0.46, 0.44) * (1.0 - 0.3 * t / deep), vec3(2.6, 2.6, 2.5), panel);
    } else {
      float q = fract(x / 3.7);
      room = vec3(0.50, 0.50, 0.47) * (0.75 + 0.25 * smoothstep(0.0, ceil, p.y));
      room *= 1.0 - 0.55 * step(q, 0.24) * step(p.y, 1.7);
      float shelf = step(0.45, q) * step(q, 0.86) * step(p.y, 1.55);
      room = mix(room, vec3(0.34, 0.26, 0.20) * (0.4 + 0.9 * wh(floor(x * 6.0) + floor(p.y * 2.6) * 7.0)), shelf);
    }
    vec2 d = g - slant * 1.5;
    float dx = abs(fract((d.x + seed * 0.71) / 1.45) - 0.5) * 1.45, who = wh(floor((d.x + seed * 0.71) / 1.45) + seed);
    float desk = 1.0 - smoothstep(0.0, 0.02 + aa, d.y - 0.24);
    float screen = who > 0.25 ? clamp((0.27 - dx) / aa + 0.5, 0.0, 1.0) * clamp((0.16 - abs(d.y - 0.45)) / aa + 0.5, 0.0, 1.0) : 0.0;
    room = mix(room, vec3(0.10, 0.09, 0.085), max(desk, screen));
  } else {
    float ceil = sz.y + 0.35, deep = 3.2;
    float t = slant.y < -0.02 ? (ceil - g.y) / -slant.y : 99.0;
    vec2 bw = g - slant * min(t, deep);
    vec3 paper = h4 < 0.4 ? vec3(0.55, 0.50, 0.40) : h4 < 0.7 ? vec3(0.42, 0.46, 0.44) : vec3(0.50, 0.38, 0.32);
    room = t < deep ? vec3(0.70, 0.68, 0.62) * (1.0 - 0.5 * t / deep) : paper * (0.35 + 0.3 * smoothstep(0.0, ceil, bw.y));
    if (t >= deep) {
      vec2 pic = abs(bw - vec2(sz.x * (0.2 + 0.6 * h2), 1.25)) - vec2(0.32, 0.24);
      room *= 1.0 - 0.6 * (1.0 - smoothstep(0.0, 0.03, max(pic.x, pic.y)));
    }
  }
  vec3 lamp = kind > 0.5 && kind < 1.5 ? (h2 < 0.6 ? vec3(0.86, 0.92, 1.0) : vec3(1.0, 0.84, 0.62)) : h2 < 0.62 ? vec3(1.0, 0.62, 0.28) : h2 < 0.86 ? vec3(1.0, 0.76, 0.48) : vec3(0.55, 0.72, 1.0);
  vec3 seen = mix(room * ${XMAS ? '0.012' : '0.055'}, stuff * ${XMAS ? '0.30' : '0.46'}, cloth);
  vec3 glow = mix(room * 1.5, stuff * 0.95 * (0.7 + 0.3 * cu.y), cloth) * lamp * lit * ${XMAS ? '1.15' : '0.55'};
  ${XMAS ? `
  if (kind < 0.5 && h4 > 0.80) {
    // a candle arch on the sill
    vec2 k = c - vec2(sz.x * 0.5, 0.10);
    float n = clamp(floor(k.x / 0.085 + 0.5), -3.0, 3.0);
    vec2 d = k - vec2(n * 0.085, 0.30 - abs(n) * 0.055);
    float s2 = max(0.013, aa * 0.7);
    glow += vec3(1.0, 0.62, 0.22) * exp(-dot(d, d) / (s2 * s2)) * 9.0 * min(1.0, 0.0002 / (s2 * s2) + 0.12);
    glow += vec3(1.0, 0.5, 0.16) * 0.22 * exp(-dot(k - vec2(0.0, 0.2), k - vec2(0.0, 0.2)) * 9.0);
  }` : ''}
  diffuseColor.rgb = mix(wood, seen, glass);
  totalEmissiveRadiance += glow * glass;
  // old panes are never quite flat, nor quite in line with each other
  vec2 id = floor(f) + vec2(up * 7.0, seed);
  vec2 tilt = (vec2(wh(id.x * 3.1 + id.y * 17.3 + h1), wh(id.x * 5.7 + id.y * 11.9 + h2)) - 0.5) * 0.030;
  // (only their long slow bend: any finer and what they mirror breaks into blotches. Plate glass bends less)
  vec4 wob = textureLod(uNoise, vec2(vWinP.x + vWinP.z, vWinP.y) * 0.16 + h3, 5.0);
  tilt += (wob.gb - 0.5) * (kind > 0.5 && kind < 1.5 ? 0.035 : 0.11);
  vec3 nn = normalize(wn + (wt * tilt.x + vec3(0.0, 1.0, 0.0) * tilt.y));
  normal = normalize(mix(normal, normalize((viewMatrix * vec4(nn, 0.0)).xyz), glass));
  roughnessFactor = mix(0.42, 0.03, glass);
}
#include <lights_physical_fragment>
// both faces of the pane reflect
material.specularColor = mix(material.specularColor, vec3(0.085), glass);
#ifdef WIN_BLENDED
  material.specularColorBlended = mix(material.specularColorBlended, vec3(0.085), glass);
#endif
`;

function windows() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0 });
  m.userData.tinted = true;
  m.userData.win = 'dry';
  envReady(m, 1);
  return own(m, 'window', (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('varying vec3 vWinP;', 'varying vec3 vWinP;\nattribute vec4 aWin;\nvarying vec4 vWin;\nvarying vec2 vWinUv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vWin = aWin;\n  vWinUv = uv;');
    const blended = /specularColorBlended/.test(THREE.ShaderChunk.lights_physical_fragment);
    sh.fragmentShader = (blended ? '#define WIN_BLENDED\n' : '') + sh.fragmentShader
      .replace('varying vec3 vWinP;', `varying vec3 vWinP;\n${WIN_PARS}`)
      .replace('#include <color_fragment>', '')
      .replace('#include <lights_physical_fragment>', WIN);
  });
}

// ------------------------------------------------------------------ sign-writing
function signs() {
  const m = new THREE.MeshStandardMaterial({ map: signSheet(), vertexColors: true, roughness: 0.45, metalness: 0 });
  m.userData.tinted = true;
  m.userData.win = 'dry';
  envReady(m, 0.5);
  const inks = SIGN_INKS.map((c) => `vec3(${c.map((x) => x.toFixed(4)).join(', ')})`);
  return own(m, 'sign', (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_fragment>', 'vec4 ink = texture2D(map, vMapUv);')
      .replace('#include <color_fragment>', /* glsl */ `
        {
          float k = floor(vColor.a * 16.0);
          vec3 col = ${inks.slice(0, -1).map((c, i) => `k < ${i}.5 ? ${c} : `).join('')}${inks[inks.length - 1]};
          vec3 board = vColor.rgb;
          board *= 1.0 - 0.55 * ink.g;
          // a darker line round the letters, a lighter one along their tops
          col *= 1.0 - 0.45 * ink.b * (1.0 - ink.r * 0.35);
          diffuseColor.rgb = mix(board, col, ink.r);
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, floor(vColor.a * 16.0) < 0.5 ? 0.28 : 0.4, ink.r);');
  });
}

// ------------------------------------------------------------------ church glass
/** Nearly black by day, every piece catching the sky at its own angle; at night the lights are on inside. */
function leaded() {
  const m = new THREE.MeshStandardMaterial({ map: leadedTex(), vertexColors: true, roughness: 0.2, metalness: 0 });
  m.userData.tinted = true;
  m.userData.win = 'dry';
  envReady(m, 1);
  return own(m, 'leaded', (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_fragment>', /* glsl */ `
        vec4 lt = texture2D(map, vMapUv);
        float leadK = 1.0 - smoothstep(0.02, 0.14, lt.a), pane = fract(lt.a * 53.0);
        // which piece it is can only be told where a piece is bigger than a pixel: past that it's noise, and it sparkled
        vec2 px = fwidth(vMapUv * vec2(textureSize(map, 0)));
        pane = mix(pane, 0.5, max(smoothstep(0.8, 1.7, max(px.x, px.y)), smoothstep(0.04, 0.3, fwidth(lt.a * 53.0))));
        diffuseColor.rgb = mix(lt.rgb * ${XMAS ? '0.05' : '0.085'}, vec3(0.045), leadK);`)
      .replace('#include <color_fragment>', '')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.09 + 0.12 * pane, 0.62, leadK);')
      .replace('#include <lights_physical_fragment>', /* glsl */ `
        vec3 gt = normalize(cross(vec3(0.0, 1.0, 0.0), inverseTransformDirection(nonPerturbedNormal, viewMatrix)));
        normal = normalize(normal + (viewMatrix * vec4(gt * (pane - 0.5) * 0.16 + vec3(0.0, (fract(pane * 7.3) - 0.5) * 0.12, 0.0), 0.0)).xyz * (1.0 - leadK));
        totalEmissiveRadiance += lt.rgb * (0.35 + lt.rgb) * (1.0 - leadK) * vColor.r * ${XMAS ? '1.5' : '0.0'};
        #include <lights_physical_fragment>`);
  });
}

export function cityMaterial(m: Mat): THREE.Material {
  let x = mats.get(m);
  if (x) return x;
  if (m === 'window') x = windows();
  else if (m === 'sign') x = signs();
  else if (m === 'leaded') x = leaded();
  else if (m === 'shop') x = windowMaterial();
  else if (m === 'paint') {
    const p = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.46, metalness: 0 });
    p.userData.weather = 0.16;
    p.userData.tinted = true;
    envReady(p, 0.5);
    x = p;
  } else {
    x = surfaceMat(m, { vertexColors: true });
    x.userData.tinted = true;
  }
  mats.set(m, x);
  return x;
}
