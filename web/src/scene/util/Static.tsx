import { useLayoutEffect, useRef, type ReactNode } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Décor fixe : à l'affichage, tous les maillages du groupe sont fusionnés par matière
 * (et par ombre portée). Des dizaines d'objets deviennent quelques appels de dessin.
 * À n'utiliser que pour ce qui ne bouge jamais.
 */
export function Static({ children, ...props }: { children: ReactNode } & Record<string, unknown>) {
  const ref = useRef<THREE.Group>(null);
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root || root.userData.merged) return;
    root.updateWorldMatrix(true, true);
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const buckets = new Map<string, { material: THREE.Material; cast: boolean; geos: THREE.BufferGeometry[] }>();
    const meshes: THREE.Mesh[] = [];
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && !Array.isArray(m.material)) meshes.push(m);
    });
    for (const m of meshes) {
      const rel = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
      let g = m.geometry.clone().applyMatrix4(rel);
      if (g.index) g = g.toNonIndexed();
      for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position!.count * 2), 2));
      const mat = m.material as THREE.Material;
      const key = `${mat.uuid}|${m.castShadow}`;
      const b = buckets.get(key) ?? { material: mat, cast: m.castShadow, geos: [] };
      b.geos.push(g);
      buckets.set(key, b);
      m.visible = false;
    }
    for (const { material, cast, geos } of buckets.values()) {
      const merged = geos.length === 1 ? geos[0]! : mergeGeometries(geos, false);
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, material);
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      mesh.userData.mergedStatic = true;
      root.add(mesh);
    }
    root.userData.merged = true;
  }, []);
  return (
    <group ref={ref} {...props}>
      {children}
    </group>
  );
}
