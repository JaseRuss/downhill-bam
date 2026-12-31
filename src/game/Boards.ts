import { VEHICLES, VehicleId } from '../vehicle/Vehicles';

/**
 * The leaderboards: the ten best runs on each stage, kept on this machine (localStorage). Every run
 * that makes the ten is put up as soon as it's over; putting a name to it is up to the player.
 * They're apart from the career on purpose: starting that afresh doesn't take anyone's scores down.
 */
export interface Score {
  id: string;
  /** Whoever it was, or '' if they'd rather not say. */
  name: string;
  score: number;
  /** Missing on a score carried over from before there were leaderboards. */
  vehicle?: VehicleId;
  /** When (ms since 1970), or 0 for a score carried over. */
  at: number;
  finished: boolean;
  splash: boolean;
}

export const TOP = 10;
export const NAME_MAX = 14;
const KEY = 'downhillbam.boards.v1';

interface Saved {
  /** The name last put to a run, offered again next time. */
  last: string;
  /** Best first, by stage (1-4). */
  stages: Record<string, Score[]>;
}

/** One line, no odd invisible characters, not too long (counted by code point, so an emoji's never cut in half). */
export function tidy(name: string) {
  const s = name.replace(/[\p{Cc}\p{Zl}\p{Zp}\u200b\u2060\ufeff\u202a-\u202e\u2066-\u2069]/gu, ' ').replace(/\s+/g, ' ').trim();
  return [...s].slice(0, NAME_MAX).join('').trim();
}

/** Whatever was in storage, made safe to show: anything that isn't a score is left out. */
function sound(raw: unknown): Score[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>(), out: Score[] = [];
  for (const r of raw) {
    if (!r || typeof r !== 'object' || !Number.isFinite(r.score) || r.score <= 0) continue;
    const id = typeof r.id === 'string' && r.id && !seen.has(r.id) ? r.id : newId();
    seen.add(id);
    out.push({
      id,
      name: typeof r.name === 'string' ? tidy(r.name) : '',
      score: Math.round(r.score),
      vehicle: Object.hasOwn(VEHICLES, r.vehicle) ? r.vehicle : undefined,
      at: Number.isFinite(r.at) ? r.at : 0,
      finished: !!r.finished,
      splash: !!r.splash,
    });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, TOP);
}

let made = 0;
const newId = () => `${Date.now().toString(36)}-${(made++).toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export class Boards {
  private data: Saved = { last: '', stages: {} };
  /** False once the browser's refused to keep them: they last until the page is closed. */
  kept = true;
  /** The game's open in another tab, and something's changed there. */
  onChange = () => {};

  /** `bests` are the career's best scores by stage, to start the boards off with the first time. */
  constructor(bests: Record<string, number>) {
    window.addEventListener('storage', (e) => {
      // (no key: the whole lot's been wiped)
      if ((e.key === KEY || e.key === null) && this.load()) this.onChange();
    });
    if (this.load()) return;
    for (const [tier, score] of Object.entries(bests)) {
      this.data.stages[tier] = sound([{ score, at: 0 }]);
    }
    this.save();
  }

  /** Read them in. Done before every change too, as the game could be open in another tab. */
  private load() {
    // what's here is newer than what's there, if that couldn't be written
    if (!this.kept) return true;
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return false;
      const d = JSON.parse(raw);
      const stages: Saved['stages'] = {};
      for (const [tier, list] of Object.entries(d?.stages ?? {})) stages[tier] = sound(list);
      this.data = { last: typeof d?.last === 'string' ? tidy(d.last) : '', stages };
      return true;
    } catch {
      return false;
    }
  }

  private save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
      this.kept = true;
    } catch {
      this.kept = false;
    }
  }

  get lastName() {
    return this.data.last;
  }

  /** The best runs on a stage, best first. */
  top(tier: number): readonly Score[] {
    return this.data.stages[tier] ?? [];
  }

  /** What it takes to get on: more than the last of the ten, or anything at all while there's room. */
  toBeat(tier: number) {
    const list = this.top(tier);
    return list.length < TOP ? 0 : list[TOP - 1].score;
  }

  /** Where a run comes (1 = top), or 0 if it isn't up there. */
  rank(tier: number, id: string) {
    return this.top(tier).findIndex((s) => s.id === id) + 1;
  }

  /**
   * Put a run up, under the name used last time. Returns it, or null if it isn't good enough.
   * Whoever got a score first stays above anyone who only equals it.
   */
  add(tier: number, run: Pick<Score, 'score' | 'vehicle' | 'finished' | 'splash'>): Score | null {
    this.load();
    if (!(run.score > this.toBeat(tier))) return null;
    const s: Score = { id: newId(), name: this.data.last, at: Date.now(), score: run.score, vehicle: run.vehicle, finished: run.finished, splash: run.splash };
    const list = [...this.top(tier)];
    const i = list.findIndex((x) => x.score < s.score);
    list.splice(i < 0 ? list.length : i, 0, s);
    this.data.stages[tier] = list.slice(0, TOP);
    this.save();
    return s;
  }

  /**
   * Put a name to a score, or change it, or ('') take it off. `mine`: it's the one to offer next time.
   * False if the score's not up there any more.
   */
  rename(tier: number, id: string, name: string, mine = false) {
    this.load();
    const s = this.data.stages[tier]?.find((x) => x.id === id);
    if (s) s.name = tidy(name);
    if (mine) this.data.last = tidy(name);
    this.save();
    return !!s;
  }

  clear(tier: number) {
    this.load();
    this.data.stages[tier] = [];
    this.save();
  }
}
