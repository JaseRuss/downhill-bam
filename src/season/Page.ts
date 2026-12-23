import './xmas.css';
import { rng } from '../art/Textures';
import { XMAS } from './Season';

/** The Christmas version of the page itself: a snowed-on title, fairy lights, candy stripes. */
const COLS = ['#ff3b3b', '#38e05a', '#ffc23a', '#4a8bff', '#ff62c8'];

/** A string of fat old-fashioned bulbs across the top of a screen. */
function fairyString() {
  const W = 1600, n = 8, k = W / n;
  let wire = 'M0 6', bulbs = '';
  for (let i = 0; i < n; i++) {
    wire += ` Q${i * k + k / 2} 62 ${(i + 1) * k} 6`;
    for (let j = 0; j < 6; j++) {
      const t = (j + 0.5) / 6, x = (i + t) * k, y = 6 + 2 * t * (1 - t) * 56, c = COLS[(i * 6 + j) % 5];
      const a = (0.5 - t) * -34;
      bulbs += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${a.toFixed(1)})"><g class="b b${(i * 6 + j) % 4}" style="color:${c}"><ellipse class="halo" cy="17" rx="19" ry="21"/><path d="M-6 8C-9 17-5 25 0 29C5 25 9 17 6 8Z" fill="currentColor"/><path d="M-3 11C-4 16-3 20-1.500 22" stroke="#fff" stroke-width="2" stroke-linecap="round" fill="none" opacity=".75"/></g><rect x="-4.500" y="0" width="9" height="9" rx="1.500" fill="#1c3b28"/></g>`;
    }
  }
  const d = document.createElement('div');
  d.className = 'fairy';
  d.innerHTML = `<svg viewBox="0 0 ${W} 72" preserveAspectRatio="xMidYMin slice" aria-hidden="true"><path d="${wire}" fill="none" stroke="#12281b" stroke-width="3.500"/>${bulbs}</svg>`;
  return d;
}

/** The name of the game, with snow lying on every ledge of the lettering, icicles, and a hat on it. */
async function snowyTitle(h1: HTMLElement) {
  const text = h1.textContent!.trim();
  try {
    await Promise.race([document.fonts.load('200px Bangers', text), new Promise((r) => setTimeout(r, 4000))]);
  } catch {
    /* whatever font we've got, then */
  }
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })!;
  const S = 200, font = `${S}px Bangers, 'Lilita One', cursive`, pad = 60, top = 110;
  g.font = font;
  (g as any).letterSpacing = '6px';
  const w = Math.ceil(g.measureText(text).width);
  c.width = w + pad * 2;
  c.height = S + top + 70;
  const H = c.height, W = c.width, base = top + S * 0.86;
  const set = () => {
    g.font = font;
    (g as any).letterSpacing = '6px';
    g.textBaseline = 'alphabetic';
    g.lineJoin = 'round';
  };
  // where the ledges are: read back the bare letters
  set();
  g.fillStyle = '#fff';
  g.strokeStyle = '#fff';
  g.lineWidth = 12;
  g.strokeText(text, pad, base);
  g.fillText(text, pad, base);
  const px = g.getImageData(0, 0, W, H).data;
  const solid = (x: number, y: number) => px[(y * W + x) * 4 + 3] > 128;
  g.clearRect(0, 0, W, H);

  // the letters: a black drop, a black edge, gold with a frosty shine at the top
  set();
  g.fillStyle = g.strokeStyle = '#120d0a';
  g.lineWidth = 20;
  g.strokeText(text, pad, base + 14);
  g.strokeText(text, pad, base);
  const gold = g.createLinearGradient(0, base - S * 0.75, 0, base);
  gold.addColorStop(0, '#fff3b0');
  gold.addColorStop(0.35, '#ffd23f');
  gold.addColorStop(0.75, '#f7a823');
  gold.addColorStop(1, '#e0701a');
  g.fillStyle = gold;
  g.fillText(text, pad, base);
  g.strokeStyle = 'rgba(255,255,255,.55)';
  g.lineWidth = 3;
  g.strokeText(text, pad, base - 1);

  const r = rng(25), snow: [number, number, number][] = [], drips: [number, number, number][] = [];
  for (let x = pad - 6; x < W - pad + 6; x += 2) {
    let run = 0;
    for (let y = 1; y < H - 4; y++) {
      if (solid(x, y) && !solid(x, y - 1)) {
        // is it wide enough and flat enough to hold snow?
        const flat = [-7, 7].filter((d) => [-5, 0, 5].some((e) => solid(x + d, y + e) && !solid(x + d, y + e - 3))).length;
        if (flat && run < 2) {
          const deep = run === 0 ? 1 : 0.6;
          snow.push([x, y + 3, (5.5 + 5 * Math.abs(Math.sin(x * 0.045)) + r() * 3) * deep * (flat === 2 ? 1 : 0.62)]);
        }
        run++;
      }
      if (!solid(x, y) && solid(x, y - 1) && r() < 0.075) drips.push([x, y - 3, 7 + r() * r() * 34]);
    }
  }
  for (const [x, y, l] of drips) {
    const ice = g.createLinearGradient(0, y, 0, y + l);
    ice.addColorStop(0, 'rgba(232,244,255,.95)');
    ice.addColorStop(1, 'rgba(150,200,255,.55)');
    g.fillStyle = ice;
    g.beginPath();
    g.moveTo(x - 2.2 - l * 0.07, y);
    g.lineTo(x + 2.2 + l * 0.07, y);
    g.lineTo(x + 0.4, y + l);
    g.fill();
  }
  const blob = (col: string, dx: number, dy: number, k: number) => {
    g.fillStyle = col;
    g.beginPath();
    for (const [x, y, s] of snow) {
      g.moveTo(x + dx + s * k, y + dy);
      g.ellipse(x + dx, y + dy, s * k, s * k * 0.82, 0, 0, 7);
    }
    g.fill();
  };
  blob('#5d79ad', 0, 4, 1.08);
  blob('#c3d7f3', 0, 1.5, 1);
  blob('#ffffff', -0.5, -2, 0.92);

  // a Santa hat, hung on the D
  g.save();
  let hy = 0;
  const hx = pad + 34;
  while (hy < H - 1 && !solid(hx, hy)) hy++;
  g.translate(hx + 4, hy + 6);
  g.rotate(-0.2);
  g.scale(1.12, 1.12);
  g.lineWidth = 7;
  g.strokeStyle = '#120d0a';
  g.fillStyle = '#d3151f';
  g.beginPath();
  g.moveTo(-40, -8);
  g.bezierCurveTo(-34, -56, -8, -84, 24, -78);
  g.bezierCurveTo(50, -74, 66, -52, 66, -28);
  g.bezierCurveTo(54, -46, 40, -50, 30, -46);
  g.bezierCurveTo(40, -30, 44, -18, 44, -6);
  g.closePath();
  g.stroke();
  g.fill();
  g.strokeStyle = 'rgba(90,0,8,.55)';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(30, -46);
  g.quadraticCurveTo(16, -58, 2, -56);
  g.stroke();
  const fluff = (x: number, y: number, s: number) => {
    g.beginPath();
    g.arc(x, y, s, 0, 7);
    g.fill();
  };
  for (const [col, k, dy] of [['#120d0a', 4, 0], ['#c9d8ee', 0, 2], ['#ffffff', -1.5, -1]] as [string, number, number][]) {
    g.fillStyle = col;
    for (let i = 0; i <= 8; i++) fluff(-44 + i * 11.2, -3 + Math.sin(i * 1.9) * 1.6 + dy, 10.5 + k);
    fluff(68, -20 + dy, 13 + k);
  }
  g.restore();

  c.setAttribute('role', 'img');
  c.setAttribute('aria-label', text);
  h1.replaceChildren(c);
  h1.classList.add('snowy');
}

export function dressPage() {
  if (!XMAS) return;
  document.body.classList.add('xmas');
  document.title = 'Downhill Bam: The Christmas One';
  const $ = (id: string) => document.getElementById(id)!;
  for (const id of ['title', 'results']) $(id).prepend(fairyString());
  const h1 = $('title').querySelector('h1')!;
  const tag = document.createElement('div');
  tag.className = 'ribbon';
  tag.innerHTML = '<span>THE CHRISTMAS ONE</span>';
  h1.after(tag);
  void snowyTitle(h1);
}
