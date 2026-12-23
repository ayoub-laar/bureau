/**
 * Envoie le code sur le dépôt public : un instantané de `main`, jamais son historique local.
 *   npm run pousser -- "Ce qui change"
 * Rien ne part si un secret ou un motif de `.prive` (fichier local, un motif par ligne) est trouvé
 * dans un fichier suivi, un nom de fichier ou le message.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const REPO = 'git@github.com:ayoub-laar/bureau.git';
const AUTHOR = { name: 'ayoub-laar', email: '47673254+ayoub-laar@users.noreply.github.com' };
const SECRET = /sk-ant-[\w-]{10,}|sk-[A-Za-z0-9]{30,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_\w{20,}|AKIA[A-Z0-9]{16}|xox[baprs]-[\w-]{10,}|AIza[\w-]{30,}|eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY-----\s+[A-Za-z0-9+/=]{40,}/;
const git = (args: string[], env: Record<string, string> = {}) =>
  execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28, env: { ...process.env, ...env } }).trim();
const stop = (why: string): never => {
  console.error('\n✗ Rien n’est parti. ' + why + '\n');
  process.exit(1);
};

const message = process.argv[2]?.trim() || stop('Il manque le message : npm run pousser -- "Ce qui change"');
if (!existsSync(root + '.prive')) stop('Le fichier `.prive` manque : sans lui, les informations personnelles ne sont pas contrôlées.');
if (git(['status', '--porcelain'])) stop('Des changements ne sont pas commités.');
if (git(['branch', '--show-current']) !== 'main') stop('Se placer sur main.');
const hidden = readFileSync(root + '.prive', 'utf8').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => new RegExp(l, 'iu'));
const check = (where: string, text: string) => {
  const found = SECRET.exec(text)?.[0] ?? hidden.map((p) => p.exec(text)?.[0]).find(Boolean);
  // Le motif trouvé ne s'affiche pas en entier : la sortie peut finir dans une conversation.
  if (found) stop(`${where} contient « ${found.slice(0, 6)}… ».`);
};
check('Le message', message);
const files = git(['ls-tree', '-r', '--name-only', '-z', 'HEAD']).split('\0').filter(Boolean);
for (const f of files) {
  if (/(?:^|\/)(?:data\/|\.env(?!\.example)|.*\.(?:sqlite|p12|cer|pem|p8|key)$)/.test(f)) stop(`Fichier interdit : ${f}`);
  check('Le nom ' + f, f);
  if (!/\.(?:jpe?g|png|webp|mp4|webm|woff2?|icns)$/i.test(f)) check(f, git(['show', 'HEAD:' + f]));
}

const head = git(['ls-remote', REPO, 'refs/heads/main']).split(/\s/)[0] ?? '';
if (head) git(['fetch', '--quiet', '--no-tags', REPO, 'refs/heads/main']);
const tree = git(['rev-parse', 'HEAD^{tree}']);
if (head && git(['rev-parse', head + '^{tree}']) === tree) stop('Le dépôt public est déjà à jour.');
const commit = git(['commit-tree', tree, ...(head ? ['-p', head] : []), '-m', message], {
  GIT_AUTHOR_NAME: AUTHOR.name, GIT_AUTHOR_EMAIL: AUTHOR.email, GIT_COMMITTER_NAME: AUTHOR.name, GIT_COMMITTER_EMAIL: AUTHOR.email,
});
if (process.argv.includes('--controle')) {
  console.log(`Contrôle passé : ${files.length} fichiers. Rien n’a été envoyé.`);
  process.exit(0);
}
// Jamais de `--force` : si le dépôt a avancé entre-temps, GitHub refuse et rien n'est écrasé.
git(['push', REPO, commit + ':refs/heads/main']);
console.log(`\n✓ ${files.length} fichiers envoyés : https://github.com/ayoub-laar/bureau\n`);
