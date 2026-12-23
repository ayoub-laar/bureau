/**
 * Assemble la recherche web livrée avec l'app : sharp-search et SearXNG, avec leur propre Python,
 * sans Docker ni rien à installer. Chaque téléchargement est vérifié par son empreinte.
 *   node scripts/recherche.ts --arch x64     → build/recherche-x64
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const from = root + 'desktop/recherche/';
const cache = root + 'build/cache/';
type Source = { url: string; sha256: string };
const sources = JSON.parse(readFileSync(from + 'sources.json', 'utf8')) as { python: Record<string, Source>; deno: Record<string, Source>; searxng: Source; sharpSearch: Source };
const run = (cmd: string, args: string[], cwd = root, env: NodeJS.ProcessEnv = process.env) => execFileSync(cmd, args, { cwd, env, stdio: ['ignore', 'ignore', 'inherit'] });

async function download(s: Source, name: string) {
  mkdirSync(cache, { recursive: true });
  const file = cache + s.sha256.slice(0, 16) + '-' + name;
  if (!existsSync(file)) {
    const r = await fetch(s.url);
    if (!r.ok) throw new Error(`${name} : ${r.status}`);
    writeFileSync(file, Buffer.from(await r.arrayBuffer()));
  }
  if (createHash('sha256').update(readFileSync(file)).digest('hex') !== s.sha256) {
    rmSync(file);
    throw new Error(`${name} : l’empreinte ne correspond pas. Rien n’est utilisé.`);
  }
  return file;
}
/** Décompresse une archive dans un dossier neuf, sans son dossier racine. */
function unpack(file: string, to: string) {
  rmSync(to, { recursive: true, force: true });
  mkdirSync(to, { recursive: true });
  run('/usr/bin/tar', ['-xzf', file, '-C', to, '--strip-components', '1']);
}

export async function buildSearch(arch: 'x64' | 'arm64') {
  const out = `${root}build/recherche-${arch}/`;
  const stamp = createHash('sha256');
  for (const f of readdirSync(from).sort()) stamp.update(f).update(readFileSync(from + f));
  stamp.update(readFileSync(fileURLToPath(import.meta.url)));
  const version = stamp.digest('hex');
  if (existsSync(out + 'version') && readFileSync(out + 'version', 'utf8') === version) return out;
  const work = `${root}build/recherche-travail/`;
  rmSync(work, { recursive: true, force: true });
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });

  // Le Python du Mac visé, et celui du Mac qui construit pour s'en servir ici.
  unpack(await download(sources.python[arch]!, 'python.tar.gz'), out + 'python');
  unpack(await download(sources.python[process.arch]!, 'python.tar.gz'), work + 'python');
  const python = work + 'python/bin/python3.14';
  const lib = out + 'python/lib/python3.14/';
  for (const d of ['test', 'idlelib', 'tkinter', 'turtledemo', 'ensurepip', 'lib2to3', 'site-packages', 'config-3.14-darwin']) rmSync(lib + d, { recursive: true, force: true });
  for (const d of ['share', 'include']) rmSync(out + 'python/' + d, { recursive: true, force: true });
  for (const f of readdirSync(out + 'python/lib')) if (/^(?:tcl|tk|itcl|thread|lib(?:tcl|tk))/i.test(f)) rmSync(out + 'python/lib/' + f, { recursive: true, force: true });

  run(python, ['-m', 'pip', 'install', '--quiet', '--disable-pip-version-check', '--no-deps', '--no-compile', '--require-hashes', '--only-binary=:all:',
    '--platform', `macosx_13_0_${arch === 'x64' ? 'x86_64' : 'arm64'}`, '--python-version', '3.14', '--implementation', 'cp', '--abi', 'cp314', '--abi', 'abi3', '--abi', 'none',
    '--target', out + 'site', '--cache-dir', cache + 'pip', '-r', from + 'requirements.txt']);
  rmSync(out + 'site/bin', { recursive: true, force: true });

  unpack(await download(sources.searxng, 'searxng.tar.gz'), work + 'searxng');
  mkdirSync(out + 'searxng', { recursive: true });
  cpSync(work + 'searxng/searx', out + 'searxng/searx', { recursive: true });
  // Fichier de version que SearXNG génère pour ses propres paquets : sans lui, il appelle `git` au démarrage.
  const commit = sources.searxng.url.split('/').at(-1)!.slice(0, 9);
  writeFileSync(
    out + 'searxng/searx/version_frozen.py',
    `VERSION_STRING = "2026.11.23+${commit}"\nVERSION_TAG = "2026.11.23+${commit}"\nDOCKER_TAG = "2026.11.23-${commit}"\nGIT_URL = "https://github.com/searxng/searxng"\nGIT_BRANCH = "master"\n`,
  );
  unpack(await download(sources.sharpSearch, 'sharp-search.tar.gz'), work + 'sharp');
  mkdirSync(out + 'sharp', { recursive: true });
  for (const f of ['server.py', 'fetch.py']) cpSync(work + 'sharp/src/' + f, out + 'sharp/' + f);
  cpSync(work + 'sharp/searxng/settings.yml', out + 'settings.yml');
  for (const f of ['lancer.py', 'moteur.py', 'bac-a-sable.sb']) cpSync(from + f, out + f);

  // Les vérifications JavaScript s'exécutent dans un binaire Deno sans aucun droit, comme dans le conteneur.
  mkdirSync(work + 'deno', { recursive: true });
  run('/usr/bin/unzip', ['-q', '-o', await download(sources.deno[process.arch]!, 'deno.zip'), '-d', work + 'deno']);
  const env = { ...process.env, DENO_DIR: cache + 'deno' };
  run(work + 'deno/deno', ['install', '--frozen', '--quiet'], work + 'sharp/challenge', env);
  run(work + 'deno/deno', ['compile', '--quiet', '--frozen', '--no-prompt', '--target', `${arch === 'x64' ? 'x86_64' : 'aarch64'}-apple-darwin`,
    '--allow-env=WS_NO_BUFFER_UTIL,WS_NO_UTF_8_VALIDATE', '--v8-flags=--max-old-space-size=384', '--output', out + 'sharp/challenge', 'challenge.mjs'], work + 'sharp/challenge', env);

  // Les licences voyagent avec les programmes. SearXNG est sous AGPL : son code source complet est là, non modifié.
  mkdirSync(out + 'licences', { recursive: true });
  cpSync(work + 'searxng/LICENSE', out + 'licences/SearXNG-AGPL-3.0.txt');
  cpSync(work + 'sharp/LICENSE', out + 'licences/sharp-search-MIT.txt');
  // Compilé d'avance : rien ne s'écrit ensuite dans l'app, dont la signature doit rester intacte.
  run(python, ['-m', 'compileall', '-q', '-j', '0', '--invalidation-mode', 'unchecked-hash', out + 'python/lib', out + 'site', out + 'searxng', out + 'sharp']);
  writeFileSync(out + 'version', version);
  rmSync(work, { recursive: true, force: true });
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arch = process.argv.includes('--arch') ? process.argv[process.argv.indexOf('--arch') + 1] : process.arch;
  if (arch !== 'x64' && arch !== 'arm64') throw new Error('--arch x64 ou arm64');
  console.log(await buildSearch(arch));
}
