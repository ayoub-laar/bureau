import { euros, parisMonth, redact, type BureauEvent, type OfficeState, type PayloadOf, type Proof } from '@bureau/shared';
import type { Reading } from './connectors/adapter.ts';

/**
 * Capteurs : le serveur relève lui-même les ventes, sans modèle ni quota. Le journal est le seul
 * registre : une commande déjà écrite n'est jamais recomptée, même après un redémarrage.
 */

/** Un relevé toutes les cinq minutes ; « Relever maintenant » est limité à un par quart de minute. */
export const SENSE_MS = 5 * 60000;
export const SENSE_MIN_MS = 15000;
/** L'équipe s'installe avant de fêter, et deux temps forts ne se chevauchent pas. */
const SETTLE_MS = 20000;
const BETWEEN_MS = 12000;

/** Où en est le capteur d'un service. Des nombres et des dates seulement, aucune donnée d'acheteur. */
export interface Sensor {
  /** Identifiant de la boutique relevée : une autre boutique repart de zéro. */
  resource?: string;
  /** Les ventes comptent à partir de la connexion. */
  from: number;
  cursor: Record<string, number>;
  /** La boutique vendait déjà avant Bureau : sa première vente ici n'est pas sa première vente. */
  earlier?: boolean;
  /** Dernier relevé réussi, et échec survenu depuis. */
  at?: number;
  failed?: { at: number; cause: string };
  toShip?: Reading['toShip'];
  returns?: Reading['returns'];
  messages?: Reading['messages'];
  notes?: string[];
}

export type Entry =
  | { type: 'revenue.recorded'; payload: PayloadOf<'revenue.recorded'>; proof: Proof }
  | { type: 'revenue.refunded'; payload: PayloadOf<'revenue.refunded'>; proof: Proof };

const cents = (n: number) => Math.round(n * 100);
const text = (s: string) => redact(s.replace(/\s+/g, ' ').trim()).slice(0, 200) || 'Vente';

/** Les écritures qu'un relevé ajoute au journal : chaque commande une fois, jamais plus de remboursé que de payé. */
export function settle(events: BureauEvent[], r: Reading, service: { id: string; name: string }, from: number): Entry[] {
  const left = new Map<string, number>();
  const seen = new Set<string>();
  for (const e of events) {
    if (e.type === 'revenue.recorded' && e.payload.order) left.set(e.payload.order, cents(e.payload.amount));
    if (e.type === 'revenue.refunded') {
      left.set(e.payload.order, (left.get(e.payload.order) ?? 0) - cents(e.payload.amount));
      seen.add(e.proof!.value);
    }
  }
  const out: Entry[] = [];
  const key = (order: string) => service.id + ':' + order;
  const proof = (value: string, label: string): Proof => ({ kind: 'id', value: service.name + ' · ' + value, label });
  for (const s of [...r.sales].sort((a, b) => a.at - b.at)) {
    const order = key(s.order);
    if (left.has(order) || s.at < from || cents(s.amount) <= 0) continue;
    left.set(order, cents(s.amount));
    out.push({
      type: 'revenue.recorded',
      payload: { amount: cents(s.amount) / 100, label: text(s.label), order, soldAt: new Date(s.at).toISOString() },
      proof: proof('commande ' + s.order, 'Commande relevée par le serveur'),
    });
  }
  for (const f of r.refunds) {
    const order = key(f.order);
    const rest = left.get(order) ?? 0;
    const p = proof(f.id, 'Relevé par le serveur');
    // Une commande jamais comptée (annulée avant, ou antérieure à la connexion) n'a rien à déduire.
    if (rest <= 0 || seen.has(p.value)) continue;
    const amount = Math.min(rest, f.amount === undefined ? rest : cents(f.amount));
    if (amount <= 0) continue;
    seen.add(p.value);
    left.set(order, rest - amount);
    out.push({
      type: 'revenue.refunded',
      payload: { amount: amount / 100, label: text(f.label), order, refundedAt: new Date(f.at).toISOString(), whole: rest === amount },
      proof: p,
    });
  }
  return out;
}

/** Un temps fort prouvé, qui attend que l'équipe soit là pour le fêter. */
export type Celebration = { payload: PayloadOf<'milestone.reached'>; proof: Proof; order?: string };
const STEPS = [10, 50, 100, 500, 1000, 5000, 10000];
const MONTH = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric', timeZone: 'Europe/Paris' });

/**
 * Les temps forts à fêter après un relevé : première vente, paliers et objectif du mois. Tout
 * vient du journal, jamais d'un agent. Une vente annulée avant la fête n'est plus fêtée.
 */
export function celebrations(events: BureauEvent[], office: OfficeState, waiting: Celebration[], entries: Entry[], earlier: boolean): Celebration[] {
  const gone = new Set(events.flatMap((e) => (e.type === 'revenue.refunded' && e.payload.whole ? [e.payload.order] : [])));
  const queue = waiting.filter((c) => !c.order || !gone.has(c.order));
  const known = (id: string) => office.trophies.some((t) => t.id === id) || queue.some((c) => c.payload.milestoneId === id);
  const valid = events.filter((e) => e.type === 'revenue.recorded').filter((e) => !gone.has(e.payload.order ?? ''));
  const first = valid[0];
  if (first && !known('premiere-vente'))
    queue.push({
      payload: {
        milestoneId: 'premiere-vente',
        kind: earlier ? 'vente' : 'premiere-vente',
        title: earlier ? 'Première vente avec Bureau !' : 'Première vente !',
        trophy: earlier ? '1re avec Bureau' : '1re vente',
        amount: first.payload.amount,
      },
      proof: first.proof!,
      order: first.payload.order,
    });
  const step = STEPS.findLast((n) => office.results.sales >= n);
  const last = valid.at(-1);
  if (step && last && !known('ventes-' + step))
    queue.push({
      payload: { milestoneId: 'ventes-' + step, kind: 'vente', title: `${step} ventes${earlier ? ' avec Bureau' : ''} !`, trophy: `${step} ventes` },
      proof: last.proof!,
    });
  const target = office.goal?.revenueTarget;
  for (const month of new Set(entries.flatMap((x) => (x.type === 'revenue.recorded' ? [parisMonth(x.payload.soldAt!)] : [])))) {
    const amount = office.results.months[month]?.amount ?? 0;
    if (!target || amount < target || known('objectif-' + month)) continue;
    const name = MONTH.format(new Date(month + '-15T12:00:00Z'));
    queue.push({
      payload: { milestoneId: 'objectif-' + month, kind: 'autre', title: `Objectif de ${name} atteint !`, trophy: 'Objectif du mois' },
      proof: { kind: 'id', value: `Chiffre d’affaires prouvé de ${name}`, label: `${euros(amount)} pour ${euros(target)} visés` },
    });
  }
  return queue;
}

/** L'équipe peut-elle fêter maintenant ? Bureaux ouverts, hors réunion, et quelqu'un d'éveillé. */
export function canCelebrate(office: OfficeState, now: number) {
  return (
    office.day === 'ouvert' &&
    !office.paused &&
    !office.meeting &&
    !office.crisis &&
    !office.foundation &&
    now >= (office.dayStartedAt ?? now) + SETTLE_MS &&
    now >= (office.lastMilestone?.at ?? 0) + BETWEEN_MS &&
    Object.values(office.agents).some((a) => a.present && !a.asleep)
  );
}

const when = (ms: number) => new Date(ms).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const money = (n: number) => n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });

/** Ce que les employés lisent des ventes : les chiffres du serveur, avec leur date et leurs limites. */
export function resultsFor(office: OfficeState, services: { name: string; live: boolean; sensor: Sensor }[], now: number) {
  if (!services.length) return undefined;
  const m = office.results.months[parisMonth(now)] ?? { amount: 0, sales: 0, refunded: 0 };
  return {
    regle: 'Relevé par le serveur chez le service. Ce sont les seuls chiffres de vente prouvés : n’en annonce aucun autre.',
    ce_mois: { chiffre_affaires: money(m.amount), ventes: m.sales, rembourse: money(m.refunded) },
    ventes_en_tout: office.results.sales,
    services: services.map(({ name, live, sensor: s }) => ({
      service: name,
      compte_depuis: when(s.from),
      dernier_releve: s.at ? when(s.at) : 'aucun',
      etat: live ? (s.failed ? 'Dernier essai en échec : ' + s.failed.cause : 'à jour') : 'à reconnecter par l’actionnaire, chiffres arrêtés au dernier relevé',
      commandes_a_expedier: s.toShip?.count,
      premiere_a_expedier_avant: s.toShip?.due ? when(s.toShip.due) : undefined,
      retours_a_traiter: s.returns ?? undefined,
      messages_sans_reponse: s.messages?.count,
      plus_ancien_message: s.messages?.since ? when(s.messages.since) : undefined,
      limites: s.notes?.length ? s.notes : undefined,
    })),
  };
}
