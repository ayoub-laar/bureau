import {
  LOAD_TEST_EXTRAS,
  MAX_MEMBERS,
  memberId,
  MemberSchema,
  MODEL_INFO,
  StaffingSchema,
  TEAM_TEMPLATES,
  type BureauEvent,
  type Proposal,
  type Staffing,
  type TeamMember,
} from '@bureau/shared';

/**
 * Changements d'équipe : la direction propose, Ayoub valide une version précise, le serveur
 * applique. Rien ici n'accorde d'accès ni ne touche au budget : les accès demandés restent
 * une liste à valider plus tard, un par un.
 */

/** Hypothèses par défaut, remplacées par la mesure dès trois tours connus du même modèle. */
const DEFAULT_TOKENS = { claude: 12000, gpt: 32000 };
const TURNS_PER_DAY = 8;

export function estimate(model: TeamMember['model'], events: BureauEvent[], members: Record<string, TeamMember>) {
  const provider = MODEL_INFO[model].provider;
  const sizes = events
    .filter((e) => e.type === 'usage.recorded' && !!e.agentId && members[e.agentId]?.model === model)
    .map((e) => (e.type === 'usage.recorded' ? e.payload.input + e.payload.output : 0))
    .filter((n) => n > 0);
  const measured = sizes.length >= 3;
  return {
    provider,
    tokensPerTurn: Math.round(measured ? sizes.reduce((a, b) => a + b, 0) / sizes.length : DEFAULT_TOKENS[provider]),
    turnsPerDay: TURNS_PER_DAY,
    measured,
  };
}

/** Apparence d'une recrue : une silhouette d'équipe prête que personne ne porte encore. */
function look(name: string, team: TeamMember[]) {
  const pool = [...TEAM_TEMPLATES.flatMap((t) => t.members), ...LOAD_TEST_EXTRAS];
  const used = new Set(team.map((m) => m.color));
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const free = pool.filter((m) => !used.has(m.color));
  return (free.length ? free : pool)[h % (free.length || pool.length)]!;
}

/**
 * Transforme une proposition de la direction en demande versionnée. Lève une erreur si elle
 * est incomplète ou impossible : employé inconnu, direction visée, effectif plein.
 */
export function toStaffing(
  p: Proposal,
  ctx: { team: TeamMember[]; lead: string; events: BureauEvent[]; members: Record<string, TeamMember>; staffingId: string; version: number; openHires: number },
): Staffing {
  const current = p.agent ? ctx.team.find((m) => m.id === p.agent) : undefined;
  const base = {
    staffingId: ctx.staffingId,
    version: ctx.version,
    kind: p.kind,
    need: p.need,
    duration: { temporary: p.temporary, until: p.temporary ? (p.until ?? undefined) : undefined },
    expected: p.expected,
    measure: p.measure,
    review: p.review,
    access: p.access,
    quota: p.quota,
    spend: p.spend,
  };
  if (p.kind === 'embauche') {
    if (!p.name || !p.role || !p.mission || !p.model) throw new Error('Fiche incomplète');
    if (ctx.team.length + ctx.openHires >= MAX_MEMBERS) throw new Error('Effectif plein');
    const member: TeamMember = {
      ...look(p.name, ctx.team),
      id: memberId(p.name, ctx.team.map((m) => m.id)),
      name: p.name,
      role: p.role,
      mission: p.mission,
      model: p.model,
      temperament: p.temperament ?? 'appliqué',
      lead: undefined,
    };
    return StaffingSchema.parse({
      ...base,
      member: MemberSchema.parse(member),
      estimate: estimate(p.model, ctx.events, ctx.members),
    });
  }
  if (!current || current.id === ctx.lead) throw new Error('Employé invalide');
  if (p.kind === 'modification') {
    const member = MemberSchema.parse({
      ...current,
      role: p.role ?? current.role,
      mission: p.mission ?? current.mission,
      model: p.model ?? current.model,
      temperament: p.temperament ?? current.temperament,
    });
    return StaffingSchema.parse({ ...base, agentId: current.id, member, estimate: estimate(member.model, ctx.events, ctx.members) });
  }
  const takeover = p.takeover && p.takeover !== current.id && ctx.team.some((m) => m.id === p.takeover) ? p.takeover : ctx.lead;
  return StaffingSchema.parse({ ...base, agentId: current.id, takeover });
}

/** Titre et détail lisibles dans les demandes et le parapheur. */
export function describe(st: Staffing, team: TeamMember[]) {
  const who = st.member?.name ?? team.find((m) => m.id === st.agentId)?.name ?? st.agentId;
  const title =
    st.kind === 'embauche'
      ? `Recruter ${who} · ${st.member!.role}`
      : st.kind === 'modification'
        ? `Modifier la fiche de ${who}`
        : `Départ de ${who}`;
  return { title: title + (st.version > 1 ? ` · version ${st.version}` : ''), detail: st.need };
}

/** Une version modifiée par Ayoub garde l'identité de la demande : même identifiant, pas de direction. */
export function edited(st: Staffing, raw: unknown): TeamMember {
  const m = MemberSchema.parse(raw) as TeamMember;
  const id = st.kind === 'embauche' ? st.member!.id : st.agentId;
  if (m.id !== id || m.lead) throw new Error('Fiche modifiée invalide');
  return m;
}
