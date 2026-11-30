import * as THREE from 'three';
import type { Flight } from './jet';

export type CameraMode = 'chase' | 'far' | 'top' | 'cockpit';
export const CAMERA_MODES: CameraMode[] = ['chase', 'far', 'top', 'cockpit'];
export const CAMERA_LABELS: Record<CameraMode, string> = {
  chase: 'Básica',
  far: 'Lejana',
  top: 'Cenital',
  cockpit: 'Cabina',
};

export class CameraRig {
  mode: CameraMode = 'chase';
  private pos = new THREE.Vector3();
  private look = new THREE.Vector3();
  private initialized = false;
  private shake = 0;
  /** fracción del alabeo que copia la cámara (ajuste «Inclinación de la cámara») */
  tilt = 0.25;
  /** Modo Arcade HD: cámara de persecución más cerca, el avión se ve grande */
  close = false;
  /** Carrera a ras de suelo: cámara baja y pegada, mirando lejos */
  hover = false;
  /** Carrera a ras de suelo: dirección de la cámara (la de la pista, no la del morro) */
  hoverDir: THREE.Vector3 | null = null;
  /** Carrera a ras de suelo: «arriba» de la pista (en los loops la cámara gira con ella) */
  hoverUp: THREE.Vector3 | null = null;
  private upS = new THREE.Vector3(0, 1, 0);
  private dirS = new THREE.Vector3(0, 0, -1);

  constructor(public camera: THREE.PerspectiveCamera) {}

  snap() {
    this.initialized = false;
  }

  addShake(v: number) {
    this.shake = Math.max(this.shake, v);
  }

  update(dt: number, f: Flight, speedFactor: number) {
    const cam = this.camera;
    const fwd = this.hover && this.hoverDir ? this.hoverDir.clone() : f.forward(new THREE.Vector3());
    const flat = new THREE.Vector3(-Math.sin(f.yaw), 0, -Math.cos(f.yaw));
    const baseFov = this.mode === 'cockpit' ? 70 : 62;
    const fov = baseFov + speedFactor * 14;
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov += (fov - cam.fov) * Math.min(1, dt * 3);
      cam.updateProjectionMatrix();
    }

    if (this.hover && this.hoverDir && this.hoverUp && this.mode !== 'cockpit') {
      // Rasante GP, cámara de los clásicos (F-Zero, WipEout, Mario Kart): pegada a la nave, algo alta para
      // ver los dos muros, y girando con el morro con un pequeño retraso (se ve girar la nave al tocar)
      if (!this.initialized) {
        this.dirS.copy(this.hoverDir);
        this.upS.copy(this.hoverUp);
      }
      // Casi rígida detrás de la nave (como F-Zero): al girar se ve girar la pista, no la nave sobre sí misma
      this.dirS.lerp(this.hoverDir, 1 - Math.exp(-dt * 30)).normalize();
      this.upS.lerp(this.hoverUp, 1 - Math.exp(-dt * 6)).normalize();
      // Más alta y algo más lejos, como en F-Zero: la pista se ve como una cinta con el paisaje alrededor
      const back = 10 + speedFactor * 2.5;
      cam.position.copy(f.pos).addScaledVector(this.dirS, -back).addScaledVector(this.upS, 4.6);
      this.look.copy(f.pos).addScaledVector(this.dirS, 40).addScaledVector(this.upS, -2.2);
      this.pos.copy(cam.position);
      this.initialized = true;
      cam.up.copy(this.upS);
      cam.lookAt(this.look);
      this.applyShake(dt);
      return;
    }

    if (this.mode === 'cockpit') {
      const q = f.quaternion();
      const offset = new THREE.Vector3(0, 1.6, -5).applyQuaternion(q);
      cam.position.copy(f.pos).add(offset);
      cam.quaternion.copy(q);
      this.applyShake(dt);
      this.initialized = false;
      return;
    }

    let targetPos: THREE.Vector3;
    let targetLook: THREE.Vector3;
    const up = new THREE.Vector3(0, 1, 0);
    if (this.mode === 'top') {
      targetPos = f.pos.clone().add(new THREE.Vector3(0, 260, 0)).addScaledVector(flat, -30);
      targetLook = f.pos.clone().addScaledVector(flat, 40);
      up.copy(flat);
    } else {
      const back = this.mode === 'far' ? 130 : this.hover ? 7 : this.close ? 30 : 42;
      const height = this.mode === 'far' ? 48 : this.hover ? 2.0 : this.close ? 8.5 : 12;
      const hu = this.hover && this.hoverUp ? this.hoverUp : null;
      if (hu) {
        // Arriba de la pista suavizado: en los loops la cámara rueda con el rizo
        this.upS.lerp(hu, Math.min(1, dt * 10)).normalize();
        up.copy(this.upS);
      }
      targetPos = f.pos.clone().addScaledVector(fwd, -back).addScaledVector(hu ? this.upS : up, height);
      targetLook = f.pos.clone().addScaledVector(fwd, this.hover ? 50 : 40).addScaledVector(hu ? this.upS : up, this.hover ? 0.5 : height * 0.25);
    }

    if (!this.initialized) {
      this.pos.copy(targetPos);
      this.look.copy(targetLook);
      this.initialized = true;
    } else {
      const k = 1 - Math.exp(-dt * (this.mode === 'top' ? 6 : this.hover ? 14 : 8));
      this.pos.lerp(targetPos, k);
      this.look.lerp(targetLook, 1 - Math.exp(-dt * 12));
    }
    cam.position.copy(this.pos);
    cam.up.copy(up);
    cam.lookAt(this.look);
    if (this.mode !== 'top' && !(this.hover && this.hoverUp)) {
      // Inclinar un poco la cámara con el alabeo
      cam.rotateZ(f.roll * this.tilt);
    }
    this.applyShake(dt);
  }

  private applyShake(dt: number) {
    if (this.shake <= 0) return;
    const s = this.shake;
    this.camera.position.x += (Math.random() - 0.5) * s;
    this.camera.position.y += (Math.random() - 0.5) * s;
    this.camera.position.z += (Math.random() - 0.5) * s;
    this.shake = Math.max(0, this.shake - dt * 4);
  }
}
