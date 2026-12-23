import {
  applyEvent,
  buildTimeline,
  eventTime,
  initialOffice,
  journalToReplay,
  lastIndexAtOrBefore,
  officeAt,
  replayToJournal,
  type BureauEvent,
  type Company,
  type OfficeState,
  type Timeline,
} from '@bureau/shared';

/**
 * Lecteur du journal. Le direct et le replay lisent le même journal : en direct, l'instant
 * affiché suit l'horloge du serveur ; en replay, il avance à ×1, ×2, ×3 ou ×10 avec les
 * temps morts raccourcis. Le replay ne rappelle jamais un modèle et ne relance aucune action.
 */
export type PlayerMode = 'live' | 'replay';
export const SPEEDS = [1, 2, 3, 10] as const;
export type Speed = (typeof SPEEDS)[number];

export interface PlayerListener {
  /** Un événement vient d'être lu (lecture vers l'avant). */
  onEvent?(e: BureauEvent, s: OfficeState): void;
  /** Saut dans le temps : la scène se recale sur l'état donné. */
  onSeek?(t: number, s: OfficeState): void;
}

/** Passage des temps forts : de `from` à `to` (instants du journal). */
export interface Segment {
  from: number;
  to: number;
  label: string;
}

export class JournalPlayer {
  company: Company | null = null;
  runId: string | null = null;
  events: BureauEvent[] = [];
  timeline: Timeline = buildTimeline([]);
  state: OfficeState | null = null;
  /** Instant affiché (ms du journal). */
  t = 0;
  mode: PlayerMode = 'live';
  playing = true;
  speed: Speed = 1;
  /** Lecture des temps forts en cours. */
  highlights: { segments: Segment[]; index: number; resume: { mode: PlayerMode; t: number; playing: boolean } } | null = null;
  /** Change à chaque modification (l'interface s'en sert pour se rafraîchir). */
  version = 0;
  private idx = -1;
  private clock = { at: 0, rate: 1, recv: 0 };
  private listeners = new Set<PlayerListener>();

  listen(l: PlayerListener) {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  get loaded() {
    return !!this.company && !!this.state;
  }

  /** Nouveau journal (premier chargement, ou journée de démo relancée). */
  load(company: Company, events: BureauEvent[], clock: { at: number; rate: number }, runId: string | null) {
    this.company = company;
    this.runId = runId;
    this.events = [...events].sort((a, b) => a.seq - b.seq);
    this.timeline = buildTimeline(this.events);
    this.setClock(clock.at, clock.rate);
    this.highlights = null;
    this.mode = 'live';
    this.playing = true;
    this.seekInternal(this.liveNow());
  }

  /** Événements reçus en direct (ou rattrapés après une coupure). */
  append(events: BureauEvent[]) {
    const last = this.events[this.events.length - 1]?.seq ?? 0;
    const fresh = events.filter((e) => e.seq > last).sort((a, b) => a.seq - b.seq);
    if (!fresh.length) return 0;
    this.events = [...this.events, ...fresh];
    this.timeline = buildTimeline(this.events);
    this.version++;
    return fresh.length;
  }

  setClock(at: number, rate: number) {
    this.clock = { at, rate, recv: performance.now() };
  }

  /** Instant du direct, d'après la dernière horloge reçue du serveur. */
  liveNow() {
    const c = this.clock;
    return c.at + c.rate * (performance.now() - c.recv);
  }

  get lastSeq() {
    return this.events[this.events.length - 1]?.seq ?? 0;
  }

  get dayStart() {
    return this.timeline.start;
  }

  /**
   * Avance le temps.
   * @param dtMs millisecondes réelles depuis l'image précédente
   */
  update(dtMs: number) {
    if (!this.company || !this.state) return;
    const h = this.highlights;
    if (h) {
      const seg = h.segments[h.index];
      if (!seg) {
        this.stopHighlights();
        return;
      }
      const r = journalToReplay(this.timeline, this.t) + dtMs * 1.4;
      this.forwardTo(Math.min(replayToJournal(this.timeline, r), seg.to));
      if (this.t >= seg.to - 1) {
        h.index++;
        const next = h.segments[h.index];
        if (next) this.seekInternal(next.from);
        else this.stopHighlights();
      }
      return;
    }
    if (this.mode === 'live') {
      this.forwardTo(Math.max(this.t, this.liveNow()));
      return;
    }
    if (!this.playing) return;
    const r = journalToReplay(this.timeline, this.t) + dtMs * this.speed;
    const target = replayToJournal(this.timeline, r);
    const live = this.liveNow();
    if (target >= live) {
      // Le replay a rattrapé le direct.
      this.mode = 'live';
      this.forwardTo(live);
      this.version++;
      return;
    }
    this.forwardTo(target);
  }

  /** Lecture vers l'avant : chaque événement franchi est appliqué, dans l'ordre. */
  private forwardTo(t: number) {
    const s0 = this.state;
    if (!s0) return;
    let s = s0;
    while (this.idx + 1 < this.events.length && eventTime(this.events[this.idx + 1]!) <= t) {
      const e = this.events[++this.idx]!;
      s = applyEvent(s, e);
      this.state = s;
      for (const l of this.listeners) l.onEvent?.(e, s);
      this.version++;
    }
    this.t = t;
  }

  private seekInternal(t: number) {
    if (!this.company) return;
    const times = this.timeline.at;
    this.idx = lastIndexAtOrBefore(times, t);
    this.state = this.idx < 0 ? initialOffice(this.company) : officeAt(this.company, this.events.slice(0, this.idx + 1), t);
    this.t = t;
    this.version++;
    for (const l of this.listeners) l.onSeek?.(t, this.state);
  }

  /** Saut à n'importe quel instant : au-delà du direct, on revient au direct. */
  seek(t: number) {
    if (!this.company) return;
    this.highlights = null;
    const live = this.liveNow();
    if (t >= live - 250) {
      this.mode = 'live';
      this.seekInternal(live);
      return;
    }
    this.mode = 'replay';
    this.seekInternal(Math.max(this.timeline.start - 60000, t));
  }

  goLive() {
    this.highlights = null;
    this.mode = 'live';
    this.playing = true;
    this.seekInternal(this.liveNow());
  }

  /** Après une coupure : on se recale sur le direct par un fondu court. */
  resync() {
    if (this.mode === 'live' && !this.highlights) this.seekInternal(this.liveNow());
  }

  setPlaying(p: boolean) {
    if (this.mode === 'live' && !p) {
      // Mettre le direct en pause, c'est passer en replay à l'instant présent.
      this.mode = 'replay';
    }
    this.playing = p;
    this.version++;
  }

  setSpeed(s: Speed) {
    this.speed = s;
    this.version++;
  }

  /** Rejoue l'essentiel en une trentaine de secondes, puis revient où l'on était. */
  playHighlights(segments: Segment[]) {
    if (!segments.length) return;
    const resume = this.highlights?.resume ?? { mode: this.mode, t: this.t, playing: this.playing };
    this.highlights = { segments, index: 0, resume };
    this.mode = 'replay';
    this.playing = true;
    this.seekInternal(segments[0]!.from);
  }

  stopHighlights() {
    const h = this.highlights;
    if (!h) return;
    this.highlights = null;
    if (h.resume.mode === 'live') this.goLive();
    else {
      this.mode = 'replay';
      this.playing = h.resume.playing;
      this.seekInternal(h.resume.t);
    }
  }
}

/** Le lecteur de l'app (une seule company à l'étape 1). */
export const player = new JournalPlayer();
if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as { __bureauPlayer?: JournalPlayer }).__bureauPlayer = player;
