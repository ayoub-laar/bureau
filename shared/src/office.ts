import type { Effort, Skill, PayloadOf, BureauEvent, Charter, Company, ScreenContent } from './events.ts';
import { charterLines, goalOf } from './founding.ts';
import { baseMoodForQuota, type Mood } from './mood.ts';
import { LOAD_TEST_EXTRAS, MODEL_INFO, teamTemplate, type Provider, type TeamMember } from './team.ts';
import { ADMIN_MEMBER } from './admin.ts';

/**
 * État du bureau à un instant donné, déduit du journal seul (fonction pure).
 * La scène s'y place après un saut dans le temps ; pendant la lecture, elle anime
 * le passage d'un état au suivant. Les panneaux lisent les mêmes événements.
 */

/** Où se trouve quelqu'un. La scène traduit chaque endroit en position et en posture. */
export type Spot =
  | { kind: 'away' }
  | { kind: 'desk' }
  /** Chaise de la salle de réunion (0 : tête de table, l'animateur) ; -1 : debout près du tableau. */
  | { kind: 'meeting'; chair: number }
  | { kind: 'sofa'; place: number }
  /** Mange-debout de la cafétéria, un café à la main. */
  | { kind: 'bar'; place: number }
  /** Debout au poste d'un collègue (aparté, ou l'actionnaire qui parle à quelqu'un). */
  | { kind: 'visit'; host: string; side: 0 | 1 }
  | { kind: 'methods' }
  /** L'actionnaire, debout dans l'allée de l'open space. */
  | { kind: 'aisle' };

export type RequestKind = 'login' | 'approval' | 'help';

export interface PendingRequest {
  id: string;
  kind: RequestKind;
  agentId: string;
  title: string;
  at: number;
  eventId: string;
}

export interface AgentState {
  id: string;
  provider: Provider;
  lead: boolean;
  present: boolean;
  spot: Spot;
  /** Instant où il a rejoint cet endroit (ms). */
  spotAt: number;
  task: { id: string; title: string; at: number; screen: { title: string; text: string } } | null;
  tool: { id?: string; label: string; detail?: string; screen?: ScreenContent; at: number } | null;
  /** Réfléchit depuis cet instant (main au menton, bulle « … »), jusqu'à son prochain geste. */
  thinkingAt: number | null;
  effort?: Effort;
  folders: PayloadOf<'task.assigned'>[];
  /** Disponible : rien à faire pour le moment. */
  idle: boolean;
  /** Quota épuisé chez son fournisseur : il dort sur son bureau. */
  asleep: boolean;
  /** Instant du réveil (il s'étire). */
  wokeAt: number | null;
  request: PendingRequest | null;
  /** Dernier résultat : coche ou erreur au-dessus de la tête, quelques secondes. */
  result: { ok: boolean; title: string; at: number } | null;
  /** Notes reçues, pas encore lues : un post-it sur son écran. */
  notes: { from: string; text: string; at: number }[];
  speech: { text: string; at: number; eventId: string; to: string[] } | null;
  /** Humeur passagère (avec sa raison) ; l'humeur de fond vient du quota. */
  mood: { mood: Mood; reason: string; at: number; until: number } | null;
  /** Hoche la tête (réponse reçue). */
  nodAt: number | null;
  /** Applaudit (temps fort). */
  cheerAt: number | null;
}

export interface MeetingState {
  id: string;
  kind: 'matin' | 'point' | 'bilan' | 'crise' | 'ponctuelle' | 'fondation';
  title: string;
  agenda: string[];
  participants: string[];
  leadId: string;
  at: number;
}

export interface AsideState {
  id: string;
  /** L'initiateur d'abord. */
  participants: string[];
  where: 'poste' | 'cafeteria';
  topic: string;
  at: number;
}

export interface QuotaState {
  session: number;
  week: number;
  sessionResetsAt: string | null;
  weekResetsAt: string | null;
}

export interface OfficeState {
  /** Dernier événement appliqué. */
  seq: number;
  at: number;
  dayId: string | null;
  day: 'avant' | 'ouvert' | 'ferme';
  dayStartedAt: number | null;
  dayEndedAt: number | null;
  summary: string | null;
  goal: { title: string; detail: string; progress: number; revenueTarget?: number } | null;
  /**
   * Ventes prouvées. `sales` : commandes encore valables. Par mois de Paris (« 2027-02 ») :
   * montant remboursements déduits, commandes relevées et part remboursée.
   */
  results: { sales: number; months: Record<string, { amount: number; sales: number; refunded: number }>; lastSale: { at: number; amount: number; label: string } | null };
  skills: Skill[];
  /** Déplacements courts de la direction, déduits des faits entre deux réunions. */
  errands: { at: number; host: string | null }[];
  closed: string[];
  order: string[];
  leadId: string;
  agents: Record<string, AgentState>;
  /** Fiche en vigueur de chaque employé présent dans l'effectif. */
  members: Record<string, TeamMember>;
  meeting: MeetingState | null;
  /**
   * Le tableau de la salle de réunion garde la dernière réunion. `heading` remplace « Décisions »
   * (la proposition de fondation), `version` repart d'un tableau propre à chaque version.
   */
  board: { title: string; agenda: string[]; decisions: string[]; meetingId: string; heading?: string; version?: number } | null;
  /** Nom validé en réunion de fondation : l'enseigne s'allume. */
  name: string | null;
  /** Dernière proposition de fondation présentée à Ayoub. */
  charter: Charter | null;
  foundation: { pitch: string; failure?: { id: string; cause: string } } | null;
  asides: Record<string, AsideState>;
  crisis: { reason: string; at: number } | null;
  paused: { at: number; reason: string | null } | null;
  limits: Partial<Record<Provider, { resetsAt: string; at: number; window: 'session' | 'semaine' }>>;
  quotas: Partial<Record<Provider, QuotaState & { at: number }>>;
  trophies: { id: string; title: string; trophy: string; at: number; eventId: string; dayId: string }[];
  /** Ton avatar : où il va, et jusqu'à quand il reste. */
  shareholder: { spot: Spot; at: number; until: number | null; text: string; mode: 'tous' | 'a' | 'crise' | 'fondation' } | null;
  requests: Record<string, PendingRequest>;
  lastMilestone: { at: number; eventId: string; title: string } | null;
  /** Ayoub a la main sur le navigateur de cet employé, depuis cet instant. */
  control: { agentId: string; site: string | null; at: number } | null;
}

// ---------------------------------------------------------------------------
// Durées (temps du journal, en ms)
// ---------------------------------------------------------------------------
/** Temps de lecture d'une bulle : la phrase s'écrit, puis reste un instant. */
export function speechMs(text: string) {
  return Math.round((text.length / 14 + 2.2) * 1000);
}
export const DELIVERY_MS = 14000;
export const RESULT_MS = 4000;
export const HAND_RAISE_MS = 4500;
export const NOD_MS = 1800;
export const CHEER_MS = 6500;
export const STRETCH_MS = 2600;
export const SHAREHOLDER_VISIT_MS = 22000;
const PASSING_MOOD_MS: Partial<Record<Mood, number>> = { ravi: 45000, fete: 120000, inquiet: 150000, decu: 150000 };

// ---------------------------------------------------------------------------
// Équipe
// ---------------------------------------------------------------------------
/** Le même employé sur un modèle Claude, quand ChatGPT n'est pas connecté : personne n'est embauché sans pouvoir travailler. */
export function onClaude<T extends { model: TeamMember['model'] }>(m: T): T {
  return MODEL_INFO[m.model].provider === 'claude' ? m : { ...m, model: m.model === 'luna' ? 'haiku' : 'sonnet' };
}
/** Employés d'une company, dans l'ordre : la direction d'abord. */
export function rosterOf(company: Pick<Company, 'team' | 'extras' | 'claudeOnly'>): TeamMember[] {
  const team = teamTemplate(company.team);
  const members = [...team.members, ...(company.extras ? LOAD_TEST_EXTRAS : [])];
  if (company.claudeOnly) {
    for (const [i, m] of members.entries()) {
      if (MODEL_INFO[m.model].provider !== 'claude') members[i] = { ...m, model: 'sonnet' };
    }
  }
  const lead = members.find((m) => m.lead) ?? members[0]!;
  return [lead, ...members.filter((m) => m !== lead)];
}

/**
 * Tous les employés que la scène doit connaître : l'équipe de départ, puis les recrues du
 * journal, avec leur dernière fiche. Une company à équipe prête garde son modèle.
 */
export function castOf(company: Pick<Company, 'team' | 'extras' | 'claudeOnly' | 'roster' | 'founders' | 'admin'>, events: BureauEvent[]): TeamMember[] {
  const byId = new Map<string, TeamMember>();
  for (const m of company.roster === 'journal' ? (company.founders ?? []) : rosterOf(company)) byId.set(m.id, m as TeamMember);
  for (const e of events)
    if (e.type === 'agent.hired' || e.type === 'agent.updated') byId.set(e.payload.member.id, e.payload.member as TeamMember);
  const all = [...byId.values()];
  const lead = all.find((m) => m.lead);
  const cast = lead ? [lead, ...all.filter((m) => m !== lead)] : all;
  return company.admin ? [...cast, ADMIN_MEMBER] : cast;
}

/** Chaise de réunion attribuée à chacun : toujours la même, d'une réunion à l'autre. */
export const MEETING_CHAIRS = 8;
export function meetingChairOf(order: string[], id: string) {
  const i = order.indexOf(id);
  return i >= 0 && i < MEETING_CHAIRS ? i : -1;
}
/** L'actionnaire prend le bout de table libre, sinon il reste debout près du tableau. */
export function shareholderChair(order: string[]) {
  return order.length < MEETING_CHAIRS ? MEETING_CHAIRS - 1 : -1;
}

export const SOFA_PLACES = 2;
export const BAR_PLACES = 2;

function newAgent(m: TeamMember, lead: boolean): AgentState {
  return {
    id: m.id,
    provider: MODEL_INFO[m.model].provider,
    lead,
    present: false,
    spot: { kind: 'away' },
    spotAt: 0,
    task: null,
    folders: [],
    tool: null,
    thinkingAt: null,
    idle: false,
    asleep: false,
    wokeAt: null,
    request: null,
    result: null,
    notes: [],
    speech: null,
    mood: null,
    nodAt: null,
    cheerAt: null,
  };
}

/**
 * Bureau avant le premier événement. Une company créée par le parcours (`roster: journal`)
 * part vide : ses employés arrivent par `agent.hired`.
 */
export function initialOffice(company: Pick<Company, 'team' | 'extras' | 'claudeOnly' | 'roster' | 'admin'>): OfficeState {
  const roster = company.roster === 'journal' ? [] : rosterOf(company);
  const agents: Record<string, AgentState> = {};
  const members: Record<string, TeamMember> = {};
  for (const m of roster) {
    agents[m.id] = newAgent(m, m === roster[0]);
    members[m.id] = m;
  }
  // L'agent administratif a un poste, hors de l'équipe : ni réunion, ni tâche de la direction.
  if (company.admin) agents[ADMIN_MEMBER.id] = newAgent(ADMIN_MEMBER, false);
  return {
    seq: -1,
    at: 0,
    dayId: null,
    day: 'avant',
    dayStartedAt: null,
    dayEndedAt: null,
    summary: null,
    goal: null,
    results: { sales: 0, months: {}, lastSale: null },
    skills: [],
    errands: [],
    closed: [],
    order: roster.map((m) => m.id),
    leadId: roster[0]?.id ?? '',
    agents,
    members,
    meeting: null,
    board: null,
    name: null,
    charter: null,
    foundation: null,
    asides: {},
    crisis: null,
    paused: null,
    limits: {},
    quotas: {},
    trophies: [],
    shareholder: null,
    requests: {},
    lastMilestone: null,
    control: null,
  };
}

// ---------------------------------------------------------------------------
// Réducteur
// ---------------------------------------------------------------------------
function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function eventTime(e: Pick<BureauEvent, 'at'>) {
  return Date.parse(e.at);
}

function cloneState(s: OfficeState): OfficeState {
  const agents: Record<string, AgentState> = {};
  for (const [id, a] of Object.entries(s.agents)) agents[id] = { ...a };
  return { ...s, agents, asides: { ...s.asides }, limits: { ...s.limits }, quotas: { ...s.quotas }, requests: { ...s.requests } };
}

function sameSpot(a: Spot, b: Spot) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function moveTo(a: AgentState, spot: Spot, at: number) {
  if (sameSpot(a.spot, spot)) return;
  a.spot = spot;
  a.spotAt = at;
}

function setMood(a: AgentState, mood: Mood, reason: string, at: number) {
  if (mood === 'content') {
    a.mood = null;
    return;
  }
  a.mood = { mood, reason, at, until: at + (PASSING_MOOD_MS[mood] ?? 60000) };
}

/** Places libres (canapé, mange-debout) à cet instant. */
function taken(s: OfficeState, kind: 'sofa' | 'bar') {
  const used = new Set<number>();
  for (const a of Object.values(s.agents)) if (a.present && a.spot.kind === kind) used.add(a.spot.place);
  return used;
}

/** Retour au poste (après une réunion, un aparté, une pause). */
const PARIS_MONTH = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit' });
/** Mois de Paris d'une date, sous la forme « 2027-02 ». */
export const parisMonth = (at: string | number) => PARIS_MONTH.format(new Date(at));

/** L'avancement d'un objectif de chiffre d'affaires vient des seules ventes prouvées du mois affiché. */
function advance(s: OfficeState, at: number) {
  if (!s.goal?.revenueTarget) return;
  const amount = s.results.months[parisMonth(at)]?.amount ?? 0;
  s.goal = { ...s.goal, progress: Math.max(0, Math.min(1, amount / s.goal.revenueTarget)) };
}
function book(s: OfficeState, at: string | number, change: { amount?: number; sales?: number; refunded?: number }) {
  const key = parisMonth(at);
  const m = s.results.months[key] ?? { amount: 0, sales: 0, refunded: 0 };
  const add = (a: number, b = 0) => Math.round((a + b) * 100) / 100;
  s.results = {
    ...s.results,
    sales: s.results.sales + (change.sales ?? 0),
    months: { ...s.results.months, [key]: { amount: add(m.amount, change.amount), sales: m.sales + (change.sales ?? 0), refunded: add(m.refunded, change.refunded) } },
  };
}

function backToDesk(a: AgentState, at: number) {
  if (!a.present) return;
  moveTo(a, { kind: 'desk' }, at);
}

export function applyEvent(prev: OfficeState, e: BureauEvent): OfficeState {
  const s = cloneState(prev);
  const at = eventTime(e);
  s.seq = e.seq;
  s.at = at;
  if (e.dayId !== s.dayId && e.type === 'day.started') {
    // Nouveau jour : on repart des bureaux vides.
    s.dayId = e.dayId;
  }
  s.dayId ??= e.dayId;
  const agent = e.agentId ? s.agents[e.agentId] : undefined;
  const present = () => Object.values(s.agents).filter((a) => a.present);

  const delivery = (host: string | null) => {
    const queue = s.errands.filter(x => x.at + DELIVERY_MS > at);
    if (queue.some(x => x.host === host)) return;
    const start = queue.at(-1)?.at;
    s.errands = [...queue, { at: start === undefined ? at : start + DELIVERY_MS, host }];
  };
  switch (e.type) {
    case 'foundation.started':
      s.foundation = e.payload;
      break;
    case 'agent.hired': {
      const m = e.payload.member as TeamMember;
      s.members = { ...s.members, [m.id]: m };
      if (!s.agents[m.id]) {
        s.agents[m.id] = newAgent(m, !!m.lead);
        s.order = m.lead ? [m.id, ...s.order] : [...s.order, m.id];
        if (m.lead) s.leadId = m.id;
      }
      // Arrivée par l'ascenseur, jusqu'à son poste, si les bureaux sont ouverts.
      if (s.day === 'ouvert' || (s.foundation && m.lead)) {
        const a = s.agents[m.id]!;
        a.present = true;
        moveTo(a, { kind: 'desk' }, at);
      }
      break;
    }
    case 'agent.updated': {
      const m = e.payload.member as TeamMember;
      if (!s.agents[m.id]) break;
      s.members = { ...s.members, [m.id]: m };
      s.agents[m.id]!.provider = MODEL_INFO[m.model].provider;
      break;
    }
    case 'agent.departed': {
      const id = e.agentId!;
      if (!s.agents[id] || id === s.leadId) break;
      const { [id]: _gone, ...rest } = s.agents;
      s.agents = rest;
      s.order = s.order.filter((x) => x !== id);
      const { [id]: _m, ...members } = s.members;
      s.members = members;
      break;
    }
    case 'memory.seeded':
      break;
    case 'revenue.recorded': {
      const p = e.payload;
      book(s, p.soldAt ?? e.at, { amount: p.amount, sales: 1 });
      s.results = { ...s.results, lastSale: { at: p.soldAt ? Date.parse(p.soldAt) : at, amount: p.amount, label: p.label } };
      advance(s, at);
      break;
    }
    case 'revenue.refunded': {
      const p = e.payload;
      // Le montant se déduit du mois du remboursement, comme dans un registre d'encaissements.
      book(s, p.refundedAt, { amount: -p.amount, refunded: p.amount });
      if (p.whole) s.results = { ...s.results, sales: s.results.sales - 1 };
      advance(s, at);
      break;
    }
    case 'company.founded': {
      const p = e.payload;
      s.foundation = null;
      if (p.admin) s.agents[ADMIN_MEMBER.id] ??= newAgent(ADMIN_MEMBER, false);
      else delete s.agents[ADMIN_MEMBER.id];
      s.name = p.charter.name;
      s.charter = p.charter;
      s.goal = goalOf(p.objective);
      advance(s, at);
      // Le tableau garde la version validée, telle qu'Ayoub l'a peut-être modifiée.
      if (s.board && s.charter && s.meeting?.kind === 'fondation')
        s.board = { ...s.board, heading: 'VALIDÉ', version: p.charter.version, decisions: charterLines(p.charter) };
      break;
    }
    case 'day.started': {
      s.errands = [];
      s.day = 'ouvert';
      s.dayStartedAt = at;
      s.dayEndedAt = null;
      s.summary = null;
      s.goal = { ...e.payload.goal };
      advance(s, at);
      s.meeting = null;
      s.asides = {};
      s.crisis = null;
      if (s.shareholder?.mode !== 'fondation' || s.shareholder.until === null || s.shareholder.until < at)
        s.shareholder = null;
      for (const a of Object.values(s.agents)) {
        a.present = true;
        moveTo(a, { kind: 'desk' }, at);
        a.task = null;
        a.tool = null;
        a.idle = false;
        a.thinkingAt = null;
        a.notes = [];
        a.speech = null;
      }
      break;
    }
    case 'decision.closed':
      s.closed = [...s.closed, e.payload.decisionId];
      break;
    case 'task.assigned':
      if (agent && !agent.lead && e.payload.decisionId && !s.meeting && !e.meetingId) {
        delivery(agent.id);
        agent.idle=false;
        backToDesk(agent,at);
      }
      if (agent) agent.folders = [...agent.folders, {...e.payload,meetingId:e.meetingId}];
      break;
    case 'task.ended':
      if (!agent) break;
      agent.folders = agent.folders.filter(f => f.taskId !== e.payload.taskId);
      if (agent.task?.id === e.payload.taskId) {
        agent.task = null;
        agent.tool = null;
        agent.thinkingAt = null;
      }
      break;
    case 'skill.updated':
      if (e.payload.author === 'direction' && s.day === 'ouvert' && s.dayStartedAt !== at) delivery(null);
      s.skills = s.skills.filter(skill => skill.id !== e.payload.skill.id);
      if (!e.payload.removed) s.skills.push(e.payload.skill);
      break;
    case 'usage.recorded':
      if (agent) {
        agent.thinkingAt = null;
        agent.effort = e.payload.effort;
        if (e.payload.interrupted) agent.task = null;
      }
      break;
    case 'task.started': {
      if (!agent) break;
      agent.effort = e.payload.effort;
      agent.task = { id: e.payload.taskId, title: e.payload.title, at, screen: e.payload.screen };
      agent.tool = null;
      agent.idle = false;
      agent.thinkingAt = null;
      agent.notes = [];
      if (!s.meeting?.participants.includes(agent.id) && !inAside(s, agent.id)) backToDesk(agent, at);
      break;
    }
    case 'agent.thinking':
      if (s.foundation) s.foundation = { pitch: s.foundation.pitch };
      if (agent) {
        agent.thinkingAt = at;
        agent.effort = e.payload.effort;
        if (agent.idle && !s.meeting && !inAside(s, agent.id)) backToDesk(agent, at);
        agent.idle = false;
      }
      break;
    case 'tool.called':
      if (!agent) break;
      agent.tool = { id: e.payload.tool, label: e.payload.label, detail: e.payload.detail, screen: e.payload.screen, at };
      agent.thinkingAt = null;
      break;
    case 'action.done':
      if (!agent) break;
      agent.result = { ok: true, title: e.payload.title, at };
      agent.thinkingAt = null;
      if (!e.payload.taskId || agent.task?.id === e.payload.taskId) {
        agent.task = null;
        agent.tool = null;
      }
      setMood(agent, 'ravi', `Fait : ${e.payload.title}.`, at);
      break;
    case 'action.failed':
      if (s.foundation) s.foundation = { ...s.foundation, failure: { id: e.id, cause: e.payload.cause } };
      if (!agent) break;
      agent.task = null;
      agent.result = { ok: false, title: e.payload.title, at };
      agent.thinkingAt = null;
      setMood(agent, 'decu', `Échec : ${e.payload.cause}`, at);
      break;
    case 'agent.idle': {
      if (!agent || !agent.present) break;
      agent.idle = true;
      agent.task = null;
      agent.tool = null;
      agent.thinkingAt = null;
      if (agent.asleep) break;
      // Canapé ou mange-debout, selon l'événement (toujours le même choix pour le même journal).
      const prefs: ('sofa' | 'bar')[] = hash(e.id) % 2 ? ['sofa', 'bar'] : ['bar', 'sofa'];
      let placed = false;
      for (const kind of prefs) {
        const used = taken(s, kind);
        const max = kind === 'sofa' ? SOFA_PLACES : BAR_PLACES;
        for (let p = 0; p < max && !placed; p++) {
          if (!used.has(p)) {
            moveTo(agent, { kind, place: p }, at);
            placed = true;
          }
        }
        if (placed) break;
      }
      if (!placed) backToDesk(agent, at);
      break;
    }
    case 'meeting.started': {
      const p = e.payload;
      s.errands = [];
      s.meeting = { id: e.meetingId!, kind: p.kind, title: p.title, agenda: [...p.agenda], participants: [...p.participants], leadId: p.leadId, at };
      s.board = { title: p.title, agenda: [...p.agenda], decisions: [], meetingId: e.meetingId! };
      for (const id of p.participants) {
        const a = s.agents[id];
        if (!a || !a.present || a.asleep) continue;
        a.idle = false;
        a.thinkingAt = null;
        moveTo(a, { kind: 'meeting', chair: meetingChairOf(s.order, id) }, at);
      }
      // Réunion de fondation : l'avatar d'Ayoub sort de l'ascenseur et rejoint la table.
      if (p.kind === 'fondation') s.shareholder = { spot: { kind: 'meeting', chair: shareholderChair(s.order) }, at, until: null, text: '', mode: 'fondation' };
      break;
    }
    case 'message.said': {
      if (!agent) break;
      agent.speech = { text: e.payload.text, at, eventId: e.id, to: e.payload.to ?? [] };
      agent.thinkingAt = null;
      if (e.payload.mood) setMood(agent, e.payload.mood, e.payload.moodReason ?? e.payload.text, at);
      break;
    }
    case 'decision.made':
      if (s.board && s.board.meetingId === e.meetingId) s.board = { ...s.board, decisions: [...s.board.decisions, e.payload.text] };
      break;
    case 'meeting.ended': {
      const m = s.meeting;
      if (!m || m.id !== e.meetingId) break;
      for (const id of m.participants) {
        const a = s.agents[id];
        if (a && a.spot.kind === 'meeting') backToDesk(a, at);
        if (a && m.kind === 'crise' && a.mood?.mood === 'inquiet') a.mood = null;
      }
      if (m.kind === 'crise') s.crisis = null;
      if ((m.kind === 'crise' || m.kind === 'fondation') && s.shareholder) s.shareholder = { ...s.shareholder, until: at + 9000 };
      s.meeting = null;
      if (s.errands.some(x => x.host === null)) s.errands = [{ at, host: null }];
      break;
    }
    case 'note.sent':
      for (const id of e.payload.to) {
        const a = s.agents[id];
        if (a) a.notes = [...a.notes, { from: e.agentId!, text: e.payload.text, at }];
      }
      break;
    case 'aside.started': {
      if (!agent) break;
      const p = e.payload;
      const people = [agent.id, ...p.with].filter((id) => s.agents[id]?.present && !s.agents[id]?.asleep);
      let where = p.where;
      const usedBar = taken(s, 'bar');
      if (where === 'cafeteria' && (people.length > BAR_PLACES || usedBar.size > 0)) where = 'poste';
      s.asides = { ...s.asides, [p.asideId]: { id: p.asideId, participants: people, where, topic: p.topic, at } };
      if (where === 'cafeteria') {
        people.forEach((id, i) => {
          const a = s.agents[id]!;
          a.idle = false;
          moveTo(a, { kind: 'bar', place: i }, at);
        });
      } else {
        // L'initiateur va au poste du premier collègue, qui reste assis.
        const host = p.with[0]!;
        const visitors = people.filter((id) => id !== host);
        visitors.forEach((id, i) => {
          const a = s.agents[id]!;
          a.idle = false;
          moveTo(a, { kind: 'visit', host, side: (i % 2) as 0 | 1 }, at);
        });
        const h = s.agents[host];
        if (h && h.present && !h.asleep && h.spot.kind !== 'desk') moveTo(h, { kind: 'desk' }, at);
      }
      break;
    }
    case 'aside.ended': {
      const aside = s.asides[e.payload.asideId];
      if (!aside) break;
      const { [aside.id]: _ended, ...rest } = s.asides;
      s.asides = rest;
      for (const id of aside.participants) {
        const a = s.agents[id];
        if (a && (a.spot.kind === 'bar' || a.spot.kind === 'visit')) backToDesk(a, at);
      }
      break;
    }
    case 'shareholder.said': {
      const p = e.payload;
      if (p.mode === 'fondation' && s.meeting) {
        s.shareholder = { spot: { kind: 'meeting', chair: shareholderChair(s.order) }, at, until: null, text: p.text, mode: p.mode };
      } else if (p.mode === 'crise') {
        for (const a of present()) a.thinkingAt = null;
        const chair = shareholderChair(s.order);
        s.shareholder = { spot: { kind: 'meeting', chair }, at, until: null, text: p.text, mode: p.mode };
      } else if (p.mode === 'a' && p.to && s.agents[p.to]?.present) {
        s.shareholder = { spot: { kind: 'visit', host: p.to, side: 1 }, at, until: at + SHAREHOLDER_VISIT_MS, text: p.text, mode: p.mode };
      } else {
        s.shareholder = { spot: { kind: 'aisle' }, at, until: at + SHAREHOLDER_VISIT_MS, text: p.text, mode: p.mode };
      }
      break;
    }
    case 'crisis.called': {
      s.errands = [];
      s.crisis = { reason: e.payload.reason, at };
      // Tout le monde accourt vers la salle : la réunion de crise suit.
      for (const a of present()) {
        // L'agent administratif appartient à la structure : il reste à son poste.
        if (a.asleep || !s.order.includes(a.id)) continue;
        a.idle = false;
        a.thinkingAt = null;
        moveTo(a, { kind: 'meeting', chair: meetingChairOf(s.order, a.id) }, at);
        setMood(a, 'inquiet', e.payload.reason, at);
        a.mood = { ...a.mood!, until: Number.POSITIVE_INFINITY };
      }
      s.shareholder = { spot: { kind: 'meeting', chair: shareholderChair(s.order) }, at, until: null, text: '', mode: 'crise' };
      break;
    }
    case 'approval.requested':
    case 'login.requested':
    case 'help.requested': {
      if (!agent) break;
      // Un nouvel accès demandé par un employé porte le cadenas, comme une connexion.
      const kind: RequestKind =
        e.type === 'login.requested' || (e.type === 'approval.requested' && e.payload.service) ? 'login' : e.type === 'approval.requested' ? 'approval' : 'help';
      const title = e.type === 'login.requested' ? `Connexion : ${e.payload.site}` : e.type === 'approval.requested' ? e.payload.title : e.payload.question;
      const req: PendingRequest = { id: e.payload.requestId, kind, agentId: agent.id, title, at, eventId: e.id };
      if((e.type==='help.requested' || e.type==='login.requested') && e.payload.taskId && e.payload.taskId===agent.task?.id) {
        agent.task=null;
        agent.tool=null;
      }
      agent.request = req;
      s.requests = { ...s.requests, [req.id]: req };
      // La direction écrit sa proposition de fondation au tableau, version après version.
      if (e.type === 'approval.requested' && e.payload.charter) {
        const c = e.payload.charter;
        s.charter = c;
        if (s.board && s.board.meetingId === e.meetingId)
          s.board = { ...s.board, heading: 'PROPOSITION' + (c.version > 1 ? ' · V' + c.version : ''), version: c.version, decisions: charterLines(c) };
      }
      if (e.type === 'help.requested' && e.payload.kind === 'blocage') setMood(agent, 'inquiet', e.payload.blocked, at);
      break;
    }
    case 'approval.answered':
    case 'login.completed':
    case 'help.answered': {
      const id = e.payload.requestId;
      const req = s.requests[id];
      if (!req) break;
      if (s.foundation && s.board && e.type === 'approval.answered' && e.payload.answer === 'revise') {
        // Conserver la proposition pour le prochain tour, retirer la version périmée du tableau.
        s.board = { ...s.board, version: undefined, heading: undefined, decisions: [] };
      }
      const { [id]: _done, ...rest } = s.requests;
      s.requests = rest;
      const a = s.agents[req.agentId];
      if (!a) break;
      if (a.request?.id === id) a.request = Object.values(rest).find(r => r.agentId === a.id) ?? null;
      a.nodAt = at;
      const reason =
        e.type === 'approval.answered'
          ? e.payload.answer === 'accepte'
            ? `Validé : ${req.title}.`
            : e.payload.answer === 'revise'
              ? `À revoir : ${req.title}.`
              : `Refusé : ${req.title}.`
          : e.type === 'login.completed'
            ? `Connecté à ${e.payload.site}.`
            : `Réponse de l’actionnaire : ${e.payload.text}`;
      setMood(a, e.type === 'approval.answered' && e.payload.answer === 'refuse' ? 'decu' : 'ravi', reason, at);
      break;
    }
    case 'control.taken':
      if (!agent) break;
      s.control = { agentId: agent.id, site: e.payload.site ?? null, at };
      agent.thinkingAt = null;
      // Il revient à son poste et suit son écran des yeux, sans taper.
      agent.idle = false;
      if (!s.meeting?.participants.includes(agent.id) && !inAside(s, agent.id)) backToDesk(agent, at);
      break;
    case 'control.returned':
      s.control = null;
      if (agent) agent.nodAt = at;
      break;
    case 'milestone.reached': {
      const p = e.payload;
      s.trophies = [...s.trophies, { id: p.milestoneId, title: p.title, trophy: p.trophy, at, eventId: e.id, dayId: e.dayId }];
      s.lastMilestone = { at, eventId: e.id, title: p.title };
      if (p.metric && s.goal) s.goal = { ...s.goal, progress: Math.min(1, p.metric.value / p.metric.target) };
      for (const a of present()) {
        if (a.asleep) continue;
        a.cheerAt = at;
        setMood(a, 'fete', p.title, at);
      }
      break;
    }
    case 'engine.paused':
      s.paused = { at, reason: e.payload.reason ?? null };
      break;
    case 'engine.resumed':
      s.paused = null;
      break;
    case 'limit.reached': {
      const p = e.payload;
      s.limits = { ...s.limits, [p.provider]: { resetsAt: p.resetsAt, at, window: p.window } };
      for (const a of Object.values(s.agents)) {
        if (a.provider !== p.provider || !a.present) continue;
        a.asleep = true;
        a.idle = false;
        a.thinkingAt = null;
        a.wokeAt = null;
        backToDesk(a, at);
      }
      break;
    }
    case 'limit.reset': {
      const { [e.payload.provider]: _gone, ...rest } = s.limits;
      s.limits = rest;
      for (const a of Object.values(s.agents)) {
        if (a.provider !== e.payload.provider || !a.asleep) continue;
        a.asleep = false;
        a.wokeAt = at;
        if(s.meeting?.participants.includes(a.id)) moveTo(a,{kind:'meeting',chair:meetingChairOf(s.order,a.id)},at);
      }
      break;
    }
    case 'quota.updated': {
      const p = e.payload;
      s.quotas = { ...s.quotas, [p.provider]: { session: p.session, week: p.week, sessionResetsAt: p.sessionResetsAt, weekResetsAt: p.weekResetsAt, at } };
      break;
    }
    case 'day.ended': {
      s.day = 'ferme';
      s.dayEndedAt = at;
      s.summary = e.payload.summary;
      s.meeting = null;
      s.asides = {};
      s.crisis = null;
      s.shareholder = null;
      for (const a of Object.values(s.agents)) {
        a.present = false;
        moveTo(a, { kind: 'away' }, at);
        a.task = null;
        a.tool = null;
        a.idle = false;
        a.thinkingAt = null;
        a.asleep = false;
        a.speech = null;
      }
      break;
    }
  }
  return s;
}

function inAside(s: OfficeState, id: string) {
  return Object.values(s.asides).some((a) => a.participants.includes(id));
}

/** État après tous les événements jusqu'à l'instant `t` inclus (ms). */
export function officeAt(company: Pick<Company, 'team' | 'extras' | 'claudeOnly' | 'roster' | 'admin'>, events: BureauEvent[], t: number): OfficeState {
  let s = initialOffice(company);
  for (const e of events) {
    if (eventTime(e) > t) break;
    s = applyEvent(s, e);
  }
  return s;
}

// ---------------------------------------------------------------------------
// Ce qui dépend de l'instant exact (bulles, icônes, humeurs passagères)
// ---------------------------------------------------------------------------
export function speaking(a: AgentState, t: number) {
  return !!a.speech && t >= a.speech.at && t < a.speech.at + speechMs(a.speech.text);
}

export function handRaised(a: AgentState, t: number) {
  return !!a.request && t < a.request.at + HAND_RAISE_MS;
}

export function resultShown(a: AgentState, t: number) {
  return !!a.result && t < a.result.at + RESULT_MS;
}

export function cheering(a: AgentState, t: number) {
  return a.cheerAt !== null && t < a.cheerAt + CHEER_MS;
}

export function nodding(a: AgentState, t: number) {
  return a.nodAt !== null && t < a.nodAt + NOD_MS;
}

/** Humeur affichée : le sommeil passe avant tout, puis l'humeur passagère, puis la fatigue. */
export function moodAt(s: OfficeState, a: AgentState, t: number): { mood: Mood; reason: string } {
  if (a.asleep) {
    const limit = s.limits[a.provider];
    const at = limit ? new Date(limit.resetsAt) : null;
    const hh = at ? at.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }) : null;
    return { mood: 'endormi', reason: `Quota ${a.provider === 'claude' ? 'Claude' : 'ChatGPT'} épuisé.${hh ? ` Reprise à ${hh}.` : ''}` };
  }
  if (a.mood && t < a.mood.until) return { mood: a.mood.mood, reason: a.mood.reason };
  const q = s.quotas[a.provider];
  const base = baseMoodForQuota(q ? Math.max(q.session, q.week) : 0);
  if (base === 'fatigue') return { mood: 'fatigue', reason: 'Il reste peu de quota. Une pause approche.' };
  return { mood: 'content', reason: 'Le travail avance normalement.' };
}

/** L'actionnaire est-il dans les locaux à cet instant ? */
export function shareholderHere(s: OfficeState, t: number) {
  return !!s.shareholder && (s.shareholder.until === null || t < s.shareholder.until);
}

/** Qui parle en ce moment dans une réunion ou un aparté (le plus récent). */
export function currentSpeaker(s: OfficeState, ids: string[], t: number): string | null {
  let best: AgentState | null = null;
  for (const id of ids) {
    const a = s.agents[id];
    if (a && speaking(a, t) && (!best || a.speech!.at > best.speech!.at)) best = a;
  }
  return best?.id ?? null;
}
