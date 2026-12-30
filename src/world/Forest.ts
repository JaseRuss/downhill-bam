import * as THREE from 'three';
import { PLATFORM } from '../core/Platform';
import { XMAS } from '../season/Season';
import { COPPER, KINDS, farTreeMaterial, photographTrees, treeMaterial, treeShape, treeUniforms } from '../art/Trees';
import { land, landAt } from './Country';
import { baseH, COURSE, edge, MARKS, toRoad } from './Road';

export interface Tree { x: number; y: number; z: number; h: number; kind: number; yaw: number; warm: number; light: number } // (warm past 2: a copper beech, which suits a park seen from afar but not a tree right by the road)

/** Trees somebody's put in on purpose, along the street. */
export const planted: Tree[] = [];
/** Clearings: nothing grows here. */
export const glades: { x: number; z: number; r: number }[] = [];

/**
 * How high a tree may stand here before it spoils a view: along the gardens you look over the tops of
 * them to the castle and the Old Town, but for the odd clump left to frame it.
 */
function clear(s: number, u: number) {
  if (COURSE !== 'diversion' || !MARKS.princes || u < 0) return 99;
  const d = s - MARKS.princes;
  if (d < 14 || d > 246 || (d > 96 && d < 112) || (d > 178 && d < 190)) return 99;
  return u < 95 ? baseH(s) + 1.7 + Math.max(0, u - 10) * 0.105 : 99;
}

/** The ones really growing there, less any that would come up through something. */
export function realTrees(top: (x: number, z: number, wide?: number) => number): Tree[] {
  const L = land(), out: Tree[] = [];
  if (!L) return out;
  const rnd = (i: number, k: number) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
  for (let i = 0; i < L.tall.length; i++) {
    const z = L.trees[i * 2], x = L.trees[i * 2 + 1], tall = (L.tall[i] & 254) / 8, green = L.tall[i] & 1;
    const y = landAt(x, z), r = toRoad(x, z), d = Math.abs(r.u) - edge(r.s, r.u < 0 ? -1 : 1);
    if (y < L.sea + 1 || top(x, z, 1.8) > y + 0.6) continue;
    if (glades.some((g) => (g.x - x) ** 2 + (g.z - z) ** 2 < g.r * g.r)) continue;
    if (COURSE === 'royalmile' && r.s > 566 && r.s < 690 && Math.abs(r.u) < 34) continue; // nothing in front of the palace
    // everything off the street is drawn smaller, as if it were further away, which it ought to be
    let h = tall * (0.45 + 0.42 * Math.exp(-Math.max(0, d - 4) / 22)) * (0.9 + 0.2 * rnd(i, 1));
    // some clumps shorter than others, and gaps by the railings to see the lawns through, or it's a hedge
    const cap = clear(r.s, r.u), clump = rnd(Math.floor(x / 11) * 31 + Math.floor(z / 11), 10);
    if (cap < 90 && d < 24 && (clump < 0.3 || rnd(i, 11) < 0.22)) continue;
    const top_ = cap + rnd(i, 8) * 1.2 - 0.2 - y - clump * clump * 3.4;
    if (h > top_) {
      if (top_ < 2.2 || (h > top_ * 1.7 && rnd(i, 9) < 0.45)) continue;
      h = top_;
    }
    // they grow in company
    const near = rnd(Math.floor(x / 23) * 57 + Math.floor(z / 23), 2), a = (near * 0.6 + rnd(i, 3) * 0.4) * 4;
    const kind = green ? (tall > 9 && rnd(i, 4) < 0.6 ? 5 : 4) : Math.min(3, Math.floor(a));
    out.push({ x, y: y - 0.12, z, h: Math.max(1.6, h), kind, yaw: rnd(i, 5) * 6.283, warm: Math.min(1, near * 0.5 + rnd(i, 6) * 0.5) + (!XMAS && !green && COURSE === 'royalmile' && rnd(i, 12) < 0.045 ? 2 : 0), light: rnd(i, 7) });
  }
  return out;
}

/** Every tree in the city: the nearest are modelled, the rest are pictures that turn to face you. */
export class Forest {
  readonly group = new THREE.Group();
  private grid = new Map<number, number[]>();
  private near: Weight[] = [];
  private mid: Weight[] = [];
  private last = new THREE.Vector3(1e9, 0, 0);
  private reach: [number, number];

  constructor(renderer: THREE.WebGLRenderer, readonly trees: Tree[]) {
    const fine = !PLATFORM.mobile;
    this.reach = fine ? [26, 70] : [0, 26];
    const band = fine ? 9 : 6;
    treeUniforms.uSwap.value.set(fine ? this.reach[0] : -100, this.reach[1], band);
    shapes ??= KINDS.map((_, k) => ({ near: fine ? treeShape(k, 1) : null, mid: treeShape(k, 0) }));
    photographTrees(renderer, shapes.map((s) => s.near ?? s.mid));
    KINDS.forEach((_, k) => {
      if (fine) this.near.push(new Weight(this.group, shapes![k].near!, treeMaterial(k, true)));
      this.mid.push(new Weight(this.group, shapes![k].mid, treeMaterial(k, false)));
    });
    // ---- the pictures, a field at a time
    const fields = new Map<number, number[]>();
    trees.forEach((t, i) => {
      const f = key(t.x, t.z, 160), g = key(t.x, t.z, 32);
      (fields.get(f) ?? fields.set(f, []).get(f)!).push(i);
      (this.grid.get(g) ?? this.grid.set(g, []).get(g)!).push(i);
    });
    const quad = new THREE.PlaneGeometry(2, 1).translate(0, 0.5, 0), mat = farTreeMaterial();
    for (const l of fields.values()) {
      const g = new THREE.InstancedBufferGeometry(), a = new Float32Array(l.length * 4), b = new Float32Array(l.length * 4);
      g.index = quad.index;
      g.setAttribute('position', quad.getAttribute('position'));
      g.setAttribute('normal', quad.getAttribute('normal'));
      const box = new THREE.Box3(), p = new THREE.Vector3();
      l.forEach((i, n) => {
        const t = trees[i];
        a.set([t.x, t.y, t.z, t.h / KINDS[t.kind].h], n * 4);
        b.set([t.yaw, t.kind, t.warm, t.light], n * 4);
        box.expandByPoint(p.set(t.x, t.y, t.z)).expandByPoint(p.set(t.x, t.y + t.h, t.z));
      });
      g.setAttribute('iPos', new THREE.InstancedBufferAttribute(a, 4));
      g.setAttribute('iVar', new THREE.InstancedBufferAttribute(b, 4));
      g.instanceCount = l.length;
      g.boundingBox = box.expandByScalar(8);
      g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      const m = new THREE.Mesh(g, mat);
      m.receiveShadow = true;
      m.renderOrder = 2;
      m.matrixAutoUpdate = false;
      m.userData.trees = true;
      this.group.add(m);
    }
  }

  /** Sort out which ones are near enough to need branches. */
  update(cam: THREE.Vector3) {
    if ((cam.x - this.last.x) ** 2 + (cam.z - this.last.z) ** 2 < 2) return;
    this.last.copy(cam);
    const [a, b] = this.reach, band = treeUniforms.uSwap.value.z + 2, R = b + band;
    for (const w of [...this.near, ...this.mid]) w.n = 0;
    for (let gx = Math.floor((cam.x - R) / 32); gx <= Math.floor((cam.x + R) / 32); gx++) for (let gz = Math.floor((cam.z - R) / 32); gz <= Math.floor((cam.z + R) / 32); gz++) {
      const l = this.grid.get((gx + 2048) * 4096 + gz + 2048);
      if (l) for (const i of l) {
        const t = this.trees[i], d = Math.hypot(t.x - cam.x, t.z - cam.z);
        if (d > R) continue;
        if (this.near.length && d < a + band) this.near[t.kind].add(t);
        if (!this.near.length || d > a - 2) this.mid[t.kind].add(t);
      }
    }
    for (const w of [...this.near, ...this.mid]) w.done();
  }

  /** Simple solid crowns, for working out what's in their shade. */
  canopy() {
    const g = new THREE.SphereGeometry(1, 9, 6), m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial(), this.trees.length), o = new THREE.Matrix4();
    this.trees.forEach((t, i) => {
      const K = KINDS[t.kind], k = t.h / K.h;
      m.setMatrixAt(i, o.makeScale(K.r * k * 0.86, (K.h - K.low) * k * 0.48, K.r * k * 0.86).setPosition(t.x, t.y + (K.h + K.low) * 0.5 * k, t.z));
    });
    m.frustumCulled = false;
    return m;
  }
}
let shapes: { near: THREE.BufferGeometry | null; mid: THREE.BufferGeometry }[] | null = null;
const key = (x: number, z: number, c: number) => (Math.floor(x / c) + 2048) * 4096 + Math.floor(z / c) + 2048;

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
/** One kind of tree at one level of detail. */
class Weight {
  n = 0;
  private mesh!: THREE.InstancedMesh;
  private tint!: THREE.InstancedBufferAttribute;
  constructor(private group: THREE.Group, private shape: THREE.BufferGeometry, private mat: THREE.Material) {
    this.size(8);
  }
  private size(n: number) {
    const old = this.mesh, g = new THREE.BufferGeometry();
    // its own list of tints, but everything else is shared
    for (const k of Object.keys(this.shape.attributes)) g.setAttribute(k, this.shape.getAttribute(k));
    g.setIndex(this.shape.getIndex());
    this.tint = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    g.setAttribute('aTint', this.tint);
    this.mesh = new THREE.InstancedMesh(g, this.mat, n);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.tint.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.renderOrder = 1;
    this.mesh.count = 0;
    this.mesh.visible = false;
    if (old) {
      this.mesh.instanceMatrix.array.set(old.instanceMatrix.array);
      this.tint.array.set(old.geometry.getAttribute('aTint').array);
      this.group.remove(old);
      old.dispose();
    }
    this.group.add(this.mesh);
  }
  add(t: Tree) {
    if (this.n >= this.mesh.instanceMatrix.count) this.size(this.mesh.instanceMatrix.count * 2);
    M.compose(P.set(t.x, t.y, t.z), Q.setFromAxisAngle(Y, t.yaw), S.setScalar(t.h / KINDS[t.kind].h));
    this.mesh.setMatrixAt(this.n, M);
    // the same as the far trees do with these
    const l = 0.72 + 0.56 * t.light, c = t.warm > 1.5, w = c ? t.warm - 2 : t.warm;
    this.tint.setXYZ(this.n, (0.86 + 0.36 * w) * l * (c ? COPPER[0] : 1), (0.98 + 0.08 * w) * l * (c ? COPPER[1] : 1), (0.95 - 0.17 * w) * l * (c ? COPPER[2] : 1));
    this.n++;
  }
  done() {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.tint.needsUpdate = true;
  }
}
