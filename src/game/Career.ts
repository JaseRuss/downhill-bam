import { VEHICLES, VehicleId } from '../vehicle/Vehicles';
import { addRun, Cosmetic, COSMETICS, freshTally, LOOK, RunTally, Slot, Tally } from './Cosmetics';

/**
 * Persistent progress, kept in localStorage: the career points bank, best scores, which stretch of
 * the course is open, and which vehicles are in the garage.
 */
export interface CareerData {
  bank: number;
  runs: number;
  best: Record<string, number>;
  goals: string[];
  vehicles: VehicleId[];
  vehicle: VehicleId;
  /** The stage picked on the slider, or 0 for whichever the vehicle's for. */
  stage: number;
  splashes: number;
  /** Side objectives: running totals, what they've unlocked, and what's being worn. */
  tally: Tally;
  cosmetics: string[];
  equip: Partial<Record<Slot, string>>;
}

export interface RunSummary {
  score: number;
  tier: number;
  finished: boolean;
  splash: boolean;
  tally?: RunTally;
}

export interface Goal {
  id: string;
  title: string;
  /** What it unlocks, in words. */
  reward: string;
  tier?: number;
  vehicle?: VehicleId;
  /** Can't be done any nearer the start than this stage. */
  stage?: number;
  /** Current progress and target (for the progress bar). */
  progress(d: CareerData, run?: RunSummary): [number, number];
  done(d: CareerData, run?: RunSummary): boolean;
}

export const STAGES = [
  { tier: 1, name: 'The Royal Mile', finish: 'Holyrood Palace' },
  { tier: 2, name: 'The Grassmarket Diversion', finish: 'the Grassmarket' },
  { tier: 3, name: 'Up to Princes Street', finish: 'the East End of Princes Street' },
  { tier: 4, name: 'Leith Walk & the Shore', finish: 'the Firth of Forth' },
];

const best = (d: CareerData) => Math.max(0, ...Object.values(d.best));

export const GOALS: Goal[] = [
  {
    id: 'grassmarket',
    title: 'Score 5,000 in one run',
    reward: 'The Grassmarket Diversion + the Leaf-Blower Trolley',
    tier: 2,
    vehicle: 'blower',
    progress: (d, r) => [Math.max(best(d), r?.score ?? 0), 5000],
    done: (d, r) => Math.max(best(d), r?.score ?? 0) >= 5000,
  },
  {
    id: 'princes',
    title: 'Bank 25,000 career points',
    reward: "Up to Princes Street + Granny McLeod's Mobility Scooter",
    tier: 3,
    vehicle: 'scooter',
    progress: (d) => [d.bank, 25000],
    done: (d) => d.bank >= 25000,
  },
  {
    id: 'leith',
    title: 'Reach the East End of Princes Street',
    reward: 'Leith Walk & the Shore + the Golf Buggy',
    tier: 4,
    vehicle: 'buggy',
    stage: 3,
    progress: (_d, r) => [r && r.tier >= 3 && r.finished ? 1 : 0, 1],
    done: (_d, r) => !!(r && r.tier >= 3 && r.finished),
  },
  {
    id: 'forth',
    title: 'Drive off Starbank Road into the Forth',
    reward: 'Sir Saltalot, the Council Gritter',
    vehicle: 'gritter',
    stage: 4,
    progress: (d, r) => [d.splashes + (r?.splash ? 1 : 0) > 0 ? 1 : 0, 1],
    done: (d, r) => d.splashes > 0 || !!r?.splash,
  },
  {
    id: 'bigrun',
    title: 'Score 30,000 in one run',
    reward: 'Bragging rights (and a gold-plated invoice)',
    progress: (d, r) => [Math.max(best(d), r?.score ?? 0), 30000],
    done: (d, r) => Math.max(best(d), r?.score ?? 0) >= 30000,
  },
];

const KEY = 'downhillbam.career.v1';

function fresh(): CareerData {
  return { bank: 0, runs: 0, best: {}, goals: [], vehicles: ['trolley'], vehicle: 'trolley', stage: 0, splashes: 0, tally: freshTally(), cosmetics: [], equip: {} };
}

export class Career {
  data: CareerData;

  constructor() {
    this.data = fresh();
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) this.data = { ...fresh(), ...JSON.parse(raw) };
      else {
        // carry over a best score from before the career existed
        const old = Number(localStorage.getItem('downhillbam.best.royalmile') || 0);
        if (old) this.data.best[1] = old;
      }
    } catch {}
    // the bathtub was retired: anyone who'd earned it gets the gritter
    const old = this.data.vehicles as string[];
    if (old.includes('bathtub')) this.data.vehicles = [...old.filter((v) => v !== 'bathtub'), 'gritter'] as VehicleId[];
    if ((this.data.vehicle as string) === 'bathtub') this.data.vehicle = 'gritter';
    if (!this.data.vehicles.includes(this.data.vehicle)) this.data.vehicle = 'trolley';
    this.data.tally = { ...freshTally(), ...this.data.tally };
    this.syncLook();
  }

  /** Publish what's equipped (dropping anything not actually owned) for the models to read. */
  private syncLook() {
    const d = this.data;
    for (const k of Object.keys(LOOK) as Slot[]) delete LOOK[k];
    for (const c of COSMETICS) {
      if (d.equip[c.slot] === c.id && d.cosmetics.includes(c.id)) LOOK[c.slot] = c.id;
    }
    d.equip = { ...LOOK };
  }

  /** The kit bag and its side objectives open the first time he ends up in the Forth. */
  get kitOpen() {
    return this.data.splashes > 0;
  }

  /** Wear something (or pass null to take the slot back to normal). */
  equip(slot: Slot, id: string | null) {
    if (id && !this.data.cosmetics.includes(id)) return;
    if (id) this.data.equip[slot] = id;
    else delete this.data.equip[slot];
    this.syncLook();
    this.save();
  }

  save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch {}
  }

  /** How much of the course is open: 1 = Royal Mile only … 4 = all the way to the sea. */
  get tier() {
    let t = 1;
    for (const g of GOALS) if (g.tier && this.data.goals.includes(g.id)) t = Math.max(t, g.tier);
    return t;
  }

  bestFor(tier: number) {
    return this.data.best[tier] ?? 0;
  }

  /** The next goal still to do (goals are done in order). */
  get next(): Goal | undefined {
    return GOALS.find((g) => !this.data.goals.includes(g.id));
  }

  /** Take something else out, on the stage it's for. */
  setVehicle(v: VehicleId) {
    if (!this.data.vehicles.includes(v) || v === this.data.vehicle) return;
    this.data.vehicle = v;
    this.data.stage = 0;
    this.save();
  }

  /** The stage that's up next: the one picked, if it's open, or else the one the vehicle's for. */
  get stage() {
    const { vehicle, stage } = this.data;
    // no engine, so there's no getting it up the hill to Princes Street
    if (vehicle === 'trolley') return 1;
    return Number.isInteger(stage) && stage >= 1 && stage <= this.tier ? stage : Math.min(VEHICLES[vehicle].stage, this.tier);
  }

  /** Pick a stage. False if what's in the garage can't go there. */
  setStage(n: number) {
    if (n > this.tier || (this.data.vehicle === 'trolley' && n > 1)) return false;
    this.data.stage = n;
    this.save();
    return true;
  }

  /** Bank a finished run. Returns the goals completed by it. */
  record(run: RunSummary) {
    const d = this.data;
    d.runs++;
    d.bank += run.score;
    const prevBest = d.best[run.tier] ?? 0;
    const record = run.score > prevBest;
    if (record) d.best[run.tier] = run.score;
    const wasOpen = this.kitOpen;
    if (run.splash) d.splashes++;
    const newly: Goal[] = [];
    // goals unlock in order; one run can tick off several
    for (const g of GOALS) {
      if (d.goals.includes(g.id)) continue;
      if (!g.done(d, run)) break;
      d.goals.push(g.id);
      if (g.vehicle && !d.vehicles.includes(g.vehicle)) d.vehicles.push(g.vehicle);
      newly.push(g);
    }
    // side objectives: any order, and they keep counting whatever stage you're on
    // (nothing counts until the kit bag is open; the run that opens it does)
    const extras = run.tally ? this.addTally(run.tally) : [];
    this.save();
    return { newly, record, prevBest, extras, kitOpened: !wasOpen && this.kitOpen };
  }

  /** Count a run's numbers towards the side objectives. Returns anything that unlocks. */
  private addTally(run: RunTally) {
    const d = this.data;
    const extras: Cosmetic[] = [];
    if (!this.kitOpen) return extras;
    d.tally = addRun(d.tally, run);
    for (const c of COSMETICS) {
      if (d.cosmetics.includes(c.id)) continue;
      const [cur, max] = c.progress(d.tally);
      if (cur < max) continue;
      d.cosmetics.push(c.id);
      extras.push(c);
    }
    return extras;
  }

  /** A run abandoned part-way (restart, back to the garage): what it did for the side objectives still counts. */
  bankTally(run: RunTally) {
    this.addTally(run);
    this.save();
  }

  reset() {
    this.data = fresh();
    this.syncLook();
    this.save();
  }
}
