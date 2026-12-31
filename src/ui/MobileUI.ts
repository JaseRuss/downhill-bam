import { PLATFORM } from '../core/Platform';
import type { Input } from '../core/Input';

/**
 * The phone version's extra UI: a HOP button, left/right buttons when tilt isn't available, a
 * "turn your phone sideways" screen, tilt settings on the title screen, fullscreen on Android and
 * a buzz on big hits. Does nothing on desktop.
 */
export class MobileUI {
  readonly on = PLATFORM.mobile;
  private touch!: HTMLElement;
  private steerBtns!: HTMLElement;
  private tiltInfo!: HTMLElement;
  /** The same sensitivity slider on the pause screen, where it can be tried out straight away. */
  private tiltPause!: HTMLElement;
  private hopBtn?: HTMLElement;
  private aimHint: HTMLElement | null = null;
  /** Someone's pressed the pause button, or turned the phone upright (which hides the game). */
  onPause = () => {};
  private playing = false;
  private shown = '';

  constructor(private input: Input) {
    if (!this.on) return;
    document.body.classList.add('mobile');
    // no pinch-zoom, no double-tap zoom, no page bounce
    const vp = document.querySelector('meta[name=viewport]');
    vp?.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover');
    document.addEventListener('touchmove', (e) => {
      // whatever's longer than the screen still scrolls
      if ((e.target as Element)?.closest?.('#garage, #stagePick, #tiltInfo, #pause, #kit, #credits, #boardList, .items, .side')) return;
      e.preventDefault();
    }, { passive: false });
    document.addEventListener('gesturestart', (e) => e.preventDefault());

    // touch controls: HOP on the right; steering buttons on the left only if tilt isn't working
    this.touch = el('div', 'touch', 'hud');
    this.steerBtns = el('div', 'steerBtns');
    const left = el('div', 'leftBtn', 'tbtn');
    left.textContent = '◀';
    const right = el('div', 'rightBtn', 'tbtn');
    right.textContent = '▶';
    this.steerBtns.append(left, right);
    const hop = (this.hopBtn = el('div', 'hopBtn', 'tbtn'));
    hop.textContent = 'HOP';
    // the gritter's cab/chase camera swap (only shown in a vehicle with a cab)
    const cam = el('div', 'camBtn', 'tbtn');
    cam.textContent = 'CAM';
    cam.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      input.tap('KeyC');
    });
    this.touch.append(this.steerBtns, hop, cam);
    document.body.appendChild(this.touch);
    holdButton(left, (on) => input.hold('KeyA', on));
    holdButton(right, (on) => input.hold('KeyD', on));
    hop.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      input.tap('Space');
      this.buzz(15);
    });

    // a way out, from the tour to the last of the rubble (index.html says when it's shown)
    const pause = document.createElement('button');
    pause.id = 'pauseBtn';
    pause.type = 'button';
    pause.setAttribute('aria-label', 'Pause');
    pause.addEventListener('click', () => this.onPause());
    document.body.appendChild(pause);
    const upright = window.matchMedia('(orientation: portrait)');
    upright.addEventListener?.('change', () => upright.matches && this.onPause());

    // landscape only
    const rot = el('div', 'rotate');
    rot.innerHTML = '<div class="phone">📱</div><div>Turn your phone sideways to play</div>';
    document.body.appendChild(rot);

    // tilt status and settings on the title screen
    this.tiltInfo = el('div', 'tiltInfo');
    document.querySelector('#title .bottom')?.insertBefore(this.tiltInfo, document.querySelector('#title .bar'));
    this.tiltPause = document.createElement('label');
    this.tiltPause.className = 'tilt';
    document.querySelector('#pause .row')?.before(this.tiltPause);
    const keys = document.querySelector('#title .keys');
    if (keys) keys.innerHTML = 'Give your vehicle the Big Boot down the hill. Smash things. Score big.<br/><b>Tilt</b> to steer &nbsp;·&nbsp; <b>tap</b> to kick &nbsp;·&nbsp; <b>HOP</b> button to hop';
    this.aimHint = document.getElementById('aimhint');
    document.getElementById('skip')!.textContent = 'TAP to skip the tour ▸';
    document.getElementById('retryBtn')!.textContent = 'GO AGAIN';
    // Android needs no permission: start listening straight away
    if (!input.tilt.needsPermission) input.tilt.enable().then(() => this.refresh());
    this.refresh();
    setInterval(() => this.refresh(), 1000);
  }

  /** Called from the PLAY tap: a real user gesture, so iOS will show its tilt permission prompt. */
  async onPlay() {
    if (!this.on) return;
    const t = this.input.tilt;
    if (t.state !== 'on') await t.enable();
    // fullscreen and a landscape lock where the browser allows it (Android; iOS ignores both)
    try {
      const d: any = document.documentElement;
      if (!document.fullscreenElement && d.requestFullscreen) await d.requestFullscreen({ navigationUI: 'hide' });
      await (screen as any).orientation?.lock?.('landscape');
    } catch {}
    this.refresh();
  }

  /** Show the in-run controls (aiming and driving only). */
  setPlaying(on: boolean) {
    if (!this.on || this.playing === on) return;
    this.playing = on;
    this.refresh();
  }

  /** Fade the HOP button while there's no hop to be had. */
  setHop(ready: boolean) {
    this.hopBtn?.classList.toggle('spent', !ready);
  }

  buzz(ms: number) {
    if (this.on && navigator.vibrate) navigator.vibrate(ms);
  }

  private refresh() {
    if (!this.on) return;
    const t = this.input.tilt;
    this.touch.style.display = this.playing ? 'block' : 'none';
    this.steerBtns.style.display = t.state === 'on' ? 'none' : 'flex';
    if (this.shown === t.state) return;
    this.shown = t.state;
    if (this.aimHint) this.aimHint.innerHTML = `<b>${t.state === 'on' ? 'TILT' : '◀ ▶'}</b> to aim &nbsp;·&nbsp; <b>TAP</b> to wind up the Big Boot`;
    const pct = Math.round(t.sensitivity * 100);
    let status: string;
    if (t.state === 'on') status = 'Tilt to steer, tap to kick';
    else if (t.state === 'unavailable') status = 'Steer with the ◀ ▶ buttons, tap to kick';
    else if (t.needsPermission) status = 'Tilt to steer (your phone asks when you press PLAY), tap to kick';
    else status = 'Looking for the tilt sensor…';
    const slider = `sensitivity <input type="range" min="50" max="200" step="10" value="${pct}"/>`;
    this.tiltInfo.innerHTML = `<span>${status}</span>` + (t.state === 'on' ? ` &nbsp;·&nbsp; <label>${slider}</label>` : '');
    this.tiltPause.innerHTML = t.state === 'on' ? `Tilt ${slider}` : '';
    this.tiltPause.hidden = t.state !== 'on';
    const both = [this.tiltInfo, this.tiltPause].map((e) => e.querySelector('input')).filter((e) => !!e);
    for (const s of both) s.oninput = () => {
      t.setSensitivity(Number(s.value) / 100);
      for (const o of both) o.value = s.value;
    };
  }
}

function el(tag: string, id: string, cls = '') {
  const e = document.createElement(tag);
  e.id = id;
  if (cls) e.className = cls;
  return e;
}

function holdButton(b: HTMLElement, set: (on: boolean) => void) {
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    b.setPointerCapture?.(e.pointerId);
    b.classList.add('down');
    set(true);
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    b.addEventListener(ev, () => {
      b.classList.remove('down');
      set(false);
    });
  }
}
