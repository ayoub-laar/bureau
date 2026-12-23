/**
 * Passerelle de connecteurs : chaque outil qu'un employé peut appeler a une classe (lecture,
 * écriture, destructif) et un niveau d'autorisation. Le serveur les applique à chaque appel,
 * pour Claude comme pour GPT, quoi que dise le prompt.
 */
export type ToolClass = 'lecture' | 'ecriture' | 'destructif';
/** `coupe` : l'outil n'est pas proposé, par exemple tant qu'Ayoub n'a pas validé un outil nouveau. */
export type ToolLevel = 'auto' | 'validation' | 'toujours' | 'coupe';
export interface ToolHints {
  readOnlyHint?: boolean;
  destructiveHint?: boolean;
}

const DESTRUCTIVE = /(?:^|[_\-.])(?:delete|remove|destroy|purge|drop|erase|wipe|cancel|refund|revoke|archive|supprimer|effacer|annuler|rembourser)(?:$|[_\-.])/i;
const READ = /^(?:get|list|search|read|fetch|find|lookup|view|describe|lire|chercher|lister)(?:$|[_\-.])/i;
const WRITE = /(?:^|[_\-.])(?:create|update|set|put|post|send|publish|upload|edit|write|add|insert|merge|deploy|pay|charge|or_create)(?:$|[_\-.])/i;

/**
 * Classe d'un outil, d'après les annotations du serveur MCP puis le verbe de son nom.
 * Une annotation destructrice l'emporte. Un outil inconnu compte comme une écriture.
 */
export function classify(name: string, hints: ToolHints = {}): ToolClass {
  if (hints.destructiveHint === true || DESTRUCTIVE.test(name)) return 'destructif';
  if (hints.readOnlyHint === true) return 'lecture';
  if (READ.test(name) && !WRITE.test(name)) return 'lecture';
  return 'ecriture';
}

/** Niveau pré-rempli : la lecture est automatique, le reste attend une validation. */
export function defaultLevel(c: ToolClass): ToolLevel {
  return c === 'lecture' ? 'auto' : c === 'ecriture' ? 'validation' : 'toujours';
}
