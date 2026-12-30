import RAPIER from '@dimforge/rapier3d-compat';
import { Game } from './game/Game';
import { installDebug } from './debug';
import { dressPage } from './season/Page';
import { loadSurfaces } from './art/Surfaces';
import { loadSignFonts } from './city/Signs';
import { loadSky } from './art/Sky';
import { loadLand } from './world/Country';
import { loadLeaves } from './art/Trees';
import { loadFar } from './city/FarCity';
import { loadPeople } from './art/People';

const LOST = 'downhillbam.lost';
let stopped = false;

async function boot() {
  dressPage();
  const surfaces = Promise.all([loadSurfaces(), loadSignFonts(), loadSky(), loadLand(), loadLeaves(), loadFar(), loadPeople()]);
  await RAPIER.init();
  // wait for the fonts so canvas signs render with the right typefaces
  try {
    await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 2500))]);
  } catch {}
  await surfaces;
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  const game = new Game(canvas);
  let loading = document.getElementById('loading');
  if (location.search.includes('debug')) installDebug(game);
  // something there's no carrying on from: bank the run and start afresh, unless it keeps happening
  const giveUp = (what: string, again: string) => {
    stopped = true;
    game.lost();
    let n = 0;
    try {
      n = +(sessionStorage.getItem(LOST) ?? 0) + 1;
      sessionStorage.setItem(LOST, `${n}`);
    } catch {}
    const el = document.createElement('div');
    el.id = 'loading';
    el.textContent = n < 3 ? `${what} Your points are safe: starting again…` : again;
    document.body.append(el);
    if (n < 3) setTimeout(() => location.reload(), 1500);
    else el.addEventListener('click', () => location.reload());
  };
  // the browser can take the graphics card away (a phone short of memory, a laptop waking up), and
  // nothing on screen survives that
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    giveUp('The graphics gave out.', 'The graphics keep giving out. Close a few tabs, then tap to try again.');
  });
  let last = performance.now(), drawn = 0, bad = 0;
  const frame = (now: number) => {
    if (stopped) return;
    // asked for first, so that one bad frame isn't the last
    requestAnimationFrame(frame);
    // a frame can be stamped from before the game had finished loading: time never goes backwards
    const dt = Math.max(0, now - last) / 1000;
    last = Math.max(last, now);
    // the debug helpers can pause the live loop and step frames by hand
    if (!(window as any).__paused) {
      try {
        game.update(dt);
        bad = 0;
      } catch (e) {
        if (!bad) console.error(e);
        if (++bad > 30) giveUp('That went wrong.', 'It keeps going wrong. Tap to try again.');
      }
    }
    // the first picture takes a while, as everything it's drawn with is got ready: no bare grey meanwhile
    if (loading && (++drawn > 2 || (window as any).__paused)) {
      loading.remove();
      loading = null;
    }
  };
  requestAnimationFrame(frame);
}

boot().catch((e) => {
  console.error(e);
  const el = document.getElementById('loading');
  if (el) el.textContent = 'Something went wrong loading the game: ' + e.message;
});
