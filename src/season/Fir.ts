import * as THREE from 'three';
import { ball, cyl, extrude, lathe, model, Parts, q } from '../art/Model';
import { color, M } from '../art/Materials';
import { PLATFORM, QUALITY } from '../core/Platform';
import { shade, shadeKey } from '../art/Shade';
import { leafSheet } from '../art/Trees';
import { rng } from '../art/Textures';
import { Bulb, FESTIVE, WARM } from './Bulbs';

/**
 * Christmas trees: a spruce, whorl upon whorl of boughs off a straight stem, each bough a run of
 * sprigs cut from the same picture as the garden pines. The baubles hang from the boughs and the
 * lights are wound along them, so nothing floats.
 */
const FINE = QUALITY.detail >= 1;
export interface TreeOpts { h: number; seed?: number; trunk?: number; baubles?: boolean; lights?: boolean }

interface Bough { a: number; y: number; reach: number; rise: number; sag: number }
const widthOf = (h: number) => h * (h < 3 ? 0.31 : 0.285);
const sprigOf = (h: number) => Math.min(1.05, 0.12 + 0.15 * Math.sqrt(h) + h * 0.02) * (FINE ? 1 : 1.35);

function boughs(h: number, seed: number, trunk: number): Bough[] {
  const r = rng(seed * 31 + 5), out: Bough[] = [], R = widthOf(h), y0 = h * trunk, S = sprigOf(h);
  let y = y0, k = 0;
  while (y < h * 0.955) {
    const t = (y - y0) / (h - y0);
    const reach = R * Math.pow(1 - t, 0.86) * (t < 0.06 ? 0.93 : 1) + S * 0.1;
    const n = Math.max(4, Math.round((2 * Math.PI * reach) / (S * 0.78)));
    for (let i = 0; i < n; i++) {
      out.push({
        a: ((i + (k % 2) * 0.5 + (r() - 0.5) * 0.5) / n) * Math.PI * 2, y: y + (r() - 0.5) * S * 0.3,
        reach: reach * (0.88 + r() * 0.2), rise: THREE.MathUtils.lerp(-0.12, 0.75, t * t), sag: 0.34 * (1 - t * 0.8) + r() * 0.08,
      });
    }
    y += S * THREE.MathUtils.lerp(0.5, 0.34, t);
    k++;
  }
  return out;
}
/** A point `t` of the way along a bough: down with its own weight, then up again at the tip. */
function along(b: Bough, t: number, v = new THREE.Vector3()) {
  const d = b.reach * t;
  return v.set(Math.cos(b.a) * d, b.y + b.rise * d - b.sag * b.reach * (t * t * 1.25 - t * t * t * t * 0.45), Math.sin(b.a) * d);
}

/** The needles, as cards: two to a sprig, crossed, each bent once. */
function needleGeo(h: number, seed: number, trunk: number) {
  const r = rng(seed * 57 + 11), S = sprigOf(h), pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], ix: number[] = [];
  const V = () => new THREE.Vector3(), p = V(), fwd = V(), side = V(), up = V(), dir = V(), x = V(), n = V(), base = V(), w = V(), o = V();
  const Y = new THREE.Vector3(0, 1, 0), R = widthOf(h);
  const card = (at: THREE.Vector3, d: THREE.Vector3, face: THREE.Vector3, size: number, lit: number, tone: number, droop: number) => {
    x.crossVectors(d, face).normalize();
    if (r() < 0.5) x.negate();
    const b = pos.length / 3, rows = 2;
    for (let j = 0; j <= rows; j++) {
      const t = j / rows;
      for (const k of [-0.5, 0.5]) {
        p.copy(at).addScaledVector(d, t * size).addScaledVector(x, (k + 0.045) * size * 0.92).addScaledVector(Y, -droop * size * t * t);
        pos.push(p.x, p.y, p.z);
        // lit as part of a cone, a bit by the way the sprig itself faces
        o.set(p.x, 0, p.z).normalize();
        n.copy(o).multiplyScalar(0.75).addScaledVector(Y, 0.5).addScaledVector(face, 0.35).addScaledVector(x, k * 0.5).normalize();
        nor.push(n.x, n.y, n.z);
        uv.push((k + 0.5) * 0.48 + 0.01, 0.5 + (1 - t) * 0.48 + 0.01);
        const s = lit * (0.55 + 0.45 * t);
        col.push(s * (0.9 + tone * 0.2), s, s * (1.05 - tone * 0.25));
      }
    }
    for (let j = 0; j < rows; j++) {
      const a = b + j * 2;
      // the side that shows from above is the front
      const flip = w.crossVectors(x, d).dot(face) < 0;
      if (flip) ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      else ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  };
  for (const b of boughs(h, seed, trunk)) {
    const L = b.reach, from = Math.max(0.1, 1 - (S * 3.2) / L), m = Math.max(1, Math.ceil((L * (1 - from)) / (S * 0.46)));
    for (let i = 0; i <= m; i++) {
      const t = from + (1 - from) * (i / m), end = i === m;
      along(b, Math.min(t, 0.98), base);
      along(b, Math.min(1, t + 0.1), dir).sub(along(b, t - 0.05, fwd)).normalize();
      side.crossVectors(dir, Y).normalize();
      up.crossVectors(side, dir).normalize();
      const out = Math.hypot(base.x, base.z) / Math.max(0.05, L), lit = 0.3 + 0.7 * out * out;
      for (const k of end ? [0] : [-1, 1]) {
        const an = end ? (r() - 0.5) * 0.4 : k * (0.5 + r() * 0.45), size = S * (end ? 0.95 : 0.8 + 0.25 * r()) * (L < S ? Math.max(0.62, L / S) : 1);
        fwd.copy(dir).multiplyScalar(Math.cos(an)).addScaledVector(side, Math.sin(an)).normalize();
        // laid along the bough, rolled a little either way, then one across it
        const roll = (r() - 0.5) * 0.7 + k * 0.25, tone = r();
        n.copy(up).multiplyScalar(Math.cos(roll)).addScaledVector(side, Math.sin(roll)).normalize();
        const face = n.clone();
        o.copy(base).addScaledVector(fwd, -size * 0.3);
        const root = o.clone();
        card(root, fwd.clone(), face, size, lit * (0.85 + 0.3 * r()), tone, 0.12);
        if (FINE || end) {
          const f2 = face.clone().multiplyScalar(0.35).addScaledVector(w.crossVectors(fwd, face).normalize().clone(), r() < 0.5 ? 0.94 : -0.94).normalize();
          card(root, fwd.clone(), f2, size * 0.92, lit * 0.82, tone, 0.12);
        }
      }
    }
  }
  // the leader, straight up
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI, f = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    card(new THREE.Vector3(0, h * 0.99 - Math.min(S, R) * 0.95, 0), new THREE.Vector3(0, 1, 0), f, Math.min(S, R), 1, 0.5, 0);
  }
  const g = new THREE.BufferGeometry(), f = (a: number[], k: number) => new THREE.Float32BufferAttribute(a, k);
  g.setAttribute('position', f(pos, 3));
  g.setAttribute('normal', f(nor, 3));
  g.setAttribute('uv', f(uv, 2));
  g.setAttribute('color', f(col, 3));
  g.setIndex(ix);
  g.computeBoundingSphere();
  return g;
}

/** A rope of the same stuff along a path, `r` thick: sprigs laid along it, splaying out all round. */
export function greenery(path: THREE.Vector3[], r: number, seed: number) {
  const rnd = rng(seed * 13 + 5), pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], gap = r * 0.62, S = r * 3.1;
  const V = () => new THREE.Vector3(), t = V(), a = V(), b = V(), d = V(), f = V(), x = V(), p = V(), o = V();
  let carry = 0, turn = 0;
  for (let i = 0; i < path.length - 1; i++) {
    t.subVectors(path[i + 1], path[i]);
    const L = t.length();
    if (L < 1e-5) continue;
    t.divideScalar(L);
    a.set(0, Math.abs(t.y) > 0.9 ? 0 : 1, Math.abs(t.y) > 0.9 ? 1 : 0).cross(t).normalize();
    b.crossVectors(t, a);
    let s = carry;
    for (; s < L; s += gap) for (let k = 0; k < 3; k++) {
      const an = (turn += 2.4 + rnd() * 0.5), z = S * (0.8 + rnd() * 0.4), tone = rnd(), roll = (rnd() - 0.5) * 1.6;
      o.copy(a).multiplyScalar(Math.cos(an)).addScaledVector(b, Math.sin(an));
      d.copy(t).multiplyScalar(0.8).addScaledVector(o, 0.42 + rnd() * 0.4).normalize();
      x.crossVectors(d, o).normalize();
      f.crossVectors(x, d).normalize();
      x.multiplyScalar(Math.cos(roll)).addScaledVector(f, Math.sin(roll)).normalize();
      p.copy(path[i]).addScaledVector(t, s).addScaledVector(d, -z * 0.3);
      const corner = (u: number, v: number) => {
        pos.push(p.x + d.x * v * z + x.x * (u - 0.455) * z * 0.9, p.y + d.y * v * z + x.y * (u - 0.455) * z * 0.9, p.z + d.z * v * z + x.z * (u - 0.455) * z * 0.9);
        nor.push(o.x, o.y + 0.35, o.z);
        uv.push(u * 0.48 + 0.01, 0.5 + (1 - v) * 0.48 + 0.01);
        const l = (0.42 + 0.58 * v) * (0.8 + 0.2 * o.y);
        col.push(l * (0.9 + tone * 0.2), l, l * (1.05 - tone * 0.25));
      };
      for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 0], [1, 1], [0, 1]]) corner(u, v);
    }
    carry = s - L;
  }
  const g = new THREE.BufferGeometry(), at = (n: number[], k: number) => new THREE.Float32BufferAttribute(n, k);
  g.setAttribute('position', at(pos, 3));
  g.setAttribute('normal', at(nor, 3));
  g.setAttribute('uv', at(uv, 2));
  g.setAttribute('color', at(col, 3));
  return g;
}

const mats: (THREE.MeshStandardMaterial | undefined)[] = [];
/** Needles. `lit`: the wee bulbs wound through them light them up from close by. */
export function needleMat(lit: boolean) {
  const had = mats[+lit];
  if (had) return had;
  const m = new THREE.MeshStandardMaterial({ map: leafSheet(), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.8, vertexColors: true, alphaToCoverage: !PLATFORM.mobile });
  m.userData.win = 'dry';
  m.userData.vc = m.userData.both = true;
  m.onBeforeCompile = (sh) => {
    shade(m, sh);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_fragment>', /* glsl */ `
        vec4 leaf = texture2D(map, vMapUv);
        {
          vec2 px = fwidth(vMapUv) * ${PLATFORM.mobile ? '512.0' : '1024.0'};
          leaf.a *= 1.0 + 0.4 * max(0.0, log2(max(max(px.x, px.y), 1e-3)));
          vec3 flat_ = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
          leaf.a *= smoothstep(0.06, 0.3, abs(dot(flat_, normalize(vViewPosition))));
          diffuseColor = vec4(leaf.rgb * vec3(0.62, 0.80, 0.66), leaf.a);
        }`)
      .replace('#include <color_fragment>', /* glsl */ `
        diffuseColor.rgb *= vColor.rgb;
        float open = clamp(vColor.g, 0.0, 1.0);
        {
          // snow lies along the tops of the boughs, thickest out at the ends
          float k = texture2D(uNoise, vMapUv * vec2(2.3, 1.7) + vColor.rb * 3.0).r;
          float k2 = texture2D(uNoise, vMapUv * vec2(9.0, 7.0) + vColor.br * 5.0).g;
          // on the needles themselves, so it breaks up into them
          float l = clamp(dot(leaf.rgb, vec3(0.3, 0.6, 0.1)) * 3.4, 0.0, 1.0);
          float fr = (gl_FrontFacing ? 1.0 : 0.1) * smoothstep(0.5, 0.74, k * 0.62 + k2 * 0.16 + open * 0.3 - 0.06) * (0.25 + 0.6 * l);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82, 0.87, 0.95) * (0.35 + 0.65 * open), fr);
        }`)
      .replace('#include <emissivemap_fragment>', lit ? /* glsl */ `
        {
          float g = texture2D(uNoise, vMapUv * 5.0 + vColor.br * 7.0).r;
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.62, 0.28) * (0.25 + 2.4 * smoothstep(0.5, 0.8, g)) * (0.3 + 0.7 * open);
        }` : '')
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularF90 = 0.08;');
  };
  m.customProgramCacheKey = () => `${shadeKey(m)}|fir${lit}`;
  return (mats[+lit] = m);
}

const RED = 0xb3121c, GOLD = 0xe2b23c;
const SETS = [[RED, GOLD, RED, 0xd8dde6], [GOLD, RED, 0x1f6b45, GOLD], [0xd8dde6, 0x2456c4, 0xd8dde6, 0x7fb4e6], [RED, 0x1f6b45, GOLD, 0x7a2a86]];

/** A Christmas tree standing on y = 0 (its lights are separate, see below). */
export function spruce(h: number, seed: number, trunk: number, dressed: boolean) {
  return model(`spruce|${h}|${seed}|${trunk}|${dressed}`, () => {
    const p = new Parts(), R = widthOf(h), y0 = h * trunk;
    p.add(cyl(h * 0.003, h < 3 ? 0.032 : h * 0.017, h * 0.97, q(9, 5)), color(0x3a281a, 0.95), [0, h * 0.485, 0]);
    // the dark of the inside
    p.add(lathe([[0.0001, y0 + R * 0.2], [R * 0.42, y0 + R * 0.1], [R * 0.28, y0 + (h - y0) * 0.3], [R * 0.1, y0 + (h - y0) * 0.62], [0.0001, h * 0.8]], q(12, 7), { cap: 'none' }), color(0x0b1a11, 1));
    if (dressed) {
      const r = rng(seed + 7), cols = SETS[seed % SETS.length], s = Math.min(0.17, 0.026 + h * 0.0105), cap = color(0xc9a24a, 0.3, 0.8);
      const all = boughs(h, seed, trunk), n = Math.round((FINE ? 26 : 12) + h * (FINE ? 9 : 3)), v = new THREE.Vector3();
      for (let i = 0; i < n; i++) {
        const b = all[Math.floor(((i + r() * 0.9) / n) ** 1.05 * all.length)] ?? all[0], k = s * (0.8 + r() * 0.45);
        along(b, 0.93 + r() * 0.12, v);
        v.y -= k * 1.7;
        p.add(ball(k, FINE ? 14 : 7), color(cols[i % 4], i % 3 ? 0.12 : 0.5, i % 3 ? 0.7 : 0.35), [v.x, v.y, v.z]);
        if (FINE) p.add(cyl(k * 0.22, k * 0.22, k * 0.24, 6), cap, [v.x, v.y + k * 1.05, v.z]);
      }
      // the star
      const S = 0.07 + h * 0.03, out: [number, number][] = [];
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + Math.PI / 2, rr = i % 2 ? S * 0.42 : S;
        out.push([Math.cos(a) * rr, Math.sin(a) * rr]);
      }
      p.add(extrude(out, S * 0.26, S * 0.08), M.emissive(0xffc95a, 1.7), [0, h + S * 0.75, 0]);
    }
    const g = p.build();
    const m = new THREE.Mesh(needleGeo(h, seed, trunk), needleMat(dressed));
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    return g;
  });
}

/** Strings of lights, wound out along one bough and in along the next. */
export function spruceLights(h: number, seed: number, trunk: number): Bulb[] {
  const out: Bulb[] = [], r = rng(seed + 91), all = boughs(h, seed, trunk), warm = seed % 2 === 0 || h > 8;
  const gap = (FINE ? 0.19 : 0.34) * (0.55 + h * 0.075), v = new THREE.Vector3();
  let i = 0, carry = 0;
  for (const b of all) {
    // only the outer part shows
    for (let d = b.reach * 0.55 + carry; d < b.reach * 0.97; d += gap) {
      along(b, d / b.reach, v);
      const s = (r() - 0.5) * 0.16 * sprigOf(h);
      out.push({
        p: new THREE.Vector3(v.x - Math.sin(b.a) * s, v.y + 0.03 + 0.05 * sprigOf(h), v.z + Math.cos(b.a) * s),
        hex: warm ? (i % 9 ? WARM[0] : 0xfff0d0) : FESTIVE[i % 5], size: 0.1 + h * 0.008, speed: i % 4 ? 0 : 0.25 + (i % 7) * 0.05, phase: (i * 0.618) % 1,
      });
      i++;
    }
    carry = r() * gap;
  }
  out.push({ p: new THREE.Vector3(0, h + 0.1 + h * 0.03, 0), hex: 0xffd77a, size: 0.28 + h * 0.06, speed: 0, phase: 0 });
  return out;
}
