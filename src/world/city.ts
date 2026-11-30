import type { Stage } from '../stages';
import { fbm, hash2, hash3, mulberry32 } from './noise';
import { canyonFloor, canyonH, cyberBlock, genCanyonBlock, genIceBlock, genJungleBlock, ruinBlock } from './biomes';
import { RC, realMap, type RealSource } from './real';

/** Ancho de calle (m) */
export const ROAD = 16;
/** Periodo de la cuadrícula: calle + manzana (m) */
export const PERIOD = 80;
export const BLOCK = PERIOD - ROAD;
export const CHUNK_BLOCKS = 4;
/** Tamaño de un chunk (m) */
export const CHUNK = PERIOD * CHUNK_BLOCKS;
/** Cada cuántas calles hay una avenida principal (con puente sobre el agua) */
export const AVENUE_EVERY = 5;

/** Estilos de edificio (el shader dibuja fachada y tejado según el estilo) */
export const S_OFFICE = 0;
export const S_GLASS = 1;
export const S_RESID = 2;
export const S_INDUST = 3;
export const S_DETAIL = 4;
export const S_HOUSE = 5;
export const S_DECO = 6;
export const S_ROOF = 7;

/** Caja apoyada en el suelo (y de 0 a h) o flotante si y0 > 0 */
export interface Box {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  y0: number;
  h: number;
  color: number;
  /** Estilo de edificio (S_*) */
  style?: number;
  /** Aleatorio 0..1 propio del edificio */
  seed?: number;
  /** Losa o arco con hueco debajo: se puede pasar por debajo (no cuenta como suelo) */
  arch?: boolean;
  /** Giro sobre el eje vertical (rad), solo decorativo (humo) */
  rot?: number;
  /** Terreno (mapas reales): caja ficticia para los choques con el relieve */
  terrain?: boolean;
}

export type BlockKind = 'buildings' | 'park' | 'plaza' | 'parking' | 'sports' | 'port';

export interface BlockData {
  kind: BlockKind;
  park: boolean;
  buildings: Box[];
  trees: Box[];
  /** Balizas rojas (antenas y azoteas muy altas) */
  lights: { x: number; y: number; z: number }[];
  maxH: number;
  /** Columnas de humo (zona de guerra) */
  smoke?: { x: number; y: number; z: number }[];
}

export type RingKind = 'normal' | 'ammo' | 'repair' | 'missile' | 'turbo' | 'gold' | 'sea' | 'canyon';

export interface RingSpawn {
  id: string;
  kind: RingKind;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export class CityGen {
  private blockCache = new Map<number, BlockData>();
  private treeColors: number[];

  /** Mapa real (relieve, suelo y edificios de OpenStreetMap) si el escenario es del mundo real */
  real: RealSource | null = null;

  constructor(public readonly stage: Stage) {
    this.treeColors = stage.palette.tree.map(hexToInt);
    if (stage.real) this.real = realMap(stage.real);
  }

  /** Pone el mapa real cuando termina de descargarse (y olvida las manzanas generadas sin él) */
  setReal(m: RealSource) {
    this.real = m;
    this.blockCache.clear();
  }

  /** Olvida las manzanas ya generadas en una zona (cuando llegan sus datos del mundo abierto) */
  forgetBlocks(x0: number, z0: number, x1: number, z1: number) {
    for (let bx = Math.floor(x0 / PERIOD) - 1; bx <= Math.floor(x1 / PERIOD) + 1; bx++)
      for (let bz = Math.floor(z0 / PERIOD) - 1; bz <= Math.floor(z1 / PERIOD) + 1; bz++) this.blockCache.delete((bx + 32768) * 65536 + (bz + 32768));
  }

  get isReal() {
    return this.stage.biome === 'real';
  }

  /** Altura del terreno (0 salvo en los mapas reales) */
  groundAt(x: number, z: number): number {
    return this.real ? this.real.ground(x, z) : 0;
  }

  /** Valor bruto del ruido de agua (menor = más profundo) */
  waterValue(x: number, z: number): number {
    const st = this.stage;
    if (st.biome === 'real') {
      const c = this.real ? this.real.clsAt(x, z) : RC.SEA;
      return c === RC.SEA || c === RC.WATER ? 0 : 1;
    }
    if (st.biome === 'jungle') {
      // Ríos que serpentean (ruido "en cresta") y alguna laguna
      const wx = x + (fbm(x / 500, z / 500, st.seed + 7, 2) - 0.5) * 380;
      const wz = z + (fbm(x / 500, z / 500, st.seed + 8, 2) - 0.5) * 380;
      const n = fbm(wx / 2600, wz / 2600, st.seed, 3);
      const lake = fbm(x / 1100, z / 1100, st.seed + 3, 2);
      return Math.min(0.3 + Math.abs(n - 0.5) * 2.6, lake + 0.1);
    }
    if (st.biome === 'canyon') {
      // Río al fondo de los cañones y oasis en la llanura
      const n = fbm(x / 1500, z / 1500, st.seed + 11, 3);
      const plain = fbm(x / 2600, z / 2600, st.seed + 13, 2);
      const river = plain >= 0.36 ? 0.29 + Math.abs(n - 0.5) * 4 : 1;
      const oasis = 0.2 + fbm(x / 500, z / 500, st.seed + 14, 2) * 0.6;
      return Math.min(river, plain < 0.3 ? oasis : 1);
    }
    const s = this.stage.waterScale;
    // Distorsión ligera para costas más orgánicas
    const wx = x + (fbm(x / 400, z / 400, this.stage.seed + 7, 2) - 0.5) * 300;
    const wz = z + (fbm(x / 400, z / 400, this.stage.seed + 8, 2) - 0.5) * 300;
    return fbm(wx / s, wz / s, this.stage.seed, 4);
  }

  isWater(x: number, z: number): boolean {
    return this.waterValue(x, z) < this.stage.waterLevel;
  }

  /** Factor 0..1 de "centro urbano" (rascacielos) */
  downtown(x: number, z: number): number {
    const v = fbm(x / 2600, z / 2600, this.stage.seed + 99, 3);
    return clamp01((v - 0.52) / 0.2);
  }

  isAvenue(index: number): boolean {
    return ((index % AVENUE_EVERY) + AVENUE_EVERY) % AVENUE_EVERY === 0;
  }

  block(bx: number, bz: number): BlockData {
    const key = (bx + 32768) * 65536 + (bz + 32768);
    let b = this.blockCache.get(key);
    if (b) return b;
    if (this.blockCache.size > 6000) this.blockCache.clear();
    b = this.genBlock(bx, bz);
    if (this.carve) {
      // Carrera a ras de suelo: se quita lo que estorba en la pista
      const keep = b.buildings.filter((x) => !this.carve!(x));
      if (keep.length !== b.buildings.length) {
        b = { ...b, buildings: keep, trees: b.trees.filter((x) => !this.carve!(x)), lights: b.lights.filter((l) => keep.some((k) => l.x >= k.x0 - 1 && l.x <= k.x1 + 1 && l.z >= k.z0 - 1 && l.z <= k.z1 + 1)) };
        b.maxH = keep.reduce((m, x) => Math.max(m, x.y0 + x.h), this.real ? this.real.ground(bx * PERIOD + 40, bz * PERIOD + 40) : 0);
      } else if (b.trees.some((x) => this.carve!(x))) b = { ...b, trees: b.trees.filter((x) => !this.carve!(x)) };
    }
    this.blockCache.set(key, b);
    return b;
  }

  /** Quita del mundo lo que toque (pista de carrera); null para dejarlo como estaba */
  carve: ((b: Box) => boolean) | null = null;

  /** Olvida todas las manzanas generadas */
  clearBlocks() {
    this.blockCache.clear();
  }

  private genBlock(bx: number, bz: number): BlockData {
    const st = this.stage;
    const rand = mulberry32(Math.floor(hash2(bx, bz, st.seed) * 4294967296));
    if (st.biome === 'real') return this.genRealBlock(bx, bz, rand);
    if (st.biome === 'jungle' || st.biome === 'canyon' || st.biome === 'ice') {
      const out: BlockData = { kind: 'buildings', park: false, buildings: [], trees: [], lights: [], maxH: 0 };
      if (st.biome === 'jungle') genJungleBlock(this, bx, bz, rand, out);
      else if (st.biome === 'canyon') genCanyonBlock(this, bx, bz, rand, out);
      else genIceBlock(this, bx, bz, rand, out);
      return out;
    }
    const out = this.genCityBlock(bx, bz, rand);
    if (st.biome === 'war') ruinBlock(this, bx, bz, rand, out);
    // Palmeras sobre el anillo de los atolones
    if (st.id === 'archipelago') {
      for (let k = 0; k < 6; k++) {
        const x = bx * PERIOD + rand() * PERIOD;
        const z = bz * PERIOD + rand() * PERIOD;
        const a = this.atollAt(x, z);
        if (!a || Math.abs(Math.hypot(x - a.cx, z - a.cz) - a.r) > 12) continue;
        out.trees.push({ x0: x - 0.6, z0: z - 0.6, x1: x + 0.6, z1: z + 0.6, y0: 0, h: 9 + rand() * 4, color: 0x7a5a3a });
        out.trees.push({ x0: x - 4, z0: z - 4, x1: x + 4, z1: z + 4, y0: 9, h: 2.5, color: 0x3aa040 });
      }
    }
    if (st.biome === 'cyber') cyberBlock(this, bx, bz, rand, out);
    return out;
  }

  /** Manzana de un mapa real: edificios de OpenStreetMap sobre el relieve y árboles */
  private genRealBlock(bx: number, bz: number, rand: () => number): BlockData {
    const out: BlockData = { kind: 'buildings', park: false, buildings: [], trees: [], lights: [], maxH: 0 };
    const m = this.real;
    if (!m) return out;
    const x0 = bx * PERIOD;
    const z0 = bz * PERIOD;
    // Altura máxima del terreno en la manzana
    let gmax = 0;
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) gmax = Math.max(gmax, m.ground(x0 + i * 20, z0 + j * 20));
    out.maxH = gmax;
    const night = this.stage.night;
    for (const r of m.rectsIn(bx, bz)) {
      const g = Math.min(m.ground(r.x0, r.z0), m.ground(r.x1, r.z0), m.ground(r.x0, r.z1), m.ground(r.x1, r.z1), m.ground((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2));
      const rr = mulberry32(Math.floor(r.seed * 4294967296) || 1);
      let color = this.realColor(r.style, rr);
      if (night) color = mixInt(color, 0x1a2040, 0.5);
      // Si el edificio empieza en el suelo, que no flote sobre las cuestas
      const y0 = r.minH > 0 ? g + r.minH : g - 1;
      const h = r.h - r.minH + (r.minH > 0 ? 0 : 1);
      // Tejados de vivienda: sin césped ni placas solares (el shader los elige con seed < 0.55)
      const seed = r.style === S_RESID ? 0.55 + r.seed * 0.45 : r.seed;
      out.buildings.push({ x0: r.x0, z0: r.z0, x1: r.x1, z1: r.z1, y0, h, color, style: r.style, seed });
      const top = y0 + h;
      if (top > out.maxH) out.maxH = top;
      if (r.h > 150 && (r.x1 - r.x0) * (r.z1 - r.z0) < 900 && out.lights.length < 2) out.lights.push({ x: (r.x0 + r.x1) / 2, y: top + 0.6, z: (r.z0 + r.z1) / 2 });
    }
    // Árboles: los de OpenStreetMap y relleno en parques y bosques
    const tree = (x: number, z: number, big: number) => {
      const t = this.tree(x, z, rand);
      const g = m.ground(x, z);
      const k = big;
      const cx = (t.x0 + t.x1) / 2, cz = (t.z0 + t.z1) / 2;
      const hw = ((t.x1 - t.x0) / 2) * k;
      out.trees.push({ ...t, x0: cx - hw, x1: cx + hw, z0: cz - hw, z1: cz + hw, y0: g + t.y0 * k, h: t.h * k });
    };
    for (const [x, z] of m.treesIn(bx, bz)) tree(x, z, 1);
    const everest = this.stage.real === 'everest';
    for (let k = 0; k < 14; k++) {
      const x = x0 + rand() * PERIOD;
      const z = z0 + rand() * PERIOD;
      const c = m.clsAt(x, z);
      if (c === RC.FOREST || (c === RC.PARK && k < 5) || (c === RC.CEMETERY && k < 3) || (c === RC.SCRUB && k < (everest ? 2 : 6))) {
        if (m.rectsIn(bx, bz).some((r) => x > r.x0 - 2 && x < r.x1 + 2 && z > r.z0 - 2 && z < r.z1 + 2)) continue;
        tree(x, z, everest ? 0.5 : 1.15);
      }
    }
    return out;
  }

  /** Color de un edificio real según su estilo */
  private realColor(style: number, rand: () => number): number {
    if (style === S_RESID || style === S_OFFICE) {
      const list = this.stage.palette.buildings;
      return hexToInt(list[Math.floor(rand() * list.length)]);
    }
    const pal = STYLE_PALETTES[style] ?? this.stage.palette.buildings;
    return hexToInt(pal[Math.floor(rand() * pal.length)]);
  }

  private genCityBlock(bx: number, bz: number, rand: () => number): BlockData {
    const st = this.stage;
    const x0 = bx * PERIOD + ROAD;
    const z0 = bz * PERIOD + ROAD;
    const buildings: Box[] = [];
    const trees: Box[] = [];
    const lights: { x: number; y: number; z: number }[] = [];
    const cx = x0 + BLOCK / 2;
    const cz = z0 + BLOCK / 2;
    const dt = this.downtown(cx, cz);
    const out: BlockData = { kind: 'buildings', park: false, buildings, trees, lights, maxH: 0 };

    // Tipo de manzana
    const kr = rand();
    const dry = !this.isWater(cx, cz) && !this.isWater(x0, z0) && !this.isWater(x0 + BLOCK, z0 + BLOCK);
    // Puerto: manzanas en la orilla (fuera del centro) con grúas y contenedores
    const shore = dry && (this.isWater(cx + PERIOD * 0.9, cz) || this.isWater(cx - PERIOD * 0.9, cz) || this.isWater(cx, cz + PERIOD * 0.9) || this.isWater(cx, cz - PERIOD * 0.9));
    if (shore && dt < 0.35 && (st.biome ?? 'city') !== 'war' && hash2(bx, bz, st.seed + 121) < 0.45) {
      out.kind = 'port';
      this.genPort(x0, z0, rand, out);
      return out;
    }
    if (kr < st.parkChance) out.kind = 'park';
    else if (dry && kr < st.parkChance + 0.04 + dt * 0.05) out.kind = 'plaza';
    else if (dry && kr < st.parkChance + 0.1 && dt < 0.5) out.kind = 'parking';
    else if (dry && kr < st.parkChance + 0.13 && dt < 0.3) out.kind = 'sports';
    out.park = out.kind === 'park';

    if (out.kind === 'park') {
      const n = 10 + Math.floor(rand() * 14);
      for (let i = 0; i < n; i++) {
        const tx = x0 + 4 + rand() * (BLOCK - 8);
        const tz = z0 + 4 + rand() * (BLOCK - 8);
        if (this.isWater(tx, tz)) continue;
        trees.push(this.tree(tx, tz, rand));
      }
      return out;
    }
    if (out.kind === 'plaza') {
      // Árboles alineados alrededor de la plaza y un quiosco
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        trees.push(this.tree(cx + Math.cos(a) * 24, cz + Math.sin(a) * 24, rand));
      }
      return out;
    }
    if (out.kind === 'parking') {
      const c = this.styleColor(S_DETAIL, rand);
      buildings.push({ x0: cx - 3, z0: z0 + 4, x1: cx + 3, z1: z0 + 9, y0: 0, h: 3, color: c, style: S_DETAIL, seed: rand() });
      out.maxH = 3;
      return out;
    }
    if (out.kind === 'sports') return out;

    const r = rand();
    const n = dt > 0.6 && r < 0.4 ? 1 : r < 0.55 ? 2 : 3;
    const lot = BLOCK / n;
    const inset = n === 1 ? 5 : 3;

    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const lx0 = x0 + i * lot;
        const lz0 = z0 + j * lot;
        if (
          this.isWater(lx0, lz0) ||
          this.isWater(lx0 + lot, lz0) ||
          this.isWater(lx0, lz0 + lot) ||
          this.isWater(lx0 + lot, lz0 + lot) ||
          this.isWater(lx0 + lot / 2, lz0 + lot / 2)
        ) {
          continue;
        }
        if (rand() < 0.07) {
          for (let k = 0; k < 3; k++) trees.push(this.tree(lx0 + 4 + rand() * (lot - 8), lz0 + 4 + rand() * (lot - 8), rand));
          continue;
        }
        this.genLot(lx0, lz0, lot, inset, dt, rand, out);
      }
    }
    return out;
  }

  /** Puerto: filas de contenedores apilados y una grúa pórtico */
  private genPort(x0: number, z0: number, rand: () => number, out: BlockData) {
    const COLORS = [0xc83a2e, 0x2a6ac0, 0x3a9a4a, 0xe08a20, 0xd8c040, 0x7a8088, 0x8a3a8a, 0x1e8a8a];
    const push = (b: Box) => {
      out.buildings.push(b);
      out.maxH = Math.max(out.maxH, b.y0 + b.h);
    };
    const alongX = rand() < 0.5;
    for (let row = 0; row < 4; row++) {
      for (let k = 0; k < 4; k++) {
        if (rand() < 0.15) continue;
        const stack = 1 + Math.floor(rand() * 4);
        const a = 6 + k * 14;
        const b = 8 + row * 12;
        const [cx0, cz0, cx1, cz1] = alongX ? [x0 + a, z0 + b, x0 + a + 12, z0 + b + 5] : [x0 + b, z0 + a, x0 + b + 5, z0 + a + 12];
        for (let l = 0; l < stack; l++) push({ x0: cx0, z0: cz0, x1: cx1, z1: cz1, y0: 0, h: 2.7 * (l + 1), color: COLORS[Math.floor(rand() * COLORS.length)], style: S_DETAIL, seed: rand() });
      }
    }
    // Grúa pórtico: dos patas, viga superior y pluma
    const yellow = rand() < 0.5 ? 0xe0b020 : 0xc83a2e;
    const H = 36 + rand() * 14;
    const gx = x0 + 6 + rand() * (BLOCK - 20);
    const gz = z0 + 6 + rand() * (BLOCK - 20);
    if (alongX) {
      push({ x0: gx, z0: z0 + 2, x1: gx + 2, z1: z0 + 4, y0: 0, h: H, color: yellow, style: S_DETAIL, seed: 0.3 });
      push({ x0: gx, z0: z0 + BLOCK - 4, x1: gx + 2, z1: z0 + BLOCK - 2, y0: 0, h: H, color: yellow, style: S_DETAIL, seed: 0.3 });
      push({ x0: gx - 1, z0: z0 + 2, x1: gx + 3, z1: z0 + BLOCK + 22, y0: H, h: 3, color: yellow, style: S_DETAIL, seed: 0.3, arch: true });
    } else {
      push({ x0: x0 + 2, z0: gz, x1: x0 + 4, z1: gz + 2, y0: 0, h: H, color: yellow, style: S_DETAIL, seed: 0.3 });
      push({ x0: x0 + BLOCK - 4, z0: gz, x1: x0 + BLOCK - 2, z1: gz + 2, y0: 0, h: H, color: yellow, style: S_DETAIL, seed: 0.3 });
      push({ x0: x0 + 2, z0: gz - 1, x1: x0 + BLOCK + 22, z1: gz + 3, y0: H, h: 3, color: yellow, style: S_DETAIL, seed: 0.3, arch: true });
    }
    out.lights.push({ x: gx + 1, y: H + 4, z: gz + 1 });
  }

  /** Atolón (Archipiélago): centro y radio del anillo de arena en mar abierto, o null */
  atollAt(x: number, z: number): { cx: number; cz: number; r: number } | null {
    if (this.stage.id !== 'archipelago') return null;
    const cell = 1400;
    const ix = Math.floor(x / cell);
    const iz = Math.floor(z / cell);
    for (let i = ix - 1; i <= ix + 1; i++)
      for (let j = iz - 1; j <= iz + 1; j++) {
        if (hash2(i, j, this.stage.seed + 131) > 0.45) continue;
        const cx = (i + 0.25 + hash2(i, j, 132) * 0.5) * cell;
        const cz = (j + 0.25 + hash2(i, j, 133) * 0.5) * cell;
        const r = 150 + hash2(i, j, 134) * 130;
        if (Math.hypot(x - cx, z - cz) > r + 40) continue;
        // solo en aguas profundas
        if (this.waterValue(cx, cz) > this.stage.waterLevel - 0.06) continue;
        return { cx, cz, r };
      }
    return null;
  }

  /** Elige un arquetipo y construye el solar */
  private genLot(lx0: number, lz0: number, lot: number, inset: number, dt: number, rand: () => number, out: BlockData) {
    const st = this.stage;
    const t = rand();
    let style: number;
    if (dt > 0.55) style = t < 0.35 ? S_GLASS : t < 0.5 ? S_DECO : t < 0.85 ? S_OFFICE : S_RESID;
    else if (dt > 0.18) style = t < 0.45 ? S_OFFICE : t < 0.6 ? S_GLASS : S_RESID;
    else style = t < 0.42 ? S_RESID : t < 0.62 && lot < 40 ? S_HOUSE : t < 0.78 ? S_INDUST : S_OFFICE;

    const push = (b: Box) => {
      out.buildings.push(b);
      out.maxH = Math.max(out.maxH, b.h);
    };
    const snap = (h: number) => Math.max(4, Math.round(h / 3.5) * 3.5);
    const seed = rand();

    if (style === S_HOUSE) {
      // Cuatro casas con tejado a dos aguas (cuerpo + cumbrera)
      const half = lot / 2;
      for (let a = 0; a < 2; a++)
        for (let b = 0; b < 2; b++) {
          if (rand() < 0.15) continue;
          const hx0 = lx0 + a * half + 3 + rand() * 2;
          const hz0 = lz0 + b * half + 3 + rand() * 2;
          const hx1 = lx0 + (a + 1) * half - 3 - rand() * 2;
          const hz1 = lz0 + (b + 1) * half - 3 - rand() * 2;
          const h = 5 + Math.floor(rand() * 2) * 3;
          const wall = this.styleColor(S_HOUSE, rand);
          const roof = this.roofColor(rand);
          push({ x0: hx0, z0: hz0, x1: hx1, z1: hz1, y0: 0, h, color: wall, style: S_HOUSE, seed: rand() });
          const alongX = hx1 - hx0 > hz1 - hz0;
          const w = alongX ? (hz1 - hz0) * 0.3 : (hx1 - hx0) * 0.3;
          const mx = (hx0 + hx1) / 2;
          const mz = (hz0 + hz1) / 2;
          // Faldones escalonados que simulan el tejado inclinado
          push(alongX
            ? { x0: hx0 - 0.4, z0: hz0 - 0.4, x1: hx1 + 0.4, z1: hz1 + 0.4, y0: 0, h: h + 1, color: roof, style: S_ROOF, seed: 0.2 }
            : { x0: hx0 - 0.4, z0: hz0 - 0.4, x1: hx1 + 0.4, z1: hz1 + 0.4, y0: 0, h: h + 1, color: roof, style: S_ROOF, seed: 0.2 });
          push(alongX
            ? { x0: hx0 - 0.4, z0: mz - w, x1: hx1 + 0.4, z1: mz + w, y0: 0, h: h + 2.6, color: roof, style: S_ROOF, seed: 0.6 }
            : { x0: mx - w, z0: hz0 - 0.4, x1: mx + w, z1: hz1 + 0.4, y0: 0, h: h + 2.6, color: roof, style: S_ROOF, seed: 0.6 });
        }
      return;
    }

    const shrink = style === S_INDUST ? 0 : rand() * lot * 0.18;
    const bx0 = lx0 + inset + shrink * rand();
    const bz0 = lz0 + inset + shrink * rand();
    const bx1 = lx0 + lot - inset - shrink * rand();
    const bz1 = lz0 + lot - inset - shrink * rand();
    const mx = (bx0 + bx1) / 2;
    const mz = (bz0 + bz1) / 2;
    const color = this.styleColor(style, rand);
    let h: number;

    switch (style) {
      case S_GLASS:
        h = snap((32 + dt * Math.pow(rand(), 1.8) * 200) * st.heightMul);
        break;
      case S_DECO:
        h = snap((30 + dt * rand() * 80) * st.heightMul);
        break;
      case S_RESID:
        h = snap((10 + rand() * 24 + dt * rand() * 40) * st.heightMul);
        break;
      case S_INDUST:
        h = snap(6 + rand() * 7);
        break;
      default:
        h = snap((14 + rand() * 26 + dt * Math.pow(rand(), 2) * 120) * st.heightMul);
    }
    push({ x0: bx0, z0: bz0, x1: bx1, z1: bz1, y0: 0, h, color, style, seed });

    const w = bx1 - bx0;
    const d = bz1 - bz0;
    if (style === S_DECO) {
      // Rascacielos escalonado: dos o tres cuerpos más estrechos y una aguja
      let hh = h;
      let k = 0.18;
      const tiers = 2 + Math.floor(rand() * 2);
      for (let tIdx = 0; tIdx < tiers; tIdx++) {
        hh = snap(hh * (1.25 + rand() * 0.2));
        push({ x0: bx0 + w * k, z0: bz0 + d * k, x1: bx1 - w * k, z1: bz1 - d * k, y0: 0, h: hh, color, style: S_DECO, seed });
        k += 0.11;
      }
      const sh = hh + 18 + rand() * 25;
      push({ x0: mx - 0.9, z0: mz - 0.9, x1: mx + 0.9, z1: mz + 0.9, y0: 0, h: sh, color: 0xd8d8d8, style: S_DETAIL, seed });
      out.lights.push({ x: mx, y: sh + 0.6, z: mz });
      return;
    }
    if (style === S_GLASS) {
      if (h > 60 && rand() < 0.5) {
        // Segundo volumen escalonado
        const k = 0.15 + rand() * 0.1;
        const h2 = snap(h * (1.15 + rand() * 0.3));
        push({ x0: bx0 + w * k, z0: bz0 + d * k, x1: bx1 - w * k, z1: bz1 - d * k, y0: 0, h: h2, color, style: S_GLASS, seed });
        h = h2;
      }
      if (h > 110 && rand() < 0.55) {
        const ah = h + 14 + rand() * 22;
        push({ x0: mx - 0.7, z0: mz - 0.7, x1: mx + 0.7, z1: mz + 0.7, y0: 0, h: ah, color: 0xcccccc, style: S_DETAIL, seed });
        out.lights.push({ x: mx, y: ah + 0.6, z: mz });
      } else if (h > 90) {
        out.lights.push({ x: bx0 + 1, y: h + 0.6, z: bz0 + 1 }, { x: bx1 - 1, y: h + 0.6, z: bz1 - 1 });
      }
      return;
    }
    if (style === S_OFFICE || style === S_RESID) {
      // Equipos en la azotea: aire acondicionado, depósitos de agua, casetas
      const n = 1 + Math.floor(rand() * 3);
      for (let k = 0; k < n; k++) {
        const ux = bx0 + 3 + rand() * Math.max(1, w - 6);
        const uz = bz0 + 3 + rand() * Math.max(1, d - 6);
        const s = 1.2 + rand() * 2.2;
        push({ x0: ux - s, z0: uz - s, x1: ux + s, z1: uz + s, y0: 0, h: h + 1.5 + rand() * 2.5, color: rand() < 0.5 ? 0x9aa0a8 : 0x6f7680, style: S_DETAIL, seed: rand() });
      }
      if (style === S_OFFICE && h > 60 && rand() < 0.5) {
        const k = 0.2;
        const h2 = snap(h * (1.1 + rand() * 0.25));
        push({ x0: bx0 + w * k, z0: bz0 + d * k, x1: bx1 - w * k, z1: bz1 - d * k, y0: 0, h: h2, color, style: S_OFFICE, seed });
        if (h2 > 90) out.lights.push({ x: mx, y: h2 + 0.6, z: mz });
      }
    }
  }

  /** Color según el estilo (más oscuro y frío de noche) */
  private styleColor(style: number, rand: () => number): number {
    const pal = STYLE_PALETTES[style] ?? this.stage.palette.buildings;
    const list = style === S_OFFICE ? this.stage.palette.buildings : pal;
    let c = hexToInt(list[Math.floor(rand() * list.length)]);
    if (this.stage.night && style !== S_OFFICE) c = mixInt(c, 0x1a2040, 0.5);
    return c;
  }

  private roofColor(rand: () => number): number {
    const list = ['#b04a3a', '#8a3a2e', '#6a6a72', '#4a5a6a', '#9a5a3a', '#3e4a3a'];
    let c = hexToInt(list[Math.floor(rand() * list.length)]);
    if (this.stage.night) c = mixInt(c, 0x1a2040, 0.5);
    return c;
  }

  private tree(x: number, z: number, rand: () => number): Box {
    const s = 2.5 + rand() * 3;
    return {
      x0: x - s / 2,
      z0: z - s / 2,
      x1: x + s / 2,
      z1: z + s / 2,
      y0: 0.5 + rand(),
      h: s * (1 + rand() * 0.6),
      color: this.treeColors[Math.floor(rand() * this.treeColors.length)],
    };
  }

  /** En la ciudad las calles están siempre libres (atajo rápido) */
  private get roadsFree() {
    return !this.stage.biome || this.stage.biome === 'city';
  }

  /** Altura del obstáculo más alto en (x, z). 0 = suelo/agua. (Ignora arcos y losas con hueco) */
  heightAt(x: number, z: number): number {
    const bx = Math.floor(x / PERIOD);
    const bz = Math.floor(z / PERIOD);
    const lx = x - bx * PERIOD;
    const lz = z - bz * PERIOD;
    if (this.roadsFree && (lx < ROAD || lz < ROAD)) return 0;
    const b = this.block(bx, bz);
    let h = this.real ? this.real.ground(x, z) : 0;
    for (const box of b.buildings) {
      if (box.arch) continue;
      const top = box.y0 + box.h;
      if (x >= box.x0 && x <= box.x1 && z >= box.z0 && z <= box.z1 && top > h) h = top;
    }
    return h;
  }

  /** Caja (edificio) más alta que contiene el punto (x, z) */
  boxAt(x: number, z: number): Box | null {
    const bx = Math.floor(x / PERIOD);
    const bz = Math.floor(z / PERIOD);
    const lx = x - bx * PERIOD;
    const lz = z - bz * PERIOD;
    if (this.roadsFree && (lx < ROAD || lz < ROAD)) return null;
    let best: Box | null = null;
    for (const box of this.block(bx, bz).buildings) {
      if (box.arch) continue;
      if (x >= box.x0 && x <= box.x1 && z >= box.z0 && z <= box.z1 && (!best || box.y0 + box.h > best.y0 + best.h)) best = box;
    }
    return best;
  }

  /** Caja sólida que ocupa el punto (x, y, z), incluidos arcos y copas de árbol (para choques) */
  solidAt(x: number, y: number, z: number): Box | null {
    const bx = Math.floor(x / PERIOD);
    const bz = Math.floor(z / PERIOD);
    const lx = x - bx * PERIOD;
    const lz = z - bz * PERIOD;
    if (this.roadsFree && (lx < ROAD || lz < ROAD)) return null;
    for (const box of this.block(bx, bz).buildings) {
      if (x >= box.x0 && x <= box.x1 && z >= box.z0 && z <= box.z1 && y < box.y0 + box.h + 0.5 && y > box.y0 - 0.5) return box;
    }
    // Relieve de los mapas reales: caja ficticia sin anchura (la normal del choque sale de la posición anterior)
    if (this.real) {
      const g = this.real.ground(x, z);
      if (y < g + 0.8) return { x0: x, z0: z, x1: x, z1: z, y0: 0, h: g, color: 0, terrain: true };
    }
    return null;
  }

  /** Altura máxima aproximada en un radio (por manzanas) */
  maxHeightNear(x: number, z: number, radius: number): number {
    const b0x = Math.floor((x - radius) / PERIOD), b1x = Math.floor((x + radius) / PERIOD);
    const b0z = Math.floor((z - radius) / PERIOD), b1z = Math.floor((z + radius) / PERIOD);
    let h = 0;
    for (let i = b0x; i <= b1x; i++) for (let j = b0z; j <= b1z; j++) h = Math.max(h, this.block(i, j).maxH);
    return h;
  }

  /** Anillo (o ninguno) asociado a un chunk */
  ringsForChunk(cx: number, cz: number): RingSpawn[] {
    const seed = this.stage.seed + 555;
    const out: RingSpawn[] = [];
    if (hash2(cx, cz, seed) < 0.34) {
      const x = (cx + 0.15 + hash3(cx, cz, 1, seed) * 0.7) * CHUNK;
      const z = (cz + 0.15 + hash3(cx, cz, 2, seed) * 0.7) * CHUNK;
      const base = 90 + hash3(cx, cz, 3, seed) * 520;
      const y = Math.max(base, this.maxHeightNear(x, z, 40) + 60);
      const yaw = hash3(cx, cz, 4, seed) * Math.PI * 2;
      const k = hash3(cx, cz, 5, seed);
      const kind: RingKind = k < 0.52 ? 'normal' : k < 0.63 ? 'ammo' : k < 0.74 ? 'repair' : k < 0.83 ? 'missile' : k < 0.93 ? 'turbo' : 'gold';
      out.push({ id: `${cx}_${cz}`, kind, x, y, z, yaw });
    }
    // Cañones: pasos sobre el río, entre las dos paredes, orientados según el cauce
    if (this.stage.biome === 'canyon') {
      const ns = this.stage.seed + 11;
      const nAt = (x: number, z: number) => fbm(x / 1500, z / 1500, ns, 3);
      for (let t = 0; t < 10; t++) {
        const x = (cx + 0.1 + hash3(cx, cz, 40 + t, seed) * 0.8) * CHUNK;
        const z = (cz + 0.1 + hash3(cx, cz, 60 + t, seed) * 0.8) * CHUNK;
        if (!this.isWater(x, z) || !canyonFloor(this, x, z)) continue;
        const e = 8;
        const gx = nAt(x + e, z) - nAt(x - e, z);
        const gz = nAt(x, z + e) - nAt(x, z - e);
        const gl = Math.hypot(gx, gz) || 1;
        const sx = gx / gl;
        const sz = gz / gl;
        const wallA = canyonH(this, x + sx * 95, z + sz * 95);
        const wallB = canyonH(this, x - sx * 95, z - sz * 95);
        if (Math.min(wallA, wallB) < 48) continue;
        out.push({ id: `k${cx}_${cz}`, kind: 'canyon', x, y: 26, z, yaw: Math.atan2(-sz, sx) });
        break;
      }
    }
    // Aros marinos gigantes, medio sumergidos en aguas abiertas
    if (hash2(cx, cz, seed + 9) < 0.5) {
      for (let t = 0; t < 4; t++) {
        const x = (cx + 0.2 + hash3(cx, cz, 10 + t, seed) * 0.6) * CHUNK;
        const z = (cz + 0.2 + hash3(cx, cz, 20 + t, seed) * 0.6) * CHUNK;
        if (this.waterValue(x, z) < this.stage.waterLevel - 0.05 && this.maxHeightNear(x, z, 90) === 0) {
          out.push({ id: `s${cx}_${cz}`, kind: 'sea', x, y: 8, z, yaw: hash3(cx, cz, 30, seed) * Math.PI * 2 });
          break;
        }
      }
    }
    return out;
  }

  /** Mapas reales: las nubes altas van por encima del relieve de la zona */
  private realCloudBase(x: number, z: number) {
    const m = this.real!;
    let g = 0;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) g = Math.max(g, m.ground(x + i * 300, z + j * 300));
    return g;
  }

  /** Cubos de nubes de un chunk */
  cloudsForChunk(cx: number, cz: number): Box[] {
    const seed = this.stage.seed + 777;
    const out: Box[] = [];
    if (hash2(cx, cz, seed) > 0.4) return out;
    const rand = mulberry32(Math.floor(hash2(cx, cz, seed + 1) * 4294967296));
    const color = hexToInt(this.stage.palette.cloud);
    const clusters = 1 + Math.floor(rand() * 2);
    for (let c = 0; c < clusters; c++) {
      const ccx = (cx + rand()) * CHUNK;
      const ccz = (cz + rand()) * CHUNK;
      const ccy = 700 + rand() * 700 + (this.real ? this.realCloudBase(ccx, ccz) : 0);
      const count = 8 + Math.floor(rand() * 18);
      const spread = 50 + rand() * 70;
      for (let i = 0; i < count; i++) {
        const s = 18 + rand() * 30;
        const x = ccx + (rand() - 0.5) * spread * 2;
        const z = ccz + (rand() - 0.5) * spread * 2;
        const y = ccy + (rand() - 0.3) * s * 0.8;
        out.push({ x0: x - s, z0: z - s * 0.8, x1: x + s, z1: z + s * 0.8, y0: y, h: s * 0.9, color });
      }
    }
    return out;
  }

  /**
   * Nubes esponjosas (modo Arcade HD): cúmulos de esferas, una capa alta y otra baja
   * entre la que se vuela. Cada caja es la caja que envuelve una esfera.
   */
  puffyCloudsForChunk(cx: number, cz: number): Box[] {
    const seed = this.stage.seed + 913;
    const out: Box[] = [];
    const color = hexToInt(this.stage.palette.cloud);
    const rand = mulberry32(Math.floor(hash2(cx, cz, seed + 1) * 4294967296));
    const cumulus = (ccx: number, ccy: number, ccz: number, R: number) => {
      const ball = (x: number, y: number, z: number, r: number, flat = 1) =>
        out.push({ x0: x - r, z0: z - r, x1: x + r, z1: z + r, y0: y - r * flat, h: 2 * r * flat, color });
      const base = 5 + Math.floor(rand() * 4);
      for (let i = 0; i < base; i++) {
        const a = (i / base) * Math.PI * 2 + rand() * 0.6;
        const d = R * (0.45 + rand() * 0.55);
        ball(ccx + Math.cos(a) * d * 1.3, ccy, ccz + Math.sin(a) * d, R * (0.5 + rand() * 0.3), 0.75);
      }
      const mid = 3 + Math.floor(rand() * 3);
      for (let i = 0; i < mid; i++) {
        const a = rand() * Math.PI * 2;
        const d = R * rand() * 0.5;
        ball(ccx + Math.cos(a) * d, ccy + R * (0.45 + rand() * 0.2), ccz + Math.sin(a) * d, R * (0.55 + rand() * 0.2));
      }
      ball(ccx + (rand() - 0.5) * R * 0.3, ccy + R * (0.95 + rand() * 0.25), ccz + (rand() - 0.5) * R * 0.3, R * (0.45 + rand() * 0.15));
    };
    // Capa alta (como las nubes normales, pero redondas)
    if (hash2(cx, cz, this.stage.seed + 777) <= 0.45) {
      const n = 1 + Math.floor(rand() * 2);
      for (let c = 0; c < n; c++) {
        const x = (cx + rand()) * CHUNK, z = (cz + rand()) * CHUNK;
        cumulus(x, 650 + rand() * 650 + (this.real ? this.realCloudBase(x, z) : 0), z, 55 + rand() * 60);
      }
    }
    // Capa baja: cúmulos sueltos a la altura de vuelo (en las montañas reales, menos)
    if (hash2(cx, cz, seed + 5) <= (this.stage.real === 'everest' ? 0.1 : 0.3)) {
      const x = (cx + 0.15 + rand() * 0.7) * CHUNK;
      const z = (cz + 0.15 + rand() * 0.7) * CHUNK;
      let top = 0;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) top = Math.max(top, this.heightAt(x + i * 70, z + j * 70));
      cumulus(x, Math.max(top + 90, 170 + rand() * 260), z, 26 + rand() * 30);
    }
    return out;
  }
}

const STYLE_PALETTES: Record<number, string[]> = {
  [S_GLASS]: ['#5d8fb8', '#4a7fa8', '#6fa9c9', '#3d6f8f', '#7fb3c8', '#4f9a9a', '#8aa6c0', '#5a7a9a'],
  [S_RESID]: ['#c86b4f', '#d9a066', '#e8d8b8', '#b5654a', '#f2e2c4', '#c9b28a', '#9c5a45', '#e0c090', '#a8b8a0'],
  [S_INDUST]: ['#9aa0a6', '#7d858c', '#b0b4b8', '#8a8070', '#a09888'],
  [S_DECO]: ['#d8cfb8', '#c8b890', '#e6e0d0', '#b8a888', '#c0b8b0'],
  [S_HOUSE]: ['#f0e6d2', '#e8d0b0', '#f5f0e6', '#dcc8a8', '#e8e0f0', '#d8e8e0'],
  [S_DETAIL]: ['#8a9098', '#6f7680', '#a0a6ae'],
};

function mixInt(a: number, b: number, k: number) {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  return (Math.round(ar + (br - ar) * k) << 16) | (Math.round(ag + (bg - ag) * k) << 8) | Math.round(ab + (bb - ab) * k);
}

export function hexToInt(hex: string): number {
  return parseInt(hex.replace('#', ''), 16);
}

function clamp01(v: number) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
