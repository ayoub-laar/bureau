import * as THREE from 'three';
import { DIMS } from './rig.ts';
import { clamp, forwardFromYaw, smoothstep, wrapAngle } from '../util/math.ts';

/**
 * Marche procédurale aux pieds verrouillés : un pied en appui ne bouge jamais
 * dans le monde (aucune glisse). Le pas suivant est posé là où le corps sera.
 */
export interface FootState {
  side: 1 | -1;
  /** Position monde de la cheville, pied à plat. */
  pos: THREE.Vector3;
  yaw: number;
  /** Bascule talon/pointe (positif = talon levé). */
  pitch: number;
  planted: boolean;
  /** Fenêtre d'envol atteinte, en attente que l'autre pied soit posé. */
  pending: boolean;
  plantedTime: number;
  t: number;
  dur: number;
  from: THREE.Vector3;
  fromYaw: number;
  fromPitch: number;
  to: THREE.Vector3;
  toYaw: number;
  height: number;
  /** Cheville réellement rendue (après bascule). */
  ankle: THREE.Vector3;
}

export interface GaitParams {
  stanceHalf: number;
  stepHeight: number;
  /** Échelle de l'avatar (longueurs monde). */
  scale: number;
}

const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _home = new THREE.Vector3();
const _tmp = new THREE.Vector3();

export type StepListener = (foot: FootState) => void;

export class Gait {
  feet: [FootState, FootState];
  phase = 0;
  walking = false;
  /** Vitesse lissée utilisée pour la cadence. */
  cadenceSpeed = 0;
  onStep: StepListener | null = null;
  params: GaitParams;

  constructor(pos: THREE.Vector3, yaw: number, params: GaitParams) {
    this.params = params;
    const mk = (side: 1 | -1): FootState => {
      const p = this.homeFor(side, pos, yaw, new THREE.Vector3());
      return {
        side,
        pos: p.clone(),
        yaw: yaw + side * 0.08,
        pitch: 0,
        planted: true,
        pending: false,
        plantedTime: 1,
        t: 1,
        dur: 0.25,
        from: p.clone(),
        fromYaw: yaw,
        fromPitch: 0,
        to: p.clone(),
        toYaw: yaw,
        height: 0,
        ankle: p.clone(),
      };
    };
    this.feet = [mk(1), mk(-1)];
  }

  get ankleY() {
    return DIMS.ankleY * this.params.scale;
  }

  homeFor(side: 1 | -1, pos: THREE.Vector3, yaw: number, out: THREE.Vector3) {
    forwardFromYaw(yaw, _fwd);
    _right.set(_fwd.z, 0, -_fwd.x); // gauche du personnage = +X local
    return out
      .copy(pos)
      .addScaledVector(_right, side * this.params.stanceHalf * this.params.scale)
      .setY(this.ankleY);
  }

  /** Replace les pieds sous le corps (après une transition assise). */
  snapTo(pos: THREE.Vector3, yaw: number) {
    for (const f of this.feet) {
      this.homeFor(f.side, pos, yaw, f.pos);
      f.yaw = yaw + f.side * 0.08;
      f.planted = true;
      f.plantedTime = 1;
      f.pending = false;
      f.pitch = 0;
      f.t = 1;
      f.ankle.copy(f.pos);
    }
    this.walking = false;
  }

  setFoot(side: 1 | -1, pos: THREE.Vector3, yaw: number) {
    const f = side === 1 ? this.feet[0] : this.feet[1];
    f.pos.copy(pos).setY(this.ankleY);
    f.yaw = yaw;
    f.planted = true;
    f.plantedTime = 1;
    f.pitch = 0;
    f.ankle.copy(f.pos);
  }

  static stepLength(speed: number, scale: number) {
    return (0.11 + 0.15 * clamp(speed / scale, 0, 1.6)) * scale;
  }

  private startSwing(f: FootState, dur: number, height: number) {
    f.planted = false;
    f.t = 0;
    f.dur = dur;
    f.from.copy(f.pos);
    f.fromYaw = f.yaw;
    f.fromPitch = f.pitch;
    f.height = height;
  }

  update(dt: number, pos: THREE.Vector3, yaw: number, vel: THREE.Vector3, running: boolean) {
    const s = this.params.scale;
    const speed = Math.hypot(vel.x, vel.z);
    this.cadenceSpeed += (speed - this.cadenceSpeed) * (1 - Math.exp(-8 * dt));
    const moving = speed > 0.06 * s;
    const swingFrac = running ? 0.62 : 0.4;

    if (moving && !this.walking) {
      // Démarre avec le pied le plus en arrière.
      this.walking = true;
      forwardFromYaw(Math.atan2(vel.x, vel.z), _fwd);
      const a = _tmp.subVectors(this.feet[0].pos, pos).dot(_fwd);
      const b = _tmp.subVectors(this.feet[1].pos, pos).dot(_fwd);
      // Juste avant la fenêtre d'envol du pied choisi : le premier pas part aussitôt.
      this.phase = a < b ? 0.999 : 0.499;
    }
    if (!moving && this.walking && this.feet.every((f) => f.planted)) this.walking = false;
    if (!this.walking) for (const f of this.feet) f.pending = false;

    // En courant : des pas courts et rapides, que les jambes atteignent sans s'accroupir.
    const baseLen = Gait.stepLength(Math.max(this.cadenceSpeed, 0.25 * s), s);
    const stepLen = running ? Math.min(baseLen * 1.1, 0.2 * s) : Math.min(baseLen, 0.175 * s);
    const pace = running ? this.cadenceSpeed : Math.max(this.cadenceSpeed, Math.min(speed, 1.05 * s));
    const cycleRate = Math.max(pace, 0.3 * s) / (2 * stepLen);
    const stepHeight = (running ? 0.042 : 0.032) * s * this.params.stepHeight;

    if (this.walking) {
      const prev = this.phase;
      this.phase = (this.phase + dt * cycleRate) % 1;
      this.feet.forEach((f, i) => {
        const offset = i === 0 ? 0 : 0.5;
        const local = (prev - offset + 1) % 1;
        const now = (this.phase - offset + 1) % 1;
        const crossed = now < local; // passage du début de fenêtre
        const other = this.feet[1 - i]!;
        if (crossed && f.planted && moving) f.pending = true;
        // En marchant, jamais les deux pieds en l'air : on attend que l'autre se pose.
        if (f.pending && f.planted && (running || other.planted) && moving) {
          f.pending = false;
          const left = Math.max(0.5, 1 - now / swingFrac);
          this.startSwing(f, (swingFrac / cycleRate) * left, stepHeight);
        }
      });
    }

    // Dans un virage ou après un arrêt, la cadence seule ne suffit pas. Si
    // l'appui s'éloigne de la hanche, terminer le pas en cours puis le relever.
    if (moving) {
      for (const f of this.feet) {
        if (!f.planted) continue;
        this.homeFor(f.side, pos, yaw, _home);
        const reach = _home.distanceTo(f.pos) / s;
        const other = f === this.feet[0] ? this.feet[1] : this.feet[0];
        if (!running && !other.planted && reach > 0.085) {
          const left = Math.max(0.025, (0.145 - reach) * s / speed);
          other.dur = Math.min(other.dur, left / (1 - other.t));
        } else if (running ? reach > 0.14 : other.planted && reach > 0.12) {
          f.pending = false;
          this.phase = f.side === 1 ? 0 : 0.5;
          this.startSwing(f, swingFrac / cycleRate, stepHeight);
        }
      }
    }

    // Petits pas d'ajustement (arrêt, rotation sur place).
    if (!this.walking) {
      const swinging = this.feet.some((f) => !f.planted);
      if (!swinging) {
        let best: FootState | null = null;
        let bestErr = 0;
        for (const f of this.feet) {
          this.homeFor(f.side, pos, yaw, _home);
          const err = Math.max(
            _home.distanceTo(f.pos) / (0.032 * s),
            Math.abs(wrapAngle(yaw + f.side * 0.08 - f.yaw)) / 0.3,
          );
          const other = f === this.feet[0] ? this.feet[1] : this.feet[0];
          if (err > 1 && err > bestErr && other.plantedTime > 0.06) {
            best = f;
            bestErr = err;
          }
        }
        if (best) this.startSwing(best, 0.2, 0.026 * s * this.params.stepHeight);
      }
    }

    for (const f of this.feet) {
      if (f.planted) {
        f.plantedTime += dt;
        // Talon qui se lève en fin d'appui (pivot sur la pointe, sans glisser).
        forwardFromYaw(yaw, _fwd);
        const behind = -_tmp.subVectors(f.pos, pos).dot(_fwd);
        const target = this.walking ? smoothstep(0.02 * s, 0.11 * s, behind) * (running ? 0.55 : 0.42) : 0;
        f.pitch += (target - f.pitch) * (1 - Math.exp(-14 * dt));
        // Sortie d'un appui sur le talon : le pied se pose à plat.
        if (f.pitch < 0) f.pitch = Math.min(0, f.pitch + dt * 3.5);
        continue;
      }
      f.t = Math.min(1, f.t + dt / f.dur);
      if (f.t < 0.8) {
        // Où sera le corps à l'atterrissage ?
        const remaining = (1 - f.t) * f.dur;
        _tmp.copy(pos).addScaledVector(vel, remaining);
        const landYaw = yaw + clamp(wrapAngle(Math.atan2(vel.x, vel.z) - yaw), -0.5, 0.5) * smoothstep(0.05 * s, 0.25 * s, speed);
        const lead = this.walking ? stepLen * 0.5 * smoothstep(0.04 * s, 0.25 * s, speed) : 0;
        this.homeFor(f.side, _tmp, landYaw, f.to);
        forwardFromYaw(landYaw, _home);
        f.to.addScaledVector(_home, lead);
        f.toYaw = landYaw + f.side * 0.08;
      }
      const e = f.t * f.t * (3 - 2 * f.t);
      f.pos.lerpVectors(f.from, f.to, e);
      // Un écart pour éviter un collègue peut invalider la cible juste avant
      // le contact. Raccourcir la foulée tant que le pied est encore en vol.
      if (f.t > 0.65) {
        this.homeFor(f.side, pos, yaw, _home);
        const limit = s * (0.13 + 0.07 * (1 - smoothstep(0.65, 0.95, f.t)));
        _tmp.subVectors(f.pos, _home).clampLength(0, limit);
        f.pos.copy(_home).add(_tmp);
      }
      f.pos.y = this.ankleY + Math.sin(Math.PI * Math.min(1, f.t * 1.08)) * f.height;
      f.yaw = f.fromYaw + wrapAngle(f.toYaw - f.fromYaw) * e;
      // Décollement pointe, attaque talon.
      const lift = f.fromPitch * (1 - smoothstep(0, 0.45, f.t));
      const strike = this.walking ? -0.28 * smoothstep(0.55, 0.95, f.t) * (1 - smoothstep(0.96, 1, f.t) * 0.3) : 0;
      f.pitch = lift + strike;
      if (f.t >= 1) {
        f.planted = true;
        f.plantedTime = 0;
        f.pos.y = this.ankleY;
        this.onStep?.(f);
      }
    }

    // Cheville rendue : rotation autour de la pointe (talon levé) ou du talon.
    for (const f of this.feet) this.ankleFor(f, f.ankle);
  }

  ankleFor(f: FootState, out: THREE.Vector3) {
    const s = this.params.scale;
    const th = f.pitch;
    if (Math.abs(th) < 1e-4) return out.copy(f.pos);
    const pz = (th > 0 ? DIMS.footBallZ : DIMS.footHeelZ) * s;
    const ay = this.ankleY;
    // Pivot (sous le pied) puis vecteur pivot→cheville tourné autour de X local.
    const ly = ay * Math.cos(th) + pz * Math.sin(th);
    const lz = ay * Math.sin(th) - pz * Math.cos(th);
    const sinY = Math.sin(f.yaw);
    const cosY = Math.cos(f.yaw);
    // pivot = cheville à plat + R(yaw)·(0, -ay, pz)
    const px = f.pos.x + sinY * pz;
    const pzw = f.pos.z + cosY * pz;
    const py = f.pos.y - ay;
    return out.set(px + sinY * lz, py + ly, pzw + cosY * lz);
  }
}
