/**
 * The garage's view of the town with the garage taken away: no menus, no pointer, full screen where
 * the browser allows it, and the display kept awake. Any key, click or tap brings the menus back;
 * nudging the mouse only shows how.
 */

/** Keys that mean something to the computer rather than to us (volume, screenshots, switching window). */
const NOT_OURS = /^(Shift|Control|Alt|AltGraph|Meta|CapsLock|NumLock|ScrollLock|Fn|FnLock|F\d+|PrintScreen|Audio.*|Media.*|Launch.*|Brightness.*|Unidentified)$/;

export class Screensaver {
  on = false;
  private hint = document.createElement('div');
  private startedAt = 0;
  private hideTimer = 0;
  /** We put the page into full screen (so we take it out again). */
  private full = false;
  private lock: { release(): Promise<void> } | null = null;

  constructor(touch: boolean) {
    this.hint.id = 'watchHint';
    this.hint.textContent = touch ? 'Tap to come back' : 'Press any key or click to come back';
    document.body.appendChild(this.hint);

    window.addEventListener('keydown', (e) => {
      if (!this.on || e.repeat || e.ctrlKey || e.metaKey || e.altKey || NOT_OURS.test(e.key)) return;
      e.preventDefault();
      this.stop();
    });
    // 'click', not 'pointerdown': by then the tap is spent, so it can't also press a button that
    // has just reappeared under the finger
    window.addEventListener('click', (e) => {
      // judged by when the click was made: the one that started this can still be on its way here
      // seconds later, if the course had to be rebuilt
      if (this.on && e.timeStamp > this.startedAt + 400) this.stop();
    });
    window.addEventListener('pointermove', (e) => {
      if (this.on && e.pointerType === 'mouse' && (e.movementX || e.movementY)) this.wake();
    });
    // Esc leaves full screen without ever being sent to the page as a key
    document.addEventListener('fullscreenchange', () => {
      if (!document.fullscreenElement && this.on && this.full) {
        this.full = false;
        this.stop();
      }
    });
    // browsers let the display sleep again after a trip to another tab
    document.addEventListener('visibilitychange', () => {
      if (this.on && !document.hidden) void this.stayAwake();
    });
  }

  /** Call from a click: browsers only allow full screen in answer to one. */
  start() {
    if (this.on) return;
    this.on = true;
    this.startedAt = performance.now();
    // or Space would press the button that started this all over again
    (document.activeElement as HTMLElement | null)?.blur?.();
    document.body.classList.add('watching');
    this.wake();
    void this.goFull();
    void this.stayAwake();
  }

  stop() {
    if (!this.on) return;
    this.on = false;
    clearTimeout(this.hideTimer);
    document.body.classList.remove('watching', 'awake');
    void this.lock?.release().catch(() => {});
    this.lock = null;
    if (this.full && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    this.full = false;
  }

  /** Show the pointer and the hint for a moment. */
  private wake() {
    document.body.classList.add('awake');
    clearTimeout(this.hideTimer);
    this.hideTimer = window.setTimeout(() => document.body.classList.remove('awake'), 2800);
  }

  private async goFull() {
    const d = document.documentElement;
    if (document.fullscreenElement || !d.requestFullscreen) return;
    try {
      await d.requestFullscreen({ navigationUI: 'hide' });
      if (this.on) this.full = true;
      else await document.exitFullscreen();
    } catch {
      /* not allowed here: it still works in the window */
    }
  }

  private async stayAwake() {
    try {
      const lock = await navigator.wakeLock?.request('screen');
      if (!lock) return;
      if (this.on) this.lock = lock;
      else await lock.release();
    } catch {
      /* not supported, or the battery's low: the display's own settings win */
    }
  }
}
