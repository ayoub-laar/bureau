import * as THREE from 'three';
import { lathe, torus } from '../util/geometry.ts';
import { mat } from '../util/materials.ts';

/** Tasse : corps tourné, anse en tore, café visible quand elle est pleine. */
export function buildMug(color: string, accent: string) {
  const g = new THREE.Group();
  g.name = 'mug';
  const body = new THREE.Mesh(
    lathe('mug-body', [
      [0, 0],
      [0.03, 0],
      [0.034, 0.008],
      [0.035, 0.07],
      [0.031, 0.072],
      [0.029, 0.012],
      [0, 0.012],
    ]),
    mat(color, { roughness: 0.45 }),
  );
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);
  const band = new THREE.Mesh(torus(0.0352, 0.004, Math.PI * 2, 6, 28), mat(accent, { roughness: 0.5 }));
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.045;
  g.add(band);
  const handle = new THREE.Mesh(torus(0.019, 0.0055, Math.PI * 1.25, 8, 16), mat(color, { roughness: 0.45 }));
  handle.position.set(0.036, 0.038, 0);
  handle.rotation.z = -Math.PI * 0.62;
  handle.castShadow = true;
  g.add(handle);
  const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.029, 24), mat('#4a2a18', { roughness: 0.25 }));
  coffee.rotation.x = -Math.PI / 2;
  coffee.visible = false;
  coffee.name = 'coffee';
  g.add(coffee);
  return { object: g, coffee };
}
