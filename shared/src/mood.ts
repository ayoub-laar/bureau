/**
 * Humeur d'un employé, montrée par un emoji à côté de son prénom.
 *
 * Une humeur dit ce qui arrive à l'employé, pas son caractère : elle change avec
 * les événements du journal (à partir de l'étape 1) et vient toujours avec sa raison,
 * lisible au survol de la pastille.
 *
 * Ordre de priorité, du plus fort au plus faible :
 * 1. endormi : une jauge de quota est à 100 % (événement `limit.reached`) ;
 * 2. fete : un temps fort prouvé (première vente…) ;
 * 3. decu, inquiet : une mauvaise nouvelle, une attente qui bloque ;
 * 4. ravi : une bonne nouvelle (tâche réussie, décision validée…) ;
 * 5. fatigue : une jauge de quota dépasse 90 % ;
 * 6. content : le travail avance normalement.
 */
export type Mood = 'content' | 'ravi' | 'fete' | 'inquiet' | 'decu' | 'fatigue' | 'endormi';

export interface MoodInfo {
  emoji: string;
  /** Nom de l'humeur (sans accord : il vaut pour tout le monde). */
  label: string;
  /** Humeur passagère : elle s'efface d'elle-même au bout d'un moment. */
  passing: boolean;
}

export const MOODS: Record<Mood, MoodInfo> = {
  content: { emoji: '😊', label: 'Bonne humeur', passing: false },
  ravi: { emoji: '😄', label: 'Bonne nouvelle', passing: true },
  fete: { emoji: '🥳', label: 'Temps fort', passing: true },
  inquiet: { emoji: '😟', label: 'Inquiétude', passing: true },
  decu: { emoji: '😞', label: 'Mauvaise nouvelle', passing: true },
  fatigue: { emoji: '🥱', label: 'Fatigue', passing: false },
  endormi: { emoji: '😴', label: 'Sommeil', passing: false },
};

/** Humeur de fond, donnée par le quota Claude ; les humeurs passagères s'y ajoutent. */
export type BaseMood = Extract<Mood, 'content' | 'fatigue' | 'endormi'>;

/** Seuil de la fatigue : au-delà, les employés bâillent (une jauge à 90 % ou plus). */
export const FATIGUE_THRESHOLD = 90;

export function baseMoodForQuota(maxPercent: number): BaseMood {
  if (maxPercent >= 100) return 'endormi';
  if (maxPercent >= FATIGUE_THRESHOLD) return 'fatigue';
  return 'content';
}
