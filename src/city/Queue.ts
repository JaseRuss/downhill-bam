import * as THREE from 'three';
import { G } from '../ctx';
import { bus, BUS_SIZE } from '../art/Bus';
import { car, CarKind, carLength, carWidth } from '../art/Cars';
import { rng } from '../art/Textures';
import { addStatic } from '../world/Batcher';
import * as Road from '../world/Road';
import { bulb } from '../season/Bulbs';
import { XMAS } from '../season/Season';
import { QUALITY } from '../core/Platform';

/**
 * Whoever was coming down a side street when they shut it. The traffic that wanted out is nose to
 * the barriers, on the left; the odd one facing the other way has given up and is off home.
 */
const TINTS = [0xc9ced2, 0x1c1d20, 0x8f979e, 0x7a1118, 0x1d3a68, 0xe9e9e6, 0x3d4a44, 0x55606a, 0x24466e, 0xb8a27c];
type Kind = CarKind | 'bus';
const sizeOf = (k: Kind): [number, number] => (k === 'bus' ? [BUS_SIZE[0], BUS_SIZE[2]] : [carLength(k), carWidth(k)]);

export function trafficJam(from: number, to: number) {
  const f = new THREE.Vector3(), b = new THREE.Vector3(), at = new THREE.Vector3();
  let buses = 0;
  Road.STREETS.forEach((st, n) => {
    if (st.mA < from || st.mB > to) return;
    const r = rng(n * 53 + 17);
    /** Stand something on the street with its nose at `t`, facing the route (`out` = facing away). */
    const put = (kind: Kind, t: number, out: boolean) => {
      const [L, W] = sizeOf(kind), hw = st.hw, side = out ? -1 : 1;
      // keep left, but not up on the pavement
      const v = side * Math.max(Math.min(hw / 2 + 0.1, hw - W / 2 - 0.35), W / 2 + 0.25) * (hw < 3 ? 0 : 1);
      const mid = t + L / 2, dir = out ? 1 : -1;
      Road.fromStreet(st, mid + dir * L * 0.29, v, f);
      Road.fromStreet(st, mid - dir * L * 0.29, v, b);
      Road.fromStreet(st, mid, v, at);
      const y = (p: THREE.Vector3) => { const q = Road.toRoad(p.x, p.z); return Road.H(q.s, q.u); };
      const yf = y(f), yb = y(b), g = kind === 'bus' ? bus(buses++) : car(kind, kind === 'taxi' ? 0x121316 : kind === 'van' ? (r() < 0.7 ? 0xecedea : 0x26456b) : TINTS[Math.floor(r() * TINTS.length)], Math.floor(r() * 8));
      g.position.set(at.x, (yf + yb) / 2, at.z);
      g.rotation.set(0, Math.atan2(-st.dz * dir, st.dx * dir) + (r() - 0.5) * 0.05, Math.atan2(yf - yb, L * 0.58), 'YZX');
      g.traverse((o) => { o.userData.near = 150; o.userData.casts = true; });
      addStatic(g);
      const spot = new THREE.Object3D();
      spot.position.copy(g.position);
      spot.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), g.rotation.y);
      G.contacts.add(spot, L / 2, W / 2, 0, 0.92);
      if (XMAS && r() < 0.8) {
        // engines running, for the heater
        g.updateMatrixWorld();
        const h = kind === 'bus' ? 0.78 : kind === 'van' ? 0.92 : 0.7;
        for (const z of [-1, 1]) {
          bulb(g.localToWorld(new THREE.Vector3(L / 2 + 0.02 - (kind === 'bus' ? 0 : 0.1), h, z * W * 0.36)), 0xfff1d6, 0.34);
          bulb(g.localToWorld(new THREE.Vector3(-L / 2 - 0.02, h + 0.15, z * W * 0.42)), 0xff2418, 0.2);
        }
      }
      return t + L;
    };
    const wide = st.hw >= 4.4 && st.surf !== 'setts', room = st.len - 4;
    let t = st.t0 + 2.3 + r() * 0.8;
    const many = QUALITY.detail >= 1 ? 1 + Math.floor(r() * 2.6) : 1;
    if (r() < 0.12) return; // quiet round here
    for (let i = 0; i < many; i++) {
      const x = r(), kind: Kind = wide && i === (many > 1 && n % 4 === 1 ? 1 : 0) && (n * 7) % 5 < 4 ? 'bus' : x < 0.4 ? 'hatch' : x < 0.62 ? 'suv' : x < 0.8 ? 'van' : 'taxi';
      if (t + sizeOf(kind)[0] > room) break;
      t = put(kind, t, false) + 1 + r() * 1.6;
    }
    if (st.hw > 3.5 && r() < 0.45) {
      const k: Kind = r() < 0.5 ? 'taxi' : r() < 0.5 ? 'hatch' : 'suv', t1 = st.t0 + 7 + r() * 12;
      if (t1 + 5 < room) put(k, t1, true);
    }
  });
}
