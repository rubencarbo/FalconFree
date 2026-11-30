export type StageId = 'metropolis' | 'archipelago' | 'dusk' | 'jungle' | 'warzone' | 'canyon' | 'glacier' | 'cyber' | 'barcelona' | 'madrid' | 'nuevayork' | 'everest' | 'europa';

/** Tipo de mundo: ciudad o escenarios naturales / en ruinas */
export type Biome = 'city' | 'jungle' | 'war' | 'canyon' | 'ice' | 'cyber' | 'real';

type WeatherOption = ['clear' | 'rain' | 'fog' | 'storm' | 'snow', number];

/** Ciudad del mundo abierto (salida, destino o lugar destacado) */
export interface WorldCity {
  name: string;
  lat: number;
  lon: number;
  /** continente para agrupar en el planificador */
  area?: 'Europa' | 'América';
}

/** Ciudades famosas para planificar vuelos en el mundo abierto */
export const WORLD_CITIES: WorldCity[] = [
  { name: 'Barcelona', lat: 41.3874, lon: 2.1686, area: 'Europa' },
  { name: 'Madrid', lat: 40.4168, lon: -3.7038, area: 'Europa' },
  { name: 'París', lat: 48.8584, lon: 2.2945, area: 'Europa' },
  { name: 'Londres', lat: 51.5007, lon: -0.1246, area: 'Europa' },
  { name: 'Roma', lat: 41.8902, lon: 12.4922, area: 'Europa' },
  { name: 'Berlín', lat: 52.5163, lon: 13.3777, area: 'Europa' },
  { name: 'Ámsterdam', lat: 52.3731, lon: 4.8926, area: 'Europa' },
  { name: 'Bruselas', lat: 50.8467, lon: 4.3525, area: 'Europa' },
  { name: 'Lisboa', lat: 38.7071, lon: -9.1355, area: 'Europa' },
  { name: 'Viena', lat: 48.2082, lon: 16.3738, area: 'Europa' },
  { name: 'Praga', lat: 50.0875, lon: 14.4213, area: 'Europa' },
  { name: 'Atenas', lat: 37.9715, lon: 23.7257, area: 'Europa' },
  { name: 'Venecia', lat: 45.434, lon: 12.3388, area: 'Europa' },
  { name: 'Zúrich', lat: 47.3769, lon: 8.5417, area: 'Europa' },
  { name: 'Estocolmo', lat: 59.3251, lon: 18.0711, area: 'Europa' },
  { name: 'Helsinki', lat: 60.1699, lon: 24.9384, area: 'Europa' },
  { name: 'Nueva York', lat: 40.7484, lon: -73.9857, area: 'América' },
  { name: 'San Francisco', lat: 37.8199, lon: -122.4783, area: 'América' },
  { name: 'Los Ángeles', lat: 34.0522, lon: -118.2437, area: 'América' },
  { name: 'Las Vegas', lat: 36.1147, lon: -115.1728, area: 'América' },
  { name: 'Chicago', lat: 41.8781, lon: -87.6298, area: 'América' },
  { name: 'Toronto', lat: 43.6426, lon: -79.3871, area: 'América' },
  { name: 'Miami', lat: 25.7617, lon: -80.1918, area: 'América' },
  { name: 'Ciudad de México', lat: 19.4326, lon: -99.1332, area: 'América' },
  { name: 'Río de Janeiro', lat: -22.9711, lon: -43.1822, area: 'América' },
  { name: 'Buenos Aires', lat: -34.6037, lon: -58.3816, area: 'América' },
];

export interface Stage {
  id: StageId;
  name: string;
  description: string;
  seed: number;
  /** Umbral de agua (0..1): más alto = más agua */
  waterLevel: number;
  /** Escala del ruido de agua en metros */
  waterScale: number;
  /** Probabilidad de que una manzana sea parque */
  parkChance: number;
  /** Multiplicador de alturas de edificios */
  heightMul: number;
  night: boolean;
  biome?: Biome;
  /** Climas posibles y su probabilidad (si no, los de siempre) */
  weather?: WeatherOption[];
  /** Aurora boreal permanente */
  aurora?: boolean;
  /** Etiqueta corta para tarjetas */
  tag?: string;
  /** Mundo real: id del mapa (public/real/<id>.dat) */
  real?: string;
  /** Mundo abierto: punto de salida, destino y origen de coordenadas (los datos se cargan mientras se vuela) */
  open?: { from: WorldCity; to: WorldCity | null };
  /** Mundo real: lugares destacados (posición en el mundo del juego, se rellenan al cargar) */
  sights?: { name: string; lat: number; lon: number }[];
  sky: { top: string; horizon: string; fog: string };
  fogDensity: number;
  sun: { color: string; intensity: number; dir: [number, number, number] };
  hemi: { sky: string; ground: string; intensity: number };
  palette: {
    buildings: string[];
    water: [string, string, string];
    grass: [string, string];
    road: string;
    sidewalk: string;
    sand: string;
    lot: string;
    window: string;
    tree: [string, string];
    cloud: string;
  };
}

export const STAGES: Stage[] = [
  {
    id: 'metropolis',
    name: 'Metrópolis',
    description: 'Una enorme ciudad junto a la bahía. Rascacielos en el centro.',
    seed: 1337,
    waterLevel: 0.36,
    waterScale: 1400,
    parkChance: 0.14,
    heightMul: 1,
    night: false,
    sky: { top: '#3d82d6', horizon: '#bcd9f2', fog: '#c4dcef' },
    fogDensity: 0.00032,
    sun: { color: '#fff4e0', intensity: 2.2, dir: [0.5, 0.8, 0.3] },
    hemi: { sky: '#cfe6ff', ground: '#6b7a5a', intensity: 1.3 },
    palette: {
      buildings: ['#d8d2c4', '#bfc5cc', '#9aa6b2', '#c86b4f', '#a85240', '#e2dccd', '#7f8fa3', '#5f86b8', '#88b6d8', '#cfb994', '#efefef', '#6e7a86'],
      water: ['#1f5fb8', '#2f78d0', '#4f98e2'],
      grass: ['#4fa83a', '#3e9330'],
      road: '#2b2d31',
      sidewalk: '#d9cfb5',
      sand: '#e3d29a',
      lot: '#b9b3a3',
      window: '#2c4f73',
      tree: ['#2f8a2a', '#3fa236'],
      cloud: '#ffffff',
    },
  },
  {
    id: 'archipelago',
    name: 'Archipiélago',
    description: 'Islas urbanas unidas por puentes sobre aguas turquesa.',
    seed: 4242,
    waterLevel: 0.52,
    waterScale: 1000,
    parkChance: 0.22,
    heightMul: 0.7,
    night: false,
    sky: { top: '#2a9ae0', horizon: '#c9eefc', fog: '#cdeefa' },
    fogDensity: 0.00028,
    sun: { color: '#fffbe8', intensity: 2.4, dir: [-0.4, 0.85, 0.35] },
    hemi: { sky: '#d6f3ff', ground: '#6d8a5c', intensity: 1.35 },
    palette: {
      buildings: ['#f4efe2', '#f2d6b3', '#e8a87c', '#f7f7f2', '#9fd3c7', '#ffd6a5', '#d5e4ea', '#c1a37f', '#e07a5f', '#81b29a'],
      water: ['#0f6e9e', '#1b9ac2', '#4cc6d6'],
      grass: ['#5cb840', '#49a535'],
      road: '#34363a',
      sidewalk: '#e8dfc8',
      sand: '#f0dfa4',
      lot: '#cdc5b0',
      window: '#2f6377',
      tree: ['#2f9a3a', '#47b54a'],
      cloud: '#ffffff',
    },
  },
  {
    id: 'dusk',
    name: 'Ciudad nocturna',
    description: 'Atardecer violeta y miles de ventanas encendidas.',
    seed: 9001,
    waterLevel: 0.33,
    waterScale: 1600,
    parkChance: 0.1,
    heightMul: 1.25,
    night: true,
    sky: { top: '#141a3c', horizon: '#c0607a', fog: '#4a3556' },
    fogDensity: 0.0004,
    sun: { color: '#ff9a6a', intensity: 0.9, dir: [0.8, 0.25, -0.4] },
    hemi: { sky: '#6c5aa0', ground: '#201828', intensity: 0.9 },
    palette: {
      buildings: ['#4a5272', '#3a4058', '#5c6080', '#6a5470', '#34506a', '#565878', '#4a3e58', '#607088', '#3e5a5e', '#6a5a50'],
      water: ['#121a3a', '#1b2752', '#2a3a6e'],
      grass: ['#24402a', '#1d3522'],
      road: '#17181c',
      sidewalk: '#4a4650',
      sand: '#6e5e5a',
      lot: '#3a3842',
      window: '#ffcf7a',
      tree: ['#1a3a22', '#244a2c'],
      cloud: '#b89ab8',
    },
  },
  {
    id: 'jungle',
    name: 'Selva amazónica',
    tag: 'Nuevo',
    description: 'Ríos que serpentean bajo árboles gigantes, tepuyes con cascadas, templos y aldeas en los claros.',
    seed: 7311,
    biome: 'jungle',
    waterLevel: 0.36,
    waterScale: 1400,
    parkChance: 0,
    heightMul: 1,
    night: false,
    weather: [['clear', 0.45], ['rain', 0.3], ['fog', 0.15], ['storm', 0.1]],
    sky: { top: '#4a90d0', horizon: '#d6ecd8', fog: '#c6dcc4' },
    fogDensity: 0.00042,
    sun: { color: '#fff2d0', intensity: 2.3, dir: [0.35, 0.85, 0.4] },
    hemi: { sky: '#d6f0d8', ground: '#3a5a2a', intensity: 1.35 },
    palette: {
      buildings: ['#7a6a58'],
      water: ['#3a5a3a', '#4a6e48', '#6a8a58'],
      grass: ['#2e5e24', '#28531f'],
      road: '#6a5038',
      sidewalk: '#8a6a48',
      sand: '#9a7a50',
      lot: '#2a5222',
      window: '#2c4f73',
      tree: ['#2f7a2a', '#3a8a30'],
      cloud: '#ffffff',
    },
  },
  {
    id: 'warzone',
    name: 'Zona de guerra',
    tag: 'Nuevo',
    description: 'Ciudad en ruinas: rascacielos partidos, losas caídas para pasar por debajo, humo y cráteres.',
    seed: 1944,
    biome: 'war',
    waterLevel: 0.3,
    waterScale: 1700,
    parkChance: 0.08,
    heightMul: 0.85,
    night: false,
    weather: [['clear', 0.55], ['fog', 0.25], ['storm', 0.2]],
    sky: { top: '#5c6068', horizon: '#c8a478', fog: '#a08c74' },
    fogDensity: 0.00048,
    sun: { color: '#ffd8a0', intensity: 1.9, dir: [-0.6, 0.55, 0.4] },
    hemi: { sky: '#c8b8a0', ground: '#4a4034', intensity: 1.15 },
    palette: {
      buildings: ['#9a948a', '#8a8478', '#7a746a', '#a09888', '#6e6a62', '#8e8070'],
      water: ['#3a4448', '#46525a', '#5a666a'],
      grass: ['#5a5a3a', '#4e4e32'],
      road: '#3a3834',
      sidewalk: '#7a7268',
      sand: '#9a8a6a',
      lot: '#6a6052',
      window: '#1a1a1c',
      tree: ['#3a3a26', '#46442c'],
      cloud: '#8a8278',
    },
  },
  {
    id: 'canyon',
    name: 'Cañones del desierto',
    tag: 'Nuevo',
    description: 'Mesetas rojas, gargantas estrechas con un río al fondo, arcos de roca y oasis.',
    seed: 6060,
    biome: 'canyon',
    waterLevel: 0.31,
    waterScale: 1400,
    parkChance: 0,
    heightMul: 1,
    night: false,
    weather: [['clear', 0.75], ['fog', 0.15], ['storm', 0.1]],
    sky: { top: '#2f7fd8', horizon: '#f4d8b0', fog: '#ecd2ac' },
    fogDensity: 0.00026,
    sun: { color: '#fff0d0', intensity: 2.6, dir: [0.55, 0.7, -0.35] },
    hemi: { sky: '#ffe8c8', ground: '#a0603a', intensity: 1.3 },
    palette: {
      buildings: ['#b8643c'],
      water: ['#2a6a7a', '#3a8a90', '#5aaaa0'],
      grass: ['#c89a62', '#bf8f58'],
      road: '#6a4a30',
      sidewalk: '#c09060',
      sand: '#e0b47a',
      lot: '#d6a46a',
      window: '#2c4f73',
      tree: ['#4a8a3a', '#3a9a3a'],
      cloud: '#ffffff',
    },
  },
  {
    id: 'glacier',
    name: 'Glaciar polar',
    tag: 'Nuevo',
    description: 'Crepúsculo polar con auroras: icebergs, arcos de hielo, montañas nevadas y una base científica.',
    seed: 9090,
    biome: 'ice',
    waterLevel: 0.47,
    waterScale: 1800,
    parkChance: 0,
    heightMul: 1,
    night: true,
    aurora: true,
    weather: [['clear', 0.55], ['snow', 0.35], ['fog', 0.1]],
    sky: { top: '#0c1a3a', horizon: '#c890b0', fog: '#5a6a8e' },
    fogDensity: 0.00032,
    sun: { color: '#ffc8a8', intensity: 1.7, dir: [0.8, 0.22, -0.3] },
    hemi: { sky: '#b0c8f0', ground: '#5a6a8a', intensity: 1.5 },
    palette: {
      buildings: ['#e8f4ff'],
      water: ['#0a1a34', '#123060', '#2a5a8a'],
      grass: ['#e8f0fa', '#dce8f6'],
      road: '#606a7a',
      sidewalk: '#c8d4e4',
      sand: '#b8c8dc',
      lot: '#dfe9f6',
      window: '#2c4f73',
      tree: ['#2a4a3a', '#34503e'],
      cloud: '#c8d0e8',
    },
  },
  {
    id: 'cyber',
    name: 'Ciudad cyberpunk',
    tag: 'Nuevo',
    description: 'Noche eterna y lluvia: megatorres con neón, hologramas gigantes, pasarelas aéreas y tráfico de coches voladores.',
    seed: 2077,
    biome: 'cyber',
    waterLevel: 0.3,
    waterScale: 1800,
    parkChance: 0.04,
    heightMul: 1.7,
    night: true,
    weather: [['rain', 0.45], ['clear', 0.25], ['fog', 0.15], ['storm', 0.15]],
    sky: { top: '#0a0620', horizon: '#5a1e6a', fog: '#2a1640' },
    fogDensity: 0.00046,
    sun: { color: '#b070ff', intensity: 0.7, dir: [-0.5, 0.35, 0.6] },
    hemi: { sky: '#5a3a9a', ground: '#140a20', intensity: 0.95 },
    palette: {
      buildings: ['#1c1e2c', '#222536', '#181a26', '#2a2440', '#1a2230', '#26202e'],
      water: ['#08101e', '#0e1a30', '#1a2a4a'],
      grass: ['#14261c', '#102018'],
      road: '#101016',
      sidewalk: '#2a2632',
      sand: '#3a3440',
      lot: '#1c1a24',
      window: '#ffcf7a',
      tree: ['#163a2a', '#1a4a34'],
      cloud: '#6a4a8a',
    },
  },
  {
    id: 'barcelona',
    name: 'Barcelona',
    tag: 'Mundo real',
    description: 'Barcelona real en vóxeles: el Eixample, la Sagrada Família, Montjuïc, el puerto y las playas. Datos de OpenStreetMap.',
    seed: 1882,
    biome: 'real',
    real: 'barcelona',
    waterLevel: 0.5,
    waterScale: 1400,
    parkChance: 0,
    heightMul: 1,
    night: false,
    sky: { top: '#3d82d6', horizon: '#bcd9f2', fog: '#c4dcef' },
    fogDensity: 0.0003,
    sun: { color: '#fff4e0', intensity: 2.2, dir: [0.5, 0.8, 0.3] },
    hemi: { sky: '#cfe6ff', ground: '#6b7a5a', intensity: 1.3 },
    palette: {
      buildings: ['#e8d8b8', '#d9c29a', '#f0e6d0', '#c8a878', '#e0c8a0', '#d8b890', '#efe4cc', '#bfa47e'],
      water: ['#1f5fb8', '#2f78d0', '#4f98e2'],
      grass: ['#5aa840', '#4a9434'],
      road: '#3a3c42',
      sidewalk: '#cfc6b0',
      sand: '#e6d49c',
      lot: '#c9c0aa',
      window: '#2c4f73',
      tree: ['#3a7a2a', '#2e6a24'],
      cloud: '#ffffff',
    },
    sights: [{ name: 'Sagrada Família', lat: 41.4036, lon: 2.1744 }, { name: 'Montjuïc', lat: 41.3634, lon: 2.1586 }, { name: 'Tibidabo', lat: 41.4218, lon: 2.1188 }, { name: 'Torre Glòries', lat: 41.4034, lon: 2.1896 }, { name: 'Camp Nou', lat: 41.3809, lon: 2.1228 }, { name: 'Port Vell', lat: 41.3755, lon: 2.1810 }],
  },
  {
    id: 'madrid',
    name: 'Madrid',
    tag: 'Mundo real',
    description: 'Madrid real en vóxeles: Gran Vía, el Palacio Real, el Retiro, el Bernabéu y las Cuatro Torres. Datos de OpenStreetMap.',
    seed: 1561,
    biome: 'real',
    real: 'madrid',
    waterLevel: 0.5,
    waterScale: 1400,
    parkChance: 0,
    heightMul: 1,
    night: false,
    sky: { top: '#3d82d6', horizon: '#bcd9f2', fog: '#c4dcef' },
    fogDensity: 0.0003,
    sun: { color: '#fff4e0', intensity: 2.2, dir: [0.5, 0.8, 0.3] },
    hemi: { sky: '#cfe6ff', ground: '#6b7a5a', intensity: 1.3 },
    palette: {
      buildings: ['#e8dcc4', '#d8c4a4', '#c87a5a', '#e6e0d2', '#b8664a', '#f0ead8', '#cfb894', '#a85a40'],
      water: ['#1f5fb8', '#2f78d0', '#4f98e2'],
      grass: ['#5aa840', '#4a9434'],
      road: '#3a3c42',
      sidewalk: '#cfc6b0',
      sand: '#e6d49c',
      lot: '#c9c0aa',
      window: '#2c4f73',
      tree: ['#3a7a2a', '#2e6a24'],
      cloud: '#ffffff',
    },
    sights: [{ name: 'Puerta del Sol', lat: 40.4169, lon: -3.7035 }, { name: 'Palacio Real', lat: 40.4180, lon: -3.7143 }, { name: 'Retiro', lat: 40.4153, lon: -3.6845 }, { name: 'Bernabéu', lat: 40.4531, lon: -3.6883 }, { name: 'Cuatro Torres', lat: 40.4776, lon: -3.6880 }, { name: 'Plaza de España', lat: 40.4234, lon: -3.7122 }],
  },
  {
    id: 'nuevayork',
    name: 'Nueva York',
    tag: 'Mundo real',
    description: 'Manhattan real en vóxeles: rascacielos de Midtown, Central Park, el Empire State, el One World Trade Center y los puentes. Datos de OpenStreetMap.',
    seed: 1624,
    biome: 'real',
    real: 'nuevayork',
    waterLevel: 0.5,
    waterScale: 1400,
    parkChance: 0,
    heightMul: 1,
    night: false,
    sky: { top: '#3d82d6', horizon: '#bcd9f2', fog: '#c4dcef' },
    fogDensity: 0.0003,
    sun: { color: '#fff4e0', intensity: 2.2, dir: [0.5, 0.8, 0.3] },
    hemi: { sky: '#cfe6ff', ground: '#6b7a5a', intensity: 1.3 },
    palette: {
      buildings: ['#b8a088', '#9a8a7a', '#c8beb0', '#8a6a5a', '#a87a5a', '#d8d0c4', '#7a8a9a', '#6a7a8a'],
      water: ['#1f5fb8', '#2f78d0', '#4f98e2'],
      grass: ['#5aa840', '#4a9434'],
      road: '#3a3c42',
      sidewalk: '#cfc6b0',
      sand: '#e6d49c',
      lot: '#c9c0aa',
      window: '#2c4f73',
      tree: ['#3a7a2a', '#2e6a24'],
      cloud: '#ffffff',
    },
    sights: [{ name: 'Empire State', lat: 40.7484, lon: -73.9857 }, { name: 'One World Trade Center', lat: 40.7127, lon: -74.0134 }, { name: 'Central Park', lat: 40.7740, lon: -73.9710 }, { name: 'Times Square', lat: 40.7580, lon: -73.9855 }, { name: 'Puente de Brooklyn', lat: 40.7061, lon: -73.9969 }, { name: 'Chrysler', lat: 40.7516, lon: -73.9755 }],
  },
  {
    id: 'everest',
    name: 'Everest',
    tag: 'Mundo real',
    description: 'El techo del mundo con su relieve real: el Everest, el Lhotse, el Nuptse y el glaciar del Khumbu (a escala 40 %).',
    seed: 8848,
    biome: 'real',
    real: 'everest',
    waterLevel: 0.5,
    waterScale: 1400,
    parkChance: 0,
    heightMul: 1,
    night: false,
    weather: [['clear', 0.6], ['snow', 0.25], ['fog', 0.15]],
    sky: { top: '#2a5fb0', horizon: '#c8dcf0', fog: '#d4e2f0' },
    fogDensity: 0.00022,
    sun: { color: '#fff8ec', intensity: 2.4, dir: [0.4, 0.75, 0.5] },
    hemi: { sky: '#d8e8ff', ground: '#6a6a72', intensity: 1.35 },
    palette: {
      buildings: ['#c84a3a', '#3a6ac8', '#e8c040'],
      water: ['#3a7aa8', '#4a8ab8', '#6aa8c8'],
      grass: ['#7a8a4a', '#6a7a42'],
      road: '#8a7a6a',
      sidewalk: '#9a8a78',
      sand: '#a89a88',
      lot: '#8a8580',
      window: '#2c4f73',
      tree: ['#4a6a30', '#3e5a2a'],
      cloud: '#ffffff',
    },
    sights: [{ name: 'Everest', lat: 27.9881, lon: 86.9250 }, { name: 'Lhotse', lat: 27.9617, lon: 86.9333 }, { name: 'Nuptse', lat: 27.9670, lon: 86.8860 }, { name: 'Campo base', lat: 28.0026, lon: 86.8528 }],
  },
  {
    id: 'europa',
    name: 'Mundo abierto',
    tag: 'Beta',
    description: 'Vuela sobre el mundo real: elige salida y destino (o sal al azar desde una gran ciudad y vuela sin rumbo). El terreno, las ciudades y los edificios se cargan mientras vuelas. Sube alto y pulsa Crucero (K) para viajar rápido.',
    seed: 4242,
    biome: 'real',
    open: { from: { name: 'Barcelona', lat: 41.3874, lon: 2.1686 }, to: null },
    waterLevel: 0.5,
    waterScale: 1400,
    parkChance: 0,
    heightMul: 1,
    night: false,
    weather: [['clear', 1]],
    sky: { top: '#3a7ed4', horizon: '#c4dcf2', fog: '#c8dcee' },
    fogDensity: 0.00024,
    sun: { color: '#fff4e0', intensity: 2.2, dir: [0.5, 0.8, 0.3] },
    hemi: { sky: '#cfe6ff', ground: '#6b7a5a', intensity: 1.3 },
    palette: {
      buildings: ['#e8d8b8', '#d9c29a', '#c8b8a0', '#b88a6a', '#e0d8c8', '#a89888', '#d8c8b0', '#9a9aa4'],
      water: ['#1f5fb8', '#2f78d0', '#4f98e2'],
      grass: ['#5aa840', '#4a9434'],
      road: '#3a3c42',
      sidewalk: '#cfc6b0',
      sand: '#e6d49c',
      lot: '#c9c0aa',
      window: '#2c4f73',
      tree: ['#3a7a2a', '#2e6a24'],
      cloud: '#ffffff',
    },
    sights: WORLD_CITIES,
  },
];

export function getStage(id: string | null | undefined): Stage {
  return STAGES.find((s) => s.id === id) ?? STAGES[0];
}
