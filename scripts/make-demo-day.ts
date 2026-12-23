/**
 * DÉMO — écrit `shared/demo/demo-day.json` : la journée de Coffret & Co, racontée par
 * son journal. Aucun de ces événements ne vient d'un vrai agent.
 *   node scripts/make-demo-day.ts
 *
 * Le scénario est écrit ici sous une forme lisible ; le script numérote les événements,
 * date chacun, vérifie le tout avec le schéma de `shared`, et écrit deux variantes :
 * l'équipe de 5 (`demo-day.json`) et le test de charge à 8 (`demo-day-8.json`).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { EVENT_TYPES, parseJournalFile, teamTemplate, type Company, type EventType } from '../shared/src/index.ts';

const DAY = '2026-12-17';
const TZ = '+01:00';
const COMPANY_ID = 'cmp_coffret';

const A = {
  nora: 'agt_nora',
  samir: 'agt_samir',
  lila: 'agt_lila',
  hugo: 'agt_hugo',
  ines: 'agt_ines',
  emma: 'agt_emma',
} as const;
const TEAM = [A.nora, A.samir, A.lila, A.hugo, A.ines];

/** Emma, recrutée en mission temporaire après la première vente (cahier des charges, « Je vois l'équipe grandir »). */
const EMMA = {
  ...teamTemplate('app-mobile').members.find((m) => m.name === 'Camille')!,
  id: A.emma,
  name: 'Emma',
  role: 'Service client',
  mission: 'Répond aux clientes en moins de deux heures pendant la vente du jour.',
  model: 'haiku' as const,
  temperament: 'patiente',
  lead: undefined,
};
const HUGO = teamTemplate('shop-ecom').members.find((m) => m.id === A.hugo)!;
/** Changements d'équipe : seulement dans la journée de l'équipe de 5. Le test de charge reste à 8. */
function staffingSteps(): Step[] {
  const staffing = {
    staffingId: 's-emma',
    version: 1,
    kind: 'embauche',
    member: EMMA,
    need: 'Depuis la première vente, Inès reçoit six messages clients en une heure en plus du questionnaire. Les réponses dépassent deux heures.',
    duration: { temporary: true, until: DAY, criterion: 'Fin de la vente du jour' },
    expected: 'Chaque cliente reçoit une réponse en moins de deux heures',
    measure: 'Délai de première réponse dans la messagerie',
    review: DAY,
    access: ['Messagerie de la boutique, en écriture'],
    quota: 'Haiku, une dizaine de tours dans l’après-midi',
    estimate: { provider: 'claude', tokensPerTurn: 6000, turnsPerDay: 8, measured: false },
    spend: 0,
  };
  return [
    ['15:25:00', 'note.sent', 'ines', { to: [A.nora], text: 'Six messages clients depuis la vente. Je n’arrive plus à suivre en plus du questionnaire.' }],
    ['15:32:00', 'approval.requested', 'nora', { requestId: 'r-emma', staffing, title: 'Recruter Emma · Service client', detail: staffing.need, amount: 0 }],
    ['15:36:00', 'approval.answered', 'nora', { requestId: 'r-emma', answer: 'accepte', version: 1 }],
    ['15:36:10', 'agent.hired', 'emma', { member: EMMA, origin: 'demande', requestId: 'r-emma' }],
    ['15:37:00', 'aside.started', 'nora', { asideId: 'a-emma', with: [A.emma], where: 'poste', topic: 'Accueil d’Emma : répondre aux clientes en moins de deux heures' }],
    ['15:37:25', 'message.said', 'nora', { asideId: 'a-emma', text: 'Bienvenue Emma ! Six clientes attendent une réponse, la plus ancienne depuis une heure.', to: [A.emma] }],
    ['15:37:50', 'message.said', 'emma', { asideId: 'a-emma', text: 'Merci Nora. Je commence par la plus ancienne et je garde le ton de la marque.', to: [A.nora], mood: 'ravi' }],
    ['15:38:15', 'message.said', 'nora', { asideId: 'a-emma', text: 'Parfait. Aucun geste commercial sans l’accord d’Ayoub.', to: [A.emma] }],
    ['15:38:35', 'message.said', 'emma', { asideId: 'a-emma', text: 'Entendu, je te signale tout ce qui sort de là.', to: [A.nora] }],
    ['15:38:50', 'aside.ended', 'nora', { asideId: 'a-emma', outcome: 'Emma répond aux six clientes, sans geste commercial.' }],
    ['15:39:00', 'task.started', 'emma', { taskId: 't-emma-1', title: 'Répondre aux messages clients', kind: 'support', screen: doc('Messages clients', '6 en attente', 'Plus ancien : 1 h 05', 'Ton : chaleureux, sans promesse') }],
    ['15:50:00', 'tool.called', 'emma', { tool: 'shopify.inbox', label: 'Boutique · messagerie', screen: { kind: 'boutique', title: 'Messagerie', lines: ['6 conversations', '4 réponses envoyées', 'Délai moyen : 48 min'] } }],
    ['16:05:00', 'action.done', 'emma', { taskId: 't-emma-1', title: 'Six clientes ont reçu une réponse' }, { proof: { kind: 'id', value: 'Messagerie · 6 conversations', label: 'Conversations répondues' } }],
    ['16:07:00', 'agent.idle', 'emma', { reason: 'Plus aucun message en attente.' }],
    // Après le compliment d'Ayoub, la mission de Hugo comprend les vidéos.
    ['16:21:00', 'agent.updated', 'hugo', { member: { ...HUGO, mission: 'Tient la boutique, les pages, les chiffres et les vidéos.' } }],
    ['17:04:00', 'agent.departed', 'emma', { reason: 'Fin de la mission temporaire validée : la vente du jour est terminée.', to: A.ines }],
  ];
}
const EXTRAS = ['agt_test_zoe', 'agt_test_rayan', 'agt_test_jade'];

type Who = keyof typeof A | null;
interface Extra {
  meetingId?: string;
  proof?: { kind: 'link' | 'id' | 'capture'; value: string; label?: string };
  /** Nom interne, pour qu'un message cite la preuve d'une action (`@nom`). */
  ref?: string;
}
type Step = [time: string, type: EventType, who: Who, payload: Record<string, unknown>, extra?: Extra];

const iso = (hhmm: string, day = DAY) => `${day}T${hhmm.length === 5 ? `${hhmm}:00` : hhmm}${TZ}`;
const quota = (time: string, provider: 'claude' | 'gpt', session: number, week: number, sessionReset: string, weekReset: string): Step => [
  time,
  'quota.updated',
  null,
  { provider, session, week, sessionResetsAt: iso(sessionReset), weekResetsAt: weekReset },
];
const CLAUDE_WEEK = '2026-12-21T09:00:00+01:00';
const GPT_WEEK = '2026-12-22T14:00:00+01:00';
const doc = (title: string, ...lines: string[]) => ({ title, text: `# ${title}\n${lines.join('\n')}\n` });
const web = (title: string, ...lines: string[]) => ({ kind: 'web', title, lines });

const M_MATIN = 'mtg_matin';
const M_CRISE = 'mtg_crise';
const M_POINT = 'mtg_point';
const M_BILAN = 'mtg_bilan';

function scenario(all: string[]): Step[] {
  return [
    quota('08:58:00', 'claude', 14, 41, '13:20', CLAUDE_WEEK),
    quota('08:58:00', 'gpt', 8, 30, '14:30', GPT_WEEK),
    ['09:00:00', 'day.started', null, { goal: { title: '30 ventes d’ici le 31 décembre', detail: 'Coffrets cadeaux · boutique ouverte hier', progress: 0 } }],

    // Arrivée et préparation
    ['09:01:00', 'task.started', 'nora', { taskId: 't-nora-1', title: 'Préparer la réunion du matin', kind: 'pilotage', screen: doc('Réunion du matin', '1. Lancement de la boutique', '2. Accroches à tester', '3. Stock de coffrets', 'Objectif : 30 ventes avant le 31.') }],
    ['09:01:20', 'task.started', 'samir', { taskId: 't-samir-1', title: 'Relire les accroches', kind: 'redaction', screen: doc('Accroches', 'A. « Le cadeau qui fait parler. »', 'B. « Fait main, livré demain. »', 'C. « Offrez un sourire. »', 'À tester : la B ?') }],
    ['09:01:40', 'task.started', 'lila', { taskId: 't-lila-1', title: 'Faire le point sur le stock', kind: 'analyse', screen: doc('Stock', 'Coffrets en stock : 18', 'Commande en cours : 120', 'Livraison prévue : lundi', 'Fournisseur : n° 1') }],
    ['09:02:00', 'task.started', 'hugo', { taskId: 't-hugo-1', title: 'Vérifier la boutique', kind: 'admin', screen: doc('Boutique', 'Pages : 6 sur 6', 'Paiement : testé', 'Livraison : 24 h', 'Photos : 4 sur 6') }],
    ['09:02:20', 'task.started', 'ines', { taskId: 't-ines-1', title: 'Veille des concurrents', kind: 'recherche', screen: doc('Concurrents', '- Box & Douceurs : 39 €', '- Joli Colis : 29 €', '- Petits Riens : 45 €', 'Nous : 34,90 €') }],
    ['09:02:40', 'agent.thinking', 'nora', { about: 'L’ordre du jour' }],
    ['09:03:00', 'tool.called', 'hugo', { tool: 'shopify.dashboard', label: 'Boutique · tableau de bord', screen: { kind: 'boutique', title: 'Tableau de bord', lines: ['Visites hier : 214', 'Commandes : 0', 'Panier moyen : —', 'Conversion : 0 %'] } }],
    ['09:03:30', 'tool.called', 'ines', { tool: 'web.search', label: 'Recherche web', detail: 'coffret cadeau fait main prix', screen: web('coffret cadeau fait main', 'Box & Douceurs · dès 39 €', 'Joli Colis · 29 €, livré en 5 jours', 'Petits Riens · 45 €, personnalisable') }],
    ['09:04:00', 'action.done', 'nora', { taskId: 't-nora-1', title: 'Ordre du jour prêt' }, { proof: { kind: 'id', value: 'Ordre du jour n° 1', label: 'Ordre du jour' } }],

    // Réunion du matin
    ['09:04:30', 'meeting.started', 'nora', { kind: 'matin', title: 'Réunion du matin', agenda: ['Lancement de la boutique', 'Accroches à tester', 'Stock de coffrets'], participants: all, leadId: A.nora }, { meetingId: M_MATIN }],
    ['09:05:10', 'message.said', 'nora', { text: 'Bonjour à tous ! Trois points ce matin : le lancement, les accroches et le stock.' }, { meetingId: M_MATIN }],
    ['09:05:35', 'message.said', 'hugo', { text: 'La boutique tourne bien : 214 visites hier, mais aucune commande pour l’instant.', mood: 'inquiet', moodReason: 'Aucune commande malgré 214 visites.', to: [A.nora] }, { meetingId: M_MATIN }],
    ['09:06:00', 'message.said', 'samir', { text: 'J’ai deux accroches prêtes. Je propose de tester la B en pub : « Fait main, livré demain ».', mood: 'ravi', moodReason: 'Ses accroches sont prêtes.', to: [A.nora] }, { meetingId: M_MATIN }],
    ['09:06:25', 'message.said', 'lila', { text: 'Côté stock, il reste 18 coffrets. Les 120 suivants arrivent lundi, si le fournisseur tient parole.', to: [A.nora] }, { meetingId: M_MATIN }],
    ['09:06:50', 'message.said', 'ines', { text: 'Question naïve : comment on saura si l’accroche marche ?', to: [A.samir] }, { meetingId: M_MATIN }],
    ['09:07:10', 'message.said', 'samir', { text: 'Au taux de clic sur 48 h, et surtout aux ventes !', to: [A.ines] }, { meetingId: M_MATIN }],
    ['09:07:35', 'message.said', 'nora', { text: 'On lance la B ce matin. Lila, garde un œil sur le fournisseur.' }, { meetingId: M_MATIN }],
    ['09:07:40', 'decision.made', 'nora', { decisionId: 'd-1', text: 'Tester l’accroche B en publicité', owner: A.samir, due: 'aujourd’hui', success: 'Plus de 1,5 % de clics sur 48 h' }, { meetingId: M_MATIN }],
    ['09:07:50', 'decision.made', 'nora', { decisionId: 'd-2', text: 'Surveiller la livraison du fournisseur', owner: A.lila, due: 'lundi', success: '120 coffrets reçus lundi' }, { meetingId: M_MATIN }],
    ['09:08:05', 'message.said', 'nora', { text: 'Merci à tous, au travail !' }, { meetingId: M_MATIN }],
    ['09:08:15', 'meeting.ended', 'nora', { summary: 'On teste l’accroche B en pub et on surveille le stock.' }, { meetingId: M_MATIN }],

    // Travail du matin
    ['09:09:00', 'task.started', 'samir', { taskId: 't-samir-2', title: 'Créer la campagne de l’accroche B', kind: 'redaction', screen: doc('Campagne B', 'Accroche : « Fait main, livré demain. »', 'Cible : 25-45 ans, idées cadeaux', 'Budget : 15 € par jour, 3 jours', 'Visuel : coffret ouvert') }],
    ['09:09:20', 'task.started', 'lila', { taskId: 't-lila-2', title: 'Écrire au fournisseur', kind: 'redaction', screen: doc('Message au fournisseur', 'Bonjour,', 'Pouvez-vous confirmer la livraison de lundi ?', 'Merci d’avance,', 'Lila, Coffret & Co') }],
    ['09:09:40', 'task.started', 'hugo', { taskId: 't-hugo-2', title: 'Monter une vidéo de 15 s', kind: 'redaction', screen: doc('Vidéo de 15 s', '1. Coffret fermé', '2. Le ruban s’ouvre', '3. Douceurs en gros plan', '4. « Livré demain »') }],
    ['09:10:00', 'task.started', 'ines', { taskId: 't-ines-2', title: 'Préparer un questionnaire clients', kind: 'redaction', screen: doc('Questionnaire', '1. Pour qui achetez-vous ?', '2. Quel budget ?', '3. Pour quelle occasion ?', '4. En combien de temps livrer ?') }],
    ['09:10:20', 'task.started', 'nora', { taskId: 't-nora-2', title: 'Suivre les priorités', kind: 'pilotage', screen: doc('Priorités du jour', '1. Campagne B · Samir', '2. Stock · Lila', '3. Vidéo · Hugo', '4. Questionnaire · Inès') }],
    ['09:12:00', 'tool.called', 'lila', { tool: 'mail.send', label: 'Messagerie', detail: 'Confirmation de livraison', screen: { kind: 'mail', title: 'Nouveau message', lines: ['À : fournisseur n° 1', 'Objet : livraison de lundi', 'Pouvez-vous confirmer la date ?'] } }],
    ['09:14:00', 'agent.thinking', 'samir', { about: 'Le visuel de la pub' }],
    ['09:16:00', 'tool.called', 'samir', { tool: 'meta.ads', label: 'Meta Ads · gestionnaire', detail: 'Brouillon de campagne', screen: { kind: 'pub', title: 'Campagne B (brouillon)', lines: ['« Fait main, livré demain. »', 'Budget : 15 € par jour', 'Durée : 3 jours', 'Statut : brouillon'] } }],
    ['09:18:00', 'note.sent', 'lila', { to: [A.hugo], text: 'Si on change de fournisseur, les coffrets changeront un peu de couleur. Tes photos tiendront ?' }],
    ['09:20:00', 'approval.requested', 'samir', { requestId: 'r-pub', title: 'Lancer la campagne B', detail: '15 € par jour pendant 3 jours, soit 45 € au total.', amount: 45 }],
    ['09:21:00', 'tool.called', 'ines', { tool: 'web.search', label: 'Recherche web', detail: 'questionnaire clients gratuit', screen: web('questionnaire gratuit', 'Tally · gratuit, 10 questions au plus', 'Typeform · 25 € par mois', 'Google Forms · gratuit') }],
    ['09:24:00', 'aside.started', 'hugo', { asideId: 'a-photos', with: [A.lila], where: 'poste', topic: 'Les photos de la fiche' }],
    ['09:24:20', 'message.said', 'hugo', { asideId: 'a-photos', text: 'J’ai vu ta note. Si la couleur change, je refais deux photos.', to: [A.lila] }],
    ['09:24:45', 'message.said', 'lila', { asideId: 'a-photos', text: 'Merci ! Je te dis avant midi si on change de fournisseur.', to: [A.hugo] }],
    ['09:25:05', 'message.said', 'hugo', { asideId: 'a-photos', text: 'Ça marche, j’attends ton signal.', to: [A.lila] }],
    ['09:25:20', 'message.said', 'lila', { asideId: 'a-photos', text: 'Super, merci Hugo.', to: [A.hugo] }],
    ['09:25:30', 'aside.ended', 'hugo', { asideId: 'a-photos', outcome: 'Hugo refera deux photos si le fournisseur change.' }],
    ['09:26:00', 'tool.called', 'hugo', { tool: 'video.edit', label: 'Montage vidéo', detail: 'Coffret « Douceurs », 15 s', screen: { kind: 'doc', title: 'Montage · 15 s', lines: ['00:00 Coffret fermé', '00:04 Ruban', '00:08 Douceurs', '00:12 « Livré demain »'] } }],
    ['09:30:00', 'action.done', 'hugo', { taskId: 't-hugo-2', title: 'Vidéo de 15 s montée' }, { proof: { kind: 'link', value: 'https://boutique.coffret.example/media/douceurs-15s.mp4', label: 'Vidéo de 15 s' } }],
    ['09:31:00', 'task.started', 'hugo', { taskId: 't-hugo-3', title: 'Mettre la vidéo sur la fiche produit', kind: 'admin', screen: doc('Coffret « Douceurs »', 'Prix : 34,90 €', 'Photos : 4 sur 6', 'Vidéo : à ajouter', 'Livraison : 24 h') }],
    ['09:33:00', 'login.requested', 'hugo', { requestId: 'r-login', site: 'Shopify (administration)', reason: 'La session de la boutique a expiré.' }],
    // Hugo attend à son poste, la main levée ; Ayoub prend la main sur son navigateur pour se connecter.
    ['09:34:00', 'control.taken', 'hugo', { site: 'Shopify (administration)', requestId: 'r-login' }],
    ['09:38:00', 'agent.thinking', 'samir', { about: 'Le budget de la campagne' }],
    ['09:40:00', 'login.completed', 'hugo', { requestId: 'r-login', site: 'Shopify (administration)' }],
    ['09:40:30', 'task.started', 'hugo', { taskId: 't-hugo-3b', title: 'Mettre la vidéo sur la fiche produit', kind: 'admin', screen: doc('Coffret « Douceurs »', 'Prix : 34,90 €', 'Photos : 4 sur 6', 'Vidéo : ajoutée', 'Livraison : 24 h') }],
    ['09:42:00', 'approval.answered', 'samir', { requestId: 'r-pub', answer: 'accepte', comment: 'OK pour 45 €, pas plus.' }],
    ['09:43:00', 'tool.called', 'samir', { tool: 'meta.ads', label: 'Meta Ads · publication', screen: { kind: 'pub', title: 'Campagne B', lines: ['Statut : en ligne', 'Budget : 15 € par jour', 'Clics : 0'] } }],
    ['09:44:00', 'action.done', 'samir', { taskId: 't-samir-2', title: 'Campagne B en ligne' }, { proof: { kind: 'id', value: 'Meta Ads · campagne 120214', label: 'Campagne 120214' } }],
    ['09:46:00', 'action.done', 'hugo', { taskId: 't-hugo-3b', title: 'Vidéo ajoutée à la fiche' }, { proof: { kind: 'link', value: 'https://boutique.coffret.example/products/douceurs', label: 'Fiche produit' } }],
    ['09:48:00', 'tool.called', 'ines', { tool: 'tally.send', label: 'Tally · envoi', detail: 'Questionnaire de 14 questions', screen: { kind: 'web', title: 'Tally · envoi', lines: ['Questionnaire : 14 questions', 'Destinataires : 40', 'Erreur : 10 questions au plus'] } }],
    ['09:50:00', 'action.failed', 'ines', { taskId: 't-ines-2', title: 'Envoyer le questionnaire', cause: 'L’outil gratuit refuse plus de 10 questions.', attempt: 1 }],
    ['09:51:00', 'agent.thinking', 'ines', { about: 'Le questionnaire trop long' }],
    ['09:53:00', 'help.requested', 'ines', { requestId: 'r-help', kind: 'decision', question: 'Je réduis le questionnaire à 10 questions, ou je prends l’outil payant ?', context: 'Tally gratuit limite à 10 questions ; j’en ai 14.', options: [{ id: 'garder', label: 'Garder 10 questions' }, { id: 'payer', label: 'Outil payant (25 € par mois)' }], recommended: 'garder', blocked: 'L’envoi du questionnaire aux clients.' }],
    ['09:54:00', 'task.started', 'ines', { taskId: 't-ines-3', title: 'Rédiger la FAQ de la boutique', kind: 'redaction', screen: doc('Questions fréquentes', 'Livraison : 24 h en France', 'Retour : 14 jours', 'Carte cadeau : offerte', 'Paiement : carte ou PayPal') }],
    ['10:05:00', 'agent.idle', 'samir', { reason: 'Campagne lancée, en attente des premiers clics.' }],
    ['10:10:00', 'task.started', 'lila', { taskId: 't-lila-3', title: 'Comparer deux fournisseurs', kind: 'analyse', screen: doc('Fournisseurs', 'N° 1 : 2,10 € · lundi ?', 'N° 2 : 2,90 € · 3 jours', 'Retard : non confirmé', 'Décision : avant midi') }],
    ['10:12:00', 'tool.called', 'lila', { tool: 'sheet', label: 'Tableur', detail: 'Comparatif des fournisseurs', screen: { kind: 'tableau', title: 'Comparatif', lines: ['Fournisseur | Prix | Délai', 'N° 1 | 2,10 € | lundi ?', 'N° 2 | 2,90 € | 3 jours'] } }],
    ['10:18:00', 'task.started', 'samir', { taskId: 't-samir-3', title: 'Suivre la campagne', kind: 'analyse', screen: doc('Suivi de la campagne B', 'Impressions : 1 240', 'Clics : 19', 'Taux de clic : 1,5 %', 'Dépense : 4,10 €') }],
    ['10:20:00', 'tool.called', 'samir', { tool: 'meta.ads', label: 'Meta Ads · statistiques', screen: { kind: 'pub', title: 'Campagne B', lines: ['Impressions : 1 240', 'Clics : 19', 'Taux de clic : 1,5 %', 'Dépense : 4,10 €'] } }],
    ['10:25:00', 'agent.thinking', 'nora', { about: 'Le prix face aux concurrents' }],
    quota('10:30:00', 'claude', 46, 49, '13:20', CLAUDE_WEEK),
    quota('10:30:00', 'gpt', 27, 33, '14:30', GPT_WEEK),
    ['10:40:00', 'shareholder.said', null, { mode: 'tous', text: 'Bravo pour le lancement ! Pensez aux paquets cadeaux pour Noël.' }],
    ['10:41:30', 'note.sent', 'nora', { to: [A.samir, A.hugo], text: 'Ayoub propose des paquets cadeaux pour Noël : on en parle au bilan.' }],
    ['10:50:00', 'action.done', 'ines', { taskId: 't-ines-3', title: 'FAQ publiée' }, { proof: { kind: 'link', value: 'https://boutique.coffret.example/pages/faq', label: 'Page FAQ' } }],
    ['10:52:00', 'agent.idle', 'ines', { reason: 'En attente de ta réponse sur le questionnaire.' }],
    ['10:55:00', 'task.started', 'hugo', { taskId: 't-hugo-4', title: 'Retoucher les photos', kind: 'redaction', screen: doc('Photos du coffret', '1. Fermé ✓', '2. Ouvert ✓', '3. Détail du ruban', '4. La carte') }],
    ['11:05:00', 'task.started', 'ines', { taskId: 't-ines-4', title: 'Chercher des paquets de Noël', kind: 'recherche', screen: doc('Paquets de Noël', '- Papier kraft et ruban rouge', '- Étiquette « Joyeux Noël »', '- Coût : 0,60 € par coffret') }],
    ['11:08:00', 'tool.called', 'ines', { tool: 'web.search', label: 'Recherche web', detail: 'papier cadeau kraft Noël en gros', screen: web('papier cadeau kraft en gros', 'Rouleau 50 m · 18 €', 'Ruban rouge 100 m · 9 €', 'Étiquettes Noël x200 · 7 €') }],
    ['11:12:00', 'tool.called', 'hugo', { tool: 'photo.edit', label: 'Retouche photo', detail: 'coffret-ouvert.jpg', screen: { kind: 'doc', title: 'Retouche · coffret ouvert', lines: ['Lumière : +10', 'Recadrage : carré', 'Fond : crème'] } }],

    // Crise lancée par l'actionnaire
    ['11:20:00', 'crisis.called', null, { reason: 'Un concurrent vend une copie de notre coffret 30 % moins cher.' }],
    ['11:20:06', 'shareholder.said', null, { mode: 'crise', text: 'Un concurrent vend une copie de notre coffret, 30 % moins cher. On fait quoi ?' }],
    ['11:20:14', 'meeting.started', 'nora', { kind: 'crise', title: 'Réunion de crise', agenda: ['La copie du concurrent', 'Notre réponse'], participants: all, leadId: A.nora }, { meetingId: M_CRISE }],
    ['11:20:40', 'message.said', 'nora', { text: 'On garde notre calme. Samir, qu’est-ce qui nous distingue ?', mood: 'inquiet', moodReason: 'Un concurrent copie le coffret.', to: [A.samir] }, { meetingId: M_CRISE }],
    ['11:21:05', 'message.said', 'samir', { text: 'Le fait main et la livraison en 24 h. Eux livrent en cinq jours.', to: [A.nora] }, { meetingId: M_CRISE }],
    ['11:21:30', 'message.said', 'hugo', { text: 'Je peux ajouter un badge « Fait main en France » sur la fiche avant midi.', to: [A.nora] }, { meetingId: M_CRISE }],
    ['11:21:55', 'message.said', 'ines', { text: 'Et si on baissait le prix, nous aussi ?', to: [A.nora] }, { meetingId: M_CRISE }],
    ['11:22:20', 'message.said', 'lila', { text: 'Je préfère glisser une carte écrite à la main dans chaque coffret.', mood: 'content', to: [A.ines] }, { meetingId: M_CRISE }],
    ['11:22:45', 'message.said', 'nora', { text: 'On ne joue pas sur le prix, on joue sur le soin. Le coffret reste à 34,90 €.', mood: 'content' }, { meetingId: M_CRISE }],
    ['11:22:50', 'decision.made', 'nora', { decisionId: 'd-3', text: 'Badge « Fait main en France » sur la fiche', owner: A.hugo, due: 'aujourd’hui, 12 h', success: 'Badge visible sur la boutique' }, { meetingId: M_CRISE }],
    ['11:22:55', 'decision.made', 'nora', { decisionId: 'd-4', text: 'Une carte écrite à la main dans chaque coffret', owner: A.lila, due: 'dès la prochaine commande', success: 'Une carte dans chaque colis' }, { meetingId: M_CRISE }],
    ['11:23:00', 'decision.made', 'nora', { decisionId: 'd-5', text: 'Prix inchangé : 34,90 €', owner: A.nora, due: 'jusqu’au bilan de vendredi', success: 'Conversion stable' }, { meetingId: M_CRISE }],
    ['11:23:15', 'message.said', 'nora', { text: 'Merci Ayoub, on s’y remet tout de suite !' }, { meetingId: M_CRISE }],
    ['11:23:25', 'meeting.ended', 'nora', { summary: 'Pas de baisse de prix : badge « Fait main » et carte manuscrite.' }, { meetingId: M_CRISE }],
    ['11:25:00', 'task.started', 'hugo', { taskId: 't-hugo-5', title: 'Ajouter le badge « Fait main »', kind: 'admin', screen: doc('Badge', 'Texte : « Fait main en France »', 'Place : sous le prix', 'Couleur : crème et or') }],
    ['11:25:20', 'task.started', 'lila', { taskId: 't-lila-4', title: 'Écrire le modèle de carte', kind: 'redaction', screen: doc('Carte manuscrite', 'Merci d’avoir choisi Coffret & Co !', 'Chaque coffret est préparé à la main.', 'Belles fêtes,', 'L’équipe') }],
    ['11:25:40', 'task.started', 'samir', { taskId: 't-samir-4', title: 'Mettre en avant le fait main', kind: 'redaction', screen: doc('Message de la pub', '« Fait main en France, livré demain. »', 'Visuel : l’atelier', 'Preuve : photo de la préparation') }],
    ['11:26:00', 'task.started', 'ines', { taskId: 't-ines-5', title: 'Relever les prix du concurrent', kind: 'recherche', screen: doc('Prix du concurrent', 'Copie : 24,90 €', 'Livraison : 5 jours', 'Avis : 3,1 sur 5') }],
    ['11:26:20', 'task.started', 'nora', { taskId: 't-nora-3', title: 'Note pour Ayoub', kind: 'pilotage', screen: doc('Réponse à la copie', '1. Badge « Fait main »', '2. Carte manuscrite', '3. Prix inchangé', 'Point au bilan de 17 h') }],
    quota('11:30:00', 'claude', 71, 55, '13:20', CLAUDE_WEEK),
    quota('11:30:00', 'gpt', 39, 36, '14:30', GPT_WEEK),
    ['11:40:00', 'action.done', 'hugo', { taskId: 't-hugo-5', title: 'Badge ajouté sur la fiche' }, { proof: { kind: 'link', value: 'https://boutique.coffret.example/products/douceurs', label: 'Fiche produit' } }],
    ['11:45:00', 'action.done', 'lila', { taskId: 't-lila-4', title: 'Modèle de carte prêt' }, { proof: { kind: 'capture', value: 'carte-manuscrite.png', label: 'Capture du modèle' } }],
    ['11:50:00', 'agent.idle', 'lila', { reason: 'En attente de la réponse du fournisseur.' }],
    ['11:55:00', 'action.done', 'nora', { taskId: 't-nora-3', title: 'Note envoyée à Ayoub' }, { proof: { kind: 'id', value: 'Note n° 3', label: 'Note à l’actionnaire' } }],
    ['12:05:00', 'task.started', 'lila', { taskId: 't-lila-5', title: 'Relancer le fournisseur', kind: 'redaction', screen: doc('Relance', 'Bonjour,', 'Sans nouvelles pour lundi,', 'nous passons au fournisseur n° 2.', 'Lila') }],
    ['12:08:00', 'task.started', 'hugo', { taskId: 't-hugo-6', title: 'Préparer les étiquettes d’envoi', kind: 'admin', screen: doc('Étiquettes', 'Format : 10 × 15 cm', 'Transporteur : Colissimo', 'Logo : oui') }],
    quota('12:20:00', 'claude', 91, 60, '13:20', CLAUDE_WEEK),
    quota('12:20:00', 'gpt', 48, 38, '14:30', GPT_WEEK),
    ['12:25:00', 'tool.called', 'ines', { tool: 'web.search', label: 'Recherche web', detail: 'avis copie coffret', screen: web('avis coffret concurrent', 'Livraison trop lente (3,1/5)', 'Emballage abîmé', 'Pas de carte') }],

    // Quota Claude épuisé : seuls les employés Claude s'endorment
    quota('12:41:00', 'claude', 100, 62, '13:20', CLAUDE_WEEK),
    ['12:41:00', 'limit.reached', null, { provider: 'claude', window: 'session', resetsAt: iso('13:20') }],
    ['12:45:00', 'tool.called', 'samir', { tool: 'meta.ads', label: 'Meta Ads · statistiques', screen: { kind: 'pub', title: 'Campagne B', lines: ['Impressions : 3 980', 'Clics : 70', 'Taux de clic : 1,8 %', 'Dépense : 8,20 €'] } }],
    ['12:52:00', 'tool.called', 'hugo', { tool: 'colissimo', label: 'Colissimo · étiquettes', screen: { kind: 'web', title: 'Colissimo Pro', lines: ['Format : 10 × 15', 'Expéditeur : Coffret & Co', 'Prêt à imprimer'] } }],
    ['13:05:00', 'action.done', 'hugo', { taskId: 't-hugo-6', title: 'Modèle d’étiquette prêt' }, { proof: { kind: 'capture', value: 'etiquette-colissimo.png', label: 'Capture de l’étiquette' } }],
    ['13:20:00', 'limit.reset', null, { provider: 'claude' }],
    quota('13:20:00', 'claude', 0, 62, '18:20', CLAUDE_WEEK),
    ['13:22:00', 'task.started', 'nora', { taskId: 't-nora-4', title: 'Préparer le point de 14 h', kind: 'pilotage', screen: doc('Point de 14 h', '1. Campagne B', '2. Questionnaire', 'Durée : 5 minutes') }],
    ['13:22:20', 'task.started', 'lila', { taskId: 't-lila-5b', title: 'Relancer le fournisseur', kind: 'redaction', screen: doc('Relance', 'Bonjour,', 'Sans nouvelles pour lundi,', 'nous passons au fournisseur n° 2.', 'Lila') }],
    ['13:22:40', 'task.started', 'ines', { taskId: 't-ines-6', title: 'Résumer les avis du concurrent', kind: 'analyse', screen: doc('Avis du concurrent', '1. Livraison lente', '2. Emballage abîmé', '3. Pas de carte', 'Nos atouts : les trois') }],
    ['13:40:00', 'action.done', 'samir', { taskId: 't-samir-4', title: 'Rapport de la campagne B' }, { proof: { kind: 'id', value: 'Meta Ads · rapport de 13 h 40', label: 'Rapport de campagne' }, ref: 'rapportB' }],

    // Point rapide de 14 h
    ['14:00:00', 'meeting.started', 'nora', { kind: 'point', title: 'Point rapide', agenda: ['Campagne B : premiers chiffres', 'Questionnaire clients'], participants: [A.nora, A.samir, A.ines], leadId: A.nora }, { meetingId: M_POINT }],
    ['14:00:30', 'message.said', 'nora', { text: 'Point rapide : la campagne, puis le questionnaire.' }, { meetingId: M_POINT }],
    ['14:00:55', 'message.said', 'samir', { text: '1,8 % de clics depuis ce matin : l’accroche B marche bien.', mood: 'ravi', moodReason: 'L’accroche B dépasse l’objectif de clics.', to: [A.nora], claims: [{ text: '1,8 % de clics', proof: '@rapportB' }] }, { meetingId: M_POINT }],
    ['14:01:20', 'message.said', 'ines', { text: 'Et moi, j’ai envoyé le questionnaire aux 40 premiers visiteurs.', to: [A.nora], claims: [{ text: 'Questionnaire envoyé' }] }, { meetingId: M_POINT }],
    ['14:01:45', 'message.said', 'nora', { text: 'Inès, je ne vois aucun envoi dans le journal. Tu attends la réponse d’Ayoub, non ?', to: [A.ines] }, { meetingId: M_POINT }],
    ['14:02:10', 'message.said', 'ines', { text: 'Oups, c’est vrai. Je l’envoie dès qu’il a répondu.', mood: 'decu', moodReason: 'Elle a annoncé un envoi qui n’a pas eu lieu.', to: [A.nora] }, { meetingId: M_POINT }],
    ['14:02:30', 'decision.made', 'nora', { decisionId: 'd-6', text: 'Garder l’accroche B jusqu’à vendredi', owner: A.samir, due: 'vendredi', success: 'Plus de 1,5 % de clics' }, { meetingId: M_POINT }],
    ['14:02:45', 'meeting.ended', 'nora', { summary: 'La campagne B continue jusqu’à vendredi.' }, { meetingId: M_POINT }],
    ['14:10:00', 'help.answered', 'ines', { requestId: 'r-help', option: 'garder', text: 'Garde 10 questions, c’est suffisant.' }],
    ['14:11:00', 'task.started', 'ines', { taskId: 't-ines-7', title: 'Envoyer le questionnaire (10 questions)', kind: 'admin', screen: doc('Questionnaire (10 questions)', '1. Pour qui achetez-vous ?', '2. Quel budget ?', '3. Pour quelle occasion ?', '…', '10. Un mot pour nous ?') }],
    ['14:12:00', 'tool.called', 'ines', { tool: 'tally.send', label: 'Tally · envoi', detail: 'Questionnaire de 10 questions', screen: { kind: 'web', title: 'Tally · envoi', lines: ['Questionnaire : 10 questions', 'Destinataires : 40', 'Envoi : en cours'] } }],
    ['14:20:00', 'action.done', 'ines', { taskId: 't-ines-7', title: 'Questionnaire envoyé à 40 visiteurs' }, { proof: { kind: 'id', value: 'Tally · formulaire QX7', label: 'Formulaire QX7' } }],

    // Pause demandée par l'actionnaire
    ['14:30:00', 'engine.paused', null, { by: 'actionnaire', reason: 'Pause demandée par Ayoub.' }],
    ['14:35:00', 'engine.resumed', null, {}],
    quota('14:40:00', 'gpt', 62, 41, '19:30', GPT_WEEK),
    ['14:45:00', 'aside.started', 'samir', { asideId: 'a-video', with: [A.hugo], where: 'cafeteria', topic: 'La vidéo pour la pub' }],
    ['14:45:20', 'message.said', 'samir', { asideId: 'a-video', text: 'Hugo, ta vidéo de 15 s irait très bien dans la pub B.', to: [A.hugo] }],
    ['14:45:45', 'message.said', 'hugo', { asideId: 'a-video', text: 'Je te l’exporte au format carré, c’est mieux pour Instagram.', to: [A.samir] }],
    ['14:46:05', 'message.said', 'samir', { asideId: 'a-video', text: 'Parfait, merci !', to: [A.hugo] }],
    ['14:46:20', 'message.said', 'hugo', { asideId: 'a-video', text: 'Je te l’envoie dans dix minutes.', to: [A.samir] }],
    ['14:46:30', 'aside.ended', 'samir', { asideId: 'a-video', outcome: 'Hugo exporte la vidéo au format carré pour la pub.' }],
    ['14:47:00', 'task.started', 'hugo', { taskId: 't-hugo-7', title: 'Exporter la vidéo au format carré', kind: 'admin', screen: doc('Export', 'Format : 1080 × 1080', 'Durée : 15 s', 'Sous-titres : oui') }],
    ['14:47:20', 'task.started', 'samir', { taskId: 't-samir-5', title: 'Ajouter la vidéo à la pub', kind: 'redaction', screen: doc('Pub B avec vidéo', 'Vidéo : 15 s, format carré', 'Texte : « Fait main, livré demain. »', 'Bouton : « Offrir »') }],
    ['15:00:00', 'action.done', 'hugo', { taskId: 't-hugo-7', title: 'Vidéo carrée exportée' }, { proof: { kind: 'link', value: 'https://boutique.coffret.example/media/douceurs-carre.mp4', label: 'Vidéo carrée' } }],
    ['15:05:00', 'tool.called', 'samir', { tool: 'meta.ads', label: 'Meta Ads · gestionnaire', detail: 'Vidéo ajoutée à la campagne B', screen: { kind: 'pub', title: 'Campagne B', lines: ['Visuel : vidéo carrée', 'Statut : en ligne', 'Clics : 81'] } }],

    // Première vente
    ['15:12:00', 'tool.called', 'hugo', { tool: 'shopify.orders', label: 'Boutique · commandes', screen: { kind: 'boutique', title: 'Commandes', lines: ['#1001 · Coffret « Douceurs »', '34,90 € · payée', 'Source : publicité Meta'] } }],
    ['15:12:20', 'milestone.reached', null, { milestoneId: 'premiere-vente', kind: 'premiere-vente', title: 'Première vente !', trophy: '1re vente', amount: 34.9, metric: { name: 'ventes', value: 1, target: 30 } }, { proof: { kind: 'id', value: 'Shopify · commande #1001', label: 'Commande #1001' } }],
    // La vente prouvée fait monter le chiffre d'affaires de la structure (de démonstration).
    ['15:12:20', 'revenue.recorded', null, { amount: 34.9, label: 'Commande #1001' }, { proof: { kind: 'id', value: 'Shopify · commande #1001', label: 'Commande #1001' } }],
    ['15:12:30', 'action.done', 'hugo', { title: 'Source de la commande vérifiée' }, { proof: { kind: 'id', value: 'Shopify · commande #1001 · source : Meta', label: 'Source de la commande' }, ref: 'source' }],
    ['15:12:45', 'message.said', 'nora', { text: 'Notre première vente ! Bravo à toute l’équipe !', mood: 'fete', moodReason: 'Première vente de Coffret & Co.' }],
    ['15:13:10', 'message.said', 'samir', { text: 'Et elle vient de la pub B !', mood: 'fete', moodReason: 'La vente vient de sa campagne.', claims: [{ text: 'Vente venue de la pub B', proof: '@source' }] }],
    ['15:20:00', 'task.started', 'lila', { taskId: 't-lila-6', title: 'Préparer le colis #1001', kind: 'admin', screen: doc('Colis #1001', 'Coffret « Douceurs »', 'Carte manuscrite ✓', 'Papier kraft ✓', 'Étiquette : à imprimer') }],
    ['15:30:00', 'note.sent', 'nora', { to: [A.samir, A.hugo], text: 'Préparez vos chiffres pour le bilan de 17 h, s’il vous plaît.' }],
    ['15:40:00', 'action.done', 'lila', { taskId: 't-lila-6', title: 'Colis #1001 prêt' }, { proof: { kind: 'capture', value: 'colis-1001.jpg', label: 'Photo du colis' } }],
    ['15:45:00', 'agent.idle', 'lila', { reason: 'Colis prêt, rien d’urgent.' }],
    ['16:00:00', 'action.done', 'samir', { taskId: 't-samir-5', title: 'Pub B mise à jour avec la vidéo' }, { proof: { kind: 'id', value: 'Meta Ads · annonce 88412', label: 'Annonce 88412' } }],
    ['16:02:00', 'agent.idle', 'samir', { reason: 'En attente des chiffres de la fin de journée.' }],
    ['16:10:00', 'task.started', 'lila', { taskId: 't-lila-7', title: 'Commander le papier kraft', kind: 'admin', screen: doc('Commande', 'Papier kraft 50 m', 'Ruban rouge 100 m', 'Total : 27 €', 'À valider au bilan') }],

    // Ayoub parle à Hugo
    ['16:20:00', 'shareholder.said', null, { mode: 'a', to: A.hugo, text: 'Hugo, ta vidéo est superbe. Tu peux en faire une pour Noël ?' }],
    ['16:20:40', 'message.said', 'hugo', { text: 'Merci ! Avec plaisir, je m’y mets dès demain.', mood: 'ravi', moodReason: 'Ayoub a aimé sa vidéo.' }],
    ['16:25:00', 'task.started', 'samir', { taskId: 't-samir-6', title: 'Chiffres de la campagne pour le bilan', kind: 'analyse', screen: doc('Chiffres du jour', 'Clics : 94 (1,9 %)', 'Ventes : 1', 'Dépense : 12,40 €', 'Coût par vente : 12,40 €') }],
    quota('16:30:00', 'claude', 28, 66, '18:20', CLAUDE_WEEK),
    quota('16:30:00', 'gpt', 71, 44, '19:30', GPT_WEEK),
    ['16:40:00', 'action.done', 'samir', { taskId: 't-samir-6', title: 'Dépense publicitaire du jour relevée', cost: 12.4 }, { proof: { kind: 'id', value: 'Meta Ads · facture du jour', label: 'Facture Meta Ads' } }],

    // Bilan du jour
    ['17:00:00', 'meeting.started', 'nora', { kind: 'bilan', title: 'Bilan du jour', agenda: ['Ce qui a marché', 'Ce qui a raté', 'Demain'], participants: all, leadId: A.nora }, { meetingId: M_BILAN }],
    ['17:00:30', 'message.said', 'nora', { text: 'Bilan du jour : une première vente et une crise évitée. Qu’est-ce qui a marché ?' }, { meetingId: M_BILAN }],
    ['17:00:55', 'message.said', 'samir', { text: 'La pub B : 1,9 % de clics et une vente, pour 12,40 € dépensés.', mood: 'ravi', to: [A.nora] }, { meetingId: M_BILAN }],
    ['17:01:20', 'message.said', 'hugo', { text: 'La fiche a son badge et sa vidéo. Il manque encore deux photos.', to: [A.nora] }, { meetingId: M_BILAN }],
    ['17:01:45', 'message.said', 'lila', { text: 'Le colis de la première commande part demain matin, avec sa carte.', to: [A.nora] }, { meetingId: M_BILAN }],
    ['17:02:10', 'message.said', 'ines', { text: 'Ce qui a raté : j’ai annoncé le questionnaire trop tôt. Je vérifierai avant de parler.', to: [A.nora] }, { meetingId: M_BILAN }],
    ['17:02:35', 'message.said', 'nora', { text: 'Merci Inès. Demain : les photos, et les premières réponses au questionnaire.' }, { meetingId: M_BILAN }],
    ['17:02:45', 'decision.made', 'nora', { decisionId: 'd-7', text: 'Refaire deux photos du coffret', owner: A.hugo, due: 'demain, 12 h', success: 'Six photos sur la fiche' }, { meetingId: M_BILAN }],
    ['17:02:55', 'decision.made', 'nora', { decisionId: 'd-8', text: 'Synthèse des réponses au questionnaire', owner: A.ines, due: 'demain', success: 'Une synthèse en cinq points' }, { meetingId: M_BILAN }],
    ['17:03:05', 'decision.made', 'nora', { decisionId: 'd-9', text: 'Chiffrer des paquets cadeaux pour Noël', owner: A.samir, due: 'lundi', success: 'Une offre chiffrée' }, { meetingId: M_BILAN }],
    ['17:03:20', 'message.said', 'nora', { text: 'Bonne soirée à tous !' }, { meetingId: M_BILAN }],
    ['17:03:30', 'meeting.ended', 'nora', { summary: 'Une vente, une crise évitée ; photos et questionnaire demain.' }, { meetingId: M_BILAN }],
    quota('17:05:00', 'claude', 35, 67, '18:20', CLAUDE_WEEK),
    quota('17:05:00', 'gpt', 76, 45, '19:30', GPT_WEEK),
    ['17:10:00', 'day.ended', null, { summary: 'Première vente (34,90 €, venue de la pub B). Crise du concurrent réglée sans baisser le prix.' }],
  ];
}

/** Test de charge : trois renforts suivent un rythme simple (tâche, outil, résultat, pause). */
function extrasSteps(): Step[] {
  const out: Step[] = [];
  const slots = [
    ['09:12', '09:31', '09:52'],
    ['10:02', '10:24', '10:48'],
    ['11:30', '11:52', '12:14'],
    ['13:28', '13:51', '14:15'],
    ['14:50', '15:18', '15:44'],
    ['16:00', '16:22', '16:48'],
  ];
  EXTRAS.forEach((id, k) => {
    slots.forEach(([start, tool, end], n) => {
      const shift = (s: string) => {
        const [h, m] = s.split(':').map(Number);
        const t = h! * 60 + m! + k * 3;
        return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}:${String(10 + k * 7).padStart(2, '0')}`;
      };
      const taskId = `t-${id}-${n + 1}`;
      out.push([shift(start!), 'task.started', null, { agentId: id, taskId, title: `Tâche de test n° ${n + 1}`, kind: 'admin', screen: doc('Test de charge', 'Renfort de test.', 'Aucune action réelle.', `Tâche n° ${n + 1}`) }]);
      out.push([shift(tool!), 'tool.called', null, { agentId: id, tool: 'test', label: 'Outil de test', screen: { kind: 'doc', title: 'Test', lines: ['Aucune action réelle.'] } }]);
      out.push([shift(end!), n % 2 ? 'agent.idle' : 'action.done', null, n % 2 ? { agentId: id, reason: 'Test de charge.' } : { agentId: id, taskId, title: `Test n° ${n + 1} terminé` }]);
    });
  });
  return out;
}

const stamp = (time: string) => iso(time);

function build(extras: boolean) {
  const all = extras ? [...TEAM, ...EXTRAS] : TEAM;
  const base = [...scenario(all), ...(extras ? extrasSteps() : staffingSteps())];
  const steps = [...base];
  const skill = { id: 'ton', title: 'Ton de marque', description: 'Pour les textes', content: 'Écrire au présent.', members: TEAM };
  steps.push(
    ['09:00:00', 'skill.updated', 'nora', { skill, removed: false, author: 'direction' }],
    ['09:00:00', 'skill.updated', 'nora', { skill: { ...skill, id: 'stock', title: 'Stock', content: 'Vérifier la quantité avant une promesse.' }, removed: false, author: 'direction' }],
    ['09:03:00', 'usage.recorded', 'nora', { model: 'Opus · Démo', effort: 'high', input: 800, output: 100, usd: null, context: 2400, interrupted: false }],
    ['17:03:05', 'decision.closed', 'nora', { decisionId: 'd-3', reason: 'Badge ajouté à la fiche.' }],
    ['16:41:00', 'skill.updated', 'nora', { skill: { ...skill, content: 'Écrire au présent et préciser l’origine.' }, removed: false, author: 'direction' }],
    ['09:39:50', 'control.returned', 'hugo', { note: 'Connecté, double authentification faite.' }],
  );
  const assignments: Record<string, string[]> = {
    'd-1': ['t-samir-2'], 'd-2': ['t-lila-2', 't-lila-3'], 'd-3': ['t-hugo-5'],
    'd-4': ['t-lila-4'], 'd-5': ['t-nora-3'], 'd-6': ['t-samir-5'],
    'd-7': ['photos'], 'd-8': ['synthese'], 'd-9': ['noel'],
  };
  steps.push(['16:22:00','decision.made','nora',{decisionId:'suivi',text:'Chiffrer la campagne du jour',owner:A.samir,due:'16 h 45',success:'Dépense publicitaire relevée'}],
    ['16:22:00','task.assigned','samir',{taskId:'t-samir-6',title:'Chiffres de la campagne pour le bilan',decisionId:'suivi'}]);
  const assigned = new Set<string>(['t-samir-6']);
  const open = new Map<string, string>();
  for (const [time, type, who, p, extra] of base) {
    const agentId = who ? A[who] : String(p.agentId);
    if (type === 'decision.made') {
      for (const taskId of assignments[String(p.decisionId)] ?? []) {
        const title = base.find(s => s[1] === 'task.started' && s[3].taskId === taskId)?.[3].title ?? p.text;
        steps.push([time, 'task.assigned', null, { agentId: p.owner, title, taskId, decisionId: p.decisionId }, extra]);
        assigned.add(taskId);
      }
    }
    const last = open.get(agentId);
    if (last && (type === 'task.started' || type === 'agent.idle' || (type === 'action.done' && p.taskId === last))) {
      steps.push([time, 'task.ended', null, { agentId, taskId: last, status: type === 'agent.idle' ? 'abandonnee' : 'terminee' }]);
      open.delete(agentId);
    }
    if (type === 'task.started') {
      if (!assigned.has(String(p.taskId))) steps.push([time, 'task.assigned', null, { agentId, taskId: p.taskId, title: p.title }]);
      open.set(agentId, String(p.taskId));
    }
  }
  // Tri stable par heure : les événements d'un même instant gardent l'ordre du scénario.
  const rank = (s:Step) => s[1]==='task.ended' ? 1 : s[1]==='task.assigned' ? 2 : s[1]==='task.started' ? 3 : 0;
  const sorted = steps.map((s, i) => ({ s, i })).sort((a, b) => stamp(a.s[0]).localeCompare(stamp(b.s[0])) || rank(a.s)-rank(b.s) || a.i-b.i);
  const refs = new Map<string, string>();
  const original = [...base].sort((a,b) => a[0].localeCompare(b[0]));
  const events = sorted.map(({ s: [time, type, who, payload, extra] }, n) => {
    // Les identifiants historiques déterminent notamment la place au café.
    const index = original.indexOf(sorted[n]!.s);
    const id = index < 0 ? 'add_' + n : 'evt_' + String(index + 1).padStart(4, '0');
    if (extra?.ref) refs.set(`@${extra.ref}`, id);
    const { agentId: extraAgent, ...rest } = payload as { agentId?: string };
    const agentId = who ? A[who] : extraAgent;
    return {
      id,
      seq: n + 1,
      companyId: COMPANY_ID,
      dayId: DAY,
      at: stamp(time),
      type,
      ...(agentId ? { agentId } : {}),
      ...(extra?.meetingId ? { meetingId: extra.meetingId } : {}),
      payload: rest,
      proof: extra?.proof ?? null,
    };
  });
  // Les messages citent la preuve d'une action par son identifiant d'événement.
  for (const e of events) {
    const claims = (e.payload as { claims?: { text: string; proof?: string }[] }).claims;
    for (const c of claims ?? []) if (c.proof) c.proof = refs.get(c.proof) ?? c.proof;
  }
  // La structure de démonstration est une micro : Gaspard a son bureau vitré, sans aucune action.
  const company: Company = { id: COMPANY_ID, name: 'Coffret & Co', team: 'shop-ecom', demo: true, extras, admin: true };
  const file = { company, events };
  const parsed = parseJournalFile(file);
  // La mémoire du jour 0 n'existe qu'à la création d'une company ; le test de charge garde ses 8 employés.
  const optional: EventType[] = extras ? ['foundation.started', 'company.founded', 'memory.seeded', 'agent.hired', 'agent.updated', 'agent.departed'] : ['foundation.started', 'company.founded', 'memory.seeded'];
  const missing = EVENT_TYPES.filter((t) => !optional.includes(t) && !parsed.events.some((e) => e.type === t));
  if (missing.length) throw new Error(`Événements absents du journal : ${missing.join(', ')}`);
  return file;
}

const outDir = fileURLToPath(new URL('../shared/demo/', import.meta.url));
mkdirSync(outDir, { recursive: true });
for (const [name, extras] of [
  ['demo-day.json', false],
  ['demo-day-8.json', true],
] as const) {
  const file = build(extras);
  // Un événement par ligne : le fichier reste lisible et ses différences aussi.
  const body = `{\n  "company": ${JSON.stringify(file.company)},\n  "events": [\n${file.events.map((e) => `    ${JSON.stringify(e)}`).join(',\n')}\n  ]\n}\n`;
  writeFileSync(`${outDir}${name}`, body);
  console.log(`${name} : ${file.events.length} événements`);
}
