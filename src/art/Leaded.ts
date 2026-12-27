import * as THREE from 'three';
import { rng } from './Textures';

/**
 * Eight lights of stained glass side by side, drawn the way it's made: a design in flat shapes, every
 * shape cut into smaller pieces, no two pieces quite the same colour, and lead round all of them. The
 * alpha channel holds a number for each piece (so it can catch the sky at its own angle), 0 for lead.
 */
const W = 96, H = 1024, N = 8;
type C = readonly [number, number, number];
const RUBY: C = [150, 14, 24], BLUE: C = [18, 44, 150], DEEP: C = [12, 22, 92], GOLD: C = [226, 160, 34], GREEN: C = [22, 104, 52], VIOLET: C = [96, 30, 120], WHITE: C = [226, 222, 196], PALE: C = [170, 186, 178], SKY: C = [70, 130, 190], SKIN: C = [214, 168, 130], AMBER: C = [190, 92, 20], BROWN: C = [92, 52, 26], ROSE: C = [190, 70, 92];

let tex: THREE.DataTexture | undefined;
export function leadedTex() {
  if (tex) return tex;
  const w = W * N, id = new Int32Array(w * H), col = new Uint8Array(w * H * 4), r = rng(4242);
  const pieces: C[] = [], codes: number[] = [];
  const P = 512; // a figure and what's under it
  // where the cuts go
  const G = 13, gw = Math.ceil(w / G) + 1, gh = Math.ceil(H / G) + 1, sx = new Float32Array(gw * gh), sy = new Float32Array(gw * gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { sx[j * gw + i] = (i + 0.12 + r() * 0.76) * G; sy[j * gw + i] = (j + 0.12 + r() * 0.76) * G; }
  const robes: C[] = [RUBY, GREEN, VIOLET, BLUE, AMBER, WHITE, ROSE, SKY];
  const figs = Array.from({ length: N * 2 }, (_, i) => {
    const bg = i % 2 ? RUBY : BLUE, pick = () => robes[Math.floor(r() * robes.length)];
    let a = pick(), b = pick();
    while (a === bg) a = pick();
    while (b === a || b === bg) b = pick();
    return { bg, alt: i % 2 ? VIOLET : DEEP, a, b, hair: r() < 0.4 ? WHITE : BROWN, staff: r() < 0.5 ? 1 : -1, crown: r() < 0.35, base: r() < 0.5 ? GREEN : VIOLET };
  });
  /** What's at x (-1..1 across the light), y (0..512 up the figure): a colour and a shape number. */
  const at = (f: (typeof figs)[0], x: number, y: number): [C, number, number] => {
    const ax = Math.abs(x);
    if (ax > 0.83) { const k = Math.floor(y / 22); return [k % 3 === 0 ? WHITE : k % 3 === 1 ? f.bg === RUBY ? BLUE : RUBY : GOLD, 1000 + k * 2 + (x > 0 ? 1 : 0), 0]; }
    if (y < 14 || (y > 100 && y < 116)) return [y < 14 ? GOLD : WHITE, y < 14 ? 1 : 2, 1];
    const px = x * 48;
    if (y < 100) {
      // a wee scene in a lozenge
      const v = y - 57, d = Math.abs(px) * 0.9 + Math.abs(v) * 0.95;
      if (d < 30) { const q = Math.hypot(px - 6, v - 9) < 6 ? 1 : Math.hypot(px + 9, v - 4) < 5.5 ? 2 : 0; if (q) return [SKIN, 10 + q, 0]; if (v < 4 && Math.abs(px - 6) < 9) return [f.a, 13, 1]; if (v < 0 && Math.abs(px + 9) < 8) return [f.b, 14, 1]; return [SKY, 15, 1]; }
      if (d < 36) return [GOLD, 16, 1];
      return [f.base, 17, 1];
    }
    const v = y - 116; // 0..396
    if (v > 268) {
      // the canopy: a crocketed gable of pale glass with the blue showing past it
      const g = 340 - v, e = 34 - (v - 268) * 0.42;
      if (Math.abs(px) < Math.max(3, e) && v < 372) { if (Math.abs(px) < e * 0.45 && g > 18) return [f.alt, 30, 1]; return [(Math.floor(v / 18) + (px > 0 ? 1 : 0)) % 3 ? WHITE : GOLD, 31, 1]; }
      if (Math.abs(px) > 29) return [PALE, 32, 1];
      return [f.alt, 33, 1];
    }
    const hx = px, hy = v - 222;
    if (hx * hx + (hy * 0.86) ** 2 < 100) { if (hy > 4 || (hy > -4 && Math.abs(hx) > 7)) return [f.crown && hy > 5 ? GOLD : f.hair, 40, 0]; if (hy < -5 && f.hair === BROWN) return [f.hair, 41, 0]; return [SKIN, 42, 0]; }
    if (Math.hypot(hx, hy) < 19) return [GOLD, 43, 0];
    if (Math.abs(px - f.staff * 24) < 2 && v < 250) return [GOLD, 44, 0];
    if (v < 12) return [GREEN, 45, 1];
    // robes: a mantle hanging open over a tunic
    const half = v > 196 ? 24 - (v - 196) * 1.0 : v > 150 ? 25 : 25 + (150 - v) * 0.05;
    if (v < 214 && Math.abs(px) < half) {
      if (Math.hypot(px - f.staff * 15, v - 142) < 6) return [SKIN, 46, 0];
      if (Math.hypot(px + f.staff * 5, v - 132) < 5.5) return [SKIN, 47, 0];
      const open = 4 + (v < 128 ? (128 - v) * 0.07 : 0) + Math.sin(v * 0.05) * 2;
      if (v < 24 && Math.abs(Math.abs(px) - 8) < 5) return [SKIN, 48, 0];
      if (Math.abs(px + f.staff * 3) < open) return [f.b, 49, 1];
      if (Math.abs(Math.abs(px + f.staff * 3) - open) < 2.6) return [GOLD, 50, 1];
      return [f.a, px > 0 ? 51 : 52, 1];
    }
    return [f.bg, 53, 1];
  };
  const key = new Map<number, number>();
  for (let y = 0; y < H; y++) for (let x = 0; x < w; x++) {
    const L = Math.floor(x / W), n = L * 2 + Math.floor(y / P), [c, shape, cut] = at(figs[n], ((x + 0.5) % W) / (W / 2) - 1, y % P);
    let cell = 0;
    if (cut) {
      const gi = Math.floor(x / G), gj = Math.floor(y / G);
      let best = 1e9;
      for (let j = Math.max(0, gj - 1); j <= Math.min(gh - 1, gj + 1); j++) for (let i = Math.max(0, gi - 1); i <= Math.min(gw - 1, gi + 1); i++) { const q = j * gw + i, dx = sx[q] - x, dy = (sy[q] - y) * 0.7, d = dx * dx + dy * dy; if (d < best) { best = d; cell = q + 1; } }
    }
    const k = (n * 4000 + shape) * 20000 + cell;
    let v = key.get(k);
    if (v === undefined) {
      key.set(k, (v = pieces.length));
      const j = 0.62 + r() * 0.62, t = (r() - 0.5) * 26;
      pieces.push([Math.min(255, c[0] * j + t), Math.min(255, c[1] * j + t * 0.4), Math.min(255, c[2] * j - t)]);
      codes.push(40 + Math.floor(r() * 215));
    }
    id[y * w + x] = v;
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, v = id[i], q = i * 4;
    const lead = v !== id[y * w + ((x + 1) % w)] || v !== id[((y + 1) % H) * w + x] || x % W === 0;
    if (lead) { col[q] = 14; col[q + 1] = 15; col[q + 2] = 17; col[q + 3] = 0; continue; }
    const c = pieces[v], s = 0.9 + 0.2 * r();
    col[q] = Math.max(0, Math.min(255, c[0] * s)); col[q + 1] = Math.max(0, Math.min(255, c[1] * s)); col[q + 2] = Math.max(0, Math.min(255, c[2] * s)); col[q + 3] = codes[v];
  }
  tex = new THREE.DataTexture(col, w, H, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}
