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

  constructor(public src: THREE.Material, n: number, verts: number, idx: number) {
    super(n, verts, idx, copyFor(src));
    this.bytes = verts > 65535 ? 4 : 2;
    this.frustumCulled = this.matrixAutoUpdate = false;
    this.receiveShadow = true;
    this.boundingSphere = new THREE.Sphere();
    if (!(src.alphaTest > 0 || src.alphaToCoverage)) this.customDepthMaterial = solid;
  }

  /** What to draw next time. (three.js works this out for itself, but the same for the shadows as for the picture.) */
  private list(items: Item[], least: number) {
    const b = this as unknown as { _multiDrawStarts: Int32Array; _multiDrawCounts: Int32Array; _multiDrawCount: number; _indirectTexture: THREE.DataTexture };
    const ids = b._indirectTexture.image.data as unknown as Uint32Array;
    for (let i = 0; i < items.length; i++) {
      const it = items[i], v = Math.max(it.level, least);
      b._multiDrawStarts[i] = it.start[v] * this.bytes;
      b._multiDrawCounts[i] = it.count[v];
      ids[i] = it.id;
    }
    b._multiDrawCount = items.length;
    b._indirectTexture.needsUpdate = true;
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
        const g = mesh.geometry;
        if (!g.boundingSphere) g.computeBoundingSphere();
        const it: Item = { mesh, root, batch: null, id: 0, start: [], count: [], casts: mesh.castShadow, centre: g.boundingSphere!.center, r: g.boundingSphere!.radius, at: new THREE.Vector3(), R: 0, was: new Float32Array(16), d: 0, level: 0 };
        mesh.userData.lod = true;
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
      let g = v;
      if (!g.index) { g = new THREE.BufferGeometry(); g.attributes = v.attributes; g.setIndex(Array.from({ length: v.getAttribute('position').count }, (_, i) => i)); }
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
    // the graphics card has the only copy it needs
    track([b]);
    letGo([b]);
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

  /** After everything's moved and been shown or hidden for the frame. `shades`: whether something could throw a shadow on what we're looking at. */
  update(camera: THREE.PerspectiveCamera, height: number, shades: (at: THREE.Vector3, r: number) => boolean) {
    _f.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const c = _s.center.setFromMatrixPosition(camera.matrixWorld).clone(), px = (height * camera.zoom) / (2 * Math.tan((camera.fov * Math.PI) / 360));
    const mid = this.on ? CELL[1] * px * 0.5 : 1e9, far = this.on ? CELL[2] * px * 0.5 : 1e9;
    for (const b of this.batches) b.seen.length = b.cast.length = 0;
    for (const [root, items] of this.roots) {
      let top: THREE.Object3D | null = root;
      while (top && top !== this.scene && top.visible) top = top.parent;
      if (!top) this.roots.delete(root); // broken, or walked off: it won't be back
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
    this.roots.clear();
  }
}
