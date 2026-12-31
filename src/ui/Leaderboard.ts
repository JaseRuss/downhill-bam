import { PLATFORM } from '../core/Platform';
import { Boards, NAME_MAX, Score, tidy, TOP } from '../game/Boards';
import { Career, GOALS, STAGES } from '../game/Career';
import { VEHICLES } from '../vehicle/Vehicles';

const $ = (id: string) => document.getElementById(id)!;

/** Names are typed in by players, so everything here goes in as text and never as HTML. */
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

const nth = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
const pts = (s: Score) => s.score.toLocaleString();
const ending = (s: Score) => (s.at === 0 ? '' : s.splash ? 'Splashdown' : s.finished ? 'Finished' : 'Stopped short');
const day = (s: Score) => (s.at ? new Date(s.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '');

/** Shows the leaderboards: the whole lot on a screen of their own, and how a run's just done on the results. */
export class Leaderboard {
  private tier = 1;

  constructor(private boards: Boards, private career: Career) {
    const tabs = $('boardTabs');
    for (const st of STAGES) {
      const b = el('button', 'tab');
      b.type = 'button';
      b.id = `boardTab${st.tier}`;
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-controls', 'boardList');
      b.append(el('small', '', `STAGE ${st.tier}`), el('span', '', st.name));
      b.addEventListener('click', () => this.show(st.tier));
      tabs.append(b);
    }
    tabs.addEventListener('keydown', (e) => {
      const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!by) return;
      this.show(((this.tier - 1 + by + STAGES.length) % STAGES.length) + 1);
      $(`boardTab${this.tier}`).focus();
    });
    $('boardClear').addEventListener('click', () => {
      if (!confirm(`Take down every score for ${STAGES[this.tier - 1].name}? There's no getting them back.`)) return;
      this.boards.clear(this.tier);
      this.show(this.tier);
      $(`boardTab${this.tier}`).focus();
    });
  }

  /** Fill in the leaderboard screen for a stage. */
  show(tier: number) {
    this.tier = tier;
    for (const st of STAGES) {
      const b = $(`boardTab${st.tier}`), on = st.tier === tier;
      b.setAttribute('aria-selected', `${on}`);
      b.tabIndex = on ? 0 : -1;
      // a stage that can't be raced on isn't to look like one that can
      const state = this.shut(st.tier) ? ' · CLOSED' : st.tier > this.career.tier ? ' · LOCKED' : '';
      b.classList.toggle('dim', !!state);
      b.querySelector('small')!.textContent = `STAGE ${st.tier}${state}`;
    }
    const list = this.boards.top(tier), root = $('boardList');
    root.setAttribute('aria-labelledby', `boardTab${tier}`);
    root.replaceChildren(list.length ? this.table(tier, list) : el('p', 'none', this.nothing(tier)));
    root.scrollTop = 0;
    $('boardNote').textContent = list.length ? this.note(tier) : '';
    $('boardClear').style.display = list.length ? '' : 'none';
  }

  /** Something's changed behind its back. */
  refresh() {
    const at = $('boardList').scrollTop;
    this.show(this.tier);
    $('boardList').scrollTop = at;
  }

  private shut(tier: number) {
    return tier > 1 && tier < this.career.tier;
  }

  private nothing(tier: number) {
    if (tier > this.career.tier) return `Not open yet. To get here: ${GOALS.find((g) => g.tier === tier)?.title ?? 'keep going'}.`;
    if (this.shut(tier)) return `Nobody put a score up here before the road went on to ${STAGES[this.career.tier - 1].name}.`;
    return 'No scores yet. Somebody has to go first.';
  }

  private note(tier: number) {
    if (this.shut(tier)) return `Closed to new scores: the road goes on to ${STAGES[this.career.tier - 1].name} now.`;
    if (!this.boards.kept) return "This browser won't keep scores: they last until you close the page.";
    return 'Pick any name to change it. Scores are kept on this device only.';
  }

  private table(tier: number, list: readonly Score[]) {
    const t = el('table', 'board'), head = t.createTHead().insertRow(), body = t.createTBody();
    for (const [cls, text] of [['no', '#'], ['who', 'Name'], ['what', 'Vehicle'], ['end', 'Ending'], ['day', 'Date'], ['pts', 'Score']]) {
      const th = el('th', cls, text);
      th.scope = 'col';
      head.append(th);
    }
    list.forEach((s, i) => {
      const r = body.insertRow();
      r.className = i < 3 ? `medal m${i + 1}` : '';
      const who = el('td', 'who');
      who.append(this.nameField(tier, s, i + 1));
      r.append(el('td', 'no', `${i + 1}`), who, el('td', 'what', s.vehicle ? VEHICLES[s.vehicle].short : ''), el('td', 'end', ending(s)), el('td', 'day', day(s)), el('td', 'pts', pts(s)));
    });
    return t;
  }

  /**
   * Where a name goes. It's saved as it's typed, so there's nothing to forget to press: Enter's only
   * for putting the keyboard away, and Escape puts back what was there.
   */
  private nameField(tier: number, s: Score, place: number, saved?: (how: string) => void) {
    const f = el('input', 'name');
    f.type = 'text';
    f.maxLength = NAME_MAX;
    f.value = s.name;
    f.placeholder = saved ? 'YOUR NAME' : 'add a name';
    f.autocomplete = 'off';
    f.spellcheck = false;
    f.setAttribute('autocapitalize', 'words');
    f.setAttribute('enterkeyhint', 'done');
    f.setAttribute('aria-label', `Name for ${nth(place)} place, ${pts(s)} points`);
    let was = s.name;
    const keep = () => {
      const there = this.boards.rename(tier, s.id, f.value, !!saved), name = tidy(f.value);
      const how = !there ? "This score's no longer on the board." : !this.boards.kept ? "Up till you close the page: this browser won't keep it." : name ? `Saved as ${name}.` : 'Saved without a name.';
      if (saved) saved(how);
      else $('boardNote').textContent = how;
    };
    f.addEventListener('focus', () => {
      was = f.value;
      f.select();
    });
    f.addEventListener('input', keep);
    f.addEventListener('blur', () => (f.value = tidy(f.value)));
    f.addEventListener('keydown', (e) => {
      if (e.isComposing || (e.key !== 'Enter' && e.key !== 'Escape')) return;
      if (e.key === 'Escape') {
        // this one's for the name, not for closing the screen it's on
        e.stopPropagation();
        f.value = was;
        keep();
      }
      f.blur();
    });
    return f;
  }

  /** The results screen's view of it: how this run did, with a space for a name beside its score. */
  result(root: HTMLElement, tier: number, run: Score | null, score: number) {
    const list = this.boards.top(tier), place = run ? this.boards.rank(tier, run.id) : 0, mine = list[place - 1];
    const head = el('h3', '', place === 1 ? 'TOP OF THE BOARD!' : place ? `${nth(place)} ON THE BOARD!` : 'LEADERBOARD');
    const all = el('button', 'link', 'see it all');
    all.type = 'button';
    all.id = 'boardAll';
    const top = el('div', 'head');
    top.append(head, all);
    // a few of them, this one in the middle
    const n = PLATFORM.mobile || window.innerHeight < 700 ? 3 : 5, from = Math.max(0, Math.min(place - 1 - (n >> 1), list.length - n));
    const t = el('table', 'board'), body = t.createTBody();
    const say = el('div', 'say');
    say.setAttribute('role', 'status');
    list.slice(from, from + n).forEach((s, k) => {
      const i = from + k + 1, r = body.insertRow(), who = el('td', 'who');
      r.className = `${i < 4 ? `medal m${i}` : ''}${s === mine ? ' mine' : ''}`;
      if (s === mine) {
        who.append(this.nameField(tier, s, i, (how) => (say.textContent = how)));
      } else who.append(el('span', s.name ? 'name' : 'name anon', s.name || 'no name'));
      r.append(el('td', 'no', `${i}`), who, el('td', 'pts', pts(s)));
    });
    if (mine) say.textContent = mine.name ? `Not ${mine.name}? Change it.` : 'Add a name, if you like.';
    else if (score <= 0) say.textContent = 'Hit something and you could be on it.';
    else if (run && list.length === TOP) say.textContent = "It's been pushed off the board since.";
    else if (score === this.boards.toBeat(tier)) say.textContent = `Level with ${nth(TOP)} place, but they got there first.`;
    else if (list.length < TOP) say.textContent = 'This score has been taken down.';
    else say.textContent = `Not this time: ${nth(TOP)} place is ${this.boards.toBeat(tier).toLocaleString()}.`;
    root.replaceChildren(top, ...(list.length ? [t] : []), say);
    return all;
  }
}
