import * as THREE from 'three';
import { XMAS } from '../season/Season';
import { floodlight } from '../season/Flood';
import { addLamp } from '../season/Lamps';
import { dry } from '../season/Winter';
import { stall } from '../props/Stall';
import { RAPIER } from '../core/Physics';
import { G } from '../ctx';
import { addStatic } from '../world/Batcher';
import { M, color, mapMat } from '../art/Materials';
import { caskHeadTex, heartTex, lionTex, saltireTex, signTex, checkerTex, rng } from '../art/Textures';
import { H, HALF_STREET, START_S, FINISH_S, baseH, edge, edgeL, edgeR, halfRoad, inMouth, theta, toWorld, toWorldAbs, roadGroup, right, forward } from '../world/Road';
import { staticBox } from './Buildings';
import { barrel, barrelModel, barrier, hatCone, haggis, scaffold, yawQ, aBoard, communalBin, lampPost, bollard, bench, cone as coneProp } from '../props/Props';
import type { Part } from '../destruction/Destruction';
import { buildHuman, poseStand, reach } from '../art/Humanoid';
import { cyl as mcyl, lathe, loft, model, Parts, q as mq, rbox } from '../art/Model';
import { cast, sbox } from '../art/Architecture';
import { DRUM_H, mercatCapital, mercatDrum, mercatUnicorn, mercatShaft } from '../art/Mercat';
import { City } from '../city/Mesher';
import { hub, HUB } from '../city/Hub';
import { stGiles as stGilesKirk, tolbooth as tolboothHouse, tron } from '../city/Kirks';
import * as F from '../art/Fixtures';
import * as LM from '../art/Landmarks';
import * as LM2 from '../art/Landmarks2';

// ---------- helpers ----------
function bx(w: number, h: number, d: number, mat: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat as any);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
function cyl(rt: number, rb: number, h: number, mat: THREE.Material, x = 0, y = 0, z = 0, seg = 16) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
function cone(r: number, h: number, mat: THREE.Material, x = 0, y = 0, z = 0, seg = 16) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}
const add = (o: THREE.Object3D) => addStatic(o);
const q = (s: number, extra = 0) => yawQ(theta(s) + extra);
const once = (fn: () => void) => {
  let done = false;
  return () => {
    if (!done) {
      done = true;
      fn();
    }
  };
};
/** Lean a road group that runs `len` along the street to follow the slope at `u`. */
export function pitch(g: THREE.Object3D, s: number, u: number, len: number) {
  g.rotation.order = 'YXZ';
  g.rotation.x = Math.atan2(H(s - len / 2, u) - H(s + len / 2, u), len);
  return g;
}
/** Run up a flag at `at` (its hoist) in a road group, flying towards local `yaw`. It only ripples while somebody's looking. */
export function hoist(at: THREE.Group, map: THREE.Texture, w: number, h: number, pos: [number, number, number], yaw = 0) {
  const f = F.flag(map, w, h);
  f.mesh.onBeforeRender = () => f.wave(performance.now() / 1000 + pos[1]);
  const g = new THREE.Group();
  g.position.copy(at.position);
  g.quaternion.copy(at.quaternion);
  f.mesh.position.set(...pos);
  f.mesh.rotation.y = yaw;
  g.add(f.mesh);
  G.scene.add(g);
}
/** Banner of crenellations along the top of a wall in a group. */
function crenellate(g: THREE.Group, x: number, y: number, z0: number, z1: number, depth: number, mat: THREE.Material, alongX = false) {
  for (let z = z0; z < z1; z += 1.2) {
    const m = alongX ? bx(0.7, 0.8, depth, mat, z + 0.35, y, x) : bx(depth, 0.8, 0.7, mat, x, y, z + 0.35);
    g.add(m);
  }
}

/**
 * A static ramp from (sA, ground) up to (sB, ground + rise). `deck` builds what you see of it from the
 * slab's half-width and length: centred, 0.25 thick, running up its own +Z.
 */
export function staticRamp(sA: number, sB: number, u0: number, u1: number, rise: number, deck: (hw: number, len: number) => THREE.Object3D) {
  const um = (u0 + u1) / 2, hw = Math.abs(u1 - u0) / 2;
  const yA = H(sA, um), yB = H(sB, um) + rise;
  const len = Math.hypot(sB - sA, yB - yA);
  const phi = Math.atan2(yB - yA, sB - sA);
  const th = 0.25;
  const sm = (sA + sB) / 2;
  const center = toWorld(sm, um, 0);
  center.y = (yA + yB) / 2 - (th / 2) * Math.cos(phi);
  const quat = yawQ(theta(sm)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -phi));
  const body = G.physics.world.createRigidBody(
    RAPIER.RigidBodyDesc.fixed().setTranslation(center.x, center.y, center.z).setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w }),
  );
  G.physics.world.createCollider(RAPIER.ColliderDesc.cuboid(hw, th / 2, len / 2).setFriction(0.6), body);
  const m = deck(hw, len);
  m.position.copy(center);
  m.quaternion.copy(quat);
  add(m);
  return m;
}

/**
 * A builder's-plank kicker ramp (planks on beer crates) whose lip ends at sEnd, for set pieces
 * you need to get airborne for. Chevron side boards and a sign make it obvious.
 */
export function kicker(sEnd: number, u: number, len: number, height: number, signText: string[], hw = 0.95) {
  staticRamp(sEnd - len, sEnd, u - hw, u + hw, height, F.rampDeck);
  const chev = M.stripes('#f2c14e', '#161616');
  const top = H(sEnd, u) + height;
  // chevron boards along both sides, following the slope
  const yA = H(sEnd - len, u), phi = Math.atan2(top - yA, len);
  for (const side of [-1, 1]) {
    const g = roadGroup(sEnd - len / 2, u + side * (hw + 0.03), 0);
    g.position.y = (yA + top) / 2 - 0.12;
    const b = bx(0.05, 0.22, Math.hypot(len, top - yA), chev);
    b.rotation.x = -phi;
    g.add(b);
    add(g);
  }
  // beer crates holding up the high end
  const cg = roadGroup(sEnd - 0.35, u, 0);
  cg.add(F.crateStack(hw, height * (1 - 0.35 / len) - 0.06));
  add(cg);
  // the sign: a board on a stake beside the run-up
  const signU = u + (u >= 0 ? -1 : 1) * (hw + 0.65); // beside the run-up, never in it
  const board = F.stakeSign(signTex(signText, '#f2c14e', '#161616', 256, 160));
  board.position.y = -0.95;
  const sg = new THREE.Group();
  sg.add(board);
  // (it goes over like anything else: as a fixed post it stopped a five-ton gritter dead)
  G.destruction.add(toWorld(sEnd - len - 1.5, signU, 0.95), theta(sEnd - len - 1.5), [0.09, 0.93, 0.05], {
    visual: sg, density: 420, release: 14, points: 50, label: 'Ramp Sign', sound: 'wood', retain: 0.97,
  });
}

// =====================================================================
// 0. Castle Esplanade: gatehouse, cannon (the launcher itself is the Big Boot, see Boot.ts)
// =====================================================================
export function castleEsplanade() {
  // the walls and the gatehouse are drawn with the town (Town.ts); this is what stops you
  for (const side of [-1, 1]) staticBox(-28, side * 8.9, baseH(-28) + 0.6, 0.4, 1.2, 24);
  const s0 = -50, g = roadGroup(s0, 0, 0);
  g.add(LM.heroesModel());
  hoist(g, saltireTex(), 3, 1.9, [0.05, 16.4, -3]);
  floodlight(g, 0xffa860, 1.5, 11);
  add(g);
  staticBox(s0, 0, baseH(s0) + 6, 15, 7, 2);

  // One O'Clock Gun
  const cg = roadGroup(-30, -6.6, 0);
  cg.add(LM.gunModel());
  cg.rotation.y += -0.5;
  add(cg);
  staticBox(-30, -6.6, baseH(-30) + 0.6, 0.6, 0.6, 1.0);

  // MILE START banner
  const bg = roadGroup(-4, 0, 0);
  for (const x of [-7.3, 7.3]) {
    const post = LM.postModel(5.5);
    post.position.x = x;
    bg.add(post);
  }
  bg.add(F.bannerModel(-7.3, 7.3, 5.3, signTex(['THE ROYAL MILE · 0.0 MILES · NAE BRAKES'], '#14284a', '#f2c14e', 1024, 96), { by: 4.6, bw: 13.8, bh: 1.25, ropes: 0.1 }));
  add(bg);
  for (const side of [-1, 1]) staticBox(-4, side * 7.3, baseH(-4) + 2.7, 0.12, 2.7, 0.12);
}

// =====================================================================
// 1. Whisky barrel pyramid
// =====================================================================
export function whiskyPyramid(s: number, u: number) {
  // giant barrel sign over the door
  const sg = roadGroup(46, HALF_STREET - 1.2, 4.5);
  sg.add(F.caskSignModel(barrelModel(), -1.2, caskHeadTex()));
  add(sg);
  const barrels: Part[] = [];
  const rows = 5, gap = 0.7;
  const tops: number[][] = [];
  for (let r = 0; r < rows; r++) {
    tops.push([]);
    const n = rows - r;
    for (let i = 0; i < n; i++) {
      const uu = u + (i - (n - 1) / 2) * gap;
      let base: number;
      if (r === 0) base = H(s, uu) + 0.003;
      else base = Math.max(tops[r - 1][i], tops[r - 1][i + 1]) + 0.004;
      const p = barrel(toWorldAbs(s, uu, base + 0.44, new THREE.Vector3()), theta(s), { retain: 0.9 });
      barrels.push(p);
      tops[r].push(base + 0.88);
    }
  }
  // a few lying about on the pavement
  for (let i = 0; i < 4; i++) barrel(toWorld(s - 6 + i * 1.4, 6.6, 0.45), theta(s));
  let bonus = false;
  G.updaters.push(() => {
    if (bonus) return;
    const n = barrels.filter((b) => b.scored).length;
    if (n >= 8) {
      bonus = true;
      G.scoring.award('BARREL BOWLING!', 1500, toWorld(s, u, 3), true, 'barrels');
      G.commentary.say('barrels', true);
      G.fx.splash(toWorld(s, u, 1), 0xc77a1a, 40);
    }
  });
}

// =====================================================================
// 2. The Piper & the Tartan Tat Emporium
// =====================================================================
function mannequin(s: number, u: number, tartan: 'red' | 'green' | 'blue' | 'dress', on: Part) {
  // a tailor's dummy on a stand, in a wee pleated kilt
  const g = model(`mannequin|${tartan}`, () => dry(() => {
    const p = new Parts();
    const linen = color(0xe8e0cf, 0.9), wood = color(0x6b4a2a, 0.6), iron = M.metal();
    p.add(loft([
      { t: 0.06, w: 0.15, d: [0.1, 0.11] }, { t: 0.2, w: 0.13, d: [0.095, 0.09] }, { t: 0.42, w: 0.17, d: [0.12, 0.1] },
      { t: 0.56, w: 0.19, d: [0.1, 0.1] }, { t: 0.63, w: 0.12, d: [0.07, 0.075] }, { t: 0.68, w: 0.05, d: 0.05 },
    ], { seg: mq(16, 8), sub: 1, n: 2.3 }), linen);
    p.add(lathe([[0.05, 0.68], [0.045, 0.74], [0.02, 0.76], [0.03, 0.79], [0.0001, 0.8]], mq(10, 6), { cap: 'none' }), wood);
    const seg = mq(40, 16) & ~1;
    const pleats = (a: number, v: number) => (Math.abs(a > Math.PI ? a - Math.PI * 2 : a) < 0.9 ? 1 : 1 + (Math.round((a / (Math.PI * 2)) * seg) % 2 ? 0.035 : -0.035) * (1 - v * 0.7));
    p.add(loft([{ t: -0.34, w: 0.26, d: [0.2, 0.22] }, { t: -0.1, w: 0.2, d: [0.15, 0.16] }, { t: 0.1, w: 0.155, d: [0.105, 0.115] }], { seg, cap: 'none', uv: [2, 0.5], mod: pleats, crease: 40 }), M.tartan(tartan));
    p.add(loft([{ t: 0.08, w: 0.16, d: [0.11, 0.12] }, { t: 0.115, w: 0.158, d: [0.108, 0.118] }], { seg: mq(16, 8), n: 2.3 }), color(0x1a1410, 0.5));
    p.add(mcyl(0.018, 0.018, 0.62, 6), iron, [0, -0.6, 0]);
    p.add(lathe([[0.22, -0.95], [0.22, -0.93], [0.05, -0.9], [0.03, -0.86]], mq(14, 8), { cap: 'none' }), iron);
    return p.build();
  }));
  return G.destruction.add(toWorld(s, u, 1.4), theta(s), [0.2, 0.97, 0.15], {
    // stands fixed in its window until something hits it (loose, it toppled at the slightest nudge)
    visual: g, release: 4, density: 60, points: 120, label: 'Mannequin', sound: 'soft', restitution: 0.3, supports: [on],
  });
}

export function piperAndTartan(s: number) {
  const panes: Part[] = [];
  for (let i = 0; i < 7; i++) {
    const ss = s - 5 + i * 2;
    // the window's floor: a panelled timber step it all stands on
    const step = G.destruction.add(toWorld(ss, -6.68, 0.2), theta(ss), [0.45, 0.22, 0.995], {
      visual: F.windowStepModel(0.9, 0.44, 1.99, 0x5a1620), pieceMat: M.wood(350, 20, 6), density: 160, release: 34, fracture: [1, 2, 3], fractureLoad: 60, sound: 'wood',
    });
    panes.push(
      G.destruction.add(toWorld(ss, -6.25, 1.68), theta(ss), [0.02, 1.26, 0.96], {
        mat: M.glass(), glass: true, density: 300, release: 25, fracture: [1, 4, 3], fractureLoad: 25,
        points: 150, label: 'Shop Window', retain: 0.92, shadow: false,
      }),
    );
    if (i < 6) {
      // timber mullions
      G.destruction.add(toWorld(ss + 1, -6.25, 1.68), theta(ss), [0.045, 1.26, 0.035], { mat: color(0x5a1620, 0.5), density: 500, release: 30, sound: 'wood' });
    }
    // and at each end a post, with the glass turning the corner back to the wall
    if (i === 0 || i === 6) {
      const e = ss + (i ? 0.99 : -0.99);
      G.destruction.add(toWorld(e, -6.25, 1.68), theta(ss), [0.06, 1.26, 0.06], { mat: color(0x5a1620, 0.5), density: 500, release: 30, sound: 'wood' });
      G.destruction.add(toWorld(e, -6.71, 1.68), theta(ss), [0.4, 1.26, 0.02], {
        mat: M.glass(), glass: true, density: 300, release: 25, fracture: [2, 4, 1], fractureLoad: 25, points: 50, label: 'Shop Window', retain: 0.92, shadow: false,
      });
    }
    const tartans = ['red', 'green', 'blue', 'dress'] as const;
    // a curtain along the back, so you don't see the wall under the shop's own window
    const back = roadGroup(ss, -7.05, 0.42);
    back.add(F.windowDrapeModel(1.98, 1.24, 'green'));
    add(back);
    if (i % 2 === 0) {
      mannequin(ss + 0.3, -6.75, tartans[i % 4], step);
      continue;
    }
    // between the kilts, the rest of the tat: tins in a pyramid, and wee fluffy coos
    const coos = i === 3, hS = 0.5, y0 = 0.42;
    const stand = G.destruction.add(toWorld(ss, -6.72, y0 + hS / 2), theta(ss), [0.24, hS / 2, 0.62], {
      visual: F.clothStandModel(0.48, hS, 1.24, 0x7a1f2b), pieceMat: M.wood(120, 60, 40), density: 90, release: 8, sound: 'soft', supports: [step],
    });
    // (the table's level, though the street isn't)
    const on = (along: number, up: number) => toWorld(ss + along, -6.72, 0).setY(toWorld(ss, -6.72, y0 + hS + up).y);
    if (coos) [0xb5652a, 0xd8b98a, 0x6b3a1e].forEach((hex, k) => {
      G.destruction.add(on((k - 1) * 0.42, 0.2), theta(ss) + (k - 1) * 0.22, [0.15, 0.2, 0.15], {
        visual: F.fluffyCooModel(hex), density: 40, release: 2, points: 80, label: 'Fluffy Coo', sound: 'soft', restitution: 0.45, supports: [stand],
      });
    });
    else for (let row = 0; row < 3; row++) for (let k = 0; k < 3 - row; k++) {
      G.destruction.add(on((k - (2 - row) / 2) * 0.36, 0.1 + row * 0.2), theta(ss) + k * 1.3 + row, [0.17, 0.1, 0.17], {
        shape: 'cyl', visual: F.shortbreadTinModel(row === 1 ? 'dress' : 'red'), density: 120, release: 3, points: 30, label: 'Shortbread Tin', sound: 'metal', restitution: 0.3, supports: [stand],
      });
    }
    // what they're asking for it, on a card hung from the window's head
    const card = roadGroup(ss, -6.55, 2.3), face = signTex(coos ? ['WEE FLUFFY COOS', '£25 EACH, OR 3 FOR £80'] : ['SHORTBREAD', '3 TINS FOR £20'], '#f4ecd8', '#5a1620', 512, 176, 'Georgia');
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 0.385), mapMat(face));
    sheet.rotation.y = -Math.PI / 2;
    card.add(sheet);
    for (const z of [-0.5, 0.5]) card.add(cyl(0.004, 0.004, 0.55, color(0x3a2a20, 0.8), 0.004, 0.46, z, 4));
    add(card);
  }
  // spotlights along the head of it, of a winter's evening
  if (XMAS) for (const k of [-3.6, 1, 5.4]) addLamp(toWorld(s + k, -6.02, 2.35), 0xffc98a, 2.5, 5.2);
  // the window display's sill and head, and an awning over it
  const cg = pitch(roadGroup(s + 1, -6.25, 0), s + 1, -6.25, 14.4);
  cg.add(F.displayFrame(14.3, 3.02, 0x5a1620));
  const aw = F.awningModel(14.6, 1.6, '#1b4f9c', '#f4ecd8', 0.14);
  aw.position.set(1.35, 3.27, 0);
  cg.add(aw);
  add(cg);

  // tartan bolts on a cart
  const cart = G.destruction.add(toWorld(s + 5, -5.6, 0.45), theta(s), [0.45, 0.3, 0.9], {
    visual: F.handcartModel(), pieceMat: M.wood(30, 35, 8), density: 300, release: 30, fracture: [2, 1, 3], fractureLoad: 140, points: 60, label: 'Tartan Cart',
  });
  const names = ['red', 'green', 'blue', 'dress', 'red'] as const;
  for (let i = 0; i < 5; i++) {
    const p = toWorld(s + 4.3 + i * 0.35, -5.6, 0.9);
    G.destruction.add(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, theta(s), Math.PI / 2)), [0.14, 0.42, 0.14], {
      shape: 'cyl', visual: F.tartanBoltModel(names[i]), dynamic: true, density: 200, points: 40, label: 'Tartan Bolt', sound: 'soft', supports: [cart],
    });
  }

  // the piper, on his plinth, playing since 6am
  const plinth = new THREE.Group(), block = F.plinthModel(1.2, 0.6, 0xc9b691, { step: false, panels: false });
  block.position.y = -0.3;
  plinth.add(block);
  G.destruction.add(toWorld(s + 2, -3.4, 0.3), theta(s), [0.6, 0.3, 0.6], { visual: plinth, density: 700, release: 2, sound: 'stone', retain: 0.8 });
  const piper = G.crowd.tourist(s + 2, -3.4, 'piper', 0.62);
  // busking hat with coins
  const hat = roadGroup(s + 2.9, -3.0, 0.05);
  hat.position.y -= 0.05;
  hat.add(F.buskingHatModel());
  add(hat);
  return piper;
}

// =====================================================================
// 3. St Giles' Cathedral and its crown spire
// =====================================================================
const ST_GILES = { s: 170, u: 15.4 };
export const TOLBOOTH = [489, 512] as const;
/** The big old buildings, drawn with the rest of the town. */
export function kirks(city: City) {
  const dials: { pos: THREE.Vector3; dir: THREE.Vector3; r: number }[] = [];
  city.floodlit(0xffc48c, 1.35, 12, baseH(170), () => stGilesKirk(city, 142, 198, ST_GILES.s, ST_GILES.u, baseH(ST_GILES.s) + 24));
  city.floodlit(0xffc084, 1.35, 13, baseH(352), () => dials.push(...tron(city, 340, 364, edgeR(352))));
  city.floodlit(0xffc88e, 1.25, 8, baseH(500), () => tolboothHouse(city, TOLBOOTH[0], TOLBOOTH[1], edgeL(492)));
  clocks(dials);
}
/** Real clock faces, for the clocks on the kirks. */
export function clocks(dials: { pos: THREE.Vector3; dir: THREE.Vector3; r: number }[]) {
  for (const d of dials) {
    const c = new THREE.Mesh(new THREE.CircleGeometry(d.r, 40), LM2.clock());
    c.position.copy(d.pos);
    c.lookAt(d.pos.clone().add(d.dir));
    addStatic(c);
  }
}
/** The Hub, at the top of the Lawnmarket. */
export function theHub(city: City) {
  city.floodlit(0xffb478, 1.5, 13, baseH(HUB.s1), () => hub(city));
  staticBox((HUB.s0 + HUB.s1) / 2, HUB.u + HUB.D / 2, baseH(HUB.s1) + 8, HUB.D / 2 + 0.6, 12, (HUB.s1 - HUB.s0) / 2 + 0.8);
}
export function stGiles() {
  const sA = 142, sB = 198;
  const towerS = ST_GILES.s, towerU = ST_GILES.u, towerH = 24;
  const ground = baseH(sB) - 0.5;
  // what it's made of is in city/Kirks.ts; this is what you hit
  staticBox((sA + sB) / 2, 18.2, ground + 10, 6, 10, (sB - sA) / 2);
  staticBox(towerS, towerU, ground + 14, 3.2, 14, 3.2);

  // ---- the crown spire (fixed until the scaffolding goes) ----
  const crownBase = baseH(towerS) + towerH;
  const crown: Part[] = [];
  const crownMat = M.stone(32, 52, 23);
  const gold = M.gold();
  const center = toWorldAbs(towerS, towerU, crownBase, new THREE.Vector3());
  const yaw = theta(towerS);
  const qy = yawQ(yaw);
  const local = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyQuaternion(qy).add(center);
  const copts = { density: 600, release: 9999, points: 120, label: 'Crown Spire', sound: 'stone' as const, fracture: [2, 2, 2] as [number, number, number], fractureLoad: 900, pieceMat: crownMat };
  // parapet
  for (const [x, z, hx, hz] of [[0, 3.0, 3.2, 0.2], [0, -3.0, 3.2, 0.2], [3.0, 0, 0.2, 2.8], [-3.0, 0, 0.2, 2.8]]) {
    const v = new THREE.Group();
    const m = LM.crownParapetModel(Math.max(hx, hz) * 2, 0.4);
    if (hz > hx) m.rotation.y = Math.PI / 2;
    v.add(m);
    crown.push(G.destruction.add(local(x, 0.45, z), qy, [hx, 0.45, hz], { visual: v, ...copts }));
  }
  // corner pinnacles
  for (const [x, z] of [[2.9, 2.9], [-2.9, 2.9], [2.9, -2.9], [-2.9, -2.9]]) {
    crown.push(G.destruction.add(local(x, 2.0, z), qy, [0.28, 1.6, 0.28], { visual: LM.crownPinnacleModel(), ...copts }));
  }
  // flying ribs from the corners to the lantern
  const lanternY = 4.4;
  for (const [x, z] of [[2.7, 2.7], [-2.7, 2.7], [2.7, -2.7], [-2.7, -2.7], [2.9, 0], [-2.9, 0], [0, 2.9], [0, -2.9]]) {
    const a = new THREE.Vector3(x, 1.0, z), b = new THREE.Vector3(0, lanternY, 0);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const len = a.distanceTo(b);
    const dir = b.clone().sub(a).normalize();
    const rq = qy.clone().multiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
    const hl = Math.hypot(x, z);
    crown.push(G.destruction.add(mid.applyQuaternion(qy).add(center), rq, [0.16, len / 2, 0.16], { visual: LM.crownRibModel(len, -x / hl, -z / hl), ...copts }));
  }
  // lantern + spire + weathercock
  const lantern = G.destruction.add(local(0, lanternY + 1.0, 0), qy, [0.7, 1.0, 0.7], { visual: LM.crownLanternModel(), ...copts, points: 400 });
  crown.push(lantern);
  crown.push(G.destruction.add(local(0, lanternY + 3.6, 0), qy, [0.5, 1.6, 0.5], { visual: LM.crownSpireModel(), ...copts, points: 400 }));

  // the crown gets its own lamps, up on the tower
  for (const p of crown) floodlight(p.mesh, 0xffd08a, 2.1, 7, crownBase - 1);

  const fall = once(() => {
    const toStreet = right(towerS).multiplyScalar(-1).add(forward(towerS).multiplyScalar(0.35)).normalize();
    for (const p of crown) {
      p.opts.onRelease = (pp) => {
        const k = pp.mass * (3.5 + Math.random() * 2.5);
        pp.body.applyImpulse({ x: toStreet.x * k, y: pp.mass * 2, z: toStreet.z * k }, true);
      };
    }
    G.destruction.releaseAll(crown, 0.6);
    G.scoring.award('CROWN JEWEL!', 5000, center.clone(), true, 'spire');
    G.commentary.say('spire', true);
    G.sfx.crunch(1);
    G.sfx.cheer(3);
    G.shake(1.2);
    G.bigMoment(1);
  });

  // scaffolding on the west front: knock out enough poles and the crown comes down
  let knocked = 0;
  scaffold(144, 156, 9.6, 8, {
    onRelease: () => {
      knocked++;
      if (knocked >= 3) fall();
    },
  });
  // works sign
  const ws = roadGroup(141, 7.9, 0);
  const works = F.siteSign(signTex(['RESTORATION WORKS', 'DO NOT TOUCH THE POLES'], '#f2c14e', '#111', 384, 144), 2.4, 0.9, 0, 1.25);
  works.rotation.y = -0.55;
  ws.add(works);
  add(ws);

  return crown;
}

// =====================================================================
// 3b. Adam Smith, father of economics, on his plinth in Parliament Square
// =====================================================================
export function adamSmith(s: number, u: number) {
  const bronze = M.bronze();
  const plinthH = 2.4;
  // the figure: a 2.4 m bronze in coat, breeches and an academic gown, lecturing, book under his arm
  const rig = buildHuman(cast(bronze, 2.4, { top: 'coat', legs: 'trousers', smart: true, hairStyle: 'short', build: 1.1 }));
  poseStand(rig, 1);
  // making a point about the division of labour
  reach(rig, false, [0.6, 0.46, -0.41], [-0.3, -1, -0.6]);
  reach(rig, true, [0.27, 0.07, 0.16], [-0.4, -0.9, 0.6]);
  const book = F.bookModel(bronze);
  book.position.set(0.05, -0.31, 0.03);
  rig.elbowL.add(book);
  rig.head.rotation.z = -0.12;
  const fig = new THREE.Group();
  rig.root.position.y = -1.2; // centred on the part
  fig.add(rig.root);
  // the gown, hanging open from his shoulders to his heels
  const k = 2.4 / 1.75, gown = new Parts(), open = (a: number) => Math.max(0, Math.cos(a)); // a = 0 is the front
  gown.add(loft([
    { t: 0.06, w: 0.29, d: [0.2, 0.33], x: -0.05 }, { t: 0.5, w: 0.27, d: [0.19, 0.27], x: -0.04 }, { t: 0.95, w: 0.235, d: [0.17, 0.2], x: -0.03 },
    { t: 1.3, w: 0.225, d: [0.13, 0.17], x: -0.025 }, { t: 1.42, w: 0.17, d: [0.09, 0.13], x: -0.02 }, { t: 1.49, w: 0.085, d: [0.05, 0.08], x: -0.02 },
  ], { seg: mq(48, 24), sub: 2, cap: 'none', mod: (a, v) => 1 + 0.05 * Math.sin(a * 11 + v * 2) * (1 - v * 0.8) - open(a) ** 6 * 0.62 }), bronze, [0, -1.2, 0], null, k);
  gown.build(fig);
  // his beehive (it's on the real statue, honest) and a plough
  const hive = F.skepModel(bronze);
  hive.position.set(-0.35, -1.2, 0.45);
  fig.add(hive);
  const plough = F.ploughModel(bronze);
  plough.position.set(-0.15, -1.08, -0.45);
  fig.add(plough);
  // face the street
  const yaw = theta(s); // figure +X points towards -u (the street)
  const statue = G.destruction.add(toWorld(s, u, plinthH + 1.2), yaw, [0.45, 1.2, 0.45], {
    visual: fig, density: 1100, release: 9999, points: 2000, label: 'Adam Smith', sound: 'metal',
  });
  const cone = hatCone(toWorld(s, u, plinthH + 2.4 + 0.21));

  // the granite plinth, with a plaque
  const pg = roadGroup(s, u, 0);
  pg.add(F.plinthModel(1.6, plinthH, 0xa89a94));
  const plaque = F.plaqueModel(signTex(['ADAM SMITH', '1723 – 1790', 'FATHER OF ECONOMICS', 'value subject to market forces'], '#7a5c1e', '#f2dc98', 256, 160, 'Georgia'), 0.98, 0.61);
  plaque.position.set(0.755, 1.24, 0); // street side (+X local = -u)
  plaque.rotation.y = Math.PI / 2;
  pg.add(plaque);
  add(pg);

  const topple = once(() => {
    const dir = right(s).multiplyScalar(-1).add(forward(s).multiplyScalar(0.5)).normalize();
    statue.opts.onRelease = (p) => {
      const k = p.mass * 3;
      p.body.applyImpulse({ x: dir.x * k, y: p.mass * 1.5, z: dir.z * k }, true);
      p.body.applyTorqueImpulse({ x: dir.z * p.mass * 2, y: 0, z: -dir.x * p.mass * 2 }, true);
    };
    G.destruction.releaseAll([statue], 0);
    G.scoring.award('MARKET CORRECTION!', 1500, toWorld(s, u, 4), true, 'smith');
    G.commentary.say('smith', true);
    G.sfx.impact(1, 'metal');
    G.bigMoment(0.6);
  });
  // the plinth is solid granite: hitting it knocks the bronze off the top
  G.destruction.add(toWorld(s, u, plinthH / 2), theta(s), [0.8, plinthH / 2, 0.8], {
    visual: new THREE.Group(), density: 2600, hitLoad: 0.02, sound: 'stone',
    onHit: (_p, _l, other) => {
      if (other?.kind === 'trolley' || other?.kind === 'rider') topple();
    },
  });
}

// =====================================================================
// 4. Mercat Cross with its unicorn
// =====================================================================
export function mercatCross(s: number, u: number) {
  const dg = mercatDrum(), rock = M.stone(36, 48, 31, 3, 1);
  dg.position.y = -DRUM_H / 2;
  const drum = new THREE.Group();
  drum.add(dg);
  const column: Part[] = [];
  const trigger = once(() => {
    const dir = right(s).multiplyScalar(-Math.sign(u)).add(forward(s).multiplyScalar(0.4)).normalize();
    for (const p of column) {
      p.opts.onRelease = (pp) => {
        const k = pp.mass * 2.5;
        pp.body.applyImpulse({ x: dir.x * k, y: 0, z: dir.z * k }, true);
      };
    }
    G.destruction.releaseAll(column, 0.25);
    G.commentary.say('mercat', true);
    G.sfx.impact(1, 'stone');
  });
  G.destruction.add(toWorld(s, u, DRUM_H / 2), theta(s), [2.1, DRUM_H / 2, 2.1], {
    shape: 'cyl', visual: drum, pieceMat: rock, density: 2000, hitLoad: 0.02, sound: 'stone',
    onHit: (_p, _l, other) => {
      if (other?.kind === 'trolley' || other?.kind === 'rider') trigger();
    },
  });
  let y = DRUM_H;
  const colMat = M.stone(36, 48, 32);
  for (let i = 0; i < 3; i++) {
    column.push(G.destruction.add(toWorld(s, u, y + 0.85), 0, [0.28, 0.85, 0.28], { shape: 'cyl', visual: mercatShaft(1.7), pieceMat: colMat, density: 900, release: 9999, sound: 'stone', fracture: [1, 2, 1], fractureLoad: 500 }));
    y += 1.7;
  }
  column.push(G.destruction.add(toWorld(s, u, y + 0.35), theta(s), [0.42, 0.35, 0.42], { visual: mercatCapital(), pieceMat: colMat, density: 900, release: 9999, sound: 'stone' }));
  y += 0.7;
  const unicorn = G.destruction.add(toWorld(s, u, y + 0.6), q(s, Math.PI / 2 + 0.5), [0.3, 0.6, 0.38], {
    visual: mercatUnicorn(), density: 400, release: 9999, points: 2500, label: 'Mercat Cross', sound: 'stone',
  });
  column.push(unicorn);
}

// =====================================================================
// 5. Heart of Midlothian
// =====================================================================
export function heartOfMidlothian(s: number, u: number) {
  kicker(s - 5.5, u, 3.0, 0.5, ['RAMP ↑', 'LAND ON', 'THE HEART']);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshStandardMaterial({ map: heartTex(), transparent: true, roughness: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.rotation.x = -Math.PI / 2;
  m.rotation.z = theta(s) + Math.PI;
  m.position.copy(toWorld(s, u, 0.03));
  m.receiveShadow = true;
  add(m);
  let lastAir = -10, done = false, entered = false;
  const center = toWorld(s, u, 0);
  G.updaters.push(() => {
    if (done || !G.trolley.launched) return;
    const p = G.trolley.position;
    const d = Math.hypot(p.x - center.x, p.z - center.z);
    if (!G.trolley.grounded && d < 6) lastAir = G.time;
    if (d < 2.0) {
      entered = true;
      if (G.trolley.grounded && G.time - lastAir < 0.6) {
        done = true;
        G.scoring.award('SPAT ON THE HEART!', 1500, center.clone().add(new THREE.Vector3(0, 1.5, 0)), true, 'heart');
        G.commentary.say('heart_spit', true);
        G.sfx.cheer(1.5);
      }
    } else if (entered) {
      done = true;
      G.scoring.award('Heart of Midlothian', 250, center.clone().add(new THREE.Vector3(0, 1.5, 0)), true, 'heart');
      G.commentary.say('heart', true);
    }
  });
}

// =====================================================================
// 6. Fringe festival stage
// =====================================================================
export function fringeStage() {
  const s0 = 290, s1 = 300, u0 = -7.3, u1 = -2.2;
  const deckH = 1.1;
  const um = (u0 + u1) / 2;
  const dg = roadGroup((s0 + s1) / 2, um, 0);
  const deckTop = H(s0, um) + deckH;
  const bottom = H(s1, um) - 0.2;
  dg.position.y = bottom;
  const hh = deckTop - bottom;
  dg.add(F.stageModel(u1 - u0, s1 - s0, hh));
  add(dg);
  staticBox((s0 + s1) / 2, um, bottom + hh / 2, (u1 - u0) / 2, hh / 2, (s1 - s0) / 2);
  // ramp up onto the stage
  // the ramp's top edge meets the deck exactly (the deck straddles the kerb, so measure both at the ramp's centre line)
  const rampU = (u0 + u1 + 0.3) / 2;
  staticRamp(s0 - 7, s0 + 0.15, u0, u1 + 0.3, deckTop - H(s0 + 0.15, rampU) + 0.02, F.rampDeck);

  const parts: Part[] = [];
  const fopts = { points: 120, label: 'Fringe Stage' };
  // speaker stacks
  const spk = (s: number, u: number, y: number) =>
    G.destruction.add(toWorldAbs(s, u, y + 0.5, new THREE.Vector3()), q(s, Math.PI), [0.35, 0.5, 0.3], { visual: F.speakerModel(), dynamic: true, density: 150, sound: 'wood', ...fopts });
  for (const [s, u] of [[s0 + 0.6, -6.6], [s1 - 0.6, -6.6], [s1 - 0.6, -2.9]]) {
    const a = spk(s, u, deckTop + 0.01);
    parts.push(a);
    parts.push(spk(s, u, deckTop + 1.02));
  }
  // truss + banner
  const postA = G.destruction.add(toWorldAbs(s0 + 1, -2.5, deckTop + 2, new THREE.Vector3()), 0, [0.1, 2, 0.1], { visual: F.stagePostModel(), density: 800, release: 10, sound: 'metal', ...fopts });
  const postB = G.destruction.add(toWorldAbs(s1 - 1, -2.5, deckTop + 2, new THREE.Vector3()), 0, [0.1, 2, 0.1], { visual: F.stagePostModel(), density: 800, release: 10, sound: 'metal', ...fopts });
  const beam = G.destruction.add(toWorldAbs((s0 + s1) / 2, -2.5, deckTop + 4.05, new THREE.Vector3()), q((s0 + s1) / 2), [0.12, 0.12, (s1 - s0) / 2 - 0.9], {
    visual: F.lightBarModel(s1 - s0 - 1.8), density: 800, release: 30, supports: [postA, postB], sound: 'metal', ...fopts,
  });
  const bv = new THREE.Group();
  const bp = F.cloth(signTex(['TONIGHT: "OCH AYE THE NOO" — A ONE-MIME SHOW'], '#3d2a5a', '#f2c14e', 1024, 128), 7.6, 1.0, { sag: 0.05, billow: 0.05 });
  // facing the street, which is -X on this side
  bp.rotation.y = Math.PI / 2;
  bv.add(bp);
  parts.push(postA, postB, beam);
  parts.push(G.destruction.add(toWorldAbs((s0 + s1) / 2, -2.48, deckTop + 3.35, new THREE.Vector3()), q((s0 + s1) / 2), [0.03, 0.5, 3.8], {
    visual: bv, density: 100, release: 30, supports: [beam], sound: 'soft', ...fopts,
  }));
  // the star of the show
  G.crowd.tourist((s0 + s1) / 2 + 1, -4.6, 'mime', deckH + 0.05);
  // the audience (and their plastic chairs) just past the stage
  for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) {
    const s = s1 + 3 + r * 1.3, u = -6 + c * 1.3;
    G.destruction.add(toWorld(s, u, 0.47), q(s, Math.PI), [0.23, 0.47, 0.23], { visual: F.plasticChairModel([0xe63946, 0xf2efe8, 0x2f7d4f][(r + c * 2) % 3]), dynamic: true, density: 60, points: 30, label: 'Plastic Chair', sound: 'soft' });
  }
  G.crowd.tourist(s1 + 3.2, -4.7);
  G.crowd.tourist(s1 + 4.5, -3.4);
  G.crowd.tourist(s1 + 4.4, -6.0);
  aBoard(s0 - 9, -6.3, 4);
  let bonus = false;
  G.updaters.push(() => {
    if (bonus) return;
    if (parts.filter((p) => p.scored).length >= 4) {
      bonus = true;
      G.scoring.award('FRINGE BENEFIT!', 1500, toWorld((s0 + s1) / 2, um, 3), true, 'fringe');
      G.commentary.say('fringe', true);
      G.sfx.cheer(2);
    }
  });
}

// =====================================================================
// 7. Tron Kirk market
// =====================================================================
function phoneBox(s: number, u: number) {
  const red = M.red();
  const qy = q(s);
  const ctr = toWorld(s, u, 0);
  const off = (x: number, y: number, z: number) => new THREE.Vector3(-x, y, z).applyQuaternion(qy).add(ctr);
  const posts: Part[] = [];
  for (const [x, z] of [[-0.48, -0.48], [0.48, -0.48], [-0.48, 0.48], [0.48, 0.48]]) {
    posts.push(G.destruction.add(off(x, 1.25, z), qy, [0.06, 1.25, 0.06], { visual: F.phoneBoxPostModel(), density: 2000, release: 30, sound: 'metal', points: 300, label: 'Phone Box', retain: 0.85 }));
  }
  // the roof: a shallow dome over a signboard frieze
  const rv = model('phoneroof', () => {
    const p = new Parts();
    p.add(rbox(1.1, 0.25, 1.1, 0.02), red);
    p.add(rbox(1.18, 0.05, 1.18, 0.02), red, [0, 0.13, 0]);
    p.add(lathe([[0.76, 0.15], [0.72, 0.22], [0.56, 0.31], [0.3, 0.37], [0.0001, 0.39]], 4, { cap: 'none', sub: 1 }), red, null, [0, Math.PI / 4, 0]);
    return p.build();
  });
  const tel = mapMat(signTex(['TELEPHONE'], '#111', '#fff', 256, 48));
  for (let i = 0; i < 4; i++) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.15), tel);
    const a = (i * Math.PI) / 2;
    p.position.set(Math.sin(a) * 0.56, 0, Math.cos(a) * 0.56);
    p.rotation.y = a;
    rv.add(p);
  }
  G.destruction.add(off(0, 2.62, 0), qy, [0.55, 0.13, 0.55], { visual: rv, density: 400, release: 50, supports: posts, sound: 'metal' });
  // glass on three sides + a door
  for (const [x, z, ry] of [[0, 0.48, 0], [0, -0.48, 0], [0.48, 0, Math.PI / 2], [-0.48, 0, Math.PI / 2]] as [number, number, number][]) {
    const pq = qy.clone().multiply(yawQ(ry));
    G.destruction.add(off(x, 1.25, z), pq, [0.4, 1.05, 0.02], {
      mat: M.glass(), glass: true, density: 300, release: 20, fracture: [3, 5, 1], fractureLoad: 20, points: 80, label: 'Phone Box', retain: 0.92, shadow: false,
    });
    // glazing bars
    const at = off(x * 1.04, 1.25, z * 1.04);
    G.destruction.add(at, pq, [0.4, 0.9, 0.02], { visual: F.phoneBoxSideModel(), density: 500, release: 15, supports: posts, sound: 'metal' });
  }
  // the phone inside
  G.destruction.add(off(0, 1.3, 0), qy, [0.12, 0.18, 0.1], { visual: F.telephoneModel(), dynamic: true, density: 600, sound: 'metal' });
}

export function tronKirk() {
  const sA = 340, sB = 364, front = edgeR((sA + sB) / 2);
  const ground = baseH(sB) - 0.5, top = baseH(sA) - ground + 14, len = sB - sA;
  staticBox((sA + sB) / 2, front + 6, ground + top / 2, 6, top / 2, len / 2);

  const haggisStall = stall(342, 8.4, 'haggis', 'HAGGIS TO GO · £9', ['#c4161c', '#f4ecd8']);
  stall(350, -5.4, 'scarf', 'CASHMERE (ISH)', ['#1b4f9c', '#f4ecd8']);
  stall(361, 8.4, 'fudge', 'FUDGE · TABLET · REGRET', ['#2b8a3e', '#f4ecd8']);
  phoneBox(346.4, 9.6);
  barrier(346, -1.4, 0);
  barrier(346, 1.4, 0);
  barrier(347.5, 3.7, 0.3);
  // ghost tour
  G.crowd.tourist(357, -3.2, 'ghost');
  G.crowd.group(358.5, -2.4, 4, 1.2);
  let hat = false;
  G.updaters.push(() => {
    if (hat) return;
    if (haggisStall.goods.filter((p) => p.scored).length >= 3) {
      hat = true;
      G.scoring.award('HAGGIS HAT-TRICK!', 1200, toWorld(342, 8.4, 2.5), true, 'haggis');
      G.commentary.say('haggis', true);
    }
  });
}

// =====================================================================
// 8. The World's End: an old city wall across the street
// =====================================================================
export function worldsEnd(s: number) {
  // pub sign
  const ps = roadGroup(s + 3, HALF_STREET, 4.3);
  ps.rotation.y += Math.PI;
  ps.add(F.hangingSign(signTex(['THE', "WORLD'S", 'END'], '#1e1e1e', '#e8c45a', 128, 160, 'Georgia')));
  add(ps);
  // coursed rubble: every course its own height, every stone its own length, no joint over another
  const courses = [0.34, 0.27, 0.33, 0.28, 0.31, 0.25], r = rng(1513);
  const bricks: Part[] = [];
  const half = HALF_STREET - 0.05;
  // the bottom course takes up the kerbs and the camber, so everything above it lies level
  let high = -Infinity;
  for (let u = -half; u <= half; u += 0.2) high = Math.max(high, H(s, u));
  let under: number[] = [], y = high;
  courses.forEach((bh, row) => {
    const joints: number[] = [], stops = row ? [half] : [-halfRoad(s), halfRoad(s), half];
    for (let x = -half; x < half - 0.02; ) {
      const stop = stops.find((v) => v > x + 0.02)!;
      let to = x + bh * (1.15 + r() * 1.55);
      const clash = under.find((v) => Math.abs(v - to) < 0.09);
      if (clash !== undefined) to = clash + 0.13;
      if (to > stop - 0.3) to = stop;
      const w = to - x, uu = (x + to) / 2, foot = row ? y : Math.max(H(s, x + 0.03), H(s, to - 0.03)), tall = y + bh - foot;
      bricks.push(
        G.destruction.add(toWorldAbs(s, uu, foot + tall / 2 + 0.004 + row * 0.002, new THREE.Vector3()), theta(s), [w / 2 - 0.003, tall / 2, 0.15], {
          visual: F.rubbleModel(w - 0.004, tall, 0.31, Math.floor(r() * 16), row === courses.length - 1), dynamic: true, density: 330, points: 8, label: 'Wall Brick', sound: 'stone', retain: 0.94, friction: 0.8,
        }),
      );
      joints.push(to);
      x = to;
    }
    under = joints;
    y += bh;
  });
  // the bronze plaque's bolted to a stone in the middle, and goes wherever that goes
  const mid = toWorld(s, 0, 1.2);
  const held = bricks.reduce((a, b) => (b.mesh.position.distanceToSquared(mid) < a.mesh.position.distanceToSquared(mid) ? b : a));
  const plaque = F.plaqueModel(signTex(['FLODDEN WALL 1513', 'PLEASE DO NOT DRIVE INTO'], '#7a5c1e', '#f2dc98', 256, 96, 'Georgia'), 1.0, 0.38);
  plaque.position.z = -0.18;
  plaque.rotation.y = Math.PI;
  held.mesh.add(plaque);
  let bonus = false;
  G.updaters.push(() => {
    if (bonus || !G.trolley.launched) return;
    if (G.trolley.roadS > s + 2 && bricks.filter((b) => b.scored).length >= 6) {
      bonus = true;
      G.scoring.award('THROUGH THE WALL!', 1200, G.trolley.position.add(new THREE.Vector3(0, 2, 0)), true, 'wall');
      G.commentary.say('wall', true);
    }
  });
}

// =====================================================================
// 9. Canongate Tolbooth clock
// =====================================================================
export function tolbooth(s: number) {
  const front = edgeL(s); // on the left, as it really is
  const [s0, s1] = TOLBOOTH, ground = baseH(s1) - 0.5;
  staticBox((s0 + s1) / 2, -(front + 5), ground + 7, 5, 7, (s1 - s0) / 2);
  // the overhanging clock
  const cs = s, cu = -8.0;
  kicker(cs - 2.9, cu, 2.8, 0.95, ['RAMP ↑', 'CLOCK', 'THE CLOCK']);
  const yC = H(cs, cu) + 3.2;
  const bracket = G.destruction.add(toWorldAbs(cs, (cu - front) / 2, yC + 0.85, new THREE.Vector3()), theta(cs), [(front + cu) / 2, 0.06, 0.06], {
    visual: F.clockBracketModel(front + cu), density: 3000, release: 25, sound: 'metal',
  });
  const cv = LM2.tolboothClockModel();
  G.destruction.add(toWorldAbs(cs, cu, yC, new THREE.Vector3()), theta(cs), [0.65, 0.65, 0.18], {
    visual: cv, density: 700, release: 3, fracture: [2, 2, 1], fractureLoad: 140, supports: [bracket], points: 2000, label: 'Tolbooth Clock', sound: 'metal',
    onRelease: () => {
      G.commentary.say('clock', true);
      G.sfx.coin(0.5);
      G.sfx.boing();
      G.bigMoment(0.7);
    },
  });
}

// =====================================================================
// 10. Palace of Holyroodhouse: gates, finish, fountain, palace
// =====================================================================
/** A flat oval of grass with a stone edge, `a` along the street and `b` across it. */
function lawn(s: number, u: number, a: number, b: number) {
  const N = 72, R = 9, pos: number[] = [], uv: number[] = [], idx: number[] = [], P = new THREE.Vector3();
  const at = (t: number, r: number, y: number) => { const ss = s + Math.sin(t) * a * r, uu = u + Math.cos(t) * b * r; return toWorldAbs(ss, uu, H(ss, uu) + y, P); };
  for (let j = 0; j <= R; j++) for (let i = 0; i < N; i++) { const p = at((i / N) * Math.PI * 2, j / R, 0.09 - 0.05 * (j / R) ** 6); pos.push(p.x, p.y, p.z); uv.push(p.x, p.z); }
  for (let j = 0; j < R; j++) for (let i = 0; i < N; i++) { const k = (i + 1) % N, A = j * N + i, B = j * N + k, C = A + N, D = B + N; idx.push(A, C, B, B, C, D); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  if (g.getAttribute('normal').getY(N * 3) < 0) { g.setIndex(idx.reverse()); g.computeVertexNormals(); }
  const m = new THREE.Mesh(g, M.surface('turf'));
  m.receiveShadow = true;
  add(m);
  // the edging
  const e = new Parts();
  for (let i = 0; i < N; i++) {
    const A = at((i / N) * Math.PI * 2, 1.012, 0).clone(), B = at(((i + 1) / N) * Math.PI * 2, 1.012, 0).clone(), d = B.clone().sub(A);
    e.add(sbox(0.16, 0.16, d.length() + 0.01), M.stone(36, 46, 81), [(A.x + B.x) / 2, (A.y + B.y) / 2 + 0.02, (A.z + B.z) / 2], [0, Math.atan2(d.x, d.z), 0]);
  }
  const k = e.build();
  k.traverse((o: any) => (o.castShadow = false));
  add(k);
}

export const PALACE_S = 641;
export function holyrood() {
  const sG = 584;
  const stone = M.stone(36, 40, 81, 3, 1);
  // gate posts and fixed railings either side of the gates
  const posts: Part[] = [];
  for (const side of [-1, 1]) {
    const v = LM2.gatePostModel();
    posts.push(G.destruction.add(toWorld(sG, side * 3.75, 1.9), theta(sG), [0.45, 1.9, 0.45], { visual: v, density: 2400, sound: 'stone' }));
    const rg = roadGroup(sG, side * 6.1, 0);
    rg.add(LM2.sideRailingModel());
    add(rg);
    staticBox(sG, side * 6.1, baseH(sG) + 1.1, 1.95, 1.1, 0.05);
  }
  // the gates themselves: dynamic leaves on hinges
  let opened = 0;
  for (const side of [-1, 1]) {
    const v = LM2.gateLeafModel();
    const uLeaf = side * 1.66;
    const leaf = G.destruction.add(toWorld(sG, uLeaf, 1.55), theta(sG), [1.6, 1.4, 0.04], {
      visual: v, dynamic: true, density: 70, points: 1500, label: 'Palace Gates', sound: 'metal', hitLoad: 6,
      onHit: () => {
        if (++opened === 1) {
          G.commentary.say('gates', true);
          G.sfx.impact(1, 'metal');
        }
      },
    });
    leaf.body.wakeUp();
    // hinge at the post: leaf local x for u = side*3.26 is -(side*3.26 - uLeaf) = -side*1.6
    const hingeLeaf = { x: -side * 1.6, y: 0, z: 0 };
    const hingePost = { x: -side * -0.49, y: -0.35, z: 0 };
    G.physics.world.createImpulseJoint(RAPIER.JointData.revolute(hingePost, hingeLeaf, { x: 0, y: 1, z: 0 }), posts[side < 0 ? 0 : 1].body, leaf.body, true);
  }
  // finish line + banner
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(HALF_STREET * 2, 0.8), new THREE.MeshStandardMaterial({ map: checkerTex(), polygonOffset: true, polygonOffsetFactor: -2 }));
  (fl.material as THREE.MeshStandardMaterial).map!.repeat.set(4, 1);
  fl.rotation.x = -Math.PI / 2;
  fl.rotation.z = theta(FINISH_S);
  fl.position.copy(toWorld(FINISH_S, 0, 0.03));
  add(fl);
  const bg = roadGroup(FINISH_S, 0, 0);
  bg.add(F.gantryModel(-7.2, 7.2, 8.0, signTex(['FINISH · PALACE OF HOLYROODHOUSE · PLEASE WIPE YOUR FEET'], '#c4161c', '#fff', 1024, 96), { by: 7.05, bw: 13.6, bh: 1.28 }));
  add(bg);

  // fountain in the forecourt
  const fs = 614;
  const fg = roadGroup(fs, 0, 0);
  fg.add(LM2.fountainBasinModel());
  const water = new THREE.Mesh(new THREE.CircleGeometry(2.5, 8), new THREE.MeshStandardMaterial({ color: 0x26343a, roughness: 0.05, metalness: 0.2 }));
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.58;
  fg.add(water);
  const wash = (o: THREE.Object3D) => floodlight(o, 0xffc98a, 1.1, 4, baseH(fs));
  wash(fg);
  add(fg);
  lawn(fs, 0, 9.5, 6.6);
  staticBox(fs, 0, baseH(fs) + 0.35, 2.6, 0.35, 2.6);
  const tier1 = G.destruction.add(toWorld(fs, 0, 1.6), 0, [0.35, 1.0, 0.35], { shape: 'cyl', visual: wash(LM2.fountainStemModel()), pieceMat: M.stone(36, 19, 81), density: 1200, release: 25, points: 300, label: 'Fountain', sound: 'stone', fracture: [1, 3, 1], fractureLoad: 300 });
  const bowl = G.destruction.add(toWorld(fs, 0, 2.75), 0, [1.2, 0.15, 1.2], { shape: 'cyl', visual: wash(LM2.fountainBowlModel()), density: 600, release: 40, supports: [tier1], points: 300, label: 'Fountain', sound: 'stone' });
  const crownV = wash(LM2.fountainCrownModel());
  G.destruction.add(toWorld(fs, 0, 3.2), 0, [0.3, 0.25, 0.3], { shape: 'cyl', visual: crownV, density: 600, release: 20, supports: [bowl], points: 500, label: 'Fountain', sound: 'metal' });

  // the palace itself is drawn with the town (Palace.ts); this is what stops you, and what flies over it
  const ps = PALACE_S, pg = roadGroup(ps, 3.2, 0);
  hoist(pg, lionTex(), 3.2, 2, [0.05, 21.5, 30]);
  add(pg);
  staticBox(ps + 1, 3.2, baseH(ps) + 5, 24, 5, 1);
  for (const o of [-1, 1]) staticBox(ps - 3, 3.2 + o * 18.2, baseH(ps) + 5, 6.8, 5, 4.2);
}

// =====================================================================
// generic scatter of bins, posts, signs etc. along the street
// =====================================================================
export interface Furnish {
  /** Stretches kept clear. */
  shut?: [number, number][];
  only?: (s: number, side: number) => boolean;
  gulls?: boolean;
}
/** Where a lamp post stands: at the kerb if the pavement's broad, against the wall if it isn't. */
export const lampU = (s: number, side: number) => side * (edge(s, side) - halfRoad(s) > 4.4 ? halfRoad(s) + 0.95 : edge(s, side) - 0.7);

export function furnish(from: number, to: number, o: Furnish = {}) {
  const open = (s: number, side = 0, pad = 1.5) => !o.shut?.some(([a, b]) => s > a && s < b) && (o.only?.(s, side) ?? true) && (!side || !inMouth(s, side, pad));
  /** Against the wall, or not far in from the kerb. */
  const back = (s: number, side: number, d: number) => side * Math.min(edge(s, side) - d, halfRoad(s) + 3), kerb = (s: number, side: number, d = 0.35) => side * (halfRoad(s) + d);
  let k = 0;
  for (let s = from; s < to; s += 23) {
    for (const side of [-1, 1]) {
      // the nearest spot that isn't in the mouth of a street
      const at = [0, 2, -2, 4, -4, 6, -6].map((d) => s + side * 3 + d).find((q) => open(q, side, 1.2));
      if (at !== undefined) lampPost(at, lampU(at, side));
    }
  }
  for (let s = from + 2; s < to; s += 7 + Math.random() * 6) {
    const side = Math.random() < 0.5 ? -1 : 1;
    const r = Math.random();
    if (!open(s, side)) continue;
    k++;
    if (r < 0.22) {
      // a pair of bollards at the kerb
      bollard(s, kerb(s, side));
      if (open(s + 1.4, side)) bollard(s + 1.4, kerb(s + 1.4, side));
    } else if (r < 0.36) communalBin(s, back(s, side, 1));
    else if (r < 0.55) aBoard(s, back(s, side, 1.3), k);
    else if (r < 0.65) bench(s, back(s, side, 0.8));
    else if (r < 0.75) coneProp(s, (Math.random() - 0.5) * 6);
    else if (r < 0.92) G.crowd.group(s, side * (halfRoad(s) + 0.8 + Math.random() * 1.4), 1 + Math.floor(Math.random() * 3), 1.2);
    else G.crowd.tourist(s, (Math.random() - 0.5) * 6);
  }
  for (let s = from + 10; s < to; s += 34 + Math.random() * 20) if (open(s)) G.crowd.pigeons(s, (Math.random() - 0.5) * 5, 5 + Math.floor(Math.random() * 5), o.gulls);
}

export { START_S };
export { bx, cyl, cone, once, crenellate };
export { phoneBox };
