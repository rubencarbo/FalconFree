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
      vec2 t = uInk / uRes;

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
        float bands = 4.0;
        // Redondeo al tono más cercano (la imagen no se oscurece) con un borde de banda algo suave
        float x = lc * bands;
        float q = (floor(x) + smoothstep(0.42, 0.58, fract(x))) / bands;
        q = max(q, 0.1);
        c *= q / max(lc, 0.02);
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
