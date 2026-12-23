import * as THREE from 'three';
import {
  CHAIR_SEAT,
  COFFEE,
  DESK_SIZE,
  PARTITIONS,
  type ChairDef,
  type DeskDef,
  doorTravel,
  LEAF_GAP,
  type DoorDef,
  type OfficePlan,
  type PartitionDef,
} from './plan.ts';
import { GLASS_CLEARANCE, NavGrid } from './nav.ts';
import { BoardDisplay, ScreenDisplay } from './screen.ts';
import { clamp, damp, Spring, smoothstep, wrapAngle } from '../util/math.ts';
import { buildMug } from '../props/mug.ts';

/**
 * État vivant du décor : ce que les avatars manipulent (chaises, portes, ascenseur,
 * écrans, lampes, machine à café, tasses, tableau de réunion). Les composants 3D
 * lisent cet état à chaque image.
 */
export type SoundCue = 'ding' | 'step' | 'key' | 'brew' | 'sip' | 'chair' | 'pop' | 'door' | 'gong' | 'alarm' | 'chime' | 'note';

export interface SoundEvent {
  cue: SoundCue;
  at: THREE.Vector3;
  gain: number;
}

/** Distance minimale entre le pied d'une chaise et une personne debout (centre à centre). */
const CHAIR_GAP = 0.3;

export class Chair {
  readonly def: ChairDef;
  pos: THREE.Vector3;
  yaw: number;
  targetYaw: number;
  targetPos: THREE.Vector3;
  /** Pivoter d'abord puis rouler (en s'installant), ou l'inverse (en se levant). */
  order: 'swivelFirst' | 'rollFirst' = 'swivelFirst';
  /** La personne à qui la chaise est attribuée : elle seule peut la voir rouler vers elle. */
  occupant: string | null = null;
  /** On veut tirer la chaise : elle attend que personne ne passe derrière elle. */
  pullWanted = false;
  readonly seatHeight = CHAIR_SEAT.top;

  constructor(def: ChairDef) {
    this.def = def;
    this.pos = new THREE.Vector3(def.idle.x, 0, def.idle.z);
    this.yaw = def.idle.yaw;
    this.targetYaw = def.idle.yaw;
    this.targetPos = this.pos.clone();
  }

  /** Point d'ancrage de l'assise, en coordonnées monde. */
  anchor(out = new THREE.Vector3()) {
    return out.set(this.pos.x, this.seatHeight, this.pos.z);
  }

  get settled() {
    return Math.abs(wrapAngle(this.targetYaw - this.yaw)) < 0.02 && this.pos.distanceTo(this.targetPos) < 0.006;
  }

  workPos() {
    return new THREE.Vector3(this.def.work.x, 0, this.def.work.z);
  }

  restPos() {
    return new THREE.Vector3(this.def.rest.x, 0, this.def.rest.z);
  }

  idlePos() {
    return new THREE.Vector3(this.def.idle.x, 0, this.def.idle.z);
  }

  /** Range la chaise (sous la table ou contre le bureau) quand personne ne s'en sert. */
  tidy() {
    this.pullWanted = false;
    this.order = 'swivelFirst';
    this.targetYaw = this.def.idle.yaw;
    this.targetPos.copy(this.idlePos());
  }

  /** Place la chaise au poste, sans transition (scène qui démarre). */
  snapToWork() {
    this.pullWanted = false;
    this.pos.copy(this.workPos());
    this.targetPos.copy(this.pos);
    this.yaw = this.targetYaw = this.def.work.yaw;
  }

  /** Tirer la chaise pour s'asseoir, dès que le passage derrière elle est libre. */
  pull() {
    this.pullWanted = true;
  }

  update(dt: number, people: World['actors'] = []) {
    if (this.pullWanted) {
      const rest = this.def.rest;
      const passing = people.some((p) => p.id !== this.occupant && p.visible && p.walking && Math.hypot(p.pos.x - rest.x, p.pos.z - rest.z) < 0.75);
      if (!passing) {
        this.pullWanted = false;
        this.order = 'swivelFirst';
        this.targetPos.set(rest.x, 0, rest.z);
        this.targetYaw = this.def.approachYaw;
      }
    }
    const yawErr = Math.abs(wrapAngle(this.targetYaw - this.yaw));
    const posErr = this.pos.distanceTo(this.targetPos);
    const canSwivel = this.order === 'swivelFirst' || posErr < 0.02;
    const canRoll = this.order === 'rollFirst' || yawErr < 0.25;
    if (canSwivel) {
      // Rotation à vitesse limitée, départ et arrivée en douceur.
      const err = wrapAngle(this.targetYaw - this.yaw);
      const max = 2.6 * dt * smoothstep(0, 0.5, Math.abs(err) + 0.08);
      this.yaw += clamp(err * 5 * dt, -max, max);
    }
    if (canRoll) {
      const x = damp(this.pos.x, this.targetPos.x, 4.5, dt);
      const z = damp(this.pos.z, this.targetPos.z, 4.5, dt);
      // Une chaise ne roule pas dans les jambes de quelqu'un qui passe : elle attend.
      const inTheWay = people.some(
        (p) =>
          p.id !== this.occupant &&
          p.visible &&
          !p.tucked &&
          Math.hypot(p.pos.x - x, p.pos.z - z) < CHAIR_GAP &&
          Math.hypot(p.pos.x - x, p.pos.z - z) < Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z),
      );
      if (!inTheWay) {
        this.pos.x = x;
        this.pos.z = z;
      }
    }
  }
}

/** Tasse d'un poste : sur le bureau, dans une main, ou sous la machine à café. */
export class Mug {
  readonly object: THREE.Group;
  private readonly coffee: THREE.Mesh;
  private amount = 0;
  place: 'desk' | 'machine' | 'hand' = 'desk';
  holder: string | null = null;
  constructor(color: string, accent: string) {
    const mug = buildMug(color, accent);
    this.object = mug.object;
    this.coffee = mug.coffee;
  }

  get fill() {
    return this.amount;
  }

  set fill(value: number) {
    this.amount = clamp(value, 0, 1);
    this.coffee.visible = this.amount > 0;
    this.coffee.position.y = 0.013 + this.amount * 0.047;
  }
}

export class Desk {
  folders: string[] = [];
  readonly def: DeskDef;
  readonly chair: Chair;
  readonly screen: ScreenDisplay;
  readonly mug: Mug;
  screenGlow = 0;
  lamp = 0;
  lampTarget = 0;
  owner: string | null = null;
  /** Le poste n'existe que si son employé fait partie de l'effectif à cet instant. */
  shown = true;
  /** Apparition du poste (0 → 1), avec un léger rebond à l'arrivée d'une recrue. */
  appear = 1;
  /** Une note attend son destinataire : un post-it sur l'écran. */
  note = false;

  constructor(def: DeskDef, accent: string, mugColor: string) {
    this.def = def;
    this.chair = new Chair(def.chair);
    this.screen = new ScreenDisplay(accent);
    this.mug = new Mug(mugColor, accent);
    this.mug.object.position.copy(this.mugSpot());
    this.mug.object.rotation.y = def.yaw - 0.3;
  }

  /** Point du repère du bureau (la personne est côté +Z local) vers le monde. */
  toWorld(lx: number, ly: number, lz: number, out = new THREE.Vector3()) {
    const c = Math.cos(this.def.yaw);
    const s = Math.sin(this.def.yaw);
    return out.set(this.def.x + lx * c + lz * s, ly, this.def.z - lx * s + lz * c);
  }

  keyboard() {
    return this.toWorld(0, DESK_SIZE.height + 0.02, DESK_SIZE.depth / 2 - 0.075);
  }

  screenCenter() {
    return this.toWorld(0, DESK_SIZE.height + 0.25, -0.12);
  }

  mugSpot() {
    return this.toWorld(0.36, DESK_SIZE.height, DESK_SIZE.depth / 2 - 0.12);
  }
}

export class Door {
  readonly def: DoorDef;
  readonly partition: PartitionDef;
  readonly open = new Spring(0);
  target = 0;
  private holdOpen = 0;
  /** Quelqu'un dont le trajet passe par cette porte arrive : elle s'ouvre avant lui. */
  private wanted = 0;
  readonly center: THREE.Vector3;
  /** Passage dans un seul sens à la fois : ceux d'en face attendent leur tour. */
  claim: { dir: number; ids: Set<string>; t: number } | null = null;

  constructor(partition: PartitionDef, def: DoorDef) {
    this.partition = partition;
    this.def = def;
    this.center =
      partition.along === 'x'
        ? new THREE.Vector3(def.center, 0, partition.at)
        : new THREE.Vector3(partition.at, 0, def.center);
  }

  /** Appelé par un avatar dont le trajet passe par la porte. */
  request() {
    this.wanted = 0.5;
  }

  /** Coordonnée le long de la cloison, et distance signée au plan de la cloison. */
  local(p: THREE.Vector3) {
    const x = this.partition.along === 'x';
    return { along: x ? p.x : p.z, normal: (x ? p.z : p.x) - this.partition.at };
  }

  /** Portion de la cloison couverte par le vantail coulissant, à l'instant présent. */
  leafSpan(): [number, number] {
    const shift = this.def.slide * clamp(this.open.value, 0, 1) * doorTravel(this.def);
    return [this.def.center - this.def.width / 2 + shift, this.def.center + this.def.width / 2 + shift];
  }

  /**
   * La porte s'ouvre pour ceux qui vont la franchir et ne se referme jamais sur
   * quelqu'un qui est dans l'encadrement.
   */
  update(dt: number, positions: THREE.Vector3[]) {
    if (this.claim) {
      this.claim.t += dt;
      if (this.claim.t > 6 || this.claim.ids.size === 0) this.claim = null;
    }
    this.wanted -= dt;
    const inDoorway = positions.some((p) => {
      const l = this.local(p);
      return Math.abs(l.normal) < 0.45 && Math.abs(l.along - this.def.center) < this.def.width / 2 + 0.2;
    });
    if (this.wanted > 0 || inDoorway) this.holdOpen = 0.6;
    else this.holdOpen -= dt;
    this.target = this.holdOpen > 0 ? 1 : 0;
    this.open.update(this.target, 6.5, dt);
  }
}

/**
 * Ambiance générale, pilotée par le journal : lumières allumées pendant la journée,
 * rouge pendant une crise, tamisées pendant une pause. Toujours en fondu.
 */
export class Ambience {
  readonly lights = new Spring(0);
  readonly crisis = new Spring(0);
  readonly dim = new Spring(0);
  lightsTarget = 0;
  crisisTarget = 0;
  dimTarget = 0;
  update(dt: number) {
    this.lights.update(this.lightsTarget, 1.1, dt);
    this.crisis.update(this.crisisTarget, 2.2, dt);
    this.dim.update(this.dimTarget, 2.5, dt);
  }
  snap() {
    this.lights.snap(this.lightsTarget);
    this.crisis.snap(this.crisisTarget);
    this.dim.snap(this.dimTarget);
  }
}

export interface WorldOptions {
  accent: string;
  plan: OfficePlan;
  goal: { title: string; detail: string; progress: number };
}

export class World {
  pages: import('@bureau/shared').Skill[] = [];
  pending = 0;
  handouts = new Map<string,{chair:number;start:number}>();
  deliveryHand: THREE.Object3D | null = null;
  journalTime = 0;
  time = 0;
  readonly plan: OfficePlan;
  readonly nav: NavGrid;
  readonly accent: string;
  readonly desks: Desk[];
  readonly leadDesk: Desk;
  readonly adminDesk: Desk;
  readonly meetingChairs: Chair[];
  /** Toutes les chaises à roulettes. */
  readonly chairs: Chair[];
  readonly doors: Door[];
  readonly board: BoardDisplay;
  readonly goalBoard: BoardDisplay;
  elevatorOpen = new Spring(0);
  elevatorTarget = 0;
  brewingMug: Mug | null = null;
  get coffeeBrewing() {
    return this.brewingMug !== null;
  }
  coffeeSteam = 0;
  /** Tasse posée sous la machine (une seule personne à la fois). */
  machineBusyBy: string | null = null;
  sounds: SoundEvent[] = [];
  readonly ambience = new Ambience();
  /** Positions des avatars visibles (portes, éclairage). */
  private positions: THREE.Vector3[] = [];
  /** Contrôle qualité : images où un avatar touche un vantail de porte (doit rester à 0). */
  doorClips = 0;
  /** Avatars présents (évitement mutuel). */
  actors: {
    id: string;
    pos: THREE.Vector3;
    vel: THREE.Vector3;
    yaw: number;
    /** Échelle de la figurine. */
    s: number;
    posture: string;
    /** Assis à sa place, hors des allées. */
    tucked: boolean;
    /** Celui qui l'empêche d'avancer en ce moment, s'il y en a un. */
    blockedBy: string | null;
    visible: boolean;
    walking: boolean;
  }[] = [];

  constructor(opts: WorldOptions) {
    this.plan = opts.plan;
    this.accent = opts.accent;
    this.nav = new NavGrid(opts.plan);
    const mugColors = ['#f3ece2', '#f0b44c', '#e8846b', '#9fc7b8', '#c9b8f0', '#f3ece2', '#f0b44c', '#e8846b', '#9fc7b8'];
    this.leadDesk = new Desk(opts.plan.leadDesk, opts.accent, '#2c2838');
    this.adminDesk = new Desk(opts.plan.adminDesk, opts.accent, '#56606e');
    this.desks = opts.plan.desks.map((d, i) => new Desk(d, opts.accent, mugColors[i % mugColors.length]!));
    this.meetingChairs = opts.plan.meetingChairs.map((c) => new Chair(c));
    this.chairs = [this.leadDesk.chair, this.adminDesk.chair, ...this.desks.map((d) => d.chair), ...this.meetingChairs];
    this.doors = PARTITIONS.filter((p) => p.door).map((p) => new Door(p, p.door!));
    this.board = new BoardDisplay(opts.accent, 'reunion');
    this.goalBoard = new BoardDisplay(opts.accent, 'objectif');
    this.goalBoard.setGoal(opts.goal.title, opts.goal.detail, opts.goal.progress);
  }

  get allDesks() {
    return [this.leadDesk, ...this.desks, this.adminDesk];
  }

  /** Emplacement de la tasse sous la machine à café. */
  static mugMachineSpot() {
    return new THREE.Vector3(COFFEE.x - 0.16, COFFEE.height + 0.022, COFFEE.z - 0.04 + COFFEE.spoutZ);
  }

  /** Bouton de la machine à café. */
  static coffeeButton() {
    return new THREE.Vector3(COFFEE.x - 0.08, COFFEE.height + 0.25, COFFEE.z + 0.07);
  }

  emit(cue: SoundCue, at: THREE.Vector3, gain = 1) {
    if (this.sounds.length < 64) this.sounds.push({ cue, at: at.clone(), gain });
  }

  setPositions(p: THREE.Vector3[]) {
    this.positions = p;
  }

  update(dt: number) {
    this.time += dt;
    this.ambience.update(dt);
    this.elevatorOpen.update(this.elevatorTarget, 8, dt);
    for (const d of this.allDesks) {
      d.appear = damp(d.appear, d.shown ? 1 : 0, 5, dt);
      if (Math.abs(d.appear - (d.shown ? 1 : 0)) < 0.002) d.appear = d.shown ? 1 : 0;
      if (d.mug.place === 'desk') d.mug.object.visible = d.appear > 0.6;
      d.chair.update(dt, this.actors);
      d.lamp = damp(d.lamp, d.lampTarget, 3, dt);
      d.screenGlow = damp(d.screenGlow, d.screen.mode === 'off' ? 0 : 1, 4, dt);
      d.screen.update(this.time);
    }
    for (const c of this.meetingChairs) c.update(dt, this.actors);
    for (const door of this.doors) {
      const before = door.target;
      door.update(dt, this.positions);
      if (door.target !== before) this.emit('door', door.center, 0.5);
      // Distance au vantail, y compris les coins du cadre de 34 mm d'épaisseur.
      const [a0, a1] = door.leafSpan();
      for (const p of this.positions) {
        const l = door.local(p);
        const across = Math.max(0, Math.abs(l.normal - door.def.side * LEAF_GAP) - 0.017);
        const beyond = Math.max(0, a0 - l.along, l.along - a1);
        if (across * across + beyond * beyond < GLASS_CLEARANCE ** 2) this.doorClips++;
      }
    }
    if (this.brewingMug) {
      this.brewingMug.fill += dt / 3.2;
      this.coffeeSteam = damp(this.coffeeSteam, 1, 2, dt);
      if (this.brewingMug.fill >= 1) this.brewingMug = null;
    } else {
      this.coffeeSteam = damp(this.coffeeSteam, 0, 0.6, dt);
    }
    this.board.update(dt);
    this.goalBoard.update(dt);
  }
}
