import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { ADMIN_MEMBER, deadlines, figures, parseEvent, suggestTeam, type Creation } from '@bureau/shared';
import { Companies } from '../companies.ts';
import { DemoEngine } from '../demo.ts';
import { buildApp } from '../app.ts';
import type { Call } from '../provider.ts';

const speech = { text: 'Avis.', mood: 'content', to: [], proposal: null, ask_shareholder: null };
const opened: Companies[] = [];
afterEach(() => {
  for (const c of opened.splice(0)) c.shutdown();
});

function setup() {
  let now = Date.parse('2026-12-21T10:00:00+01:00');
  const calls: Call[] = [];
  const provider = {
    check: async () => null,
    run: async (c: Call) => {
      calls.push(c);
      if (c.turn === 'admin') return { note: 'Chiffre d’affaires suivi, aucune échéance proche.', alerts: [] };
      return speech;
    },
  };
  const demo = new DemoEngine();
  demo.start({ mode: 'complete' });
  const companies = new Companies({ dir: mkdtempSync(join(tmpdir(), 'bureau-')) + '/', demo, provider, now: () => now, archives: false });
  opened.push(companies);
  const found = (name: string, structure: Creation['structure'], secret: string) =>
    companies.found({
      name,
      accent: '#d97757',
      structure,
      project: { type: 'boutique', stage: 'existant', detail: secret },
      dayZero: { text: `${secret} : marge confidentielle de 61 %, fournisseur Alpha.`, links: [], files: [] },
      objective: { result: '100 ventes', metric: 'Ventes', target: 100, deadline: '2027-06-30' },
      vision: secret,
      hours: { mode: 'journee', start: '09:00', priorities: '09:30', review: '17:00', days: [1, 2, 3, 4, 5] },
      access: [],
      teamMode: 'directeur',
      members: suggestTeam({ type: 'boutique', stage: 'existant' }).slice(0, 1),
      start: true,
    });
  const a = found('Alpha', { create: { name: 'Micro d’Ayoub', holder: 'Ayoub', activity: 'vente', form: 'micro', liberatory: false, vat: 'franchise', rhythm: 'trimestriel' } }, 'SECRET-ALPHA');
  const structureId = companies.engine(a.id)!.company.structureId!;
  const b = found('Beta', { id: structureId }, 'SECRET-BETA');
  const c = found('Gamma', { create: { name: 'Micro de Leïla', holder: 'Leïla', activity: 'vente', form: 'micro', liberatory: false, vat: 'franchise', rhythm: 'mensuel' } }, 'SECRET-GAMMA');
  const sell = (id: string, amount: number, order: string) =>
    companies.engine(id)!.change(() =>
      companies.engine(id)!.write('revenue.recorded', { amount, label: 'Commande ' + order }, undefined, undefined, { kind: 'id', value: order, label: 'Commande ' + order }),
    );
  return { companies, calls, a, b, c, structureId, sell, advance: (ms: number) => (now += ms) };
}

it('deux companies de la même structure font monter son chiffre d’affaires, calculé par le serveur', () => {
  const { companies, a, b, c, structureId, sell } = setup();
  sell(a.id, 34.9, '#1001');
  sell(b.id, 120, '#2001');
  sell(b.id, 15.1, '#2002');
  sell(c.id, 999, '#3001');
  const f = companies.figures(structureId);
  expect(f.revenue).toBe(170);
  expect(f.byCompany.map((x) => [x.company, x.amount])).toEqual([
    ['Alpha', 34.9],
    ['Beta', 135.1],
  ]);
  expect(companies.figures(companies.engine(c.id)!.company.structureId!).revenue).toBe(999);
  // Une vente sans preuve, ou déclarée par un agent, n'existe pas.
  const base = { id: 'x', seq: 1, companyId: a.id, dayId: '2026-12-21', at: '2026-12-21T10:00:00+01:00', type: 'revenue.recorded', payload: { amount: 10, label: 'Vente' } };
  expect(() => parseEvent({ ...base, proof: null })).toThrow();
  expect(() => parseEvent({ ...base, agentId: 'agt_nora', proof: { kind: 'id', value: '1' } })).toThrow();
});

it('l’agent administratif ne lit que les chiffres de la structure, jamais les journaux ni les mémoires', async () => {
  const { companies, calls, a, b, structureId, sell, advance } = setup();
  sell(a.id, 34.9, '#1001');
  sell(b.id, 120, '#2001');
  // Les bureaux sont ouverts et l'équipe arrivée : l'agent administratif est à son poste.
  for (let i = 0; i < 4; i++) {
    advance(30000);
    await companies.engine(a.id)!.tick();
  }
  companies.engine(a.id)!.command({ type: 'say', mode: 'tous', text: 'SECRET-ALPHA-MESSAGE : on vise la marge de 61 %.' });
  const note = await companies.adminNote(structureId);
  expect(note.note).toMatch(/Chiffre/);
  const call = calls.find((x) => x.turn === 'admin')!;
  expect(call.agent.id).toBe(ADMIN_MEMBER.id);
  expect(call.prompt).toContain('154.9');
  for (const secret of ['SECRET', '61 %', 'Alpha.', 'marge', 'Ventes', '100 ventes']) expect(call.prompt).not.toContain(secret);
  expect(call.search('SECRET')).toBe('');
  expect(call.search('marge')).toBe('');
  expect(call.method('redaction')).toBe('Indisponible');
  // Dans les locaux, on le voit travailler, sans qu'aucun chiffre n'entre dans le journal de la company.
  const trace = companies.engine(a.id)!.events().filter((e) => e.agentId === ADMIN_MEMBER.id);
  expect(trace.map((e) => e.type)).toEqual(['task.started', 'action.done', 'task.ended']);
  // Les identifiants aléatoires de tâche, d’événement et de preuve peuvent contenir « 120 ».
  const contents = JSON.stringify(trace).replace(/\b[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}\b|note-admin-[\da-f]{8}\b/gi, '');
  expect(contents).not.toMatch(/154|120|34,9|34\.9/);
  expect(companies.engine(a.id)!.ids).not.toContain(ADMIN_MEMBER.id);
  // La note est gardée pour l'écran Structures, pas dans un journal de company.
  expect(companies.registry.lastNote(structureId)?.id).toBe(note.id);
  const app = await buildApp(companies, { logLevel: 'silent' });
  const list = (await app.inject({ url: '/api/structures' })).json() as { structure: { id: string }; figures: { revenue: number } }[];
  expect(list.find((x) => x.structure.id === structureId)?.figures.revenue).toBe(154.9);
  expect((await app.inject({ url: '/api/structures/str_demo/note', method: 'POST', payload: {} })).statusCode).toBe(409);
  await app.close();
});

it('l’agent administratif reste à son poste pendant une crise', async () => {
  const { companies, a, advance } = setup();
  const e = companies.engine(a.id)!;
  for (let i = 0; i < 4; i++) {
    advance(30000);
    await e.tick();
  }
  expect(e.office.agents[ADMIN_MEMBER.id]?.present).toBe(true);
  e.command({ type: 'say', mode: 'crise', text: 'Réunion de crise' });
  advance(30000);
  await e.tick();
  expect(e.office.crisis).not.toBeNull();
  expect(e.office.agents[ADMIN_MEMBER.id]!.spot.kind).toBe('desk');
});

it('échéances URSSAF, plafonds 2026 et alertes', () => {
  expect(deadlines('trimestriel', '2026-12-19')).toEqual([
    { date: '2027-01-31', label: 'Déclaration du 4e trimestre 2026' },
    { date: '2027-04-30', label: 'Déclaration du 1er trimestre 2027' },
  ]);
  expect(deadlines('mensuel', '2026-12-19')).toEqual([
    { date: '2026-12-31', label: 'Déclaration de novembre 2026' },
    { date: '2027-01-31', label: 'Déclaration de décembre 2026' },
  ]);
  const s = { id: 's', name: 'Micro', holder: 'Ayoub', form: 'micro', activity: 'services', liberatory: false, vat: 'franchise', rhythm: 'mensuel', demo: false } as const;
  const f = figures(s, [{ companyId: 'a', company: 'A', at: '2026-11-02T10:00:00+01:00', amount: 31000 }], '2026-12-19');
  expect(f.limit).toBe(83600);
  expect(f.vat).toBe(37500);
  expect(f.alerts.join(' ')).toMatch(/seuil de franchise de TVA/);
  expect(f.alerts.join(' ')).toMatch(/Déclaration de novembre 2026/);
  expect(figures(s, [], '2026-12-01').alerts).toEqual([]);
});

it('une structure d’une autre forme suit seulement son chiffre d’affaires, sans agent administratif', async () => {
  const { companies, a } = setup();
  const e = companies.engine(a.id)!;
  const structureId = e.company.structureId!;
  companies.registry.updateStructure(structureId, { form: 'autre' });
  const f = companies.figures(structureId);
  expect(f.managed).toBe(false);
  expect(f.deadlines).toEqual([]);
  expect(f.alerts).toEqual([]);
  await expect(companies.adminNote(structureId)).rejects.toThrow();
  // Une company créée ensuite sur cette structure n'a pas de bureau d'administration occupé.
  const other = companies.found({
    name: 'Delta',
    accent: '#d97757',
    structure: { id: structureId },
    project: { type: 'saas', stage: 'nouveau', detail: '' },
    objective: { result: '10 abonnés', metric: 'Abonnés', target: 10, deadline: '2027-06-30' },
    vision: '',
    hours: { mode: 'journee', start: '09:00', priorities: '09:30', review: '17:00', days: [1, 2, 3, 4, 5] },
    access: [],
    teamMode: 'directeur',
    members: suggestTeam({ type: 'saas', stage: 'nouveau' }).slice(0, 1),
    start: false,
  });
  expect(companies.engine(other.id)!.company.admin).toBe(false);
  expect(companies.engine(other.id)!.office.agents[ADMIN_MEMBER.id]).toBeUndefined();
});
