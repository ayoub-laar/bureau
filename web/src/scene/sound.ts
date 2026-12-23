import * as THREE from 'three';
import type { SoundEvent } from './world/world.ts';
import { AmbientMusic } from './music.ts';

export interface SoundSettings {
  /** Son général (bouton de l'écran de base). */
  enabled: boolean;
  /** Musique d'ambiance et son volume (0 à 1). */
  music: boolean;
  musicVolume: number;
  /** Bruitages de la scène : clavier, pas, ascenseur, machine à café, portes. */
  effects: boolean;
}

/**
 * Sons synthétisés sur place (Web Audio) : aucun fichier, aucune licence à gérer.
 * Pas de fond sonore permanent : des bruitages courts, et une musique douce en option.
 * Coupés au premier lancement ; les choix sont mémorisés par l'interface.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private fx: GainNode | null = null;
  private music: AmbientMusic | null = null;
  private noise: AudioBuffer | null = null;
  private settings: SoundSettings = { enabled: false, music: true, musicVolume: 0.5, effects: true };
  private listener = new THREE.Vector3();
  private readonly onPlayback: (playing: boolean) => void;

  constructor(onPlayback: (playing: boolean) => void) {
    this.onPlayback = onPlayback;
  }

  configure(next: SoundSettings) {
    this.settings = { ...next };
    if (next.enabled && (!this.ctx || this.ctx.state === 'closed')) this.open();
    this.syncPlayback();
  }

  /** Appelé directement pendant un geste, y compris au retour d'une interruption. */
  resume() {
    if (!this.settings.enabled) return;
    if (!this.ctx || this.ctx.state === 'closed') this.configure(this.settings);
    const ctx = this.ctx;
    if (ctx && ctx.state !== 'running') {
      // Si le navigateur refuse le geste, conserver le choix et permettre un nouvel essai.
      void ctx.resume().catch(() => {
        if (ctx === this.ctx) this.syncPlayback();
      });
    }
  }

  /** Le choix mémorisé et la permission de lecture du navigateur sont indépendants. */
  private readonly syncPlayback = () => {
    const ctx = this.ctx;
    const next = this.settings;
    this.onPlayback(next.enabled && ctx?.state === 'running');
    if (!ctx || ctx.state === 'closed') return;
    // Aucun oscillateur à programmer tant que le navigateur bloque le démarrage.
    if (!this.master && ctx.state === 'running' && next.enabled) this.createGraph(ctx);
    if (!this.master || !this.fx || !this.music) return;
    this.master.gain.setTargetAtTime(next.enabled ? 0.9 : 0, ctx.currentTime, 0.15);
    this.fx.gain.setTargetAtTime(next.effects ? 1 : 0, ctx.currentTime, 0.1);
    this.music.setVolume(next.musicVolume);
    if (next.enabled && next.music) this.music.start();
    else this.music.stop();
  };

  private open() {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    if (this.ctx) this.dispose();
    const ctx = new Ctx();
    this.ctx = ctx;
    ctx.addEventListener('statechange', this.syncPlayback);
  }

  private createGraph(ctx: AudioContext) {
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);
    this.fx = ctx.createGain();
    this.fx.connect(this.master);
    this.music = new AmbientMusic(ctx, this.master);
    // Bruit blanc réutilisable, uniquement pour des bruitages très courts.
    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  setListener(p: THREE.Vector3) {
    this.listener.copy(p);
  }

  process(events: SoundEvent[]) {
    if (!this.settings.enabled || !this.settings.effects || !this.ctx || !this.fx || this.ctx.state !== 'running') return;
    for (const e of events) {
      const dist = e.at.distanceTo(this.listener);
      const att = 1 / (1 + Math.max(0, dist - 6) * 0.25);
      this.play(e.cue, e.gain * att);
    }
  }

  private noiseBurst(dur: number, type: BiquadFilterType, freq: number, q: number, gain: number, when = 0) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    const t0 = ctx.currentTime + when;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + Math.min(0.01, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(this.fx!);
    src.start(t0, Math.random() * 1.5, dur + 0.05);
  }

  private tone(freq: number, dur: number, gain: number, type: OscillatorType = 'sine', when = 0) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = ctx.createGain();
    const t0 = ctx.currentTime + when;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(this.fx!);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  play(cue: SoundEvent['cue'], gain: number) {
    switch (cue) {
      case 'step':
        this.noiseBurst(0.06, 'lowpass', 340, 0.8, 0.06 * gain);
        this.tone(80 + Math.random() * 20, 0.06, 0.035 * gain);
        break;
      case 'key':
        this.noiseBurst(0.028, 'bandpass', 2600 + Math.random() * 1600, 2.5, 0.05 * gain);
        break;
      case 'ding':
        this.tone(1318.5, 1.3, 0.09 * gain, 'sine');
        this.tone(1046.5, 1.6, 0.08 * gain, 'sine', 0.22);
        break;
      case 'brew':
        for (let i = 0; i < 10; i++) this.noiseBurst(0.36, 'bandpass', 900 + Math.random() * 300, 3, 0.05 * gain, i * 0.3);
        this.noiseBurst(1.4, 'highpass', 3000, 0.7, 0.03 * gain, 2.2);
        break;
      case 'sip':
        this.noiseBurst(0.3, 'bandpass', 700, 4, 0.04 * gain, 0.2);
        break;
      case 'chair':
        this.noiseBurst(0.35, 'lowpass', 500, 1.5, 0.05 * gain);
        break;
      case 'pop':
        this.tone(660, 0.15, 0.06 * gain, 'triangle');
        break;
      case 'door':
        // Porte coulissante : un glissement feutré, puis un petit choc doux.
        this.noiseBurst(0.45, 'lowpass', 600, 0.7, 0.025 * gain);
        this.tone(140, 0.12, 0.02 * gain, 'sine', 0.38);
        break;
      case 'gong':
        this.gong(gain);
        break;
      case 'alarm':
        // Alarme de crise : deux tons qui alternent, assez doux pour ne pas agresser.
        for (let i = 0; i < 6; i++) {
          this.tone(i % 2 ? 660 : 880, 0.32, 0.05 * gain, 'triangle', i * 0.34);
          this.tone(i % 2 ? 1320 : 1760, 0.2, 0.012 * gain, 'sine', i * 0.34);
        }
        break;
      case 'chime':
        // Une main se lève : un petit carillon en deux notes.
        this.tone(1046.5, 0.5, 0.05 * gain, 'sine');
        this.tone(1568, 0.7, 0.045 * gain, 'sine', 0.14);
        break;
      case 'note':
        // Un post-it se colle sur l'écran.
        this.noiseBurst(0.08, 'bandpass', 1800, 1.2, 0.03 * gain);
        this.tone(980, 0.09, 0.025 * gain, 'triangle', 0.03);
        break;
    }
  }

  /** Gong d'un temps fort : partiels inharmoniques, attaque franche, longue résonance. */
  private gong(gain: number) {
    const ctx = this.ctx!;
    const t0 = ctx.currentTime;
    const base = 98;
    const partials: [number, number, number][] = [
      [1, 0.16, 5.5],
      [1.48, 0.09, 4.2],
      [2.03, 0.08, 3.6],
      [2.74, 0.05, 2.8],
      [3.6, 0.035, 2.2],
      [5.1, 0.02, 1.4],
    ];
    for (const [ratio, amp, dur] of partials) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      // Le métal se détend : la hauteur baisse un peu après la frappe.
      o.frequency.setValueAtTime(base * ratio * 1.012, t0);
      o.frequency.exponentialRampToValueAtTime(base * ratio, t0 + 0.6);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(amp * gain, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g).connect(this.fx!);
      o.start(t0);
      o.stop(t0 + dur + 0.1);
    }
    this.noiseBurst(0.25, 'bandpass', 420, 1.2, 0.05 * gain);
  }

  dispose() {
    this.ctx?.removeEventListener('statechange', this.syncPlayback);
    this.music?.stop();
    if (this.ctx && this.ctx.state !== 'closed') void this.ctx.close();
    this.ctx = null;
    this.master = this.fx = null;
    this.music = null;
    this.noise = null;
  }
}
