import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BoardTarget } from './BoardTarget.tsx';
import { useBureau } from '../../store.ts';
import { mat } from '../util/materials.ts';
import { roundedBox } from '../util/geometry.ts';
import { DESK_SIZE, FLOOR, MEETING_TABLE, PARAPHEUR } from '../world/plan.ts';
import type { World } from '../world/world.ts';

const colors = ['#ffc054', '#f28168', '#50c7b1', '#9d9cf9'];

/** Une seule pile instanciée pour tous les bureaux, y compris le parapheur. */
export function Paperwork({ world }: { world: World }) {
  const covers = useRef<THREE.InstancedMesh>(null);
  const pages = useRef<THREE.InstancedMesh>(null);
  const tab = useRef<THREE.InstancedMesh>(null);
  const folder = useRef<THREE.Group>(null);
  const last = useRef('');
  const methods = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 360;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return { texture, ctx: canvas.getContext('2d')!, skills: null as World['pages'] | null };
  }, []);
  useEffect(() => () => methods.texture.dispose(), [methods]);

  useFrame(() => {
    const hand = world.deliveryHand;
    folder.current!.visible = !!hand;
    if (hand) {
      hand.getWorldPosition(folder.current!.position);
      hand.getWorldQuaternion(folder.current!.quaternion);
    }
    if (methods.skills !== world.pages) {
      methods.skills = world.pages;
      const c = methods.ctx;
      c.fillStyle = '#795443';
      c.fillRect(0, 0, 1200, 360);
      c.fillStyle = '#fff3ce';
      c.font = '800 70px Nunito, system-ui';
      c.fillText('Nos façons de faire', 36, 76);
      const width = Math.min(196, 1140 / world.pages.length);
      world.pages.forEach((s, i) => {
        c.save();
        c.translate((1200 - width * world.pages.length) / 2 + width * i + width / 2, 222);
        c.rotate(i % 2 ? 0.045 : -0.035);
        c.fillStyle = '#412b31';
        c.fillRect(-width * 0.44 + 5, -103, width * 0.88, 216);
        c.fillStyle = '#fff8df';
        c.fillRect(-width * 0.44, -108, width * 0.88, 216);
        c.fillStyle = colors[i % 4]!;
        c.fillRect(-width * 0.18, -118, width * 0.36, 24);
        c.fillStyle = '#392d4e';
        c.font = 'bold 24px system-ui';
        c.textAlign = 'center';
        c.fillText(s.title, 0, -53, width * 0.8);
        c.font = '15px system-ui';
        s.content
          .match(/.{1,18}/gu)
          ?.slice(0, 6)
          .forEach((line, j) => c.fillText(line, 0, -21 + j * 20, width * 0.78));
        c.restore();
      });
      methods.texture.needsUpdate = true;
    }
    const sliding = [...world.handouts.values()].some((f) => world.journalTime - f.start < 1400);
    const key =
      world.pending +
      '/' +
      world.allDesks.map((d) => d.folders.length).join('/') +
      '/' +
      world.handouts.size +
      (sliding ? world.journalTime.toString() : '');
    if (last.current === key) return;
    last.current = key;
    const card = covers.current!,
      paper = pages.current!,
      lip = tab.current!;
    const temp = new THREE.Object3D();
    let n = 0;
    function stack(x: number, y: number, z: number, yaw: number, count: number, urgent = false) {
      const h = Math.min(0.048, 0.34 / count);
      for (let i = 0; i < count && n < 256; i++, n++) {
        temp.position.set(x, y + h * (i + 0.5), z);
        temp.rotation.y = yaw + ((i % 3) - 1) * 0.076;
        temp.scale.y = h / 0.048;
        temp.updateMatrix();
        paper.setMatrixAt(n, temp.matrix);
        temp.position.y += h * 0.39;
        temp.updateMatrix();
        card.setMatrixAt(n, temp.matrix);
        temp.translateX(0.064 * ((i % 3) - 1));
        temp.translateZ(-0.1);
        temp.updateMatrix();
        lip.setMatrixAt(n, temp.matrix);
        const color = new THREE.Color(urgent ? '#ff7556' : colors[i % 4]!);
        card.setColorAt(n, color);
        lip.setColorAt(n, color);
      }
    }
    stack(PARAPHEUR.x, PARAPHEUR.y + 0.03, PARAPHEUR.z, Math.PI / 2, world.pending, true);
    for (const desk of world.allDesks) {
      const p = desk.toWorld(-0.405, DESK_SIZE.height + 0.016, 0.112);
      stack(p.x, p.y, p.z, desk.def.yaw, desk.folders.filter((id) => !world.handouts.has(id)).length);
    }
    const offsets = new Map<number, number>();
    for (const { chair, start } of world.handouts.values()) {
      const point = world.meetingChairs[chair]?.def.work;
      if (!point) continue;
      const t = MEETING_TABLE;
      const x = THREE.MathUtils.clamp(point.x - t.x, -0.52, 0.52);
      const z = THREE.MathUtils.clamp(point.z - t.z, -0.27, 0.27);
      const k = THREE.MathUtils.smoothstep(world.journalTime - start, 260, 1340);
      const y = offsets.get(chair) ?? 0;
      stack(t.x - 0.52 + (x + 0.52) * k, t.height + y + 0.004, t.z + 0.08 + (z - 0.08) * k, point.yaw * k, 1);
      offsets.set(chair, y + 0.048);
    }
    for (const mesh of [card, paper, lip]) {
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  });
  const click = () => useBureau.getState().setRequestsOpen(true);
  return (
    <>
      <group ref={folder} visible={false}>
        <mesh position={[0, -0.07, 0]} geometry={roundedBox(0.19, 0.147, 0.014, 0.004, 2)} material={mat('#ffc054')} />
        <mesh position={[0.01, -0.07, 0]} geometry={roundedBox(0.18, 0.129, 0.01, 0.003, 2)} material={mat('#fff4d5')} />
      </group>
      <instancedMesh ref={pages} args={[roundedBox(0.268, 0.039, 0.18, 0.009, 2), mat('#fff4d5'), 256]} castShadow />
      <instancedMesh ref={covers} args={[roundedBox(0.29, 0.011, 0.2, 0.005, 2), mat('#ffffff'), 256]} />
      <instancedMesh ref={tab} args={[roundedBox(0.106, 0.012, 0.04, 0.005, 2), mat('#ffffff'), 256]} />
      <group onClick={click} position={[PARAPHEUR.x, PARAPHEUR.y, PARAPHEUR.z]}>
        <mesh geometry={roundedBox(0.33, 0.06, 0.6, 0.024, 3)} material={mat('#734661')} castShadow />
        <mesh position={[0.163, 0, 0]} geometry={roundedBox(0.02, 0.03, 0.17, 0.009, 2)} material={mat('#efc15f')} />
      </group>
      <BoardTarget board="methods">
        <group position={[0.9, 0.47, FLOOR.minZ + 0.035]}>
          <mesh geometry={roundedBox(1.86, 0.595, 0.052, 0.025, 3)} material={mat('#deab71')} castShadow />
          <mesh position-z={0.027}>
            <planeGeometry args={[1.8, 0.54]} />
            <meshStandardMaterial map={methods.texture} emissiveMap={methods.texture} emissive="#ffffff" emissiveIntensity={0.26} />
          </mesh>
        </group>
      </BoardTarget>
    </>
  );
}
