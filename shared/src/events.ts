import { z } from 'zod';

/**
 * Journal d'événements : la source unique du direct, du replay et des trois vues.
 * Un événement écrit n'est jamais modifié ; une correction est un nouvel événement.
 *
 * Le serveur n'envoie que des faits. La scène en déduit les déplacements, les gestes et
 * les sons : un même journal donne toujours le même spectacle.
 */
export const EVENT_TYPES = [
  'day.started',
  'task.assigned',
  'task.ended',
  'usage.recorded',
  'skill.updated',
  'decision.closed',
  'task.started',
  'agent.thinking',
  'tool.called',
  'action.done',
  'action.failed',
  'agent.idle',
  'meeting.started',
  'message.said',
  'decision.made',
  'meeting.ended',
  'note.sent',
  'aside.started',
  'aside.ended',
  'shareholder.said',
  'crisis.called',
  'approval.requested',
  'approval.answered',
  'login.requested',
  'login.completed',
  'milestone.reached',
  'engine.paused',
  'engine.resumed',
  'limit.reached',
  'limit.reset',
  'quota.updated',
  'day.ended',
  'help.requested',
  'help.answered',
  'agent.hired',
  'agent.updated',
  'agent.departed',
  'memory.seeded',
  'revenue.recorded',
  'revenue.refunded',
  'foundation.started',
  'company.founded',
  'control.taken',
  'control.returned',
  'service.connected',
  'service.disconnected',
] as const;

export const EventTypeSchema = z.enum(EVENT_TYPES);
export type EventType = z.infer<typeof EventTypeSchema>;

const Id = z.string().min(1);
const Text = z.string().min(1);
const IsoDate = z.iso.datetime({ offset: true });

export const MoodSchema = z.enum(['content', 'ravi', 'fete', 'inquiet', 'decu', 'fatigue', 'endormi']);
export const ProviderSchema = z.enum(['claude', 'gpt']);

/** Preuve d'une action ou d'un temps fort : un lien, un identifiant ou une capture. */
export const ProofSchema = z
  .object({
    kind: z.enum(['link', 'id', 'capture']),
    value: Text,
    label: Text.optional(),
  })
  .nullable();
export type Proof = NonNullable<z.infer<typeof ProofSchema>>;

/** Ce que montre l'écran d'un poste quand l'employé utilise un outil. */
export const ScreenSchema = z.object({
  kind: z.enum(['web', 'doc', 'tableau', 'pub', 'boutique', 'mail']),
  title: Text,
  lines: z.array(z.string()).max(12),
  /** Le site affiché dans la barre d'adresse, quand l'employé lit une vraie page. */
  address: z.string().min(1).max(120).optional(),
});
export type ScreenContent = z.infer<typeof ScreenSchema>;

export const Effort = z.enum(['low', 'medium', 'high', 'max']);
export type Effort = z.infer<typeof Effort>;
export const EFFORT_NAMES = { low: 'Rapide', medium: 'Normal', high: 'Approfondi', max: 'Maximum' };
export const Skill = z.object({
  id: Id, title: Text.max(80), description: Text.max(200), content: Text.max(1200), members: z.array(Id).min(1),
});
export type Skill = z.infer<typeof Skill>;
export const Budget = z.object({
  amount: z.number().int().min(0).max(100000), days: z.number().int().min(1).max(365),
  allocation: Text.max(300), assumptions: Text.max(400), expected: Text.max(300), stop: Text.max(200),
  access: z.array(Text.max(200)).max(8),
});
export type Budget = z.infer<typeof Budget>;
const Goal = z.object({
  title: Text, detail: Text, progress: z.number().min(0).max(1),
  /** L'objectif est un chiffre d'affaires mensuel : les ventes prouvées le font avancer seules. */
  revenueTarget: z.number().positive().optional(),
});

/** Fiche d'un employé, telle que validée par Ayoub. Les versions sont des modèles, pas des versions. */
const Color = z.string().regex(/^#[0-9a-f]{6}$/i);
export const MemberSchema = z.object({
  id: z.string().regex(/^agt_[a-z0-9_]{1,40}$/),
  name: z.string().trim().min(1).max(24),
  role: z.string().trim().min(1).max(40),
  mission: z.string().trim().min(1).max(240),
  model: z.enum(['fable', 'opus', 'sonnet', 'haiku', 'astra', 'sol', 'terra', 'luna']),
  lead: z.boolean().optional(),
  color: Color,
  skin: Color,
  hair: z.object({ style: z.enum(['bob', 'curly', 'bun', 'cap', 'puffs', 'short', 'long']), color: Color, accent: Color.optional() }),
  top: z.object({ style: z.enum(['blazer', 'hoodie', 'sweater', 'shirt', 'cardigan']), color: Color, accent: Color }),
  bottom: z.object({ color: Color }),
  shoes: z.object({ color: Color, sole: Color }),
  accessory: z.enum(['glasses', 'headphones', 'earrings', 'lanyard']).nullable(),
  scale: z.number().min(0.85).max(1.15),
  build: z.number().min(0.85).max(1.15),
  energy: z.number().min(0).max(1),
  temperament: z.string().trim().min(1).max(40),
});

/**
 * Proposition de changement d'équipe, telle que soumise à Ayoub. Elle garde le même `staffingId`
 * d'une version à l'autre : Ayoub valide toujours une version précise.
 */
export const StaffingSchema = z.object({
  staffingId: z.string().min(1),
  version: z.number().int().min(1),
  kind: z.enum(['embauche', 'modification', 'depart']),
  agentId: z.string().min(1).optional(),
  member: MemberSchema.optional(),
  need: z.string().min(1).max(500),
  duration: z.object({ temporary: z.boolean(), until: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), criterion: z.string().max(200).optional() }),
  expected: z.string().min(1).max(300),
  measure: z.string().min(1).max(200),
  review: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  access: z.array(z.string().min(1).max(150)).max(5),
  quota: z.string().min(1).max(300),
  /** Estimation du serveur, distincte de la consommation mesurée. */
  estimate: z.object({ provider: z.enum(['claude', 'gpt']), tokensPerTurn: z.number().nonnegative(), turnsPerDay: z.number().nonnegative(), measured: z.boolean() }).optional(),
  spend: z.number().int().min(0).max(100000),
  takeover: z.string().min(1).optional(),
});
export type Staffing = z.infer<typeof StaffingSchema>;

/** Objectif mesurable : résultat, métrique, cible et échéance. La métrique est figée. */
export const ObjectiveSchema = z.object({
  result: z.string().trim().min(3).max(240),
  metric: z.string().trim().min(2).max(80),
  target: z.number().positive().max(1e9),
  deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
export type Objective = z.infer<typeof ObjectiveSchema>;

/** Horaires de Paris. `continu` : 24 h sur 24 et 7 jours sur 7. */
export const HoursSchema = z.object({
  mode: z.enum(['journee', 'continu']),
  start: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/).default('09:00'),
  priorities: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/).default('09:30'),
  review: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/).default('17:00'),
  days: z.array(z.number().int().min(1).max(7)).min(1).max(7).default([1, 2, 3, 4, 5]),
});
export type Hours = z.infer<typeof HoursSchema>;

/** Une demande par version. Ayoub répond à son identifiant et à son numéro de version. */
export const CharterSchema = z.object({
  version: z.number().int().min(1),
  name: z.string().trim().min(2).max(40),
  pitch: z.string().trim().min(3).max(300),
  strategy: z.array(z.string().trim().min(1).max(200)).min(1).max(4),
  /** Chiffre d'affaires mensuel visé, en euros. La métrique est toujours le chiffre d'affaires prouvé. */
  target: z.number().int().min(1).max(10_000_000),
  deadline: z.iso.date(),
  why: z.string().trim().min(1).max(300),
  /** Postes ouverts dès la fondation, hors direction, parmi les candidats de l'équipe prête. */
  team: z.array(z.object({ member: MemberSchema, why: z.string().trim().min(1).max(200) })).max(7),
  /** Postes qui peuvent attendre. */
  waiting: z.array(z.object({ role: z.string().trim().min(1).max(40), why: z.string().trim().min(1).max(200) })).max(4),
  /** Ce que l'équipe peut faire dès maintenant, et ce qui attend un accès. */
  now: z.array(z.string().trim().min(1).max(200)).max(4),
  later: z.array(z.string().trim().min(1).max(200)).max(4),
});
export type Charter = z.infer<typeof CharterSchema>;

/** Apparence de l'avatar d'Ayoub : la même dans toutes les companies. */
export const ShareholderLookSchema = MemberSchema.pick({ color: true, skin: true, hair: true, top: true, bottom: true, accessory: true });
export type ShareholderLook = z.infer<typeof ShareholderLookSchema>;
/** Prénom de l'actionnaire, tel que l'équipe l'appelle. */
export const ShareholderNameSchema = z.string().trim().min(1).max(24).regex(/^[\p{L}][\p{L} '’-]*$/u);

/** Point de départ d'une company existante : texte, liens et fichiers texte fournis par Ayoub. */
export const DayZeroSchema = z.object({
  text: z.string().max(12000).default(''),
  links: z.array(z.string().url().max(400)).max(20).default([]),
  files: z.array(z.object({ name: z.string().min(1).max(120), text: z.string().max(40000) })).max(8).default([]),
});

// ---------------------------------------------------------------------------
// Charges utiles, par type d'événement
// ---------------------------------------------------------------------------
const payloads = {
  /** Ouverture : les lumières s'allument, les employés arrivent. */
  'day.started': z.object({ goal: Goal }),
  /** Embauche : à la création, ou après validation d'Ayoub sur une version précise. */
  'agent.hired': z.object({ member: MemberSchema, origin: z.enum(['creation', 'demande']), requestId: Id.optional() }),
  /** Nouvelle version de la fiche (poste, mission, modèle, apparence). */
  'agent.updated': z.object({ member: MemberSchema, requestId: Id.optional() }),
  /** Départ : fin de mission ou poste jugé inutile. Ses tâches ouvertes vont à `to`. */
  'agent.departed': z.object({ reason: Text.max(240), to: Id.optional(), requestId: Id.optional() }),
  /** Vente prouvée, relevée par un connecteur. Seule source du chiffre d'affaires d'une structure. */
  'revenue.recorded': z.object({
    amount: z.number().positive().max(1e7), label: Text.max(200),
    /** Service et commande : une commande ne compte qu'une fois. Jamais le nom de l'acheteur. */
    order: Text.max(120).optional(),
    /** Date du paiement : le relevé peut avoir lieu plus tard, par exemple si le Mac était éteint. */
    soldAt: IsoDate.optional(),
  }),
  /** Annulation ou remboursement d'une vente déjà comptée. La vente reste au journal, ceci la corrige. */
  'revenue.refunded': z.object({
    amount: z.number().positive().max(1e7), label: Text.max(200), order: Text.max(120), refundedAt: IsoDate,
    /** Toute la commande est rendue : elle ne compte plus comme une vente. */
    whole: z.boolean(),
  }),
  /** Mémoire du jour 0 d'une company existante. */
  'memory.seeded': DayZeroSchema,
  'foundation.started': z.object({ pitch: Text.max(300) }),
  /**
   * Fin de la réunion de fondation : Ayoub a validé une version de la proposition. Le nom et
   * l'objectif s'affichent dans les locaux, et les employés retenus arrivent ensuite.
   */
  'company.founded': z.object({
    charter: CharterSchema, objective: ObjectiveSchema, requestId: Id,
    structureId: Id, hours: HoursSchema, admin: z.boolean(),
  }),
  'task.assigned': z.object({ meetingId: Id.optional(), taskId: Id, title: Text, decisionId: Id.optional(), kind: z.enum(['dev', 'redaction']).optional() }),
  'task.ended': z.object({ taskId: Id, status: z.enum(['terminee', 'abandonnee', 'reaffectee']) }),
  'decision.closed': z.object({ decisionId: Id, reason: Text }),
  'skill.updated': z.object({ skill: Skill, removed: z.boolean(), author: z.enum(['direction', 'actionnaire']) }),
  'usage.recorded': z.object({
    model: Text, effort: Effort, input: z.number().nonnegative(), output: z.number().nonnegative(),
    usd: z.number().nonnegative().nullable(), context: z.number().nonnegative(), interrupted: z.boolean(),
  }),
  /** L'employé va à son poste et rédige : le texte n'avance que s'il tape. */
  'task.started': z.object({
    effort: Effort.optional(),
    taskId: Id,
    title: Text,
    kind: z.enum(['dev', 'redaction', 'recherche', 'analyse', 'support', 'admin', 'pilotage']).optional(),
    screen: z.object({ title: Text, text: Text }),
  }),
  'agent.thinking': z.object({ effort: Effort.optional(), about: Text.optional() }),
  /** Son écran change de contenu. */
  'tool.called': z.object({ tool: Id, label: Text, detail: Text.optional(), screen: ScreenSchema.optional() }),
  'action.done': z.object({ taskId: Id.optional(), title: Text, detail: Text.optional(), cost: z.number().nonnegative().optional() }),
  'action.failed': z.object({ taskId: Id.optional(), title: Text, cause: Text, attempt: z.number().int().positive().optional() }),
  /** Rien à faire pour le moment : cafétéria ou canapé. */
  'agent.idle': z.object({ reason: Text.optional() }),
  'meeting.started': z.object({
    kind: z.enum(['matin', 'point', 'bilan', 'crise', 'ponctuelle', 'fondation']),
    title: Text,
    agenda: z.array(Text).max(3),
    participants: z.array(Id).min(1),
    leadId: Id,
  }),
  /**
   * Prise de parole. `claims` : ce que l'agent affirme avoir fait ; sans action prouvée
   * correspondante (`proof` = identifiant d'un `action.done` avec preuve), le message est
   * marqué « non prouvé ».
   */
  'message.said': z.object({
    text: Text,
    mood: MoodSchema.optional(),
    moodReason: Text.optional(),
    to: z.array(Id).optional(),
    asideId: Id.optional(),
    proposal: Text.optional(),
    claims: z.array(z.object({ text: Text, proof: Id.optional() })).optional(),
  }),
  'decision.made': z.object({ decisionId: Id, text: Text, owner: Id, due: Text, success: Text }),
  'meeting.ended': z.object({ summary: Text }),
  /** Note écrite à un ou plusieurs collègues, lue à leur prochain tour. */
  'note.sent': z.object({ to: z.array(Id).min(1), text: Text }),
  /** Aparté de 2 ou 3 employés, au poste d'un collègue ou à la cafétéria. */
  'aside.started': z.object({
    asideId: Id,
    with: z.array(Id).min(1).max(2),
    where: z.enum(['poste', 'cafeteria']),
    topic: Text,
  }),
  'aside.ended': z.object({ asideId: Id, outcome: Text.optional() }),
  /** Message de l'actionnaire : à tous, à un employé, en réunion de crise ou en réunion de fondation. */
  'shareholder.said': z.object({ text: Text, mode: z.enum(['tous', 'a', 'crise', 'fondation']), to: Id.optional() }),
  'crisis.called': z.object({ reason: Text }),
  'approval.requested': z.object({
    staffing: StaffingSchema.optional(), charter: CharterSchema.optional(), budget: Budget.optional(), taskId: Id.optional(),
    action: Text.optional(), site: Text.optional(), requestId: Id, title: Text, detail: Text, amount: z.number().nonnegative().optional(),
    /** Un employé demande un service pas encore branché : Ayoub le connecte en un clic, ou refuse. */
    service: Id.optional(),
    /** L'appel exact qu'Ayoub valide : le serveur l'exécute tel quel après son accord, jamais l'agent. */
    call: z.object({ service: Id, tool: Id, input: z.record(z.string(), z.unknown()) }).optional(),
  }),
  'approval.answered': z.object({
    amount: z.number().nonnegative().optional(), perDay: z.number().int().positive().optional(), requestId: Id,
    answer: z.enum(['accepte', 'refuse', 'revise']), comment: Text.optional(),
    /** Ayoub a modifié la fiche avant de la confirmer : c'est sa version qui s'applique. */
    modified: z.boolean().optional(), version: z.number().int().min(1).optional(),
  }),
  'login.requested': z.object({ requestId: Id, site: Text, reason: Text, taskId: Id.optional() }),
  /**
   * Ayoub a la main sur le navigateur d'un employé : pour se connecter, ou à tout moment. Rien
   * de ce qu'il fait n'est enregistré ; seuls le début et la fin entrent dans le journal.
   */
  'control.taken': z.object({ site: Text.max(200).optional(), requestId: Id.optional() }),
  'control.returned': z.object({ note: Text.max(400).optional() }),
  /** Un service est branché pour la company : ses outils restent coupés jusqu'à la validation d'Ayoub. */
  'service.connected': z.object({ service: Id, name: Text.max(80), tools: z.number().int().nonnegative() }),
  'service.disconnected': z.object({ service: Id, name: Text.max(80), reason: Text.max(200).optional() }),
  'login.completed': z.object({ requestId: Id, site: Text }),
  /** Temps fort : vient toujours d'un fait mesuré par un connecteur, jamais d'un agent. */
  'milestone.reached': z.object({
    milestoneId: Id,
    kind: z.enum(['premiere-vente', 'vente', 'avis', 'autre']),
    title: Text,
    trophy: Text,
    amount: z.number().nonnegative().optional(),
    metric: z.object({ name: Text, value: z.number(), target: z.number().positive() }).optional(),
  }),
  'engine.paused': z.object({ by: z.enum(['actionnaire', 'budget', 'systeme']), reason: Text.optional() }),
  'engine.resumed': z.object({}),
  /** Une jauge d'un abonnement atteint 100 % : ses employés dorment jusqu'à la remise à zéro. */
  'limit.reached': z.object({ provider: ProviderSchema, window: z.enum(['session', 'semaine']), resetsAt: IsoDate }),
  'limit.reset': z.object({ provider: ProviderSchema }),
  /** Jauges d'un abonnement, comme `/usage` : fenêtre de 5 h et semaine. */
  'quota.updated': z.object({
    provider: ProviderSchema,
    session: z.number().min(0).max(100),
    week: z.number().min(0).max(100),
    sessionResetsAt: IsoDate.nullable(),
    weekResetsAt: IsoDate.nullable(),
  }),
  'day.ended': z.object({ summary: Text }),
  'help.requested': z.object({
    requestId: Id,
    taskId: Id.optional(),
    kind: z.enum(['decision', 'action', 'blocage']),
    question: Text,
    context: Text,
    options: z.array(z.object({ id: Id, label: Text })).min(2).max(4),
    recommended: Id,
    blocked: Text,
  }),
  'help.answered': z.object({ requestId: Id, option: Id.optional(), text: Text }),
} satisfies Record<EventType, z.ZodObject>;

/** Qui porte l'événement : un employé (obligatoire), personne (fait du système ou de l'actionnaire). */
const WITH_AGENT: EventType[] = [
  'task.assigned',
  'task.ended',
  'usage.recorded',
  'skill.updated',
  'decision.closed',
  'task.started',
  'agent.thinking',
  'tool.called',
  'action.done',
  'action.failed',
  'agent.idle',
  'meeting.started',
  'message.said',
  'decision.made',
  'note.sent',
  'aside.started',
  'approval.requested',
  'approval.answered',
  'login.requested',
  'login.completed',
  'control.taken',
  'control.returned',
  'help.requested',
  'help.answered',
  'agent.hired',
  'agent.updated',
  'agent.departed',
];
const WITH_MEETING: EventType[] = ['meeting.started', 'meeting.ended'];

const envelope = {
  id: Id,
  seq: z.number().int().nonnegative(),
  companyId: Id,
  dayId: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  at: IsoDate,
  meetingId: Id.optional(),
  causedBy: Id.optional(),
  proof: ProofSchema.default(null),
};

function eventSchema<T extends EventType>(type: T) {
  return z.object({
    ...envelope,
    type: z.literal(type),
    agentId: WITH_AGENT.includes(type) ? Id : Id.optional(),
    meetingId: WITH_MEETING.includes(type) ? Id : Id.optional(),
    payload: payloads[type],
  });
}

// Le type précis de chaque événement est donné par `BureauEvent` ci-dessous ; le schéma vérifie.
const schemas = EVENT_TYPES.map((t) => eventSchema(t)) as unknown as [z.ZodObject, ...z.ZodObject[]];

export const EventSchema = z
  .discriminatedUnion('type', schemas)
  .superRefine((e, ctx) => {
    // Un temps fort sans preuve n'en est pas un.
    if (e.type === 'milestone.reached' && !e.proof) ctx.addIssue({ code: 'custom', message: 'Un temps fort exige une preuve.' });
    // Une vente sans preuve ne compte pas dans le chiffre d'affaires, et un agent n'en déclare jamais.
    if ((e.type === 'revenue.recorded' || e.type === 'revenue.refunded') && (!e.proof || e.agentId)) ctx.addIssue({ code: 'custom', message: 'Une vente exige une preuve, sans agent.' });
  });

type Payloads = { [K in EventType]: z.infer<(typeof payloads)[K]> };

interface Envelope {
  id: string;
  seq: number;
  companyId: string;
  dayId: string;
  at: string;
  agentId?: string;
  meetingId?: string;
  causedBy?: string;
  proof: Proof | null;
}

export type EventOf<T extends EventType> = Envelope & { type: T; payload: Payloads[T] };
export type BureauEvent = { [K in EventType]: EventOf<K> }[EventType];
export type PayloadOf<T extends EventType> = Payloads[T];

/** Lit et vérifie un événement (le journal vient toujours de l'extérieur de la scène). */
export function parseEvent(raw: unknown): BureauEvent {
  return EventSchema.parse(raw) as unknown as BureauEvent;
}

/** Type de projet et avancement : ils guident les questions et la suggestion d'équipe. */
export const ProjectSchema = z.object({
  type: z.enum(['boutique', 'saas', 'app', 'autre']),
  stage: z.enum(['nouveau', 'existant']),
  /** Précision libre : ce qui est vendu, le problème résolu, les plateformes… */
  detail: z.string().trim().max(400).default(''),
});
export type Project = z.infer<typeof ProjectSchema>;
/**
 * Une company telle que l'interface la connaît : nom, équipe, et si c'est une démonstration.
 * `kind` : `demo` rejoue un faux journal, `archive` se relit sans aucun tour de modèle,
 * `reelle` a son moteur. Chaque company dépend d'une seule structure juridique.
 */
export const CompanyKind = z.enum(['demo', 'archive', 'reelle']);
export type CompanyKind = z.infer<typeof CompanyKind>;
export const CompanySchema = z.object({
  id: Id,
  name: Text,
  team: z.enum(['shop-ecom', 'saas', 'app-mobile']),
  demo: z.boolean(),
  kind: CompanyKind.optional(),
  structureId: Id.optional(),
  /** Précision affichée sur la carte de l'Accueil, par exemple pour une archive. */
  subtitle: z.string().optional(),
  /** Couleur d'accent de la company. Par défaut, celle de l'équipe prête. */
  accent: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
  /** Les employés GPT passent sur Sonnet (journal de l'étape 2). */
  claudeOnly: z.boolean().optional(),
  /** Abonnement unique retenu pour cette équipe. Absent pour les équipes mixtes et les anciennes versions. */
  only: ProviderSchema.optional(),
  /** `journal` : l'équipe vient des événements `agent.hired`. Sinon, de l'équipe prête `team`. */
  roster: z.enum(['template', 'journal']).optional(),
  /** Espace métier, si différent de celui de l'équipe prête. */
  space: z.enum(['colis', 'atelier', 'studio']).optional(),
  /**
   * Créée par le parcours guidé : le nom et l'objectif viennent de la réunion de fondation
   * (`company.founded`). Avant, l'enseigne reste éteinte.
   */
  guided: z.boolean().optional(),
  /** Ce qu'Ayoub a fixé à la création. Aucun agent ne peut le modifier. */
  project: ProjectSchema.optional(),
  objective: ObjectiveSchema.optional(),
  vision: z.string().max(3000).optional(),
  hours: HoursSchema.optional(),
  teamMode: z.enum(['directeur', 'pret', 'perso']).optional(),
  /** Équipe de départ validée à la création : la scène prépare leurs postes d'avance. */
  founders: z.array(MemberSchema).max(8).optional(),
  /** Structure réelle : l'agent administratif a son poste dans les locaux. Déduit par le serveur. */
  admin: z.boolean().optional(),
  /** Comptes qui existaient à la création : leur nom seulement. */
  access: z.array(z.string().max(120)).max(12).optional(),
  /** Test de charge : 3 renforts s'ajoutent à l'équipe. */
  extras: z.boolean().default(false),
});
export type Company = z.infer<typeof CompanySchema>;
export const companyKind = (c: Pick<Company, 'kind' | 'demo'>): CompanyKind => c.kind ?? (c.demo ? 'demo' : 'reelle');

/** Structure juridique : l'entreprise légale qui encaisse l'argent d'une ou plusieurs companies. */
export const StructureSchema = z.object({
  id: Id,
  name: Text,
  holder: Text,
  /** V1 : seule la micro-entreprise est gérée. « Autre » ne suit que le chiffre d'affaires. */
  form: z.enum(['micro', 'autre']).default('micro'),
  siret: z.string().regex(/^\d{14}$/).optional(),
  activity: z.enum(['vente', 'services']),
  liberatory: z.boolean().default(false),
  vat: z.enum(['franchise', 'assujettie']).default('franchise'),
  rhythm: z.enum(['mensuel', 'trimestriel']).default('trimestriel'),
  demo: z.boolean().default(false),
});
export type Structure = z.infer<typeof StructureSchema>;

/** Carte d'une company pour l'Accueil et le sélecteur : état sans contenu du journal. */
export interface CompanyCard {
  /** Ne s'ouvre plus : la copie qu'on peut remettre, s'il y en a une. Ses données ne sont pas touchées. */
  broken?: { backup: string | null };
  /** Événements écrits par une autre version, conservés mais non lus. */
  unread?: number;
  foundationBlocked?: boolean;
  company: Company;
  structure: string;
  open: boolean;
  paused: boolean;
  requests: number;
  vignetteAt: number | null;
}

/** Fichier de journal (démonstration, tests) : la company et ses événements, dans l'ordre. */
export const JournalFileSchema = z.object({
  company: CompanySchema,
  events: z.array(z.unknown()),
});

export function parseJournalFile(raw: unknown): { company: Company; events: BureauEvent[] } {
  const file = JournalFileSchema.parse(raw);
  return { company: file.company, events: file.events.map(parseEvent) };
}
