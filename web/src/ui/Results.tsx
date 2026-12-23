import { useEffect, useState } from 'react';
import { parisMonth } from '@bureau/shared';
import { fmtClock, fmtDay, fmtEur, fmtTime } from '../journal/derive.ts';
import { player } from '../journal/player.ts';
import { useJournal, useKind } from '../journal/store.ts';
import { useBureau } from '../store.ts';
import { openServices, refreshEngine, send, useEngine } from './Engine.tsx';
import type { ServiceCard } from './Services.tsx';

/** Ce que le serveur dit d'un capteur : des nombres et des dates, jamais un nom d'acheteur. */
export type SensorCard = {
  from: number;
  at?: number;
  failed?: { at: number; cause: string };
  toShip?: { count: number; due: number | null };
  returns?: number | null;
  messages?: { count: number; since: number | null } | null;
  notes?: string[];
};

const MONTH = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric', timeZone: 'Europe/Paris' });
const monthName = (key: string) => MONTH.format(new Date(key + '-15T12:00:00Z'));
const at = (ms: number) => `${fmtDay(ms)} à ${fmtTime(ms)}`;
const many = (n: number, one: string, more: string) => `${n} ${n > 1 ? more : one}`;

/** Fraîcheur du relevé : la dernière réussite, et l'échec survenu depuis, dit tel quel. */
export function SensorLine({ card, paused }: { card: ServiceCard; paused: boolean }) {
  const s = card.sensor;
  if (!s) return null;
  if (card.state !== 'connecte') return <p className="sensor-warn">Ventes plus relevées depuis {s.at ? `le ${at(s.at)}` : 'la connexion'} : reconnecte {card.name}.</p>;
  return (
    <>
      <p className="board-hint">
        {s.at ? `Ventes relevées à ${fmtClock(s.at)}` : 'Premier relevé en cours'}
        {paused ? ' · en pause avec le moteur' : ', toutes les 5 minutes'} · comptées depuis le {at(s.from)}
      </p>
      {s.failed && <p className="sensor-warn">Dernier essai en échec à {fmtClock(s.failed.at)} : {s.failed.cause}</p>}
    </>
  );
}

/** La même attente en une ligne, pour « Pendant ton absence ». */
export function waitingLine(catalog: ServiceCard[] | undefined): string | null {
  const lines = (catalog ?? []).flatMap((c) => {
    const s = c.sensor;
    if (!s) return [];
    if (c.state !== 'connecte') return [`${c.name} est à reconnecter : ses ventes ne sont plus relevées`];
    const parts = [
      s.toShip?.count && many(s.toShip.count, 'commande à expédier', 'commandes à expédier'),
      s.returns && many(s.returns, 'retour à traiter', 'retours à traiter'),
      s.messages?.count && many(s.messages.count, 'message sans réponse', 'messages sans réponse'),
    ].filter((p) => !!p);
    return parts.length ? [`${c.name} : ${parts.join(', ')}`] : [];
  });
  return lines.join(' · ') || null;
}

/** Ce qui attend quelqu'un dans la boutique, au moment du relevé. */
function Waiting({ s }: { s: SensorCard }) {
  const late = (ms: number | null | undefined, hours: number) => !!ms && ms - Date.now() < hours * 3600000;
  const rows = [
    s.toShip && { label: 'À expédier', value: s.toShip.count, detail: s.toShip.due ? `la première avant le ${at(s.toShip.due)}` : '', warn: late(s.toShip.due, 24) },
    typeof s.returns === 'number' && { label: 'Retours à traiter', value: s.returns, detail: '', warn: s.returns > 0 },
    s.messages && { label: 'Messages sans réponse', value: s.messages.count, detail: s.messages.since ? `le plus ancien du ${at(s.messages.since)}` : '', warn: !!s.messages.since && Date.now() - s.messages.since > 12 * 3600000 },
  ].filter((r) => !!r);
  if (!rows.length) return null;
  return (
    <dl className="results-waiting">
      {rows.map((r) => (
        <div key={r.label} className={r.warn && r.value ? 'warn' : ''}>
          <dt>{r.label}</dt>
          <dd>
            <strong>{r.value}</strong> {r.value > 0 && <span>{r.detail}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Le tableau de l'objectif, en grand. Les montants viennent du journal, à l'instant affiché :
 * le replay montre donc le chiffre d'alors. Ce qui attend dans la boutique n'existe qu'en direct.
 */
export function Results() {
  const state = useJournal((s) => s.state);
  const live = useJournal((s) => s.mode === 'live');
  const kind = useKind();
  const catalog = useEngine((s) => s.info?.catalog);
  const error = useEngine((s) => s.error);
  const [note, setNote] = useState<string | null>(null);
  const real = kind === 'reelle' && live;
  useEffect(() => {
    if (!real) return;
    void refreshEngine();
    const t = setInterval(() => void refreshEngine(), 5000);
    return () => clearInterval(t);
  }, [real]);
  if (!state) return null;
  const { goal, results } = state;
  const month = parisMonth(player.t || Date.now());
  const now = results.months[month] ?? { amount: 0, sales: 0, refunded: 0 };
  const progress = goal?.revenueTarget ? Math.max(0, Math.min(1, now.amount / goal.revenueTarget)) : 0;
  const past = Object.entries(results.months).filter(([k]) => k !== month).sort(([a], [b]) => (a < b ? 1 : -1));
  const sensors = real ? (catalog ?? []).filter((c) => c.sensor) : [];
  return (
    <>
      <h3>{goal?.title ?? 'Objectif à venir'}</h3>
      {goal?.revenueTarget ? (
        <div className="results-goal" role="img" aria-label={`${Math.round(progress * 100)} % de l’objectif du mois`}>
          <span style={{ width: `${progress * 100}%` }} />
        </div>
      ) : (
        goal && <p className="board-hint">{goal.detail}</p>
      )}
      <div className="results-figures">
        <div>
          <strong>{fmtEur(now.amount)}</strong>
          <span>
            en {monthName(month)}
            {goal?.revenueTarget ? ` · objectif ${fmtEur(goal.revenueTarget)}` : ''}
          </span>
        </div>
        <div>
          <strong>{now.sales}</strong>
          <span>{now.sales > 1 ? 'ventes prouvées' : 'vente prouvée'}</span>
        </div>
        {now.refunded > 0 && (
          <div>
            <strong>{fmtEur(now.refunded)}</strong>
            <span>remboursés, déjà déduits</span>
          </div>
        )}
      </div>
      {results.lastSale && (
        <p>
          Dernière vente : {results.lastSale.label}, {fmtEur(results.lastSale.amount)}, le {at(results.lastSale.at)}.
        </p>
      )}
      {sensors.map((c) => (
        <section key={c.id} className="results-service">
          <h3>
            {c.name}
            {c.resource && <small> · {c.resource}</small>}
          </h3>
          <Waiting s={c.sensor!} />
          <SensorLine card={c} paused={!!state.paused} />
          {c.sensor!.notes?.map((n) => (
            <p key={n} className="sensor-warn">
              {n}
            </p>
          ))}
          {c.state === 'connecte' && !state.paused && (
            <button type="button" className="results-refresh" onClick={async () => setNote((await send({ type: 'sense', service: c.id })) ? 'Relevé demandé.' : null)}>
              Relever maintenant
            </button>
          )}
        </section>
      ))}
      {(note || error) && <p className="board-hint">{error ?? note}</p>}
      {real && catalog && !sensors.length && (
        <p className="board-hint">
          Aucun service de vente branché.{' '}
          <button
            type="button"
            className="results-refresh"
            onClick={() => {
              useBureau.getState().readBoard(null);
              openServices();
            }}
          >
            Brancher un service
          </button>
        </p>
      )}
      {past.length > 0 && (
        <details>
          <summary>Mois précédents</summary>
          <dl className="results-past">
            {past.map(([k, m]) => (
              <div key={k}>
                <dt>{monthName(k)}</dt>
                <dd>
                  {fmtEur(m.amount)} · {many(m.sales, 'vente', 'ventes')}
                </dd>
              </div>
            ))}
          </dl>
        </details>
      )}
      <details>
        <summary>Comment c’est compté</summary>
        <p className="board-hint">
          Le serveur relève les commandes lui-même, sans aucun modèle. Une vente compte quand l’acheteur a payé et ne peut plus annuler seul. Le montant est celui qu’il a payé,
          livraison comprise. Une annulation ou un remboursement se déduit à sa date. Les remises offertes par la plateforme n’y figurent pas : vérifie son relevé avant de déclarer.
        </p>
      </details>
    </>
  );
}
