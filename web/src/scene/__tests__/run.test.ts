import { Group, Vector3 } from 'three';
import { expect, it, vi } from 'vitest';
import { TEAM_TEMPLATES } from '@bureau/shared';
import { Actor } from '../avatar/actor.ts';
import { PELVIS_STAND } from '../avatar/rig.ts';
import { buildPlan } from '../world/plan.ts';
import { World } from '../world/world.ts';

vi.mock('../world/screen.ts', () => ({
  ScreenDisplay: class {
    mode = 'off';
    setDocument() {}
    setTool() {}
    setFrame() {}
    setMode() {}
    typeChar() {}
    update() {}
  },
  BoardDisplay: class {
    setGoal() {}
    setAgenda() {}
    setBoard() {}
    addDecision() {}
    clear() {}
    update() {}
  },
}));

/**
 * Courir vers une réunion de crise : à petits pas rapides, genoux légèrement fléchis.
 * Le bassin ne plonge pas à chaque foulée (« la démarche devient chelou »), et les pieds
 * en appui ne glissent pas.
 */
it.each(TEAM_TEMPLATES[0]!.members.map((m) => [m.name, m] as const))('%s court sans s’accroupir ni rebondir', (_name, look) => {
  const world = new World({ accent: '#7c8cf8', plan: buildPlan(4, 'colis'), goal: { title: '', detail: '', progress: 0 } });
  const actor = new Actor(look, world, -2.0, 1.95, Math.PI / 2);
  world.actors = [actor];
  new Group().add(actor.rig.root);
  actor.walkTo(2.0, 1.95, null, true);
  const dt = 1 / 60;
  const heights: number[] = [];
  const p = new Vector3();
  let fastest = 0;
  for (let i = 0; i < 60 * 6 && actor.busy; i++) {
    actor.update(dt);
    world.update(dt);
    const speed = Math.hypot(actor.vel.x, actor.vel.z);
    fastest = Math.max(fastest, speed);
    // Course établie : au milieu du trajet.
    if (actor.pos.x > -0.9 && actor.pos.x < 0.9) {
      actor.rig.pelvis.updateWorldMatrix(true, false);
      heights.push(actor.rig.pelvis.getWorldPosition(p).y);
    }
  }
  expect(actor.busy).toBe(false);
  expect(heights.length).toBeGreaterThan(30);
  const stand = PELVIS_STAND * look.scale;
  const low = Math.min(...heights);
  const high = Math.max(...heights);
  // Au plus 3,5 cm sous la hauteur debout (avant : le bassin plongeait de plus de 15 cm).
  expect(stand - low).toBeLessThan(0.035 * look.scale);
  // Un rebond léger, pas un saut de cabri.
  expect(high - low).toBeLessThan(0.025 * look.scale);
  // Plus vite qu'une marche, sans sprinter.
  expect(fastest).toBeGreaterThan(0.95 * look.scale);
  expect(fastest).toBeLessThan(1.15 * look.scale);
  expect(actor.footSlide).toBeLessThan(0.004);
});
