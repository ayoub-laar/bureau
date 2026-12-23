import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { eventTime, officeAt, parseEvent, parseJournalFile, type BureauEvent } from '@bureau/shared';
import { JournalPlayer } from '../player.ts';
import { buildFrise, buildTracks, dayAt, dayEntry, daysOf } from '../derive.ts';

/** Un faux journal de deux jours : la journée de démonstration, puis la même le lendemain. */
function twoDays() {
  const { company, events } = parseJournalFile(JSON.parse(readFileSync(new URL('../../../../shared/demo/demo-day.json', import.meta.url), 'utf8')));
  const n = events.length;
  const nextDay = events.map((e) => {
    const raw = JSON.parse(JSON.stringify(e)) as Record<string, unknown> & { payload: Record<string, unknown> };
    const at = new Date(eventTime(e) + 86400000 + 3600000).toISOString().replace('Z', '+01:00').replace('.000', '');
    raw.at = at;
    raw.dayId = '2026-12-18';
    raw.seq = e.seq + n;
    raw.id = `${e.id}-j2`;
    if (raw.type === 'milestone.reached') raw.payload.milestoneId = 'deuxieme-jour';
    return parseEvent(raw);
  });
  return { company, events: [...events, ...nextDay] as BureauEvent[] };
}

describe('changer de jour', () => {
  const { company, events } = twoDays();
  const days = daysOf(events);

  it('le journal se découpe en jours', () => {
    expect(days.map((d) => d.dayId)).toEqual(['2026-12-17', '2026-12-18']);
    expect(dayAt(days, Date.parse('2026-12-17T12:00:00+01:00'))).toBe(0);
    expect(dayAt(days, Date.parse('2026-12-18T10:00:00+01:00'))).toBe(1);
    // Entre les deux, la nuit appartient encore à la veille.
    expect(dayAt(days, Date.parse('2026-12-18T03:00:00+01:00'))).toBe(0);
    expect(dayEntry(days[1]!, events)).toBe(Date.parse('2026-12-18T09:00:00+01:00') - 2000);
  });

  it('la frise ne montre que le jour affiché', () => {
    const second = buildFrise(events.filter((e) => e.dayId === '2026-12-18'));
    expect(second.dayStart).toBe(Date.parse('2026-12-18T09:00:00+01:00'));
    expect(second.meetings.every((m) => m.from > Date.parse('2026-12-18T00:00:00+01:00'))).toBe(true);
  });

  it('on passe d’un jour à l’autre ; les trophées restent au mur', () => {
    const player = new JournalPlayer();
    player.load(company, events, { at: eventTime(events[events.length - 1]!) + 60000, rate: 1 }, 'deux-jours');
    player.seek(dayEntry(days[0]!, events) + 3 * 3600000);
    expect(player.state!.dayId).toBe('2026-12-17');
    player.seek(dayEntry(days[1]!, events) + 2 * 3600000);
    const s = player.state!;
    expect(s.dayId).toBe('2026-12-18');
    expect(s.day).toBe('ouvert');
    expect(Object.values(s.agents).every((a) => a.present)).toBe(true);
    // Le trophée de la veille est toujours là ; celui du jour n'est pas encore gagné.
    expect(s.trophies.map((tr) => tr.dayId)).toEqual(['2026-12-17']);
    const evening = officeAt(company, events, Date.parse('2026-12-18T18:00:00+01:00'));
    expect(evening.trophies.length).toBe(2);
    // Les pistes ne mélangent pas les jours : en replay, on ne voit que le passé.
    const said = buildTracks(events).dit.filter((it) => eventTime(it.e) <= player.t);
    expect(said.some((it) => it.e.dayId === '2026-12-18')).toBe(true);
  });
});
