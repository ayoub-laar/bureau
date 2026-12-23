import { useEffect, useState } from 'react';
import { Scene } from './scene/Scene.tsx';
import { SoundEngine } from './scene/sound.ts';
import { useBureau, type BureauState } from './store.ts';
import { useJournal } from './journal/store.ts';
import { connectLive } from './journal/live.ts';
import { Hud, RoomNav, ViewSwitch } from './ui/Hud.tsx';
import { Labels } from './ui/Labels.tsx';
import { TimeBar } from './ui/TimeBar.tsx';
import { Tracks } from './ui/Tracks.tsx';
import { AccueilPanel } from './ui/Accueil.tsx';
import { FoundationStatus } from './ui/Foundation.tsx';
import { CreationPanel, useVacant } from './ui/Creation.tsx';
import { StructuresPanel } from './ui/Structures.tsx';
import { AwayCard, Banners, DayEnded, RequestsButton, RequestsPanel } from './ui/Status.tsx';
import { BrowserPanel } from './ui/Browser.tsx';
import { Depart } from './ui/Depart.tsx';
import { watchBrowser } from './journal/browser.ts';

function useOfficeSound() {
  const [playing, setPlaying] = useState(false);
  const [sound] = useState(() => new SoundEngine(setPlaying));
  useEffect(() => {
    // Appliquer les changements pendant le clic, sans attendre le rendu du canevas 3D.
    const configure = (s: BureauState, prev?: BureauState) => {
      if (prev && s.soundOn === prev.soundOn && s.musicOn === prev.musicOn
        && s.musicVolume === prev.musicVolume && s.effectsOn === prev.effectsOn) return;
      sound.configure({ enabled: s.soundOn, music: s.musicOn, musicVolume: s.musicVolume, effects: s.effectsOn });
    };
    configure(useBureau.getState());
    const unsubscribe = useBureau.subscribe(configure);
    const resume = (e: Event) => {
      // Sur le haut-parleur, laisser le clic gérer la reprise. Un pointerdown
      // suivi de ce clic ne doit jamais rallumer puis couper le son.
      if (e.target instanceof Element && e.target.closest('[data-sound-control]')) return;
      sound.resume();
    };
    const gestures = ['pointerdown', 'pointerup', 'keydown', 'click'] as const;
    for (const event of gestures) window.addEventListener(event, resume, true);
    return () => {
      for (const event of gestures) window.removeEventListener(event, resume, true);
      unsubscribe();
      sound.dispose();
    };
  }, [sound]);

  const onSoundClick = () => {
    const { soundOn, toggleSound } = useBureau.getState();
    if (!soundOn || playing) toggleSound();
    if (!playing) sound.resume();
  };
  return { sound, playing, onSoundClick };
}

export function App() {
  const { sound, playing, onSoundClick } = useOfficeSound();
  // Le direct : le journal de la company affichée arrive du serveur par WebSocket.
  const companyId = useJournal((s) => s.companyId);
  const vacant = useVacant();
  useEffect(() => connectLive(companyId), [companyId]);
  // Le navigateur piloté n'existe que pour une company réelle, en direct.
  const browsing = useJournal((s) => (s.company?.kind === 'reelle' && s.company.id === companyId && s.mode === 'live' ? companyId : null));
  useEffect(() => watchBrowser(browsing), [browsing]);
  // L'avatar d'Ayoub est le même dans toutes les companies et sur tous ses appareils.
  useEffect(() => {
    void fetch('/api/actionnaire')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { look: BureauState['shareholderLook']; prenom: string | null; gpt?: boolean } | null) => {
        useBureau.setState({ gpt: d?.gpt ?? true });
        useBureau.getState().setShareholderLook(d?.look ?? null);
        useBureau.getState().setShareholderName(d?.prenom ?? '');
      })
      .catch(() => undefined);
  }, []);
  return (
    <main className="app">
      <div className={vacant ? 'stage vacant' : 'stage'}>
        <Scene sound={sound} />
        <div className="seek-fade" aria-hidden="true" />
        <Labels />
        <RoomNav />
        <FoundationStatus key={companyId} />
      </div>
      <Hud playing={playing} onSoundClick={onSoundClick} />
      <Banners />
      <div className="bottom-ui">
        {/* Sur téléphone : la vue et les demandes restent à portée de pouce. */}
        <div className="phone-dock">
          <ViewSwitch />
          <RequestsButton />
        </div>
        <TimeBar />
        <Tracks />
      </div>
      <div className="cards">
        <AwayCard />
        <DayEnded />
        <RequestsPanel />
      </div>
      <BrowserPanel />
      <AccueilPanel />
      <CreationPanel />
      <StructuresPanel />
      <Depart />
    </main>
  );
}
