/**
 * Edinburgh, as the game knows it. Pure data: the long course's centre line, how wide each stretch
 * is, and every street that meets the route but isn't on it.
 *
 * Headings, the order of the junctions, which side each street leaves on and at what angle all come
 * from the real street map; the castle loop (Royal Mile, Victoria Street, Grassmarket, King's
 * Stables Road, Lothian Road, Princes Street) is drawn at one scale, about 1 : 2.5, so the vistas
 * line up. Turns are opened out until a trolley can make them, and Leith Walk is shortened.
 */

export interface Stretch {
  len: number;
  /** Degrees, + = left. */
  turn: number;
  /** + = downhill. */
  grade: number;
  name?: string;
}
const T = (len: number, turn: number, grade: number, name?: string): Stretch => ({ len, turn, grade, name });

/** The long course from the George IV Bridge junction on. */
export const LONG: Stretch[] = [
  T(52, -87, 0.035, 'junction'), // right off the Lawnmarket on to George IV Bridge
  T(8, 0, 0.015, 'givb'),
  T(46, -113, 0.05, 'victoria'), // right, and back on itself, into Victoria Street
  T(46, 42, 0.09, 'vicmid'), // which sweeps left as it drops
  T(40, 76, 0.1, 'bow'), // the West Bow
  T(6, 0, 0.05, 'bowfoot'),
  T(38, -99, 0.03, 'bowturn'), // right into the Grassmarket
  T(96, 4, 0.006, 'grassmarket'),
  T(22, -22, -0.012, 'westport'),
  T(40, 0, 0.0, 'ksr'), // King's Stables Road, round the foot of the castle rock
  T(26, -37, -0.01, 'ksrbend'),
  T(118, 0, -0.028, 'ksr2'),
  T(20, 28, -0.035, 'ksrtop'),
  T(6, 0, -0.03),
  T(30, -68, -0.02, 'lothianbend'),
  T(56, 2, -0.012, 'lothian'),
  T(38, -82.2, 0.0, 'westend'), // right at the West End
  T(215, 0, 0.004, 'princes'),
  T(215, 0, 0.001),
  T(26, 30, 0.025, 'eastend'), // left at the Balmoral
  T(92, 56, 0.05, 'leithst'),
  T(8, 0, 0.03, 'picardy'),
  T(28, -40, 0.03, 'londonrd'),
  T(300, 10, 0.028, 'leithwalk'),
  T(32, 66, 0.012, 'foot'), // left at the Foot of the Walk
  T(80, 0, 0.01, 'junctionst'),
  T(24, -26, 0.012, 'ferryrd'),
  T(10, 0, 0.012),
  T(32, 50, 0.012, 'newhaven'),
  T(30, 0, 0.01),
  T(22, 20, 0.01, 'pierplace'),
  T(84, 0, 0.008, 'starbank'),
  T(14, -10, -0.03, 'seawall'), // a kink towards the sea wall and up the slipway
];

export type M = Record<string, number>;

/** A stretch with its own widths: building lines left and right, and the carriageway's half width. */
export interface Zone {
  s0: number;
  s1: number;
  l?: number;
  r?: number;
  hw?: number;
  /** Length of the splay at each end. */
  t?: number;
}

export const longZones = (m: M): Zone[] => [
  { s0: 104, s1: m.victoria + 34, l: 10.4, r: 9.2, hw: 5.0, t: 8 },
  { s0: m.victoria + 34, s1: m.bow + 18, l: 7.9, r: 7.6, hw: 4.2, t: 8 },
  { s0: m.bow + 18, s1: m.grassmarket - 6, l: 10.2, r: 8.4, hw: 4.6, t: 10 },
  { s0: m.grassmarket - 6, s1: m.westport + 6, l: 10.6, r: 21, hw: 4.6, t: 14 },
  { s0: m.westport + 6, s1: m.lothianbend - 2, l: 8.4, r: 8.4, hw: 4.4, t: 8 },
  { s0: m.lothianbend - 2, s1: m.westend, l: 11, r: 10.4, hw: 6.0, t: 12 },
  { s0: m.westend, s1: m.eastend + 6, l: 12.6, r: 12.2, hw: 6.3, t: 14 },
  { s0: m.eastend + 6, s1: m.leithwalk - 4, l: 11.2, r: 11.2, hw: 6.0, t: 12 },
  { s0: m.leithwalk - 4, s1: m.foot - 4, l: 11.6, r: 11.6, hw: 5.8, t: 12 },
  { s0: m.foot - 4, s1: m.ferryrd - 4, l: 9.8, r: 9.8, hw: 4.8, t: 10 },
  { s0: m.ferryrd - 4, s1: m.pierplace + 10, l: 9.6, r: 9.4, hw: 4.8, t: 10 },
  { s0: m.pierplace + 10, s1: m.end + 4, l: 8.6, r: 8.2, hw: 4.6, t: 10 },
];

/** Squares that open off the Royal Mile. */
export interface Bay {
  side: 1 | -1;
  s0: number;
  s1: number;
  w: number;
  name: string;
}
export const RM_BAYS: Bay[] = [
  { side: 1, s0: 134, s1: 222, w: 12.2, name: 'Parliament Square' },
  { side: 1, s0: 332, s1: 372, w: 11.0, name: 'Hunter Square' },
  { side: -1, s0: 466, s1: 512, w: 10.8, name: 'Canongate' },
  { side: 1, s0: 585.5, s1: 680, w: 22, name: 'Palace Forecourt' },
  { side: -1, s0: 585.5, s1: 680, w: 15.4, name: 'Palace Forecourt' },
];

export type Surf = 'setts' | 'asphalt';
/** The look of a stretch of buildings. */
export type Look = 'oldtown' | 'cockburn' | 'bridges' | 'victoria' | 'grassmarket' | 'ksr' | 'lothian' | 'princes' | 'newtown' | 'leithst' | 'leith' | 'junction' | 'newhaven';

/** A street that meets the route but isn't on it. It gets built, then shut with barriers. */
export interface SideStreet {
  name: string;
  /** Where its centre line leaves the route's. */
  s: number;
  side: 1 | -1;
  /** Degrees from straight ahead, towards `side`: 90 is square on, more leans back. */
  ang: number;
  /** Half width between the building lines, and of the carriageway. */
  w: number;
  hw: number;
  /** How much of it is built, from the route's centre line. */
  len: number;
  /** + = downhill away from the route. */
  grade?: number;
  /** Take the heading from this point on the route instead (streets that carry on where the route turns off). */
  ref?: number;
  surf?: Surf;
  look?: Look;
  /** Kerb radius at the corners. */
  r?: number;
  /** What closes the far end of the view: a building across it, or nothing (open to the skyline). */
  end?: 'land' | 'open';
}

const RM_TOP: SideStreet[] = [
  { name: 'RAMSAY LANE', s: 22, side: -1, ang: 94, w: 4.6, hw: 2.7, len: 38, grade: 0.12, surf: 'setts', look: 'oldtown', r: 2.5, end: 'open' },
  { name: 'JOHNSTON TERRACE', s: 92, side: 1, ang: 128, w: 6.4, hw: 3.9, len: 62, grade: 0.05, surf: 'asphalt', look: 'oldtown', r: 4, end: 'open' },
];

/** The Royal Mile's side streets, castle to palace. */
export const RM_STREETS: SideStreet[] = [
  ...RM_TOP,
  { name: 'BANK STREET', s: 124, side: -1, ang: 88, w: 7.4, hw: 4.6, len: 50, grade: 0.07, surf: 'asphalt', look: 'bridges', r: 5, end: 'open' },
  { name: 'GEORGE IV BRIDGE', s: 122, side: 1, ang: 88, w: 8.2, hw: 5.0, len: 74, grade: 0.015, surf: 'asphalt', look: 'bridges', r: 5 },
  { name: "ST GILES' STREET", s: 152, side: -1, ang: 86, w: 5.6, hw: 3.4, len: 48, grade: 0.09, surf: 'setts', look: 'cockburn', r: 3.5, end: 'open' },
  { name: 'COCKBURN STREET', s: 326, side: -1, ang: 74, w: 6.6, hw: 3.9, len: 62, grade: 0.09, surf: 'setts', look: 'cockburn', r: 5 },
  { name: 'NORTH BRIDGE', s: 386, side: -1, ang: 90, w: 8.6, hw: 5.4, len: 78, grade: 0.012, surf: 'asphalt', look: 'bridges', r: 6, end: 'open' },
  { name: 'SOUTH BRIDGE', s: 386, side: 1, ang: 90, w: 8.2, hw: 5.2, len: 70, grade: 0.008, surf: 'asphalt', look: 'bridges', r: 5 },
  { name: 'BLACKFRIARS STREET', s: 407, side: 1, ang: 88, w: 4.8, hw: 2.9, len: 48, grade: 0.09, surf: 'setts', look: 'oldtown', r: 3 },
  { name: 'JEFFREY STREET', s: 444, side: -1, ang: 92, w: 6.4, hw: 3.8, len: 54, grade: 0.04, surf: 'setts', look: 'cockburn', r: 4 },
  { name: "ST MARY'S STREET", s: 444, side: 1, ang: 88, w: 6.6, hw: 4.0, len: 58, grade: 0.06, surf: 'asphalt', look: 'oldtown', r: 4 },
  { name: 'NEW STREET', s: 520, side: -1, ang: 88, w: 5.4, hw: 3.2, len: 46, grade: 0.09, surf: 'setts', look: 'oldtown', r: 3, end: 'open' },
  { name: "REID'S CLOSE", s: 536, side: 1, ang: 90, w: 4.2, hw: 2.4, len: 42, grade: 0.03, surf: 'setts', look: 'oldtown', r: 2.5 },
];

/** The long course's side streets, in order. `J` is where it leaves the Royal Mile. */
export const longStreets = (m: M, J: number): SideStreet[] => [
  ...RM_TOP,
  { name: 'BANK STREET', s: J + 9, ref: J, side: -1, ang: 90, w: 7.4, hw: 4.6, len: 50, grade: 0.07, surf: 'asphalt', look: 'bridges', r: 6, end: 'open' },
  { name: 'THE ROYAL MILE', s: J, ref: J, side: -1, ang: 0, w: 7.6, hw: 4.6, len: 104, grade: 0.07, surf: 'setts', look: 'oldtown', r: 6, end: 'open' },
  { name: 'GEORGE IV BRIDGE', s: m.givb + 6, ref: m.givb + 4, side: -1, ang: 0, w: 8.4, hw: 5.0, len: 92, grade: 0.012, surf: 'asphalt', look: 'bridges', r: 6 },
  { name: 'COWGATE', s: m.bowfoot + 8, ref: m.bowfoot + 2, side: -1, ang: 82, w: 5.6, hw: 3.4, len: 44, grade: 0.03, surf: 'setts', look: 'oldtown', r: 4 },
  { name: 'CANDLEMAKER ROW', s: m.bowfoot + 6, ref: m.bowfoot + 2, side: -1, ang: 14, w: 5.4, hw: 3.3, len: 70, grade: -0.09, surf: 'setts', look: 'oldtown', r: 4 },
  { name: 'WEST PORT', s: m.westport + 1, ref: m.westport, side: -1, ang: 24, w: 5.8, hw: 3.6, len: 78, grade: -0.05, surf: 'setts', look: 'grassmarket', r: 5 },
  { name: 'LOTHIAN ROAD', s: m.lothianbend + 17, ref: m.lothian + 4, side: -1, ang: 180, w: 10.6, hw: 6.0, len: 78, grade: -0.02, surf: 'asphalt', look: 'lothian', r: 6 },
  { name: 'SHANDWICK PLACE', s: m.westend + 12, ref: m.westend, side: -1, ang: 92, w: 9.0, hw: 5.6, len: 78, grade: 0.0, surf: 'asphalt', look: 'newtown', r: 7 },
  { name: 'QUEENSFERRY STREET', s: m.westend + 8, ref: m.westend, side: -1, ang: 12, w: 7.2, hw: 4.6, len: 80, grade: 0.01, surf: 'asphalt', look: 'newtown', r: 6 },
  { name: 'SOUTH CHARLOTTE STREET', s: m.princes + 27, side: -1, ang: 90, w: 7.6, hw: 4.8, len: 70, grade: -0.02, surf: 'asphalt', look: 'newtown', r: 5, end: 'open' },
  { name: 'CASTLE STREET', s: m.princes + 100, side: -1, ang: 90, w: 8.4, hw: 4.6, len: 74, grade: -0.025, surf: 'setts', look: 'newtown', r: 5 },
  { name: 'FREDERICK STREET', s: m.princes + 180, side: -1, ang: 90, w: 8.2, hw: 5.0, len: 74, grade: -0.03, surf: 'setts', look: 'newtown', r: 5 },
  { name: 'HANOVER STREET', s: m.princes + 239, side: -1, ang: 90, w: 8.2, hw: 5.0, len: 74, grade: -0.03, surf: 'asphalt', look: 'newtown', r: 5 },
  { name: 'THE MOUND', s: m.princes + 239, side: 1, ang: 100, w: 8.4, hw: 5.0, len: 46, grade: -0.07, surf: 'asphalt', look: 'princes', r: 7, end: 'open' },
  { name: 'SOUTH ST DAVID STREET', s: m.princes + 318, side: -1, ang: 90, w: 7.8, hw: 4.6, len: 74, grade: -0.03, surf: 'asphalt', look: 'newtown', r: 5 },
  { name: 'WAVERLEY BRIDGE', s: m.princes + 346, side: 1, ang: 90, w: 8.0, hw: 4.8, len: 42, grade: 0.03, surf: 'asphalt', look: 'princes', r: 6, end: 'open' },
  { name: 'SOUTH ST ANDREW STREET', s: m.princes + 372, side: -1, ang: 90, w: 7.8, hw: 4.6, len: 74, grade: -0.03, surf: 'asphalt', look: 'newtown', r: 5 },
  { name: 'NORTH BRIDGE', s: m.princes + 418, side: 1, ang: 90, w: 8.8, hw: 5.6, len: 84, grade: -0.012, surf: 'asphalt', look: 'bridges', r: 6, end: 'open' },
  { name: 'WATERLOO PLACE', s: m.eastend + 4, ref: m.eastend, side: 1, ang: 2, w: 8.4, hw: 5.2, len: 88, grade: -0.02, surf: 'asphalt', look: 'newtown', r: 6, end: 'open' },
  { name: 'YORK PLACE', s: m.picardy + 8, ref: m.picardy, side: -1, ang: 84, w: 9.0, hw: 5.6, len: 70, grade: -0.03, surf: 'asphalt', look: 'newtown', r: 7 },
  { name: 'BROUGHTON STREET', s: m.picardy + 6, ref: m.picardy, side: -1, ang: 22, w: 6.4, hw: 4.0, len: 70, grade: 0.06, surf: 'asphalt', look: 'leith', r: 6, end: 'open' },
  { name: 'LONDON ROAD', s: m.leithwalk + 8, side: 1, ang: 70, w: 8.4, hw: 5.4, len: 58, grade: 0.02, surf: 'asphalt', look: 'leith', r: 7 },
  { name: 'GAYFIELD SQUARE', s: m.leithwalk + 24, side: -1, ang: 70, w: 6.6, hw: 3.6, len: 58, grade: 0.03, surf: 'setts', look: 'newtown', r: 4 },
  { name: 'MONTGOMERY STREET', s: m.leithwalk + 46, side: 1, ang: 98, w: 6.8, hw: 4.0, len: 44, grade: 0.015, surf: 'setts', look: 'leith', r: 4 },
  { name: 'ANNANDALE STREET', s: m.leithwalk + 58, side: -1, ang: 82, w: 6.6, hw: 4.0, len: 62, grade: 0.03, surf: 'asphalt', look: 'leith', r: 4 },
  { name: 'BRUNSWICK ROAD', s: m.leithwalk + 86, side: 1, ang: 92, w: 6.8, hw: 4.2, len: 64, grade: 0.01, surf: 'asphalt', look: 'leith', r: 5 },
  { name: 'McDONALD ROAD', s: m.leithwalk + 92, side: -1, ang: 82, w: 6.8, hw: 4.2, len: 66, grade: 0.02, surf: 'asphalt', look: 'leith', r: 5 },
  { name: 'ALBERT STREET', s: m.leithwalk + 122, side: 1, ang: 86, w: 6.2, hw: 3.8, len: 64, grade: 0.01, surf: 'setts', look: 'leith', r: 4 },
  { name: 'PILRIG STREET', s: m.leithwalk + 146, side: -1, ang: 72, w: 6.8, hw: 4.2, len: 68, grade: 0.02, surf: 'asphalt', look: 'leith', r: 6 },
  { name: 'IONA STREET', s: m.leithwalk + 158, side: 1, ang: 88, w: 6.2, hw: 3.8, len: 64, grade: 0.01, surf: 'setts', look: 'leith', r: 4 },
  { name: 'DALMENY STREET', s: m.leithwalk + 190, side: 1, ang: 90, w: 6.2, hw: 3.8, len: 64, grade: 0.01, surf: 'setts', look: 'leith', r: 4 },
  { name: 'BALFOUR STREET', s: m.leithwalk + 204, side: -1, ang: 78, w: 6.2, hw: 3.8, len: 62, grade: 0.02, surf: 'setts', look: 'leith', r: 4 },
  { name: 'LORNE STREET', s: m.leithwalk + 222, side: 1, ang: 90, w: 6.0, hw: 3.6, len: 60, grade: 0.01, surf: 'setts', look: 'leith', r: 4 },
  { name: 'JANE STREET', s: m.leithwalk + 254, side: -1, ang: 91, w: 5.6, hw: 3.3, len: 38, grade: 0.01, surf: 'asphalt', look: 'leith', r: 3.5 },
  { name: 'MANDERSTON STREET', s: m.leithwalk + 262, side: 1, ang: 92, w: 5.8, hw: 3.5, len: 58, grade: 0.0, surf: 'setts', look: 'leith', r: 4 },
  { name: 'DUKE STREET', s: m.foot + 7, ref: m.foot, side: 1, ang: 62, w: 7.6, hw: 4.8, len: 76, grade: 0.0, surf: 'asphalt', look: 'junction', r: 6 },
  { name: 'CONSTITUTION STREET', s: m.foot + 5, ref: m.foot, side: 1, ang: 4, w: 6.6, hw: 4.0, len: 86, grade: 0.012, surf: 'setts', look: 'junction', r: 6 },
  { name: 'HENDERSON STREET', s: m.junctionst + 26, side: 1, ang: 80, w: 6.4, hw: 4.0, len: 62, grade: 0.01, surf: 'asphalt', look: 'junction', r: 5 },
  { name: 'BONNINGTON ROAD', s: m.junctionst + 48, side: -1, ang: 118, w: 6.6, hw: 4.2, len: 50, grade: -0.01, surf: 'asphalt', look: 'junction', r: 5 },
  { name: 'FERRY ROAD', s: m.ferryrd + 4, ref: m.ferryrd, side: -1, ang: 62, w: 7.6, hw: 4.8, len: 78, grade: -0.01, surf: 'asphalt', look: 'junction', r: 6 },
  { name: 'COMMERCIAL STREET', s: m.newhaven + 7, ref: m.newhaven, side: 1, ang: 44, w: 7.6, hw: 4.8, len: 78, grade: 0.012, surf: 'asphalt', look: 'junction', r: 6, end: 'open' },
  { name: 'NEWHAVEN MAIN STREET', s: m.pierplace + 1, side: -1, ang: 68, w: 5.0, hw: 3.0, len: 40, grade: -0.02, surf: 'setts', look: 'newhaven', r: 4 },
  { name: 'LAVEROCKBANK ROAD', s: m.starbank + 40, side: -1, ang: 94, w: 5.6, hw: 3.4, len: 46, grade: -0.05, surf: 'asphalt', look: 'newhaven', r: 4 },
];

/** What's painted on the road, added together. */
export const PAINT = { CENTRE: 1, LANES: 2, YELLOW_L: 4, YELLOW_R: 8, BAYS_L: 16, ROUTE: 32, CYCLE_L: 64, TRAM: 128 } as const;
export function paintAt(m: M | null, s: number): number {
  const P = PAINT, yellow = P.YELLOW_L | P.YELLOW_R;
  if (surfaceAt(m, s) === 'setts' || !m) return P.ROUTE; // the Old Town keeps its setts clear
  if (s < m.victoria + 26) return P.ROUTE | yellow | P.CENTRE;
  if (s < m.ksr + 6) return P.ROUTE | yellow;
  if (s < m.ksrtop + 8) return P.ROUTE | P.CENTRE | P.BAYS_L | P.YELLOW_R;
  if (s < m.westend) return P.ROUTE | yellow | P.CENTRE | P.LANES;
  if (s < m.eastend + 6) return P.ROUTE | yellow | (s > m.princes && s < m.eastend - 4 ? P.TRAM : 0); // the trams have the middle of Princes Street
  if (s < m.leithwalk) return P.ROUTE | yellow | P.CENTRE | P.LANES;
  if (s < m.foot - 6) return P.ROUTE | P.YELLOW_R | P.CENTRE | (s > m.leithwalk + 4 && s < m.foot - 10 ? P.CYCLE_L | P.TRAM : 0);
  if (s < m.starbank) return P.ROUTE | yellow | P.CENTRE;
  return P.ROUTE | P.YELLOW_R | P.CENTRE;
}
/** Where there are lights to cross at. */
export const crossingsOf = (m: M | null) => m ? [m.givb + 28, m.lothian + 14, m.westend + 8, m.princes + 60, m.princes + 134, m.princes + 206, m.princes + 262, m.eastend - 32, m.leithst + 34, m.londonrd + 76 - 13, m.leithwalk + 134, m.leithwalk + 238, m.junctionst + 12, m.ferryrd + 22, m.pierplace - 14] : [];

/** What the carriageway is laid with along the route: setts in the Old Town, tarmac elsewhere. */
export function surfaceAt(m: M | null, s: number): Surf {
  if (!m) return s > 587 ? 'asphalt' : 'setts'; // the palace forecourt
  if (s < m.junction + 8) return 'setts';
  if (s < m.victoria + 26) return 'asphalt'; // George IV Bridge
  if (s < m.westport + 10) return 'setts'; // Victoria Street, the West Bow, the Grassmarket
  return 'asphalt';
}
