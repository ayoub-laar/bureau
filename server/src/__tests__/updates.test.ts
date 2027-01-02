import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EVENT_TYPES, MODEL_INFO, rosterOf, suggestTeam, type Company } from '@bureau/shared';
import { buildApp } from '../app.ts';
import { backups, lastVersion, prepareData, restore } from '../backup.ts';
import { Companies } from '../companies.ts';
import { DemoEngine } from '../demo.ts';
import { Engine } from '../engine.ts';
import { Setup } from '../setup.ts';
import { readSample, samples, unpack } from './samples.ts';

/** Une mise à jour ne casse jamais une company existante. */
const clean: (() => unknown)[] = [];
afterEach(async () => {
  for (const c of clean.splice(0).reverse()) await c();
});
const folder = () => {
  const dir = mkdtempSync(join(tmpdir(), 'bureau-maj-')) + '/';
  clean.push(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
};
const idle = { run: async () => ({}), check: async () => null };
const open = (dir: string) => {
  const demo = new DemoEngine();
  demo.start({ mode: 'complete', extras: false });
  const c = new Companies({ dir, demo, provider: idle, archives: false });
  clean.push(() => demo.stop(), () => c.shutdown());
  return c;
};
const member = rosterOf({ team: 'shop-ecom', extras: false } as Company)[0]!;
const company = (id: string): Company => ({ id, name: 'Lanternes ' + id, team: 'shop-ecom', demo: false, kind: 'reelle', structureId: 'str_maj', extras: false, roster: 'journal', founders: [member] });
/** Deux companies qui ont vécu un peu. */
function seeded() {
  const dir = folder();
  const c = open(dir);
  c.registry.addStructure({ id: 'str_maj', name: 'Micro', holder: 'Leïla', activity: 'vente' });
  for (const id of ['une', 'deux']) {
    const e = c.create(company(id));
    e.change(() => {
      e.write('agent.hired', { member, origin: 'creation' }, member.id);
      e.write('day.started', { goal: { title: 'Vendre', detail: 'Une lanterne', progress: 0 } });
      e.write('note.sent', { to: [member.id], text: 'Première note de ' + id }, member.id);
    });
  }
  c.shutdown();
  return dir;
}
const file = (dir: string, id: string) => dir + 'companies/' + id + '.sqlite';
const events = (f: string) => {
  const db = new DatabaseSync(f, { readOnly: true });
  const rows = db.prepare('SELECT seq, body FROM events ORDER BY seq').all().map((r) => String(r.body));
  db.close();
  return rows;
};
const inject = (f: string, change: Record<string, unknown>) => {
  const db = new DatabaseSync(f);
  const n = Number(db.prepare('SELECT max(seq) n FROM events').get()!.n);
  const last = JSON.parse(String(db.prepare('SELECT body FROM events WHERE seq=?').get(n)!.body)) as object;
  db.prepare('INSERT INTO events VALUES(?, ?)').run(n + 1, JSON.stringify({ ...last, id: 'futur', seq: n + 1, ...change }));
  db.close();
};

describe.each(samples())('données écrites par la version %s', (name) => {
  it('s’ouvrent en entier, et chaque company peut continuer', () => {
    const dir = folder();
    const sample = readSample(name);
    unpack(sample, dir);
    prepareData(dir, '99.0.0');
    const c = open(dir);
    const files = Object.keys(sample.files).filter((f) => f.startsWith('companies/'));
    expect(files.length).toBeGreaterThan(0);
    expect(c.real()).toHaveLength(files.length);
    expect(c.cards().filter((x) => x.broken)).toEqual([]);
    for (const e of c.real()) {
      expect(e.unread, e.company.id).toBe(0);
      expect(e.events()).toHaveLength(sample.files['companies/' + e.company.id + '.sqlite']!.rows.events!.length);
      const n = e.events().at(-1)?.seq ?? 0;
      e.change(() => e.write('engine.paused', { by: 'systeme' }));
      expect(e.events().at(-1)!.seq).toBe(n + 1);
      e.info();
    }
    expect(c.structures().length).toBeGreaterThan(0);
  });
});
it('la dernière version publiée couvre tous les types d’événements qu’elle connaissait', () => {
  const last = samples().at(-1);
  if (!last) return;
  const seen = new Set(Object.values(readSample(last).files).flatMap((t) => (t.rows.events ?? []).map((r) => (JSON.parse(String(r.body)) as { type: string }).type)));
  // Un type retiré du code casserait la lecture : il reste dans la liste, même s'il ne s'écrit plus.
  for (const type of seen) expect(EVENT_TYPES as readonly string[]).toContain(type);
});

it('un événement inconnu est gardé et ignoré ; la suite s’écrit après lui, sans l’écraser', () => {
  const dir = seeded();
  inject(file(dir, 'une'), { type: 'type.du.futur' });
  const before = events(file(dir, 'une'));
  const e = open(dir).engine('une')!;
  expect(e.unread).toBe(1);
  expect(e.events()).toHaveLength(before.length - 1);
  e.change(() => e.write('engine.paused', { by: 'systeme' }));
  expect(e.events().at(-1)!.seq).toBe(before.length + 1);
  // Reprise du direct : seul le nouvel événement manque au téléphone qui avait tout le reste.
  expect(e.events(before.length).map((x) => x.type)).toEqual(['engine.paused']);
  expect(() => e.change(() => { e.write('engine.resumed', {}); throw new Error('annulé'); })).toThrow('annulé');
  e.change(() => e.write('engine.resumed', {}));
  expect(e.events().at(-1)!.seq).toBe(before.length + 2);
  expect(events(file(dir, 'une')).slice(0, before.length)).toEqual(before);
});

it('une company illisible n’empêche ni l’app ni les autres ; sa copie se remet, son fichier est gardé', async () => {
  const dir = seeded();
  prepareData(dir, '0.5.0');
  prepareData(dir, '0.5.1');
  writeFileSync(file(dir, 'une'), 'fichier abîmé');
  const c = open(dir);
  expect(c.real().map((e) => e.company.id)).toEqual(['deux']);
  const card = c.cards().find((x) => x.company.id === 'une')!;
  expect(card).toMatchObject({ company: { name: 'Lanternes une' }, broken: { backup: expect.stringMatching(/-v0\.5\.0$/) } });
  const app = await buildApp(c, { logLevel: 'silent' });
  clean.push(() => app.close());
  const headers = { host: '127.0.0.1:8787', origin: 'http://127.0.0.1:8787' };
  const post = (id: string) => app.inject({ method: 'POST', url: `/api/companies/${id}/restaurer`, payload: {}, headers });
  expect((await post('deux')).statusCode).toBe(409);
  expect((await post('une')).statusCode).toBe(200);
  expect(c.engine('une')!.events()).toHaveLength(3);
  expect(c.cards().some((x) => x.broken)).toBe(false);
  expect(existsSync(dir + 'mises-de-cote')).toBe(true);
});

it('chaque nouvelle version copie tout avant d’ouvrir, une seule fois, et garde les cinq dernières copies', () => {
  const dir = seeded();
  const at = (n: number) => new Date(Date.parse('2027-01-01T10:00:00Z') + n * 60000);
  // Première version avec copies : les données d'avant sont copiées aussi.
  expect(prepareData(dir, '0.5.0', at(0)).backup).toMatch(/-vancienne$/);
  expect(prepareData(dir, '0.5.0', at(1)).backup).toBeNull();
  // Un journal WAL encore ouvert est copié en entier.
  const live = new Engine(file(dir, 'une'), company('une'), idle);
  live.change(() => live.write('engine.paused', { by: 'systeme' }));
  const name = prepareData(dir, '0.5.1', at(2)).backup!;
  expect(events(dir + 'sauvegardes/' + name + '/companies/une.sqlite')).toHaveLength(4);
  live.shutdown();
  for (let i = 2; i < 9; i++) prepareData(dir, '0.5.' + i, at(i + 1));
  expect(backups(dir)).toHaveLength(5);
  expect(lastVersion(dir)).toBe('0.5.8');
  // Dossier neuf : rien à copier.
  expect(prepareData(folder(), '0.5.0')).toEqual({ from: null, backup: null });
  expect(() => restore(dir, '../registre')).toThrow();
});

it('sans copie possible, rien ne s’ouvre et la version d’avant reste notée', () => {
  const dir = seeded();
  prepareData(dir, '0.5.0');
  writeFileSync(dir + 'registre.sqlite', 'abîmé');
  expect(() => prepareData(dir, '0.6.0')).toThrow();
  expect(lastVersion(dir)).toBe('0.5.0');
  expect(readFileSync(dir + 'registre.sqlite', 'utf8')).toBe('abîmé');
});

it('la mise à jour attend que rien ne soit en cours, et le prénom suit l’équipe', async () => {
  const dir = seeded();
  const c = open(dir);
  const app = await buildApp(c, { logLevel: 'silent', version: '0.5.0' });
  clean.push(() => app.close());
  const headers = { host: '127.0.0.1:8787' };
  const get = async (url: string) => (await app.inject({ method: 'GET', url, headers })).json();
  const post = (url: string, payload: object) => app.inject({ method: 'POST', url, payload, headers });
  expect(await get('/api/repos')).toEqual({ repos: false, demande: null });
  for (const e of c.real()) e.change(() => e.write('day.ended', { summary: 'Fini' }));
  expect(await get('/api/repos')).toEqual({ repos: true, demande: null });
  c.engine('une')!['active'] = new AbortController();
  expect((await get('/api/repos')).repos).toBe(false);
  c.engine('une')!['active'] = undefined;
  expect((await post('/api/maj', { prete: 'pas une version' })).statusCode).toBe(400);
  await post('/api/maj', { prete: '0.5.1' });
  await post('/api/maj', { demande: 'installer' });
  expect(await get('/api/maj')).toEqual({ version: '0.5.0', prete: '0.5.1', precedente: null });
  // Une demande ne sert qu'une fois.
  expect((await get('/api/repos')).demande).toBe('installer');
  expect((await get('/api/repos')).demande).toBeNull();
  expect((await post('/api/actionnaire', { prenom: '<b>' })).statusCode).toBe(400);
  expect((await post('/api/actionnaire', { prenom: 'Leïla' })).json()).toEqual({ prenom: 'Leïla' });
  expect((await get('/api/depart')).prenom).toBe('Leïla');
  const run = vi.fn(async () => ({}));
  const e = c.adopt(new Engine(':memory:', company('trois'), { run, check: async () => null }));
  e.shareholder = () => c.registry.shareholder();
  expect(e.shareholder()).toBe('Leïla');
});

it('détecte ChatGPT après la connexion, sans relancer Bureau ni exiger Claude', async () => {
  let connected = false;
  const start = vi.fn(() => spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' }));
  const setup = new Setup({
    claude: async () => 'Claude déconnecté',
    gpt: async () => connected ? null : 'ChatGPT déconnecté',
  }, start);
  clean.push(() => setup.close());
  const c = new Companies({
    dir: folder(), demo: new DemoEngine(), provider: idle,
    claude: () => !setup.connection('claude'), gpt: () => !setup.connection('gpt'),
  });
  clean.push(() => c.shutdown());
  const app = await buildApp(c, { logLevel: 'silent', setup });
  clean.push(() => app.close());
  const state = async () => (await app.inject({ url: '/api/depart' })).json();
  const action = (action: string) => app.inject({ method: 'POST', url: '/api/depart', payload: { action } });
  expect((await state()).subscriptions).toEqual({ claude: false, gpt: false });
  await action('gpt');
  await action('claude');
  expect(await state()).toMatchObject({ login: 'en-cours', connecting: 'gpt' });
  expect(start).toHaveBeenCalledExactlyOnceWith('gpt');
  await action('annuler');
  expect((await state()).login).toBe('non');
  await action('gpt');
  connected = true;
  start.mock.results.at(-1)!.value.kill();
  await vi.waitFor(async () => expect(await state()).toMatchObject({
    login: 'non', gpt: null, subscriptions: { claude: false, gpt: true },
  }));
  expect((await app.inject({ url: '/api/actionnaire' })).json()).toMatchObject({ claude: false, gpt: true });
});

it('sans ChatGPT, toute l’équipe tourne sur Claude, de la proposition à l’embauche', async () => {
  const dir = folder();
  const demo = new DemoEngine();
  const c = new Companies({ dir, demo, provider: idle, archives: false, gpt: () => false });
  clean.push(() => c.shutdown());
  const members = suggestTeam({ type: 'boutique', stage: 'nouveau' });
  expect(members.some((m) => MODEL_INFO[m.model].provider === 'gpt')).toBe(true);
  const made = c.found({
    name: 'Lanternes', accent: '#d9a441', structure: { create: { name: 'Micro', holder: 'Leïla', activity: 'vente', form: 'micro', liberatory: false, vat: 'franchise', rhythm: 'trimestriel' } },
    project: { type: 'boutique', stage: 'nouveau', detail: 'Lanternes' }, objective: { result: 'Vendre', metric: 'Ventes', target: 10, deadline: '2027-06-30' }, vision: '',
    hours: { mode: 'journee', start: '09:00', priorities: '09:30', review: '17:00', days: [1, 2, 3, 4, 5] }, access: [], teamMode: 'pret', members, start: false,
  });
  expect(made.founders!.every((m) => MODEL_INFO[m.model].provider === 'claude')).toBe(true);
  const e = c.engine(made.id)!;
  const gpt = members.find((m) => MODEL_INFO[m.model].provider === 'gpt')!;
  e.change(() => e.write('agent.hired', { member: e['fit'](gpt), origin: 'creation' }, gpt.id));
  e.command({ type: 'member', member: gpt });
  expect(e.team.every((m) => MODEL_INFO[m.model].provider === 'claude')).toBe(true);
});

it('l’app du Mac sait quand l’équipe a besoin qu’il reste éveillé', async () => {
  let now = Date.parse('2027-01-04T08:59:00+01:00');
  const make = (hours?: Company['hours']) => {
    const e = new Engine(':memory:', { ...company('veille'), hours }, idle, () => now);
    clean.push(() => e.shutdown());
    return e;
  };
  const e = make();
  const at = (date: string) => ((now = Date.parse(date + '+01:00')), e.awake);
  // Sans journées programmées, seul un tour en cours compte.
  expect(at('2027-01-04T10:00:00')).toBe(false);
  e.change(() => (e.state.scheduled = true));
  // Lundi, 9 h-17 h.
  expect(at('2027-01-04T08:59:00')).toBe(false);
  expect(at('2027-01-04T09:00:00')).toBe(true);
  expect(at('2027-01-04T16:59:00')).toBe(true);
  expect(at('2027-01-04T17:00:00')).toBe(false);
  // Le bilan du soir se termine après l'heure.
  e['active'] = new AbortController();
  expect(e.awake).toBe(true);
  e['active'] = undefined;
  expect(at('2027-01-09T10:00:00')).toBe(false);
  // Journée déjà fermée, puis pause.
  expect(at('2027-01-05T10:00:00')).toBe(true);
  e.change(() => (e.state.closedOn = '2027-01-05'));
  expect(e.awake).toBe(false);
  expect(at('2027-01-06T10:00:00')).toBe(true);
  e.change(() => e.write('engine.paused', { by: 'actionnaire' }));
  expect(e.awake).toBe(false);
  // Ouverte en continu : la nuit et le week-end aussi.
  const nonstop = make({ mode: 'continu', start: '09:00', priorities: '09:30', review: '17:00', days: [1] });
  nonstop.change(() => (nonstop.state.scheduled = true));
  now = Date.parse('2027-01-10T03:00:00+01:00');
  expect(nonstop.awake).toBe(true);
});
