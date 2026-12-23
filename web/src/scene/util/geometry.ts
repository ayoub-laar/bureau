import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/**
 * Formes arrondies partout : aucune arête vive, aucun cube.
 * Les géométries sont mises en cache et partagées.
 */
const cache = new Map<string, THREE.BufferGeometry>();

function cached<T extends THREE.BufferGeometry>(key: string, make: () => T): T {
  let g = cache.get(key) as T | undefined;
  if (!g) {
    g = make();
    cache.set(key, g);
  }
  return g;
}

export const sphere = (seg = 24) =>
  cached(`sphere|${seg}`, () => new THREE.SphereGeometry(1, seg, Math.round(seg * 0.7)));

export const capsule = (radius: number, length: number, radial = 16) =>
  cached(`capsule|${radius}|${length}|${radial}`, () => new THREE.CapsuleGeometry(radius, length, 6, radial, 1));

export const roundedBox = (w: number, h: number, d: number, r: number, seg = 3) =>
  cached(`rbox|${w}|${h}|${d}|${r}|${seg}`, () => {
    const rr = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4);
    return new RoundedBoxGeometry(w, h, d, seg, rr);
  });

export const torus = (radius: number, tube: number, arc = Math.PI * 2, radial = 10, tubular = 32) =>
  cached(`torus|${radius}|${tube}|${arc}|${radial}|${tubular}`, () =>
    new THREE.TorusGeometry(radius, tube, radial, tubular, arc),
  );

/** Cylindre aux arêtes arrondies (profil tourné). */
export const roundedCylinder = (radius: number, height: number, bevel: number, radial = 28) =>
  cached(`rcyl|${radius}|${height}|${bevel}|${radial}`, () => {
    const b = Math.min(bevel, radius * 0.95, height / 2 - 1e-4);
    const pts: THREE.Vector2[] = [new THREE.Vector2(0, -height / 2)];
    const steps = 5;
    for (let i = 0; i <= steps; i++) {
      const a = -Math.PI / 2 + (i / steps) * (Math.PI / 2);
      pts.push(new THREE.Vector2(radius - b + Math.cos(a) * b, -height / 2 + b + Math.sin(a) * b));
    }
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * (Math.PI / 2);
      pts.push(new THREE.Vector2(radius - b + Math.cos(a) * b, height / 2 - b + Math.sin(a) * b));
    }
    pts.push(new THREE.Vector2(0, height / 2));
    return new THREE.LatheGeometry(pts, radial);
  });

/** Profil tourné et lissé (corps, tasses, abat-jour…). */
export function lathe(key: string, profile: [number, number][], radial = 28, smooth = 6) {
  return cached(`lathe|${key}|${radial}`, () => {
    const curve = new THREE.SplineCurve(profile.map(([r, y]) => new THREE.Vector2(r, y)));
    const pts = curve.getPoints(profile.length * smooth);
    pts[0]!.x = Math.max(0, pts[0]!.x);
    return new THREE.LatheGeometry(pts, radial);
  });
}

/** Rectangle aux coins arrondis, pour extrusions biseautées. */
export function roundedRectShape(w: number, h: number, r: number, x = -w / 2, y = -h / 2) {
  const s = new THREE.Shape();
  roundedRectPath(s, x, y, w, h, r);
  return s;
}

export function roundedRectPath(p: THREE.Path, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  p.moveTo(x + rr, y);
  p.lineTo(x + w - rr, y);
  p.quadraticCurveTo(x + w, y, x + w, y + rr);
  p.lineTo(x + w, y + h - rr);
  p.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  p.lineTo(x + rr, y + h);
  p.quadraticCurveTo(x, y + h, x, y + h - rr);
  p.lineTo(x, y + rr);
  p.quadraticCurveTo(x, y, x + rr, y);
  return p;
}

/** Plaque extrudée et biseautée (sol, murs, plateaux). Profondeur le long de +Z local. */
export function beveledSlab(
  key: string,
  shape: THREE.Shape,
  depth: number,
  bevel: number,
  curveSegments = 10,
) {
  return cached(`slab|${key}`, () => {
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(1e-4, depth - bevel * 2),
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelOffset: -bevel,
      bevelSegments: 4,
      curveSegments,
      steps: 1,
    });
    g.translate(0, 0, bevel);
    g.computeVertexNormals();
    return g;
  });
}
