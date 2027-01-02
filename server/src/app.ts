import { timingSafeEqual, createHash } from 'node:crypto';
import type { Engine } from './engine.ts';
import Fastify, { LogController } from 'fastify';
import fastifyCompress from '@fastify/compress';
import fastifyWebsocket from '@fastify/websocket';
import { hasSecret, providerOf, type BureauEvent } from '@bureau/shared';
import { z } from 'zod';
import type { DemoClock, DemoMode } from './demo.ts';
import type { Setup } from './setup.ts';
import { FoundationUnavailable, type Companies } from './companies.ts';

/**
 * L'application serveur : l'API du journal et le WebSocket du direct.
 * Une URL distincte par source. Changer de vue ne démarre jamais Claude.
 */
/** Ce qu'Ayoub envoie au navigateur quand il a la main. */
const unit = z.number().min(0).max(1);
const ControlInputSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('click'), x: unit, y: unit, button: z.enum(['left', 'right']).optional(), count: z.number().int().min(1).max(3).optional() }),
  z.object({ type: z.literal('wheel'), x: unit, y: unit, dy: z.number().min(-3000).max(3000) }),
  z.object({ type: z.literal('drag'), step: z.enum(['down', 'move', 'up']), x: unit, y: unit }),
  z.object({ type: z.literal('key'), key: z.string().min(1).max(40) }),
  z.object({ type: z.literal('text'), text: z.string().min(1).max(2000) }),
  z.object({ type: z.literal('goto'), url: z.string().min(3).max(2000) }),
  z.object({ type: z.literal('back') }),
]);

const Version = z.string().regex(/^\d+\.\d+\.\d+[\w.-]*$/);
const MajSchema = z.object({ prete: Version.nullable(), precedente: Version.nullable(), demande: z.enum(['installer', 'revenir']) }).partial().strict();

export async function buildApp(
  companies: Companies,
  opts: { logLevel?: string; auth?: string; domain?: string; version?: string; setup?: Setup } = {},
) {
  const app = Fastify({
    logger: { level: opts.logLevel ?? process.env.LOG ?? 'info' },
    logController: new LogController({ disableRequestLogging: true }),
    bodyLimit: 16000,
  });
  const digest = (v: string) => createHash('sha256').update(v).digest();
  const expected = opts.auth ? digest('Basic ' + Buffer.from('ayoub:' + opts.auth).toString('base64')) : null;
  app.addHook('onRequest', async (req, reply) => {
    const host = req.headers.host ?? '';
    const local = /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host);
    const remote =
      expected &&
      opts.domain &&
      opts.domain.endsWith('.ts.net') &&
      host === opts.domain &&
      !!req.headers['tailscale-user-login'] &&
      req.headers['x-forwarded-proto'] === 'https';
    if (
      !remote &&
      (!local || (req.headers['x-forwarded-host'] && !/^(?:127\.0\.0\.1|localhost)(:\d+)?$/.test(String(req.headers['x-forwarded-host']))))
    )
      return reply.code(403).send();
    const origin = req.headers.origin;
    if (origin && origin !== (local ? 'http://' : 'https://') + host) return reply.code(403).send();
    // Seule exception : le retour d'une page d'autorisation OAuth, protégé par son état à usage unique.
    const oauthReturn = req.method === 'GET' && req.url.startsWith('/api/connexions/retour?');
    if (req.headers['sec-fetch-site'] === 'cross-site' && !oauthReturn) return reply.code(403).send();
    // Deux routes reçoivent autre chose que du JSON, même origine exigée : les photos de produits, et le
    // fichier qu'une page demande pendant la prise en main.
    const type = req.headers['content-type'] ?? '';
    const file =
      !!origin &&
      ((req.url.startsWith('/api/photos?') && /^image\/(?:jpeg|png|webp)$/.test(type)) ||
        (req.url.startsWith('/api/navigateur/fichier?') && /^(?:image\/(?:jpeg|png|webp)|application\/pdf)$/.test(type)));
    if (req.method === 'POST' && !file && !req.headers['content-type']?.startsWith('application/json')) return reply.code(415).send();
    if (expected && !timingSafeEqual(expected, digest(req.headers.authorization ?? '')))
      return reply.header('www-authenticate', 'Basic realm="Bureau"').code(401).send();
    reply.header('X-Frame-Options', 'DENY').header('Referrer-Policy', 'no-referrer');
    if (req.url.startsWith('/api/')) reply.header('Cache-Control', 'no-store');
  });
  // Compression (gzip/brotli) : la première image arrive plus vite, surtout depuis un VPS.
  await app.register(fastifyCompress, { global: true });
  await app.register(fastifyWebsocket, { options: { maxPayload: 64 * 1024 } });

  const demo = companies.demo;
  app.get('/api/health', async () => ({ ok: true, version: opts.version ?? null, demo: demo.info() }));
  /** Premier lancement : ce qui manque, puis comment l'obtenir. Seul le Mac lui-même peut agir. */
  app.get('/api/depart', async () => ({
    version: opts.version ?? null,
    installee: process.env.BUREAU_APP === '1',
    prenom: companies.registry.shareholder(),
    ...(opts.setup ? await opts.setup.state() : { claude: null, gpt: null, login: 'non' as const, browser: 'pret' as const }),
    subscriptions: companies.subscriptions,
  }));
  app.post('/api/depart', async (req, reply) => {
    const action = (req.body as { action?: string } | null)?.action;
    if (action === 'claude' || action === 'gpt') opts.setup?.connect(action);
    else if (action === 'annuler') opts.setup?.cancelLogin();
    else if (action === 'navigateur') opts.setup?.installBrowser();
    else return reply.code(400).send();
    return { ok: true };
  });
  /** Une mise à jour s'installe quand rien n'est en cours : bureaux fermés, aucun appel ni prise en main. */
  app.get('/api/repos', async () => {
    const wanted = maj.demande;
    maj.demande = null;
    return { repos: companies.real().every((e) => e.resting), demande: wanted };
  });
  /** L'app du Mac dit quelle version est prête ou gardée de côté ; l'interface demande de s'en servir. */
  const maj: { prete: string | null; precedente: string | null; demande: 'installer' | 'revenir' | null } = { prete: null, precedente: null, demande: null };
  app.get('/api/maj', async () => ({ version: opts.version ?? null, prete: maj.prete, precedente: maj.precedente }));
  app.post('/api/maj', async (req, reply) => {
    const parsed = MajSchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send();
    Object.assign(maj, parsed.data);
    return { ok: true };
  });

  const quiet = () => companies.real()[0]?.state.quiet ?? [22, 8];
  const clients = new Set<() => void>();
  const info = (e: Engine) => {
    const providers = [...new Set([...e.team, ...(e.state.arrivals ?? [])].map(providerOf))];
    return {
      ...e.info(),
      archive: e.readonly,
      providers,
      connection: providers.includes('claude') && !companies.claude() ? opts.setup?.connection('claude') : null,
      gptConnection: providers.includes('gpt') && !companies.gpt() ? opts.setup?.connection('gpt') : null,
      mac: clients.size > 0,
      quiet: quiet(),
    };
  };
  /** La company visée par une requête : `?company=`, et l'ancien lien `?source=claude` vers l'archive. */
  const target = (q: unknown) => {
    const { company, source } = (q ?? {}) as { company?: string; source?: string };
    return company ?? (source === 'claude' ? 'essai-reunion' : 'demo');
  };

  app.get('/api/companies', async () => ({ companies: companies.cards(), structures: companies.registry.structures() }));
  app.get<{ Params: { id: string } }>('/api/companies/:id/vignette', async (req, reply) => {
    const v = companies.registry.vignette(req.params.id);
    if (!v) return reply.code(404).send();
    return reply.header('content-type', 'image/jpeg').header('cache-control', 'no-store').send(Buffer.from(v.data, 'base64'));
  });
  /** L'interface envoie une image réduite de la scène affichée. Rien d'autre n'est accepté. */
  app.post<{ Params: { id: string }; Body: { data?: string } }>(
    '/api/companies/:id/vignette',
    { bodyLimit: 200000 },
    async (req, reply) => {
      const data = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]{100,180000})$/.exec(req.body?.data ?? '')?.[1];
      if (!data || !companies.live(req.params.id)) return reply.code(400).send();
      companies.registry.setVignette(companies.live(req.params.id)!.company.id, data);
      return { ok: true };
    },
  );
  /** Une company qui ne s'ouvre plus après une mise à jour : remettre la copie faite juste avant. */
  app.post<{ Params: { id: string } }>('/api/companies/:id/restaurer', async (req, reply) => {
    try {
      companies.restore(req.params.id);
      return { ok: true };
    } catch {
      return reply.code(409).send({ error: 'Aucune copie lisible. Rien n’a été modifié.' });
    }
  });
  app.get('/api/requests', async () => companies.requests());
  app.get('/api/structures', async () => companies.structures());
  app.put<{ Params: { id: string } }>('/api/structures/:id', async (req, reply) => {
    try {
      if (hasSecret(req.body)) throw new Error();
      return companies.registry.updateStructure(req.params.id, req.body);
    } catch {
      return reply.code(400).send({ error: 'Structure refusée. Vérifie les champs.' });
    }
  });
  /** Note de l'agent administratif : un tour de modèle, lancé seulement à la demande d'Ayoub. */
  app.post<{ Params: { id: string } }>('/api/structures/:id/note', async (req, reply) => {
    const s = companies.registry.structure(req.params.id);
    if (!s || s.demo || s.form !== 'micro') return reply.code(409).send({ error: 'Aucune note : structure de démonstration ou forme non gérée en V1.' });
    await opts.setup?.refresh();
    const agent = companies.administrator(s.id);
    const expected = (req.body as { model?: string } | null)?.model;
    if (!companies.subscriptions[providerOf(agent)] || (expected && expected !== agent.model))
      return reply.code(409).send({ error: 'Abonnement indisponible ou modifié. Vérifie le modèle de la note.' });
    companies.adminNote(s.id).catch(() => app.log.warn('Échec de la note administrative'));
    return reply.code(202).send({ ok: true });
  });
  app.get('/api/actionnaire', async () => ({ look: companies.registry.look(), prenom: companies.registry.shareholder(), ...companies.subscriptions }));
  app.post('/api/actionnaire', async (req, reply) => {
    try {
      const body = (req.body ?? {}) as { look?: unknown; prenom?: unknown };
      if (body.prenom !== undefined) return { prenom: companies.registry.setShareholder(body.prenom) };
      return { look: companies.registry.setLook(body.look) };
    } catch {
      return reply.code(400).send({ error: 'Apparence refusée.' });
    }
  });
  /** Parcours de création : la demande complète, revalidée par le serveur. */
  app.post('/api/companies', { bodyLimit: 400000 }, async (req, reply) => {
    try {
      await opts.setup?.refresh();
      const company =
        req.body && typeof req.body === 'object' && 'guided' in req.body
          ? await companies.foundGuided(req.body)
          : companies.found(req.body);
      return { id: company.id };
    } catch (e) {
      if (e instanceof FoundationUnavailable) return reply.code(503).send({ error: e.message });
      const secret = e instanceof Error && e.message === 'Secret détecté';
      return reply.code(400).send({
        error: secret
          ? 'Un mot de passe, un code ou une clé a été repéré. Retire-le : aucun secret ne passe par le parcours.'
          : 'Création refusée. Vérifie les champs.',
      });
    }
  });

  app.register(async (scope) => {
    scope.get('/api/mac', { websocket: true }, (socket) => {
      const update = () => {
        if (socket.readyState !== socket.OPEN) return;
        const [from, to] = quiet();
        const night = companies
          .real()
          .flatMap((e) => e.events())
          .filter((e) => e.type === 'action.done' && Date.parse(e.at) > Date.now() - 10 * 3600000).length;
        socket.send(JSON.stringify({ requests: companies.requests().map(({ id, at }) => ({ id, at })), night, from, to, awake: companies.real().some((e) => e.awake) }));
      };
      const test = () => {
        if (socket.readyState === socket.OPEN) socket.send(JSON.stringify({ test: true }));
      };
      clients.add(test);
      companies.on('changed', update);
      // L'heure d'ouverture passe et un long tour dure sans rien écrire : l'app du Mac doit le savoir.
      const minute = setInterval(update, 60000);
      update();
      socket.on('close', () => {
        clients.delete(test);
        companies.off('changed', update);
        clearInterval(minute);
      });
    });
  });
  app.post('/api/mac', async (_req, reply) => {
    if (!clients.size) return reply.code(409).send();
    for (const test of clients) test();
    return { ok: true };
  });
  app.get('/api/engine', async (req, reply) => {
    const e = companies.engine(target(req.query));
    if (!e) return reply.code(404).send();
    await opts.setup?.refresh();
    return info(e);
  });
  app.post('/api/engine', async (req, reply) => {
    const e = companies.engine(target(req.query));
    if (!e || e.readonly) return reply.code(409).send({ error: 'Archive ou démo : aucune commande.' });
    try {
      const body = req.body as { type?: string };
      // Le silence de nuit appartient au Mac : il vaut pour toutes les companies.
      if (body?.type === 'quiet') for (const other of companies.real()) other.command(body);
      else e.command(body);
      if (!companies.engine(e.company.id)) return { abandoned: true };
      companies.emit('changed', e.company.id);
      return info(e);
    } catch {
      return reply.code(409).send({ error: 'Commande refusée. Vérifie le direct, les limites et les champs.' });
    }
  });

  /**
   * Brancher un service : par OAuth (la page d'autorisation du service s'ouvre dans le navigateur
   * d'Ayoub), par une clé saisie dans un champ protégé, ou sans compte. La clé va droit au coffre :
   * elle ne passe ni par le journal, ni par une commande du moteur, ni par le modèle.
   */
  app.post('/api/services', { bodyLimit: 32000 }, async (req, reply) => {
    const e = companies.engine(target(req.query));
    if (!e || e.readonly) return reply.code(409).send({ error: 'Archive ou démo : aucun service.' });
    const body = (req.body ?? {}) as { service?: unknown; url?: unknown; name?: unknown; key?: unknown; fields?: unknown; retour?: unknown };
    const str = (v: unknown, max: number) => (typeof v === 'string' && v.length <= max ? v : undefined);
    const origin = req.headers.origin ?? 'http://' + req.headers.host;
    const fields = Object.fromEntries(
      Object.entries(body.fields && typeof body.fields === 'object' ? body.fields : {}).flatMap(([k, v]) => (typeof v === 'string' && v.length <= 300 ? [[k.slice(0, 40), v]] : [])),
    );
    try {
      // La plateforme a renvoyé vers une adresse que ce navigateur n'atteint pas : Ayoub colle l'adresse obtenue.
      const back = str(body.retour, 4000);
      if (back) {
        const q = new URL(back).searchParams;
        await companies.finishService(q.get('state') ?? '', q.get('code') ?? '');
        return { ok: true };
      }
      return await e.connectService(
        { service: str(body.service, 80), url: str(body.url, 500), name: str(body.name, 60), key: str(body.key, 20000), fields },
        origin + '/api/connexions/retour',
      );
    } catch (err) {
      app.log.warn({ err: err instanceof Error ? err.message.slice(0, 120) : 'service' }, 'connexion de service');
      return reply.code(409).send({ error: 'Connexion impossible. Vérifie le service, la clé ou ta connexion.' });
    }
  });
  /** Photos de produits : déposées ici, envoyées à la boutique par un employé, avec l'accord d'Ayoub. */
  app.addContentTypeParser(/^image\/(?:jpeg|png|webp)$/, { parseAs: 'buffer', bodyLimit: 10 * 1024 * 1024 }, (_req, body, done) => done(null, body));
  app.get('/api/photos', async (req, reply) => {
    const e = companies.engine(target(req.query));
    if (!e || e.readonly) return reply.code(409).send();
    return { photos: companies.photos.list(e.company.id) };
  });
  app.post('/api/photos', { bodyLimit: 10 * 1024 * 1024 }, async (req, reply) => {
    const e = companies.engine(target(req.query));
    const name = (req.query as { name?: string }).name;
    if (!e || e.readonly || !Buffer.isBuffer(req.body) || !name || name.length > 200) return reply.code(409).send();
    try {
      return { photo: companies.photos.add(e.company.id, name, req.body) };
    } catch {
      return reply.code(400).send({ error: 'Photo refusée : JPG, PNG ou WEBP, 10 Mo au plus.' });
    }
  });
  /** Fiche du titulaire : écrite au coffre, jamais relue. L'app sait seulement quels champs sont remplis. */
  app.get('/api/titulaire', async (req, reply) => {
    const e = companies.engine(target(req.query));
    if (!e || e.readonly) return reply.code(409).send();
    return { remplis: companies.holderFields(e.company.id) };
  });
  app.post('/api/titulaire', { bodyLimit: 8000 }, async (req, reply) => {
    const e = companies.engine(target(req.query));
    if (!e || e.readonly) return reply.code(409).send();
    try {
      return { remplis: companies.setHolder(e.company.id, req.body) };
    } catch {
      return reply.code(400).send({ error: 'Fiche refusée. Vérifie les champs.' });
    }
  });
  /** Un fichier que la page demande pendant la prise en main : il va à la page, et n'est écrit nulle part. */
  app.addContentTypeParser('application/pdf', { parseAs: 'buffer', bodyLimit: 10 * 1024 * 1024 }, (_req, body, done) => done(null, body));
  app.post('/api/navigateur/fichier', { bodyLimit: 10 * 1024 * 1024 }, async (req, reply) => {
    const e = companies.engine(target(req.query));
    const name = (req.query as { name?: string }).name;
    if (!e?.browser?.control || !Buffer.isBuffer(req.body) || !name || name.length > 200) return reply.code(409).send();
    try {
      await e.browser.attachFile({ name, mimeType: String(req.headers['content-type']), buffer: req.body });
      return { ok: true };
    } catch {
      return reply.code(409).send({ error: 'La page n’attend aucun fichier.' });
    }
  });
  app.get('/api/connexions/retour', async (req, reply) => {
    const q = req.query as { code?: string; state?: string; error?: string };
    const page = (title: string, text: string) =>
      reply
        .type('text/html; charset=utf-8')
        .send(
          `<!doctype html><html lang="fr"><meta charset="utf-8"><title>${title}</title><body style="font-family:system-ui;background:#0b0e1a;color:#f1ecf7;display:grid;place-items:center;height:100vh;margin:0"><div style="text-align:center"><h1>${title}</h1><p>${text}</p></div></body></html>`,
        );
    if (!q.code || !q.state) return page('Connexion annulée', 'Le service n’a pas donné son accord. Tu peux fermer cet onglet.');
    try {
      await companies.finishService(q.state, q.code);
      return page('Connexion faite', 'Tu peux fermer cet onglet et revenir à Bureau.');
    } catch {
      return page('Connexion impossible', 'Relance la connexion depuis Bureau. Tu peux fermer cet onglet.');
    }
  });

  app.get('/api/demo', async () => demo.info());

  /** DÉMO : recommencer la journée, ou l'afficher déjà terminée ; test de charge à 8 agents. */
  app.post<{ Body: { mode?: DemoMode; extras?: boolean } }>('/api/demo', async (req) => {
    const body = req.body ?? {};
    const mode: DemoMode = body.mode === 'complete' ? 'complete' : 'live';
    demo.start({ mode, extras: typeof body.extras === 'boolean' ? body.extras : demo.extras });
    return demo.info();
  });

  interface ClientMessage {
    type: 'subscribe';
    runId?: string | null;
    afterSeq?: number;
  }

  /**
   * Direct : le client s'abonne avec le dernier événement reçu ; le serveur renvoie ce qui
   * manque, puis chaque nouvel événement et l'horloge du journal.
   */
  app.register(async (scope) => {
    scope.get('/api/live', { websocket: true }, (socket, req) => {
      const live = companies.live(target(req.query));
      if (!live) {
        socket.close(1008);
        return;
      }
      let subscribed = false;
      const send = (msg: unknown) => {
        if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(msg));
      };
      const hello = (resume: { runId?: string | null; afterSeq?: number } | null) => {
        const same = !!resume && resume.runId === live.runId;
        send({
          type: 'hello',
          reset: !same,
          runId: live.runId,
          company: live.company,
          events: live.events(same ? (resume?.afterSeq ?? 0) : 0),
          clock: live.clock(),
        });
        subscribed = true;
      };
      const onEvents = (events: BureauEvent[], clock: DemoClock) => {
        if (subscribed)
          send({
            type: 'events',
            runId: live.runId,
            events,
            clock,
            company: events.some((e) => e.type === 'company.founded') ? live.company : undefined,
          });
      };
      const onReset = () => {
        if (subscribed) hello(null);
      };
      live.on('events', onEvents);
      live.on('reset', onReset);
      const abandoned = () => socket.close(1008, 'abandon');
      live.on('abandon', abandoned);
      const tick = setInterval(() => {
        if (subscribed) send({ type: 'clock', runId: live.runId, clock: live.clock() });
      }, 2000);
      socket.on('message', (raw: Buffer) => {
        let msg: ClientMessage;
        try {
          msg = JSON.parse(raw.toString()) as ClientMessage;
        } catch {
          return;
        }
        if (msg.type === 'subscribe') hello({ runId: msg.runId ?? null, afterSeq: Number(msg.afterSeq) || 0 });
      });
      socket.on('close', () => {
        live.off('events', onEvents);
        live.off('reset', onReset);
        live.off('abandon', abandoned);
        clearInterval(tick);
      });
    });
  });
  /**
   * Navigateur d'une company : l'écran arrive en images JPEG, l'état en JSON. Les clics et la
   * saisie d'Ayoub ne sont acceptés que pendant sa prise en main, et ne sont écrits nulle part.
   */
  app.register(async (scope) => {
    scope.get('/api/navigateur', { websocket: true }, (socket, req) => {
      const e = companies.engine(target(req.query));
      const b = e?.browser;
      if (!e || !b || e.readonly) {
        socket.close(1008);
        return;
      }
      const state = () => {
        if (socket.readyState === socket.OPEN) socket.send(JSON.stringify({ type: 'state', ...b.info() }));
      };
      // Une image à la fois : une connexion lente saute des images plutôt que d'accumuler du retard.
      const frame = (f: { data: Buffer }) => {
        if (socket.readyState === socket.OPEN && socket.bufferedAmount < 256 * 1024) socket.send(f.data, { binary: true });
      };
      b.on('state', state);
      b.on('frame', frame);
      state();
      if (b.frame) frame(b.frame);
      socket.on('message', (raw: Buffer, binary: boolean) => {
        if (binary || !b.control || raw.length > 4096) return;
        let msg: unknown;
        try {
          msg = JSON.parse(raw.toString());
        } catch {
          return;
        }
        const parsed = ControlInputSchema.safeParse(msg);
        if (parsed.success) void b.input(parsed.data).catch(() => undefined);
      });
      socket.on('close', () => {
        b.off('state', state);
        b.off('frame', frame);
      });
    });
  });
  return app;
}
