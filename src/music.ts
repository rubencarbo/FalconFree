/**
 * Música chiptune (estilo consolas de 8 bits de los 90), sintetizada al vuelo con WebAudio: sin archivos.
 * Cada canción se compone a partir de su semilla: progresión de acordes, motivos de melodía que se repiten
 * y varían (A A' B A''), bajo, arpegios y batería de ruido.
 */
import { mulberry32 } from './world/noise';

type Mode = 'major' | 'minor' | 'dorian' | 'mixolydian';

interface SongDef {
  name: string;
  bpm: number;
  /** nota raíz (MIDI) */
  root: number;
  mode: Mode;
  /** grados de la escala de los 8 compases (0 = I) */
  prog: number[];
  seed: number;
  /** pulso de la melodía: 0,125 · 0,25 · 0,5 */
  duty: number;
  /** arpegio rápido de fondo */
  arp: boolean;
  /** batería: 0 directa · 1 galope · 2 «breakbeat» */
  drums: number;
}

export const SONGS: SongDef[] = [
  { name: 'Despegue a Toda Pastilla', bpm: 150, root: 57, mode: 'minor', prog: [0, 5, 2, 6, 0, 5, 3, 4], seed: 11, duty: 0.25, arp: true, drums: 0 },
  { name: 'Turbo Píxel', bpm: 160, root: 60, mode: 'major', prog: [0, 4, 5, 3, 0, 4, 3, 4], seed: 23, duty: 0.125, arp: true, drums: 1 },
  { name: 'Rizo Infinito', bpm: 140, root: 62, mode: 'dorian', prog: [0, 3, 0, 3, 5, 4, 0, 4], seed: 37, duty: 0.5, arp: false, drums: 2 },
  { name: 'Neón de Medianoche', bpm: 128, root: 55, mode: 'minor', prog: [0, 0, 5, 5, 3, 3, 4, 4], seed: 41, duty: 0.25, arp: true, drums: 2 },
  { name: 'Cazadores del Cielo', bpm: 168, root: 59, mode: 'minor', prog: [0, 6, 5, 4, 0, 6, 5, 4], seed: 53, duty: 0.125, arp: false, drums: 0 },
  { name: 'Embudo Loco', bpm: 156, root: 64, mode: 'mixolydian', prog: [0, 6, 3, 0, 0, 6, 3, 4], seed: 67, duty: 0.25, arp: true, drums: 1 },
  { name: 'Vuelta Rápida', bpm: 172, root: 61, mode: 'major', prog: [0, 5, 3, 4, 0, 5, 1, 4], seed: 71, duty: 0.5, arp: true, drums: 0 },
  { name: 'Misión Relámpago', bpm: 146, root: 56, mode: 'minor', prog: [0, 3, 4, 0, 5, 3, 6, 4], seed: 83, duty: 0.25, arp: false, drums: 2 },
  { name: 'Jefe Final', bpm: 138, root: 52, mode: 'minor', prog: [0, 1, 0, 1, 5, 4, 5, 4], seed: 97, duty: 0.125, arp: true, drums: 1 },
  { name: 'Salto al Vacío', bpm: 162, root: 63, mode: 'dorian', prog: [0, 6, 3, 4, 0, 6, 5, 4], seed: 101, duty: 0.25, arp: true, drums: 0 },
];

const SCALES: Record<Mode, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
};

const STEPS = 16;
const BARS = 8;

interface Pattern {
  lead: number[];
  leadLen: number[];
  bass: number[];
  arp: number[];
  kick: boolean[];
  snare: boolean[];
  hat: boolean[];
}

/** Nota MIDI del grado g de la escala (admite grados negativos y por encima de la octava) */
function degree(def: SongDef, g: number) {
  const sc = SCALES[def.mode];
  const o = Math.floor(g / 7);
  return def.root + o * 12 + sc[((g % 7) + 7) % 7];
}

function compose(def: SongDef): Pattern {
  const rand = mulberry32(def.seed * 977 + 5);
  const n = STEPS * BARS;
  const p: Pattern = { lead: Array(n).fill(-1), leadLen: Array(n).fill(0), bass: Array(n).fill(-1), arp: Array(n).fill(-1), kick: Array(n).fill(false), snare: Array(n).fill(false), hat: Array(n).fill(false) };
  // Ritmo de dos motivos de un compás (A y B)
  const rhythm = () => {
    const on: boolean[] = [];
    for (let s = 0; s < STEPS; s++) {
      const strong = s % 4 === 0;
      const eighth = s % 2 === 0;
      on.push(strong ? rand() < 0.85 : eighth ? rand() < 0.55 : rand() < 0.18);
    }
    on[0] = true;
    return on;
  };
  // Contorno melódico: saltos pequeños en grados de la escala
  const contour = () => Array.from({ length: STEPS }, () => Math.floor(rand() * 5) - 2);
  const motifs = [
    { r: rhythm(), c: contour() },
    { r: rhythm(), c: contour() },
  ];
  // Forma: A A' B A'' (cada letra, dos compases)
  const form = [0, 0, 0, 0, 1, 1, 0, 0];
  let g = 7 + 2; // en la octava de arriba (más brillante)
  for (let bar = 0; bar < BARS; bar++) {
    const chord = def.prog[bar];
    const m = motifs[form[bar]];
    const vary = bar === 2 || bar === 3 || bar === 6;
    for (let s = 0; s < STEPS; s++) {
      const i = bar * STEPS + s;
      if (m.r[s] && !(vary && s === 14 && rand() < 0.5)) {
        if (s % 4 === 0) {
          // En los tiempos fuertes, una nota del acorde cerca de la anterior
          const tones = [chord, chord + 2, chord + 4].map((x) => x + 7);
          let best = tones[0];
          for (const t of [...tones, ...tones.map((x) => x + 7)]) if (Math.abs(t - g) < Math.abs(best - g)) best = t;
          g = best;
        } else g += m.c[s] + (vary ? (rand() < 0.3 ? 1 : 0) : 0);
        g = Math.max(5, Math.min(16, g));
        // Final de frase en la tónica
        if (bar === BARS - 1 && s >= 12) g = 7;
        p.lead[i] = degree(def, g);
        let len = 1;
        while (s + len < STEPS && !m.r[s + len] && len < 4) len++;
        p.leadLen[i] = len;
      }
      // Bajo: raíz y octava en corcheas
      if (s % 2 === 0) p.bass[i] = degree(def, chord) - 24 + (s % 4 === 2 ? 12 : 0);
      // Arpegio en semicorcheas
      if (def.arp) p.arp[i] = degree(def, chord + [0, 2, 4, 7][s % 4]);
      // Batería
      if (def.drums === 0) {
        p.kick[i] = s % 4 === 0;
        p.snare[i] = s % 8 === 4;
        p.hat[i] = s % 2 === 0;
      } else if (def.drums === 1) {
        p.kick[i] = s === 0 || s === 6 || s === 8 || s === 14;
        p.snare[i] = s === 4 || s === 12;
        p.hat[i] = s % 2 === 0 || s % 4 === 3;
      } else {
        p.kick[i] = s === 0 || s === 3 || s === 10;
        p.snare[i] = s === 4 || s === 12 || (s === 15 && bar % 2 === 1);
        p.hat[i] = true;
      }
    }
  }
  return p;
}

const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export class ChipMusic {
  private gain: GainNode;
  private noise: AudioBuffer;
  private waves = new Map<number, PeriodicWave>();
  private timer = 0;
  private step = 0;
  private next = 0;
  private pat: Pattern | null = null;
  private def: SongDef | null = null;
  current = -1;

  constructor(
    private ctx: AudioContext,
    out: AudioNode,
  ) {
    this.gain = ctx.createGain();
    this.gain.gain.value = 0;
    this.gain.connect(out);
    const len = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  /** Onda de pulso con el ancho dado (el sonido clásico de las consolas de 8 bits) */
  private pulse(duty: number) {
    let w = this.waves.get(duty);
    if (!w) {
      const N = 32;
      const re = new Float32Array(N);
      const im = new Float32Array(N);
      for (let k = 1; k < N; k++) im[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty);
      w = this.ctx.createPeriodicWave(re, im);
      this.waves.set(duty, w);
    }
    return w;
  }

  play(index: number) {
    this.stop();
    const i = ((index % SONGS.length) + SONGS.length) % SONGS.length;
    this.def = SONGS[i];
    this.pat = compose(this.def);
    this.current = i;
    this.step = 0;
    this.next = this.ctx.currentTime + 0.1;
    this.gain.gain.cancelScheduledValues(this.ctx.currentTime);
    this.gain.gain.setTargetAtTime(0.5, this.ctx.currentTime, 0.3);
    this.timer = window.setInterval(() => this.schedule(), 40);
    return this.def.name;
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = 0;
    this.current = -1;
    this.gain.gain.cancelScheduledValues(this.ctx.currentTime);
    this.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15);
  }

  private schedule() {
    const def = this.def;
    const p = this.pat;
    if (!def || !p) return;
    const dt = 60 / def.bpm / 4;
    // Si la pestaña estuvo dormida, no recuperar el retraso de golpe
    if (this.next < this.ctx.currentTime - 0.2) this.next = this.ctx.currentTime + 0.05;
    while (this.next < this.ctx.currentTime + 0.25) {
      const i = this.step % p.lead.length;
      const t = this.next;
      if (p.lead[i] >= 0) this.note(midiHz(p.lead[i]), t, dt * p.leadLen[i] * 0.92, 0.16, this.pulse(def.duty));
      if (p.bass[i] >= 0) this.note(midiHz(p.bass[i]), t, dt * 1.8, 0.22, 'triangle');
      if (p.arp[i] >= 0) this.note(midiHz(p.arp[i]), t, dt * 0.6, 0.045, this.pulse(0.5));
      if (p.kick[i]) this.kick(t);
      if (p.snare[i]) this.hit(t, 0.12, 1800, 0.22);
      if (p.hat[i]) this.hit(t, 0.03, 7000, 0.06);
      this.next += dt;
      this.step++;
    }
  }

  private note(freq: number, t: number, dur: number, vol: number, wave: OscillatorType | PeriodicWave) {
    const o = this.ctx.createOscillator();
    if (wave instanceof PeriodicWave) o.setPeriodicWave(wave);
    else o.type = wave;
    o.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.setValueAtTime(vol * 0.7, t + Math.min(dur * 0.4, 0.06));
    g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(g).connect(this.gain);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private kick(t: number) {
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    o.connect(g).connect(this.gain);
    o.start(t);
    o.stop(t + 0.16);
  }

  private hit(t: number, dur: number, freq: number, vol: number) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(this.gain);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }
}
