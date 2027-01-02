import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { ADMIN_MEMBER, hasSecret, MICRO_2026, MODEL_INFO, type ModelFamily, type Structure, type StructureFigures } from '@bureau/shared';
import { switchCompany } from '../journal/store.ts';

type Row = {
  structure: Structure;
  figures: StructureFigures;
  note: { id: string; at: string; note: string; alerts: string[]; tokens: number } | null;
  writing: boolean;
  adminModel: ModelFamily;
  companies: { id: string; name: string; subtitle?: string; kind: string }[];
};
export const useStructures = create<{ open: boolean; rows: Row[] }>(() => ({ open: false, rows: [] }));

async function load() {
  try {
    const r = await fetch('/api/structures');
    if (r.ok) useStructures.setState({ rows: (await r.json()) as Row[] });
  } catch {
    /* hors ligne : la liste précédente reste affichée */
  }
}
const euros = (n: number) => n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
const date = (d: string) => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

export function StructuresPanel() {
  const { open, rows } = useStructures();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!open) {
      ref.current?.close();
      return;
    }
    ref.current?.showModal();
    void load();
    const t = setInterval(() => void load(), 5000);
    return () => clearInterval(t);
  }, [open]);
  const close = () => useStructures.setState({ open: false });
  return (
    <dialog
      ref={ref}
      className="settings-dialog accueil-dialog"
      aria-label="Structures"
      onKeyDown={(e) => e.stopPropagation()}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="settings">
        <div className="settings-head">
          <h2>Structures</h2>
          <button className="icon-btn" onClick={close} aria-label="Fermer">
            ×
          </button>
        </div>
        <p className="hint">
          Le chiffre d’affaires est la somme des ventes prouvées des companies, remboursements déduits. Les remises offertes par une plateforme n’y figurent pas : vérifie son relevé avant de
          déclarer. Plafonds 2026 de la micro-entreprise vérifiés le{' '}
          {date(MICRO_2026.verifie)}.
        </p>
        {rows.map((r) => (
          <StructureCard key={r.structure.id} row={r} />
        ))}
      </div>
    </dialog>
  );
}

function Gauge({ label, value, max }: { label: string; value: number; max: number }) {
  const p = Math.min(100, Math.round((value / max) * 100));
  return (
    <div className={`gauge ${p >= 90 ? 'bad' : p >= 80 ? 'warn' : ''}`}>
      <div className="gauge-head">
        <span className="gauge-label">{label}</span>
        <span className="gauge-value">
          {p} % de {euros(max)}
        </span>
      </div>
      <div className="gauge-bar">
        <span style={{ width: `${p}%` }} />
      </div>
    </div>
  );
}

function StructureCard({ row }: { row: Row }) {
  const { structure: s, figures: f, note, writing } = row;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(s);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    setError(null);
    const body = { ...draft, siret: draft.siret?.replace(/\s/g, '') || undefined };
    if (hasSecret(body)) return setError('Aucun mot de passe ni code ici.');
    const r = await fetch('/api/structures/' + encodeURIComponent(s.id), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!r.ok) return setError('Structure refusée. Vérifie les champs : le SIRET compte 14 chiffres.');
    setEditing(false);
    void load();
  };
  const ask = async () => {
    setError(null);
    const r = await fetch('/api/structures/' + encodeURIComponent(s.id) + '/note', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: row.adminModel }),
    });
    if (!r.ok) setError('Note indisponible. Vérifie le modèle et la connexion dans Réglages.');
    void load();
  };
  return (
    <section className="structure-card">
      <h3>
        {s.name} {s.demo && <span className="demo-badge small">Démo</span>}
      </h3>
      <p className="hint">
        {s.holder} · {f.managed ? 'micro-entreprise' : 'autre forme, non gérée en V1'} ·{' '}
        {s.activity === 'vente' ? 'vente de marchandises' : 'prestations de services'}
        {f.managed &&
          ` · ${s.vat === 'franchise' ? 'franchise de TVA' : 'TVA collectée'} · déclarations ${s.rhythm === 'mensuel' ? 'mensuelles' : 'trimestrielles'}${s.liberatory ? ' · versement libératoire' : ''}`}
        {s.siret ? ` · SIRET ${s.siret}` : ''}
      </p>
      <p className="structure-revenue">
        <strong>{euros(f.revenue)}</strong> en {f.year}
        {s.demo && ' · valeurs de la démo'}
      </p>
      {f.byCompany.map((c) => (
        <p key={c.companyId} className="hint">
          {c.company} : {euros(c.amount)}
        </p>
      ))}
      {row.companies.length > 0 && (
        <div className="chips">
          {row.companies.map((c) => (
            <button
              key={c.id}
              type="button"
              className="chip small"
              onClick={() => {
                useStructures.setState({ open: false });
                switchCompany(c.kind === 'demo' ? 'demo' : c.id);
              }}
            >
              {c.name}
              {c.subtitle ? ` · ${c.subtitle}` : ''}
            </button>
          ))}
        </div>
      )}
      {!f.managed && (
        <p className="hint">Bureau suit seulement le chiffre d’affaires de cette structure : ni plafonds, ni échéances, ni agent administratif en V1.</p>
      )}
      {f.managed && <div className="structure-gauges">
        <Gauge label="Plafond de la micro-entreprise" value={f.revenue} max={f.limit} />
        {s.vat === 'franchise' && <Gauge label="Seuil de franchise de TVA" value={f.revenue} max={f.vat} />}
      </div>}
      {f.managed && (
        <p className="hint">
          Prochaines échéances : {f.deadlines.map((d) => `${d.label}, avant le ${date(d.date)}`).join(' · ')}
        </p>
      )}
      {f.alerts.map((a) => (
        <p key={a} role="alert" className="structure-alert">
          {a}
        </p>
      ))}
      {!s.demo && f.managed && (
        <div className="admin-note">
          <h4>
            {ADMIN_MEMBER.name} · {ADMIN_MEMBER.role}
          </h4>
          {note ? (
            <>
              <p>{note.note}</p>
              {note.alerts.map((a) => (
                <p key={a} className="hint">
                  ⚠ {a}
                </p>
              ))}
              <p className="hint">
                Note du {new Date(note.at).toLocaleString('fr-FR')} · {note.tokens.toLocaleString('fr-FR')} tokens
              </p>
            </>
          ) : (
            <p className="hint">Aucune note pour l’instant. Il ne lit que les chiffres de la structure, jamais les journaux des companies.</p>
          )}
          <button type="button" className="chip small" disabled={writing} onClick={() => void ask()}>
            {writing ? 'Note en cours…' : 'Demander une note · un tour de ' + MODEL_INFO[row.adminModel].full}
          </button>
          <p className="hint">Il prépare des notes. Les déclarations et les paiements restent hors de la V1.</p>
        </div>
      )}
      {!s.demo &&
        (editing ? (
          <div className="creation">
            <div className="field-row">
              <label className="field">
                Nom
                <input maxLength={60} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
              </label>
              <label className="field">
                Titulaire
                <input maxLength={60} value={draft.holder} onChange={(e) => setDraft({ ...draft, holder: e.target.value })} />
              </label>
              <label className="field">
                SIRET
                <input inputMode="numeric" maxLength={17} value={draft.siret ?? ''} onChange={(e) => setDraft({ ...draft, siret: e.target.value })} />
              </label>
            </div>
            <div className="field-row">
              <label className="field">
                Forme
                <select value={draft.form} onChange={(e) => setDraft({ ...draft, form: e.target.value as Structure['form'] })}>
                  <option value="micro">Micro-entreprise</option>
                  <option value="autre">Autre · non gérée en V1</option>
                </select>
              </label>
              <label className="field">
                Activité
                <select value={draft.activity} onChange={(e) => setDraft({ ...draft, activity: e.target.value as Structure['activity'] })}>
                  <option value="vente">Vente de marchandises</option>
                  <option value="services">Prestations de services</option>
                </select>
              </label>
              <label className="field">
                TVA
                <select value={draft.vat} onChange={(e) => setDraft({ ...draft, vat: e.target.value as Structure['vat'] })}>
                  <option value="franchise">Franchise</option>
                  <option value="assujettie">Assujettie</option>
                </select>
              </label>
              <label className="field">
                Déclarations
                <select value={draft.rhythm} onChange={(e) => setDraft({ ...draft, rhythm: e.target.value as Structure['rhythm'] })}>
                  <option value="mensuel">Mensuelles</option>
                  <option value="trimestriel">Trimestrielles</option>
                </select>
              </label>
            </div>
            <label className="toggle-line">
              <input type="checkbox" checked={draft.liberatory} onChange={(e) => setDraft({ ...draft, liberatory: e.target.checked })} /> Versement libératoire
            </label>
            <div className="demo-actions">
              <button type="button" className="chip primary" onClick={() => void save()}>
                Enregistrer
              </button>
              <button type="button" className="chip" onClick={() => (setDraft(s), setEditing(false))}>
                Annuler
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="chip small" onClick={() => (setDraft(s), setEditing(true))}>
            Modifier la structure
          </button>
        ))}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
