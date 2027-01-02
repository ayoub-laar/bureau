import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import {
  ADMIN_MEMBER,
  companyKind,
  CreationSchema,
  GuidedSchema,
  HolderSchema,
  HoursSchema,
  fitModel,
  providerOf,
  PROVIDER_NAMES,
  singleProvider,
  type Provider,
  suggestTeam,
  teamTemplate,
  figures,
  hasSecret,
  PROJECT_TYPES,
  spaceOf,
  type BureauEvent,
  type Company,
  type CompanyCard,
  type HolderField,
  type Revenue,
} from '@bureau/shared';
import { adminNote } from './admin.ts';
import { parisDay, type DemoClock, type DemoEngine } from './demo.ts';
import { Engine, type Providers } from './engine.ts';
import { DEMO_STRUCTURE, Registry, SAFE_ID } from './registry.ts';
import type { WebConnector } from './connectors/web.ts';
import { CompanyBrowser } from './connectors/browser.ts';
import { ServiceHub } from './connectors/services.ts';
import { TikTokShop } from './connectors/tiktok-shop.ts';
import { Photos } from './photos.ts';
import type { Vault } from './vault.ts';
import { backupOf, restore } from './backup.ts';

export class FoundationUnavailable extends Error {}

/** Ce que le direct lit d'une company : la démo et les moteurs ont la même forme. */
export interface Live extends EventEmitter {
  runId: string;
  company: Company;
  events(after?: number): BureauEvent[];
  clock(): DemoClock;
}

/**
 * Les essais de l'étape 2 : Coffret & Co est inventée. Les journaux restent à leur place, dans
 * `data/comparaisons/`, et se relisent sans aucun tour de modèle.
 */
const ARCHIVES: { file: string; company: Company }[] = [
  {
    file: 'comparaisons/2026-12-19T14-57-39.178Z/meeting.sqlite',
    company: {
      id: 'essai-reunion',
      name: 'Coffret & Co',
      subtitle: 'Essai du 19 décembre · réunion à cinq',
      team: 'shop-ecom',
      demo: false,
      kind: 'archive',
      structureId: DEMO_STRUCTURE.id,
      admin: true,
      claudeOnly: true,
      extras: false,
    },
  },
  {
    file: 'comparaisons/2026-12-19T14-57-39.178Z/solo.sqlite',
    company: {
      id: 'essai-nora',
      name: 'Coffret & Co',
      subtitle: 'Essai du 19 décembre · Nora seule',
      team: 'shop-ecom',
      demo: false,
      kind: 'archive',
      structureId: DEMO_STRUCTURE.id,
      admin: true,
      claudeOnly: true,
      extras: false,
    },
  },
];

/**
 * Toutes les companies du Mac. Chaque company réelle a son fichier, son moteur et sa file de
 * travail. Aucun moteur ne reçoit le registre, le dossier ou le journal d'une autre company.
 */
export class Companies extends EventEmitter {
  readonly registry: Registry;
  readonly demo: DemoEngine;
  private engines = new Map<string, Engine>();
  private dir: string;
  private provider: Providers;
  private now: () => number;
  private looping = false;
  /** Connecteurs sans compte, partagés : ils ne gardent rien d'une company à l'autre. */
  private web?: WebConnector;
  /** Secrets des connecteurs, chiffrés. Chaque moteur ne lit que ceux de sa company. */
  private vault?: Vault;
  private browsers: boolean;
  readonly claude: () => boolean;
  readonly gpt: () => boolean;
  /** Services branchés : un client par company, avec les jetons de cette company seulement. */
  private hub?: ServiceHub;
  readonly photos: Photos;

  constructor(opts: {
    dir: string;
    demo: DemoEngine;
    provider: Providers;
    now?: () => number;
    archives?: boolean;
    web?: WebConnector;
    vault?: Vault;
    /** Remplace l'API de TikTok Shop : tests et essais, jamais une vraie boutique. */
    shopApi?: typeof fetch;
    /** Connexions du Mac, relues après une connexion sans redémarrer les moteurs. */
    claude?: () => boolean;
    gpt?: () => boolean;
    /** Un navigateur piloté par company réelle. Coupé dans les tests. */
    browsers?: boolean;
  }) {
    super();
    this.dir = opts.dir;
    this.demo = opts.demo;
    this.provider = opts.provider;
    this.now = opts.now ?? Date.now;
    this.web = opts.web;
    this.vault = opts.vault;
    this.browsers = !!opts.browsers;
    this.claude = opts.claude ?? (() => 'run' in this.provider || !!this.provider.claude);
    this.gpt = opts.gpt ?? (() => 'run' in this.provider || !!this.provider.gpt);
    this.photos = new Photos(this.dir + 'photos');
    if (this.vault) this.hub = new ServiceHub(this.vault, { 'tiktok-shop': new TikTokShop(this.photos, { fetch: opts.shopApi, now: this.now }) });
    mkdirSync(this.dir + 'companies', { recursive: true, mode: 0o700 });
    this.registry = new Registry(this.dir + 'registre.sqlite');
    if (opts.archives !== false)
      for (const a of ARCHIVES)
        if (existsSync(this.dir + a.file))
          this.engines.set(a.company.id, new Engine(this.dir + a.file, a.company, this.provider, this.now, true));
    // Une company qui ne s'ouvre pas n'empêche jamais les autres : elle s'affiche, avec sa copie.
    for (const { id, name } of this.registry.damaged()) this.broken.set(id, { id, name });
    for (const c of this.registry.companies())
      try {
        this.open(c);
      } catch {
        this.engines.delete(c.id);
        this.broken.set(c.id, c);
      }
  }
  private broken = new Map<string, Pick<Company, 'id' | 'name'> & Partial<Company>>();
  /** Remet la copie faite avant la mise à jour. Le fichier abîmé est gardé de côté. */
  restore(id: string) {
    const c = this.broken.get(id);
    const company = this.registry.companies().find((x) => x.id === id);
    if (!c || !company) throw new Error('Rien à restaurer');
    restore(this.dir, id);
    this.open(company);
    this.broken.delete(id);
    this.emit('changed', id);
  }

  private open(raw: Company) {
    if (!SAFE_ID.test(raw.id)) throw new Error('Identifiant refusé');
    // Une structure réelle a son agent administratif, avec un poste dans chaque company rattachée.
    const c: Company = { ...raw, admin: this.registry.structure(raw.structureId ?? '')?.form === 'micro' };
    const e = new Engine(this.dir + 'companies/' + c.id + '.sqlite', c, this.provider, this.now);
    this.engines.set(c.id, e);
    e.structure = (id) => this.registry.structure(id);
    e.shareholder = () => this.registry.shareholder();
    e.subscriptions = () => this.subscriptions;
    e.web = this.web;
    e.services = this.hub;
    // Profil du navigateur : un dossier par company, protégé comme un mot de passe.
    if (this.browsers) e.browser = new CompanyBrowser(this.dir + 'navigateurs/' + c.id);
    if (this.vault) {
      e.secrets = { mask: (text) => this.vault!.mask(text, 'company:' + c.id) };
      e.holder = { fields: () => this.holderFields(c.id), get: (f) => this.vault!.get('company:' + c.id, 'titulaire', f) };
    }
    // Rejouable si le processus s'est arrêté entre le COMMIT du journal et la mise à jour du registre.
    const register = (batch: BureauEvent[]) => {
      const event = batch.find((ev) => ev.type === 'company.founded');
      if (!event || c.objective) return;
      const { charter, objective, hours, structureId, admin } = event.payload;
      const former = c.structureId;
      Object.assign(c, {
        name: charter.name,
        objective,
        hours,
        structureId,
        admin,
        teamMode: charter.team.length ? 'pret' : 'directeur',
        founders: [c.founders![0], ...charter.team.map((t) => t.member)],
      });
      this.registry.registerFoundation(c);
      if (former !== structureId && former === 'str_' + c.id) this.registry.forgetUnusedStructure(former);
    };
    if (c.guided && !c.objective) register(e.events());
    e.on('events', (batch: BureauEvent[]) => {
      if (c.guided && !c.objective) register(batch);
      this.emit('changed', c.id);
    });
    e.once('abandon', () => this.discard(e, e.state.fondation?.structure));
    if (this.looping) e.startLoop();
    return e;
  }

  /** Ajoute un moteur déjà ouvert, par exemple sur horloge contrôlée dans les tests. */
  adopt(e: Engine) {
    this.engines.set(e.company.id, e);
    e.on('events', () => this.emit('changed', e.company.id));
    return e;
  }

  /** Crée une company réelle et son journal vide. */
  create(raw: unknown) {
    const c = this.registry.addCompany(raw, this.now());
    const e = this.open(c);
    this.emit('changed', c.id);
    return e;
  }

  private discard(e: Engine, structure?: string) {
    const id = e.company.id;
    e.shutdown();
    this.engines.delete(id);
    this.registry.forget(id, structure);
    this.vault?.remove('company:' + id);
    this.photos.forget(id);
    void e.browser?.close().then(() => rmSync(this.dir + 'navigateurs/' + id, { recursive: true, force: true }));
    for (const suffix of ['', '-wal', '-shm']) rmSync(this.dir + 'companies/' + id + '.sqlite' + suffix, { force: true });
    this.emit('changed', id);
  }

  /** Fiche du titulaire : les champs remplis, jamais leur valeur. */
  holderFields(id: string) {
    return (this.vault?.list('company:' + id) ?? []).filter((s) => s.connector === 'titulaire').map((s) => s.name as HolderField);
  }
  setHolder(id: string, raw: unknown) {
    if (!this.vault) throw new Error('Coffre indisponible');
    for (const [field, value] of Object.entries(HolderSchema.parse(raw)))
      if (value) this.vault.put('company:' + id, 'titulaire', field, value);
      else this.vault.remove('company:' + id, 'titulaire', field);
    return this.holderFields(id);
  }

  /** Retour d'une page d'autorisation : la connexion en cours dit à quelle company elle appartient. */
  async finishService(flow: string, code: string) {
    if (!this.hub) throw new Error('Services indisponibles');
    const done = await this.hub.finish(flow, code);
    const e = this.engines.get(done.company);
    if (!e || e.readonly) throw new Error('Company introuvable');
    e.attachService(done.target, done.tools, undefined, done.resource, done.resourceId);
    this.emit('changed', done.company);
  }

  get subscriptions() {
    return { claude: this.claude(), gpt: this.gpt() };
  }

  /** Ne jamais utiliser un autre abonnement que celui affiché à l'actionnaire. */
  private choose(only?: Provider) {
    const accounts = this.subscriptions;
    if (!accounts.claude && !accounts.gpt) throw new FoundationUnavailable('Connecte ChatGPT ou Claude dans les réglages. Aucune company créée.');
    if (only && !accounts[only]) throw new FoundationUnavailable(PROVIDER_NAMES[only] + ' indisponible. Aucune company créée.');
    return only ?? singleProvider(accounts);
  }

  /** Aucun identifiant, dossier, compte ou journal créé avant le contrôle des deux fenêtres de la direction. */
  async foundGuided(raw: unknown) {
    const g = GuidedSchema.parse(raw);
    if (hasSecret(g)) throw new Error('Secret détecté');
    const only = this.choose(g.only);
    const lead = fitModel(suggestTeam(g)[0]!, only);
    const idProvider = providerOf(lead);
    const name = PROVIDER_NAMES[idProvider];
    const provider = 'run' in this.provider ? this.provider : this.provider[idProvider];
    if (!provider?.checkFoundation) throw new FoundationUnavailable(name + ' indisponible. Aucune company créée.');
    const reason = await provider.checkFoundation().catch(() => 'Impossible de vérifier le quota ' + name + '.');
    if (reason !== null) throw new FoundationUnavailable(reason);
    const id = 'cmp_' + randomUUID();
    const existing = this.registry.structures().find((s) => !s.demo);
    // Deux fondations simultanées peuvent partager la structure créée par la première.
    // Le dernier abandon peut alors la retirer, tant qu’elle reste inutilisée.
    const provisional = existing && this.real().some((e) => e.state.fondation?.structure === existing.id);
    const structure =
      existing ??
      this.registry.addStructure({
        id: 'str_' + id,
        name: 'Ma micro-entreprise',
        holder: this.registry.shareholder() ?? 'Titulaire',
        activity: g.type === 'boutique' ? 'vente' : 'services',
      });
    const team = PROJECT_TYPES.find((t) => t.id === g.type)!.team;
    const c: Company = {
      id,
      name: 'En fondation',
      project: { type: g.type, stage: g.stage, detail: g.pitch },
      team,
      space: spaceOf(g),
      accent: teamTemplate(team).accent,
      guided: true,
      roster: 'journal',
      only,
      founders: [lead],
      demo: false,
      kind: 'reelle',
      extras: false,
      access: [],
      hours: HoursSchema.parse({ mode: 'journee' }),
      structureId: structure.id,
    };
    try {
      const engine = this.open(this.registry.addCompany(c, this.now()));
      engine.foundGuided(g, !existing || provisional ? structure.id : undefined);
      return engine.company;
    } catch (error) {
      const engine = this.engines.get(id);
      if (engine) this.discard(engine, existing ? undefined : structure.id);
      else this.registry.forget(id, existing ? undefined : structure.id);
      throw error;
    }
  }

  /**
   * Création par le parcours : la demande est revalidée ici. Une structure peut être créée
   * au passage. Rien n'est écrit si un champ contient un secret.
   */
  found(raw: unknown) {
    const c = CreationSchema.parse(raw);
    if (hasSecret(c)) throw new Error('Secret détecté');
    const only = this.choose(c.only);
    c.members = c.members.map((m) => fitModel(m, only));
    const slug = (t: string) =>
      t
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 32) || 'company';
    const unique = (base: string, taken: string[]) => {
      let id = base,
        n = 2;
      while (taken.includes(id)) id = base + '-' + n++;
      return id;
    };
    let structureId: string;
    if ('id' in c.structure) {
      const existing = this.registry.structure(c.structure.id);
      if (!existing || existing.demo) throw new Error('Structure refusée');
      structureId = existing.id;
    } else {
      const ids = this.registry.structures().map((x) => x.id);
      structureId = this.registry.addStructure({
        ...c.structure.create,
        id: unique('str_' + slug(c.structure.create.name).replace(/-/g, '_'), ids),
      }).id;
    }
    const taken = [...this.registry.companies().map((x) => x.id), ...this.engines.keys(), 'demo'];
    const company: Company = {
      id: unique(slug(c.name), taken),
      name: c.name,
      team: PROJECT_TYPES.find((t) => t.id === c.project.type)!.team,
      demo: false,
      kind: 'reelle',
      structureId,
      accent: c.accent,
      extras: false,
      roster: 'journal',
      space: spaceOf(c.project),
      project: c.project,
      objective: c.objective,
      vision: c.vision,
      hours: c.hours,
      teamMode: c.teamMode,
      access: c.access,
      founders: c.members,
      only,
    };
    const e = this.create(company);
    try {
      e.found(c);
    } catch (err) {
      // Rien ne reste d'une création interrompue : ni la company, ni la structure, ni le journal.
      this.discard(e, 'id' in c.structure ? undefined : structureId);
      throw err;
    }
    this.emit('changed', company.id);
    return company;
  }

  live(id: string): Live | undefined {
    if (id === 'demo' || id === this.demo.company.id) return this.demo as unknown as Live;
    return this.engines.get(id);
  }
  /** Le moteur d'une company réelle. Une archive refuse toute commande. */
  engine(id: string) {
    return this.engines.get(id);
  }
  real() {
    return [...this.engines.values()].filter((e) => !e.readonly);
  }

  cards(): CompanyCard[] {
    const structures = new Map(this.registry.structures().map((s) => [s.id, s.name]));
    const card = (company: Company, open: boolean, paused: boolean, requests: number): CompanyCard => ({
      company,
      structure: structures.get(company.structureId ?? '') ?? '',
      open,
      paused,
      requests,
      vignetteAt: this.registry.vignette(company.id)?.at ?? null,
    });
    const demo = this.demo.company;
    return [
      ...[...this.engines.values()]
        .filter((e) => !e.readonly)
        .map((e) => ({
          ...card(e.company, e.office.day === 'ouvert', !!e.office.paused, Object.keys(e.office.requests).length),
          foundationBlocked: !!e.office.foundation?.failure,
          unread: e.unread || undefined,
        })),
      ...[...this.broken.values()].map((c) => ({
        ...card({ team: 'shop-ecom', demo: false, kind: 'reelle' as const, extras: false, ...c }, false, false, 0),
        broken: { backup: backupOf(this.dir, c.id) },
      })),
      card(demo, true, false, 0),
      ...[...this.engines.values()].filter((e) => e.readonly).map((e) => card(e.company, false, false, 0)),
    ];
  }

  /** Demandes en attente de toutes les companies réelles. Les archives et la démo n'en émettent pas. */
  requests() {
    return this.real().flatMap((e) =>
      Object.values(e.office.requests).map((r) => ({ ...r, companyId: e.company.id, company: e.company.name })),
    );
  }

  /** Ventes prouvées des companies d'une structure, remboursements déduits : le seul chiffre qui remonte. */
  private revenues(structureId: string): Revenue[] {
    const lives: Live[] = [...this.engines.values(), this.demo as unknown as Live];
    return lives
      .filter((l) => l.company.structureId === structureId)
      .flatMap((l) =>
        l
          .events()
          .flatMap((e) =>
            // Le jour de Paris du paiement ou du remboursement, même si le relevé a eu lieu plus tard.
            e.type === 'revenue.recorded' && e.proof
              ? [{ companyId: l.company.id, company: l.company.name, at: parisDay(new Date(e.payload.soldAt ?? e.at)), amount: e.payload.amount }]
              : e.type === 'revenue.refunded' && e.proof
                ? [{ companyId: l.company.id, company: l.company.name, at: parisDay(new Date(e.payload.refundedAt)), amount: -e.payload.amount }]
                : [],
          ),
      );
  }
  figures(structureId: string, today = parisDay(new Date(this.now()))) {
    const s = this.registry.structure(structureId);
    if (!s) throw new Error('Structure inconnue');
    return figures(s, this.revenues(structureId), today);
  }
  private writing = new Set<string>();
  /** Une note appartient à la structure, qui peut réunir plusieurs équipes. */
  administrator(structureId: string) {
    const teams = this.real().filter((e) => e.company.structureId === structureId);
    const only = teams[0]?.company.only;
    if (only && teams.every((e) => e.company.only === only)) return fitModel(ADMIN_MEMBER, only);
    return fitModel(ADMIN_MEMBER, singleProvider(this.subscriptions));
  }
  /**
   * Note de l'agent administratif, sur demande d'Ayoub. Dans les locaux de chaque company
   * rattachée, on le voit travailler, sans qu'aucun chiffre n'entre dans leur journal.
   */
  async adminNote(structureId: string) {
    const s = this.registry.structure(structureId);
    if (!s || s.demo || s.form !== 'micro' || this.writing.has(structureId)) throw new Error('Note indisponible');
    const agent = this.administrator(structureId);
    const key = providerOf(agent);
    const provider = 'run' in this.provider ? this.provider : this.provider[key];
    if (!provider || !this.subscriptions[key]) throw new Error(PROVIDER_NAMES[key] + ' indisponible');
    const today = parisDay(new Date(this.now()));
    const offices = this.real().filter((e) => e.company.structureId === structureId && e.office.agents[ADMIN_MEMBER.id]?.present);
    const taskId = randomUUID();
    const mark = (fn: (e: Engine) => void) => {
      for (const e of offices)
        try {
          e.change(() => fn(e));
        } catch {
          /* une archive ou un bureau fermé n'empêche pas la note */
        }
    };
    this.writing.add(structureId);
    mark((e) =>
      e.write(
        'task.started',
        {
          taskId,
          title: 'Note administrative',
          kind: 'admin',
          effort: 'medium',
          screen: { title: 'Administration', text: 'Plafonds, seuil de TVA et échéances de la structure' },
        },
        ADMIN_MEMBER.id,
      ),
    );
    try {
      const note = await adminNote(this.figures(structureId, today), provider, today, agent);
      this.registry.addNote(structureId, note);
      mark((e) => {
        e.write('action.done', { taskId, title: 'Note administrative remise à l’actionnaire' }, ADMIN_MEMBER.id, undefined, {
          kind: 'id',
          value: 'note-admin-' + note.id.slice(0, 8),
          label: 'Note dans l’écran Structures',
        });
        e.write('task.ended', { taskId, status: 'terminee' }, ADMIN_MEMBER.id);
      });
      return note;
    } catch (err) {
      mark((e) => e.write('action.failed', { taskId, title: 'Note administrative', cause: 'Tour non abouti' }, ADMIN_MEMBER.id));
      throw err;
    } finally {
      this.writing.delete(structureId);
      this.emit('changed', structureId);
    }
  }
  /** L'écran Structures : chaque structure, ses chiffres, la dernière note et si une note est en cours. */
  structures() {
    return this.registry.structures().map((s) => ({
      structure: s,
      figures: this.figures(s.id),
      note: this.registry.lastNote(s.id),
      writing: this.writing.has(s.id),
      adminModel: this.administrator(s.id).model,
      companies: [...this.engines.values(), this.demo as unknown as Live]
        .filter((l) => l.company.structureId === s.id)
        .map((l) => ({ id: l.company.id, name: l.company.name, subtitle: l.company.subtitle, kind: companyKind(l.company) })),
    }));
  }

  kind(id: string) {
    const live = this.live(id);
    return live ? companyKind(live.company) : null;
  }

  startLoops() {
    this.looping = true;
    for (const e of this.real()) e.startLoop();
  }
  shutdown() {
    for (const e of this.engines.values()) {
      e.shutdown();
      void e.browser?.close();
    }
    void this.web?.close();
    void this.hub?.close();
    this.vault?.close();
    this.registry.close();
  }
}
