/**
 * Pure Web Audio API procedural sound & coastal sunset ambience engine.
 * Zero external audio assets required; gracefully unlocks on first user gesture.
 */

type AudioContextCtor = typeof AudioContext;

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private muted = false;
  private ambienceActive = false;
  private ambienceTimer: number | null = null;
  private chordStep = 0;

  constructor() {
    // Auto-unlock Web Audio on the first user gesture anywhere in the window.
    const handleGesture = (): void => {
      this.unlock();
    };
    window.addEventListener('pointerdown', handleGesture, { passive: true });
    window.addEventListener('keydown', handleGesture, { passive: true });
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.72, now, 0.03);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {
        // Ignore resume errors when called outside a user gesture
      });
    }

    if (this.ambienceActive && this.ambienceTimer === null) {
      this.scheduleAmbienceLoop();
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;

    const AudioCtx: AudioContextCtor | undefined =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext;

    if (!AudioCtx) return null;

    try {
      const ctx = new AudioCtx();
      const masterGain = ctx.createGain();
      masterGain.gain.value = this.muted ? 0 : 0.72;
      masterGain.connect(ctx.destination);

      const sfxGain = ctx.createGain();
      sfxGain.gain.value = 0.85;
      sfxGain.connect(masterGain);

      const ambienceGain = ctx.createGain();
      ambienceGain.gain.value = 0.14;
      ambienceGain.connect(masterGain);

      this.ctx = ctx;
      this.masterGain = masterGain;
      this.sfxGain = sfxGain;
      this.ambienceGain = ambienceGain;
      this.noiseBuffer = this.createNoiseBuffer(ctx);
      return ctx;
    } catch {
      return null;
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 1.0);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private getReadyContext(): { ctx: AudioContext; sfx: GainNode } | null {
    if (this.muted) return null;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return null;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return { ctx, sfx: this.sfxGain };
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0,
    destination?: AudioNode
  ): void {
    const ready = this.getReadyContext();
    if (!ready) return;
    const { ctx, sfx } = ready;
    const start = ctx.currentTime + delay;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, start);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), start + duration);
    }

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(volume, start + Math.min(0.012, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(gain);
    gain.connect(destination ?? sfx);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  private playNoise(
    duration: number,
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    q: number,
    volume: number,
    delay = 0
  ): void {
    const ready = this.getReadyContext();
    if (!ready || !this.noiseBuffer) return;
    const { ctx, sfx } = ready;
    const start = ctx.currentTime + delay;

    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freqStart, start);
    if (freqEnd !== freqStart) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), start + duration);
    }
    filter.Q.value = q;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(sfx);
    source.start(start);
    source.stop(start + duration + 0.02);
  }

  public playClick(): void {
    this.playTone(920, 560, 0.045, 'triangle', 0.14);
    this.playTone(1480, 1200, 0.025, 'sine', 0.06);
  }

  public playPlace(): void {
    // Grounded construction thump + sunlit marimba triad
    this.playTone(150, 72, 0.12, 'sine', 0.28);
    this.playTone(523.25, 523.25, 0.14, 'triangle', 0.14, 0.01);
    this.playTone(659.25, 659.25, 0.16, 'triangle', 0.14, 0.055);
    this.playTone(783.99, 783.99, 0.22, 'sine', 0.16, 0.1);
  }

  public playDemolish(): void {
    // Low crumble thud + filtered debris burst
    this.playTone(185, 48, 0.24, 'sawtooth', 0.16);
    this.playTone(110, 42, 0.28, 'triangle', 0.2, 0.03);
    this.playNoise(0.24, 'bandpass', 950, 240, 1.4, 0.22, 0);
  }

  public playCash(): void {
    // Crisp dual coin/register chime
    this.playTone(987.77, 987.77, 0.14, 'sine', 0.18, 0);
    this.playTone(1318.51, 1318.51, 0.28, 'sine', 0.2, 0.075);
    this.playTone(2637.02, 2637.02, 0.18, 'triangle', 0.08, 0.08);
  }

  public playTicketWin(): void {
    // Joyful carnival prize arpeggio
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((freq, i) => {
      this.playTone(freq, freq * 1.005, 0.26, 'triangle', 0.15, i * 0.065);
      this.playTone(freq * 2, freq * 2, 0.15, 'sine', 0.05, i * 0.065 + 0.01);
    });
  }

  public playEat(): void {
    // Playful 3-bite crunch + happy pop
    this.playNoise(0.055, 'bandpass', 1700, 900, 2.2, 0.18, 0);
    this.playNoise(0.055, 'bandpass', 1900, 1050, 2.2, 0.16, 0.095);
    this.playNoise(0.06, 'bandpass', 1500, 850, 2.0, 0.14, 0.19);
    this.playTone(380, 620, 0.11, 'sine', 0.12, 0.25);
  }

  public playPop(): void {
    // Punchy carnival balloon pop
    this.playNoise(0.07, 'highpass', 1200, 3200, 0.8, 0.32, 0);
    this.playTone(460, 85, 0.075, 'sine', 0.26, 0);
  }

  public playRingClink(): void {
    // Glass bottle & neon ring clink
    this.playTone(2180, 2140, 0.2, 'sine', 0.15, 0);
    this.playTone(3410, 3360, 0.14, 'sine', 0.1, 0.008);
    this.playTone(1490, 1460, 0.16, 'triangle', 0.08, 0.015);
  }

  public playTargetHit(): void {
    // Arcade shooting gallery metallic ping + flip clack
    this.playTone(1180, 1420, 0.12, 'triangle', 0.18, 0);
    this.playTone(620, 280, 0.08, 'square', 0.09, 0.015);
    this.playNoise(0.045, 'bandpass', 2400, 1100, 2.5, 0.14, 0);
  }

  public playRideStart(): void {
    // Station dispatch chime + rising pneumatic whoosh
    this.playTone(587.33, 587.33, 0.16, 'triangle', 0.15, 0);
    this.playTone(739.99, 739.99, 0.16, 'triangle', 0.15, 0.11);
    this.playTone(880.0, 880.0, 0.28, 'sine', 0.17, 0.22);
    this.playNoise(0.42, 'bandpass', 320, 1600, 1.5, 0.14, 0.14);
  }

  public playModeSwitch(): void {
    // Sleek coastal synth whoosh + warm interval
    this.playNoise(0.22, 'bandpass', 450, 1900, 1.8, 0.12, 0);
    this.playTone(329.63, 493.88, 0.2, 'sine', 0.14, 0);
    this.playTone(493.88, 659.25, 0.24, 'triangle', 0.11, 0.06);
  }

  public startAmbience(): void {
    this.ambienceActive = true;
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (this.ambienceTimer === null) {
      this.scheduleAmbienceLoop();
    }
  }

  public stopAmbience(): void {
    this.ambienceActive = false;
    if (this.ambienceTimer !== null) {
      window.clearInterval(this.ambienceTimer);
      this.ambienceTimer = null;
    }
  }

  private scheduleAmbienceLoop(): void {
    // Warm coastal sunset progression: Fmaj7 -> G6 -> Em7 -> Am9
    const chords: number[][] = [
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [196.0, 246.94, 293.66, 329.63], // G6
      [164.81, 196.0, 246.94, 293.66], // Em7
      [220.0, 261.63, 329.63, 493.88], // Am9
    ];

    const marimbaNotes: number[][] = [
      [523.25, 659.25, 440.0, 523.25],
      [587.33, 659.25, 493.88, 587.33],
      [493.88, 587.33, 392.0, 493.88],
      [659.25, 523.25, 493.88, 440.0],
    ];

    const triggerBar = (): void => {
      if (!this.ambienceActive || this.muted || !this.ctx || !this.ambienceGain) return;
      if (this.ctx.state !== 'running') return;

      const ctx = this.ctx;
      const dest = this.ambienceGain;
      const now = ctx.currentTime;
      const idx = this.chordStep % chords.length;
      const chord = chords[idx];
      const pattern = marimbaNotes[idx];
      this.chordStep++;

      // Soft warm Rhodes/pad chord swell
      for (const freq of chord) {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(920, now);

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.11, now + 0.65);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 3.1);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(dest);
        osc.start(now);
        osc.stop(now + 3.15);
      }

      // Gentle coastal marimba pluck arpeggio across the 3.2s bar
      pattern.forEach((freq, beat) => {
        const t = now + beat * 0.78 + 0.12;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.14, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.48);

        osc.connect(gain);
        gain.connect(dest);
        osc.start(t);
        osc.stop(t + 0.52);
      });
    };

    triggerBar();
    this.ambienceTimer = window.setInterval(triggerBar, 3200);
  }
}
