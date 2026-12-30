import * as THREE from 'three';
import { forget, letGo, track } from './Batcher';
import { CELL, versions } from './Coarse';

/**
 * Keeps down what it costs to draw all the things in the street, without it showing.
 *
 *  - Everything made of the same stuff is drawn in one go, however many things that is and however
 *    they're tumbling about, rather than one piece at a time (twice, counting its shadow).
 *  - Each is drawn in no more detail than there are pixels to see it with (see Coarse.ts). How far off
 *    it changes over goes by the size of the picture, so a machine that's struggling, and has had its
 *    picture made smaller, gets the lighter models sooner as well.
 *  - Shadows always use the lighter ones, and what's too small to throw one worth seeing doesn't.
 *
 * The models themselves stay where they were in the scene, moving, breaking and being switched on and
 * off like before; only the drawing of them is taken over.
 */
interface Item {
  pool?: Pool;
  mesh: THREE.Mesh;
  root: THREE.Object3D;
  batch: Batch | null;
  id: number;
  /** Where each version starts in the batch, and how long it is. */
  start: number[];
  count: number[];
  casts: boolean;
  centre: THREE.Vector3;
  r: number;
  /** Where it is now, and the matrix that was worked out from. */
  at: THREE.Vector3;
  R: number;
  was: Float32Array;
  d: number;
  level: number;
}

/** Room for bits of broken things, which come and go: the slots are all the same size, and used again. */
interface Pool { batch: Batch; free: number[] }
const ROOM = 160, SLOTS = 64;

const BIT = 0;
/** A copy of a material to draw batches with: three.js has to rebuild its shader each time one's used for both. */
const copies = new WeakMap<THREE.Material, THREE.Material>();
function copyFor(m: THREE.Material) {
  let c = copies.get(m);
  if (!c) {
    c = m.clone();
    if (Object.hasOwn(m, 'onBeforeCompile')) c.onBeforeCompile = m.onBeforeCompile;
    if (Object.hasOwn(m, 'customProgramCacheKey')) c.customProgramCacheKey = m.customProgramCacheKey;
    copies.set(m, c);
  }
  return c;
}
/** All the solid ones can throw their shadows with the one material. */
const solid = new THREE.MeshDepthMaterial();

class Batch extends THREE.BatchedMesh {
  seen: Item[] = [];
  cast: Item[] = [];
  private bytes: number;
  /** Which ones they are, for the picture and for the shadows. */
  private ids: THREE.DataTexture[];

  constructor(public src: THREE.Material, n: number, verts: number, idx: number) {
    super(n, verts, idx, copyFor(src));
    this.bytes = verts > 65535 ? 4 : 2;
    this.frustumCulled = this.matrixAutoUpdate = false;
    this.receiveShadow = true;
    this.boundingSphere = new THREE.Sphere();
    const t = (this as unknown as { _indirectTexture: THREE.DataTexture })._indirectTexture, { width, height, data } = t.image as { width: number; height: number; data: Uint32Array };
    this.ids = [t, new THREE.DataTexture(new Uint32Array(data.length), width, height, THREE.RedIntegerFormat, THREE.UnsignedIntType)];
    // both have to be sent once, even if what goes in them first is no different from blank
    for (const i of this.ids) i.needsUpdate = true;
    if (!(src.alphaTest > 0 || src.alphaToCoverage)) this.customDepthMaterial = solid;
  }

  /** What to draw next time. (three.js works this out for itself, but the same for the shadows as for the picture.) */
  private list(items: Item[], least: number) {
    // `least`: the finest version to use, 0 for the picture and 1 for the shadows
    const b = this as unknown as { _multiDrawStarts: Int32Array; _multiDrawCounts: Int32Array; _multiDrawCount: number; _indirectTexture: THREE.DataTexture };
    const t = (b._indirectTexture = this.ids[least]), ids = t.image.data as unknown as Uint32Array;
    let same = true;
    for (let i = 0; i < items.length; i++) {
      const it = items[i], v = Math.max(it.level, least);
      b._multiDrawStarts[i] = it.start[v] * this.bytes;
      b._multiDrawCounts[i] = it.count[v];
      if (ids[i] !== it.id) {
        ids[i] = it.id;
        same = false;
      }
    }
    b._multiDrawCount = items.length;
    if (!same) t.needsUpdate = true;
  }
  override dispose() {
    super.dispose();
    for (const t of this.ids) t.dispose();
    return this;
  }
  override onBeforeRender = () => this.list(this.seen, 0);
  override onBeforeShadow = () => this.list(this.cast, 1);
}

const plain = (m: THREE.Mesh) => {
  const mat = m.material as THREE.MeshStandardMaterial;
  return !Array.isArray(mat) && !mat.transparent && !(m as unknown as THREE.SkinnedMesh).isSkinnedMesh && !(m as unknown as THREE.InstancedMesh).isInstancedMesh
    && m.renderOrder === 0 && m.onBeforeRender === THREE.Object3D.prototype.onBeforeRender && !Object.keys(m.geometry.morphAttributes).length && !!m.geometry.getAttribute('normal') && m.matrixWorld.determinant() > 0;
};
const kind = (m: THREE.Mesh) => (m.material as THREE.Material).uuid + m.receiveShadow + Object.entries(m.geometry.attributes).map(([k, a]) => `|${k}${a.itemSize}${a.normalized}${a.array.constructor.name}`).sort().join('');

const indexed = (v: THREE.BufferGeometry) => {
  if (v.index) return v;
  const g = new THREE.BufferGeometry();
  g.attributes = v.attributes;
  return g.setIndex(Array.from({ length: v.getAttribute('position').count }, (_, i) => i));
};
const itemFor = (mesh: THREE.Mesh, root: THREE.Object3D): Item => {
  const g = mesh.geometry;
  if (!g.boundingSphere) g.computeBoundingSphere();
  mesh.userData.lod = true;
  return { mesh, root, batch: null, id: 0, start: [], count: [], casts: mesh.castShadow, centre: g.boundingSphere!.center, r: g.boundingSphere!.radius, at: new THREE.Vector3(), R: 0, was: new Float32Array(16), d: 0, level: 0 };
};

const _s = new THREE.Sphere(), _f = new THREE.Frustum(), _m = new THREE.Matrix4();

export class Lod {
  private roots = new Map<THREE.Object3D, Item[]>();
  private batches: Batch[] = [];
  on = true;

  constructor(private scene: THREE.Scene) {}

  /** Take over the drawing of everything in these. They may move, go, or be hidden, but mustn't be rebuilt. */
  take(roots: Iterable<THREE.Object3D>) {
    const kinds = new Map<string, Item[]>();
    for (const root of roots) {
      const mine: Item[] = [];
      root.updateMatrixWorld(true);
      root.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh || mesh.userData.lod) return;
        const it = itemFor(mesh, root);
        mine.push(it);
        if (!plain(mesh)) return;
        const k = kind(mesh);
        let l = kinds.get(k);
        if (!l) kinds.set(k, (l = []));
        l.push(it);
      });
      if (mine.length) this.roots.set(root, mine);
    }
    for (const l of kinds.values()) {
      // a pair of something simple is as well drawn as it is
      const heavy = l.some((i) => (i.mesh.geometry.index ?? i.mesh.geometry.getAttribute('position')).count > 900);
      if (l.length > 3 || heavy) this.batch(l);
    }
  }

  private batch(items: Item[]) {
    const src = items[0].mesh.material as THREE.Material, all = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
    let verts = 0, idx = 0;
    for (const it of items) for (const v of versions(it.mesh.geometry, src)) if (!all.has(v)) {
      const g = indexed(v);
      all.set(v, g);
      verts += g.getAttribute('position').count;
      idx += g.index!.count;
    }
    const b = new Batch(src, items.length, verts, idx), ids = new Map([...all].map(([v, g]) => [v, b.addGeometry(g)]));
    b.castShadow = items.some((i) => i.casts);
    b.receiveShadow = items[0].mesh.receiveShadow;
    for (const it of items) {
      const vs = versions(it.mesh.geometry, src).map((v) => ids.get(v)!);
      it.batch = b;
      it.id = b.addInstance(vs[0]);
      for (const v of vs) { const r = b.getGeometryRangeAt(v)!; it.start.push(r.start); it.count.push(r.count); }
      it.mesh.layers.mask = BIT; // still there, but not for drawing
    }
    this.batches.push(b);
    this.scene.add(b);
    // the graphics card has the only copy it needs (and nothing asks how big the whole lot is)
    b.geometry.boundingSphere = new THREE.Sphere();
    b.geometry.boundingBox = new THREE.Box3();
    track([b]);
    letGo([b]);
  }

  private pools = new Map<string, Pool[]>();
  /** Somewhere for bits like this one to go. */
  room(mesh: THREE.Mesh): Pool | null {
    const g = indexed(mesh.geometry), k = kind(mesh);
    if (!plain(mesh) || Math.max(g.getAttribute('position').count, g.index!.count) > ROOM) return null;
    let all = this.pools.get(k);
    if (!all) this.pools.set(k, (all = []));
    let p = all.find((q) => q.free.length);
    if (!p) {
      const batch = new Batch(mesh.material as THREE.Material, SLOTS, SLOTS * ROOM, SLOTS * ROOM);
      batch.receiveShadow = mesh.receiveShadow;
      all.push((p = { batch, free: [] }));
      // one geometry to each instance, in step
      for (let i = 0; i < SLOTS; i++) p.free.push(batch.addInstance(batch.addGeometry(g, ROOM, ROOM)));
      this.batches.push(batch);
      this.scene.add(batch);
    }
    return p;
  }

  /** Take over one bit of something broken. It's let go of when it's taken out of the scene. */
  bit(mesh: THREE.Mesh) {
    const it = itemFor(mesh, mesh);
    this.roots.set(mesh, [it]);
    mesh.updateMatrixWorld(true);
    const p = this.room(mesh);
    if (!p) return;
    it.id = p.free.pop()!;
    it.batch = p.batch;
    it.pool = p;
    p.batch.setGeometryAt(it.id, indexed(mesh.geometry));
    const r = p.batch.getGeometryRangeAt(it.id)!;
    it.start = [r.start, r.start, r.start];
    it.count = [r.count, r.count, r.count];
    mesh.layers.mask = BIT;
  }

  /** What draws it all, for carrying over to another scene. */
  get drawn(): THREE.Object3D[] { return this.batches; }
  moveTo(scene: THREE.Scene) { this.scene = scene; }
  /** The models themselves won't be wanted again: keep only what's on the graphics card. */
  slim() {
    for (const l of this.roots.values()) for (const it of l) if (it.batch) forget(versions(it.mesh.geometry, it.batch.src));
  }

  /** Work out where everything is, but only what's going to be drawn. Call once a frame, before any `update`. */
  static place(scene: THREE.Scene, camera: THREE.Camera) {
    scene.matrixWorldAutoUpdate = false;
    for (const o of scene.children) if (o.visible) o.updateMatrixWorld();
    camera.updateMatrixWorld();
  }

  /**
   * After everything's moved and been shown or hidden for the frame. `height`: of the picture, in pixels.
   * `ease`: how many times sooner than it needs to a thing changes to its lighter models. `shades`:
   * whether something could throw a shadow on what we're looking at.
   */
  update(camera: THREE.PerspectiveCamera, height: number, ease: number, shades: (at: THREE.Vector3, r: number) => boolean) {
    _f.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const c = _s.center.setFromMatrixPosition(camera.matrixWorld).clone(), px = (height * camera.zoom) / ease / (2 * Math.tan((camera.fov * Math.PI) / 360));
    const mid = this.on ? CELL[1] * px * 0.5 : 1e9, far = this.on ? CELL[2] * px * 0.5 : 1e9;
    for (const b of this.batches) b.seen.length = b.cast.length = 0;
    for (const [root, items] of this.roots) {
      let top: THREE.Object3D | null = root;
      while (top && top !== this.scene && top.visible) top = top.parent;
      if (!top) {
        // broken, or walked off: it won't be back
        this.roots.delete(root);
        for (const it of items) it.pool?.free.push(it.id);
      }
      if (top !== this.scene) continue;
      for (const it of items) {
        const m = it.mesh, e = m.matrixWorld.elements, was = it.was;
        let up: THREE.Object3D | null = m;
        while (up && up !== root && up.visible) up = up.parent;
        if (up !== root) continue;
        for (let i = 0; i < 16; i++) if (Math.fround(e[i]) !== was[i]) {
          was.set(e);
          it.at.copy(it.centre).applyMatrix4(m.matrixWorld);
          it.R = it.r * m.matrixWorld.getMaxScaleOnAxis();
          it.batch?.setMatrixAt(it.id, m.matrixWorld);
          break;
        }
        const d = (it.d = Math.max(0.1, it.at.distanceTo(c) - it.R));
        // a shadow a few pixels across is lost in the setts, and there's a soft patch under everything anyway
        const casts = it.casts && (it.R * px) / d > 5 && shades(it.at, it.R);
        if (!it.batch) {
          if (m !== root) m.castShadow = casts;
          continue;
        }
        // a wee bit of give, so nothing dithers between two versions
        const v = it.level, k = d * (v === 2 ? 1.08 : 1), j = d * (v >= 1 ? 1.08 : 1);
        it.level = k > far ? 2 : j > mid ? 1 : 0;
        if (casts) it.batch.cast.push(it);
        _s.center.copy(it.at);
        _s.radius = it.R;
        if (_f.intersectsSphere(_s)) it.batch.seen.push(it);
      }
    }
    for (const b of this.batches) {
      // nearest first, so what's behind them needn't be painted
      b.seen.sort((p, q) => p.d - q.d);
      if (b.seen.length) b.boundingSphere!.center.copy(b.seen[0].at);
      b.visible = b.seen.length + b.cast.length > 0;
      b.castShadow = b.cast.length > 0;
      const m = b.material as THREE.MeshStandardMaterial, s = b.src as THREE.MeshStandardMaterial;
      if (s.emissive) { m.emissive.copy(s.emissive); m.emissiveIntensity = s.emissiveIntensity; }
      if (s.color) m.color.copy(s.color);
    }
  }

  dispose() {
    for (const b of this.batches) { this.scene.remove(b); b.dispose(); }
    this.batches = [];
    this.pools.clear();
    this.roots.clear();
  }
}
