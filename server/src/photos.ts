import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SAFE_ID } from './registry.ts';

const MAX = 10 * 1024 * 1024;
/** Le contenu fait foi, pas l'extension ni l'en-tête du navigateur. */
function kind(b: Uint8Array) {
  const hex = Buffer.from(b.subarray(0, 12)).toString('latin1');
  if (hex.startsWith('\xff\xd8\xff')) return { type: 'image/jpeg', ext: '.jpg' };
  if (hex.startsWith('\x89PNG\r\n\x1a\n')) return { type: 'image/png', ext: '.png' };
  if (hex.startsWith('RIFF') && hex.slice(8, 12) === 'WEBP') return { type: 'image/webp', ext: '.webp' };
  return null;
}

/** Photos de produits déposées par l'actionnaire : un dossier par company, sur le Mac. */
export class Photos {
  private dir: string;
  constructor(dir: string) {
    this.dir = dir;
  }
  private folder(company: string) {
    if (!SAFE_ID.test(company)) throw new Error('Company refusée');
    return join(this.dir, company);
  }
  list(company: string) {
    const folder = this.folder(company);
    return existsSync(folder) ? readdirSync(folder).filter((n) => /\.(?:jpg|png|webp)$/.test(n)).sort() : [];
  }
  add(company: string, name: string, data: Uint8Array) {
    const k = kind(data);
    if (!k || data.length > MAX) throw new Error('Photo refusée : JPG, PNG ou WEBP, 10 Mo au plus');
    const folder = this.folder(company);
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    const base = name.replace(/\.[a-z0-9]+$/i, '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase().slice(0, 60) || 'photo';
    let file = base + k.ext;
    for (let i = 2; existsSync(join(folder, file)); i++) file = `${base}-${i}${k.ext}`;
    writeFileSync(join(folder, file), data, { mode: 0o600 });
    return file;
  }
  /** Seul un nom de la liste se lit : aucun chemin venu d'un modèle ne touche le disque. */
  read(company: string, name: string) {
    if (!this.list(company).includes(name)) return null;
    const file = join(this.folder(company), name);
    if (!statSync(file).isFile()) return null;
    const data = readFileSync(file);
    const k = kind(data);
    return k ? { data, type: k.type } : null;
  }
  forget(company: string) {
    rmSync(this.folder(company), { recursive: true, force: true });
  }
}
