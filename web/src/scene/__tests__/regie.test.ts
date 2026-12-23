import { readFileSync } from 'node:fs';
import { Box3, Group, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
  EVENT_TYPES,
  eventTime,
  parseJournalFile,
  parseEvent,
  suggestTeam,
  HoursSchema,
  objectiveOf,
  castOf,
  officeAt,
  speaking,
  type BureauEvent,
  type Company,
  type EventType,
} from '@bureau/shared';
import { JournalPlayer } from '../../journal/player.ts';
import { buildTracks } from '../../journal/derive.ts';
import { Regie, SHAREHOLDER } from '../regie/regie.ts';
import type { Actor } from '../avatar/actor.ts';
import type { Chair } from '../world/world.ts';
import { DIMS, PELVIS_STAND } from '../avatar/rig.ts';
import { CHAIR_SEAT, FLOOR, SOFA, STOOLS } from '../world/plan.ts';

// Seules les surfaces dessinées sur des canvas nécessitent un navigateur : ici, des
// doublures qui retiennent ce qu'on leur montre.
vi.mock('../world/screen.ts', () => ({
  ScreenDisplay: class {
    mode = 'off';
    title = '';
    setDocument(title: string) {
      this.title = title;
    }
    setTool() {
      this.mode = 'tool';
    }
    setFrame() {}
    setMode(m: string) {
      this.mode = m;
    }
    typeChar() {
      return 'a';
    }
    update() {}
  },
  BoardDisplay: class {
    decisions: string[] = [];
    agenda: string[] = [];
    setGoal() {}
    setAgenda(_t: string, items: string[]) {
      this.agenda = items;
      this.decisions = [];
    }
    setBoard(_t: string, items: string[], d: string[]) {
      this.agenda = items;
      this.decisions = [...d];
    }
    addDecision(d: string) {
      this.decisions.push(d);
    }
    clear() {
      this.agenda = [];
      this.decisions = [];
    }
    update() {}
  },
}));

const FPS = 30;

function loadDay(name: 'demo-day.json' | 'demo-day-8.json') {
  return parseJournalFile(JSON.parse(readFileSync(new URL(`../../../../shared/demo/${name}`, import.meta.url), 'utf8')));
}

/** Une scène complète, sans navigateur : le lecteur du journal et la régie. */
function setup(name: 'demo-day.json' | 'demo-day-8.json' = 'demo-day.json') {
  const { company, events } = loadDay(name);
  return setupJournal(company, events);
}

function setupJournal(company: Company, events: BureauEvent[]) {
  const regie = new Regie(company, castOf(company, events));
  const scene = new Group();
  for (const a of regie.actors) scene.add(a.rig.root);
  for (const d of regie.world.allDesks) scene.add(d.mug.object);
  const player = new JournalPlayer();
  const end = eventTime(events[events.length - 1]!);
  player.listen({ onEvent: (e) => regie.onEvent(e), onSeek: (t, s) => regie.snap(s, t) });
  // Le direct est loin devant : tout le journal se rejoue.
  player.load(company, events, { at: end + 3600000, rate: 1 }, 'test');
  return { company, events, regie, player, scene };
}

/** Joue `seconds` secondes réelles à la vitesse du lecteur, image par image. */
function play(ctx: ReturnType<typeof setup>, seconds: number, onStep?: (dt: number) => void) {
  const { player, regie } = ctx;
  const dt = 1 / FPS;
  for (let i = 0; i < seconds * FPS; i++) {
    player.update(dt * 1000);
    const sdt = dt * (player.mode === 'live' ? 1 : player.playing ? player.speed : 0);
    // Comme la scène : des pas de simulation d'au plus 1/60 s.
    const n = Math.max(1, Math.ceil(sdt / (1 / 60) - 1e-6));
    for (let k = 0; k < n; k++) {
      regie.update(sdt / n, player.t, player.state!);
      onStep?.(sdt / n);
    }
  }
}

function startOfDay(ctx: ReturnType<typeof setup>) {
  return eventTime(ctx.events.find((e) => e.type === 'day.started')!) - 2000;
}

const own = (regie: Regie, id: string) => {
  const ids = new Set<string>();
  const desk = regie.world.allDesks.find((d) => d.owner === id);
  if (desk) ids.add(desk.chair.def.id);
  const i = regie.order.indexOf(id);
  const chair = regie.world.meetingChairs[i < 0 ? regie.world.meetingChairs.length - 1 : i];
  if (chair) ids.add(chair.def.id);
  return ids;
};

// Dans le repère du siège, le coussin est une boîte aux arêtes arrondies.
// Mesurer la distance des deux capsules de chaque jambe, genou compris.
const seat = CHAIR_SEAT;
const cushionCore = new Box3(
  new Vector3(-seat.width / 2, seat.top - seat.height, seat.z - seat.depth / 2),
  new Vector3(seat.width / 2, seat.top, seat.z + seat.depth / 2),
).expandByScalar(-seat.radius);
const up = new Vector3(0, 1, 0);
const hip = new Vector3(), knee = new Vector3(), ankle = new Vector3(), sample = new Vector3();

function clearance(from: Vector3, to: Vector3, radius: number) {
  let gap = Infinity;
  for (let i = 0; i <= 16; i++) {
    gap = Math.min(gap, cushionCore.distanceToPoint(sample.lerpVectors(from, to, i / 16)));
  }
  // Même entre deux mesures, le point le plus proche est à un demi-pas au plus.
  return gap - seat.radius - radius - from.distanceTo(to) / 32;
}

function legClearance(actor: Actor, chair: Chair) {
  let gap = Infinity;
  for (const leg of actor.rig.legs) {
    leg.upper.getWorldPosition(hip).sub(chair.pos).applyAxisAngle(up, -chair.yaw);
    leg.lower.getWorldPosition(knee).sub(chair.pos).applyAxisAngle(up, -chair.yaw);
    leg.end.getWorldPosition(ankle).sub(chair.pos).applyAxisAngle(up, -chair.yaw);
    gap = Math.min(gap, clearance(hip, knee, DIMS.thighRadius * actor.s), clearance(knee, ankle, DIMS.shinRadius * actor.s));
  }
  return gap;
}

it('rejoue la fondation à deux, la proposition et la version retenue, sans faire entrer les recrues avant l’accord', () => {
  const [lead, recruit] = suggestTeam({ type: 'app', stage: 'nouveau' });
  const company: Company = {
    id: 'promenades',
    name: 'Balade',
    team: 'app-mobile',
    demo: false,
    guided: true,
    roster: 'journal',
    founders: [lead!, recruit!],
    extras: false,
  };
  const start = Date.parse('2026-12-21T09:00:00Z');
  const events: BureauEvent[] = [];
  function add(ms: number, type: EventType, payload: unknown, agentId?: string) {
    const seq = events.length + 1;
    events.push(
      parseEvent({
        type,
        payload,
        seq,
        agentId,
        id: 'evt_' + seq,
        companyId: company.id,
        dayId: '2026-12-21',
        proof: null,
        meetingId: ms >= 17500 && ms <= 80000 ? 'fondation' : undefined,
        at: new Date(start + ms).toISOString(),
      }),
    );
  }
  const pitch = 'Organiser des promenades entre voisins.';
  const charter = {
    version: 1,
    name: 'Ensemble',
    pitch,
    target: 200,
    deadline: '2027-05-01',
    why: '40 abonnés à 5 €.',
    team: [{ member: recruit, why: 'Préparer le parcours.' }],
    waiting: [],
    strategy: ['Tester dans un quartier.'],
    now: ['Rédiger un plan'],
    later: ['Mesurer les ventes'],
  };
  const accepted = { ...charter, name: company.name, target: 250 };
  add(0, 'foundation.started', { pitch });
  add(5500, 'agent.hired', { member: lead, origin: 'creation' }, lead!.id);
  add(
    17500,
    'meeting.started',
    { kind: 'fondation', title: 'Fondation', agenda: [pitch], participants: [lead!.id], leadId: lead!.id },
    lead!.id,
  );
  add(37500, 'shareholder.said', { mode: 'fondation', text: pitch });
  add(53000, 'approval.requested', { charter, requestId: 'plan', title: 'Proposition', detail: charter.why }, lead!.id);
  add(
    53003,
    'usage.recorded',
    { model: 'opus', effort: 'high', input: 20, output: 100, usd: null, context: 20, interrupted: false },
    lead!.id,
  );
  add(80000, 'approval.answered', { requestId: 'plan', answer: 'accepte', version: 1, modified: true }, lead!.id);
  add(80000, 'company.founded', {
    charter: accepted,
    objective: objectiveOf(accepted),
    requestId: 'plan',
    structureId: 'str_test',
    hours: HoursSchema.parse({ mode: 'journee' }),
    admin: false,
  });
  add(80000, 'meeting.ended', { summary: 'Plan adopté.' }, lead!.id);
  add(80000, 'day.started', { goal: { title: '250 €', detail: 'Ventes mensuelles', progress: 0 } });
  add(89000, 'agent.hired', { member: recruit, origin: 'creation' }, recruit!.id);
  const ctx = setupJournal(company, events);
  const { regie, player } = ctx;
  const board = regie.world.board as unknown as { decisions: string[] };
  player.seek(start);
  player.setPlaying(true);
  play(ctx, 38);
  for (const actor of [regie.actor(lead!.id)!, regie.shareholder]) {
    expect(actor.visible).toBe(true);
    expect(actor.seat?.id).toMatch(/^reunion-/);
  }
  player.seek(start + 53000);
  play(ctx, 11);
  expect(board.decisions[0]).toBe(charter.name);
  expect(regie.actor(recruit!.id)?.visible).toBe(false);
  play(ctx, 8);
  expect(board.decisions[0]).toBe(accepted.name);
  expect(board.decisions[1]).toContain('250');
  player.seek(start + 95000);
  expect(regie.actor(recruit!.id)?.visible).toBe(true);
  player.seek(start + 40000);
  expect(regie.actor(recruit!.id)?.visible).toBe(false);
  expect(board.decisions).toEqual([]);
  regie.dispose();
});

describe('la journée de démonstration, rejouée en entier', () => {
  it.each([
    ['demo-day.json', 7],
    ['demo-day-8.json', 9],
  ] as const)('%s : personne ne se téléporte, ne traverse personne, ni une chaise, ni un tabouret', (name, people) => {
    const ctx = setup(name);
    const { regie, player } = ctx;
    expect(regie.actors.length).toBe(people + 1);
    player.seek(startOfDay(ctx));
    player.setSpeed(10);
    player.setPlaying(true);
    const chairs = regie.world.chairs;
    const owned = new Map(regie.actors.map((a) => [a.id, own(regie, a.id)]));
    const last = new Map<string, Vector3>();
    let maxStep = 0;
    let maxDip = 0;
    const departures = new Set<string>();
    let bodies = Infinity;
    let chair = Infinity;
    let cushionGap = Infinity;
    let stool = Infinity;
    let moved = 0;
    const stuckSince = new Map<string, number>();
    let longestStuck = 0;
    let time = 0;
    const sofaFront = SOFA.z + Math.max(SOFA.depth / 2, SOFA.cushion.z + SOFA.cushion.depth / 2);
    const bounds = new Box3();
    let sofaChecks = 0;
    const end = eventTime(ctx.events[ctx.events.length - 1]!) + 40000;
    let guard = 0;
    while (player.t < end && guard++ < 400) {
      play(ctx, 1, (dt) => {
        time += dt;
        for (const a of regie.actors) {
          a.rig.pelvis.updateWorldMatrix(true, false);
          const p = a.rig.pelvis.getWorldPosition(new Vector3());
          const prev = last.get(a.id);
          // Déplacement au sol (le bassin monte et descend en marchant, ce n'est pas un saut).
          if (a.visible && prev && dt > 0) maxStep = Math.max(maxStep, Math.hypot(p.x - prev.x, p.z - prev.z) / dt);
          if (prev && !a.visible) {
            expect(prev.x).toBeLessThan(FLOOR.minX);
            expect(regie.world.elevatorOpen.value).toBe(0);
            departures.add(a.id);
          }
          if (a.visible && a.posture === 'stand') {
            maxDip = Math.max(maxDip, PELVIS_STAND - p.y / a.s);
          }
          if (a.visible) last.set(a.id, p.clone());
          else last.delete(a.id);
          if (!a.visible) continue;
          if (a.blockedBy) {
            if (!stuckSince.has(a.id)) stuckSince.set(a.id, time);
            longestStuck = Math.max(longestStuck, time - stuckSince.get(a.id)!);
          } else stuckSince.delete(a.id);
          // Approche, demi-tour, assise, pivot avec la chaise et lever.
          for (const c of chairs) {
            if (c.occupant === a.id && a.pos.distanceToSquared(c.pos) < 0.42 ** 2) {
              cushionGap = Math.min(cushionGap, legClearance(a, c));
            }
          }
          // Sur le canapé, les mollets et les chaussures restent devant le coussin.
          if (a.posture === 'seated' && a.seat?.id.startsWith('canape-')) {
            a.rig.root.updateMatrixWorld(true);
            for (const leg of a.rig.legs) expect(bounds.setFromObject(leg.lower, true).min.z).toBeGreaterThan(sofaFront);
            sofaChecks++;
          }
          if (a.posture !== 'stand' || !a.walking) continue;
          moved++;
          for (const c of chairs) {
            if (owned.get(a.id)!.has(c.def.id)) continue;
            chair = Math.min(chair, Math.hypot(c.pos.x - a.pos.x, c.pos.z - a.pos.z));
          }
          for (const s of STOOLS) stool = Math.min(stool, Math.hypot(s.x - a.pos.x, s.z - a.pos.z));
          for (const b of regie.actors) {
            if (b === a || !b.visible) continue;
            bodies = Math.min(bodies, Math.hypot(b.pos.x - a.pos.x, b.pos.z - a.pos.z));
          }
        }
      });
    }
    expect(player.t).toBeGreaterThanOrEqual(end);
    expect(moved).toBeGreaterThan(FPS * 60);
    expect(sofaChecks).toBeGreaterThan(0);
    // Jamais de saut : au plus une course (1,6 m/s) avec un écart pour éviter quelqu'un.
    // Une téléportation de 30 cm en une image donnerait 9 m/s.
    expect(maxStep).toBeLessThan(3.5);
    expect(bodies).toBeGreaterThan(0.26);
    expect(chair).toBeGreaterThan(0.27);
    expect(Number.isFinite(cushionGap)).toBe(true);
    expect(cushionGap).toBeGreaterThan(0);
    expect(stool).toBeGreaterThan(0.22);
    expect(regie.world.doorClips).toBe(0);
    // Virages, redémarrages et demi-tours devant la chaise compris.
    console.info(`${name} : descente maximale du bassin ${(maxDip * 100).toFixed(1)} cm à taille standard`);
    expect(maxDip).toBeLessThan(0.06);
    // Un pied en appui ne glisse presque pas, même en pleine foule.
    const slide = Math.max(...regie.actors.map((a) => a.footSlide));
    console.info(`${name} : glissement maximal d'un pied en appui ${(slide * 1000).toFixed(1)} mm`);
    expect(slide).toBeLessThan(0.001);
    // Céder le passage, oui ; rester coincé, non.
    expect(longestStuck).toBeLessThan(6);
    // À la fin de la journée, tout le monde est reparti.
    expect(departures.size).toBe(people + 1);
    expect(regie.actors.every((a) => !a.visible)).toBe(true);
  }, 120000);
});

it('Lila emporte sa tasse vide et la reprend pleine même si une tâche arrive pendant le café', () => {
  const ctx = setup();
  const { regie, player, events } = ctx;
  // La première pause de Lila au mange-debout, près de la machine (le canapé est tiré au sort par l'événement).
  const idle = events.find(
    (e) => e.type === 'agent.idle' && e.agentId === 'agt_lila' && officeAt(ctx.company, events, eventTime(e)).agents['agt_lila']!.spot.kind === 'bar',
  )!;
  const desk = regie.world.allDesks.find((d) => d.owner === idle.agentId)!;
  const { mug } = desk;
  const coffee = mug.object.getObjectByName('coffee')!;
  const sequence: string[] = [];
  let filling = false;
  player.seek(eventTime(idle) - 1000);
  play(ctx, 44, () => {
    if (mug.place !== sequence.at(-1)) {
      sequence.push(mug.place);
      if (mug.place === 'hand') {
        const returning = sequence.includes('machine');
        expect(mug.holder).toBe(idle.agentId);
        expect(coffee.visible).toBe(returning);
        expect(mug.fill).toBe(returning ? 1 : 0);
      }
    }
    if (mug.fill > 0 && mug.fill < 1 && mug.place === 'machine') filling = true;
  });
  expect(filling).toBe(true);
  expect(sequence).toEqual(['desk', 'hand', 'machine', 'hand', 'desk']);
  expect(mug.object.position.distanceTo(desk.mugSpot())).toBeLessThan(0.001);
  expect(regie.world.machineBusyBy).toBeNull();
});

describe('chaque événement du journal a son effet visible', () => {
  it('tous les types d’événements', () => {
    const ctx = setup();
    const { regie, player, events } = ctx;
    const emitted: string[] = [];
    const emit = regie.world.emit.bind(regie.world);
    regie.world.emit = (cue, at, gain) => {
      emitted.push(cue);
      emit(cue, at, gain);
    };
    const actor = (id?: string) => regie.actor(id ?? '')!;
    const desk = (id?: string) => regie.world.allDesks.find((d) => d.owner === id)!;
    const screen = (id?: string) => desk(id).screen as unknown as { mode: string };
    const board = regie.world.board as unknown as { decisions: string[]; agenda: string[] };
    const seated = (id: string, prefix: string) => actor(id).posture === 'seated' && !!actor(id).seat?.id.startsWith(prefix);
    const near = (id: string, x: number, z: number, d = 0.35) => Math.hypot(actor(id).pos.x - x, actor(id).pos.z - z) < d;

    /** Ce qui doit se voir après l'événement, et dans quel délai (secondes de scène). */
    const checks: Record<EventType, (e: BureauEvent) => [() => boolean, number]> = {
      'day.started': () => [() => regie.world.ambience.lightsTarget === 1 && regie.actors.some((a) => a.visible), 15],
      'task.assigned': e => [() => e.type === 'task.assigned' && desk(e.agentId).folders.includes(e.payload.taskId), 1],
      'task.ended': e => [() => e.type === 'task.ended' && !desk(e.agentId).folders.includes(e.payload.taskId), 1],
      'skill.updated': e => [() => e.type === 'skill.updated' && regie.world.pages.some(p => p.content === e.payload.skill.content), 1],
      'usage.recorded': e => [() => e.type === 'usage.recorded' && player.state!.agents[e.agentId!]!.effort === e.payload.effort, 1],
      'decision.closed': e => [() => e.type === 'decision.closed' && player.state!.closed.includes(e.payload.decisionId), 1],
      'task.started': (e) => [
        () => ['typing', 'thinking'].includes(actor(e.agentId).activity ?? '') && ['doc', 'tool'].includes(screen(e.agentId).mode),
        25,
      ],
      'agent.thinking': (e) => [() => actor(e.agentId).activity === 'thinking', 6],
      'tool.called': (e) => [() => screen(e.agentId).mode === 'tool', 4],
      'action.done': (e) => [() => actor(e.agentId).icon === 'done', 1],
      'action.failed': (e) => [() => actor(e.agentId).icon === 'failed' && actor(e.agentId).activity === 'slump', 3],
      'agent.idle': (e) => [
        () => {
          const a = actor(e.agentId);
          const bar = regie.world.plan.spots;
          return seated(e.agentId!, 'canape-') || near(e.agentId!, bar.chatA!.x, bar.chatA!.z) || near(e.agentId!, bar.chatB!.x, bar.chatB!.z) || a.seat?.id === desk(e.agentId).chair.def.id;
        },
        30,
      ],
      'meeting.started': (e) => [() => e.type === 'meeting.started' && e.payload.participants.some((id) => seated(id, 'reunion-')), 25],
      'message.said': (e) => [() => e.type === 'message.said' && actor(e.agentId).speech?.text === e.payload.text, 1],
      'decision.made': (e) => [() => e.type === 'decision.made' && board.decisions.includes(e.payload.text), 1],
      'meeting.ended': (e) => [() => !!e.agentId && seated(e.agentId, 'chaise-'), 30],
      'note.sent': (e) => [() => e.type === 'note.sent' && e.payload.to.every((id) => desk(id).note), 1],
      'aside.started': (e) => [
        () => {
          if (e.type !== 'aside.started') return false;
          const a = actor(e.agentId);
          const host = actor(e.payload.with[0]);
          return a.posture === 'stand' && !a.walking && Math.hypot(a.pos.x - host.pos.x, a.pos.z - host.pos.z) < 1.6;
        },
        25,
      ],
      'aside.ended': (e) => [() => !!e.agentId && seated(e.agentId, 'chaise-'), 30],
      'shareholder.said': () => [() => regie.shareholder.visible && !!regie.shareholder.speech, 4],
      'crisis.called': () => [() => regie.world.ambience.crisisTarget === 1 && emitted.includes('alarm'), 1],
      'approval.requested': (e) => [() => actor(e.agentId).icon === 'approval' && actor(e.agentId).activity === 'raiseHand', 4],
      'approval.answered': (e) => [() => actor(e.agentId).icon !== 'approval' && actor(e.agentId).mood === 'ravi', 2],
      'login.requested': (e) => [() => actor(e.agentId).icon === 'login', 2],
      'login.completed': (e) => [() => actor(e.agentId).icon !== 'login', 2],
      // Il revient à son poste, cesse de taper et suit son écran ; puis la main lui est rendue.
      'control.taken': (e) => [() => actor(e.agentId).activity === 'reading' && screen(e.agentId).mode === 'tool' && seated(e.agentId!, 'chaise-'), 40],
      'control.returned': () => [() => !player.state!.control, 1],
      'milestone.reached': () => [() => emitted.includes('gong') && regie.actors.some((a) => a.activity === 'cheer'), 4],
      'engine.paused': () => [() => regie.world.ambience.dimTarget === 1, 1],
      'engine.resumed': () => [() => regie.world.ambience.dimTarget === 0, 1],
      'limit.reached': () => [
        () =>
          regie.actors
            .filter((a) => a.id !== SHAREHOLDER.id)
            .every((a) => (['agt_nora', 'agt_lila', 'agt_ines', 'agt_admin'].includes(a.id) ? a.activity === 'sleeping' : a.activity !== 'sleeping')),
        25,
      ],
      'limit.reset': () => [() => regie.actors.every((a) => a.activity !== 'sleeping'), 6],
      'quota.updated': (e) => [() => e.type === 'quota.updated' && player.state!.quotas[e.payload.provider]?.session === e.payload.session, 1],
      'day.ended': () => [() => regie.actors.every((a) => !a.visible), 45],
      'help.requested': (e) => [() => actor(e.agentId).icon === 'help', 2],
      'help.answered': (e) => [() => actor(e.agentId).icon !== 'help' && actor(e.agentId).mood === 'ravi', 2],
      'agent.hired': (e) => [() => seated(e.agentId!, 'chaise-'), 45],
      'agent.updated': (e) => [() => e.type === 'agent.updated' && player.state!.members[e.agentId!]?.model === e.payload.member.model, 1],
      'agent.departed': (e) => [() => !actor(e.agentId).visible, 45],
      'memory.seeded': () => [() => true, 1],
      'foundation.started': () => [() => !!player.state!.foundation, 1],
      'company.founded': () => [() => !!player.state!.name && !!player.state!.goal, 1],
      // Aucun geste : la vente se voit par le temps fort, et compte dans le chiffre de la structure.
      'revenue.recorded': () => [() => player.state!.results.sales > 0, 1],
      'revenue.refunded': () => [() => true, 1],
      // Aucun geste : un service branché se lit dans « Fait » et dans le panneau Moteur.
      'service.connected': () => [() => true, 1],
      'service.disconnected': () => [() => true, 1],
    };

    player.seek(startOfDay(ctx));
    player.setSpeed(1);
    player.setPlaying(true);
    const pending: { e: BureauEvent; test: () => boolean; left: number }[] = [];
    const seen = new Set<EventType>();
    const failures: string[] = [];
    player.listen({
      onEvent: (e) => {
        const [test, within] = checks[e.type](e);
        pending.push({ e, test, left: within });
      },
    });
    const end = eventTime(events[events.length - 1]!) + 40000;
    let guard = 0;
    while (player.t < end && guard++ < 6000) {
      play(ctx, 0.5, (dt) => {
        for (let i = pending.length - 1; i >= 0; i--) {
          const p = pending[i]!;
          if (p.test()) {
            seen.add(p.e.type);
            pending.splice(i, 1);
            continue;
          }
          p.left -= dt;
          // Un événement suivant pour le même employé peut légitimement remplacer l'effet.
          if (p.left < 0) {
            failures.push(`${p.e.type} ${p.e.id}`);
            pending.splice(i, 1);
          }
        }
      });
    }
    // Chaque type d'événement s'est vu au moins une fois, et presque toujours.
    console.info(`effets vus : ${events.length - failures.length} sur ${events.length} ; non vus à temps : ${failures.join(', ') || 'aucun'}`);
    // Le jour 0 n'existe qu'à la création d'une company : la journée de démo n'en a pas.
    // Le jour 0 et les services branchés n'existent que dans une vraie company : la journée de démo n'en a pas.
    const absent = ['foundation.started', 'company.founded', 'memory.seeded', 'revenue.refunded', 'service.connected', 'service.disconnected'];
    expect([...EVENT_TYPES].filter((t) => !seen.has(t) && !absent.includes(t))).toEqual([]);
    expect(failures.length).toBeLessThanOrEqual(Math.ceil(events.length * 0.05));
  }, 120000);
});

describe('sauts dans le temps', () => {
  it('scène et conversation restent synchronisées après 20 sauts au hasard', () => {
    const ctx = setup();
    const { regie, player, events } = ctx;
    const tracks = buildTracks(events);
    const start = eventTime(events[0]!);
    const end = eventTime(events[events.length - 1]!);
    let seed = 1234567;
    const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    const expectInSync = () => {
      const s = player.state!;
      const t = player.t;
      // Ce que montre la conversation à cet instant : tous les messages déjà dits, et aucun autre.
      const said = tracks.dit.filter((it) => it.kind === 'message' && eventTime(it.e) <= t);
      for (const a of regie.actors) {
        if (a.id === SHAREHOLDER.id) continue;
        const st = s.agents[a.id];
        // Présent ou non (sauf pendant une arrivée ou un départ par l'ascenseur). Une recrue
        // avant son arrivée ou après son départ n'a pas d'état : elle est hors des locaux.
        if (!a.busy) expect(a.visible, `${a.id} visible`).toBe(!!st?.present);
        if (!st) continue;
        // Une bulle à l'écran est une phrase déjà dans la conversation.
        if (a.speech) expect(said.some((it) => it.kind === 'message' && it.e.payload.text === a.speech!.text)).toBe(true);
        // Celui qui parle à cet instant a sa bulle.
        if (speaking(st, t) && st.speech!.at <= t - 300) expect(a.speech?.text, `${a.id} parle`).toBe(st.speech!.text);
      }
    };
    for (let i = 0; i < 20; i++) {
      const t = start + rand() * (end - start);
      player.seek(t);
      player.setSpeed(([1, 2, 3, 10] as const)[i % 4]!);
      player.setPlaying(true);
      // Juste après le saut : chacun est à sa place, d'après l'état du journal.
      const s = player.state!;
      for (const a of regie.actors) {
        if (a.id === SHAREHOLDER.id) continue;
        // Une recrue avant son arrivée, ou après son départ, n'a pas d'état : elle est hors des locaux.
        const st = s.agents[a.id];
        if (!st) {
          expect(a.visible).toBe(false);
          continue;
        }
        expect(a.visible).toBe(st.present);
        if (!st.present) continue;
        const spot = st.spot;
        if (spot.kind === 'desk') expect(a.seat?.id).toBe(regie.world.allDesks.find((d) => d.owner === a.id)!.chair.def.id);
        if (spot.kind === 'meeting' && spot.chair >= 0) expect(a.seat?.id).toBe(regie.world.meetingChairs[spot.chair]!.def.id);
        if (spot.kind === 'sofa') expect(a.seat?.id).toBe(`canape-${spot.place}`);
        if (spot.kind === 'bar' || spot.kind === 'visit') expect(a.posture).toBe('stand');
      }
      expectInSync();
      // Puis la lecture reprend : la scène suit le journal.
      play(ctx, 4);
      expectInSync();
    }
  }, 120000);

  it('un même journal donne toujours le même spectacle', () => {
    const run = () => {
      const ctx = setup();
      ctx.player.seek(startOfDay(ctx));
      ctx.player.setSpeed(3);
      ctx.player.setPlaying(true);
      play(ctx, 40);
      return ctx.regie.actors.map((a) => `${a.id}:${a.pos.x.toFixed(5)},${a.pos.z.toFixed(5)}:${a.activity}`);
    };
    expect(run()).toEqual(run());
  }, 60000);
});

it('Nora porte le dossier jusqu’à Samir puis rejoint la page de méthode révisée', () => {
  const ctx = setup();
  const { regie, player, events } = ctx;
  const delivery = events.find(x => x.type === 'task.assigned' && x.payload.taskId === 't-samir-6')!;
  const update = events.filter(x => x.type === 'skill.updated').at(-1)!;
  for (const event of [delivery, update]) {
    player.seek(eventTime(event) - 1000);
    player.setPlaying(true);
    let held = false;
    play(ctx, 13, () => { if (regie.world.deliveryHand) held = true; });
    expect(held).toBe(true);
    const nora = regie.actor(regie.leadId)!;
    expect(nora.walking).toBe(false);
    if (event === delivery) {
      expect(nora.pos.distanceTo(regie.actor(delivery.agentId!)!.pos)).toBeLessThan(1.2);
    } else {
      expect(nora.pos.z).toBeLessThan(-2.95);
      expect(regie.world.pages.some(p => p.content.includes('origine'))).toBe(true);
    }
  }
});
