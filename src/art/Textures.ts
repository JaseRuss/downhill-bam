import * as THREE from 'three';
import { QUALITY } from '../core/Platform';
import { XMAS } from '../season/Season';

/** Small seeded RNG so procedural art is stable between runs. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

/**
 * A canvas you draw on in w x h units, stored at QUALITY.texScale resolution (half size on phones,
 * where memory is tight) or `sharp` times that on a desktop. The context comes pre-scaled, so
 * drawing code doesn't change.
 */
export function drawCanvas(w: number, h: number, sharp = 1) {
  const k = QUALITY.texScale === 1 ? sharp : QUALITY.texScale;
  const c = canvas(Math.round(w * k), Math.round(h * k));
  if (k !== 1) c.getContext('2d')!.scale(k, k);
  return c;
}

export function tex(c: HTMLCanvasElement, rx = 1, ry = 1, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function hsl(h: number, s: number, l: number) {
  return `hsl(${h},${s}%,${l}%)`;
}

const cache = new Map<string, any>();
function memo<T>(key: string, fn: () => T): T {
  if (!cache.has(key)) cache.set(key, fn());
  return cache.get(key);
}

function speckle(g: CanvasRenderingContext2D, w: number, h: number, r: () => number, n: number, a = 0.08) {
  for (let i = 0; i < n; i++) {
    const v = r() < 0.5 ? 0 : 255;
    g.fillStyle = `rgba(${v},${v},${v},${a * r()})`;
    g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
  }
}

// ------------------------------------------------------------------ grain
/** Tiling fractal noise, 0..1, `N` square: `cells` sets how fine the coarsest octave is. */
function noiseField(N: number, seed: number, cells: number[], fade = 0.6) {
  const r = rng(seed);
  const out = new Float32Array(N * N);
  let amp = 1, total = 0;
  for (const n of cells) {
    const grid = new Float32Array(n * n).map(() => r());
    for (let y = 0; y < N; y++) {
      const fy = (y / N) * n, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty);
      const a0 = (y0 % n) * n, a1 = ((y0 + 1) % n) * n;
      for (let x = 0; x < N; x++) {
        const fx = (x / N) * n, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx), i0 = x0 % n, i1 = (x0 + 1) % n;
        const p = grid[a0 + i0] + (grid[a0 + i1] - grid[a0 + i0]) * sx, q = grid[a1 + i0] + (grid[a1 + i1] - grid[a1 + i0]) * sx;
        out[y * N + x] += (p + (q - p) * sy) * amp;
      }
    }
    total += amp;
    amp *= fade;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

/** Weathering to lay over a painted surface: mottled at every scale, neutral on average. */
function grainCanvas(kind: 'stone' | 'fine') {
  return memo(`grain${kind}`, () => {
    const N = 256;
    const f = kind === 'stone' ? noiseField(N, 5, [5, 11, 23, 47, 97, 181], 0.82) : noiseField(N, 8, [31, 67, 127, 211], 0.95);
    const c = canvas(N, N), g = c.getContext('2d')!, im = g.createImageData(N, N);
    for (let i = 0; i < N * N; i++) {
      const v = Math.max(0, Math.min(255, 128 + (f[i] - 0.5) * 430));
      im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v;
      im.data[i * 4 + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    return c;
  });
}
function weather(g: CanvasRenderingContext2D, w: number, h: number, kind: 'stone' | 'fine', a: number) {
  g.save();
  g.globalCompositeOperation = 'overlay';
  g.globalAlpha = a;
  g.drawImage(grainCanvas(kind), 0, 0, w, h);
  g.restore();
}

// ------------------------------------------------------------------ relief
/**
 * Bumps to go with a painted surface (desktop only; phones make do with the paint). While the colour
 * is painted, heights are painted alongside on a grey canvas; that's turned into a normal map, and
 * `withRelief` hands it to any material wearing the matching texture. Surfaces that differ only in
 * colour share one map.
 */
const RELIEF = QUALITY.detail >= 1;
const reliefs = new WeakMap<object, THREE.Texture>();

class Heights {
  readonly g: CanvasRenderingContext2D | null;
  constructor(readonly w: number, readonly h: number, on = RELIEF, readonly k = 1) {
    this.g = on ? canvas(w * k, h * k).getContext('2d', { willReadFrequently: true })! : null;
    this.g?.scale(k, k);
  }
  rect(x: number, y: number, w: number, h: number, v: number, r = 0) {
    const g = this.g;
    if (!g) return;
    const c = Math.round(v * 255);
    g.fillStyle = `rgb(${c},${c},${c})`;
    if (r <= 0) return void g.fillRect(x, y, w, h);
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fill();
  }
  line(pts: [number, number][], w: number, v: number) {
    const g = this.g;
    if (!g) return;
    const c = Math.round(v * 255);
    g.strokeStyle = `rgb(${c},${c},${c})`;
    g.lineWidth = w;
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
  }
  /** `soft` = how rounded the edges are, `deep` = how pronounced, `rough` = pitting. In pixels. */
  build(soft: number, deep: number, rough = 0) {
    const g = this.g!;
    const w = g.canvas.width, h = g.canvas.height;
    const px = g.getImageData(0, 0, w, h).data;
    let a = new Float32Array(w * h), b = new Float32Array(w * h);
    for (let i = 0; i < a.length; i++) a[i] = px[i * 4] / 255;
    const R = Math.max(1, Math.round(soft)), n = 2 * R + 1;
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < h; y++) {
        let s = 0;
        for (let x = -R; x <= R; x++) s += a[y * w + ((x + w) % w)];
        for (let x = 0; x < w; x++) {
          b[y * w + x] = s / n;
          s += a[y * w + ((x + R + 1) % w)] - a[y * w + ((x - R + w) % w)];
        }
      }
      for (let x = 0; x < w; x++) {
        let s = 0;
        for (let y = -R; y <= R; y++) s += b[((y + h) % h) * w + x];
        for (let y = 0; y < h; y++) {
          a[y * w + x] = s / n;
          s += b[((y + R + 1) % h) * w + x] - b[((y - R + h) % h) * w + x];
        }
      }
    }
    if (rough) {
      const N = 256, f = memo('pits', () => noiseField(N, 21, [17, 41, 83, 151], 0.85));
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) a[y * w + x] += (f[(y % N) * N + (x % N)] - 0.5) * rough;
    }
    const c = canvas(w, h), o = c.getContext('2d')!, im = o.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      const yu = ((y - 1 + h) % h) * w, yd = ((y + 1) % h) * w;
      for (let x = 0; x < w; x++) {
        const dx = (a[y * w + ((x + 1) % w)] - a[y * w + ((x - 1 + w) % w)]) * deep, dy = (a[yd + x] - a[yu + x]) * deep;
        const l = 1 / Math.sqrt(dx * dx + dy * dy + 1), i = (y * w + x) * 4;
        im.data[i] = (-dx * l * 0.5 + 0.5) * 255;
        im.data[i + 1] = (dy * l * 0.5 + 0.5) * 255;
        im.data[i + 2] = (l * 0.5 + 0.5) * 255;
        im.data[i + 3] = 255;
      }
    }
    o.putImageData(im, 0, 0);
    return tex(c, 1, 1, false);
  }
}

/** Pair a colour texture with the relief map stored under `key` (made the first time it's asked for). */
function relieve(t: THREE.Texture, key: string, make: () => THREE.Texture) {
  if (RELIEF) reliefs.set(t.source, memo(`relief_${key}`, make));
  return t;
}

/** Give a material the bumps that belong to its texture, laid out the same way. */
export function withRelief<T extends THREE.MeshStandardMaterial>(mat: T, depth = 1): T {
  const r = mat.map && reliefs.get(mat.map.source);
  if (!r) return mat;
  const n = r.clone();
  n.repeat.copy(mat.map!.repeat);
  n.offset.copy(mat.map!.offset);
  n.needsUpdate = true;
  mat.normalMap = n;
  mat.normalScale.set(depth, depth);
  return mat;
}

// ------------------------------------------------------------------ stone
/** Dressed granite, near white so a material can tint it any colour: mica, feldspar and a bit of weather. */
export function graniteTex() {
  return memo('granite', () => {
    const N = 128, c = canvas(N, N), g = c.getContext('2d')!, r = rng(77);
    const z = new Heights(N, N);
    g.fillStyle = '#d9d7d3';
    g.fillRect(0, 0, N, N);
    z.rect(0, 0, N, N, 0.6);
    const tones = ['#f7f5f1', '#efe9e2', '#b9b4ae', '#a29d98', '#6f6b69', '#e6d9cf'];
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = tones[Math.floor(r() * tones.length)];
      g.globalAlpha = 0.35 + r() * 0.5;
      g.fillRect(r() * N, r() * N, 0.7 + r() * 1.9, 0.7 + r() * 1.9);
    }
    g.globalAlpha = 1;
    weather(g, N, N, 'stone', 0.32);
    return relieve(tex(c), 'granite', () => z.build(1, 1.6, 0.42));
  });
}

/** Bare volcanic rock: beds of it running across, cracks down through them, moss on the ledges. Tiles both ways. */
export function cragTex() {
  return memo('crag', () => {
    const N = 256, c = drawCanvas(N, N), g = c.getContext('2d')!, r = rng(340);
    g.fillStyle = '#b3aa9c';
    g.fillRect(0, 0, N, N);
    /** Draw something, and again over each edge it might cross. */
    const wrap = (f: () => void) => {
      for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) {
        g.save();
        g.translate(dx, dy);
        f();
        g.restore();
      }
    };
    const wave = (x: number, a: number, k: number) => Math.sin((x / N) * Math.PI * 2 + k) * a + Math.sin((x / N) * Math.PI * 6 + k * 2.3) * a * 0.4;
    for (let i = 0; i < 26; i++) {
      const y = r() * N, h = 3 + r() * 15, a = 3 + r() * 5, k = r() * 6, dark = r() < 0.55;
      const fill = dark ? `rgba(60,54,48,${0.1 + r() * 0.2})` : `rgba(226,216,198,${0.1 + r() * 0.2})`;
      wrap(() => {
        g.fillStyle = fill;
        g.beginPath();
        for (let x = 0; x <= N; x += 8) g.lineTo(x, y + wave(x, a, k));
        for (let x = N; x >= 0; x -= 8) g.lineTo(x, y + h + wave(x, a, k + 0.5));
        g.fill();
      });
    }
    // cracks: a dark line with a lit edge
    for (let i = 0; i < 34; i++) {
      const pts: [number, number][] = [[r() * N, r() * N]];
      const n = 3 + Math.floor(r() * 5), flat = r() < 0.3;
      for (let j = 0; j < n; j++) {
        const [x, y] = pts[j];
        pts.push(flat ? [x + 8 + r() * 14, y + (r() - 0.5) * 7] : [x + (r() - 0.5) * 11, y + 7 + r() * 14]);
      }
      const w = 0.7 + r() * 1.5;
      wrap(() => {
        for (const [o, col] of [[1.1, 'rgba(235,226,210,.35)'], [0, 'rgba(38,33,29,.7)']] as [number, string][]) {
          g.strokeStyle = col;
          g.lineWidth = w;
          g.beginPath();
          for (const [x, y] of pts) g.lineTo(x + o, y + o * 0.4);
          g.stroke();
        }
      });
    }
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = r() < 0.5 ? `rgba(50,45,40,${r() * 0.28})` : `rgba(240,232,216,${r() * 0.24})`;
      g.fillRect(r() * N, r() * N, 1 + r() * 2, 1 + r() * 2);
    }
    for (let i = 0; i < 26; i++) {
      const x = r() * N, y = r() * N;
      for (let j = 0; j < 26; j++) {
        g.fillStyle = `rgba(${84 + r() * 34},${100 + r() * 30},${56 + r() * 16},${0.12 + r() * 0.26})`;
        g.fillRect((x + (r() - 0.5) * 34 + N) % N, (y + (r() - 0.5) * 9 + N) % N, 2 + r() * 3, 1 + r() * 2);
      }
    }
    return tex(c);
  });
}

/** Edinburgh sandstone ashlar. tone: hue-ish (25..45), light: base lightness. */
export function drawAshlar(g: CanvasRenderingContext2D, w: number, h: number, seed: number, hue = 35, light = 52, rowH = 28, z: Heights | null = null) {
  const r = rng(seed);
  g.fillStyle = hsl(hue, 14, light - 20);
  g.fillRect(0, 0, w, h);
  z?.rect(0, 0, w, h, 0.1);
  const rows = Math.round(h / rowH);
  const rh = h / rows; // whole courses, so the tile meets itself top to bottom
  for (let k = 0; k < rows; k++) {
    const y = k * rh;
    let x = -r() * 60;
    while (x < w) {
      const bw = 50 + r() * 70;
      const l = light - 7 + r() * 13;
      // mostly buff, with the odd rosy, grey or blackened stone
      const odd = r();
      const hh = odd < 0.08 ? hue - 9 : hue + (r() - 0.5) * 8, sat = odd < 0.08 ? 19 : odd < 0.16 ? 6 : 11 + r() * 8;
      g.fillStyle = hsl(hh, sat, odd > 0.95 ? l - 13 : l);
      g.fillRect(x + 1.2, y + 1.2, bw - 2.4, rh - 2.4);
      // worn arrises: lit along the top and left, shaded underneath
      g.fillStyle = `rgba(255,244,222,${0.10 + r() * 0.10})`;
      g.fillRect(x + 1.2, y + 1.2, bw - 2.4, 1.6);
      g.fillRect(x + 1.2, y + 1.2, 1.4, rh - 2.4);
      g.fillStyle = `rgba(0,0,0,${0.10 + r() * 0.10})`;
      g.fillRect(x + 2, y + rh - 4.2, bw - 4, 3);
      // droved tooling on some, rock-faced lumps on others
      const face = r();
      const top = 0.72 + r() * 0.16;
      z?.rect(x + 2, y + 2, bw - 4, rh - 4, top, 2.5);
      if (face < 0.3) {
        for (let i = 4; i < bw - 5; i += 3.4) {
          g.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.05})`;
          g.fillRect(x + i, y + 4, 1.1, rh - 9);
        }
      } else if (face < 0.55) {
        for (let i = 0; i < 4; i++) {
          const bx = x + 5 + r() * (bw - 22), by = y + 4 + r() * (rh - 14), s = 5 + r() * 9;
          g.fillStyle = r() < 0.5 ? 'rgba(255,240,215,.07)' : 'rgba(0,0,0,.08)';
          g.beginPath();
          g.ellipse(bx + s / 2, by + 3, s, 3 + r() * 3, r() * 3, 0, 6.3);
          g.fill();
          z?.rect(bx, by, s, 5 + r() * 3, top + (r() - 0.45) * 0.3, 3);
        }
      }
      x += bw;
    }
  }
  weather(g, w, h, 'stone', 0.34);
  weather(g, w, h, 'fine', 0.26);
  // soot/grime streaks (Auld Reekie!)
  for (let i = 0; i < 26; i++) {
    const x = r() * w, len = h * (0.2 + r() * 0.8);
    const grad = g.createLinearGradient(0, 0, 0, len);
    grad.addColorStop(0, `rgba(20,18,16,${0.16 + r() * 0.18})`);
    grad.addColorStop(1, 'rgba(20,18,16,0)');
    g.fillStyle = grad;
    g.fillRect(x, 0, 6 + r() * 26, len);
  }
}

export function ashlarTex(hue = 35, light = 52, seed = 1) {
  return memo(`ash${hue}_${light}_${seed}`, () => {
    const c = drawCanvas(512, 512);
    const fresh = RELIEF && !cache.has(`relief_ash${seed}`);
    const z = fresh ? new Heights(512, 512) : null;
    drawAshlar(c.getContext('2d')!, 512, 512, seed, hue, light, 28, z);
    return relieve(tex(c), `ash${seed}`, () => z!.build(1.6, 3.2, 0.5));
  });
}

/** Setts: granite blocks a hand's breadth across, domed by three centuries of wheels. */
export function cobbleTex() {
  return memo('cobble', () => {
    const S = 512;
    const c = canvas(S, S);
    const g = c.getContext('2d')!;
    const z = new Heights(S, S);
    const r = rng(7);
    g.fillStyle = '#262423';
    g.fillRect(0, 0, S, S);
    speckle(g, S, S, r, 5000, 0.14);
    z.rect(0, 0, S, S, 0);
    const rowH = 32;
    for (let y = 0; y < S; y += rowH) {
      // whole rows of setts, squeezed to meet themselves at the tile's edge
      const ws: number[] = [];
      let sum = 0;
      while (sum < S - 24) {
        const w = 38 + r() * 26;
        ws.push(w);
        sum += w;
      }
      let x = -r() * 30;
      for (const w0 of ws) {
        const w = (w0 * S) / sum;
        const kind = r();
        const [hue, sat] = kind < 0.16 ? [14 + r() * 8, 9] : kind < 0.36 ? [214, 3 + r() * 3] : [25 + r() * 20, 5 + r() * 6];
        const l = 34 + r() * 18, v = 0.55 + r() * 0.35;
        const px = x + 2 + r() * 1.5, py = y + 2 + r() * 1.5, pw = w - 4 - r() * 2, ph = rowH - 4 - r() * 2;
        for (const ox of [0, S]) {
          // drawn twice, a tile apart, for the setts that run off the edge
          const X = px + ox;
          if (X > S || X + pw < 0) continue;
          const dome = g.createRadialGradient(X + pw * 0.45, py + ph * 0.38, 2, X + pw / 2, py + ph / 2, pw * 0.68);
          dome.addColorStop(0, hsl(hue, sat, l + 9));
          dome.addColorStop(0.65, hsl(hue, sat, l));
          dome.addColorStop(1, hsl(hue, sat, l - 15));
          g.fillStyle = dome;
          g.beginPath();
          g.roundRect(X, py, pw, ph, 8);
          g.fill();
          z.rect(X + 1, py + 1, pw - 2, ph - 2, v * 0.75, 8);
          z.rect(X + 5, py + 5, pw - 10, ph - 10, v, 7);
        }
        x += w;
      }
    }
    weather(g, S, S, 'stone', 0.25);
    weather(g, S, S, 'fine', 0.4);
    // mica in the granite
    for (let i = 0; i < 1500; i++) {
      g.fillStyle = `rgba(255,255,255,${r() * 0.28})`;
      g.fillRect(r() * S, r() * S, 1, 1);
    }
    return relieve(tex(c), 'cobble', () => z.build(2.6, 4.6, 0.35));
  });
}

/** Caithness flags: riven, worn, cracked here and there, and dotted with chewing gum. */
export function flagTex() {
  return memo('flags', () => {
    const c = drawCanvas(256, 256, 2);
    const g = c.getContext('2d')!;
    const z = new Heights(256, 256, RELIEF, 2);
    const r = rng(11);
    g.fillStyle = '#3f3c3a';
    g.fillRect(0, 0, 256, 256);
    z.rect(0, 0, 256, 256, 0.1);
    for (let y = 0; y < 256; y += 64) {
      const ws = [70 + r() * 40, 70 + r() * 40, 70 + r() * 40];
      const sum = ws[0] + ws[1] + ws[2];
      let x = (y / 64) % 2 ? -38 : 0;
      for (const w0 of ws) {
        const w = (w0 * 256) / sum;
        const l = 50 + r() * 12, hue = r() < 0.3 ? 50 : 30, v = 0.6 + r() * 0.12;
        const crack = r() < 0.3 ? [r(), r(), r(), r()] : null;
        for (const ox of [0, 256]) {
          const X = x + ox;
          if (X > 256 || X + w < 0) continue;
          g.fillStyle = hsl(hue, 5, l);
          g.fillRect(X + 1.4, y + 1.4, w - 2.8, 61.2);
          g.fillStyle = 'rgba(255,255,255,.12)';
          g.fillRect(X + 1.4, y + 1.4, w - 2.8, 1.2);
          g.fillStyle = 'rgba(0,0,0,.14)';
          g.fillRect(X + 1.4, y + 61, w - 2.8, 1.6);
          z.rect(X + 1.6, y + 1.6, w - 3.2, 60.8, v, 2);
          if (crack) {
            const pts: [number, number][] = [[X + w * (0.2 + crack[0] * 0.6), y + 2], [X + w * (0.2 + crack[1] * 0.6), y + 20], [X + w * (0.2 + crack[2] * 0.6), y + 42], [X + w * (0.2 + crack[3] * 0.6), y + 62]];
            g.strokeStyle = 'rgba(20,18,16,.55)';
            g.lineWidth = 0.9;
            g.beginPath();
            pts.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b)));
            g.stroke();
            z.line(pts, 1.2, 0.3);
          }
        }
        x += w;
      }
    }
    weather(g, 256, 256, 'stone', 0.3);
    weather(g, 256, 256, 'fine', 0.3);
    for (let i = 0; i < 26; i++) {
      g.fillStyle = r() < 0.6 ? 'rgba(30,28,27,.4)' : 'rgba(214,210,200,.3)';
      g.beginPath();
      g.ellipse(r() * 256, r() * 256, 1 + r() * 1.8, 0.8 + r() * 1.5, r() * 3, 0, 6.3);
      g.fill();
    }
    return relieve(tex(c), 'flags', () => z.build(2.4, 5.5, 0.4));
  });
}

/** West Highland slates: blue-grey with purple and green ones among them, and a bloom of lichen. */
export function slateTex() {
  return memo('slate', () => {
    const c = canvas(256, 256);
    const g = c.getContext('2d')!;
    const z = new Heights(256, 256);
    const r = rng(3);
    g.fillStyle = '#16191d';
    g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 16) {
      let x = (y / 16) % 2 ? -12 : 0;
      while (x < 256) {
        const k = r();
        g.fillStyle = k < 0.1 ? hsl(285, 9, 25 + r() * 7) : k < 0.2 ? hsl(150, 8, 25 + r() * 8) : hsl(215, 11, 21 + r() * 13);
        const sag = r() * 1.6;
        g.beginPath();
        g.roundRect(x + 0.8, y, 22.4, 13.6 + sag, [0, 0, 2.5, 2.5]);
        g.fill();
        g.fillStyle = 'rgba(255,255,255,.10)';
        g.fillRect(x + 1.5, y + 11.6 + sag, 21, 1.2);
        // each course laps the one below, so it's thickest at its tail
        z.rect(x + 0.8, y, 22.4, 5, 0.35);
        z.rect(x + 0.8, y + 4, 22.4, 5, 0.55);
        z.rect(x + 0.8, y + 8, 22.4, 5.6 + sag, 0.75 + r() * 0.12);
        x += 24;
      }
    }
    weather(g, 256, 256, 'fine', 0.5);
    for (let i = 0; i < 60; i++) {
      g.fillStyle = r() < 0.7 ? `rgba(168,176,150,${0.08 + r() * 0.16})` : `rgba(196,150,70,${0.08 + r() * 0.14})`;
      g.beginPath();
      g.ellipse(r() * 256, r() * 256, 1 + r() * 4, 1 + r() * 3, 0, 0, 6.3);
      g.fill();
    }
    return relieve(tex(c), 'slate', () => z.build(1, 3, 0.25));
  });
}

export function woodTex(hue = 28, light = 30, seed = 5, vertical = true) {
  return memo(`wood${hue}_${light}_${seed}_${vertical}`, () => {
    const c = canvas(256, 256);
    const g = c.getContext('2d')!;
    const fresh = RELIEF && !cache.has(`relief_wood${seed}_${vertical}`);
    const z = new Heights(256, 256, fresh);
    const r = rng(seed);
    const n = 6, bw = 256 / n;
    if (!vertical) {
      // painted upright, then laid on its side
      g.translate(256, 0);
      g.rotate(Math.PI / 2);
      z.g?.translate(256, 0);
      z.g?.rotate(Math.PI / 2);
    }
    for (let i = 0; i < n; i++) {
      const x0 = i * bw;
      g.fillStyle = hsl(hue + r() * 7 - 1, 38 + r() * 12, light + r() * 11);
      g.fillRect(x0, 0, bw + 0.5, 256);
      z.rect(x0, 0, bw + 0.5, 256, 0.62 + r() * 0.12);
      g.save();
      g.beginPath();
      g.rect(x0, 0, bw, 256);
      g.clip();
      // the grain runs the length of the board and swims round a knot or two
      const knots = Array.from({ length: Math.floor(r() * 2.4) }, () => [x0 + bw * (0.25 + r() * 0.5), 20 + r() * 216, 2.5 + r() * 3]);
      for (let k = 0; k < 24; k++) {
        const gx = x0 + (k + r()) * (bw / 24), dark = r() < 0.75;
        g.strokeStyle = dark ? `rgba(20,10,0,${0.07 + r() * 0.16})` : `rgba(255,225,180,${0.04 + r() * 0.08})`;
        g.lineWidth = 0.6 + r() * 1.2;
        g.beginPath();
        for (let y = 0; y <= 256; y += 8) {
          let x = gx + Math.sin((y / 256) * Math.PI * 2 + seed) * 1.2;
          for (const [kx, ky, kr] of knots) {
            const dy = (y - ky) / (kr * 4), pull = Math.exp(-dy * dy) * kr * 2.2;
            x += Math.sign(x - kx || 1) * pull * Math.exp(-Math.abs(x - kx) / (kr * 3));
          }
          if (y) g.lineTo(x, y);
          else g.moveTo(x, y);
        }
        g.stroke();
      }
      for (const [kx, ky, kr] of knots) {
        for (let q = 3; q > 0; q--) {
          g.fillStyle = `rgba(35,16,4,${0.22 + (3 - q) * 0.12})`;
          g.beginPath();
          g.ellipse(kx, ky, (kr * q) / 3, (kr * 1.5 * q) / 3, 0, 0, 6.3);
          g.fill();
        }
      }
      g.restore();
      // the gap between boards, a lit edge beside it, and the nails
      g.fillStyle = 'rgba(0,0,0,.55)';
      g.fillRect(x0, 0, 1.6, 256);
      g.fillStyle = 'rgba(255,235,200,.14)';
      g.fillRect(x0 + 1.6, 0, 1.2, 256);
      z.rect(x0 - 1, 0, 3, 256, 0.05);
      for (const y of [14, 242]) for (const f of [0.28, 0.74]) {
        g.fillStyle = 'rgba(15,12,10,.6)';
        g.beginPath();
        g.arc(x0 + bw * f, y, 1.3, 0, 6.3);
        g.fill();
        g.fillStyle = 'rgba(80,40,15,.18)';
        g.fillRect(x0 + bw * f - 0.8, y, 1.6, 12);
      }
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    weather(g, 256, 256, 'fine', 0.3);
    return relieve(tex(c), `wood${seed}_${vertical}`, () => z.build(1, 2.4, 0.18));
  });
}

export function barrelTex() {
  return memo('barrel', () => {
    const c = canvas(256, 256);
    const g = c.getContext('2d')!;
    g.drawImage(woodTex(26, 28, 9).image as HTMLCanvasElement, 0, 0);
    for (const y of [28, 92, 164, 228]) {
      g.fillStyle = '#2a2a2c';
      g.fillRect(0, y - 7, 256, 14);
      g.fillStyle = 'rgba(255,255,255,.18)';
      g.fillRect(0, y - 6, 256, 3);
    }
    g.save();
    g.translate(128, 128);
    g.fillStyle = 'rgba(250,240,210,.85)';
    g.font = 'bold 22px Georgia';
    g.textAlign = 'center';
    g.fillText('AULD', 0, -6);
    g.fillText('SCUNNER', 0, 18);
    g.font = 'italic 13px Georgia';
    g.fillText('18 yr · cask strength', 0, 36);
    g.restore();
    return tex(c);
  });
}

/** The lettered end of the big cask over the whisky shop. */
export function caskHeadTex() {
  return sign(memo('caskhead', () => {
    const c = drawCanvas(256, 256), g = c.getContext('2d')!;
    g.drawImage(woodTex(28, 34, 5).image as HTMLCanvasElement, 0, 0, 256, 256);
    const s = g.createRadialGradient(128, 128, 60, 128, 128, 130);
    s.addColorStop(0, 'rgba(0,0,0,0)');
    s.addColorStop(1, 'rgba(0,0,0,.6)');
    g.fillStyle = s;
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = g.fillStyle = '#f0dfae';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(128, 128, 112, 0, 6.3);
    g.stroke();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    // round the top, then round the foot the other way up
    const arc = (t: string, r: number, step: number, up: boolean) => [...t].forEach((ch, i) => {
      const a = (i - (t.length - 1) / 2) * step * (up ? 1 : -1);
      g.save();
      g.translate(128, 128);
      g.rotate(a);
      g.fillText(ch, 0, up ? -r : r);
      g.restore();
    });
    g.font = 'bold 26px Georgia';
    arc('THE AULD SCUNNER', 92, 0.205, true);
    g.font = 'bold 19px Georgia';
    arc('UISGE BEATHA', 94, 0.17, false);
    g.font = 'bold 40px Georgia';
    g.fillText('WHISKY', 128, 118);
    g.font = 'italic 21px Georgia';
    g.fillText('aged, like us', 128, 152);
    weather(g, 256, 256, 'fine', 0.25);
    return tex(c);
  }));
}

/** Tartan sett from a list of [colour, width] stripes. */
export function tartanTex(name: string, stripes: [string, number][]) {
  return memo(`tartan_${name}`, () => {
    const total = stripes.reduce((a, s) => a + s[1], 0);
    const size = 256;
    const c = canvas(size, size);
    const g = c.getContext('2d')!;
    const scale = size / (total * 2);
    const seq = [...stripes, ...stripes.slice().reverse()];
    let p = 0;
    for (const [col, w] of seq) {
      g.fillStyle = col;
      g.fillRect(p, 0, w * scale, size);
      p += w * scale;
    }
    p = 0;
    g.globalAlpha = 0.55;
    for (const [col, w] of seq) {
      g.fillStyle = col;
      g.fillRect(0, p, size, w * scale);
      p += w * scale;
    }
    g.globalAlpha = 1;
    // twill weave hint
    g.strokeStyle = 'rgba(0,0,0,.12)';
    for (let i = -size; i < size; i += 4) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i + size, size);
      g.stroke();
    }
    return tex(c, 2, 2);
  });
}

export const TARTANS = {
  red: [['#a3121b', 12], ['#0d2a52', 4], ['#a3121b', 2], ['#0f4d2a', 6], ['#e9d26a', 1], ['#0f4d2a', 6], ['#a3121b', 8]] as [string, number][],
  green: [['#0f4d2a', 10], ['#0d2a52', 6], ['#111', 3], ['#0d2a52', 6], ['#0f4d2a', 10], ['#c22', 1]] as [string, number][],
  blue: [['#18306b', 10], ['#111', 4], ['#18306b', 3], ['#fff', 1], ['#18306b', 3], ['#3b7a3b', 8]] as [string, number][],
  dress: [['#eee', 10], ['#c11', 3], ['#eee', 3], ['#111', 2], ['#eee', 3], ['#e5c64a', 1]] as [string, number][],
};

/** What's to be seen at a lit window in December. `ge` gets whatever of it glows. */
function windowDisplay(gs: CanvasRenderingContext2D[], x: number, y: number, w: number, h: number, r: () => number) {
  const kind = r(), LIGHTS = ['#ff3b30', '#3ddc5a', '#ffd23f', '#4a90ff', '#ff6ad5'];
  const seq = Array.from({ length: 24 }, () => r());
  for (const g of gs) {
    const cx = x + w / 2, base = y + h - 3;
    if (kind < 0.3) {
      // the tree, always in the window so the neighbours can see it
      g.fillStyle = '#12331c';
      for (let k = 0; k < 4; k++) {
        const yy = base - 10 - k * 10, hw = 15 - k * 3;
        g.beginPath();
        g.moveTo(cx - hw, yy);
        g.lineTo(cx + hw, yy);
        g.lineTo(cx, yy - 17);
        g.fill();
      }
      g.fillRect(cx - 2, base - 10, 4, 10);
      for (let i = 0; i < 16; i++) {
        const t = i / 16, hw = 14 * (1 - t);
        g.fillStyle = LIGHTS[i % 5];
        g.beginPath();
        g.arc(cx + (seq[i] - 0.5) * 2 * hw, base - 12 - t * 40, 1.5, 0, 6.3);
        g.fill();
      }
      g.fillStyle = '#ffe98a';
      star(g, cx, base - 60, 4.5);
    } else if (kind < 0.5) {
      // a candle arch
      g.fillStyle = '#5a2c12';
      g.fillRect(cx - 19, base - 5, 38, 5);
      for (let k = -3; k <= 3; k++) {
        const yy = base - 24 + Math.abs(k) * 4.5;
        g.fillStyle = '#7a3c18';
        g.fillRect(cx + k * 5.6 - 1, yy, 2, base - yy);
        g.fillStyle = '#fff6d8';
        g.beginPath();
        g.ellipse(cx + k * 5.6, yy - 3, 1.6, 3.2, 0, 0, 6.3);
        g.fill();
      }
    } else if (kind < 0.68) {
      // coloured lights round the frame
      for (let i = 0; i < 26; i++) {
        const t = i / 26, per = 2 * (w + h) * t;
        const [px, py] = per < w ? [x + per, y] : per < w + h ? [x + w, y + per - w] : per < 2 * w + h ? [x + w - (per - w - h), y + h] : [x, y + h - (per - 2 * w - h)];
        g.fillStyle = LIGHTS[i % 5];
        g.beginPath();
        g.arc(px + Math.sign(cx - px) * 3.5, py + Math.sign(y + h / 2 - py) * 3.5, 2, 0, 6.3);
        g.fill();
      }
    } else if (kind < 0.8) {
      // a paper star
      g.fillStyle = '#ff5a36';
      star(g, cx, y + h * 0.32, 13);
      g.fillStyle = '#ffd9a0';
      star(g, cx, y + h * 0.32, 6);
    } else if (kind < 0.9) {
      // the cat, watching the street
      g.fillStyle = '#1a1210';
      g.beginPath();
      g.ellipse(cx + 8, base - 8, 6, 9, 0, 0, 6.3);
      g.ellipse(cx + 8, base - 20, 4.5, 4.2, 0, 0, 6.3);
      g.fill();
      g.fillRect(cx + 4, base - 27, 2.6, 5);
      g.fillRect(cx + 9.6, base - 27, 2.6, 5);
    }
  }
}

function star(g: CanvasRenderingContext2D, x: number, y: number, R: number, r0 = 0.42) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? R * r0 : R;
    if (i) g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    else g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.fill();
}

/** Window-lit tenement facade: 4 bays x 4 floors per tile. Returns [map, emissive]. */
export function facadeTex(hue: number, light: number, seed: number): [THREE.Texture, THREE.Texture] {
  return memo(`facade${hue}_${light}_${seed}`, () => {
    const W = 512, Hh = 512;
    // the glow and the relief depend only on the seed, so every colour of stone shares them
    const glowKey = `facadeglow${seed}`;
    const firstGlow = !cache.has(glowKey);
    const c = drawCanvas(W, Hh, 1.5), e = firstGlow ? drawCanvas(W, Hh) : canvas(1, 1);
    const z = RELIEF && !cache.has(`relief_facade${seed}`) ? new Heights(W, Hh) : null;
    const g = c.getContext('2d')!, ge = e.getContext('2d')!;
    const r = rng(seed);
    drawAshlar(g, W, Hh, seed * 13 + 1, hue, light, 22, z);
    ge.fillStyle = '#000';
    ge.fillRect(0, 0, W, Hh);
    const bayW = W / 4, floorH = Hh / 4;
    for (let fy = 0; fy < 4; fy++) {
      // string course
      g.fillStyle = hsl(hue, 12, light - 4);
      g.fillRect(0, fy * floorH + floorH - 8, W, 6);
      g.fillStyle = 'rgba(255,244,222,.16)';
      g.fillRect(0, fy * floorH + floorH - 8, W, 1.5);
      g.fillStyle = 'rgba(0,0,0,.3)';
      g.fillRect(0, fy * floorH + floorH - 2, W, 3);
      z?.rect(0, fy * floorH + floorH - 8, W, 6, 1);
      for (let bx = 0; bx < 4; bx++) {
        const ww = 50, wh = 82;
        const x = bx * bayW + (bayW - ww) / 2, y = fy * floorH + 18;
        // rain and soot run down from the ends of the sill
        for (const sx of [x - 6, x + ww + 1]) {
          const run = g.createLinearGradient(0, y + wh + 8, 0, y + wh + 30);
          run.addColorStop(0, 'rgba(15,13,12,.42)');
          run.addColorStop(1, 'rgba(15,13,12,0)');
          g.fillStyle = run;
          g.fillRect(sx, y + wh + 8, 6, 24);
        }
        // surround
        g.fillStyle = hsl(hue, 12, light + 8);
        g.fillRect(x - 7, y - 7, ww + 14, wh + 12);
        g.fillStyle = 'rgba(0,0,0,.22)';
        for (let k = 1; k < 6; k++) for (const sx of [x - 7, x + ww]) g.fillRect(sx, y - 7 + k * 16, 7, 1);
        g.fillRect(x - 1.5, y - 1.5, ww + 3, 1.5);
        g.fillStyle = 'rgba(255,248,230,.25)';
        g.fillRect(x - 7, y - 7, ww + 14, 1.3);
        g.fillStyle = hsl(hue, 12, light - 10);
        g.fillRect(x - 9, y + wh + 3, ww + 18, 6); // sill
        z?.rect(x - 7, y - 7, ww + 14, wh + 12, 0.95, 1);
        z?.rect(x - 9, y + wh + 3, ww + 18, 6, 1, 1);
        z?.rect(x, y, ww, wh, 0.12);
        const lit = r() < (XMAS ? 0.5 : 0.28);
        if (lit) {
          const grad = g.createLinearGradient(0, y, 0, y + wh);
          grad.addColorStop(0, '#ffe2a3');
          grad.addColorStop(1, '#e79d48');
          g.fillStyle = grad;
          const warm = ge.createRadialGradient(x + ww / 2, y + wh * 0.3, 4, x + ww / 2, y + wh * 0.45, wh * 0.7);
          const [a, b] = [['#ffd592', '#d98a3a'], ['#ffc26a', '#c46f24'], ['#ffe9c4', '#dba765']][Math.floor(r() * 3)];
          warm.addColorStop(0, a);
          warm.addColorStop(1, b);
          ge.fillStyle = warm;
          ge.fillRect(x, y, ww, wh);
        } else {
          // sky in old glass: no two panes hang quite true
          const grad = g.createLinearGradient(x, y, x + ww, y + wh);
          grad.addColorStop(0, '#5d6e7c');
          grad.addColorStop(0.5, '#25303a');
          grad.addColorStop(1, '#3b4855');
          g.fillStyle = grad;
        }
        g.fillRect(x, y, ww, wh);
        const both = [g, ge];
        const drawn = r() < 0.5, cloth = Math.floor(r() * 4);
        if (lit && XMAS) windowDisplay(both, x, y, ww, wh, r);
        if (drawn) {
          // curtains, in folds
          const hue2 = [352, 211, 40, 120][cloth];
          for (let k = 0; k < 5; k++) {
            for (const cx of [x + k * 2.4, x + ww - (k + 1) * 2.4]) {
              g.fillStyle = hsl(hue2, 40, (k % 2 ? 24 : 33) + (lit ? 8 : 0));
              g.fillRect(cx, y, 2.5, wh);
              if (lit) {
                ge.fillStyle = hsl(hue2, 55, k % 2 ? 7 : 13);
                ge.fillRect(cx, y, 2.5, wh);
              }
            }
          }
          g.fillStyle = hsl(hue2, 40, 27);
          g.fillRect(x, y, ww, 5);
        } else if (r() < 0.35) {
          // a roller blind, half down
          const d = 14 + r() * 26;
          g.fillStyle = lit ? '#f0d9a8' : '#a39c8c';
          g.fillRect(x, y, ww, d);
          if (lit) {
            ge.fillStyle = '#8a6330';
            ge.fillRect(x, y, ww, d);
          }
        }
        // the shadow of the lintel, then sash and case: six panes over six
        const sh = g.createLinearGradient(0, y, 0, y + 16);
        sh.addColorStop(0, 'rgba(0,0,0,.5)');
        sh.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = sh;
        g.fillRect(x, y, ww, 16);
        for (const q of both) {
          q.fillStyle = q === g ? '#efe9dc' : '#000';
          q.fillRect(x, y + wh / 2 - 2, ww, 4);
          q.fillRect(x, y, ww, 3);
          q.fillRect(x, y + wh - 3.5, ww, 3.5);
          q.fillRect(x, y, 3, wh);
          q.fillRect(x + ww - 3, y, 3, wh);
          for (const f of [1 / 3, 2 / 3]) q.fillRect(x + ww * f - 0.8, y, 1.6, wh);
          for (const f of [0.25, 0.75]) q.fillRect(x, y + wh * f - 0.8, ww, 1.6);
        }
        g.fillStyle = 'rgba(0,0,0,.4)';
        g.fillRect(x + 3, y + wh / 2 + 2, ww - 6, 1.4);
        if (z) {
          for (const [a, b, d, f] of [[x, y + wh / 2 - 2, ww, 4], [x, y, ww, 3], [x, y + wh - 3.5, ww, 3.5], [x, y, 3, wh], [x + ww - 3, y, 3, wh]]) z.rect(a, b, d, f, 0.4);
        }
        if (XMAS) {
          // snow on the sill and along the meeting rail
          g.fillStyle = '#e9f0fb';
          g.beginPath();
          g.ellipse(x + ww / 2, y + wh + 3.5, ww / 2 + 8, 2.6 + r() * 1.4, 0, Math.PI, 0);
          g.fill();
          g.fillRect(x + 3, y + wh / 2 - 3, ww - 6, 1.4);
          // and frost in the corners of the glass
          for (const [fx, sg] of [[x + 3, 1], [x + ww - 3, -1]]) {
            const fr = g.createRadialGradient(fx, y + wh - 4, 0, fx, y + wh - 4, 13);
            fr.addColorStop(0, 'rgba(226,238,255,.75)');
            fr.addColorStop(1, 'rgba(226,238,255,0)');
            g.fillStyle = fr;
            g.fillRect(sg > 0 ? fx : fx - 13, y + wh - 17, 13, 13);
          }
        }
        // the odd window box or saltire flag
        const extra = r();
        if (extra < 0.06) {
          g.fillStyle = '#1060c0';
          g.fillRect(x + 8, y + 20, 34, 22);
          g.strokeStyle = '#fff';
          g.lineWidth = 4;
          g.beginPath();
          g.moveTo(x + 8, y + 20); g.lineTo(x + 42, y + 42);
          g.moveTo(x + 42, y + 20); g.lineTo(x + 8, y + 42);
          g.stroke();
          ge.fillStyle = '#04101f';
          ge.fillRect(x + 8, y + 20, 34, 22);
        } else if (extra < 0.18) {
          g.fillStyle = '#3a2a1a';
          g.fillRect(x - 4, y + wh - 2, ww + 8, 10);
          for (let k = 0; k < 14; k++) {
            g.fillStyle = XMAS ? (k % 3 ? '#1f5a2c' : '#c4161c') : k % 2 ? '#3f7a34' : ['#d33', '#f5c', '#fd3', '#fff'][Math.floor(r() * 4)];
            g.beginPath();
            g.arc(x + 1 + k * 3.8, y + wh - 4 + (k % 2) * 2, XMAS && !(k % 3) ? 1.8 : 3.2, 0, Math.PI * 2);
            g.fill();
          }
        }
      }
    }
    const m = relieve(tex(c), `facade${seed}`, () => z!.build(1.3, 3, 0.4));
    const em = memo(glowKey, () => tex(e));
    return [m, em] as [THREE.Texture, THREE.Texture];
  });
}

export const SHOP_NAMES = [
  'TARTAN TAT EMPORIUM', 'SHORTBREAD & SONS', 'HAGGIS TO GO', 'YE OLDE GIFTE SHOPPE · EST. 2019',
  'KILTS R ALSO US', 'WHISKY TASTING (MOSTLY)', 'GHOST TOURS — BOO!', 'CASHMERE-ISH', 'BAGPIPE REPAIRS',
  'NAE BOTHER CAFÉ', 'TABLET & TOFFEE', 'MAGNETS & MORE MAGNETS', 'SCOTCH EGG-SPERIENCE', 'SPORRAN SALE',
  "THE DEACON'S DEN", "McGONAGALL'S BAD POETRY", "DOG'S DINNER BISTRO", 'OCH AYE OPTICIANS',
  'PEELY WALLY TANNING', 'HAUD YER WHEESHT LIBRARY', 'DEEP FRIED EVERYTHING', 'BRAW BRAWS (CLOTHING)',
  'FOG & FUDGE', 'NESSIE SIGHTINGS (CLOSED)', 'CLAN NAME FINDER', 'SPOOKY CLOSE TOURS',
];

/** A painted shopfront, and (desktop only: phones are short of memory) a glow map for its windows. */
export function shopTex(name: string, seed: number): [THREE.Texture, THREE.Texture | null] {
  return memo(`shop_${name}_${seed}`, () => {
    const W = 512, Hh = 256;
    const glow = QUALITY.texScale === 1;
    const c = drawCanvas(W, Hh, 1.5), e = glow ? drawCanvas(W, Hh, 0.5) : canvas(1, 1);
    const g = c.getContext('2d')!, ge = e.getContext('2d')!;
    const r = rng(seed);
    const paints = ['#1e3d2f', '#5a1420', '#14284a', '#1c1c1c', '#3d2a5a', '#0f4a4a', '#6a3a12'];
    const paint = paints[Math.floor(r() * paints.length)];
    g.fillStyle = paint;
    g.fillRect(0, 0, W, Hh);
    ge.fillStyle = '#000';
    ge.fillRect(0, 0, W, Hh);
    const hi = 'rgba(255,255,255,.16)', lo = 'rgba(0,0,0,.4)';
    /** A raised (or sunk) panel in the joinery. */
    const panel = (x: number, y: number, w: number, h: number, sunk = true) => {
      g.fillStyle = 'rgba(0,0,0,.16)';
      if (sunk) g.fillRect(x, y, w, h);
      g.fillStyle = sunk ? lo : hi;
      g.fillRect(x, y, w, 1.6);
      g.fillRect(x, y, 1.6, h);
      g.fillStyle = sunk ? hi : lo;
      g.fillRect(x, y + h - 1.6, w, 1.6);
      g.fillRect(x + w - 1.6, y, 1.6, h);
    };
    // fascia: a sunk board with the name in shaded gilt
    panel(8, 6, W - 16, 48);
    g.fillStyle = lo;
    g.fillRect(0, 57, W, 7);
    g.fillStyle = hi;
    g.fillRect(0, 56, W, 1.6);
    let fs = 40;
    g.font = `bold ${fs}px Georgia`;
    while (g.measureText(name).width > W - 44 && fs > 14) {
      fs -= 2;
      g.font = `bold ${fs}px Georgia`;
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = 'rgba(0,0,0,.75)';
    g.fillText(name, W / 2 + 2.4, 33.4);
    const gilt = g.createLinearGradient(0, 31 - fs / 2, 0, 31 + fs / 2);
    gilt.addColorStop(0, '#fff0b8');
    gilt.addColorStop(0.45, '#e8c45a');
    gilt.addColorStop(0.55, '#b98a2c');
    gilt.addColorStop(1, '#f0d27a');
    g.fillStyle = gilt;
    g.fillText(name, W / 2, 31);
    if (XMAS) {
      // a strip light over the board, so the gilt catches
      const strip = ge.createLinearGradient(0, 4, 0, 58);
      strip.addColorStop(0, 'rgba(255,214,150,.20)');
      strip.addColorStop(1, 'rgba(255,190,110,.04)');
      ge.fillStyle = strip;
      ge.fillRect(8, 6, W - 16, 48);
      ge.font = g.font;
      ge.textAlign = 'center';
      ge.textBaseline = 'middle';
      ge.fillStyle = '#b98238';
      ge.fillText(name, W / 2, 31);
    }
    // windows + door
    const doorX = r() < 0.5 ? 40 : W - 120;
    for (const [x, w] of [[24, doorX - 40], [doorX + 96, W - doorX - 120]] as [number, number][]) {
      if (w < 40) continue;
      const grad = g.createLinearGradient(0, 80, 0, 230);
      grad.addColorStop(0, '#f6d797');
      grad.addColorStop(1, '#b77b3d');
      g.fillStyle = grad;
      g.fillRect(x, 80, w, 140);
      ge.fillStyle = '#d99a4a';
      ge.fillRect(x, 80, w, 140);
      // goods on display
      for (let k = 0; k < w / 22; k++) {
        g.fillStyle = ['#c22', '#2a6', '#24a', '#eee', '#a63', '#dd3'][Math.floor(r() * 6)];
        const gx = x + 8 + k * 22, gh = 16 + r() * 34;
        g.fillRect(gx, 218 - gh, Math.min(16, x + w - gx - 2), gh);
      }
      g.fillStyle = paint;
      for (let k = 1; k < 3; k++) g.fillRect(x + (w * k) / 3 - 2, 80, 4, 140);
      g.fillRect(x, 148, w, 4);
      // the frame round the glass, and panels in the stall riser under it
      panel(x - 5, 75, w + 10, 150, false);
      const n = Math.max(1, Math.round(w / 90));
      for (let k = 0; k < n; k++) panel(x + (w * k) / n + 3, 228, w / n - 6, 20);
    }
    // the door: glazed above, panelled below, a fanlight over it
    g.fillStyle = 'rgba(0,0,0,.45)';
    g.fillRect(doorX - 4, 72, 64, 184);
    g.fillStyle = paint;
    g.fillRect(doorX, 96, 56, 156);
    g.fillStyle = hi;
    g.fillRect(doorX, 96, 56, 1.6);
    const lamp = g.createLinearGradient(0, 74, 0, 190);
    lamp.addColorStop(0, '#ffe3a8');
    lamp.addColorStop(1, '#a86d34');
    g.fillStyle = lamp;
    g.fillRect(doorX + 2, 76, 52, 16);
    g.fillRect(doorX + 9, 106, 38, 74);
    ge.fillStyle = '#a86a2c';
    ge.fillRect(doorX + 2, 76, 52, 16);
    ge.fillRect(doorX + 9, 106, 38, 74);
    g.fillStyle = paint;
    g.fillRect(doorX + 27, 106, 2.5, 74);
    g.fillRect(doorX + 9, 142, 38, 2.5);
    panel(doorX + 9, 192, 17, 48);
    panel(doorX + 30, 192, 17, 48);
    // OPEN, a brass handle, the letterbox
    g.fillStyle = '#f4efe0';
    g.fillRect(doorX + 15, 116, 26, 12);
    ge.fillStyle = '#120a04';
    ge.fillRect(doorX + 15, 116, 26, 12);
    g.fillStyle = '#a3121b';
    g.font = 'bold 8px Georgia';
    g.fillText('OPEN', doorX + 28, 122.5);
    g.fillStyle = '#e8c45a';
    g.fillRect(doorX + 49, 150, 3.5, 20);
    g.fillRect(doorX + 19, 184, 18, 4);
    g.fillStyle = 'rgba(0,0,0,.5)';
    g.fillRect(doorX + 21, 185.4, 14, 1.2);
    // years of road grit along the bottom
    const grit = g.createLinearGradient(0, 214, 0, Hh);
    grit.addColorStop(0, 'rgba(0,0,0,0)');
    grit.addColorStop(1, 'rgba(0,0,0,.5)');
    g.fillStyle = grit;
    g.fillRect(0, 214, W, 42);
    weather(g, W, Hh, 'fine', 0.16);
    return [tex(c), glow ? tex(e) : null] as [THREE.Texture, THREE.Texture | null];
  });
}

/** Marks a texture as a sign: something with its own wee light, once it gets dark. */
function sign(t: THREE.Texture) {
  t.userData.sign = true;
  return t;
}

/** Years of Edinburgh weather on a painted board: grime in the corners, streaks off the top edge, a few scuffs. */
function grime(g: CanvasRenderingContext2D, w: number, h: number, seed: number) {
  const r = rng(seed), m = Math.min(w, h);
  weather(g, w, h, 'fine', 0.14);
  for (let i = 0; i < w / 26; i++) {
    const x = r() * w, l = h * (0.15 + r() * 0.5), s = g.createLinearGradient(0, 0, 0, l);
    s.addColorStop(0, `rgba(20,16,12,${0.05 + r() * 0.09})`);
    s.addColorStop(1, 'rgba(20,16,12,0)');
    g.fillStyle = s;
    g.fillRect(x, 0, 1 + r() * 3, l);
  }
  // darker round the edges, lighter up at the top where the light catches it
  for (const [x0, y0, x1, y1, a] of [[0, h, 0, h - m * 0.28, 0.2], [0, 0, m * 0.16, 0, 0.12], [w, 0, w - m * 0.16, 0, 0.12]] as const) {
    const s = g.createLinearGradient(x0, y0, x1, y1);
    s.addColorStop(0, `rgba(12,10,8,${a})`);
    s.addColorStop(1, 'rgba(12,10,8,0)');
    g.fillStyle = s;
    g.fillRect(0, 0, w, h);
  }
  const s = g.createLinearGradient(0, 0, 0, h * 0.4);
  s.addColorStop(0, 'rgba(255,250,235,.13)');
  s.addColorStop(1, 'rgba(255,250,235,0)');
  g.fillStyle = s;
  g.fillRect(0, 0, w, h * 0.4);
}

/** Generic sign/banner texture with text: a painted ground, a double keyline, lettering with a cut shadow. */
export function signTex(lines: string[], bg = '#14284a', fg = '#fff', w = 256, h = 128, font = 'Lilita One, Arial Black') {
  return sign(memo(`sign_${lines.join('|')}_${bg}_${fg}_${w}x${h}`, () => {
    const c = canvas(w, h);
    const g = c.getContext('2d')!;
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    const m = Math.min(w, h), k = Math.min(1, m / 110);
    // a keyline with a hairline inside it, on anything big enough to take it
    g.strokeStyle = fg;
    g.lineWidth = 3.6 * k;
    g.beginPath();
    g.roundRect(6 * k, 6 * k, w - 12 * k, h - 12 * k, 7 * k);
    g.stroke();
    if (m >= 90) {
      g.globalAlpha = 0.6;
      g.lineWidth = 1.2 * k;
      g.beginPath();
      g.roundRect(11.5 * k, 11.5 * k, w - 23 * k, h - 23 * k, 4 * k);
      g.stroke();
      g.globalAlpha = 1;
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const lh = (h - 20) / lines.length;
    lines.forEach((l, i) => {
      let fs = Math.min(lh * 0.8, 44);
      g.font = `${fs}px ${font}`;
      while (g.measureText(l).width > w - 28 && fs > 8) {
        fs -= 1;
        g.font = `${fs}px ${font}`;
      }
      const y = 10 + lh * (i + 0.5), d = Math.max(0.8, fs * 0.045);
      g.fillStyle = 'rgba(0,0,0,.38)';
      g.fillText(l, w / 2 + d, y + d * 1.3);
      g.fillStyle = fg;
      g.fillText(l, w / 2, y);
    });
    grime(g, w, h, w * 7 + h + lines.join('').length * 31);
    const t = tex(c);
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  }));
}

/** A bend chevron board: white chevrons on red, pointing right (`dir` 1) or left (-1). */
export function chevronTex(dir: 1 | -1) {
  return sign(memo(`chevron_${dir}`, () => {
    const c = canvas(256, 96);
    const g = c.getContext('2d')!;
    g.fillStyle = '#c4161c';
    g.fillRect(0, 0, 256, 96);
    g.fillStyle = '#fff';
    for (let i = 0; i < 3; i++) {
      // each chevron drawn pointing right, then mirrored for a left one
      const x0 = 34 + i * 70;
      const pts: [number, number][] = [[x0, 12], [x0 + 26, 12], [x0 + 60, 48], [x0 + 26, 84], [x0, 84], [x0 + 34, 48]];
      g.beginPath();
      pts.forEach(([x, y], k) => {
        const xx = dir > 0 ? x : 256 - x;
        if (k) g.lineTo(xx, y);
        else g.moveTo(xx, y);
      });
      g.closePath();
      g.fill();
    }
    g.strokeStyle = '#fff';
    g.lineWidth = 5;
    g.strokeRect(3, 3, 250, 90);
    const t = tex(c);
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  }));
}

/** A yellow diversion sign: DIVERSION, an arrow bending right (`dir` 1) or left (-1), and where it leads. */
export function diversionTex(dir: 1 | -1, place: string) {
  return sign(memo(`diversion_${dir}_${place}`, () => {
    const c = canvas(256, 256);
    const g = c.getContext('2d')!;
    g.fillStyle = '#f2c14e';
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = '#161616';
    g.lineWidth = 8;
    g.strokeRect(8, 8, 240, 240);
    g.fillStyle = '#161616';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '40px Lilita One, Arial Black';
    g.fillText('DIVERSION', 128, 44);
    // the arrow: up the middle, then a bend off to one side, with a head
    const m = (x: number) => (dir > 0 ? x : 256 - x);
    g.lineWidth = 20;
    g.lineCap = 'butt';
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(m(96), 196);
    g.lineTo(m(96), 128);
    g.quadraticCurveTo(m(96), 106, m(118), 106);
    g.lineTo(m(168), 106);
    g.stroke();
    g.beginPath();
    g.moveTo(m(206), 106);
    g.lineTo(m(162), 76);
    g.lineTo(m(162), 136);
    g.closePath();
    g.fill();
    let fs = 32;
    g.font = `${fs}px Lilita One, Arial Black`;
    while (g.measureText(place).width > 220 && fs > 12) g.font = `${--fs}px Lilita One, Arial Black`;
    g.fillText(place, 128, 224);
    const t = tex(c);
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    return t;
  }));
}

export function heartTex() {
  return memo('heart', () => {
    const c = drawCanvas(256, 256, 2);
    const g = c.getContext('2d')!;
    const r = rng(21);
    const path = new Path2D();
    path.moveTo(128, 226);
    path.bezierCurveTo(20, 142, 8, 66, 70, 44);
    path.bezierCurveTo(105, 34, 125, 60, 128, 78);
    path.bezierCurveTo(131, 60, 151, 34, 186, 44);
    path.bezierCurveTo(248, 66, 236, 142, 128, 226);
    // its bed, then setts of coloured granite: dark round the rim, red, then pale with a cross
    g.fillStyle = '#2c2825';
    g.lineJoin = 'round';
    g.lineWidth = 5;
    g.strokeStyle = '#2c2825';
    g.fill(path);
    g.stroke(path);
    const S = 9.2, hit = document.createElement('canvas').getContext('2d')!;
    const into = (x: number, y: number) => hit.isPointInPath(path, x, y);
    /** How many setts in from the rim, up to 3. */
    const depth = (x: number, y: number) => {
      for (let k = 1; k <= 3; k++) for (let a = 0; a < 12; a++) {
        const an = (a / 12) * Math.PI * 2;
        if (!into(x + Math.cos(an) * S * (k - 0.35), y + Math.sin(an) * S * (k - 0.35))) return k - 1;
      }
      return 3;
    };
    g.save();
    g.clip(path);
    for (let j = 0; j * S < 256; j++) for (let i = 0; i * S < 256; i++) {
      const x = i * S + S / 2 + (j % 2 ? S / 2 : 0), y = j * S + S / 2;
      if (!into(x, y) && !into(x - S / 2, y) && !into(x + S / 2, y) && !into(x, y - S / 2)) continue;
      const d = depth(x, y), cross = (Math.abs(x - 128) < S * 0.8 && Math.abs(y - 118) < S * 3.6) || (Math.abs(y - 118) < S * 0.8 && Math.abs(x - 128) < S * 3.6);
      g.fillStyle = d === 0 ? hsl(14, 22, 26 + r() * 9) : d === 1 ? hsl(4, 48, 33 + r() * 11) : cross ? hsl(8, 38, 40 + r() * 10) : hsl(30 + r() * 14, 9 + r() * 8, 55 + r() * 18);
      const w = S - 1.5 - r() * 0.8, h = S - 1.5 - r() * 0.8, x0 = x - w / 2 + (r() - 0.5) * 0.7, y0 = y - h / 2 + (r() - 0.5) * 0.7;
      g.beginPath();
      g.roundRect(x0, y0, w, h, 1.8);
      g.fill();
      g.fillStyle = 'rgba(255,245,230,.2)';
      g.fillRect(x0 + 1.2, y0 + 0.5, w - 2.4, 1.1);
      g.fillStyle = 'rgba(0,0,0,.26)';
      g.fillRect(x0 + 1.2, y0 + h - 1.5, w - 2.4, 1.2);
    }
    g.globalCompositeOperation = 'source-atop';
    g.globalAlpha = 0.35;
    g.drawImage(grainCanvas('stone'), 0, 0, 256, 256);
    g.restore();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  });
}

export function clockTex() {
  return memo('clock', () => {
    const c = drawCanvas(256, 256, 2);
    const g = c.getContext('2d')!, T = Math.PI * 2;
    g.fillStyle = '#1b2533';
    g.fillRect(0, 0, 256, 256);
    // a gilt bezel, turned: light at the top, dark below
    const ring = (r: number, a: string, b: string) => {
      const s = g.createLinearGradient(0, 128 - r, 0, 128 + r);
      s.addColorStop(0, a);
      s.addColorStop(1, b);
      g.fillStyle = s;
      g.beginPath();
      g.arc(128, 128, r, 0, T);
      g.fill();
    };
    ring(120, '#f7dd8a', '#8f6a1e');
    ring(113, '#a87f2a', '#f0cf74');
    ring(108, '#3a2a12', '#5a441c');
    const face = g.createRadialGradient(128, 116, 20, 128, 128, 106);
    face.addColorStop(0, '#fdf9ec');
    face.addColorStop(0.75, '#f3ead2');
    face.addColorStop(1, '#d9caa4');
    g.fillStyle = face;
    g.beginPath();
    g.arc(128, 128, 105, 0, T);
    g.fill();
    g.strokeStyle = g.fillStyle = '#1d1a18';
    g.lineWidth = 1.2;
    for (const r of [101, 91, 58]) {
      g.beginPath();
      g.arc(128, 128, r, 0, T);
      g.stroke();
    }
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * T, five = i % 5 === 0;
      g.save();
      g.translate(128, 128);
      g.rotate(a);
      g.fillRect(five ? -1.8 : -0.6, -101, five ? 3.6 : 1.2, 10);
      g.restore();
    }
    // numerals stand on the ring, feet to the middle
    g.font = 'bold 23px Georgia';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((n, i) => {
      g.save();
      g.translate(128, 128);
      g.rotate((i / 12) * T);
      g.scale(0.86, 1);
      g.fillText(n, 0, -74);
      g.restore();
    });
    // a spade hour hand and a long minute hand, each over its own shadow
    const hand = (a: number, l: number, w: number, bulb: number) => {
      for (const sh of [1, 0]) {
        g.save();
        g.translate(128 + sh * 1.5, 128 + sh * 3);
        g.rotate(a);
        g.fillStyle = sh ? 'rgba(0,0,0,.25)' : '#17171c';
        g.beginPath();
        g.moveTo(-w, 16);
        g.lineTo(-w * 0.55, -l + bulb * 1.6);
        if (bulb) g.bezierCurveTo(-bulb * 1.5, -l + bulb * 1.3, -bulb * 0.8, -l + bulb * 0.2, 0, -l);
        else g.lineTo(0, -l);
        if (bulb) g.bezierCurveTo(bulb * 0.8, -l + bulb * 0.2, bulb * 1.5, -l + bulb * 1.3, w * 0.55, -l + bulb * 1.6);
        g.lineTo(w, 16);
        g.closePath();
        g.fill();
        g.restore();
      }
    };
    hand(0.927, 54, 4, 9);
    hand(-0.124, 88, 3.2, 0);
    ring(7, '#f7dd8a', '#8f6a1e');
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  });
}

/** The Royal Standard of Scotland: a red lion on gold, inside its double border. */
export function lionTex() {
  return memo('lion', () => {
    const c = canvas(256, 160), g = c.getContext('2d')!, red = '#b8122a';
    g.fillStyle = '#efb920';
    g.fillRect(0, 0, 256, 160);
    g.strokeStyle = red;
    g.lineWidth = 3.4;
    g.strokeRect(14, 13, 228, 134);
    g.strokeRect(21, 20, 214, 120);
    g.fillStyle = red;
    for (let i = 0; i < 10; i++) for (const y of [9, 151]) { g.beginPath(); g.ellipse(26 + i * 22.6, y, 3.4, 5.4, 0, 0, 7); g.fill(); }
    for (let i = 0; i < 6; i++) for (const x of [9, 247]) { g.beginPath(); g.ellipse(x, 25 + i * 22, 5.4, 3.4, 0, 0, 7); g.fill(); }
    // the lion, up on his hind legs, facing the staff
    g.lineCap = g.lineJoin = 'round';
    const limb = (w: number, ...p: number[]) => { g.strokeStyle = red; g.lineWidth = w; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 4) g.quadraticCurveTo(p[i], p[i + 1], p[i + 2], p[i + 3]); g.stroke(); };
    const lump = (x: number, y: number, a: number, b: number, r = 0) => { g.beginPath(); g.ellipse(x, y, a, b, r, 0, 7); g.fill(); };
    lump(122, 66, 17, 22, 0.35); lump(135, 92, 13, 20, -0.45);
    lump(108, 42, 13, 12); lump(97, 44, 8, 6, 0.2); for (let i = 0; i < 7; i++) lump(113 + Math.cos(i * 0.75 - 1.5) * 12, 44 + Math.sin(i * 0.75 - 1.5) * 14, 6, 5, i * 0.75);
    limb(9, 112, 62, 96, 58, 86, 48); limb(9, 114, 72, 96, 76, 80, 70); limb(11, 134, 102, 116, 106, 112, 124); limb(8, 112, 124, 104, 130, 97, 128); limb(12, 142, 100, 158, 112, 148, 126); limb(8, 148, 126, 144, 134, 134, 133);
    limb(6, 146, 92, 172, 96, 168, 72, 164, 52, 178, 42); lump(178, 40, 8, 6, -0.7); lump(170, 52, 6, 4, 0.6);
    for (const [x, y] of [[84, 46], [79, 69], [95, 128], [131, 133]]) for (const a of [-0.5, 0.1, 0.7]) lump(x - 5 * Math.cos(a), y + 6 * Math.sin(a), 4.4, 2, a);
    g.fillStyle = '#efb920'; lump(103, 40, 1.8, 1.8); g.fillRect(90, 47, 9, 1.8);
    // the weave of the bunting
    g.fillStyle = 'rgba(80,40,0,.07)';
    for (let y = 0; y < 160; y += 3) g.fillRect(0, y, 256, 1);
    for (let x = 0; x < 256; x += 3) g.fillRect(x, 0, 1, 160);
    g.fillStyle = '#e9e6dc';
    g.fillRect(0, 0, 6, 160);
    return tex(c, 1, 1);
  });
}

export function saltireTex() {
  return memo('saltire', () => {
    const c = canvas(256, 160);
    const g = c.getContext('2d')!;
    g.fillStyle = '#005eb8';
    g.fillRect(0, 0, 256, 160);
    g.strokeStyle = '#f7f7f4';
    g.lineWidth = 30;
    g.beginPath();
    g.moveTo(-8, -5); g.lineTo(264, 165);
    g.moveTo(264, -5); g.lineTo(-8, 165);
    g.stroke();
    // bunting: a weave, seams between the strips, hems, and the fly end a bit weathered
    g.fillStyle = 'rgba(0,20,60,.07)';
    for (let y = 0; y < 160; y += 3) g.fillRect(0, y, 256, 1);
    for (let x = 0; x < 256; x += 3) g.fillRect(x, 0, 1, 160);
    g.fillStyle = 'rgba(0,15,50,.22)';
    for (const y of [5, 53, 106, 154]) g.fillRect(0, y, 256, 1.4);
    g.fillRect(250, 0, 1.4, 160);
    g.fillStyle = '#e9e6dc';
    g.fillRect(0, 0, 8, 160);
    const f = g.createLinearGradient(170, 0, 256, 0);
    f.addColorStop(0, 'rgba(225,225,215,0)');
    f.addColorStop(1, 'rgba(225,225,215,.16)');
    g.fillStyle = f;
    g.fillRect(0, 0, 256, 160);
    weather(g, 256, 160, 'fine', 0.14);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  });
}

/**
 * A stained-glass window of two lights, leaded: a patterned border, a saint under a canopy, a scene
 * in a roundel below and a rose in the head. `seed` picks who's in it and what they're wearing.
 */
export function stainedGlassTex(seed = 4) {
  return memo(`stained${seed}`, () => {
    const W = 256, Hh = 512, c = drawCanvas(W, Hh), g = c.getContext('2d')!, r = rng(seed * 131 + 7), T = Math.PI * 2;
    const RED = '#b3182a', BLUE = '#1d45a8', DEEP = '#142a72', GOLD = '#e7b22e', GREEN = '#1f7a45', PURPLE = '#6a2a92', SKY = '#5fa9dc', PALE = '#e9e2c0', ROSE = '#d8607a', SKIN = '#e8bd94';
    const shuffle = <A,>(a: A[]) => a.map((v) => [r(), v] as const).sort((x, y) => x[0] - y[0]).map((v) => v[1]);
    const robes = shuffle([RED, GREEN, PURPLE, BLUE, '#c56a1c']);
    /** One pane: mouth-blown, so never quite one colour, and a lead came round it. */
    const pane = (path: () => void, col: string, lead = 2.6) => {
      g.beginPath();
      path();
      g.fillStyle = col;
      g.fill();
      const k = r();
      g.fillStyle = k < 0.5 ? `rgba(255,255,240,${k * 0.34})` : `rgba(0,0,20,${(k - 0.5) * 0.46})`;
      g.fill();
      if (lead) {
        g.lineWidth = lead;
        g.strokeStyle = '#0b0a0c';
        g.stroke();
      }
    };
    const poly = (p: number[][]) => () => {
      p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
    };
    const box = (x: number, y: number, w: number, h: number) => () => g.rect(x, y, w, h);
    const disc = (x: number, y: number, a: number, b = a) => () => g.ellipse(x, y, a, b, 0, 0, T);
    g.lineJoin = 'round';
    g.fillStyle = '#0b0a0c';
    g.fillRect(0, 0, W, Hh);
    // the head of the window: quarries in two blues round a rose
    for (let y = 0; y < 170; y += 17) for (let x = -17; x < W + 17; x += 17) {
      pane(poly([[x, y + 8.5], [x + 8.5, y], [x + 17, y + 8.5], [x + 8.5, y + 17]]), r() < 0.2 ? PURPLE : BLUE, 1.6);
      pane(poly([[x + 8.5, y], [x + 17, y - 8.5], [x + 25.5, y], [x + 17, y + 8.5]]), r() < 0.25 ? SKY : DEEP, 1.6);
    }
    const rx = 128, ry = 66;
    pane(disc(rx, ry, 41), RED, 4);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * T + T / 16;
      pane(disc(rx + Math.cos(a) * 28, ry + Math.sin(a) * 28, 10.5), i % 2 ? GOLD : SKY, 2.4);
    }
    pane(disc(rx, ry, 17), BLUE, 3);
    for (let i = 0; i < 6; i++) pane(disc(rx + Math.cos((i / 6) * T) * 8.5, ry + Math.sin((i / 6) * T) * 8.5, 5), i % 2 ? PALE : ROSE, 1.4);
    pane(disc(rx, ry, 4.5), GOLD, 1.6);
    for (let light = 0; light < 2; light++) {
      const x0 = light * 128 + 4, w = 120, cx = x0 + w / 2, robe = robes[light], lining = robes[light + 2], ground = light ? RED : DEEP;
      const spring = 196, tip = 112;
      // the light itself, pointed at the top, its field diapered
      g.save();
      g.beginPath();
      g.moveTo(x0, Hh);
      g.lineTo(x0, spring);
      g.quadraticCurveTo(x0 + 4, tip + 26, cx, tip);
      g.quadraticCurveTo(x0 + w - 4, tip + 26, x0 + w, spring);
      g.lineTo(x0 + w, Hh);
      g.closePath();
      g.fillStyle = ground;
      g.fill();
      g.clip();
      for (let y = tip, j = 0; y < Hh; y += 15, j++) for (let x = x0 - 8 + (j % 2) * 7.5; x < x0 + w + 8; x += 15) {
        pane(poly([[x, y + 15], [x + 7.5, y], [x + 15, y + 15], [x + 7.5, y + 30]]), r() < 0.14 ? (light ? ROSE : SKY) : ground, 1.3);
      }
      // border strips: coloured pieces with a white bead between
      for (const bx of [x0, x0 + w - 13]) for (let y = 104, j = 0; y < Hh; y += 19, j++) {
        pane(box(bx, y, 13, 13), [GOLD, robe, GREEN, PALE][(j + light) % 4], 1.8);
        pane(box(bx, y + 13, 13, 6), PALE, 1.4);
      }
      // a gilded canopy over the saint
      const sy = 214;
      pane(poly([[cx - 40, sy], [cx - 40, sy - 22], [cx - 24, sy - 34], [cx, sy - 74], [cx + 24, sy - 34], [cx + 40, sy - 22], [cx + 40, sy], [cx + 26, sy - 14], [cx, sy - 30], [cx - 26, sy - 14]]), GOLD, 2.6);
      pane(disc(cx, sy - 42, 6), RED, 1.8);
      for (const s of [-1, 1]) pane(poly([[cx + s * 32, sy - 26], [cx + s * 38, sy - 52], [cx + s * 44, sy - 26]]), PALE, 2);
      // the saint: halo, face, mantle over a robe, something in the hand
      pane(disc(cx, 236, 19), light ? SKY : GOLD, 2.6);
      pane(poly([[cx - 13, 253], [cx + 13, 253], [cx + 27, 276], [cx + 31, 330], [cx + 26, 386], [cx - 26, 386], [cx - 31, 330], [cx - 27, 276]]), robe, 3);
      pane(poly([[cx - 8, 262], [cx + 8, 262], [cx + 13, 384], [cx - 13, 384]]), lining, 2.4);
      for (const s of [-1, 1]) {
        pane(poly([[cx + s * 26, 276], [cx + s * 32, 322], [cx + s * 6, 312], [cx + s * 8, 300], [cx + s * 19, 302]]), robe, 2.2);
        pane(poly([[cx + s * 14, 330], [cx + s * 29, 336], [cx + s * 25, 384], [cx + s * 16, 384]]), robe, 1.8);
      }
      pane(box(cx - 13, 290, 26, 5), GOLD, 1.6);
      pane(disc(cx, 238, 9.5, 12), SKIN, 2);
      pane(() => { g.ellipse(cx, 230, 10, 8, 0, Math.PI, T); g.closePath(); }, light ? '#7a4a1e' : PALE, 1.8);
      if (light) pane(poly([[cx - 7, 243], [cx + 7, 243], [cx + 4, 258], [cx, 262], [cx - 4, 258]]), PALE, 1.6);
      g.fillStyle = '#2a1a12';
      for (const s of [-1, 1]) g.fillRect(cx + s * 4 - 1.2, 236, 2.4, 1.8);
      for (const s of [-1, 1]) pane(disc(cx + s * 6, 308, 5), SKIN, 1.6);
      if ((seed + light) % 2) {
        // a saltire: Andrew
        pane(poly([[cx - 26, 290], [cx - 20, 284], [cx + 26, 338], [cx + 20, 344]]), PALE, 2);
        pane(poly([[cx + 26, 290], [cx + 20, 284], [cx - 26, 338], [cx - 20, 344]]), PALE, 2);
      } else {
        // a crook and a book: Giles, who'd a deer as well but there was no room
        pane(box(cx + 30, 246, 4, 140), GOLD, 1.6);
        g.strokeStyle = '#0b0a0c';
        g.lineWidth = 8;
        g.beginPath();
        g.arc(cx + 25, 246, 7, Math.PI * 0.9, T);
        g.stroke();
        g.strokeStyle = GOLD;
        g.lineWidth = 4;
        g.stroke();
        pane(box(cx - 13, 300, 17, 21), RED, 2);
      }
      for (const s of [-1, 1]) pane(poly([[cx + s * 3, 386], [cx + s * 15, 386], [cx + s * 18, 393], [cx + s * 3, 393]]), PALE, 1.6);
      pane(box(cx - 44, 394, 88, 13), PALE, 2.4);
      g.fillStyle = '#2a1a12';
      for (let x = cx - 38; x < cx + 36; x += 5 + r() * 3) g.fillRect(x, 398, 2, 5.5);
      // a roundel underneath
      const my = 458;
      pane(disc(cx, my, 41), GOLD, 3);
      pane(disc(cx, my, 33), SKY, 2.4);
      const what = (seed + light * 2) % 3;
      if (what === 0) {
        // a boat on the Forth
        pane(poly([[cx - 31, my + 11], [cx + 31, my + 11], [cx + 20, my + 27], [cx - 20, my + 27]]), DEEP, 1.8);
        pane(poly([[cx - 22, my + 3], [cx + 22, my + 3], [cx + 13, my + 15], [cx - 13, my + 15]]), '#8a4f22', 2);
        pane(poly([[cx, my - 27], [cx + 19, my], [cx, my]]), PALE, 1.8);
        pane(poly([[cx - 3, my - 21], [cx - 3, my], [cx - 17, my]]), RED, 1.8);
      } else if (what === 1) {
        // the castle on its rock
        pane(poly([[cx - 31, my + 11], [cx - 13, my], [cx + 13, my], [cx + 31, my + 11], [cx + 20, my + 27], [cx - 20, my + 27]]), GREEN, 2);
        pane(poly([[cx - 17, my + 2], [cx - 17, my - 13], [cx - 8, my - 13], [cx - 8, my - 24], [cx + 8, my - 24], [cx + 8, my - 13], [cx + 17, my - 13], [cx + 17, my + 2]]), PALE, 2);
        pane(box(cx - 4, my - 9, 8, 11), RED, 1.6);
      } else {
        // a thistle
        pane(box(cx - 2.5, my + 2, 5, 25), GREEN, 1.8);
        for (const s of [-1, 1]) pane(poly([[cx + s * 3, my + 18], [cx + s * 24, my + 3], [cx + s * 15, my + 19]]), GREEN, 1.8);
        pane(disc(cx, my - 1, 11, 10), '#5b8f3a', 2);
        pane(poly([[cx - 14, my - 25], [cx - 7, my - 18], [cx, my - 28], [cx + 7, my - 18], [cx + 14, my - 25], [cx + 9, my - 7], [cx - 9, my - 7]]), PURPLE, 2);
      }
      g.restore();
      g.lineWidth = 5;
      g.strokeStyle = '#0b0a0c';
      g.beginPath();
      g.moveTo(x0, Hh);
      g.lineTo(x0, spring);
      g.quadraticCurveTo(x0 + 4, tip + 26, cx, tip);
      g.quadraticCurveTo(x0 + w - 4, tip + 26, x0 + w, spring);
      g.lineTo(x0 + w, Hh);
      g.stroke();
    }
    // the bars that hold it all in
    g.fillStyle = '#0b0a0c';
    for (const y of [290 - 82, 278 + 7, 340, 410]) g.fillRect(0, y, W, 2.4);
    weather(g, W, Hh, 'fine', 0.22);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  });
}

export function stripeTex(a: string, b: string, n = 8) {
  return memo(`stripe${a}${b}${n}`, () => {
    const c = canvas(256, 64);
    const g = c.getContext('2d')!;
    for (let i = 0; i < n; i++) {
      g.fillStyle = i % 2 ? a : b;
      g.fillRect((i * 256) / n, 0, 256 / n + 1, 64);
    }
    return tex(c);
  });
}

/** Fair Isle for a Christmas jumper. The pattern's rows run up the texture's U, as `stripeTex`'s do. */
export function jumperTex(i: number) {
  return memo(`jumper${i}`, () => {
    const [base, a, b, d] = [['#b3121c', '#f4f1ea', '#1d6b3a', '#e2b23c'], ['#1b3f7a', '#f4f1ea', '#c4161c', '#8fc4ff'], ['#17573a', '#f4f1ea', '#c4161c', '#e2b23c'], ['#efe9dc', '#c4161c', '#1d6b3a', '#24459c']][i % 4];
    // one stitch to a cell: 64 rows of 32, repeated round the body
    const c = canvas(256, 128), g = c.getContext('2d')!, S = 4;
    g.fillStyle = base;
    g.fillRect(0, 0, 256, 128);
    const dot = (row: number, col: number, hex: string) => {
      g.fillStyle = hex;
      g.fillRect(row * S, ((col % 32) + 32) % 32 * S, S, S);
    };
    const band = (row: number, pat: string[], cols: Record<string, string>) => pat.forEach((l, k) => {
      for (let x = 0; x < 32; x++) {
        const ch = l[x % l.length];
        if (cols[ch]) dot(row + pat.length - 1 - k, x, cols[ch]);
      }
    });
    const zig = ['x...', '.x.x', '..x.'];
    const flake = ['...x...x', 'x..x..x.', '.x.x.x..', '..xxx...', 'xxxoxxx.', '..xxx...', '.x.x.x..', 'x..x..x.', '...x....'];
    const tree = ['....o...', '....x...', '...xxx..', '..xxxxx.', '...xxx..', '..xxxxx.', '.xxxxxxx', '....t...'];
    const deer = ['x.x.....x.x.....', '.xx.....xx......', '..xx............', '..xxx...........', '..xxxxxxxx......', '...xxxxxxxx.....', '...xx....xx.....', '...x......x.....'];
    for (const row of [2, 34]) band(row, ['x.', '.x'], { x: a });
    for (const row of [6, 38]) band(row, zig, { x: d });
    band(11, flake, { x: a, o: d });
    band(23, tree, { x: i === 2 ? a : b, o: d, t: d });
    for (const row of [20, 32, 52]) band(row, ['x'], { x: a });
    band(42, deer, { x: a });
    band(55, zig, { x: b });
    band(60, ['x.', '.x'], { x: a });
    // the knit: every stitch a wee V
    g.strokeStyle = 'rgba(0,0,0,.16)';
    g.lineWidth = 1;
    for (let x = 0; x < 64; x++) for (let y = 0; y < 32; y++) {
      g.beginPath();
      g.moveTo(x * S + 3.5, y * S);
      g.lineTo(x * S + 0.5, y * S + 2);
      g.lineTo(x * S + 3.5, y * S + 4);
      g.stroke();
    }
    return tex(c);
  });
}

export function checkerTex() {
  return memo('checker', () => {
    const c = canvas(256, 32);
    const g = c.getContext('2d')!;
    for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) {
      g.fillStyle = (x + y) % 2 ? '#111' : '#f4f4f4';
      g.fillRect(x * 16, y * 16, 16, 16);
    }
    return tex(c);
  });
}
