// Web Audio API cozy sound synthesizer (zero external audio dependencies)

const PENTATONIC_HZ = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99];

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private sfxEnabled = true;
  private bgmEnabled = false;
  private bgmTimer: number | null = null;
  private bgmStep = 0;

  public setSfxEnabled(enabled: boolean): void {
    this.sfxEnabled = enabled;
  }

  public setBgmEnabled(enabled: boolean): void {
    this.bgmEnabled = enabled;
    if (enabled) {
      this.ensureContext();
      this.startBgmLoop();
    } else {
      this.stopBgmLoop();
    }
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume();
    }
    if (this.bgmEnabled && this.bgmTimer === null) {
      this.startBgmLoop();
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.08,
    delay = 0,
    endFreq?: number,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playCoin(): void {
    if (!this.sfxEnabled) return;
    this.playTone(659.25, 0.14, 'triangle', 0.075, 0);
    this.playTone(880.0, 0.22, 'sine', 0.07, 0.065);
  }

  public playBrew(): void {
    if (!this.sfxEnabled) return;
    this.playTone(340, 0.09, 'sine', 0.065, 0, 440);
    this.playTone(523.25, 0.14, 'triangle', 0.055, 0.05);
  }

  public playWater(): void {
    if (!this.sfxEnabled) return;
    this.playTone(420, 0.1, 'sine', 0.05, 0, 620);
    this.playTone(540, 0.11, 'sine', 0.045, 0.055, 760);
    this.playTone(680, 0.12, 'sine', 0.04, 0.11, 900);
  }

  public playHarvest(): void {
    if (!this.sfxEnabled) return;
    this.playTone(392.0, 0.12, 'triangle', 0.075, 0);
    this.playTone(523.25, 0.14, 'triangle', 0.075, 0.055);
    this.playTone(659.25, 0.22, 'sine', 0.065, 0.11);
  }

  public playPurr(): void {
    if (!this.sfxEnabled) return;
    // Soft warm chord + gentle feline chime
    this.playTone(329.63, 0.28, 'sine', 0.055, 0);
    this.playTone(392.0, 0.3, 'triangle', 0.05, 0.04);
    this.playTone(523.25, 0.32, 'sine', 0.06, 0.09, 587.33);
  }

  public playSparkle(): void {
    if (!this.sfxEnabled) return;
    this.playTone(783.99, 0.16, 'sine', 0.055, 0);
    this.playTone(1046.5, 0.24, 'sine', 0.055, 0.06);
  }

  public playUpgrade(): void {
    if (!this.sfxEnabled) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.playTone(n, 0.32, 'triangle', 0.075, i * 0.075);
    });
  }

  public playCozyRush(): void {
    if (!this.sfxEnabled) return;
    const notes = [392.0, 493.88, 587.33, 783.99, 987.77];
    notes.forEach((n, i) => {
      this.playTone(n, 0.4, 'sine', 0.065, i * 0.065);
    });
  }

  private startBgmLoop(): void {
    if (this.bgmTimer !== null) return;
    const melody = [0, 2, 4, 5, 4, 2, 3, 1, 2, 5, 7, 5, 4, 3, 2, 0];
    const tick = () => {
      if (!this.bgmEnabled) {
        this.stopBgmLoop();
        return;
      }
      const idx = melody[this.bgmStep % melody.length];
      const freq = PENTATONIC_HZ[idx];
      this.playTone(freq, 1.35, 'sine', 0.022, 0);
      if (this.bgmStep % 4 === 0) {
        this.playTone(freq * 0.5, 1.8, 'triangle', 0.015, 0.08);
      }
      this.bgmStep += 1;
      this.bgmTimer = window.setTimeout(tick, 1350 + (this.bgmStep % 3) * 280);
    };
    this.bgmTimer = window.setTimeout(tick, 400);
  }

  private stopBgmLoop(): void {
    if (this.bgmTimer !== null) {
      window.clearTimeout(this.bgmTimer);
      this.bgmTimer = null;
    }
  }
}
