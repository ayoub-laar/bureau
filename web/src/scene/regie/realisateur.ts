import * as THREE from 'three';
import { cheering, currentSpeaker, handRaised, shareholderHere, speaking, type OfficeState } from '@bureau/shared';
import { MEETING_TABLE, roomAt, type RoomId } from '../world/plan.ts';
import type { Regie } from './regie.ts';

/**
 * Le Réalisateur : il choisit l'action la plus intéressante de l'instant, dans cet ordre —
 * un temps fort, une crise, celui qui parle en réunion, l'actionnaire qui arrive, un aparté,
 * une main levée, quelqu'un qui parle ; sinon, un plan large et calme sur l'open space.
 */
export interface Interest {
  point: THREE.Vector3;
  /** Distance de la caméra (vue 3D). */
  dist: number;
  room: RoomId;
  /** Ce qui est suivi (pour ne pas changer de plan trop souvent). */
  key: string;
}

const WIDE = new THREE.Vector3(-0.2, 0.3, -0.4);

function actorPoint(regie: Regie, id: string, out: THREE.Vector3) {
  const a = regie.actor(id);
  if (!a || !a.visible) return null;
  return out.set(a.pos.x, 0.45, a.pos.z);
}

export function interestOf(regie: Regie, s: OfficeState | null, t: number): Interest {
  const out = new THREE.Vector3();
  const pick = (p: THREE.Vector3 | null, dist: number, key: string): Interest | null =>
    p ? { point: p.clone(), dist, room: roomAt(p.x, p.z)?.id ?? 'openspace', key } : null;
  if (!s) return { point: WIDE.clone(), dist: 15, room: 'openspace', key: 'large' };
  const agents = Object.values(s.agents).filter((a) => a.present);

  // Temps fort : toute l'équipe applaudit.
  if (agents.some((a) => cheering(a, t))) {
    const center = new THREE.Vector3();
    let n = 0;
    for (const a of agents) {
      const p = actorPoint(regie, a.id, out);
      if (p) {
        center.add(p);
        n++;
      }
    }
    if (n) return { point: center.divideScalar(n), dist: 11, room: 'openspace', key: 'temps-fort' };
  }

  // Réunion (et crise) : celui qui parle, sinon la table.
  if (s.meeting) {
    const speaker = currentSpeaker(s, s.meeting.participants, t);
    const shareholderTalks = !!s.shareholder?.text && t >= s.shareholder.at && t < s.shareholder.at + 6000;
    if (speaker && !shareholderTalks) {
      const r = pick(actorPoint(regie, speaker, out), 6.2, `parole:${speaker}`);
      if (r) return r;
    }
    if (shareholderTalks && regie.shareholder.visible) {
      const r = pick(out.set(regie.shareholder.pos.x, 0.45, regie.shareholder.pos.z), 7, 'actionnaire');
      if (r) return r;
    }
    return { point: new THREE.Vector3(MEETING_TABLE.x, 0.4, MEETING_TABLE.z), dist: s.crisis ? 8.5 : 7.5, room: 'reunion', key: `reunion:${s.meeting.id}` };
  }
  if (s.crisis) {
    // Tout le monde accourt : on regarde vers la salle de réunion, en plan large.
    return { point: new THREE.Vector3(2.2, 0.4, -1.4), dist: 12, room: 'reunion', key: 'crise' };
  }

  // L'actionnaire arrive.
  if (shareholderHere(s, t) && regie.shareholder.visible) {
    const r = pick(out.set(regie.shareholder.pos.x, 0.45, regie.shareholder.pos.z), 7.5, 'actionnaire');
    if (r) return r;
  }

  // Aparté : le milieu des participants.
  for (const aside of Object.values(s.asides)) {
    const center = new THREE.Vector3();
    let n = 0;
    for (const id of aside.participants) {
      const p = actorPoint(regie, id, out);
      if (p) {
        center.add(p);
        n++;
      }
    }
    if (n) return { point: center.divideScalar(n), dist: 6.5, room: roomAt(center.x / 1, center.z)?.id ?? 'openspace', key: `aparte:${aside.id}` };
  }

  // Une main levée, puis quelqu'un qui parle.
  const raised = agents.find((a) => handRaised(a, t));
  if (raised) {
    const r = pick(actorPoint(regie, raised.id, out), 6.5, `main:${raised.id}`);
    if (r) return r;
  }
  // Une action qui vient de réussir ou d'échouer.
  const result = agents.find((a) => a.result && t - a.result.at < 3000);
  if (result) {
    const r = pick(actorPoint(regie, result.id, out), 7, `resultat:${result.id}:${result.result!.at}`);
    if (r) return r;
  }
  const talker = agents.find((a) => speaking(a, t));
  if (talker) {
    const r = pick(actorPoint(regie, talker.id, out), 6.8, `parole:${talker.id}`);
    if (r) return r;
  }
  return { point: WIDE.clone(), dist: 14.5, room: 'openspace', key: 'large' };
}
