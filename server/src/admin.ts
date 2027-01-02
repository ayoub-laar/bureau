import { randomUUID } from 'node:crypto';
import { ADMIN_MEMBER, hasSecret, turns, type StructureFigures } from '@bureau/shared';
import type { Provider, Usage } from './provider.ts';

/**
 * L'agent administratif d'une structure. Il ne reçoit que les chiffres calculés par le serveur :
 * ni journal, ni mémoire, ni connecteur d'une company. Ses outils de recherche et de méthode
 * ne renvoient rien. Les déclarations viennent à l'étape 4, en mode Assisté.
 */
export function adminPrompt(f: StructureFigures, today: string) {
  const s = f.structure;
  return JSON.stringify({
    instruction:
      'Rédige une note courte pour l’actionnaire sur la structure : chiffre d’affaires, distance aux plafonds et au seuil de TVA, prochaines échéances. ' +
      'Sépare les faits des recommandations. Aucune déclaration ni paiement : tu prépares seulement.',
    jour: today,
    structure: { nom: s.name, titulaire: s.holder, forme: s.form, activite: s.activity, tva: s.vat, versement_liberatoire: s.liberatory, declarations: s.rhythm },
    chiffre_affaires: { annee: f.year, total: f.revenue, par_company: f.byCompany.map((c) => [c.company, c.amount]), par_mois: f.byMonth },
    plafonds: { micro: f.limit, tva: f.vat, tva_majore: f.vatMajor, source: 'Valeurs 2026 vérifiées le 19 décembre 2026' },
    echeances: f.deadlines,
    alertes_du_serveur: f.alerts,
  });
}

export async function adminNote(f: StructureFigures, provider: Provider, today: string, agent = ADMIN_MEMBER, signal = new AbortController().signal) {
  let usage: Usage | undefined;
  const prompt = adminPrompt(f, today);
  if (hasSecret(prompt)) throw new Error('Contexte invalide');
  const raw = await provider.run({
    company: f.structure.name,
    agent,
    turn: 'admin',
    effort: 'medium',
    prompt,
    signal,
    // Aucune recherche dans un journal, aucune méthode de company.
    search: () => '',
    method: () => 'Indisponible',
    quota: () => undefined,
    limit: () => undefined,
    usage: (u) => {
      usage = u;
    },
  });
  if (hasSecret(raw)) throw new Error('Réponse refusée');
  const out = turns.admin.parse(raw);
  return { id: randomUUID(), at: new Date().toISOString(), note: out.note, alerts: out.alerts, tokens: usage ? usage.input + usage.output : 0 };
}
