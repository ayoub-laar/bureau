import { spawn } from 'node:child_process';
import { lookup as resolve } from 'node:dns';
import { request as http } from 'node:http';
import { request as https } from 'node:https';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type LookupFunction } from 'node:net';
import { brotliDecompressSync, gunzipSync, inflateSync } from 'node:zlib';
import { query } from '@anthropic-ai/claude-agent-sdk';
import { MODEL_INFO } from '@bureau/shared';
import { claudeBinary, claudeEnvironment } from '../claude.ts';
import { ToolError, type McpLink, type UpstreamTool } from './local-mcp.ts';
import { publicHost } from './web.ts';

/**
 * Recherche web sans Docker, pour un Mac où rien n'est installé. La recherche passe par l'outil
 * de Claude, avec l'abonnement de l'utilisateur : un petit tour Haiku par recherche. Les pages se
 * lisent directement, sans modèle. Mêmes outils et mêmes bornes que sharp-search, dont les
 * lectures passent mieux les vérifications anti-robot.
 */
const MAX_BYTES = 3_000_000;
const PAGE = 6000;

/** Refuse une adresse privée au moment même de la connexion : un nom de domaine peut y mener. */
const guarded: LookupFunction = (hostname, options, done) => {
  resolve(hostname, { ...options, all: true }, (error, found) => {
    const list = Array.isArray(found) ? found : [];
    if (error || !list.length) return done(error ?? new Error('Adresse inconnue'), '', 4);
    if (!list.every((a) => publicHost('http://' + (a.family === 6 ? `[${a.address}]` : a.address)))) return done(new Error('Adresse privée refusée'), '', 4);
    if (options.all) (done as unknown as (e: null, all: typeof list) => void)(null, list);
    else done(null, list[0]!.address, list[0]!.family);
  });
};

function get(url: string, signal?: AbortSignal): Promise<{ status: number; type: string; location?: string; body: Buffer }> {
  return new Promise((ok, ko) => {
    const u = new URL(url);
    const req = (u.protocol === 'https:' ? https : http)(
      u,
      {
        lookup: guarded,
        signal,
        timeout: 15000,
        headers: { 'user-agent': 'Mozilla/5.0 (compatible; Bureau)', accept: 'text/html,text/plain,application/json;q=0.8', 'accept-language': 'fr,en;q=0.7', 'accept-encoding': 'gzip, br, deflate' },
      },
      (res) => {
        const parts: Buffer[] = [];
        let size = 0;
        res.on('data', (d: Buffer) => {
          size += d.length;
          if (size > MAX_BYTES) req.destroy(new Error('Page trop lourde'));
          else parts.push(d);
        });
        res.on('error', ko);
        res.on('end', () => {
          try {
            const raw = Buffer.concat(parts);
            const how = res.headers['content-encoding'];
            const limit = { maxOutputLength: MAX_BYTES * 3 };
            const body = how === 'gzip' ? gunzipSync(raw, limit) : how === 'br' ? brotliDecompressSync(raw, limit) : how === 'deflate' ? inflateSync(raw, limit) : raw;
            ok({ status: res.statusCode ?? 0, type: res.headers['content-type'] ?? '', location: res.headers.location, body });
          } catch (e) {
            ko(e as Error);
          }
        });
      },
    );
    req.on('timeout', () => req.destroy(new Error('Délai dépassé')));
    req.on('error', ko);
    req.end();
  });
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', euro: '€', laquo: '«', raquo: '»', rsquo: '’', lsquo: '‘', hellip: '…', ndash: '–', mdash: '—', eacute: 'é', egrave: 'è', ecirc: 'ê', agrave: 'à', acirc: 'â', ccedil: 'ç', ocirc: 'ô', ucirc: 'û', icirc: 'î' };
const decode = (s: string) =>
  s.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|(\w+));/gi, (m, d?: string, x?: string, n?: string) => {
    const code = d ? Number(d) : x ? parseInt(x, 16) : 0;
    return code ? (code <= 0x10ffff ? String.fromCodePoint(code) : m) : (ENTITIES[(n ?? '').toLowerCase()] ?? m);
  });

/** Une page web réduite à son texte : titres, listes et liens gardés, scripts et menus écartés. */
export function toText(html: string, base: string) {
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1];
  const main = /<(main|article)\b[^>]*>([\s\S]*)<\/\1>/i.exec(html)?.[2];
  const text = (main && main.length > 500 ? main : html)
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|noscript|svg|template|head|nav|footer|iframe)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<h([1-6])\b[^>]*>/gi, (_m, n: string) => '\n\n' + '#'.repeat(Number(n)) + ' ')
    .replace(/<li\b[^>]*>/gi, '\n- ')
    .replace(/<a\b[^>]*?href="([^"#][^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_m, href: string, label: string) => {
      const inner = label.replace(/<[^>]+>/g, ' ').trim();
      try {
        const u = new URL(decode(href), base);
        return inner && /^https?:$/.test(u.protocol) ? `[${inner}](${u.href})` : inner;
      } catch {
        return inner;
      }
    })
    .replace(/<(?:br|\/p|\/div|\/tr|\/h[1-6]|\/section)\b[^>]*>/gi, '\n')
    .replace(/<\/t[dh]>/gi, ' | ')
    .replace(/<[^>]+>/g, ' ');
  const body = decode(text)
    .split('\n')
    .map((l) => l.replace(/[ \t ]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return (title ? '# ' + decode(title).replace(/\s+/g, ' ').trim() + '\n\n' : '') + body;
}

export async function readPage(url: string, offset: number, signal?: AbortSignal) {
  let at = url;
  for (let i = 0; i < 6; i++) {
    if (!publicHost(at)) throw new ToolError('Adresse refusée.');
    const r = await get(at, signal).catch((e: Error) => {
      if (signal?.aborted) throw e;
      throw new ToolError('Page injoignable.');
    });
    if (r.status >= 300 && r.status < 400 && r.location) {
      at = new URL(r.location, at).href;
      continue;
    }
    if (r.status >= 400) throw new ToolError(`La page répond ${r.status}.`);
    if (!/^(?:text\/|application\/(?:json|xhtml|xml))/.test(r.type)) throw new ToolError('Ce n’est pas une page de texte.');
    const charset = /charset=["']?([\w-]+)/i.exec(r.type)?.[1] ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(r.body.subarray(0, 2048).toString('latin1'))?.[1] ?? 'utf-8';
    let raw: string;
    try {
      raw = new TextDecoder(charset).decode(r.body);
    } catch {
      raw = r.body.toString('utf8');
    }
    const text = /html/i.test(r.type) ? toText(raw, at) : raw;
    if (!text.trim()) throw new ToolError('Page vide : elle demande sans doute un vrai navigateur.');
    const part = text.slice(offset, offset + PAGE);
    return part + (offset + PAGE < text.length ? `\n\n[Use offset=${offset + PAGE} to continue]` : '');
  }
  throw new ToolError('Trop de redirections.');
}

/** Résultats bruts de l'outil de Claude, dans la forme que Bureau lit déjà pour sharp-search. */
export function formatHits(results: unknown, limit: number) {
  const hits = (Array.isArray(results) ? results : []).flatMap((r: { content?: { title?: string; url?: string; snippet?: string }[] } | string) =>
    typeof r === 'object' && Array.isArray(r.content) ? r.content : [],
  );
  const seen = new Set<string>();
  return hits
    .filter((h) => h.title && h.url && publicHost(h.url) && !seen.has(h.url) && seen.add(h.url))
    .slice(0, limit)
    .map((h, i) => `${i + 1}. ${h.title!.replace(/\s+/g, ' ')}\n   ${h.url}${h.snippet ? '\n   ' + h.snippet.replace(/\s+/g, ' ').slice(0, 300) : ''}`)
    .join('\n');
}

export async function claudeSearch(q: string, limit: number, signal?: AbortSignal) {
  const cwd = mkdtempSync(join(tmpdir(), 'bureau-recherche-'));
  const control = new AbortController();
  const abort = () => control.abort();
  signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(abort, 45000);
  try {
    const session = query({
      prompt: `Lance une seule recherche web avec exactement cette requête, puis réponds « ok » : ${JSON.stringify(q)}`,
      options: {
        cwd,
        model: MODEL_INFO.haiku.id,
        env: claudeEnvironment(),
        pathToClaudeCodeExecutable: claudeBinary(),
        abortController: control,
        systemPrompt: 'Tu lances la recherche demandée, une fois, sans la modifier. Tu ne fais rien d’autre.',
        tools: ['WebSearch'],
        settingSources: [],
        settingsDelivery: 'initialize',
        settings: { disableAllHooks: true },
        strictMcpConfig: true,
        canUseTool: async (name, input) =>
          name === 'WebSearch' ? { behavior: 'allow', updatedInput: { ...(input as object), query: q } } : { behavior: 'deny', message: 'Outil indisponible' },
        persistSession: false,
        maxTurns: 3,
        maxBudgetUsd: 0.2,
        spawnClaudeCodeProcess: ({ command, args, cwd: dir, env }) => {
          const proc = spawn(command, args, { cwd: dir, env, stdio: 'pipe' });
          control.signal.addEventListener('abort', () => proc.kill('SIGKILL'), { once: true });
          return proc;
        },
      },
    });
    for await (const event of session) {
      if (event.type === 'user' && event.tool_use_result && typeof event.tool_use_result === 'object') {
        const out = formatHits((event.tool_use_result as { results?: unknown }).results, limit);
        // Les résultats suffisent : la phrase de conclusion du modèle ne sert à rien.
        if (out) return out;
      }
      if (event.type === 'result') break;
    }
    throw new ToolError('Aucun résultat.');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
    control.abort();
    rmSync(cwd, { recursive: true, force: true });
  }
}

const TOOLS: UpstreamTool[] = ['search', 'fetch'].map((name) => ({ name, annotations: { readOnlyHint: true } }));
/** Les deux outils de la recherche web, sans conteneur. */
export class ClaudeWeb implements McpLink {
  async tools() {
    return TOOLS;
  }
  call(name: string, args: Record<string, unknown>, signal?: AbortSignal) {
    if (name === 'search') return claudeSearch(String(args.query), Number(args.limit ?? 8), signal);
    if (name === 'fetch') return readPage(String(args.url), Number(args.offset ?? 0), signal);
    return Promise.reject(new ToolError('Outil inconnu.'));
  }
  async close() {}
}
