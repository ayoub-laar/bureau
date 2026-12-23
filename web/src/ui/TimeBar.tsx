import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { eventTime } from '@bureau/shared';
import { player, SPEEDS, type Speed } from '../journal/player.ts';
import { useJournal, useKind } from '../journal/store.ts';
import { buildFrise, buildHighlights, dayAt, dayEntry, daysOf, fmtClock, fmtDay } from '../journal/derive.ts';

/**
 * Barre du temps : le jour, la lecture et ses vitesses, la frise (réunions, temps forts,
 * tes interventions), « Temps forts » et « Retour au direct ». Un clic ou un glissé sur la
 * frise saute à n'importe quel instant.
 */
const HOUR = 3600000;

function PlayIcon({ playing }: { playing: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      {playing ? (
        <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" />
      ) : (
        <path d="M7.5 5.2v13.6a.8.8 0 0 0 1.2.7l10.8-6.8a.8.8 0 0 0 0-1.4L8.7 4.5a.8.8 0 0 0-1.2.7z" fill="currentColor" />
      )}
    </svg>
  );
}

export function TimeBar() {
  const events = useJournal((s) => s.events);
  const t = useJournal((s) => s.t);
  const live = useJournal((s) => s.live);
  const mode = useJournal((s) => s.mode);
  const playing = useJournal((s) => s.playing);
  const speed = useJournal((s) => s.speed);
  const highlights = useJournal((s) => s.highlights);
  const loaded = useJournal((s) => !!s.company);
  const archive = useKind() === 'archive';
  const foundation = useMemo(() => events.find(e => e.type === 'foundation.started'), [events]);
  // Le jour affiché : la frise ne montre que lui ; les flèches et le calendrier changent de jour.
  const days = useMemo(() => daysOf(events), [events]);
  const dayIndex = dayAt(days, t);
  const day = days[dayIndex];
  const dayEvents = useMemo(() => (day ? events.filter((e) => e.dayId === day.dayId) : events), [events, day]);
  const frise = useMemo(() => buildFrise(dayEvents), [dayEvents]);
  const goDay = (i: number) => {
    const d = days[i];
    if (!d) return;
    // Aujourd'hui : le direct ; un autre jour : son ouverture.
    if (i === days.length - 1 && player.liveNow() < d.to + 3600000) player.goLive();
    else player.seek(dayEntry(d, events));
  };
  const isLastDay = dayIndex >= days.length - 1;
  const track = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<{ x: number; t: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  // Étendue de la frise : la journée de travail, élargie à ce qui s'est passé.
  const first = dayEvents.length ? eventTime(dayEvents[0]!) : live;
  const base = new Date(first);
  const dayStart = frise.dayStart ?? first;
  const from = Math.min(dayStart - 15 * 60000, roundHour(first, -1));
  const dayLive = isLastDay ? live : (day?.to ?? live);
  const to = Math.max((frise.dayEnd ?? dayStart + 9 * HOUR) + 30 * 60000, roundHour(dayStart + 9 * HOUR, 1), dayLive);
  const span = Math.max(1, to - from);
  const x = (ms: number) => `${(((ms - from) / span) * 100).toFixed(3)}%`;
  const hours = useMemo(() => {
    const out: number[] = [];
    for (let h = roundHour(from, 1); h <= to; h += HOUR) out.push(h);
    return out;
  }, [from, to]);

  const timeAt = (clientX: number) => {
    const r = track.current!.getBoundingClientRect();
    const k = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
    return Math.min(live, from + k * span);
  };
  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!loaded) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    setHover({ x: e.clientX, t: timeAt(e.clientX) });
  };
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!loaded) return;
    setHover({ x: e.clientX, t: timeAt(e.clientX) });
  };
  const onUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    setDragging(false);
    player.seek(timeAt(e.clientX));
  };

  const replay = mode === 'replay' || highlights;
  const isPlaying = highlights || (mode === 'live' ? true : playing);
  const shown = dragging && hover ? hover.t : t;

  return (
    <div className={`timebar ${replay ? 'is-replay' : 'is-live'}`} role="group" aria-label="Le temps">
      <div className="time-day">
        <button type="button" className="icon-btn small" disabled={dayIndex <= 0} onClick={() => goDay(dayIndex - 1)} aria-label="Jour précédent" title="Jour précédent">
          ‹
        </button>
        <label className="day-label" title={days.length > 1 ? 'Calendrier : choisir un jour' : 'Un seul jour dans le journal pour l’instant'}>
          <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
            <rect x="4" y="5.5" width="16" height="14" rx="3" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          <span>{fmtDay(base.getTime())}</span>
          <select className="day-select" value={dayIndex} onChange={(e) => goDay(Number(e.target.value))} aria-label="Calendrier" disabled={days.length < 2}>
            {days.map((d, i) => (
              <option key={d.dayId} value={i}>
                {fmtDay(d.from)}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="icon-btn small" disabled={isLastDay} onClick={() => goDay(dayIndex + 1)} aria-label="Jour suivant" title="Jour suivant">
          ›
        </button>
      </div>

      <div className="time-transport">
        <button
          type="button"
          className="icon-btn play"
          onClick={() => {
            if (highlights) player.stopHighlights();
            else if (mode === 'live') player.setPlaying(false);
            else player.setPlaying(!playing);
          }}
          aria-label={isPlaying ? 'Pause' : 'Lecture'}
          title={isPlaying ? 'Pause' : 'Lecture'}
          disabled={!loaded}
        >
          <PlayIcon playing={isPlaying} />
        </button>
        <div className="speeds" role="radiogroup" aria-label="Vitesse du replay">
          {SPEEDS.map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={speed === s}
              className={speed === s ? 'active' : ''}
              onClick={() => {
                player.setSpeed(s as Speed);
                // Choisir une vitesse depuis le direct, c'est demander un replay : on recule un peu.
                if (mode === 'live') player.seek(player.t - 5 * 60000);
                player.setPlaying(true);
              }}
              disabled={!loaded}
              title={mode === 'live' ? `Revoir les 5 dernières minutes à ×${s}` : `Vitesse ×${s}`}
            >
              ×{s}
            </button>
          ))}
        </div>
        <span className="time-now" aria-live="off">
          {loaded ? fmtClock(shown) : '--:--'}
        </span>
      </div>

      <div
        className="frise"
        ref={track}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerLeave={() => !dragging && setHover(null)}
        role="slider"
        aria-label="Frise du jour : cliquer pour aller à un instant"
        aria-valuemin={from}
        aria-valuemax={to}
        aria-valuenow={t}
        aria-valuetext={fmtClock(t)}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') player.seek(player.t - 5 * 60000);
          if (e.key === 'ArrowRight') player.seek(player.t + 5 * 60000);
        }}
      >
        <div className="frise-rail">
          <div className="frise-future" style={{ left: x(live) }} />
          <div className="frise-played" style={{ width: x(Math.min(t, live)) }} />
          {hours.map((h) => (
            <span key={h} className="frise-hour" style={{ left: x(h) }}>
              {fmtClock(h).replace(':00', ' h')}
            </span>
          ))}
          {frise.meetings.map((m) => (
            <span
              key={m.id}
              className={`frise-meeting ${m.crisis ? 'crisis' : ''}`}
              style={{ left: x(m.from), width: `max(5px, ${((((m.to ?? Math.min(live, m.from + 5 * 60000)) - m.from) / span) * 100).toFixed(3)}%)` }}
              title={`${m.title} · ${fmtClock(m.from)}`}
            />
          ))}
          {frise.marks.map((mk, i) => (
            <span key={i} className={`frise-mark m-${mk.kind}`} style={{ left: x(mk.at) }} title={`${fmtClock(mk.at)} · ${mk.label}`} />
          ))}
          <span className="frise-live" style={{ left: x(live) }} title="Direct" />
          <span className="frise-head" style={{ left: x(shown) }} />
        </div>
        {hover && !dragging && (
          <span className="frise-tip" style={{ left: `${hover.x - (track.current?.getBoundingClientRect().left ?? 0)}px` }}>
            {fmtClock(hover.t)}
          </span>
        )}
      </div>

      <div className="time-actions">
        {foundation && <button type="button" className="chip" title="Rejouer la fondation" aria-label="Rejouer la fondation"
          onClick={() => { player.seek(eventTime(foundation)); player.setPlaying(true); }}>↺<span className="label-long"> Fondation</span></button>}
        <button
          type="button"
          className={`chip ${highlights ? 'active' : ''}`}
          disabled={!loaded}
          onClick={() => (highlights ? player.stopHighlights() : player.playHighlights(buildHighlights(player.events, player.liveNow())))}
          title="Rejoue l'essentiel de la journée en une trentaine de secondes"
        >
          ★<span className="label-long"> Temps forts</span>
        </button>
        {replay ? (
          <button type="button" className="chip live-btn" onClick={() => player.goLive()}>
            <span className="label-long">{archive ? 'Fin de l’archive' : 'Retour au direct'}</span>
            <span className="label-short">{archive ? 'Fin' : 'Direct'}</span>
          </button>
        ) : archive ? (
          <span className="live-dot archive" title="Fin du journal archivé">
            Fin de l’archive
          </span>
        ) : (
          <span className="live-dot" title="Tu regardes le direct">
            Direct
          </span>
        )}
      </div>
    </div>
  );
}

function roundHour(ms: number, dir: 1 | -1) {
  const d = new Date(ms);
  const m = d.getMinutes() * 60000 + d.getSeconds() * 1000 + d.getMilliseconds();
  if (m === 0) return ms;
  return dir < 0 ? ms - m : ms - m + HOUR;
}
