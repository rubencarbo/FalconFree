/**
 * Tutorial interactivo de unos 30 segundos (vuelo libre): girar con el joystick, disparar,
 * turbo y atravesar un aro. Cada paso se completa haciéndolo; el botón implicado late.
 */
export interface TutorialInput {
  x: number;
  y: number;
  fire?: boolean;
  boost?: boolean;
}

interface Step {
  icon: string;
  touch: string;
  keys: string;
  focus?: string;
  /** segundos de acción necesarios (o 0 si se completa por evento) */
  need: number;
  test?: (i: TutorialInput) => boolean;
  /** si no se consigue en este tiempo, se da por hecho */
  giveUp?: number;
}

const STEPS: Step[] = [
  { icon: '🕹️', touch: 'Mueve el joystick para girar, subir y bajar', keys: 'Gira, sube y baja con W/A/S/D o las flechas', focus: 'joy-base', need: 1.2, test: (i) => Math.abs(i.x) + Math.abs(i.y) > 0.4 },
  { icon: '🔫', touch: 'Mantén pulsado Disparo', keys: 'Dispara con F o el clic izquierdo', focus: 'btn-fire', need: 0.5, test: (i) => !!i.fire },
  { icon: '🚀', touch: 'Mantén pulsado Turbo', keys: 'Mantén Espacio: turbo', focus: 'btn-boost', need: 1, test: (i) => !!i.boost },
  { icon: '⭕', touch: 'Atraviesa un aro: sigue el rombo amarillo', keys: 'Atraviesa un aro: sigue el rombo amarillo', need: 0, giveUp: 25 },
];

export class Tutorial {
  done = false;
  private i = 0;
  private t = 0;
  private stepT = 0;
  private el = document.createElement('div');

  constructor(
    parent: HTMLElement,
    private touch: boolean,
    private onFinish: (completed: boolean) => void,
  ) {
    this.el.id = 'tutorial';
    this.el.innerHTML = '<span class="tu-ico"></span><b class="tu-text"></b><small class="tu-step"></small><button type="button" class="tu-skip">Saltar</button><i class="tu-bar"><i></i></i>';
    (this.el.querySelector('.tu-skip') as HTMLElement).addEventListener('click', () => this.finish(false));
    parent.append(this.el);
    // Mientras dura, los avisos de arriba (que caerían encima del cartel) se callan
    parent.classList.add('tutorial-on');
    this.render();
  }

  get element() {
    return this.el;
  }

  update(dt: number, input: TutorialInput) {
    if (this.done) return;
    const s = STEPS[this.i];
    this.stepT += dt;
    // El cartel se va solo a los 3 s (el botón implicado sigue latiendo); vuelve en el paso siguiente
    this.el.classList.toggle('tu-hide', this.stepT > 3);
    if (s.test && s.test(input)) this.t += dt;
    const bar = this.el.querySelector('.tu-bar > i') as HTMLElement;
    bar.style.width = `${s.need ? Math.min(100, (this.t / s.need) * 100) : 0}%`;
    if ((s.need && this.t >= s.need) || (s.giveUp && this.stepT >= s.giveUp)) this.next();
  }

  /** Se ha atravesado un aro */
  ring() {
    if (!this.done && STEPS[this.i].icon === '⭕') this.next();
  }

  private next() {
    this.i++;
    this.t = 0;
    this.stepT = 0;
    if (this.i >= STEPS.length) this.finish(true);
    else this.render();
  }

  private render() {
    const s = STEPS[this.i];
    (this.el.querySelector('.tu-ico') as HTMLElement).textContent = s.icon;
    (this.el.querySelector('.tu-text') as HTMLElement).textContent = this.touch ? s.touch : s.keys;
    (this.el.querySelector('.tu-step') as HTMLElement).textContent = `Tutorial · paso ${this.i + 1} de ${STEPS.length}`;
    this.el.classList.remove('pop');
    void this.el.offsetWidth;
    this.el.classList.add('pop');
    document.querySelectorAll('.tut-focus').forEach((e) => e.classList.remove('tut-focus'));
    if (s.focus) document.getElementById(s.focus)?.classList.add('tut-focus');
  }

  /** Quitar sin completarlo (al salir del modo) */
  dispose() {
    this.done = true;
    this.el.parentElement?.classList.remove('tutorial-on');
    document.querySelectorAll('.tut-focus').forEach((e) => e.classList.remove('tut-focus'));
    this.el.remove();
  }

  finish(completed: boolean) {
    if (this.done) return;
    this.done = true;
    this.el.parentElement?.classList.remove('tutorial-on');
    document.querySelectorAll('.tut-focus').forEach((e) => e.classList.remove('tut-focus'));
    this.el.remove();
    this.onFinish(completed);
  }
}
