import * as THREE from 'three';
import { PLATFORM } from '../core/Platform';
import { canvas } from '../art/Textures';

/**
 * Sign-writing. Every fascia, plaque and hanging board in town is lettered on one big sheet: red
 * where there's ink, green for the drop shadow behind it, blue for a gilded edge. The board's own
 * colour and the ink come with each sign (see SIGN_INKS), so one sheet does for all of them.
 */
const FACES = {
  roman: 'Cinzel', serif: 'Playfair Display', condensed: 'Oswald', fat: 'Abril Fatface', script: 'Lobster', deco: 'Josefin Sans', western: 'Rye', poster: 'Bebas Neue',
} as const;
export type Face = keyof typeof FACES;
const FILES: Record<Face, string> = {
  roman: 'cinzel', serif: 'playfair-display', condensed: 'oswald', fat: 'abril-fatface', script: 'lobster', deco: 'josefin-sans', western: 'rye', poster: 'bebas-neue',
};

/** Linear light. */
export const SIGN_INKS: [number, number, number][] = [
  [0.72, 0.47, 0.12], // 0 gold leaf
  [0.88, 0.8, 0.6], // 1 cream
  [0.9, 0.9, 0.88], // 2 white
  [0.012, 0.012, 0.014], // 3 black
  [0.42, 0.012, 0.018], // 4 red
  [0.015, 0.05, 0.16], // 5 navy
  [0.012, 0.09, 0.05], // 6 green
  [0.45, 0.46, 0.48], // 7 steel
];
export const INK = { gold: 0, cream: 1, white: 2, black: 3, red: 4, navy: 5, green: 6, steel: 7 } as const;

/** Fetch the lettering styles (each falls back to a system face if it won't come). */
export async function loadSignFonts() {
  await Promise.all((Object.keys(FACES) as Face[]).map(async (k) => {
    try {
      const f = new FontFace(FACES[k], `url(${import.meta.env.BASE_URL}fonts/${FILES[k]}.woff2)`);
      document.fonts.add(await f.load());
    } catch (e) {
      console.warn('font', k, e);
    }
  }));
}

const K = PLATFORM.mobile ? 0.5 : 1;
const W = 2048, H = 4096, ROW = 64, PAD = 10;
let cv: HTMLCanvasElement | null = null, g: CanvasRenderingContext2D;
/** How far along each row of the sheet has been filled. */
const rows = new Float32Array(Math.floor(H / ROW)).fill(PAD);
const done = new Map<string, Lettering>();
let tex: THREE.CanvasTexture | null = null;

export interface Lettering {
  uv: [number, number, number, number];
  /** Width over height of the patch of the sheet it fills. */
  aspect: number;
}

function sheet() {
  if (cv) return;
  cv = canvas(W * K, H * K);
  g = cv.getContext('2d')!;
  g.scale(K, K);
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
}

/** Wipe the sheet, ready for another course's names. */
export function clearSigns() {
  if (!cv) return;
  rows.fill(PAD);
  done.clear();
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  if (tex) tex.needsUpdate = true;
}

/** Take up the brush for one style of lettering. */
function pen(face: Face) {
  const size = face === 'condensed' || face === 'poster' ? 50 : face === 'script' ? 46 : 43;
  g.font = `${face === 'condensed' || face === 'deco' ? 600 : 700} ${size}px "${FACES[face]}", Georgia, serif`;
  const track = face === 'roman' ? 2.3 : face === 'deco' || face === 'poster' ? 3 : 0;
  try {
    (g as any).letterSpacing = `${track}px`;
  } catch {}
}

const SMALL = new Set(['of', 'the', 'and', 'a', 'to', 'in', 'not', 'or', 'ye', 'on', 'no']);
/** Nobody sets a script in capitals: its letters are drawn to join on to small ones. */
const capped = (t: string) => t.toLowerCase().replace(/[\p{L}’']+/gu, (w, at: number) => (at && SMALL.has(w) && !/[(—-]\s*$/.test(t.slice(0, at)) ? w : w[0].toUpperCase() + w.slice(1)));

/** Letter some words, and say where on the sheet they are. */
export function letter(text: string, face: Face = 'roman', plate = false): Lettering {
  if (face === 'script') text = capped(text);
  const key = `${face}|${plate}|${text}`;
  const had = done.get(key);
  if (had) return had;
  sheet();
  pen(face);
  let w = Math.ceil(g.measureText(text).width) + 23, sq = 1;
  if (w > W - PAD * 2) {
    sq = (W - PAD * 2) / w;
    w = W - PAD * 2;
  }
  // the row it leaves the least room in
  let row = -1;
  for (let i = 0; i < rows.length; i++) if (rows[i] + w <= W - PAD / 2 && (row < 0 || rows[i] > rows[row])) row = i;
  if (row < 0) {
    // the sheet's full: give it somebody else's name rather than a garbled one
    console.warn('sign sheet full', text);
    const near = [...done.entries()].filter(([k]) => k.startsWith(`${face}|${plate}|`)).sort((p, q) => Math.abs(p[1].aspect - w / (ROW - 4)) - Math.abs(q[1].aspect - w / (ROW - 4)))[0];
    if (near) return near[1];
    row = 0;
  }
  const x = rows[row], y = row * ROW;
  const cx = x + w / 2, cy = y + ROW / 2 + 2;
  g.save();
  g.beginPath();
  g.rect(x, y, w, ROW);
  g.clip();
  g.globalCompositeOperation = 'lighter';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.translate(cx, cy);
  g.scale(sq, 1);
  g.fillStyle = '#0f0';
  g.fillText(text, 2.4, 2.7);
  g.fillStyle = '#f00';
  g.fillText(text, 0, 0);
  g.strokeStyle = '#00f';
  g.lineWidth = 1.9;
  g.strokeText(text, 0, 0);
  if (plate) {
    g.strokeStyle = '#f00';
    g.lineWidth = 2.3;
    g.strokeRect(-w / 2 / sq + 4, -ROW / 2 + 2, w / sq - 8, ROW - 9);
  }
  g.restore();
  const l: Lettering = { uv: [x / W, 1 - (y + ROW - 2) / H, (x + w) / W, 1 - (y + 2) / H], aspect: w / (ROW - 4) };
  rows[row] += w + PAD;
  done.set(key, l);
  if (tex) tex.needsUpdate = true;
  return l;
}

/** Just the letters from `a` to `b` of something already on the sheet (or put there now), so a name can be split over several lines without lettering it again. */
export function snippet(text: string, face: Face, a: number, b: number): Lettering {
  const l = letter(text, face), t = face === 'script' ? capped(text) : text;
  pen(face);
  const all = g.measureText(t).width || 1, x0 = g.measureText(t.slice(0, a)).width, x1 = g.measureText(t.slice(0, b)).width;
  const full = Math.ceil(all) + 23, at = (px: number) => l.uv[0] + ((l.uv[2] - l.uv[0]) * Math.max(0, Math.min(full, px))) / full, m = (full - all) / 2;
  const p = at(m + x0 - (a ? 4 : 9)), q = at(m + x1 + (b < t.length ? 3 : 9));
  return { uv: [p, l.uv[1], q, l.uv[3]], aspect: (l.aspect * (q - p)) / (l.uv[2] - l.uv[0]) };
}

/** Debug: how full the sheet is, 0..1. */
export const signRoom = () => rows.reduce((n, x) => n + x, 0) / rows.length / W;

export function signSheet() {
  sheet();
  if (!tex) {
    tex = new THREE.CanvasTexture(cv!);
    tex.anisotropy = 8;
    tex.colorSpace = THREE.NoColorSpace;
  }
  return tex;
}
/** Something on the sheet that's nothing but ink-free board. */
export const BLANK: Lettering['uv'] = [0, 0, 0.0005, 0.0005];
