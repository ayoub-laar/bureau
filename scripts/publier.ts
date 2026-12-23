/**
 * Publie une version : contrôles, échantillon de compatibilité, app Intel signée et notarisée, puis
 * envoi sur GitHub en brouillon. Rien n'arrive chez personne tant que le brouillon n'est pas publié.
 *   npm version patch --no-git-tag-version   puis   npm run publier
 * Prérequis, une seule fois (voir README, « Publier une version ») : le certificat Developer ID, le
 * profil de notarisation « bureau » et le jeton GitHub « Bureau versions », tous dans le trousseau.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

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
  stop('Le jeton GitHub manque dans le trousseau. Voir « Publier une version » dans le README.');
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
// Intel d'abord : c'est le Mac du premier essai. La version Apple Silicon viendra à l'étape 6.
// Le brouillon est créé d'avance : les envois en parallèle en créeraient chacun un.
const draft = await fetch(`https://api.github.com/repos/${process.env.BUREAU_VERSIONS}/releases`, {
  method: 'POST',
  headers: { authorization: 'Bearer ' + process.env.GH_TOKEN, 'user-agent': 'bureau', 'content-type': 'application/json' },
  body: JSON.stringify({
    tag_name: 'v' + version,
    name: 'Bureau ' + version,
    draft: true,
    body: `Télécharger **Bureau-${version}-x64.dmg**, l’ouvrir et glisser Bureau dans Applications. Il faut un Mac Intel, macOS 13 ou plus récent et un abonnement Claude.`,
  }),
});
if (!draft.ok) stop(`GitHub refuse le brouillon (${draft.status}). Le jeton a peut-être expiré.`);
run(process.execPath, ['scripts/app.ts', '--arch', 'x64', '--publier']);
run('git', ['tag', 'v' + version]);
console.log(`\n✓ Bureau ${version} est sur GitHub, en brouillon. Relis-le, puis publie-le : les Macs installés le recevront dans l’heure.\n`);
