import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Gait } from '../avatar/gait.ts';

/**
 * « Sans pied qui glisse » : un pied en appui ne bouge jamais dans le monde.
 * On simule une marche (ligne droite, virage, arrêt, rotation sur place).
 */
function simulate(path: (t: number) => { pos: THREE.Vector3; yaw: number }, duration: number, dt = 1 / 60) {
  const start = path(0);
  const gait = new Gait(start.pos.clone(), start.yaw, { stanceHalf: 0.062, stepHeight: 1, scale: 1 });
  let steps = 0;
  gait.onStep = () => steps++;
  let maxSlide = 0;
  const planted: (THREE.Vector3 | null)[] = [null, null];
  const prev = start.pos.clone();
  for (let t = 0; t <= duration; t += dt) {
    const { pos, yaw } = path(t);
    const vel = pos.clone().sub(prev).divideScalar(dt);
    gait.update(dt, pos, yaw, vel, false);
    prev.copy(pos);
    gait.feet.forEach((f, i) => {
      if (f.planted) {
        if (planted[i]) maxSlide = Math.max(maxSlide, planted[i]!.distanceTo(f.pos));
        else planted[i] = f.pos.clone();
      } else planted[i] = null;
      // Jamais les deux pieds en l'air en marchant.
    });
    expect(gait.feet.some((f) => f.planted)).toBe(true);
  }
  return { gait, steps, maxSlide };
}

describe('marche aux pieds verrouillés', () => {
  it('ligne droite puis arrêt : aucun glissement, des pas alternés', () => {
    const speed = 0.7;
    const { gait, steps, maxSlide } = simulate((t) => {
      const d = Math.min(t, 3) * speed; // marche 3 s puis s'arrête
      return { pos: new THREE.Vector3(d, 0, 0), yaw: Math.PI / 2 };
    }, 4.5);
    expect(maxSlide).toBe(0);
    // ~2,1 m à ~0,21 m par pas
    expect(steps).toBeGreaterThan(7);
    expect(steps).toBeLessThan(16);
    // À l'arrêt, les deux pieds sont posés sous le corps.
    expect(gait.feet.every((f) => f.planted)).toBe(true);
    const mid = gait.feet[0].pos.clone().add(gait.feet[1].pos).multiplyScalar(0.5);
    expect(Math.abs(mid.x - 2.1)).toBeLessThan(0.08);
  });

  it('virage : aucun glissement', () => {
    const { maxSlide } = simulate((t) => {
      const a = Math.min(t, 4) * 0.45;
      const r = 1.2;
      return { pos: new THREE.Vector3(Math.sin(a) * r, 0, Math.cos(a) * r), yaw: a + Math.PI / 2 };
    }, 5);
    expect(maxSlide).toBe(0);
  });

  it('rotation sur place : de petits pas, sans glisser', () => {
    const { gait, steps, maxSlide } = simulate((t) => ({ pos: new THREE.Vector3(0, 0, 0), yaw: Math.min(t, 1) * Math.PI }), 2.5);
    expect(maxSlide).toBe(0);
    expect(steps).toBeGreaterThan(1);
    expect(gait.feet.every((f) => f.planted)).toBe(true);
  });
});
