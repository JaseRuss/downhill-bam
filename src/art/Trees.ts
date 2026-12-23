import * as THREE from 'three';
import { color } from './Materials';
import { drawCanvas, rng } from './Textures';
import { FINE } from './Architecture';
import { model, Parts, pipe, q, cyl } from './Model';
import { treeLimbs } from '../season/Decor';

/**
 * Trees in leaf, for the ten or eleven months it isn't Christmas. They grow on the same branches as
 * the bare ones: each big bough carries a lumpy cloud of leaves with loose sprays round its edge.
 */
let leafMats: THREE.MeshStandardMaterial[] | null = null;
let sprayMats: THREE.MeshStandardMaterial[] | null = null;
const TONES = [0xffffff, 0xd2dcb4, 0xa9bd9a];

function leafDabs(g: CanvasRenderingContext2D, r: () => number, n: number, at: () => [number, number], wrap: number) {
  for (let i = 0; i < n; i++) {
    const [x, y] = at(), k = i / n, l = 22 + k * 26 + r() * 10;
    g.fillStyle = `hsl(${76 + r() * 26}, ${27 + r() * 14}%, ${l}%)`;
    const a = r() * Math.PI, w = 4 + r() * 3, h = 2 + r() * 1.6;
    // near an edge, draw it on the other side too so the texture tiles
    for (const dx of wrap ? [-wrap, 0, wrap] : [0]) for (const dy of wrap ? [-wrap, 0, wrap] : [0]) {
      if (x + dx < -8 || x + dx > 136 || y + dy < -8 || y + dy > 136) continue;
      g.beginPath();
      g.ellipse(x + dx, y + dy, w, h, a, 0, Math.PI * 2);
      g.fill();
    }
  }
}

function leafTex(spray: boolean) {
  const c = drawCanvas(128, 128, 1), g = c.getContext('2d')!, r = rng(spray ? 77 : 31);
  if (spray) {
    leafDabs(g, r, 95, () => {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 54;
      return [64 + Math.cos(a) * d, 64 + Math.sin(a) * d];
    }, 0);
  } else {
    g.fillStyle = '#34452a';
    g.fillRect(0, 0, 128, 128);
    leafDabs(g, r, 620, () => [r() * 128, r() * 128], 128);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (!spray) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function mats() {
  if (!leafMats || !sprayMats) {
    const leaf = leafTex(false), spray = leafTex(true);
    leafMats = TONES.map((c) => new THREE.MeshStandardMaterial({ map: leaf, color: c, roughness: 0.95 }));
    sprayMats = TONES.map((c) => new THREE.MeshStandardMaterial({ map: spray, color: c, roughness: 0.95, alphaTest: 0.45, side: THREE.DoubleSide }));
  }
  return { leafMats, sprayMats };
}

/** One cloud of leaves: a ball knocked out of shape. */
function clump(radius: number, seed: number) {
  const g = new THREE.SphereGeometry(1, q(11, 7), q(8, 5));
  const p = g.getAttribute('position'), uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + 0.13 * Math.sin(x * 4.1 + seed) * Math.sin(z * 4.7 + seed * 1.7) + 0.1 * Math.sin(y * 6.3 + x * 3 + seed * 2.3);
    p.setXYZ(i, x * k * radius, y * k * radius * (y < 0 ? 0.62 : 0.86), z * k * radius);
    uv.setXY(i, uv.getX(i) * Math.round(radius * 3.4), uv.getY(i) * radius * 1.7);
  }
  g.computeVertexNormals();
  return g;
}

export const LEAFY = 5;
/** One of five broadleaved trees, 8 m or so high, standing on the origin. */
export function leafyTreeModel(kind: number) {
  return model(`leafy|${kind}`, () => {
    const p = new Parts(), bark = color(0x5a4636, 0.95), r = rng(kind * 17 + 3), { leafMats, sprayMats } = mats();
    const limbs = treeLimbs(kind).filter((l) => l.r > 0.05);
    for (const l of limbs) p.add(pipe([l.a, l.b], [l.r, l.r * 0.64], { seg: l.r > 0.1 ? 7 : 4 }), bark);
    // the foot of the trunk spreads into the grass
    p.add(cyl(0.22, 0.42, 0.45, q(9, 6), true), bark, [0, 0.16, 0]);
    const c = new THREE.Vector3(), n = new THREE.Vector3();
    const ends = limbs.filter((l) => l.r < 0.1 && l.r > 0.05);
    const top = Math.max(...ends.map((l) => l.b.y)), low = Math.min(...ends.map((l) => l.b.y));
    const quad = new THREE.PlaneGeometry(1, 1);
    ends.filter((_, i) => FINE || i % 2 === 0).forEach((l, i) => {
      const h = (l.b.y - low) / Math.max(0.1, top - low), rad = (FINE ? 1.15 : 1.5) + r() * 0.45;
      // the crown is lighter than the skirts
      const tone = Math.max(0, Math.min(2, Math.round((1 - h) * 2 + (r() - 0.5) * 0.7)));
      c.copy(l.b).addScaledVector(n.subVectors(l.b, l.a).normalize(), 0.35);
      p.add(clump(rad, kind * 7 + i * 1.3), leafMats[tone], [c.x, c.y, c.z], [0, r() * 6.28, 0]);
      for (let k = 0; k < (FINE ? 9 : 4); k++) {
        const a = r() * 6.28, up = r() * 1.5 - 0.6, s = 0.75 + r() * 0.55, w = Math.sqrt(Math.max(0.05, 1 - up * up * 0.8));
        p.add(quad, sprayMats[tone], [c.x + Math.cos(a) * rad * w * 0.96, c.y + up * rad * 0.72, c.z + Math.sin(a) * rad * w * 0.96], [(r() - 0.5) * 1.2, r() * 3.14, r() * 3.14], s);
      }
    });
    return p.build();
  });
}
