import * as THREE from 'three';
import { MOODS, type BaseMood, type Mood } from '@bureau/shared';
import type { Appearance } from './appearance.ts';
import { buildRig, DIMS, PELVIS_STAND, type Limb, type Rig } from './rig.ts';
import { Gait } from './gait.ts';
import { createTwoBoneResult, handQuat, solveTwoBone } from './ik.ts';
import {
  clamp,
  damp,
  dampAngle,
  easeInOutSine,
  forwardFromYaw,
  hashString,
  lerp,
  rng,
  saturate,
  smoothNoise,
  smoothstep,
  Spring,
  SpringVec3,
  wrapAngle,
} from '../util/math.ts';
import { roundedBox } from '../util/geometry.ts';
import { glow, mat } from '../util/materials.ts';
import type { World } from '../world/world.ts';
import type { NavAvoid } from '../world/nav.ts';

/**
 * Un employé à l'écran. Il reçoit des tâches de haut niveau (aller à, s'asseoir,
 * taper, parler, boire) et en déduit seul les gestes : jamais de téléportation,
 * toujours des transitions fondues.
 */
export type Posture = 'stand' | 'sitDown' | 'seated' | 'standUp';
export type ActivityId =
  | 'typing'
  | 'thinking'
  | 'talking'
  | 'listening'
  | 'reading'
  | 'cheer'
  | 'sleeping'
  | 'stretch'
  | 'raiseHand'
  | 'slump'
  | 'success';
const ACTIVITIES: ActivityId[] = ['typing', 'thinking', 'talking', 'listening', 'reading', 'cheer', 'sleeping', 'stretch', 'raiseHand', 'slump', 'success'];
/** Icône au-dessus de la tête : résultat d'une action, ou demande à l'actionnaire. */
export type HeadIcon = 'done' | 'failed' | 'login' | 'approval' | 'help' | null;
/** Gestes dont les mains visent un point du monde (clavier, bureau) : recalculés après les matrices. */
const WORLD_ARMS: ActivityId[] = ['typing', 'sleeping'];

export interface Seat {
  id: string;
  anchor(out: THREE.Vector3): THREE.Vector3;
  yaw(): number;
  /** Distance du point d'assise au point où l'on se tient debout, dos au siège. */
  standOffset: number;
  /** Avant de s'asseoir (ex. la chaise pivote vers l'arrivant). */
  prepare?(): void;
  /** Quand on arrive tout près : la chaise se tire seulement à ce moment-là, pour ne pas barrer l'allée. */
  pull?(): void;
  /** Position et orientation que le siège aura à l'arrivée (après prepare). */
  plannedAnchor?(out: THREE.Vector3): THREE.Vector3;
  plannedYaw?(): number;
  /** Une fois assis ; renvoie vrai quand le siège a fini de bouger. */
  settled?(): boolean;
  afterSit?(): void;
  beforeStand?(): void;
  afterStand?(): void;
  /** Point regardé quand on tape (écran). */
  screen?: THREE.Vector3;
  keyboard?: THREE.Vector3;
  /** Une touche frappée : le document avance d'un caractère à l'écran. */
  onKey?(): void;
}

interface ArmTarget {
  pos: THREE.Vector3;
  rot: THREE.Quaternion;
  pole: THREE.Vector3;
}

const mkArm = (): ArmTarget => ({ pos: new THREE.Vector3(), rot: new THREE.Quaternion(), pole: new THREE.Vector3() });

function copyArm(a: ArmTarget, b: ArmTarget) {
  a.pos.copy(b.pos);
  a.rot.copy(b.rot);
  a.pole.copy(b.pole);
}

function blendArm(a: ArmTarget, b: ArmTarget, t: number) {
  if (t <= 0) return;
  a.pos.lerp(b.pos, t);
  a.rot.slerp(b.rot, t);
  a.pole.lerp(b.pole, t);
}

interface UpperPose {
  spinePitch: number;
  spineYaw: number;
  spineRoll: number;
  chestPitch: number;
  chestYaw: number;
  headPitch: number;
  headYaw: number;
  headRoll: number;
  arms: [ArmTarget, ArmTarget];
  /** Poids du suivi du regard. */
  look: number;
  smile: number;
  /** Moue (mauvaise nouvelle) : remplace le sourire. */
  frown: number;
  browUp: number;
  browIn: number;
  /** Sourcils relevés au milieu (tristesse, inquiétude). */
  browSad: number;
  eyeClose: number;
}

function mkUpper(): UpperPose {
  return {
    spinePitch: 0,
    spineYaw: 0,
    spineRoll: 0,
    chestPitch: 0,
    chestYaw: 0,
    headPitch: 0,
    headYaw: 0,
    headRoll: 0,
    arms: [mkArm(), mkArm()],
    look: 1,
    smile: 1,
    frown: 0,
    browUp: 0,
    browIn: 0,
    browSad: 0,
    eyeClose: 0,
  };
}

function blendUpper(a: UpperPose, b: UpperPose, t: number, arms: [boolean, boolean] = [true, true]) {
  if (t <= 0) return;
  a.spinePitch = lerp(a.spinePitch, b.spinePitch, t);
  a.spineYaw = lerp(a.spineYaw, b.spineYaw, t);
  a.spineRoll = lerp(a.spineRoll, b.spineRoll, t);
  a.chestPitch = lerp(a.chestPitch, b.chestPitch, t);
  a.chestYaw = lerp(a.chestYaw, b.chestYaw, t);
  a.headPitch = lerp(a.headPitch, b.headPitch, t);
  a.headYaw = lerp(a.headYaw, b.headYaw, t);
  a.headRoll = lerp(a.headRoll, b.headRoll, t);
  a.look = lerp(a.look, b.look, t);
  a.smile = lerp(a.smile, b.smile, t);
  a.frown = lerp(a.frown, b.frown, t);
  a.browUp = lerp(a.browUp, b.browUp, t);
  a.browIn = lerp(a.browIn, b.browIn, t);
  a.browSad = lerp(a.browSad, b.browSad, t);
  a.eyeClose = lerp(a.eyeClose, b.eyeClose, t);
  if (arms[0]) blendArm(a.arms[0], b.arms[0], t);
  if (arms[1]) blendArm(a.arms[1], b.arms[1], t);
}

function copyUpper(a: UpperPose, b: UpperPose) {
  blendUpper(a, b, 1);
  copyArm(a.arms[0], b.arms[0]);
  copyArm(a.arms[1], b.arms[1]);
}

/** Geste de bras scripté (attraper une tasse, appuyer sur un bouton…). */
interface HandStep {
  /** Cible en coordonnées monde (évaluée à chaque image : elle peut bouger). */
  to?: () => { pos: THREE.Vector3; finger: THREE.Vector3; palm: THREE.Vector3; pole?: THREE.Vector3; space?: 'world' | 'chest' };
  dur: number;
  call?: () => void;
}

interface HandJob {
  steps: HandStep[];
  index: number;
  t: number;
  from: ArmTarget;
  current: ArmTarget;
  /** Garder la dernière pose à la fin (porter un objet). */
  keep: boolean;
  weight: number;
  done: boolean;
}

type Task =
  | { kind: 'walk'; x: number; z: number; yaw: number | null; run?: boolean; near?: () => void; nearDone?: boolean }
  | { kind: 'face'; yaw: number }
  | { kind: 'sit'; seat: Seat; run?: boolean }
  | { kind: 'stand' }
  | { kind: 'wait'; t: number }
  | { kind: 'until'; test: () => boolean }
  | { kind: 'do'; fn: () => void };

/** Distance minimale entre deux figurines (centre à centre), et distance où l'on s'arrête pour céder le passage. */
const BODY_GAP = 0.3;
const YIELD_GAP = 0.36;
/** Distance minimale entre une figurine et le pied d'une chaise (centre à centre). */
const CHAIR_GAP = 0.29;
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _m1 = new THREE.Matrix4();
const _e = new THREE.Euler();
const ikRes = createTwoBoneResult();
const _zAxis = new THREE.Vector3(0, 0, 1);
const VOWELS = 'aeiouyàâäéèêëîïôöùûüœ';

export class Actor {
  readonly id: string;
  readonly look: Appearance;
  readonly rig: Rig;
  readonly world: World;
  readonly s: number;
  private rand: () => number;
  private seed: number;

  // Placement
  pos = new THREE.Vector3();
  yaw = 0;
  vel = new THREE.Vector3();
  private speed = 0;
  private targetYaw: number | null = null;
  posture: Posture = 'stand';
  private postureT = 0;
  seat: Seat | null = null;
  private standSpot = new THREE.Vector3();
  private standYaw = 0;

  // Déplacement
  private path: THREE.Vector3[] | null = null;
  private pathLens: number[] = [];
  private pathTotal = 0;
  private pathS = 0;
  private arriveYaw: number | null = null;
  private running = false;
  /** Course, en fondu (0 = marche, 1 = course). */
  private runW = 0;
  gait: Gait;
  /** Décalage latéral pour éviter les autres (m, vers la gauche du trajet). */
  private sideOffset = new Spring(0);
  private waitingDoor: string | null = null;
  /** Destination du trajet en cours, pour le recalculer autour de quelqu'un d'immobile. */
  private pathTarget = new THREE.Vector3();
  /** Temps passé bloqué par quelqu'un, et délai avant de pouvoir recalculer le trajet. */
  private stuckT = 0;
  private replanT = 0;
  /** Même chose face à une chaise tirée. */
  private chairBlockT = 0;
  private chairReplanT = 0;
  blockedBy: string | null = null;
  /** Celui à qui l'on cède le passage en ce moment. */
  private yieldTo: World['actors'][number] | null = null;
  /** Pas de côté pour laisser passer quelqu'un : la destination à reprendre ensuite. */
  private detour: { x: number; z: number; yaw: number | null; until: number } | null = null;

  // Tâches
  private tasks: Task[] = [];
  private taskStarted = false;
  private waitLeft = 0;

  // Activités
  activity: ActivityId | null = null;
  private weights: Record<ActivityId, number> = {
    typing: 0,
    thinking: 0,
    talking: 0,
    listening: 0,
    reading: 0,
    cheer: 0,
    sleeping: 0,
    stretch: 0,
    raiseHand: 0,
    slump: 0,
    success: 0,
  };
  /** Icône au-dessus de la tête (lue par la pastille). */
  icon: HeadIcon = null;
  /** Une note attend sur son écran (post-it). */
  noteWaiting = false;
  /** Ce qu'il fait en ce moment (fiche). */
  taskLabel: string | null = null;
  /** Hochement de tête « oui » : impulsions restantes. */
  private nodPulses = 0;
  private nodTimer = 0;
  private nodYesS = new Spring();
  private handJobs: [HandJob | null, HandJob | null] = [null, null];
  lookTarget: THREE.Vector3 | null = null;
  private lookPoint = new SpringVec3();
  private lookYaw = new Spring();
  private lookPitch = new Spring();
  private lookWeight = 0;
  talkTo: Actor | null = null;

  // Humeur : un emoji à côté du prénom, avec sa raison (lisible au survol).
  mood: Mood = 'content';
  moodReason = 'Le travail avance normalement.';
  /** Change à chaque nouvelle humeur : la pastille la met en avant un instant. */
  moodStamp = 0;
  private baseMood: BaseMood = 'content';
  private baseReason = 'Le travail avance normalement.';
  private moodLeft = 0;
  /** Expressions liées à l'humeur, fondues (tristesse, inquiétude, joie, fatigue). */
  private moodW = { sad: 0, worry: 0, joy: 0, tired: 0 };
  /** Bâillement en cours (secondes écoulées), -1 sinon. */
  private yawnT = -1;
  /** Côté où la tête se pose pour dormir. */
  private sleepSide: 1 | -1;

  // Parole
  speech: { text: string; shown: number; t: number; hold: number } | null = null;
  private mouthOpen = 0;
  private mouthTarget = 0;
  private gestureT = 0;
  private gesture = 0;
  private gestureArms: [ArmTarget, ArmTarget] = [mkArm(), mkArm()];
  private gestureSmooth: [SpringVec3, SpringVec3] = [new SpringVec3(), new SpringVec3()];
  private nod = new Spring();

  // Frappe
  private tapTimers: [number, number] = [0, 0];
  private tapDepth: [number, number] = [0, 0];
  private tapSide: [number, number] = [0, 0];
  typingRate = 9;

  // Visage
  private blinkT = 2;
  private blink = 0;
  private blinkPhase = -1;
  private browUp = 0;
  private browSadS = 0;
  private frownS = 0;
  private eyeCloseS = 0;

  // État lissé
  private pelvisY = new Spring(PELVIS_STAND);
  private upper = mkUpper();
  private tmpPose = mkUpper();
  private seatedFeetBlend = 0;
  private t = 0;
  /** Glissement mesuré des pieds en appui (contrôle qualité). */
  footSlide = 0;
  private plantedRef: [THREE.Vector3 | null, THREE.Vector3 | null] = [null, null];
  carried: THREE.Object3D | null = null;
  visible = true;
  /** Tablette de lecture, tenue par la main gauche. */
  private tablet: THREE.Group;

  constructor(look: Appearance, world: World, x: number, z: number, yaw: number) {
    this.id = look.id;
    this.look = look;
    this.world = world;
    this.s = look.scale;
    this.seed = hashString(look.id);
    this.sleepSide = this.seed % 2 ? 1 : -1;
    this.rand = rng(this.seed);
    this.rig = buildRig(look);
    this.pos.set(x, 0, z);
    this.yaw = yaw;
    this.gait = new Gait(this.pos, yaw, { stanceHalf: 0.062, stepHeight: 0.9 + look.energy * 0.4, scale: this.s });
    this.gait.onStep = (f) => {
      if (this.visible) this.world.emit('step', f.ankle, 0.5 + this.speed);
    };
    this.blinkT = 1 + this.rand() * 3;
    this.lookPoint.snap(new THREE.Vector3(x, 0.8, z + 2));
    this.tablet = buildTablet(look.color);
    this.tablet.visible = false;
    this.rig.chest.add(this.tablet);
  }

  // ---------------------------------------------------------------------------
  // Tâches de haut niveau
  // ---------------------------------------------------------------------------
  get busy() {
    return this.tasks.length > 0;
  }

  clearTasks() {
    this.tasks.length = 0;
    this.taskStarted = false;
    this.detour = null;
  }

  walkTo(x: number, z: number, yaw: number | null = null, run = false) {
    this.tasks.push({ kind: 'walk', x, z, yaw, run });
    return this;
  }
  face(yaw: number) {
    this.tasks.push({ kind: 'face', yaw });
    return this;
  }
  sitOn(seat: Seat, run = false) {
    this.tasks.push({ kind: 'sit', seat, run });
    return this;
  }
  standUp() {
    this.tasks.push({ kind: 'stand' });
    return this;
  }
  wait(t: number) {
    this.tasks.push({ kind: 'wait', t });
    return this;
  }
  until(test: () => boolean) {
    this.tasks.push({ kind: 'until', test });
    return this;
  }
  then(fn: () => void) {
    this.tasks.push({ kind: 'do', fn });
    return this;
  }

  private sipW = 0;
  private sipTarget = 0;
  /** Gorgée : la tête bascule en arrière, les yeux se ferment. */
  setActivityOverlay(_name: 'sip', on: boolean) {
    this.sipTarget = on ? 1 : 0;
    return this;
  }

  setActivity(a: ActivityId | null) {
    this.activity = a;
    if (a === 'typing') this.tapTimers = [0.1, 0.18];
    return this;
  }

  say(text: string) {
    this.speech = { text, shown: 0, t: 0, hold: 1.6 };
    this.gestureT = 0;
    return this;
  }

  get speaking() {
    return !!this.speech && this.speech.shown < this.speech.text.length;
  }

  /**
   * Humeur passagère (bonne ou mauvaise nouvelle, temps fort…), avec sa raison.
   * Elle s'efface au bout de `seconds` ; le sommeil passe avant tout.
   */
  setMood(mood: Mood, reason: string, seconds = 45) {
    if (this.baseMood === 'endormi' && mood !== 'endormi') return this;
    // Même humeur, même raison : on la prolonge, sans la réannoncer.
    if (mood === this.mood && reason === this.moodReason) {
      this.moodLeft = Math.max(this.moodLeft, MOODS[mood].passing ? seconds : 0);
      return this;
    }
    this.mood = mood;
    this.moodReason = reason;
    this.moodLeft = MOODS[mood].passing ? seconds : 0;
    this.moodStamp++;
    return this;
  }

  /** Humeur décidée par le journal (la régie la recalcule à chaque instant). */
  showMood(mood: Mood, reason: string) {
    if (mood === this.mood && reason === this.moodReason) return this;
    this.mood = mood;
    this.moodReason = reason;
    this.moodLeft = 0;
    this.moodStamp++;
    return this;
  }

  /** Humeur de fond, donnée par le quota : bonne humeur, fatigue ou sommeil. */
  setBaseMood(mood: BaseMood, reason: string) {
    const changed = mood !== this.baseMood || reason !== this.baseReason;
    this.baseMood = mood;
    this.baseReason = reason;
    // Une humeur passagère reste jusqu'à son terme, sauf devant le sommeil.
    if (changed && (mood === 'endormi' || this.moodLeft <= 0)) {
      this.mood = mood;
      this.moodReason = reason;
      this.moodLeft = 0;
      this.moodStamp++;
    }
    return this;
  }

  /** Revenir à l'humeur de fond (le problème est réglé). */
  clearMood() {
    this.moodLeft = 0;
    if (this.mood !== this.baseMood || this.moodReason !== this.baseReason) {
      this.mood = this.baseMood;
      this.moodReason = this.baseReason;
      this.moodStamp++;
    }
    return this;
  }

  /** Hoche la tête pour dire oui (réponse reçue). */
  nodYes(times = 2) {
    this.nodPulses = times;
    this.nodTimer = 0;
    return this;
  }

  /** Un bâillement (fatigue) : tête en arrière, bouche grande ouverte, main devant. */
  yawn() {
    if (this.yawnT < 0) this.yawnT = 0;
    return this;
  }

  get yawning() {
    return this.yawnT >= 0;
  }

  private updateMood(dt: number) {
    if (this.moodLeft > 0) {
      this.moodLeft -= dt;
      if (this.moodLeft <= 0) this.clearMood();
    }
    const m = this.mood;
    const w = this.moodW;
    w.sad = damp(w.sad, m === 'decu' ? 1 : 0, 2.5, dt);
    w.worry = damp(w.worry, m === 'inquiet' ? 1 : 0, 2.5, dt);
    w.joy = damp(w.joy, m === 'ravi' || m === 'fete' ? 1 : 0, 2.5, dt);
    w.tired = damp(w.tired, m === 'fatigue' ? 1 : 0, 1.5, dt);
    if (this.yawnT >= 0) {
      this.yawnT += dt;
      if (this.yawnT > 2.4) this.yawnT = -1;
    }
    if (this.nodPulses > 0) {
      this.nodTimer -= dt;
      if (this.nodTimer <= 0) {
        this.nodYesS.velocity += 3.2;
        this.nodPulses--;
        this.nodTimer = 0.42;
      }
    }
    this.nodYesS.update(0, 13, dt);
  }

  /** Enveloppe du bâillement (0 → 1 → 0). */
  private get yawnEnv() {
    const t = this.yawnT;
    return t < 0 ? 0 : smoothstep(0, 0.6, t) * (1 - smoothstep(1.7, 2.4, t));
  }

  /** Lance un geste de bras scripté. */
  handJob(side: 1 | -1, steps: HandStep[], keep = false) {
    const i = side === 1 ? 0 : 1;
    const cur = this.handJobs[i];
    const from = mkArm();
    copyArm(from, cur ? cur.current : this.upper.arms[i]!);
    this.handJobs[i] = { steps, index: 0, t: 0, from, current: mkArm(), keep, weight: cur ? cur.weight : 0, done: false };
    copyArm(this.handJobs[i]!.current, from);
  }

  releaseHand(side: 1 | -1) {
    const job = this.handJobs[side === 1 ? 0 : 1];
    if (job) job.keep = false;
  }

  handBusy(side: 1 | -1) {
    const job = this.handJobs[side === 1 ? 0 : 1];
    return !!job && !job.done;
  }

  hand(side: 1 | -1) {
    return this.rig.hands[side === 1 ? 0 : 1];
  }

  /** Lâche ce que tiennent les mains (saut dans le temps : la scène se recale). */
  resetHands() {
    this.handJobs = [null, null];
    this.sipTarget = 0;
    this.yawnT = -1;
    this.nodPulses = 0;
    return this;
  }

  /** Assis sans transition (saut dans le temps). */
  snapSeated(seat: Seat) {
    const a = seat.anchor(_v1);
    this.placeAt(a.x, a.z, seat.yaw());
    this.seat = seat;
    this.posture = 'seated';
    return this;
  }

  /** Place l'avatar sans transition (apparition, ou saut dans le temps). */
  placeAt(x: number, z: number, yaw: number) {
    this.pos.set(x, 0, z);
    this.yaw = yaw;
    this.gait.snapTo(this.pos, yaw);
    this.path = null;
    this.posture = 'stand';
    this.seat = null;
    this.speed = 0;
    this.vel.set(0, 0, 0);
    this.targetYaw = null;
    this.detour = null;
    this.yieldTo = null;
    this.blockedBy = null;
    this.releaseDoor();
    // Un placement direct n'est pas un pied qui glisse.
    this.plantedRef = [null, null];
  }

  // ---------------------------------------------------------------------------
  // Mise à jour
  // ---------------------------------------------------------------------------
  update(dt: number) {
    this.t += dt;
    this.runTasks(dt);
    this.updateLocomotion(dt);
    this.updateMood(dt);
    this.updateSpeech(dt);
    this.updateWeights(dt);
    this.applyPose(dt);
  }

  private runTasks(dt: number) {
    const task = this.tasks[0];
    if (!task) return;
    // Une réunion interrompue peut renvoyer quelqu'un à sa chaise en plein lever.
    // Attendre que le siège ait repris son orientation libre avant de le préparer.
    if (this.posture === 'standUp' && (task.kind === 'sit' || task.kind === 'walk')) return;
    const first = !this.taskStarted;
    this.taskStarted = true;
    let done = false;
    switch (task.kind) {
      case 'walk': {
        if (this.posture !== 'stand') {
          // Se lever d'abord.
          this.tasks.unshift({ kind: 'stand' });
          this.taskStarted = false;
          return;
        }
        if (first) {
          this.running = !!task.run;
          this.detour = null;
          this.setPath(_v1.set(task.x, 0, task.z), task.yaw);
        }
        if (task.near && !task.nearDone && (this.path ? this.pathTotal - this.pathS : 0) < 0.9) {
          task.nearDone = true;
          task.near();
        }
        done = !this.path && !this.detour && this.gait.feet.every((f) => f.planted) && this.turnDone();
        break;
      }
      case 'face': {
        if (first) this.targetYaw = task.yaw;
        done = this.turnDone() && this.gait.feet.every((f) => f.planted && f.plantedTime > 0.05);
        break;
      }
      case 'sit': {
        const seat = task.seat;
        if (first) {
          seat.prepare?.();
          const a = seat.plannedAnchor ? seat.plannedAnchor(_v1) : seat.anchor(_v1);
          const yaw = seat.plannedYaw ? seat.plannedYaw() : seat.yaw();
          forwardFromYaw(yaw, _v2);
          // Aller devant le siège, se retourner, s'asseoir, attendre que le siège soit en place.
          this.tasks.splice(
            1,
            0,
            {
              kind: 'walk',
              x: a.x + _v2.x * seat.standOffset * this.s,
              z: a.z + _v2.z * seat.standOffset * this.s,
              yaw,
              run: task.run,
              near: seat.pull ? () => seat.pull!() : undefined,
            },
            { kind: 'until', test: () => (seat.settled?.() ?? true) && Math.abs(wrapAngle(seat.yaw() - this.yaw)) < 0.06 },
            { kind: 'do', fn: () => this.beginSit(seat) },
            { kind: 'until', test: () => this.posture === 'seated' },
            { kind: 'until', test: () => seat.settled?.() ?? true },
          );
        }
        done = true;
        break;
      }
      case 'stand': {
        if (this.posture === 'seated' && this.seat) {
          const seat = this.seat;
          seat.beforeStand?.();
          this.tasks.splice(
            1,
            0,
            { kind: 'until', test: () => seat.settled?.() ?? true },
            // Ne pas se lever sur quelqu'un qui passe devant le siège.
            { kind: 'until', test: () => this.standSpotClear(seat) },
            { kind: 'do', fn: () => this.beginStandUp(seat) },
            { kind: 'until', test: () => this.posture === 'stand' },
          );
        }
        done = true;
        break;
      }
      case 'wait': {
        if (first) this.waitLeft = task.t;
        this.waitLeft -= dt;
        done = this.waitLeft <= 0;
        break;
      }
      case 'until':
        done = task.test();
        break;
      case 'do':
        task.fn();
        done = true;
        break;
    }
    if (done) {
      this.tasks.shift();
      this.taskStarted = false;
    }
  }

  private turnDone() {
    return this.targetYaw === null || Math.abs(wrapAngle(this.targetYaw - this.yaw)) < 0.03;
  }

  private setPath(target: THREE.Vector3, yaw: number | null, avoid?: NavAvoid[]) {
    const pts = avoid ? this.world.nav.findPath(this.pos, target, avoid) : this.world.nav.findPath(this.pos, target);
    if (!pts) return false;
    this.pathTarget.set(target.x, 0, target.z);
    this.stuckT = 0;
    if (pts.length < 2 || pts[0]!.distanceTo(pts[pts.length - 1]!) < 0.02) {
      this.path = null;
      this.targetYaw = yaw;
      return true;
    }
    this.path = pts;
    // Le nouveau trajet part de la position réelle, écart d'évitement compris : on ne le
    // compte pas deux fois (sinon l'avatar ferait un petit saut de côté).
    this.sideOffset.snap(0);
    this.pathLens = [0];
    for (let i = 1; i < pts.length; i++) this.pathLens.push(this.pathLens[i - 1]! + pts[i]!.distanceTo(pts[i - 1]!));
    this.pathTotal = this.pathLens[this.pathLens.length - 1]!;
    this.pathS = 0;
    this.arriveYaw = yaw;
    this.targetYaw = null;
    return true;
  }

  private pathPoint(s: number, out: THREE.Vector3) {
    const pts = this.path!;
    if (s <= 0) return out.copy(pts[0]!);
    if (s >= this.pathTotal) return out.copy(pts[pts.length - 1]!);
    let i = 1;
    while (i < this.pathLens.length && this.pathLens[i]! < s) i++;
    const a = this.pathLens[i - 1]!;
    const b = this.pathLens[i]!;
    return out.copy(pts[i - 1]!).lerp(pts[i]!, (s - a) / Math.max(1e-6, b - a));
  }

  private updateLocomotion(dt: number) {
    const s = this.s;
    const walkSpeed = (0.62 + this.look.energy * 0.14) * s;
    // Une figurine de trois têtes court à petits pas rapides : à 1,05 m/s, ses jambes de 26 cm
    // suivent sans que le bassin s'écrase.
    const runSpeed = 1.05 * s;
    this.runW = damp(this.runW, this.running && this.posture === 'stand' && this.path ? 1 : 0, 5, dt);

    if (this.posture !== 'stand') this.blockedBy = null;
    if (this.posture === 'stand') {
      if (this.path) {
        const vmax = this.running ? runSpeed : walkSpeed;
        const remaining = this.pathTotal - this.pathS;
        // Accélération douce, arrivée freinée.
        const brake = Math.sqrt(2 * 1.25 * s * Math.max(0, remaining));
        const target = Math.min(vmax, brake + 0.04 * s);
        // Ne pas partir avant d'être à peu près tourné dans la bonne direction.
        this.pathPoint(Math.min(this.pathTotal, this.pathS + 0.25 * s), _v1);
        const far = _v1.distanceToSquared(this.pos) > 0.05 * 0.05 * s * s;
        const desired = far ? Math.atan2(_v1.x - this.pos.x, _v1.z - this.pos.z) : this.yaw;
        const err = Math.abs(wrapAngle(desired - this.yaw));
        const factor = 1 - smoothstep(0.7, 1.7, err);
        // La course démarre progressivement : la cadence des pas a le temps de suivre.
        const accel = target * factor > this.speed ? (this.running ? 1.5 : 2.6) * s : 4.5 * s;
        this.speed += clamp(target * factor - this.speed, -accel * dt, accel * dt);
        const turnRate = this.running ? 9 : 6.5;
        if (far) {
          const maxTurn = (this.speed > 0.1 * s ? 5.5 : 3.6) * dt;
          this.yaw += clamp(wrapAngle(desired - this.yaw) * (1 - Math.exp(-turnRate * dt)), -maxTurn, maxTurn);
        }
        // Évitement : on s'écarte, on ralentit, on attend son tour aux portes.
        const avoid = this.avoidance(remaining);
        if (avoid.slow < 1) this.speed = Math.min(this.speed, vmax * avoid.slow);
        if (avoid.cap < this.speed) this.speed = Math.max(0, avoid.cap);
        const prevS = this.pathS;
        const step = this.speed * dt;
        this.pathS = Math.min(this.pathTotal, this.pathS + step);
        // Direction du trajet au point courant (y compris tout au bout du trajet).
        const s0 = Math.max(0, Math.min(this.pathS, this.pathTotal - 0.08));
        this.pathPoint(s0, _v1);
        this.pathPoint(Math.min(this.pathTotal, s0 + 0.08), _v3);
        this.pathPoint(this.pathS, _v2);
        const tx = _v3.x - _v1.x;
        const tz = _v3.z - _v1.z;
        const tl = Math.hypot(tx, tz);
        if (tl > 1e-5) {
          const lx = tz / tl;
          const lz = -tx / tl;
          const want = this.freeOffset(_v2, lx, lz, avoid.offset);
          const actual = this.sideOffset.update(want, 5, dt);
          // Dans un virage, l'inertie du ressort peut encore pousser vers la vitre alors que la
          // cible est déjà revenue sur le trajet : on revient vite, mais sans sauter de côté.
          const free = this.freeOffset(_v2, lx, lz, actual);
          let safe = actual;
          if (free !== actual) {
            const maxStep = 0.9 * s * dt;
            safe = actual + clamp(free - actual, -maxStep, maxStep);
            this.sideOffset.snap(safe);
          }
          _v2.x += lx * safe;
          _v2.z += lz * safe;
        }
        // Pendant une attente, le décalage latéral peut évoluer sans que les pieds
        // bougent. Rattraper ce décalage à la reprise sans bondir de côté.
        const distance = this.pos.distanceTo(_v2);
        const maxStride = 1.2 * s * dt;
        if (distance > maxStride) _v2.lerp(this.pos, 1 - maxStride / distance);
        // Personne ne traverse personne : si ce pas nous rapproche trop de quelqu'un, on attend.
        // On est aussi arrêté quand on cède le passage à quelqu'un qui ne bouge pas.
        const collide = this.blocker(_v2);
        const blocker = collide ?? (avoid.cap < 0.02 && this.yieldTo && Math.hypot(this.yieldTo.vel.x, this.yieldTo.vel.z) < 0.05 ? this.yieldTo : null);
        this.blockedBy = blocker?.id ?? null;
        const chair = blocker ? null : this.chairInTheWay(_v2);
        if (chair) {
          this.pathS = prevS;
          this.speed = 0;
          _v2.copy(this.pos);
          this.unblockChair(chair, dt);
        } else {
          this.chairBlockT = 0;
          this.chairReplanT = 0;
        }
        if (blocker) {
          if (collide) {
            this.pathS = prevS;
            this.speed = 0;
            _v2.copy(this.pos);
          }
          this.stuckT += dt;
          this.replanT -= dt;
          // Quelqu'un d'arrêté nous barre la route : on le contourne, ou on s'écarte pour le laisser
          // passer. Face à face, l'ordre des noms désigne qui s'écarte d'abord ; l'autre essaie ensuite.
          const mutual = blocker.blockedBy === this.id;
          const wait = mutual && this.id < blocker.id ? 2.4 : 0.8;
          if (this.stuckT > wait && this.replanT <= 0) {
            this.replanT = 1.5;
            const other = blocker as unknown as Actor;
            const gap = Math.hypot(blocker.pos.x - this.pos.x, blocker.pos.z - this.pos.z);
            const around = () => this.setPath(_v1.copy(this.pathTarget), this.arriveYaw, [{ x: blocker.pos.x, z: blocker.pos.z, r: Math.min(0.42, gap - 0.03) }]);
            const before = this.path;
            if (mutual) {
              if (!this.sideStep(other)) around();
            } else if (!around()) this.sideStep(other);
            // Nouveau trajet : il part d'ici. On ne fait pas ce pas-ci, sinon on sauterait de côté.
            if (this.path !== before) _v2.copy(this.pos);
          }
        } else {
          this.stuckT = 0;
          this.replanT = 0;
        }
        this.vel.subVectors(_v2, this.pos).divideScalar(Math.max(dt, 1e-4)).setY(0);
        this.pos.copy(_v2);
        if (remaining <= 0.004 && this.speed < 0.15 * s && Math.abs(this.sideOffset.value) < 0.01) {
          if (this.detour) this.detour.until = this.t + 1.2;
          this.releaseDoor();
          this.sideOffset.snap(0);
          this.path = null;
          this.speed = 0;
          this.vel.set(0, 0, 0);
          this.targetYaw = this.arriveYaw;
          this.running = false;
        }
      } else {
        this.vel.set(0, 0, 0);
        this.speed = 0;
        this.blockedBy = null;
        // Après le pas de côté, on reprend sa route.
        if (this.detour && this.t >= this.detour.until) {
          const d = this.detour;
          this.detour = null;
          this.setPath(_v1.set(d.x, 0, d.z), d.yaw);
        }
        if (this.targetYaw !== null) {
          // Rotation sur place : vitesse limitée, les pieds suivent par petits pas. Le corps
          // n'avance pas plus vite que les pas : un pied en appui ne doit jamais glisser.
          const err = wrapAngle(this.targetYaw - this.yaw);
          const lag = Math.max(...this.gait.feet.map((f) => (f.planted ? Math.abs(wrapAngle(this.yaw + f.side * 0.08 - f.yaw)) : 0)));
          const maxRate = (lag > 0.5 ? 0.6 : 2.4) * dt;
          this.yaw += clamp(err * 6 * dt, -maxRate, maxRate);
          if (Math.abs(err) < 0.01) this.yaw = this.targetYaw;
        }
      }
      this.gait.update(dt, this.pos, this.yaw, this.vel, this.running);
    } else if (this.posture === 'sitDown' || this.posture === 'standUp') {
      this.postureT += dt;
      const dur = this.posture === 'sitDown' ? 1.0 : 0.95;
      if (this.postureT >= dur) {
        if (this.posture === 'sitDown') {
          this.posture = 'seated';
          this.seat?.afterSit?.();
        } else {
          this.posture = 'stand';
          this.pos.copy(this.standSpot);
          this.yaw = this.standYaw;
          this.seat?.afterStand?.();
          this.seat = null;
          this.gait.snapTo(this.pos, this.yaw);
          this.pelvisY.snap(PELVIS_STAND * this.s);
        }
      }
    }
    // Dès la dernière image de la descente, la racine doit être sur l'assise.
    // Sinon le bassin revient un instant au point de départ devant le siège.
    if (this.posture === 'seated' && this.seat) {
      this.seat.anchor(_v1);
      this.pos.set(_v1.x, 0, _v1.z);
      this.yaw = this.seat.yaw();
    }
  }

  private standWaitFrom = -1;

  /** Personne debout là où l'on va se lever (on attend au plus 4 s). */
  private standSpotClear(seat: Seat) {
    const a = seat.anchor(_v1);
    forwardFromYaw(seat.yaw(), _v2);
    const x = a.x + _v2.x * seat.standOffset * this.s;
    const z = a.z + _v2.z * seat.standOffset * this.s;
    for (const o of this.world.actors) {
      if (o.id === this.id || !o.visible || o.posture === 'seated') continue;
      if (Math.hypot(o.pos.x - x, o.pos.z - z) < (BODY_GAP + 0.06) * (this.s + o.s) * 0.5) {
        if (this.standWaitFrom < 0) this.standWaitFrom = this.t;
        return this.t - this.standWaitFrom > 4;
      }
    }
    this.standWaitFrom = -1;
    return true;
  }

  /**
   * Un pas de côté, hors du chemin que l'autre va prendre et sans se rapprocher de lui.
   * Renvoie faux s'il n'y a pas la place.
   */
  private sideStep(other: Actor) {
    const ahead: THREE.Vector3[] = [];
    if (other.path) {
      for (let s = other.pathS; s <= other.pathTotal; s += 0.1) ahead.push(other.pathPoint(s, new THREE.Vector3()));
      ahead.push(other.path[other.path.length - 1]!.clone());
    } else ahead.push(other.pos.clone());
    const gap = Math.hypot(other.pos.x - this.pos.x, other.pos.z - this.pos.z);
    // Le plus près possible : un pas de côté dans une allée large, ou reculer jusqu'au
    // croisement le plus proche dans un passage étroit.
    const spot = this.world.nav.nearestWhere(
      this.pos,
      [{ x: other.pos.x, z: other.pos.z, r: Math.max(0.05, gap - 0.03) }],
      (x, z) => {
        if (Math.hypot(other.pos.x - x, other.pos.z - z) < gap + 0.15) return false;
        for (const p of ahead) if (Math.hypot(p.x - x, p.z - z) < 0.45) return false;
        return true;
      },
    );
    if (!spot) return false;
    // Déjà écarté une première fois : on garde la vraie destination.
    const resume = this.detour ? { ...this.detour, until: Infinity } : { x: this.pathTarget.x, z: this.pathTarget.z, yaw: this.arriveYaw, until: Infinity };
    const ok = this.setPath(spot, null, [{ x: other.pos.x, z: other.pos.z, r: Math.max(0.05, gap - 0.03) }]);
    if (!ok) return false;
    this.detour = resume;
    return true;
  }

  /** Quelqu'un dont ce prochain pas nous rapprocherait à moins d'un corps ? */
  private blocker(next: THREE.Vector3) {
    for (const o of this.world.actors) {
      if (o.id === this.id || !o.visible || o.tucked) continue;
      const min = BODY_GAP * (this.s + o.s) * 0.5;
      const dNext = Math.hypot(o.pos.x - next.x, o.pos.z - next.z);
      if (dNext >= min) continue;
      const dNow = Math.hypot(o.pos.x - this.pos.x, o.pos.z - this.pos.z);
      if (dNext < dNow - 1e-5) return o;
    }
    return null;
  }

  /** Une chaise tirée (pas la sienne) que ce prochain pas frôlerait : on attend qu'elle se range. */
  private chairInTheWay(next: THREE.Vector3) {
    for (const c of this.world.chairs) {
      if (c.occupant === this.id) continue;
      const dNext = Math.hypot(c.pos.x - next.x, c.pos.z - next.z);
      if (dNext >= CHAIR_GAP * this.s) continue;
      if (dNext < Math.hypot(c.pos.x - this.pos.x, c.pos.z - this.pos.z) - 1e-5) return c;
    }
    return null;
  }

  /**
   * Une chaise tirée barre le passage (quelqu'un s'installe, ou vient de se lever) : on la
   * contourne si l'on peut ; sinon, une chaise libre se range sous la table ou le bureau.
   */
  private unblockChair(chair: World['chairs'][number], dt: number) {
    this.chairBlockT += dt;
    this.chairReplanT -= dt;
    if (this.chairBlockT > 1.0 && this.chairReplanT <= 0) {
      this.chairReplanT = 1.2;
      const r = Math.min(CHAIR_GAP * this.s + 0.03, Math.hypot(chair.pos.x - this.pos.x, chair.pos.z - this.pos.z) - 0.02);
      if (r > 0.1) this.setPath(_v3.copy(this.pathTarget), this.arriveYaw, [{ x: chair.pos.x, z: chair.pos.z, r }]);
    }
    if (this.chairBlockT > 2.5) {
      const owner = this.world.actors.find((a) => a.id === chair.occupant);
      const ownerBusy = !!owner && owner.visible && (owner.posture !== 'stand' || Math.hypot(owner.pos.x - chair.pos.x, owner.pos.z - chair.pos.z) < 0.9);
      if (!ownerBusy) chair.tidy();
    }
  }

  /** Réduit l'écart latéral jusqu'à retrouver une cellule libre ou le trajet initial. */
  private freeOffset(p: THREE.Vector3, lx: number, lz: number, offset: number) {
    if (offset === 0) return 0;
    for (let i = 4; i > 0; i--) {
      const d = offset * (i / 4);
      if (this.world.nav.isFree(p.x + lx * d, p.z + lz * d)) return d;
    }
    return 0;
  }

  /**
   * Évitement des autres avatars : chacun s'écarte vers sa droite (comme dans un
   * couloir), ralentit derrière quelqu'un d'immobile, et passe les portes chacun son tour.
   */
  private avoidance(remaining: number) {
    let offset = 0;
    let slow = 1;
    let cap = Infinity;
    this.yieldTo = null;
    const px = this.pos.x;
    const pz = this.pos.z;
    forwardFromYaw(this.yaw, _v3);
    const fx = _v3.x;
    const fz = _v3.z;
    const lx = fz;
    const lz = -fx;
    for (const o of this.world.actors) {
      if (o.id === this.id || !o.visible) continue;
      const rx = o.pos.x - px;
      const rz = o.pos.z - pz;
      const dist = Math.hypot(rx, rz);
      if (dist > 1.3 || dist < 1e-4) continue;
      const ahead = rx * fx + rz * fz;
      const lateral = rx * lx + rz * lz;
      if (ahead < -0.15) continue;
      // Collision prévue dans la seconde ? Celui qui voit l'autre devant lui cède le passage :
      // il le suit à distance, ou s'arrête avant de le toucher. À égalité, l'ordre des noms tranche.
      // Celui qu'on bloque soi-même a la priorité : on avance pour le libérer.
      if (ahead > 0.3 * dist && o.blockedBy !== this.id && !o.tucked) {
        const wx = o.vel.x - fx * this.speed;
        const wz = o.vel.z - fz * this.speed;
        const ww = wx * wx + wz * wz;
        const tca = ww > 1e-6 ? clamp(-(rx * wx + rz * wz) / ww, 0, 1.2) : 0;
        const miss = Math.hypot(rx + wx * tca, rz + wz * tca);
        const gap = YIELD_GAP * (this.s + o.s) * 0.5;
        if (miss < gap + 0.06) {
          forwardFromYaw(o.yaw, _v1);
          const seesMe = o.walking && -(rx * _v1.x + rz * _v1.z) > 0.05;
          if (!seesMe || this.id > o.id) {
            const along = Math.max(0, o.vel.x * fx + o.vel.z * fz);
            const c = along + 1.6 * Math.max(0, dist - gap);
            if (c < cap) {
              cap = c;
              this.yieldTo = o;
            }
          }
        }
      }
      const R = 0.38 * this.s;
      if (Math.abs(lateral) < R && ahead < 1.1) {
        // Face à face : chacun passe à sa droite ; sinon on s'écarte du côté libre.
        const side = Math.abs(lateral) < 0.05 ? -1 : -Math.sign(lateral);
        const closeness = 1 - smoothstep(0.2, 1.1, ahead);
        offset += side * (R - Math.abs(lateral) + 0.04) * closeness;
        // Quelqu'un d'immobile juste devant : on ralentit, puis on contourne.
        if (!o.walking && ahead < 0.55 && Math.abs(lateral) < 0.22) slow = Math.min(slow, 0.35 + 0.65 * smoothstep(0.25, 0.55, ahead));
        // Quelqu'un qui arrive en face : on ralentit un peu.
        const oncoming = o.vel.x * fx + o.vel.z * fz < -0.1;
        if (oncoming && ahead < 0.7) slow = Math.min(slow, 0.6);
      }
    }
    // Près de l'arrivée, on rejoint exactement sa place.
    offset = clamp(offset, -0.34, 0.34) * smoothstep(0.08, 0.6, remaining);
    // Portes : on passe dans un seul sens à la fois ; ceux d'en face attendent.
    let nearestDoor = Infinity;
    for (const door of this.world.doors) {
      const d = Math.hypot(door.center.x - px, door.center.z - pz);
      nearestDoor = Math.min(nearestDoor, d);
      const towards = (door.center.x - px) * fx + (door.center.z - pz) * fz > -0.1;
      const mine = door.claim?.ids.has(this.id) ?? false;
      const through = d < 1.6 && towards && this.pathCrosses(door.center, 0.5);
      // La porte coulisse avant notre arrivée ; on ne franchit le seuil que porte ouverte.
      if (through) {
        door.request();
        if (door.open.value < 0.9 && d < 0.8) slow = Math.min(slow, smoothstep(0.36, 0.8, d));
      }
      if (d < 1.05 && through) {
        const dir = door.partition.along === 'z' ? Math.sign(door.center.x - px) : Math.sign(door.center.z - pz);
        if (!door.claim || door.claim.dir === dir || mine) {
          if (!door.claim) door.claim = { dir, ids: new Set(), t: 0 };
          door.claim.ids.add(this.id);
          door.claim.t = 0;
          this.waitingDoor = null;
        } else if (d > 0.42) {
          slow = Math.min(slow, smoothstep(0.55, 1.05, d) * 0.5);
          this.waitingDoor = door.def.id;
        }
      } else if (mine && d > 0.45) {
        door.claim!.ids.delete(this.id);
      }
    }
    // Dans l'encadrement d'une porte, on marche au milieu, l'un derrière l'autre.
    offset *= smoothstep(0.35, 0.8, nearestDoor);
    return { offset, slow, cap };
  }

  /** Le reste du trajet passe-t-il près de ce point ? */
  private pathCrosses(p: THREE.Vector3, radius: number) {
    if (!this.path) return false;
    for (let s = this.pathS; s <= Math.min(this.pathTotal, this.pathS + 1.6); s += 0.1) {
      this.pathPoint(s, _v1);
      if (Math.hypot(_v1.x - p.x, _v1.z - p.z) < radius) return true;
    }
    return false;
  }

  private releaseDoor() {
    for (const door of this.world.doors) door.claim?.ids.delete(this.id);
    this.waitingDoor = null;
  }

  /** Peut-on interrompre ce qu'il fait sans casser un geste ? (assis, mains libres, silencieux) */
  get interruptible() {
    return this.posture === 'seated' && !this.handBusy(1) && !this.handBusy(-1) && !this.speaking && this.speech === null;
  }

  /**
   * Assis à sa place (chaise rentrée, canapé), on est hors des allées : les meubles suffisent à
   * l'éviter. Sur une chaise qui roule encore, on déborde sur l'allée : on compte comme debout.
   */
  get tucked() {
    return this.posture === 'seated' && (this.seat?.settled?.() ?? true);
  }

  get walking() {
    return this.posture === 'stand' && (!!this.path || this.gait.walking);
  }

  private beginSit(seat: Seat) {
    this.seat = seat;
    this.posture = 'sitDown';
    this.postureT = 0;
    this.standSpot.copy(this.pos);
    this.standYaw = this.yaw;
    this.seatedFeetBlend = 0;
    this.world.emit('chair', this.pos, 0.6);
  }

  private beginStandUp(seat: Seat) {
    const a = seat.anchor(_v1);
    const yaw = seat.yaw();
    forwardFromYaw(yaw, _v2);
    this.standSpot.set(a.x + _v2.x * seat.standOffset * this.s, 0, a.z + _v2.z * seat.standOffset * this.s);
    this.standYaw = yaw;
    // Réserver la place des pieds dès le début du lever. Le bassin y arrive
    // progressivement, comme lors du mouvement inverse pour s'asseoir.
    this.pos.copy(this.standSpot);
    this.posture = 'standUp';
    this.postureT = 0;
    // Les pieds se reposeront sous le point d'arrivée.
    this.gait.snapTo(this.standSpot, yaw);
    this.world.emit('chair', this.standSpot, 0.5);
  }

  private updateSpeech(dt: number) {
    const sp = this.speech;
    if (!sp) {
      // Bouche entrouverte en dormant, grande ouverte en bâillant ou en s'étirant.
      const sleep = this.weights.sleeping * (0.12 + 0.05 * Math.sin(this.t * Math.PI * 2 * 0.2));
      this.mouthTarget = Math.max(sleep, 0.95 * this.yawnEnv, 0.8 * this.weights.stretch);
      return;
    }
    sp.t += dt;
    if (sp.shown < sp.text.length) {
      const rate = 15 + this.look.energy * 6;
      const prevChar = sp.text[Math.floor(sp.shown) - 1] ?? ' ';
      const pause = /[.,!?…:;]/.test(prevChar) ? 0.35 : 1;
      sp.shown = Math.min(sp.text.length, sp.shown + dt * rate * pause);
      const ch = (sp.text[Math.floor(sp.shown)] ?? ' ').toLowerCase();
      this.mouthTarget = VOWELS.includes(ch) ? 0.75 + 0.25 * this.rand() : ch === ' ' || /[.,!?]/.test(ch) ? 0.05 : 0.32;
    } else {
      this.mouthTarget = 0;
      sp.hold -= dt;
      if (sp.hold <= 0) this.speech = null;
    }
  }

  private updateWeights(dt: number) {
    for (const a of ACTIVITIES) {
      const target = this.activity === a ? 1 : 0;
      const rate = target ? 5 : 4;
      this.weights[a] = damp(this.weights[a], target, rate, dt);
    }
    this.sipW = damp(this.sipW, this.sipTarget, 5, dt);
    const wantLook = this.lookTarget ? 1 : 0;
    this.lookWeight = damp(this.lookWeight, wantLook, 3, dt);
  }

  // ---------------------------------------------------------------------------
  // Poses
  // ---------------------------------------------------------------------------
  private restArms(out: UpperPose, seated: boolean) {
    const b = this.look.build;
    for (const [i, side] of [
      [0, 1],
      [1, -1],
    ] as const) {
      const arm = out.arms[i];
      if (seated) {
        arm.pos.set(side * 0.1 * b, -0.115, 0.1);
        handQuat(_v1.set(side * 0.05, -0.55, 1), _v2.set(0, -1, 0.1), arm.rot);
        arm.pole.set(side * 0.6, -0.3, -1);
      } else {
        arm.pos.set(side * 0.158 * b, -0.1, 0.03);
        handQuat(_v1.set(side * 0.18, -1, 0.12), _v2.set(-side, 0, 0.25), arm.rot);
        arm.pole.set(side * 0.45, -0.1, -1);
      }
    }
  }

  private basePose(out: UpperPose) {
    const t = this.t + (this.seed % 1000) * 0.01;
    const seated = this.posture !== 'stand';
    this.restArms(out, seated);
    out.spinePitch = 0;
    out.spineYaw = 0;
    out.spineRoll = 0;
    out.chestPitch = 0;
    out.chestYaw = 0;
    out.headPitch = 0;
    out.headYaw = 0;
    out.headRoll = 0;
    out.look = 1;
    out.smile = 1;
    out.frown = 0;
    out.browUp = 0;
    out.browIn = 0;
    out.browSad = 0;
    out.eyeClose = 0;

    // Respiration propre à chacun.
    const breathRate = 0.24 + (this.seed % 7) * 0.01;
    const breath = Math.sin(t * Math.PI * 2 * breathRate);
    out.chestPitch = -0.025 * breath;
    for (const arm of out.arms) arm.pos.y += 0.004 * breath;

    // Petits mouvements au repos.
    out.headYaw += 0.06 * smoothNoise(t * 0.35, this.seed);
    out.headPitch += 0.03 * smoothNoise(t * 0.27, this.seed + 3);
    out.headRoll += 0.035 * smoothNoise(t * 0.22, this.seed + 7);
    out.spineRoll += 0.015 * smoothNoise(t * 0.18, this.seed + 11);

    if (this.posture === 'stand') {
      const sp = this.gait.cadenceSpeed / this.s;
      const walk = smoothstep(0.05, 0.4, sp) * (this.gait.walking ? 1 : 0.4);
      const ph = this.gait.phase;
      const swing = -Math.cos(Math.PI * 2 * (ph - 0.45));
      const run = this.runW;
      for (const [i, side] of [
        [0, 1],
        [1, -1],
      ] as const) {
        const arm = out.arms[i];
        const sw = swing * side;
        arm.pos.z += sw * (0.075 + 0.04 * run) * walk;
        arm.pos.y += (0.012 * Math.abs(sw) + 0.07 * run) * walk;
        arm.pos.x -= side * 0.012 * walk;
        if (run) {
          arm.pos.z += 0.03 * walk;
          handQuat(_v1.set(side * 0.1, -0.3, 1), _v2.set(-side, -0.2, 0), _q1);
          arm.rot.slerp(_q1, walk * 0.8);
        }
      }
      out.spinePitch += (0.06 + 0.16 * run) * walk;
      out.chestYaw += 0.07 * swing * walk;
      out.headPitch -= (0.04 + 0.1 * run) * walk;
      out.spineRoll += 0.025 * Math.sin(Math.PI * 2 * ph) * walk;
    } else {
      out.spinePitch += -0.04;
    }
  }

  private activityPose(a: ActivityId, out: UpperPose) {
    const t = this.t;
    const seated = this.posture === 'seated';
    switch (a) {
      case 'typing': {
        const seat = this.seat;
        out.look = 1;
        out.headPitch = 0.12;
        out.spinePitch = 0.1;
        out.smile = 0.6;
        const kb = seat?.keyboard;
        for (const [i, side] of [
          [0, 1],
          [1, -1],
        ] as const) {
          const arm = out.arms[i];
          if (kb && seated) {
            forwardFromYaw(this.yaw, _v2);
            _v3.set(_v2.z, 0, -_v2.x); // gauche
            _v1.copy(kb)
              .addScaledVector(_v3, side * (0.07 + this.tapSide[i] * 0.02) * this.s)
              .addScaledVector(_v2, -0.055 * this.s);
            _v1.y += (0.028 - this.tapDepth[i] * 0.012) * this.s;
            this.worldToChest(_v1, arm.pos);
            this.dirToChest(_v2.clone().multiplyScalar(1).add(_v3.clone().multiplyScalar(-side * 0.25)).setY(-0.35), _v1);
            this.dirToChest(_v3.set(0, -1, 0), _v2);
            handQuat(_v1, _v2, arm.rot);
            arm.pole.set(side * 0.9, -0.6, -0.6);
          } else {
            arm.pos.set(side * 0.07, -0.06, 0.2);
            handQuat(_v1.set(0, -0.3, 1), _v2.set(0, -1, 0), arm.rot);
            arm.pole.set(side * 0.9, -0.6, -0.6);
          }
        }
        break;
      }
      case 'thinking': {
        out.headPitch = -0.12;
        out.headRoll = 0.14;
        out.headYaw = 0.15;
        out.look = 0.2;
        out.smile = 0.25;
        out.browUp = 0.5;
        out.spinePitch = seated ? 0.02 : 0;
        // Main droite au menton, main gauche sous le coude.
        const r = out.arms[1];
        r.pos.set(-0.03, 0.03, 0.15);
        handQuat(_v1.set(0.25, 1, 0.35), _v2.set(-0.2, -0.3, 1), r.rot);
        r.pole.set(-0.5, -1, -0.1);
        const l = out.arms[0];
        l.pos.set(0.02, -0.07, 0.13);
        handQuat(_v1.set(-1, 0.1, 0.25), _v2.set(0, 1, 0), l.rot);
        l.pole.set(0.6, -1, 0.2);
        out.eyeClose = 0.15 + 0.1 * Math.sin(t * 0.7);
        break;
      }
      case 'talking': {
        out.look = 1;
        out.smile = 0.9;
        out.browUp = 0.25 + 0.25 * Math.max(0, Math.sin(t * 2.3));
        out.headPitch = this.nod.value * 0.7 - 0.04;
        out.chestYaw = 0.05 * Math.sin(t * 0.9);
        out.spinePitch = seated ? 0.02 : 0.03;
        for (let i = 0; i < 2; i++) {
          const arm = out.arms[i]!;
          copyArm(arm, this.gestureArms[i]!);
          arm.pos.copy(this.gestureSmooth[i]!.out);
          // Battements synchronisés avec la voix.
          arm.pos.y += this.mouthOpen * 0.012;
        }
        break;
      }
      case 'listening': {
        out.look = 1;
        out.smile = 0.8;
        out.headRoll = 0.08 * Math.sin(t * 0.5);
        out.headPitch = this.nod.value * 0.5;
        break;
      }
      case 'reading': {
        out.look = 0.1;
        out.headPitch = 0.32;
        out.spinePitch = seated ? 0.06 : 0.04;
        out.smile = 0.5;
        for (const [i, side] of [
          [0, 1],
          [1, -1],
        ] as const) {
          const arm = out.arms[i];
          arm.pos.set(side * 0.082, -0.085, 0.15);
          handQuat(_v1.set(-side * 0.35, 0.55, 1), _v2.set(-side, 0.2, 0.1), arm.rot);
          arm.pole.set(side * 0.8, -1, -0.3);
        }
        out.eyeClose = 0.25;
        break;
      }
      case 'cheer': {
        out.smile = 1;
        out.browUp = 0.8;
        out.headPitch = -0.15;
        const clap = Math.max(0, Math.sin(t * 13));
        for (const [i, side] of [
          [0, 1],
          [1, -1],
        ] as const) {
          const arm = out.arms[i];
          arm.pos.set(side * (0.03 + 0.07 * clap), 0.02, 0.17);
          handQuat(_v1.set(0, 0.6, 1), _v2.set(-side, 0, 0), arm.rot);
          arm.pole.set(side, -1, -0.3);
        }
        break;
      }
      case 'sleeping': {
        // Endormi sur son bureau : bras croisés, la tête posée dessus, respiration lente.
        const breathe = Math.sin(t * Math.PI * 2 * 0.2);
        const k = this.sleepSide;
        out.look = 0;
        out.spinePitch = 0.4 + 0.012 * breathe;
        out.chestPitch = 0.2 + 0.02 * breathe;
        out.headPitch = 0.34;
        out.headRoll = 0.42 * k;
        out.headYaw = 0.22 * k;
        out.eyeClose = 1;
        out.smile = 0.35;
        out.browUp = 0;
        const kb = seated ? this.seat?.keyboard : undefined;
        for (const [i, side] of [
          [0, 1],
          [1, -1],
        ] as const) {
          const arm = out.arms[i];
          if (kb) {
            forwardFromYaw(this.yaw, _v2);
            _v3.set(_v2.z, 0, -_v2.x); // gauche
            _v1.copy(kb)
              .addScaledVector(_v3, side * 0.035 * this.s)
              .addScaledVector(_v2, -0.07 * this.s);
            _v1.y += 0.03 * this.s;
            this.worldToChest(_v1, arm.pos);
            // Avant-bras à plat, les mains vers le coude opposé.
            this.dirToChest(_v3.clone().multiplyScalar(-side).addScaledVector(_v2, 0.25).setY(-0.1), _v1);
            this.dirToChest(_v3.set(0, -1, 0), _v2);
            handQuat(_v1, _v2, arm.rot);
            arm.pole.set(side * 1, 0.1, -0.15);
          } else {
            arm.pos.set(side * 0.03, -0.08, 0.16);
            handQuat(_v1.set(-side, 0, 0.2), _v2.set(0, -1, 0), arm.rot);
            arm.pole.set(side, 0, -0.2);
          }
        }
        break;
      }
      case 'raiseHand': {
        // Main levée pour appeler l'actionnaire : le bras droit tendu, la paume vers l'avant.
        out.look = 0.6;
        out.smile = 0.55;
        out.browUp = 0.55;
        out.headPitch = -0.08;
        out.spineRoll = -0.04;
        const r = out.arms[1];
        const wave = 0.012 * Math.sin(t * 5.2);
        r.pos.set(-0.12 + wave, 0.33, 0.07);
        handQuat(_v1.set(-0.05, 1, 0.12), _v2.set(0, 0.1, 1), r.rot);
        r.pole.set(-1, -0.2, -0.4);
        break;
      }
      case 'slump': {
        // Échec : on s'affaisse, épaules basses, tête rentrée, mains sur les cuisses ou le bureau.
        out.look = 0.15;
        out.spinePitch = seated ? 0.24 : 0.16;
        out.chestPitch = 0.12;
        out.headPitch = 0.3;
        out.smile = 0.1;
        out.frown = 0.9;
        out.browSad = 1;
        out.eyeClose = 0.35;
        for (const [i, side] of [
          [0, 1],
          [1, -1],
        ] as const) {
          const arm = out.arms[i];
          arm.pos.set(side * 0.1, seated ? -0.14 : -0.16, seated ? 0.13 : 0.04);
          handQuat(_v1.set(side * 0.05, -0.7, 1), _v2.set(0, -1, 0.1), arm.rot);
          arm.pole.set(side * 0.6, -0.3, -1);
        }
        break;
      }
      case 'success': {
        // Petit geste de réussite : le poing droit qui monte et redescend, un grand sourire.
        out.smile = 1;
        out.browUp = 0.6;
        out.headPitch = -0.06;
        out.look = 0.7;
        const pump = Math.max(0, Math.sin(t * 7.5));
        const r = out.arms[1];
        r.pos.set(-0.11, 0.08 + 0.07 * pump, 0.14);
        handQuat(_v1.set(0, 1, 0.3), _v2.set(1, 0, 0.2), r.rot);
        r.pole.set(-1, -0.6, -0.3);
        break;
      }
      case 'stretch': {
        // Au réveil : on s'étire, bras en l'air, en bâillant.
        out.look = 0;
        out.spinePitch = -0.12;
        out.chestPitch = -0.1;
        out.headPitch = -0.24;
        out.eyeClose = 0.9;
        out.smile = 0.6;
        out.browUp = 0.4;
        for (const [i, side] of [
          [0, 1],
          [1, -1],
        ] as const) {
          const arm = out.arms[i];
          arm.pos.set(side * 0.17, 0.27 + 0.01 * Math.sin(t * 3), 0.02);
          handQuat(_v1.set(side * 0.25, 1, 0.1), _v2.set(-side, 0, 0.3), arm.rot);
          arm.pole.set(side, -0.2, -0.6);
        }
        break;
      }
    }
  }

  private updateGestures(dt: number) {
    const talking = this.weights.talking > 0.01;
    if (!talking) {
      for (let i = 0; i < 2; i++) this.gestureSmooth[i]!.snap(this.upper.arms[i]!.pos);
      return;
    }
    this.gestureT -= dt;
    if (this.gestureT <= 0) {
      this.gestureT = 0.7 + this.rand() * 0.9;
      let g = Math.floor(this.rand() * 6);
      if (g === this.gesture) g = (g + 1) % 6;
      this.gesture = g;
      if (this.speaking) this.nod.velocity += 1.6;
    }
    const e = 0.4 + this.look.energy * 0.6;
    const G = this.gesture;
    for (const [i, side] of [
      [0, 1],
      [1, -1],
    ] as const) {
      const arm = this.gestureArms[i];
      const right = side === -1;
      switch (G) {
        case 0: // mains ouvertes, paumes vers le haut
          arm.pos.set(side * (0.13 + 0.06 * e), -0.03, 0.15);
          handQuat(_v1.set(side * 0.4, -0.1, 1), _v2.set(-side * 0.2, 1, 0), arm.rot);
          break;
        case 1: // la droite montre, la gauche au repos
          if (right) {
            arm.pos.set(-0.07, 0.05, 0.22);
            handQuat(_v1.set(0.1, 0.05, 1), _v2.set(1, 0, 0), arm.rot);
          } else {
            arm.pos.set(0.13, -0.08, 0.1);
            handQuat(_v1.set(0.1, -0.6, 1), _v2.set(-1, -0.3, 0), arm.rot);
          }
          break;
        case 2: // on compte sur ses doigts
          arm.pos.set(side * 0.05, right ? 0.0 : -0.02, 0.17);
          handQuat(_v1.set(-side * 0.6, right ? 0.2 : 0.8, 1), _v2.set(-side, 0, 0.2), arm.rot);
          break;
        case 3: // haussement d'épaules
          arm.pos.set(side * (0.2 + 0.05 * e), 0.0, 0.08);
          handQuat(_v1.set(side, 0.1, 0.4), _v2.set(0, 1, 0), arm.rot);
          break;
        case 4: // main sur le cœur
          if (right) {
            arm.pos.set(-0.02, -0.01, 0.12);
            handQuat(_v1.set(1, 0.4, 0.2), _v2.set(0, 0, -1), arm.rot);
          } else {
            arm.pos.set(0.15, -0.05, 0.12);
            handQuat(_v1.set(0.3, -0.2, 1), _v2.set(-0.3, 1, 0), arm.rot);
          }
          break;
        default: // ponctuation, paumes vers le bas
          arm.pos.set(side * 0.1, -0.02 + 0.02 * Math.sin(this.t * 6), 0.19);
          handQuat(_v1.set(side * 0.2, -0.2, 1), _v2.set(0, -1, 0), arm.rot);
          break;
      }
      arm.pole.set(side * 0.8, -1, -0.5);
      this.gestureSmooth[i]!.update(arm.pos, 9, dt);
    }
  }

  private worldToChest(p: THREE.Vector3, out: THREE.Vector3) {
    return out.copy(p).applyMatrix4(_m1.copy(this.rig.chest.matrixWorld).invert());
  }

  private dirToChest(d: THREE.Vector3, out: THREE.Vector3) {
    this.rig.chest.getWorldQuaternion(_q1);
    return out.copy(d).normalize().applyQuaternion(_q1.invert());
  }

  private updateHandJobs(dt: number, pose: UpperPose) {
    for (let i = 0; i < 2; i++) {
      const job = this.handJobs[i];
      if (!job) continue;
      const side = i === 0 ? 1 : -1;
      if (!job.done) {
        job.weight = damp(job.weight, 1, 10, dt);
        const step = job.steps[job.index];
        if (!step) {
          job.done = true;
        } else {
          if (step.to) {
            const target = step.to();
            const tgt = mkArm();
            if (target.space === 'chest') tgt.pos.copy(target.pos);
            else this.worldToChest(target.pos, tgt.pos);
            const f = target.space === 'chest' ? _v1.copy(target.finger) : this.dirToChest(target.finger, _v1);
            const p = target.space === 'chest' ? _v2.copy(target.palm) : this.dirToChest(target.palm, _v2);
            handQuat(f, p, tgt.rot);
            tgt.pole.copy(target.pole ?? _v3.set(side * 0.7, -0.8, -0.5));
            job.t += dt / Math.max(step.dur, 1e-3);
            const e = easeInOutSine(saturate(job.t));
            copyArm(job.current, job.from);
            blendArm(job.current, tgt, e);
          } else {
            job.t += dt / Math.max(step.dur, 1e-3);
          }
          if (job.t >= 1) {
            step.call?.();
            job.index++;
            job.t = 0;
            copyArm(job.from, job.current);
          }
        }
      } else if (!job.keep) {
        job.weight = damp(job.weight, 0, 6, dt);
        if (job.weight < 0.01) {
          this.handJobs[i] = null;
          continue;
        }
      }
      blendArm(pose.arms[i]!, job.current, job.weight);
    }
  }

  private updateTyping(dt: number) {
    const w = this.weights.typing;
    for (let i = 0; i < 2; i++) {
      this.tapDepth[i] = damp(this.tapDepth[i]!, 0, 30, dt);
      if (w < 0.6 || this.activity !== 'typing' || this.posture !== 'seated') continue;
      this.tapTimers[i]! -= dt;
      if (this.tapTimers[i]! <= 0) {
        // Rafales de frappe, avec de courtes pauses pour réfléchir.
        const burst = Math.sin(this.t * 0.9 + this.seed) > -0.55;
        // Fatigue ou mauvaise nouvelle : on tape plus lentement.
        const rate = this.typingRate * (1 - 0.3 * this.moodW.tired - 0.25 * this.moodW.sad);
        this.tapTimers[i] = burst ? (2 / rate) * (0.6 + this.rand() * 0.8) : 0.5 + this.rand() * 0.6;
        if (burst) {
          this.tapDepth[i] = 1;
          this.tapSide[i] = (this.rand() - 0.5) * 2;
          // Le texte n'avance à l'écran que lorsqu'une touche est vraiment frappée.
          this.seat?.onKey?.();
          if (this.visible && this.seat?.keyboard) this.world.emit('key', this.seat.keyboard, 0.6);
        }
      }
    }
  }

  docTitle = 'Notes';
  docText = '';

  private applyPose(dt: number) {
    const rig = this.rig;
    const s = this.s;
    const seatedish = this.posture !== 'stand';

    // --- Racine et bassin -------------------------------------------------------
    let pelvisLocal = _v1.set(0, PELVIS_STAND, 0);
    let pelvisPitch = 0;
    let pelvisRoll = 0;
    let pelvisYaw = 0;
    let rootX = this.pos.x;
    let rootZ = this.pos.z;
    let rootYaw = this.yaw;
    let transitionLean = 0;
    let sitAmount = 0;

    if (this.posture === 'stand') {
      const walk = smoothstep(0.05, 0.4, this.gait.cadenceSpeed / s);
      const ph = this.gait.phase;
      const bounce = (0.006 + 0.008 * this.look.energy) * s * walk * Math.max(0, Math.cos(Math.PI * 4 * ph));
      const sway = 0.008 * Math.sin(Math.PI * 2 * ph) * walk + 0.006 * smoothNoise(this.t * 0.2, this.seed) * (1 - walk);
      pelvisYaw = -0.09 * Math.cos(Math.PI * 2 * (ph - 0.45)) * walk;
      pelvisRoll = 0.04 * Math.sin(Math.PI * 2 * ph) * walk;
      pelvisPitch = 0.04 * walk;

      // Limiter le rebond à la portée réelle de chaque jambe, en tenant compte
      // de la largeur des hanches, du déhanchement et de la rotation du bassin.
      const Lmax = (DIMS.thigh + DIMS.shin) * 0.995 * s;
      let y = (PELVIS_STAND - 0.014 * this.runW) * s + bounce;
      _q1.setFromEuler(_e.set(pelvisPitch, pelvisYaw, pelvisRoll, 'XYZ'));
      _q2.setFromEuler(_e.set(0, this.yaw, 0, 'XYZ'));
      for (let i = 0; i < 2; i++) {
        const f = this.gait.feet[i]!;
        const hip = _v2.copy(rig.legs[i]!.origin).applyQuaternion(_q1);
        hip.x += sway;
        hip.multiplyScalar(s).applyQuaternion(_q2);
        const dx = f.ankle.x - this.pos.x - hip.x;
        const dz = f.ankle.z - this.pos.z - hip.z;
        const reach = f.ankle.y + Math.sqrt(Math.max(0, Lmax * Lmax - dx * dx - dz * dz)) - hip.y;
        // En vol, c'est la jambe qui suit le bassin. Préparer l'appui
        // progressivement en toute fin de pas, sans tirer le corps vers le sol.
        const support = f.planted ? 1 : smoothstep(0.82, 1, f.t);
        if (reach < y) y = lerp(y, reach, support);
      }
      this.pelvisY.update(y, 28, dt);
      if (this.pelvisY.value > y) this.pelvisY.snap(y);
      pelvisLocal.set(sway, this.pelvisY.value / s, 0);
    } else {
      const seat = this.seat!;
      const anchor = seat.anchor(_v2);
      const seatPelvis = anchor.y / s + 0.085;
      if (this.posture === 'seated') {
        pelvisLocal.set(0, seatPelvis, 0);
        sitAmount = 1;
      } else {
        rootX = this.standSpot.x;
        rootZ = this.standSpot.z;
        rootYaw = this.standYaw;
        const dur = this.posture === 'sitDown' ? 1.0 : 0.95;
        const u = saturate(this.postureT / dur);
        // u2 : 0 debout → 1 assis
        const u2 = this.posture === 'sitDown' ? u : 1 - u;
        // Même trajectoire à l'aller et au retour. Le bassin descend à mesure
        // qu'il recule, les genoux passent devant le bord du coussin.
        const back = smoothstep(0.08, 0.92, u2);
        const down = smoothstep(0.02, 0.78, u2);
        const height = lerp(PELVIS_STAND, seatPelvis, down) - 0.018 * Math.sin(Math.PI * down);
        pelvisLocal.set(0, Math.max(seatPelvis, height), -seat.standOffset * back);
        transitionLean = 0.42 * Math.sin(Math.PI * clamp(u2 * 1.15, 0, 1)) * (this.posture === 'sitDown' ? 1 : 1.15);
        // Les pieds se soulèvent avant que le bassin recule sur le coussin.
        sitAmount = smoothstep(0.28, 0.68, u2);
      }
    }
    this.seatedFeetBlend = sitAmount;

    rig.root.position.set(rootX, 0, rootZ);
    rig.root.rotation.set(0, rootYaw, 0);
    rig.pelvis.position.copy(pelvisLocal);
    rig.pelvis.rotation.set(pelvisPitch + transitionLean * 0.18, pelvisYaw, pelvisRoll);

    // --- Haut du corps : base + activités + gestes ------------------------------
    const pose = this.tmpPose;
    this.basePose(pose);
    this.updateGestures(dt);
    for (const a of ACTIVITIES) {
      const w = this.weights[a];
      if (w > 0.001) {
        const ap = mkUpperCached();
        copyUpper(ap, pose);
        this.activityPose(a, ap);
        blendUpper(pose, ap, w);
      }
    }
    if (this.sipW > 0.001) {
      pose.headPitch -= 0.3 * this.sipW;
      pose.eyeClose = Math.max(pose.eyeClose, 0.85 * this.sipW);
      pose.look *= 1 - this.sipW;
      pose.smile = lerp(pose.smile, 0.4, this.sipW);
    }
    // L'humeur se lit aussi sur le visage et la posture (sans jamais gêner un geste).
    const mw = this.moodW;
    const awake = 1 - this.weights.sleeping;
    pose.headPitch += (0.14 * mw.sad + 0.05 * mw.worry + 0.05 * mw.tired) * awake;
    pose.spinePitch += 0.05 * mw.sad * awake;
    pose.frown = Math.max(pose.frown, mw.sad * awake);
    pose.browSad = Math.max(pose.browSad, (0.9 * mw.sad + 0.8 * mw.worry) * awake);
    pose.smile = lerp(pose.smile, 0.3, Math.max(mw.worry, 0.5 * mw.tired) * awake);
    pose.smile = lerp(pose.smile, 1, mw.joy);
    pose.browUp += 0.25 * mw.joy;
    pose.eyeClose = Math.max(pose.eyeClose, 0.3 * mw.tired * awake);
    pose.headPitch += this.nodYesS.value * 0.55;
    const yawn = this.yawnEnv;
    if (yawn > 0.001) {
      pose.headPitch -= 0.26 * yawn;
      pose.spinePitch -= 0.05 * yawn;
      pose.eyeClose = Math.max(pose.eyeClose, 0.95 * yawn);
      pose.look *= 1 - yawn;
      // La main droite devant la bouche (si elle est libre).
      if (!this.handBusy(-1)) {
        const arm = this.tmpYawnArm;
        arm.pos.set(-0.035, 0.2, 0.16);
        handQuat(_v1.set(0.6, 0.5, 0.3), _v2.set(0, 0, -1), arm.rot);
        arm.pole.set(-0.7, -1, -0.2);
        blendArm(pose.arms[1], arm, yawn);
      }
    }
    pose.spinePitch += transitionLean * 0.82;
    pose.headPitch -= transitionLean * 0.6;
    if (this.posture === 'sitDown' || this.posture === 'standUp') {
      // Les mains accompagnent l'équilibre.
      for (const [i, side] of [
        [0, 1],
        [1, -1],
      ] as const) {
        const arm = pose.arms[i];
        arm.pos.z += 0.06 * transitionLean;
        arm.pos.x += side * 0.02 * transitionLean;
      }
    }

    // Lissage global (transitions fondues).
    const up = this.upper;
    const k = 1 - Math.exp(-26 * dt);
    blendUpper(up, pose, k);

    rig.spine.rotation.set(up.spinePitch, up.spineYaw, up.spineRoll);
    rig.chest.rotation.set(up.chestPitch, up.chestYaw, 0);

    // Regard : la tête se tourne vers la cible, le reste du corps suit un peu.
    this.updateLook(dt, up);

    // Hochements
    this.nod.update(0, 14, dt);

    rig.root.updateMatrixWorld(true);

    // --- Gestes scriptés et frappe (besoin des matrices à jour) -------------------
    this.updateTyping(dt);
    const armPose = this.tmpArms;
    copyArm(armPose[0], up.arms[0]);
    copyArm(armPose[1], up.arms[1]);
    // Les cibles des mains sur le clavier ou le bureau dépendent du monde : on les
    // recalcule après les matrices.
    for (const act of WORLD_ARMS) {
      const w = this.weights[act];
      if (w <= 0.001) continue;
      const ap = mkUpperCached();
      copyUpper(ap, up);
      this.activityPose(act, ap);
      blendArm(armPose[0], ap.arms[0], w);
      blendArm(armPose[1], ap.arms[1], w);
    }
    const holder = { arms: armPose } as UpperPose;
    this.updateHandJobs(dt, holder);

    // --- Bras (IK, espace du buste) -------------------------------------------------
    for (let i = 0; i < 2; i++) this.solveArm(rig.arms[i]!, armPose[i]!);

    // --- Jambes (IK) --------------------------------------------------------------
    this.solveLegs(sitAmount);

    // --- Visage ---------------------------------------------------------------------
    this.updateFace(dt, up);
    const rw = this.weights.reading;
    this.tablet.visible = rw > 0.35;
    this.tablet.scale.setScalar(smoothstep(0.35, 0.8, rw));
    this.measureSlide();
  }

  private tmpArms: [ArmTarget, ArmTarget] = [mkArm(), mkArm()];
  private tmpYawnArm = mkArm();

  private updateLook(dt: number, up: UpperPose) {
    const rig = this.rig;
    let yaw = up.headYaw;
    let pitch = up.headPitch;
    const target =
      this.lookTarget ??
      (this.talkTo ? this.talkTo.headWorld(_v3) : null) ??
      (this.posture === 'seated' && this.weights.typing > 0.3 && this.seat?.screen ? this.seat.screen : null);
    if (target) {
      this.lookPoint.update(target, 6, dt);
      rig.chest.updateWorldMatrix(true, false);
      const local = this.worldToChest(this.lookPoint.out, _v1);
      local.y -= DIMS.neckY + DIMS.headY * 0.5;
      const ly = Math.atan2(local.x, local.z);
      const lp = -Math.atan2(local.y, Math.hypot(local.x, local.z));
      const w = (this.lookTarget ? this.lookWeight : 1) * up.look;
      yaw = lerp(yaw, clamp(ly, -1.1, 1.1), w);
      pitch = lerp(pitch, clamp(lp, -0.5, 0.55) + up.headPitch * 0.4, w);
      // Au-delà de 60°, le buste accompagne la tête.
      const extra = clamp(ly, -1.6, 1.6) - clamp(ly, -1.0, 1.0);
      rig.chest.rotation.y += extra * 0.5 * w;
    }
    this.lookYaw.update(yaw, 10, dt);
    this.lookPitch.update(pitch, 10, dt);
    rig.neck.rotation.set(this.lookPitch.value, this.lookYaw.value, up.headRoll);
  }

  headWorld(out: THREE.Vector3) {
    return this.rig.head.getWorldPosition(out);
  }

  private solveArm(limb: Limb, target: ArmTarget) {
    // Évite que la main traverse le ventre.
    const p = target.pos;
    const b = this.look.build;
    const ry = p.y + DIMS.chestY; // hauteur dans l'espace de la colonne
    if (ry < 0.25 && ry > -0.08) {
      const rx = 0.135 * b;
      const rz = 0.105;
      const d = (p.x / rx) ** 2 + (p.z / rz) ** 2;
      if (d < 1) {
        const k = 1 / Math.sqrt(Math.max(d, 1e-4));
        p.x *= k;
        p.z *= k;
      }
    }
    solveTwoBone(limb.origin, p, target.pole, limb.l1, limb.l2, ikRes);
    limb.upper.quaternion.copy(ikRes.q1);
    limb.lower.quaternion.copy(ikRes.q2);
    _q2.copy(ikRes.q2P).invert();
    limb.end.quaternion.multiplyQuaternions(_q2, target.rot);
  }

  private seatedFoot(side: 1 | -1, out: THREE.Vector3) {
    // Pieds qui pendent (jambes courtes de figurine), avec un balancement doux.
    // Faire pivoter le tibia autour du genou, cuisse horizontale.
    const swing = 0.35 + (1 - this.weights.typing) * 0.13 * Math.sin(this.t * 1.7 + (side > 0 ? 0 : 2.2) + this.seed);
    out.set(side * (DIMS.hipX + 0.01), DIMS.hipY - DIMS.shin * Math.cos(swing), DIMS.thigh + DIMS.shin * Math.sin(swing));
    return this.rig.pelvis.localToWorld(out);
  }

  private solveLegs(sitAmount: number) {
    const rig = this.rig;
    const invPelvis = _m1.copy(rig.pelvis.matrixWorld).invert();
    for (let i = 0; i < 2; i++) {
      const limb = rig.legs[i]!;
      const f = this.gait.feet[i]!;
      const side = limb.side;
      // Cible monde : pied verrouillé au sol, ou pied qui pend quand on est assis.
      const target = _v1.copy(f.ankle);
      let footYaw = f.yaw;
      let footPitch = f.pitch;
      if (sitAmount > 0) {
        this.seatedFoot(side, _v2);
        target.lerp(_v2, sitAmount);
        const seatedYaw = this.rig.root.rotation.y + side * 0.12;
        footYaw = f.yaw + wrapAngle(seatedYaw - f.yaw) * sitAmount;
        footPitch = lerp(footPitch, 0.35, sitAmount);
      }
      const local = target.applyMatrix4(invPelvis);
      // Genou orienté comme le pied.
      _v3.set(Math.sin(footYaw), 0.15 + sitAmount * 0.6, Math.cos(footYaw));
      rig.pelvis.getWorldQuaternion(_q1);
      _v3.applyQuaternion(_q1.invert());
      solveTwoBone(limb.origin, local, _v3, limb.l1, limb.l2, ikRes);
      limb.upper.quaternion.copy(ikRes.q1);
      limb.lower.quaternion.copy(ikRes.q2);
      // Orientation du pied dans le monde → locale.
      _e.set(footPitch, footYaw, 0, 'YXZ');
      _q2.setFromEuler(_e);
      rig.pelvis.getWorldQuaternion(_q1);
      _q1.multiply(ikRes.q2P).invert();
      limb.end.quaternion.multiplyQuaternions(_q1, _q2);
    }
  }

  private updateFace(dt: number, up: UpperPose) {
    const face = this.rig.face;
    // Clignements irréguliers, propres à chacun.
    this.blinkT -= dt;
    if (this.blinkT <= 0 && this.blinkPhase < 0) {
      this.blinkPhase = 0;
      this.blinkT = 1.8 + this.rand() * 4.2;
      if (this.rand() < 0.18) this.blinkT = 0.25;
    }
    if (this.blinkPhase >= 0) {
      this.blinkPhase += dt / 0.16;
      this.blink = Math.sin(Math.PI * Math.min(1, this.blinkPhase));
      if (this.blinkPhase >= 1) {
        this.blinkPhase = -1;
        this.blink = 0;
      }
    }
    this.eyeCloseS = damp(this.eyeCloseS, up.eyeClose, 8, dt);
    const close = Math.max(this.blink, this.eyeCloseS);
    for (const eye of face.eyes) eye.scale.y = face.eyeScaleY * (1 - 0.9 * close);

    this.mouthOpen = damp(this.mouthOpen, this.mouthTarget, 22, dt);
    const talking = this.mouthOpen > 0.06;
    // Sourire et moue s'échangent en passant par zéro (pas de saut).
    this.frownS = damp(this.frownS, up.frown, 5, dt);
    const smileK = Math.max(0, 1 - 2 * this.frownS);
    const frownK = Math.max(0, 2 * this.frownS - 1);
    face.mouth.visible = talking;
    face.smile.visible = !talking && smileK > 0.02;
    face.frown.visible = !talking && frownK > 0.02;
    face.mouth.scale.y = 0.004 + 0.018 * this.mouthOpen;
    face.smile.scale.setScalar((0.85 + 0.15 * up.smile) * smileK);
    face.frown.scale.setScalar(frownK);

    this.browUp = damp(this.browUp, up.browUp, 6, dt);
    this.browSadS = damp(this.browSadS, up.browSad, 5, dt);
    for (let i = 0; i < 2; i++) {
      const brow = face.brows[i]!;
      const base = face.browBase[i]!;
      const side = i === 0 ? 1 : -1;
      brow.position.copy(base.position);
      brow.position.y += 0.012 * this.browUp + 0.005 * this.browSadS;
      brow.quaternion.copy(base.quaternion).multiply(_q1.setFromAxisAngle(_zAxis, side * 0.42 * this.browSadS));
    }
  }

  private measureSlide() {
    // Contrôle qualité : la cheville rendue d'un pied en appui ne doit pas bouger.
    for (let i = 0; i < 2; i++) {
      const f = this.gait.feet[i]!;
      if (this.posture === 'stand' && f.planted && f.plantedTime > 0.05 && Math.abs(f.pitch) < 0.004) {
        this.rig.legs[i]!.end.getWorldPosition(_v1);
        const ref = this.plantedRef[i];
        if (ref) this.footSlide = Math.max(this.footSlide, ref.distanceTo(_v1));
        else this.plantedRef[i] = _v1.clone();
      } else {
        this.plantedRef[i] = null;
      }
    }
  }
}

function buildTablet(color: string) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(roundedBox(0.15, 0.012, 0.11, 0.008, 2), mat('#2b2733', { roughness: 0.4 }));
  const screen = new THREE.Mesh(roundedBox(0.13, 0.004, 0.09, 0.004, 1), glow(color, 0.55));
  screen.position.y = 0.007;
  body.castShadow = true;
  g.add(body, screen);
  // Devant la poitrine, écran incliné vers le visage ; les mains la tiennent par les côtés.
  g.position.set(0, -0.045, 0.172);
  g.rotation.set(-0.78, 0, 0);
  return g;
}

const upperPool: UpperPose[] = [];
let upperIdx = 0;
function mkUpperCached() {
  if (upperIdx >= upperPool.length) upperPool.push(mkUpper());
  const p = upperPool[upperIdx]!;
  upperIdx = (upperIdx + 1) % 16;
  return p;
}
