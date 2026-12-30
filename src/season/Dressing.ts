import * as THREE from 'three';
import { G } from '../ctx';
import { FINE as _F } from '../art/Architecture';
import { color, M } from '../art/Materials';
import { Parts, V3 } from '../art/Model';
import { rng } from '../art/Textures';
import { edgeL, edgeR, inMouth, theta, toWorld } from '../world/Road';
import { QUALITY } from '../core/Platform';
import { staticBox } from '../level/Buildings';
import { addStatic, standing } from '../world/Batcher';
import { addLamp } from './Lamps';
import { bulb, FESTIVE, ICE, string, WARM, wire } from './Bulbs';
import { candyCaneModel, garland, ice, icicles, Motif, MOTIF_COLS, nutcrackerModel, presentModel, shape, snowmanModel, swag, treeModel, wreath } from './Decor';

const FINE = _F;
/** Bulbs are cheap, but phones still get them further apart. */
const GAP = QUALITY.detail >= 1 ? 1 : 1.7;

// ------------------------------------------------------------------ shopfronts
export interface Front {
  /** Local x of the shop's face, and which way it looks (+1 = +x). */
  X: number;
  f: number;
  /** Pavement height, and the shop's width, centred on z = 0. */
  y: number;
  w: number;
  /** Middle of the door. */
  door: number;
  /** The ends of the shop along z, and the top of the ground floor. */
  x0: number;
  x1: number;
  y0: number;
}

/** Greenery, a wreath and lights for one shopfront, and ice along its gutters. */
export function dressShop(g: THREE.Object3D, o: Front, seed: number) {
  const r = rng(seed * 7 + 3), p = new Parts(), up = standing(); // (still up from last time: only the lights are strung again)
  const w2l = (x: number, y: number, z: number) => g.localToWorld(new THREE.Vector3(x, y, z));
  const { X, f, y, w } = o;
  const x = X + f * 0.3, yy = y + 3.62;
  const style = r();
  const cols = style < 0.4 ? FESTIVE : style < 0.8 ? WARM : ICE;
  // swags along the cornice, a bow's length each
  const n = Math.max(2, Math.round(w / 1.9));
  for (let i = 0; i < n; i++) {
    const a = -w / 2 + (w * i) / n, b = -w / 2 + (w * (i + 1)) / n;
    if (style < 0.82 && !up) garland(p, swag([x, yy, a], [x, yy, b], 0.26), 0.085, seed + i);
    const m = Math.round((b - a) / (0.17 * GAP));
    for (let k = 0; k < m; k++) {
      const t = (k + 0.5) / m;
      bulb(w2l(x + f * 0.1, yy - 0.26 * 4 * t * (1 - t) - 0.03, a + (b - a) * t), cols[(k + i) % cols.length], 0.15, k % 3 ? 0 : 0.4, (k * 0.618 + i * 0.3) % 1);
    }
  }
  // icicle lights off the first-floor string course on some
  if (r() < 0.38) {
    const c2 = style < 0.4 ? WARM : ICE, xl = X + f * 0.1, yl = o.y0 + 0.02;
    wire([w2l(xl, yl + 0.03, o.x0 + 0.1), w2l(xl, yl + 0.03, o.x1 - 0.1)]);
    for (let z = o.x0 + 0.2; z < o.x1 - 0.1; z += 0.3 * GAP) {
      const d = 1 + Math.floor(r() * 4);
      for (let k = 0; k < d; k++) bulb(w2l(xl, yl - k * 0.16, z), c2[Math.floor(r() * c2.length)], 0.12, 0.3 + r() * 0.3, r());
      if (d > 1) wire([w2l(xl, yl + 0.03, z), w2l(xl, yl - (d - 1) * 0.16, z)]);
    }
  }
  if (FINE && !up) {
    wreath(p, [X + f * 0.12, y + 1.68, o.door], 0.23, [0, (f * Math.PI) / 2, 0], seed % 5);
    if (r() < 0.5) p.add(icicles(w, 0.34, seed + 5), ice(), [X + f * 0.16, y + 3.56, 0]);
  }
  // from the far end of the street it's only the lights you see
  const small = p.build();
  for (const m of [...small.children]) {
    m.userData.near = 110;
    g.add(m);
  }
}

// ------------------------------------------------------------------ across the street
/** Lights slung from wall to wall, with a motif at the middle facing the traffic. */
export function acrossStreet(s: number, motif: Motif | null, cols: number[], h = 7.6, uL = -edgeL(s) + 0.1, uR = edgeR(s) - 0.1) {
  const a = toWorld(s, uL, h), b = toWorld(s, uR, h);
  const mid = (uL + uR) / 2;
  string(a, b, 0.75, 0.36 * GAP, cols, { size: 0.24, speed: 0.35 });
  if (motif) {
    const R = 1.25, base = h - 0.75 - 0.5 - R;
    const [c0, c1] = MOTIF_COLS[motif];
    for (const [x, y, t] of shape(motif, R, 0.115 * GAP)) bulb(toWorld(s - 0.05, mid + x, base + y), t ? c1 : c0, 0.2, t ? 0.4 : 0, (x * 0.7 + y) % 1);
    for (const k of [-0.6, 0.6]) wire([toWorld(s, mid + k, h - 0.72), toWorld(s, mid + k * 0.7, base + R * 0.8)]);
    addLamp(toWorld(s, mid, base), c0, 0.7, 12, true);
  } else addLamp(toWorld(s, mid, h - 0.6), cols[0], 0.8, 12, true);
}

const MOTIFS: Motif[] = ['snowflake', 'star', 'thistle', 'bell', 'trolley', 'tree', 'bauble', 'saltire', 'comet'];
let motifN = 0;
/** Strings of lights every so often down a stretch with buildings on both sides. */
export function lightsAlong(from: number, to: number, step = 19, skip: [number, number][] = []) {
  for (let s = from; s < to; s += step) {
    // both ends need a wall to hang from, so not in the mouth of a side street
    const at = [0, 3, -3, 6, -6].map((d) => s + d).find((x) => !inMouth(x, -1, 0.8) && !inMouth(x, 1, 0.8) && !skip.some(([a, b]) => x > a && x < b));
    if (at === undefined) continue;
    const k = motifN++;
    acrossStreet(at, k % 3 === 2 ? null : MOTIFS[Math.floor((k * 2) / 3 + 0.4) % MOTIFS.length], k % 2 ? WARM : FESTIVE);
  }
}

/** Something to hang one end of a string from, where there's no wall. */
export function lightPole(s: number, u: number, h: number) {
  const g = new THREE.Group(), p = new Parts(), iron = color(0x23262b, 0.6, 0.5);
  p.add(new THREE.CylinderGeometry(0.07, 0.1, h + 0.8, 8), iron, [0, (h - 0.8) / 2, 0]);
  p.add(new THREE.CylinderGeometry(0.17, 0.2, 0.5, 8), iron, [0, 0.25, 0]);
  p.add(new THREE.SphereGeometry(0.13, 10, 7), M.gold(), [0, h + 0.05, 0]);
  p.build(g);
  g.position.copy(toWorld(s, u, 0));
  addStatic(g);
}

// ------------------------------------------------------------------ things to look at, and hit
/** A tall tree that's part of the scenery: too big for a trolley to bother. */
export function bigTree(s: number, u: number, h: number, seed = 1, base = 0) {
  const p = toWorld(s, u, base);
  staticBox(s, u, p.y + 2, 0.3, 2, 0.3);
  return treeAt(p, h, seed);
}
export function treeAt(p: THREE.Vector3, h: number, seed = 1) {
  const t = treeModel({ h, seed });
  const lights = t.children.filter((c) => (c as THREE.Points).isPoints);
  for (const l of lights) t.remove(l);
  t.position.copy(p);
  t.rotation.y = seed;
  addStatic(t);
  for (const l of lights) {
    l.position.copy(p);
    l.rotation.y = seed;
    G.scene.add(l);
  }
  addLamp(new THREE.Vector3(p.x, p.y + h * 0.35, p.z), 0xffb45a, 2.6, h * 0.9 + 6);
  return t;
}

/** A tree in a tub: over it goes, lights and all. */
export function pottedTree(s: number, u: number, seed = 1) {
  const t = treeModel({ h: 1.9, seed: 1 + (seed % 4), trunk: 0.2 });
  t.position.y = -0.95;
  const v = new THREE.Group();
  v.add(t);
  const pot = new Parts();
  pot.add(new THREE.CylinderGeometry(0.25, 0.19, 0.36, 12), M.wood(20, 24, 7), [0, -0.77, 0]);
  v.add(pot.build());
  return G.destruction.add(toWorld(s, u, 0.97), theta(s), [0.3, 0.95, 0.3], {
    shape: 'cyl', visual: v, density: 60, release: 18, points: 90, label: 'Christmas Tree', sound: 'wood', retain: 0.93,
    onRelease: (p) => {
      G.fx.dust(p.mesh.position.clone(), 0.5, 0xe9f0fb, 8);
      G.fx.sparkle(p.mesh.position.clone(), 10);
      G.commentary.maybe('tree', 0.5);
    },
  });
}

export function snowman(s: number, u: number, i = Math.floor(Math.random() * 8)) {
  // facing the oncoming traffic, bravely
  return G.destruction.add(toWorld(s, u, 0.92), theta(s) + Math.PI + (u > 0 ? -0.35 : 0.35), [0.36, 0.9, 0.36], {
    shape: 'cyl', visual: snowmanModel(i), density: 140, release: 14, points: 75, label: 'Snowman', sound: 'soft', retain: 0.95,
    fracture: [2, 4, 2], fractureLoad: 40, pieceMat: snowMat(),
    onRelease: (p) => {
      G.fx.dust(p.mesh.position.clone(), 0.8, 0xf2f6ff, 14);
      G.commentary.say('snowman');
    },
  });
}
let _snow: THREE.MeshStandardMaterial | null = null;
const snowMat = () => (_snow ??= new THREE.MeshStandardMaterial({ color: 0xe6edf8, roughness: 0.95, userData: { snow: true, win: 'dry' } }));

const SIZES: V3[] = [[0.28, 0.2, 0.28], [0.36, 0.14, 0.24], [0.17, 0.3, 0.17], [0.22, 0.22, 0.3], [0.3, 0.28, 0.3]];
/** A heap of presents somebody has left in the road. Santa's having a bad night. */
export function presents(s: number, u: number, n = 4) {
  for (let i = 0; i < n; i++) {
    const [w, h, d] = SIZES[(i + Math.floor(s)) % 5];
    const a = (i / n) * 6.28 + s, rr = i ? 0.7 + Math.random() * 0.08 : 0;
    const top = i === n - 1 && n > 3;
    // round the one in the middle, each with its back to it
    const at = toWorld(s + Math.cos(a) * (top ? 0 : rr), u + Math.sin(a) * (top ? 0.1 : rr), top ? 0.62 : h + 0.02), mid = toWorld(s, u, 0);
    const yaw = i && !top ? Math.atan2(at.x - mid.x, at.z - mid.z) + (Math.random() - 0.5) * 0.3 : Math.random() * 3;
    G.destruction.add(at, yaw, [w, h, d], {
      visual: presentModel(i + Math.floor(s), [w, h, d]), dynamic: true, density: 45, points: 35, label: 'Present', sound: 'soft', restitution: 0.35,
      fracture: [2, 1, 2], fractureLoad: 150, pieceMat: M.red(),
      onRelease: (p) => {
        G.fx.sparkle(p.mesh.position.clone(), 5);
        G.commentary.maybe('presents', 0.3);
      },
    });
  }
}

export function nutcracker(s: number, u: number, i = 0) {
  return G.destruction.add(toWorld(s, u, 1.17), theta(s) + Math.PI + (u > 0 ? -0.5 : 0.5), [0.32, 1.15, 0.3], {
    visual: nutcrackerModel(i), density: 260, release: 26, points: 160, label: 'Nutcracker', sound: 'wood', retain: 0.93, fracture: [2, 4, 1], fractureLoad: 240, pieceMat: M.red(),
    onRelease: () => G.commentary.maybe('nutcracker', 0.6),
  });
}

export function candyCane(s: number, u: number) {
  const v = candyCaneModel();
  v.position.y = -0.75;
  const g = new THREE.Group();
  g.add(v);
  return G.destruction.add(toWorld(s, u, 0.76), theta(s) + (u > 0 ? 0 : Math.PI), [0.07, 0.75, 0.07], {
    shape: 'cyl', visual: g, density: 500, release: 14, points: 30, label: 'Candy Cane', sound: 'wood', retain: 0.93,
  });
}

/** The odd snowman, tree and heap of parcels along the pavements. */
export function scatterCheer(from: number, to: number, skip: [number, number][]) {
  const free = (s: number) => !skip.some(([a, b]) => s > a - 1 && s < b + 1);
  let k = 0;
  for (let s = from; s < to; s += 13 + Math.random() * 7) {
    if (!free(s)) continue;
    const side = Math.random() < 0.5 ? -1 : 1, e = side > 0 ? edgeR(s) : edgeL(s), wall = Math.min(e - 0.75, 7);
    const put = (u: number, r: number, make: (s: number, u: number) => void, ds = 0) => { if (G.destruction.roomAt(toWorld(s + ds, u, 0.5), r)) make(s + ds, u); };
    switch (k++ % 5) {
      case 0: put(side * (4.9 + Math.random() * 0.8), 0.5, snowman); break;
      case 1: put(side * wall, 0.45, (a, u) => pottedTree(a, u, k)); break;
      case 2: put(side * (2 + Math.random() * 3.4), 1.2, (a, u) => presents(a, u, 3 + (k % 3))); break;
      case 3: for (const d of [0, 1.7]) put(side * 4.95, 0.2, candyCane, d); break;
      case 4: put((Math.random() - 0.5) * 5, 0.5, snowman); break;
    }
  }
}
