import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

/**
 * Échantillons de compatibilité : les données telles que chaque version publiée les a écrites.
 * Un fichier par version, jamais modifié ensuite. Toute nouvelle version doit les ouvrir en entier.
 */
export const SAMPLES = fileURLToPath(new URL('./versions/', import.meta.url));
interface Table { sql: string[]; rows: Record<string, Record<string, unknown>[]> }
export interface Sample { version: string; files: Record<string, Table> }
export const samples = () => {
  try {
    return readdirSync(SAMPLES).filter((f) => f.endsWith('.json')).sort();
  } catch {
    return [];
  }
};
export const readSample = (name: string) => JSON.parse(readFileSync(SAMPLES + name, 'utf8')) as Sample;

/** Vide une base dans un objet lisible, pour la garder dans git. */
export function dump(file: string): Table {
  const db = new DatabaseSync(file, { readOnly: true });
  const master = db.prepare("SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL ORDER BY CASE type WHEN 'table' THEN 0 ELSE 1 END, name").all();
  const rows = Object.fromEntries(master.filter((m) => m.type === 'table').map((m) => [String(m.name), db.prepare(`SELECT * FROM ${String(m.name)}`).all().map((r) => ({ ...r }))]));
  db.close();
  return { sql: master.map((m) => String(m.sql)), rows };
}
/** Recrée les bases de l'échantillon dans un dossier neuf. */
export function unpack(sample: Sample, dir: string) {
  mkdirSync(dir + 'companies', { recursive: true });
  for (const [name, t] of Object.entries(sample.files)) {
    const db = new DatabaseSync(dir + name);
    // Les tables d'abord, puis les lignes, puis les déclencheurs qui interdisent toute modification.
    for (const sql of t.sql.filter((s) => /^CREATE TABLE/i.test(s))) db.exec(sql);
    for (const [table, rows] of Object.entries(t.rows))
      for (const r of rows) {
        const keys = Object.keys(r);
        db.prepare(`INSERT INTO ${table}(${keys.join(',')}) VALUES(${keys.map(() => '?').join(',')})`).run(...(Object.values(r) as string[]));
      }
    for (const sql of t.sql.filter((s) => !/^CREATE TABLE/i.test(s))) db.exec(sql);
    db.close();
  }
}
export function save(sample: Sample) {
  mkdirSync(SAMPLES, { recursive: true });
  writeFileSync(SAMPLES + sample.version + '.json', JSON.stringify(sample, null, 1) + '\n');
}
