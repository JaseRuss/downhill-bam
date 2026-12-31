import { openwork, Sight } from '../art/Sight';
import { buildFar } from '../city/FarCity';
import { buildCastle } from '../art/Castle';
import { buildSkyline } from '../art/Skyline';
import { breathe } from '../art/Trees';
import { Warm } from '../art/Warm';
import { Forest, glades, planted, realTrees } from '../world/Forest';
import * as THREE from 'three';
import { G } from '../ctx';
import { Contacts } from '../art/Contact';
import { Physics, STEP } from '../core/Physics';
import { Sfx } from '../core/Audio';
import { Input } from '../core/Input';
import { Fx } from '../core/Fx';
import { Destruction } from '../destruction/Destruction';
import { Terrain } from '../world/Terrain';
import { Trolley } from '../vehicle/Trolley';
import { VEHICLES, VEHICLE_ORDER, VehicleId } from '../vehicle/Vehicles';
import { Crowd } from '../props/Crowd';
import { HUD } from '../ui/HUD';
import { Scoring } from './Scoring';
import { Commentary } from './Commentary';
import { SwingMeter, angleOf } from './SwingMeter';
import { CameraRig, Frame } from './CameraRig';
import { Boards, Score } from './Boards';
import { Career, GOALS, STAGES, Goal } from './Career';
import { buildRoyalMile, Level } from '../level/RoyalMile';
import { buildDiversion } from '../level/Diversion';
import { Boot, ARC_R } from '../level/Boot';
import { bake, letGo, setStanding, track } from '../world/Batcher';
import { Lod } from '../world/Lod';
import { newEra, sweepModels } from '../art/Model';
import { emptyWardrobe, forgetShapes } from '../art/Humanoid';
import { buildCountry, land } from '../world/Country';
import { buildSea } from '../art/Water';
import { initInteriors } from '../art/Interiors';
import { makeEnv } from '../art/Materials';
import { AIR, EXPOSURE, SUN_DIR, SUN_LIGHT, clearLight } from '../art/Shade';
import { Sky, skyProbe } from '../art/Sky';
import { Effort, LADDER, Post } from '../art/Post';
import { TownLight } from '../art/Light';
import { policeTally, resetWanted } from '../props/Homages';
import { addRun, Cosmetic, COSMETICS, RunTally, SLOTS } from './Cosmetics';
import { MobileUI } from '../ui/MobileUI';
import { Leaderboard } from '../ui/Leaderboard';
import { Screensaver } from '../ui/Screensaver';
import { QUALITY, CAM, PLATFORM } from '../core/Platform';
import { FINISH_S, START_S, toWorld, theta, edgeL, edgeR, baseH } from '../world/Road';
import * as Road from '../world/Road';
import { XMAS } from '../season/Season';
import { Festive } from '../season/Festive';

/** Points that aren't for breaking something or hitting someone. */
const HARMLESS = new Set(['FINISHED!', 'SPLASHDOWN!', 'SKOOSH!', 'EJECTED!', 'BACK IN!', 'ENGINE ON!', 'KILT LIFT!', 'Pigeon Panic', 'Seagull Scramble']);

type State = 'title' | 'tour' | 'aim' | 'run' | 'ending' | 'results';

const BAM_WORDS = ['BAM!', 'WALLOP!', 'SKELP!', 'BOOF!', 'CRASH!', 'KER-RANG!', 'SMASH!', 'OCH!', ...(XMAS ? ['HO HO BAM!', 'BAH, HUMBAM!', 'JINGLE BAM!', 'CRACKER!'] : [])];
const BOOT_WORDS = ['BOOT!', 'HOOF!', 'THWUMP!', 'WELLY!', ...(XMAS ? ['HO HO HOOF!', 'SLEIGHED IT!'] : [])];
/** Boot angle while waiting to swing: cocked up and back, out of the aiming camera's way. */
const BOOT_REST = 1.15;
const _ball = new THREE.Sphere();
/** Where the pyramid of whisky barrels stands, on both courses. */
const BARRELS_S = 45;
const XMAS_PS = [
  'A robin has stolen your mince pie. No refund will be issued.', 'You are on the list. You know which one.', 'Batteries were not included. Nor were brakes.',
  'The reindeer have been spoken to and wish to make no comment.', 'Please return any baubles found in the wheels.',
];

const $ = (id: string) => document.getElementById(id)!;
const fmt = (n: number) => Math.round(n).toLocaleString();

export class Game {
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  scene!: THREE.Scene;
  input: Input;
  sfx = new Sfx();
  hud: HUD;
  commentary = new Commentary();
  swing = new SwingMeter();
  rig: CameraRig;
  career = new Career();
  boards = new Boards(this.career.data.best);
  private leaderboard = new Leaderboard(this.boards, this.career);
  /** The run on the results screen, if it made the board. */
  private placed: Score | null = null;
  level!: Level;
  sun!: THREE.DirectionalLight;
  arrow!: THREE.Mesh;
  /** Snow, lights and everything else that's only up for Christmas. */
  festive: Festive | null = null;
  boot!: Boot;
  sky!: Sky;
  private country: THREE.Group | null = null;
  private forest: Forest | null = null;
  /** The finishing passes, on machines that can take them. */
  post: Post | null = null;
  private light: TownLight;
  mobile: MobileUI;
  /** Current render resolution multiplier (lowered on the fly on phones if the frame rate drops). */
  pixelRatio = QUALITY.pixelRatio;
  private slowFor = 0;
  private fastFor = 0;

  /** What the current world was built for. */
  vehicle: VehicleId = 'trolley';
  /** A vehicle unlocked by the run just finished, offered on the results screen. */
  private swapTo: VehicleId | null = null;
  /** First person from the cab, for vehicles that have one. On unless the player turned it off. */
  private cabView = (() => {
    try {
      return localStorage.getItem('downhillbam.cabview') !== '0';
    } catch {
      return true;
    }
  })();
  tier = 1;
  state: State = 'title';
  /** The live objective tracker: how far each one had got when last looked at. */
  private trackSeen = new Map<string, number>();
  private trackT = 0;
  stateT = 0;
  tourIdx = 0;
  aimOffset = 0;
  runT = 0;
  stopT = 0;
  finished = false;
  finishT = 0;
  splashT = 0;
  acc = 0;
  freezeT = 0;
  slowT = 0;
  lastBig = -10;
  timeScale = 1;
  launchPower = 0;
  private bootT = 0;
  /** Where the vehicle went into the Forth (the camera circles here, above the water). */
  private splashAt: THREE.Vector3 | null = null;
  private bootA = BOOT_REST;
  /** Real-time countdown until the camera swings round behind after the boot hits. */
  private swingBackT = 0;
  private sideView = false;
  private attractT = 0;
  readonly saver = new Screensaver(PLATFORM.mobile);
  private recorded = false;
  private frames = 0;
  private fpsT = 0;
  /** Debug: step the simulation without drawing. */
  skipRender = false;

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // the film curve in Shade.ts (computers put it on at the very end instead: see Post.ts)
    this.renderer.toneMapping = THREE.CustomToneMapping;
    this.renderer.toneMappingExposure = EXPOSURE;
    this.renderer.info.autoReset = false;
    if (!PLATFORM.mobile) this.post = new Post(this.renderer);
    this.recallEffort();
    this.light = new TownLight(this.renderer);
    this.warm = new Warm(this.renderer);
    // asking whether each shader's all right means waiting for it to be finished
    this.renderer.debug.checkShaderErrors = location.search.includes('debug');
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.camera = new THREE.PerspectiveCamera(CAM.fov, 1, 0.1, 2600);
    this.input = new Input(canvas);
    this.mobile = new MobileUI(this.input);
    this.hud = new HUD(this.camera);
    this.rig = new CameraRig(this.camera);
    window.addEventListener('resize', () => this.resize());
    this.resize();
    this.soundButtons();

    $('startBtn').addEventListener('click', () => {
      // the tap that starts the game is also the one iOS needs before it will share the tilt sensor
      void this.mobile.onPlay();
      this.play();
    });
    $('retryBtn').addEventListener('click', () => this.move(() => this.restart(true)));
    $('tourBtn').addEventListener('click', () => this.move(() => this.restart(false)));
    $('garageBtn').addEventListener('click', () => this.move(() => this.toTitle()));
    for (const id of ['kitBtn', 'kitBtn2']) $(id).addEventListener('click', () => this.openKit());
    $('watchBtn').addEventListener('click', () => this.watch());
    const slide = $('stageSlide') as HTMLInputElement;
    slide.addEventListener('input', () => {
      const n = Number(slide.value), was = this.career.stage;
      const ok = this.career.setStage(n);
      this.renderGarage(!ok);
      this.sfx.unlock();
      if (this.career.stage !== was) this.sfx.boing();
    });
    $('boardBtn').addEventListener('click', () => this.openBoards(this.career.stage));
    $('creditsBtn').addEventListener('click', () => this.openPanel('credits'));
    for (const id of ['kitDone', 'boardDone', 'creditsDone', 'resumeBtn']) $(id).addEventListener('click', () => this.closePanel());
    $('againBtn').addEventListener('click', () => this.move(() => this.restart(true)));
    $('quitBtn').addEventListener('click', () => this.move(() => this.toTitle()));
    for (const id of ['soundBtn', 'soundBtn2']) $(id).addEventListener('click', () => {
      this.sfx.unlock();
      this.sfx.mute(!this.sfx.muted);
      this.soundButtons();
      // (while it's paused they'd only be saved up, and all go off at once)
      if (!this.paused) this.sfx.boing();
    });
    // PLAY has the focus from the off, but there's no need to ring it till the keyboard's in use
    document.body.classList.add('quiet');
    window.addEventListener('keydown', () => document.body.classList.remove('quiet'), { once: true, capture: true });
    this.boards.onChange = () => {
      if (document.activeElement?.matches('input.name')) return;
      if (this.panel?.id === 'boards') this.leaderboard.refresh();
      else if (this.state === 'title') this.renderGarage();
      else if (this.state === 'results') this.showPlace();
    };
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || e.repeat || e.isComposing) return;
      if (this.panel) this.closePanel();
      else this.pause();
    });
    this.mobile.onPause = () => this.pause();
    // nobody wants to come back to a run that's carried on without them
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.pause();
      else this.redraw = true;
    });
    $('swapBtn').addEventListener('click', () => {
      if (!this.swapTo) return;
      this.career.setVehicle(this.swapTo);
      this.move(() => this.restart(true));
    });
    $('resetBtn').addEventListener('click', () => {
      if (confirm('Wipe your career? Points, unlocked stages and vehicles all go. (The leaderboards stay up.)')) {
        this.career.reset();
        this.move(() => this.toTitle());
      }
    });

    // render the shop interiors once, before any shop windows are built
    initInteriors(this.renderer);
    makeEnv(this.renderer);
    this.build();
    this.enterTitle();
    (window as any).G = G;
    (window as any).game = this;
    (window as any).Road = Road;
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.redraw = true;
  }

  get spec() {
    return VEHICLES[this.vehicle];
  }

  // ------------------------------------------------------------------ world
  build() {
    newEra();
    emptyWardrobe();
    forgetShapes();
    this.vehicle = this.career.data.vehicle;
    this.tier = this.career.stage;
    // the road must be laid out before anything is placed on it
    Road.setCourse(this.tier >= 2 ? 'diversion' : 'royalmile', this.tier);

    // going again on the same course: the town's still standing
    const course = `${this.tier}`;
    if (this.kept && this.kept.course !== course) this.knockDown();
    setStanding(!!this.kept);

    const scene = new THREE.Scene();
    if (!this.kept) clearLight();
    scene.fog = new THREE.FogExp2(AIR.haze, AIR.density);
    this.scene = scene;
    this.sky = new Sky(scene);
    // the light of the sky for everything; what the street does to it is worked out once it's built
    scene.add(skyProbe());
    if (!PLATFORM.mobile) scene.environment = makeEnv(this.renderer);
    const sun = new THREE.DirectionalLight(SUN_LIGHT, 1);
    sun.castShadow = true;
    sun.shadow.mapSize.set(QUALITY.shadowMap, QUALITY.shadowMap);
    const sc = sun.shadow.camera;
    sc.left = -38; sc.right = 38; sc.top = 38; sc.bottom = -38; sc.near = 1; sc.far = 160;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    scene.add(sun, sun.target);
    this.sun = sun;

    Object.assign(G, {
      scene,
      camera: this.camera,
      physics: new Physics(),
      sfx: this.sfx,
      commentary: this.commentary,
      rig: this.rig,
      updaters: [],
      time: 0,
      running: false,
      armed: false,
      shake: (a: number) => this.rig.shake(a),
      bigMoment: (s: number) => this.bigMoment(s),
    });
    if (XMAS) this.festive = new Festive(scene);
    G.fx = new Fx(scene);
    G.contacts = new Contacts(scene);
    G.destruction = new Destruction(scene, G.physics);
    G.destruction.maxDebris = QUALITY.maxDebris;
    G.scoring = new Scoring(this.hud);
    G.crowd = new Crowd();
    resetWanted();
    planted.length = glades.length = openwork.length = 0;
    G.terrain = new Terrain(scene, G.physics);
    G.trolley = new Trolley(scene, START_S, 0, this.vehicle);
    this.level = this.tier >= 2 ? buildDiversion(this.tier) : buildRoyalMile();
    this.festive?.dress(this.tier);
    if (!this.kept) this.country = buildCountry(scene);
    if (!this.level.sea) buildSea(scene, land()?.sea ?? -20, Road.flat((Road.S_MIN + Road.S_MAX) / 2, 0));
    // baked scenery chunks that fade into the haar (the far silhouettes ignore fog and stay)
    const baked = this.kept ? [] : bake(scene);
    this.fogged = (this.kept?.baked ?? baked).filter((m) => (m.material as THREE.Material & { fog?: boolean }).fog !== false);
    this.festive?.finish();
    if (this.kept) this.standUp(this.kept);
    else this.lightUp(course, baked);
    setStanding(false);
    sweepModels();
    this.boot = new Boot(scene, START_S, this.spec);
    this.boot.setAngle(BOOT_REST);
    this.hud.setMarks(this.level.tour.slice(1).filter((t) => t.s < FINISH_S + 5), START_S, FINISH_S);

    // aim arrow
    const shape = new THREE.Shape();
    shape.moveTo(-0.18, 0); shape.lineTo(0.18, 0); shape.lineTo(0.18, 2.2); shape.lineTo(0.5, 2.2);
    shape.lineTo(0, 3.2); shape.lineTo(-0.5, 2.2); shape.lineTo(-0.18, 2.2); shape.closePath();
    this.arrow = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.85, depthWrite: false }));
    this.arrow.rotation.order = 'YXZ';
    this.arrow.visible = false;
    scene.add(this.arrow);

    this.aimOffset = 0;
    this.finished = false;
    this.recorded = false;
    this.placed = null;
    this.trackSeen.clear();
    for (const [k, [cur]] of this.kitProgress()) this.trackSeen.set(k.id, cur);
    this.sideView = false;
    this.stopT = this.runT = this.finishT = this.splashT = 0;
    this.splashAt = null;
    this.rig.orbitR = 7;
    this.rig.orbitH = 3.5;
    this.freezeT = this.slowT = 0;
    this.lastBig = -10;
    this.hud.setScore(0);
    G.trolley.aim(START_S, 0, 0);
    // let everything settle for a moment
    for (let i = 0; i < 30; i++) {
      G.trolley.preStep(STEP, 0, false);
      G.physics.step(STEP);
      G.trolley.postStep(STEP);
    }
    this.rig.goto(this.level.stops[0], 0.01, true);
  }

  /** Work out the light of the finished street (see Light.ts). */
  private lightUp(course: string, baked: THREE.Mesh[]) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    const p = new THREE.Vector3();
    for (let s = Road.S_MIN; s <= Road.S_MAX; s += 5) {
      Road.flat(s, 0, p);
      x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z);
    }
    const m = 130, box: [number, number, number, number] = [x0 - m, z0 - m, x1 + m, z1 + m];
    const solid = (o: THREE.Mesh) => !(o.material as THREE.Material).transparent && !o.userData.near;
    const town = this.fogged.filter(solid), hills = this.country?.children ?? [];
    track(hills);
    // the rest of the city, wherever there's nothing in the way, and then trees round all of it
    const far = buildFar(this.scene, this.light.survey(this.scene, town, box), (M) => { buildCastle(M); buildSkyline(M); })?.children ?? [];
    track(far);
    this.forest = new Forest(this.renderer, [...realTrees(this.light.survey(this.scene, [...town, ...far], box)), ...planted]);
    const canopy = this.forest.canopy();
    this.scene.add(this.forest.group, canopy);
    const ground = [...G.terrain.look.meshes(), ...(this.country?.children.filter((c) => c.userData.land) ?? [])];
    this.light.bake(this.scene, { town: [...town, ...far, canopy], ground, box }, !PLATFORM.mobile);
    this.scene.remove(canopy);
    canopy.geometry.dispose();
    canopy.dispose();
    // what hides what, for leaving out of the picture whatever's behind the houses
    this.sight = new Sight(this.light.survey(this.scene, [...town, ...far, ...ground], box).map(), openwork);
    const road = G.terrain.look.meshes(), still = [...hills, ...far, ...this.forest.group.children.filter((m) => m.userData.trees)];
    this.unfogged = [...road, ...still];
    this.sight.watch([...this.fogged, ...this.unfogged]);
    // wee details that are only drawn from close by
    const trim = new Lod(this.scene);
    trim.take(baked.filter((m) => m.userData.near));
    letGo([...baked, ...hills, ...far]);
    trim.slim();
    this.kept = { course, baked, road, still, trim, stand: [...trim.drawn, ...baked, ...(this.country ? [this.country] : []), ...(far[0]?.parent ? [far[0].parent] : []), this.forest.group], sight: this.sight };
  }

  /** What's worked out once for a course and can't be moved or broken, kept so going again doesn't build it all afresh. */
  private kept?: { course: string; baked: THREE.Mesh[]; road: THREE.Object3D[]; still: THREE.Object3D[]; trim: Lod; stand: THREE.Object3D[]; sight: Sight };

  private standUp(k: NonNullable<Game['kept']>) {
    this.scene.add(...k.stand);
    k.trim.moveTo(this.scene);
    // the street itself is new: last time's may have craters in it
    const road = G.terrain.look.meshes();
    k.sight.swap(k.road, road);
    k.road = road;
    this.sight = k.sight;
    this.unfogged = [...road, ...k.still];
  }

  private knockDown() {
    for (const o of this.kept?.stand ?? []) o.traverse((m) => {
      (m as THREE.Mesh).geometry?.dispose();
      if ((m as THREE.InstancedMesh).isInstancedMesh) (m as THREE.InstancedMesh).dispose();
    });
    this.kept?.trim.dispose();
    this.kept = undefined;
    this.country = null;
  }

  /** The graphics card's gone: keep what he's earned so far. */
  lost() {
    if (!this.recorded && (this.state === 'run' || this.state === 'ending')) this.career.bankTally(this.runTally());
    this.recorded = true;
  }

  teardown() {
    // bailing out of a run part-way: what the tracker showed him earning is kept
    this.lost();
    this.hud.clear();
    $('derby').style.display = 'none';
    this.sfx.engineHum(false, 0);
    G.fx.clear();
    G.crowd.dispose();
    G.contacts.dispose();
    if (this.kept) this.scene.remove(...this.kept.stand);
    this.lod?.dispose();
    this.lod = undefined;
    this.scene.traverse((o: any) => {
      if (o.geometry) o.geometry.dispose();
      if (o.isSkinnedMesh) o.skeleton.dispose();
      if (o.isInstancedMesh || o.isLight) o.dispose();
    });
    this.sight = undefined;
    this.fogged = this.unfogged = [];
    G.physics.dispose();
  }

  restart(skipTour: boolean) {
    this.showScreen(null);
    this.teardown();
    this.build();
    this.swing.reset();
    if (skipTour) this.enterAim();
    else this.beginTour();
  }

  private moving = false;
  /**
   * Start again or go back to the garage. The street has to be set out afresh, which takes a moment (longer
   * for the other route, when it's the whole town), and nothing's drawn meanwhile: so there's a word on
   * screen first, instead of the last thing he hit. It's never done halfway through a frame (which is
   * where the R key's heard), as the rest of that frame would be about a street that's gone.
   */
  private move(go: () => void) {
    if (this.moving) return;
    this.moving = true;
    const to = this.career.stage, same = this.kept?.course === `${to}`;
    const el = document.createElement('div');
    el.id = 'loading';
    el.textContent = same || to === 1 ? 'Back up to the Castle…' : 'Putting out the diversion signs…';
    document.body.append(el);
    // give it a chance to be seen before starting, and leave it up till there's a picture
    requestAnimationFrame(() => setTimeout(() => {
      try {
        go();
      } catch (e) {
        // there's half a street: better to start the whole game afresh than be left looking at the sea
        el.remove();
        this.update = () => { throw e; }; // (see main.ts for what happens then)
        return;
      }
      this.moving = false;
      let n = 3;
      const wait = () => (n-- ? requestAnimationFrame(wait) : el.remove());
      wait();
    }, 30));
  }

  /** PLAY on the title screen: rebuild first if the garage choice changed the course. */
  play() {
    this.sfx.unlock();
    if (this.stale) this.move(() => this.restart(false));
    else this.beginTour();
  }

  /** The garage choice has moved on from the course and vehicle that are built. */
  private get stale() {
    return this.career.data.vehicle !== this.vehicle || this.career.stage !== this.tier;
  }

  /** SCREENSAVER on the title screen: just the town going by, along whatever the chosen vehicle can reach. */
  watch() {
    this.sfx.unlock();
    this.saver.start();
    if (this.stale) this.move(() => this.toTitle());
  }

  /** Back to the title screen and garage (rebuilding so new unlocks show up). */
  toTitle() {
    this.showScreen(null);
    this.teardown();
    // render the shop interiors once, before any shop windows are built
    initInteriors(this.renderer);
    makeEnv(this.renderer);
    this.build();
    this.enterTitle();
  }

  // ------------------------------------------------------------------ states
  setState(s: State) {
    this.state = s;
    document.body.dataset.state = s;
    this.stateT = 0;
  }

  enterTitle() {
    this.setState('title');
    this.hud.showRunHud(false);
    this.swing.show(false);
    $('aimhint').style.display = 'none';
    $('intro').style.display = 'none';
    $('skip').style.display = 'none';
    this.attractT = 0;
    this.rig.mode = 'manual';
    this.renderGarage();
    this.kitButtons();
    this.showScreen('title');
    // so that Enter or Space plays
    if (!PLATFORM.mobile) $('startBtn').focus({ preventScroll: true });
  }

  /** The panel open over the title or the results, and what was pressed to open it. */
  private panel: { id: string; from: HTMLElement | null } | null = null;

  /** Show one of the full screens (or none, to get on with it), putting away whatever else was up. */
  private showScreen(id: string | null) {
    this.panel = null;
    this.sfx.hold(false);
    for (const s of document.querySelectorAll('.screen')) s.classList.toggle('show', s.id === id);
  }

  /** The kit bag, the leaderboards and the credits all open and close the same way: DONE or Escape goes back. */
  private openPanel(id: 'kit' | 'boards' | 'credits' | 'pause') {
    this.sfx.unlock();
    const from = document.activeElement as HTMLElement | null;
    this.showScreen(id);
    this.panel = { id, from };
    $(id).scrollTop = 0;
    $(id).querySelector<HTMLElement>('.btn')?.focus({ preventScroll: true });
  }

  /** Stopped where it is, picture and sound and all, from the tour to the last of the rubble. */
  get paused() {
    return this.panel?.id === 'pause';
  }
  /** What's on screen needs drawing again, though nothing in it has moved. */
  private redraw = false;

  pause() {
    if (this.panel || this.moving || this.state === 'title' || this.state === 'results') return;
    const pts = G.scoring.score;
    $('pauseNote').textContent = pts ? `${fmt(pts)} points so far. Leave the run and they don't count.` : `Stage ${this.tier}, ${STAGES[this.tier - 1].name}.`;
    this.openPanel('pause');
    this.sfx.hold(true);
    this.input.release();
    this.mobile.setPlaying(false);
  }

  private soundButtons() {
    const off = this.sfx.muted;
    $('soundBtn').textContent = off ? '🔇' : '🔊';
    $('soundBtn').setAttribute('aria-label', off ? 'Sound is off' : 'Sound is on');
    $('soundBtn').title = off ? 'Turn the sound on' : 'Turn the sound off';
    $('soundBtn2').textContent = off ? 'SOUND: OFF' : 'SOUND: ON';
  }

  private closePanel() {
    if (!this.panel) return;
    const { id, from } = this.panel;
    this.showScreen(id === 'pause' ? null : this.state === 'results' ? 'results' : 'title');
    // however the phone's picked up again is "straight ahead"
    if (id === 'pause') this.input.tilt.calibrate();
    // a name could have been changed while it was open
    if (id === 'boards' && this.state === 'results') this.showPlace();
    else if (id === 'boards') this.renderGarage();
    if (from?.isConnected) from.focus({ preventScroll: true });
    else if (from?.id) document.getElementById(from.id)?.focus({ preventScroll: true });
  }

  openBoards(tier: number) {
    this.leaderboard.show(tier);
    this.openPanel('boards');
  }

  /** How the run came out on its stage's leaderboard, with somewhere to put a name. */
  private showPlace() {
    const all = this.leaderboard.result($('results').querySelector('.boardBox')!, this.tier, this.placed, G.scoring.score);
    all.addEventListener('click', () => this.openBoards(this.tier));
  }

  /** The best anyone's done on a stage (the career's own best outlives a cleared board, and the board outlives a career). */
  private bestOn(tier: number) {
    return Math.max(this.career.bestFor(tier), this.boards.top(tier)[0]?.score ?? 0);
  }

  /** The name of the stage, and the slider to pick another once there's more than one open. */
  private renderStage(st: (typeof STAGES)[number]) {
    const n = this.career.tier, slide = $('stageSlide') as HTMLInputElement, box = slide.parentElement!;
    $('stageName').firstChild!.textContent = `STAGE ${st.tier} — ${st.name.toUpperCase()}`;
    box.hidden = n < 2;
    box.style.setProperty('--n', `${n}`);
    box.classList.toggle('stuck', this.career.data.vehicle === 'trolley');
    slide.max = `${n}`;
    slide.value = `${st.tier}`;
    slide.setAttribute('aria-valuetext', `Stage ${st.tier}, ${st.name}`);
    box.querySelector('span')!.replaceChildren(...Array.from({ length: n }, (_, i) => {
      const e = document.createElement('i');
      e.textContent = `${i + 1}`;
      e.classList.toggle('on', i + 1 === st.tier);
      return e;
    }));
  }

  /** `nag`: he's tried to take the trolley further than it'll go. */
  renderGarage(nag = false) {
    const c = this.career;
    const d = c.data;
    const st = STAGES[c.stage - 1];
    this.renderStage(st);
    const next = c.next;
    let bar = `<div>CAREER BANK: <b>${fmt(d.bank)}</b> pts &nbsp;·&nbsp; RUNS: ${d.runs} &nbsp;·&nbsp; STAGE ${st.tier} BEST: ${fmt(this.bestOn(st.tier))}</div>`;
    if (next) {
      const [cur, max] = next.progress(d);
      bar += `<div class="goal">NEXT: ${next.title} → <b>${next.reward}</b></div><div class="meter"><div style="width:${Math.min(100, (cur / max) * 100)}%"></div></div>`;
    } else bar += `<div class="goal">Everything unlocked. Edinburgh City Council has issued a warrant.</div>`;
    const sel = d.vehicle;
    const trolley = sel === 'trolley';
    if (nag) bar += `<div class="goal warn" role="alert">The trolley has no engine for the climb: take something else out to leave the Royal Mile.</div>`;
    else if (next?.stage > st.tier) bar += `<div class="goal warn">${trolley ? 'The trolley only goes down to Holyrood: take something else out for this one.' : `Stage ${st.tier} stops short of that: slide along to stage ${next.stage} for this one.`}</div>`;
    $('careerBar').innerHTML = bar;
    const garage = $('garage');
    garage.innerHTML = '';
    for (const id of VEHICLE_ORDER) {
      const v = VEHICLES[id];
      const owned = d.vehicles.includes(id);
      const card = document.createElement(owned ? 'button' : 'div');
      card.className = `car${owned ? '' : ' locked'}${id === sel ? ' sel' : ''}`;
      const dots = (n: number) => '●'.repeat(n) + '○'.repeat(Math.max(0, 5 - n));
      if (owned) {
        const stat = (what: string, n: number) => `${what} <span role="img" aria-label="${n} out of 5">${dots(n)}</span>`;
        card.innerHTML = `<b>${v.name}</b><span class="stats">${stat('SPEED', v.stats.speed)}<br/>${stat('WEIGHT', v.stats.weight)}<br/>${v.engine ? stat('ENGINE', v.stats.engine) : 'ENGINE none'}</span><span class="blurb">${v.blurb}</span>`;
        card.setAttribute('type', 'button');
        card.setAttribute('aria-pressed', `${id === sel}`);
        card.addEventListener('click', () => {
          c.setVehicle(id);
          this.sfx.unlock();
          this.sfx.boing();
          const across = garage.scrollLeft;
          this.renderGarage();
          garage.scrollLeft = across;
          garage.querySelector<HTMLElement>('.sel')?.focus({ preventScroll: true });
        });
      } else {
        const g = GOALS.find((x) => x.vehicle === id);
        card.innerHTML = `<b>${v.name}</b><span class="blurb">Unlock: ${g ? g.title : '???'}</span>`;
      }
      garage.appendChild(card);
    }
  }

  /** The equip screen: a costume, a hat and something for the vehicle, each earned by a side objective. */
  openKit() {
    this.renderKit();
    this.openPanel('kit');
  }

  /** A padlock on the kit bag buttons until it's open. */
  private kitButtons() {
    for (const id of ['kitBtn', 'kitBtn2']) $(id).textContent = this.career.kitOpen ? 'KIT BAG' : '🔒 KIT BAG';
  }

  renderKit() {
    const c = this.career;
    const d = c.data;
    const root = $('kitSlots');
    root.innerHTML = '';
    this.kitNote();
    if (!c.kitOpen) {
      root.innerHTML = `<div class="slot"><h3>🔒 LOCKED</h3><div class="sub">The kit bag opens the first time you drive off Starbank Road into the Firth of Forth. Nothing counts towards it until then.</div></div>`;
      return;
    }
    const card = (cls: string, html: string, pick?: () => void) => {
      const el = document.createElement(pick ? 'button' : 'div');
      el.className = `car ${cls}`;
      el.innerHTML = html;
      if (pick) {
        el.setAttribute('type', 'button');
        el.setAttribute('aria-pressed', `${cls === 'sel'}`);
        el.addEventListener('click', () => {
          pick();
          this.sfx.boing();
          // he changes on the spot while he's still sat at the top of the hill
          if (this.state === 'title') G.trolley.dress();
          const at = [...root.querySelectorAll('button')].indexOf(el as HTMLButtonElement);
          const across = [...root.querySelectorAll('.opts')].map((o) => o.scrollLeft);
          this.renderKit();
          root.querySelectorAll('.opts').forEach((o, i) => (o.scrollLeft = across[i]));
          root.querySelectorAll('button')[at]?.focus({ preventScroll: true });
        });
      }
      return el;
    };
    for (const s of SLOTS) {
      const sec = document.createElement('div');
      sec.className = 'slot';
      sec.innerHTML = `<h3>${s.title}</h3>`;
      const opts = document.createElement('div');
      opts.className = 'opts';
      const worn = d.equip[s.slot];
      opts.appendChild(card(worn ? '' : 'sel', `<b>None</b><span class="blurb">${s.none}</span>`, () => c.equip(s.slot, null)));
      for (const k of COSMETICS.filter((x) => x.slot === s.slot)) {
        if (d.cosmetics.includes(k.id)) {
          opts.appendChild(card(worn === k.id ? 'sel' : '', `<b>${k.name}</b><span class="blurb">${k.blurb}</span>`, () => c.equip(s.slot, k.id)));
        } else {
          const [cur, max] = k.progress(d.tally);
          opts.appendChild(card('locked', `<b>${k.name}</b><span class="blurb">Unlock: ${k.how}</span><div class="meter"><div style="width:${Math.min(100, (cur / max) * 100)}%"></div></div><div class="count">${Math.min(cur, max)} / ${max}</div>`));
        }
      }
      sec.appendChild(opts);
      root.appendChild(sec);
    }
  }

  /** After a run the change only shows once he's back at the top of the hill. */
  private kitNote() {
    const sub = $('kit').querySelector('.phead .sub') as HTMLElement;
    sub.textContent = this.state === 'title'
      ? 'Optional extras from side objectives. Purely for show: nothing here makes you faster.'
      : 'Optional extras from side objectives. Changes go on for your next run.';
  }

  beginTour() {
    this.sfx.unlock();
    this.showScreen(null);
    this.hud.showRunHud(false);
    this.setState('tour');
    this.tourIdx = -1;
    this.nextTourStop();
    $('skip').style.display = 'block';
    this.commentary.say(this.tier >= 4 ? 'intro_leith' : this.tier >= 2 ? 'intro_long' : 'intro', true);
  }

  nextTourStop() {
    this.tourIdx++;
    const tour = this.level.tour;
    if (this.tourIdx >= tour.length) {
      this.enterAim();
      return;
    }
    const t = tour[this.tourIdx];
    const stop = this.level.stops[this.tourIdx];
    this.rig.goto({ cam: stop.cam.clone(), look: stop.look.clone() }, this.tourIdx === 0 ? 1.2 : 1.7);
    const card = $('intro');
    card.style.display = 'flex';
    (card.querySelector('.num') as HTMLElement).textContent = this.tourIdx === 0 ? `${this.level.name.toUpperCase()} · START` : `SET PIECE ${this.tourIdx} OF ${tour.length - 1}`;
    (card.querySelector('h2') as HTMLElement).textContent = t.name;
    (card.querySelector('.pts') as HTMLElement).textContent = t.pts;
    (card.querySelector('p') as HTMLElement).textContent = t.blurb;
    this.stateT = 0;
    this.sfx.whoosh();
  }

  enterAim() {
    $('intro').style.display = 'none';
    $('skip').style.display = 'none';
    $('aimhint').style.display = 'block';
    this.hud.showRunHud(true);
    this.setState('aim');
    this.swing.reset();
    this.swing.show(false);
    this.sideView = false;
    this.rig.mode = 'aim';
    this.rig.snapBehind(G.trolley.position, G.trolley.forwardDir);
    this.arrow.visible = true;
    this.boot.setAngle(BOOT_REST);
    this.bootA = BOOT_REST;
    // however the phone's being held now is "straight ahead"
    this.input.tilt.calibrate();
    this.commentary.say('aim', true);
  }

  private launchDir() {
    const yaw = theta(START_S) - this.aimOffset;
    return new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  }

  /** The 90° side view of the boot and the vehicle while swinging. */
  private sideFrame(): Frame {
    const f = this.launchDir();
    const anchor = G.trolley.position.addScaledVector(f, -(this.boot.back + 2.4));
    anchor.y = baseH(START_S) + 3.0;
    // high enough to look over the parapet, not at the top of it
    return { anchor, fwd: f, angle: Math.PI / 2, dist: 12.5, height: 1.5, ahead: 0, lookY: -0.1 };
  }

  launch() {
    const r = this.swing.result!;
    this.swing.show(false);
    $('aimhint').style.display = 'none';
    this.arrow.visible = false;
    const over = r.power > 1;
    // off-timing sends it left or right; a shank is a big (but survivable) slice
    const hook = r.shank ? (Math.random() < 0.5 ? -1 : 1) * 0.28 : Math.max(-0.22, Math.min(0.22, r.accuracy * 1.6));
    const heading = this.aimOffset + hook;
    G.trolley.aim(START_S, 0, heading);
    const speed = (5 + r.power * 13 + (over ? 3 : 0)) * (r.shank ? 0.7 : 1);
    const wobble = (over ? (Math.random() - 0.5) * 2.5 : 0) + hook * 1.5;
    G.trolley.launch(speed, wobble);
    G.armed = true;
    this.launchPower = r.power;
    // contact! thump, rumble, a hit-stop to let it register, then swing the camera round behind
    this.sfx.clubHit(r.power);
    this.sfx.rumble(0.6 + r.power * 0.5);
    this.sfx.cannon();
    G.fx.dust(this.boot.toe, 2, XMAS ? 0xf2f6ff : 0xb9b0a2, 30);
    this.rig.shake(0.8 + r.power * 0.6);
    this.hud.bam(BOOT_WORDS[Math.floor(Math.random() * BOOT_WORDS.length)]);
    this.mobile.buzz(60 + r.power * 80);
    this.freezeT = 0.3 + r.power * 0.12;
    this.slowT = 0.5;
    this.lastBig = G.time;
    // watch it go from the side until it's clear of the gantry, then swing round behind
    const f = this.launchDir();
    const track: Frame = { anchor: G.trolley.position, fwd: f, angle: Math.PI / 2, dist: 7.3, height: 1.5, ahead: 1.5, lookY: 0.7 };
    this.rig.frameTo(track, 0.6, { follow: true });
    this.swingBackT = 0.75;
    this.sideView = false;
    this.bootT = 0;
    if (r.shank || Math.abs(r.accuracy) > 0.07) this.commentary.say('launch_hook', true);
    else if (over) this.commentary.say('launch_over', true);
    else if (r.power < 0.4) this.commentary.say('launch_weak', true);
    else this.commentary.say(Math.random() < 0.5 ? 'boot' : 'launch_good', true);
    this.setState('run');
    this.runT = 0;
  }

  endRun() {
    this.setState('ending');
    // crane up and back, still looking down the street the way we were going (circling round
    // would show the backs of the buildings and the gaps behind the scenery)
    if (!G.trolley.splashed) {
      const p = G.trolley.position;
      const f = Road.forward(Road.toRoad(p.x, p.z).s);
      const from: Frame = this.rig.frame ?? { anchor: p.clone(), fwd: f, angle: 0, dist: 4.6 * CAM.dist, height: 1.9 * CAM.height, ahead: 5, lookY: 0.9 };
      this.rig.frameTo({ anchor: p, fwd: f, angle: 0, dist: 7.5, height: 4.2, ahead: 9, lookY: 0.2 }, 2.4, { from: { ...from, anchor: this.rig.pos.clone().addScaledVector(f, from.dist).setY(p.y) }, follow: true });
    }
    this.sfx.engineHum(false, 0);
    if (!this.finished && !G.trolley.splashed) this.commentary.say(G.trolley.ejected ? 'wreck' : 'stopped', true);
  }

  /** What this run has done so far for the side objectives. */
  runTally(): RunTally {
    const downs: Record<string, number> = {};
    for (const p of G.crowd.tourists) if (p.scored) downs[p.type] = (downs[p.type] ?? 0) + 1;
    return {
      downs, police: policeTally(), splash: G.trolley.splashed, ejects: G.trolley.ejectCount,
      flocks: G.crowd.flocks.filter((f) => f.scored).length,
      // scaring birds, hopping and picking up cans don't count as damage
      clean: this.finished && [...G.scoring.log.keys()].every((l) => HARMLESS.has(l)),
    };
  }

  /** How far along each locked side objective is, counting the run in progress. */
  private kitProgress() {
    const c = this.career;
    const out = new Map<Cosmetic, [number, number]>();
    if (!c.kitOpen) return out;
    const t = addRun(c.data.tally, this.runTally());
    for (const k of COSMETICS) {
      if (c.data.cosmetics.includes(k.id)) continue;
      const [cur, max] = k.progress(t);
      out.set(k, [Math.min(cur, max), max]);
    }
    return out;
  }

  /** Mid-run: pop the tracker up for whichever objective has just moved on. */
  private trackKit(dt: number) {
    this.trackT -= dt;
    if (this.trackT > 0) return;
    this.trackT = 0.2;
    let latest: [Cosmetic, number, number] | null = null;
    for (const [k, [cur, max]] of this.kitProgress()) {
      if (cur > (this.trackSeen.get(k.id) ?? 0)) latest = [k, cur, max];
      this.trackSeen.set(k.id, cur);
    }
    if (latest) this.hud.track(latest[0].name, latest[0].how, latest[1], latest[2]);
  }

  showResults() {
    this.setState('results');
    this.hud.showRunHud(false);
    const sc = G.scoring;
    const t = G.trolley;
    const c = this.career;
    const stage = STAGES[this.tier - 1];
    const prev = this.bestOn(this.tier);
    let res = { newly: [] as Goal[], record: false, prevBest: 0, extras: [] as Cosmetic[], kitOpened: false };
    if (!this.recorded) {
      this.recorded = true;
      res = c.record({ score: sc.score, tier: this.tier, finished: this.finished, splash: t.splashed, tally: this.runTally() });
      this.placed = this.boards.add(this.tier, { score: sc.score, vehicle: this.vehicle, finished: this.finished, splash: t.splashed });
    }
    sc.close();
    this.hud.clear();
    const best = this.bestOn(this.tier);
    const record = sc.score > prev;
    const rows = sc.invoice();
    const total = rows.reduce((a, r) => a + r.cost, 0);
    const money = (n: number) => '£' + n.toLocaleString();
    const no = 'DB-' + Math.floor(1000 + Math.random() * 9000);
    const stamp = t.splashed ? 'SPLASHDOWN!' : record ? 'NEW RECORD!' : this.finished ? `REACHED ${stage.finish.toUpperCase()}` : 'DID NOT FINISH';
    const html = `
      ${XMAS ? '<div class="greet">Season\'s Greetings from</div>' : ''}
      <h2>THE CITY OF EDINBURGH COUNCIL</h2>
      <div class="sub">DAMAGE INVOICE ${no} · ${stage.name} · Payment due: ${XMAS ? 'Hogmanay. We know when you are sleeping' : 'immediately, ideally yesterday'}</div>
      <div class="items" tabindex="0" role="region" aria-label="Damage"><table>
        ${rows.length ? rows.map((r) => `<tr><td>${r.desc}</td><td class="r">×${r.qty}</td><td class="r">${money(r.cost)}</td></tr>`).join('') : '<tr><td>Nothing broken. Suspicious.</td><td></td><td class="r">£0</td></tr>'}
        <tr class="tot"><td>TOTAL DUE</td><td></td><td class="r">${money(total)}</td></tr>
      </table>
      <div class="facts">Stage best: ${best.toLocaleString()} · Top speed: ${Math.round(t.topSpeed * 2.237)} mph · Biggest hit: ${sc.biggest.label ? `${sc.biggest.label} (${sc.biggest.pts.toLocaleString()})` : 'none'}</div>
      <div class="gull">P.S. ${t.splashed ? 'The coastguard would like a word.' : XMAS ? XMAS_PS[Math.floor(Math.random() * XMAS_PS.length)] : 'A seagull has stolen your chips. No refund will be issued.'}</div></div>
      <div class="score"><span class="stamp">${stamp}</span><div>SCORE<span class="big">${sc.score.toLocaleString()}</span></div></div>`;
    $('results').querySelector('.invoice')!.innerHTML = html;

    const d = c.data;
    let box = `<h3>CAREER</h3><div>Bank: ${fmt(d.bank)} (+${fmt(sc.score)}) · Runs: ${d.runs}</div>`;
    const next = c.next;
    if (next) {
      const [cur, max] = next.progress(d);
      box += `<div class="next">NEXT GOAL:<br/><span>${next.title}${next.stage > this.tier ? (this.vehicle === 'trolley' ? ' (not in the trolley, it never goes that way)' : ` (on stage ${next.stage})`) : ''}</span><div class="meter"><div style="width:${Math.min(100, (cur / max) * 100)}%"></div></div><small>${fmt(Math.min(cur, max))} / ${fmt(max)} → ${next.reward}</small></div>`;
    } else box += `<div class="next">All goals done. Absolute menace.</div>`;
    $('results').querySelector('.careerBox')!.innerHTML = box;
    // whatever's been won comes before everything else
    const news = [...res.newly.map((g) => g.reward), ...(res.kitOpened ? ['The kit bag: side objectives now count'] : []), ...res.extras.map((k) => `${k.name} (in the kit bag)`)];
    const won = $('results').querySelector('.newBox') as HTMLElement;
    won.hidden = !news.length;
    won.innerHTML = `<h3>UNLOCKED!</h3><div>${news.join(' · ')}</div>`;
    // a new vehicle in the garage: offer to take it straight out
    this.swapTo = res.newly.map((g) => g.vehicle).filter((v): v is VehicleId => !!v && v !== this.vehicle).pop() ?? null;
    const swap = $('swapBtn');
    swap.style.display = this.swapTo ? '' : 'none';
    if (this.swapTo) swap.textContent = `DRIVE THE ${VEHICLES[this.swapTo].short.toUpperCase()}`;
    $('retryBtn').classList.toggle('alt', !!this.swapTo);
    $('tourBtn').style.display = this.swapTo ? 'none' : '';
    this.showPlace();
    this.showScreen('results');
    $('results').querySelector('.items')!.scrollTop = $('results').querySelector('.side')!.scrollTop = 0;
    // not on a button: he could still be hammering Space from the run
    $('results').focus({ preventScroll: true });
    this.sfx.seagull();
    this.kitButtons();
    if (res.newly.length || res.extras.length) {
      this.sfx.cheer(2);
      this.commentary.show(`Unlocked: ${[...res.newly.map((g) => g.reward), ...res.extras.map((k) => `${k.name} (in the kit bag)`)].join(' · ')}!`, 5);
    } else this.commentary.say('results', true);
  }

  bigMoment(strength: number) {
    if (G.time - this.lastBig < 2.5) return;
    this.lastBig = G.time;
    this.freezeT = 0.06 + 0.08 * strength;
    this.slowT = 0.6 + 0.6 * strength;
    this.hud.bam(BAM_WORDS[Math.floor(Math.random() * BAM_WORDS.length)]);
    this.sfx.bam();
    this.mobile.buzz(40 + strength * 60);
    this.rig.shake(0.5 * strength);
  }

  /** In the Forth: a big splash, then it's all over. */
  private splashdown() {
    const t = G.trolley;
    t.splashed = true;
    this.splashT = 0;
    const p = t.position;
    p.y = Road.SEA_Y + 0.2;
    this.splashAt = p.clone();
    // watch it go down from the shore side, looking out over the Forth
    const f = Road.forward(Road.MARKS.end);
    this.rig.frameTo({ anchor: p.clone(), fwd: f, angle: 0, dist: 12, height: 5, ahead: 2.5, lookY: -0.5 }, 1.6, { from: { anchor: this.rig.pos.clone().addScaledVector(f, 6), fwd: f, angle: 0, dist: 6, height: 0, ahead: 6, lookY: 0 } });
    G.fx.splash(p, 0xd8eef5, 70);
    G.fx.splash(p.clone().add(new THREE.Vector3(0, 0.5, 0)), 0xffffff, 40);
    this.sfx.splash();
    G.scoring.award('SPLASHDOWN!', 5000, p.clone().add(new THREE.Vector3(0, 2.5, 0)), true, 'splash');
    this.commentary.say('splash', true);
    this.festive?.celebrate(p.clone().setY(p.y - 13).addScaledVector(f, 170));
    this.bigMoment(1);
  }

  /** Title-screen attract mode: glide down the course and back up, looking at the shopfronts. */
  /** Kit bag open on the title screen: look at Hamish from the front, sat to the right of the cards. */
  private kitCam(dt: number) {
    const t = G.trolley;
    const p = t.position;
    const f = Road.forward(START_S), r = Road.right(START_S);
    const pos = p.clone().addScaledVector(f, 3.1).addScaledVector(r, 1.5).add(new THREE.Vector3(0, 1.5, 0));
    const look = p.clone().add(new THREE.Vector3(0, 0.75, 0));
    // slide the whole view sideways so he ends up in the right-hand third
    const side = look.clone().sub(pos).cross(new THREE.Vector3(0, 1, 0)).normalize().multiplyScalar(-1.25);
    pos.add(side);
    look.add(side);
    const k = 1 - Math.exp(-dt * 5);
    this.rig.pos.lerp(pos, k);
    this.rig.look.lerp(look, k);
  }

  private attract(dt: number) {
    this.attractT += dt;
    // (turning back short of the fountain at the palace)
    const s0 = START_S + 4, s1 = FINISH_S - (this.tier >= 2 ? 6 : 18);
    const len = Math.max(50, s1 - s0);
    const T = (2 * len) / 7.5; // ~7.5 m/s each way
    const ph = (this.attractT % T) / T;
    const s = s0 + (len * (1 - Math.cos(ph * Math.PI * 2))) / 2;
    const dir = ph < 0.5 ? 1 : -1;
    // look across at the facades on the side we're passing (alternates each leg)
    const sl = s + dir * 9;
    const side = dir;
    const edge = side > 0 ? edgeR(sl) : edgeL(sl);
    // the way back up would brush the whisky barrels, so go round the other side of them
    const wide = dir < 0 ? 1 - Road.smooth(9, 23, Math.abs(s - BARRELS_S)) : 0;
    const camU = -side * 1.6 - wide * 4.8;
    const pos = toWorld(s, camU, 2.7 + Math.sin(this.attractT * 0.3) * 0.4);
    const look = toWorld(sl, side * edge, 2.6);
    if (this.stateT < 0.05) {
      this.rig.pos.copy(pos);
      this.rig.look.copy(look);
    }
    this.rig.pos.lerp(pos, 1 - Math.exp(-dt * 4));
    this.rig.look.lerp(look, 1 - Math.exp(-dt * 1.6));
  }

  private sunX = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), SUN_DIR).normalize();
  private sunY = new THREE.Vector3().crossVectors(SUN_DIR, this.sunX);
  /** Keep the near shadow map round `at`, moving it a whole texel at a time so its edges don't crawl. */
  private aimSun(at: THREE.Vector3) {
    const px = 76 / this.sun.shadow.mapSize.x, t = this.sun.target.position;
    const snap = (d: THREE.Vector3) => Math.round(at.dot(d) / px) * px;
    t.copy(this.sunX).multiplyScalar(snap(this.sunX)).addScaledVector(this.sunY, snap(this.sunY)).addScaledVector(SUN_DIR, at.dot(SUN_DIR));
    this.sun.position.copy(t).addScaledVector(SUN_DIR, 70);
  }

  /** Static scenery chunks that the haar swallows at a distance. */
  private fogged: THREE.Mesh[] = [];
  private unfogged: THREE.Object3D[] = [];
  private sight?: Sight;
  private turn = 0;

  private readonly warm: Warm;
  private lod?: Lod;
  /** Draw the props, birds and far-off folk by the batch (see Lod.ts), once they're all in their places. */
  private sortOut() {
    this.lod = new Lod(this.scene);
    const roots: THREE.Object3D[] = G.destruction.parts.filter((p) => p.state !== 'gone').map((p) => p.mesh);
    for (const t of G.crowd.tourists) if (t.lod) roots.push(t.lod);
    for (const f of G.crowd.flocks) for (const b of f.birds) roots.push(b.mesh);
    if (this.festive) roots.push(this.festive.sleigh.g);
    this.lod.take(roots);
    // and get all the shaders in hand, those for the broken bits included
    const bits = G.destruction.samples(), odd = bits.filter((b) => !this.lod!.room(b));
    const ready = () => this.warm.shaders(this.scene, this.camera, [...odd, ...G.fx.samples()], !PLATFORM.mobile);
    if (this.post) this.post.within(ready);
    else ready();
  }
  private readonly shadesAt = (at: THREE.Vector3, r: number) => this.shades(_ball.set(at, r));

  /** Whether something out of sight could still throw its shadow on what we're looking at. */
  private shades(b: THREE.Sphere) {
    const t = this.sun.target.position, dx = b.center.x - t.x, dy = b.center.y - t.y, dz = b.center.z - t.z, R = 38 + b.radius, X = this.sunX, Y = this.sunY;
    return Math.abs(dx * X.x + dy * X.y + dz * X.z) < R && Math.abs(dx * Y.x + dy * Y.y + dz * Y.z) < R && dx * SUN_DIR.x + dy * SUN_DIR.y + dz * SUN_DIR.z > -40;
  }

  /** Hide props, tourists and pigeons lost in the haar, and scenery chunks too deep in it to see. */
  private cull() {
    const c = this.camera.position;
    const cut = !!this.sight?.update(c);
    const fog = this.scene.fog as THREE.FogExp2 | null;
    if (fog) {
      // past this the haar lets through less than 0.5% of anything: not worth drawing
      const deep = 2.3 / fog.density;
      for (const m of this.fogged) {
        const bs = m.geometry.boundingSphere!;
        m.visible = bs.center.distanceTo(c) - bs.radius < (m.userData.near || deep) && (!m.userData.unseen || (m.castShadow && this.shades(bs)));
      }
    }
    for (const m of this.unfogged) m.visible = !m.userData.unseen;
    const R2 = QUALITY.cullDistance * QUALITY.cullDistance;
    const vis = (o: THREE.Object3D) => {
      const dx = o.position.x - c.x, dz = o.position.z - c.z;
      o.visible = dx * dx + dz * dz < R2;
    };
    // the same for things that move about, an eighth of them at a time
    const turn = (this.turn = (this.turn + 1) & 7), see = this.sight;
    let i = 0;
    const hid = (o: THREE.Object3D, up: number) => {
      if ((i++ & 7) === turn || cut) { const p = o.position; o.userData.unseen = !!see && see.hides(p.x, p.y + up, p.z); }
      if (o.userData.unseen) o.visible = false;
    };
    for (const p of G.destruction.parts) if (p.state !== 'gone') { vis(p.mesh); hid(p.mesh, Math.max(p.half.x, p.half.y, p.half.z) + 1); }
    for (const t of G.crowd.tourists) {
      vis(t.mesh);
      hid(t.mesh, 2.2);
      // nobody's face through the lens
      const p = t.mesh.position, dx = p.x - c.x, dz = p.z - c.z;
      if (dx * dx + dz * dz < 1.7 && c.y - p.y < 2.6) t.mesh.visible = false;
    }
    for (const f of G.crowd.flocks) for (const b of f.birds) { vis(b.mesh); hid(b.mesh, 1.5); if (b.mesh.visible) b.lod(c); }
  }

  /** Phones: drop the render resolution when the frame rate sags, raise it again when there's headroom. */
  private adaptResolution(fps: number, dt: number) {
    if (dt > 1.2 || (window as any).__paused) return;
    if (this.post) return this.adaptEffort(fps, dt);
    if (!QUALITY.dynamicResolution) return;
    if (fps < 40) {
      this.slowFor += dt;
      this.fastFor = 0;
    } else if (fps > 56) {
      this.fastFor += dt;
      this.slowFor = 0;
    } else this.slowFor = this.fastFor = 0;
    let pr = this.pixelRatio;
    if (this.slowFor > 1.5) pr = Math.max(0.55, pr - 0.15);
    else if (this.fastFor > 5) pr = Math.min(QUALITY.pixelRatio, pr + 0.1);
    if (pr !== this.pixelRatio) {
      this.pixelRatio = pr;
      this.renderer.setPixelRatio(pr);
      this.resize();
      this.slowFor = this.fastFor = 0;
    }
  }

  private rung = 0;
  private slips = 0;
  /** The frame rate before the last step down, and what it's been since: did it do any good? */
  private trial: { was: number; from: number; t: number; n: number; sum: number } | null = null;
  private rest = 0;
  private duds = 0;
  /** How slow it's been while it's been slow. */
  private sag = 60;
  /** The next rung of the ladder that'd look any different on this screen. */
  private rungFrom(at: number, by: 1 | -1) {
    const looks = (e: Effort) => `${Math.min(QUALITY.pixelRatio, e.scale)}|${e.samples}|${e.corners}|${e.glow}|${e.ease}`;
    let to = at + by;
    while (LADDER[to] && LADDER[to + by] && looks(LADDER[to]) === looks(LADDER[at])) to += by;
    return LADDER[to] && looks(LADDER[to]) !== looks(LADDER[at]) ? to : at;
  }
  /** Computers: step down the ladder of effects while the frame rate sags, and back up if there's plenty in hand. */
  private adaptEffort(fps: number, dt: number) {
    const go = (to: number) => {
      this.setEffort(to);
      this.slowFor = this.fastFor = 0;
    };
    const keep = () => {
      try {
        // start there next time, rather than stuttering down to it again
        localStorage.setItem('downhillbam.effort', String(this.rung));
      } catch {}
    };
    const try_ = this.trial;
    if (try_) {
      // (the first bit after a change is no guide)
      if ((try_.t += dt) > 0.8) try_.sum += fps, try_.n++;
      if (try_.t < 3) return;
      this.trial = null;
      if (try_.sum / try_.n < try_.was * 1.05 && try_.was > 20) {
        // no better: it isn't the picture that's holding things up, so there's no sense in spoiling it
        go(try_.from);
        this.rest = 20 * 2 ** this.duds;
        this.duds = Math.min(4, this.duds + 1);
      } else {
        this.duds = 0;
        keep();
      }
      return;
    }
    this.rest -= dt;
    if (fps < 52) {
      this.sag = this.slowFor ? this.sag * 0.6 + fps * 0.4 : fps;
      this.slowFor += dt * (fps < 28 ? 2 : fps < 45 ? 1 : 0.6);
      this.fastFor = 0;
    } else if (fps > 57) {
      this.fastFor += dt;
      this.slowFor = 0;
    } else this.slowFor = this.fastFor = 0;
    if (this.slowFor > 2 && this.rest <= 0) {
      const from = this.rung;
      let to = this.rungFrom(from, 1);
      if (this.duds) to = this.rungFrom(to, 1);
      if (to === from) return;
      this.slips = Math.min(5, this.slips + 1);
      this.trial = { was: this.sag, from, t: 0, n: 0, sum: 0 };
      go(to);
    } else if (this.fastFor > 12 * 2 ** this.slips) {
      // a step up that didn't hold is waited on longer each time
      const to = this.rungFrom(this.rung, -1);
      go(to);
      keep();
    }
  }

  /** Pick up at the effort this machine settled on last time. */
  private recallEffort() {
    if (!this.post || location.search.includes('debug')) return;
    try {
      const r = Math.floor(+(localStorage.getItem('downhillbam.effort') ?? 0));
      if (r > 0 && r < LADDER.length) {
        this.rung = r;
        this.post.effort = LADDER[r];
        this.pixelRatio = Math.min(QUALITY.pixelRatio, LADDER[r].scale);
        this.renderer.setPixelRatio(this.pixelRatio);
      }
    } catch {}
  }

  setEffort(rung: number) {
    this.rung = rung;
    this.post!.effort = LADDER[rung];
    this.pixelRatio = Math.min(QUALITY.pixelRatio, LADDER[rung].scale);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.resize();
  }

  private toScreen(p: THREE.Vector3) {
    const v = p.clone().project(this.camera);
    if (v.z > 1) return null;
    return { x: (v.x * 0.5 + 0.5) * window.innerWidth, y: (-v.y * 0.5 + 0.5) * window.innerHeight };
  }

  private draw() {
    this.renderer.info.reset();
    if (this.post) this.post.render(this.scene, this.camera);
    else this.renderer.render(this.scene, this.camera);
  }

  // ------------------------------------------------------------------ loop
  update(dtReal: number) {
    if (this.paused) {
      this.input.endFrame();
      if (this.redraw) this.draw();
      this.redraw = false;
      return;
    }
    const dt = Math.max(0, Math.min(0.05, dtReal));
    this.stateT += dt;
    const input = this.input;
    input.update(dt);
    this.mobile.setPlaying(this.state === 'aim' || this.state === 'run');
    const t = G.trolley;

    // time scale for freeze-frames and slow-mo
    if (this.freezeT > 0) {
      this.freezeT -= dt;
      this.timeScale = 0;
    } else if (this.slowT > 0) {
      this.slowT -= dt;
      this.timeScale = this.slowT < 0.3 ? 0.3 + (0.3 - this.slowT) / 0.3 * 0.7 : 0.3;
    } else this.timeScale = 1;
    const sdt = dt * this.timeScale;

    switch (this.state) {
      case 'title':
        if ($('kit').classList.contains('show')) this.kitCam(dt);
        else this.attract(dt);
        break;
      case 'tour':
        if (input.action()) this.enterAim();
        else if (this.stateT > (this.tourIdx === 0 ? 3.2 : 3.9)) this.nextTourStop();
        break;
      case 'aim': {
        if (this.swing.phase === 'idle') {
          this.aimOffset = Math.max(-0.32, Math.min(0.32, this.aimOffset + input.steer * dt * 0.6));
        }
        t.aim(START_S, 0, this.aimOffset);
        this.boot.aim(this.aimOffset);
        const p = t.position;
        this.arrow.position.copy(p).add(new THREE.Vector3(0, -0.28, 0));
        this.arrow.rotation.set(-Math.PI / 2, theta(START_S) - this.aimOffset, 0);
        this.arrow.rotateZ(Math.PI); // shape points +Y; flip to face downhill
        const wasIdle = this.swing.phase === 'idle';
        const done = this.swing.update(dt, input.action());
        if (wasIdle && this.swing.phase === 'up') {
          // swing the camera 90° round to watch the boot from the side
          this.sideView = true;
          this.input.tilt.calibrate();
          this.arrow.visible = false;
          $('aimhint').style.display = 'none';
          this.rig.frameTo(this.sideFrame(), 0.55, { from: CameraRig.behind(p, this.launchDir()) });
          this.swing.show(true);
          this.sfx.whoosh();
        }
        // the boot follows the meter (eased, so it doesn't snap from the cocked rest)
        const want = this.swing.phase === 'idle' ? BOOT_REST + Math.sin(this.stateT * 2.2) * 0.04 : angleOf(this.swing.pos);
        this.bootA += (want - this.bootA) * (1 - Math.exp(-dt * (this.swing.phase === 'idle' ? 6 : 22)));
        this.boot.setAngle(this.bootA);
        if (done) this.launch();
        break;
      }
      case 'run': {
        this.runT += sdt;
        if (this.swingBackT > 0) {
          this.swingBackT -= dt;
          if (this.swingBackT <= 0) {
            const f = this.launchDir();
            this.rig.frameTo(CameraRig.trailing(t.position, f, t.velocity), 0.9, { follow: true, then: 'chase' });
          }
        }
        // the boot follows through, then sags back
        this.bootT += sdt;
        const bt = this.bootT;
        this.boot.setAngle(bt < 0.25 ? -0.75 * (bt / 0.25) : -0.75 + Math.min(1, (bt - 0.25) / 1.6) * (0.75 + BOOT_REST));
        if (input.pressed('Space', 'KeyW', 'ArrowUp')) t.hop();
        const sp = t.speed;
        if (this.runT > 2.5 && sp < 0.7) this.stopT += dt;
        else this.stopT = 0;
        if (!this.finished && t.roadS > FINISH_S && !t.splashed) {
          this.finished = true;
          G.scoring.award('FINISHED!', 1000, t.position.add(new THREE.Vector3(0, 2, 0)), true, 'finish');
          if (this.tier < 4) {
            this.commentary.say(this.tier === 1 ? 'finish' : this.tier === 2 ? 'finish_gm' : 'finish_ps', true);
            this.sfx.cheer(3);
            this.festive?.celebrate(t.position.addScaledVector(Road.forward(Math.min(t.roadS, FINISH_S)), 135));
          }
        }
        if (Road.SEA_Y > -500 && !t.splashed && t.position.y < Road.SEA_Y + 0.4) this.splashdown();
        if (t.splashed) {
          this.splashT += dt;
          if (this.splashT > 1.6 && this.splashT - dt <= 1.6) this.commentary.say('sinking', true);
        }
        if (this.finished) this.finishT += dt;
        const limit = this.tier >= 2 ? 330 : 150;
        const stopLimit = t.ejected ? (t.runner || t.ragdoll ? 12 : 2.5) : 4;
        if (
          this.stopT > stopLimit ||
          t.position.y < -15 ||
          this.runT > limit ||
          this.splashT > 3.6 ||
          (this.finished && this.tier < 4 && (this.finishT > 5 || sp < 1))
        )
          this.endRun();
        break;
      }
      case 'ending':
        if (this.stateT > 2.2) this.showResults();
        break;
      case 'results':
        break;
    }
    if (this.spec.cockpit && input.pressed('KeyC') && (this.state === 'run' || this.state === 'aim')) {
      this.cabView = !this.cabView;
      try {
        localStorage.setItem('downhillbam.cabview', this.cabView ? '1' : '0');
      } catch {}
    }
    if (input.pressed('KeyR') && !this.panel && (this.state === 'run' || this.state === 'ending' || this.state === 'results' || this.state === 'aim')) this.move(() => this.restart(true));

    // physics
    const steer = this.state === 'run' ? input.steer : 0;
    const control = this.state === 'run';
    this.acc += dt;
    let n = 0;
    while (this.acc >= STEP && n < 4) {
      this.acc -= STEP;
      n++;
      const h = STEP * this.timeScale;
      if (h <= 0) continue;
      t.preStep(h, steer, control);
      G.physics.step(h);
      t.postStep(h);
      G.time += h;
    }
    if (this.acc > STEP * 4) this.acc = 0;

    const tp = t.position, tv = t.velocity;
    G.destruction.update(tp);
    G.crowd.update(sdt, tp, tv);
    for (const u of G.updaters) u(sdt);
    G.fx.update(sdt);
    G.scoring.update();
    G.destruction.sync();
    G.crowd.sync(sdt);
    t.sync(sdt);

    if (this.state === 'run' || this.state === 'aim') {
      const e = this.spec.engine;
      let eng = e ? (t.splashed ? 'ENGINE: FLOODED' : t.engineOn ? (t.ejected ? 'ENGINE: CUT OUT' : 'ENGINE: ON') : this.tier === 1 ? 'ENGINE: OFF, IT\'S ALL DOWNHILL' : 'ENGINE: STARTS AT THE GRASSMARKET') : '';
      if (t.boostT > 0 && !t.ejected) eng = `SKOOSH BOOST ${t.boostT.toFixed(1)}s` + (eng ? '\n' + eng : '');
      if (this.spec.cockpit && !PLATFORM.mobile) eng += (eng ? '\n' : '') + (this.cabView ? 'C: CHASE CAM' : 'C: CAB VIEW');
      this.hud.setRun(t.speed, t.hops, t.hopCharge, t.ejected, t.roadS, START_S, FINISH_S, !!t.runner, eng);
      this.mobile.setHop(t.hops > 0 && !t.ejected);
      this.sfx.rolling(t.splashed ? 0 : t.speed, t.grounded);
      this.sfx.engineHum(this.state === 'run' && t.engineOn && !t.ejected && !t.splashed, t.speed, e?.sound ?? 1);
    } else this.sfx.rolling(0, false);

    // the cab view takes over from the chase camera once it's settled in behind, and hands back if
    // Hamish leaves the cab or the lorry leaves the road
    const inCab = !!this.spec.cockpit && this.cabView && this.state === 'run' && !t.ejected && !t.splashed && (this.rig.mode === 'chase' || this.rig.mode === 'cockpit');
    if (inCab) this.rig.cockpit(t.cabView(new THREE.Vector3()), t.forwardDir, t.upDir, dt);
    else if (this.rig.mode === 'cockpit') this.rig.chaseFrom(t.forwardDir);
    // don't look out through the back of his own head
    if (t.rider) t.rider.group.visible = this.rig.mode !== 'cockpit';
    document.body.classList.toggle('cab', !!this.spec.cockpit && this.state === 'run');
    if (this.splashAt && (this.state === 'run' || this.state === 'ending')) this.rig.update(dt, this.splashAt, new THREE.Vector3(), t.forwardDir);
    else this.rig.update(dt, tp, tv, t.forwardDir);
    if (this.state === 'aim' && this.sideView) {
      const hip = this.toScreen(this.boot.hip);
      this.swing.draw((pos) => this.toScreen(this.boot.pointAt(angleOf(pos), ARC_R)), hip);
    }
    // keep the sun's shadow box around what we're looking at
    const focus = this.state === 'tour' || this.state === 'title' ? this.rig.look : tp;
    this.aimSun(focus);

    if (this.state === 'run' || this.state === 'ending') this.trackKit(dt);
    this.hud.update(dt);
    this.commentary.update(dt);
    this.input.endFrame();

    this.cull();
    G.contacts.update(this.camera.position);
    this.sky.update(dt);
    breathe(dt);
    this.forest?.update(this.camera.position);
    this.festive?.update(dt, sdt, this.camera, this.renderer.domElement.height);
    if (!this.lod) this.sortOut();
    if (this.state !== 'run' && this.state !== 'ending') this.warm.step();
    for (const d of G.destruction.debris) if (!d.mesh.userData.lod) this.lod!.bit(d.mesh as THREE.Mesh);
    Lod.place(this.scene, this.camera);
    for (const l of [this.lod!, this.kept!.trim]) l.update(this.camera, this.renderer.domElement.height, this.post?.effort.ease ?? 1.4, this.shadesAt);
    if (!this.skipRender) this.draw();

    this.frames++;
    this.fpsT += dtReal;
    if (this.fpsT > 0.5) {
      this.adaptResolution(this.frames / this.fpsT, this.fpsT);
      this.hud.fps.textContent = `${Math.round(this.frames / this.fpsT)} fps · ${this.renderer.info.render.calls} draws · ${G.destruction.debris.length} debris`;
      this.frames = 0;
      this.fpsT = 0;
    }
  }
}
