/**
 * Une version sert les deux familles de Mac : Intel (`x64`) et puce Apple (`arm64`).
 * Chaque Mac installé lit le même `latest-mac.yml` et y choisit son archive : celle dont le nom
 * contient « arm64 » sur une puce Apple, l'autre sur un Mac Intel (electron-updater, `MacUpdater`).
 */
import { accessSync, closeSync, constants, cpSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';

export type Puce = 'x64' | 'arm64';
export const PUCES: Puce[] = ['x64', 'arm64'];

/** Codex et son hôte d'outils, sans les bibliothèques de conversation vocale inutilisées. */
export function copyCodex(source: string, app: string, arch: Puce, wrapper: string) {
  const triple = (arch === 'arm64' ? 'aarch64' : 'x86_64') + '-apple-darwin';
  const vendor = join(source, 'node_modules/@openai/codex-darwin-' + arch, 'vendor', triple);
  for (const path of ['codex-package.json', 'bin/codex', 'bin/codex-code-mode-host'])
    cpSync(join(vendor, path), join(app, 'server/codex', path));
  cpSync(wrapper, join(app, 'server/bin/codex-bureau.sh'));
}

export function verifyCodex(app: string) {
  for (const file of ['bin/codex-bureau.sh', 'codex/bin/codex', 'codex/bin/codex-code-mode-host'])
    accessSync(join(app, 'server', file), constants.X_OK);
}

/** Réunit les deux fichiers de version. L'archive Intel reste en tête : c'est elle que décrit `path`. */
export function mergeManifests(intel: string, apple: string) {
  const parts = (text: string, puce: Puce) => {
    const m = /^version: (\S+)\nfiles:\n((?: {2}.*\n)+)path: /.exec(text);
    const urls = [...(m?.[2] ?? '').matchAll(/^ {2}- url: (\S+)$/gm)].map((u) => u[1]!);
    if (!m || !urls.some((u) => u.endsWith('.zip')) || urls.some((u) => !u.includes('-' + puce + '.'))) throw new Error(`Fichier de version ${puce} inattendu.`);
    return { version: m[1]!, files: m[2]! };
  };
  const a = parts(intel, 'x64');
  const b = parts(apple, 'arm64');
  if (a.version !== b.version) throw new Error(`Deux versions différentes : ${a.version} et ${b.version}.`);
  return intel.replace(a.files, () => a.files + b.files);
}

/** Les programmes d'un dossier qui ne tournent pas sur cette puce. Un seul suffit à casser l'app chez quelqu'un. */
export function wrongBinaries(dir: string, puce: Puce) {
  const cpu = { x64: 0x01000007, arm64: 0x0100000c }[puce];
  const wrong: string[] = [];
  for (const e of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!e.isFile()) continue;
    const path = join(e.parentPath, e.name);
    const head = Buffer.alloc(256);
    const fd = openSync(path, 'r');
    const size = readSync(fd, head, 0, head.length, 0);
    closeSync(fd);
    if (size < 32) continue;
    const magic = head.readUInt32BE(0);
    if (magic === 0xcffaedfe) {
      if (head.readUInt32LE(4) !== cpu) wrong.push(path);
    } else if (magic === 0xcafebabe && head.readUInt32BE(4) < 10) {
      // Programme universel : une tranche par puce. Au-delà de dix tranches, c'est une classe Java.
      const slices = Array.from({ length: head.readUInt32BE(4) }, (_, i) => head.readUInt32BE(8 + i * 20));
      if (!slices.includes(cpu)) wrong.push(path);
    }
  }
  return wrong;
}
