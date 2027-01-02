import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import fastifyStatic from '@fastify/static';
import { buildApp } from './app.ts';
import { DemoEngine } from './demo.ts';
import { Companies } from './companies.ts';
import { Claude } from './claude.ts';
import { Codex } from './codex.ts';
import { Essai } from './essai.ts';
import { bundledSearch, WebConnector } from './connectors/web.ts';
import { LocalMcp } from './connectors/local-mcp.ts';
import { Vault } from './vault.ts';
import { ClaudeWeb } from './connectors/claude-web.ts';
import { prepareData } from './backup.ts';
import { Setup } from './setup.ts';

const HOST = '127.0.0.1';
// L'app installée range ses données hors d'elle-même (`BUREAU_DATA`) : une mise à jour la remplace en entier.
const dir = process.env.BUREAU_DATA ?? fileURLToPath(new URL('../../data/', import.meta.url));
const version = String((JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string }).version);
process.umask(0o077);
mkdirSync(dir, { recursive: true, mode: 0o700 });
// Le trousseau appartient au Mac. Le secret ne passe ni en argument, ni dans l'environnement du SDK.
const auth =
  process.env.BUREAU_TAILSCALE || process.env.BUREAU_AUTH === '1'
    ? execFileSync('/usr/bin/security', ['find-generic-password', '-s', 'Bureau accès privé', '-a', 'ayoub', '-w'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim()
    : undefined;
if (auth !== undefined && auth.length < 16) throw new Error('Configuration d’accès invalide');
const claude = new Claude();
const codex = new Codex();
const setup = new Setup({ claude: () => claude.check(), gpt: () => codex.check() });
await setup.refresh();
const PORT = Number(process.env.PORT ?? 8787);
const webDist = fileURLToPath(new URL('../../web/dist/', import.meta.url));

const demo = new DemoEngine();
demo.start({ mode: process.env.DEMO_MODE === 'complete' ? 'complete' : 'live', extras: false });
// ESSAI SANS MODÈLE : réponses écrites d'avance, seulement avec un dossier de données à part.
const essai = process.env.BUREAU_ESSAI === '1';
if (essai && !process.env.BUREAU_DATA) throw new Error('BUREAU_ESSAI exige BUREAU_DATA, hors du journal réel.');
if (essai) console.warn('Essai sans modèle : réponses écrites d’avance, aucune n’est réelle.');
// Recherche web : seulement pour de vrais tours. Le serveur d'essai ne sort pas du Mac.
// Livrée avec l'app, ou assemblée par `scripts/recherche.ts`. Sans elle, le conteneur Docker.
const search = essai
  ? null
  : bundledSearch(process.env.BUREAU_RECHERCHE ?? fileURLToPath(new URL(`../../build/recherche-${process.arch}`, import.meta.url)), dir + 'recherche');
const web = essai ? undefined : new WebConnector(search ? new LocalMcp(search) : undefined, undefined, () =>
  setup.connection('claude') === null ? new ClaudeWeb() : undefined,
);
void web?.check();
// Une nouvelle version copie les données avant de les ouvrir. Sans copie possible, elle ne démarre pas.
const { from, backup } = prepareData(dir, version);
if (backup) console.log(`Bureau ${version}, après ${from ?? 'une version ancienne'} : données copiées dans ${backup}.`);
const companies = new Companies({
  dir,
  demo,
  provider: essai ? new Essai() : { claude, gpt: codex },
  web,
  claude: () => setup.connection('claude') === null || (essai && setup.connection('gpt') !== null),
  gpt: () => setup.connection('gpt') === null,
  // Le coffre est créé au premier secret : la clé principale reste dans le trousseau du Mac.
  vault: new Vault(dir + 'coffre.sqlite'),
  // Navigateur piloté, sur le Mac. En essai, il n'ouvre qu'une page publique fixe et ce qu'Ayoub y fait.
  browsers: true,
});
const app = await buildApp(companies, { auth, domain: process.env.BUREAU_TAILSCALE, version, setup });

app.get('/api/comparison', async () => {
  const path = dir + 'comparaison.json';
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null;
});

if (existsSync(webDist)) {
  await app.register(fastifyStatic, { root: webDist });
  app.setNotFoundHandler((req, reply) => {
    if (req.url.startsWith('/api/') || req.url.startsWith('/assets/')) return reply.code(404).send({ error: 'not_found' });
    return reply.sendFile('index.html');
  });
} else {
  app.log.info("web/dist introuvable : en développement, l'interface est servie par Vite.");
}

await app.listen({ host: HOST, port: PORT });

companies.startLoops();
for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.once(signal, () => {
    demo.stop();
    companies.shutdown();
    setup.close();
    void app.close();
    // Les journaux sont fermés : un programme qui traîne ne doit pas laisser un moteur actif derrière l'app.
    setTimeout(() => process.exit(0), 5000).unref();
  });
