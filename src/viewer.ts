/**
 * Dev-only model viewer: `npm run dev`, then /viewer.html?m=<name>. Same lights and tone mapping
 * as the game, so a model can be judged without driving to it. Not part of the build.
 */
import { mercatUnicorn } from './art/Mercat';
import * as THREE from 'three';
import { makeEnv } from './art/Materials';
import * as H from './art/Humanoid';
import * as A from './art/Accessories';
import { VEHICLES, VehicleId } from './vehicle/Vehicles';
import { G } from './ctx';
import * as Road from './world/Road';
import * as P from './props/Props';
import * as Hm from './props/Homages';
import * as Mo from './art/Motors';
import * as Ca from './art/Cars';
import { bird } from './props/Crowd';
import { bus } from './art/Bus';
import { treeModel } from './season/Decor';
import * as LM from './art/Landmarks';
import * as LM2 from './art/Landmarks2';
import { M } from './art/Materials';
import { XMAS } from './season/Season';
import { dry } from './season/Winter';
import { lightUp } from './season/Bling';
import { updateBulbs } from './season/Bulbs';
import { initInteriors } from './art/Interiors';
import { EXPOSURE, SUN_DIR, SUN_LIGHT } from './art/Shade';
import { loadSurfaces } from './art/Surfaces';
import { loadSignFonts } from './city/Signs';
import { loadSky, skyProbe } from './art/Sky';
import { loadLeaves } from './art/Trees';
import { loadPeople } from './art/People';

await Promise.all([loadSurfaces(), loadSignFonts(), loadSky(), loadLeaves(), loadPeople()]);

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(devicePixelRatio);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.CustomToneMapping;
renderer.toneMappingExposure = EXPOSURE;
document.body.appendChild(renderer.domElement);
initInteriors(renderer);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8d9499);
scene.environment = makeEnv(renderer);
scene.add(skyProbe());
const sun = new THREE.DirectionalLight(SUN_LIGHT, 1);
sun.position.copy(SUN_DIR).multiplyScalar(14);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
const sc = sun.shadow.camera;
sc.left = -8; sc.right = 8; sc.top = 8; sc.bottom = -8; sc.near = 1; sc.far = 40;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: 0x8a8580, roughness: 0.9 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.05, 900);

const stage = new THREE.Group();
scene.add(stage);

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function person(o: H.Outfit, x: number, pose: (r: H.Rig) => void = (r) => H.poseStand(r, 0)) {
  const r = H.buildHuman(o);
  pose(r);
  r.root.position.z = x;
  stage.add(r.root);
  return r;
}

// Props place themselves through the destruction system; here that just lines them up in a row.
let slot = 0, gapZ = 1.4;
Road.setCourse('royalmile', 1);
Object.assign(G, {
  updaters: [],
  destruction: {
    add: (_pos: any, _q: any, half: number[], opts: any) => {
      const v = opts.visual as THREE.Object3D;
      v.position.set(0, half[1], slot);
      v.rotation.set(0, 0, 0);
      slot += gapZ;
      stage.add(v);
      return { mesh: v, opts, body: {} };
    },
  },
});
const row = (gap: number, n: number) => {
  gapZ = gap;
  slot = (-(n - 1) * gap) / 2;
};

function vehicle(id: VehicleId, z = 0) {
  const spec = VEHICLES[id];
  const g = new THREE.Group();
  const parts = dry(() => spec.build(g));
  const len = spec.suspRest * 0.8;
  spec.wheels.forEach(([x, wz], i) => {
    parts.wheels[i].position.set(x, spec.wheelY - len, wz);
    parts.springs[i].scale.y = Math.max(0.02, parts.springs[i].position.y - (spec.wheelY - len) - 0.03);
  });
  // Hamish, seated as he is in the game
  const rig = H.buildHuman(H.hamishOutfit());
  const s = rig.height / 1.75;
  const rider = new THREE.Group();
  rider.add(rig.root);
  rig.root.position.set(-0.12, 0.36 - H.D.pelvisY * s, 0);
  rig.pelvis.rotation.z = spec.seat[2];
  rig.hipL.rotation.set(-0.12, 0, 1.75);
  rig.hipR.rotation.set(0.12, 0, 1.75);
  rig.kneeL.rotation.set(0, 0, -1.25);
  rig.kneeR.rotation.set(0, 0, -1.25);
  rig.shoulderL.rotation.set(0.34, 0, 2.6);
  rig.shoulderR.rotation.set(-0.34, 0, 2.6);
  if (rig.kilt) {
    const a = 1.75, len = 0.95;
    rig.kilt.rotation.z = a;
    rig.kilt.scale.set(0.62, len, 1);
    rig.kilt.position.set(Math.sin(a) * 0.21 * s * len, -0.04 * s - Math.cos(a) * 0.21 * s * len, 0);
  }
  rider.position.set(spec.seat[0], spec.seat[1], spec.seatZ ?? 0);
  if (!new URLSearchParams(location.search).has('empty')) g.add(rider);
  if (XMAS) lightUp(g, id);
  g.position.set(0, -(spec.wheelY - len) + spec.wheelR, z);
  stage.add(g);
}

/** Buildings need a bigger stage than props: widen the ground and the sun's shadow to `r` metres. */
function big(r: number) {
  sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.far = r * 5;
  sc.updateProjectionMatrix();
  sun.position.copy(SUN_DIR).multiplyScalar(r * 2);
  ground.scale.setScalar(Math.max(1, r / 12));
}
const put = (o: THREE.Object3D, x = 0, y = 0, z = 0, yaw = 0) => {
  o.position.set(x, y, z);
  o.rotation.y = yaw;
  stage.add(o);
  return o;
};

const MODELS: Record<string, () => void> = {
  // ---- buildings and landmarks (yaw 0 looks at the street face)
  esplanade: () => {
    big(16);
    put(LM.heroesModel(), -4, 0, 0);
    put(LM.gunModel(), 2, 0, 0, Math.PI / 2);
    put(LM.postModel(5.5), 2, 0, 4);
  },
  stgiles: () => {
    big(45);
    const top = 17, tH = 26;
    put(LM.stGilesNaveModel(56, top, 0, -24, 0.4), -2.8, 0, 0);
    put(LM.stGilesTowerModel(tH), 0, 0, 0);
    // the crown, laid out as the level does it
    const c = new THREE.Group();
    c.position.y = tH;
    stage.add(c);
    for (const [x, z, hx, hz] of [[0, 3.0, 3.2, 0.2], [0, -3.0, 3.2, 0.2], [3.0, 0, 0.2, 2.8], [-3.0, 0, 0.2, 2.8]]) {
      const m = LM.crownParapetModel(Math.max(hx, hz) * 2, 0.4);
      m.position.set(x, 0.45, z);
      if (hz > hx) m.rotation.y = Math.PI / 2;
      c.add(m);
    }
    for (const [x, z] of [[2.9, 2.9], [-2.9, 2.9], [2.9, -2.9], [-2.9, -2.9]]) {
      const m = LM.crownPinnacleModel();
      m.position.set(x, 2.0, z);
      c.add(m);
    }
    for (const [x, z] of [[2.7, 2.7], [-2.7, 2.7], [2.7, -2.7], [-2.7, -2.7], [2.9, 0], [-2.9, 0], [0, 2.9], [0, -2.9]]) {
      const a = new THREE.Vector3(x, 1.0, z), b = new THREE.Vector3(0, 4.4, 0);
      const hl = Math.hypot(x, z);
      const m = LM.crownRibModel(a.distanceTo(b), -x / hl, -z / hl);
      m.position.copy(a).add(b).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      c.add(m);
    }
    const l = LM.crownLanternModel();
    l.position.y = 5.4;
    const sp = LM.crownSpireModel();
    sp.position.y = 8.0;
    c.add(l, sp);
  },
  scott: () => {
    big(50);
    put(LM.scottMonumentModel());
  },
  mercat: () => {
    big(10);
    put(LM2.mercatDrumModel(), 0, 1.3, 0);
    for (let i = 0; i < 4; i++) put(LM2.mercatShaftModel(), 0, 2.6 + 0.85 + i * 1.7, 0);
    put(LM2.mercatCapitalModel(), 0, 9.6, 0);
    put(mercatUnicorn(), 0, 10.4, 0, Math.PI / 2);
  },
  tron: () => {
    big(50);
    put(LM2.tronKirkModel(32, 15), 0, 0, 0, Math.PI);
  },
  tolbooth: () => {
    big(30);
    put(LM2.tolboothModel(13));
    put(LM2.tolboothClockModel(), 8, 4, -8, Math.PI / 2);
  },
  holyrood: () => {
    big(40);
  },
  gates: () => {
    big(14);
    put(LM2.gatePostModel(), 0, 1.9, -3.75);
    put(LM2.gatePostModel(), 0, 1.9, 3.75);
    put(LM2.gateLeafModel(), 0, 1.55, -1.66, Math.PI / 2);
    put(LM2.gateLeafModel(), 0, 1.55, 1.66, Math.PI / 2);
    put(LM2.sideRailingModel(), 0, 0, 6.1, Math.PI / 2);
    put(LM2.fountainBasinModel(), 8, 0, 0);
    put(LM2.fountainStemModel(), 8, 1.6, 0);
    put(LM2.fountainBowlModel(), 8, 2.75, 0);
    put(LM2.fountainCrownModel(), 8, 3.2, 0);
  },
  stall: () => {
    big(8);
    put(LM2.stallCanopyModel(M.stripes('#c4161c', '#f4ecd8')), 0, 2.38, 0);
    put(LM2.stallCounterModel(), 0, 0.48, 0);
  },
  caley: () => {
    big(40);
    put(LM2.caledonianModel(), 0, 0, 0, Math.PI);
  },
  whip: () => {
    big(50);
    put(LM2.walnutWhipModel());
  },
  wheel: () => {
    big(20);
    const w = LM2.bigWheelModel(8.5);
    w.rotation.z = Math.PI / 2;
    w.position.y = 9.4;
    const c = LM2.wheelCabins(8.5);
    w.add(c.group);
    stage.add(w);
    c.update(0);
  },
  lighthouse: () => {
    big(25);
    put(LM2.lighthouseModel(), 0, -2, 0, -Math.PI / 2);
  },
  train: () => {
    big(30);
    put(LM2.trainCarModel(false), 0, 0, -10.5);
    put(LM2.trainCarModel(true), 0, 0, 10.5);
  },
  ross: () => {
    big(12);
    put(LM2.rossFountainModel());
  },
  props: () => {
    row(1.5, 9);
    const v = new THREE.Vector3();
    P.communalBin(0, 0); P.bollard(0, 0); P.lampPost(0, 0); P.aBoard(0, 0, 0); P.cone(0, 0); P.bench(0, 1); P.barrier(0, 0); P.barrel(v); P.haggis(v);
  },
  homage: () => {
    row(2.2, 2);
    Hm.policeBox(0, 0); Hm.arcadeCabinet(0, 1);
  },
  xtrees: () => { [[1.9, 1, .2, -9], [1.9, 2, .2, -7], [5, 3, .1, -3], [13, 5, .1, 6]].forEach(([h, sd, tr, x]) => { const t = treeModel({ h, seed: sd, trunk: tr }); t.position.x = x; stage.add(t); }); },
  bus: () => { stage.add(bus(0)); },
  birds: () => { [false, true].forEach((g, i) => { const b = bird(g); b.position.set(0, 0.1, (i - 0.5) * 0.5); stage.add(b); }); },
  cars: () => {
    const kinds = ['hatch', 'suv', 'taxi', 'van'] as const, only = new URLSearchParams(location.search).get('kind');
    kinds.filter((k) => !only || k === only).forEach((k, i, l) => {
      const c = Ca.car(k, [0x8e1220, 0x1d2f4a, 0x0b0c0e, 0xe9eae8][kinds.indexOf(k)], i);
      c.position.z = (i - (l.length - 1) / 2) * 2.7;
      stage.add(c);
    });
    if (only === 'polis') stage.add(Ca.polisCar().group);
  },
  tram: () => {
    stage.add(Mo.tramModel(3, 9.6, 0.5));
  },
  digger: () => {
    const d = Mo.diggerModel();
    d.position.y = 1.1;
    stage.add(d);
  },
  trolley: () => vehicle('trolley'),
  blower: () => vehicle('blower'),
  scooter: () => vehicle('scooter'),
  buggy: () => vehicle('buggy'),
  gritter: () => vehicle('gritter'),
  hamish: () => {
    person(H.hamishOutfit(), 0);
  },
  hamishes: () => {
    person(H.hamishOutfit(), -1.2);
    person(H.hamishOutfit(), 0, (r) => H.poseRun(r, 1.2, 1));
    person(H.hamishOutfit(), 1.2, (r) => H.poseFlail(r, 0.3, 1));
    const seat = person(H.hamishOutfit(), 2.6);
    seat.root.position.y = -0.55;
    seat.pelvis.rotation.z = 0.25;
    seat.hipL.rotation.set(-0.12, 0, 1.75);
    seat.hipR.rotation.set(0.12, 0, 1.75);
    seat.kneeL.rotation.set(0, 0, -1.25);
    seat.kneeR.rotation.set(0, 0, -1.25);
    seat.shoulderL.rotation.set(-0.45, 0, 2.6);
    seat.shoulderR.rotation.set(0.45, 0, 2.6);
  },
  people: () => {
    const r = rng(7);
    const outfits = [
      H.touristOutfit(r), H.touristOutfit(r), H.touristOutfit(r), H.touristOutfit(r), H.fanOutfit('hearts', r), H.fanOutfit('hibs', r),
      H.wizardOutfit(r), H.influencerOutfit(r), H.marcherOutfit(), H.mimeOutfit(), H.piperOutfit(), H.ghostOutfit(),
    ];
    outfits.forEach((o, i) => person(o, (i - (outfits.length - 1) / 2) * 0.85));
  },
  crowd: () => {
    const r = rng(3);
    for (let i = 0; i < 24; i++) {
      const o = [H.touristOutfit, H.influencerOutfit, H.wizardOutfit][i % 3](r);
      const p = person(o, ((i % 8) - 3.5) * 0.8, (rg) => (i % 4 === 0 ? H.poseRun(rg, i, 0.8) : H.poseStand(rg, i)));
      p.root.position.x = -Math.floor(i / 8) * 1.2;
    }
  },
  acc: () => {
    const r = rng(+(new URLSearchParams(location.search).get('seed') ?? 11));
    const piper = person(H.piperOutfit(), -3);
    A.bagpipes(piper);
    piper.shoulderL.rotation.set(-0.5, 0, 0.9);
    piper.elbowL.rotation.z = 1.5;
    piper.shoulderR.rotation.set(0.5, 0, 0.9);
    piper.elbowR.rotation.z = 1.5;
    const ghost = person(H.ghostOutfit(), -2);
    A.lantern(ghost);
    ghost.shoulderR.rotation.set(0.3, 0, 1.2);
    const wiz = person(H.wizardOutfit(r), -1);
    A.specs(wiz); A.scarf(wiz, '#7a1f1f', '#d4a017', -1); A.wand(wiz); A.pointyHat(wiz, false);
    wiz.shoulderR.rotation.set(0.2, 0, 1.4);
    const inf = person(H.influencerOutfit(r), 0);
    A.shades(inf); A.phone(inf, true);
    inf.shoulderR.rotation.set(0.5, 0, 2.2);
    const fan = person(H.fanOutfit('hearts', r), 1);
    A.scarf(fan, '#7a1f3d', '#f2f2f2', 1);
    const fan2 = person(H.fanOutfit('hibs', r), 2);
    A.scarf(fan2, '#0b6b3a', '#f2f2f2', 1);
    const t1 = person(H.touristOutfit(r), 3);
    A.camera(t1, false); A.bumbag(t1);
    const t2 = person(H.touristOutfit(r), 4);
    A.camera(t2, true);
    t2.shoulderR.rotation.set(0.3, 0, 1.5); t2.elbowR.rotation.z = 1.2;
    const w = person(H.workerOutfit(0xd6e420, r), 5);
    A.hiVis(w, 0xf2c21a, true);
    const m = person(H.marcherOutfit(), 5.8);
    const u = A.umbrella(); u.position.set(0.05, 0.62, 0); m.root.add(u);
  },
  idles: () => {
    const r = rng(5);
    H.IDLES.forEach((k, i) => person(H.touristOutfit(r), (i - 3.5) * 0.95, (rg) => H.poseIdle(rg, k, i * 1.7, i % 2 === 0)));
  },
  selfies: () => {
    const r = rng(5);
    H.SELFIES.forEach((k, i) => { const p = person({ ...H.influencerOutfit(r), grip: H.GRIP[k] }, (i - 3) * 0.95, (rg) => H.poseSelfie(rg, k, 1)); A.shades(p); if (k !== 'pose') A.phone(p, k === 'stick', k === 'scroll'); });
    const c = person({ ...H.touristOutfit(r), grip: [1.6, 1.9] }, 3 * 0.95), k = c.height / 1.75;
    H.reach(c, false, [0.17 * k, 0.46 * k, -0.07 * k], [0.1, -1, -0.55], 0.08);
    H.reach(c, true, [0.2 * k, 0.4 * k, 0.03 * k], [0.1, -1, 0.5], 0.08);
    A.camera(c, true);
  },
  caps: () => {
    const cuts: [string, 'm' | 'f'][] = [...Object.values(H.CUTS.m).flat().map((c) => [c, 'm'] as [string, 'm']), ['afro', 'm'], ...Object.values(H.CUTS.f).flat().map((c) => [c, 'f'] as [string, 'f'])];
    const hats = ['cap', 'santa', 'bobble', 'bucket'] as const;
    [...new Map(cuts.map((c) => [c.join(), c])).values()].forEach(([cut, sex], i) => hats.forEach((hat, j) => {
      const p = person({ ...H.touristOutfit(rng(i + 1)), sex, cut, hair: new THREE.MeshStandardMaterial({ color: 0x15100c }), hairStyle: 'short', hat, hatMat: new THREE.MeshStandardMaterial({ color: 0xd8c9a0, roughness: 0.8 }) } as any, (i - 6) * 0.42);
      p.root.position.x += j * -0.7; p.root.position.y += j * 0.42;
    }));
  },
  twists: () => {
    [-1.4, -0.7, 0, 0.7, 1.4].forEach((w, i) => person({ ...H.hamishOutfit(), grip: [2.8, 2.8] }, (i - 2) * 0.9, (rg) => {
      H.grasp(rg, false, [0.42, 0.1, -0.2], [-0.4, -0.8, -0.8], w);
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.3), new THREE.MeshBasicMaterial({ color: 0x00ff00 }));
      b.rotation.x = Math.PI / 2; b.position.set(0.42, 0.1, -0.2); rg.chest.add(b);
      const c = b.clone(); (c as any).material = new THREE.MeshBasicMaterial({ color: 0xff00ff }); c.scale.set(0.6, 0.3, 0.6); c.position.set(0, -0.345, 0.033); rg.elbowR.add(c);
    }));
  },
  grips: () => { [0.7, 1.4, 2.1, 2.8, 3.5].forEach((g, i) => person({ ...H.hamishOutfit(), grip: [g, g] }, (i - 2) * 0.9)); },
  hats: () => {
    const styles: H.HatStyle[] = ['tam', 'bucket', 'cap', 'feather', 'top', 'beret', 'santa', 'bobble'];
    styles.forEach((st, i) => {
      const o = H.touristOutfit(rng(i + 1));
      o.hat = st;
      o.hatMat = st === 'tam' ? H.hamishOutfit().hatMat : o.hatMat;
      person(o, (i - 3.5) * 0.8);
    });
  },
};

(window as any).show = (name: string) => {
  stage.clear();
  big(8);
  (MODELS[name] ?? MODELS.hamish)();
  stage.traverse((o: any) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
};
/** Orbit: yaw 0 looks at the model's front (+X), pitch up from level, both in degrees. */
(window as any).cam = (yaw = 30, pitch = 10, dist = 4, tx = 0, ty = 0.9, tz = 0) => {
  const y = (yaw * Math.PI) / 180, p = (pitch * Math.PI) / 180;
  camera.position.set(tx + Math.cos(y) * Math.cos(p) * dist, ty + Math.sin(p) * dist, tz + Math.sin(y) * Math.cos(p) * dist);
  camera.lookAt(tx, ty, tz);
};
(window as any).MODELS = MODELS;
(window as any).stage = stage;
(window as any).meshes = () => {
  const out: string[] = [];
  stage.traverse((o: any) => {
    if (o.isMesh) out.push(`${o.type}${o.userData.fig ? '*' : ''} ${(o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3} tris ${o.geometry.attributes.position.count} verts`);
  });
  return out;
};
(window as any).stats = () => {
  renderer.info.reset();
  renderer.render(scene, camera);
  return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
};
const params = new URLSearchParams(location.search);
(window as any).show(params.get('m') ?? 'hamish');
(window as any).cam();
renderer.info.autoReset = false;
renderer.setAnimationLoop(() => {
  renderer.info.reset();
  updateBulbs(1 / 60, camera, innerHeight, 0);
  renderer.render(scene, camera);
});
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});
(window as any).ready = true;
