import { hasSecret, MODEL_INFO, type BureauEvent, type Company, type OfficeState, type TeamMember } from '@bureau/shared';

/** Part du contexte réservée au jour 0 : assez pour s'en servir, sans écraser le reste. */
export const MAX_DAY_ZERO = 8000;

export const MAX_CONTEXT = 32000;
export function activeDecisions(events: BureauEvent[]) {
  const closed = new Set(events.filter((e) => e.type === 'decision.closed').map((e) => e.payload.decisionId));
  return events
    .filter((e) => e.type === 'decision.made')
    .map((e) => e.payload)
    .filter((d) => !closed.has(d.decisionId));
}

function weekStart(day: string) {
  const d = new Date(day);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

// Résumés extractifs. La première phrase de chaque période provient du bilan signé par la direction.
export function periods(events: BureauEvent[], today: string) {
  const days = events.filter((e) => e.type === 'day.ended').map((e) => ({ date: e.dayId, text: e.payload.summary }));
  const weeks = new Map<string, string[]>(),
    months = new Map<string, string[]>();
  for (const d of days) {
    const monday = weekStart(d.date);
    const key = d.date.slice(0, 7) + '/' + monday;
    const values = weeks.get(key) ?? [];
    values.push(d.text.slice(0, 90));
    weeks.set(key, values);
  }
  const current = today.slice(0, 7);
  for (const [week, texts] of weeks) {
    const key = week.slice(0, 7);
    if (key === current) continue;
    const values = months.get(key) ?? [];
    values.push(texts.at(-1)!.slice(0, 48));
    months.set(key, values);
  }
  return {
    jours: days.slice(-3),
    semaines: [...weeks].filter(([k]) => k.startsWith(current)).map(([k, v]) => [k.slice(8), v.join(' · ')]),
    mois: [...months].map(([k, v]) => [k, v.join(' · ')]),
  };
}
export function lookup(events: BureauEvent[], term: string) {
  if (term.trim().length < 3 || hasSecret(term)) return '';
  const matches: string[] = [];
  for (let i = events.length - 1; i >= 0 && matches.length < 4; i--) {
    const e = events[i]!;
    const text = JSON.stringify(e.payload);
    if (text.toLocaleLowerCase().includes(term.toLocaleLowerCase())) matches.push(e.dayId + ' ' + e.type + ' ' + text.slice(0, 360));
  }
  return matches.join('\n') || 'Aucun résultat';
}

function staffingStatus(events: BureauEvent[]) {
  const answers = new Map(events.flatMap((e) => (e.type === 'approval.answered' ? [[e.payload.requestId, e.payload] as const] : [])));
  return events
    .flatMap((e) => (e.type === 'approval.requested' && e.payload.staffing ? [[e.payload.requestId, e.payload.title, e.payload.staffing] as const] : []))
    .slice(-6)
    .map(([id, title, st]) => {
      const a = answers.get(id);
      const status = !a ? 'en attente' : a.answer === 'accepte' ? (a.modified ? 'acceptée avec la fiche modifiée par l’actionnaire' : 'acceptée') : a.answer === 'revise' ? 'à réviser' : 'refusée';
      return [st.staffingId, 'v' + st.version, title, status, a?.comment ?? ''];
    });
}

export function context(
  events: BureauEvent[],
  office: OfficeState,
  team: TeamMember[],
  agent: TeamMember,
  instruction: string,
  pending: string[],
  company?: Company,
  resultats?: object,
  demarche?: string,
) {
  // Le jour 0 d'une company existante : texte, liens et fichiers, tronqués à leur part.
  const seed = events.find((e) => e.type === 'memory.seeded');
  let budget = MAX_DAY_ZERO;
  const cut = (t: string) => {
    const part = t.slice(0, Math.max(0, budget));
    budget -= part.length;
    return part;
  };
  const jour0 =
    seed?.type === 'memory.seeded'
      ? {
          texte: cut(seed.payload.text),
          liens: seed.payload.links,
          fichiers: seed.payload.files.map((f) => [f.name, cut(f.text)]),
        }
      : undefined;
  const relevant = events.filter((e) =>
    ['shareholder.said', 'help.answered', 'approval.answered', 'message.said', 'note.sent', 'action.done', 'aside.ended'].includes(e.type),
  );
  const recent = relevant.slice(-16).map((e) => [e.type, e.agentId, JSON.stringify(e.payload).slice(0, 900)]);
  const summaries = periods(events, office.dayId!);
  const skills = office.skills.filter((s) => s.members.includes(agent.id));
  const tasks = office.agents[agent.id]!.folders.map((t) => [t.taskId, t.title]);
  const answers = events.filter((e) => e.type === 'help.answered' || e.type === 'approval.answered');
  const help = events
    .filter((e) => e.type === 'help.requested')
    .filter((e) => e.agentId === agent.id && !!e.payload.taskId && tasks.some(([id]) => id === e.payload.taskId))
    .slice(-4)
    .map((e) => {
      const a = answers.find((x) => x.payload.requestId === e.payload.requestId);
      return [e.payload.question, a?.type === 'help.answered' ? a.payload.text : 'En attente, aucun accord'];
    });
  const parts = {
    instruction,
    jour: office.dayId,
    objectif: office.goal?.title,
    // Fixé par Ayoub à la création : l'équipe ne peut ni le remplacer ni redéfinir sa métrique.
    objectif_fixe: company?.objective
      ? { ...company.objective, regle: 'Métrique, cible et échéance fixées par l’actionnaire. Ne les remplace pas et ne les redéfinis pas.' }
      : undefined,
    resultats,
    demarche_ouverte: demarche,
    projet: company?.project,
    fondation_validee: office.name && office.charter ? {
      produit: office.charter.pitch, strategie: office.charter.strategy, maintenant: office.charter.now,
      sans_acces: office.charter.later, regle: 'Le plan ne donne aucun accès et n’autorise aucune dépense.',
    } : undefined,
    vision: company?.vision,
    comptes_existants: company?.access?.length ? company.access : undefined,
    jour0,
    equipe: team.map((m) => [m.id, m.name, m.role]),
    modeles_recrutement: agent.id === office.leadId && company?.only
      ? Object.entries(MODEL_INFO).filter(([, m]) => m.provider === company.only).map(([id]) => id)
      : undefined,
    fiche: [agent.id, agent.mission, agent.temperament],
    interdits:
      'Aucune dépense, promesse ou publication. Aucun prix, accord ou historique inventé. Respecte tes promesses. Ne garde rien d’impayé. Aucune réclamation sans suite.',
    arbitrages: help,
    notes: events
      .filter((e) => e.type === 'note.sent')
      .filter((e) => e.payload.to.includes(agent.id))
      .slice(-6)
      .map((e) => [e.agentId, e.payload.text.slice(0, 400)]),
    decisions: activeDecisions(events),
    // La direction voit ses demandes d'équipe et la réponse d'Ayoub à chaque version.
    equipe_demandes: agent.id === office.leadId ? staffingStatus(events) : undefined,
    taches: tasks,
    demandes: pending.slice(0, 8).map((text, i) => i + 1 + '. ' + text),
    methodes: skills.map((s) => [s.id, s.description]),
    consignes: skills.filter((s) => s.id === 'redaction').map((s) => s.content),
    ...summaries,
    echanges: recent,
  };
  let result = JSON.stringify(parts);
  for (const list of [parts.echanges, parts.taches, parts.notes, parts.mois, parts.semaines]) {
    const keep = list === parts.echanges ? 3 : 0;
    while (result.length > MAX_CONTEXT && list.length > keep) {
      list.shift();
      result = JSON.stringify(parts);
    }
  }
  if (result.length > MAX_CONTEXT || hasSecret(parts)) throw new Error('Contexte invalide');
  return result;
}
