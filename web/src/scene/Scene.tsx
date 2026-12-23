import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { castOf, MODEL_INFO, type Company } from '@bureau/shared';
import { useBureau } from '../store.ts';
import { player } from '../journal/player.ts';
import { syncJournalUi, useJournal } from '../journal/store.ts';
import { useCreation, useVacant } from '../ui/Creation.tsx';
import { Lighting } from './Lighting.tsx';
import { Office } from './Office.tsx';
import {
  BusinessCorner,
  CoffeeCorner,
  DeskUnit,
  DirectionFurniture,
  FloorLamps,
  Lounge,
  MeetingTable,
  Mugs,
  OfficeChair,
  Pendants,
  Plants,
} from './props/Furniture.tsx';
import { AvatarView } from './avatar/AvatarView.tsx';
import { CameraRig } from './CameraRig.tsx';
import { Regie, SHAREHOLDER } from './regie/regie.ts';
import { browserFrame } from '../journal/browser.ts';
import { setActiveRegie } from './regie/active.ts';
import { Confetti, CrisisLights, Trophies } from './effects.tsx';
import { dateAtParisHour, lightingAt, type LightingState } from './timeOfDay.ts';
import type { SoundEngine } from './sound.ts';
import { updateLabels, updateRoomLabels } from './labels.ts';

/** Vitesse de la simulation (outil de mesure : 0 fige la scène pour une capture). */
export const timeScale = { value: 1 };
if (import.meta.env.DEV) (window as unknown as { __bureauTime?: typeof timeScale }).__bureauTime = timeScale;

/** Company affichée avant la réponse du serveur (la scène se construit sans attendre). */
const DEFAULT_COMPANY: Company = { id: 'cmp_coffret', name: 'Coffret & Co', team: 'shop-ecom', demo: true, extras: false };

/** Statistiques exposées pour les mesures (FPS, glissement des pieds…). */
export interface BureauStats {
  /** Temps entre l'ouverture de la page et la première image de la scène (ms). */
  firstFrameMs: number;
  fps: number;
  simMs: number;
  renderMs: number;
  frameMsP95: number;
  footSlideMm: number;
  /** Images où un avatar touche un vantail de porte (doit rester à 0). */
  doorClips: number;
  drawCalls: number;
  triangles: number;
  quality: string;
  dpr: number;
}

declare global {
  interface Window {
    __bureau?: BureauStats;
  }
}

/** Fondu court pendant un saut dans le temps (la scène se recale derrière). */
const FADE_IN_MS = 90;
function fadeEl() {
  return document.querySelector<HTMLDivElement>('.seek-fade');
}

function SceneContent({ reducedMotion, sound }: { reducedMotion: boolean; sound: SoundEngine }) {
  const company = useJournal((s) => s.company) ?? DEFAULT_COMPANY;
  // L'équipe connue du journal. Une recrue hors de l'équipe de départ reconstruit la scène.
  const castKey = useJournal((s) =>
    s.company
      ? castOf(s.company, s.events)
          .map((m) => m.id + '/' + m.model + '/' + m.role)
          .join(',')
      : '',
  );
  const look = useBureau((s) => s.shareholderLook);
  const holder = useBureau((s) => s.shareholderName);
  const companyKey = `${company.id}:${company.team}:${company.extras}:${castKey}:${JSON.stringify(look)}:${holder}`;
  const manualHour = useBureau((s) => s.manualHour);
  const quality = useBureau((s) => s.appliedQuality);
  const setFps = useBureau((s) => s.setFps);
  const setCast = useBureau((s) => s.setCast);
  const size = useThree((s) => s.size);
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const regie = useMemo(() => {
    const r = new Regie(company, castOf(company, useJournal.getState().events), holder ? { ...look, name: holder } : look);
    // Le navigateur en direct n'apparaît que sur le direct : jamais pendant un replay.
    r.liveFrame = () => {
      if (useJournal.getState().mode !== 'live') return null;
      const f = browserFrame();
      return f ? { image: f.bitmap, at: f.at, user: f.user } : null;
    };
    return r;
  }, [companyKey]);
  const world = regie.world;
  const accent = company.accent ?? regie.team.accent;
  const acceptedName = useJournal(s => s.state?.name);
  const companyName = company.guided ? acceptedName ?? '' : company.name;
  const pendingSnap = useRef<number | null>(null);
  const vacant = useVacant();
  const vacantRef = useRef(vacant);
  vacantRef.current = vacant;
  // Company toute neuve, ouverte à l'instant et sans employé arrivé : les locaux se construisent.
  const building = useMemo(() => {
    const j = useJournal.getState();
    const opened = j.events.find((e) => e.type === 'foundation.started' || e.type === 'day.started');
    return (
      !reducedMotion &&
      company.roster === 'journal' &&
      j.mode === 'live' &&
      !!opened &&
      !j.events.some((e) => e.type === 'agent.hired') &&
      player.liveNow() - Date.parse(opened.at) < 3 * 60000
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyKey]);

  useEffect(() => {
    setCast(
      regie.actors.map((a) => {
        const m = regie.member(a.id);
        const model = m ? MODEL_INFO[m.model] : null;
        return {
          id: a.id,
          name: a.look.name,
          color: a.look.color,
          role: a.look.role,
          model: model?.label ?? '',
          modelFull: model?.full ?? '',
          provider: model?.provider ?? null,
          mission: m?.mission ?? (a.id === SHAREHOLDER.id ? 'Tu regardes, tu valides, tu peux convoquer une réunion de crise.' : ''),
        };
      }),
    );
    setActiveRegie(regie);
    const requestSnap = () => {
      pendingSnap.current = performance.now();
      fadeEl()?.classList.add('on');
    };
    const off = player.listen({
      onEvent: (e) => regie.onEvent(e),
      onSeek: requestSnap,
    });
    // Une recrue embauchée à l'instant reconstruit la scène : elle sort quand même de l'ascenseur.
    if (player.mode === 'live')
      for (const e of player.events)
        if (e.type === 'agent.hired' && Date.parse(e.at) > player.liveNow() - 25000) regie.fresh.add(e.payload.member.id);
    if (player.loaded) requestSnap();
    if (import.meta.env.DEV) (window as unknown as { __bureauRegie?: Regie }).__bureauRegie = regie;
    return () => {
      off();
      setActiveRegie(null);
      regie.dispose();
    };
  }, [regie, setCast]);

  useEffect(() => {
    gl.info.autoReset = false;
    // Mesure du coût processeur du rendu (soumission des appels de dessin).
    const original = gl.render.bind(gl);
    gl.render = (scene, cam) => {
      const t0 = performance.now();
      original(scene, cam);
      renderMs.current += performance.now() - t0;
    };
    return () => {
      gl.render = original;
    };
  }, [gl]);

  const lighting = useRef<LightingState>(lightingAt(new Date()));
  const hourRef = useRef<number>(lighting.current.hour);
  const lampRef = useRef<number>(1);

  // Mesures
  const frames = useRef<number[]>([]);
  const simMs = useRef(0);
  const renderMs = useRef(0);
  const statFrames = useRef(0);
  const firstFrame = useRef(-1);
  const lastStats = useRef(0);
  const lightTimer = useRef(1);
  // Zone libre pour les pastilles : sous la barre du haut, au-dessus des barres du bas.
  const safe = useRef({ top: 70, bottom: 99999, t: 1 });
  const manualRef = useRef(manualHour);
  useEffect(() => {
    manualRef.current = manualHour;
    lightTimer.current = 1;
  }, [manualHour]);

  useFrame((state, delta) => {
    if (firstFrame.current < 0) firstFrame.current = Math.round(performance.now());
    const scale = timeScale.value;
    const realDt = Math.min(delta, 0.1);
    // Pendant le fondu d'un saut, le temps attend : la scène se recale sur l'instant choisi.
    if (pendingSnap.current === null) player.update(realDt * 1000 * scale);

    // Saut dans le temps : la scène se recale pendant que l'écran est sombre.
    let snapping = false;
    if (pendingSnap.current !== null) {
      if (performance.now() - pendingSnap.current >= FADE_IN_MS && player.state) {
        regie.snap(player.state, player.t);
        pendingSnap.current = null;
        fadeEl()?.classList.remove('on');
      }
      snapping = pendingSnap.current !== null;
    }

    // En replay, la scène joue à la vitesse choisie ; en pause, elle se fige.
    const k = player.highlights ? 1.4 : player.mode === 'live' ? 1 : player.playing ? player.speed : 0;
    const sdt = Math.min(delta, 1 / 20) * scale * k;
    const s0 = performance.now();
    if (player.state && !snapping && sdt > 0) {
      // Pas de simulation d'au plus 1/60 s, quelle que soit la vitesse : les pieds restent posés.
      const n = Math.max(1, Math.ceil(sdt / (1 / 60) - 1e-6));
      for (let i = 0; i < n; i++) regie.update(sdt / n, player.t, player.state);
    }
    simMs.current += performance.now() - s0;
    statFrames.current++;
    for (const a of regie.actors) a.rig.root.visible = a.visible;

    // Lumière : heure du journal (celle du direct, ou l'heure rejouée), ou heure choisie au curseur.
    lightTimer.current += realDt;
    if (lightTimer.current > 0.25) {
      lightTimer.current = 0;
      const h = manualRef.current;
      const date = h !== null ? dateAtParisHour(h) : player.loaded ? new Date(player.t) : new Date();
      lightingAt(date, lighting.current);
      hourRef.current = lighting.current.hour;
    }
    const amb = world.ambience;
    lampRef.current = lighting.current.lampIntensity * (0.05 + 0.95 * amb.lights.value) * (1 - 0.45 * amb.dim.value);

    safe.current.t += delta;
    if (safe.current.t > 0.5) {
      safe.current.t = 0;
      const top = document.querySelector('.topbar')?.getBoundingClientRect();
      const bottom = document.querySelector('.bottom-ui')?.getBoundingClientRect();
      // Les pastilles et les bulles évitent aussi les bandeaux (Replay, crise…).
      const banners = document.querySelector('.banners')?.getBoundingClientRect();
      safe.current.top = Math.max(top ? top.bottom + 6 : 70, banners && banners.height > 0 ? banners.bottom + 6 : 0);
      // Les bandeaux et les cartes se placent sous la barre du haut, quelle que soit sa hauteur.
      if (top) document.documentElement.style.setProperty('--hud-top', `${Math.round(top.bottom)}px`);
      safe.current.bottom = bottom && bottom.height > 0 ? bottom.top - 6 : size.height;
    }
    const ui = useBureau.getState();
    updateLabels(regie.actors, camera, size.width, size.height, {
      dt: realDt,
      plan: ui.view === '2d',
      selectedId: ui.selectedId,
      safeWidth: ui.tracksOpen && size.width > 700 ? size.width - Math.min(376, size.width * 0.4) : size.width,
      safeTop: safe.current.top,
      safeBottom: safe.current.bottom,
    });
    updateRoomLabels(camera, size.width, size.height, ui.view === '2d');
    sound.setListener(camera.position);
    if (!vacantRef.current) sound.process(world.sounds);
    world.sounds.length = 0;
    syncJournalUi();

    // Statistiques
    const f = frames.current;
    f.push(delta * 1000);
    if (f.length > 240) f.shift();
    const now = state.clock.elapsedTime;
    if (now - lastStats.current > 0.5) {
      lastStats.current = now;
      const sorted = [...f].sort((a, b) => a - b);
      const avg = f.reduce((a, b) => a + b, 0) / f.length;
      const fps = Math.round(1000 / avg);
      setFps(fps);
      const nf = Math.max(1, statFrames.current);
      window.__bureau = {
        firstFrameMs: firstFrame.current,
        fps,
        simMs: Math.round((simMs.current / nf) * 100) / 100,
        renderMs: Math.round((renderMs.current / nf) * 100) / 100,
        frameMsP95: Math.round((sorted[Math.floor(sorted.length * 0.95)] ?? 0) * 10) / 10,
        footSlideMm: Math.round(Math.max(...regie.actors.map((a) => a.footSlide)) * 1000 * 100) / 100,
        doorClips: world.doorClips,
        drawCalls: gl.info.render.calls,
        triangles: gl.info.render.triangles,
        quality,
        dpr: gl.getPixelRatio(),
      };
      simMs.current = 0;
      renderMs.current = 0;
      statFrames.current = 0;
    }
    gl.info.reset();
  }, -1);

  const shadowSize = quality === 'haute' ? 2048 : quality === 'moyenne' ? 1536 : 1024;

  return (
    <>
      <Lighting lighting={lighting} shadowSize={shadowSize} ambience={world.ambience} />
      <group key={companyKey}>
        <Construction active={building} hold={vacant}>
        <Office world={world} lighting={lighting} hourRef={hourRef} companyName={companyName} accent={accent} />
        {world.allDesks.map((d, i) => (
          <DeskUnit key={d.def.id} desk={d} accent={accent} seed={i * 7 + 3} />
        ))}
        {world.allDesks.map((d) => (
          <OfficeChair key={d.chair.def.id} chair={d.chair} desk={d} color={d === world.leadDesk ? '#3b3550' : accent} />
        ))}
        {world.meetingChairs.map((c) => (
          <OfficeChair key={c.def.id} chair={c} color="#6d6178" />
        ))}
        <MeetingTable />
        <CoffeeCorner world={world} />
        <Lounge />
        <DirectionFurniture />
        <Plants />
        <BusinessCorner kind={world.plan.business} accent={accent} />
        <FloorLamps intensity={lampRef} />
        <Pendants world={world} intensity={lampRef} />
        <Mugs world={world} />
        <Trophies />
        <CrisisLights world={world} />
        <Confetti accent={accent} reducedMotion={reducedMotion} />
        </Construction>
        <group visible={!vacant}>
          {regie.actors.map((a) => (
            <AvatarView key={a.id} actor={a} />
          ))}
        </group>
      </group>
      <CameraRig reducedMotion={reducedMotion} />
      <Effects quality={quality} />
    </>
  );
}

function Effects({ quality }: { quality: 'haute' | 'moyenne' | 'basse' }) {
  const fx = useBureau((s) => s.fx);
  if (quality === 'basse' || (!fx.ao && !fx.bloom)) {
    return (
      <EffectComposer multisampling={0}>
        <ToneMapping mode={ToneMappingMode.AGX} />
        <Vignette offset={0.32} darkness={0.5} />
        <SMAA />
      </EffectComposer>
    );
  }
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      {fx.ao ? (
      <N8AO
        aoRadius={0.32}
        distanceFalloff={0.5}
        intensity={2.4}
        aoSamples={quality === 'haute' ? 8 : 6}
        denoiseSamples={4}
        denoiseRadius={12}
        halfRes
        depthAwareUpsampling={quality === 'haute'}
        color="#140c1c"
      />
      ) : (
        <></>
      )}
      {fx.bloom ? <Bloom mipmapBlur intensity={0.6} luminanceThreshold={1.0} luminanceSmoothing={0.25} radius={0.72} /> : <></>}
      <ToneMapping mode={ToneMappingMode.AGX} />
      <Vignette offset={0.3} darkness={0.55} />
      <SMAA />
    </EffectComposer>
  );
}

/** Une carte graphique Intel intégrée : on part d'une qualité moyenne, l'adaptation fait le reste. */
function weakGpu() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    const name = String(info ? gl!.getParameter(info.UNMASKED_RENDERER_WEBGL) : '');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return /\bintel\b/i.test(name);
  } catch {
    return false;
  }
}

export function Scene({ sound }: { sound: SoundEngine }) {
  const quality = useBureau((s) => s.quality);
  const applied = useBureau((s) => s.appliedQuality);
  const setApplied = useBureau((s) => s.setAppliedQuality);
  const [reducedMotion] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
  const isPhone = useMemo(() => window.matchMedia?.('(max-width: 700px)').matches ?? false, []);
  const weak = useMemo(weakGpu, []);
  // Facteur de définition ajusté en continu (0 → définition 1, 1 → définition maximale du niveau).
  const [factor, setFactor] = useState(1);

  useEffect(() => {
    if (quality !== 'auto') setApplied(quality);
    else if (isPhone || weak) setApplied('moyenne');
  }, [quality, isPhone, weak, setApplied]);

  const maxDpr = Math.min(window.devicePixelRatio || 1, applied === 'haute' ? 1.5 : applied === 'moyenne' ? 1.25 : 1);
  const dpr = quality === 'auto' ? 1 + (maxDpr - 1) * factor : maxDpr;

  return (
    <Canvas
      className="scene-canvas"
      flat
      shadows="percentage"
      dpr={dpr}
      gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}
      camera={{ fov: 30, near: 0.1, far: 80, position: [8, 9, 8] }}
      onPointerMissed={() => useBureau.getState().select(null)}
    >
      <PerformanceMonitor
        factor={1}
        step={0.2}
        bounds={() => [52, 58]}
        flipflops={6}
        onChange={({ factor: f }) => setFactor(f)}
        onDecline={({ factor: f }) => {
          // On baisse d'abord la définition, puis seulement le niveau d'effets.
          if (useBureau.getState().quality !== 'auto' || f > 0.05) return;
          const cur = useBureau.getState().appliedQuality;
          if (cur !== 'basse') {
            setApplied(cur === 'haute' ? 'moyenne' : 'basse');
            setFactor(1);
          }
        }}
        onIncline={({ factor: f }) => {
          if (useBureau.getState().quality !== 'auto' || f < 0.95 || isPhone) return;
          const cur = useBureau.getState().appliedQuality;
          if (cur !== 'haute') setApplied(cur === 'basse' ? 'moyenne' : 'haute');
        }}
      />
      <SceneContent reducedMotion={reducedMotion} sound={sound} />
      <Thumbnail />
    </Canvas>
  );
}

export { THREE };

/**
 * Vignette de l'Accueil : une image réduite de la scène en direct, envoyée toutes les 30 s
 * pendant qu'on regarde la company. Une seule scène 3D tourne à la fois.
 */
const THUMB_W = 480,
  THUMB_H = 270;
function Thumbnail() {
  const gl = useThree((s) => s.gl);
  const next = useRef(performance.now() + 8000);
  const shown = useJournal((s) => s.companyId);
  useEffect(() => {
    next.current = performance.now() + 8000;
  }, [shown]);
  // Après le rendu des effets (priorité 1) : l'image est encore dans le canevas.
  useFrame(() => {
    const now = performance.now();
    if (now < next.current) return;
    next.current = now + 30000;
    const j = useJournal.getState();
    const id = j.companyId;
    const ready = j.status === 'online' && j.mode === 'live' && !!j.company && (j.company.id === id || (id === 'demo' && j.company.demo));
    const c0 = useCreation.getState();
    const vacant = c0.open || (c0.pending === id && j.company?.id !== id);
    if (!ready || vacant || document.hidden) return;
    const src = gl.domElement;
    const scale = Math.max(THUMB_W / src.width, THUMB_H / src.height);
    const w = THUMB_W / scale,
      h = THUMB_H / scale;
    const c = document.createElement('canvas');
    c.width = THUMB_W;
    c.height = THUMB_H;
    c.getContext('2d')?.drawImage(src, (src.width - w) / 2, (src.height - h) / 2, w, h, 0, 0, THUMB_W, THUMB_H);
    const data = c.toDataURL('image/jpeg', 0.72);
    void fetch('/api/companies/' + encodeURIComponent(id) + '/vignette', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data }),
    }).catch(() => undefined);
  }, 2);
  return null;
}

/**
 * Les locaux se construisent : le sol et les murs d'abord, puis chaque meuble surgit à son tour,
 * avec un léger rebond. Environ quatre secondes, une seule fois, à la création.
 */
function Construction({ active, hold, children }: { active: boolean; hold: boolean; children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  const t = useRef(active ? 0 : Infinity);
  const held = useRef(false);
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    // Terrain vide pendant la création : rien n'est visible, et la construction attend.
    if (hold) {
      for (const c of g.children) c.visible = false;
      held.current = true;
      return;
    }
    if (held.current && t.current === Infinity)
      for (const c of g.children) {
        c.visible = true;
        c.scale.setScalar(1);
      }
    held.current = false;
    if (t.current === Infinity) return;
    t.current += Math.min(dt, 0.05);
    const kids = g.children;
    const end = 0.9 + kids.length * 0.09 + 0.6;
    kids.forEach((c, i) => {
      const start = i === 0 ? 0 : 0.9 + i * 0.09;
      const p = Math.min(1, Math.max(0, (t.current - start) / 0.55));
      const back = 1 + 2.2 * Math.pow(p - 1, 3) + 1.2 * Math.pow(p - 1, 2);
      c.scale.setScalar(p <= 0 ? 0.0001 : t.current >= end ? 1 : back);
      c.visible = p > 0;
    });
    if (t.current >= end) t.current = Infinity;
  });
  return <group ref={ref}>{children}</group>;
}
