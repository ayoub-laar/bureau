import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import type { BusinessSpace } from '@bureau/shared';
import { BUSINESS, CHAIR_SEAT, COAT_RACK, COFFEE, COFFEE_TABLE, CREDENZA, DESK_SIZE, FLOOR_LAMPS, MEETING_TABLE, PLANTS, SOFA, STOOLS } from '../world/plan.ts';
import type { Chair, Desk, World } from '../world/world.ts';
import { capsule, lathe, roundedBox, roundedCylinder, sphere, torus } from '../util/geometry.ts';
import { glow, mat, shade } from '../util/materials.ts';
import { rng } from '../util/math.ts';
import { Static } from '../util/Static.tsx';
import { useBureau } from '../../store.ts';

const WOOD = '#d4ab80';
const WOOD_DARK = '#a8774f';
const CREAM = '#f1e9dd';
const INK = '#2a2733';
const KRAFT = '#c99a68';

/** L'abat-jour de la lampe de bureau regarde le clavier. */
const LAMP_HEAD_Q = new THREE.Quaternion().setFromUnitVectors(
  new THREE.Vector3(0, -1, 0),
  new THREE.Vector3(0.47, -0.42, 0.36).normalize(),
);

function Leafy({ scale = 1, seed = 1, color = '#4f8a5b' }: { scale?: number; seed?: number; color?: string }) {
  const cast = scale > 1.5;
  const leaves = useMemo(() => {
    const r = rng(seed);
    return Array.from({ length: 11 }, (_, i) => {
      const a = (i / 11) * Math.PI * 2 + r() * 0.4;
      const tilt = 0.45 + r() * 0.6;
      const len = 0.11 + r() * 0.07;
      const h = 0.04 + r() * 0.14;
      // Trois teintes seulement : les feuilles fusionnent en peu d'appels de dessin.
      const c = shade(color, [-0.045, 0, 0.045][Math.floor(r() * 3)]!);
      return { a, tilt, len, h, c };
    });
  }, [seed, color]);
  return (
    <group scale={scale}>
      {leaves.map((l, i) => (
        <group key={i} rotation-y={l.a} position-y={l.h}>
          <mesh
            geometry={sphere(16)}
            material={mat(l.c, { roughness: 0.7 })}
            rotation-x={-l.tilt}
            position={[0, Math.sin(l.tilt) * l.len * 0.5, Math.cos(l.tilt) * l.len * 0.55]}
            scale={[l.len * 0.42, 0.012, l.len]}
            castShadow={cast}
          />
        </group>
      ))}
    </group>
  );
}

export function Plant({ position, size = 1, seed = 3, pot = '#c97b55' }: { position: [number, number, number]; size?: number; seed?: number; pot?: string }) {
  const potGeo = lathe('pot', [
    [0, 0],
    [0.12, 0.0],
    [0.14, 0.02],
    [0.15, 0.2],
    [0.165, 0.24],
    [0.15, 0.25],
    [0.0, 0.25],
  ]);
  return (
    <group position={position} scale={size}>
      <mesh geometry={potGeo} material={mat(pot, { roughness: 0.85 })} castShadow receiveShadow />
      <mesh geometry={roundedCylinder(0.14, 0.02, 0.008)} material={mat('#5a4032')} position-y={0.24} />
      <group position-y={0.22}>
        <Leafy scale={2.1} seed={seed} />
      </group>
    </group>
  );
}

function makeKeysTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#d9d2c7';
  ctx.fillRect(0, 0, 256, 96);
  ctx.fillStyle = '#f7f2ea';
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 12; col++) {
      ctx.beginPath();
      ctx.roundRect(6 + col * 20.5 + (row % 2) * 5, 6 + row * 22, 16, 17, 4);
      ctx.fill();
    }
  }
  ctx.beginPath();
  ctx.roundRect(60, 72, 130, 18, 5);
  ctx.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let keysTexture: THREE.CanvasTexture | null = null;
const getKeysTexture = () => (keysTexture ??= makeKeysTexture());

/** Poste de travail : bureau, écran (activité réelle), clavier, carnet, petite plante. */
const POST_IT = new THREE.MeshStandardMaterial({ color: '#ffd84a', roughness: 0.85, emissive: '#5a4300', emissiveIntensity: 0.25 });

/** Rebond d'apparition : dépasse légèrement puis se pose. */
export const pop = (k: number) => 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);

export function DeskUnit({ desk, accent, seed }: { desk: Desk; accent: string; seed: number }) {
  const lamp = useRef<THREE.SpotLight>(null);
  const bulb = useRef<THREE.MeshBasicMaterial>(null);
  const screenMat = useRef<THREE.MeshBasicMaterial>(null);
  const postIt = useRef<THREE.Mesh>(null);
  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const target = useMemo(() => {
    const o = new THREE.Object3D();
    o.position.copy(desk.toWorld(0.05, DESK_SIZE.height, 0.1));
    return o;
  }, [desk]);
  useFrame(() => {
    // Un poste s'ajoute à l'arrivée de son employé : il surgit avec un léger rebond.
    const k = desk.appear;
    if (root.current) root.current.visible = k > 0.01;
    if (body.current) body.current.scale.setScalar(k >= 1 ? 1 : Math.max(0.001, pop(k)));
    const on = desk.lamp;
    if (lamp.current) lamp.current.intensity = 2.4 * on;
    if (bulb.current) bulb.current.color.setRGB(0.25 + 2.2 * on, 0.82 * (0.25 + 2.2 * on), 0.55 * (0.25 + 2.2 * on));
    if (screenMat.current) screenMat.current.color.setScalar(0.12 + 1.05 * desk.screenGlow);
    // Note reçue : un post-it se colle sur le bord de l'écran, jusqu'à ce qu'elle soit lue.
    const p = postIt.current;
    if (p) {
      const k = THREE.MathUtils.damp(p.scale.x, desk.note ? 1 : 0, 12, 1 / 60);
      p.scale.setScalar(k);
      p.visible = k > 0.02;
    }
  });
  const top = DESK_SIZE.height;
  const W = DESK_SIZE.width;
  const D = DESK_SIZE.depth;
  const legMat = mat(CREAM, { roughness: 0.7 });
  const r = rng(seed);
  const notebook = ['#e5b44b', '#d96c4f', '#7c8cf8', '#3f6f66'][Math.floor(r() * 4)]!;
  return (
    <group ref={root}>
      <group ref={body} position={[desk.def.x, 0, desk.def.z]} rotation-y={desk.def.yaw}>
        <Static>
          <mesh geometry={roundedBox(W, 0.045, D, 0.02, 4)} material={mat(WOOD, { roughness: 0.62 })} position-y={top - 0.0225} castShadow receiveShadow />
          {[
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ].map(([sx, sz], i) => (
            <mesh key={i} geometry={capsule(0.022, top - 0.06, 10)} material={legMat} position={[sx! * (W / 2 - 0.07), (top - 0.03) / 2, sz! * (D / 2 - 0.07)]} castShadow />
          ))}
          <mesh geometry={roundedBox(0.3, 0.26, D - 0.1, 0.03, 3)} material={mat(CREAM, { roughness: 0.75 })} position={[W / 2 - 0.2, 0.2, 0]} castShadow receiveShadow />
          <mesh geometry={roundedBox(0.12, 0.016, 0.02, 0.008, 2)} material={mat(WOOD_DARK)} position={[W / 2 - 0.2, 0.27, D / 2 - 0.045]} />
          {/* Écran : il n'affiche que l'activité réelle de l'employé */}
          <group position={[0, top, -0.12]}>
            <mesh geometry={roundedCylinder(0.09, 0.014, 0.006)} material={mat(INK, { roughness: 0.4 })} position-y={0.007} castShadow />
            <mesh geometry={capsule(0.016, 0.12, 10)} material={mat(INK, { roughness: 0.4 })} position={[0, 0.09, -0.01]} castShadow />
            <mesh geometry={roundedBox(0.5, 0.31, 0.035, 0.018, 4)} material={mat(INK, { roughness: 0.35 })} position={[0, 0.25, 0]} castShadow receiveShadow />
            <mesh position={[0, 0.25, 0.0185]}>
              <planeGeometry args={[0.46, 0.27]} />
              <meshBasicMaterial ref={screenMat} map={desk.screen.texture} toneMapped={false} />
            </mesh>
          </group>
          <group position={[0, top, D / 2 - 0.075]}>
            <mesh geometry={roundedBox(0.32, 0.018, 0.11, 0.008, 3)} material={mat('#e7e0d5', { roughness: 0.6 })} position-y={0.009} castShadow receiveShadow />
            <mesh position={[0, 0.0185, 0]} rotation-x={-Math.PI / 2}>
              <planeGeometry args={[0.3, 0.095]} />
              <meshStandardMaterial map={getKeysTexture()} roughness={0.7} />
            </mesh>
            <mesh geometry={sphere(18)} material={mat('#e7e0d5', { roughness: 0.5 })} position={[0.24, 0.012, 0.0]} scale={[0.026, 0.016, 0.04]} />
          </group>
          <mesh geometry={roundedBox(0.15, 0.014, 0.2, 0.006, 2)} material={mat(notebook, { roughness: 0.8 })} position={[-0.36, top + 0.007, 0.06]} rotation-y={0.25} castShadow />
          <mesh geometry={capsule(0.006, 0.12, 6)} material={mat('#f2c14e')} position={[-0.28, top + 0.02, 0.1]} rotation={[Math.PI / 2, 0, 0.6]} />
          {r() > 0.35 && (
            <group position={[0.48, top, -0.17]}>
              <mesh geometry={roundedCylinder(0.045, 0.07, 0.012)} material={mat('#f3ece2', { roughness: 0.6 })} position-y={0.035} castShadow />
              <group position-y={0.06}>
                <Leafy scale={0.75} seed={seed + 11} color="#5c9a63" />
              </group>
            </group>
          )}
          {desk.def.lamp && (
            <group position={[-0.47, top, -0.14]}>
              <mesh geometry={roundedCylinder(0.07, 0.02, 0.008)} material={mat(INK, { roughness: 0.45 })} position-y={0.01} castShadow />
              <mesh geometry={capsule(0.011, 0.3, 8)} material={mat(INK, { roughness: 0.45 })} position={[0.03, 0.16, 0.0]} rotation-z={-0.22} castShadow />
              <mesh geometry={sphere(12)} material={mat(INK, { roughness: 0.45 })} position={[0.065, 0.31, 0.0]} scale={0.018} />
              <group position={[0.1, 0.32, 0.03]} quaternion={LAMP_HEAD_Q}>
                <mesh
                  geometry={lathe('lampshade-open', [
                    [0.0, 0.062],
                    [0.022, 0.06],
                    [0.036, 0.05],
                    [0.066, 0.004],
                    [0.07, -0.004],
                  ])}
                  material={mat(accent, { roughness: 0.55, side: THREE.DoubleSide })}
                  castShadow
                />
                <mesh geometry={sphere(12)} position-y={0.02} scale={0.026}>
                  <meshBasicMaterial ref={bulb} toneMapped={false} />
                </mesh>
              </group>
            </group>
          )}
        </Static>
        <mesh
          ref={postIt}
          geometry={roundedBox(0.08, 0.08, 0.004, 0.004, 2)}
          material={POST_IT}
          position={[0.19, top + 0.41, -0.098]}
          rotation-z={-0.14}
          scale={0}
          visible={false}
          castShadow
        />
      </group>
      {desk.def.lamp && (
        <>
          <spotLight
            ref={lamp}
            color="#ffc58a"
            intensity={0}
            distance={2.2}
            decay={1.6}
            angle={0.85}
            penumbra={0.9}
            position={desk.toWorld(-0.31, DESK_SIZE.height + 0.32, -0.09).toArray()}
            target={target}
          />
          <primitive object={target} />
        </>
      )}
    </group>
  );
}

/** Chaise pivotante : elle tourne et roule avec la personne assise. */
export function OfficeChair({ chair, color, desk }: { chair: Chair; color: string; desk?: Desk }) {
  const g = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!g.current) return;
    g.current.position.set(chair.pos.x, 0, chair.pos.z);
    g.current.rotation.y = chair.yaw;
    if (desk) {
      g.current.visible = desk.appear > 0.01;
      g.current.scale.setScalar(desk.appear >= 1 ? 1 : Math.max(0.001, pop(desk.appear)));
    }
  });
  const base = mat(INK, { roughness: 0.5 });
  const seat = CHAIR_SEAT;
  const cushion = mat(color, { roughness: 0.8 });
  return (
    <group ref={g}>
      <Static>
        <mesh geometry={roundedBox(seat.width, seat.height, seat.depth, seat.radius, 4)} material={cushion} position={[0, seat.top - seat.height / 2, seat.z]} castShadow receiveShadow />
        <mesh geometry={roundedBox(0.29, 0.25, 0.055, 0.027, 4)} material={cushion} position={[0, 0.37, -0.15]} rotation-x={-0.12} castShadow receiveShadow />
        <mesh geometry={capsule(0.012, 0.12, 8)} material={base} position={[0, 0.24, -0.135]} rotation-x={-0.1} />
        <mesh geometry={capsule(0.02, 0.09, 10)} material={base} position-y={0.1} castShadow />
        {Array.from({ length: 5 }, (_, i) => (
          <group key={i} rotation-y={(i / 5) * Math.PI * 2}>
            <mesh geometry={capsule(0.012, 0.13, 8)} material={base} position={[0, 0.045, 0.075]} rotation-x={Math.PI / 2} castShadow />
            <mesh geometry={sphere(12)} material={base} position={[0, 0.02, 0.15]} scale={0.02} castShadow />
          </group>
        ))}
      </Static>
    </group>
  );
}

/** Coin café : comptoir, machine, tasses, vapeur. */
export function CoffeeCorner({ world }: { world: World }) {
  const steam = useRef<THREE.Group>(null);
  const light = useRef<THREE.MeshBasicMaterial>(null);
  const cupFill = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (steam.current) {
      steam.current.children.forEach((child, i) => {
        const p = (t * 0.45 + i / steam.current!.children.length) % 1;
        child.position.set(Math.sin(t * 1.3 + i * 2.1) * 0.012, 0.03 + p * 0.16, Math.cos(t + i) * 0.01);
        const m = (child as THREE.Mesh).material as THREE.MeshBasicMaterial;
        m.opacity = world.coffeeSteam * 0.32 * Math.sin(p * Math.PI);
        child.scale.setScalar(0.014 + p * 0.022);
      });
    }
    if (light.current) {
      const pulse = world.coffeeBrewing ? 0.6 + 0.4 * Math.sin(t * 8) : 0.6;
      light.current.color.setRGB(0.4 * pulse * 2.2, 1.0 * pulse * 2.2, 0.55 * pulse * 2.2);
    }
    if (cupFill.current) cupFill.current.visible = world.coffeeBrewing;
  });
  const steamMats = useMemo(
    () => Array.from({ length: 6 }, () => new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false })),
    [],
  );
  const counterTop = COFFEE.height;
  return (
    <group position={[COFFEE.x, 0, COFFEE.z]}>
      <Static>
        <mesh geometry={roundedBox(COFFEE.width, counterTop - 0.03, COFFEE.depth - 0.04, 0.03, 4)} material={mat('#9db7a6', { roughness: 0.8 })} position-y={(counterTop - 0.03) / 2} castShadow receiveShadow />
        {[-0.22, 0.22].map((x) => (
          <mesh key={x} geometry={capsule(0.008, 0.08, 6)} material={mat(INK, { roughness: 0.4 })} position={[x, counterTop - 0.1, COFFEE.depth / 2 - 0.015]} rotation-z={Math.PI / 2} />
        ))}
        <mesh geometry={roundedBox(COFFEE.width + 0.04, 0.035, COFFEE.depth + 0.02, 0.015, 3)} material={mat(WOOD, { roughness: 0.6 })} position-y={counterTop - 0.0175} castShadow receiveShadow />
        <group position={[-0.16, counterTop, -0.04]}>
          <mesh geometry={roundedBox(0.24, 0.3, 0.22, 0.05, 4)} material={mat('#3c3443', { roughness: 0.45 })} position-y={0.15} castShadow receiveShadow />
          <mesh geometry={roundedBox(0.17, 0.06, 0.12, 0.02, 3)} material={mat('#26212b', { roughness: 0.6 })} position={[0, 0.197, 0.146]} />
          <mesh geometry={capsule(0.012, 0.025, 8)} material={mat('#9c958f', { roughness: 0.3, metalness: 0.6 })} position={[0, 0.158, COFFEE.spoutZ]} />
          <mesh geometry={roundedBox(0.18, 0.02, 0.14, 0.008, 2)} material={mat('#9c958f', { roughness: 0.35, metalness: 0.5 })} position={[0, 0.012, 0.16]} />
          <mesh geometry={sphere(12)} position={[0.08, 0.25, 0.112]} scale={0.014}>
            <meshBasicMaterial ref={light} toneMapped={false} />
          </mesh>
          <mesh geometry={roundedBox(0.07, 0.03, 0.01, 0.006, 2)} material={glow('#9fd7ff', 1.3)} position={[-0.04, 0.25, 0.112]} />
        </group>
        <mesh geometry={lathe('jar', [[0, 0], [0.05, 0], [0.055, 0.02], [0.055, 0.12], [0.045, 0.135], [0.0, 0.135]])} material={mat('#e8d2b0', { roughness: 0.4 })} position={[0.34, counterTop, -0.06]} castShadow />
        <mesh geometry={roundedCylinder(0.03, 0.02, 0.008)} material={mat('#c97b55')} position={[0.34, counterTop + 0.145, -0.06]} />
        {[0.12, 0.21].map((x, i) => (
          <mesh key={x} geometry={lathe('mug', [[0, 0], [0.032, 0], [0.036, 0.01], [0.036, 0.075], [0.03, 0.075], [0.028, 0.012], [0, 0.012]])} material={mat(i ? '#f0b44c' : '#f3ece2', { roughness: 0.5 })} position={[x, counterTop, 0.06 - i * 0.05]} />
        ))}
      </Static>
      <group position={[-0.16, counterTop, -0.04]}>
        <mesh ref={cupFill} geometry={capsule(0.004, 0.06, 6)} material={mat('#4a2a18', { roughness: 0.3 })} position={[0, 0.108, COFFEE.spoutZ]} visible={false} />
        <group ref={steam} position={[0, 0.075, COFFEE.spoutZ + 0.025]}>
          {steamMats.map((m, i) => (
            <mesh key={i} geometry={sphere(10)} material={m} />
          ))}
        </group>
      </group>
    </group>
  );
}

/** Coin détente de la cafétéria : canapé, table basse, mange-debout. */
export function Lounge() {
  const body = mat('#3f6f66', { roughness: 0.9 });
  const cushion = mat('#4a7d73', { roughness: 0.92 });
  const seat = SOFA.cushion;
  return (
    <Static>
      <group position={[SOFA.x, 0, SOFA.z]} rotation-y={SOFA.yaw}>
        <mesh geometry={roundedBox(SOFA.width, 0.12, SOFA.depth, 0.05, 4)} material={body} position-y={0.1} castShadow receiveShadow />
        {SOFA.places.map((x) => (
          <mesh key={x} geometry={roundedBox(seat.width, seat.height, seat.depth, 0.035, 4)} material={cushion} position={[x, seat.y, seat.z]} castShadow receiveShadow />
        ))}
        {SOFA.places.map((x) => (
          <mesh key={`b${x}`} geometry={roundedBox(0.6, 0.27, 0.14, 0.06, 4)} material={cushion} position={[x, 0.33, -0.2]} rotation-x={-0.14} castShadow receiveShadow />
        ))}
        {[-1, 1].map((s) => (
          <mesh key={s} geometry={roundedBox(0.13, 0.22, SOFA.depth, 0.06, 4)} material={body} position={[s * (SOFA.width / 2 - 0.05), 0.21, 0]} castShadow receiveShadow />
        ))}
        <mesh geometry={sphere(20)} material={mat('#e5b44b', { roughness: 0.9 })} position={[-0.48, 0.3, -0.08]} rotation={[0.2, 0.4, 0.3]} scale={[0.1, 0.09, 0.04]} castShadow />
        <mesh geometry={sphere(20)} material={mat('#f1e6d6', { roughness: 0.9 })} position={[0.5, 0.3, -0.09]} rotation={[0.2, -0.5, -0.2]} scale={[0.09, 0.085, 0.04]} castShadow />
      </group>
      {/* Table basse ronde */}
      <group position={[COFFEE_TABLE.x, 0, COFFEE_TABLE.z]}>
        <mesh geometry={roundedCylinder(COFFEE_TABLE.radius, 0.04, 0.015, 40)} material={mat(WOOD, { roughness: 0.6 })} position-y={0.2} castShadow receiveShadow />
        <mesh geometry={capsule(0.03, 0.14, 10)} material={mat(INK, { roughness: 0.5 })} position-y={0.1} />
        <mesh geometry={roundedCylinder(0.15, 0.02, 0.008, 32)} material={mat(INK, { roughness: 0.5 })} position-y={0.01} />
        <mesh geometry={roundedBox(0.16, 0.03, 0.12, 0.01, 2)} material={mat('#e05a6a', { roughness: 0.8 })} position={[-0.06, 0.235, 0.04]} rotation-y={0.4} castShadow />
      </group>
      {/* Mange-debout et tabourets */}
      <group position={[4.6, 0, 1.6]}>
        <mesh geometry={roundedCylinder(0.27, 0.035, 0.014, 40)} material={mat(WOOD, { roughness: 0.6 })} position-y={0.5} castShadow receiveShadow />
        <mesh geometry={capsule(0.025, 0.44, 10)} material={mat(INK, { roughness: 0.5 })} position-y={0.26} castShadow />
        <mesh geometry={roundedCylinder(0.16, 0.02, 0.008, 32)} material={mat(INK, { roughness: 0.5 })} position-y={0.01} />
      </group>
      {STOOLS.map(({ x, z }) => (
        <group key={x} position={[x, 0, z]}>
          <mesh geometry={roundedCylinder(0.11, 0.04, 0.018, 28)} material={mat('#e5b44b', { roughness: 0.8 })} position-y={0.33} castShadow />
          <mesh geometry={capsule(0.016, 0.3, 8)} material={mat(INK, { roughness: 0.5 })} position-y={0.16} castShadow />
          <mesh geometry={torus(0.07, 0.008, Math.PI * 2, 6, 24)} material={mat(INK, { roughness: 0.5 })} position-y={0.12} rotation-x={Math.PI / 2} />
        </group>
      ))}
    </Static>
  );
}

/** Table de réunion aux bords arrondis. */
export function MeetingTable() {
  const t = MEETING_TABLE;
  return (
    <Static position={[t.x, 0, t.z]}>
      <mesh geometry={roundedBox(t.width, 0.05, t.depth, 0.025, 4)} material={mat('#e9dfd0', { roughness: 0.5 })} position-y={t.height - 0.025} castShadow receiveShadow />
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={roundedBox(0.08, t.height - 0.05, t.depth * 0.6, 0.03, 3)} material={mat(INK, { roughness: 0.5 })} position={[s * (t.width / 2 - 0.25), (t.height - 0.05) / 2, 0]} castShadow />
      ))}
      <mesh geometry={roundedBox(0.3, 0.012, 0.2, 0.005, 2)} material={mat('#3b3550', { roughness: 0.5 })} position={[0, t.height + 0.006, 0]} />
      <group position={[0.42, t.height, -0.12]}>
        <mesh geometry={roundedCylinder(0.04, 0.07, 0.01)} material={mat('#f3ece2', { roughness: 0.6 })} position-y={0.035} castShadow />
        <group position-y={0.06}>
          <Leafy scale={0.65} seed={33} />
        </group>
      </group>
    </Static>
  );
}

/** Bureau de la direction : meuble bas sous la fenêtre, chaise visiteur. */
export function DirectionFurniture() {
  const wood = mat(CREAM, { roughness: 0.75 });
  const books = ['#d96c4f', '#3f6f66', '#e5b44b', '#7c8cf8', '#a8774f'];
  return (
    <Static>
      <group position={[CREDENZA.x, 0, CREDENZA.z]}>
        <mesh geometry={roundedBox(0.34, 0.42, CREDENZA.length, 0.03, 4)} material={wood} position-y={0.21} castShadow receiveShadow />
        {books.map((c, i) => (
          <mesh key={i} geometry={roundedBox(0.16, 0.17 + (i % 2) * 0.04, 0.045, 0.008, 2)} material={mat(c, { roughness: 0.85 })} position={[0, 0.42 + 0.09 + (i % 2) * 0.02, -0.3 + i * 0.05]} castShadow />
        ))}
        <group position={[0, 0.42, 0.32]}>
          <mesh geometry={roundedCylinder(0.05, 0.08, 0.012)} material={mat('#c97b55')} position-y={0.04} castShadow />
          <group position-y={0.07}>
            <Leafy scale={0.8} seed={17} />
          </group>
        </group>
      </group>
      {/* Chaise visiteur */}
      <group position={[-3.7, 0, -1.45]} rotation-y={Math.PI}>
        <mesh geometry={roundedBox(0.3, 0.06, 0.29, 0.03, 4)} material={mat('#8e98ad', { roughness: 0.85 })} position-y={0.19} castShadow receiveShadow />
        <mesh geometry={roundedBox(0.29, 0.22, 0.05, 0.025, 4)} material={mat('#8e98ad', { roughness: 0.85 })} position={[0, 0.34, -0.13]} castShadow />
        {[
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ].map(([sx, sz], i) => (
          <mesh key={i} geometry={capsule(0.012, 0.16, 6)} material={mat(INK, { roughness: 0.5 })} position={[sx! * 0.12, 0.08, sz! * 0.11]} />
        ))}
      </group>
    </Static>
  );
}

/** Lampadaire : lumière chaude (direction, cafétéria). */
export function FloorLamps({ intensity }: { intensity: React.RefObject<number> }) {
  const lights = useRef<(THREE.PointLight | null)[]>([]);
  const shadeMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#f4e4c8', emissive: '#ffcf8f', emissiveIntensity: 0.5, roughness: 0.9, side: THREE.DoubleSide }), []);
  useFrame(() => {
    const k = intensity.current ?? 1;
    for (const l of lights.current) if (l) l.intensity = 2.0 * k;
    shadeMat.emissiveIntensity = 0.55 * k;
  });
  return (
    <group>
      {FLOOR_LAMPS.map((p, i) => (
        <group key={i} position={[p.x, 0, p.z]}>
          <Static>
            <mesh geometry={roundedCylinder(0.12, 0.03, 0.012)} material={mat(INK, { roughness: 0.45 })} position-y={0.015} castShadow />
            <mesh geometry={capsule(0.012, 0.95, 8)} material={mat(INK, { roughness: 0.45 })} position-y={0.5} castShadow />
            <mesh
              geometry={lathe('floorshade', [
                [0.13, 0.0],
                [0.135, 0.005],
                [0.1, 0.2],
                [0.095, 0.205],
              ])}
              material={shadeMat}
              position-y={0.92}
              castShadow
            />
          </Static>
          <pointLight ref={(l) => void (lights.current[i] = l)} color="#ffc98f" intensity={2.0} distance={2.8} decay={1.8} position-y={0.98} />
        </group>
      ))}
    </group>
  );
}

/**
 * Suspensions au-dessus des îlots et de la table de réunion : maison de poupée
 * oblige, le fil monte vers un plafond qu'on ne voit pas.
 */
export function Pendants({ world, intensity }: { world: World; intensity: React.RefObject<number> }) {
  const shades = useRef<THREE.Group>(null);
  const spots = useMemo(() => [...world.plan.pods.map((z) => ({ x: 0, z, pod: true })), { x: MEETING_TABLE.x, z: MEETING_TABLE.z, pod: false }], [world]);
  const lights = useRef<(THREE.PointLight | null)[]>([]);
  const glowMat = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd6a0').multiplyScalar(2.2), toneMapped: false }), []);
  useFrame(() => {
    const k = intensity.current ?? 1;
    lights.current.forEach((l) => {
      if (l) l.intensity = 2.6 * k;
    });
    // En vue 2D (plan), les suspensions ne doivent pas cacher les postes.
    if (shades.current) shades.current.visible = useBureau.getState().view !== '2d';
  });
  return (
    <group>
      <group ref={shades}>
        {spots.map((s, i) => (
          <group key={i} position={[s.x, 0, s.z]}>
            <Static>
              <mesh geometry={capsule(0.006, 0.9, 6)} material={mat(INK)} position-y={2.05} />
            <mesh
              geometry={lathe('pendant', [
                [0.0, 0.2],
                [0.06, 0.19],
                [0.2, 0.05],
                [0.24, 0.0],
                [0.235, -0.005],
              ])}
                material={mat(s.pod ? '#3b4a46' : '#3b3550', { roughness: 0.55, side: THREE.DoubleSide })}
                position-y={1.5}
                scale={0.72}
                castShadow
              />
              <mesh geometry={sphere(14)} material={glowMat} position-y={1.51} scale={0.045} />
            </Static>
          </group>
        ))}
      </group>
      {spots.map((s, i) => (
        <pointLight key={i} ref={(l) => void (lights.current[i] = l)} color="#ffcf96" intensity={2.6} distance={3.6} decay={1.6} position={[s.x, 1.38, s.z]} />
      ))}
    </group>
  );
}

export function Plants() {
  return (
    <Static>
      {PLANTS.map((p, i) => (
        <Plant key={i} position={[p.x, 0, p.z]} size={p.size} seed={p.seed} pot={p.pot} />
      ))}
      {/* Portemanteau, dans le bureau de l'administration */}
      <group position={[COAT_RACK.x, 0, COAT_RACK.z]}>
        <mesh geometry={roundedCylinder(0.13, 0.03, 0.012)} material={mat(INK, { roughness: 0.5 })} position-y={0.015} />
        <mesh geometry={capsule(0.016, 1.0, 8)} material={mat(WOOD_DARK, { roughness: 0.6 })} position-y={0.53} castShadow />
        {[0, 2.1, 4.2].map((a) => (
          <mesh key={a} geometry={capsule(0.01, 0.08, 6)} material={mat(WOOD_DARK)} position={[Math.sin(a) * 0.05, 0.98, Math.cos(a) * 0.05]} rotation={[Math.cos(a) * 0.9, 0, -Math.sin(a) * 0.9]} />
        ))}
        <mesh geometry={sphere(16)} material={mat('#e05a6a', { roughness: 0.9 })} position={[0.06, 0.82, 0.03]} scale={[0.07, 0.16, 0.05]} castShadow />
      </group>
    </Static>
  );
}

/** Espace métier : l'objet lié à l'activité (colis, atelier ou studio). */
export function BusinessCorner({ kind, accent }: { kind: BusinessSpace; accent: string }) {
  const blink = useRef<THREE.MeshBasicMaterial>(null);
  useFrame((state) => {
    if (blink.current) blink.current.color.setScalar(Math.sin(state.clock.elapsedTime * 5) > 0 ? 2.2 : 0.4);
  });
  const table = (
    <>
      <mesh geometry={roundedBox(1.4, 0.05, 0.62, 0.025, 4)} material={mat(WOOD, { roughness: 0.6 })} position-y={0.38} castShadow receiveShadow />
      {[
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ].map(([sx, sz], i) => (
        <mesh key={i} geometry={capsule(0.022, 0.32, 8)} material={mat(CREAM, { roughness: 0.7 })} position={[sx! * 0.62, 0.18, sz! * 0.24]} castShadow />
      ))}
    </>
  );
  return (
    <group position={[BUSINESS.x, 0, BUSINESS.z]} rotation-y={BUSINESS.yaw}>
      <Static>
        {table}
        {kind === 'colis' && (
          <>
            {[
              [-0.45, 0.0, 0.26, 0.18, 0.2],
              [-0.12, -0.08, 0.22, 0.14, 0.18],
              [0.2, 0.05, 0.3, 0.2, 0.22],
              [-0.12, -0.08, 0.16, 0.1, 0.14, 0.14],
            ].map(([x, z, w, h, d, lift], i) => (
              <group key={i} position={[x!, 0.405 + (lift ?? 0) + h! / 2, z!]}>
                <mesh geometry={roundedBox(w!, h!, d!, 0.012, 2)} material={mat(KRAFT, { roughness: 0.9 })} castShadow receiveShadow />
                <mesh geometry={roundedBox(w! + 0.004, 0.018, d! * 0.35, 0.004, 1)} material={mat('#e9d9b8', { roughness: 0.6 })} position-y={h! / 2} />
              </group>
            ))}
            <mesh geometry={torus(0.035, 0.014, Math.PI * 2, 8, 20)} material={mat(accent, { roughness: 0.5 })} position={[0.52, 0.43, 0.12]} rotation-x={Math.PI / 2} />
            {[0, 1, 2].map((i) => (
              <mesh key={i} geometry={roundedBox(0.34, 0.24, 0.3, 0.014, 2)} material={mat(shade(KRAFT, -0.04 * i), { roughness: 0.9 })} position={[0.85 + 0.02 * i, 0.12 + i * 0.245, -0.05]} rotation-y={0.1 * i} castShadow receiveShadow />
            ))}
          </>
        )}
        {kind === 'atelier' && (
          <>
            <mesh geometry={roundedBox(0.36, 0.24, 0.26, 0.02, 3)} material={mat('#3a3f4a', { roughness: 0.45 })} position={[-0.3, 0.52, 0]} castShadow />
            <mesh geometry={roundedBox(0.3, 0.02, 0.2, 0.006, 2)} material={mat(INK)} position={[0.25, 0.41, 0.05]} rotation-y={-0.3} castShadow />
            <mesh geometry={roundedBox(0.28, 0.17, 0.012, 0.006, 2)} material={glow('#9fd7ff', 0.9)} position={[0.22, 0.5, -0.03]} rotation={[-0.25, -0.3, 0]} />
            <mesh geometry={roundedBox(0.42, 1.05, 0.42, 0.04, 4)} material={mat('#2c2f3a', { roughness: 0.4 })} position={[0.95, 0.525, -0.05]} castShadow receiveShadow />
            {[0.25, 0.45, 0.65, 0.85].map((y) => (
              <mesh key={y} geometry={roundedBox(0.34, 0.015, 0.01, 0.005, 1)} material={glow(accent, 1.6)} position={[0.95, y, 0.166]} />
            ))}
          </>
        )}
        {kind === 'studio' && (
          <>
            <mesh geometry={roundedBox(0.9, 0.7, 0.03, 0.05, 3)} material={mat('#f2e6d6', { roughness: 0.9 })} position={[0.0, 0.85, -0.3]} castShadow receiveShadow />
            <mesh geometry={roundedBox(0.07, 0.14, 0.012, 0.01, 2)} material={mat(INK)} position={[0.2, 0.47, 0.1]} rotation-x={-0.35} castShadow />
            {[0, 2.1, 4.2].map((a) => (
              <mesh key={a} geometry={capsule(0.008, 0.5, 6)} material={mat(INK)} position={[0.95 + Math.sin(a) * 0.1, 0.25, 0.1 + Math.cos(a) * 0.1]} rotation={[Math.cos(a) * 0.2, 0, -Math.sin(a) * 0.2]} />
            ))}
            <mesh geometry={capsule(0.008, 0.35, 6)} material={mat(INK)} position={[0.95, 0.65, 0.1]} />
            <mesh geometry={roundedBox(0.06, 0.12, 0.01, 0.008, 2)} material={mat(INK)} position={[0.95, 0.86, 0.12]} castShadow />
          </>
        )}
      </Static>
      {kind === 'studio' && (
        <mesh geometry={torus(0.13, 0.016, Math.PI * 2, 10, 40)} position={[0.95, 0.86, 0.1]}>
          <meshBasicMaterial color={new THREE.Color('#fff2dc').multiplyScalar(1.8)} toneMapped={false} />
        </mesh>
      )}
      {kind === 'atelier' && (
        <mesh geometry={sphere(8)} position={[0.85, 0.95, 0.17]} scale={0.012}>
          <meshBasicMaterial ref={blink} color="#7cffb2" toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}

export function Mugs({ world }: { world: World }) {
  return (
    <>
      {world.allDesks.map((d) => (
        <primitive key={d.def.id} object={d.mug.object} />
      ))}
    </>
  );
}

