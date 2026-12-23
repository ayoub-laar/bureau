import type { BureauEvent } from './events.ts';
import { DELIVERY_MS, eventTime, speechMs } from './office.ts';

/**
 * Temps du replay. Le replay ne rappelle jamais un modèle : il relit le journal.
 *
 * Les temps morts de plus de 5 secondes sont raccourcis. Après chaque événement, la scène
 * joue d'abord à vitesse réelle le temps dont elle a besoin pour le montrer (une phrase,
 * un trajet vers la salle de réunion), puis l'horloge file jusqu'à l'événement suivant
 * en une seconde. Le « direct » de la démo suit le même rythme.
 */
export const DEAD_TIME_MS = 5000;
/** Durée du passage rapide d'un temps mort à l'événement suivant. */
export const FAST_FORWARD_MS = 1000;

/** Temps dont la scène a besoin pour montrer un événement, à vitesse réelle. */
export function holdMs(e: BureauEvent): number {
  switch (e.type) {
    case 'message.said':
      return speechMs(e.payload.text) + 800;
    case 'shareholder.said':
      return e.payload.mode === 'crise' ? speechMs(e.payload.text) + 800 : 18000;
    case 'foundation.started':
    case 'agent.hired':
      return 14000;
    case 'day.started':
      return 26000;
    case 'day.ended':
      return 26000;
    case 'meeting.started':
      return e.payload.kind === 'fondation' ? 20000 : e.payload.kind === 'crise' ? 9000 : 14000;
    case 'approval.requested':
      return e.payload.charter ? 18000 : DEAD_TIME_MS;
    case 'meeting.ended':
      return 10000;
    case 'crisis.called':
      return 6000;
    case 'aside.started':
      return 10000;
    case 'aside.ended':
      return 8000;
    case 'agent.idle':
      return 14000;
    case 'milestone.reached':
      return 8000;
    case 'task.assigned':
      return e.payload.decisionId && !e.meetingId ? 20000 : DEAD_TIME_MS;
    case 'skill.updated':
      return e.payload.author==='direction' ? 20000 : DEAD_TIME_MS;
    case 'task.started':
      return 7000;
    case 'limit.reached':
      return 9000;
    case 'limit.reset':
      return 6000;
    case 'engine.paused':
      return 9000;
    case 'help.answered':
    case 'approval.answered':
    case 'login.completed':
      return 6000;
    default:
      return DEAD_TIME_MS;
  }
}

export interface Timeline {
  /** Instant de chaque événement dans le journal (ms). */
  at: number[];
  /** Instant de chaque événement dans le replay (ms depuis le premier événement). */
  rt: number[];
  /** Durée totale du replay à ×1 (ms). */
  total: number;
  start: number;
  end: number;
}

export function buildTimeline(events: BureauEvent[]): Timeline {
  const at = events.map(eventTime);
  const rt: number[] = [];
  let r = 0;
  let hold = DEAD_TIME_MS;
  // Les dossiers d'une même décision peuvent viser plusieurs postes au même instant.
  const deliveries = new Set<string>();
  for (let i = 0; i < events.length; i++) {
    if (i > 0) {
      const gap = Math.max(0, at[i]! - at[i - 1]!);
      // Plusieurs faits simultanés (ex. disponibilité et fin d'un dossier) partagent un trajet.
      r += Math.min(gap, hold);
      if (gap > 0) {
        // Une mesure d’usage enregistrée quelques ms plus tard ne coupe pas la prise de parole.
        hold = events[i]!.type === 'usage.recorded' ? Math.max(DEAD_TIME_MS, hold - gap) : DEAD_TIME_MS;
        deliveries.clear();
      }
    }
    const e = events[i]!;
    if (e.type === 'task.assigned' && e.payload.decisionId && !e.meetingId && e.agentId) deliveries.add(e.agentId);
    if (e.type === 'skill.updated' && e.payload.author === 'direction') deliveries.add('tableau');
    hold = Math.max(hold, holdMs(e), deliveries.size * DELIVERY_MS);
    rt.push(r);
  }
  return { at, rt, total: r, start: at[0] ?? 0, end: at[at.length - 1] ?? 0 };
}

/** Index du dernier élément `<= x` dans un tableau trié (‑1 s'il n'y en a pas). */
export function lastIndexAtOrBefore(arr: number[], x: number) {
  let lo = 0;
  let hi = arr.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid]! <= x) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}

/** Instant du journal (ms) qui correspond à un instant du replay. */
export function replayToJournal(tl: Timeline, r: number): number {
  if (tl.at.length === 0) return 0;
  if (r <= 0) return tl.start + r;
  const i = lastIndexAtOrBefore(tl.rt, r);
  if (i >= tl.at.length - 1) return tl.end + (r - tl.total);
  // Plusieurs événements au même instant du replay : prendre le dernier.
  const a = tl.at[i]!;
  const g = tl.at[i + 1]! - a;
  const d = tl.rt[i + 1]! - tl.rt[i]!;
  const tau = r - tl.rt[i]!;
  if (g <= d || d <= 0) return a + Math.min(tau, g);
  // Temps mort raccourci : vitesse réelle, puis passage rapide jusqu'à l'événement suivant.
  const ff = Math.min(FAST_FORWARD_MS, d / 3);
  const real = d - ff;
  if (tau <= real) return a + tau;
  return a + real + ((tau - real) / ff) * (g - real);
}

/** Instant du replay (ms) qui correspond à un instant du journal. */
export function journalToReplay(tl: Timeline, t: number): number {
  if (tl.at.length === 0) return 0;
  if (t <= tl.start) return t - tl.start;
  const i = lastIndexAtOrBefore(tl.at, t);
  if (i >= tl.at.length - 1) return tl.total + (t - tl.end);
  const a = tl.at[i]!;
  const g = tl.at[i + 1]! - a;
  const d = tl.rt[i + 1]! - tl.rt[i]!;
  const off = t - a;
  if (g <= d || g <= 0) return tl.rt[i]! + off;
  const ff = Math.min(FAST_FORWARD_MS, d / 3);
  const real = d - ff;
  if (off <= real) return tl.rt[i]! + off;
  return tl.rt[i]! + real + ((off - real) / (g - real)) * ff;
}

/** Vitesse de l'horloge du journal à cet instant du replay (ms de journal par ms de replay). */
export function journalRate(tl: Timeline, r: number): number {
  const i = lastIndexAtOrBefore(tl.rt, r);
  if (i < 0 || i >= tl.at.length - 1) return 1;
  const g = tl.at[i + 1]! - tl.at[i]!;
  const d = tl.rt[i + 1]! - tl.rt[i]!;
  if (g <= d || d <= 0) return 1;
  const ff = Math.min(FAST_FORWARD_MS, d / 3);
  return r - tl.rt[i]! <= d - ff ? 1 : (g - (d - ff)) / ff;
}
