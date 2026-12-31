import * as THREE from 'three';
import { G } from '../ctx';
import type { HUD } from '../ui/HUD';

export interface LogItem {
  label: string;
  count: number;
  points: number;
}

/** Quips for the damage invoice. */
const COSTS: Record<string, [number, string]> = {
  'Whisky Barrel': [1850, 'Whisky barrel (18yr, now 0yr)'],
  'Communal Bin': [420, 'Communal bin, contents redistributed'],
  Bollard: [260, 'Bollard (historic, allegedly)'],
  'Lamp Post': [1900, 'Victorian lamp post'],
  'Tourist Bowled': [0, 'Tourist inconvenienced (apology letter)'],
  'Pigeon Panic': [5, 'Pigeon relocation fee'],
  'A-Board': [45, 'Pavement sign ("HAGGIS SUPPER £14")'],
  'Shop Window': [780, 'Shop window, plate glass'],
  Mannequin: [220, 'Mannequin (kilted, now unkilted)'],
  'Shortbread Tin': [12, 'Tin of shortbread (now crumbs)'],
  'Fluffy Coo': [25, 'Wee fluffy coo (traumatised)'],
  'Bagpiper Bowled': [600, 'Bagpipes, deflated'],
  'Market Stall': [350, 'Market stall'],
  Haggis: [12, 'Haggis (free range)'],
  'Phone Box': [3400, 'Red telephone box'],
  'Wall Brick': [35, 'Old Town wall brick'],
  Scaffolding: [300, 'Scaffolding (was holding things up)'],
  'Crown Spire': [185000, 'Crown spire, St Giles\' Cathedral, c.1495'],
  'Adam Smith': [210000, 'Statue of Adam Smith (cost passed on to the consumer)'],
  'MARKET CORRECTION!': [0, 'Economic consultancy ("it was always going to fall")'],
  'Mercat Cross': [480000, 'Mercat Cross unicorn, national animal'],
  'Fringe Stage': [900, 'Fringe venue (seated 4, generously)'],
  'Tolbooth Clock': [64000, 'Canongate Tolbooth clock'],
  'Palace Gates': [125000, 'Gates, Palace of Holyroodhouse (Royal)'],
  'Traffic Cone': [8, 'Traffic cone (we found it on a statue)'],
  Bench: [380, 'Memorial bench'],
  'Crowd Barrier': [90, 'Crowd barrier'],
  'Ghost Tour Guide': [0, 'Ghost tour guide (now actually spooked)'],
  'EJECTED!': [0, 'Ambulance (non-emergency, mostly laughing)'],
  'KILT LIFT!': [0, 'Counselling for witnesses'],
  // only at Christmas
  'Christmas Tree': [95, 'Christmas tree (real; now really mulch)'],
  Snowman: [0, 'Snowman (three bairns inconsolable)'],
  Present: [40, 'Present, opened early'],
  Nutcracker: [650, 'Nutcracker, cracked'],
  'Candy Cane': [15, 'Candy cane, ornamental (do not lick)'],
  'Carol Singer': [0, 'Carol singer (went up an octave)'],
  'SILENT NIGHT!': [250, 'Choir practice, from the top'],
  // the long course
  'Diversion Sign': [70, 'Diversion sign (now diverted)'],
  Portaloo: [1200, 'Portaloo, occupied (deep clean + therapy)'],
  Broomstick: [40, 'Broomstick (non-flying, as it turns out)'],
  'BROOM BROOM!': [0, 'Quidditch league complaint'],
  'Picnic Bench': [260, 'Beer garden bench'],
  Pint: [6, 'Pint of heavy, spilt'],
  "ROUND'S ON YOU!": [480, 'Replacement round for the whole beer garden'],
  'Drinker Spilled': [0, 'Drinker relocated (still holding pint)'],
  'Memorial Railing': [150, 'Memorial railing'],
  'Covenanters Memorial': [24000, "Covenanters' Memorial (a very stern letter)"],
  'Parked Car': [3800, 'Parked car (fully comprehensive, hopefully)'],
  'Traffic Warden': [0, 'Traffic warden (has issued you a ticket)'],
  'Hotel Doorman': [0, 'Doorman of the Caledonian (top hat recovered)'],
  'Big Wheel Leg': [900, 'Big wheel support leg'],
  'Big Wheel': [380000, 'Big wheel, Princes Street (now somewhere else)'],
  'Ticket Booth': [600, 'Big wheel ticket booth'],
  'TRAM-BOOZLED!': [16000000, 'Tram (another one, sorry)'],
  Scarf: [25, 'Cashmere scarf (ish)'],
  Fudge: [4, 'Tablet, crumbled'],
  'ENGINE ON!': [0, 'Noise complaint'],
  Digger: [42000, 'Mini digger (tram works)'],
  Skip: [800, 'Skip, unskipped'],
  Rubble: [2, 'Tram-works rubble (it was rubble before)'],
  'Road Works Fence': [55, 'Road works fencing'],
  'Road Works Sign': [90, 'TRAM WORKS sign'],
  Workie: [0, 'Workie (on a break anyway)'],
  'Queen Victoria': [260000, 'Statue of Queen Victoria (Royal, again)'],
  'WE ARE NOT AMUSED!': [0, 'Formal apology to the Palace'],
  'SPLASHDOWN!': [7500, 'Coastguard callout, Firth of Forth'],
  'FINISHED!': [0, 'Finish line repainting'],
  'Hearts Fan': [0, 'Hearts fan (claims it was a dive)'],
  'Hibs Fan': [0, 'Hibs fan (wants it checked by VAR)'],
  'DERBY DAY!': [9500, 'Police overtime, Edinburgh derby'],
  'SKOOSH!': [1, 'One can of SKOOSH, fizzy ginger (no deposit returned)'],
  'Wee Marcher': [0, 'Wee marcher (popped; there are always more)'],
  'NONE SAVED!': [0, 'Rescue services (arrived too late)'],
  'POLIS Car': [24000, 'Police car (POLIS), written off'],
  'Police Box': [3800, 'Police box (listed, sadly)'],
  'FIVE STARS!': [12000, 'Police helicopter callout'],
  'Arcade Cabinet': [1500, 'Arcade cabinet (high score lost forever)'],
  // odds and ends, both ways down
  'Ramp Sign': [60, 'RAMP sign (you found it)'],
  'Plastic Chair': [9, 'Plastic chair, stackable (unstacked)'],
  'Tartan Cart': [310, 'Tartan cart, hand-pushed (until today)'],
  'Tartan Bolt': [85, 'Bolt of tartan, unrolled the length of the High Street'],
  'Mime Bowled': [0, 'Mime (had no comment)'],
  'Stallholder Bowled': [0, 'Stallholder (a bargain while it lasted)'],
  Fountain: [92000, 'Fountain, Holyrood forecourt (still running, everywhere)'],
  'Heart of Midlothian': [15, 'Heart of Midlothian, rinsed'],
  'SPAT ON THE HEART!': [0, 'Good luck, one lifetime (as per tradition)'],
  'CROWN JEWEL!': [0, 'Prayers of thanks that nobody was under it'],
  'BARREL BOWLING!': [0, 'Lane hire and shoes'],
  'HAGGIS HAT-TRICK!': [0, 'Haggis conservation order'],
  'FRINGE BENEFIT!': [120, 'Refunds to the whole audience (all 4 of them)'],
  'THROUGH THE WALL!': [18000, 'Archaeologist, to put a 500-year-old wall back in order'],
  'BACK IN!': [0, 'Unlicensed boarding of a moving vehicle'],
  'Seagull Scramble': [5, 'Seagull (is keeping your name on file)'],
  'Chevron Sign': [140, 'Chevron sign (it did say to turn)'],
  'Black Cab': [46000, 'Black cab (the meter was running)'],
  'White Van': [9800, 'White van (no tools were left in it overnight)'],
  'Café Table': [160, 'Café table, pavement seating'],
  'Diner Disturbed': [0, 'Diner (flat white now on trousers)'],
  'TERRACE TRASHED!': [2600, 'Outdoor dining licence, revoked'],
  Influencer: [0, 'Influencer (thanks you for the content)'],
  'GONE VIRAL!': [0, 'Takedown request, 4.2 million views'],
  'SUNSET FILTER!': [0, 'One ruined golden hour'],
  'Wizard Fan': [0, 'Wizard fan (tried a spell; no effect)'],
  'WANDS DOWN!': [0, 'Owl post, returned to sender'],
  Cyclist: [0, 'Cyclist (has it all on camera)'],
  Bike: [900, 'Bicycle, now two unicycles'],
  Steward: [0, 'Match steward (hi-vis not hi-vis enough)'],
  Football: [30, 'Match ball (still in play)'],
  'Giant Inflatable Ball': [450, 'Giant inflatable football'],
  Smashed: [120, 'Sundries'],
};

export class Scoring {
  score = 0;
  combo = 0;
  mult = 1;
  lastHit = -10;
  log = new Map<string, LogItem>();
  biggest = { pts: 0, label: '' };
  /** The bill's been written: whatever's still falling over is on the house. */
  private closed = false;

  constructor(private hud: HUD) {}

  award(label: string, base: number, pos: THREE.Vector3, byPlayer = true, kind = '') {
    if (this.closed) return 0;
    const now = G.time;
    if (now - this.lastHit < 1.6) this.combo++;
    else this.combo = 1;
    this.lastHit = now;
    this.mult = 1 + Math.min(4, Math.floor((this.combo - 1) / 3) * 0.5);
    let mult = this.mult;
    if (kind === 'tourist' && base <= 200) {
      // crowds: each further person of the same sort is worth a bit less (down to 35%), and people
      // keep a combo going but are only multiplied up to x2, so ploughing a crowd can't outscore
      // the set pieces
      const n = this.log.get(label)?.count ?? 0;
      base = Math.round(Math.max(base * 0.35, base * Math.pow(0.9, n)));
      mult = Math.min(mult, 2);
    }
    const pts = Math.round(base * mult);
    this.score += pts;
    const item = this.log.get(label) ?? { label, count: 0, points: 0 };
    item.count++;
    item.points += pts;
    this.log.set(label, item);
    this.hud.popup(label === 'Smashed' ? '' : label, pts, pos);
    this.hud.setScore(this.score);
    this.hud.setCombo(this.mult, this.combo);
    G.sfx.coin(1 + Math.min(1, this.combo * 0.04));
    if (pts > this.biggest.pts) this.biggest = { pts, label };
    if (pts >= 2000) G.bigMoment(pts >= 4000 ? 1 : 0.6);
    if (!kind) {
      if (this.combo > 0 && this.combo % 8 === 0) G.commentary.say('combo');
      else if (pts >= 400) G.commentary.maybe('big', 0.5);
      else G.commentary.maybe('hit', 0.18);
    }
    return pts;
  }

  /** No more points for this run. */
  close() {
    this.closed = true;
    this.combo = 0;
    this.mult = 1;
    this.hud.setCombo(1, 0);
  }

  update() {
    if (this.combo && G.time - this.lastHit > 1.6) {
      this.combo = 0;
      this.mult = 1;
      this.hud.setCombo(1, 0);
    }
  }

  invoice() {
    const rows: { desc: string; qty: number; cost: number }[] = [];
    for (const item of this.log.values()) {
      const [unit, desc] = COSTS[item.label] ?? [Math.round(80 + (hash(item.label) % 900)), item.label];
      rows.push({ desc, qty: item.count, cost: unit * item.count });
    }
    rows.sort((a, b) => b.cost - a.cost);
    return rows;
  }
}

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}
