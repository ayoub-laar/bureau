import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createTwoBoneResult, solveTwoBone } from '../avatar/ik.ts';
import { rng } from '../util/math.ts';

/** Position de l'extrémité calculée à partir des rotations trouvées (cinématique directe). */
function endOf(origin: THREE.Vector3, q1: THREE.Quaternion, q2P: THREE.Quaternion, l1: number, l2: number) {
  const elbow = new THREE.Vector3(0, -l1, 0).applyQuaternion(q1).add(origin);
  return new THREE.Vector3(0, -l2, 0).applyQuaternion(q2P).add(elbow);
}

describe('cinématique inverse à deux os', () => {
  const l1 = 0.135;
  const l2 = 0.125;
  const origin = new THREE.Vector3(0.058, -0.025, 0);
  const res = createTwoBoneResult();

  it('atteint exactement toute cible à portée', () => {
    const r = rng(42);
    for (let i = 0; i < 500; i++) {
      const dir = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize();
      const dist = 0.02 + r() * (l1 + l2 - 0.03);
      const target = origin.clone().addScaledVector(dir, dist);
      solveTwoBone(origin, target, new THREE.Vector3(0, 0, 1), l1, l2, res);
      expect(endOf(origin, res.q1, res.q2P, l1, l2).distanceTo(target)).toBeLessThan(1e-5);
      expect(res.error).toBe(0);
    }
  });

  it('plie le genou du côté du pôle', () => {
    const target = origin.clone().add(new THREE.Vector3(0, -0.2, 0));
    solveTwoBone(origin, target, new THREE.Vector3(0, 0, 1), l1, l2, res);
    const knee = new THREE.Vector3(0, -l1, 0).applyQuaternion(res.q1).add(origin);
    expect(knee.z).toBeGreaterThan(0.01);
  });

  it('reste stable hors de portée (jambe tendue, erreur signalée)', () => {
    const target = origin.clone().add(new THREE.Vector3(0, -0.5, 0.1));
    solveTwoBone(origin, target, new THREE.Vector3(0, 0, 1), l1, l2, res);
    expect(res.error).toBeGreaterThan(0.2);
    const end = endOf(origin, res.q1, res.q2P, l1, l2);
    expect(Number.isFinite(end.x + end.y + end.z)).toBe(true);
  });
});
