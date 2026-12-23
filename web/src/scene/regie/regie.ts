import * as THREE from 'three';
import {
  ADMIN_MEMBER,
  cheering,
  DELIVERY_MS,
  currentSpeaker,
  euros,
  handRaised,
  moodAt,
  parisMonth,
  rosterOf,
  shareholderHere,
  speaking,
  speechMs,
  STRETCH_MS,
  teamTemplate,
  type AgentState,
  type Appearance,
  type BureauEvent,
  type Company,
  type OfficeState,
  type ScreenContent,
  type Spot,
  type TeamMember,
  type TeamTemplate,
} from '@bureau/shared';
import { Actor, type ActivityId, type HeadIcon, type Seat } from '../avatar/actor.ts';
import { buildPlan, CHAIR_SEAT, ELEVATOR, FLOOR, MEETING_TABLE } from '../world/plan.ts';
import { World, type Chair, type Desk, type Mug } from '../world/world.ts';
import { damp, forwardFromYaw, hashString, rng } from '../util/math.ts';

/**
 * La régie : elle traduit le journal en spectacle. L'état du bureau (déduit du journal
 * seul) dit où chacun doit être et ce qu'il fait ; la régie y amène les avatars par des
 * gestes (se lever, marcher, s'asseoir), jamais par téléportation pendant la lecture.
 * Après un saut dans le temps, elle les place directement, derrière un fondu.
 */

/** Ton avatar : une silhouette neutre, à personnaliser à l'étape 3. */
export const SHAREHOLDER: Appearance = {
  id: 'shareholder',
  name: 'Toi',
  role: 'Actionnaire',
  color: '#e8c06a',
  skin: '#c9966f',
  hair: { style: 'short', color: '#1b1412' },
  top: { style: 'blazer', color: '#2f3446', accent: '#e8c06a' },
  bottom: { color: '#2b2e36' },
  shoes: { color: '#2a2430', sole: '#4a4152' },
  accessory: null,
  scale: 1.04,
  build: 1.03,
  energy: 0.55,
  temperament: 'actionnaire',
};

/** L'écran montre l'outil quelques secondes, puis revient au document. */
const TOOL_SCREEN_MS = 9000;
/** Petit geste de réussite et affaissement après un échec (temps du journal). */
const SUCCESS_MS = 1700;
const SLUMP_MS = 2800;
const _v = new THREE.Vector3();
const _f = new THREE.Vector3();

interface Track {
  id: string;
  actor: Actor;
  member: TeamMember | null;
  /** Endroit visé (celui de l'état du journal). */
  target: Spot;
  /** Arrivé et installé à l'endroit visé. */
  settled: boolean;
  route: number;
  desk: Desk | null;
  deskSeat: Seat | null;
  /** Dernière réplique montrée (identifiant de l'événement). */
  speechId: string | null;
  nodAt: number | null;
  /** Dernier contenu posé sur l'écran. */
  screenKey: string;
  /** Prochaine gorgée de café (temps de la scène). */
  nextSip: number;
  rand: () => number;
}

function sameSpot(a: Spot, b: Spot) {
  if (a.kind !== b.kind) return false;
  switch (a.kind) {
    case 'meeting':
      return a.chair === (b as typeof a).chair;
    case 'sofa':
    case 'bar':
      return a.place === (b as typeof a).place;
    case 'visit':
      return a.host === (b as typeof a).host && a.side === (b as typeof a).side;
    default:
      return true;
  }
}

export class Regie {
  readonly world: World;
  readonly team: TeamTemplate;
  readonly company: Company;
  readonly actors: Actor[] = [];
  readonly shareholder: Actor;
  private tracks: Track[] = [];
  private byId = new Map<string, Track>();
  private members = new Map<string, TeamMember>();
  private meetingSeats: Seat[];
  private sofaSeats: Seat[];
  private tweens: ((dt: number) => boolean)[] = [];
  /** Temps de la scène (s). */
  private time = 0;
  /** De la pose sous la buse à la reprise de la tasse, le geste est indivisible. */
  private servingCoffee: Actor | null = null;
  private nextElevator = 0;
  private elevatorHold = 0;
  private passenger: Actor | null = null;
  private departures = 0;
  private departureAt = -1;
  /** Plusieurs départs au même instant (fin de réunion, crise) : chacun son tour. */
  private burst = 0;
  private burstAt = -1;
  /** Les employés se figent en douceur pendant une pause. */
  private freeze = 1;
  private boardKey = '';
  private goalKey = '';
  /** Ordre de la direction en tête, comme dans l'état. */
  readonly order: string[];
  readonly leadId: string;

  /** `members` : l'équipe connue du journal (voir `castOf`). Par défaut, l'équipe prête. */
  /** L'avatar d'Ayoub, personnalisé dans les réglages. */
  readonly shareholderLook: Appearance;
  constructor(company: Company, members: TeamMember[] = rosterOf(company), look?: Partial<Appearance> | null) {
    this.shareholderLook = { ...SHAREHOLDER, ...(look ?? {}) };
    this.company = company;
    this.team = teamTemplate(company.team);
    const roster = members;
    this.order = roster.map((m) => m.id);
    this.leadId = roster[0]?.id ?? '';
    const team = roster.filter((m) => m.id !== ADMIN_MEMBER.id).length;
    const plan = buildPlan(Math.max(0, team - 1), company.space ?? this.team.businessSpace);
    this.world = new World({ accent: company.accent ?? this.team.accent, plan, goal: { title: '', detail: '', progress: 0 } });

    roster.forEach((m, i) => {
      this.members.set(m.id, m);
      // L'agent administratif a son bureau vitré ; les autres suivent l'ordre de l'équipe.
      const desk = m.id === ADMIN_MEMBER.id ? this.world.adminDesk : i === 0 ? this.world.leadDesk : this.world.desks[i - 1]!;
      desk.owner = m.id;
      desk.chair.occupant = m.id;
      const track = this.makeTrack(m, desk);
      track.deskSeat = this.chairSeat(desk.chair, desk);
    });
    this.shareholder = this.makeTrack(null, null).actor;
    this.world.actors = this.actors;

    this.meetingSeats = this.world.meetingChairs.map((c) => this.chairSeat(c));
    this.world.meetingChairs.forEach((c, i) => {
      c.occupant = this.order[i] ?? (i === this.world.meetingChairs.length - 1 ? SHAREHOLDER.id : null);
    });
    this.sofaSeats = plan.sofaSeats.map((s, i) => ({
      id: `canape-${i}`,
      standOffset: 0.25,
      anchor: (out: THREE.Vector3) => out.set(s.x, s.y, s.z),
      yaw: () => s.yaw,
    }));
    // Avant l'ouverture, les locaux sont vides et éteints.
    for (const t of this.tracks) this.hide(t);
    this.world.ambience.snap();
  }

  private makeTrack(member: TeamMember | null, desk: Desk | null): Track {
    const look = member ?? this.shareholderLook;
    const actor = new Actor(look, this.world, 0, 0, 0);
    this.actors.push(actor);
    const track: Track = {
      id: look.id,
      actor,
      member,
      target: { kind: 'away' },
      settled: true,
      route: 0,
      desk,
      deskSeat: null,
      speechId: null,
      nodAt: null,
      screenKey: '',
      nextSip: 0,
      rand: rng(hashString(look.id)),
    };
    this.tracks.push(track);
    this.byId.set(look.id, track);
    return track;
  }

  /** Fiche de l'employé (fonction, modèle, mission). */
  member(id: string) {
    return this.members.get(id);
  }

  actor(id: string) {
    return this.byId.get(id)?.actor ?? null;
  }

  // ---------------------------------------------------------------------------
  // Sièges et emplacements
  // ---------------------------------------------------------------------------
  /** Chaise pivotante : elle se tourne vers l'arrivant, puis vers le bureau ou la table. */
  private chairSeat(chair: Chair, desk?: Desk): Seat {
    return {
      id: chair.def.id,
      standOffset: CHAIR_SEAT.standOffset,
      anchor: (out) => chair.anchor(out),
      yaw: () => chair.yaw,
      plannedAnchor: (out) => out.set(chair.def.rest.x, chair.seatHeight, chair.def.rest.z),
      plannedYaw: () => chair.def.approachYaw,
      pull: () => chair.pull(),
      afterSit: () => {
        chair.pullWanted = false;
        chair.order = 'swivelFirst';
        chair.targetYaw = chair.def.work.yaw;
        chair.targetPos.copy(chair.workPos());
      },
      settled: () => !chair.pullWanted && chair.settled,
      beforeStand: () => {
        chair.pullWanted = false;
        chair.order = 'rollFirst';
        chair.targetPos.copy(chair.restPos());
        chair.targetYaw = chair.def.approachYaw;
      },
      afterStand: () => {
        chair.order = 'rollFirst';
        chair.targetYaw = chair.def.idle.yaw;
        chair.targetPos.copy(chair.idlePos());
      },
      screen: desk?.screenCenter(),
      keyboard: desk?.keyboard(),
      onKey: desk ? () => desk.screen.typeChar() : undefined,
    };
  }

  /** Point où l'on se tient debout pour un endroit sans siège. */
  private standSpot(track: Track, spot: Spot): { x: number; z: number; yaw: number } | null {
    const spots = this.world.plan.spots;
    switch (spot.kind) {
      case 'bar': {
        const s = spot.place === 0 ? spots.chatA! : spots.chatB!;
        return { x: s.x, z: s.z, yaw: s.yaw };
      }
      case 'methods':
        return this.freeSpot([[1.04,-3.18,Math.PI],[1.53,-3.18,Math.PI]]);
      case 'aisle':
        return this.freeSpot([
          [0, 2.3, Math.PI],
          [0.4, 2.3, Math.PI],
          [-0.4, 2.2, Math.PI],
        ]);
      case 'meeting':
        // Debout près du tableau, quand toutes les chaises sont prises.
        return this.freeSpot([
          [MEETING_TABLE.x + 0.95, -3.05, 0],
          [MEETING_TABLE.x - 0.9, -3.05, 0],
          [5.25, -1.95, -Math.PI / 2],
        ]);
      case 'visit':
        return this.visitSpot(spot.host, spot.side, track);
      default:
        return null;
    }
  }

  /** Profondeur d'une place de réunion depuis la porte (la porte est à l'ouest de la salle). */
  private chairDepth(chair: number) {
    const c = this.world.meetingChairs[chair];
    return c ? c.def.work.x : 10;
  }

  private freeSpot(candidates: [number, number, number][]) {
    for (const [x, z, yaw] of candidates) if (this.world.nav.isFree(x, z)) return { x, z, yaw };
    const [x, z, yaw] = candidates[0]!;
    return { x, z, yaw };
  }

  /** Debout à côté du poste d'un collègue, tourné vers lui. */
  private visitSpot(host: string, side: 0 | 1, track: Track) {
    const desk = this.byId.get(host)?.desk;
    if (!desk) return this.standSpot(track, { kind: 'aisle' });
    const work = desk.chair.def.work;
    forwardFromYaw(work.yaw, _f);
    const rx = -_f.z;
    const rz = _f.x;
    const sign = side === 0 ? 1 : -1;
    const candidates: [number, number][] = [
      [work.x + sign * rx * 0.5 - _f.x * 0.05, work.z + sign * rz * 0.5 - _f.z * 0.05],
      [work.x - sign * rx * 0.5 - _f.x * 0.05, work.z - sign * rz * 0.5 - _f.z * 0.05],
      [work.x + sign * rx * 0.35 - _f.x * 0.5, work.z + sign * rz * 0.35 - _f.z * 0.5],
      [work.x - sign * rx * 0.35 - _f.x * 0.5, work.z - sign * rz * 0.35 - _f.z * 0.5],
      [work.x - _f.x * 0.62, work.z - _f.z * 0.62],
    ];
    for (const [x, z] of candidates) {
      if (this.world.nav.isFree(x, z)) return { x, z, yaw: Math.atan2(work.x - x, work.z - z) };
    }
    const [x, z] = candidates[candidates.length - 1]!;
    return { x, z, yaw: Math.atan2(work.x - x, work.z - z) };
  }

  private seatOf(track: Track, spot: Spot): Seat | null {
    switch (spot.kind) {
      case 'desk':
        return track.deskSeat;
      case 'meeting':
        return spot.chair >= 0 ? (this.meetingSeats[spot.chair] ?? null) : null;
      case 'sofa':
        return this.sofaSeats[spot.place] ?? null;
      default:
        return null;
    }
  }

  // ---------------------------------------------------------------------------
  // Où chacun doit être, d'après l'état du journal
  // ---------------------------------------------------------------------------
  private desiredSpot(track: Track, s: OfficeState, t: number): Spot {
    if (track.id === SHAREHOLDER.id) return shareholderHere(s, t) ? s.shareholder!.spot : { kind: 'away' };
    const a = s.agents[track.id];
    if (!a || !a.present) return { kind: 'away' };
    if (a.lead && !a.asleep && !s.meeting && !Object.keys(s.asides).length && a.thinkingAt === null) {
      const current = s.errands.find(x => x.at <= t && t < x.at + DELIVERY_MS);
      if (current) return current.host ? { kind: 'visit', host: current.host, side: 0 } : { kind: 'methods' };
    }
    return a.spot;
  }

  // ---------------------------------------------------------------------------
  // Déplacements animés (pendant la lecture)
  // ---------------------------------------------------------------------------
  private route(track: Track, to: Spot, s: OfficeState) {
    const a = track.actor;
    const id = ++track.route;
    const from = track.target;
    track.target = to;
    track.settled = false;
    a.clearTasks();
    a.setActivityOverlay('sip', false);
    if (this.world.machineBusyBy === a.id) this.world.machineBusyBy = null;
    const run = !!s.crisis && to.kind === 'meeting';
    a.then(() => {
      a.setActivity(null);
      a.talkTo = null;
    });
    // Ceux qui partent en même temps se lèvent l'un après l'autre : on ne se bouscule pas
    // à la porte. La direction part la première, puis chacun dans l'ordre de l'équipe.
    if (this.burstAt !== this.time) {
      this.burstAt = this.time;
      this.burst = 0;
    }
    if (a.visible && to.kind !== 'away') {
      const k = this.burst++;
      if (k > 0) a.wait(k * (run ? 0.35 : 0.75));
    }
    if (!a.visible) this.enterByElevator(track);
    const holdsMug = track.desk?.mug.holder === a.id;
    switch (to.kind) {
      case 'away':
        this.leaveByElevator(track);
        break;
      case 'desk':
        a.sitOn(track.deskSeat!, run);
        break;
      case 'meeting':
      case 'sofa': {
        const seat = this.seatOf(track, to);
        if (seat) a.sitOn(seat, run);
        else {
          const p = this.standSpot(track, to)!;
          a.walkTo(p.x, p.z, p.yaw, run);
        }
        break;
      }
      case 'bar': {
        const atDesk = from.kind === 'desk' && a.posture === 'seated' && !holdsMug && track.desk?.mug.place === 'desk';
        if (atDesk && track.desk && !this.world.machineBusyBy) this.coffeeToBar(track, to.place);
        else {
          const p = this.standSpot(track, to)!;
          a.walkTo(p.x, p.z, p.yaw);
        }
        break;
      }
      case 'methods':
      case 'visit':
      case 'aisle': {
        const p = this.standSpot(track, to)!;
        a.walkTo(p.x, p.z, p.yaw);
        break;
      }
    }
    a.then(() => {
      if (track.route !== id) return;
      track.settled = true;
      if (track.id === this.leadId && (to.kind === 'methods' || (to.kind === 'visit' && !Object.keys(s.asides).length))) {
        const wall = to.kind === 'methods';
        const ahead = forwardFromYaw(a.yaw, new THREE.Vector3());
        const pos = a.pos.clone().addScaledVector(ahead, wall ? 0.25 : 0.21);
        pos.y = wall ? 0.56 : 0.41;
        const palm = wall ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, -1, 0);
        a.handJob(1, [{ dur: 0.55, to: () => ({ pos, finger: ahead, palm }) }, { dur: 0.4 }]);
      }
      // Revenu à son poste avec sa tasse : il la pose.
      const mug = track.desk?.mug;
      if (to.kind === 'desk' && mug?.holder === a.id) this.putMug(track, mug, () => track.desk!.mugSpot(), 'desk');
    });
  }

  /** Sortir de l'ascenseur, chacun son tour. */
  private enterByElevator(track: Track) {
    const a = track.actor;
    const w = this.world;
    const inside = w.plan.spots.elevatorInside!;
    const front = w.plan.spots.elevatorFront!;
    const at = Math.max(this.time, this.nextElevator);
    this.nextElevator = at + 2.1;
    const delay = at - this.time;
    a.then(() => {
      a.placeAt(inside.x, inside.z, inside.yaw);
      a.visible = false;
    })
      .wait(delay)
      .then(() => {
        a.visible = true;
        this.elevatorHold = Math.max(this.elevatorHold, this.time + 2.2);
        w.emit('ding', _v.set(FLOOR.minX, 1, ELEVATOR.z), 1);
      })
      .wait(0.9)
      .walkTo(front.x + 0.15, ELEVATOR.z + 0.05);
  }

  /** Repartir par l'ascenseur, chacun son tour. */
  private leaveByElevator(track: Track) {
    const a = track.actor;
    const w = this.world;
    const inside = w.plan.spots.elevatorInside!;
    const front = w.plan.spots.elevatorFront!;
    if (this.departureAt !== this.time) {
      this.departureAt = this.time;
      this.departures = 0;
    }
    const order = this.departures++;
    a.wait(order * 3.1);
    a.walkTo(front.x - 0.24, ELEVATOR.z, -Math.PI / 2)
      .until(() => {
        if (this.passenger || this.time < this.elevatorHold) return false;
        this.passenger = a;
        this.elevatorHold = Infinity;
        w.emit('ding', _v.set(FLOOR.minX, 1, ELEVATOR.z), 0.8);
        return true;
      })
      .until(() => w.elevatorOpen.value > 0.9)
      .walkTo(inside.x + 0.09, inside.z)
      .then(() => { this.elevatorHold = this.time + 0.1; })
      .until(() => w.elevatorOpen.value < 0.01)
      .then(() => {
        // La cabine ne repart qu'une fois les portes fermées sur le passager.
        w.elevatorOpen.snap(0);
        a.visible = false;
        this.passenger = null;
        if (track.desk?.mug.holder === a.id) this.dropMug(track.desk.mug);
      });
  }

  // ---------------------------------------------------------------------------
  // Tasses et café
  // ---------------------------------------------------------------------------
  private grabMug(a: Actor, mug: Mug, side: 1 | -1 = -1) {
    const obj = mug.object;
    a.then(() =>
      a.handJob(
        side,
        [
          {
            dur: 0.7,
            to: () => {
              obj.updateWorldMatrix(true, false);
              const handle = obj.localToWorld(_v.set(0.05, 0.04, 0));
              const center = obj.localToWorld(_f.set(0, 0.04, 0));
              const finger = center.clone().sub(handle).setY(-0.15).normalize();
              return { pos: handle.clone().addScaledVector(finger, -0.045), finger, palm: new THREE.Vector3(0, -1, 0) };
            },
          },
          { dur: 0.12, call: () => this.attachMug(a, mug, side, false) },
          { dur: 0.55, to: () => this.holdPose(side) },
        ],
        true,
      ),
    ).until(() => !a.handBusy(side));
  }

  private attachMug(a: Actor, mug: Mug, side: 1 | -1, instant: boolean) {
    const obj = mug.object;
    a.hand(side).attach(obj);
    mug.place = 'hand';
    mug.holder = a.id;
    // Prise canonique : l'anse dans la paume, la tasse droite quand la paume regarde le sol.
    const endPos = new THREE.Vector3(0, -0.085, -0.045);
    const endQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, Math.PI / 2, 0, 'XYZ'));
    const endScale = new THREE.Vector3(1, 1, 1).divideScalar(a.s);
    if (instant) {
      obj.position.copy(endPos);
      obj.quaternion.copy(endQuat);
      obj.scale.copy(endScale);
      return;
    }
    const startPos = obj.position.clone();
    const startQuat = obj.quaternion.clone();
    const startScale = obj.scale.clone();
    let t = 0;
    this.tweens.push((dt) => {
      t = Math.min(1, t + dt / 0.18);
      obj.position.lerpVectors(startPos, endPos, t);
      obj.quaternion.slerpQuaternions(startQuat, endQuat, t);
      obj.scale.lerpVectors(startScale, endScale, t);
      return t >= 1;
    });
  }

  private holdPose(side: 1 | -1) {
    return {
      space: 'chest' as const,
      pos: new THREE.Vector3(side * 0.13, -0.03, 0.13),
      finger: new THREE.Vector3(-side, 0, 0.35),
      palm: new THREE.Vector3(0, -1, 0),
      pole: new THREE.Vector3(side * 0.8, -1, -0.4),
    };
  }

  private sip(a: Actor, mug: Mug, side: 1 | -1 = -1) {
    a.then(() =>
      a.handJob(
        side,
        [
          {
            dur: 0.75,
            to: () => ({
              space: 'chest',
              pos: new THREE.Vector3(side * 0.085, 0.165, 0.135),
              finger: new THREE.Vector3(-side, 0.0, 0.1),
              palm: new THREE.Vector3(0, -Math.cos(1.0), Math.sin(1.0)),
              pole: new THREE.Vector3(side * 1, -0.6, -0.2),
            }),
          },
          {
            dur: 1.3,
            call: () => {
              mug.fill -= 0.25;
              this.world.emit('sip', a.headWorld(_v), 0.7);
            },
          },
          { dur: 0.7, to: () => this.holdPose(side) },
        ],
        true,
      ),
    )
      .then(() => a.setActivityOverlay('sip', true))
      .wait(2.05)
      .then(() => a.setActivityOverlay('sip', false))
      .until(() => !a.handBusy(side))
      .wait(0.3);
  }

  private putMug(track: Track, mug: Mug, spot: () => THREE.Vector3, place: Mug['place'], side: 1 | -1 = -1) {
    const a = track.actor;
    const obj = mug.object;
    a.then(() =>
      a.handJob(
        side,
        [
          {
            dur: 0.75,
            to: () => {
              forwardFromYaw(a.yaw, _f);
              const left = new THREE.Vector3(_f.z, 0, -_f.x);
              const finger = left.clone().multiplyScalar(-side).addScaledVector(_f, 0.35).normalize();
              const pos = spot()
                .addScaledVector(finger, -0.085 * a.s)
                .add(new THREE.Vector3(0, 0.045 * a.s + 0.006, 0));
              return { pos, finger, palm: new THREE.Vector3(0, -1, 0) };
            },
          },
          {
            dur: 0.1,
            call: () => {
              this.rootAttach(obj);
              obj.position.copy(spot());
              obj.quaternion.setFromEuler(new THREE.Euler(0, a.yaw + Math.PI / 2 + side * 0.6, 0));
              obj.scale.set(1, 1, 1);
              mug.place = place;
              mug.holder = null;
            },
          },
        ],
        false,
      ),
    ).until(() => !a.handBusy(side));
  }

  private rootAttach(obj: THREE.Object3D) {
    let root: THREE.Object3D = obj;
    while (root.parent) root = root.parent;
    if (root !== obj) root.attach(obj);
  }

  /** Remet une tasse sur son bureau, sans animation. */
  private dropMug(mug: Mug) {
    const desk = this.world.allDesks.find((d) => d.mug === mug);
    if (!desk) return;
    this.rootAttach(mug.object);
    mug.object.position.copy(desk.mugSpot());
    mug.object.rotation.set(0, desk.def.yaw - 0.3, 0);
    mug.object.scale.set(1, 1, 1);
    mug.fill = 0;
    mug.place = 'desk';
    mug.holder = null;
  }

  private pressCoffee(a: Actor, mug: Mug, side: 1 | -1 = 1) {
    const w = this.world;
    const btn = () => World.coffeeButton();
    a.then(() =>
      a.handJob(side, [
        { dur: 0.6, to: () => ({ pos: btn().add(new THREE.Vector3(0, 0, 0.07)), finger: new THREE.Vector3(0, -0.2, -1), palm: new THREE.Vector3(0, -1, 0) }) },
        {
          dur: 0.18,
          to: () => ({ pos: btn().add(new THREE.Vector3(0, 0, 0.045)), finger: new THREE.Vector3(0, -0.2, -1), palm: new THREE.Vector3(0, -1, 0) }),
          call: () => {
            w.brewingMug = mug;
            w.emit('brew', btn(), 1);
          },
        },
        { dur: 0.3, to: () => ({ pos: btn().add(new THREE.Vector3(0, -0.02, 0.09)), finger: new THREE.Vector3(0, -0.4, -1), palm: new THREE.Vector3(0, -1, 0) }) },
      ]),
    ).until(() => !a.handBusy(side));
  }

  /** Disponible : un café à la machine, puis le mange-debout de la cafétéria. */
  private coffeeToBar(track: Track, place: number) {
    const a = track.actor;
    const desk = track.desk!;
    const spot = this.world.plan.spots.coffee!;
    const bar = this.standSpot(track, { kind: 'bar', place })!;
    this.world.machineBusyBy = a.id;
    desk.mug.fill = 0;
    this.grabMug(a, desk.mug);
    a.walkTo(spot.x, spot.z, spot.yaw);
    a.then(() => { this.servingCoffee = a; });
    this.putMug(track, desk.mug, () => World.mugMachineSpot(), 'machine');
    this.pressCoffee(a, desk.mug);
    a.until(() => !this.world.coffeeBrewing).wait(0.3);
    this.grabMug(a, desk.mug);
    a.then(() => {
      this.servingCoffee = null;
      this.world.machineBusyBy = null;
    });
    a.walkTo(bar.x, bar.z, bar.yaw);
  }

  // ---------------------------------------------------------------------------
  // Ce que fait chacun, une fois arrivé
  // ---------------------------------------------------------------------------
  private settleActivity(track: Track, s: OfficeState, t: number) {
    const a = track.actor;
    const spot = track.target;
    let act: ActivityId | null = null;
    let talkTo: Actor | null = null;

    if (track.id === SHAREHOLDER.id) {
      const sh = s.shareholder;
      const talking = !!sh?.text && t >= sh.at && t < sh.at + speechMs(sh.text);
      if (sh?.spot.kind === 'visit') talkTo = this.actor(sh.spot.host);
      else if (s.meeting) talkTo = this.actor(currentSpeaker(s, s.meeting.participants, t) ?? s.meeting.leadId);
      act = talking ? 'talking' : a.posture === 'seated' && s.meeting ? 'listening' : null;
      this.apply(a, act, talkTo);
      return;
    }

    const st = s.agents[track.id];
    if (!st) return;
    const talking = speaking(st, t);
    const toActor = talking && st.speech?.to[0] ? this.actor(st.speech.to[0]) : null;
    const result = st.result && t - st.result.at;

    switch (spot.kind) {
      case 'desk': {
        const visitor = this.visitorAt(track.id, s, t);
        if (st.asleep) act = 'sleeping';
        else if (st.wokeAt !== null && t - st.wokeAt < STRETCH_MS) act = 'stretch';
        else if (talking) {
          act = 'talking';
          talkTo = toActor ?? visitor;
        } else if (cheering(st, t)) act = 'cheer';
        else if (handRaised(st, t)) act = 'raiseHand';
        else if (st.result && !st.result.ok && result !== null && result < SLUMP_MS) act = 'slump';
        else if (st.result?.ok && result !== null && result < SUCCESS_MS) act = 'success';
        else if (visitor) {
          act = 'listening';
          talkTo = visitor;
        } else if (s.control?.agentId === track.id) act = 'reading';
        else if (st.thinkingAt !== null) act = 'thinking';
        else if (st.task) act = 'typing';
        break;
      }
      case 'meeting': {
        const m = s.meeting;
        if (talking) {
          act = 'talking';
          talkTo = m?.kind === 'fondation' ? this.shareholder : toActor;
        } else if (cheering(st, t)) act = 'cheer';
        else {
          act = st.thinkingAt === null ? 'listening' : 'thinking';
          const speaker = m ? currentSpeaker(s, m.participants, t) : null;
          const shSpeaking = s.shareholder && s.shareholder.text && t >= s.shareholder.at && t < s.shareholder.at + speechMs(s.shareholder.text);
          talkTo = shSpeaking || m?.kind === 'fondation' ? this.shareholder : this.actor(speaker && speaker !== track.id ? speaker : (m?.leadId ?? this.leadId));
          if (talkTo === a) talkTo = null;
        }
        if (a.posture !== 'seated' && act === 'listening') act = null;
        break;
      }
      case 'sofa':
        act = talking ? 'talking' : cheering(st, t) ? 'cheer' : 'reading';
        talkTo = toActor;
        break;
      case 'bar':
      case 'visit': {
        const others = this.asideMates(track.id, s);
        const speaker = currentSpeaker(s, others, t);
        if (talking) {
          act = 'talking';
          talkTo = toActor ?? this.actor(others[0] ?? '');
        } else if (cheering(st, t)) act = 'cheer';
        else if (speaker) {
          act = 'listening';
          talkTo = this.actor(speaker);
        } else if (spot.kind === 'visit') {
          talkTo = this.actor(spot.host);
        } else if (others.length) talkTo = this.actor(others[0]!);
        // Au mange-debout, une gorgée de temps en temps.
        if (spot.kind === 'bar' && !act && track.desk?.mug.holder === a.id && track.desk.mug.fill > 0 && this.time > track.nextSip) {
          track.nextSip = this.time + 7 + track.rand() * 6;
          this.sip(a, track.desk.mug);
          return;
        }
        break;
      }
      default:
        break;
    }
    this.apply(a, act, talkTo);
  }

  private apply(a: Actor, act: ActivityId | null, talkTo: Actor | null) {
    if (a.activity !== act) a.setActivity(act);
    a.talkTo = talkTo === a ? null : talkTo;
  }

  /** Celui qui se tient à son poste pour lui parler (aparté, ou l'actionnaire). */
  private visitorAt(host: string, s: OfficeState, t: number): Actor | null {
    for (const aside of Object.values(s.asides)) {
      if (aside.where === 'poste' && aside.participants.includes(host)) {
        const other = aside.participants.find((id) => id !== host);
        if (other) return this.actor(other);
      }
    }
    if (shareholderHere(s, t) && s.shareholder?.spot.kind === 'visit' && s.shareholder.spot.host === host) return this.shareholder;
    return null;
  }

  private asideMates(id: string, s: OfficeState) {
    for (const aside of Object.values(s.asides)) if (aside.participants.includes(id)) return aside.participants.filter((x) => x !== id);
    return [];
  }

  // ---------------------------------------------------------------------------
  // Pastilles, écrans, lumières : ce qui se lit dans l'état
  // ---------------------------------------------------------------------------
  private updateTrackDisplay(track: Track, s: OfficeState, t: number) {
    const a = track.actor;
    if (track.id === SHAREHOLDER.id) {
      const sh = s.shareholder;
      const key = sh && sh.text ? `${sh.at}` : null;
      if (key && key !== track.speechId && t >= sh!.at && t < sh!.at + speechMs(sh!.text) && shareholderHere(s, t)) {
        track.speechId = key;
        this.say(a, sh!.text, t - sh!.at);
      }
      return;
    }
    const st = s.agents[track.id];
    if (!st) return;
    // La bulle s'affiche au moment où la phrase est dite, où que l'on soit.
    if (st.speech && st.speech.eventId !== track.speechId && speaking(st, t)) {
      track.speechId = st.speech.eventId;
      this.say(a, st.speech.text, t - st.speech.at);
    }
    const m = moodAt(s, st, t);
    a.showMood(m.mood, m.reason);
    a.icon = this.iconFor(st, t);
    a.noteWaiting = st.notes.length > 0;
    // L'outil du moment, s'il sert la tâche en cours : « Lecture d'une page · site ».
    const tool = st.task && st.tool && st.tool.at >= st.task.at ? st.tool : null;
    const where = tool?.screen?.address ?? tool?.detail;
    a.taskLabel = st.asleep
      ? null
      : st.task
        ? st.task.title + (tool ? ` · ${tool.label}${where ? ' · ' + where.slice(0, 48) : ''}` : '')
        : st.idle
          ? 'Disponible'
          : null;
    if (st.nodAt !== null && st.nodAt !== track.nodAt && t - st.nodAt < 2500) {
      track.nodAt = st.nodAt;
      a.nodYes(2);
    }
  }

  private say(a: Actor, text: string, lateMs: number) {
    a.say(text);
    // Saut dans le temps ou rattrapage : la phrase est déjà commencée.
    if (lateMs > 400 && a.speech) a.speech.shown = Math.min(text.length, (lateMs / 1000) * 16);
  }

  private iconFor(st: AgentState, t: number): HeadIcon {
    if (st.result && t - st.result.at < 4000) return st.result.ok ? 'done' : 'failed';
    if (st.request) return st.request.kind;
    return null;
  }

  /**
   * Image en direct du navigateur de la company, fournie par la page en direct seulement. Le
   * replay ne l'a pas : l'écran montre alors le titre et le site notés dans le journal.
   */
  liveFrame: () => { image: CanvasImageSource; at: number; user: string | null } | null = () => null;

  private updateDesks(s: OfficeState, t: number) {
    this.world.journalTime = t;
    const frame = this.liveFrame();
    const lead = this.byId.get(this.leadId)!;
    const delivering = lead.target.kind === 'methods' || (lead.target.kind === 'visit' && !Object.keys(s.asides).length);
    this.world.deliveryHand = delivering && (!lead.settled || lead.actor.handBusy(1)) ? lead.actor.hand(1) : null;
    for (const track of this.tracks) {
      const desk = track.desk;
      if (!desk) continue;
      const st = s.agents[track.id];
      // Le poste apparaît avec l'embauche et disparaît après le départ, une fois l'employé sorti.
      desk.shown = !!st || track.actor.visible;
      if (!st) continue;
      const atDesk = track.target.kind === 'desk' && track.settled && track.actor.posture === 'seated';
      if(desk.folders.length!==st.folders.length || desk.folders.some((id,i)=>st.folders[i]!.taskId!==id))
        desk.folders = st.folders.map(f => f.taskId);
      desk.note = st.notes.length > 0 && st.present;
      if (!st.present) {
        desk.lampTarget = 0;
        this.setScreen(track, 'off');
        continue;
      }
      if (st.asleep) {
        desk.lampTarget = 0.2;
        this.setScreen(track, 'idle');
        continue;
      }
      if (!atDesk) {
        desk.lampTarget = st.lead ? 0.15 : 0;
        this.setScreen(track, 'idle');
        continue;
      }
      desk.lampTarget = 1;
      if (s.control?.agentId === track.id)
        this.setScreen(track, `control:${s.control.at}`, st, t, {
          kind: 'web',
          title: 'Prise en main',
          lines: ['Navigateur de la company', 'L’employé attend qu’on lui rende la main.'],
          address: s.control.site ?? 'navigateur',
        });
      else if (st.tool?.screen && (t - st.tool.at < TOOL_SCREEN_MS || (frame?.user === track.id && st.tool.id === 'navigateur' && !!st.task)))
        this.setScreen(track, `tool:${st.tool.at}`, st);
      else if (st.task) this.setScreen(track, `doc:${st.task.id}`, st, t);
      else this.setScreen(track, 'idle');
      // La page en direct sur l'écran de celui qui s'en sert, ou de l'employé dont Ayoub a la main.
      const mine = s.control ? s.control.agentId === track.id : frame?.user === track.id && st.tool?.id === 'navigateur';
      desk.screen.setFrame(frame && mine && /^(?:tool|control):/.test(track.screenKey) ? frame.image : null, frame?.at);
    }
  }

  private setScreen(track: Track, key: string, st?: AgentState, t?: number, content?: ScreenContent) {
    if (track.screenKey === key) return;
    track.screenKey = key;
    const screen = track.desk!.screen;
    if (key === 'off' || key === 'idle') {
      screen.setMode(key);
      return;
    }
    if (content) {
      screen.setTool(content);
      return;
    }
    if (key.startsWith('tool:') && st?.tool?.screen) {
      screen.setTool(st.tool.screen);
      return;
    }
    if (st?.task) {
      // Après un saut, le texte en est déjà là où il serait.
      const typed = t !== undefined ? Math.max(0, ((t - st.task.at) / 1000) * 3) : 0;
      screen.setDocument(st.task.screen.title, st.task.screen.text, typed > 6 ? typed : 0);
      screen.setMode('doc');
    }
  }

  private updateBoards(s: OfficeState) {
    this.world.pages = s.skills;
    this.world.pending = Object.keys(s.requests).length;
    const b = s.board;
    const identity = b ? `${b.meetingId}/${b.version ?? 0}/${b.heading ?? ''}` : '';
    const key = b ? `${identity}:${b.decisions.length}` : '';
    if (key !== this.boardKey) {
      const [prev,count] = this.boardKey.split(':');
      this.boardKey = key;
      if (!b) this.world.board.clear();
      else {
        const first = prev === identity ? Number(count) : 0;
        if (prev !== identity) this.world.board.setAgenda(b.title, b.agenda, b.heading);
        for(const decision of b.decisions.slice(first)) this.world.board.addDecision(decision);
      }
    }
    const g = s.goal;
    // Un objectif de chiffre d'affaires affiche le montant prouvé du mois, relevé par le serveur.
    const sold = g?.revenueTarget ? (s.results.months[parisMonth(s.at)]?.amount ?? 0) : 0;
    const detail = g?.revenueTarget ? `${euros(sold)} ce mois-ci sur ${euros(g.revenueTarget)}` : (g?.detail ?? '');
    const gk = g ? `${g.title}:${g.progress}:${detail}` : '';
    if (gk !== this.goalKey) {
      this.goalKey = gk;
      this.world.goalBoard.setGoal(g?.title ?? 'Objectif à venir', detail, g?.progress ?? 0);
    }
  }

  private updateAmbience(s: OfficeState) {
    const amb = this.world.ambience;
    // Les lumières s'éteignent une fois tout le monde parti.
    const someoneHere = this.tracks.some((tr) => tr.actor.visible);
    amb.lightsTarget = s.day === 'ouvert' || s.foundation || someoneHere ? 1 : 0.06;
    amb.crisisTarget = s.crisis ? 1 : 0;
    amb.dimTarget = s.paused ? 1 : 0;
    this.world.elevatorTarget = this.time < this.elevatorHold ? 1 : 0;
  }

  // ---------------------------------------------------------------------------
  // Événements : les effets d'un instant (sons, confettis)
  // ---------------------------------------------------------------------------
  /** Un événement vient d'arriver pendant la lecture. */
  onEvent(e: BureauEvent) {
    const w = this.world;
    switch (e.type) {
      case 'task.assigned': {
        if(!e.meetingId) break;
        const chair=this.order.indexOf(e.agentId!);
        if(chair<0) break;
        const start=Date.parse(e.at);
        w.handouts.set(e.payload.taskId,{chair,start});
        const director=this.actor(this.leadId)!;
        if(director.posture==='seated' && !director.handBusy(1)) {
          director.handJob(1,[{dur:0.38,to:()=>({
            pos:new THREE.Vector3(MEETING_TABLE.x-0.64,MEETING_TABLE.height+0.07,MEETING_TABLE.z+0.09),
            finger:new THREE.Vector3(1,-0.1,0),palm:new THREE.Vector3(0,-1,0)})},{dur:0.36}]);
        }
        break;
      }
      case 'meeting.ended': w.handouts.clear(); break;
      case 'task.ended': w.handouts.delete(e.payload.taskId); break;
      case 'milestone.reached':
        // Les confettis se déduisent du journal (voir effects.tsx) ; le gong, lui, ne sonne qu'en lecture.
        w.emit('gong', _v.set(0, 1.2, -0.5), 1);
        break;
      case 'crisis.called':
        w.emit('alarm', _v.set(0, 1.2, 0), 1);
        break;
      case 'approval.requested':
      case 'login.requested':
      case 'help.requested':
        w.emit('chime', this.actor(e.agentId ?? '')?.headWorld(_v) ?? _v.set(0, 1, 0), 0.8);
        break;
      case 'note.sent':
        for (const id of e.payload.to) {
          const desk = this.byId.get(id)?.desk;
          if (desk) w.emit('note', desk.screenCenter(), 0.5);
        }
        break;
      default:
        break;
    }
  }

  // ---------------------------------------------------------------------------
  // Saut dans le temps : tout se place directement (derrière un fondu)
  // ---------------------------------------------------------------------------
  /**
   * Recrues arrivées juste avant que la scène se reconstruise : elles repartent de l'ascenseur
   * au lieu d'apparaître à leur poste, pour qu'on les voie arriver.
   */
  readonly fresh = new Set<string>();
  snap(s: OfficeState, t: number) {
    const w = this.world;
    this.tweens.length = 0;
    w.machineBusyBy = null;
    w.brewingMug = null;
    w.coffeeSteam = 0;
    this.servingCoffee = null;
    this.elevatorHold = 0;
    this.passenger = null;
    this.nextElevator = 0;
    for (const d of w.allDesks) this.dropMug(d.mug);
    for (const c of w.chairs) {
      c.pullWanted = false;
      c.pos.copy(c.idlePos());
      c.targetPos.copy(c.pos);
      c.yaw = c.targetYaw = c.def.idle.yaw;
    }
    for (const door of w.doors) {
      door.open.snap(0);
      door.claim = null;
    }
    w.elevatorOpen.snap(0);
    for (const track of this.tracks) {
      const a = track.actor;
      a.clearTasks();
      a.resetHands();
      a.speech = null;
      a.talkTo = null;
      a.setActivity(null);
      track.route++;
      track.speechId = null;
      track.nodAt = null;
      track.screenKey = '';
      if (track.desk) {
        track.desk.shown = !!s.agents[track.id] || this.fresh.has(track.id);
        track.desk.appear = track.desk.shown ? 1 : 0;
      }
      const spot: Spot = this.fresh.has(track.id) ? { kind: 'away' } : this.desiredSpot(track, s, t);
      track.target = spot;
      track.settled = true;
      this.place(track, spot);
    }
    this.fresh.clear();
    // L'humeur, les bulles et les écrans de l'instant.
    for (const track of this.tracks) {
      const st = s.agents[track.id];
      // Un hochement déjà passé ne se rejoue pas après le saut.
      if (st) track.nodAt = st.nodAt;
      this.updateTrackDisplay(track, s, t);
    }
    this.boardKey = '';
    w.handouts.clear();
    if(s.meeting) for(const [chair,id] of s.order.entries()) {
      for(const folder of s.agents[id]!.folders) if(folder.meetingId===s.meeting.id) w.handouts.set(folder.taskId,{chair,start:0});
    }
    const b = s.board;
    if (b) {
      this.world.board.setBoard(b.title, b.agenda, b.decisions, b.heading);
      this.boardKey = `${b.meetingId}/${b.version ?? 0}/${b.heading ?? ''}:${b.decisions.length}`;
    } else this.world.board.clear();
    this.goalKey = '';
    this.updateBoards(s);
    this.updateAmbience(s);
    w.ambience.snap();
    // Laisser les ressorts se poser (bassins, regards, chaises) avant de montrer l'image.
    this.freeze = 1;
    for (let i = 0; i < 40; i++) this.step(1 / 30, t, s, true);
    this.freeze = s.paused ? 0 : 1;
    w.sounds.length = 0;
  }

  private hide(track: Track) {
    const inside = this.world.plan.spots.elevatorInside!;
    track.actor.placeAt(inside.x, inside.z, inside.yaw);
    track.actor.visible = false;
  }

  private place(track: Track, spot: Spot) {
    const a = track.actor;
    if (spot.kind === 'away') {
      this.hide(track);
      return;
    }
    a.visible = true;
    const seat = this.seatOf(track, spot);
    if (seat) {
      const chair = spot.kind === 'desk' ? track.desk!.chair : spot.kind === 'meeting' ? this.world.meetingChairs[spot.chair] : null;
      chair?.snapToWork();
      a.snapSeated(seat);
      return;
    }
    const p = this.standSpot(track, spot);
    if (!p) {
      this.hide(track);
      return;
    }
    a.placeAt(p.x, p.z, p.yaw);
    // Au mange-debout, le café à la main.
    if (spot.kind === 'bar' && track.desk && track.desk.mug.place === 'desk') {
      a.handJob(-1, [{ dur: 0.01, to: () => this.holdPose(-1) }], true);
      track.desk.mug.fill = 1;
      this.attachMug(a, track.desk.mug, -1, true);
    }
  }

  // ---------------------------------------------------------------------------
  // Image par image
  // ---------------------------------------------------------------------------
  /**
   * @param dt secondes de scène écoulées (déjà multipliées par la vitesse du replay)
   * @param t instant du journal affiché (ms)
   */
  update(dt: number, t: number, s: OfficeState) {
    this.step(dt, t, s, false);
  }

  private step(dt: number, t: number, s: OfficeState, preroll: boolean) {
    // Pause : les gestes ralentissent jusqu'à se figer, puis repartent en douceur.
    this.freeze = preroll ? this.freeze : damp(this.freeze, s.paused ? 0 : 1, 2.4, dt);
    const sdt = dt * (this.freeze < 0.02 ? 0 : this.freeze);
    this.time += sdt;
    this.tweens = this.tweens.filter((tw) => !tw(sdt));
    // Qui doit changer d'endroit. En réunion, on entre en commençant par le fond de la
    // salle et on sort en commençant par la porte : personne ne passe derrière une chaise tirée.
    const changes: { track: Track; want: Spot; key: number }[] = [];
    this.tracks.forEach((track, i) => {
      const want = this.desiredSpot(track, s, t);
      // Relire la destination à la fin du geste, même si plusieurs événements
      // se sont succédé pendant que le café coulait.
      if (this.passenger === track.actor || this.servingCoffee === track.actor || sameSpot(want, track.target)) return;
      const from = track.target;
      const key =
        want.kind === 'meeting' ? -this.chairDepth(want.chair) : from.kind === 'meeting' ? this.chairDepth(from.chair) - 100 : 100 + i;
      changes.push({ track, want, key });
    });
    changes.sort((a, b) => a.key - b.key);
    for (const { track, want } of changes) {
      if (preroll) {
        track.target = want;
        this.place(track, want);
      } else this.route(track, want, s);
    }
    for (const track of this.tracks) {
      if (track.settled && !track.actor.busy) this.settleActivity(track, s, t);
      this.updateTrackDisplay(track, s, t);
    }
    this.updateDesks(s, t);
    this.updateBoards(s);
    this.updateAmbience(s);
    const w = this.world;
    w.setPositions(this.actors.filter((a) => a.visible).map((a) => a.pos));
    w.update(sdt);
    for (const a of this.actors) a.update(sdt);
  }

  dispose() {
    for (const d of this.world.allDesks) d.mug.object.parent?.remove(d.mug.object);
  }
}

