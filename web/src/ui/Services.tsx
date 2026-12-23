import { useEffect, useState } from 'react';
import { serviceOf, type EventOf } from '@bureau/shared';
import { companyQuery, useJournal } from '../journal/store.ts';
import { refreshEngine, send } from './Engine.tsx';
import { SensorLine, type SensorCard } from './Results.tsx';

export type ToolCard = { name: string; description: string; class: 'lecture' | 'ecriture' | 'destructif'; level: Level; approved: boolean };
type Level = 'auto' | 'validation' | 'toujours' | 'coupe';
export type ServiceCard = {
  id: string;
  name: string;
  description: string;
  auth: 'aucune' | 'oauth' | 'cle' | 'app';
  tested: string | null;
  conditions: { text: string; source: string; date: string } | null;
  keyHelp: string | null;
  link: string | null;
  fields: { name: string; label: string }[] | null;
  steps: string[] | null;
  photos: boolean;
  /** La seule ressource atteinte, par exemple la boutique. */
  resource: string | null;
  /** Le relevé automatique des ventes, si ce service en a un. */
  sensor: SensorCard | null;
  custom: boolean;
  state: 'connecte' | 'non-connecte' | 'a-reconnecter';
  tools: ToolCard[];
};
export type WebCard = { id: string; name: string; description: string; state: 'verification' | 'disponible' | 'indisponible'; detail?: string };

const STATE = { connecte: 'Connecté', 'non-connecte': 'Non connecté', 'a-reconnecter': 'À reconnecter' } as const;
const WEB_STATE = { verification: 'Vérification…', disponible: 'Disponible', indisponible: 'Indisponible' } as const;
const CLASS = { lecture: 'Lecture', ecriture: 'Écriture', destructif: 'Destructif' } as const;
const LEVEL: Record<Level, string> = { auto: 'Automatique', validation: 'Avec ton accord', toujours: 'Toujours ton accord', coupe: 'Coupé' };

/**
 * Brancher un service. L'OAuth ouvre la page d'autorisation du service dans un nouvel onglet ;
 * une clé part dans le corps de la requête, droit au coffre, jamais dans une commande du moteur.
 */
export async function connectService(req: { service?: string; url?: string; name?: string; key?: string; fields?: Record<string, string>; retour?: string }): Promise<string | null> {
  const r = await fetch('/api/services' + companyQuery(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(req),
  }).catch(() => null);
  if (!r?.ok) return ((await r?.json().catch(() => null)) as { error?: string } | null)?.error ?? 'Connexion impossible.';
  const out = (await r.json()) as { authorize?: string; ok?: boolean };
  if (out.authorize) {
    window.open(out.authorize, '_blank', 'noopener');
    // Le retour arrive par l'onglet du service : l'état se met à jour dans le panneau.
    for (let i = 1; i <= 60; i++) setTimeout(() => void refreshEngine(), i * 3000);
    return 'Termine la connexion dans l’onglet du service. Bureau se met à jour tout seul.';
  }
  await refreshEngine();
  return null;
}

/** API officielle : l'app privée de la boutique. Les identifiants vont droit au coffre et ne se réaffichent jamais. */
function ConnectApp({ card }: { card: ServiceCard }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [back, setBack] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);
  const fields = card.fields ?? [];
  const redirect = location.origin + '/api/connexions/retour';
  return (
    <div className="service-app">
      <ol className="hint">
        {card.steps?.map((s) => <li key={s}>{s}</li>)}
      </ol>
      <p className="hint">
        Adresse de retour : <code>{redirect}</code>{' '}
        <button type="button" className="chip small" onClick={() => void navigator.clipboard.writeText(redirect)}>
          Copier
        </button>
        {card.link && (
          <>
            {' '}
            <a className="chip small" href={card.link} target="_blank" rel="noreferrer">
              Ouvrir le Partner Center
            </a>
          </>
        )}
      </p>
      <form
        className="service-advanced"
        onSubmit={async (e) => {
          e.preventDefault();
          const error = await connectService({ service: card.id, fields: values });
          setNote(error);
          setWaiting(!!error?.startsWith('Termine'));
          setValues({});
        }}
      >
        {fields.map((f) => (
          <input
            key={f.name}
            type="password"
            autoComplete="off"
            value={values[f.name] ?? ''}
            onChange={(e) => setValues({ ...values, [f.name]: e.target.value })}
            placeholder={f.label}
            aria-label={f.label}
          />
        ))}
        <button className="chip small primary" disabled={fields.some((f) => !values[f.name]?.trim())}>
          {card.state === 'a-reconnecter' ? 'Reconnecter' : 'Connecter'}
        </button>
      </form>
      {waiting && (
        <form
          className="site-row"
          onSubmit={async (e) => {
            e.preventDefault();
            setNote((await connectService({ service: card.id, retour: back.trim() })) ?? 'Boutique connectée.');
            setBack('');
          }}
        >
          <input
            type="password"
            autoComplete="off"
            value={back}
            onChange={(e) => setBack(e.target.value)}
            placeholder="Page de retour introuvable ? Colle son adresse ici"
            aria-label="Adresse de retour obtenue"
          />
          <button className="chip small" disabled={!back.includes('code=')}>
            Terminer
          </button>
        </form>
      )}
      {note && <p className="hint">{note}</p>}
    </div>
  );
}

/** Photos de produits : l'équipe voit leur nom et propose de les envoyer à la boutique. */
function PhotoDrop() {
  const [photos, setPhotos] = useState<string[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const load = () =>
    fetch('/api/photos' + companyQuery())
      .then((r) => (r.ok ? r.json() : { photos: [] }))
      .then((d: { photos: string[] }) => setPhotos(d.photos))
      .catch(() => undefined);
  useEffect(() => void load(), []);
  return (
    <div>
      <label className="hint">
        Photos des produits ({photos.length}) : un nom clair aide l’équipe, par exemple « lanterne-doree-face ».{' '}
        <input
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          onChange={async (e) => {
            const input = e.currentTarget;
            const refused: string[] = [];
            for (const f of input.files ?? []) {
              const r = await fetch('/api/photos' + companyQuery() + '&name=' + encodeURIComponent(f.name), { method: 'POST', headers: { 'Content-Type': f.type }, body: f }).catch(() => null);
              if (!r?.ok) refused.push(f.name);
            }
            input.value = '';
            setNote(refused.length ? 'Refusées : ' + refused.join(', ') + '. JPG, PNG ou WEBP, 10 Mo au plus.' : null);
            void load();
          }}
        />
      </label>
      {note && <p className="hint">{note}</p>}
    </div>
  );
}

function Connect({ card }: { card: ServiceCard }) {
  const [key, setKey] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (req: Parameters<typeof connectService>[0]) => {
    setBusy(true);
    setNote(await connectService(req));
    setBusy(false);
    setKey('');
  };
  return (
    <>
      {card.auth === 'cle' ? (
        <form
          className="site-row"
          onSubmit={(e) => {
            e.preventDefault();
            if (key.trim()) void run({ service: card.id, key: key.trim() });
          }}
        >
          {/* Champ protégé : la clé n'est jamais réaffichée, ni écrite ailleurs que dans le coffre. */}
          <input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder="Colle la clé ici" aria-label={'Clé ' + card.name} />
          <button className="chip small primary" disabled={busy || !key.trim()}>
            Ajouter la clé
          </button>
        </form>
      ) : (
        <button className="chip small primary" disabled={busy} onClick={() => void run({ service: card.id })}>
          {card.state === 'a-reconnecter' ? 'Reconnecter' : 'Connecter'}
        </button>
      )}
      {card.keyHelp && card.state !== 'connecte' && <p className="hint">{card.keyHelp}</p>}
      {note && <p className="hint">{note}</p>}
    </>
  );
}

function Tools({ card }: { card: ServiceCard }) {
  const waiting = card.tools.filter((t) => !t.approved);
  return (
    <details open={waiting.length > 0}>
      <summary>
        {card.tools.length} outil{card.tools.length > 1 ? 's' : ''}
        {waiting.length ? ` · ${waiting.length} à valider` : ''}
      </summary>
      {card.tools.map((t) => (
        <label key={t.name} className="site-row" title={t.description}>
          <span>
            {t.name} <span className={'tool-class ' + t.class}>{CLASS[t.class]}</span>
            {!t.approved && <span className="tool-new"> · coupé, à valider</span>}
          </span>
          <select
            value={t.level}
            onChange={(e) => void send({ type: 'tool', service: card.id, tool: t.name, level: e.target.value as Level })}
            aria-label={'Niveau de ' + t.name}
          >
            {(Object.keys(LEVEL) as Level[])
              .filter((l) => !(t.class === 'destructif' && l === 'auto'))
              .map((l) => (
                <option key={l} value={l}>
                  {LEVEL[l]}
                </option>
              ))}
          </select>
        </label>
      ))}
      {waiting.length > 0 && (
        <button className="chip small primary" onClick={() => void send({ type: 'tool', service: card.id, tool: '*', approve: true })}>
          Activer les outils avec ces niveaux
        </button>
      )}
    </details>
  );
}

/**
 * Les services de la company : un catalogue avec un bouton « Connecter ». Le mot MCP et les
 * adresses n'apparaissent que dans le mode avancé.
 */
export function ServicesSection({ web, catalog }: { web: WebCard[]; catalog: ServiceCard[] }) {
  const paused = useJournal((s) => !!s.state?.paused);
  const [url, setUrl] = useState('');
  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const [note, setNote] = useState<string | null>(null);
  return (
    <section id="services">
      <h3>Services</h3>
      {web.map((v) => (
        <div key={v.id} className="service">
          <strong>{v.name}</strong> · <span className={'service-' + v.state}>{WEB_STATE[v.state]}</span>
          <br />
          <span className="hint">{v.detail ?? v.description}</span>
        </div>
      ))}
      {catalog.map((c) => (
        <div key={c.id} className="service">
          <strong>{c.name}</strong> ·{' '}
          <span className={'service-' + (c.state === 'connecte' ? 'disponible' : c.state === 'a-reconnecter' ? 'indisponible' : 'verification')}>
            {STATE[c.state]}
          </span>
          {!c.tested && !c.custom && <span className="hint"> · pas encore essayé avec Bureau</span>}
          {c.resource && <span className="hint"> · {c.resource}</span>}
          <br />
          <span className="hint">{c.description}</span>
          {c.conditions && (
            <details>
              <summary>Conditions de {c.name}</summary>
              <p className="hint">
                {c.conditions.text}{' '}
                <a href={c.conditions.source} target="_blank" rel="noreferrer">
                  Source
                </a>
                , lue le {new Date(c.conditions.date).toLocaleDateString('fr-FR')}.
              </p>
            </details>
          )}
          <div className="service-actions">
            {c.state !== 'connecte' && (c.auth === 'app' ? <ConnectApp card={c} /> : <Connect card={c} />)}
            {c.state !== 'non-connecte' && (
              <button className="chip small" onClick={() => void send({ type: 'disconnect', service: c.id })}>
                Débrancher
              </button>
            )}
          </div>
          <SensorLine card={c} paused={paused} />
          {c.photos && c.state === 'connecte' && <PhotoDrop />}
          {c.tools.length > 0 && <Tools card={c} />}
        </div>
      ))}
      <details>
        <summary>Ajouter un serveur MCP par son adresse (avancé)</summary>
        <form
          className="service-advanced"
          onSubmit={async (e) => {
            e.preventDefault();
            setNote(await connectService({ url: url.trim(), name: name.trim() || undefined, key: key.trim() || undefined }));
            setKey('');
          }}
        >
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…/mcp" aria-label="Adresse du serveur MCP" />
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nom affiché" aria-label="Nom du service" />
          <input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder="Clé (facultative)" aria-label="Clé du serveur" />
          <button className="chip small" disabled={!/^https:\/\//.test(url.trim())}>
            Brancher
          </button>
        </form>
        <p className="hint">Les outils arrivent classés et coupés : tu les actives après avoir vérifié leur niveau.</p>
        {note && <p className="hint">{note}</p>}
      </details>
    </section>
  );
}

/** Un employé demande un service : Ayoub le connecte en un clic, ou refuse. */
export function ServiceRequest({ event }: { event: EventOf<'approval.requested'> }) {
  const [note, setNote] = useState<string | null>(null);
  const live = useJournal((s) => s.mode === 'live');
  if (!live) return null;
  return (
    <div className="request-actions real-reply">
      <button
        className="chip small primary"
        onClick={async () =>
          setNote(
            serviceOf(event.payload.service ?? '')?.auth === 'app' || serviceOf(event.payload.service ?? '')?.auth === 'cle'
              ? 'Ouvre Moteur → Services : les étapes et les champs protégés y sont.'
              : await connectService({ service: event.payload.service }),
          )
        }
      >
        Connecter
      </button>
      <button className="chip small" onClick={() => void send({ type: 'reply', requestId: event.payload.requestId, text: 'refuse' })}>
        Refuser
      </button>
      {note && <p className="hint">{note}</p>}
    </div>
  );
}
