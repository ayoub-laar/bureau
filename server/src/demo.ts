import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import {
  buildTimeline,
  journalRate,
  parseJournalFile,
  replayToJournal,
  type BureauEvent,
  type Company,
  type Timeline,
} from '@bureau/shared';

/**
 * DÉMO — le « direct accéléré ». Aucun agent ne tourne : le serveur relit `demo-day.json`
 * et publie ses événements au rythme du replay ×1 (les temps morts raccourcis), comme si
 * la journée se passait maintenant. Le vrai moteur (étape 2) écrira dans le même journal
 * et passera par le même chemin jusqu'à l'interface.
 */
export interface DemoClock {
  /** Instant du journal (ms). */
  at: number;
  /** Vitesse de l'horloge du journal (ms de journal par ms réelle). */
  rate: number;
}

export type DemoMode = 'live' | 'complete';

const FILES = {
  team: new URL('../../shared/demo/demo-day.json', import.meta.url),
  extras: new URL('../../shared/demo/demo-day-8.json', import.meta.url),
};

const PARIS = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Paris',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const OFFSET = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Paris', timeZoneName: 'longOffset' });

/** Date du jour à Paris (AAAA-MM-JJ). */
export function parisDay(d = new Date()) {
  return PARIS.format(d);
}

function parisOffset(instant: Date) {
  const name = OFFSET.formatToParts(instant).find((p) => p.type === 'timeZoneName')?.value ?? 'GMT+01:00';
  const m = /GMT([+-]\d{2}):?(\d{2})?/.exec(name);
  return m ? `${m[1]}:${m[2] ?? '00'}` : '+00:00';
}

function addDays(day: string, n: number) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Même heure de Paris, `days` jours plus tard (avec le bon décalage horaire). */
export function shiftIso(iso: string, days: number) {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})/.exec(iso);
  if (!m) return iso;
  const day = addDays(m[1]!, days);
  const guess = new Date(`${day}T${m[2]}Z`);
  const offset = parisOffset(new Date(guess.getTime() - 60 * 60 * 1000));
  return `${day}T${m[2]}${offset}`;
}

function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);
}

const DATE_FIELDS = ['resetsAt', 'sessionResetsAt', 'weekResetsAt'];

/** La journée de démonstration, recalée sur aujourd'hui. */
export function loadDemoDay(extras: boolean, today = parisDay()) {
  const raw = JSON.parse(readFileSync(extras ? FILES.extras : FILES.team, 'utf8')) as {
    company: unknown;
    events: Record<string, unknown>[];
  };
  const fileDay = String(raw.events[0]?.dayId ?? today);
  const shift = daysBetween(fileDay, today);
  for (const e of raw.events) {
    e.dayId = today;
    e.at = shiftIso(String(e.at), shift);
    const payload = e.payload as Record<string, unknown>;
    for (const k of DATE_FIELDS) if (typeof payload[k] === 'string') payload[k] = shiftIso(payload[k], shift);
  }
  return parseJournalFile(raw);
}

export class DemoEngine extends EventEmitter {
  company!: Company;
  runId = '';
  mode: DemoMode = 'live';
  extras = false;
  /** Instant réel qui correspond au début du replay. */
  startedAt = 0;
  private all: BureauEvent[] = [];
  private tl: Timeline = buildTimeline([]);
  private published = 0;
  private timer: NodeJS.Timeout | null = null;

  start(opts: { mode?: DemoMode; extras?: boolean } = {}) {
    this.mode = opts.mode ?? 'live';
    this.extras = opts.extras ?? this.extras;
    const { company, events } = loadDemoDay(this.extras);
    // La structure de démonstration est une micro : Gaspard a son bureau, sans aucune action.
    this.company = { ...company, kind: 'demo', structureId: 'str_demo', admin: true };
    this.all = events;
    this.tl = buildTimeline(events);
    this.runId = randomUUID();
    this.published = 0;
    // Journée déjà terminée : tout est publié, l'horloge tourne depuis la fin.
    this.startedAt = this.mode === 'complete' ? Date.now() - this.tl.total - 60000 : Date.now();
    this.emit('reset');
    this.publishDue();
  }

  stop() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  /** Publie les événements dont l'heure est venue, puis programme le suivant. */
  private publishDue() {
    this.stop();
    const r = Date.now() - this.startedAt;
    const batch: BureauEvent[] = [];
    while (this.published < this.all.length && this.tl.rt[this.published]! <= r) batch.push(this.all[this.published++]!);
    if (batch.length) this.emit('events', batch, this.clock());
    if (this.published < this.all.length) {
      const next = this.startedAt + this.tl.rt[this.published]!;
      this.timer = setTimeout(() => this.publishDue(), Math.max(0, next - Date.now()));
    }
  }

  clock(): DemoClock {
    const r = Date.now() - this.startedAt;
    return { at: replayToJournal(this.tl, r), rate: journalRate(this.tl, r) };
  }

  /** Événements déjà publiés (après `afterSeq`). */
  events(afterSeq = 0) {
    return this.all.slice(0, this.published).filter((e) => e.seq > afterSeq);
  }

  info() {
    return {
      runId: this.runId,
      mode: this.mode,
      extras: this.extras,
      published: this.published,
      total: this.all.length,
      replayMs: this.tl.total,
      elapsedMs: Date.now() - this.startedAt,
    };
  }
}
