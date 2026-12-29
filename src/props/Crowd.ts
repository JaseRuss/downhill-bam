import { XMAS } from '../season/Season';
import { dry } from '../season/Winter';
import * as THREE from 'three';
import { RAPIER, Entity } from '../core/Physics';
import { G } from '../ctx';
import { QUALITY } from '../core/Platform';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { color } from '../art/Materials';
import { ball, cyl, fullNormals, loft, model, Parts, q, rbox, slimNormals } from '../art/Model';
import { edgeL, edgeR, theta, toWorld, toRoad, forward, right } from '../world/Road';
import { bakeFigure, buildHuman, emptyWardrobe, GRIP, Idle, IDLES, poseIdle, poseSelfie, Selfie, reach, carollerOutfit, cyclistOutfit, doormanOutfit, workerOutfit, fanOutfit, wizardOutfit, influencerOutfit, marcherOutfit, poseRun, ghostOutfit, mimeOutfit, piperOutfit, poseFlail, poseSplat, poseStand, Rig, touristOutfit } from '../art/Humanoid';
import { apron, bagpipes, bicycle, bumbag, camera, helmet, hiVis, lantern, phone, pointyHat, scarf, songbook, shades, specs, umbrella, wand } from '../art/Accessories';

export type TouristKind = 'tourist' | 'ghost' | 'mime' | 'piper' | 'hearts' | 'hibs' | 'wizard' | 'influencer' | 'marcher' | 'cyclist' | 'caroller' | 'workie' | 'warden' | 'doorman' | 'vendor';

/** How a wee marcher behaves: walking back and forth across the street, blocking, or floating down. */
export type MarchRole = 'walker' | 'blocker' | 'floater';

const grip = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);

export class Tourist implements Entity {
  kind = 'tourist';
  mass: number;
  body: RAPIER.RigidBody;
  mesh = new THREE.Group();
  rig: Rig;
  state: 'idle' | 'dodging' | 'flying' | 'down' = 'idle';
  downAt = 0;
  scored = false;
  dodgeChance: number;
  faceYaw: number;
  bob = Math.random() * 10;
  seed = Math.random() * 10;
  half: number;
  photographer = Math.random() < 0.2;
  /** How they stand about, and on which leg. */
  idle: Idle = IDLES[Math.floor(Math.random() * IDLES.length)];
  private lefty = Math.random() < 0.5;
  /** Influencers: the phone screen that flashes. */
  private flash: THREE.Mesh | null = null;
  private flashT = 1 + Math.random() * 4;
  /** Wee marchers: what they're doing, and the stretch of street they pace across. */
  role: MarchRole | null = null;
  private walkS = 0;
  private walkU: [number, number] = [0, 0];
  private walkDir = 1;
  private umbrella: THREE.Object3D | null = null;
  /** Cyclists: the bike, and the lane they ride down (u), at what speed. */
  private bike: THREE.Object3D | null = null;
  private laneU = 0;
  private rideSpeed = 0;
  private riding = false;
  private stopAt = Infinity;
  private parked = false;
  /** Far away and standing still: a low-detail copy, merged into one mesh per material. */
  private lod: THREE.Group | null = null;
  private lodOff = false;

  constructor(s: number, u: number, public type: TouristKind, public label: string, public points: number, yOff = 0, private selfie: Selfie = 'arm') {
    const fan = type === 'hearts' || type === 'hibs';
    const outfit = type === 'workie' ? workerOutfit(0xd6e420, Math.random) : type === 'warden' ? workerOutfit(0xd8e82a, Math.random) : type === 'doorman' ? doormanOutfit(Math.random) : type === 'caroller' ? carollerOutfit(Math.random) : type === 'cyclist' ? cyclistOutfit(Math.random) : type === 'marcher' ? marcherOutfit() : type === 'wizard' ? wizardOutfit(Math.random) : type === 'influencer' ? influencerOutfit(Math.random) : fan ? fanOutfit(type, Math.random) : type === 'ghost' ? ghostOutfit() : type === 'mime' ? mimeOutfit() : type === 'piper' ? piperOutfit() : touristOutfit(Math.random);
    // what the hands are holding
    outfit.grip = type === 'influencer' ? GRIP[selfie] : type === 'cyclist' ? [2.4, 2.4] : type === 'piper' ? [1.5, 1.5] : type === 'ghost' ? [0.8, 2.5] : type === 'wizard' ? [0.8, 2.4] : type === 'caroller' ? [1.3, 1.3]
      : fan ? [2.7, 2.7] : type !== 'tourist' ? undefined : this.photographer ? [1.9, 1.6] : this.idle === 'phone' ? [0.7, 1.1] : undefined;
    this.rig = buildHuman(outfit);
    this.half = this.rig.height / 2;
    const p = toWorld(s, u, this.half + yOff + 0.03);
    // face roughly towards the middle of the street (figures face +X)
    const d = forward(s).multiplyScalar((Math.random() - 0.5) * (type === 'vendor' ? 0.5 : 1.6)).add(right(s).multiplyScalar(-Math.sign(u || 1)));
    this.faceYaw = Math.atan2(-d.z, d.x);
    this.body = G.physics.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).lockRotations().setLinearDamping(0.4).setCcdEnabled(true),
    );
    const col = G.physics.world.createCollider(
      RAPIER.ColliderDesc.capsule(this.half - 0.24, 0.24).setDensity(150).setFriction(0.9).setRestitution(0.35)
        .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(600),
      this.body,
    );
    this.mass = this.body.mass() || 45;
    G.physics.register(col, this);
    // fans are too busy shouting at each other to get out of the way
    // fans are too busy shouting at each other (and influencers at their phones) to get out of the way
    this.dodgeChance = type === 'tourist' ? 0.45 : type === 'ghost' ? 0.2 : type === 'wizard' ? 0.25 : fan || type === 'influencer' ? 0.08 : 0; // marchers never look up
    this.rig.root.position.y = -this.half;
    this.mesh.add(this.rig.root);
    this.props();
    if (this.type === 'doorman') this.idle = 'behind';
    if (this.type === 'vendor') this.idle = (['chat', 'folded', 'hips', 'ease'] as const)[Math.floor(Math.random() * 4)];
    if (this.stands) poseIdle(this.rig, this.idle, this.seed, this.lefty);
    G.scene.add(this.mesh);
    G.contacts?.add(this.mesh, this.bike ? 0.4 : 0.17, this.bike ? 0.3 : 0.22, this.half, 0.78, () => this.mesh.parent !== null);
  }

  /** Just standing about, rather than performing. */
  private get stands() {
    return this.type === 'tourist' || this.type === 'vendor' || this.type === 'workie' || this.type === 'warden' || this.type === 'doorman';
  }

  /** Bits and bobs: bagpipes, a lantern, a camera. */
  private props() {
    const r = this.rig;
    if (this.type === 'cyclist') {
      this.bike = bicycle(r, [0x1e6fd0, 0xc4161c, 0x2b8a3e, 0x161616, 0xf2f2ee, 0xff7a1a][Math.floor(Math.random() * 6)], Math.random() < 0.35);
      r.root.add(this.bike);
      helmet(r, [0xffd400, 0xf2f2f2, 0x1e6fd0, 0xff3b3b][Math.floor(Math.random() * 4)]);
    } else if (this.type === 'piper') bagpipes(r);
    else if (this.type === 'caroller') {
      songbook(r);
      const [a, b] = [['#b3121c', '#f4f1ea'], ['#17573a', '#e2b23c'], ['#f4f1ea', '#b3121c']][Math.floor(Math.random() * 3)];
      scarf(r, a, b, Math.random() < 0.5 ? 1 : -1);
    }
    else if (this.type === 'vendor') apron(r, [0x1f3a2c, 0x23304e, 0x7a1f24, 0x2b2b2e, 0xd8cfb8][Math.floor(Math.random() * 5)]);
    else if (this.type === 'workie') hiVis(r, 0xf2c21a, true);
    else if (this.type === 'warden') hiVis(r, 0x1c1c22);
    else if (this.type === 'ghost') lantern(r);
    else if (this.type === 'wizard') {
      specs(r);
      // a striped scarf in one of four colour pairs
      const pairs: [string, string][] = [['#7a1f1f', '#d4a017'], ['#1d5c3a', '#b8b8b8'], ['#1b3f8a', '#b08d57'], ['#d4a017', '#222222']];
      const [a, b] = pairs[Math.floor(Math.random() * pairs.length)];
      scarf(r, a, b, -1);
      wand(r);
      // a pointy hat on some
      if (r.outfit.covered) {
        pointyHat(r, Math.random() < 0.5);
      }
    } else if (this.type === 'influencer') {
      shades(r);
      if (this.selfie !== 'pose') this.flash = phone(r, this.selfie === 'stick', this.selfie === 'scroll');
    } else if (this.type === 'hearts' || this.type === 'hibs') {
      // a two-colour bar scarf round the neck
      scarf(r, this.type === 'hearts' ? '#7a1f3d' : '#0b6b3a', '#f2f2f2', 1);
    } else if (this.type === 'tourist') {
      if (this.idle === 'phone' && !this.photographer) (this.lefty = false), phone(r, false, true);
      else if (this.photographer || Math.random() < 0.3) camera(r, this.photographer);
      if (Math.random() < 0.12 && r.outfit.top !== 'coat') bumbag(r, [0x31508a, 0x1c1c20, 0x8a2f3a][Math.floor(Math.random() * 3)]);
      if (XMAS && (Math.random() < 0.5 || (r.outfit.top === 'coat' && r.outfit.sex === 'f'))) {
        const [a, b] = [['#b3121c', '#f4f1ea'], ['#17573a', '#e2b23c'], ['#1b3f7a', '#f4f1ea'], ['#5a2a6a', '#d8c2e8']][Math.floor(Math.random() * 4)];
        scarf(r, a, b, Math.random() < 0.5 ? 1 : -1);
      }
    }
  }

  onForce(force: number, other: Entity | undefined) {
    const load = force / this.mass;
    if (!G.armed || load < 40 || this.state === 'down' || this.state === 'flying') return;
    const tp = this.body.translation(), cp = G.trolley.body.translation();
    if (Math.hypot(tp.x - cp.x, tp.z - cp.z) > 40) return;
    this.knockDown(other);
  }

  /** Off they go, in the most undignified way physics allows. */
  knockDown(other?: Entity) {
    this.dropLod();
    if (this.type === 'marcher') {
      // pop!
      G.fx.dust(this.mesh.position.clone(), 0.5, 0x2fbf3a, 10);
      G.fx.dust(this.mesh.position.clone(), 0.4, 0x2f55d4, 8);
      if (this.umbrella) {
        this.rig.root.remove(this.umbrella);
        this.umbrella = null;
      }
      this.role = null;
    }
    this.state = 'flying';
    this.downAt = G.time;
    this.body.setEnabledRotations(true, true, true, true);
    this.body.setLinearDamping(0.05);
    this.body.setGravityScale(0.55, true); // floaty, cartoon hang-time
    let src: THREE.Vector3;
    if (other?.kind === 'trolley') src = G.trolley.velocity;
    else if (other?.kind === 'rider') src = forward(G.trolley.roadS).multiplyScalar(8);
    else {
      const v = this.body.linvel();
      src = new THREE.Vector3(v.x, v.y, v.z);
    }
    const launch = src.clone().setY(0).multiplyScalar(1.35).add(new THREE.Vector3((Math.random() - 0.5) * 4, 7 + Math.random() * 6, (Math.random() - 0.5) * 4));
    this.body.setLinvel({ x: launch.x, y: launch.y, z: launch.z }, true);
    this.body.setAngvel({ x: (Math.random() - 0.5) * 30, y: (Math.random() - 0.5) * 16, z: (Math.random() - 0.5) * 30 }, true);
    // the bike goes one way, the rider the other
    if (this.bike && this.bike.parent) {
      const wp = new THREE.Vector3(), wq = new THREE.Quaternion();
      this.bike.getWorldPosition(wp);
      this.bike.getWorldQuaternion(wq);
      this.bike.parent.remove(this.bike);
      const sc = this.bike.scale.x;
      const holder = new THREE.Group();
      this.bike.position.set(0, -0.55 * sc, 0);
      this.bike.quaternion.identity();
      holder.add(this.bike);
      const part = G.destruction.add(wp.add(new THREE.Vector3(0, 0.55 * sc, 0)), wq, [0.8 * sc, 0.5 * sc, 0.12], { visual: holder, dynamic: true, density: 40, sound: 'metal', restitution: 0.4, label: 'Bike', points: 100 });
      part.body.setLinvel({ x: launch.x * 0.8, y: launch.y * 0.6 + 2, z: launch.z * 0.8 }, true);
      part.body.setAngvel({ x: (Math.random() - 0.5) * 14, y: (Math.random() - 0.5) * 10, z: (Math.random() - 0.5) * 14 }, true);
      this.bike = null;
    }
    // the hat goes its own way
    const hat = this.rig.hat;
    if (hat && hat.parent) {
      const wp = new THREE.Vector3(), wq = new THREE.Quaternion();
      hat.getWorldPosition(wp);
      hat.getWorldQuaternion(wq);
      hat.parent.remove(hat);
      hat.position.set(0, 0, 0);
      hat.rotation.set(0, 0, 0);
      const part = G.destruction.add(wp, wq, [0.16, 0.06, 0.16], { visual: hat, dynamic: true, density: 40, sound: 'soft', shape: 'cyl' });
      part.body.setLinvel({ x: launch.x * 0.6, y: launch.y + 5, z: launch.z * 0.6 }, true);
      part.body.setAngvel({ x: 3, y: 18, z: 2 }, true);
      this.rig.hat = null;
    }
    G.sfx.scream(this.type === 'mime' ? 0 : this.type === 'marcher' ? 2.2 + Math.random() * 0.4 : 0.8 + Math.random() * 0.6);
    if (!this.scored) {
      this.scored = true;
      G.scoring.award(this.label, this.points, this.mesh.position.clone().add(new THREE.Vector3(0, 1, 0)), other?.kind === 'trolley', this.type === 'piper' ? 'piper' : 'tourist');
      if (this.type === 'piper') {
        G.sfx.sadPipes();
        G.commentary.say('piper', true);
      } else if (this.type === 'mime') G.commentary.show('The mime screamed. Silently. Respect.');
      else if (this.type === 'wizard') G.commentary.maybe('wizard', 0.6);
      else if (this.type === 'caroller') G.commentary.maybe('caroller', 0.6);
      else if (this.type === 'marcher') G.commentary.maybe('marcher', 0.5);
      else if (this.type === 'influencer') G.commentary.maybe('influencer', 0.6);
      else G.commentary.maybe('tourist', 0.6);
    }
  }

  update(dt: number, trolleyPos: THREE.Vector3, trolleyVel: THREE.Vector3) {
    const t = this.body.translation();
    if (this.role && this.state === 'idle') this.marchStep(t);
    if (this.type === 'cyclist' && this.state === 'idle') this.rideStep(t, trolleyPos);
    if (this.state === 'idle' && this.dodgeChance > 0) {
      const dx = t.x - trolleyPos.x, dz = t.z - trolleyPos.z;
      const d = Math.hypot(dx, dz);
      const sp = Math.hypot(trolleyVel.x, trolleyVel.z);
      if (d < 9 && sp > 3) {
        const approach = (dx * trolleyVel.x + dz * trolleyVel.z) / (d * sp);
        if (approach > 0.6) {
          this.state = 'dodging';
          if (Math.random() < this.dodgeChance) {
            const side = new THREE.Vector3(-trolleyVel.z, 0, trolleyVel.x).normalize();
            const dir = dx * side.x + dz * side.z >= 0 ? 1 : -1;
            this.body.applyImpulse({ x: side.x * dir * this.mass * 4.2, y: this.mass * 3.2, z: side.z * dir * this.mass * 4.2 }, true);
          }
        }
      }
    }
    const v = this.body.linvel();
    const speed = Math.hypot(v.x, v.y, v.z);
    if (this.state === 'flying' && G.time - this.downAt > 0.6 && (speed < 2.5 || G.time - this.downAt > 5)) {
      this.state = 'down';
      this.downAt = G.time;
      this.body.setGravityScale(1, true);
      this.body.setLinearDamping(0.3);
    }
    if (this.state === 'down' && G.time - this.downAt > 2.6 && speed < 0.6) {
      // pops back up, dizzy
      this.state = 'idle';
      this.dodgeChance = 0.9; // fool me once
      this.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      this.body.setTranslation({ x: t.x, y: t.y + 0.5, z: t.z }, true);
      this.body.lockRotations(true, true);
      G.fx.dizzy(this.mesh, this.half + 0.15, 4);
    }
  }

  /** On their feet, and so able to carry a tune. */
  get standing() {
    return this.state === 'idle';
  }

  /** Turn to face a point. */
  lookAt(p: THREE.Vector3) {
    const t = this.body.translation();
    this.faceYaw = Math.atan2(-(p.z - t.z), p.x - t.x);
  }

  /** Put a cyclist in a lane at `u`, riding downhill at `speed` once the trolley gets near. */
  cycle(u: number, speed: number, stopAt = Infinity) {
    this.stopAt = stopAt;
    this.laneU = u;
    this.rideSpeed = speed;
    this.dodgeChance = 0.1; // headphones in
    this.lodOff = true;
  }

  private rideStep(t: { x: number; y: number; z: number }, trolleyPos: THREE.Vector3) {
    if (this.parked) return;
    const { s, u } = toRoad(t.x, t.z);
    if (!this.riding) {
      // wait at the lights until the trolley's on its way down the Walk
      if ((t.x - trolleyPos.x) ** 2 + (t.z - trolleyPos.z) ** 2 > 70 * 70) return;
      this.riding = true;
    }
    const v = this.body.linvel();
    const F = forward(s), R = right(s);
    // pull up before the crowd (the derby's for the player to wreck)
    if (s > this.stopAt) {
      this.riding = false;
      this.parked = true;
      this.body.setLinvel({ x: 0, y: v.y, z: 0 }, true);
      return;
    }
    const steer = Math.max(-1, Math.min(1, (this.laneU - u) * 1.5));
    this.body.setLinvel({ x: F.x * this.rideSpeed + R.x * steer, y: v.y, z: F.z * this.rideSpeed + R.z * steer }, true);
    this.faceYaw = Math.atan2(-F.z, F.x);
  }

  /** Wee marchers: walk across the street, turn round at the kerb (or a blocker), never look up. */
  private marchStep(t: { x: number; y: number; z: number }) {
    const v = this.body.linvel();
    if (this.role === 'floater') {
      if (this.umbrella && v.y > -0.25 && t.y - G.terrain.heightAt(t.x, t.z) < this.half + 0.15) {
        // landed: fold the brolly and join the march
        this.rig.root.remove(this.umbrella);
        this.umbrella = null;
        this.body.setGravityScale(1, true);
        this.body.setLinearDamping(0.4);
        this.role = 'walker';
      }
      return;
    }
    if (this.role !== 'walker') return;
    const { s, u } = toRoad(t.x, t.z);
    if (u > this.walkU[1]) this.walkDir = -1;
    else if (u < this.walkU[0]) this.walkDir = 1;
    const R = right(this.walkS).multiplyScalar(this.walkDir);
    // nudged out of line? shuffle back into single file
    const F = forward(this.walkS).multiplyScalar(Math.max(-0.6, Math.min(0.6, (this.walkS - s) * 2)));
    this.body.setLinvel({ x: R.x * 0.75 + F.x, y: v.y, z: R.z * 0.75 + F.z }, true);
    this.faceYaw = Math.atan2(-R.z, R.x);
  }

  sync(dt: number) {
    const t = this.body.translation(), r = this.body.rotation();
    this.mesh.position.set(t.x, t.y, t.z);
    this.bob += dt;
    if (this.state === 'flying' || this.state === 'down') {
      this.mesh.quaternion.set(r.x, r.y, r.z, r.w);
      if (this.state === 'flying') poseFlail(this.rig, this.bob, this.seed);
      else poseSplat(this.rig);
      return;
    }
    this.mesh.rotation.set(0, this.faceYaw, 0);
    const rig = this.rig;
    if (!this.lodOff && this.state === 'idle') {
      const c = G.camera.position;
      const far = (c.x - t.x) ** 2 + (c.z - t.z) ** 2 > QUALITY.lodDistance * QUALITY.lodDistance;
      if (far && this.lod) {
        this.lod.visible = true;
        rig.root.visible = false;
        return;
      }
      if (this.lod) this.lod.visible = false;
      rig.root.visible = true;
    }
    if (this.stands) poseIdle(rig, this.idle, this.bob * 0.7 + this.seed, this.lefty);
    else poseStand(rig, this.bob + this.seed);
    if (this.type === 'piper') {
      // both hands on the chanter, the left one uppermost, fingers going
      const k = rig.height / 1.75, f = Math.sin(this.bob * 8) * 0.004;
      reach(rig, true, [0.262 * k, (-0.05 + f) * k, 0.03 * k], [-0.1, -0.5, 1], 0.085);
      reach(rig, false, [0.275 * k, (-0.14 - f) * k, -0.02 * k], [-0.2, -0.6, -1], 0.085);
      rig.head.rotation.set(0, 0.06, -0.06);
      rig.chest.rotation.z = Math.sin(this.bob * 3) * 0.05; // swaying to the tune
      rig.kneeL.rotation.z = -Math.max(0, Math.sin(this.bob * 3)) * 0.3; // tapping a foot
    } else if (this.type === 'caroller') {
      // book up in both hands, swaying to the tune, chin up on the high notes
      const ph = this.bob * 1.9;
      for (const z of [1, -1]) reach(rig, z > 0, [0.36, 0.11, z * 0.12], [-0.5, -1, z * 0.7], 0.08);
      rig.chest.rotation.x = Math.sin(ph) * 0.05;
      rig.head.rotation.set(-Math.sin(ph) * 0.06, 0, 0.06 + Math.max(0, Math.sin(ph * 0.5 + this.seed)) * 0.22);
    } else if (this.type === 'mime') {
      // trapped in an invisible box
      const push = Math.sin(this.bob * 2.2);
      rig.shoulderL.rotation.set(-0.25, 0, 1.45 + push * 0.1);
      rig.shoulderR.rotation.set(0.25, 0, 1.45 - push * 0.1);
      rig.elbowL.rotation.z = 0.15;
      rig.elbowR.rotation.z = 0.15;
    } else if (this.type === 'ghost') {
      rig.shoulderR.rotation.set(0.2, 0, 0.9);
      rig.elbowR.rotation.z = 0.9;
      rig.shoulderL.rotation.set(-0.3, 0, 1.6 + Math.sin(this.bob * 1.5) * 0.4); // "and on yer left..."
    } else if (this.type === 'marcher') {
      if (this.role === 'blocker') {
        // arms out: none shall pass (they will)
        rig.shoulderL.rotation.set(-1.45, 0, 0.1);
        rig.shoulderR.rotation.set(1.45, 0, 0.1);
      } else if (this.role === 'floater' && this.umbrella) {
        rig.shoulderR.rotation.set(0.1, 0, 2.9);
        rig.elbowR.rotation.z = 0.2;
      } else poseRun(rig, this.bob * 8 + this.seed, 0.55);
    } else if (this.type === 'wizard') {
      // casting at passers-by: wand arm up and flicking
      const ph = this.bob * 3 + this.seed;
      rig.shoulderR.rotation.set(0.25, 0, 1.5 + Math.sin(ph) * 0.45);
      rig.elbowR.rotation.z = 0.5 + Math.max(0, Math.sin(ph * 2.3)) * 0.6;
      rig.head.rotation.z = 0.08;
    } else if (this.type === 'influencer') {
      poseSelfie(rig, this.selfie, this.bob + this.seed);
      this.flashT -= dt;
      if (this.flash && this.selfie !== 'scroll') {
        const m = this.flash.material as THREE.MeshBasicMaterial;
        if (this.flashT < 0) {
          m.color.setHex(0xffffff);
          if (this.flashT < -0.08) this.flashT = 2 + Math.random() * 5;
        } else m.color.setHex(0x223344);
      }
    } else if (this.type === 'hearts' || this.type === 'hibs') {
      // squaring up: fists pumping, leaning in, bouncing on their toes
      const ph = this.bob * 5 + this.seed * 3;
      rig.shoulderL.rotation.set(-0.35, 0, 2.3 + Math.sin(ph) * 0.55);
      rig.shoulderR.rotation.set(0.35, 0, 1.4 + Math.max(0, Math.sin(ph * 1.3 + 1)) * 1.2);
      rig.elbowL.rotation.z = 0.6 + Math.sin(ph * 1.7) * 0.4;
      rig.elbowR.rotation.z = 1.2;
      rig.chest.rotation.z = -0.18 + Math.sin(ph * 0.5) * 0.06;
      rig.head.rotation.z = 0.15;
      rig.root.position.y = -this.half + Math.abs(Math.sin(ph * 0.9)) * 0.06;
    } else if (this.type === 'cyclist') {
      // in the saddle, leaning on the bars, pedalling (or freewheeling till it's time to go)
      const ph = this.riding ? this.bob * 7 : 0;
      rig.pelvis.rotation.z = -0.32;
      rig.chest.rotation.z = -0.25;
      rig.head.rotation.z = 0.35;
      rig.hipL.rotation.set(0, 0, 1.0 + Math.sin(ph) * 0.42);
      rig.hipR.rotation.set(0, 0, 1.0 - Math.sin(ph) * 0.42);
      rig.kneeL.rotation.set(0, 0, -1.35 - Math.cos(ph) * 0.4);
      rig.kneeR.rotation.set(0, 0, -1.35 + Math.cos(ph) * 0.4);
      const crank = this.bike?.getObjectByName('crank');
      if (crank) crank.rotation.z = -ph;
      rig.root.position.y = -this.half + 0.06 * (rig.height / 1.75);
      // hands on the grips, wherever that leaves the arms
      if (this.bike) for (const z of [1, -1]) {
        grip.set(0.36, 1.02, z * 0.24).applyMatrix4(this.bike.matrix);
        grip.sub(rig.pelvis.position).applyAxisAngle(Z, 0.32).sub(rig.chest.position).applyAxisAngle(Z, 0.25);
        reach(rig, z > 0, [grip.x, grip.y, grip.z], [-0.4, -1, z * 0.6], 0.07);
      }
    } else if (this.photographer) {
      // the camera up to one eye, the other hand under the lens
      const k = rig.height / 1.75;
      reach(rig, false, [0.17 * k, 0.46 * k, -0.07 * k], [0.1, -1, -0.55], 0.08);
      reach(rig, true, [0.2 * k, 0.4 * k, 0.03 * k], [0.1, -1, 0.5], 0.08);
      rig.head.rotation.set(0, 0, 0.02);
    }
  }

  /** Make a wee marcher pace back and forth across the street at s between uA and uB. */
  march(role: MarchRole, s: number, uA: number, uB: number) {
    this.role = role;
    this.walkS = s;
    this.walkU = [Math.min(uA, uB), Math.max(uA, uB)];
    this.walkDir = 1; // the whole file sets off the same way
    this.seed = 0; // and in step
    this.bob = 0;
    // marchers walk through each other, so the file can double back on itself without jamming
    this.body.collider(0).setCollisionGroups((0x0002 << 16) | 0xfffd);
    this.lodOff = true; // they move and animate: no frozen far-away model
    if (role === 'floater') {
      // drifting down from on high under a brolly
      this.body.setGravityScale(0.13, true);
      this.body.setLinearDamping(1.5);
      const u = umbrella();
      u.position.set(0.05, 0.62, 0);
      this.rig.root.add(u);
      this.umbrella = u;
    }
  }

  /** Bake the figure in its current pose into a few merged meshes (one per material). */
  private buildLod() {
    const root = this.rig.root;
    this.mesh.updateMatrixWorld(true);
    const inv = this.mesh.matrixWorld.clone().invert();
    const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
    const push = (mat: THREE.Material, g: THREE.BufferGeometry) => {
      let l = byMat.get(mat);
      if (!l) byMat.set(mat, (l = []));
      l.push(g);
    };
    // the figure, posed as it stands, at a fraction of the detail
    const fig = bakeFigure(this.rig, inv);
    push(fig.mat, fig.geo);
    // and whatever they're wearing or carrying
    root.traverseVisible((o: any) => {
      if (!o.isMesh || o.userData.fig || Array.isArray(o.material)) return;
      const src = o.geometry as THREE.BufferGeometry;
      const n = src.getAttribute('position').count;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', src.getAttribute('position').clone());
      g.setAttribute('normal', fullNormals(src.getAttribute('normal')));
      // vertex-coloured models keep their colours, textured ones their UVs
      if (o.material.vertexColors && src.getAttribute('color')) g.setAttribute('color', src.getAttribute('color').clone());
      else g.setAttribute('uv', src.getAttribute('uv')?.clone() ?? new THREE.BufferAttribute(new Float32Array(n * 2), 2));
      g.setIndex(src.index ? src.index.clone() : Array.from({ length: n }, (_, i) => i));
      g.applyMatrix4(inv.clone().multiply(o.matrixWorld));
      push(o.material, g);
    });
    const lod = new THREE.Group();
    for (const [mat, geos] of byMat) {
      const merged = geos.length > 1 ? mergeGeometries(geos, false) : geos[0];
      if (geos.length > 1) geos.forEach((g) => g.dispose());
      if (!merged) continue;
      slimNormals(merged);
      const m = new THREE.Mesh(merged, mat);
      m.castShadow = true;
      lod.add(m);
    }
    lod.visible = false;
    this.mesh.add(lod);
    this.lod = lod;
  }

  private dropLod() {
    this.lodOff = true;
    if (this.lod) {
      this.mesh.remove(this.lod);
      this.lod.traverse((o: any) => o.geometry?.dispose());
      this.lod = null;
    }
    this.rig.root.visible = true;
  }

  dispose() {
    G.scene.remove(this.mesh);
  }

  /** Called after the first frame's pose is applied. */
  ensureLod() {
    if (!this.lod && !this.lodOff && this.state === 'idle') this.buildLod();
  }
}

/**
 * A pigeon or a gull: body, head (it pecks), and two wings that fold back along the flanks until
 * something with wheels arrives.
 */
export function bird(gull: boolean) {
  return model(`bird|${gull}`, () => dry(() => {
    const g = new THREE.Group();
    const c = (hex: number, r = 0.62) => color(hex, r);
    const coat = c(gull ? 0xf6f6f2 : 0x6d7681), back = c(gull ? 0xa3abb4 : 0x7d8791), dark = c(gull ? 0x17181a : 0x23262b);
    const beak = c(gull ? 0xf0b52c : 0x2a2a2c, 0.45), leg = c(gull ? 0xe3a08a : 0xb0525c), hood = c(gull ? 0xfafaf6 : 0x3d454f);
    const s = q(14, 7), k = gull ? 1.3 : 1;
    // tail, belly and breast all in one, then the folded back over the top
    const body = new Parts();
    body.add(loft([
      { t: -0.125, w: 0.02, d: [0.01, 0.012], x: 0.004 },
      { t: -0.08, w: 0.04, d: [0.026, 0.03], x: 0.004 },
      { t: -0.02, w: 0.06, d: [0.05, 0.05], x: 0.002 },
      { t: 0.045, w: 0.065, d: [0.056, 0.058], x: 0 },
      { t: 0.092, w: 0.054, d: [0.05, 0.05], x: 0.016 },
      { t: 0.12, w: 0.03, d: [0.034, 0.03], x: 0.036 },
    ], { axis: 'x', seg: s, sub: 2, cap: 'round', dome: 0.012 }), coat);
    body.add(loft([
      // the tail sits under the folded wing tips
      { t: -0.205, w: 0.034, d: [0.004, 0.004], x: -0.008 },
      { t: -0.15, w: 0.028, d: [0.006, 0.006], x: 0 },
      { t: -0.09, w: 0.024, d: [0.01, 0.01], x: 0.006 },
    ], { axis: 'x', seg: 8, sub: 1, cap: 'flat' }), gull ? coat : back);
    if (!gull) body.add(rbox(0.028, 0.0095, 0.074, 0.003, 1), dark, [-0.194, -0.007, 0]);
    for (const z of [-0.026, 0.026]) {
      body.add(cyl(0.0045, 0.0045, 0.062, 5), leg, [0.006, -0.073, z]);
      for (const a of [-0.45, 0, 0.45]) body.add(rbox(0.034, 0.005, 0.0065, 0.002, 1), leg, [0.006 + Math.cos(a) * 0.016, -0.1015, z - Math.sin(a) * 0.016], [0, a, 0]);
    }
    g.add(body.build(new THREE.Group()));
    // neck and head as one, so there's no join; it bobs up and down as they peck
    const head = new Parts(), sheen = gull ? hood : c(0x3f6152, 0.38);
    head.add(loft([
      { t: -0.115, w: 0.03, d: 0.03, x: -0.034 },
      { t: -0.085, w: 0.0535, d: 0.05, x: -0.034 },
      { t: -0.05, w: 0.043, d: 0.041, x: -0.019 },
      { t: -0.02, w: 0.0325, d: 0.032, x: -0.003 },
      { t: 0.004, w: 0.031, d: 0.032, x: 0.003 },
    ], { axis: 'y', seg: s, sub: 2, cap: 'none' }), sheen);
    head.add(ball(0.033, s, 0.94, 1.12, 0.94), hood, [0.004, 0.0, 0]);
    head.add(loft([{ t: 0.03, w: 0.0095, d: [0.01, 0.008], x: -0.003 }, { t: gull ? 0.062 : 0.05, w: 0.006, d: [0.007, 0.006], x: -0.004 }, { t: gull ? 0.079 : 0.062, w: 0.002, d: [0.003, 0.004], x: -0.009 }], { axis: 'x', seg: 6, sub: 1, cap: 'round', dome: 0.002 }), beak);
    if (gull) head.add(ball(0.0045, 5), c(0xc8241c), [0.066, -0.008, 0]);
    else {
      head.add(loft([{ t: -0.094, w: 0.0535, d: 0.05, x: -0.034 }, { t: -0.077, w: 0.0525, d: 0.049, x: -0.031 }, { t: -0.064, w: 0.0485, d: 0.0462, x: -0.0255 }], { axis: 'y', seg: s, sub: 1, cap: 'none' }), c(0x65486c, 0.38));
      head.add(ball(0.0065, 6), c(0xe4e2da), [0.036, 0.004, 0]);
    }
    for (const z of [-1, 1]) {
      head.add(ball(0.0062, 7), c(gull ? 0xe9d26a : 0xd4622a, 0.3), [0.0165, 0.007, z * 0.0234]);
      head.add(ball(0.0042, 6), c(0x08080a, 0.12), [0.0178, 0.007, z * 0.0272]);
    }
    const h = head.build(new THREE.Group());
    h.position.set(0.118, 0.1, 0);
    g.add(h);
    for (const z of [-1, 1]) {
      const wing = new Parts();
      wing.add(loft([
        { t: -0.032, w: 0.022, d: [0.003, 0.004], x: -0.006 },
        { t: -0.014, w: 0.045, d: [0.009, 0.005], x: -0.002 },
        { t: 0.02, w: 0.057, d: [0.013, 0.006], x: 0 },
        { t: 0.07, w: 0.06, d: [0.012, 0.006], x: 0.002 },
        { t: 0.14, w: 0.047, d: [0.009, 0.005], x: -0.008 },
        { t: 0.19, w: 0.028, d: 0.004, x: -0.024 },
      ], { axis: 'z', seg: 10, sub: 1, cap: 'flat' }), back, null, null, [1, 1, z]);
      wing.add(loft([
        { t: 0.182, w: 0.029, d: 0.0045, x: -0.022 },
        { t: 0.225, w: 0.016, d: 0.0035, x: -0.036 },
        { t: 0.25, w: 0.004, d: 0.002, x: -0.044 },
      ], { axis: 'z', seg: 8, sub: 1, cap: 'flat' }), dark, null, null, [1, 1, z]);
      // two dark bars across a pigeon's wing
      if (!gull) for (const [t, n] of [[0.098, 0.0575], [0.132, 0.05]]) wing.add(loft([{ t: t - 0.007, w: n, d: 0.0122, x: -0.001 }, { t: t + 0.007, w: n * 0.96, d: 0.0112, x: -0.003 }], { axis: 'z', seg: 10, cap: 'flat' }), dark, null, null, [1, 1, z]);
      const w = wing.build(new THREE.Group());
      w.name = 'wing';
      w.position.set(0.056, 0.024, z * 0.064);
      w.rotation.set(z * -0.03, -z * 1.77, -1.0, 'YXZ'); // folded along the flank, front edge down
      g.add(w);
    }
    g.scale.setScalar(k);
    return g;
  }));
}

/** The same from further off, where it's a few pixels: one wee mesh. */
function farBird(gull: boolean) {
  return model(`farbird|${gull}`, () => dry(() => {
    const p = new Parts(), k = gull ? 1.3 : 1, coat = color(gull ? 0xf6f6f2 : 0x6d7681, 0.62), back = color(gull ? 0xa3abb4 : 0x7d8791, 0.62), hood = color(gull ? 0xfafaf6 : 0x3d454f, 0.62), dark = color(gull ? 0x17181a : 0x23262b, 0.62);
    p.add(loft([{ t: -0.13, w: 0.03, d: 0.02, x: 0.03 }, { t: 0.02, w: 0.066, d: 0.054 }, { t: 0.12, w: 0.03, d: 0.034, x: 0.036 }], { axis: 'x', seg: 6, cap: 'flat' }), coat);
    p.add(loft([{ t: -0.215, w: 0.03, d: 0.005, x: 0.006 }, { t: -0.02, w: 0.069, d: 0.02, x: 0.034 }, { t: 0.06, w: 0.05, d: 0.02, x: 0.036 }], { axis: 'x', seg: 6, cap: 'flat' }), back);
    p.add(rbox(0.04, 0.012, 0.09, 0.002, 1), dark, [-0.19, 0.008, 0]);
    p.add(loft([{ t: 0, w: 0.045, d: 0.044, x: 0.084 }, { t: 0.09, w: 0.032, d: 0.033, x: 0.12 }], { axis: 'y', seg: 6, cap: 'round' }), hood);
    p.add(cyl(0.001, 0.009, 0.045, 4), color(gull ? 0xf0b52c : 0x2a2a2c, 0.5), [0.17, 0.095, 0], [0, 0, -Math.PI / 2]);
    p.add(cyl(0.006, 0.006, 0.07, 3), color(0xb0525c, 0.6), [0.006, -0.07, 0.02]);
    p.add(cyl(0.006, 0.006, 0.07, 3), color(0xb0525c, 0.6), [0.006, -0.07, -0.02]);
    const g = p.build();
    g.scale.setScalar(k);
    return g;
  }));
}

interface Pigeon {
  /** Shows the wee one or the good one, going by how far off the camera is. */
  lod(cam: THREE.Vector3): void;
  near: THREE.Object3D;
  mesh: THREE.Object3D;
  vel: THREE.Vector3;
  flying: boolean;
  t: number;
  /** Where on the street, what it's up to, and for how much longer. */
  s: number;
  u: number;
  yaw: number;
  mode: 'look' | 'peck' | 'walk';
  left: number;
}

class Flock {
  birds: Pigeon[] = [];
  center: THREE.Vector3;
  startled = false;
  scored = false;

  private home: [number, number];
  /** How high a bird's middle is with its feet on the ground. */
  private get stand() { return this.gulls ? 0.135 : 0.104; }
  private keep(s: number, u: number) { return THREE.MathUtils.clamp(u, -edgeL(s) + 0.5, edgeR(s) - 0.5); }

  /** Pottering about: a look round, a few pecks, a short walk with the head going. */
  private potter(b: Pigeon, dt: number) {
    const head = b.near.children[1];
    if ((b.left -= dt) <= 0) {
      const r = Math.random();
      b.mode = r < 0.4 ? 'peck' : r < 0.75 ? 'walk' : 'look';
      b.left = b.mode === 'peck' ? 0.8 + Math.random() * 1.6 : b.mode === 'walk' ? 0.6 + Math.random() * 1.4 : 0.5 + Math.random() * 1.5;
      if (b.mode === 'walk') {
        // back towards the others if it has strayed
        const out = Math.hypot(b.s - this.home[0], b.u - this.home[1]) > 1.6;
        b.yaw = out ? Math.atan2(-(this.center.z - b.mesh.position.z), this.center.x - b.mesh.position.x) : b.yaw + (Math.random() - 0.5) * 2.6;
      }
      b.t = 0;
    }
    const turn = THREE.MathUtils.euclideanModulo(b.yaw - b.mesh.rotation.y + Math.PI, Math.PI * 2) - Math.PI;
    b.mesh.rotation.y += turn * Math.min(1, dt * 7);
    let x = 0.118, y = 0.1, dip = 0, look = 0;
    if (b.mode === 'peck') {
      const k = Math.max(0, Math.sin(b.t * 9)) ** 0.7 * Math.min(1, b.left * 5);
      x += 0.035 * k; y -= 0.105 * k; dip = -0.75 * k;
    } else if (b.mode === 'walk') {
      const v = this.gulls ? 0.42 : 0.34, th = theta(b.s), dx = Math.cos(b.mesh.rotation.y) * v * dt, dz = -Math.sin(b.mesh.rotation.y) * v * dt;
      b.s += dx * Math.sin(th) + dz * Math.cos(th);
      b.u = this.keep(b.s, b.u - dx * Math.cos(th) + dz * Math.sin(th));
      toWorld(b.s, b.u, this.stand, b.mesh.position);
      // a pigeon's head stays put while the body catches it up, then darts on
      if (!this.gulls) { const f = (b.t * 3.4) % 1; x += f < 0.7 ? 0.016 - f * 0.046 : -0.016 + (f - 0.7) * 0.107; }
    } else look = Math.sin(b.t * 2.1) > 0 ? 0.5 : -0.4;
    head.position.set(x, y, 0);
    head.rotation.z = dip;
    head.rotation.y += (look - head.rotation.y) * Math.min(1, dt * 12);
  }

  constructor(s: number, u: number, n: number, public gulls = false) {
    this.center = toWorld(s, u, 0);
    this.home = [s, u];
    for (let i = 0; i < n; i++) {
      const g = new THREE.Group(), near = bird(gulls), far = farBird(gulls);
      g.add(near, far);
      // each on its own bit of ground, and none of them in the wall
      let bs = s, bu = u;
      for (let k = 0; k < 12; k++) {
        bs = s + (Math.random() - 0.5) * 3;
        bu = this.keep(bs, u + (Math.random() - 0.5) * 2.5);
        if (!this.birds.some((o) => (o.s - bs) ** 2 + (o.u - bu) ** 2 < 0.2)) break;
      }
      const yaw = Math.random() * Math.PI * 2;
      toWorld(bs, bu, this.stand, g.position);
      g.rotation.y = yaw;
      G.scene.add(g);
      const b: Pigeon = {
        mesh: g, near, vel: new THREE.Vector3(), flying: false, t: Math.random() * 5, s: bs, u: bu, yaw, mode: 'look', left: Math.random() * 2,
        lod: (c) => { near.visible = b.flying || g.position.distanceToSquared(c) < 100; far.visible = !near.visible; },
      };
      this.birds.push(b);
    }
  }

  update(dt: number, trolleyPos: THREE.Vector3) {
    if (!this.startled && trolleyPos.distanceTo(this.center) < 7) {
      this.startled = true;
      const close = trolleyPos.distanceTo(this.center) < 3.2;
      for (const b of this.birds) {
        b.flying = true;
        b.vel.set((Math.random() - 0.5) * 6, 4 + Math.random() * 4, (Math.random() - 0.5) * 6);
      }
      G.sfx.impact(0.4, 'soft');
      if (close && !this.scored) {
        this.scored = true;
        G.fx.feathers(this.center.clone().add(new THREE.Vector3(0, 0.6, 0)), 22);
        G.scoring.award(this.gulls ? 'Seagull Scramble' : 'Pigeon Panic', 60 * this.birds.length, this.center.clone().add(new THREE.Vector3(0, 1.2, 0)), true, 'pigeon');
        G.commentary.maybe('pigeon', 0.7);
      }
    }
    for (const b of this.birds) {
      b.t += dt;
      if (b.flying) {
        b.vel.y += dt * 1.5;
        b.mesh.position.addScaledVector(b.vel, dt);
        b.mesh.rotation.y = Math.atan2(-b.vel.z, b.vel.x);
        b.near.children.forEach((c) => {
          if (c.name === 'wing') c.rotation.set(Math.sin(b.t * 40) * 0.9 * (c.position.z > 0 ? 1 : -1), 0, 0);
        });
      } else {
        this.potter(b, dt);
      }
    }
  }

  dispose() {
    for (const b of this.birds) G.scene.remove(b.mesh);
  }
}

export class Crowd {
  tourists: Tourist[] = [];
  flocks: Flock[] = [];

  tourist(s: number, u: number, type: TouristKind = 'tourist', yOff = 0, labelIn?: string, ptsIn?: number, selfie?: Selfie) {
    const label = labelIn ?? (type === 'ghost' ? 'Ghost Tour Guide' : type === 'mime' ? 'Mime Bowled' : type === 'piper' ? 'Bagpiper Bowled' : 'Tourist Bowled');
    const pts = ptsIn ?? (type === 'piper' ? 900 : type === 'ghost' ? 300 : type === 'mime' ? 400 : 150);
    const t = new Tourist(s, u, type, label, pts, yOff, selfie);
    this.tourists.push(t);
    return t;
  }

  /** A loose group of tourists, often gathered round something. */
  group(s: number, u: number, n: number, spread = 1.6) {
    n = Math.max(QUALITY.crowd < 1 && Math.random() > QUALITY.crowd ? 0 : 1, Math.round(n * QUALITY.crowd));
    const at: [number, number][] = [], p = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      // not on top of each other, or with a lamp post through the middle of them
      for (let k = 0; k < 10; k++) {
        const a = s + (Math.random() - 0.5) * spread * (2 + k * 0.2), b = u + (Math.random() - 0.5) * spread * (1 + k * 0.1);
        toWorld(a, b, 0, p);
        if (at.some(([x, z]) => (x - p.x) ** 2 + (z - p.z) ** 2 < 0.55)) continue;
        if (G.destruction.parts.some((q) => (q.mesh.position.x - p.x) ** 2 + (q.mesh.position.z - p.z) ** 2 < 0.5)) continue;
        at.push([p.x, p.z]);
        this.tourist(a, b);
        break;
      }
    }
  }

  pigeons(s: number, u: number, n = 7, gulls = false) {
    n = Math.max(2, Math.round(n * QUALITY.crowd));
    this.flocks.push(new Flock(s, u, n, gulls));
  }

  update(dt: number, trolleyPos: THREE.Vector3, trolleyVel: THREE.Vector3) {
    const near = (x: number, z: number, r: number) => (x - trolleyPos.x) ** 2 + (z - trolleyPos.z) ** 2 < r * r;
    for (const t of this.tourists) {
      const p = t.body.translation();
      if (near(p.x, p.z, 60)) t.update(dt, trolleyPos, trolleyVel);
    }
    for (const f of this.flocks) if (near(f.center.x, f.center.z, 40)) f.update(dt, trolleyPos);
  }

  private dressed = 0;

  sync(dt: number) {
    for (const t of this.tourists) {
      t.sync(dt);
      t.ensureLod();
    }
    if (++this.dressed === 4) emptyWardrobe();
  }

  dispose() {
    this.tourists.forEach((t) => t.dispose());
    this.flocks.forEach((f) => f.dispose());
  }
}

export { toRoad };
