import { expect, it, vi } from 'vitest';
import { Claude, gauges } from '../claude.ts';

const query = vi.hoisted(() => vi.fn());
vi.mock('@anthropic-ai/claude-agent-sdk', () => ({ query }));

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