// Web Audio API cozy synthesizer: musical pentatonic escalation, procedural brown-noise rain, shutter click & musicbox BGM

const PENTATONIC_HZ = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0];

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private sfxEnabled = true;
  private bgmEnabled = false;
  private rainAudioEnabled = true;
  private isRainingNow = false;

  private bgmTimer: number | null = null;
  private bgmStep = 0;

  private rainGain: GainNode | null = null;
  private rainSource: AudioBufferSourceNode | null = null;

  private brewCombo = 0;
  private lastBrewTime = 0;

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
    this.syncRainAmbience();
  }

  public setRainAudioEnabled(enabled: boolean): void {
    this.rainAudioEnabled = enabled;
    this.syncRainAmbience();
  }

  public setWeatherRaining(raining: boolean): void {
    if (this.isRainingNow === raining) return;
    this.isRainingNow = raining;
    this.syncRainAmbience();
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume();
    }
    if (this.bgmEnabled && this.bgmTimer === null) {
      this.startBgmLoop();
    }
    this.syncRainAmbience();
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

  private syncRainAmbience(): void {
    const shouldPlay = this.isRainingNow && this.rainAudioEnabled && (this.sfxEnabled || this.bgmEnabled);
    if (!this.ctx) return;

    if (shouldPlay) {
      if (!this.rainSource) {
        // Generate 3-second soft brown-noise buffer filtered like gentle rain on wooden eaves
        const sampleRate = this.ctx.sampleRate;
        const length = sampleRate * 3;
        const buffer = this.ctx.createBuffer(1, length, sampleRate);
        const data = buffer.getChannelData(0);
        let lastOut = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          data[i] = (lastOut + 0.03 * white) / 1.03;
          lastOut = data[i];
          data[i] *= 2.4;
        }

        const source = this.ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;

        const lowpass = this.ctx.createBiquadFilter();
        lowpass.type = 'lowpass';
        lowpass.frequency.value = 950;

        const highpass = this.ctx.createBiquadFilter();
        highpass.type = 'highpass';
        highpass.frequency.value = 180;

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0.055, this.ctx.currentTime + 1.4);

        source.connect(lowpass);
        lowpass.connect(highpass);
        highpass.connect(gain);
        gain.connect(this.ctx.destination);
        source.start();

        this.rainSource = source;
        this.rainGain = gain;
      } else if (this.rainGain) {
        this.rainGain.gain.cancelScheduledValues(this.ctx.currentTime);
        this.rainGain.gain.linearRampToValueAtTime(0.055, this.ctx.currentTime + 0.8);
      }
    } else if (this.rainGain && this.ctx) {
      this.rainGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.rainGain.gain.linearRampToValueAtTime(0.0001, this.ctx.currentTime + 0.6);
    }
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
    gain.gain.linearRampToValueAtTime(volume, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playJump(): void {
    if (!this.sfxEnabled) return;
    this.playTone(240, 0.11, 'sine', 0.055, 0, 440);
  }

  public playFootstep(sprinting = false): void {
    if (!this.sfxEnabled) return;
    const base = sprinting ? 145 : 118;
    const jitter = (Math.random() - 0.5) * 24;
    this.playTone(base + jitter, 0.045, 'triangle', sprinting ? 0.028 : 0.02, 0, 72);
  }

  public playLand(): void {
    if (!this.sfxEnabled) return;
    this.playTone(135, 0.08, 'sine', 0.045, 0, 62);
  }

  public playReloadStart(): void {
    if (!this.sfxEnabled) return;
    this.playTone(320, 0.06, 'square', 0.035, 0, 180);
    this.playTone(210, 0.07, 'triangle', 0.04, 0.09, 140);
  }

  public playReloadDone(): void {
    if (!this.sfxEnabled) return;
    this.playTone(420, 0.05, 'triangle', 0.045, 0, 620);
    this.playTone(680, 0.08, 'sine', 0.05, 0.07, 880);
  }

  public playDryFire(): void {
    if (!this.sfxEnabled) return;
    this.playTone(540, 0.03, 'square', 0.03, 0, 260);
  }

  public playShotgunShot(): void {
    if (!this.sfxEnabled) return;
    this.playTone(150, 0.24, 'sawtooth', 0.12, 0, 38);
    this.playTone(260, 0.16, 'square', 0.08, 0.01, 55);
  }

  public playSmgShot(): void {
    if (!this.sfxEnabled) return;
    this.playTone(420, 0.06, 'sawtooth', 0.06, 0, 120);
  }

  public playCoin(): void {
    if (!this.sfxEnabled) return;
    this.playTone(659.25, 0.14, 'triangle', 0.075, 0);
    this.playTone(880.0, 0.22, 'sine', 0.07, 0.065);
  }

  public playBrew(): void {
    if (!this.sfxEnabled) return;
    const now = performance.now();
    if (now - this.lastBrewTime < 1100) {
      this.brewCombo = (this.brewCombo + 1) % 8;
    } else {
      this.brewCombo = 0;
    }
    this.lastBrewTime = now;
    const note = PENTATONIC_HZ[this.brewCombo % PENTATONIC_HZ.length];
    this.playTone(note * 0.75, 0.09, 'sine', 0.055, 0, note);
    this.playTone(note * 1.5, 0.16, 'triangle', 0.05, 0.045);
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

  public playSpecialGuest(): void {
    if (!this.sfxEnabled) return;
    const notes = [440.0, 523.25, 659.25, 880.0, 1046.5];
    notes.forEach((n, i) => {
      this.playTone(n, 0.36, 'sine', 0.065, i * 0.08);
    });
  }

  public playCozyRush(): void {
    if (!this.sfxEnabled) return;
    const notes = [392.0, 493.88, 587.33, 783.99, 987.77];
    notes.forEach((n, i) => {
      this.playTone(n, 0.4, 'sine', 0.065, i * 0.065);
    });
  }

  public playShutter(): void {
    if (!this.sfxEnabled) return;
    this.playTone(1100, 0.035, 'square', 0.04, 0, 320);
    this.playTone(680, 0.05, 'triangle', 0.045, 0.055, 420);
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

  public playSniperShot(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const len = Math.floor(ctx.sampleRate * 0.24);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.4);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1450, now);
    bp.frequency.exponentialRampToValueAtTime(280, now + 0.22);
    bp.Q.value = 0.7;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.24, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
    noise.connect(bp);
    bp.connect(ng);
    ng.connect(ctx.destination);
    noise.start(now);

    this.playTone(155, 0.22, 'sawtooth', 0.16, 0, 38);
    this.playTone(980, 0.045, 'square', 0.032, 0.28, 620);
    this.playTone(1240, 0.05, 'triangle', 0.035, 0.36, 780);
  }

  public playRifleShot(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.13);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.8);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.18, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    noise.connect(ng);
    ng.connect(ctx.destination);
    noise.start(now);
    this.playTone(210, 0.11, 'sawtooth', 0.12, 0, 58);
  }

  public playPistolShot(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.09);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.14, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    noise.connect(ng);
    ng.connect(ctx.destination);
    noise.start(now);
    this.playTone(340, 0.08, 'triangle', 0.1, 0, 95);
  }

  public playTargetHit(bullseye: boolean): void {
    if (!this.sfxEnabled) return;
    if (bullseye) {
      this.playTone(1046.5, 0.11, 'triangle', 0.1, 0);
      this.playTone(1318.5, 0.14, 'sine', 0.1, 0.055);
      this.playTone(1567.98, 0.24, 'sine', 0.095, 0.11);
    } else {
      this.playTone(784, 0.12, 'triangle', 0.085, 0);
      this.playTone(1046.5, 0.16, 'sine', 0.075, 0.05);
    }
  }

  public playKnifeSlash(): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.14);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      ch[i] = (Math.random() * 2 - 1) * Math.sin(t * Math.PI) * 0.8;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2400, now);
    bp.frequency.exponentialRampToValueAtTime(680, now + 0.13);
    bp.Q.value = 1.8;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.18, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    noise.connect(bp);
    bp.connect(ng);
    ng.connect(ctx.destination);
    noise.start(now);
    this.playTone(880, 0.09, 'triangle', 0.055, 0, 320);
  }

  public playKnifeHit(crit: boolean): void {
    if (!this.sfxEnabled) return;
    this.playTone(crit ? 1480 : 1080, 0.1, 'sawtooth', 0.08, 0, crit ? 520 : 380);
    this.playTone(crit ? 2100 : 1560, 0.14, 'sine', 0.075, 0.025, crit ? 1320 : 940);
  }

  public playKnifeInspect(): void {
    if (!this.sfxEnabled) return;
    this.playTone(1760, 0.06, 'triangle', 0.055, 0, 2340);
    this.playTone(2637, 0.12, 'sine', 0.05, 0.055, 1980);
    this.playTone(1320, 0.05, 'square', 0.025, 0.14, 980);
  }

  public playSkillDash(): void {
    if (!this.sfxEnabled) return;
    this.playTone(520, 0.16, 'sine', 0.09, 0, 1480);
    this.playTone(780, 0.18, 'triangle', 0.06, 0.03, 360);
  }

  public playSkillWhirlwind(): void {
    if (!this.sfxEnabled) return;
    this.playTone(620, 0.22, 'sawtooth', 0.075, 0, 1240);
    this.playTone(940, 0.24, 'triangle', 0.08, 0.08, 420);
    this.playTone(1320, 0.2, 'sine', 0.07, 0.16, 680);
  }

  public playSkillHeal(): void {
    if (!this.sfxEnabled) return;
    this.playTone(523.25, 0.22, 'sine', 0.08, 0);
    this.playTone(659.25, 0.24, 'sine', 0.085, 0.08);
    this.playTone(783.99, 0.28, 'triangle', 0.085, 0.16);
    this.playTone(1046.5, 0.35, 'sine', 0.075, 0.24);
  }

  public playSkillThunder(): void {
    if (!this.sfxEnabled) return;
    this.playTone(165, 0.38, 'sawtooth', 0.16, 0, 42);
    this.playTone(1240, 0.12, 'square', 0.07, 0.02, 240);
    this.playTone(110, 0.45, 'triangle', 0.14, 0.08, 34);
  }
}
