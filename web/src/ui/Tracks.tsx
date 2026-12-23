import { useEffect, useMemo, useRef, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { eventTime, type Proof } from '@bureau/shared';
import { useBureau, type PlaceFilter, type TrackTab } from '../store.ts';
import { player } from '../journal/player.ts';
import { useJournal } from '../journal/store.ts';
import { buildTracks, fmtClock, fmtEur, type TrackItem } from '../journal/derive.ts';

/**
 * Panneau de droite, trois pistes : Dit (la conversation), Décidé (chaque décision, avec son
 * responsable et son échéance) et Fait (chaque action, avec sa preuve). Les pistes avancent
 * avec la scène : en replay, on ne voit que ce qui a déjà eu lieu.
 */
const PLACES: { value: PlaceFilter; label: string }[] = [
  { value: 'tous', label: 'Tous' },
  { value: 'reunion', label: 'Réunion' },
  { value: 'openspace', label: 'Open space' },
  { value: 'cafeteria', label: 'Cafétéria' },
];

const TABS: { value: TrackTab; label: string }[] = [
  { value: 'dit', label: 'Dit' },
  { value: 'decide', label: 'Décidé' },
  { value: 'fait', label: 'Fait' },
];

function useNames() {
  const cast = useBureau((s) => s.cast);
  return useMemo(() => {
    const m = new Map(cast.map((c) => [c.id, c]));
    return {
      name: (id?: string) => (id ? (m.get(id)?.name ?? id) : ''),
      color: (id?: string) => (id ? (m.get(id)?.color ?? '#999') : '#999'),
      list: cast.filter((c) => c.provider !== null),
    };
  }, [cast]);
}

function ProofView({ proof }: { proof: Proof | null }) {
  if (!proof) return <span className="proof none">À vérifier : aucune preuve</span>;
  const label = proof.label ?? proof.value;
  if (proof.kind === 'link')
    return (
      <span className="proof link" title={`Lien : ${proof.value} (démo : adresse fictive)`}>
        🔗 {label}
      </span>
    );
  if (proof.kind === 'capture') return <span className="proof capture" title={`Capture : ${proof.value}`}>🖼 {label}</span>;
  return <span className="proof id" title={proof.value}>#️⃣ {label}</span>;
}

function itemAgent(item: TrackItem): string | undefined {
  return item.e.agentId;
}

function placeOf(item: TrackItem): PlaceFilter {
  if (item.kind === 'message') return item.place === 'direction' ? 'openspace' : item.place;
  if (item.kind === 'meeting' || item.kind === 'crisis') return 'reunion';
  if (item.kind === 'aside') return item.e.payload.where === 'cafeteria' ? 'cafeteria' : 'openspace';
  return 'openspace';
}

function Row({ item, names }: { item: TrackItem; names: ReturnType<typeof useNames> }) {
  const focusOn = useBureau((s) => s.focusOn);
  const at = eventTime(item.e);
  const agent = itemAgent(item);
  const time = <time className="row-time">{fmtClock(at)}</time>;
  const replayHere = (
    <button
      type="button"
      className="row-replay"
      title="Revoir ce moment"
      aria-label="Revoir ce moment"
      onClick={(ev) => {
        ev.stopPropagation();
        player.seek(at - 2500);
        player.setPlaying(true);
      }}
    >
      ↺
    </button>
  );
  const frame = (id?: string) => (id ? () => focusOn(id) : undefined);
  const who = (id?: string) => (
    <span className="row-who" style={{ '--c': names.color(id) } as CSSProperties}>
      {names.name(id)}
    </span>
  );

  switch (item.kind) {
    case 'message': {
      const to = item.e.payload.to?.length ? ` → ${item.e.payload.to.map((id) => names.name(id)).join(', ')}` : '';
      return (
        <li className="row msg" onClick={frame(agent)} title="Cadrer l'employé">
          <div className="row-head">
            {who(agent)}
            <span className="row-to">{to}</span>
            <span className={`row-place ${item.place}`}>{item.place === 'reunion' ? 'Réunion' : item.place === 'cafeteria' ? 'Cafétéria' : 'Open space'}</span>
            {time}
            {replayHere}
          </div>
          <p>{item.e.payload.text}</p>
          {item.e.payload.proposal && <small>Proposition · {item.e.payload.proposal}</small>}
          {item.unproven.length > 0 && (
            <span className="unproven" title={`Aucune action prouvée ne correspond : ${item.unproven.join(', ')}`}>
              non prouvé
            </span>
          )}
        </li>
      );
    }
    case 'note':
      return (
        <li className="row note" onClick={frame(item.e.payload.to[0])}>
          <div className="row-head">
            {who(agent)}
            <span className="row-to">→ {item.e.payload.to.map((id) => names.name(id)).join(', ')}</span>
            <span className="row-place note">Note</span>
            {time}
            {replayHere}
          </div>
          <p>{item.e.payload.text}</p>
        </li>
      );
    case 'shareholder':
      return (
        <li className="row shareholder" onClick={frame('shareholder')}>
          <div className="row-head">
            <span className="row-who" style={{ '--c': '#e8c06a' } as CSSProperties}>
              Toi
            </span>
            <span className="row-to">
              {item.e.payload.mode === 'a' ? `→ ${names.name(item.e.payload.to)}` : item.e.payload.mode === 'crise' ? '· réunion de crise' : item.e.payload.mode === 'fondation' ? '· fondation' : '→ à tous'}
            </span>
            {time}
            {replayHere}
          </div>
          <p>{item.e.payload.text}</p>
        </li>
      );
    case 'crisis':
      return (
        <li className="row crisis">
          <div className="row-head">
            <strong>Réunion de crise</strong>
            {time}
            {replayHere}
          </div>
          <p>{item.e.payload.reason}</p>
        </li>
      );
    case 'meeting':
      return (
        <li className="row sep">
          <span>
            {item.e.type === 'meeting.started' ? `${item.e.payload.title} · ${item.e.payload.agenda.join(' · ')}` : `Fin de réunion : ${item.e.payload.summary}`}
          </span>
          {time}
        </li>
      );
    case 'aside':
      return (
        <li className="row sep">
          <span>
            Aparté {item.e.payload.where === 'cafeteria' ? 'à la cafétéria' : 'au poste'} : {names.name(agent)} et{' '}
            {item.e.payload.with.map((id) => names.name(id)).join(', ')} · {item.e.payload.topic}
          </span>
          {time}
        </li>
      );
    case 'decision': {
      const p = item.e.payload;
      return (
        <li className="row decision" onClick={frame(p.owner)}>
          <div className="row-head">
            <strong className="row-title">{p.text}</strong>
            {time}
            {replayHere}
          </div>
          <dl>
            <dt>Qui</dt>
            <dd>{who(p.owner)}</dd>
            <dt>Pour</dt>
            <dd>{p.due}</dd>
            <dt>Réussi si</dt>
            <dd>{p.success}</dd>
            {item.meeting && (
              <>
                <dt>Réunion</dt>
                <dd>{item.meeting}</dd>
              </>
            )}
          </dl>
        </li>
      );
    }
    case 'answer': {
      const e = item.e;
      const text =
        e.type === 'help.answered'
          ? e.payload.text
          : e.type === 'approval.answered'
            ? `${e.payload.answer === 'revise' ? 'À revoir' : e.payload.answer === 'accepte' ? e.payload.modified ? 'Validé avec mes modifications' : 'Validé' : 'Refusé'}${e.payload.comment ? ` : ${e.payload.comment}` : ''}`
            : `Connexion faite : ${e.payload.site}`;
      return (
        <li className="row answer" onClick={frame(agent)}>
          <div className="row-head">
            <span className="row-who" style={{ '--c': '#e8c06a' } as CSSProperties}>
              Ta réponse
            </span>
            <span className="row-to">→ {names.name(agent)}</span>
            {time}
            {replayHere}
          </div>
          <p>{text}</p>
          {item.question && <small className="row-q">{item.question}</small>}
        </li>
      );
    }
    case 'system': {
      const e = item.e;
      // Une autorisation qui expire vient du service, pas d'Ayoub.
      const expired = e.type === 'service.disconnected' && !!e.payload.reason;
      const text =
        e.type === 'service.connected'
          ? `Service branché : ${e.payload.name}${e.payload.tools ? ` · ${e.payload.tools} outil${e.payload.tools > 1 ? 's' : ''} à valider` : ''}`
          : e.type === 'service.disconnected'
            ? e.payload.reason
              ? `${e.payload.name} : ${e.payload.reason}`
              : `Service débranché : ${e.payload.name}`
            : e.type === 'control.taken'
              ? `Tu prends la main sur le navigateur de ${names.name(agent)}${e.payload.site ? ` · ${e.payload.site}` : ''}`
              : `Tu rends la main à ${names.name(agent)}${e.payload.note ? ` : ${e.payload.note}` : ''}`;
      return (
        <li className="row answer" onClick={frame(agent)}>
          <div className="row-head">
            <span className="row-who" style={{ '--c': '#e8c06a' } as CSSProperties}>
              {expired ? 'Bureau' : 'Toi'}
            </span>
            {time}
            {replayHere}
          </div>
          <p>{text}</p>
        </li>
      );
    }
    case 'done':
      return (
        <li className="row done" onClick={frame(agent)}>
          <div className="row-head">
            <span className="row-icon ok">✓</span>
            <strong className="row-title">{item.e.payload.title}</strong>
            {time}
            {replayHere}
          </div>
          <div className="row-meta">
            {who(agent)}
            <ProofView proof={item.e.proof} />
            {item.e.payload.cost ? <span className="cost">{fmtEur(item.e.payload.cost)}</span> : null}
          </div>
          {item.e.payload.detail && <details onClick={e=>e.stopPropagation()}><summary>Lire le résultat</summary><p style={{whiteSpace:'pre-wrap'}}>{item.e.payload.detail}</p></details>}
        </li>
      );
    case 'failed':
      return (
        <li className="row failed" onClick={frame(agent)}>
          <div className="row-head">
            <span className="row-icon ko">!</span>
            <strong className="row-title">{item.e.payload.title}</strong>
            {time}
            {replayHere}
          </div>
          <div className="row-meta">
            {who(agent)}
            <span className="cause">{item.e.payload.cause}</span>
          </div>
        </li>
      );
    case 'sale': {
      const e = item.e;
      const back = e.type === 'revenue.refunded';
      return (
        <li className="row done">
          <div className="row-head">
            <span className={'row-icon ' + (back ? 'ko' : 'ok')}>€</span>
            <strong className="row-title">
              {back ? '' : 'Vente : '}
              {e.payload.label}
            </strong>
            {time}
            {replayHere}
          </div>
          <div className="row-meta">
            <ProofView proof={e.proof} />
            <span className={'cost' + (back ? '' : ' gain')}>
              {back ? '−' : '+'}
              {fmtEur(e.payload.amount)}
            </span>
          </div>
        </li>
      );
    }
    case 'milestone':
      return (
        <li className="row milestone">
          <div className="row-head">
            <span className="row-icon star">★</span>
            <strong className="row-title">{item.e.payload.title}</strong>
            {time}
            {replayHere}
          </div>
          <div className="row-meta">
            <ProofView proof={item.e.proof} />
            {item.e.payload.amount ? <span className="cost gain">+{fmtEur(item.e.payload.amount)}</span> : null}
          </div>
        </li>
      );
  }
}

export function Tracks() {
  const open = useBureau((s) => s.tracksOpen);
  const setOpen = useBureau((s) => s.setTracksOpen);
  const tab = useBureau((s) => s.trackTab);
  const setTab = useBureau((s) => s.setTrackTab);
  const place = useBureau((s) => s.placeFilter);
  const setPlace = useBureau((s) => s.setPlaceFilter);
  const agentFilter = useBureau((s) => s.agentFilter);
  const setAgentFilter = useBureau((s) => s.setAgentFilter);
  const events = useJournal((s) => s.events);
  const t = useJournal((s) => s.t);
  const names = useNames();
  const tracks = useMemo(() => buildTracks(events), [events]);
  const list = useRef<HTMLOListElement>(null);
  const stick = useRef(true);

  const visible = (items: TrackItem[]) => items.filter((it) => eventTime(it.e) <= t);
  const counts = { dit: visible(tracks.dit).filter((i) => i.kind !== 'meeting' && i.kind !== 'aside').length, decide: visible(tracks.decide).length, fait: visible(tracks.fait).length };
  const items = visible(tab === 'dit' ? tracks.dit : tab === 'decide' ? tracks.decide : tracks.fait).filter((it) => {
    if (tab === 'dit' && place !== 'tous' && placeOf(it) !== place) return false;
    if (agentFilter) {
      const ids = [itemAgent(it), it.kind === 'decision' ? it.e.payload.owner : undefined, it.kind === 'note' ? it.e.payload.to[0] : undefined];
      if (!ids.includes(agentFilter)) return false;
    }
    return true;
  });
  const lastKey = items.length ? items[items.length - 1]!.e.id : '';

  // La piste suit le temps : on reste en bas, sauf si l'on remonte lire.
  useEffect(() => {
    const el = list.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [lastKey, tab, open]);

  // Téléphone : la poignée se tire vers le haut pour ouvrir, vers le bas pour fermer ; un toucher bascule.
  const drag = useRef<{ y: number; moved: boolean } | null>(null);
  const onHandleDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    drag.current = { y: e.clientY, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onHandleMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d) return;
    const dy = e.clientY - d.y;
    if (Math.abs(dy) > 24) {
      d.moved = true;
      if (dy < 0 && !open) setOpen(true);
      if (dy > 0 && open) setOpen(false);
      d.y = e.clientY;
    }
  };
  const onHandleUp = () => {
    if (drag.current && !drag.current.moved) setOpen(!open);
    drag.current = null;
  };

  return (
    <aside className={`tracks ${open ? 'open' : 'closed'}`} aria-label="Dit, Décidé, Fait">
      <button
        type="button"
        className="sheet-handle"
        aria-label={open ? 'Replier les pistes' : 'Déplier les pistes'}
        onPointerDown={onHandleDown}
        onPointerMove={onHandleMove}
        onPointerUp={onHandleUp}
      >
        <span />
      </button>
      <div className="tracks-head">
        <div className="tabs" role="tablist">
          {TABS.map((x) => (
            <button
              key={x.value}
              type="button"
              role="tab"
              aria-selected={tab === x.value}
              className={tab === x.value ? 'active' : ''}
              onClick={() => {
                setTab(x.value);
                if (!open) setOpen(true);
              }}
            >
              {x.label}
              <span className="count">{counts[x.value]}</span>
            </button>
          ))}
        </div>
        <button type="button" className="icon-btn small tracks-toggle" onClick={() => setOpen(!open)} aria-label={open ? 'Replier les pistes' : 'Déplier les pistes'} aria-expanded={open}>
          {open ? '›' : '‹'}
        </button>
      </div>
      {open && (
        <>
          <div className="tracks-filters">
            {tab === 'dit' && (
              <div className="chips" role="radiogroup" aria-label="Lieu">
                {PLACES.map((p) => (
                  <button key={p.value} type="button" role="radio" aria-checked={place === p.value} className={`chip small ${place === p.value ? 'active' : ''}`} onClick={() => setPlace(p.value)}>
                    {p.label}
                  </button>
                ))}
              </div>
            )}
            <select className="agent-filter" value={agentFilter ?? ''} onChange={(e) => setAgentFilter(e.target.value || null)} aria-label="Employé">
              <option value="">Tous les employés</option>
              {names.list.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <ol
            className={`tracks-list ${tab}`}
            ref={list}
            onScroll={(e) => {
              const el = e.currentTarget;
              stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
            }}
          >
            {items.length === 0 && <li className="row empty">{tab === 'dit' ? 'Rien n’a encore été dit.' : tab === 'decide' ? 'Aucune décision pour l’instant.' : 'Aucune action pour l’instant.'}</li>}
            {items.map((it) => (
              <Row key={it.e.id} item={it} names={names} />
            ))}
          </ol>
        </>
      )}
    </aside>
  );
}
