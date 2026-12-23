import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import {
  applyEvent,
  hasSecret,
  initialOffice,
  parseEvent,
  type BureauEvent,
  type Company,
  type EventType,
  type PayloadOf,
  type Proof,
} from '@bureau/shared';
import { parisDay } from './demo.ts';

/** Les faits et le point de reprise de la file sont validés dans la même transaction.
 * Aucun appel réseau dans une transaction. Les abonnés ne voient que les faits validés. */
export class Journal<S> extends EventEmitter {
  readonly db: DatabaseSync;
  readonly runId: string;
  readonly company: Company;
  /** Archive : aucune écriture, aucun tour. */
  readonly readonly: boolean;
  readonly now: () => number;
  private transactionAt = 0;
  private history: BureauEvent[] = [];
  private pending: BureauEvent[] | null = null;
  /** Numéro du dernier événement du fichier, lu ou non. */
  private last = 0;
  /** Événements d'une autre version, que ce code ne comprend pas : conservés dans le fichier, ignorés ici. */
  unread = 0;
  office: ReturnType<typeof initialOffice>;
  state: S;

  constructor(file: string, company: Company, initial: S, now = Date.now, readonly = false) {
    super();
    this.now = now;
    this.company = company;
    this.readonly = readonly;
    this.office = initialOffice(company);
    this.db = new DatabaseSync(file, { readOnly: readonly });
    if (!readonly) this.db.exec(`
      PRAGMA journal_mode=WAL;
      CREATE TABLE IF NOT EXISTS events(seq INTEGER PRIMARY KEY, body TEXT NOT NULL);
      CREATE TRIGGER IF NOT EXISTS immutable BEFORE UPDATE ON events BEGIN SELECT RAISE(ABORT,'journal immuable'); END;
      CREATE TRIGGER IF NOT EXISTS permanent BEFORE DELETE ON events BEGIN SELECT RAISE(ABORT,'journal immuable'); END;
      CREATE TABLE IF NOT EXISTS queue(id INTEGER PRIMARY KEY CHECK(id=1), run TEXT NOT NULL, state TEXT NOT NULL);
    `);
    const old = this.db.prepare('SELECT * FROM queue WHERE id=1').get();
    this.runId = old ? String(old.run) : randomUUID();
    this.state = old ? (JSON.parse(String(old.state)) as S) : initial;
    for (const row of this.db.prepare('SELECT seq, body FROM events ORDER BY seq').iterate()) {
      this.last = Number(row.seq);
      try {
        const e = parseEvent(JSON.parse(String(row.body)));
        this.office = applyEvent(this.office, e);
        this.history.push(e);
      } catch {
        this.unread++;
      }
    }
  }

  events(after = 0) {
    // Un événement non lu laisse un trou : on se repère au numéro, pas à la position.
    return after > 0 ? this.history.filter((e) => e.seq > after) : this.history.slice();
  }
  clock() {
    // Une archive est figée à la fin de son journal : le « direct » est son dernier instant.
    const last = this.history.at(-1);
    if (this.readonly) return { at: last ? Date.parse(last.at) + 60000 : this.now(), rate: 0 };
    return { at: this.now(), rate: 1 };
  }
  write<T extends EventType>(
    type: T,
    payload: PayloadOf<T>,
    agentId?: string,
    meetingId?: string,
    proof: Proof | null = null,
    causedBy?: string,
  ) {
    if (!this.pending || hasSecret(payload)) throw new Error('Écriture refusée');
    const date = new Date(this.transactionAt);
    const e = parseEvent({
      type,
      payload,
      agentId,
      meetingId,
      proof,
      causedBy,
      id: randomUUID(),
      companyId: this.company.id,
      seq: ++this.last,
      at: date.toISOString(),
      dayId: parisDay(date),
    });
    this.office = applyEvent(this.office, e);
    this.pending.push(e);
    this.history.push(e);
    return e.id;
  }

  change(fn: () => void) {
    if (this.pending) throw new Error('Transaction en cours');
    if (this.readonly) throw new Error('Archive en lecture seule');
    const office = this.office,
      state = structuredClone(this.state),
      count = this.history.length,
      last = this.last;
    const batch: BureauEvent[] = [];
    this.transactionAt = Math.max(this.office.at, this.now());
    this.pending = batch;
    try {
      fn();
      if (hasSecret(this.state)) throw new Error('Données sensibles refusées');
      if (!batch.length && JSON.stringify(state) === JSON.stringify(this.state)) return;
      this.db.exec('BEGIN IMMEDIATE');
      const add = this.db.prepare('INSERT INTO events VALUES(?, ?)');
      for (const e of batch) add.run(e.seq, JSON.stringify(e));
      this.db.prepare('INSERT OR REPLACE INTO queue VALUES(1, ?, ?)').run(this.runId, JSON.stringify(this.state));
      this.db.exec('COMMIT');
    } catch (e) {
      if (this.db.isTransaction) this.db.exec('ROLLBACK');
      this.office = office;
      this.state = state;
      this.history.length = count;
      this.last = last;
      throw e;
    } finally {
      this.pending = null;
    }
    if (batch.length) this.emit('events', batch, this.clock());
  }
}
