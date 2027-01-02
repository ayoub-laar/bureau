import { create } from 'zustand';
import type { RoomId } from './scene/world/plan.ts';
import type { ShareholderLook, Subscriptions } from '@bureau/shared';

export type Quality = 'auto' | 'haute' | 'moyenne' | 'basse';
export type ViewMode = '3d' | '2d' | 'piece';
export type WallBoard = 'methods' | 'meeting' | 'goal';
export type TrackTab = 'dit' | 'decide' | 'fait';
export type PlaceFilter = 'tous' | 'reunion' | 'openspace' | 'cafeteria';

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, v: string) {
  try {
    localStorage.setItem(key, v);
  } catch {
    /* stockage indisponible : le réglage reste en mémoire */
  }
}

const readVolume = (key: string, fallback: number) => {
  const v = Number(read(key));
  return read(key) !== null && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback;
};

const readBool = (key: string, fallback: boolean) => {
  const v = read(key);
  return v === null ? fallback : v === '1';
};

export interface CastMember {
  id: string;
  name: string;
  color: string;
  /** Fonction (ex. Directrice). */
  role: string;
  /** Modèle, nom court (pastille) et complet ; vide pour l'actionnaire. */
  model: string;
  modelFull: string;
  /** Fournisseur du modèle : Claude ou GPT (aucun pour l'actionnaire). */
  provider: 'claude' | 'gpt' | null;
  mission: string;
}

export const ROOM_ORDER: RoomId[] = ['openspace', 'reunion', 'cafeteria', 'entree', 'administration', 'direction'];

/** Demande de cadrage d'un employé (clic sur un message ou dans les pistes). */
export interface FocusRequest {
  id: string;
  n: number;
}

export interface BureauState {
  /** null = heure du journal (heure réelle de Paris en direct, heure rejouée en replay). */
  manualHour: number | null;
  quality: Quality;
  /** Niveau réellement appliqué (après adaptation automatique). */
  appliedQuality: Exclude<Quality, 'auto'>;
  view: ViewMode;
  /** Un second clic sur la vue active redemande son cadrage initial. */
  viewKey: number;
  reading: WallBoard | null;
  readBoard: (board: WallBoard | null) => void;
  /** Pièce montrée par la vue « Pièce ». */
  room: RoomId;
  /** Son général (bouton de l'écran de base). */
  soundOn: boolean;
  /** Musique d'ambiance et bruitages, réglables séparément dans les Réglages. */
  musicOn: boolean;
  musicVolume: number;
  effectsOn: boolean;
  showFps: boolean;
  settingsOpen: boolean;
  introKey: number;
  selectedId: string | null;
  fps: number;
  /** Mode « Réalisateur » : la caméra suit l'action la plus intéressante. */
  director: boolean;
  /** Panneau des pistes (Dit, Décidé, Fait), ouvert ou replié. */
  tracksOpen: boolean;
  trackTab: TrackTab;
  placeFilter: PlaceFilter;
  agentFilter: string | null;
  requestsOpen: boolean;
  /** Dernière demande de cadrage. */
  focus: FocusRequest | null;
  /** Effets activables (mesures de performance). */
  fx: { ao: boolean; bloom: boolean; smaa: boolean; shadows: boolean };
  setFx: (fx: Partial<BureauState['fx']>) => void;
  /** Apparence de l'avatar d'Ayoub, lue sur le serveur. */
  shareholderLook: ShareholderLook | null;
  /** Abonnements disponibles, relus après une connexion dans le navigateur. */
  subscriptions: Subscriptions;
  /** Prénom de l'actionnaire. Vide tant qu'il ne l'a pas donné. */
  shareholderName: string;
  setShareholderName: (name: string) => void;
  setShareholderLook: (look: ShareholderLook | null) => void;
  /** Avatars présents dans la scène (pour les pastilles). */
  cast: CastMember[];
  setCast: (c: CastMember[]) => void;
  setManualHour: (h: number | null) => void;
  setQuality: (q: Quality) => void;
  setAppliedQuality: (q: Exclude<Quality, 'auto'>) => void;
  setView: (v: ViewMode) => void;
  setRoom: (r: RoomId) => void;
  stepRoom: (delta: number) => void;
  toggleSound: () => void;
  setMusicOn: (v: boolean) => void;
  setMusicVolume: (v: number) => void;
  setEffectsOn: (v: boolean) => void;
  setShowFps: (v: boolean) => void;
  setSettingsOpen: (v: boolean) => void;
  replayIntro: () => void;
  select: (id: string | null) => void;
  setFps: (fps: number) => void;
  setDirector: (v: boolean) => void;
  setTracksOpen: (v: boolean) => void;
  setTrackTab: (t: TrackTab) => void;
  setPlaceFilter: (p: PlaceFilter) => void;
  setAgentFilter: (id: string | null) => void;
  setRequestsOpen: (v: boolean) => void;
  /** Cadre un employé (et le sélectionne). */
  focusOn: (id: string) => void;
}

const savedTab = read('bureau.tab');

export const useBureau = create<BureauState>((set) => ({
  manualHour: null,
  quality: (read('bureau.quality') as Quality | null) ?? 'auto',
  appliedQuality: 'haute',
  view: '3d',
  viewKey: 0,
  reading: null,
  readBoard: (reading) => set({ reading }),
  room: 'openspace',
  // Le son est coupé au premier lancement, et le choix est mémorisé.
  soundOn: readBool('bureau.sound', false),
  musicOn: readBool('bureau.music', true),
  musicVolume: readVolume('bureau.musicVolume', 0.3),
  effectsOn: readBool('bureau.effects', true),
  showFps: readBool('bureau.fps', false),
  settingsOpen: false,
  introKey: 0,
  selectedId: null,
  fps: 0,
  director: readBool('bureau.director', false),
  // Sur téléphone, les pistes sont sous la scène : repliées au départ.
  tracksOpen: readBool('bureau.tracks', typeof window === 'undefined' || !window.matchMedia?.('(max-width: 700px)').matches),
  trackTab: savedTab === 'decide' || savedTab === 'fait' ? savedTab : 'dit',
  placeFilter: 'tous',
  agentFilter: null,
  requestsOpen: false,
  focus: null,
  fx: { ao: true, bloom: true, smaa: true, shadows: true },
  setFx: (fx) => set((s) => ({ fx: { ...s.fx, ...fx } })),
  shareholderLook: null,
  subscriptions: { claude: false, gpt: false },
  shareholderName: '',
  setShareholderName: (shareholderName) => set({ shareholderName }),
  setShareholderLook: (shareholderLook) => set({ shareholderLook }),
  cast: [],
  setCast: (cast) => set({ cast, selectedId: null }),
  setManualHour: (manualHour) => set({ manualHour }),
  setQuality: (quality) => {
    write('bureau.quality', quality);
    set({ quality });
  },
  setAppliedQuality: (appliedQuality) => set({ appliedQuality }),
  setView: (view) => {
    write('bureau.director', '0');
    set((s) => ({ view, viewKey: s.viewKey + 1, director: false, focus: null }));
  },
  setRoom: (room) => set({ room }),
  stepRoom: (delta) =>
    set((s) => {
      const i = ROOM_ORDER.indexOf(s.room);
      const n = ROOM_ORDER.length;
      return { room: ROOM_ORDER[(i + delta + n) % n]! };
    }),
  toggleSound: () =>
    set((s) => {
      write('bureau.sound', s.soundOn ? '0' : '1');
      return { soundOn: !s.soundOn };
    }),
  setMusicOn: (musicOn) => {
    write('bureau.music', musicOn ? '1' : '0');
    set({ musicOn });
  },
  setMusicVolume: (musicVolume) => {
    write('bureau.musicVolume', String(musicVolume));
    set({ musicVolume });
  },
  setEffectsOn: (effectsOn) => {
    write('bureau.effects', effectsOn ? '1' : '0');
    set({ effectsOn });
  },
  setShowFps: (showFps) => {
    write('bureau.fps', showFps ? '1' : '0');
    set({ showFps });
  },
  setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
  replayIntro: () => set((s) => ({ introKey: s.introKey + 1 })),
  select: (selectedId) => set({ selectedId }),
  setFps: (fps) => set({ fps }),
  setDirector: (director) => {
    write('bureau.director', director ? '1' : '0');
    set({ director });
  },
  setTracksOpen: (tracksOpen) => {
    write('bureau.tracks', tracksOpen ? '1' : '0');
    set({ tracksOpen });
  },
  setTrackTab: (trackTab) => {
    write('bureau.tab', trackTab);
    set({ trackTab });
  },
  setPlaceFilter: (placeFilter) => set({ placeFilter }),
  setAgentFilter: (agentFilter) => set({ agentFilter }),
  setRequestsOpen: (requestsOpen) => set({ requestsOpen }),
  focusOn: (id) => set((s) => ({ focus: { id, n: (s.focus?.n ?? 0) + 1 }, selectedId: id })),
}));

if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as { __bureauStore?: typeof useBureau }).__bureauStore = useBureau;
