import * as THREE from 'three';

/**
 * Cinématique inverse à deux os (bras, jambes), solution analytique.
 * Tout est exprimé dans l'espace du parent du premier os. Les os pointent vers -Y local.
 * L'articulation du milieu (coude, genou) est une charnière autour de l'axe X local,
 * commun aux deux os : jamais de torsion parasite.
 */
export interface TwoBoneResult {
  /** Rotation du premier os dans l'espace parent. */
  q1: THREE.Quaternion;
  /** Rotation locale du second os (relative au premier). */
  q2: THREE.Quaternion;
  /** Orientation du second os dans l'espace parent. */
  q2P: THREE.Quaternion;
  /** Distance restante quand la cible est hors d'atteinte. */
  error: number;
}

const _dir = new THREE.Vector3();
const _u = new THREE.Vector3();
const _b1 = new THREE.Vector3();
const _b2 = new THREE.Vector3();
const _elbow = new THREE.Vector3();
const _end = new THREE.Vector3();
const _hinge = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _qInv = new THREE.Quaternion();

export function createTwoBoneResult(): TwoBoneResult {
  return {
    q1: new THREE.Quaternion(),
    q2: new THREE.Quaternion(),
    q2P: new THREE.Quaternion(),
    error: 0,
  };
}

function frameQuat(hinge: THREE.Vector3, boneDir: THREE.Vector3, out: THREE.Quaternion) {
  _y.copy(boneDir).negate();
  _z.crossVectors(hinge, _y).normalize();
  _m.makeBasis(hinge, _y, _z);
  return out.setFromRotationMatrix(_m);
}

export function solveTwoBone(
  origin: THREE.Vector3,
  target: THREE.Vector3,
  pole: THREE.Vector3,
  l1: number,
  l2: number,
  out: TwoBoneResult,
): TwoBoneResult {
  _dir.subVectors(target, origin);
  let dist = _dir.length();
  if (dist < 1e-6) {
    _dir.set(0, -1, 0);
    dist = 1e-6;
  } else {
    _dir.divideScalar(dist);
  }
  const maxReach = l1 + l2 - 1e-4;
  const minReach = Math.abs(l1 - l2) + 1e-4;
  out.error = Math.max(0, dist - maxReach);
  const d = Math.min(Math.max(dist, minReach), maxReach);

  // Direction du coude : le pôle projeté perpendiculairement à l'axe épaule-cible.
  _u.copy(pole).addScaledVector(_dir, -pole.dot(_dir));
  if (_u.lengthSq() < 1e-8) {
    _u.set(0, 0, 1).addScaledVector(_dir, -_dir.z);
    if (_u.lengthSq() < 1e-8) _u.set(1, 0, 0).addScaledVector(_dir, -_dir.x);
  }
  _u.normalize();

  const cosA = Math.min(1, Math.max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  _b1.copy(_dir).multiplyScalar(cosA).addScaledVector(_u, sinA).normalize();
  _elbow.copy(origin).addScaledVector(_b1, l1);
  _end.copy(origin).addScaledVector(_dir, d);
  _b2.subVectors(_end, _elbow).normalize();

  _hinge.crossVectors(_u, _dir).normalize();

  frameQuat(_hinge, _b1, out.q1);
  frameQuat(_hinge, _b2, out.q2P);
  _qInv.copy(out.q1).invert();
  out.q2.multiplyQuaternions(_qInv, out.q2P);
  return out;
}

const _x = new THREE.Vector3();
const _yy = new THREE.Vector3();
const _zz = new THREE.Vector3();
const _mm = new THREE.Matrix4();

/**
 * Orientation d'une main à partir de la direction des doigts (-Y local)
 * et de la direction de la paume (-Z local).
 */
export function handQuat(fingerDir: THREE.Vector3, palmDir: THREE.Vector3, out: THREE.Quaternion) {
  _yy.copy(fingerDir).normalize().negate();
  _zz.copy(palmDir).negate();
  _zz.addScaledVector(_yy, -_zz.dot(_yy));
  if (_zz.lengthSq() < 1e-8) _zz.set(0, 0, 1);
  _zz.normalize();
  _x.crossVectors(_yy, _zz).normalize();
  _mm.makeBasis(_x, _yy, _zz);
  return out.setFromRotationMatrix(_mm);
}
