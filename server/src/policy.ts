export type Rule = { id: string; agent: string; site: string; action: string; perDay: number; amount: number };
export type Scope = Pick<Rule, 'agent' | 'site' | 'action' | 'amount'>;
// Liste positive. Les engagements, les validations obligatoires et tout outil inconnu restent exclus.
export function covered(request: Scope, rules: Rule[], used: Record<string, number>) {
  if (!['publier-brouillon', 'publicite'].includes(request.action) || request.amount < 0) return;
  return rules.find(
    (r) =>
      r.agent === request.agent &&
      r.action === request.action &&
      r.site === request.site &&
      r.amount >= request.amount &&
      (used[r.id] ?? 0) < r.perDay,
  );
}
export function withinBudget(
  amount: number,
  spent: number,
  budget: { amount: number; until: number } | null,
  ceiling: number,
  now: number,
) {
  return !!budget && now < budget.until && amount >= 0 && spent >= 0 && spent + amount <= Math.min(ceiling, budget.amount);
}
