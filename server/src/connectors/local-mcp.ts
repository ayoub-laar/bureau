import { execFile } from 'node:child_process';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

/** Le service a répondu, mais l'outil a échoué (page introuvable, paramètre refusé…). */
export class ToolError extends Error {}

/** Un outil tel que le serveur MCP le décrit. */
export interface UpstreamTool {
  name: string;
  description?: string;
  inputSchema?: unknown;
  annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean };
}
/** Ce dont un connecteur a besoin d'un serveur MCP : lister ses outils et en appeler un. */
export interface McpLink {
  tools(): Promise<UpstreamTool[]>;
  call(name: string, args: Record<string, unknown>, signal?: AbortSignal): Promise<string>;
  close(): Promise<void>;
  /** Arrêt du moteur : ferme tout de suite, et rien ne redémarre ensuite. */
  stop?(): Promise<void>;
}

/** Environnement minimal : le serveur ne reçoit aucune clé du Mac. */
function environment() {
  const env: Record<string, string> = {};
  for (const k of ['PATH', 'HOME', 'USER', 'TMPDIR', 'LANG', 'DOCKER_HOST', 'DOCKER_CONTEXT'] as const) {
    const v = process.env[k];
    if (v) env[k] = v;
  }
  return env;
}

/**
 * Serveur MCP local, lancé par Bureau en sous-processus (stdio), par exemple dans un conteneur
 * Docker. Il démarre au premier appel, redémarre après une panne et s'arrête avec le moteur.
 */
export interface LocalSpec {
  command: string;
  args: string[];
  /** Conteneur à retirer à la fermeture. */
  container?: string;
  /** Remplace l'environnement minimal, pour un programme livré avec l'app. */
  env?: Record<string, string>;
  cwd?: string;
}
export class LocalMcp implements McpLink {
  private client?: Promise<Client>;
  private transport?: StdioClientTransport;
  private stopped = false;
  readonly spec: LocalSpec;
  private timeout: number;
  constructor(spec: LocalSpec, timeout = 40000) {
    this.spec = spec;
    this.timeout = timeout;
  }

  private connect() {
    if (this.stopped) return Promise.reject(new Error('Service arrêté'));
    this.client ??= (async () => {
      const transport = new StdioClientTransport({ command: this.spec.command, args: this.spec.args, env: this.spec.env ?? environment(), cwd: this.spec.cwd, stderr: 'ignore' });
      this.transport = transport;
      const client = new Client({ name: 'bureau', version: '1.0.0' });
      transport.onclose = () => {
        this.client = undefined;
      };
      await client.connect(transport, { timeout: 30000 });
      return client;
    })().catch((e: unknown) => {
      this.client = undefined;
      throw e;
    });
    return this.client;
  }

  async tools() {
    return (await (await this.connect()).listTools()).tools as UpstreamTool[];
  }

  async call(name: string, args: Record<string, unknown>, signal?: AbortSignal) {
    const client = await this.connect();
    const r = await client.callTool({ name, arguments: args }, undefined, { signal, timeout: this.timeout });
    const text = (Array.isArray(r.content) ? r.content : [])
      .flatMap((c: { type?: string; text?: string }) => (c.type === 'text' && c.text ? [c.text] : []))
      .join('\n');
    if (r.isError) throw new ToolError(text.slice(0, 200) || 'Erreur du service');
    return text;
  }

  /** Sans attendre la fin d'un démarrage ni d'une vérification : sinon celle-ci relançait le programme, et le moteur ne s'arrêtait jamais. */
  async stop() {
    this.stopped = true;
    await this.transport?.close().catch(() => undefined);
    await this.close();
  }

  async close() {
    const pending = this.client;
    this.client = undefined;
    const client = await pending?.catch(() => undefined);
    await client?.close().catch(() => undefined);
    // Un conteneur nommé est retiré même si son processus n'a pas rendu la main.
    if (this.spec.container) execFile('docker', ['rm', '-f', this.spec.container], { env: environment(), timeout: 5000 }, () => undefined);
  }
}
