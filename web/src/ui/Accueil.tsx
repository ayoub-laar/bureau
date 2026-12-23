import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { companyKind, teamTemplate, type CompanyCard, type PendingRequest } from '@bureau/shared';
import { switchCompany, useJournal, useKind } from '../journal/store.ts';
import { useCreation } from './Creation.tsx';
import { useStructures } from './Structures.tsx';

type OtherRequest = PendingRequest & { companyId: string; company: string };
export const useAccueil = create<{ open: boolean; cards: CompanyCard[]; others: OtherRequest[] }>(() => ({
  open: false,
  cards: [],
  others: [],
}));

/** Identifiant à utiliser dans l'adresse : la démo garde `demo`. */
const routeOf = (c: CompanyCard['company']) => (c.demo ? 'demo' : c.id);
const accentOf = (c: CompanyCard['company']) => c.accent ?? teamTemplate(c.team).accent;

export async function loadAccueil() {
  try {
    const [list, requests] = await Promise.all([fetch('/api/companies'), fetch('/api/requests')]);
    if (list.ok) useAccueil.setState({ cards: ((await list.json()) as { companies: CompanyCard[] }).companies });
    if (requests.ok) useAccueil.setState({ others: (await requests.json()) as OtherRequest[] });
  } catch {
    /* hors ligne : la liste précédente reste affichée */
  }
}

/** Demandes des autres companies réelles, relues toutes les 20 s. */
export function useOtherRequests() {
  const companyId = useJournal((s) => s.companyId);
  const others = useAccueil((s) => s.others);
  useEffect(() => {
    void loadAccueil();
    const t = setInterval(() => void loadAccueil(), 20000);
    return () => clearInterval(t);
  }, []);
  return others.filter((r) => r.companyId !== companyId);
}

/** Le nom de la company dans la barre du haut : un clic ouvre l'Accueil. */
export function CompanySwitch() {
  const company = useJournal((s) => s.company);
  const kind = useKind();
  const founding = useJournal(s => !!s.state?.foundation);
  const name = useJournal(s => s.company?.guided ? s.state?.name ?? 'En fondation' : s.company?.name);
  const others = useOtherRequests().length;
  const team = teamTemplate(company?.team ?? 'shop-ecom');
  const accent = company?.accent ?? team.accent;
  return (
    <button
      type="button"
      className="brand company-switch"
      onClick={() => {
        useAccueil.setState({ open: true });
        void loadAccueil();
      }}
      aria-haspopup="dialog"
      title="Accueil : toutes les companies"
    >
      <span className="logo" style={{ background: `linear-gradient(145deg, ${accent}, #5f6fe0)` }} aria-hidden="true">
        <span />
      </span>
      <span className="brand-text">
        <strong>{name ?? team.demoCompany}</strong>
        <span>{founding ? 'Réunion de fondation' : company?.subtitle ?? 'Équipe ' + team.label}</span>
      </span>
      {kind === 'demo' && (
        <span className="demo-badge" title="Journal de démonstration : aucun de ces événements ne vient d'un vrai agent.">
          Démo
        </span>
      )}
      {kind === 'archive' && (
        <span className="archive-badge" title="Journal archivé : relecture seulement, aucun tour de modèle.">
          Archive
        </span>
      )}
      <span className="switch-caret" aria-hidden="true">
        ▾
      </span>
      {others > 0 && (
        <span className="badge-count" title={`${others} demande${others > 1 ? 's' : ''} dans d'autres companies`}>
          {others}
        </span>
      )}
    </button>
  );
}

const STATE = (c: CompanyCard) => {
  const kind = companyKind(c.company);
  if (kind === 'archive') return 'Archive · relecture seule';
  if (kind === 'demo') return 'Démo · journée rejouée';
  if (c.foundationBlocked) return 'Fondation en attente';
  if (c.company.guided && !c.company.objective) return c.requests ? 'Proposition à valider' : 'Fondation en cours';
  if (c.unread) return `${c.unread} événement${c.unread > 1 ? 's' : ''} d’une autre version, gardé${c.unread > 1 ? 's' : ''} sans être lu${c.unread > 1 ? 's' : ''}`;
  if (c.paused) return 'En pause';
  return c.open ? 'Journée en cours' : 'Bureau fermé';
};

export function AccueilPanel() {
  const { open, cards } = useAccueil();
  const current = useJournal((s) => s.companyId);
  const ref = useRef<HTMLDialogElement>(null);
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (open) {
      ref.current?.showModal();
      setNow(Date.now());
      const t = setInterval(() => {
        void loadAccueil();
        setNow(Date.now());
      }, 10000);
      return () => clearInterval(t);
    }
    ref.current?.close();
  }, [open]);
  const close = () => useAccueil.setState({ open: false });
  const groups: [string, CompanyCard[]][] = [
    ['Mes companies', cards.filter((c) => companyKind(c.company) === 'reelle')],
    ['Démonstration et archives', cards.filter((c) => companyKind(c.company) !== 'reelle')],
  ];
  return (
    <dialog
      ref={ref}
      className="settings-dialog accueil-dialog"
      aria-label="Accueil"
      onKeyDown={(e) => e.stopPropagation()}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="settings">
        <div className="settings-head">
          <h2>Accueil</h2>
          <button className="icon-btn" onClick={close} aria-label="Fermer">
            ×
          </button>
        </div>
        <button
          type="button"
          className="chip primary new-company"
          onClick={() => {
            close();
            useCreation.setState({ open: true });
          }}
        >
          + Nouvelle company
        </button>
        <button
          type="button"
          className="chip new-company"
          onClick={() => {
            close();
            useStructures.setState({ open: true });
          }}
        >
          Structures
        </button>
        {groups.map(([title, list]) => (
          <section key={title}>
            <h3>{title}</h3>
            {list.length === 0 && <p className="hint">Aucune company réelle pour l’instant.</p>}
            <div className="accueil-grid">
              {list.map((c) => {
                const id = routeOf(c.company);
                if (c.broken) return <BrokenCard key={c.company.id} card={c} />;
                return (
                  <button
                    key={c.company.id}
                    type="button"
                    className={'company-card' + (id === current ? ' current' : '')}
                    aria-current={id === current}
                    onClick={() => {
                      switchCompany(id);
                      close();
                    }}
                  >
                    <span className="company-thumb" style={{ background: `linear-gradient(145deg, ${accentOf(c.company)}55, #17131f)` }}>
                      {c.vignetteAt && (
                        <img
                          src={`/api/companies/${encodeURIComponent(c.company.id)}/vignette?v=${c.vignetteAt}`}
                          alt=""
                          loading="lazy"
                        />
                      )}
                      {c.requests > 0 && <span className="badge-count">{c.requests}</span>}
                    </span>
                    <span className="company-name">
                      <strong>{c.company.guided && !c.company.objective ? c.company.project?.detail : c.company.name}</strong>
                      {companyKind(c.company) === 'demo' && <span className="demo-badge small">Démo</span>}
                      {companyKind(c.company) === 'archive' && <span className="archive-badge small">Archive</span>}
                    </span>
                    {c.company.subtitle && <span className="hint">{c.company.subtitle}</span>}
                    <span className="hint">
                      {STATE(c)}
                      {c.requests > 0 && ` · ${c.requests} demande${c.requests > 1 ? 's' : ''}`}
                    </span>
                    <span className="hint">
                      {c.structure}
                      {c.vignetteAt && now ? ` · image de ${ago(now - c.vignetteAt)}` : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </dialog>
  );
}

/** Une company qui ne s'ouvre plus : ses données sont intactes, et les autres tournent normalement. */
function BrokenCard({ card }: { card: CompanyCard }) {
  const [note, setNote] = useState('');
  const backup = card.broken!.backup;
  const day = backup && /^(\d{4})(\d{2})(\d{2})/.exec(backup);
  return (
    <div className="company-card broken" role="alert">
      <span className="company-name">
        <strong>{card.company.name}</strong>
      </span>
      <span className="hint">Cette version de Bureau n’arrive pas à l’ouvrir. Rien n’est perdu : une correction peut suffire.</span>
      {day && (
        <button
          type="button"
          className="chip small"
          onClick={async () => {
            const r = await fetch(`/api/companies/${encodeURIComponent(card.company.id)}/restaurer`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).catch(() => null);
            setNote(r?.ok ? 'Copie remise.' : 'La copie ne s’ouvre pas non plus. Rien n’a été modifié.');
            void loadAccueil();
          }}
        >
          Remettre la copie du {day[3]}/{day[2]}/{day[1]}
        </button>
      )}
      {note && <span className="hint">{note}</span>}
    </div>
  );
}

function ago(ms: number) {
  const min = Math.round(ms / 60000);
  if (min < 1) return 'moins d’une minute';
  if (min < 60) return `${min} min`;
  const h = Math.round(min / 60);
  return h < 24 ? `${h} h` : `${Math.round(h / 24)} j`;
}
