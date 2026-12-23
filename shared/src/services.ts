/**
 * Catalogue des services. L'utilisateur choisit un service et clique sur « Connecter » : il ne
 * voit jamais le mot MCP ni une adresse. Chaque fiche dit ce que le service permet, comment s'y
 * connecter et sous quelles conditions. Un service n'est présenté comme éprouvé qu'après un
 * essai réussi de bout en bout par Bureau (`tested`).
 */
/** `app` : une API officielle, avec l'app privée que le titulaire crée chez la plateforme. */
export type ServiceAuth = 'aucune' | 'oauth' | 'cle' | 'app';

export interface ServiceDef {
  id: string;
  name: string;
  /** Ce que le service permet à l'équipe, en une phrase. */
  description: string;
  auth: ServiceAuth;
  /** Serveur MCP officiel du service (voie préférée). */
  url?: string;
  /** Page où créer l'app ou la clé. */
  link?: string;
  /** Identifiants de l'app, saisis dans des champs protégés (voie `app`). */
  fields?: { name: string; label: string }[];
  /** Ce que le titulaire fait une fois chez la plateforme, dans l'ordre. */
  steps?: string[];
  /** Le service publie des photos : un dépôt de fichiers s'affiche sur sa carte. */
  photos?: boolean;
  /** Où créer la clé, pour une connexion par clé. */
  keyHelp?: string;
  /** Conditions de la plateforme, relues et datées. */
  conditions?: { text: string; source: string; date: string };
  /** Essai réussi de bout en bout par Bureau, sur un compte de test. Sans date : « Pas encore essayé ». */
  tested?: string;
}

export const SERVICES: ServiceDef[] = [
  {
    id: 'tiktok-shop',
    name: 'TikTok Shop',
    description: 'Préparer, publier et mettre à jour les produits, leurs prix et leur stock, et relever les ventes.',
    auth: 'app',
    link: 'https://partner.tiktokshop.com/',
    fields: [
      { name: 'app_key', label: 'App Key' },
      { name: 'app_secret', label: 'App Secret' },
      { name: 'service_id', label: 'Service ID' },
    ],
    steps: [
      'Avoir une boutique TikTok Shop activée.',
      'S’inscrire au Partner Center avec le même e-mail que la boutique, comme développeur interne (« Seller in-house developer »).',
      'Créer une app « Custom » pour la France, avec les droits Product Basic, Product Modify, Order Information, Logistics Basic et Shop Authorized Information. Ajouter Return & Refund Basic pour déduire les remboursements, et Customer Service pour repérer les messages sans réponse.',
      'Mettre l’adresse de retour indiquée ci-dessous dans « Redirect URL ».',
      'Copier ici l’App Key, l’App Secret et le Service ID, puis autoriser avec le compte principal de la boutique.',
    ],
    photos: true,
    conditions: {
      text:
        'Bureau passe par l’API officielle, avec une app privée limitée à ta boutique. Les conditions des développeurs ne disent rien de l’IA, mais traitent les données de l’API comme confidentielles : ' +
        'les noms, adresses et messages des acheteurs ne vont donc à aucun employé. TikTok interdit l’accès automatisé à ses sites sans son accord écrit : le navigateur de l’équipe y reste fermé, sauf si tu acceptes le risque dans « Sites du navigateur ».',
      source: 'https://seller-fr.tiktok.com/university/essay?knowledge_id=8802234122356497&identity=1',
      date: '2026-12-22',
    },
  },
  {
    id: 'stripe',
    name: 'Stripe',
    description: 'Lire les paiements, les clients et les abonnements. Toute écriture attend ton accord.',
    auth: 'oauth',
    url: 'https://mcp.stripe.com',
    conditions: {
      text: 'Commencer par un bac à sable. À partir du 11 janvier 2027, le MCP de Stripe n’accepte que l’OAuth ou une clé d’agent.',
      source: 'https://docs.stripe.com/mcp',
      date: '2026-12-21',
    },
  },
  {
    id: 'sentry',
    name: 'Sentry',
    description: 'Lire les erreurs d’une app ou d’un site et en trouver la cause.',
    auth: 'oauth',
    url: 'https://mcp.sentry.dev/mcp',
  },
  {
    id: 'github',
    name: 'GitHub',
    description: 'Lire le code, ouvrir des tickets et des demandes de fusion. C’est toi qui fusionnes.',
    auth: 'cle',
    url: 'https://api.githubcopilot.com/mcp/',
    keyHelp:
      'Crée un jeton « fine-grained » limité au seul dépôt de la company (github.com → Settings → Developer settings → Personal access tokens), puis colle-le ici.',
  },
  {
    id: 'deepwiki',
    name: 'DeepWiki',
    description: 'Comprendre un projet de code public : sa structure et ses choix.',
    auth: 'aucune',
    url: 'https://mcp.deepwiki.com/mcp',
    tested: '2026-12-21',
  },
];

export function serviceOf(id: string) {
  return SERVICES.find((s) => s.id === id);
}

/**
 * Sites dont les conditions interdisent l'accès automatisé. Ils restent fermés aux employés tant que
 * le titulaire du compte n'a pas accepté le risque lui-même : la plateforme peut suspendre le compte.
 */
export const NO_AUTOMATION = ['tiktok.com', 'tiktokshop.com', 'tiktokglobalshop.com'];
export const automationForbidden = (host: string) => NO_AUTOMATION.some((d) => host === d || host.endsWith('.' + d));
