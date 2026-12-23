import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { HOLDER_PRIVATE } from '@bureau/shared';

const SERVICE = 'Bureau coffre';
const ACCOUNT = 'clé principale';

/**
 * Clé principale du coffre, dans le trousseau du Mac, créée au premier usage. Elle ne passe
 * jamais en argument d'un processus ni dans l'environnement : l'écriture se fait par l'entrée
 * standard de `security -i`.
 */
export function keychainKey(): Buffer {
  try {
    const stored = execFileSync('/usr/bin/security', ['find-generic-password', '-s', SERVICE, '-a', ACCOUNT, '-w'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    const key = Buffer.from(stored, 'base64');
    if (key.length === 32) return key;
  } catch {
    /* Pas encore de clé : on la crée. */
  }
  const key = randomBytes(32);
  const r = spawnSync('/usr/bin/security', ['-i'], {
    input: `add-generic-password -U -s "${SERVICE}" -a "${ACCOUNT}" -w "${key.toString('base64')}"\n`,
    stdio: ['pipe', 'ignore', 'ignore'],
    timeout: 10000,
  });
  if (r.status !== 0) throw new Error('Trousseau indisponible');
  return key;
}

/** Ce qu'on peut savoir d'un secret sans le lire. */
export interface SecretInfo {
  connector: string;
  name: string;
  updatedAt: string;
}

/**
 * Coffre des connecteurs : chaque secret est chiffré (AES-256-GCM) et lié à sa place
 * (propriétaire, connecteur, nom). Le propriétaire est une company ou une structure. Rien de
 * ce qui sort d'ici ne va au journal ni au modèle : seule la passerelle s'en sert.
 */
export class Vault {
  private db: DatabaseSync;
  private key?: Buffer;
  private source: () => Buffer;

  constructor(file: string, key: () => Buffer = keychainKey) {
    this.source = key;
    this.db = new DatabaseSync(file);
    this.db.exec(`CREATE TABLE IF NOT EXISTS secrets(
      owner TEXT NOT NULL, connector TEXT NOT NULL, name TEXT NOT NULL,
      iv BLOB NOT NULL, tag BLOB NOT NULL, data BLOB NOT NULL, updated TEXT NOT NULL,
      PRIMARY KEY(owner, connector, name))`);
  }
  private master() {
    return (this.key ??= this.source());
  }
  private static aad(owner: string, connector: string, name: string) {
    return Buffer.from(JSON.stringify([owner, connector, name]));
  }

  put(owner: string, connector: string, name: string, value: string) {
    if (!value || value.length > 20000) throw new Error('Secret refusé');
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.master(), iv);
    cipher.setAAD(Vault.aad(owner, connector, name));
    const data = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
    this.db
      .prepare('INSERT OR REPLACE INTO secrets VALUES(?, ?, ?, ?, ?, ?, ?)')
      .run(owner, connector, name, iv, cipher.getAuthTag(), data, new Date().toISOString());
  }

  /** Réservé à la passerelle, au moment d'appeler le service. */
  get(owner: string, connector: string, name: string): string | undefined {
    const row = this.db.prepare('SELECT iv, tag, data FROM secrets WHERE owner=? AND connector=? AND name=?').get(owner, connector, name);
    if (!row) return undefined;
    const decipher = createDecipheriv('aes-256-gcm', this.master(), row.iv as Uint8Array);
    decipher.setAAD(Vault.aad(owner, connector, name));
    decipher.setAuthTag(row.tag as Uint8Array);
    return Buffer.concat([decipher.update(row.data as Uint8Array), decipher.final()]).toString('utf8');
  }

  list(owner: string): SecretInfo[] {
    return this.db
      .prepare('SELECT connector, name, updated FROM secrets WHERE owner=? ORDER BY connector, name')
      .all(owner)
      .map((r) => ({ connector: String(r.connector), name: String(r.name), updatedAt: String(r.updated) }));
  }

  remove(owner: string, connector?: string, name?: string) {
    if (connector && name) this.db.prepare('DELETE FROM secrets WHERE owner=? AND connector=? AND name=?').run(owner, connector, name);
    else if (connector) this.db.prepare('DELETE FROM secrets WHERE owner=? AND connector=?').run(owner, connector);
    else this.db.prepare('DELETE FROM secrets WHERE owner=?').run(owner);
  }

  /** Masque les secrets d'un propriétaire dans un texte venu d'un service (réponse, erreur). */
  mask(text: string, owner: string) {
    const rows = this.db.prepare('SELECT connector, name FROM secrets WHERE owner=?').all(owner);
    if (!rows.length) return text;
    let out = text;
    for (const r of rows) {
      // Un prénom ou une ville masqués partout rendraient les textes illisibles, sans rien protéger.
      if (r.connector === 'titulaire' && !HOLDER_PRIVATE.includes(String(r.name))) continue;
      const value = this.get(owner, String(r.connector), String(r.name));
      if (value && value.length >= 6) out = out.split(value).join('•••');
    }
    return out;
  }

  close() {
    if (this.db.isOpen) this.db.close();
  }
}
