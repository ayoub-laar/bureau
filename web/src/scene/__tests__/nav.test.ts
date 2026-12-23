import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { NavGrid, partitionObstacles } from '../world/nav.ts';
import { buildPlan, CHAIR_SEAT, doorTravel, LEAF_GAP, PARTITIONS, type ChairDef, type Obstacle } from '../world/plan.ts';

function standingSpot({ rest, approachYaw }: ChairDef) {
  const offset = CHAIR_SEAT.standOffset;
  return new THREE.Vector3(rest.x + Math.sin(approachYaw) * offset, 0, rest.z + Math.cos(approachYaw) * offset);
}

function inside(list: Obstacle[], p: THREE.Vector3, margin: number) {
  return list.some((o) => {
    const dx = p.x - o.x;
    const dz = p.z - o.z;
    const c = Math.cos(-o.yaw);
    const s = Math.sin(-o.yaw);
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    return Math.abs(lx) < o.hw + margin && Math.abs(lz) < o.hd + margin;
  });
}

describe('navigation dans les locaux', () => {
  const plan = buildPlan(4, 'colis');
  const nav = new NavGrid(plan);
  const blockers = [...plan.obstacles, ...partitionObstacles()];

  const check = (from: THREE.Vector3, to: THREE.Vector3) => {
    const path = nav.findPath(from, to);
    expect(path[0]!.distanceTo(from)).toBeLessThan(1e-6);
    expect(path[path.length - 1]!.distanceTo(to)).toBeLessThan(1e-6);
    // Échantillonne le trajet hors des deux extrémités : jamais dans un meuble ni une cloison.
    for (let i = 1; i < path.length; i++) {
      for (let k = 0; k <= 10; k++) {
        const p = path[i - 1]!.clone().lerp(path[i]!, k / 10);
        if (p.distanceTo(from) < 0.25 || p.distanceTo(to) < 0.25) continue;
        expect(inside(blockers, p, 0.05)).toBe(false);
      }
    }
    return path;
  };

  it("de l'ascenseur au poste de l'open space", () => {
    const e = plan.spots.elevatorInside!;
    const c = plan.desks[0]!.chair;
    const stand = standingSpot(c);
    check(new THREE.Vector3(e.x, 0, e.z), stand);
  });

  it('de son poste à la salle de réunion, en passant par la porte', () => {
    const path = check(standingSpot(plan.desks[3]!.chair), standingSpot(plan.meetingChairs[2]!));
    // Le trajet traverse la cloison par la porte (z autour de -1,0).
    const crossing = path.find((p, i) => i > 0 && (path[i - 1]!.x - 2.4) * (p.x - 2.4) <= 0);
    expect(crossing).toBeDefined();
    expect(Math.abs(crossing!.z + 1.0)).toBeLessThan(0.36);
  });

  it('jusque derrière le bureau de la direction', () => {
    const c = plan.leadDesk.chair;
    const stand = standingSpot(c);
    check(new THREE.Vector3(0, 0, 1.5), stand);
  });

  it('les trajets laissent assez de place pour la tête et les accessoires le long du vantail ouvert', () => {
    const leadStand = standingSpot(plan.leadDesk.chair);
    const meet = plan.meetingChairs.map(standingSpot);
    const desks = plan.desks.map((d) => standingSpot(d.chair));
    const trips: [THREE.Vector3, THREE.Vector3][] = [
      ...meet.map((m) => [leadStand, m] as [THREE.Vector3, THREE.Vector3]),
      ...desks.map((d) => [leadStand, d] as [THREE.Vector3, THREE.Vector3]),
      ...desks.flatMap((d) => meet.map((m) => [d, m] as [THREE.Vector3, THREE.Vector3])),
    ];
    const HEAD = 0.21;
    for (const [from, to] of trips) {
      const path = check(from, to);
      for (const part of PARTITIONS) {
        const d = part.door;
        if (!d) continue;
        const openCenter = d.center + d.slide * doorTravel(d);
        for (let i = 1; i < path.length; i++) {
          for (let k = 0; k <= 20; k++) {
            const p = path[i - 1]!.clone().lerp(path[i]!, k / 20);
            const along = part.along === 'x' ? p.x : p.z;
            const normal = (part.along === 'x' ? p.z : p.x) - part.at;
            const across = Math.abs(normal - d.side * LEAF_GAP) - 0.017;
            if (across >= HEAD) continue;
            const beyond = Math.abs(along - openCenter) - d.width / 2;
            expect(Math.hypot(Math.max(0, across), Math.max(0, beyond))).toBeGreaterThanOrEqual(HEAD);
          }
        }
      }
    }
  });

  it('trajets lissés : pas de virage à angle vif', () => {
    const path = nav.findPath(new THREE.Vector3(-4.3, 0, 0.3), new THREE.Vector3(4.7, 0, 0.4));
    for (let i = 1; i < path.length - 1; i++) {
      const a = path[i]!.clone().sub(path[i - 1]!).normalize();
      const b = path[i + 1]!.clone().sub(path[i]!).normalize();
      expect(a.dot(b)).toBeGreaterThan(Math.cos((70 * Math.PI) / 180));
    }
  });
});
