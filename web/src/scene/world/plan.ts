/**
 * Plan des locaux, décrit en données : pièces, murs, cloisons vitrées, portes,
 * postes de travail, salle de réunion, cafétéria. Le cahier des charges prévoit
 * des locaux qui grandissent (garage, studio, siège) : ce plan en est la première version.
 *
 * Repère : X vers la droite, Z vers l'avant (vers la caméra), Y vers le haut.
 * Lacet (yaw) : 0 = regarde vers +Z.
 */
import type { BusinessSpace } from '@bureau/shared';

export type RoomId = 'direction' | 'entree' | 'openspace' | 'reunion' | 'cafeteria' | 'administration';

export interface Shot {
  pos: [number, number, number];
  target: [number, number, number];
  fov: number;
}

export interface RoomDef {
  id: RoomId;
  name: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Teinte du sol de la pièce (tapis, carrelage…). */
  floor: 'bois' | 'moquette' | 'carrelage';
  /** Vue « Pièce » : à hauteur d'œil. */
  shot: Shot;
  /** Emplacement du nom de la pièce en vue 2D (zone dégagée). */
  label: [number, number];
}

export interface Obstacle {
  x: number;
  z: number;
  /** Demi-largeurs avant rotation. */
  hw: number;
  hd: number;
  yaw: number;
}

export interface Spot {
  x: number;
  z: number;
  yaw: number;
}

export interface DoorDef {
  id: string;
  /** Position du centre de la porte le long de la cloison. */
  center: number;
  width: number;
  /**
   * Porte coulissante : le vantail glisse le long de la cloison, vers le début (-1)
   * ou la fin (+1). Il ne déborde jamais sur le passage, quel que soit le trajet.
   */
  slide: -1 | 1;
  /** Côté du rail, vers les X (cloison en Z) ou les Z (cloison en X) décroissants (-1) ou croissants (+1). */
  side: -1 | 1;
}

/** Écart entre le plan de la cloison et le vantail coulissant (m). */
export const LEAF_GAP = 0.055;
/** Course du vantail : il découvre toute l'ouverture. */
export const doorTravel = (d: DoorDef) => d.width - 0.03;

export interface PartitionDef {
  id: string;
  /** La cloison suit l'axe X (à Z fixe) ou l'axe Z (à X fixe). */
  along: 'x' | 'z';
  at: number;
  from: number;
  to: number;
  door?: DoorDef;
}

export interface ChairDef {
  id: string;
  /** Poste de travail : position et orientation de la personne qui travaille. */
  work: Spot;
  /** Chaise tirée : légèrement reculée et tournée, pour s'y installer ou en se levant. */
  rest: Spot;
  /** Chaise libre, une fois la personne partie (rangée sous la table en salle de réunion). */
  idle: Spot;
  /** Orientation de la chaise quand on s'y installe (dos au bureau). */
  approachYaw: number;
}

export interface DeskDef {
  id: string;
  room: RoomId;
  x: number;
  z: number;
  /** Lacet du bureau : la personne est du côté +Z local et regarde vers -Z local. */
  yaw: number;
  chair: ChairDef;
  lamp: boolean;
}

export interface WindowDef {
  wall: 'back' | 'left';
  center: number;
  width: number;
  y: number;
  height: number;
}

export const FLOOR = {
  minX: -5.0,
  maxX: 5.6,
  minZ: -3.5,
  maxZ: 2.7,
  wallHeight: 1.62,
  wallThickness: 0.14,
  floorThickness: 0.2,
  partitionHeight: 1.25,
};

// L'avant du coussin s'arrête avant le pli du genou des plus petites figurines.
export const CHAIR_SEAT = { width: 0.3, depth: 0.25, height: 0.06, radius: 0.03, z: -0.03, top: 0.2, standOffset: 0.29 };
export const DESK_SIZE = { width: 1.2, depth: 0.6, height: 0.38 };

export const ELEVATOR = { z: 0.3, width: 0.74, height: 1.16, depth: 0.9 };

/** Bureau de l'administration : un coin vitré au sud de l'entrée. */
export const ADMIN_OFFICE = { minX: -3.95, maxX: -2.4, minZ: 1.25 };

export const ROOMS: RoomDef[] = [
  {
    id: 'direction',
    name: 'Bureau de la direction',
    minX: -5.0,
    maxX: -2.4,
    minZ: -3.5,
    maxZ: -0.8,
    floor: 'moquette',
    shot: { pos: [-2.62, 0.86, -0.98], target: [-4.05, 0.5, -2.75], fov: 62 },
    label: [-3.7, -1.12],
  },
  {
    id: 'entree',
    name: 'Entrée',
    minX: -5.0,
    maxX: -2.4,
    minZ: -0.8,
    maxZ: 2.7,
    floor: 'bois',
    shot: { pos: [-2.58, 0.98, 1.62], target: [-4.78, 0.64, 0.83], fov: 62 },
    label: [-3.7, 0.72],
  },
  {
    id: 'openspace',
    name: 'Open space',
    minX: -2.4,
    maxX: 2.4,
    minZ: -3.5,
    maxZ: 2.7,
    floor: 'bois',
    shot: { pos: [-2.13, 1.26, 1.22], target: [0.2, 0.62, -1.52], fov: 59 },
    label: [0, 2.2],
  },
  {
    id: 'reunion',
    name: 'Salle de réunion',
    minX: 2.4,
    maxX: 5.6,
    minZ: -3.5,
    maxZ: -0.4,
    floor: 'moquette',
    shot: { pos: [5.35, 0.88, -0.6], target: [3.55, 0.45, -2.45], fov: 62 },
    label: [4.0, -0.72],
  },
  {
    id: 'cafeteria',
    name: 'Cafétéria',
    minX: 2.4,
    maxX: 5.6,
    minZ: -0.4,
    maxZ: 2.7,
    floor: 'carrelage',
    shot: { pos: [3.15, 0.92, 2.62], target: [4.75, 0.4, 0.05], fov: 62 },
    label: [3.85, 1.15],
  },
  /** Bureau vitré de l'agent administratif, pris sur l'entrée : il dépend de la structure. */
  {
    id: 'administration',
    name: 'Administration',
    minX: ADMIN_OFFICE.minX,
    maxX: ADMIN_OFFICE.maxX,
    minZ: ADMIN_OFFICE.minZ,
    maxZ: FLOOR.maxZ,
    floor: 'moquette',
    // Depuis la façade ouverte, comme la maison de poupée : on voit l'agent de face.
    shot: { pos: [-2.6, 1.35, 3.6], target: [-3.3, 0.5, 1.85], fov: 52 },
    label: [-2.95, 1.47],
  },
];

export const PARTITIONS: PartitionDef[] = [
  {
    id: 'direction-est',
    along: 'z',
    at: -2.4,
    from: -3.5,
    to: -0.8,
    door: { id: 'porte-direction', center: -1.55, width: 0.74, slide: -1, side: -1 },
  },
  { id: 'direction-sud', along: 'x', at: -0.8, from: -5.0, to: -2.4 },
  {
    id: 'reunion-ouest',
    along: 'z',
    at: 2.4,
    from: -3.5,
    to: -0.4,
    door: { id: 'porte-reunion', center: -1.0, width: 0.74, slide: -1, side: 1 },
  },
  { id: 'reunion-sud', along: 'x', at: -0.4, from: 2.4, to: 5.6 },
  {
    id: 'administration-nord',
    along: 'x',
    at: ADMIN_OFFICE.minZ,
    from: ADMIN_OFFICE.minX,
    to: ADMIN_OFFICE.maxX,
    // Porte à l'ouest, face au chemin de l'ascenseur. Le vantail glisse vers l'est sur un rail
    // intérieur : ni ceux qui contournent l'angle, ni l'agent qui rejoint sa chaise ne le frôlent.
    door: { id: 'porte-administration', center: -3.45, width: 0.68, slide: 1, side: 1 },
  },
  { id: 'administration-ouest', along: 'z', at: ADMIN_OFFICE.minX, from: ADMIN_OFFICE.minZ, to: FLOOR.maxZ },
  { id: 'administration-est', along: 'z', at: ADMIN_OFFICE.maxX, from: ADMIN_OFFICE.minZ, to: FLOOR.maxZ },
];

export const WINDOWS: WindowDef[] = [
  { wall: 'back', center: -1.35, width: 1.5, y: 0.95, height: 0.78 },
  { wall: 'left', center: -2.62, width: 1.1, y: 0.95, height: 0.78 },
];

export const SIGN = { x: 1.0, y: 1.0, z: FLOOR.minZ };
export const CLOCK = { x: 2.12, y: 1.25 };
export const GOAL_BOARD = { x: -3.7, y: 1.02, width: 1.0, height: 0.62 };
export const MEETING_BOARD = { x: 4.0, y: 0.98, width: 1.45, height: 0.82 };
export const MEETING_TABLE = { x: 4.0, z: -1.95, width: 1.4, depth: 0.85, height: 0.38 };
export const COFFEE = { x: 4.85, z: -0.13, spoutZ: 0.175, yaw: 0, width: 0.95, depth: 0.5, height: 0.42 };
export const SOFA = {
  x: 3.25, z: -0.1, yaw: 0, width: 1.3, depth: 0.58,
  places: [-0.31, 0.31],
  cushion: { y: 0.19, z: 0.055, width: 0.6, height: 0.075, depth: 0.47 },
};
// Laisser une allée entre le canapé et la table pour se tourner et se lever.
export const COFFEE_TABLE = { x: SOFA.x, z: 0.91, radius: 0.3 };
export const TROPHY_SHELF = { z: 1.55, y: 0.95, width: 1.0 };
export const CREDENZA = { x: -4.84, z: -2.62, length: 1.0 };
export const PLANTS: { x: number; z: number; size: number; seed: number; pot: string }[] = [
  { x: -2.12, z: -3.22, size: 1.15, seed: 3, pot: '#c97b55' },
  { x: 2.12, z: 2.42, size: 0.95, seed: 9, pot: '#f1e9dd' },
  { x: 5.32, z: 2.42, size: 1.05, seed: 21, pot: '#c97b55' },
  { x: 2.72, z: 2.42, size: 0.8, seed: 14, pot: '#3f6f66' },
  { x: -2.12, z: 2.42, size: 1.0, seed: 6, pot: '#f1e9dd' },
  { x: -4.72, z: -1.05, size: 0.9, seed: 27, pot: '#c97b55' },
];
export const FLOOR_LAMPS: { x: number; z: number }[] = [
  { x: -4.72, z: -3.22 },
  { x: 4.1, z: -0.2 },
];
/** Espace métier, le long du mur gauche de l'entrée, entre l'ascenseur et la façade. */
export const BUSINESS = { x: -4.5, z: 1.95, yaw: Math.PI / 2 };
/** Parapheur au mur, au nord de l'ascenseur ; portemanteau dans le bureau de l'administration. */
export const PARAPHEUR = { x: -4.82, y: 0.46, z: -0.42 };
export const COAT_RACK = { x: -2.62, z: 1.64 };
/** Tabourets du mange-debout de la cafétéria. */
export const STOOLS = [
  { x: 4.18, z: 1.95 },
  { x: 5.02, z: 1.95 },
];

/** Chaise de poste dérivée d'un bureau (ou d'un bord de table). */
function chairFor(id: string, x: number, z: number, yaw: number, edge: number, approachYaw?: number, tuck = false): ChairDef {
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const workYaw = yaw + Math.PI;
  const rest = { x: x + fx * (edge + 0.25), z: z + fz * (edge + 0.25), yaw: approachYaw ?? yaw };
  return {
    id,
    work: { x: x + fx * (edge + 0.13), z: z + fz * (edge + 0.13), yaw: workYaw },
    rest,
    idle: tuck ? { x: x + fx * (edge + 0.16), z: z + fz * (edge + 0.16), yaw: workYaw } : rest,
    approachYaw: approachYaw ?? yaw,
  };
}

function desk(id: string, room: RoomId, x: number, z: number, yaw: number, lamp = false, approachYaw?: number): DeskDef {
  return { id, room, x, z, yaw, lamp, chair: chairFor(`chaise-${id}`, x, z, yaw, DESK_SIZE.depth / 2, approachYaw) };
}

/** Postes de l'open space : îlots de 4 bureaux face à face (2 visages, 2 écrans visibles). */
function openSpaceDesks(count: number): DeskDef[] {
  const pods = count <= 4 ? [-1.15] : [-1.95, 1.05];
  const out: DeskDef[] = [];
  let n = 0;
  for (const cz of pods) {
    // Ordre : rangée du fond (visage vers la caméra), puis rangée de devant (écran visible).
    const slots: [number, number, number][] = [
      [-0.625, cz - 0.31, Math.PI],
      [0.625, cz - 0.31, Math.PI],
      [-0.625, cz + 0.31, 0],
      [0.625, cz + 0.31, 0],
    ];
    for (const [x, z, yaw] of slots) {
      if (n >= count) break;
      out.push(desk(`poste-${n + 1}`, 'openspace', x, z, yaw));
      n++;
    }
  }
  return out;
}

function meetingChairs(): ChairDef[] {
  const t = MEETING_TABLE;
  const out: ChairDef[] = [];
  // Tête de table ouest : l'animateur.
  // Libres, les chaises de réunion sont rangées sous la table : on circule derrière sans les toucher.
  out.push(chairFor('reunion-tete-ouest', t.x, t.z, -Math.PI / 2, t.width / 2, undefined, true));
  for (const dx of [-0.45, 0, 0.45]) out.push(chairFor(`reunion-nord-${dx}`, t.x + dx, t.z, Math.PI, t.depth / 2, undefined, true));
  for (const dx of [-0.45, 0, 0.45]) out.push(chairFor(`reunion-sud-${dx}`, t.x + dx, t.z, 0, t.depth / 2, undefined, true));
  out.push(chairFor('reunion-tete-est', t.x, t.z, Math.PI / 2, t.width / 2, undefined, true));
  return out;
}

export interface OfficePlan {
  desks: DeskDef[];
  /** Bureau fermé de la personne qui anime (direction). */
  leadDesk: DeskDef;
  /** Bureau vitré de l'agent administratif. */
  adminDesk: DeskDef;
  meetingChairs: ChairDef[];
  obstacles: Obstacle[];
  spots: Record<string, Spot>;
  sofaSeats: { x: number; y: number; z: number; yaw: number }[];
  pods: number[];
  business: BusinessSpace;
}

export function buildPlan(openSpaceCount: number, business: BusinessSpace): OfficePlan {
  const leadDesk = desk('poste-direction', 'direction', -3.7, -2.25, Math.PI, true, Math.PI / 2);
  // Face à la façade : on voit le visage de l'agent administratif depuis la vue 3D.
  // Contre la façade, dans l'axe de la porte : il entre et va droit à sa chaise.
  const adminDesk = desk('poste-administration', 'administration', -3.3, 2.38, Math.PI, true);
  const desks = openSpaceDesks(openSpaceCount);
  const chairs = meetingChairs();
  const pods = openSpaceCount <= 4 ? [-1.15] : [-1.95, 1.05];

  const obstacles: Obstacle[] = [];
  for (const d of [leadDesk, adminDesk, ...desks]) {
    obstacles.push({ x: d.x, z: d.z, hw: DESK_SIZE.width / 2, hd: DESK_SIZE.depth / 2, yaw: d.yaw });
    // Zone de la chaise, qui roule entre le bureau et l'allée : jusqu'au bord du piètement
    // de la chaise tirée, pour que personne ne frôle une chaise libre.
    const fx = Math.sin(d.yaw);
    const fz = Math.cos(d.yaw);
    obstacles.push({ x: d.x + fx * 0.56, z: d.z + fz * 0.56, hw: 0.2, hd: 0.25, yaw: d.yaw });
  }
  const mt = MEETING_TABLE;
  obstacles.push({ x: mt.x, z: mt.z, hw: mt.width / 2 + 0.33, hd: mt.depth / 2 + 0.33, yaw: 0 });
  obstacles.push({ x: COFFEE.x, z: COFFEE.z, hw: COFFEE.width / 2, hd: COFFEE.depth / 2, yaw: 0 });
  obstacles.push({ x: SOFA.x, z: SOFA.z, hw: SOFA.width / 2, hd: SOFA.depth / 2, yaw: 0 });
  // Table basse, mange-debout, plantes, lampadaires, étagères, visiteur, espace métier
  obstacles.push({ x: COFFEE_TABLE.x, z: COFFEE_TABLE.z, hw: COFFEE_TABLE.radius, hd: COFFEE_TABLE.radius, yaw: 0 });
  obstacles.push({ x: 4.6, z: 1.6, hw: 0.28, hd: 0.28, yaw: 0 });
  for (const st of STOOLS) obstacles.push({ x: st.x, z: st.z, hw: 0.12, hd: 0.12, yaw: 0 });
  for (const p of [...PLANTS, ...FLOOR_LAMPS]) obstacles.push({ x: p.x, z: p.z, hw: 0.17, hd: 0.17, yaw: 0 });
  // Meuble bas sous la fenêtre de la direction, chaise visiteur
  obstacles.push({ x: CREDENZA.x, z: CREDENZA.z, hw: 0.17, hd: CREDENZA.length / 2, yaw: 0 });
  obstacles.push({ x: -3.7, z: -1.45, hw: 0.2, hd: 0.2, yaw: 0 });
  // La table et ses cartons, tournés le long du mur : le devant regarde la pièce, les cartons
  // sont au nord, et l'obstacle s'allonge de leur côté.
  obstacles.push({ x: BUSINESS.x, z: BUSINESS.z - 0.15, hw: 0.9, hd: 0.36, yaw: BUSINESS.yaw });
  obstacles.push({ x: COAT_RACK.x, z: COAT_RACK.z, hw: 0.14, hd: 0.14, yaw: 0 });

  // Les cuisses des figurines ne mesurent que 13,5 cm. Prendre appui près
  // du bord avant du coussin pour laisser les mollets et les talons dehors.
  const cushion = SOFA.cushion;
  const sofaSeats = SOFA.places.map((dx) => ({
    x: SOFA.x + dx,
    y: cushion.y + cushion.height / 2,
    z: SOFA.z + cushion.z + cushion.depth / 2 - 0.045,
    yaw: SOFA.yaw,
  }));

  return {
    desks,
    leadDesk,
    adminDesk,
    meetingChairs: chairs,
    obstacles,
    pods,
    business,
    sofaSeats,
    spots: {
      elevatorInside: { x: FLOOR.minX - FLOOR.wallThickness - 0.45, z: ELEVATOR.z, yaw: Math.PI / 2 },
      elevatorFront: { x: FLOOR.minX + 0.62, z: ELEVATOR.z, yaw: -Math.PI / 2 },
      coffee: { x: COFFEE.x - 0.12, z: COFFEE.z + 0.53, yaw: Math.PI },
      chatA: { x: 4.2, z: 1.42, yaw: Math.PI / 2 },
      chatB: { x: 4.95, z: 1.36, yaw: -Math.PI / 2 },
      window: { x: -1.35, z: -3.12, yaw: Math.PI },
    },
  };
}

/** Pièce qui contient un point (pour la vue Pièce et le mode réalisateur). */
export function roomAt(x: number, z: number): RoomDef | undefined {
  // La plus petite pièce qui contient le point : le bureau vitré l'emporte sur l'entrée.
  const area = (r: RoomDef) => (r.maxX - r.minX) * (r.maxZ - r.minZ);
  return ROOMS.filter((r) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ).sort((a, b) => area(a) - area(b))[0];
}
