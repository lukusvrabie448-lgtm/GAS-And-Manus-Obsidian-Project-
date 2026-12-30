import { clampEqGain, clampPlaybackRate, clampUnit, EQ_FREQUENCIES } from '../utils/music';
import type { AudioSettings } from '../types/obsidian';

type ExtendedAudioElement = HTMLAudioElement & {
  preservesPitch?: boolean;
  webkitPreservesPitch?: boolean;
  mozPreservesPitch?: boolean;
};

function createProceduralImpulseResponse(
  ctx: AudioContext,
  durationSeconds = 2.8,
  decay = 3.2
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSeconds));
  const impulse = ctx.createBuffer(2, length, sampleRate);

  for (let channel = 0; channel < 2; channel += 1) {
    const data = impulse.getChannelData(channel);
    let lastOut = 0;
    for (let i = 0; i < length; i += 1) {
      const t = i / length;
      // Smooth exponential tail with subtle high-frequency damping for lush obsidian reverb
      const env = Math.pow(1 - t, decay);
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.09 * white) / 1.09;
      data[i] = (white * 0.35 + lastOut * 0.65) * env * 0.72;
    }
  }
  return impulse;
}

class ObsidianAudioEngine {
  private audioEl: ExtendedAudioElement | null = null;
  private ctx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private eqFilters: BiquadFilterNode[] = [];
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private analyser: AnalyserNode | null = null;
  private masterGain: GainNode | null = null;
  private initialized = false;
  private currentSettings: AudioSettings = {
    eqBands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    eqPreset: 'Flat',
    eqEnabled: true,
    playbackRate: 1,
    preservesPitch: true,
    reverbMix: 0,
    volume: 0.8,
  };

  attachAudioElement(el: HTMLAudioElement): void {
    if (this.audioEl === el) return;
    this.audioEl = el as ExtendedAudioElement;
    this.audioEl.crossOrigin = 'anonymous';
    this.applyPlaybackRate(this.currentSettings.playbackRate, this.currentSettings.preservesPitch);
    this.audioEl.volume = 1;
  }

  private ensureGraph(): void {
    if (this.initialized || !this.audioEl) return;

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const sourceNode = ctx.createMediaElementSource(this.audioEl);

    const eqFilters: BiquadFilterNode[] = EQ_FREQUENCIES.map((freq, idx) => {
      const filter = ctx.createBiquadFilter();
      if (idx === 0) {
        filter.type = 'lowshelf';
      } else if (idx === EQ_FREQUENCIES.length - 1) {
        filter.type = 'highshelf';
      } else {
        filter.type = 'peaking';
        filter.Q.value = 1.4;
      }
      filter.frequency.value = freq;
      filter.gain.value = 0;
      return filter;
    });

    const convolver = ctx.createConvolver();
    convolver.buffer = createProceduralImpulseResponse(ctx);

    const dryGain = ctx.createGain();
    const wetGain = ctx.createGain();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.82;

    const masterGain = ctx.createGain();

    // Connect chain: source -> 10-band EQ -> split(dry + convolver wet) -> analyser -> masterGain -> destination
    let prev: AudioNode = sourceNode;
    for (const filter of eqFilters) {
      prev.connect(filter);
      prev = filter;
    }

    prev.connect(dryGain);
    prev.connect(convolver);
    convolver.connect(wetGain);

    dryGain.connect(analyser);
    wetGain.connect(analyser);
    analyser.connect(masterGain);
    masterGain.connect(ctx.destination);

    this.ctx = ctx;
    this.sourceNode = sourceNode;
    this.eqFilters = eqFilters;
    this.convolver = convolver;
    this.dryGain = dryGain;
    this.wetGain = wetGain;
    this.analyser = analyser;
    this.masterGain = masterGain;
    this.initialized = true;

    this.applySettings(this.currentSettings);
  }

  async resumeContext(): Promise<void> {
    this.ensureGraph();
    if (this.ctx && this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        // Browser may still block until next user gesture.
      }
    }
  }

  applySettings(settings: AudioSettings): void {
    this.currentSettings = settings;
    this.applyEq(settings.eqBands, settings.eqEnabled);
    this.applyReverb(settings.reverbMix);
    this.applyVolume(settings.volume);
    this.applyPlaybackRate(settings.playbackRate, settings.preservesPitch);
  }

  applyEq(bands: number[], enabled: boolean): void {
    this.currentSettings = { ...this.currentSettings, eqBands: bands, eqEnabled: enabled };
    if (!this.ctx || !this.eqFilters.length) return;
    const now = this.ctx.currentTime;
    this.eqFilters.forEach((filter, idx) => {
      const target = enabled ? clampEqGain(bands[idx] ?? 0) : 0;
      filter.gain.setTargetAtTime(target, now, 0.02);
    });
  }

  applyReverb(mix: number): void {
    const safeMix = clampUnit(mix);
    this.currentSettings = { ...this.currentSettings, reverbMix: safeMix };
    if (!this.ctx || !this.dryGain || !this.wetGain) return;
    const now = this.ctx.currentTime;
    // Equal-power-like dry/wet curve so volume stays balanced at high reverb
    const dry = Math.cos(safeMix * Math.PI * 0.5);
    const wet = Math.sin(safeMix * Math.PI * 0.5) * 0.9;
    this.dryGain.gain.setTargetAtTime(Math.max(0.2, dry), now, 0.03);
    this.wetGain.gain.setTargetAtTime(wet, now, 0.03);
  }

  applyVolume(volume: number): void {
    const safeVol = clampUnit(volume);
    this.currentSettings = { ...this.currentSettings, volume: safeVol };
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(safeVol, this.ctx.currentTime, 0.015);
    } else if (this.audioEl) {
      this.audioEl.volume = safeVol;
    }
  }

  applyPlaybackRate(rate: number, preservesPitch: boolean): void {
    const safeRate = clampPlaybackRate(rate);
    this.currentSettings = {
      ...this.currentSettings,
      playbackRate: safeRate,
      preservesPitch,
    };
    if (!this.audioEl) return;
    this.audioEl.preservesPitch = preservesPitch;
    this.audioEl.webkitPreservesPitch = preservesPitch;
    this.audioEl.mozPreservesPitch = preservesPitch;
    this.audioEl.playbackRate = safeRate;
  }

  getFrequencyData(target: Uint8Array): boolean {
    if (!this.analyser) return false;
    this.analyser.getByteFrequencyData(target as Uint8Array<ArrayBuffer>);
    return true;
  }

  getBinCount(): number {
    return this.analyser?.frequencyBinCount ?? 128;
  }

  isGraphReady(): boolean {
    return this.initialized;
  }

  getAudioElement(): HTMLAudioElement | null {
    return this.audioEl;
  }
}

export const audioEngine = new ObsidianAudioEngine();
