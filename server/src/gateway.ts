import { createServer, type IncomingMessage } from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import type { Call } from './provider.ts';

/**
 * Passerelle d'un tour GPT : un serveur MCP local, ouvert le temps d'un seul tour, qui ne
 * liste que les outils que le moteur autorise pour ce tour. Le jeton change à chaque tour et
 * voyage par variable d'environnement, jamais dans la ligne de commande. Aucune autre machine
 * ne la joint.
 */
export async function openGateway(c: Pick<Call, 'search' | 'method' | 'tools'>) {
  const token = randomBytes(24).toString('base64url');
  const expected = Buffer.from('Bearer ' + token);
  const calls: string[] = [];
  const answer = (text: string) => ({ content: [{ type: 'text' as const, text: text.slice(0, 8000) }] });
  const authorized = (req: IncomingMessage) => {
    const got = Buffer.from(String(req.headers.authorization ?? ''));
    return got.length === expected.length && timingSafeEqual(got, expected);
  };
  const server = createServer(async (req, res) => {
    if (req.url !== '/mcp' || !authorized(req) || req.headers.origin) {
      res.writeHead(401).end();
      return;
    }
    const mcp = new McpServer({ name: 'bureau', version: '1.0.0' });
    mcp.registerTool(
      'recherche',
      {
        description: 'Retrouver un fait ancien dans le journal de la company',
        inputSchema: { terme: z.string().min(3).max(80) },
        annotations: { readOnlyHint: true, openWorldHint: false },
      },
      async ({ terme }) => {
        calls.push('recherche');
        return answer(c.search(terme));
      },
    );
    mcp.registerTool(
      'methode',
      {
        description: 'Lire une méthode de ta fiche par son identifiant',
        inputSchema: { id: z.string().max(80) },
        annotations: { readOnlyHint: true, openWorldHint: false },
      },
      async ({ id }) => {
        calls.push('methode');
        return answer(c.method(id));
      },
    );
    for (const t of c.tools ?? [])
      mcp.registerTool(
        t.name,
        { description: t.description, inputSchema: t.input, annotations: { readOnlyHint: t.read, openWorldHint: true } },
        async (input) => {
          calls.push(t.name);
          return answer(await t.run(input as Record<string, unknown>));
        },
      );
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on('close', () => {
      void transport.close();
      void mcp.close();
    });
    try {
      await mcp.connect(transport);
      await transport.handleRequest(req, res);
    } catch {
      if (!res.headersSent) res.writeHead(500).end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('passerelle');
  return {
    url: `http://127.0.0.1:${address.port}/mcp`,
    token,
    calls,
    close: () =>
      new Promise<void>((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}
