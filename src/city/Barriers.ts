import * as THREE from 'three';
import * as Road from '../world/Road';
import { flat, fromStreet, gaps, Street, streetGround, toRoad, wall } from '../world/Road';
import { XMAS } from '../season/Season';
import { addLamp } from '../season/Lamps';
import { BK, City, F, LF, P2, P3, Pen, RT, Stuff, TP, UN } from './Mesher';
import { board } from './Front';
import { INK } from './Signs';
import { DARK, mul, P, paint } from './Styles';

/**
 * What shuts the streets that aren't on the route: a line of water-filled barriers across each
 * mouth, hooked end to end. They stand on the same curve as the rail that does the stopping (see
 * Town.rails), which leaves the building line at a tangent and comes back to it at one, so anything
 * that runs into them slides along and out the other end.
 */
const RED = P('#c2261f'), WHITE = P('#e8e6df'), STEEL = P('#8f959a'), AMBER = P('#ffab24');

/** A moulding whose ends can stand at different heights. */
function sloped(p: Pen, s: Stuff, prof: readonly P2[], x0: number, x1: number, g0: number, g1: number, shade: readonly number[]) {
  for (let i = 0; i < prof.length - 1; i++) {
    const [z0, y0] = prof[i], [z1, y1] = prof[i + 1], dz = z1 - z0, dy = y1 - y0, l = Math.hypot(dz, dy) || 1;
    p.quad(s, [x0, g0 + y0, z0], [x1, g1 + y0, z0], [x1, g1 + y1, z1], [x0, g0 + y1, z1], [0, -dz / l, dy / l], [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], [shade[i], shade[i], shade[i + 1], shade[i + 1]]);
  }
  for (const [x, g, flipIt] of [[x0, g0, false], [x1, g1, true]] as const) {
    const q: P3[] = prof.map(([z, y]) => [x, g + y, z]);
    // front to back over the top, seen from the left; the other way round from the right
    p.poly(s, flipIt ? q : q.reverse(), 0.7);
  }
}
const UNIT: P2[] = [[0, -0.06], [0, 0.15], [-0.13, 0.42], [-0.15, 0.9], [-0.18, 0.95], [-0.32, 0.95], [-0.35, 0.9], [-0.37, 0.42], [-0.5, 0.15], [-0.5, -0.06]];
const USHADE = [0.55, 0.85, 0.86, 1, 1.05, 1.05, 1, 0.86, 0.85, 0.55];

export const barrierGround = (x: number, z: number) => {
  const r = toRoad(x, z);
  // on the carriageway of the side street or its pavements, whichever is there
  return Road.H(r.s, r.u);
};

export function closeStreets(city: City, from: number, to: number) {
  for (const g of gaps()) {
    if (g.a < from || g.b > to) continue;
    const side = g.side;
    // the curve, walked at even paces, left to right as seen from the road
    const pts: { p: P2; s: number }[] = [];
    let last: P2 | null = null, L = 0;
    const N = Math.ceil((g.b - g.a) / 0.1), run: { p: P2; s: number; l: number }[] = [];
    for (let i = 0; i <= N; i++) {
      const s = g.a - 0.25 + ((g.b - g.a + 0.5) * i) / N, v = flat(s, side * wall(s, side)), p: P2 = [v.x, v.z];
      if (last) L += Math.hypot(p[0] - last[0], p[1] - last[1]);
      run.push({ p, s, l: L });
      last = p;
    }
    const n = Math.max(3, Math.round(L / 1.92));
    let k = 0;
    for (let i = 0; i <= n; i++) {
      const want = (L * i) / n;
      while (k < run.length - 1 && run[k].l < want) k++;
      pts.push(run[k]);
    }
    if (side > 0) pts.reverse();
    const mid = pts[Math.floor(n / 2)].p;
    city.at(mid[0], mid[1]);
    for (let i = 0; i < n; i++) {
      const [a, b] = [pts[i].p, pts[i + 1].p], l = Math.hypot(b[0] - a[0], b[1] - a[1]), p = new Pen(city).face(a[0], a[1], (b[0] - a[0]) / l, (b[1] - a[1]) / l);
      p.du = i * 1.7;
      const g0 = barrierGround(p.wx(0.1, -0.2), p.wz(0.1, -0.2)), g1 = barrierGround(p.wx(l - 0.1, -0.2), p.wz(l - 0.1, -0.2));
      const s = i % 2 ? WHITE : RED, lo: Stuff = { m: 'paint', t: mul(s.t, 0.55) };
      sloped(p, s, UNIT, 0.02, l - 0.02, g0, g1, USHADE);
      const at = (x: number) => g0 + ((g1 - g0) * x) / l;
      p.city.small(() => {
        // forklift slots, ribs, the filler cap
        for (const x of [l * 0.28, l * 0.72]) p.quad(DARK, [x - 0.15, at(x) + 0.02, 0.006], [x + 0.15, at(x) + 0.02, 0.006], [x + 0.15, at(x) + 0.12, 0.006], [x - 0.15, at(x) + 0.12, 0.006], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]);
        for (const x of [l * 0.1, l * 0.9]) p.quad(lo, [x - 0.02, at(x) + 0.42, -0.124], [x + 0.02, at(x) + 0.42, -0.124], [x + 0.02, at(x) + 0.88, -0.143], [x - 0.02, at(x) + 0.88, -0.143], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]);
        p.turn(DARK, l / 2, -0.25, [[0.05, at(l / 2) + 0.95], [0.05, at(l / 2) + 0.98], [0.0001, at(l / 2) + 0.985]], 8);
        // a strip of reflective tape
        p.quad(i % 2 ? RED : WHITE, [0.2, at(0.2) + 0.6, -0.133], [l - 0.2, at(l - 0.2) + 0.6, -0.133], [l - 0.2, at(l - 0.2) + 0.76, -0.139], [0.2, at(0.2) + 0.76, -0.139], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]], 1.05);
      });
      if (i % 3 === 1) {
        // an amber lamp
        const x = l - 0.04, y = at(x) + 0.93, q = p.turned(x, -0.25, 0);
        q.box(P('#2a2c2e'), -0.07, 0.07, y, y + 0.16, -0.07, 0.07, F | LF | RT | BK | TP);
        q.turn(AMBER, 0, 0, [[0.09, y + 0.16], [0.1, y + 0.24], [0.08, y + 0.33], [0.0001, y + 0.35]], 10, XMAS ? 2 : 1.15);
        if (XMAS) addLamp(p.world(x, y + 0.3, -0.05), 0xff9a20, 0.5, 5);
      }
    }
    for (const st of g.streets) signs(city, st);
  }
}

/** ROAD CLOSED, and which road, on frames behind the barriers. */
function signs(city: City, st: Street) {
  // square across the street, facing out of it
  let t = st.t0;
  const p = new THREE.Vector3();
  for (; t < st.len; t += 0.25) {
    fromStreet(st, t, 0, p);
    const r = toRoad(p.x, p.z);
    if (r.u * st.side > wall(r.s, st.side) + 1.25) break;
  }
  fromStreet(st, t, 0, p);
  city.at(p.x, p.z);
  // left to right as seen from the route, looking up the street
  const pen = new Pen(city).face(p.x, p.z, -st.dz, st.dx), gnd = (x: number) => streetGround(st, pen.wx(x, 0), pen.wz(x, 0));
  const put = (xc: number, y: number, w: number, h: number, bg: string, ink: number, text: string, z: number, face: 'condensed' | 'poster' = 'condensed') => {
    const g = gnd(xc), y0 = g + y;
    pen.box(STEEL, xc - w / 2, xc + w / 2, y0, y0 + h, z - 0.03, z, LF | RT | TP | UN | BK, 0.7);
    board(pen, xc - w / 2, xc + w / 2, y0, y0 + h, z, paint(bg), ink, text, face, 0.6, 0.86);
    pen.city.small(() => {
      const e = 0.022, c = P(ink === INK.white ? '#efefea' : '#121212');
      pen.box(c, xc - w / 2 + 0.03, xc + w / 2 - 0.03, y0 + 0.03, y0 + 0.03 + e, z, z + 0.004, F);
      pen.box(c, xc - w / 2 + 0.03, xc + w / 2 - 0.03, y0 + h - 0.03 - e, y0 + h - 0.03, z, z + 0.004, F);
      pen.box(c, xc - w / 2 + 0.03, xc - w / 2 + 0.03 + e, y0 + 0.03, y0 + h - 0.03, z, z + 0.004, F);
      pen.box(c, xc + w / 2 - 0.03 - e, xc + w / 2 - 0.03, y0 + 0.03, y0 + h - 0.03, z, z + 0.004, F);
    });
    for (const x of [xc - w * 0.32, xc + w * 0.32]) {
      pen.box(STEEL, x - 0.02, x + 0.02, g - 0.02, y0 + h * 0.5, z - 0.08, z - 0.04, F | LF | RT | BK);
      pen.box(STEEL, x - 0.02, x + 0.02, g - 0.02, g + 0.03, z - 0.5, z + 0.3, LF | RT | TP | F);
      // sandbags
      pen.box(P('#a08a5c'), x - 0.18, x + 0.18, g, g + 0.13, z - 0.42, z - 0.12, F | LF | RT | TP | BK, 0.85);
    }
  };
  const roomy = st.hw > 3.2;
  put(roomy ? -0.95 : 0, 0.98, 1.6, 0.62, '#b4151b', INK.white, 'ROAD CLOSED', 0);
  if (roomy) put(1.05, 0.98, 1.75, 0.62, '#f2c21c', INK.black, st.name, -0.05);
  else put(0, 1.68, 1.6, 0.36, '#f2c21c', INK.black, st.name, 0);
}
