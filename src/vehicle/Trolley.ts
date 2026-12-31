import * as THREE from 'three';
import { RAPIER, Entity, STEP } from '../core/Physics';
import { G } from '../ctx';
import * as Road from '../world/Road';
import { theta, toWorld, toRoad, forward, right, edgeL, edgeR } from '../world/Road';
import { buildSeatedRider, Ragdoll, Runner, SeatedRider, seatKilt } from './Rider';
import { VEHICLES, VehicleId, VehicleParts, VehicleSpec } from './Vehicles';
import { grasp, Rig } from '../art/Humanoid';
import { LOOK } from '../game/Cosmetics';
import { color } from '../art/Materials';
import { bird } from '../props/Crowd';
import { XMAS } from '../season/Season';
import { dry } from '../season/Winter';
import { lightPool, lightUp } from '../season/Bling';

export const HOP_RECHARGE = 5;

export class Trolley implements Entity {
  kind = 'trolley';
  mass = 120;
  spec: VehicleSpec;
  parts!: VehicleParts;
  engineOn = false;
  /** Seconds of SKOOSH boost left. */
  boostT = 0;
  private fizzT = 0;
  /** Seconds until a used hop comes back (0 = not recharging). */
  hopCharge = 0;
  splashed = false;
  private smokeT = 0;
  private spinA = 0;
  body: RAPIER.RigidBody;
  vc: RAPIER.DynamicRayCastVehicleController;
  mesh = new THREE.Group();
  wheels: THREE.Object3D[] = [];
  springs: THREE.Object3D[] = [];
  rider!: SeatedRider;
  /** The polis light, if it's bolted on: the bar and its two lamps. */
  private siren: { group: THREE.Group; lamps: THREE.MeshStandardMaterial[] } | null = null;
  private gull: THREE.Object3D | null = null;
  /** The bare vehicle's size (vehicle space), for bolting things on. */
  private bounds: THREE.Box3;
  ragdoll: Ragdoll | null = null;
  runner: Runner | null = null;
  private getUpAt = 0;
  private ejectedAt = 0;
  private boardedAt = -10;
  private underShape: RAPIER.Cuboid;
  riderCol: RAPIER.Collider;
  ballastCol: RAPIER.Collider;

  ejected = false;
  /** How many times he's been thrown out this run. */
  ejectCount = 0;
  launched = false;
  steer = 0;
  hops = 1;
  grounded = true;
  airTime = 0;
  maxAir = 0;
  minVy = 0;
  topSpeed = 0;
  lastGrounded = 0;
  flippedTime = 0;
  private prevVel = new THREE.Vector3();
  private prevAng = new THREE.Vector3();
  private wobbleT = Math.random() * 10;
  private lastHitShake = 0;
  /** Getting unstuck: how long it's been stopped, how long it still has to back off for, and tries so far. */
  private stuckT = 0;
  private backT = 0;
  private tries = 0;
  /** The heading it's to set off on afterwards (0 = down the road, + = right of that), and for how long. */
  private swing = 0;
  private swingT = 0;

  constructor(private scene: THREE.Scene, s: number, u: number, vehicle: VehicleId = 'trolley') {
    const spec = (this.spec = VEHICLES[vehicle]);
    this.underShape = new RAPIER.Cuboid(...spec.under);
    const world = G.physics.world;
    const p = toWorld(s, u, 0.45);
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), theta(s) - Math.PI / 2);
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(p.x, p.y, p.z)
        .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
        .setCcdEnabled(true)
        .setLinearDamping(0.03)
        .setAngularDamping(0.5),
    );
    const ev = RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS;
    const add = (d: RAPIER.ColliderDesc) => {
      const c = world.createCollider(d.setActiveEvents(ev).setContactForceEventThreshold(1500), this.body);
      G.physics.register(c, this);
      return c;
    };
    const [bx, by, bz, byc, bd] = spec.body;
    add(RAPIER.ColliderDesc.cuboid(bx, by, bz).setTranslation(0, byc, 0).setDensity(bd).setFriction(0.4).setRestitution(0.2));
    const [dx, dy, dz, dyc, dd] = spec.deck;
    add(RAPIER.ColliderDesc.cuboid(dx, dy, dz).setTranslation(0, dyc, 0).setDensity(dd).setFriction(0.3));
    const [lx, ly, lz, lyc, ld] = spec.ballast;
    this.ballastCol = add(RAPIER.ColliderDesc.cuboid(lx, ly, lz).setTranslation(0, lyc, 0).setDensity(ld));
    this.riderCol = add(this.riderDesc());
    this.mass = this.body.mass() || 120;

    this.vc = world.createVehicleController(this.body);
    spec.wheels.forEach(([x, z], i) => {
      // soft, long-travel springs: it bobs over the cobbles and bounces on landings
      this.vc.addWheel({ x, y: spec.wheelY, z }, { x: 0, y: -1, z: 0 }, { x: 0, y: 0, z: 1 }, spec.suspRest, spec.wheelR);
      this.vc.setWheelSuspensionStiffness(i, spec.stiffness);
      this.vc.setWheelSuspensionCompression(i, 2.2);
      this.vc.setWheelSuspensionRelaxation(i, 1.7);
      this.vc.setWheelMaxSuspensionTravel(i, spec.travel);
      // the default cap on spring force bottoms out anything heavier than a golf buggy
      this.vc.setWheelMaxSuspensionForce(i, Math.max(6000, this.mass * 9.81 * 3));
      this.vc.setWheelFrictionSlip(i, 1.6);
      this.vc.setWheelSideFrictionStiffness(i, 0.9);
    });

    // (snow doesn't lie on something doing thirty miles an hour)
    this.parts = dry(() => spec.build(this.mesh));
    this.wheels = this.parts.wheels;
    this.springs = this.parts.springs;
    this.mesh.traverse((o: any) => o.isMesh && (o.castShadow = true));
    this.bounds = new THREE.Box3().setFromObject(this.mesh);
    if (XMAS) lightUp(this.mesh, spec.id);
    this.dress();
    scene.add(this.mesh);
    G.contacts?.add(this.mesh, this.spec.under[0], this.spec.under[2], this.spec.suspRest + this.spec.wheelR - this.spec.wheelY - 0.03, 0.62);
    this.sync(0);
  }

  /** Put Hamish in the seat in whatever he's wearing, and fit any bolt-ons. Safe to call again. */
  dress() {
    const spec = this.spec;
    if (this.rider) {
      this.mesh.remove(this.rider.group);
      this.rider.rig.body.skeleton.dispose();
      this.rider.rig.body.geometry.dispose();
    }
    this.rider = buildSeatedRider(spec.flat ? 1 : 3.2);
    this.rider.group.position.set(spec.seat[0], spec.seat[1], spec.seatZ ?? 0);
    this.rider.rig.pelvis.rotation.z = spec.seat[2];
    // leaning forward to reach the bars is done from the hips: the legs stay put
    for (const h of [this.rider.rig.hipL, this.rider.rig.hipR]) h.rotation.z += Math.max(0, 0.12 - spec.seat[2]);
    if (!this.ejected) this.mesh.add(this.rider.group);
    if (this.siren) {
      this.mesh.remove(this.siren.group);
      this.siren = null;
    }
    if (this.gull) {
      this.mesh.remove(this.gull);
      this.gull = null;
    }
    if (LOOK.vehicle === 'gull') {
      // perched on the back rail, facing the way he's going, twice life size so it reads
      const g = new THREE.Group();
      const b = bird(true);
      b.scale.setScalar(2.2);
      b.position.y = 0.22;
      g.add(b);
      g.position.set(this.bounds.min.x + 0.12, this.bounds.max.y, 0.18);
      g.traverse((o: any) => o.isMesh && (o.castShadow = true));
      this.mesh.add(g);
      this.gull = g;
    }
    if (LOOK.vehicle === 'siren') {
      // a light bar on a pole at the back, clear of his head
      const b = this.bounds;
      const g = new THREE.Group();
      const steel = color(0x2a2c30, 0.5, 0.6);
      const top = Math.max(b.max.y, spec.seat[1] + 0.9) + 0.25;
      const base = Math.min(b.max.y, spec.seat[1]) - 0.1;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, top - base, 8), steel);
      pole.position.y = (top + base) / 2;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.5), steel);
      bar.position.y = top;
      g.add(pole, bar);
      const lamps = [-1, 1].map((z) => {
        const m = new THREE.MeshStandardMaterial({ color: 0x1b4fff, emissive: 0x1b4fff, emissiveIntensity: 0.2, roughness: 0.2 });
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), m);
        lamp.position.set(0, top + 0.025, z * 0.15);
        g.add(lamp);
        return m;
      });
      g.position.x = b.min.x + 0.1;
      g.traverse((o: any) => o.isMesh && (o.castShadow = true));
      this.mesh.add(g);
      this.siren = { group: g, lamps };
    }
  }

  private riderDesc() {
    const [x, y] = this.spec.riderCol;
    return RAPIER.ColliderDesc.capsule(0.22, 0.24).setTranslation(x, y, 0).setDensity(150).setFriction(0.5)
      .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(1500);
  }

  onForce(force: number, other: Entity | undefined) {
    const load = force / this.mass;
    if (load > 60 && G.time - this.lastHitShake > 0.15) {
      this.lastHitShake = G.time;
      G.shake(Math.min(1, load / 500));
    }
    // smashing through breakable things shouldn't throw Hamish out; walls and landmarks will
    const o: any = (other as any)?.opts;
    const breakable = other?.kind === 'part' && o && ((o.release !== undefined && o.release < 1000) || o.fracture || o.dynamic);
    const limit = (breakable || other?.kind === 'tourist' || other?.kind === 'debris' ? 1400 : 490) * this.spec.grip;
    if (!this.ejected && this.launched && load > limit) this.eject('crash');
  }

  get position() {
    const t = this.body.translation();
    return new THREE.Vector3(t.x, t.y, t.z);
  }

  get velocity() {
    const v = this.body.linvel();
    return new THREE.Vector3(v.x, v.y, v.z);
  }

  get speed() {
    return this.velocity.length();
  }

  get forwardDir() {
    const r = this.body.rotation();
    return new THREE.Vector3(1, 0, 0).applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w));
  }

  /** Where Hamish's eyes are, and which way the cab faces: for the first-person view. */
  cabView(eye: THREE.Vector3) {
    const head = this.rider.rig.head;
    head.updateWorldMatrix(true, false);
    return head.getWorldPosition(eye).addScaledVector(this.forwardDir, 0.1).addScaledVector(this.upDir, 0.02);
  }

  get upDir() {
    const r = this.body.rotation();
    return new THREE.Vector3(0, 1, 0).applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w));
  }

  get roadS() {
    const t = this.body.translation();
    return toRoad(t.x, t.z).s;
  }

  /** Point the trolley along the street with an aim offset (radians, + = right). */
  aim(s: number, u: number, offset: number) {
    const p = toWorld(s, u, 0.32);
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), theta(s) - Math.PI / 2 - offset);
    this.body.setTranslation({ x: p.x, y: p.y, z: p.z }, true);
    this.body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }

  launch(speed: number, wobble: number) {
    this.launched = true;
    const f = this.forwardDir;
    f.y = 0;
    f.normalize().multiplyScalar(speed);
    this.body.setLinvel({ x: f.x, y: 0.6, z: f.z }, true);
    this.body.setAngvel({ x: 0, y: wobble, z: 0 }, true);
  }

  hop() {
    if (this.ejected || this.hops <= 0) return false;
    // stuck in a hole (beached on rubble, wheels in the air)? you can still hop out
    const stuck = this.speed < 1.5;
    if (G.time - this.lastGrounded > 0.25 && !stuck) return false;
    this.hops--;
    if (this.hops <= 0 && this.hopCharge <= 0) this.hopCharge = HOP_RECHARGE;
    // a shove the way it's facing as well as up: a bit at speed, a lot when nearly stopped
    const f = this.forwardDir.setY(0);
    if (f.lengthSq() < 0.01 || this.backT > 0 || this.noseToWall()) f.copy(forward(this.roadS)); // (not further into the wall)
    f.normalize();
    const fwd = this.mass * (2.0 + (stuck ? 3.0 : this.speed < 4 ? 1.5 : 0));
    this.body.applyImpulse({ x: f.x * fwd, y: this.mass * 6.2 * this.spec.hop, z: f.z * fwd }, true);
    this.body.applyTorqueImpulse({ x: 0, y: 0, z: 0 }, true);
    G.sfx.boing();
    return true;
  }

  /** Nose up against the building line? */
  private noseToWall() {
    const { s, u } = toRoad(this.position.x, this.position.z);
    if (s <= Road.WALL_S0 || s >= Road.WALL_S1 - 2) return false;
    const into = this.forwardDir.dot(right(s)); // + = facing the right-hand wall
    const gap = into > 0 ? edgeR(s) - u : u + edgeL(s);
    return Math.abs(into) > 0.5 && gap < this.spec.body[0] * Math.abs(into) + this.spec.body[2] * 0.5 + 0.35;
  }

  /**
   * Stopped with its nose to a wall, or with the engine running and going nowhere? Left alone the engine
   * just holds it there, so back off and swing round: down the road from a wall, or round whatever else
   * it's up against (the way the player's steering, or towards the middle of the road). True while backing.
   */
  private unstick(h: number, control: boolean, speed: number, steerInput: number, off: number) {
    if (speed > 5) this.tries = 0;
    this.swingT = Math.max(0, this.swingT - h);
    if (this.swingT <= 0) this.swing = 0;
    if (!control || !this.launched || this.ejected || this.splashed || this.roadS > Road.WALL_S1 - 2) {
      this.backT = this.stuckT = this.swingT = this.swing = 0;
      return false;
    }
    if (this.backT > 0) {
      this.backT -= h;
      if (this.swing === 0 && Math.abs(off) < 0.4) this.backT = 0;
      return this.backT > 0;
    }
    const wall = this.grounded && speed < 1.2 && this.noseToWall();
    this.stuckT = wall || (this.engineOn && this.grounded && speed < 0.6) ? this.stuckT + h : 0;
    if (this.stuckT > (wall ? 0.3 : 0.6)) {
      this.stuckT = 0;
      this.tries++;
      this.backT = wall ? 2.4 : 0.6 + 0.5 * Math.min(4, this.tries);
      if (!wall) {
        const { u } = toRoad(this.position.x, this.position.z);
        const way = steerInput !== 0 ? Math.sign(steerInput) : (u > 0 ? -1 : 1) * (this.tries % 3 === 0 ? -1 : 1);
        this.swing = way * 0.5;
        this.swingT = this.backT + 1.2;
      }
    }
    return false;
  }

  /** A can of SKOOSH: a few seconds of shove, engine or no engine. */
  boost(secs: number) {
    this.boostT = Math.max(this.boostT, secs);
  }

  /** Called when the trolley breaks something: keep most of the speed so it ploughs through. */
  smashThrough(retain: number) {
    const cur = this.body.linvel();
    const curSpeed = Math.hypot(cur.x, cur.y, cur.z);
    const prevSpeed = this.prevVel.length();
    if (curSpeed < prevSpeed * retain) {
      const v = this.prevVel.clone().multiplyScalar(retain);
      this.body.setLinvel({ x: v.x, y: Math.max(v.y, cur.y), z: v.z }, true);
      const a = this.prevAng.clone().multiplyScalar(0.6);
      this.body.setAngvel({ x: a.x, y: a.y, z: a.z }, true);
    }
  }

  eject(reason: string) {
    if (this.ejected || G.time - this.boardedAt < 1.2) return;
    this.ejected = true;
    this.ejectCount++;
    this.ejectedAt = G.time;
    this.getUpAt = G.time + 1.6;
    this.ragdoll?.dispose();
    this.mesh.remove(this.rider.group);
    this.mesh.updateMatrixWorld(true);
    const v = this.velocity;
    this.ragdoll = new Ragdoll(this.scene, this.mesh.matrixWorld.clone(), v.multiplyScalar(1.05));
    G.physics.unregister(this.riderCol);
    G.physics.world.removeCollider(this.riderCol, true);
    this.ballastCol.setDensity(80);
    G.sfx.oof();
    G.sfx.boing();
    G.scoring.award('EJECTED!', 750, this.position.add(new THREE.Vector3(0, 1.5, 0)), true, 'eject');
    G.commentary.say(reason === 'flip' ? 'flip' : 'eject', true);
    G.bigMoment(1);
  }

  /** Hamish has caught up: right the trolley if needed and climb back in. */
  private board() {
    if (!this.ejected) return;
    if (this.upDir.y < 0.6) {
      const f = this.forwardDir.setY(0);
      const yaw = f.lengthSq() > 0.01 ? Math.atan2(-f.z, f.x) : theta(this.roadS) - Math.PI / 2;
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      const t = this.body.translation();
      this.body.setTranslation({ x: t.x, y: t.y + 0.4, z: t.z }, true);
      this.body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
      this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    }
    this.runner?.dispose();
    this.runner = null;
    this.ragdoll?.dispose();
    this.ragdoll = null;
    this.mesh.add(this.rider.group);
    this.riderCol = G.physics.world.createCollider(this.riderDesc(), this.body);
    G.physics.register(this.riderCol, this);
    this.ballastCol.setDensity(this.spec.ballast[4]);
    this.ejected = false;
    this.flippedTime = 0;
    this.boardedAt = G.time;
    G.sfx.boing();
    G.scoring.award('BACK IN!', 300, this.position.add(new THREE.Vector3(0, 1.5, 0)), true, 'reboard');
    G.commentary.say('reboard', true);
  }

  /** After an ejection: tumble, get up, run after the trolley, hop back in. */
  private updateHamish(h: number) {
    if (!this.ejected) return;
    const tp = this.position;
    if (this.ragdoll && !this.runner) {
      const settled = this.ragdoll.speed < 2.5 || G.time > this.getUpAt + 2;
      if (G.time > this.getUpAt && settled) {
        const start = this.ragdoll.position;
        this.ragdoll.dispose();
        this.ragdoll = null;
        this.runner = new Runner(this.scene, start);
        G.commentary.say('chase', true);
      }
    }
    if (this.runner) {
      const dist = this.runner.update(h, tp);
      if (dist < 1.3 && this.speed < 5) this.board();
    }
  }

  /** Run before each physics step. */
  preStep(h: number, steerInput: number, control: boolean) {
    const v = this.body.linvel(), a = this.body.angvel();
    this.prevVel.set(v.x, v.y, v.z);
    this.prevAng.set(a.x, a.y, a.z);
    const speed = this.prevVel.length();

    const authority = control && !this.ejected ? 1 : 0;
    const maxSteer = 0.36 / (1 + speed / 10);
    const target = steerInput * maxSteer * authority;
    this.steer += (target - this.steer) * Math.min(1, h * 8);
    this.wobbleT += h;
    // one caster always has a mind of its own, and on the shopping trolley it favours the left.
    // Nothing else does: at engine speeds even this much is a steady pull into the kerb.
    const pull = this.spec.id === 'trolley' ? 0.003 : 0;
    const shimmy = this.launched ? Math.sin(this.wobbleT * 17) * 0.035 * Math.min(1, speed / 6) + pull : 0;
    const nose = this.forwardDir.setY(0).normalize();
    const off = Math.atan2(nose.dot(right(this.roadS)), nose.dot(forward(this.roadS))) - this.swing; // + = pointing right of where it wants to
    const backing = this.unstick(h, control, speed, steerInput, off);
    if (backing) this.steer = Math.max(-0.45, Math.min(0.45, off * 2)); // rolling backwards, so the wheels point the other way
    this.vc.setWheelSteering(0, -this.steer + shimmy);
    this.vc.setWheelSteering(1, -this.steer);
    for (let i = 0; i < this.spec.wheels.length; i++) this.vc.setWheelBrake(i, this.launched ? 0 : 3);

    // gravity does the work, but give a stalled trolley a cheeky nudge downhill
    this.body.resetForces(true);
    this.body.resetTorques(true);
    // (also when beached on rubble with the wheels off the ground)
    const roadS = this.roadS;
    if (this.launched && (this.grounded || speed < 1.5) && speed < 12 && this.upDir.y > 0.3 && roadS < Road.ASSIST_END) {
      const f = forward(roadS);
      const push = speed < 1.5 ? 3.6 : speed < 4 ? 2.2 : 1.1;
      this.body.addForce({ x: f.x * this.mass * push, y: 0, z: f.z * this.mass * push }, true);
    }
    if (backing) {
      const f = this.forwardDir;
      const push = this.grounded && speed < 2.5 ? 8 : 0;
      this.body.addForce({ x: -f.x * this.mass * push, y: 0, z: -f.z * this.mass * push }, true);
      const turn = Math.max(-1, Math.min(1, off * 5));
      if (Math.abs(a.y) < 1.6) this.body.addTorque({ x: 0, y: turn * this.mass * 11 * this.spec.body[0], z: 0 }, true);
    } else {
      this.engine(roadS, speed);
      this.skoosh(h);
    }
    this.buoyancy();
    // nearly stopped? Hamish paddles with his feet: steer keys swivel the trolley on the spot
    if (control && !this.ejected && this.launched && !backing && speed < 2.5 && steerInput !== 0) {
      this.body.addTorque({ x: 0, y: -steerInput * this.mass * 2.2, z: 0 }, true);
      const f = this.forwardDir;
      this.body.addForce({ x: f.x * this.mass * 1.5, y: 0, z: f.z * this.mass * 1.5 }, true);
    }
    // the nose always wants to point down the hill
    if (this.launched && this.upDir.y > 0.5) {
      const steering = control && !this.ejected && !backing && steerInput !== 0;
      const slow = 1 + 1.5 * (1 - Math.min(1, speed / 5)); // casters swivel harder at walking pace
      // steering lets it wander off line, but steering back out of a slide mustn't be weaker than letting go
      const back = steerInput * off < 0 ? Math.min(1, Math.max(0, (Math.abs(off) - 0.5) / 0.4)) : 0;
      const k = (this.grounded ? 2.2 * slow : 0.8) * (steering ? 0.35 + 0.65 * back : 1);
      this.body.addTorque({ x: 0, y: this.mass * k * off, z: 0 }, true);
    }
    this.clearUnderneath();
    // a soft cushion near the building lines: the trolley is eased away before it scrapes the wall
    if (this.launched) {
      const p = this.body.translation();
      const { s, u } = toRoad(p.x, p.z);
      if (s > Road.WALL_S0 && s < Road.WALL_S1 - 2) {
        const R = right(s);
        const lat = v.x * R.x + v.z * R.z; // + = moving towards the right wall
        const zone = 1.3;
        const dR = edgeR(s) - u, dL = u + edgeL(s);
        let push = 0;
        if (dR < zone) push -= (1 - Math.max(0, dR) / zone) * (lat > 0 ? 10 : 4);
        if (dL < zone) push += (1 - Math.max(0, dL) / zone) * (lat < 0 ? 10 : 4);
        if (push) this.body.addForce({ x: R.x * this.mass * push, y: 0, z: R.z * this.mass * push }, true);
      }
    }
    // arcade "stay upright" assist: strong on the ground, gentle in the air, off once Hamish is gone
    if (this.launched) {
      const up = this.upDir;
      const k = this.ejected ? 0 : this.grounded ? 22 : 7;
      // on a climb "upright" means square to the road: hold it level there and the nose is pressed down,
      // the back wheels go light and it spins out at the first touch of steering
      const rise = this.grounded ? Math.max(0, (Road.baseH(roadS + 1.5) - Road.baseH(roadS - 1.5)) / 3) : 0;
      const level = forward(roadS).multiplyScalar(-rise).setY(1).normalize();
      const tq = new THREE.Vector3().crossVectors(up, level).multiplyScalar(this.mass * k);
      // only correct roll/pitch, leave yaw alone
      const av = this.body.angvel();
      const roll = new THREE.Vector3(av.x, 0, av.z).multiplyScalar(-this.mass * (this.ejected ? 0 : 1.2));
      this.body.addTorque({ x: tq.x + roll.x, y: 0, z: tq.z + roll.z }, true);
    }
    this.vc.updateVehicle(h);
  }

  /**
   * Motorised vehicles freewheel down the Royal Mile, then fire up at the Grassmarket for the climb
   * to Princes Street. The engine cuts out if Hamish falls off (dead man's handle).
   */
  private engine(roadS: number, speed: number) {
    const e = this.spec.engine;
    if (!e || !this.launched || this.splashed) return;
    if (!this.engineOn && roadS > Road.ENGINE_S) {
      this.engineOn = true;
      G.sfx.engineStart(e.start);
      G.commentary.say('engine_' + e.start, true);
      G.scoring.award('ENGINE ON!', 250, this.position.add(new THREE.Vector3(0, 1.8, 0)), true, 'engine');
    }
    if (!this.engineOn || this.ejected || !this.grounded || this.upDir.y < 0.5) return;
    const f = this.forwardDir.setY(0);
    if (f.lengthSq() < 0.01) return;
    f.normalize();
    const along = this.prevVel.dot(f);
    if (along >= e.top) return;
    // full shove from a standstill, easing off near top speed
    const k = Math.min(1, (e.top - along) / (e.top * 0.35));
    const a = e.accel * k + (along < 2 ? 1.5 : 0);
    this.body.addForce({ x: f.x * this.mass * a, y: 0, z: f.z * this.mass * a }, true);
  }

  /** The boost: a hard push the way it's facing, up to a (silly) top speed. */
  private skoosh(h: number) {
    if (this.boostT <= 0) return;
    this.boostT = Math.max(0, this.boostT - h);
    if (this.ejected || this.splashed || !this.grounded || this.upDir.y < 0.5) return;
    const f = this.forwardDir.setY(0);
    if (f.lengthSq() < 0.01) return;
    f.normalize();
    const along = this.prevVel.dot(f);
    if (along > 26) return; // about 58 mph
    const a = 8.5 * Math.min(1, this.boostT / 0.6 + 0.2);
    this.body.addForce({ x: f.x * this.mass * a, y: 0, z: f.z * this.mass * a }, true);
  }

  /** In the Forth: thick water drag, and down it goes. */
  private buoyancy() {
    if (Road.SEA_Y < -500) return;
    const t = this.body.translation();
    if (t.y > Road.SEA_Y) return;
    const v = this.body.linvel();
    // drag everything to a slow, stately sink
    this.body.addForce({ x: -v.x * this.mass * 2.5, y: this.mass * 7.5 - v.y * this.mass * 2.5, z: -v.z * this.mass * 2.5 }, true);
  }

  /** Shove anything wedged under the trolley at ground level out to the side. */
  private clearUnderneath() {
    if (!this.launched) return;
    const r = this.body.rotation();
    const q = new THREE.Quaternion(r.x, r.y, r.z, r.w);
    const c = new THREE.Vector3(0, -0.06, 0).applyQuaternion(q).add(this.position);
    const side = new THREE.Vector3(0, 0, 1).applyQuaternion(q).setY(0).normalize();
    const fwd = this.forwardDir.setY(0).normalize();
    // collect first: bodies can't be modified from inside the physics query callback
    const found: RAPIER.RigidBody[] = [];
    G.physics.world.intersectionsWithShape(c, r, this.underShape, (col) => {
      const b = col.parent();
      if (b && found.length < 12 && !found.includes(b)) found.push(b);
      return true;
    }, undefined, undefined, undefined, this.body);
    for (const b of found) {
      if (!b.isDynamic()) continue;
      const bp = b.translation();
      const rel = new THREE.Vector3(bp.x - c.x, 0, bp.z - c.z);
      let sgn = Math.sign(rel.dot(side));
      if (sgn === 0) sgn = Math.random() < 0.5 ? -1 : 1;
      const v = b.linvel();
      const lateral = v.x * side.x * sgn + v.z * side.z * sgn;
      if (lateral < 4) {
        const m = b.mass();
        const dv = 0.45;
        b.applyImpulse({ x: (side.x * sgn + fwd.x * 0.3) * m * dv, y: m * 0.05, z: (side.z * sgn + fwd.z * 0.3) * m * dv }, true);
      }
    }
  }

  /** Run after each physics step. */
  postStep(h: number) {
    this.updateHamish(h);
    if (this.hopCharge > 0) {
      this.hopCharge -= h;
      if (this.hopCharge <= 0) {
        this.hopCharge = 0;
        if (this.hops < 1) {
          this.hops = 1;
          G.sfx.coin(1.6);
        }
      }
    }
    if (!this.launched) {
      this.airTime = 0;
      this.minVy = 0;
    }
    let contact = false;
    for (let i = 0; i < this.spec.wheels.length; i++) if (this.vc.wheelIsInContact(i)) contact = true;
    const v = this.body.linvel();
    if (contact) {
      if (!this.grounded && this.airTime > 0.15) this.land();
      this.grounded = true;
      this.lastGrounded = G.time;
      this.airTime = 0;
      this.minVy = 0;
    } else {
      this.grounded = false;
      this.airTime += h;
      this.minVy = Math.min(this.minVy, v.y);
    }
    const sp = Math.hypot(v.x, v.y, v.z);
    if (this.launched) this.topSpeed = Math.max(this.topSpeed, sp);
    // upside down for a while? Hamish is leaving.
    if (this.launched && !this.ejected) {
      if (this.upDir.y < 0.25) this.flippedTime += h;
      else this.flippedTime = 0;
      if (this.flippedTime > 0.5) this.eject('flip');
    }
  }

  private land() {
    const air = this.airTime;
    if (air > 0.7 && !this.ejected) {
      G.scoring.award('KILT LIFT!', Math.round(air * 350), this.position.add(new THREE.Vector3(0, 2, 0)), true, 'air');
      G.commentary.say('airtime');
    }
    if (this.minVy < -8.5) {
      const p = this.position;
      G.terrain.crater(p.x, p.z, Math.min(2, 0.6 + (-this.minVy - 8.5) * 0.15), 0.18);
    }
    G.sfx.impact(Math.min(1, -this.minVy / 10), 'metal');
  }

  sync(dt: number) {
    const t = this.body.translation(), r = this.body.rotation();
    this.mesh.position.set(t.x, t.y, t.z);
    this.mesh.quaternion.set(r.x, r.y, r.z, r.w);
    if (XMAS) lightPool(this.mesh, this.scene);
    const sp = this.spec;
    for (let i = 0; i < sp.wheels.length; i++) {
      const w = this.wheels[i];
      const len = this.vc.wheelSuspensionLength(i) ?? sp.suspRest;
      w.position.set(sp.wheels[i][0], sp.wheelY - len, sp.wheels[i][1]);
      const top = this.springs[i].position.y;
      this.springs[i].scale.y = Math.max(0.02, top - (sp.wheelY - len) - 0.03);
      // casters swivel to follow travel; front ones also follow steering
      w.rotation.y = i < 2 ? -(this.vc.wheelSteering(i) ?? 0) : 0;
      const spin = w.getObjectByName('spin')!;
      spin.rotation.z = -(this.vc.wheelRotation(i) ?? 0);
    }
    if (this.gull) {
      // hanging on, having a look about
      this.gull.rotation.y = Math.sin(G.time * 1.3) * 0.5;
      this.gull.rotation.z = Math.sin(G.time * 9) * 0.04 * Math.min(1, this.speed / 8);
    }
    if (this.siren) {
      // flashing away, in complete silence
      const on = Math.floor(G.time * 4) % 2 === 0;
      this.siren.lamps[0].emissiveIntensity = on ? 3 : 0.2;
      this.siren.lamps[1].emissiveIntensity = on ? 0.2 : 3;
    }
    if (this.parts.spinner && this.engineOn) {
      this.spinA += dt * (this.ejected ? 8 : 40);
      this.parts.spinner.rotation.x = this.spinA;
    }
    // orange fizz streaming off the back while boosting
    if (this.boostT > 0 && !this.ejected) {
      this.fizzT -= dt;
      if (this.fizzT <= 0) {
        this.fizzT = 0.05;
        const back = this.forwardDir.multiplyScalar(-0.8).add(this.position).add(new THREE.Vector3(0, 0.5, 0));
        G.fx.dust(back, 0.35, Math.random() < 0.5 ? 0x9b59d0 : 0xffd400, 2);
      }
    }
    if (this.parts.exhaust && this.engineOn && !this.ejected && this.launched) {
      this.smokeT -= dt;
      if (this.smokeT <= 0) {
        this.smokeT = 0.12;
        this.mesh.updateMatrixWorld(true);
        const p = new THREE.Vector3().setFromMatrixPosition(this.parts.exhaust.matrixWorld);
        G.fx.dust(p, 0.3, 0x8d9096, 1);
      }
    }
    if (!this.ejected) {
      const sp = this.speed;
      const tt = G.time;
      const flail = Math.min(1, sp / 12);
      const rig = this.rider.rig;
      // leaning into the bends and looking where he's going
      const lat = Math.max(-1, Math.min(1, this.steer * Math.min(1, sp / 5) * 2.4));
      this.lean += (lat - this.lean) * Math.min(1, dt * 5);
      rig.chest.rotation.set(this.lean * 0.2, -this.lean * 0.12, -0.06 * flail + Math.sin(tt * 6.3) * 0.02 * flail);
      rig.head.rotation.set(this.lean * -0.12, -this.lean * 0.5, -0.1 - flail * 0.15 + Math.sin(tt * 13) * 0.05 * flail);
      this.ride(rig, dt, flail, tt);
      const air = this.grounded ? 0 : Math.min(1, this.airTime * 2);
      seatKilt(rig, air, Math.sin(tt * 20) * 0.04 * flail);
      // legs kick in the air
      rig.kneeL.rotation.z = -1.25 + air * Math.sin(tt * 15) * 0.6;
      rig.kneeR.rotation.z = -1.25 + air * Math.cos(tt * 15) * 0.6;
      if (rig.hat) rig.hat.rotation.z = -flail * 0.3 + Math.sin(tt * 13) * 0.08 * flail;
    }
    this.ragdoll?.sync();
    this.runner?.sync();
  }

  private lean = 0;
  private grab: [number, number] = [1, 1];
  /**
   * What his arms are doing. In a trolley there's nothing to steer with, so once it's rolling they go
   * up like it's a rollercoaster; with handlebars or a wheel he hangs on, waving one arm when he's
   * going well and both when he leaves the ground.
   */
  private ride(rig: Rig, dt: number, flail: number, tt: number) {
    const bars = !!this.spec.engine && this.spec.id !== 'blower', up = !this.grounded && this.airTime > 0.18;
    const want = bars ? [up ? 0 : 1, up || (flail > 0.75 && Math.sin(tt * 0.7) > 0.1) ? 0 : 1] : [flail > 0.3 || up ? 0 : 1, flail > 0.3 || up ? 0 : 1];
    // where the seat has got to, so a grip on the vehicle can be found from his chest
    rig.root.updateMatrix();
    rig.pelvis.updateMatrix();
    rig.chest.updateMatrix();
    this.rider.group.updateMatrix();
    HOLD.multiplyMatrices(this.rider.group.matrix, rig.root.matrix).multiply(rig.pelvis.matrix).multiply(rig.chest.matrix).invert();
    for (const i of [0, 1] as const) {
      const g = (this.grab[i] += (want[i] - this.grab[i]) * Math.min(1, dt * 9)), left = i === 0, m = left ? 1 : -1;
      const sh = left ? rig.shoulderL : rig.shoulderR, el = left ? rig.elbowL : rig.elbowR;
      // up and out in a big daft V
      sh.rotation.set(m * (0.34 + Math.sin(tt * (9 - i) + i) * 0.22 * flail), 0, 2.62 + Math.sin(tt * 7 + i * 1.6) * 0.34 * flail);
      el.rotation.set(0, 0, 0.32 + Math.sin(tt * (11 - i)) * 0.28 * flail);
      if (g < 0.01) continue;
      WAVE.copy(sh.quaternion);
      BEND.copy(el.quaternion);
      at.set(...this.spec.hold[i]).applyMatrix4(HOLD);
      grasp(rig, left, [at.x, at.y, at.z], this.spec.flat ? [-0.3, -0.45, m] : [-0.4, -0.8, m * 0.8], m * (this.spec.over ?? 0.35), this.spec.flat ? 0.024 : 0.033);
      const k = g * g * (3 - 2 * g);
      sh.quaternion.slerpQuaternions(WAVE, sh.quaternion.clone(), k);
      el.quaternion.slerpQuaternions(BEND, el.quaternion.clone(), k);
    }
  }

  get focus() {
    return this.position;
  }
}

const HOLD = new THREE.Matrix4(), WAVE = new THREE.Quaternion(), BEND = new THREE.Quaternion(), at = new THREE.Vector3();

export { STEP };
