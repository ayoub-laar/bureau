import { createHmac } from 'node:crypto';
import { z } from 'zod';
import { ToolError, type UpstreamTool } from './local-mcp.ts';
import { MissingRight, NeedsReconnection, UncertainError, type ApiAdapter, type Reading, type Slot } from './adapter.ts';
import type { Photos } from '../photos.ts';

/**
 * TikTok Shop par son API officielle (Partner API), pour la seule boutique qui a créé l'app. Voie
 * autorisée par TikTok, au contraire d'un navigateur automatisé ou d'une bibliothèque non officielle.
 *
 * Écrit d'après la documentation du Partner Center lue le 22 décembre 2026. Pas encore essayé sur
 * une vraie boutique : il faut l'app de la vendeuse. Les données des acheteurs (nom, adresse, e-mail,
 * message) restent ici : aucun outil ne les rend.
 */
const API = 'https://open-api.tiktokglobalshop.com';
const AUTH = 'https://auth.tiktok-shops.com';
const AUTHORIZE = 'https://services.tiktokshop.com/open/authorize';
/** Arbre des catégories en Europe, selon la fiche « Partial Edit Product » (202509). */
const TREE = 'v2';

/** Signature d'un appel : secret + chemin + paramètres triés + corps exact + secret, en HMAC-SHA256. */
export function sign(secret: string, path: string, query: Record<string, string>, body = '') {
  const params = Object.keys(query)
    .filter((k) => k !== 'sign' && k !== 'access_token')
    .sort()
    .map((k) => k + query[k])
    .join('');
  return createHmac('sha256', secret).update(secret + path + params + body + secret).digest('hex');
}

const Fields = z.object({
  app_key: z.string().trim().regex(/^\w{6,40}$/),
  app_secret: z.string().trim().min(16).max(200),
  service_id: z.string().trim().regex(/^\d{6,30}$/),
});
type Tokens = { access: string; accessUntil: number; refresh: string };
type Shop = { id: string; name: string; cipher: string };

/**
 * Les catégories, attributs et valeurs portent une lettre (« c600001 ») : un nombre court tout
 * seul ressemble à un code de connexion et serait bloqué par le filet des secrets.
 */
const ref = (letter: string) => z.string().regex(new RegExp(`^${letter}\\d{1,25}$`));
const raw = (id: string) => id.slice(1);
const id = z.string().regex(/^\d{9,25}$/);
const price = z.number().min(0.01).max(7600);
const stock = z.number().int().min(1).max(99999);
const title = z.string().trim().min(1).max(255);
const html = z.string().trim().min(1).max(10000);
const uris = z.array(z.string().min(3).max(300)).min(1).max(9);
const attributes = z
  .array(z.object({ attribut: ref('a'), valeurs: z.array(z.union([ref('v'), z.string().trim().min(1).max(200)])).min(1).max(20) }))
  .max(60);
const variant = z.object({
  prix: price,
  stock,
  reference: z.string().trim().min(6).max(70).optional(),
  options: z.array(z.object({ nom: z.string().trim().min(1).max(20), valeur: z.string().trim().min(1).max(50) })).max(3).optional(),
});

const S = {
  produits_chercher: z.object({
    statut: z.enum(['ALL', 'DRAFT', 'PENDING', 'FAILED', 'ACTIVATE', 'SELLER_DEACTIVATED', 'PLATFORM_DEACTIVATED']).optional(),
    mot: z.string().trim().min(1).max(100).optional(),
    page: z.string().max(500).optional(),
  }),
  produit_lire: z.object({ produit: id }),
  categorie_proposer: z.object({ titre: title, description: html.optional() }),
  categorie_regles: z.object({ categorie: ref('c') }),
  entrepots_lire: z.object({}),
  photos_lister: z.object({}),
  commandes_resume: z.object({ jours: z.number().int().min(1).max(30) }),
  photo_envoyer: z.object({ fichier: z.string().min(1).max(120) }),
  produit_creer_brouillon: z.object({
    titre: title,
    description: html,
    categorie: ref('c'),
    images: uris,
    entrepot: id,
    variantes: z.array(variant).min(1).max(50),
    poids_kg: z.number().min(0.001).max(100),
    colis_cm: z.object({ longueur: z.number().int().min(1).max(300), largeur: z.number().int().min(1).max(300), hauteur: z.number().int().min(1).max(300) }),
    attributs: attributes.optional(),
  }),
  produit_modifier: z.object({ produit: id, titre: title.optional(), description: html.optional(), images: uris.optional(), attributs: attributes.optional() }),
  produit_publier: z.object({ produit: id }),
  prix_modifier: z.object({ produit: id, variante: id, prix: price }),
  stock_modifier: z.object({ produit: id, variante: id, entrepot: id, quantite: stock }),
  produit_retirer: z.object({ produit: id }),
};
type Name = keyof typeof S;
const READS = new Set<Name>(['produits_chercher', 'produit_lire', 'categorie_proposer', 'categorie_regles', 'entrepots_lire', 'photos_lister', 'commandes_resume']);
const ABOUT: Record<Name, string> = {
  produits_chercher: 'Lister les produits de la boutique, avec leur état. `page` reprend la suite indiquée.',
  produit_lire: 'Lire la fiche d’un produit : textes, variantes, prix, stock, et motifs de refus de TikTok.',
  categorie_proposer: 'Trouver la catégorie TikTok d’un produit à partir de son titre.',
  categorie_regles: 'Ce que TikTok exige pour une catégorie : attributs, certificats, colis. À lire avant de créer un produit.',
  entrepots_lire: 'Lister les entrepôts d’expédition de la boutique.',
  photos_lister: 'Lister les photos de produits déposées par l’actionnaire.',
  commandes_resume: 'Résumer les commandes des derniers jours : nombre par état, montants et produits vendus. Aucune donnée d’acheteur.',
  photo_envoyer: 'Envoyer une photo déposée vers TikTok Shop. Rend l’identifiant à mettre dans les images du produit.',
  produit_creer_brouillon: 'Créer un produit en brouillon, invisible des clients. Prix en euros, tels qu’affichés. Lis d’abord les règles de la catégorie.',
  produit_modifier: 'Modifier les textes, images ou attributs d’un produit, en brouillon. Rien ne change pour les clients avant produit_publier.',
  produit_publier: 'Mettre en ligne le brouillon d’un produit. TikTok le vérifie avant de l’afficher.',
  prix_modifier: 'Changer le prix en euros d’une variante en ligne. Effet immédiat pour les clients.',
  stock_modifier: 'Changer le stock d’une variante. Effet immédiat pour les clients.',
  produit_retirer: 'Retirer un produit de la vente. Il reste dans la boutique et peut être remis en ligne.',
};

type Json = Record<string, unknown>;
const obj = (v: unknown) => (v && typeof v === 'object' ? (v as Json) : {});
const list = (v: unknown) => (Array.isArray(v) ? (v as Json[]) : []);
const eur = (n: number) => n.toFixed(2);

/** États d'une commande vendue : l'acheteur a payé et ne peut plus annuler seul (fin de « ON_HOLD »). */
const SOLD = ['AWAITING_SHIPMENT', 'PARTIALLY_SHIPPING', 'AWAITING_COLLECTION', 'IN_TRANSIT', 'DELIVERED', 'COMPLETED'];
/** Échantillons offerts aux créateurs et remplacements ne sont pas des ventes. */
const gift = (o: Json) => !!(o.is_sample_order || o.is_replacement_order || o.is_exchange_order);
/** Payée à la livraison : rien n'est encaissé avant la remise du colis. */
const isSale = (o: Json) => SOLD.includes(String(o.status)) && !gift(o) && (!o.is_cod || ['DELIVERED', 'COMPLETED'].includes(String(o.status)));
/** TikTok a accepté le remboursement, ou l'a déjà versé. */
const REFUNDED = ['RETURN_OR_REFUND_REQUEST_SUCCESS', 'RETURN_OR_REFUND_REQUEST_COMPLETE', 'REPLACEMENT_REQUEST_REFUND_SUCCESS', 'EXCHANGE_REQUEST_REFUND_SUCCESS'];
const TO_ANSWER = ['RETURN_OR_REFUND_REQUEST_PENDING', 'REPLACEMENT_REQUEST_PENDING', 'EXCHANGE_REQUEST_PENDING'];
/** TikTok met à jour ses commandes avec un peu de retard : chaque relevé en reprend un quart d'heure. */
const OVERLAP = 15 * 60000;
const sec = (ms: number) => Math.floor(ms / 1000);
const ms = (s: unknown) => (Number(s) || 0) * 1000;

export class TikTokShop implements ApiAdapter {
  private photos: Photos;
  private fetch: typeof fetch;
  private now: () => number;
  /** Un seul rafraîchissement à la fois par boutique : le jeton de renouvellement change à chaque usage. */
  private refreshing = new Map<string, Promise<Tokens>>();
  /** Droits absents de l'app : redemandés une fois par heure, pas à chaque relevé. */
  private denied = new Map<string, number>();

  constructor(photos: Photos, opts: { fetch?: typeof fetch; now?: () => number } = {}) {
    this.photos = photos;
    this.fetch = opts.fetch ?? fetch;
    this.now = opts.now ?? Date.now;
  }

  tools(): UpstreamTool[] {
    return (Object.keys(S) as Name[]).map((name) => ({
      name,
      description: ABOUT[name],
      inputSchema: z.toJSONSchema(S[name], { target: 'draft-7' }),
      annotations: { readOnlyHint: READS.has(name) },
    }));
  }

  // --- Connexion -----------------------------------------------------------------------------
  authorize(slot: Slot, fields: Record<string, string>, state: string) {
    const f = Fields.parse(fields);
    slot.put('app', JSON.stringify(f));
    return `${AUTHORIZE}?service_id=${f.service_id}&state=${encodeURIComponent(state)}`;
  }
  async finish(slot: Slot, code: string) {
    await this.token(slot, 'get', { auth_code: code, grant_type: 'authorized_code' });
    const shops = list((await this.request(slot, 'GET', '/authorization/202309/shops', { shop: false })).shops);
    const france = shops.filter((s) => s.region === 'FR');
    // Une seule boutique par connexion : aucun outil ne permet ensuite d'en changer.
    const shop = shops.length === 1 ? shops[0] : france.length === 1 ? france[0] : undefined;
    if (!shop?.cipher) throw new Error('Boutique introuvable ou ambiguë');
    for (const key of this.denied.keys()) if (key.startsWith(slot.id + '|')) this.denied.delete(key);
    slot.put('boutique', JSON.stringify({ id: String(shop.id), name: String(shop.name), cipher: String(shop.cipher) } satisfies Shop));
    return { resource: String(shop.name).slice(0, 80), resourceId: 'boutique-' + shop.id };
  }
  private read<T>(slot: Slot, name: string): T {
    const v = slot.get(name);
    if (!v) throw new NeedsReconnection('Connexion incomplète');
    return JSON.parse(v) as T;
  }
  private async token(slot: Slot, step: 'get' | 'refresh', extra: Record<string, string>): Promise<Tokens> {
    const app = this.read<z.infer<typeof Fields>>(slot, 'app');
    const q = new URLSearchParams({ app_key: app.app_key, app_secret: app.app_secret, ...extra });
    // L'adresse porte le secret de l'app : une redirection n'est jamais suivie, et l'erreur ne la cite pas.
    const res = await this.fetch(`${AUTH}/api/v2/token/${step}?${q}`, { redirect: 'manual', signal: AbortSignal.timeout(20000) }).catch(() => null);
    const body = obj(await res?.json().catch(() => null));
    const d = obj(body.data);
    if (!res?.ok || body.code !== 0 || typeof d.access_token !== 'string' || typeof d.refresh_token !== 'string') {
      // Panne passagère : la connexion reste bonne. Refus de TikTok : il faut reconnecter.
      if (!res || res.status >= 500) throw new ToolError('TikTok Shop injoignable : l’appel n’est pas parti.');
      throw new NeedsReconnection('Autorisation refusée par TikTok');
    }
    const tokens: Tokens = { access: d.access_token, accessUntil: Number(d.access_token_expire_in) * 1000, refresh: d.refresh_token };
    slot.put('jetons', JSON.stringify(tokens));
    return tokens;
  }
  private refresh(slot: Slot, tokens: Tokens) {
    // Le capteur et un employé appellent en même temps : si l'autre vient de renouveler, son jeton suffit.
    const current = this.read<Tokens>(slot, 'jetons');
    if (current.access !== tokens.access) return Promise.resolve(current);
    let p = this.refreshing.get(slot.id);
    if (!p) {
      p = this.token(slot, 'refresh', { refresh_token: tokens.refresh, grant_type: 'refresh_token' }).finally(() => this.refreshing.delete(slot.id));
      this.refreshing.set(slot.id, p);
    }
    return p;
  }

  // --- Appel signé ---------------------------------------------------------------------------
  private async request(
    slot: Slot,
    method: 'GET' | 'POST',
    path: string,
    o: { query?: Record<string, string>; body?: Json; form?: FormData; shop?: boolean; write?: boolean; signal?: AbortSignal } = {},
    retried = false,
  ): Promise<Json> {
    const app = this.read<z.infer<typeof Fields>>(slot, 'app');
    let tokens = this.read<Tokens>(slot, 'jetons');
    if (tokens.accessUntil - this.now() < 10 * 60000) tokens = await this.refresh(slot, tokens);
    const query: Record<string, string> = { ...o.query, app_key: app.app_key, timestamp: String(Math.floor(this.now() / 1000)) };
    if (o.shop !== false) query.shop_cipher = this.read<Shop>(slot, 'boutique').cipher;
    const body = o.body ? JSON.stringify(o.body) : '';
    query.sign = sign(app.app_secret, path, query, body);
    const timeout = AbortSignal.timeout(o.form ? 60000 : 30000);
    let res: Response;
    let data: Json;
    try {
      res = await this.fetch(`${API}${path}?${new URLSearchParams(query)}`, {
        method,
        redirect: 'manual',
        headers: { 'x-tts-access-token': tokens.access, ...(o.form ? {} : { 'content-type': 'application/json' }) },
        body: o.form ?? (body || undefined),
        signal: o.signal ? AbortSignal.any([o.signal, timeout]) : timeout,
      });
      data = obj(await res.json());
    } catch {
      if (o.write) throw new UncertainError('Réponse jamais reçue');
      throw new ToolError('TikTok Shop ne répond pas.');
    }
    const code = Number(data.code);
    if (res.ok && code === 0) {
      const d = obj(data.data);
      // Un succès global peut cacher un refus produit par produit.
      const errors = list(d.errors);
      if (errors.length) throw new ToolError('TikTok Shop refuse : ' + errors.map((e) => String(e.message)).join(' ; ').slice(0, 160));
      return d;
    }
    // Code relevé chez des développeurs (« you should apply auth pkg for this API »), absent de la spec.
    if (code === 105005) throw new MissingRight('Droit manquant dans l’app TikTok : ajoute-le au Partner Center, puis reconnecte la boutique.');
    // Jeton refusé avant exécution : un seul renouvellement, puis on redemande à Ayoub.
    if (res.status === 401 || (code >= 105000 && code < 106000)) {
      if (retried) throw new NeedsReconnection('Autorisation expirée');
      await this.refresh(slot, tokens);
      return this.request(slot, method, path, o, true);
    }
    if (res.status === 429 || code === 36009002) throw new ToolError('TikTok Shop demande de ralentir. Réessaie plus tard.');
    if (res.status >= 500 && o.write) throw new UncertainError('Erreur interne de TikTok Shop');
    throw new ToolError(`TikTok Shop refuse (${Number.isFinite(code) ? code : res.status}) : ${String(data.message ?? 'sans motif').slice(0, 160)}`);
  }

  // --- Capteur -------------------------------------------------------------------------------
  /** Toutes les lignes modifiées depuis le curseur, de la plus ancienne à la plus récente. */
  private async changes(slot: Slot, path: string, key: string, size: number, since: number, signal?: AbortSignal) {
    const started = this.now();
    const rows: Json[] = [];
    let page = '';
    for (let i = 0; i < 20; i++) {
      const d = await this.request(slot, 'POST', path, {
        query: { page_size: String(size), sort_field: 'update_time', sort_order: 'ASC', ...(page ? { page_token: page } : {}) },
        body: { update_time_ge: sec(since - OVERLAP) },
        signal,
      });
      rows.push(...list(d[key]));
      page = String(d.next_page_token ?? '');
      if (!page) return { rows, until: started, more: false };
    }
    return { rows, until: Math.max(since, ms(rows.at(-1)?.update_time)), more: true };
  }
  /** Une partie du relevé qui demande un droit à part : son absence ne bloque pas les ventes. */
  private async partial<T>(slot: Slot, right: string, lost: string, notes: string[], run: () => Promise<T>): Promise<T | null> {
    const key = slot.id + '|' + right;
    const note = `Droit « ${right} » absent de l’app TikTok : ${lost}`;
    if ((this.denied.get(key) ?? 0) > this.now()) {
      notes.push(note);
      return null;
    }
    try {
      return await run();
    } catch (e) {
      // Les commandes viennent d'être lues avec le même jeton : un refus ici vise ce droit.
      if (e instanceof MissingRight || e instanceof NeedsReconnection) {
        this.denied.set(key, this.now() + 3600000);
        notes.push(note);
      } else notes.push(`${right} : relevé impossible pour le moment, nouvel essai au prochain passage.`);
      return null;
    }
  }
  async sense(slot: Slot, o: { from: number; cursor: Record<string, number> }, signal?: AbortSignal): Promise<Reading> {
    const at = (stream: string) => o.cursor[stream] ?? o.from;
    const cursor = { ...o.cursor };
    const notes: string[] = [];
    const orders = '/order/202309/orders/search';
    const changed = await this.changes(slot, orders, 'orders', 100, at('commandes'), signal);
    cursor.commandes = changed.until;
    let more = changed.more;
    const foreign = changed.rows.filter((x) => isSale(x) && obj(x.payment).currency && obj(x.payment).currency !== 'EUR');
    if (foreign.length) notes.push('Des commandes sont dans une autre monnaie que l’euro : elles ne sont pas comptées.');
    const sales = changed.rows
      .filter((x) => isSale(x) && !foreign.includes(x))
      .map((x) => {
        const items = new Map<string, number>();
        for (const l of list(x.line_items)) {
          const name = [l.product_name, l.sku_name].filter(Boolean).join(' · ');
          if (name) items.set(name, (items.get(name) ?? 0) + 1);
        }
        const label = [...items].map(([name, n]) => name + (n > 1 ? ` × ${n}` : '')).join(', ');
        return { order: String(x.id), amount: Number(obj(x.payment).total_amount) || 0, at: ms(x.paid_time) || ms(x.create_time), label: label || 'Vente' };
      });
    const refunds: Reading['refunds'] = changed.rows
      .filter((x) => x.status === 'CANCELLED')
      .map((x) => ({ id: 'annulation de la commande ' + x.id, order: String(x.id), at: ms(x.cancel_time) || ms(x.update_time), label: 'Commande annulée' }));

    const waiting = await this.request(slot, 'POST', orders, { query: { page_size: '100', sort_field: 'create_time', sort_order: 'ASC' }, body: { order_status: 'AWAITING_SHIPMENT' }, signal });
    const due = list(waiting.orders).map((x) => ms(x.shipping_due_time) || ms(x.rts_sla_time)).filter(Boolean);
    const toShip = { count: Number(waiting.total_count) || list(waiting.orders).length, due: due.length ? Math.min(...due) : null };

    const returns = await this.partial(slot, 'Return & Refund Basic', 'seules les commandes entièrement annulées sont déduites, pas les autres remboursements.', notes, async () => {
      const amount = (x: Json) => Number(obj(x.refund_amount).refund_total) || 0;
      const back = await this.changes(slot, '/return_refund/202610/returns/search', 'return_orders', 50, at('retours'), signal);
      const off = await this.changes(slot, '/return_refund/202602/cancellations/search', 'cancellations', 50, at('annulations'), signal);
      const open = await this.request(slot, 'POST', '/return_refund/202610/returns/search', { query: { page_size: '50' }, body: { return_status: TO_ANSWER }, signal });
      for (const x of back.rows)
        if (REFUNDED.includes(String(x.return_status)) && amount(x)) refunds.push({ id: 'retour ' + x.return_id, order: String(x.order_id), amount: amount(x), at: ms(x.update_time), label: 'Remboursement après retour ou réclamation' });
      for (const x of off.rows)
        if (['CANCELLATION_REQUEST_SUCCESS', 'CANCELLATION_REQUEST_COMPLETE'].includes(String(x.cancel_status)) && amount(x)) refunds.push({ id: 'annulation ' + x.cancel_id, order: String(x.order_id), amount: amount(x), at: ms(x.update_time), label: 'Annulation' });
      cursor.retours = back.until;
      cursor.annulations = off.until;
      more ||= back.more || off.more;
      return Number(open.total_count) || list(open.return_orders).length;
    });

    const messages = await this.partial(slot, 'Customer Service', 'les messages sans réponse ne sont pas suivis.', notes, async () => {
      // Seuls l'auteur et l'heure du dernier message sont regardés : ni son texte, ni le nom de l'acheteur.
      const open: number[] = [];
      let page = '';
      for (let i = 0; i < 5; i++) {
        const d = await this.request(slot, 'GET', '/customer_service/202309/conversations', { query: { page_size: '20', ...(page ? { page_token: page } : {}) }, signal });
        for (const c of list(d.conversations)) {
          const last = obj(c.latest_message);
          if (Number(c.unread_count) > 0 || (last.is_visible !== false && obj(last.sender).role === 'BUYER')) open.push(ms(last.create_time) || this.now());
        }
        page = String(d.next_page_token ?? '');
        if (!page) break;
      }
      return { count: open.length, since: open.length ? Math.min(...open) : null };
    });

    let earlier: boolean | undefined;
    if (o.cursor.commandes === undefined) {
      const before = await this.request(slot, 'POST', orders, { query: { page_size: '100', sort_field: 'create_time', sort_order: 'DESC' }, body: { create_time_lt: sec(o.from) }, signal });
      earlier = list(before.orders).some((x) => isSale(x) && Number(obj(x.payment).total_amount) > 0);
    }
    return { sales, refunds, cursor, more, earlier, toShip, returns, messages, notes };
  }

  // --- Outils --------------------------------------------------------------------------------
  async call(slot: Slot, name: string, args: Json, signal?: AbortSignal): Promise<string> {
    if (!(name in S)) throw new ToolError('Outil inconnu.');
    const parsed = S[name as Name].safeParse(args);
    if (!parsed.success) throw new ToolError('Paramètres refusés : ' + parsed.error.issues.map((i) => i.path.join('.') + ' ' + i.message).join(' ; ').slice(0, 160));
    const run = this[name as Name] as (slot: Slot, a: never, signal?: AbortSignal) => Promise<unknown>;
    const out = await run.call(this, slot, parsed.data as never, signal);
    return typeof out === 'string' ? out : JSON.stringify(out, null, 1);
  }

  private async produits_chercher(slot: Slot, a: z.infer<typeof S.produits_chercher>, signal?: AbortSignal) {
    const d = await this.request(slot, 'POST', '/product/202502/products/search', {
      query: { page_size: '20', ...(a.page ? { page_token: a.page } : {}) },
      body: { status: a.statut ?? 'ALL', ...(a.mot ? { keyword: a.mot } : {}) },
      signal,
    });
    return {
      produits: list(d.products).map((p) => ({ produit: p.id, titre: p.title, etat: p.status, brouillon: p.has_draft, variantes: list(p.skus).map((s) => ({ variante: s.id, prix: obj(s.price).tax_exclusive_price ?? obj(s.price).amount ?? obj(s.price).sale_price })) })),
      page_suivante: d.next_page_token || null,
    };
  }
  private async produit_lire(slot: Slot, a: { produit: string }, signal?: AbortSignal) {
    const p = await this.request(slot, 'GET', '/product/202309/products/' + a.produit, { signal });
    return {
      produit: p.id, titre: p.title, etat: p.product_status ?? p.status, brouillon: p.has_draft, controle: obj(p.audit).status,
      refus: list(p.audit_failed_reasons).map((r) => ({ champ: r.position, motifs: r.reasons, conseils: r.suggestions })),
      categorie: list(p.category_chains).map((c) => c.local_name).join(' > '), description: p.description,
      images: list(p.main_images).map((i) => i.uri),
      attributs: list(p.product_attributes).map((x) => ({ attribut: 'a' + x.id, nom: x.name, valeurs: list(x.values).map((v) => v.name) })),
      variantes: list(p.skus).map((s) => ({
        variante: s.id, reference: s.seller_sku, prix: obj(s.price).sale_price ?? obj(s.price).amount, options: list(s.sales_attributes).map((x) => `${x.name} : ${x.value_name}`),
        stock: list(s.inventory).map((i) => ({ entrepot: i.warehouse_id, quantite: i.quantity })),
      })),
    };
  }
  private async categorie_proposer(slot: Slot, a: z.infer<typeof S.categorie_proposer>, signal?: AbortSignal) {
    const d = await this.request(slot, 'POST', '/product/202309/categories/recommend', {
      body: { product_title: a.titre, ...(a.description ? { description: a.description } : {}), category_version: TREE, locale: 'fr-FR' },
      signal,
    });
    const chain = list(d.categories);
    if (!d.leaf_category_id) return 'Aucune catégorie proposée pour ce titre.';
    return { categorie: 'c' + d.leaf_category_id, chemin: chain.map((c) => c.name).join(' > '), droits: chain.at(-1)?.permission_statuses };
  }
  private async categorie_regles(slot: Slot, a: { categorie: string }, signal?: AbortSignal) {
    const base = '/product/202309/categories/' + raw(a.categorie);
    const query = { category_version: TREE, locale: 'fr-FR' };
    const rules = await this.request(slot, 'GET', base + '/rules', { query, signal });
    const attrs = await this.request(slot, 'GET', base + '/attributes', { query, signal });
    // La documentation de TikTok écrit « is_requried » : on lit les deux orthographes.
    const needed = (x: Json) => !!(x.is_requried ?? x.is_required);
    return {
      certificats: list(rules.product_certifications).filter((c) => c.is_required).map((c) => ({ nom: c.name, detail: String(c.document_details ?? '').slice(0, 300) })),
      colis_obligatoire: obj(rules.package_dimension).is_required, fabricant_obligatoire: obj(rules.manufacturer).is_required, responsable_obligatoire: obj(rules.responsible_person).is_required,
      attributs: list(attrs.attributes)
        .filter((x) => x.type === 'PRODUCT_PROPERTY')
        .sort((x, y) => Number(needed(y)) - Number(needed(x)))
        .slice(0, 40)
        .map((x) => ({ attribut: 'a' + x.id, nom: x.name, obligatoire: needed(x), texte_libre: x.is_customizable, valeurs: list(x.values).slice(0, 25).map((v) => `v${v.id} ${v.name}`) })),
    };
  }
  private async entrepots_lire(slot: Slot, _a: object, signal?: AbortSignal) {
    const d = await this.request(slot, 'GET', '/logistics/202309/warehouses', { signal });
    // L'adresse de l'entrepôt est souvent celle du domicile : elle ne sort pas d'ici.
    return list(d.warehouses).map((w) => ({ entrepot: w.id, nom: w.name, etat: w.effect_status, type: w.type, par_defaut: w.is_default }));
  }
  private async photos_lister(slot: Slot) {
    const names = this.photos.list(slot.company);
    return names.length ? names.join('\n') : 'Aucune photo déposée. Demande à l’actionnaire d’en déposer dans Moteur → Services → TikTok Shop.';
  }
  private async commandes_resume(slot: Slot, a: { jours: number }, signal?: AbortSignal) {
    const states: Record<string, number> = {};
    const sold: Record<string, number> = {};
    let total = 0;
    let count = 0;
    let page = '';
    let complete = false;
    const since = Math.floor(this.now() / 1000) - a.jours * 86400;
    for (let i = 0; i < 10 && !complete; i++) {
      const d = await this.request(slot, 'POST', '/order/202309/orders/search', {
        query: { page_size: '100', sort_field: 'create_time', sort_order: 'DESC', ...(page ? { page_token: page } : {}) },
        body: { create_time_ge: since },
        signal,
      });
      for (const o of list(d.orders)) {
        count++;
        states[String(o.status)] = (states[String(o.status)] ?? 0) + 1;
        // Ni impayées, ni annulées, ni échantillons : ce ne sont pas des ventes.
        if (['UNPAID', 'CANCELLED'].includes(String(o.status)) || o.is_sample_order) continue;
        total += Number(obj(o.payment).total_amount) || 0;
        for (const l of list(o.line_items)) {
          const label = [l.product_name, l.sku_name].filter(Boolean).join(' · ');
          sold[label] = (sold[label] ?? 0) + 1;
        }
      }
      page = String(d.next_page_token ?? '');
      complete = !page;
    }
    return { jours: a.jours, commandes: count, par_etat: states, total_paye_eur: eur(total), ventes_par_produit: sold, ...(complete ? {} : { attention: 'Plus de 1 000 commandes : résumé incomplet.' }) };
  }

  private async photo_envoyer(slot: Slot, a: { fichier: string }, signal?: AbortSignal) {
    const photo = this.photos.read(slot.company, a.fichier);
    if (!photo) throw new ToolError('Photo introuvable. Utilise un nom donné par photos_lister.');
    const form = new FormData();
    form.set('data', new Blob([new Uint8Array(photo.data)], { type: photo.type }), a.fichier);
    form.set('use_case', 'MAIN_IMAGE');
    const d = await this.request(slot, 'POST', '/product/202309/images/upload', { form, shop: false, write: true, signal });
    return { image: d.uri, largeur: d.width, hauteur: d.height };
  }
  private attributs(a?: z.infer<typeof attributes>) {
    return a?.map((x) => ({ id: raw(x.attribut), values: x.valeurs.map((v) => (/^v\d+$/.test(v) ? { id: raw(v) } : { name: v })) }));
  }
  private async produit_creer_brouillon(slot: Slot, a: z.infer<typeof S.produit_creer_brouillon>, signal?: AbortSignal) {
    if (a.variantes.length > 1 && a.variantes.some((v) => !v.options?.length)) throw new ToolError('Plusieurs variantes : chacune doit avoir ses options.');
    const d = await this.request(slot, 'POST', '/product/202309/products', {
      write: true,
      signal,
      body: {
        save_mode: 'AS_DRAFT',
        title: a.titre,
        description: a.description,
        category_id: raw(a.categorie),
        category_version: TREE,
        main_images: a.images.map((uri) => ({ uri })),
        package_weight: { value: String(a.poids_kg), unit: 'KILOGRAM' },
        package_dimensions: { length: String(a.colis_cm.longueur), width: String(a.colis_cm.largeur), height: String(a.colis_cm.hauteur), unit: 'CENTIMETER' },
        ...(a.attributs?.length ? { product_attributes: this.attributs(a.attributs) } : {}),
        skus: a.variantes.map((v) => ({
          price: { amount: eur(v.prix), currency: 'EUR' },
          inventory: [{ warehouse_id: a.entrepot, quantity: v.stock }],
          ...(v.reference ? { seller_sku: v.reference } : {}),
          ...(v.options?.length ? { sales_attributes: v.options.map((x) => ({ name: x.nom, value_name: x.valeur })) } : {}),
        })),
      },
    });
    return { produit: d.product_id, etat: 'brouillon, invisible des clients', avertissements: list(d.warnings).map((w) => w.message) };
  }
  private async produit_modifier(slot: Slot, a: z.infer<typeof S.produit_modifier>, signal?: AbortSignal) {
    const change = {
      ...(a.titre ? { title: a.titre } : {}),
      ...(a.description ? { description: a.description } : {}),
      ...(a.images ? { main_images: a.images.map((uri) => ({ uri })) } : {}),
      ...(a.attributs?.length ? { product_attributes: this.attributs(a.attributs) } : {}),
    };
    if (!Object.keys(change).length) throw new ToolError('Rien à modifier.');
    await this.request(slot, 'POST', `/product/202509/products/${a.produit}/partial_edit`, { body: { save_mode: 'AS_DRAFT', category_version: TREE, ...change }, write: true, signal });
    return 'Modifications enregistrées en brouillon. Les clients ne les voient pas encore.';
  }
  private async produit_publier(slot: Slot, a: { produit: string }, signal?: AbortSignal) {
    await this.request(slot, 'POST', `/product/202509/products/${a.produit}/partial_edit`, { body: { save_mode: 'LISTING', category_version: TREE }, write: true, signal });
    return 'Envoyé à TikTok pour vérification. Le produit s’affiche une fois accepté : relis-le avec produit_lire.';
  }
  private async prix_modifier(slot: Slot, a: z.infer<typeof S.prix_modifier>, signal?: AbortSignal) {
    await this.request(slot, 'POST', `/product/202309/products/${a.produit}/prices/update`, { body: { skus: [{ id: a.variante, price: { amount: eur(a.prix), currency: 'EUR' } }] }, write: true, signal });
    return `Prix changé : ${eur(a.prix)} €.`;
  }
  private async stock_modifier(slot: Slot, a: z.infer<typeof S.stock_modifier>, signal?: AbortSignal) {
    await this.request(slot, 'POST', `/product/202309/products/${a.produit}/inventory/update`, { body: { skus: [{ id: a.variante, inventory: [{ warehouse_id: a.entrepot, quantity: a.quantite }] }] }, write: true, signal });
    return `Stock changé : ${a.quantite}.`;
  }
  private async produit_retirer(slot: Slot, a: { produit: string }, signal?: AbortSignal) {
    await this.request(slot, 'POST', '/product/202309/products/deactivate', { body: { product_ids: [a.produit] }, write: true, signal });
    return 'Produit retiré de la vente.';
  }
}
