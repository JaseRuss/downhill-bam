import * as THREE from 'three';

/** A tiling noise texture: r = height, g/b = its slope, a = white noise for glints and specks. */
function make() {
  const N = 256;
  let seed = 90125;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const h = new Float32Array(N * N);
  let amp = 1;
  for (const cells of [6, 13, 29, 61]) {
    const g = new Float32Array(cells * cells).map(() => rnd());
    for (let y = 0; y < N; y++) {
      const fy = (y / N) * cells, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty);
      for (let x = 0; x < N; x++) {
        const fx = (x / N) * cells, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx);
        const at = (i: number, j: number) => g[(j % cells) * cells + (i % cells)];
        const a = at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx, b = at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx;
        h[y * N + x] += (a * (1 - sy) + b * sy) * amp;
      }
    }
    amp *= 0.55;
  }
  // stretched so it uses the whole range, evenly
  const sorted = Float32Array.from(h).sort();
  const lo = sorted[Math.floor(sorted.length * 0.02)], hi = sorted[Math.floor(sorted.length * 0.98)];
  const px = new Uint8Array(N * N * 4);
  const v = (x: number, y: number) => Math.min(1, Math.max(0, (h[((y + N) % N) * N + ((x + N) % N)] - lo) / (hi - lo)));
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4;
      px[i] = v(x, y) * 255;
      px[i + 1] = Math.min(255, Math.max(0, 127.5 + (v(x + 1, y) - v(x - 1, y)) * 900));
      px[i + 2] = Math.min(255, Math.max(0, 127.5 + (v(x, y + 1) - v(x, y - 1)) * 900));
      px[i + 3] = rnd() * 255;
    }
  }
  const t = new THREE.DataTexture(px, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

let tex: THREE.Texture | null = null;
export const noiseTex = () => (tex ??= make());
