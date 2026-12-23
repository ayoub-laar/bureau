import * as THREE from 'three';

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const saturate = (v: number) => clamp(v, 0, 1);

export function smoothstep(e0: number, e1: number, x: number) {
  const t = saturate((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

export const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
export const easeInOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
export const easeInCubic = (t: number) => t * t * t;

/** Amortissement exponentiel indépendant du framerate (lambda ~ 1/constante de temps). */
export const damp = (current: number, target: number, lambda: number, dt: number) =>
  lerp(current, target, 1 - Math.exp(-lambda * dt));

export function dampVec3(v: THREE.Vector3, target: THREE.Vector3, lambda: number, dt: number) {
  const t = 1 - Math.exp(-lambda * dt);
  v.x += (target.x - v.x) * t;
  v.y += (target.y - v.y) * t;
  v.z += (target.z - v.z) * t;
  return v;
}

export function wrapAngle(a: number) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export const dampAngle = (current: number, target: number, lambda: number, dt: number) =>
  current + wrapAngle(target - current) * (1 - Math.exp(-lambda * dt));

/** Ressort critique (position + vitesse) : mouvements doux, sans à-coup. */
export class Spring {
  value: number;
  velocity = 0;
  constructor(v = 0) {
    this.value = v;
  }
  update(target: number, omega: number, dt: number) {
    // Intégration exacte d'un ressort critique (Ryan Juckett).
    const x = this.value - target;
    const exp = Math.exp(-omega * dt);
    const temp = (this.velocity + omega * x) * dt;
    this.velocity = (this.velocity - omega * temp) * exp;
    this.value = target + (x + temp) * exp;
    return this.value;
  }
  snap(v: number) {
    this.value = v;
    this.velocity = 0;
  }
}

export class SpringVec3 {
  x = new Spring();
  y = new Spring();
  z = new Spring();
  out = new THREE.Vector3();
  constructor(v?: THREE.Vector3) {
    if (v) this.snap(v);
  }
  update(target: THREE.Vector3, omega: number, dt: number) {
    this.out.set(
      this.x.update(target.x, omega, dt),
      this.y.update(target.y, omega, dt),
      this.z.update(target.z, omega, dt),
    );
    return this.out;
  }
  snap(v: THREE.Vector3) {
    this.x.snap(v.x);
    this.y.snap(v.y);
    this.z.snap(v.z);
    this.out.copy(v);
  }
}

/** Générateur pseudo-aléatoire déterministe (mulberry32). */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Bruit 1D lisse et déterministe (somme de sinus incommensurables). */
export function smoothNoise(t: number, seed: number) {
  const s = seed * 0.0001;
  return (
    Math.sin(t * 1.0 + s * 13.1) * 0.5 +
    Math.sin(t * 2.31 + s * 7.7) * 0.3 +
    Math.sin(t * 4.13 + s * 3.3) * 0.2
  );
}

export const UP = new THREE.Vector3(0, 1, 0);

export function yawToQuat(yaw: number, out = new THREE.Quaternion()) {
  return out.setFromAxisAngle(UP, yaw);
}

/** Direction avant (+Z local) pour un lacet donné. */
export function forwardFromYaw(yaw: number, out = new THREE.Vector3()) {
  return out.set(Math.sin(yaw), 0, Math.cos(yaw));
}

export function yawFromDir(x: number, z: number) {
  return Math.atan2(x, z);
}
