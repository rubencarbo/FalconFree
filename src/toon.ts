import * as THREE from 'three';
import type { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

/**
 * Estilo «Cómic» (cel-shading): imagen de cómic dibujada a mano sobre el juego.
 * - Contornos de tinta negra en las siluetas (por saltos de profundidad) y más finos en los
 *   bordes de color (aristas de los bloques)
 * - Luz en 4 bandas planas, colores saturados y trama de rayas en las sombras
 * - Las líneas se aclaran con la distancia para que el horizonte no se llene de tinta
 * Es un paso de posprocesado: vale para todos los escenarios, aviones y efectos sin tocar materiales.
 */
const TOON_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    tDepth: { value: null as THREE.Texture | null },
    uRes: { value: new THREE.Vector2(1280, 720) },
    uNear: { value: 1 },
    uFar: { value: 9000 },
    uInk: { value: 1.6 },
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform sampler2D tDepth;
    uniform vec2 uRes;
    uniform float uNear;
    uniform float uFar;
    uniform float uInk;
    varying vec2 vUv;

    float rawDepth(vec2 uv) { return texture2D(tDepth, uv).x; }
    // Distancia real (en metros) a partir del valor del búfer de profundidad
    float linDepth(float z) {
      float ndc = z * 2.0 - 1.0;
      return (2.0 * uNear * uFar) / (uFar + uNear - ndc * (uFar - uNear));
    }
    float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

    void main() {
      vec4 src = texture2D(tDiffuse, vUv);
      // Trabajar en un espacio parecido al de la pantalla (las bandas se ven más regulares)
      vec3 c = sqrt(max(src.rgb, 0.0));
      float z = rawDepth(vUv);
      bool sky = z >= 0.99999;
      float d = linDepth(z);
      // Tinta más gruesa en lo cercano (tu nave, los rivales, el escenario a tu lado)
      vec2 t = uInk * (1.0 + 1.3 * (1.0 - smoothstep(30.0, 220.0, d))) / uRes;

      // --- Silueta: salto de profundidad relativo con los vecinos (cruz de 4 + diagonales)
      float dl = linDepth(rawDepth(vUv - vec2(t.x, 0.0)));
      float dr = linDepth(rawDepth(vUv + vec2(t.x, 0.0)));
      float dd = linDepth(rawDepth(vUv - vec2(0.0, t.y)));
      float du = linDepth(rawDepth(vUv + vec2(0.0, t.y)));
      float d1 = linDepth(rawDepth(vUv + t));
      float d2 = linDepth(rawDepth(vUv - t));
      float near = min(min(min(dl, dr), min(dd, du)), min(min(d1, d2), d));
      // Diferencia con el más cercano, relativa a la distancia: líneas iguales cerca y lejos
      float jump = (max(max(max(dl, dr), max(dd, du)), max(max(d1, d2), d)) - near) / max(near, 1.0);
      float sil = smoothstep(0.06, 0.16, jump);

      // --- Bordes de color (aristas de bloques, ventanas…): tinta más fina
      float lc = lum(c);
      float gx = lum(sqrt(max(texture2D(tDiffuse, vUv + vec2(t.x, 0.0)).rgb, 0.0))) - lum(sqrt(max(texture2D(tDiffuse, vUv - vec2(t.x, 0.0)).rgb, 0.0)));
      float gy = lum(sqrt(max(texture2D(tDiffuse, vUv + vec2(0.0, t.y)).rgb, 0.0))) - lum(sqrt(max(texture2D(tDiffuse, vUv - vec2(0.0, t.y)).rgb, 0.0)));
      float colEdge = smoothstep(0.18, 0.34, length(vec2(gx, gy)));

      // Las líneas se desvanecen a lo lejos (a partir de ~900 m) para no ensuciar el horizonte
      float fade = 1.0 - smoothstep(900.0, 3200.0, near);
      // Las líneas de detalle (ventanas, aristas) se quitan antes: así las ciudades no se llenan de rayas
      float detail = 1.0 - smoothstep(250.0, 1100.0, near);
      float ink = max(sil * fade, colEdge * 0.55 * detail);

      if (!sky) {
        // --- Cel-shading: la luminosidad en 4 bandas planas, conservando el color
        // (la luz ya viene en escalones de los materiales «toon»: aquí solo se aplanan algo los degradados)
        float bands = 5.0;
        // Redondeo al tono más cercano (la imagen no se oscurece) con un borde de banda algo suave
        float x = lc * bands;
        float q = (floor(x) + smoothstep(0.42, 0.58, fract(x))) / bands;
        q = max(q, 0.1);
        c = mix(c, c * (q / max(lc, 0.02)), 0.55);
        // Colores de cómic: más saturados
        float l2 = lum(c);
        c = mix(vec3(l2), c, 1.3);
        // Trama de rayas diagonales en las sombras (como entintado a mano)
        // Solo en las sombras más profundas y cerca, para no rayar el agua ni el asfalto
        float shade = 1.0 - smoothstep(0.1, 0.2, q);
        float h = step(0.62, fract((gl_FragCoord.x + gl_FragCoord.y) / (6.0 * uInk)));
        c *= 1.0 - 0.22 * h * shade * (1.0 - smoothstep(150.0, 600.0, d));
      }
      // Tinta casi negra con un toque azul
      c = mix(c, vec3(0.03, 0.025, 0.05), clamp(ink, 0.0, 1.0));
      gl_FragColor = vec4(c * c, src.a);
    }
  `,
};

/** Paso del compositor: lee la profundidad de la imagen que acaba de dibujar la escena */
export class ToonPass extends ShaderPass {
  constructor(private camera: THREE.PerspectiveCamera) {
    super(TOON_SHADER);
  }

  override render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget, deltaTime: number, maskActive: boolean) {
    this.uniforms.tDepth.value = readBuffer.depthTexture;
    this.uniforms.uNear.value = this.camera.near;
    this.uniforms.uFar.value = this.camera.far;
    this.uniforms.uRes.value.set(readBuffer.width, readBuffer.height);
    super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
  }
}

/** Los dos búferes del compositor guardan también la profundidad (la necesita el contorno) */
export function enableComposerDepth(composer: EffectComposer) {
  for (const rt of [composer.renderTarget1, composer.renderTarget2]) {
    if (rt.depthTexture) continue;
    const dt = new THREE.DepthTexture(rt.width, rt.height);
    dt.type = THREE.UnsignedIntType;
    rt.depthTexture = dt;
    rt.depthBuffer = true;
  }
}

/**
 * Materiales de cómic: mientras el estilo está activo, los materiales con luz (Lambert) de la escena
 * se cambian por materiales «toon» con la luz del sol en 3 escalones nítidos. Los colores que el juego
 * cambia sobre la marcha (pintura arcoíris, daños, luces de noche) se copian cada fotograma.
 * Al apagar el estilo se devuelven los originales.
 */
export class ToonMaterials {
  private gradient: THREE.DataTexture;
  private pairs = new Map<THREE.MeshLambertMaterial, THREE.MeshToonMaterial>();
  private swapped = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  private scanT = 0;
  active = false;

  constructor(private scene: THREE.Scene) {
    // Sombra, media luz y luz plena
    const data = new Uint8Array([110, 110, 110, 255, 185, 185, 185, 255, 255, 255, 255, 255]);
    this.gradient = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
    this.gradient.minFilter = THREE.NearestFilter;
    this.gradient.magFilter = THREE.NearestFilter;
    this.gradient.generateMipmaps = false;
    this.gradient.needsUpdate = true;
  }

  private toonOf(m: THREE.MeshLambertMaterial) {
    let t = this.pairs.get(m);
    if (!t) {
      t = new THREE.MeshToonMaterial({ gradientMap: this.gradient });
      // Propiedades comunes (transparencia, polygon offset, caras, profundidad…) y las de color y luz
      THREE.Material.prototype.copy.call(t, m);
      t.color.copy(m.color);
      t.map = m.map;
      t.emissive.copy(m.emissive);
      t.emissiveMap = m.emissiveMap;
      t.emissiveIntensity = m.emissiveIntensity * (m.emissiveMap ? 1 : 0.55);
      t.alphaMap = m.alphaMap;
      t.fog = m.fog;
      t.wireframe = m.wireframe;
      // Retoques de shader propios (ventanas, hologramas, nubes, humo): los mismos trozos existen en el toon
      t.onBeforeCompile = m.onBeforeCompile;
      t.customProgramCacheKey = m.customProgramCacheKey;
      t.defines = m.defines ? { ...m.defines } : t.defines;
      this.pairs.set(m, t);
    }
    return t;
  }

  private swap(o: THREE.Object3D) {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    // (si el juego le ha puesto otro material Lambert, se vuelve a cambiar y se recuerda el nuevo)
    const mat = mesh.material;
    const isL = (x: THREE.Material): x is THREE.MeshLambertMaterial => (x as THREE.MeshLambertMaterial).isMeshLambertMaterial === true;
    if (Array.isArray(mat)) {
      if (!mat.some(isL)) return;
      this.swapped.set(mesh, mat);
      mesh.material = mat.map((x) => (isL(x) ? this.toonOf(x) : x));
    } else if (isL(mat)) {
      this.swapped.set(mesh, mat);
      mesh.material = this.toonOf(mat);
    }
  }

  /** Cada fotograma: busca objetos nuevos (dos veces por segundo) y copia los cambios de color */
  update(dt: number, on: boolean) {
    if (on !== this.active) {
      this.active = on;
      if (on) this.scanT = 0;
      else this.restore();
    }
    if (!on) return;
    this.scanT -= dt;
    if (this.scanT <= 0) {
      this.scanT = 0.5;
      this.scene.traverse((o) => this.swap(o));
      // Objetos que ya no están en la escena y materiales que ya nadie usa: se olvidan
      const used = new Set<THREE.Material>();
      for (const [m, orig] of this.swapped) {
        if (!m.parent) this.swapped.delete(m);
        else for (const x of Array.isArray(orig) ? orig : [orig]) used.add(x);
      }
      for (const [l, t] of this.pairs) {
        if (used.has(l)) continue;
        t.dispose();
        this.pairs.delete(l);
      }
    }
    for (const [l, t] of this.pairs) {
      t.color.copy(l.color);
      t.emissive.copy(l.emissive);
      // El escalón de luz plena ya aclara mucho: el brillo propio sin textura (nubes, piezas) se baja
      // para que no se queme la imagen; el de las ventanas (con textura) se queda igual
      t.emissiveIntensity = l.emissiveIntensity * (l.emissiveMap ? 1 : 0.55);
      t.opacity = l.opacity;
      t.visible = l.visible;
      if (t.map !== l.map || t.emissiveMap !== l.emissiveMap) {
        t.map = l.map;
        t.emissiveMap = l.emissiveMap;
        t.needsUpdate = true;
      }
      if (t.transparent !== l.transparent) {
        t.transparent = l.transparent;
        t.needsUpdate = true;
      }
    }
  }

  /** Vuelve a poner los materiales originales */
  private restore() {
    for (const [mesh, mat] of this.swapped) {
      const cur = mesh.material;
      // Si el juego le puso otro material mientras tanto, se respeta
      const ours = Array.isArray(cur) ? cur.some((x) => (x as THREE.MeshToonMaterial).isMeshToonMaterial) : (cur as THREE.MeshToonMaterial).isMeshToonMaterial;
      if (ours) mesh.material = mat;
    }
    this.swapped.clear();
    for (const t of this.pairs.values()) t.dispose();
    this.pairs.clear();
  }
}
