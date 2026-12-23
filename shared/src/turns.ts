import { z } from 'zod';
import { Budget, CharterSchema, HoursSchema, Effort, MemberSchema, MoodSchema, Skill } from './events.ts';

const phrase = z.string().trim().min(1).max(500);
const id = z.string().regex(/^agt_[a-z_]+$/);
const decision = z.object({
  text: phrase.max(200),
  owner: id,
  due: z.string().min(1).max(70),
  success: phrase.max(180),
  kind: z.enum(['dev', 'redaction']),
});
export const Question = z.object({
  kind: z.enum(['decision', 'action', 'blocage']),
  question: phrase,
  context: phrase,
  blocked: phrase,
  options: z.array(z.string().trim().min(1).max(100)).min(2).max(4),
  recommended: z.number().int().min(0).max(3).describe('Indice à partir de zéro'),
});
/** Proposition de la direction. Le serveur complète l'apparence et l'estimation de quota. */
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const Proposal = z.object({
  kind: z.enum(['embauche', 'modification', 'depart']),
  agent: id.nullable().describe('Employé concerné, pour une modification ou un départ'),
  revises: z.string().max(80).nullable().describe('Identifiant de la demande révisée, sinon null'),
  need: phrase.describe('Besoin concret, tâches concernées, pourquoi l’équipe actuelle ne suffit pas'),
  name: z.string().trim().min(1).max(24).nullable(),
  role: z.string().trim().min(1).max(40).nullable(),
  mission: z.string().trim().min(1).max(240).nullable(),
  model: MemberSchema.shape.model.nullable(),
  temperament: z.string().trim().min(1).max(40).nullable(),
  temporary: z.boolean(),
  until: day.nullable().describe('Fin de mission temporaire'),
  expected: phrase.max(300),
  measure: phrase.max(200),
  review: day.describe('Date du premier bilan'),
  access: z.array(z.string().trim().min(1).max(150)).max(5),
  quota: phrase.max(300).describe('Effet estimé sur les quotas Claude et GPT, avec hypothèses'),
  spend: z.number().int().min(0).max(100000),
  takeover: id.nullable().describe('Qui reprend les tâches ouvertes'),
});
export type Proposal = z.infer<typeof Proposal>;
const speech = z.object({
  text: phrase.describe('Français, 80 mots maximum'),
  mood: MoodSchema,
  to: z.array(id).max(5),
  proposal: phrase.nullable(),
  ask_shareholder: Question.nullable(),
  team_need: phrase.max(300).nullable().optional().describe('Besoin d’équipe à signaler à la direction, sinon null'),
});
const conclusion = z.object({
  summary: phrase,
  decisions: z.array(decision).max(5),
  budget: Budget.nullable(),
  close: z.array(z.string()).max(20).describe('Identifiants des décisions devenues caduques'),
  resolved: z
    .array(z.number().int().min(1).max(8))
    .max(8)
    .optional()
    .describe('Numéros des demandes entre collègues effectivement réglées. Sinon tableau vide.'),
  method: Skill.nullable().describe('Méthode corrigée si enseignement durable'),
  staffing: z.array(Proposal).max(2).nullable().optional().describe('Direction seulement : changements d’équipe à soumettre à l’actionnaire'),
});
/** Un poste retenu par la direction pour la fondation, parmi les candidats que donne le serveur. */
const pick = z.object({ id, why: phrase.max(200), mission: z.string().trim().min(1).max(240).describe('Mission adaptée au produit') });
export const turns = {
  /** Réunion de fondation : la direction présente sa proposition à Ayoub, à table. */
  found: z.object({
    text: phrase.describe('Ce que tu dis à l’actionnaire à table, en français, 40 mots maximum'),
    mood: MoodSchema,
    name: z.string().trim().min(2).max(40).describe('Nom de la company : celui du produit s’il existe déjà, sinon un nom court à proposer'),
    pitch: phrase.max(300).describe('Le produit reformulé en une phrase claire'),
    strategy: z.array(phrase.max(200)).min(2).max(4).describe('Les premières semaines, dans l’ordre'),
    target: z.number().int().min(1).max(10_000_000).describe('Chiffre d’affaires mensuel visé, en euros'),
    deadline: day.describe('Échéance de la cible'),
    why: phrase.max(300).describe('Pourquoi cette cible et cette échéance, à partir des faits connus'),
    team: z.array(pick).max(6).describe('Postes à ouvrir dès la fondation, choisis parmi les candidats. Tableau vide pour commencer seule'),
    waiting: z.array(z.object({ role: z.string().trim().min(1).max(40), why: phrase.max(200) })).max(4).describe('Postes qui peuvent attendre'),
    now: z.array(z.number().int().min(0).max(2)).min(1).max(3).describe('Indices des capacités utiles dès maintenant, à partir de 0'),
    later: z.array(z.number().int().min(0).max(2)).min(1).max(3).describe('Indices des accès nécessaires, à partir de 0'),
  }),
  plan: speech.extend({
    convene: z.boolean(),
    agenda: z.array(phrase).max(3),
    order: z.array(id).max(10).describe('Ordre des interventions avant la conclusion'),
    solo: conclusion.nullable(),
  }),
  speak: speech,
  conclude: speech.extend(conclusion.shape),
  /** Agent administratif : une note sur les chiffres de la structure, jamais sur une company. */
  admin: z.object({ note: phrase.max(1500), alerts: z.array(phrase.max(200)).max(5) }),
  /** La direction retravaille une demande d'équipe, ou présente le bilan d'un recrutement. */
  staff: z.object({ note: phrase.max(1200), staffing: z.array(Proposal).max(1) }),
  work: z.object({
    team_need: phrase.max(300).nullable().optional(),
    draft: z.string().max(4000),
    ask_shareholder: Question.nullable(),
    contact: z.object({ by: z.enum(['note', 'aparte']), to: id, text: phrase, pending: z.boolean() }).nullable(),
  }),
};
export type Turn = keyof typeof turns;
export type Answer<T extends Turn> = z.infer<(typeof turns)[T]>;
export type Conclusion = z.infer<typeof conclusion>;

const message = z.string().trim().min(1).max(800);
export const Command = z.discriminatedUnion('type', [
  z.object({ type: z.literal('start'), mode: z.enum(['auto', 'meeting', 'solo']), objective: message }),
  z.object({ type: z.enum(['pause', 'resume', 'stop', 'close', 'priorities']) }),
  z.object({ type: z.literal('say'), mode: z.enum(['tous', 'a', 'crise', 'parler']), text: message, to: id.optional() }),
  z.object({
    type: z.literal('reply'),
    requestId: z.string(),
    text: message,
    amount: z.number().int().nonnegative().optional(),
    perDay: z.number().int().min(1).max(100).optional(),
    version: z.number().int().min(1).optional(),
    member: MemberSchema.optional(),
    comment: message.optional(),
    /** Réponse à la proposition de fondation : la version qu'Ayoub valide, avec ses réglages. */
    charter: CharterSchema.pick({ name: true, pitch: true, target: true, deadline: true, strategy: true })
      .extend({
        team: z.array(id).max(7),
        hours: HoursSchema.strict().refine(
          (h) => new Set(h.days).size === h.days.length && (h.mode === 'continu' || (h.start <= h.priorities && h.priorities < h.review)),
        ),
        structureId: z.string().min(1).max(60),
      })
      .strict()
      .optional(),
  }),
  z.object({ type: z.literal('retryFoundation'), failureId: z.string().min(1) }),
  /** Abandonner une company pendant sa réunion de fondation : rien n'y a encore tourné. */
  z.object({ type: z.literal('abandon') }),
  /** Ayoub modifie lui-même une fiche : prise en compte au prochain tour de l'employé. */
  z.object({ type: z.literal('member'), member: MemberSchema }),
  z.object({ type: z.literal('method'), skill: Skill, removed: z.boolean() }),
  z.object({ type: z.literal('effort'), agentId: id, value: Effort }),
  z.object({ type: z.literal('revoke'), rule: z.string() }),
  z.object({ type: z.literal('quiet'), from: z.number().int().min(0).max(23), to: z.number().int().min(0).max(23) }),
  z.object({ type: z.literal('ceiling'), value: z.number().int().min(0).max(100000) }),
  /** Prendre ou rendre la main sur le navigateur de la company. Le mot laissé est facultatif. */
  z.object({ type: z.literal('control'), action: z.enum(['take', 'return']), agentId: id.optional(), note: message.max(400).optional() }),
  /** Niveau d'un outil d'un service branché, ou sa validation ; `*` vise tous les outils du service. */
  z.object({
    type: z.literal('tool'),
    service: z.string().min(1).max(80),
    tool: z.string().min(1).max(120),
    level: z.enum(['auto', 'validation', 'toujours', 'coupe']).optional(),
    approve: z.boolean().optional(),
  }),
  /** Débrancher un service : ses outils disparaissent et ses secrets quittent le coffre. */
  z.object({ type: z.literal('disconnect'), service: z.string().min(1).max(80) }),
  /** Relever tout de suite les ventes d'un service, sans attendre le prochain passage du capteur. */
  z.object({ type: z.literal('sense'), service: z.string().min(1).max(80) }),
  /** Mode d'un site pour le navigateur piloté ; `null` le retire de la liste. */
  z.object({
    type: z.literal('site'),
    /** Un domaine, ou une partie d'un site (« domaine/chemin »), la plus précise l'emporte. */
    domain: z.string().trim().toLowerCase().max(160).regex(/^(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[\w\-./]*)?$/),
    mode: z.enum(['auto', 'assiste', 'interdit']).nullable(),
    /** Le titulaire accepte le risque sur un site qui interdit l'accès automatisé (voir `NO_AUTOMATION`). */
    risk: z.literal(true).optional(),
  }),
]);
export type Command = z.infer<typeof Command>;

/** Formats de secrets reconnus : clés, jetons, « mot de passe : … », codes à usage unique. */
const SECRET =
  /(?:-----BEGIN [\w ]*PRIVATE KEY|\b(?:sk-[\w-]{10,}|gh[pousr]_[\w-]{12,}|github_pat_\w+|AKIA[A-Z0-9]{16}|eyJ[\w-]{8,}\.[\w-]+\.[\w-]+|xox[baprs]-[\w-]+)|(?:mot de passe|password|mdp|secret|jeton|token|cl[eé] (?:d['’])?api|api[_ -]?key|code (?:de connexion|secret|sms|2fa))\s*(?:est|[:=])\s*\S+|\b(?:bearer\s+\S{8,}|(?:code|otp)\s*[:=]?\s*\d{4,8})\b|^\s*\d{4,8}\s*$)/iu;
/** Les formats sans ambiguïté : une page web qui en affiche un ne va pas au modèle telle quelle. */
const KEY = /-----BEGIN [\w ]*PRIVATE KEY-----[\s\S]*?(?:-----END [\w ]*PRIVATE KEY-----|$)|\b(?:sk-[\w-]{10,}|gh[pousr]_[\w-]{12,}|github_pat_\w+|AKIA[A-Z0-9]{16}|eyJ[\w-]{8,}\.[\w-]+\.[\w-]+|xox[baprs]-[\w-]+)/gu;

/** Filet commun, avant transport puis avant toute écriture ou construction de contexte. */
export function hasSecret(value: unknown): boolean {
  if (typeof value === 'object' && value) return Object.values(value).some(hasSecret);
  return typeof value === 'string' && SECRET.test(value);
}
/** Masque ce qui ressemble à un secret, pour écrire un texte venu de l'extérieur dans le journal. */
export function redact(text: string) {
  if (!hasSecret(text)) return text;
  const out = text.replace(new RegExp(SECRET.source, 'giu'), '•••');
  return hasSecret(out) ? '•••' : out;
}
/** Masque les seules clés et jetons reconnaissables, pour un texte destiné au modèle. */
export function maskKeys(text: string) {
  return text.replace(KEY, '•••');
}
/**
 * Données personnelles d'un client dans ce que rend un service : e-mails, téléphones et IBAN
 * n'atteignent pas le modèle. Les abonnements Claude et ChatGPT n'ont pas de contrat de
 * sous-traitance pour les données des clients.
 */
export function maskPersonal(text: string) {
  return text
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[e-mail]')
    .replace(/\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,4})?\b/g, '[IBAN]')
    .replace(/(?<![\w.])(?:\+\d{1,3}[ .-]?)?(?:\(?0\)?[ .-]?)?\d(?:[ .-]?\d{2}){4}(?![\w.])/g, '[téléphone]');
}
