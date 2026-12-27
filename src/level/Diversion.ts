import * as THREE from 'three';
import { XMAS } from '../season/Season';
import { dry, dryOf } from '../season/Winter';
import { floodlight } from '../season/Flood';
import { addLamp } from '../season/Lamps';
import { beam, dressTram, litBoat, wheelLights } from '../season/Rides';
import { RAPIER, Entity } from '../core/Physics';
import { G } from '../ctx';
import { addStatic } from '../world/Batcher';
import { M, color, mapMat } from '../art/Materials';
import { chevronTex, clockTex, diversionTex, facadeTex, signTex, checkerTex, rng } from '../art/Textures';
import { hiVis } from '../art/Accessories';
import { carModel, diggerModel, tramModel } from '../art/Motors';
import { ball, cyl as mcyl, extrude as mExtrude, lathe, loft, model, Parts, pipe, q as mq, rbox } from '../art/Model';
import * as Road from '../world/Road';
import { LONG } from '../world/StreetMap';
import { QUALITY } from '../core/Platform';
import {
  MARKS, JOIN_S, HALF_ROAD, HALF_STREET, baseH, theta, toWorld, toWorldAbs, toRoad, roadGroup, right, forward, edgeL, edgeR, H,
} from '../world/Road';
import { backLand, buildStreet, plainFronts, guideWalls, landFace, sideStreet, tenement, staticBox, Reserved, SideStreetOpts, StreetStyle } from './Buildings';
import * as SP from './SetPieces';
import { bx, cyl, once, crenellate, stall, staticRamp, kicker, pitch, hoist } from './SetPieces';
import { barrier, bench, bollard, communalBin, lampPost, aBoard, cone as coneProp, scaffold, yawQ } from '../props/Props';
import type { Part } from '../destruction/Destruction';
import { TOUR as RM_TOUR, TourInfo, Level, tourStops } from './RoyalMile';
import { princesGardens, inGardens, GARDEN_START } from './Gardens';
import { skooshCan } from '../props/Pickups';
import { marchers, policeCar, policeBox, arcadeCabinet } from '../props/Homages';
import { roomFor, shopWindow } from '../art/Interiors';
import * as LM from '../art/Landmarks';
import * as LM2 from '../art/Landmarks2';
import * as F from '../art/Fixtures';
import { Parts as MParts } from '../art/Model';
import { UNIT, battlements, moulding, roof as aroof, sbox } from '../art/Architecture';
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

/** Hi-vis and a cap for traffic wardens and workies. */
function dressUp(t: { rig: any }, vest: number, cap: number) {
  hiVis(t.rig, vest, cap);
}

// =====================================================================
// helpers: blocked side streets, road-closed walls, finish lines
// =====================================================================

/** A side street off the route, shut with council barriers. `dir` is the world direction it runs. */
/** The mouths of the shut side streets, so the direction signs keep out of them. */
const MOUTHS: { side: number; s0: number; s1: number }[] = [];

/** A round two-sided sign, axis up, for [rim, face, face]: a plain cylinder has the picture on its bottom end upside down. */
function signDisc(r: number, thick: number) {
  const g = new THREE.CylinderGeometry(r, r, thick, 20);
  const uv = g.attributes.uv, end = g.groups[2];
  const verts = new Set<number>();
  for (let i = end.start; i < end.start + end.count; i++) verts.add(g.index!.getX(i));
  for (const v of verts) uv.setXY(v, 1 - uv.getX(v), 1 - uv.getY(v));
  return g;
}

function blocked(s: number, side: 1 | -1, name: string, dir?: THREE.Vector3, width = 9, opts?: SideStreetOpts) {
  if (!on(s + 6)) return;
  MOUTHS.push({ side, s0: s, s1: s + width });
  let angle = 90;
  if (dir) {
    // measured where sideStreet will turn it back into a direction
    const sm = s + width / 2;
    const out = right(sm).multiplyScalar(side);
    angle = (Math.atan2(dir.dot(out), dir.dot(forward(sm))) * 180) / Math.PI;
  }
  // `width` is the mouth along the route; a street carried on from its own centre line keeps its own width
  sideStreet(s + width / 2, side, name, angle, opts?.origin ? 2 * HALF_STREET : width, Math.round(s), opts);
  // barriers across the mouth, inside the guide rail so they can be skittled
  const e = edge(s + width / 2, side);
  for (let k = 0; 1.4 + k * 2.2 < width; k++) barrier(s + 1.4 + k * 2.2, side * (e - 0.5), 0);
  const sg = roadGroup(s + width / 2, side * (e - 0.9), 0);
  sg.add(cyl(0.04, 0.04, 1.3, M.steel(), 0, 0.65, 0, 6));
  const face = mapMat(signTex(['ROAD', 'CLOSED'], '#c4161c', '#fff', 128, 128));
  const disc = new THREE.Mesh(signDisc(0.42, 0.04), [M.white(), face, face]);
  disc.rotation.z = Math.PI / 2;
  disc.rotation.y = Math.PI / 2;
  disc.position.y = 1.55;
  sg.add(disc);
  add(sg);
}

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

/** Lamp posts, bins, benches, tourists and pigeons along a stretch. */
function scatterAlong(from: number, to: number, exclude: [number, number][], gulls = false, excludeRight: [number, number][] = []) {
  const free = (s: number) => on(s + 2) && !exclude.some(([a, b]) => s > a && s < b);
  // stretches where the right-hand side is furnished by a set piece of its own
  const freeR = (s: number) => !excludeRight.some(([a, b]) => s > a && s < b);
  let k = 0;
  for (let s = from; s < to; s += 23) {
    for (const side of [-1, 1] as const) {
      const ss = s + side * 3;
      if (free(ss) && !(side > 0 && (ss > Road.SEA_S0 || !freeR(ss)))) lampPost(ss, side * Math.min(6.9, edge(ss, side) - 0.7));
    }
  }
  for (let s = from + 2; s < to; s += 7 + Math.random() * 7) {
    if (!free(s)) continue;
    const side = Math.random() < 0.5 || !freeR(s) ? -1 : 1;
    const e = edge(s, side);
    const r = Math.random();
    k++;
    if (r < 0.2) {
      bollard(s, side * 4.95);
      bollard(s + 1.4, side * 4.95);
    } else if (r < 0.33) communalBin(s, side * Math.min(6.6, e - 1));
    else if (r < 0.5) aBoard(s, side * Math.min(6.3, e - 1.3), k);
    else if (r < 0.6) bench(s, side * Math.min(6.8, e - 0.8));
    else if (r < 0.7) coneProp(s, (Math.random() - 0.5) * 6);
    else if (r < 0.9) G.crowd.group(s, side * (5.4 + Math.random() * Math.min(1.4, e - 6.2)), 1 + Math.floor(Math.random() * 3), 1.2);
    else G.crowd.tourist(s, (Math.random() - 0.5) * 6);
  }
  for (let s = from + 10; s < to; s += 36 + Math.random() * 22) if (free(s)) G.crowd.pigeons(s, (Math.random() - 0.5) * 5, 5 + Math.floor(Math.random() * 5), gulls);
}

// =====================================================================
// direction signs: a DIVERSION sign before each big turn, chevrons round the outside of it
// =====================================================================
/** Where each big turn leads, for the sign before it (the junction has its own). */
const TURN_SIGNS: Record<string, string> = {
  victoria: 'GRASSMARKET', westend: 'PRINCES ST', eastend: 'LEITH WALK', foot: 'NEWHAVEN', newhaven: 'THE SHORE',
};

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
    const n = Math.max(2, Math.round(len / 12));
    for (let i = 0; i < n; i++) {
      const s = start + (len * (i + 0.5)) / n;
      if (!on(s + 2)) continue;
      if (MOUTHS.some((m) => m.side === outside && s > m.s0 - 1.5 && s < m.s1 + 1.5)) continue;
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
function castleHill() {
  const stone = M.stone(34, 46, 11);
  const g = roadGroup(-50, 0, 0);
  g.position.y = baseH(-50) - 0.5;
  const rock = LM.cragModel(0, 29, 23, 22);
  rock.position.set(12, -6, -22);
  g.add(rock);
  const keep = LM.castleKeepModel(0.62);
  keep.position.x = 10;
  g.add(keep);
  floodlight(g, 0xffa860, 1.6, 14);
  add(g);

  // the cliff along King's Stables Road: crags rising from the pavement to the castle walls
  const s0 = MARKS.westport + 4, s1 = MARKS.lothian - 2;
  const r = rng(77);
  let ci = 0;
  for (let s = s0; s < s1 && on(s - 10); s += 7, ci++) {
    const e = edgeR(s);
    const k = Math.sin(((s - s0) / (s1 - s0)) * Math.PI);
    const R = 7 + r() * 4;
    // crags stretched upwards only, and kept slim enough that their ledges never reach the street
    const m = LM.cragModel(ci, R * 0.8, R * (1.3 + k * 1.6), R * 0.8, r() * 3);
    const p = toWorld(s, e + R * 1.05, 0);
    m.position.set(p.x, baseH(s) - 2 + R * (0.3 + k * 0.9), p.z);
    add(m);
    // a higher tier of rock behind
    const m2 = LM.cragModel(ci + 1, R * 1.3, R * 1.3 * 1.4, R * 1.3, r() * 3);
    const p2 = toWorld(s, e + R * 2.2, 0);
    m2.position.set(p2.x, baseH(s) + 6 + k * 16, p2.z);
    add(m2);
  }
  // castle curtain wall along the top of the crags
  for (let s = s0 + 20; s < s1 - 10 && on(s - 10); s += 10) {
    const k = Math.sin(((s - s0) / (s1 - s0)) * Math.PI);
    const wg = roadGroup(s, edgeR(s) + 17, 0);
    wg.position.y = baseH(s) + 18 + k * 18;
    const wp = new MParts();
    wp.add(sbox(3, 7, 10.4), stone, [0, 3.5, 0]);
    battlements(wp, stone, [1.2, 7, -5.2], [1.2, 7, 5.2], { h: 0.8, t: 0.6, w: 1.0, gap: 0.7 });
    battlements(wp, stone, [-1.2, 7, -5.2], [-1.2, 7, 5.2], { h: 0.8, t: 0.6, w: 1.0, gap: 0.7 });
    wp.build(wg);
    floodlight(wg, 0xffb060, 2.0, 9);
    add(wg);
  }
  // low stone wall at the foot of the cliff
  for (let s = s0; s < s1 && on(s); s += 6) {
    const wg = roadGroup(s + 3, edgeR(s + 3) + 0.3, 0);
    wg.add(bx(0.6, 1.2, 6.1, M.stone(30, 40, 4), 0, 0.5, 0));
    add(wg);
  }
}

// =====================================================================
// 1. The diversion at the George IV Bridge junction
// =====================================================================
/**
 * The mouth of the Royal Mile on the left of the bend: from where the bend's building line leaves
 * the Royal Mile's left-hand building line to where it crosses its right-hand one.
 */
const RM_MOUTH = [JOIN_S + 12, JOIN_S + 35];

function diversionJunction() {
  // the Royal Mile carries straight on, shut: the street itself, on its own centre line and at its
  // own width, so its left-hand lands pick up right where the bend's lands peel away from them
  const origin = toWorld(JOIN_S, 0, 0), dir = forward(JOIN_S);
  const peel = toWorld(RM_MOUTH[0], -edgeL(RM_MOUTH[0]), 0).sub(origin).dot(dir);
  blocked(RM_MOUTH[0], -1, 'ROYAL MILE', dir, RM_MOUTH[1] - RM_MOUTH[0], { origin, len: 70, start: { 1: peel }, joinU: -Road.U_MIN });
  // yellow diversion signs pointing right
  const yellow = signTex(['DIVERSION', '→ → →'], '#f2c14e', '#161616', 256, 160);
  for (const [s, u] of [[96, -5.8], [106, -6.2], [114, -5.6]] as [number, number][]) {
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
const VIC_TINTS = [0xc0392b, 0x2e86c1, 0xf1c40f, 0x27ae60, 0x8e44ad, 0xe67e22, 0x16a085, 0xd35400];
const VIC_NAMES = ['BIBLIOMANIA BOOKS', 'THE CHEESE CAVE', 'MOODY MAGIC CO.', 'OINK HOG ROAST', 'THE BAGPIPE LOFT', 'TARTAN TOFFEE', 'CURIOUS OWL GIFTS', 'THE HAT SHOP'];

function victoriaStreet() {
  const sA = MARKS.victoria + 6, sB = MARKS.westbow - 4;
  // Victoria Terrace: a raised walkway over a row of wee shops on the outside of the bend
  for (let s = sA; s < sB; s += 6) {
    const e = edgeL(s + 3);
    // no two the same side by side
    const i = Math.round((s - sA) / 6), tint = VIC_TINTS[(i * 3 + 1) % VIC_TINTS.length], name = VIC_NAMES[(i * 5 + 4) % VIC_NAMES.length];
    const g = roadGroup(s + 3, -(e + 2.2), 0);
    g.position.y = baseH(s + 3) - 0.4;
    const d = i % 2 ? 1 : -1;
    const paint = color(tint, 0.6), trim = color(new THREE.Color(tint).multiplyScalar(0.55).getHex(), 0.55), dark = color(0x1c1c1c, 0.6);
    const X = -2.2, vp = new MParts();
    vp.add(UNIT, color(tint, 0.85), [0, 2.4, 0], null, [4.4, 4.8, 6.2]);
    // the window on one side: a panelled stall riser, a sill, and a room behind the glass
    const wz = -d * 0.62, ww = 3.9;
    const win = shopWindow(ww, 2.1, roomFor(name));
    win.position.set(X - 0.015, 1.0, wz);
    win.rotation.y = -Math.PI / 2; // facing the street (local -x on this side)
    g.add(win);
    vp.add(UNIT, trim, [X - 0.03, 0.68, wz], null, [0.08, 0.6, ww + 0.16]);
    for (let k = 0; k < 4; k++) vp.add(F.block(0.05, 0.38, ww / 4 - 0.16, 0.015), paint, [X - 0.065, 0.7, wz + ((k + 0.5) / 4 - 0.5) * ww]);
    vp.add(F.block(0.2, 0.07, ww + 0.24, 0.02), trim, [X - 0.08, 0.985, wz]);
    for (const z of [-1, 1]) vp.add(UNIT, trim, [X - 0.04, 2.05, wz + (z * (ww + 0.08)) / 2], null, [0.1, 2.16, 0.08]);
    vp.add(UNIT, trim, [X - 0.04, 3.12, wz], null, [0.1, 0.08, ww + 0.16]);
    // the door on the other, half glazed, with a fanlight and a step
    const dz = d * 2.22;
    vp.add(UNIT, dark, [X - 0.005, 1.78, dz], null, [0.05, 2.76, 1.06]);
    vp.add(F.block(0.07, 2.06, 0.92, 0.015), trim, [X - 0.03, 1.44, dz]);
    vp.add(F.block(0.05, 0.62, 0.66, 0.015), paint, [X - 0.05, 0.86, dz]);
    vp.add(UNIT, M.emissive(0xffd9a0, XMAS ? 0.8 : 0.3), [X - 0.055, 1.82, dz], null, [0.03, 0.95, 0.62]);
    vp.add(UNIT, M.emissive(0xffd9a0, XMAS ? 0.8 : 0.3), [X - 0.035, 2.82, dz], null, [0.03, 0.42, 0.86]);
    for (const w of [[1.82, 0.03, 0.62], [1.82, 0.95, 0.03], [2.82, 0.42, 0.03]]) vp.add(UNIT, trim, [X - 0.066, w[0], dz], null, [0.03, w[1], w[2]]);
    vp.add(ball(0.035, 8), M.gold(), [X - 0.1, 1.38, dz - d * 0.36]);
    vp.add(F.block(0.34, 0.14, 1.1, 0.03), M.granite(0x9a948a), [X - 0.16, 0.44, dz]);
    // pilasters on plinths, the name on its fascia, a cornice
    for (const z of [-2.96, 2.96]) {
      vp.add(UNIT, paint, [X - 0.05, 2.3, z], null, [0.14, 3.8, 0.28]);
      vp.add(UNIT, trim, [X - 0.08, 0.7, z], null, [0.2, 0.6, 0.34]);
      vp.add(F.block(0.26, 0.62, 0.32, 0.05), trim, [X - 0.1, 3.64, z]);
    }
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 0.62), mapMat(signTex([name], '#1c1c1c', '#f2c14e', 512, 58)));
    sign.position.set(X - 0.075, 3.62, 0);
    sign.rotation.y = -Math.PI / 2;
    g.add(sign);
    vp.add(UNIT, dark, [X - 0.02, 3.62, 0], null, [0.1, 0.72, 5.62]);
    vp.add(moulding(6.3, 0.3, 0.22), trim, [X, 4.0, 0], null, [-1, 1, 1]);
    vp.add(UNIT, trim, [X - 0.02, 0.3, 0], null, [0.06, 0.2, 6.2]);
    // an awning here, a painted sign there
    if (i % 3 === 0) {
      const aw = F.awningModel(ww + 0.1, 0.95, ['#a8262c', '#1f5a3c', '#23407a'][(i / 3) % 3], '#f4ecd8');
      aw.position.set(X - 0.09, 3.2, wz);
      g.add(aw);
    } else if (i % 3 === 1) {
      const hs = F.hangingSign(signTex([name.split(' ')[name.startsWith('THE') ? 1 : 0], '★'], '#5a1420', '#e8c45a', 128, 128, 'Georgia'), 0.72, 0.82);
      hs.position.set(X - 0.06, 3.3, d * 2.96);
      g.add(hs);
    }
    // the terrace deck, with a moulded edge and iron railings
    vp.add(sbox(4.6, 0.3, 6.3), M.stone(36, 58, 3), [0, 4.95, 0]);
    vp.add(moulding(6.3, 0.16, 0.2), M.stone(36, 58, 3), [-2.3, 4.72, 0], null, [-1, 1, 1]);
    LM2.railing(vp, 6.3, 0.98, [-2.18, 5.1, 0], Math.PI / 2, { gap: 0.21, tip: M.black() });
    // the lands behind the terrace: two shops to a land, windows from the terrace up, a slate roof
    const land = Math.floor(i / 2), [fm, fe] = facadeTex(28 + (land % 3) * 4, 44 + ((land * 2) % 3) * 4, 1 + (land % 3));
    const plain = M.stone(30, 40 + (land % 3) * 5, 3, 1, 2), front = landFace(fm, fe, 6.3, 16);
    g.add(Object.assign(new THREE.Mesh(new THREE.BoxGeometry(8, 16, 6.3), [plain, front, plain, plain, plain, plain]), { castShadow: true }).translateX(6.2).translateY(8));
    vp.add(moulding(6.3, 0.35, 0.35), plain, [2.2, 15.65, 0], null, [-1, 1, 1]);
    vp.add(aroof(8.4, 3.2, 6.3, { ends: false }), M.slate(), [6.2, 16.2, 0]);
    if (i % 2) {
      vp.add(sbox(1.0, 2.2, 2.2), plain, [6.2, 19.6, 2.0]);
      for (let k = 0; k < 4; k++) vp.add(mcyl(0.13, 0.16, 0.55, 8), color(0xc27a4e, 0.9), [6.2, 20.95, 1.25 + k * 0.5]);
    }
    vp.build(g);
    add(g);
    staticBox(s + 3, -(e + 2.2), g.position.y + 4.95, 2.3, 0.15, 3.15);
  }
  for (let s = sA + 4; s < sB - 4; s += 9) G.crowd.tourist(s, -(edgeL(s) + 1.4), 'tourist', baseH(s + 3) - 0.4 + 5.12 - H(s, -(edgeL(s) + 1.4)));
  G.crowd.pigeons((sA + sB) / 2, -(edgeL((sA + sB) / 2) + 1.4), 6);

  // the street the wizard films borrowed from: fans in robes waving wands, and influencers
  // posing for selfies (a few of them in the middle of the road, naturally)
  const people = rng(1997);
  const bsAt = MARKS.victoria + 26;
  const wizards: { scored: boolean }[] = [], influencers: { scored: boolean }[] = [];
  const spot = (inRoad: boolean): [number, number] => {
    for (let k = 0; k < 20; k++) {
      const s = sA + 2 + people() * (sB - sA - 4);
      const side = people() < 0.5 ? -1 : 1;
      const u = inRoad ? side * (0.8 + people() * 2.6) : side * (5.3 + people() * Math.min(1.6, edge(s, side) - 6.2));
      if (!inRoad && side > 0 && Math.abs(s - bsAt) < 6) continue; // leave the brooms clear
      return [s, u];
    }
    return [sA + 10, 5.6];
  };
  for (let i = 0; i < 10; i++) {
    const [s, u] = spot(i < 2);
    wizards.push(G.crowd.tourist(s, u, 'wizard', 0, 'Wizard Fan', 150));
  }
  for (let i = 0; i < 8; i++) {
    const [s, u] = spot(i < 3);
    const t = G.crowd.tourist(s, u, 'influencer', 0, 'Influencer', 150);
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
  const bs = MARKS.victoria + 26;
  tenement(bs - 6, 12, 1, 13, 4711, 'BROOMS & BESOMS · EST. 1692', edgeR(bs), 0x6b3f8a, 9);
  let swept = 0;
  const award = once(() => {
    G.scoring.award('BROOM BROOM!', 1200, toWorld(bs, 5, 2.5), true, 'brooms');
    G.commentary.show('Brooms everywhere! Hamish has always wanted tae fly.', 3);
  });
  const rack = pitch(roadGroup(bs - 0.3, edgeR(bs) - 0.78, 0), bs - 0.3, edgeR(bs) - 0.78, 8.6);
  rack.add(F.broomRackModel(8.6));
  add(rack);
  for (let i = 0; i < 7; i++) {
    const s = bs - 4.2 + i * 1.3;
    G.destruction.add(toWorld(s, edgeR(s) - 0.9, 1.05), theta(s), [0.08, 1.0, 0.08], {
      shape: 'cyl', visual: F.besomModel(), dynamic: true, density: 120, points: 120, label: 'Broomstick', sound: 'wood',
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

  // the Covenanters' Memorial: a round of setts behind railings, a saltire in stone, out on the square
  const cs = MARKS.grassmarket + 66, cu = 12;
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
 * The square's paving. The street surface stops at U_MAX, so beyond that the square gets a strip
 * of its own, flagged like the pavement, at pavement height and with a collider of its own.
 */
function squareSurface() {
  const s0 = MARKS.grassmarket - 4, s1 = MARKS.westport + 4;
  const uIn = Road.U_MAX, COLS = 14, DS = 0.5;
  const pos: number[] = [], uv: number[] = [], col: number[] = [];
  const r = rng(41);
  let rows = 0;
  for (let s = s0; s <= s1 + 1e-6; s += DS, rows++) {
    // out to well under the lands' fronts; nothing where the building line is inside the street's own surface
    const uOut = Math.max(uIn, edgeR(s) + 3);
    for (let j = 0; j <= COLS; j++) {
      const u = uIn + ((uOut - uIn) * j) / COLS;
      const p = toWorld(s, u, 0);
      pos.push(p.x, p.y, p.z);
      uv.push(u / 2, s / 2);
      const c = 0.92 + r() * 0.12;
      col.push(c, c, c * 1.02);
    }
  }
  const idx: number[] = [];
  for (let i = 0; i < rows - 1; i++) {
    for (let j = 0; j < COLS; j++) {
      const a = i * (COLS + 1) + j, b = a + 1, c = a + COLS + 1, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  // vertex-tinted like the street surface, which the static batcher can't keep: straight into the scene
  const mesh = new THREE.Mesh(geo, M.pavement());
  mesh.receiveShadow = true;
  G.scene.add(mesh);
  // it's part of the ground as far as anything landing on it is concerned
  const desc = RAPIER.ColliderDesc.trimesh(new Float32Array(pos), new Uint32Array(idx), RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES).setFriction(0.9);
  G.physics.register(G.physics.world.createCollider(desc, G.terrain.body), G.terrain);
}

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
  squareSurface();

  // where the road ends and the square begins: a line of bollards along the kerb, with gaps
  // a trolley will fit through
  for (let s = a - 6; s < b + 6; s += 4.6) bollard(s, HALF_ROAD + 0.65);
  for (const s of [g0 + 13, g0 + 37, g0 + 63, g0 + 80]) lampPost(s, 8.2);
  bench(g0 + 60, 8.4);
  bench(g0 + 72, 8.4);

  // the market: a row of stalls down the middle of the square
  stall(g0 + 38, 10.6, 'fudge', 'GRASSMARKET FUDGE', ['#8e2c48', '#f4ecd8']);
  stall(g0 + 45, 10.6, 'haggis', 'HAGGIS TO TAKE AWAY', ['#1d5c3a', '#f4ecd8']);
  stall(g0 + 52, 10.6, 'scarf', 'CASHMERE (ISH)', ['#1b4f9c', '#f4ecd8']);
  stall(g0 + 58.5, 10.6, 'fudge', 'TABLET & TOFFEE', ['#c46a1a', '#f4ecd8']);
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
  terrace(g0 + 14.5, 6, [13.0, 15.7, 18.4], PARASOLS[0]);
  terrace(g0 + 38.5, 6, [15.7, 18.4], PARASOLS[1]);
  terrace(g0 + 62.5, 5, [15.7, 18.4], PARASOLS[2]);
}

// =====================================================================
// 4. King's Stables Road: parked cars and a traffic warden
// =====================================================================
function car(s: number, u: number, tint: number, seed: number) {
  const v = carModel(tint);
  if (seed % 3 === 0) {
    // a parking ticket on the windscreen, naturally
    const ticket = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.2, 0.14), color(0xf2c14e, 0.8));
    ticket.position.set(0.78, 0.44, 0.3);
    ticket.rotation.z = 0.75;
    v.add(ticket);
  }
  let honked = false;
  G.destruction.add(toWorld(s, u, 0.85), theta(s) - Math.PI / 2, [2.0, 0.85, 0.88], {
    visual: v, dynamic: true, density: 115, points: 400, label: 'Parked Car', sound: 'metal', restitution: 0.25, friction: 0.9,
    onHit: () => {
      if (honked) return;
      honked = true;
      G.sfx.engineStart('buggy');
      G.commentary.maybe('cars', 0.6);
    },
  });
}

function kingsStables() {
  const tints = [0xb3122e, 0x1b4f9c, 0xdcdcdc, 0x222222, 0x2e7d32, 0xf2c14e];
  let i = 0;
  for (let s = MARKS.ksr + 8; s < MARKS.lothian - 6 && on(s + 3); s += 9 + (i % 3) * 3) {
    if (i % 4 !== 3) car(s, -3.4, tints[i % tints.length], i);
    i++;
  }
  // the warden, ticketing the lot
  const ws = MARKS.ksrbend + 16;
  if (on(ws)) {
    const w = G.crowd.tourist(ws, -(edgeL(ws) - 1.4), 'tourist', 0, 'Traffic Warden', 2500);
    dressUp(w, 0xd8f020, 0x1c1c1c);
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
  const s = MARKS.westend + 22;
  if (!on(s)) return;
  // corner turret and dome above the hotel frontage (the frontage itself comes from buildStreet)
  const e = edgeL(s);
  const g = roadGroup(s, -(e + 6), 0);
  g.position.y = baseH(s) - 0.5;
  g.add(LM2.caledonianModel());
  floodlight(g, 0xffb27a, 1.6, 16);
  const sm = mapMat(signTex(['THE CALEDONIAN'], '#5a1420', '#f2c14e', 512, 80, 'Georgia'));
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.1), sm);
  sign.position.set(-4.25, 9, 0);
  sign.rotation.y = -Math.PI / 2;
  g.add(sign);
  add(g);
  const d = G.crowd.tourist(s - 5, -(e - 1.2), 'tourist', 0, 'Hotel Doorman', 500);
  dressUp(d, 0x5a1420, 0x111111);
  trigger(MARKS.westend - 6, () => G.commentary.say('caley', true));
}

// =====================================================================
// 6. Princes Street: gardens, tram, Christmas market, big wheel, Scott Monument
// =====================================================================
function scottMonument(s: number, u: number) {
  if (!on(s - 40)) return;
  const g = roadGroup(s, u, 0);
  g.position.y = baseH(s) - 7;
  g.add(LM.scottMonumentModel());
  floodlight(g, 0x9db4ff, 2.0, 30);
  add(g);
  trigger(s - 30, () => G.commentary.say('scott'));
}

/** The tram: it comes the other way down Princes Street, slowly, inevitably. */
function tram() {
  const sStart = MARKS.princes + 250, sGo = MARKS.princes + 40, sStop = MARKS.princes + 4;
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
  // tracks (both lanes)
  const rail = XMAS ? dryOf(new THREE.MeshStandardMaterial({ color: 0x7d8694, roughness: 0.32, metalness: 0.35 })) : color(0x6b6b6b, 0.3, 0.8);
  for (let s = MARKS.princes + 2; s < Math.min(MARKS.eastend, LIMIT); s += 6) {
    const g = roadGroup(s + 3, 0, 0);
    for (const uu of [-u, u]) for (const d of [-0.72, 0.72]) g.add(bx(0.08, 0.05, 6.05, rail, -(uu + d), 0.0, 0));
    add(g);
  }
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
  const mA = MARKS.princes + 95;
  if (!on(mA)) return;
  const kinds: ['fudge' | 'scarf' | 'haggis', string, [string, string]][] = [
    ['fudge', 'GLÜHWEIN', ['#8e1c1c', '#f4ecd8']],
    ['scarf', 'WOOLLY HATS', ['#1d5c3a', '#f4ecd8']],
    ['haggis', 'HAGGIS BRATWURST', ['#c4161c', '#f2c14e']],
    ['fudge', 'CHURROS', ['#f2c14e', '#8e1c1c']],
    ['scarf', 'BAUBLES', ['#1b4f9c', '#f4ecd8']],
  ];
  kinds.forEach(([k, name, stripe], i) => {
    const s = mA + i * 8;
    stall(s, edgeR(s) - 2.6, k, name, stripe);
  });
  trigger(mA - 8, () => G.commentary.say('market'));
  for (let i = 0; i < 6; i++) G.crowd.group(mA + 4 + i * 7, edgeR(mA) - 4.5, 2, 1.0);

  // the big wheel: a fixed part held up by two A-frames; knock a leg out and away it rolls
  const ws = mA + 50, wu = edgeR(ws) - 2.2;
  const R = 8.5;
  const rv = new THREE.Group(), turning = dry(() => LM2.bigWheelModel(R));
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
    if (wheel.state === 'fixed') turning.rotation.y += dt * 0.16;
  });
  // a ticket booth in front, easy to clip
  G.destruction.add(toWorld(ws - 6, wu - 1.6, 1.2), theta(ws), [0.7, 1.2, 0.7], {
    visual: F.ticketBoothModel(), pieceMat: M.red(), density: 150, release: 20, fracture: [2, 2, 2], fractureLoad: 60, points: 300, label: 'Ticket Booth', sound: 'wood',
    onHit: () => G.destruction.releaseAll(legs.slice(0, 2), 0.2),
  });
}

// =====================================================================
// 7. The East End: the Balmoral and its clock
// =====================================================================
function balmoral() {
  const s = MARKS.eastend + 6;
  if (!on(s - 20)) return;
  const e = edgeR(s);
  const g = roadGroup(s, e + 12, 0);
  g.position.y = baseH(s) - 0.6;
  g.add(LM2.balmoralModel());
  floodlight(g, 0xffb870, 1.5, 22);
  // back lands round the outside of the turn into Leith Street, behind the Balmoral and the
  // Playhouse corner, so the gaps between their straight fronts show buildings, not sky
  backLand(s + 10, e + 16, 22, 18, 22, 1);
  backLand(MARKS.leithst + 6, edgeR(MARKS.leithst + 6) + 15, 20, 18, 21, 2);
  backLand(MARKS.leithst + 18, edgeR(MARKS.leithst + 18) + 17, 16, 18, 20, 3);
  const sm = mapMat(signTex(['THE BALMORAL'], '#14284a', '#f2c14e', 512, 80, 'Georgia'));
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.3), sm);
  sign.position.set(11.05, 8, 0);
  sign.rotation.y = Math.PI / 2;
  g.add(sign);
  add(g);
  trigger(s - 22, () => G.commentary.say('balmoral'));
}

// =====================================================================
// 8. Leith Street: the "Walnut Whip"
// =====================================================================
function walnutWhip() {
  const s = MARKS.leithst + 30;
  if (!on(s)) return;
  const e = edgeR(s);
  const g = roadGroup(s, e + 14, 0);
  g.position.y = baseH(s) - 0.6;
  g.add(LM2.walnutWhipModel());
  floodlight(g, 0xffa050, 0.8, 30, 24);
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
  return model(`football|${big}`, () => {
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
  });
}

/** A football (or a fan zone's giant inflatable one): light and bouncy, it flies. */
function football(s: number, u: number, big = false) {
  const r = big ? 1.0 : 0.16;
  return G.destruction.add(toWorld(s, u, r + 0.02), Math.random() * 6, [r, r, r], {
    shape: 'ball', visual: footballModel(big), dynamic: true, density: big ? 3 : 60, restitution: big ? 0.85 : 0.75, friction: 0.5,
    points: big ? 300 : 25, label: big ? 'Giant Inflatable Ball' : 'Football', sound: 'soft', hitLoad: big ? 6 : 15,
  });
}

/** A green cycle lane down the left of Leith Walk, bike symbols painted on, cyclists in it. */
function cycleLane(sA: number, sB: number, crowdAt: number) {
  const uIn = -(HALF_ROAD - 1.75), uOut = -HALF_ROAD;
  const green = new THREE.MeshStandardMaterial({ color: 0x2f8a4a, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const paint = new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  // the lane: a strip that follows the road surface, in 6 m lengths
  for (let s = sA; s < sB && on(s); s += 6) {
    const len = Math.min(6, sB - s);
    const quad = (u0: number, u1: number, y = 0.012) => {
      const pts: number[] = [];
      const ref = toWorld(s, 0, 0);
      for (const [ss, uu] of [[s, u0], [s, u1], [s + len, u0], [s + len, u1]]) {
        const w = toWorld(ss, uu, y);
        pts.push(w.x - ref.x, w.y - ref.y, w.z - ref.z);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      g.setIndex([0, 2, 1, 1, 2, 3]);
      g.computeVertexNormals();
      if (g.getAttribute('normal').getY(0) < 0) g.setIndex([0, 1, 2, 1, 3, 2]);
      g.computeVertexNormals();
      return g;
    };
    // plain meshes, not merged into vertex colour: they need their polygon offset to sit on the road
    const g = new THREE.Group();
    g.position.copy(toWorld(s, 0, 0));
    g.add(new THREE.Mesh(quad(uOut, uIn), green), new THREE.Mesh(quad(uIn, uIn + 0.12, 0.014), paint));
    g.children.forEach((m) => (m.receiveShadow = true));
    add(g);
  }
  // a bike painted every 20 m
  for (let s = sA + 8; s < sB - 2 && on(s); s += 20) {
    const g = roadGroup(s, (uIn + uOut) / 2, 0);
    g.position.y = H(s, (uIn + uOut) / 2) + 0.016;
    for (const z of [-0.35, 0.35]) {
      const w = new THREE.Mesh(new THREE.RingGeometry(0.19, 0.24, 16), paint);
      w.rotation.x = -Math.PI / 2;
      w.position.z = z;
      g.add(w);
    }
    for (const [len, z, yaw] of [[0.6, 0, 0], [0.42, 0.1, 0.9]] as const) {
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.05, len), paint);
      bar.rotation.set(-Math.PI / 2, 0, yaw);
      bar.position.z = z;
      g.add(bar);
    }
    add(g);
  }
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
    const st = G.crowd.tourist(s, side * 4.2, 'tourist', 0, 'Steward', 300);
    dressUp(st, 0xd8ff2a, 0x161616);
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
  stall(sD + 72, edgeR(sD + 72) - 2.4, 'haggis', 'PIES & BOVRIL', ['#c4161c', '#f4ecd8']);
  for (let s = sD + 40, k = 0; s < sEnd - 20 && on(s); s += 3.6, k++) coneProp(s, (k % 2 ? 1 : -1) * 1.6);
  for (let k = 0; k < 6; k++) football(sD + 90 + r() * 10, (r() - 0.5) * 8);
  // and one for the highlights reel, just before the statue
  kicker(sEnd - 14, 3.2, 3.2, 0.7, ['HIGHLIGHTS', 'REEL'], 0.95);

  // the new tram line down the middle, nearly finished (honest)
  const rail = color(0x6b6b6b, 0.3, 0.8);
  for (let s = MARKS.leithwalk + 4; s < Math.min(MARKS.foot - 4, LIMIT); s += 6) {
    const g = roadGroup(s + 3, 0, 0);
    for (const d of [-0.72, 0.72]) g.add(bx(0.08, 0.05, 6.05, rail, -d, 0.0, 0));
    add(g);
  }
}

// =====================================================================
// 10. Foot of the Walk: Queen Victoria
// =====================================================================
function queenVictoria(s: number, u: number) {
  if (!on(s)) return;
  const bronze = color(0x4e5d4a, 0.42, 0.7);
  const plinthH = 2.6;
  // the Queen in bronze: a bell of skirts, a veil down her back, a wee crown, orb and sceptre
  const fig = model('victoria', () => {
    const p = new Parts();
    const gold = M.gold();
    const folds = (a: number, v: number) => 1 + 0.035 * Math.sin(a * 10) * (1 - v);
    p.add(loft([{ t: -1.3, w: 0.76, d: [0.68, 0.9] }, { t: -1.1, w: 0.72, d: [0.64, 0.84] }, { t: -0.3, w: 0.42, d: [0.36, 0.44] }, { t: 0.0, w: 0.26, d: [0.2, 0.22] }], { seg: mq(24, 10), sub: 1, mod: folds }), bronze);
    p.add(loft([{ t: -0.02, w: 0.25, d: [0.2, 0.2] }, { t: 0.3, w: 0.33, d: [0.25, 0.22] }, { t: 0.52, w: 0.36, d: [0.2, 0.2] }, { t: 0.62, w: 0.14, d: 0.12 }], { seg: mq(16, 8), sub: 1, cap: 'round' }), bronze);
    for (const z of [1, -1]) p.add(pipe([[0, 0.5, z * 0.34], [0.1, 0.2, z * 0.4], [0.3, 0.14, z * 0.3]], [0.1, 0.085, 0.06], { curve: true, seg: mq(8, 5) }), bronze);
    p.add(ball(0.16, mq(14, 8), 1.15), bronze, [0.02, 0.86, 0]);
    p.add(ball(0.09, 8), bronze, [-0.13, 0.9, 0]);
    p.add(loft([{ t: -0.2, w: 0.3, d: [0.02, 0.1] }, { t: 0.5, w: 0.24, d: [0.02, 0.1] }, { t: 0.98, w: 0.12, d: [0.02, 0.08] }], { seg: mq(10, 6), sub: 1, cap: 'round' }), bronze, [-0.18, 0, 0]);
    p.add(lathe([[0.1, 1.0], [0.12, 1.04], [0.1, 1.12], [0.125, 1.17], [0.0001, 1.2]], mq(10, 6), { cap: 'none' }), gold, [0.02, 0, 0]);
    p.add(mcyl(0.02, 0.02, 0.95, 6), bronze, [0.33, 0.42, 0.3], [0, 0, -0.18]);
    p.add(ball(0.05, 8), gold, [0.415, 0.89, 0.3]);
    p.add(ball(0.075, mq(10, 6)), gold, [0.33, 0.2, -0.3]);
    p.add(rbox(0.018, 0.09, 0.018, 0.005), gold, [0.33, 0.31, -0.3]);
    p.add(rbox(0.018, 0.018, 0.06, 0.005), gold, [0.33, 0.32, -0.3]);
    return p.build();
  });
  const statue = G.destruction.add(toWorld(s, u, plinthH + 1.3), theta(s), [0.6, 1.3, 0.6], {
    visual: fig, density: 1100, release: 9999, points: 2500, label: 'Queen Victoria', sound: 'metal', fracture: [1, 3, 1], fractureLoad: 600,
  });
  const pg = roadGroup(s, u, 0);
  pg.add(F.plinthModel(1.7, plinthH, 0xa89a94));
  const plaque = F.plaqueModel(signTex(['VICTORIA R.I.', '1819 – 1901', 'not amused'], '#7a5c1e', '#f2dc98', 256, 160, 'Georgia'), 1.06, 0.66);
  plaque.position.set(0.8, 1.32, 0);
  plaque.rotation.y = Math.PI / 2;
  pg.add(plaque);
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
  for (let s = sA; s < sB; s += 2) {
    const s2 = Math.min(sB, s + 2);
    const A = toWorld(s, edgeR(s) + 0.25, 0), B = toWorld(s2, edgeR(s2) + 0.25, 0);
    const d = B.clone().sub(A).setY(0);
    const len = d.length();
    const yaw = Math.atan2(d.x, d.z);
    const c = A.clone().add(B).multiplyScalar(0.5);
    const top = (A.y + B.y) / 2 + 0.55;
    const h = top - (Road.SEA_Y - 3.5);
    // coursed stone up to a run of rounded copes
    const cope = 0.15, m = new THREE.Group(), face = new THREE.Mesh(sbox(0.5, h - cope, len + 0.04), M.stone(30, 44, 92));
    face.position.y = -cope - (h - cope) / 2;
    const top_ = F.copingModel(len + 0.02, 0.66, cope, 0x9a9184, 2);
    top_.position.y = -cope;
    m.add(face, top_);
    m.position.set(c.x, top, c.z);
    m.rotation.y = yaw;
    add(m);
    const qq = yawQ(yaw);
    G.physics.world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.25, 0.4, len / 2 + 0.03).setTranslation(c.x, top - 0.4, c.z).setRotation({ x: qq.x, y: qq.y, z: qq.z, w: qq.w }).setFriction(0.1),
      body,
    );
  }
  for (let s = sA + 6; s < sB - 10; s += 22) G.crowd.pigeons(s, edgeR(s) - 1.0, 6, true);
  for (let s = sA + 12; s < sB - 14; s += 26) bench(s, edgeR(s) - 1.0);

  // golden hour on Starbank: influencers lined up along the sea wall with the Forth behind them,
  // and a few braver ones out in the road for the better angle
  const posers: { scored: boolean }[] = [];
  const pr = rng(1432);
  for (let i = 0, s = sA + 3; s < sB - 12; i++, s += 6.5 + pr() * 3) {
    const inRoad = i % 3 === 2;
    const u = inRoad ? 0.6 + pr() * 2.6 : edgeR(s) - 1.1 - pr() * 0.5;
    if (!inRoad && posers.length && Math.abs(((s - sA - 12) % 26) - 0) < 1.6) continue; // not on a bench
    const t = G.crowd.tourist(s, u, 'influencer', 0, 'Influencer', 150);
    // backs to the sea, phones out towards the road (and whatever's coming down it)
    const f = right(s).multiplyScalar(-1).addScaledVector(forward(s), (pr() - 0.5) * 0.8);
    t.faceYaw = Math.atan2(-f.z, f.x);
    posers.push(t);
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
  const sEnd = MARKS.end - 1.5;
  staticRamp(sEnd - 6.5, sEnd, -HALF_ROAD - 0.6, HALF_ROAD + 0.6, 1.25, F.slipwayModel);
  for (const u of [-HALF_ROAD - 0.85, HALF_ROAD + 0.85]) {
    const g = roadGroup(sEnd - 0.3, u, 0);
    g.add(F.mooringModel());
    add(g);
  }
  const sg = roadGroup(sEnd - 10, -(HALF_ROAD + 1.4), 0);
  sg.add(F.siteSign(signTex(['SLIPWAY', 'NO VEHICLES', '(SERIOUSLY)'], '#f4f1e6', '#c4161c', 256, 192), 1.3, 0.98, 0, 1.75));
  add(sg);
  for (let u = -4; u <= 4; u += 2.3) barrier(sEnd - 12, u);
  // a harbour wall on the left of the slipway
  for (let s = Road.WALL_S1 - 1; s < MARKS.end + 6; s += 4) {
    const g = roadGroup(s + 2, -(edgeL(s) + 0.6), 0);
    const hw = new THREE.Mesh(sbox(1.2, 3.1, 4.1), M.stone(30, 44, 94));
    hw.position.y = 0.75;
    const cope = F.copingModel(4.1, 1.36, 0.2, 0x9a9184, 3);
    cope.position.y = 2.3;
    g.add(hw, cope);
    add(g);
    staticBox(s + 2, -(edgeL(s) + 0.6), baseH(s) + 0.9, 0.6, 1.6, 2.05);
  }
  // banner over the end of the road
  const bg = roadGroup(sEnd - 4, 0, 0);
  bg.add(F.gantryModel(-6.6, 6.6, 6.35, signTex(['THE FIRTH OF FORTH · END OF THE ROAD · MIND THE GAP'], '#14284a', '#fff', 1024, 96), { by: 5.4, bw: 12.4, bh: 1.28 }));
  add(bg);
}

/** A chop on the Forth: a tiling normal map, from a dozen waves going different ways. */
function seaTex() {
  const N = 256, r = rng(1859), px = new Uint8Array(N * N * 4), T = Math.PI * 2;
  const waves = Array.from({ length: 16 }, (_, i) => {
    const k = 2 + Math.floor(i * 1.3), a = (r() - 0.5) * 1.7 + 1.57;
    return { x: Math.round(Math.cos(a) * k), y: Math.round(Math.sin(a) * k), p: r() * T, h: 1 / (1.5 + i * 0.55) };
  });
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      let dx = 0, dy = 0;
      for (const w of waves) {
        const c = Math.cos(((x * w.x + y * w.y) / N) * T + w.p) * w.h;
        dx += c * w.x * 0.12;
        dy += c * w.y * 0.12;
      }
      const l = Math.hypot(dx, dy, 1), i = (y * N + x) * 4;
      px[i] = (-dx / l) * 127.5 + 127.5;
      px[i + 1] = (-dy / l) * 127.5 + 127.5;
      px[i + 2] = (1 / l) * 127.5 + 127.5;
      px[i + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(px, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.repeat.set(4000 / 14, 4000 / 14);
  t.needsUpdate = true;
  return t;
}

/** The Firth of Forth: a sea plane beyond the Starbank sea wall and past the end of the road. */
function sea(scene: THREE.Scene) {
  const mat = new THREE.MeshStandardMaterial({ color: XMAS ? 0x24364c : 0x5f7f8f, roughness: XMAS ? 0.3 : 0.25, metalness: 0.2 });
  mat.userData.win = 'sea';
  mat.normalMap = seaTex();
  mat.normalScale.set(0.55, 0.55);
  const s0 = Road.SEA_S0;
  const n = right(s0 + 30);
  const along = forward(s0 + 30);
  const P = toWorld(s0 + 30, edgeR(s0 + 30) + 0.45, 0);
  const W = 4000;
  // half-plane to the right of Starbank Road
  const a = new THREE.Mesh(new THREE.PlaneGeometry(W, W), mat);
  a.rotation.x = -Math.PI / 2;
  a.position.copy(P).addScaledVector(n, W / 2);
  a.position.y = Road.SEA_Y;
  a.rotation.z = Math.atan2(along.x, along.z);
  a.receiveShadow = true;
  scene.add(a);
  // and everything past the end of the slipway
  const e = MARKS.end;
  const fe = forward(e);
  const E = toWorld(e - 1, 0, 0);
  const b = new THREE.Mesh(new THREE.PlaneGeometry(W, W), mat);
  b.rotation.x = -Math.PI / 2;
  b.position.copy(E).addScaledVector(fe, W / 2);
  b.position.y = Road.SEA_Y - 0.01;
  b.rotation.z = Math.atan2(fe.x, fe.z);
  scene.add(b);
  // a few wave crests that bob
  const crest = dry(() => color(0xe8f0f2, 0.6));
  const waves: THREE.Mesh[] = [], crestShape = F.crestGeo();
  for (let i = 0; i < 40; i++) {
    const m = new THREE.Mesh(crestShape, crest);
    m.scale.set(1.6 + Math.random() * 2.6, 1, 0.5 + Math.random() * 0.5);
    m.position.copy(P).addScaledVector(n, 6 + Math.random() * 120).addScaledVector(along, (Math.random() - 0.3) * 160);
    m.position.y = Road.SEA_Y + 0.05;
    m.rotation.y = Math.atan2(along.x, along.z) + Math.PI / 2;
    scene.add(m);
    waves.push(m);
  }
  let t = 0;
  G.updaters.push((dt) => {
    t += dt;
    mat.normalMap!.offset.set(t * 0.012, t * 0.03);
    waves.forEach((w, i) => (w.position.y = Road.SEA_Y + 0.05 + Math.sin(t * 1.3 + i) * 0.08));
  });
  // is a world point out in the water?
  return (x: number, z: number) => {
    const p = new THREE.Vector3(x, 0, z);
    const d1 = p.clone().sub(P).dot(n);
    const d2 = p.clone().sub(E).dot(fe);
    return d1 > -2 || d2 > -2;
  };
}

// =====================================================================
// the tour
// =====================================================================
const TOUR_LONG: TourInfo[] = [
  { ...RM_TOUR[0], blurb: 'The Royal Mile is closed for roadworks, so today it\'s the long way round. Line up and give it the Big Boot™.' },
  RM_TOUR[1],
  RM_TOUR[2],
  { name: 'Diversion: George IV Bridge', pts: 'PORTALOO 800 · DIVERSION SIGNS', blurb: 'The Royal Mile is shut. Hard right down George IV Bridge, and mind the portaloo. Somebody is in it.', s: JOIN_S + 6, cam: [JOIN_S - 16, -1.5, 4], look: [JOIN_S + 12, -5, 1.5] },
  { name: 'Victoria Street', pts: 'BROOM BROOM 1,200 · TERRACE', blurb: 'The painted curve down to the Grassmarket. Scatter the brooms outside the broom shop.', s: 0, cam: [0, -2, 3.5], look: [0, 7, 1.2] },
  { name: 'The Grassmarket', pts: "ROUND'S ON YOU 1,500 · TERRACE TRASHED 2,000 · ENGINES ON", blurb: "Half of it's pedestrianised: café terraces, a market and the Covenanters' Memorial on the square, a beer garden across the road. Engines fire up here: from now on it's uphill or flat.", s: 0, cam: [0, -3, 4], look: [0, 6, 1] },
  { name: "King's Stables Road", pts: 'TRAFFIC WARDEN 2,500 · PARKED CARS 400', blurb: 'Climb under the castle rock. The warden is ticketing everything. Return the favour.', s: 0, cam: [0, 2, 3], look: [0, -6, 1] },
  { name: 'The Caledonian', pts: 'HOTEL DOORMAN 500', blurb: 'Round the West End past the big red Caley, and on to Princes Street.', s: 0, cam: [0, 2, 4], look: [0, -12, 8] },
  { name: 'Princes Street Christmas Market', pts: 'BIG WHEEL 4,000 · TRAM-BOOZLED 3,000', blurb: 'Knock the big wheel off its legs and watch it roll down Princes Street. And look out for the tram.', s: 0, cam: [0, 0, 4.5], look: [0, 9, 6] },
  { name: 'The Scott Monument', pts: 'SIGHTSEEING ONLY', blurb: 'A 61-metre gothic rocket. You cannot reach it. Please stop trying.', s: 0, cam: [0, 3, 4], look: [0, 28, 24] },
  { name: 'The Balmoral Clock', pts: 'ALWAYS 3 MINUTES FAST', blurb: 'The East End, and the corner of the Balmoral. Leith Walk lies beyond.', s: 0, cam: [0, -1, 4], look: [0, 16, 22] },
  { name: 'The Walnut Whip', pts: 'LOCAL LANDMARK (DISPUTED)', blurb: 'Down Leith Street past the bronze ribbon hotel. Nobody calls it anything else.', s: 0, cam: [0, -4, 7], look: [0, 18, 28] },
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
  at(4, MARKS.victoria + 26, 16, 2);
  at(5, MARKS.grassmarket + 30, 16, 2);
  at(6, MARKS.ksrbend + 16, 18, 4);
  at(7, MARKS.westend + 22, 20, 6);
  at(8, MARKS.princes + 120, 26, 24);
  at(9, MARKS.princes + 210, 14, 4);
  at(10, MARKS.eastend - 4, 16, 10);
  at(11, MARKS.leithst + 30, 34, 0);
  at(12, MARKS.leithwalk + 40, 22, 20);
  at(13, MARKS.foot + 8, 14, 0);
  at(14, Road.SEA_S0 + 12, 12, 0);
  at(15, MARKS.end - 6, 16, 14);
  return t.filter((x) => x.s <= Road.FINISH_S + 12);
}

// =====================================================================
// street styles per stretch
// =====================================================================
function styleAt(s: number): StreetStyle {
  const m = MARKS;
  if (s < m.victoria) return {};
  if (s < m.westbow) return { tints: VIC_TINTS, hMin: 9, hMax: 14, names: VIC_NAMES };
  if (s < m.westport + 6) return { tints: [0xd8c8a8, 0xb8a080, 0xe8dcc0, 0x9a7e60], hMin: 10, hMax: 16, names: ['THE LAST DROP', 'THE WHITE HART INN', 'THE BEEHIVE INN', "MAGGIE DICKSON'S", 'THE BLACK BULL', "FIDDLER'S ARMS", 'THE BOW BAR', 'GRASSMARKET GRILL'] };
  if (s < m.lothian) return { hMin: 6, hMax: 10, names: ["KING'S STABLES LIVERY", 'CASTLE CAR PARK', 'ST CUTHBERT\'S HALL'] };
  if (s < m.westend) return { hMin: 16, hMax: 22, names: ['USHER HALL BOX OFFICE', 'THE TRAVERSE BAR', 'FILMHOUSE', 'LOTHIAN ROAD CHIPPY', 'THE SHAKESPEARE'] };
  if (s < m.princes) return { tints: [0xc07055, 0xb5604a], hMin: 20, hMax: 24, names: ['THE CALEDONIAN', 'THE CALEDONIAN', 'PEACOCK ALLEY'] };
  if (s < m.eastend + 10) return { tints: [0xf0ebe0, 0xd8d0c0, 0xc8c0b0], hMin: 18, hMax: 26, names: ["MACSPORRAN'S DEPARTMENT STORE", 'THE KILTED MILE', 'TARTAN & TWEED', 'SHORTBREAD SUPERSTORE', 'GRAND HOTEL', 'BANK OF CALEDONIA', 'BOOKS & BAGPIPES'] };
  if (s < m.leithwalk) return { tints: [0xd0d0d0, 0xbfbab4], hMin: 14, hMax: 22, names: ['ST JAMES QUARTER', 'PLAYHOUSE THEATRE', 'OMNI CENTRE'] };
  if (s < m.newhaven) return { tints: [0x9a9590, 0xb0aba5, 0x8f8a84], hMin: 12, hMax: 17, names: ['LEITH WALK FISH BAR', 'PIER PLACE KEBABS', 'CURL UP & DYE', 'POLISH DELI', 'BOOKIES', 'VINTAGE FURNITURE', 'TATTOO PARLOUR', 'CHARITY SHOP', 'THE WINDSOR BAR'] };
  return { tints: [0xe8dcc0, 0xd8ccb0, 0xf0e8d8], hMin: 7, hMax: 10, names: ['NEWHAVEN FISH MARKET', 'THE OLD CHAIN PIER', 'STARBANK INN', 'HARBOUR CHIPPY'] };
}

// =====================================================================
// build it
// =====================================================================
export function buildDiversion(tier: number): Level {
  LIMIT = Road.S_MAX - 2;
  MOUTHS.length = 0;
  plainFronts.length = 0; // the Fringe stage is only on the Royal Mile
  const m = MARKS;
  const sTo = tier >= 4 ? m.end : Road.S_MAX - 1;
  const R = (side: 1 | -1, s0: number, s1: number): Reserved => ({ side, s0, s1 });
  const reserved: Reserved[] = [
    R(1, 36, 56),
    R(-1, 88, 106),
    // side streets (left)
    R(-1, RM_MOUTH[0], RM_MOUTH[1]),
    R(-1, m.grassmarket + 7, m.grassmarket + 17),
    R(-1, m.westport + 5, m.westport + 15),
    R(-1, m.lothian + 10, m.lothian + 20),
    R(-1, m.princes + 48, m.princes + 58),
    R(-1, m.princes + 108, m.princes + 118),
    R(-1, m.princes + 168, m.princes + 178),
    R(-1, m.princes + 238, m.princes + 248),
    R(-1, m.leithwalk + 115, m.leithwalk + 125),
    R(-1, m.leithwalk + 225, m.leithwalk + 235),
    R(-1, m.junctionst + 40, m.junctionst + 50),
    // Victoria Terrace (built as a set piece)
    R(-1, m.victoria + 5, m.westbow - 3),
    // right-hand side
    R(1, m.victoria + 19, m.victoria + 33), // broom shop
    R(1, m.westport + 3, m.lothian + 4), // castle cliff
    R(1, m.princes + GARDEN_START - 1, m.eastend), // gardens (buildings on the Lothian Road corner before them)
    R(1, m.eastend, m.eastend + 22), // the Balmoral
    R(1, m.leithst + 12, m.leithst + 48), // walnut whip
    R(1, m.leithwalk + 85, m.leithwalk + 95),
    R(1, m.leithwalk + 185, m.leithwalk + 195),
    R(1, m.foot + 18, m.foot + 28),
    R(1, Road.SEA_S0 - 1, m.end + 20), // the sea
  ];
  buildStreet(reserved, -4, sTo, styleAt);
  guideWalls(-4, Road.WALL_S1, [-1]);
  guideWalls(-4, Math.min(Road.WALL_S1, Road.SEA_S0), [1]);

  // the Royal Mile end
  SP.castleEsplanade({ castle: false });
  castleHill();
  SP.whiskyPyramid(47, 1.0);
  SP.piperAndTartan(96);
  scaffold(66, 74, -6.7, 6);
  diversionJunction();

  // side streets, all shut
  blocked(m.grassmarket + 7, -1, 'CANDLEMAKER ROW', undefined, 10);
  blocked(m.westport + 5, -1, 'WEST PORT', undefined, 10);
  blocked(m.lothian + 10, -1, 'BREAD STREET', undefined, 10);
  blocked(m.princes + 48, -1, 'CASTLE STREET', undefined, 10);
  blocked(m.princes + 108, -1, 'FREDERICK STREET', undefined, 10);
  blocked(m.princes + 168, -1, 'HANOVER STREET', undefined, 10);
  blocked(m.princes + 238, -1, 'ST ANDREW STREET', undefined, 10);
  blocked(m.leithwalk + 85, 1, 'DALMENY STREET', undefined, 10);
  blocked(m.leithwalk + 115, -1, 'PILRIG STREET', undefined, 10);
  blocked(m.leithwalk + 185, 1, 'IONA STREET', undefined, 10);
  blocked(m.leithwalk + 225, -1, 'ALBERT STREET', undefined, 10);
  blocked(m.foot + 18, 1, 'CONSTITUTION STREET', forward(m.foot - 4), 10);
  blocked(m.junctionst + 40, -1, 'FERRY ROAD', undefined, 10);

  victoriaStreet();
  grassmarket();
  // SKOOSH at the start of the two long runs: across the Grassmarket, and down Leith Walk
  skooshCan(m.grassmarket + 4, 0);
  // nods to the local games industry: wee marchers, the polis (with a wanted level), arcade cabinets
  policeCar(JOIN_S - 8, -4.3); // directing the diversion, naturally
  policeBox(m.victoria + 44, edgeR(m.victoria + 44) - 1.0);
  marchers(m.grassmarket + 84, 8);
  policeCar(m.grassmarket + 92, -(edgeL(m.grassmarket + 92) - 1.4));
  arcadeCabinet(m.victoria + 14, edgeR(m.victoria + 14) - 0.8);
  // buskers out by the kerb: a mime and a piper on each stretch
  const busker = (s: number, side: number, kind: 'mime' | 'piper') => G.crowd.tourist(s, side * ((side > 0 ? edgeR(s) : edgeL(s)) - 1.6), kind);
  busker(m.grassmarket + 40, 1, 'mime');
  busker(m.grassmarket + 120, -1, 'piper');
  if (tier >= 3) {
    busker(m.princes + 100, 1, 'piper');
    busker(m.princes + 150, -1, 'mime');
    kingsStables();
    policeCar(m.ksr + 64, 3.4); // booking the parked cars
    policeBox(m.princes + 62, -(edgeL(m.princes + 62) - 1.2));
    marchers(m.princes + 196, 8);
    caledonian();
    princesGardens(LIMIT);
    scottMonument(m.princes + 210, 30);
    christmasMarket();
    tram();
    balmoral();
  }
  let isSea = (_x: number, _z: number) => false;
  if (tier >= 4) {
    busker(m.leithwalk + 250, 1, 'piper');
    busker(m.junctionst + 10, 1, 'mime');
    walnutWhip();
    matchDay();
    derby();
    // the polis are at the derby too
    policeCar(m.leithwalk + DERBY_AT - 30, edgeR(m.leithwalk + DERBY_AT - 30) - 1.6);
    policeBox(m.leithwalk + 22 + 3 * 44 + 26, -(edgeL(m.leithwalk + 180) - 1.2));
    arcadeCabinet(m.leithwalk + 66, -(edgeL(m.leithwalk + 66) - 0.8));
    marchers(m.junctionst + 30, 7);
    skooshCan(m.leithwalk + 6, 0);
    queenVictoria(m.foot + 8, 6.3);
    shore();
    isSea = sea(G.scene);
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
  scatterAlong(-4, JOIN_S - 2, [[-60, 6], [38, 56], [88, 106]]);
  scatterAlong(JOIN_S + 16, sTo - 6, [
    ...signs,
    [m.victoria + 18, m.victoria + 34],
    [m.grassmarket + 18, m.grassmarket + 56],
    [m.grassmarket + 60, m.grassmarket + 72],
    [Road.ENGINE_S - 3, Road.ENGINE_S + 3],
    [m.princes + 90, m.princes + 150],
    [m.leithwalk + 18, m.foot - 18],
    [m.foot, m.foot + 16],
    [m.end - 22, m.end + 10],
    [Road.FINISH_S - 10, Road.FINISH_S + 20],
  ], false, [[m.grassmarket - 4, m.westport + 4]]);

  const tour = longTour();
  const keepOut = (x: number, z: number) => {
    if (isSea(x, z)) return true;
    const r = toRoad(x, z);
    // Princes Street Gardens and the castle crags stay green/rocky
    if (tier >= 3 && inGardens(x, z)) return true;
    if (r.s > m.westport && r.s < m.lothian && r.u > 0 && r.u < 40) return true;
    return false;
  };
  const name = ['The Royal Mile', 'The Grassmarket Diversion', 'Up to Princes Street', 'Leith Walk & the Shore'][tier - 1];
  return { name, tour, stops: tourStops(tour), keepOut };
}

export { H, HALF_STREET, toWorldAbs };
