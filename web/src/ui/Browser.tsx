import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type WheelEvent } from 'react';
import { send } from './Engine.tsx';
import { sendInput, useBrowser } from '../journal/browser.ts';
import { companyQuery, useJournal } from '../journal/store.ts';
import { useBureau } from '../store.ts';
import { fmtClock } from '../journal/derive.ts';

export function openBrowser() {
  useBrowser.setState({ panel: true });
}
/** Prendre la main : le navigateur s'ouvre en grand, l'employé attend. */
export async function takeControl(agentId?: string) {
  openBrowser();
  await send({ type: 'control', action: 'take', agentId });
}

const KEYS = new Set(['Enter', 'Backspace', 'Tab', 'Escape', 'Delete', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown']);

/**
 * Le navigateur de la company, en grand. Pendant la prise en main, les clics, la molette et la
 * saisie vont à la page et nulle part ailleurs : ni journal, ni conversation, ni modèle.
 */
export function BrowserPanel() {
  const panel = useBrowser((s) => s.panel);
  const info = useBrowser((s) => s.info);
  const src = useBrowser((s) => s.src);
  const control = useJournal((s) => s.state?.control ?? null);
  const live = useJournal((s) => s.mode === 'live');
  const cast = useBureau((s) => s.cast);
  const [note, setNote] = useState('');
  const [address, setAddress] = useState('');
  const screen = useRef<HTMLDivElement>(null);
  // Glisser : il ne commence qu'après un vrai déplacement, sinon c'est un clic.
  const drag = useRef<{ x: number; y: number; on: boolean; last: number } | null>(null);
  const dragged = useRef(false);
  const [fileNote, setFileNote] = useState('');
  const holding = !!info?.control && !!control;
  useEffect(() => {
    if (holding) screen.current?.focus();
  }, [holding]);
  if (!panel) return null;
  const who = cast.find((c) => c.id === (control?.agentId ?? info?.user))?.name;
  const close = () => useBrowser.setState({ panel: false });
  const at = (e: MouseEvent | PointerEvent | WheelEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  };
  const key = (e: KeyboardEvent) => {
    if (!holding) return;
    const mod = e.metaKey || e.ctrlKey || e.altKey;
    if (e.key.length === 1 && !mod) sendInput({ type: 'text', text: e.key });
    else if (KEYS.has(e.key) || (mod && e.key.length === 1))
      sendInput({ type: 'key', key: [e.ctrlKey && 'Control', e.metaKey && 'Meta', e.altKey && 'Alt', e.shiftKey && e.key.length > 1 && 'Shift', e.key.length === 1 ? e.key.toLowerCase() : e.key].filter(Boolean).join('+') });
    else return;
    e.preventDefault();
  };
  let host = '';
  try {
    host = info?.url ? new URL(info.url).hostname.replace(/^www\./, '') : '';
  } catch {
    /* adresse illisible */
  }
  return (
    <div className="card browser-panel" role="dialog" aria-label="Navigateur de la company">
      <div className="card-head">
        <strong>
          Navigateur{who ? ` de ${who}` : ''}
          {host ? ` · ${host}` : ''}
        </strong>
        <button type="button" className="icon-btn small" onClick={close} aria-label="Fermer">
          ✕
        </button>
      </div>
      <p className="muted">
        {holding
          ? `Tu as la main depuis ${fmtClock(control!.at)}. Rien n’est enregistré : ni tes clics, ni ta saisie.`
          : control
            ? 'Prise en main en cours.'
            : info?.open
              ? `${who ?? 'L’équipe'} s’en sert. Prends la main pour te connecter ou corriger quelque chose.`
              : 'Le navigateur est fermé. Prendre la main l’ouvre, avec les sessions déjà enregistrées.'}
      </p>
      <div
        ref={screen}
        className={`browser-screen ${holding ? 'holding' : ''}`}
        tabIndex={holding ? 0 : -1}
        onKeyDown={key}
        onPaste={(e) => {
          if (!holding) return;
          const text = e.clipboardData.getData('text');
          if (text) sendInput({ type: 'text', text });
          e.preventDefault();
        }}
      >
        {src ? (
          // Les coordonnées se prennent sur l'image elle-même : le cadre autour peut être plus large.
          <img
            src={src}
            alt="Écran du navigateur"
            draggable={false}
            onPointerDown={(e) => {
              dragged.current = false;
              if (!holding || e.button !== 0) return;
              drag.current = { ...at(e), on: false, last: 0 };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              const d = drag.current;
              if (!d) return;
              const p = at(e);
              if (!d.on && Math.hypot(p.x - d.x, p.y - d.y) > 0.006) {
                d.on = dragged.current = true;
                sendInput({ type: 'drag', step: 'down', x: d.x, y: d.y });
              }
              if (d.on && e.timeStamp - d.last > 30) {
                d.last = e.timeStamp;
                sendInput({ type: 'drag', step: 'move', x: Math.min(1, Math.max(0, p.x)), y: Math.min(1, Math.max(0, p.y)) });
              }
            }}
            onPointerUp={(e) => {
              const p = at(e);
              if (drag.current?.on) sendInput({ type: 'drag', step: 'up', x: Math.min(1, Math.max(0, p.x)), y: Math.min(1, Math.max(0, p.y)) });
              drag.current = null;
            }}
            onClick={(e) => holding && !dragged.current && sendInput({ type: 'click', ...at(e), count: e.detail > 1 ? Math.min(3, e.detail) : 1 })}
            onContextMenu={(e) => {
              if (!holding) return;
              e.preventDefault();
              sendInput({ type: 'click', ...at(e), button: 'right' });
            }}
            onWheel={(e) => holding && sendInput({ type: 'wheel', ...at(e), dy: e.deltaY })}
          />
        ) : (
          <div className="browser-empty">Aucune image pour le moment.</div>
        )}
      </div>
      {holding && info?.file && (
        <label className="browser-note">
          La page attend un fichier. Il va directement à la page, Bureau n’en garde rien.
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            onChange={async (e) => {
              const f = e.currentTarget.files?.[0];
              if (!f) return;
              const r = await fetch('/api/navigateur/fichier' + companyQuery() + '&name=' + encodeURIComponent(f.name), { method: 'POST', headers: { 'Content-Type': f.type }, body: f }).catch(() => null);
              setFileNote(r?.ok ? '' : 'Fichier refusé : JPG, PNG, WEBP ou PDF, 10 Mo au plus.');
            }}
          />
          {fileNote}
        </label>
      )}
      {holding ? (
        <>
          <form
            className="browser-address"
            onSubmit={(e) => {
              e.preventDefault();
              if (address.trim()) sendInput({ type: 'goto', url: address.trim() });
            }}
          >
            <button type="button" className="chip small" onClick={() => sendInput({ type: 'back' })}>
              ← Retour
            </button>
            <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder={info?.url ?? 'Adresse'} aria-label="Adresse" />
            <button className="chip small">Aller</button>
          </form>
          <label className="browser-note">
            Un mot pour {who ?? 'l’employé'} (facultatif)
            <input value={note} maxLength={400} onChange={(e) => setNote(e.target.value)} placeholder="Ce que tu as fait, sans aucun code" />
          </label>
          <button
            className="chip primary"
            onClick={async () => {
              if (await send({ type: 'control', action: 'return', note: note.trim() || undefined })) setNote('');
            }}
          >
            Rendre la main
          </button>
        </>
      ) : (
        live &&
        !control && (
          <button className="chip primary" onClick={() => void takeControl(info?.user ?? undefined)}>
            Prendre la main
          </button>
        )
      )}
    </div>
  );
}
