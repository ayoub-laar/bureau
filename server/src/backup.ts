import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { SAFE_ID } from './registry.ts';

/**
 * Une mise à jour ne touche jamais aux données sans copie. Au premier démarrage d'une nouvelle
 * version, tout est copié avant que le code n'ouvre quoi que ce soit. Le profil du navigateur
 * n'est pas copié : au pire, il faut se reconnecter à un site.
 */
const KEEP = 5;
const VERSION = 'version.json';
const COPIES = 'sauvegardes/';

/** Copie cohérente d'une base, même avec un journal WAL en attente, puis relue. */
function copyBase(from: string, to: string) {
  const db = new DatabaseSync(from);
  try {
    db.prepare('VACUUM INTO ?').run(to);
  } finally {
    db.close();
  }
  const copy = new DatabaseSync(to, { readOnly: true });
  try {
    if (String(copy.prepare('PRAGMA integrity_check').get()?.integrity_check) !== 'ok') throw new Error('Copie illisible');
  } finally {
    copy.close();
  }
}
const bases = (dir: string) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.sqlite')) : []);

export function lastVersion(dir: string): string | null {
  try {
    return String((JSON.parse(readFileSync(dir + VERSION, 'utf8')) as { version: unknown }).version);
  } catch {
    return null;
  }
}
/** Les copies, de la plus récente à la plus ancienne. Leur nom porte la date et la version d'avant. */
export function backups(dir: string) {
  return existsSync(dir + COPIES)
    ? readdirSync(dir + COPIES)
        .filter((n) => /^\d{8}T\d{9}Z-v[\w.-]+$/.test(n))
        .sort()
        .reverse()
    : [];
}

/**
 * À appeler avant d'ouvrir les données. Si la copie échoue (disque plein), rien n'est ouvert :
 * l'erreur remonte, et les données restent telles que la version d'avant les a laissées.
 */
export function prepareData(dir: string, version: string, now = new Date()): { from: string | null; backup: string | null } {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const from = lastVersion(dir);
  let backup: string | null = null;
  // Des données sans version viennent d'avant les mises à jour : elles se copient aussi.
  if (from !== version && existsSync(dir + 'registre.sqlite')) {
    const name = now.toISOString().replace(/[-:.]/g, '') + '-v' + (from ?? 'ancienne').replace(/[^\w.-]/g, '');
    const target = dir + COPIES + name;
    const partial = target + '.partielle';
    rmSync(partial, { recursive: true, force: true });
    mkdirSync(partial + '/companies', { recursive: true, mode: 0o700 });
    for (const f of bases(dir)) copyBase(dir + f, partial + '/' + f);
    for (const f of bases(dir + 'companies')) {
      // Une company déjà abîmée ne doit pas empêcher de copier les autres : elle est copiée telle quelle.
      try {
        copyBase(dir + 'companies/' + f, partial + '/companies/' + f);
      } catch {
        rmSync(partial + '/companies/' + f, { force: true });
        for (const suffix of ['', '-wal', '-shm'])
          if (existsSync(dir + 'companies/' + f + suffix)) cpSync(dir + 'companies/' + f + suffix, partial + '/companies/' + f + suffix);
      }
    }
    if (existsSync(dir + 'photos')) cpSync(dir + 'photos', partial + '/photos', { recursive: true });
    renameSync(partial, target);
    backup = name;
    for (const old of backups(dir).slice(KEEP)) rmSync(dir + COPIES + old, { recursive: true, force: true });
  }
  writeFileSync(dir + VERSION, JSON.stringify({ version, at: now.toISOString() }), { mode: 0o600 });
  return { from, backup };
}

/** La copie la plus récente où cette company figure. */
export function backupOf(dir: string, id: string) {
  return SAFE_ID.test(id) ? (backups(dir).find((n) => existsSync(dir + COPIES + n + '/companies/' + id + '.sqlite')) ?? null) : null;
}
/** Remet la dernière copie d'une company. Son fichier actuel est gardé de côté, jamais effacé. */
export function restore(dir: string, id: string, now = new Date()) {
  const name = backupOf(dir, id);
  if (!name) throw new Error('Aucune copie');
  const file = dir + 'companies/' + id + '.sqlite';
  const aside = dir + 'mises-de-cote/' + now.toISOString().replace(/[-:.]/g, '') + '/';
  mkdirSync(aside, { recursive: true, mode: 0o700 });
  for (const suffix of ['', '-wal', '-shm']) if (existsSync(file + suffix)) renameSync(file + suffix, aside + id + '.sqlite' + suffix);
  cpSync(dir + COPIES + name + '/companies/' + id + '.sqlite', file);
  return name;
}
