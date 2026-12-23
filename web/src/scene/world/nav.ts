import * as THREE from 'three';
import { doorTravel, ELEVATOR, FLOOR, LEAF_GAP, PARTITIONS, type Obstacle, type OfficePlan } from './plan.ts';

/**
 * Navigation sur grille (A*), lissée : les avatars contournent meubles et cloisons,
 * passent par les portes, avec des trajectoires arrondies (jamais en zigzag).
 */
const CELL = 0.06;
export const CLEARANCE = 0.17;
/** Rayon de la tête avec les accessoires, près des vitres. */
export const GLASS_CLEARANCE = 0.21;

function insideObstacle(o: Obstacle, x: number, z: number, margin: number) {
  const dx = x - o.x;
  const dz = z - o.z;
  const c = Math.cos(-o.yaw);
  const s = Math.sin(-o.yaw);
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  // Rectangle aux coins arrondis, élargi de la marge.
  const qx = Math.max(Math.abs(lx) - o.hw, 0);
  const qz = Math.max(Math.abs(lz) - o.hd, 0);
  return qx * qx + qz * qz < margin * margin;
}

/** Les cloisons vitrées deviennent des obstacles minces, ouverts à l'endroit des portes. */
export function partitionObstacles(): Obstacle[] {
  const out: Obstacle[] = [];
  // Demi-épaisseur des montants et marge pour le balancement de la tête.
  const t = 0.03 + (GLASS_CLEARANCE - CLEARANCE);
  for (const p of PARTITIONS) {
    const segs: [number, number][] = [];
    if (p.door) {
      // Les montants débordent un peu dans l'ouverture : on passe au milieu de la porte,
      // loin du vantail coulissant et des poteaux.
      const jamb = 0.14;
      const a = p.door.center - p.door.width / 2 + jamb;
      const b = p.door.center + p.door.width / 2 - jamb;
      segs.push([p.from, a], [b, p.to]);
    } else segs.push([p.from, p.to]);
    for (const [a, b] of segs) {
      const mid = (a + b) / 2;
      const half = (b - a) / 2;
      if (p.along === 'x') out.push({ x: mid, z: p.at, hw: half, hd: t, yaw: 0 });
      else out.push({ x: p.at, z: mid, hw: t, hd: half, yaw: 0 });
    }
    // Au passage du vantail ouvert, laisser aussi la place pour les cheveux,
    // les accessoires et le balancement de la tête dans les virages.
    if (p.door) {
      const d = p.door;
      const mid = d.center + d.slide * doorTravel(d);
      const margin = 0.11;
      const half = d.width / 2 + margin;
      const off = p.at + d.side * LEAF_GAP;
      if (p.along === 'x') out.push({ x: mid, z: off, hw: half, hd: margin, yaw: 0 });
      else out.push({ x: off, z: mid, hw: margin, hd: half, yaw: 0 });
    }
  }
  return out;
}

/** Zone à éviter le temps d'un trajet (quelqu'un d'immobile sur le chemin). */
export interface NavAvoid {
  x: number;
  z: number;
  r: number;
}

export class NavGrid {
  readonly minX: number;
  readonly minZ: number;
  readonly w: number;
  readonly h: number;
  readonly free: Uint8Array;

  constructor(plan: OfficePlan) {
    const T = FLOOR.wallThickness;
    this.minX = FLOOR.minX - T - ELEVATOR.depth - 0.2;
    this.minZ = FLOOR.minZ;
    const maxX = FLOOR.maxX;
    const maxZ = FLOOR.maxZ;
    this.w = Math.ceil((maxX - this.minX) / CELL);
    this.h = Math.ceil((maxZ - this.minZ) / CELL);
    this.free = new Uint8Array(this.w * this.h);
    const obstacles = [...plan.obstacles, ...partitionObstacles()];
    const inElevatorDoor = (z: number) => Math.abs(z - ELEVATOR.z) < ELEVATOR.width / 2 - 0.12;
    for (let j = 0; j < this.h; j++) {
      for (let i = 0; i < this.w; i++) {
        const x = this.minX + (i + 0.5) * CELL;
        const z = this.minZ + (j + 0.5) * CELL;
        let ok: boolean;
        if (x < FLOOR.minX) {
          // Cabine d'ascenseur et seuil de la porte.
          ok = inElevatorDoor(z) && x > FLOOR.minX - T - ELEVATOR.depth + 0.2;
        } else {
          ok =
            x > FLOOR.minX + CLEARANCE &&
            x < FLOOR.maxX - CLEARANCE * 0.7 &&
            z > FLOOR.minZ + CLEARANCE &&
            z < FLOOR.maxZ - CLEARANCE * 0.7;
          // Le seuil de l'ascenseur reste praticable.
          if (!ok && x <= FLOOR.minX + CLEARANCE && inElevatorDoor(z) && z > FLOOR.minZ) ok = true;
          if (ok) for (const o of obstacles) if (insideObstacle(o, x, z, CLEARANCE)) ok = false;
        }
        this.free[j * this.w + i] = ok ? 1 : 0;
      }
    }
  }

  cellOf(x: number, z: number): [number, number] {
    return [
      Math.min(this.w - 1, Math.max(0, Math.floor((x - this.minX) / CELL))),
      Math.min(this.h - 1, Math.max(0, Math.floor((z - this.minZ) / CELL))),
    ];
  }

  isFree(x: number, z: number) {
    const [i, j] = this.cellOf(x, z);
    return this.free[j * this.w + i] === 1;
  }

  private nearestFree(i: number, j: number): [number, number] {
    if (this.free[j * this.w + i]) return [i, j];
    for (let r = 1; r < 40; r++) {
      for (let dj = -r; dj <= r; dj++) {
        for (let di = -r; di <= r; di++) {
          if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
          const ii = i + di;
          const jj = j + dj;
          if (ii >= 0 && jj >= 0 && ii < this.w && jj < this.h && this.free[jj * this.w + ii]) return [ii, jj];
        }
      }
    }
    return [i, j];
  }

  private lineFree(ax: number, az: number, bx: number, bz: number, avoid: NavAvoid[]) {
    const d = Math.hypot(bx - ax, bz - az);
    const n = Math.ceil(d / (CELL * 0.5));
    for (let k = 0; k <= n; k++) {
      const t = k / Math.max(1, n);
      const x = ax + (bx - ax) * t;
      const z = az + (bz - az) * t;
      const [i, j] = this.cellOf(x, z);
      if (!this.free[j * this.w + i]) return false;
      for (const a of avoid) if (Math.hypot(x - a.x, z - a.z) < a.r) return false;
    }
    return true;
  }

  /** Cellules libres, moins les zones à éviter pour ce trajet. */
  private freeMask(avoid: NavAvoid[]) {
    if (!avoid.length) return this.free;
    const mask = this.free.slice();
    for (const a of avoid) {
      const [i0, j0] = this.cellOf(a.x - a.r, a.z - a.r);
      const [i1, j1] = this.cellOf(a.x + a.r, a.z + a.r);
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const x = this.minX + (i + 0.5) * CELL;
          const z = this.minZ + (j + 0.5) * CELL;
          if (Math.hypot(x - a.x, z - a.z) < a.r) mask[j * this.w + i] = 0;
        }
      }
    }
    return mask;
  }

  /**
   * Le point libre le plus proche (en marchant) qui satisfait `accept`, sans traverser
   * les zones à éviter. Sert à faire un pas de côté, ou à reculer jusqu'à un croisement.
   */
  nearestWhere(from: THREE.Vector3, avoid: NavAvoid[], accept: (x: number, z: number) => boolean, maxDist = 3) {
    const free = this.freeMask(avoid);
    const W = this.w;
    const [si, sj] = this.cellOf(from.x, from.z);
    const start = sj * W + si;
    const seen = new Uint8Array(W * this.h);
    seen[start] = 1;
    let frontier = [start];
    const maxSteps = Math.ceil(maxDist / CELL);
    for (let step = 0; step < maxSteps && frontier.length; step++) {
      const next: number[] = [];
      for (const c of frontier) {
        const i = c % W;
        const j = (c - i) / W;
        const x = this.minX + (i + 0.5) * CELL;
        const z = this.minZ + (j + 0.5) * CELL;
        if (c !== start && accept(x, z)) return new THREE.Vector3(x, 0, z);
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const ni = i + di;
          const nj = j + dj;
          if (ni < 0 || nj < 0 || ni >= W || nj >= this.h) continue;
          const n = nj * W + ni;
          if (seen[n] || !free[n]) continue;
          seen[n] = 1;
          next.push(n);
        }
      }
      frontier = next;
    }
    return null;
  }

  /**
   * Trajet entre deux points. `avoid` ajoute des zones à contourner pour ce trajet seulement ;
   * renvoie `null` si elles ferment tout passage.
   */
  findPath(from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3[];
  findPath(from: THREE.Vector3, to: THREE.Vector3, avoid: NavAvoid[]): THREE.Vector3[] | null;
  findPath(from: THREE.Vector3, to: THREE.Vector3, avoid: NavAvoid[] = []): THREE.Vector3[] | null {
    const free = this.freeMask(avoid);
    const [si, sj] = this.nearestFree(...this.cellOf(from.x, from.z));
    const [ti, tj] = this.nearestFree(...this.cellOf(to.x, to.z));
    const W = this.w;
    const N = W * this.h;
    const gScore = new Float32Array(N).fill(Infinity);
    const came = new Int32Array(N).fill(-1);
    const closed = new Uint8Array(N);
    const fScore = new Float32Array(N).fill(Infinity);
    const start = sj * W + si;
    const goal = tj * W + ti;
    gScore[start] = 0;
    const hfn = (i: number, j: number) => {
      const dx = Math.abs(i - ti);
      const dz = Math.abs(j - tj);
      return dx + dz + (Math.SQRT2 - 2) * Math.min(dx, dz);
    };
    // File de priorité (tas binaire) : rapide même sur le grand plan.
    const heap: number[] = [];
    const push = (n: number) => {
      heap.push(n);
      let k = heap.length - 1;
      while (k > 0) {
        const p = (k - 1) >> 1;
        if (fScore[heap[p]!]! <= fScore[heap[k]!]!) break;
        [heap[p], heap[k]] = [heap[k]!, heap[p]!];
        k = p;
      }
    };
    const pop = () => {
      const top = heap[0]!;
      const last = heap.pop()!;
      if (heap.length) {
        heap[0] = last;
        let k = 0;
        for (;;) {
          const l = 2 * k + 1;
          const r = l + 1;
          let m = k;
          if (l < heap.length && fScore[heap[l]!]! < fScore[heap[m]!]!) m = l;
          if (r < heap.length && fScore[heap[r]!]! < fScore[heap[m]!]!) m = r;
          if (m === k) break;
          [heap[m], heap[k]] = [heap[k]!, heap[m]!];
          k = m;
        }
      }
      return top;
    };
    fScore[start] = hfn(si, sj);
    push(start);
    while (heap.length) {
      const cur = pop();
      if (cur === goal) break;
      if (closed[cur]) continue;
      closed[cur] = 1;
      const ci = cur % W;
      const cj = (cur - ci) / W;
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          if (!di && !dj) continue;
          const ni = ci + di;
          const nj = cj + dj;
          if (ni < 0 || nj < 0 || ni >= W || nj >= this.h) continue;
          const n = nj * W + ni;
          if (!free[n] || closed[n]) continue;
          if (di && dj && (!free[cj * W + ni] || !free[nj * W + ci])) continue;
          const tentative = gScore[cur]! + (di && dj ? Math.SQRT2 : 1);
          if (tentative < gScore[n]!) {
            gScore[n] = tentative;
            came[n] = cur;
            fScore[n] = tentative + hfn(ni, nj);
            push(n);
          }
        }
      }
    }
    // Reconstruction
    if (came[goal] === -1 && goal !== start) return avoid.length ? null : [from.clone().setY(0), to.clone().setY(0)];
    const cells: [number, number][] = [];
    let c = goal;
    while (c !== -1) {
      const i = c % W;
      cells.push([i, (c - i) / W]);
      if (c === start) break;
      c = came[c]!;
    }
    cells.reverse();
    const pts = cells.map(([i, j]) => new THREE.Vector3(this.minX + (i + 0.5) * CELL, 0, this.minZ + (j + 0.5) * CELL));
    pts[0] = from.clone().setY(0);
    if (pts.length === 1) pts.push(to.clone().setY(0));
    else pts[pts.length - 1] = to.clone().setY(0);
    // Tirer la ficelle : on garde les points indispensables.
    const pulled: THREE.Vector3[] = [pts[0]!];
    let anchor = 0;
    for (let k = 2; k < pts.length; k++) {
      const a = pts[anchor]!;
      const b = pts[k]!;
      if (!this.lineFree(a.x, a.z, b.x, b.z, avoid)) {
        pulled.push(pts[k - 1]!);
        anchor = k - 1;
      }
    }
    pulled.push(pts[pts.length - 1]!);
    return smooth(pulled);
  }
}

/**
 * Arrondit les virages sans couper les coins : on n'arrondit que sur un petit rayon
 * autour de chaque changement de direction (Chaikin local), jamais à travers un obstacle.
 */
function smooth(pts: THREE.Vector3[], radius = 0.14): THREE.Vector3[] {
  if (pts.length < 3) return pts;
  // Points de contrôle resserrés autour de chaque sommet intérieur.
  const ctrl: THREE.Vector3[] = [pts[0]!];
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1]!;
    const cur = pts[i]!;
    const next = pts[i + 1]!;
    const a = Math.min(radius, prev.distanceTo(cur) / 2);
    const b = Math.min(radius, next.distanceTo(cur) / 2);
    ctrl.push(cur.clone().lerp(prev, a / Math.max(prev.distanceTo(cur), 1e-6)));
    ctrl.push(cur.clone());
    ctrl.push(cur.clone().lerp(next, b / Math.max(next.distanceTo(cur), 1e-6)));
  }
  ctrl.push(pts[pts.length - 1]!);
  let cur = ctrl;
  for (let it = 0; it < 3; it++) {
    const next: THREE.Vector3[] = [cur[0]!];
    for (let k = 0; k < cur.length - 1; k++) {
      const a = cur[k]!;
      const b = cur[k + 1]!;
      if (k > 0) next.push(a.clone().lerp(b, 0.25));
      if (k < cur.length - 2) next.push(a.clone().lerp(b, 0.75));
    }
    next.push(cur[cur.length - 1]!);
    cur = next;
  }
  return cur;
}
