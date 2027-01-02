import { useEffect, useMemo, useRef, useState } from 'react';
import { create } from 'zustand';
import {
  hasSecret,
  fitModel,
  singleProvider,
  PROVIDER_NAMES,
  providerOf,
  type Provider,
  GUIDED_TYPES,
  GuidedSchema,
  pitchExample,
  type Guided,
  type GuidedType,
  MAX_MEMBERS,
  memberId,
  MODEL_INFO,
  PROJECT_TYPES,
  questions,
  ROLE_PRESETS,
  suggestTeam,
  teamTemplate,
  type Creation,
  type Hours,
  type ModelFamily,
  type Project,
  type Structure,
  type TeamMember,
} from '@bureau/shared';
import { switchCompany, useJournal } from '../journal/store.ts';
import { useBureau } from '../store.ts';

/** `pending` : company créée à l'instant, dont le journal n'est pas encore arrivé. */
export const useCreation = create<{ open: boolean; pending: string | null }>(() => ({ open: false, pending: null }));

/**
 * Pendant la création, la scène montre un terrain vide : les locaux de la company
 * précédente disparaissent, et ceux de la nouvelle ne se construisent qu'à son arrivée.
 */
export function useVacant() {
  const open = useCreation((s) => s.open);
  const pending = useCreation((s) => s.pending);
  const waiting = useJournal((s) => !!pending && s.companyId === pending && s.company?.id !== pending);
  return open || waiting;
}

const STEPS = ['Projet', 'Avancement', 'Identité', 'Objectif', 'Vision', 'Accès', 'Équipe'] as const;
const ACCENTS = ['#7c8cf8', '#3fb6a8', '#f2994a', '#d97757', '#e06c9f', '#8bc34a', '#f2c94c', '#56ccf2'];
const SKINS = ['#f3d2b5', '#e2b08c', '#c98e66', '#a8714b', '#7d5036', '#5a3a28'];
const HAIRS: TeamMember['hair']['style'][] = ['bob', 'curly', 'bun', 'cap', 'puffs', 'short', 'long'];
const HAIR_NAMES: Record<TeamMember['hair']['style'], string> = {
  bob: 'Carré',
  curly: 'Bouclés',
  bun: 'Chignon',
  cap: 'Casquette',
  puffs: 'Macarons',
  short: 'Courts',
  long: 'Longs',
};
const TOPS: TeamMember['top']['style'][] = ['blazer', 'hoodie', 'sweater', 'shirt', 'cardigan'];
const TOP_NAMES: Record<TeamMember['top']['style'], string> = {
  blazer: 'Veste',
  hoodie: 'Sweat à capuche',
  sweater: 'Pull',
  shirt: 'Chemise',
  cardigan: 'Gilet',
};
const ACCESSORIES: [TeamMember['accessory'], string][] = [
  [null, 'Aucun'],
  ['glasses', 'Lunettes'],
  ['headphones', 'Casque'],
  ['earrings', 'Boucles d’oreilles'],
  ['lanyard', 'Badge'],
];
const DAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const isoIn = (months: number) => {
  const d = new Date();
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 10);
};

type StructureChoice =
  | { mode: 'existing'; id: string }
  | { mode: 'create'; name: string; holder: string; activity: 'vente' | 'services'; siret: string; form: 'micro' | 'autre' };

/** Un employé ajouté à la main : apparence d'un modèle d'équipe, poste et modèle choisis. */
function freshMember(role: (typeof ROLE_PRESETS)[number], taken: string[], i: number): TeamMember {
  const looks = [...teamTemplate('saas').members, ...teamTemplate('app-mobile').members, ...teamTemplate('shop-ecom').members];
  const look = looks[(i + 3) % looks.length]!;
  const name = ['Zoé', 'Rayan', 'Manon', 'Nassim', 'Clara', 'Amine', 'Louise', 'Sami'][i % 8]!;
  return { ...look, id: memberId(name, taken), name, role: role.role, mission: role.mission, model: role.model, lead: undefined };
}

const close = () => useCreation.setState({ open: false });

async function createCompany(request: Creation | Guided) {
  if (hasSecret(request)) throw new Error('Retire les mots de passe, codes et clés avant l’envoi.');
  const response = await fetch('/api/companies', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
  const body = (await response.json()) as { id?: string; error?: string };
  if (!response.ok || !body.id) throw new Error(body.error ?? 'Création refusée.');
  useCreation.setState({ open: false, pending: body.id });
  switchCompany(body.id);
}

type Document = { name: string; text: string };
function Documents({
  files,
  change,
  error,
  reading,
}: {
  files: Document[];
  change: (files: Document[]) => void;
  error: (msg: string | null) => void;
  reading: (busy: boolean) => void;
}) {
  const chooser = useRef<HTMLInputElement>(null);
  async function add(list: File[]) {
    reading(true);
    error(null);
    try {
      if (list.length + files.length > 8) throw new Error('Garde huit documents au maximum.');
      const next = [...files];
      for (const f of list) {
        if (f.size > 200000 || !/\.(txt|md|csv|json)$/i.test(f.name)) throw new Error('Choisis un fichier texte de moins de 200 Ko.');
        const doc = { name: f.name.slice(0, 120), text: await f.text() };
        if (doc.text.length > 40000) throw new Error('Limite chaque fichier à 40 000 caractères.');
        if (hasSecret(doc)) throw new Error('Ce document contient un secret. Retire-le avant de le joindre.');
        next.push(doc);
      }
      change(next);
    } catch (e) {
      error(e instanceof Error ? e.message : 'Document illisible.');
    } finally {
      reading(false);
    }
  }
  return (
    <>
      <div className="document-actions">
        <button type="button" className="chip small" onClick={() => chooser.current?.click()}>
          Ajouter des documents
        </button>
        <span className="hint">.txt, .md, .csv, .json</span>
        <input
          ref={chooser}
          hidden
          type="file"
          multiple
          accept=".txt,.md,.csv,.json"
          onChange={(e) => {
            void add(Array.from(e.target.files ?? []));
            e.target.value = '';
          }}
        />
      </div>
      {files.map((f, i) => (
        <p key={i} className="file-line">
          {f.name} · {f.text.length.toLocaleString('fr-FR')} caractères{' '}
          <button type="button" className="chip small" onClick={() => change(files.filter((x) => x !== f))}>
            Retirer
          </button>
        </p>
      ))}
    </>
  );
}

export function CreationPanel() {
  const open = useCreation((s) => s.open);
  return open ? <CreationDialog /> : null;
}

function SubscriptionChoice({ only, change }: { only?: Provider; change: (choice?: Provider) => void }) {
  const { claude, gpt } = useBureau((s) => s.subscriptions);
  if (!claude && !gpt) return <p role="alert">Connecte ChatGPT ou Claude dans Réglages → Abonnements IA.</p>;
  const available = singleProvider({ claude, gpt });
  if (available) {
    if (!only || only === available) return null;
    return (
      <div role="alert">
        <p>{PROVIDER_NAMES[only]} est déconnecté. Tu peux te reconnecter dans Réglages → Abonnements IA.</p>
        <button type="button" className="chip" onClick={() => change(available)}>Utiliser {PROVIDER_NAMES[available]} seul</button>
      </div>
    );
  }
  return (
    <div className="chips" role="group" aria-label="Abonnements de cette équipe">
      {([undefined, 'gpt', 'claude'] as const).map((provider) => (
        <button
          key={provider ?? 'mixte'}
          type="button"
          className={'chip' + (only === provider ? ' primary' : '')}
          aria-pressed={only === provider}
          onClick={() => change(provider)}
        >
          {provider ? PROVIDER_NAMES[provider] + ' seul' : 'Équipe mixte'}
        </button>
      ))}
    </div>
  );
}

function CreationDialog() {
  const [advanced, setAdvanced] = useState(false);
  const accounts = useBureau((s) => s.subscriptions);
  const [choice, setChoice] = useState<Provider>();
  const only = choice ?? singleProvider(accounts);
  const [type, setType] = useState<GuidedType>('app');
  const [stage, setStage] = useState<Guided['stage']>('nouveau');
  const [pitch, setPitch] = useState('');
  const [link, setLink] = useState('');
  const [files, setFiles] = useState<Document[]>([]);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!advanced) ref.current?.showModal();
  }, [advanced]);
  if (advanced) return <Advanced only={only} change={setChoice} onBack={() => setAdvanced(false)} />;
  const existing = stage === 'existant';
  const lead = fitModel(suggestTeam({ type, stage })[0]!, only);
  async function submit() {
    const data = GuidedSchema.safeParse({
      guided: true,
      only,
      type,
      pitch,
      stage,
      dayZero: existing ? { links: link.trim() ? [link.trim()] : [], files } : undefined,
    });
    if (!data.success) return setError('Vérifie le lien public du produit, sans identifiant ni clé.');
    setBusy(true);
    setError(null);
    try {
      await createCompany(data.data);
    } catch (e) {
      setError(e instanceof Error && !(e instanceof TypeError) ? e.message : 'Serveur indisponible. Vérifie l’Accueil avant de réessayer.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      className="settings-dialog creation-dialog"
      aria-label="Nouvelle company"
      ref={ref}
      onKeyDown={(e) => e.stopPropagation()}
      onCancel={(e) => (busy ? e.preventDefault() : close())}
    >
      <form
        className="settings creation guided"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        onChange={() => setError(null)}
      >
        <div className="settings-head">
          <h2>Nouvelle company</h2>
          <button type="button" className="icon-btn" disabled={busy} onClick={close} aria-label="Fermer">
            ×
          </button>
        </div>
        <fieldset disabled={busy || reading}>
          <h3>Que veux-tu confier à l’équipe ?</h3>
          <div className="choice-grid" role="group" aria-label="Type de produit">
            {GUIDED_TYPES.map((t) => (
              <button
                key={t.id}
                type="button"
                className={'choice' + (t.id === type ? ' selected' : '')}
                aria-pressed={t.id === type}
                onClick={() => setType(t.id)}
              >
                <strong>{t.label}</strong>
                <span className="hint">{t.hint}</span>
              </button>
            ))}
          </div>
          <div className="chips" role="group" aria-label="Avancement">
            {(['nouveau', 'existant'] as const).map((s) => (
              <button
                type="button"
                key={s}
                aria-pressed={stage === s}
                className={'chip' + (stage === s ? ' primary' : '')}
                onClick={() => setStage(s)}
              >
                {s === 'nouveau' ? 'Idée neuve' : 'Produit existant'}
              </button>
            ))}
          </div>
          <label className="field pitch">
            {existing ? 'Ton produit' : 'Ton idée'} en une phrase
            <textarea
              rows={3}
              required
              minLength={3}
              maxLength={300}
              value={pitch}
              placeholder={pitchExample(type, stage)}
              onChange={(e) => setPitch(e.target.value)}
            />
          </label>
          {existing && (
            <div>
              <p className="hint">Facultatif · Ces éléments constitueront la mémoire du jour 0. Le lien ne sera pas ouvert.</p>
              <label className="field">
                Lien public du produit
                <input type="url" maxLength={400} placeholder="https://" value={link} onChange={(e) => setLink(e.target.value)} />
              </label>
              <Documents files={files} change={setFiles} error={setError} reading={setReading} />
            </div>
          )}
          <SubscriptionChoice only={only} change={(provider) => { setChoice(provider); setError(null); }} />
        </fieldset>
        <div className="guide-next">
          <strong>
            <span className="member-dot" style={{ background: lead.color }} />
            Réunion avec {lead.name} · {MODEL_INFO[lead.model].full}
          </strong>
          <p>En un tour, {lead.name} te propose un nom, une stratégie, un objectif et une équipe. Tu décides avant la première journée.</p>
          <p className="hint">
            L’équipe s’occupera du produit, des ventes, du support et de la maintenance. Chaque accès et chaque dépense nécessitent ton
            accord.
          </p>
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="creation-actions">
          <button type="button" className="chip" disabled={busy || reading} onClick={() => setAdvanced(true)}>
            Mode avancé
          </button>
          {error && (
            <button type="button" className="chip" onClick={close}>
              Abandonner
            </button>
          )}
          <button type="submit" className="chip primary" disabled={busy || reading || !accounts[providerOf(lead)] || pitch.trim().length < 3}>
            {busy ? `Vérification du quota ${PROVIDER_NAMES[providerOf(lead)]}…` : error ? 'Réessayer' : 'Rejoindre la réunion'}
          </button>
        </div>
      </form>
    </dialog>
  );
}

function Advanced({ onBack, only, change }: { onBack: () => void; only?: Provider; change: (choice?: Provider) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState(0);
  const [project, setProject] = useState<Project>({ type: 'boutique', stage: 'nouveau', detail: '' });
  const [dayZero, setDayZero] = useState({ text: '', links: '', files: [] as { name: string; text: string }[] });
  const [name, setName] = useState('');
  const [accent, setAccent] = useState(ACCENTS[3]!);
  const [structures, setStructures] = useState<Structure[]>([]);
  const [structure, setStructure] = useState<StructureChoice>({ mode: 'create', name: 'Ma micro-entreprise', holder: useBureau.getState().shareholderName, activity: 'vente', siret: '', form: 'micro' });
  const [objective, setObjective] = useState({ result: '', metric: '', target: 10, deadline: isoIn(3) });
  const [vision, setVision] = useState('');
  const [hours, setHours] = useState<Hours>({ mode: 'journee', start: '09:00', priorities: '09:30', review: '17:00', days: [1, 2, 3, 4, 5] });
  const [access, setAccess] = useState<string[]>([]);
  const [accessDraft, setAccessDraft] = useState('');
  const [teamMode, setTeamMode] = useState<Creation['teamMode']>('pret');
  const [drafts, setMembers] = useState<TeamMember[]>([]);
  const members = drafts.map((m) => fitModel(m, only));
  const accounts = useBureau((s) => s.subscriptions);
  const [editing, setEditing] = useState<string | null>(null);
  const [start, setStart] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const q = questions(project);
  const suggestion = useMemo(() => suggestTeam(project), [project.type, project.stage]);

  useEffect(() => {
    ref.current?.showModal();
    setStep(0);
    setError(null);
    void fetch('/api/companies')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { structures: Structure[] } | null) => {
        const real = (d?.structures ?? []).filter((s) => !s.demo);
        setStructures(real);
        if (real[0]) setStructure({ mode: 'existing', id: real[0].id });
      })
      .catch(() => undefined);
  }, []);

  // L'équipe suit le mode choisi et la suggestion, tant qu'Ayoub ne l'a pas retouchée.
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (touched) return;
    const lead = suggestion[0]!;
    setMembers(teamMode === 'pret' ? suggestion.map((m) => ({ ...m })) : [{ ...lead }]);
  }, [suggestion, teamMode, touched]);
  useEffect(() => {
    if (!objective.metric) setObjective((o) => ({ ...o, metric: q.metrics[0]! }));
  }, [project.type]);


  const edit = (id: string, change: Partial<TeamMember>) => {
    setTouched(true);
    setMembers((list) => list.map((m) => (m.id === id ? { ...m, ...change } : m)));
  };
  const links = dayZero.links
    .split(/\s+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const request: Creation = {
    name: name.trim(),
    accent,
    structure:
      structure.mode === 'existing'
        ? { id: structure.id }
        : {
            create: {
              name: structure.name.trim(),
              holder: structure.holder.trim(),
              activity: structure.activity,
              form: structure.form,
              liberatory: false,
              vat: 'franchise',
              rhythm: 'trimestriel',
              ...(structure.siret ? { siret: structure.siret.replace(/\s/g, '') } : {}),
            },
          },
    project: { ...project, detail: project.detail.trim() },
    dayZero: project.stage === 'existant' ? { text: dayZero.text, links, files: dayZero.files } : undefined,
    objective: { ...objective, result: objective.result.trim(), metric: objective.metric.trim() },
    vision: vision.trim(),
    hours,
    access,
    teamMode,
    only,
    members: members.map((m, i) => ({ ...m, lead: i === 0 ? true : undefined })),
    start,
  };

  const problems: (string | null)[] = [
    null,
    project.stage === 'existant' && links.some((l) => !/^https?:\/\/\S+$/.test(l)) ? 'Un lien doit commencer par http:// ou https://.' : null,
    name.trim().length < 2
      ? 'Donne un nom à la company.'
      : structure.mode === 'create' && (!structure.name.trim() || !structure.holder.trim())
        ? 'Nomme la structure et son titulaire.'
        : structure.mode === 'create' && structure.siret && !/^\d{14}$/.test(structure.siret.replace(/\s/g, ''))
          ? 'Le SIRET compte 14 chiffres.'
          : null,
    objective.result.trim().length < 3
      ? 'Décris le résultat attendu.'
      : objective.metric.trim().length < 2
        ? 'Choisis la métrique.'
        : !(objective.target > 0)
          ? 'La cible doit être positive.'
          : null,
    hours.days.length ? null : 'Choisis au moins un jour travaillé.',
    null,
    members.length < 1 ? 'Il faut une direction.' : members.some((m) => !m.name.trim() || !m.role.trim()) ? 'Chaque employé a un prénom et un poste.' : null,
  ];
  const [reading, setReading] = useState(false);
  async function submit() {
    setError(null);
    setBusy(true);
    try { await createCompany(request); }
    catch (e) { setError(e instanceof Error ? e.message : 'Création refusée.'); }
    finally { setBusy(false); }
  }

  const gpt = members.filter((m) => MODEL_INFO[m.model].provider === 'gpt').length;
  const canNext = !problems[step];

  return (
    <dialog
      ref={ref}
      className="settings-dialog creation-dialog"
      aria-label="Nouvelle company"
      onKeyDown={(e) => e.stopPropagation()}
      onCancel={close}
    >
      <div className="settings creation">
        <div className="settings-head">
          <h2>Nouvelle company</h2>
          <button className="icon-btn" onClick={close} aria-label="Fermer">
            ×
          </button>
        </div>
        <button type="button" className="chip small" onClick={onBack} disabled={busy}>Retour au parcours guidé</button>
        <ol className="creation-steps" aria-label="Étapes">
          {STEPS.map((s, i) => (
            <li key={s} className={i === step ? 'current' : i < step ? 'done' : ''}>
              <button type="button" disabled={i > step && problems.slice(0, i).some(Boolean)} onClick={() => setStep(i)}>
                <span>{i + 1}</span> {s}
              </button>
            </li>
          ))}
        </ol>

        {step === 0 && (
          <section>
            <h3>Que veux-tu lancer ou développer ?</h3>
            <div className="choice-grid">
              {PROJECT_TYPES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={'choice' + (project.type === t.id ? ' selected' : '')}
                  aria-pressed={project.type === t.id}
                  onClick={() => {
                    setProject((p) => ({ ...p, type: t.id }));
                    setObjective((o) => ({ ...o, metric: questions({ type: t.id, stage: project.stage }).metrics[0]! }));
                    setTouched(false);
                    setAccent(t.id === 'autre' ? ACCENTS[4]! : teamTemplate(t.team).accent);
                  }}
                >
                  <strong>{t.label}</strong>
                  <span className="hint">{t.hint}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        {step === 1 && (
          <section>
            <h3>Tu pars de zéro ou tu reprends un projet ?</h3>
            <div className="choice-grid two">
              {(['nouveau', 'existant'] as const).map((stage) => (
                <button
                  key={stage}
                  type="button"
                  className={'choice' + (project.stage === stage ? ' selected' : '')}
                  aria-pressed={project.stage === stage}
                  onClick={() => {
                    setProject((p) => ({ ...p, stage }));
                    setTouched(false);
                  }}
                >
                  <strong>{stage === 'nouveau' ? 'Nouveau projet' : 'Projet existant'}</strong>
                  <span className="hint">{stage === 'nouveau' ? 'Tout reste à faire' : 'Il y a déjà des clients, des chiffres ou un historique'}</span>
                </button>
              ))}
            </div>
            <label className="field">
              {q.detail}
              <textarea rows={2} maxLength={400} value={project.detail} onChange={(e) => setProject((p) => ({ ...p, detail: e.target.value }))} />
            </label>
            {project.stage === 'existant' && (
              <>
                <p className="hint">Facultatif : ces éléments forment la mémoire du jour 0. Tu peux continuer sans rien importer.</p>
                <label className="field">
                  Ce que l’équipe doit savoir · {q.dayZero}
                  <textarea rows={5} maxLength={12000} value={dayZero.text} onChange={(e) => setDayZero((d) => ({ ...d, text: e.target.value }))} />
                </label>
                <label className="field">
                  Liens, un par ligne
                  <textarea rows={2} value={dayZero.links} onChange={(e) => setDayZero((d) => ({ ...d, links: e.target.value }))} />
                </label>
                <Documents files={dayZero.files} change={(files) => setDayZero(d => ({...d, files}))} error={setError} reading={setReading} />
              </>
            )}
          </section>
        )}

        {step === 2 && (
          <section>
            <h3>Identité et structure juridique</h3>
            <label className="field">
              Nom de la company
              <input autoFocus maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <div className="field">
              Couleur
              <div className="swatches">
                {ACCENTS.map((c) => (
                  <button key={c} type="button" className={'swatch' + (accent === c ? ' selected' : '')} style={{ background: c }} aria-label={c} aria-pressed={accent === c} onClick={() => setAccent(c)} />
                ))}
              </div>
            </div>
            <label className="field">
              Structure qui encaisse l’argent
              <select
                value={structure.mode === 'existing' ? structure.id : ''}
                onChange={(e) =>
                  setStructure(e.target.value ? { mode: 'existing', id: e.target.value } : { mode: 'create', name: 'Ma micro-entreprise', holder: useBureau.getState().shareholderName, activity: 'vente', siret: '', form: 'micro' })
                }
              >
                {structures.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} · {s.holder}
                  </option>
                ))}
                <option value="">Créer une structure</option>
              </select>
            </label>
            {structure.mode === 'create' && (
              <div className="field-row">
                <label className="field">
                  Nom
                  <input maxLength={60} value={structure.name} onChange={(e) => setStructure({ ...structure, name: e.target.value })} />
                </label>
                <label className="field">
                  Titulaire
                  <input maxLength={60} value={structure.holder} onChange={(e) => setStructure({ ...structure, holder: e.target.value })} />
                </label>
                <label className="field">
                  Forme
                  <select value={structure.form} onChange={(e) => setStructure({ ...structure, form: e.target.value as 'micro' | 'autre' })}>
                    <option value="micro">Micro-entreprise</option>
                    <option value="autre">Autre forme · non gérée en V1</option>
                  </select>
                </label>
                <label className="field">
                  Activité
                  <select value={structure.activity} onChange={(e) => setStructure({ ...structure, activity: e.target.value as 'vente' | 'services' })}>
                    <option value="vente">Vente</option>
                    <option value="services">Services</option>
                  </select>
                </label>
                <label className="field">
                  SIRET (facultatif)
                  <input inputMode="numeric" maxLength={17} value={structure.siret} onChange={(e) => setStructure({ ...structure, siret: e.target.value })} />
                </label>
                <p className="hint">
                  {structure.form === 'micro'
                    ? 'Franchise de TVA et déclarations trimestrielles par défaut. Le reste se règle dans l’écran Structures.'
                    : 'Bureau suivra seulement son chiffre d’affaires : ni plafonds, ni échéances, ni agent administratif en V1.'}
                </p>
              </div>
            )}
          </section>
        )}

        {step === 3 && (
          <section>
            <h3>Objectif mesurable</h3>
            <label className="field">
              Résultat attendu
              <input autoFocus maxLength={240} placeholder="Par exemple : 100 ventes par mois" value={objective.result} onChange={(e) => setObjective({ ...objective, result: e.target.value })} />
            </label>
            <div className="field">
              Métrique qui le mesure
              <div className="chips">
                {q.metrics.map((m) => (
                  <button key={m} type="button" className={'chip small' + (objective.metric === m ? ' primary' : '')} onClick={() => setObjective({ ...objective, metric: m })}>
                    {m}
                  </button>
                ))}
              </div>
              <input aria-label="Métrique" maxLength={80} value={objective.metric} onChange={(e) => setObjective({ ...objective, metric: e.target.value })} />
            </div>
            <div className="field-row">
              <label className="field">
                Cible
                <input type="number" min={1} value={objective.target} onChange={(e) => setObjective({ ...objective, target: Number(e.target.value) })} />
              </label>
              <label className="field">
                Échéance
                <input type="date" value={objective.deadline} onChange={(e) => setObjective({ ...objective, deadline: e.target.value })} />
              </label>
            </div>
            <p className="hint">La métrique est fixée ici. L’équipe pourra en suivre d’autres, sans jamais la remplacer.</p>
          </section>
        )}

        {step === 4 && (
          <section>
            <h3>Vision et horaires</h3>
            <label className="field">
              Ton ambition, tes contraintes et ce que tu refuses
              <textarea rows={5} maxLength={3000} value={vision} onChange={(e) => setVision(e.target.value)} />
            </label>
            <HoursEditor hours={hours} setHours={setHours} />
            <p className="hint">L’équipe te proposera son budget dès sa première analyse. Plafond de départ : 0 €.</p>
          </section>
        )}

        {step === 5 && (
          <section>
            <h3>Comptes qui existent déjà · facultatif</h3>
            <p className="hint">
              Indique seulement le nom du compte, par exemple « Boutique Shopify ». Jamais d’identifiant ni de mot de passe. Les branchements viennent plus tard,
              avec le plan d’accès de l’équipe.
            </p>
            <div className="field-row">
              <input aria-label="Compte" maxLength={120} value={accessDraft} onChange={(e) => setAccessDraft(e.target.value)} placeholder="Nom du compte" />
              <button
                type="button"
                className="chip"
                disabled={!accessDraft.trim() || access.length >= 12}
                onClick={() => {
                  setAccess([...access, accessDraft.trim()]);
                  setAccessDraft('');
                }}
              >
                Ajouter
              </button>
            </div>
            {access.map((a) => (
              <p key={a} className="file-line">
                {a}{' '}
                <button type="button" className="chip small" onClick={() => setAccess(access.filter((x) => x !== a))}>
                  Retirer
                </button>
              </p>
            ))}
          </section>
        )}

        {step === 6 && (
          <section>
            <h3>Équipe de départ</h3>
            <SubscriptionChoice only={only} change={(provider) => { change(provider); setError(null); }} />
            <div className="choice-grid three">
              {(
                [
                  ['directeur', 'Directeur seul', 'La direction constitue son équipe avec ton accord'],
                  ['pret', 'Équipe prête', 'L’équipe suggérée, modifiable'],
                  ['perso', 'Équipe personnalisée', 'Tu composes tout, direction comprise'],
                ] as const
              ).map(([mode, label, hint]) => (
                <button
                  key={mode}
                  type="button"
                  className={'choice' + (teamMode === mode ? ' selected' : '')}
                  aria-pressed={teamMode === mode}
                  onClick={() => {
                    setTeamMode(mode);
                    setTouched(false);
                    setEditing(null);
                  }}
                >
                  <strong>{label}</strong>
                  <span className="hint">{hint}</span>
                </button>
              ))}
            </div>
            <ul className="team-list">
              {members.map((m, i) => (
                <li key={m.id} className="team-member">
                  <div className="member-line">
                    <span className="member-dot" style={{ background: m.color }} aria-hidden="true" />
                    <span className="member-text">
                      <strong>{m.name}</strong> · {m.role} · {MODEL_INFO[m.model].label}
                      {i === 0 && <span className="hint"> · direction</span>}
                    </span>
                    <button type="button" className="chip small" aria-expanded={editing === m.id} onClick={() => setEditing(editing === m.id ? null : m.id)}>
                      Modifier
                    </button>
                    {i > 0 && teamMode !== 'directeur' && (
                      <button type="button" className="chip small" onClick={() => (setTouched(true), setMembers(drafts.filter((x) => x.id !== m.id)))}>
                        Retirer
                      </button>
                    )}
                  </div>
                  {editing === m.id && <MemberEditor member={m} creation={{ only }} onChange={(c) => edit(m.id, c)} />}
                </li>
              ))}
            </ul>
            {teamMode !== 'directeur' && members.length < MAX_MEMBERS && (
              <div className="chips" aria-label="Ajouter un poste">
                {ROLE_PRESETS.map((r) => (
                  <button
                    key={r.role}
                    type="button"
                    className="chip small"
                    onClick={() => {
                      setTouched(true);
                      setMembers([...drafts, freshMember(r, members.map((x) => x.id), members.length)]);
                    }}
                  >
                    + {r.role}
                  </button>
                ))}
              </div>
            )}
            <p className="hint">
              {members.length} {members.length > 1 ? 'employés' : 'employé'} · {only ? 'sur ' + PROVIDER_NAMES[only] : `${members.length - gpt} sur Claude, ${gpt} sur ChatGPT`}.
              {gpt > 0 && ' Les employés GPT puisent dans ton abonnement ChatGPT, partagé avec ton usage personnel.'}
            </p>
            <label className="toggle-line">
              <input type="checkbox" checked={start} onChange={(e) => setStart(e.target.checked)} /> Lancer tout de suite : les locaux se construisent et l’équipe arrive
            </label>
          </section>
        )}

        {(error || problems[step]) && <p role="alert">{error ?? problems[step]}</p>}
        <div className="creation-actions">
          {step > 0 && (
            <button type="button" className="chip" onClick={() => setStep(step - 1)}>
              Retour
            </button>
          )}
          {step < STEPS.length - 1 ? (
            <button type="button" className="chip primary" disabled={!canNext} onClick={() => setStep(step + 1)}>
              Continuer
            </button>
          ) : (
            <button type="button" className="chip primary" disabled={busy || reading || members.some((m) => !accounts[providerOf(m)]) || problems.some(Boolean)} onClick={() => void submit()}>
              Créer la company
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}

export function MemberEditor({ member, onChange, creation }: { member: TeamMember; onChange: (c: Partial<TeamMember>) => void; creation?: { only?: Provider } }) {
  const accounts = useBureau((s) => s.subscriptions);
  const current = useJournal((s) => s.company?.only);
  const only = creation ? creation.only : current;
  const available = (f: ModelFamily) => accounts[MODEL_INFO[f].provider] && (!only || MODEL_INFO[f].provider === only);
  return (
    <div className="member-editor">
      <div className="field-row">
        <label className="field">
          Prénom
          <input maxLength={24} value={member.name} onChange={(e) => onChange({ name: e.target.value })} />
        </label>
        <label className="field">
          Poste
          <input maxLength={40} value={member.role} onChange={(e) => onChange({ role: e.target.value })} />
        </label>
        <label className="field">
          Modèle
          <select value={member.model} onChange={(e) => onChange({ model: e.target.value as ModelFamily })}>
            {!available(member.model) && <option disabled value={member.model}>{MODEL_INFO[member.model].full} · hors ligne</option>}
            {(Object.keys(MODEL_INFO) as ModelFamily[]).filter(available).map((f) => (
              <option key={f} value={f}>
                {MODEL_INFO[f].full}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="field">
        Mission en une phrase
        <input maxLength={240} value={member.mission} onChange={(e) => onChange({ mission: e.target.value })} />
      </label>
      <div className="field-row">
        <div className="field">
          Couleur
          <div className="swatches">
            {ACCENTS.map((c) => (
              <button key={c} type="button" className={'swatch' + (member.color === c ? ' selected' : '')} style={{ background: c }} aria-label={c} onClick={() => onChange({ color: c, top: { ...member.top, color: c } })} />
            ))}
          </div>
        </div>
        <div className="field">
          Peau
          <div className="swatches">
            {SKINS.map((c) => (
              <button key={c} type="button" className={'swatch' + (member.skin === c ? ' selected' : '')} style={{ background: c }} aria-label={c} onClick={() => onChange({ skin: c })} />
            ))}
          </div>
        </div>
      </div>
      <div className="field-row">
        <label className="field">
          Coiffure
          <select value={member.hair.style} onChange={(e) => onChange({ hair: { ...member.hair, style: e.target.value as TeamMember['hair']['style'] } })}>
            {HAIRS.map((h) => (
              <option key={h} value={h}>
                {HAIR_NAMES[h]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Tenue
          <select value={member.top.style} onChange={(e) => onChange({ top: { ...member.top, style: e.target.value as TeamMember['top']['style'] } })}>
            {TOPS.map((t) => (
              <option key={t} value={t}>
                {TOP_NAMES[t]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Accessoire
          <select value={member.accessory ?? ''} onChange={(e) => onChange({ accessory: (e.target.value || null) as TeamMember['accessory'] })}>
            {ACCESSORIES.map(([v, l]) => (
              <option key={l} value={v ?? ''}>
                {l}
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
}

export function HoursEditor({ hours, setHours }: { hours: Hours; setHours: (h: Hours) => void }) {
  return (
    <>
      <div className="choice-grid two">
        {(['journee', 'continu'] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            className={'choice' + (hours.mode === mode ? ' selected' : '')}
            aria-pressed={hours.mode === mode}
            onClick={() => setHours({ ...hours, mode })}
          >
            <strong>{mode === 'journee' ? 'En journée' : '24 h sur 24'}</strong>
            <span className="hint">
              {mode === 'journee' ? 'Heure de Paris, jours choisis' : 'Bilan du soir à son heure, le travail continue'}
            </span>
          </button>
        ))}
      </div>
      <div className="field-row">
        {hours.mode === 'journee' && (
          <label className="field">
            Ouverture
            <input type="time" value={hours.start} onChange={(e) => setHours({ ...hours, start: e.target.value })} />
          </label>
        )}
        <label className="field">
          Priorités du jour
          <input type="time" value={hours.priorities} onChange={(e) => setHours({ ...hours, priorities: e.target.value })} />
        </label>
        <label className="field">
          Bilan du soir
          <input type="time" value={hours.review} onChange={(e) => setHours({ ...hours, review: e.target.value })} />
        </label>
      </div>
      {hours.mode === 'journee' && (
        <div className="chips" role="group" aria-label="Jours travaillés">
          {DAYS.map((d, i) => {
            const on = hours.days.includes(i + 1);
            return (
              <button
                key={d}
                type="button"
                className={'chip small' + (on ? ' primary' : '')}
                aria-pressed={on}
                onClick={() => setHours({ ...hours, days: on ? hours.days.filter((x) => x !== i + 1) : [...hours.days, i + 1].sort() })}
              >
                {d}
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}
