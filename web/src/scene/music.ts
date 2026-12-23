/**
 * Musique d'ambiance, composée en direct (Web Audio) : des accords de piano
 * électrique, une basse ronde, une nappe très douce et, de temps en temps, quelques
 * notes de kalimba. Aucun fichier, aucune licence, et jamais deux fois la même boucle.
 *
 * Tempo lent (66 à la noire), harmonie jazz douce en fa majeur, aucune percussion
 * ni aucun bruit : rien qui ressemble à un souffle permanent.
 */
const BPM = 66;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;
/** Avance de programmation : la musique ne dépend pas de la fluidité de l'image. */
const LOOKAHEAD = 1.6;

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

interface Chord {
  /** Note de basse (MIDI). */
  bass: number;
  /** Accord du piano, sans la fondamentale (voix proches d'un accord à l'autre). */
  keys: number[];
  /** Classes de hauteur à éviter dans la mélodie sur cet accord. */
  avoid?: number[];
}

const F_MAJ9: Chord = { bass: 41, keys: [57, 60, 64, 67] };
const A_MIN9: Chord = { bass: 45, keys: [55, 59, 60, 64], avoid: [5] };
const D_MIN9: Chord = { bass: 50, keys: [53, 57, 60, 64] };
const G_MIN9: Chord = { bass: 43, keys: [53, 57, 58, 62] };
const C_9SUS: Chord = { bass: 48, keys: [53, 55, 58, 62] };
const BB_MAJ9: Chord = { bass: 46, keys: [57, 60, 62, 65] };
const A_MIN7: Chord = { bass: 45, keys: [55, 60, 64, 67], avoid: [5] };

/** Une mesure : un ou deux accords (le second sur le troisième temps). */
type Bar = [Chord] | [Chord, Chord];

const PART_A: Bar[] = [[F_MAJ9], [A_MIN9], [D_MIN9], [G_MIN9, C_9SUS]];
const PART_B: Bar[] = [[BB_MAJ9], [A_MIN7], [D_MIN9], [G_MIN9, C_9SUS]];
/** Forme A A B A (16 mesures, un peu moins d'une minute), rejouée avec variations. */
const FORM: Bar[] = [...PART_A, ...PART_A, ...PART_B, ...PART_A];

/** Gamme pentatonique de fa (fa, sol, la, do, ré) dans le registre de la kalimba. */
const MELODY_NOTES = [72, 74, 77, 79, 81, 84, 86];

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Réverbération : réponse impulsionnelle calculée (une salle douce, 2,8 s). */
function makeImpulse(ctx: BaseAudioContext, seconds = 2.8) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      // Bruit filtré qui s'éteint : la queue de réverbération reste ronde, sans souffle.
      lp += 0.22 * (Math.random() * 2 - 1 - lp);
      d[i] = lp * Math.pow(1 - t, 3.2) * (i < 120 ? i / 120 : 1);
    }
  }
  return buf;
}

export class AmbientMusic {
  private readonly ctx: BaseAudioContext;
  /** Sortie de la musique (le volume de l'utilisateur s'applique ici). */
  readonly output: GainNode;
  private readonly keysBus: GainNode;
  private readonly dry: GainNode;
  private readonly wet: GainNode;
  private readonly rand: () => number;
  private bar = 0;
  private nextBarAt = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private motif: { step: number; note: number; vel: number }[] = [];
  private volume = 0.5;
  playing = false;

  constructor(ctx: BaseAudioContext, destination: AudioNode, seed = Math.floor(Math.random() * 1e9)) {
    this.ctx = ctx;
    this.rand = rng(seed);
    this.output = ctx.createGain();
    this.output.gain.value = 0;
    // Chaîne : bus sec + réverbération → compresseur doux → légère coupure des aigus.
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 12;
    comp.ratio.value = 3;
    comp.attack.value = 0.02;
    comp.release.value = 0.3;
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 6500;
    tone.Q.value = 0.5;
    this.dry = ctx.createGain();
    this.wet = ctx.createGain();
    this.wet.gain.value = 0.9;
    const reverb = ctx.createConvolver();
    reverb.buffer = makeImpulse(ctx);
    this.wet.connect(reverb).connect(comp);
    this.dry.connect(comp);
    comp.connect(tone).connect(this.output).connect(destination);

    // Piano électrique : trémolo et balance stéréo lents, comme un vieux Rhodes.
    this.keysBus = ctx.createGain();
    const keysTone = ctx.createBiquadFilter();
    keysTone.type = 'lowpass';
    keysTone.frequency.value = 2600;
    const trem = ctx.createGain();
    trem.gain.value = 0.88;
    const tremLfo = ctx.createOscillator();
    tremLfo.frequency.value = 3.6;
    const tremDepth = ctx.createGain();
    tremDepth.gain.value = 0.1;
    tremLfo.connect(tremDepth).connect(trem.gain);
    const pan = ctx.createStereoPanner();
    const panLfo = ctx.createOscillator();
    panLfo.frequency.value = 0.11;
    const panDepth = ctx.createGain();
    panDepth.gain.value = 0.3;
    panLfo.connect(panDepth).connect(pan.pan);
    this.keysBus.connect(keysTone).connect(trem).connect(pan);
    const keysWet = ctx.createGain();
    keysWet.gain.value = 0.32;
    pan.connect(this.dry);
    pan.connect(keysWet).connect(this.wet);
    tremLfo.start();
    panLfo.start();
  }

  /** Volume de 0 à 1 (courbe douce : la moitié reste discrète). */
  setVolume(v: number) {
    const ctx = this.ctx;
    const g = 0.95 * v * v;
    this.output.gain.cancelScheduledValues(ctx.currentTime);
    this.output.gain.setTargetAtTime(this.playing ? g : 0, ctx.currentTime, 0.3);
    this.volume = v;
  }

  start() {
    if (this.playing) return;
    this.playing = true;
    const ctx = this.ctx;
    // Un retour du son pendant une mesure déjà programmée la laisse finir.
    if (this.nextBarAt <= ctx.currentTime) this.nextBarAt = ctx.currentTime + 0.2;
    this.output.gain.cancelScheduledValues(ctx.currentTime);
    this.output.gain.setTargetAtTime(0.95 * this.volume * this.volume, ctx.currentTime, 1.2);
    this.schedule();
    this.timer = setInterval(() => this.schedule(), 250);
  }

  stop() {
    if (!this.playing) return;
    this.playing = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    const ctx = this.ctx;
    this.output.gain.cancelScheduledValues(ctx.currentTime);
    this.output.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
  }

  /** Programme les mesures à venir (utilisé aussi pour un rendu hors ligne). */
  schedule(until = this.ctx.currentTime + LOOKAHEAD) {
    // Onglet resté longtemps en arrière-plan : on repart de maintenant, sans rattrapage.
    if (this.nextBarAt < this.ctx.currentTime - 0.05) this.nextBarAt = this.ctx.currentTime + 0.1;
    while (this.nextBarAt < until) {
      this.scheduleBar(this.bar, this.nextBarAt);
      this.nextBarAt += BAR;
      this.bar++;
    }
  }

  private scheduleBar(n: number, t0: number) {
    const r = this.rand;
    const idx = n % FORM.length;
    const cycle = Math.floor(n / FORM.length);
    const bar = FORM[idx]!;
    const half = bar.length === 2;
    const next = FORM[(idx + 1) % FORM.length]![0];
    bar.forEach((chord, k) => {
      const t = t0 + k * 2 * BEAT;
      const len = (half ? 2 : 4) * BEAT;
      // Accord arpégé à peine (une main qui ne frappe jamais tout à fait d'un bloc).
      const vel = 0.75 + r() * 0.2;
      chord.keys.forEach((m, i) => this.keys(m, t + i * (0.012 + r() * 0.012) + r() * 0.008, vel * (i === chord.keys.length - 1 ? 1 : 0.86), len - 0.08));
      // Petite reprise sur le « et » du 2e temps, une fois sur trois.
      if (!half && r() < 0.33) {
        const t2 = t + 1.5 * BEAT + 0.06 * BEAT;
        chord.keys.slice(1).forEach((m, i) => this.keys(m, t2 + i * 0.015, 0.45 + r() * 0.1, 2.3 * BEAT));
      }
      this.pad(chord.keys.slice(1), t, len);
      // Basse : fondamentale, puis quinte ou octave, et parfois une note de passage.
      this.bass(chord.bass, t, half ? 1.8 * BEAT : 1.9 * BEAT, 1);
      if (!half) {
        const second = r() < 0.6 ? chord.bass + 7 : chord.bass + 12;
        this.bass(second, t + 2 * BEAT, 1.3 * BEAT, 0.7);
        if (r() < 0.3) {
          const target = next.bass;
          const approach = target + (r() < 0.5 ? -1 : 2);
          this.bass(approach, t + 3.5 * BEAT + 0.05 * BEAT, 0.45 * BEAT, 0.55);
        }
      }
    });
    // Mélodie de kalimba : absente du premier A (on respire), un motif de deux mesures
    // repris avec variation ensuite.
    const part = Math.floor(idx / 4);
    if (part === 0 && cycle % 2 === 0) return;
    // Un motif neuf toutes les 4 mesures, repris avec une variation 2 mesures plus tard.
    if (idx % 4 === 0 || this.motif.length === 0) this.motif = this.makeMotif(bar[0]);
    else if (idx % 4 === 2) this.motif = this.vary(this.motif);
    const pending = idx % 2 === 0 ? this.motif.filter((m) => m.step < 16) : this.motif.filter((m) => m.step >= 16);
    for (const note of pending) {
      const step = note.step % 16;
      const chord = half && step >= 8 ? bar[1]! : bar[0];
      let m = note.note;
      if (chord.avoid?.includes(m % 12)) m += 2;
      // Croches légèrement balancées.
      const swing = step % 2 === 1 ? 0.07 * BEAT : 0;
      this.kalimba(m, t0 + (step / 4) * BEAT + swing + r() * 0.01, note.vel);
    }
  }

  /** Un motif de 2 mesures (32 doubles croches), clairsemé, qui va et vient. */
  private makeMotif(chord: Chord) {
    const r = this.rand;
    const out: { step: number; note: number; vel: number }[] = [];
    const templates = [
      [0, 6, 8, 14, 18, 24],
      [2, 4, 8, 12, 20, 26],
      [0, 3, 6, 12, 16, 22, 28],
      [4, 8, 10, 16, 24],
    ];
    const steps = templates[Math.floor(r() * templates.length)]!;
    let i = Math.floor(r() * 3) + 2;
    for (const step of steps) {
      if (r() < 0.18) continue;
      i = Math.max(0, Math.min(MELODY_NOTES.length - 1, i + Math.round((r() - 0.5) * 3.2)));
      let note = MELODY_NOTES[i]!;
      if (chord.avoid?.includes(note % 12)) note += 2;
      out.push({ step, note, vel: 0.55 + r() * 0.35 });
    }
    return out;
  }

  /** La même idée, un peu changée : une note bouge d'un cran, une autre se tait. */
  private vary(motif: { step: number; note: number; vel: number }[]) {
    const r = this.rand;
    const out = motif
      .filter(() => r() > 0.15)
      .map((n) => {
        if (r() > 0.3) return { ...n };
        const i = MELODY_NOTES.indexOf(n.note);
        const j = Math.max(0, Math.min(MELODY_NOTES.length - 1, (i < 0 ? 3 : i) + (r() < 0.5 ? -1 : 1)));
        return { ...n, note: MELODY_NOTES[j]! };
      });
    return out.length >= 2 ? out : motif;
  }

  // ---------------------------------------------------------------------------
  // Instruments
  // ---------------------------------------------------------------------------
  private keys(m: number, t: number, vel: number, dur: number) {
    const ctx = this.ctx;
    const f = mtof(m);
    // Modulation de fréquence (rapport 1) : attaque cristalline qui s'arrondit.
    const car = ctx.createOscillator();
    car.frequency.value = f;
    const mod = ctx.createOscillator();
    mod.frequency.value = f;
    const index = ctx.createGain();
    index.gain.setValueAtTime(f * 1.25 * vel, t);
    index.gain.exponentialRampToValueAtTime(f * 0.1 + 1, t + 1.1);
    mod.connect(index).connect(car.frequency);
    const amp = ctx.createGain();
    const peak = 0.075 * vel;
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.linearRampToValueAtTime(peak, t + 0.006);
    amp.gain.setTargetAtTime(peak * 0.42, t + 0.01, 0.45);
    amp.gain.setTargetAtTime(0.0001, t + dur, 0.28);
    car.connect(amp).connect(this.keysBus);
    // Le « tintement » de la lame, très court.
    const tine = ctx.createOscillator();
    tine.frequency.value = f * 7;
    const tineAmp = ctx.createGain();
    tineAmp.gain.setValueAtTime(0.0001, t);
    tineAmp.gain.linearRampToValueAtTime(peak * 0.1, t + 0.003);
    tineAmp.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    tine.connect(tineAmp).connect(this.keysBus);
    const end = t + dur + 1.6;
    for (const o of [car, mod, tine]) {
      o.start(t);
      o.stop(end);
    }
  }

  private bass(m: number, t: number, dur: number, vel: number) {
    const ctx = this.ctx;
    const f = mtof(m);
    const sine = ctx.createOscillator();
    sine.frequency.value = f;
    const tri = ctx.createOscillator();
    tri.type = 'triangle';
    tri.frequency.value = f;
    const triAmp = ctx.createGain();
    triAmp.gain.value = 0.35;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    lp.Q.value = 0.6;
    const amp = ctx.createGain();
    const peak = 0.2 * vel;
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.linearRampToValueAtTime(peak, t + 0.025);
    amp.gain.setTargetAtTime(peak * 0.55, t + 0.03, 0.35);
    amp.gain.setTargetAtTime(0.0001, t + dur, 0.12);
    sine.connect(amp);
    tri.connect(triAmp).connect(amp);
    amp.connect(lp).connect(this.dry);
    const end = t + dur + 0.8;
    for (const o of [sine, tri]) {
      o.start(t);
      o.stop(end);
    }
  }

  private pad(notes: number[], t: number, dur: number) {
    const ctx = this.ctx;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1000;
    lp.Q.value = 0.4;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.linearRampToValueAtTime(1, t + Math.min(1.4, dur * 0.5));
    amp.gain.setTargetAtTime(0.0001, t + dur, 0.6);
    const send = ctx.createGain();
    send.gain.value = 0.6;
    lp.connect(amp);
    amp.connect(this.dry);
    amp.connect(send).connect(this.wet);
    const end = t + dur + 3;
    for (const m of notes) {
      for (const cents of [-7, 6]) {
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.value = mtof(m);
        o.detune.value = cents;
        const g = ctx.createGain();
        g.gain.value = 0.011;
        o.connect(g).connect(lp);
        o.start(t);
        o.stop(end);
      }
    }
  }

  private kalimba(m: number, t: number, vel: number) {
    const ctx = this.ctx;
    const f = mtof(m);
    const amp = ctx.createGain();
    const peak = 0.05 * vel;
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.linearRampToValueAtTime(peak, t + 0.003);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + 1.3);
    const o = ctx.createOscillator();
    o.frequency.value = f;
    o.connect(amp);
    // Partiel inharmonique bref : le « pincé » de la lame.
    const p = ctx.createOscillator();
    p.frequency.value = f * 5.2;
    const pAmp = ctx.createGain();
    pAmp.gain.setValueAtTime(0.0001, t);
    pAmp.gain.linearRampToValueAtTime(peak * 0.25, t + 0.002);
    pAmp.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    p.connect(pAmp).connect(amp);
    const send = ctx.createGain();
    send.gain.value = 0.55;
    amp.connect(this.dry);
    amp.connect(send).connect(this.wet);
    for (const osc of [o, p]) {
      osc.start(t);
      osc.stop(t + 1.4);
    }
  }
}
