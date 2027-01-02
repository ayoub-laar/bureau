import { useEffect, useRef, useState } from 'react';
import { EFFORT_NAMES, hasSecret, HOLDER_FIELDS, HOLDER_NAMES, MODEL_INFO, subscriptionNames, type Provider, type Command, type Effort, type EventOf, type Skill, type Staffing, type TeamMember } from '@bureau/shared';
import { MemberEditor } from './Creation.tsx';
import { ServiceRequest, ServicesSection, type ServiceCard, type WebCard } from './Services.tsx';
import { companyQuery, useJournal, useKind } from '../journal/store.ts';
import { useBureau } from '../store.ts';
import { create } from 'zustand';

type Info = {
  mac: boolean;
  quiet: [number, number];
  connection?: string;
  gptConnection?: string;
  providers: Provider[];
  ceiling: number;
  budget: { amount: number; until: number } | null;
  scheduled: boolean;
  efforts: Record<string, Effort>;
  rules: { id: string; agent: string; site: string; perDay: number }[];
  services?: WebCard[];
  catalog?: ServiceCard[];
  sites?: Record<string, SiteMode>;
  browser?: { open: boolean; url: string | null; user: string | null } | null;
};
type SiteMode = 'auto' | 'assiste' | 'interdit';
const SITE_MODE: Record<SiteMode, string> = { auto: 'Automatique', assiste: 'Assisté', interdit: 'Interdit' };

export const useEngine = create<{ info?: Info; error?: string; panel?: string; to?: string }>(() => ({}));
export async function refreshEngine() {
  return refresh();
}
async function refresh() {
  const r = await fetch('/api/engine' + companyQuery());
  useEngine.setState({ info: r.ok ? await r.json() : undefined });
}
const SECRET = 'Un mot de passe, un code ou une clé a été repéré : rien n’est parti. Une clé se colle dans la carte du service, un mot de passe se saisit en prenant la main sur le navigateur.';
/** Le message bloqué mène au bon endroit : les champs protégés des services. */
function SecretHelp({ error }: { error?: string }) {
  if (error !== SECRET) return null;
  return (
    <button className="chip small primary" onClick={openServices}>
      Ouvrir les services
    </button>
  );
}
export async function send(command: Command) {
  const session = useJournal.getState();
  const fail = (error: string) => {
    useEngine.setState({ error });
    return false;
  };
  if (session.company?.kind !== 'reelle' || session.companyId !== session.company.id || session.mode !== 'live' || session.status !== 'online')
    return fail('Commande disponible en direct uniquement.');
  if (hasSecret(command)) return fail(SECRET);
  try {
    const r = await fetch('/api/engine' + companyQuery(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(command),
    });
    if (!r.ok) return fail('Commande refusée. Vérifie le direct, les limites et les champs.');
    useEngine.setState({ info: await r.json(), error: undefined });
    return true;
  } catch {
    return fail('Moteur hors ligne. Vérifie le journal avant de réessayer.');
  }
}
/** Le panneau Moteur, à la hauteur des services. */
export function openServices() {
  useEngine.setState({ panel: 'pilotage', error: undefined });
  setTimeout(() => document.getElementById('services')?.scrollIntoView({ block: 'start' }), 80);
}
export function openAgent(to: string) {
  useEngine.setState({ to, panel: 'message' });
}
/** Fiche d'un employé, modifiée par Ayoub lui-même. */
export function openFiche(to: string) {
  useEngine.setState({ to, panel: 'fiche' });
}
function Fiche() {
  const to = useEngine((s) => s.to);
  const current = useJournal((s) => (to ? s.state?.members[to] : undefined));
  const [draft, setDraft] = useState<TeamMember | undefined>(current);
  const [busy, setBusy] = useState(false);
  if (!current || !draft) return <p>Employé introuvable.</p>;
  const changed = JSON.stringify(draft) !== JSON.stringify(current);
  return (
    <section className="creation">
      <h3>Fiche de {current.name}</h3>
      <p className="hint">Elle s’applique dès son prochain tour. Le changement reste dans le journal.</p>
      <MemberEditor member={draft} onChange={(c) => setDraft({ ...draft, ...c })} />
      <div className="demo-actions">
        <button
          className="chip primary"
          disabled={!changed || busy || !draft.name.trim() || !draft.role.trim()}
          onClick={async () => {
            setBusy(true);
            if (await send({ type: 'member', member: draft })) close();
            setBusy(false);
          }}
        >
          Enregistrer la fiche
        </button>
      </div>
    </section>
  );
}
function close() {
  useEngine.setState({ panel: undefined, error: undefined, to: undefined });
}

export function EngineBar() {
  const kind = useKind();
  const live = useJournal((s) => s.mode === 'live');
  const state = useJournal((s) => s.state);
  if (kind === 'demo') return null;
  if (kind === 'archive')
    return (
      <div className="engine-bar">
        <button className="chip" onClick={() => useEngine.setState({ panel: 'pilotage' })} title="Journal archivé : relecture sans aucun tour de modèle.">
          Archive
        </button>
      </div>
    );
  const open = state?.day === 'ouvert' || !!state?.foundation;
  return (
    <div className="engine-bar">
      <button className="chip" onClick={() => useEngine.setState({ panel: 'pilotage' })}>
        Moteur
      </button>
      {open && live && (
        <>
          {!state?.foundation && <button className="chip primary" onClick={() => useEngine.setState({ panel: 'message', to: undefined })}>
            {state?.crisis ? 'Parler' : 'Actionnaire'}
          </button>}
          <button className="chip" onClick={() => void send({ type: state?.paused ? 'resume' : 'pause' })}>
            {state?.paused ? 'Reprendre' : 'Pause'}
          </button>
          <button className="chip danger" title="Arrêt d’urgence" onClick={() => void send({ type: 'stop' })}>
            ■ Arrêt
          </button>
        </>
      )}
    </div>
  );
}

function Message() {
  const crisis = useJournal((s) => !!s.state?.crisis);
  const to = useEngine((s) => s.to);
  const cast = useBureau((s) => s.cast);
  const [text, setText] = useState('');
  const [who, setWho] = useState(to ?? '');
  const [busy, setBusy] = useState(false);
  async function submit(mode: 'crise' | 'parler' | 'a' | 'tous') {
    setBusy(true);
    const ok = await send({ type: 'say', text, mode, to: who || undefined });
    setBusy(false);
    if (ok) {
      setText('');
      close();
    }
  }
  return (
    <section>
      <h3>{crisis ? 'Parler en réunion de crise' : 'Ton message'}</h3>
      <select value={who} aria-label="Destinataire" onChange={(e) => setWho(e.target.value)}>
        <option value="">{crisis ? 'Nora ou la personne nommée' : 'Toute l’équipe'}</option>
        {cast
          .filter((m) => m.model)
          .map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} · {m.role}
            </option>
          ))}
      </select>
      <textarea autoFocus aria-label="Ton message" rows={4} maxLength={800} value={text} onChange={(e) => setText(e.target.value)} />
      <p className="hint">Visible de tous dans « Dit ». Garde tes identifiants hors de la conversation.</p>
      <div className="demo-actions">
        <button
          className="chip primary"
          disabled={!text.trim() || busy}
          onClick={() => void submit(crisis ? 'parler' : who ? 'a' : 'tous')}
        >
          {crisis ? 'Parler' : who ? 'Envoyer' : 'Dire à tous'}
        </button>
        {!crisis && !who && (
          <button className="chip danger" disabled={!text.trim() || busy} onClick={() => void submit('crise')}>
            Convoquer une réunion de crise
          </button>
        )}
      </div>
    </section>
  );
}

function Methods({ skill, live }: { skill: Skill; live: boolean }) {
  const [content, set] = useState(skill.content);
  const versions = useJournal((s) => s.events).filter((e) => e.type === 'skill.updated' && e.payload.skill.id === skill.id);
  return (
    <details>
      <summary>
        {skill.title} · {skill.members.length} employés
      </summary>
      <p>{skill.description}</p>
      <textarea aria-label={skill.title} rows={4} value={content} maxLength={1200} onChange={(e) => set(e.target.value)} disabled={!live} />
      {live && (
        <>
          <button
            className="chip"
            disabled={!content.trim() || content === skill.content}
            onClick={() => void send({ type: 'method', skill: { ...skill, content }, removed: false })}
          >
            Corriger pour l’équipe
          </button>
          <button className="chip" onClick={() => void send({ type: 'method', skill, removed: true })}>
            Retirer
          </button>
          {versions
            .slice(0, -1)
            .reverse()
            .map(
              (e) =>
                e.type === 'skill.updated' && (
                  <button key={e.id} className="chip" onClick={() => set(e.payload.skill.content)}>
                    Relire la version du {new Date(e.at).toLocaleString('fr-FR')}
                  </button>
                ),
            )}
        </>
      )}
    </details>
  );
}
type Trial = {
  objective: string;
  agents: string[];
  summary?: string;
  questions?: string[];
  tours: number;
  input: number;
  output: number;
  before: { session: number; week: number; sessionResetsAt: string | null; weekResetsAt: string | null } | null;
  after: Trial['before'];
  decisions: { text: string; owner: string; due: string; success: string }[];
};
function Comparison() {
  const [results, setResults] = useState<{ solo: Trial; meeting: Trial } | null>(null);
  const cast = useBureau((s) => s.cast);
  useEffect(() => {
    void fetch('/api/comparison')
      .then((r) => (r.ok ? r.json() : null))
      .then(setResults)
      .catch(() => setResults(null));
  }, []);
  if (!results) return null;
  return (
    <section>
      <h3>Comparaison sur le même objectif</h3>
      <p>{results.solo.objective}</p>
      {[results.solo, results.meeting].map((r, i) => {
        const delta = (key: 'session' | 'week') => {
          if (!r.before || !r.after) return 'inconnue';
          const reset = key === 'session' ? 'sessionResetsAt' : 'weekResetsAt';
          const a = r.before[reset],
            b = r.after[reset];
          if (r.before[key] > 0 && (!a || !b || Date.parse(a) !== Date.parse(b))) return 'fenêtres différentes';
          const points = r.after[key] - r.before[key];
          if (points <= 0) return 'non mesurable';
          return '+' + points.toLocaleString('fr-FR', { maximumFractionDigits: 2 }) + ' pt';
        };
        return (
          <details key={i}>
            <summary>
              {i ? 'Réunion à cinq' : 'Nora seule'} · {r.tours} {r.tours === 1 ? 'tour' : 'tours'} ·{' '}
              {(r.input + r.output).toLocaleString('fr-FR')} tokens
            </summary>
            <p>
              Variation sur 5 h · {delta('session')}
              <br />
              Sur la semaine · {delta('week')}
            </p>
            {r.summary && <p>{r.summary}</p>}
            {r.questions?.map((q, k) => (
              <p key={k}>
                <strong>Question pour toi</strong> · {q}
              </p>
            ))}
            {r.decisions.map((d, k) => (
              <p key={k}>
                <strong>
                  {cast.find((m) => m.id === d.owner)?.name} · {d.due}
                </strong>
                <br />
                {d.text}
                <br />
                {d.success}
              </p>
            ))}
          </details>
        );
      })}
      <p className="hint">Les jauges sont arrondies et peuvent avoir du retard. Elles incluent aussi les autres usages de l’abonnement.</p>
    </section>
  );
}
function Pilot() {
  const info = useEngine((s) => s.info);
  const state = useJournal((s) => s.state);
  let live = useJournal((s) => s.mode === 'live');
  const cast = useBureau((s) => s.cast);
  const events = useJournal((s) => s.events);
  const [mode, setMode] = useState<'auto' | 'solo' | 'meeting'>('meeting');
  const [objective, setObjective] = useState(
    state?.goal?.title ?? '',
  );
  const [ceiling, setCeiling] = useState(info?.ceiling ?? 0);
  useEffect(() => {
    if (info) setCeiling(info.ceiling);
  }, [info?.ceiling]);
  const [busy, setBusy] = useState(false);
  const kind = useKind();
  const name = useJournal((s) => s.state?.foundation ? 'En fondation' : s.company?.name);
  const subtitle = useJournal((s) => s.company?.subtitle);
  if (!state || !info) return <p>Connexion au moteur…</p>;
  const subscriptions = subscriptionNames(info.providers);
  if (kind === 'archive' || state.foundation) live = false;
  const usages = events.filter((e) => e.type === 'usage.recorded').filter((e) => e.seq <= state.seq);
  const meetings = events.filter((e) => e.type === 'meeting.started').filter((e) => e.seq <= state.seq);
  function totals(list: EventOf<'usage.recorded'>[]) {
    const tokens = list.reduce((n, e) => n + e.payload.input + e.payload.output, 0);
    return tokens.toLocaleString('fr-FR') + ' tokens · ' + list.length + ' tours';
  }
  return (
    <>
      <p className="hint">
        {kind === 'archive'
          ? `Archive · ${name} · ${subtitle ?? 'lecture seule'} · aucun tour de modèle`
          : `${subscriptions} sur abonnement · ${name} · Brouillons internes uniquement`}
      </p>
      <button
        className="chip"
        onClick={() => {
          close();
          useBureau.getState().readBoard('goal');
        }}
      >
        Voir les résultats
      </button>
      {info.connection && <p role="alert">{info.connection}</p>}
      {info.gptConnection && <p role="alert">{info.gptConnection}</p>}
      {live && state.day !== 'ouvert' && (
        <section>
          <h3>Objectif de la journée</h3>
          <textarea aria-label="Objectif" rows={3} value={objective} maxLength={800} onChange={(e) => setObjective(e.target.value)} />
          <select aria-label="Organisation" value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
            <option value="meeting">Réunion d’équipe</option>
            <option value="solo">Direction seule</option>
            <option value="auto">La direction décide · journées automatiques</option>
          </select>
          <p className="hint">
            {mode === 'auto'
              ? 'Chaque jour de 9 h à 17 h, heure de Paris. Arrêt désactive la programmation.'
              : 'Une session avec les tâches décidées, sans redémarrage le lendemain.'}
          </p>
          <button
            className="chip primary"
            disabled={busy || !!info.connection || !!info.gptConnection || !objective.trim()}
            onClick={async () => {
              setBusy(true);
              if (await send({ type: 'start', mode, objective })) close();
              setBusy(false);
            }}
          >
            Démarrer avec {info.providers.length > 1 ? 'mes quotas' : 'mon quota'} {subscriptions}
          </button>
        </section>
      )}
      {live && state.day === 'ouvert' && (
        <section>
          <h3>Journée {info.scheduled ? 'automatique' : 'en cours'}</h3>
          <p>{state.goal?.title}</p>
          <button className="chip" onClick={() => void send({ type: 'priorities' })}>
            Revoir les priorités
          </button>
          <button className="chip" onClick={() => void send({ type: 'close' })}>
            Bilan et fermeture
          </button>
        </section>
      )}
      {live && (
        <section>
          <h3>Budget</h3>
          <label>
            Plafond absolu (€){' '}
            <input aria-label="Plafond absolu" type="number" min={0} value={ceiling} onChange={(e) => setCeiling(Number(e.target.value))} />
          </label>
          <button className="chip" disabled={info.ceiling === ceiling} onClick={() => void send({ type: 'ceiling', value: ceiling })}>
            Appliquer
          </button>
          <p className="hint">
            {info.budget
              ? 'Budget accepté de ' + info.budget.amount + ' € jusqu’au ' + new Date(info.budget.until).toLocaleDateString('fr-FR')
              : 'Aucun budget accepté.'}{' '}
            Aucune dépense externe possible à cette étape.
          </p>
          {info.rules.map((r) => (
            <p key={r.id}>
              {cast.find((c) => c.id === r.agent)?.name} · partage interne · {r.perDay}/jour{' '}
              <button className="chip" onClick={() => void send({ type: 'revoke', rule: r.id })}>
                Révoquer
              </button>
            </p>
          ))}
        </section>
      )}
      <section>
        <h3>Consommation et effort</h3>
        {cast
          .filter((m) => m.model)
          .map((m) => (
            <div key={m.id} className="agent-cost">
              <div>
                {m.name} · {m.model}
                <small>{totals(usages.filter((e) => e.agentId === m.id))}</small>
              </div>
              {live && (
                <select
                  aria-label={'Effort de ' + m.name}
                  value={info.efforts[m.id] ?? ''}
                  onChange={(e) => void send({ type: 'effort', agentId: m.id, value: e.target.value as Effort })}
                >
                  <option value="" disabled>
                    Selon la tâche
                  </option>
                  {Object.entries(EFFORT_NAMES).map(([v, n]) => (
                    <option key={v} value={v}>
                      {n}
                    </option>
                  ))}
                </select>
              )}
            </div>
          ))}
        {meetings.map((e) => (
          <p key={e.id}>
            {e.payload.title} · {new Date(e.at).toLocaleDateString('fr-FR')}
            <br />
            {totals(usages.filter((u) => u.meetingId === e.meetingId))}
          </p>
        ))}
        <details>
          <summary>Détail des tours</summary>
          {usages
            .slice()
            .reverse()
            .map((e) => (
              <p key={e.id}>
                {cast.find((m) => m.id === e.agentId)?.name} · {e.payload.model} · {EFFORT_NAMES[e.payload.effort]}{' '}
                {e.payload.interrupted ? '· interrompu' : ''}
                <br />
                {e.payload.input} en entrée · {e.payload.output} en sortie · contexte de {e.payload.context} caractères{' '}
                {e.payload.usd !== null ? '· équivalent API ' + e.payload.usd.toFixed(3) + ' $' : ''}
              </p>
            ))}
        </details>
      </section>
      {live && (
        <section>
          <h3>Alertes du Mac</h3>
          <p className="hint">{info.mac ? 'Mac relié, même fenêtre fermée.' : 'Mac non relié. Ouvre Bureau sur le Mac.'}</p>
          <button
            className="chip"
            disabled={!info.mac}
            onClick={() =>
              void fetch('/api/mac', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).then(refresh)
            }
          >
            Tester le son
          </button>
          {(['Silence à partir de', 'Reprise à'] as const).map((label, i) => (
            <label key={label}>
              {label}{' '}
              <select
                value={info.quiet[i]}
                onChange={(e) =>
                  void send({
                    type: 'quiet',
                    from: i === 0 ? Number(e.target.value) : info.quiet[0],
                    to: i === 1 ? Number(e.target.value) : info.quiet[1],
                  })
                }
              >
                {Array.from({ length: 24 }, (_, n) => (
                  <option key={n} value={n}>
                    {n} h
                  </option>
                ))}
              </select>
            </label>
          ))}
        </section>
      )}
      {live && kind === 'reelle' && <ServicesSection web={info.services ?? []} catalog={info.catalog ?? []} />}
      {live && info.browser !== undefined && info.browser !== null && <Sites sites={info.sites ?? {}} />}
      {state.skills.length > 0 && (
        <section>
          <h3>Nos façons de faire</h3>
          {state.skills.map((s) => (
            <Methods key={s.id + s.content} skill={s} live={live} />
          ))}
        </section>
      )}
      {kind === 'archive' && <Comparison />}
      <p className="hint">Changer de company laisse les moteurs en marche.</p>
    </>
  );
}

/**
 * TikTok interdit l'accès automatisé à ses sites. Le titulaire peut l'ouvrir quand même : c'est son
 * compte, donc son choix, et il est dit clairement.
 */
function OpenTikTok({ sites }: { sites: Record<string, SiteMode> }) {
  const [sure, setSure] = useState(false);
  const domains = ['tiktok.com', 'tiktokshop.com'];
  if (domains.every((d) => sites[d] === 'auto' || sites[d] === 'assiste')) return null;
  const open = async (mode: SiteMode) => {
    for (const domain of domains) if (!(await send({ type: 'site', domain, mode, risk: true }))) return;
  };
  return (
    <details>
      <summary>Ouvrir TikTok à l’équipe</summary>
      <p className="hint">
        L’équipe pourra mener l’inscription de la boutique et t’appeler pour le mot de passe, les codes et tes papiers. TikTok interdit l’accès automatisé et peut suspendre le compte. Les pages de
        commandes et de messages restent fermées, pour protéger les acheteurs.
      </p>
      <label className="hint">
        <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} /> Je suis titulaire du compte, ou j’ai son accord, et j’accepte ce risque.
      </label>
      <div className="request-actions">
        <button type="button" className="chip small primary" disabled={!sure} onClick={() => void open('auto')}>
          L’équipe fait tout ce qu’elle peut
        </button>
        <button type="button" className="chip small" disabled={!sure} onClick={() => void open('assiste')}>
          Elle prépare, je valide
        </button>
      </div>
    </details>
  );
}

/** Coordonnées du titulaire : au coffre, jamais réaffichées. Les plus sensibles sont masquées pour le modèle. */
function Holder() {
  const [filled, setFilled] = useState<string[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    void fetch('/api/titulaire' + companyQuery())
      .then((r) => (r.ok ? r.json() : { remplis: [] }))
      .then((d: { remplis: string[] }) => setFilled(d.remplis))
      .catch(() => undefined);
  }, []);
  const save = async (body: Record<string, string>) => {
    const r = await fetch('/api/titulaire' + companyQuery(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
    if (r?.ok) {
      setFilled(((await r.json()) as { remplis: string[] }).remplis);
      setValues({});
    }
    setNote(r?.ok ? 'Fiche enregistrée au coffre.' : 'Fiche refusée. Vérifie les champs.');
  };
  return (
    <details>
      <summary>
        Fiche du titulaire · {filled.length} champ{filled.length > 1 ? 's' : ''} sur {HOLDER_NAMES.length}
      </summary>
      <p className="hint">Pour que l’équipe remplisse les inscriptions à ta place. Tout va au coffre. Ton e-mail, ton téléphone, ton adresse, ta date de naissance et ton SIRET sont masqués pour l’IA et le journal. Laisse vide pour ne rien changer.</p>
      <form
        className="service-advanced"
        onSubmit={(e) => {
          e.preventDefault();
          void save(Object.fromEntries(Object.entries(values).filter(([, v]) => v.trim())));
        }}
      >
        {HOLDER_NAMES.map((f) => (
          <input
            key={f}
            autoComplete="off"
            maxLength={200}
            value={values[f] ?? ''}
            onChange={(e) => setValues({ ...values, [f]: e.target.value })}
            placeholder={HOLDER_FIELDS[f] + (filled.includes(f) ? ' · enregistré' : '')}
            aria-label={HOLDER_FIELDS[f]}
          />
        ))}
        <div className="request-actions">
          <button className="chip small primary" disabled={!Object.values(values).some((v) => v.trim())}>
            Enregistrer
          </button>
          {filled.length > 0 && (
            <button type="button" className="chip small" onClick={() => void save(Object.fromEntries(filled.map((f) => [f, ''])))}>
              Tout effacer
            </button>
          )}
        </div>
      </form>
      {note && <p className="hint">{note}</p>}
    </details>
  );
}
/**
 * Sites du navigateur piloté. Un site non listé se lit seulement, sans connexion. En Assisté,
 * l'employé prépare et c'est Ayoub qui clique sur ce qui engage (publier, payer, envoyer…).
 */
function Sites({ sites }: { sites: Record<string, SiteMode> }) {
  const [domain, setDomain] = useState('');
  const [mode, setMode] = useState<SiteMode>('assiste');
  const list = Object.entries(sites).sort(([a], [b]) => a.localeCompare(b));
  const clean = (d: string) => d.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');
  return (
    <section>
      <h3>Sites du navigateur</h3>
      <p className="hint">
        Un site absent de la liste se lit seulement, sans connexion. En Assisté, l’équipe prépare et c’est toi qui publies, paies ou envoies.
      </p>
      {list.map(([d, m]) => (
        <label key={d} className="site-row">
          <span>{d}</span>
          <select value={m} onChange={(e) => void send({ type: 'site', domain: d, mode: e.target.value as SiteMode })}>
            {(Object.keys(SITE_MODE) as SiteMode[]).map((k) => (
              <option key={k} value={k}>
                {SITE_MODE[k]}
              </option>
            ))}
          </select>
          <button type="button" className="chip small" onClick={() => void send({ type: 'site', domain: d, mode: null })}>
            Retirer
          </button>
        </label>
      ))}
      <form
        className="site-row"
        onSubmit={async (e) => {
          e.preventDefault();
          if (clean(domain) && (await send({ type: 'site', domain: clean(domain), mode }))) setDomain('');
        }}
      >
        <input value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="exemple.fr" aria-label="Site à ajouter" />
        <select value={mode} onChange={(e) => setMode(e.target.value as SiteMode)} aria-label="Mode du site">
          {(Object.keys(SITE_MODE) as SiteMode[]).map((k) => (
            <option key={k} value={k}>
              {SITE_MODE[k]}
            </option>
          ))}
        </select>
        <button className="chip small">Ajouter</button>
      </form>
      <OpenTikTok sites={sites} />
      <Holder />
    </section>
  );
}

export function EnginePanel() {
  const { panel, error } = useEngine();
  const kind = useKind();
  const real = kind !== 'demo';
  const companyId = useJournal((s) => s.companyId);
  const loaded = useJournal((s) => s.company?.id === s.companyId || (s.companyId === 'demo' && !!s.company?.demo));
  const live = useJournal((s) => s.mode === 'live') && kind === 'reelle';
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    useEngine.setState({ info: undefined, panel: undefined, error: undefined });
    if (!real || !loaded) return;
    void refresh();
    if (location.hash === '#demandes') useBureau.getState().setRequestsOpen(true);
    else if (kind === 'reelle' && !useJournal.getState().events.length) useEngine.setState({ panel: 'pilotage' });
  }, [real, kind, companyId, loaded]);
  useEffect(() => {
    if (panel) {
      ref.current?.showModal();
      void refresh();
    } else ref.current?.close();
  }, [panel]);
  if (!real) return null;
  return (
    <>
      {error && !panel && (
        <button className="engine-error chip" onClick={close}>
          {error} ×
        </button>
      )}
      <dialog
        ref={ref}
        onKeyDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
        className="settings-dialog engine-dialog"
        onCancel={close}
      >
        <div className="settings">
          <div className="settings-head">
            <h2>{panel === 'message' ? 'Actionnaire' : panel === 'fiche' ? 'Fiche employé' : kind === 'archive' ? 'Archive' : 'Moteur'}</h2>
            <button className="icon-btn" onClick={close} aria-label="Fermer">
              ×
            </button>
          </div>
          {error && (
            <p role="alert">
              {error} <SecretHelp error={error} />
            </p>
          )}
          {panel === 'message' && live ? <Message /> : panel === 'pilotage' ? <Pilot /> : panel === 'fiche' && live ? <Fiche /> : null}
        </div>
      </dialog>
    </>
  );
}

/** Demande d'équipe : la fiche proposée, puis accepter, modifier, demander une révision ou refuser. */
export function StaffingReply({ event, st, demo = false }: { event: EventOf<'approval.requested'>; st: Staffing; demo?: boolean }) {
  const current = useJournal((s) => (st.agentId ? s.state?.members[st.agentId] : undefined));
  const takeover = useJournal((s) => (st.takeover ? s.state?.members[st.takeover]?.name : undefined));
  const [mode, setMode] = useState<'view' | 'edit' | 'revise'>('view');
  const [draft, setDraft] = useState<TeamMember | undefined>(st.member as TeamMember | undefined);
  const [comment, setComment] = useState('');
  const reply = (text: string, extra: Partial<Extract<Command, { type: 'reply' }>> = {}) =>
    void send({ type: 'reply', requestId: event.payload.requestId, text, version: st.version, ...extra });
  const m = st.member;
  const e = st.estimate;
  return (
    <div className="staffing">
      {m && (
        <p>
          <strong>{m.name}</strong> · {m.role} · {MODEL_INFO[m.model].full}
          {current && current.model !== m.model && ` (aujourd’hui ${MODEL_INFO[current.model].label})`}
          <br />
          {m.mission}
        </p>
      )}
      {st.kind === 'depart' && <p>Ses tâches ouvertes iront à {takeover ?? 'la direction'}.</p>}
      <dl className="staffing-facts">
        <dt>Durée</dt>
        <dd>{st.duration.temporary ? `Mission temporaire${st.duration.until ? ' jusqu’au ' + new Date(st.duration.until).toLocaleDateString('fr-FR') : ''}` : 'Poste permanent'}</dd>
        <dt>Résultat attendu</dt>
        <dd>{st.expected}</dd>
        <dt>Mesure</dt>
        <dd>{st.measure}</dd>
        <dt>Premier bilan</dt>
        <dd>{new Date(st.review).toLocaleDateString('fr-FR')}</dd>
        {st.access.length > 0 && (
          <>
            <dt>Accès demandés</dt>
            <dd>{st.access.join(' · ')} · chacun sera validé à part</dd>
          </>
        )}
        <dt>Quotas</dt>
        <dd>
          {st.quota}
          {e &&
            ` · Estimation du serveur : ${e.tokensPerTurn.toLocaleString('fr-FR')} tokens par tour, ${e.turnsPerDay} tours par jour sur ${e.provider === 'gpt' ? 'ChatGPT' : 'Claude'} (${e.measured ? 'mesuré sur ce modèle' : 'hypothèse par défaut'})`}
        </dd>
        <dt>Dépense</dt>
        <dd>{st.spend} € · l’embauche n’autorise aucune dépense</dd>
      </dl>
      {mode === 'edit' && draft && (
        <div className="creation">
          <MemberEditor member={draft} onChange={(c) => setDraft({ ...draft, ...c })} />
        </div>
      )}
      {mode === 'revise' && (
        <textarea aria-label="Ce qui doit changer" rows={3} maxLength={800} value={comment} onChange={(x) => setComment(x.target.value)} placeholder="Ce qui doit changer" />
      )}
      <div className="request-actions real-reply">
        {mode === 'view' && (
          <>
            <button className="chip small primary" disabled={demo} onClick={() => reply('accepte')}>
              Accepter
            </button>
            {m && (
              <button className="chip small" disabled={demo} onClick={() => setMode('edit')}>
                Modifier
              </button>
            )}
            <button className="chip small" disabled={demo} onClick={() => setMode('revise')}>
              Demander une révision
            </button>
            <button className="chip small" disabled={demo} onClick={() => reply('refuse')}>
              Refuser
            </button>
            {demo && (
              <span className="demo-badge small" title="Démo · ta réponse vient du journal.">
                Démo
              </span>
            )}
          </>
        )}
        {mode === 'edit' && (
          <>
            <button className="chip small primary" disabled={!draft?.name.trim() || !draft?.role.trim()} onClick={() => reply('modifie', { member: draft })}>
              Confirmer cette version
            </button>
            <button className="chip small" onClick={() => setMode('view')}>
              Annuler
            </button>
          </>
        )}
        {mode === 'revise' && (
          <>
            <button className="chip small primary" disabled={!comment.trim()} onClick={() => reply('revise', { comment: comment.trim() })}>
              Renvoyer à la direction
            </button>
            <button className="chip small" onClick={() => setMode('view')}>
              Annuler
            </button>
          </>
        )}
      </div>
      <p className="hint">Version {st.version}. Ta réponse porte sur cette version précise.</p>
    </div>
  );
}

export function Reply({ event }: { event: EventOf<'approval.requested'> | EventOf<'help.requested'> }) {
  if (event.type === 'approval.requested' && event.payload.staffing) return <StaffingReply event={event} st={event.payload.staffing} />;
  if (event.type === 'approval.requested' && event.payload.service) return <ServiceRequest event={event} />;
  return <PlainReply event={event} />;
}
function PlainReply({ event }: { event: EventOf<'approval.requested'> | EventOf<'help.requested'> }) {
  const [text, set] = useState('');
  const [amount, adjust] = useState(event.type === 'approval.requested' ? event.payload.amount : undefined);
  const [perDay, limit] = useState(0);
  const submit = (text: string) =>
    void send({ type: 'reply', requestId: event.payload.requestId, text, amount, perDay: perDay || undefined });
  return (
    <div className="request-actions real-reply">
      {event.type === 'help.requested' ? (
        <>
          {event.payload.options.map((o) => (
            <button
              key={o.id}
              className={'chip small ' + (o.id === event.payload.recommended ? 'primary' : '')}
              onClick={() => submit(o.label)}
            >
              {o.label}
              {o.id === event.payload.recommended ? ' · recommandé' : ''}
            </button>
          ))}
          {!event.payload.options.some((o) => o.id === 'retry') && (
            <>
              <input
                aria-label="Réponse libre"
                placeholder="Réponse libre"
                maxLength={800}
                value={text}
                onChange={(e) => set(e.target.value)}
              />
              <button className="chip" disabled={!text.trim()} onClick={() => submit(text)}>
                Envoyer
              </button>
              <button className="chip" onClick={() => submit('À toi de décider')}>
                À toi de décider
              </button>
            </>
          )}
        </>
      ) : (
        <>
          {event.payload.budget && (
            <label>
              Montant (€) <input type="number" min={0} value={amount} onChange={(e) => adjust(Number(e.target.value))} />
            </label>
          )}
          {event.payload.action === 'publier-brouillon' && (
            <label>
              Règle par jour (0 pour une seule fois){' '}
              <input type="number" value={perDay} min={0} max={100} onChange={(e) => limit(Number(e.target.value))} />
            </label>
          )}
          <button className="chip primary" onClick={() => submit('accepte')}>
            Valider
          </button>
          <button className="chip" onClick={() => submit('refuse')}>
            Refuser
          </button>
        </>
      )}
    </div>
  );
}
