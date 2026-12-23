import { useEffect, useMemo, useState } from 'react';
import { Reply, send, StaffingReply, useEngine } from './Engine.tsx';
import { waitingLine } from './Results.tsx';
import { eventTime, SERVICES, type EventOf } from '@bureau/shared';
import { useBureau } from '../store.ts';
import { player } from '../journal/player.ts';
import { switchCompany, useJournal, useKind } from '../journal/store.ts';
import { useOtherRequests } from './Accueil.tsx';
import { awaySummary, buildHighlights, fmtClock, fmtTime } from '../journal/derive.ts';
import { openBrowser, takeControl } from './Browser.tsx';
import { connectService } from './Services.tsx';

/**
 * Ce qui s'affiche par-dessus la scène selon le journal : la mention « Replay », la réunion
 * de crise, la pause, le quota épuisé, la fin de journée, la connexion perdue ; l'encart
 * « Pendant ton absence » ; et la liste des demandes en attente.
 */
export function Banners() {
  const mode = useJournal((s) => s.mode);
  const highlights = useJournal((s) => s.highlights);
  const t = useJournal((s) => s.t);
  const speed = useJournal((s) => s.speed);
  const playing = useJournal((s) => s.playing);
  const state = useJournal((s) => s.state);
  const status = useJournal((s) => s.status);
  const kind = useKind();
  const demo = kind === 'demo';
  const limits = state ? Object.entries(state.limits) : [];
  return (
    <div className="banners" aria-live="polite">
      {(mode === 'replay' || highlights) && (
        <div className="banner replay">
          <span className="replay-tag">{highlights ? 'Temps forts' : 'Replay'}</span>
          <span>
            {fmtTime(t)}
            {!highlights && (playing ? ` · ×${speed}` : ' · en pause')}
          </span>
          <span className="replay-note">le moteur continue en direct</span>
        </div>
      )}
      {status === 'offline' && <div className="banner offline">Connexion au serveur perdue. Reprise automatique…</div>}
      {status === 'connecting' && <div className="banner offline">Connexion au journal…</div>}
      {state?.control && (
        <div className="banner control" role="status">
          <span className="replay-tag">Tu as la main</span>
          <span>
            Navigateur de {useBureau.getState().cast.find((c) => c.id === state.control!.agentId)?.name ?? 'l’employé'}
            {state.control.site ? ` · ${state.control.site}` : ''} · depuis {fmtClock(state.control.at)}
          </span>
          {mode === 'live' && kind === 'reelle' && (
            <button type="button" className="chip small" onClick={openBrowser}>
              Voir
            </button>
          )}
        </div>
      )}
      {state?.crisis && (
        <div className="banner crisis" role="alert">
          <strong>Réunion de crise</strong>
          <span>{state.crisis.reason}</span>
        </div>
      )}
      {state?.paused && (
        <div className="banner paused">
          <strong>Moteur en pause</strong>
          <span>{state.paused.reason ?? 'Aucune nouvelle action.'}</span>
          {kind === 'reelle' && mode==='live' ? <button className="chip small" onClick={()=>void send({type:'resume'})}>Reprendre</button> : demo && <button type="button" className="chip small" disabled title="Démo · la reprise vient du journal.">
            Reprendre <span className="demo-badge small">Démo</span>
          </button>}
        </div>
      )}
      {limits.map(([provider, l]) => (
        <div key={provider} className="banner limit">
          <strong>Quota {provider === 'claude' ? 'Claude' : 'ChatGPT'} épuisé</strong>
          <span>{state?.foundation ? 'Réessai possible à' : 'Reprise prévue à'} {fmtClock(Date.parse(l.resetsAt))}</span>
        </div>
      ))}
    </div>
  );
}

/** Fin de journée : le bilan, et de quoi revoir l'essentiel. */
export function DayEnded() {
  const state = useJournal((s) => s.state);
  const [hidden, setHidden] = useState<string | null>(null);
  if (!state || state.day !== 'ferme' || !state.summary || hidden === state.summary) return null;
  return (
    <div className="card day-end" role="status">
      <div className="card-head">
        <strong>Bilan du jour</strong>
        <button type="button" className="icon-btn small" onClick={() => setHidden(state.summary)} aria-label="Fermer">
          ✕
        </button>
      </div>
      <p>{state.summary}</p>
      <button type="button" className="chip" onClick={() => player.playHighlights(buildHighlights(player.events, player.liveNow()))}>
        ★ Revoir les temps forts
      </button>
    </div>
  );
}

const SEEN_KEY = 'bureau.seen';

function readSeen(): { runId: string; seq: number } | null {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY + '.' + useJournal.getState().companyId) ?? 'null') as { runId: string; seq: number } | null;
  } catch {
    return null;
  }
}

/** « Pendant ton absence » : 5 lignes au plus, et le replay des temps forts. */
export function AwayCard() {
  const runId = useJournal((s) => s.runId);
  const events = useJournal((s) => s.events);
  const [summary, setSummary] = useState<{ lines: string[]; since: number } | null>(null);
  const [checked, setChecked] = useState<string | null>(null);
  // L'état de la boutique vient du dernier relevé, pas du journal.
  const waiting = useEngine((s) => waitingLine(s.info?.catalog));

  useEffect(() => {
    if (!runId || checked === runId || !events.length) return;
    setChecked(runId);
    setSummary(null);
    if (useJournal.getState().state?.foundation) return;
    const seen = readSeen();
    const afterSeq = seen && seen.runId === runId ? seen.seq : 0;
    const s = awaySummary(events, afterSeq, player.liveNow());
    // Rien de neuf, ou on arrive à l'ouverture : pas d'encart.
    if(location.hash==='#absence'&&!useJournal.getState().company?.demo && s.lines.length<2) s.lines.push('Aucune autre activité à signaler.');
    if (s.lines.length >= 2 || location.hash==='#absence') setSummary({ lines: s.lines, since: afterSeq });
  }, [runId, events, checked]);

  // Ce qui a été vu est noté au fil de l'eau (dans ce navigateur seulement).
  useEffect(() => {
    if (!runId) return;
    const id = setInterval(() => {
      try {
        localStorage.setItem(SEEN_KEY + '.' + useJournal.getState().companyId, JSON.stringify({ runId, seq: player.lastSeq }));
      } catch {
        /* stockage indisponible */
      }
    }, 5000);
    return () => clearInterval(id);
  }, [runId]);

  if (!summary) return null;
  return (
    <div className="card away" role="dialog" aria-label="Pendant ton absence">
      <div className="card-head">
        <strong>Pendant ton absence</strong>
        <button type="button" className="icon-btn small" onClick={() => setSummary(null)} aria-label="Fermer">
          ✕
        </button>
      </div>
      <ul>
        {summary.lines.map((l) => (
          <li key={l}>{l}</li>
        ))}
        {waiting && <li>{waiting}</li>}
      </ul>
      <button
        type="button"
        className="chip primary"
        onClick={() => {
          setSummary(null);
          player.playHighlights(buildHighlights(player.events, player.liveNow()));
        }}
      >
        ★ Revoir les temps forts (30 s)
      </button>
    </div>
  );
}

const REQUEST_ICON = { login: '🔒', approval: '🗳', help: '?' } as const;

/** Les demandes en attente : validations, connexions, questions. */
export function RequestsButton() {
  const state = useJournal((s) => s.state);
  const open = useBureau((s) => s.requestsOpen);
  const setOpen = useBureau((s) => s.setRequestsOpen);
  const others = useOtherRequests().length;
  const n = (state ? Object.keys(state.requests).length : 0) + others;
  return (
    <button
      type="button"
      className={`icon-btn requests-btn ${n ? 'has' : ''}`}
      onClick={() => setOpen(!open)}
      aria-label={`Demandes en attente : ${n}`}
      title={n ? `${n} demande${n > 1 ? 's' : ''} en attente` : 'Aucune demande en attente'}
      aria-expanded={open}
    >
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path d="M12 3.5a5.5 5.5 0 0 0-5.5 5.5v3.2L5 15.5h14l-1.5-3.3V9A5.5 5.5 0 0 0 12 3.5ZM9.8 18a2.3 2.3 0 0 0 4.4 0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      </svg>
      {n > 0 && <span className="badge-count">{n}</span>}
    </button>
  );
}

export function RequestsPanel() {
  const open = useBureau((s) => s.requestsOpen);
  const setOpen = useBureau((s) => s.setRequestsOpen);
  const focusOn = useBureau((s) => s.focusOn);
  const cast = useBureau((s) => s.cast);
  const state = useJournal((s) => s.state);
  const events = useJournal((s) => s.events);
  const byId = useMemo(() => new Map(events.map((e) => [e.id, e])), [events]);
  const kind = useKind();
  const demo = kind === 'demo';
  const live = useJournal(s=>s.mode==='live');
  // Les demandes réelles des autres companies, triées par ancienneté.
  const others = useOtherRequests().sort((a, b) => a.at - b.at);
  if (!open) return null;
  const reqs = state ? Object.values(state.requests) : [];
  const weight = (id:string) => {
    const e=byId.get(id);
    return e?.type==='help.requested'||e?.type==='approval.requested' ? Number(!!e.payload.taskId) : 0;
  };
  reqs.sort((a,b)=>weight(b.eventId)-weight(a.eventId)||a.at-b.at);
  const name = (id: string) => cast.find((c) => c.id === id)?.name ?? id;
  return (
    <div className="card requests" role="dialog" aria-label="Demandes en attente">
      <div className="card-head">
        <strong>Demandes en attente</strong>
        <button type="button" className="icon-btn small" onClick={() => setOpen(false)} aria-label="Fermer">
          ✕
        </button>
      </div>
      {reqs.length === 0 && <p className="muted">Aucune demande en attente{others.length ? ' ici' : ''}.</p>}
      {reqs.map((r) => {
        const e = byId.get(r.eventId);
        const help = e?.type === 'help.requested' ? (e as EventOf<'help.requested'>) : null;
        const approval = e?.type === 'approval.requested' ? (e as EventOf<'approval.requested'>) : null;
        const login = e?.type === 'login.requested' ? (e as EventOf<'login.requested'>) : null;
        return (
          <section key={r.id} className={`request ${r.kind}`}>
            <button type="button" className="request-who" onClick={() => focusOn(r.agentId)} title="Cadrer l'employé">
              <span className="req-icon">{REQUEST_ICON[r.kind]}</span>
              {name(r.agentId)} · {fmtClock(eventTime(e ?? { at: new Date(r.at).toISOString() }))}
            </button>
            <p className="request-q">{r.title}</p>
            {help && <p className="muted">{help.payload.context}</p>}
            {help && <p className="muted">En attente : {help.payload.blocked}</p>}
            {approval && !approval.payload.staffing && <p className="muted">{approval.payload.detail}</p>}
            {approval?.payload.staffing && <p className="muted">{approval.payload.staffing.need}</p>}
            {approval?.payload.budget && kind === 'reelle' && live && <AccessPlan access={approval.payload.budget.access} />}
            {login && <p className="muted">{login.payload.reason}</p>}
            {approval?.payload.charter ? (
              <button className="chip primary" onClick={() => {
                setOpen(false);
                useBureau.getState().readBoard('meeting');
              }}>Lire la proposition</button>
            ) : kind === 'reelle' && live && (approval||help) ? <Reply event={(approval||help)!}/>
              : kind === 'reelle' && live && login && <div className="request-actions">
                  {state?.control?.agentId === login.agentId
                    ? <button type="button" className="chip small" onClick={() => { setOpen(false); openBrowser(); }}>Voir le navigateur</button>
                    : <button type="button" className="chip small primary" disabled={!!state?.control} onClick={() => { setOpen(false); void takeControl(login.agentId); }}>Prendre la main</button>}
                </div>}
            {demo && approval?.payload.staffing && <StaffingReply event={approval} st={approval.payload.staffing} demo />}
            {demo && !approval?.payload.staffing && <div className="request-actions">
              {help
                ? help.payload.options.map((o) => (
                    <button key={o.id} type="button" className={`chip small ${o.id === help.payload.recommended ? 'primary' : ''}`} disabled>
                      {o.label}
                      {o.id === help.payload.recommended ? ' (recommandé)' : ''}
                    </button>
                  ))
                : login
                  ? [
                      <button key="l" type="button" className="chip small primary" disabled>
                        Prendre la main
                      </button>,
                    ]
                  : [
                      <button key="a" type="button" className="chip small primary" disabled>
                        Valider
                      </button>,
                      <button key="r" type="button" className="chip small" disabled>
                        Refuser
                      </button>,
                    ]}
              <span className="demo-badge small" title="Démo · ta réponse vient du journal.">
                Démo
              </span>
            </div>}
          </section>
        );
      })}
      {others.length > 0 && (
        <>
          <p className="request-group">Dans les autres companies</p>
          {others.map((r) => (
            <section key={r.companyId + r.id} className={`request ${r.kind}`}>
              <button type="button" className="request-who" onClick={() => switchCompany(r.companyId)} title="Ouvrir cette company">
                <span className="req-icon">{REQUEST_ICON[r.kind]}</span>
                {r.company} · {fmtClock(r.at)}
              </button>
              <p className="request-q">{r.title}</p>
            </section>
          ))}
        </>
      )}
    </div>
  );
}

/**
 * Le plan d'accès de la demande de budget : chaque service du catalogue qu'il cite se connecte
 * d'un clic, sans rien écrire dans la conversation.
 */
function AccessPlan({ access }: { access: string[] }) {
  const [note, setNote] = useState<string | null>(null);
  const cited = SERVICES.filter((sv) => access.some((a) => a.toLowerCase().startsWith(sv.id) || a.toLowerCase().includes(sv.name.toLowerCase())));
  if (!access.length) return null;
  return (
    <div className="access-plan">
      <strong>Plan d’accès</strong>
      <ul>
        {access.map((a) => (
          <li key={a}>{a}</li>
        ))}
      </ul>
      {cited.length > 0 && (
        <div className="request-actions">
          {cited.map((sv) => (
            <button key={sv.id} type="button" className="chip small" onClick={async () =>
                setNote(sv.auth === 'app' || sv.auth === 'cle' ? 'Ouvre Moteur → Services : les étapes et les champs protégés y sont.' : await connectService({ service: sv.id }))
              }>
              Connecter {sv.name}
            </button>
          ))}
        </div>
      )}
      {note && <p className="hint">{note}</p>}
    </div>
  );
}
