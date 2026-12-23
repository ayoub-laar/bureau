import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { useBureau } from '../store.ts';
import { useCreation } from './Creation.tsx';

type State = {
  version: string | null;
  installee: boolean;
  prenom: string | null;
  claude: string | null;
  login: 'non' | 'en-cours';
  browser: 'pret' | 'absent' | 'installation' | 'echec';
  progress?: number;
};
const useDepart = create<{ state?: State }>(() => ({}));
async function load() {
  const r = await fetch('/api/depart').catch(() => null);
  if (r?.ok) useDepart.setState({ state: (await r.json()) as State });
}
const act = async (action: string) => {
  await fetch('/api/depart', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) }).catch(() => undefined);
  await load();
};
/** Le prénom que l'équipe utilise. Le même dans toutes les companies. */
export async function saveName(prenom: string) {
  const r = await fetch('/api/actionnaire', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prenom }) }).catch(() => null);
  if (r?.ok) useBureau.getState().setShareholderName(prenom.trim());
  return !!r?.ok;
}

function Step({ done, title, children }: { done: boolean; title: string; children: React.ReactNode }) {
  return (
    <li className={done ? 'done' : ''}>
      <span className="depart-mark" aria-hidden="true">
        {done ? '✓' : ''}
      </span>
      <div>
        <strong>{title}</strong>
        {children}
      </div>
    </li>
  );
}

/**
 * Premier lancement de l'app installée : un prénom, l'abonnement Claude, le navigateur de l'équipe.
 * Aucun identifiant ne se saisit ici : la connexion se fait sur la page d'Anthropic.
 */
export function Depart() {
  const s = useDepart((x) => x.state);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [closed, setClosed] = useState(false);
  const wanted = useRef(false);
  const missing = !!s?.installee && (!s.prenom || !!s.claude);
  if (missing) wanted.current = true;
  const show = wanted.current && !closed;
  useEffect(() => {
    void load();
  }, []);
  useEffect(() => {
    if (!show) return;
    const t = setInterval(() => void load(), 2000);
    return () => clearInterval(t);
  }, [show]);
  // Le navigateur de l'équipe se télécharge pendant que la personne se connecte.
  const absent = show && s?.browser === 'absent';
  useEffect(() => {
    if (absent) void act('navigateur');
  }, [absent]);
  if (!show || !s) return null;
  const ready = !!s.prenom && !s.claude;
  return (
    <div className="depart" role="dialog" aria-modal="true" aria-label="Bienvenue dans Bureau">
      <div className="depart-sheet">
        <h2>Bienvenue dans Bureau</h2>
        <p>Une équipe d’agents IA qui travaille pour toi. Trois choses à préparer, une seule fois.</p>
        <ol>
          <Step done={!!s.prenom} title={s.prenom ? `Ton prénom : ${s.prenom}` : 'Ton prénom'}>
            {!s.prenom && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setError((await saveName(name)) ? '' : 'Prénom refusé : des lettres seulement, 24 au plus.');
                  void load();
                }}
              >
                <input autoFocus value={name} maxLength={24} onChange={(e) => setName(e.target.value)} placeholder="Prénom" aria-label="Prénom" />
                <button className="chip primary" disabled={!name.trim()}>
                  Continuer
                </button>
                {error && <p role="alert">{error}</p>}
              </form>
            )}
          </Step>
          <Step done={!s.claude} title={s.claude ? 'Ton abonnement Claude' : 'Abonnement Claude connecté'}>
            {s.claude && (
              <>
                <p>{s.login === 'en-cours' ? 'Termine la connexion dans ton navigateur. Bureau s’en rend compte tout seul.' : 'La page de Claude s’ouvre dans ton navigateur. Bureau ne voit jamais ton mot de passe.'}</p>
                <div className="request-actions">
                  {s.login === 'en-cours' ? (
                    <button type="button" className="chip" onClick={() => void act('annuler')}>
                      La page ne s’est pas ouverte ? Recommencer
                    </button>
                  ) : (
                    <button type="button" className="chip primary" onClick={() => void act('claude')}>
                      Se connecter à Claude
                    </button>
                  )}
                </div>
              </>
            )}
          </Step>
          <Step done={s.browser === 'pret'} title="Le navigateur de l’équipe">
            {s.browser === 'installation' && (
              <p>
                {s.progress && s.progress < 100 ? `Téléchargement : ${s.progress} %.` : 'Installation en cours.'} Tu peux continuer sans attendre.
              </p>
            )}
            {s.browser === 'echec' && (
              <>
                <p>Téléchargement interrompu. Vérifie ta connexion à internet.</p>
                <button type="button" className="chip" onClick={() => void act('navigateur')}>
                  Réessayer
                </button>
              </>
            )}
          </Step>
        </ol>
        <div className="request-actions">
          <button
            type="button"
            className="chip primary"
            disabled={!ready}
            onClick={() => {
              setClosed(true);
              useCreation.setState({ open: true });
            }}
          >
            Créer ma company
          </button>
          <button type="button" className="chip" onClick={() => setClosed(true)}>
            Visiter d’abord la démo
          </button>
        </div>
      </div>
    </div>
  );
}

type Maj = { version: string | null; prete: string | null; precedente: string | null };
/** Version en place, mise à jour prête, et retour en arrière. */
export function VersionSection() {
  const [maj, setMaj] = useState<Maj | null>(null);
  const [asked, setAsked] = useState('');
  useEffect(() => {
    const read = () =>
      void fetch('/api/maj')
        .then((r) => (r.ok ? r.json() : null))
        .then((d: Maj | null) => setMaj(d))
        .catch(() => undefined);
    read();
    const t = setInterval(read, 5000);
    return () => clearInterval(t);
  }, []);
  if (!maj?.version) return null;
  const ask = async (demande: 'installer' | 'revenir') => {
    const r = await fetch('/api/maj', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ demande }) }).catch(() => null);
    setAsked(r?.ok ? 'Bureau redémarre dans quelques secondes. Tes companies ne bougent pas.' : 'Demande impossible pour le moment.');
  };
  return (
    <section>
      <h3>Version {maj.version}</h3>
      {maj.prete ? (
        <>
          <p className="hint">La version {maj.prete} est prête. Elle s’installe toute seule dès que les bureaux sont fermés, après une copie de tes données.</p>
          <button type="button" className="chip" onClick={() => void ask('installer')}>
            Installer maintenant
          </button>
        </>
      ) : (
        <p className="hint">Les mises à jour arrivent toutes seules.</p>
      )}
      {maj.precedente && (
        <p className="hint">
          Un souci depuis la dernière mise à jour ?{' '}
          <button type="button" className="chip small" onClick={() => void ask('revenir')}>
            Revenir à la version {maj.precedente}
          </button>
        </p>
      )}
      {asked && <p className="hint">{asked}</p>}
    </section>
  );
}
