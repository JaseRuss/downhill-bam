import * as THREE from 'three';
import { hasVersions, versions } from './Coarse';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PLATFORM } from '../core/Platform';
import { fullNormals, slimNormals } from '../art/Model';

/**
 * Collects static scenery and merges it into one mesh per (material, street chunk).
 * Thousands of building/landmark pieces become a few hundred draw calls.
 */
const statics: THREE.Object3D[] = [];

/**
 * Whether the course being set up is the one that stood here a moment ago. Its scenery's still up,
 * so whatever scenery is made this time round is thrown away.
 */
let stands = false;
export const standing = () => stands;
export const setStanding = (on: boolean) => { stands = on; };

export function addStatic<T extends THREE.Object3D>(o: T): T {
  if (!stands) statics.push(o);
  return o;
}

/** Meshes that come merged already, chunk by chunk (the town's buildings). */
const ready: THREE.Mesh[] = [];
export const addBaked = (m: THREE.Mesh[]) => { if (!stands) ready.push(...m); };

const canon = new Map<string, THREE.Material>();

function repeatOf(m: any): THREE.Texture | null {
  const t: THREE.Texture | undefined = m.map;
  if (!t) return null;
  if (t.repeat.x === 1 && t.repeat.y === 1 && t.offset.x === 0 && t.offset.y === 0) return null;
  return t;
}

/** A shared material whose texture has repeat 1 (the repeat gets baked into UVs instead). */
function canonical(m: THREE.Material): THREE.Material {
  const t = repeatOf(m);
  if (!t) return m;
  const s: any = m;
  const key = [
    m.type, s.map?.source?.uuid, s.emissiveMap?.source?.uuid, s.normalMap?.source?.uuid, s.userData.win, s.userData.flood?.join(), s.userData.nr, s.userData.weather, s.userData.soot, s.userData.surface, s.vertexColors, s.normalScale?.x, s.color?.getHex(), s.emissive?.getHex(),
    s.emissiveIntensity, s.roughness, s.metalness, m.transparent, m.opacity, m.side,
  ].join('|');
  let c = canon.get(key);
  if (!c) {
    c = m.clone();
    const cs: any = c;
    for (const k of ['map', 'emissiveMap', 'normalMap']) {
      if (cs[k]) {
        const tt: THREE.Texture = cs[k].clone();
        tt.repeat.set(1, 1);
        tt.offset.set(0, 0);
        tt.needsUpdate = true;
        cs[k] = tt;
      }
    }
    canon.set(key, c);
  }
  return c;
}

function subGeometry(geo: THREE.BufferGeometry, start: number, count: number, painted: boolean, both = false) {
  const g = new THREE.BufferGeometry();
  // models painted with vertex colour keep that and need no UVs; everything else is textured
  for (const name of both ? ['position', 'normal', 'uv', 'color'] : ['position', 'normal', painted ? 'color' : 'uv']) {
    const a = geo.getAttribute(name);
    if (a) g.setAttribute(name, name === 'normal' ? fullNormals(a) : a.clone());
  }
  // a missing attribute reads as nought, which would turn it black
  if (both && !g.getAttribute('color')) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 3).fill(1), 3));
  if ((!painted || both) && !g.getAttribute('uv')) {
    const n = g.getAttribute('position').count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  }
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  let index: ArrayLike<number>;
  if (geo.index) index = geo.index.array;
  else index = Array.from({ length: geo.getAttribute('position').count }, (_, i) => i);
  const end = Math.min(index.length, start + count);
  const sub = new Uint32Array(end - start);
  for (let i = start; i < end; i++) sub[i - start] = index[i];
  g.setIndex(new THREE.BufferAttribute(sub, 1));
  return g;
}

type Kept = THREE.BufferAttribute & { up?: boolean; done?: boolean };
const drop = (a: Kept) => { a.array = new (a.array.constructor as Uint8ArrayConstructor)(0); };
const uploaded = function (this: Kept) {
  this.up = true;
  if (this.done) drop(this);
};
const parts = (o: THREE.Object3D) => {
  const g = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
  if (!g) return [];
  return [...Object.values(g.attributes), g.index].filter((a) => a && (a as Kept).isBufferAttribute && !(a as unknown as THREE.InstancedBufferAttribute).isInstancedBufferAttribute) as Kept[];
};
/** Notice when these reach the graphics card. Call before they're first drawn. */
export function track(list: Iterable<THREE.Object3D>) {
  for (const o of list) for (const a of parts(o)) a.onUpload(uploaded);
}
/** Nothing's going to read or change these again: the graphics card has the only copy it needs. */
export function letGo(list: Iterable<THREE.Object3D>) {
  for (const o of list) {
    const g = (o as THREE.Mesh).geometry;
    if (!g) continue;
    if (!g.boundingSphere) g.computeBoundingSphere();
    if (!g.boundingBox) g.computeBoundingBox();
    for (const a of parts(o)) if (a.up) drop(a);
    else a.done = true;
  }
}

/** These are never going to be drawn as they are, so there's no need to hang on to them. */
export function forget(list: Iterable<THREE.BufferGeometry>) {
  for (const g of list) for (const a of parts({ geometry: g } as THREE.Mesh)) drop(a);
}

/** `chunk`: how big a patch of the town goes in one mesh; `small`: the same for wee details, which are drawn more finely from close by. */
export function bake(scene: THREE.Scene, chunk = 90, small = 30) {
  const buckets = new Map<string, { mat: THREE.Material; near: number; casts: boolean; geos: (THREE.BufferGeometry | null)[][] }>();
  for (const root of statics) {
    root.updateMatrixWorld(true);
    root.traverse((o: any) => {
      if (!o.isMesh) return;
      const mesh = o as THREE.Mesh;
      const geo = mesh.geometry;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const groups = Array.isArray(mesh.material) && geo.groups.length
        ? geo.groups
        : [{ start: 0, count: geo.index ? geo.index.count : geo.getAttribute('position').count, materialIndex: 0 }];
      const wp = new THREE.Vector3().setFromMatrixPosition(mesh.matrixWorld);
      // wee details can ask not to be drawn past a certain distance
      const near: number = mesh.userData.near ?? 0, size = near ? small : chunk;
      const ci = `${Math.floor(wp.x / size)},${Math.floor(wp.z / size)}`;
      for (const gr of groups) {
        const mat = mats[gr.materialIndex ?? 0];
        if (!mat) continue;
        const painted = !!mat.userData.vc && !!geo.getAttribute('color'), both = !!mat.userData.both || (!!(mat as THREE.MeshStandardMaterial).vertexColors && !!(mat as THREE.MeshStandardMaterial).map);
        const rep = repeatOf(mat);
        const subs = (near && groups.length === 1 && !Array.isArray(mesh.material) ? versions(geo, mat) : [geo]).map((v, i, all) => {
          if (v === all[i - 1]) return null;
          const sub = subGeometry(v, gr.start, v === geo ? gr.count : Infinity, painted, both);
          if (rep) {
            const uv = sub.getAttribute('uv') as THREE.BufferAttribute;
            for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * rep.repeat.x + rep.offset.x, uv.getY(i) * rep.repeat.y + rep.offset.y);
          }
          return sub.applyMatrix4(mesh.matrixWorld);
        });
        const cm = canonical(mat);
        const casts = !near || !!mesh.userData.casts;
        const key = `${cm.uuid}|${ci}|${near}|${casts}`;
        let b = buckets.get(key);
        if (!b) buckets.set(key, (b = { mat: cm, near, casts, geos: [] }));
        b.geos.push(subs);
      }
    });
  }
  const out: THREE.Mesh[] = [];
  for (const { mat, near, casts, geos } of buckets.values()) {
    const merged = mergeGeometries(geos.map((g) => g[0]!), false);
    if (!merged) continue;
    merged.computeBoundingSphere();
    slimNormals(merged);
    if (geos.some((g) => g[1] || g[2])) {
      const mid = mergeGeometries(geos.map((g) => g[1] ?? g[0]!), false), far = mergeGeometries(geos.map((g) => g[2] ?? g[1] ?? g[0]!), false);
      slimNormals(mid);
      slimNormals(far);
      hasVersions(merged, [mid, far]);
    }
    const m = new THREE.Mesh(merged, mat);
    const transparent = (mat as any).transparent;
    m.castShadow = !transparent && casts;
    m.receiveShadow = true;
    m.userData.batch = true;
    m.userData.near = near * (PLATFORM.mobile ? 0.5 : 1);
    scene.add(m);
    out.push(m);
  }
  statics.length = 0;
  for (const m of ready) scene.add(m);
  out.push(...ready);
  ready.length = 0;
  track(out);
  return out;
}
