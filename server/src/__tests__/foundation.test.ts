import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { castOf, officeAt, providerOf, REVENUE_METRIC, type Answer, type Command, type Guided } from '@bureau/shared';
import { Companies } from '../companies.ts';
import { DemoEngine } from '../demo.ts';
import { Essai } from '../essai.ts';
import { buildApp } from '../app.ts';
import type { Call } from '../provider.ts';
import type { Engine, Providers } from '../engine.ts';

const idea: Guided = { guided: true, type: 'saas', stage: 'nouveau', pitch: 'Un outil pour les relances des architectes.' };
const existing: Guided = {
  ...idea,
  stage: 'existant',
  dayZero: { text: '', links: ['https://exemple.fr'], files: [{ name: 'bilan.md', text: 'Quatorze abonnés en mars' }] },
};
const plan: Answer<'found'> = {
  text: 'Je propose de partir des devis des architectes.',
  mood: 'content',
  name: 'Trait libre',
  pitch: idea.pitch,
  target: 600,
  deadline: '2027-03-01',
  why: 'Trente abonnés à vingt euros, à confirmer.',
  strategy: ['Valider les besoins', 'Préparer un essai'],
  team: [{ id: 'agt_malik', mission: 'Préparer le parcours de relance', why: 'Un prototype à tester' }],
  waiting: [{ role: 'Support', why: 'Attendre les premières demandes' }],
  now: [0, 1],
  later: [0, 1],
};

const cleanup: (() => void)[] = [];
afterEach(() => {
  for (const f of cleanup.splice(0)) f();
});

function setup(provider?: Providers) {
  let now = Date.parse('2026-12-21T10:00:00+01:00');
  const dir = mkdtempSync(join(tmpdir(), 'bureau-fondation-')) + '/';
  const demo = new DemoEngine();
  demo.start({ mode: 'complete' });
  const run = vi.fn(async (_: Call): Promise<unknown> => plan);
  const checkFoundation = vi.fn(async (): Promise<string | null> => null);
  const open = () =>
    new Companies({ dir, demo, provider: provider ?? { run, check: async () => null, checkFoundation }, now: () => now, archives: false });
  let companies = open();
  cleanup.push(() => {
    companies.shutdown();
    demo.stop();
    rmSync(dir, { recursive: true, force: true });
  });
  return {
    dir,
    companies,
    run,
    checkFoundation,
    restart(id: string) {
      companies.shutdown();
      companies = open();
      return companies.engine(id)!;
    },
    async create(g = idea) {
      return companies.engine((await companies.foundGuided(g)).id)!;
    },
    async tick(e: Engine, steps = 1) {
      for (let i = 0; i < steps; i++) {
        now += 60000;
        await e.tick();
      }
    },
  };
}

function answer(e: Engine) {
  const ch = e.office.charter!;
  const command: Extract<Command, { type: 'reply' }> = {
    type: 'reply',
    requestId: Object.keys(e.office.requests)[0]!,
    version: ch.version,
    text: 'accepte',
    charter: {
      name: ch.name,
      pitch: ch.pitch,
      target: ch.target,
      deadline: ch.deadline,
      strategy: ch.strategy,
      team: ch.team.map((t) => t.member.id),
      hours: e.company.hours!,
      structureId: e.company.structureId!,
    },
  };
  return command;
}

it.each([false, true])('ChatGPT seul, avec ou sans autre compte connecté (%s) : du contrôle à la première journée', async (both) => {
  const claude = { check: vi.fn(), checkFoundation: vi.fn(), run: vi.fn() };
  const gpt = {
    check: async () => null,
    checkFoundation: vi.fn(async () => null),
    run: vi.fn(async (c: Call) => {
      if (c.turn === 'admin') return { note: 'Note de test.', alerts: [] };
      if (c.turn === 'plan') return { text: 'Allons-y.', mood: 'content', to: [], proposal: null, ask_shareholder: null, convene: true, agenda: ['Produit'], order: ['agt_malik'], solo: null };
      return plan;
    }),
  };
  const { companies, create, tick, restart } = setup(both ? { claude, gpt } : { gpt });
  const e = await create(both ? { ...idea, only: 'gpt' } : idea);
  expect(e.company.only).toBe('gpt');
  expect(e.company.founders?.[0]?.model).toBe('astra');
  expect(gpt.checkFoundation).toHaveBeenCalledOnce();
  await tick(e, 8);
  expect(gpt.run).toHaveBeenCalledOnce();
  expect(gpt.run.mock.calls[0]![0]).toMatchObject({ turn: 'found', agent: { model: 'astra' } });
  expect(gpt.run.mock.calls[0]![0].prompt).toContain('GPT Astra');
  expect(e.office.day).toBe('avant');
  expect(e.office.charter?.team[0]?.member.model).toBe('astra');
  e.command({ type: 'reply', requestId: answer(e).requestId, version: 1, text: 'revise', comment: 'Précise le délai.' });
  await tick(e, 3);
  expect(e.office.charter?.version).toBe(2);
  e.command(answer(e));
  await companies.adminNote(e.company.structureId!);
  expect(gpt.run.mock.calls.at(-1)![0]).toMatchObject({ turn: 'admin', agent: { model: 'sol' } });
  const next = restart(e.company.id);
  await tick(next, 2);
  expect(gpt.run.mock.calls.at(-1)![0]).toMatchObject({ turn: 'plan', agent: { model: 'astra' } });
  expect(next.team.map(providerOf)).toEqual(['gpt', 'gpt']);
  expect(castOf(next.company, next.events()).map(providerOf)).toEqual(['gpt', 'gpt', 'gpt']);
  expect(claude.checkFoundation).not.toHaveBeenCalled();
  expect(claude.run).not.toHaveBeenCalled();
});

it('ne bascule pas une note administrative sur Claude après déconnexion de ChatGPT', async () => {
  const claude = { check: vi.fn(), checkFoundation: vi.fn(), run: vi.fn() };
  const gpt = { check: vi.fn(), checkFoundation: async () => null, run: vi.fn(async () => plan) };
  const providers: Providers = { claude, gpt };
  const { companies, create, tick } = setup(providers);
  const e = await create({ ...idea, only: 'gpt' });
  await tick(e, 8);
  e.command(answer(e));
  delete providers.gpt;
  await expect(companies.adminNote(e.company.structureId!)).rejects.toThrow('ChatGPT indisponible');
  expect(claude.run).not.toHaveBeenCalled();
});

it('ne bascule pas sur un autre abonnement si celui choisi est absent ou épuisé', async () => {
  const claude = { check: vi.fn(), checkFoundation: vi.fn(), run: vi.fn() };
  const gpt = { check: vi.fn(), checkFoundation: async () => 'Quota ChatGPT épuisé.', run: vi.fn() };
  for (const providers of [{ claude }, { claude, gpt }, {}]) {
    const { companies } = setup(providers);
    await expect(companies.foundGuided({ ...idea, only: 'gpt' })).rejects.toThrow(/ChatGPT/);
    expect(companies.real()).toHaveLength(0);
    expect(companies.registry.structures()).toHaveLength(1);
  }
  expect(claude.checkFoundation).not.toHaveBeenCalled();
  expect(gpt.run).not.toHaveBeenCalled();
});

it('le quota de fondation GPT bloque la proposition et désigne le bon abonnement', async () => {
  const { create, tick } = setup({
    gpt: {
      check: async () => null,
      checkFoundation: async () => null,
      run: async (c) => {
        c.limit('session', '2026-12-21T11:00:00Z');
        throw new Error('limit');
      },
    },
  });
  const e = await create();
  await tick(e, 5);
  expect(e.office.foundation?.failure?.cause).toContain('Quota ChatGPT');
  expect(e.office.limits.gpt).toBeDefined();
  expect(e.office.limits.claude).toBeUndefined();
  expect(e.office.charter).toBeNull();
});

it.each([
  new Essai(),
  {},
  { checkFoundation: async () => 'Quota Claude épuisé' },
  {
    checkFoundation: async () => {
      throw new Error('détail confidentiel');
    },
  },
])('refuse avant la moindre écriture sans IA ou quota, y compris en essai (%#)', async (p) => {
  const { companies, dir } = setup({
    check: async () => null,
    run: async () => plan,
    checkFoundation: 'checkFoundation' in p ? p.checkFoundation : undefined,
  });
  const app = await buildApp(companies, { logLevel: 'silent' });
  const response = await app.inject({ method: 'POST', url: '/api/companies', payload: existing });
  expect(response.statusCode).toBe(503);
  expect(response.json().error).toMatch(/Claude|sans IA/);
  expect(companies.real()).toHaveLength(0);
  expect(companies.registry.companies()).toEqual([]);
  expect(companies.registry.structures()).toHaveLength(1);
  expect(readdirSync(dir + 'companies')).toEqual([]);
  await app.close();
});

it('valide la phrase, le lien et les documents avant tout contrôle ou stockage', async () => {
  const { companies, checkFoundation } = setup();
  for (const request of [
    { ...idea, pitch: '  ' },
    { ...idea, stage: 'recherche' },
    { ...idea, dayZero: existing.dayZero },
    { ...idea, mission: 'marketing' },
    { ...idea, pitch: 'mot de passe : confidentiel' },
    { ...existing, dayZero: { files: [{ name: 'note', text: 'code SMS : 431255' }] } },
    ...[
      'https://login:prive@exemple.fr',
      'https://exemple.fr/?token=prive',
      'file:///tmp/prive',
      'https://exemple.fr/#access_%74oken=prive',
      'https://exemple.fr/?X-Amz-Signature=prive',
    ].map((url) => ({
      ...existing,
      dayZero: { links: [url] },
    })),
  ])
    await expect(companies.foundGuided(request)).rejects.toThrow();
  expect(checkFoundation).not.toHaveBeenCalled();
  expect(companies.real()).toHaveLength(0);
});

it('une phrase suffit, la réunion attend sans journée, tâche, accès ni nouvelle consommation', async () => {
  const { create, tick, run, companies, restart } = setup();
  const e = await create();
  expect(e.events().map((x) => x.type)).toEqual(['foundation.started']);
  for (const cmd of [
    { type: 'start', mode: 'solo', objective: 'Inventer' },
    { type: 'priorities' },
    { type: 'ceiling', value: 100 },
    { type: 'say', mode: 'crise', text: 'Crise' },
  ])
    expect(() => e.command(cmd)).toThrow();
  await tick(e, 12);
  expect(run).toHaveBeenCalledTimes(1);
  expect(run.mock.calls[0]![0]).toMatchObject({ turn: 'found', effort: 'high', agent: { id: 'agt_karim' } });
  expect(e.office.day).toBe('avant');
  expect(e.office.shareholder?.spot.kind).toBe('meeting');
  expect(e.office.meeting?.kind).toBe('fondation');
  expect(e.office.order).toEqual(['agt_karim']);
  expect(e.office.board?.decisions).toContain(plan.name);
  expect(e.events().some((x) => /^(day|task|skill)\./.test(x.type))).toBe(false);
  const cmd = answer(e);
  for (const bad of [
    { version: 0 },
    { version: 2 },
    { requestId: 'old' },
    { text: 'À toi de décider' },
    { text: 'revise' },
    ...[
      { team: ['agt_hugo'] },
      { team: ['agt_malik', 'agt_malik'] },
      { metric: 'Visites' },
      { target: 0 },
      { deadline: '2027-02-31' },
      { deadline: '2025-01-01' },
      { deadline: '3067-06-30' },
      { structureId: 'str_demo' },
      { access: ['Stripe'] },
      { name: 'Autre' },
    ].map((change) => ({ charter: { ...cmd.charter, ...change } })),
  ])
    expect(() => e.command({ ...cmd, ...bad })).toThrow();
  expect(() => e.command({ type: 'abandon' })).toThrow();
  e.command(cmd);
  expect(() => e.command(cmd)).toThrow();
  expect(
    e
      .events()
      .map((x) => x.type)
      .slice(-4),
  ).toEqual(['approval.answered', 'company.founded', 'meeting.ended', 'day.started']);
  expect(e.office.order).toHaveLength(1);
  expect(e.company.access).toEqual([]);
  expect(e.info()).toMatchObject({ ceiling: 0, budget: null, scheduled: true, open: true });
  expect(companies.registry.companies()[0]?.objective).toMatchObject({ metric: REVENUE_METRIC, target: 600, deadline: plan.deadline });
  const restored = restart(e.company.id);
  await tick(restored);
  expect(restored.office.order).toEqual(['agt_karim', 'agt_malik']);
  expect(restored.company.name).toBe(plan.name);
  expect(() => restored.command(cmd)).toThrow();
  expect(() => restored.command({ type: 'abandon' })).toThrow();
  const before = officeAt(
    restored.company,
    restored.events(),
    Date.parse(restored.events().find((ev) => ev.type === 'company.founded')!.at) - 1,
  );
  expect(before.day).toBe('avant');
  expect(before.name).toBeNull();
  expect(before.order).toEqual(['agt_karim']);
  expect(before.charter?.version).toBe(1);
  expect(run).toHaveBeenCalledTimes(1);
});

it('jour 0, autre proposition avec commentaire, puis ma version seule en vigueur, même au prochain tour', async () => {
  const { create, companies, run, tick, restart } = setup();
  const e = await create(existing);
  const other = companies.registry.addStructure({ id: 'str_b', name: 'Structure B', holder: 'B', activity: 'services', form: 'autre' });
  await tick(e, 4);
  expect(run.mock.calls[0]![0].prompt).toContain('Quatorze abonnés');
  const v1 = answer(e);
  e.command({ ...v1, text: 'revise', comment: 'Privilégie les indépendants' });
  expect(e.office.board?.decisions).toEqual([]);
  expect(e.office.board?.version).toBeUndefined();
  expect(() => e.command(v1)).toThrow();
  run.mockResolvedValueOnce({ ...plan, name: 'Version deux' });
  await tick(e, 2);
  expect(run).toHaveBeenCalledTimes(2);
  expect(run.mock.calls[1]![0].prompt).toContain('Privilégie les indépendants');
  expect(e.office.board?.decisions).toContain('Version deux');
  const v2 = answer(e);
  expect(v2.version).toBe(2);
  expect(() => e.command({ ...v2, version: 1 })).toThrow();
  e.command({
    ...v2,
    text: 'modifie',
    charter: {
      ...v2.charter!,
      name: 'Ma version',
      target: 850,
      deadline: '2027-05-01',
      strategy: ['Cibler les indépendants'],
      team: [],
      structureId: other.id,
      hours: { ...e.company.hours!, start: '08:15' },
    },
  });
  expect(e.office.board?.decisions).toContain('Cibler les indépendants');
  expect(e.office.board).toMatchObject({ version: 2, heading: 'VALIDÉ' });
  expect(e.company).toMatchObject({
    name: 'Ma version',
    objective: { target: 850, deadline: '2027-05-01', metric: REVENUE_METRIC },
    hours: { start: '08:15' },
    teamMode: 'directeur',
    admin: false,
  });
  const restored = restart(e.company.id);
  expect(restored.company).toMatchObject({ structureId: other.id, name: 'Ma version', objective: { target: 850 } });
  await tick(restored);
  expect(run.mock.calls[2]![0].prompt).toContain('Cibler les indépendants');
  expect(restored.office.order).toEqual(['agt_karim']);
  expect(restored.office.goal?.title).toContain('850');
});

it.each(['auth', 'limit', 'quota-unavailable', 'overage', 'invalide'])(
  'interruption %s en réunion, réessai exclusivement manuel',
  async (reason) => {
    const { create, tick, run, restart } = setup();
    if (reason === 'invalide') run.mockResolvedValueOnce({ ...plan, now: [9] });
    else
      run.mockImplementationOnce(async (c) => {
        if (reason === 'limit') c.limit('session', '2026-12-21T09:05:00Z');
        throw new Error(reason);
      });
    const e = await create();
    await tick(e, 9);
    const restored = restart(e.company.id);
    await tick(restored, 10);
    expect(run).toHaveBeenCalledTimes(1);
    expect(restored.office.foundation?.failure?.cause).toBeTruthy();
    expect(restored.office.charter).toBeNull();
    expect(restored.office.requests).toEqual({});
    expect(restored.events().some((x) => /^(day|task)\./.test(x.type))).toBe(false);
    const retry = { type: 'retryFoundation', failureId: restored.office.foundation!.failure!.id };
    restored.command(retry);
    expect(() => restored.command(retry)).toThrow();
    await tick(restored, 10);
    expect(run).toHaveBeenCalledTimes(2);
    expect(restored.office.charter?.version).toBe(1);
  },
);

it('un redémarrage en plein appel écarte la réponse tardive, sans relancer', async () => {
  const { create, tick, run, restart } = setup();
  let resolve!: (p: unknown) => void;
  run.mockImplementationOnce(
    () =>
      new Promise((r) => {
        resolve = r;
      }),
  );
  const e = await create();
  await tick(e, 3);
  const pending = tick(e);
  const restored = restart(e.company.id);
  resolve(plan);
  await pending;
  await tick(restored, 12);
  expect(run).toHaveBeenCalledTimes(1);
  expect(restored.office.charter).toBeNull();
  expect(restored.office.foundation?.failure?.cause).toMatch(/interrompu/);
});

it('abandon pendant un tour ou sur la version présentée, sans effacer une structure partagée', async () => {
  const { create, tick, run, companies, dir } = setup();
  const a = await create();
  const b = await create();
  await tick(a, 4);
  companies.registry.setVignette(a.company.id, 'image');
  a.command({ ...answer(a), text: 'refuse' });
  expect(companies.registry.vignette(a.company.id)).toBeNull();
  expect(companies.cards().some((c) => c.company.id === a.company.id)).toBe(false);
  expect(companies.registry.structure(b.company.structureId!)).toBeDefined();
  await tick(b, 3);
  run.mockImplementationOnce((c) => new Promise((resolve) => c.signal.addEventListener('abort', () => resolve(plan))));
  const pending = tick(b);
  b.command({ type: 'abandon' });
  await pending;
  expect(companies.registry.companies()).toHaveLength(0);
  expect(companies.registry.structures().filter((s) => !s.demo)).toEqual([]);
  expect(readdirSync(dir + 'companies')).toEqual([]);
  expect(companies.requests()).toEqual([]);
});

it('accepte un produit sans pièce jointe et le supprime depuis l’API avant le premier tour', async () => {
  const { companies, run, dir } = setup();
  const app = await buildApp(companies, { logLevel: 'silent' });
  try {
    const response = await app.inject({ method: 'POST', url: '/api/companies', payload: { ...idea, stage: 'existant' } });
    expect(response.statusCode).toBe(200);
    const id = response.json().id;
    const url = '/api/engine?company=' + id;
    expect(
      companies
        .engine(id)!
        .events()
        .map((e) => e.type),
    ).toEqual(['foundation.started']);
    const abandoned = await app.inject({ method: 'POST', url, payload: { type: 'abandon' } });
    expect(abandoned.json()).toEqual({ abandoned: true });
    expect((await app.inject({ url })).statusCode).toBe(404);
    expect(companies.registry.structures().filter((s) => !s.demo)).toEqual([]);
    expect(readdirSync(dir + 'companies')).toEqual([]);
    expect(run).not.toHaveBeenCalled();
  } finally {
    await app.close();
  }
});

it('l’arrêt d’urgence annule le tour et reprendre le moteur ne relance pas Claude', async () => {
  const { create, run, tick, companies } = setup();
  run.mockImplementationOnce((c) => new Promise((resolve) => c.signal.addEventListener('abort', () => resolve(plan))));
  const e = await create();
  await tick(e, 3);
  const pending = tick(e);
  e.command({ type: 'stop' });
  await pending;
  expect(e.office.foundation?.failure?.cause).toContain('urgence');
  expect(companies.cards().find((c) => c.company.id === e.company.id)?.foundationBlocked).toBe(true);
  e.command({ type: 'resume' });
  await tick(e, 6);
  expect(run).toHaveBeenCalledTimes(1);
  expect(e.office.charter).toBeNull();
  expect(e.office.day).toBe('avant');
});

it('répare le registre depuis la décision du journal si le serveur s’est arrêté entre les deux écritures', async () => {
  const { companies, create, tick, restart, run } = setup();
  const e = await create();
  const before = JSON.stringify(e.company);
  await tick(e, 4);
  e.command(answer(e));
  companies.registry.db.prepare('UPDATE companies SET body=? WHERE id=?').run(before, e.company.id);
  const restored = restart(e.company.id);
  expect(restored.company).toMatchObject({ name: plan.name, objective: { metric: REVENUE_METRIC, target: plan.target } });
  expect(restored.company.founders).toHaveLength(2);
  expect(restored.office.foundation).toBeNull();
  expect(run).toHaveBeenCalledTimes(1);
});

it('aucune proposition de remplacement quand le tour renvoie des données confidentielles, un poste inconnu ou une échéance absurde', async () => {
  const { create, tick, run } = setup();
  for (const bad of [
    { ...plan, why: 'mot de passe : confidentiel' },
    { ...plan, team: [{ ...plan.team[0], id: 'agt_inconnu' }] },
    // Vu en vrai le 2 janvier 2027 : une année mal écrite par le modèle.
    { ...plan, deadline: '3067-06-30' },
  ]) {
    const e = await create();
    run.mockResolvedValueOnce(bad);
    await tick(e, 8);
    expect(e.office.foundation?.failure).toBeDefined();
    expect(e.office.charter).toBeNull();
    expect(JSON.stringify(e.events())).not.toContain('confidentiel');
    expect(e.office.requests).toEqual({});
  }
  expect(run).toHaveBeenCalledTimes(3);
});
