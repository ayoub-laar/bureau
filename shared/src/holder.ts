import { z } from 'zod';

/**
 * Fiche du titulaire : ses coordonnées, pour que l'équipe remplisse une inscription à sa place.
 * Elles vivent dans le coffre. Un employé demande « l'e-mail » ou « le SIRET » ; la passerelle
 * l'écrit dans la page. Les champs de `HOLDER_PRIVATE` sont ensuite masqués partout, page comprise ;
 * un nom ou une ville affichés par le site restent lisibles.
 */
export const HOLDER_FIELDS = {
  prenom: 'Prénom',
  nom: 'Nom',
  naissance: 'Date de naissance',
  email: 'E-mail',
  telephone: 'Téléphone',
  adresse: 'Adresse',
  code_postal: 'Code postal',
  ville: 'Ville',
  entreprise: 'Nom officiel de l’entreprise',
  siret: 'SIRET',
} as const;
export type HolderField = keyof typeof HOLDER_FIELDS;
export const HOLDER_NAMES = Object.keys(HOLDER_FIELDS) as [HolderField, ...HolderField[]];
/** Une valeur vide efface le champ. */
export const HolderSchema = z.partialRecord(z.enum(HOLDER_NAMES), z.string().trim().max(200));
/** Champs que rien ne laisse voir au modèle, même quand une page les affiche. */
export const HOLDER_PRIVATE: readonly string[] = ['naissance', 'email', 'telephone', 'adresse', 'siret'];
