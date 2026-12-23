import * as THREE from 'three';

/**
 * Fairy lights. A bulb is one point: the shader draws it as a bright wee glass bead in a glow, never
 * smaller than a pixel or so, so a string still twinkles at the far end of the street. Thousands
 * of them cost a handful of draw calls.
 */
export const FESTIVE = [0xff2a2a, 0x24d84a, 0xffb11a, 0x2f7bff, 0xff4fc0];
export const WARM = [0xffb45a];
export const ICE = [0xcfe6ff, 0x8fc4ff];

export interface Bulb {
  p: THREE.Vector3;
  hex: number;
  /** Diameter of the glow, metres. Negative: so far off that the haze is left out of it. */
  size: number;
  /** Twinkles a second (0 = steady) and where in the cycle it starts, 0..1. */
  speed: number;
  phase: number;
}

const uniforms = {
  uTime: { value: 0 },
  uScale: { value: 600 },
  uFog: { value: 0.005 },
};

let mat: THREE.ShaderMaterial | null = null;
function material() {
  return (mat ??= new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float uTime, uScale, uFog;
      attribute vec4 aLook; // rgb, size
      attribute vec2 aBlink; // speed, phase
      varying vec3 vCol;
      varying float vCore;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float px = abs(aLook.w) * uScale / max(0.1, -mv.z);
        gl_PointSize = clamp(px, 2.6, 90.0);
        float b = aBlink.x > 0.0 ? 0.18 + 0.82 * smoothstep(-0.5, 0.6, sin((uTime * aBlink.x + aBlink.y) * 6.2832)) : 1.0;
        // too small to draw at full size? then dimmer, so distance doesn't turn a string into a neon tube
        float small = min(1.0, px / 2.6);
        float f = uFog * -mv.z;
        vCol = aLook.rgb * b * mix(small, 1.0, 0.35) * (aLook.w < 0.0 ? 0.55 : exp(-f * f * 0.7));
        vCore = clamp(px / 14.0, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vCol;
      varying float vCore;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        if (r > 1.0) discard;
        float core = smoothstep(mix(0.9, 0.34, vCore), mix(0.0, 0.2, vCore), r);
        float halo = (1.0 - r) * (1.0 - r);
        vec3 c = mix(vCol, vec3(dot(vCol, vec3(0.34))), core * 0.45) * core * 3.2 + vCol * halo * 0.42;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  }));
}

/** A set of bulbs as one object, in whatever space the positions are in. */
export function bulbPoints(list: Bulb[]) {
  const n = list.length;
  const pos = new Float32Array(n * 3), look = new Float32Array(n * 4), blink = new Float32Array(n * 2);
  const c = new THREE.Color();
  list.forEach((b, i) => {
    b.p.toArray(pos, i * 3);
    c.setHex(b.hex);
    look.set([c.r, c.g, c.b, b.size], i * 4);
    blink.set([b.speed, b.phase], i * 2);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aLook', new THREE.BufferAttribute(look, 4));
  g.setAttribute('aBlink', new THREE.BufferAttribute(blink, 2));
  g.computeBoundingSphere();
  const pts = new THREE.Points(g, material());
  pts.renderOrder = 5;
  return pts;
}

// ------------------------------------------------------------------ bulbs that never move
let fixed: Bulb[] = [];
let wires: number[] = [];

export function resetBulbs() {
  fixed = [];
  wires = [];
}

export function bulb(p: THREE.Vector3, hex: number, size = 0.2, speed = 0, phase = Math.random()) {
  fixed.push({ p: p.clone(), hex, size, speed, phase });
}

/** A length of cable, for a string to hang from. */
export function wire(pts: THREE.Vector3[]) {
  for (let i = 0; i < pts.length - 1; i++) wires.push(...pts[i].toArray(), ...pts[i + 1].toArray());
}

/** Bulbs strung along a hanging cable from `a` to `b`. */
export function string(a: THREE.Vector3, b: THREE.Vector3, sag: number, gap: number, cols: number[], o: { size?: number; speed?: number; wire?: boolean } = {}) {
  const len = a.distanceTo(b);
  const n = Math.max(2, Math.round(len / gap));
  const at = (t: number) => new THREE.Vector3().lerpVectors(a, b, t).setY(a.y + (b.y - a.y) * t - sag * 4 * t * (1 - t));
  for (let i = 0; i <= n; i++) {
    const p = at(i / n);
    p.y -= 0.05;
    bulb(p, cols[i % cols.length], o.size ?? 0.2, o.speed ?? 0, (i * 0.37) % 1);
  }
  if (o.wire !== false) wire(Array.from({ length: 11 }, (_, i) => at(i / 10)));
}

/** Put every fixed bulb and cable into the scene, in stretches so what's off screen isn't drawn. */
export function hangBulbs(scene: THREE.Scene, chunk = 70) {
  const by = new Map<string, Bulb[]>();
  for (const b of fixed) {
    const k = `${Math.floor(b.p.x / chunk)},${Math.floor(b.p.z / chunk)}`;
    let l = by.get(k);
    if (!l) by.set(k, (l = []));
    l.push(b);
  }
  const out: THREE.Object3D[] = [];
  for (const l of by.values()) out.push(bulbPoints(l));
  if (wires.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
    const ln = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x10131c }));
    ln.frustumCulled = false;
    out.push(ln);
  }
  for (const o of out) scene.add(o);
  fixed = [];
  wires = [];
  return out;
}

export function updateBulbs(dt: number, camera: THREE.PerspectiveCamera, pixels: number, fog: number) {
  uniforms.uTime.value += dt;
  uniforms.uFog.value = fog;
  uniforms.uScale.value = pixels / (2 * Math.tan((camera.fov * Math.PI) / 360));
}
