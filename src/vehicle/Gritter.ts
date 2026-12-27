import * as THREE from 'three';
import { color, M, mapMat } from '../art/Materials';
import { aim, ball, cyl, extrude, lathe, loft, matrix, Parts, pipe, Place, placed, q, rbox, torus, V3 } from '../art/Model';
import { canvas, rng, signTex } from '../art/Textures';

/**
 * Sir Saltalot: a cab-over council lorry with a plough on the nose and a hopper of rock salt behind.
 * The Cowgate bridge has had the roof off it, so you can see right into the cab (and out of it).
 */
type P2 = [number, number];
const NEAR = q(10, 6) >= 10;
const HALF = Math.PI / 2;
/** Outlines drawn looking along the lorry (z, y), and from above (x, z). */
const ACROSS: V3 = [0, -HALF, 0], FLAT: V3 = [HALF, 0, 0];

const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Adds pieces with the road dirt on them already: worst along the sills, and never quite even. */
class Grubby extends Parts {
  put(geo: THREE.BufferGeometry, mat: THREE.Material, pos?: Place, rot?: V3 | null, scale?: number | V3 | null, clean = 0) {
    const g = placed(geo, matrix(pos, rot, scale)), p = g.getAttribute('position'), old = g.getAttribute('shade'), s = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), wob = 0.5 + 0.5 * Math.sin(x * 7.3 + z * 3.1) * Math.sin(x * 2.9 - z * 5.7 + y * 4);
      const k = 1 - (1 - clean) * (0.5 * (1 - smooth(-0.05, 0.75 + wob * 0.25, y)) + 0.07 * wob);
      s[i] = k * (old ? old.getX(i) : 1);
    }
    g.setAttribute('shade', new THREE.BufferAttribute(s, 1));
    return this.add(g, mat);
  }
  /** The same on both sides. */
  both(geo: THREE.BufferGeometry, mat: THREE.Material, pos: V3, rot?: V3 | null, clean = 0) {
    for (const k of [1, -1]) this.put(geo, mat, new THREE.Matrix4().makeScale(1, 1, k).multiply(matrix(pos, rot).clone()), null, null, clean);
    return this;
  }
}

/** A torn edge from one point to another: uneven teeth, some of them bent well out. */
function torn(a: P2, b: P2, n: number, h: number, seed: number): P2[] {
  const r = rng(seed), out: P2[] = [];
  const at = (t: number, up: number) => out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + up]);
  let t = 0, up = 0;
  at(0, 0);
  while (t < 1 - 0.4 / n) {
    // it goes in runs: a long lean along the seam, then it lets go with a jerk
    t = Math.min(1, t + (0.35 + r() * r() * 2.2) / n);
    up = Math.max(-0.5, Math.min(1, up + (r() < 0.7 ? 0.35 : -0.2) * r()));
    at(t, h * up);
    if (r() < 0.6 && t < 1 - 0.5 / n) at((t += (0.05 + r() * 0.2) / n), h * (up = r() * 0.9 - 0.45));
  }
  return out;
}

const texs = new Map<string, THREE.Texture>();
function tex(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  let t = texs.get(key);
  if (!t) {
    const c = canvas(w, h);
    draw(c.getContext('2d')!);
    t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    texs.set(key, t);
  }
  return t;
}

/** Scrapes along a panel, and bare metal showing where they went deepest. */
function scrapes(g: CanvasRenderingContext2D, w: number, y0: number, y1: number, n: number, seed: number) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const y = y0 + (y1 - y0) * r(), x = r() * w, l = (0.04 + r() * r() * 0.5) * w;
    g.strokeStyle = r() < 0.5 ? `rgba(178,180,182,${0.15 + r() * 0.6})` : `rgba(70,48,32,${0.1 + r() * 0.35})`;
    g.lineWidth = 0.6 + r() * r() * 4;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + l, y + (r() - 0.5) * 7);
    g.stroke();
  }
}

const bladeTex = () => tex('blade', 1024, 384, (g) => {
  g.fillStyle = '#efb916';
  g.fillRect(0, 0, 1024, 384);
  // hazard stripes at each end
  for (const k of [0, 1]) {
    g.save();
    g.beginPath();
    g.rect(k ? 818 : 0, 0, 206, 384);
    g.clip();
    g.fillStyle = '#17181a';
    for (let i = -6; i < 12; i++) {
      g.beginPath();
      const x = (k ? 818 : 0) + i * 76, d = k ? -1 : 1;
      g.moveTo(x, 0); g.lineTo(x + 38, 0); g.lineTo(x + 38 - 200 * d, 384); g.lineTo(x - 200 * d, 384);
      g.fill();
    }
    g.restore();
  }
  g.fillStyle = '#17181a';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '92px "Lilita One", "Arial Black"';
  g.fillText('SNAW BOTHER', 512, 172, 560);
  scrapes(g, 1024, 20, 250, 70, 5);
  scrapes(g, 1024, 230, 384, 260, 9);
  // worn right through where it meets the road
  const f = g.createLinearGradient(0, 270, 0, 384);
  f.addColorStop(0, 'rgba(142,144,146,0)');
  f.addColorStop(0.7, 'rgba(142,144,146,.75)');
  f.addColorStop(1, 'rgba(120,120,122,1)');
  g.fillStyle = f;
  g.fillRect(0, 270, 1024, 114);
  scrapes(g, 1024, 300, 384, 160, 11);
});

/** Chapter 8 chevrons, as on the back of anything that stops in the road. */
const chevronTex = () => tex('chevrons', 512, 192, (g) => {
  g.fillStyle = '#d9df1c';
  g.fillRect(0, 0, 512, 192);
  g.fillStyle = '#c3141a';
  for (const k of [1, -1]) for (let i = -2; i < 7; i++) {
    const x = 256 + k * (i * 76), at = (dx: number, y: number) => [x + k * dx, y] as const;
    g.save();
    g.beginPath();
    g.rect(k > 0 ? 256 : 0, 0, 256, 192);
    g.clip();
    g.beginPath();
    g.moveTo(...at(0, 0)); g.lineTo(...at(38, 0)); g.lineTo(...at(38 + 130, 192)); g.lineTo(...at(130, 192));
    g.fill();
    g.restore();
  }
  // the reflective film's honeycomb, and what's been thrown up at it
  g.strokeStyle = 'rgba(255,255,255,.09)';
  for (let y = 0; y < 192; y += 6) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }
  const f = g.createLinearGradient(0, 60, 0, 192);
  f.addColorStop(0, 'rgba(80,68,52,0)');
  f.addColorStop(1, 'rgba(80,68,52,.5)');
  g.fillStyle = f;
  g.fillRect(0, 0, 512, 192);
});

const gritTex = () => tex('grit', 256, 256, (g) => {
  const r = rng(4);
  g.fillStyle = '#a58569';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5200; i++) {
    const v = r();
    g.fillStyle = v < 0.3 ? '#c9b49c' : v < 0.42 ? '#e9e2d6' : v < 0.72 ? '#8f6d52' : v < 0.9 ? '#b28f70' : '#63493a';
    g.globalAlpha = 0.5 + r() * 0.5;
    const s = 0.8 + r() * r() * 4;
    g.fillRect(r() * 256, r() * 256, s, s * (0.6 + r() * 0.6));
  }
  g.globalAlpha = 1;
});

const dialTex = () => tex('dials', 512, 160, (g) => {
  g.fillStyle = '#0c0d0f';
  g.fillRect(0, 0, 512, 160);
  const dial = (x: number, r: number, n: number, at: number, label: string) => {
    g.strokeStyle = '#3c4046';
    g.lineWidth = 5;
    g.beginPath(); g.arc(x, 82, r, 0, 7); g.stroke();
    g.strokeStyle = '#e8ece8';
    for (let i = 0; i <= n; i++) {
      const a = 2.36 + (i / n) * 4.71, k = i % 2 ? 0.86 : 0.78;
      g.lineWidth = i % 2 ? 2 : 3.5;
      g.beginPath(); g.moveTo(x + Math.cos(a) * r * k, 82 + Math.sin(a) * r * k); g.lineTo(x + Math.cos(a) * r * 0.94, 82 + Math.sin(a) * r * 0.94); g.stroke();
    }
    g.fillStyle = '#e8ece8';
    g.font = '15px Arial';
    g.textAlign = 'center';
    g.fillText(label, x, 82 + r * 0.55);
    const a = 2.36 + at * 4.71;
    g.strokeStyle = '#ff5a1f';
    g.lineWidth = 5;
    g.beginPath(); g.moveTo(x, 82); g.lineTo(x + Math.cos(a) * r * 0.82, 82 + Math.sin(a) * r * 0.82); g.stroke();
  };
  dial(150, 66, 12, 0.36, 'MPH');
  dial(330, 66, 10, 0.55, 'SALT');
  dial(446, 38, 6, 0.1, 'FUEL');
  ['#ff3a2a', '#ffb020', '#30d060'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(24, 40 + i * 34, 9, 0, 7); g.fill(); });
});

const lampTex = () => tex('lamp', 128, 128, (g) => {
  g.fillStyle = '#6d6a62';
  g.fillRect(0, 0, 128, 128);
  const f = g.createRadialGradient(64, 64, 3, 64, 64, 62);
  f.addColorStop(0, '#ffffff'); f.addColorStop(0.2, '#fff6dc'); f.addColorStop(0.32, '#b9ac8c'); f.addColorStop(0.75, '#7d776a'); f.addColorStop(1, '#3b3a38');
  g.fillStyle = f;
  g.fillRect(0, 0, 128, 128);
  // the fluting in the glass
  for (let x = 4; x < 128; x += 9) { g.fillStyle = 'rgba(255,255,255,.13)'; g.fillRect(x, 0, 3, 128); g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(x + 4, 0, 2, 128); }
});

const ticketTex = () => tex('ticket', 128, 96, (g) => {
  g.fillStyle = '#f4d71c';
  g.fillRect(0, 0, 128, 96);
  g.fillStyle = '#151515';
  g.fillRect(0, 0, 128, 7); g.fillRect(0, 89, 128, 7);
  g.textAlign = 'center';
  g.font = 'bold 17px Arial';
  g.fillText('PENALTY', 64, 32); g.fillText('CHARGE', 64, 52); g.fillText('NOTICE', 64, 72);
});

/** A sheet over a grid, u across and v up: at(u, v) says where. */
function sheet(nu: number, nv: number, at: (u: number, v: number) => V3) {
  const pos: number[] = [], uv: number[] = [], ix: number[] = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    pos.push(...at(i / nu, j / nv));
    uv.push(i / nu, j / nv);
    if (i < nu && j < nv) { const a = j * (nu + 1) + i, b = a + nu + 1; ix.push(a, a + 1, b, b, a + 1, b + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  return g;
}

/** Round the front corners of the cab, from above: a band `t` thick reaching back to x0 on each side. */
function noseBand(x0: number, x1: number, z: number, r: number, t: number): P2[] {
  const out: P2[] = [], inn: P2[] = [], n = NEAR ? 6 : 3;
  const run = (o: P2[], X: number, Z: number, R: number) => {
    o.push([x0, Z]);
    for (let i = 0; i <= n; i++) { const a = HALF - (i / n) * HALF; o.push([X - R + Math.cos(a) * R, Z - R + Math.sin(a) * R]); }
    for (let i = 0; i <= n; i++) { const a = -(i / n) * HALF; o.push([X - R + Math.cos(a) * R, -Z + R + Math.sin(a) * R]); }
    o.push([x0, -Z]);
  };
  run(out, x1, z, r);
  run(inn, x1 - t, z - t, Math.max(0.01, r - t));
  return [...out, ...inn.reverse()];
}

/** The profile of the plough's blade, bottom to top: it curls the snow over on itself. */
const CURL: P2[] = [[2.36, -0.15], [2.27, -0.04], [2.21, 0.1], [2.19, 0.25], [2.21, 0.39], [2.27, 0.5], [2.35, 0.57]];
const BLADE = 1.18;

export function gritterBody(g: THREE.Group, wheels: [number, number][]) {
  const p = new Grubby();
  const orange = color(0xe8690c, 0.42, 0.05), yellow = color(0xe9b51a, 0.45, 0.05), dark = color(0x1b1c1f, 0.72), rubber = color(0x101113, 0.9);
  const steel = color(0x55595f, 0.5, 0.75), bare = color(0xa9adb0, 0.42, 0.8), chrome = color(0xc4c9cf, 0.24, 0.9), rust = color(0x6d4126, 0.92);
  const trim = color(0x2b2c30, 0.6), cloth = color(0x2d3440, 0.95);

  // ---- chassis: two rails and their cross-members, the tank, the battery box, arches over the wheels
  for (const z of [0.4, -0.4]) p.put(rbox(3.72, 0.17, 0.08, 0.012, 1), dark, [-0.05, 0.22, z]);
  for (const x of [-1.6, -0.6, 0.3, 1.5]) p.put(rbox(0.08, 0.1, 0.8, 0.01, 1), dark, [x, 0.22, 0]);
  p.put(cyl(0.05, 0.05, 1.5, 8), dark, [-1.05, 0.12, 0], [HALF, 0, 0]);
  p.put(cyl(0.05, 0.05, 1.5, 8), dark, [1.15, 0.12, 0], [HALF, 0, 0]);
  p.put(lathe([[0.0001, -0.36], [0.16, -0.355], [0.185, -0.33], [0.185, 0.33], [0.16, 0.355], [0.0001, 0.36]], q(20, 10)), bare, [0.12, 0.16, 0.74], [0, 0, HALF]);
  for (const x of [-0.12, 0.34]) p.put(cyl(0.193, 0.193, 0.035, q(20, 10)), dark, [x, 0.16, 0.74], [0, 0, HALF]);
  p.put(cyl(0.035, 0.04, 0.05, 10), dark, [0.24, 0.335, 0.8]);
  p.put(rbox(0.5, 0.26, 0.24, 0.02, 1), dark, [0.12, 0.16, -0.76]);
  for (const x of [-0.04, 0.12, 0.28]) p.put(rbox(0.012, 0.22, 0.01, 0.002, 1), steel, [x, 0.16, -0.885]);
  const arch: P2[] = [];
  for (const [R, dir] of [[0.52, 1], [0.495, -1]] as const) for (let i = 0; i <= 14; i++) { const a = 0.12 + ((dir > 0 ? i : 14 - i) / 14) * (Math.PI - 0.24); arch.push([Math.cos(a) * R, Math.sin(a) * R]); }
  for (const [x, z] of wheels) p.put(extrude(arch, 0.3, 0.006), rubber, [x, 0.12, z * 1.0]);
  for (const z of [1, -1]) p.put(rbox(0.012, 0.26, 0.28, 0.004, 1), rubber, [-1.55, 0.02, z * 0.86], [0, 0, 0.05]); // mud flaps

  // ---- the cab. Its sides, cut round the wheel and the window, stop where the bridge stopped them
  const sideZ = 0.955, sill: P2[] = [[0.16, 0.4]];
  for (let i = 0; i <= 10; i++) { const a = Math.PI - 0.55 - (i / 10) * (Math.PI - 0.55 - 0.86); sill.push([1.15 + Math.cos(a) * 0.53, 0.12 + Math.sin(a) * 0.53]); }
  for (const z of [1, -1]) {
    const top = torn([1.52, 1.45], [0.16, 1.5], 11, 0.085, z > 0 ? 12 : 31);
    p.put(extrude([...sill, [1.52, 0.56], ...top], 0.045, 0.008, [[[0.37, 1.07], [0.37, 1.35], [0.4, 1.38], [1.4, 1.37], [1.44, 1.33], [1.47, 1.07]]]), orange, [0, 0, z * sideZ]);
    p.put(pipe(top.map(([x, y]) => [x, y + 0.004, z * sideZ] as V3), 0.013, { seg: 4 }), bare, null, null, null, 1);
    // the window, wound most of the way down
    p.add(extrude([[0.38, 1.05], [1.46, 1.05], [1.45, 1.17], [0.38, 1.2]], 0.008), M.glass(), [0, 0, z * sideZ]);
    // the door: a pressing standing just proud of the side, its handle, and rails to haul yourself in by
    p.put(extrude([[0.4, 0.62], [0.62, 0.66], [0.8, 0.72], [1.45, 0.74], [1.47, 1.02], [0.4, 1.02]], 0.022, 0.009), orange, [0, 0, z * 0.975]);
    p.put(rbox(1.09, 0.018, 0.012, 0.004, 1), dark, [0.935, 1.045, z * 0.98]);
    p.put(rbox(0.13, 0.05, 0.012, 0.01, 1), dark, [0.52, 0.95, z * 0.988]);
    p.put(rbox(0.11, 0.022, 0.022, 0.008, 1), chrome, [0.52, 0.955, z * 0.998], null, null, 1);
    p.put(pipe([[0.27, 0.62, z * 0.975], [0.27, 0.64, z * 1.015], [0.27, 1.3, z * 1.015], [0.27, 1.32, z * 0.975]], 0.012, { seg: 6, bend: 0.02 }), chrome, null, null, null, 1);
    for (const y of [0.0, 0.24]) p.put(rbox(0.3, 0.03, 0.18, 0.006, 1), bare, [0.42, y, z * 0.88]);
    p.put(rbox(0.3, 0.32, 0.03, 0.006, 1), dark, [0.42, 0.14, z * 0.79]);
    // corner posts, snapped off
    p.put(extrude([[-0.05, 0], [0.05, 0], [0.045, 0.36], [0.01, 0.43], [-0.015, 0.38], [-0.045, 0.41]], 0.07, 0.01), orange, [1.655, 1.05, z * 0.905], [0, 0, 0.16]);
    // mirrors: a long one and a wide one on a bracket off the post
    p.put(pipe([[1.63, 1.12, z * 0.93], [1.7, 1.12, z * 1.13], [1.7, 1.5, z * 1.13], [1.6, 1.5, z * 0.93]], 0.011, { seg: 6, bend: 0.04 }), dark);
    p.put(loft([{ t: 1.17, w: 0.07, d: 0.018 }, { t: 1.19, w: 0.085, d: 0.03 }, { t: 1.46, w: 0.085, d: 0.03 }, { t: 1.48, w: 0.07, d: 0.018 }], { seg: q(16, 8), n: 4, sub: 0 }), trim, [1.7, 0, z * 1.15]);
    p.put(rbox(0.004, 0.25, 0.145, 0.002, 1), chrome, [1.667, 1.325, z * 1.15], null, null, 1);
    p.put(rbox(0.05, 0.1, 0.13, 0.015, 1), trim, [1.7, 1.08, z * 1.15]);
    p.put(rbox(0.004, 0.075, 0.105, 0.002, 1), chrome, [1.673, 1.08, z * 1.15], null, null, 1);
    // a beacon on the back corner
    p.put(rbox(0.12, 0.02, 0.12, 0.006, 1), dark, [0.13, 1.44, z * 0.8]);
    p.put(cyl(0.062, 0.066, 0.035, q(14, 8)), dark, [0.12, 1.465, z * 0.8]);
    p.add(lathe([[0.055, 0], [0.056, 0.07], [0.047, 0.1], [0.024, 0.115], [0.0001, 0.118]], q(14, 8)), M.emissive(0xff8410, 0.75), [0.12, 1.482, z * 0.8]);
  }
  // the back wall, higher at one end than the other
  const back = torn([0.95, 1.5], [-0.95, 1.38], 13, 0.12, 7);
  p.put(extrude([[-0.95, 0.4], [0.95, 0.4], ...back], 0.045, 0.008), orange, [0.17, 0, 0], ACROSS);
  p.put(pipe(back.map(([z, y]) => [0.17, y + 0.004, z] as V3), 0.013, { seg: 4 }), bare, null, null, null, 1);
  p.put(rbox(0.012, 0.5, 1.7, 0.004, 1), trim, [0.2, 1.02, 0]);
  // the nose, round both corners, and the wing below the windscreen
  p.put(extrude(noseBand(1.46, 1.765, 0.978, 0.13, 0.05), 0.44, 0.012), orange, [0, 0.83, 0], FLAT);
  p.put(extrude(noseBand(1.44, 1.79, 1.0, 0.14, 0.09), 0.05, 0.012), trim, [0, 1.055, 0], FLAT);
  // what's left of the windscreen, and the bar over the half of it that's still there
  const screen = new THREE.Matrix4().makeTranslation(1.705, 1.075, 0).multiply(new THREE.Matrix4().makeRotationZ(0.16)).multiply(new THREE.Matrix4().makeRotationY(-HALF));
  const snap: P2[] = [[0.86, 0.33], [0.8, 0.2], [0.69, 0.235], [0.6, 0.1], [0.47, 0.145], [0.36, 0.06], [0.22, 0.125], [0.1, 0.09], [-0.02, 0.23], [-0.12, 0.2], [-0.2, 0.345]];
  p.add(extrude([[-0.86, 0], [0.86, 0], ...snap, [-0.86, 0.35]], 0.01), M.glass(), screen);
  p.add(pipe(snap.map(([z, y]) => [z, y, 0] as V3), 0.0045, { seg: 4 }), color(0xbfd6d0, 0.3), screen);
  for (const [a, b] of [[[-0.12, 0.2], [-0.42, 0.26]], [[-0.42, 0.26], [-0.7, 0.35]], [[-0.42, 0.26], [-0.6, 0.06]], [[-0.02, 0.23], [-0.2, 0.05]], [[-0.2, 0.05], [-0.36, 0]], [[0.6, 0.1], [0.72, 0]]] as [P2, P2][]) p.add(pipe([[a[0], a[1], 0], [b[0], b[1], 0]], 0.0016, { seg: 3 }), color(0xe4efec, 0.3), screen);
  const bar = torn([-0.2, 0.41], [-0.88, 0.42], 6, 0.07, 19);
  p.put(extrude([[-0.88, 0.35], [-0.24, 0.35], ...bar], 0.05, 0.008), orange, screen);
  p.put(pipe(bar.map(([z, y]) => [z, y + 0.004, 0] as V3), 0.012, { seg: 4 }), bare, screen, null, null, 1);
  for (const z of [0.3, -0.5]) {
    p.add(cyl(0.018, 0.018, 0.05, 8), rubber, new THREE.Matrix4().copy(screen).multiply(matrix([z, -0.01, -0.03], [HALF, 0, 0]).clone()));
    p.add(pipe([[z, 0, -0.03], [z + 0.24, 0.075, -0.022], [z + 0.5, 0.1, -0.014]], 0.006, { seg: 4 }), rubber, screen);
    p.add(rbox(0.46, 0.016, 0.01, 0.003, 1), rubber, new THREE.Matrix4().copy(screen).multiply(matrix([z + 0.32, 0.088, -0.012], [0, 0, 0.09]).clone()));
  }

  // ---- inside: floor, dashboard, wheel, seats
  p.add(rbox(1.5, 0.03, 1.86, 0.01, 1), rubber, [0.94, 0.63, 0]);
  p.add(extrude([[1.7, 0.66], [1.7, 1.075], [1.52, 1.085], [1.41, 1.05], [1.38, 0.98], [1.42, 0.92], [1.46, 0.66]], 1.84, 0.012), trim, null);
  p.add(extrude([[1.52, 1.06], [1.5, 1.15], [1.42, 1.165], [1.37, 1.145], [1.41, 1.05]], 0.56, 0.012), trim, [0, 0, 0.42]);
  for (const z of [-0.28, -0.7]) for (let i = 0; i < 4; i++) p.add(rbox(0.006, 0.008, 0.2, 0.002, 1), rubber, [1.375, 0.965 + i * 0.018, z]);
  p.add(rbox(0.012, 0.085, 0.24, 0.004, 1), rubber, [1.4, 0.9, -0.24]);
  p.add(rbox(0.01, 0.05, 0.12, 0.004, 1), M.emissive(0x2fd36a, 0.35), [1.392, 0.905, -0.27]);
  p.add(rbox(0.42, 0.24, 0.3, 0.05, 2), trim, [1.1, 0.74, -0.02]);
  p.add(pipe([[1.05, 0.85, 0], [1.07, 1.06, 0.03]], 0.011, { seg: 6 }), chrome);
  p.add(ball(0.032, q(12, 6)), rubber, [1.07, 1.08, 0.03]);
  const rim = aim([1.17, 1.16, 0.42], [-0.6, 0.8, 0]), on = (m: THREE.Matrix4) => rim.clone().multiply(m);
  p.add(torus(0.19, 0.0165, q(30, 14), q(8, 5)), rubber, on(new THREE.Matrix4().makeRotationX(HALF)));
  p.add(lathe([[0.0001, 0.012], [0.05, 0.008], [0.062, -0.01], [0.05, -0.05], [0.0001, -0.06]], q(16, 8)), trim, rim);
  for (const a of [0.35, Math.PI - 0.35, -0.9, Math.PI + 0.9]) p.add(rbox(0.13, 0.012, 0.03, 0.004, 1), trim, on(new THREE.Matrix4().makeRotationY(a).multiply(new THREE.Matrix4().makeTranslation(0.115, -0.008, 0))));
  p.add(pipe([[1.2, 1.12, 0.42], [1.42, 0.86, 0.42]], 0.03, { seg: 8 }), trim);
  for (const z of [0.42, -0.42]) {
    p.add(loft([{ t: 0.34, w: 0.24, d: [0.06, 0.09], n: 3.4 }, { t: 0.42, w: 0.265, d: [0.075, 0.1], n: 3.2 }, { t: 0.66, w: 0.26, d: [0.06, 0.1], n: 3.2 }, { t: 0.84, w: 0.25, d: [0.075, 0.1], n: 3 }], { axis: 'x', seg: q(20, 10), sub: 1, cap: 'round', dome: 0.03 }), cloth, [0, 0.89, z]);
    p.add(loft([{ t: 0.9, w: 0.24, d: [0.06, 0.05], x: 0.41, n: 3 }, { t: 1.12, w: 0.255, d: [0.05, 0.06], x: 0.35, n: 3 }, { t: 1.34, w: 0.22, d: [0.045, 0.05], x: 0.3, n: 2.8 }, { t: 1.42, w: 0.15, d: [0.04, 0.04], x: 0.285, n: 2.6 }], { seg: q(20, 10), sub: 1, cap: 'round', dome: 0.03 }), cloth, [0, 0, z]);
    p.add(rbox(0.42, 0.18, 0.4, 0.02, 1), trim, [0.6, 0.72, z]);
  }
  // breakfast
  p.add(lathe([[0.024, 0], [0.033, 0.085], [0.036, 0.088], [0.034, 0.1], [0.0001, 0.102]], q(14, 8)), color(0xe9e4d8, 0.8), [1.56, 1.085, -0.62]);
  p.add(cyl(0.031, 0.0275, 0.045, q(14, 8), true), color(0x8a3a1c, 0.85), [1.56, 1.125, -0.62], null, 1.04);
  p.add(lathe([[0.0001, 0], [0.052, 0], [0.06, 0.03], [0.066, 0.034], [0.055, 0.044], [0.0001, 0.05]], q(16, 8)), color(0xc98a45, 0.85), [1.57, 1.085, -0.36]);

  // ---- the face of it: grille, badge, bumper and lamps
  p.put(rbox(0.03, 0.31, 1.22, 0.02, 1), rubber, [1.765, 0.79, 0]);
  p.put(extrude([[-0.63, 0.625], [0.63, 0.625], [0.63, 0.955], [-0.63, 0.955]], 0.03, 0.006, [[[-0.6, 0.65], [-0.6, 0.93], [0.6, 0.93], [0.6, 0.65]]]), trim, [1.78, 0, 0], ACROSS);
  for (let i = 0; i < 5; i++) p.put(rbox(0.05, 0.014, 1.2, 0.004, 1), i ? trim : chrome, [1.778, 0.902 - i * 0.056, 0], [0, 0, 0.45]);
  p.put(extrude(noseBand(1.62, 1.89, 1.0, 0.16, 0.24), 0.35, 0.02), trim, [0, 0.41, 0], FLAT);
  p.put(rbox(0.02, 0.09, 0.9, 0.01, 1), rubber, [1.888, 0.34, 0]);
  const lamp = new THREE.MeshStandardMaterial({ map: lampTex(), emissiveMap: lampTex(), emissive: 0xffe2b0, emissiveIntensity: 1.1, roughness: 0.25 });
  for (const z of [1, -1]) {
    p.put(rbox(0.05, 0.21, 0.46, 0.03, 2), rubber, [1.872, 0.47, z * 0.68], [0, z * -0.03, 0]);
    for (const [dz, r] of [[0.1, 0.082], [-0.09, 0.07]]) {
      p.put(lathe([[r, 0], [r + 0.016, 0], [r + 0.018, 0.014], [r + 0.006, 0.03], [r, 0.02]], q(20, 10)), chrome, [1.9, 0.475, z * (0.68 + dz)], [0, 0, -HALF], null, 1);
      p.add(new THREE.CircleGeometry(r, q(20, 10)), lamp, [1.912, 0.475, z * (0.68 + dz)], [0, HALF, 0]);
    }
    p.add(rbox(0.04, 0.075, 0.11, 0.015, 2), M.emissive(0xf07a10, 0.3), [1.85, 0.47, z * 0.94], [0, z * -0.75, 0]);
  }
  p.put(pipe([[1.88, 0.3, 0.32], [1.95, 0.3, 0.32]], 0.03, { seg: 8 }), steel);

  // ---- the plough: ribs, a frame and a ram behind a rolled steel blade with a bolted edge
  const inner = CURL.map(([x, y]) => [x - 0.022, y + 0.004] as P2);
  p.put(extrude([...CURL.map(([x, y]) => [x - 0.004, y] as P2), ...inner.reverse()], BLADE * 2, 0.002), rust);
  for (const z of [-1.1, -0.66, -0.22, 0.22, 0.66, 1.1]) p.put(extrude([...CURL.map(([x, y]) => [x - 0.02, y] as P2), [2.26, 0.56], [2.12, 0.4], [2.1, 0.12], [2.2, -0.08], [2.3, -0.15]], 0.025, 0.004), yellow, [0, 0, z]);
  p.put(rbox(0.08, 0.08, BLADE * 2 - 0.1, 0.008, 1), yellow, [2.11, 0.34, 0]);
  p.put(rbox(0.08, 0.08, BLADE * 2 - 0.1, 0.008, 1), yellow, [2.12, 0.06, 0]);
  p.put(rbox(0.024, 0.09, BLADE * 2, 0.005, 1), steel, [2.355, -0.145, 0], [0, 0, -0.7]);
  for (let i = 0; i < 9; i++) p.put(cyl(0.013, 0.013, 0.02, 6), bare, [2.352, -0.12, -1.04 + i * 0.26], [0, 0, -HALF - 0.7]);
  for (const z of [1, -1]) {
    p.put(pipe([[1.7, 0.16, z * 0.4], [2.1, 0.06, z * 0.62]], 0.04, { seg: 8 }), dark);
    p.put(pipe([[1.86, 0.5, z * 0.12], [2.1, 0.34, z * 0.3]], 0.03, { seg: 8 }), dark);
    // marker poles, so whoever's driving knows where the ends of it are
    p.put(cyl(0.009, 0.011, 0.5, 6), dark, [2.3, 0.8, z * (BLADE - 0.03)], [z * 0.05, 0, 0]);
    p.add(ball(0.03, q(12, 6)), color(0xff4a12, 0.5), [2.3, 1.06, z * (BLADE - 0.017)]);
  }
  p.put(cyl(0.035, 0.035, 0.2, 10), dark, [1.96, 0.42, 0], [0, 0, 1.1]);
  p.put(cyl(0.018, 0.018, 0.2, 8), chrome, [2.06, 0.37, 0], [0, 0, 1.1], null, 1);

  // ---- the hopper: straight-sided above, sloping in to the conveyor below, stiffened by its ribs
  const X0 = -1.86, X1 = 0.05, L = X1 - X0, xc = (X0 + X1) / 2;
  const wall = (o: number): P2[] => [[0.9 + o, 1.38], [0.9 + o, 0.93], [0.34 + o * 0.8, 0.4], [-0.34 - o * 0.8, 0.4], [-0.9 - o, 0.93], [-0.9 - o, 1.38]];
  p.put(extrude([...wall(0), ...wall(-0.025).reverse()], L, 0.002), yellow, [xc, 0, 0], ACROSS);
  for (const x of [X0 + 0.012, X1 - 0.012]) p.put(extrude(wall(0), 0.024, 0.004), yellow, [x, 0, 0], ACROSS);
  for (const x of [X0 + 0.03, -1.36, -0.45, X1 - 0.03]) p.put(extrude([...wall(0.035), ...wall(-0.004).reverse()], 0.055, 0.006), yellow, [x, 0, 0], ACROSS);
  // the rim, and brackets down to the chassis
  for (const z of [1, -1]) {
    p.put(rbox(L + 0.06, 0.06, 0.075, 0.012, 1), yellow, [xc, 1.385, z * 0.905]);
    for (const x of [-1.6, -0.2]) p.put(extrude([[0.34, 0.12], [0.44, 0.12], [0.86, 0.86], [0.8, 0.86], [0.42, 0.46], [0.34, 0.42]], 0.05, 0.006), dark, new THREE.Matrix4().makeScale(1, 1, z).multiply(matrix([x, 0, 0], ACROSS).clone()));
  }
  for (const x of [X0, X1]) p.put(rbox(0.075, 0.06, 1.86, 0.012, 1), yellow, [x, 1.385, 0]);
  // the sheet that ought to be over it, rolled up along one side
  p.put(loft([{ t: X0 + 0.06, w: 0.045 }, { t: -1.4, w: 0.056 }, { t: -0.8, w: 0.05 }, { t: -0.3, w: 0.058 }, { t: X1 - 0.05, w: 0.044 }], { axis: 'x', seg: q(12, 7), sub: 2, cap: 'flat', mod: (a, v) => 1 + 0.07 * Math.sin(a * 5 + v * 26) }), color(0x20362c, 0.9), [0, 1.455, -0.86]);
  for (const x of [-1.5, -0.35]) p.put(torus(0.062, 0.008, 10, 4), rubber, [x, 1.455, -0.86], [0, HALF, 0]);
  // a load of rock salt, still in the shape the digger dropped it
  const lump = (x: number, z: number) => Math.sin(x * 9.1 + z * 4.7) * Math.sin(z * 8.3 - x * 3.9), r = rng(77);
  const nx = q(44, 20), nz = q(26, 12), hx = L - 0.05, load = sheet(nx, nz, (u, v) => {
    const x = X0 + 0.025 + u * hx, z = 0.875 - v * 1.75, edge = Math.min(1, Math.min(u, 1 - u) * 5) * Math.min(1, Math.min(v, 1 - v) * 4);
    const heap = 0.2 * Math.exp(-(((x + 0.55) / 0.42) ** 2) - (z / 0.5) ** 2) + 0.15 * Math.exp(-(((x + 1.32) / 0.36) ** 2) - ((z + 0.12) / 0.46) ** 2);
    return [x, 1.27 + edge * (0.045 + heap + 0.022 * lump(x, z) + (r() - 0.5) * 0.022), z];
  });
  const uv = load.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2.6, uv.getY(i) * 2.4);
  const grit = gritTex();
  grit.wrapS = grit.wrapT = THREE.RepeatWrapping;
  p.add(load, new THREE.MeshStandardMaterial({ map: grit, bumpMap: grit, bumpScale: 1.6, roughness: 0.95 }));
  // his shovel, left stood in it
  p.add(pipe([[-1.14, 1.4, 0.34], [-1.38, 1.98, 0.5]], 0.016, { seg: 8 }), color(0xa87c4a, 0.75));
  p.add(pipe([[-1.375, 1.965, 0.5], [-1.4, 2.02, 0.455], [-1.42, 2.08, 0.47], [-1.42, 2.08, 0.56], [-1.4, 2.02, 0.56], [-1.375, 1.965, 0.5]], 0.012, { seg: 6 }), dark);
  p.add(loft([{ t: 0, w: 0.09, d: 0.006, x: 0.02 }, { t: 0.14, w: 0.1, d: 0.006, x: 0.0 }, { t: 0.22, w: 0.05, d: 0.012, x: 0.0 }, { t: 0.3, w: 0.02, d: 0.02 }], { seg: 12, sub: 1, n: 2.6 }), steel, aim([-1.06, 1.2, 0.29], [-0.38, 0.9, 0.24]));

  // ---- the tail: conveyor, spreader hood, bumper, ladder
  p.put(rbox(0.12, 0.3, 0.5, 0.02, 1), dark, [X0 - 0.06, 0.5, 0]);
  p.put(cyl(0.05, 0.05, 0.56, 10), steel, [X0 - 0.07, 0.42, 0], [HALF, 0, 0]);
  p.put(extrude([[-0.2, 0.5], [0.2, 0.5], [0.12, 0.2], [-0.12, 0.2]], 0.2, 0.01), yellow, [X0 - 0.12, 0, 0], ACROSS);
  p.put(rbox(0.07, 0.13, 1.84, 0.012, 1), dark, [X0 - 0.03, 0.12, 0]);
  for (const z of [1, -1]) {
    p.put(rbox(0.05, 0.12, 0.44, 0.012, 1), rubber, [X0 - 0.07, 0.12, z * 0.68]);
    // stop and tail, indicator, reversing: each its own lens
    const lens: [number, number, number, number][] = [[0.82, 0.12, 0xc4100c, 0.8], [0.69, 0.1, 0xd9660a, 0.22], [0.585, 0.07, 0xd8dbd8, 0.08]];
    for (const [z0, w, hex, k] of lens) p.add(rbox(0.024, 0.088, w, 0.01, 2), M.emissive(hex, k), [X0 - 0.1, 0.12, z * z0]);
    p.add(rbox(0.012, 0.05, 0.05, 0.004, 1), M.emissive(0x8a0c0a, 0.12), [X0 - 0.005, 0.72, z * 0.62]);
    p.put(rbox(0.04, 0.1, 0.1, 0.01, 1), dark, [X0 - 0.02, 0.3, z * 0.42]);
  }
  for (const z of [0.62, 0.86]) p.put(pipe([[X0 - 0.05, 0.42, z], [X0 - 0.05, 1.46, z], [X0 + 0.1, 1.5, z], [X0 + 0.12, 1.4, z]], 0.014, { seg: 6, bend: 0.05 }), bare);
  for (let i = 0; i < 5; i++) p.put(cyl(0.011, 0.011, 0.24, 6), bare, [X0 - 0.05, 0.5 + i * 0.2, 0.74], [HALF, 0, 0]);

  // ---- the exhaust, up the back of the cab in its guard
  p.put(pipe([[0.1, 0.1, -0.62], [0.1, 0.34, -0.72], [0.1, 0.5, -0.85], [0.1, 1.98, -0.85]], 0.045, { seg: 10, curve: true }), chrome, null, null, null, 1);
  p.put(cyl(0.075, 0.075, 0.7, q(14, 8), true), bare, [0.1, 0.98, -0.85]);
  for (let i = 0; i < 7; i++) p.put(torus(0.076, 0.006, q(14, 8), 4), dark, [0.1, 0.68 + i * 0.1, -0.85], [HALF, 0, 0]);
  p.put(cyl(0.052, 0.052, 0.012, 10), bare, [0.075, 2.0, -0.85], [0, 0, 0.7], null, 1);
  p.build(g);

  // ---- signs and paint
  const face = (w: number, h: number, mat: THREE.Material, pos: V3, rot: V3) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(...pos);
    m.rotation.set(...rot);
    m.receiveShadow = true;
    g.add(m);
    return m;
  };
  const name = mapMat(signTex(['SIR SALTALOT'], '#e9b51a', '#14284a', 512, 128, 'Lilita One, Arial Black'), { roughness: 0.45 });
  const door = mapMat(signTex(['EDINBURGH', 'ROADS DEPT.'], '#e8690c', '#14284a', 256, 80), { roughness: 0.45 });
  for (const z of [1, -1]) {
    face(0.8, 0.2, name, [-0.905, 1.125, z * 0.9035], [0, z > 0 ? 0 : Math.PI, 0]);
    face(0.62, 0.194, door, [1.06, 0.835, z * 0.988], [0, z > 0 ? 0 : Math.PI, 0]);
  }
  // (measured along the curve, so the stripes stay straight)
  const along = [0];
  for (let i = 1; i < CURL.length; i++) along.push(along[i - 1] + Math.hypot(CURL[i][0] - CURL[i - 1][0], CURL[i][1] - CURL[i - 1][1]));
  for (let i = 0, l = along[along.length - 1]; i < along.length; i++) along[i] /= l;
  const blade = sheet(12, 18, (u, v) => {
    let i = 0;
    while (i < CURL.length - 2 && along[i + 1] < v) i++;
    const t = (v - along[i]) / (along[i + 1] - along[i]);
    return [CURL[i][0] + (CURL[i + 1][0] - CURL[i][0]) * t + 0.001, CURL[i][1] + (CURL[i + 1][1] - CURL[i][1]) * t, (0.5 - u) * 2 * BLADE];
  });
  g.add(new THREE.Mesh(blade, mapMat(bladeTex(), { roughness: 0.5, metalness: 0.15 })));
  face(1.62, 0.42, mapMat(chevronTex(), { roughness: 0.4 }), [X0 - 0.002, 1.12, 0], [0, -HALF, 0]);
  face(0.86, 0.15, mapMat(signTex(['SALTING · KEEP BACK'], '#f2efe4', '#151515', 512, 90, 'Arial'), { roughness: 0.6 }), [X0 - 0.008, 0.79, 0], [0, -HALF, 0]);
  face(0.34, 0.074, mapMat(signTex(['SA17 TED'], '#f0c419', '#111', 256, 56, 'Arial Black, Arial'), { roughness: 0.4 }), [X0 - 0.068, 0.12, 0.32], [0, -HALF, 0]);
  face(0.36, 0.075, mapMat(signTex(['SA17 TED'], '#f3f2ec', '#111', 256, 56, 'Arial Black, Arial'), { roughness: 0.4 }), [1.8995, 0.34, 0], [0, HALF, 0]);
  face(0.3, 0.075, mapMat(signTex(['DREICH'], '#17181b', '#d5d9dc', 256, 64, 'Arial Black, Arial'), { roughness: 0.4 }), [1.7815, 1.0, 0], [0, HALF, 0]);
  const dials = face(0.5, 0.14, new THREE.MeshStandardMaterial({ map: dialTex(), emissiveMap: dialTex(), emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.4 }), [1.386, 1.085, 0.42], [0, 0, 0]);
  dials.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0)).premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -0.42));
  // the parking ticket goes on last
  const t = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.1), mapMat(ticketTex()));
  t.applyMatrix4(new THREE.Matrix4().copy(screen).multiply(matrix([-0.62, 0.13, -0.008], [0, Math.PI, 0.12]).clone()));
  const b = new THREE.Mesh(t.geometry, color(0xe6dfc0, 0.9));
  b.applyMatrix4(new THREE.Matrix4().copy(screen).multiply(matrix([-0.62, 0.13, -0.0075], [0, 0, -0.12]).clone()));
  g.add(t, b);
}
