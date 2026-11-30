import * as THREE from 'three';
import { Flight, JetModel, type FlightInput, type PlaneVariant } from './jet';
import { mulberry32 } from './world/noise';
import type { Box, CityGen } from './world/city';

/**
 * Carrera a ras de suelo (antigravedad): una pista cerrada que serpentea por el escenario,
 * con muros, bandas, placas de turbo y rivales. Los aviones flotan pegados a la pista.
 */

/** Ancho de la pista (m) */
export const TRACK_W = 24;
/** Separación entre muestras de la pista (m) */
const DS = 4;
/** Velocidad de crucero (m/s, ~570 km/h) */
const VMAX = 158;
/** Velocidad lateral máxima con el stick a tope (m/s) */
const VLAT = 30;
/** Tiempo de respuesta lateral (s): cuanto mayor, más suave */
const TAU = 0.22;
/**
 * Ayuda de dirección: fracción del giro de la pista que la nave sigue sola (estilo F-Zero/WipEout
 * con asistencia). El jugador solo corrige el resto, elige la trazada y esquiva.
 */
const ASSIST = 0.86;
/** Altura a la que flota la nave sobre la pista (m) */
const HOVER = 1.25;
/** Tamaño de las naves respecto a los aviones normales */
export const SHIP_SCALE = 0.34;
/** Radio de choque entre naves (m) */
const SHIP_R = 2.4;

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
}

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
  /** energía del turbo (0..1) */
  energy: number;
  steer: number;
  skill: number;
  lane: number;
  jet?: JetModel;
  fl?: Flight;
  wallT: number;
}

export type HoverEvent = { type: 'lap'; lap: number; time: number } | { type: 'finish'; place: number; time: number } | { type: 'wall' } | { type: 'pad' };

const RIVALS: { name: string; color: number; body: number; variant: PlaneVariant }[] = [
  { name: 'Vespa', color: 0xffd040, body: 0x2a2e36, variant: 'falcon' },
  { name: 'Cobra', color: 0x40e070, body: 0x30343c, variant: 'storm' },
  { name: 'Drone', color: 0xff5070, body: 0x2a2a30, variant: 'mantis' },
  { name: 'Max', color: 0x50b0ff, body: 0x343a44, variant: 'specter' },
  { name: 'Stix', color: 0xc070ff, body: 0x2c2c34, variant: 'comet' },
  { name: 'Turbo', color: 0xff8a30, body: 0x383c44, variant: 'phoenix' },
];

// ---------------------------------------------------------------- Pista
export function buildTrack(gen: CityGen, seed: number): HoverTrack {
  const rand = mulberry32(seed * 7919 + 17);
  // Bucle con forma de estrella irregular alrededor del origen (nunca se cruza consigo mismo)
  const N = 13;
  const base = gen.isReal ? 950 : 1150;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + (rand() - 0.5) * 0.28;
    const r = base * (0.62 + rand() * 0.6);
    pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
  }
  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
  const L = curve.getLength();
  const n = Math.ceil(L / DS);
  const P: THREE.Vector3[] = curve.getSpacedPoints(n).slice(0, n);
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
  // Marco de cada muestra (con peralte en las curvas)
  const pos = new Float32Array(n * 3);
  const tan = new Float32Array(n * 3);
  const right = new Float32Array(n * 3);
  const up = new Float32Array(n * 3);
  const k = new Float32Array(n);
  const yaw = (t: THREE.Vector3) => Math.atan2(-t.x, -t.z);
  const T: THREE.Vector3[] = P.map((_, i) => P[(i + 1) % n].clone().sub(P[(i - 1 + n) % n]).normalize());
  for (let i = 0; i < n; i++) {
    let d = yaw(T[(i + 1) % n]) - yaw(T[(i - 1 + n) % n]);
    d = Math.atan2(Math.sin(d), Math.cos(d));
    k[i] = d / (2 * DS);
  }
  const ks = smooth(Array.from(k), 6);
  const Y = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < n; i++) {
    k[i] = ks[i];
    const t = T[i];
    const r = new THREE.Vector3().crossVectors(t, Y).normalize();
    // Curva a la izquierda (k > 0): el borde derecho sube
    const bank = THREE.MathUtils.clamp(ks[i] * 55, -0.32, 0.32);
    const rb = r.clone().multiplyScalar(Math.cos(bank)).addScaledVector(Y, Math.sin(bank)).normalize();
    const ub = new THREE.Vector3().crossVectors(rb, t).normalize();
    pos.set([P[i].x, P[i].y, P[i].z], i * 3);
    tan.set([t.x, t.y, t.z], i * 3);
    right.set([rb.x, rb.y, rb.z], i * 3);
    up.set([ub.x, ub.y, ub.z], i * 3);
  }
  // Placas de turbo en las rectas
  const pads: { s: number; u: number }[] = [];
  for (let i = 60; i < n - 30; i += 70 + Math.floor(rand() * 40)) {
    let straight = true;
    for (let d = -10; d <= 25; d++) if (Math.abs(k[(i + d) % n]) > 0.0035) straight = false;
    if (straight) pads.push({ s: i * DS, u: [-TRACK_W / 4, 0, TRACK_W / 4][Math.floor(rand() * 3)] });
  }
  return { length: n * DS, n, pos, tan, right, up, k, pads };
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
  const R = TRACK_W / 2 + 6;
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
function roadTexture() {
  const W = 64;
  const H = 64;
  const d = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 4;
      const u = x / W;
      let c = [70, 76, 88];
      const n = ((x * 73856093) ^ (y * 19349663)) & 7;
      c = c.map((v) => v + n - 3);
      // Bandas rojas y blancas en los bordes
      if (u < 0.1 || u > 0.9) c = y < H / 2 ? [214, 50, 60] : [240, 240, 240];
      else if (u < 0.125 || u > 0.875) c = [235, 235, 235];
      // Líneas de carril discontinuas y flechas de dirección
      else if ((Math.abs(u - 0.375) < 0.016 || Math.abs(u - 0.625) < 0.016) && y % 32 < 18) c = [225, 225, 215];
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
  const hw = TRACK_W / 2;
  const P = (i: number) => new THREE.Vector3(t.pos[(i % n) * 3], t.pos[(i % n) * 3 + 1], t.pos[(i % n) * 3 + 2]);
  const R = (i: number) => new THREE.Vector3(t.right[(i % n) * 3], t.right[(i % n) * 3 + 1], t.right[(i % n) * 3 + 2]);
  const U = (i: number) => new THREE.Vector3(t.up[(i % n) * 3], t.up[(i % n) * 3 + 1], t.up[(i % n) * 3 + 2]);
  // Firme
  const rp: number[] = [];
  const ruv: number[] = [];
  const ri: number[] = [];
  for (let i = 0; i <= n; i++) {
    const p = P(i);
    const r = R(i);
    const a = p.clone().addScaledVector(r, -hw);
    const b = p.clone().addScaledVector(r, hw);
    rp.push(a.x, a.y, a.z, b.x, b.y, b.z);
    const v = (i * DS) / 24;
    ruv.push(0, v, 1, v);
    if (i < n) {
      const o = i * 2;
      ri.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
    }
  }
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3));
  rg.setAttribute('uv', new THREE.Float32BufferAttribute(ruv, 2));
  rg.setIndex(ri);
  rg.computeVertexNormals();
  const road = new THREE.Mesh(rg, new THREE.MeshLambertMaterial({ map: roadTexture() }));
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
    const p0 = P(i);
    const p1 = P(i + 1);
    const r0 = R(i);
    const r1 = R(i + 1);
    const u0 = U(i);
    const u1 = U(i + 1);
    const stripe = Math.floor(i / 3) % 2 === 0;
    for (const side of [-1, 1]) {
      const e0 = p0.clone().addScaledVector(r0, side * hw);
      const e1 = p1.clone().addScaledVector(r1, side * hw);
      const t0 = e0.clone().addScaledVector(u0, wallH);
      const t1 = e1.clone().addScaledVector(u1, wallH);
      const m0 = e0.clone().addScaledVector(u0, wallH * 0.72);
      const m1 = e1.clone().addScaledVector(u1, wallH * 0.72);
      const teal = stripe ? [0.12, 0.5, 0.46] : [0.1, 0.44, 0.4];
      quad(e0, e1, m1, m0, teal);
      quad(m0, m1, t1, t0, [0.55, 0.95, 0.85]);
      // Canto de la plataforma
      const b0 = e0.clone().addScaledVector(u0, -thick);
      const b1 = e1.clone().addScaledVector(u1, -thick);
      quad(b0, b1, e1, e0, [0.22, 0.24, 0.28]);
    }
    const l0 = p0.clone().addScaledVector(r0, -hw).addScaledVector(u0, -thick);
    const l1 = p1.clone().addScaledVector(r1, -hw).addScaledVector(u1, -thick);
    const q0 = p0.clone().addScaledVector(r0, hw).addScaledVector(u0, -thick);
    const q1 = p1.clone().addScaledVector(r1, hw).addScaledVector(u1, -thick);
    quad(l0, q0, q1, l1, [0.16, 0.17, 0.2]);
  }
  const wg = new THREE.BufferGeometry();
  wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3));
  wg.setAttribute('color', new THREE.Float32BufferAttribute(wc, 3));
  wg.computeVertexNormals();
  group.add(new THREE.Mesh(wg, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));
  // Pilares donde la pista va alta
  const pil: THREE.Matrix4[] = [];
  for (let i = 0; i < n; i += 12) {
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
  const beam = new THREE.Mesh(new THREE.BoxGeometry(TRACK_W + 5, 2.4, 1.2), new THREE.MeshBasicMaterial({ map: ct }));
  beam.position.set(0, 10.5, 0);
  gantry.add(beam);
  const line = new THREE.Mesh(new THREE.PlaneGeometry(TRACK_W, 3), new THREE.MeshBasicMaterial({ map: ct, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  line.rotation.x = -Math.PI / 2;
  line.position.y = 0.05;
  gantry.add(line);
  gantry.position.copy(tmp.p);
  gantry.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(tmp.r, tmp.u, tmp.t.clone().negate()));
  group.add(gantry);
  return group;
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
  private tmp = { p: new THREE.Vector3(), t: new THREE.Vector3(), r: new THREE.Vector3(), u: new THREE.Vector3() };
  carve: (b: Box) => boolean;

  constructor(
    private scene: THREE.Scene,
    gen: CityGen,
    seed: number,
    opts: { bots: number; laps: number; name: string },
  ) {
    this.laps = opts.laps;
    this.track = buildTrack(gen, seed);
    this.carve = makeCarver(this.track);
    this.group.add(trackMesh(this.track, gen));
    scene.add(this.group);
    const total = opts.bots + 1;
    // Parrilla: dos columnas; el jugador sale el último para tener a quién adelantar
    for (let i = 0; i < total; i++) {
      const player = i === total - 1;
      const row = Math.floor(i / 2);
      const spec = RIVALS[i % RIVALS.length];
      const r: Racer = {
        id: player ? 'me' : `hv${i}`,
        name: player ? opts.name : spec.name,
        color: player ? '#4fc3ff' : `#${spec.color.toString(16).padStart(6, '0')}`,
        player,
        s: -12 - row * 14,
        u: (i % 2 ? 1 : -1) * TRACK_W * 0.2,
        v: 0,
        vu: 0,
        lap: 0,
        finished: null,
        padBoost: 0,
        psi: 0,
        energy: 1,
        steer: 0,
        skill: 0.9 + (i / total) * 0.12 + Math.random() * 0.03,
        lane: (Math.random() - 0.5) * TRACK_W * 0.35,
        wallT: 0,
      };
      if (!player) {
        r.jet = new JetModel(spec.color, spec.body, spec.variant);
        r.jet.group.scale.setScalar(SHIP_SCALE);
        r.fl = new Flight();
        this.group.add(r.jet.group);
      }
      this.racers.push(r);
    }
  }

  get me() {
    return this.racers[this.racers.length - 1];
  }

  /** Posición del avión de un corredor en el mundo */
  place(r: Racer, f: Flight, time: number) {
    const fr = frameAt(this.track, r.s, this.tmp);
    f.pos.copy(fr.p).addScaledVector(fr.r, r.u).addScaledVector(fr.u, HOVER + Math.sin(time * 3 + r.skill * 20) * 0.08);
    // El morro apunta según el ángulo respecto a la pista
    f.yaw = Math.atan2(-fr.t.x, -fr.t.z) - r.psi;
    f.pitch = Math.asin(THREE.MathUtils.clamp(fr.t.y, -1, 1));
    // Peralte de la pista + inclinación al girar
    const bank = Math.asin(THREE.MathUtils.clamp(fr.r.y, -1, 1));
    f.roll = -bank - r.steer * 0.55;
    f.speed = r.v + r.padBoost;
  }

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
    const lim = TRACK_W / 2 - SHIP_R - 0.6;
    for (const r of this.racers) {
      const k = curvAt(this.track, r.s);
      let steer = 0;
      let boost = false;
      let brake = false;
      let target = VMAX;
      if (r.player) {
        steer = THREE.MathUtils.clamp(input.x, -1, 1);
        boost = !!input.boost && r.energy > 0.02;
        brake = !!input.brake;
      } else {
        // Trazada: por dentro de las curvas que vienen, cada rival en su carril, y adelantando por el hueco libre
        let kAhead = 0;
        for (let d = 30; d <= 150; d += 30) kAhead += curvAt(this.track, r.s + d) / 5;
        let want = THREE.MathUtils.clamp(-kAhead * 2600, -1, 1) * TRACK_W * 0.3 + r.lane * (1 - Math.min(1, Math.abs(kAhead) * 300));
        for (const o of this.racers) {
          if (o === r) continue;
          let ds = o.s - r.s;
          if (ds < -L / 2) ds += L;
          if (ds > L / 2) ds -= L;
          if (ds > 0 && ds < 35 && Math.abs(o.u - want) < SHIP_R * 2.6) want = o.u + (want >= o.u ? 1 : -1) * SHIP_R * 2.8;
        }
        want = THREE.MathUtils.clamp(want, -lim, lim);
        // Control como el del jugador: velocidad lateral hacia el carril, compensando la curva
        const aOut = (1 - ASSIST) * r.v * r.v * k;
        steer = THREE.MathUtils.clamp(((want - r.u) * 0.9 - r.vu * 0.25 - aOut * TAU) / VLAT, -1, 1);
        // Gomas: los que van por delante del jugador aflojan algo y los de detrás aprietan
        const ahead = r.lap * L + r.s - (me.lap * L + me.s);
        const rubber = THREE.MathUtils.clamp(1 - ahead / 5000, 0.9, 1.06);
        target = VMAX * r.skill * rubber;
        // Turbo en las rectas largas cuando tienen energía
        boost = r.energy > 0.5 && Math.abs(kAhead) < 0.0015 && Math.random() < 0.9;
      }
      if (boost) target = VMAX * 1.24;
      if (brake) target = VMAX * 0.62;
      if (r.finished !== null) target = Math.min(target, VMAX * 0.7);
      if (!this.started) target = 0;
      // Energía del turbo: se gasta al usarlo y se recarga sola y con las placas
      r.energy = THREE.MathUtils.clamp(r.energy + (boost && this.started ? -0.24 : 0.06) * dt, 0, 1);
      r.steer += (steer - r.steer) * Math.min(1, dt * 10);
      // Velocidad
      const acc = r.v < target ? (r.v < 60 ? 70 : 34) : 55;
      r.v += Math.sign(target - r.v) * Math.min(Math.abs(target - r.v), acc * dt);
      r.padBoost = Math.max(0, r.padBoost - dt * 16);
      // Lateral: el stick fija la velocidad de lado (respuesta suave); la curva no compensada empuja hacia fuera
      const vt = r.v + r.padBoost;
      const aOut = (1 - ASSIST) * vt * vt * k;
      const vWant = r.steer * VLAT * (brake ? 1.45 : 1);
      r.vu += ((vWant - r.vu) / TAU + aOut) * dt;
      r.u += r.vu * dt;
      // El ángulo de la nave es solo visual (hacia donde se mueve)
      r.psi = Math.atan2(r.vu, Math.max(30, vt));
      // Muros: rebote suave que endereza la nave
      r.wallT = Math.max(0, r.wallT - dt);
      if (Math.abs(r.u) > lim) {
        const into = Math.sign(r.vu) === Math.sign(r.u);
        r.u = Math.sign(r.u) * lim;
        if (into) {
          const hit = Math.abs(r.vu) / Math.max(30, vt);
          r.v *= 1 - Math.min(0.14, 0.02 + hit * 0.6);
          r.vu = -r.vu * 0.3;
          if (r.wallT <= 0 && hit > 0.04) {
            r.wallT = 0.35;
            if (r.player) ev.push({ type: 'wall' });
          }
        }
      }
      // Avance y vueltas
      const prevS = r.s;
      r.s += vt * dt;
      for (const pad of this.track.pads) {
        if (prevS < pad.s && r.s >= pad.s && Math.abs(r.u - pad.u) < 4.5) {
          r.padBoost = Math.min(60, r.padBoost + 38);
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
          if (r.player) ev.push({ type: 'finish', place: this.finishedCount, time: this.time });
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
        if (Math.abs(ds) < R2 * 1.6 && Math.abs(du) < R2) {
          const over = (R2 - Math.abs(du)) / 2;
          const dir = du >= 0 ? 1 : -1;
          A.u = THREE.MathUtils.clamp(A.u + over * dir, -lim, lim);
          B.u = THREE.MathUtils.clamp(B.u - over * dir, -lim, lim);
          A.vu += dir * 1.5;
          B.vu -= dir * 1.5;
          // El de detrás pierde un poco
          if (ds > 0) B.v *= 0.997;
          else A.v *= 0.997;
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

  /** Clasificación actual */
  standings(): Racer[] {
    return [...this.racers].sort((a, b) => {
      if (a.finished !== null && b.finished !== null) return a.finished - b.finished;
      if (a.finished !== null) return -1;
      if (b.finished !== null) return 1;
      return b.lap * this.track.length + b.s - (a.lap * this.track.length + a.s);
    });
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
