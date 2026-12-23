import { EventEmitter } from 'node:events';
import { execFile } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium, type BrowserContext, type FileChooser, type Page } from 'playwright';
import { automationForbidden, maskKeys, redact } from '@bureau/shared';
import { publicHost, publicUrl } from './web.ts';

/**
 * Navigateur piloté : un Chromium de Playwright par company, avec un profil persistant dans
 * `data/navigateurs/`. Jamais le navigateur personnel d'Ayoub. L'écran est diffusé à l'app ; les
 * actions d'un employé passent par la passerelle (voir `Engine`), celles d'Ayoub directement ici.
 */
export type SiteMode = 'auto' | 'assiste' | 'interdit';
/** Un site non listé se lit seulement, sans connexion. */
export type Access = SiteMode | 'lecture';
export const SITE_MODES: Record<Access, string> = {
  auto: 'Automatique',
  assiste: 'Assisté',
  interdit: 'Interdit',
  lecture: 'Lecture seule',
};

export function hostOf(url: string) {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}
/** Pages d'un espace vendeur où figurent des acheteurs : leurs données ne vont à aucun employé. */
const BUYER_PAGES = /^\/(?:[a-z-]+\/)?(?:orders?|chat|im|inbox|messages?|customer[\w-]*|returns?|refunds?|after-?sales?|fulfill?ment|shipments?)(?:\/|$)/i;
/**
 * Le mode d'une page : la règle la plus précise l'emporte. Une règle vise un domaine
 * (« tiktok.com ») ou une partie d'un site (« seller-fr.tiktok.com/order »).
 */
export function modeFor(host: string, sites: Record<string, SiteMode>, path = '/'): Access {
  const closed = automationForbidden(host);
  if (closed && host.startsWith('seller') && BUYER_PAGES.test(path)) return 'interdit';
  let best: [string, SiteMode] | undefined;
  for (const [rule, mode] of Object.entries(sites)) {
    const cut = rule.indexOf('/');
    const domain = cut < 0 ? rule : rule.slice(0, cut);
    const prefix = cut < 0 ? '' : rule.slice(cut);
    const sameSite = host === domain || host.endsWith('.' + domain);
    const inside = !prefix || path === prefix || path.startsWith(prefix.endsWith('/') ? prefix : prefix + '/') || path.startsWith(prefix + '?');
    if (sameSite && inside && (!best || rule.length > best[0].length)) best = [rule, mode];
  }
  // Un site qui interdit l'automatisation reste fermé tant que son titulaire ne l'a pas ouvert.
  return best?.[1] ?? (closed ? 'interdit' : 'lecture');
}
/** Le mode d'une adresse complète. */
export function modeOfUrl(url: string, sites: Record<string, SiteMode>): Access {
  try {
    const u = new URL(url);
    return modeFor(hostOf(url), sites, u.pathname);
  } catch {
    return 'lecture';
  }
}
/**
 * Boutons qui engagent : en mode Assisté, l'employé prépare et Ayoub clique lui-même.
 * La liste est volontairement large : mieux vaut un clic de trop pour Ayoub qu'une publication.
 */
export const FINAL_ACTION =
  /publi|poster|\bpost\b|envoy|soumet|submit|\bsend\b|valid|confirm|\bpa(?:y|ie|yer)\b|payer|paiement|achet|\bbuy\b|command|\border\b|checkout|partag|share|inscri|sign.?up|s'abonner|abonne|accept|supprim|delete|remove|effacer|annuler la commande|rembours|refund|go live|lancer|activer|mettre en ligne/i;

export interface PageView {
  url: string;
  host: string;
  title: string;
  /** Arbre d'accessibilité réduit, avec les références des éléments ([ref=e12]). */
  text: string;
  /** Il reste de la page à lire à partir de `next`. */
  next: number | null;
  login: boolean;
  captcha: boolean;
  /** Un code reçu par SMS ou e-mail est attendu. */
  code: boolean;
  /** La page affiche les clés d'une app : elles vont au coffre, jamais au modèle. */
  keys: boolean;
}
export interface ElementInfo {
  role: string;
  name: string;
  /** Champ de mot de passe ou de code à usage unique : jamais rempli par un agent. */
  secret: boolean;
  href: string | null;
}
export interface Frame {
  data: Buffer;
  width: number;
  height: number;
  at: number;
}
/** Ce qu'Ayoub envoie quand il a la main : coordonnées entre 0 et 1, touches, texte. */
export type ControlInput =
  | { type: 'click'; x: number; y: number; button?: 'left' | 'right'; count?: number }
  | { type: 'wheel'; x: number; y: number; dy: number }
  /** Glisser, par exemple une pièce de puzzle : appui, déplacements, relâchement. */
  | { type: 'drag'; step: 'down' | 'move' | 'up'; x: number; y: number }
  | { type: 'key'; key: string }
  | { type: 'text'; text: string }
  | { type: 'goto'; url: string }
  | { type: 'back' };

export const SNAPSHOT = 10000;
const VIEWPORT = { width: 1280, height: 800 };
const IDLE_MS = 10 * 60000;

/** Arbre d'accessibilité réduit : sans les conteneurs anonymes ni les adresses interminables. */
export function compact(snapshot: string) {
  return snapshot
    .split('\n')
    .filter((l) => !/^\s*- generic(?: \[ref=[\w]+\])?:?$/.test(l))
    .map((l) => l.replace(/ \[cursor=pointer\]/g, '').replace(/^(\s*- \/(?:url|baseURI): ).{100,}$/, (m, head: string) => head + m.slice(head.length, head.length + 100) + '…'))
    .join('\n');
}

export class CompanyBrowser extends EventEmitter {
  /** L'employé qui s'en sert en ce moment, ou le dernier. */
  user: string | null = null;
  private holding = false;
  /** Ayoub a la main : aucun employé n'agit, rien n'est enregistré. L'app en est prévenue aussitôt. */
  get control() {
    return this.holding;
  }
  set control(on: boolean) {
    if (this.holding === on) return;
    this.holding = on;
    this.chooser = undefined;
    this.emit('state', this.info());
  }
  frame: Frame | null = null;
  private dir: string;
  private allow: (url: string) => string | null;
  /** Une page peut mener ailleurs par un lien ou une redirection : jamais vers le Mac ni le réseau local. */
  private reachable: (url: string) => boolean;
  private context?: Promise<BrowserContext>;
  private page?: Page;
  private chain: Promise<unknown> = Promise.resolve();
  private idle?: ReturnType<typeof setTimeout>;
  private headless: boolean;
  /** La page attend un fichier, demandé pendant la prise en main. */
  private chooser?: FileChooser;
  /** Dernière lecture complète : les références n'y valent que jusqu'à la suivante. */
  private last = '';

  constructor(dir: string, opts: { allow?: (url: string) => string | null; headless?: boolean } = {}) {
    super();
    this.dir = dir;
    this.allow = opts.allow ?? publicUrl;
    this.reachable = opts.allow ? () => true : publicHost;
    this.headless = opts.headless ?? true;
  }

  get open() {
    return !!this.context;
  }
  get url() {
    return this.page?.url() ?? null;
  }
  info() {
    return { open: this.open, url: this.url && this.url !== 'about:blank' ? this.url : null, user: this.user, control: this.control, file: !!this.chooser && this.control };
  }

  /** Une opération à la fois : le profil ne s'ouvre qu'une fois, les demandes font la queue. */
  private run<T>(fn: (page: Page) => Promise<T>): Promise<T> {
    const next = this.chain.then(async () => {
      const page = await this.ensure();
      this.touch();
      return fn(page);
    });
    this.chain = next.catch(() => undefined);
    return next;
  }
  private touch() {
    clearTimeout(this.idle);
    // Un navigateur inutilisé se ferme ; la session reste dans le profil.
    this.idle = setTimeout(() => void this.close(), IDLE_MS);
    this.idle.unref?.();
  }
  private async ensure() {
    this.context ??= this.launch();
    const context = await this.context;
    if (!this.page || this.page.isClosed()) await this.attach(context.pages()[0] ?? (await context.newPage()));
    return this.page!;
  }
  private async launch() {
    mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    // Le profil contient des sessions connectées : hors des sauvegardes Time Machine.
    execFile('/usr/bin/tmutil', ['addexclusion', this.dir], () => undefined);
    const context = await chromium.launchPersistentContext(this.dir, {
      headless: this.headless,
      channel: 'chromium',
      viewport: VIEWPORT,
      locale: 'fr-FR',
      timezoneId: 'Europe/Paris',
      acceptDownloads: false,
    });
    context.setDefaultTimeout(15000);
    // Une fenêtre ouverte par un site (connexion, paiement) devient la page suivie.
    context.on('page', (p) => void this.attach(p));
    context.on('close', () => {
      this.context = undefined;
      this.page = undefined;
      this.frame = null;
      this.emit('state', this.info());
    });
    return context;
  }
  private async attach(page: Page) {
    if (this.page === page) return;
    const old = this.page;
    this.page = page;
    page.on('framenavigated', (f) => {
      if (f === page.mainFrame()) this.emit('state', this.info());
    });
    // Un fichier ne se joint que pendant la prise en main : un employé n'en envoie jamais.
    page.on('filechooser', (c) => {
      if (!this.control) return;
      this.chooser = c;
      this.emit('state', this.info());
    });
    page.on('close', () => {
      if (this.page === page) this.page = undefined;
    });
    if (old && !old.isClosed()) await old.screencast.stop().catch(() => undefined);
    await page.screencast
      .start({
        size: { width: 960, height: 600 },
        quality: 55,
        fps: 4,
        onFrame: ({ data, viewportWidth, viewportHeight }) => {
          this.frame = { data, width: viewportWidth, height: viewportHeight, at: Date.now() };
          this.emit('frame', this.frame);
        },
      })
      .catch(() => undefined);
    this.emit('state', this.info());
  }

  private async view(page: Page, offset = 0): Promise<PageView> {
    await page.waitForLoadState('domcontentloaded', { timeout: 10000 }).catch(() => undefined);
    const url = page.url();
    if (!this.control && url !== 'about:blank' && !this.reachable(url)) {
      await page.goto('about:blank').catch(() => undefined);
      throw new Error('Refusé : cette page mène au Mac ou au réseau local.');
    }
    const [title, raw, login, captcha] = await Promise.all([
      page.title().catch(() => ''),
      page.ariaSnapshot({ mode: 'ai', timeout: 10000 }).catch(() => ''),
      page.locator('input[type="password"]:visible').count().catch(() => 0),
      page
        .locator('iframe[src*="captcha"], iframe[src*="challenges.cloudflare.com"], iframe[title*="captcha" i], .g-recaptcha, .h-captcha, [id*="captcha" i]:visible, [class*="captcha" i]:visible')
        .count()
        .catch(() => 0),
    ]);
    const text = maskKeys(compact(raw));
    const once = await page.locator('input[autocomplete="one-time-code"]:visible').count().catch(() => 0);
    this.last = text;
    const part = text.slice(offset, offset + SNAPSHOT);
    return {
      url,
      host: hostOf(url),
      title: redact(title.trim()).slice(0, 200) || hostOf(url),
      text: part,
      next: offset + SNAPSHOT < text.length ? offset + SNAPSHOT : null,
      login: login > 0,
      code: once > 0 || /- textbox "[^"]*(?:code de v[ée]rification|verification code|code à \d chiffres|\d-digit code)[^"]*"/i.test(text),
      keys: /\b(?:app|client)[ _-]?secret\b/i.test(text) && !new URL(url).pathname.startsWith('/docv2'),
      captcha: captcha > 0 || /\b(?:captcha|je ne suis pas un robot|i'?m not a robot|vérifiez que vous êtes humain|verify you are human)\b/i.test(part.slice(0, 3000)),
    };
  }

  /** Ouvrir une adresse. Le contrôle du site est fait par la passerelle avant l'appel. */
  goto(url: string) {
    const safe = this.allow(url);
    if (!safe) return Promise.reject(new Error('Adresse refusée'));
    return this.run(async (page) => {
      await page.goto(safe, { waitUntil: 'domcontentloaded', timeout: 20000 });
      return this.view(page);
    });
  }
  read(offset = 0) {
    return this.run((page) => this.view(page, offset));
  }
  /** Rôle et nom d'un élément de la dernière lecture, pour que la passerelle décide. */
  describe(ref: string) {
    return this.run(async (page): Promise<ElementInfo> => {
      const loc = page.getByRef(ref);
      // Rôle et nom tels que l'employé les a lus. Relire la page changerait les références.
      const line = this.last.split('\n').find((l) => l.includes(`[ref=${ref}]`)) ?? '';
      const m = /^\s*- '?([\w-]+)(?: "((?:[^"\\]|\\.)*)")?/.exec(line);
      if (!m) throw new Error('Élément inconnu');
      // Exécuté dans la page. Le serveur n'a pas les types du DOM : on décrit ce qu'on lit.
      type Node = { type?: string; textContent: string | null; getAttribute(name: string): string | null; closest(selector: string): { href: string } | null };
      const dom = await loc.evaluate((el: Node) => {
        const a = el.closest('a');
        return { type: String(el.type ?? '').toLowerCase(), auto: String(el.getAttribute('autocomplete') ?? '').toLowerCase(), href: a ? a.href : null, text: String(el.textContent ?? '').replace(/\s+/g, ' ').trim() };
      });
      return {
        role: m[1]!,
        // Beaucoup de boutons réels sont de simples blocs sans nom : leur texte dit alors ce qu'ils font.
        name: (m[2] || dom.text).slice(0, 120),
        secret: dom.type === 'password' || /one-time-code|current-password|new-password/.test(dom.auto),
        href: dom.href,
      };
    });
  }
  click(ref: string) {
    return this.run(async (page) => {
      await page.getByRef(ref).click({ timeout: 8000 });
      await page.waitForTimeout(600);
      return this.view(page);
    });
  }
  fill(ref: string, text: string, enter: boolean) {
    return this.run(async (page) => {
      const loc = page.getByRef(ref);
      await loc.fill(text, { timeout: 8000 });
      if (enter) await loc.press('Enter');
      await page.waitForTimeout(enter ? 800 : 200);
      return this.view(page);
    });
  }
  select(ref: string, value: string) {
    return this.run(async (page) => {
      await page.getByRef(ref).selectOption({ label: value }, { timeout: 8000 }).catch(() => page.getByRef(ref).selectOption(value, { timeout: 8000 }));
      return this.view(page);
    });
  }
  back() {
    return this.run(async (page) => {
      await page.goBack({ waitUntil: 'domcontentloaded', timeout: 15000 }).catch(() => undefined);
      return this.view(page);
    });
  }

  /** Ayoub a la main : ses clics et sa saisie vont au navigateur, et nulle part ailleurs. */
  async input(ev: ControlInput) {
    if (!this.control) return;
    await this.run(async (page) => {
      const at = (x: number, y: number) => [Math.max(0, Math.min(1, x)) * VIEWPORT.width, Math.max(0, Math.min(1, y)) * VIEWPORT.height] as const;
      switch (ev.type) {
        case 'click': {
          const [x, y] = at(ev.x, ev.y);
          await page.mouse.click(x, y, { button: ev.button ?? 'left', clickCount: Math.min(3, Math.max(1, ev.count ?? 1)) });
          break;
        }
        case 'wheel': {
          const [x, y] = at(ev.x, ev.y);
          await page.mouse.move(x, y);
          await page.mouse.wheel(0, Math.max(-3000, Math.min(3000, ev.dy)));
          break;
        }
        case 'drag': {
          const [x, y] = at(ev.x, ev.y);
          await page.mouse.move(x, y);
          if (ev.step === 'down') await page.mouse.down();
          if (ev.step === 'up') await page.mouse.up();
          break;
        }
        case 'key':
          if (/^[\w+ -]{1,40}$/.test(ev.key)) await page.keyboard.press(ev.key).catch(() => undefined);
          break;
        case 'text':
          await page.keyboard.insertText(ev.text.slice(0, 2000));
          break;
        case 'goto': {
          const u = /^https?:\/\//i.test(ev.url) ? ev.url : 'https://' + ev.url;
          await page.goto(u, { waitUntil: 'domcontentloaded', timeout: 20000 }).catch(() => undefined);
          break;
        }
        case 'back':
          await page.goBack().catch(() => undefined);
          break;
      }
    });
  }

  /** Joindre un fichier que la page demande. Il va à la page, et n'est écrit nulle part. */
  async attachFile(file: { name: string; mimeType: string; buffer: Buffer }) {
    const c = this.chooser;
    if (!c || !this.control) throw new Error('Aucun fichier attendu');
    this.chooser = undefined;
    await c.setFiles(file);
    this.emit('state', this.info());
  }

  async close() {
    clearTimeout(this.idle);
    this.chooser = undefined;
    const pending = this.context;
    this.context = undefined;
    this.page = undefined;
    this.frame = null;
    const context = await pending?.catch(() => undefined);
    await context?.close().catch(() => undefined);
    this.emit('state', this.info());
  }
}
