import type { Charter, Objective } from './events.ts';

/**
 * Réunion de fondation (étape 3.5) : ce que la scène, le serveur et l'interface lisent de la
 * même façon. La métrique de l'objectif est toujours le chiffre d'affaires prouvé : il vient
 * des connecteurs, jamais d'un agent, et l'équipe ne peut pas le redéfinir.
 */
export const REVENUE_METRIC = 'Chiffre d’affaires mensuel prouvé (€)';

const euroFormat = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
export const euros = (n: number) => euroFormat.format(n) + ' €';
const dateFormat = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' });
/** « 30 juin 2027 », à partir d'une date `AAAA-MM-JJ`. */
export const longDate = (day: string) => dateFormat.format(new Date(day + 'T12:00:00Z'));

/** Dernière échéance acceptée à la fondation : cinq ans. Au-delà, c'est une erreur de saisie ou de modèle. */
export const lastDeadline = (today: string) => `${Number(today.slice(0, 4)) + 5}-12-31`;
export const deadlineOk = (day: string, today: string) => day > today && day <= lastDeadline(today);

/** L'objectif verrouillé à la fondation, à partir de la cible et de l'échéance validées. */
export function objectiveOf(c: Pick<Charter, 'target' | 'deadline'>): Objective {
  return {
    result: `${euros(c.target)} de chiffre d’affaires par mois d’ici le ${longDate(c.deadline)}`,
    metric: REVENUE_METRIC,
    target: c.target,
    deadline: c.deadline,
  };
}

/** La métrique est-elle un chiffre d'affaires par mois ? Seule cette métrique avance avec les ventes. */
const monthlyRevenue = (metric: string) => /chiffre d.affaires|\bCA\b/iu.test(metric) && /mensuel|par mois/iu.test(metric);

/** Ce que montre le tableau de l'objectif, dans l'entrée. */
export function goalOf(o: Objective) {
  return {
    title: o.result, detail: `${o.metric} · cible ${o.target} · échéance ${o.deadline}`, progress: 0,
    ...(monthlyRevenue(o.metric) ? { revenueTarget: o.target } : {}),
  };
}

/** Les lignes que la direction écrit au tableau de la salle de réunion. */
export function charterLines(c: Pick<Charter, 'name' | 'target' | 'deadline' | 'team' | 'strategy'>) {
  return [
    c.name,
    `CA mensuel de ${euros(c.target)} d’ici le ${longDate(c.deadline)}`,
    'Avec ' + (c.team.length ? c.team.map((t) => `${t.member.name} (${t.member.role})`).join(', ') : 'la direction seule, pour commencer'),
    ...c.strategy,
  ];
}
