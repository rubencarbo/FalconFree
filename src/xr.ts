import * as THREE from 'three';

/**
 * Modo VR (WebXR) para Meta Quest y otras gafas: el mismo juego, visto desde la cabina.
 * - Mientras se está en VR la cámara cuelga de un soporte que se coloca cada fotograma en la cabina
 *   (three.js lo aplica en el mismo fotograma, sin retraso); tras dibujar, la cámara vuelve a tener su
 *   posición en el mundo para el resto del juego (cielo, efectos, carga del escenario)
 * - Los mandos (sticks, gatillos y botones) se leen como un mando más
 * - El marcador HTML no se ve dentro de las gafas: se dibuja en un panel 3D delante del piloto
 */
export interface XRPad {
  x: number;
  y: number;
  boost: boolean;
  fire: boolean;
  brake: boolean;
  missile: boolean;
  exit: boolean;
}

export class XRMode {
  readonly dolly = new THREE.Group();
  supported = false;
  /** se llama al entrar y al salir de VR */
  onChange?: (active: boolean) => void;
  private session: XRSession | null = null;
  private prevBtn = new Map<string, boolean>();
  private hudCanvas = document.createElement('canvas');
  private hudCtx: CanvasRenderingContext2D;
  private hudTex: THREE.CanvasTexture;
  private hudMesh: THREE.Mesh;
  private msg = '';
  private msgT = 0;
  private hudT = 0;

  constructor(
    private renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    private camera: THREE.PerspectiveCamera,
  ) {
    renderer.xr.enabled = true;
    renderer.xr.setReferenceSpaceType('local');
    // El soporte solo lleva el panel del marcador (va con la cabina)
    scene.add(this.dolly);
    // Panel del marcador: abajo y algo inclinado, como el salpicadero de la cabina
    this.hudCanvas.width = 512;
    this.hudCanvas.height = 256;
    this.hudCtx = this.hudCanvas.getContext('2d')!;
    this.hudTex = new THREE.CanvasTexture(this.hudCanvas);
    this.hudTex.colorSpace = THREE.SRGBColorSpace;
    this.hudMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.28, 0.64), new THREE.MeshBasicMaterial({ map: this.hudTex, transparent: true, depthTest: false, depthWrite: false }));
    // A 1,8 m: la cámara del juego no dibuja nada a menos de 1 m
    this.hudMesh.position.set(0, -0.62, -1.75);
    this.hudMesh.rotation.x = -0.35;
    this.hudMesh.renderOrder = 999;
    this.hudMesh.visible = false;
    this.dolly.add(this.hudMesh);
    const xr = (navigator as Navigator & { xr?: XRSystem }).xr;
    xr?.isSessionSupported('immersive-vr')
      .then((ok) => {
        this.supported = ok;
        this.onChange?.(false);
      })
      .catch(() => {});
  }

  get active() {
    return this.renderer.xr.isPresenting;
  }

  /** Entra en VR (tiene que llamarse desde un toque o clic) */
  async enter() {
    const xr = (navigator as Navigator & { xr?: XRSystem }).xr;
    if (!xr || this.session) return false;
    try {
      const session = await xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] });
      this.session = session;
      session.addEventListener('end', () => {
        this.session = null;
        this.hudMesh.visible = false;
        this.dolly.remove(this.camera);
        this.camera.updateMatrixWorld(true);
        this.dolly.position.set(0, 0, 0);
        this.dolly.quaternion.identity();
        this.dolly.updateMatrixWorld(true);
        this.onChange?.(false);
      });
      this.renderer.xr.setFoveation(1);
      await this.renderer.xr.setSession(session);
      this.dolly.add(this.camera);
      this.hudMesh.visible = true;
      this.onChange?.(true);
      return true;
    } catch {
      this.session = null;
      return false;
    }
  }

  exit() {
    void this.session?.end();
  }

  /**
   * Coloca al piloto en la cabina. `roll` se reduce (rollKeep) para marear menos:
   * el horizonte gira menos que el avión.
   */
  place(pos: THREE.Vector3, pitch: number, yaw: number, roll: number, eyeUp: number, eyeFwd: number, rollKeep = 0.35) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll * rollKeep, 'YXZ'));
    this.dolly.quaternion.copy(q);
    this.dolly.position.copy(pos).add(new THREE.Vector3(0, eyeUp, -eyeFwd).applyQuaternion(q));
    this.dolly.updateMatrixWorld(true);
  }

  /** Tras dibujar: la cámara recupera su posición en el mundo (la usan el cielo, los efectos…) */
  afterRender() {
    if (!this.active) return;
    this.camera.matrixWorld.decompose(this.camera.position, this.camera.quaternion, this.camera.scale);
  }

  /** Lee los mandos de las gafas (perfil xr-standard) */
  read(): XRPad | null {
    const s = this.session;
    if (!s) return null;
    const out: XRPad = { x: 0, y: 0, boost: false, fire: false, brake: false, missile: false, exit: false };
    for (const src of s.inputSources) {
      const gp = src.gamepad;
      if (!gp) continue;
      const left = src.handedness === 'left';
      const ax = gp.axes[2] ?? 0;
      const ay = gp.axes[3] ?? 0;
      const dz = (v: number) => (Math.abs(v) < 0.12 ? 0 : v);
      // Cualquiera de los dos sticks dirige (el izquierdo es el principal)
      if (left || Math.abs(out.x) < 0.01) out.x += dz(ax);
      if (left || Math.abs(out.y) < 0.01) out.y += dz(ay);
      const pressed = (i: number) => !!gp.buttons[i]?.pressed;
      const edge = (i: number) => {
        const k = `${src.handedness}${i}`;
        const now = pressed(i);
        const was = this.prevBtn.get(k) ?? false;
        this.prevBtn.set(k, now);
        return now && !was;
      };
      if (left) {
        out.boost ||= pressed(0);
        out.brake ||= pressed(1);
        // Y (o el botón de menú): salir de VR
        if (edge(5)) out.exit = true;
      } else {
        out.fire ||= pressed(0);
        out.brake ||= pressed(4);
        if (edge(5)) out.missile = true;
      }
    }
    out.x = THREE.MathUtils.clamp(out.x, -1, 1);
    out.y = THREE.MathUtils.clamp(out.y, -1, 1);
    return out;
  }

  /** Vibración en los dos mandos */
  pulse(ms: number, strength = 0.6) {
    const s = this.session;
    if (!s) return;
    for (const src of s.inputSources) {
      const h = (src.gamepad as (Gamepad & { hapticActuators?: { pulse?: (v: number, ms: number) => void }[] }) | undefined)?.hapticActuators?.[0];
      try {
        h?.pulse?.(strength, ms);
      } catch {
        /* sin vibración */
      }
    }
  }

  /** Aviso grande en el panel (lo que en la pantalla sale como mensaje) */
  message(text: string) {
    this.msg = text.replace(/<[^>]*>/g, '');
    this.msgT = 2.2;
  }

  /** Redibuja el panel del marcador (unas 10 veces por segundo) */
  updateHud(dt: number, lines: { big: string; small: string; bar?: number }) {
    if (!this.active) return;
    this.msgT = Math.max(0, this.msgT - dt);
    this.hudT -= dt;
    if (this.hudT > 0) return;
    this.hudT = 0.1;
    const c = this.hudCtx;
    const W = this.hudCanvas.width;
    const H = this.hudCanvas.height;
    c.clearRect(0, 0, W, H);
    c.fillStyle = 'rgba(8, 14, 30, 0.72)';
    c.beginPath();
    c.roundRect(4, 4, W - 8, H - 8, 28);
    c.fill();
    c.fillStyle = '#ffd23a';
    c.font = 'italic 900 72px system-ui, sans-serif';
    c.textAlign = 'left';
    c.fillText(lines.big, 28, 92);
    c.fillStyle = '#ffffff';
    c.font = '700 34px system-ui, sans-serif';
    c.fillText(lines.small, 28, 142);
    if (lines.bar !== undefined) {
      c.fillStyle = 'rgba(0,0,0,0.5)';
      c.fillRect(28, 160, W - 56, 18);
      c.fillStyle = '#ff9a30';
      c.fillRect(28, 160, (W - 56) * THREE.MathUtils.clamp(lines.bar, 0, 1), 18);
    }
    if (this.msgT > 0) {
      c.fillStyle = '#7fe8ff';
      c.font = '800 36px system-ui, sans-serif';
      c.fillText(this.msg.slice(0, 26), 28, 226);
    }
    this.hudTex.needsUpdate = true;
  }
}
