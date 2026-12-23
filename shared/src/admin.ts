import { teamTemplate, type TeamMember } from './team.ts';
import type { Structure } from './events.ts';

/**
 * Structure juridique : chiffre d'affaires, plafonds, seuils de TVA et échéances. Calculs du
 * serveur, sans modèle. L'agent administratif ne reçoit que ce résultat.
 */

/**
 * Micro-entreprise, valeurs 2026-2028 vérifiées le 19 décembre 2026 : plafonds revalorisés,
 * seuils de franchise de TVA inchangés (economie.gouv.fr, CCI Paris IDF). À revérifier avant
 * l'étape 4, qui prépare les déclarations.
 */
export const MICRO_2026 = {
  vente: { plafond: 203100, tva: 85000, tvaMajore: 93500 },
  services: { plafond: 83600, tva: 37500, tvaMajore: 41250 },
  verifie: '2026-12-19',
} as const;

/** L'agent administratif : le même avatar dans les locaux de chaque company rattachée. */
export const ADMIN_MEMBER: TeamMember = {
  ...teamTemplate('saas').members.find((m) => m.name === 'Yanis')!,
  id: 'agt_admin',
  name: 'Gaspard',
  role: 'Administration',
  mission: 'Suit le chiffre d’affaires de la structure, ses plafonds et ses échéances. Prépare les déclarations en mode Assisté.',
  model: 'sonnet',
  temperament: 'méticuleux',
  color: '#9aa5b1',
  top: { style: 'cardigan', color: '#56606e', accent: '#d8dde3' },
  accessory: 'glasses',
  lead: undefined,
};

const iso = (d: Date) => d.toISOString().slice(0, 10);
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0));

/**
 * Prochaines déclarations URSSAF. Mensuel : le chiffre d'un mois se déclare avant la fin du
 * mois suivant. Trimestriel : 30 avril, 31 juillet, 31 octobre et 31 janvier.
 */
export function deadlines(rhythm: Structure['rhythm'], today: string, count = 2) {
  const d = new Date(today + 'T12:00:00Z');
  const out: { date: string; label: string }[] = [];
  const months = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  for (let k = 0; out.length < count && k < 24; k++) {
    const y = d.getUTCFullYear(),
      m = d.getUTCMonth() + k;
    const due = lastDay(y, m);
    if (iso(due) < today) continue;
    const prev = new Date(Date.UTC(y, m - 1, 1));
    if (rhythm === 'mensuel') out.push({ date: iso(due), label: `Déclaration de ${months[prev.getUTCMonth()]} ${prev.getUTCFullYear()}` });
    else if ([0, 3, 6, 9].includes(due.getUTCMonth())) {
      const q = due.getUTCMonth() === 0 ? 4 : due.getUTCMonth() / 3;
      out.push({ date: iso(due), label: `Déclaration du ${q}${q === 1 ? 'er' : 'e'} trimestre ${due.getUTCMonth() === 0 ? due.getUTCFullYear() - 1 : due.getUTCFullYear()}` });
    }
  }
  return out;
}

export interface Revenue {
  companyId: string;
  company: string;
  at: string;
  amount: number;
}

export interface StructureFigures {
  structure: Structure;
  /** Micro-entreprise : plafonds, TVA, échéances et agent administratif. Sinon, chiffre d'affaires seul. */
  managed: boolean;
  year: number;
  /** Chiffre d'affaires prouvé de l'année civile, et sa part par company. */
  revenue: number;
  byCompany: { companyId: string; company: string; amount: number }[];
  byMonth: Record<string, number>;
  limit: number;
  vat: number;
  vatMajor: number;
  deadlines: { date: string; label: string }[];
  alerts: string[];
}

/** Chiffres de la structure : la somme des ventes prouvées de ses companies, et les alertes. */
export function figures(structure: Structure, revenues: Revenue[], today: string): StructureFigures {
  const year = Number(today.slice(0, 4));
  const mine = revenues.filter((r) => r.at.startsWith(String(year)));
  const revenue = Math.round(mine.reduce((n, r) => n + r.amount, 0) * 100) / 100;
  const byCompany = new Map<string, { companyId: string; company: string; amount: number }>();
  const byMonth: Record<string, number> = {};
  for (const r of mine) {
    const c = byCompany.get(r.companyId) ?? { companyId: r.companyId, company: r.company, amount: 0 };
    c.amount = Math.round((c.amount + r.amount) * 100) / 100;
    byCompany.set(r.companyId, c);
    const month = r.at.slice(0, 7);
    byMonth[month] = Math.round(((byMonth[month] ?? 0) + r.amount) * 100) / 100;
  }
  const managed = structure.form === 'micro';
  const t = managed ? MICRO_2026[structure.activity] : { plafond: 0, tva: 0, tvaMajore: 0 };
  const next = managed ? deadlines(structure.rhythm, today) : [];
  const alerts: string[] = [];
  const pct = (n: number) => Math.round((revenue / n) * 100);
  if (managed && revenue >= t.plafond * 0.8) alerts.push(`Chiffre d’affaires à ${pct(t.plafond)} % du plafond de la micro-entreprise.`);
  if (managed && structure.vat === 'franchise' && revenue >= t.tva * 0.8)
    alerts.push(`Chiffre d’affaires à ${pct(t.tva)} % du seuil de franchise de TVA.`);
  const soon = next.find((d) => (Date.parse(d.date) - Date.parse(today)) / 86400000 <= 15);
  if (soon) alerts.push(`${soon.label} avant le ${new Date(soon.date).toLocaleDateString('fr-FR')}.`);
  return {
    structure,
    managed,
    year,
    revenue,
    byCompany: [...byCompany.values()],
    byMonth,
    limit: t.plafond,
    vat: t.tva,
    vatMajor: t.tvaMajore,
    deadlines: next,
    alerts,
  };
}
