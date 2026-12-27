import * as THREE from 'three';
import { PLATFORM } from '../core/Platform';
import { XMAS } from '../season/Season';
import { G } from '../ctx';
import { LIGHT_GLSL, SUN_DIR, SUN_LIGHT, lightUniforms } from './Shade';
import { SKY_GLSL, skyUniforms } from './Sky';
import { MOON_DIR } from '../season/Winter';

/**
 * The Firth of Forth: a swell that moves the surface, chop laid over it, the sky and the low sun in
 * it, green where it's thin and white where it breaks along the shore.
 */
const TILE = 256;
/** One square of chop that repeats: r, g = its slope, b = its height, a = how pinched the crests are. */
function chop() {
  let seed = 1859;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const N = TILE, h = new Float32Array(N * N), sx = new Float32Array(N * N), sy = new Float32Array(N * N), T = Math.PI * 2;
  // waves of whole numbers across the square, mostly running the same way, short ones smaller
  for (let i = 0; i < 70; i++) {
    const k = 1.5 * 1.052 ** i, a = 1.2 + (r() + r() + r() - 1.5) * 1.5;
    const kx = Math.round(Math.cos(a) * k), ky = Math.round(Math.sin(a) * k), len = Math.hypot(kx, ky);
    if (!len) continue;
    const amp = 0.5 / len ** 1.25 * (0.5 + r()), ph = r() * T;
    const cx = new Float32Array(N), sxv = new Float32Array(N);
    for (let x = 0; x < N; x++) {
      cx[x] = Math.cos((x * kx * T) / N + ph);
      sxv[x] = Math.sin((x * kx * T) / N + ph);
    }
    for (let y = 0; y < N; y++) {
      const c = Math.cos((y * ky * T) / N), s = Math.sin((y * ky * T) / N), o = y * N;
      for (let x = 0; x < N; x++) {
        const co = cx[x] * c - sxv[x] * s, si = sxv[x] * c + cx[x] * s;
        h[o + x] += co * amp;
        sx[o + x] -= si * amp * kx;
        sy[o + x] -= si * amp * ky;
      }
    }
  }
  // kept as real numbers: squeezed into bytes, the steep bits come out as flat plates
  const px = new Uint16Array(N * N * 4), hf = THREE.DataUtils.toHalfFloat, soft = (v: number) => 0.62 * Math.tanh(v / 0.62);
  for (let i = 0; i < N * N; i++) {
    px[i * 4] = hf(0.5 + soft(sx[i] * 0.18));
    px[i * 4 + 1] = hf(0.5 + soft(sy[i] * 0.18));
    px[i * 4 + 2] = hf(0.5 + soft(h[i] * 0.235));
    px[i * 4 + 3] = hf(1);
  }
  const t = new THREE.DataTexture(px, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = PLATFORM.mobile ? 4 : 12;
  t.needsUpdate = true;
  return t;
}

/** Froth, one repeating square of it: bright along the walls of the bubbles, dark inside them. */
function lace() {
  let seed = 77;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), N = 256, px = new Uint8Array(N * N * 4), v = new Float32Array(N * N);
  for (const [cells, much] of [[9, 1], [19, 0.8], [41, 0.55]] as const) {
    const pt = new Float32Array(cells * cells * 2).map(() => r());
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      // pulled about, so it's not all straight sides
      const T = (Math.PI * 2) / N, u = ((x / N) * cells + 0.35 * Math.sin(y * T * 3 + 1) + 0.2 * Math.sin((x + y) * T * 5) + cells) % cells, w = ((y / N) * cells + 0.35 * Math.sin(x * T * 2) + 0.2 * Math.sin((x - y) * T * 4 + 2) + cells) % cells;
      const i = Math.floor(u), j = Math.floor(w);
      let a = 9, b = 9;
      for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) {
        const k = (((j + q + cells) % cells) * cells + ((i + p + cells) % cells)) * 2, d = Math.hypot(i + p + pt[k] - u, j + q + pt[k + 1] - w);
        if (d < a) { b = a; a = d; } else if (d < b) b = d;
      }
      v[y * N + x] = Math.max(v[y * N + x], much * Math.exp(-(b - a) * 4.2));
    }
  }
  for (let i = 0; i < N * N; i++) {
    px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = v[i] * 255;
    px[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(px, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = PLATFORM.mobile ? 2 : 8;
  t.needsUpdate = true;
  return t;
}

/** How far each spot of the water round `at` is from the nearest land, in quarter metres up to 60 m. */
const SHORE = 620;
function shoreline(at: THREE.Vector3, dry: (x: number, z: number) => boolean) {
  const N = 310, st = SHORE / N, d = new Float32Array(N * N), px = new Uint8Array(N * N * 4);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) d[i * N + j] = dry(at.x + (j + 0.5 - N / 2) * st, at.z + (i + 0.5 - N / 2) * st) ? 0 : 1e6;
  const near = (o: number, i: number, j: number, k: number) => { if (i >= 0 && j >= 0 && i < N && j < N) d[o] = Math.min(d[o], d[i * N + j] + k); };
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const o = i * N + j; near(o, i, j - 1, 1); near(o, i - 1, j, 1); near(o, i - 1, j - 1, 1.414); near(o, i - 1, j + 1, 1.414); }
  for (let i = N - 1; i >= 0; i--) for (let j = N - 1; j >= 0; j--) { const o = i * N + j; near(o, i, j + 1, 1); near(o, i + 1, j, 1); near(o, i + 1, j + 1, 1.414); near(o, i + 1, j - 1, 1.414); }
  for (let i = 0; i < N * N; i++) {
    px[i * 4] = Math.min(255, Math.max(0, d[i] - 0.5) * st * 4);
    px[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(px, N, N);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** The swell: which way it runs, how long, how high, how fast. */
const SWELL = [[0.35, 0.94, 23, 0.16], [0.62, 0.78, 13.5, 0.09], [-0.1, 1.0, 8.2, 0.055], [0.86, 0.5, 5.1, 0.03]];
const SWELL_GLSL = SWELL.map(([x, y, l, a]) => {
  const k = (Math.PI * 2) / l, w = Math.sqrt(9.8 * k);
  return `{ vec2 d = vec2(${x.toFixed(3)}, ${y.toFixed(3)}); float p = dot(d, q) * ${k.toFixed(4)} - uTime * ${w.toFixed(4)}; h += ${a.toFixed(4)} * sin(p); s += d * ${(a * k).toFixed(5)} * cos(p); }`;
}).join('\n');

let shared: THREE.ShaderMaterial | null = null;
export function waterMaterial() {
  if (shared) return shared;
  const c3 = (c: THREE.Color, k = 1) => `vec3(${(c.r * k).toFixed(4)}, ${(c.g * k).toFixed(4)}, ${(c.b * k).toFixed(4)})`;
  shared = new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: { value: 0 }, uChop: { value: chop() }, uLace: { value: lace() }, uShore: { value: null as THREE.Texture | null }, uShoreAt: { value: new THREE.Vector3() } },
    fog: true,
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vP;
      #include <fog_pars_vertex>
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vec2 q = w.xz, s = vec2(0.0);
        float h = 0.0;
        ${SWELL_GLSL}
        w.y += h * uv.x;
        vP = w.xyz;
        vec4 mvPosition = viewMatrix * w;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform sampler2D uChop;
      varying vec3 vP;
      #include <common>
      #include <fog_pars_fragment>
      ${LIGHT_GLSL}
      ${SKY_GLSL}
      uniform sampler2D uLace, uShore, uSkySoft;
      /** The middle of the shore map, and whether there is one. */
      uniform vec3 uShoreAt;
      vec3 skySoft(vec3 d) {
        return texture2D(uSkySoft, clamp(skyUv(d), vec2(-1.0, 0.03), vec2(2.0, 0.97))).rgb;
      }
      void main() {
        vec3 V = cameraPosition - vP;
        float dist = length(V);
        V /= dist;
        vec2 q = vP.xz, s = vec2(0.0);
        float h = 0.0;
        ${SWELL_GLSL}
        float calm = smoothstep(60.0, 420.0, dist);
        s *= 1.0 - calm;
        vec4 a = texture2D(uChop, q / 19.0 + uTime * vec2(0.013, 0.046));
        vec4 b = texture2D(uChop, mat2(0.88, 0.47, -0.47, 0.88) * q / 7.3 + uTime * vec2(-0.031, 0.083));
        vec4 c = texture2D(uChop, mat2(0.6, -0.8, 0.8, 0.6) * q / 2.6 + uTime * vec2(0.11, 0.16));
        // and the small stuff the wind puts on top, which is what you see looking down at it from the wall
        vec2 e = (texture2D(uChop, mat2(0.31, 0.95, -0.95, 0.31) * q / 0.97 + uTime * vec2(-0.21, 0.17)).xy - 0.5) * (1.0 - smoothstep(3.0, 26.0, dist));
        // gusts: rougher and smoother patches
        float gust = 0.55 + 0.9 * texture2D(uNoise, q * 0.0052 + uTime * 0.004).r;
        s += ((a.xy - 0.5) * 0.40 + (b.xy - 0.5) * 0.36 + (c.xy - 0.5) * 0.42 * (1.0 - smoothstep(12.0, 80.0, dist)) + e * 0.34) * gust * (1.0 - 0.45 * calm);
        // the far side of a wave is hidden behind it: ease off any slope that leans too far away to be seen
        float vh = length(V.xz), away = dot(s, V.xz) / max(vh, 1e-4), most = 0.72 * max(V.y, 0.02) / max(vh, 1e-4);
        if (away > 0.0) s += V.xz / max(vh, 1e-4) * (most * (1.0 - exp(-away / most)) - away);
        vec3 N = normalize(vec3(-s.x, 1.0, -s.y));
        float nv = max(0.02, dot(N, V));
        vec3 R = reflect(-V, N);
        // the backs of the waves are hidden at a glancing look: what's seen leans towards you
        R.y = abs(R.y) + 0.06 + 0.30 * smoothstep(10.0, 260.0, dist);
        R = normalize(R);
        // less mirror-like than flat water: averaged over the ripples on the ripples
        float fr = 0.02 + 0.98 * pow(1.0 - nv, 3.6) / 2.1;
        fr = mix(fr, 0.02 + 0.46 * pow(1.0 - max(V.y, 0.0), 6.0), smoothstep(30.0, 300.0, dist));
        // every ripple too small to see tips its own bit of sky into it, so there's never a sharp picture
        vec3 sky = skySoft(normalize(mix(R, vec3(-V.x, V.y + 0.12, -V.z), 0.3)));
        vec4 sl = streetLight(vP, vec3(0.0, 1.0, 0.0));
        // down in it: brown-green, brighter where the light comes through a crest
        vec3 up = ${XMAS ? 'vec3(0.10, 0.11, 0.19)' : 'vec3(0.62, 0.74, 0.92)'};
        vec3 deep = ${XMAS ? 'vec3(0.030, 0.058, 0.072)' : 'vec3(0.012, 0.034, 0.044)'} * up;
        vec3 thin = ${XMAS ? 'vec3(0.05, 0.10, 0.11)' : 'vec3(0.045, 0.105, 0.098)'} * up;
        float crest = smoothstep(0.0, 0.34, h + (a.b - 0.5) * 0.5);
        vec2 on = (q - uShoreAt.xy) / ${SHORE.toFixed(1)} + 0.5;
        float inside = uShoreAt.z * step(max(abs(on.x - 0.5), abs(on.y - 0.5)), 0.495);
        float shore = inside > 0.5 ? texture2D(uShore, on).r * 63.75 : 99.0;
        float shallow = exp(-shore * 0.16);
        vec3 body = mix(deep, thin, min(1.0, crest * 0.45 + shallow * 0.7));
        // brown with sand and weed close in
        body = mix(body, ${XMAS ? 'vec3(0.012, 0.014, 0.020)' : 'vec3(0.060, 0.062, 0.040)'}, shallow * shallow * 0.6);
        vec3 col = mix(body, sky, fr);
        // the sun (or the moon) broken up over it
        vec3 L = ${XMAS ? `vec3(${MOON_DIR.x.toFixed(4)}, ${MOON_DIR.y.toFixed(4)}, ${MOON_DIR.z.toFixed(4)})` : `vec3(${SUN_DIR.x.toFixed(4)}, ${SUN_DIR.y.toFixed(4)}, ${SUN_DIR.z.toFixed(4)})`};
        vec3 H = normalize(L + V);
        float nh = max(0.0, dot(N, H)), rough = mix(0.0045, 0.05, smoothstep(10.0, 400.0, dist));
        float d = nh * nh * (rough - 1.0) + 1.0;
        float lit = farSun(vP, 0.0);
        col += ${c3(SUN_LIGHT as unknown as THREE.Color)} * min(16.0, rough / (3.14159 * d * d)) * (0.02 + 0.98 * pow(1.0 - max(0.0, dot(H, V)), 5.0)) * max(0.0, L.y) * lit * 0.75;
        // froth: a line that comes and goes along the shore, a scum drifting off it, and the odd white horse
        float web = texture2D(uLace, q / 5.3 + s * 0.12 + uTime * vec2(0.006, 0.004)).r * 0.62 + texture2D(uLace, mat2(0.8, 0.6, -0.6, 0.8) * q / 2.1 + s * 0.2 - uTime * vec2(0.01, 0.0)).r * 0.38;
        float reach = 1.0 + 0.55 * sin(uTime * 0.7 + (q.x + q.y) * 0.21) + 0.35 * sin(uTime * 1.13 + (q.x - q.y) * 0.13);
        float drift = texture2D(uNoise, q * 0.021 + uTime * vec2(0.002, 0.0015)).g;
        float froth = 0.86 * exp(-shore / max(0.3, reach * 0.8)) + 0.5 * smoothstep(0.42, 0.75, drift) * exp(-shore * 0.13);
        float horse = smoothstep(0.66, 0.80, a.b * 0.55 + b.b * 0.45 + h * 0.25) * smoothstep(0.50, 0.72, texture2D(uNoise, q * 0.011 - uTime * vec2(0.004, 0.009)).b);
        froth = max(froth, horse * 0.62 * (1.0 - smoothstep(90.0, 420.0, dist)));
        web = mix(web, 0.45, smoothstep(25.0, 120.0, dist)); // too fine to see from here
        float foam = smoothstep(1.0 - froth, 1.5 - froth, web + 0.14) * min(1.0, froth * 1.6);
        vec3 white = ${XMAS ? 'vec3(0.20, 0.22, 0.34)' : 'vec3(0.72, 0.78, 0.84)'} + sl.yzw;
        col = mix(col, white, foam * 0.82);
        gl_FragColor = vec4(throughAir(col), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  Object.assign(shared.uniforms, lightUniforms, { uSky: skyUniforms.uSky, uSkySoft: skyUniforms.uSkySoft });
  return shared;
}

/** The sea at height `y`, out to the horizon, with moving waves in a patch round `near` if there's somewhere to stand by it. */
export function buildSea(scene: THREE.Scene, y: number, mid: THREE.Vector3, near?: { at: THREE.Vector3; dry: (x: number, z: number) => boolean; r: number }) {
  const mat = waterMaterial();
  const g = new THREE.BufferGeometry(), pos: number[] = [], uv: number[] = [], ix: number[] = [];
  const c = near?.at ?? mid, A = near ? 144 : 48, rad = near ? [0] : [0, 500];
  if (near) for (let r = 2; r < near.r; r += Math.max(1.6, r * 0.045)) rad.push(r);
  rad.push(...(near ? [near.r, near.r * 1.8, near.r * 3.5] : []), 900, 1500, 2500);
  rad.forEach((r, i) => {
    for (let a = 0; a < A; a++) {
      const t = (a / A) * Math.PI * 2;
      pos.push(c.x + Math.sin(t) * r, y, c.z + Math.cos(t) * r);
      uv.push(near && r < near.r ? 1 - Math.max(0, r / near.r - 0.6) / 0.4 : 0, 0);
      if (i) {
        const b = (a + 1) % A, p = (i - 1) * A, q = i * A;
        ix.push(p + a, q + a, q + b, p + a, q + b, p + b);
      }
    }
  });
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false;
  m.renderOrder = 2;
  scene.add(m);
  mat.uniforms.uShore.value?.dispose();
  mat.uniforms.uShore.value = near ? shoreline(near.at, near.dry) : null;
  mat.uniforms.uShoreAt.value.set(near?.at.x ?? 0, near?.at.z ?? 0, near ? 1 : 0);
  G.updaters.push((dt) => (mat.uniforms.uTime.value = (mat.uniforms.uTime.value + dt) % 3600));
  return m;
}
