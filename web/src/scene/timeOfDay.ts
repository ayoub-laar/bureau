import * as THREE from 'three';
import { lerp, smoothstep } from './util/math.ts';

/**
 * La lumière suit l'heure réelle (heure de Paris), ou l'heure rejouée pendant un replay.
 * Position du soleil calculée pour Paris : en décembre, il fait nuit à 17 h.
 */
const PARIS = { lat: 48.8566, lon: 2.3522 };
const DEG = Math.PI / 180;

export interface SunPosition {
  /** Élévation en radians (négative la nuit). */
  elevation: number;
  /** Azimut en radians depuis le nord, sens horaire. */
  azimuth: number;
}

export function sunPosition(date: Date, lat = PARIS.lat, lon = PARIS.lon): SunPosition {
  const d = date.getTime() / 86400000 + 2440587.5 - 2451545.0;
  const g = (357.529 + 0.98560028 * d) * DEG;
  const q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * DEG;
  const e = (23.439 - 0.00000036 * d) * DEG;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const gmst = 18.697374558 + 24.06570982441908 * d;
  const lst = (gmst + lon / 15) * 15 * DEG;
  const ha = lst - ra;
  const phi = lat * DEG;
  const elevation = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(ha));
  const azimuth = Math.atan2(-Math.sin(ha), Math.tan(dec) * Math.cos(phi) - Math.sin(phi) * Math.cos(ha)) ;
  return { elevation, azimuth: (azimuth + Math.PI * 2) % (Math.PI * 2) };
}

/** Heure de Paris (fractionnaire) d'une date. */
export function parisHour(date: Date): number {
  const parts = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return get('hour') + get('minute') / 60 + get('second') / 3600;
}

/** Date du jour à l'heure de Paris donnée (pour le curseur d'heure). */
export function dateAtParisHour(hour: number, base = new Date()): Date {
  const current = parisHour(base);
  return new Date(base.getTime() + (hour - current) * 3600000);
}

export interface LightingState {
  hour: number;
  /** 0 = nuit, 1 = plein jour. */
  day: number;
  sunDir: THREE.Vector3;
  sunColor: THREE.Color;
  sunIntensity: number;
  moonIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  lampIntensity: number;
  envIntensity: number;
  background: THREE.Color;
  skyTop: THREE.Color;
  skyBottom: THREE.Color;
  stars: number;
  cityLights: number;
}

const C = (hex: string) => new THREE.Color(hex);

const NIGHT_SKY_TOP = C('#0b1030');
const NIGHT_SKY_BOTTOM = C('#27305a');
const DAWN_TOP = C('#5d6fb3');
const DAWN_BOTTOM = C('#ffb38a');
const DAY_TOP = C('#7fb2ee');
const DAY_BOTTOM = C('#d8ecff');

export function lightingAt(date: Date, out?: LightingState): LightingState {
  const { elevation, azimuth } = sunPosition(date);
  const elDeg = elevation / DEG;
  const day = smoothstep(-7, 8, elDeg);
  const golden = day * (1 - smoothstep(4, 24, elDeg));

  // Le mur du fond (fenêtre) donne au sud. Est = -X, ouest = +X.
  const el = Math.max(elevation, 6 * DEG);
  const sunDir = new THREE.Vector3(
    -Math.sin(azimuth) * Math.cos(el),
    Math.sin(el),
    Math.cos(azimuth) * Math.cos(el),
  ).normalize();

  const sunColor = C('#ffd7ab').lerp(C('#fff3e2'), smoothstep(6, 30, elDeg));
  const sunIntensity = day * (1.4 + 1.6 * smoothstep(4, 30, elDeg));

  const twilight = smoothstep(-8, 0, elDeg) * (1 - smoothstep(2, 14, elDeg));
  const skyTop = NIGHT_SKY_TOP.clone().lerp(DAWN_TOP, twilight).lerp(DAY_TOP, smoothstep(4, 20, elDeg));
  const skyBottom = NIGHT_SKY_BOTTOM.clone()
    .lerp(DAWN_BOTTOM, twilight)
    .lerp(DAY_BOTTOM, smoothstep(6, 22, elDeg) * (1 - golden * 0.5));

  const state: LightingState = out ?? ({} as LightingState);
  state.hour = parisHour(date);
  state.day = day;
  state.sunDir = sunDir;
  state.sunColor = sunColor;
  state.sunIntensity = sunIntensity;
  state.moonIntensity = (1 - day) * 0.55;
  state.hemiSky = C('#4a4f7a').lerp(C('#c9dcff'), day);
  state.hemiGround = C('#4a3229').lerp(C('#a88f74'), day);
  state.hemiIntensity = lerp(0.6, 0.95, day);
  state.lampIntensity = lerp(1.15, 0.62, day);
  state.envIntensity = lerp(0.42, 0.75, day);
  state.background = C('#0b0e1a').lerp(C('#1a2135'), day);
  state.skyTop = skyTop;
  state.skyBottom = skyBottom;
  state.stars = 1 - smoothstep(-10, -2, elDeg);
  state.cityLights = 1 - smoothstep(-4, 6, elDeg);
  return state;
}
