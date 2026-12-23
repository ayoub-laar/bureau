import { BoardTarget } from './props/BoardTarget.tsx';
import { Paperwork } from './props/Paperwork.tsx';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { FontLoader } from 'three/addons/loaders/FontLoader.js';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';
import fontData from '../assets/fredoka-600.typeface.json';
import {
  CLOCK,
  COFFEE_TABLE,
  doorTravel,
  ELEVATOR,
  FLOOR,
  GOAL_BOARD,
  LEAF_GAP,
  MEETING_BOARD,
  PARTITIONS,
  ROOMS,
  SIGN,
  TROPHY_SHELF,
  WINDOWS,
  type PartitionDef,
  type WindowDef,
} from './world/plan.ts';
import type { Door, World } from './world/world.ts';
import { beveledSlab, capsule, roundedBox, roundedCylinder, roundedRectPath, roundedRectShape, sphere } from './util/geometry.ts';
import { glow, mat } from './util/materials.ts';
import { makeTileTexture, makeWoodTexture } from './util/textures.ts';
import { Static } from './util/Static.tsx';
import type { LightingState } from './timeOfDay.ts';

const PALETTE = {
  wall: '#efe4d5',
  wallCut: '#dccdb9',
  wainscot: '#d7b99a',
  trim: '#f6efe5',
  floorSide: '#8c5f3f',
  doorMetal: '#cbb999',
  frame: '#5b5470',
};

const T = FLOOR.wallThickness;
const H = FLOOR.wallHeight;

function Floor() {
  const { geo, top, side } = useMemo(() => {
    const w = FLOOR.maxX - FLOOR.minX + T + 0.12;
    const d = FLOOR.maxZ - FLOOR.minZ + T + 0.12;
    const shape = roundedRectShape(w, d, 0.26, FLOOR.minX - T, -(FLOOR.maxZ + 0.12));
    const geo = beveledSlab('office-floor', shape, FLOOR.floorThickness, 0.05, 16);
    const tex = makeWoodTexture('#c08d5e');
    tex.repeat.set(0.55, 0.55);
    const top = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.78, color: '#ffffff' });
    const side = mat(PALETTE.floorSide, { roughness: 0.9 });
    return { geo, top, side };
  }, []);
  return <mesh geometry={geo} material={[top, side]} rotation-x={-Math.PI / 2} position-y={-FLOOR.floorThickness} receiveShadow />;
}

/** Sols propres à chaque pièce : moquette pour la direction et la réunion, carrelage à la cafétéria. */
function RoomFloors() {
  const tiles = useMemo(() => {
    const t = makeTileTexture();
    t.repeat.set(1.6, 1.6);
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, color: '#ffffff' });
  }, []);
  return (
    <Static>
      {ROOMS.filter((r) => r.floor !== 'bois').map((r) => {
        const inset = 0.03;
        const w = r.maxX - r.minX - inset * 2;
        const d = r.maxZ - r.minZ - inset * 2;
        const geo = beveledSlab(`sol-${r.id}`, roundedRectShape(w, d, 0.06), 0.012, 0.004, 8);
        const material = r.floor === 'carrelage' ? tiles : mat(r.id === 'direction' ? '#a98d7a' : '#8e98ad', { roughness: 0.98 });
        return (
          <mesh
            key={r.id}
            geometry={geo}
            material={material}
            rotation-x={-Math.PI / 2}
            position={[(r.minX + r.maxX) / 2, 0.0, (r.minZ + r.maxZ) / 2]}
            receiveShadow
          />
        );
      })}
    </Static>
  );
}

interface Notch {
  from: number;
  to: number;
  height: number;
}

/** Mur extérieur biseauté, avec fenêtres (trous) et ouvertures au ras du sol (encoches). */
function wallShape(from: number, to: number, notches: Notch[], holes: { center: number; width: number; y: number; height: number }[]) {
  const r = 0.06;
  const s = new THREE.Shape();
  s.moveTo(from + r, 0);
  for (const n of [...notches].sort((a, b) => a.from - b.from)) {
    const rr = 0.1;
    s.lineTo(n.from, 0);
    s.lineTo(n.from, n.height - rr);
    s.quadraticCurveTo(n.from, n.height, n.from + rr, n.height);
    s.lineTo(n.to - rr, n.height);
    s.quadraticCurveTo(n.to, n.height, n.to, n.height - rr);
    s.lineTo(n.to, 0);
  }
  s.lineTo(to - r, 0);
  s.quadraticCurveTo(to, 0, to, r);
  s.lineTo(to, H - r);
  s.quadraticCurveTo(to, H, to - r, H);
  s.lineTo(from + r, H);
  s.quadraticCurveTo(from, H, from, H - r);
  s.lineTo(from, r);
  s.quadraticCurveTo(from, 0, from + r, 0);
  for (const h of holes) {
    const p = new THREE.Path();
    roundedRectPath(p, h.center - h.width / 2, h.y - h.height / 2, h.width, h.height, 0.12);
    s.holes.push(p);
  }
  return s;
}

function ExteriorWalls() {
  const { back, left } = useMemo(() => {
    const backHoles = WINDOWS.filter((w) => w.wall === 'back');
    const leftHoles = WINDOWS.filter((w) => w.wall === 'left');
    const back = beveledSlab('mur-fond', wallShape(FLOOR.minX - T, FLOOR.maxX, [], backHoles), T, 0.035, 14);
    const left = beveledSlab(
      'mur-gauche',
      wallShape(
        FLOOR.minZ - T,
        FLOOR.maxZ,
        [{ from: ELEVATOR.z - ELEVATOR.width / 2, to: ELEVATOR.z + ELEVATOR.width / 2, height: ELEVATOR.height }],
        leftHoles,
      ),
      T,
      0.035,
      14,
    );
    return { back, left };
  }, []);
  const materials = [mat(PALETTE.wall, { roughness: 0.92 }), mat(PALETTE.wallCut, { roughness: 0.92 })];
  return (
    <group>
      <mesh geometry={back} material={materials} position={[0, 0, FLOOR.minZ - T]} castShadow receiveShadow />
      <mesh geometry={left} material={materials} position={[FLOOR.minX, 0, 0]} rotation-y={-Math.PI / 2} castShadow receiveShadow />
    </group>
  );
}

/** Soubassement et plinthes, sans couvrir l'ascenseur. */
function WallTrim() {
  const wain = mat(PALETTE.wainscot, { roughness: 0.9 });
  const trim = mat(PALETTE.trim, { roughness: 0.8 });
  const wh = 0.46;
  const back: [number, number][] = [[FLOOR.minX, FLOOR.maxX]];
  const left: [number, number][] = [
    [FLOOR.minZ, ELEVATOR.z - ELEVATOR.width / 2 - 0.08],
    [ELEVATOR.z + ELEVATOR.width / 2 + 0.08, FLOOR.maxZ],
  ];
  return (
    <Static>
      {back.map(([a, b], i) => (
        <group key={`b${i}`}>
          <mesh geometry={roundedBox(b - a, wh, 0.03, 0.012, 2)} material={wain} position={[(a + b) / 2, wh / 2, FLOOR.minZ + 0.015]} receiveShadow />
          <mesh geometry={roundedBox(b - a, 0.035, 0.045, 0.015, 2)} material={trim} position={[(a + b) / 2, wh + 0.012, FLOOR.minZ + 0.022]} receiveShadow castShadow />
        </group>
      ))}
      {left.map(([a, b], i) => (
        <group key={`l${i}`}>
          <mesh geometry={roundedBox(0.03, wh, b - a, 0.012, 2)} material={wain} position={[FLOOR.minX + 0.015, wh / 2, (a + b) / 2]} receiveShadow />
          <mesh geometry={roundedBox(0.045, 0.035, b - a, 0.015, 2)} material={trim} position={[FLOOR.minX + 0.022, wh + 0.012, (a + b) / 2]} receiveShadow castShadow />
        </group>
      ))}
    </Static>
  );
}

const skyVertex = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

const skyFragment = /* glsl */ `
  uniform vec3 uTop;
  uniform vec3 uBottom;
  uniform float uStars;
  uniform float uCity;
  uniform float uDay;
  uniform float uTime;
  uniform float uPlane;
  uniform float uAxisX;
  uniform vec2 uCenter;
  uniform vec2 uSize;
  varying vec3 vWorld;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  void main() {
    // Vue en profondeur à travers la fenêtre (parallaxe), sans géométrie hors du mur.
    vec3 ray = normalize(vWorld - cameraPosition);
    float along = mix(ray.z, ray.x, uAxisX);
    float start = mix(vWorld.z, vWorld.x, uAxisX);
    float t = (uPlane - start) / min(along, -0.05);
    vec3 hit = vWorld + ray * t;
    vec2 hp = vec2(mix(hit.x, -hit.z, uAxisX), hit.y);
    vec2 vUv = (hp - uCenter) / uSize + 0.5;
    vec3 col = mix(uBottom, uTop, smoothstep(0.0, 1.0, vUv.y));
    vec2 sp = vUv * vec2(70.0, 34.0);
    vec2 cell = floor(sp);
    float h = hash(cell);
    vec2 f = fract(sp) - 0.5 - (vec2(hash(cell + 3.1), hash(cell + 7.7)) - 0.5) * 0.6;
    float star = step(0.93, h) * smoothstep(0.09, 0.0, length(f)) * (0.6 + 0.4 * sin(uTime * (1.0 + h * 3.0) + h * 40.0));
    col += vec3(1.0, 0.95, 0.85) * star * uStars * smoothstep(0.35, 0.8, vUv.y);
    float bx = floor(vUv.x * 26.0);
    float bh = 0.12 + hash(vec2(bx, 2.0 + uAxisX)) * 0.26;
    float building = step(vUv.y, bh);
    vec3 bcol = mix(vec3(0.07, 0.08, 0.15), mix(uBottom, uTop, 0.35) * 0.82, uDay);
    vec2 wp = vec2(vUv.x * 26.0 * 4.0, vUv.y * 60.0);
    vec2 wc = floor(wp);
    vec2 wf = fract(wp);
    float lit = step(0.8, hash(wc + bx)) * step(0.25, wf.x) * step(wf.x, 0.75) * step(0.3, wf.y) * step(wf.y, 0.75);
    lit *= step(vUv.y, bh - 0.02);
    bcol += vec3(1.0, 0.78, 0.45) * lit * uCity * 0.9;
    col = mix(col, bcol, building);
    gl_FragColor = vec4(col, 1.0);
  }
`;

function WindowView({ def, lighting }: { def: WindowDef; lighting: React.RefObject<LightingState> }) {
  const onLeft = def.wall === 'left';
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: skyVertex,
        fragmentShader: skyFragment,
        uniforms: {
          uTop: { value: new THREE.Color() },
          uBottom: { value: new THREE.Color() },
          uStars: { value: 0 },
          uCity: { value: 0 },
          uDay: { value: 0 },
          uTime: { value: 0 },
          uPlane: { value: (onLeft ? FLOOR.minX : FLOOR.minZ) - T - 1.2 },
          uAxisX: { value: onLeft ? 1 : 0 },
          uCenter: { value: new THREE.Vector2(onLeft ? -def.center : def.center, def.y - 0.1) },
          uSize: { value: new THREE.Vector2(def.width * 2.6, def.height * 2.6) },
        },
        toneMapped: false,
      }),
    [def, onLeft],
  );
  useFrame((state) => {
    const l = lighting.current;
    if (!l) return;
    const u = material.uniforms;
    (u.uTop!.value as THREE.Color).copy(l.skyTop);
    (u.uBottom!.value as THREE.Color).copy(l.skyBottom);
    u.uStars!.value = l.stars;
    u.uCity!.value = l.cityLights;
    u.uDay!.value = l.day;
    u.uTime!.value = state.clock.elapsedTime;
  });
  const frameMat = mat(PALETTE.trim, { roughness: 0.6 });
  const w = def.width;
  const h = def.height;
  const frameGeo = useMemo(() => {
    const outer = roundedRectShape(w + 0.08, h + 0.08, 0.15);
    const inner = new THREE.Path();
    roundedRectPath(inner, -w / 2 + 0.03, -h / 2 + 0.03, w - 0.06, h - 0.06, 0.1);
    outer.holes.push(inner);
    return beveledSlab(`cadre-${w}-${h}`, outer, 0.05, 0.015, 14);
  }, [w, h]);
  const position: [number, number, number] = onLeft ? [FLOOR.minX, def.y, def.center] : [def.center, def.y, FLOOR.minZ];
  return (
    <group position={position} rotation-y={onLeft ? Math.PI / 2 : 0}>
      <mesh position={[0, 0, -T / 2]} material={material}>
        <planeGeometry args={[w + 0.02, h + 0.02]} />
      </mesh>
      <Static>
        <mesh geometry={frameGeo} material={frameMat} position={[0, 0, -0.04]} castShadow receiveShadow />
        <mesh geometry={roundedBox(0.035, h - 0.04, 0.035, 0.012, 2)} material={frameMat} position={[0, 0, -T / 2]} castShadow />
        <mesh geometry={roundedBox(w - 0.04, 0.03, 0.03, 0.01, 2)} material={frameMat} position={[0, h * 0.18, -T / 2]} castShadow />
        <mesh geometry={roundedBox(w + 0.16, 0.035, 0.12, 0.015, 3)} material={frameMat} position={[0, -h / 2 - 0.03, 0.04]} castShadow receiveShadow />
      </Static>
    </group>
  );
}

/** Enseigne : le nom de la company en lettres 3D sur le mur du fond. */
function Sign({ text, color }: { text: string; color: string }) {
  const { geo, width } = useMemo(() => {
    const font = new FontLoader().parse(fontData as never);
    const g = new TextGeometry(text, {
      font,
      size: 0.2,
      depth: 0.035,
      curveSegments: 10,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.008,
      bevelSegments: 4,
    });
    g.computeBoundingBox();
    const bb = g.boundingBox!;
    const width = bb.max.x - bb.min.x;
    g.translate(-(bb.min.x + width / 2), -(bb.min.y + (bb.max.y - bb.min.y) / 2), 0);
    return { geo: g, width };
  }, [text]);
  const face = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.25),
        emissive: new THREE.Color(color),
        emissiveIntensity: 0.45,
        roughness: 0.55,
      }),
    [color],
  );
  const glowStrip = useMemo(() => glow(color, 1.5), [color]);
  return (
    <group position={[SIGN.x, SIGN.y, SIGN.z + 0.03]} scale={Math.min(1, 2.45 / (width + 0.3))}>
      <mesh geometry={geo} material={face} castShadow />
      <mesh geometry={roundedBox(width + 0.26, 0.36, 0.025, 0.08, 3)} material={mat('#2c2838', { roughness: 0.85 })} position={[0, 0, -0.02]} receiveShadow />
      <mesh geometry={roundedBox(width + 0.3, 0.4, 0.012, 0.1, 3)} material={glowStrip} position={[0, 0, -0.03]} />
    </group>
  );
}

/**
 * Ascenseur : cabine ouverte côté bureau (l'avatar est visible dès que les portes
 * s'ouvrent), éclairée de l'intérieur, couverte d'un toit vu du dessus.
 */
function Elevator({ world }: { world: World }) {
  const left = useRef<THREE.Mesh>(null);
  const right = useRef<THREE.Mesh>(null);
  const light = useRef<THREE.PointLight>(null);
  const arrow = useRef<THREE.Mesh>(null);
  const w = ELEVATOR.width;
  const h = ELEVATOR.height;
  const D = ELEVATOR.depth;
  const x0 = FLOOR.minX - T;
  const z = ELEVATOR.z;
  useFrame(() => {
    const o = THREE.MathUtils.clamp(world.elevatorOpen.value, 0, 1.05);
    const slide = (w / 2) * 0.96 * o;
    if (left.current) left.current.position.z = z - w / 4 - slide;
    if (right.current) right.current.position.z = z + w / 4 + slide;
    if (light.current) light.current.intensity = 0.35 + 1.1 * Math.min(1, o);
    if (arrow.current) arrow.current.visible = world.elevatorTarget > 0.5 || o > 0.05;
  });
  const cabin = mat('#efe2cf', { roughness: 0.8 });
  const outside = mat(PALETTE.wall, { roughness: 0.92 });
  const metal = mat(PALETTE.doorMetal, { roughness: 0.42, metalness: 0.35 });
  const frame = mat(PALETTE.frame, { roughness: 0.6 });
  return (
    <group>
      <Static>
        {/* Cabine : plancher, fond, côtés, plafond lumineux. Aucun panneau côté bureau. */}
        <mesh geometry={roundedBox(D - 0.02, 0.03, w + 0.12, 0.01, 2)} material={mat('#b98a63', { roughness: 0.8 })} position={[x0 - D / 2, 0.006, z]} receiveShadow />
        <mesh geometry={roundedBox(0.06, h + 0.06, w + 0.24, 0.025, 3)} material={cabin} position={[x0 - D + 0.03, (h + 0.06) / 2, z]} castShadow receiveShadow />
        {[-1, 1].map((s) => (
          <mesh key={s} geometry={roundedBox(D, h + 0.06, 0.06, 0.025, 3)} material={cabin} position={[x0 - D / 2, (h + 0.06) / 2, z + s * (w / 2 + 0.09)]} castShadow receiveShadow />
        ))}
        <mesh geometry={roundedBox(D + 0.08, 0.07, w + 0.3, 0.03, 3)} material={outside} position={[x0 - D / 2 - 0.01, h + 0.085, z]} castShadow receiveShadow />
        <mesh geometry={roundedBox(0.5, 0.012, 0.32, 0.005, 2)} material={glow('#ffe2b8', 1.5)} position={[x0 - D / 2, h + 0.045, z]} />
        <mesh geometry={roundedBox(0.02, 0.34, 0.5, 0.01, 2)} material={mat('#d6c3a5', { roughness: 0.5, metalness: 0.2 })} position={[x0 - D + 0.07, 0.62, z]} />
        <mesh geometry={capsule(0.012, 0.5, 8)} material={metal} position={[x0 - D + 0.1, 0.42, z]} rotation-x={Math.PI / 2} />
        {/* Encadrement, voyant, bouton d'appel */}
        <mesh geometry={roundedBox(0.05, 0.06, w + 0.16, 0.025, 3)} material={frame} position={[FLOOR.minX + 0.01, h + 0.03, z]} castShadow />
        {[-1, 1].map((s) => (
          <mesh key={`f${s}`} geometry={roundedBox(0.05, h + 0.03, 0.06, 0.025, 3)} material={frame} position={[FLOOR.minX + 0.01, (h + 0.03) / 2, z + s * (w / 2 + 0.05)]} castShadow />
        ))}
        <mesh geometry={roundedBox(0.03, 0.09, 0.2, 0.03, 3)} material={mat('#2c2838', { roughness: 0.6 })} position={[FLOOR.minX + 0.02, h + 0.16, z]} />
        <mesh geometry={roundedBox(0.025, 0.12, 0.07, 0.025, 3)} material={frame} position={[FLOOR.minX + 0.015, 0.6, z + w / 2 + 0.17]} />
        <mesh geometry={sphere(12)} material={glow('#ffd28a', 1.4)} position={[FLOOR.minX + 0.03, 0.6, z + w / 2 + 0.17]} scale={0.014} />
      </Static>
      <pointLight ref={light} color="#ffd9a8" intensity={0.35} distance={1.8} decay={2} position={[x0 - D / 2 + 0.1, h - 0.1, z]} />
      <mesh ref={left} geometry={roundedBox(0.04, h - 0.02, w / 2, 0.015, 2)} material={metal} position={[FLOOR.minX - T / 2, h / 2, z - w / 4]} castShadow receiveShadow />
      <mesh ref={right} geometry={roundedBox(0.04, h - 0.02, w / 2, 0.015, 2)} material={metal} position={[FLOOR.minX - T / 2, h / 2, z + w / 4]} castShadow receiveShadow />
      <mesh ref={arrow} geometry={sphere(14)} material={glow('#ffcf7a', 2.2)} position={[FLOOR.minX + 0.04, h + 0.16, z]} scale={[0.01, 0.022, 0.022]} />
    </group>
  );
}

/** Cloison basse vitrée, avec sa porte battante quand il y en a une. */
function GlassPartition({ def, door }: { def: PartitionDef; door?: Door }) {
  const PH = FLOOR.partitionHeight;
  const frame = mat(PALETTE.frame, { roughness: 0.55 });
  const glass = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#dcecff',
        transparent: true,
        opacity: 0.16,
        roughness: 0.06,
        metalness: 0,
        depthWrite: false,
        envMapIntensity: 1.4,
      }),
    [],
  );
  const segs: [number, number][] = def.door
    ? [
        [def.from, def.door.center - def.door.width / 2],
        [def.door.center + def.door.width / 2, def.to],
      ]
    : [[def.from, def.to]];
  // Repère local : la cloison suit +X local, la normale est +Z local.
  const groupProps =
    def.along === 'x'
      ? { position: [0, 0, def.at] as [number, number, number], rotation: [0, 0, 0] as [number, number, number] }
      : { position: [def.at, 0, 0] as [number, number, number], rotation: [0, -Math.PI / 2, 0] as [number, number, number] };
  // Le long d'une cloison en Z, le X local va vers +Z monde, et le Z local vers -X monde.
  const d = def.door;
  const sideLocal = d ? (def.along === 'x' ? d.side : -d.side) : 0;
  const leaf = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!leaf.current || !door || !d) return;
    const o = THREE.MathUtils.clamp(door.open.value, 0, 1);
    leaf.current.position.x = d.center + d.slide * o * doorTravel(d);
  });
  const metal = mat(PALETTE.doorMetal, { roughness: 0.35, metalness: 0.5 });
  const leafH = PH - 0.09;
  return (
    <group {...groupProps}>
      <Static>
        {segs.map(([a, b], i) => {
          const len = b - a;
          const mid = (a + b) / 2;
          const posts = Math.max(1, Math.round(len / 1.1));
          return (
            <group key={i}>
              <mesh geometry={roundedBox(len, 0.1, 0.07, 0.025, 3)} material={frame} position={[mid, 0.05, 0]} castShadow receiveShadow />
              <mesh geometry={roundedBox(len, 0.05, 0.06, 0.02, 3)} material={frame} position={[mid, PH - 0.025, 0]} castShadow />
              <mesh geometry={roundedBox(len - 0.04, PH - 0.15, 0.014, 0.005, 1)} material={glass} position={[mid, 0.1 + (PH - 0.15) / 2, 0]} />
              {Array.from({ length: posts + 1 }, (_, k) => (
                <mesh key={k} geometry={roundedBox(0.05, PH, 0.06, 0.02, 3)} material={frame} position={[a + (len * k) / posts, PH / 2, 0]} castShadow />
              ))}
            </group>
          );
        })}
        {d && (
          <>
            <mesh geometry={roundedBox(d.width, 0.1, 0.06, 0.02, 3)} material={frame} position={[d.center, PH - 0.05, 0]} castShadow />
            {/* Rail du vantail coulissant, au-dessus de l'ouverture et du panneau fixe voisin. */}
            <mesh
              geometry={roundedBox(d.width + doorTravel(d) + 0.08, 0.045, 0.04, 0.016, 3)}
              material={frame}
              position={[d.center + (d.slide * doorTravel(d)) / 2, PH - 0.03, sideLocal * LEAF_GAP]}
              castShadow
            />
          </>
        )}
      </Static>
      {d && (
        <group ref={leaf} position={[d.center, 0, sideLocal * LEAF_GAP]}>
          <mesh geometry={roundedBox(d.width - 0.05, leafH - 0.1, 0.012, 0.005, 1)} material={glass} position={[0, 0.02 + leafH / 2, 0]} />
          <mesh geometry={roundedBox(d.width - 0.01, 0.045, 0.034, 0.015, 3)} material={frame} position={[0, 0.045, 0]} castShadow />
          <mesh geometry={roundedBox(d.width - 0.01, 0.04, 0.034, 0.015, 3)} material={frame} position={[0, 0.02 + leafH - 0.02, 0]} castShadow />
          {[-1, 1].map((k) => (
            <mesh key={k} geometry={roundedBox(0.04, leafH, 0.034, 0.015, 3)} material={frame} position={[(k * (d.width - 0.05)) / 2, 0.02 + leafH / 2, 0]} castShadow />
          ))}
          {/* Poignées verticales, des deux côtés, sur le bord que l'on tire. */}
          {[-1, 1].map((k) => (
            <mesh key={`h${k}`} geometry={capsule(0.011, 0.2, 8)} material={metal} position={[(-d.slide * (d.width - 0.16)) / 2, 0.56, k * 0.032]} />
          ))}
          {/* Galets du rail */}
          {[-1, 1].map((k) => (
            <mesh key={`g${k}`} geometry={roundedCylinder(0.018, 0.02, 0.006)} material={metal} position={[(k * (d.width - 0.2)) / 2, 0.02 + leafH + 0.012, 0]} rotation-x={Math.PI / 2} />
          ))}
        </group>
      )}
    </group>
  );
}

/** Horloge murale : elle donne l'heure de la scène (réelle ou rejouée). */
function Clock({ hourRef }: { hourRef: React.RefObject<number> }) {
  const hourHand = useRef<THREE.Group>(null);
  const minuteHand = useRef<THREE.Group>(null);
  useFrame(() => {
    const h = hourRef.current ?? 0;
    if (hourHand.current) hourHand.current.rotation.x = -((h % 12) / 12) * Math.PI * 2;
    if (minuteHand.current) minuteHand.current.rotation.x = -((h % 1) * Math.PI * 2);
  });
  const dark = mat('#2c2838', { roughness: 0.5 });
  return (
    <group position={[CLOCK.x, CLOCK.y, FLOOR.minZ + 0.02]} rotation-y={-Math.PI / 2}>
      <Static>
        <mesh geometry={roundedCylinder(0.17, 0.045, 0.02, 40)} material={mat('#3b3550', { roughness: 0.6 })} rotation-z={Math.PI / 2} position-x={0.02} castShadow />
        <mesh geometry={roundedCylinder(0.145, 0.02, 0.008, 40)} material={mat('#fbf5ea', { roughness: 0.7 })} rotation-z={Math.PI / 2} position-x={0.045} />
        {Array.from({ length: 12 }, (_, i) => {
          const a = (i / 12) * Math.PI * 2;
          return <mesh key={i} geometry={sphere(8)} material={dark} position={[0.058, Math.cos(a) * 0.115, Math.sin(a) * 0.115]} scale={i % 3 === 0 ? 0.011 : 0.006} />;
        })}
      </Static>
      <group ref={hourHand} position-x={0.062}>
        <mesh geometry={capsule(0.008, 0.06, 8)} material={dark} position-y={0.035} />
      </group>
      <group ref={minuteHand} position-x={0.068}>
        <mesh geometry={capsule(0.006, 0.095, 8)} material={dark} position-y={0.05} />
      </group>
      <mesh geometry={sphere(10)} material={mat('#ff7b54')} position-x={0.072} scale={0.012} />
    </group>
  );
}

/** Tableaux muraux : objectif (direction) et ordre du jour / décisions (réunion). */
function WallBoards({ world }: { world: World }) {
  const board = (def: typeof MEETING_BOARD, tex: THREE.CanvasTexture) => (
    <group position={[def.x, def.y, FLOOR.minZ + 0.02]}>
      <mesh geometry={roundedBox(def.width + 0.08, def.height + 0.08, 0.035, 0.03, 3)} material={mat('#3b3550', { roughness: 0.6 })} castShadow receiveShadow />
      <mesh position={[0, 0, 0.019]}>
        <planeGeometry args={[def.width, def.height]} />
        <meshStandardMaterial map={tex} roughness={0.85} emissive="#ffffff" emissiveMap={tex} emissiveIntensity={0.18} />
      </mesh>
    </group>
  );
  return (
    <group>
      <BoardTarget board="goal">{board(GOAL_BOARD, world.goalBoard.texture)}</BoardTarget>
      <BoardTarget board="meeting">{board(MEETING_BOARD, world.board.texture)}</BoardTarget>
    </group>
  );
}

/** Mur des trophées : chaque temps fort y laissera un trophée daté (étape 1). */
function TrophyWall() {
  const wood = mat('#d4ab80', { roughness: 0.6 });
  return (
    <Static position={[FLOOR.minX + 0.02, TROPHY_SHELF.y, TROPHY_SHELF.z]} rotation-y={Math.PI / 2}>
      <mesh geometry={roundedBox(TROPHY_SHELF.width + 0.12, 0.5, 0.02, 0.04, 3)} material={mat('#3b3550', { roughness: 0.7 })} position={[0, 0.12, 0]} receiveShadow />
      <mesh geometry={roundedBox(TROPHY_SHELF.width, 0.035, 0.16, 0.012, 3)} material={wood} position={[0, -0.12, 0.08]} castShadow receiveShadow />
      {[-0.34, 0, 0.34].map((x) => (
        <mesh key={x} geometry={roundedCylinder(0.06, 0.03, 0.01)} material={mat('#b9b0c6', { roughness: 0.5 })} position={[x, -0.09, 0.08]} />
      ))}
      <mesh geometry={roundedBox(0.42, 0.07, 0.01, 0.02, 2)} material={mat('#e8c06a', { roughness: 0.35, metalness: 0.5 })} position={[0, 0.3, 0.012]} />
    </Static>
  );
}

/** Le tapis d'un îlot n'apparaît qu'avec son premier poste occupé. */
function PodRug({ world, cz, children }: { world: World; cz: number; children: React.ReactNode }) {
  const g = useRef<THREE.Group>(null);
  useFrame(() => {
    if (!g.current) return;
    const k = Math.max(0, ...world.desks.filter((d) => Math.abs(d.def.z - cz) < 0.6).map((d) => d.appear));
    g.current.visible = k > 0.01;
  });
  return <group ref={g}>{children}</group>;
}

function Rugs({ world, accent }: { world: World; accent: string }) {
  const accentSoft = useMemo(() => {
    const c = new THREE.Color(accent);
    const hsl = { h: 0, s: 0, l: 0 };
    c.getHSL(hsl);
    return `#${new THREE.Color().setHSL(hsl.h, hsl.s * 0.45, 0.62).getHexString()}`;
  }, [accent]);
  const podRug = useMemo(() => beveledSlab('rug-pod', roundedRectShape(3.3, 2.7, 0.36), 0.014, 0.006, 16), []);
  const podInner = useMemo(() => beveledSlab('rug-pod-i', roundedRectShape(3.1, 2.5, 0.3), 0.016, 0.006, 16), []);
  const roundRug = useMemo(() => {
    const s = new THREE.Shape();
    s.absarc(0, 0, 0.62, 0, Math.PI * 2, false);
    return beveledSlab('rug-round', s, 0.014, 0.006, 40);
  }, []);
  const mat1 = mat(accentSoft, { roughness: 0.98 });
  const mat2 = mat('#f1e6d6', { roughness: 0.98 });
  return (
    <>
      {/* Hors du bloc fusionné : le tapis d'un îlot apparaît et disparaît avec ses postes. */}
      {world.plan.pods.map((cz) => (
        <PodRug key={cz} world={world} cz={cz}>
          <mesh geometry={podRug} material={mat1} rotation-x={-Math.PI / 2} position={[0, 0.001, cz]} receiveShadow />
          <mesh geometry={podInner} material={mat2} rotation-x={-Math.PI / 2} position={[0, 0.002, cz]} receiveShadow />
        </PodRug>
      ))}
    <Static>
      <mesh geometry={roundRug} material={mat('#c9a98a', { roughness: 0.98 })} rotation-x={-Math.PI / 2} position={[COFFEE_TABLE.x, 0.014, COFFEE_TABLE.z]} receiveShadow />
      <mesh geometry={beveledSlab('rug-entree', roundedRectShape(1.0, 0.7, 0.15), 0.014, 0.006, 12)} material={mat('#7a6a5c', { roughness: 0.98 })} rotation-x={-Math.PI / 2} position={[FLOOR.minX + 0.62, 0.001, ELEVATOR.z]} receiveShadow />
    </Static>
    </>
  );
}

export function Office({
  world,
  lighting,
  hourRef,
  companyName,
  accent,
}: {
  world: World;
  lighting: React.RefObject<LightingState>;
  hourRef: React.RefObject<number>;
  companyName: string;
  accent: string;
}) {
  const doors = new Map(world.doors.map((d) => [d.partition.id, d]));
  return (
    <group>
      <Floor />
      <RoomFloors />
      <ExteriorWalls />
      <WallTrim />
      {WINDOWS.map((w, i) => (
        <WindowView key={i} def={w} lighting={lighting} />
      ))}
      {PARTITIONS.map((p) => (
        <GlassPartition key={p.id} def={p} door={doors.get(p.id)} />
      ))}
      {companyName && <Sign text={companyName} color={accent} />}
      <Elevator world={world} />
      <Clock hourRef={hourRef} />
      <WallBoards world={world} />
      <TrophyWall />
      <Paperwork world={world} />
      <Rugs world={world} accent={accent} />
    </group>
  );
}
