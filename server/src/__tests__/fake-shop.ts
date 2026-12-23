import { createHmac } from 'node:crypto';
import assert from 'node:assert/strict';

export const APP = { app_key: '6abc123def', app_secret: 'secret-de-l-app-tres-long-123', service_id: '7270758153246279430' };
export const P = '1729592969712207008';

export type Row = Record<string, unknown>;
/** Données d'acheteurs comprises, pour vérifier qu'elles ne sortent jamais de l'adaptateur. */
const ORDERS: Row[] = [
  { id: '1', status: 'AWAITING_SHIPMENT', buyer_email: 'jeanne@exemple.fr', buyer_nickname: 'Jeanne', buyer_message: 'Sonner deux fois', recipient_address: { name: 'Jeanne Dupont', full_address: '3 rue des Lilas' }, payment: { total_amount: '29.90', currency: 'EUR' }, line_items: [{ product_name: 'Lanterne dorée', sku_name: 'Grande' }] },
  { id: '2', status: 'CANCELLED', payment: { total_amount: '50.00' }, line_items: [{ product_name: 'Guirlande' }] },
  { id: '3', status: 'UNPAID', payment: { total_amount: '10.00' }, line_items: [] },
];
/** Filtres, tri et pages, comme la vraie recherche. */
function page(url: URL, body: string, key: string, rows: Row[], status: string, filter: string) {
  const q = url.searchParams;
  const b = JSON.parse(body || '{}') as Record<string, unknown>;
  const n = Number as (v: unknown) => number;
  const wanted = b[filter] === undefined ? null : [b[filter]].flat();
  const field = q.get('sort_field') ?? 'create_time';
  const found = rows
    .filter((r) => !wanted || (wanted as unknown[]).includes(r[status]))
    .filter((r) => ['create_time', 'update_time'].every((f) => (b[f + '_ge'] === undefined || r[f] === undefined || n(r[f]) >= n(b[f + '_ge'])) && (b[f + '_lt'] === undefined || (r[f] !== undefined && n(r[f]) < n(b[f + '_lt'])))))
    .sort((x, y) => (n(x[field] ?? 0) - n(y[field] ?? 0)) * (q.get('sort_order') === 'DESC' ? -1 : 1));
  const from = n(q.get('page_token') ?? 0);
  const size = n(q.get('page_size') ?? 10);
  return Response.json({
    code: 0, message: 'Success',
    data: { [key]: found.slice(from, from + size), total_count: found.length, ...(from + size < found.length ? { next_page_token: String(from + size) } : {}) },
  });
}

/** Une fausse API TikTok Shop : elle recalcule la signature sur les octets reçus, comme la vraie. */
export function fake(clock?: () => number) {
  const seen: { method: string; path: string; query: URLSearchParams; body: string; form?: FormData }[] = [];
  const state = { access: 'acces-1', refresh: 'renouvellement-1', n: 1, refreshes: 0, shops: [{ id: '7001', name: 'Lanternes de Leïla', region: 'FR', cipher: 'CHIFFRE' }], next: undefined as undefined | (() => Response | Promise<Response>),
    orders: ORDERS, returns: [] as Row[], cancellations: [] as Row[], conversations: [] as Row[],
    /** Droits que l'app n'a pas. */
    denied: new Set<string>(),
  };
  let fixed = Date.parse('2026-12-22T10:00:00Z');
  const time = clock ?? (() => fixed);
  const ok = (data: unknown) => Response.json({ code: 0, message: 'Success', data });
  const tokens = () => ok({ access_token: state.access, refresh_token: state.refresh, access_token_expire_in: time() / 1000 + 7 * 86400, refresh_token_expire_in: time() / 1000 + 90 * 86400 });
  /** Retient la prochaine réponse de l'API jusqu'à ce signal. */
  let held: Promise<void> | undefined;
  const f: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    const wait = held;
    held = undefined;
    if (url.host === 'auth.tiktok-shops.com') {
      const q = url.searchParams;
      if (q.get('app_secret') !== APP.app_secret) return Response.json({ code: 36004004, message: 'app' });
      if (url.pathname.endsWith('/get')) return q.get('auth_code') === 'code-ok' ? tokens() : Response.json({ code: 36004004, message: 'code' });
      if (q.get('refresh_token') !== state.refresh) return Response.json({ code: 36004005, message: 'refresh' });
      state.refreshes++;
      state.n++;
      state.access = 'acces-' + state.n;
      state.refresh = 'renouvellement-' + state.n;
      return tokens();
    }
    assert.equal(url.host, 'open-api.tiktokglobalshop.com');
    const form = init?.body instanceof FormData ? init.body : undefined;
    const body = typeof init?.body === 'string' ? init.body : '';
    const pairs = [...url.searchParams].filter(([k]) => k !== 'sign').sort(([a], [b]) => (a < b ? -1 : 1));
    const base = APP.app_secret + url.pathname + pairs.map(([k, v]) => k + v).join('') + body + APP.app_secret;
    if (createHmac('sha256', APP.app_secret).update(base).digest('hex') !== url.searchParams.get('sign')) return Response.json({ code: 106001, message: 'signature' }, { status: 401 });
    if (new Headers(init?.headers).get('x-tts-access-token') !== state.access) {
      await wait;
      return Response.json({ code: 105002, message: 'expired' }, { status: 401 });
    }
    seen.push({ method: init?.method ?? 'GET', path: url.pathname, query: url.searchParams, body, form });
    if (state.next) {
      const r = state.next;
      state.next = undefined;
      return r();
    }
    if (url.pathname.endsWith('/shops')) return ok({ shops: state.shops });
    assert.ok(url.pathname.endsWith('/images/upload') || url.searchParams.get('shop_cipher') === 'CHIFFRE');
    const right = url.pathname.startsWith('/return_refund/') ? 'Return & Refund Basic' : url.pathname.startsWith('/customer_service/') ? 'Customer Service' : 'Order Information';
    if (state.denied.has(right)) return Response.json({ code: 105005, message: 'you should apply auth pkg for this API' }, { status: 403 });
    if (url.pathname.endsWith('/orders/search')) return page(url, body, 'orders', state.orders, 'status', 'order_status');
    if (url.pathname.endsWith('/returns/search')) return page(url, body, 'return_orders', state.returns, 'return_status', 'return_status');
    if (url.pathname.endsWith('/cancellations/search')) return page(url, body, 'cancellations', state.cancellations, 'cancel_status', 'cancel_status');
    if (url.pathname.endsWith('/conversations')) return page(url, '{}', 'conversations', state.conversations, '', '');
    if (url.pathname.endsWith('/recommend')) return ok({ leaf_category_id: '600001', categories: [{ name: 'Maison' }, { name: 'Lanternes', permission_statuses: ['AVAILABLE'] }] });
    if (url.pathname.endsWith('/warehouses')) return ok({ warehouses: [{ id: P, name: 'Maison', address: { full_address: '3 rue des Lilas' }, effect_status: 'ENABLED' }] });
    if (url.pathname.endsWith('/images/upload')) return ok({ uri: 'tos-abc/lanterne', width: 1600, height: 1600 });
    if (url.pathname === '/product/202309/products') return ok({ product_id: P });
    return ok({});
  };
  return { f, seen, state, hold: (p: Promise<void>) => (held = p), advance: (ms: number) => (fixed += ms), now: time };
}
