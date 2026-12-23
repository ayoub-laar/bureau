import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Fusionne les maillages statiques enfants directs d'un groupe, par matière :
 * beaucoup moins d'appels de dessin, même rendu. Les pièces animées restent à part.
 */
export function mergeStaticChildren(group: THREE.Object3D, keep: Set<THREE.Object3D> = new Set()) {
  const byMat = new Map<THREE.Material, { geos: THREE.BufferGeometry[]; cast: boolean }>();
  const remove: THREE.Mesh[] = [];
  for (const child of group.children) {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh || keep.has(mesh) || mesh.children.length || Array.isArray(mesh.material)) continue;
    mesh.updateMatrix();
    let g = mesh.geometry.clone();
    g.applyMatrix4(mesh.matrix);
    // Uniformise les attributs pour la fusion.
    if (g.index) g = g.toNonIndexed();
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((g.attributes.position!.count) * 2), 2));
    const entry = byMat.get(mesh.material) ?? { geos: [], cast: false };
    entry.geos.push(g);
    entry.cast ||= mesh.castShadow;
    byMat.set(mesh.material, entry);
    remove.push(mesh);
  }
  for (const m of remove) group.remove(m);
  for (const [material, { geos, cast }] of byMat) {
    const merged = geos.length === 1 ? geos[0]! : mergeGeometries(geos, false);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
}
