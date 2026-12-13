import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-800.css';
import '@fontsource/chakra-petch/latin-600.css';
import '@fontsource/chakra-petch/latin-700.css';
import './style.css';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { XRMode } from './xr';
import { hapticHook } from './haptics';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { STAGES, WORLD_CITIES, getStage, type Stage, type StageId } from './stages';
import { CityGen, type Box } from './world/city';
import { ChunkManager } from './world/chunks';
import { Flight, JetModel, CRUISE_KMH, BOOST_KMH, BRAKE_KMH, KMH, type FlightInput } from './jet';
import { CameraRig, CAMERA_LABELS, CAMERA_MODES } from './cameraRig';
import { Contrails, FarGround, OtherTrails, Rings, Sky, RING_INFO, type RingPickup } from './effects';
import { ICONS, ICON_GLYPH, ICON_NAMES, hexColor, type IconId } from './identity';
import { AVATAR_PRESETS, AvatarCropper, avatarSrc, loadAvatar, saveAvatar } from './avatar';
import { Fx } from './fx';
import { Guns, MAX_AMMO, type Target } from './combat';
import { Drones } from './drones';
import { Race, SKIP_PENALTY, GOLD_BONUS, MEDAL_ICONS, MEDAL_LABELS, medalFor, medalTimes, type Medal, COURSES, buildCourse, courseId, formatTime, formatDelta, loadBest, type CourseDef, type RaceEvent } from './race';
import { Input } from './input';
import { Hud, type HealthBar } from './hud';
import { loadRealMap } from './world/real';
import { StreamWorld } from './world/stream';
import { greatCircle } from './world/geo';
import { CIRCUITS, HoverRace, SHIP_SCALE, type HoverEvent } from './hover';
import { GameAudio } from './audio';
import { firebase, countryName, playerCountry } from './firebase';
import { Room, NetError, type PauseState, formatCode, normalizeCode, MAX_PLAYERS, PLAYER_COLORS, type NetEvent, type PublicRoom, type RoomMeta, type RoomMode, type VoiceChunk } from './net';
import { RemotePlayers, bodyTint } from './remote';
import { loadSettings, saveSettings, store, type Settings } from './settings';
import { applyControlLayout, ControlsEditor } from './controls';
import { GuideArrow, Radar, RouteTrail, TRAIL_HELP, TRAIL_LABELS, TRAIL_STYLES, type RadarItem } from './nav';
import { Weather, WEATHER_LABELS } from './weather';
import { GhostPlayer, GhostRecorder, loadGhost, saveGhost } from './ghost';
import { PowerUps, POWER_INFO, type PowerKind } from './powerups';
import { Missiles, MISSILE_DAMAGE, type MissileOwner } from './missiles';
import { Progress, ACHIEVEMENTS, PLANES, PAINTS, UPGRADES, WELCOME_CREDITS, type PlaneId, type UpgradeId } from './progress';
import { dailyChallenge, dayKey, dayLabel, msToNextDaily, type DailyVariant } from './daily';
import { Bot, makeBotSpecs, TEAM_COLORS, type Team } from './bots';
import { Battle, BATTLE_LABELS, DEFAULT_BATTLE, isPointsMode, type BattleConfig, type BattleKind, type BattleResult } from './battle';
import { ReplayPlayer, ReplayRecorder } from './replay';
import { Pwa, isStandalone } from './pwa';
import { Stunts } from './stunts';
import { Delivery } from './delivery';
import { pickUpgrades, wavePlan, type UpgradeKey, type WaveUpgrade } from './waves';
import { KothZone } from './zone';
import { Season, SEASON_TIERS, XP_PER_TIER, seasonName, tierReward } from './season';
import { hash2 } from './world/noise';
import { Haptic, setHaptics } from './haptics';
import { Boss, PHASE_LABELS } from './boss';
import { CityEvents } from './events';
import { SkyFun, type FloatingRealm } from './skyfun';
import { AuroraSky, LightBirds } from './wonders';
import { Tutorial } from './tutorial';
import { ToonPass, ToonMaterials, enableComposerDepth } from './toon';
import { SkyTraffic } from './traffic';
import { Parachutes } from './parachute';
import { StormZone } from './zone';
import { CloudSave, formatRecovery } from './cloud';
import { QUICK_CHAT, CHAT_ICONS } from './chat';
import {
  MAX_GATES,
  MIN_GATES,
  MIN_GATE_GAP,
  circuitCourse,
  cleanCode,
  decodeGates,
  deleteCircuit,
  encodeGates,
  loadCircuits,
  longCode,
  parseLongCode,
  randomCode,
  upsertCircuit,
  type Circuit,
  type CircuitGate,
} from './circuits';
import type { GhostData } from './ghost';
import type { WeatherKind } from './weather';
import { VoicePlayer, VoiceRecorder, VOICE_MAX_MS, decodeMuLaw } from './voice';
import { PlanePreview, type PreviewMode } from './planePreview';
import { Missions, Hazards, makeMission, advanceMission, rewardFor, MISSION_INFO, type MissionAction, type MissionNet, type MissionReward } from './missions';
import { WAR_FRONTS, WAR_MISSIONS, WarOps, warMission, warStarsKey, type WarMission } from './warops';
/** Tiempo para leer la sesión informativa antes de despegar (ms) */
const WAR_BRIEF_MS = 15000;
import { AutoQuality, QUALITY_LABELS, qualityPreset, type QualityPreset } from './quality';
import type { QualityLevel, QualitySetting, TrailStyleSetting } from './settings';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
/**
 * Pila de ventanas: al abrir una ventana encima de otra, la de debajo se oculta (solo se ve una a la vez)
 * y al cerrarla con su botón vuelve la anterior. El menú principal y la sala no cuentan.
 */
const BASE_SCREENS = new Set(['menu', 'lobby']);
const underOf = new Map<string, string[]>();
const openOverlays = () =>
  [...document.querySelectorAll<HTMLElement>('.overlay:not(.hidden)')].map((o) => o.id).filter((id) => !BASE_SCREENS.has(id));
const show = (id: string, v: boolean) => {
  const el = $(id);
  if (v && el.classList.contains('overlay') && !BASE_SCREENS.has(id) && el.classList.contains('hidden')) {
    const below = openOverlays().filter((o) => o !== id);
    for (const o of below) $(o).classList.add('hidden');
    underOf.set(id, below);
  }
  if (!v && underOf.has(id)) {
    // Cerrada por el juego (no por su botón): vuelve la de debajo salvo que entretanto se abra otra
    // ventana o cambie la pantalla
    const below = underOf.get(id)!;
    underOf.delete(id);
    const gen = overlayGen;
    setTimeout(() => {
      if (gen !== overlayGen || openOverlays().length > 0) return;
      for (const o of below) $(o).classList.remove('hidden');
    }, 0);
  }
  el.classList.toggle('hidden', !v);
};
let overlayGen = 0;
/** Cierra una ventana con su botón: vuelve a la que había debajo */
const closeOverlay = (id: string) => {
  const below = underOf.get(id) ?? [];
  underOf.delete(id);
  show(id, false);
  for (const o of below) $(o).classList.remove('hidden');
  return below.length > 0;
};
/** Olvida la pila (al cambiar de pantalla) */
const resetOverlayStack = () => {
  underOf.clear();
  overlayGen++;
};
const CALL_A = ['Halcón', 'Águila', 'Cóndor', 'Rayo', 'Cometa', 'Trueno', 'Fénix', 'Lince', 'Vórtice', 'Tornado', 'Neón', 'Orión'];
const CALL_B = ['Rojo', 'Azul', 'Veloz', 'Feroz', 'Nova', 'Sur', 'Norte', 'Plata', 'Oro', 'Alfa', 'Delta', 'Omega'];
/** Indicativo aleatorio tipo «Halcón Plata 27» */
const randomCallsign = () => {
  const p = <T,>(l: T[]) => l[Math.floor(Math.random() * l.length)];
  return `${p(CALL_A)} ${p(CALL_B)} ${10 + Math.floor(Math.random() * 90)}`.slice(0, 16);
};
/** En el ranking, los «Piloto» sin nombre se distinguen por su identificador */
const boardName = (name: string, uid: string) => (!name || name === 'Piloto' ? `Piloto ${uid.slice(0, 4).toUpperCase()}` : name);
const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

type Screen = 'menu' | 'playing' | 'crashed' | 'results' | 'lobby';
type Mode = 'free' | 'race' | 'battle' | 'delivery' | 'waves' | 'editor' | 'war' | 'hover';
/** Modos que se eligen en la pantalla «Un jugador» */
type PfMode = 'free' | 'delivery' | 'race' | 'daily' | 'battle' | 'koth' | 'tag' | 'waves' | 'royale' | 'boss' | 'circuits' | 'war' | 'hover' | 'open';

/** Resumen de una línea de cada modo (la explicación completa va en «Cómo se juega») */
const PF_SHORT: Partial<Record<PfMode, string>> = {
  free: 'Vuela a tu aire: aros, drones y premios.',
  delivery: 'Recoge el paquete y entrégalo antes de que acabe el tiempo.',
  hover: 'Carrera antigravedad: 3 vueltas, loops, saltos y 5 rivales.',
  race: 'Pasa por todos los hitos en orden y bate a tu fantasma.',
  daily: 'El circuito del día, igual para todos.',
  battle: 'Combate aéreo contra bots: elige el tipo de batalla.',
  war: 'Elige una misión: cada una tiene su escenario y su objetivo.',
};

/** Texto del botón de salida según el modo */
const PF_GO: Partial<Record<PfMode, string>> = {
  hover: '🏁 ¡A correr!',
  race: '🏁 ¡A correr!',
  daily: '🏁 ¡A correr!',
  battle: '⚔️ ¡Al combate!',
  koth: '⚔️ ¡Al combate!',
  tag: '⚔️ ¡Al combate!',
  royale: '⚔️ ¡Al combate!',
  boss: '⚔️ ¡Al combate!',
  war: '🎖️ ¡Empezar misión!',
};

/** Tipos de batalla con icono para las fichas */
const BATTLE_CHIPS: Record<string, string> = {
  ffa: '🎯 Todos contra todos',
  teams: '🤝 Equipos',
  squad: '🛩️ 8 contra 8',
  coop: '🤖 Tú contra la máquina',
  tag: '🏃 Pilla-pilla',
  royale: '🌀 Supervivencia',
  boss: '👾 Jefe final',
};

const PF_INFO: Record<PfMode, { title: string; desc: string }> = {
  free: { title: 'Vuelo libre', desc: 'Explora la ciudad, atraviesa aros de colores, derriba drones y recoge recompensas. Sin prisa.' },
  delivery: { title: 'Mensajero', desc: 'Atraviesa la esfera verde que flota sobre una azotea para recoger el paquete y llévalo a la esfera naranja, lejos en la ciudad. Todo en el aire, sin aterrizar. Cada entrega suma 40 s; la propina sube si eres rápido.' },
  open: { title: 'Mundo abierto', desc: 'Vuela sobre el mundo real con sus ciudades, montañas y costas. Elige salida y destino, o sal desde una gran ciudad al azar.' },
  hover: { title: 'Rasante GP', desc: 'El Gran Premio antigravedad de AeroStrike: 3 vueltas a toda velocidad por una pista con loops y saltos que atraviesa el escenario, contra 5 rivales. La nave responde al instante y va recta hasta que giras (A/D o joystick); si rozas el muro, resbalas por él sin perder el control. Turbo con Espacio (púlsalo justo en el «¡YA!» para salir lanzado), derrape con B en las curvas para ganar un acelerón al soltar, ve a rebufo de los rivales y pisa las placas naranjas.' },
  race: { title: 'Competición', desc: 'Pasa por todos los hitos en orden. Entre hitos elige ruta: la baja tiene anillos que restan 1 s y la alta anillos de acelerón. Corres contra tu fantasma.' },
  daily: { title: 'Desafío diario', desc: '' },
  battle: { title: 'Batalla', desc: 'Combate aéreo contra bots. Gana quien llegue antes a los derribos indicados.' },
  koth: { title: 'Rey del cielo', desc: 'Quédate solo dentro de la zona dorada para sumar 1 punto por segundo. La zona cambia de sitio cada minuto.' },
  tag: { title: 'Pilla-pilla', desc: 'Sin disparos. Quien «la lleva» tiene que tocar a otro avión. Sumas 1 punto por cada segundo sin llevarla.' },
  waves: { title: 'Oleadas', desc: 'Oleadas de drones y cazas cada vez más duras. Entre oleadas eliges una mejora. Una sola vida.' },
  royale: { title: 'Supervivencia', desc: 'Una sola vida. La tormenta violeta cierra el cielo poco a poco y fuera de la zona pierdes blindaje. Gana el último avión en pie.' },
  boss: { title: 'Jefe final', desc: 'Un portaaviones volante patrulla el cielo y suelta cazas por su hangar. Fase 1: destruye sus 4 torretas. Fase 2: sus 2 motores (lanza misiles y cazas de escolta). Fase 3: el núcleo queda expuesto. Puedes llevar bots aliados.' },
  circuits: { title: 'Mis circuitos', desc: '' },
  war: { title: 'Misiones de guerra', desc: 'Episodios inspirados en la historia de la aviación y operaciones inventadas. Elige misión: cada una tiene su escenario y su objetivo. También se pueden jugar en grupo desde Multijugador.' },
};

const isTouch = matchMedia('(hover: none), (pointer: coarse)').matches;
// Portátiles y tabletas con pantalla táctil y ratón: también se muestran los botones táctiles
if (navigator.maxTouchPoints > 0) document.body.classList.add('has-touch');

/** Velocidad perpendicular (m/s) a partir de la cual un choque destruye el avión */
const HARD_IMPACT = 48;

/**
 * Estilos píxel (el orden es el del selector de Ajustes). Cada uno tiene su resolución interna.
 * El id es el modo del shader (el 2, tramado de cómic, se descartó).
 */
export const PIXEL_STYLES = [
  { id: 6, name: 'Arcade HD (nubes, cámara cercana)', scale: 1 / 3 },
  { id: 4, name: 'Recreativa CRT', scale: 1 / 3 },
  { id: 5, name: 'Portátil de 4 tonos', scale: 1 / 4 },
  { id: 3, name: 'Consola de 16 bits', scale: 1 / 4 },
  { id: 1, name: 'Píxel nítido con contorno', scale: 1 / 3 },
];

const PIXEL_SHADER = {
  uniforms: { tDiffuse: { value: null }, uMode: { value: 1 }, uRes: { value: new THREE.Vector2(320, 200) } },
  vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uMode;
    uniform vec2 uRes;
    varying vec2 vUv;
    float bayer2(vec2 a) {
      a = floor(a);
      return fract(dot(a, vec2(0.5, a.y * 0.75)));
    }
    float bayer(vec2 p) {
      return bayer2(0.5 * p) * 0.25 + bayer2(p);
    }
    float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
    vec3 sat(vec3 c, float k) { return mix(vec3(lum(c)), c, k); }
    // Contorno solo en siluetas: la diferencia debe seguir a 2 píxeles y darse en un solo lado
    // (así los destellos sueltos del agua no se marcan)
    float edge(float l, vec2 t) {
      vec4 d;
      for (int i = 0; i < 4; i++) {
        vec2 o = i == 0 ? vec2(t.x, 0.0) : i == 1 ? vec2(-t.x, 0.0) : i == 2 ? vec2(0.0, t.y) : vec2(0.0, -t.y);
        float a1 = abs(l - lum(texture2D(tDiffuse, vUv + o).rgb));
        float a2 = abs(l - lum(texture2D(tDiffuse, vUv + o * 2.0).rgb));
        d[i] = min(a1, a2);
      }
      return max(abs(d.x - d.y), abs(d.z - d.w));
    }
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      vec2 px = gl_FragCoord.xy;
      vec2 t = 1.0 / uRes;
      if (uMode < 1.5) {
        // Píxel nítido con contorno oscuro (como los shooters de píxel modernos)
        float l = lum(c);
        float e = edge(l, t);
        c = sat(c, 1.25);
        c = floor(clamp(c, 0.0, 1.0) * 20.0 + 0.5) / 20.0;
        c = mix(c, c * 0.25 + vec3(0.03, 0.03, 0.07), smoothstep(0.2, 0.34, e));
      } else if (uMode < 3.5) {
        // Consola de 16 bits: pocos tonos por canal, colores vivos, sin tramado
        c = sat(c, 1.35);
        c = (c - 0.5) * 1.12 + 0.5;
        c = floor(clamp(c, 0.0, 1.0) * 6.0 + 0.5) / 6.0;
      } else if (uMode < 4.5) {
        // Recreativa CRT: líneas de barrido, máscara de color y viñeta
        c = sat(c, 1.25) * 1.22;
        c = floor(clamp(c, 0.0, 1.0) * 16.0 + 0.5) / 16.0;
        c *= mod(floor(px.y), 2.0) < 1.0 ? 1.12 : 0.78;
        float m = mod(floor(px.x), 3.0);
        c *= m < 1.0 ? vec3(1.12, 0.92, 0.92) : m < 2.0 ? vec3(0.92, 1.12, 0.92) : vec3(0.92, 0.92, 1.12);
        vec2 v = vUv - 0.5;
        c *= 1.0 - dot(v, v) * 1.1;
      } else if (uMode < 5.5) {
        // Portátil de 4 tonos verdes con tramado
        float l = lum(c) * 1.1 + (bayer(px) - 0.5) / 3.5;
        float q = floor(clamp(l, 0.0, 1.0) * 3.0 + 0.5);
        c = q < 0.5 ? vec3(0.06, 0.22, 0.06) : q < 1.5 ? vec3(0.19, 0.38, 0.19) : q < 2.5 ? vec3(0.55, 0.67, 0.06) : vec3(0.61, 0.74, 0.06);
      } else {
        // Arcade HD: píxel grande con muchos colores, tonos vivos, sombras frías y contorno azul marino
        float l = lum(c);
        float e = edge(l, t);
        c = sat(c, 1.22);
        c = mix(c, c * c * (3.0 - 2.0 * c), 0.3);
        c = mix(c, c * vec3(0.8, 0.9, 1.18), (1.0 - smoothstep(0.12, 0.55, l)) * 0.55);
        c = floor(clamp(c, 0.0, 1.0) * 40.0 + 0.5) / 40.0;
        c = mix(c, c * 0.3 + vec3(0.04, 0.05, 0.14), smoothstep(0.22, 0.4, e) * 0.85);
      }
      gl_FragColor = vec4(c, 1.0);
    }`,
};
/** Velocidad de aproximación (m/s) entre aviones a partir de la cual explotan */
const HARD_BUMP = 75;
const RESPAWN_TIME = 3;
/** Espera para que un compañero te rescate antes de reaparecer (s) */
const RESCUE_WAIT = 9;
const NET_RATE = 10;
const ROUTE_PENALTY = 3;
const ARENA = new THREE.Vector3(0, 0, 0);
/** margen vertical al comprobar si un aro de reto toca roca */
const RING_PROBE = 22;
/** Cooperativo: distancia (m) a la que se avisa y a la que se reagrupa */
const LEASH_WARN = 1100;
const LEASH_MAX = 1700;

class Game {
  renderer: THREE.WebGLRenderer;
  composer: EffectComposer;
  /** Modo VR (Meta Quest y otras gafas con WebXR) */
  xr: XRMode;
  bloom: UnrealBloomPass;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(62, 1, 1, 9000);
  rig = new CameraRig(this.camera);
  flight = new Flight();
  jet = new JetModel();
  hud = new Hud();
  audio = new GameAudio();
  input: Input;
  settings: Settings;
  editor = new ControlsEditor();
  progress = new Progress();
  pwa = new Pwa();
  arrow: GuideArrow;
  trail: RouteTrail;
  radar = new Radar($<HTMLCanvasElement>('radar'));
  ghostRec = new GhostRecorder();
  autoQ = new AutoQuality(isTouch);
  gfx: QualityPreset = qualityPreset('medium', isTouch);
  recorder = new ReplayRecorder();

  stage!: Stage;
  gen!: CityGen;
  chunks!: ChunkManager;
  rings!: Rings;
  sky!: Sky;
  far!: FarGround;
  contrails!: Contrails;
  fx!: Fx;
  guns!: Guns;
  drones!: Drones;
  missiles!: Missiles;
  powerups!: PowerUps;
  weather!: Weather;
  replayer!: ReplayPlayer;
  hemi!: THREE.HemisphereLight;
  sun!: THREE.DirectionalLight;
  remotes: RemotePlayers;

  screen: Screen = 'menu';
  mode: Mode = 'free';
  paused = false;
  room: Room | null = null;
  race: Race | null = null;
  ghost: GhostPlayer | null = null;
  battle: Battle | null = null;
  bots: Bot[] = [];
  courseDef: CourseDef = COURSES[0];
  isDaily = false;
  dailyKey = '';
  dailyVariant: DailyVariant = store.get('dailyVariant') === 'night' ? 'night' : 'day';
  battleConfig: BattleConfig = { ...DEFAULT_BATTLE };

  // Estado del jugador
  hp = 100;
  maxHp = 100;
  alive = true;
  respawnTimer = 0;
  invuln = 0;
  bumpCooldown = 0;
  ringCount = 0;
  kills = 0;
  sessionCredits = 0;
  shield = 0;
  doubleDamage = 0;
  turbo = 0;
  /** Momento de salida (ms, en el reloj de la sala o local) */
  goAt = 0;
  myTarget: Target;
  private myRound = 0;
  private lastCountdown = -1;
  private replaying = false;
  private replayReturn: string | null = null;
  private routeBest = Infinity;
  private offRouteT = 0;
  private offRouteShown = 0;
  private lowFlightT = 0;
  private remoteFlares = new Set<string>();
  private missileBeep = 0;
  /** Anillos acumulados para el próximo misil (1 cada 5) */
  private ringsToMissile = 0;
  private pfMode: PfMode = 'free';
  private pfCourse: CourseDef = COURSES[0];
  private pfWar: WarMission = WAR_MISSIONS[0];
  /** Misión de guerra en curso */
  war: WarOps | null = null;
  private warGoAt = 0;
  private warEnded = false;
  /** Avión histórico de la misión de guerra en curso */
  private planeOverride: PlaneId | null = null;
  stunts!: Stunts;
  season: Season;
  delivery: Delivery | null = null;
  zone: KothZone | null = null;
  private zoneSeed = 0;
  // Oleadas
  waveNo = 0;
  private waveLevels: Partial<Record<UpgradeKey, number>> = {};
  private waveChoosing = false;
  private shieldPulseT = 0;
  // Pilla-pilla
  private tagSeq = 0;
  private tagImmune = 0;
  private lastTagger: string | null = null;
  private lastTaggerUntil = 0;
  private tagFreeAcc = 0;
  // Formación
  private inFormation = 0;
  private formationAcc = 0;
  private scoreSyncT = 0;
  /** Crear la sala como pública */
  private mpPublic = false;
  private unwatchPublic: (() => void) | null = null;
  private leashT = 0;
  private leashTarget: THREE.Vector3 | null = null;

  // Modos nuevos
  storm: StormZone | null = null;
  boss: Boss | null = null;
  private bossWinAt = 0;
  cityEvents: CityEvents | null = null;
  skyfun: SkyFun | null = null;
  /** Retos encadenados y obstáculos del cielo */
  missions: Missions | null = null;
  hazards: Hazards | null = null;
  private missionTeam = '';
  private missionT0 = 0;
  private frameStart = new THREE.Vector3();
  private probe = new THREE.Vector3();
  private canyonChain = 0;
  /** fuego (s) y humo (s) tras un golpe contra el suelo */
  private burnT = 0;
  private smokeT = 0;
  private canyonLast = -99;
  private stageAurora: AuroraSky | null = null;
  private otherTrails: OtherTrails | null = null;
  /** Pilotos eyectados en paracaídas */
  private chutes!: Parachutes;
  private rescueHintT = 0;
  /** Tráfico aéreo (Ciudad cyberpunk) */
  private traffic: SkyTraffic | null = null;
  /** Mi avatar («e:N» o foto) */
  private avatar = loadAvatar();
  private cropper: AvatarCropper | null = null;
  // Santuario del cielo (aterrizaje) y sus maravillas
  landed: FloatingRealm | null = null;
  private usedWonders = new Set<string>();
  /** Tutorial interactivo (la primera vez en vuelo libre o desde «Jugar») */
  private tutorial: Tutorial | null = null;
  private forceTutorial = false;
  private blessT = 0;
  private birds: LightBirds | null = null;
  private birdsT = 0;
  private aurora: AuroraSky | null = null;
  private auroraT = 0;
  private rainbowT = 0;
  private fastWarnT = 0;
  /** segundos sin choques con la roca tras despegar del santuario */
  private rockGrace = 0;
  private wasBraking = false;
  private prevWeather: WeatherKind = 'clear';
  cloud = new CloudSave();
  worldGhost: GhostPlayer | null = null;
  /** Rivales del día: el que va justo delante, el mejor de tu país y el mejor de tus amigos */
  rivals: { ghost: GhostPlayer; name: string; label: string; color: string }[] = [];
  private wgToken = 0;
  customCircuit: Circuit | null = null;
  /** Espectador: id del avión que se sigue */
  spectating: string | null = null;
  // Editor de circuitos
  private editGates: CircuitGate[] = [];
  private editPreview: Race | null = null;
  private editId = '';
  private savedCircuit: Circuit | null = null;
  // Chat rápido y mensajes de voz
  private chatCooldown = 0;
  private voiceRec = new VoiceRecorder();
  voicePlayer = new VoicePlayer();
  private talkPending = false;
  private talkTimer = 0;
  // Visor de aviones (hangar y preparar vuelo)
  preview = new PlanePreview();
  private hangarFocus: PlaneId | null = null;
  private hangarPaint: string | null = null;
  private previewMode: PreviewMode = '3d';

  private timer = new THREE.Timer();
  private time = 0;
  private crashTimer = 0;
  private warnTimer = 0;
  private netTimer = 0;
  private shotSoundTimer = 0;
  private prevPos = new THREE.Vector3();
  private stageListEls: HTMLElement[] = [];
  private pixelPass!: ShaderPass;
  private toonPass!: ToonPass;
  private toonMats = new ToonMaterials(this.scene);
  private lastInput: FlightInput = { x: 0, y: 0, boost: false, climb: false, fire: false, brake: false };

  constructor() {
    const canvas = $<HTMLCanvasElement>('scene');
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !isTouch, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    // Estilo cómic (cel-shading): justo tras dibujar la escena, que es cuando hay profundidad
    this.toonPass = new ToonPass(this.camera);
    this.toonPass.enabled = false;
    this.composer.addPass(this.toonPass);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.8, 0.3, 1.0);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    // Estilo píxel: colores reducidos con tramado ordenado (se dibuja a baja resolución)
    this.pixelPass = new ShaderPass(PIXEL_SHADER);
    this.pixelPass.enabled = false;
    this.composer.addPass(this.pixelPass);
    this.scene.add(this.jet.group);
    this.xr = new XRMode(this.renderer, this.scene, this.camera);
    this.remotes = new RemotePlayers(this.scene);
    this.chutes = new Parachutes(this.scene);
    this.arrow = new GuideArrow(this.scene);
    this.arrow.camera = this.camera;
    this.trail = new RouteTrail(this.scene);
    this.myTarget = { id: 'me', name: 'Tú', pos: this.flight.pos, vel: new THREE.Vector3(), radius: 9, alive: true };

    this.settings = loadSettings();
    // Cada piloto nuevo recibe un indicativo propio (antes todos salían como «Piloto» en el ranking)
    if (!this.settings.name.trim()) {
      this.settings.name = randomCallsign();
      saveSettings(this.settings);
    }
    this.gfx = qualityPreset(this.qualityLevel, isTouch);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.gfx.maxPixelRatio));
    this.autoQ.onChange = (level, why) => {
      this.applyQuality();
      this.hud.toast(`Calidad gráfica ${why === 'down' ? 'reducida' : 'aumentada'}: ${QUALITY_LABELS[level]}`, 1600);
    };
    this.input = new Input(
      $('joy-zone'),
      $('joy-base'),
      $('joy-knob'),
      $('btn-boost'),
      $('btn-fire'),
      canvas,
      $('btn-missile'),
      $('btn-brake'),
    );
    this.applySettings();
    this.input.onCamera = () => this.cycleCamera();
    this.input.onCruise = () => this.toggleCruise();
    $('btn-cruise').addEventListener('click', () => this.toggleCruise());
    this.input.onPause = () => {
      if (this.replaying) this.endReplay();
      else if (this.screen === 'playing') this.setPaused(!this.paused);
    };
    this.input.onBoostStart = () => {
      if (this.screen === 'playing' && this.alive && !this.flight.frozen) {
        this.hud.toast('¡Turbo!');
        this.audio.boostKick();
      }
    };
    this.input.onMissile = () => this.fireMissile();
    this.input.onFlare = () => this.fireFlares();
    this.input.onResetRoute = () => this.resetToRoute();
    this.hud.onLock = () => this.audio.lockOn();
    this.hud.onLocked = () => {
      this.audio.lockedOn();
      Haptic.pickup();
    };
    this.setupXR();

    this.season = new Season(this.progress, {
      onTier: (tier, r) => {
        this.hud.achievement(`Pase nivel ${tier}`, 0);
        this.hud.toast(`Pase de temporada · nivel ${tier}: ${r.label}`, 2200);
        this.audio.gate(true);
      },
      onMission: (m) => this.hud.toast(`Misión cumplida: ${m.text} · +${m.xp} XP`, 2200),
    });
    this.progress.onStats = () => this.season?.checkMissions();
    this.progress.onEarn = (n) => this.season?.addXp(n);
    this.progress.onUnlock = (a) => {
      this.sessionCredits += a.reward;
      this.hud.achievement(a.name, a.reward);
      this.audio.gate(true);
    };

    this.applyLoadout();
    this.loadStage(getStage(store.get('stage')));
    this.setupUi();
    this.setupPwa();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.screen === 'playing' && !this.room) this.setPaused(true);
    });
    window.addEventListener('beforeunload', () => {
      void this.room?.leave();
    });
    this.handleLaunchParams();
    if (this.progress.welcomeGranted) {
      // El HUD no se ve en el menú: aviso en la portada
      const gift = document.createElement('p');
      gift.className = 'gift-note';
      gift.textContent = `🎁 Regalo de bienvenida: +${WELCOME_CREDITS} créditos`;
      $('btn-play').before(gift);
      setTimeout(() => gift.remove(), 15000);
    }

    this.renderer.setAnimationLoop(() => this.frame());
  }

  get myId() {
    return this.room?.uid ?? 'me';
  }

  // ================================================================ Mundo
  loadStage(stage: Stage) {
    if (this.chunks) this.disposeWorld();
    this.stage = stage;
    store.set('stage', stage.id);
    this.gen = new CityGen(stage);
    this.chunks = new ChunkManager(this.scene, this.gen, this.viewRadius());
    this.chunks.setPuffyClouds(this.arcade);
    if (stage.real && !this.gen.real) this.fetchRealMap(stage);
    if (stage.open) {
      // Sin plan: salida desde una gran ciudad al azar y vuelo sin destino
      if (!this.openPlanned) stage.open = { from: WORLD_CITIES[Math.floor(Math.random() * WORLD_CITIES.length)], to: null };
      // Mundo abierto: los datos llegan por teselas mientras se vuela
      const sw = new StreamWorld(this.scene, stage.open.from.lat, stage.open.from.lon);
      this.stream = sw;
      this.gen.setReal(sw);
      sw.onRegion = (x0, z0, x1, z1) => {
        this.gen.forgetBlocks(x0, z0, x1, z1);
        this.chunks.dropArea(x0, z0, x1, z1);
        // Si el relieve real llega por encima del avión (montañas), subirlo
        const f = this.flight;
        if (f.pos.x >= x0 && f.pos.x < x1 && f.pos.z >= z0 && f.pos.z < z1) {
          const floor = this.gen.heightAt(f.pos.x, f.pos.z) + 60;
          if (f.pos.y < floor) f.pos.y = floor;
        }
      };
      sw.update(0, 0, performance.now());
      if (import.meta.env.VITE_ARTIFACT === '1') this.hud.toast('El mundo abierto descarga mapas de internet: pruébalo en la versión de Firebase', 6000);
    }
    this.showRealCredit();
    this.rings = new Rings(this.scene, this.gen);
    this.powerups = new PowerUps(this.scene, this.gen);
    this.chunks.onChunkAdded = (cx, cz) => {
      this.rings.addChunk(cx, cz);
      this.powerups.addChunk(cx, cz);
      if (this.room) for (const id of this.room.rings) this.rings.takenByOther(id);
    };
    this.chunks.onChunkRemoved = (cx, cz) => {
      this.rings.removeChunk(cx, cz);
      this.powerups.removeChunk(cx, cz);
    };

    this.scene.background = new THREE.Color(stage.sky.horizon);
    const fog = new THREE.FogExp2(stage.sky.fog, stage.fogDensity);
    this.scene.fog = fog;
    this.sky = new Sky(stage);
    this.scene.add(this.sky.mesh);
    this.far = new FarGround(stage);
    this.far.mesh.visible = !stage.open;
    this.scene.add(this.far.mesh);
    this.hemi = new THREE.HemisphereLight(stage.hemi.sky, stage.hemi.ground, stage.hemi.intensity);
    this.sun = new THREE.DirectionalLight(stage.sun.color, stage.sun.intensity);
    this.sun.position.set(...stage.sun.dir);
    this.scene.add(this.hemi, this.sun);
    this.contrails = new Contrails(this.scene);
    this.otherTrails?.dispose();
    this.otherTrails = new OtherTrails(this.scene);
    this.fx = new Fx(this.scene);
    this.fx.setCamera(this.camera.position);
    this.fx.high = this.gfx.fxHigh;
    this.guns = new Guns(this.scene, this.gen, this.fx);
    this.drones = new Drones(this.scene, this.gen, 14);
    this.stunts = new Stunts(this.gen, {
      onTrick: (name, pts, mult) => {
        if (mult >= 2) this.audio.hitMarker();
        void name;
        void pts;
      },
      onBank: (pts, mult) => {
        this.progress.add('stuntPoints', pts);
        this.progress.max('bestCombo', mult);
        this.earn(Math.floor(pts / 50));
        if (pts >= 100) this.hud.toast(`Combo ×${mult} · +${pts} de estilo`, 1400);
      },
      onLost: (pts) => {
        if (pts > 0) this.hud.toast(`Combo perdido (${pts})`, 1200);
      },
    });
    this.missiles = new Missiles(this.scene, this.gen, this.fx);
    this.replayer = new ReplayPlayer(this.scene, this.camera, this.fx, this.guns);
    this.replayer.onEnd = () => this.endReplay();
    const skyU = (this.sky.mesh.material as THREE.ShaderMaterial).uniforms as unknown as {
      uTop: { value: THREE.Color };
      uHorizon: { value: THREE.Color };
    };
    this.weather = new Weather({
      scene: this.scene,
      fog,
      baseFogDensity: stage.fogDensity,
      baseFogColor: new THREE.Color(stage.sky.fog),
      hemi: this.hemi,
      sun: this.sun,
      baseHemi: stage.hemi.intensity,
      baseSun: stage.sun.intensity,
      skyUniforms: skyU,
      baseTop: new THREE.Color(stage.sky.top),
      baseHorizon: new THREE.Color(stage.sky.horizon),
    });
    this.weather.onLightning = (d) => this.audio.thunder(d);
    // Glaciar: aurora boreal permanente
    if (stage.aurora) this.stageAurora = new AuroraSky(this.scene);
    if (stage.biome === 'cyber') this.traffic = new SkyTraffic(this.scene);
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.bloom.strength = stage.night ? 1 : 0.8;
    this.applyLoadout();

    this.spawnAt(new THREE.Vector3(0, this.safeAltitude(0, 0), 0), this.spawnYaw());
    this.chunks.warmup(this.flight.pos.x, this.flight.pos.z, 12);
    this.refreshStageLists();
  }

  private disposeWorld() {
    this.stream?.dispose();
    this.stream = null;
    this.openWaitSpawn = false;
    document.getElementById('open-status')?.remove();
    document.getElementById('place-label')?.remove();
    document.getElementById('place-banner')?.remove();
    this.placeCity = '';
    $('btn-cruise').hidden = true;
    this.camera.far = 9000;
    this.camera.near = 1;
    this.camera.updateProjectionMatrix();
    this.cruise = 1;
    this.cruiseOn = false;
    this.stageAurora?.dispose();
    this.stageAurora = null;
    this.traffic?.dispose();
    this.traffic = null;
    this.endBattle();
    this.race?.dispose();
    this.race = null;
    this.clearGhosts();
    this.replayer?.stop();
    this.chunks.dispose();
    this.rings.dispose();
    this.powerups.dispose();
    this.scene.remove(this.sky.mesh, this.far.mesh, this.hemi, this.sun);
    this.sky.dispose();
    this.far.dispose();
    this.contrails.dispose(this.scene);
    this.fx.dispose();
    this.guns.dispose();
    this.drones.dispose();
    this.missiles.dispose();
    this.weather.dispose();
    this.endModes();
  }

  /** Limpia los modos especiales (mensajero, rey del cielo, oleadas) */
  private endModes() {
    if (this.hover) {
      this.hover.dispose();
      this.hover = null;
      this.gen.carve = null;
      this.gen.clearBlocks();
      this.chunks.reset();
      this.jet.group.scale.setScalar(1);
      this.rig.hover = false;
      this.rig.hoverDir = null;
      this.rig.hoverUp = null;
      if (this.tiltBackup !== null) this.rig.tilt = this.tiltBackup;
      this.tiltBackup = null;
      document.getElementById('hover-board')?.remove();
      document.getElementById('hover-end')?.remove();
      clearTimeout(this.hoverEndTimer);
      document.getElementById('speedlines')?.remove();
      $('hud').classList.remove('hovermode');
      document.body.classList.remove('hovermode');
      if (this.brakeLabelBackup) $('btn-brake').textContent = this.brakeLabelBackup;
      if (this.keysHintBackup) $('keys-hint').textContent = this.keysHintBackup;
    }
    this.tutorial?.dispose();
    this.tutorial = null;
    this.delivery?.dispose();
    this.delivery = null;
    this.cityEvents?.dispose();
    this.cityEvents = null;
    this.skyfun?.dispose();
    this.skyfun = null;
    this.missions?.dispose();
    this.missions = null;
    this.war?.dispose();
    this.war = null;
    show('war-brief', false);
    this.hazards?.dispose();
    this.hazards = null;
    this.missionTeam = '';
    this.missionHudLvl = 0;
    show('mission', false);
    this.endWonders();
    this.endEditor();
    this.stopSpectating();
    this.hud.bossBar(null);
    show('chat-wheel', false);
    this.zone?.dispose();
    this.zone = null;
    this.waveChoosing = false;
    show('upgrades', false);
    this.hud.banner(null);
    this.hud.combo(null);
  }

  /** Aplica avión, pintura y mejoras elegidos en el hangar */
  applyLoadout() {
    const pr = this.progress;
    const mods = pr.modifiers;
    const paint = pr.paint;
    const visible = this.jet.group.visible;
    this.scene.remove(this.jet.group);
    // Misión de guerra: avión histórico prestado (no hace falta tenerlo)
    const ov = this.planeOverride ? PLANES.find((x) => x.id === this.planeOverride) ?? null : null;
    const variant = ov?.id ?? pr.p.plane;
    const weapon = ov?.weapon ?? pr.plane.weapon;
    // En multijugador el avión lleva el color elegido en la sala (igual que lo ven los demás)
    const mp = this.room?.players.get(this.room.uid);
    this.jet = mp ? new JetModel(mp.color, bodyTint(mp.color), variant) : new JetModel(paint.accent, paint.body, variant);
    this.jet.group.visible = visible;
    this.scene.add(this.jet.group);
    this.flight.speedMul = ov ? ov.speed : mods.speed;
    this.flight.agility = ov ? ov.agility : mods.agility;
    this.maxHp = Math.round(100 * (ov ? ov.armor : mods.armor));
    if (this.guns) {
      this.guns.maxAmmo = MAX_AMMO + mods.ammoBonus;
      this.guns.ammo = Math.min(this.guns.ammo, this.guns.maxAmmo);
      this.guns.setWeapon(weapon);
    }
    if (this.missiles) this.missiles.max = weapon.missiles;
    // Que los demás vean mi modelo de avión
    if (this.room && mp && mp.plane !== variant) void this.room.setProfile({ plane: variant });
  }

  /** Rumbo al aparecer: al azar, o hacia el destino en el mundo abierto */
  private spawnYaw() {
    const o = this.stage?.open;
    if (!o?.to || !this.stream) return Math.random() * Math.PI * 2;
    const [x, z] = this.stream.toWorld(o.to.lat, o.to.lon);
    return Math.atan2(-x, -z);
  }

  private safeAltitude(x: number, z: number) {
    return Math.max(420, this.gen.maxHeightNear(x, z, 400) + 120);
  }

  /** Coloca el avión y reinicia su estado de vuelo */
  spawnAt(pos: THREE.Vector3, yaw: number) {
    this.skyfun?.cancelRail();
    this.flight.reset(pos.x, pos.y, pos.z, yaw);
    this.burnT = this.smokeT = 0;
    this.chutes?.remove('me');
    this.prevPos.copy(this.flight.pos);
    this.hp = this.maxHp;
    this.alive = true;
    this.myTarget.alive = true;
    this.invuln = 2;
    this.jet.group.visible = true;
    this.contrails.reset();
    this.rig.snap();
    if (this.spectating) this.stopSpectating();
  }

  /** Música de los modos de acción (el vuelo libre va sin música) */
  private playActionMusic() {
    if (!this.settings.music || this.settings.muted) return;
    const name = this.audio.startMusic();
    if (name) setTimeout(() => this.screen === 'playing' && this.hud.toast(`♪ ${name}`, 1800), 1800);
  }

  // ================================================================ Sesiones
  private resetSession() {
    this.audio.stopMusic();
    this.autoTakeoff = null;
    this.chutes?.clear();
    this.victory = null;
    show('victory', false);
    this.lastArena = null;
    this.planeOverride = null;
    this.rings.enabled = true;
    this.ringCount = 0;
    this.ringsToMissile = 0;
    this.leashT = 0;
    this.leashTarget = null;
    this.kills = 0;
    this.sessionCredits = 0;
    this.shield = this.doubleDamage = this.turbo = 0;
    this.guns.refill();
    this.missiles.reset();
    this.race?.dispose();
    this.race = null;
    this.clearGhosts();
    this.customCircuit = null;
    this.isDaily = false;
    this.endBattle();
    this.paused = false;
    this.hud.setTimer(null);
    this.hud.countdown(null);
    this.hud.battleScore(null);
    this.hud.medalTarget(null);
    this.hud.offRoute(false);
    this.flight.frozen = false;
    this.recorder.reset();
    this.offRouteT = 0;
    this.routeBest = Infinity;
    this.weather.randomize(this.settings.weather, this.stage.night, this.stage.weather);
    if (this.weather.kind !== 'clear') setTimeout(() => this.hud.toast(WEATHER_LABELS[this.weather.kind], 1500), 1300);
    if (this.room) this.progress.add('mpGames');
    this.endModes();
    this.stunts.reset();
    this.waveNo = 0;
    this.waveLevels = {};
    this.inFormation = 0;
    this.tagSeq = 0;
    this.season.refresh();
    this.applyLoadout();
  }

  /** Rasante GP: carrera antigravedad por una pista que atraviesa el escenario, contra 5 rivales */
  startHover(mp?: { startAt: number; circuit: number; humans: { uid: string; name: string; color: number; me: boolean }[] }) {
    this.audio.init();
    if (this.stage.open) this.loadStage(getStage('metropolis'));
    this.mode = 'hover';
    this.resetSession();
    this.playActionMusic();
    this.drones.setActive(false);
    this.rings.enabled = false;
    this.rings.respawnAll([]);
    this.powerups.setEnabled(false, []);
    // En una sala: solo los jugadores (sin bots), el circuito de la sala y la salida a la vez para todos
    const hv = new HoverRace(this.scene, this.gen, this.stage.seed, { bots: mp ? 0 : 5, laps: 3, name: this.pilotName() || 'Tú', level: this.hoverLevel, circuit: mp ? mp.circuit : this.hoverCircuit, humans: mp?.humans });
    this.hover = hv;
    hv.netNow = () => this.room?.serverNow() ?? Date.now();
    this.hoverNetT = 0;
    // Lo que estorba en la pista desaparece del escenario
    this.gen.carve = hv.carve;
    this.gen.clearBlocks();
    this.chunks.reset();
    this.jet.group.scale.setScalar(SHIP_SCALE);
    this.rig.hover = true;
    this.rig.mode = 'chase';
    this.rig.hoverDir = new THREE.Vector3();
    this.rig.hoverUp = new THREE.Vector3(0, 1, 0);
    // Inclinación de cámara contenida: se lee mejor el ángulo de la nave respecto a la pista
    this.tiltBackup = this.rig.tilt;
    this.rig.tilt = Math.min(this.rig.tilt, 0.3);
    $('hud').classList.add('hovermode');
    // La clase va en <body>: en el móvil los botones táctiles no están dentro del marcador
    document.body.classList.add('hovermode');
    this.keysHintBackup = $('keys-hint').textContent ?? '';
    $('keys-hint').textContent = 'A/D girar · Espacio turbo (pulsa en el «¡YA!» para salir lanzado) · F/clic disparar · B derrape en las curvas · P pausa';
    this.brakeLabelBackup = $('btn-brake').textContent ?? '';
    $('btn-brake').textContent = 'Derrape';
    this.hoverPos = 0;
    hv.place(hv.me, this.flight, 0);
    this.flight.frozen = true;
    this.chunks.warmup(this.flight.pos.x, this.flight.pos.z, 40);
    this.rig.snap();
    this.goAt = mp ? mp.startAt : this.now() + 3600;
    this.lastCountdown = 0;
    this.hoverDone = false;
    this.setScreen('playing');
    // Ambiente de cada carrera: sol (más a menudo) o lluvia
    if (this.settings.weather) this.weather.set(Math.random() < 0.35 ? 'rain' : 'clear');
    this.hud.split(`Rasante GP · ${hv.circuit.name}`, 'good');
    this.hud.toast('Turbo justo en el «¡YA!» · derrapa (B) en las curvas', 3500);
  }

  private keysHintBackup = '';
  private tiltBackup: number | null = null;
  private brakeLabelBackup = '';
  /** puesto anterior del jugador (para avisar al adelantar) */
  private hoverPos = 0;
  /** Rasante GP en sala: cuánto falta para mandar mi nave a los demás */
  private hoverNetT = 0;

  /** Rasante GP: circuito elegido (índice de CIRCUITS) */
  private hoverCircuit = Math.min(CIRCUITS.length - 1, Math.max(0, Number(store.get('hoverCircuit') ?? 0) || 0));
  private hoverEndTimer = 0;

  /** Fin de carrera: repetir, otra pista o seguir en vuelo libre */
  private showHoverEnd(place: number, time: number) {
    const hv = this.hover;
    if (!hv) return;
    // El menú final es de la pantalla: se sale de las gafas para elegir
    if (this.xr.active) this.xr.exit();
    document.getElementById('hover-end')?.remove();
    const el = document.createElement('div');
    el.id = 'hover-end';
    const st = hv.standings();
    const rows = st.map((r, i) => `<li class="${r.player ? 'me' : ''}"><span>${i + 1}º</span><i style="background:${r.color}"></i>${r.name}<em>${r.finished !== null ? formatTime(r.finished) : '—'}</em></li>`).join('');
    const next = CIRCUITS[(this.hoverCircuit + 1) % CIRCUITS.length];
    const room = this.room;
    if (room) {
      // En una sala: el anfitrión decide (otra carrera o volver a la sala); los demás esperan
      el.innerHTML = `<div class="he-card"><div class="he-place">${place}º</div><div class="he-sub">${hv.circuit.name} · ${formatTime(time)}</div><ol>${rows}</ol><div class="he-btns">${room.isHost ? '<button type="button" class="primary" data-a="again">↻ Otra carrera</button><button type="button" class="secondary" data-a="lobby">Volver a la sala</button>' : '<p class="muted">Esperando a que el anfitrión elija…</p>'}</div></div>`;
      el.querySelector('[data-a="again"]')?.addEventListener('click', () => {
        el.remove();
        void room.startRound(5000);
      });
      el.querySelector('[data-a="lobby"]')?.addEventListener('click', () => {
        el.remove();
        void room.backToLobby();
      });
      document.body.append(el);
      return;
    }
    el.innerHTML = `<div class="he-card"><div class="he-place">${place}º</div><div class="he-sub">${hv.circuit.name} · ${formatTime(time)}</div><ol>${rows}</ol><div class="he-btns"><button type="button" class="secondary" data-a="again">↻ Repetir pista</button><button type="button" class="secondary" data-a="next">➜ Otra pista<small>${next.name}</small></button><button type="button" class="primary" data-a="free">✈ Volar libre</button></div></div>`;
    el.querySelectorAll<HTMLElement>('[data-a]').forEach((b) =>
      b.addEventListener('click', () => {
        const a = b.dataset.a;
        el.remove();
        if (a === 'again') this.startHover();
        else if (a === 'next') {
          this.hoverCircuit = (this.hoverCircuit + 1) % CIRCUITS.length;
          store.set('hoverCircuit', String(this.hoverCircuit));
          this.startHover();
        } else this.hoverToFree();
      }),
    );
    document.body.append(el);
  }

  /** Despegue automático tras Rasante GP: la app pilota hasta que el avión está a salvo */
  private autoTakeoff: { t: number; safeY: number } | null = null;

  /** Deja la carrera y sigue en vuelo libre: el avión despega solo y luego te da el control */
  private hoverToFree() {
    const pos = this.flight.pos.clone();
    const yaw = this.flight.yaw;
    const carve = this.hover?.carve ?? null;
    this.startFree();
    // Altura segura: por encima de todos los edificios en 1,5 km (con la ciudad completa)
    this.gen.carve = null;
    this.gen.clearBlocks();
    const safeY = this.gen.maxHeightNear(pos.x, pos.z, 1500) + 70;
    // Mientras sube, sin los edificios de la pista (lo que vería el jugador al salir de ella)
    this.gen.carve = carve;
    this.gen.clearBlocks();
    this.chunks.reset();
    this.spawnAt(pos.add(new THREE.Vector3(0, 2, 0)), yaw);
    this.flight.frozen = false;
    this.autoTakeoff = { t: 0, safeY };
    this.hud.split('Despegue automático…', 'good');
  }

  /** Mandos del despegue automático: alas niveladas, morro arriba y turbo al principio */
  private takeoffInput(dt: number): FlightInput {
    const at = this.autoTakeoff!;
    const f = this.flight;
    at.t += dt;
    this.invuln = Math.max(this.invuln, 1);
    if ((at.t > 2.5 && f.pos.y > at.safeY) || at.t > 14) {
      this.autoTakeoff = null;
      // Vuelve la ciudad entera y el mando pasa al jugador
      this.gen.carve = null;
      this.gen.clearBlocks();
      this.chunks.reset();
      this.input.reset();
      this.hud.split('¡Tienes el control!', 'good');
      this.audio.gate(true);
    }
    return { x: 0, y: THREE.MathUtils.clamp((0.6 - f.pitch) * 3, -1, 1), boost: at.t < 3, climb: false, fire: false, brake: false };
  }

  /** Rasante GP: nivel de los rivales (0 fácil · 1 normal · 2 difícil) */
  private hoverLevel = Math.min(2, Math.max(0, Number(store.get('hoverLevel') ?? 1) || 0));
  /** la carrera a ras de suelo ya ha terminado para el jugador */
  hoverDone = false;

  private updateHover(dt: number, input: FlightInput) {
    const hv = this.hover!;
    const left = (this.goAt - this.now()) / 1000;
    if (!hv.started) {
      const n = Math.ceil(left);
      if (left > 0 && n !== this.lastCountdown && n <= 3) {
        this.lastCountdown = n;
        this.hud.countdown(String(n));
        this.audio.countdown(false);
      }
      if (left <= 0) {
        this.hud.countdown('¡YA!', 900);
        this.audio.countdown(true);
      }
    }
    const f = this.flight;
    f.frozen = true;
    f.thrust = input.boost ? 1 : input.brake ? 0.2 : 0.6;
    const evs: HoverEvent[] = hv.update(this.paused ? 0 : dt, input, f, left <= 0);
    if (this.rig.hoverDir) hv.camDir(this.rig.hoverDir);
    if (this.rig.hoverUp) hv.camUp(this.rig.hoverUp);
    for (const e of evs) {
      if (e.type === 'wall') {
        this.rig.addShake(0.5);
        this.audio.empty();
        this.fx.sparks(f.pos.clone(), null, 18, 40);
      } else if (e.type === 'pad') {
        this.audio.ring();
        this.rig.addShake(0.6);
      } else if (e.type === 'jump') {
        this.audio.ring();
      } else if (e.type === 'land') {
        this.rig.addShake(e.air > 1 ? 1.2 : 0.6);
        if (e.air > 1) this.hud.toast(`🛫 ¡Salto de ${e.air.toFixed(1)} s!`, 1100);
      } else if (e.type === 'fall') {
        this.hud.split('¡Al vacío!', 'bad');
        this.audio.empty();
        this.rig.addShake(1.5);
      } else if (e.type === 'box') {
        this.audio.boostRing();
        this.rig.addShake(0.4);
        this.hud.toast(e.kind === 'turbo' ? '🎁 ¡Turbo instantáneo!' : e.kind === 'energia' ? '🎁 ¡Turbo al máximo!' : '🎁 ¡Supertiro! Disparos dobles 6 s', 1400);
      } else if (e.type === 'bump') {
        this.audio.empty();
        this.rig.addShake(1.2);
        this.hud.toast('💥 ¡Barrera!', 900);
      } else if (e.type === 'recharge') {
        this.audio.reload();
        this.hud.toast('⚡ Recargando turbo', 1000);
      } else if (e.type === 'narrow') {
        this.hud.toast('⚠ ¡Embudo! La pista se estrecha', 1300);
      } else if (e.type === 'shot') {
        this.audio.shot();
        // A otro jugador: el impacto le llega por la red
        if (e.to && this.room) this.room.sendEvent(e.to, 'hit', Math.round((e.dmg ?? 0.12) * 100));
        if (e.hit) {
          this.audio.hitMarker();
          this.fx.sparks(e.at, null, 10, 30);
        }
      } else if (e.type === 'loop') {
        this.hud.toast('🌀 ¡Loop!', 1000);
      } else if (e.type === 'drift') {
        this.hud.toast(e.power > 0.8 ? '🔥 ¡Turbo de derrape máximo!' : '¡Turbo de derrape!', 1100);
        this.audio.ring();
        this.rig.addShake(0.5);
      } else if (e.type === 'start') {
        if (e.perfect) {
          this.hud.split('¡Salida perfecta!', 'good');
          this.audio.gate(true);
        }
      } else if (e.type === 'lap') {
        this.hud.split(e.lap === hv.laps ? '¡Última vuelta!' : `Vuelta ${e.lap}/${hv.laps}`, 'good');
      } else if (e.type === 'finish') {
        this.hoverDone = true;
        this.hud.split(`${e.place}º · ${formatTime(e.time)}`, e.place === 1 ? 'good' : 'bad');
        this.audio.gate(true);
        if (e.place <= 3) this.earn([0, 600, 350, 200][e.place]);
        clearTimeout(this.hoverEndTimer);
        this.hoverEndTimer = window.setTimeout(() => this.showHoverEnd(e.place, e.time), 2200);
      }
    }
    // Adelantamientos: aviso y un poco de turbo de premio
    if (hv.started && hv.me.finished === null) {
      const st = hv.standings();
      const pos = st.indexOf(hv.me) + 1;
      if (this.hoverPos && pos < this.hoverPos) {
        const passed = st[pos];
        this.hud.toast(`⬆ ${pos}º · ¡Adelantas a ${passed?.name ?? 'un rival'}!`, 1200);
        hv.me.energy = Math.min(1, hv.me.energy + 0.1);
      }
      this.hoverPos = pos;
    }
    // Rivales dañados por los disparos: un poco de humo (más oscuro cuanto más tocados)
    for (const r of hv.racers) if (!r.player && r.fl && r.dmg > 0.05) this.fx.damageTrail(r.fl.pos, Math.max(0.32, 0.58 - r.dmg * 0.35), dt);
    // Sala: mi nave a los demás ~10 veces por segundo
    if (this.room) {
      this.hoverNetT -= dt;
      if (this.hoverNetT <= 0) {
        this.hoverNetT = 0.1;
        const me = hv.me;
        this.room.sendHover({ s: me.s, u: me.u, l: me.lap, p: me.psi, h: me.h, v: me.v + me.padBoost, d: me.dmg, f: me.finished ?? undefined });
      }
    }
    hv.decorate(dt, this.camera);
    this.updateSpeedLines(f.speedKmh);
    this.updateHoverBoard(hv);
  }

  /** Líneas de velocidad en los bordes de la pantalla (más intensas cuanto más rápido) */
  private updateSpeedLines(kmh: number) {
    let el = document.getElementById('speedlines');
    if (!el) {
      el = document.createElement('div');
      el.id = 'speedlines';
      document.getElementById('hud')?.prepend(el);
    }
    // Por encima del crucero de Rasante GP (unos 1040 km/h): al tirar de turbo las líneas se disparan
    const k = THREE.MathUtils.clamp((kmh - 1000) / 380, 0, 1);
    el.style.opacity = (k * 0.75).toFixed(2);
    el.style.transform = `rotate(${(Math.random() * 6).toFixed(1)}deg) scale(${(1 + Math.random() * 0.04).toFixed(3)})`;
  }

  /** Marcador de la carrera: puesto, vuelta, tiempo y clasificación */
  private updateHoverBoard(hv: HoverRace) {
    let el = document.getElementById('hover-board');
    if (!el) {
      el = document.createElement('div');
      el.id = 'hover-board';
      document.getElementById('hud')?.append(el);
    }
    const st = hv.standings();
    const me = hv.me;
    const pos = st.indexOf(me) + 1;
    const lap = Math.min(hv.laps, me.lap + 1);
    // En pantallas bajas (móvil apaisado) solo el de delante, tú y el de detrás: la pista se ve entera
    const compact = window.innerHeight < 520;
    const rows = st
      .map((r, i) => (compact && Math.abs(i - (pos - 1)) > 1 ? '' : `<li class="${r.player ? 'me' : ''}"><i style="background:${r.color}"></i><span>${i + 1}</span>${r.name}${r.finished !== null ? ` <em>${formatTime(r.finished)}</em>` : ''}</li>`))
      .join('');
    el.innerHTML = `<div class="hb-pos"><b>${pos}</b><sup>º</sup><small>/${st.length}</small></div><div class="hb-lap">Vuelta ${lap}/${hv.laps} · ${formatTime(me.finished ?? hv.time)}</div><div class="hb-energy"><i style="width:${Math.round(me.energy * 100)}%"></i><span>TURBO</span></div>${me.drifting ? `<div class="hb-energy drift"><i style="width:${Math.round(me.drift * 100)}%"></i><span>DERRAPE</span></div>` : ''}${me.draft > 0.4 ? '<div class="hb-tag">REBUFO</div>' : ''}<ol>${rows}</ol>`;
  }

  /** Vuelo libre en solitario */
  startFree() {
    this.audio.init();
    this.mode = 'free';
    this.resetSession();
    this.spawnAt(new THREE.Vector3(0, this.safeAltitude(0, 0), 0), this.spawnYaw());
    // Mundo abierto: esperar al relieve de la zona antes de soltar el avión (ciudades en altura)
    if (this.stream) {
      this.openWaitSpawn = true;
      this.flight.frozen = true;
      this.hud.toast('Cargando el terreno…', 1500);
    }
    this.rings.respawnAll(this.chunks.loaded());
    this.powerups.setEnabled(true, this.chunks.loaded());
    this.drones.setActive(true);
    this.startCityEvents();
    this.startSkyFun();
    this.setScreen('playing');
    this.startMissions({ mines: 4, lasers: 1 });
    this.hud.toast('¡Despegue!');
    if (!this.room && !this.stream && (this.forceTutorial || !store.get('tutorialDone'))) this.startTutorial();
    this.forceTutorial = false;
  }

  private startTutorial() {
    this.tutorial?.dispose();
    this.tutorial = new Tutorial($('hud'), isTouch || document.body.classList.contains('has-touch'), (completed) => {
      store.set('tutorialDone', '1');
      this.tutorial = null;
      if (completed) {
        this.earn(100);
        this.audio.gate(true);
        this.hud.split('🎓 ¡TUTORIAL COMPLETADO! +100 CRÉDITOS', 'good');
      }
    });
  }

  /**
   * Retos encadenados (y obstáculos del cielo si se indica). En multijugador el reto
   * es del equipo: 'all' en vuelo libre, el color del equipo en batallas por equipos.
   */
  private startMissions(hz?: { mines: number; lasers: number }) {
    const f = this.flight;
    const room = this.room;
    let team = '';
    if (room) {
      const kind = this.battle?.config.kind;
      if (this.mode === 'free') team = 'all';
      else if (kind === 'teams') team = this.battle?.fighters.get(this.myId)?.team ?? 'A';
      else if (kind === 'coop' || kind === 'boss') team = 'A';
      else return;
    }
    this.missionTeam = team;
    this.missionT0 = this.time;
    const seed = () => Math.floor(Math.random() * 2 ** 31);
    this.missions = new Missions(this.scene, this.gen, {
      ring: (x3, label) => {
        this.stunts.trick(label, x3 ? 150 : 50);
        this.audio.ring();
        this.fx.sparks(this.flight.pos, null, x3 ? 50 : 24, 70);
        this.earn(x3 ? 6 : 2);
        Haptic.pickup();
        if (x3) this.hud.toast('⚡ ¡×3!', 700);
      },
      complete: (done, next, by) => this.onMissionComplete(done, next, by),
      toast: (t, ms) => this.hud.toast(t, ms),
      act: (a) => this.missionAct(a),
      blocked: (p) => {
        const sf = this.skyfun;
        if (!sf) return false;
        for (const dy of [0, RING_PROBE, -RING_PROBE]) {
          this.probe.set(p.x, p.y + dy, p.z);
          if (sf.collide(this.probe)) return true;
        }
        return false;
      },
    }, !!team);
    if (room && team) {
      const cur = room.missions[team];
      if (cur) this.missions.setState(cur);
      else room.ensureMission(team, makeMission(1, seed(), f.pos, f.yaw));
    } else this.missions.setState(makeMission(1, seed(), f.pos, f.yaw));
    $('mission').classList.toggle('team', !!team);
    if (hz) {
      this.hazards = new Hazards(this.scene, this.gen, {
        damage: (n, what, pos) => {
          if (!this.alive || this.invuln > 0) return;
          this.fx.explosion(pos, new THREE.Vector3(), 0.5);
          this.audio.damaged();
          this.rig.addShake(4);
          this.hud.toast(what, 900);
          this.takeDamage(n, undefined, true);
        },
      });
      this.hazards.baseMines = hz.mines;
      this.hazards.baseLasers = hz.lasers;
      this.hazards.keepClear = () => {
        const pts: THREE.Vector3[] = [];
        if (this.race) for (const g of this.race.course.gates) pts.push(g.pos);
        if (this.delivery) pts.push(this.delivery.target);
        return pts;
      };
    }
    const m = this.missions.state;
    if (m) setTimeout(() => this.missions?.state && this.hud.toast(`${MISSION_INFO[m.kind].icon} Reto ${m.lvl}: ${MISSION_INFO[m.kind].title}${team ? ' (de equipo)' : ''}`, 2400), 2600);
  }

  /** Acción de reto: local o transacción de equipo */
  private missionAct(a: MissionAction) {
    const m = this.missions;
    if (!m?.state) return;
    const f = this.flight;
    const me = { x: f.pos.x, y: f.pos.y, z: f.pos.z, yaw: f.yaw, name: this.pilotName() };
    if (this.room && this.missionTeam) this.room.missionAct(this.missionTeam, a, me);
    else {
      const n = advanceMission(m.state, a, me, Math.floor(Math.random() * 2 ** 31));
      if (n) m.setState(n);
    }
  }

  /** Reto superado (por mí o por el equipo): premio, evento y siguiente reto */
  private onMissionComplete(done: MissionNet, next: MissionNet, by: string | null) {
    const team = !!this.missionTeam;
    const mine = !team || by === this.pilotName();
    this.progress.add('missions');
    this.progress.max('missionLevel', next.lvl);
    this.stunts.trick(`Reto ${done.lvl}`, 150 + 100 * done.lvl);
    this.earn(20 + 15 * done.lvl);
    this.audio.gate(true);
    Haptic.gate();
    this.fx.sparks(this.flight.pos, null, 90, 110);
    this.rig.addShake(1.5);
    this.recorder.highlight(`Reto ${done.lvl}`);
    this.hud.split(`🏆 RETO ${done.lvl} SUPERADO${team ? (mine ? ' · ¡PARA EL EQUIPO!' : ` · ${(by ?? '').toUpperCase()}`) : ''}`, 'good');
    this.missionPop();
    const rw = rewardFor(done.lvl);
    setTimeout(() => this.applyMissionReward(rw), 1500);
    setTimeout(() => {
      if (!this.missions?.state) return;
      const i = MISSION_INFO[next.kind];
      this.hud.toast(`${i.icon} Nuevo reto · nivel ${next.lvl}: ${i.title}${this.hazards && next.lvl % 2 === 0 ? ' · ⚠️ más obstáculos en el cielo' : ''}`, 2800);
      this.missionPop();
    }, 3300);
  }

  private missionPop() {
    const el = $('mission');
    el.classList.add('pop');
    setTimeout(() => el.classList.remove('pop'), 500);
  }

  /** Evento que regala cada nivel superado */
  private applyMissionReward(rw: MissionReward) {
    if (this.screen !== 'playing' || !this.missions) return;
    const f = this.flight;
    switch (rw) {
      case 'frenzy':
        this.missions.frenzy = 20;
        this.hud.split('⚡ FRENESÍ: LOS AROS DEL RETO VALEN ×3 DURANTE 20 s', 'good');
        this.audio.boostRing();
        break;
      case 'birds':
        this.birds?.dispose();
        this.birds = new LightBirds(this.scene, f.pos);
        this.birdsT = 60;
        this.hud.split('🕊️ LAS AVES DE LUZ TE ESCOLTAN 60 s', 'good');
        this.audio.ring();
        break;
      case 'turbo':
        this.turbo = Math.max(this.turbo, 15);
        this.hud.split('🚀 TURBO INFINITO 15 s', 'good');
        this.audio.boostRing();
        break;
      case 'aurora':
        if (this.aurora) {
          this.earn(100);
          this.hud.split('🪙 +100 CRÉDITOS', 'good');
        } else {
          this.startAurora(60);
          this.hud.split('🌌 SE ENCIENDE LA AURORA', 'good');
        }
        break;
      case 'shield':
        this.applyPower('shield');
        break;
      case 'credits':
        this.earn(100);
        this.hud.split('🪙 +100 CRÉDITOS', 'good');
        this.audio.gate(true);
        break;
    }
  }

  /** Píldora del reto en pantalla (la descripción solo se despliega unos segundos) */
  private updateMissionHud() {
    const m = this.missions?.state;
    const on = !!m && this.screen === 'playing';
    show('mission', on);
    if (!on || !m) return;
    const M = this.missions!;
    if (m.lvl !== this.missionHudLvl) {
      this.missionHudLvl = m.lvl;
      this.missionInfoUntil = this.time + 3;
    }
    const i = MISSION_INFO[m.kind];
    $('mission-icon').textContent = i.icon;
    $('mission-title').textContent = i.title;
    $('mission-lvl').textContent = `Nv ${m.lvl}`;
    let prog = M.progressText();
    if (m.kind === 'slalom' && m.prog > 0 && M.slalomLeft < 99) prog += ` · ${Math.max(0, M.slalomLeft).toFixed(1)} s`;
    $('mission-prog').textContent = prog;
    $('mission-frenzy').textContent = M.frenzy > 0 ? `×3 ${Math.ceil(M.frenzy)}s` : '';
    $('mission-desc').textContent = i.desc(m) + (this.missionTeam ? ' · reto de equipo' : '');
    $('mission-bar').style.width = `${Math.min(100, (m.prog / m.goal) * 100)}%`;
    $('mission').classList.toggle('info', this.time < this.missionInfoUntil);
  }
  private missionHudLvl = 0;
  private missionInfoUntil = 0;

  /** Túneles de viento, globos, pasos imposibles, pájaros, rampas y piezas legendarias */
  private startSkyFun() {
    this.skyfun = new SkyFun(this.scene, this.gen, this.fx, {
      trick: (name, pts) => this.stunts.trick(name, pts),
      reward: (n) => this.earn(n),
      toast: (t, ms) => this.hud.toast(t, ms),
      big: (t) => this.hud.split(t, 'good'),
      sound: (k) => {
        if (k === 'pop') this.audio.hitMarker();
        else if (k === 'whoosh') this.audio.boostRing();
        else if (k === 'pickup') this.audio.ring();
        else if (k === 'win') this.audio.gate(true);
        else if (k === 'hit') this.audio.scrape();
        else this.audio.empty();
      },
      damage: (n) => this.takeDamage(n),
      sparks: (pos, n) => this.fx.sparks(pos, null, n, 60),
      stat: (k, v, max) => (max ? this.progress.max(k, v) : this.progress.add(k, v)),
      repair: () => {
        this.hp = this.maxHp;
      },
      refill: () => {
        this.guns.refill();
        this.missiles.addMissiles(1);
      },
      power: () => {
        const kinds: PowerKind[] = ['shield', 'turbo', 'damage', 'repair'];
        const k = kinds[Math.floor(Math.random() * kinds.length)];
        this.applyPower(k);
        return POWER_INFO[k].name;
      },
      rings: (n) => {
        Haptic.pickup();
        this.audio.ring();
        if (!this.room) this.ringCount += n;
        this.progress.add('rings', n);
        this.earn(5 * n);
      },
    });
  }

  /** Eventos dinámicos de la ciudad (vuelo libre en solitario) */
  private startCityEvents() {
    this.cityEvents = new CityEvents(this.scene, this.gen, this.fx, {
      toast: (t, ms) => this.hud.toast(t, ms),
      reward: (credits, completed) => {
        if (credits) this.earn(credits);
        if (completed) {
          this.progress.add('cityEvents');
          this.stunts.trick('Evento', 300);
          this.recorder.highlight('Evento completado');
        }
      },
      damage: (amount) => {
        if (!this.alive || this.invuln > 0) return;
        this.fx.hit(this.flight.pos, this.myTarget.vel);
        this.audio.damaged();
        this.rig.addShake(5);
        this.hud.toast('¡Rayo!', 900);
        this.takeDamage(amount, undefined, true);
      },
      weather: (kind) => {
        if (kind) {
          this.prevWeather = this.weather.kind;
          this.weather.set(kind);
        } else this.weather.set(this.prevWeather);
      },
      sound: (k) => {
        if (k === 'start') this.audio.countdown(true);
        else if (k === 'pickup') this.audio.ring();
        else if (k === 'thunder') this.audio.thunder(0.1);
        else if (k === 'win') this.audio.gate(true);
        else this.audio.empty();
      },
    });
  }

  /** Carrera contrarreloj (solo o multijugador) */
  startRace(def: CourseDef, gridIndex = 0, gridSize = 1, goAt?: number, daily?: string, custom?: Circuit) {
    this.audio.init();
    if (custom && custom.stage !== this.stage.id) this.loadStage(getStage(custom.stage));
    this.mode = 'race';
    this.courseDef = def;
    this.resetSession();
    this.playActionMusic();
    this.customCircuit = custom ?? null;
    this.isDaily = !!daily;
    this.dailyKey = daily ?? '';
    this.drones.setActive(false);
    this.rings.enabled = false;
    this.rings.respawnAll([]);
    this.powerups.setEnabled(false, []);
    const course = custom ? circuitCourse(custom) : buildCourse(this.gen, def);
    this.race = new Race(this.scene, course);
    if (this.settings.ghost && !this.room) {
      const g = loadGhost(course.id);
      if (g) {
        this.ghost = new GhostPlayer(this.scene, g);
        this.ghost.gridSlot = -1;
      }
      this.loadWorldGhost(course.id);
      this.loadRivals(course.id);
    }
    // Medallas: objetivos de este circuito
    const mt = medalTimes(course);
    setTimeout(() => {
      if (this.race?.course.id === course.id && !this.race.started) this.hud.toast(`🥇 ${formatTime(mt.gold)} · 🥈 ${formatTime(mt.silver)} · 🥉 ${formatTime(mt.bronze)}`, 3000);
    }, 600);
    this.ghostRec.reset();
    const right = new THREE.Vector3(Math.cos(course.start.yaw), 0, -Math.sin(course.start.yaw));
    const pos = course.start.pos.clone().addScaledVector(right, (gridIndex - (gridSize - 1) / 2) * 32);
    this.spawnAt(pos, course.start.yaw);
    this.chunks.warmup(pos.x, pos.z, 16);
    this.flight.frozen = true;
    this.goAt = goAt ?? this.now() + 3500;
    this.lastCountdown = -1;
    this.setScreen('playing');
    // Retos y obstáculos solo en solitario (en carrera multijugador, todos en igualdad)
    if (!this.room) this.startMissions({ mines: 3, lasers: 1 });
  }

  private clearGhosts() {
    this.wgToken++;
    this.ghost?.dispose();
    this.ghost = null;
    this.worldGhost?.dispose();
    this.worldGhost = null;
    for (const r of this.rivals) r.ghost.dispose();
    this.rivals = [];
  }

  /** Rivales del día (fantasmas de otros pilotos de la clasificación) */
  private loadRivals(id: string) {
    if (!firebase.enabled) return;
    const token = this.wgToken;
    const friends = this.friendList().map((f) => f.uid);
    const country = playerCountry();
    void (async () => {
      try {
        const uid = await firebase.uid();
        const mine = uid ? await firebase.bestOfFriends(id, [uid]) : null;
        const [ahead, nat, fr] = await Promise.all([
          firebase.rivalAhead(id, mine?.timeMs ?? null).catch(() => null),
          firebase.bestInCountry(id, country).catch(() => null),
          firebase.bestOfFriends(id, friends).catch(() => null),
        ]);
        const picks: { t: typeof ahead; label: string; accent: number; css: string }[] = [
          { t: ahead, label: 'Justo delante', accent: 0xb070ff, css: '#c08cff' },
          { t: nat, label: country ? `Mejor de ${countryName(country)}` : 'Mejor de tu país', accent: 0xff5a5a, css: '#ff7a7a' },
          { t: fr, label: 'Tu amigo', accent: 0x50e090, css: '#60f0a0' },
        ];
        const used = new Set<string>([uid ?? '']);
        for (const pk of picks) {
          const t = pk.t;
          if (!t || used.has(t.uid) || token !== this.wgToken || !this.race || this.race.course.id !== id) continue;
          used.add(t.uid);
          const g = await firebase.playerGhost(id, t.uid).catch(() => null);
          if (!g || token !== this.wgToken) continue;
          const data = JSON.parse(g.f) as GhostData;
          if (data.v !== 1 || !Array.isArray(data.f)) continue;
          const gh = new GhostPlayer(this.scene, data, pk.accent, 0x50506a);
          gh.gridSlot = this.rivals.length + 1;
          this.rivals.push({ ghost: gh, name: `${t.name} · ${formatTime(t.timeMs / 1000)}`, label: pk.label, color: pk.css });
        }
        if (this.rivals.length) this.hud.toast(`Rivales: ${this.rivals.map((r) => r.label.toLowerCase()).join(', ')}`, 2600);
      } catch (e) {
        console.warn('[rivales] no se pudieron cargar', e);
      }
    })();
  }

  /** Pilotos con los que has jugado en multijugador (tus «amigos») */
  private friendList(): { uid: string; name: string }[] {
    try {
      const l = JSON.parse(store.get('friends') ?? '[]') as { uid: string; name: string }[];
      return Array.isArray(l) ? l : [];
    } catch {
      return [];
    }
  }

  private rememberFriends() {
    const room = this.room;
    if (!room) return;
    const list = this.friendList().filter((f) => !room.players.has(f.uid));
    for (const [uid, p] of room.players) if (uid !== room.uid) list.unshift({ uid, name: p.name });
    store.set('friends', JSON.stringify(list.slice(0, 20)));
  }

  /** Fantasma del récord mundial (Firestore), en dorado */
  private loadWorldGhost(id: string) {
    if (!firebase.enabled) return;
    const token = ++this.wgToken;
    Promise.all([firebase.worldGhost(id), firebase.uid()])
      .then(([g, uid]) => {
        if (token !== this.wgToken || !g || !this.race || this.race.course.id !== id) return;
        if (g.uid === uid && this.ghost) return; // el récord es mío: ya está mi fantasma
        const data = JSON.parse(g.f) as GhostData;
        if (data.v !== 1 || !Array.isArray(data.f)) return;
        this.worldGhost = new GhostPlayer(this.scene, data, 0xffd040, 0xb08a30);
        this.worldGhost.gridSlot = -2;
        this.hud.toast(`Fantasma dorado: récord mundial de ${g.name} · ${formatTime(g.timeMs / 1000)}`, 2600);
      })
      .catch(() => undefined);
  }

  startDaily(variant: DailyVariant = this.dailyVariant) {
    this.dailyVariant = variant;
    store.set('dailyVariant', variant);
    const d = dailyChallenge(new Date(), variant);
    if (d.stage.id !== this.stage.id) this.loadStage(d.stage);
    this.startRace(d.def, 0, 1, undefined, d.key);
    this.hud.toast(`Desafío diario · ${variant === 'night' ? 'de noche' : 'de día'} · ${d.stage.name}`, 1800);
  }

  /** Racha de días seguidos completando el desafío diario */
  private bumpStreak() {
    let st = { last: '', n: 0 };
    try {
      st = { ...st, ...(JSON.parse(store.get('dailyStreak') ?? '{}') as typeof st) };
    } catch {
      /* nada */
    }
    const today = dayKey();
    const yesterday = dayKey(new Date(Date.now() - 86400000));
    if (st.last !== today) {
      st.n = st.last === yesterday ? st.n + 1 : 1;
      st.last = today;
      store.set('dailyStreak', JSON.stringify(st));
    }
    return st.n;
  }

  private streak() {
    try {
      const st = JSON.parse(store.get('dailyStreak') ?? '{}') as { last?: string; n?: number };
      const yesterday = dayKey(new Date(Date.now() - 86400000));
      return st.last === dayKey() || st.last === yesterday ? (st.n ?? 0) : 0;
    } catch {
      return 0;
    }
  }

  /** Mejor tiempo de hoy en el desafío (día, noche o el mejor de los dos) */
  private dailyBest(variant?: DailyVariant) {
    const daily = this.progress.p.daily;
    const day = daily[dailyChallenge(new Date(), 'day').key];
    const night = daily[dailyChallenge(new Date(), 'night').key];
    if (variant === 'day') return day;
    if (variant === 'night') return night;
    const both = [day, night].filter((x): x is number => x !== undefined);
    return both.length ? Math.min(...both) : undefined;
  }


  /** Vuelo libre multijugador */
  startCoopFree(gridIndex: number) {
    this.audio.init();
    this.mode = 'free';
    this.resetSession();
    this.drones.setActive(false);
    const pos = new THREE.Vector3(gridIndex * 40 - 60, this.safeAltitude(0, 0), 0);
    this.spawnAt(pos, 0);
    this.rings.respawnAll(this.chunks.loaded());
    this.powerups.setEnabled(true, this.chunks.loaded());
    for (const id of this.room?.rings ?? []) this.rings.takenByOther(id);
    this.startSkyFun();
    this.setScreen('playing');
    this.startMissions({ mines: 4, lasers: 1 });
    this.hud.toast('¡Vuelo en equipo!');
  }

  /** Mensajero urbano */
  startDelivery() {
    this.audio.init();
    this.mode = 'delivery';
    this.resetSession();
    this.playActionMusic();
    this.drones.setActive(false);
    this.spawnAt(new THREE.Vector3(0, this.safeAltitude(0, 0), 0), this.spawnYaw());
    this.rings.respawnAll(this.chunks.loaded());
    this.powerups.setEnabled(true, this.chunks.loaded());
    this.delivery = new Delivery(this.scene, this.gen);
    this.delivery.start(this.flight.pos);
    this.setScreen('playing');
    this.startMissions({ mines: 6, lasers: 2 });
    this.hud.toast('Atraviesa la esfera verde para recoger el paquete', 2400);
  }

  /** Misión de guerra (solo o en grupo: todos con el mismo reloj) */
  startWar(def: WarMission, gridIndex = 0, gridSize = 1, startAt?: number) {
    this.audio.init();
    if (def.stage !== this.stage.id) this.loadStage(getStage(def.stage));
    this.mode = 'war';
    this.pfWar = def;
    this.resetSession();
    this.playActionMusic();
    if (def.plane) {
      this.planeOverride = def.plane;
      this.applyLoadout();
    }
    this.drones.setActive(false);
    this.rings.enabled = false;
    this.rings.respawnAll([]);
    this.powerups.setEnabled(true, this.chunks.loaded());
    if (def.weather && this.settings.weather) this.weather.set(def.weather);
    this.warEnded = false;
    this.war = new WarOps(this.scene, this.gen, def, {
      damage: (n, what) => {
        if (!this.alive || this.invuln > 0) return;
        this.audio.damaged();
        this.rig.addShake(3);
        this.hud.toast(what, 900);
        this.takeDamage(n, undefined, true);
      },
      crash: (what) => {
        if (!this.alive || this.invuln > 0) return;
        this.hud.toast(what, 1500);
        this.destroy();
      },
      toast: (t, ms) => this.hud.toast(t, ms),
      big: (t, tone) => this.hud.split(t, tone ?? 'neutral'),
      sound: (k) => {
        if (k === 'boom') this.audio.explosion();
        else if (k === 'hit') this.audio.damaged();
        else if (k === 'drop' || k === 'pickup') this.audio.reload();
        else if (k === 'alarm') this.audio.warning();
        else if (k === 'win') this.audio.gate(true);
        else if (k === 'flak') this.audio.hitMarker();
      },
      explosion: (pos, scale) => {
        this.fx.explosion(pos, new THREE.Vector3(), scale);
        this.recorder.event('explosion', pos, scale);
      },
      claim: (id) => this.room?.claimRing(id),
      score: (name, pts) => {
        this.stunts.trick(name, pts);
        this.earn(Math.round(pts / 10));
      },
    });
    for (const id of this.room?.rings ?? []) if (id.startsWith('w_')) this.war.markDestroyed(id);
    const w = this.war;
    const yaw = w.startYaw;
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const pos = w.start.clone().addScaledVector(right, (gridIndex - (gridSize - 1) / 2) * 40);
    this.spawnAt(pos, yaw);
    this.chunks.warmup(pos.x, pos.z, 16);
    this.flight.frozen = true;
    // Unos segundos para leer la sesión informativa (se puede despegar antes en solitario)
    this.warGoAt = startAt ?? this.now() + WAR_BRIEF_MS;
    this.lastCountdown = -1;
    this.setScreen('playing');
    this.showWarBrief(def);
  }

  /** Sesión informativa: qué pasó de verdad, bandos, objetivo, resultado y tu avión */
  private showWarBrief(def: WarMission) {
    const front = WAR_FRONTS.find((x) => x.id === def.front);
    $('wb-front').textContent = front ? front.name : '';
    $('wb-title').textContent = def.title;
    $('wb-date').textContent = def.inspired ? `${def.date} · Inspirada en ${def.inspired}` : `${def.date} · Operación inventada`;
    const sides = $('wb-sides');
    sides.replaceChildren();
    if (def.sides) {
      const a = document.createElement('span');
      a.className = 'wb-a';
      a.textContent = def.sides[0];
      const vs = document.createElement('b');
      vs.textContent = 'contra';
      const b = document.createElement('span');
      b.className = 'wb-b';
      b.textContent = def.sides[1];
      sides.append(a, vs, b);
    }
    show('wb-sides', !!def.sides);
    $('wb-history').textContent = def.history;
    $('wb-goal').textContent = def.goal ?? '';
    $('wb-outcome').textContent = def.outcome ?? '';
    show('wb-real', !!(def.goal || def.outcome));
    $('wb-brief').textContent = def.brief;
    const pl = def.plane ? PLANES.find((x) => x.id === def.plane) : null;
    $('wb-plane').textContent = pl ? `✈️ Pilotas un ${pl.name} (${pl.country})` : `✈️ Pilotas tu ${this.progress.plane.name}`;
    $('btn-wb-go').textContent = this.room ? 'Entendido' : '¡Despegar!';
    show('war-brief', true);
  }

  private hideWarBrief() {
    show('war-brief', false);
  }

  private updateWar(dt: number) {
    const w = this.war!;
    const f = this.flight;
    const t = (this.now() - this.warGoAt) / 1000;
    // La sesión informativa se cierra sola al empezar la cuenta atrás
    if (!$('war-brief').classList.contains('hidden')) {
      const total = WAR_BRIEF_MS / 1000;
      $('wb-bar').style.width = `${Math.min(100, Math.max(0, (1 - (-t - 3) / (total - 3)) * 100))}%`;
      if (t > -3.2) this.hideWarBrief();
    }
    if (t < 0) {
      f.frozen = true;
      const left = Math.ceil(-t);
      if (left !== this.lastCountdown && left <= 3) {
        this.lastCountdown = left;
        this.hud.countdown(String(left));
        this.audio.countdown(false);
      }
    } else if (f.frozen && !this.paused) {
      f.frozen = false;
      this.hud.countdown('¡YA!', 900);
      this.audio.countdown(true);
    }
    w.update(dt, t, this.frameStart, f.pos, this.myTarget.vel, f.speedKmh, this.alive && !this.landed && t >= 0);
    const tl = Math.max(0, w.timeLeft);
    this.hud.battleScore(`${w.def.title} · ${w.objective()}`, `${Math.floor(tl / 60)}:${String(Math.floor(tl % 60)).padStart(2, '0')}`);
    if (w.state !== 'running' && !this.warEnded) {
      this.warEnded = true;
      if (w.state === 'won') this.hud.split(`🏅 ${w.reason.toUpperCase()}`, 'good');
      else this.hud.split(`❌ ${w.reason.toUpperCase()}`, 'bad');
      if (w.state === 'won' && this.alive) this.playVictory('¡MISIÓN CUMPLIDA!', () => this.finishWar());
      else setTimeout(() => this.finishWar(), 2600);
    }
  }

  /** Despegar ya (solo en solitario: en grupo manda el reloj de la sala) */
  private skipWarBrief() {
    this.hideWarBrief();
    if (!this.room && this.war && (this.now() - this.warGoAt) / 1000 < -3.2) this.warGoAt = this.now() + 3200;
  }

  private finishWar() {
    const w = this.war;
    if (!w || this.screen !== 'playing') return;
    this.screen = 'results';
    const won = w.state === 'won';
    const hpK = this.hp / Math.max(1, this.maxHp);
    const stars = won ? 1 + (w.timeLeft > w.def.time * 0.3 ? 1 : 0) + (hpK > 0.6 && this.alive ? 1 : 0) : 0;
    const key = warStarsKey(w.def.id);
    const prev = Number(store.get(key) ?? 0);
    if (stars > prev) {
      store.set(key, String(stars));
      this.earn(150 * (stars - prev));
    }
    if (won) this.progress.add('warWins');
    $('sum-title').textContent = won ? `¡Misión cumplida! · ${w.def.title}` : `Misión fallida · ${w.def.title}`;
    $('sum-big').textContent = won ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : '✕';
    $('sum-unit').textContent = won ? 'medallas' : '';
    const used = w.def.time - w.timeLeft;
    $('sum-rows').innerHTML = `<li><span>${won ? 'Resultado' : 'Motivo'}</span><b></b></li><li><span>Tiempo</span><b>${Math.floor(used / 60)}:${String(Math.floor(used % 60)).padStart(2, '0')}</b></li><li><span>Mejor</span><b>${'★'.repeat(Math.max(prev, stars)) || '—'}</b></li><li><span>Estilo</span><b>${this.stunts.total}</b></li>`;
    ($('sum-rows').querySelector('li b') as HTMLElement).textContent = w.reason;
    $('sum-credits').textContent = `+${this.sessionCredits} créditos`;
    show('btn-sum-replay', this.recorder.hasContent);
    $('btn-sum-retry').textContent = this.room ? 'Repetir con el grupo' : 'Repetir misión';
    show('btn-sum-retry', !this.room || this.room.isHost);
    $('btn-sum-menu').textContent = this.room ? 'Volver a la sala' : 'Menú principal';
    show('btn-sum-menu', !this.room || this.room.isHost);
    this.setScreen('results');
  }

  /** Oleadas: sobrevive y mejora tu avión entre oleadas */
  startWaves() {
    this.audio.init();
    this.mode = 'waves';
    this.resetSession();
    this.playActionMusic();
    this.drones.setActive(false);
    this.spawnAt(new THREE.Vector3(0, this.safeAltitude(0, 0), 0), this.spawnYaw());
    this.rings.respawnAll(this.chunks.loaded());
    this.powerups.setEnabled(true, this.chunks.loaded());
    this.setScreen('playing');
    this.nextWave();
  }

  private nextWave() {
    this.waveNo++;
    const plan = wavePlan(this.waveNo);
    for (const bot of this.bots) bot.dispose();
    this.bots = [];
    const f = this.flight;
    this.drones.spawnWave(plan.drones, f.pos, f.forward(), plan.droneHp);
    const specs = makeBotSpecs(plan.bots, () => null);
    for (const s of specs) {
      const bot = new Bot(s, this.scene, this.gen, this.fx, plan.botSkill);
      bot.spawn(f.pos.clone().setY(0), 1500);
      this.bots.push(bot);
    }
    this.hud.countdown(`Oleada ${this.waveNo}`, 1400);
    this.audio.countdown(true);
  }

  private updateWaves(dt: number) {
    if (this.waveChoosing) return;
    for (const bot of this.bots) {
      if (!bot.alive) {
        bot.update(dt, this.time, [], this.flight.pos, this.missiles, () => undefined);
        continue;
      }
      const crashed = bot.update(dt, this.time, this.alive ? [this.myTarget] : [], this.flight.pos, this.missiles, (t, dmg) => this.botHit(bot.spec.id, t, dmg));
      if (crashed) this.botCrash(bot.spec.id);
    }
    const left = this.drones.aliveCount + this.bots.filter((b) => b.alive).length;
    this.hud.battleScore(`Oleada ${this.waveNo} · quedan ${left}`, `${this.kills}✕`);
    if (left === 0 && this.alive) {
      this.progress.max('wavesBest', this.waveNo);
      this.earn(30 * this.waveNo);
      this.showUpgrades();
    }
    // Mejoras con efecto continuo
    const lv = this.waveLevels;
    if (lv.regen && this.alive) this.hp = Math.min(this.maxHp, this.hp + 2 * lv.regen * dt);
    if (lv.ammo) this.guns.reload(4 * lv.ammo * dt);
    if (lv.shield) {
      this.shieldPulseT += dt;
      if (this.shieldPulseT >= 20) {
        this.shieldPulseT = 0;
        this.shield = Math.max(this.shield, 4);
      }
    }
  }

  private showUpgrades() {
    this.waveChoosing = true;
    this.input.reset();
    const picks = pickUpgrades(this.waveLevels);
    $('up-title').textContent = `¡Oleada ${this.waveNo} superada!`;
    $('up-list').replaceChildren(
      ...picks.map((u) => {
        const b = document.createElement('button');
        b.className = 'up-card';
        const lvl = this.waveLevels[u.key] ?? 0;
        b.innerHTML = `<b></b><span></span><small>Nivel ${lvl + 1}/${u.max}</small>`;
        (b.querySelector('b') as HTMLElement).textContent = u.name;
        (b.querySelector('span') as HTMLElement).textContent = u.description;
        b.addEventListener('click', () => this.chooseUpgrade(u));
        return b;
      }),
    );
    show('upgrades', true);
  }

  private chooseUpgrade(u: WaveUpgrade) {
    const lv = (this.waveLevels[u.key] ?? 0) + 1;
    this.waveLevels[u.key] = lv;
    switch (u.key) {
      case 'armor':
        this.maxHp = Math.round(this.maxHp * 1.25);
        this.hp = this.maxHp;
        break;
      case 'missiles':
        this.missiles.max += 2;
        this.missiles.addMissiles(2);
        break;
      case 'speed':
        this.flight.speedMul *= 1.08;
        break;
      case 'ammo':
        this.guns.maxAmmo += 80;
        this.guns.refill();
        break;
    }
    this.applyWaveWeapon();
    show('upgrades', false);
    this.waveChoosing = false;
    this.timer.update();
    this.hud.toast(`${u.name} · nivel ${lv}`, 1400);
    this.nextWave();
  }

  /** Arma con las mejoras de oleadas (cadencia y puntería) */
  private applyWaveWeapon() {
    const base = this.progress.plane.weapon;
    const lv = this.waveLevels;
    this.guns.setWeapon({
      ...base,
      fireRate: base.fireRate * Math.pow(1.2, lv.rate ?? 0),
      cone: base.cone + 6 * (lv.aim ?? 0),
      lockRange: base.lockRange + 300 * (lv.aim ?? 0),
    });
  }

  /** Resumen final de Mensajero u Oleadas */
  private finishSummary() {
    this.screen = 'results';
    const d = this.delivery;
    if (this.mode === 'delivery' && d) {
      const key = 'best.delivery';
      const prev = Number(store.get(key) ?? 0);
      if (d.score > prev) store.set(key, String(d.score));
      $('sum-title').textContent = d.over ? '¡Se acabó el tiempo!' : 'Fin del reparto';
      $('sum-big').textContent = `${d.score}`;
      $('sum-unit').textContent = 'puntos';
      $('sum-rows').innerHTML = `<li><span>Entregas</span><b>${d.delivered}</b></li><li><span>Récord</span><b>${Math.max(prev, d.score)}</b></li><li><span>Estilo</span><b>${this.stunts.total}</b></li>`;
    } else {
      const key = 'best.waves';
      const prev = Number(store.get(key) ?? 0);
      const reached = Math.max(0, this.waveNo - (this.alive ? 0 : 1));
      if (reached > prev) store.set(key, String(reached));
      $('sum-title').textContent = 'Has caído';
      $('sum-big').textContent = `${reached}`;
      $('sum-unit').textContent = reached === 1 ? 'oleada superada' : 'oleadas superadas';
      $('sum-rows').innerHTML = `<li><span>Derribos</span><b>${this.kills}</b></li><li><span>Récord</span><b>${Math.max(prev, reached)} oleadas</b></li><li><span>Estilo</span><b>${this.stunts.total}</b></li>`;
    }
    $('sum-credits').textContent = `+${this.sessionCredits} créditos`;
    show('btn-sum-replay', this.recorder.hasContent);
    setTimeout(() => {
      if (this.screen === 'results' && !this.replaying) this.setScreen('results');
    }, 1300);
  }

  /** Batalla (solo contra bots o multijugador) */
  startBattle(config: BattleConfig, startAt?: number) {
    this.audio.init();
    this.mode = 'battle';
    this.battleConfig = config;
    this.resetSession();
    this.playActionMusic();
    this.drones.setActive(false);
    this.rings.enabled = false;
    this.rings.respawnAll([]);
    this.powerups.setEnabled(true, this.chunks.loaded());
    const myId = this.myId;
    const b = new Battle(config, myId);
    this.battle = b;
    const room = this.room;
    const humans: { id: string; name: string; team: Team | null; color: number }[] = [];
    const humanTeam = (t?: Team): Team | null => (config.kind === 'coop' || config.kind === 'boss' ? 'A' : config.kind === 'teams' ? (t ?? 'A') : null);
    if (room) {
      for (const [uid, p] of room.players) humans.push({ id: uid, name: uid === room.uid ? this.pilotName() : p.name, team: humanTeam(p.team), color: p.color });
    } else {
      humans.push({ id: myId, name: this.pilotName(), team: humanTeam('A'), color: this.progress.paint.accent });
    }
    for (const h of humans) b.add({ ...h, isBot: false });
    // Bots: equilibrar equipos
    let a = humans.filter((h) => h.team === 'A').length;
    let bb = humans.filter((h) => h.team === 'B').length;
    // Escuadrones (15 bots pedidos): rellenar hasta 8 contra 8 contando a los humanos
    const nBots = config.kind === 'teams' && config.bots >= 15 ? Math.max(0, 16 - humans.length) : config.bots;
    const specs = makeBotSpecs(nBots, () => {
      if (config.kind === 'boss') return 'A';
      if (config.kind !== 'coop' && config.kind !== 'teams') return null;
      if (config.kind === 'coop') return 'B';
      if (a <= bb) {
        a++;
        return 'A';
      }
      bb++;
      return 'B';
    });
    for (const s of specs) b.add({ id: s.id, name: s.name, team: s.team, color: s.team ? TEAM_COLORS[s.team] : s.color, isBot: true });
    // Solo simula los bots quien tiene la autoridad (en solitario o el anfitrión)
    if (!room || room.isHost) {
      for (const s of specs) {
        const bot = new Bot(s, this.scene, this.gen, this.fx, 0.65);
        bot.spawn(ARENA.clone().setY(0), 1400);
        this.bots.push(bot);
      }
    }
    this.goAt = startAt ?? this.now();
    // Semilla común a todos los jugadores (zona del Rey del cielo, quién la lleva al empezar)
    this.zoneSeed = room ? [...room.code].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 100000 + (room.meta?.round ?? 0) : Math.floor(Math.random() * 100000);
    if (config.kind === 'koth') this.zone = new KothZone(this.scene, this.gen);
    if (config.kind === 'royale') this.storm = new StormZone(this.scene, this.zoneSeed, config.timeLimit);
    if (config.kind === 'boss') this.startBoss(humans.length, config.bots);
    if (config.kind === 'tag') {
      const ids = [...b.fighters.keys()].sort();
      b.it = ids[Math.floor(hash2(this.zoneSeed, 1, 3) * ids.length)] ?? null;
      this.tagImmune = 3;
    }
    const pos = this.arenaSpawn();
    this.spawnAt(pos, Math.atan2(pos.x, pos.z));
    this.setScreen('playing');
    this.hud.toast(BATTLE_LABELS[config.kind], 1800);
    if (config.kind === 'tag') setTimeout(() => this.hud.toast(b.it === this.myId ? '¡La llevas tú! Toca a otro avión' : `La lleva ${b.fighters.get(b.it ?? '')?.name ?? '?'}: ¡huye!`, 2200), 1900);
    // Batallas por equipos: retos de equipo
    if (config.kind === 'teams' || config.kind === 'coop' || config.kind === 'boss') this.startMissions();
    this.syncMyScore();
  }

  /** Jefe final: crea el dirigible (lo simula el anfitrión o el juego en solitario) */
  private startBoss(humans: number, allies: number) {
    const boss = new Boss(this.scene, this.gen, this.fx, ARENA.clone(), 1 + 0.45 * (humans - 1) + 0.2 * allies);
    boss.authority = !this.room || this.room.isHost;
    this.bossWinAt = 0;
    boss.events = {
      onPartDestroyed: (kind, pos) => {
        this.audio.explosion();
        this.rig.addShake(pos.distanceTo(this.flight.pos) < 600 ? 5 : 2);
        this.recorder.event('explosion', pos, 1.3);
        this.hud.toast(kind === 'turret' ? '¡Torreta destruida!' : kind === 'engine' ? '¡Motor destruido!' : '¡Núcleo destruido!', 1300);
      },
      onPhase: (ph) => {
        this.hud.countdown(`Fase ${ph}`, 1300);
        this.hud.toast(PHASE_LABELS[ph], 2200);
        this.audio.countdown(true);
        if (ph === 2 && boss.authority) this.spawnEscorts(2 + Math.min(3, humans - 1));
      },
      onDefeated: () => {
        this.recorder.highlight('¡Portaaviones volante derribado!');
        this.hud.toast('¡EL DIRIGIBLE CAE!', 2500);
        this.audio.gate(true);
        this.bossWinAt = this.time + 4;
      },
    };
    this.boss = boss;
  }

  /** Fase 2 del jefe: cazas enemigos de escolta */
  private spawnEscorts(n: number) {
    const b = this.battle;
    const boss = this.boss;
    if (!b || !boss) return;
    const used = this.bots.length;
    const specs = makeBotSpecs(used + n, () => 'B').slice(used);
    for (const s of specs) {
      s.name = s.name.replace('Bot', 'Escolta');
      b.add({ id: s.id, name: s.name, team: 'B', color: TEAM_COLORS.B, isBot: true });
      const bot = new Bot(s, this.scene, this.gen, this.fx, 0.6);
      bot.spawn(boss.pos.clone().setY(0), 300);
      this.bots.push(bot);
    }
    this.hud.toast('¡Cazas de escolta en camino!', 1800);
  }

  /** Daño al dirigible (solo quien lo simula) */
  private damageBoss(partId: string, dmg: number, shooter: string) {
    const boss = this.boss;
    if (!boss) return;
    if (!boss.authority) return;
    const applied = boss.damage(partId, dmg);
    if (applied > 0 && this.battle && (shooter === this.myId || shooter.startsWith('bot'))) this.battle.addPoints(shooter, applied);
  }

  private updateBoss(dt: number) {
    const boss = this.boss!;
    // Si el anfitrión se va, el nuevo anfitrión pasa a simular el dirigible
    if (this.room && this.room.isHost && !boss.authority) boss.authority = true;
    const b = this.battle!;
    const enemies: Target[] = [];
    if (this.alive) enemies.push(this.myTarget);
    for (const t of this.remotes.targets()) if (t.alive && !t.id.startsWith('bot')) enemies.push(t);
    for (const bot of this.bots) if (bot.alive && bot.spec.team === 'A') enemies.push(bot.target);
    boss.update(dt, this.time, enemies, this.missiles, (t, dmg) => this.botHit('botboss', t, dmg));
    if (this.bossWinAt && this.time >= this.bossWinAt) b.bossOutcome = 'win';
    this.hud.bossBar(`Portaaviones volante · ${boss.phaseLabel()}`, boss.defeated ? 0 : boss.phaseHealth());
    // Choque contra el casco
    if (this.alive && this.invuln <= 0 && boss.hits(this.flight.pos)) {
      this.destroy();
      this.hud.toast('¡Te has estrellado contra el portaaviones volante!', 2000);
    }
  }

  /** Supervivencia: la tormenta se cierra y hace daño fuera de la zona */
  private stormHurtT = 0;
  private updateStorm(dt: number) {
    const st = this.storm!;
    const b = this.battle!;
    const t = Math.max(0, b.elapsed);
    st.update(t, this.time);
    const dps = st.damageAt(t);
    const out = st.outside(this.flight.pos);
    if (this.alive && out > 0 && !b.finished) {
      this.hp -= dps * dt;
      this.stormHurtT -= dt;
      if (this.stormHurtT <= 0) {
        this.stormHurtT = 0.8;
        this.hud.damageFlash();
        Haptic.hitTaken();
      }
      if (this.hp <= 0) {
        this.destroy();
        this.hud.toast('La tormenta te ha derribado', 2000);
      }
    }
    for (const bot of this.bots) {
      if (!bot.alive || st.outside(bot.flight.pos) <= 0) continue;
      bot.hp -= dps * dt;
      if (bot.hp <= 0) this.botCrash(bot.spec.id);
    }
    const left = b.survivors.length;
    const grace = st.graceLeft(t);
    if (!this.alive) return;
    if (out > 0) this.hud.banner(`¡FUERA DE LA ZONA! −${Math.round(dps)}/s · sigue la flecha violeta`, 'bad');
    else if (grace > 0) this.hud.banner(`La tormenta empieza a cerrarse en ${Math.ceil(grace)} s · quedan ${left}`, 'info');
    else this.hud.banner(`Zona segura ${Math.round(st.radius)} m · quedan ${left}`, out > -200 ? 'warn' : 'info');
  }

  // ---------------------------------------------------------------- Espectador
  private startSpectating() {
    this.spectating = null;
    this.nextSpectate();
  }

  private stopSpectating() {
    if (!this.spectating && $('spectate').classList.contains('hidden')) return;
    this.spectating = null;
    this.hud.spectate(null);
    this.rig.snap();
  }

  /** Pasa al siguiente avión vivo */
  private nextSpectate() {
    const list = [...this.remotes.targets(), ...this.bots.map((x) => x.target)].filter((t) => t.alive);
    if (!list.length) {
      this.spectating = null;
      this.hud.spectate('nadie en pie');
      return;
    }
    const i = list.findIndex((t) => t.id === this.spectating);
    const next = list[(i + 1) % list.length];
    this.spectating = next.id;
    this.hud.spectate(this.pilotInfo(next.id).name);
    this.rig.snap();
  }

  /** Vuelo del avión al que se sigue como espectador */
  private spectateFlight(): Flight | null {
    if (!this.spectating) return null;
    const bot = this.bots.find((x) => x.spec.id === this.spectating);
    if (bot?.alive) return bot.flight;
    const r = this.remotes.get(this.spectating);
    if (r?.alive && r.buffer.length) return r.flight;
    this.nextSpectate();
    return null;
  }

  private arenaSpawn() {
    const a = Math.random() * Math.PI * 2;
    const r = 900 + Math.random() * 500;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    return new THREE.Vector3(x, this.safeAltitude(x, z), z);
  }

  private endBattle() {
    for (const bot of this.bots) bot.dispose();
    this.bots = [];
    this.battle = null;
    this.hud.battleScore(null);
    if (this.room?.isHost) void this.room.clearBots();
    this.storm?.dispose();
    this.storm = null;
    if (this.boss) {
      this.boss.dispose();
      this.boss = null;
      if (this.room?.isHost) this.room.sendBoss(null);
    }
    this.hud.bossBar(null);
  }

  private now() {
    return this.room ? this.room.gameNow() : performance.now();
  }

  // ================================================================ Pantallas
  private setScreen(s: Screen) {
    this.screen = s;
    resetOverlayStack();
    if (s === 'menu' || s === 'lobby') this.audio.stopMusic();
    show('menu', s === 'menu');
    show('crash', false);
    show('race-results', s === 'results' && this.mode === 'race');
    show('battle-results', s === 'results' && this.mode === 'battle');
    show('summary', s === 'results' && (this.mode === 'delivery' || this.mode === 'waves' || this.mode === 'war'));
    show('lobby', s === 'lobby');
    show('pause', false);
    this.paused = false;
    this.hud.show(s === 'playing' || s === 'crashed' || s === 'results');
    // Ningún cartel de cuenta atrás («3, 2, 1, ¡YA!», «Vuelta 2»…) sobrevive a un cambio de pantalla
    this.hud.countdown(null);
    if (s !== 'playing') this.input.reset();
    void this.pwa.keepAwake(s === 'playing');
    if (s === 'menu' || s === 'lobby') {
      this.rig.mode = 'chase';
      this.hud.setCockpit(false);
      this.hud.setTimer(null);
      this.hud.countdown(null);
      this.hud.offRoute(false);
      this.hud.medalTarget(null);
      this.hud.missileWarning(false);
      this.drones.setActive(false);
      this.race?.dispose();
      this.race = null;
      this.clearGhosts();
      this.endBattle();
      this.endModes();
      this.flight.frozen = false;
      this.weather.set('clear');
      if (!this.rings.enabled) {
        this.rings.enabled = true;
        this.rings.respawnAll(this.chunks.loaded());
      }
      if (!this.alive) this.spawnAt(new THREE.Vector3(0, this.safeAltitude(0, 0), 0), Math.random() * 6);
      if (s === 'menu') this.refreshMenu();
    }
    $('btn-stage').classList.toggle('hidden', this.mode !== 'free' || !!this.room);
    show('btn-chat', !!this.room && s === 'playing');
    show('btn-talk', !!this.room && s === 'playing');
    if (s !== 'playing') this.toggleChat(false);
    if (s === 'menu' && this.cloud.enabled) void this.cloud.save(this.pilotName(), () => this.progress.flush(), false);
    if (s === 'playing' && this.mode !== 'hover') $('keys-hint').textContent = this.keysHint();
    if (s === 'playing') this.flashKeysHint();
    this.updateViewButton();
    this.layoutControls();
  }

  /** Chuleta de teclas del modo actual: Espacio es siempre turbo, y solo se listan las teclas que sirven aquí */
  private keysHint() {
    const m = this.mode;
    const parts = ['W/S/A/D vuelo', 'Espacio turbo', 'B freno', 'F/clic disparo'];
    if (m === 'battle' || m === 'war' || m === 'waves' || m === 'free') parts.push('Q/clic dcho. misil (con objetivo FIJADO)', 'G bengalas');
    if (m === 'free' || m === 'delivery') parts.push('E subir');
    parts.push('C vista', 'P pausa');
    if (this.room) parts.push('T chat', 'V hablar');
    if (m === 'editor') parts.push('H hito');
    return parts.join(' · ');
  }

  private pauseStart = 0;
  /**
   * Pausa. En multijugador la pausa es de toda la sala: se pide a la sala y el estado
   * llega a todos por applyRoomPause (también a quien la ha pedido).
   */
  setPaused(p: boolean) {
    if (this.screen !== 'playing') return;
    if (this.room) {
      const room = this.room;
      if (p) {
        // Se para al momento en esta pantalla; la sala lo confirma para todos
        this.localPause = true;
        this.applyRoomPause({ by: room.uid, n: this.pilotName(), at: room.serverNow() });
        void room.setPause().then((ok) => {
          if (!ok && this.paused) {
            $('pause-note').textContent = 'No se pudo pausar para toda la sala: Firebase la rechaza (publica las reglas con «npm run deploy»). Tu avión está quieto y protegido.';
            show('pause-note', true);
          }
        });
      } else if (room.pause) void room.resume();
      else this.applyRoomPause(null);
      return;
    }
    if (p && !this.paused) {
      this.pauseStart = performance.now();
    } else if (!p && this.paused) {
      // En solitario la pausa detiene también los relojes (batalla, cuenta atrás de carrera)
      this.goAt += performance.now() - this.pauseStart;
    }
    this.paused = p;
    this.showPauseMenu(p, null);
  }

  /** Pausa local en una sala (mientras llega la confirmación o si Firebase la rechaza) */
  private localPause = false;

  /** Pausa común de la sala (la pone o la quita cualquier jugador) */
  private applyRoomPause(st: PauseState | null) {
    const room = this.room;
    if (!room) return;
    if (st) {
      if (this.screen !== 'playing') return;
      if (this.paused) {
        // ya en pausa (local): actualizar el aviso con quién la ha puesto
        $('pause-note').textContent = st.by === room.uid ? 'Has pausado la partida para todos.' : `${st.n} ha pausado la partida para todos.`;
        show('pause-note', true);
        return;
      }
      this.paused = true;
      this.pauseStart = performance.now();
      this.toggleChat(false);
      this.showPauseMenu(true, st.by === room.uid ? 'Has pausado la partida para todos.' : `${st.n} ha pausado la partida para todos.`);
      if (st.by !== room.uid) this.audio.countdown(false);
    } else if (this.paused) {
      // Si la pausa era solo local (aún sin confirmar), la sala vacía no la quita
      if (this.localPause && !room.pause && st === null && this.pauseConfirmPending()) return;
      this.paused = false;
      this.localPause = false;
      this.showPauseMenu(false, null);
      if (this.screen === 'playing') this.hud.toast('¡Seguimos!', 1000);
    }
  }

  /** ¿La pausa local acaba de pedirse y la sala aún no la ha confirmado? */
  private pauseConfirmPending() {
    return performance.now() - this.pauseStart < 4000;
  }

  private showPauseMenu(p: boolean, note: string | null) {
    show('pause', p);
    if (p) this.audio.engine(0, 0, false); // silencio: el motor no seguía sonando en pausa
    $('pause-note').textContent = note ?? '';
    show('pause-note', !!note);
    $('btn-leave-room').classList.toggle('hidden', !this.room);
    $('btn-room-lobby').classList.toggle('hidden', !this.room?.isHost);
    $('btn-pause-menu').classList.toggle('hidden', !!this.room);
    $('btn-restart').classList.toggle('hidden', !!this.room);
    $('btn-pause-replay').classList.toggle('hidden', !!this.room || !this.recorder.hasContent);
    this.input.reset();
    void this.pwa.keepAwake(!p);
    if (!p) this.timer.update();
  }

  cycleCamera() {
    // En la carrera a ras de suelo solo tiene sentido la cámara de persecución
    if (this.hover) return;
    if (this.screen !== 'playing' || this.paused || this.replaying) return;
    const i = CAMERA_MODES.indexOf(this.rig.mode);
    this.rig.mode = CAMERA_MODES[(i + 1) % CAMERA_MODES.length];
    this.rig.snap();
    this.hud.setCockpit(this.rig.mode === 'cockpit');
    this.hud.toast(`Vista: ${CAMERA_LABELS[this.rig.mode]}`);
    this.updateViewButton();
    this.layoutControls();
  }

  private updateViewButton() {
    $('btn-view').textContent = `Vista: ${CAMERA_LABELS[this.rig.mode]}`;
  }

  private layoutControls() {
    applyControlLayout(this.settings.controls, this.rig.mode === 'cockpit' ? this.hud.panelH || 170 : 0);
  }

  // ================================================================ Daños
  // ------------------------------------------------------------ Respuesta al derribar
  private killStreak = 0;
  private killStreakT = 0;

  /** «+puntos» flotando donde cayó el enemigo y rachas de derribos (doble, triple…) */
  private killFeedback(pos: THREE.Vector3 | null, pts: number) {
    this.killStreak = this.time - this.killStreakT < 7 ? this.killStreak + 1 : 1;
    this.killStreakT = this.time;
    let bonus = 0;
    if (this.killStreak >= 2) {
      const names = ['', '', 'DOBLE DERRIBO', 'TRIPLE DERRIBO', 'CUÁDRUPLE DERRIBO'];
      const label = names[this.killStreak] ?? `¡RACHA ×${this.killStreak}!`;
      bonus = 50 * this.killStreak;
      this.hud.split(`🔥 ${label} · +${bonus}`, 'good');
      this.stunts.trick(label.charAt(0) + label.slice(1).toLowerCase(), bonus);
      this.audio.gate(true);
    }
    if (pos) this.floatText(pos, `+${pts + bonus}`, this.killStreak >= 2 ? '#ffc040' : '#ffe08a');
  }

  /** Texto que sube y se desvanece sobre un punto del mundo */
  private floatText(pos: THREE.Vector3, text: string, color: string) {
    const v = pos.clone().project(this.camera);
    if (v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) return;
    const el = document.createElement('div');
    el.className = 'float-pts';
    el.textContent = text;
    el.style.color = color;
    el.style.left = `${((v.x + 1) / 2) * window.innerWidth}px`;
    el.style.top = `${((1 - v.y) / 2) * (window.innerHeight - this.hud.panelH)}px`;
    $('hud').append(el);
    setTimeout(() => el.remove(), 1300);
  }

  /** Compañeros humanos que pueden rescatarme (y a los que puedo rescatar) */
  private teamMates(): string[] {
    const room = this.room;
    if (!room) return [];
    const ids = [...room.players.keys()].filter((u) => u !== room.uid);
    const kind = this.battle?.config.kind;
    if (this.mode === 'war' || (this.mode === 'free' && !this.battle)) return ids;
    if (kind === 'coop' || kind === 'boss') return ids;
    if (kind === 'teams' && this.battle) {
      const my = this.battle.teamOf(this.myId);
      return ids.filter((u) => this.battle!.teamOf(u) === my);
    }
    return [];
  }

  /** Rescate: pasar cerca (45 m) y despacio (< 520 km/h) de un compañero en paracaídas */
  private updateRescue(dt: number) {
    this.rescueHintT = Math.max(0, this.rescueHintT - dt);
    const f = this.flight;
    for (const c of [...this.chutes.list]) {
      if (!c.rescuable) continue;
      // Si ya ha reaparecido (después de verlo caído), fuera el paracaídas
      const rt = this.remotes.get(c.owner)?.target;
      if (rt && !rt.alive) c.sawDead = true;
      if (rt?.alive && c.sawDead && c.t > 2) {
        this.chutes.remove(c.owner);
        continue;
      }
      if (!this.alive) continue;
      const d = c.pos.distanceTo(f.pos);
      if (d < 45 && f.speedKmh < 520) {
        this.room?.sendEvent(c.owner, 'resc', 0);
        this.chutes.remove(c.owner);
        this.earn(40);
        this.stunts.trick('Rescate', 300);
        this.hud.split(`⛑️ ¡HAS RESCATADO A ${c.name.toUpperCase()}!`, 'good');
        this.audio.gate(true);
        Haptic.pickup();
      } else if (d < 90 && this.rescueHintT <= 0) {
        this.rescueHintT = 3;
        this.hud.toast(f.speedKmh >= 520 ? 'Frena (menos de 520 km/h) para recogerlo' : 'Más cerca para recogerlo', 1500);
      }
    }
  }

  // ------------------------------------------------------------ Final cinematográfico
  private victory: { t: number; then: () => void; ang: number } | null = null;

  /** Victoria: cámara lenta girando alrededor del avión y rótulo grande; luego, resultados */
  private playVictory(title: string, then: () => void) {
    if (this.victory) return;
    this.victory = { t: 3.6, then, ang: -0.6 };
    this.invuln = 99;
    $('victory-title').textContent = title;
    show('victory', true);
    this.audio.gate(true);
    Haptic.gate();
  }

  private updateVictory(dt: number) {
    const v = this.victory!;
    v.t -= dt;
    v.ang += dt * 0.55;
    const f = this.flight;
    const cam = this.camera;
    // Pasada: la cámara gira por delante y a un lado del avión, mirándolo
    const fwd = f.forward(new THREE.Vector3());
    const side = new THREE.Vector3(Math.cos(f.yaw), 0, -Math.sin(f.yaw));
    const r = 30;
    cam.position.copy(f.pos).addScaledVector(fwd, Math.cos(v.ang) * r).addScaledVector(side, Math.sin(v.ang) * r).add(new THREE.Vector3(0, 7, 0));
    cam.up.set(0, 1, 0);
    cam.lookAt(f.pos);
    if (v.t <= 0 || this.screen !== 'playing') {
      show('victory', false);
      this.victory = null;
      this.rig.snap();
      v.then();
    }
  }

  /** Choque con un coche volador */
  private onTrafficHit(pos: THREE.Vector3) {
    if (this.invuln > 0) return;
    this.fx.sparks(pos, null, 40, 80);
    this.audio.scrape();
    this.rig.addShake(4);
    Haptic.scrape();
    this.hud.toast('¡Cuidado con el tráfico aéreo!', 1200);
    this.takeDamage(18);
  }

  /** Daño recibido (balas, misiles, choques) */
  private takeDamage(amount: number, killer?: string, weapon = false) {
    if (!this.alive || this.invuln > 0 || this.paused || this.landed) return;
    if (weapon && this.shield > 0) {
      for (let i = 0; i < 6; i++) this.fx.shieldSpark(this.flight.pos);
      return;
    }
    this.hp -= amount;
    this.hud.damageFlash();
    Haptic.hitTaken();
    if (this.hp <= 0) this.destroy(killer);
  }

  /** Explosión del avión propio */
  private destroy(killer?: string) {
    if (!this.alive || (this.paused && this.room) || this.landed) return;
    this.alive = false;
    this.myTarget.alive = false;
    this.hp = 0;
    this.audio.explosion();
    this.audio.engine(0, 0, false);
    Haptic.explosion();
    const vel = this.flight.forward().multiplyScalar(this.flight.speed);
    this.fx.explosion(this.flight.pos, vel, 1.2);
    this.recorder.event('explosion', this.flight.pos, 1.2);
    this.jet.group.visible = false;
    this.rig.addShake(6);
    this.hud.warning(false);
    this.hud.missileWarning(false);
    this.progress.add('deaths');
    this.killStreak = 0;
    // Eyección: el piloto sale en paracaídas (en equipo, los compañeros lo pueden rescatar)
    this.chutes.add('me', this.pilotName(), this.flight.pos.clone().add(new THREE.Vector3(0, 3, 0)), false, 0);
    const mates = this.teamMates();
    for (const u of mates) this.room?.sendEvent(u, 'eject', 0);
    const kn = killer ? this.pilotInfo(killer).name : null;
    this.hud.split(kn && kn !== '?' ? `💥 TE HA DERRIBADO ${kn.toUpperCase()}` : '💥 TE HAS ESTRELLADO', 'bad');
    if (this.rig.mode === 'cockpit') {
      this.rig.mode = 'chase';
      this.hud.setCockpit(false);
      this.rig.snap();
      this.layoutControls();
    }
    // Créditos del derribo
    if (this.battle) {
      this.battle.kill(killer ?? null, this.myId);
      const kName = killer ? (this.battle.fighters.get(killer)?.name ?? '?') : null;
      this.hud.killfeed(kName ? `${kName} ✕ ${this.pilotName()}` : `${this.pilotName()} se estrelló`);
      this.syncMyScore();
    }
    if (killer && this.room) {
      if (killer.startsWith('bot')) {
        if (this.room.isHost) this.syncBotScores();
        else this.room.sendEvent(this.room.meta!.host, 'kill', 1, killer);
      } else this.room.sendEvent(killer, 'kill', 1);
    }
    this.sendNetState(true);

    this.stunts.crash();
    if (this.mode === 'waves') {
      this.finishSummary();
    } else if (this.mode === 'free' && !this.room) {
      this.screen = 'crashed';
      this.crashTimer = 0;
      this.fillCrashPanel();
    } else if (this.battle?.config.kind === 'royale') {
      // Supervivencia: una sola vida → espectador
      this.respawnTimer = Infinity;
      this.hud.banner(null);
      setTimeout(() => {
        if (this.battle?.config.kind === 'royale' && !this.alive && this.screen === 'playing') {
          this.startSpectating();
          this.hud.toast('Has caído. Modo espectador', 2000);
        }
      }, 1500);
    } else if (this.teamMates().length && this.mode !== 'race') {
      // Con compañeros: unos segundos para que te rescaten
      this.respawnTimer = RESCUE_WAIT;
      this.hud.toast(`Te has eyectado: un compañero puede rescatarte (reapareces en ${RESCUE_WAIT} s)`, 3000);
    } else {
      this.respawnTimer = RESPAWN_TIME;
      this.hud.toast(this.mode === 'race' ? 'Reapareces en el último hito…' : 'Reapareciendo…', 2000);
    }
  }

  private respawn() {
    if (this.race) {
      const p = this.race.respawnPoint();
      this.spawnAt(p.pos, p.yaw);
    } else if (this.battle) {
      const p = this.arenaSpawn();
      this.spawnAt(p, Math.atan2(p.x, p.z));
    } else if (this.war?.respawnPoint()) {
      const r = this.war.respawnPoint()!;
      this.spawnAt(r.pos, r.yaw);
    } else {
      const p = this.flight.pos.clone();
      p.y = Math.max(p.y + 150, this.safeAltitude(p.x, p.z));
      this.spawnAt(p, this.flight.yaw);
    }
    this.guns.reload(this.guns.maxAmmo / 2);
  }

  /** Choque contra el escenario: leve (rozadura) o fuerte (explosión) */
  private impact(normal: THREE.Vector3, box: Box | null, push?: THREE.Vector3) {
    const f = this.flight;
    const v = f.forward().multiplyScalar(f.speed);
    const into = -v.dot(normal);
    // Contra el suelo o una azotea: depende del ángulo. Un roce o un golpe con poco ángulo
    // solo hace daño (y deja el avión ardiendo y echando humo un rato)
    if (normal.y > 0.5 && !push) {
      const angle = THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(into / Math.max(1, f.speed), 0, 1)));
      if (angle > 32) {
        this.destroy();
        return;
      }
      const dmg = 5 + angle * 1.4;
      if (this.hp - dmg <= 0 && angle >= 12) {
        this.destroy();
        return;
      }
      this.hp = Math.max(angle < 12 ? 6 : 1, this.hp - dmg);
      this.burnT = Math.max(this.burnT, 6 + angle * 1.3);
      this.smokeT = Math.max(this.smokeT, 90 + angle * 4);
      // Rebote hacia arriba conservando casi toda la velocidad
      v.y = Math.abs(v.y) * 0.35 + 8;
      v.multiplyScalar(angle < 12 ? 0.9 : 0.75);
      f.setVelocity(v);
      f.pos.y = (box ? box.y0 + box.h : 0) + 4;
      f.stun = angle < 12 ? 0.4 : 0.8;
      this.stunts.crash();
      this.fx.scrape(f.pos, normal);
      this.fx.sparks(f.pos, normal, 40, 60);
      this.recorder.event('scrape', f.pos);
      this.recorder.highlight('Por los pelos');
      this.audio.scrape();
      Haptic.scrape();
      this.rig.addShake(angle < 12 ? 3 : 6);
      this.hud.damageFlash();
      this.hud.toast(angle < 12 ? '¡Has rozado el suelo!' : '¡Golpe contra el suelo! El avión está ardiendo', 1300);
      return;
    }
    const dmg = 8 + into * 0.6;
    if (into > HARD_IMPACT || this.hp - dmg <= 0) {
      this.destroy();
      return;
    }
    this.hp -= dmg;
    v.addScaledVector(normal, Math.max(into, 8) * 1.6);
    v.multiplyScalar(0.72);
    f.setVelocity(v);
    if (push) {
      f.pos.copy(push);
    } else if (box && normal.y < -0.5) {
      // Golpe por debajo de un arco o losa: empujar hacia abajo
      f.pos.y = box.y0 - 4;
    } else if (box && normal.y < 0.5) {
      if (normal.x < -0.5) f.pos.x = box.x0 - 4;
      else if (normal.x > 0.5) f.pos.x = box.x1 + 4;
      else if (normal.z < -0.5) f.pos.z = box.z0 - 4;
      else if (normal.z > 0.5) f.pos.z = box.z1 + 4;
    } else {
      f.pos.y = (box ? box.y0 + box.h : 0) + 4;
    }
    f.stun = 0.9;
    this.stunts.crash();
    this.fx.scrape(f.pos, normal);
    this.recorder.event('scrape', f.pos);
    this.recorder.highlight('Por los pelos');
    this.audio.scrape();
    Haptic.scrape();
    this.rig.addShake(3);
    this.hud.damageFlash();
    this.hud.toast('¡Rozadura!', 900);
    this.progress.add('scrapes');
  }

  /** Devuelve true si ha habido colisión (y la gestiona) */
  private checkCollision(): boolean {
    const f = this.flight;
    const fwd = f.forward(new THREE.Vector3());
    const right = new THREE.Vector3(Math.cos(f.yaw), 0, -Math.sin(f.yaw));
    const tilt = Math.sin(f.roll) * 6;
    const pts = [
      f.pos.clone(),
      f.pos.clone().addScaledVector(fwd, 9),
      f.pos.clone().addScaledVector(right, 6).setY(f.pos.y - tilt),
      f.pos.clone().addScaledVector(right, -6).setY(f.pos.y + tilt),
    ];
    for (const p of pts) {
      if (p.y < 1.2) {
        this.impact(new THREE.Vector3(0, 1, 0), null);
        return true;
      }
      const rockHit = this.rockGrace > 0 ? null : this.skyfun?.collide(p);
      if (rockHit) {
        this.impact(rockHit.normal, null, rockHit.push);
        return true;
      }
      const box = this.gen.solidAt(p.x, p.y, p.z);
      if (box) {
        const prev = this.prevPos;
        const n = new THREE.Vector3();
        if (prev.y >= box.y0 + box.h - 1) n.set(0, 1, 0);
        else if (box.y0 > 0 && prev.y <= box.y0 + 1) n.set(0, -1, 0);
        else if (prev.x < box.x0) n.set(-1, 0, 0);
        else if (prev.x > box.x1) n.set(1, 0, 0);
        else if (prev.z < box.z0) n.set(0, 0, -1);
        else if (prev.z > box.z1) n.set(0, 0, 1);
        else n.set(0, 1, 0);
        this.impact(n, box);
        return true;
      }
    }
    return false;
  }

  /** Choques entre aviones (cada cliente gestiona su propio avión) */
  private checkPlayerCollisions() {
    if (!this.alive || this.bumpCooldown > 0 || this.invuln > 0) return;
    const myVel = this.myTarget.vel;
    const others: Target[] = [...this.remotes.targets(), ...this.bots.map((b) => b.target)];
    for (const t of others) {
      if (!t.alive) continue;
      const d = this.flight.pos.distanceTo(t.pos);
      if (d > 15) continue;
      const n = new THREE.Vector3().subVectors(this.flight.pos, t.pos).normalize();
      const closing = -new THREE.Vector3().subVectors(myVel, t.vel).dot(n);
      const isBot = t.id.startsWith('bot');
      if (closing > HARD_BUMP) {
        if (this.room && !isBot) this.room.sendEvent(t.id, 'crash', closing);
        if (isBot) this.botCrash(t.id);
        this.destroy();
      } else {
        if (this.room && !isBot) this.room.sendEvent(t.id, 'bump', Math.max(0, closing));
        this.bump(n);
      }
      return;
    }
  }

  private bump(n: THREE.Vector3) {
    if (this.bumpCooldown > 0 || !this.alive) return;
    this.bumpCooldown = 1.2;
    const f = this.flight;
    const v = f.forward().multiplyScalar(f.speed).addScaledVector(n, 40).multiplyScalar(0.75);
    f.setVelocity(v);
    f.pos.addScaledVector(n, 6);
    f.stun = 1.3;
    this.fx.scrape(f.pos, n);
    this.audio.scrape();
    Haptic.bump();
    this.rig.addShake(3);
    this.hud.toast('¡Choque!', 900);
    this.takeDamage(10);
  }

  // ================================================================ Combate
  /** Lista de objetivos enemigos para mis armas */
  private enemyTargets(): Target[] {
    if (this.war) return this.war.targets();
    if (this.mode === 'waves') return [...this.drones.list, ...this.bots.map((b) => b.target)];
    if (this.battle?.config.kind === 'tag') return [];
    if (this.battle) {
      const b = this.battle;
      const list: Target[] = [...this.remotes.targets(), ...this.bots.map((x) => x.target)];
      const enemies = list.filter((t) => b.enemies(this.myId, t.id));
      return this.boss ? [...enemies, ...this.boss.targets()] : enemies;
    }
    // Vuelo libre en equipo: sin fuego amigo (pero sí a los globos)
    const fun = this.skyfun?.targets() ?? [];
    if (this.room) return fun;
    const evt = [...(this.cityEvents?.targets() ?? []), ...fun];
    return this.drones.active ? [...this.drones.list, ...evt] : evt;
  }

  private gunContext(firing: boolean) {
    return {
      firing,
      pos: this.flight.pos,
      quat: this.jet.group.quaternion,
      vel: this.myTarget.vel,
      targets: this.enemyTargets(),
      aimAssist: this.settings.aimAssist,
      onHit: (t: Target, _p: THREE.Vector3, dmg: number) => this.onMyHit(t, dmg, false),
      onShot: () => {
        Haptic.shot();
        if (this.shotSoundTimer <= 0) {
          this.audio.shot();
          this.shotSoundTimer = 0.07;
        }
      },
      onEmpty: () => {
        this.audio.empty();
        this.hud.toast('Sin munición: busca un hito, anillo o recompensa', 1600);
      },
    };
  }

  /** Mis balas o misiles han alcanzado a t */
  private onMyHit(t: Target, dmg: number, missile: boolean) {
    this.audio.hitMarker();
    if (missile) {
      this.progress.add('missileHits');
      this.recorder.highlight('Impacto de misil');
    }
    if (t.id.startsWith('boss-')) {
      this.hud.hitMarker(false);
      if (this.boss?.authority) this.damageBoss(t.id, dmg, this.myId);
      else if (this.room?.meta) {
        this.room.sendEvent(this.room.meta.host, 'bhit', dmg, `bot:${t.id}`);
        this.battle?.addPoints(this.myId, dmg);
      }
      return;
    }
    if (t.id.startsWith('w_')) {
      const destroyed = this.war?.hit(t.id, dmg) ?? false;
      this.hud.hitMarker(destroyed);
      if (destroyed) {
        this.kills++;
        this.guns.reload(20);
        this.recorder.highlight('Objetivo destruido');
        this.killFeedback(t.pos, 150);
      }
      return;
    }
    if (t.id.startsWith('bal-')) {
      this.hud.hitMarker(this.skyfun?.hitBalloon(t.id) ?? false);
      return;
    }
    if (t.id.startsWith('evt-')) {
      const destroyed = this.cityEvents?.damage(t.id, dmg) ?? false;
      this.hud.hitMarker(destroyed);
      if (destroyed) {
        this.kills++;
        this.audio.explosion();
        this.earn(20);
        this.stunts.trick('Saqueador abatido', 120);
        this.hud.toast('¡Saqueador abatido!', 1000);
      }
      return;
    }
    if (t.id.startsWith('drone-')) {
      const destroyed = this.drones.damage(t.id, dmg);
      this.hud.hitMarker(destroyed);
      if (destroyed) {
        this.kills++;
        this.fx.explosion(t.pos, t.vel, 0.8);
        this.recorder.event('explosion', t.pos, 0.8);
        this.recorder.highlight('Dron derribado');
        this.audio.explosion();
        this.guns.reload(15);
        this.progress.add('drones');
        this.earn(15);
        this.stunts.trick('Dron derribado', 80);
        this.killFeedback(t.pos, 80);
        if (this.waveLevels.vampire) this.hp = Math.min(this.maxHp, this.hp + 15 * this.waveLevels.vampire);
        this.hud.toast(`¡Dron derribado! · ${this.kills}`);
      }
      return;
    }
    if (t.id.startsWith('bot')) {
      const local = this.bots.find((b) => b.spec.id === t.id);
      if (local) this.damageBot(local, dmg, this.myId);
      else if (this.room?.meta) this.room.sendEvent(this.room.meta.host, 'bhit', dmg, t.id);
      this.hud.hitMarker(false);
      return;
    }
    if (this.room) {
      this.room.sendEvent(t.id, 'hit', dmg);
      this.hud.hitMarker(false);
    }
  }

  /** Daño a un bot simulado localmente */
  private damageBot(bot: Bot, dmg: number, shooter: string) {
    if (!bot.alive) return;
    bot.hp -= dmg;
    if (bot.hp > 0) return;
    bot.kill();
    this.chutes.add(bot.spec.id, bot.spec.name, bot.flight.pos.clone(), false, 1 + (bot.spec.id.length % 3));
    this.fx.explosion(bot.flight.pos, bot.target.vel, 1);
    this.recorder.event('explosion', bot.flight.pos, 1);
    this.audio.explosion();
    const b = this.battle;
    if (!b) {
      if (shooter === this.myId) this.onMyKill(bot.spec.name, bot.flight.pos);
      return;
    }
    b.kill(shooter, bot.spec.id);
    const sName = b.fighters.get(shooter)?.name ?? '?';
    this.hud.killfeed(`${sName} ✕ ${bot.spec.name}`, shooter === this.myId);
    if (shooter === this.myId) this.onMyKill(bot.spec.name, bot.flight.pos);
    else if (this.room && !shooter.startsWith('bot')) this.room.sendEvent(shooter, 'kill', 1, bot.spec.id);
    this.syncBotScores();
  }

  private botCrash(id: string) {
    const bot = this.bots.find((b) => b.spec.id === id);
    if (!bot || !bot.alive) return;
    bot.kill();
    this.fx.explosion(bot.flight.pos, bot.target.vel, 1);
    this.battle?.kill(null, id);
    if (this.battle) this.hud.killfeed(`💀 ${bot.spec.name} se ha estrellado`);
    this.syncBotScores();
  }

  private onMyKill(victim: string, pos?: THREE.Vector3) {
    this.kills++;
    this.stunts.trick('Derribo', 150);
    this.killFeedback(pos ?? null, 150);
    if (this.waveLevels.vampire) this.hp = Math.min(this.maxHp, this.hp + 15 * this.waveLevels.vampire);
    this.audio.ring();
    this.hud.hitMarker(true);
    this.hud.toast(`¡Has derribado a ${victim}!`, 1800);
    this.recorder.highlight(`Derribo: ${victim}`);
    this.progress.add('kills');
    this.earn(40);
    if (this.battle) this.progress.max('bestStreak', this.battle.streak);
    this.syncMyScore();
  }

  private syncMyScore() {
    if (!this.room || !this.battle) return;
    const me = this.battle.me;
    if (me) this.room.setScore(this.myId, this.battle.syncValue(this.myId), me.deaths);
  }

  private syncBotScores() {
    if (!this.room?.isHost || !this.battle) return;
    for (const bot of this.bots) {
      const f = this.battle.fighters.get(bot.spec.id);
      if (f) this.room.setScore(bot.spec.id, this.battle.syncValue(bot.spec.id), f.deaths);
    }
  }

  fireMissile() {
    if (this.screen !== 'playing' || !this.alive || this.paused || this.flight.frozen || this.mode === 'race') return;
    const lock = this.guns.lock;
    if (!lock || this.guns.lockStrength < 1) {
      // Explica cómo se fija: no hay botón, basta con apuntar con el morro
      if (lock) this.hud.toast('Fijando… mantén el objetivo en el recuadro', 1100);
      else this.hud.toast(isTouch ? 'Apunta con el morro a un enemigo hasta que su recuadro diga FIJADO y el botón Misil se ponga rojo' : 'Apunta con el morro a un enemigo hasta que su recuadro diga FIJADO; luego Q o clic derecho', 2600);
      this.audio.empty();
      return;
    }
    if (this.missiles.count <= 0) {
      this.audio.empty();
      this.hud.toast('Sin misiles: recoge una recompensa de munición', 1400);
      return;
    }
    this.missiles.launch(this.flight.pos, this.jet.group.quaternion, this.myTarget.vel, lock, 'me', this.myId);
    this.audio.boostRing();
    Haptic.shot();
    this.hud.toast('¡Misil fuera!', 800);
    if (this.room && !lock.id.startsWith('bot')) this.room.sendEvent(lock.id, 'mlaunch', 0);
  }

  fireFlares() {
    if (this.screen !== 'playing' || !this.alive || this.paused) return;
    if (this.missiles.deployFlares(this.flight.pos, this.myTarget.vel)) {
      this.audio.reload();
      Haptic.pickup();
      this.sendNetState(true);
    } else this.hud.toast('Bengalas recargándose', 900);
  }

  private missileContext() {
    return {
      me: this.myTarget,
      hasFlares: (t: Target) => (t.id === this.myId ? this.missiles.myFlareWindow > 0 : !!t.flares),
      onHit: (m: { owner: MissileOwner; shooterId: string }, t: Target) => {
        this.recorder.event('explosion', t.pos, 0.6);
        if (m.owner === 'me') this.onMyHit(t, MISSILE_DAMAGE * this.guns.damageMul, true);
        else if (m.owner === 'bot') this.botHit(m.shooterId, t, MISSILE_DAMAGE);
        // 'remote': solo visual, el daño llega por evento
      },
      onDecoyed: (m: { owner: MissileOwner; target: Target | null }) => {
        if (m.target?.id === this.myId && this.missiles.myFlareWindow > 0) {
          this.progress.add('flaresDodged');
          this.stunts.trick('Esquiva', 200);
          this.hud.toast('¡Misil esquivado!', 1200);
        }
      },
    };
  }

  /** Un bot (simulado aquí) alcanza a t */
  private botHit(botId: string, t: Target, dmg: number) {
    if (t.id.startsWith('boss-')) this.damageBoss(t.id, dmg, botId);
    else if (t.id === this.myId) this.takeDamage(dmg, botId, true);
    else if (t.id.startsWith('bot')) {
      const victim = this.bots.find((b) => b.spec.id === t.id);
      if (victim) this.damageBot(victim, dmg, botId);
    } else if (this.room) this.room.sendEvent(t.id, 'hit', dmg, botId);
  }

  private applyPower(kind: PowerKind) {
    const info = POWER_INFO[kind];
    this.audio.boostRing();
    Haptic.pickup();
    this.progress.add('powerups');
    this.earn(3);
    switch (kind) {
      case 'shield':
        this.shield = info.duration;
        break;
      case 'ammo':
        this.guns.refill();
        this.missiles.addMissiles(2);
        break;
      case 'repair':
        this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.5);
        break;
      case 'turbo':
        this.turbo = info.duration;
        this.flight.burst = info.duration;
        break;
      case 'damage':
        this.doubleDamage = info.duration;
        break;
    }
    this.hud.toast(info.name, 1300);
  }

  private earn(n: number) {
    this.sessionCredits += n;
    this.progress.credit(n, '');
  }

  private onNetEvent(e: NetEvent) {
    // Rasante GP: un disparo de otro jugador daña mi nave (más lenta y con humo, nunca se destruye)
    if (this.hover && e.type === 'hit') {
      const me = this.hover.me;
      me.dmg = Math.min(0.75, me.dmg + e.v / 100);
      this.rig.addShake(0.5);
      this.audio.damaged();
      this.hud.toast(`💥 ¡${this.room?.players.get(e.from)?.name ?? 'Alguien'} te ha dado!`, 1000);
      return;
    }
    const room = this.room;
    const from = room?.players.get(e.from)?.name ?? 'Alguien';
    const other = this.remotes.get(e.from)?.target;
    switch (e.type) {
      case 'eject':
        // Un compañero se ha eyectado: su paracaídas aparece donde cayó
        if (other) {
          this.chutes.add(e.from, from, other.pos.clone(), true, 2);
          if (this.screen === 'playing') this.hud.toast(`⛑️ ${from} se ha eyectado: pasa cerca y despacio para rescatarlo`, 2600);
        }
        return;
      case 'resc':
        // Me han rescatado: vuelvo al aire junto a quien me ha recogido
        if (!this.alive && this.screen === 'playing') {
          const r = other?.pos;
          if (r) {
            const yaw = other ? Math.atan2(-other.vel.x, -other.vel.z) : this.flight.yaw;
            this.spawnAt(r.clone().add(new THREE.Vector3(0, 30, 0)), yaw);
          } else this.respawn();
          this.respawnTimer = 0;
          this.hud.split(`⛑️ ¡${from.toUpperCase()} TE HA RESCATADO!`, 'good');
          this.audio.gate(true);
        }
        return;
      case 'hit':
        if (!this.alive || this.invuln > 0 || this.paused) return;
        this.audio.damaged();
        this.fx.hit(this.flight.pos, this.myTarget.vel);
        this.takeDamage(e.v, e.b ?? e.from, true);
        if (!this.alive) this.hud.toast(`Te ha derribado ${e.b === 'botboss' ? 'el portaaviones volante' : e.b ? (this.battle?.fighters.get(e.b)?.name ?? 'un bot') : from}`, 2200);
        break;
      case 'bump':
        if (other) this.bump(new THREE.Vector3().subVectors(this.flight.pos, other.pos).normalize());
        break;
      case 'crash':
        if (this.alive) {
          this.destroy();
          this.hud.toast(`Colisión con ${from}`, 2000);
        }
        break;
      case 'kill':
        if (room?.isHost && e.b) {
          // Un bot mío ha derribado a e.from
          this.battle?.kill(e.b, e.from);
          this.hud.killfeed(`${this.battle?.fighters.get(e.b)?.name ?? 'Bot'} ✕ ${from}`);
          this.syncBotScores();
        } else {
          const victim = e.b ? (this.battle?.fighters.get(e.b)?.name ?? 'un bot') : from;
          if (this.battle) this.battle.kill(this.myId, e.b ?? e.from);
          this.hud.killfeed(`${this.pilotName()} ✕ ${victim}`, true);
          this.onMyKill(victim, this.remotes.targets().find((t) => t.id === e.from)?.pos);
        }
        break;
      case 'bhit': {
        if (e.b?.startsWith('bot:boss-')) {
          this.damageBoss(e.b.slice(4), e.v, e.from);
          break;
        }
        const bot = this.bots.find((b) => b.spec.id === e.b);
        if (bot) this.damageBot(bot, e.v, e.from);
        break;
      }
      case 'chat': {
        const p = room?.players.get(e.from);
        const i = Math.max(0, Math.min(QUICK_CHAT.length - 1, Math.round(e.v)));
        this.hud.chat(p?.name ?? 'Piloto', hex(p?.color ?? 0xffffff), `${CHAT_ICONS[i]} ${QUICK_CHAT[i]}`);
        this.audio.hitMarker();
        break;
      }
      case 'mlaunch': {
        const shooter = this.remotes.get(e.from);
        if (shooter && this.alive) {
          this.missiles.launch(shooter.target.pos, shooter.quat, shooter.target.vel, this.myTarget, 'remote', e.from);
        }
        break;
      }
    }
  }

  private sendNetState(force = false) {
    if (!this.room) return;
    if (!force && this.netTimer > 0) return;
    this.netTimer = 1 / NET_RATE;
    const f = this.flight;
    const playing = this.screen === 'playing' || this.screen === 'results';
    this.room.sendState({
      x: f.pos.x,
      y: f.pos.y,
      z: f.pos.z,
      yaw: f.yaw,
      pitch: f.pitch,
      roll: f.roll,
      s: f.speed,
      f: this.lastInput.fire && this.alive && this.guns.ammo > 0 ? 1 : 0,
      hp: (this.hp / this.maxHp) * 100,
      a: this.alive && playing ? 1 : 0,
      fl: this.missiles.myFlareWindow > 0 ? 1 : 0,
      sm: this.inFormation > 0 ? 1 : 0,
    });
    if (this.room.isHost && this.boss && this.screen === 'playing') this.room.sendBoss(this.boss.netState());
    if (this.room.isHost && this.bots.length) {
      this.room.sendBots(
        this.bots.map((b) => ({
          x: b.flight.pos.x,
          y: b.flight.pos.y,
          z: b.flight.pos.z,
          yaw: b.flight.yaw,
          pitch: b.flight.pitch,
          roll: b.flight.roll,
          s: b.flight.speed,
          f: b.firing ? 1 : 0,
          hp: b.hp,
          a: b.alive ? 1 : 0,
          n: b.spec.name,
          c: b.spec.color,
          tm: b.spec.team ?? undefined,
        })),
      );
    }
  }

  // ================================================================ Bucle
  private fpsN = 0;
  private fpsT = 0;
  /** Medidor de FPS: media de cada medio segundo, en verde/amarillo/rojo */
  private keysHintTimer = 0;
  /** La chuleta de teclas solo se ve 3 s al empezar a volar (en pantalla molesta) */
  private flashKeysHint() {
    const el = $('keys-hint');
    el.classList.remove('gone');
    clearTimeout(this.keysHintTimer);
    this.keysHintTimer = window.setTimeout(() => el.classList.add('gone'), 3000);
  }

  private updateFps(rawDt: number) {
    if (!this.settings.fps) return;
    this.fpsN++;
    this.fpsT += rawDt;
    if (this.fpsT < 0.5) return;
    const fps = Math.round(this.fpsN / this.fpsT);
    this.fpsN = 0;
    this.fpsT = 0;
    const el = $('fps-meter');
    el.textContent = `${fps} FPS`;
    el.dataset.level = fps >= 50 ? 'good' : fps >= 30 ? 'ok' : 'bad';
  }

  private frame() {
    this.timer.update();
    const rawDt = this.timer.getDelta();
    const dt = Math.min(rawDt, 0.05);
    this.updateFps(rawDt);
    if (this.settings.quality === 'auto' && this.screen === 'playing' && !this.paused && !this.replaying) this.autoQ.sample(rawDt);
    this.time += dt;
    this.netTimer -= dt;

    if (this.replaying) {
      this.replayer.update(dt, this.time);
      this.fx.update(dt);
      this.guns.update(dt, this.gunContext(false));
      this.chunks.update(this.replayer.subject.x, this.replayer.subject.z);
      this.far.update(this.replayer.subject);
      this.sky.update(this.camera);
    this.stageAurora?.update(this.time, this.camera, 1);
      this.stageAurora?.update(this.time, this.camera, 1);
      this.weather.update(dt, this.camera, new THREE.Vector3());
      this.render(dt);
      return;
    }

    // Final cinematográfico: cámara lenta mientras dura
    if (this.screen === 'playing' && !this.paused && !this.waveChoosing) this.updatePlaying(this.victory ? dt * 0.35 : dt);
    else if (this.screen === 'menu' || this.screen === 'lobby') this.updateMenu(dt);
    else if (this.screen === 'crashed') {
      this.crashTimer += dt;
      if (this.crashTimer > 1.4) show('crash', true);
    } else if (this.screen === 'results') {
      this.updateAutopilot(dt);
    }

    if (this.room) {
      this.remotes.update(dt, this.room.serverNow(), this.time, this.guns, this.fx);
      if (this.hover) for (const p of this.remotes.map.values()) p.jet.group.visible = false;
      for (const p of this.remotes.map.values()) {
        const on = p.target.flares === true;
        if (on && !this.remoteFlares.has(p.uid)) this.missiles.cosmeticFlares(p.target.pos, p.target.vel);
        if (on) this.remoteFlares.add(p.uid);
        else this.remoteFlares.delete(p.uid);
        if (p.smoke && p.alive && Math.random() < 0.7) this.fx.formationSmoke(p.target.pos, p.target.vel.clone().normalize().negate(), p.info.color);
      }
      if (this.screen === 'lobby' || this.screen === 'results') this.sendNetState();
    }

    const frozen = this.paused || this.waveChoosing;
    if (!frozen) this.chutes.update(dt, (x, z) => this.gen.heightAt(x, z));
    if (this.traffic && !frozen) {
      const playing = this.screen === 'playing' && this.alive && !this.landed;
      this.traffic.update(this.now() / 1000, this.screen === 'playing' ? this.flight.pos : this.camera.position, playing ? (pos) => this.onTrafficHit(pos) : undefined, dt);
    }
    if (!frozen) {
      this.fx.update(dt);
      this.drones.update(dt, this.flight.pos, this.flight.forward(), this.time);
      if (this.screen !== 'playing') this.guns.update(dt, this.gunContext(false));
      if (this.screen !== 'playing') this.missiles.update(dt, this.missileContext());
      const speedFactor = THREE.MathUtils.clamp((this.flight.speedKmh - CRUISE_KMH) / (BOOST_KMH - CRUISE_KMH), 0, 1);
      const spec = this.screen === 'playing' ? this.spectateFlight() : null;
      if (spec) this.rig.update(dt, spec, 0);
      else this.rig.update(this.alive ? dt : dt * 0.15, this.flight, this.alive ? speedFactor : 0);
      if (this.victory) this.updateVictory(dt);
    }
    this.chatCooldown -= dt;
    this.jet.update(this.flight, this.time);
    if (!(this.screen === 'playing' && this.invuln > 0)) this.jet.group.visible = this.alive && this.rig.mode !== 'cockpit';
    this.contrails.setVisible(this.rig.mode !== 'cockpit');
    if (this.alive && !frozen) this.fx.damageTrail(this.flight.pos, this.hp / this.maxHp, dt, true);
    // Fuego y humo tras un golpe: se van apagando con los minutos
    if (this.alive && !frozen && (this.burnT > 0 || this.smokeT > 0)) {
      this.burnT = Math.max(0, this.burnT - dt);
      this.smokeT = Math.max(0, this.smokeT - dt);
      const back = this.flight.forward().multiplyScalar(-4).add(this.flight.pos);
      this.fx.wreckTrail(back, Math.min(1, this.burnT / 10), Math.min(1, this.smokeT / 120), dt);
    }
    if (this.alive && this.shield > 0 && !frozen) this.fx.shieldSpark(this.flight.pos);

    const focus = (this.spectating && this.spectateFlight()?.pos) || this.flight.pos;
    if (this.stream) this.updateOpenWorld(focus);
    this.chunks.update(focus.x, focus.z);
    this.far.update(focus);
    this.sky.update(this.camera);
    if (!frozen) {
      const turb = this.weather.update(dt, this.camera, this.myTarget.vel);
      if (this.screen === 'playing' && this.alive && !this.flight.frozen) {
        this.flight.roll += turb.roll;
        this.flight.pitch += turb.pitch;
      }
    }
    this.sun.position.copy(this.flight.pos).add(new THREE.Vector3(...this.stage.sun.dir).multiplyScalar(100));
    this.sun.target.position.copy(this.flight.pos);
    this.sun.target.updateMatrixWorld();
    show('loading', this.chunks.loadingCount >= (this.stream ? 90 : 30) && this.screen === 'playing');

    this.lastHudDt = frozen ? 0 : dt;
    if (this.screen === 'playing' || this.screen === 'crashed' || this.screen === 'results') this.updateHud();
    else {
      this.arrow.update(this.flight.pos, 0, null, false);
      this.trail.update(dt, null);
    }

    this.render(dt);
  }

  private render(dt: number) {
    // Estilo cómic: materiales con luz en escalones (fuera de VR, como el resto del estilo)
    this.toonMats.update(dt, this.settings.toon && !this.xr.active);
    if (this.xr.active) {
      // En VR, sin postprocesado (brillo y estilo píxel no funcionan en estéreo) y desde la cabina
      this.updateXR(dt);
      this.renderer.render(this.scene, this.camera);
      this.xr.afterRender();
      return;
    }
    if (this.gfx.bloom || this.settings.pixel || this.settings.toon) this.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
  }

  /** VR: mandos, vibración, avisos en el panel y botón en la pantalla previa */
  private setupXR() {
    const xr = this.xr;
    this.input.xrPad = () => xr.read();
    this.input.onXRExit = () => xr.exit();
    // Los avisos de la pantalla también salen en el panel de la cabina
    const toast = this.hud.toast.bind(this.hud);
    this.hud.toast = (text: string, ms?: number) => {
      if (xr.active) xr.message(text);
      toast(text, ms);
    };
    const split = this.hud.split.bind(this.hud);
    this.hud.split = (html: string, kind: 'good' | 'bad' | 'neutral') => {
      if (xr.active) xr.message(html);
      split(html, kind);
    };
    const countdown = this.hud.countdown.bind(this.hud);
    this.hud.countdown = (text: string | null, hideMs = 0) => {
      if (xr.active && text) xr.message(text);
      countdown(text, hideMs);
    };
    xr.onChange = (active) => {
      show('btn-vr', xr.supported);
      hapticHook.pulse = active ? (ms) => xr.pulse(ms) : null;
      if (!active) {
        this.jet.group.visible = this.alive;
        this.rig.snap();
        // Al salir de las gafas en plena partida, pausa (el menú de pausa está en la pantalla)
        if (this.screen === 'playing' && !this.paused && !document.getElementById('hover-end') && !this.hoverDone) this.setPaused(true);
      }
    };
    $('btn-vr').addEventListener('click', () => {
      // La sesión de VR hay que pedirla en el mismo toque
      void xr.enter();
      this.launchPreflight();
    });
  }

  /** Coloca al piloto en la cabina y actualiza el panel del marcador */
  private updateXR(dt: number) {
    const f = this.flight;
    const hv = this.hover;
    this.jet.group.visible = false;
    if (hv) {
      // Rasante GP: justo encima de la nave, con la pista (también en los loops)
      this.xr.place(f.pos, f.pitch, f.yaw, f.roll, 0.55, 0.2, 1);
      const st = hv.standings();
      const me = hv.me;
      this.xr.updateHud(dt, { big: `${st.indexOf(me) + 1}º/${st.length}`, small: `Vuelta ${Math.min(hv.laps, me.lap + 1)}/${hv.laps} · ${Math.round(f.speedKmh)} km/h`, bar: me.energy });
    } else {
      this.xr.place(f.pos, f.pitch, f.yaw, f.roll, 1.6, 4.5);
      this.xr.updateHud(dt, { big: `${Math.round(f.speedKmh)} km/h`, small: `Altitud ${Math.round(f.pos.y)} m`, bar: this.hp / this.maxHp });
    }
  }

  /** Descarga el mapa real del escenario y rehace el mundo cuando llega */
  private fetchRealMap(stage: Stage) {
    const id = stage.real!;
    // Capa que tapa los menús mientras se descarga (así nadie empieza una partida sin el mapa)
    const ov = document.createElement('div');
    ov.className = 'real-loading';
    ov.innerHTML = `<b>Descargando ${stage.name}…</b><small>Mapa real de OpenStreetMap · solo la primera vez</small>`;
    document.body.append(ov);
    const done = () => ov.remove();
    loadRealMap(id).then(
      (m) => {
        done();
        if (this.stage !== stage || this.gen.real) return;
        this.gen.setReal(m);
        this.chunks.reset();
        // Si el avión ha quedado dentro del relieve, subirlo
        const f = this.flight;
        const floor = this.gen.maxHeightNear(f.pos.x, f.pos.z, 200) + 120;
        if (f.pos.y < floor) f.pos.y = floor;
        this.rig.snap();
        this.hud.toast(`${stage.name} lista`, 1500);
        this.showRealCredit();
      },
      (e) => {
        done();
        this.hud.toast(`No se pudo cargar el mapa: ${(e as Error).message}`, 4000);
      },
    );
  }

  /** Mundo abierto: pide datos, ajusta lo lejos que se ve (según la altura) y la niebla */
  private updateOpenWorld(focus: THREE.Vector3) {
    const sw = this.stream!;
    sw.detail = this.cruise < 1.6;
    // Zonas con detalle algo más allá de los trozos dibujados (llegan antes de verse)
    sw.detailRadius = (this.viewRadius() + 2.5) * 320;
    this.updatePlaceLabel(sw, focus);
    sw.update(focus.x, focus.z, performance.now());
    // Estado de las descargas (para saber qué falla si no se ve el mapa)
    this.openDiagT -= 1 / 60;
    if (this.openDiagT <= 0) {
      this.openDiagT = 1;
      const d = sw.diag;
      const st = sw.stats;
      let el = document.getElementById('open-status');
      if (!el) {
        el = document.createElement('div');
        el.id = 'open-status';
        document.body.append(el);
      }
      el.hidden = this.screen !== 'playing';
      el.textContent = `Mapa: ${st.regions} zonas con detalle · ${st.coarse} teselas lejanas · OSM ✓${d.osmOk} ✗${d.osmFail} · relieve ✓${d.demOk} ✗${d.demFail} · ${(d.regionMs / 1000).toFixed(1)} s/zona${st.loading ? ' · cargando…' : ''}`;
      if (d.err && (d.osmFail + d.demFail) % 5 === 1 && this.openErrShown !== d.osmFail + d.demFail) {
        this.openErrShown = d.osmFail + d.demFail;
        this.hud.toast(`⚠ No llegan datos del mapa (${d.err})`, 4000);
      }
    }
    const alt = Math.max(0, focus.y - Math.max(0, sw.ground(focus.x, focus.z)));
    const far = THREE.MathUtils.clamp(9000 + focus.y * 22, 9000, 140000);
    const near = THREE.MathUtils.clamp(alt / 500, 1, 6);
    const cam = this.camera;
    if (Math.abs(cam.far - far) > far * 0.05 || Math.abs(cam.near - near) > 0.3) {
      cam.far = far;
      cam.near = near;
      cam.updateProjectionMatrix();
    }
    const fog = this.scene.fog as THREE.FogExp2;
    fog.density = this.stage.fogDensity * (1400 / (1400 + focus.y));
    // En crucero no se generan trozos con detalle
    const r = this.cruise > 1.6 ? 1 : this.viewRadius();
    this.chunks.setRadius(r);
  }

  /** Planificador del mundo abierto: salida y destino (o al azar, sin destino) */
  private openPlanner(stage: Stage, then: () => void) {
    document.getElementById('open-planner')?.remove();
    const ov = document.createElement('div');
    ov.id = 'open-planner';
    ov.className = 'overlay';
    const opts = (withNone: string) =>
      `<option value="">${withNone}</option>` +
      (['Europa', 'América'] as const)
        .map((a) => `<optgroup label="${a}">${WORLD_CITIES.filter((c) => c.area === a).map((c) => `<option value="${c.name}">${c.name}</option>`).join('')}</optgroup>`)
        .join('');
    ov.innerHTML = `<div class="panel">
      <div class="menu-head"><h2>Planifica tu vuelo</h2><button class="icon-close" data-x aria-label="Cerrar">✕</button></div>
      <p class="muted left">Elige desde dónde despegas y, si quieres, a dónde vas. Sin elegir nada sales desde una gran ciudad al azar y vuelas sin destino.</p>
      <label class="field"><span>Salida</span><select id="op-from">${opts('🎲 Al azar')}</select></label>
      <label class="field"><span>Destino</span><select id="op-to">${opts('Sin destino (vuelo libre)')}</select></label>
      <p id="op-info" class="muted left"></p>
      <button id="op-go" class="primary">Despegar</button>
    </div>`;
    document.body.append(ov);
    const from = ov.querySelector<HTMLSelectElement>('#op-from')!;
    const to = ov.querySelector<HTMLSelectElement>('#op-to')!;
    const info = ov.querySelector<HTMLElement>('#op-info')!;
    const find = (n: string) => WORLD_CITIES.find((c) => c.name === n) ?? null;
    if (stage.open?.to) {
      from.value = stage.open.from.name;
      to.value = stage.open.to.name;
    }
    const refresh = () => {
      const a = find(from.value);
      const b = find(to.value);
      if (a && b && a !== b) {
        const km = greatCircle(a.lat, a.lon, b.lat, b.lon) / 1000;
        info.textContent = `${a.name} → ${b.name}: ${Math.round(km).toLocaleString('es-ES')} km · en crucero, unos ${Math.max(1, Math.round(km / (km > 1500 ? 17000 : 7800) * 60))} min`;
      } else info.textContent = b ? `Destino: ${b.name}` : 'Vuelo libre, sin destino.';
    };
    from.addEventListener('change', refresh);
    to.addEventListener('change', refresh);
    refresh();
    ov.querySelector('[data-x]')!.addEventListener('click', () => ov.remove());
    ov.querySelector('#op-go')!.addEventListener('click', () => {
      let a = find(from.value);
      const b = find(to.value);
      if (!a) {
        const pool = WORLD_CITIES.filter((c) => c !== b);
        a = pool[Math.floor(Math.random() * pool.length)];
      }
      stage.open = { from: a, to: b && b !== a ? b : null };
      this.openPlanned = true;
      ov.remove();
      // Siempre se rehace el mundo: el origen de coordenadas es la ciudad de salida
      this.loadStage(stage);
      then();
      this.hud.toast(stage.open.to ? `${a.name} → ${stage.open.to.name}` : `Despegue en ${a.name} · vuelo libre`, 2500);
    });
  }

  /** Rótulo de ciudad y barrio que se sobrevuela (y cartel grande al entrar en otra ciudad) */
  private placeT = 0;
  private placeCity = '';
  private updatePlaceLabel(sw: StreamWorld, focus: THREE.Vector3) {
    this.placeT -= 1 / 60;
    if (this.placeT > 0) return;
    this.placeT = 0.5;
    let el = document.getElementById('place-label');
    if (!el) {
      el = document.createElement('div');
      el.id = 'place-label';
      el.innerHTML = '<b></b><span></span>';
      document.getElementById('hud')?.append(el);
    }
    const { city, district } = sw.whereAt(focus.x, focus.z);
    el.hidden = this.screen !== 'playing' || !city;
    (el.children[0] as HTMLElement).textContent = city;
    (el.children[1] as HTMLElement).textContent = district;
    if (city && city !== this.placeCity) {
      this.placeCity = city;
      let big = document.getElementById('place-banner');
      if (!big) {
        big = document.createElement('div');
        big.id = 'place-banner';
        document.getElementById('hud')?.append(big);
      }
      big.textContent = city;
      big.classList.remove('show');
      void big.offsetWidth;
      big.classList.add('show');
    }
  }

  /** Crucero (K): viaje rápido a gran altura en el mundo abierto */
  private toggleCruise() {
    if (!this.stream || this.screen !== 'playing' || !this.alive) return;
    if (this.cruiseOn) {
      this.cruiseOn = false;
      this.hud.toast('Crucero desactivado', 1200);
      return;
    }
    const f = this.flight;
    const agl = f.pos.y - this.stream.ground(f.pos.x, f.pos.z);
    if (agl < 1000) {
      this.hud.toast('Sube por encima de 1.000 m sobre el suelo para el crucero', 2200);
      return;
    }
    this.cruiseOn = true;
    this.hud.toast('✈ Crucero: velocidad de viaje', 1500);
  }

  /** Avance extra del crucero (después de la física normal) */
  private updateCruise(dt: number) {
    const sw = this.stream;
    if (!sw) return;
    const f = this.flight;
    const agl = f.pos.y - sw.ground(f.pos.x, f.pos.z);
    if (this.cruiseOn) {
      // Se corta solo: poca altura o una montaña delante
      const fw = f.forward(new THREE.Vector3()).setY(0).normalize();
      const ahead = Math.max(sw.ground(f.pos.x + fw.x * 2500, f.pos.z + fw.z * 2500), sw.ground(f.pos.x + fw.x * 6000, f.pos.z + fw.z * 6000));
      if (agl < 800 || ahead > f.pos.y - 350 || !this.alive) {
        this.cruiseOn = false;
        this.hud.toast(agl < 800 ? 'Crucero desactivado: poca altura' : '⚠ Montaña delante: crucero desactivado', 2000);
      }
    }
    // Más alto, más rápido: ×12 a baja cota y hasta ×30 por encima de 4.000 m sobre el suelo (viajes largos)
    const target = this.cruiseOn ? 12 + THREE.MathUtils.clamp((agl - 1500) / 2500, 0, 1) * 18 : 1;
    this.cruise += (target - this.cruise) * Math.min(1, dt * (this.cruiseOn ? 0.6 : 1.5));
    if (Math.abs(this.cruise - 1) < 0.02) this.cruise = 1;
    if (this.cruise > 1 && !f.frozen) {
      const fw = f.forward(new THREE.Vector3()).setY(0);
      f.pos.addScaledVector(fw, f.speed * (this.cruise - 1) * dt);
    }
    this.cruiseWarnT -= dt;
    const btn = document.getElementById('btn-cruise');
    if (btn) {
      btn.hidden = false;
      btn.classList.toggle('on', this.cruiseOn);
      btn.textContent = this.cruiseOn ? `✈ Crucero ×${this.cruise.toFixed(0)}` : '✈ Crucero';
    }
  }

  /** Crédito obligatorio de los datos (licencia ODbL de OpenStreetMap) mientras se juega en un mapa real */
  private showRealCredit() {
    let el = document.getElementById('real-credit');
    if (!el) {
      el = document.createElement('div');
      el.id = 'real-credit';
      el.textContent = '© colaboradores de OpenStreetMap · OpenFreeMap · OpenMapTiles · relieve: Mapzen';
      document.body.append(el);
    }
    el.hidden = !this.gen.real;
  }

  /** Mundo real: al salir del mapa se avisa y el avión gira solo hacia el centro */
  private realBoundsT = 0;
  /** Mundo abierto: teselas que se cargan mientras se vuela */
  stream: StreamWorld | null = null;
  /** Carrera a ras de suelo (demo) */
  hover: HoverRace | null = null;
  /** Crucero: multiplicador actual de velocidad (1 = normal) y si está pedido */
  cruise = 1;
  cruiseOn = false;
  private cruiseWarnT = 0;
  /** el jugador ha elegido salida/destino del mundo abierto */
  private openPlanned = false;
  /** mundo abierto: avión retenido hasta que llega el relieve de la zona de salida */
  private openWaitSpawn = false;
  private openDiagT = 0;
  private openErrShown = 0;
  private sightT = 0;
  private sightSeen = new Map<string, number>();
  private updateRealBounds(dt: number) {
    const m = this.gen.real;
    if (!m) return;
    const f = this.flight;
    // Lugares famosos: aviso al pasar cerca (una vez cada 2 minutos por lugar)
    this.sightT -= dt;
    if (this.sightT <= 0) {
      this.sightT = 0.5;
      for (const sg of this.stage.sights ?? []) {
        const [sx, sz] = m.toWorld(sg.lat, sg.lon);
        const open = !!this.stage.open;
        if (Math.hypot(f.pos.x - sx, f.pos.z - sz) > (open ? 4000 : 450) || f.pos.y - m.ground(sx, sz) > (open ? 9000 : 900)) continue;
        const last = this.sightSeen.get(sg.name) ?? -1e9;
        if (this.time - last < 120) continue;
        this.sightSeen.set(sg.name, this.time);
        this.hud.toast(`📍 ${sg.name}`, 2500);
        break;
      }
    }
    const out = m.outside(f.pos.x, f.pos.z);
    if (out < 150) return;
    this.realBoundsT -= dt;
    if (this.realBoundsT <= 0) {
      this.hud.toast('Fin del mapa: da la vuelta', 1600);
      this.realBoundsT = 4;
    }
    if (out > 500 && !f.frozen) {
      const hd = m.bounded!;
      const cx = hd.x0 + hd.w / 2 - f.pos.x;
      const cz = hd.z0 + hd.h / 2 - f.pos.z;
      const want = Math.atan2(-cx, -cz);
      let d = want - f.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      f.yaw += Math.sign(d) * Math.min(Math.abs(d), dt * (0.4 + Math.min(1.2, out / 1500)));
    }
  }

  private updatePlaying(dt: number) {
    const f = this.flight;
    this.updateRealBounds(dt);
    if (this.openWaitSpawn && this.stream) {
      f.frozen = true;
      this.invuln = Math.max(this.invuln, 2);
      if (this.stream.ready(f.pos.x, f.pos.z)) {
        f.pos.y = this.gen.maxHeightNear(f.pos.x, f.pos.z, 300) + 350;
        f.frozen = false;
        this.openWaitSpawn = false;
        this.rig.snap();
      }
    }
    this.invuln = Math.max(0, this.invuln - dt);
    this.bumpCooldown = Math.max(0, this.bumpCooldown - dt);
    this.shotSoundTimer -= dt;
    this.shield = Math.max(0, this.shield - dt);
    this.doubleDamage = Math.max(0, this.doubleDamage - dt);
    this.turbo = Math.max(0, this.turbo - dt);
    this.updateWonders(dt);
    this.guns.damageMul = (this.doubleDamage > 0 ? 2 : 1) * (1 + 0.25 * (this.waveLevels.damage ?? 0));
    this.tagImmune = Math.max(0, this.tagImmune - dt);
    const input = this.paused ? { x: 0, y: 0, boost: false, climb: false, fire: false } : this.autoTakeoff ? this.takeoffInput(dt) : this.input.read();
    if (input.brake && !this.wasBraking && !f.frozen) {
      this.hud.toast('Freno aerodinámico', 700);
      this.audio.airbrake();
    }
    this.wasBraking = !!input.brake;
    // La velocidad del marcador se tiñe y lleva flecha mientras aceleras o frenas
    const live = this.screen === 'playing' && !f.frozen;
    this.hud.speedTrend(live && input.boost && !input.brake ? 'up' : live && input.brake ? 'down' : null);
    if (this.tutorial) {
      if (live && this.alive && !this.paused) this.tutorial.update(dt, input);
      this.hud.placeUnderStats(this.tutorial.element);
    }
    this.lastInput = input;
    this.myTarget.id = this.myId;
    this.myTarget.vel.copy(f.forward()).multiplyScalar(f.speed);
    this.myTarget.flares = this.missiles.myFlareWindow > 0;

    // Cuenta atrás de carrera
    if (this.race && !this.race.started) {
      const left = (this.goAt - this.now()) / 1000;
      if (left > 0) {
        const n = Math.ceil(left);
        if (n !== this.lastCountdown && n <= 3) {
          this.lastCountdown = n;
          this.hud.countdown(String(n));
          this.audio.countdown(false);
        }
        f.frozen = true;
      } else {
        f.frozen = false;
        this.race.start();
        this.race.elapsed = -left;
        this.hud.countdown('¡YA!', 900);
        this.audio.countdown(true);
      }
    }

    if (this.hover) {
      this.updateHover(dt, input);
      return;
    }

    // Batalla y modos especiales
    if (this.battle) this.updateBattle(dt);
    if (this.mode === 'waves') this.updateWaves(dt);
    this.cityEvents?.update(dt, this.time, f.pos, f.forward(), this.alive);
    this.skyfun?.update(dt, this.time, f, this.alive);
    if (this.delivery && this.alive) {
      const ev = this.delivery.update(dt, f.pos, this.jet.group.quaternion, this.time);
      if (ev?.type === 'pickup') {
        this.audio.reload();
        Haptic.pickup();
        this.fx.sparks(f.pos, null, 70, 90);
        this.rig.addShake(1.5);
        this.hud.split(`📦 ¡RECOGIDO! · entrega a ${((ev.dist ?? 0) / 1000).toFixed(1)} km · +${ev.bonus} s`, 'good');
      } else if (ev?.type === 'deliver') {
        this.fx.sparks(f.pos, null, 110, 120);
        this.rig.addShake(2);
        this.hud.split(`✅ ${ev.label?.toUpperCase()} · +${ev.reward}`, 'good');
        this.audio.gate(true);
        Haptic.gate();
        this.progress.add('deliveries');
        this.earn(Math.round((ev.reward ?? 0) / 10));
        this.stunts.trick(ev.label ?? 'Entrega', 120);
        this.hud.toast(`${ev.label} · +${ev.reward}${ev.tip ? ` (propina ${ev.tip})` : ''} · +${ev.bonus} s`, 2000);
      } else if (ev?.type === 'timeout') {
        this.audio.explosion();
        this.finishSummary();
      }
    }
    if (this.delivery && !this.delivery.over) {
      const t = Math.max(0, this.delivery.timeLeft);
      const km = (Math.hypot(f.pos.x - this.delivery.target.x, f.pos.z - this.delivery.target.z) / 1000).toFixed(1);
      this.hud.battleScore(`${this.delivery.state === 'pickup' ? 'Recoge' : 'Entrega'} a ${km} km · ${this.delivery.delivered} entregas · ${this.delivery.score} pts`, `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`);
    }

    // Recompensas y misiles (también muerto, para que sigan su curso)
    const pw = this.powerups.update(dt, this.time, this.alive ? f.pos : null, () => this.chunks.loaded());
    if (pw) this.applyPower(pw);
    this.missiles.update(dt, this.missileContext());

    // Grabación para la repetición
    this.recorder.tick(dt, () => this.sampleActors());

    if (!this.alive) {
      if (this.mode === 'race' || this.mode === 'battle' || this.mode === 'delivery' || this.mode === 'war' || this.room) {
        this.respawnTimer -= dt;
        if (this.respawnTimer <= 0) this.respawn();
      }
      this.race?.update(dt, f.pos, f.pos, this.time);
      this.guns.update(dt, this.gunContext(false));
      this.sendNetState();
      return;
    }

    // Tirón de emergencia: choque inminente + maniobra brusca hacia arriba → subida acentuada
    this.updatePullUp(dt, input);

    // Física con subpasos para no atravesar edificios
    const steps = Math.max(1, Math.ceil((f.speed * dt) / 4));
    const sdt = dt / steps;
    this.frameStart.copy(f.pos);
    if (this.turbo > 0) input.boost = true;
    for (let i = 0; i < steps && this.alive; i++) {
      this.prevPos.copy(f.pos);
      f.update(sdt, input);
      if (this.race) {
        for (const ev of this.race.update(sdt, this.prevPos, f.pos, this.time)) this.onRaceEvent(ev);
      } else {
        const got = this.rings.update(sdt, this.prevPos, f.pos);
        if (got.length) this.onRingsCollected(got);
      }
      // Aterrizaje en el santuario (antes del choque con la roca)
      if (this.skyfun && !f.frozen && !this.landed) {
        const ld = this.skyfun.landing(f);
        if (ld?.state === 'land') {
          this.landOn(ld.realm);
          break;
        }
        if (ld?.state === 'fast' && this.fastWarnT <= 0) {
          this.fastWarnT = 3;
          this.hud.toast(`¡Demasiado rápido para aterrizar! Frena (B / Freno) por debajo de 340 km/h`, 2000);
        }
      }
      if (!f.frozen && !this.autoTakeoff && this.checkCollision()) break;
    }
    if (!this.alive) return;
    if (this.stream) this.updateCruise(dt);

    if (this.war) this.updateWar(dt);
    if (this.chutes.list.length) this.updateRescue(dt);

    // Retos y obstáculos del cielo
    if (this.missions || this.hazards) {
      const gt = this.now() / 1000;
      const live = !this.landed && !f.frozen;
      this.missions?.update(dt, gt, this.frameStart, f.pos, f.speedKmh, live);
      if (this.hazards) {
        this.hazards.level = Math.max(0, (this.missions?.state?.lvl ?? 1) - 1) + Math.floor((this.time - this.missionT0) / 90);
        this.hazards.update(dt, gt, this.frameStart, f.pos, f.yaw, live);
      }
    }

    // Fantasma
    if (this.race?.started && !this.race.finished) {
      if (this.race.lap === 1) this.ghostRec.record(dt, f);
      this.ghost?.update(this.race.elapsed, this.time);
      this.worldGhost?.update(this.race.elapsed, this.time);
      for (const r of this.rivals) r.ghost.update(this.race.elapsed, this.time);
    } else if (this.race && !this.race.started) {
      this.ghost?.update(0, this.time);
      this.worldGhost?.update(0, this.time);
      for (const r of this.rivals) r.ghost.update(0, this.time);
    }

    if (this.battle?.config.kind !== 'tag') this.checkPlayerCollisions();
    this.updateLeash(dt);
    this.updateFormation(dt);
    if (!this.race || this.race.started) this.stunts.update(dt, f);
    const canFire = this.battle?.config.kind !== 'tag';
    this.guns.update(dt, this.gunContext(canFire && !!input.fire && !f.frozen && !this.paused));

    // Aviso de proximidad al suelo
    const ground = this.gen.maxHeightNear(f.pos.x, f.pos.z, 60);
    const clearance = f.pos.y - ground;
    const warn = clearance < 90 && f.pitch < -0.12;
    this.hud.warning(warn);
    if (warn) {
      this.warnTimer -= dt;
      if (this.warnTimer <= 0) {
        this.audio.warning();
        this.warnTimer = 0.45;
      }
    }
    // Logros de vuelo
    if (f.speedKmh > this.progress.p.stats.maxSpeed + 5) this.progress.max('maxSpeed', Math.round(f.speedKmh));
    if (f.pos.y - this.gen.heightAt(f.pos.x, f.pos.z) < 30 && f.speedKmh > 900) {
      this.lowFlightT += dt;
      if (this.lowFlightT >= 5 && this.progress.p.stats.lowFlight < 5) this.progress.max('lowFlight', 5);
    } else this.lowFlightT = 0;

    // Misil entrante
    const incoming = this.missiles.incomingTo(this.myId);
    if (incoming) {
      const to = incoming.pos.clone().sub(f.pos);
      const rel = Math.atan2(to.x, to.z) - Math.atan2(-Math.sin(f.yaw), -Math.cos(f.yaw));
      this.hud.missileWarning(true, (-THREE.MathUtils.radToDeg(rel) + 360) % 360);
      this.missileBeep -= dt;
      if (this.missileBeep <= 0) {
        this.missileBeep = Math.max(0.12, Math.min(0.6, to.length() / 1500));
        this.audio.warning();
        Haptic.missileWarning();
      }
      // Bengalas automáticas cuando el misil está cerca
      if (to.length() < 450 && this.missiles.myFlareWindow <= 0 && this.missiles.flares > 0) {
        this.fireFlares();
        this.hud.toast('Bengalas automáticas', 900);
      }
    } else this.hud.missileWarning(false);

    // Fuera de ruta (carrera)
    if (this.race?.started && !this.race.finished) {
      const d = this.race.nextGatePos.distanceTo(f.pos);
      this.routeBest = Math.min(this.routeBest, d);
      const toGate = this.race.nextGatePos.clone().sub(f.pos).normalize();
      const away = f.forward().dot(toGate) < -0.2;
      if ((d > this.routeBest + 400 && d > 800) || (away && d > 700)) this.offRouteT += dt;
      else this.offRouteT = Math.max(0, this.offRouteT - dt * 2);
      // Aviso discreto: se muestra 6 s y se oculta solo; si sigues fuera, se recuerda cada 30 s
      const want = this.offRouteT > 2.5;
      if (want) this.offRouteShown += dt;
      else if (this.offRouteT === 0) this.offRouteShown = 0;
      if (this.offRouteShown > 36) this.offRouteShown = 0;
      this.hud.offRoute(want && this.offRouteShown < 6);
    }

    this.audio.engine(THREE.MathUtils.clamp(f.speedKmh / BOOST_KMH, 0, 1), f.thrust, !f.frozen);
    // Turbo: chorro de fuego y chispas saliendo de las turbinas
    if ((input.boost || f.burst > 0) && !f.frozen) {
      const back = f.forward().negate();
      for (const n of this.jet.nozzles()) this.fx.afterburner(n, back, this.myTarget.vel);
    }
    const q = this.jet.group.quaternion;
    const tips = this.jet.wingTips.map((t) => t.clone().applyQuaternion(q).add(this.jet.group.position));
    this.jet.update(f, this.time);
    if (!f.frozen) this.contrails.update(tips);
    if (this.invuln > 0) this.jet.group.visible = Math.floor(this.time * 12) % 2 === 0 && this.rig.mode !== 'cockpit';
    this.sendNetState();
  }

  private prevInputY = 0;
  private inputJerk = 0;
  private pullUpShown = false;
  /** Segundos hasta chocar si sigue igual (Infinity si no hay peligro) */
  private timeToImpact() {
    const f = this.flight;
    const fwd = f.forward();
    for (let t = 0.25; t <= 2; t += 0.25) {
      const px = f.pos.x + fwd.x * f.speed * t;
      const py = f.pos.y + fwd.y * f.speed * t;
      const pz = f.pos.z + fwd.z * f.speed * t;
      if (py < Math.max(2, this.gen.maxHeightNear(px, pz, 18)) + 8) return t;
    }
    return Infinity;
  }

  private updatePullUp(dt: number, input: FlightInput) {
    const f = this.flight;
    // Brusquedad: cuánto ha cambiado el mando hacia arriba en muy poco tiempo
    const dy = input.climb ? 1 : input.y;
    const rate = (dy - this.prevInputY) / Math.max(dt, 1e-3);
    this.prevInputY = dy;
    this.inputJerk = Math.max(rate, this.inputJerk - dt * 6);
    const tti = f.frozen || this.mode === 'race' && !this.race?.started ? Infinity : this.timeToImpact();
    const danger = tti < 1.6;
    const abrupt = dy > 0.55 && (dy > 0.85 || this.inputJerk > 3);
    const want = danger && abrupt ? THREE.MathUtils.clamp(1.9 - tti, 0.5, 1) : 0;
    // Entra rápido y sale suave
    f.pullUpAssist += (want - f.pullUpAssist) * Math.min(1, dt * (want > f.pullUpAssist ? 10 : 2.5));
    if (f.pullUpAssist < 0.02) f.pullUpAssist = 0;
    if (want > 0 && !this.pullUpShown) {
      this.pullUpShown = true;
      this.hud.toast('¡Tirón de emergencia!', 900);
      Haptic.bump();
      this.rig.addShake(1.5);
    } else if (f.pullUpAssist === 0) this.pullUpShown = false;
  }

  private updateBattle(dt: number) {
    const b = this.battle!;
    b.elapsed = (this.now() - this.goAt) / 1000;
    // Bots (solo con autoridad)
    const kind = b.config.kind;
    // Los bots giran alrededor de los pilotos humanos (no de un punto fijo): nunca se van lejos
    const arena = this.storm ? this.storm.center : this.boss ? this.boss.pos.clone().setY(0) : this.humanCenter();
    // Batalla: munición ilimitada
    this.guns.ammo = this.guns.maxAmmo;
    for (const bot of this.bots) {
      if (!bot.alive) {
        bot.respawn -= dt;
        const respawns = kind !== 'royale' && !(kind === 'boss' && bot.spec.team === 'B');
        if (bot.respawn <= 0 && !b.finished && respawns) bot.spawn(this.storm || this.boss ? ARENA : arena, 900);
        bot.update(dt, this.time, [], arena, this.missiles, () => undefined);
        continue;
      }
      // Si un bot se queda muy lejos de los pilotos, reaparece cerca (sin esperar a que vuelva)
      if (!this.storm && !this.boss && Math.hypot(bot.flight.pos.x - arena.x, bot.flight.pos.z - arena.z) > 3000) bot.spawn(arena, 900);
      const enemies: Target[] = [];
      if (b.enemies(bot.spec.id, this.myId) && this.alive) enemies.push(this.myTarget);
      for (const t of this.remotes.targets()) if (b.enemies(bot.spec.id, t.id)) enemies.push(t);
      for (const o of this.bots) if (o !== bot && o.alive && b.enemies(bot.spec.id, o.spec.id)) enemies.push(o.target);
      if (this.boss && bot.spec.team === 'A') enemies.push(...this.boss.targets());
      const opts = this.botModeOpts(bot.spec.id, enemies);
      const crashed = bot.update(dt, this.time, opts.targets, arena, this.missiles, (t, dmg) => this.botHit(bot.spec.id, t, dmg), opts);
      // Bots tocados: rastro de humo fino
      this.fx.damageTrail(bot.flight.pos, bot.hp / 100, dt, true);
      if (crashed) this.botCrash(bot.spec.id);
    }
    if (this.storm) this.updateStorm(dt);
    if (this.boss) this.updateBoss(dt);
    if (this.room) for (const [id, sc] of this.room.scores) if (id !== this.myId) b.setScore(id, sc.k, sc.d);
    if (b.config.kind === 'koth') this.updateKoth(dt);
    if (b.config.kind === 'tag') this.updateTag(dt);
    this.scoreSyncT -= dt;
    if (this.scoreSyncT <= 0 && b.pointsMode) {
      this.scoreSyncT = 1;
      this.syncMyScore();
      this.syncBotScores();
    }
    const mins = Math.floor(b.timeLeft / 60);
    const secs = Math.floor(b.timeLeft % 60);
    this.hud.battleScore(b.scoreLine(), `${mins}:${String(secs).padStart(2, '0')}`);
    const res = b.check();
    if (res) {
      if (res.iWon && this.alive) this.playVictory('PARTIDA GANADA', () => this.onBattleFinished(res));
      else this.onBattleFinished(res);
    }
  }

  /** Centro de los pilotos humanos vivos (a ras de suelo) */
  private humanCenter() {
    const c = new THREE.Vector3();
    let n = 0;
    if (this.alive) {
      c.add(this.flight.pos);
      n++;
    }
    for (const t of this.remotes.targets()) {
      if (!t.alive) continue;
      c.add(t.pos);
      n++;
    }
    if (n) this.lastArena = c.divideScalar(n).setY(0);
    return (this.lastArena ?? ARENA).clone();
  }
  private lastArena: THREE.Vector3 | null = null;

  /** Objetivos y comportamiento de un bot según el modo de batalla */
  private botModeOpts(id: string, enemies: Target[]): { targets: Target[]; goal?: THREE.Vector3; flee?: THREE.Vector3; noFire?: boolean; chase?: boolean } {
    const b = this.battle!;
    if (b.config.kind === 'koth' && this.zone) return { targets: enemies, goal: this.zone.center };
    if (b.config.kind === 'royale' && this.storm) {
      const bot = this.bots.find((x) => x.spec.id === id);
      const st = this.storm;
      const near = bot ? st.outside(bot.flight.pos) > -st.radius * 0.3 : false;
      return { targets: enemies, goal: near ? st.center.clone().setY(bot!.flight.pos.y) : undefined };
    }
    if (b.config.kind === 'tag') {
      const all = this.allPlanes().filter((p) => p.id !== id && p.alive);
      if (b.it === id) {
        const ok = all.filter((p) => p.id !== this.lastTagger || this.time >= this.lastTaggerUntil);
        // Preferir pilotos humanos cercanos (es más divertido que perseguirse entre bots)
        const bot = this.bots.find((x) => x.spec.id === id);
        const humans = ok.filter((p) => !p.id.startsWith('bot') && (!bot || p.pos.distanceTo(bot.flight.pos) < 3000));
        return { targets: humans.length ? humans : ok, noFire: true, chase: true };
      }
      const it = all.find((p) => p.id === b.it);
      return { targets: [], flee: it?.pos, noFire: true };
    }
    return { targets: enemies };
  }

  /** Todos los aviones de la partida (yo, remotos y bots locales) */
  private allPlanes(): Target[] {
    const me = this.alive ? [this.myTarget] : [];
    return [...me, ...this.remotes.targets(), ...this.bots.map((x) => x.target)];
  }

  /** Rey del cielo: puntos por estar solo dentro de la zona */
  private updateKoth(dt: number) {
    const b = this.battle!;
    const z = this.zone!;
    z.update(dt, Math.max(0, b.elapsed), this.zoneSeed, this.time);
    const inside = this.allPlanes().filter((p) => p.alive && z.contains(p.pos));
    const meIn = inside.some((p) => p.id === this.myId);
    if (inside.length === 1) {
      const owner = inside[0].id;
      // cada uno suma lo suyo; el anfitrión (o el juego en solitario) suma a sus bots
      if (owner === this.myId) b.addPoints(this.myId, dt);
      else if (this.bots.some((x) => x.spec.id === owner)) b.addPoints(owner, dt);
      z.status = owner === this.myId ? 'mine' : 'enemy';
    } else z.status = inside.length > 1 ? 'contested' : 'free';
    const t = Math.ceil(z.timeToMove(Math.max(0, b.elapsed)));
    this.hud.banner(
      meIn ? (inside.length > 1 ? `ZONA DISPUTADA · se mueve en ${t} s` : `¡ZONA TUYA! +1/s · se mueve en ${t} s`) : `Ve a la zona dorada · se mueve en ${t} s`,
      meIn && inside.length === 1 ? 'good' : inside.length > 1 && meIn ? 'warn' : 'info',
    );
  }

  /** Pilla-pilla: quien la lleva pasa el testigo al tocar a otro avión */
  private updateTag(dt: number) {
    const b = this.battle!;
    const it = b.it;
    // Puntos: segundos sin llevarla
    if (this.alive && it !== this.myId) {
      b.addPoints(this.myId, dt);
      this.tagFreeAcc += dt;
      if (this.tagFreeAcc >= 1) {
        this.tagFreeAcc -= 1;
        this.progress.add('tagFree', 1);
      }
    }
    for (const bot of this.bots) if (bot.alive && bot.spec.id !== it) b.addPoints(bot.spec.id, dt);
    // ¿Quién toca a quién? Solo decide quien controla al que la lleva (yo, o el anfitrión con sus bots)
    const controlsIt = it === this.myId || (it !== null && this.bots.some((x) => x.spec.id === it));
    if (controlsIt && this.tagImmune <= 0) {
      const holder = this.allPlanes().find((p) => p.id === it);
      if (holder) {
        for (const p of this.allPlanes()) {
          if (p.id === it || !p.alive || (p.id === this.lastTagger && this.time < this.lastTaggerUntil)) continue;
          // Más fácil pillar siendo tú (40 m) que para los bots (26 m)
          if (p.pos.distanceTo(holder.pos) < (it === this.myId ? 40 : 26)) {
            this.passTag(p.id, it!);
            break;
          }
        }
      }
    }
    this.flight.speedMul = this.progress.modifiers.speed * (it === this.myId ? 1.15 : 1);
    const holderName = b.fighters.get(it ?? '')?.name ?? '?';
    this.hud.banner(it === this.myId ? '¡LA LLEVAS! Toca a otro avión' : `La lleva ${holderName} · ¡huye!`, it === this.myId ? 'bad' : 'info');
  }

  private passTag(to: string, from: string) {
    const b = this.battle!;
    b.it = to;
    this.lastTagger = from;
    this.lastTaggerUntil = this.time + 8;
    this.tagImmune = 2.5;
    this.tagSeq++;
    this.room?.setTagIt(to, this.tagSeq);
    this.onTagChanged(to, from);
  }

  private onTagChanged(to: string, from: string | null) {
    const b = this.battle;
    if (!b) return;
    const name = b.fighters.get(to)?.name ?? '?';
    this.audio.gate(to !== this.myId);
    Haptic.bump();
    if (to === this.myId) this.hud.toast(`¡Te ha pillado ${b.fighters.get(from ?? '')?.name ?? 'alguien'}!`, 1600);
    else this.hud.toast(`¡La lleva ${name}!`, 1200);
    this.fx.sparks(this.allPlanes().find((p) => p.id === to)?.pos ?? this.flight.pos, null, 30, 60);
  }

  /** Vuelo en formación: cerca de un compañero, mismo rumbo y velocidad → humo de colores */
  private updateFormation(dt: number) {
    this.inFormation = 0;
    const coop = this.room && (this.mode === 'free' || (this.battle && ['teams', 'coop', 'boss'].includes(this.battle.config.kind)));
    if (!coop || !this.alive) {
      this.hud.formation(0);
      return;
    }
    const f = this.flight;
    const fwd = f.forward();
    for (const p of this.remotes.map.values()) {
      if (!p.alive || !p.buffer.length || p.uid.startsWith('bot')) continue;
      if (this.battle && this.battle.enemies(this.myId, p.uid)) continue;
      const d = p.target.pos.distanceTo(f.pos);
      if (d < 18 || d > 120) continue;
      const pf = p.target.vel.clone().normalize();
      if (pf.dot(fwd) < 0.9) continue;
      const ratio = p.target.vel.length() / Math.max(1, f.speed);
      if (ratio < 0.75 || ratio > 1.33) continue;
      this.inFormation++;
    }
    this.hud.formation(this.inFormation);
    if (!this.inFormation) return;
    const color = this.room?.myColor ?? 0xffffff;
    if (Math.random() < (this.gfx.fxHigh ? 0.9 : 0.5)) this.fx.formationSmoke(f.pos, fwd.clone().negate(), color);
    this.formationAcc += dt;
    if (this.formationAcc >= 1) {
      this.formationAcc -= 1;
      this.progress.add('formationTime', 1);
      this.earn(2 * this.inFormation);
      this.stunts.trick('Formación', 40 * this.inFormation);
    }
  }

  private sampleActors() {
    const out = [
      {
        id: this.myId,
        kind: 'jet' as const,
        color: this.progress.paint.accent,
        x: this.flight.pos.x,
        y: this.flight.pos.y,
        z: this.flight.pos.z,
        yaw: this.flight.yaw,
        pitch: this.flight.pitch,
        roll: this.flight.roll,
        alive: this.alive,
        fire: !!this.lastInput.fire && this.alive,
      },
    ];
    const near = (p: THREE.Vector3) => p.distanceToSquared(this.flight.pos) < 2500 * 2500;
    for (const d of this.drones.list)
      if (d.alive && near(d.pos)) out.push({ id: d.id, kind: 'drone' as never, color: 0xd8323a, x: d.pos.x, y: d.pos.y, z: d.pos.z, yaw: d.mesh.rotation.y, pitch: 0, roll: 0, alive: true, fire: false });
    for (const bot of this.bots) {
      const f = bot.flight;
      if (near(f.pos)) out.push({ id: bot.spec.id, kind: 'jet', color: bot.spec.team ? TEAM_COLORS[bot.spec.team] : bot.spec.color, x: f.pos.x, y: f.pos.y, z: f.pos.z, yaw: f.yaw, pitch: f.pitch, roll: f.roll, alive: bot.alive, fire: bot.firing });
    }
    for (const p of this.remotes.map.values()) {
      const t = p.target;
      if (!p.buffer.length || !near(t.pos)) continue;
      const e = new THREE.Euler().setFromQuaternion(p.quat, 'YXZ');
      out.push({ id: p.uid, kind: 'jet', color: p.info.team ? TEAM_COLORS[p.info.team] : p.info.color, x: t.pos.x, y: t.pos.y, z: t.pos.z, yaw: e.y, pitch: e.x, roll: e.z, alive: p.alive, fire: p.firing });
    }
    return out;
  }

  private onRingsCollected(got: RingPickup[]) {
    Haptic.pickup();
    this.tutorial?.ring();
    let value = 0;
    const msgs: string[] = [];
    for (const g of got) {
      const info = RING_INFO[g.kind];
      value += info.value;
      switch (g.kind) {
        case 'ammo':
          this.guns.refill();
          break;
        case 'repair':
          this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.25);
          break;
        case 'missile':
          this.missiles.addMissiles(1);
          break;
        case 'turbo':
          this.flight.burst = 3;
          this.audio.boostRing();
          break;
        default:
          this.guns.reload(40);
      }
      if (g.kind !== 'normal') msgs.push(info.label);
      if (g.kind === 'gold' || g.kind === 'sea') this.fx.sparks(this.flight.pos, null, 40, 70);
      if (g.kind === 'sea') this.progress.add('seaRings');
      if (g.kind === 'canyon') {
        // Pasos del cañón encadenados: cuanto más seguidos, más puntos
        this.canyonChain = this.time - this.canyonLast < 14 ? this.canyonChain + 1 : 1;
        this.canyonLast = this.time;
        this.fx.sparks(this.flight.pos, null, 50, 80);
        const agl = this.flight.pos.y - this.gen.heightAt(this.flight.pos.x, this.flight.pos.z);
        this.stunts.trick(this.canyonChain > 1 ? `Cadena de pasos ×${this.canyonChain}` : 'Paso del cañón', 150 + 60 * (this.canyonChain - 1) + (agl < 25 ? 80 : 0));
        if (this.canyonChain > 1) msgs.push(`cadena ×${this.canyonChain}`);
        if (agl < 25) msgs.push('¡rozando el río!');
        this.earn(10 * this.canyonChain);
        continue;
      }
      this.stunts.trick(this.flight.speedKmh > 1200 ? 'Aro supersónico' : g.kind === 'sea' ? 'Aro marino' : 'Aro', this.flight.speedKmh > 1200 ? 120 : 50);
    }
    this.audio.ring();
    if (this.room) {
      for (const id of this.rings.lastCollected) this.room.claimRing(id);
    } else {
      this.ringCount += value;
    }
    this.progress.add('rings', value);
    this.earn(5 * value);
    // Cada 5 anillos, un misil
    this.ringsToMissile += value;
    let newMissiles = 0;
    while (this.ringsToMissile >= 5) {
      this.ringsToMissile -= 5;
      this.missiles.addMissiles(1);
      newMissiles++;
    }
    if (newMissiles) msgs.push(`+${newMissiles} misil`);
    this.hud.toast(`+${value} ${value === 1 ? 'anillo' : 'anillos'}${msgs.length ? ' · ' + msgs.join(' · ') : ''}`, 1300);
  }

  /** Cooperativo: no alejarse demasiado del escuadrón */
  private updateLeash(dt: number) {
    this.leashTarget = null;
    const coop = this.room && ((this.mode === 'free' && !this.battle) || this.battle?.config.kind === 'coop');
    if (!coop || !this.alive) {
      this.hud.leash(false, 0);
      return;
    }
    let mate: { pos: THREE.Vector3; yaw: number } | null = null;
    let d = Infinity;
    // Ancla: compañero más cercano que entró antes que yo (el primero no se mueve nunca,
    // así dos pilotos separados no se teletransportan a la vez el uno hacia el otro)
    let anchor: { pos: THREE.Vector3; yaw: number } | null = null;
    let da = Infinity;
    const joined = (uid: string) => this.room!.players.get(uid)?.joinedAt ?? Infinity;
    const myJoin = joined(this.room!.uid);
    for (const p of this.remotes.map.values()) {
      if (!p.alive || !p.buffer.length || p.uid.startsWith('bot')) continue;
      const dd = p.target.pos.distanceTo(this.flight.pos);
      const m = { pos: p.target.pos, yaw: new THREE.Euler().setFromQuaternion(p.quat, 'YXZ').y };
      if (dd < d) {
        d = dd;
        mate = m;
      }
      if (joined(p.uid) < myJoin && dd < da) {
        da = dd;
        anchor = m;
      }
    }
    if (!mate) {
      this.hud.leash(false, 0);
      return;
    }
    const warn = d > LEASH_WARN;
    this.hud.leash(warn, d);
    if (warn) this.leashTarget = mate.pos;
    this.leashT = d > LEASH_MAX && anchor ? this.leashT + dt : 0;
    if (this.leashT > 4 && anchor) {
      this.leashT = 0;
      mate = anchor;
      const back = new THREE.Vector3(Math.sin(mate.yaw), 0, Math.cos(mate.yaw)).multiplyScalar(140);
      const pos = mate.pos.clone().add(back);
      pos.y = Math.max(pos.y + 20, this.gen.maxHeightNear(pos.x, pos.z, 120) + 60);
      this.spawnAt(pos, mate.yaw);
      this.hp = Math.min(this.maxHp, Math.max(this.hp, 1));
      this.hud.toast('Reagrupado con el escuadrón', 1600);
    }
  }

  /** Identidad visible de otro piloto o bot */
  private pilotInfo(id: string): { name: string; icon: IconId; color: string; teamColor: string; av: string | null } {
    const room = this.room;
    const p = room?.players.get(id);
    const bot = this.bots.find((b) => b.spec.id === id);
    const remote = this.remotes.get(id);
    const name = p?.name ?? bot?.spec.name ?? remote?.info.name ?? '?';
    const idx = Math.max(0, parseInt(id.replace(/\D/g, ''), 10) || 0);
    const icon: IconId = p?.icon ?? remote?.info.icon ?? ICONS[idx % ICONS.length];
    const color = p?.color ?? bot?.spec.color ?? remote?.info.color ?? 0xffffff;
    const team = this.battle?.teamOf(id);
    const teamColor = team && this.battle?.config.kind === 'teams' ? TEAM_COLORS[team] : color;
    const av = avatarSrc(p?.av ?? remote?.info.av);
    return { name, icon, color: hexColor(color), teamColor: hexColor(teamColor), av };
  }

  private onRaceEvent(ev: RaceEvent) {
    switch (ev.type) {
      case 'gate': {
        const added = this.guns.reload(this.guns.maxAmmo / 2);
        const better = ev.delta !== null && ev.delta < 0;
        this.audio.gate(better);
        Haptic.gate();
        this.routeBest = Infinity;
        this.offRouteT = 0;
        this.hud.offRoute(false);
        const delta = ev.delta === null ? '' : `<b>${formatDelta(ev.delta)}</b>`;
        this.hud.split(
          `Hito ${ev.index}/${ev.total} · ${formatTime(ev.split)} ${delta}${added > 0 ? `<small>+${added} balas</small>` : ''}`,
          ev.delta === null ? 'neutral' : better ? 'good' : 'bad',
        );
        if (added > 0) this.audio.reload();
        break;
      }
      case 'bonus':
        if (ev.kind === 'gold') {
          this.audio.gate(true);
          this.hud.split(`¡ARO DORADO! −${GOLD_BONUS} s`, 'good');
          this.fx.sparks(ev.pos, null, 40, 60);
          this.stunts.trick('Aro dorado', 150);
          this.progress.add('timeBonuses');
        } else if (ev.kind === 'time') {
          this.audio.ring();
          this.hud.toast('−1 s', 900);
          this.fx.sparks(ev.pos, null, 20, 40);
          this.progress.add('timeBonuses');
        } else {
          this.audio.boostRing();
          this.flight.burst = 2.2;
          this.hud.toast('¡Acelerón!', 900);
          this.fx.sparks(ev.pos, null, 20, 40);
        }
        break;
      case 'skip': {
        const names = ev.gates.map((g) => (g === 0 ? 'meta' : String(g))).join(', ');
        this.audio.empty();
        Haptic.bump();
        this.hud.penalty(`HITO ${names} SALTADO`, `+${ev.penalty} s`);
        this.routeBest = Infinity;
        this.offRouteT = 0;
        this.hud.offRoute(false);
        break;
      }
      case 'missed':
        this.hud.toast(`Hito ${ev.gate === 0 ? 'de meta' : ev.gate} fallado: vuelve, o sigue al siguiente (+${SKIP_PENALTY} s)`, 2600);
        this.audio.warning();
        break;
      case 'finish':
        this.audio.gate(ev.best);
        this.recorder.highlight('Meta');
        if (ev.lap > 1) this.onLapFinished(ev.time, ev.total, ev.lap);
        else this.onRaceFinished(ev.time, ev.splits, ev.best);
        break;
    }
  }

  // ================================================================ Editor de circuitos
  startEditor(stage: Stage) {
    this.audio.init();
    if (stage.id !== this.stage.id) this.loadStage(stage);
    this.mode = 'editor';
    this.resetSession();
    this.drones.setActive(false);
    this.rings.enabled = false;
    this.rings.respawnAll([]);
    this.powerups.setEnabled(false, []);
    this.editGates = [];
    this.editId = randomCode(8);
    this.savedCircuit = null;
    this.spawnAt(new THREE.Vector3(0, this.safeAltitude(0, 0), 0), this.spawnYaw());
    show('editor-bar', true);
    this.updateEditorBar();
    this.setScreen('playing');
    this.hud.toast('Vuela por la ciudad y pulsa «Colocar hito» en cada punto del recorrido', 3000);
  }

  private endEditor() {
    this.editPreview?.dispose();
    this.editPreview = null;
    show('editor-bar', false);
    show('circuit-save', false);
  }

  private updateEditorBar() {
    const n = this.editGates.length;
    $('ed-count').textContent = `Hitos ${n}/${MAX_GATES}`;
    ($('btn-ed-save') as HTMLButtonElement).disabled = n < MIN_GATES;
    ($('btn-ed-undo') as HTMLButtonElement).disabled = n === 0;
    this.editPreview?.dispose();
    this.editPreview = null;
    if (n) {
      const c: Circuit = { id: this.editId, name: '', stage: this.stage.id, gates: this.editGates, mine: true };
      this.editPreview = new Race(this.scene, circuitCourse(c));
    }
  }

  private placeGate() {
    if (this.mode !== 'editor' || this.screen !== 'playing' || !this.alive || this.paused) return;
    const f = this.flight;
    if (this.editGates.length >= MAX_GATES) {
      this.hud.toast(`Máximo ${MAX_GATES} hitos: guarda el circuito`, 1600);
      return;
    }
    const last = this.editGates[this.editGates.length - 1];
    if (last && Math.hypot(last.x - f.pos.x, last.y - f.pos.y, last.z - f.pos.z) < MIN_GATE_GAP) {
      this.hud.toast(`Aléjate más del hito anterior (mínimo ${MIN_GATE_GAP} m)`, 1600);
      return;
    }
    if (f.pos.y - this.gen.maxHeightNear(f.pos.x, f.pos.z, 70) < 50) {
      this.hud.toast('Demasiado cerca del suelo o de un edificio: sube un poco', 1600);
      return;
    }
    this.editGates.push({ x: f.pos.x, y: f.pos.y, z: f.pos.z, yaw: f.yaw });
    this.updateEditorBar();
    this.audio.gate(true);
    Haptic.gate();
    const n = this.editGates.length;
    this.hud.toast(n === 1 ? 'Salida y meta colocada' : `Hito ${n - 1} colocado`, 1200);
  }

  private undoGate() {
    if (this.mode !== 'editor' || !this.editGates.length) return;
    this.editGates.pop();
    this.updateEditorBar();
    this.hud.toast('Último hito quitado', 900);
  }

  private openSaveCircuit() {
    const g = this.editGates;
    if (g.length < MIN_GATES) {
      this.hud.toast(`Coloca al menos ${MIN_GATES} hitos`, 1400);
      return;
    }
    const a = g[0];
    const b = g[g.length - 1];
    if (Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < MIN_GATE_GAP) {
      this.hud.toast('El último hito está demasiado cerca de la meta', 1600);
      return;
    }
    this.paused = true;
    this.input.reset();
    $<HTMLInputElement>('cs-name').value = `Circuito de ${this.pilotName()}`.slice(0, 28);
    show('cs-form', true);
    show('cs-done', false);
    $('cs-title').textContent = 'Guardar circuito';
    show('circuit-save', true);
  }

  private async saveCircuit() {
    const btn = $<HTMLButtonElement>('btn-cs-save');
    const name = $<HTMLInputElement>('cs-name').value.trim().slice(0, 28) || 'Mi circuito';
    const c: Circuit = { id: this.editId, name, stage: this.stage.id, gates: [...this.editGates], mine: true, author: this.pilotName() };
    btn.disabled = true;
    btn.textContent = 'Guardando…';
    let note = '';
    if (firebase.enabled) {
      try {
        const code = randomCode(6);
        await firebase.publishCircuit(code, { author: c.author!, name, stage: c.stage, g: encodeGates(c.gates) });
        c.code = code;
      } catch (e) {
        console.warn(e);
        note = 'No se pudo publicar en Firebase: este código largo funciona igual.';
      }
    } else note = 'Sin Firebase: comparte este código largo (funciona igual).';
    btn.disabled = false;
    btn.textContent = 'Guardar y obtener código';
    upsertCircuit(c);
    this.progress.add('circuitsMade');
    this.savedCircuit = c;
    $('cs-title').textContent = '¡Circuito guardado!';
    $('cs-code').textContent = this.circuitShareCode(c);
    $('cs-code').classList.toggle('long', !c.code);
    $('cs-note').textContent = note;
    show('cs-form', false);
    show('cs-done', true);
  }

  private circuitShareCode(c: Circuit) {
    return c.code ? `${c.code.slice(0, 3)}-${c.code.slice(3)}` : longCode(c);
  }

  private shareCircuitText(c: Circuit) {
    const link = c.code ? `\n${location.origin}/?circuito=${c.code}` : '';
    return `¡Prueba mi circuito «${c.name}» en AeroStrike! ✈️\nCódigo: ${this.circuitShareCode(c)}${link}`;
  }

  /** Pantalla «Mis circuitos» */
  private openCircuits() {
    show('play', false);
    $('cc-msg').textContent = '';
    this.renderCircuitList();
    show('circuits', true);
  }

  private renderCircuitList() {
    const list = loadCircuits();
    const ul = $('cc-list');
    if (!list.length) {
      const li = document.createElement('li');
      li.className = 'empty';
      li.textContent = 'Aún no tienes circuitos. ¡Crea el primero!';
      ul.replaceChildren(li);
      return;
    }
    ul.replaceChildren(
      ...list.map((c) => {
        const li = document.createElement('li');
        const info = document.createElement('div');
        info.className = 'cc-info';
        const b = document.createElement('b');
        b.textContent = c.name;
        const sm = document.createElement('small');
        const best = loadBest(circuitCourse(c).id);
        sm.textContent = `${getStage(c.stage).name} · ${c.gates.length - 1} hitos${c.mine ? '' : c.author ? ` · de ${c.author}` : ''}${c.code ? ` · ${c.code.slice(0, 3)}-${c.code.slice(3)}` : ''}${best ? ` · récord ${formatTime(best.time)}` : ''}`;
        info.append(b, sm);
        const run = document.createElement('button');
        run.className = 'primary small';
        run.textContent = 'Correr';
        run.addEventListener('click', () => {
          show('circuits', false);
          this.startRace(COURSES[0], 0, 1, undefined, undefined, c);
        });
        const share = document.createElement('button');
        share.className = 'secondary';
        share.textContent = 'Compartir';
        share.addEventListener('click', () => this.shareCircuit(c));
        const del = document.createElement('button');
        del.className = 'secondary';
        del.textContent = '✕';
        del.setAttribute('aria-label', 'Borrar circuito');
        del.addEventListener('click', () => {
          if (!confirm(`¿Borrar «${c.name}» de este dispositivo?`)) return;
          deleteCircuit(c.id);
          this.renderCircuitList();
        });
        li.append(info, run, share, del);
        return li;
      }),
    );
  }

  private async shareCircuit(c: Circuit) {
    const text = this.shareCircuitText(c);
    const nav = navigator as Navigator & { share?: (d: { title?: string; text?: string }) => Promise<void> };
    if (nav.share) {
      try {
        await nav.share({ title: 'AeroStrike', text });
        return;
      } catch {
        /* cancelado */
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  }

  /** Carga un circuito por código corto (Firebase) o largo (FS1.…) */
  private async fetchCircuit(raw: string): Promise<Circuit> {
    const txt = raw.trim();
    if (txt.startsWith('FS1.')) {
      const p = parseLongCode(txt);
      if (!p) throw new Error('El código del circuito no es válido.');
      return { id: `l${randomCode(7)}`, name: 'Circuito compartido', stage: p.stage, gates: p.gates, mine: false };
    }
    const code = cleanCode(txt);
    if (code.length !== 6) throw new Error('El código tiene 6 caracteres (o es un código largo que empieza por FS1.).');
    const local = loadCircuits().find((c) => c.code === code);
    if (local) return local;
    if (!firebase.enabled) throw new Error('Los códigos cortos necesitan conexión con Firebase.');
    const sc = await firebase.loadCircuit(code);
    if (!sc) throw new Error(`No existe ningún circuito con el código ${code.slice(0, 3)}-${code.slice(3)}.`);
    const gates = decodeGates(sc.g);
    if (gates.length < MIN_GATES) throw new Error('Ese circuito está dañado.');
    const c: Circuit = { id: `s${code}`, name: sc.name, stage: sc.stage, gates, code, author: sc.author, mine: false };
    upsertCircuit(c);
    return c;
  }

  private async loadCircuitFromInput() {
    const msg = $('cc-msg');
    msg.textContent = 'Buscando circuito…';
    try {
      const c = await this.fetchCircuit($<HTMLInputElement>('cc-code').value);
      msg.textContent = '';
      show('circuits', false);
      this.startRace(COURSES[0], 0, 1, undefined, undefined, c);
    } catch (e) {
      msg.textContent = (e as Error).message || 'No se pudo cargar el circuito.';
    }
  }

  /** Añade mis circuitos publicados a un selector de circuito (salas) */
  private fillCourseSelect(sel: HTMLSelectElement) {
    const keep = sel.value;
    sel.replaceChildren(...COURSES.map((c) => new Option(c.name, c.id)));
    for (const c of loadCircuits()) if (c.code) sel.append(new Option(`★ ${c.name}`, `c:${c.code}`));
    if (keep && [...sel.options].some((o) => o.value === keep)) sel.value = keep;
  }

  // ================================================================ Chat rápido
  private toggleChat(open?: boolean) {
    const el = $('chat-wheel');
    const v = open ?? el.classList.contains('hidden');
    el.classList.toggle('hidden', !v);
  }

  private sendChat(i: number) {
    const room = this.room;
    this.toggleChat(false);
    if (!room || this.chatCooldown > 0) return;
    this.chatCooldown = 1.2;
    for (const uid of room.players.keys()) if (uid !== room.uid) room.sendEvent(uid, 'chat', i);
    this.hud.chat(this.pilotName(), hex(room.myColor), `${CHAT_ICONS[i]} ${QUICK_CHAT[i]}`);
  }

  // ================================================================ Mensajes de voz
  /** Un toque: graba 5 segundos y se envía solo (no hace falta mantener pulsado) */
  private async toggleTalk() {
    const room = this.room;
    if (!room) return;
    this.voicePlayer.unlock();
    if (this.voiceRec.recording || this.talkPending) return;
    if (!VoiceRecorder.supported) {
      this.hud.toast('Este navegador no permite grabar audio', 1800);
      return;
    }
    if (!room.canTalk()) {
      this.hud.toast(`Espera: está hablando ${room.talk?.n ?? 'otro piloto'}`, 1400);
      return;
    }
    this.talkPending = true;
    this.updateTalkUi();
    try {
      // 1) Abrir el micro dentro del toque (los móviles lo exigen)
      try {
        await this.voiceRec.open();
      } catch (e) {
        console.warn('[voz] micro', e);
        const denied = /NotAllowed|Permission|denied/i.test(String((e as Error)?.name ?? e));
        this.hud.toast(denied ? 'Permite el micrófono en el navegador (icono del candado junto a la dirección)' : 'No se pudo abrir el micrófono', 3000);
        return;
      }
      // 2) Grabar YA y enviar por trozos (~0,4 s): los demás lo oyen casi en directo.
      //    Mientras llega el turno de palabra, los primeros trozos esperan en cola.
      const sid = Math.round(room.serverNow());
      let granted: boolean | null = null;
      const queue: [string, number, boolean][] = [];
      let sentLast = false;
      this.voiceRec.onChunk = (d, i, last) => {
        if (granted === true) {
          room.sendVoiceChunk(sid, i, d, last);
          if (last) sentLast = true;
        } else if (granted === null) queue.push([d, i, last]);
      };
      this.voiceRec.onDone = (clip) => {
        clearInterval(this.talkTimer);
        show('mic-live', false);
        if (!clip) this.hud.toast('No se ha oído nada: revisa el micrófono', 1600);
        else if (granted) this.hud.chat(this.pilotName(), hex(room.myColor), '🎙️ mensaje de voz enviado');
        // Soltar el turno cuando los demás hayan terminado de oírlo
        if (granted) setTimeout(() => {
          if (!this.voiceRec.recording) room.releaseTalk();
        }, 1400);
        this.updateTalkUi();
      };
      this.voiceRec.begin();
      Haptic.pickup();
      show('mic-live', true);
      clearInterval(this.talkTimer);
      this.talkTimer = window.setInterval(() => this.updateTalkUi(), 100);
      // Turno de palabra: la escritura sale ya y los trozos van justo detrás (sin esperar)
      const claim = room.claimTalkFast(VOICE_MAX_MS + 4000);
      granted = true;
      for (const [d, i, last] of queue) {
        room.sendVoiceChunk(sid, i, d, last);
        if (last) sentLast = true;
      }
      queue.length = 0;
      const ok = await claim;
      if (ok !== true) {
        granted = false;
        this.voiceRec.onDone = undefined;
        this.voiceRec.cancel();
        clearInterval(this.talkTimer);
        show('mic-live', false);
        if (ok === 'denied') this.rulesMissing('voz');
        else this.hud.toast(`Espera: está hablando ${room.talk?.n ?? 'otro piloto'}`, 1400);
        return;
      }
      void sentLast;
    } finally {
      this.talkPending = false;
      this.updateTalkUi();
    }
  }

  // ---------------------------------------------------------------- Prueba de micrófono (Ajustes)
  private micTest = new VoiceRecorder();
  private micTestTimer = 0;

  private async testMic() {
    const btn = $<HTMLButtonElement>('btn-mic-test');
    const msg = $('mic-test-msg');
    if (this.micTest.recording || btn.disabled) return;
    this.voicePlayer.unlock();
    if (!VoiceRecorder.supported) {
      msg.textContent = '❌ Este navegador no permite grabar audio.';
      return;
    }
    btn.disabled = true;
    msg.textContent = 'Pidiendo permiso para el micrófono…';
    try {
      await this.micTest.open();
    } catch (e) {
      const denied = /NotAllowed|Permission|denied/i.test(String((e as Error)?.name ?? e));
      msg.textContent = denied
        ? '❌ El navegador ha bloqueado el micrófono. Pulsa el candado junto a la dirección web y permite «Micrófono».'
        : '❌ No se encuentra ningún micrófono o lo está usando otra app.';
      btn.disabled = false;
      return;
    }
    const level = $('mic-test-level');
    this.micTest.onDone = (clip) => {
      clearInterval(this.micTestTimer);
      level.style.transform = 'scaleX(0)';
      btn.textContent = '🎙️ Probar micrófono';
      if (!clip) {
        msg.textContent = '❌ No se ha grabado nada. Revisa el micrófono.';
        btn.disabled = false;
        return;
      }
      const pcm = decodeMuLaw(clip.data);
      let ss = 0;
      for (let i = 0; i < pcm.length; i++) ss += pcm[i] * pcm[i];
      const rms = Math.sqrt(ss / pcm.length);
      if (rms < 0.004) {
        msg.textContent = '⚠️ Solo se oye silencio: puede que el micrófono esté silenciado o tapado.';
        btn.disabled = false;
        return;
      }
      msg.textContent = '▶ Reproduciendo lo que has grabado…';
      this.voicePlayer.play(clip.data, undefined, () => {
        msg.textContent = '✔ Tu micrófono funciona. Así te oyen los demás pilotos.';
        btn.disabled = false;
      });
    };
    this.micTest.begin(3000);
    btn.textContent = '🔴 Habla ahora…';
    this.micTestTimer = window.setInterval(() => {
      const left = Math.max(0, 3000 - (performance.now() - this.micTest.startedAt));
      msg.textContent = `🔴 Grabando: di algo… ${Math.ceil(left / 1000)} s`;
      level.style.transform = `scaleX(${0.05 + this.micTest.level() * 0.95})`;
    }, 80);
  }

  /** Firebase rechaza la voz o la pausa: las reglas del multijugador publicadas son antiguas */
  private rulesWarned = 0;
  private rulesMissing(what: string) {
    const msg = `No funciona la ${what} en sala: tu Firebase tiene reglas antiguas. Ejecuta «npm run deploy:multijugador» desde la carpeta nueva del proyecto.`;
    this.hud.toast(msg, 6000);
    if (!$('lobby').classList.contains('hidden')) {
      $('lobby-wait').textContent = msg;
      show('lobby-wait', true);
    }
    if (performance.now() - this.rulesWarned > 30000) {
      this.rulesWarned = performance.now();
      console.warn('[AeroStrike] ' + msg);
    }
  }

  /** Estado de los botones HABLAR (grabando, libre u ocupado por otro) */
  private updateTalkUi() {
    const room = this.room;
    const rec = this.voiceRec.recording;
    const other = room && !room.canTalk() ? room.talk : null;
    const left = rec ? Math.max(0, this.voiceRec.duration - (performance.now() - this.voiceRec.startedAt)) : 0;
    for (const id of ['btn-talk', 'btn-talk-lobby']) {
      const b = $<HTMLButtonElement>(id);
      b.classList.toggle('rec', rec);
      b.classList.toggle('busy', !!other);
      b.disabled = !!other || this.talkPending;
      const round = id === 'btn-talk';
      b.querySelector('b')!.textContent = round
        ? rec ? `🔴${Math.ceil(left / 1000)}` : other ? '🔊' : this.talkPending ? '…' : '🎙️'
        : rec ? `🔴 GRABANDO · ${Math.ceil(left / 1000)} s` : other ? `🔊 Habla ${other.n}` : this.talkPending ? '…' : '🎙️ HABLAR';
      b.title = other ? `Habla ${other.n}` : 'Hablar 3 s';
      (b.querySelector('.tk-bar') as HTMLElement).style.transform = `scaleX(${rec ? 1 - left / VOICE_MAX_MS : 0})`;
    }
    if (rec) {
      $('mic-live-time').textContent = `${Math.ceil(left / 1000)} s`;
      ($('mic-live-level') as HTMLElement).style.transform = `scaleX(${0.08 + this.voiceRec.level() * 0.92})`;
    }
  }

  /** Trozo de un mensaje de voz en directo */
  private onVoiceChunk(v: VoiceChunk) {
    if (!this.settings.voice) return;
    const color = hex(this.room?.players.get(v.u)?.color ?? 0xffffff);
    this.voicePlayer.playChunk(
      `${v.u}:${v.s}`,
      v.d,
      v.e === 1,
      () => {
        $('voice-live-name').textContent = v.n;
        ($('voice-live') as HTMLElement).style.setProperty('--vc', color);
        show('voice-live', true);
        this.hud.chat(v.n, color, '🔊 mensaje de voz');
        this.updateTalkUi();
      },
      () => {
        show('voice-live', false);
        this.updateTalkUi();
      },
    );
  }

  private onVoice(v: { from: string; n: string; d: string }) {
    if (!this.settings.voice) return;
    const color = hex(this.room?.players.get(v.from)?.color ?? 0xffffff);
    this.voicePlayer.play(
      v.d,
      () => {
        $('voice-live-name').textContent = v.n;
        ($('voice-live') as HTMLElement).style.setProperty('--vc', color);
        show('voice-live', true);
        this.hud.chat(v.n, color, '🔊 mensaje de voz');
      },
      () => show('voice-live', false),
    );
  }

  // ================================================================ Perfil en la nube
  private renderCloud() {
    const c = this.cloud;
    const info = $('cloud-info');
    const on = c.enabled;
    const toggle = $('set-cloud') as HTMLButtonElement;
    toggle.disabled = !c.available;
    toggle.setAttribute('aria-pressed', String(on && c.available));
    toggle.querySelector('b')!.textContent = on && c.available ? 'Sí' : 'No';
    ($('btn-cloud-restore') as HTMLButtonElement).disabled = !c.available;
    show('cloud-code-row', on && c.available);
    $('cloud-code').textContent = formatRecovery(c.code);
    if (!c.available) info.textContent = 'Necesita el juego conectado a Firebase (en la versión publicada funciona).';
    else if (!on) info.textContent = 'Guarda créditos, aviones, logros, récords y circuitos en la nube. Con tu código de recuperación lo recuperas en otro móvil o navegador.';
    else info.textContent = c.lastSync ? `Última copia: ${new Date(c.lastSync).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })}. Se guarda sola cada 2 minutos.` : 'Aún no hay copia: pulsa «Guardar ahora».';
  }

  private async cloudSaveNow(force: boolean) {
    const res = await this.cloud.save(this.pilotName(), () => this.progress.flush(), force);
    $('cloud-msg').textContent = res === 'saved' ? 'Copia guardada en la nube ✔' : res === 'same' ? 'La copia ya estaba al día ✔' : 'No se pudo guardar. Comprueba la conexión (y que Firestore esté creado).';
    this.renderCloud();
  }

  private async cloudRestore() {
    const code = $<HTMLInputElement>('cloud-restore-code').value;
    if (!confirm('Se sustituirá el progreso de este dispositivo por el de la copia. ¿Continuar?')) return;
    $('cloud-msg').textContent = 'Recuperando…';
    try {
      this.progress.locked = true;
      const name = await this.cloud.restore(code);
      if (name) {
        this.settings.name = name.slice(0, 16);
        saveSettings(this.settings);
      }
      $('cloud-msg').textContent = 'Perfil recuperado. Reiniciando el juego…';
      setTimeout(() => location.reload(), 900);
    } catch (e) {
      this.progress.locked = false;
      $('cloud-msg').textContent = (e as Error).message || 'No se pudo recuperar.';
    }
  }

  // ================================================================ Santuario del cielo
  private landOn(realm: FloatingRealm) {
    const f = this.flight;
    this.landed = realm;
    f.frozen = true;
    f.pos.set(realm.pad.x, realm.pad.y + 3.2, realm.pad.z);
    f.pitch = 0;
    f.roll = 0;
    f.speed = BRAKE_KMH / KMH;
    this.hp = this.maxHp;
    this.guns.refill();
    this.missiles.addMissiles(this.missiles.max);
    this.jet.shimmer = false;
    this.usedWonders.clear();
    this.audio.gate(true);
    Haptic.gate();
    this.fx.sparks(f.pos, null, 80, 60);
    this.stunts.trick('Aterrizaje perfecto', 300);
    this.earn(20);
    this.renderWonders();
    show('sanctuary', true);
  }

  private takeOff() {
    const f = this.flight;
    show('sanctuary', false);
    this.landed = null;
    f.frozen = false;
    f.speed = CRUISE_KMH / KMH;
    f.burst = 2.5;
    // Despegue vertical: sube por encima de los picos y árboles antes de nivelar
    f.pos.y += 12;
    f.pitch = 1.1;
    this.invuln = 3;
    this.rockGrace = 3;
    this.rainbowT = 5;
    this.audio.boostRing();
    this.hud.toast('¡Despegue mágico!', 1200);
    // Cada despegue del santuario enciende un minuto de cielo de aurora
    if (this.aurora) this.auroraT = Math.max(this.auroraT, 60);
    else this.startAurora(60);
    this.timer.update();
  }

  private renderWonders() {
    // Una sola mejora por aterrizaje: elegir tiene peso y el panel se cierra rápido
    const W: { id: string; icon: string; name: string; desc: string }[] = [
      { id: 'tree', icon: '🛡️', name: 'Escudo Ancestral', desc: '+50 % de blindaje y autorreparación durante 3 minutos.' },
      { id: 'birds', icon: '🔥', name: 'Escuadrón Fénix', desc: 'Tres aves de luz te escoltan 3 minutos y abaten drones, globos y enemigos.' },
      { id: 'well', icon: '🎰', name: 'Ruleta de la Fortuna · 50 créditos', desc: 'Premio al azar: 250 créditos, turbo infinito, una pieza legendaria en el radar… o nada.' },
    ];
    const chosen = this.usedWonders.size > 0;
    $('wonder-list').replaceChildren(
      ...W.map((w) => {
        const b = document.createElement('button');
        const used = this.usedWonders.has(w.id);
        b.className = `wonder${used ? ' used' : ''}`;
        b.disabled = chosen || (w.id === 'well' && this.progress.p.credits < 50);
        b.innerHTML = '<span class="wi"></span><b></b><small></small>';
        (b.querySelector('.wi') as HTMLElement).textContent = w.icon;
        (b.querySelector('b') as HTMLElement).textContent = w.name;
        (b.querySelector('small') as HTMLElement).textContent = w.desc;
        b.addEventListener('click', () => this.useWonder(w.id));
        return b;
      }),
    );
  }

  private useWonder(id: string) {
    const realm = this.landed;
    if (!realm || this.usedWonders.size > 0) return;
    this.usedWonders.add(id);
    Haptic.pickup();
    const f = this.flight;
    switch (id) {
      case 'tree':
        realm.awakenTree();
        this.blessT = 180;
        this.maxHp = Math.round(100 * this.progress.modifiers.armor * 1.5);
        this.hp = this.maxHp;
        this.audio.gate(true);
        this.hud.split('🛡️ ESCUDO ANCESTRAL: +50 % BLINDAJE', 'good');
        break;
      case 'birds':
        this.birds?.dispose();
        this.birds = new LightBirds(this.scene, f.pos);
        this.birdsT = 180;
        this.audio.ring();
        this.hud.split('🔥 ¡ESCUADRÓN FÉNIX EN FORMACIÓN!', 'good');
        break;
      case 'well': {
        if (this.progress.p.credits < 50) {
          this.usedWonders.delete(id);
          return;
        }
        this.progress.p.credits -= 50;
        this.progress.save();
        const r = Math.random();
        if (r < 0.35) {
          this.earn(250);
          this.hud.split('🎰 ¡PREMIO GORDO: 250 CRÉDITOS!', 'good');
          this.audio.gate(true);
        } else if (r < 0.6) {
          this.turbo = 45;
          this.hud.split('🎰 ¡TURBO INFINITO 45 s AL DESPEGAR!', 'good');
          this.audio.boostRing();
        } else if (r < 0.8) {
          const p = this.skyfun?.revealPiece(f.pos);
          this.hud.split(p ? '🎰 ¡PIEZA LEGENDARIA REVELADA EN EL RADAR (?)!' : '🎰 YA TIENES TODAS LAS PIEZAS DE ESTE ESCENARIO: +100', 'good');
          if (!p) this.earn(100);
          this.audio.ring();
        } else {
          this.earn(10);
          this.hud.split('🎰 SIN PREMIO ESTA VEZ… (recuperas 10 créditos)', 'neutral');
          this.audio.empty();
        }
        break;
      }
    }
    this.renderWonders();
  }

  /** Oscurece el cielo y muestra auroras boreales y estrellas */
  private startAurora(seconds: number) {
    this.auroraT = seconds;
    if (!this.aurora) this.aurora = new AuroraSky(this.scene);
    const u = (this.sky.mesh.material as THREE.ShaderMaterial).uniforms as { uTop: { value: THREE.Color }; uHorizon: { value: THREE.Color } };
    u.uTop.value.set(0x040818);
    u.uHorizon.value.set(0x0c1e34);
    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.set(0x0c1a2c);
    if (this.scene.background instanceof THREE.Color) this.scene.background.set(0x0c1a2c);
    this.hemi.intensity *= 0.45;
    this.sun.intensity *= 0.25;
    this.audio.gate(true);
  }

  private endAurora() {
    this.aurora?.dispose();
    this.aurora = null;
    this.auroraT = 0;
    // El clima vuelve a poner cielo, niebla y luces a sus valores
    this.weather?.set(this.weather.kind);
  }

  private updateWonders(dt: number) {
    const f = this.flight;
    this.fastWarnT = Math.max(0, this.fastWarnT - dt);
    this.rockGrace = Math.max(0, this.rockGrace - dt);
    // Bendición del árbol
    if (this.blessT > 0) {
      this.blessT -= dt;
      if (this.alive) this.hp = Math.min(this.maxHp, this.hp + 3 * dt);
      if (this.blessT <= 0) {
        this.maxHp = Math.round(100 * this.progress.modifiers.armor);
        this.hp = Math.min(this.hp, this.maxHp);
        this.hud.toast('El Escudo Ancestral se agota', 1500);
      }
    }
    // Aves de luz
    if (this.birds) {
      this.birdsT -= dt;
      this.birds.update(dt, this.time, f.pos, this.jet.group.quaternion, this.enemyTargets(), (t) => this.onMyHit(t, 12, false));
      if (this.birdsT <= 0) {
        this.birds.dispose();
        this.birds = null;
        this.hud.toast('El Escuadrón Fénix se retira', 1500);
      }
    }
    // Aurora
    if (this.aurora) {
      this.auroraT -= dt;
      this.aurora.update(this.time, this.camera, Math.min(1, this.auroraT / 4));
      if (this.auroraT <= 0) this.endAurora();
    }
    // Estela arcoíris al despegar
    if (this.rainbowT > 0 && this.alive) {
      this.rainbowT -= dt;
      const c = new THREE.Color().setHSL((this.time * 0.8) % 1, 0.9, 0.6).getHex();
      this.fx.formationSmoke(f.pos, f.forward().negate(), c);
    }
  }

  private endWonders() {
    this.birds?.dispose();
    this.birds = null;
    this.birdsT = 0;
    if (this.aurora) this.endAurora();
    if (this.blessT > 0) {
      this.blessT = 0;
      this.maxHp = Math.round(100 * this.progress.modifiers.armor);
      this.hp = Math.min(this.hp, this.maxHp);
    }
    if (this.landed) {
      this.landed = null;
      this.flight.frozen = false;
    }
    show('sanctuary', false);
    this.rainbowT = 0;
    this.jet.shimmer = false;
  }

  private restartRace() {
    if (this.isDaily) this.startDaily();
    else this.startRace(this.courseDef, 0, 1, undefined, undefined, this.customCircuit ?? undefined);
  }

  /** «¡Seguir!»: otra vuelta al mismo circuito; el cronómetro total sigue */
  private continueRace() {
    const race = this.race;
    if (!race || !race.finished || this.room) return;
    race.continueLap();
    if (!this.alive) {
      const p = race.respawnPoint();
      this.spawnAt(p.pos, p.yaw);
    }
    this.flight.frozen = false;
    this.setScreen('playing');
    this.hud.countdown(`Vuelta ${race.lap}`, 1200);
    this.audio.countdown(true);
  }

  /** Fin de una vuelta extra */
  private onLapFinished(lapTime: number, total: number, lap: number) {
    this.screen = 'results';
    this.earn(40);
    this.progress.add('races');
    const race = this.race!;
    this.hud.split(`VUELTA ${lap} · ${formatTime(lapTime)}`, lapTime <= race.bestLap ? 'good' : 'neutral');
    $('rr-title').textContent = `¡Vuelta ${lap} completada!`;
    $('rr-time').textContent = formatTime(lapTime);
    $('rr-course').textContent = `${race.course.name} · ${lap} vueltas en ${formatTime(total)} · mejor vuelta ${formatTime(race.bestLap)}`;
    $('rr-credits').textContent = `+${this.sessionCredits} créditos`;
    $('rr-splits').replaceChildren();
    $('rr-msg').textContent = 'Solo la primera vuelta cuenta para los récords y la clasificación.';
    show('rr-room', false);
    show('rr-solo-actions', true);
    show('btn-rr-continue', true);
    show('btn-rr-replay', true);
    setTimeout(() => {
      if (this.screen === 'results' && !this.replaying) this.setScreen('results');
    }, 1500);
  }

  /** Volver al último hito (penalización de tiempo) */
  resetToRoute() {
    if (!this.race?.started || this.race.finished || this.screen !== 'playing' || !this.alive) return;
    this.race.penalty(ROUTE_PENALTY);
    const p = this.race.respawnPoint();
    this.spawnAt(p.pos, p.yaw);
    this.routeBest = Infinity;
    this.offRouteT = 0;
    this.hud.offRoute(false);
    this.hud.toast(`De vuelta a la ruta · +${ROUTE_PENALTY} s`, 1500);
  }

  private updateMenu(dt: number) {
    this.updateAutopilot(dt);
    this.audio.engine(0, 0, false);
  }

  /** Vuelo automático de fondo (menú, sala, resultados) */
  private updateAutopilot(dt: number) {
    if (!this.alive) {
      this.respawnTimer -= dt;
      if (this.respawnTimer <= 0) this.spawnAt(new THREE.Vector3(this.flight.pos.x, this.safeAltitude(this.flight.pos.x, this.flight.pos.z), this.flight.pos.z), this.flight.yaw);
      return;
    }
    this.flight.frozen = false;
    const cruiseAlt = Math.max(420, this.gen.maxHeightNear(this.flight.pos.x, this.flight.pos.z, 300) + 120);
    const input = { x: 0.18, y: THREE.MathUtils.clamp((cruiseAlt - this.flight.pos.y) / 200, -1, 1), boost: false, climb: false };
    this.prevPos.copy(this.flight.pos);
    this.flight.update(dt, input);
    this.myTarget.vel.copy(this.flight.forward()).multiplyScalar(this.flight.speed);
    if (this.race) this.race.update(dt, this.flight.pos, this.flight.pos, this.time);
    const h = this.gen.heightAt(this.flight.pos.x, this.flight.pos.z);
    if (this.flight.pos.y < h + 5) this.flight.pos.y = h + 60;
    const q = this.jet.group.quaternion;
    const tips = this.jet.wingTips.map((t) => t.clone().applyQuaternion(q).add(this.jet.group.position));
    this.contrails.update(tips);
  }

  private lastHudDt = 0;
  /** Camino que dibuja la estela: hasta el siguiente hito y el posterior (o el reparto) */
  private routeEnd = Infinity;
  private routePoints(): THREE.Vector3[] | null {
    const f = this.flight;
    const fwd = f.forward();
    const start = f.pos.clone().addScaledVector(fwd, 55);
    this.routeEnd = Infinity;
    if (this.race && !this.race.finished) {
      const gates = this.race.course.gates;
      const pts = [start];
      let i = this.race.nextGate;
      for (let k = 0; k < 2; k++) {
        const g = gates[i];
        const dir = new THREE.Vector3(-Math.sin(g.yaw), 0, -Math.cos(g.yaw));
        // entrar de frente y salir recto por el hito
        const before = g.pos.clone().addScaledVector(dir, -140);
        if (before.distanceTo(start) > 160) pts.push(before);
        pts.push(g.pos.clone());
        if (k === 0) this.routeEnd = pts.length - 1;
        pts.push(g.pos.clone().addScaledVector(dir, 120));
        if (i === 0) break; // la meta es el final
        i = (i + 1) % gates.length;
      }
      return pts;
    }
    if (this.delivery && !this.delivery.over) {
      const t = this.delivery.target;
      return [start, t.clone()];
    }
    return null;
  }

  private updateHud() {
    const f = this.flight;
    let scoreLabel = 'Anillos';
    let scoreValue = String(this.ringCount);
    let navTarget: THREE.Vector3 | null = null;
    let navLabel = '';
    let navGate = false;
    let navDist: number | undefined;
    const items: RadarItem[] = [];
    let route: THREE.Vector3[] = [];
    let arrowTarget: THREE.Vector3 | null = null;
    let arrowColor: number | undefined;

    if (this.race) {
      scoreLabel = 'Hito';
      scoreValue = `${Math.min(this.race.passed + 1, this.race.totalCheckpoints)}/${this.race.totalCheckpoints}`;
      if (!this.race.finished) {
        navTarget = this.race.nextGatePos;
        navGate = true;
        navLabel = this.race.nextGate === 0 ? 'META' : `HITO ${this.race.nextGate}`;
        arrowTarget = navTarget;
        items.push({ pos: navTarget, kind: 'gate', label: this.race.nextGate === 0 ? 'M' : String(this.race.nextGate) });
        if (this.race.nextGate !== 0) items.push({ pos: this.race.followingGatePos, kind: 'gate2' });
        route = [f.pos, navTarget, ...(this.race.nextGate !== 0 ? [this.race.followingGatePos] : [])];
      }
      if (this.ghost && !this.ghost.finished) items.push({ pos: this.ghost.pos, kind: 'ghost' });
      if (this.worldGhost && !this.worldGhost.finished) items.push({ pos: this.worldGhost.pos, kind: 'ghost', color: '#ffd040' });
      for (const r of this.rivals) if (!r.ghost.finished) items.push({ pos: r.ghost.pos, kind: 'ghost', color: r.color });
      // Aros dorados fuera de ruta cercanos
      for (const b of this.race.course.bonuses) if (b.kind === 'gold' && !this.race.isTaken(b.id) && b.pos.distanceTo(f.pos) < 1500) items.push({ pos: b.pos, kind: 'power', color: '#ffc840' });
      // Cronómetro con la siguiente medalla a batir
      if (this.race.lap === 1) {
        const mt = medalTimes(this.race.course);
        const t = this.race.started ? this.race.time : 0;
        const next = t <= mt.gold ? `🥇 ${formatTime(mt.gold)}` : t <= mt.silver ? `🥈 ${formatTime(mt.silver)}` : t <= mt.bronze ? `🥉 ${formatTime(mt.bronze)}` : '';
        this.hud.medalTarget(next ? `Siguiente medalla ${next}` : 'Sin medalla esta vez: ¡termina igualmente!');
      } else this.hud.medalTarget(`Vuelta ${this.race.lap}`);
      this.hud.setTimer(formatTime(this.race.started ? this.race.time : 0));
    } else if (this.battle) {
      scoreLabel = 'Derribos';
      scoreValue = String(this.battle.me?.kills ?? 0);
      const enemies = this.enemyTargets().filter((t) => t.alive);
      let nearest: Target | null = null;
      let nd = Infinity;
      for (const t of enemies) {
        const pi = this.pilotInfo(t.id);
        items.push({ pos: t.pos, kind: 'enemy', icon: pi.icon, color: pi.teamColor });
        const d = t.pos.distanceTo(f.pos);
        if (d < nd) {
          nd = d;
          nearest = t;
        }
      }
      for (const t of [...this.remotes.targets(), ...this.bots.map((b) => b.target)]) {
        if (t.alive && !this.battle.enemies(this.myId, t.id)) {
          const pi = this.pilotInfo(t.id);
          items.push({ pos: t.pos, kind: 'ally', icon: pi.icon, color: pi.teamColor });
        }
      }
      if (nearest && nd > 700) {
        arrowTarget = nearest.pos;
        arrowColor = 0xff4040;
        navTarget = nearest.pos;
        navLabel = nearest.name?.toUpperCase() ?? '';
      }
    } else {
      if (this.room) {
        scoreLabel = 'Anillos equipo';
        scoreValue = String(this.room.rings.size);
        for (const t of this.remotes.targets()) {
          if (!t.alive) continue;
          const pi = this.pilotInfo(t.id);
          items.push({ pos: t.pos, kind: 'ally', icon: pi.icon, color: pi.color });
        }
        if (this.leashTarget) {
          arrowTarget = this.leashTarget;
          arrowColor = 0x5cff8a;
        }
      } else if (this.kills > 0) {
        scoreLabel = 'Anillos · Drones';
        scoreValue = `${this.ringCount} · ${this.kills}`;
      }
      if (this.screen === 'playing' && this.alive) navTarget = this.rings.nearest(f.pos);
      // Mundo abierto: el destino del viaje manda sobre los aros
      const o = this.stage.open;
      if (o?.to && this.stream && this.screen === 'playing') {
        const [dx, dz] = this.stream.toWorld(o.to.lat, o.to.lon);
        const dest = new THREE.Vector3(dx, f.pos.y, dz);
        const dist = Math.hypot(dx - f.pos.x, dz - f.pos.z);
        // Marcador a 3 km en la dirección del destino (el real está más allá de lo que se dibuja)
        navTarget = dist > 3000 ? f.pos.clone().add(dest.sub(f.pos).setLength(3000)) : dest;
        navDist = dist;
        navLabel = o.to.name.toUpperCase();
        navGate = true;
        arrowTarget = navTarget;
        arrowColor = 0x40d0ff;
      }
      for (const d of this.drones.list) if (d.alive) items.push({ pos: d.pos, kind: 'drone' });
    }
    if (this.mode !== 'race') {
      for (const p of this.powerups.positions()) items.push({ pos: p.pos, kind: 'power', color: POWER_INFO[p.kind].css });
      if (this.mode === 'free') {
        for (const r of this.rings.list()) items.push({ pos: r.pos, kind: 'ring', color: RING_INFO[r.kind].css });
      }
    }

    // Objetivos de los modos especiales (marcador, flecha y radar)
    if (this.delivery && !this.delivery.over) {
      const pick = this.delivery.state === 'pickup';
      const target: THREE.Vector3 = this.delivery.target;
      navTarget = target;
      navGate = true;
      navLabel = pick ? 'RECOGER' : 'ENTREGAR';
      arrowTarget = target;
      arrowColor = pick ? 0x5cff8a : 0xffa040;
      items.push({ pos: target, kind: 'gate', color: pick ? '#5cff8a' : '#ffa040' });
    }
    if (this.war) {
      for (const r of this.war.radar()) items.push({ pos: r.pos, kind: r.kind, color: r.color });
      if (this.war.nav) {
        navTarget = this.war.nav;
        navLabel = this.war.navLabel;
        navGate = true;
        arrowTarget = this.war.nav;
        arrowColor = 0xff7040;
      }
      scoreLabel = 'Derribos';
      scoreValue = String(this.kills);
    }
    if (this.zone) {
      navTarget = this.zone.center;
      navGate = true;
      navLabel = 'ZONA';
      if (!this.zone.contains(f.pos)) {
        arrowTarget = this.zone.center;
        arrowColor = 0xffd040;
      }
      items.push({ pos: this.zone.center, kind: 'gate', color: '#ffd040' });
    }
    if (this.battle?.config.kind === 'tag') {
      const it = this.battle.it;
      const holder = this.allPlanes().find((p) => p.id === it);
      if (it === this.myId) {
        let best: Target | null = null;
        let bd = Infinity;
        for (const p of this.allPlanes()) {
          if (p.id === this.myId || !p.alive) continue;
          const d = p.pos.distanceTo(f.pos);
          if (d < bd) {
            bd = d;
            best = p;
          }
        }
        if (best) {
          arrowTarget = best.pos;
          arrowColor = 0xff4040;
        }
      } else if (holder) {
        navTarget = holder.pos;
        navLabel = 'LA LLEVA';
      }
    }
    if (this.mode === 'waves') scoreLabel = 'Derribos';
    if (this.mode === 'editor') {
      scoreLabel = 'Hitos';
      scoreValue = `${Math.max(0, this.editGates.length - 1)}`;
      navTarget = null;
      this.editGates.forEach((g, i) => items.push({ pos: new THREE.Vector3(g.x, g.y, g.z), kind: 'gate', label: i === 0 ? 'M' : String(i) }));
    }
    // Eventos de la ciudad
    const eh = this.cityEvents?.hud(f.pos) ?? null;
    const sb = this.skyfun?.banner ?? null;
    if (this.cityEvents || this.skyfun) this.hud.banner(eh ? eh.banner : sb ? sb.text : null, eh ? eh.kind : sb?.kind);
    if (this.skyfun && this.mode === 'free') this.skyfun.radar(items, f.pos);
    if (eh) {
      for (const it of eh.items) items.push({ pos: it.pos, kind: it.kind, color: it.color });
      if (eh.nav) {
        navTarget = eh.nav;
        navLabel = eh.navLabel;
        navGate = true;
        if (eh.nav.distanceTo(f.pos) > 250) {
          arrowTarget = eh.nav;
          arrowColor = eh.navColor;
        }
      }
    }
    // Supervivencia: zona en el radar y flecha si estás fuera
    const circles: { pos: THREE.Vector3; r: number; color: string }[] = [];
    if (this.storm) {
      circles.push({ pos: this.storm.center, r: this.storm.radius, color: 'rgba(170,110,255,0.9)' });
      if (this.storm.outside(f.pos) > -60) {
        arrowTarget = this.storm.center.clone().setY(f.pos.y);
        arrowColor = 0xa070ff;
      }
    }
    // Jefe final: el dirigible y su parte vulnerable más cercana
    if (this.boss && !this.boss.defeated) {
      const boss = this.boss;
      items.push({ pos: boss.pos, kind: 'enemy', color: '#ff6a2a', label: 'J' });
      let best: Target | null = null;
      let bd = Infinity;
      for (const t of boss.targets()) {
        const d = t.pos.distanceTo(f.pos);
        if (d < bd) {
          bd = d;
          best = t;
        }
      }
      if (best && !lockFor(this)) {
        navTarget = best.pos;
        navLabel = (best.name ?? '').toUpperCase();
        navGate = false;
      }
      if (boss.pos.distanceTo(f.pos) > 900) {
        arrowTarget = boss.pos;
        arrowColor = 0xff6a2a;
      }
    }

    const lock = this.alive && this.screen === 'playing' ? this.guns.lock : null;
    this.hud.update({
      flight: f,
      scoreLabel,
      scoreValue,
      groundClearance: f.pos.y - this.gen.heightAt(f.pos.x, f.pos.z),
      navTarget,
      navLabel,
      navGate,
      navDist,
      speedMul: this.cruise,
      camera: this.camera,
      cockpit: this.rig.mode === 'cockpit' && this.alive,
      hp01: this.hp / this.maxHp,
      ammo: this.guns.ammo,
      infiniteAmmo: !!this.battle,
      maxAmmo: this.guns.maxAmmo,
      lockPos: lock?.pos ?? null,
      lockDist: lock ? lock.pos.distanceTo(this.flight.pos) : 0,
      lockStrength: this.guns.lockStrength,
      lockName: lock?.name,
    });
    this.hud.setWeapons(this.missiles.count, this.missiles.flares, this.missiles.myFlareWindow > 0);
    const pws: { name: string; color: string; left: number; total: number }[] = [];
    if (this.shield > 0) pws.push({ name: 'Escudo', color: POWER_INFO.shield.css, left: this.shield, total: POWER_INFO.shield.duration });
    if (this.doubleDamage > 0) pws.push({ name: 'Doble daño', color: POWER_INFO.damage.css, left: this.doubleDamage, total: POWER_INFO.damage.duration });
    if (this.turbo > 0) pws.push({ name: 'Turbo', color: POWER_INFO.turbo.css, left: this.turbo, total: POWER_INFO.turbo.duration });
    this.hud.setPowerups(pws);
    if (this.skyfun?.revealed && !this.landed) {
      arrowTarget = this.skyfun.revealed.pos;
      arrowColor = 0xffd040;
    }
    // Retos: aros en el radar; flecha al siguiente si no hay otro objetivo
    if (this.missions) {
      // Del reto, solo el siguiente objetivo (no todos los aros)
      const mt = this.missions.nearest(f.pos);
      if (mt) items.push({ pos: mt, kind: 'gate2', color: '#b080ff' });
      if (!arrowTarget && !this.race && this.mode !== 'delivery') {
        const t = this.missions.nearest(f.pos);
        if (t && t.distanceTo(f.pos) > 120 && t.distanceTo(f.pos) < 4000) {
          arrowTarget = t;
          arrowColor = 0xb080ff;
        }
      }
    }
    // Minas y barreras: solo las que están cerca (peligro inmediato)
    if (this.hazards) for (const p of this.hazards.radarPoints(f.pos)) if (p.distanceTo(f.pos) < 500) items.push({ pos: p, kind: 'drone', color: '#ff4040' });
    for (const c of this.chutes.list) {
      if (!c.rescuable) continue;
      items.push({ pos: c.pos, kind: 'gate', color: '#5cff8a', label: '+' });
      if (!arrowTarget && c.pos.distanceTo(f.pos) < 4000) {
        arrowTarget = c.pos;
        arrowColor = 0x5cff8a;
      }
    }
    this.updateMissionHud();
    this.radar.draw(f.pos, f.yaw, this.radarFilter(items, f.pos), route, circles);
    const night = this.stage.night;
    const trailColor = this.race ? (this.race.nextGate === 0 ? 0xffc040 : night ? 0x9fe8ff : 0xfff0a0) : 0xffb060;
    this.trail.update(this.lastHudDt, this.screen === 'playing' && this.alive ? this.routePoints() : null, trailColor, this.routeEnd);
    this.hud.combo(this.stunts.combo);
    // Etiquetas de los demás pilotos
    const tags = [];
    if (this.screen === 'playing' || this.screen === 'results') {
      const others: Target[] = this.hover ? [] : [...this.remotes.targets(), ...this.bots.map((b) => b.target)];
      // El blanco al que apuntamos ya lleva su nombre en la mira: sin etiqueta encima que la tape
      const aimed = this.alive ? this.guns.lock : null;
      for (const t of others) {
        if (!t.alive || t === aimed) continue;
        const pi = this.pilotInfo(t.id);
        const tagMode = this.battle?.config.kind === 'tag';
        const enemy = tagMode ? t.id === this.battle!.it : this.battle ? this.battle.enemies(this.myId, t.id) : false;
        // Vida de bots y jugadores remotos (0..100)
        const hpRaw = this.bots.find((b) => b.target === t)?.hp ?? this.remotes.get(t.id)?.hp;
        const hp = hpRaw === undefined ? undefined : hpRaw / 100;
        tags.push({ id: t.id, name: pi.name, glyph: ICON_GLYPH[pi.icon], color: pi.teamColor, pos: t.pos, enemy, av: this.settings.avatarSize ? pi.av : null, hp });
      }
      // Rasante GP: los demás jugadores de la sala van como naves de la carrera (no como aviones remotos)
      if (this.hover)
        for (const r of this.hover.racers) {
          if (!r.remote || !r.fl) continue;
          const pi = this.pilotInfo(r.remote);
          tags.push({ id: r.id, name: pi.name, glyph: ICON_GLYPH[pi.icon], color: pi.teamColor, pos: r.fl.pos, enemy: false, av: pi.av });
        }
      for (const [i, r] of this.rivals.entries()) if (!r.ghost.finished) tags.push({ id: `rival${i}`, name: `${r.label}: ${r.name}`, glyph: '👻', color: r.color, pos: r.ghost.pos, enemy: false });
    }
    this.hud.updatePilots(this.camera, f.pos, tags, this.settings.avatarSize);
    // Barras de vida del resto de enemigos: drones, misiones de guerra y jefe final
    const bars: HealthBar[] = [];
    if (this.screen === 'playing') {
      bars.push(...this.drones.healthBars());
      if (this.war) bars.push(...this.war.healthBars());
      if (this.boss) bars.push(...this.boss.healthBars());
    }
    this.hud.updateHealthBars(this.camera, f.pos, bars);
    // Estelas largas de los demás aviones, del color de cada uno
    if (this.otherTrails) {
      const tr: { id: string; pos: THREE.Vector3; alive: boolean; color: string }[] = [];
      if (this.screen === 'playing' || this.screen === 'results') {
        for (const t of [...this.remotes.targets(), ...this.bots.map((b) => b.target)]) tr.push({ id: t.id, pos: t.pos, alive: t.alive, color: this.pilotInfo(t.id).teamColor });
      }
      this.otherTrails.update(tr);
    }
    this.arrow.update(f.pos, f.yaw, arrowTarget, this.alive && this.screen === 'playing' && this.rig.mode !== 'cockpit' && this.rig.mode !== 'top', arrowColor);
    if (this.rig.mode === 'cockpit') this.layoutControls();
  }

  /**
   * El radar solo enseña lo importante: objetivos, hitos y pilotos siempre; del resto,
   * únicamente lo más cercano (unos pocos aros, recompensas, drones y puntos de interés).
   */
  private radarFilter(items: RadarItem[], me: THREE.Vector3): RadarItem[] {
    const keep: RadarItem[] = [];
    const groups = new Map<string, { it: RadarItem; d: number }[]>();
    const caps: Record<string, [number, number]> = {
      ring: [4, 1500],
      power: [2, 900],
      poi: [3, 1600],
      drone: [5, 1300],
      enemy: [8, 4000],
    };
    for (const it of items) {
      // Siempre: hitos, objetivos, fantasmas, pilotos (con icono) y marcas especiales
      if (it.kind === 'gate' || it.kind === 'gate2' || it.kind === 'ghost' || it.kind === 'ally' || it.icon || (it.label && it.label !== '?' && it.kind !== 'power') || it.label === '?') {
        keep.push(it);
        continue;
      }
      const key = it.kind === 'power' && it.label ? 'poi' : it.kind;
      const cap = caps[key];
      if (!cap) {
        keep.push(it);
        continue;
      }
      const d = it.pos.distanceTo(me);
      if (d > cap[1]) continue;
      let g = groups.get(key);
      if (!g) groups.set(key, (g = []));
      g.push({ it, d });
    }
    for (const [key, g] of groups) {
      g.sort((a, b) => a.d - b.d);
      for (const x of g.slice(0, caps[key][0])) keep.push(x.it);
    }
    return keep;
  }

  private resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.bloom.resolution.set(Math.round(w * this.gfx.bloomScale), Math.round(h * this.gfx.bloomScale));
    this.pixelPass?.uniforms.uRes.value.set(Math.max(1, Math.round(w * this.renderer.getPixelRatio())), Math.max(1, Math.round(h * this.renderer.getPixelRatio())));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.layoutControls();
  }

  // ================================================================ Repetición
  startReplay(returnTo: string) {
    if (!this.recorder.hasContent) return;
    const paint = this.progress.paint;
    const rec = this.recorder.snapshot(this.myId, [paint.body, paint.accent], this.progress.p.plane);
    if (!this.replayer.start(rec)) return;
    this.replaying = true;
    this.replayReturn = returnTo;
    for (const id of ['crash', 'race-results', 'battle-results', 'pause', 'summary']) show(id, false);
    this.hud.show(false);
    this.jet.group.visible = false;
    this.arrow.update(this.flight.pos, 0, null, false);
    show('replay-ui', true);
    $('replay-label').textContent = this.replayer.label;
    this.audio.engine(0, 0, false);
  }

  endReplay() {
    if (!this.replaying) return;
    this.replayer.stop();
    this.replaying = false;
    show('replay-ui', false);
    this.camera.fov = 62;
    this.camera.updateProjectionMatrix();
    this.rig.snap();
    this.hud.show(this.screen === 'playing' || this.screen === 'crashed' || this.screen === 'results');
    if (this.replayReturn) show(this.replayReturn, true);
    this.replayReturn = null;
  }

  // ================================================================ Resultados
  private fillCrashPanel() {
    const rings = this.ringCount;
    const key = `best.${this.stage.id}`;
    const prevBest = Number(store.get(key) ?? 0);
    const best = Math.max(prevBest, rings);
    store.set(key, String(best));
    $('crash-rings').textContent = String(rings);
    $('crash-kills').textContent = String(this.kills);
    $('crash-best').textContent = String(best);
    $('crash-credits').textContent = `+${this.sessionCredits} créditos`;
    show('btn-crash-replay', this.recorder.hasContent);
    const msg = $('crash-msg');
    msg.textContent = rings > prevBest && rings > 0 ? '¡Nuevo récord personal!' : '';
    if (firebase.enabled && rings > 0) {
      firebase
        .submit(this.stage.id, this.pilotName(), rings, this.flight.maxSpeedKmh)
        .then((saved) => {
          if (saved) msg.textContent = '¡Nuevo récord guardado en la clasificación!';
        })
        .catch(() => undefined);
    }
  }

  private onRaceFinished(time: number, splits: number[], best: boolean) {
    this.screen = 'results';
    const id = this.race!.course.id;
    // Fantasma
    const prevGhost = this.ghost?.data.time;
    const ghostData = this.ghostRec.data(this.race!.elapsed);
    if (best) saveGhost(id, ghostData);
    const worldPrev = this.worldGhost?.data.time;
    if (worldPrev !== undefined && this.race!.elapsed < worldPrev) this.recorder.highlight('¡Fantasma dorado batido!');
    if (prevGhost !== undefined && time < prevGhost) {
      this.progress.add('ghostBeaten');
      this.recorder.highlight('¡Fantasma batido!');
    }
    this.progress.add('races');
    this.earn(60 + (best ? 40 : 0));
    let streakMsg = '';
    if (this.isDaily) {
      // Cuenta como desafío del día la primera vez, sea de día o de noche
      const firstToday = this.dailyBest() === undefined;
      const prev = this.progress.p.daily[this.dailyKey] ?? Infinity;
      this.progress.p.daily[this.dailyKey] = Math.min(prev, time);
      this.progress.save();
      if (firstToday) {
        this.progress.add('dailies');
        this.earn(120);
        const n = this.bumpStreak();
        const bonus = 40 * Math.min(n, 10);
        this.earn(bonus);
        streakMsg = `🔥 Racha de ${n} ${n === 1 ? 'día' : 'días'} · +${bonus} créditos`;
      }
    }
    // Medallas (se premia la primera vez que se consigue cada una)
    const medal = medalFor(this.race!.course, time);
    const medalKey = `medal.${id}`;
    const order: Medal[] = [null, 'bronze', 'silver', 'gold'];
    const prevMedal = (store.get(medalKey) as Medal) || null;
    if (order.indexOf(medal) > order.indexOf(prevMedal)) {
      store.set(medalKey, medal ?? '');
      const pay = { gold: 150, silver: 80, bronze: 40 };
      let gain = 0;
      for (let k = order.indexOf(prevMedal) + 1; k <= order.indexOf(medal); k++) gain += pay[order[k] as 'gold'];
      if (gain) this.earn(gain);
    }
    this.hud.setTimer(formatTime(time));
    this.hud.split(`META · ${formatTime(time)}`, best ? 'good' : 'neutral');
    $('rr-title').textContent = best ? '¡Nuevo récord!' : '¡Carrera completada!';
    $('rr-time').textContent = formatTime(time);
    $('rr-course').textContent = `${this.isDaily ? `Desafío diario ${this.dailyVariant === 'night' ? 'de noche' : 'de día'} · ${dayLabel()}` : this.race!.course.name} · ${this.stage.name}`;
    $('rr-credits').textContent = `+${this.sessionCredits} créditos`;
    const list = $('rr-splits');
    list.replaceChildren(
      ...splits.map((s, i) => {
        const li = document.createElement('li');
        const label = document.createElement('span');
        label.textContent = i === splits.length - 1 ? 'Meta' : `Hito ${i + 1}`;
        const t = document.createElement('b');
        t.textContent = formatTime(s);
        li.append(label, t);
        return li;
      }),
    );
    const mt = medalTimes(this.race!.course);
    const medalEl = $('rr-medal');
    medalEl.className = `medal-line ${medal ?? 'none'}`;
    medalEl.textContent = medal
      ? `${MEDAL_ICONS[medal]} Medalla de ${MEDAL_LABELS[medal].toLowerCase()}${medal !== 'gold' ? ` · ${medal === 'silver' ? `oro en ${formatTime(mt.gold)}` : `plata en ${formatTime(mt.silver)}`}` : ''}`
      : `Sin medalla · bronce en ${formatTime(mt.bronze)}`;
    $('rr-msg').textContent = streakMsg;
    if (this.room) {
      void this.room.submitResult(time);
      this.renderRoomResults();
    } else if (firebase.enabled) {
      firebase
        .submitTime(id, this.pilotName(), time)
        .then((saved) => {
          if (saved) $('rr-msg').textContent = [streakMsg, 'Tiempo guardado en la clasificación online'].filter(Boolean).join(' · ');
          if (!saved) return;
          void firebase.submitPlayerGhost(id, this.pilotName(), time, JSON.stringify(ghostData));
          if (!best) return;
          return firebase.submitWorldGhost(id, this.pilotName(), time, JSON.stringify(ghostData)).then((w) => {
            if (w) $('rr-msg').textContent = '¡Récord mundial! Tu fantasma dorado ya está en la nube';
          });
        })
        .catch(() => undefined);
    }
    show('rr-room', !!this.room);
    show('rr-solo-actions', !this.room);
    show('btn-rr-continue', !this.room);
    show('btn-rr-replay', !this.room);
    this.updateRoomResultButtons();
    setTimeout(() => {
      if (this.screen === 'results' && !this.replaying) this.setScreen('results');
    }, 1500);
  }

  private onBattleFinished(res: BattleResult) {
    this.screen = 'results';
    this.progress.add('battles');
    if (res.iWon && this.battleConfig.kind === 'koth') this.progress.add('kothWins');
    if (res.iWon && this.battleConfig.kind === 'royale') this.progress.add('royaleWins');
    if (res.iWon && this.battleConfig.kind === 'boss') this.progress.add('bossWins');
    this.stopSpectating();
    this.hud.banner(null);
    if (res.iWon) {
      this.progress.add('battlesWon');
      this.earn(150);
    } else this.earn(40);
    $('br-title').textContent = res.winnerLabel;
    $('br-sub').textContent = res.iWon ? '¡Has ganado!' : BATTLE_LABELS[this.battleConfig.kind];
    $('br-credits').textContent = `+${this.sessionCredits} créditos`;
    const teams = $('br-teams');
    teams.classList.toggle('hidden', !res.teams);
    if (res.teams) {
      teams.innerHTML = res.teams
        .map((t) => `<div style="--c:${hex(TEAM_COLORS[t.team])}"><span>${this.battleConfig.kind === 'coop' ? (t.team === 'A' ? 'Escuadrón' : 'Máquina') : t.team === 'A' ? 'Naranja' : 'Azul'}</span><b>${t.kills}</b></div>`)
        .join('');
    }
    const list = $('br-list');
    list.replaceChildren(
      ...res.rows.map((r, i) => {
        const li = document.createElement('li');
        if (r.id === this.myId) li.classList.add('me');
        const pts = isPointsMode(this.battleConfig.kind);
        const kind = this.battleConfig.kind;
        const sub = kind === 'boss' ? 'daño' : kind === 'royale' ? (r.deaths === 0 ? 'en pie' : 'caído') + ` · ${r.kills} derribos` : pts ? 'puntos' : `${r.deaths} caídas`;
        li.innerHTML = `<span class="pos">${i + 1}</span><span class="nm"></span><span class="speed">${sub}</span><b>${pts ? Math.floor(r.points) : r.kills}</b>`;
        const nm = li.querySelector('.nm') as HTMLElement;
        nm.textContent = r.name + (r.isBot ? ' 🤖' : '');
        if (r.team) nm.style.color = hex(TEAM_COLORS[r.team]);
        return li;
      }),
    );
    const host = !this.room || this.room.isHost;
    show('btn-br-again', host);
    show('btn-br-lobby', !!this.room && this.room.isHost);
    show('btn-br-menu', !this.room);
    show('btn-br-leave', !!this.room);
    show('btn-br-replay', !this.room && this.recorder.hasContent);
    show('br-wait', !!this.room && !this.room.isHost);
    setTimeout(() => {
      if (this.screen === 'results' && !this.replaying) this.setScreen('results');
    }, 1200);
  }

  private renderRoomResults() {
    if (!this.room) return;
    const round = this.room.meta?.round ?? 0;
    const rows = [...this.room.results.entries()].filter(([, r]) => r.round === round).sort((a, b) => a[1].time - b[1].time);
    const waiting = [...this.room.players.keys()].filter((uid) => !rows.some(([u]) => u === uid));
    const list = $('rr-room-list');
    list.replaceChildren(
      ...rows.map(([uid, r], i) => {
        const li = document.createElement('li');
        if (uid === this.room!.uid) li.classList.add('me');
        li.innerHTML = `<span class="pos">${i + 1}</span><span></span><b>${formatTime(r.time)}</b>`;
        (li.children[1] as HTMLElement).textContent = r.name;
        return li;
      }),
      ...waiting.map((uid) => {
        const li = document.createElement('li');
        li.className = 'waiting';
        li.innerHTML = '<span class="pos">·</span><span></span><b>en vuelo…</b>';
        (li.children[1] as HTMLElement).textContent = this.room!.players.get(uid)?.name ?? '';
        return li;
      }),
    );
  }

  private updateRoomResultButtons() {
    const host = !!this.room?.isHost;
    show('btn-rr-again', host);
    show('btn-rr-lobby', host);
    show('rr-wait-host', !!this.room && !host);
  }

  private pilotName() {
    return (this.settings.name || 'Piloto').slice(0, 16);
  }

  // ================================================================ Multijugador
  private readBattleForm(prefix: string): BattleConfig {
    // «Escuadrones 8 contra 8» = equipos rellenados con bots hasta 16 aviones
    const squad = $<HTMLSelectElement>(`${prefix}-bkind`).value === 'squad';
    return {
      kind: squad ? 'teams' : ($<HTMLSelectElement>(`${prefix}-bkind`).value as BattleKind) || 'ffa',
      bots: squad ? 15 : Number($<HTMLInputElement>(`${prefix}-bots`).value) || 0,
      killLimit: Number($<HTMLSelectElement>(`${prefix}-blimit`).value) || 10,
      timeLimit: Number($<HTMLSelectElement>(`${prefix}-btime`).value) || 300,
    };
  }

  private async createRoom() {
    const mode = ($<HTMLSelectElement>('mp-mode').value as RoomMode) || 'free';
    const course = mode === 'war' ? $<HTMLSelectElement>('mp-war').value || WAR_MISSIONS[0].id : mode === 'hover' ? `h${$<HTMLSelectElement>('mp-hcirc').value || 0}` : $<HTMLSelectElement>('mp-course').value || COURSES[0].id;
    if (mode === 'hover' && this.stage.open) this.loadStage(getStage('metropolis'));
    if (mode === 'war') {
      const wm = warMission(course);
      if (wm && wm.stage !== this.stage.id) this.loadStage(getStage(wm.stage));
    }
    const custom = mode === 'race' && course.startsWith('c:') ? loadCircuits().find((c) => c.code === course.slice(2)) : null;
    if (custom && custom.stage !== this.stage.id) this.loadStage(getStage(custom.stage));
    const bc = this.readBattleForm('mp');
    this.setMpBusy(true);
    try {
      const room = await Room.create(this.pilotName(), mode, this.stage.id, course, { kind: bc.kind, bots: bc.bots, kill: bc.killLimit, time: bc.timeLimit }, this.mpPublic);
      this.attachRoom(room);
    } catch (e) {
      this.mpError(e);
    } finally {
      this.setMpBusy(false);
    }
  }

  private async joinRoom() {
    const code = normalizeCode($<HTMLInputElement>('mp-code').value);
    this.setMpBusy(true);
    try {
      const room = await Room.join(code, this.pilotName());
      this.attachRoom(room);
    } catch (e) {
      this.mpError(e);
    } finally {
      this.setMpBusy(false);
    }
  }

  private setMpBusy(b: boolean) {
    for (const id of ['btn-mp-create', 'btn-mp-join']) ($(id) as HTMLButtonElement).disabled = b;
    if (b) $('mp-error').textContent = 'Conectando…';
  }

  private mpError(e: unknown) {
    console.warn(e);
    const msg = String((e as { message?: string; code?: string })?.message ?? '') + String((e as { code?: string })?.code ?? '');
    if (/permission[_ ]denied/i.test(msg)) {
      // Casi siempre: las reglas de Realtime Database no se han publicado (siguen bloqueadas)
      $('mp-error').textContent =
        'Firebase ha rechazado la sala: las reglas del multijugador no están publicadas. Ejecuta «npm run deploy:multijugador» o pega database.rules.json en Realtime Database → Reglas (guía DESPLIEGUE.md).';
      return;
    }
    $('mp-error').textContent = e instanceof NetError ? e.message : 'No se pudo conectar. Revisa tu conexión e inténtalo otra vez.';
  }

  private attachRoom(room: Room) {
    this.room = room;
    if (this.avatar) room.setProfile({ av: this.avatar }).catch(() => this.rulesMissing('avatar'));
    $('mp-error').textContent = '';
    show('mp-panel', false);
    this.stopPublicList();
    this.myRound = room.meta?.round ?? 0;
    const resync = () => this.remotes.sync(room.players, room.uid, room.isHost ? undefined : room.bots);
    let myColor = -1;
    let lastCount = room.players.size;
    room.onPlayers = () => {
      resync();
      this.rememberFriends();
      // Si alguien sale de la sala con la partida en pausa, continúa para los demás.
      // Lo hace el piloto más antiguo que queda (el anfitrión puede ser justo el que se ha ido).
      const left = room.players.size < lastCount;
      lastCount = room.players.size;
      if (room.pause && (left || !room.players.has(room.pause.by))) {
        const oldest = [...room.players.entries()].sort((a, b) => a[1].joinedAt - b[1].joinedAt)[0]?.[0];
        if (oldest === room.uid) void room.resume();
      }
      const me = room.players.get(room.uid);
      if (me && me.color !== myColor) {
        myColor = me.color;
        this.applyLoadout();
      }
      this.renderLobby();
      if (this.screen === 'results') this.renderRoomResults();
      if (this.battle) for (const [uid, p] of room.players) if (!this.battle.fighters.has(uid)) this.battle.add({ id: uid, name: p.name, team: this.battleConfig.kind === 'ffa' ? null : this.battleConfig.kind === 'coop' ? 'A' : (p.team ?? 'A'), color: p.color, isBot: false });
    };
    room.onBots = () => {
      if (!room.isHost) {
        resync();
        if (this.battle) for (const [id, bn] of room.bots) if (!this.battle.fighters.has(id)) this.battle.add({ id, name: bn.n, team: bn.tm ?? null, color: bn.c, isBot: true });
      }
    };
    room.onMeta = (m) => this.onRoomMeta(m);
    room.onTalk = () => this.updateTalkUi();
    room.onPause = (st) => this.applyRoomPause(st);
    room.onRulesMissing = (what) => this.rulesMissing(what);
    room.onVoiceChunk = (v) => this.onVoiceChunk(v);
    room.onVoice = (v) => this.onVoice(v);
    this.updateTalkUi();
    room.onBoss = (st) => {
      if (st && this.boss && !room.isHost) this.boss.applyNet(st);
    };
    room.onMission = (team, st) => {
      if (this.missions && team === this.missionTeam) this.missions.setState(st);
    };
    room.onTagIt = (id, seq) => {
      const b = this.battle;
      if (!b || b.config.kind !== 'tag' || id === b.it) return;
      const prev = b.it;
      b.it = id;
      this.tagSeq = Math.max(this.tagSeq, seq);
      this.lastTagger = prev;
      this.lastTaggerUntil = this.time + 8;
      this.tagImmune = 2.5;
      this.onTagChanged(id, prev);
    };
    room.onState = (uid, s) => this.remotes.state(uid, s);
    room.onEvent = (e) => this.onNetEvent(e);
    room.onHover = (uid, st) => this.hover?.applyNet(uid, st);
    room.onResults = () => {
      if (this.screen === 'results') this.renderRoomResults();
    };
    room.onRing = (id, uid) => {
      if (id.startsWith('w_')) {
        if (uid !== room.uid) this.war?.markDestroyed(id);
        return;
      }
      if (uid !== room.uid) {
        this.rings.takenByOther(id);
        if (this.screen === 'playing') this.hud.toast(`${room.players.get(uid)?.name ?? 'Equipo'}: +1 anillo`, 900);
      }
    };
    room.onClosed = (reason) => {
      this.detachRoom();
      this.setScreen('menu');
      this.hud.toast(reason, 2500);
    };
    this.setScreen('lobby');
    this.renderLobby();
    if (room.meta && room.meta.mode === 'free' && room.meta.state !== 'lobby') this.onRoomMeta(room.meta);
  }

  /** Mensaje de invitación con enlace directo a la sala */
  private inviteText() {
    const code = this.room ? formatCode(this.room.code) : '';
    const url = `${location.origin}/?sala=${this.room?.code ?? ''}`;
    return `¡Únete a mi partida de AeroStrike! ✈️\nCódigo: ${code}\n${url}`;
  }

  private renderVisibility(el: HTMLElement, pub: boolean) {
    el.setAttribute('aria-pressed', String(pub));
    (el.querySelector('.vis-icon') as HTMLElement).textContent = pub ? '🌍' : '🔑';
    (el.querySelector('b') as HTMLElement).textContent = pub ? 'Pública' : 'Privada';
    (el.querySelector('small') as HTMLElement).textContent = pub ? 'Aparece en la lista de partidas públicas' : 'Solo se entra con el código';
  }

  private openMpPanel(code?: string) {
    this.fillCourseSelect($<HTMLSelectElement>('mp-course'));
    this.fillCourseSelect($<HTMLSelectElement>('lobby-course'));
    show('mp-panel', true);
    if (code) $<HTMLInputElement>('mp-code').value = formatCode(code);
    if (!firebase.multiplayer) {
      $('mp-error').textContent = 'El multijugador necesita Firebase con Realtime Database (ver README). En esta versión de prueba no está disponible.';
      this.renderPublic(null);
      return;
    }
    $('mp-error').textContent = '';
    this.renderPublic([]);
    if (!this.unwatchPublic) {
      Room.watchPublic((list) => this.renderPublic(list))
        .then((u) => {
          if ($('mp-panel').classList.contains('hidden')) u();
          else this.unwatchPublic = u;
        })
        .catch((e) => this.mpError(e));
    }
  }

  private stopPublicList() {
    this.unwatchPublic?.();
    this.unwatchPublic = null;
  }

  private renderPublic(list: PublicRoom[] | null) {
    const ul = $('mp-public');
    const empty = (t: string) => {
      const li = document.createElement('li');
      li.className = 'empty';
      li.textContent = t;
      return li;
    };
    if (list === null) {
      ul.replaceChildren(empty('No disponible en esta versión.'));
      return;
    }
    if (!list.length) {
      ul.replaceChildren(empty('No hay partidas públicas ahora mismo. ¡Crea una y aparecerá aquí!'));
      return;
    }
    const modeLabel = (r: PublicRoom) =>
      r.mode === 'hover' ? 'Rasante GP' : r.mode === 'race' ? 'Carrera' : r.mode === 'battle' ? `Batalla · ${BATTLE_LABELS[r.bk ?? 'ffa']}` : r.mode === 'war' ? 'Misión de guerra' : 'Vuelo en equipo';
    ul.replaceChildren(
      ...list.map((r) => {
        const li = document.createElement('li');
        const info = document.createElement('div');
        info.className = 'pr-info';
        const b = document.createElement('b');
        b.textContent = `Partida de ${r.host}`;
        const sm = document.createElement('small');
        const running = r.state !== 'lobby';
        sm.textContent = `${modeLabel(r)} · ${getStage(r.stage).name} · ${r.n}/${MAX_PLAYERS} pilotos${running ? ' · en curso' : ''}`;
        info.append(b, sm);
        const btn = document.createElement('button');
        btn.className = 'primary small';
        btn.textContent = 'Unirse';
        btn.disabled = running && (r.mode === 'race' || r.mode === 'hover');
        btn.addEventListener('click', () => {
          $<HTMLInputElement>('mp-code').value = formatCode(r.code);
          void this.joinRoom();
        });
        li.append(info, btn);
        return li;
      }),
    );
  }

  private detachRoom() {
    this.voiceRec.cancel();
    clearInterval(this.talkTimer);
    this.remotes.dispose();
    this.room = null;
    this.applyLoadout();
    this.hud.updatePilots(this.camera, this.flight.pos, []);
    this.hud.updateHealthBars(this.camera, this.flight.pos, []);
  }

  private async leaveRoom() {
    const r = this.room;
    this.voiceRec.cancel();
    clearInterval(this.talkTimer);
    r?.releaseTalk();
    this.detachRoom();
    this.setScreen('menu');
    await r?.leave();
  }

  private onRoomMeta(m: RoomMeta) {
    const room = this.room;
    if (!room) return;
    if (m.stage !== this.stage.id) this.loadStage(getStage(m.stage));
    this.renderLobby();
    if (this.screen === 'results') this.updateRoomResultButtons();
    if (m.state === 'lobby') {
      if (this.hover) this.endModes();
      document.getElementById('hover-end')?.remove();
      if (this.screen !== 'lobby') this.setScreen('lobby');
      return;
    }
    const joined = this.screen === 'lobby' || this.screen === 'results' || this.screen === 'menu';
    if ((m.state === 'countdown' || m.state === 'running') && (m.round > this.myRound || (joined && m.mode === 'free'))) {
      this.myRound = m.round;
      const order = [...room.players.entries()].sort((a, b) => a[1].joinedAt - b[1].joinedAt).map(([k]) => k);
      const idx = Math.max(0, order.indexOf(room.uid));
      if (m.mode === 'race' && m.course.startsWith('c:')) {
        const n = Math.max(order.length, 1);
        this.fetchCircuit(m.course.slice(2))
          .then((c) => this.startRace(COURSES[0], idx, n, m.startAt, undefined, c))
          .catch((e) => this.hud.toast((e as Error).message || 'No se pudo cargar el circuito de la sala', 3000));
      } else if (m.mode === 'race') {
        const def = COURSES.find((c) => c.id === m.course) ?? COURSES[0];
        this.startRace(def, idx, Math.max(order.length, 1), m.startAt);
      } else if (m.mode === 'battle') {
        this.startBattle({ kind: m.bk ?? 'ffa', bots: m.bb ?? 2, killLimit: m.bl ?? 10, timeLimit: m.bt ?? 300 }, m.startAt);
      } else if (m.mode === 'war') {
        this.startWar(warMission(m.course) ?? WAR_MISSIONS[0], idx, Math.max(order.length, 1), m.startAt);
      } else if (m.mode === 'hover') {
        const humans = order.map((uid) => {
          const p = room.players.get(uid);
          return { uid, name: p?.name ?? 'Piloto', color: p?.color ?? 0xffffff, me: uid === room.uid };
        });
        this.startHover({ startAt: m.startAt, circuit: Number(m.course.slice(1)) || 0, humans });
      } else {
        this.startCoopFree(idx);
      }
    }
  }

  private renderLobby() {
    const room = this.room;
    if (!room || !room.meta) return;
    const m = room.meta;
    $('lobby-code').textContent = formatCode(room.code);
    const teamMode = m.mode === 'battle' && m.bk === 'teams';
    const list = $('lobby-players');
    list.replaceChildren(
      ...[...room.players.entries()]
        .sort((a, b) => a[1].joinedAt - b[1].joinedAt)
        .map(([uid, p]) => {
          const li = document.createElement('li');
          const dot = document.createElement('span');
          dot.className = 'dot icon';
          dot.style.color = hex(teamMode && p.team ? TEAM_COLORS[p.team] : p.color);
          dot.textContent = ICON_GLYPH[p.icon ?? 'o'];
          const name = document.createElement('span');
          name.textContent = p.name + (uid === room.uid ? ' (tú)' : '');
          li.append(dot);
          const avs = avatarSrc(p.av);
          if (avs) {
            const img = document.createElement('img');
            img.className = 'lp-av';
            img.alt = '';
            img.src = avs;
            li.append(img);
          }
          li.append(name);
          if (teamMode && p.team) {
            const t = document.createElement('small');
            t.className = 'team';
            t.textContent = p.team === 'A' ? 'Naranja' : 'Azul';
            li.append(t);
          }
          if (uid === m.host) {
            const b = document.createElement('small');
            b.textContent = 'Anfitrión';
            li.append(b);
          }
          return li;
        }),
    );
    $('lobby-count').textContent = `${room.players.size}/${MAX_PLAYERS}`;
    const vis = $<HTMLButtonElement>('lobby-visibility');
    this.renderVisibility(vis, !!m.pub);
    vis.disabled = !room.isHost;
    // Mi piloto: nombre, color e icono (sin repetir los de otros)
    const mine = room.players.get(room.uid);
    const nameIn = $<HTMLInputElement>('lobby-name');
    if (document.activeElement !== nameIn) nameIn.value = mine?.name ?? this.pilotName();
    const others = [...room.players.entries()].filter(([k]) => k !== room.uid).map(([, p]) => p);
    $('lobby-colors').replaceChildren(
      ...PLAYER_COLORS.map((c) => {
        const b = document.createElement('button');
        b.className = 'swatch-btn';
        b.style.background = hex(c);
        const taken = others.some((p) => p.color === c);
        b.disabled = taken;
        b.classList.toggle('selected', mine?.color === c);
        b.setAttribute('aria-label', taken ? 'Color ocupado' : 'Elegir color');
        b.addEventListener('click', () => void room.setProfile({ color: c }));
        return b;
      }),
    );
    $('lobby-icons').replaceChildren(
      ...ICONS.map((ic) => {
        const b = document.createElement('button');
        b.className = 'icon-btn';
        b.textContent = ICON_GLYPH[ic];
        b.title = ICON_NAMES[ic];
        b.style.color = hex(mine?.color ?? 0xffffff);
        const taken = others.some((p) => p.icon === ic);
        b.disabled = taken;
        b.classList.toggle('selected', mine?.icon === ic);
        b.addEventListener('click', () => void room.setProfile({ icon: ic }));
        return b;
      }),
    );
    $('lobby-plane-name').textContent = this.progress.plane.name;
    this.renderPlaneStrip('lobby-planes', () => this.renderLobby());
    const host = room.isHost;
    for (const id of ['lobby-mode', 'lobby-stage', 'lobby-course', 'lobby-hcirc', 'lobby-bkind', 'lobby-bots', 'lobby-blimit', 'lobby-btime']) ($(id) as HTMLSelectElement).disabled = !host;
    show('lobby-hcirc-field', m.mode === 'hover');
    if (m.mode === 'hover') $<HTMLSelectElement>('lobby-hcirc').value = String(Number(m.course.slice(1)) || 0);
    $<HTMLSelectElement>('lobby-mode').value = m.mode;
    $<HTMLSelectElement>('lobby-stage').value = m.stage;
    const lc = $<HTMLSelectElement>('lobby-course');
    if (![...lc.options].some((o) => o.value === m.course)) lc.append(new Option(m.course.startsWith('c:') ? '★ Circuito de la sala' : m.course, m.course));
    lc.value = m.course;
    $<HTMLSelectElement>('lobby-bkind').value = m.bk === 'teams' && (m.bb ?? 0) >= 15 ? 'squad' : m.bk ?? 'ffa';
    $<HTMLInputElement>('lobby-bots').value = String(m.bb ?? 2);
    $('lobby-bots-val').textContent = String(m.bb ?? 2);
    $<HTMLSelectElement>('lobby-blimit').value = String(m.bl ?? 10);
    $<HTMLSelectElement>('lobby-btime').value = String(m.bt ?? 300);
    show('lobby-course-field', m.mode === 'race');
    show('lobby-war-field', m.mode === 'war');
    show('lobby-stage-field', m.mode !== 'war');
    if (m.mode === 'war') {
      const lw = $<HTMLSelectElement>('lobby-war');
      lw.disabled = !host;
      lw.value = warMission(m.course)?.id ?? WAR_MISSIONS[0].id;
    }
    show('lobby-battle', m.mode === 'battle');
    show('btn-team', teamMode);
    show('btn-lobby-start', host);
    show('lobby-wait', !host);
    $('btn-lobby-start').textContent = m.mode === 'race' || m.mode === 'hover' ? 'Empezar carrera' : m.mode === 'battle' ? 'Empezar batalla' : m.mode === 'war' ? 'Empezar misión' : 'Empezar vuelo';
    if (m.state !== 'lobby' && m.mode === 'free') $('lobby-wait').textContent = 'Partida en curso…';
    else $('lobby-wait').textContent = 'Esperando a que el anfitrión empiece…';
  }

  // ================================================================ UI
  private applySettings() {
    show('fps-meter', this.settings.fps);
    const s = this.settings;
    this.input.invertY = s.invertY;
    this.input.sensitivity = s.sensitivity;
    this.flight.handling = s.handling;
    this.audio.setMuted(s.muted);
    this.audio.muted = s.muted;
    setHaptics(s.vibration);
    this.applyQuality();
    this.applyTrail();
    this.applyHudStyle();
    this.rig.tilt = (s.camTilt / 100) * 0.9;
    this.layoutControls();
  }

  private applyHudStyle() {
    $('hud').classList.toggle('compact', this.settings.hud === 'compact');
  }

  /** Nivel de calidad efectivo (el elegido o el que decide el modo automático) */
  get qualityLevel(): QualityLevel {
    return this.settings.quality === 'auto' ? this.autoQ.level : this.settings.quality;
  }

  /** Aplica resolución, bloom, partículas y distancia de dibujado */
  private applyQuality() {
    const prev = this.gfx;
    this.gfx = qualityPreset(this.qualityLevel, isTouch);
    if (!this.renderer) return;
    // Estilo píxel: la imagen se dibuja a un tercio de resolución y se amplía sin suavizar
    const ps = PIXEL_STYLES.find((x) => x.id === this.settings.pixelMode) ?? PIXEL_STYLES[0];
    const pr = this.settings.pixel ? ps.scale : Math.min(window.devicePixelRatio || 1, this.gfx.maxPixelRatio);
    this.pixelPass.enabled = this.settings.pixel;
    this.pixelPass.uniforms.uMode.value = ps.id;
    if (this.settings.toon) enableComposerDepth(this.composer);
    this.toonPass.enabled = this.settings.toon;
    // Grosor de la tinta: algo más gruesa en pantallas de alta densidad
    this.toonPass.uniforms.uInk.value = Math.max(1, 1.2 * pr);
    this.bloom.enabled = this.gfx.bloom;
    this.renderer.domElement.classList.toggle('pixel', this.settings.pixel);
    if (this.renderer.getPixelRatio() !== pr || prev.bloomScale !== this.gfx.bloomScale) {
      this.renderer.setPixelRatio(pr);
      this.composer.setPixelRatio(pr);
      this.resize();
    }
    if (this.fx) this.fx.high = this.gfx.fxHigh;
    this.chunks?.setRadius(this.viewRadius());
    this.applyArcade();
  }

  /** Trozos de mundo alrededor del avión: en los mapas reales (mucho más densos) uno menos en móviles */
  private viewRadius() {
    // Mundo abierto en ordenador: dos trozos más de detalle (el horizonte sin cargar queda más lejos)
    if (this.stage?.open) return this.gfx.radius + (isTouch ? 0 : 2);
    return this.gfx.radius - (isTouch && this.stage?.real ? 1 : 0);
  }

  /** Modo Arcade HD (como el vídeo de referencia): nubes esponjosas, cámara cerca y llamas grandes */
  private get arcade() {
    return this.settings.pixel && this.settings.pixelMode === 6;
  }

  /** Al elegir Arcade HD la cámara se inclina con el avión como en el vídeo (se puede bajar con la barra) */
  private arcadeTilt() {
    if (!this.arcade || this.settings.camTilt >= 75) return;
    this.settings.camTilt = 75;
    this.rig.tilt = (this.settings.camTilt / 100) * 0.9;
  }

  private applyArcade() {
    const on = this.arcade;
    this.chunks?.setPuffyClouds(on);
    this.rig.close = on;
    JetModel.bigFlames = on;
  }

  /** Estela: forma elegida y sus ajustes */
  private applyTrail() {
    if (!this.trail) return;
    const t = this.settings.trail;
    this.trail.style = t.style;
    this.trail.tune = t.style === 'off' ? null : (t.tune[t.style] ?? null);
  }

  private trailTune(style: Exclude<TrailStyleSetting, 'off'>) {
    const d = TRAIL_STYLES[style];
    return this.settings.trail.tune[style] ?? { gap: d.gap, opacity: d.opacity };
  }

  private renderTrailSettings() {
    const t = this.settings.trail;
    const ids: TrailStyleSetting[] = ['chevrons', 'dots', 'line', 'near', 'off'];
    $('set-trail-styles').replaceChildren(
      ...ids.map((id) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'trail-chip';
        b.textContent = TRAIL_LABELS[id];
        b.setAttribute('aria-pressed', String(t.style === id));
        b.addEventListener('click', () => {
          this.settings.trail.style = id;
          this.persist();
          this.renderTrailSettings();
        });
        return b;
      }),
    );
    $('set-trail-help').textContent = TRAIL_HELP[t.style];
    show('set-trail-tune', t.style !== 'off');
    if (t.style === 'off') return;
    const tune = this.trailTune(t.style);
    $<HTMLInputElement>('set-trail-gap').value = String(tune.gap);
    $('set-trail-gap-val').textContent = `${tune.gap} m`;
    $<HTMLInputElement>('set-trail-op').value = String(Math.round(tune.opacity * 100));
    $('set-trail-op-val').textContent = `${Math.round(tune.opacity * 100)} %`;
  }

  // ------------------------------------------------------------ Avatar
  private renderAvatarPreview() {
    const el = $('set-avatar-preview');
    const src = avatarSrc(this.avatar);
    el.style.backgroundImage = src ? `url("${src}")` : '';
    el.textContent = src ? '' : '👤';
    const sz = this.settings.avatarSize;
    $<HTMLInputElement>('set-avsize').value = String(sz);
    $('set-avsize-val').textContent = sz ? `${sz} px` : 'Ocultos';
  }

  private openAvatarPicker() {
    const grid = $('av-grid');
    if (!grid.childElementCount) {
      grid.append(
        ...AVATAR_PRESETS.map((_, i) => {
          const b = document.createElement('button');
          b.dataset.av = `e:${i}`;
          b.setAttribute('aria-label', `Avatar ${i + 1}`);
          const img = document.createElement('img');
          img.alt = '';
          img.src = avatarSrc(`e:${i}`) ?? '';
          b.append(img);
          b.addEventListener('click', () => this.setAvatar(`e:${i}`));
          return b;
        }),
      );
    }
    for (const b of grid.querySelectorAll<HTMLElement>('button')) b.setAttribute('aria-pressed', String(b.dataset.av === this.avatar));
    show('av-choose', true);
    show('av-crop', false);
    show('avatar-picker', true);
  }

  private setAvatar(v: string) {
    this.avatar = v;
    saveAvatar(v);
    this.renderAvatarPreview();
    show('avatar-picker', false);
    this.hud.toast(v ? 'Avatar guardado' : 'Avatar quitado', 1200);
    this.room?.setProfile({ av: v || null }).catch(() => this.rulesMissing('avatar'));
  }

  private setupAvatarUi() {
    this.cropper = new AvatarCropper($<HTMLCanvasElement>('av-canvas'), $<HTMLInputElement>('av-zoom'));
    const file = $<HTMLInputElement>('av-file');
    $('btn-avatar').addEventListener('click', () => this.openAvatarPicker());
    $('btn-av-photo').addEventListener('click', () => file.click());
    $('btn-av-back').addEventListener('click', () => file.click());
    file.addEventListener('change', async () => {
      const f = file.files?.[0];
      file.value = '';
      if (!f) return;
      try {
        show('av-choose', false);
        show('av-crop', true);
        await this.cropper!.load(f);
      } catch {
        show('av-choose', true);
        show('av-crop', false);
        this.hud.toast('No se ha podido abrir esa imagen', 1800);
      }
    });
    $('btn-av-use').addEventListener('click', () => {
      const url = this.cropper?.export();
      if (url) this.setAvatar(url);
      else this.hud.toast('No se ha podido recortar la foto', 1500);
    });
    $('btn-av-none').addEventListener('click', () => this.setAvatar(''));
    $('set-avsize').addEventListener('input', () => {
      this.settings.avatarSize = Number($<HTMLInputElement>('set-avsize').value);
      this.persist();
      this.renderAvatarPreview();
    });
    this.renderAvatarPreview();
  }

  private persist() {
    saveSettings(this.settings);
    this.applySettings();
  }

  private setupPwa() {
    const btn = $('btn-install');
    const refresh = () => show('btn-install', this.pwa.canInstall);
    this.pwa.onInstallAvailable = refresh;
    this.pwa.onInstalled = () => {
      refresh();
      this.hud.toast('AeroStrike instalado', 1800);
    };
    this.pwa.onUpdateReady = () => show('update-banner', true);
    refresh();
    btn.addEventListener('click', async () => {
      const r = await this.pwa.install();
      if (r === 'ios') show('install-help', true);
      else if (r === 'unavailable') this.hud.toast('Usa el menú del navegador → Instalar app', 2200);
    });
    $('btn-update').addEventListener('click', () => this.pwa.applyUpdate());
    $('btn-update-later').addEventListener('click', () => show('update-banner', false));
    this.pwa.register();
    if (isStandalone()) document.documentElement.classList.add('standalone');
  }

  /** Accesos directos de la app instalada (?mode=free|daily) */
  private handleLaunchParams() {
    const params = new URLSearchParams(location.search);
    const sala = normalizeCode(params.get('sala') ?? '');
    const mode = params.get('mode');
    const circuito = cleanCode(params.get('circuito') ?? '');
    if (circuito.length === 6) {
      history.replaceState(null, '', location.pathname);
      this.openCircuits();
      $<HTMLInputElement>('cc-code').value = `${circuito.slice(0, 3)}-${circuito.slice(3)}`;
      return;
    }
    if (!mode && !sala) return;
    history.replaceState(null, '', location.pathname);
    // Enlace de invitación: abrir la sala directamente
    if (sala.length === 6) {
      this.openMpPanel(sala);
      if (firebase.multiplayer) void this.joinRoom();
      return;
    }
    // El sonido necesita un gesto: se activa en el primer toque
    if (mode === 'free') this.startFree();
    else if (mode === 'daily') this.startDaily();
  }

  /**
   * Primer objetivo claro para un piloto nuevo: el Gorrión (el avión más barato) con los créditos de bienvenida.
   * Desaparece en cuanto tiene un segundo avión.
   */
  private renderFirstGoal() {
    const pr = this.progress;
    let el = document.getElementById('first-goal');
    const cheapest = PLANES.filter((pl) => pl.cost > 0 && !pr.p.planes.includes(pl.id)).sort((a, b) => a.cost - b.cost)[0];
    if (pr.p.planes.length > 1 || !cheapest) {
      el?.remove();
      return;
    }
    if (!el) {
      el = document.createElement('button');
      el.id = 'first-goal';
      el.className = 'first-goal';
      el.addEventListener('click', () => {
        this.hangarFocus = cheapest.id;
        this.openHangar('planes');
        requestAnimationFrame(() => document.querySelector('#hangar-list .hg-item.focus')?.scrollIntoView({ block: 'center' }));
      });
      $('btn-play').before(el);
    }
    const can = pr.p.credits >= cheapest.cost;
    el.innerHTML = '<span>🎯</span><b></b><small></small>';
    (el.querySelector('b') as HTMLElement).textContent = can
      ? `Primer objetivo: compra el ${cheapest.name} por ${cheapest.cost} créditos`
      : `Primer objetivo: junta ${cheapest.cost} créditos para el ${cheapest.name}`;
    (el.querySelector('small') as HTMLElement).textContent = can
      ? `${cheapest.description} Ya te llega: toca aquí para ir al hangar →`
      : `Llevas ${pr.p.credits}. Gana créditos con aros, carreras y misiones.`;
  }

  private refreshMenu() {
    const d = dailyChallenge();
    const best = this.dailyBest();
    const sk = this.streak();
    $('daily-sub').textContent = `${d.def.gates} hitos · de día o de noche${best !== undefined ? ` · tu mejor ${formatTime(best)}` : ''}${sk ? ` · 🔥 ${sk}` : ''}`;
    $('menu-credits').textContent = `${this.progress.p.credits} créditos`;
    const done = Object.keys(this.progress.p.achievements).length;
    $('ach-badge').textContent = `${done}/${ACHIEVEMENTS.length}`;
    $('btn-achievements').title = `Logros conseguidos: ${done} de ${ACHIEVEMENTS.length}`;
    $('menu-name').textContent = this.pilotName();
    this.renderFirstGoal();
    const last = store.get('lastMode') as PfMode | null;
    $('play-sub').textContent = 'Carreras, combates y exploración';
    // Seguir donde lo dejaste: el último modo con lo que elegiste, a un toque de despegar
    const canContinue = !!last && !!PF_INFO[last] && last !== 'daily';
    show('btn-continue', canContinue);
    if (canContinue) $('continue-name').textContent = PF_INFO[last!].title;
    this.season.refresh();
    const tier = this.season.tier;
    $('season-tier').textContent = tier >= SEASON_TIERS ? 'Completo' : `Nivel ${tier}/${SEASON_TIERS}`;
    $('season-bar').style.transform = `scaleX(${tier >= SEASON_TIERS ? 1 : (this.season.state.xp % XP_PER_TIER) / XP_PER_TIER})`;
  }

  private setupUi() {
    this.setupAvatarUi();
    const name = $<HTMLInputElement>('pilot-name');
    name.value = this.settings.name;
    name.addEventListener('change', () => {
      this.settings.name = name.value.trim().slice(0, 16);
      this.persist();
      $('menu-name').textContent = this.pilotName();
    });

    this.buildStageList($('stage-list'), (s) => {
      if (s.open) {
        this.openPlanner(s, () => this.refreshStageLists());
        return;
      }
      if (s.id !== this.stage.id) this.loadStage(s);
      if (this.pfMode === 'race') this.renderCourses();
    });
    this.buildStageList($('stage-list-2'), (s) => {
      show('stage-picker', false);
      if (s.open) {
        this.openPlanner(s, () => this.startFree());
        return;
      }
      if (s.id !== this.stage.id) this.loadStage(s);
      this.startFree();
      this.hud.toast(s.name);
    });

    // Modos
    $('btn-play').addEventListener('click', () => this.openPlay());
    $('btn-daily').addEventListener('click', () => this.openPreflight('daily'));
    $('btn-continue').addEventListener('click', () => {
      const last = store.get('lastMode') as PfMode | null;
      if (last && PF_INFO[last]) this.openPreflight(last);
    });
    this.setupSettingsTabs();
    for (const v of ['day', 'night'] as const) {
      $(`dn-${v}`).addEventListener('click', () => {
        this.dailyVariant = v;
        store.set('dailyVariant', v);
        this.renderDailyChoice();
      });
    }
    // Rasante GP: nivel de los rivales (como las cilindradas de los clásicos)
    document.querySelectorAll<HTMLElement>('#pf-level .lv-card').forEach((b) =>
      b.addEventListener('click', () => {
        this.hoverLevel = Number(b.dataset.level);
        store.set('hoverLevel', String(this.hoverLevel));
        this.renderHoverLevel();
      }),
    );
    document.querySelectorAll<HTMLElement>('#play .mode-card').forEach((b) => b.addEventListener('click', () => this.openPreflight(b.dataset.mode as PfMode)));
    $('pf-back').addEventListener('click', () => {
      show('preflight', false);
      this.openPlay();
    });
    $('btn-go').addEventListener('click', () => this.launchPreflight());
    $('btn-tutorial').addEventListener('click', () => {
      show('play', false);
      this.forceTutorial = true;
      this.startFree();
    });
    $('bp-bkind').addEventListener('change', () => {
      // Duración y bots razonables para cada tipo
      const k = $<HTMLSelectElement>('bp-bkind').value;
      const time = $<HTMLSelectElement>('bp-btime');
      if (k === 'royale') time.value = '180';
      else if (k === 'boss') {
        time.value = '480';
        $<HTMLInputElement>('bp-bots').value = '2';
      } else if (time.value === '480') time.value = '300';
      this.updateBattlePicker();
    });
    $('btn-profile').addEventListener('click', () => {
      this.openSettings();
      setTimeout(() => $<HTMLInputElement>('pilot-name').focus(), 50);
    });
    $('btn-season').addEventListener('click', () => this.openSeason());
    $('btn-wb-go').addEventListener('click', () => this.skipWarBrief());
    $('btn-sum-retry').addEventListener('click', () => {
      if (this.mode === 'war') {
        if (this.room) void this.room.startRound(WAR_BRIEF_MS);
        else this.startWar(this.pfWar);
      } else if (this.mode === 'delivery') this.startDelivery();
      else this.startWaves();
      $('btn-sum-retry').textContent = 'Jugar otra vez';
      $('btn-sum-menu').textContent = 'Menú principal';
    });
    $('btn-sum-menu').addEventListener('click', () => {
      if (this.room) void this.room.backToLobby();
      else this.setScreen('menu');
      $('btn-sum-retry').textContent = 'Jugar otra vez';
      $('btn-sum-menu').textContent = 'Menú principal';
    });
    $('btn-sum-replay').addEventListener('click', () => this.startReplay('summary'));
    $('btn-mp').addEventListener('click', () => this.openMpPanel());
    $('mp-visibility').addEventListener('click', () => {
      this.mpPublic = !this.mpPublic;
      this.renderVisibility($('mp-visibility'), this.mpPublic);
    });
    this.renderVisibility($('mp-visibility'), this.mpPublic);
    $('lobby-visibility').addEventListener('click', () => {
      if (this.room?.isHost) void this.room.setPublic(!this.room.meta?.pub);
    });
    $('btn-share-wa').addEventListener('click', () => {
      if (!this.room) return;
      window.open(`https://wa.me/?text=${encodeURIComponent(this.inviteText())}`, '_blank', 'noopener');
    });
    $('btn-share').addEventListener('click', async () => {
      if (!this.room) return;
      const text = this.inviteText();
      const nav = navigator as Navigator & { share?: (d: { title?: string; text?: string; url?: string }) => Promise<void> };
      if (nav.share) {
        try {
          await nav.share({ title: 'AeroStrike', text });
          return;
        } catch {
          /* cancelado */
        }
      }
      navigator.clipboard?.writeText(text).then(
        () => this.hud.toast('Invitación copiada: pégala en WhatsApp', 1600),
        () => selectText($('lobby-code')),
      );
    });
    for (const prefix of ['bp', 'mp', 'lobby']) {
      const r = $<HTMLInputElement>(`${prefix}-bots`);
      r.addEventListener('input', () => ($(`${prefix}-bots-val`).textContent = r.value));
    }

    // Juego
    $('btn-view').addEventListener('click', () => this.cycleCamera());
    $('btn-pause').addEventListener('click', () => this.setPaused(true));
    $('btn-resume').addEventListener('click', () => this.setPaused(false));
    $('btn-pause-menu').addEventListener('click', () => this.setScreen('menu'));
    $('btn-restart').addEventListener('click', () => {
      if (this.mode === 'race') this.restartRace();
      else if (this.mode === 'editor') this.startEditor(this.stage);
      else if (this.mode === 'battle') this.startBattle(this.battleConfig);
      else if (this.mode === 'delivery') this.startDelivery();
      else if (this.mode === 'waves') this.startWaves();
      else this.startFree();
    });
    $('btn-pause-replay').addEventListener('click', () => this.startReplay('pause'));
    $('btn-leave-room').addEventListener('click', () => void this.leaveRoom());
    $('btn-room-lobby').addEventListener('click', () => void this.room?.backToLobby());
    $('btn-pause-settings').addEventListener('click', () => this.openSettings());
    $('btn-retry').addEventListener('click', () => this.startFree());
    $('btn-crash-menu').addEventListener('click', () => this.setScreen('menu'));
    $('btn-crash-replay').addEventListener('click', () => this.startReplay('crash'));
    $('btn-route-reset').addEventListener('click', () => this.resetToRoute());
    $('btn-replay-skip').addEventListener('click', () => this.endReplay());
    $('btn-stage').addEventListener('click', () => {
      this.setPaused(true);
      show('pause', false);
      show('stage-picker', true);
    });
    $('btn-board').addEventListener('click', () => this.openBoard(this.stage.id));

    // Espectador
    $('btn-spectate-next').addEventListener('click', () => this.nextSpectate());

    // Chat rápido
    $('chat-wheel').replaceChildren(
      ...QUICK_CHAT.map((t, i) => {
        const b = document.createElement('button');
        b.className = 'secondary';
        b.innerHTML = `<small>${i + 1}</small>`;
        b.append(`${CHAT_ICONS[i]} ${t}`);
        b.addEventListener('click', () => this.sendChat(i));
        return b;
      }),
    );
    $('btn-chat').addEventListener('click', () => this.toggleChat());
    for (const id of ['btn-talk', 'btn-talk-lobby']) $(id).addEventListener('click', () => void this.toggleTalk());
    // Desbloquear el audio de los mensajes de voz con cualquier toque (Safari/Chrome lo exigen)
    const unlockVoice = () => this.voicePlayer.unlock();
    window.addEventListener('pointerdown', unlockVoice, { passive: true });
    window.addEventListener('keydown', unlockVoice);
    window.addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if (this.screen === 'lobby' && this.room && e.code === 'KeyV' && !e.repeat) void this.toggleTalk();
      if (this.screen !== 'playing') return;
      if (this.mode === 'editor' && e.code === 'KeyH') this.placeGate();
      if (!this.room) return;
      if (e.code === 'KeyV' && !e.repeat) void this.toggleTalk();
      if (e.code === 'KeyT') this.toggleChat();
      const m = /^Digit([1-8])$/.exec(e.code);
      if (m && !$('chat-wheel').classList.contains('hidden')) this.sendChat(Number(m[1]) - 1);
    });

    // Editor de circuitos
    $('btn-ed-place').addEventListener('click', () => this.placeGate());
    $('btn-ed-undo').addEventListener('click', () => this.undoGate());
    $('btn-ed-save').addEventListener('click', () => this.openSaveCircuit());
    $('btn-cs-save').addEventListener('click', () => void this.saveCircuit());
    $('btn-cs-cancel').addEventListener('click', () => {
      show('circuit-save', false);
      this.paused = false;
      this.timer.update();
    });
    $('btn-cs-copy').addEventListener('click', () => {
      const t = $('cs-code').textContent ?? '';
      navigator.clipboard?.writeText(t).then(
        () => this.hud.toast('Código copiado', 1000),
        () => selectText($('cs-code')),
      );
    });
    $('btn-cs-wa').addEventListener('click', () => {
      if (this.savedCircuit) window.open(`https://wa.me/?text=${encodeURIComponent(this.shareCircuitText(this.savedCircuit))}`, '_blank', 'noopener');
    });
    $('btn-cs-race').addEventListener('click', () => {
      const c = this.savedCircuit;
      show('circuit-save', false);
      if (c) this.startRace(COURSES[0], 0, 1, undefined, undefined, c);
    });
    $('btn-cs-menu').addEventListener('click', () => {
      this.setScreen('menu');
      this.openCircuits();
    });
    $('cc-back').addEventListener('click', () => {
      show('circuits', false);
      this.openPlay();
    });
    $('btn-cc-new').addEventListener('click', () => {
      show('circuits', false);
      store.set('lastMode', 'circuits');
      this.startEditor(this.stage);
    });
    $('btn-cc-load').addEventListener('click', () => void this.loadCircuitFromInput());
    $<HTMLInputElement>('cc-code').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') void this.loadCircuitFromInput();
    });
    this.buildStageList($('cc-stage'), (st) => {
      if (st.id !== this.stage.id) this.loadStage(st);
    });

    // Perfil en la nube
    $('set-cloud').addEventListener('click', () => {
      if (!this.cloud.available) return;
      this.cloud.enabled = !this.cloud.enabled;
      this.renderCloud();
      if (this.cloud.enabled) void this.cloudSaveNow(true);
      else $('cloud-msg').textContent = 'Copia automática desactivada (la copia que ya hay en la nube se conserva).';
    });
    $('btn-cloud-save').addEventListener('click', () => void this.cloudSaveNow(true));
    $('btn-cloud-copy').addEventListener('click', () => {
      navigator.clipboard?.writeText(formatRecovery(this.cloud.code)).then(
        () => ($('cloud-msg').textContent = 'Código copiado. Guárdalo en un sitio seguro.'),
        () => selectText($('cloud-code')),
      );
    });
    $('btn-cloud-restore').addEventListener('click', () => void this.cloudRestore());
    $('btn-mic-test').addEventListener('click', () => void this.testMic());
    $('btn-takeoff').addEventListener('click', () => this.takeOff());
    this.cloud.startAuto(
      () => this.pilotName(),
      () => this.progress.flush(),
    );

    // Resultados
    $('btn-rr-retry').addEventListener('click', () => this.restartRace());
    $('btn-rr-continue').addEventListener('click', () => this.continueRace());
    $('btn-rr-menu').addEventListener('click', () => this.setScreen('menu'));
    $('btn-rr-replay').addEventListener('click', () => this.startReplay('race-results'));
    $('btn-rr-again').addEventListener('click', () => void this.room?.startRound());
    $('btn-rr-lobby').addEventListener('click', () => void this.room?.backToLobby());
    $('btn-rr-leave').addEventListener('click', () => void this.leaveRoom());
    $('btn-br-again').addEventListener('click', () => (this.room ? void this.room.startRound() : this.startBattle(this.battleConfig)));
    $('btn-br-lobby').addEventListener('click', () => void this.room?.backToLobby());
    $('btn-br-menu').addEventListener('click', () => this.setScreen('menu'));
    $('btn-br-leave').addEventListener('click', () => void this.leaveRoom());
    $('btn-br-replay').addEventListener('click', () => this.startReplay('battle-results'));

    // Multijugador
    const mpCourse = $<HTMLSelectElement>('mp-course');
    const lobbyCourse = $<HTMLSelectElement>('lobby-course');
    for (const sel of [mpCourse, lobbyCourse]) this.fillCourseSelect(sel);
    const lobbyStage = $<HTMLSelectElement>('lobby-stage');
    for (const s of STAGES) if (!s.open) lobbyStage.append(new Option(s.name, s.id));
    for (const id of ['mp-hcirc', 'lobby-hcirc']) $<HTMLSelectElement>(id).replaceChildren(...CIRCUITS.map((c, i) => new Option(`${c.name} — ${c.desc}`, String(i))));
    $('lobby-hcirc').addEventListener('change', (e) => void this.room?.setMeta({ course: `h${(e.target as HTMLSelectElement).value}` }));
    for (const id of ['mp-war', 'lobby-war']) {
      const sel = $<HTMLSelectElement>(id);
      sel.replaceChildren(...WAR_MISSIONS.map((wm) => new Option(`${wm.title} (${wm.year})`, wm.id)));
    }
    $('lobby-war').addEventListener('change', (e) => {
      const v = (e.target as HTMLSelectElement).value;
      const wm = warMission(v);
      void this.room?.setMeta(wm ? { course: v, stage: wm.stage } : { course: v });
    });
    $<HTMLSelectElement>('mp-mode').addEventListener('change', (e) => {
      const v = (e.target as HTMLSelectElement).value;
      show('mp-war-field', v === 'war');
      show('mp-course-field', v === 'race');
      show('mp-hcirc-field', v === 'hover');
      show('mp-battle', v === 'battle');
    });
    $('btn-mp-create').addEventListener('click', () => void this.createRoom());
    $('btn-mp-join').addEventListener('click', () => void this.joinRoom());
    $<HTMLInputElement>('mp-code').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') void this.joinRoom();
    });
    $('btn-lobby-leave').addEventListener('click', () => void this.leaveRoom());
    $('btn-lobby-start').addEventListener('click', () => void this.room?.startRound(this.room.meta?.mode === 'war' ? WAR_BRIEF_MS : 5000));
    $<HTMLInputElement>('lobby-name').addEventListener('change', (e) => {
      const v = (e.target as HTMLInputElement).value.trim().slice(0, 16) || 'Piloto';
      this.settings.name = v;
      this.persist();
      $<HTMLInputElement>('pilot-name').value = v;
      void this.room?.setProfile({ name: v });
    });
    $('btn-team').addEventListener('click', () => {
      const me = this.room?.players.get(this.room.uid);
      if (me) void this.room!.setTeam(me.team === 'A' ? 'B' : 'A');
    });
    $('lobby-mode').addEventListener('change', (e) => {
      const v = (e.target as HTMLSelectElement).value as RoomMode;
      const room = this.room;
      if (!room) return;
      if (v === 'war') {
        const wm = warMission(room.meta?.course) ?? WAR_MISSIONS[0];
        void room.setMeta({ mode: v, course: wm.id, stage: wm.stage });
      } else if (v === 'hover') void room.setMeta({ mode: v, course: 'h0' });
      else if (room.meta?.mode === 'war' || room.meta?.mode === 'hover') void room.setMeta({ mode: v, course: COURSES[0].id });
      else void room.setMeta({ mode: v });
    });
    lobbyStage.addEventListener('change', (e) => void this.room?.setMeta({ stage: (e.target as HTMLSelectElement).value as StageId }));
    lobbyCourse.addEventListener('change', (e) => {
      const v = (e.target as HTMLSelectElement).value;
      const custom = v.startsWith('c:') ? loadCircuits().find((c) => c.code === v.slice(2)) : null;
      void this.room?.setMeta(custom ? { course: v, stage: custom.stage } : { course: v });
    });
    $('lobby-bkind').addEventListener('change', (e) => {
      const v = (e.target as HTMLSelectElement).value;
      // Escuadrones 8 contra 8: equipos con 15 bots (al empezar se ajusta a los jugadores)
      if (v === 'squad') void this.room?.setMeta({ bk: 'teams', bb: 15 });
      else void this.room?.setMeta({ bk: v as BattleKind });
    });
    $('lobby-bots').addEventListener('change', (e) => void this.room?.setMeta({ bb: Number((e.target as HTMLInputElement).value) }));
    $('lobby-blimit').addEventListener('change', (e) => void this.room?.setMeta({ bl: Number((e.target as HTMLSelectElement).value) }));
    $('lobby-btime').addEventListener('change', (e) => void this.room?.setMeta({ bt: Number((e.target as HTMLSelectElement).value) }));
    $('btn-copy-code').addEventListener('click', () => {
      const code = this.room ? formatCode(this.room.code) : '';
      const done = () => this.hud.toast('Código copiado', 1000);
      navigator.clipboard?.writeText(code).then(done, () => selectText($('lobby-code')));
    });

    // Hangar y logros
    $('btn-hangar').addEventListener('click', () => {
      this.hangarFocus = null;
      this.openHangar('planes');
    });
    $('btn-achievements').addEventListener('click', () => this.openAchievements());
    document.querySelectorAll<HTMLElement>('#hangar-tabs button').forEach((b) =>
      b.addEventListener('click', () => this.openHangar(b.dataset.tab as 'planes' | 'paints' | 'upgrades')),
    );

    document.querySelectorAll<HTMLElement>('.sr-modes button').forEach((b) =>
      b.addEventListener('click', () => {
        this.previewMode = b.dataset.view as PreviewMode;
        this.updateShowroom();
      }),
    );
    $('pf-hangar').addEventListener('click', (e) => {
      e.preventDefault();
      this.hangarFocus = null;
      this.openHangar('planes');
    });

    // Ajustes
    $('btn-settings').addEventListener('click', () => this.openSettings());
    $('btn-customize').addEventListener('click', () => {
      show('settings', false);
      const wasMenu = !$('menu').classList.contains('hidden');
      show('menu', false);
      this.editor.open(
        this.settings.controls,
        (layout) => {
          this.settings.controls = layout;
          this.persist();
          this.hud.toast('Controles guardados', 1200);
        },
        () => {
          if (wasMenu && this.screen === 'menu') show('menu', true);
          show('settings', true);
        },
      );
    });
    // Estela del camino: separación e intensidad de la forma elegida
    const trailInput = (id: 'set-trail-gap' | 'set-trail-op') => {
      const st = this.settings.trail.style;
      if (st === 'off') return;
      const tune = { ...this.trailTune(st) };
      const v = Number($<HTMLInputElement>(id).value);
      if (id === 'set-trail-gap') tune.gap = v;
      else tune.opacity = v / 100;
      this.settings.trail.tune[st] = tune;
      this.persist();
      $('set-trail-gap-val').textContent = `${tune.gap} m`;
      $('set-trail-op-val').textContent = `${Math.round(tune.opacity * 100)} %`;
    };
    $('set-trail-gap').addEventListener('input', () => trailInput('set-trail-gap'));
    $('set-trail-op').addEventListener('input', () => trailInput('set-trail-op'));
    $('set-trail-reset').addEventListener('click', () => {
      delete this.settings.trail.tune[this.settings.trail.style];
      this.persist();
      this.renderTrailSettings();
    });
    const hand = $<HTMLInputElement>('set-handling');
    hand.addEventListener('input', () => {
      this.settings.handling = Number(hand.value) / 100;
      $('set-handling-val').textContent = handlingLabel(this.settings.handling);
      this.flight.handling = this.settings.handling;
      this.persist();
    });
    const sens = $<HTMLInputElement>('set-sensitivity');
    sens.addEventListener('input', () => {
      this.settings.sensitivity = Number(sens.value) / 100;
      $('set-sensitivity-val').textContent = `${sens.value} %`;
      this.persist();
    });
    const toggles: [string, () => void][] = [
      ['set-invert', () => (this.settings.invertY = !this.settings.invertY)],
      ['set-aim', () => (this.settings.aimAssist = !this.settings.aimAssist)],
      ['set-sound', () => (this.settings.muted = !this.settings.muted)],
      ['set-fps', () => (this.settings.fps = !this.settings.fps)],
      [
        'set-music',
        () => {
          this.settings.music = !this.settings.music;
          if (!this.settings.music) this.audio.stopMusic();
        },
      ],
      [
        'set-quality',
        () => {
          const order: QualitySetting[] = ['auto', 'low', 'medium', 'high'];
          this.settings.quality = order[(order.indexOf(this.settings.quality) + 1) % order.length];
          this.autoQ.restart();
        },
      ],
      [
        'set-weather',
        () => {
          this.settings.weather = !this.settings.weather;
          if (!this.settings.weather) this.weather.set('clear');
        },
      ],
      ['set-vibration', () => (this.settings.vibration = !this.settings.vibration)],
      ['set-ghost', () => (this.settings.ghost = !this.settings.ghost)],
      ['set-voice', () => (this.settings.voice = !this.settings.voice)],
      [
        'set-toon',
        () => {
          this.settings.toon = !this.settings.toon;
          // Un estilo de imagen cada vez
          if (this.settings.toon) this.settings.pixel = false;
          this.applyQuality();
        },
      ],
      [
        'set-pixel',
        () => {
          this.settings.pixel = !this.settings.pixel;
          if (this.settings.pixel) this.settings.toon = false;
          this.arcadeTilt();
          this.applyQuality();
        },
      ],
      [
        'set-hud',
        () => {
          this.settings.hud = this.settings.hud === 'compact' ? 'classic' : 'compact';
          this.applyHudStyle();
        },
      ],
    ];
    const pm = $<HTMLSelectElement>('set-pixel-mode');
    pm.innerHTML = PIXEL_STYLES.map((x) => `<option value="${x.id}">${x.name}</option>`).join('');
    pm.addEventListener('change', () => {
      this.settings.pixelMode = Number(pm.value);
      this.arcadeTilt();
      this.applyQuality();
      this.persist();
      this.renderSettings();
    });
    $('set-tilt').addEventListener('input', () => {
      this.settings.camTilt = Number($<HTMLInputElement>('set-tilt').value);
      this.rig.tilt = (this.settings.camTilt / 100) * 0.9;
      $('set-tilt-val').textContent = `${this.settings.camTilt} %`;
      this.persist();
    });
    for (const [id, flip] of toggles) {
      $(id).addEventListener('click', () => {
        flip();
        this.persist();
        this.renderSettings();
      });
    }

    document.querySelectorAll<HTMLElement>('[data-close]').forEach((b) =>
      b.addEventListener('click', () => {
        const ov = b.closest('.overlay')!;
        const restored = closeOverlay(ov.id);
        if (ov.id === 'mp-panel') this.stopPublicList();
        if (!restored && this.screen === 'playing' && ov.id !== 'pause' && this.paused) show('pause', true);
        if (this.screen === 'menu') this.refreshMenu();
        // Al cerrar el hangar desde «Preparar vuelo», volver a mostrar el avión elegido
        if (ov.id === 'hangar' && !$('preflight').classList.contains('hidden')) this.renderPlanePicker();
      }),
    );

    const fb = $('fb-status');
    if (firebase.enabled) {
      fb.textContent = 'Conectando con Firebase…';
      firebase
        .user()
        .then((u) => (fb.textContent = u ? 'Clasificación online activa' : 'Sin conexión con Firebase'))
        .catch(() => (fb.textContent = 'Sin conexión con Firebase'));
    } else {
      fb.textContent = 'Modo local: configura Firebase para la clasificación y el multijugador';
    }
    this.refreshMenu();
    setTimeout(() => this.refreshMenu(), msToNextDaily() + 1000);
  }

  private updateBattlePicker() {
    const sel = $<HTMLSelectElement>('bp-bkind');
    // Fichas visuales en lugar del desplegable (el desplegable sigue guardando el valor)
    $('bk-chips').replaceChildren(
      ...[...sel.options]
        .filter((o) => !o.hidden)
        .map((o) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'bk-chip';
          b.textContent = BATTLE_CHIPS[o.value] ?? o.textContent ?? o.value;
          b.setAttribute('aria-pressed', String(o.value === sel.value));
          b.addEventListener('click', () => {
            sel.value = o.value;
            sel.dispatchEvent(new Event('change'));
          });
          return b;
        }),
    );
    const raw = sel.value;
    const squad = raw === 'squad';
    const kind = (squad ? 'teams' : raw) as BattleKind;
    const help: Record<BattleKind, string> = {
      ffa: 'Gana quien consiga antes los derribos indicados.',
      teams: 'Tú y bots aliados (naranja) contra bots azules.',
      coop: 'Tú solo contra todos los bots.',
      koth: 'Quédate solo dentro de la zona dorada para sumar 1 punto por segundo. La zona cambia de sitio cada minuto.',
      tag: 'Sin disparos. Quien «la lleva» tiene que tocar a otro avión para pasársela. Sumas 1 punto por cada segundo sin llevarla.',
      royale: 'Una sola vida. La tormenta cierra el cielo: gana el último en pie.',
      boss: 'Todos contra un portaaviones volante con tres fases: torretas de cubierta, motores y núcleo.',
    };
    $('bp-help').textContent = squad ? 'Batalla grande: tú y 7 bots aliados contra 8 bots enemigos, cada uno con su indicativo.' : help[kind];
    $<HTMLInputElement>('bp-bots').closest('label')!.classList.toggle('hidden', squad);
    $('bp-limit-label').textContent = kind === 'koth' ? 'Puntos para ganar' : 'Derribos para ganar';
    const lsel = $<HTMLSelectElement>('bp-blimit');
    for (const o of [...lsel.options]) o.textContent = kind === 'koth' ? String(Number(o.value) * 10) : o.value;
    lsel.closest('label')!.classList.toggle('hidden', kind === 'tag' || kind === 'royale' || kind === 'boss');
    const bots = $<HTMLInputElement>('bp-bots');
    bots.min = kind === 'boss' ? '0' : '1';
    if (Number(bots.value) < Number(bots.min)) bots.value = bots.min;
    $('bp-bots-label').firstChild!.textContent = kind === 'boss' ? 'Bots aliados ' : 'Bots ';
    $('bp-bots-val').textContent = bots.value;
  }

  private openSeason() {
    const se = this.season;
    se.refresh();
    const st = se.state;
    const tier = se.tier;
    show('season', true);
    $('season-name').textContent = seasonName(st.id);
    $('season-xp').textContent = tier >= SEASON_TIERS ? 'Completo' : `Nivel ${tier} · ${st.xp % XP_PER_TIER}/${XP_PER_TIER} XP`;
    $('season-bar2').style.transform = `scaleX(${tier >= SEASON_TIERS ? 1 : (st.xp % XP_PER_TIER) / XP_PER_TIER})`;
    const ms = new Date();
    const dayIdx = (ms.getUTCDay() + 6) % 7;
    $('season-week').textContent = `Cambian en ${7 - dayIdx} ${7 - dayIdx === 1 ? 'día' : 'días'}`;
    $('season-missions').replaceChildren(
      ...se.missions.map((m) => {
        const li = document.createElement('li');
        const done = st.done.includes(m.id);
        const p = se.progressOf(m);
        li.className = done ? 'done' : '';
        li.innerHTML = `<span></span><em>+${m.xp} XP</em><span class="sb-bar"><i style="transform:scaleX(${p / m.target})"></i></span><small>${done ? 'Completada' : `${Math.floor(p)}/${m.target}`}</small>`;
        (li.firstChild as HTMLElement).textContent = m.text;
        return li;
      }),
    );
    $('season-tiers').replaceChildren(
      ...Array.from({ length: SEASON_TIERS }, (_, i) => {
        const t = i + 1;
        const r = tierReward(t);
        const li = document.createElement('li');
        li.className = `${t <= st.tier ? 'got' : ''}${r.paint || r.plane ? ' big' : ''}`;
        li.innerHTML = `<b>Nivel ${t}</b><span></span>`;
        (li.querySelector('span') as HTMLElement).textContent = r.label;
        return li;
      }),
    );
  }

  private openSettings() {
    this.renderSettings();
    show('settings', true);
    show('pause', false);
  }

  private renderSettings() {
    const s = this.settings;
    const set = (id: string, on: boolean, yes: string, no: string) => {
      const el = $(id);
      el.setAttribute('aria-pressed', String(on));
      el.querySelector('b')!.textContent = on ? yes : no;
    };
    set('set-invert', s.invertY, 'Invertido', 'Normal');
    set('set-aim', s.aimAssist, 'Activado', 'Desactivado');
    set('set-sound', !s.muted, 'Sí', 'No');
    set('set-music', s.music, 'Sí', 'No');
    set('set-fps', s.fps, 'Sí', 'No');
    set('set-quality', s.quality !== 'low', s.quality === 'auto' ? `Automática · ${QUALITY_LABELS[this.autoQ.level]}` : QUALITY_LABELS[s.quality], QUALITY_LABELS.low);
    set('set-weather', s.weather, 'Variable', 'Siempre despejado');
    set('set-vibration', s.vibration, 'Sí', 'No');
    set('set-ghost', s.ghost, 'Sí', 'No');
    set('set-pixel', s.pixel, 'Sí', 'No');
    set('set-toon', s.toon, 'Sí', 'No');
    $<HTMLSelectElement>('set-pixel-mode').value = String(s.pixelMode);
    show('set-pixel-mode-field', s.pixel);
    set('set-hud', s.hud === 'compact', 'Compacto', 'Clásico');
    $<HTMLInputElement>('set-tilt').value = String(s.camTilt);
    $('set-tilt-val').textContent = `${s.camTilt} %`;
    set('set-voice', s.voice, 'Sí', 'No');
    this.renderTrailSettings();
    $<HTMLInputElement>('set-handling').value = String(Math.round(s.handling * 100));
    $('set-handling-val').textContent = handlingLabel(s.handling);
    $<HTMLInputElement>('set-sensitivity').value = String(Math.round(s.sensitivity * 100));
    $('set-sensitivity-val').textContent = `${Math.round(s.sensitivity * 100)} %`;
    this.renderCloud();
  }

  private openHangar(tab: 'planes' | 'paints' | 'upgrades') {
    const pr = this.progress;
    show('hangar', true);
    $('hangar-credits').textContent = `${pr.p.credits} créditos`;
    document.querySelectorAll<HTMLElement>('#hangar-tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    const list = $('hangar-list');
    const withView = tab !== 'upgrades';
    show('showroom', withView);
    list.classList.toggle('with-view', withView);
    if (tab !== 'paints') this.hangarPaint = null;
    if (withView) this.updateShowroom();
    const bar = (label: string, v: number) => `<div class="stat"><span>${label}</span><i style="--v:${Math.min(1, v / 1.6)}"></i></div>`;
    const refresh = () => {
      this.applyLoadout();
      this.openHangar(tab);
      this.refreshMenu();
    };
    if (tab === 'planes') {
      const section = (title: string, sub: string) => {
        const h = document.createElement('div');
        h.className = 'hg-section';
        h.innerHTML = `<b></b><small></small>`;
        (h.querySelector('b') as HTMLElement).textContent = title;
        (h.querySelector('small') as HTMLElement).textContent = sub;
        return h;
      };
      const item = (pl: (typeof PLANES)[number]) => {
        const owned = pr.p.planes.includes(pl.id);
        const sel = pr.p.plane === pl.id;
        const el = document.createElement('div');
        const focus = (this.hangarFocus ?? pr.p.plane) === pl.id;
        el.className = `hg-item plane${sel ? ' selected' : ''}${focus ? ' focus' : ''}${owned ? '' : ' locked'}${pl.tier === 'advanced' ? ' advanced' : pl.tier === 'classic' ? ' advanced classic' : ''}`;
        el.innerHTML = `<img class="hg-thumb" alt="" /><div class="hg-head"><b></b><small></small></div><div class="plane-stats">${bar('Velocidad', pl.speed)}${bar('Agilidad', pl.agility)}${bar('Blindaje', pl.armor)}</div><div class="weapon"><span class="wn"></span><span class="wd"></span></div>`;
        (el.querySelector('b') as HTMLElement).textContent = pl.name;
        (el.querySelector('small') as HTMLElement).textContent = pl.description;
        const img = el.querySelector('.hg-thumb') as HTMLImageElement;
        img.src = this.preview.thumb(pl.id, pr.paint.accent, pr.paint.body);
        img.alt = `Vista en planta del ${pl.name}`;
        el.addEventListener('click', (e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          this.hangarFocus = pl.id;
          list.querySelectorAll('.hg-item.plane').forEach((x) => x.classList.toggle('focus', x === el));
          this.updateShowroom();
        });
        (el.querySelector('.wn') as HTMLElement).textContent = pl.weapon.name;
        const missiles = pl.weapon.missiles > 4 ? ` · ${pl.weapon.missiles} misiles` : '';
        (el.querySelector('.wd') as HTMLElement).textContent = `${pl.weapon.description}${missiles}`;
        const btn = document.createElement('button');
        btn.className = sel ? 'secondary' : owned ? 'secondary strong' : 'primary small';
        btn.textContent = sel ? 'En uso' : owned ? 'Usar' : `Canjear · ${pl.cost}`;
        btn.disabled = sel || (!owned && pr.p.credits < pl.cost);
        if (!owned && pl.achievement) {
          const a = ACHIEVEMENTS.find((x) => x.id === pl.achievement);
          if (a) (el.querySelector('small') as HTMLElement).textContent += ` También con el logro «${a.name}».`;
        }
        btn.addEventListener('click', () => {
          if (owned) pr.select('plane', pl.id as PlaneId);
          else if (!pr.buyPlane(pl.id)) return;
          this.hangarFocus = pl.id;
          refresh();
        });
        el.append(btn);
        return el;
      };
      list.replaceChildren(
        section('Básicos', 'Diseños sencillos con cañones dobles.'),
        ...PLANES.filter((p) => p.tier === 'basic').map(item),
        section('Avanzados', 'Diseños evolucionados con armas mejores. Se canjean con créditos.'),
        ...PLANES.filter((p) => p.tier === 'advanced').map(item),
        section('Clásicos de la Segunda Guerra Mundial', 'Se pilotan gratis en su misión de guerra. Aquí se compran para usarlos en los demás modos (llevan su librea histórica).'),
        ...PLANES.filter((p) => p.tier === 'classic').map(item),
      );
    } else if (tab === 'paints') {
      list.replaceChildren(
        ...PAINTS.map((pt) => {
          const owned = pr.p.paints.includes(pt.id);
          const sel = pr.p.paint === pt.id;
          const el = document.createElement('div');
          el.className = `hg-item paint${sel ? ' selected' : ''}`;
          el.innerHTML = `<span class="swatch2" style="--a:${hex(pt.body)};--b:${hex(pt.accent)}"></span><div class="hg-head"><b></b><small></small></div>`;
          (el.querySelector('b') as HTMLElement).textContent = pt.name;
          const ach = pt.achievement ? ACHIEVEMENTS.find((a) => a.id === pt.achievement) : null;
          (el.querySelector('small') as HTMLElement).textContent = owned ? 'Disponible' : ach ? `Logro: ${ach.name}` : pt.season ? `Pase de temporada · nivel ${pt.season}` : `${pt.cost} créditos`;
          el.style.cursor = 'pointer';
          el.addEventListener('click', (e) => {
            if ((e.target as HTMLElement).closest('button')) return;
            this.hangarPaint = pt.id;
            this.updateShowroom();
          });
          const btn = document.createElement('button');
          btn.className = sel ? 'secondary' : 'secondary strong';
          btn.textContent = sel ? 'En uso' : owned ? 'Usar' : pt.cost !== undefined ? 'Comprar' : 'Bloqueado';
          btn.disabled = sel || (!owned && (pt.cost === undefined || pr.p.credits < pt.cost));
          btn.addEventListener('click', () => {
            if (owned) pr.select('paint', pt.id);
            else if (!pr.buyPaint(pt.id)) return;
            refresh();
          });
          el.append(btn);
          return el;
        }),
      );
    } else {
      list.replaceChildren(
        ...UPGRADES.map((u) => {
          const lvl = pr.p.upgrades[u.id];
          const cost = u.costs[lvl];
          const el = document.createElement('div');
          el.className = 'hg-item';
          el.innerHTML = `<div class="hg-head"><b></b><small></small></div><div class="levels">${u.costs.map((_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('')}</div>`;
          (el.querySelector('b') as HTMLElement).textContent = `${u.name} · nivel ${lvl}/${u.costs.length}`;
          (el.querySelector('small') as HTMLElement).textContent = `${u.per} por nivel`;
          const btn = document.createElement('button');
          btn.className = 'primary small';
          btn.textContent = cost === undefined ? 'Al máximo' : `Mejorar · ${cost}`;
          btn.disabled = cost === undefined || pr.p.credits < cost;
          btn.addEventListener('click', () => {
            if (pr.buyUpgrade(u.id as UpgradeId)) refresh();
          });
          el.append(btn);
          return el;
        }),
      );
    }
  }

  /** Escaparate del hangar: avión enfocado girando en el aire (o en planta / perfil) */
  private updateShowroom() {
    const pr = this.progress;
    const pl = PLANES.find((x) => x.id === (this.hangarFocus ?? pr.p.plane)) ?? pr.plane;
    const paint = PAINTS.find((x) => x.id === this.hangarPaint) ?? pr.paint;
    $('sr-name').textContent = this.hangarPaint ? `${pl.name} · ${paint.name}` : pl.name;
    $('sr-desc').textContent = `${pl.weapon.name} · ${pl.description}`;
    $('showroom').classList.toggle('blueprint', this.previewMode !== '3d');
    document.querySelectorAll<HTMLElement>('.sr-modes button').forEach((b) => b.classList.toggle('active', b.dataset.view === this.previewMode));
    this.preview.show($<HTMLCanvasElement>('hangar-view'), pl.id, paint.accent, paint.body, this.previewMode);
  }

  /** Fichas de los aviones disponibles para elegir antes de jugar */
  private renderPlaneStrip(stripId: string, onPick: () => void) {
    const pr = this.progress;
    const owned = PLANES.filter((pl) => pr.p.planes.includes(pl.id));
    $(stripId).replaceChildren(
      ...owned.map((pl) => {
        const b = document.createElement('button');
        b.className = `plane-chip${pr.p.plane === pl.id ? ' selected' : ''}`;
        const img = document.createElement('img');
        img.src = this.preview.thumb(pl.id, pr.paint.accent, pr.paint.body);
        img.alt = '';
        b.append(img, pl.name);
        b.title = pl.description;
        b.addEventListener('click', () => {
          if (pr.p.plane === pl.id) return;
          pr.select('plane', pl.id);
          this.applyLoadout();
          onPick();
        });
        return b;
      }),
    );
  }

  /** Preparar vuelo: avión elegido en 3D + selector */
  private renderPlanePicker() {
    const pr = this.progress;
    const pl = pr.plane;
    $('pf-plane-name').textContent = pl.name;
    const sp = Math.round(pl.speed * 100);
    $('pf-plane-weapon').textContent = `${pl.weapon.name} · velocidad ${sp} % · blindaje ${Math.round(pl.armor * 100)} %`;
    this.renderPlaneStrip('pf-planes', () => this.renderPlanePicker());
    this.preview.show($<HTMLCanvasElement>('pf-plane-view'), pl.id, pr.paint.accent, pr.paint.body, '3d');
  }

  private openAchievements() {
    const pr = this.progress;
    show('achievements', true);
    const done = Object.keys(pr.p.achievements).length;
    $('ach-count').textContent = `${done} de ${ACHIEVEMENTS.length} conseguidos`;
    $('ach-list').replaceChildren(
      ...ACHIEVEMENTS.map((a) => {
        const li = document.createElement('li');
        const got = !!pr.p.achievements[a.id];
        li.className = got ? 'got' : '';
        li.innerHTML = `<span class="medal"></span><div><b></b><small></small></div><em>+${a.reward}</em>`;
        (li.querySelector('b') as HTMLElement).textContent = a.name;
        (li.querySelector('small') as HTMLElement).textContent = a.description;
        return li;
      }),
    );
  }

  /** Pantalla «Un jugador»: modos agrupados con el récord de cada uno */
  private openPlay() {
    const best = (k: string) => {
      switch (k) {
        case 'free': {
          const b = Number(store.get(`best.${this.stage.id}`) ?? 0);
          return b ? `Récord: ${b} anillos` : '';
        }
        case 'delivery': {
          const b = Number(store.get('best.delivery') ?? 0);
          return b ? `Récord: ${b} puntos` : '';
        }
        case 'waves': {
          const b = Number(store.get('best.waves') ?? 0);
          return b ? `Récord: oleada ${b}` : '';
        }
        case 'race': {
          const b = loadBest(courseId(this.stage.id, COURSES[0]));
          return b ? `Sprint: ${formatTime(b.time)}` : '';
        }
        case 'daily': {
          const t = this.dailyBest();
          return t !== undefined ? `Hoy: ${formatTime(t)}` : 'Sin completar hoy';
        }
      }
      return '';
    };
    document.querySelectorAll<HTMLElement>('#play [data-best]').forEach((el) => (el.textContent = best(el.dataset.best!)));
    const last = store.get('lastMode');
    document.querySelectorAll<HTMLElement>('#play .mode-card').forEach((b) => b.classList.toggle('last', b.dataset.mode === last));
    show('play', true);
  }

  /** Preparar vuelo: solo las opciones que necesita el modo elegido */
  private openPreflight(mode: PfMode) {
    if (mode === 'circuits') {
      this.openCircuits();
      return;
    }
    // Mundo abierto: su propio planificador de vuelo (salida y destino)
    if (mode === 'open') {
      store.set('lastMode', mode);
      show('play', false);
      const open = STAGES.find((s) => s.open);
      if (open) this.openPlanner(open, () => this.startFree());
      return;
    }
    this.pfMode = mode;
    // Los demás modos no usan el mundo abierto: se vuelve a un escenario normal
    if (this.stage.open && mode !== 'daily' && mode !== 'war') this.loadStage(getStage('metropolis'));
    $('pf-title').textContent = PF_INFO[mode].title;
    $('pf-desc').textContent = PF_SHORT[mode] ?? PF_INFO[mode].desc;
    $('pf-long').textContent = PF_INFO[mode].desc;
    show('pf-more', !!PF_INFO[mode].desc && !!PF_SHORT[mode]);
    ($('pf-more') as HTMLDetailsElement).open = false;
    const battleLike = mode === 'battle' || mode === 'koth' || mode === 'tag' || mode === 'royale' || mode === 'boss';
    show('pf-course', mode === 'race');
    show('pf-stage', mode !== 'daily' && mode !== 'war');
    show('pf-war', mode === 'war');
    if (mode === 'war') this.renderWarList();
    show('pf-daily', mode === 'daily');
    show('pf-level', mode === 'hover');
    show('pf-circuit', mode === 'hover');
    if (mode === 'hover') {
      this.renderHoverLevel();
      this.renderCircuits();
    }
    if (mode === 'daily') {
      const d = dailyChallenge();
      $('pf-desc').textContent = `${dayLabel()}: el mismo circuito de ${d.def.gates} hitos para todos.`;
      $('pf-long').textContent = 'Vuélalo de día o de noche; cada versión tiene su propia clasificación.';
      show('pf-more', true);
      this.renderDailyChoice();
    }
    show('pf-battle', battleLike);
    if (mode === 'race') this.renderCourses();
    if (battleLike) {
      const sel = $<HTMLSelectElement>('bp-bkind');
      // Una sola «Batalla» con todos sus tipos (pilla-pilla, supervivencia y jefe final incluidos)
      for (const o of [...sel.options]) o.hidden = false;
      if (mode !== 'battle') sel.value = mode;
      const time = $<HTMLSelectElement>('bp-btime');
      if (mode === 'royale') time.value = '180';
      else if (mode === 'boss') time.value = '480';
      else if (time.value === '480') time.value = '300';
      if (mode === 'boss') $<HTMLInputElement>('bp-bots').value = '2';
      show('pf-bkind-field', mode === 'battle');
      show('bp-help', mode === 'battle');
      this.updateBattlePicker();
    }
    $('btn-go').textContent = PF_GO[mode] ?? '✈️ Despegar';
    show('play', false);
    show('preflight', true);
    this.renderPlanePicker();
    // Lo elegido, a la vista en cada carrusel
    requestAnimationFrame(() => document.querySelectorAll<HTMLElement>('#preflight .stage-card.active').forEach((el) => el.scrollIntoView({ inline: 'center', block: 'nearest' })));
  }

  /** Lista de misiones de guerra agrupadas por frentes (con medallas y su avión) */
  private renderWarList() {
    const pick = this.pfWar;
    const pl = pick.plane ? PLANES.find((x) => x.id === pick.plane) : null;
    $('pf-desc').textContent = `${pick.brief}${pl ? ` Avión: ${pl.name}.` : ''}`;
    const items: HTMLElement[] = [];
    for (const fr of WAR_FRONTS) {
      const list = WAR_MISSIONS.filter((m) => m.front === fr.id);
      if (!list.length) continue;
      const h = document.createElement('div');
      h.className = 'war-front';
      h.innerHTML = '<b></b><small></small>';
      (h.querySelector('b') as HTMLElement).textContent = fr.name;
      (h.querySelector('small') as HTMLElement).textContent = fr.sub;
      items.push(h);
      for (const m of list) {
        const b = document.createElement('button');
        b.className = `stage-card war-card${m.id === pick.id ? ' active' : ''}`;
        const stars = Number(store.get(warStarsKey(m.id)) ?? 0);
        const txt = document.createElement('span');
        const t = document.createElement('b');
        t.textContent = m.title;
        const y = document.createElement('em');
        y.className = 'stage-tag war-year';
        y.textContent = m.year;
        t.append(y);
        const mp = m.plane ? PLANES.find((x) => x.id === m.plane) : null;
        const d = document.createElement('small');
        d.textContent = `${m.inspired ? `Inspirada en ${m.inspired}` : 'Operación inventada'} · ${mp ? mp.name : 'tu avión'} · ${getStage(m.stage).name}`;
        const st = document.createElement('i');
        st.className = 'war-stars';
        st.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
        if (mp) {
          const img = document.createElement('img');
          img.className = 'war-thumb';
          img.alt = '';
          img.src = this.preview.thumb(mp.id, 0xffffff, 0xffffff);
          b.append(img);
        }
        txt.append(t, d);
        b.append(txt, st);
        b.addEventListener('click', () => {
          this.pfWar = m;
          this.renderWarList();
        });
        items.push(b);
      }
    }
    $('war-list').replaceChildren(...items);
  }

  private renderCircuits() {
    $('circuit-list').replaceChildren(
      ...CIRCUITS.map((c, i) => {
        const b = document.createElement('button');
        b.className = `stage-card${i === this.hoverCircuit ? ' active' : ''}`;
        const sw = document.createElement('span');
        sw.className = 'swatch';
        const th = c.theme;
        const rgb = (a: number[]) => `rgb(${a.join(',')})`;
        const w = (a: number[]) => `rgb(${a.map((v) => Math.round(v * 255)).join(',')})`;
        sw.style.background = `linear-gradient(90deg, ${w(th.wall)} 0 12%, ${rgb(th.kerbA)} 12% 20%, ${rgb(th.road)} 20% 46%, ${rgb(th.line)} 46% 54%, ${rgb(th.road)} 54% 80%, ${rgb(th.kerbA)} 80% 88%, ${w(th.wall)} 88%)`;
        const txt = document.createElement('span');
        const t = document.createElement('b');
        t.textContent = c.name;
        const d = document.createElement('small');
        d.textContent = c.desc;
        txt.append(t, d);
        b.append(sw, txt);
        b.addEventListener('click', () => {
          this.hoverCircuit = i;
          store.set('hoverCircuit', String(i));
          this.renderCircuits();
        });
        return b;
      }),
    );
  }

  /** Ajustes por pestañas: cada grupo (Piloto, Controles…) en su propia pestaña */
  private setupSettingsTabs() {
    const panel = document.querySelector<HTMLElement>('#settings .panel');
    const tabs = $('set-tabs');
    if (!panel || tabs.childElementCount) return;
    const heads = [...panel.querySelectorAll<HTMLElement>(':scope > h3.set-group')];
    const icons: Record<string, string> = { Piloto: '👤', Controles: '🎮', Juego: '🏁', 'Imagen y sonido': '🔊', 'Perfil en la nube': '☁️' };
    const secs = heads.map((h) => {
      const sec = document.createElement('section');
      sec.className = 'set-sec';
      let n = h.nextElementSibling;
      while (n && !(n.matches('h3.set-group') || n.matches('.set-done'))) {
        const nx = n.nextElementSibling;
        sec.append(n);
        n = nx;
      }
      h.replaceWith(sec);
      return { name: h.textContent ?? '', sec };
    });
    const pick = (i: number) => {
      secs.forEach((x, j) => x.sec.classList.toggle('hidden', j !== i));
      tabs.querySelectorAll('button').forEach((b, j) => b.setAttribute('aria-selected', String(j === i)));
    };
    secs.forEach((x, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.innerHTML = `<span>${icons[x.name] ?? '•'}</span>${x.name.replace('Perfil en la nube', 'Nube').replace('Imagen y sonido', 'Imagen y sonido')}`;
      b.addEventListener('click', () => pick(i));
      tabs.append(b);
    });
    pick(0);
  }

  private renderHoverLevel() {
    document.querySelectorAll<HTMLElement>('#pf-level .lv-card').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.level) === this.hoverLevel)));
  }

  private renderDailyChoice() {
    for (const v of ['day', 'night'] as const) {
      const d = dailyChallenge(new Date(), v);
      const t = this.dailyBest(v);
      $(`dn-${v}-sub`).textContent = `${d.stage.name}${t !== undefined ? ` · tu mejor ${formatTime(t)}` : ''}`;
      $(`dn-${v}`).setAttribute('aria-pressed', String(this.dailyVariant === v));
    }
  }

  private renderCourses() {
    $('course-list').replaceChildren(
      ...COURSES.map((c) => {
        const b = document.createElement('button');
        b.className = `stage-card${c.id === this.pfCourse.id ? ' active' : ''}`;
        const best = loadBest(courseId(this.stage.id, c));
        const txt = document.createElement('span');
        const t = document.createElement('b');
        t.textContent = c.name;
        const d = document.createElement('small');
        d.textContent = `${c.description}${best ? ` · Tu récord ${formatTime(best.time)}` : ''}`;
        txt.append(t, d);
        b.append(txt);
        b.addEventListener('click', () => {
          this.pfCourse = c;
          this.renderCourses();
        });
        return b;
      }),
    );
  }

  private launchPreflight() {
    const mode = this.pfMode;
    store.set('lastMode', mode);
    show('preflight', false);
    switch (mode) {
      case 'free':
        this.startFree();
        break;
      case 'delivery':
        this.startDelivery();
        break;
      case 'waves':
        this.startWaves();
        break;
      case 'race':
        this.startRace(this.pfCourse);
        break;
      case 'daily':
        this.startDaily(this.dailyVariant);
        break;
      case 'war':
        this.startWar(this.pfWar);
        break;
      case 'hover':
        this.startHover();
        break;
      default:
        this.startBattle(this.readBattleForm('bp'));
    }
  }

  private buildStageList(container: HTMLElement, onPick: (s: Stage) => void) {
    container.innerHTML = '';
    let group = '';
    for (const s of STAGES) {
      // El mundo abierto es un modo propio (con planificador), no un escenario de la lista
      if (s.open) continue;
      const g = s.real ? 'Ciudades reales' : 'Escenarios';
      if (g !== group) {
        group = g;
        const h = document.createElement('div');
        h.className = 'stage-group';
        h.innerHTML = `<b>${g}</b><small>${s.real ? 'Relieve y edificios reales · OpenStreetMap' : 'Mundos inventados'}</small>`;
        container.append(h);
      }
      const b = document.createElement('button');
      b.className = 'stage-card';
      b.dataset.stage = s.id;
      const sw = document.createElement('span');
      sw.className = 'swatch';
      sw.style.background = `linear-gradient(180deg, ${s.sky.top} 0%, ${s.sky.horizon} 45%, ${s.palette.water[1]} 46%, ${s.palette.grass[0]} 75%, ${s.palette.buildings[0]} 100%)`;
      const txt = document.createElement('span');
      const t = document.createElement('b');
      t.textContent = s.name;
      const d = document.createElement('small');
      d.textContent = s.description;
      if (s.tag) {
        const tg = document.createElement('em');
        tg.className = 'stage-tag';
        tg.textContent = s.tag;
        t.append(tg);
      }
      txt.append(t, d);
      b.append(sw, txt);
      b.addEventListener('click', () => onPick(s));
      container.append(b);
      this.stageListEls.push(b);
    }
    // El escenario actual sale marcado desde el principio (se carga antes de crear la lista)
    this.refreshStageLists();
  }

  private refreshStageLists() {
    for (const el of this.stageListEls) el.classList.toggle('active', el.dataset.stage === this.stage?.id);
  }

  private async openBoard(stageId: StageId) {
    show('board', true);
    const tabs = $('board-tabs');
    tabs.innerHTML = '';
    for (const s of STAGES) {
      const t = document.createElement('button');
      t.textContent = s.name;
      t.classList.toggle('active', s.id === stageId);
      t.addEventListener('click', () => this.openBoard(s.id));
      tabs.append(t);
    }
    const list = $('board-list');
    const li = (text: string, cls = 'empty') => {
      const el = document.createElement('li');
      el.className = cls;
      el.textContent = text;
      return el;
    };
    list.replaceChildren(li('Cargando…'));
    const daily = dailyChallenge(new Date(), 'day');
    const dailyId = courseId(daily.stage.id, daily.def);
    const nightDaily = dailyChallenge(new Date(), 'night');
    const nightId = courseId(nightDaily.stage.id, nightDaily.def);
    const localBest = Number(store.get(`best.${stageId}`) ?? 0);
    if (!firebase.enabled) {
      const rows: HTMLElement[] = [li('Tus récords en este dispositivo', 'heading'), li(`Vuelo libre: ${localBest} anillos`)];
      for (const c of COURSES) {
        const b = loadBest(courseId(stageId, c));
        rows.push(li(`${c.name}: ${b ? formatTime(b.time) : 'sin tiempo'}`));
      }
      const db = this.dailyBest('day');
      const dn = this.dailyBest('night');
      rows.push(li(`Desafío de hoy (día): ${db !== undefined ? formatTime(db) : 'sin tiempo'}`));
      rows.push(li(`Desafío de hoy (noche): ${dn !== undefined ? formatTime(dn) : 'sin tiempo'}`));
      rows.push(li('Configura Firebase para ver la clasificación global.'));
      list.replaceChildren(...rows);
      return;
    }
    try {
      const uid = await firebase.uid();
      const [dailyTimes, nightTimes, rings, ...times] = await Promise.all([
        firebase.topTimes(dailyId, 10),
        firebase.topTimes(nightId, 10),
        firebase.top(stageId),
        ...COURSES.map((c) => firebase.topTimes(courseId(stageId, c), 5)),
      ]);
      const rows: HTMLElement[] = [];
      for (const [label, list] of [['de día', dailyTimes], ['de noche', nightTimes]] as const) {
        rows.push(li(`Desafío diario ${label} · ${dayLabel()}`, 'heading'));
        if (!list.length) rows.push(li('Nadie lo ha completado todavía hoy.'));
        list.forEach((t, i) => rows.push(this.boardRow(i + 1, boardName(t.name, t.uid), '', formatTime(t.timeMs / 1000), t.uid === uid)));
      }
      rows.push(li('Vuelo libre · anillos', 'heading'));
      if (!rings.length) rows.push(li('Aún no hay puntuaciones.'));
      rings.forEach((r, i) => rows.push(this.boardRow(i + 1, boardName(r.name, r.uid), `${r.maxSpeed} km/h`, `${r.rings} ◎`, r.uid === uid)));
      COURSES.forEach((c, k) => {
        rows.push(li(`${c.name} · tiempos`, 'heading'));
        if (!times[k].length) rows.push(li('Aún no hay tiempos.'));
        times[k].forEach((t, i) => rows.push(this.boardRow(i + 1, boardName(t.name, t.uid), '', formatTime(t.timeMs / 1000), t.uid === uid)));
      });
      list.replaceChildren(...rows);
    } catch (e) {
      console.warn(e);
      list.replaceChildren(li('No se pudo cargar la clasificación.'));
    }
  }

  private boardRow(pos: number, name: string, extra: string, value: string, me: boolean) {
    const el = document.createElement('li');
    if (me) el.classList.add('me');
    const p = document.createElement('span');
    p.className = 'pos';
    p.textContent = String(pos);
    const n = document.createElement('span');
    n.textContent = name;
    const sp = document.createElement('span');
    sp.className = 'speed';
    sp.textContent = extra;
    const v = document.createElement('b');
    v.textContent = value;
    el.append(p, n, sp, v);
    return el;
  }
}

/** ¿Hay un objetivo fijado? (para no tapar su marcador) */
function lockFor(g: Game) {
  return !!(g.alive && g.guns.lock);
}

function selectText(el: HTMLElement) {
  const r = document.createRange();
  r.selectNodeContents(el);
  const sel = window.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(r);
}

const game = new Game();
if (import.meta.env.DEV) (window as unknown as { __ff: Game }).__ff = game;

/** Nombre del ajuste de respuesta del avión */
function handlingLabel(h: number) {
  const pct = `${Math.round(h * 100)} %`;
  if (h < 0.75) return `Muy pesado · ${pct}`;
  if (h < 0.95) return `Pesado · ${pct}`;
  if (h <= 1.05) return `Normal · ${pct}`;
  if (h <= 1.3) return `Ágil · ${pct}`;
  return `Nervioso · ${pct}`;
}
