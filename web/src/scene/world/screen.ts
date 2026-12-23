import * as THREE from 'three';
import type { ScreenContent } from '@bureau/shared';

/**
 * Contenu de l'écran d'un poste : il n'avance que si l'employé tape vraiment.
 * Le texte est dessiné dans un canvas, redessiné seulement quand il change.
 */
export class ScreenDisplay {
  readonly canvas: HTMLCanvasElement;
  readonly texture: THREE.CanvasTexture;
  private ctx: CanvasRenderingContext2D;
  private doc: string[] = [];
  private title = '';
  /** Nombre de caractères visibles du document. */
  private shown = 0;
  private dirty = true;
  private cursorOn = true;
  private lastCursorFlip = 0;
  mode: 'off' | 'idle' | 'doc' | 'tool' = 'off';
  accent: string;
  private tool: ScreenContent | null = null;
  /** Corps du document, retapé à la suite quand l'employé continue d'écrire. */
  private body: string[] = [];

  constructor(accent = '#7c8cf8') {
    this.accent = accent;
    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 320;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.draw();
  }

  setDocument(title: string, text: string, shown = 0) {
    this.title = title;
    this.doc = text.replace(/\n$/, '').split('\n');
    this.body = this.doc.filter((l) => !l.startsWith('#'));
    this.shown = Math.min(shown, this.total);
    this.dirty = true;
  }

  /** Ce que montre l'outil utilisé (page, tableau, publicité…). */
  setTool(content: ScreenContent) {
    this.tool = content;
    this.mode = 'tool';
    this.dirty = true;
  }

  /** Image en direct du navigateur de la company, à la place des lignes de la page. */
  private frame: { image: CanvasImageSource; at: number } | null = null;
  setFrame(image: CanvasImageSource | null, at = 0) {
    if (!image) {
      if (this.frame) this.dirty = true;
      this.frame = null;
      return;
    }
    if (this.frame?.at === at) return;
    this.frame = { image, at };
    this.dirty = true;
  }

  get total() {
    return this.doc.join('\n').length;
  }

  get progress() {
    return this.shown;
  }

  /** Fait avancer le texte d'un caractère ; renvoie le caractère tapé. */
  typeChar(): string | null {
    if (this.mode !== 'doc') return null;
    let full = this.doc.join('\n');
    if (this.shown >= full.length) {
      // Il continue d'écrire : la suite s'ajoute en dessous, l'écran défile.
      if (!this.body.length) return null;
      this.doc.push('', ...this.body);
      if (this.doc.length > 60) this.doc.splice(1, this.doc.length - 40);
      full = this.doc.join('\n');
      this.shown = Math.min(this.shown, full.length);
    }
    const ch = full[this.shown] ?? null;
    this.shown++;
    this.dirty = true;
    return ch;
  }

  setMode(mode: ScreenDisplay['mode']) {
    if (this.mode !== mode) {
      this.mode = mode;
      this.dirty = true;
    }
  }

  update(time: number) {
    if (this.mode === 'doc' && time - this.lastCursorFlip > 0.5) {
      this.lastCursorFlip = time;
      this.cursorOn = !this.cursorOn;
      this.dirty = true;
    }
    if (this.dirty) {
      this.draw();
      this.texture.needsUpdate = true;
      this.dirty = false;
    }
  }

  private draw() {
    const { ctx, canvas } = this;
    const W = canvas.width;
    const H = canvas.height;
    if (this.mode === 'off') {
      ctx.fillStyle = '#0d0f17';
      ctx.fillRect(0, 0, W, H);
      return;
    }
    // Fond de l'éditeur
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#f6f2ea');
    g.addColorStop(1, '#ece6db');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // Barre de titre
    ctx.fillStyle = this.accent;
    ctx.fillRect(0, 0, W, 34);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(18 + i * 16, 17, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.font = '600 17px Nunito, system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(this.mode === 'idle' ? 'Bureau' : this.mode === 'tool' ? (this.tool?.title ?? '') : this.title, 76, 23);

    if (this.mode === 'tool' && this.tool) {
      if (this.frame) {
        // La vraie page : barre de titre, puis l'image du navigateur à l'échelle de l'écran.
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 34, W, H - 34);
        ctx.drawImage(this.frame.image, 0, 34, W, H - 34);
        return;
      }
      this.drawTool(this.tool, W, H);
      return;
    }

    if (this.mode === 'idle') {
      ctx.fillStyle = 'rgba(40,40,60,0.18)';
      ctx.font = '700 44px Fredoka, Nunito, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Bureau', W / 2, H / 2 + 26);
      ctx.textAlign = 'left';
      return;
    }

    // Texte qui avance, caractère par caractère ; l'écran défile quand il est plein.
    ctx.font = '600 19px Nunito, system-ui, sans-serif';
    const lineH = 27;
    let remaining = this.shown;
    let visible = 0;
    let count = this.shown;
    for (const line of this.doc) {
      if (count <= 0) break;
      visible++;
      count -= line.length + 1;
    }
    const first = Math.max(0, visible - 8);
    for (let i = 0; i < first; i++) remaining -= this.doc[i]!.length + 1;
    let y = 70;
    let lastX = 22;
    let lastY = y;
    for (const line of this.doc.slice(first)) {
      if (remaining <= 0) break;
      const part = line.slice(0, remaining);
      const isHeading = line.startsWith('#');
      const txt = isHeading ? part.replace(/^#\s?/, '') : part;
      ctx.fillStyle = isHeading ? '#2c2a3a' : '#4a4658';
      ctx.font = isHeading ? '800 21px Nunito, system-ui, sans-serif' : '600 18px Nunito, system-ui, sans-serif';
      ctx.fillText(txt, 22, y);
      lastX = 22 + ctx.measureText(txt).width;
      lastY = y;
      remaining -= line.length + 1;
      y += isHeading ? lineH + 4 : lineH;
      if (y > H - 12) break;
    }
    if (this.cursorOn) {
      ctx.fillStyle = this.accent;
      ctx.fillRect(lastX + 2, lastY - 17, 3, 21);
    }
  }

  /** Vue d'un outil : barre d'adresse, tableau, aperçu de publicité ou fiche de boutique. */
  private drawTool(tool: ScreenContent, W: number, H: number) {
    const ctx = this.ctx;
    let y = 50;
    if (tool.kind === 'web' || tool.kind === 'boutique' || tool.kind === 'pub') {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(16, 44, W - 32, 30, 15);
      ctx.fill();
      ctx.fillStyle = '#8a8498';
      ctx.font = '600 15px Nunito, system-ui, sans-serif';
      const where = tool.kind === 'boutique' ? 'boutique · administration' : tool.kind === 'pub' ? 'gestionnaire de publicités' : 'recherche';
      ctx.fillText(`🔒 ${tool.address ?? where}`, 30, 64);
      y = 98;
    }
    if (tool.kind === 'pub') {
      // Aperçu de l'annonce
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(16, y - 12, W - 32, H - y - 4, 10);
      ctx.fill();
      ctx.fillStyle = this.accent;
      ctx.globalAlpha = 0.25;
      ctx.fillRect(28, y, 120, 96);
      ctx.globalAlpha = 1;
      ctx.font = '700 17px Nunito, system-ui, sans-serif';
      tool.lines.slice(0, 6).forEach((l, i) => {
        ctx.fillStyle = i === 0 ? '#2c2a3a' : '#5a5568';
        ctx.fillText(l, 162, y + 18 + i * 26);
      });
      return;
    }
    if (tool.kind === 'tableau') {
      ctx.strokeStyle = '#d6cfc2';
      ctx.lineWidth = 1.5;
      tool.lines.slice(0, 8).forEach((l, i) => {
        const cells = l.split('|').map((c) => c.trim());
        const yy = y + i * 34;
        ctx.fillStyle = i === 0 ? '#e9e2d6' : '#ffffff';
        ctx.fillRect(16, yy - 22, W - 32, 32);
        ctx.strokeRect(16, yy - 22, W - 32, 32);
        ctx.font = i === 0 ? '800 16px Nunito, system-ui, sans-serif' : '600 16px Nunito, system-ui, sans-serif';
        ctx.fillStyle = '#3a3648';
        cells.forEach((c, k) => ctx.fillText(c, 26 + k * ((W - 52) / cells.length), yy));
      });
      return;
    }
    // Page, fiche de boutique, message : une liste de lignes.
    ctx.font = '600 18px Nunito, system-ui, sans-serif';
    tool.lines.slice(0, 8).forEach((l, i) => {
      const yy = y + i * 30;
      if (tool.kind === 'web') {
        ctx.fillStyle = i === 0 ? '#3b5bd6' : '#4a4658';
        ctx.font = i === 0 ? '700 18px Nunito, system-ui, sans-serif' : '600 17px Nunito, system-ui, sans-serif';
      } else if (tool.kind === 'boutique') {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.roundRect(16, yy - 21, W - 32, 27, 8);
        ctx.fill();
        ctx.fillStyle = '#3a3648';
      } else {
        ctx.fillStyle = '#4a4658';
      }
      ctx.fillText(l, 26, yy);
    });
  }
}

// Mesure les glyphes dans la police réellement utilisée, y compris les mots sans espaces.
// Le tableau mural est un aperçu. Le lecteur garde toujours le texte complet du journal.
export function boardLines(text: string, width: number, limit: number, measure: (line: string) => number) {
  const lines: string[] = [];
  let line = '';
  for (const word of text.trim().split(/\s+/u)) {
    const next = line ? line + ' ' + word : word;
    if (measure(next) <= width) {
      line = next;
      continue;
    }
    if (line) lines.push(line);
    if (lines.length >= limit) break;
    line = '';
    for (const char of word) {
      if (measure(line + char) > width) {
        lines.push(line);
        line = '';
        if (lines.length >= limit) break;
      }
      line += char;
    }
    if (lines.length >= limit) break;
  }
  if (lines.length < limit) {
    if (line) lines.push(line);
  } else {
    const last = Array.from(lines.pop()!);
    while (last.length && measure(last.join('') + '…') > width) last.pop();
    lines.push(last.join('').trimEnd() + '…');
  }
  return lines;
}

/**
 * Tableaux muraux : l'ordre du jour et les décisions de la réunion (« la décision
 * s'écrit au tableau »), et l'objectif de la company dans le bureau de la direction.
 */
export class BoardDisplay {
  readonly canvas: HTMLCanvasElement;
  readonly texture: THREE.CanvasTexture;
  private ctx: CanvasRenderingContext2D;
  private kind: 'reunion' | 'objectif';
  private accent: string;
  private title = '';
  private items: string[] = [];
  private decisions: string[] = [];
  private heading = 'DÉCISIONS';
  private shownDecisionChars = 0;
  private goal = { title: '', detail: '', progress: 0 };
  private dirty = true;

  constructor(accent: string, kind: 'reunion' | 'objectif') {
    this.accent = accent;
    this.kind = kind;
    this.canvas = document.createElement('canvas');
    this.canvas.width = kind === 'reunion' ? 768 : 512;
    this.canvas.height = kind === 'reunion' ? 432 : 320;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.draw();
  }

  setAgenda(title: string, items: string[], heading = 'DÉCISIONS') {
    this.heading = heading;
    this.title = title;
    this.items = items;
    this.decisions = [];
    this.shownDecisionChars = 0;
    this.dirty = true;
  }

  /** Le tableau tel qu'il est à cet instant (saut dans le temps : sans animation). */
  setBoard(title: string, items: string[], decisions: string[], heading = 'DÉCISIONS') {
    this.heading = heading;
    this.title = title;
    this.items = items;
    this.decisions = [...decisions];
    this.shownDecisionChars = this.decisions.join('').length;
    this.dirty = true;
  }

  clear() {
    this.setBoard('', [], []);
  }

  /** Une décision s'écrit au tableau, lettre après lettre. */
  addDecision(text: string) {
    this.decisions.push(text);
    this.dirty = true;
  }

  setGoal(title: string, detail: string, progress: number) {
    this.goal = { title, detail, progress };
    this.dirty = true;
  }

  private writeAcc = 0;

  update(dt: number) {
    const total = this.decisions.join('').length;
    if (this.shownDecisionChars < total) {
      // Écriture à la main, environ 28 lettres par seconde.
      this.writeAcc += dt * 28;
      const n = Math.floor(this.writeAcc);
      if (n > 0) {
        this.writeAcc -= n;
        this.shownDecisionChars = Math.min(total, this.shownDecisionChars + n);
        this.dirty = true;
      }
    }
    if (this.dirty) {
      this.draw();
      this.texture.needsUpdate = true;
      this.dirty = false;
    }
  }

  private draw() {
    const { ctx, canvas } = this;
    const W = canvas.width;
    const H = canvas.height;
    ctx.fillStyle = '#fbf8f2';
    ctx.fillRect(0, 0, W, H);
    if (this.kind === 'objectif') {
      ctx.fillStyle = this.accent;
      ctx.fillRect(0, 0, W, 10);
      ctx.fillStyle = '#7a7488';
      ctx.font = '800 24px Nunito, system-ui, sans-serif';
      ctx.fillText('OBJECTIF', 30, 60);
      ctx.fillStyle = '#2c2a3a';
      ctx.font = '700 40px Fredoka, Nunito, sans-serif';
      boardLines(this.goal.title, W - 60, 3, (line) => ctx.measureText(line).width)
        .forEach((line, i) => ctx.fillText(line, 30, 112 + i * 44));
      ctx.fillStyle = '#5a5568';
      ctx.font = '600 22px Nunito, system-ui, sans-serif';
      ctx.fillText(boardLines(this.goal.detail, W - 60, 1, (line) => ctx.measureText(line).width)[0] ?? '', 30, 238);
      ctx.fillStyle = '#e6e0d6';
      ctx.beginPath();
      ctx.roundRect(30, 262, W - 60, 22, 11);
      ctx.fill();
      ctx.fillStyle = this.accent;
      ctx.beginPath();
      ctx.roundRect(30, 262, Math.max(22, (W - 60) * this.goal.progress), 22, 11);
      ctx.fill();
      return;
    }
    const measure = (line: string) => ctx.measureText(line).width;
    ctx.fillStyle = '#2c2a3a';
    ctx.font = '700 35px Fredoka, Nunito, sans-serif';
    ctx.fillText(boardLines(this.title || 'Salle de réunion', W - 68, 1, measure)[0]!, 34, 52);
    ctx.fillStyle = this.accent;
    ctx.fillRect(34, 66, 120, 5);
    if (!this.items.length && !this.decisions.length) {
      ctx.fillStyle = '#6f6980';
      ctx.font = '700 24px Nunito, system-ui, sans-serif';
      ctx.fillText('Pas de réunion en cours', 34, 120);
      return;
    }

    // Dix lignes utiles. Si les deux rubriques ne tiennent plus ensemble, les
    // décisions prennent la place de l'ordre du jour, toujours accessible au clic.
    ctx.font = '700 24px Nunito, system-ui, sans-serif';
    const agenda = this.items.slice(0, 3).map((text) => boardLines(text, W - 106, 3, measure));
    let budget = this.shownDecisionChars;
    const visible: string[] = [];
    for (const decision of this.decisions) {
      if (budget <= 0) break;
      visible.push(decision.slice(0, budget));
      budget -= decision.length;
    }
    const last = this.heading === 'DÉCISIONS' ? visible.slice(-5) : visible.slice(0, 7);
    // Gagner deux lignes sur une réunion chargée avant de recourir aux points de suspension.
    const compact = last.length >= 4;
    const capacity = compact ? 12 : 10;
    const lineHeight = compact ? 24 : 29;
    const font = compact ? '700 20px Nunito, system-ui, sans-serif' : '700 24px Nunito, system-ui, sans-serif';
    ctx.font = font;
    const decisions = last.map((text) => boardLines(text, W - 106, capacity, measure));
    // Raccourcir d’abord les éléments les plus longs pour conserver chaque décision.
    while (decisions.flat().length > capacity) {
      const index = decisions.reduce((best, lines, i) => lines.length > decisions[best]!.length ? i : best, 0);
      decisions[index] = boardLines(last[index]!, W - 106, decisions[index]!.length - 1, measure);
    }
    let y = 106;
    const section = (title: string, rows: string[][], numbered: boolean) => {
      ctx.font = '800 20px Nunito, system-ui, sans-serif';
      ctx.fillStyle = '#6b637a';
      ctx.fillText(title, 34, y);
      y += 33;
      ctx.font = font;
      rows.forEach((lines, i) => {
        ctx.fillStyle = numbered ? '#5755b7' : '#137564';
        ctx.fillText(numbered ? String(i + 1) + '.' : this.heading.startsWith('PROPOSITION') ? '•' : '✓', 34, y);
        ctx.fillStyle = '#2c2a3a';
        for (const line of lines) {
          ctx.fillText(line, 72, y);
          y += lineHeight;
        }
      });
      y += 15;
    };
    if (agenda.length && (!decisions.length || agenda.flat().length + decisions.flat().length <= capacity - 2)) {
      section('ORDRE DU JOUR', agenda, true);
    }
    if (decisions.length) section(this.heading, decisions, false);
  }
}
