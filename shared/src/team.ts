/**
 * Équipes prêtes à l'emploi. À la création d'une company, on en choisit une,
 * on la modifie, ou on compose la sienne (étape 3). Tout est en données.
 */
export type Provider = 'claude' | 'gpt';
export const PROVIDER_NAMES = { claude: 'Claude', gpt: 'ChatGPT' };
export type Subscriptions = Record<Provider, boolean>;

/** Un seul compte disponible, ou les deux pour une équipe mixte. */
export function singleProvider({ claude, gpt }: Subscriptions): Provider | undefined {
  return claude === gpt ? undefined : gpt ? 'gpt' : 'claude';
}

export function subscriptionNames(providers: Provider[]) {
  return (['claude', 'gpt'] as const).filter((p) => providers.includes(p)).map((p) => PROVIDER_NAMES[p]).join(' et ');
}
/** Niveau d'un modèle : les équipes mêlent les niveaux selon le poste. */
export type ModelLevel = 'expert' | 'standard' | 'leger';

/**
 * Famille de modèle. Les équipes visent une famille, jamais une version : quand une
 * nouvelle version sort, on ne change que `MODEL_INFO`.
 */
export type ModelFamily =
  | 'fable'
  | 'opus'
  | 'sonnet'
  | 'haiku'
  | 'astra'
  | 'sol'
  | 'terra'
  | 'luna';

export interface ModelInfo {
  provider: Provider;
  level: ModelLevel;
  /** Nom court, affiché sur la pastille. */
  label: string;
  /** Nom complet avec la version, au survol. */
  full: string;
  /** Identifiant envoyé au fournisseur : alias de Claude Code, ou modèle de Codex. */
  id: string;
}

/** Versions en vigueur le 23 décembre 2026. La démo n'appelle aucun de ces modèles. */
export const MODEL_INFO: Record<ModelFamily, ModelInfo> = {
  fable: { provider: 'claude', level: 'expert', label: 'Fable', full: 'Claude Fable 5.2', id: 'fable' },
  opus: { provider: 'claude', level: 'expert', label: 'Opus', full: 'Claude Opus 5.6', id: 'opus' },
  sonnet: { provider: 'claude', level: 'standard', label: 'Sonnet', full: 'Claude Sonnet 5.6', id: 'sonnet' },
  haiku: { provider: 'claude', level: 'leger', label: 'Haiku', full: 'Claude Haiku 5.5', id: 'haiku' },
  astra: { provider: 'gpt', level: 'expert', label: 'GPT Astra', full: 'GPT-6.3 Astra', id: 'gpt-6.3-astra' },
  sol: { provider: 'gpt', level: 'standard', label: 'GPT Sol', full: 'GPT-6.2 Sol', id: 'gpt-6.2-sol' },
  terra: { provider: 'gpt', level: 'standard', label: 'GPT Terra', full: 'GPT-6.1 Terra', id: 'gpt-6.1-terra' },
  luna: { provider: 'gpt', level: 'leger', label: 'GPT Luna', full: 'GPT-6 Luna', id: 'gpt-6-luna' },
};
/** À la création et lors d'une proposition, conserver le niveau du poste et les choix déjà compatibles. */
export function fitModel<T extends { model: ModelFamily }>(member: T, only?: Provider): T {
  const { provider, level } = MODEL_INFO[member.model];
  if (!only || provider === only) return member;
  const model = only === 'gpt'
    ? ({ expert: 'astra', standard: 'sol', leger: 'luna' } as const)[level]
    : ({ expert: 'opus', standard: 'sonnet', leger: 'haiku' } as const)[level];
  return { ...member, model };
}
/** Un modèle du même abonnement, à valider par l'actionnaire. */
export const MODEL_FALLBACK: Record<ModelFamily, ModelFamily> = {
  fable: 'opus', opus: 'sonnet', sonnet: 'haiku', haiku: 'sonnet',
  astra: 'sol', terra: 'sol', sol: 'luna', luna: 'sol',
};
export type HairStyle = 'bob' | 'curly' | 'bun' | 'cap' | 'puffs' | 'short' | 'long';
export type TopStyle = 'blazer' | 'hoodie' | 'sweater' | 'shirt' | 'cardigan';
export type Accessory = 'glasses' | 'headphones' | 'earrings' | 'lanyard' | null;
/** Espace métier : l'objet lié à l'activité, choisi à la création. */
export type BusinessSpace = 'colis' | 'atelier' | 'studio';

/** Apparence d'un employé : tout est original, rien n'est repris d'un jeu ou d'une marque. */
export interface Appearance {
  id: string;
  name: string;
  role: string;
  /** Couleur signature (pastille, sélection). */
  color: string;
  skin: string;
  hair: { style: HairStyle; color: string; accent?: string };
  top: { style: TopStyle; color: string; accent: string };
  bottom: { color: string };
  shoes: { color: string; sole: string };
  accessory: Accessory;
  /** Facteur de taille (silhouette). */
  scale: number;
  /** Largeur d'épaules et de buste. */
  build: number;
  /** Énergie : module la démarche et les gestes. */
  energy: number;
  /** Caractère, en un mot (pour le rôle de l'agent ; l'humeur, elle, change avec les événements). */
  temperament: string;
}

export interface TeamMember extends Appearance {
  /** Mission en une phrase. */
  mission: string;
  model: ModelFamily;
  /** Anime les réunions et tranche ; a son propre bureau fermé. */
  lead?: boolean;
}

export type TeamId = 'shop-ecom' | 'saas' | 'app-mobile';

export interface TeamTemplate {
  id: TeamId;
  /** Nom de l'équipe, tel qu'affiché au choix. */
  label: string;
  /** Nom de la company de démonstration (enseigne). */
  demoCompany: string;
  accent: string;
  businessSpace: BusinessSpace;
  members: TeamMember[];
}

export const TEAM_TEMPLATES: TeamTemplate[] = [
  {
    id: 'shop-ecom',
    label: 'Shop e-commerce',
    demoCompany: 'Coffret & Co',
    accent: '#7c8cf8',
    businessSpace: 'colis',
    members: [
      {
        id: 'agt_nora',
        name: 'Nora',
        role: 'Directrice',
        mission: 'Anime les réunions, tranche et répartit le travail.',
        model: 'opus',
        lead: true,
        color: '#7c8cf8',
        skin: '#e2b08c',
        hair: { style: 'bob', color: '#2a1c19' },
        top: { style: 'blazer', color: '#3b4777', accent: '#f3ede4' },
        bottom: { color: '#2d2f3d' },
        shoes: { color: '#262229', sole: '#3a3540' },
        accessory: 'glasses',
        scale: 1.0,
        build: 1.0,
        energy: 0.35,
        temperament: 'concentrée',
      },
      {
        id: 'agt_samir',
        name: 'Samir',
        role: 'Marketing',
        mission: 'Construit l’offre, les messages et les campagnes.',
        model: 'sol',
        color: '#ff7b54',
        skin: '#a8714b',
        hair: { style: 'curly', color: '#1b1311' },
        top: { style: 'hoodie', color: '#ff7b54', accent: '#f6efe6' },
        bottom: { color: '#3b5a86' },
        shoes: { color: '#f4efe6', sole: '#ff7b54' },
        accessory: 'headphones',
        scale: 1.04,
        build: 1.06,
        energy: 0.85,
        temperament: 'enthousiaste',
      },
      {
        id: 'agt_lila',
        name: 'Lila',
        role: 'Produit',
        mission: 'Décide de ce qu’on vend et écoute les retours clients.',
        model: 'sonnet',
        color: '#2bb3a0',
        skin: '#f0cbb0',
        hair: { style: 'bun', color: '#8c4a28', accent: '#e9b949' },
        top: { style: 'sweater', color: '#2a9d8f', accent: '#21877b' },
        bottom: { color: '#e5b44b' },
        shoes: { color: '#7b4a34', sole: '#4a2c20' },
        accessory: 'earrings',
        scale: 0.97,
        build: 0.94,
        energy: 0.6,
        temperament: 'curieuse',
      },
      {
        id: 'agt_hugo',
        name: 'Hugo',
        role: 'Digital',
        mission: 'Tient la boutique, les pages et le suivi des chiffres.',
        model: 'terra',
        color: '#76c45d',
        skin: '#efc3a2',
        hair: { style: 'cap', color: '#b98146', accent: '#2f3b55' },
        top: { style: 'shirt', color: '#6cbf58', accent: '#f4efe6' },
        bottom: { color: '#cbb995' },
        shoes: { color: '#3b3a40', sole: '#f4efe6' },
        accessory: null,
        scale: 1.01,
        build: 1.0,
        energy: 0.5,
        temperament: 'tranquille',
      },
      {
        id: 'agt_ines',
        name: 'Inès',
        role: 'Alternante',
        mission: 'Fait les recherches et les petites tâches, pose les questions naïves.',
        model: 'haiku',
        color: '#ffc23c',
        skin: '#7a4a31',
        hair: { style: 'puffs', color: '#18110f' },
        top: { style: 'cardigan', color: '#ffc23c', accent: '#fbf6ee' },
        bottom: { color: '#6c5a8e' },
        shoes: { color: '#f07ca0', sole: '#fbf6ee' },
        accessory: 'lanyard',
        scale: 0.94,
        build: 0.95,
        energy: 0.75,
        temperament: 'motivée',
      },
    ],
  },
  {
    id: 'saas',
    label: 'SaaS',
    demoCompany: 'Facturo',
    accent: '#3fb6a8',
    businessSpace: 'atelier',
    members: [
      {
        id: 'agt_karim',
        name: 'Karim',
        role: 'Directeur',
        mission: 'Fixe le cap, anime les réunions et arbitre les priorités.',
        model: 'opus',
        lead: true,
        color: '#3fb6a8',
        skin: '#c98d62',
        hair: { style: 'short', color: '#1d1512' },
        top: { style: 'blazer', color: '#3a3f4a', accent: '#f3ede4' },
        bottom: { color: '#2b2e36' },
        shoes: { color: '#262229', sole: '#3a3540' },
        accessory: null,
        scale: 1.03,
        build: 1.04,
        energy: 0.4,
        temperament: 'posé',
      },
      {
        id: 'agt_lea',
        name: 'Léa',
        role: 'Produit',
        mission: 'Priorise les fonctionnalités à partir des retours utilisateurs.',
        model: 'sol',
        color: '#e0a93b',
        skin: '#f3d1b8',
        hair: { style: 'long', color: '#9b5a33' },
        top: { style: 'sweater', color: '#e0a93b', accent: '#c98f2a' },
        bottom: { color: '#3a4a6b' },
        shoes: { color: '#5a3b2e', sole: '#3a281f' },
        accessory: 'glasses',
        scale: 0.97,
        build: 0.95,
        energy: 0.55,
        temperament: 'curieuse',
      },
      {
        id: 'agt_malik',
        name: 'Malik',
        role: 'Développeur',
        mission: 'Livre les fonctionnalités et garde le produit stable.',
        model: 'opus',
        color: '#6a7bff',
        skin: '#7e5236',
        hair: { style: 'curly', color: '#140e0c' },
        top: { style: 'hoodie', color: '#4a5bd4', accent: '#f6efe6' },
        bottom: { color: '#2f2f38' },
        shoes: { color: '#f4efe6', sole: '#4a5bd4' },
        accessory: 'headphones',
        scale: 1.02,
        build: 1.02,
        energy: 0.6,
        temperament: 'dans sa bulle',
      },
      {
        id: 'agt_chloe',
        name: 'Chloé',
        role: 'Growth',
        mission: 'Fait venir des essais gratuits et les transforme en abonnés.',
        model: 'terra',
        color: '#e05a6a',
        skin: '#f0c4a4',
        hair: { style: 'bun', color: '#c79a5a', accent: '#e05a6a' },
        top: { style: 'cardigan', color: '#e05a6a', accent: '#fbf6ee' },
        bottom: { color: '#2d3a4f' },
        shoes: { color: '#f4efe6', sole: '#e05a6a' },
        accessory: 'earrings',
        scale: 0.96,
        build: 0.94,
        energy: 0.8,
        temperament: 'enthousiaste',
      },
      {
        id: 'agt_yanis',
        name: 'Yanis',
        role: 'Support',
        mission: 'Répond aux clients et remonte ce qui bloque.',
        model: 'haiku',
        color: '#4fbf9f',
        skin: '#c48a62',
        hair: { style: 'cap', color: '#2a1a12', accent: '#2f6f66' },
        top: { style: 'shirt', color: '#4fbf9f', accent: '#f6efe6' },
        bottom: { color: '#c9c2b4' },
        shoes: { color: '#2b2b33', sole: '#f4efe6' },
        accessory: 'lanyard',
        scale: 0.98,
        build: 1.0,
        energy: 0.7,
        temperament: 'serviable',
      },
    ],
  },
  {
    id: 'app-mobile',
    label: 'App mobile',
    demoCompany: 'Petit Pas',
    accent: '#f2994a',
    businessSpace: 'studio',
    members: [
      {
        id: 'agt_sofia',
        name: 'Sofia',
        role: 'Directrice',
        mission: 'Tient la vision de l’app, anime les réunions et tranche.',
        model: 'opus',
        lead: true,
        color: '#b0608a',
        skin: '#e6b48f',
        hair: { style: 'long', color: '#17110f' },
        top: { style: 'blazer', color: '#7a3e5c', accent: '#f3ede4' },
        bottom: { color: '#2a2430' },
        shoes: { color: '#2a2430', sole: '#433848' },
        accessory: 'earrings',
        scale: 1.0,
        build: 0.98,
        energy: 0.45,
        temperament: 'déterminée',
      },
      {
        id: 'agt_adam',
        name: 'Adam',
        role: 'Designer',
        mission: 'Dessine les écrans et rend l’app simple à prendre en main.',
        model: 'terra',
        color: '#3f9f86',
        skin: '#f1cbb0',
        hair: { style: 'short', color: '#6b4a2f' },
        top: { style: 'sweater', color: '#2f6f5e', accent: '#265b4d' },
        bottom: { color: '#d8cdb8' },
        shoes: { color: '#3a3a40', sole: '#f4efe6' },
        accessory: 'glasses',
        scale: 1.02,
        build: 1.0,
        energy: 0.5,
        temperament: 'inspiré',
      },
      {
        id: 'agt_mehdi',
        name: 'Mehdi',
        role: 'Développeur mobile',
        mission: 'Code l’app iOS et Android, et publie les mises à jour.',
        model: 'opus',
        color: '#f2994a',
        skin: '#b67a52',
        hair: { style: 'curly', color: '#1b1311' },
        top: { style: 'hoodie', color: '#2c2f3a', accent: '#f2994a' },
        bottom: { color: '#3b5a86' },
        shoes: { color: '#f4efe6', sole: '#f2994a' },
        accessory: 'headphones',
        scale: 1.04,
        build: 1.05,
        energy: 0.65,
        temperament: 'concentré',
      },
      {
        id: 'agt_camille',
        name: 'Camille',
        role: 'Growth & ASO',
        mission: 'Fait monter l’app dans les stores et soigne les avis.',
        model: 'sol',
        color: '#5aa9e6',
        skin: '#f2c9a8',
        hair: { style: 'bob', color: '#d9a35b' },
        top: { style: 'shirt', color: '#5aa9e6', accent: '#f6efe6' },
        bottom: { color: '#3b3045' },
        shoes: { color: '#3b3045', sole: '#5a4a60' },
        accessory: null,
        scale: 0.97,
        build: 0.95,
        energy: 0.75,
        temperament: 'motivée',
      },
      {
        id: 'agt_theo',
        name: 'Théo',
        role: 'Support & avis',
        mission: 'Répond aux utilisateurs et transmet les bugs signalés.',
        model: 'haiku',
        color: '#9d7cf0',
        skin: '#8a5a3c',
        hair: { style: 'cap', color: '#1d1412', accent: '#9d7cf0' },
        top: { style: 'cardigan', color: '#9d7cf0', accent: '#f6efe6' },
        bottom: { color: '#c9c2b4' },
        shoes: { color: '#f4efe6', sole: '#9d7cf0' },
        accessory: 'lanyard',
        scale: 0.95,
        build: 0.96,
        energy: 0.7,
        temperament: 'attentif',
      },
    ],
  },
];

/** Renforts du test de charge (8 agents) : jamais présentés comme une vraie équipe. */
export const LOAD_TEST_EXTRAS: TeamMember[] = [
  {
    id: 'agt_test_zoe',
    name: 'Zoé',
    role: 'Renfort (test)',
    mission: 'Test de charge.',
    model: 'haiku',
    color: '#e36b7a',
    skin: '#f2c9a8',
    hair: { style: 'long', color: '#c0703f' },
    top: { style: 'blazer', color: '#c9505f', accent: '#f6efe6' },
    bottom: { color: '#3b3045' },
    shoes: { color: '#3b3045', sole: '#5a4a60' },
    accessory: 'earrings',
    scale: 0.98,
    build: 0.96,
    energy: 0.55,
    temperament: 'test',
  },
  {
    id: 'agt_test_rayan',
    name: 'Rayan',
    role: 'Renfort (test)',
    mission: 'Test de charge.',
    model: 'luna',
    color: '#4fbf9f',
    skin: '#9b6b47',
    hair: { style: 'short', color: '#1a1210' },
    top: { style: 'hoodie', color: '#3d8f7a', accent: '#f6efe6' },
    bottom: { color: '#2f3b55' },
    shoes: { color: '#2b2b33', sole: '#f4efe6' },
    accessory: null,
    scale: 1.02,
    build: 1.02,
    energy: 0.7,
    temperament: 'test',
  },
  {
    id: 'agt_test_jade',
    name: 'Jade',
    role: 'Renfort (test)',
    mission: 'Test de charge.',
    model: 'haiku',
    color: '#9d7cf0',
    skin: '#e8b996',
    hair: { style: 'puffs', color: '#3a2418' },
    top: { style: 'sweater', color: '#8f74d9', accent: '#7a62c2' },
    bottom: { color: '#c9c2b4' },
    shoes: { color: '#f4efe6', sole: '#9d7cf0' },
    accessory: 'glasses',
    scale: 0.95,
    build: 0.95,
    energy: 0.6,
    temperament: 'test',
  },
];

export function teamTemplate(id: TeamId): TeamTemplate {
  const t = TEAM_TEMPLATES.find((x) => x.id === id);
  if (!t) throw new Error(`Équipe inconnue : ${id}`);
  return t;
}
