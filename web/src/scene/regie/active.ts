import type { Regie } from './regie.ts';

/** La régie de la scène affichée : l'interface s'en sert pour cadrer un employé. */
let active: Regie | null = null;

export function setActiveRegie(r: Regie | null) {
  active = r;
}

export function activeRegie() {
  return active;
}
