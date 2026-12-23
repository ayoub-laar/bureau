import { DatabaseSync } from 'node:sqlite';
import { CompanySchema, ShareholderLookSchema, ShareholderNameSchema, StructureSchema, type Company, type ShareholderLook, type Structure } from '@bureau/shared';

/** Identifiant sûr pour un nom de fichier : jamais de chemin. */
export const SAFE_ID = /^[a-z0-9][a-z0-9_-]{0,47}$/;

/** La structure fictive des journaux de démonstration et des archives. */
export const DEMO_STRUCTURE: Structure = StructureSchema.parse({
  id: 'str_demo',
  name: 'Structure de démonstration',
  holder: 'Démo',
  activity: 'vente',
  demo: true,
});

/**
 * Le registre : la liste des structures juridiques et des companies réelles, et les vignettes
 * de l'Accueil. Il ne contient aucun journal. Chaque company a son propre fichier SQLite.
 */
export class Registry {
  readonly db: DatabaseSync;
  constructor(file: string) {
    this.db = new DatabaseSync(file);
    this.db.exec(`
      PRAGMA journal_mode=WAL;
      CREATE TABLE IF NOT EXISTS structures(id TEXT PRIMARY KEY, body TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS companies(id TEXT PRIMARY KEY, body TEXT NOT NULL, created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS vignettes(id TEXT PRIMARY KEY, data TEXT NOT NULL, at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS admin_notes(id TEXT PRIMARY KEY, structure TEXT NOT NULL, body TEXT NOT NULL, at TEXT NOT NULL);
    `);
    this.db.prepare('INSERT OR IGNORE INTO structures VALUES(?, ?)').run(DEMO_STRUCTURE.id, JSON.stringify(DEMO_STRUCTURE));
  }
  structures(): Structure[] {
    return this.db
      .prepare('SELECT body FROM structures ORDER BY rowid')
      .all()
      .map((r) => StructureSchema.parse(JSON.parse(String(r.body))));
  }
  structure(id: string) {
    return this.structures().find((s) => s.id === id);
  }
  companies(): Company[] {
    return this.rows().flatMap((r) => (r.company ? [r.company] : []));
  }
  /** Companies dont la fiche ne se lit plus : elles restent au registre, et s'affichent comme telles. */
  damaged(): { id: string; name: string }[] {
    return this.rows().flatMap((r) => (r.company ? [] : [{ id: r.id, name: r.name }]));
  }
  private rows() {
    return this.db
      .prepare('SELECT id, body FROM companies ORDER BY created')
      .all()
      .map((r) => {
        const id = String(r.id);
        let raw: { name?: unknown } = {};
        try {
          raw = JSON.parse(String(r.body)) as { name?: unknown };
        } catch {
          /* fiche illisible */
        }
        const parsed = CompanySchema.safeParse(raw);
        return { id, name: typeof raw.name === 'string' ? raw.name : id, company: parsed.success ? parsed.data : undefined };
      });
  }
  addStructure(raw: unknown) {
    const s = StructureSchema.parse(raw);
    if (!SAFE_ID.test(s.id) || s.demo) throw new Error('Structure refusée');
    this.db.prepare('INSERT INTO structures VALUES(?, ?)').run(s.id, JSON.stringify(s));
    return s;
  }
  /** Une company réelle, rattachée à une structure existante. Jamais modifiée ensuite par ce chemin. */
  addCompany(raw: unknown, now = Date.now()) {
    const c = CompanySchema.parse(raw);
    if (!SAFE_ID.test(c.id) || c.kind !== 'reelle' || c.demo || !c.structureId || !this.structure(c.structureId)?.id)
      throw new Error('Company refusée');
    this.db.prepare('INSERT INTO companies VALUES(?, ?, ?)').run(c.id, JSON.stringify(c), now);
    return c;
  }
  /** Projection du fait company.founded. Le journal reste la source de vérité. */
  registerFoundation(company: Company) {
    const c = CompanySchema.parse(company);
    if (!c.guided || !c.objective || !c.structureId || this.structure(c.structureId)?.demo !== false)
      throw new Error('Fondation invalide');
    this.db.prepare('UPDATE companies SET body=? WHERE id=?').run(JSON.stringify(c), c.id);
  }
  forgetUnusedStructure(id: string) {
    if (this.structure(id)?.demo === false && !this.companies().some(c => c.structureId === id) && !this.lastNote(id))
      this.db.prepare('DELETE FROM structures WHERE id=?').run(id);
  }
  /** Annule une création qui a échoué avant d'être utilisée. */
  forget(companyId: string, structureId?: string) {
    this.db.prepare('DELETE FROM companies WHERE id=?').run(companyId);
    this.db.prepare('DELETE FROM vignettes WHERE id=?').run(companyId);
    if (structureId) this.forgetUnusedStructure(structureId);
  }
  vignette(id: string) {
    const r = this.db.prepare('SELECT data, at FROM vignettes WHERE id=?').get(id);
    return r ? { data: String(r.data), at: Number(r.at) } : null;
  }
  setVignette(id: string, data: string, at = Date.now()) {
    this.db.prepare('INSERT OR REPLACE INTO vignettes VALUES(?, ?, ?)').run(id, data, at);
  }
  /** Modifie une structure réelle. Son identifiant et son caractère réel ne changent pas. */
  updateStructure(id: string, raw: unknown) {
    const current = this.structure(id);
    if (!current || current.demo) throw new Error('Structure refusée');
    const s = StructureSchema.parse({ ...current, ...(raw as object), id, demo: false });
    this.db.prepare('UPDATE structures SET body=? WHERE id=?').run(JSON.stringify(s), id);
    return s;
  }
  /** Notes de l'agent administratif : seulement des chiffres de la structure. */
  addNote(structure: string, note: { id: string; at: string; note: string; alerts: string[]; tokens: number }) {
    this.db.prepare('INSERT INTO admin_notes VALUES(?, ?, ?, ?)').run(note.id, structure, JSON.stringify(note), note.at);
  }
  lastNote(structure: string) {
    const r = this.db.prepare('SELECT body FROM admin_notes WHERE structure=? ORDER BY at DESC LIMIT 1').get(structure);
    return r ? (JSON.parse(String(r.body)) as { id: string; at: string; note: string; alerts: string[]; tokens: number }) : null;
  }
  /** Prénom de l'actionnaire, demandé au premier lancement. */
  shareholder(): string | null {
    const r = this.db.prepare("SELECT value FROM settings WHERE key='prenom'").get();
    return r ? String(r.value) : null;
  }
  setShareholder(raw: unknown) {
    const name = ShareholderNameSchema.parse(raw);
    this.db.prepare("INSERT OR REPLACE INTO settings VALUES('prenom', ?)").run(name);
    return name;
  }
  /** Avatar de l'actionnaire : null tant qu'il garde la silhouette par défaut. */
  look(): ShareholderLook | null {
    const r = this.db.prepare("SELECT value FROM settings WHERE key='actionnaire'").get();
    return r ? ShareholderLookSchema.parse(JSON.parse(String(r.value))) : null;
  }
  setLook(raw: unknown) {
    const look = ShareholderLookSchema.parse(raw);
    this.db.prepare("INSERT OR REPLACE INTO settings VALUES('actionnaire', ?)").run(JSON.stringify(look));
    return look;
  }
  close() {
    if (this.db.isOpen) this.db.close();
  }
}
