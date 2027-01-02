import { useEffect, useRef, useState } from 'react';
import { Command, deadlineOk, euros, hasSecret, lastDeadline, longDate, MODEL_INFO, providerOf, PROVIDER_NAMES, subscriptionNames, type Charter, type Company, type Structure } from '@bureau/shared';
import { switchCompany, useJournal } from '../journal/store.ts';
import { useBureau } from '../store.ts';
import { loadAccueil, useAccueil } from './Accueil.tsx';
import { HoursEditor } from './Creation.tsx';
import { send } from './Engine.tsx';
import { useStructures } from './Structures.tsx';

function useDecision() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(command: Command) {
    if (busy) return;
    if (hasSecret(command)) return setError('Retire les mots de passe, les clés ou les codes avant de continuer.');
    if (!Command.safeParse(command).success) return setError('Vérifie les champs, les jours et l’ordre des horaires.');
    setBusy(true);
    setError('');
    const ok = await send(command);
    setBusy(false);
    if (!ok) return setError('Réponse refusée. Vérifie la version, les champs et la connexion au direct.');
    useBureau.getState().readBoard(null);
    useBureau.getState().setRequestsOpen(false);
    if (command.type === 'abandon' || (command.type === 'reply' && command.text === 'refuse')) {
      switchCompany('demo');
      await loadAccueil();
      useAccueil.setState({ open: true });
    }
  }
  return { busy, error, submit };
}

/** Laisser la scène visible pendant la discussion. Le tableau s'ouvre au clic. */
export function FoundationStatus() {
  const s = useJournal((j) => j.state);
  const live = useJournal((j) => j.mode === 'live' && j.companyId === j.company?.id && j.status === 'online');
  const lead = s?.members[s.leadId];
  const pending = lead && s.agents[lead.id]?.request;
  const [confirm, setConfirm] = useState(false);
  const { busy, error, submit } = useDecision();
  if (!s?.foundation) return null;
  const failure = s.foundation.failure;
  const label = failure
    ? 'Fondation en attente'
    : pending
      ? 'Proposition · version ' + s.charter?.version
      : !lead
        ? 'Construction des locaux'
        : !s.meeting
          ? lead.name + ' rejoint son bureau'
          : s.agents[lead.id]?.thinkingAt != null
            ? lead.name + ' prépare une proposition'
            : 'Réunion de fondation';
  return (
    <aside className="foundation-status card">
      <strong aria-live="polite">{label}</strong>
      {failure && <p>{failure.cause} Aucune relance automatique.</p>}
      {error && <p role="alert">{error}</p>}
      {pending ? (
        <button className="chip primary" onClick={() => useBureau.getState().readBoard('meeting')}>
          Lire la proposition
        </button>
      ) : (
        live &&
        (confirm ? (
          <>
            <p>Supprimer cette company et son journal ?</p>
            <button className="chip" onClick={() => setConfirm(false)}>
              Retour
            </button>
            <button className="chip danger" disabled={busy} onClick={() => void submit({ type: 'abandon' })}>
              Confirmer l’abandon
            </button>
          </>
        ) : (
          <>
            {failure && (
              <button
                className="chip primary"
                disabled={busy || !!s.paused || !lead || !!s.limits[providerOf(lead)]}
                onClick={() => void submit({ type: 'retryFoundation', failureId: failure.id })}
              >
                Réessayer
              </button>
            )}
            <button className="chip small" onClick={() => setConfirm(true)}>
              Abandonner
            </button>
          </>
        ))
      )}
    </aside>
  );
}

type Choice = NonNullable<Extract<Command, { type: 'reply' }>['charter']>;
type Mode = 'read' | 'edit' | 'revise' | 'leave';

export function CharterSheet({ charter: ch, company }: { charter: Charter; company: Company }) {
  const s = useJournal((j) => j.state)!;
  const events = useJournal((j) => j.events);
  const replay = useJournal((j) => j.mode === 'replay');
  const live = useJournal((j) => j.mode === 'live' && j.companyId === company.id && j.status === 'online');
  const lead = s.members[s.leadId]!;
  const request = s.agents[s.leadId]?.request;
  const active = live && !!s.foundation && !!request;
  const seed = events.find((e) => e.type === 'memory.seeded' && e.seq <= s.seq);
  const [mode, setMode] = useState<Mode>('read');
  const [comment, setComment] = useState('');
  const [settings, setSettings] = useState(false);
  const [structures, setStructures] = useState<Structure[]>([]);
  const [unavailable, setUnavailable] = useState(false);
  const [reload, setReload] = useState(0);
  const structuresOpen = useStructures((st) => st.open);
  const [choice, setChoice] = useState<Choice>(() => ({
    name: ch.name,
    pitch: ch.pitch,
    strategy: ch.strategy,
    target: ch.target,
    deadline: ch.deadline,
    team: ch.team.map((t) => t.member.id),
    structureId: company.structureId!,
    hours: company.hours!,
  }));
  const { busy, error, submit } = useDecision();
  const body = useRef<HTMLDivElement>(null);
  const editing = active && mode === 'edit';
  const keep = (change: Partial<Choice>) => setChoice((v) => ({ ...v, ...change }));
  const leadOnly = !choice.team.length;
  const hours = choice.hours;
  const structure = structures.find((st) => st.id === choice.structureId);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
  const badDeadline = !deadlineOk(choice.deadline, today);
  useEffect(() => {
    if (!active || structuresOpen) return;
    const controller = new AbortController();
    setUnavailable(false);
    fetch('/api/companies', { signal: controller.signal })
      .then((r) => r.json())
      .then((data: { structures: Structure[] }) => {
        setStructures(data.structures.filter((s) => !s.demo));
      })
      .catch(() => {
        if (!controller.signal.aborted) setUnavailable(true);
      });
    return () => controller.abort();
  }, [active, structuresOpen, reload]);
  function answer(text: 'accepte' | 'modifie' | 'refuse' | 'revise') {
    if (!active) return;
    void submit({
      type: 'reply',
      requestId: request.id,
      version: ch.version,
      text,
      comment: text === 'revise' ? comment : undefined,
      charter: text === 'accepte' || text === 'modifie' ? choice : undefined,
    });
  }
  const different =
    editing ||
    choice.team.length !== ch.team.length ||
    choice.structureId !== company.structureId ||
    JSON.stringify(hours) !== JSON.stringify(company.hours);
  return (
    <div className="board-sheet charter">
      <header>
        <div>
          <div className="board-source">
            {live ? 'Direct' : replay ? 'Replay' : 'Hors ligne'} ·{' '}
            {s.name ? 'Plan validé' : request ? 'Proposition de ' + lead.name : 'À revoir'} · Version {ch.version}
          </div>
          <h2 id="board-title">{editing ? 'Ta version' : ch.name}</h2>
        </div>
        <button type="button" aria-label="Fermer le tableau" onClick={() => useBureau.getState().readBoard(null)}>
          ×
        </button>
      </header>
      <div ref={body} className="board-body" tabIndex={0}>
        <section className="own-brief">
          <b>Ton point de départ</b>
          <p>{company.project?.detail}</p>
          {seed?.type === 'memory.seeded' && <small>{[...seed.payload.links, ...seed.payload.files.map((f) => f.name)].join(' · ')}</small>}
        </section>
        {editing ? (
          <>
            <label>
              Nom
              <input maxLength={40} value={choice.name} onChange={(e) => keep({ name: e.target.value })} />
            </label>
            <label>
              Produit
              <textarea maxLength={300} value={choice.pitch} onChange={(e) => keep({ pitch: e.target.value })} />
            </label>
          </>
        ) : (
          <p>{ch.pitch}</p>
        )}
        <section className="charter-goal">
          <b>Chiffre d’affaires mensuel prouvé</b>
          {editing ? (
            <div className="charter-grid">
              <label>
                Cible en euros
                <input
                  type="number"
                  min={1}
                  max={10000000}
                  value={choice.target || ''}
                  onChange={(e) => keep({ target: Number(e.target.value) })}
                />
              </label>
              <label>
                Échéance
                <input type="date" value={choice.deadline} min={today} max={lastDeadline(today)} onChange={(e) => keep({ deadline: e.target.value })} />
              </label>
            </div>
          ) : (
            <strong>
              {euros(ch.target)} <span>d’ici le {longDate(ch.deadline)}</span>
            </strong>
          )}
          <p>
            {(editing || s.name) && <b>Hypothèse initiale de {lead.name} · </b>}
            {ch.why}
          </p>
          <small>
            Seul un connecteur pourra confirmer le montant.{' '}
            {s.name
              ? 'La métrique, la cible et la date sont verrouillées.'
              : 'Après ton accord, la métrique, la cible et la date seront verrouillées.'}
          </small>
        </section>
        <h3>Les premières semaines</h3>
        <ol>
          {choice.strategy.map((step, i) => (
            <li key={i}>
              {editing ? (
                <textarea
                  aria-label={'Étape ' + (i + 1)}
                  value={step}
                  rows={2}
                  maxLength={200}
                  onChange={(e) => keep({ strategy: choice.strategy.map((t, j) => (i === j ? e.target.value : t)) })}
                />
              ) : (
                step
              )}
            </li>
          ))}
        </ol>
        <h3>Avec {lead.name} à la direction</h3>
        {ch.team.map(({ member: m, why }) => (
          <div key={m.id} className="charter-role">
            <div>
              {editing && (
                <input
                  type="checkbox"
                  aria-label={'Retenir ' + m.name}
                  checked={choice.team.includes(m.id)}
                  onChange={(e) => keep({ team: e.target.checked ? [...choice.team, m.id] : choice.team.filter((id) => id !== m.id) })}
                />
              )}
              <span className="member-dot" style={{ background: m.color }} />{' '}
              <b>
                {m.name} · {m.role}
              </b>{' '}
              <small>{MODEL_INFO[m.model].label}</small>
            </div>
            <p>{why}</p>
            <small>{m.mission}</small>
          </div>
        ))}
        {!ch.team.length && <p>{lead.name} commence sans recrue.</p>}
        {ch.waiting.length > 0 && (
          <details>
            <summary>Postes qui peuvent attendre</summary>
            {ch.waiting.map((t, i) => (
              <p key={i}>
                <b>{t.role}</b> · {t.why}
              </p>
            ))}
          </details>
        )}
        <div className="charter-grid">
          <section>
            <h3>Dès maintenant</h3>
            {ch.now.map((t) => (
              <p key={t}>{t}</p>
            ))}
          </section>
          <section>
            <h3>En attente d’accès</h3>
            {ch.later.map((t) => (
              <p key={t}>{t}</p>
            ))}
          </section>
        </div>
        {active && (
          <>
            <button
              type="button"
              className="charter-settings"
              aria-expanded={settings}
              onClick={() => {
                setSettings(!settings);
                if (!settings) requestAnimationFrame(() => body.current?.scrollTo(0, body.current.scrollHeight));
              }}
            >
              {structure?.name ?? 'Structure'} · {hours.mode === 'continu' ? '24 h sur 24' : hours.start + ' – ' + hours.review} · Paris{' '}
              <b>Réglages {settings ? '▴' : '▾'}</b>
            </button>
            {settings && (
              <div className="creation charter-options">
                <label>
                  Structure juridique
                  <select value={choice.structureId} onChange={(e) => keep({ structureId: e.target.value })}>
                    {structures.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name} · {st.holder}
                      </option>
                    ))}
                  </select>
                </label>
                <button className="chip small" onClick={() => useStructures.setState({ open: true })}>
                  Gérer les structures
                </button>
                <HoursEditor hours={hours} setHours={(hours) => keep({ hours })} />
              </div>
            )}
          </>
        )}
      </div>
      {active && (
        <footer>
          {error && <p role="alert">{error}</p>}
          {unavailable && (
            <p role="alert">
              Structure indisponible.{' '}
              <button className="chip" onClick={() => setReload(reload + 1)}>
                Recharger les réglages
              </button>
            </p>
          )}
          {mode === 'leave' ? (
            <>
              <p>Supprimer cette company, ses documents et le journal de fondation ?</p>
              <div>
                <button className="chip" onClick={() => setMode('read')}>
                  Retour
                </button>
                <button className="chip danger" disabled={busy} onClick={() => answer('refuse')}>
                  Confirmer l’abandon
                </button>
              </div>
            </>
          ) : mode === 'revise' ? (
            <>
              <label>
                Que doit revoir {lead.name} ?
                <textarea autoFocus maxLength={800} rows={2} value={comment} onChange={(e) => setComment(e.target.value)} />
              </label>
              <div>
                <button className="chip" onClick={() => setMode('read')}>
                  Retour
                </button>
                <button className="chip primary" disabled={busy || !comment.trim() || !!s.paused} onClick={() => answer('revise')}>
                  Envoyer · 1 tour {PROVIDER_NAMES[providerOf(lead)]}
                </button>
              </div>
            </>
          ) : (
            <>
              {ch.team.length > 0 && (
                <label className="solo-choice">
                  <input
                    type="checkbox"
                    checked={leadOnly}
                    onChange={(e) => keep({ team: e.target.checked ? [] : ch.team.map((t) => t.member.id) })}
                  />
                  Commencer avec la direction seule
                </label>
              )}
              <p>
                Ton accord lance la journée sur{' '}
                {subscriptionNames([providerOf(lead), ...ch.team.filter((t) => choice.team.includes(t.member.id)).map((t) => providerOf(t.member))])}
                . Aucun accès ni aucune dépense accordés.
              </p>
              {(badDeadline || s.paused) && (
                <p role="alert">{badDeadline ? 'Choisis une échéance future, dans les cinq ans.' : 'Reprends le moteur avant de valider.'}</p>
              )}
              <div>
                <button
                  className="chip primary"
                  disabled={busy || badDeadline || !!s.paused || !structure || unavailable}
                  onClick={() => answer(different ? 'modifie' : 'accepte')}
                >
                  {different ? 'Valider ma version' : 'Accepter'}
                </button>
                {!editing ? (
                  <>
                    <button
                      className="chip"
                      onClick={() => {
                        setMode('edit');
                        body.current?.scrollTo(0, 0);
                      }}
                    >
                      Modifier
                    </button>
                    <button className="chip" onClick={() => setMode('revise')}>
                      Demander une autre proposition
                    </button>
                    <button className="chip danger" onClick={() => setMode('leave')}>
                      Abandonner
                    </button>
                  </>
                ) : (
                  <button
                    className="chip"
                    onClick={() => {
                      keep({
                        name: ch.name,
                        pitch: ch.pitch,
                        strategy: ch.strategy,
                        target: ch.target,
                        deadline: ch.deadline,
                        team: ch.team.map((t) => t.member.id),
                      });
                      setMode('read');
                    }}
                  >
                    Annuler les modifications
                  </button>
                )}
              </div>
            </>
          )}
        </footer>
      )}
    </div>
  );
}
