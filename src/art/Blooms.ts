import * as THREE from 'three';
import { PLATFORM } from '../core/Platform';
import { XMAS } from '../season/Season';
import { canvas, rng } from './Textures';

const TAU = Math.PI * 2;
let made: THREE.MeshStandardMaterial | null = null;
/** Clumps of flowers to stand in the beds: tulips two ways, a mixed low carpet, and marigolds. */
export const flowers = () => (made ??= paint());
function paint() {
  const C = 256, c = canvas(C * 4, C), g = c.getContext('2d')!, r = rng(31);
  const sets = XMAS ? [['#5b3340', '#8a5a68'], ['#7d7a5a', '#9c9a78'], ['#5d3a66', '#8b6a92'], ['#6a4a3a', '#8a6450']]
    : [['#c8142e', '#e8344a', '#f2b8c4'], ['#f2b81a', '#f6d04a', '#f4efe2'], ['#6a2fa0', '#e8c22a', '#f3f0ea', '#c02a6a', '#3a4fc0'], ['#ef7a14', '#f59a2a', '#d8480f']];
  for (let k = 0; k < 4; k++) {
    const tulip = k < 2, n = tulip ? 26 : 46;
    g.save();
    g.beginPath(); g.rect(k * C + 2, 0, C - 4, C); g.clip();
    for (let i = 0; i < 260; i++) {
      const x = k * C + r() * C, h = C * (tulip ? 0.3 + r() * 0.42 : 0.22 + r() * 0.3), v = 60 + r() * 75;
      g.strokeStyle = `rgb(${v * 0.62 | 0},${v | 0},${v * 0.4 | 0})`;
      g.lineWidth = 3 + r() * 6;
      g.beginPath();
      g.moveTo(x, C);
      g.quadraticCurveTo(x + (r() - 0.5) * 20, C - h * 0.6, x + (r() - 0.5) * 70, C - h);
      g.stroke();
    }
    for (let i = 0; i < n; i++) {
      const x = k * C + 14 + r() * (C - 28), y = C * (tulip ? 0.1 + r() * 0.36 : 0.36 + r() * 0.42), s = tulip ? 13 + r() * 5 : 10 + r() * 6, col = sets[k][Math.floor(r() * sets[k].length)];
      if (tulip) {
        g.strokeStyle = '#4d7a34'; g.lineWidth = 3.5;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 12, C); g.stroke();
        g.fillStyle = col;
        g.beginPath(); g.ellipse(x, y, s * 0.72, s, 0, 0, TAU); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.2)';
        g.beginPath(); g.ellipse(x - s * 0.22, y - s * 0.1, s * 0.2, s * 0.7, 0.12, 0, TAU); g.fill();
        g.fillStyle = 'rgba(40,0,10,0.24)';
        g.beginPath(); g.ellipse(x + s * 0.3, y + s * 0.15, s * 0.24, s * 0.8, -0.1, 0, TAU); g.fill();
      } else {
        g.fillStyle = col;
        for (let a = 0; a < 6; a++) { g.beginPath(); g.arc(x + Math.cos(a * 1.047) * s * 0.55, y + Math.sin(a * 1.047) * s * 0.5, s * 0.5, 0, TAU); g.fill(); }
        g.fillStyle = k === 2 ? '#2a1830' : '#7a3208';
        g.beginPath(); g.arc(x, y, s * 0.24, 0, TAU); g.fill();
      }
    }
    g.restore();
  }
  // bleed colour into the clear parts so the edges don't go dark further off
  const d = g.getImageData(0, 0, C * 4, C), px = d.data;
  for (let x = 0; x < C * 4; x++) {
    let last = [70, 100, 48];
    for (let y = C - 1; y >= 0; y--) {
      const i = (y * C * 4 + x) * 4;
      if (px[i + 3] > 200) last = [px[i], px[i + 1], px[i + 2]];
      else if (px[i + 3] < 30) { px[i] = last[0]; px[i + 1] = last[1]; px[i + 2] = last[2]; px[i + 3] = 1; }
    }
  }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = PLATFORM.mobile ? 2 : 8;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, alphaTest: 0.42, side: THREE.DoubleSide });
}

/** Cut-out clumps, gathered up into one mesh. */
export class Posy {
  private pos: number[] = [];
  private nor: number[] = [];
  private uv: number[] = [];
  private ix: number[] = [];
  /** A clump rooted at `p`, growing `h` along `up` and `w` wide along `side`; lit as if it faced `n`. */
  add(p: THREE.Vector3, up: THREE.Vector3, side: THREE.Vector3, n: THREE.Vector3, w: number, h: number, kind: number, flip = false) {
    const b = this.pos.length / 3, u0 = kind / 4 + 0.01, u1 = (kind + 1) / 4 - 0.01;
    for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) {
      this.pos.push(p.x + side.x * x * w * 0.5 + up.x * y * h, p.y + side.y * x * w * 0.5 + up.y * y * h, p.z + side.z * x * w * 0.5 + up.z * y * h);
      this.nor.push(n.x, n.y, n.z);
      this.uv.push(x < 0 === flip ? u1 : u0, y ? 0.98 : 0);
    }
    this.ix.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.ix);
    const m = new THREE.Mesh(g, flowers());
    m.castShadow = m.receiveShadow = true;
    return m;
  }
}
