import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  buildTimeline,
  EVENT_TYPES,
  eventTime,
  journalToReplay,
  officeAt,
  parseEvent,
  parseJournalFile,
  replayToJournal,
  type BureauEvent,
} from '../index.ts';

const files = ['demo-day.json', 'demo-day-8.json'] as const;
const load = (name: string) => parseJournalFile(JSON.parse(readFileSync(new URL(`../../demo/${name}`, import.meta.url), 'utf8')));
const at = (hhmm: string) => Date.parse(`2026-12-17T${hhmm}+01:00`);

describe.each(files)('%s', (name) => {
  const { company, events } = load(name);

  it('est un journal valide : ordre, identifiants, chaque type d’événement', () => {
    expect(company.demo).toBe(true);
    expect(new Set(events.map((e) => e.id)).size).toBe(events.length);
    for (let i = 1; i < events.length; i++) {
      expect(events[i]!.seq).toBeGreaterThan(events[i - 1]!.seq);
      expect(eventTime(events[i]!)).toBeGreaterThanOrEqual(eventTime(events[i - 1]!));
    }
    // Le jour 0 n'existe qu'à la création. Le test de charge garde ses 8 employés, sans recrutement.
    // Les services branchés n'existent que dans une vraie company.
    const real = ['foundation.started', 'company.founded', 'memory.seeded', 'revenue.refunded', 'service.connected', 'service.disconnected'];
    const absent = name === 'demo-day.json' ? real : [...real, 'agent.hired', 'agent.updated', 'agent.departed'];
    expect(EVENT_TYPES.filter((t) => !absent.includes(t) && !events.some((e) => e.type === t))).toEqual([]);
    // Un temps fort vient toujours d'un fait prouvé, jamais d'un agent.
    for (const e of events.filter((x) => x.type === 'milestone.reached')) {
      expect(e.proof).not.toBeNull();
      expect(e.agentId).toBeUndefined();
    }
  });

  it('respecte les règles des réunions et des apartés', () => {
    const byMeeting = new Map<string, BureauEvent[]>();
    const byAside = new Map<string, BureauEvent[]>();
    for (const e of events) {
      if (e.type === 'message.said' && e.meetingId) byMeeting.set(e.meetingId, [...(byMeeting.get(e.meetingId) ?? []), e]);
      if (e.type === 'message.said' && e.payload.asideId) byAside.set(e.payload.asideId, [...(byAside.get(e.payload.asideId) ?? []), e]);
      if (e.type === 'message.said') expect(e.payload.text.split(/\s+/).length).toBeLessThanOrEqual(80);
      if (e.type === 'meeting.started') expect(e.payload.agenda.length).toBeLessThanOrEqual(3);
    }
    for (const [id, msgs] of byMeeting) {
      expect(msgs.length, id).toBeLessThanOrEqual(12);
      const lead = events.find((e) => e.type === 'meeting.started' && e.meetingId === id)!.agentId;
      const counts = new Map<string, number>();
      for (const m of msgs) if (m.agentId !== lead) counts.set(m.agentId!, (counts.get(m.agentId!) ?? 0) + 1);
      for (const [who, n] of counts) expect(n, `${id} ${who}`).toBeLessThanOrEqual(3);
      // Toute réunion se termine par des décisions écrites.
      expect(events.some((e) => e.type === 'decision.made' && e.meetingId === id), id).toBe(true);
    }
    for (const [id, msgs] of byAside) {
      expect(msgs.length, id).toBeGreaterThanOrEqual(4);
      expect(msgs.length, id).toBeLessThanOrEqual(6);
    }
  });

  it('l’état du bureau se déduit du journal, à n’importe quel instant', () => {
    const before = officeAt(company, events, at('08:59:00'));
    expect(Object.values(before.agents).every((a) => !a.present)).toBe(true);
    const meeting = officeAt(company, events, at('09:06:00'));
    expect(meeting.meeting?.kind).toBe('matin');
    expect(Object.values(meeting.agents).filter((a) => meeting.order.includes(a.id)).every((a) => a.spot.kind === 'meeting')).toBe(true);
    // Quota Claude épuisé : seuls les employés Claude dorment.
    const sleep = officeAt(company, events, at('12:50:00'));
    for (const a of Object.values(sleep.agents)) expect(a.asleep).toBe(a.provider === 'claude');
    const crisis = officeAt(company, events, at('11:21:00'));
    expect(crisis.crisis).not.toBeNull();
    expect(crisis.shareholder?.mode).toBe('crise');
    const sale = officeAt(company, events, at('15:13:00'));
    expect(sale.trophies.map((t) => t.id)).toEqual(['premiere-vente']);
    const night = officeAt(company, events, at('17:30:00'));
    expect(night.day).toBe('ferme');
    expect(Object.values(night.agents).every((a) => !a.present)).toBe(true);
  });

  it('deux employés ne partagent jamais une place du canapé ou du mange-debout', () => {
    let s = officeAt(company, [], 0);
    for (const e of events) {
      s = officeAt(company, events.slice(0, events.indexOf(e) + 1), eventTime(e));
      const taken = Object.values(s.agents)
        .filter((a) => a.present && (a.spot.kind === 'sofa' || a.spot.kind === 'bar'))
        .map((a) => JSON.stringify(a.spot));
      expect(new Set(taken).size, e.id).toBe(taken.length);
    }
  });

  it('le replay raccourcit les temps morts et se parcourt dans les deux sens', () => {
    const tl = buildTimeline(events);
    const real = tl.end - tl.start;
    expect(real).toBeGreaterThan(8 * 3600000);
    // Une journée de plus de 8 heures se rejoue en une vingtaine de minutes à ×1.
    expect(tl.total).toBeGreaterThan(12 * 60000);
    expect(tl.total).toBeLessThan(30 * 60000);
    for (let r = 0; r < tl.total; r += 997) expect(journalToReplay(tl, replayToJournal(tl, r))).toBeCloseTo(r, 3);
    // Aucun temps mort de plus de 5 secondes, sauf le temps de montrer un événement.
    for (let i = 1; i < events.length; i++) expect(tl.rt[i]! - tl.rt[i - 1]!).toBeLessThanOrEqual(26000);
  });
});

it('refuse un temps fort sans preuve', () => {
  const e = {
    id: 'evt_x',
    seq: 1,
    companyId: 'cmp',
    dayId: '2026-12-17',
    at: '2026-12-17T15:00:00+01:00',
    type: 'milestone.reached',
    payload: { milestoneId: 'm', kind: 'vente', title: 'Vente', trophy: 'Vente' },
    proof: null,
  };
  expect(() => parseEvent(e)).toThrow();
  expect(() => parseEvent({ ...e, proof: { kind: 'id', value: 'Commande #1' } })).not.toThrow();
});
