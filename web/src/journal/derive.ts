import { eventTime, type BureauEvent, type EventOf } from '@bureau/shared';
import type { Segment } from './player.ts';

/**
 * Ce que les panneaux lisent du journal : lieux des messages, preuves, frise du jour,
 * temps forts et résumé « Pendant ton absence ». Tout se déduit des événements.
 */

export type Place = 'reunion' | 'openspace' | 'cafeteria' | 'direction';

const FMT_TIME = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });
const FMT_TIME_S = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Europe/Paris' });
const FMT_DAY = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Europe/Paris' });
const FMT_EUR = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });

export const fmtTime = (ms: number) => FMT_TIME.format(new Date(ms)).replace(':', ' h ');
export const fmtClock = (ms: number) => FMT_TIME.format(new Date(ms));
export const fmtClockS = (ms: number) => FMT_TIME_S.format(new Date(ms));
export const fmtDay = (ms: number) => FMT_DAY.format(new Date(ms));
export const fmtEur = (v: number) => FMT_EUR.format(v);

export type TrackItem =
  | { kind: 'message'; e: EventOf<'message.said'>; place: Place; unproven: string[] }
  | { kind: 'note'; e: EventOf<'note.sent'> }
  | { kind: 'shareholder'; e: EventOf<'shareholder.said'> }
  | { kind: 'crisis'; e: EventOf<'crisis.called'> }
  | { kind: 'meeting'; e: EventOf<'meeting.started'> | EventOf<'meeting.ended'> }
  | { kind: 'aside'; e: EventOf<'aside.started'> }
  | { kind: 'decision'; e: EventOf<'decision.made'>; meeting: string | null }
  | { kind: 'answer'; e: EventOf<'help.answered'> | EventOf<'approval.answered'> | EventOf<'login.completed'>; question: string }
  | { kind: 'done'; e: EventOf<'action.done'> }
  | { kind: 'failed'; e: EventOf<'action.failed'> }
  | { kind: 'milestone'; e: EventOf<'milestone.reached'> }
  /** Une vente relevée par le serveur, ou sa correction. */
  | { kind: 'sale'; e: EventOf<'revenue.recorded'> | EventOf<'revenue.refunded'> }
  /** Ce qu'Ayoub a branché ou débranché, et ses prises en main : seulement l'heure, jamais ce qu'il a fait. */
  | { kind: 'system'; e: EventOf<'service.connected'> | EventOf<'service.disconnected'> | EventOf<'control.taken'> | EventOf<'control.returned'> };

export interface Tracks {
  dit: TrackItem[];
  decide: TrackItem[];
  fait: TrackItem[];
}

/** Les trois pistes, dans l'ordre du journal (on filtre ensuite par instant). */
export function buildTracks(events: BureauEvent[]): Tracks {
  const dit: TrackItem[] = [];
  const decide: TrackItem[] = [];
  const fait: TrackItem[] = [];
  const meetings = new Map<string, string>();
  const asides = new Map<string, 'poste' | 'cafeteria'>();
  const requests = new Map<string, string>();
  const proven = new Map<string, EventOf<'action.done'>>();
  // Où se trouve chacun : la piste « Dit » se filtre par lieu.
  const where = new Map<string, Place>();
  let inMeeting = new Set<string>();
  for (const e of events) {
    switch (e.type) {
      case 'meeting.started':
        meetings.set(e.meetingId!, e.payload.title);
        inMeeting = new Set(e.payload.participants);
        dit.push({ kind: 'meeting', e });
        break;
      case 'meeting.ended':
        inMeeting = new Set();
        dit.push({ kind: 'meeting', e });
        break;
      case 'aside.started':
        asides.set(e.payload.asideId, e.payload.where);
        dit.push({ kind: 'aside', e });
        break;
      case 'agent.idle':
        if (e.agentId) where.set(e.agentId, 'cafeteria');
        break;
      case 'task.started':
        if (e.agentId) where.set(e.agentId, 'openspace');
        break;
      case 'message.said': {
        const aside = e.payload.asideId ? asides.get(e.payload.asideId) : undefined;
        const place: Place = e.meetingId || (e.agentId && inMeeting.has(e.agentId) && !aside)
          ? 'reunion'
          : aside === 'cafeteria'
            ? 'cafeteria'
            : aside === 'poste'
              ? 'openspace'
              : (where.get(e.agentId ?? '') ?? 'openspace');
        const unproven = (e.payload.claims ?? [])
          .filter((c) => {
            const proof = c.proof ? proven.get(c.proof) : undefined;
            return !proof || !proof.proof;
          })
          .map((c) => c.text);
        dit.push({ kind: 'message', e, place, unproven });
        break;
      }
      case 'note.sent':
        dit.push({ kind: 'note', e });
        break;
      case 'shareholder.said':
        dit.push({ kind: 'shareholder', e });
        break;
      case 'crisis.called':
        dit.push({ kind: 'crisis', e });
        break;
      case 'decision.made':
        decide.push({ kind: 'decision', e, meeting: meetings.get(e.meetingId ?? '') ?? null });
        break;
      case 'approval.requested':
        requests.set(e.payload.requestId, e.payload.title);
        break;
      case 'login.requested':
        requests.set(e.payload.requestId, `Connexion à ${e.payload.site}`);
        break;
      case 'help.requested':
        requests.set(e.payload.requestId, e.payload.question);
        break;
      case 'help.answered':
      case 'approval.answered':
        decide.push({ kind: 'answer', e, question: requests.get(e.payload.requestId) ?? '' });
        break;
      case 'login.completed':
        fait.push({ kind: 'answer', e, question: requests.get(e.payload.requestId) ?? '' });
        break;
      case 'action.done':
        proven.set(e.id, e);
        fait.push({ kind: 'done', e });
        break;
      case 'action.failed':
        fait.push({ kind: 'failed', e });
        break;
      case 'milestone.reached':
        fait.push({ kind: 'milestone', e });
        break;
      case 'revenue.recorded':
      case 'revenue.refunded':
        fait.push({ kind: 'sale', e });
        break;
      case 'service.connected':
      case 'service.disconnected':
      case 'control.taken':
      case 'control.returned':
        fait.push({ kind: 'system', e });
        break;
      default:
        break;
    }
  }
  return { dit, decide, fait };
}

// ---------------------------------------------------------------------------
// Les jours du journal
// ---------------------------------------------------------------------------
export interface DaySpan {
  dayId: string;
  /** Premier et dernier événement du jour (ms). */
  from: number;
  to: number;
}

/** Les jours présents dans le journal, dans l'ordre. */
export function daysOf(events: BureauEvent[]): DaySpan[] {
  const days: DaySpan[] = [];
  for (const e of events) {
    const at = eventTime(e);
    const last = days[days.length - 1];
    if (last && last.dayId === e.dayId) last.to = at;
    else days.push({ dayId: e.dayId, from: at, to: at });
  }
  return days;
}

/** Le jour affiché à l'instant `t` (le dernier jour commencé). */
export function dayAt(days: DaySpan[], t: number): number {
  let i = 0;
  while (i + 1 < days.length && days[i + 1]!.from <= t) i++;
  return i;
}

/** Où aller pour voir un autre jour : son ouverture (ou le direct pour aujourd'hui). */
export function dayEntry(day: DaySpan, events: BureauEvent[]) {
  const start = events.find((e) => e.dayId === day.dayId && (e.type === 'foundation.started' || e.type === 'day.started'));
  return (start ? eventTime(start) : day.from) - 2000;
}

// ---------------------------------------------------------------------------
// Frise du jour
// ---------------------------------------------------------------------------
export interface FriseMeeting {
  id: string;
  from: number;
  to: number | null;
  title: string;
  crisis: boolean;
}
export interface FriseMark {
  at: number;
  kind: 'milestone' | 'shareholder' | 'crisis' | 'request';
  label: string;
}

export function buildFrise(events: BureauEvent[]) {
  const meetings: FriseMeeting[] = [];
  const marks: FriseMark[] = [];
  const open = new Map<string, FriseMeeting>();
  let dayStart: number | null = null;
  let dayEnd: number | null = null;
  for (const e of events) {
    const at = eventTime(e);
    switch (e.type) {
      case 'day.started':
        dayStart = at;
        break;
      case 'day.ended':
        dayEnd = at;
        break;
      case 'meeting.started': {
        const m: FriseMeeting = { id: e.meetingId!, from: at, to: null, title: e.payload.title, crisis: e.payload.kind === 'crise' };
        open.set(m.id, m);
        meetings.push(m);
        break;
      }
      case 'meeting.ended': {
        const m = open.get(e.meetingId ?? '');
        if (m) m.to = at;
        break;
      }
      case 'milestone.reached':
        marks.push({ at, kind: 'milestone', label: e.payload.title });
        break;
      case 'shareholder.said':
        if (e.payload.mode !== 'crise') marks.push({ at, kind: 'shareholder', label: `Toi : « ${e.payload.text} »` });
        break;
      case 'crisis.called':
        marks.push({ at, kind: 'crisis', label: `Réunion de crise : ${e.payload.reason}` });
        break;
      case 'approval.requested':
      case 'login.requested':
      case 'help.requested':
        marks.push({ at, kind: 'request', label: 'Demande à l’actionnaire' });
        break;
      default:
        break;
    }
  }
  return { meetings, marks, dayStart, dayEnd };
}

// ---------------------------------------------------------------------------
// Temps forts (une trentaine de secondes)
// ---------------------------------------------------------------------------
export function buildHighlights(events: BureauEvent[], upTo: number): Segment[] {
  const segs: Segment[] = [];
  const add = (from: number, dur: number, label: string) => segs.push({ from, to: Math.min(from + dur, upTo), label });
  const seen = new Set<string>();
  for (const e of events) {
    const at = eventTime(e);
    if (at > upTo) break;
    switch (e.type) {
      case 'day.started':
        add(at + 1500, 6000, 'Arrivée');
        break;
      case 'meeting.started':
        if (!seen.has('matin') && e.payload.kind === 'matin') {
          seen.add('matin');
          add(at + 9000, 6000, e.payload.title);
        }
        break;
      case 'crisis.called':
        add(at - 500, 7500, 'Crise');
        break;
      case 'milestone.reached':
        add(at - 1500, 6500, e.payload.title);
        break;
      case 'limit.reached':
        add(at, 4000, 'Quota épuisé');
        break;
      case 'day.ended':
        add(at, 5000, 'Fin de journée');
        break;
      default:
        break;
    }
  }
  // Chaque passage dure au moins le temps de montrer son événement.
  return segs.filter((s) => s.to > s.from + 1000);
}

// ---------------------------------------------------------------------------
// Pendant ton absence
// ---------------------------------------------------------------------------
export function awaySummary(events: BureauEvent[], afterSeq: number, upTo: number) {
  const fresh = events.filter((e) => e.seq > afterSeq && eventTime(e) <= upTo);
  const decisions = fresh.filter((e): e is EventOf<'decision.made'> => e.type === 'decision.made');
  const done = fresh.filter((e) => e.type === 'action.done');
  const failed = fresh.filter((e) => e.type === 'action.failed');
  const spent = fresh.reduce((sum, e) => sum + (e.type === 'action.done' ? (e.payload.cost ?? 0) : 0), 0);
  const milestones = fresh.filter((e): e is EventOf<'milestone.reached'> => e.type === 'milestone.reached');
  const last = milestones.at(-1)?.payload.title;
  const sales = fresh.filter((e) => e.type === 'revenue.recorded').length;
  const refunded = fresh.reduce((sum, e) => sum + (e.type === 'revenue.refunded' ? e.payload.amount : 0), 0);
  const earned = fresh.reduce((sum, e) => sum + (e.type === 'revenue.recorded' ? e.payload.amount : 0), 0) - refunded;
  const lines: string[] = [];
  if (decisions.length) lines.push(`${decisions.length} décision${decisions.length > 1 ? 's' : ''}, dont « ${decisions[decisions.length - 1]!.payload.text} »`);
  if (done.length || failed.length) lines.push(`${done.length} action${done.length > 1 ? 's' : ''} faite${done.length > 1 ? 's' : ''}${failed.length ? `, ${failed.length} échec${failed.length > 1 ? 's' : ''}` : ''}`);
  if (spent > 0) lines.push(`Dépensé : ${fmtEur(spent)}`);
  if (sales || refunded) lines.push(`Gagné : ${fmtEur(earned)} (${sales} vente${sales > 1 ? 's' : ''}${refunded ? `, ${fmtEur(refunded)} remboursés` : ''})${last ? ` · ${last}` : ''}`);
  else if (last) lines.push(`Temps fort : ${last}`);
  return { lines: lines.slice(0, 5), count: fresh.length };
}

