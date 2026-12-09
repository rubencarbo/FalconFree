import * as THREE from 'three';
import type { CityGen } from './world/city';
import type { Flight } from './jet';
import type { RadarItem } from './nav';

/** Lo que necesita un circuito de aros del resto del juego */
export interface CourseHooks {
  trick: (name: string, pts: number) => void;
  reward: (credits: number) => void;
  toast: (text: string, ms?: number) => void;
  big: (text: string) => void;
  sound: (kind: 'pop' | 'whoosh' | 'pickup' | 'win' | 'hit' | 'fail') => void;
  /** aros que cuentan para el marcador */
  rings: (n: number) => void;
  /** cartel de progreso (se borra cada frame) */
  banner: (text: string, kind: 'good' | 'warn' | 'info' | 'bad') => void;
}

export type CourseKind = 'espiral' | 'sacacorchos' | 'slalom' | 'escalera' | 'lanzadera' | 'danzantes';

interface CourseDef {
  name: string;
  /** El circuito atrapa al avión y lo lleva por raíl hasta el final */
  rail: boolean;
  color: number;
  css: string;
  label: string;
  /** s para completarlo (circuitos de cadena) */
  time: number;
  pts: number;
  credits: number;
  hint: string;
}

export const COURSES: Record<CourseKind, CourseDef> = {
  espiral: { name: 'Espiral Vórtice', rail: true, color: 0x7a6bff, css: '#9b8cff', label: '@', time: 0, pts: 400, credits: 25, hint: 'Entra recto por el centro del aro grande de arriba y el vórtice te atrapa' },
  sacacorchos: { name: 'Sacacorchos', rail: true, color: 0x22d4c0, css: '#3fe6d2', label: 'S', time: 0, pts: 350, credits: 20, hint: 'Entra recto por el centro del primer aro y déjate llevar dando vueltas' },
  slalom: { name: 'Slalom de aros', rail: false, color: 0xff9a2a, css: '#ffae4a', label: 'Z', time: 16, pts: 260, credits: 15, hint: 'Zigzag: pasa los aros en orden antes de que acabe el tiempo' },
  escalera: { name: 'Escalera al cielo', rail: false, color: 0x6ee06a, css: '#7ef07a', label: 'E', time: 14, pts: 280, credits: 18, hint: 'Sube por los aros, cada vez más pequeños, hasta el dorado' },
  lanzadera: { name: 'Lanzadera turbo', rail: false, color: 0xff4a4a, css: '#ff6a6a', label: 'T', time: 10, pts: 220, credits: 12, hint: 'Cada aro rojo te da un acelerón; el último, un supersalto' },
  danzantes: { name: 'Aros danzantes', rail: false, color: 0xff5ab4, css: '#ff7ac4', label: 'D', time: 22, pts: 320, credits: 20, hint: 'Los aros se mueven: atrápalos todos a tiempo' },
};

const KINDS = Object.keys(COURSES) as CourseKind[];

interface CRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshLambertMaterial;
  radius: number;
  /** posición base (aros que se mueven) */
  base: THREE.Vector3;
  /** distancia a lo largo del raíl donde está el aro */
  s: number;
  taken: boolean;
  anim: number;
  phase: number;
}

const _inv = new THREE.Matrix4();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _t = new THREE.Vector3();
const _p = new THREE.Vector3();
const _q = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _e = new THREE.Euler();

/** ¿El segmento prev→cur cruza el aro (dentro de su radio + margen)? */
function crosses(mesh: THREE.Object3D, radius: number, prev: THREE.Vector3, cur: THREE.Vector3, slack = 9, frontOnly = false) {
  _inv.copy(mesh.matrixWorld).invert();
  const a = _a.copy(prev).applyMatrix4(_inv);
  const b = _b.copy(cur).applyMatrix4(_inv);
  if ((a.z > 0 && b.z > 0) || (a.z < 0 && b.z < 0)) return false;
  // Solo de delante hacia atrás (en el sentido del circuito)
  if (frontOnly && !(a.z <= 0 && b.z >= 0)) return false;
  const t = a.z / (a.z - b.z || 1e-6);
  const x = a.x + (b.x - a.x) * t;
  const y = a.y + (b.y - a.y) * t;
  const r = radius + slack;
  return x * x + y * y < r * r;
}

/**
 * Circuitos de aros del vuelo libre: espiral y sacacorchos (te atrapan y te llevan por raíl
 * hasta el final, sin poder salirte), slalom, escalera, lanzadera de turbo y aros danzantes.
 */
export class RingCourse {
  kind = 'rings' as const;
  group = new THREE.Group();
  def: CourseDef;
  private rings: CRing[] = [];
  private curve: THREE.CatmullRomCurve3 | null = null;
  private len = 0;
  /** eje del raíl (para inclinar el avión hacia dentro) */
  private axisAt: ((s: number, out: THREE.Vector3) => THREE.Vector3) | null = null;
  private bank = 0.7;
  private next = 0;
  private timeLeft = 0;
  private running = false;
  private cooldown = 0;
  /** raíl: distancia recorrida y velocidad */
  private railS = -1;
  private railV = 0;
  private flight: Flight | null = null;
  private hinted = false;
  private vortex: THREE.Mesh | null = null;
  private start = new THREE.Vector3();

  constructor(
    private scene: THREE.Scene,
    gen: CityGen,
    center: THREE.Vector3,
    rand: () => number,
    private hooks: CourseHooks,
    kind?: CourseKind,
  ) {
    const k = kind ?? KINDS[Math.floor(rand() * KINDS.length)];
    this.courseKind = k;
    this.def = COURSES[k];
    const yaw = rand() * Math.PI * 2;
    const dir = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const side = new THREE.Vector3(dir.z, 0, -dir.x);
    const ground = Math.max(gen.maxHeightNear(center.x, center.z, 320), gen.heightAt(center.x, center.z));
    const base = Math.max(ground + 80, 170 + rand() * 90);
    const add = (p: THREE.Vector3, look: THREE.Vector3, radius: number, s = 0) => {
      const mat = new THREE.MeshLambertMaterial({ color: this.def.color, emissive: this.def.color, emissiveIntensity: 0.55 });
      const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, radius > 26 ? 3.4 : 2.6, 8, 28), mat);
      mesh.position.copy(p);
      mesh.lookAt(_q.copy(p).add(look));
      mesh.updateMatrixWorld();
      this.group.add(mesh);
      this.rings.push({ mesh, mat, radius, base: p.clone(), s, taken: false, anim: 0, phase: rand() * Math.PI * 2 });
    };

    if (k === 'espiral') {
      // Hélice vertical que baja girando: entrada por arriba
      const R = 95;
      const turns = 2.75;
      const drop = 380;
      const top = base + drop;
      const pts: THREE.Vector3[] = [];
      const N = 70;
      // Tramo de entrada recto (tangente a la hélice)
      const a0 = 0;
      const tan0 = new THREE.Vector3(-Math.sin(a0), 0, Math.cos(a0));
      const p0 = new THREE.Vector3(center.x + Math.cos(a0) * R, top, center.z + Math.sin(a0) * R);
      pts.push(p0.clone().addScaledVector(tan0, -90).setY(top + 12));
      for (let i = 0; i <= N; i++) {
        const u = i / N;
        const a = a0 + u * turns * Math.PI * 2;
        pts.push(new THREE.Vector3(center.x + Math.cos(a) * R, top - u * drop, center.z + Math.sin(a) * R));
      }
      const aE = a0 + turns * Math.PI * 2;
      const tanE = new THREE.Vector3(-Math.sin(aE), 0, Math.cos(aE));
      pts.push(pts[pts.length - 1].clone().addScaledVector(tanE, 120).setY(base - 8));
      this.setCurve(pts);
      this.axisAt = (s, out) => {
        this.curve!.getPointAt(Math.min(1, s / this.len), out);
        return out.set(center.x - out.x, 0, center.z - out.z).normalize();
      };
      this.bank = 0.75;
      // Columna del vórtice (translúcida) en el eje
      const vg = new THREE.CylinderGeometry(R * 0.55, R * 0.25, drop + 60, 24, 1, true);
      const vm = new THREE.MeshBasicMaterial({ color: this.def.color, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false });
      this.vortex = new THREE.Mesh(vg, vm);
      this.vortex.position.set(center.x, base + drop / 2, center.z);
      this.group.add(this.vortex);
      this.placeRailRings(add, 16, 36);
    } else if (k === 'sacacorchos') {
      // Hélice horizontal: el avión avanza girando alrededor del eje
      const R = 34;
      const turns = 3;
      const length = 900;
      const pts: THREE.Vector3[] = [];
      const N = 80;
      const start = center.clone().addScaledVector(dir, -length / 2).setY(base + 60);
      pts.push(start.clone().addScaledVector(dir, -120).add(new THREE.Vector3(0, R, 0)));
      for (let i = 0; i <= N; i++) {
        const u = i / N;
        const a = u * turns * Math.PI * 2;
        pts.push(start.clone().addScaledVector(dir, u * length).addScaledVector(side, Math.sin(a) * R).add(new THREE.Vector3(0, Math.cos(a) * R, 0)));
      }
      pts.push(start.clone().addScaledVector(dir, length + 140).add(new THREE.Vector3(0, R, 0)));
      this.setCurve(pts);
      // Eje: recta del centro; «hacia dentro» = del punto al eje
      this.axisAt = (s, out) => {
        this.curve!.getPointAt(Math.min(1, s / this.len), out);
        const along = _p.copy(out).sub(start).dot(dir);
        const c = _q.copy(start).addScaledVector(dir, along);
        return out.subVectors(c, out).normalize();
      };
      this.bank = 1;
      this.placeRailRings(add, 14, 32);
    } else if (k === 'slalom') {
      const n = 7;
      for (let i = 0; i < n; i++) {
        const p = center.clone().addScaledVector(dir, (i - (n - 1) / 2) * 170).addScaledVector(side, (i % 2 ? 1 : -1) * 70);
        p.y = base + 20;
        add(p, dir, 22);
      }
    } else if (k === 'escalera') {
      const n = 7;
      for (let i = 0; i < n; i++) {
        const p = center.clone().addScaledVector(dir, (i - (n - 1) / 2) * 150);
        p.y = base + i * 38;
        const look = dir.clone().multiplyScalar(150).add(new THREE.Vector3(0, 38, 0)).normalize();
        add(p, look, 28 - i * 2.6);
      }
      const last = this.rings[this.rings.length - 1];
      last.mat.color.set(0xffd040);
      last.mat.emissive.set(0xffb020);
    } else if (k === 'lanzadera') {
      const n = 6;
      for (let i = 0; i < n; i++) {
        const p = center.clone().addScaledVector(dir, (i - (n - 1) / 2) * 200);
        p.y = base + 30;
        add(p, dir, 26);
      }
    } else {
      // Danzantes: en círculo amplio, se mueven arriba/abajo y de lado
      const n = 6;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const p = new THREE.Vector3(center.x + Math.cos(a) * 260, base + 40, center.z + Math.sin(a) * 260);
        add(p, new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)), 24);
      }
    }
    this.start.copy(this.rings[0].mesh.position);
    // El primer aro, más grande a la vista: es la entrada
    this.rings[0].mesh.scale.setScalar(this.def.rail ? 1 : 1.15);
    scene.add(this.group);
  }

  courseKind: CourseKind;

  private setCurve(pts: THREE.Vector3[]) {
    this.curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    this.len = this.curve.getLength();
    // Guía translúcida del recorrido
    const tube = new THREE.TubeGeometry(this.curve, 240, 1.1, 5, false);
    const m = new THREE.Mesh(tube, new THREE.MeshBasicMaterial({ color: this.def.color, transparent: true, opacity: 0.35, depthWrite: false }));
    this.group.add(m);
  }

  /** Aros repartidos por el raíl; el primero (entrada) es grande */
  private placeRailRings(add: (p: THREE.Vector3, look: THREE.Vector3, r: number, s: number) => void, n: number, entryR: number) {
    const c = this.curve!;
    for (let i = 0; i < n; i++) {
      const s = this.len * (0.06 + (i / (n - 1)) * 0.88);
      const u = s / this.len;
      const p = c.getPointAt(u);
      const t = c.getTangentAt(u);
      add(p, t, i === 0 ? entryR : 20, s);
    }
    // Diana en la entrada: la zona del centro que engancha
    const r0 = this.rings[0];
    const disc = new THREE.Mesh(
      new THREE.RingGeometry(entryR * 0.5, entryR * 0.6, 40),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
    );
    const fill = new THREE.Mesh(
      new THREE.CircleGeometry(entryR * 0.5, 40),
      new THREE.MeshBasicMaterial({ color: this.def.color, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }),
    );
    r0.mesh.add(disc, fill);
    // Colores del arcoíris a lo largo del raíl (salvo el de entrada)
    this.rings.forEach((r, i) => {
      if (i === 0) return;
      const col = new THREE.Color().setHSL((i / n) * 0.85, 0.85, 0.58);
      r.mat.color.copy(col);
      r.mat.emissive.copy(col);
    });
  }

  /** En el raíl: el juego no debe tocar los mandos */
  get riding() {
    return this.railS >= 0;
  }

  update(dt: number, time: number, f: Flight, prev: THREE.Vector3, alive = true) {
    if (this.vortex) this.vortex.rotation.y += dt * 1.6;
    // Animaciones de los aros
    for (const [i, r] of this.rings.entries()) {
      if (r.taken) {
        if (r.anim < 1) {
          // En el raíl la cámara pasa por dentro: que se desvanezcan rápido y sin crecer tanto
          r.anim = Math.min(1, r.anim + dt * (this.def.rail ? 5 : 2.5));
          r.mesh.scale.setScalar(1 + r.anim * (this.def.rail ? 0.35 : 1.4));
          r.mat.opacity = 1 - r.anim;
          r.mat.transparent = true;
          if (r.anim >= 1) r.mesh.visible = false;
        }
        continue;
      }
      if (this.courseKind === 'danzantes') {
        const w = time * 1.1 + r.phase;
        r.mesh.position.copy(r.base).add(_p.set(Math.sin(w * 0.7) * 30, Math.sin(w) * 26, Math.cos(w * 0.8) * 30));
        r.mesh.updateMatrixWorld();
      }
      // El siguiente aro late y brilla; los demás, más apagados mientras corre el reto
      const isNext = (this.running || this.riding ? i === this.next : i === 0) && !this.def.rail;
      const pulse = isNext ? 1 + Math.sin(time * 7) * 0.08 : 1;
      if (!this.def.rail || i === 0) r.mesh.scale.setScalar((i === 0 && !this.running ? 1.15 : 1) * pulse);
      r.mat.emissiveIntensity = this.def.rail ? 0.42 : isNext ? 0.85 : this.running ? 0.2 : 0.5;
      if (this.courseKind !== 'danzantes' && !this.def.rail) r.mesh.rotation.z += dt * 0.5;
    }
    if (this.cooldown > 0) {
      this.cooldown -= dt;
      if (this.cooldown <= 0) this.reset();
      return;
    }
    if (!alive) {
      this.release(f, false);
      return;
    }
    const near = f.pos.distanceToSquared(this.start) < 650 * 650;
    if (near && !this.hinted && !this.running && !this.riding) {
      this.hinted = true;
      this.hooks.toast(`${this.def.name}: ${this.def.hint}`, 2600);
    }
    if (!near && !this.running && !this.riding) this.hinted = false;

    if (this.def.rail) this.updateRail(dt, f, prev);
    else this.updateChain(dt, f, prev);
  }

  private updateRail(dt: number, f: Flight, prev: THREE.Vector3) {
    const c = this.curve!;
    if (!this.riding) {
      const r0 = this.rings[0];
      // Solo atrapa si se entra con intención: por el centro del aro (el 60 % interior)
      // y alineado con el circuito; rozarlo o cruzarlo de lado no engancha
      if (!crosses(r0.mesh, r0.radius, prev, f.pos, 9)) return;
      c.getTangentAt(r0.s / this.len, _t);
      const aligned = f.forward(_p).dot(_t) > 0.8;
      if (!aligned || !crosses(r0.mesh, r0.radius * 0.6, prev, f.pos, 0, true)) {
        this.hooks.toast(`${this.def.name}: entra por el centro y en su sentido para engancharte`, 1600);
        return;
      }
      this.railS = r0.s;
      this.railV = Math.max(f.speed, 150);
      this.flight = f;
      f.frozen = true;
      this.next = 0;
      this.collect(0);
      this.hooks.sound('whoosh');
      this.hooks.big(`¡${this.def.name.toUpperCase()}!`);
    }
    // Avanza por el raíl, acelerando poco a poco (no se puede salir por un lado)
    this.railV = Math.min(this.railV + dt * 22, 330);
    f.speed = this.railV;
    this.railS += this.railV * dt;
    // Aros que va atravesando
    for (let i = this.next; i < this.rings.length && this.rings[i].s <= this.railS; i++) {
      this.collect(i);
      this.next = i + 1;
    }
    if (this.railS >= this.len - 1) {
      this.finish();
      this.release(f, true);
      return;
    }
    const u = this.railS / this.len;
    c.getPointAt(u, f.pos);
    c.getTangentAt(u, _t);
    // Orientación: morro por la tangente, techo hacia el eje (inclinado)
    const inward = this.axisAt!(this.railS, _q);
    const up = _p.set(0, 1, 0).multiplyScalar(1 - this.bank).addScaledVector(inward, this.bank);
    up.addScaledVector(_t, -up.dot(_t)).normalize();
    const back = _a.copy(_t).negate();
    const right = _b.crossVectors(up, back).normalize();
    _m.makeBasis(right, up, back);
    _e.setFromRotationMatrix(_m, 'YXZ');
    f.pitch = _e.x;
    f.yaw = _e.y;
    f.roll = _e.z;
    this.hooks.banner(`${this.def.name} · ${this.next}/${this.rings.length}`, 'info');
  }

  private updateChain(dt: number, f: Flight, prev: THREE.Vector3) {
    if (this.running) {
      this.timeLeft -= dt;
      if (this.timeLeft <= 0) {
        this.hooks.sound('fail');
        this.hooks.toast(`${this.def.name}: ¡se acabó el tiempo! (${this.next}/${this.rings.length})`, 1800);
        this.running = false;
        this.cooldown = 6;
        for (const r of this.rings) if (!r.taken) r.mat.emissiveIntensity = 0.1;
        return;
      }
      this.hooks.banner(`${this.def.name} · ${this.next}/${this.rings.length} · ${Math.ceil(this.timeLeft)} s`, this.timeLeft < 4 ? 'warn' : 'info');
    }
    const r = this.rings[this.next];
    if (!r || !crosses(r.mesh, r.radius * r.mesh.scale.x, prev, f.pos)) return;
    if (!this.running) {
      this.running = true;
      this.timeLeft = this.def.time;
      this.hooks.toast(`¡${this.def.name}! ${this.rings.length} aros en ${this.def.time} s`, 1400);
    }
    this.collect(this.next);
    // Lanzadera: cada aro empuja; el último, supersalto
    if (this.courseKind === 'lanzadera') {
      const last = this.next === this.rings.length - 1;
      f.burst = Math.max(f.burst, last ? 3.2 : 1.4);
      if (last) f.pitch = Math.max(f.pitch, 0.6);
      this.hooks.sound('whoosh');
    }
    this.next++;
    this.timeLeft += 0.6;
    if (this.next >= this.rings.length) {
      this.running = false;
      this.finish();
    }
  }

  private collect(i: number) {
    const r = this.rings[i];
    if (r.taken) return;
    r.taken = true;
    r.anim = 0;
    this.hooks.sound('pickup');
    this.hooks.rings(i === this.rings.length - 1 && this.courseKind === 'escalera' ? 5 : 1);
  }

  private finish() {
    this.hooks.sound('win');
    this.hooks.trick(this.def.name, this.def.pts);
    this.hooks.reward(this.def.credits);
    this.hooks.big(`${this.def.name} · ¡COMPLETADO! +${this.def.credits} créditos`);
    this.cooldown = 25;
  }

  /** Suelta el avión al final del raíl con un acelerón de salida */
  private release(f: Flight, boost: boolean) {
    if (!this.riding) return;
    this.railS = -1;
    if (this.flight) this.flight.frozen = false;
    this.flight = null;
    if (boost) {
      f.burst = Math.max(f.burst, 1.8);
      f.roll = 0;
    } else this.cooldown = 4;
  }

  /** Teletransporte, reaparición…: soltar el avión sin premio */
  cancel() {
    if (this.flight) this.release(this.flight, false);
  }

  private reset() {
    this.next = 0;
    this.running = false;
    this.cooldown = 0;
    for (const r of this.rings) {
      r.taken = false;
      r.anim = 0;
      r.mesh.visible = true;
      r.mat.transparent = false;
      r.mat.opacity = 1;
      r.mesh.scale.setScalar(1);
    }
  }

  radar(items: RadarItem[], me: THREE.Vector3) {
    if (this.cooldown > 0 && !this.running) return;
    const target = this.running || this.riding ? this.rings[this.next]?.mesh.position : this.start;
    if (target && target.distanceTo(me) < 2600) items.push({ pos: target, kind: 'power', color: this.def.css, label: this.def.label });
  }

  dispose() {
    if (this.flight) this.flight.frozen = false;
    this.flight = null;
    this.railS = -1;
    this.scene.remove(this.group);
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    });
  }
}
