/**
 * Garde les données telles que cette version les écrit : `server/src/__tests__/versions/<version>.json`.
 * Les versions suivantes devront les ouvrir en entier (voir updates.test.ts). Lancé par
 * scripts/publier.ts, une fois par version ; un échantillon existant n'est jamais réécrit.
 *   node scripts/echantillon.ts
 */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EVENT_TYPES, parseJournalFile, suggestTeam, type BureauEvent } from '../shared/src/index.ts';
import { Companies } from '../server/src/companies.ts';
import { DemoEngine } from '../server/src/demo.ts';
import { Vault } from '../server/src/vault.ts';
import type { Call } from '../server/src/provider.ts';
import { APP, fake } from '../server/src/__tests__/fake-shop.ts';
import { dump, samples, save } from '../server/src/__tests__/samples.ts';

const version = (JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }).version;
if (samples().includes(version + '.json')) {
  console.log('Échantillon ' + version + ' déjà gardé.');
  process.exit(0);
}
const dir = mkdtempSync(join(tmpdir(), 'bureau-echantillon-')) + '/';
let now = Date.parse('2027-01-05T08:00:00Z');
const speech = { text: 'Voici mon avis.', mood: 'content', to: [], proposal: null, ask_shareholder: null };
const budget = { amount: 40, days: 14, allocation: 'Échantillons', assumptions: 'Aucune', expected: 'Deux ventes', stop: '14 jours', access: ['TikTok Shop'] };
const answers = (c: Call) =>
  ({
    plan: { ...speech, agenda: ['Lancement'], convene: false, order: [], solo: { summary: 'On prépare la fiche.', close: [], method: null, budget, staffing: [], decisions: [{ text: 'Préparer la fiche', owner: c.agent.id, due: 'demain', success: 'Fiche prête', kind: 'redaction' }] } },
    speak: speech,
    conclude: { ...speech, summary: 'Synthèse', close: [], method: null, budget, decisions: [] },
    work: { draft: 'Fiche préparée.', ask_shareholder: { kind: 'decision', question: 'Quel prix ?', context: 'Deux prix possibles.', options: ['20 €', '25 €'], recommended: '25 €', blocked: 'La fiche' }, contact: null },
    staff: { note: 'Bilan.', staffing: [] },
    found: speech,
    admin: { note: 'Rien à signaler.', alerts: [] },
  })[c.turn];
const provider = {
  check: async () => null,
  run: async (c: Call) => {
    c.usage({ model: c.agent.model, effort: c.effort, input: 10, output: 5, usd: null, context: c.prompt.length, interrupted: false });
    return answers(c);
  },
};
const shop = fake(() => now);
shop.state.orders = [];
const demo = new DemoEngine();
demo.start({ mode: 'complete', extras: false });
const companies = new Companies({ dir, demo, provider: provider as never, now: () => now, archives: false, vault: new Vault(dir + 'coffre.sqlite', () => Buffer.alloc(32, 1)), shopApi: shop.f });
companies.registry.setShareholder('Leïla');

// 1. Une company créée par le parcours, avec sa file de travail, ses sites, sa boutique et ses ventes.
const members = suggestTeam({ type: 'boutique', stage: 'nouveau', detail: '' });
const made = companies.found({
  name: 'Lanternes', accent: '#d9a441',
  structure: { create: { name: 'Micro de Leïla', holder: 'Leïla', activity: 'vente', form: 'micro', liberatory: false, vat: 'franchise', rhythm: 'trimestriel' } },
  project: { type: 'boutique', stage: 'nouveau', detail: 'Lanternes et guirlandes' },
  objective: { result: '500 € par mois', metric: 'Chiffre d’affaires mensuel prouvé (€)', target: 500, deadline: '2027-06-30' },
  vision: 'Une petite boutique soignée.',
  hours: { mode: 'continu', start: '00:00', priorities: '09:30', review: '17:00', days: [1, 2, 3, 4, 5, 6, 7] },
  access: [], teamMode: 'pret', members, start: false,
});
const e = companies.engine(made.id)!;
const steps = async (n: number) => {
  for (let i = 0; i < n; i++) {
    now += 60000;
    await e.tick();
    await e.sense();
  }
};
const { authorize } = await e.connectService({ service: 'tiktok-shop', fields: APP }, 'http://127.0.0.1:8787/api/connexions/retour');
await companies.finishService(new URL(authorize!).searchParams.get('state')!, 'code-ok');
e.command({ type: 'tool', service: 'tiktok-shop', tool: '*', approve: true });
e.command({ type: 'site', domain: 'exemple.fr', mode: 'assiste' });
e.command({ type: 'ceiling', value: 100 });
e.command({ type: 'start', mode: 'solo', objective: 'Premières ventes' });
await steps(20);
const s = () => Math.floor(now / 1000);
for (const [id, status] of [['5765432109876541', 'AWAITING_SHIPMENT'], ['5765432109876542', 'DELIVERED']])
  shop.state.orders.push({ id, status, create_time: s(), paid_time: s(), update_time: s(), payment: { total_amount: '24.90', currency: 'EUR' }, line_items: [{ product_name: 'Lanterne dorée', sku_name: 'Grande' }] });
await steps(8);
Object.assign(shop.state.orders[0]!, { status: 'CANCELLED', cancel_time: s(), update_time: s() });
await steps(8);

// 2. Un journal qui contient tous les autres types d'événements, à partir de la journée de démonstration.
const day = parseJournalFile(JSON.parse(readFileSync(new URL('../shared/demo/demo-day.json', import.meta.url), 'utf8')));
const all = companies.create({ ...day.company, id: 'journal-complet', name: 'Journal complet', demo: false, kind: 'reelle', structureId: made.structureId });
const known = new Set(e.events().map((x) => x.type));
now += 86400000;
all.change(() => {
  for (const x of day.events) all.write(x.type, x.payload as never, x.agentId, x.meetingId, x.proof);
});
const extra: Partial<Record<BureauEvent['type'], object>> = {
  'foundation.started': { pitch: 'Des lanternes' },
  'memory.seeded': { text: 'La boutique existe depuis un an.', links: [], files: [] },
  'service.disconnected': { service: 'stripe', name: 'Stripe', reason: 'Autorisation expirée.' },
  'company.founded': {
    charter: { version: 1, name: 'Lanternes', pitch: 'Des lanternes', type: 'boutique', stage: 'nouveau', strategy: ['Tester', 'Vendre'], target: 500, deadline: '2027-06-30', why: 'Réaliste', team: [], waiting: [], now: ['Rédaction'], later: ['Boutique'] },
    objective: made.objective, requestId: 'r1', structureId: made.structureId, hours: made.hours, admin: true,
  },
};
for (const [type, payload] of Object.entries(extra))
  if (!known.has(type as never) && !day.events.some((x) => x.type === type)) all.change(() => all.write(type as never, payload as never));
const types = new Set([...e.events(), ...all.events()].map((x) => x.type));
const missing = EVENT_TYPES.filter((t) => !types.has(t));
companies.shutdown();
demo.stop();
if (missing.length) throw new Error('Types d’événements absents de l’échantillon : ' + missing.join(', '));
save({ version, files: { 'registre.sqlite': dump(dir + 'registre.sqlite'), ['companies/' + made.id + '.sqlite']: dump(dir + 'companies/' + made.id + '.sqlite'), 'companies/journal-complet.sqlite': dump(dir + 'companies/journal-complet.sqlite') } });
rmSync(dir, { recursive: true, force: true });
console.log(`Échantillon ${version} gardé : ${e.events().length + all.events().length} événements, ${types.size} types.`);
