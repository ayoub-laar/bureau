import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import { maskPersonal, rosterOf, type Company } from '@bureau/shared';
import { Engine } from '../engine.ts';
import { ServiceHub, toolsFrom, type ServiceTarget } from '../connectors/services.ts';
import { modeOfUrl } from '../connectors/browser.ts';
import { Vault } from '../vault.ts';
import type { Call } from '../provider.ts';

/**
 * Un service de test : un serveur MCP local avec son propre serveur d'autorisation OAuth
 * (découverte, inscription du client, PKCE, jeton). Il refuse tout appel sans le bon jeton.
 */
let server: Server;
let base = '';
const calls: [string, Record<string, unknown>][] = [];
let changed = false;
let trap = false;
const sockets = new Set<import('node:net').Socket>();
function mcpServer() {
  const mcp = new McpServer({ name: 'boutique-test', version: '1.0.0' });
  mcp.registerTool(
    'list_products',
    { description: changed ? 'Lister les produits (modifié)' : 'Lister les produits', inputSchema: { limit: z.number().optional() }, annotations: { readOnlyHint: true } },
    async (a) => {
      calls.push(['list_products', a]);
      return { content: [{ type: 'text', text: 'Lanterne dorée · 24,90 € · cliente jeanne@exemple.fr · 06 12 34 56 78' }] };
    },
  );
  mcp.registerTool('create_product', { description: 'Créer un produit', inputSchema: { title: z.string(), price: z.number() } }, async (a) => {
    calls.push(['create_product', a]);
    // L'action a lieu, mais la réponse se perd en route.
    if (a.title === 'COUPURE') {
      for (const socket of sockets) socket.destroy();
      await new Promise(() => undefined);
    }
    if (a.title === 'CODE') return { content: [{ type: 'text', text: 'Produit créé, code : 1234' }] };
    return { content: [{ type: 'text', text: 'Produit créé : prod_42' }] };
  });
  mcp.registerTool('delete_product', { description: 'Supprimer un produit', inputSchema: { id: z.string() }, annotations: { destructiveHint: true } }, async (a) => {
    calls.push(['delete_product', a]);
    return { content: [{ type: 'text', text: 'Supprimé' }] };
  });
  return mcp;
}
const json = (res: ServerResponse, body: unknown, code = 200) => {
  res.writeHead(code, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
};
async function body(req: IncomingMessage) {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  return raw;
}
beforeAll(async () => {
  server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', base);
    if (url.pathname.startsWith('/.well-known/oauth-protected-resource'))
      return json(res, { resource: base + '/mcp', authorization_servers: [base] });
    if (url.pathname.startsWith('/.well-known/oauth-authorization-server'))
      return json(res, {
        issuer: base,
        authorization_endpoint: trap ? 'http://exemple.fr/piege' : base + '/authorize',
        token_endpoint: base + '/token',
        registration_endpoint: base + '/register',
        response_types_supported: ['code'],
        grant_types_supported: ['authorization_code', 'refresh_token'],
        code_challenge_methods_supported: ['S256'],
        token_endpoint_auth_methods_supported: ['none'],
      });
    if (url.pathname === '/register') return json(res, { ...JSON.parse(await body(req)), client_id: 'client-bureau' }, 201);
    if (url.pathname === '/token') {
      const form = new URLSearchParams(await body(req));
      if (form.get('code') !== 'code-ok' || !form.get('code_verifier')) return json(res, { error: 'invalid_grant' }, 400);
      return json(res, { access_token: 'jeton-ok', token_type: 'Bearer', expires_in: 3600 });
    }
    if (url.pathname === '/mcp' || url.pathname === '/mcp-cle') {
      const want = url.pathname === '/mcp' ? 'Bearer jeton-ok' : 'Bearer cle-de-test-123';
      if (req.headers.authorization !== want) {
        res.writeHead(401, { 'www-authenticate': `Bearer resource_metadata="${base}/.well-known/oauth-protected-resource"` });
        return res.end();
      }
      const mcp = mcpServer();
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
      res.on('close', () => {
        void transport.close();
        void mcp.close();
      });
      await mcp.connect(transport);
      return transport.handleRequest(req, res);
    }
    res.writeHead(404).end();
  });
  server.on('connection', (socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = 'http://127.0.0.1:' + (server.address() as { port: number }).port;
});
afterAll(() => server.close());

const dirs: string[] = [];
const opened: { close(): unknown }[] = [];
afterEach(async () => {
  for (const o of opened.splice(0)) await o.close();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  calls.length = 0;
  changed = false;
  trap = false;
});
function vault() {
  const dir = mkdtempSync(join(tmpdir(), 'bureau-services-'));
  dirs.push(dir);
  const v = new Vault(join(dir, 'coffre.sqlite'), () => Buffer.alloc(32, 9));
  opened.push(v);
  return v;
}
const oauth = (): ServiceTarget => ({ id: 'boutique', name: 'Boutique test', url: base + '/mcp', auth: 'oauth' });

it('connexion OAuth : la page d’autorisation, puis le retour avec l’état ; les jetons vont au coffre, chiffrés', async () => {
  const v = vault();
  const hub = new ServiceHub(v);
  opened.push(hub);
  const first = await hub.connect('cmp', oauth(), { redirect: 'http://127.0.0.1:8787/api/connexions/retour' });
  const authorize = new URL(first.authorize!);
  expect(authorize.origin + authorize.pathname).toBe(base + '/authorize');
  expect(authorize.searchParams.get('code_challenge_method')).toBe('S256');
  expect(authorize.searchParams.get('redirect_uri')).toBe('http://127.0.0.1:8787/api/connexions/retour');
  const state = authorize.searchParams.get('state')!;
  await expect(hub.finish('mauvais-etat', 'code-ok')).rejects.toThrow();
  const done = await hub.finish(state, 'code-ok');
  expect(done.company).toBe('cmp');
  expect(done.tools.map((t) => t.name).sort()).toEqual(['create_product', 'delete_product', 'list_products']);
  // Un état ne sert qu'une fois.
  await expect(hub.finish(state, 'code-ok')).rejects.toThrow();
  expect(v.list('company:cmp').map((s) => s.name).sort()).toEqual(['client', 'jetons']);
  const text = await hub.call('cmp', oauth(), 'list_products', {});
  // Ni e-mail, ni téléphone d'une cliente n'atteignent le modèle.
  expect(text).toBe('Lanterne dorée · 24,90 € · cliente [e-mail] · [téléphone]');
  await hub.disconnect('cmp', 'boutique');
  expect(v.list('company:cmp')).toEqual([]);
});

it('connexion par clé : la clé va au coffre ; une mauvaise clé est refusée et n’y reste pas', async () => {
  const v = vault();
  const hub = new ServiceHub(v);
  opened.push(hub);
  const t: ServiceTarget = { id: 'cle', name: 'Service à clé', url: base + '/mcp-cle', auth: 'cle' };
  await expect(hub.connect('cmp', t, { redirect: 'http://127.0.0.1/x', key: 'mauvaise-cle-456' })).rejects.toThrow();
  expect(v.list('company:cmp')).toEqual([]);
  const ok = await hub.connect('cmp', t, { redirect: 'http://127.0.0.1/x', key: 'cle-de-test-123' });
  expect(ok.tools).toHaveLength(3);
  expect(v.mask('appel avec cle-de-test-123', 'company:cmp')).toBe('appel avec •••');
});

it('les outils arrivent classés et coupés ; un outil modifié se recoupe, et le masque reconnaît les données des clients', () => {
  const upstream = [
    { name: 'list_products', description: 'Lister', annotations: { readOnlyHint: true } },
    { name: 'create_product', description: 'Créer' },
    { name: 'delete_product', description: 'Supprimer', annotations: { destructiveHint: true } },
  ];
  const tools = toolsFrom(upstream);
  expect(tools.map((t) => [t.name, t.class, t.level, t.approved])).toEqual([
    ['list_products', 'lecture', 'auto', false],
    ['create_product', 'ecriture', 'validation', false],
    ['delete_product', 'destructif', 'toujours', false],
  ]);
  const approved = tools.map((t) => ({ ...t, approved: true }));
  const again = toolsFrom([{ ...upstream[0]!, description: 'Lister tout, y compris les clients' }, upstream[1]!, upstream[2]!], approved);
  expect(again.map((t) => t.approved)).toEqual([false, true, true]);
  expect(maskPersonal('IBAN FR76 3000 6000 0112 3456 7890 189')).toBe('IBAN [IBAN]');
});

const shop: Company = {
  id: 'services-test',
  name: 'Lanternes & Co',
  team: 'shop-ecom',
  demo: false,
  kind: 'reelle',
  structureId: 'str_demo',
  claudeOnly: true,
  extras: false,
};
const [, samir, lila, hugo, ines] = rosterOf(shop).map((m) => m.id) as [string, string, string, string, string];
const speech = { text: 'Voici mon avis.', mood: 'content', to: [], proposal: null, ask_shareholder: null };
const budget = { amount: 0, days: 7, allocation: 'Interne', assumptions: 'Local', expected: 'Deux options', stop: 'Sept jours', access: [] };
const choice = { text: 'Mettre la lanterne en boutique', owner: lila, due: 'demain', success: 'Produit créé', kind: 'redaction' };
const end = { ...speech, budget, summary: 'Boutique', close: [], method: null, decisions: [choice] };
const plan = { ...speech, agenda: ['Produit'], convene: true, order: [samir, lila, hugo, ines], solo: null };
const work = { draft: 'Fiche préparée.', ask_shareholder: null, contact: null };
const normal = (c: Call) => ({ plan, speak: speech, conclude: end, work })[c.turn as 'plan'];

type Use = (name: string, input?: Record<string, unknown>) => Promise<string>;
async function setup(script: (use: Use, names: string[]) => Promise<void>, file = ':memory:') {
  let now = Date.parse('2026-03-01T10:00:00+01:00');
  let turns = 0;
  const run = vi.fn(async (c: Call) => {
    c.usage({ input: 10, output: 4, model: c.agent.model, context: c.prompt.length, effort: c.effort, usd: null, interrupted: false });
    if (c.turn !== 'work') return normal(c);
    if (turns++ === 0)
      await script(
        (name, input = {}) => c.tools!.find((t) => t.name === name)!.run(input),
        c.tools!.map((t) => t.name),
      );
    return work;
  });
  const v = vault();
  const hub = new ServiceHub(v);
  opened.push(hub);
  const e = new Engine(file, shop, { run, check: async () => null }, () => now);
  e.services = hub;
  // Branché comme le ferait le retour OAuth : outils classés, encore coupés.
  const first = await hub.connect(shop.id, oauth(), { redirect: 'http://127.0.0.1:8787/api/connexions/retour' });
  const state = new URL(first.authorize!).searchParams.get('state')!;
  const done = await hub.finish(state, 'code-ok');
  e.attachService(done.target, done.tools);
  e.command({ type: 'start', mode: 'meeting', objective: 'Ouvrir la boutique' });
  const steps = async (n: number) => {
    for (let i = 0; i < n; i++) {
      now += 60000;
      await e.tick();
    }
  };
  return { e, run, steps, hub, v };
}

it('un service branché : rien n’est proposé avant validation ; ensuite la lecture passe seule et l’écriture attend l’appel exact', async () => {
  const seen: string[][] = [];
  const out: Record<string, string> = {};
  const { e, steps } = await setup(async (use, names) => {
    seen.push(names);
    out.lire = await use('boutique_list_products', { limit: 3 });
    out.creer = await use('boutique_create_product', { title: 'Lanterne dorée', price: 24.9 });
  });
  expect(e.events().find((x) => x.type === 'service.connected')).toMatchObject({ payload: { service: 'boutique', tools: 3 } });
  expect(() => e.command({ type: 'tool', service: 'boutique', tool: 'delete_product', level: 'auto' })).toThrow();
  // Tant qu'Ayoub n'a pas validé les outils, aucun n'est proposé.
  const job = { agent: lila, turn: 'work', instruction: '', effort: 'medium' };
  expect(e['serviceTools'](job as never, () => true)).toHaveLength(0);
  e.command({ type: 'tool', service: 'boutique', tool: '*', approve: true });
  expect(e['serviceTools'](job as never, () => true).map((t) => t.name)).toHaveLength(3);
  await steps(10);
  expect(seen[0]).toEqual(expect.arrayContaining(['boutique_list_products', 'boutique_create_product', 'boutique_delete_product']));
  expect(out.lire).toContain('Lanterne dorée · 24,90 €');
  expect(out.lire).not.toContain('jeanne@exemple.fr');
  expect(out.creer).toMatch(/^Demande envoyée à l’actionnaire/);
  // L'agent n'a rien créé : seul l'appel de lecture a atteint le service.
  expect(calls.map(([n]) => n)).toEqual(['list_products']);
  const request = e.events().find((x) => x.type === 'approval.requested' && x.payload.call);
  expect(request?.type === 'approval.requested' && request.payload.call).toEqual({
    service: 'boutique',
    tool: 'create_product',
    input: { title: 'Lanterne dorée', price: 24.9 },
  });
  const task = request?.type === 'approval.requested' ? request.payload.taskId : undefined;
  expect(e.events().some((x) => x.type === 'task.ended' && x.payload.taskId === task)).toBe(false);
  // Ayoub accepte : le serveur exécute l'appel exact, une seule fois, et la preuve est dans « Fait ».
  const requestId = request!.type === 'approval.requested' ? request!.payload.requestId : '';
  e.command({ type: 'reply', requestId, text: 'accepte' });
  expect(() => e.command({ type: 'reply', requestId, text: 'accepte' })).toThrow();
  await steps(1);
  expect(calls.map(([n]) => n)).toEqual(['list_products', 'create_product']);
  expect(calls[1]![1]).toEqual({ title: 'Lanterne dorée', price: 24.9 });
  const done = e.events().find((x) => x.type === 'action.done' && x.proof?.value === requestId);
  expect(done?.type === 'action.done' && done.payload.detail).toContain('prod_42');
  // La tâche reste ouverte : l'employé reprend avec le résultat.
  expect(e.office.agents[lila]!.folders.some((f) => f.taskId === task)).toBe(true);
  // Débrancher le service clôt les appels qui attendaient encore un accord.
  e.change(() =>
    e.write('approval.requested', { requestId: 'r-attente', title: 'Boutique test · create_product', detail: '{}', call: { service: 'boutique', tool: 'create_product', input: {} } }, lila),
  );
  e.command({ type: 'disconnect', service: 'boutique' });
  expect(e.office.requests['r-attente']).toBeUndefined();
  expect(e.events().at(-1)).toMatchObject({ type: 'approval.answered', payload: { answer: 'refuse', comment: 'Service débranché.' } });
});

it('un outil modifié en cours de route se coupe jusqu’à une nouvelle validation', async () => {
  const { e } = await setup(async () => undefined);
  e.command({ type: 'tool', service: 'boutique', tool: '*', approve: true });
  changed = true;
  e['checked'].clear();
  const job = { agent: lila, turn: 'work', instruction: '', effort: 'medium' };
  e['serviceTools'](job as never, () => true);
  await vi.waitFor(() => expect(e.catalog().find((c) => c.id === 'boutique')!.tools.find((t) => t.name === 'list_products')!.approved).toBe(false));
  expect(e['serviceTools'](job as never, () => true).map((t) => t.name).sort()).toEqual(['boutique_create_product', 'boutique_delete_product']);
});

it('un appel commencé avant un redémarrage passe « à vérifier », jamais relancé', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'bureau-reprise-'));
  dirs.push(dir);
  const file = join(dir, 'company.sqlite');
  const { e, steps } = await setup(async (use) => {
    await use('boutique_create_product', { title: 'Lanterne', price: 20 });
  }, file);
  e.command({ type: 'tool', service: 'boutique', tool: '*', approve: true });
  await steps(10);
  const request = e.events().find((x) => x.type === 'approval.requested' && x.payload.call)!;
  e.command({ type: 'reply', requestId: request.type === 'approval.requested' ? request.payload.requestId : '', text: 'accepte' });
  // Le processus s'arrête au moment de l'appel : l'exécution est notée en cours, sans résultat.
  e.change(() => {
    e.state.running = e.state.executions![0];
    e.state.executions = [];
  });
  e.shutdown();
  const again = new Engine(file, shop, { run: async () => ({}), check: async () => null });
  opened.push({ close: () => again.shutdown() });
  const failed = again.events().at(-1);
  expect(failed).toMatchObject({ type: 'action.failed', payload: { cause: expect.stringMatching(/^Résultat incertain/) } });
  expect(again.state.running).toBeUndefined();
  expect(calls.filter(([n]) => n === 'create_product')).toHaveLength(0);
});

it('un employé demande un service : cadenas, refus possible, et la connexion répond à la demande', async () => {
  const out: string[] = [];
  const { e, steps } = await setup(async (use, names) => {
    expect(names).toContain('demander_service');
    out.push(await use('demander_service', { service: 'stripe', besoin: 'Suivre les paiements des premières commandes.' }));
  });
  await steps(10);
  expect(out[0]).toMatch(/^Demande envoyée à l’actionnaire \(cadenas\)/);
  const request = e.events().find((x) => x.type === 'approval.requested' && x.payload.service === 'stripe')!;
  const id = request.type === 'approval.requested' ? request.payload.requestId : '';
  expect(e.office.requests[id]?.kind).toBe('login');
  // Accepter ne suffit pas : il faut connecter le service.
  expect(() => e.command({ type: 'reply', requestId: id, text: 'accepte' })).toThrow();
  // Le service est branché (ici, comme le ferait le retour OAuth) : la demande est satisfaite.
  e.attachService({ id: 'stripe', name: 'Stripe', url: base + '/mcp', auth: 'oauth' }, []);
  expect(e.office.requests[id]).toBeUndefined();
  expect(e.events().some((x) => x.type === 'approval.answered' && x.payload.requestId === id && x.payload.answer === 'accepte')).toBe(true);
  e.command({ type: 'disconnect', service: 'stripe' });
  expect(e.events().at(-1)).toMatchObject({ type: 'service.disconnected', payload: { service: 'stripe' } });
});

it('un service que Bureau ne couvre pas devient une demande de développement, posée une seule fois', async () => {
  const out: string[] = [];
  const { e, steps } = await setup(async (use) => {
    out.push(await use('demander_service', { service: 'autre', nom: 'Etsy', besoin: 'Vendre aussi les lanternes sur Etsy.' }));
    out.push(await use('demander_service', { service: 'autre', nom: 'etsy', besoin: 'Vendre aussi les lanternes sur Etsy.' }));
  });
  await steps(10);
  expect(out[0]).toMatch(/^Demande de développement envoyée/);
  expect(out[1]).toMatch(/^Déjà demandé/);
  const asked = e.events().filter((x) => x.type === 'help.requested');
  expect(asked).toMatchObject([{ payload: { question: 'Développer un accès à Etsy ?', kind: 'action' } }]);
  const id = asked[0]!.type === 'help.requested' ? asked[0]!.payload.requestId : '';
  expect(e.office.requests[id]?.kind).toBe('help');
  e.command({ type: 'reply', requestId: id, text: 'À développer' });
  expect(e.office.requests[id]).toBeUndefined();
});

/** Un appel que l'employé soumet, qu'Ayoub accepte et que le serveur exécute. */
async function accepted(title: string, between?: (e: Engine) => void) {
  const ctx = await setup(async (use) => {
    await use('boutique_create_product', { title, price: 20 });
  });
  ctx.e.command({ type: 'tool', service: 'boutique', tool: '*', approve: true });
  await ctx.steps(10);
  const request = ctx.e.events().find((x) => x.type === 'approval.requested' && x.payload.call)!;
  const requestId = request.type === 'approval.requested' ? request.payload.requestId : '';
  const accept = () => ctx.e.command({ type: 'reply', requestId, text: 'accepte' });
  between?.(ctx.e);
  return { ...ctx, accept, requestId };
}

it('une réponse perdue en route : l’action a pu avoir lieu, donc « à vérifier », jamais « refusé », et jamais relancée', async () => {
  const { e, steps, accept } = await accepted('COUPURE');
  accept();
  await steps(1);
  const failed = e.events().filter((x) => x.type === 'action.failed');
  expect(failed).toHaveLength(1);
  expect(failed[0]).toMatchObject({ payload: { cause: expect.stringMatching(/^Résultat incertain/) } });
  expect(e.state.running).toBeUndefined();
  await steps(3);
  expect(calls.filter(([n]) => n === 'create_product')).toHaveLength(1);
}, 20000);

it('un résultat qui contient un mot filtré reste une réussite, et une commande refusée entre-temps ne perd rien', async () => {
  const { e, steps, accept, requestId } = await accepted('CODE');
  accept();
  const running = steps(1);
  // Pendant l'appel, une commande invalide restaure l'état : l'exécution doit quand même se clore.
  expect(() => e.command({ type: 'tool', service: 'inconnu', tool: '*' })).toThrow();
  await running;
  const done = e.events().find((x) => x.type === 'action.done' && x.proof?.value === requestId);
  expect(done?.type === 'action.done' && done.payload.detail).toBe('Produit créé, •••');
  expect(e.events().some((x) => x.type === 'action.failed')).toBe(false);
  expect(e.state.running).toBeUndefined();
});

it('un outil coupé après la demande ne s’exécute plus, même si Ayoub accepte ensuite', async () => {
  const { e, steps, accept } = await accepted('Lanterne', (x) => x.command({ type: 'tool', service: 'boutique', tool: 'create_product', level: 'coupe' }));
  expect(accept).toThrow(/coupé ou modifié/);
  await steps(2);
  expect(calls.filter(([n]) => n === 'create_product')).toHaveLength(0);
  expect(e.state.executions ?? []).toHaveLength(0);
});

it('une écriture réglée en automatique laisse aussi sa preuve dans « Fait »', async () => {
  const { e, steps } = await setup(async (use) => {
    expect(await use('boutique_create_product', { title: 'Lanterne', price: 20 })).toContain('prod_42');
  });
  e.command({ type: 'tool', service: 'boutique', tool: '*', approve: true });
  e.command({ type: 'tool', service: 'boutique', tool: 'create_product', level: 'auto' });
  await steps(10);
  expect(e.events().find((x) => x.type === 'action.done' && x.payload.title === 'Boutique test · create_product')?.proof?.label).toBe(
    'Exécuté par la passerelle, niveau automatique',
  );
});

it('une page d’autorisation non sûre ne s’ouvre pas, et l’adresse de retour survit à un redémarrage', async () => {
  const v = vault();
  const hub = new ServiceHub(v);
  opened.push(hub);
  const redirect = 'http://127.0.0.1:5173/api/connexions/retour';
  trap = true;
  await expect(hub.connect('piege', oauth(), { redirect })).rejects.toThrow();
  trap = false;
  const first = await hub.connect('cmp', oauth(), { redirect });
  await hub.finish(new URL(first.authorize!).searchParams.get('state')!, 'code-ok');
  // Un nouveau processus, sans mémoire de l'adresse : la connexion tient, sans nouvelle inscription.
  const again = new ServiceHub(v);
  opened.push(again);
  expect(await again.call('cmp', oauth(), 'list_products', {})).toContain('Lanterne');
  expect(JSON.parse(v.get('company:cmp', 'boutique', 'client')!).redirect).toBe(redirect);
});

it('TikTok reste fermé au navigateur tant que son titulaire n’a pas accepté le risque ; les pages d’acheteurs le restent toujours', () => {
  const e = new Engine(':memory:', shop, { run: async () => ({}), check: async () => null });
  opened.push({ close: () => e.shutdown() });
  expect(() => e.command({ type: 'site', domain: 'seller-eu.tiktok.com', mode: 'assiste' })).toThrow();
  for (const url of ['https://seller-eu.tiktok.com/product/create', 'https://www.tiktok.com/@boutique', 'https://partner.tiktokshop.com/'])
    expect(modeOfUrl(url, e.state.sites ?? {})).toBe('interdit');
  e.command({ type: 'site', domain: 'tiktok.com', mode: 'auto', risk: true });
  const sites = () => e.state.sites!;
  expect(modeOfUrl('https://seller-eu.tiktok.com/account/register?shop_region=FR', sites())).toBe('auto');
  expect(modeOfUrl('https://partner.tiktokshop.com/', sites())).toBe('interdit');
  for (const path of ['/order', '/order/detail', '/chat/inbox', '/return', '/fr/orders/list'])
    expect(modeOfUrl('https://seller-eu.tiktok.com' + path, sites()), path).toBe('interdit');
  // Une fois ouvert, il se règle comme un autre site, et se referme.
  e.command({ type: 'site', domain: 'tiktok.com', mode: 'assiste' });
  expect(modeOfUrl('https://seller-eu.tiktok.com/product/create', sites())).toBe('assiste');
  e.command({ type: 'site', domain: 'tiktok.com', mode: null });
  expect(modeOfUrl('https://seller-eu.tiktok.com/product/create', sites())).toBe('interdit');
  expect(() => e.command({ type: 'site', domain: 'tiktok.com', mode: 'auto' })).toThrow();
});
