import { ToolError, type UpstreamTool } from './local-mcp.ts';

export class NeedsReconnection extends Error {}
/** L'appel est parti, mais sa réponse n'est pas arrivée : il a peut-être eu lieu. */
export class UncertainError extends Error {}

/** L'app n'a pas ce droit chez la plateforme : reconnecter ne suffit pas, il faut l'ajouter. */
export class MissingRight extends ToolError {}

/** La part du coffre d'une seule connexion : un adaptateur ne voit ni les autres services, ni les autres companies. */
export interface Slot {
  id: string;
  company: string;
  get(name: string): string | undefined;
  put(name: string, value: string): void;
}
/**
 * Ce qu'un capteur relève : des faits, sans aucune donnée d'acheteur. Un même fait peut revenir
 * d'un relevé à l'autre, le journal ne le compte qu'une fois.
 */
export interface Reading {
  /** Commandes payées que l'acheteur ne peut plus annuler seul. Montants en euros. */
  sales: { order: string; amount: number; at: number; label: string }[];
  /** Annulations et remboursements aboutis. Sans montant : tout ce qui reste de la commande. */
  refunds: { id: string; order: string; amount?: number; at: number; label: string }[];
  /** Où reprendre au prochain relevé. Seul l'adaptateur sait le lire. */
  cursor: Record<string, number>;
  /** Il reste des pages : relever encore sans attendre le prochain passage. */
  more: boolean;
  /** Au premier relevé : la boutique vendait-elle déjà avant sa connexion ? */
  earlier?: boolean;
  toShip: { count: number; due: number | null };
  /** Demandes de retour à traiter, et conversations sans réponse. `null` : non suivi. */
  returns: number | null;
  messages: { count: number; since: number | null } | null;
  /** Ce que le relevé ne couvre pas, en clair. */
  notes: string[];
}

/**
 * Adaptateur relu d'une API officielle : adresse fixe, peu d'outils, paramètres validés. Il se
 * présente à la passerelle comme un serveur MCP, avec les mêmes classes et la même validation.
 */
export interface ApiAdapter {
  tools(): UpstreamTool[];
  /** Range les identifiants de l'app et rend la page d'autorisation, à ouvrir dans le navigateur d'Ayoub. */
  authorize(slot: Slot, fields: Record<string, string>, state: string): string;
  /** Échange le code contre des jetons et fixe la ressource (une boutique). */
  finish(slot: Slot, code: string): Promise<{ resource?: string; resourceId?: string }>;
  call(slot: Slot, name: string, args: Record<string, unknown>, signal?: AbortSignal): Promise<string>;
  /** Relever les ventes depuis `from` (connexion), en reprenant à `cursor`. Lecture seule, sans modèle. */
  sense?(slot: Slot, o: { from: number; cursor: Record<string, number> }, signal?: AbortSignal): Promise<Reading>;
}
