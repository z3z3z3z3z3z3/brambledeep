export type MusicScene =
  | 'TITLE'
  | 'VILLAGE'
  | 'MOSS_MINES'
  | 'FROST_CAVERN'
  | 'EMBER_CORE'
  | 'BOSS'
  | 'SILENT';

class GameAudio {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  public muted = false;
  private coinPitch = 0;
  private lastCoinTime = 0;

  private musicScene: MusicScene = 'SILENT';
  private musicIntensity = 0;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private droneOsc: OscillatorNode | null = null;
  private droneSubOsc: OscillatorNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private droneGain: GainNode | null = null;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -16;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 4;
      this.compressor.attack.value = 0.006;
      this.compressor.release.value = 0.16;
      this.compressor.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.92;
      this.sfxGain.connect(this.compressor);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.24;
      this.musicGain.connect(this.compressor);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.noiseBuffer && this.ctx) {
      const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * 0.45, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }
    return this.ctx;
  }

  private getSfxDest(): AudioNode | null {
    const ctx = this.ensureContext();
    if (!ctx) return null;
    return this.sfxGain ?? ctx.destination;
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && this.musicScene !== 'SILENT' && this.musicTimer === null) {
      this.startMusicLoop();
    }
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.ctx && this.musicGain && this.sfxGain) {
      const now = this.ctx.currentTime;
      this.musicGain.gain.setTargetAtTime(this.muted ? 0 : 0.24, now, 0.08);
      this.sfxGain.gain.setTargetAtTime(this.muted ? 0 : 0.92, now, 0.04);
    }
    return this.muted;
  }

  public setMusicScene(scene: MusicScene, intensity = 0): void {
    const changed = this.musicScene !== scene;
    this.musicScene = scene;
    this.musicIntensity = Math.max(0, Math.min(1, intensity));
    if (this.muted) return;
    if (!this.ctx) return;

    if (scene === 'SILENT') {
      this.stopMusicLoop();
      return;
    }

    if (changed) {
      this.musicStep = 0;
      this.updateDroneFrequency();
    }
    if (this.musicTimer === null) {
      this.startMusicLoop();
    }
  }

  private getSceneProfile(scene: MusicScene): {
    tempoMs: number;
    rootHz: number;
    scale: number[];
    wave: OscillatorType;
    filterHz: number;
    droneWave: OscillatorType;
  } {
    switch (scene) {
      case 'TITLE':
        return {
          tempoMs: 560,
          rootHz: 110,
          scale: [220, 261.63, 329.63, 392, 440, 329.63, 293.66, 261.63],
          wave: 'triangle',
          filterHz: 780,
          droneWave: 'sine',
        };
      case 'VILLAGE':
        return {
          tempoMs: 480,
          rootHz: 146.83,
          scale: [293.66, 329.63, 369.99, 440, 493.88, 587.33, 440, 369.99],
          wave: 'triangle',
          filterHz: 1100,
          droneWave: 'triangle',
        };
      case 'MOSS_MINES':
        return {
          tempoMs: 430,
          rootHz: 98,
          scale: [196, 233.08, 261.63, 293.66, 349.23, 293.66, 233.08, 196],
          wave: 'sine',
          filterHz: 720,
          droneWave: 'triangle',
        };
      case 'FROST_CAVERN':
        return {
          tempoMs: 460,
          rootHz: 123.47,
          scale: [246.94, 293.66, 369.99, 440, 493.88, 587.33, 440, 369.99],
          wave: 'sine',
          filterHz: 1450,
          droneWave: 'sine',
        };
      case 'EMBER_CORE':
        return {
          tempoMs: 360,
          rootHz: 82.41,
          scale: [164.81, 174.61, 207.65, 246.94, 261.63, 246.94, 207.65, 174.61],
          wave: 'sawtooth',
          filterHz: 680,
          droneWave: 'sawtooth',
        };
      case 'BOSS':
        return {
          tempoMs: 250,
          rootHz: 73.42,
          scale: [146.83, 174.61, 220, 233.08, 293.66, 233.08, 220, 174.61],
          wave: 'sawtooth',
          filterHz: 920,
          droneWave: 'sawtooth',
        };
      default:
        return {
          tempoMs: 500,
          rootHz: 110,
          scale: [220],
          wave: 'sine',
          filterHz: 600,
          droneWave: 'sine',
        };
    }
  }

  private ensureDrone(): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain || this.droneOsc) return;
    this.droneFilter = ctx.createBiquadFilter();
    this.droneFilter.type = 'lowpass';
    this.droneFilter.frequency.value = 360;

    this.droneGain = ctx.createGain();
    this.droneGain.gain.value = 0.0001;

    this.droneOsc = ctx.createOscillator();
    this.droneSubOsc = ctx.createOscillator();
    this.droneOsc.type = 'triangle';
    this.droneSubOsc.type = 'sine';
    this.droneOsc.frequency.value = 110;
    this.droneSubOsc.frequency.value = 55;

    const subGain = ctx.createGain();
    subGain.gain.value = 0.55;

    this.droneOsc.connect(this.droneFilter);
    this.droneSubOsc.connect(subGain);
    subGain.connect(this.droneFilter);
    this.droneFilter.connect(this.droneGain);
    this.droneGain.connect(this.musicGain);

    this.droneOsc.start();
    this.droneSubOsc.start();
  }

  private updateDroneFrequency(): void {
    const ctx = this.ctx;
    if (!ctx || !this.droneOsc || !this.droneSubOsc || !this.droneFilter || !this.droneGain) return;
    const prof = this.getSceneProfile(this.musicScene);
    const now = ctx.currentTime;
    this.droneOsc.type = prof.droneWave;
    this.droneOsc.frequency.setTargetAtTime(prof.rootHz, now, 0.35);
    this.droneSubOsc.frequency.setTargetAtTime(prof.rootHz * 0.5, now, 0.35);
    this.droneFilter.frequency.setTargetAtTime(
      prof.filterHz * (0.42 + this.musicIntensity * 0.35),
      now,
      0.35,
    );
    const targetLevel = this.musicScene === 'VILLAGE' ? 0.14 : this.musicScene === 'BOSS' ? 0.24 : 0.19;
    this.droneGain.gain.setTargetAtTime(targetLevel, now, 0.35);
  }

  private startMusicLoop(): void {
    if (this.musicTimer !== null) return;
    this.ensureDrone();
    this.updateDroneFrequency();

    const tick = () => {
      this.musicTimer = null;
      if (this.muted || this.musicScene === 'SILENT' || !this.ctx || !this.musicGain) {
        return;
      }
      if (this.ctx.state === 'running') {
        this.scheduleMusicNote();
      }
      const prof = this.getSceneProfile(this.musicScene);
      const speedMul = this.musicScene === 'BOSS' ? 1 - this.musicIntensity * 0.12 : 1;
      this.musicTimer = window.setTimeout(tick, Math.round(prof.tempoMs * speedMul));
    };
    this.musicTimer = window.setTimeout(tick, 180);
  }

  private stopMusicLoop(): void {
    if (this.musicTimer !== null) {
      window.clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.ctx && this.droneGain) {
      this.droneGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.2);
    }
  }

  private scheduleMusicNote(): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain) return;
    this.updateDroneFrequency();
    const prof = this.getSceneProfile(this.musicScene);
    const now = ctx.currentTime;
    const step = this.musicStep++;

    // Sparse, atmospheric arpeggio phrasing
    const shouldPlay =
      this.musicScene === 'BOSS'
        ? true
        : this.musicScene === 'VILLAGE'
        ? step % 2 === 0 || step % 5 === 0
        : step % 2 === 0 || (this.musicIntensity > 0.45 && step % 3 === 0);

    if (shouldPlay) {
      const idx = (step + (step % 7 === 0 ? 2 : 0)) % prof.scale.length;
      const freq = prof.scale[idx] * (step % 8 === 4 && this.musicScene === 'FROST_CAVERN' ? 2 : 1);

      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = prof.wave;
      osc.frequency.setValueAtTime(freq, now);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(prof.filterHz, now);
      filter.frequency.exponentialRampToValueAtTime(prof.filterHz * 0.45, now + 0.42);

      const vol = this.musicScene === 'VILLAGE' ? 0.14 : this.musicScene === 'BOSS' ? 0.13 : 0.11;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(vol, now + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + (this.musicScene === 'BOSS' ? 0.24 : 0.48));

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 0.52);
    }

    // Subtle low percussion thump on combat/boss pulses
    if ((this.musicScene === 'BOSS' && step % 2 === 0) || (this.musicIntensity > 0.55 && step % 4 === 0)) {
      const drumOsc = ctx.createOscillator();
      const drumGain = ctx.createGain();
      drumOsc.type = 'sine';
      drumOsc.frequency.setValueAtTime(this.musicScene === 'BOSS' ? 98 : 82, now);
      drumOsc.frequency.exponentialRampToValueAtTime(36, now + 0.14);
      drumGain.gain.setValueAtTime(this.musicScene === 'BOSS' ? 0.2 : 0.12, now);
      drumGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      drumOsc.connect(drumGain);
      drumGain.connect(this.musicGain);
      drumOsc.start(now);
      drumOsc.stop(now + 0.18);
    }
  }

  public playFootstep(surface: 'GRASS' | 'STONE'): void {
    const dest = this.getSfxDest();
    const ctx = this.ctx;
    if (!dest || !ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = surface === 'STONE' ? 'bandpass' : 'lowpass';
    filter.frequency.setValueAtTime(surface === 'STONE' ? 950 + Math.random() * 250 : 420 + Math.random() * 120, now);
    filter.Q.value = surface === 'STONE' ? 2.1 : 0.8;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(surface === 'STONE' ? 0.032 : 0.025, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(now);
    src.stop(now + 0.07);
  }

  public playSlash(comboStep: number, isDashStrike = false): void {
    const dest = this.getSfxDest();
    const ctx = this.ctx;
    if (!dest || !ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const baseFreq = isDashStrike ? 920 : comboStep === 2 ? 420 : comboStep === 1 ? 760 : 620;
    filter.frequency.setValueAtTime(baseFreq * 1.45, now);
    filter.frequency.exponentialRampToValueAtTime(baseFreq * 0.42, now + 0.16);
    filter.Q.value = isDashStrike ? 2.2 : 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(isDashStrike ? 0.23 : 0.18, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (comboStep === 2 || isDashStrike ? 0.22 : 0.14));

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(now);
    src.stop(now + 0.24);

    if (isDashStrike) {
      const ring = ctx.createOscillator();
      const ringGain = ctx.createGain();
      ring.type = 'triangle';
      ring.frequency.setValueAtTime(640, now);
      ring.frequency.exponentialRampToValueAtTime(280, now + 0.14);
      ringGain.gain.setValueAtTime(0.08, now);
      ringGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      ring.connect(ringGain);
      ringGain.connect(dest);
      ring.start(now);
      ring.stop(now + 0.16);
    }
  }

  public playSpin(): void {
    const dest = this.getSfxDest();
    const ctx = this.ctx;
    if (!dest || !ctx) return;
    const now = ctx.currentTime;
    this.playSlash(2);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.15);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.34);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  public playHit(isCrit: boolean, isArmored = false): void {
    const dest = this.getSfxDest();
    const ctx = this.ctx;
    if (!dest || !ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isArmored ? 'square' : isCrit ? 'sawtooth' : 'triangle';
    const startFreq = isArmored ? 540 : isCrit ? 340 : 195;
    const endFreq = isArmored ? 280 : isCrit ? 82 : 68;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + (isCrit ? 0.15 : 0.09));
    gain.gain.setValueAtTime(isCrit ? 0.17 : 0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isCrit ? 0.16 : 0.1));
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playLightning(): void {
    const dest = this.getSfxDest();
    const ctx = this.ctx;
    if (!dest || !ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(2400, now);
    filter.frequency.exponentialRampToValueAtTime(750, now + 0.14);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(now);
    src.stop(now + 0.16);

    const zap = ctx.createOscillator();
    const zapGain = ctx.createGain();
    zap.type = 'sawtooth';
    zap.frequency.setValueAtTime(1180, now);
    zap.frequency.exponentialRampToValueAtTime(320, now + 0.11);
    zapGain.gain.setValueAtTime(0.07, now);
    zapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    zap.connect(zapGain);
    zapGain.connect(dest);
    zap.start(now);
    zap.stop(now + 0.13);
  }

  public playOreHit(): void {
    const dest = this.getSfxDest();
    const ctx = this.ctx;
    if (!dest || !ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(980 + Math.random() * 140, now);
    osc.frequency.exponentialRampToValueAtTime(410, now + 0.08);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playKill(): void {
    const dest = this.getSfxDest();
    const ctx = this.ctx;
    if (!dest || !ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.2);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.23);
  }

  public playSpikeTrap(): void {
    const dest = this.getSfxDest();
    const ctx = this.ctx;
    if (!dest || !ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(860, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.09);
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playBoon(): void {
    const dest = this.getSfxDest();
    const ctx = this.ctx;
    if (!dest || !ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.065;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  public playCurse(): void {
    const dest = this.getSfxDest();
    const ctx = this.ctx;
    if (!dest || !ctx) return;
    const now = ctx.currentTime;
    [220, 207.65, 164.81, 110].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const t = now + idx * 0.07;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.07, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(t);
      osc.stop(t + 0.32);
    });
  }

  public playBow(): void {
    const dest = this.getSfxDest();
    const ctx = this.ctx;
    if (!dest || !ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.1);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playExplosion(): void {
    const dest = this.getSfxDest();
    const ctx = this.ctx;
    if (!dest || !ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(50, now + 0.44);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(now);
    src.stop(now + 0.46);
  }

  public playDash(): void {
    const dest = this.getSfxDest();
    const ctx = this.ctx;
    if (!dest || !ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + 0.14);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(now);
    src.stop(now + 0.16);
  }

  public playCoin(): void {
    const dest = this.getSfxDest();
    const ctx = this.ctx;
    if (!dest || !ctx) return;
    const now = ctx.currentTime;
    if (now - this.lastCoinTime < 0.45) {
      this.coinPitch = Math.min(8, this.coinPitch + 1);
    } else {
      this.coinPitch = 0;
    }
    this.lastCoinTime = now;
    const semitone = Math.pow(2, this.coinPitch / 12);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(760 * semitone, now);
    osc.frequency.setValueAtTime(1120 * semitone, now + 0.045);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playHeal(): void {
    const dest = this.getSfxDest();
    const ctx = this.ctx;
    if (!dest || !ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.055);
      gain.gain.setValueAtTime(0.08, now + i * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.22);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.24);
    });
  }

  public playLevelUp(): void {
    const dest = this.getSfxDest();
    const ctx = this.ctx;
    if (!dest || !ctx) return;
    const now = ctx.currentTime;
    const notes = [392, 493.88, 587.33, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.08;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  public playPlayerHurt(): void {
    const dest = this.getSfxDest();
    const ctx = this.ctx;
    if (!dest || !ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.22);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playUpgrade(): void {
    const dest = this.getSfxDest();
    const ctx = this.ctx;
    if (!dest || !ctx) return;
    const now = ctx.currentTime;
    [1200, 1600].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + i * 0.06);
      osc.frequency.exponentialRampToValueAtTime(f * 0.85, now + i * 0.06 + 0.2);
      gain.gain.setValueAtTime(0.1, now + i * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.22);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 0.24);
    });
  }

  public playChest(): void {
    const dest = this.getSfxDest();
    const ctx = this.ctx;
    if (!dest || !ctx) return;
    const now = ctx.currentTime;
    [440, 554.37, 659.25, 880].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + i * 0.055);
      gain.gain.setValueAtTime(0.09, now + i * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.25);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.26);
    });
  }

  public playClick(): void {
    const dest = this.getSfxDest();
    const ctx = this.ctx;
    if (!dest || !ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.05);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.06);
  }
}

export const gameAudio = new GameAudio();
