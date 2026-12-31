import * as THREE from 'three';
import { HOP_RECHARGE } from '../vehicle/Trolley';

const $ = (id: string) => document.getElementById(id)!;

interface Pop {
  el: HTMLElement;
  /** It came up behind the big word, and has gone below it. */
  under?: boolean;
  pos: THREE.Vector3;
  t: number;
  max: number;
  label: string;
  /** What it has added up to, over how many hits. */
  pts: number;
  n: number;
  w: number;
  h: number;
}

export class HUD {
  score = $('score');
  combo = $('combo');
  speed = $('speed');
  hops = $('hops');
  private hopText = this.hops.querySelector('span')!;
  private engine = $('engine');
  progress = $('progress');
  popups = $('popups');
  bamEl = $('bam');
  fps = $('fps');
  tracker = $('tracker');
  private trackTimer = 0;
  private pops: Pop[] = [];
  private bamTimer = 0;
  private bamBox = [0, 0];
  private marks: { el: HTMLElement; s: number }[] = [];

  constructor(public camera: THREE.PerspectiveCamera) {
    this.fps.hidden = !location.search.includes('debug');
  }

  showRunHud(on: boolean) {
    for (const el of [this.score, this.speed, this.hops, this.progress]) el.style.display = on ? '' : 'none';
    if (!on) this.combo.textContent = this.engine.textContent = '';
  }

  setMarks(list: { s: number }[], sMin: number, sMax: number) {
    for (const m of this.marks) m.el.remove();
    this.marks = list.map((x) => {
      const el = document.createElement('div');
      el.className = 'mark';
      el.style.left = `${((x.s - sMin) / (sMax - sMin)) * 100}%`;
      this.progress.appendChild(el);
      return { el, s: x.s };
    });
  }

  setScore(v: number) {
    (this.score.querySelector('span') as HTMLElement).textContent = v.toLocaleString();
  }

  setCombo(mult: number, count: number) {
    if (count < 3) {
      this.combo.textContent = '';
      return;
    }
    this.combo.textContent = `${count} HIT COMBO  ×${mult.toFixed(1)}`;
    this.combo.style.transform = 'scale(1.25)';
    setTimeout(() => (this.combo.style.transform = 'scale(1)'), 90);
  }

  setRun(speedMs: number, hops: number, hopCharge: number, ejected: boolean, s: number, sMin: number, sMax: number, chasing = false, engine = '') {
    (this.speed.querySelector('span') as HTMLElement).textContent = Math.round(speedMs * 2.237).toString();
    const ready = hops > 0 && !ejected;
    this.hopText.textContent = ejected ? (chasing ? 'HAMISH IS GIVING CHASE!' : 'NO DRIVER!') : ready ? 'HOP READY' : hopCharge > 0 ? `HOP IN ${Math.ceil(hopCharge)}` : 'NO HOP';
    this.hops.classList.toggle('ready', ready);
    this.hops.style.setProperty('--k', ready ? '1' : ejected ? '0' : (1 - Math.min(1, hopCharge / HOP_RECHARGE)).toFixed(2));
    this.engine.textContent = engine;
    const k = Math.min(1, Math.max(0, (s - sMin) / (sMax - sMin)));
    (this.progress.querySelector('.fill') as HTMLElement).style.width = `${k * 100}%`;
    for (const m of this.marks) m.el.classList.toggle('done', m.s < s);
  }

  popup(label: string, pts: number, pos: THREE.Vector3) {
    // a row of the same thing going over is one label counting up, not a pile of them
    let p = this.pops.find((q) => q.label === label && q.t < 0.8 && q.pos.distanceToSquared(pos) < 64);
    if (p) {
      p.n++;
      p.pts += pts;
      p.pos.lerp(pos, 1 / p.n);
      p.t = Math.min(p.t, 0.06);
    } else {
      const el = document.createElement('div');
      this.popups.appendChild(el);
      this.pops.push((p = { el, pos: pos.clone(), t: 0, max: 0, label, pts, n: 1, w: 0, h: 0 }));
    }
    const size = p.pts >= 2000 ? 'huge' : p.pts >= 400 ? 'big' : '';
    p.max = size ? 1.8 : 1.2;
    p.el.className = `pop ${size}`;
    p.el.textContent = `${label ? label + ' ' : ''}${p.n > 1 ? `×${p.n} ` : ''}+${p.pts.toLocaleString()}`;
    p.w = p.el.offsetWidth;
    p.h = p.el.offsetHeight;
    if (this.pops.length > 24) this.killPop(0);
  }

  private killPop(i: number) {
    this.pops[i].el.remove();
    this.pops.splice(i, 1);
  }

  /** The side-objective tracker: slides in at the side, shows the bar, fades after a few seconds. */
  track(name: string, how: string, cur: number, max: number) {
    const done = cur >= max;
    this.tracker.innerHTML = `<small>${done ? 'KIT BAG · UNLOCKED!' : 'KIT BAG'}</small><b>${name}</b><span>${how}</span><div class="meter"><div style="width:${(cur / max) * 100}%"></div></div><i>${cur} / ${max}</i>`;
    this.tracker.classList.toggle('done', done);
    this.tracker.classList.add('show');
    this.trackTimer = done ? 5 : 3.5;
  }

  bam(text = 'BAM!') {
    this.bamEl.textContent = text;
    // a long one's no wider than a short one, and none of them hide what they're shouting about
    this.bamEl.style.setProperty('--fit', `${150 / Math.max(4, text.length)}vw`);
    this.bamEl.classList.add('show');
    this.bamTimer = 0.7;
    // how much of the screen it takes up, leaning as it does
    const fs = parseFloat(getComputedStyle(this.bamEl).fontSize) || 100, bw = fs * 0.42 * text.length;
    this.bamBox = [bw / 2, fs * 0.42 + bw * 0.07];
  }

  update(dt: number) {
    const w = window.innerWidth, h = window.innerHeight;
    const v = new THREE.Vector3(), put: number[][] = [];
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const p = this.pops[i];
      p.t += dt;
      if (p.t > p.max) {
        this.killPop(i);
        continue;
      }
      v.copy(p.pos);
      v.y += p.t * 1.2;
      v.project(this.camera);
      if (v.z > 1 || Math.abs(v.x) > 1.5) {
        p.el.style.display = 'none';
        continue;
      }
      p.el.style.display = '';
      // whole on the screen, whatever happened at the edge of it
      const mx = Math.min(w / 2, p.w / 2 + 12), x = Math.min(w - mx, Math.max(mx, (v.x * 0.5 + 0.5) * w));
      let y = Math.min(h * 0.82, Math.max(Math.min(h * 0.2, 130), (-v.y * 0.5 + 0.5) * h));
      // the newest goes where it happened, older ones shuffle up out of its way
      // (looking again after each move: out of the way of one can be on top of the next)
      // (and what lands behind the big word drops below it, and stays there)
      const [bw, bh] = this.bamBox, by = h * 0.37;
      if (this.bamTimer > 0 && Math.abs(x - w / 2) < bw + p.w / 2 && Math.abs(y - by) < bh + p.h * 0.4) p.under = true;
      const way = p.under ? 1 : -1;
      if (p.under) y = Math.max(y, by + bh + p.h * 0.4);
      for (let k = 0, moved = true; moved && k < 12; k++) {
        moved = false;
        for (const [px, py, pw, ph] of put) {
          const gap = (ph + p.h) * 0.42;
          if (Math.abs(px - x) < (pw + p.w) / 2 && Math.abs(py - y) < gap - 0.5) { y = py + gap * way; moved = true; }
        }
      }
      put.push([x, y, p.w, p.h]);
      p.el.style.left = `${x}px`;
      p.el.style.top = `${y}px`;
      p.el.style.opacity = `${Math.min(1, (p.max - p.t) * 3)}`;
      const sc = p.t < 0.12 ? 0.6 + p.t * 4 : 1;
      p.el.style.transform = `translate(-50%,-50%) scale(${sc})`;
    }
    if (this.trackTimer > 0) {
      this.trackTimer -= dt;
      if (this.trackTimer <= 0) this.tracker.classList.remove('show');
    }
    if (this.bamTimer > 0) {
      this.bamTimer -= dt;
      if (this.bamTimer <= 0) this.bamEl.classList.remove('show');
    }
  }

  clear() {
    while (this.pops.length) this.killPop(0);
    this.bamEl.classList.remove('show');
    this.tracker.classList.remove('show');
    this.trackTimer = 0;
  }
}
