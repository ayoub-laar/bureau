import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { Companies } from '../companies.ts';
import { DemoEngine } from '../demo.ts';
import { Engine } from '../engine.ts';
import { buildApp } from '../app.ts';
import type { Call } from '../provider.ts';

const speech = { text: 'Voici mon avis.', mood: 'content', to: [], proposal: null, ask_shareholder: null };
const plan = { ...speech, agenda: ['Produit'], convene: false, order: [], solo: null };
const budget = { amount: 0, days: 7, allocation: 'Interne', assumptions: 'Local', expected: 'Une offre', stop: '7 jours', access: [] };
const opened: Companies[] = [];
afterEach(() => {
  for (const c of opened.splice(0)) c.shutdown();
});

function setup() {
  let now = Date.parse('2026-03-02T10:00:00+01:00');
  const dir = mkdtempSync(join(tmpdir(), 'bureau-')) + '/';
  const calls: { company: string; prompt: string; found: string }[] = [];
  const provider = {
    check: async () => null,
    run: async (c: Call) => {
      const company = c.prompt.includes('ALPHA') ? 'alpha' : c.prompt.includes('BETA') ? 'beta' : '?';
      calls.push({ company, prompt: c.prompt, found: c.search('MARQUEUR') + c.search('ALPHA') + c.search('BETA') });
      const lead = c.agent.lead;
      const solo = { summary: 'Note de la direction', close: [], method: null, budget, decisions: [] };
      return c.turn === 'plan' ? { ...plan, solo: lead ? solo : null } : { draft: 'Brouillon', ask_shareholder: null, contact: null };
    },
  };
  const demo = new DemoEngine();
  demo.start({ mode: 'complete' });
  const companies = new Companies({ dir, demo, provider, now: () => now, archives: false });
  opened.push(companies);
  const structure = companies.registry.addStructure({ id: 'str_test', name: 'Micro test', holder: 'Test', activity: 'vente' });
  const base = { team: 'shop-ecom', demo: false, kind: 'reelle', structureId: structure.id, claudeOnly: true, extras: false };
  const a = companies.create({ ...base, id: 'alpha', name: 'Alpha' });
  const b = companies.create({ ...base, id: 'beta', name: 'Beta' });
  return { dir, demo, companies, a, b, calls, advance: (ms: number) => (now += ms) };
}

it('deux companies tournent en parallèle sans lire les données de l’autre', async () => {
  const { dir, a, b, calls, advance } = setup();
  a.command({ type: 'start', mode: 'solo', objective: 'Objectif ALPHA MARQUEUR-ALPHA' });
  b.command({ type: 'start', mode: 'solo', objective: 'Objectif BETA MARQUEUR-BETA' });
  a.command({ type: 'say', mode: 'tous', text: 'Consigne secrète ALPHA pour la seule company Alpha' });
  for (let i = 0; i < 8; i++) {
    advance(60000);
    await Promise.all([a.tick(), b.tick()]);
  }
  expect(calls.filter((c) => c.company === 'alpha').length).toBeGreaterThan(0);
  expect(calls.filter((c) => c.company === 'beta').length).toBeGreaterThan(0);
  for (const c of calls) {
    const other = c.company === 'alpha' ? 'BETA' : 'ALPHA';
    expect(c.prompt).not.toContain(other);
    expect(c.found).not.toContain(other);
  }
  expect(JSON.stringify(b.events())).not.toContain('ALPHA');
  expect(a.events().every((e) => e.companyId === 'alpha')).toBe(true);
  expect(b.events().every((e) => e.companyId === 'beta')).toBe(true);
  expect(readdirSync(dir + 'companies').filter((f) => f.endsWith('.sqlite')).sort()).toEqual(['alpha.sqlite', 'beta.sqlite']);
});

it('le registre refuse un chemin, une structure inconnue ou une fausse démo', () => {
  const { companies } = setup();
  const base = { team: 'shop-ecom', name: 'X', demo: false, kind: 'reelle', structureId: 'str_test', extras: false };
  expect(() => companies.create({ ...base, id: '../evasion' })).toThrow();
  expect(() => companies.create({ ...base, id: 'sans-structure', structureId: 'str_inconnue' })).toThrow();
  expect(() => companies.create({ ...base, id: 'fausse-demo', kind: 'demo' })).toThrow();
  expect(() => companies.create({ ...base, id: 'alpha' })).toThrow();
  expect(() => companies.registry.addStructure({ id: 'str_x', name: 'X', holder: 'X', activity: 'vente', demo: true })).toThrow();
});

it('une archive se relit sans écrire ni lancer de tour', async () => {
  const { dir, demo, a, companies } = setup();
  a.command({ type: 'start', mode: 'solo', objective: 'Objectif ALPHA' });
  const file = dir + 'companies/alpha.sqlite';
  const archive = new Engine(file, { ...a.company, id: 'archive', kind: 'archive' }, { check: async () => null, run: async () => {
    throw new Error('Aucun tour attendu');
  } }, Date.now, true);
  companies.adopt(archive);
  expect(archive.events()).toEqual(a.events());
  expect(() => archive.command({ type: 'pause' })).toThrow();
  await archive.tick();
  expect(archive.events()).toHaveLength(a.events().length);
  const app = await buildApp(companies, { logLevel: 'silent' });
  const refused = await app.inject({ url: '/api/engine?company=archive', method: 'POST', payload: { type: 'pause' } });
  expect(refused.statusCode).toBe(409);
  const list = (await app.inject({ url: '/api/companies' })).json() as { companies: { company: { id: string } }[] };
  expect(list.companies.map((c) => c.company.id)).toEqual(['alpha', 'beta', demo.company.id, 'archive']);
  await app.close();
  archive.shutdown();
});
