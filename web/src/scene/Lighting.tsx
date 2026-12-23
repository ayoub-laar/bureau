import { useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import type { LightingState } from './timeOfDay.ts';
import type { Ambience } from './world/world.ts';

const MOON_DIR = new THREE.Vector3(0.55, 0.75, -0.9).normalize();
const MOON_COLOR = new THREE.Color('#8fa6ff');
const CRISIS_SKY = new THREE.Color('#ff4a3d');
const CRISIS_BG = new THREE.Color('#2a0c10');

/**
 * Une seule lumière principale avec ombres douces (soleil le jour, lune la nuit),
 * une lumière d'ambiance, et un environnement doux généré sur place (aucun fichier HDR).
 */
export function Lighting({ lighting, shadowSize, ambience }: { lighting: React.RefObject<LightingState>; shadowSize: number; ambience?: Ambience }) {
  const key = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const scene = useThree((s) => s.scene);
  const dir = useRef(new THREE.Vector3());
  const col = useRef(new THREE.Color());

  useFrame(() => {
    const l = lighting.current;
    if (!l || !key.current || !hemi.current) return;
    dir.current.copy(MOON_DIR).lerp(l.sunDir, THREE.MathUtils.smoothstep(l.day, 0.05, 0.5)).normalize();
    key.current.position.copy(dir.current).multiplyScalar(14);
    col.current.copy(MOON_COLOR).lerp(l.sunColor, Math.min(1, l.day * 1.5));
    key.current.color.copy(col.current).lerp(CRISIS_SKY, 0.45 * (ambience?.crisis.value ?? 0));
    // Crise : l'ambiance vire au rouge. Pause : la lumière baisse.
    const crisis = ambience?.crisis.value ?? 0;
    const dim = ambience?.dim.value ?? 0;
    key.current.intensity = (l.sunIntensity + l.moonIntensity) * (1 - 0.3 * dim) * (1 - 0.5 * crisis);
    hemi.current.color.copy(l.hemiSky).lerp(CRISIS_SKY, 0.7 * crisis);
    hemi.current.groundColor.copy(l.hemiGround);
    hemi.current.intensity = l.hemiIntensity * (1 - 0.4 * dim);
    scene.environmentIntensity = l.envIntensity * (1 - 0.35 * dim);
    if (scene.background instanceof THREE.Color) scene.background.copy(l.background).lerp(CRISIS_BG, 0.6 * crisis);
  });

  return (
    <>
      <color attach="background" args={['#0b0e1a']} />
      <hemisphereLight ref={hemi} args={['#36406e', '#2b1f24', 0.5]} />
      <directionalLight
        ref={key}
        castShadow
        position={[3, 6, -5]}
        intensity={1}
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.025}
        shadow-radius={5}
        shadow-camera-left={-6.9}
        shadow-camera-right={6.9}
        shadow-camera-top={6.9}
        shadow-camera-bottom={-6.9}
        shadow-camera-near={0.5}
        shadow-camera-far={34}
      />
      <Environment resolution={64} frames={1}>
        <Lightformer form="rect" intensity={1.4} color="#ffe3c2" position={[0, 5, 0]} rotation-x={Math.PI / 2} scale={[8, 8, 1]} />
        <Lightformer form="rect" intensity={0.8} color="#b9ccff" position={[0, 2, -6]} scale={[6, 3, 1]} />
        <Lightformer form="rect" intensity={0.5} color="#ffd6a8" position={[6, 2, 3]} rotation-y={-Math.PI / 2} scale={[6, 3, 1]} />
        <Lightformer form="rect" intensity={0.25} color="#ffffff" position={[-6, 2, 3]} rotation-y={Math.PI / 2} scale={[6, 3, 1]} />
      </Environment>
    </>
  );
}
