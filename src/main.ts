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
  // the browser can take the graphics card away (a phone short of memory, a laptop waking up). Nothing
  // on screen survives that, so bank the run and start afresh, unless it keeps happening
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    stopped = true;
    game.lost();
    let n = 0;
    try {
      n = +(sessionStorage.getItem(LOST) ?? 0) + 1;
      sessionStorage.setItem(LOST, `${n}`);
    } catch {}
    const el = document.createElement('div');
    el.id = 'loading';
    el.textContent = n < 3 ? 'The graphics gave out. Your points are safe: starting again…' : 'The graphics keep giving out. Close a few tabs, then tap to try again.';
    document.body.append(el);
    if (n < 3) setTimeout(() => location.reload(), 1500);
    else el.addEventListener('click', () => location.reload());
  });
  let last = performance.now(), drawn = 0;
  const frame = (now: number) => {
    if (stopped) return;
    const dt = (now - last) / 1000;
    last = now;
    // the debug helpers can pause the live loop and step frames by hand
    if (!(window as any).__paused) game.update(dt);
    // the first picture takes a while, as everything it's drawn with is got ready: no bare grey meanwhile
    if (loading && (++drawn > 2 || (window as any).__paused)) {
      loading.remove();
      loading = null;
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

boot().catch((e) => {
  console.error(e);
  const el = document.getElementById('loading');
  if (el) el.textContent = 'Something went wrong loading the game: ' + e.message;
});
