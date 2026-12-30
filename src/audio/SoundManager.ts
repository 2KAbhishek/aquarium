import { SoundMode } from '../types.ts';

const SOUND_MODE_KEY = 'aquarium_sound_mode';

// Serene D-Lydian / pentatonic ambient chord voicings (warm, spa-like, zero dissonance)
const PAD_CHORDS: readonly number[][] = [
  [146.83, 220.0, 293.66, 329.63, 369.99], // Dmaj9  (D3, A3, D4, E4, F#4)
  [196.0, 246.94, 293.66, 369.99, 440.0],  // Gmaj9  (G3, B3, D4, F#4, A4)
  [123.47, 185.0, 246.94, 293.66, 329.63], // Bm11   (B2, F#3, B3, D4, E4)
  [110.0, 164.81, 220.0, 293.66, 329.63],  // Asus4  (A2, E3, A3, D4, E4)
];

// Delicate glass-harp droplet melody notes (high D major pentatonic)
const DROPLET_NOTES: readonly number[] = [
  587.33, // D5
  659.25, // E5
  739.99, // F#5
  880.0,  // A5
  987.77, // B5
  1174.66 // D6
];

export class SoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;

  private soundMode: SoundMode = 'music';
  private sfxEnabled: boolean = true;
  private volume: number = 0.42;
  private isInitialized: boolean = false;

  private chordIndex: number = 0;
  private chordTimer: number | null = null;
  private dropletTimer: number | null = null;

  constructor() {
    try {
      const savedMode = localStorage.getItem(SOUND_MODE_KEY);
      if (savedMode === 'off' || savedMode === 'ambient' || savedMode === 'music') {
        this.soundMode = savedMode;
      } else {
        const legacyMute = localStorage.getItem('aquarium_muted');
        if (legacyMute === 'true') {
          this.soundMode = 'off';
        }
      }

      const savedVol = localStorage.getItem('aquarium_volume');
      if (savedVol !== null) {
        const parsed = parseFloat(savedVol);
        if (Number.isFinite(parsed)) {
          this.volume = Math.max(0, Math.min(1, parsed));
        }
      }
    } catch {
      // Ignore storage access errors in private/restricted browsers
    }
  }

  public init(): void {
    if (this.isInitialized) {
      this.ensureRunning();
      return;
    }

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.soundMode === 'off' ? 0 : this.volume, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);

      this.startAmbientUnderwaterSound();
      this.startSereneMusicEngine();
      this.applyGains(true);
      this.isInitialized = true;
    } catch {
      console.warn('Web Audio API not supported on this browser.');
    }
  }

  private ensureRunning(): void {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private ensureContext(): void {
    if (!this.ctx) {
      this.init();
    }
    this.ensureRunning();
  }

  private applyGains(immediate: boolean = false): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const masterTarget = this.soundMode === 'off' ? 0 : this.volume;
    const musicTarget = this.soundMode === 'music' ? 0.52 : 0;
    const ambientTarget = this.soundMode === 'off' ? 0 : 0.24;

    if (immediate) {
      this.masterGain.gain.setValueAtTime(masterTarget, now);
      this.ambientGain?.gain.setValueAtTime(ambientTarget, now);
      this.musicGain?.gain.setValueAtTime(musicTarget, now);
    } else {
      this.masterGain.gain.setTargetAtTime(masterTarget, now, 0.22);
      this.ambientGain?.gain.setTargetAtTime(ambientTarget, now, 0.22);
      this.musicGain?.gain.setTargetAtTime(musicTarget, now, 0.55);
    }
  }

  private startAmbientUnderwaterSound(): void {
    if (!this.ctx || !this.masterGain) return;

    // Create pink noise buffer for realistic underwater rumble
    const bufferSize = this.ctx.sampleRate * 2;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);

    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.04;
      b6 = white * 0.115926;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;

    const lowpass = this.ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(280, this.ctx.currentTime);
    lowpass.Q.setValueAtTime(2.6, this.ctx.currentTime);

    const lfo = this.ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(0.11, this.ctx.currentTime);
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.setValueAtTime(62, this.ctx.currentTime);
    lfo.connect(lfoGain);
    lfoGain.connect(lowpass.frequency);
    lfo.start();

    this.ambientGain = this.ctx.createGain();
    this.ambientGain.gain.setValueAtTime(this.soundMode === 'off' ? 0 : 0.24, this.ctx.currentTime);

    noise.connect(lowpass);
    lowpass.connect(this.ambientGain);
    this.ambientGain.connect(this.masterGain);
    noise.start();
  }

  /**
   * Builds a smooth, airy stereo impulse response for lush underwater hall reverb.
   */
  private createReverbImpulse(durationSec: number = 4.2, decay: number = 2.6): AudioBuffer | null {
    if (!this.ctx) return null;
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * durationSec);
    const impulse = this.ctx.createBuffer(2, len, rate);

    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let prev = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.pow(1 - t, decay) * Math.min(1, t * 24);
        // Gently smoothed noise prevents harsh metallic tail
        const raw = (Math.random() * 2 - 1) * env;
        prev = prev * 0.72 + raw * 0.28;
        data[i] = prev;
      }
    }
    return impulse;
  }

  private startSereneMusicEngine(): void {
    if (!this.ctx || !this.masterGain) return;

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.setValueAtTime(this.soundMode === 'music' ? 0.52 : 0, this.ctx.currentTime);

    this.musicFilter = this.ctx.createBiquadFilter();
    this.musicFilter.type = 'lowpass';
    this.musicFilter.frequency.setValueAtTime(1180, this.ctx.currentTime);
    this.musicFilter.Q.setValueAtTime(0.7, this.ctx.currentTime);

    // Subtle slow breathing warmth on the music filter
    const filterLfo = this.ctx.createOscillator();
    filterLfo.type = 'sine';
    filterLfo.frequency.setValueAtTime(0.055, this.ctx.currentTime);
    const filterLfoGain = this.ctx.createGain();
    filterLfoGain.gain.setValueAtTime(240, this.ctx.currentTime);
    filterLfo.connect(filterLfoGain);
    filterLfoGain.connect(this.musicFilter.frequency);
    filterLfo.start();

    // Soft convolution reverb send
    const dryGain = this.ctx.createGain();
    dryGain.gain.setValueAtTime(0.46, this.ctx.currentTime);
    const wetGain = this.ctx.createGain();
    wetGain.gain.setValueAtTime(0.68, this.ctx.currentTime);

    const impulse = this.createReverbImpulse(4.4, 2.5);
    this.musicFilter.connect(dryGain);
    dryGain.connect(this.musicGain);

    if (impulse) {
      this.reverbNode = this.ctx.createConvolver();
      this.reverbNode.buffer = impulse;
      this.musicFilter.connect(this.reverbNode);
      this.reverbNode.connect(wetGain);
      wetGain.connect(this.musicGain);
    }

    this.musicGain.connect(this.masterGain);

    // Warm, velvety sub-bass anchor drone on D2 (73.42 Hz)
    const subOsc = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(73.42, this.ctx.currentTime);
    subGain.gain.setValueAtTime(0.10, this.ctx.currentTime);
    subOsc.connect(subGain);
    subGain.connect(this.musicFilter);
    subOsc.start();

    // Trigger first warm chord immediately and schedule slow organic evolution
    this.playPadChord();
    this.scheduleNextChord();
    this.scheduleNextDroplet();
  }

  private scheduleNextChord(): void {
    if (this.chordTimer !== null) window.clearTimeout(this.chordTimer);
    this.chordTimer = window.setTimeout(() => {
      if (this.ctx && this.ctx.state === 'running' && this.soundMode === 'music') {
        this.playPadChord();
      }
      this.scheduleNextChord();
    }, 9500);
  }

  private playPadChord(): void {
    if (!this.ctx || !this.musicFilter) return;
    const now = this.ctx.currentTime;
    const chord = PAD_CHORDS[this.chordIndex % PAD_CHORDS.length];
    this.chordIndex++;

    const duration = 14.5;
    const attack = 4.2;
    const noteGainLevel = 0.085 / Math.sqrt(chord.length);

    for (let i = 0; i < chord.length; i++) {
      const freq = chord[i];
      // Two gently detuned oscillators create lush choral beating without harshness
      for (const detune of [-4.5, 4.5]) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = i === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        osc.detune.setValueAtTime(detune, now);

        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(noteGainLevel * (i === 0 ? 1.15 : 0.72), now + attack + i * 0.25);
        g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

        osc.connect(g);
        g.connect(this.musicFilter);
        osc.start(now + i * 0.1);
        osc.stop(now + duration + 0.2);
      }
    }
  }

  private scheduleNextDroplet(): void {
    if (this.dropletTimer !== null) window.clearTimeout(this.dropletTimer);
    const delay = 3600 + Math.random() * 4400;
    this.dropletTimer = window.setTimeout(() => {
      if (this.ctx && this.ctx.state === 'running' && this.soundMode === 'music') {
        this.playGlassDropletNote();
      }
      this.scheduleNextDroplet();
    }, delay);
  }

  private playGlassDropletNote(): void {
    if (!this.ctx || !this.musicFilter) return;
    const now = this.ctx.currentTime;
    const freq = DROPLET_NOTES[Math.floor(Math.random() * DROPLET_NOTES.length)];
    const osc = this.ctx.createOscillator();
    const shimmer = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    shimmer.type = 'sine';
    shimmer.frequency.setValueAtTime(freq * 2, now);

    const shimmerGain = this.ctx.createGain();
    shimmerGain.gain.setValueAtTime(0.14, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.055 + Math.random() * 0.025, now + 0.09);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 4.2);

    osc.connect(gain);
    shimmer.connect(shimmerGain);
    shimmerGain.connect(gain);
    gain.connect(this.musicFilter);

    osc.start(now);
    shimmer.start(now);
    osc.stop(now + 4.4);
    shimmer.stop(now + 4.4);
  }

  public playWaterDrop(): void {
    this.ensureContext();
    if (!this.ctx || !this.masterGain || this.soundMode === 'off' || !this.sfxEnabled) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const now = this.ctx.currentTime;

    const baseFreq = 400 + Math.random() * 200;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.8, now + 0.08);

    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playEat(): void {
    this.ensureContext();
    if (!this.ctx || !this.masterGain || this.soundMode === 'off' || !this.sfxEnabled) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    const pitch = 700 + Math.random() * 300;
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.4, now + 0.06);

    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.07);
  }

  public playGlassTap(): void {
    this.ensureContext();
    if (!this.ctx || !this.masterGain || this.soundMode === 'off' || !this.sfxEnabled) return;

    const now = this.ctx.currentTime;

    const subOsc = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(140, now);
    subOsc.frequency.exponentialRampToValueAtTime(45, now + 0.18);
    subGain.gain.setValueAtTime(0.38, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    subOsc.connect(subGain);
    subGain.connect(this.masterGain);
    subOsc.start(now);
    subOsc.stop(now + 0.2);

    const clickOsc = this.ctx.createOscillator();
    const clickGain = this.ctx.createGain();
    clickOsc.type = 'sine';
    clickOsc.frequency.setValueAtTime(1900 + Math.random() * 200, now);
    clickGain.gain.setValueAtTime(0.22, now);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    clickOsc.connect(clickGain);
    clickGain.connect(this.masterGain);
    clickOsc.start(now);
    clickOsc.stop(now + 0.04);
  }

  public playBubblePop(): void {
    this.ensureContext();
    if (!this.ctx || !this.masterGain || this.soundMode === 'off' || !this.sfxEnabled) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    const startFreq = 800 + Math.random() * 400;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(startFreq + 500, now + 0.05);

    gain.gain.setValueAtTime(0.075, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.06);
  }

  public playFishDart(): void {
    this.ensureContext();
    if (!this.ctx || !this.masterGain || this.soundMode === 'off' || !this.sfxEnabled) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(90, now + 0.15);

    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.16);
  }

  public setVolume(vol: number): void {
    if (!Number.isFinite(vol)) return;
    this.volume = Math.max(0, Math.min(1, vol));
    try {
      localStorage.setItem('aquarium_volume', this.volume.toString());
    } catch {
      // Ignore storage access errors
    }
    this.applyGains(false);
  }

  public getVolume(): number {
    return this.volume;
  }

  public setSoundMode(mode: SoundMode): void {
    const prev = this.soundMode;
    this.soundMode = mode;
    try {
      localStorage.setItem(SOUND_MODE_KEY, mode);
      localStorage.setItem('aquarium_muted', (mode === 'off').toString());
    } catch {
      // Ignore storage access errors
    }
    if (mode !== 'off') {
      this.ensureContext();
    }
    this.applyGains(false);
    // Start a fresh warm chord right away when switching into Music mode
    if (mode === 'music' && prev !== 'music' && this.ctx && this.musicFilter) {
      this.playPadChord();
    }
  }

  public getSoundMode(): SoundMode {
    return this.soundMode;
  }

  /**
   * Cycles through the 3 audio states:
   *   music (Ambient + Serene Music) -> ambient (Water & SFX only) -> off (Muted) -> music
   */
  public cycleSoundMode(): SoundMode {
    const next: SoundMode =
      this.soundMode === 'music' ? 'ambient' :
      this.soundMode === 'ambient' ? 'off' :
      'music';
    this.setSoundMode(next);
    return next;
  }

  public toggleMute(): boolean {
    if (this.soundMode === 'off') {
      this.setSoundMode('music');
      return false;
    }
    this.setSoundMode('off');
    return true;
  }

  public setSfxEnabled(enabled: boolean): void {
    this.sfxEnabled = enabled;
  }

  public getSfxEnabled(): boolean {
    return this.sfxEnabled;
  }

  public setMuted(muted: boolean): void {
    if (muted) {
      this.setSoundMode('off');
    } else if (this.soundMode === 'off') {
      this.setSoundMode('ambient');
    }
  }

  public getIsMuted(): boolean {
    return this.soundMode === 'off';
  }
}

export const soundManager = new SoundManager();
