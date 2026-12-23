import { useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { player } from '../journal/player.ts';
import { useJournal } from '../journal/store.ts';
import { FLOOR, TROPHY_SHELF } from './world/plan.ts';
import type { World } from './world/world.ts';
import { lathe, roundedBox } from './util/geometry.ts';
import { mat } from './util/materials.ts';
import { rng } from './util/math.ts';

/**
 * Effets des temps forts et des crises : pluie de confettis, lumière rouge, trophées datés.
 * Tous lisent l'état de la régie ou du journal : un même journal, un même spectacle.
 */

const CONFETTI_COLORS = ['#ffd166', '#ef476f', '#06d6a0', '#f6efe6', '#9d7cf0', '#ff9f68'];
const CONFETTI_S = 7.5;

/** Pluie de confettis au-dessus des locaux, quelques secondes après un temps fort. */
export function Confetti({ accent, reducedMotion }: { accent: string; reducedMotion: boolean }) {
  const count = reducedMotion ? 60 : 340;
  const mesh = useRef<THREE.InstancedMesh>(null);
  const parts = useMemo(() => {
    const r = rng(1717);
    return Array.from({ length: count }, () => {
      // Plus dense au-dessus de l'open space et de la direction.
      const wide = r() < 0.35;
      return {
        x: wide ? FLOOR.minX + r() * (FLOOR.maxX - FLOOR.minX) : -3.4 + r() * 6,
        z: FLOOR.minZ + 0.3 + r() * (FLOOR.maxZ - FLOOR.minZ - 0.6),
        y: 2.0 + r() * 1.6,
        fall: 0.55 + r() * 0.5,
        drift: (r() - 0.5) * 0.25,
        spin: (r() - 0.5) * 9,
        phase: r() * Math.PI * 2,
        delay: r() * 0.9,
        color: r() < 0.25 ? accent : CONFETTI_COLORS[Math.floor(r() * CONFETTI_COLORS.length)]!,
      };
    });
  }, [count, accent]);
  // À l'échelle des figurines, de grands confettis : ils restent visibles en plan large.
  const geometry = useMemo(() => new THREE.PlaneGeometry(0.075, 0.045), []);
  const material = useMemo(() => new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const colored = useRef(false);
  useFrame(() => {
    const m = mesh.current;
    if (!m) return;
    if (!colored.current) {
      const c = new THREE.Color();
      parts.forEach((p, i) => m.setColorAt(i, c.set(p.color)));
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      colored.current = true;
    }
    const last = player.state?.lastMilestone;
    const t = last ? (player.t - last.at) / 1000 : -1;
    const on = t >= 0 && t < CONFETTI_S;
    m.visible = on;
    if (!on) return;
    const fade = Math.min(1, (CONFETTI_S - t) / 1.2);
    parts.forEach((p, i) => {
      const tt = Math.max(0, t - p.delay);
      const y = p.y - p.fall * tt;
      dummy.position.set(p.x + p.drift * tt + 0.06 * Math.sin(tt * 3 + p.phase), Math.max(0.01, y), p.z + 0.05 * Math.cos(tt * 2.6 + p.phase));
      dummy.rotation.set(p.spin * tt * 0.7 + p.phase, p.spin * tt, p.phase);
      // Posés au sol, ils ne tournent plus ; puis ils disparaissent.
      if (y <= 0.01) dummy.rotation.set(-Math.PI / 2, 0, p.phase);
      dummy.scale.setScalar(t < p.delay ? 0 : fade);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={mesh} args={[geometry, material, count]} frustumCulled={false} visible={false} />;
}

/** Réunion de crise : des lumières rouges qui pulsent dans les locaux. */
export function CrisisLights({ world }: { world: World }) {
  const lights = useRef<(THREE.PointLight | null)[]>([]);
  const spots: [number, number, number][] = [
    [-0.6, 1.4, -0.9],
    [0.9, 1.4, 1.2],
    [4.0, 1.35, -1.9],
    [-3.6, 1.35, 0.6],
    [4.0, 1.35, 1.1],
  ];
  useFrame(() => {
    const k = world.ambience.crisis.value;
    const pulse = 0.65 + 0.35 * Math.sin(world.time * 5.5);
    lights.current.forEach((l, i) => {
      if (!l) return;
      l.visible = k > 0.01;
      l.intensity = k * (i === 1 ? 7 : 6) * pulse;
    });
  });
  return (
    <group>
      {spots.map((p, i) => (
        <pointLight key={i} ref={(l) => void (lights.current[i] = l)} color="#ff3b30" intensity={0} distance={6.5} decay={1.2} position={p} visible={false} />
      ))}
    </group>
  );
}

function plaqueTexture(text: string) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#3b3550';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#f3d98a';
  ctx.font = '800 26px Nunito, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(text, 128, 42);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const FMT_DAY = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'Europe/Paris' });

function Trophy({ x, label, at, eventAt }: { x: number; label: string; at: number; eventAt: number }) {
  const [hover, setHover] = useState(false);
  const gold = useMemo(() => mat('#e8c06a', { roughness: 0.3, metalness: 0.65 }), []);
  const cup = useMemo(
    () =>
      lathe('trophee', [
        [0.0, 0.0],
        [0.04, 0.0],
        [0.042, 0.008],
        [0.012, 0.02],
        [0.01, 0.06],
        [0.03, 0.075],
        [0.05, 0.11],
        [0.052, 0.14],
        [0.046, 0.141],
      ]),
    [],
  );
  const plaque = useMemo(() => plaqueTexture(`${label} · ${FMT_DAY.format(new Date(at))}`), [label, at]);
  const g = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (!g.current) return;
    const k = hover ? 1.12 : 1;
    g.current.scale.setScalar(THREE.MathUtils.damp(g.current.scale.x, k, 10, dt));
  });
  return (
    <group
      ref={g}
      position={[x, -0.075, 0.08]}
      onClick={(e) => {
        e.stopPropagation();
        // Un clic sur le trophée rejoue le moment.
        player.seek(eventAt - 5000);
        player.setPlaying(true);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHover(true);
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        setHover(false);
        document.body.style.cursor = '';
      }}
    >
      <mesh geometry={cup} material={gold} castShadow />
      {/* La plaque datée, sur le chant de l'étagère. */}
      <mesh position={[0, -0.046, 0.085]}>
        <planeGeometry args={[0.24, 0.06]} />
        <meshBasicMaterial map={plaque} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** Trophées datés sur le mur de l'entrée : un clic rejoue le moment. */
export function Trophies() {
  const trophies = useJournal((s) => s.state?.trophies);
  const list = (trophies ?? []).slice(-3);
  const slots = [0, -0.34, 0.34];
  return (
    <group position={[FLOOR.minX + 0.02, TROPHY_SHELF.y, TROPHY_SHELF.z]} rotation-y={Math.PI / 2}>
      {list.map((tr, i) => (
        <Trophy key={tr.id} x={slots[i]!} label={tr.trophy} at={tr.at} eventAt={tr.at} />
      ))}
    </group>
  );
}
