/**
 * Publie une version : contrôles, échantillon de compatibilité, apps Intel et Apple signées et
 * notarisées, puis envoi sur GitHub en brouillon. Rien n'arrive chez personne tant que le brouillon n'est pas publié.
 *   npm version patch --no-git-tag-version   puis   npm run publier
 * Prérequis, une seule fois (voir docs/developpement.md, « Publier une version ») : le certificat Developer ID, le
 * profil de notarisation « bureau » et le jeton GitHub « Bureau versions », tous dans le trousseau.
 */
import { execFileSync } from 'node:child_process';
import { openAsBlob, readFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { mergeManifests, PUCES, type Puce } from './puces.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
const run = (cmd: string, args: string[]) => execFileSync(cmd, args, { cwd: root, stdio: 'inherit' });
const read = (cmd: string, args: string[]) => execFileSync(cmd, args, { cwd: root, encoding: 'utf8' }).trim();
const stop = (why: string): never => {
  console.error('\n✗ ' + why + '\n');
  process.exit(1);
};
const { version } = JSON.parse(readFileSync(root + 'package.json', 'utf8')) as { version: string };

process.env.BUREAU_VERSIONS ??= 'ayoub-laar/bureau';
process.env.APPLE_KEYCHAIN_PROFILE ??= 'bureau';
try {
  // Lu au moment de publier, jamais affiché.
  process.env.GH_TOKEN ??= read('/usr/bin/security', ['find-generic-password', '-s', 'Bureau versions', '-w']);
} catch {
  stop('Le jeton GitHub manque dans le trousseau. Voir « Publier une version » dans docs/developpement.md.');
}
if (!read('/usr/bin/security', ['find-identity', '-v', '-p', 'codesigning']).includes('Developer ID Application')) stop('Le certificat « Developer ID Application » n’est pas dans le trousseau.');
if (read('git', ['status', '--porcelain'])) stop('Des changements ne sont pas commités.');
if (read('git', ['tag', '--list', 'v' + version])) stop(`La version ${version} existe déjà. Lance d’abord : npm version patch --no-git-tag-version`);

run('npm', ['run', 'typecheck']);
// L'échantillon de cette version, puis tous les tests : chaque version passée doit encore s'ouvrir.
run(process.execPath, ['scripts/echantillon.ts']);
run('npm', ['test']);
const sample = `server/src/__tests__/versions/${version}.json`;
if (read('git', ['status', '--porcelain'])) {
  run('git', ['add', sample]);
  if (read('git', ['status', '--porcelain']) !== 'A  ' + sample) stop('Les contrôles ont modifié d’autres fichiers que l’échantillon.');
  run('git', ['commit', '-m', `Version ${version} : échantillon de compatibilité`]);
}
// Les deux apps d'abord, l'envoi ensuite : une construction ratée ne laisse rien sur GitHub.
const out = (puce: Puce) => `${root}build/versions-${puce}/`;
for (const puce of PUCES) {
  rmSync(out(puce), { recursive: true, force: true });
  run(process.execPath, ['scripts/app.ts', '--arch', puce, '--publier']);
}
// Un seul fichier de version pour tous les Macs : chacun y prend l'archive de sa puce.
const manifest = mergeManifests(readFileSync(out('x64') + 'latest-mac.yml', 'utf8'), readFileSync(out('arm64') + 'latest-mac.yml', 'utf8'));
if (!manifest.startsWith(`version: ${version}\n`)) stop('Le fichier de version ne décrit pas la version ' + version + '.');
const files = PUCES.flatMap((puce) => ['dmg', 'dmg.blockmap', 'zip', 'zip.blockmap'].map((ext) => ({ name: `Bureau-${version}-${puce}.${ext}`, dir: out(puce) })));

const github = (url: string, init: RequestInit = {}) =>
  fetch(url, { ...init, headers: { authorization: 'Bearer ' + process.env.GH_TOKEN, 'user-agent': 'bureau', accept: 'application/vnd.github+json', ...init.headers } });
const api = `https://api.github.com/repos/${process.env.BUREAU_VERSIONS}/releases`;
const link = (puce: Puce) => `https://github.com/${process.env.BUREAU_VERSIONS}/releases/download/v${version}/Bureau-${version}-${puce}.dmg`;
const created = await github(api, {
  method: 'POST',
  body: JSON.stringify({
    tag_name: 'v' + version,
    name: 'Bureau ' + version,
    draft: true,
    body: `| Ton Mac | Télécharger |
| --- | --- |
| Puce Apple (M1, M2, M3…) | **[Bureau pour puce Apple](${link('arm64')})** |
| Processeur Intel | **[Bureau pour Intel](${link('x64')})** |

Pour savoir lequel choisir : menu Pomme → À propos de ce Mac. Ouvrir ensuite le fichier et glisser Bureau dans Applications. Il faut macOS 13 ou plus récent et un abonnement ChatGPT ou Claude.`,
  }),
});
if (!created.ok) stop(`GitHub refuse le brouillon (${created.status}). Le jeton a peut-être expiré.`);
const draft = (await created.json()) as { id: number; upload_url: string };
const send = async (name: string, body: Blob) => {
  console.log(`  envoi de ${name} (${Math.max(1, Math.round(body.size / 1e6))} Mo)`);
  const r = await github(draft.upload_url.replace(/\{.*$/, '') + '?name=' + name, { method: 'POST', body, headers: { 'content-type': 'application/octet-stream' } });
  if (!r.ok) throw new Error(`${name} : GitHub répond ${r.status}`);
};
try {
  for (const f of files) await send(f.name, await openAsBlob(f.dir + f.name));
  // En dernier : sans ce fichier, aucun Mac installé ne voit la version.
  await send('latest-mac.yml', new Blob([manifest]));
} catch (e) {
  // Jamais de brouillon incomplet : il pourrait être publié par erreur.
  await github(`${api}/${draft.id}`, { method: 'DELETE' }).catch(() => undefined);
  stop(`L’envoi a échoué (${(e as Error).message}). Le brouillon est retiré : relance npm run publier.`);
}
run('git', ['tag', 'v' + version]);
console.log(`\n✓ Bureau ${version} est sur GitHub, en brouillon, pour Intel et puce Apple. Relis-le, puis publie-le : les Macs installés le recevront dans l’heure.\n`);
