import * as THREE from 'three';
import { PLATFORM } from '../core/Platform';
import { XMAS } from '../season/Season';
import { G } from '../ctx';
import { LIGHT_GLSL, SUN_DIR, SUN_LIGHT, lightUniforms } from './Shade';
import { SKY_GLSL, skyUniforms } from './Sky';
import { MOON_DIR } from '../season/Winter';

/**
 * The Firth of Forth: a swell that moves the surface, chop laid over it, the sky and the low sun in
 * it, green where it's thin and white where it breaks along the wall.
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
  const px = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) {
    px[i * 4] = Math.max(0, Math.min(255, 127.5 + sx[i] * 46));
    px[i * 4 + 1] = Math.max(0, Math.min(255, 127.5 + sy[i] * 46));
    px[i * 4 + 2] = Math.max(0, Math.min(255, 127.5 + h[i] * 60));
    px[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(px, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = PLATFORM.mobile ? 4 : 12;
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
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: { value: 0 }, uChop: { value: chop() }, uShore: { value: new THREE.Vector4(0, 0, 0, 1e6) }, uDepth: { value: 0 } },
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
      /** A line along the sea wall: the way out from it, and how far it starts from the middle of the world. */
      uniform vec4 uShore;
      varying vec3 vP;
      #include <common>
      #include <fog_pars_fragment>
      ${LIGHT_GLSL}
      ${SKY_GLSL}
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
        // gusts: rougher and smoother patches
        float gust = 0.55 + 0.9 * texture2D(uNoise, q * 0.0052 + uTime * 0.004).r;
        s += ((a.xy - 0.5) * 0.62 + (b.xy - 0.5) * 0.5 + (c.xy - 0.5) * 0.34 * (1.0 - smoothstep(8.0, 60.0, dist))) * gust;
        vec3 N = normalize(vec3(-s.x, 1.0, -s.y));
        float nv = dot(N, V);
        if (nv < 0.06) { N = normalize(N + V * (0.06 - nv)); nv = 0.06; }
        vec3 R = reflect(-V, N);
        // the backs of the waves are hidden at a glancing look: what's seen leans towards you
        R.y = abs(R.y) + 0.05 + 0.13 * smoothstep(20.0, 260.0, dist);
        R = normalize(R);
        float fr = 0.02 + 0.98 * pow(1.0 - nv, 5.0);
        fr = mix(fr, 0.02 + 0.55 * pow(1.0 - max(V.y, 0.0), 6.0), smoothstep(30.0, 300.0, dist));
        vec3 sky = skyRaw(R);
        vec4 sl = streetLight(vP, vec3(0.0, 1.0, 0.0));
        // down in it: brown-green, brighter where the light comes through a crest
        vec3 up = ${XMAS ? 'vec3(0.10, 0.11, 0.19)' : 'vec3(0.62, 0.74, 0.92)'};
        vec3 deep = ${XMAS ? 'vec3(0.030, 0.058, 0.072)' : 'vec3(0.030, 0.052, 0.050)'} * up;
        vec3 thin = ${XMAS ? 'vec3(0.05, 0.10, 0.11)' : 'vec3(0.075, 0.135, 0.115)'} * up;
        float crest = smoothstep(0.0, 0.34, h + (a.b - 0.5) * 0.5);
        float shore = max(0.0, dot(q, uShore.xy) - uShore.z);
        float inside = step(shore, uShore.w);
        float shallow = exp(-shore * 0.11) * inside;
        vec3 body = mix(deep, thin, min(1.0, crest * 0.6 + shallow * 0.8));
        vec3 col = mix(body, sky, fr);
        // the sun (or the moon) broken up over it
        vec3 L = ${XMAS ? `vec3(${MOON_DIR.x.toFixed(4)}, ${MOON_DIR.y.toFixed(4)}, ${MOON_DIR.z.toFixed(4)})` : `vec3(${SUN_DIR.x.toFixed(4)}, ${SUN_DIR.y.toFixed(4)}, ${SUN_DIR.z.toFixed(4)})`};
        vec3 H = normalize(L + V);
        float nh = max(0.0, dot(N, H)), rough = mix(0.0045, 0.05, smoothstep(10.0, 400.0, dist));
        float d = nh * nh * (rough - 1.0) + 1.0;
        float lit = farSun(vP, 0.0);
        col += ${c3(SUN_LIGHT as unknown as THREE.Color)} * min(40.0, rough / (3.14159 * d * d)) * (0.02 + 0.98 * pow(1.0 - max(0.0, dot(H, V)), 5.0)) * max(0.0, L.y) * lit * 0.9;
        // foam: a line that breathes along the wall, streaks behind the crests
        float lace = texture2D(uNoise, q * 0.31 + s * 0.4).r * 0.6 + texture2D(uNoise, q * 0.93 - uTime * 0.02).g * 0.4;
        float reach = 1.1 + 0.8 * sin(uTime * 0.7 + (q.x + q.y) * 0.21) + 0.6 * sin(uTime * 1.13 + (q.x - q.y) * 0.13);
        float foam = inside * smoothstep(0.42, 0.62, lace + 0.55 * exp(-shore / max(0.4, reach)) - 0.22 + 0.28 * exp(-shore * 0.18));
        foam = max(foam, smoothstep(0.60, 0.72, lace * 0.55 + crest * 0.42 * gust) * (1.0 - smoothstep(40.0, 260.0, dist)) * 0.75);
        vec3 white = ${XMAS ? 'vec3(0.20, 0.22, 0.34)' : 'vec3(0.72, 0.78, 0.84)'} + sl.yzw;
        col = mix(col, white, foam * 0.85);
        gl_FragColor = vec4(throughAir(col), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  Object.assign(shared.uniforms, lightUniforms, { uSky: skyUniforms.uSky });
  return shared;
}

/** The sea at height `y`, out to the horizon, with moving waves in a patch round `near` if there's somewhere to stand by it. */
export function buildSea(scene: THREE.Scene, y: number, mid: THREE.Vector3, near?: { at: THREE.Vector3; out: THREE.Vector3; r: number }) {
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
  if (near) {
    const o = near.out.clone().setY(0).normalize();
    mat.uniforms.uShore.value.set(o.x, o.z, near.at.x * o.x + near.at.z * o.z, 400);
  } else mat.uniforms.uShore.value.set(1, 0, 0, -1);
  G.updaters.push((dt) => (mat.uniforms.uTime.value = (mat.uniforms.uTime.value + dt) % 3600));
  return m;
}
