/**
 * Procedural WebAudio Synthesis Engine for Nebula Gel (星云捏捏).
 * Zero external audio files. Designed with soft-gel material physics,
 * studio spatial reverb (procedural impulse response), and combo-scaled pitch progression.
 *
 * Audio Parameters (documented for truthful reporting):
 * - Master bus: DynamicsCompressor + 0.34s algorithmic stereo room ConvolverNode (18% wet)
 * - Touch grab (soft squish): Bandpass noise (580Hz->960Hz, Q=3.8, gain 0.10, 65ms) + sine body (190Hz->280Hz, gain 0.14)
 * - Stretch pop (gel pull): Pitch-climbing glass-bubble sine+triangle (base 320Hz * 2^(min(combo,20)/12)),
 *   fast 6ms attack, 140ms exponential decay, paired with crisp high harmonic transient (1480Hz->2350Hz, 32ms)
 * - Snap rebound: Elastic pitch bend (420Hz->210Hz->310Hz, 160ms, gain 0.15)
 * - Rare / Legendary / Hidden: Additive metallic shimmer bell triad (660/990/1320/1980Hz, 0.55s-0.95s decay)
 * - Chain burst: Staggered ascending crystalline chime (880Hz + step*140Hz, 120ms)
 * - Combo break: Gentle muted downward sigh (310Hz->165Hz, lowpass 600Hz, gain 0.11, 130ms)
 * - Last 5s heartbeat: Soft organic double sine pulse (64Hz & 52Hz, 85ms decay, gain 0.22)
 */

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private supported = true;
  private unlocked = false;

  constructor(initialMuted = false) {
    this.muted = initialMuted;
    const AudioCtx =
      typeof window !== 'undefined'
        ? (window.AudioContext ||
            (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)
        : null;
    this.supported = Boolean(AudioCtx);
  }

  public isSupported(): boolean {
    return this.supported;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(mute ? 0.0001 : 0.85, now, 0.015);
    }
  }

  public unlock(): void {
    if (!this.supported) return;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new AudioCtx();
        this.buildBus(this.ctx);
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      this.unlocked = true;
    } catch {
      this.supported = false;
    }
  }

  public suspend(): void {
    if (this.ctx && this.ctx.state === 'running') {
      void this.ctx.suspend();
    }
  }

  public resume(): void {
    if (this.ctx && this.unlocked && !this.muted && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private buildBus(ctx: AudioContext): void {
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 18;
    comp.ratio.value = 4;
    comp.attack.value = 0.004;
    comp.release.value = 0.14;

    const master = ctx.createGain();
    master.gain.value = this.muted ? 0.0001 : 0.85;

    const dry = ctx.createGain();
    dry.gain.value = 0.86;

    const wet = ctx.createGain();
    wet.gain.value = 0.18;

    const convolver = ctx.createConvolver();
    convolver.buffer = this.createRoomImpulse(ctx, 0.34, 2.8);

    dry.connect(comp);
    wet.connect(convolver);
    convolver.connect(comp);
    comp.connect(master);
    master.connect(ctx.destination);

    this.masterGain = master;
    this.dryGain = dry;
    this.wetGain = wet;
    this.noiseBuffer = this.createNoiseBuffer(ctx, 0.5);
  }

  private createRoomImpulse(ctx: AudioContext, durationSec: number, decay: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const env = Math.pow(1 - t, decay);
        data[i] = (Math.random() * 2 - 1) * env * 0.45;
      }
    }
    return buffer;
  }

  private createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // Soft pink-weighted noise for organic gel texture
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.12) * 0.6;
    }
    return buffer;
  }

  private ready(): boolean {
    if (!this.supported || this.muted || !this.ctx || !this.dryGain || !this.wetGain) {
      return false;
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return true;
  }

  private route(node: AudioNode, sendWet = true): void {
    if (!this.dryGain || !this.wetGain) return;
    node.connect(this.dryGain);
    if (sendWet) node.connect(this.wetGain);
  }

  /** Instant soft gel touch feedback (frame 0 on pointerdown) */
  public playGrab(): void {
    if (!this.ready() || !this.ctx) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(295, now + 0.055);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
    osc.connect(g);
    this.route(g, true);
    osc.start(now);
    osc.stop(now + 0.095);

    this.playGelSquishNoise(now, 580, 980, 0.08, 0.065);
  }

  /** Pure tap dimple (no score): soft muted gel nudge */
  public playSoftDimple(): void {
    if (!this.ready() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(155, now + 0.06);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.09, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
    osc.connect(g);
    this.route(g, false);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  private playGelSquishNoise(
    startTime: number,
    fStart: number,
    fEnd: number,
    gainPeak: number,
    dur: number
  ): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 3.6;
    bp.frequency.setValueAtTime(fStart, startTime);
    bp.frequency.exponentialRampToValueAtTime(fEnd, startTime + dur);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(gainPeak, startTime + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

    src.connect(bp);
    bp.connect(g);
    this.route(g, true);
    src.start(startTime, Math.random() * 0.25, dur + 0.02);
  }

  /** Main continuous stretch trigger sound — climbs cleanly with combo */
  public playStretchPulse(combo: number, fever: boolean, crit: boolean): void {
    if (!this.ready() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const step = Math.min(combo, 22);
    // Pentatonic-flavored semitone climb so every combo step sounds musical & rewarding
    const pentatonicOffsets = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26];
    const semi = pentatonicOffsets[step % pentatonicOffsets.length] + Math.floor(step / 12) * 12;
    const clampedSemi = Math.min(semi, 24);
    const rootFreq = 310 * Math.pow(2, clampedSemi / 12);

    // 1. Elastic bubble gel body
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = fever ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(rootFreq * 0.82, now);
    osc.frequency.exponentialRampToValueAtTime(rootFreq * 1.16, now + 0.065);
    osc.frequency.exponentialRampToValueAtTime(rootFreq, now + 0.13);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(fever ? 0.19 : 0.16, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);

    osc.connect(g);
    this.route(g, true);
    osc.start(now);
    osc.stop(now + 0.16);

    // 2. Crisp micro-bubble high pop transient (bright, airy, never muffled)
    const crisp = this.ctx.createOscillator();
    const cg = this.ctx.createGain();
    crisp.type = 'sine';
    const hiFreq = Math.min(3400, rootFreq * 3.8);
    crisp.frequency.setValueAtTime(hiFreq * 0.72, now);
    crisp.frequency.exponentialRampToValueAtTime(hiFreq * 1.35, now + 0.028);

    cg.gain.setValueAtTime(0.0001, now);
    cg.gain.linearRampToValueAtTime(crit ? 0.16 : 0.1, now + 0.003);
    cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);

    crisp.connect(cg);
    this.route(cg, true);
    crisp.start(now);
    crisp.stop(now + 0.05);

    // 3. Organic wet gel stretch noise
    this.playGelSquishNoise(
      now,
      720 + step * 35,
      1420 + step * 45,
      fever ? 0.11 : 0.08,
      0.075
    );

    // 4. Fever / Crit harmonic sparkle overtone
    if (fever || crit) {
      const spark = this.ctx.createOscillator();
      const sg = this.ctx.createGain();
      spark.type = 'sine';
      spark.frequency.setValueAtTime(rootFreq * (crit ? 2.5 : 2.0), now + 0.018);
      sg.gain.setValueAtTime(0.0001, now + 0.018);
      sg.gain.linearRampToValueAtTime(0.11, now + 0.024);
      sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
      spark.connect(sg);
      this.route(sg, true);
      spark.start(now + 0.018);
      spark.stop(now + 0.21);
    }
  }

  /** Elastic snap-back on finger release after stretch */
  public playElasticSnap(tension: number): void {
    if (!this.ready() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const intensity = Math.min(1, Math.max(0.2, tension));

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340 + intensity * 220, now);
    osc.frequency.exponentialRampToValueAtTime(195, now + 0.065);
    osc.frequency.exponentialRampToValueAtTime(300 + intensity * 80, now + 0.13);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.12 + intensity * 0.06, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);

    osc.connect(g);
    this.route(g, true);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  /** Subtle rising elastic stretch tick while pulling taut toward a snap beacon */
  public playTensionTick(tension01: number, combo: number): void {
    if (!this.ready() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const t = Math.max(0, Math.min(1, tension01));
    const freq = 360 + t * 440 + Math.min(combo, 16) * 18;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.14, now + 0.024);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.055 + t * 0.04, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.036);

    osc.connect(g);
    this.route(g, false);
    osc.start(now);
    osc.stop(now + 0.042);
  }

  /** Ultra-satisfying Perfect Beacon Snap: crisp glass bubble pop + shimmering major chord bloom */
  public playPerfectSnap(combo: number, fever: boolean): void {
    if (!this.ready() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const pent = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
    const semi = pent[Math.min(combo, 24) % pent.length] + (combo >= 12 ? 12 : 0);
    const root = 392 * Math.pow(2, Math.min(semi, 24) / 12);

    // 1. Crisp glassy snap pop (high frequency transient)
    const pop = this.ctx.createOscillator();
    const pg = this.ctx.createGain();
    pop.type = 'sine';
    pop.frequency.setValueAtTime(root * 2.2, now);
    pop.frequency.exponentialRampToValueAtTime(root * 4.2, now + 0.026);
    pg.gain.setValueAtTime(0.0001, now);
    pg.gain.linearRampToValueAtTime(0.2, now + 0.003);
    pg.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    pop.connect(pg);
    this.route(pg, true);
    pop.start(now);
    pop.stop(now + 0.06);

    // 2. Elastic harmonic studio chime (root + perfect 5th + octave)
    const ratios = fever ? [1, 1.25, 1.5, 2.0] : [1, 1.5, 2.0];
    ratios.forEach((ratio, idx) => {
      if (!this.ctx) return;
      const start = now + idx * 0.018;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(root * ratio, start);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(idx === 0 ? 0.16 : 0.11, start + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.28);
      osc.connect(g);
      this.route(g, true);
      osc.start(start);
      osc.stop(start + 0.3);
    });

    // 3. Organic wet elastic snap noise
    this.playGelSquishNoise(now, 920, 2100, 0.12, 0.07);
  }

  /** Rare / Legendary / Hidden metallic crystal bell chord */
  public playTierReward(tier: 'rare' | 'legendary' | 'hidden'): void {
    if (!this.ready() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const chord =
      tier === 'hidden'
        ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98]
        : tier === 'legendary'
          ? [440, 554.37, 659.25, 880, 1108.73]
          : [523.25, 659.25, 783.99];
    const decay = tier === 'hidden' ? 0.95 : tier === 'legendary' ? 0.72 : 0.42;

    chord.forEach((freq, idx) => {
      if (!this.ctx) return;
      const t = now + idx * 0.038;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(tier === 'rare' ? 0.11 : 0.14, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay);

      osc.connect(g);
      this.route(g, true);
      osc.start(t);
      osc.stop(t + decay + 0.02);
    });
  }

  /** Cascading star-core chain pop */
  public playChainStep(index: number): void {
    if (!this.ready() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const freq = 760 * Math.pow(1.122, index);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.18, now + 0.045);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.15, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    osc.connect(g);
    this.route(g, true);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  /** Combo broken — pitch falls back to origin */
  public playComboBreak(): void {
    if (!this.ready() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const lp = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(300, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.13);
    lp.type = 'lowpass';
    lp.frequency.value = 620;

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);

    osc.connect(lp);
    lp.connect(g);
    this.route(g, false);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  /** Final 5-second soft organic heartbeat (lub-dub) */
  public playHeartbeat(): void {
    if (!this.ready() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const beats = [
      { offset: 0, freq: 66, gain: 0.22 },
      { offset: 0.15, freq: 52, gain: 0.15 },
    ];
    for (const b of beats) {
      const t = now + b.offset;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(b.freq * 1.25, t);
      osc.frequency.exponentialRampToValueAtTime(b.freq * 0.72, t + 0.09);

      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(b.gain, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);

      osc.connect(g);
      this.route(g, false);
      osc.start(t);
      osc.stop(t + 0.12);
    }
  }

  /** Crisp UI button tactile click */
  public playUiTap(): void {
    if (!this.ready() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.025);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.09, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
    osc.connect(g);
    this.route(g, false);
    osc.start(now);
    osc.stop(now + 0.04);
  }
}
