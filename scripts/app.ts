/**
 * Construit l'app du Mac : `Bureau.app`, son image disque et l'archive des mises à jour.
 *   node scripts/app.ts --arch x64            app complète pour un Mac Intel
 *   node scripts/app.ts --arch arm64          app complète pour une puce Apple
 *   … --dossier                               l'app seule, sans image disque (essais)
 *   … --essai <dossier>                       app d'essai : ses données vont dans ce dossier, sans modèle
 *   … --publier                               notarisée, prête à envoyer (voir scripts/publier.ts)
 * Signature : le certificat « Developer ID Application » du trousseau s'il existe. Sinon, l'app
 * n'est bonne que pour des essais sur ce Mac.
 */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';
import { build, Platform, type Arch } from 'electron-builder';
import { copyCodex, verifyCodex, wrongBinaries } from './puces.ts';
import { buildSearch } from './recherche.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
const flag = (n: string) => process.argv.includes('--' + n);
const value = (n: string) => process.argv[process.argv.indexOf('--' + n) + 1];
const arch = flag('arch') ? value('arch') : process.arch;
if (arch !== 'x64' && arch !== 'arm64') throw new Error('--arch x64 ou arm64');
const pkg = JSON.parse(readFileSync(root + 'package.json', 'utf8')) as { version: string; devDependencies: Record<string, string> };
const installed = (name: string) => (JSON.parse(readFileSync(root + 'node_modules/' + name + '/package.json', 'utf8')) as { version: string }).version;
const version = flag('version') ? value('version')! : pkg.version;
const stage = `${root}build/app-${arch}/`;
const run = (cmd: string, args: string[], cwd = root) => execFileSync(cmd, args, { cwd, stdio: 'inherit' });
// Dépôt des versions, « propriétaire/nom ». Une adresse http sert aux essais de mise à jour sur ce Mac.
const releases = process.env.BUREAU_VERSIONS ?? '';

rmSync(stage, { recursive: true, force: true });
mkdirSync(stage, { recursive: true });
run('npm', ['run', 'build']);

// Le serveur tient en un fichier : le Node livré n'exécute pas de TypeScript rangé dans node_modules.
const external = ['playwright', '@anthropic-ai/claude-agent-sdk'];
const bundle = await rolldown({ input: root + 'server/src/index.ts', platform: 'node', external, tsconfig: false });
await bundle.write({ file: stage + 'server/src/index.mjs', format: 'esm', codeSplitting: false });
await bundle.close();

cpSync(root + 'web/dist', stage + 'web/dist', { recursive: true });
cpSync(root + 'shared/demo', stage + 'shared/demo', { recursive: true });
for (const f of ['main.mjs', 'updates.mjs', 'alerts.mjs', 'awake.mjs']) cpSync(root + 'desktop/' + f, stage + 'desktop/' + f);
for (const f of ['CREDITS.md', 'LICENSE']) if (existsSync(root + f)) cpSync(root + f, stage + f);
writeFileSync(
  stage + 'package.json',
  JSON.stringify(
    {
      name: 'bureau',
      productName: 'Bureau',
      version,
      description: 'Une entreprise d’agents IA, montrée en 3D.',
      author: 'Bureau',
      type: 'module',
      main: 'desktop/main.mjs',
      ...(flag('essai') ? { essai: value('essai') } : {}),
      // Où trouver la version Apple, si celle pour Intel est ouverte sur une puce Apple.
      ...(/^[\w.-]+\/[\w.-]+$/.test(releases) ? { versions: releases } : {}),
      dependencies: Object.fromEntries([...external, 'ws', 'electron-updater'].map((n) => [n, installed(n)])),
    },
    null,
    2,
  ),
);
// Les deux SDK lancent des programmes natifs. Le SDK Codex est dans le bundle, ses exécutables
// viennent du paquet de la même version, installé à part pour la puce visée.
const install = ['install', '--omit=dev', '--no-audit', '--no-fund', '--ignore-scripts', '--os=darwin', '--cpu=' + arch];
run('npm', install, stage);
const codexDir = `${root}build/codex-${arch}`;
run('npm', [...install, '--prefix', codexDir, '--no-save', '@openai/codex@' + installed('@openai/codex')]);
copyCodex(codexDir, stage, arch, root + 'server/bin/codex-bureau.sh');
cpSync(root + 'node_modules/@openai/codex-sdk/LICENSE', stage + 'server/codex/LICENSE');

const search = await buildSearch(arch);

const identities = execFileSync('/usr/bin/security', ['find-identity', '-v', '-p', 'codesigning'], { encoding: 'utf8' });
const official = /"(Developer ID Application: [^"]+)"/.exec(identities)?.[1];
const local = /"(Apple Development: [^"]+)"/.exec(identities)?.[1];
if (!official) console.warn('\n⚠ Pas de certificat « Developer ID Application » : cette app ne s’ouvrira que sur ce Mac.\n');
const [owner, repo] = releases.split('/');
const publish = releases.startsWith('http://127.0.0.1')
  ? { provider: 'generic' as const, url: releases }
  : owner && repo
    ? { provider: 'github' as const, owner, repo, releaseType: 'draft' as const }
    : null;
if (flag('publier') && flag('essai')) throw new Error('Une app d’essai ne se publie pas.');
if (flag('publier') && (!official || publish?.provider !== 'github')) throw new Error('Publier demande le certificat Developer ID et BUREAU_VERSIONS=propriétaire/dépôt.');

await build({
  targets: Platform.MAC.createTarget(flag('dossier') ? ['dir'] : flag('essai') ? ['zip'] : ['dmg', 'zip'], { x64: 1, arm64: 3 }[arch] as Arch),
  // Les deux apps partent ensemble, une fois construites : c'est `publier.ts` qui envoie.
  publish: 'never',
  config: {
    appId: 'app.bureau.mac',
    productName: 'Bureau',
    directories: { app: stage, output: root + 'build/versions-' + arch + (flag('essai') ? '-essai' : ''), buildResources: root + 'desktop' },
    electronVersion: installed('electron'),
    // Fichiers en clair : Codex, Claude et Playwright se lancent depuis le disque.
    asar: false,
    npmRebuild: false,
    // Copiée telle quelle avant la signature : les filtres d'electron-builder écarteraient le Python compilé.
    afterPack: async ({ appOutDir }) => {
      cpSync(search, appOutDir + '/Bureau.app/Contents/Resources/recherche', { recursive: true, verbatimSymlinks: true });
      verifyCodex(appOutDir + '/Bureau.app/Contents/Resources/app');
      const wrong = wrongBinaries(appOutDir + '/Bureau.app', arch);
      if (wrong.length) throw new Error(`Ces programmes ne tournent pas sur ${arch} :\n` + wrong.join('\n'));
    },
    files: ['**/*', '!**/*.{md,map,d.ts}', '!**/{test,tests,__tests__}/**'],
    artifactName: 'Bureau-${version}-${arch}.${ext}',
    publish,
    mac: {
      category: 'public.app-category.business',
      icon: existsSync(root + 'desktop/icon.png') ? root + 'desktop/icon.png' : undefined,
      // Electron 45 demande macOS 13.
      minimumSystemVersion: '13.0',
      identity: (official ?? local)?.replace(/^[^:]+: /, ''),
      type: official ? 'distribution' : 'development',
      hardenedRuntime: true,
      gatekeeperAssess: false,
      // Dans la recherche, seuls les vrais exécutables se signent. Les milliers de fichiers Python sont couverts par la signature de l'app.
      signIgnore: ['/Resources/recherche/(?!.*(?:\\.so|\\.dylib|/python3\\.14|/challenge)$)'],
      entitlements: root + 'desktop/entitlements.plist',
      entitlementsInherit: root + 'desktop/entitlements.plist',
      notarize: !!official && flag('publier'),
      extendInfo: { LSUIElement: false, NSMicrophoneUsageDescription: 'Bureau n’utilise pas le micro.' },
    },
    dmg: { title: 'Bureau ' + version, contents: [{ x: 150, y: 180 }, { x: 390, y: 180, type: 'link', path: '/Applications' }] },
  },
});
console.log('\nBureau ' + version + ' (' + arch + ') : build/versions-' + arch);
