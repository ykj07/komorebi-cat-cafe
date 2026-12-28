export interface JoystickVector {
  /** Normalized horizontal axis: -1 (left) to +1 (right) */
  x: number;
  /** Normalized forward axis: -1 (backward/down) to +1 (forward/up) */
  y: number;
  /** Length in [0, 1] after deadzone */
  magnitude: number;
  /** Whether the user is actively dragging the thumbstick */
  active: boolean;
}

/**
 * Tactile analog virtual joystick using Pointer Events + setPointerCapture.
 * Works seamlessly with both mouse drag and touch screens without leaking
 * pointer events to the 3D OrbitControls / FPV look canvas underneath.
 */
export class VirtualJoystick {
  private baseEl: HTMLElement;
  private knobEl: HTMLElement;
  private dirArrows: Record<'up' | 'down' | 'left' | 'right', HTMLElement | null>;
  private activePointerId: number | null = null;
  private maxRadius = 40;
  private deadzone = 0.12;
  private vec: JoystickVector = { x: 0, y: 0, magnitude: 0, active: false };

  constructor(baseEl: HTMLElement, knobEl: HTMLElement) {
    this.baseEl = baseEl;
    this.knobEl = knobEl;
    this.dirArrows = {
      up: baseEl.querySelector('.joy-dir-up'),
      down: baseEl.querySelector('.joy-dir-down'),
      left: baseEl.querySelector('.joy-dir-left'),
      right: baseEl.querySelector('.joy-dir-right'),
    };
    this.bindEvents();
  }

  public getVector(): JoystickVector {
    return this.vec;
  }

  public reset(): void {
    this.activePointerId = null;
    this.vec = { x: 0, y: 0, magnitude: 0, active: false };
    this.baseEl.classList.remove('is-active');
    this.knobEl.style.transform = 'translate3d(0px, 0px, 0px)';
    this.updateDirHighlights(0, 0);
  }

  private bindEvents(): void {
    this.baseEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (this.activePointerId !== null) return;
      this.activePointerId = e.pointerId;
      try {
        this.baseEl.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic pointer events in automated browsers may not support capture
      }
      this.baseEl.classList.add('is-active');
      this.updateFromClientPoint(e.clientX, e.clientY);
    });

    this.baseEl.addEventListener('pointermove', (e) => {
      if (this.activePointerId !== e.pointerId) return;
      e.preventDefault();
      e.stopPropagation();
      this.updateFromClientPoint(e.clientX, e.clientY);
    });

    const handleEnd = (e: PointerEvent) => {
      if (this.activePointerId !== e.pointerId) return;
      e.preventDefault();
      e.stopPropagation();
      try {
        if (this.baseEl.hasPointerCapture(e.pointerId)) {
          this.baseEl.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore if not captured
      }
      this.reset();
    };

    this.baseEl.addEventListener('pointerup', handleEnd);
    this.baseEl.addEventListener('pointercancel', handleEnd);
    window.addEventListener('blur', () => this.reset());
  }

  private updateFromClientPoint(clientX: number, clientY: number): void {
    const rect = this.baseEl.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    this.maxRadius = Math.max(28, rect.width * 0.34);

    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);

    if (dist > this.maxRadius) {
      const clamp = this.maxRadius / dist;
      dx *= clamp;
      dy *= clamp;
    }

    this.knobEl.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0px)`;

    const rawMag = Math.min(1, dist / this.maxRadius);
    if (rawMag < this.deadzone) {
      this.vec = { x: 0, y: 0, magnitude: 0, active: true };
      this.updateDirHighlights(0, 0);
      return;
    }

    const scaledMag = (rawMag - this.deadzone) / (1 - this.deadzone);
    const nx = (dx / Math.max(0.001, dist)) * scaledMag;
    const ny = (-dy / Math.max(0.001, dist)) * scaledMag; // Up on screen = +forward

    this.vec = {
      x: nx,
      y: ny,
      magnitude: Math.min(1, scaledMag),
      active: true,
    };
    this.updateDirHighlights(nx, ny);
  }

  private updateDirHighlights(nx: number, ny: number): void {
    this.dirArrows.up?.classList.toggle('is-lit', ny > 0.32);
    this.dirArrows.down?.classList.toggle('is-lit', ny < -0.32);
    this.dirArrows.right?.classList.toggle('is-lit', nx > 0.32);
    this.dirArrows.left?.classList.toggle('is-lit', nx < -0.32);
  }
}
