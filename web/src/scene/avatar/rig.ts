import * as THREE from 'three';
import type { Appearance } from './appearance.ts';
import { capsule, lathe, roundedBox, roundedCylinder, sphere, torus } from '../util/geometry.ts';
import { glow, mat, mix, shade } from '../util/materials.ts';
import { mergeStaticChildren } from '../util/merge.ts';

/**
 * Figurine de 3 têtes de haut, construite en formes arrondies.
 * Unités : la figurine mesure ~0,98 (avant le facteur de taille de l'apparence).
 * Convention : la figurine regarde vers +Z, sa gauche est +X.
 */
export const DIMS = {
  ankleY: 0.045,
  shin: 0.125,
  shinRadius: 0.043,
  thigh: 0.135,
  thighRadius: 0.05,
  hipX: 0.058,
  hipY: -0.025,
  spineY: 0.03,
  chestY: 0.12,
  neckY: 0.165,
  headY: 0.15,
  shoulderX: 0.112,
  shoulderY: 0.1,
  upperArm: 0.118,
  foreArm: 0.108,
  palm: 0.03,
  footBallZ: 0.065,
  footHeelZ: -0.04,
} as const;

export const HEAD_R = new THREE.Vector3(0.166, 0.158, 0.16);
/** Hauteur du bassin debout, genoux très légèrement fléchis. */
export const PELVIS_STAND = DIMS.ankleY + DIMS.shin + DIMS.thigh - DIMS.hipY - 0.006;

export interface Limb {
  side: 1 | -1;
  upper: THREE.Group;
  lower: THREE.Group;
  end: THREE.Group;
  /** Position de l'articulation racine dans l'espace du parent. */
  origin: THREE.Vector3;
  l1: number;
  l2: number;
}

export interface FaceRig {
  eyes: THREE.Mesh[];
  eyeScaleY: number;
  pupilsGroup: THREE.Group[];
  brows: THREE.Mesh[];
  browBase: { position: THREE.Vector3; quaternion: THREE.Quaternion }[];
  smile: THREE.Mesh;
  /** Moue : l'arc du sourire retourné (mauvaise nouvelle). */
  frown: THREE.Mesh;
  mouth: THREE.Mesh;
}

export interface Rig {
  root: THREE.Group;
  /** Groupe redimensionné (facteur de taille de l'apparence). */
  body: THREE.Group;
  scale: number;
  pelvis: THREE.Group;
  spine: THREE.Group;
  chest: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  arms: [Limb, Limb];
  legs: [Limb, Limb];
  face: FaceRig;
  hands: [THREE.Group, THREE.Group];
}

const Z = new THREE.Vector3(0, 0, 1);

function m(geo: THREE.BufferGeometry, material: THREE.Material, shadow = true) {
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  return mesh;
}

function ellipsoid(rx: number, ry: number, rz: number, material: THREE.Material, seg = 24, shadow = true) {
  const mesh = m(sphere(seg), material, shadow);
  mesh.scale.set(rx, ry, rz);
  return mesh;
}

function headSurface(az: number, el: number, inset = 0) {
  const d = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  const p = new THREE.Vector3(d.x * HEAD_R.x, d.y * HEAD_R.y, d.z * HEAD_R.z);
  const n = new THREE.Vector3(p.x / HEAD_R.x ** 2, p.y / HEAD_R.y ** 2, p.z / HEAD_R.z ** 2).normalize();
  p.addScaledVector(n, -inset);
  return { p, n };
}

function placeOnHead(obj: THREE.Object3D, az: number, el: number, inset = 0, roll = 0) {
  const { p, n } = headSurface(az, el, inset);
  obj.position.copy(p);
  obj.quaternion.setFromUnitVectors(Z, n);
  if (roll) obj.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(Z, roll));
  return obj;
}

// Profil du buste (rayon, hauteur au-dessus de la colonne).
const TORSO_PROFILE: [number, number][] = [
  [0.0, -0.062],
  [0.07, -0.058],
  [0.106, -0.036],
  [0.12, 0.0],
  [0.124, 0.05],
  [0.12, 0.108],
  [0.108, 0.16],
  [0.09, 0.205],
  [0.064, 0.244],
  [0.034, 0.27],
  [0.0, 0.279],
];
const TORSO_DEPTH = 0.8;

function torsoRadiusAt(y: number) {
  for (let i = 0; i < TORSO_PROFILE.length - 1; i++) {
    const [r0, y0] = TORSO_PROFILE[i]!;
    const [r1, y1] = TORSO_PROFILE[i + 1]!;
    if (y >= y0 && y <= y1) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
  }
  return 0;
}

/** Point de la face avant du buste (espace de la colonne). */
function torsoFront(y: number, x = 0, build = 1, inset = 0) {
  const r = torsoRadiusAt(y);
  const rx = r * build;
  const rz = r * TORSO_DEPTH;
  const zz = rz * Math.sqrt(Math.max(0, 1 - (x / Math.max(rx, 1e-4)) ** 2));
  const n = new THREE.Vector3(x / Math.max(rx * rx, 1e-6), 0, zz / Math.max(rz * rz, 1e-6)).normalize();
  return { p: new THREE.Vector3(x, y, zz - inset), n };
}

function placeOnTorso(obj: THREE.Object3D, y: number, x: number, build: number, inset = 0, roll = 0) {
  const { p, n } = torsoFront(y, x, build, inset);
  obj.position.copy(p);
  obj.quaternion.setFromUnitVectors(Z, n);
  if (roll) obj.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(Z, roll));
  return obj;
}

/** Calotte de cheveux qui épouse le crâne (franges nettes, sans « visière »). */
function hairShell(material: THREE.Material, phiHalf: number, thetaLen: number, grow = 1.075, roll = 0, yaw = 0) {
  const g = new THREE.SphereGeometry(1, 48, 24, Math.PI / 2 - phiHalf, phiHalf * 2, 0, thetaLen);
  const mesh = new THREE.Mesh(g, material);
  mesh.scale.set(HEAD_R.x * grow, HEAD_R.y * grow, HEAD_R.z * grow);
  mesh.position.set(0, 0.012, 0.0);
  mesh.rotation.set(0, yaw, roll);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function buildHair(a: Appearance, head: THREE.Group) {
  const hm = mat(a.hair.color, { roughness: 0.62 });
  const hm2 = mat(a.hair.color, { roughness: 0.62, side: THREE.DoubleSide });
  const accent = mat(a.hair.accent ?? shade(a.hair.color, 0.2), { roughness: 0.7 });
  const add = <T extends THREE.Object3D>(o: T): T => {
    head.add(o);
    return o;
  };

  switch (a.hair.style) {
    case 'bob': {
      add(ellipsoid(0.178, 0.17, 0.174, hm, 56)).position.set(0, 0.022, -0.02);
      const back = add(ellipsoid(0.19, 0.152, 0.17, hm, 48));
      back.position.set(0, -0.045, -0.045);
      add(hairShell(hm2, 1.05, 1.3, 1.08));
      for (const s of [1, -1]) {
        const side = ellipsoid(0.052, 0.092, 0.066, hm, 24);
        side.position.set(s * 0.148, -0.058, 0.022);
        side.rotation.z = s * 0.12;
        add(side);
      }
      break;
    }
    case 'curly': {
      add(ellipsoid(0.165, 0.167, 0.173, hm, 56)).position.set(0, 0.026, -0.024);
      const curls: [number, number, number][] = [
        // [azimut, élévation, rayon]
        [0, 1.45, 0.064],
        [0.35, 0.95, 0.06],
        [-0.35, 0.95, 0.06],
        [1.15, 0.85, 0.058],
        [-1.15, 0.85, 0.058],
        [2.0, 0.75, 0.058],
        [-2.0, 0.75, 0.058],
        [2.8, 0.8, 0.06],
        [-2.75, 0.55, 0.056],
        [2.6, 0.3, 0.052],
        [1.6, 0.35, 0.05],
        [-1.6, 0.35, 0.05],
        [0.0, 0.62, 0.05],
      ];
      for (const [az, el, r] of curls) {
        const c = ellipsoid(r, r * 0.92, r, hm, 18);
        const { p } = headSurface(az, el, 0);
        c.position.copy(p).multiplyScalar(0.98).add(new THREE.Vector3(0, 0.018, -0.012));
        add(c);
      }
      break;
    }
    case 'bun': {
      add(ellipsoid(0.165, 0.17, 0.174, hm, 56)).position.set(0, 0.022, -0.024);
      const bun = add(ellipsoid(0.074, 0.07, 0.074, hm, 24));
      bun.position.set(0, 0.205, -0.055);
      const tie = new THREE.Mesh(torus(0.05, 0.012, Math.PI * 2, 10, 24), accent);
      tie.position.set(0, 0.155, -0.045);
      tie.rotation.x = Math.PI / 2 + 0.35;
      tie.castShadow = true;
      add(tie);
      add(hairShell(hm2, 0.95, 1.22, 1.075, -0.38, 0.12));
      for (const s of [1, -1]) {
        const strand = m(capsule(0.017, 0.07), hm);
        strand.position.set(s * 0.148, -0.045, 0.055);
        strand.rotation.z = s * 0.08;
        add(strand);
      }
      break;
    }
    case 'cap': {
      add(ellipsoid(0.17, 0.154, 0.172, hm, 56)).position.set(0, 0.0, -0.03);
      const capMat = mat(a.hair.accent ?? '#2f3b55', { roughness: 0.75 });
      const dome = m(
        new THREE.SphereGeometry(1, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2),
        capMat,
      );
      dome.scale.set(0.182, 0.16, 0.186);
      dome.position.set(0, 0.04, -0.012);
      dome.rotation.x = -0.12;
      add(dome);
      const visor = ellipsoid(0.12, 0.014, 0.1, capMat, 24);
      visor.position.set(0, 0.052, 0.165);
      visor.rotation.x = 0.16;
      add(visor);
      const button = ellipsoid(0.018, 0.012, 0.018, capMat, 12);
      button.position.set(0, 0.2, -0.04);
      add(button);
      break;
    }
    case 'short': {
      // Coupe courte, raie sur le côté : oreilles dégagées, mèche avant.
      add(ellipsoid(0.168, 0.164, 0.174, hm, 56)).position.set(0, 0.03, -0.026);
      const nape = add(ellipsoid(0.15, 0.085, 0.1, hm, 32));
      nape.position.set(0, -0.055, -0.085);
      const quiff = ellipsoid(0.115, 0.052, 0.07, hm, 32);
      placeOnHead(quiff, -0.2, 0.78, -0.022, 0.25);
      add(quiff);
      const side = ellipsoid(0.07, 0.04, 0.055, hm, 24);
      placeOnHead(side, 0.75, 0.62, -0.016, -0.3);
      add(side);
      break;
    }
    case 'long': {
      // Cheveux longs, raie de côté : un rideau qui tombe dans le dos.
      add(ellipsoid(0.176, 0.17, 0.176, hm, 56)).position.set(0, 0.022, -0.022);
      add(hairShell(hm2, 0.92, 1.18, 1.075, 0.32, -0.12));
      const curtain = add(ellipsoid(0.168, 0.2, 0.088, hm, 40));
      curtain.position.set(0, -0.1, -0.098);
      for (const s of [1, -1]) {
        const side = ellipsoid(0.048, 0.125, 0.058, hm, 24);
        side.position.set(s * 0.15, -0.085, 0.0);
        side.rotation.z = s * 0.06;
        add(side);
      }
      break;
    }
    case 'puffs': {
      add(ellipsoid(0.172, 0.17, 0.174, hm, 56)).position.set(0, 0.022, -0.022);
      for (const s of [1, -1]) {
        const puff = ellipsoid(0.078, 0.074, 0.074, hm, 22);
        puff.position.set(s * 0.13, 0.15, -0.03);
        add(puff);
        const tie = new THREE.Mesh(torus(0.04, 0.01, Math.PI * 2, 8, 20), mat('#f07ca0', { roughness: 0.6 }));
        tie.position.set(s * 0.105, 0.108, -0.025);
        tie.rotation.set(Math.PI / 2, 0, s * 0.7);
        add(tie);
      }
      add(hairShell(hm2, 0.85, 1.18, 1.075));
      break;
    }
  }
}

function buildFace(a: Appearance, head: THREE.Group): FaceRig {
  const skin = mat(a.skin, { roughness: 0.58 });
  const eyeMat = mat('#1c1822', { roughness: 0.22 });
  const shine = glow('#ffffff', 1.0);

  // Crâne
  head.add(ellipsoid(HEAD_R.x, HEAD_R.y, HEAD_R.z, skin, 56));

  // Oreilles
  for (const s of [1, -1]) {
    const ear = ellipsoid(0.02, 0.032, 0.028, skin, 16);
    ear.position.set(s * 0.162, -0.012, -0.004);
    head.add(ear);
  }
  // Nez discret
  const nose = ellipsoid(0.017, 0.014, 0.014, skin, 16);
  placeOnHead(nose, 0, -0.1, 0.006);
  head.add(nose);

  // Joues
  const blush = mat(mix(a.skin, '#ff8f86', 0.42), { roughness: 0.7 });
  for (const s of [1, -1]) {
    const cheek = ellipsoid(0.026, 0.016, 0.008, blush, 16, false);
    placeOnHead(cheek, s * 0.6, -0.2, 0.003);
    head.add(cheek);
  }

  // Grands yeux simples, avec reflet
  const eyes: THREE.Mesh[] = [];
  const pupils: THREE.Group[] = [];
  for (const s of [1, -1]) {
    const holder = new THREE.Group();
    placeOnHead(holder, s * 0.34, -0.02, 0.004);
    const eye = ellipsoid(0.025, 0.034, 0.012, eyeMat, 20, false);
    const spark = new THREE.Mesh(sphere(10), shine);
    spark.scale.set(0.3, 0.22, 0.5);
    spark.position.set(0.32, 0.42, 0.75);
    eye.add(spark);
    holder.add(eye);
    head.add(holder);
    eyes.push(eye);
    pupils.push(holder);
  }

  // Sourcils
  const browMat = mat(shade(a.hair.color, -0.02), { roughness: 0.7 });
  const brows: THREE.Mesh[] = [];
  const browBase: FaceRig['browBase'] = [];
  for (const s of [1, -1]) {
    const brow = m(capsule(0.0058, 0.017, 8), browMat, false);
    placeOnHead(brow, s * 0.33, 0.14, 0.0015, Math.PI / 2 - s * 0.12);
    head.add(brow);
    brows.push(brow);
    browBase.push({ position: brow.position.clone(), quaternion: brow.quaternion.clone() });
  }

  // Bouche : sourire au repos, ouverture quand il parle
  const mouthMat = mat('#4a1d2a', { roughness: 0.6 });
  const arc = Math.PI * 0.82;
  const smile = new THREE.Mesh(torus(0.019, 0.0052, arc, 8, 20), mouthMat);
  placeOnHead(smile, 0, -0.33, 0.001);
  smile.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(Z, -Math.PI / 2 - arc / 2));
  head.add(smile);

  // Moue : un arc plus court, ouvert vers le bas, à la même hauteur que le sourire.
  const frownArc = Math.PI * 0.62;
  const frown = new THREE.Mesh(torus(0.016, 0.0052, frownArc, 8, 20), mouthMat);
  placeOnHead(frown, 0, -0.43, 0.001);
  frown.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(Z, Math.PI / 2 - frownArc / 2));
  frown.visible = false;
  head.add(frown);

  const mouth = ellipsoid(0.022, 0.016, 0.009, mouthMat, 18, false);
  placeOnHead(mouth, 0, -0.34, 0.004);
  mouth.visible = false;
  head.add(mouth);

  return { eyes, eyeScaleY: 0.034, pupilsGroup: pupils, brows, browBase, smile, frown, mouth };
}

function buildAccessory(a: Appearance, head: THREE.Group, chest: THREE.Group) {
  switch (a.accessory) {
    case 'glasses': {
      const frame = mat('#2a2431', { roughness: 0.35 });
      for (const s of [1, -1]) {
        const rim = new THREE.Mesh(torus(0.033, 0.0042, Math.PI * 2, 8, 32), frame);
        const { p, n } = headSurface(s * 0.34, -0.02, 0);
        rim.position.copy(p).addScaledVector(n, 0.016);
        rim.quaternion.setFromUnitVectors(Z, new THREE.Vector3(n.x * 0.5, n.y * 0.3, 1).normalize());
        rim.castShadow = true;
        head.add(rim);
        const temple = m(capsule(0.0036, 0.085, 6), frame);
        temple.rotation.x = Math.PI / 2;
        temple.position.set(s * 0.153, 0.006, 0.085);
        head.add(temple);
      }
      const bridge = m(capsule(0.0045, 0.03, 6), frame);
      bridge.rotation.z = Math.PI / 2;
      bridge.position.set(0, 0.002, 0.17);
      head.add(bridge);
      break;
    }
    case 'headphones': {
      const dark = mat('#2b2d3a', { roughness: 0.45 });
      const cushion = mat(a.color, { roughness: 0.7 });
      const band = new THREE.Mesh(torus(0.098, 0.012, Math.PI * 1.25, 10, 32), dark);
      band.rotation.set(Math.PI / 2 + 0.25, 0, -Math.PI * 0.125 + Math.PI);
      band.position.set(0, 0.17, -0.012);
      band.castShadow = true;
      chest.add(band);
      for (const s of [1, -1]) {
        const cup = m(roundedCylinder(0.04, 0.03, 0.012), dark);
        cup.rotation.z = Math.PI / 2;
        cup.rotation.y = s * 0.5;
        cup.position.set(s * 0.085, 0.165, 0.05);
        chest.add(cup);
        const pad = m(roundedCylinder(0.032, 0.012, 0.005), cushion);
        pad.rotation.z = Math.PI / 2;
        pad.rotation.y = s * 0.5;
        pad.position.set(s * 0.07, 0.165, 0.06);
        chest.add(pad);
      }
      break;
    }
    case 'earrings': {
      const gold = mat('#e8c06a', { roughness: 0.3, metalness: 0.6 });
      for (const s of [1, -1]) {
        const ring = new THREE.Mesh(torus(0.014, 0.0035, Math.PI * 2, 8, 20), gold);
        ring.position.set(s * 0.166, -0.052, 0.0);
        ring.rotation.y = Math.PI / 2;
        head.add(ring);
      }
      break;
    }
    case 'lanyard': {
      const strap = mat('#ff7b54', { roughness: 0.6 });
      const loop = new THREE.Mesh(torus(0.07, 0.006, Math.PI * 2, 8, 32), strap);
      loop.rotation.x = Math.PI / 2 + 0.55;
      loop.position.set(0, 0.12, 0.02);
      chest.add(loop);
      const card = m(roundedBox(0.05, 0.064, 0.008, 0.006, 2), mat('#fbf6ee', { roughness: 0.5 }));
      card.position.set(0, 0.02, 0.0);
      placeOnTorso(card, 0.11, 0, a.build, -0.006);
      card.position.y -= DIMS.chestY;
      chest.add(card);
      const stripe = m(roundedBox(0.05, 0.016, 0.009, 0.004, 2), strap, false);
      stripe.position.copy(card.position).add(new THREE.Vector3(0, 0.022, 0.0005));
      stripe.quaternion.copy(card.quaternion);
      chest.add(stripe);
      break;
    }
    default:
      break;
  }
}

function buildTop(a: Appearance, spine: THREE.Group) {
  const top = mat(a.top.color, { roughness: 0.86 });
  const accent = mat(a.top.accent, { roughness: 0.8 });
  const darker = mat(shade(a.top.color, -0.07), { roughness: 0.86 });
  const b = a.build;

  const torsoGeo = lathe('torso', TORSO_PROFILE, 32, 6);
  const torso = m(torsoGeo, top);
  torso.scale.set(b, 1, TORSO_DEPTH);
  spine.add(torso);

  const add = (o: THREE.Object3D) => {
    spine.add(o);
    return o;
  };
  switch (a.top.style) {
    case 'blazer': {
      const shirt = ellipsoid(0.04, 0.062, 0.012, accent, 18, false);
      placeOnTorso(shirt, 0.215, 0, b, 0.004);
      add(shirt);
      for (const s of [1, -1]) {
        const lapel = ellipsoid(0.026, 0.08, 0.007, mat(shade(a.top.color, 0.05), { roughness: 0.8 }), 18, false);
        placeOnTorso(lapel, 0.175, s * 0.045, b, 0.002, s * 0.42);
        add(lapel);
      }
      for (const y of [0.08, 0.035]) {
        const button = ellipsoid(0.009, 0.009, 0.005, mat('#1d1b26', { roughness: 0.4 }), 10, false);
        placeOnTorso(button, y, 0, b, -0.002);
        add(button);
      }
      break;
    }
    case 'hoodie': {
      const hood = new THREE.Mesh(torus(0.07, 0.034, Math.PI * 2, 12, 28), top);
      hood.position.set(0, 0.258, -0.03);
      hood.rotation.x = Math.PI / 2 - 0.5;
      hood.castShadow = true;
      add(hood);
      const pocket = ellipsoid(0.078, 0.04, 0.006, darker, 20, false);
      placeOnTorso(pocket, 0.035, 0, b, 0.003);
      add(pocket);
      for (const s of [1, -1]) {
        const string = m(capsule(0.0045, 0.06, 6), accent, false);
        const { p } = torsoFront(0.2, s * 0.025, b, -0.006);
        string.position.copy(p);
        string.rotation.x = -0.25;
        add(string);
      }
      break;
    }
    case 'sweater': {
      const collar = new THREE.Mesh(torus(0.05, 0.022, Math.PI * 2, 12, 28), accent);
      collar.position.set(0, 0.266, 0);
      collar.rotation.x = Math.PI / 2;
      collar.castShadow = true;
      add(collar);
      const hem = new THREE.Mesh(torus(0.113, 0.014, Math.PI * 2, 10, 36), accent);
      hem.position.set(0, -0.034, 0);
      hem.rotation.x = Math.PI / 2;
      hem.scale.set(b, TORSO_DEPTH, 1);
      add(hem);
      break;
    }
    case 'shirt': {
      for (const s of [1, -1]) {
        const collar = ellipsoid(0.034, 0.02, 0.01, accent, 14, false);
        placeOnTorso(collar, 0.25, s * 0.03, b, -0.004, s * 0.6);
        add(collar);
      }
      for (const y of [0.18, 0.12, 0.06]) {
        const button = ellipsoid(0.008, 0.008, 0.004, accent, 10, false);
        placeOnTorso(button, y, 0, b, -0.002);
        add(button);
      }
      const pocket = ellipsoid(0.026, 0.024, 0.006, darker, 12, false);
      placeOnTorso(pocket, 0.15, 0.055, b, 0.001);
      add(pocket);
      break;
    }
    case 'cardigan': {
      const tee = ellipsoid(0.042, 0.13, 0.012, accent, 20, false);
      placeOnTorso(tee, 0.12, 0, b, 0.004);
      add(tee);
      for (const y of [0.16, 0.1, 0.04]) {
        const button = ellipsoid(0.008, 0.008, 0.004, darker, 10, false);
        placeOnTorso(button, y, 0.05, b, -0.002);
        add(button);
      }
      break;
    }
  }
}

export function buildRig(a: Appearance): Rig {
  const root = new THREE.Group();
  root.name = `${a.id}-root`;
  const body = new THREE.Group();
  body.scale.setScalar(a.scale);
  root.add(body);

  const skin = mat(a.skin, { roughness: 0.58 });
  const top = mat(a.top.color, { roughness: 0.86 });
  const bottom = mat(a.bottom.color, { roughness: 0.88 });
  const cuffMat = mat(shade(a.top.color, -0.08), { roughness: 0.86 });

  const pelvis = new THREE.Group();
  pelvis.position.y = PELVIS_STAND;
  body.add(pelvis);
  const hips = ellipsoid(0.113 * a.build, 0.082, 0.094, bottom, 28);
  hips.position.set(0, -0.004, -0.004);
  pelvis.add(hips);

  const spine = new THREE.Group();
  spine.position.y = DIMS.spineY;
  pelvis.add(spine);
  buildTop(a, spine);

  const chest = new THREE.Group();
  chest.position.y = DIMS.chestY;
  spine.add(chest);

  const neck = new THREE.Group();
  neck.position.y = DIMS.neckY;
  chest.add(neck);
  const neckMesh = m(capsule(0.04, 0.03, 12), skin);
  neckMesh.position.y = 0.025;
  neck.add(neckMesh);

  const head = new THREE.Group();
  head.position.y = DIMS.headY;
  neck.add(head);
  const face = buildFace(a, head);
  buildHair(a, head);
  buildAccessory(a, head, chest);

  const shortSleeves = a.top.style === 'shirt';
  const hands: THREE.Group[] = [];

  const makeArm = (side: 1 | -1): Limb => {
    const upper = new THREE.Group();
    const origin = new THREE.Vector3(side * DIMS.shoulderX * a.build, DIMS.shoulderY, 0);
    upper.position.copy(origin);
    chest.add(upper);
    const shoulder = ellipsoid(0.042, 0.042, 0.042, top, 16);
    upper.add(shoulder);
    const upperMesh = m(capsule(0.036, DIMS.upperArm), top);
    upperMesh.position.y = -DIMS.upperArm / 2;
    upper.add(upperMesh);
    if (shortSleeves) {
      const cuff = new THREE.Mesh(torus(0.036, 0.008, Math.PI * 2, 8, 20), cuffMat);
      cuff.position.y = -DIMS.upperArm * 0.72;
      cuff.rotation.x = Math.PI / 2;
      upper.add(cuff);
    }

    const lower = new THREE.Group();
    lower.position.y = -DIMS.upperArm;
    upper.add(lower);
    const foreMesh = m(capsule(0.032, DIMS.foreArm), shortSleeves ? skin : top);
    foreMesh.position.y = -DIMS.foreArm / 2;
    lower.add(foreMesh);
    if (!shortSleeves) {
      const cuff = new THREE.Mesh(torus(0.031, 0.009, Math.PI * 2, 8, 20), cuffMat);
      cuff.position.y = -DIMS.foreArm + 0.012;
      cuff.rotation.x = Math.PI / 2;
      lower.add(cuff);
    }

    const hand = new THREE.Group();
    hand.position.y = -DIMS.foreArm;
    lower.add(hand);
    const palm = ellipsoid(0.034, 0.04, 0.026, skin, 20);
    palm.position.set(0, -DIMS.palm, 0);
    hand.add(palm);
    const thumb = m(capsule(0.012, 0.022, 8), skin);
    thumb.position.set(-side * 0.026, -0.022, -0.006);
    thumb.rotation.z = -side * 0.55;
    hand.add(thumb);
    hands.push(hand);

    return { side, upper, lower, end: hand, origin, l1: DIMS.upperArm, l2: DIMS.foreArm };
  };

  const makeLeg = (side: 1 | -1): Limb => {
    const upper = new THREE.Group();
    const origin = new THREE.Vector3(side * DIMS.hipX * a.build, DIMS.hipY, 0);
    upper.position.copy(origin);
    pelvis.add(upper);
    const thighMesh = m(capsule(DIMS.thighRadius, DIMS.thigh), bottom);
    thighMesh.position.y = -DIMS.thigh / 2;
    upper.add(thighMesh);

    const lower = new THREE.Group();
    lower.position.y = -DIMS.thigh;
    upper.add(lower);
    const shinMesh = m(capsule(DIMS.shinRadius, DIMS.shin), bottom);
    shinMesh.position.y = -DIMS.shin / 2;
    lower.add(shinMesh);

    const foot = new THREE.Group();
    foot.position.y = -DIMS.shin;
    lower.add(foot);
    const shoe = ellipsoid(0.047, 0.036, 0.078, mat(a.shoes.color, { roughness: 0.7 }), 24);
    shoe.position.set(0, -0.012, 0.024);
    foot.add(shoe);
    const sole = ellipsoid(0.05, 0.014, 0.081, mat(a.shoes.sole, { roughness: 0.8 }), 24);
    sole.position.set(0, -0.033, 0.024);
    foot.add(sole);
    return { side, upper, lower, end: foot, origin, l1: DIMS.thigh, l2: DIMS.shin };
  };

  const arms: [Limb, Limb] = [makeArm(1), makeArm(-1)];
  const legs: [Limb, Limb] = [makeLeg(1), makeLeg(-1)];

  // Fusion des pièces fixes de chaque os (les traits du visage animés restent séparés).
  const keep = new Set<THREE.Object3D>([face.smile, face.frown, face.mouth, ...face.brows]);
  for (const g of [pelvis, spine, chest, neck, head, ...arms.flatMap((l) => [l.upper, l.lower, l.end]), ...legs.flatMap((l) => [l.upper, l.lower, l.end])]) {
    mergeStaticChildren(g, keep);
  }

  return {
    root,
    body,
    scale: a.scale,
    pelvis,
    spine,
    chest,
    neck,
    head,
    arms,
    legs,
    face,
    hands: [hands[0]!, hands[1]!],
  };
}
