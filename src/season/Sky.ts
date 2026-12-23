import * as THREE from 'three';
import { HAZE_GLSL, winterUniforms } from './Winter';

/** The moon hangs over the foot of the Royal Mile. */
export const MOON_DIR = new THREE.Vector3(0.16, 0.37, 1).normalize();

/** Late dusk in December: afterglow in the west, stars overhead, a big moon and a hint of aurora. */
export function winterSky() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uMoon: { value: MOON_DIR },
      uWinHaze: winterUniforms.uWinHaze,
      uWinGlow: winterUniforms.uWinGlow,
      uWinDusk: winterUniforms.uWinDusk,
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position.z = gl_Position.w; // always at the far plane
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uMoon;
      varying vec3 vDir;
      ${HAZE_GLSL}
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
      float stars(vec2 p, float dens) {
        vec2 i = floor(p), f = fract(p) - 0.5;
        float h = hash(i);
        if (h > dens) return 0.0;
        vec2 o = vec2(hash(i + 7.1), hash(i + 3.7)) - 0.5;
        float d = length(f - o * 0.7);
        float tw = 0.65 + 0.35 * sin(uTime * (1.5 + 4.0 * hash(i + 1.3)) + h * 900.0);
        return smoothstep(0.075, 0.0, d) * tw * (0.35 + 0.65 * hash(i + 9.2));
      }
      void main() {
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        vec3 haze = winHaze(d);
        float west = max(0.0, dot(normalize(d.xz + 1e-5), uWinDusk));
        vec3 zenith = vec3(0.014, 0.030, 0.105);
        vec3 mid = mix(vec3(0.055, 0.080, 0.215), vec3(0.23, 0.12, 0.24), west * west);
        vec3 col = mix(haze, mid, smoothstep(0.0, 0.26, h));
        col = mix(col, zenith, smoothstep(0.16, 0.85, h));

        // stars, on a dome so they don't bunch up overhead
        vec2 dome = d.xz / (d.y + 0.35);
        float st = stars(dome * 46.0, 0.11) + stars(dome * 88.0 + 31.0, 0.10) * 0.55;

        // aurora: folded curtains low in the north
        float north = smoothstep(0.35, 0.95, d.x / length(d.xz + 1e-5));
        if (north > 0.0 && d.y > 0.03) {
          float a = atan(d.z, d.x);
          float fold = fbm(vec2(a * 5.0 + uTime * 0.02, uTime * 0.03));
          float base = 0.16 + 0.10 * fold;
          float ray = 0.55 + 0.45 * noise(vec2(a * 70.0 + fold * 14.0, uTime * 0.35));
          float curtain = smoothstep(base - 0.05, base, h) * exp(-(h - base) * 7.5) * ray;
          vec3 ac = mix(vec3(0.05, 0.62, 0.34), vec3(0.42, 0.12, 0.55), smoothstep(base, base + 0.3, h));
          col += ac * max(0.0, curtain) * north * (0.35 + 0.5 * fold) * 0.62;
        }

        // the moon
        float m = dot(d, uMoon);
        vec3 mx = normalize(cross(vec3(0, 1, 0), uMoon)), my = cross(uMoon, mx);
        vec2 mp = vec2(dot(d, mx), dot(d, my)) / 0.047;
        float mr = length(mp);
        float disc = smoothstep(1.0, 0.95, mr) * step(0.0, m);
        float seas = fbm(mp * 1.7 + 4.0);
        vec3 moon = mix(vec3(0.62, 0.66, 0.74), vec3(1.25, 1.22, 1.12), smoothstep(0.34, 0.6, seas)) * (0.75 + 0.35 * sqrt(max(0.0, 1.0 - mr * mr)));
        float halo = pow(max(m, 0.0), 220.0) * 0.36 + pow(max(m, 0.0), 26.0) * 0.12;

        // cloud: thin, slow, rosy underneath in the west and silver round the moon
        float cover = 0.0;
        if (d.y > 0.0) {
          vec2 uv = d.xz / (d.y + 0.14) * 1.15 + vec2(uTime * 0.010, uTime * 0.003);
          float c = fbm(uv + fbm(uv * 0.6) * 0.7);
          cover = smoothstep(0.50, 0.80, c) * smoothstep(0.01, 0.2, d.y) * 0.82;
          vec3 cloud = mix(vec3(0.085, 0.105, 0.21), vec3(0.75, 0.33, 0.30), west * west * (1.0 - smoothstep(0.1, 0.7, h)));
          cloud += vec3(0.5, 0.56, 0.7) * pow(max(m, 0.0), 14.0) * (1.0 - smoothstep(0.55, 0.9, c)) * 0.55;
          col = mix(col, cloud, cover);
        }
        col += vec3(0.8, 0.88, 1.0) * st * (1.0 - cover) * smoothstep(0.06, 0.3, h) * (1.0 - disc) * 1.25;
        col = mix(col, moon, disc * (1.0 - cover * 0.75));
        col += vec3(0.62, 0.72, 0.95) * halo;

        // down into the haze at the horizon, so the land meets the sky
        col = mix(haze, col, smoothstep(-0.02, 0.10, d.y));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}
