import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { useBureau, type ViewMode } from '../store.ts';
import { useJournal } from '../journal/store.ts';
import { player } from '../journal/player.ts';
import { clamp, easeInOutCubic } from './util/math.ts';
import { FLOOR, roomAt, ROOMS, type RoomId } from './world/plan.ts';
import { activeRegie } from './regie/active.ts';
import { interestOf, type Interest } from './regie/realisateur.ts';

/**
 * Trois caméras sur la même scène, avec un passage animé de l'une à l'autre :
 * 3D isométrique (mouvements limités), 2D strictement du dessus, pièce à hauteur d'homme
 * (changement de pièce par les flèches). À l'ouverture, la caméra descend en douceur.
 */
interface Shot {
  pos: THREE.Vector3;
  target: THREE.Vector3;
  fov: number;
}

/** Largeur du panneau des pistes et de sa marge (voir `.tracks` dans styles.css). */
const TRACKS_PANEL = 376;

const CENTER = new THREE.Vector3((FLOOR.minX + FLOOR.maxX) / 2 - 0.1, 0.2, (FLOOR.minZ + FLOOR.maxZ) / 2 - 0.05);

function fromSpherical(target: THREE.Vector3, radius: number, polar: number, azimuth: number) {
  return new THREE.Vector3().setFromSphericalCoords(radius, polar, azimuth).add(target);
}

/** Recul de la caméra selon le format de l'écran : les locaux tiennent toujours en largeur. */
function fitFactor(aspect: number) {
  return clamp(Math.pow(1.5 / Math.max(aspect, 0.3), 0.92), 1, 3.0);
}

function roomShot(id: RoomId, aspect: number): Shot {
  if (id === 'reunion' && player.state?.foundation) {
    // Axe de la table, les deux interlocuteurs de profil et le tableau entre eux.
    return {
      pos: new THREE.Vector3(4, 1.08, -0.53),
      target: new THREE.Vector3(4, 0.78, -2.2),
      fov: clamp(2 * Math.atan(1.56 / (1.42 * aspect)) * 180 / Math.PI, 58, 106),
    };
  }
  const r = ROOMS.find((x) => x.id === id) ?? ROOMS[2]!;
  return {
    pos: new THREE.Vector3(...r.shot.pos),
    target: new THREE.Vector3(...r.shot.target),
    fov: aspect < 1 ? Math.min(80, r.shot.fov + 16) : r.shot.fov,
  };
}

function shotsFor(aspect: number, room: RoomId): Record<ViewMode | 'intro', Shot> {
  const k = fitFactor(aspect);
  return {
    '3d': { pos: fromSpherical(CENTER, 17.2 * k, 0.98, 0.7), target: CENTER.clone(), fov: 30 },
    '2d': { pos: new THREE.Vector3(CENTER.x, 24 * k, CENTER.z + 0.0001), target: new THREE.Vector3(CENTER.x, 0, CENTER.z), fov: 26 },
    piece: roomShot(room, aspect),
    intro: { pos: fromSpherical(CENTER, 32 * k, 0.2, 1.25), target: CENTER.clone(), fov: 30 },
  };
}

const LIMITS: Record<ViewMode, Partial<OrbitControlsImpl>> = {
  '3d': {
    minDistance: 3.5,
    maxDistance: 26,
    minPolarAngle: 0.4,
    maxPolarAngle: 1.22,
    minAzimuthAngle: 0.7 - 0.95,
    maxAzimuthAngle: 0.7 + 0.85,
    enableRotate: true,
    enablePan: true,
  },
  '2d': {
    minDistance: 6,
    maxDistance: 34,
    minPolarAngle: 0,
    maxPolarAngle: 0.0001,
    minAzimuthAngle: 0,
    maxAzimuthAngle: 0,
    enableRotate: false,
    enablePan: true,
  },
  piece: {
    minDistance: 0.4,
    maxDistance: 4,
    minPolarAngle: 1.0,
    maxPolarAngle: 1.75,
    minAzimuthAngle: -Infinity,
    maxAzimuthAngle: Infinity,
    enableRotate: true,
    enablePan: false,
  },
};

export function CameraRig({ reducedMotion }: { reducedMotion: boolean }) {
  const controls = useRef<OrbitControlsImpl>(null);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const view = useBureau((s) => s.view);
  const viewKey = useBureau((s) => s.viewKey);
  const manualHighlights = useRef<typeof player.highlights>(null);
  const room = useBureau((s) => s.room);
  const size = useThree((s) => s.size);
  // Sur ordinateur, le panneau des pistes flotte à droite : l'image se décale pour que les
  // locaux restent au centre de la partie visible.
  const tracksOpen = useBureau((s) => s.tracksOpen);
  const panel = tracksOpen && size.width > 700 ? Math.min(TRACKS_PANEL, size.width * 0.4) : 0;
  // Sur téléphone, la barre du haut couvre le haut de la scène : l'image se recentre en dessous.
  const [topCover, setTopCover] = useState(0);
  useEffect(() => {
    if (size.width > 700) {
      setTopCover(0);
      return;
    }
    const measure = () => {
      const bar = document.querySelector('.topbar')?.getBoundingClientRect();
      setTopCover(bar ? Math.max(0, Math.round(bar.bottom - 4)) : 0);
    };
    measure();
    const id = setInterval(measure, 1000);
    return () => clearInterval(id);
  }, [size.width, size.height]);
  const aspect = (size.width - panel) / Math.max(1, size.height - topCover);
  const k = fitFactor(aspect);
  const offset = useRef(panel);
  const offsetY = useRef(topCover);
  const introKey = useBureau((s) => s.introKey);
  const anim = useRef<{ from: Shot; to: Shot; t: number; dur: number } | null>(null);
  const debugFree = useRef(false);

  const startMove = (to: Shot, dur: number, from?: Shot) => {
    const c = controls.current;
    anim.current = {
      from: from ?? { pos: camera.position.clone(), target: c ? c.target.clone() : CENTER.clone(), fov: camera.fov },
      to,
      t: 0,
      dur,
    };
    if (c) c.enabled = false;
  };

  // Arrivée : descente douce sur les bureaux.
  useEffect(() => {
    const st = useBureau.getState();
    const shots = shotsFor(aspect, st.room);
    const to = shots[st.view];
    if (reducedMotion) {
      camera.position.copy(to.pos);
      camera.fov = to.fov;
      camera.updateProjectionMatrix();
      controls.current?.target.copy(to.target);
      return;
    }
    startMove(to, 3.0, shots.intro);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [introKey]);

  // Reprendre la main sur le cadrage sans quitter le montage des temps forts.
  useEffect(() => {
    if (viewKey) manualHighlights.current = player.highlights;
  }, [viewKey]);

  // Changement de vue ou de pièce, y compris un nouveau clic sur la vue active.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const c = controls.current;
    if (c) Object.assign(c, { minDistance: 0.2, maxDistance: 80, minPolarAngle: 0, maxPolarAngle: Math.PI, minAzimuthAngle: -Infinity, maxAzimuthAngle: Infinity });
    startMove(shotsFor(aspect, room)[view], reducedMotion ? 0.01 : 1.4);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, room, viewKey]);

  // Laisser voir les trajets, puis accompagner Ayoub à table. Un choix de vue
  // ou un geste manuel conserve toujours la main, y compris pendant le replay.
  const foundation = useJournal((j) => (j.state?.foundation ? j.runId : null));
  const atTable = useJournal((j) => j.state?.meeting?.kind === 'fondation' && j.t - j.state.meeting.at >= 17500);
  const guidedView = useRef<number | null>(null);
  useEffect(() => {
    if (!foundation || reducedMotion) return;
    const c = controls.current;
    const st = useBureau.getState();
    guidedView.current = st.view === '3d' && !st.director ? st.viewKey : null;
    const manual = () => {
      guidedView.current = null;
    };
    c?.addEventListener('start', manual);
    return () => c?.removeEventListener('start', manual);
  }, [foundation, reducedMotion]);
  useEffect(() => {
    const st = useBureau.getState();
    if (st.viewKey !== guidedView.current || st.director) return;
    if (atTable && st.view === '3d') useBureau.setState({ view: 'piece', room: 'reunion' });
    else if (!atTable && st.view === 'piece' && st.room === 'reunion') useBureau.setState({ view: '3d' });
    if (!foundation) guidedView.current = null;
  }, [atTable, foundation]);

  // Vue Pièce : les flèches du clavier changent de pièce.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (useBureau.getState().view !== 'piece' || useBureau.getState().reading) return;
      if (e.key === 'ArrowRight') useBureau.getState().stepRoom(1);
      if (e.key === 'ArrowLeft') useBureau.getState().stepRoom(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Un clic sur un message ou une pastille : la caméra va chercher l'employé.
  const focus = useBureau((s) => s.focus);
  useEffect(() => {
    if (!focus) return;
    const actor = activeRegie()?.actor(focus.id);
    if (!actor || !actor.visible) return;
    const st = useBureau.getState();
    const p = new THREE.Vector3(actor.pos.x, 0.45, actor.pos.z);
    if (st.view === 'piece') {
      const r = roomAt(p.x, p.z);
      if (r && r.id !== st.room) st.setRoom(r.id);
      return;
    }
    const c = controls.current;
    if (c) Object.assign(c, { minDistance: 0.2, maxDistance: 80, minPolarAngle: 0, maxPolarAngle: Math.PI, minAzimuthAngle: -Infinity, maxAzimuthAngle: Infinity });
    if (st.view === '2d') {
      startMove({ pos: new THREE.Vector3(p.x, 13, p.z + 0.0001), target: new THREE.Vector3(p.x, 0, p.z), fov: 26 }, reducedMotion ? 0.01 : 0.9);
      return;
    }
    const dir = camera.position.clone().sub(c ? c.target : CENTER).normalize();
    startMove({ pos: p.clone().addScaledVector(dir, 6.5), target: p, fov: 30 }, reducedMotion ? 0.01 : 1.0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);

  // Réalisateur : la caméra suit l'action. Un geste de l'utilisateur lui rend la main.
  const director = useRef<{ interest: Interest | null; since: number; roomAt: number }>({ interest: null, since: 0, roomAt: 0 });
  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    const onStart = () => {
      // Pendant les temps forts, le réalisateur garde la main.
      if (useBureau.getState().director && !player.highlights && !anim.current) useBureau.getState().setDirector(false);
    };
    c.addEventListener('start', onStart);
    return () => c.removeEventListener('start', onStart);
  }, []);

  // Outil de mesure (développement) : cadrer précisément pour les captures.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    (window as unknown as { __bureauCam?: unknown }).__bureauCam = {
      shot: (pos: number[], target: number[], fov = 30, dur = 0.01) => {
        debugFree.current = true;
        const c = controls.current;
        if (c) Object.assign(c, { minDistance: 0.05, maxDistance: 90, minPolarAngle: 0, maxPolarAngle: Math.PI, minAzimuthAngle: -Infinity, maxAzimuthAngle: Infinity });
        startMove({ pos: new THREE.Vector3(...(pos as [number, number, number])), target: new THREE.Vector3(...(target as [number, number, number])), fov }, dur);
      },
      release: () => {
        debugFree.current = false;
      },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.1);
    const c = controls.current;
    const a = anim.current;
    // Décalage de l'image (panneau des pistes à droite, barre du haut sur téléphone), en douceur,
    // sans changer l'échelle : la partie visible de la scène reste centrée.
    const prevOff = offset.current;
    const prevOffY = offsetY.current;
    offset.current = Math.abs(panel - offset.current) < 0.5 ? panel : THREE.MathUtils.damp(offset.current, panel, 6, dt);
    offsetY.current = Math.abs(topCover - offsetY.current) < 0.5 ? topCover : THREE.MathUtils.damp(offsetY.current, topCover, 6, dt);
    const off = offset.current;
    const offY = offsetY.current;
    const w = size.width;
    const h = Math.max(1, size.height);
    if (off > 0.5 || offY > 0.5) {
      const view = camera.view;
      if (!view || !view.enabled || view.width !== w || view.height !== h || prevOff !== off || prevOffY !== offY) {
        camera.aspect = (w + off) / (h + offY);
        camera.zoom = h / (h + offY);
        camera.setViewOffset(w + off, h + offY, off, 0, w, h);
      }
    } else if (camera.view?.enabled) {
      camera.clearViewOffset();
      camera.aspect = w / h;
      camera.zoom = 1;
      camera.updateProjectionMatrix();
    }
    if (a) {
      a.t = Math.min(1, a.t + dt / a.dur);
      const e = easeInOutCubic(a.t);
      camera.position.lerpVectors(a.from.pos, a.to.pos, e);
      // Arc pendant les grands déplacements, pour ne pas traverser les murs.
      const far = a.from.pos.distanceTo(a.to.pos);
      if (a.dur > 0.5 && far > 3) camera.position.y += Math.sin(Math.PI * e) * Math.min(3, far * 0.25);
      const target = new THREE.Vector3().lerpVectors(a.from.target, a.to.target, e);
      camera.fov = THREE.MathUtils.lerp(a.from.fov, a.to.fov, e);
      camera.updateProjectionMatrix();
      camera.lookAt(target);
      if (c) c.target.copy(target);
      if (a.t >= 1) {
        anim.current = null;
        if (c) {
          if (!debugFree.current) Object.assign(c, LIMITS[view], { maxDistance: (LIMITS[view].maxDistance ?? 20) * (view === 'piece' ? 1 : k) });
          c.enabled = true;
          c.update();
        }
      }
      return;
    }
    const st = useBureau.getState();
    const regie = activeRegie();
    const followHighlights = player.highlights && player.highlights !== manualHighlights.current;
    if (c && regie && !debugFree.current && (st.director || followHighlights)) {
      const d = director.current;
      const now = performance.now();
      const next = interestOf(regie, player.state, player.t);
      // Ne pas sauter d'un sujet à l'autre trop vite : un plan dure au moins 2,5 s.
      if (!d.interest || (next.key !== d.interest.key && now - d.since > 2500)) {
        d.interest = next;
        d.since = now;
      } else if (next.key === d.interest.key) d.interest = next;
      const it = d.interest;
      const k = 1 - Math.exp(-dt * 1.6);
      if (view === '3d') {
        c.target.lerp(it.point, k);
        const off = camera.position.clone().sub(c.target);
        const r = THREE.MathUtils.lerp(off.length(), it.dist * fitFactor(aspect), k * 0.8);
        camera.position.copy(c.target).addScaledVector(off.normalize(), r);
        c.update();
      } else if (view === '2d') {
        const tgt = new THREE.Vector3(it.point.x, 0, it.point.z);
        const delta = tgt.sub(c.target).multiplyScalar(k);
        c.target.add(delta);
        camera.position.add(delta);
        c.update();
      } else if (it.room !== st.room && now - d.roomAt > 5000) {
        d.roomAt = now;
        st.setRoom(it.room);
      }
    }
    if (c && !debugFree.current && view !== 'piece') {
      // Le déplacement reste au-dessus des locaux : on ne se perd jamais.
      c.target.x = clamp(c.target.x, FLOOR.minX + 0.4, FLOOR.maxX - 0.4);
      c.target.z = clamp(c.target.z, FLOOR.minZ + 0.3, FLOOR.maxZ - 0.3);
      c.target.y = clamp(c.target.y, 0, 1.2);
    }
  });

  return (
    <OrbitControls
      ref={controls as never}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      rotateSpeed={0.55}
      zoomSpeed={0.8}
      panSpeed={0.7}
      screenSpacePanning={false}
      minDistance={3.5}
      maxDistance={26 * k}
      minPolarAngle={0.4}
      maxPolarAngle={1.22}
      minAzimuthAngle={0.7 - 0.95}
      maxAzimuthAngle={0.7 + 0.85}
    />
  );
}
