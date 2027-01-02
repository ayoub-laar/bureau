import { chmodSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { afterEach, expect, it, vi } from 'vitest';
import { rosterOf, type BureauEvent, type Company } from '@bureau/shared';
import { Codex, DISABLED_FEATURES, gptGauges, NO_DISK, strictSchema, type RateLimits } from '../codex.ts';
import { Engine } from '../engine.ts';
import type { Call, Provider } from '../provider.ts';

const team = rosterOf({ team: 'shop-ecom', extras: false });
const samir = team.find((m) => m.name === 'Samir')!;
const speech = { text: 'Voici mon avis.', mood: 'content', to: [], proposal: null, ask_shareholder: null };
const free: RateLimits = {
  primary: { usedPercent: 12, windowDurationMins: 300, resetsAt: 1797710258 },
  secondary: { usedPercent: 40, windowDurationMins: 10080, resetsAt: 1798146755 },
  credits: { hasCredits: false, unlimited: false },
};

/** Un faux `codex login status`, pour ne jamais toucher au vrai compte. */
function fakeBinary() {
  const file = join(mkdtempSync(join(tmpdir(), 'bureau-codex-')), 'codex');
  writeFileSync(file, '#!/bin/sh\necho "Logged in using ChatGPT" >&2\n');
  chmodSync(file, 0o755);
  return () => file;
}
function call(over: Partial<Call> = {}): Call {
  return {
    company: 'Alpha',
    agent: samir,
    turn: 'speak',
    effort: 'low',
    prompt: 'Contexte de test',
    signal: new AbortController().signal,
    search: (t) => 'trouvé : ' + t,
    method: (id) => 'méthode ' + id,
    quota: vi.fn(),
    limit: vi.fn(),
    usage: vi.fn(),
    ...over,
  };
}
const saved = { OPENAI_API_KEY: process.env.OPENAI_API_KEY, CODEX_API_KEY: process.env.CODEX_API_KEY };
afterEach(() => {
  for (const [k, v] of Object.entries(saved)) if (v === undefined) delete process.env[k];
  else process.env[k] = v;
});

it('isole chaque tour GPT : modèle, effort, bac à sable sans disque, outils coupés, passerelle à jeton', async () => {
  let seen: { options: unknown; config: Record<string, unknown>; env: Record<string, string>; overrides: string[] } | undefined;
  let tool = '';
  const codex = new Codex({
    binary: fakeBinary(),
    readLimits: async () => free,
    start: (options, config, env, overrides) => {
      seen = { options, config, env, overrides };
      return {
        run: async (input) => {
          expect(input).toContain('Tu travailles pour Alpha.');
          const server = (config.mcp_servers as { bureau: { url: string } }).bureau;
          // Sans jeton, la passerelle refuse ; avec, elle ne liste que les deux outils en lecture.
          expect((await fetch(server.url, { method: 'POST' })).status).toBe(401);
          const client = new Client({ name: 'test', version: '1' });
          await client.connect(
            new StreamableHTTPClientTransport(new URL(server.url), {
              requestInit: { headers: { authorization: 'Bearer ' + env.BUREAU_MCP_TOKEN } },
            }),
          );
          const { tools } = await client.listTools();
          expect(tools.map((t) => t.name).sort()).toEqual(['methode', 'recherche']);
          const out = await client.callTool({ name: 'recherche', arguments: { terme: 'budget' } });
          tool = (out.content as { text: string }[])[0]!.text;
          await client.close();
          return {
            items: [
              { id: '0', type: 'tool_call', tool: 'exec' },
              { id: '1', type: 'mcp_tool_call', server: 'bureau', tool: 'recherche', arguments: {}, status: 'completed' },
            ],
            finalResponse: JSON.stringify(speech),
            usage: { input_tokens: 120, cached_input_tokens: 0, cache_write_input_tokens: 0, output_tokens: 30, reasoning_output_tokens: 5 },
          };
        },
      };
    },
  });
  const c = call();
  expect(await codex.run(c)).toEqual(speech);
  expect(tool).toBe('trouvé : budget');
  expect(seen!.options).toMatchObject({
    model: 'gpt-6.2-sol',
    sandboxMode: 'read-only',
    modelReasoningEffort: 'low',
    networkAccessEnabled: false,
    webSearchMode: 'disabled',
    approvalPolicy: 'never',
    skipGitRepoCheck: true,
  });
  expect(seen!.overrides).toEqual(NO_DISK);
  const features = seen!.config.features as Record<string, boolean>;
  for (const f of DISABLED_FEATURES) expect(features[f]).toBe(false);
  expect(Object.keys(seen!.env).sort()).toEqual(expect.arrayContaining(['BUREAU_MCP_TOKEN', 'PATH']));
  expect(Object.keys(seen!.env).some((k) => /API_KEY|ANTHROPIC|OPENAI/.test(k))).toBe(false);
  expect(c.usage).toHaveBeenCalledWith(expect.objectContaining({ input: 120, output: 30, usd: null }));
  expect(c.quota).toHaveBeenCalledWith(expect.objectContaining({ provider: 'gpt', session: 12, week: 40 }));
});

it('refuse un résultat obtenu avec un outil interdit, une clé API ou du crédit payant', async () => {
  const forbidden = new Codex({
    binary: fakeBinary(),
    readLimits: async () => free,
    start: () => ({
      run: async () => ({
        items: [{ id: '1', type: 'command_execution', command: 'cat ~/.ssh/id_ed25519', aggregated_output: '', status: 'failed' }],
        finalResponse: JSON.stringify(speech),
        usage: null,
      }),
    }),
  });
  await expect(forbidden.run(call())).rejects.toThrow('outil:command_execution');
  const paid = new Codex({
    binary: fakeBinary(),
    readLimits: async () => ({ ...free, credits: { hasCredits: true, unlimited: false } }),
    start: () => {
      throw new Error('Aucun tour attendu');
    },
  });
  await expect(paid.run(call())).rejects.toThrow('overage');
  process.env.OPENAI_API_KEY = 'factice';
  expect(await forbidden.check()).toMatch(/Clé API/);
  await expect(forbidden.run(call())).rejects.toThrow('auth');
});

it('signale un modèle refusé par l’abonnement ChatGPT sans réessayer', async () => {
  const run = vi.fn(async () => { throw new Error('The model is not supported when using Codex with a ChatGPT account.'); });
  const codex = new Codex({ binary: fakeBinary(), readLimits: async () => free, start: () => ({ run }) });
  await expect(codex.run(call())).rejects.toThrow('model');
  expect(run).toHaveBeenCalledOnce();
});

it('une jauge pleine endort GPT sans appeler le modèle', async () => {
  const start = vi.fn();
  const codex = new Codex({
    binary: fakeBinary(),
    readLimits: async () => ({ ...free, secondary: { usedPercent: 100, windowDurationMins: 10080, resetsAt: 1798146755 } }),
    start,
  });
  const c = call();
  await expect(codex.run(c)).rejects.toThrow('limit');
  expect(start).not.toHaveBeenCalled();
  expect(c.limit).toHaveBeenCalledWith('semaine', new Date(1798146755 * 1000).toISOString());
  expect(gptGauges(free)).toEqual({
    provider: 'gpt',
    session: 12,
    week: 40,
    sessionResetsAt: new Date(1797710258 * 1000).toISOString(),
    weekResetsAt: new Date(1798146755 * 1000).toISOString(),
  });
});

it.each([
  [free, null],
  [null, 'vérifier'],
  [{ ...free, secondary: null }, 'vérifier'],
  [{ ...free, primary: { ...free.primary!, usedPercent: -1 } }, 'vérifier'],
  [{ ...free, primary: { ...free.primary!, usedPercent: 100, resetsAt: null } }, 'épuisé'],
  [{ ...free, secondary: { ...free.secondary!, usedPercent: 100 } }, 'épuisé'],
  [{ ...free, credits: { hasCredits: false, unlimited: true } }, 'payants'],
] as const)('contrôle ChatGPT avant création et à nouveau au moment de proposer (%#)', async (limits, reason) => {
  const start = vi.fn();
  const codex = new Codex({ binary: fakeBinary(), readLimits: async () => limits, start });
  const message = await codex.checkFoundation();
  if (reason) {
    expect(message).toContain(reason);
    await expect(codex.run(call({ turn: 'found' }))).rejects.toThrow(/limit|quota-unavailable|overage/);
  } else expect(message).toBeNull();
  expect(start).not.toHaveBeenCalled();
});

it.each([null, { ...free, secondary: null }])('un tour ordinaire continue quand une jauge ChatGPT manque (%#)', async (limits) => {
  const run = vi.fn(async () => ({ items: [], finalResponse: '{"text":"Bonjour"}', usage: null }));
  const codex = new Codex({ binary: fakeBinary(), readLimits: async () => limits, start: () => ({ run }) });
  await expect(codex.run(call())).resolves.toEqual({ text: 'Bonjour' });
  expect(run).toHaveBeenCalledOnce();
});

it('la fondation GPT ouvre un seul tour structuré sans passerelle et refuse un outil ou un quota épuisé en cours de route', async () => {
  const readLimits = vi.fn(async (): Promise<RateLimits | null> => free);
  let tool = false;
  const codex = new Codex({
    binary: fakeBinary(),
    readLimits,
    start: (_, config, env) => {
      expect(config.mcp_servers).toEqual({});
      expect(env.BUREAU_MCP_TOKEN).toBeUndefined();
      return {
        run: async (input, options) => {
          expect(input).toContain('sans outil');
          expect(options.outputSchema).toMatchObject({ required: expect.arrayContaining(['strategy', 'team', 'target']) });
          return {
            items: tool ? [{ id: '1', type: 'tool_call', tool: 'exec' }] : [],
            finalResponse: '{"name":"Essai"}',
            usage: null,
          };
        },
      };
    },
  });
  const c = call({ turn: 'found', agent: { ...samir, model: 'astra' } });
  await expect(codex.run(c)).resolves.toEqual({ name: 'Essai' });
  readLimits.mockResolvedValueOnce(free).mockResolvedValueOnce({ ...free, primary: { ...free.primary!, usedPercent: 100 } });
  await expect(codex.run(c)).rejects.toThrow('limit');
  readLimits.mockResolvedValueOnce(free).mockResolvedValueOnce(null);
  await expect(codex.run(c)).rejects.toThrow('quota-unavailable');
  tool = true;
  await expect(codex.run(c)).rejects.toThrow('outil');
});

it('le schéma strict exige toutes les propriétés et accepte null pour les facultatives', () => {
  const optional = new Set<string>();
  const s = strictSchema(
    { type: 'object', properties: { a: { type: 'string' }, b: { type: 'array', items: { type: 'number' } } }, required: ['a'] },
    optional,
  ) as { required: string[]; additionalProperties: boolean; properties: { b: { anyOf: unknown[] } } };
  expect(s.required).toEqual(['a', 'b']);
  expect(s.additionalProperties).toBe(false);
  expect(s.properties.b.anyOf).toHaveLength(2);
  expect([...optional]).toEqual(['b']);
});

it('un quota GPT épuisé n’endort que les employés GPT, Claude continue', async () => {
  const company: Company = { id: 'mixte', name: 'Mixte', team: 'shop-ecom', demo: false, kind: 'reelle', extras: false };
  let now = Date.parse('2026-03-02T10:00:00+01:00');
  const resetsAt = new Date(now + 3 * 3600000).toISOString();
  const claudeTurns: string[] = [];
  const claude: Provider = {
    check: async () => null,
    run: async (c) => {
      claudeTurns.push(c.agent.name);
      if (c.turn === 'plan')
        return { ...speech, agenda: ['Offre'], convene: true, order: team.slice(1).map((m) => m.id), solo: null };
      if (c.turn === 'conclude')
        return {
          ...speech,
          summary: 'Synthèse',
          close: [],
          method: null,
          budget: { amount: 0, days: 7, allocation: 'Interne', assumptions: 'Local', expected: 'Offre', stop: '7 jours', access: [] },
          decisions: [],
        };
      return speech;
    },
  };
  const gpt: Provider = {
    check: async () => null,
    run: async (c) => {
      c.limit('session', resetsAt);
      throw new Error('limit');
    },
  };
  const e = new Engine(':memory:', company, { claude, gpt }, () => now);
  e.command({ type: 'start', mode: 'meeting', objective: 'Tester une offre' });
  for (let i = 0; i < 20; i++) {
    now += 60000;
    await e.tick();
  }
  const gptIds = team.filter((m) => ['sol', 'terra'].includes(m.model)).map((m) => m.id);
  expect(gptIds).toHaveLength(2);
  expect(e.office.limits.gpt?.resetsAt).toBe(resetsAt);
  expect(e.office.limits.claude).toBeUndefined();
  for (const id of gptIds) expect(e.office.agents[id]!.asleep).toBe(true);
  expect(Object.values(e.office.agents).filter((a) => a.provider === 'claude').every((a) => !a.asleep)).toBe(true);
  // La réunion continue avec les employés Claude, puis se conclut.
  const said = e.events().filter((x): x is BureauEvent & { type: 'message.said' } => x.type === 'message.said');
  expect(said.some((x) => gptIds.includes(x.agentId!))).toBe(false);
  expect(new Set(claudeTurns)).toEqual(new Set(['Nora', 'Lila', 'Inès']));
  expect(e.events().some((x) => x.type === 'meeting.ended')).toBe(true);
  expect(e.events().filter((x) => x.type === 'action.failed')).toHaveLength(0);
  // À la remise à zéro, ils se réveillent.
  now = Date.parse(resetsAt) + 1000;
  await e.tick();
  expect(e.office.limits.gpt).toBeUndefined();
  for (const id of gptIds) expect(e.office.agents[id]!.asleep).toBe(false);
  e.shutdown();
});
