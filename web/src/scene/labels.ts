import * as THREE from 'three';
import { FLOOR } from './world/plan.ts';
import { MOODS } from '@bureau/shared';
import type { Actor, HeadIcon } from './avatar/actor.ts';
import { overlaps, placeLabel, type LabelBox } from './labelLayout.ts';

type LabelLod = 'full' | 'compact' | 'mini';
const LODS: LabelLod[] = ['full', 'compact', 'mini'];
type Size = Pick<LabelBox, 'w' | 'h'>;

export interface LabelEls {
  root: HTMLDivElement;
  badge: HTMLButtonElement;
  bubble: HTMLDivElement;
  text: HTMLSpanElement;
  face: HTMLSpanElement;
  why: HTMLSpanElement;
  /** Icône au-dessus de la tête (coche, erreur, cadenas, tampon, question). */
  icon: HTMLSpanElement;
  /** « En ce moment : … » dans la fiche dépliée. */
  now: HTMLSpanElement;
  iconState: string;
  nowText: string;
  size?: Record<LabelLod, Size>;
  detailSize?: Size;
  bubbleSize?: Size;
  speech?: string;
  last: number;
  bubbleState: string;
  moodStamp: number;
  lod: LabelLod;
  expanded: boolean;
  selected: boolean;
  crowdT: number;
  freeT: number;
  hover: boolean;
  focus: boolean;
  offX: number;
  offY: number;
}

export const labelRegistry = new Map<string, LabelEls>();

const _v = new THREE.Vector3();
const _cam = new THREE.Vector3();

export interface LabelContext {
  dt: number;
  plan: boolean;
  selectedId: string | null;
  safeWidth?: number;
  safeTop: number;
  safeBottom: number;
}

const dimensions = (el: HTMLElement): Size => ({ w: el.offsetWidth, h: el.offsetHeight });

function measure(els: LabelEls) {
  const read = (lod: LabelLod) => {
    els.root.dataset.lod = lod;
    return dimensions(els.badge);
  };
  els.root.dataset.expanded = '0';
  els.size = { full: read('full'), compact: read('compact'), mini: read('mini') };
  els.root.dataset.lod = els.lod;
  els.root.dataset.expanded = els.expanded ? '1' : '0';
  els.detailSize = undefined;
  els.bubbleSize = undefined;
}

// Les polices embarquées peuvent finir de charger après le premier rendu.
if (typeof document !== 'undefined') {
  document.fonts?.addEventListener('loadingdone', () => {
    for (const els of labelRegistry.values()) els.size = undefined;
  });
}

function setMood(a: Actor, els: LabelEls) {
  const info = MOODS[a.mood];
  els.face.textContent = info.emoji;
  els.face.title = info.label;
  const title = document.createElement('b');
  title.textContent = info.label;
  els.why.replaceChildren(title, a.moodReason);
  els.badge.setAttribute('aria-description', `${info.label}. ${a.moodReason}`);
  els.root.dataset.mood = a.mood;
  // La bulle contient déjà la nouvelle. La raison reste consultable au survol ou au clic.
  if (els.moodStamp >= 0) {
    els.face.classList.remove('pop');
    void els.face.offsetWidth;
    els.face.classList.add('pop');
  }
  els.moodStamp = a.moodStamp;
  els.detailSize = undefined;
}

const ICONS: Record<Exclude<HeadIcon, null>, { svg: string; label: string }> = {
  done: { label: 'Fait', svg: '<svg viewBox="0 0 24 24"><path d="M6 12.5l4 4 8-9" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>' },
  failed: { label: 'Échec', svg: '<svg viewBox="0 0 24 24"><path d="M12 6v8" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><circle cx="12" cy="18.5" r="1.8" fill="currentColor"/></svg>' },
  login: { label: 'Connexion demandée', svg: '<svg viewBox="0 0 24 24"><rect x="5.5" y="10.5" width="13" height="9.5" rx="2.2" fill="currentColor"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>' },
  approval: { label: 'Validation demandée', svg: '<svg viewBox="0 0 24 24"><path d="M9 4.5h6l-1 6.5h-4z" fill="currentColor"/><rect x="5" y="11.5" width="14" height="4" rx="1.5" fill="currentColor"/><rect x="6.5" y="17.5" width="11" height="2.2" rx="1" fill="currentColor"/></svg>' },
  help: { label: 'Question pour toi', svg: '<svg viewBox="0 0 24 24"><path d="M8.6 8.8a3.5 3.5 0 1 1 5.3 3c-1.2.8-1.9 1.4-1.9 2.9" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/><circle cx="12" cy="19" r="1.7" fill="currentColor"/></svg>' },
};

function updateHeadIcon(a: Actor, els: LabelEls) {
  const key = a.icon ?? '';
  if (key !== els.iconState) {
    els.iconState = key;
    els.root.dataset.icon = key;
    const info = a.icon ? ICONS[a.icon] : null;
    els.icon.innerHTML = info?.svg ?? '';
    els.icon.title = info?.label ?? '';
  }
  const now = a.taskLabel ? `En ce moment : ${a.taskLabel}` : '';
  if (now !== els.nowText) {
    els.nowText = now;
    els.now.textContent = now;
    els.detailSize = undefined;
  }
}

function updateBubble(a: Actor, els: LabelEls) {
  const sp = a.speech;
  const state = sp ? 'speech' : a.activity === 'thinking' ? 'thought' : a.activity === 'sleeping' ? 'sleep' : 'off';
  if (state !== els.bubbleState || sp?.text !== els.speech || !els.bubbleSize) {
    els.bubble.dataset.state = state;
    els.bubbleState = state;
    els.speech = sp?.text;
    els.last = -1;
    // Réserver la place de la réplique complète, sans déplacer les voisins à chaque caractère.
    if (state === 'sleep') els.text.innerHTML = '<i>z</i><i>z</i><i>z</i>';
    else els.text.textContent = sp?.text ?? (state === 'thought' ? '…' : '');
    els.bubbleSize = state === 'off' ? { w: 0, h: 0 } : dimensions(els.bubble);
  }
  if (sp && Math.floor(sp.shown) !== els.last) {
    els.last = Math.floor(sp.shown);
    els.text.textContent = sp.text.slice(0, els.last);
  }
}

/** Réduire la pastille dans la foule et la rétablir quand la place revient durablement. */
function chooseLod(els: LabelEls, near: boolean, narrow: boolean, box: LabelBox, scale: number, placed: LabelBox[], dt: number) {
  if (els.expanded) {
    els.crowdT = els.freeT = 0;
    return 'full';
  }
  const min = near ? 0 : 1;
  // Toujours nommer la personne qui parle.
  const max = narrow && !els.speech ? 2 : 1;
  let level = THREE.MathUtils.clamp(LODS.indexOf(els.lod), min, max);
  const crowded = (index: number) => {
    const size = els.size![LODS[index]!];
    box.w = size.w * scale;
    box.h = size.h * scale;
    if (!overlaps(box, placed)) return false;
    // Un léger décalage suffit souvent à préserver la fonction et le modèle.
    const shift = narrow ? 12 : 28;
    return overlaps({ ...box, x: box.x - shift }, placed) && overlaps({ ...box, x: box.x + shift }, placed);
  };
  if (level < max && crowded(level)) {
    els.crowdT += dt;
    els.freeT = 0;
    if (els.crowdT >= 0.3) {
      level++;
      els.crowdT = 0;
    }
  } else if (level > min && !crowded(level - 1)) {
    els.freeT += dt;
    els.crowdT = 0;
    if (els.freeT >= 1.5) {
      level--;
      els.freeT = 0;
    }
  } else {
    els.crowdT = els.freeT = 0;
  }
  return LODS[level]!;
}

let lastWidth = 0;

export function updateLabels(actors: Actor[], camera: THREE.Camera, width: number, height: number, ctx: LabelContext) {
  camera.getWorldPosition(_cam);
  const narrow = width <= 700;
  const labels = [];
  for (const a of actors) {
    const els = labelRegistry.get(a.id);
    if (!els) continue;
    if (els.moodStamp !== a.moodStamp) setMood(a, els);
    if (lastWidth !== width) els.size = undefined;
    a.rig.head.getWorldPosition(_v);
    _v.y += 0.3 * a.s;
    const dist = _v.distanceTo(_cam);
    _v.project(camera);
    const visible = a.visible && a.pos.x >= FLOOR.minX && _v.z > -1 && _v.z < 1 && Math.abs(_v.x) < 1.08 && Math.abs(_v.y) < 1.12;
    if (els.root.inert === visible) els.root.inert = !visible;
    if (!visible) {
      els.root.style.opacity = '0';
      els.hover = els.focus = false;
      els.offX = els.offY = 0;
      continue;
    }
    if (!els.size) measure(els);
    const selected = ctx.selectedId === a.id;
    const expanded = els.hover || els.focus || selected;
    if (expanded !== els.expanded || selected !== els.selected) {
      els.expanded = expanded;
      els.selected = selected;
      els.root.dataset.expanded = expanded ? '1' : '0';
      els.detailSize = undefined;
      if (narrow) els.offX = els.offY = 0;
    }
    updateBubble(a, els);
    updateHeadIcon(a, els);
    // La sélection garde sa place, puis la personne qui parle et les plus proches.
    const priority = (expanded ? 0 : a.speech ? 1 : 2) * 1000 + dist;
    // Au toucher, la fiche se déplie sous la scène, à portée de pouce.
    const docked = narrow && selected;
    const x = docked ? width / 2 : (_v.x * 0.5 + 0.5) * width;
    const y = docked ? ctx.safeBottom - 8 : (-_v.y * 0.5 + 0.5) * height;
    labels.push({ els, x, y, dist, priority });
  }
  lastWidth = width;
  labels.sort((p, q) => p.priority - q.priority);
  const placed: LabelBox[] = [];
  const bubbles = [];
  const bounds = { width: ctx.safeWidth ?? width, safeTop: ctx.safeTop, safeBottom: ctx.safeBottom };

  for (const { els, x, y, dist } of labels) {
    const scale = THREE.MathUtils.clamp(10 / dist, els.expanded ? 1 : narrow ? 0.78 : 0.88, 1.05);
    const box = { x, y, w: 0, h: 0 };
    const near = !ctx.plan && dist <= (narrow ? 12 : 26);
    const lod = chooseLod(els, near, narrow, box, scale, placed, ctx.dt);
    if (lod !== els.lod) {
      els.lod = lod;
      els.root.dataset.lod = lod;
    }
    const size = els.expanded ? (els.detailSize ??= dimensions(els.badge)) : els.size![lod];
    box.w = size.w * scale;
    box.h = size.h * scale;
    placeLabel(box, placed, bounds, els.offX, els.offY, ctx.dt);
    placed.push(box);
    if (lod !== 'mini' && els.bubbleSize!.h > 0) bubbles.push({ els, box, scale });
    els.offX = box.x - x;
    els.offY = box.y - y;
    els.root.style.opacity = '1';
    els.root.style.transform = `translate(${box.x.toFixed(1)}px, ${box.y.toFixed(1)}px) translate(-50%, -100%) scale(${scale.toFixed(3)})`;
  }

  // Les répliques se rangent autour des noms. Une longue phrase ne doit pas
  // repousser les autres pastilles loin de leurs avatars.
  for (const { els, box, scale } of bubbles) {
    const size = els.bubbleSize!;
    const y = box.y - box.h - 8 * scale;
    const bubble = { x: box.x, y, w: size.w * scale, h: size.h * scale };
    placeLabel(bubble, placed, bounds, 0, 0, ctx.dt);
    const dx = (bubble.x - box.x) / scale;
    const dy = (bubble.y - y) / scale;
    // Dans un groupe, une flèche décalée risquerait de désigner le mauvais employé.
    const detached = Math.abs(dy) > 5 || Math.abs(dx) > size.w / 2 - 12;
    if (detached && els.speech) {
      // Garder aussi le nom ajouté au-dessus d'une réplique décalée dans la zone libre.
      bubble.h += 20 * scale;
      bubble.x = box.x;
      bubble.y = y;
      placeLabel(bubble, placed, bounds, 0, 0, ctx.dt);
    }
    if (!detached || els.speech) placed.push(bubble);
    const detachedFlag = detached ? '1' : '0';
    if (els.bubble.dataset.detached !== detachedFlag) els.bubble.dataset.detached = detachedFlag;
    els.bubble.style.translate = `${(bubble.x - box.x) / scale}px ${(bubble.y - y) / scale}px`;
    els.bubble.style.setProperty('--tail', `${THREE.MathUtils.clamp(-dx, 16 - size.w / 2, size.w / 2 - 16)}px`);
  }
}

/** Noms des pièces, lisibles en vue 2D (le plan des locaux est en données). */
export const roomLabelRegistry = new Map<string, { el: HTMLDivElement; x: number; z: number }>();

export function updateRoomLabels(camera: THREE.Camera, width: number, height: number, show: boolean) {
  camera.getWorldPosition(_cam);
  // Taille qui suit le zoom : le plan reste lisible, même petit sur téléphone.
  const scale = THREE.MathUtils.clamp((Math.min(width, height * 1.6) / 1280) * (24 / Math.max(1, _cam.y)), 0.42, 1.15);
  for (const r of roomLabelRegistry.values()) {
    _v.set(r.x, 0.02, r.z).project(camera);
    const ok = show && _v.z < 1;
    r.el.style.opacity = ok ? '1' : '0';
    if (ok) {
      const x = (_v.x * 0.5 + 0.5) * width;
      const y = (-_v.y * 0.5 + 0.5) * height;
      r.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) scale(${scale.toFixed(3)})`;
    }
  }
}
