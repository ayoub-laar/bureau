import { createHash, randomBytes } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport, StreamableHTTPError } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { ErrorCode, McpError } from '@modelcontextprotocol/sdk/types.js';
import { UnauthorizedError, type OAuthClientProvider } from '@modelcontextprotocol/sdk/client/auth.js';
import type { OAuthClientInformationMixed, OAuthClientMetadata, OAuthTokens } from '@modelcontextprotocol/sdk/shared/auth.js';
import { classify, defaultLevel, maskKeys, maskPersonal, type ServiceAuth, type ToolClass, type ToolLevel } from '@bureau/shared';
import type { Vault } from '../vault.ts';
import { NeedsReconnection, UncertainError, type ApiAdapter, type Reading, type Slot } from './adapter.ts';
import { ToolError, type UpstreamTool } from './local-mcp.ts';

/** Un outil d'un service branché, tel qu'Ayoub l'a validé. */
export interface ToolConf {
  name: string;
  description: string;
  schema: unknown;
  class: ToolClass;
  level: ToolLevel;
  /** Empreinte de la description : si le service la change, l'outil se coupe jusqu'à une nouvelle validation. */
  hash: string;
  approved: boolean;
}
/** Un service branché pour une company. Aucun secret ici : ils sont dans le coffre. */
export interface Connection {
  id: string;
  name: string;
  url: string;
  auth: ServiceAuth;
  tools: ToolConf[];
  state: 'connecte' | 'a-reconnecter';
  at: number;
  /** Ajouté par son adresse, en mode avancé. */
  custom?: boolean;
  /** La seule ressource que cette connexion atteint, par exemple le nom de la boutique. */
  resource?: string;
  /** Son identifiant chez le service : le nom affiché peut changer. */
  resourceId?: string;
}
export interface ServiceTarget {
  id: string;
  name: string;
  url: string;
  auth: ServiceAuth;
}

export function fingerprint(t: UpstreamTool) {
  return createHash('sha256')
    .update(JSON.stringify([t.name, t.description ?? '', t.inputSchema ?? null, t.annotations ?? null]))
    .digest('hex')
    .slice(0, 16);
}
/**
 * Outils d'un service : classés d'après leurs annotations puis leur verbe, avec un niveau
 * pré-rempli. Un outil déjà validé et inchangé garde sa validation et son niveau ; tout outil
 * nouveau ou modifié reste coupé jusqu'à Ayoub.
 */
export function toolsFrom(upstream: UpstreamTool[], previous: ToolConf[] = []): ToolConf[] {
  return upstream.map((t) => {
    const hash = fingerprint(t);
    const old = previous.find((p) => p.name === t.name);
    const kind = classify(t.name, t.annotations);
    return {
      name: t.name,
      description: (t.description ?? '').slice(0, 600),
      schema: t.inputSchema ?? { type: 'object' },
      class: kind,
      level: old && old.hash === hash ? old.level : defaultLevel(kind),
      hash,
      approved: !!old && old.hash === hash && old.approved,
    };
  });
}

/** Ce qu'un service rend au modèle : texte, sans clé, sans e-mail ni téléphone, borné. */
export function serviceText(result: { content?: unknown; structuredContent?: unknown }) {
  const parts = (Array.isArray(result.content) ? result.content : []).flatMap((c: { type?: string; text?: string }) =>
    c.type === 'text' && c.text ? [c.text] : [],
  );
  const text = parts.join('\n') || (result.structuredContent ? JSON.stringify(result.structuredContent) : '');
  return maskPersonal(maskKeys(text)).slice(0, 8000);
}

/**
 * Connexion OAuth d'un service, rangée dans le coffre : l'inscription du client et les jetons.
 * Le vérificateur PKCE ne vit qu'en mémoire, le temps de l'autorisation.
 */
class VaultOAuth implements OAuthClientProvider {
  verifier = '';
  readonly flow = randomBytes(18).toString('base64url');
  authorizeUrl?: URL;
  private vault: Vault;
  private owner: string;
  private connector: string;
  private redirect: string;
  constructor(vault: Vault, owner: string, connector: string, redirect?: string) {
    this.vault = vault;
    this.owner = owner;
    this.connector = connector;
    // Sans connexion en cours (après un redémarrage), on garde l'adresse du client déjà inscrit.
    this.redirect = redirect ?? this.read<{ redirect: string }>('client')?.redirect ?? 'http://127.0.0.1:8787/api/connexions/retour';
  }
  get redirectUrl() {
    return this.redirect;
  }
  get clientMetadata(): OAuthClientMetadata {
    return {
      client_name: 'Bureau',
      redirect_uris: [this.redirect],
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    };
  }
  state() {
    return this.flow;
  }
  private read<T>(name: string): T | undefined {
    const raw = this.vault.get(this.owner, this.connector, name);
    return raw ? (JSON.parse(raw) as T) : undefined;
  }
  clientInformation() {
    // Un client inscrit pour une autre adresse de retour (autre port, téléphone) se réinscrit.
    const saved = this.read<{ redirect: string; info: OAuthClientInformationMixed }>('client');
    return saved?.redirect === this.redirect ? saved.info : undefined;
  }
  saveClientInformation(info: OAuthClientInformationMixed) {
    this.vault.put(this.owner, this.connector, 'client', JSON.stringify({ redirect: this.redirect, info }));
  }
  tokens() {
    return this.read<OAuthTokens>('jetons');
  }
  saveTokens(tokens: OAuthTokens) {
    this.vault.put(this.owner, this.connector, 'jetons', JSON.stringify(tokens));
  }
  redirectToAuthorization(url: URL) {
    this.authorizeUrl = url;
  }
  saveCodeVerifier(v: string) {
    this.verifier = v;
  }
  codeVerifier() {
    return this.verifier;
  }
  invalidateCredentials(scope: 'all' | 'client' | 'tokens' | 'verifier' | 'discovery') {
    if (scope === 'all' || scope === 'client') this.vault.remove(this.owner, this.connector, 'client');
    if (scope === 'all' || scope === 'tokens') this.vault.remove(this.owner, this.connector, 'jetons');
  }
}

export { NeedsReconnection, UncertainError };

function safeAuthorize(u: URL) {
  return u.protocol === 'https:' || (u.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(u.hostname));
}
/** Le service a refusé l'appel avant de l'exécuter : outil inconnu, paramètre invalide, accès refusé. */
function refused(e: unknown) {
  if (e instanceof McpError) return [ErrorCode.ParseError, ErrorCode.InvalidRequest, ErrorCode.MethodNotFound, ErrorCode.InvalidParams].includes(e.code);
  return e instanceof StreamableHTTPError && !!e.code && e.code >= 400 && e.code < 500;
}

/**
 * Les services branchés, pour toutes les companies. Un client MCP par company et par service :
 * ses jetons sont ceux de la company, rangés dans le coffre sous `company:<id>`.
 */
export class ServiceHub {
  private vault: Vault;
  private clients = new Map<string, Promise<Client>>();
  private pending = new Map<string, { company: string; target: ServiceTarget; provider: VaultOAuth; transport: StreamableHTTPClientTransport; at: number }>();
  /** API officielles servies par un adaptateur relu, par identifiant de service. */
  private adapters: Record<string, ApiAdapter>;
  private apps = new Map<string, { company: string; target: ServiceTarget; at: number }>();

  constructor(vault: Vault, adapters: Record<string, ApiAdapter> = {}) {
    this.vault = vault;
    this.adapters = adapters;
  }
  private slot(company: string, id: string): Slot {
    const owner = this.owner(company);
    return { id: owner + '|' + id, company, get: (n) => this.vault.get(owner, id, n), put: (n, v) => this.vault.put(owner, id, n, v) };
  }
  private adapter(t: ServiceTarget) {
    return t.auth === 'app' ? this.adapters[t.id] : undefined;
  }
  private owner(company: string) {
    return 'company:' + company;
  }
  private transport(company: string, t: ServiceTarget, redirect?: string) {
    const url = new URL(t.url);
    if (t.auth === 'cle') {
      const key = this.vault.get(this.owner(company), t.id, 'cle');
      if (!key) throw new NeedsReconnection('Clé absente');
      return { transport: new StreamableHTTPClientTransport(url, { requestInit: { headers: { Authorization: 'Bearer ' + key } } }) };
    }
    if (t.auth === 'oauth') {
      const provider = new VaultOAuth(this.vault, this.owner(company), t.id, redirect);
      return { transport: new StreamableHTTPClientTransport(url, { authProvider: provider }), provider };
    }
    return { transport: new StreamableHTTPClientTransport(url) };
  }

  /**
   * Brancher un service. Une clé est rangée dans le coffre avant l'essai. Pour l'OAuth, la
   * réponse donne la page d'autorisation du service, à ouvrir dans le navigateur d'Ayoub.
   */
  async connect(company: string, t: ServiceTarget, opts: { redirect: string; key?: string; fields?: Record<string, string> }): Promise<{ authorize?: string; tools?: UpstreamTool[] }> {
    if (t.auth === 'app') {
      const adapter = this.adapter(t);
      if (!adapter) throw new Error('Service indisponible');
      this.prune();
      const flow = randomBytes(18).toString('base64url');
      const authorize = adapter.authorize(this.slot(company, t.id), opts.fields ?? {}, flow);
      this.apps.set(flow, { company, target: t, at: Date.now() });
      return { authorize };
    }
    if (t.auth === 'cle') {
      if (!opts.key || opts.key.trim().length < 8) throw new Error('Clé manquante');
      this.vault.put(this.owner(company), t.id, 'cle', opts.key.trim());
    }
    await this.drop(company, t.id);
    const { transport, provider } = this.transport(company, t, opts.redirect);
    const client = new Client({ name: 'bureau', version: '1.0.0' });
    try {
      await client.connect(transport, { timeout: 20000 });
    } catch (e) {
      if (e instanceof UnauthorizedError && provider?.authorizeUrl) {
        // Un serveur ajouté par son adresse choisit cette page : seule une page web sûre s'ouvre.
        if (!safeAuthorize(provider.authorizeUrl)) throw new Error('Page d’autorisation refusée');
        this.prune();
        this.pending.set(provider.flow, { company, target: t, provider, transport, at: Date.now() });
        return { authorize: provider.authorizeUrl.href };
      }
      if (t.auth === 'cle') this.vault.remove(this.owner(company), t.id, 'cle');
      throw new Error('Connexion refusée par le service');
    }
    const tools = (await client.listTools()).tools as UpstreamTool[];
    this.clients.set(company + '|' + t.id, Promise.resolve(client));
    return { tools };
  }

  /** Retour de la page d'autorisation : l'état doit correspondre à une connexion en cours. */
  async finish(flow: string, code: string): Promise<{ company: string; target: ServiceTarget; tools: UpstreamTool[]; resource?: string; resourceId?: string }> {
    const app = this.apps.get(flow);
    if (app) {
      this.apps.delete(flow);
      if (Date.now() - app.at > 30 * 60000) throw new Error('Connexion expirée');
      const adapter = this.adapter(app.target)!;
      const { resource, resourceId } = await adapter.finish(this.slot(app.company, app.target.id), code);
      return { company: app.company, target: app.target, tools: adapter.tools(), resource, resourceId };
    }
    const p = this.pending.get(flow);
    this.pending.delete(flow);
    if (!p || Date.now() - p.at > 10 * 60000) throw new Error('Connexion expirée');
    await p.transport.finishAuth(code);
    const { transport } = this.transport(p.company, p.target);
    const client = new Client({ name: 'bureau', version: '1.0.0' });
    await client.connect(transport, { timeout: 20000 });
    const tools = (await client.listTools()).tools as UpstreamTool[];
    this.clients.set(p.company + '|' + p.target.id, Promise.resolve(client));
    return { company: p.company, target: p.target, tools };
  }
  private prune() {
    for (const [k, p] of this.pending) if (Date.now() - p.at > 10 * 60000) this.pending.delete(k);
    for (const [k, p] of this.apps) if (Date.now() - p.at > 30 * 60000) this.apps.delete(k);
  }

  private client(company: string, t: ServiceTarget) {
    const key = company + '|' + t.id;
    let c = this.clients.get(key);
    if (!c) {
      c = (async () => {
        const { transport } = this.transport(company, t);
        const client = new Client({ name: 'bureau', version: '1.0.0' });
        try {
          await client.connect(transport, { timeout: 20000 });
        } catch (e) {
          if (e instanceof UnauthorizedError || e instanceof NeedsReconnection) throw new NeedsReconnection('Connexion expirée');
          throw e;
        }
        return client;
      })();
      c.catch(() => this.clients.delete(key));
      this.clients.set(key, c);
    }
    return c;
  }

  /** Les outils actuels du service, pour repérer un outil nouveau ou modifié. */
  async tools(company: string, t: ServiceTarget) {
    const adapter = this.adapter(t);
    if (adapter) return adapter.tools();
    return (await (await this.client(company, t)).listTools()).tools as UpstreamTool[];
  }

  /** Ce service a-t-il un capteur ? */
  senses(t: ServiceTarget) {
    return !!this.adapter(t)?.sense;
  }
  sense(company: string, t: ServiceTarget, o: { from: number; cursor: Record<string, number> }, signal?: AbortSignal): Promise<Reading> {
    return this.adapter(t)!.sense!(this.slot(company, t.id), o, signal);
  }

  /** Appeler un outil. Le texte rendu ne contient ni les secrets de la company, ni clé, ni e-mail, ni téléphone. */
  async call(company: string, t: ServiceTarget, name: string, args: Record<string, unknown>, signal?: AbortSignal) {
    const adapter = this.adapter(t);
    if (adapter) {
      const text = await adapter.call(this.slot(company, t.id), name, args, signal);
      // L'adaptateur choisit champ par champ ce qu'il rend : aucune donnée d'acheteur n'y figure.
      return this.vault.mask(maskKeys(text).slice(0, 8000), this.owner(company));
    }
    const client = await this.client(company, t).catch((e: unknown) => {
      if (e instanceof NeedsReconnection) throw e;
      throw new ToolError('Service injoignable : l’appel n’est pas parti.');
    });
    let result;
    try {
      result = await client.callTool({ name, arguments: args }, undefined, { signal, timeout: 45000 });
    } catch (e) {
      if (e instanceof UnauthorizedError || (e instanceof StreamableHTTPError && e.code === 401)) {
        await this.drop(company, t.id);
        throw new NeedsReconnection('Connexion expirée');
      }
      if (refused(e)) throw new ToolError('Appel refusé par le service.');
      await this.drop(company, t.id);
      throw new UncertainError('Réponse jamais reçue');
    }
    const text = this.vault.mask(serviceText(result as { content?: unknown; structuredContent?: unknown }), this.owner(company));
    if (result.isError) throw new ToolError(text.slice(0, 200) || 'Erreur du service');
    return text;
  }

  private async drop(company: string, id: string) {
    const key = company + '|' + id;
    const c = this.clients.get(key);
    this.clients.delete(key);
    const client = await c?.catch(() => undefined);
    await client?.close().catch(() => undefined);
  }
  /** Débrancher : le client se ferme et ses secrets quittent le coffre. */
  async disconnect(company: string, id: string) {
    await this.drop(company, id);
    this.vault.remove(this.owner(company), id);
  }
  async close() {
    for (const key of [...this.clients.keys()]) {
      const [company, id] = key.split('|') as [string, string];
      await this.drop(company, id);
    }
  }
}
