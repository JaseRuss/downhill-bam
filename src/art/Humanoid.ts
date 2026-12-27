import * as THREE from 'three';
import { M, color } from './Materials';
import { ball, cyl, enc, extrude, lathe, loft, matrix, model, Parts, pipe, placed, Place, q, rbox, Ring, V3 } from './Model';
import { forgetPieces, hasPart, join, peopleMat, peopleMeta, piece, Piece } from './People';
import { XMAS } from '../season/Season';
import { dry, dryOf } from '../season/Winter';

/**
 * Shared character builder. Figures face +X, Z is the lateral axis, feet sit at y = 0.
 *
 * A figure is one skinned mesh put together from the wardrobe in People.ts (a top, something below
 * the waist, shoes, a head, hair) plus a hat and whatever they carry. Pieces are shared; each
 * person only owns their colours. Height and build are applied through the skeleton, so one
 * wardrobe fits everybody. Every joint is a bone and can be posed: shoulders and hips rotate about
 * Z to swing limbs forward (+) and back (-).
 */
export type LegStyle = 'kilt' | 'trousers' | 'shorts' | 'skirt' | 'robe';
export type HatStyle = 'tam' | 'bucket' | 'cap' | 'feather' | 'top' | 'beret' | 'santa' | 'bobble' | null;
export type HairStyle = 'short' | 'wild' | 'bald' | 'long' | 'bun';
export type TopStyle = 'tee' | 'long' | 'shirt' | 'jacket' | 'suit' | 'coat';

export interface Outfit {
  skin: THREE.Material;
  shirt: THREE.Material;
  longSleeves?: boolean;
  legs: LegStyle;
  legMat: THREE.Material;
  socks?: THREE.Material;
  shoes: THREE.Material;
  hair?: THREE.Material;
  hairStyle?: HairStyle;
  beard?: THREE.Material;
  hat?: HatStyle;
  hatMat?: THREE.Material;
  gloves?: THREE.Material;
  build?: number; // 0.85 skinny … 1.25 hefty
  height?: number; // metres
  sex?: 'm' | 'f';
  /** What's on top (a T-shirt or a jumper if it doesn't say), and what shows at the neck of a jacket. */
  top?: TopStyle;
  inner?: THREE.Material;
  /** Smart shoes rather than trainers. */
  smart?: boolean;
  /** Tights under a skirt. */
  tights?: THREE.Material;
  /** Something will go on this head later (a helmet, a wizard's hat), so keep the hair out of its way. */
  covered?: boolean;
  /** How far the left and right hands are closed: 0.7 hangs easy, 1.1 round a phone, 2.4 a fist round a stick. */
  grip?: [number, number];
  /** A particular face or haircut from the wardrobe. */
  face?: string;
  cut?: string;
}

export interface Rig {
  root: THREE.Group;
  pelvis: THREE.Bone;
  chest: THREE.Bone;
  head: THREE.Bone;
  hat: THREE.Object3D | null;
  shoulderL: THREE.Bone;
  shoulderR: THREE.Bone;
  elbowL: THREE.Bone;
  elbowR: THREE.Bone;
  hipL: THREE.Bone;
  hipR: THREE.Bone;
  kneeL: THREE.Bone;
  kneeR: THREE.Bone;
  kilt: THREE.Mesh | null;
  height: number;
  /** The figure itself, head to toe. */
  body: THREE.SkinnedMesh;
  /** Everything needed to rebuild the figure at another level of detail. */
  bones: THREE.Bone[];
  inv: THREE.Matrix4[];
  pal: THREE.Color[];
  outfit: Outfit;
}

// Segment lengths for a 1.75 m figure (tools/people/body.py stands the wardrobe on the same ones).
export const D = {
  shin: 0.42, thigh: 0.42, foot: 0.07, pelvisY: 0.95, abdomen: 0.2, chest: 0.3,
  neck: 0.08, headR: 0.112, upperArm: 0.27, forearm: 0.26, hand: 0.09, shoulderW: 0.17, hipW: 0.095,
  /** How far below the top of the chest, and how far out from its side, the shoulder joint is. */
  shoulderDrop: 0.065, shoulderOut: 0.012,
};

const TAU = Math.PI * 2;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Angle from straight ahead, 0..π. */
const off = (a: number) => Math.abs(a > Math.PI ? a - TAU : a);

// ------------------------------------------------------------------ skeleton
const PELVIS = 0, CHEST = 1, HEAD = 2, SH_L = 3, EL_L = 4, SH_R = 5, EL_R = 6, HIP_L = 7, KN_L = 8, HIP_R = 9, KN_R = 10;
const PARENT = [-1, PELVIS, CHEST, CHEST, SH_L, CHEST, SH_R, PELVIS, HIP_L, PELVIS, HIP_R];
/** How much of the build each bone takes: the trunk and upper limbs all of it, forearms and shins half. */
const GIRTH = [1, 1, 0, 1, 0.5, 1, 0.5, 1, 0.5, 1, 0.5];

/** Where the joints are for a figure of this height scale and build. */
function layout(s: number, b: number) {
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const chestY = (D.pelvisY + D.abdomen) * s;
  const shY = chestY + (D.chest - D.shoulderDrop) * s, shZ = (D.shoulderW * b + D.shoulderOut) * s;
  const hipY = (D.pelvisY - 0.04) * s, hipZ = D.hipW * s * b;
  return [
    v(0, D.pelvisY * s, 0), v(0, chestY, 0), v(0, chestY + (D.chest + D.neck + D.headR * 0.95) * s, 0),
    v(0, shY, shZ), v(0, shY - D.upperArm * s, shZ), v(0, shY, -shZ), v(0, shY - D.upperArm * s, -shZ),
    v(0, hipY, hipZ), v(0, hipY - D.thigh * s, hipZ), v(0, hipY, -hipZ), v(0, hipY - D.thigh * s, -hipZ),
  ];
}
const J0 = layout(1, 1);
const SH_Y = J0[SH_L].y, SH_Z = J0[SH_L].z, EL_Y = J0[EL_L].y, HIP_Y = J0[HIP_L].y, HIP_Z = J0[HIP_L].z, KN_Y = J0[KN_L].y;
const WRIST_Y = EL_Y - D.forearm, ANKLE_Y = KN_Y - D.shin;

// ------------------------------------------------------------------ sculpting
/** What a vertex is made of; each person supplies a colour per slot. The order is tools/people/build.py's. */
const S = {
  skin: 0, shirt: 1, lower: 2, legs: 3, socks: 4, shoes: 5, sole: 6, hair: 7, beard: 8, hands: 9, white: 10, iris: 11,
  mouth: 12, lips: 13, brow: 14, belt: 15, metal: 16, leather: 17, flash: 18, robe: 19, collar: 20, teeth: 21, inner: 22, bare: 23, N: 24,
};

type Bind = number | ((x: number, y: number, z: number) => [number, number, number]);
interface AddOpts { shade?: number }

/** Gathers something modelled in code into a piece of the wardrobe, in the rest pose. */
class Sculpt {
  private pos: number[] = [];
  private nor: number[] = [];
  private slot: number[] = [];
  private shade: number[] = [];
  private bone: number[] = [];
  private w0: number[] = [];
  private idx: number[] = [];

  add(geo: THREE.BufferGeometry, slot: number, bind: Bind = 0, pos?: Place, rot?: V3 | null, scale?: number | V3 | null, o: AddOpts = {}) {
    const g = placed(geo, matrix(pos, rot, scale));
    const base = this.pos.length / 3;
    const p = g.getAttribute('position'), n = g.getAttribute('normal'), sh = g.getAttribute('shade');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      this.pos.push(x, y, z);
      this.nor.push(n.getX(i), n.getY(i), n.getZ(i));
      this.slot.push(slot);
      this.shade.push((sh ? sh.getX(i) : 1) * (o.shade ?? 1));
      const b = typeof bind === 'number' ? [bind, bind, 1] : bind(x, y, z);
      this.bone.push(b[0], b[1]);
      this.w0.push(b[2]);
    }
    const ix = g.index!.array;
    for (let i = 0; i < ix.length; i++) this.idx.push(ix[i] + base);
    return this;
  }

  finish(): Piece {
    const n = this.pos.length / 3, uv = new Float32Array(n * 2), at = peopleMeta().plain;
    for (let i = 0; i < n; i++) uv.set(at, i * 2);
    return {
      n, pos: Float32Array.from(this.pos), nor: Float32Array.from(this.nor), uv, slot: Uint8Array.from(this.slot), shade: Float32Array.from(this.shade),
      bone: Uint8Array.from(this.bone), w0: Float32Array.from(this.w0), index: n > 65535 ? Uint32Array.from(this.idx) : Uint16Array.from(this.idx),
    };
  }
}

const sculpts = new Map<string, Piece>();
function sculpted(key: string, make: () => Sculpt) {
  let t = sculpts.get(key);
  if (!t) sculpts.set(key, (t = make().finish()));
  return t;
}

/** Rings written in head radii (or any unit), scaled to metres. */
function unit(k: number, rings: Ring[]): Ring[] {
  return rings.map((r) => ({
    ...r, t: r.t * k, w: r.w * k, x: (r.x ?? 0) * k, z: (r.z ?? 0) * k,
    d: r.d === undefined ? undefined : Array.isArray(r.d) ? [r.d[0] * k, r.d[1] * k] : r.d * k,
  }));
}
/** The same rings moved sideways (limbs are sculpted on the left and mirrored). */
const side = (z: number, rings: Ring[]): Ring[] => rings.map((r) => ({ ...r, z }));
const grow = (k: number, rings: Ring[]): Ring[] =>
  rings.map((r) => ({ ...r, w: r.w + k, d: r.d === undefined ? undefined : Array.isArray(r.d) ? [r.d[0] + k, r.d[1] + k] : r.d + k }));

// ------------------------------------------------------------------ robes
const armBind: Bind = (_x, y, z) => [z > 0 ? SH_L : SH_R, z > 0 ? EL_L : EL_R, smooth(EL_Y - 0.035, EL_Y + 0.035, y)];
const trunkBind = (_x: number, y: number, _z: number): [number, number, number] => [CHEST, PELVIS, smooth(1.07, 1.22, y)];
const skirtBind = (_x: number, y: number, z: number): [number, number, number] => [PELVIS, z > 0 ? HIP_L : HIP_R, 1 - 0.55 * smooth(0.95, 0.2, y) * smooth(0.0, 0.12, Math.abs(z))];
type LoftO = NonNullable<Parameters<typeof loft>[1]>;

/** A long robe with bell sleeves: wizards, ghosts, the odd statue. */
function robePiece(cls: number, lod: 0 | 1) {
  return sculpted(`robe|${cls}|${lod}`, () => {
    const sc = new Sculpt();
    const lo = lod === 1, det = lo ? 0.4 : 1.15, sub = lo ? 0 : 1, cr = lo ? 180 : 60;
    const belly = cls === 2 ? 1 : 0, wst = 1 + 0.08 * belly - 0.07 * (cls === 0 ? 1 : 0), bf = 0.07 * belly - 0.008 * (cls === 0 ? 1 : 0);
    const folds = (a: number, v: number) => 1 + (0.05 * Math.sin(a * 9 + 0.8 * Math.sin(a * 2)) + 0.03 * Math.sin(a * 5 + 1.3)) * Math.max(0, 1 - v) ** 1.3;
    const all: Bind = (x, y, z) => (y > 1.06 ? trunkBind : skirtBind)(x, y, z);
    const hem = 0.66; // how far up (of the whole) the folds go
    sc.add(loft([
      { t: 0.05, w: 0.27, d: [0.25, 0.3], sh: 0.25 },
      { t: 0.055, w: 0.31, d: [0.29, 0.34], sh: 0.8 },
      { t: 0.45, w: 0.255, d: [0.225, 0.25] },
      { t: 0.8, w: 0.205, d: [0.17, 0.182], sh: 0.95 },
      { t: 0.97, w: 0.18, d: [0.142 + bf * 0.6, 0.144] },
      { t: 1.07, w: 0.168 * wst, d: [0.134 + bf, 0.124], sh: 0.94 },
      { t: 1.16, w: 0.166, d: [0.136 + bf, 0.12] },
      { t: 1.26, w: 0.182, d: [0.148 + bf * 0.5, 0.13] },
      { t: 1.34, w: 0.194, d: [0.15, 0.138] },
      { t: 1.385, w: 0.196, d: [0.136, 0.132] },
      { t: 1.42, w: 0.182, d: [0.118, 0.122] },
      { t: 1.45, w: 0.142, d: [0.1, 0.106] },
      { t: 1.478, w: 0.088, d: [0.08, 0.086] },
    ], { seg: q(56, 14, det), sub, n: 2.2, cap: ['flat', 'none'], crease: cr, mod: (a, v) => (v < hem ? folds(a, v / hem) : 1) * (v > 0.8 && off(a) < 0.1 + 0.32 * (v - 0.8) * 5 ? 0.95 : 1) }), S.robe, all);
    sc.add(ball(0.085, q(12, 6, det), 0.7, 0.9, 1.2), S.robe, CHEST, [-0.09, 1.44, 0], null, null, { shade: 0.9 });
    for (const m of [1, -1]) {
      sc.add(loft([
        { t: 0.86, w: 0.07, d: 0.066, sh: 0.3 },
        { t: 0.865, w: 0.085, d: 0.08, sh: 0.85 },
        { t: 0.98, w: 0.068, d: 0.064 },
        { t: EL_Y, w: 0.054, d: 0.056 },
        { t: 1.24, w: 0.057, d: 0.058 },
        { t: 1.33, w: 0.064, d: 0.066 },
        { t: SH_Y - 0.01, w: 0.066, d: 0.07 },
      ].map((r) => ({ ...r, z: SH_Z })), { seg: q(18, 6, det), sub, crease: cr, cap: ['none', 'round'], dome: 0.045 }), S.robe, armBind, null, null, [1, 1, m]);
    }
    return sc;
  });
}

// ------------------------------------------------------------------ hats
/** A hat, already placed for a head of height scale `s`: add it to the head bone. */
export function hatMesh(style: HatStyle, mat: THREE.Material | undefined, s = 1): THREE.Object3D | null {
  if (!style) return null;
  const m = dryOf(mat ?? M.black());
  const R = D.headR;
  const g = model(`hat|${style}|${m.uuid}`, () => dry(() => {
    const p = new Parts();
    const H = (rings: Ring[], o: LoftO = {}) => loft(unit(R, rings), { seg: q(22, 10), sub: 1, ...o });
    const at = (x: number, y: number, z: number): V3 => [x * R, y * R, z * R];
    switch (style) {
      case 'tam': {
        // a headband, a big floppy crown and a toorie on top
        p.add(H([{ t: -0.64, w: 0.93, d: [0.99, 1.07] }, { t: -0.3, w: 0.9, d: [0.96, 1.04] }], { sub: 0 }), color(0x14161c, 0.85));
        p.add(H([
          { t: -0.42, w: 0.92, d: [0.98, 1.06] },
          { t: -0.3, w: 1.4, d: [1.45, 1.5] },
          { t: -0.1, w: 1.7, d: [1.74, 1.8] },
          { t: 0.12, w: 1.56, d: [1.58, 1.66] },
          { t: 0.3, w: 1.0, d: 1.05 },
        ], { cap: ['flat', 'round'], dome: 0.12 * R, uv: [3, 0.6] }), m, at(-0.12, 0, 0.06), [0.12, 0, -0.14]);
        p.add(ball(0.3 * R, q(12, 6), 0.85), color(0xd7263d, 0.95), at(-0.2, 0.5, 0.1));
        break;
      }
      case 'bucket':
        p.add(H([{ t: -0.5, w: 0.96, d: [1.02, 1.1] }, { t: -0.1, w: 0.9, d: [0.95, 1.02] }, { t: 0.12, w: 0.78, d: [0.82, 0.88] }], { cap: ['flat', 'round'], dome: 0.08 * R }), m);
        p.add(H([{ t: -0.76, w: 1.56, d: 1.62 }, { t: -0.71, w: 1.6, d: 1.66 }, { t: -0.46, w: 0.98, d: [1.04, 1.12] }], { sub: 0 }), m, null, null, null, 0.92);
        break;
      case 'cap': {
        const seams = (a: number) => 1 - 0.012 * Math.max(0, Math.cos(a * 6)) ** 24;
        p.add(H([{ t: -0.52, w: 0.96, d: [1.02, 1.1] }, { t: -0.26, w: 0.96, d: [1.02, 1.08] }, { t: -0.02, w: 0.86, d: [0.9, 0.96] }, { t: 0.1, w: 0.62, d: [0.66, 0.7] }], { cap: ['flat', 'round'], dome: 0.05 * R, mod: seams, seg: q(48, 12) }), m);
        // the bill, bent down at the sides
        const NA = q(16, 7), NR = q(5, 2), bp: number[] = [], bi: number[] = [];
        for (const f of [0, 1]) for (let i = 0; i <= NA; i++) for (let k = 0; k <= NR; k++) {
          const a = ((i / NA) * 2 - 1) * 1.02, v = k / NR, inner = [Math.cos(a) * 1.0, Math.sin(a) * 0.95], reach = 0.66 * Math.sqrt(Math.max(0, 1 - (a / 1.02) ** 2));
          const x = inner[0] + v * reach, z = inner[1] * (1 - 0.04 * v);
          bp.push(x * R, (-0.47 - 0.16 * v - 0.34 * z * z * (0.55 + 0.45 * v) - f * 0.035) * R, z * R);
          if (i && k) { const b = f * (NA + 1) * (NR + 1) + i * (NR + 1) + k, c = b - NR - 1, t = [c - 1, c, b, c - 1, b, b - 1]; bi.push(...(f ? t.reverse() : t)); }
        }
        const bg = new THREE.BufferGeometry();
        bg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3));
        bg.setIndex(bi);
        bg.computeVertexNormals();
        p.add(bg, m, null, null, null, 0.92);
        p.add(ball(0.08 * R, 8, 0.6), m, at(-0.02, 0.13, 0));
        break;
      }
      case 'feather': {
        // a Highland feather bonnet: black and shaggy, diced band, white hackle
        const shag = (a: number, v: number) => 1 + 0.05 * Math.sin(a * 14 + v * 9) * Math.sin(v * 17 + a * 3);
        p.add(H([
          { t: -0.55, w: 1.0, d: [1.05, 1.12] },
          { t: -0.1, w: 1.14, d: [1.18, 1.24] },
          { t: 0.7, w: 1.28, d: [1.3, 1.36] },
          { t: 1.6, w: 1.24, d: 1.28 },
          { t: 2.3, w: 0.92, d: 0.96 },
        ], { cap: ['flat', 'round'], dome: 0.4 * R, mod: shag, seg: q(28, 10) }), color(0x111111, 0.95));
        p.add(H([{ t: -0.57, w: 1.03, d: [1.08, 1.15] }, { t: -0.26, w: 1.12, d: [1.16, 1.22] }], { sub: 0, uv: [4, 0.3], cap: 'none' }), M.tartan('red'));
        p.add(H([{ t: 0, w: 0.12 }, { t: 0.8, w: 0.3 }, { t: 1.7, w: 0.22 }, { t: 2.3, w: 0 }], { seg: 8 }), M.white(), at(0, -0.1, 1.18), [0.12, 0, 0]);
        break;
      }
      case 'top':
        p.add(lathe([[1.0, -0.31], [1.72, -0.3], [1.76, -0.24], [1.08, -0.2], [1.02, -0.19], [1.0, 1.0], [1.1, 2.0], [0, 2.0]].map(([r, y]) => [r * R, y * R] as [number, number]), q(24, 10)), m);
        p.add(cyl(1.04 * R, 1.04 * R, 0.26 * R, q(24, 10), true), color(0x3c3c40, 0.4), at(0, -0.05, 0));
        break;
      case 'santa': {
        // a fur trim, and a red cone that has given up halfway
        const fur = color(0xf6f6f4, 0.98), fluff = (a: number, v: number) => 1 + 0.035 * Math.sin(a * 13 + v * 7) * Math.sin(a * 7 - v * 5);
        p.add(H([{ t: -0.68, w: 1.04, d: [1.09, 1.18] }, { t: -0.58, w: 1.24, d: [1.29, 1.36] }, { t: -0.28, w: 1.24, d: [1.29, 1.36] }, { t: -0.16, w: 1.0, d: [1.05, 1.12] }], { mod: fluff }), fur);
        p.add(pipe([at(-0.03, -0.42, 0), at(-0.06, 0.06, 0.05), at(-0.12, 0.46, 0.3), at(-0.2, 0.55, 0.86), at(-0.27, 0.16, 1.34), at(-0.29, -0.32, 1.42)], [1.06, 1.0, 0.72, 0.46, 0.28, 0.14].map((k) => k * R), { curve: true, steps: q(4, 2), seg: q(18, 9) }), color(0xc4121a, 0.82));
        p.add(ball(0.25 * R, q(14, 6), 0.84), fur, at(-0.29, -0.5, 1.42));
        break;
      }
      case 'bobble': {
        // knitted, with a turn-up and a pom-pom
        const rib = (a: number) => 1 + 0.018 * Math.sin(a * 24);
        p.add(H([{ t: -0.6, w: 0.97, d: [1.02, 1.1] }, { t: -0.1, w: 0.97, d: [1.01, 1.08] }, { t: 0.28, w: 0.72, d: [0.76, 0.82] }], { cap: ['flat', 'round'], dome: 0.22 * R, mod: rib, seg: q(44, 12) }), m);
        p.add(H([{ t: -0.68, w: 1.02, d: [1.07, 1.15] }, { t: -0.6, w: 1.07, d: [1.12, 1.2] }, { t: -0.3, w: 1.07, d: [1.12, 1.2] }, { t: -0.24, w: 1.0, d: [1.05, 1.12] }], { mod: rib, seg: q(44, 12) }), color(0xf2efe8, 0.95));
        p.add(ball(0.34 * R, q(12, 6)), color(0xf2efe8, 0.98), at(-0.05, 0.66, 0));
        break;
      }
      case 'beret':
        p.add(H([
          { t: -0.5, w: 0.95, d: [1.0, 1.08] },
          { t: -0.36, w: 1.4, d: [1.4, 1.5] },
          { t: -0.2, w: 1.42, d: [1.42, 1.5] },
          { t: -0.08, w: 0.9, d: 0.95 },
        ], { cap: ['flat', 'round'], dome: 0.1 * R }), m, at(-0.05, 0.02, 0.22), [0.24, 0, -0.05]);
        p.add(cyl(0.03 * R, 0.04 * R, 0.14 * R, 6), m, at(-0.05, 0.1, 0.2));
        break;
    }
    return p.build();
  }));
  return seatHat(g, s);
}

/** Put something built in hat space (origin just above the crown, life size) on a head. */
export function seatHat<T extends THREE.Object3D>(g: T, s: number) {
  g.scale.set(0.95 * s, 1.24 * s, 0.84 * s);
  g.position.set(-0.002 * s, D.headR * 1.04 * s, 0);
  return g;
}

/** A pleated kilt, flat across the apron. Centred on its own origin so it can billow. */
function kiltMesh(mat: THREE.Material, s: number, b: number, cls: number) {
  const k = s * b;
  const bf = cls === 2 ? 0.055 : cls === 0 ? -0.008 : 0, wst = cls === 2 ? 1.08 : cls === 0 ? 0.93 : 1;
  const seg = q(56, 24) & ~1;
  const pleats = (a: number, v: number) => {
    if (off(a) < 0.95) return 1;
    const j = Math.round((a / TAU) * seg);
    return 1 + (j % 2 ? 0.035 : -0.035) * (0.3 + 0.7 * (1 - v));
  };
  const geo = loft([
    { t: -0.21 * s, w: 0.24 * k, d: [0.205 * k, 0.22 * k] },
    { t: -0.05 * s, w: 0.205 * k, d: [0.165 * k, 0.18 * k] },
    { t: 0.1 * s, w: 0.187 * k, d: [(0.138 + bf * 0.6) * k, 0.147 * k] },
    { t: 0.14 * s, w: 0.181 * k, d: [(0.129 + bf * 0.6) * k, 0.137 * k] },
    { t: 0.21 * s, w: 0.171 * wst * k, d: [(0.123 + bf) * k, 0.119 * k] },
  ], { seg, n: 2.4, cap: 'none', uv: [2, 0.5], mod: pleats, crease: 40 });
  const mesh = new THREE.Mesh(geo, dryOf(mat));
  mesh.castShadow = true;
  return mesh;
}

// ------------------------------------------------------------------ people
const WHITE = new THREE.Color(1, 1, 1);
const fixed = (hex: number) => new THREE.Color(hex);
const FIXED = {
  white: fixed(0xffffff), button: fixed(0x1c1a1a), black: fixed(0x161616), paleSole: fixed(0xd9d6cf), darkSole: fixed(0x1a1512), sock: fixed(0xe8e8e4), shirt: fixed(0xe4e6e8),
};
const lum = (c: THREE.Color) => c.r * 0.3 + c.g * 0.59 + c.b * 0.11;

/** One colour per slot, from the outfit's materials. */
function palette(o: Outfit, mono: boolean) {
  const c = (m?: THREE.Material) => ((m as any)?.color as THREE.Color | undefined) ?? WHITE;
  const pal: THREE.Color[] = new Array(S.N).fill(WHITE);
  const skin = c(o.skin);
  if (mono) return pal.fill(skin);
  // a patterned jumper has a colour of its own for its collar
  const shirt = o.shirt.userData.tint !== undefined ? new THREE.Color(o.shirt.userData.tint) : c(o.shirt), leg = c(o.legMat), shoe = c(o.shoes);
  const hair = o.hair ? c(o.hair) : o.beard ? c(o.beard) : FIXED.black;
  pal[S.skin] = skin;
  pal[S.shirt] = shirt;
  pal[S.collar] = shirt.clone().multiplyScalar(0.55);
  pal[S.inner] = o.inner ? c(o.inner) : FIXED.shirt;
  pal[S.legs] = leg;
  pal[S.robe] = leg;
  pal[S.socks] = o.tights ? c(o.tights) : o.socks ? c(o.socks) : FIXED.sock;
  pal[S.shoes] = shoe;
  pal[S.sole] = lum(shoe) > 0.2 ? FIXED.paleSole : FIXED.darkSole;
  pal[S.hair] = hair;
  pal[S.beard] = o.beard ? c(o.beard) : hair;
  pal[S.brow] = hair.clone().multiplyScalar(0.6);
  pal[S.hands] = c(o.gloves ?? o.skin);
  pal[S.bare] = o.tights ? c(o.tights) : skin;
  pal[S.leather] = FIXED.button;
  return pal;
}

/** Heads are life size. */
export const HEAD_K = 1;

/** Which face goes with this skin, and which haircut with this style: the same person every time for the same outfit. */
const FACES = { m: { pale: ['m0', 'm1', 'm2', 'm5'], mid: ['m4', 'm6'], dark: ['m3'] }, f: { pale: ['f0', 'f1', 'f2', 'f5'], mid: ['f4', 'f5'], dark: ['f3'] } };
export const CUTS: Record<'m' | 'f', Record<Exclude<HairStyle, 'bald'>, string[]>> = {
  m: { short: ['short', 'crop', 'swept', 'crop'], wild: ['tousled'], long: ['tousled'], bun: ['swept'] },
  f: { short: ['bob', 'fringe'], wild: ['long'], long: ['long', 'braid', 'ponytail'], bun: ['bun', 'ponytail'] },
};
const seedOf = (o: Outfit) => {
  const c = (m?: THREE.Material) => ((m as any)?.color as THREE.Color | undefined)?.getHex() ?? 7;
  return Math.abs((c(o.shirt) * 31 + c(o.hair) * 17 + c(o.legMat) * 7 + Math.round((o.height ?? 1.75) * 1e4) * 101 + Math.round((o.build ?? 1) * 1e3)) | 0);
};
export function lookOf(o: Outfit) {
  const seed = seedOf(o), sex = o.sex ?? (o.face ? peopleMeta().extra.sex[o.face] : 'm'), L = lum((o.skin as any).color ?? WHITE);
  const faces = FACES[sex][L < 0.17 ? 'dark' : L < 0.36 ? 'mid' : 'pale'];
  const face = o.face ?? faces[seed % faces.length];
  const style = (o.hair ? o.hairStyle ?? 'short' : 'bald') as HairStyle;
  const cuts = style === 'bald' ? null : CUTS[sex][style];
  const cut = o.cut ?? (cuts ? (face === 'm3' && style === 'short' ? 'afro' : cuts[(seed >> 3) % cuts.length]) : null);
  return { sex, face, cut };
}

/** Hair squashed flat under a hat. */
function hatHair(p: Piece): Piece {
  const pos = p.pos.slice(), y0 = J0[HEAD].y + 0.022;
  for (let i = 0; i < p.n; i++) {
    const y = pos[i * 3 + 1], t = smooth(0, 0.026, y - y0);
    if (t <= 0) continue;
    const x = pos[i * 3], z = pos[i * 3 + 2], r = Math.hypot(x / 0.1, z / 0.079), lim = 1 - 0.3 * smooth(0.066, 0.108, y - J0[HEAD].y), k = r > lim ? lim / r : 1; // hats close in towards the crown
    pos[i * 3] = x * (1 + (k - 1) * t);
    pos[i * 3 + 2] = z * (1 + (k - 1) * t);
    pos[i * 3 + 1] = Math.min(y, J0[HEAD].y + 0.106);
  }
  return { ...p, pos };
}

/** Hair long enough to reach the back lies on top of what's being worn, not half inside it. */
function overCollar(p: Piece, by: number): Piece {
  let pos: Float32Array | null = null;
  for (let i = 0; i < p.n; i++) {
    const x = p.pos[i * 3], y = p.pos[i * 3 + 1];
    if (y > 1.5 || x > 0.02) continue;
    pos ??= p.pos.slice();
    pos[i * 3] = x - by * smooth(1.5, 1.42, y) * smooth(0.02, -0.03, x);
  }
  return pos ? { ...p, pos } : p;
}

const tucks = new Map<Piece, Map<Piece, Piece>>();
/** Whatever's under a top's hem, drawn in so it can't poke through. */
function tuckedIn(top: Piece, low: Piece): Piece {
  let by = tucks.get(top);
  if (!by) tucks.set(top, (by = new Map()));
  let w = by.get(low);
  if (w) return w;
  const ys: number[] = [];
  for (let i = 0; i < top.n; i++) if (top.bone[i * 2] <= CHEST && top.slot[i] === S.shirt) ys.push(top.pos[i * 3 + 1]);
  const hem = ys.sort((a, b) => a - b)[Math.floor(ys.length * 0.02)] ?? 2, pos = low.pos.slice();
  for (let i = 0; i < low.n; i++) {
    const k = 1 - 0.13 * smooth(hem - 0.025, hem + 0.035, pos[i * 3 + 1]);
    pos[i * 3] = (pos[i * 3] - 0.01) * k + 0.01;
    pos[i * 3 + 2] *= k;
  }
  by.set(low, (w = { ...low, pos }));
  return w;
}

/** Closes the hands: each finger rolls up towards the palm, and the thumb comes over to meet them. */
function closed(t: Piece, grip: [number, number]): Piece {
  const pos = t.pos.slice(), nor = t.nor.slice(), knuckle = WRIST_Y - 0.083;
  for (const side of [1, -1]) {
    const much = side > 0 ? grip[0] : grip[1], bone = side > 0 ? EL_L : EL_R, hand: number[] = [];
    let low = 9, zk = 0, n = 0, zt = 0, m = 0;
    for (let i = 0; i < t.n; i++) if (t.slot[i] === S.skin && t.bone[i * 2] === bone && pos[i * 3 + 1] < WRIST_Y + 0.01) hand.push(i), (low = Math.min(low, pos[i * 3 + 1]));
    for (const i of hand) {
      if (Math.abs(pos[i * 3 + 1] - knuckle) < 0.02 && pos[i * 3] < 0.036) (zk += pos[i * 3 + 2]), n++;
      if (pos[i * 3 + 1] < low + 0.02) (zt += pos[i * 3 + 2]), m++;
    }
    if (!n || !m) continue;
    zk /= n;
    zt /= m;
    // in the hand's own terms: u towards the palm, d down along the fingers
    const long = knuckle - low, tilt = ((zt - zk) * side) / (long - 0.01), len = long * Math.hypot(1, tilt), bend = Math.max(0.05, much);
    // the thumb is whatever hangs separately from the rest, out in front
    const cut = knuckle - 0.016, tip = new Map<number, number>(), spot = new Map<string, number>(), find = (a: number): number => { while (tip.get(a) !== a) a = tip.get(a)!; return a; };
    for (const i of hand) if (pos[i * 3 + 1] < cut) {
      const k = `${pos[i * 3].toFixed(4)},${pos[i * 3 + 1].toFixed(4)},${pos[i * 3 + 2].toFixed(4)}`, was = spot.get(k);
      tip.set(i, was ?? i);
      if (was === undefined) spot.set(k, i);
    }
    for (let i = 0; i < t.index.length; i += 3) {
      const v = [t.index[i], t.index[i + 1], t.index[i + 2]].filter((a) => tip.has(a));
      for (let j = 1; j < v.length; j++) { const a = find(v[0]), b = find(v[j]); if (a !== b) tip.set(a, b); }
    }
    const mean = new Map<number, [number, number]>();
    for (const i of tip.keys()) { const g = find(i), e = mean.get(g) ?? [0, 0]; mean.set(g, [e[0] + pos[i * 3], e[1] + 1]); }
    const thumbs = new Set([...mean].filter(([, [sum, k]]) => sum / k > 0.038).map(([g]) => g));
    for (const i of hand) {
      const x = pos[i * 3], y = pos[i * 3 + 1], d = knuckle - y;
      if (tip.has(i) ? thumbs.has(find(i)) : x > 0.036) {
        const k = (much / 2.4) * smooth(WRIST_Y - 0.03, knuckle - 0.03, y);
        pos[i * 3] -= 0.016 * k;
        pos[i * 3 + 2] -= side * 0.02 * k;
        continue;
      }
      if (d <= 0) continue;
      const u = -(pos[i * 3 + 2] - zk) * side + tilt * d, s = d * Math.hypot(1, tilt), a = bend * Math.min(1.05, s / len), R = len / bend, ca = Math.cos(a), sa = Math.sin(a);
      pos[i * 3 + 1] = knuckle - (R * sa - u * sa);
      pos[i * 3 + 2] = zk - side * (R * (1 - ca) + u * ca);
      const f = a + Math.atan(tilt), nu = -nor[i * 3 + 2] * side, nd = -nor[i * 3 + 1], cf = Math.cos(f), sf = Math.sin(f);
      nor[i * 3 + 2] = -side * (nu * cf + nd * sf);
      nor[i * 3 + 1] = nu * sf - nd * cf;
    }
  }
  return { ...t, pos, nor };
}

const wholes = new Map<string, Piece>();
/** Everything somebody has on, as one piece. */
function wearing(o: Outfit, lod: 0 | 1): Piece {
  const { sex, face, cut } = lookOf(o), b = o.build ?? 1;
  const heft = b < 1 ? (b - 1) / 0.15 : (b - 1) / 0.3;
  const top = o.top ?? (o.longSleeves ? 'long' : 'tee');
  const smart = o.smart ?? lum((o.shoes as any).color ?? WHITE) < 0.12;
  const covered = !!o.hat || !!o.covered;
  const names: string[] = [];
  if (o.legs === 'robe') names.push(`hands_${sex}`);
  else {
    const below = o.legs === 'kilt' ? 'kilted_m' : o.legs === 'shorts' ? `shorts_${sex}` : o.legs === 'skirt' ? 'skirt_f' : (top === 'suit' || (top === 'coat' && smart)) ? 'suitlegs_m' : `jeans_${sex}`;
    names.push(hasPart(`${top}_${sex}`) ? `${top}_${sex}` : `long_${sex}`, below);
  }
  names.push(`${smart ? 'brogue' : 'trainer'}_${sex}`);
  const key = [...names, face, cut, !!o.beard && (face === 'hamish' ? 'big' : 'full'), covered, lod, Math.round(heft * 4)].join('|');
  const grip = o.grip ?? [0.7, 0.7], held = `${key}|${grip.map((g) => g.toFixed(1))}`;
  let w = wholes.get(held);
  if (w) return w;
  const ps = names.map((n) => piece(n, lod, heft));
  if (o.legs !== 'robe') ps[1] = tuckedIn(ps[0], ps[1]);
  if (o.legs === 'robe') ps.unshift(robePiece(b < 0.96 ? 0 : b > 1.1 ? 2 : 1, lod));
  ps.push(piece(`head_${face}`, lod));
  if (cut) {
    const h = piece(`hair_${cut}`, lod, 0, face);
    ps.push(overCollar(covered ? hatHair(h) : h, top === 'jacket' || top === 'coat' || top === 'suit' ? 0.034 : 0.01));
  }
  if (o.beard) ps.push(piece(face === 'hamish' ? 'beard_big' : 'beard_full', lod, 0, face));
  w = closed(join(ps), grip);
  // the foot of the neck, drawn in so it can't come through a collar when somebody turns their head
  if (top !== 'tee') for (let i = 0; i < w.n; i++) if (w.slot[i] === S.skin && (w.bone[i * 2] === CHEST || w.bone[i * 2] === HEAD)) {
    const k = 1 - 0.12 * smooth(1.462, 1.43, w.pos[i * 3 + 1]);
    w.pos[i * 3] *= k;
    w.pos[i * 3 + 2] *= k;
  }
  w.key = key;
  wholes.set(held, w);
  return w;
}

/** A person's colours over their clothes. */
function tint(t: Piece, pal: THREE.Color[]) {
  const a = new Uint8Array(t.n * 3), wrist = WRIST_Y + 0.012;
  for (let i = 0; i < t.n; i++) {
    const slot = t.slot[i], b = t.bone[i * 2];
    // gloves: the hands are whatever skin hangs below the wrist
    const c = slot === S.skin && t.pos[i * 3 + 1] < wrist && (b === EL_L || b === EL_R) ? pal[S.hands] : pal[slot], s = t.shade[i];
    a[i * 3] = enc(c.r * s);
    a[i * 3 + 1] = enc(c.g * s);
    a[i * 3 + 2] = enc(c.b * s);
  }
  return new THREE.BufferAttribute(a, 3, true);
}

/** Where a patterned jumper's stitches go: along the body (and along each sleeve), and round it. */
const stitch = (x: number, y: number, z: number, sleeve: boolean): [number, number] => {
  const zc = sleeve ? Math.sign(z) * SH_Z : 0;
  return [(y - 0.94) / 0.25, (Math.atan2(z - zc, x) / TAU + 0.5) * (sleeve ? 2 : 6)];
};
const onSleeve = (t: Piece, i: number) => t.bone[i * 2] >= SH_L && t.bone[i * 2] <= EL_R;

interface Knit { t: Piece; uv1: Float32Array; split: number }
const knits = new Map<Piece, Knit>();
/** The same clothes with the jumper's triangles last and mapped for a knitting pattern. */
function knitted(t: Piece): Knit {
  let k = knits.get(t);
  if (k) return k;
  const rest: number[] = [], wool: number[] = [], extra: number[] = [], uv: number[] = [];
  for (let i = 0; i < t.n; i++) uv.push(...stitch(t.pos[i * 3], t.pos[i * 3 + 1], t.pos[i * 3 + 2], onSleeve(t, i)));
  const twins = new Map<number, number>();
  for (let i = 0; i < t.index.length; i += 3) {
    const v = [t.index[i], t.index[i + 1], t.index[i + 2]];
    if (v.some((a) => t.slot[a] !== S.shirt)) { rest.push(...v); continue; }
    // the pattern comes round to meet itself at the back
    const us = v.map((a) => uv[a * 2 + 1]), hi = Math.max(...us), round = v.filter((a) => onSleeve(t, a)).length > 1 ? 2 : 6;
    wool.push(...v.map((a, j) => {
      if (hi - us[j] < round * 0.5) return a;
      let w = twins.get(a);
      if (w === undefined) {
        twins.set(a, (w = t.n + extra.length));
        extra.push(a);
        uv.push(uv[a * 2], uv[a * 2 + 1] + round);
      }
      return w;
    }));
  }
  const n = t.n + extra.length;
  const more = <A extends Float32Array | Uint8Array>(a: A, c: number): A => {
    const o = new (a.constructor as any)(n * c) as A;
    o.set(a);
    extra.forEach((v, j) => { for (let q_ = 0; q_ < c; q_++) o[(t.n + j) * c + q_] = a[v * c + q_]; });
    return o;
  };
  k = {
    t: { n, pos: more(t.pos, 3), nor: more(t.nor, 3), uv: more(t.uv, 2), slot: more(t.slot, 1), shade: more(t.shade, 1), bone: more(t.bone, 2), w0: more(t.w0, 1), index: Uint16Array.from([...rest, ...wool]) },
    uv1: Float32Array.from(uv), split: rest.length,
  };
  knits.set(t, k);
  return k;
}
const woollies = new Map<THREE.Material, THREE.MeshStandardMaterial>();
/** The jumper's own material, reading the second set of coordinates. */
function woolly(m: THREE.MeshStandardMaterial) {
  let w = woollies.get(m);
  if (!w) {
    w = dryOf(m).clone() as THREE.MeshStandardMaterial;
    w.userData = { ...m.userData, win: 'dry' };
    for (const k of ['map', 'normalMap', 'roughnessMap', 'bumpMap'] as const) if (w[k]) ((w[k] = w[k]!.clone()).channel = 1), (w[k]!.needsUpdate = true);
    w.side = THREE.DoubleSide;
    w.shadowSide = THREE.BackSide;
    woollies.set(m, w);
  }
  return w;
}
/** For the far-off crowd: the pattern's colour at each point, so nobody's jumper goes plain as they recede. */
const swatches = new Map<THREE.Texture, { d: Uint8ClampedArray; w: number; h: number }>();
function swatch(t: THREE.Texture) {
  let s = swatches.get(t);
  if (!s) {
    const im = t.image as HTMLCanvasElement, c = document.createElement('canvas');
    c.width = im.width >> 2;
    c.height = im.height >> 2;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(im, 0, 0, c.width, c.height);
    swatches.set(t, (s = { d: g.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height }));
  }
  return s;
}

const shared = new Map<Piece, THREE.BufferAttribute[]>();
/** Geometry for a piece: everything but the colours is shared by everyone in the same clothes. */
function cloth(t: Piece) {
  let a = shared.get(t);
  if (!a) {
    const si = new Uint8Array(t.n * 4), sw = new Uint8Array(t.n * 4), nor = new Int8Array(t.n * 4), uv = new Uint16Array(t.n * 2);
    for (let i = 0; i < t.n; i++) {
      si[i * 4] = t.bone[i * 2];
      si[i * 4 + 1] = t.bone[i * 2 + 1];
      const w = Math.round(t.w0[i] * 255);
      sw[i * 4] = w;
      sw[i * 4 + 1] = 255 - w;
      for (let c = 0; c < 3; c++) nor[i * 4 + c] = Math.round(t.nor[i * 3 + c] * 127);
      uv[i * 2] = Math.round(t.uv[i * 2] * 65535);
      uv[i * 2 + 1] = Math.round(t.uv[i * 2 + 1] * 65535);
    }
    const nb = new THREE.InterleavedBuffer(nor, 4);
    a = [new THREE.BufferAttribute(t.pos, 3), new THREE.InterleavedBufferAttribute(nb, 3, 0, true) as unknown as THREE.BufferAttribute, new THREE.BufferAttribute(uv, 2, true),
      new THREE.BufferAttribute(si, 4), new THREE.BufferAttribute(sw, 4, true), new THREE.BufferAttribute(t.index as Uint16Array, 1)];
    shared.set(t, a);
  }
  const g = new THREE.BufferGeometry();
  ['position', 'normal', 'uv', 'skinIndex', 'skinWeight'].forEach((n, i) => g.setAttribute(n, a![i]));
  g.setIndex(a[5]);
  return g;
}

const isCast = (o: Outfit) => o.skin === o.shirt && o.shirt === o.legMat;
const matOf = (o: Outfit) => {
  const m = o.skin as THREE.MeshStandardMaterial;
  return isCast(o) ? peopleMat(m.roughness, m.metalness, true) : peopleMat();
};

/** A complete posable figure. */
export function buildHuman(o: Outfit): Rig {
  const h = o.height ?? 1.75;
  const s = h / 1.75;
  const b = o.build ?? 1;
  const root = new THREE.Group();

  // the skeleton, laid out for this height and build (the clothes carry most of the build themselves)
  const kb = 1 + (b - 1) * 0.3;
  const J = layout(s, kb);
  const bones = J.map(() => new THREE.Bone());
  J.forEach((p, i) => {
    const par = PARENT[i];
    bones[i].position.copy(par < 0 ? p : p.clone().sub(J[par]));
    (par < 0 ? root : bones[par]).add(bones[i]);
  });
  // the wardrobe is cut for 1.75 m: each bone stretches its share to fit
  const inv = J0.map((p, i) => {
    const k = 1 + (kb - 1) * GIRTH[i];
    return new THREE.Matrix4().makeScale(s * k, s, s * k).multiply(new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z));
  });

  const mono = isCast(o), fig = matOf(o), pal = palette(o, mono);
  const whole = wearing(o, 0), wool = !mono && !!(o.shirt as any).map ? knitted(whole) : null;
  const t = wool ? wool.t : whole, geo = cloth(t);
  geo.setAttribute('color', tint(t, pal));
  if (wool) {
    geo.setAttribute('uv1', new THREE.BufferAttribute(wool.uv1, 2));
    geo.addGroup(0, wool.split, 0);
    geo.addGroup(wool.split, t.index.length - wool.split, 1);
  }
  const body = new THREE.SkinnedMesh(geo, wool ? [fig, woolly(o.shirt as THREE.MeshStandardMaterial)] : fig);
  body.bind(new THREE.Skeleton(bones, inv), new THREE.Matrix4());
  body.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9 * s, 0), 1.7 * s);
  geo.boundingSphere = body.boundingSphere.clone();
  body.userData.fig = true;
  root.add(body);

  const head = bones[HEAD];
  const hat = hatMesh(o.hat ?? null, o.hatMat, s);
  if (hat) head.add(hat);
  let kilt: THREE.Mesh | null = null;
  if (o.legs === 'kilt') {
    kilt = kiltMesh(o.legMat, s, b, b < 0.96 ? 0 : b > 1.1 ? 2 : 1);
    kilt.position.y = -0.14 * s;
    bones[PELVIS].add(kilt);
    if (!mono) bones[PELVIS].add(sporran(s, b));
  }
  root.traverse((x: any) => x.isMesh && (x.castShadow = true));
  return {
    root, pelvis: bones[PELVIS], chest: bones[CHEST], head, hat,
    shoulderL: bones[SH_L], shoulderR: bones[SH_R], elbowL: bones[EL_L], elbowR: bones[EL_R],
    hipL: bones[HIP_L], hipR: bones[HIP_R], kneeL: bones[KN_L], kneeR: bones[KN_R],
    kilt, height: h, body, bones, inv, pal, outfit: o,
  };
}

/**
 * The figure as it is posed right now, baked into plain geometry (for the far-off crowd, which is
 * merged into a few meshes, and for statues). `to` takes world space to wherever it's going.
 */
export function bakeFigure(rig: Rig, to: THREE.Matrix4, lod: 0 | 1 = 1) {
  const o = rig.outfit, t = wearing(o, lod), n = t.n;
  const mats = rig.bones.map((bn, i) => new THREE.Matrix4().multiplyMatrices(to, bn.matrixWorld).multiply(rig.inv[i]));
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  const p = new THREE.Vector3(), a = new THREE.Vector3(), nn = new THREE.Vector3(), na = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const m0 = mats[t.bone[i * 2]], m1 = mats[t.bone[i * 2 + 1]], w = t.w0[i];
    p.fromArray(t.pos, i * 3);
    nn.fromArray(t.nor, i * 3);
    a.copy(p).applyMatrix4(m0);
    na.copy(nn).transformDirection(m0);
    if (w < 0.999 && m1 !== m0) {
      a.multiplyScalar(w).addScaledVector(p.applyMatrix4(m1), 1 - w);
      na.multiplyScalar(w).addScaledVector(nn.transformDirection(m1), 1 - w).normalize();
    }
    a.toArray(pos, i * 3);
    na.toArray(nor, i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(t.uv.slice(), 2));
  const col = tint(t, rig.pal), map = isCast(o) ? null : (o.shirt as THREE.MeshStandardMaterial).map;
  if (map?.image) {
    const w = swatch(map), c = new THREE.Color();
    for (let i = 0; i < n; i++) if (t.slot[i] === S.shirt) {
      const [u, v] = stitch(t.pos[i * 3], t.pos[i * 3 + 1], t.pos[i * 3 + 2], onSleeve(t, i));
      const x = Math.floor((u - Math.floor(u)) * w.w), y = Math.floor((1 - (v - Math.floor(v))) * w.h) % w.h, j = (y * w.w + x) * 4;
      c.setRGB(w.d[j] / 255, w.d[j + 1] / 255, w.d[j + 2] / 255, THREE.SRGBColorSpace);
      col.setXYZ(i, Math.sqrt(c.r * t.shade[i]), Math.sqrt(c.g * t.shade[i]), Math.sqrt(c.b * t.shade[i]));
    }
  }
  g.setAttribute('color', col);
  g.setIndex(new THREE.BufferAttribute(Uint32Array.from(t.index), 1));
  return { geo: g, mat: matOf(o) as THREE.Material };
}

/** A sporran on its chain. */
function sporran(s: number, b: number) {
  const bf = b > 1.1 ? 0.045 : 0;
  const g = model(`sporran|${bf}`, () => dry(() => {
    const p = new Parts(), hide = color(0x4a3020, 0.7), silver = color(0xc9ccd0, 0.3, 0.8), hairy = color(0xe8e2d4, 0.95);
    p.add(ball(0.052, q(16, 8), 1.2, 0.5, 1.1), hide, [0, 0, 0]);
    p.add(ball(0.052, q(16, 8), 0.62, 0.56, 1.14), hide, [0.003, 0.03, 0], null, null, 0.7);
    p.add(rbox(0.02, 0.014, 0.09, 0.005, 1), silver, [0.008, 0.055, 0]);
    for (const z of [-0.027, 0, 0.027]) {
      p.add(cyl(0.006, 0.011, 0.05, 7), hairy, [0.026, -0.012, z]);
      p.add(cyl(0.008, 0.007, 0.012, 7), silver, [0.026, 0.016, z]);
    }
    return p.build();
  }));
  g.scale.setScalar(s);
  g.position.set((0.178 + bf * 0.5) * s, -0.1 * s, 0);
  return g;
}

/** How much wider than the wardrobe's own cut this person is at the trunk: what's worn over their clothes needs the same. */
export const girthOf = (r: Rig) => 1 + ((r.outfit.build ?? 1) - 1) * 0.3;

/** The outside of somebody's clothes round the trunk: how far out they come at a height (rest pose, metres) and a way round (0 = the front, + = their left). */
export interface Shape { id: number; at: (y: number, a: number) => number; on: (y: number, a: number, off: number) => V3 }
const shapes = new Map<string, Shape>();
let shapeId = 0;

/**
 * Once everybody's dressed: the cloth's on them now, so forget what it was cut from. (With so many
 * ways to dress, keeping it all adds up to more than the rest of the street.)
 */
export function emptyWardrobe() {
  for (const m of [wholes, tucks, knits, shared]) m.clear();
  forgetPieces();
}
/** Between runs: the next crowd will be in something else. */
export const forgetShapes = () => shapes.clear();
export function shapeOf(r: Rig): Shape {
  const t = wearing(r.outfit, 0);
  let sh = shapes.get(t.key!);
  if (sh) return sh;
  const Y0 = 0.7, DY = 0.02, NY = 42, NA = 48, R = new Float32Array(NY * NA);
  const trunk = (i: number) => {
    const c = t.slot[i], b = t.bone[i * 2];
    return b <= CHEST && c !== S.skin && c !== S.hair && c !== S.beard && c !== S.bare;
  };
  for (let i = 0; i < t.index.length; i += 3) {
    const v = [t.index[i], t.index[i + 1], t.index[i + 2]];
    if (!v.every(trunk)) continue;
    for (let j = 0; j <= 4; j++) for (let k = 0; k <= 4 - j; k++) {
      const w = [j / 4, k / 4, 1 - (j + k) / 4], q3 = [0, 1, 2].map((c) => w[0] * t.pos[v[0] * 3 + c] + w[1] * t.pos[v[1] * 3 + c] + w[2] * t.pos[v[2] * 3 + c]);
      const iy = Math.round((q3[1] - Y0) / DY), ia = Math.round((Math.atan2(q3[2], q3[0]) / TAU + 1) * NA) % NA;
      if (iy >= 0 && iy < NY) R[iy * NA + ia] = Math.max(R[iy * NA + ia], Math.hypot(q3[0], q3[2]));
    }
  }
  // nothing there: take it from either side
  for (let y = 0; y < NY; y++) {
    const row = R.slice(y * NA, y * NA + NA);
    if (!row.some((x) => x)) continue;
    for (let a = 0; a < NA; a++) if (!row[a]) {
      let l = 1, m = 1;
      while (!row[(a - l + NA) % NA]) l++;
      while (!row[(a + m) % NA]) m++;
      R[y * NA + a] = (row[(a - l + NA) % NA] * m + row[(a + m) % NA] * l) / (l + m);
    }
  }
  const at = (y: number, a: number) => {
    const fy = Math.max(0, Math.min(NY - 1.001, (y - Y0) / DY)), fa = (((a / TAU) % 1) + 1) % 1 * NA, y0 = Math.floor(fy), a0 = Math.floor(fa) % NA, u = fy - y0, v = fa - Math.floor(fa), g = (i: number, j: number) => R[i * NA + (j % NA)];
    return (g(y0, a0) * (1 - v) + g(y0, a0 + 1) * v) * (1 - u) + (g(y0 + 1, a0) * (1 - v) + g(y0 + 1, a0 + 1) * v) * u;
  };
  shapes.set(t.key!, (sh = { id: shapeId++, at, on: (y, a, off) => { const k = at(y, a) + off; return [Math.cos(a) * k, y, Math.sin(a) * k]; } }));
  return sh;
}
/** Where somebody's eyes, nose and ears are, from the head joint. */
const looks = new Map<string, { eye: V3; bridge: number; ear: V3 }>();
export function faceOf(r: Rig) {
  const { face } = lookOf(r.outfit);
  let f = looks.get(face);
  if (!f) {
    const h = piece(`head_${face}`, 0), J = J0[HEAD], fr = peopleMeta().extra.frame[face];
    let n = 0, z = 0, bridge = 0, wide = 0;
    for (let i = 0; i < h.n; i++) {
      const [x, y, zz] = [h.pos[i * 3], h.pos[i * 3 + 1], h.pos[i * 3 + 2]];
      if (h.slot[i] === S.white && zz > 0) (n++), (z += zz);
      if (h.slot[i] === S.skin && Math.abs(y - fr.eye) < 0.008) {
        if (Math.abs(zz) < 0.008) bridge = Math.max(bridge, x);
        if (Math.abs(x - fr.ear) < 0.02) wide = Math.max(wide, zz);
      }
    }
    looks.set(face, (f = { eye: [bridge, fr.eye - J.y, n ? z / n : 0.031], bridge, ear: [fr.ear, fr.eye - J.y, wide || 0.078] }));
  }
  return f;
}

// ------------------------------------------------------------------ poses
export function poseStand(r: Rig, t = 0) {
  const sway = Math.sin(t * 1.3) * 0.03;
  r.shoulderL.rotation.set(-0.05, 0.1, 0.02 + sway);
  r.shoulderR.rotation.set(0.05, -0.1, 0.02 - sway);
  r.elbowL.rotation.set(0.03, -0.25, 0.24);
  r.elbowR.rotation.set(-0.03, 0.25, 0.24);
  r.hipL.rotation.set(0, 0, 0);
  r.hipR.rotation.set(0, 0, 0);
  r.kneeL.rotation.set(0, 0, 0);
  r.kneeR.rotation.set(0, 0, 0);
  r.pelvis.rotation.set(0, 0, 0);
  r.chest.rotation.set(0, 0, sway * 0.5);
}

const [iw, iu, iz, jx, jy, jz, jt] = [0, 0, 0, 0, 0, 0, 0].map(() => new THREE.Vector3());
const [ma, mb] = [new THREE.Matrix4(), new THREE.Matrix4()];
/**
 * Puts a hand somewhere: `at` is in the chest's own space (metres for this person, from the bottom
 * of the ribs), `hint` the way the elbow goes. Works the shoulder and the elbow out from that.
 * `twist` turns the forearm over, palm and all.
 */
export function reach(r: Rig, left: boolean, at: V3, hint: V3 = [-0.3, -1, left ? 0.5 : -0.5], palm = 0.07, twist = 0) {
  const s = r.height / 1.75, sh = left ? r.shoulderL : r.shoulderR, el = left ? r.elbowL : r.elbowR, a = D.upperArm * s, b = (D.forearm + palm) * s;
  jt.set(...at).sub(sh.position);
  const d = Math.max(Math.abs(a - b) + 0.01, Math.min(a + b - 0.004, jt.length()));
  const e = Math.PI - Math.acos((a * a + b * b - d * d) / (2 * a * b));
  // the arm as it hangs, bent by that much: the line from shoulder to hand, and which side the elbow is
  iw.set(b * Math.sin(e), -a - b * Math.cos(e), 0).normalize();
  iu.set(0, -a, 0).addScaledVector(iw, a * iw.y).normalize();
  iz.crossVectors(iw, iu);
  jx.copy(jt).normalize();
  jy.set(...hint).addScaledVector(jx, -(hint[0] * jx.x + hint[1] * jx.y + hint[2] * jx.z)).normalize();
  jz.crossVectors(jx, jy);
  ma.makeBasis(jx, jy, jz);
  mb.makeBasis(iw, iu, iz).transpose();
  sh.quaternion.setFromRotationMatrix(ma.multiply(mb));
  el.rotation.set(0, 0, e);
  if (twist) el.quaternion.multiply(tq.setFromAxisAngle(UPY, twist));
}
/** Closes a hand round something that passes through `at`: the inside of the fist goes there, wherever that puts the wrist. */
export function grasp(r: Rig, left: boolean, at: V3, hint: V3, twist = 0, in_ = 0.033) {
  const s = r.height / 1.75, sh = left ? r.shoulderL : r.shoulderR, el = left ? r.elbowL : r.elbowR, to: V3 = [...at];
  for (let k = 0; k < 3; k++) {
    reach(r, left, to, hint, 0.09, twist);
    if (k === 2) break;
    gp.set(0.004, -0.345, left ? -in_ : in_).multiplyScalar(s).applyQuaternion(el.quaternion);
    gp.y -= D.upperArm * s;
    gp.applyQuaternion(sh.quaternion).add(sh.position);
    to[0] += at[0] - gp.x;
    to[1] += at[1] - gp.y;
    to[2] += at[2] - gp.z;
  }
}
const gp = new THREE.Vector3();

/** How far to turn the hand over to look at what's in it. */
const PALM_UP = 1.15;
const tq = new THREE.Quaternion(), UPY = new THREE.Vector3(0, 1, 0);

/** Ways of being seen on the internet: phone at arm's length, on a stick, scrolling, filming, or striking a pose for somebody else. */
export const SELFIES = ['arm', 'stick', 'scroll', 'film', 'pose', 'vee'] as const;
export type Selfie = (typeof SELFIES)[number];
export const GRIP: Record<Selfie, [number, number]> = { arm: [1, 1.9], vee: [1.2, 1.9], stick: [1, 2.5], scroll: [0.7, 1.1], film: [1.5, 1.5], pose: [0.9, 0.9] };
export function poseSelfie(r: Rig, kind: Selfie, t = 0) {
  const k = r.height / 1.75, sway = Math.sin(t * 0.7) * 0.015, tilt = Math.sin(t * 0.5) * 0.06;
  // weight on the back leg, hip out
  r.pelvis.rotation.x = -0.06;
  r.chest.rotation.set(0.08, 0, 0);
  r.hipL.rotation.set(0.05, 0, 0.16);
  r.kneeL.rotation.z = -0.28;
  r.hipR.rotation.set(0.07, 0, 0);
  switch (kind) {
    case 'arm':
    case 'vee':
      reach(r, false, [0.52 * k, (0.47 + sway) * k, -0.2 * k], [0.1, -1, -0.5], 0.08);
      if (kind === 'vee') reach(r, true, [0.17 * k, 0.4 * k, 0.15 * k], [0.1, -1, 0.6], 0.08, 1.3);
      else reach(r, true, [0.1 * k, -0.14 * k, 0.16 * k], [-0.6, 0.1, 1], 0.05);
      r.head.rotation.set(0.12 + tilt, 0.3, 0.04);
      break;
    case 'stick':
      reach(r, false, [0.42 * k, (0.3 + sway) * k, -0.16 * k], [0, -1, -0.4], 0.08);
      reach(r, true, [0.08 * k, -0.13 * k, 0.17 * k], [-0.6, 0.1, 1], 0.05);
      r.head.rotation.set(0.1 + tilt, 0.22, 0.12);
      break;
    case 'scroll':
      poseIdle(r, 'phone', t, false);
      break;
    case 'film':
      reach(r, false, [0.38 * k, (0.44 + sway) * k, -0.06 * k], [0.1, -1, -0.45], 0.07);
      reach(r, true, [0.37 * k, (0.42 + sway) * k, 0.05 * k], [0.1, -1, 0.45], 0.07);
      r.head.rotation.set(0.02, 0, 0);
      break;
    case 'pose': {
      // a hand behind the head, a hand on the hip, chin to the shoulder
      const a = Math.floor(t * 0.4) % 2;
      reach(r, false, a ? [-0.03 * k, 0.5 * k, -0.13 * k] : [0.06 * k, -0.13 * k, -0.17 * k], a ? [0.3, 0.6, -1] : [-0.6, 0.1, -1], 0.05);
      reach(r, true, [0.06 * k, -0.13 * k, 0.17 * k], [-0.6, 0.1, 1], 0.05);
      r.chest.rotation.set(0.1, 0.18, -0.02);
      r.head.rotation.set(0.12 + tilt, -0.25, 0.1);
      break;
    }
  }
}

/** What somebody who's just standing about does with themselves. */
export const IDLES = ['ease', 'pockets', 'folded', 'phone', 'point', 'chat', 'hips', 'behind'] as const;
export type Idle = (typeof IDLES)[number];
export function poseIdle(r: Rig, kind: Idle, t = 0, left = false) {
  poseStand(r, t);
  const [sa, sb, ea, eb, ha, hb, ka, kb_] = left ? [r.shoulderL, r.shoulderR, r.elbowL, r.elbowR, r.hipL, r.hipR, r.kneeL, r.kneeR] : [r.shoulderR, r.shoulderL, r.elbowR, r.elbowL, r.hipR, r.hipL, r.kneeR, r.kneeL];
  const m = left ? 1 : -1; // which way "out" is for the first arm
  const br = Math.sin(t * 1.7) * 0.012, look = Math.sin(t * 0.37) + Math.sin(t * 0.23 + 2);
  // the weight on one leg, the other knee loose, the shoulders levelling the hips out
  const shift = 0.045 + 0.012 * Math.sin(t * 0.31);
  r.pelvis.rotation.x = m * shift;
  r.chest.rotation.set(-m * shift * 1.3, m * 0.05, br);
  ha.rotation.set(-m * shift - m * 0.05, 0, 0.14);
  ka.rotation.z = -0.22;
  hb.rotation.x = -m * shift;
  kb_.rotation.z = 0;
  r.head.rotation.set(m * 0.03, look * 0.22, 0.02 + 0.03 * Math.sin(t * 0.53));
  switch (kind) {
    case 'pockets':
      for (const [s, e, k] of [[sa, ea, m], [sb, eb, -m]] as [THREE.Bone, THREE.Bone, number][]) s.rotation.set(-k * 0.2, k * 0.5, -0.22), e.rotation.set(k * 0.02, k * -0.1, 0.72);
      break;
    case 'folded':
      sa.rotation.set(m * -0.1, m * 0.95, 0.42);
      ea.rotation.set(0, 0, 1.5);
      sb.rotation.set(m * 0.1, m * -0.9, 0.5);
      eb.rotation.set(0, 0, 1.52);
      break;
    case 'phone':
      reach(r, left, [0.27, 0.14, m * 0.06], [-0.4, -1, m * 0.35], 0.07, -m * PALM_UP);
      r.head.rotation.set(0, -m * 0.08, -0.42 + 0.03 * Math.sin(t * 0.5));
      break;
    case 'point': {
      const up = 0.5 + 0.5 * Math.sin(t * 0.8);
      sa.rotation.set(-m * 0.35, 0, 1.45 + up * 0.25);
      ea.rotation.set(0, 0, 0.16 + 0.1 * (1 - up));
      r.head.rotation.set(0, -m * 0.3, 0.16 + up * 0.08);
      break;
    }
    case 'chat': {
      const g = Math.sin(t * 2.1) * Math.sin(t * 0.6);
      sa.rotation.set(-m * 0.12, m * 0.3, 0.42 + g * 0.12);
      ea.rotation.set(0, m * 0.1, 1.35 + g * 0.35);
      r.head.rotation.set(m * 0.05 * g, look * 0.15, 0.03 + 0.05 * Math.sin(t * 2.4));
      break;
    }
    case 'hips':
      sa.rotation.set(-m * 0.5, m * 1.3, -0.2);
      ea.rotation.set(0, 0, 1.42);
      break;
    case 'behind':
      for (const [s, e, k] of [[sa, ea, m], [sb, eb, -m]] as [THREE.Bone, THREE.Bone, number][]) s.rotation.set(-k * 0.1, k * 2.6, 0.26), e.rotation.set(0, 0, 0.95);
      break;
  }
}

export function poseRun(r: Rig, phase: number, k = 1) {
  const s = Math.sin(phase);
  r.hipL.rotation.set(0, 0, s * 0.9 * k);
  r.hipR.rotation.set(0, 0, -s * 0.9 * k);
  r.kneeL.rotation.set(0, 0, -Math.max(0, -Math.cos(phase)) * 1.4 * k - 0.15);
  r.kneeR.rotation.set(0, 0, -Math.max(0, Math.cos(phase)) * 1.4 * k - 0.15);
  r.shoulderL.rotation.set(-0.15, 0, -s * 1.1 * k);
  r.shoulderR.rotation.set(0.15, 0, s * 1.1 * k);
  r.elbowL.rotation.set(0, 0, 1.3);
  r.elbowR.rotation.set(0, 0, 1.3);
  r.chest.rotation.set(0, s * 0.15 * k, -0.25 * k);
}

/** Flying through the air: arms and legs windmill, utterly undignified. */
export function poseFlail(r: Rig, t: number, seed = 0) {
  const a = t * 14 + seed;
  r.pelvis.rotation.set(0, 0, 0);
  r.head.rotation.set(0, 0, 0.2 * Math.sin(a * 0.7));
  r.shoulderL.rotation.set(-1.2 - Math.sin(a) * 0.8, 0, Math.cos(a) * 2.2);
  r.shoulderR.rotation.set(1.2 + Math.sin(a + 1) * 0.8, 0, Math.cos(a + 2) * 2.2);
  r.elbowL.rotation.set(0, 0, 0.6 + Math.sin(a * 1.3) * 0.6);
  r.elbowR.rotation.set(0, 0, 0.6 + Math.cos(a * 1.1) * 0.6);
  r.hipL.rotation.set(-0.5 - Math.sin(a * 0.9) * 0.4, 0, Math.sin(a) * 1.1);
  r.hipR.rotation.set(0.5 + Math.cos(a * 0.8) * 0.4, 0, -Math.sin(a) * 1.1);
  r.kneeL.rotation.set(0, 0, -0.4 - Math.abs(Math.sin(a * 1.2)) * 1.0);
  r.kneeR.rotation.set(0, 0, -0.4 - Math.abs(Math.cos(a * 1.2)) * 1.0);
}

/** Lying in a heap: limbs splayed. */
export function poseSplat(r: Rig) {
  r.pelvis.rotation.set(0, 0, 0);
  r.shoulderL.rotation.set(-1.4, 0, 0.3);
  r.shoulderR.rotation.set(1.4, 0, -0.2);
  r.elbowL.rotation.set(0, 0, 0.4);
  r.elbowR.rotation.set(0, 0, 0.8);
  r.hipL.rotation.set(-0.4, 0, 0.2);
  r.hipR.rotation.set(0.3, 0, -0.1);
  r.kneeL.rotation.set(0, 0, -0.3);
  r.kneeR.rotation.set(0, 0, -0.6);
}

// ------------------------------------------------------------------ outfits
export const SKINS = [0xd9ab91, 0xdfb7a0, 0xcf9f83, 0xd4a68c, 0xa67c5f, 0xb88f72, 0x6c4836, 0x4f3529];
const SHIRTS = [0xc8323c, 0x2a7f78, 0xd98a4a, 0x3f6f92, 0xe0b850, 0x6b4a86, 0x4a8a5c, 0xd05a72, 0xeceae4, 0x2f62b8, 0x20242c, 0x8a8f98, 0x7f9a6a];
const PANTS = [0x26314a, 0x2f3f5c, 0x4a6286, 0x1e222c, 0x5a5348, 0x8a7f64, 0x3a4048];
const HAIR = [0x2a1d14, 0x4a3020, 0x6a4a2c, 0xa8824a, 0x141210, 0x8a4420, 0x8a8a88, 0xc9c5ba];
const COATS = [0x1f2a3c, 0x24262c, 0x4a3a2a, 0x6a5236, 0x3a4234, 0x5c1f28, 0x55585e, 0x8a7350, 0x2f4a4a];
const PUFFERS = [0x23303f, 0x1d1f24, 0x7a2028, 0x2f5a44, 0xb0672a, 0x31508a, 0x55603a, 0x8c8f92, 0xc09a30];
const WOOLS = [0xa8202a, 0x1d5a38, 0x2a4688, 0xe6e0d2, 0xc09028, 0x6a2038, 0x3a3f4a, 0xb8642a, 0x6f7680];
const SMART = [0x3a2418, 0x181818, 0x5a3820, 0x2a1c16];
type Rnd = () => number;
const picker = (r: Rnd) => <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)];

/** December: everybody's in a coat or a daft jumper, and nobody has bare knees unless it's a kilt. */
function wrapUp(o: Outfit, r: Rnd, jumpers = 0.25): Outfit {
  if (!XMAS) return o;
  const pick = picker(r);
  o.longSleeves = true;
  if (o.legs === 'shorts') o.legs = 'trousers';
  if (o.legs === 'skirt') o.tights = color(pick([0x15151a, 0x2a2024, 0x1c2438]), 0.8);
  if (o.legs === 'trousers') o.legMat = color(pick(PANTS), 0.85);
  o.shoes = color(pick(SMART), 0.6);
  o.smart = true;
  const c = r();
  if (c < jumpers) (o.top = 'long'), (o.shirt = M.jumper(Math.floor(r() * 4)));
  else if (c < 0.62) (o.top = 'coat'), (o.shirt = color(pick(COATS), 0.92));
  else if (c < 0.9) (o.top = 'jacket'), (o.shirt = color(pick(PUFFERS), 0.9)), (o.inner = color(pick(WOOLS), 0.9));
  else (o.top = 'long'), (o.shirt = color(pick(WOOLS), 0.95));
  if (r() < 0.75) o.gloves = color(pick(WOOLS), 0.95);
  const h = r();
  if (h < 0.24) o.hat = 'santa';
  else if (h < 0.62) (o.hat = 'bobble'), (o.hatMat = color(pick(WOOLS), 0.95));
  else o.hat = null;
  return o;
}

const GINGER = 0xa8481c;
export function hamishOutfit(): Outfit {
  const o: Outfit = {
    skin: color(0xf0bea0, 0.7), shirt: color(0xeae4d6, 0.85), longSleeves: true, top: 'long', sex: 'm', face: 'hamish', cut: 'tousled',
    legs: 'kilt', legMat: M.tartan('red'), socks: color(0xe4dccb, 0.92), shoes: color(0x1a1614, 0.5), smart: true,
    hair: color(GINGER, 0.95), hairStyle: 'wild', beard: color(GINGER, 0.95),
    hat: 'tam', hatMat: M.tartan('blue'), build: 1.15, height: 1.78,
  };
  // the kilt stays on whatever the weather
  if (XMAS) (o.shirt = M.jumper(0)), (o.hat = 'santa'), (o.hatMat = undefined);
  return o;
}

export function touristOutfit(r: Rnd): Outfit {
  const pick = picker(r), f = r() < 0.5;
  const hats: HatStyle[] = ['bucket', 'cap', null, null, null, null, 'tam'];
  const hat = pick(hats), warm = r();
  const legs: LegStyle = f && r() < 0.28 ? 'skirt' : r() < 0.3 ? 'shorts' : 'trousers';
  // it's Edinburgh: half of them have brought a jacket
  const top: TopStyle = warm < 0.4 ? 'jacket' : warm < 0.58 ? 'long' : warm < 0.72 ? 'shirt' : 'tee';
  const o: Outfit = {
    sex: f ? 'f' : 'm', skin: color(pick(SKINS), 0.7), top, longSleeves: top !== 'tee',
    shirt: color(pick(top === 'jacket' ? PUFFERS : SHIRTS), 0.88), inner: color(pick(SHIRTS), 0.88),
    legs, legMat: color(legs === 'trousers' ? pick(PANTS) : pick([0x3f5f86, 0x8a7f64, 0x2a3040, 0x55603a]), 0.85), shoes: color(pick([0xe8e8e6, 0x2a2a2c, 0x9aa0a6, 0x2f3b52, 0x4a3020]), 0.6), smart: r() < 0.25,
    hair: color(pick(HAIR), 0.9), hairStyle: pick((f ? ['long', 'long', 'bun', 'short', 'long'] : ['short', 'short', 'short', 'wild', 'bald']) as HairStyle[]),
    beard: !f && r() < 0.25 ? color(pick(HAIR), 0.9) : undefined,
    hat, hatMat: hat === 'tam' ? M.tartan('red') : color(pick([0xd8cba0, 0x23406e, 0x8a2028, 0x26282c]), 0.85),
    build: 0.88 + r() ** 1.6 * 0.38, height: f ? 1.56 + r() * 0.18 : 1.68 + r() * 0.2,
  };
  if (o.beard) o.beard = o.hair;
  darkHair(o, r);
  return wrapUp(o, r);
}
/** Dark skins with dark hair. */
function darkHair(o: Outfit, r: Rnd) {
  if (lum((o.skin as any).color) < 0.36 && r() < 0.95) {
    o.hair = color(0x100d0b, 0.9);
    if (o.beard) o.beard = o.hair;
  }
}

/** Carol singers: a good dark coat each, and a warm hat. */
export function carollerOutfit(r: Rnd): Outfit {
  const pick = picker(r);
  const o = touristOutfit(r);
  o.top = 'coat';
  o.longSleeves = true;
  o.shirt = color(pick([0x8a1c26, 0x1c5236, 0x24407c, 0x5c2448, 0x2a2c34]), 0.92);
  o.legs = 'trousers';
  o.legMat = color(pick([0x2a2c38, 0x3a322c, 0x26324a]), 0.9);
  o.shoes = color(0x1c1c1e, 0.6);
  o.smart = true;
  o.hat = r() < 0.4 ? 'santa' : 'bobble';
  o.hatMat = color(pick(WOOLS), 0.95);
  return o;
}

/** Traffic wardens and workies: hi-vis over whatever they came in. */
export function workerOutfit(vest: number, r: Rnd): Outfit {
  const o = touristOutfit(r);
  Object.assign(o, { sex: r() < 0.25 ? 'f' : 'm', top: 'jacket', longSleeves: true, shirt: color(vest, 0.7), inner: color(0x2a2c34, 0.9), legs: 'trousers', legMat: color(0x23262e, 0.9), shoes: color(0x1c1a18, 0.6), smart: true, hat: null, covered: true, tights: undefined, gloves: undefined });
  if (o.sex === 'f') o.beard = undefined;
  return o;
}

/** A hotel doorman: a long maroon coat and a top hat. */
export function doormanOutfit(r: Rnd): Outfit {
  const o = touristOutfit(r);
  return { ...o, sex: 'm', top: 'coat', longSleeves: true, shirt: color(0x5a1420, 0.85), inner: color(0xeeeeea, 0.8), legs: 'trousers', legMat: color(0x17171c, 0.85), shoes: M.black(), smart: true, hat: 'top', hatMat: color(0x141418, 0.6), gloves: M.white(), hairStyle: 'short', tights: undefined, height: 1.82, build: 1.05 };
}

/** Match-day fan: Hearts in maroon, Hibs in green, both in jeans. */
export function fanOutfit(team: 'hearts' | 'hibs', r: Rnd): Outfit {
  const pick = picker(r), f = r() < 0.22;
  const shirt = team === 'hearts' ? 0x6a1a34 : 0x0b5a34, long = r() < 0.4 || XMAS;
  const hat: HatStyle = pick((XMAS ? ['bobble', 'santa', 'bobble', null, 'bobble'] : ['bucket', null, null, 'cap', 'bucket']) as HatStyle[]);
  const o: Outfit = {
    sex: f ? 'f' : 'm', skin: color(pick([SKINS[0], SKINS[1], SKINS[2], SKINS[3], SKINS[4], SKINS[6]]), 0.7), shirt: color(shirt, 0.75), longSleeves: long, top: long ? 'long' : 'tee',
    legs: 'trousers', legMat: color(pick([0x26314a, 0x3a5272, 0x1e222c]), 0.85), shoes: color(r() < 0.5 ? 0xe8e8e6 : 0x222222, 0.6), smart: false,
    hair: color(pick(HAIR), 0.9), hairStyle: pick((f ? ['long', 'bun'] : ['short', 'short', 'bald', 'wild']) as HairStyle[]),
    hat, hatMat: color(team === 'hearts' ? (r() < 0.5 ? 0x6a1a34 : 0xe8e6e0) : r() < 0.5 ? 0x0b5a34 : 0xe8e6e0, 0.8),
    build: 0.98 + r() * 0.28, height: f ? 1.58 + r() * 0.16 : 1.68 + r() * 0.22,
  };
  if (!f && r() < 0.35) o.beard = o.hair;
  darkHair(o, r);
  return o;
}

/** A wizard-film fan: a maroon robe over maroon, the hair is anybody's. */
export function wizardOutfit(r: Rnd): Outfit {
  const pick = picker(r), f = r() < 0.55;
  const o: Outfit = {
    sex: f ? 'f' : 'm', skin: color(pick(SKINS), 0.7), shirt: color(0x5a1424, 0.85), longSleeves: true,
    legs: 'robe', legMat: color(pick([0x4a1420, 0x16161a, 0x1c1c28]), 0.9), shoes: M.black(),
    hair: color(pick(HAIR), 0.9), hairStyle: pick((f ? ['long', 'bun', 'short'] : ['wild', 'short']) as HairStyle[]),
    build: 0.85 + r() * 0.3, height: 1.45 + r() * 0.36, covered: r() < 0.4,
  };
  darkHair(o, r);
  return o;
}

/** An Instagrammer: something bright, something pastel, a cap now and then. */
export function influencerOutfit(r: Rnd): Outfit {
  const pick = picker(r), f = r() < 0.7;
  const hat: HatStyle = r() < 0.25 ? 'cap' : r() < 0.15 ? 'bucket' : null;
  const top: TopStyle = pick(['tee', 'long', f ? 'shirt' : 'tee', 'jacket'] as TopStyle[]);
  const o: Outfit = {
    sex: f ? 'f' : 'm', skin: color(pick(SKINS), 0.65), shirt: color(pick([0xe0708f, 0xefe9de, 0xb39ad6, 0xe8c65a, 0x86c8b4, 0xe08a62]), 0.8), top, inner: color(0xf0ece4, 0.8), longSleeves: top !== 'tee',
    legs: f ? pick(['skirt', 'trousers', 'shorts'] as LegStyle[]) : 'trousers', legMat: color(pick([0xd6ccb8, 0x7f9cc0, 0x262a3a, 0xe8e6e2]), 0.8), shoes: color(0xf0f0ee, 0.5), smart: false,
    hair: color(pick(HAIR), 0.85), hairStyle: pick((f ? ['long', 'bun', 'long'] : ['short', 'wild']) as HairStyle[]),
    hat, hatMat: color(pick([0xefe9de, 0x1a1a1c, 0xd86a8a]), 0.8),
    build: 0.88 + r() * 0.12, height: f ? 1.6 + r() * 0.14 : 1.72 + r() * 0.14,
  };
  darkHair(o, r);
  return wrapUp(o, r, 0.3);
}

/** A wee marcher: green hair, blue robe, about knee high. (A nod to a certain Dundee classic.) */
export function marcherOutfit(): Outfit {
  const blue = color(0x2f55d4, 0.6);
  return {
    skin: color(0xf3d2b8, 0.6), shirt: blue, longSleeves: true, legs: 'robe', legMat: blue, shoes: blue,
    hair: color(0x2f9f3a, 0.8), hairStyle: 'wild', cut: 'tousled', face: 'm2', hat: XMAS ? 'santa' : null, build: 1.15, height: 0.72,
  };
}

/** A commuter in lycra: something loud on top, black below. */
export function cyclistOutfit(r: Rnd): Outfit {
  const pick = picker(r), f = r() < 0.4;
  const o: Outfit = {
    sex: f ? 'f' : 'm', skin: color(pick(SKINS), 0.7), shirt: color(pick([0xe8c000, 0x2060b0, 0xd83a78, 0x35a860, 0xe0661a, 0xc8e02a]), 0.5), longSleeves: true, top: 'long',
    legs: !XMAS && r() < 0.5 ? 'shorts' : 'trousers', legMat: color(0x1a1a1e, 0.6), socks: color(0xe8e8e8, 0.8), shoes: color(pick([0xe8e8e8, 0x222222, 0xc83a3a]), 0.5), smart: false,
    hair: color(pick(HAIR), 0.9), hairStyle: f ? 'bun' : pick(['short', 'bald'] as HairStyle[]),
    build: 0.85 + r() * 0.2, height: f ? 1.6 + r() * 0.15 : 1.7 + r() * 0.2, covered: true,
  };
  if (!f && r() < 0.2) o.beard = o.hair;
  darkHair(o, r);
  return o;
}

export function mimeOutfit(): Outfit {
  return {
    skin: color(0xf7f7f7, 0.6), shirt: M.stripes('#111111', '#f2f2f2'), longSleeves: true,
    legs: 'trousers', legMat: M.black(), shoes: M.black(), gloves: M.white(), sex: 'm', face: 'm5', cut: 'swept',
    hair: M.black(), hairStyle: 'short', hat: 'beret', hatMat: M.black(), build: 0.85, height: 1.72,
  };
}

export function piperOutfit(): Outfit {
  return {
    skin: color(0xe6b492, 0.7), shirt: color(0x141a26, 0.8), inner: color(0xeeeeea, 0.8), longSleeves: true, top: 'suit', sex: 'm', face: 'm1',
    legs: 'kilt', legMat: M.tartan('green'), socks: color(0xe9e4d6, 0.9), shoes: M.black(),
    hair: color(0x5a3a22), hairStyle: 'short', beard: color(0x5a3a22, 0.9), hat: 'feather', build: 1.05, height: 1.8,
  };
}

export function ghostOutfit(): Outfit {
  return {
    skin: color(0xe8e4dc, 0.7), shirt: M.black(), longSleeves: true,
    legs: 'robe', legMat: color(0x141414, 0.9), shoes: M.black(),
    hair: color(0x9a9a9a), hairStyle: 'wild', sex: 'm', face: 'm2', hat: 'top', hatMat: M.black(), build: 0.9, height: 1.85,
  };
}
