import { create } from 'zustand';
import { companyKind, type BureauEvent, type Company, type CompanyKind, type OfficeState } from '@bureau/shared';
import { player, type PlayerMode, type Speed } from './player.ts';

/**
 * Ce que l'interface (panneaux, barre du temps) lit du lecteur. La scène 3D lit le
 * lecteur directement à chaque image ; les panneaux, eux, se rafraîchissent quelques
 * fois par seconde, et tout de suite à chaque événement ou saut.
 */
export interface JournalUi {
  /** Company affichée : `demo`, une archive ou une company réelle. */
  companyId: string;
  status: 'connecting' | 'online' | 'offline';
  company: Company | null;
  runId: string | null;
  events: BureauEvent[];
  state: OfficeState | null;
  /** Instant affiché et instant du direct (ms du journal). */
  t: number;
  live: number;
  mode: PlayerMode;
  playing: boolean;
  speed: Speed;
  highlights: boolean;
}

/** `?company=` d'abord, puis l'ancien lien `?source=`, puis la dernière company vue. */
function firstCompany() {
  if (typeof location === 'undefined') return 'demo';
  const q = new URLSearchParams(location.search);
  const source = q.get('source');
  let saved: string | null = null;
  try {
    saved = localStorage.getItem('bureau.company');
  } catch {
    /* stockage indisponible */
  }
  return q.get('company') ?? (source === 'claude' ? 'essai-reunion' : source === 'demo' ? 'demo' : (saved ?? 'demo'));
}

export const useJournal = create<JournalUi>(() => ({
  companyId: firstCompany(),
  status: 'connecting',
  company: null,
  runId: null,
  events: [],
  state: null,
  t: 0,
  live: 0,
  mode: 'live',
  playing: true,
  speed: 1,
  highlights: false,
}));

let lastVersion = -1;
let lastSync = 0;

/** Recopie l'état du lecteur pour l'interface (au plus ~6 fois par seconde, sauf `force`). */
export function syncJournalUi(force = false) {
  const now = performance.now();
  const changed = player.version !== lastVersion;
  if (!force && !changed && now - lastSync < 160) return;
  if (!force && now - lastSync < 60 && !changed) return;
  lastSync = now;
  lastVersion = player.version;
  const cur = useJournal.getState();
  const next: Partial<JournalUi> = {
    t: player.t,
    live: player.liveNow(),
    mode: player.mode,
    playing: player.playing,
    speed: player.speed,
    highlights: !!player.highlights,
  };
  if (cur.company !== player.company) next.company = player.company;
  if (cur.runId !== player.runId) next.runId = player.runId;
  if (cur.events !== player.events) next.events = player.events;
  if (cur.state !== player.state) next.state = player.state;
  useJournal.setState(next);
}

/** Change de company sans recharger la page. Le lien garde la company affichée. */
export function switchCompany(id: string) {
  if (id === useJournal.getState().companyId) return;
  try {
    localStorage.setItem('bureau.company', id);
  } catch {
    /* stockage indisponible */
  }
  const url = new URL(location.href);
  url.searchParams.delete('source');
  url.searchParams.set('company', id);
  history.replaceState(null, '', url);
  useJournal.setState({ companyId: id, status: 'connecting' });
}

/** Paramètre de requête de la company affichée. */
export const companyQuery = () => '?company=' + encodeURIComponent(useJournal.getState().companyId);

/** `demo` rejoue un faux journal, `archive` se relit seulement, `reelle` a son moteur. */
export function useKind(): CompanyKind {
  return useJournal((s) => (s.company ? companyKind(s.company) : 'demo'));
}
