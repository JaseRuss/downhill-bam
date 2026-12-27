import { baseH, edge, flat, gaps, KERB } from '../world/Road';
import { BK, City, F, LF, P2, P3, Pen, RT, Stuff } from './Mesher';
import { railings } from './Front';
import { mul, STONES, StoneName, tint } from './Styles';

/**
 * Walls and railings along the side of the route where nothing's built: a kirkyard, the gardens, the
 * foot of the castle rock, the shore. They keep to the building line and stop at the mouths of streets.
 */
export interface WallSpec {
  side: 1 | -1;
  s0: number;
  s1: number;
  /** Height of the stonework above the pavement, and its thickness. */
  h: number;
  t?: number;
  stone?: StoneName;
  mat?: 'ashlar' | 'rubble';
  /** Height of the railings on top, if there are any. */
  rail?: number;
  /** How far down it goes on the far side. */
  drop?: number;
  /** Set back from the building line. */
  back?: number;
  /** A pier every so often. */
  piers?: number;
}

export function boundary(city: City, w: WallSpec) {
  const { side } = w, T = w.t ?? 0.42, st = w.stone ?? 'grey';
  const body: Stuff = { m: w.mat ?? 'rubble', t: mul(tint(w.mat ?? 'rubble', STONES[st]), 0.95) }, cope: Stuff = { m: 'dressed', t: tint('dressed', STONES[st]) };
  const at = (s: number): P2 => {
    const v = flat(s, side * (edge(s, side) + (w.back ?? 0)));
    return [v.x, v.z];
  };
  // the stretches clear of any mouth
  const runs: [number, number][] = [];
  let a = w.s0;
  for (const g of gaps().filter((q) => q.side === side && q.b > w.s0 && q.a < w.s1).sort((p, q) => p.a - q.a)) {
    if (g.a > a) runs.push([a, g.a]);
    a = Math.max(a, g.b);
  }
  if (w.s1 > a) runs.push([a, w.s1]);
  for (const [r0, r1] of runs) {
    if (r1 - r0 < 0.6) continue;
    let s = r0, du = 0;
    while (s < r1 - 0.05) {
      let step = 5.6;
      for (; step > 1.2; step *= 0.6) {
        const A = at(s), B = at(Math.min(r1, s + step)), M = at(Math.min(r1, s + step / 2));
        if (Math.hypot((A[0] + B[0]) / 2 - M[0], (A[1] + B[1]) / 2 - M[1]) < 0.02) break;
      }
      const s2 = r1 - s < step * 1.3 ? r1 : s + step;
      // left to right as seen from the road
      const [P, Q] = side > 0 ? [at(s2), at(s)] : [at(s), at(s2)], [sp, sq] = side > 0 ? [s2, s] : [s, s2];
      const l = Math.hypot(Q[0] - P[0], Q[1] - P[1]), yp = baseH(sp) + KERB, yq = baseH(sq) + KERB, h = w.h, d = w.drop ?? 0.6;
      city.at((P[0] + Q[0]) / 2, (P[1] + Q[1]) / 2);
      const p = new Pen(city).face(P[0], P[1], (Q[0] - P[0]) / l, (Q[1] - P[1]) / l);
      p.du = side > 0 ? -du : du;
      const lo = Math.min(yp, yq);
      // front and back, sloping top and bottom
      p.quad(body, [0, yp - 0.35, 0], [l, yq - 0.35, 0], [l, yq + h, 0], [0, yp + h, 0], [0, 0, 1], [[0, yp - 0.35], [l, yq - 0.35], [l, yq + h], [0, yp + h]], [0.72, 0.72, 1, 1]);
      p.quad(body, [l, lo - d, -T], [0, lo - d, -T], [0, yp + h, -T], [l, yq + h, -T], [0, 0, -1], [[-l, lo - d], [0, lo - d], [0, yp + h], [-l, yq + h]], [0.8, 0.8, 1, 1]);
      // a coping with a weathered top
      const prof: P2[] = [[-0.0, -0.02], [0.06, 0.0], [0.06, 0.1], [-T * 0.35, 0.17], [-T * 0.65, 0.17], [-T - 0.06, 0.1], [-T - 0.06, 0.0], [-T, -0.02]], sh = [0.6, 0.9, 1, 1.08, 1.08, 1, 0.9, 0.6];
      let v0 = 0;
      for (let i = 0; i < prof.length - 1; i++) {
        const [z0, y0] = prof[i], [z1, y1] = prof[i + 1], dz = z1 - z0, dy = y1 - y0, n = Math.hypot(dz, dy) || 1;
        p.quad(cope, [0, yp + h + y0, z0], [l, yq + h + y0, z0], [l, yq + h + y1, z1], [0, yp + h + y1, z1], [0, -dz / n, dy / n], [[0, v0], [l, v0], [l, v0 + n], [0, v0 + n]], [sh[i], sh[i], sh[i + 1], sh[i + 1]]);
        v0 += n;
      }
      const end = (x: number, y: number, right: boolean) => {
        const q: P3[] = [[x, y - 0.35, 0], [x, y - 0.35, -T], [x, y + h + 0.1, -T], [x, y + h + 0.1, 0]];
        p.poly(body, right ? q : [...q].reverse(), 0.9);
      };
      if (s === r0) end(side > 0 ? l : 0, side > 0 ? yq : yp, side > 0);
      if (s2 >= r1 - 0.01) end(side > 0 ? 0 : l, side > 0 ? yp : yq, side < 0);
      if (w.rail) railings(p, 0, l, yp + h + 0.16, yq + h + 0.16, -T / 2, w.rail);
      if (w.piers) {
        // spaced along the whole wall, however it's been cut up to follow the kerb
        for (let c = Math.ceil((du - 0.001) / w.piers) * w.piers; c < du + l - 0.001; c += w.piers) {
          const x = side > 0 ? l - (c - du) : c - du, y = yp + ((yq - yp) * x) / l;
          p.box(body, x - 0.32, x + 0.32, y - 0.35, y + h + 0.42, -T - 0.12, 0.12, F | LF | RT | BK, 1);
          p.run(cope, [[0.12, y + h + 0.42], [0.2, y + h + 0.46], [0.2, y + h + 0.58], [-T / 2, y + h + 0.78]], x - 0.4, x + 0.4, LF | RT, [0.7, 0.95, 1, 1.08]);
          p.poly(cope, [[x + 0.4, y + h + 0.58, -T - 0.2], [x - 0.4, y + h + 0.58, -T - 0.2], [x - 0.4, y + h + 0.78, -T / 2], [x + 0.4, y + h + 0.78, -T / 2]]);
        }
      }
      du += l;
      s = s2;
    }
  }
}
