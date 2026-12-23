import { expect, it, vi } from 'vitest';
import { teamTemplate } from '@bureau/shared';
import { Claude, gauges } from '../claude.ts';
import type { Call } from '../provider.ts';

const query = vi.hoisted(() => vi.fn());
vi.mock('@anthropic-ai/claude-agent-sdk', () => ({ query, createSdkMcpServer: () => ({}), tool: () => ({}) }));

it('montre une fenêtre encore vierge et privilégie le seuil de blocage sur l’arrondi', () => {
  const snapshot = {
    rate_limits: {
      five_hour: { utilization: 0, resets_at: null },
      seven_day: { utilization: 100, utilization_precise: 99.9, resets_at: '2026-02-20T00:00:00Z' },
    },
  };
  expect(gauges(snapshot as Parameters<typeof gauges>[0])).toMatchObject({ session: 0, sessionResetsAt: null, week: 100 });
  snapshot.rate_limits.five_hour.utilization = -1;
  expect(gauges(snapshot as Parameters<typeof gauges>[0])).toBeNull();
});

it.each([
  [0, 40, false, null],
  [100, 40, false, 'épuisé'],
  [30, 100, false, 'épuisé'],
  [30, null, false, 'vérifier'],
  [30, 40, true, 'payant'],
] as const)('contrôle le quota avant la création sans envoyer de message (%#)', async (session, week, paid, reason) => {
  const claude = new Claude();
  vi.spyOn(claude, 'check').mockResolvedValue(null);
  const close = vi.fn();
  query.mockReturnValueOnce({
    accountInfo: async () => ({ subscriptionType: 'max', apiKeySource: 'none' }),
    usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET: async () => ({
      rate_limits_available: true,
      rate_limits: {
        five_hour: { utilization: session },
        seven_day: { utilization: week },
        extra_usage: { is_enabled: paid },
      },
    }),
    close,
  });
  const result = await claude.checkFoundation();
  if (reason) expect(result).toContain(reason);
  else expect(result).toBeNull();
  const { prompt, options } = query.mock.lastCall![0];
  expect(await prompt.next()).toEqual({ value: undefined, done: true });
  expect(options).toMatchObject({ tools: [], settingSources: [], persistSession: false, strictMcpConfig: true });
  expect(close).toHaveBeenCalledOnce();
});

it.each([
  [{ status: 'rejected', resetsAt: 1798761600, errorCode: 'credits_required' }, 'model', 0],
  [{ status: 'rejected', resetsAt: 1798761600, rateLimitType: 'five_hour' }, 'limit', 1],
  [{ status: 'rejected', resetsAt: 1798761600, rateLimitType: 'seven_day', errorCode: 'credits_required' }, 'limit', 1],
] as const)('un modèle hors abonnement n’est pas un quota épuisé (%#)', async (rate_limit_info, reason, limits) => {
  const claude = new Claude();
  vi.spyOn(claude, 'check').mockResolvedValue(null);
  query.mockReturnValueOnce({
    accountInfo: async () => ({ subscriptionType: 'max', apiKeySource: 'none' }),
    usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET: async () => ({
      rate_limits_available: true,
      rate_limits: { five_hour: { utilization: 10 }, seven_day: { utilization: 20 }, extra_usage: { is_enabled: false } },
    }),
    async *[Symbol.asyncIterator]() {
      yield { type: 'rate_limit_event', rate_limit_info };
    },
    close: vi.fn(),
  });
  const limit = vi.fn();
  const agent = { ...teamTemplate('shop-ecom').members[0]!, model: 'fable' as const };
  const call: Call = {
    company: 'Essai', agent, turn: 'speak', effort: 'low', prompt: 'Bonjour', signal: new AbortController().signal,
    search: () => '', method: () => '', quota: vi.fn(), limit, usage: vi.fn(),
  };
  await expect(claude.run(call)).rejects.toThrow(reason);
  expect(limit).toHaveBeenCalledTimes(limits);
});
