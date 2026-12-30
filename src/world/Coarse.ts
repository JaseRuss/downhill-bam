import * as THREE from 'three';

/** An attribute's numbers as they come out, with none of the bother of asking for them one at a time. */
function plainly(a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, k: number) {
  if (a.array instanceof Float32Array && a.itemSize === k && (a as THREE.BufferAttribute).isBufferAttribute) return a.array;
  const out = new Float32Array(a.count * k);
  for (let i = 0, o = 0; i < a.count; i++) for (let j = 0; j < k; j++) out[o++] = a.getComponent(i, j);
  return out;
}

/**
 * The same model with less in it, for further off, once for each of `cells`. Corners within that
 * many metres of each other become one, so whatever was finer than that goes and everything else
 * stays where it was. Thin things (railings, wires, flex) are only ever thinned out along their length: a bar never closes up to
 * nothing. Corners that face different ways, or are different colours, are kept apart, so edges stay
 * sharp and paint stays where it's put.
 */
export function coarser(g: THREE.BufferGeometry, ...cells: number[]): (THREE.BufferGeometry | null)[] {
  const pos = g.getAttribute('position'), nor = g.getAttribute('normal'), uv = g.getAttribute('uv'), col = g.getAttribute('color');
  const n = pos.count, ix = g.index, tris = Math.floor((ix ? ix.count : n) / 3);
  if (!nor || tris < 24) return cells.map(() => null);
  const I = ix?.array, at = (i: number) => (I ? I[i] : i);
  const P0 = plainly(pos, 3), N0 = plainly(nor, 3), C0 = col && plainly(col, 3), U0 = uv && plainly(uv, 2);

  // corners in the same place are the same corner
  let size = 1024;
  while (size < n * 2) size *= 2;
  const table = new Int32Array(size).fill(-1), mask = size - 1;
  const spot = new Int32Array(n), px: number[] = [], py: number[] = [], pz: number[] = [];
  for (let i = 0; i < n; i++) {
    const x = Math.round(P0[i * 3] * 4096), y = Math.round(P0[i * 3 + 1] * 4096), z = Math.round(P0[i * 3 + 2] * 4096);
    let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & mask;
    for (;;) {
      const k = table[h];
      if (k < 0) { table[h] = spot[i] = px.length; px.push(x); py.push(y); pz.push(z); break; }
      if (px[k] === x && py[k] === y && pz[k] === z) { spot[i] = k; break; }
      h = (h + 1) & mask;
    }
  }
  const m = px.length;

  // each piece that hangs together, and how thick it is
  const up = new Int32Array(m);
  for (let i = 0; i < m; i++) up[i] = i;
  const top = (i: number) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let t = 0; t < tris; t++) {
    const a = top(spot[at(t * 3)]);
    up[top(spot[at(t * 3 + 1)])] = a;
    up[top(spot[at(t * 3 + 2)])] = top(a);
  }
  const area = new Float64Array(m), box = new Float32Array(m * 6);
  for (let i = 0; i < m; i++) for (let k = 0; k < 3; k++) { box[i * 6 + k] = 1e9; box[i * 6 + 3 + k] = -1e9; }
  for (let i = 0; i < m; i++) {
    const r = top(i) * 6, x = px[i] / 4096, y = py[i] / 4096, z = pz[i] / 4096;
    if (x < box[r]) box[r] = x;
    if (y < box[r + 1]) box[r + 1] = y;
    if (z < box[r + 2]) box[r + 2] = z;
    if (x > box[r + 3]) box[r + 3] = x;
    if (y > box[r + 4]) box[r + 4] = y;
    if (z > box[r + 5]) box[r + 5] = z;
  }
  for (let t = 0; t < tris; t++) {
    const a = spot[at(t * 3)], b = spot[at(t * 3 + 1)], c = spot[at(t * 3 + 2)];
    const ax = px[b] - px[a], ay = py[b] - py[a], az = pz[b] - pz[a], bx = px[c] - px[a], by = py[c] - py[a], bz = pz[c] - pz[a];
    area[top(a)] += Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx) / 2 / 4096 / 4096;
  }
  return cells.map((cell) => {
    const step = (r: number) => Math.min(cell, (0.55 * area[r]) / (4 * Math.hypot(box[r * 6 + 3] - box[r * 6], box[r * 6 + 4] - box[r * 6 + 1], box[r * 6 + 5] - box[r * 6 + 2]) + 1e-6));

    // corners of one piece that share a cell go to the middle of themselves
    table.fill(-1);
    const place = new Int32Array(m), kr: number[] = [], ki: number[] = [], kj: number[] = [], kk: number[] = [], sx: number[] = [], sy: number[] = [], sz: number[] = [], sn: number[] = [];
    for (let q = 0; q < m; q++) {
      const r = top(q), c = Math.max(step(r), 1e-4), x = px[q] / 4096, y = py[q] / 4096, z = pz[q] / 4096;
      const i = Math.round((x - box[r * 6]) / c), j = Math.round((y - box[r * 6 + 1]) / c), k = Math.round((z - box[r * 6 + 2]) / c);
      let h = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(k, 83492791) ^ Math.imul(r, 39916801)) & mask;
      for (;;) {
        const e = table[h];
        if (e < 0) { table[h] = place[q] = kr.length; kr.push(r); ki.push(i); kj.push(j); kk.push(k); sx.push(x); sy.push(y); sz.push(z); sn.push(1); break; }
        if (kr[e] === r && ki[e] === i && kj[e] === j && kk[e] === k) { place[q] = e; sx[e] += x; sy[e] += y; sz[e] += z; sn[e]++; break; }
        h = (h + 1) & mask;
      }
    }

    // and what's left of the surface: one corner for each way it faces and each colour it is
    table.fill(-1);
    const to = new Int32Array(n).fill(-1), vp: number[] = [], vk: number[] = [], vn: number[] = [], sum: number[] = [], index: number[] = [];
    const W = 10;
    const corner = (i: number) => {
      if (to[i] >= 0) return to[i];
      const p = place[spot[i]], x = N0[i * 3], y = N0[i * 3 + 1], z = N0[i * 3 + 2], X = Math.abs(x), Y = Math.abs(y), Z = Math.abs(z);
      const face = X > Y && X > Z ? (x > 0 ? 0 : 1) : Y > Z ? (y > 0 ? 2 : 3) : z > 0 ? 4 : 5;
      const r = C0 ? C0[i * 3] : 1, gr = C0 ? C0[i * 3 + 1] : 1, b = C0 ? C0[i * 3 + 2] : 1, u = U0 ? U0[i * 2] : 0, v = U0 ? U0[i * 2 + 1] : 0;
      const key = face + 6 * (Math.round(r * 6) + 8 * (Math.round(gr * 6) + 8 * (Math.round(b * 6) + 8 * ((Math.round(u * 12) & 255) + 256 * (Math.round(v * 12) & 255)))));
      let h = (Math.imul(p, 73856093) ^ Math.imul(key, 19349663)) & mask;
      for (;;) {
        let e = table[h];
        if (e < 0) {
          table[h] = e = vp.length;
          vp.push(p); vk.push(key); vn.push(0);
          for (let q = 0; q < W; q++) sum.push(0);
        }
        if (vp[e] === p && vk[e] === key) {
          const o = e * W;
          vn[e]++;
          sum[o] += x; sum[o + 1] += y; sum[o + 2] += z; sum[o + 3] += r; sum[o + 4] += gr; sum[o + 5] += b; sum[o + 6] += u; sum[o + 7] += v;
          return (to[i] = e);
        }
        h = (h + 1) & mask;
      }
    };
    for (let t = 0; t < tris; t++) {
      const a = at(t * 3), b = at(t * 3 + 1), c = at(t * 3 + 2), A = place[spot[a]], B = place[spot[b]], C = place[spot[c]];
      if (A === B || B === C || A === C) continue;
      index.push(corner(a), corner(b), corner(c));
    }
    if (!index.length || index.length > tris * 3 * 0.8) return null;

    const N = vp.length, out = new THREE.BufferGeometry();
    const like = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, get: (e: number, k: number) => number) => {
      const b = new THREE.BufferAttribute(new (a.array.constructor as Float32ArrayConstructor)(N * a.itemSize), a.itemSize, a.normalized);
      for (let e = 0; e < N; e++) for (let k = 0; k < a.itemSize; k++) b.setComponent(e, k, get(e, k));
      return b;
    };
    const P = [sx, sy, sz];
    out.setAttribute('position', like(pos, (e, k) => P[k][vp[e]] / sn[vp[e]]));
    out.setAttribute('normal', like(nor, (e, k) => (k > 2 ? 0 : sum[e * W + k] / (Math.hypot(sum[e * W], sum[e * W + 1], sum[e * W + 2]) || 1))));
    if (uv) out.setAttribute('uv', like(uv, (e, k) => sum[e * W + 6 + k] / vn[e]));
    if (col) out.setAttribute('color', like(col, (e, k) => (k > 2 ? 1 : sum[e * W + 3 + k] / vn[e])));
    out.setIndex(new THREE.BufferAttribute(N > 65535 ? new Uint32Array(index) : new Uint16Array(index), 1));
    return out;
  });
}

/**
 * Foliage with less in it, for further off: only `keep` of the twigs, each `grow` times the size, so
 * from where the difference can't be made out it's as thick as it was.
 */
export function thinner(g: THREE.BufferGeometry, keep: number, grow: number): THREE.BufferGeometry | null {
  const pos = g.getAttribute('position'), n = pos.count, ix = g.index, tris = Math.floor((ix ? ix.count : n) / 3), at = (i: number) => (ix ? ix.getX(i) : i);
  // a twig is a run of triangles that share corners with the one before
  const first: number[] = [];
  let seen = new Set<string>();
  const where = (i: number) => `${Math.round(pos.getX(i) * 4096)},${Math.round(pos.getY(i) * 4096)},${Math.round(pos.getZ(i) * 4096)}`;
  for (let t = 0; t < tris; t++) {
    const k = [where(at(t * 3)), where(at(t * 3 + 1)), where(at(t * 3 + 2))];
    if (!k.some((q) => seen.has(q))) { first.push(t); seen = new Set(); }
    for (const q of k) seen.add(q);
  }
  if (first.length < 12) return null;
  first.push(tris);
  const take: number[] = [], p: number[] = [];
  for (let f = 0, due = 0.5; f < first.length - 1; f++) {
    if ((due += keep) < 1) continue;
    due -= 1;
    const a = first[f] * 3, b = first[f + 1] * 3, o = pos, N = b - a;
    let x = 0, y = 0, z = 0;
    for (let i = a; i < b; i++) { const q = at(i); x += o.getX(q) / N; y += o.getY(q) / N; z += o.getZ(q) / N; }
    for (let i = a; i < b; i++) { const q = at(i); take.push(q); p.push(x + (o.getX(q) - x) * grow, y + (o.getY(q) - y) * grow, z + (o.getZ(q) - z) * grow); }
  }
  const out = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) {
    const b = new THREE.BufferAttribute(new (a.array.constructor as Float32ArrayConstructor)(take.length * a.itemSize), a.itemSize, a.normalized);
    for (let e = 0; e < take.length; e++) for (let k = 0; k < a.itemSize; k++) b.setComponent(e, k, name === 'position' ? p[e * 3 + k] : a.getComponent(take[e], k));
    out.setAttribute(name, b);
  }
  out.setIndex(take.map((_, i) => i));
  return out;
}

/** How fine each version of a model is, in metres. The first is the model itself. */
export const CELL = [0, 0.025, 0.07];

const made = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry[]>();
/** When they've been worked out already, for something put together from other models. */
export const hasVersions = (g: THREE.BufferGeometry, less: THREE.BufferGeometry[]) => made.set(g, [g, ...less]);
/** A model as it is and, where there's anything to be saved, as it looks from further and further off. */
export function versions(g: THREE.BufferGeometry, mat: THREE.Material): THREE.BufferGeometry[] {
  let v = made.get(g);
  if (!v) {
    const twigs = !!mat.userData.both;
    const [mid, far] = twigs ? [thinner(g, 0.45, 1.4), thinner(g, 0.2, 1.9)] : coarser(g, CELL[1], CELL[2]);
    v = [g, mid ?? g, far ?? mid ?? g];
    made.set(g, v);
  }
  return v;
}
