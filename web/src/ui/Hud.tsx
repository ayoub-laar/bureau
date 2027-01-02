import type { ShareholderLook } from '@bureau/shared';
import { useEffect, useRef, useState } from 'react';
import { BoardReader } from './BoardReader.tsx';
import { EngineBar, EnginePanel } from './Engine.tsx';
import { CompanySwitch } from './Accueil.tsx';
import { ROOM_ORDER, useBureau, type Quality, type ViewMode } from '../store.ts';
import { ROOMS } from '../scene/world/plan.ts';
import { parisHour } from '../scene/timeOfDay.ts';
import { useJournal } from '../journal/store.ts';
import { restartDemo } from '../journal/live.ts';
import { QuotaGauges } from './QuotaGauges.tsx';
import { RequestsButton } from './Status.tsx';
import { saveName, SubscriptionSettings, VersionSection } from './Depart.tsx';

/**
 * Deux niveaux de réglages : l'écran de base ne garde que l'essentiel (company, quotas,
 * demandes, vue, son). Le reste vit dans le panneau Réglages.
 */
interface SoundControls {
  playing: boolean;
  onSoundClick: () => void;
}

function SoundIcon({ playing, pending }: { playing: boolean; pending: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" stroke="currentColor" strokeLinejoin="round" strokeWidth="1.2" />
      {pending ? (
        <path d="M16 7v10l7-5z" fill="var(--warn)" />
      ) : playing ? (
        <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      ) : (
        <path d="M16 9.5l5 5m0-5l-5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      )}
    </svg>
  );
}

function GearIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path
        d="M12 8.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8Zm8.2 4.6-1.6.9c-.1.5-.3 1-.6 1.5l.5 1.8-1.7 1.7-1.8-.5c-.5.3-1 .5-1.5.6l-.9 1.6h-2.4l-.9-1.6c-.5-.1-1-.3-1.5-.6l-1.8.5-1.7-1.7.5-1.8c-.3-.5-.5-1-.6-1.5l-1.6-.9v-2.4l1.6-.9c.1-.5.3-1 .6-1.5l-.5-1.8 1.7-1.7 1.8.5c.5-.3 1-.5 1.5-.6l.9-1.6h2.4l.9 1.6c.5.1 1 .3 1.5.6l1.8-.5 1.7 1.7-.5 1.8c.3.5.5 1 .6 1.5l1.6.9v2.4Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CameraIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <rect x="3" y="7" width="12.5" height="10" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M15.5 10.5 21 7.5v9l-5.5-3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  hideLabel,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; title?: string }[];
  onChange: (v: T) => void;
  hideLabel?: boolean;
}) {
  return (
    <div className="control">
      {!hideLabel && <span className="control-label">{label}</span>}
      <div className="segmented" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button key={o.value} type="button" role="radio" title={o.title} aria-checked={o.value === value} className={o.value === value ? 'active' : ''} onClick={() => onChange(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="toggle-row">
      <span className="toggle-text">
        <span>{label}</span>
        {hint && <small>{hint}</small>}
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="switch" aria-hidden="true" />
    </label>
  );
}

function formatHour(h: number) {
  const hh = Math.floor(h) % 24;
  const mm = Math.floor((h % 1) * 60);
  return `${hh} h ${String(mm).padStart(2, '0')}`;
}

export function ViewSwitch() {
  const view = useBureau((s) => s.view);
  const setView = useBureau((s) => s.setView);
  const director = useBureau((s) => s.director);
  const setDirector = useBureau((s) => s.setDirector);
  return (
    <div className="view-switch">
      <Segmented<ViewMode>
        label="Vue"
        hideLabel
        value={view}
        options={[
          { value: '3d', label: '3D', title: 'Recentrer la vue 3D et reprendre la main' },
          { value: '2d', label: '2D' },
          { value: 'piece', label: 'Pièce' },
        ]}
        onChange={setView}
      />
      <button
        type="button"
        className={`icon-btn director-btn ${director ? 'active' : ''}`}
        onClick={() => setDirector(!director)}
        aria-pressed={director}
        aria-label="Mode Réalisateur"
        title={director ? 'Réalisateur : la caméra suit l’action. Cliquer pour reprendre la main.' : 'Réalisateur : la caméra suit l’action la plus intéressante'}
      >
        <CameraIcon />
      </button>
    </div>
  );
}

function TopBar({ playing, onSoundClick }: SoundControls) {
  const fps = useBureau((s) => s.fps);
  const showFps = useBureau((s) => s.showFps);
  const applied = useBureau((s) => s.appliedQuality);
  const soundOn = useBureau((s) => s.soundOn);
  const pending = soundOn && !playing;
  const soundAction = pending ? 'Reprendre le son' : playing ? 'Couper le son' : 'Activer le son';
  const setSettingsOpen = useBureau((s) => s.setSettingsOpen);
  return (
    <header className="topbar">
      <CompanySwitch />
      <EngineBar />
      <QuotaGauges />
      <div className="top-actions">
        {showFps && (
          <span className={`fps ${fps >= 55 ? 'good' : fps >= 30 ? 'ok' : 'bad'}`} title={`Qualité appliquée : ${applied}`}>
            {fps} i/s
          </span>
        )}
        <div className="top-view">
          <ViewSwitch />
          <RequestsButton />
        </div>
        <button type="button" className="icon-btn" data-sound-control onClick={onSoundClick} aria-label={soundAction} title={soundAction}>
          <SoundIcon playing={playing} pending={pending} />
        </button>
        <button type="button" className="icon-btn" onClick={() => setSettingsOpen(true)} aria-label="Réglages" title="Réglages">
          <GearIcon />
        </button>
      </div>
    </header>
  );
}

/** Vue Pièce : le nom de la pièce et les flèches pour en changer. */
export function RoomNav() {
  const view = useBureau((s) => s.view);
  const room = useBureau((s) => s.room);
  const stepRoom = useBureau((s) => s.stepRoom);
  const readBoard = useBureau((s) => s.readBoard);
  const board = room === 'reunion' ? 'meeting' : room === 'openspace' ? 'methods' : room === 'direction' ? 'goal' : null;
  if (view !== 'piece') return null;
  const roomName = ROOMS.find((r) => r.id === room)?.name ?? '';
  return (
    <nav className="room-nav" aria-label="Pièce">
      <button type="button" className="icon-btn small" onClick={() => stepRoom(-1)} aria-label="Pièce précédente">
        ‹
      </button>
      <span className="room-name" title={`${ROOM_ORDER.indexOf(room) + 1} / ${ROOM_ORDER.length} · flèches du clavier`}>
        {roomName}
      </span>
      <button type="button" className="icon-btn small" onClick={() => stepRoom(1)} aria-label="Pièce suivante">
        ›
      </button>
      {board && (
        <button type="button" className="read-board" aria-haspopup="dialog" onClick={() => readBoard(board)}>
          <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d="M3 8V3h5m4 0h5v5m0 4v5h-5m-4 0H3v-5" />
          </svg>
          {board === 'methods' ? 'Méthodes' : board === 'goal' ? 'Résultats' : 'Tableau'}
        </button>
      )}
    </nav>
  );
}

function SettingsPanel({ playing, onSoundClick }: SoundControls) {
  const s = useBureau();
  const company = useJournal((st) => st.company);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => parisHour(new Date()));
  useEffect(() => {
    const id = setInterval(() => setNow(parisHour(new Date())), 15000);
    return () => clearInterval(id);
  }, []);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (s.settingsOpen) dialog.current?.showModal();
    else dialog.current?.close();
  }, [s.settingsOpen]);
  const hour = s.manualHour ?? now;
  const demo = async (mode: 'live' | 'complete', extras = company?.extras ?? false) => {
    setBusy(true);
    try {
      await restartDemo({ mode, extras });
    } finally {
      setBusy(false);
    }
  };
  return (
    <dialog
      ref={dialog}
      className="settings-dialog"
      aria-labelledby="settings-title"
      onCancel={() => s.setSettingsOpen(false)}
      onKeyDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        if (e.target === e.currentTarget) s.setSettingsOpen(false);
      }}
    >
      <div className="settings">
        <div className="settings-head">
          <h2 id="settings-title">Réglages</h2>
          <button type="button" className="icon-btn" onClick={() => s.setSettingsOpen(false)} aria-label="Fermer les réglages">
            ✕
          </button>
        </div>

        <section>
          <h3>Affichage</h3>
          <Segmented<Quality>
            label="Qualité de l'image"
            value={s.quality}
            options={[
              { value: 'auto', label: 'Auto' },
              { value: 'haute', label: 'Haute' },
              { value: 'moyenne', label: 'Moyenne' },
              { value: 'basse', label: 'Basse' },
            ]}
            onChange={s.setQuality}
          />
          <p className="hint">Auto baisse d’abord la définition, puis les effets, pour rester fluide. Appliquée : {s.appliedQuality}.</p>
          <Toggle label="Afficher les images par seconde" checked={s.showFps} onChange={s.setShowFps} />
          <Toggle
            label="Réalisateur"
            hint="La caméra suit l’action la plus intéressante : celui qui parle, la crise, un temps fort."
            checked={s.director}
            onChange={s.setDirector}
          />
        </section>

        <section>
          <h3>Son</h3>
          <div data-sound-control>
            <Toggle
              label="Son"
              hint={s.soundOn && !playing ? 'Le navigateur attend un geste pour reprendre le son.' : 'Le haut-parleur en haut à droite commande aussi le son.'}
              checked={playing}
              onChange={onSoundClick}
            />
          </div>
          <Toggle label="Musique d’ambiance" hint="Piano électrique et kalimba, avec des variations au fil de la journée." checked={s.musicOn} onChange={s.setMusicOn} />
          <div className={`volume-row ${s.musicOn && playing ? '' : 'disabled'}`}>
            <span className="control-label">Volume de la musique</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={s.musicVolume}
              disabled={!s.musicOn || !playing}
              aria-label="Volume de la musique"
              onChange={(e) => s.setMusicVolume(Number(e.target.value))}
            />
            <span className="hour-value">{Math.round(s.musicVolume * 100)} %</span>
          </div>
          <Toggle label="Bruitages" hint="Clavier, pas, portes, ascenseur, café, gong, alarme de crise." checked={s.effectsOn} onChange={s.setEffectsOn} />
        </section>

        <section>
          <h3>Lumière</h3>
          <div className="hour-row">
            <button type="button" className={`chip ${s.manualHour === null ? 'active' : ''}`} onClick={() => s.setManualHour(null)}>
              Heure du journal
            </button>
            <input type="range" min={0} max={23.99} step={0.25} value={hour} aria-label="Heure de la scène" onChange={(e) => s.setManualHour(Number(e.target.value))} />
            <span className="hour-value">{formatHour(hour)}</span>
          </div>
          <p className="hint">La lumière suit l’heure du journal : l’heure de Paris en direct, l’heure rejouée en replay. Le curseur sert à essayer d’autres heures.</p>
        </section>

        <SubscriptionSettings />
        <ShareholderSettings />
        <VersionSection />
        {company?.demo && <section className="demo-section">
          <h3>
            Démo <span className="demo-badge small">Démo</span>
          </h3>
          <p className="hint">
            La journée de Coffret &amp; Co vient du fichier <code>demo-day.json</code> : aucun agent ne tourne. Le serveur la joue comme en direct, en vingt minutes
            environ.
          </p>
          <div className="demo-actions">
            <button type="button" className="chip" disabled={busy} onClick={() => void demo('live')}>
              Recommencer la journée
            </button>
            <button type="button" className="chip" disabled={busy} onClick={() => void demo('complete')}>
              Afficher la journée terminée
            </button>
          </div>
          <Toggle
            label="Test de charge : 8 agents"
            hint="Recommence la journée avec 3 renforts, pour mesurer la fluidité."
            checked={company?.extras ?? false}
            onChange={(v) => void demo('live', v)}
          />
          <button type="button" className="chip" onClick={() => s.replayIntro()}>
            Rejouer l’arrivée de la caméra
          </button>
        </section>}
      </div>
    </dialog>
  );
}

export function Hud(controls: SoundControls) {
  return (
    <div className="hud">
      <TopBar {...controls} />
      <EnginePanel />
      <BoardReader />
      <SettingsPanel {...controls} />
    </div>
  );
}

const LOOK_COLORS = ['#e8c06a', '#7c8cf8', '#3fb6a8', '#f2994a', '#d97757', '#e06c9f', '#8bc34a', '#56ccf2'];
const LOOK_SKINS = ['#f3d2b5', '#e2b08c', '#c9966f', '#a8714b', '#7d5036', '#5a3a28'];
const LOOK_HAIR = ['#1b1412', '#3b2a20', '#6b4a2f', '#b07a45', '#d9c3a0', '#8a8a8a'];
const DEFAULT_LOOK: ShareholderLook = {
  color: '#e8c06a',
  skin: '#c9966f',
  hair: { style: 'short', color: '#1b1412' },
  top: { style: 'blazer', color: '#2f3446', accent: '#e8c06a' },
  bottom: { color: '#2b2e36' },
  accessory: null,
};
/** Ton avatar d'actionnaire : le même dans toutes les companies et sur tous tes appareils. */
function ShareholderSettings() {
  const saved = useBureau((s) => s.shareholderLook);
  const name = useBureau((s) => s.shareholderName);
  const setLook = useBureau((s) => s.setShareholderLook);
  const look = saved ?? DEFAULT_LOOK;
  const save = async (change: Partial<ShareholderLook>) => {
    const next = { ...look, ...change };
    setLook(next);
    await fetch('/api/actionnaire', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ look: next }) }).catch(() => undefined);
  };
  const swatches = (list: string[], current: string, pick: (c: string) => void, label: string) => (
    <div className="swatches" role="group" aria-label={label}>
      {list.map((c) => (
        <button key={c} type="button" className={'swatch' + (current === c ? ' selected' : '')} style={{ background: c }} aria-label={c} aria-pressed={current === c} onClick={() => pick(c)} />
      ))}
    </div>
  );
  return (
    <section className="creation look-settings">
      <h3>Ton avatar</h3>
      <label className="field">
        Prénom, tel que l’équipe t’appelle
        <input key={name} defaultValue={name} maxLength={24} onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== name && void saveName(e.target.value)} />
      </label>
      <div className="field">
        Couleur{swatches(LOOK_COLORS, look.color, (c) => void save({ color: c, top: { ...look.top, accent: c } }), 'Couleur')}
      </div>
      <div className="field">Peau{swatches(LOOK_SKINS, look.skin, (c) => void save({ skin: c }), 'Peau')}</div>
      <div className="field">Cheveux{swatches(LOOK_HAIR, look.hair.color, (c) => void save({ hair: { ...look.hair, color: c } }), 'Cheveux')}</div>
      <div className="field-row">
        <label className="field">
          Coiffure
          <select value={look.hair.style} onChange={(e) => void save({ hair: { ...look.hair, style: e.target.value as ShareholderLook['hair']['style'] } })}>
            <option value="short">Courts</option>
            <option value="curly">Bouclés</option>
            <option value="cap">Casquette</option>
            <option value="bob">Carré</option>
            <option value="bun">Chignon</option>
            <option value="long">Longs</option>
            <option value="puffs">Macarons</option>
          </select>
        </label>
        <label className="field">
          Tenue
          <select value={look.top.style} onChange={(e) => void save({ top: { ...look.top, style: e.target.value as ShareholderLook['top']['style'] } })}>
            <option value="blazer">Veste</option>
            <option value="hoodie">Sweat à capuche</option>
            <option value="sweater">Pull</option>
            <option value="shirt">Chemise</option>
            <option value="cardigan">Gilet</option>
          </select>
        </label>
        <label className="field">
          Accessoire
          <select value={look.accessory ?? ''} onChange={(e) => void save({ accessory: (e.target.value || null) as ShareholderLook['accessory'] })}>
            <option value="">Aucun</option>
            <option value="glasses">Lunettes</option>
            <option value="headphones">Casque</option>
            <option value="lanyard">Badge</option>
            <option value="earrings">Boucles d’oreilles</option>
          </select>
        </label>
      </div>
      {saved && (
        <button type="button" className="chip small" onClick={() => void save(DEFAULT_LOOK)}>
          Revenir à la silhouette par défaut
        </button>
      )}
    </section>
  );
}
