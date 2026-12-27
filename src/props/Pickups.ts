import * as THREE from 'three';
import { G } from '../ctx';
import { color } from '../art/Materials';
import { cyl, lathe, model, Parts, pipe, q, torus } from '../art/Model';
import { canvas } from '../art/Textures';
import { toWorld } from '../world/Road';

/** Seconds of boost from one can. */
export const SKOOSH_BOOST = 4;

let canMat: THREE.MeshStandardMaterial | null = null;
function label() {
  if (canMat) return canMat;
  const c = canvas(256, 128);
  const g = c.getContext('2d')!;
  g.fillStyle = '#5b2a86';
  g.fillRect(0, 0, 256, 128);
  // bubbles, a yellow lightning bolt and the name, twice round the can
  g.fillStyle = 'rgba(255,255,255,0.18)';
  for (let i = 0; i < 40; i++) {
    g.beginPath();
    g.arc(Math.random() * 256, Math.random() * 128, 2 + Math.random() * 5, 0, Math.PI * 2);
    g.fill();
  }
  for (const x of [0, 128]) {
    g.fillStyle = '#ffd400';
    g.beginPath();
    g.moveTo(x + 22, 14); g.lineTo(x + 40, 14); g.lineTo(x + 32, 52); g.lineTo(x + 46, 52); g.lineTo(x + 18, 114); g.lineTo(x + 26, 66); g.lineTo(x + 12, 66);
    g.fill();
    g.fillStyle = '#ffffff';
    g.font = 'bold 30px Arial Black, Arial';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.save();
    g.translate(x + 52, 64);
    g.rotate(-0.12);
    g.fillText('SKOOSH', 0, 0);
    g.font = 'bold 12px Arial';
    g.fillStyle = '#ffd400';
    g.fillText('FIZZY GINGER · EXTRA FIZZ', 2, 24);
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  canMat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.3, metalness: 0.5, emissive: 0x200830, emissiveIntensity: 0.6 });
  return canMat;
}

/** A ring painted on the road round (s, u) in light: it goes up and over whatever the road does. */
function halo(s: number, u: number, base: THREE.Vector3) {
  const pos: number[] = [], col: number[] = [], ix: number[] = [], n = 48, rows = [[0.82, 0], [0.98, 1], [1.2, 1], [1.4, 0]], v = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    for (const [r, k] of rows) {
      toWorld(s + Math.cos(a) * r, u + Math.sin(a) * r, 0.05, v).sub(base);
      pos.push(v.x, v.y, v.z);
      col.push(1, 1, 1, k);
    }
    if (i < n) for (let j = 0; j < rows.length - 1; j++) { const p = i * rows.length + j, q_ = p + rows.length; ix.push(p, p + 1, q_, p + 1, q_ + 1, q_, p, q_, p + 1, p + 1, q_, q_ + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(ix);
  return g;
}

/**
 * A giant can of SKOOSH (Scots for a fizzy drink) floating over the road. Drive through it for a few seconds of
 * sugar-powered boost (it works with or without an engine).
 */
export function skooshCan(s: number, u: number) {
  // a proper drinks can: necked in at the top, a rolled rim, a dished base and a ring pull
  const g = model('skoosh', () => {
    const p = new Parts();
    const alu = color(0xc8ccd0, 0.25, 0.9);
    p.add(lathe([[0.27, -0.4], [0.32, -0.36], [0.32, 0.33], [0.3, 0.39], [0.27, 0.43]], q(24, 12), { cap: 'none', uv: [1, 1] }), label());
    p.add(lathe([[0.0001, -0.39], [0.2, -0.4], [0.25, -0.45], [0.27, -0.4]], q(24, 12), { cap: 'none' }), alu);
    p.add(lathe([[0.27, 0.43], [0.285, 0.455], [0.26, 0.455], [0.255, 0.435], [0.0001, 0.43]].reverse() as [number, number][], q(24, 12), { cap: 'none' }), alu);
    p.add(torus(0.275, 0.012, q(24, 12), 5), alu, [0, 0.452, 0], [Math.PI / 2, 0, 0]);
    // the tab, riveted on, and the scored opening under it
    p.add(pipe([[0.02, 0.44, -0.04], [0.14, 0.444, -0.045], [0.17, 0.444, 0], [0.14, 0.444, 0.045], [0.02, 0.44, 0.04]], 0.012, { closed: true, bend: 0.03, seg: 5, flat: [1, 0.5] }), alu);
    p.add(cyl(0.022, 0.022, 0.012, 8), alu, [0.02, 0.44, 0]);
    p.add(cyl(0.07, 0.07, 0.004, q(12, 8)), color(0x8a8f96, 0.4, 0.85), [-0.09, 0.434, 0]);
    return p.build();
  });
  // a glowing ring on the cobbles so you can see it coming
  const base = toWorld(s, u, 0), ring = new THREE.Mesh(halo(s, u, base), new THREE.MeshBasicMaterial({ color: 0xffd400, vertexColors: true, transparent: true, opacity: 0.6, depthWrite: false }));
  ring.position.copy(base);
  g.position.copy(base).add(new THREE.Vector3(0, 1.3, 0));
  G.scene.add(g, ring);
  let taken = false;
  let t = Math.random() * 6;
  G.updaters.push((dt) => {
    t += dt;
    if (taken) return;
    g.rotation.y = t * 2.2;
    g.rotation.z = Math.sin(t * 1.3) * 0.2;
    g.position.y = base.y + 1.3 + Math.sin(t * 2.4) * 0.15;
    (ring.material as THREE.MeshBasicMaterial).opacity = 0.45 + Math.sin(t * 5) * 0.2;
    const tr = G.trolley;
    if (!G.armed || tr.ejected) return;
    const p = tr.position;
    if (Math.hypot(p.x - g.position.x, p.z - g.position.z) < 1.9 && Math.abs(p.y - base.y) < 3) {
      taken = true;
      G.scene.remove(g, ring);
      tr.boost(SKOOSH_BOOST);
      G.sfx.fizz();
      G.fx.sparkle(g.position.clone(), 22);
      G.fx.splash(g.position.clone(), 0x9b59d0, 24);
      G.scoring.award('SKOOSH!', 250, g.position.clone().add(new THREE.Vector3(0, 1, 0)), true, 'skoosh');
      G.commentary.say('skoosh', true);
      G.shake(0.4);
    }
  });
}
