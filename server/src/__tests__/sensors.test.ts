import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { goalOf, parseEvent, type Company } from '@bureau/shared';
import { buildApp } from '../app.ts';
import { Companies } from '../companies.ts';
import { DemoEngine } from '../demo.ts';
import { Engine } from '../engine.ts';
import { ServiceHub } from '../connectors/services.ts';
import { TikTokShop } from '../connectors/tiktok-shop.ts';
import { context } from '../memory.ts';
import { Photos } from '../photos.ts';
import { SENSE_MS } from '../sensors.ts';
import { Vault } from '../vault.ts';
import { APP, fake, type Row } from './fake-shop.ts';

/** Les capteurs, contre une fausse boutique dont les commandes évoluent. Aucun modèle n'est appelé. */
const clean: (() => unknown)[] = [];
afterEach(async () => {
  for (const c of clean.splice(0).reverse()) await c();
});
const objective = { result: '100 € par mois', metric: 'Chiffre d’affaires mensuel prouvé (€)', target: 100, deadline: '2027-06-30' };
const shop: Company = { id: 'capteurs', name: 'Lanternes & Co', team: 'shop-ecom', demo: false, kind: 'reelle', structureId: 'str_demo', claudeOnly: true, extras: false, objective };
const O = '5765432109876540';

async function setup(connected = true) {
  const dir = mkdtempSync(join(tmpdir(), 'bureau-capteurs-'));
  const vault = new Vault(join(dir, 'coffre.sqlite'), () => Buffer.alloc(32, 9));
  const api = fake();
  api.state.orders = [];
  const hub = new ServiceHub(vault, { 'tiktok-shop': new TikTokShop(new Photos(join(dir, 'photos')), { fetch: api.f, now: api.now }) });
  let turns = 0;
  const provider = { run: async () => (turns++, {}), check: async () => null };
  const file = join(dir, 'c.sqlite');
  const start = () => {
    const e = new Engine(file, shop, provider, api.now);
    e.services = hub;
    clean.push(() => e.shutdown());
    return e;
  };
  clean.push(() => rmSync(dir, { recursive: true, force: true }), () => vault.close());
  const e = start();
  const connect = async (engine = e) => {
    const { authorize } = await engine.connectService({ service: 'tiktok-shop', fields: APP }, 'http://127.0.0.1:8787/api/connexions/retour');
    const d = await hub.finish(new URL(authorize!).searchParams.get('state')!, 'code-ok');
    engine.attachService(d.target, d.tools, undefined, d.resource, d.resourceId);
  };
  if (connected) await connect();
  const s = () => Math.floor(api.now() / 1000);
  /** Une commande avec toutes les données d'acheteur que la vraie API renvoie. */
  const order = (n: number, status: string, amount = '24.90', more: Row = {}) => {
    const row: Row = {
      id: O + n, status, create_time: s(), paid_time: s(), update_time: s(), payment: { total_amount: amount, currency: 'EUR' },
      line_items: [{ product_name: 'Lanterne dorée', sku_name: 'Grande' }, { product_name: 'Lanterne dorée', sku_name: 'Grande' }],
      buyer_email: 'jeanne@exemple.fr', buyer_nickname: 'Jeanne', buyer_message: 'Sonner deux fois', recipient_address: { name: 'Jeanne Dupont', full_address: '3 rue des Lilas' }, ...more,
    };
    api.state.orders.push(row);
    return row;
  };
  const change = (row: Row, more: Row) => Object.assign(row, { update_time: s() }, more);
  /** Un passage du capteur, cinq minutes après le précédent. */
  const pass = async (engine = e, ms = SENSE_MS) => {
    api.advance(ms);
    await engine.sense();
  };
  /** Ouvre les bureaux sans planifier de tour. */
  const open = (engine = e) => {
    engine.change(() => engine.write('day.started', { goal: goalOf(objective) }));
    api.advance(21000);
  };
  const of = (type: string, engine = e) => engine.events().filter((x) => x.type === type);
  return { ...api, dir, hub, vault, e, start, connect, order, change, pass, open, of, turns: () => turns };
}

it('la première vente : relevée sans modèle, comptée une seule fois, fêtée avec sa preuve', async () => {
  const t = await setup();
  t.open();
  await t.pass();
  expect(t.of('revenue.recorded')).toEqual([]);
  // Payée, mais l'acheteur peut encore annuler seul : rien n'est annoncé.
  const o = t.order(1, 'ON_HOLD');
  await t.pass();
  expect(t.of('revenue.recorded')).toEqual([]);
  t.change(o, { status: 'AWAITING_SHIPMENT' });
  await t.pass();
  expect(t.of('revenue.recorded')).toMatchObject([
    { payload: { amount: 24.9, label: 'Lanterne dorée · Grande × 2', order: 'tiktok-shop:' + O + 1, soldAt: expect.any(String) }, proof: { value: 'TikTok Shop · commande ' + O + 1 } },
  ]);
  expect(t.of('revenue.recorded')[0]!.agentId).toBeUndefined();
  await t.pass();
  await t.pass();
  expect(t.of('revenue.recorded')).toHaveLength(1);
  const fete = t.of('milestone.reached');
  expect(fete).toMatchObject([{ payload: { milestoneId: 'premiere-vente', title: 'Première vente !', amount: 24.9 }, proof: { value: 'TikTok Shop · commande ' + O + 1 } }]);
  expect(t.e.office.goal!.progress).toBeCloseTo(0.249);
  expect(t.turns()).toBe(0);
});

it('aucune donnée d’acheteur ni secret n’entre au journal, dans l’état ou dans le contexte d’un employé', async () => {
  const t = await setup();
  t.open();
  t.order(1, 'AWAITING_SHIPMENT', '24.90', { shipping_due_time: Math.floor(t.now() / 1000) + 86400 });
  t.state.conversations.push({ id: 'c1', unread_count: 0, latest_message: { create_time: Math.floor(t.now() / 1000), is_visible: true, content: '{"content":"Où est mon colis, Jeanne"}', sender: { role: 'BUYER', nickname: 'Jeanne' } } });
  await t.pass();
  const ctx = context(t.e.events(), t.e.office, t.e.team, t.e.team[0]!, 'x', [], shop, t.e['results']());
  const all = JSON.stringify([t.e.events(), t.e.state, t.e.info()]) + ctx;
  for (const s of ['Jeanne', 'Lilas', 'exemple.fr', 'Sonner', 'colis,', APP.app_secret, 'acces-1', 'CHIFFRE']) expect(all).not.toContain(s);
  expect(JSON.parse(ctx).resultats).toMatchObject({
    ce_mois: { chiffre_affaires: expect.stringMatching(/^24,90\s€$/), ventes: 1 },
    services: [{ service: 'TikTok Shop', etat: 'à jour', commandes_a_expedier: 1, premiere_a_expedier_avant: expect.stringMatching(/^23 décembre/), messages_sans_reponse: 1, plus_ancien_message: expect.stringMatching(/^22 décembre/) }],
  });
});

it('ni échantillon, ni remplacement, ni impayée, ni autre monnaie, ni vente d’avant la connexion', async () => {
  const t = await setup();
  const before = Math.floor(t.now() / 1000) - 3600;
  t.order(1, 'DELIVERED', '40.00', { create_time: before, paid_time: before });
  t.order(2, 'AWAITING_SHIPMENT', '10.00', { is_sample_order: true });
  t.order(3, 'AWAITING_SHIPMENT', '10.00', { is_replacement_order: true });
  t.order(4, 'UNPAID');
  t.order(5, 'AWAITING_SHIPMENT', '12.00', { payment: { total_amount: '12.00', currency: 'GBP' } });
  t.order(6, 'IN_TRANSIT', '15.00', { is_cod: true });
  t.order(7, 'AWAITING_SHIPMENT', '0');
  t.order(8, 'AWAITING_SHIPMENT', '9.90');
  t.open();
  await t.pass();
  expect(t.of('revenue.recorded').map((x) => (x.type === 'revenue.recorded' ? x.payload.amount : 0))).toEqual([9.9]);
  expect(t.e.state.sensors!['tiktok-shop']!.notes).toEqual([expect.stringMatching(/autre monnaie/)]);
  // La boutique vendait déjà : on ne prétend pas que c'est sa première vente.
  await t.pass();
  expect(t.of('milestone.reached')).toMatchObject([{ payload: { title: 'Première vente avec Bureau !', kind: 'vente' } }]);
});

it('annulation, remboursement partiel puis total : le chiffre se corrige, jamais sous zéro, jamais deux fois', async () => {
  const t = await setup();
  t.open();
  const s = () => Math.floor(t.now() / 1000);
  const a = t.order(1, 'AWAITING_SHIPMENT', '30.00');
  t.order(2, 'DELIVERED', '20.00');
  await t.pass();
  expect(t.e.office.results.months['2026-12']).toEqual({ amount: 50, sales: 2, refunded: 0 });
  t.change(a, { status: 'CANCELLED', cancel_time: s() });
  t.state.cancellations.push({ cancel_id: '91', order_id: O + 1, cancel_status: 'CANCELLATION_REQUEST_COMPLETE', update_time: s(), refund_amount: { refund_total: '30.00', currency: 'EUR' } });
  t.state.returns.push(
    { return_id: '81', order_id: O + 2, return_status: 'RETURN_OR_REFUND_REQUEST_COMPLETE', update_time: s(), refund_amount: { refund_total: '5.00' } },
    { return_id: '82', order_id: O + 2, return_status: 'RETURN_OR_REFUND_REQUEST_PENDING', update_time: s(), refund_amount: { refund_total: '5.00' } },
    { return_id: '83', order_id: O + 9, return_status: 'RETURN_OR_REFUND_REQUEST_COMPLETE', update_time: s(), refund_amount: { refund_total: '99.00' } },
  );
  await t.pass();
  await t.pass();
  expect(t.of('revenue.refunded')).toMatchObject([{ payload: { amount: 30, whole: true } }, { payload: { amount: 5, whole: false }, proof: { value: 'TikTok Shop · retour 81' } }]);
  expect(t.e.office.results).toMatchObject({ sales: 1, months: { '2026-12': { amount: 15, sales: 2, refunded: 35 } } });
  expect(t.e.state.sensors!['tiktok-shop']!.returns).toBe(1);
  Object.assign(t.state.returns[1]!, { return_status: 'RETURN_OR_REFUND_REQUEST_COMPLETE', update_time: s(), refund_amount: { refund_total: '99.00' } });
  await t.pass();
  expect(t.e.office.results).toMatchObject({ sales: 0, months: { '2026-12': { amount: 0 } } });
  expect(t.e.office.goal!.progress).toBe(0);
});

it('Mac éteint puis rallumé : le relevé reprend, rien ne manque, rien ne compte deux fois', async () => {
  const t = await setup();
  t.order(1, 'AWAITING_SHIPMENT');
  await t.pass();
  t.e.shutdown();
  t.advance(8 * 3600000);
  for (let n = 2; n < 6; n++) t.order(n, 'AWAITING_SHIPMENT');
  t.advance(4 * 3600000);
  const again = t.start();
  await again.sense();
  expect(again.events().filter((x) => x.type === 'revenue.recorded')).toHaveLength(5);
  expect(again.office.results.sales).toBe(5);
});

it('vente de nuit : comptée tout de suite, fêtée quand l’équipe arrive ; annulée entre-temps, elle ne l’est pas', async () => {
  const t = await setup();
  const o = t.order(1, 'AWAITING_SHIPMENT');
  await t.pass();
  expect(t.e.office.results.sales).toBe(1);
  await t.pass();
  expect(t.of('milestone.reached')).toEqual([]);
  t.change(o, { status: 'CANCELLED', cancel_time: Math.floor(t.now() / 1000) });
  await t.pass();
  t.open();
  await t.pass();
  expect(t.of('milestone.reached')).toEqual([]);
  // La suivante devient la première.
  t.order(2, 'AWAITING_SHIPMENT', '31.00');
  await t.pass();
  await t.pass();
  expect(t.of('milestone.reached')).toMatchObject([{ payload: { milestoneId: 'premiere-vente', amount: 31 } }]);
});

it('paliers et objectif du mois : un temps fort à la fois, jamais répété', async () => {
  const t = await setup();
  t.open();
  for (let n = 10; n < 22; n++) t.order(n, 'AWAITING_SHIPMENT', '10.00');
  await t.pass();
  for (let i = 0; i < 6; i++) await t.pass(t.e, 13000);
  expect(t.of('milestone.reached').map((x) => (x.type === 'milestone.reached' ? x.payload.title : ''))).toEqual(['Première vente !', '10 ventes !', 'Objectif de décembre 2026 atteint !']);
  expect(t.e.office.goal!.progress).toBe(1);
  await t.pass();
  expect(t.of('milestone.reached')).toHaveLength(3);
});

it('droits absents : les ventes comptent quand même, et le manque est dit', async () => {
  const t = await setup();
  t.state.denied = new Set(['Return & Refund Basic', 'Customer Service']);
  t.order(1, 'AWAITING_SHIPMENT');
  await t.pass();
  const sensor = () => t.e.state.sensors!['tiktok-shop']!;
  expect(t.of('revenue.recorded')).toHaveLength(1);
  expect(sensor()).toMatchObject({ returns: null, messages: null, toShip: { count: 1 } });
  expect(sensor().notes).toHaveLength(2);
  const calls = t.seen.filter((x) => x.path.startsWith('/return_refund')).length;
  await t.pass();
  // Pas de demande vouée à l'échec toutes les cinq minutes, ni de jeton renouvelé pour rien.
  expect(t.seen.filter((x) => x.path.startsWith('/return_refund'))).toHaveLength(calls);
  expect(sensor().notes).toHaveLength(2);
  expect(t.state.refreshes).toBe(0);
});

it('panne, pause et autorisation expirée : dites, rattrapées, et le moteur ne s’arrête jamais', async () => {
  const t = await setup();
  t.order(1, 'AWAITING_SHIPMENT');
  t.state.next = () => Response.json({ code: 36009003, message: 'panne' }, { status: 500 });
  await t.pass();
  const sensor = () => t.e.state.sensors!['tiktok-shop']!;
  expect(sensor().failed?.cause).toMatch(/TikTok Shop refuse/);
  expect(t.e.office.paused).toBeNull();
  t.e.command({ type: 'pause' });
  const calls = t.seen.length;
  await t.pass();
  expect(t.seen).toHaveLength(calls);
  expect(() => t.e.command({ type: 'sense', service: 'tiktok-shop' })).toThrow();
  t.e.command({ type: 'resume' });
  await t.pass();
  expect(sensor().failed).toBeUndefined();
  expect(t.of('revenue.recorded')).toHaveLength(1);
  // L'autorisation est retirée chez TikTok : les ventes ne sont plus suivies, et le journal le dit.
  t.state.access = 'autre';
  t.state.refresh = 'autre';
  t.order(2, 'AWAITING_SHIPMENT');
  await t.pass();
  expect(t.of('service.disconnected')).toMatchObject([{ payload: { reason: expect.stringMatching(/expirée/) } }]);
  expect(t.e['results']()).toMatchObject({ services: [{ etat: expect.stringMatching(/à reconnecter/) }] });
  await t.connect();
  await t.pass();
  expect(t.of('revenue.recorded')).toHaveLength(2);
});

it('arrêt d’urgence ou débranchement pendant un relevé : rien n’est écrit ; une autre boutique repart de zéro', async () => {
  const t = await setup();
  t.order(1, 'AWAITING_SHIPMENT');
  t.advance(SENSE_MS);
  const p = t.e.sense();
  t.e.command({ type: 'stop' });
  await p;
  expect(t.of('revenue.recorded')).toEqual([]);
  t.e.command({ type: 'resume' });
  t.advance(SENSE_MS);
  const q = t.e.sense();
  t.e.command({ type: 'disconnect', service: 'tiktok-shop' });
  await q;
  expect(t.of('revenue.recorded')).toEqual([]);
  t.state.shops = [{ id: '7009', name: 'Lanternes de Leïla', region: 'FR', cipher: 'CHIFFRE' }];
  await t.connect();
  expect(t.e.state.sensors!['tiktok-shop']).toMatchObject({ resource: 'boutique-7009', from: t.now(), cursor: {} });
});

it('le capteur et un employé en même temps : le jeton n’est renouvelé qu’une fois, la connexion survit', async () => {
  const t = await setup();
  const { access } = t.state;
  t.state.access = 'expire-cote-tiktok';
  // La réponse du capteur arrive après que l'employé a déjà renouvelé le jeton.
  let release = () => {};
  const held = new Promise<void>((r) => (release = r));
  const target = { id: 'tiktok-shop', name: 'TikTok Shop', url: 'https://partner.tiktokshop.com/', auth: 'app' as const };
  t.advance(SENSE_MS);
  t.hold(held);
  const reading = t.e.sense();
  await t.hub.call('capteurs', target, 'entrepots_lire', {});
  release();
  await reading;
  expect(t.state.access).not.toBe(access);
  expect(t.state.refreshes).toBe(1);
  expect(t.e.state.connections!['tiktok-shop']!.state).toBe('connecte');
  expect(t.e.state.sensors!['tiktok-shop']!.at).toBe(t.now());
});

it('plus de 2 000 commandes d’un coup : le relevé continue page après page sans attendre', async () => {
  const t = await setup();
  for (let n = 0; n < 2300; n++) {
    t.advance(1000);
    t.order(10000 + n, 'AWAITING_SHIPMENT', '1.00');
  }
  await t.e.sense();
  expect(t.e.office.results.sales).toBe(2000);
  await t.e.sense();
  expect(t.e.office.results.sales).toBe(2300);
});

it('le chiffre de la structure suit la date du paiement, remboursements déduits ; un agent n’en écrit jamais', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'bureau-capteurs-')) + '/';
  const demo = new DemoEngine();
  demo.start({ mode: 'complete', extras: false });
  clean.push(() => demo.stop());
  const companies = new Companies({ dir, demo, provider: { run: async () => ({}), check: async () => null }, archives: false });
  clean.push(() => rmSync(dir, { recursive: true, force: true }), () => companies.shutdown());
  const s = companies.registry.addStructure({ id: 'str_leila', name: 'Micro', holder: 'Leïla', activity: 'vente' });
  const e = companies.adopt(new Engine(':memory:', { ...shop, structureId: s.id }, { run: async () => ({}), check: async () => null }));
  const proof = (value: string) => ({ kind: 'id' as const, value, label: 'Relevé' });
  e.change(() => {
    // 31 décembre à 23 h 30 UTC, c'est déjà 2027 à Paris.
    e.write('revenue.recorded', { amount: 40, label: 'Lanterne', order: 'x:1', soldAt: '2026-12-31T23:30:00.000Z' }, undefined, undefined, proof('1'));
    e.write('revenue.recorded', { amount: 25, label: 'Lanterne', order: 'x:2', soldAt: '2026-12-31T12:00:00.000Z' }, undefined, undefined, proof('2'));
    e.write('revenue.refunded', { amount: 10, label: 'Retour', order: 'x:1', refundedAt: '2027-02-03T12:00:00.000Z', whole: false }, undefined, undefined, proof('3'));
  });
  expect(companies.figures(s.id, '2026-12-31').revenue).toBe(25);
  expect(companies.figures(s.id, '2027-02-04')).toMatchObject({ revenue: 30, byMonth: { '2027-01': 40, '2027-02': -10 } });
  const event = e.events().find((x) => x.type === 'revenue.refunded')!;
  expect(() => parseEvent({ ...event, proof: null })).toThrow();
  expect(() => parseEvent({ ...event, agentId: 'agt_nora' })).toThrow();
});

it('fiche du titulaire : au coffre, jamais relue ; l’inscription n’est proposée que si TikTok est ouvert et la boutique absente', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'bureau-fiche-')) + '/';
  const vault = new Vault(dir + 'coffre.sqlite', () => Buffer.alloc(32, 9));
  const companies = new Companies({ dir, demo: new DemoEngine(), provider: { run: async () => ({}), check: async () => null }, archives: false, vault, browsers: true });
  clean.push(() => rmSync(dir, { recursive: true, force: true }), () => companies.shutdown());
  const s = companies.registry.addStructure({ id: 'str_fiche', name: 'Micro', holder: 'Leïla', activity: 'vente' });
  const e = companies.create({ ...shop, id: 'fiche', structureId: s.id });
  const app = await buildApp(companies, { logLevel: 'silent' });
  clean.push(() => app.close());
  const headers = { host: '127.0.0.1:8787', origin: 'http://127.0.0.1:8787' };
  const post = (payload: object, h = headers) => app.inject({ method: 'POST', url: '/api/titulaire?company=fiche', payload, headers: h });
  expect((await post({ email: 'leila@exemple.fr', prenom: 'Leïla' })).json().remplis.sort()).toEqual(['email', 'prenom']);
  expect((await post({ mot_de_passe: 'x' })).statusCode).toBe(400);
  expect((await post({ email: 'pirate@exemple.fr' }, { ...headers, origin: 'https://pirate.fr' })).statusCode).toBe(403);
  const got = await app.inject({ method: 'GET', url: '/api/titulaire?company=fiche', headers });
  expect(got.body).not.toContain('leila@exemple.fr');
  expect(e.holder!.get('email')).toBe('leila@exemple.fr');
  expect(e.secrets!.mask('Leïla, leila@exemple.fr')).toBe('Leïla, •••');
  expect((await post({ email: '' })).json().remplis).toEqual(['prenom']);
  // Aucun fichier n'est accepté hors d'une prise en main.
  const file = await app.inject({ method: 'POST', url: '/api/navigateur/fichier?company=fiche&name=a.pdf', payload: Buffer.from('%PDF'), headers: { ...headers, 'content-type': 'application/pdf' } });
  expect(file.statusCode).toBe(409);
  expect(e['signup']()).toBeUndefined();
  for (const domain of ['tiktok.com', 'tiktokshop.com']) e.command({ type: 'site', domain, mode: 'auto', risk: true });
  expect(e['signup']()).toMatch(/account\/register.*Partner Center|partner\.tiktokshop\.com/s);
  e.attachService({ id: 'tiktok-shop', name: 'TikTok Shop', url: '', auth: 'app' }, []);
  expect(e['signup']()).toBeUndefined();
});
