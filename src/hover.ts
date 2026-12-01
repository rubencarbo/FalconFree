import * as THREE from 'three';
import { Flight, JetModel, type FlightInput, type PlaneVariant } from './jet';
import { mulberry32 } from './world/noise';
import type { Box, CityGen } from './world/city';

/**
 * Rasante GP, carrera antigravedad: una pista cerrada que serpentea por el escenario,
 * con muros, bandas, placas de turbo y rivales. Los aviones flotan pegados a la pista.
 */

/** Medidas de la pista (ajustables para probar): ancho y radio mínimo de las curvas (m) */
export const TRACK = { w: 36, minRadius: 300 };
/** Separación entre muestras de la pista (m) */
const DS = 4;
/**
 * Velocidad real de crucero (m/s). Como en F-Zero o WipEout, el marcador enseña una cifra mayor
 * (SPEED_SHOW): la sensación de velocidad la dan la cámara y el decorado, y la nave sigue siendo
 * controlable a lo ancho de la pista.
 */
export const VMAX = 160;
/** Multiplicador de la velocidad que se muestra (160 m/s → 1040 km/h) */
export const SPEED_SHOW = 1.8;
/** Ajustes de manejo (afinados con simulaciones de carreras; se pueden cambiar en caliente para probar) */
export const HANDLING = {
  /** giro máximo de la nave con la dirección a tope (rad/s); derrapando, un 45 % más */
  yaw: 1.1,
  /** respuesta de la dirección (s): casi inmediata, como en F-Zero, WipEout o Mario Kart */
  tau: 0.06,
  /** curva del stick (1 = lineal): algo más fino en los toques pequeños */
  expo: 1.25,
  /** freno por segundo al ir arrastrándose pegado al muro (suave: solo se nota si se abusa) */
  scrape: 0.03,
  /** cuánto tarda en recuperar la velocidad punta (s) */
  accTau: 2,
  /** velocidad con el turbo respecto a la punta */
  boost: 1.3,
  /** velocidad de referencia para el desplazamiento lateral (m/s) */
  latRef: 120,
};
export const YAW_RATE = HANDLING.yaw;
/** Ritmo de los rivales: nivel base, diferencia entre el peor y el mejor, y cuánto esperan al jugador */
export const RIVAL = { skill0: 0.78, skillSpan: 0.09, aheadDist: 6000, aheadMin: 0.92, behindDist: 4000, behindMax: 1.04 };
/** Ritmo base de los rivales en cada nivel (fácil, normal y difícil) */
export const LEVEL_SKILL = [0.72, 0.78, 0.86];
/** Altura a la que flota la nave sobre la pista (m) */
const HOVER = 2.3;
/** Tamaño de las naves respecto a los aviones normales */
export const SHIP_SCALE = 0.2;
/** Radio de choque entre naves (m) */
const SHIP_R = 1.3;

/** Colores de un circuito (asfalto, líneas y bandas en 0..255; muros en 0..1) */
export interface TrackTheme {
  road: number[];
  line: number[];
  kerbA: number[];
  kerbB: number[];
  wall: number[];
  wallTop: number[];
}

/** Circuito de Rasante GP: trazado, colores y elementos (loops, saltos, estrechamientos y sorpresas) */
export interface Circuit {
  id: string;
  name: string;
  desc: string;
  /** puntas de la estrella del trazado, tamaño y lo variadas que son (más = más curvas distintas) */
  shape: { n: number; size: number; notch: number; min: number; spread: number };
  loops: number;
  jumps: number;
  narrows: number;
  boxes: number;
  barriers: number;
  recharge: boolean;
  theme: TrackTheme;
}

export const CIRCUITS: Circuit[] = [
  {
    id: 'gp',
    name: 'Gran Premio',
    desc: 'El clásico: un loop, dos saltos y un embudo',
    shape: { n: 13, size: 1, notch: 0.6, min: 0.78, spread: 0.45 },
    loops: 1,
    jumps: 2,
    narrows: 1,
    boxes: 2,
    barriers: 0,
    recharge: true,
    theme: { road: [70, 76, 88], line: [225, 225, 215], kerbA: [214, 50, 60], kerbB: [240, 240, 240], wall: [0.12, 0.5, 0.46], wallTop: [0.55, 0.95, 0.85] },
  },
  {
    id: 'serpentina',
    name: 'Serpentina',
    desc: 'Curvas enlazadas, dos embudos y una barrera móvil',
    shape: { n: 17, size: 1.05, notch: 0.66, min: 0.8, spread: 0.36 },
    loops: 0,
    jumps: 1,
    narrows: 2,
    boxes: 2,
    barriers: 1,
    recharge: true,
    theme: { road: [62, 52, 82], line: [255, 214, 80], kerbA: [255, 196, 40], kerbB: [40, 30, 60], wall: [0.55, 0.16, 0.5], wallTop: [1, 0.55, 0.9] },
  },
  {
    id: 'saltos',
    name: 'Los Saltos',
    desc: 'Rectas larguísimas y tres saltos al vacío',
    shape: { n: 9, size: 1.1, notch: 0.68, min: 0.85, spread: 0.3 },
    loops: 0,
    jumps: 3,
    narrows: 1,
    boxes: 3,
    barriers: 0,
    recharge: false,
    theme: { road: [120, 98, 72], line: [255, 255, 255], kerbA: [40, 110, 230], kerbB: [250, 250, 250], wall: [0.85, 0.42, 0.12], wallTop: [1, 0.8, 0.45] },
  },
  {
    id: 'rizo',
    name: 'Doble Rizo',
    desc: 'Dos loops y un salto: la cámara da la vuelta',
    shape: { n: 11, size: 1.15, notch: 0.65, min: 0.8, spread: 0.4 },
    loops: 2,
    jumps: 1,
    narrows: 1,
    boxes: 2,
    barriers: 0,
    recharge: true,
    theme: { road: [46, 66, 104], line: [200, 240, 255], kerbA: [250, 250, 250], kerbB: [30, 160, 230], wall: [0.1, 0.42, 0.75], wallTop: [0.6, 0.9, 1] },
  },
  {
    id: 'embudo',
    name: 'El Embudo',
    desc: 'Tres estrechamientos y barreras que cruzan la pista',
    shape: { n: 12, size: 1, notch: 0.62, min: 0.8, spread: 0.42 },
    loops: 1,
    jumps: 1,
    narrows: 3,
    boxes: 2,
    barriers: 2,
    recharge: true,
    theme: { road: [40, 52, 44], line: [255, 150, 40], kerbA: [255, 120, 20], kerbB: [20, 20, 20], wall: [0.3, 0.6, 0.1], wallTop: [0.8, 1, 0.4] },
  },
  {
    id: 'neon',
    name: 'Neón',
    desc: 'Asfalto negro y líneas de neón, con loop, saltos y sorpresas',
    shape: { n: 14, size: 1, notch: 0.62, min: 0.78, spread: 0.45 },
    loops: 1,
    jumps: 2,
    narrows: 1,
    boxes: 3,
    barriers: 1,
    recharge: true,
    theme: { road: [24, 24, 32], line: [60, 255, 240], kerbA: [255, 40, 200], kerbB: [30, 30, 40], wall: [0.6, 0.1, 0.55], wallTop: [0.3, 1, 0.95] },
  },
];

export interface HoverTrack {
  length: number;
  n: number;
  pos: Float32Array;
  tan: Float32Array;
  right: Float32Array;
  up: Float32Array;
  /** curvatura horizontal con signo (izquierda +) */
  k: Float32Array;
  pads: { s: number; u: number }[];
  /** tipo de cada muestra: 0 pista normal · 1 loop · 2 hueco de salto (sin pista) */
  kind: Uint8Array;
  /** saltos: borde de la rampa (s0) y fin del hueco (s1) */
  jumps: { s0: number; s1: number }[];
  /** loops: principio y fin (s) */
  loops: { s0: number; s1: number }[];
  /** medio ancho de la pista en cada muestra (más estrecho en los embudos) */
  half: Float32Array;
  /** embudos (s0..s1, ya estrechos entre a y b) */
  narrows: { s0: number; s1: number }[];
  /** filas de cajas sorpresa */
  boxes: { s: number; u: number }[];
  /** franja de recarga del turbo (como el foso de F-Zero): de s0 a s1, en un lado */
  recharge: { s0: number; s1: number; side: number } | null;
  /** barreras que cruzan la pista de lado a lado */
  barriers: { s: number; amp: number; ph: number; w: number }[];
  theme: TrackTheme;
}

/** Radio de los loops (m) y gravedad de los saltos (m/s², más fuerte que la real para que sean ágiles) */
const LOOP_R = 55;
const GRAVITY = 45;
/** Ángulo de salida de las rampas (rad) y largo del hueco (m) */
const KICK = 0.21;
const GAP = 80;

export interface Racer {
  id: string;
  name: string;
  color: string;
  player: boolean;
  s: number;
  u: number;
  v: number;
  vu: number;
  lap: number;
  finished: number | null;
  /** turbo extra de las placas (m/s) */
  padBoost: number;
  /** ángulo de la nave respecto a la pista (rad, + hacia la derecha) */
  psi: number;
  /** velocidad de giro actual (rad/s) */
  yawV: number;
  /** energía del turbo (0..1) */
  energy: number;
  /** carga del turbo de derrape (0..1) y si estaba derrapando */
  drift: number;
  drifting: boolean;
  /** tiempo a rebufo de otra nave (s) */
  draft: number;
  /** ya ha usado (o perdido) la salida perfecta */
  startDone: boolean;
  /** tiempo con el turbo pulsado antes de la salida (s) */
  preHold: number;
  /** en el aire (salto): altura sobre la pista, velocidad vertical y tiempo en el aire */
  air: boolean;
  h: number;
  vy: number;
  airT: number;
  /** cayendo al vacío (s que quedan hasta reaparecer) */
  fallT: number;
  steer: number;
  skill: number;
  lane: number;
  jet?: JetModel;
  /** sombra sobre la pista (se ve a qué altura flota y dónde está) */
  shadow?: THREE.Mesh;
  fl?: Flight;
  wallT: number;
  /** daños por disparos (0..0,75): va más lenta y echa humo; se repara sola poco a poco */
  dmg: number;
  /** espera hasta el siguiente disparo (s) */
  gunCd: number;
  /** multijugador: id del jugador al que representa (su nave la mueve la red) */
  remote?: string;
  /** multijugador: último estado recibido y hora local de llegada */
  net?: { s: number; u: number; l: number; p: number; h: number; v: number; d: number; f?: number; t: number };
  /** supertiro de una caja sorpresa: disparos dobles mientras dure (s) */
  superT: number;
  /** ya ha avisado de la franja de recarga en esta pasada */
  inPit: boolean;
}

export type HoverEvent =
  | { type: 'lap'; lap: number; time: number }
  | { type: 'finish'; place: number; time: number }
  | { type: 'wall' }
  | { type: 'pad' }
  | { type: 'drift'; power: number }
  | { type: 'start'; perfect: boolean }
  | { type: 'jump' }
  | { type: 'land'; air: number }
  | { type: 'fall' }
  | { type: 'loop' }
  | { type: 'shot'; hit: boolean; at: THREE.Vector3; to?: string; dmg?: number }
  | { type: 'box'; kind: 'turbo' | 'energia' | 'supertiro' }
  | { type: 'bump' }
  | { type: 'recharge' }
  | { type: 'narrow' };

const RIVALS: { name: string; color: number; body: number; variant: PlaneVariant }[] = [
  { name: 'Vespa', color: 0xffd040, body: 0x2a2e36, variant: 'falcon' },
  { name: 'Cobra', color: 0x40e070, body: 0x30343c, variant: 'storm' },
  { name: 'Drone', color: 0xff5070, body: 0x2a2a30, variant: 'mantis' },
  { name: 'Max', color: 0x50b0ff, body: 0x343a44, variant: 'specter' },
  { name: 'Stix', color: 0xc070ff, body: 0x2c2c34, variant: 'comet' },
  { name: 'Turbo', color: 0xff8a30, body: 0x383c44, variant: 'phoenix' },
];

// ---------------------------------------------------------------- Pista
/** Vuelve a muestrear una línea cerrada cada DS metros */
function resample(Q: THREE.Vector3[]): THREE.Vector3[] {
  const m = Q.length;
  const acc = [0];
  for (let i = 0; i < m; i++) acc.push(acc[i] + Q[i].distanceTo(Q[(i + 1) % m]));
  const L = acc[m];
  const n = Math.round(L / DS);
  const out: THREE.Vector3[] = [];
  let j = 0;
  for (let i = 0; i < n; i++) {
    const d = (i * L) / n;
    while (acc[j + 1] < d) j++;
    const t = (d - acc[j]) / Math.max(1e-6, acc[j + 1] - acc[j]);
    out.push(Q[j].clone().lerp(Q[(j + 1) % m], t));
  }
  return out;
}

/** Curvatura horizontal de cada muestra, igual que la usa la física (con el mismo suavizado) */
function flatCurv(Q: THREE.Vector3[]): number[] {
  const m = Q.length;
  const hd = Q.map((_, i) => {
    const a = Q[(i + 1) % m];
    const b = Q[(i - 1 + m) % m];
    return Math.atan2(-(a.x - b.x), -(a.z - b.z));
  });
  const k = hd.map((_, i) => {
    const d = hd[(i + 1) % m] - hd[(i - 1 + m) % m];
    return Math.atan2(Math.sin(d), Math.cos(d)) / (2 * DS);
  });
  return k.map((_, i) => {
    let s = 0;
    for (let d = -6; d <= 6; d++) s += k[(i + d + m) % m];
    return s / 13;
  });
}

/**
 * Suaviza solo donde haga falta hasta que ninguna curva baje del radio mínimo. Así todas se pueden
 * tomar a fondo con la dirección a medio gas, como en los circuitos de F-Zero o Mario Kart.
 */
function enforceRadius(P: THREE.Vector3[], minR: number): THREE.Vector3[] {
  let Q = P.map((p) => p.clone());
  const lim = 1 / minR;
  for (let it = 0; it < 400; it++) {
    const k = flatCurv(Q);
    const m = Q.length;
    let worst = 0;
    for (const v of k) worst = Math.max(worst, Math.abs(v));
    if (worst < lim * 0.97) break;
    // Zona a suavizar: las muestras demasiado curvas y sus vecinas
    const w = new Float32Array(m);
    for (let i = 0; i < m; i++)
      if (Math.abs(k[i]) > lim * 0.9) for (let d = -25; d <= 25; d++) w[(i + d + m) % m] = Math.max(w[(i + d + m) % m], 1 - Math.abs(d) / 26);
    Q = Q.map((p, i) => {
      if (!w[i]) return p;
      const q = new THREE.Vector3();
      for (let d = -5; d <= 5; d++) q.add(Q[(i + d + m) % m]);
      return p.clone().lerp(q.multiplyScalar(1 / 11), 0.6 * w[i]);
    });
    if (it % 4 === 3) Q = resample(Q);
  }
  return resample(Q);
}

export function buildTrack(gen: CityGen, seed: number, c: Circuit = CIRCUITS[0]): HoverTrack {
  const rand = mulberry32(seed * 7919 + 17);
  // Bucle con forma de estrella irregular alrededor del origen (nunca se cruza consigo mismo)
  const N = c.shape.n;
  const base = (gen.isReal ? 950 : 1150) * c.shape.size;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + (rand() - 0.5) * 0.28;
    // Radios variados: rectas largas, curvas abiertas y alguna más cerrada para derrapar (sin horquillas)
    const r = base * (i % 4 === 2 ? c.shape.notch + rand() * 0.15 : c.shape.min + rand() * c.shape.spread);
    pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
  }
  // Trazado fluido: se suaviza hasta que ninguna curva baje del radio mínimo (todas tomables sin ayuda)
  let loop = new THREE.CatmullRomCurve3(pts, true, 'centripetal').getSpacedPoints(Math.ceil(new THREE.CatmullRomCurve3(pts, true, 'centripetal').getLength() / DS));
  loop.pop();
  for (let it = 0; it < 160; it++) {
    const m = loop.length;
    let kMax = 0;
    for (const v of flatCurv(loop)) kMax = Math.max(kMax, Math.abs(v));
    if (kMax < 1 / TRACK.minRadius) break;
    loop = loop.map((_, i) => {
      const q = new THREE.Vector3();
      for (let d = -8; d <= 8; d++) q.add(loop[(i + d + m) % m]);
      return q.multiplyScalar(1 / 17);
    });
    if (it % 5 === 4) loop = resample(loop);
  }
  const curve = new THREE.CatmullRomCurve3(loop.filter((_, i) => i % 6 === 0), true, 'centripetal');
  const L = curve.getLength();
  let n = Math.ceil(L / DS);
  // Garantía: ninguna curva más cerrada que el radio mínimo (medida igual que en la física)
  const P: THREE.Vector3[] = enforceRadius(curve.getSpacedPoints(n).slice(0, n), TRACK.minRadius);
  n = P.length;
  // Alturas: por encima del relieve (envolvente), suavizadas, con lomas suaves
  const g = P.map((p) => Math.max(0, gen.groundAt(p.x, p.z)));
  const env = g.map((_, i) => {
    let m = 0;
    for (let d = -50; d <= 50; d += 2) m = Math.max(m, g[(i + d + n) % n]);
    return m;
  });
  const smooth = (a: number[], w: number) =>
    a.map((_, i) => {
      let s = 0;
      for (let d = -w; d <= w; d++) s += a[(i + d + n) % n];
      return s / (2 * w + 1);
    });
  let h = smooth(smooth(env, 30), 30);
  const phase = rand() * Math.PI * 2;
  h = h.map((v, i) => Math.max(v, g[i]) + 3.5 + 5 * (1 + Math.sin((i / n) * Math.PI * 6 + phase)));
  h = smooth(h, 8);
  for (let i = 0; i < n; i++) P[i].y = Math.max(h[i], g[i] + 2.5);
  // La salida, en la recta más larga (parrilla sin peralte)
  {
    const hd = P.map((_, i) => {
      const a = P[(i + 1) % n];
      const b = P[(i - 1 + n) % n];
      return Math.atan2(-(a.x - b.x), -(a.z - b.z));
    });
    const kk = hd.map((_, i) => Math.abs(Math.atan2(Math.sin(hd[(i + 1) % n] - hd[i]), Math.cos(hd[(i + 1) % n] - hd[i]))));
    let best = 0;
    let bv = Infinity;
    for (let i = 0; i < n; i += 4) {
      let m = 0;
      for (let d = -40; d <= 50; d++) m = Math.max(m, kk[(i + d + n) % n]);
      if (m < bv) {
        bv = m;
        best = i;
      }
    }
    const rot = P.slice(best).concat(P.slice(0, best));
    P.splice(0, n, ...rot);
  }
  // Curvatura plana (para buscar rectas donde poner loops y saltos)
  const flatK = (Q: THREE.Vector3[]) => {
    const m = Q.length;
    const hd = Q.map((_, i) => {
      const a2 = Q[(i + 1) % m];
      const b2 = Q[(i - 1 + m) % m];
      return Math.atan2(-(a2.x - b2.x), -(a2.z - b2.z));
    });
    return hd.map((_, i) => Math.abs(Math.atan2(Math.sin(hd[(i + 1) % m] - hd[i]), Math.cos(hd[(i + 1) % m] - hd[i]))) / DS);
  };
  /** Curvatura máxima en una ventana (para escoger el tramo más recto disponible) */
  const maxK = (kk: number[], i: number, len: number) => {
    let m = 0;
    for (let d = -6; d <= len; d++) m = Math.max(m, kk[(i + d + kk.length) % kk.length]);
    return m;
  };
  const Y = new THREE.Vector3(0, 1, 0);
  // ---- Loop: en una recta larga de la mitad de la vuelta, con un pequeño desplazamiento lateral
  // (tirabuzón) para que la salida no choque con la entrada; luego una ese suave vuelve al trazado
  let kind: number[] = P.map(() => 0);
  const loopFrames = new Map<number, THREE.Vector3>();
  const loopRanges = c.loops >= 2 ? [[0.18, 0.48], [0.55, 0.88]] : c.loops === 1 ? [[0.25, 0.8]] : [];
  for (const [r0, r1] of loopRanges) {
    const nn = P.length;
    const kk = flatK(P);
    const span = 110;
    // El tramo más recto de su parte de la vuelta (sin pisar otro loop)
    let a = -1;
    let best = Infinity;
    for (let i = Math.floor(nn * r0); i < Math.floor(nn * r1) - span; i += 2) {
      let busy = false;
      for (let d = -40; d <= span + 40 && !busy; d++) if (kind[(i + d + nn) % nn] !== 0) busy = true;
      if (busy) continue;
      const m = maxK(kk, i, span);
      if (m < best) {
        best = m;
        a = i;
      }
    }
    if (a > 0 && best < 1 / 260) {
      const A = P[a].clone();
      const B = P[a + span].clone();
      const T0 = B.clone().sub(A).setY(0).normalize();
      const R0 = new THREE.Vector3().crossVectors(T0, Y).normalize();
      const shift = TRACK.w + 10;
      const m = Math.round((2 * Math.PI * LOOP_R) / DS);
      const loopPts: THREE.Vector3[] = [];
      for (let j = 0; j < m; j++) {
        const th = (j / m) * Math.PI * 2;
        loopPts.push(A.clone().addScaledVector(T0, LOOP_R * Math.sin(th)).addScaledVector(Y, LOOP_R * (1 - Math.cos(th))).addScaledVector(R0, (shift * j) / m));
      }
      const E = A.clone().addScaledVector(R0, shift);
      const cnt = Math.round(B.distanceTo(A) / DS);
      const trans: THREE.Vector3[] = [];
      for (let j = 0; j < cnt; j++) {
        const t = j / cnt;
        const sm = t * t * (3 - 2 * t);
        trans.push(A.clone().lerp(B, t).addScaledVector(R0, shift * (1 - sm)).setY(E.y + (B.y - E.y) * t));
      }
      const head = P.slice(0, a);
      const tail = P.slice(a + span);
      const newP = [...head, ...loopPts, ...trans, ...tail];
      kind = [...kind.slice(0, a), ...loopPts.map(() => 1), ...trans.map(() => 0), ...kind.slice(a + span)];
      for (let j = 0; j < m; j++) loopFrames.set(head.length + j, R0);
      P.splice(0, P.length, ...newP);
    }
  }
  n = P.length;
  // Las uniones de los loops con el trazado pueden dejar un codo: se suaviza solo ahí (sin tocar el loop)
  for (let it = 0; it < 80; it++) {
    const kk = flatCurv(P);
    let bad = false;
    for (let i = 0; i < n; i++) {
      if (Math.abs(kk[i]) < 1 / (TRACK.minRadius * 0.95)) continue;
      let nearLoop = false;
      for (let d = -8; d <= 8 && !nearLoop; d++) if (kind[(i + d + n) % n] === 1) nearLoop = true;
      if (nearLoop) continue;
      bad = true;
      for (let d = -10; d <= 10; d++) {
        const q = (i + d + n) % n;
        let ok = true;
        for (let e = -5; e <= 5 && ok; e++) if (kind[(q + e + n) % n] === 1) ok = false;
        if (!ok) continue;
        let ax = 0;
        let az = 0;
        for (let e = -4; e <= 4; e++) {
          ax += P[(q + e + n) % n].x;
          az += P[(q + e + n) % n].z;
        }
        P[q].x += (ax / 9 - P[q].x) * 0.5;
        P[q].z += (az / 9 - P[q].z) * 0.5;
      }
    }
    if (!bad) break;
  }
  // ---- Saltos: rampa con chevrones, hueco sin pista y aterrizaje, en rectas lejos de la salida y del loop
  const jumps: { s0: number; s1: number }[] = [];
  const nJumps = c.jumps;
  {
    const kk = flatK(P);
    const gapN = Math.round(GAP / DS);
    const need = 15 + gapN + 15;
    const free = (i: number) => {
      for (let d = -70; d <= need + 40; d++) if (kind[(i + d + n) % n] !== 0) return false;
      return true;
    };
    // Los dos tramos más rectos libres (lejos de la salida, del loop y entre sí)
    const cands: { i: number; m: number }[] = [];
    for (let i = 200; i < n - need - 60; i += 3) if (free(i)) cands.push({ i, m: maxK(kk, i - 15, need) });
    cands.sort((x, y) => x.m - y.m);
    const chosen: number[] = [];
    for (const cd of cands) {
      if (chosen.length >= nJumps || cd.m > 1 / 400) break;
      if (chosen.some((q) => Math.abs(q - cd.i) < 220)) continue;
      chosen.push(cd.i);
    }
    for (const i of chosen.sort((x, y) => x - y)) {
      // Loma alrededor del salto (más vacío bajo el hueco) y rampa de 60 m antes del borde
      for (let d = -70; d <= gapN + 70; d++) {
        const idx = (i + d + n) % n;
        const t = Math.min(1, Math.max(0, d < 0 ? 1 + d / 70 : d > gapN ? 1 - (d - gapN) / 70 : 1));
        P[idx].y += 9 * (t * t * (3 - 2 * t));
      }
      for (let d = -15; d <= 0; d++) P[(i + d + n) % n].y += 3.2 * (1 + d / 15);
      // El hueco sigue la línea entre el borde y el aterrizaje (solo cuenta para la física)
      const y0 = P[i].y;
      const y1 = P[(i + gapN + 1) % n].y;
      for (let d = 1; d <= gapN; d++) {
        P[(i + d) % n].y = y0 + ((y1 - y0) * d) / (gapN + 1);
        kind[(i + d) % n] = 2;
      }
      jumps.push({ s0: i * DS, s1: (i + gapN + 1) * DS });
    }
  }
  // ---- Marco de cada muestra (con peralte en las curvas; en el loop, el «arriba» mira al centro)
  const pos = new Float32Array(n * 3);
  const tan = new Float32Array(n * 3);
  const right = new Float32Array(n * 3);
  const up = new Float32Array(n * 3);
  const k = new Float32Array(n);
  const yaw = (t: THREE.Vector3) => Math.atan2(-t.x, -t.z);
  const T: THREE.Vector3[] = P.map((_, i) => P[(i + 1) % n].clone().sub(P[(i - 1 + n) % n]).normalize());
  for (let i = 0; i < n; i++) {
    if (kind[i] === 1 || kind[(i + 1) % n] === 1 || kind[(i - 1 + n) % n] === 1) {
      k[i] = 0;
      continue;
    }
    let d = yaw(T[(i + 1) % n]) - yaw(T[(i - 1 + n) % n]);
    d = Math.atan2(Math.sin(d), Math.cos(d));
    k[i] = d / (2 * DS);
  }
  const ksm = (a: number[], w: number) =>
    a.map((_, i) => {
      let sum = 0;
      for (let d = -w; d <= w; d++) sum += a[(i + d + n) % n];
      return sum / (2 * w + 1);
    });
  const ks = ksm(Array.from(k), 6);
  for (let i = 0; i < n; i++) {
    const t = T[i];
    let rb: THREE.Vector3;
    if (kind[i] === 1) {
      k[i] = 0;
      rb = loopFrames.get(i)!.clone();
    } else {
      k[i] = ks[i];
      const r = new THREE.Vector3().crossVectors(t, Y).normalize();
      // Curva a la izquierda (k > 0): el borde derecho sube
      const bank = THREE.MathUtils.clamp(ks[i] * 45, -0.2, 0.2);
      rb = r.clone().multiplyScalar(Math.cos(bank)).addScaledVector(Y, Math.sin(bank)).normalize();
    }
    const ub = new THREE.Vector3().crossVectors(rb, t).normalize();
    pos.set([P[i].x, P[i].y, P[i].z], i * 3);
    tan.set([t.x, t.y, t.z], i * 3);
    right.set([rb.x, rb.y, rb.z], i * 3);
    up.set([ub.x, ub.y, ub.z], i * 3);
  }
  // Zonas ocupadas (para no amontonar elementos): loops, saltos con su rampa y la salida
  const used = new Uint8Array(n);
  const mark = (i0: number, i1: number) => {
    for (let i = i0; i <= i1; i++) used[(i + n) % n] = 1;
  };
  for (let i = 0; i < n; i++) if (kind[i] !== 0) mark(i - 30, i + 30);
  for (const j of jumps) mark(j.s0 / DS - 40, j.s1 / DS + 25);
  mark(-20, 30);
  const freeAt = (i0: number, len: number, kmax: number) => {
    for (let d = 0; d <= len; d++) {
      const q = (i0 + d + n) % n;
      if (used[q] || Math.abs(k[q]) > kmax) return false;
    }
    return true;
  };
  // Franja de recarga en la recta de salida (el foso de F-Zero)
  let recharge: HoverTrack['recharge'] = null;
  if (c.recharge && freeAt(32, 45, 1 / 350)) {
    recharge = { s0: 32 * DS, s1: 77 * DS, side: rand() < 0.5 ? -1 : 1 };
    mark(28, 80);
  }
  // Embudos: la pista se estrecha a algo más de la mitad durante unos 240 m
  const half = new Float32Array(n).fill(TRACK.w / 2);
  const narrows: { s0: number; s1: number }[] = [];
  for (let tries = 0; tries < 400 && narrows.length < c.narrows; tries++) {
    const i0 = 60 + Math.floor(rand() * (n - 200));
    const len = 95;
    if (!freeAt(i0 - 5, len + 10, 1 / 420)) continue;
    for (let d = 0; d <= len; d++) {
      const t = Math.min(1, d / 18, (len - d) / 18);
      const sm = t * t * (3 - 2 * t);
      half[(i0 + d) % n] = TRACK.w / 2 - sm * TRACK.w * 0.21;
    }
    narrows.push({ s0: i0 * DS, s1: (i0 + len) * DS });
    mark(i0 - 25, i0 + len + 25);
  }
  // Barreras que cruzan la pista
  const barriers: HoverTrack['barriers'] = [];
  for (let tries = 0; tries < 300 && barriers.length < c.barriers; tries++) {
    const i0 = 80 + Math.floor(rand() * (n - 200));
    if (!freeAt(i0 - 40, 70, 1 / 380)) continue;
    barriers.push({ s: i0 * DS, amp: TRACK.w / 2 - 6, ph: rand() * Math.PI * 2, w: 8 });
    mark(i0 - 45, i0 + 30);
  }
  // Cajas sorpresa: filas de tres a lo ancho
  const boxes: { s: number; u: number }[] = [];
  let rows = 0;
  for (let tries = 0; tries < 300 && rows < c.boxes; tries++) {
    const i0 = 60 + Math.floor(rand() * (n - 160));
    if (!freeAt(i0 - 20, 40, 1 / 300)) continue;
    for (const u of [-TRACK.w / 4, 0, TRACK.w / 4]) boxes.push({ s: i0 * DS, u });
    rows++;
    mark(i0 - 30, i0 + 30);
  }
  // Placas de turbo en las rectas (lejos de loops, saltos y lo demás)
  const pads: { s: number; u: number }[] = [];
  for (let i = 60; i < n - 30; i += 70 + Math.floor(rand() * 40)) {
    let straight = true;
    for (let d = -10; d <= 25; d++) if (Math.abs(k[(i + d) % n]) > 0.0035 || kind[(i + d) % n] !== 0 || used[(i + d) % n]) straight = false;
    if (jumps.some((j) => Math.abs(j.s0 - i * DS) < 140)) straight = false;
    if (straight) pads.push({ s: i * DS, u: [-TRACK.w / 4, 0, TRACK.w / 4][Math.floor(rand() * 3)] });
  }
  const loops: { s0: number; s1: number }[] = [];
  for (let i = 0; i < n; i++) {
    if (kind[i] === 1 && kind[(i - 1 + n) % n] !== 1) {
      let j = i;
      while (kind[j % n] === 1) j++;
      loops.push({ s0: i * DS, s1: j * DS });
    }
  }
  return { length: n * DS, n, pos, tan, right, up, k, pads, kind: Uint8Array.from(kind), jumps, loops, half, narrows, boxes, recharge, barriers, theme: c.theme };
}

/** Punto, tangente, derecha y arriba de la pista en la distancia s (interpolado) */
export function frameAt(t: HoverTrack, s: number, out: { p: THREE.Vector3; t: THREE.Vector3; r: THREE.Vector3; u: THREE.Vector3 }) {
  const L = t.length;
  const ss = ((s % L) + L) % L;
  const f = ss / DS;
  const i = Math.floor(f) % t.n;
  const j = (i + 1) % t.n;
  const a = f - Math.floor(f);
  const lerp = (arr: Float32Array, v: THREE.Vector3) => v.set(arr[i * 3] + (arr[j * 3] - arr[i * 3]) * a, arr[i * 3 + 1] + (arr[j * 3 + 1] - arr[i * 3 + 1]) * a, arr[i * 3 + 2] + (arr[j * 3 + 2] - arr[i * 3 + 2]) * a);
  lerp(t.pos, out.p);
  lerp(t.tan, out.t).normalize();
  lerp(t.right, out.r).normalize();
  lerp(t.up, out.u).normalize();
  return out;
}

/** Medio ancho de la pista en s */
export function halfAt(t: HoverTrack, s: number) {
  const L = t.length;
  return t.half[Math.floor((((s % L) + L) % L) / DS) % t.n];
}

function curvAt(t: HoverTrack, s: number) {
  const L = t.length;
  return t.k[Math.floor((((s % L) + L) % L) / DS) % t.n];
}

/** ¿Una caja del escenario estorba en la pista? (se quita del mundo mientras dura la carrera) */
export function makeCarver(t: HoverTrack): (b: Box) => boolean {
  const cell = 40;
  const grid = new Map<number, number[]>();
  const key = (cx: number, cz: number) => (cx + 32768) * 65536 + (cz + 32768);
  for (let i = 0; i < t.n; i++) {
    const k = key(Math.floor(t.pos[i * 3] / cell), Math.floor(t.pos[i * 3 + 2] / cell));
    let l = grid.get(k);
    if (!l) grid.set(k, (l = []));
    l.push(i);
  }
  const R = TRACK.w / 2 + 6;
  return (b: Box) => {
    for (let cx = Math.floor((b.x0 - R) / cell); cx <= Math.floor((b.x1 + R) / cell); cx++)
      for (let cz = Math.floor((b.z0 - R) / cell); cz <= Math.floor((b.z1 + R) / cell); cz++) {
        const l = grid.get(key(cx, cz));
        if (!l) continue;
        for (const i of l) {
          const x = t.pos[i * 3];
          const y = t.pos[i * 3 + 1];
          const z = t.pos[i * 3 + 2];
          const dx = Math.max(b.x0 - x, 0, x - b.x1);
          const dz = Math.max(b.z0 - z, 0, z - b.z1);
          if (dx * dx + dz * dz < R * R && b.y0 + b.h > y - 2 && b.y0 < y + 40) return true;
        }
      }
    return false;
  };
}

// ---------------------------------------------------------------- Texturas
function roadTexture(th: TrackTheme) {
  const W = 128;
  const H = 64;
  const d = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 4;
      const u = x / W;
      let c = th.road.slice();
      const n = ((x * 73856093) ^ (y * 19349663)) & 7;
      c = c.map((v) => v + n - 3);
      // Bandas rojas y blancas estrechas en los bordes (1,7 m) y la línea blanca de borde
      if (u < 0.047 || u > 0.953) c = y < H / 2 ? th.kerbA : th.kerbB;
      else if (u < 0.063 || u > 0.937) c = th.line;
      // Líneas de carril discontinuas y flechas de dirección
      else if ((Math.abs(u - 0.375) < 0.016 || Math.abs(u - 0.625) < 0.016) && y % 32 < 18) c = th.line;
      d.set([c[0], c[1], c[2], 255], o);
    }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat);
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  // Vista casi rasante: sin anisotropía las bandas se emborronan a gris
  t.anisotropy = 8;
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** Caja sorpresa: «?» blanco sobre degradado de colores */
function boxTexture() {
  const S = 16;
  const q = ['................', '.....######.....', '....##....##....', '....##....##....', '..........##....', '.........##.....', '........##......', '.......##.......', '.......##.......', '................', '.......##.......', '.......##.......', '................', '................', '................', '................'];
  const d = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const on = q[S - 1 - y][x] === '#';
      const edge = x === 0 || y === 0 || x === S - 1 || y === S - 1;
      const hue = (x + y) / (2 * S);
      const c = new THREE.Color().setHSL(0.75 - hue * 0.6, 0.9, 0.55);
      d.set(on ? [255, 255, 255, 255] : edge ? [255, 240, 120, 255] : [c.r * 255, c.g * 255, c.b * 255, 255], (y * S + x) * 4);
    }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat);
  t.magFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** Barrera: rayas amarillas y negras */
function hazardTexture() {
  const W = 32;
  const H = 8;
  const d = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) d.set(Math.floor((x + y) / 4) % 2 ? [20, 20, 24, 255] : [255, 200, 20, 255], (y * W + x) * 4);
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat);
  t.magFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** Franja de recarga: flechas verdes brillantes */
function rechargeTexture() {
  const S = 16;
  const d = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const v = (y / S + Math.abs(x / S - 0.5) * 0.6) % 1;
      d.set(v < 0.35 ? [120, 255, 140, 255] : [20, 120, 60, 200], (y * S + x) * 4);
    }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat);
  t.magFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** Panel de aviso de curva: chevrones negros sobre amarillo, apuntando a la derecha */
function curveSignTexture() {
  const W = 64;
  const H = 32;
  const d = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const v = Math.abs(y / H - 0.5) * 2;
      const c = (x / W - v * 0.18) * 3;
      const on = c - Math.floor(c) < 0.42;
      const border = y < 2 || y >= H - 2;
      d.set(border ? [20, 20, 24, 255] : on ? [24, 24, 28, 255] : [255, 210, 40, 255], (y * W + x) * 4);
    }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat);
  t.magFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

function chevronTexture() {
  const S = 32;
  const d = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const u = Math.abs(x / S - 0.5) * 2;
      const v = (y / S + u * 0.45) % 0.5;
      const on = v < 0.22;
      d.set(on ? [255, 150, 40, 255] : [120, 50, 10, 255], (y * S + x) * 4);
    }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat);
  t.magFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** Malla de la pista: firme con bandas, muros, canto inferior, pilares, placas y pórtico de salida */
function trackMesh(t: HoverTrack, gen: CityGen) {
  const group = new THREE.Group();
  const n = t.n;
  const hw = TRACK.w / 2;
  const P = (i: number) => new THREE.Vector3(t.pos[(i % n) * 3], t.pos[(i % n) * 3 + 1], t.pos[(i % n) * 3 + 2]);
  const R = (i: number) => new THREE.Vector3(t.right[(i % n) * 3], t.right[(i % n) * 3 + 1], t.right[(i % n) * 3 + 2]);
  const U = (i: number) => new THREE.Vector3(t.up[(i % n) * 3], t.up[(i % n) * 3 + 1], t.up[(i % n) * 3 + 2]);
  // Firme
  const rp: number[] = [];
  const ruv: number[] = [];
  const ri: number[] = [];
  const H = (i: number) => t.half[i % n];
  for (let i = 0; i <= n; i++) {
    const p = P(i);
    const r = R(i);
    const a = p.clone().addScaledVector(r, -H(i));
    const b = p.clone().addScaledVector(r, H(i));
    rp.push(a.x, a.y, a.z, b.x, b.y, b.z);
    const v = (i * DS) / 24;
    ruv.push(0, v, 1, v);
    // Sin firme en los huecos de los saltos
    if (i < n && t.kind[i % n] !== 2 && t.kind[(i + 1) % n] !== 2) {
      const o = i * 2;
      ri.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
    }
  }
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3));
  rg.setAttribute('uv', new THREE.Float32BufferAttribute(ruv, 2));
  rg.setIndex(ri);
  rg.computeVertexNormals();
  // De noche la pista brilla un poco por sí misma (como iluminada por focos): se ven bien carriles y bandas
  const night = !!gen.stage.night;
  const roadTex = roadTexture(t.theme);
  const road = new THREE.Mesh(rg, new THREE.MeshLambertMaterial({ map: roadTex, emissive: night ? 0xffffff : 0x000000, emissiveMap: night ? roadTex : null, emissiveIntensity: night ? 0.55 : 0 }));
  group.add(road);
  // Muros (verde azulado con canto claro) y canto inferior de la plataforma
  const wp: number[] = [];
  const wc: number[] = [];
  const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, col: number[]) => {
    for (const q of [a, b, c, a, c, d]) {
      wp.push(q.x, q.y, q.z);
      wc.push(col[0], col[1], col[2]);
    }
  };
  const wallH = 1.9;
  const thick = 1.3;
  for (let i = 0; i < n; i++) {
    if (t.kind[i] === 2 || t.kind[(i + 1) % n] === 2) continue;
    const p0 = P(i);
    const p1 = P(i + 1);
    const r0 = R(i);
    const r1 = R(i + 1);
    const u0 = U(i);
    const u1 = U(i + 1);
    const stripe = Math.floor(i / 3) % 2 === 0;
    // En los embudos el muro va a rayas amarillas y negras
    const narrow = H(i) < hw - 0.5;
    for (const side of [-1, 1]) {
      const e0 = p0.clone().addScaledVector(r0, side * H(i));
      const e1 = p1.clone().addScaledVector(r1, side * H(i + 1));
      const t0 = e0.clone().addScaledVector(u0, wallH);
      const t1 = e1.clone().addScaledVector(u1, wallH);
      const m0 = e0.clone().addScaledVector(u0, wallH * 0.72);
      const m1 = e1.clone().addScaledVector(u1, wallH * 0.72);
      const wc0 = t.theme.wall;
      const teal = narrow ? (Math.floor(i / 2) % 2 ? [1, 0.82, 0.1] : [0.08, 0.08, 0.1]) : stripe ? wc0 : wc0.map((v) => v * 0.86);
      quad(e0, e1, m1, m0, teal);
      quad(m0, m1, t1, t0, t.theme.wallTop);
      // Canto de la plataforma
      const b0 = e0.clone().addScaledVector(u0, -thick);
      const b1 = e1.clone().addScaledVector(u1, -thick);
      quad(b0, b1, e1, e0, [0.22, 0.24, 0.28]);
    }
    const l0 = p0.clone().addScaledVector(r0, -H(i)).addScaledVector(u0, -thick);
    const l1 = p1.clone().addScaledVector(r1, -H(i + 1)).addScaledVector(u1, -thick);
    const q0 = p0.clone().addScaledVector(r0, H(i)).addScaledVector(u0, -thick);
    const q1 = p1.clone().addScaledVector(r1, H(i + 1)).addScaledVector(u1, -thick);
    quad(l0, q0, q1, l1, [0.16, 0.17, 0.2]);
  }
  const wg = new THREE.BufferGeometry();
  wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3));
  wg.setAttribute('color', new THREE.Float32BufferAttribute(wc, 3));
  wg.computeVertexNormals();
  group.add(new THREE.Mesh(wg, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: night ? 0x3a4a52 : 0x000000 })));
  // Pilares donde la pista va alta
  const pil: THREE.Matrix4[] = [];
  for (let i = 0; i < n; i += 12) {
    if (t.kind[i] !== 0) continue;
    const p = P(i);
    const gnd = Math.max(0, gen.groundAt(p.x, p.z));
    const hh = p.y - thick - gnd;
    if (hh < 2.5) continue;
    pil.push(new THREE.Matrix4().compose(new THREE.Vector3(p.x, gnd + hh / 2, p.z), new THREE.Quaternion(), new THREE.Vector3(3, hh, 3)));
  }
  if (pil.length) {
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0x5a606a }), pil.length);
    pil.forEach((m, i) => im.setMatrixAt(i, m));
    im.instanceMatrix.needsUpdate = true;
    group.add(im);
  }
  // Avisos de curva: paneles con chevrones en el muro exterior antes de cada curva (como en F-Zero)
  {
    const signMat = new THREE.MeshBasicMaterial({ map: curveSignTexture(), side: THREE.DoubleSide });
    const sp: number[] = [];
    const suv: number[] = [];
    const tmpS = { p: new THREE.Vector3(), t: new THREE.Vector3(), r: new THREE.Vector3(), u: new THREE.Vector3() };
    let inCurve = false;
    for (let i = 0; i < n; i++) {
      const kk = t.k[i];
      const curve = Math.abs(kk) > 1 / 520;
      if (curve && !inCurve) {
        // La curva empieza aquí: tres paneles antes, en el lado de fuera
        const side = kk > 0 ? 1 : -1;
        for (const back of [140, 95, 50]) {
          const s0 = i * DS - back;
          const quad: THREE.Vector3[] = [];
          for (const [ds, h] of [
            [0, 2.2],
            [16, 2.2],
            [16, 9.4],
            [0, 9.4],
          ]) {
            frameAt(t, s0 + ds, tmpS);
            quad.push(tmpS.p.clone().addScaledVector(tmpS.r, side * (hw + 0.3)).addScaledVector(tmpS.u, h));
          }
          for (const q of [quad[0], quad[1], quad[2], quad[0], quad[2], quad[3]]) sp.push(q.x, q.y, q.z);
          // Las flechas apuntan en el sentido de la marcha: en el muro exterior, hacia donde gira la pista
          const U = (a: number) => 1 - a;
          suv.push(U(0), 0, U(1), 0, U(1), 1, U(0), 0, U(1), 1, U(0), 1);
        }
      }
      inCurve = curve;
    }
    if (sp.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(suv, 2));
      group.add(new THREE.Mesh(g, signMat));
    }
  }
  // Placas de turbo
  const chev = new THREE.MeshBasicMaterial({ map: chevronTexture(), color: new THREE.Color(1.6, 1.3, 1.1), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const tmp = { p: new THREE.Vector3(), t: new THREE.Vector3(), r: new THREE.Vector3(), u: new THREE.Vector3() };
  for (const pad of t.pads) {
    const pp: number[] = [];
    const uv: number[] = [];
    for (const [ds, du, a, b] of [
      [0, -3, 0, 0],
      [0, 3, 1, 0],
      [14, 3, 1, 1],
      [14, -3, 0, 1],
    ]) {
      frameAt(t, pad.s + ds, tmp);
      const q = tmp.p.clone().addScaledVector(tmp.r, pad.u + du).addScaledVector(tmp.u, 0.06);
      pp.push(q.x, q.y, q.z);
      uv.push(a, b);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    group.add(new THREE.Mesh(g, chev));
  }
  // Rampas de salto: chevrones naranjas a todo lo ancho en los 60 m antes del borde
  for (const j of t.jumps) {
    const pp: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const steps = 15;
    for (let q = 0; q <= steps; q++) {
      frameAt(t, j.s0 - 60 + (60 * q) / steps, tmp);
      for (const side of [-1, 1]) {
        const v = tmp.p.clone().addScaledVector(tmp.r, side * (hw - 0.4)).addScaledVector(tmp.u, 0.07);
        pp.push(v.x, v.y, v.z);
        uv.push(side < 0 ? 0 : 3, q * 0.6);
      }
      if (q < steps) idx.push(q * 2, q * 2 + 1, q * 2 + 2, q * 2 + 1, q * 2 + 3, q * 2 + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const rampTex = chevronTexture();
    rampTex.wrapS = rampTex.wrapT = THREE.RepeatWrapping;
    group.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: rampTex, color: new THREE.Color(1.5, 1.2, 1), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
  }
  // Pórtico de salida con banda a cuadros
  frameAt(t, 0, tmp);
  const gantry = new THREE.Group();
  const pm = new THREE.MeshLambertMaterial({ color: 0x2a2e38 });
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.6, 11, 1.6), pm);
    pillar.position.set(side * (hw + 1.5), 5.5, 0);
    gantry.add(pillar);
  }
  const cs = 16;
  const cd = new Uint8Array(cs * 2 * 4);
  for (let x = 0; x < cs; x++) for (let y = 0; y < 2; y++) cd.set((x + y) % 2 ? [20, 20, 24, 255] : [245, 245, 245, 255], (y * cs + x) * 4);
  const ct = new THREE.DataTexture(cd, cs, 2, THREE.RGBAFormat);
  ct.magFilter = THREE.NearestFilter;
  ct.needsUpdate = true;
  const beam = new THREE.Mesh(new THREE.BoxGeometry(TRACK.w + 5, 2.4, 1.2), new THREE.MeshBasicMaterial({ map: ct }));
  beam.position.set(0, 10.5, 0);
  gantry.add(beam);
  const line = new THREE.Mesh(new THREE.PlaneGeometry(TRACK.w, 3), new THREE.MeshBasicMaterial({ map: ct, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  line.rotation.x = -Math.PI / 2;
  line.position.y = 0.05;
  gantry.add(line);
  gantry.position.copy(tmp.p);
  gantry.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(tmp.r, tmp.u, tmp.t.clone().negate()));
  group.add(gantry);
  return group;
}

// ---------------------------------------------------------------- Ambiente del cielo
/**
 * Decorado para la carrera: nubes bajas junto a la pista, aviones y globos que pasan por los
 * alrededores y un sol grande con resplandor.
 */
class HoverSky {
  group = new THREE.Group();
  private planes: { jet: JetModel; fl: Flight; r: number; a: number; w: number; y: number; cx: number; cz: number }[] = [];
  private balloons: { g: THREE.Group; y0: number; ph: number }[] = [];
  private sun: THREE.Sprite;
  private sunDir: THREE.Vector3;
  private t = 0;

  constructor(track: HoverTrack, seed: number, sunDir: [number, number, number]) {
    const rand = mulberry32(seed * 31 + 7);
    this.sunDir = new THREE.Vector3(...sunDir).normalize();
    // Nubes bajas a los lados de la pista
    const ball = new THREE.IcosahedronGeometry(1, 2);
    const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: new THREE.Color(0x8a96b8), emissiveIntensity: 0.45 });
    const mats: THREE.Matrix4[] = [];
    const tmp = { p: new THREE.Vector3(), t: new THREE.Vector3(), r: new THREE.Vector3(), u: new THREE.Vector3() };
    for (let c = 0; c < 34; c++) {
      frameAt(track, rand() * track.length, tmp);
      const side = rand() < 0.5 ? -1 : 1;
      const base = tmp.p.clone().addScaledVector(tmp.r, side * (70 + rand() * 260));
      base.y = tmp.p.y + 35 + rand() * 120;
      const R = 14 + rand() * 22;
      const n = 6 + Math.floor(rand() * 6);
      for (let i = 0; i < n; i++) {
        const a = rand() * Math.PI * 2;
        const d = rand() * R * 1.4;
        const rr = R * (0.45 + rand() * 0.45);
        const p = base.clone().add(new THREE.Vector3(Math.cos(a) * d, (rand() - 0.3) * R * 0.5, Math.sin(a) * d));
        mats.push(new THREE.Matrix4().compose(p, new THREE.Quaternion(), new THREE.Vector3(rr * 1.2, rr * 0.8, rr)));
      }
    }
    const clouds = new THREE.InstancedMesh(ball, cloudMat, mats.length);
    mats.forEach((m, i) => clouds.setMatrixAt(i, m));
    clouds.instanceMatrix.needsUpdate = true;
    this.group.add(clouds);
    // Aviones que pasan dando vueltas por los alrededores (algunos clásicos)
    const variants: PlaneVariant[] = ['falcon', 'raptor', 'typhoon', 'spitfire', 'mustang', 'b17', 'skytrain', 'sparrow'];
    for (let i = 0; i < 8; i++) {
      const v = variants[i % variants.length];
      const jet = new JetModel([0xffd040, 0x40c0ff, 0xff6040, 0x80ff80][i % 4], 0x5a606a, v);
      jet.group.scale.setScalar(0.8);
      const fl = new Flight();
      fl.thrust = 0.6;
      this.group.add(jet.group);
      const r = 700 + rand() * 1800;
      this.planes.push({ jet, fl, r, a: rand() * Math.PI * 2, w: ((rand() < 0.5 ? -1 : 1) * (70 + rand() * 80)) / r, y: 120 + rand() * 480, cx: (rand() - 0.5) * 600, cz: (rand() - 0.5) * 600 });
    }
    // Globos aerostáticos
    const cols = [0xff5a5a, 0xffc040, 0x4ab0ff, 0x7ad860, 0xc070ff];
    for (let i = 0; i < 6; i++) {
      frameAt(track, rand() * track.length, tmp);
      const g = new THREE.Group();
      const env = new THREE.Mesh(new THREE.SphereGeometry(9, 12, 10), new THREE.MeshLambertMaterial({ color: cols[i % cols.length] }));
      env.scale.set(1, 1.2, 1);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(9.1, 9.1, 3, 12, 1, true), new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
      const basket = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2, 2.6), new THREE.MeshLambertMaterial({ color: 0x8a5a30 }));
      basket.position.y = -14;
      g.add(env, band, basket);
      const side = rand() < 0.5 ? -1 : 1;
      g.position.copy(tmp.p).addScaledVector(tmp.r, side * (60 + rand() * 180));
      const y0 = tmp.p.y + 45 + rand() * 90;
      g.position.y = y0;
      this.group.add(g);
      this.balloons.push({ g, y0, ph: rand() * 6 });
    }
    // Sol: disco con resplandor (el bloom lo hace brillar)
    const S = 64;
    const d = new Uint8Array(S * S * 4);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const r = Math.hypot(x - S / 2 + 0.5, y - S / 2 + 0.5) / (S / 2);
        const a = r < 0.28 ? 1 : Math.max(0, 1 - (r - 0.28) / 0.72) ** 2.2 * 0.75;
        d.set([255, 244, 214, Math.round(a * 255)], (y * S + x) * 4);
      }
    const tex = new THREE.DataTexture(d, S, S, THREE.RGBAFormat);
    tex.needsUpdate = true;
    tex.colorSpace = THREE.SRGBColorSpace;
    this.sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: new THREE.Color(1.6, 1.5, 1.3), transparent: true, depthWrite: false, fog: false }));
    this.sun.scale.setScalar(1300);
    this.sun.renderOrder = -0.5;
    this.group.add(this.sun);
  }

  update(dt: number, camera: THREE.Camera) {
    this.t += dt;
    for (const p of this.planes) {
      p.a += p.w * dt;
      const x = p.cx + Math.cos(p.a) * p.r;
      const z = p.cz + Math.sin(p.a) * p.r;
      // Rumbo tangente al círculo
      const tx = -Math.sin(p.a) * Math.sign(p.w);
      const tz = Math.cos(p.a) * Math.sign(p.w);
      p.fl.pos.set(x, p.y + Math.sin(this.t * 0.3 + p.r) * 10, z);
      p.fl.yaw = Math.atan2(-tx, -tz);
      p.fl.pitch = 0;
      p.fl.roll = Math.sign(p.w) * 0.35;
      p.jet.update(p.fl, this.t);
    }
    for (const b of this.balloons) {
      b.g.position.y = b.y0 + Math.sin(this.t * 0.4 + b.ph) * 4;
      b.g.rotation.y += dt * 0.05;
    }
    this.sun.position.copy(camera.position).addScaledVector(this.sunDir, 7000);
  }
}

// ---------------------------------------------------------------- Carrera
export class HoverRace {
  track: HoverTrack;
  racers: Racer[] = [];
  group = new THREE.Group();
  laps: number;
  started = false;
  time = 0;
  private finishedCount = 0;
  /** ritmo del mejor rival (el único que derrapa y clava las salidas) */
  private topSkill = 0;
  private tmp = { p: new THREE.Vector3(), t: new THREE.Vector3(), r: new THREE.Vector3(), u: new THREE.Vector3() };
  carve: (b: Box) => boolean;
  private sky: HoverSky;

  /** Decorado del cielo (cada fotograma, con la cámara) */
  decorate(dt: number, camera: THREE.Camera) {
    this.sky.update(dt, camera);
  }

  constructor(
    private scene: THREE.Scene,
    gen: CityGen,
    seed: number,
    opts: { bots: number; laps: number; name: string; level?: number; circuit?: number; humans?: { uid: string; name: string; color: number; me: boolean }[] },
  ) {
    this.laps = opts.laps;
    const skill0 = opts.level == null ? RIVAL.skill0 : LEVEL_SKILL[opts.level] ?? RIVAL.skill0;
    const ci = opts.circuit ?? 0;
    this.circuit = CIRCUITS[ci % CIRCUITS.length];
    this.track = buildTrack(gen, seed + ci * 977, this.circuit);
    this.carve = makeCarver(this.track);
    this.group.add(trackMesh(this.track, gen));
    this.buildElements();
    this.sky = new HoverSky(this.track, seed, gen.stage.sun.dir);
    this.group.add(this.sky.group);
    scene.add(this.group);
    // Parrilla: dos columnas. Solo: el jugador sale el último para tener a quién adelantar.
    // Multijugador: cada piloto en su puesto de la sala (sin bots)
    type Slot = { player: boolean; remote?: { uid: string; name: string; color: number } };
    const slots: Slot[] = opts.humans ? opts.humans.map((h) => (h.me ? { player: true } : { player: false, remote: h })) : [...Array.from({ length: opts.bots }, () => ({ player: false })), { player: true }];
    const total = slots.length;
    // El jugador va siempre el último de la lista (aunque no salga el último)
    const order = slots.map((sl, i) => ({ sl, i })).sort((a, b) => Number(a.sl.player) - Number(b.sl.player));
    for (const { sl, i } of order) {
      const player = sl.player;
      const rm = sl.remote;
      const row = Math.floor(i / 2);
      const spec = rm ? { name: rm.name, color: rm.color, body: 0x30343c, variant: 'falcon' as PlaneVariant } : RIVALS[i % RIVALS.length];
      const r: Racer = {
        id: player ? 'me' : rm ? `net:${rm.uid}` : `hv${i}`,
        remote: rm?.uid,
        name: player ? opts.name : spec.name,
        color: player ? '#4fc3ff' : `#${spec.color.toString(16).padStart(6, '0')}`,
        player,
        s: -12 - row * 14,
        u: (i % 2 ? 1 : -1) * TRACK.w * 0.2,
        v: 0,
        vu: 0,
        lap: 0,
        finished: null,
        padBoost: 0,
        psi: 0,
        yawV: 0,
        energy: 1,
        drift: 0,
        drifting: false,
        draft: 0,
        startDone: false,
        preHold: 0,
        air: false,
        h: 0,
        vy: 0,
        airT: 0,
        fallT: 0,
        steer: 0,
        skill: skill0 + (i / total) * RIVAL.skillSpan + Math.random() * 0.02,
        lane: (Math.random() - 0.5) * TRACK.w * 0.35,
        wallT: 0,
        dmg: 0,
        gunCd: 0,
        superT: 0,
        inPit: false,
      };
      r.shadow = new THREE.Mesh(this.shadowGeo, this.shadowMat);
      r.shadow.renderOrder = 1;
      this.group.add(r.shadow);
      if (!player) {
        r.jet = new JetModel(spec.color, spec.body, spec.variant);
        r.jet.group.scale.setScalar(SHIP_SCALE);
        r.fl = new Flight();
        this.group.add(r.jet.group);
      }
      this.racers.push(r);
    }
    this.topSkill = Math.max(...this.racers.filter((r) => !r.player && !r.remote).map((r) => r.skill));
  }

  /** Multijugador: hora del servidor (para saber cuánto ha avanzado un rival desde su último aviso) */
  netNow: () => number = () => Date.now();

  /** Multijugador: llega el estado de la nave de otro jugador (null = se ha ido) */
  applyNet(uid: string, st: Racer['net'] | null) {
    const r = this.racers.find((x) => x.remote === uid);
    if (!r) return;
    if (!st) {
      r.net = undefined;
      if (r.jet) r.jet.group.visible = false;
      if (r.shadow) r.shadow.visible = false;
      return;
    }
    const first = !r.net;
    r.net = st;
    if (first) {
      r.s = st.s;
      r.lap = st.l;
      r.u = st.u;
    }
  }

  /** Multijugador: la nave de otro jugador sigue lo que manda la red (con un poco de previsión) */
  private followNet(r: Racer, dt: number) {
    const n = r.net;
    if (!n) return;
    const L = this.track.length;
    const age = THREE.MathUtils.clamp((this.netNow() - n.t) / 1000, 0, 0.6);
    const target = n.l * L + n.s + n.v * Math.cos(n.p) * age;
    let cur = r.lap * L + r.s;
    if (Math.abs(target - cur) > 90) cur = target;
    else cur += (target - cur) * Math.min(1, dt * 8);
    r.lap = Math.floor(cur / L);
    r.s = cur - r.lap * L;
    r.u += (n.u - r.u) * Math.min(1, dt * 8);
    r.psi = n.p;
    r.h = n.h;
    r.air = n.h > 0.05;
    r.v = n.v;
    r.padBoost = 0;
    r.dmg = n.d;
    r.steer = 0;
    r.finished = n.f ?? null;
  }

  get me() {
    return this.racers[this.racers.length - 1];
  }

  private shadowGeo = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2).scale(1.5, 1, 1.9);
  private shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });

  /** Posición del avión de un corredor en el mundo */
  place(r: Racer, f: Flight, time: number) {
    const fr = frameAt(this.track, r.s, this.tmp);
    const up = fr.u;
    // Flota un poco por encima de la pista, como las naves de F-Zero, con un leve vaivén
    f.pos.copy(fr.p).addScaledVector(fr.r, r.u).addScaledVector(up, HOVER + r.h + (r.air ? 0 : Math.sin(time * 3 + r.skill * 20) * 0.12));
    if (r.shadow) {
      // Sombra pegada a la pista (en los huecos de los saltos no hay pista: se oculta)
      const gap = this.track.kind[Math.floor((((r.s % this.track.length) + this.track.length) % this.track.length) / DS) % this.track.n] === 2;
      r.shadow.visible = !gap && r.fallT <= 0;
      r.shadow.position.copy(fr.p).addScaledVector(fr.r, r.u).addScaledVector(up, 0.06);
      const sf = this.v5.copy(fr.t).multiplyScalar(Math.cos(r.psi)).addScaledVector(fr.r, Math.sin(r.psi));
      const sr = this.v4.copy(fr.r).multiplyScalar(Math.cos(r.psi)).addScaledVector(fr.t, -Math.sin(r.psi));
      this.m4.makeBasis(sr, up, sf.negate());
      r.shadow.quaternion.setFromRotationMatrix(this.m4);
      const sc = 1 / (1 + (r.h + HOVER) * 0.04);
      r.shadow.scale.setScalar(sc);
    }
    // Orientación completa (vale también boca abajo en los loops): morro girado psi respecto a la pista,
    // cabeceo en el aire según la velocidad vertical y alabeo al girar
    const fwd = this.v1.copy(fr.t).multiplyScalar(Math.cos(r.psi)).addScaledVector(fr.r, Math.sin(r.psi)).normalize();
    const rgt = this.v2.copy(fr.r).multiplyScalar(Math.cos(r.psi)).addScaledVector(fr.t, -Math.sin(r.psi)).normalize();
    const u2 = this.v3.crossVectors(rgt, fwd).normalize();
    if (r.air) {
      const pitch = Math.atan2(r.vy, Math.max(30, r.v)) * 0.7;
      fwd.applyAxisAngle(rgt, pitch);
      u2.applyAxisAngle(rgt, pitch);
    }
    // Sin alabeo de avión: solo el morro apunta un poco hacia donde giras
    fwd.applyAxisAngle(u2, -r.steer * 0.06);
    rgt.applyAxisAngle(u2, -r.steer * 0.06);
    const lean = 0;
    rgt.applyAxisAngle(fwd, lean);
    u2.applyAxisAngle(fwd, lean);
    this.m4.makeBasis(rgt, u2, this.v4.copy(fwd).negate());
    this.e.setFromRotationMatrix(this.m4, 'YXZ');
    f.pitch = this.e.x;
    f.yaw = this.e.y;
    f.roll = this.e.z;
    f.speed = (r.v + r.padBoost) * SPEED_SHOW;
  }

  private v1 = new THREE.Vector3();
  private v2 = new THREE.Vector3();
  private v3 = new THREE.Vector3();
  private v4 = new THREE.Vector3();
  private v5 = new THREE.Vector3();
  private m4 = new THREE.Matrix4();
  private e = new THREE.Euler();

  /**
   * Física arcade: la nave avanza por la pista (s), se desplaza a lo ancho (u) según su ángulo
   * respecto a la pista (psi). Girar cambia psi; la curva de la pista lo cambia en sentido contrario,
   * pero la ayuda de dirección compensa la mayor parte. Los muros desvían sin parar en seco.
   */
  update(dt: number, input: FlightInput, f: Flight, go: boolean): HoverEvent[] {
    const ev: HoverEvent[] = [];
    if (go && !this.started) this.started = true;
    if (this.started) this.time += dt;
    const me = this.me;
    const L = this.track.length;
    const limAt = (s: number) => halfAt(this.track, s) - SHIP_R - 0.6;
    for (const r of this.racers) {
      if (r.remote) {
        this.followNet(r, dt);
        continue;
      }
      const k = curvAt(this.track, r.s);
      // Ancho disponible aquí (en los embudos, menos)
      const lim = limAt(r.s);
      let steer = 0;
      let boost = false;
      let brake = false;
      let target = VMAX;
      if (r.player) {
        // Stick con zona muerta y curva progresiva (fino en los toques pequeños)
        const sx = THREE.MathUtils.clamp(input.x, -1, 1);
        steer = Math.abs(sx) < 0.08 ? 0 : Math.sign(sx) * ((Math.abs(sx) - 0.08) / 0.92) ** HANDLING.expo;
        boost = !!input.boost && r.energy > 0.02;
        brake = !!input.brake;
        // Antes de la salida, mantener el turbo no gasta energía (se prepara la salida perfecta)
        if (!this.started) boost = !!input.boost;
        // Disparo: ráfaga sencilla hacia donde apunta el morro; tocar a un rival lo daña (más lento y con
        // humo) pero nunca lo destruye
        r.gunCd -= dt;
        if (input.fire && r.gunCd <= 0 && this.started && r.finished === null) {
          r.gunCd = 0.2;
          let best: Racer | null = null;
          let bd = 170;
          for (const o of this.racers) {
            if (o === r || o.fallT > 0) continue;
            let ds = o.s - r.s;
            if (ds < -L / 2) ds += L;
            if (ds > L / 2) ds -= L;
            if (ds < 4 || ds > bd) continue;
            const aimU = r.u + ds * Math.tan(r.psi);
            if (Math.abs(o.u - aimU) < (r.superT > 0 ? 7 : 4) + ds * 0.04) {
              best = o;
              bd = ds;
            }
          }
          const from = f.pos.clone();
          const at = best?.fl ? best.fl.pos.clone() : frameAt(this.track, r.s + 160, this.tmp).p.clone().addScaledVector(this.tmp.r, r.u + 160 * Math.tan(r.psi)).addScaledVector(this.tmp.u, HOVER);
          if (best) {
            // A otro jugador el daño se le manda por la red (su juego lo aplica)
            if (!best.remote) best.dmg = Math.min(0.75, best.dmg + (r.superT > 0 ? 0.25 : 0.12));
            best.psi += (Math.random() - 0.5) * 0.03;
          }
          this.beam(from, at);
          ev.push({ type: 'shot', hit: !!best, at, to: best?.remote, dmg: r.superT > 0 ? 0.25 : 0.12 });
        }
      } else {
        // Trazada: por dentro de las curvas que vienen, cada rival en su carril, y adelantando por el hueco libre
        let kAhead = 0;
        for (let d = 30; d <= 150; d += 30) kAhead += curvAt(this.track, r.s + d) / 5;
        let want = THREE.MathUtils.clamp(-kAhead * 2600, -1, 1) * TRACK.w * 0.3 + r.lane * (1 - Math.min(1, Math.abs(kAhead) * 300));
        for (const o of this.racers) {
          if (o === r) continue;
          let ds = o.s - r.s;
          if (ds < -L / 2) ds += L;
          if (ds > L / 2) ds -= L;
          if (ds > 0 && ds < 35 && Math.abs(o.u - want) < SHIP_R * 2.6) want = o.u + (want >= o.u ? 1 : -1) * SHIP_R * 2.8;
        }
        // Placa de turbo cerca: a por ella
        for (const [pi, pad] of this.track.pads.entries()) {
          // Cada rival solo ve la mitad de las placas
          if ((pi * 7 + Math.round(r.skill * 1000)) % 2) continue;
          let dp = pad.s - r.s;
          if (dp < 0) dp += L;
          if (dp > 20 && dp < 220) want = pad.u;
        }
        // Los rivales ven venir los embudos y las barreras
        let limA = lim;
        for (let d = 20; d <= 200; d += 20) limA = Math.min(limA, limAt(r.s + d));
        for (const b of this.track.barriers) {
          let db = b.s - r.s;
          if (db < 0) db += L;
          if (db < 160) {
            const bu = this.barrierU(b);
            if (Math.abs(want - bu) < b.w / 2 + 3) want = bu + (want >= bu ? 1 : -1) * (b.w / 2 + 3.5);
          }
        }
        want = THREE.MathUtils.clamp(want, -limA + 0.5, limA - 0.5);
        // Control como el del jugador: rumbo hacia su carril y giro para seguir la curva
        const vtA = r.v + r.padBoost;
        const psiWant = THREE.MathUtils.clamp((want - r.u) * 0.014, -0.2, 0.2);
        const yawNeed = -vtA * k + (psiWant - r.psi) * 2.6;
        steer = THREE.MathUtils.clamp(yawNeed / HANDLING.yaw, -1, 1);
        // Gomas: los que van por delante del jugador aflojan algo y los de detrás aprietan
        const ahead = r.lap * L + r.s - (me.lap * L + me.s);
        const rubber = ahead > 0 ? Math.max(RIVAL.aheadMin, 1 - ahead / RIVAL.aheadDist) : Math.min(RIVAL.behindMax, 1 - ahead / RIVAL.behindDist);
        target = VMAX * r.skill * rubber;
        // Turbo en las rectas largas cuando tienen energía; los mejores derrapan en las curvas cerradas
        boost = r.energy > 0.5 && Math.abs(kAhead) < 0.0015 && Math.random() < 0.9;
        // Solo el rival más fuerte derrapa, y no en todas las curvas
        brake = r.skill >= this.topSkill && Math.abs(k) > 0.0032 && Math.sin(r.s * 0.01) > 0;
        // Antes de un salto, turbo para pasar el hueco con margen
        for (const j of this.track.jumps) {
          let dj = j.s0 - r.s;
          if (dj < 0) dj += L;
          if (dj < 450 && r.energy > 0.05) boost = true;
        }
      }
      if (boost) target = VMAX * HANDLING.boost;
      // «Derrape» (freno): apenas frena, gira más y en las curvas carga un turbo que sale al soltar
      if (brake) target = Math.min(target, Math.max(VMAX * 0.9, r.v * 0.97));
      const curve = Math.abs(k) > 0.0022;
      if (brake && curve && this.started && r.v > VMAX * 0.6) {
        r.drift = Math.min(1, r.drift + dt * 0.55);
        r.drifting = true;
      } else if (r.drifting && !brake) {
        r.drifting = false;
        if (r.drift > 0.2) {
          r.padBoost = Math.min(55, r.padBoost + 15 + r.drift * 28);
          if (r.player) ev.push({ type: 'drift', power: r.drift });
        }
        r.drift = 0;
      } else if (!brake) r.drift = Math.max(0, r.drift - dt);
      // Rebufo: justo detrás de otra nave se va más rápido
      let drafting = false;
      for (const o of this.racers) {
        if (o === r) continue;
        let ds = o.s - r.s;
        if (ds < -L / 2) ds += L;
        if (ds > 8 && ds < 70 && Math.abs(o.u - r.u) < 3.2) drafting = true;
      }
      r.draft = drafting ? r.draft + dt : Math.max(0, r.draft - dt * 2);
      if (r.draft > 0.4) target *= 1.08;
      // Salida perfecta: turbo pulsado justo al «¡YA!» (menos de 0,6 s antes o hasta 0,4 s después)
      if (!this.started) r.preHold = boost ? r.preHold + dt : 0;
      else if (!r.startDone) {
        const aiPerfect = !r.player && r.skill >= this.topSkill;
        const ok = (boost && r.preHold < 0.6) || aiPerfect;
        if (ok || this.time > 0.4 || (boost && r.preHold >= 0.6)) {
          r.startDone = true;
          if (ok) r.padBoost = 42;
          if (r.player) ev.push({ type: 'start', perfect: ok });
        }
      }
      // Daños: hasta un 30 % más lenta; se reparan solos poco a poco
      r.dmg = Math.max(0, r.dmg - dt * 0.04);
      target *= 1 - r.dmg * 0.4;
      if (r.finished !== null) target = Math.min(target, VMAX * 0.7);
      if (!this.started) target = 0;
      // Energía del turbo: se gasta al usarlo y se recarga sola y con las placas
      r.energy = THREE.MathUtils.clamp(r.energy + (boost && this.started ? -0.24 : 0.06) * dt, 0, 1);
      // Dirección directa: la nave responde al momento (solo se suaviza el escalón de las teclas)
      r.steer += (steer - r.steer) * (1 - Math.exp(-dt / (r.player ? HANDLING.tau : 0.1)));
      // Velocidad: acelera fuerte desde parado y cada vez más suave al acercarse a la punta (como en los
      // arcades clásicos), así que un toque al muro apenas cuesta pero ir arrastrándose sí
      if (r.v < target) {
        const tau = target > VMAX * 1.05 ? 0.45 : HANDLING.accTau;
        r.v = Math.min(target, r.v + Math.max(r.v < 50 ? 55 * dt : 0, (target - r.v) * (1 - Math.exp(-dt / tau))));
      } else r.v += (target - r.v) * (1 - Math.exp(-dt / 0.8));
      r.padBoost = Math.max(0, r.padBoost - dt * 10);
      // Rumbo: la nave sigue recta (respecto al mundo) hasta que se gira; si la pista curva, el ángulo
      // respecto a la pista cambia y la nave se va hacia fuera. Sin ayudas automáticas.
      const vt = r.v + r.padBoost;
      r.yawV = r.steer * HANDLING.yaw * (brake ? 1.45 : 1);
      r.psi = THREE.MathUtils.clamp(r.psi + (r.yawV + vt * k) * dt, -0.9, 0.9);
      // Como en los arcades: a lo ancho la nave se mueve como mucho a la velocidad de referencia, así que ir
      // más rápido no la vuelve más nerviosa (el avance sí es a la velocidad real)
      r.vu = Math.min(vt, HANDLING.latRef) * Math.sin(r.psi);
      r.u += r.vu * dt;
      // Ir de lado roba un poco de velocidad
      r.v -= r.v * Math.abs(Math.sin(r.psi)) * 0.1 * dt;
      // Muros como en Mario Kart o F-Zero: la nave resbala a lo largo del muro con un rebote pequeño
      // hacia dentro y sin perder el control (la dirección sigue respondiendo en todo momento)
      r.wallT = Math.max(0, r.wallT - dt);
      // Arrastrarse pegado al muro frena un poco mientras dura (no compensa usarlo de raíl)
      if (Math.abs(r.u) >= lim - 0.05) r.v -= r.v * HANDLING.scrape * dt;
      if (Math.abs(r.u) > lim) {
        const into = Math.sign(r.vu) === Math.sign(r.u);
        r.u = Math.sign(r.u) * lim;
        if (into) {
          const hit = Math.abs(Math.sin(r.psi));
          // Rozar no frena; un golpe de frente, como mucho un 3 %
          r.v *= 1 - Math.min(0.03, Math.max(0, hit - 0.06) * 0.12);
          r.psi = -Math.sign(r.u) * Math.min(0.045, 0.015 + hit * 0.12);
          r.vu = 0;
          if (r.wallT <= 0 && hit > 0.06) {
            r.wallT = 0.35;
            if (r.player) ev.push({ type: 'wall' });
          }
        }
      }
      // Avance y vueltas
      const prevS = r.s;
      r.s += vt * Math.cos(r.psi) * dt;
      // Saltos: al pasar el borde de la rampa sale despedida; con gravedad aterriza tras el hueco
      if (r.fallT > 0) {
        // Cayendo al vacío: baja y reaparece al otro lado, más lenta
        r.fallT -= dt;
        r.vy -= GRAVITY * dt;
        r.h += r.vy * dt;
        r.s = prevS + vt * 0.4 * dt;
        if (r.fallT <= 0) {
          const j = this.track.jumps.find((q) => prevS >= q.s0 - 5 && prevS <= q.s1 + 5) ?? this.track.jumps[0];
          r.s = j.s1 + 12;
          r.h = 0;
          r.vy = 0;
          r.air = false;
          r.v *= 0.6;
          r.padBoost = 0;
        }
      } else {
        for (const j of this.track.jumps) {
          if (!r.air && prevS < j.s0 && r.s >= j.s0) {
            r.air = true;
            r.h = 0;
            r.airT = 0;
            // La rampa lanza lo justo para cruzar siempre el hueco (más alto si se llega lento)
            const fwdV = Math.max(25, vt * Math.cos(r.psi));
            r.vy = Math.max(vt * Math.sin(KICK), (GRAVITY * (j.s1 - j.s0 + 14)) / fwdV / 2);
            if (r.player) ev.push({ type: 'jump' });
          }
        }
        if (r.air) {
          r.airT += dt;
          r.vy -= GRAVITY * dt;
          r.h += r.vy * dt;
          if (r.h <= 0) {
            const over = this.track.jumps.find((q) => r.s > q.s0 && r.s < q.s1);
            if (over) {
              // No ha llegado: al vacío
              r.fallT = 1.1;
              if (r.player) ev.push({ type: 'fall' });
            } else {
              r.air = false;
              r.h = 0;
              r.vy = 0;
              if (r.player) ev.push({ type: 'land', air: r.airT });
            }
          }
        }
        for (const lp of this.track.loops) if (r.player && prevS < lp.s0 && r.s >= lp.s0) ev.push({ type: 'loop' });
      }
      r.superT = Math.max(0, r.superT - dt);
      // Cajas sorpresa: premio al azar (los rivales, siempre turbo)
      this.track.boxes.forEach((b, bi) => {
        const bm = this.boxMeshes[bi];
        if (!bm || bm.t > 0 || r.fallT > 0) return;
        if (prevS < b.s && r.s >= b.s && Math.abs(r.u - b.u) < 3.2 && r.h < 4) {
          bm.t = 5;
          bm.m.visible = false;
          if (r.player) {
            const roll = Math.random();
            const kind = roll < 0.4 ? 'turbo' : roll < 0.7 ? 'energia' : 'supertiro';
            if (kind === 'turbo') r.padBoost = Math.min(60, r.padBoost + 40);
            else if (kind === 'energia') r.energy = 1;
            else r.superT = 6;
            ev.push({ type: 'box', kind });
          } else r.padBoost = Math.min(45, r.padBoost + 20);
        }
      });
      // Franja de recarga: el turbo se llena mientras se va por encima
      const rc = this.track.recharge;
      if (rc) {
        const on = r.s > rc.s0 && r.s < rc.s1 && r.u * rc.side > halfAt(this.track, r.s) - 11 && !r.air;
        if (on) {
          r.energy = Math.min(1, r.energy + dt * 0.55);
          if (r.player && !r.inPit) ev.push({ type: 'recharge' });
        }
        r.inPit = on;
      }
      // Barreras móviles: chocar frena y desvía (no destruye)
      for (const b of this.track.barriers) {
        if (prevS < b.s && r.s >= b.s && !r.air && Math.abs(r.u - this.barrierU(b)) < b.w / 2 + SHIP_R) {
          r.v *= 0.82;
          r.padBoost = 0;
          r.psi = (r.u >= this.barrierU(b) ? 1 : -1) * 0.12;
          if (r.player) ev.push({ type: 'bump' });
        }
      }
      // Aviso al entrar en un embudo
      if (r.player) for (const nw of this.track.narrows) if (prevS < nw.s0 - 120 && r.s >= nw.s0 - 120) ev.push({ type: 'narrow' });
      for (const pad of this.track.pads) {
        if (prevS < pad.s && r.s >= pad.s && Math.abs(r.u - pad.u) < 3.6) {
          r.padBoost = Math.min(45, r.padBoost + 22);
          r.energy = Math.min(1, r.energy + 0.25);
          if (r.player) ev.push({ type: 'pad' });
        }
      }
      if (r.s >= L) {
        r.s -= L;
        r.lap++;
        if (r.lap >= this.laps && r.finished === null) {
          r.finished = this.time;
          this.finishedCount++;
          // Puesto: los que ya habían llegado antes (rivales y otros jugadores)
          const place = 1 + this.racers.filter((o) => o !== r && o.finished !== null && o.finished <= this.time).length;
          if (r.player) ev.push({ type: 'finish', place, time: this.time });
        } else if (r.player && r.lap < this.laps) ev.push({ type: 'lap', lap: r.lap + 1, time: this.time });
      }
    }
    // Roces entre naves: se separan de lado sin frenazos
    for (let a = 0; a < this.racers.length; a++)
      for (let b = a + 1; b < this.racers.length; b++) {
        const A = this.racers[a];
        const B = this.racers[b];
        let ds = A.s - B.s;
        if (ds > L / 2) ds -= L;
        if (ds < -L / 2) ds += L;
        const du = A.u - B.u;
        const R2 = SHIP_R * 2;
        if (A.air || B.air || A.fallT > 0 || B.fallT > 0) continue;
        if (Math.abs(ds) < R2 * 1.6 && Math.abs(du) < R2) {
          const over = ((R2 - Math.abs(du)) / 2) * 0.5;
          const dir = du >= 0 ? 1 : -1;
          A.u = THREE.MathUtils.clamp(A.u + over * dir, -limAt(A.s), limAt(A.s));
          B.u = THREE.MathUtils.clamp(B.u - over * dir, -limAt(B.s), limAt(B.s));
          A.psi += dir * 0.015;
          B.psi -= dir * 0.015;
        }
      }
    // Barreras móviles y cajas que reaparecen
    this.track.barriers.forEach((b, i) => {
      const m = this.barrierMeshes[i];
      if (!m) return;
      frameAt(this.track, b.s, this.tmp);
      m.position.copy(this.tmp.p).addScaledVector(this.tmp.r, this.barrierU(b)).addScaledVector(this.tmp.u, 1.4);
    });
    for (const bm of this.boxMeshes) {
      if (bm.t > 0) {
        bm.t -= dt;
        if (bm.t <= 0) bm.m.visible = true;
      }
      bm.m.rotation.y += dt * 1.6;
      bm.m.rotation.x += dt * 0.7;
    }
    // Trazas de los disparos (se apagan enseguida)
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      b.t -= dt;
      (b.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, b.t / 0.12);
      if (b.t <= 0) {
        this.group.remove(b.m);
        (b.m.material as THREE.Material).dispose();
        this.beams.splice(i, 1);
      }
    }
    // Colocar aviones
    for (const r of this.racers) {
      if (r.player) this.place(r, f, this.time);
      else {
        this.place(r, r.fl!, this.time);
        r.fl!.thrust = 0.6 + r.padBoost / 80;
        r.jet!.update(r.fl!, this.time);
      }
    }
    return ev;
  }

  /** Dirección de la cámara: la del morro (la cámara la sigue con un pequeño retraso) */
  camDir(out: THREE.Vector3) {
    const r = this.me;
    const fr = frameAt(this.track, r.s, this.tmp);
    return out.copy(fr.t).multiplyScalar(Math.cos(r.psi)).addScaledVector(fr.r, Math.sin(r.psi)).normalize();
  }

  /**
   * «Arriba» de la cámara: el horizonte casi recto en las curvas (copia menos de la mitad del peralte)
   * y, en los loops, el de la pista para rodar con el rizo
   */
  camUp(out: THREE.Vector3) {
    const s = this.me.s + 4;
    const fr = frameAt(this.track, s, this.tmp);
    let w = 0.4;
    for (const lp of this.track.loops) {
      const d = Math.max(lp.s0 - s, s - lp.s1, 0);
      w = Math.max(w, 1 - (d / 60) * 0.6);
    }
    return out.set(0, 1, 0).lerp(fr.u, w).normalize();
  }

  /** Clasificación actual */
  standings(): Racer[] {
    return [...this.racers].sort((a, b) => {
      if (a.finished !== null && b.finished !== null) return a.finished - b.finished;
      if (a.finished !== null) return -1;
      if (b.finished !== null) return 1;
      return b.lap * this.track.length + b.s - (a.lap * this.track.length + a.s);
    });
  }

  circuit: Circuit;
  /** cajas sorpresa (malla y tiempo hasta que reaparece) */
  private boxMeshes: { m: THREE.Mesh; t: number }[] = [];
  private barrierMeshes: THREE.Mesh[] = [];

  /** Cajas sorpresa, barreras móviles y franja de recarga */
  private buildElements() {
    const t = this.track;
    const fr = { p: new THREE.Vector3(), t: new THREE.Vector3(), r: new THREE.Vector3(), u: new THREE.Vector3() };
    const boxGeo = new THREE.BoxGeometry(2.6, 2.6, 2.6);
    const boxMat = new THREE.MeshBasicMaterial({ map: boxTexture(), transparent: true, opacity: 0.92 });
    for (const b of t.boxes) {
      const m = new THREE.Mesh(boxGeo, boxMat);
      frameAt(t, b.s, fr);
      m.position.copy(fr.p).addScaledVector(fr.r, b.u).addScaledVector(fr.u, 3);
      this.group.add(m);
      this.boxMeshes.push({ m, t: 0 });
    }
    const barGeo = new THREE.BoxGeometry(8, 2.8, 2);
    const barMat = new THREE.MeshBasicMaterial({ map: hazardTexture() });
    for (const b of t.barriers) {
      const m = new THREE.Mesh(barGeo, barMat);
      frameAt(t, b.s, fr);
      m.position.copy(fr.p).addScaledVector(fr.u, 1.4);
      m.lookAt(m.position.clone().add(fr.t));
      this.group.add(m);
      this.barrierMeshes.push(m);
    }
    if (t.recharge) {
      // Franja verde brillante a lo largo de un lado (dentro de la pista)
      const rc = t.recharge;
      const pp: number[] = [];
      const uv: number[] = [];
      const idx: number[] = [];
      const steps = Math.round((rc.s1 - rc.s0) / DS);
      for (let q = 0; q <= steps; q++) {
        frameAt(t, rc.s0 + q * DS, fr);
        const hw = halfAt(t, rc.s0 + q * DS);
        for (const u of [hw - 10, hw - 1]) {
          const v = fr.p.clone().addScaledVector(fr.r, rc.side * u).addScaledVector(fr.u, 0.08);
          pp.push(v.x, v.y, v.z);
          uv.push(u === hw - 1 ? 1 : 0, q * 0.5);
        }
        if (q < steps) idx.push(q * 2, q * 2 + 1, q * 2 + 2, q * 2 + 1, q * 2 + 3, q * 2 + 2);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      const tex = rechargeTexture();
      tex.wrapT = THREE.RepeatWrapping;
      this.group.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.85, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
    }
  }

  /** Posición lateral de una barrera en este momento */
  private barrierU(b: { amp: number; ph: number }) {
    return Math.sin(this.time * 0.9 + b.ph) * b.amp;
  }

  private beams: { m: THREE.Mesh; t: number }[] = [];
  private beamGeo = new THREE.BoxGeometry(0.16, 0.16, 1).translate(0, 0, -0.5);

  /** Traza luminosa de un disparo */
  private beam(from: THREE.Vector3, to: THREE.Vector3) {
    const m = new THREE.Mesh(this.beamGeo, new THREE.MeshBasicMaterial({ color: 0x80f0ff, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.copy(from);
    m.lookAt(to);
    m.scale.set(1, 1, from.distanceTo(to));
    this.group.add(m);
    this.beams.push({ m, t: 0.12 });
  }

  dispose() {
    this.scene.remove(this.group);
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else mat?.dispose();
    });
  }
}
