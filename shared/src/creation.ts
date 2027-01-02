import { z } from 'zod';
import { DayZeroSchema, HoursSchema, MemberSchema, ObjectiveSchema, ProjectSchema, ProviderSchema, StructureSchema, type Project } from './events.ts';
import { MODEL_INFO, teamTemplate, type BusinessSpace, type ModelFamily, type TeamId, type TeamMember } from './team.ts';

/**
 * Parcours de création d'une company, en données : questions selon le type de projet et son
 * avancement, suggestion d'équipe, et schéma de la demande envoyée au serveur.
 */
export const MAX_MEMBERS = 8;

export const PROJECT_TYPES: { id: Project['type']; label: string; hint: string; team: TeamId }[] = [
  { id: 'boutique', label: 'Boutique en ligne', hint: 'Vendre des produits : Shopify, TikTok Shop, Etsy…', team: 'shop-ecom' },
  { id: 'saas', label: 'SaaS', hint: 'Un logiciel en ligne vendu par abonnement', team: 'saas' },
  { id: 'app', label: 'Application mobile', hint: 'Une app iOS ou Android', team: 'app-mobile' },
  { id: 'autre', label: 'Autre projet', hint: 'Un service, du contenu, une activité en ligne…', team: 'shop-ecom' },
];

/** Les questions changent avec le type de projet et son avancement. */
export function questions(p: Pick<Project, 'type' | 'stage'>) {
  const detail = {
    boutique: 'Que vends-tu, et à qui ?',
    saas: 'Quel problème le logiciel résout-il, et pour qui ?',
    app: 'Que fait l’app, sur quelles plateformes ?',
    autre: 'Décris l’activité en deux phrases.',
  }[p.type];
  const dayZero =
    p.stage === 'existant'
      ? {
          boutique: 'Produits, ventes, clients, fournisseurs, ce qui a marché ou non.',
          saas: 'Utilisateurs, abonnés, revenus mensuels, retours, feuille de route.',
          app: 'Installations, notes dans les stores, versions publiées, retours.',
          autre: 'Clients, chiffres, historique, ce qui a marché ou non.',
        }[p.type]
      : null;
  const metrics = {
    boutique: ['Ventes', 'Chiffre d’affaires mensuel (€)', 'Commandes'],
    saas: ['Abonnés payants', 'Revenu mensuel (€)', 'Essais gratuits'],
    app: ['Installations', 'Utilisateurs actifs', 'Note moyenne'],
    autre: ['Clients', 'Chiffre d’affaires mensuel (€)', 'Inscriptions'],
  }[p.type];
  return { detail, dayZero, metrics };
}

const LEAD_EXISTING = 'Reprend l’existant, mesure la situation, anime les réunions et tranche.';
/** Missions adaptées à un projet existant : on part des clients et des chiffres. */
const EXISTING: Partial<Record<string, { role?: string; mission: string }>> = {
  agt_samir: { mission: 'Relance les clients existants et fait mieux vendre ce qui marche déjà.' },
  agt_lila: { mission: 'Analyse les ventes et les retours clients pour faire évoluer l’offre.' },
  agt_hugo: { mission: 'Optimise la boutique existante et suit les chiffres chaque jour.' },
  agt_ines: { role: 'Service client', mission: 'Répond aux clients existants et remonte les retours.' },
  agt_lea: { mission: 'Priorise à partir des retours des utilisateurs actuels.' },
  agt_malik: { mission: 'Stabilise le code existant, puis livre les fonctionnalités prioritaires.' },
  agt_chloe: { mission: 'Fait progresser la conversion des essais et réduit les départs.' },
  agt_adam: { mission: 'Améliore les écrans existants à partir des avis et des usages.' },
  agt_mehdi: { mission: 'Reprend le code de l’app, corrige les bugs et publie les mises à jour.' },
  agt_camille: { mission: 'Améliore la fiche dans les stores et la note moyenne.' },
};
/** Sans utilisateurs, pas encore de support : le poste viendra avec les premiers clients. */
const NOT_YET = new Set(['agt_yanis', 'agt_theo']);

/** Équipe générique d'un « autre projet », sur les apparences de l'équipe boutique. */
function generic(): TeamMember[] {
  const base = teamTemplate('shop-ecom').members;
  const people: [string, string, string, ModelFamily][] = [
    ['Yasmine', 'Directrice', 'Fixe le cap, anime les réunions et tranche.', 'opus'],
    ['Ilyes', 'Produit', 'Définit l’offre à partir des besoins des clients.', 'sol'],
    ['Jade', 'Marketing', 'Fait connaître l’activité et attire les premiers clients.', 'terra'],
    ['Noé', 'Assistant', 'Fait les recherches et les petites tâches.', 'haiku'],
  ];
  return people.map(([name, role, mission, model], i) => ({
    ...base[i]!,
    id: memberId(name, []),
    name,
    role,
    mission,
    model,
    lead: i === 0 ? true : undefined,
  }));
}

/** L'équipe suggérée, adaptée au type de projet et à son avancement. */
export function suggestTeam(p: Pick<Project, 'type' | 'stage'>): TeamMember[] {
  if (p.type === 'autre') return generic();
  const t = teamTemplate(PROJECT_TYPES.find((x) => x.id === p.type)!.team);
  return t.members
    .filter((m) => p.stage === 'existant' || !NOT_YET.has(m.id))
    .map((m) => {
      if (p.stage !== 'existant') return { ...m };
      if (m.lead) return { ...m, mission: LEAD_EXISTING };
      const change = EXISTING[m.id];
      return change ? { ...m, ...change } : { ...m };
    });
}
export function spaceOf(p: Pick<Project, 'type'>): BusinessSpace {
  return teamTemplate(PROJECT_TYPES.find((x) => x.id === p.type)!.team).businessSpace;
}

/** Postes à ajouter dans une équipe personnalisée, avec le modèle conseillé par les règles. */
export const ROLE_PRESETS: { role: string; mission: string; model: ModelFamily }[] = [
  { role: 'Marketing', mission: 'Construit l’offre, les messages et les campagnes.', model: 'sol' },
  { role: 'Produit', mission: 'Décide de ce qu’on fait à partir des retours.', model: 'sonnet' },
  { role: 'Développeur', mission: 'Livre les fonctionnalités et garde le produit stable.', model: 'opus' },
  { role: 'Growth', mission: 'Fait venir des utilisateurs et les transforme en clients.', model: 'terra' },
  { role: 'Designer', mission: 'Dessine les écrans et les visuels.', model: 'terra' },
  { role: 'Support', mission: 'Répond aux clients et remonte ce qui bloque.', model: 'haiku' },
  { role: 'Assistant', mission: 'Fait les recherches et les petites tâches.', model: 'haiku' },
];

/** Identifiant stable d'un employé, unique dans sa company. */
export function memberId(name: string, taken: string[]) {
  const base =
    'agt_' +
    (name
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 30) || 'employe');
  let id = base,
    n = 2;
  while (taken.includes(id)) id = base + '_' + n++;
  return id;
}

/** Demande de création : tout ce que le parcours a collecté. Le serveur la revalide. */
export const CreationSchema = z
  .object({
    name: z.string().trim().min(2).max(40),
    accent: z.string().regex(/^#[0-9a-f]{6}$/i),
    structure: z.union([z.object({ id: z.string().min(1) }), z.object({ create: StructureSchema.omit({ id: true, demo: true }) })]),
    project: ProjectSchema,
    dayZero: DayZeroSchema.optional(),
    objective: ObjectiveSchema,
    vision: z.string().trim().max(3000).default(''),
    hours: HoursSchema,
    /** Comptes qui existent déjà : seulement leur nom, jamais d'identifiant. */
    access: z.array(z.string().trim().min(1).max(120)).max(12).default([]),
    teamMode: z.enum(['directeur', 'pret', 'perso']),
    only: ProviderSchema.optional(),
    members: z.array(MemberSchema).min(1).max(MAX_MEMBERS),
    start: z.boolean().default(true),
  })
  .superRefine((c, ctx) => {
    const leads = c.members.filter((m) => m.lead);
    if (leads.length !== 1) ctx.addIssue({ code: 'custom', message: 'Une seule direction.' });
    if (new Set(c.members.map((m) => m.id)).size !== c.members.length) ctx.addIssue({ code: 'custom', message: 'Identifiants en double.' });
    if (c.teamMode === 'directeur' && c.members.length !== 1) ctx.addIssue({ code: 'custom', message: 'Directeur seul.' });
    if (c.project.stage === 'nouveau' && c.dayZero && (c.dayZero.text || c.dayZero.files.length))
      ctx.addIssue({ code: 'custom', message: 'Le point de départ concerne un projet existant.' });
  });
export type Creation = z.infer<typeof CreationSchema>;

/** Fournisseur de chaque employé : sert à l'estimation et à l'affichage du parcours. */
export const providerOf = (m: Pick<TeamMember, 'model'>) => MODEL_INFO[m.model].provider;

// ---------------------------------------------------------------------------
// Parcours guidé (étape 3.5) : une phrase et le type de produit, puis la réunion de fondation
// ---------------------------------------------------------------------------
export type GuidedType = 'boutique' | 'saas' | 'app';
export const GUIDED_TYPES: { id: GuidedType; label: string; hint: string }[] = [
  { id: 'app', label: 'Application mobile', hint: 'iOS ou Android' },
  { id: 'saas', label: 'SaaS', hint: 'Un logiciel en ligne, par abonnement' },
  { id: 'boutique', label: 'Boutique en ligne', hint: 'Shopify, TikTok Shop, Etsy…' },
];

/** Le lien reste une référence. Refuser les identifiants, même dans une URL signée ou encodée. */
const productLink = z
  .url({ protocol: /^https?$/ })
  .max(400)
  .regex(/^https?:\/\/[^\s@/\\?#]+(?:[/?#][^\s\\]*)?$/i)
  .refine((link) => {
    try {
      const decoded = decodeURIComponent(link);
      return !/[?&#](?:[^?&#=]*[-_])?(?:key|code|token|signature|sig|auth|password|secret|credential)=/i.test(decoded);
    } catch {
      return false;
    }
  });

/** Demande du parcours guidé. Tout le reste est proposé par la direction, puis validé par Ayoub. */
export const GuidedSchema = z
  .object({
    guided: z.literal(true),
    only: ProviderSchema.optional(),
    pitch: z.string().trim().min(3).max(300),
    type: z.enum(['boutique', 'saas', 'app']),
    stage: z.enum(['nouveau', 'existant']),
    dayZero: DayZeroSchema.extend({
      links: z.array(productLink).max(1).default([]),
    }).optional(),
  })
  .strict()
  .refine((g) => !g.dayZero || g.stage === 'existant');
export type Guided = z.infer<typeof GuidedSchema>;

/** Exemple affiché dans le champ, selon le type et l'avancement. */
export function pitchExample(type: GuidedType, stage: Project['stage']) {
  if (stage === 'existant')
    return {
      app: 'Mon app aide les conducteurs de voitures électriques à planifier leurs recharges. 200 abonnés payants.',
      saas: 'Mon logiciel de facturation pour artisans compte 80 abonnés. Je veux plus d’essais convertis.',
      boutique: 'Ma boutique Shopify vend des bougies artisanales, une quarantaine de commandes par mois.',
    }[type];
  return {
    app: 'Une app qui aide les parents à suivre le sommeil de leur bébé.',
    saas: 'Un logiciel qui prépare les devis des artisans du bâtiment en deux minutes.',
    boutique: 'Une boutique de lanternes faites main, vendues sur TikTok Shop.',
  }[type];
}

/** Les postes que la direction peut ouvrir dès la fondation : l'équipe prête, adaptée à l'avancement. */
export function candidatesOf(p: Pick<Project, 'type' | 'stage'>) {
  return suggestTeam(p).slice(1);
}

/**
 * Ce que l'équipe sait faire aujourd'hui, sans connecteur : la direction ne promet rien d'autre.
 * Les accès arrivent avec l'étape 4.
 */
/** Ce que l'équipe sait faire sans aucun compte : éprouvé à l'étape 4 (recherche web, navigateur en lecture). */
export const CAPABILITIES_NOW = [
  'Chercher sur le web et lire des pages publiques, sources à l’appui',
  'Rédiger des brouillons dans Bureau : analyses, plans, textes et fiches produits',
  'Se réunir, décider, et te soumettre les choix importants, le budget et les accès',
];
export const ACCESS_LATER: Record<GuidedType, string[]> = {
  boutique: [
    'Relever les commandes et le chiffre d’affaires prouvé (à venir)',
    'TikTok Shop : préparer et publier les produits, suivre les ventes. Chaque écriture attend ton accord',
    'TikTok Ads ou Meta Ads : des publicités, chacune validée par toi (à venir)',
  ],
  saas: [
    'Stripe : relever les abonnements et le chiffre d’affaires',
    'GitHub : livrer du code par demande de fusion, que tu valides',
    'Sentry : lire les erreurs et proposer des correctifs',
  ],
  app: [
    'App Store Connect et Play Console : installations, avis et ventes (à venir)',
    'GitHub : livrer les mises à jour par demande de fusion, que tu valides',
    'Sentry : lire les erreurs et proposer des correctifs',
  ],
};
