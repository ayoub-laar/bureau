import { createHmac } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { hasSecret, rosterOf, type Company } from '@bureau/shared';
import { buildApp } from '../app.ts';
import { Companies } from '../companies.ts';
import { DemoEngine } from '../demo.ts';
import { Engine } from '../engine.ts';
import { NeedsReconnection, ServiceHub, toolsFrom, UncertainError, type ServiceTarget } from '../connectors/services.ts';
import { ToolError } from '../connectors/local-mcp.ts';
import { sign, TikTokShop } from '../connectors/tiktok-shop.ts';
import { Photos } from '../photos.ts';
import { Vault } from '../vault.ts';
import { APP, fake, P } from './fake-shop.ts';

const T: ServiceTarget = { id: 'tiktok-shop', name: 'TikTok Shop', url: 'https://partner.tiktokshop.com/', auth: 'app' };
const JPG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);

const clean: (() => unknown)[] = [];
afterEach(async () => {
  for (const c of clean.splice(0).reverse()) await c();
});
async function setup(connect = true) {
  const dir = mkdtempSync(join(tmpdir(), 'bureau-tiktok-'));
  const vault = new Vault(join(dir, 'coffre.sqlite'), () => Buffer.alloc(32, 9));
  clean.push(() => rmSync(dir, { recursive: true, force: true }), () => vault.close());
  const api = fake();
  const photos = new Photos(join(dir, 'photos'));
  const hub = new ServiceHub(vault, { 'tiktok-shop': new TikTokShop(photos, { fetch: api.f, now: api.now }) });
  const call = (name: string, args: Record<string, unknown> = {}) => hub.call('cmp', T, name, args);
  if (connect) {
    const { authorize } = await hub.connect('cmp', T, { redirect: '', fields: APP });
    await hub.finish(new URL(authorize!).searchParams.get('state')!, 'code-ok');
  }
  return { ...api, vault, photos, hub, call };
}
const draft = {
  titre: 'Lanterne dorée', description: '<p>Lanterne en métal ajouré.</p>', categorie: 'c600001', images: ['tos-abc/lanterne'], entrepot: P, poids_kg: 0.4,
  colis_cm: { longueur: 20, largeur: 20, hauteur: 30 }, variantes: [{ prix: 24.9, stock: 12 }], attributs: [{ attribut: 'a100157', valeurs: ['v1000328', 'Fer forgé'] }],
};

it('se connecte à une seule boutique : page d’autorisation, état à usage unique, secrets au coffre', async () => {
  const { hub, vault } = await setup(false);
  await expect(hub.connect('cmp', T, { redirect: '', fields: { ...APP, service_id: 'https://pirate.fr' } })).rejects.toThrow();
  const { authorize } = await hub.connect('cmp', T, { redirect: '', fields: APP });
  const url = new URL(authorize!);
  expect(url.origin + url.pathname).toBe('https://services.tiktokshop.com/open/authorize');
  expect(authorize).not.toContain(APP.app_secret);
  await expect(hub.finish('autre', 'code-ok')).rejects.toThrow();
  const done = await hub.finish(url.searchParams.get('state')!, 'code-ok');
  expect(done.resource).toBe('Lanternes de Leïla');
  await expect(hub.finish(url.searchParams.get('state')!, 'code-ok')).rejects.toThrow();
  expect(vault.list('company:cmp').map((s) => s.name).sort()).toEqual(['app', 'boutique', 'jetons']);
  await hub.disconnect('cmp', 'tiktok-shop');
  expect(vault.list('company:cmp')).toEqual([]);
});

it('refuse une autorisation qui donne plusieurs boutiques sans pouvoir choisir', async () => {
  const { hub, state } = await setup(false);
  state.shops.push({ id: '7002', name: 'Autre', region: 'FR', cipher: 'B' });
  const { authorize } = await hub.connect('cmp', T, { redirect: '', fields: APP });
  await expect(hub.finish(new URL(authorize!).searchParams.get('state')!, 'code-ok')).rejects.toThrow(/ambiguë/);
});

it('ne propose que des outils utiles : la lecture passe seule, chaque écriture attend, rien ne supprime ni ne rembourse', async () => {
  const { hub } = await setup();
  const tools = toolsFrom(await hub.tools('cmp', T));
  expect(tools.filter((t) => t.level === 'auto').map((t) => t.name).sort()).toEqual(['categorie_proposer', 'categorie_regles', 'commandes_resume', 'entrepots_lire', 'photos_lister', 'produit_lire', 'produits_chercher']);
  expect(tools.filter((t) => t.level === 'validation').map((t) => t.name).sort()).toEqual(['photo_envoyer', 'prix_modifier', 'produit_creer_brouillon', 'produit_modifier', 'produit_publier', 'produit_retirer', 'stock_modifier']);
  expect(JSON.stringify(tools)).not.toMatch(/cipher|rembours|supprim/i);
});

it('résume les commandes sans aucune donnée d’acheteur, et ne compte que les ventes payées', async () => {
  const { call } = await setup();
  const text = await call('commandes_resume', { jours: 7 });
  expect(JSON.parse(text)).toEqual({ jours: 7, commandes: 3, par_etat: { AWAITING_SHIPMENT: 1, CANCELLED: 1, UNPAID: 1 }, total_paye_eur: '29.90', ventes_par_produit: { 'Lanterne dorée · Grande': 1 } });
  for (const secret of ['Jeanne', 'Lilas', 'exemple.fr', 'Sonner']) expect(text).not.toContain(secret);
  expect(await call('entrepots_lire')).not.toContain('Lilas');
});

it('prépare puis publie un produit : photo, brouillon, mise en ligne, avec les bons corps signés', async () => {
  const { call, seen, photos } = await setup();
  const file = photos.add('cmp', '../../Lanterne Dorée.PNG', JPG);
  expect(file).toBe('lanterne-doree.jpg');
  expect(await call('photos_lister')).toBe('lanterne-doree.jpg');
  await expect(call('photo_envoyer', { fichier: '../coffre.sqlite' })).rejects.toThrow(/introuvable/);
  expect(await call('photo_envoyer', { fichier: file })).toContain('tos-abc/lanterne');
  expect((seen.at(-1)!.form!.get('data') as Blob).size).toBe(JPG.length);
  const cat = JSON.parse(await call('categorie_proposer', { titre: 'Lanterne dorée' }));
  expect(cat.categorie).toBe('c600001');
  // Les références courtes ne ressemblent pas à un code : le filet des secrets les laisse passer.
  expect(hasSecret(draft)).toBe(false);
  expect(JSON.parse(await call('produit_creer_brouillon', draft)).produit).toBe(P);
  expect(JSON.parse(seen.at(-1)!.body)).toMatchObject({
    save_mode: 'AS_DRAFT', category_id: '600001', main_images: [{ uri: 'tos-abc/lanterne' }],
    product_attributes: [{ id: '100157', values: [{ id: '1000328' }, { name: 'Fer forgé' }] }],
    skus: [{ price: { amount: '24.90', currency: 'EUR' }, inventory: [{ warehouse_id: P, quantity: 12 }] }],
  });
  await call('produit_modifier', { produit: P, titre: 'Lanterne dorée ajourée' });
  expect(JSON.parse(seen.at(-1)!.body).save_mode).toBe('AS_DRAFT');
  await call('produit_publier', { produit: P });
  expect(JSON.parse(seen.at(-1)!.body).save_mode).toBe('LISTING');
  await expect(call('produit_creer_brouillon', { ...draft, shop_cipher: 'AUTRE', variantes: [{ prix: -1, stock: 1 }] })).rejects.toThrow(/Paramètres refusés/);
  await expect(call('produit_modifier', { produit: '../orders/1' })).rejects.toThrow(/Paramètres refusés/);
});

it('renouvelle le jeton avant son terme, une seule fois pour des appels simultanés', async () => {
  const { call, advance, state } = await setup();
  advance(7 * 86400000 - 60000);
  await Promise.all([call('entrepots_lire'), call('entrepots_lire'), call('commandes_resume', { jours: 1 })]);
  expect(state.refreshes).toBe(1);
  // Jeton révoqué côté TikTok : un essai de renouvellement, puis Ayoub doit reconnecter.
  state.access = 'inconnu';
  state.refresh = 'inconnu';
  await expect(call('entrepots_lire')).rejects.toBeInstanceOf(NeedsReconnection);
});

it('distingue un refus certain, un refus caché dans un succès et une issue inconnue', async () => {
  const { call, state } = await setup();
  state.next = () => Response.json({ code: 12019059, message: 'seller sku is invalid' });
  await expect(call('prix_modifier', { produit: P, variante: P, prix: 20 })).rejects.toThrow(/seller sku is invalid/);
  state.next = () => Response.json({ code: 0, data: { errors: [{ code: 1, message: 'product frozen' }] } });
  await expect(call('produit_retirer', { produit: P })).rejects.toBeInstanceOf(ToolError);
  state.next = () => Promise.reject(new TypeError('coupure'));
  await expect(call('stock_modifier', { produit: P, variante: P, entrepot: P, quantite: 3 })).rejects.toBeInstanceOf(UncertainError);
  state.next = () => Response.json({ code: 12001000, message: 'internal' }, { status: 500 });
  await expect(call('produit_publier', { produit: P })).rejects.toBeInstanceOf(UncertainError);
  state.next = () => Promise.reject(new TypeError('coupure'));
  await expect(call('entrepots_lire')).rejects.toBeInstanceOf(ToolError);
});

it('suit la recette de signature de TikTok', () => {
  const s = sign('SEC', '/a/b', { b: '2', a: '1', sign: 'x', access_token: 'y' }, '{"c":3}');
  expect(s).toBe(createHmac('sha256', 'SEC').update('SEC/a/ba1b2{"c":3}SEC').digest('hex'));
});

const shop: Company = { id: 'tiktok-moteur', name: 'Lanternes & Co', team: 'shop-ecom', demo: false, kind: 'reelle', structureId: 'str_demo', claudeOnly: true, extras: false };
it('dans le moteur : une publication attend Ayoub, part une seule fois, et les secrets n’entrent jamais au journal', async () => {
  const { hub, seen, vault } = await setup(false);
  const lila = rosterOf(shop).find((m) => m.name === 'Lila')!.id;
  const e = new Engine(':memory:', shop, { run: async () => ({}), check: async () => null });
  clean.push(() => e.shutdown());
  e.services = hub;
  const { authorize } = await e.connectService({ service: 'tiktok-shop', fields: APP }, 'http://127.0.0.1:8787/api/connexions/retour');
  const done = await hub.finish(new URL(authorize!).searchParams.get('state')!, 'code-ok');
  e.attachService(done.target, done.tools, undefined, done.resource);
  expect(e.catalog().find((c) => c.id === 'tiktok-shop')).toMatchObject({ state: 'connecte', resource: 'Lanternes de Leïla' });
  e.command({ type: 'tool', service: 'tiktok-shop', tool: '*', approve: true });
  e['active'] = new AbortController();
  const tools = e['serviceTools']({ agent: lila, turn: 'work', instruction: '', effort: 'medium' } as never, () => true);
  expect(tools).toHaveLength(14);
  const before = seen.length;
  expect(await tools.find((t) => t.name.endsWith('produit_creer_brouillon'))!.run(draft)).toMatch(/^Demande envoyée/);
  expect(seen).toHaveLength(before);
  e['active'] = undefined;
  const r = e.events().find((x) => x.type === 'approval.requested' && x.payload.call)!;
  e.command({ type: 'reply', requestId: r.type === 'approval.requested' ? r.payload.requestId : '', text: 'accepte' });
  await e.tick();
  expect(seen.filter((x) => x.path === '/product/202309/products')).toHaveLength(1);
  expect(e.events().at(-1)).toMatchObject({ type: 'action.done', payload: { detail: expect.stringContaining(P) } });
  const all = JSON.stringify([e.events(), e.state]);
  for (const s of [APP.app_secret, 'acces-1', 'renouvellement-1', 'CHIFFRE']) expect(all).not.toContain(s);
  expect(vault.get('company:tiktok-moteur', 'tiktok-shop', 'jetons')).toContain('acces-1');
});

it('dépôt de photos : seule l’app dépose, seules de vraies images passent', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'bureau-photos-')) + '/';
  const demo = new DemoEngine();
  const companies = new Companies({ dir, demo, provider: { run: async () => ({}), check: async () => null }, archives: false });
  clean.push(() => rmSync(dir, { recursive: true, force: true }), () => companies.shutdown());
  companies.adopt(new Engine(':memory:', shop, { run: async () => ({}), check: async () => null }));
  const app = await buildApp(companies, { logLevel: 'silent' });
  clean.push(() => app.close());
  const post = (payload: Uint8Array, headers: Record<string, string>) =>
    app.inject({ method: 'POST', url: '/api/photos?company=tiktok-moteur&name=Lanterne.jpg', payload: Buffer.from(payload), headers: { host: '127.0.0.1:8787', ...headers } });
  const mine = { origin: 'http://127.0.0.1:8787', 'content-type': 'image/jpeg' };
  expect((await post(JPG, mine)).json()).toEqual({ photo: 'lanterne.jpg' });
  expect((await post(Buffer.from('<script>'), mine)).statusCode).toBe(400);
  expect((await post(JPG, { ...mine, origin: 'https://pirate.fr' })).statusCode).toBe(403);
  expect((await post(JPG, { 'content-type': 'image/jpeg' })).statusCode).toBe(415);
  expect(companies.photos.list('tiktok-moteur')).toEqual(['lanterne.jpg']);
});
