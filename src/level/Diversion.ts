import * as WE from '../city/WestEnd';
import { landAt } from '../world/Country';
import { glades } from '../world/Forest';
import { openwork } from '../art/Sight';
import { streetTree } from '../world/StreetTree';
import { OBSCURA } from '../city/Obscura';
import { HUB, HUB_PLOT, HUB_WALL } from '../city/Hub';
import * as THREE from 'three';
import { XMAS } from '../season/Season';
import { dry, dryOf } from '../season/Winter';
import { stall, Wares } from '../props/Stall';
import { floodlight } from '../season/Flood';
import { addLamp } from '../season/Lamps';
import { beam, dressTram, litBoat, wheelLights } from '../season/Rides';
import { RAPIER, Entity } from '../core/Physics';
import { G } from '../ctx';
import { buildSea } from '../art/Water';
import { AIR } from '../art/Shade';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { addStatic } from '../world/Batcher';
import { M, color, mapMat } from '../art/Materials';
import { saltireTex, chevronTex, diversionTex, signTex, checkerTex, rng } from '../art/Textures';
import { diggerModel, tramModel } from '../art/Motors';
import { car as carModel, carLength, carWidth, CarKind } from '../art/Cars';
import { ball, crease, cyl as mcyl, extrude as mExtrude, lathe, loft, model, Parts, pipe, q as mq, rbox, torus, V3 } from '../art/Model';
import * as Road from '../world/Road';
import { LONG } from '../world/StreetMap';
import { QUALITY } from '../core/Platform';
import {
  MARKS, JOIN_S, HALF_STREET, baseH, theta, toWorld, toWorldAbs, toRoad, roadGroup, right, forward, edgeL, edgeR, halfRoad, inMouth, pavement, H,
} from '../world/Road';
import type { Look } from '../world/StreetMap';
import { buildTown, rails, Reserved } from '../city/Town';
import { trafficJam } from '../city/Queue';
import { academy, gallery } from '../city/Monuments';
import { ESPLANADE, gatehouse } from '../city/Gatehouse';
import { balmoral } from '../city/Balmoral';
import type { City } from '../city/Mesher';
import { staticBox } from './Buildings';
import * as SP from './SetPieces';
import { bx, cyl, once, crenellate, staticRamp, kicker, pitch, hoist } from './SetPieces';
import { barrier, bench, bollard, lampPost, cone as coneProp, scaffold, yawQ } from '../props/Props';
import type { Part } from '../destruction/Destruction';
import { TOUR as RM_TOUR, TourInfo, Level, tourStops } from './RoyalMile';
import { skooshCan } from '../props/Pickups';
import { marchers, policeCar, policeBox, arcadeCabinet } from '../props/Homages';
import * as LM from '../art/Landmarks';
import * as LM2 from '../art/Landmarks2';
import * as F from '../art/Fixtures';
import { gardens } from './Gardens';
import { Parts as MParts } from '../art/Model';
import { battlements, cast, planar, sbox, statue as figure } from '../art/Architecture';
import { poseStand, reach, Selfie } from '../art/Humanoid';
const mbox = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

/**
 * The long course: the Royal Mile is shut, so it's down George IV Bridge and Victoria Street to the
 * Grassmarket, up King's Stables Road and Lothian Road to Princes Street, then Leith Street, Leith
 * Walk, Great Junction Street and Starbank Road, and off the slipway into the Firth of Forth.
 * Each tier opens one more stretch; the road is closed beyond the current finish.
 */

const add = <T extends THREE.Object3D>(o: T) => addStatic(o);
const q = (s: number, extra = 0) => yawQ(theta(s) + extra);
const edge = (s: number, side: number) => (side > 0 ? edgeR(s) : edgeL(s));
let LIMIT = Infinity;
/** Is s on the open part of the course? */
const on = (s: number) => s < LIMIT;

/** Run fn once when the vehicle first passes s. */
function trigger(s: number, fn: () => void) {
  let done = false;
  G.updaters.push(() => {
    if (!done && G.armed && G.trolley.roadS > s) {
      done = true;
      fn();
    }
  });
}

// =====================================================================
// helpers: blocked side streets, road-closed walls, finish lines
// =====================================================================

function finishLine(s: number, text: string) {
  const w = edgeL(s) + edgeR(s);
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.8), new THREE.MeshStandardMaterial({ map: checkerTex(), polygonOffset: true, polygonOffsetFactor: -2 }));
  (fl.material as THREE.MeshStandardMaterial).map!.repeat.set(Math.round(w / 3.6), 1);
  fl.rotation.x = -Math.PI / 2;
  fl.rotation.z = theta(s);
  fl.position.copy(toWorld(s, (edgeR(s) - edgeL(s)) / 2, 0.03));
  add(fl);
  const bg = roadGroup(s, 0, 0);
  const xa = -(edgeR(s) - 0.4), xb = edgeL(s) - 0.4;
  bg.add(F.gantryModel(xa, xb, 6.35, signTex([text], '#c4161c', '#fff', 1024, 96), { by: 5.4, bw: xb - xa - 0.8, bh: 1.28 }));
  add(bg);
}

/** End of the open course: cones, barriers and a solid "ROAD CLOSED" hoarding across the street. */
function roadClosed(s: number, next: string) {
  const el = edgeL(s), er = edgeR(s);
  const g = roadGroup(s, 0, 0);
  g.position.y = Math.min(baseH(s - 1), baseH(s + 1)) - 0.3;
  const w = el + er + 1.2;
  const board = F.hoardingModel(w, 3.4, signTex(['ROAD CLOSED', next], '#f2c14e', '#161616', 1024, 256));
  board.position.x = -(er - el) / 2;
  g.add(board);
  add(g);
  staticBox(s, (er - el) / 2, baseH(s) + 1.7, w / 2, 1.9, 0.3);
  // cones and barriers in front
  for (let u = -el + 1; u < er - 0.5; u += 1.4) coneProp(s - 6, u);
  for (let u = -4; u <= 4; u += 2.3) barrier(s - 3, u);
  // the street carries on beyond, just closed
}

// =====================================================================
// direction signs: a DIVERSION sign before each big turn, chevrons round the outside of it
// =====================================================================
/** Where each big turn leads, for the sign before it (the junction has its own). */
const TURN_SIGNS: Record<string, string> = {
  victoria: 'GRASSMARKET', bowturn: 'WEST END', westend: 'PRINCES ST', leithst: 'LEITH WALK', foot: 'NEWHAVEN', newhaven: 'THE SHORE',
};
/** Sweeping bends that show you where they're going without any chevrons. */
const PLAIN_BENDS = ['vicmid', 'bow'];

/** A yellow diversion sign on a post, facing the oncoming vehicle; it can be skittled. */
function advanceSign(s: number, u: number, dir: 1 | -1, place: string) {
  const g = model('divsign', () => {
    const p = new MParts();
    const frame = color(0x161616, 0.6);
    p.add(mbox(1.36, 1.36, 0.05), frame, [0, 0.45, 0.03]);
    p.add(mbox(0.07, 1.1, 0.07), color(0x9aa0a4, 0.6), [0, -0.6, 0.06]);
    return p.build();
  });
  // the face is its own plane (one textured draw call), on the side the traffic comes from
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), mapMat(diversionTex(dir, place)));
  face.position.set(0, 0.45, -0.001);
  face.rotation.y = Math.PI;
  g.add(face);
  G.destruction.add(toWorld(s, u, 1.15), theta(s), [0.68, 1.15, 0.08], {
    visual: g, dynamic: true, density: 60, points: 150, label: 'Diversion Sign', sound: 'metal',
  });
}

/** A chevron board on two posts along the outside of a bend, its face to the road. */
function chevron(s: number, outside: 1 | -1) {
  const g = model('chevronposts', () => {
    const p = new MParts();
    const grey = color(0x9aa0a4, 0.6);
    for (const z of [-0.9, 0.9]) p.add(mbox(0.07, 1.6, 0.07), grey, [0.04, -0.3, z]);
    p.add(mbox(0.04, 0.84, 2.44), color(0x161616, 0.6), [0.03, 0.75, 0]);
    return p.build();
  });
  // the chevrons point on along the course: turned round for the right-hand side, the texture flips too
  const face = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.8), mapMat(chevronTex(outside < 0 ? 1 : -1)));
  // built for a board on the left of the road (face towards +u, i.e. local -x), turned round for the right
  face.position.set(0, 0.75, 0);
  face.rotation.y = -Math.PI / 2;
  g.add(face);
  const e = edge(s, outside);
  G.destruction.add(toWorld(s, outside * (e - 0.45), 1.2), theta(s) + (outside > 0 ? Math.PI : 0), [0.06, 1.2, 1.22], {
    visual: g, density: 300, release: 30, points: 120, label: 'Chevron Sign', sound: 'metal', retain: 0.9,
  });
}

/** Signs round every big turn of the open course. Returns the stretches they take up, for the clutter to avoid. */
function directionSigns(): [number, number][] {
  const taken: [number, number][] = [];
  const clear = (s: number, u: number) => !G.destruction.parts.some((p) => {
    const r = toRoad(p.mesh.position.x, p.mesh.position.z);
    return Math.abs(r.s - s) < 1.8 && Math.abs(r.u - u) < 1.0;
  });
  let s0 = JOIN_S, prevLen = 0;
  for (const { len, turn, name } of LONG) {
    const start = s0;
    s0 += len;
    const before = prevLen;
    prevLen = len;
    if (Math.abs(turn) < 35 || !name) continue;
    // turning right (-) puts the outside of the bend on the left
    const outside: 1 | -1 = turn < 0 ? -1 : 1;
    const place = TURN_SIGNS[name];
    if (place) {
      const s = start - Math.min(24, Math.max(8, before - 4));
      const u = outside * (edge(s, outside) - 1.2);
      if (on(s + 2) && clear(s, u)) {
        advanceSign(s, u, turn < 0 ? 1 : -1, place);
        taken.push([s - 2.5, s + 2.5]);
      }
    }
    const n = PLAIN_BENDS.includes(name) ? 0 : Math.max(2, Math.round(len / 12));
    for (let i = 0; i < n; i++) {
      const s = start + (len * (i + 0.5)) / n;
      if (!on(s + 2)) continue;
      if (inMouth(s, outside, 1.5)) continue;
      if (!clear(s, outside * (edge(s, outside) - 0.45))) continue;
      chevron(s, outside);
      taken.push([s - 1.8, s + 1.8]);
    }
  }
  return taken;
}

// =====================================================================
// the castle (it can't sit where the Royal Mile's rock does: King's Stables Road runs under it)
// =====================================================================
// =====================================================================
// 1. The diversion at the George IV Bridge junction
// =====================================================================
function diversionJunction() {
  // yellow diversion signs pointing right
  const yellow = signTex(['DIVERSION', '→ → →'], '#f2c14e', '#161616', 256, 160);
  for (const [s, u] of [[86.6, -5.8], [104.6, -6.2], [114, -5.6]] as [number, number][]) {
    G.destruction.add(toWorld(s, u, 1.1), theta(s), [0.65, 1.0, 0.1], { visual: F.siteSign(yellow, 1.3, 0.9, 1.1, 0.35), dynamic: true, density: 60, points: 150, label: 'Diversion Sign', sound: 'metal' });
  }
  // the portaloo, occupied
  const ps = JOIN_S + 13, pu = -5.0;
  let tipped = false;
  G.destruction.add(toWorld(ps, pu, 1.16), theta(ps), [0.6, 1.15, 0.6], {
    visual: F.portalooModel(), dynamic: true, density: 55, points: 800, label: 'Portaloo', sound: 'soft',
    onHit: (p) => {
      if (tipped) return;
      tipped = true;
      G.fx.splash(p.mesh.position.clone(), 0x2a6fc9, 30);
      G.commentary.show("Somebody was IN that! The portaloo's away!", 3);
    },
  });
  trigger(JOIN_S - 22, () => G.commentary.say('diversion', true));
}

// =====================================================================
// 2. Victoria Street: painted shopfronts, Victoria Terrace and the broom shop
// =====================================================================
const VIC_NAMES = ['BIBLIOMANIA BOOKS', 'THE CHEESE CAVE', 'MOODY MAGIC CO.', 'OINK HOG ROAST', 'THE BAGPIPE LOFT', 'TARTAN TOFFEE', 'CURIOUS OWL GIFTS', 'THE HAT SHOP', 'QUILLS & QUIBBLES', 'WAND ON THE RUN', 'BUTTER, BEER & CO', 'THE RED DOOR (BLUE)', "THE UPSIDE DOON BAR", "BROOMS & GROOMS", "THE PAINTED STAIR", "MADAME TWEED"];
/** Victoria Terrace, on the outside of the bend, and the broom shop across from it. */
const TERRACE = () => [MARKS.vicmid - 1, MARKS.bow + 20] as const;
const BROOMS = () => [MARKS.vicmid + 14, MARKS.vicmid + 25] as const;

function victoriaStreet(deck: number) {
  const sA = MARKS.victoria + 34, sB = MARKS.bow + 22;
  // somebody always leans on the terrace railings
  const [tA, tB] = TERRACE();
  for (let s = tA + 4; s < tB - 3; s += 8) {
    const u = edgeR(s) + 1.0;
    G.crowd.tourist(s, u, 'tourist', deck - H(s, u));
  }
  G.crowd.pigeons((sA + sB) / 2, -(edgeL((sA + sB) / 2) - 1.6), 6);

  // the street the wizard films borrowed from: fans in robes waving wands, and influencers
  // posing for selfies (a few of them in the middle of the road, naturally)
  const people = rng(1997);
  const bs = (BROOMS()[0] + BROOMS()[1]) / 2;
  const wizards: { scored: boolean }[] = [], influencers: { scored: boolean }[] = [];
  const spot = (inRoad: boolean): [number, number] => {
    for (let k = 0; k < 20; k++) {
      const s = sA + 2 + people() * (sB - sA - 4);
      const side = people() < 0.5 ? -1 : 1;
      const u = inRoad ? side * (0.8 + people() * 2.6) : side * (halfRoad(s) + 0.7 + people() * Math.max(0.3, edge(s, side) - halfRoad(s) - 1.7));
      if (!inRoad && side < 0 && Math.abs(s - bs) < 7) continue; // leave the brooms clear
      return [s, u];
    }
    return [sA + 10, 5.6];
  };
  const SELF: Selfie[] = ['stick', 'arm', 'film', 'vee', 'scroll'];
  for (let i = 0; i < 10; i++) {
    const [s, u] = spot(i < 2);
    wizards.push(G.crowd.tourist(s, u, 'wizard', 0, 'Wizard Fan', 150));
  }
  for (let i = 0; i < 8; i++) {
    const [s, u] = spot(i < 3);
    const t = G.crowd.tourist(s, u, 'influencer', 0, 'Influencer', 150, SELF[i % 5]);
    // the ones in the road pose with their backs to the shops, phone towards the traffic
    if (Math.abs(u) < 4) {
      const f = forward(s).multiplyScalar(-1);
      t.faceYaw = Math.atan2(-f.z, f.x) + (people() - 0.5) * 0.6;
    }
    influencers.push(t);
  }
  const wandsDown = once(() => {
    G.scoring.award('WANDS DOWN!', 1000, G.trolley.position.add(new THREE.Vector3(0, 2.5, 0)), true, 'wizards');
    G.commentary.show("Five wizards down! Somebody owl the council.", 3.5);
  });
  const viral = once(() => {
    G.scoring.award('GONE VIRAL!', 1000, G.trolley.position.add(new THREE.Vector3(0, 2.5, 0)), true, 'influencers');
    G.commentary.show("Five influencers flattened! That's going viral for all the wrong reasons.", 3.5);
  });
  G.updaters.push(() => {
    if (wizards.filter((w) => w.scored).length >= 5) wandsDown();
    if (influencers.filter((w) => w.scored).length >= 5) viral();
  });

  // the broom shop, with a rack of besoms on the pavement
  let swept = 0;
  const award = once(() => {
    G.scoring.award('BROOM BROOM!', 1200, toWorld(bs, -5, 2.5), true, 'brooms');
    G.commentary.show('Brooms everywhere! Hamish has always wanted tae fly.', 3);
  });
  const rack = pitch(roadGroup(bs - 0.3, -(edgeL(bs) - 0.78), 0), bs - 0.3, -(edgeL(bs) - 0.78), 8.6);
  rack.rotation.y += Math.PI;
  rack.rotation.x *= -1;
  rack.add(F.broomRackModel(8.6));
  add(rack);
  for (let i = 0; i < 7; i++) {
    const s = bs - 4.2 + i * 1.3;
    G.destruction.add(toWorld(s, -(edgeL(s) - 0.9), 1.05), theta(s), [0.08, 1.0, 0.08], {
      shape: 'cyl', visual: F.besomModel(), release: 8, hitLoad: 8, retain: 0.99, density: 120, points: 120, label: 'Broomstick', sound: 'wood',
      onHit: (p) => {
        if (!(p as any).swept) {
          (p as any).swept = true;
          if (++swept >= 4) award();
        }
      },
    });
  }
}

// =====================================================================
// 3. The Grassmarket: engines on, beer garden, the Covenanters' Memorial
// =====================================================================
function grassmarket() {
  // engine-start gantry over the street
  const es = Road.ENGINE_S;
  const g = roadGroup(es, 0, 0);
  // over the street and its pavements, not right across the square
  const el = edgeL(es) - 0.5, er = Math.min(edgeR(es) - 0.5, HALF_STREET + 1);
  g.add(F.gantryModel(-er, el, 6, signTex(['ENGINES ON · IT\'S UPHILL FROM HERE'], '#1b4f9c', '#fff', 1024, 96), { by: 6.95, bw: 14, bh: 1.3, board: true }));
  add(g);
  for (const u of [-el, er]) staticBox(es, u, baseH(es) + 3, 0.15, 3, 0.15);
  trigger(MARKS.grassmarket - 4, () => G.commentary.say('grassmarket', true));

  // beer garden on the wide south pavement: picnic benches, pints, drinkers
  const bgA = MARKS.grassmarket + 22;
  let spilt = 0;
  const round = once(() => {
    G.scoring.award("ROUND'S ON YOU!", 1500, toWorld(bgA + 10, -8, 2), true, 'pints');
    G.commentary.say('pints', true);
  });
  const glass = new THREE.MeshStandardMaterial({ color: 0xc98a20, roughness: 0.1, transparent: true, opacity: 0.8 });
  const head = color(0xf6f0dc, 0.9);
  for (let i = 0; i < 4; i++) {
    const s = bgA + i * 6;
    const u = -(edgeL(s) - 2.6);
    const table = G.destruction.add(toWorld(s, u, 0.4), theta(s), [0.95, 0.38, 1.0], {
      visual: benchTableModel(), dynamic: true, density: 90, points: 150, label: 'Picnic Bench', sound: 'wood', retain: 0.85,
    });
    void table;
    for (let k = 0; k < 4; k++) {
      G.destruction.add(toWorld(s - 0.7 + k * 0.45, u + (k % 2 ? 0.2 : -0.2), 0.88), 0, [0.05, 0.1, 0.05], {
        shape: 'cyl', visual: F.pintModel(glass, head), dynamic: true, density: 400, points: 60, label: 'Pint', glass: true, sound: 'glass',
        onHit: (p) => {
          if (!(p as any).spilt) {
            (p as any).spilt = true;
            G.fx.splash(p.mesh.position.clone(), 0xc98a20, 10);
            if (++spilt >= 6) round();
          }
        },
      });
    }
    G.crowd.tourist(s + 1.2, u - 1.3, 'tourist', 0, 'Drinker Spilled', 150);
  }

  // the Covenanters' Memorial: a round of setts behind railings, a saltire in stone, at the east end of the square
  const cs = MARKS.grassmarket + 14, cu = 12;
  const cg = roadGroup(cs, cu, 0);
  cg.add(F.memorialGroundModel(1.95));
  add(cg);
  const rails: Part[] = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const p = toWorld(cs + Math.cos(a) * 1.8, cu + Math.sin(a) * 1.8, 0.5);
    rails.push(G.destruction.add(p, 0, [0.03, 0.5, 0.03], { shape: 'cyl', visual: F.spearRailModel(), density: 3000, release: 6, points: 60, label: 'Memorial Railing', sound: 'metal', retain: 0.92 }));
  }
  const say = once(() => G.commentary.say('covenanters', true));
  G.destruction.add(toWorld(cs, cu, 0.55), theta(cs), [0.35, 0.45, 0.35], {
    visual: F.memorialStoneModel(), pieceMat: M.granite(0xa79c8c), density: 2400, release: 20, points: 1200, label: 'Covenanters Memorial', sound: 'stone', fracture: [2, 2, 2], fractureLoad: 120,
    onHit: () => say(),
  });
  void rails;
  grassmarketSquare();
}

// ---------------------------------------------------------------- the Grassmarket's square
/** Where the square is full width (the north building line splays out to it either side). */
const SQ = () => [MARKS.grassmarket + 10, MARKS.westport - 10] as const;

/**
 * A café bench table: a slatted top with a bench fixed either side, and a parasol through the middle
 * if `canopy` is given. One piece (one body, one draw call) where a table and chairs would be five.
 * Origin at mid-height of the table; it runs along local z.
 */
function benchTableModel(canopy?: number) {
  return model(`benchtable_${canopy ?? 'bare'}`, () => {
    const p = new MParts();
    const wood = color(0x8a5a32, 0.7), frame = color(0x2b2b2b, 0.7);
    for (let k = 0; k < 5; k++) p.add(mbox(0.19, 0.045, 1.9), wood, [-0.4 + k * 0.2, 0.355, 0]);
    for (const x of [-0.72, 0.72]) {
      for (const k of [-1, 1]) p.add(mbox(0.15, 0.045, 1.9), wood, [x + k * 0.08, -0.03, 0]);
    }
    // A-frames at each end, braced
    for (const z of [-0.75, 0.75]) {
      p.add(mbox(1.7, 0.06, 0.07), frame, [0, -0.08, z]);
      for (const sx of [-1, 1]) p.add(mbox(0.07, 0.86, 0.07), frame, [sx * 0.3, -0.02, z], [0, 0, sx * 0.42]);
    }
    p.add(mbox(0.06, 0.06, 1.5), frame, [0, -0.2, 0]);
    if (canopy !== undefined) {
      const cloth = color(canopy, 0.7), pole = color(0xd8cdb4, 0.7);
      p.add(mcyl(0.022, 0.022, 2.1, 6), pole, [0, 1.25, 0]);
      p.add(lathe([[1.45, 0], [1.05, 0.2], [0.0001, 0.48]], mq(12, 8), { cap: 'none' }), cloth, [0, 1.95, 0]);
      p.add(mcyl(1.45, 1.45, 0.15, mq(12, 8), true), cloth, [0, 1.88, 0]);
      p.add(ball(0.05, 6), pole, [0, 2.45, 0]);
    }
    return p.build();
  });
}

const PARASOLS = [0xa8232e, 0x1d5c3a, 0xf1e6c8, 0x1b3d6e];

function grassmarketSquare() {
  const g0 = MARKS.grassmarket;
  const [a, b] = SQ();

  // where the road ends and the square begins: a line of bollards along the kerb, with gaps
  // a trolley will fit through
  for (let s = a - 6; s < b + 6; s += 4.6) bollard(s, halfRoad(s) + 0.65);
  for (const s of [g0 + 20, g0 + 37, g0 + 60, g0 + 80]) lampPost(s, 8.2);
  bench(g0 + 26, 8.4);
  bench(g0 + 70, 8.4);

  // the big trees the square's known for
  ([[30.5, 9.8, 10.6, 1], [48.6, 9.0, 11.4, 0], [65.5, 10.6, 11.8, 1], [75.5, 9.6, 10.2, 2], [87, 10.4, 11.2, 1]] as const).forEach(([s, u, h, k], i) => {
    if (!XMAS || i !== 4) streetTree(g0 + s, u, h, k, i); // (the big fir goes up where the last one stands)
  });

  // the market: a row of stalls down the middle of the square
  stall(g0 + 38, 10.6, 'fudge', 'GRASSMARKET FUDGE', ['#8e2c48', '#f4ecd8']);
  stall(g0 + 45, 10.6, 'haggis', 'HAGGIS TO TAKE AWAY', ['#1d5c3a', '#f4ecd8']);
  stall(g0 + 52, 10.6, 'scarf', 'CASHMERE (ISH)', ['#1b4f9c', '#f4ecd8']);
  stall(g0 + 58.5, 10.6, 'fudge', 'MACAROON BARS', ['#c46a1a', '#f4ecd8']);
  for (const [s, u] of [[41.5, 9.1], [48.6, 12.4], [55.2, 9.0]]) G.crowd.tourist(g0 + s, u);

  // café terraces out front of the pubs on the north side: bench tables, parasols and diners
  let smashed = 0;
  const trashed = once(() => {
    G.scoring.award('TERRACE TRASHED!', 2000, G.trolley.position.add(new THREE.Vector3(0, 2.5, 0)), true, 'terrace');
    G.commentary.say('terrace', true);
  });
  const r = rng(808);
  const terrace = (sFrom: number, n: number, rows: number[], canopy: number) => {
    rows.forEach((u, row) => {
      for (let i = 0; i < n; i++) {
        const s = sFrom + i * 3.4 + (r() - 0.5) * 0.3;
        const hit = { done: false };
        G.destruction.add(toWorld(s, u, 0.38), q(s), [0.95, 0.38, 1.0], {
          visual: benchTableModel((i + row) % 2 ? canopy : undefined), dynamic: true, density: 90, points: 200,
          label: 'Café Table', sound: 'wood', retain: 0.88,
          onHit: () => {
            if (hit.done) return;
            hit.done = true;
            if (++smashed >= 10) trashed();
          },
        });
        // diners stand about in the gaps between the tables
        if (r() < 0.5 && i < n - 1) G.crowd.tourist(s + 1.7, u + (r() - 0.5) * 0.6, 'tourist', 0, 'Diner Disturbed', 150);
      }
    });
  };
  terrace(g0 + 21, 5, [13.0, 15.7, 18.4], PARASOLS[0]);
  terrace(g0 + 40.5, 6, [15.7, 18.4], PARASOLS[1]);
  terrace(g0 + 63.5, 5, [15.7, 18.4], PARASOLS[2]);
}

// =====================================================================
// 4. King's Stables Road: parked cars and a traffic warden
// =====================================================================
function car(s: number, u: number, kind: CarKind, tint: number, seed: number) {
  // parked on the left, so facing the way we're going (one or two facing the other way, tut tut)
  const v = new THREE.Group(), m = carModel(kind, tint, seed), H = kind === 'van' ? 1.1 : 0.8;
  m.position.y = -H;
  if (seed % 5 === 3) m.rotation.y = Math.PI;
  v.add(m);
  if (seed % 3 === 0) {
    // a parking ticket on the windscreen, naturally
    const ticket = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.17, 0.12), color(0xf2c14e, 0.8)), at: Record<CarKind, [number, number, number]> = { hatch: [0.62, 1.16, 0.34], suv: [0.72, 1.36, 0.34], van: [1.6, 1.62, 0.4], taxi: [0.86, 1.34, 0.34] };
    ticket.position.set(...at[kind]);
    ticket.rotation.z = kind === 'taxi' ? 0.45 : 0.9;
    m.add(ticket);
  }
  let honked = false;
  G.destruction.add(toWorld(s, u, H), theta(s) - Math.PI / 2, [carLength(kind) / 2 - 0.03, H, carWidth(kind) / 2 - 0.02], {
    visual: v, dynamic: true, density: kind === 'van' ? 90 : 115, points: 400, label: kind === 'taxi' ? 'Black Cab' : kind === 'van' ? 'White Van' : 'Parked Car', sound: 'metal', restitution: 0.25, friction: 0.9,
    onHit: () => {
      if (honked) return;
      honked = true;
      G.sfx.engineStart('buggy');
      G.commentary.maybe('cars', 0.6);
    },
  });
}

function kingsStables() {
  const lot: [CarKind, number][] = [['hatch', 0x8e1220], ['suv', 0x24272b], ['van', 0xe9eae8], ['hatch', 0xb9bdc0], ['taxi', 0x0b0c0e], ['hatch', 0x1b3d73], ['suv', 0x7d858a], ['hatch', 0x15181b], ['hatch', 0xd9dbd8], ['suv', 0x1f3a2c]];
  let i = 0;
  for (let s = MARKS.ksr + 8; s < MARKS.lothianbend - 6 && on(s + 3); s += 9 + (i % 3) * 3) {
    if (i % 4 !== 3) car(s, -(halfRoad(s) - 1.05), ...lot[(i * 3) % lot.length], i);
    i++;
  }
  // the warden, ticketing the lot
  const ws = MARKS.ksrbend + 16;
  if (on(ws)) {
    const w = G.crowd.tourist(ws, -(edgeL(ws) - 1.4), 'warden', 0, 'Traffic Warden', 2500);
    const say = once(() => G.commentary.say('warden', true));
    const orig = w.onForce?.bind(w);
    w.onForce = (f: number, o: any) => {
      orig?.(f, o);
      if (o?.kind === 'trolley' && w.scored) say();
    };
  }
}

// =====================================================================
// 5. The West End: the Caledonian Hotel
// =====================================================================
function caledonian() {
  const s = MARKS.westend - 9;
  if (!on(s)) return;
  G.crowd.tourist(s, -(edgeL(s) - 1.4), 'doorman', 0, 'Hotel Doorman', 500);
  trigger(MARKS.lothian + 26, () => G.commentary.say('caley', true));
}

// =====================================================================
// The West End: two kirks and a kirkyard
// =====================================================================
function westEnd(city: City) {
  const J = WE.ST_JOHN, C = WE.ST_CUTHBERT, m = Road.MARKS;
  city.floodlit(0xffd09a, 1.5, 11, J.y, () => WE.stJohns(city));
  city.floodlit(0xffbf82, 1.5, 11, C.y, () => SP.clocks(WE.stCuthberts(city)));
  const s = m.lothianbend - 6, at = toWorld(s, edgeR(s) + 3.4, 0), g = Math.max(landAt(at.x, at.z), baseH(s) - 0.5);
  city.floodlit(0xffd9a8, 0.95, 5, g, () => WE.watchTower(city, at.x, at.z, g, Road.theta(s)));
  const off = (x: number, z: number, b: { x: number; z: number; W: number; D: number }, e: number) => Math.abs(x - b.x) > b.D / 2 + e || Math.abs(z - b.z) > b.W / 2 + e + 3;
  WE.kirkyard(city, [60, -224], [106, -186], (x, z) => off(x, z, J, 4.4) && off(x, z, C, 2.6) && Math.hypot(x - at.x, z - at.z) > 4);
  for (const [b, h] of [[J, 12], [C, 12]] as const) {
    solid(b.x, b.y + h / 2, b.z, b.D / 2 + 0.4, h / 2, b.W / 2 + 0.6);
    // keep the trees off them, and out of the way of the view from the road
    for (let z = -b.W / 2 - 5; z <= b.W / 2 + 4; z += 6) glades.push({ x: b.x, z: b.z + z, r: b.D / 2 + 4 });
  }
  solid(J.x, J.y + 11, J.z - J.W / 2 - 1.5, 3.3, 11, 3.3);
  solid(at.x, g + 4, at.z, 2.5, 4, 2.5);
  glades.push({ x: at.x, z: at.z, r: 7 }, { x: 80, z: -224, r: 9 }, { x: 68, z: -226, r: 8 }, { x: 96, z: -222, r: 8 }, { x: 62, z: -222, r: 6 });
}
/** Something square with the map that you'd bounce off. */
function solid(x: number, y: number, z: number, hx: number, hy: number, hz: number) {
  const b = G.physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z));
  G.physics.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setFriction(0.05).setRestitution(0.25), b);
}

// =====================================================================
// 6. Princes Street: gardens, tram, Christmas market, big wheel, Scott Monument
// =====================================================================
function scottMonument(s: number, u: number) {
  if (!on(s - 40)) return;
  const g = roadGroup(s, u, 0);
  g.position.y = baseH(s) - 0.4;
  g.add(LM.scottMonumentModel());
  openwork.push({ x: g.position.x, z: g.position.z, r: 11 });
  // it stands on a terrace built out over the valley
  const t = new MParts();
  t.add(sbox(18.4, 10, 18.4), M.surface('ashlar', { uv: 8 }), [0, -4.85, 0]);
  t.add(sbox(18.9, 0.3, 18.9), M.stone(34, 44), [0, 0.02, 0]);
  t.build(g);
  floodlight(g, 0xffd9b0, 0.85, 26);
  add(g);
  trigger(s - 30, () => G.commentary.say('scott'));
}

/** The tram: it comes the other way down Princes Street, slowly, inevitably. */
function tram() {
  const sStart = MARKS.eastend - 34, sGo = MARKS.princes + 60, sStop = MARKS.princes + 4;
  if (!on(sStart)) return;
  const u = 2.4;
  const world = G.physics.world;
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -100, 0));
  const ent: Entity & { scored: boolean } = {
    kind: 'tram',
    mass: 40000,
    scored: false,
    onForce: (_f, other) => {
      if (other?.kind === 'trolley' && !ent.scored) {
        ent.scored = true;
        G.scoring.award('TRAM-BOOZLED!', 3000, G.trolley.position.add(new THREE.Vector3(0, 2.5, 0)), true, 'tram');
        G.commentary.say('tram', true);
        G.sfx.impact(1, 'metal');
        G.bigMoment(1);
      }
    },
  };
  const LEN = 9.6, N = 3, GAP = 0.5;
  const vis = dry(() => tramModel(N, LEN, GAP));
  for (let i = 0; i < N; i++) {
    const z = (i - (N - 1) / 2) * (LEN + GAP);
    const col = world.createCollider(
      RAPIER.ColliderDesc.cuboid(1.33, 1.6, LEN / 2).setTranslation(0, 1.8, z).setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(3000),
      body,
    );
    G.physics.register(col, ent);
  }
  // where it's going
  for (const sgn of [-1, 1]) {
    const dest = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.28), mapMat(signTex(['NEWHAVEN'], '#111', '#ffb000', 256, 48)));
    dest.position.set(0, 2.86, sgn * ((N * (LEN + GAP)) / 2 + 0.4));
    dest.rotation.x = -sgn * 0.42;
    if (sgn < 0) dest.rotation.y = Math.PI;
    dest.rotation.order = 'YXZ';
    vis.add(dest);
  }
  if (XMAS) dressTram(vis, N, LEN, GAP);
  vis.traverse((o: any) => o.isMesh && (o.castShadow = true));
  vis.visible = false;
  G.scene.add(vis);
  let s = sStart;
  let moving = false;
  G.updaters.push((dt) => {
    if (!moving) {
      if (G.armed && G.trolley.roadS > sGo) {
        moving = true;
        vis.visible = true;
        G.sfx.whoosh();
      } else return;
    }
    if (s > sStop) s -= dt * 6.5;
    const p = toWorld(s, u, 0);
    const yaw = theta(s) + Math.PI;
    const qq = yawQ(yaw);
    body.setNextKinematicTranslation({ x: p.x, y: p.y, z: p.z });
    body.setNextKinematicRotation({ x: qq.x, y: qq.y, z: qq.z, w: qq.w });
    vis.position.copy(p);
    vis.quaternion.copy(qq);
  });
}

/** The Christmas market on the gardens pavement, and the big wheel that breaks loose. */
function christmasMarket() {
  const mA = MARKS.princes + 268; // on the garden pavement, just past the galleries
  if (!on(mA)) return;
  const kinds: [Wares, string, [string, string]][] = [
    ['wine', 'GLÜHWEIN', ['#8e1c1c', '#f4ecd8']],
    ['hat', 'WOOLLY HATS', ['#1d5c3a', '#f4ecd8']],
    ['haggis', 'HAGGIS BRATWURST', ['#c4161c', '#f2c14e']],
    ['churro', 'CHURROS', ['#f2c14e', '#8e1c1c']],
    ['bauble', 'BAUBLES', ['#1b4f9c', '#f4ecd8']],
  ];
  kinds.forEach(([k, name, stripe], i) => {
    const s = mA + i * 6.3;
    stall(s, edgeR(s) - 2.6, k, name, stripe);
  });
  trigger(mA - 8, () => G.commentary.say('market'));
  for (let i = 0; i < 5; i++) G.crowd.group(mA + 3 + i * 6.3, edgeR(mA) - 4.7, 2, 1.0);

  // the big wheel: a fixed part held up by two A-frames; knock a leg out and away it rolls
  const ws = mA + 43, wu = edgeR(ws) - 2.2;
  const R = 8.5;
  const rv = new THREE.Group(), turning = dry(() => LM2.bigWheelModel(R));
  const cabins = dry(() => LM2.wheelCabins(R));
  turning.add(cabins.group);
  rv.add(turning);
  if (XMAS) {
    turning.add(wheelLights(R));
    addLamp(toWorld(ws, wu - 1, R * 0.7), 0xff9a8a, 3, 20);
  }
  // cylinder axis (local Y) points across the street
  const axis = right(ws);
  const qw = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
  const legs: Part[] = [];
  for (const d of [-1, 1]) {
    for (const lean of [-1, 1]) {
      const p = toWorld(ws + lean * 2.6, wu + d * 0.95, R / 2 + 0.6);
      const qq = q(ws).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), lean * 0.3));
      legs.push(G.destruction.add(p, qq, [0.12, R / 2 + 0.7, 0.12], { visual: F.wheelLegModel(R + 1.4), density: 2500, release: 10, points: 300, label: 'Big Wheel Leg', sound: 'metal', retain: 0.9 }));
    }
  }
  const wheel = G.destruction.add(toWorld(ws, wu, R + 0.9), qw, [R, 0.5, R], {
    shape: 'cyl', visual: rv, density: 30, release: 9999, points: 4000, label: 'Big Wheel', sound: 'metal', supports: legs, restitution: 0.2, friction: 1.0,
    onRelease: (p) => {
      const f = forward(ws);
      const v = 9;
      p.body.setLinvel({ x: f.x * v, y: 0, z: f.z * v }, true);
      const w = right(ws).multiplyScalar(-v / R);
      p.body.setAngvel({ x: w.x, y: w.y, z: w.z }, true);
      p.body.setAngularDamping(0.05);
      G.commentary.say('wheel', true);
      G.bigMoment(1);
    },
  });
  // it goes round, gently, until somebody knocks its legs out
  G.updaters.push((dt) => {
    if (wheel.state === 'gone') return;
    if (wheel.state === 'fixed') turning.rotation.y += dt * 0.16;
    cabins.update(dt, wheel.state === 'fixed' ? 0 : 1);
  });
  // a ticket booth in front, easy to clip
  G.destruction.add(toWorld(ws - 6, wu - 1.6, 1.2), theta(ws), [0.7, 1.2, 0.7], {
    visual: F.ticketBoothModel(), pieceMat: M.red(), boards: [color(0xb0161c, 0.7), color(0xe8e4da, 0.7)], density: 150, release: 20, fracture: [2, 2, 2], fractureLoad: 60, points: 300, label: 'Ticket Booth', sound: 'wood',
    onHit: () => G.destruction.releaseAll(legs.slice(0, 2), 0.2),
  });
}

// =====================================================================
// 7. The East End: the Balmoral and its clock
// =====================================================================
function hotel(city: City) {
  const s0 = MARKS.princes + 365.5, s1 = MARKS.princes + 407;
  city.floodlit(0xffd0a0, 1.6, 14, baseH(s0), () => {
    const h = balmoral(city, s0, s1, 12.4), up = new THREE.Vector3();
    for (const d of h.dials) {
      const c = new THREE.Mesh(new THREE.CircleGeometry(d.r, 40), LM2.clock());
      c.position.copy(d.pos);
      c.lookAt(up.copy(d.pos).add(d.dir));
      addStatic(c);
    }
    const g = new THREE.Group();
    g.position.copy(h.mast);
    hoist(g, saltireTex(), 2.6, 1.6, [0.05, -0.75, 0], -0.5);
  });
}
function balmoralTrigger() {
  const s = MARKS.princes + 381;
  if (on(s - 20)) trigger(s - 22, () => G.commentary.say('balmoral'));
}

// =====================================================================
// 8. Leith Street: the "Walnut Whip"
// =====================================================================
function walnutWhip() {
  const s = MARKS.leithst + 34;
  if (!on(s)) return;
  const g = roadGroup(s, -(edgeL(s) + 21.5), 0);
  g.position.y = baseH(s) - 0.6;
  g.add(LM2.walnutWhipModel());
  floodlight(g, 0xffcf96, 0.9, 30, 24);
  add(g);
  trigger(s - 20, () => G.commentary.say('walnut'));
}

// =====================================================================
// 9. Leith Walk: match day
// =====================================================================
/** Where the derby squabble fills the road (the big jump lands you in it). */
const DERBY_AT = 130;

/**
 * Match day on Leith Walk: Hearts fans squaring up to Hibs fans across the whole street. Knock
 * them over; the side with more fans still standing at full time wins.
 */
function derby() {
  const s0 = MARKS.leithwalk + DERBY_AT;
  if (!on(s0 + 30)) return;
  const el = document.getElementById('derby')!;
  el.style.display = 'none';
  el.classList.remove('ft');
  const teams = { hearts: [] as { scored: boolean }[], hibs: [] as { scored: boolean }[] };
  const r = rng(1874);
  const squad = (team: 'hearts' | 'hibs', sA: number, facing: number) => {
    for (let row = 0; row < 4; row++) {
      for (let k = 0; k < 4; k++) {
        const s = sA + row * 1.8 + (r() - 0.5) * 0.7;
        const u = -6.9 + k * 4.6 + (r() - 0.5) * 1.4;
        const t = G.crowd.tourist(s, u, team, 0, team === 'hearts' ? 'Hearts Fan' : 'Hibs Fan', 150);
        const f = forward(s).multiplyScalar(facing);
        t.faceYaw = Math.atan2(-f.z, f.x) + (r() - 0.5) * 0.5;
        teams[team].push(t);
      }
    }
  };
  squad('hearts', s0, 1); // uphill, facing down the Walk
  squad('hibs', s0 + 11, -1); // downhill, facing back up
  const n = teams.hearts.length;
  // a flag for each end
  for (const [team, s, u, bg, fg, txt] of [
    ['hearts', s0 - 1, -8.2, '#7a1f3d', '#ffffff', 'JAMBOS'],
    ['hibs', s0 + 16, 8.2, '#0b6b3a', '#ffffff', 'HIBEES'],
  ] as const) {
    void team;
    const g = roadGroup(s, u, 0);
    g.add(cyl(0.03, 0.03, 3.3, M.steel(), 0, 1.65, 0, 8));
    hoist(g, signTex([txt], bg, fg, 256, 160), 1.6, 1.0, [0, 2.75, 0], -Math.PI / 2);
    add(g);
  }

  const down = (team: 'hearts' | 'hibs') => teams[team].filter((t) => t.scored).length;
  let shown = false;
  let ftAt = -1;
  trigger(s0 - 45, () => {
    G.commentary.show("It's derby day on Leith Walk! Hearts and Hibs are squaring up in the middle of the road!", 4);
    shown = true;
  });
  G.updaters.push(() => {
    if (!shown) return;
    if (ftAt < 0) {
      el.style.display = 'block';
      el.innerHTML = `<small>LEITH WALK DERBY · KNOCKED OVER</small>HEARTS ${down('hearts')} &nbsp;–&nbsp; ${down('hibs')} HIBS`;
      if (G.trolley.roadS > s0 + 34 || (G.trolley.ejected && G.trolley.roadS > s0 - 5 && !G.trolley.runner)) {
        // full time: whoever has more fans still on their feet wins
        ftAt = G.time;
        const hs = n - down('hearts'), bs = n - down('hibs');
        const knocked = down('hearts') + down('hibs');
        let verdict: string, line: string;
        if (hs === bs) {
          verdict = hs === 0 ? 'EVERYBODY DOWN!' : 'SCORE DRAW!';
          line = hs === 0 ? "Both sets of fans flattened. The polis are calling it a draw." : `${hs} apiece still standing. A score draw. Nobody's happy. Typical derby.`;
        } else if (hs > bs) {
          verdict = 'HEARTS WIN!';
          line = `Full time on Leith Walk: ${hs} Hearts fans still standing to ${bs} Hibs. The Jambos take the derby!`;
        } else {
          verdict = 'HIBS WIN!';
          line = `Full time on Leith Walk: ${bs} Hibs fans still standing to ${hs} Hearts. Sunshine on Leith!`;
        }
        el.classList.add('ft');
        el.innerHTML = `<small>FULL TIME · STILL STANDING</small>HEARTS ${hs} &nbsp;–&nbsp; ${bs} HIBS<br/>${verdict}`;
        G.commentary.show(line, 5);
        G.sfx.cheer(2.5);
        if (knocked > 0) G.scoring.award('DERBY DAY!', Math.min(1500, 75 * knocked), G.trolley.position.add(new THREE.Vector3(0, 2.5, 0)), true, 'derby');
      }
    } else if (G.time - ftAt > 5.5) {
      el.style.display = 'none';
      shown = false;
    }
  });
}

/**
 * A proper football: twelve black pentagons and white hexagons, cut from a geodesic sphere (each
 * face goes black if it's near one of the icosahedron's twelve corners), stitched with dark seams.
 */
function footballModel(big: boolean) {
  return model(`football|${big}`, () => dry(() => {
    const r = big ? 1.0 : 0.16;
    const geo = new THREE.IcosahedronGeometry(r, big ? 4 : 3).toNonIndexed();
    const pos = geo.getAttribute('position');
    const corners = new THREE.IcosahedronGeometry(1, 0).toNonIndexed().getAttribute('position');
    const dirs: THREE.Vector3[] = [];
    for (let i = 0; i < corners.count; i++) {
      const d = new THREE.Vector3().fromBufferAttribute(corners, i).normalize();
      if (!dirs.some((e) => e.distanceTo(d) < 1e-3)) dirs.push(d);
    }
    const black: number[] = [], white: number[] = [];
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 0; i < pos.count; i += 3) {
      a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1); c.fromBufferAttribute(pos, i + 2);
      const m = a.clone().add(b).add(c).normalize();
      const near = Math.max(...dirs.map((d) => d.dot(m)));
      const tri = [a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z];
      (near > 0.948 ? black : white).push(...tri); // a pentagon's angular radius is about 18.6 degrees
    }
    const mk = (arr: number[]) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
      // smooth normals: it's a ball
      const n = new Float32Array(arr.length);
      for (let i = 0; i < arr.length; i += 3) {
        const l = Math.hypot(arr[i], arr[i + 1], arr[i + 2]);
        n[i] = arr[i] / l; n[i + 1] = arr[i + 1] / l; n[i + 2] = arr[i + 2] / l;
      }
      g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
      return g;
    };
    const p = new Parts();
    p.add(mk(black), color(0x121212, 0.45));
    p.add(mk(white), color(0xf4f4f0, 0.4));
    return p.build();
  }));
}

/** A football (or a fan zone's giant inflatable one): light and bouncy, it flies. */
function football(s: number, u: number, big = false) {
  const r = big ? 1.0 : 0.16;
  return G.destruction.add(toWorld(s, u, r + 0.02), Math.random() * 6, [r, r, r], {
    shape: 'ball', visual: footballModel(big), dynamic: true, density: big ? 3 : 60, restitution: big ? 0.85 : 0.75, friction: 0.5,
    points: big ? 300 : 25, label: big ? 'Giant Inflatable Ball' : 'Football', sound: 'soft', hitLoad: big ? 6 : 15,
  });
}

/** Cyclists in the green lane down the left of Leith Walk (which is painted on with the rest of the road's lines: see Shade.ts). */
function cycleLane(sA: number, sB: number, crowdAt: number) {
  const hw = halfRoad(sA + 40), uIn = -(hw - 1.75), uOut = -hw;
  // commuters: they set off when they see the trolley coming, and keep going
  const r = rng(1902);
  for (let s = sA + 6; s < sB - 30 && on(s); s += 22 + r() * 14) {
    const t = G.crowd.tourist(s, (uIn + uOut) / 2, 'cyclist', 0, 'Cyclist', 250);
    t.cycle((uIn + uOut) / 2, 4.5 + r() * 2, s < crowdAt ? crowdAt - 8 : sB - 6);
  }
}

/** Bunting across the street, lamp post to lamp post, in both sets of colours. */
function bunting(s: number) {
  const L = -edgeL(s) + 0.6, R = edgeR(s) - 0.6;
  const p = new Parts();
  const y0 = 5.6, sag = 0.9, n = 22;
  const at = (k: number): [number, number, number] => {
    const u = L + (R - L) * k;
    const y = y0 - sag * 4 * k * (1 - k);
    return [-u, y, 0];
  };
  p.add(pipe(Array.from({ length: 9 }, (_, i) => at(i / 8)), 0.012, { seg: 4, curve: true }), color(0x222222, 0.6));
  const cols = [0x7a1f3d, 0xf2f2ee, 0x0b6b3a, 0xf2f2ee];
  for (let i = 1; i < n; i++) {
    const [x, y] = at(i / n);
    p.add(mExtrude([[-0.16, 0], [0.16, 0], [0, -0.38]], 0.01), new THREE.MeshStandardMaterial({ color: cols[i % 4], roughness: 0.8, side: THREE.DoubleSide }), [x, y, 0], [0, Math.PI / 2, 0]);
  }
  const g = roadGroup(s, 0, 0);
  g.position.y = baseH(s);
  p.build(g);
  add(g);
}

/**
 * Leith Walk on derby day. Fans line both pavements on the way to the game, stewards have coned
 * off half the road (cones fly; nothing here is a wall), a sack of footballs has burst across the
 * street and the fan zone's giant inflatables are loose. A ramp launches you over the last of the
 * cones into the middle of the squabble; beyond it the police are in, and the pie stalls.
 */
function matchDay() {
  const w0 = MARKS.leithwalk, sD = w0 + DERBY_AT, sEnd = MARKS.foot - 20;
  if (!on(w0 + 10)) return;
  trigger(w0 - 10, () => G.commentary.say('matchday', true));
  const r = rng(1875);
  for (let s = w0 + 8; s < sEnd && on(s); s += 26) bunting(s);
  cycleLane(w0 + 4, MARKS.foot - 10, sD);

  // fans walking down to the game, Hearts on the left pavement and Hibs on the right
  const lining = (sA: number, sB: number, gap: number) => {
    for (let s = sA; s < sB && on(s); s += gap / Math.max(0.5, QUALITY.crowd)) {
      for (const side of [-1, 1] as const) {
        if (r() < 0.25) continue;
        const team = side < 0 ? 'hearts' : 'hibs';
        const u = side * ((side < 0 ? edgeL(s) : edgeR(s)) - 1.3 - r() * 1.2);
        G.crowd.tourist(s + (r() - 0.5) * 2, u, team, 0, team === 'hearts' ? 'Hearts Fan' : 'Hibs Fan', 150);
      }
    }
  };
  lining(w0 + 14, sD - 22, 6);
  lining(sD + 26, sEnd - 6, 8);

  // stewards' cone chicanes, alternating sides: they scatter, they don't stop you
  const taper = (s: number, side: number, n = 8) => {
    for (let k = 0; k < n; k++) coneProp(s + k * 1.3, side * (6.2 - k * 0.75));
  };
  taper(w0 + 26, -1);
  taper(w0 + 48, 1);
  taper(w0 + 70, -1);
  for (const [s, side] of [[w0 + 33, -1], [w0 + 55, 1], [w0 + 77, -1]] as const) {
    G.crowd.tourist(s, side * 4.2, 'warden', 0, 'Steward', 300);
  }
  // a sack of footballs, burst across the road, and the fan zone's giant inflatables
  for (let k = 0; k < 10; k++) football(w0 + 60 + r() * 14, (r() - 0.5) * 9);
  football(w0 + 92, -3.2, true);
  football(w0 + 97, 3.4, true);

  // the big jump: a ramp of crates and planks over the last cones and into the derby
  const lip = sD - 14;
  for (let k = 0; k < 7; k++) coneProp(lip - 13 + k * 0.6, -2.6 + (k % 2) * 0.4);
  for (let k = 0; k < 7; k++) coneProp(lip - 13 + k * 0.6, 2.6 - (k % 2) * 0.4);
  kicker(lip, 0, 6.5, 1.75, ['JUMP', 'THE', 'DERBY'], 1.9);
  for (let k = 0; k < 9; k++) coneProp(lip + 2 + k * 0.9, (k % 3 - 1) * 1.1);

  // after the final whistle: the polis, the pie stalls, a slalom of cones to the Foot of the Walk
  policeCar(sD + 32, -(edgeL(sD + 32) - 1.6), 0.1);
  stall(sD + 60, -(edgeL(sD + 60) - 2.4), 'scarf', 'HALF & HALF SCARVES £10', ['#7a1f3d', '#0b6b3a']);
  stall(sD + 72, edgeR(sD + 72) - 2.4, 'pie', 'PIES & BOVRIL', ['#c4161c', '#f4ecd8']);
  for (let s = sD + 40, k = 0; s < sEnd - 20 && on(s); s += 3.6, k++) coneProp(s, (k % 2 ? 1 : -1) * 1.6);
  for (let k = 0; k < 6; k++) football(sD + 90 + r() * 10, (r() - 0.5) * 8);
  // and one for the highlights reel, just before the statue
  kicker(sEnd - 14, 3.2, 3.2, 0.7, ['HIGHLIGHTS', 'REEL'], 0.95);
}

// =====================================================================
// 10. Foot of the Walk: Queen Victoria
// =====================================================================
function queenVictoria(s: number, u: number) {
  if (!on(s)) return;
  const bronze = M.bronze();
  const plinthH = 2.6;
  // the Queen in her robes of state: a full gown, a mantle off the shoulders with a train, orb and sceptre
  const fig = model('victoria', () => {
    const out = new THREE.Group(), H = 2.6, k = H / 1.75, foot = -H / 2, orb: V3 = [0, 0, 0], hand: V3 = [0, 0, 0];
    const her = figure(cast(bronze, H - 0.16, { sex: 'f', hairStyle: 'bun', legs: 'trousers', top: 'long', build: 1.2 }), (r) => {
      poseStand(r, 1);
      reach(r, false, [0.42, 0.1, -0.36], [-0.2, -1, -0.7]);
      reach(r, true, [0.46, 0.13, 0.16], [-0.3, -0.8, 0.8]);
      r.head.rotation.set(0, 0.1, -0.05);
      // where that's put her hands
      r.root.updateMatrixWorld(true);
      const palm = (el: THREE.Object3D, o: V3) => new THREE.Vector3(0, -0.345 * r.height / 1.75, 0).applyMatrix4(el.matrixWorld).toArray(o);
      palm(r.elbowL, orb);
      palm(r.elbowR, hand);
    });
    her.position.y = foot;
    out.add(her);
    const p = new Parts(), ang = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
    // folds that deepen towards the hem, never quite evenly spaced
    const drape = (n: number, amp: number, ph: number) => (a: number, v: number) => 1 + amp * (1 - v) ** 0.7 * (Math.sin(a * n + 1.3 * Math.sin(a * 3 + ph) + ph) + 0.35 * Math.sin(a * (n * 2 + 1) + v * 3));
    p.add(loft([
      { t: 0, w: 0.44, d: [0.4, 0.5] }, { t: 0.05, w: 0.445, d: [0.4, 0.5] }, { t: 0.3, w: 0.38, d: [0.33, 0.4] }, { t: 0.62, w: 0.3, d: [0.25, 0.3] },
      { t: 0.86, w: 0.235, d: [0.19, 0.22] }, { t: 1.0, w: 0.18, d: [0.15, 0.15] }, { t: 1.08, w: 0.155, d: [0.135, 0.12] },
    ], { seg: mq(110, 40), sub: 3, cap: ['flat', 'none'], mod: drape(17, 0.055, 0.4) }), bronze, [0, foot, 0], null, k);
    // the pointed front of the bodice, and a belt of lace over it
    p.add(loft([{ t: 1.03, w: 0.165, d: [0.15, 0.13] }, { t: 1.06, w: 0.172, d: [0.156, 0.135] }, { t: 1.09, w: 0.163, d: [0.146, 0.128] }], { seg: mq(40, 16), sub: 1, cap: 'none' }), bronze, [0, foot, 0], null, k);
    // the mantle: open down the front, gathered at the shoulders, its train down over the back of the plinth
    const open = (a: number) => Math.max(0, 1 - ang(a, 0) / 0.95) ** 1.5;
    const m0 = drape(13, 0.07, 2.1);
    p.add(loft([
      { t: 0.015, w: 0.52, d: [0.42, 0.72], x: -0.07 }, { t: 0.1, w: 0.5, d: [0.4, 0.64], x: -0.07 }, { t: 0.5, w: 0.4, d: [0.3, 0.42], x: -0.05 }, { t: 0.95, w: 0.3, d: [0.22, 0.25], x: -0.035 },
      { t: 1.25, w: 0.262, d: [0.17, 0.18], x: -0.025 }, { t: 1.4, w: 0.215, d: [0.125, 0.145], x: -0.02 }, { t: 1.47, w: 0.12, d: [0.08, 0.1], x: -0.02 },
    ], { seg: mq(110, 40), sub: 3, cap: 'none', mod: (a, v) => m0(a, v) * (1 - open(a) * 0.62) }), bronze, [0, foot, 0], null, k);
    // ermine round the collar
    p.add(loft([{ t: 1.36, w: 0.235, d: [0.15, 0.165], x: -0.02 }, { t: 1.4, w: 0.225, d: [0.145, 0.16], x: -0.02 }, { t: 1.46, w: 0.15, d: [0.1, 0.12], x: -0.02 }, { t: 1.48, w: 0.105, d: [0.07, 0.09], x: -0.02 }], { seg: mq(60, 24), sub: 2, cap: 'none', mod: (a, v) => 1 + 0.03 * Math.sin(a * 23 + v * 6) }), bronze, [0, foot, 0], null, k);
    her.updateMatrixWorld(true);
    const top = new THREE.Box3().setFromObject(her).max.y;
    // the wee crown, with its arches, on a veil that falls behind
    p.add(loft([{ t: -0.62, w: 0.17, d: [0.02, 0.06], x: -0.2 }, { t: -0.3, w: 0.145, d: [0.02, 0.07], x: -0.15 }, { t: -0.1, w: 0.125, d: [0.06, 0.09], x: -0.05 }, { t: 0.02, w: 0.075, d: [0.08, 0.06], x: 0 }], { seg: mq(40, 16), sub: 2, cap: 'round', mod: drape(9, 0.06, 1) }), bronze, [0.0, top, 0]);
    p.add(lathe([[0.066, 0], [0.076, 0.012], [0.076, 0.035], [0.07, 0.045]], mq(24, 12), { cap: 'none' }), bronze, [0.0, top + 0.01, 0]);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 4, c = Math.cos(a) * 0.07, z = Math.sin(a) * 0.07;
      p.add(pipe([[c, 0.04, z], [c * 0.9, 0.1, z * 0.9], [0, 0.115, 0], [-c * 0.9, 0.1, -z * 0.9], [-c, 0.04, -z]], 0.009, { curve: true, seg: mq(6, 4) }), bronze, [0, top, 0]);
    }
    p.add(ball(0.02, 8), bronze, [0, top + 0.135, 0]);
    // the orb in her left hand and the sceptre in her right, wherever those have got to
    orb[1] += foot + 0.115;
    hand[1] += foot;
    p.add(ball(0.095, mq(18, 10)), bronze, orb);
    p.add(torus(0.096, 0.01, mq(24, 12), 6), bronze, orb, [Math.PI / 2, 0, 0]);
    p.add(rbox(0.018, 0.12, 0.018, 0.005), bronze, [orb[0], orb[1] + 0.15, orb[2]]);
    p.add(rbox(0.018, 0.018, 0.075, 0.005), bronze, [orb[0], orb[1] + 0.165, orb[2]]);
    p.add(mcyl(0.017, 0.021, 1.35, 8), bronze, [hand[0], hand[1] + 0.25, hand[2]]);
    for (const [y, r] of [[-0.42, 0.034], [0.3, 0.03], [0.9, 0.032]] as const) p.add(ball(r, 8, 0.6), bronze, [hand[0], hand[1] + y, hand[2]]);
    p.add(ball(0.05, 10, 1.15), bronze, [hand[0], hand[1] + 0.96, hand[2]]);
    p.add(rbox(0.016, 0.08, 0.016, 0.004), bronze, [hand[0], hand[1] + 1.05, hand[2]]);
    p.add(rbox(0.016, 0.016, 0.055, 0.004), bronze, [hand[0], hand[1] + 1.055, hand[2]]);
    p.build(out);
    return out;
  });
  const statue = G.destruction.add(toWorld(s, u, plinthH + 1.3), theta(s), [0.6, 1.3, 0.6], {
    visual: fig, density: 1100, release: 9999, points: 2500, label: 'Queen Victoria', sound: 'metal',
  });
  const pg = roadGroup(s, u, 0);
  pg.add(F.plinthModel(1.7, plinthH, 0xa89a94));
  const plaque = F.plaqueModel(signTex(['VICTORIA R.I.', '1819 – 1901', 'not amused'], '#7a5c1e', '#f2dc98', 256, 160, 'Georgia'), 1.06, 0.66);
  plaque.position.set(0.8, 1.32, 0);
  plaque.rotation.y = Math.PI / 2;
  pg.add(plaque);
  // the island she stands on: a ring of kerbs, paved inside
  const isle = new Parts(), R = 2.15;
  isle.add(lathe([[R - 0.16, 0.1], [R - 0.03, 0.1], [R, 0.07], [R + 0.02, -0.3]], mq(40, 20), { cap: 'none' }), M.surface('kerb'));
  const top = new THREE.CircleGeometry(R - 0.14, mq(40, 20));
  const tuv = top.getAttribute('uv') as THREE.BufferAttribute, tp = top.getAttribute('position');
  for (let i = 0; i < tuv.count; i++) tuv.setXY(i, tp.getX(i), tp.getY(i));
  isle.add(top, M.surface('paving'), [0, 0.09, 0], [-Math.PI / 2, 0, 0]);
  isle.build(pg);
  add(pg);
  const topple = once(() => {
    const dir = right(s).multiplyScalar(-Math.sign(u)).add(forward(s).multiplyScalar(0.6)).normalize();
    statue.opts.onRelease = (p) => {
      const k = p.mass * 3;
      p.body.applyImpulse({ x: dir.x * k, y: p.mass * 1.5, z: dir.z * k }, true);
      p.body.applyTorqueImpulse({ x: dir.z * p.mass * 2, y: 0, z: -dir.x * p.mass * 2 }, true);
    };
    G.destruction.releaseAll([statue], 0);
    G.scoring.award('WE ARE NOT AMUSED!', 2000, toWorld(s, u, 4), true, 'victoria');
    G.commentary.say('victoria', true);
    G.sfx.impact(1, 'metal');
    G.bigMoment(0.6);
  });
  G.destruction.add(toWorld(s, u, plinthH / 2), theta(s), [0.85, plinthH / 2, 0.85], {
    visual: new THREE.Group(), density: 2600, hitLoad: 0.02, sound: 'stone',
    onHit: (_p, _l, other) => {
      if (other?.kind === 'trolley' || other?.kind === 'rider') topple();
    },
  });
}

// =====================================================================
// 11. Newhaven and Starbank: the lighthouse, the sea wall, the slipway, the Forth
// =====================================================================
function shore() {
  const lh = Road.SEA_S0 + 12;
  // the harbour pier and its wee lighthouse
  const pg = roadGroup(lh, 22, 0);
  pg.position.y = Road.SEA_Y;
  pg.add(LM2.lighthouseModel());
  floodlight(pg, 0xffe0b0, 1.3, 9);
  add(pg);
  if (XMAS) {
    beam(pg.localToWorld(new THREE.Vector3(0, 14.8, 0).setX(-2)));
    // the fleet's in, and dressed overall
    for (const [ds, u, yaw, i] of [[27, 9, 0.4, 0], [45, 14, -0.1, 1], [62, 8, 0.15, 2], [83, 13, -0.35, 4]]) litBoat(Road.SEA_S0 + ds, edgeR(Road.SEA_S0 + ds) + u, theta(Road.SEA_S0 + ds) + yaw, i);
  }
  trigger(lh - 30, () => G.commentary.say('lighthouse', true));

  // the sea wall along Starbank: low enough to hop, and it hides the drop to the water
  const sA = Road.SEA_S0, sB = MARKS.end + 0.5;
  const body = G.physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  const ribbon: [THREE.Vector3, number][] = [];
  for (let s = sA; s < sB; s += 2) {
    const s2 = Math.min(sB, s + 2);
    const A = toWorld(s, edgeR(s) + 0.25, 0), B = toWorld(s2, edgeR(s2) + 0.25, 0);
    const d = B.clone().sub(A).setY(0);
    const len = d.length();
    const yaw = Math.atan2(d.x, d.z);
    const c = A.clone().add(B).multiplyScalar(0.5);
    const top = (A.y + B.y) / 2 + 0.55;
    // coursed stone up to a run of rounded copes
    const cope = 0.15, m = new THREE.Group();
    if (!ribbon.length) ribbon.push([A, A.y + 0.55 - cope]);
    ribbon.push([B, B.y + 0.55 - cope]);
    const top_ = F.copingModel(len + 0.02, 0.66, cope, 0x9a9184, 2, 1);
    top_.position.y = -cope;
    m.add(top_);
    m.position.set(c.x, top, c.z);
    m.rotation.y = yaw;
    add(m);
    const qq = yawQ(yaw);
    G.physics.world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.25, 0.4, len / 2 + 0.03).setTranslation(c.x, top - 0.4, c.z).setRotation({ x: qq.x, y: qq.y, z: qq.z, w: qq.w }).setFriction(0.1),
      body,
    );
  }
  // the face of it, all in one: towards the road, and down into the sea
  for (const side of [-1, 1]) {
    const pos: number[] = [], uv: number[] = [], col: number[] = [], ix: number[] = [];
    // on the sea's side: black with weed as far as the tide comes, green above that, then damp, then stone
    const tide: [number, number, number, number][] = [[-0.1, 0.10, 0.12, 0.08], [0.32, 0.13, 0.16, 0.09], [0.5, 0.36, 0.40, 0.24], [0.95, 0.62, 0.62, 0.52], [1.5, 0.92, 0.92, 0.9]];
    const rows = side > 0 ? tide.length + 2 : 2, cols = side > 0 ? 5 : 1;
    let run = 0, n = 0;
    ribbon.forEach(([p, top], i) => {
      const at = (j: number) => ribbon[Math.max(0, Math.min(ribbon.length - 1, j))][0], a = at(i - 1), b = at(i + 1), l = Math.hypot(b.x - a.x, b.z - a.z), nx = (-(b.z - a.z) / l) * 0.25 * side, nz = ((b.x - a.x) / l) * 0.25 * side;
      const last = i ? ribbon[i - 1] : null, from = run;
      if (last) run += Math.hypot(p.x - last[0].x, p.z - last[0].z);
      for (let c = last ? 1 : cols; c <= cols; c++) {
        const t = c / cols, x = last ? last[0].x + (p.x - last[0].x) * t : p.x, z = last ? last[0].z + (p.z - last[0].z) * t : p.z, up = last ? last[1] + (top - last[1]) * t : top, r = from + (run - from) * t;
        const ragged = 0.16 * Math.sin(r * 1.7) + 0.13 * Math.sin(r * 4.3 + 1) + 0.1 * Math.sin(r * 9.1 + 2);
        const put = (y: number, k: number[]) => { pos.push(x + nx, y, z + nz); uv.push(r, y); col.push(...k); };
        put(side > 0 ? Road.SEA_Y - 3.5 : up - 1.2, side > 0 ? tide[0].slice(1) : [1, 1, 1]);
        if (side > 0) for (const [h, ...k] of tide) put(Road.SEA_Y + h + ragged * Math.min(1, h * 1.6), k);
        put(up, [1, 1, 1]);
        if (n++) for (let j = 0; j < rows - 1; j++) {
          const q = (n - 1) * rows + j, o = q - rows;
          ix.push(...(side > 0 ? [o, o + 1, q, q, o + 1, q + 1] : [o, q, o + 1, q, q + 1, o + 1]));
        }
      }
    });
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)).setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(ix);
    geo.computeVertexNormals();
    // whichever way round the road runs, out is out
    const nn = geo.getAttribute('normal'), r = right(sA);
    if ((nn.getX(0) * r.x + nn.getZ(0) * r.z) * side < 0) { geo.setIndex(ix.map((_, i) => ix[i - (i % 3) + [0, 2, 1][i % 3]])); geo.computeVertexNormals(); }
    const m = new THREE.Mesh(geo, M.surface('ashlar', { vertexColors: true }));
    m.castShadow = m.receiveShadow = true;
    add(new THREE.Group().add(m));
  }
  for (let s = sA + 6; s < sB - 10; s += 22) G.crowd.pigeons(s, edgeR(s) - 1.0, 6, true);
  for (let s = sA + 12; s < sB - 14; s += 26) bench(s, edgeR(s) - 1.0);

  // golden hour on Starbank: influencers lined up along the sea wall with the Forth behind them,
  // and a few braver ones out in the road for the better angle
  const posers: { scored: boolean }[] = [];
  const pr = rng(1432);
  for (let i = 0, s = sA + 3; s < sB - 12; i++, s += 6.5 + pr() * 3) {
    const inRoad = i % 5 === 3;
    const u = inRoad ? 0.6 + pr() * 2.6 : edgeR(s) - 1.1 - pr() * 0.5;
    if (!inRoad && posers.length && Math.abs(((s - sA - 12) % 26) - 0) < 1.6) continue; // not on a bench
    const how = (['stick', 'pose', 'arm', 'vee', 'scroll'] as const)[i % 5], t = G.crowd.tourist(s, u, 'influencer', 0, 'Influencer', 150, how);
    // backs to the sea, phones out towards the road (and whatever's coming down it)
    const f = right(s).multiplyScalar(how === 'scroll' ? 0.4 : -1).addScaledVector(forward(s), how === 'pose' ? 2.2 : (pr() - 0.5) * 0.8);
    t.faceYaw = Math.atan2(-f.z, f.x);
    posers.push(t);
    if (how === 'pose') {
      // and a friend to take the picture
      const o = G.crowd.tourist(s + 2.4, u - 0.35, 'influencer', 0, 'Influencer', 150, 'film'), b = forward(s).multiplyScalar(-1).addScaledVector(right(s), 0.12);
      o.faceYaw = Math.atan2(-b.z, b.x);
      posers.push(o);
    }
  }
  const sunset = once(() => {
    G.scoring.award('SUNSET FILTER!', 1200, G.trolley.position.add(new THREE.Vector3(0, 2.5, 0)), true, 'influencers');
    G.commentary.show("Five sunset selfies ruined! #nofilter #nobrakes", 3.5);
  });
  G.updaters.push(() => {
    if (posers.filter((p) => p.scored).length >= 5) sunset();
  });
  trigger(sA - 25, () => G.commentary.show("Golden hour on Starbank Road. Every influencer in Leith is out for the sunset. Oh no.", 3.5));

  // the slipway: a full-width ramp at the very end, straight into the Forth
  const sEnd = MARKS.end - 1.5, hw = halfRoad(sEnd);
  staticRamp(sEnd - 6.5, sEnd, -hw - 0.6, hw + 0.6, 1.25, F.slipwayModel);
  for (const u of [-hw - 0.85, hw + 0.85]) {
    const g = roadGroup(sEnd - 0.3, u, 0);
    g.add(F.mooringModel());
    add(g);
  }
  const sg = roadGroup(sEnd - 10, -(hw + 1.4), 0);
  sg.add(F.siteSign(signTex(['SLIPWAY', 'NO VEHICLES', '(SERIOUSLY)'], '#f4f1e6', '#c4161c', 256, 192), 1.3, 0.98, 0, 1.75));
  add(sg);
  for (let u = -4; u <= 4; u += 2.3) barrier(sEnd - 12, u);
  // a harbour wall on the left of the slipway
  for (let s = Road.WALL_S1 - 1; s < MARKS.end - 0.5; s += 4) {
    const g = roadGroup(s + 2, -(edgeL(s) + 0.6), 0);
    const hw = new THREE.Mesh(sbox(1.2, 3.1, 4.1), M.surface('ashlar', { uv: 3.2 }));
    hw.position.y = 0.75;
    const cope = F.copingModel(4.1, 1.36, 0.2, 0x9a9184, 3);
    cope.position.y = 2.3;
    g.add(hw, cope);
    add(g);
    staticBox(s + 2, -(edgeL(s) + 0.6), baseH(s) + 0.9, 0.6, 1.6, 2.05);
  }
  endOfRoad();
  // banner over the end of the road
  const bg = roadGroup(sEnd - 4, 0, 0);
  bg.add(F.gantryModel(-6.6, 6.6, 9.1, signTex(['THE FIRTH OF FORTH · END OF THE ROAD · MIND THE GAP'], '#14284a', '#fff', 1024, 96), { by: 8.15, bw: 12.4, bh: 1.28 }));
  add(bg);
}

/** What holds the end of the road up out of the sea, the boulders heaped against it, and the Forth Bridge away in the distance. */
function endOfRoad() {
  const s = MARKS.end + 0.42, l = edgeL(MARKS.end) + 1.3, r = edgeR(MARKS.end) + 0.5, y = baseH(MARKS.end), deep = Road.SEA_Y - 3.5, g = roadGroup(s, 0, 0), p = new MParts();
  g.position.y = 0;
  const wall = M.surface('ashlar', { uv: 3.2 }), cope = M.surface('dressed', { uv: 1.6 }), iron = color(0x3a2a20, 0.8, 0.3), wood = M.surface('timber', { uv: 1.2 }), weed = color(0x23261a, 0.75);
  p.add(sbox(l + r, y + 0.02 - deep, 0.7), wall, [(l - r) / 2, (y + 0.02 + deep) / 2, 0.1]);
  p.add(sbox(l + r + 0.04, 1.1, 0.76), weed, [(l - r) / 2, Road.SEA_Y + 0.1, 0.1]);
  for (let x = -r, i = 0; x < l - 0.1; i++) {
    const w = Math.min(l - x, 1.3 + 0.4 * Math.abs(Math.sin(i * 2.1)));
    p.add(sbox(w - 0.02, 0.3, 0.95, 1), cope, [x + w / 2, y - 0.08, 0.1]);
    x += w;
  }
  for (let x = -r + 1.2; x < l; x += 3.1) p.add(sbox(0.28, y - Road.SEA_Y + 0.6, 0.26, 1), wood, [x, (y + Road.SEA_Y) / 2 - 0.4, 0.55]);
  for (let x = -r + 2.7; x < l; x += 3.1) p.add(torus(0.16, 0.025, 12, 5), iron, [x, y - 1.1, 0.5], [0.25, 0, 0]);
  p.build(g);
  add(g);

  // boulders tipped against the foot of the wall and the corner of the bluff
  const rr = rng(1914), at: [number, number, number][] = [];
  for (let k = Road.SEA_S0 + 22; k < MARKS.end; k += 0.55) at.push([k + rr() * 0.8, edgeR(k) + 0.8 + rr() ** 1.5 * 3.4, 0.3 + rr() ** 1.8 * 0.95]);
  for (let k = 0; k < 26; k++) at.push([MARKS.end + 1.4 + rr() * 5, -(l + 1.5 - rr() * 5.5), 0.45 + rr() * 0.75]);
  const rock = M.surface('dressed', { uv: 1.3, vertexColors: true }), shape = [0, 1, 2, 3, 4, 5].map((k) => {
    const b = new THREE.IcosahedronGeometry(1, mq(5, 3)), v = b.getAttribute('position');
    for (let i = 0; i < v.count; i++) {
      // knock flats off a ball until it's a block
      let d = 1;
      for (let q = 0; q < 11; q++) {
        const a = Math.sin(q * 12.9 + k * 7.7) * 3.1, e = Math.sin(q * 4.1 + k * 3.3), c = Math.sqrt(1 - e * e), t = v.getX(i) * Math.cos(a) * c + v.getY(i) * e + v.getZ(i) * Math.sin(a) * c, f = 0.5 + 0.3 * Math.abs(Math.sin(q * 8.3 + k));
        if (t * d > f) d = f / t;
      }
      // pitted and chipped, and split along the bed here and there
      const X = v.getX(i) * d, Y = v.getY(i) * d, Z = v.getZ(i) * d, w = (h: number) => Math.sin(X * h + 1.3 * Math.sin(Y * h * 0.8 + k)) * Math.sin(Y * h * 1.1 + 1.1 * Math.sin(Z * h * 0.9)) * Math.sin(Z * h + 1.2 * Math.sin(X * h * 0.7 + 2));
      const bed = Math.abs(((Y * 1.9 + 0.12 * Math.sin(X * 3 + k) + k * 0.37) % 1 + 1) % 1 - 0.5), g = 1 + 0.075 * w(3.1) + 0.045 * w(7.3) + 0.02 * w(15) - 0.05 * Math.max(0, 1 - bed * 14);
      v.setXYZ(i, X * g * 1.3, Y * g * 0.95, Z * g);
    }
    return crease(b, 38);
  });
  for (let n = 0; n < at.length; n += 40) {
    const bits = at.slice(n, n + 40).map(([k, u, size]) => {
      const a = rr() * 6.28, b = shape[Math.floor(rr() * 6)].clone(), w = toWorld(k, u, 0), tone = 0.3 + rr() * 0.34, warm = rr() * 0.12;
      b.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(w.x, Road.SEA_Y - 0.25 + rr() * 0.55 - (u - edgeR(k) - 1) * 0.12, w.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rr() - 0.5, a, rr() - 0.5)), new THREE.Vector3(size, size, size)));
      const v = b.getAttribute('position'), c = new Float32Array(v.count * 3);
      for (let i = 0; i < v.count; i++) {
        // dry on top, olive with weed below that, black at the water
        const y = v.getY(i) - Road.SEA_Y + 0.08 * Math.sin(v.getX(i) * 5) * Math.sin(v.getZ(i) * 5.7), dry = Math.min(1, Math.max(0, (y - 0.42) / 0.22)), weed = Math.min(1, Math.max(0, (y - 0.08) / 0.2)), m = tone * (0.24 + 0.24 * weed + 0.52 * dry);
        c.set([m * (0.78 + 0.22 * dry + warm * dry), m * (0.94 + 0.02 * dry), m * (0.5 + 0.38 * dry - warm * dry * 0.5)], i * 3);
      }
      b.setAttribute('color', new THREE.BufferAttribute(c, 3));
      return planar(b, 1);
    });
    const m = new THREE.Mesh(mergeGeometries(bits.map((b) => (b.index ? b.toNonIndexed() : b)))!, rock);
    m.castShadow = m.receiveShadow = true;
    add(new THREE.Group().add(m));
  }

  // three red cantilevers, eight miles up the Firth
  const e = toWorld(MARKS.end, 0, 0), h = theta(MARKS.end) + 0.2, D = 640, cz = e.z + Math.cos(h) * D, cx = e.x + Math.sin(h) * D, bridge = new THREE.Group(), parts: THREE.BufferGeometry[] = [];
  const bar = (x0: number, y0: number, x1: number, y1: number, w: number, z = 0, to = parts) => to.push(new THREE.BoxGeometry(Math.hypot(x1 - x0, y1 - y0) + w * 0.6, w, w).rotateZ(Math.atan2(y1 - y0, x1 - x0)).translate((x0 + x1) / 2, (y0 + y1) / 2, z));
  bar(-330, 14, 262, 14, 1.4);
  for (const q of [-1, 1]) bar(q * 164, 11.8, q * (q < 0 ? 330 : 262), 11.8, 0.6);
  for (const c of [-116, 0, 116]) {
    for (const q of [-9, 9]) bar(c + q, -2, c + q * 0.8, 33, 1.7);
    bar(c - 8, 33, c + 8, 33, 1.3);
    bar(c - 8, 2, c + 8, 32, 0.8);
    bar(c + 8, 2, c - 8, 32, 0.8);
    for (const q of [-1, 1]) {
      const T = (t: number): [number, number] => [c + q * (8 + 41 * t), 33 - 16 * t ** 0.9], B = (t: number): [number, number] => [c + q * (9 + 40 * t), 1 + 11 * t ** 0.55];
      for (let k = 0; k < 5; k++) {
        bar(...T(k / 5), ...T((k + 1) / 5), 1.2);
        bar(...B(k / 5), ...B((k + 1) / 5), 1.6);
        bar(...B(k / 5), ...T((k + 1) / 5), 0.7);
        bar(...T(k / 5), ...B((k + 1) / 5), 0.7);
      }
    }
  }
  // the stone legs of the approaches, striding ashore either side
  const legs: THREE.BufferGeometry[] = [], behind: THREE.BufferGeometry[] = [], cables: THREE.BufferGeometry[] = [], shore: THREE.BufferGeometry[] = [];
  for (const q of [-1, 1]) for (let x = 170; x < (q < 0 ? 326 : 280); x += 16.5) legs.push(new THREE.CylinderGeometry(1.5, 2.2, 15.5, 4, 1).rotateY(Math.PI / 4).translate(q * x, 5.4, 0));
  for (const c of [-116, 0, 116]) for (const q of [-9, 9]) legs.push(new THREE.CylinderGeometry(3.2, 3.8, 3.6, 8).translate(c + q, -0.2, 0));
  // and the two road bridges beyond it: the suspension bridge, then the three masts of the new one
  bar(-330, 14.5, 330, 14.5, 1.0, 120, behind);
  for (const c of [-150, 150]) for (const q of [-1.6, 1.6]) bar(c + q, -2, c + q * 0.6, 46, 1.0, 120, behind);
  for (let k = 0; k < 40; k++) {
    const y = (x: number) => (Math.abs(x) < 150 ? 17 + 29 * (x / 150) ** 2 : 46 - 32 * (Math.abs(x) - 150) / 120), a = -270 + k * 13.5;
    bar(a, y(a), a + 13.5, y(a + 13.5), 0.55, 120, behind);
    if (k % 2) bar(a, 14, a, y(a), 0.22, 120, behind);
  }
  bar(-460, 15, 420, 15, 1.0, 200, behind);
  for (const c of [-195, 0, 195]) {
    bar(c, -2, c, 62, 1.8, 200, behind);
    const fan = new THREE.Shape([[-90, 15], [0, 60], [90, 15]].map(([x, y]) => new THREE.Vector2(c + x, y)));
    cables.push(new THREE.ShapeGeometry(fan).translate(0, 0, 200));
  }
  // the low wooded shores they stand on
  for (const q of [-1, 1]) {
    const pos: number[] = [], idx: number[] = [], n = 150;
    for (let k = 0; k <= n; k++) {
      const x = (q < 0 ? 206 : 196) + k * 5, up = Math.min(1, k / 13) ** 0.7;
      const y = up * (9 + 5 * Math.sin(k * 0.07 + q) + 3 * Math.sin(k * 0.19) + 1.1 * Math.abs(Math.sin(k * 1.3)) + 0.9 * Math.abs(Math.sin(k * 2.9 + 1)));
      pos.push(q * x, -2, -6, q * x, y, -6);
      if (k < n) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    shore.push(g);
  }
  const dir = new THREE.Vector2(cx - e.x, cz - e.z).normalize(), air = AIR.haze.clone().lerp(AIR.glow, Math.max(0, dir.dot(AIR.dir)) ** AIR.power);
  const far = (list: THREE.BufferGeometry[], day: number, dusk: number, haze: number, o: THREE.MeshBasicMaterialParameters = {}) => {
    const m = new THREE.Mesh(mergeGeometries(list)!, new THREE.MeshBasicMaterial({ color: new THREE.Color(XMAS ? dusk : day).lerp(air, haze), fog: false, side: THREE.DoubleSide, ...o }));
    m.frustumCulled = false;
    bridge.add(m);
  };
  far(cables, 0xdfe6ec, 0x7a5a78, 0.7, { transparent: true, opacity: 0.35, depthWrite: false });
  far(behind, 0xa9b4bd, 0x4a3350, XMAS ? 0.55 : 0.6);
  far(shore, 0x5d6f62, 0x4a3654, XMAS ? 0.45 : 0.6);
  far(legs, 0x8a8276, 0x46303f, XMAS ? 0.35 : 0.42);
  far(parts, 0x7a3a34, 0x3a1f35, XMAS ? 0.3 : 0.34);
  if (XMAS) {
    const pt: number[] = [];
    for (const c of [-116, 0, 116]) for (const [x, yy] of [[0, 34], [-49, 17], [49, 17]]) pt.push(c + x, yy, 0);
    bridge.add(new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pt, 3)), new THREE.PointsMaterial({ color: new THREE.Color(3, 0.35, 0.25), size: 2.2 * Math.min(2, devicePixelRatio), sizeAttenuation: false, fog: false })));
  }
  bridge.position.set(cx, Road.SEA_Y, cz);
  bridge.scale.setScalar(0.44);
  // seen from well round to one side
  bridge.rotation.y = h + 0.75;
  G.scene.add(bridge);
}

/** The Firth of Forth, beyond the Starbank sea wall and past the end of the road. */
function sea(scene: THREE.Scene) {
  const s0 = Road.SEA_S0 + 60, lh = Road.SEA_S0 + 12, pc = toWorld(lh, 22, 0), pr = right(lh);
  const dry = (x: number, z: number) => {
    // the pier's not part of the ground, nor is the road's own bank
    const dx = x - pc.x, dz = z - pc.z, u = dx * pr.x + dz * pr.z, a = dx * pr.z - dz * pr.x;
    if (Math.abs(a) < 2.7 && u > -14.2 && u < 4.2) return true;
    if (landAt(x, z) > Road.SEA_Y - 0.4) return true;
    const r = Road.toRoad(x, z);
    return r.s > Road.SEA_S0 - 4 && r.s < MARKS.end + 0.4 && r.u < edgeR(r.s) + (r.s > Road.SEA_S0 + 21 ? 1.9 : 0.6) && r.u > -14;
  };
  buildSea(scene, Road.SEA_Y, new THREE.Vector3(), { at: toWorld(s0, edgeR(s0), 0), dry, r: 260 });
}

// =====================================================================
// the tour
// =====================================================================
const TOUR_LONG: TourInfo[] = [
  { ...RM_TOUR[0], blurb: 'The Royal Mile is closed for roadworks, so today it\'s the long way round. Line up and give it the Big Boot™.' },
  RM_TOUR[1],
  RM_TOUR[2],
  { name: 'Diversion: George IV Bridge', pts: 'PORTALOO 800 · DIVERSION SIGNS', blurb: 'The Royal Mile is shut. Hard right down George IV Bridge, and mind the portaloo. Somebody is in it.', s: JOIN_S + 6, cam: [JOIN_S - 16, -1.5, 4], look: [JOIN_S + 12, -5, 1.5] },
  { name: 'Victoria Street', pts: 'BROOM BROOM 1,200 · TERRACE', blurb: 'The painted curve down to the Grassmarket, with a terrace over the shops. Scatter the brooms outside the broom shop.', s: 0, cam: [0, 2, 3.5], look: [0, -7, 1.2] },
  { name: 'The Grassmarket', pts: "ROUND'S ON YOU 1,500 · TERRACE TRASHED 2,000 · ENGINES ON", blurb: "Half of it's pedestrianised: café terraces, a market and the Covenanters' Memorial on the square, a beer garden across the road. Engines fire up here: from now on it's uphill or flat.", s: 0, cam: [0, -3, 4], look: [0, 6, 1] },
  { name: "King's Stables Road", pts: 'TRAFFIC WARDEN 2,500 · PARKED CARS 400', blurb: 'Climb under the castle rock. The warden is ticketing everything. Return the favour.', s: 0, cam: [0, 2, 3], look: [0, -6, 1] },
  { name: 'The Caledonian', pts: 'HOTEL DOORMAN 500', blurb: 'Round the West End past the big red Caley, and on to Princes Street.', s: 0, cam: [0, 3, 3], look: [0, -14, 8] },
  { name: 'Princes Street Christmas Market', pts: 'BIG WHEEL 4,000 · TRAM-BOOZLED 3,000', blurb: 'Knock the big wheel off its legs and watch it roll down Princes Street. And look out for the tram.', s: 0, cam: [0, 0, 4.5], look: [0, 9, 6] },
  { name: 'The Scott Monument', pts: 'SIGHTSEEING ONLY', blurb: 'A 61-metre gothic rocket. You cannot reach it. Please stop trying.', s: 0, cam: [0, 3, 4], look: [0, 28, 24] },
  { name: 'The Balmoral Clock', pts: 'ALWAYS 3 MINUTES FAST', blurb: 'The East End, and the corner of the Balmoral. Leith Walk lies beyond.', s: 0, cam: [0, -1, 4], look: [0, 16, 22] },
  { name: 'The Walnut Whip', pts: 'LOCAL LANDMARK (DISPUTED)', blurb: 'Down Leith Street past the bronze ribbon hotel. Nobody calls it anything else.', s: 0, cam: [0, 4, 7], look: [0, -18, 26] },
  { name: 'Leith Walk: Derby Day', pts: 'JUMP THE DERBY · FANS 150 · GIANT BALLS 300', blurb: 'Hearts and Hibs fans down both pavements, cones everywhere, and a ramp that drops you right into the squabble.', s: 0, cam: [0, 0, 5], look: [0, 0, 0] },
  { name: 'Queen Victoria', pts: '2,500 · WE ARE NOT AMUSED 2,000', blurb: 'Her Majesty at the Foot of the Walk. Clip her plinth.', s: 0, cam: [0, -1, 3], look: [0, 6.4, 3] },
  { name: 'Newhaven Lighthouse', pts: 'SEAGULLS', blurb: 'The harbour. The sea is right there. Do not look at the sea. Look at the road.', s: 0, cam: [0, -2, 4], look: [0, 21, 8] },
  { name: 'Starbank Slipway', pts: 'SPLASHDOWN 5,000', blurb: 'The end of the road. Hit the slipway and take the plunge into the Firth of Forth.', s: 0, cam: [0, -2, 4], look: [0, 3, 0] },
];

function longTour(): TourInfo[] {
  const t = TOUR_LONG.map((x) => ({ ...x, cam: [...x.cam] as [number, number, number], look: [...x.look] as [number, number, number] }));
  // place the stops that depend on the course marks
  const at = (i: number, s: number, camBack: number, lookAhead: number) => {
    t[i].s = s;
    t[i].cam[0] = s - camBack;
    t[i].look[0] = s + lookAhead;
  };
  at(4, MARKS.vicmid + 20, 15, 2);
  at(5, MARKS.grassmarket + 30, 16, 2);
  at(6, MARKS.ksrbend + 16, 18, 4);
  at(7, MARKS.westend - 12, 24, 6);
  at(8, MARKS.princes + 285, 34, 8);
  at(9, MARKS.princes + 318, 30, 0);
  at(10, MARKS.princes + 385, 34, 0);
  at(11, MARKS.leithst + 34, 34, 0);
  at(12, MARKS.leithwalk + 40, 22, 20);
  at(13, MARKS.foot + 8, 14, 0);
  at(14, Road.SEA_S0 + 12, 12, 0);
  at(15, MARKS.end - 6, 16, 14);
  return t.filter((x) => x.s <= Road.FINISH_S + 12);
}

/** What each stretch is built like. */
function lookAt(s: number, side: 1 | -1): Look {
  const m = MARKS;
  if (s < 111) return 'oldtown';
  if (s < m.victoria + 32) return 'bridges';
  if (s < m.bow + 20) return 'victoria';
  if (s < m.westport + 6) return 'grassmarket';
  if (s < m.lothianbend) return 'ksr';
  if (s < m.westend) return 'lothian';
  if (s < m.eastend + 6) return 'princes';
  if (s < m.leithwalk - 6) return side < 0 && s > m.picardy ? 'newtown' : 'leithst';
  if (s < m.foot) return 'leith';
  if (s < m.pierplace) return 'junction';
  return 'newhaven';
}

// =====================================================================
// build it
// =====================================================================
export function buildDiversion(tier: number): Level {
  LIMIT = Road.S_MAX - 2;
  const m = MARKS;
  const sTo = tier >= 4 ? m.end : Road.S_MAX - 1;
  const R = (side: 1 | -1, s0: number, s1: number): Reserved => ({ side, s0, s1 });
  const seaFrom = Road.SEA_S0 - 1;
  const reserved: Reserved[] = [
    R(1, HUB.s0, HUB.tip), // the Hub, and the fork in the road
    R(1, m.westport + 5, m.princes - 1), // the castle rock, then the two kirkyards at the West End
    R(1, m.princes - 1, m.princes + 410), // the gardens, the Mound, Waverley and the Balmoral
    R(1, seaFrom, m.end + 20), // the sea
    R(-1, Road.WALL_S1 - 1, m.end + 20),
  ];
  const [tA, tB] = TERRACE(), [bA, bB] = BROOMS();
  const town = buildTown({
    from: -4, to: Math.min(sTo, Road.WALL_S1), reserved, look: lookAt, names: { victoria: VIC_NAMES },
    plots: [HUB_PLOT, { side: 1, s0: m.princes + 365, s1: m.princes + 407.5, u0: 12, u1: 47 }, { side: -1, s0: m.leithst + 23, s1: m.leithst + 45, u0: edgeL(m.leithst + 34) + 10, u1: edgeL(m.leithst + 34) + 33 }], // the Balmoral, and the hotel everybody calls something else
    named: [
      { side: 1, s0: 27, s1: 45.7, name: 'THE AULD SCUNNER WHISKY EXPERIENCE', kind: 'pub', single: true, floors: 4, wall: 'rubble', roof: 'gablets', noAwning: true },
      { side: -1, s0: 88, s1: 106, name: 'TARTAN TAT EMPORIUM', kind: 'shops', single: true, floors: 4, wall: 'harl', tone: '#d3cab2', roof: 'along', noAwning: true },
      { side: -1, s0: bA, s1: bB, name: 'BROOMS & BESOMS · EST. 1692', kind: 'shops', single: true, floors: 3, noAwning: true },
    ],
    corners: {
      'RAMSAY LANE|hi': OBSCURA,
      'SHANDWICK PLACE|lo': { name: 'THE CALEDONIAN', wall: 'ashlar', tone: '#a4614a', floors: 5, look: 'princes', roof: 'mansard' },
    },
    terraces: [{ side: 1, s0: tA, s1: tB, depth: 3.6, look: 'victoria' }],
    walls: [
      ...ESPLANADE,
      HUB_WALL,
      { side: 1, s0: m.westport + 5, s1: Math.min(sTo, m.lothianbend + 12), h: 1.5, drop: 1 }, // under the crags
      { side: 1, s0: m.lothianbend + 12, s1: Math.min(sTo, m.princes - 1), h: 0.75, rail: 1.15, drop: 1, piers: 11, stone: 'buff' }, // St Cuthbert's
      { side: 1, s0: m.princes - 1, s1: Math.min(sTo, m.princes + 246), h: 0.32, rail: 1.15, drop: 2.4, stone: 'buff', mat: 'ashlar' }, // the gardens
      { side: 1, s0: m.princes + 266, s1: Math.min(sTo, m.princes + 354), h: 0.32, rail: 1.15, drop: 4.5, stone: 'buff', mat: 'ashlar' }, // and the ones past the Mound
    ],
    bare: ['THE MOUND', 'WAVERLEY BRIDGE'],
    also: (city) => {
      city.floodlit(0xffbe7c, 1.7, 9, baseH(-50), () => gatehouse(city, -50));
      SP.theHub(city);
      if (on(m.lothianbend)) westEnd(city);
      if (!on(m.princes + 240)) return;
      city.floodlit(0xffcf9a, 1.8, 9, baseH(m.princes + 256), () => academy(city, m.princes + 247, m.princes + 264.5, 15.4));
      city.floodlit(0xffd6a6, 1.6, 8, 32.3, () => gallery(city, m.princes + 243, m.princes + 262, 50, 32.3));
      if (on(m.princes + 361)) hotel(city);
    },
  });
  trafficJam(-10, sTo);
  rails(-4, Road.WALL_S1, [-1]);
  rails(-4, Math.min(Road.WALL_S1, Road.SEA_S0), [1]);

  // the Royal Mile end
  SP.castleEsplanade();
  SP.whiskyPyramid(47, 1.0);
  SP.piperAndTartan(96);
  scaffold(66, 74, -6.7, 6);
  diversionJunction();

  victoriaStreet(town.decks[0]?.y ?? 0);
  grassmarket();
  // SKOOSH at the start of the two long runs: across the Grassmarket, and down Leith Walk
  skooshCan(m.grassmarket + 4, 0);
  // nods to the local games industry: wee marchers, the polis (with a wanted level), arcade cabinets
  policeCar(JOIN_S - 3.4, -4.4); // directing the diversion, naturally
  policeBox(m.bow + 30, edgeR(m.bow + 30) - 1.0);
  marchers(m.grassmarket + 84, 8);
  policeCar(m.grassmarket + 92, -(edgeL(m.grassmarket + 92) - 1.4));
  arcadeCabinet(m.victoria + 30, edgeR(m.victoria + 30) - 0.8);
  // buskers out by the kerb: a mime and a piper on each stretch
  const busker = (s: number, side: number, kind: 'mime' | 'piper') => G.crowd.tourist(s, side * ((side > 0 ? edgeR(s) : edgeL(s)) - 1.6), kind);
  busker(m.grassmarket + 40, 1, 'mime');
  busker(m.grassmarket + 6, -1, 'piper');
  if (tier >= 3) {
    busker(m.princes + 100, 1, 'piper');
    busker(m.princes + 150, -1, 'mime');
    kingsStables();
    policeCar(m.ksr + 64, 3.4); // booking the parked cars
    policeBox(m.princes + 72, -(edgeL(m.princes + 72) - 1.2));
    marchers(m.princes + 196, 8);
    caledonian();
    scottMonument(m.princes + 318, 25);
    gardens();
    christmasMarket();
    tram();
    balmoralTrigger();
  }
  if (tier >= 4) {
    busker(m.leithwalk + 250, 1, 'piper');
    busker(m.junctionst + 10, 1, 'mime');
    walnutWhip();
    matchDay();
    derby();
    // the polis are at the derby too
    policeCar(m.leithwalk + DERBY_AT - 30, edgeR(m.leithwalk + DERBY_AT - 30) - 1.6);
    policeBox(m.leithwalk + 22 + 3 * 44 + 26, -(edgeL(m.leithwalk + 180) - 1.2));
    arcadeCabinet(m.leithwalk + 76, -(edgeL(m.leithwalk + 76) - 0.8));
    marchers(m.junctionst + 30, 7);
    skooshCan(m.leithwalk + 6, 0);
    queenVictoria(m.foot + 8, 6.3);
    shore();
    sea(G.scene);
  }

  // the finish of this stage
  if (tier === 2) {
    finishLine(Road.FINISH_S, 'FINISH · THE GRASSMARKET · ROAD CLOSED BEYOND');
    roadClosed(Road.FINISH_S + 13, "KING'S STABLES ROAD: STAGE 3");
  } else if (tier === 3) {
    finishLine(Road.FINISH_S, 'FINISH · PRINCES STREET · MIND THE TRAM');
    roadClosed(Road.FINISH_S + 13, 'LEITH WALK: STAGE 4');
  }

  const signs = directionSigns();
  const past = (s: number) => on(s + 2);
  SP.furnish(6, JOIN_S - 2, { shut: [[38, 56], [85, JOIN_S]], only: past });
  SP.furnish(JOIN_S + 16, sTo - 6, {
    shut: [
      ...signs,
      [bA - 1, bB + 1],
      [m.grassmarket + 18, m.grassmarket + 50],
      [Road.ENGINE_S - 3, Road.ENGINE_S + 3],
      [m.princes + 245, m.princes + 326],
      [m.leithwalk + 18, m.foot - 18],
      [m.foot, m.foot + 16],
      [m.end - 22, m.end + 10],
      [Road.FINISH_S - 10, Road.FINISH_S + 20],
    ],
    // the square furnishes itself, and there's nothing on the sea side
    only: (s, side) => past(s) && !(side > 0 && (s > Road.SEA_S0 || (s > m.grassmarket - 4 && s < m.westport + 4))),
  });

  const tour = longTour();
  const name = ['The Royal Mile', 'The Grassmarket Diversion', 'Up to Princes Street', 'Leith Walk & the Shore'][tier - 1];
  return { name, tour, stops: tourStops(tour), sea: tier >= 4 };
}

export { H, HALF_STREET, toWorldAbs };
