import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { officeAt, suggestTeam, type Creation } from '@bureau/shared';
import { Companies } from '../companies.ts';
import { DemoEngine } from '../demo.ts';
import { buildApp } from '../app.ts';
import type { Call } from '../provider.ts';

const speech = { text: 'Voici mon analyse.', mood: 'content', to: [], proposal: null, ask_shareholder: null };
const budget = { amount: 0, days: 14, allocation: 'Organique', assumptions: 'Jour 0', expected: 'Dix ventes', stop: '14 jours', access: [] };
const opened: Companies[] = [];
afterEach(() => {
  for (const c of opened.splice(0)) c.shutdown();
});

function setup(answer?: (c: Call) => unknown) {
  let now = Date.parse('2026-03-02T10:00:00+01:00');
  const calls: Call[] = [];
  const provider = {
    check: async () => null,
    run: async (c: Call) => {
      calls.push(c);
      if (answer) return answer(c);
      if (c.turn === 'plan')
        return {
          ...speech,
          agenda: ['Organisation'],
          convene: false,
          order: [],
          solo: { summary: 'Je prends la boutique. Ouvrir le marketing en premier.', close: [], method: null, budget, decisions: [] },
        };
      return speech;
    },
  };
  const demo = new DemoEngine();
  demo.start({ mode: 'complete' });
  const dir = mkdtempSync(join(tmpdir(), 'bureau-')) + '/';
  const companies = new Companies({ dir, demo, provider, now: () => now, archives: false });
  opened.push(companies);
  return { companies, calls, dir, demo, advance: (ms = 60000) => (now += ms), now: () => now };
}

const base = (over: Partial<Creation> = {}): Creation => ({
  name: 'Atelier Sésame',
  accent: '#d97757',
  structure: { create: { name: 'Micro test', holder: 'Ayoub', activity: 'vente', form: 'micro', liberatory: false, vat: 'franchise', rhythm: 'trimestriel' } },
  project: { type: 'boutique', stage: 'existant', detail: 'Bougies parfumées' },
  dayZero: { text: 'Historique : 42 ventes en novembre, surtout la bougie Ambre.', links: ['https://exemple.fr/boutique'], files: [] },
  objective: { result: 'Atteindre 100 ventes par mois', metric: 'Ventes', target: 100, deadline: '2026-06-30' },
  vision: 'Rester artisanal. Pas de publicité payante au début.',
  hours: { mode: 'journee', start: '09:00', priorities: '09:30', review: '17:00', days: [1, 2, 3, 4, 5] },
  access: ['Boutique Shopify'],
  teamMode: 'directeur',
  members: suggestTeam({ type: 'boutique', stage: 'existant' }).slice(0, 1),
  start: true,
  ...over,
});

it('l’assistant adapte l’équipe au type de projet et à l’avancement', () => {
  const saasNew = suggestTeam({ type: 'saas', stage: 'nouveau' }).map((m) => m.role);
  const saasOld = suggestTeam({ type: 'saas', stage: 'existant' }).map((m) => m.role);
  expect(saasNew).not.toContain('Support');
  expect(saasOld).toContain('Support');
  const shop = suggestTeam({ type: 'boutique', stage: 'existant' });
  expect(shop.find((m) => m.name === 'Inès')!.role).toBe('Service client');
  expect(shop[0]!.mission).toMatch(/existant/);
  expect(suggestTeam({ type: 'autre', stage: 'nouveau' })).toHaveLength(4);
});

it('mode avancé sur ChatGPT seul : équipe prête, démarrage différé, modèles et fiches', async () => {
  const { companies, advance, calls } = setup();
  const members = suggestTeam({ type: 'boutique', stage: 'existant' });
  const company = companies.found(base({ only: 'gpt', teamMode: 'pret', members, start: false }));
  expect(company.founders!.map((m) => m.model)).toEqual(['astra', 'sol', 'sol', 'terra', 'luna']);
  const app = await buildApp(companies, { logLevel: 'silent' });
  const url = '/api/engine?company=' + company.id;
  try {
    expect((await app.inject({ url })).json()).toMatchObject({ providers: ['gpt'], connection: null, gptConnection: null });
    expect((await app.inject({ url, method: 'POST', payload: { type: 'start', mode: 'meeting', objective: 'Tester' } })).statusCode).toBe(200);
  } finally {
    await app.close();
  }
  const e = companies.engine(company.id)!;
  for (let i = 0; i < members.length + 1; i++) {
    advance();
    await e.tick();
  }
  expect(calls[0]?.agent.model).toBe('astra');
  e.command({ type: 'member', member: { ...members[0], model: 'sonnet' } });
  expect(e.team[0]?.model).toBe('sol');
  expect(e.team.slice(1).map((m) => m.model)).toEqual(['sol', 'sol', 'terra', 'luna']);
});

it('directrice seule : jour 0, arrivée, analyse initiale et budget distinct, sans réunion', async () => {
  const { companies, calls, advance } = setup();
  const company = companies.found(base());
  const e = companies.engine(company.id)!;
  expect(e.events().map((x) => x.type)).toEqual(['memory.seeded', 'day.started']);
  for (let i = 0; i < 6; i++) {
    advance();
    await e.tick();
  }
  const types = e.events().map((x) => x.type);
  expect(types).toContain('agent.hired');
  expect(types).not.toContain('meeting.started');
  const first = calls[0]!;
  expect(first.agent.lead).toBe(true);
  expect(first.prompt).toContain('42 ventes en novembre');
  expect(first.prompt).toContain('Atteindre 100 ventes par mois');
  expect(first.prompt).toContain('Boutique Shopify');
  expect(first.prompt).toMatch(/Analyse initiale/);
  expect(e.events().some((x) => x.type === 'approval.requested' && !!x.payload.budget)).toBe(true);
  expect(e.events().find((x) => x.type === 'action.done')?.payload.title).toBe('Note de la direction');
  expect(e.office.goal?.title).toBe('Atteindre 100 ventes par mois');
});

it('équipe prête : les employés entrent un par un, puis la première réunion commence', async () => {
  const { companies, advance } = setup((c) =>
    c.turn === 'plan'
      ? { ...speech, agenda: ['Démarrage'], convene: true, order: [], solo: null }
      : c.turn === 'conclude'
        ? { ...speech, summary: 'Synthèse', close: [], method: null, budget, decisions: [] }
        : speech,
  );
  const members = suggestTeam({ type: 'saas', stage: 'nouveau' });
  const company = companies.found(base({ teamMode: 'pret', members, project: { type: 'saas', stage: 'nouveau', detail: '' }, dayZero: undefined }));
  const e = companies.engine(company.id)!;
  for (let i = 0; i < 12; i++) {
    advance(5000);
    await e.tick();
  }
  const hires = e.events().filter((x) => x.type === 'agent.hired');
  expect(hires.map((h) => h.agentId)).toEqual(members.map((m) => m.id));
  for (let i = 1; i < hires.length; i++) expect(Date.parse(hires[i]!.at) - Date.parse(hires[i - 1]!.at)).toBeGreaterThanOrEqual(5000);
  const meeting = e.events().find((x) => x.type === 'meeting.started')!;
  expect(Date.parse(meeting.at)).toBeGreaterThan(Date.parse(hires.at(-1)!.at));
  // En replay, avant la deuxième arrivée, une seule personne dans les locaux.
  const before = officeAt(company, e.events(), Date.parse(hires[1]!.at) - 1);
  expect(before.order).toEqual([members[0]!.id]);
  expect(officeAt(company, e.events(), Infinity).order).toEqual(members.map((m) => m.id));
});

it('la métrique de l’objectif est figée : ni les commandes ni l’équipe ne la changent', async () => {
  const { companies, advance, dir, demo } = setup((c) =>
    c.turn === 'plan'
      ? {
          ...speech,
          text: 'Remplaçons la métrique par les visites.',
          agenda: ['Métrique'],
          convene: false,
          order: [],
          solo: {
            summary: 'Nouvelle métrique : visites.',
            close: [],
            method: { id: 'metrique', title: 'Métrique', description: 'Objectif', content: 'La métrique devient les visites.', members: ['agt_nora'] },
            budget,
            decisions: [{ text: 'Mesurer les visites au lieu des ventes', owner: 'agt_nora', due: 'demain', success: 'Visites', kind: 'redaction' }],
          },
        }
      : speech,
  );
  const company = companies.found(base());
  const e = companies.engine(company.id)!;
  e.command({ type: 'say', mode: 'tous', text: 'Nouvel objectif : 1000 visites' });
  for (let i = 0; i < 6; i++) {
    advance();
    await e.tick();
  }
  expect(e.company.objective).toEqual(base().objective);
  expect(e.office.goal?.detail).toBe('Ventes · cible 100 · échéance 2026-06-30');
  // Le registre, relu après un redémarrage, garde la même métrique.
  companies.shutdown();
  opened.pop();
  const again = new Companies({ dir, demo, provider: { check: async () => null, run: async () => speech }, archives: false });
  opened.push(again);
  expect(again.engine(company.id)!.company.objective?.metric).toBe('Ventes');
  // L'API ne propose aucune commande pour la modifier.
  const app = await buildApp(again, { logLevel: 'silent' });
  const r = await app.inject({ url: '/api/engine?company=' + company.id, method: 'POST', payload: { type: 'objective', metric: 'Visites' } });
  expect(r.statusCode).toBe(409);
  await app.close();
});

it('refuse un secret dans le jour 0 sans rien créer, et accepte de continuer sans import', async () => {
  const { companies } = setup();
  const app = await buildApp(companies, { logLevel: 'silent' });
  const secret = base({ dayZero: { text: 'Le mot de passe : Soleil2026', links: [], files: [] } });
  const r = await app.inject({ url: '/api/companies', method: 'POST', payload: secret });
  expect(r.statusCode).toBe(400);
  expect(r.json().error).toMatch(/secret/);
  expect(companies.registry.companies()).toHaveLength(0);
  expect(companies.registry.structures().filter((s) => !s.demo)).toHaveLength(0);
  const ok = await app.inject({ url: '/api/companies', method: 'POST', payload: base({ dayZero: undefined }) });
  expect(ok.statusCode).toBe(200);
  expect(companies.engine(ok.json().id)!.events()[0]!.type).toBe('day.started');
  await app.close();
});

it('lancée après l’heure du bilan, la company garde ses bureaux ouverts jusqu’au lendemain', async () => {
  const { companies, advance, now } = setup();
  advance(Date.parse('2026-03-02T18:30:00+01:00') - now());
  const company = companies.found(base());
  const e = companies.engine(company.id)!;
  for (let i = 0; i < 8; i++) {
    advance();
    await e.tick();
  }
  expect(e.office.day).toBe('ouvert');
  expect(e.events().some((x) => x.type === 'day.ended')).toBe(false);
  // Le lendemain à l'ouverture, le bilan de la première journée la ferme, puis la journée suivante s'ouvre.
  advance(Date.parse('2026-03-03T09:05:00+01:00') - now());
  for (let i = 0; i < 6; i++) {
    advance();
    await e.tick();
  }
  const types = e.events().map((x) => x.type);
  expect(types.indexOf('day.ended')).toBeGreaterThan(0);
  expect(types.lastIndexOf('day.started')).toBeGreaterThan(types.indexOf('day.ended'));
  expect(e.office.dayId).toBe('2026-03-03');
});
