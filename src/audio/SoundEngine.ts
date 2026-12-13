import { NUMBER_WORDS, NUMBERBLOCK_SPECS } from '../data/numberblocks';
import {
  CHARACTER_VOICE_PROFILES,
  GeneratedVoiceManifest,
  VoiceSpeakerId,
  getEquationClipId,
} from '../data/voiceManifest';
import { MathOperator, NumberblockId, ParentSettings } from '../types/game';
import { FamilyVoiceStore } from './FamilyVoiceStore';

export type MusicMode = 'menu' | 'race' | 'podium';

export interface VoicePackStatus {
  geminiClipsLoaded: number;
  familyClipsCount: number;
  activeTier: 'family' | 'gemini' | 'webspeech';
}

export interface VoiceEventRecord {
  clipIds: string[];
  speaker: VoiceSpeakerId;
  text?: string;
  usedStudioClip: boolean;
  webSpeechGender: 'female' | 'male';
  voiceName?: string;
  pitch?: number;
  timestamp: number;
  mode?: 'clip' | 'speech';
  kind?: 'prompt' | 'celebration' | 'hint' | 'catchphrase';
}

export function normalizeMathSpeech(text: string): string {
  return text
    .replace(/ah-?choo/gi, 'Achoo')
    .replace(/_{2,}/g, ' what number ')
    .replace(/,?\s*\.\.\.\s*\?/g, ', what number ')
    .replace(/\?\s*(?=[+\-−×÷=])/g, ' what number ')
    .replace(/([+\-−×÷=])\s*\?/g, '$1 what number ')
    .replace(/,?\s*\.\.\./g, ', ')
    .replace(/\+/g, ' plus ')
    .replace(/×/g, ' times ')
    .replace(/÷/g, ' divided by ')
    .replace(/−/g, ' minus ')
    .replace(/\b(\d+)\s*-\s*(?=\d+\b)/g, '$1 minus ')
    .replace(/(\d+)\s*-\s*(?=what number)/gi, '$1 minus ')
    .replace(/\s+-\s+/g, ' minus ')
    .replace(/=/g, ' equals ')
    .replace(/,\s*,+/g, ',')
    .replace(/\s+([,?!.])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

interface StepNote {
  lead?: number;
  harmony?: number;
  bass?: number;
  kick?: boolean;
  shaker?: boolean;
  accent?: boolean;
}

interface MusicPattern {
  bpm: number;
  stepsPerBeat: number;
  steps: StepNote[];
}

const C_MAJOR_SCALE_HZ: readonly number[] = [
  261.63, // 1: C4
  293.66, // 2: D4
  329.63, // 3: E4
  349.23, // 4: F4
  392.00, // 5: G4
  440.00, // 6: A4
  493.88, // 7: B4
  523.25, // 8: C5
  587.33, // 9: D5
  659.25, // 10: E5
  698.46, // 11: F5
  783.99, // 12: G5
  880.00, // 13: A5
  987.77, // 14: B5
  1046.50, // 15: C6
  1174.66, // 16: D6
  1318.51, // 17: E6
  1396.91, // 18: F6
  1567.98, // 19: G6
  1760.00, // 20: A6
];

// MIDI note helper for crisp pattern authoring
function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Note constants (MIDI)
const N = {
  C3: 48,
  D3: 50,
  E3: 52,
  F3: 53,
  G3: 55,
  A3: 57,
  Bb3: 58,
  B3: 59,
  C4: 60,
  D4: 62,
  E4: 64,
  F4: 65,
  G4: 67,
  A4: 69,
  Bb4: 70,
  B4: 71,
  C5: 72,
  D5: 74,
  E5: 76,
  F5: 77,
  G5: 79,
  A5: 81,
  B5: 83,
  C6: 84,
  D6: 86,
  E6: 88,
  G6: 91,
} as const;

const MENU_PATTERN: MusicPattern = {
  bpm: 116,
  stepsPerBeat: 2, // eighth notes, 32 steps = 4 bars of 4/4
  steps: [
    // Bar 1 (C major)
    { lead: N.E5, bass: N.C3, kick: true },
    { lead: N.G5, shaker: true },
    { lead: N.C6, bass: N.G3, kick: true },
    { lead: N.G5, shaker: true },
    { lead: N.A5, harmony: N.F5, bass: N.C3, kick: true },
    { lead: N.G5, shaker: true },
    { lead: N.E5, bass: N.G3, kick: true },
    { lead: N.D5, shaker: true },
    // Bar 2 (F -> G)
    { lead: N.F5, harmony: N.A4, bass: N.F3, kick: true },
    { lead: N.A5, shaker: true },
    { lead: N.G5, bass: N.C4, kick: true },
    { lead: N.E5, shaker: true },
    { lead: N.D5, harmony: N.B4, bass: N.G3, kick: true },
    { lead: N.E5, shaker: true },
    { lead: N.G5, bass: N.D3, kick: true },
    { shaker: true },
    // Bar 3 (C -> Am)
    { lead: N.C5, bass: N.C3, kick: true },
    { lead: N.E5, shaker: true },
    { lead: N.G5, bass: N.G3, kick: true },
    { lead: N.C6, shaker: true },
    { lead: N.E6, harmony: N.C6, bass: N.A3, kick: true, accent: true },
    { lead: N.D6, shaker: true },
    { lead: N.C6, bass: N.E3, kick: true },
    { lead: N.A5, shaker: true },
    // Bar 4 (F -> G -> C turnaround)
    { lead: N.F5, harmony: N.A5, bass: N.F3, kick: true },
    { lead: N.G5, shaker: true },
    { lead: N.A5, bass: N.G3, kick: true },
    { lead: N.B5, shaker: true },
    { lead: N.C6, harmony: N.E5, bass: N.C3, kick: true, accent: true },
    { shaker: true },
    { lead: N.G5, bass: N.G3, kick: true },
    { shaker: true },
  ],
};

const RACE_PATTERN: MusicPattern = {
  bpm: 138,
  stepsPerBeat: 2, // punchy driving eighth notes, 32 steps
  steps: [
    // Bar 1 (Energetic C rally riff)
    { lead: N.C5, harmony: N.E5, bass: N.C3, kick: true, accent: true },
    { lead: N.C5, bass: N.C4, shaker: true },
    { lead: N.E5, bass: N.C3, kick: true },
    { lead: N.G5, bass: N.C4, shaker: true },
    { lead: N.C6, harmony: N.G5, bass: N.G3, kick: true, accent: true },
    { lead: N.A5, shaker: true },
    { lead: N.G5, bass: N.E3, kick: true },
    { lead: N.E5, bass: N.G3, shaker: true },
    // Bar 2 (Bb / F Mario-Kart bounce)
    { lead: N.F5, harmony: N.A5, bass: N.F3, kick: true, accent: true },
    { lead: N.G5, bass: N.F4, shaker: true },
    { lead: N.A5, bass: N.F3, kick: true },
    { lead: N.C6, bass: N.C4, shaker: true },
    { lead: N.Bb4 + 12, harmony: N.D5, bass: N.Bb3, kick: true },
    { lead: N.A5, shaker: true },
    { lead: N.G5, bass: N.G3, kick: true },
    { lead: N.F5, bass: N.G3, shaker: true },
    // Bar 3 (Upbeat climb)
    { lead: N.E5, harmony: N.C5, bass: N.C3, kick: true, accent: true },
    { lead: N.G5, bass: N.C4, shaker: true },
    { lead: N.C6, bass: N.E3, kick: true },
    { lead: N.D6, bass: N.G3, shaker: true },
    { lead: N.E6, harmony: N.C6, bass: N.A3, kick: true, accent: true },
    { lead: N.C6, shaker: true },
    { lead: N.A5, bass: N.E3, kick: true },
    { lead: N.G5, bass: N.A3, shaker: true },
    // Bar 4 (Turnaround drive)
    { lead: N.F5, harmony: N.A5, bass: N.F3, kick: true },
    { lead: N.A5, bass: N.F3, shaker: true },
    { lead: N.G5, harmony: N.B5, bass: N.G3, kick: true },
    { lead: N.B5, bass: N.G3, shaker: true },
    { lead: N.D6, harmony: N.G5, bass: N.G3, kick: true, accent: true },
    { lead: N.B5, shaker: true },
    { lead: N.G5, bass: N.G3, kick: true },
    { lead: N.D5, bass: N.B3, shaker: true },
  ],
};

const PODIUM_PATTERN: MusicPattern = {
  bpm: 124,
  stepsPerBeat: 2,
  steps: [
    // Celebratory fanfare loop
    { lead: N.C6, harmony: N.E5, bass: N.C3, kick: true, accent: true },
    { lead: N.G5, shaker: true },
    { lead: N.E5, bass: N.G3, kick: true },
    { lead: N.G5, shaker: true },
    { lead: N.C6, harmony: N.E6, bass: N.C3, kick: true, accent: true },
    { shaker: true },
    { lead: N.D6, harmony: N.F5, bass: N.G3, kick: true },
    { lead: N.E6, shaker: true },

    { lead: N.F5, harmony: N.A5, bass: N.F3, kick: true, accent: true },
    { lead: N.A5, shaker: true },
    { lead: N.C6, bass: N.C4, kick: true },
    { lead: N.A5, shaker: true },
    { lead: N.G5, harmony: N.B5, bass: N.G3, kick: true, accent: true },
    { lead: N.B5, shaker: true },
    { lead: N.D6, bass: N.G3, kick: true },
    { lead: N.G5, shaker: true },

    { lead: N.E6, harmony: N.C6, bass: N.C3, kick: true, accent: true },
    { lead: N.D6, shaker: true },
    { lead: N.C6, bass: N.A3, kick: true },
    { lead: N.A5, shaker: true },
    { lead: N.F5, harmony: N.A5, bass: N.F3, kick: true },
    { lead: N.G5, shaker: true },
    { lead: N.A5, bass: N.D3, kick: true },
    { lead: N.B5, shaker: true },

    { lead: N.C6, harmony: N.G5, bass: N.C3, kick: true, accent: true },
    { lead: N.E5, shaker: true },
    { lead: N.G5, bass: N.G3, kick: true },
    { lead: N.C6, shaker: true },
    { lead: N.E6, harmony: N.C6, bass: N.C3, kick: true, accent: true },
    { shaker: true },
    { lead: N.G6, harmony: N.E6, bass: N.G3, kick: true, accent: true },
    { shaker: true },
  ],
};

const PATTERNS: Record<MusicMode, MusicPattern> = {
  menu: MENU_PATTERN,
  race: RACE_PATTERN,
  podium: PODIUM_PATTERN,
};

interface KartMotionRig {
  purrOsc: OscillatorNode;
  purrFilter: BiquadFilterNode;
  purrGain: GainNode;
  harmonicOsc: OscillatorNode;
  harmonicFilter: BiquadFilterNode;
  harmonicGain: GainNode;
  subOsc: OscillatorNode;
  subGain: GainNode;
  chugLfo: OscillatorNode;
  chugDepth: GainNode;
  boostOscA: OscillatorNode;
  boostOscB: OscillatorNode;
  boostFilter: BiquadFilterNode;
  boostGain: GainNode;
  chirpNoise: AudioBufferSourceNode;
  chirpFilter: BiquadFilterNode;
  chirpGain: GainNode;
}

export class SoundEngine {
  private settings: ParentSettings;
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;
  private sfxBus: GainNode | null = null;
  private voiceBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private musicTimerId: number | null = null;
  private musicSessionGain: GainNode | null = null;
  private currentMusicMode: MusicMode = 'menu';
  private musicShouldPlay = false;
  private finalStretchActive = false;
  private boostIntensityActive = false;
  private dramaSlowMoActive = false;
  private lastPassByWhooshTime = -10;
  private nextStepTime = 0;
  private currentStepIndex = 0;
  private musicSessionCounter = 0;

  // Continuous pedal-kart motion synth
  private kartRig: KartMotionRig | null = null;

  // 3-Tier Voice Pipeline state
  private readonly familyStore = new FamilyVoiceStore();
  private geminiBuffers = new Map<string, AudioBuffer>();
  private geminiRawClips = new Map<string, ArrayBuffer>();
  private familyBuffers = new Map<string, AudioBuffer>();
  private familyBlobs = new Map<string, Blob>();
  private manifestLoadStarted = false;
  private manifestDecodeInFlight = false;
  private manifestReadyPromise: Promise<void> | null = null;
  private decodingPromises = new Map<string, Promise<AudioBuffer | undefined>>();
  private activeVoiceSources = new Set<AudioBufferSourceNode>();

  private preferredVoice: SpeechSynthesisVoice | null = null;
  private britishFemaleVoices: SpeechSynthesisVoice[] = [];
  private britishMaleVoices: SpeechSynthesisVoice[] = [];
  private otherFemaleVoices: SpeechSynthesisVoice[] = [];
  private otherMaleVoices: SpeechSynthesisVoice[] = [];
  private voicesBound = false;
  private speechUnlocked = false;
  private activeUtterances = new Set<SpeechSynthesisUtterance>();
  private speechGen = 0;
  private voiceSeqGen = 0;
  private voicePlaybackGen = 0;
  private speechDeferTimer: number | null = null;
  private followUpSpeechTimer: number | null = null;
  private speechDuckReleaseTimer: number | null = null;
  private speechDuckActive = false;
  private lastVoiceEvent: VoiceEventRecord | null = null;
  private readonly handleVoicesChanged = (): void => {
    this.selectPreferredVoice();
  };

  private disposed = false;
  private audioStateListeners = new Set<(blocked: boolean) => void>();

  constructor(settings: ParentSettings) {
    this.settings = { ...settings };
    this.bindSpeechVoices();
    void this.preloadVoiceManifest();
    void this.reloadFamilyVoices();
  }

  public isAudioBlocked(): boolean {
    if (this.disposed) return false;
    const anyAudioEnabled =
      this.settings.musicEnabled || this.settings.sfxEnabled || this.settings.voiceEnabled;
    if (!anyAudioEnabled) return false;
    return !this.ctx || this.ctx.state !== 'running';
  }

  public onAudioStateChange(listener: (blocked: boolean) => void): () => void {
    this.audioStateListeners.add(listener);
    listener(this.isAudioBlocked());
    return () => {
      this.audioStateListeners.delete(listener);
    };
  }

  private notifyAudioState(): void {
    const blocked = this.isAudioBlocked();
    for (const listener of this.audioStateListeners) {
      try {
        listener(blocked);
      } catch {
        // Ignore listener errors
      }
    }
  }

  public unlock(): void {
    if (this.disposed) return;

    this.unlockSpeechSynthesis();

    const ctx = this.ensureContext();
    if (!ctx) return;

    const onReady = (): void => {
      if (this.disposed) return;
      this.notifyAudioState();
      void this.preloadVoiceManifest();
      void this.decodePendingBuffers();
      if (this.musicShouldPlay && this.settings.musicEnabled && this.musicTimerId === null) {
        this.beginScheduler(this.currentMusicMode);
      }
    };

    // Prime Web Audio synchronously inside user gesture (critical for macOS/iOS Safari)
    this.playSilentUnlockTick(ctx);

    if (ctx.state !== 'running') {
      ctx
        .resume()
        .then(() => {
          this.playSilentUnlockTick(ctx);
          onReady();
        })
        .catch(() => {
          this.notifyAudioState();
        });
    } else {
      onReady();
    }
  }

  public playTestChime(): void {
    if (this.disposed) return;
    this.unlock();

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const fireChime = (): void => {
      if (this.disposed || !this.masterGain || ctx.state !== 'running') return;
      const dest = this.sfxBus ?? this.masterGain;
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((hz, idx) => {
        const t = now + idx * 0.065;
        this.playMarimbaNote(ctx, dest, hz, t, 0.36, 0.34);
        this.playGlockenspielNote(ctx, dest, hz * 2, t + 0.008, 0.32, 0.16);
      });
      if (this.settings.voiceEnabled) {
        this.playClip('cheer_hooray', 'Sound is ready! Let us race!', 'announcer', 'high');
      }
      this.notifyAudioState();
    };

    if (ctx.state === 'running') {
      fireChime();
    } else {
      ctx
        .resume()
        .then(() => fireChime())
        .catch(() => {
          this.notifyAudioState();
        });
    }
  }

  public updateSettings(settings: ParentSettings): void {
    if (this.disposed) return;
    const prevMusic = this.settings.musicEnabled;
    const prevVoice = this.settings.voiceEnabled;
    this.settings = { ...settings };

    if (!settings.musicEnabled && prevMusic) {
      this.teardownScheduler();
    } else if (settings.musicEnabled && !prevMusic && this.musicShouldPlay) {
      this.startMusic(this.currentMusicMode);
    }

    if (!settings.sfxEnabled) {
      this.silenceKartMotion();
    }

    if (!settings.voiceEnabled && prevVoice) {
      this.stopVoice();
    }

    this.notifyAudioState();
  }

  public startMusic(mode: MusicMode = 'menu'): void {
    if (this.disposed) return;

    const modeChanged = this.currentMusicMode !== mode;
    if (modeChanged) {
      this.finalStretchActive = false;
      this.boostIntensityActive = false;
    }
    this.currentMusicMode = mode;
    this.musicShouldPlay = true;

    if (!this.settings.musicEnabled) {
      this.teardownScheduler();
      return;
    }

    // Already playing this exact mode cleanly
    if (!modeChanged && this.musicTimerId !== null) {
      return;
    }

    // Wait for first user gesture before constructing AudioContext so browsers don't trap it in suspended state
    const ctx = this.ctx;
    if (!ctx) {
      this.notifyAudioState();
      return;
    }

    if (ctx.state !== 'running') {
      ctx
        .resume()
        .then(() => {
          this.notifyAudioState();
          if (!this.disposed && this.musicShouldPlay && this.settings.musicEnabled) {
            this.beginScheduler(this.currentMusicMode);
          }
        })
        .catch(() => {
          // Will start automatically when unlock() runs
        });
      return;
    }

    this.beginScheduler(mode);
  }

  public stopMusic(): void {
    this.musicShouldPlay = false;
    this.finalStretchActive = false;
    this.boostIntensityActive = false;
    this.teardownScheduler();
  }

  public setFinalStretch(active: boolean): void {
    if (this.disposed) return;
    if (this.finalStretchActive === active) return;
    this.finalStretchActive = active;

    if (
      active &&
      this.currentMusicMode === 'race' &&
      this.musicShouldPlay &&
      this.settings.musicEnabled
    ) {
      const ctx = this.getReadyContext();
      if (ctx && this.musicBus) {
        this.playFinalStretchStinger(ctx, this.musicBus);
      }
    }
  }

  public setDramaSlowMo(active: boolean): void {
    if (this.disposed) return;
    this.dramaSlowMoActive = active;

    const ctx = this.ctx;
    if (!ctx || !this.musicBus || !this.musicFilter) return;

    const now = ctx.currentTime;
    const targetGain = active
      ? 0.62 * 0.24
      : this.speechDuckActive
        ? 0.24
        : 0.62;
    const targetFreq = active ? 420 : 18000;
    const timeConst = active ? 0.08 : 0.14;

    this.musicBus.gain.cancelScheduledValues(now);
    this.musicBus.gain.setValueAtTime(this.musicBus.gain.value, now);
    this.musicBus.gain.setTargetAtTime(targetGain, now, timeConst);

    this.musicFilter.frequency.cancelScheduledValues(now);
    this.musicFilter.frequency.setValueAtTime(this.musicFilter.frequency.value, now);
    this.musicFilter.frequency.setTargetAtTime(targetFreq, now, timeConst);
  }

  public setBoostIntensity(active: boolean): void {
    if (this.disposed) return;
    this.boostIntensityActive = active;
  }

  public playPassByWhoosh(pan: number, intensity = 1.0): void {
    if (this.disposed || !this.settings.sfxEnabled) return;
    const ctx = this.getReadyContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;
    if (now - this.lastPassByWhooshTime < 0.42) return;
    this.lastPassByWhooshTime = now;

    const clampedIntensity = Math.max(0.3, Math.min(1.3, intensity));
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(2.0, now);
    filter.frequency.setValueAtTime(1550, now);
    filter.frequency.exponentialRampToValueAtTime(310, now + 0.36);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.26 * clampedIntensity, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

    noise.connect(filter);
    filter.connect(gain);
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-0.9, Math.min(0.9, pan)), now);
      gain.connect(panner);
      panner.connect(this.sfxBus);
    } else {
      gain.connect(this.sfxBus);
    }

    noise.start(now);
    noise.stop(now + 0.4);
  }

  public updateKartMotion(
    speedRatio: number,
    isAirborne: boolean,
    isBoosting: boolean,
    lateralSlip = 0
  ): void {
    if (this.disposed) return;
    if (!this.settings.sfxEnabled) {
      this.silenceKartMotion();
      return;
    }

    const ctx = this.ctx;
    if (!ctx || !this.sfxBus || ctx.state !== 'running') {
      return;
    }

    const rig = this.ensureKartMotionRig(ctx, this.sfxBus);
    const now = ctx.currentTime;
    const clampedSpeed = Math.max(0, Math.min(1.35, speedRatio));
    const isMoving = clampedSpeed >= 0.05;

    if (!isMoving) {
      rig.purrGain.gain.setTargetAtTime(0, now, 0.055);
      rig.harmonicGain.gain.setTargetAtTime(0, now, 0.055);
      rig.subGain.gain.setTargetAtTime(0, now, 0.055);
      rig.boostGain.gain.setTargetAtTime(0, now, 0.055);
      rig.chirpGain.gain.setTargetAtTime(0, now, 0.045);
      return;
    }

    // 3-layer harmonic pedal-kart engine: warm triangle fundamental + filtered sawtooth 2nd harmonic + gentle sub-octave rumble
    const airPitchLift = isAirborne ? 1.18 : 1.0;
    const airVolScale = isAirborne ? 0.56 : 1.0;
    const baseFreq = (48 + clampedSpeed * 46 + (isBoosting ? 18 : 0)) * airPitchLift;
    const chugHz = 5.5 + clampedSpeed * 8.5 + (isBoosting ? 3.0 : 0);
    const filterHz = 210 + clampedSpeed * 310 + (isBoosting ? 160 : 0);
    const targetPurr = (0.032 + Math.min(1, clampedSpeed) * 0.054) * airVolScale;

    rig.purrOsc.frequency.setTargetAtTime(baseFreq, now, 0.06);
    rig.chugLfo.frequency.setTargetAtTime(chugHz, now, 0.06);
    rig.purrFilter.frequency.setTargetAtTime(filterHz, now, 0.06);
    rig.purrGain.gain.setTargetAtTime(targetPurr, now, 0.06);

    // Layer 2: Soft sawtooth 2nd harmonic through dynamic lowpass
    const harmCutoff = 195 + clampedSpeed * 460 + (isBoosting ? 240 : 0);
    const targetHarm = (0.012 + Math.min(1, clampedSpeed) * 0.026 + (isBoosting ? 0.008 : 0)) * airVolScale;
    rig.harmonicOsc.frequency.setTargetAtTime(baseFreq * 2.0, now, 0.06);
    rig.harmonicFilter.frequency.setTargetAtTime(harmCutoff, now, 0.06);
    rig.harmonicGain.gain.setTargetAtTime(targetHarm, now, 0.06);

    // Layer 3: Gentle sub-octave warmth (softened while airborne)
    const targetSub = (0.018 + Math.min(1, clampedSpeed) * 0.026) * (isAirborne ? 0.35 : 1.0);
    rig.subOsc.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.06);
    rig.subGain.gain.setTargetAtTime(targetSub, now, 0.06);

    // Bandpass-filtered rubber tire chirp modulated smoothly by cornering lateralSlip (capped <= 0.045)
    const clampedSlip = Math.max(0, Math.min(1.5, lateralSlip));
    if (!isAirborne && clampedSpeed >= 0.14 && clampedSlip > 0.28) {
      const slipNorm = Math.min(1, (clampedSlip - 0.28) / 0.68);
      const chirpHz = 1120 + slipNorm * 680 + clampedSpeed * 160;
      const chirpVol = Math.min(0.045, slipNorm * 0.045);
      rig.chirpFilter.frequency.setTargetAtTime(chirpHz, now, 0.05);
      rig.chirpGain.gain.setTargetAtTime(chirpVol, now, 0.05);
    } else {
      rig.chirpGain.gain.setTargetAtTime(0, now, 0.045);
    }

    // Sparkling rainbow shimmer when boosting
    if (isBoosting) {
      const shimmerRoot = 523.25 + clampedSpeed * 130;
      rig.boostOscA.frequency.setTargetAtTime(shimmerRoot, now, 0.07);
      rig.boostOscB.frequency.setTargetAtTime(shimmerRoot * 1.498, now, 0.07);
      rig.boostFilter.frequency.setTargetAtTime(1600 + clampedSpeed * 900, now, 0.07);
      rig.boostGain.gain.setTargetAtTime(0.036, now, 0.06);
    } else {
      rig.boostGain.gain.setTargetAtTime(0, now, 0.06);
    }
  }

  public playCountNote(num: number): void {
    if (this.disposed || !this.settings.sfxEnabled) return;
    const ctx = this.getReadyContext();
    if (!ctx || !this.sfxBus) return;

    const clamped = Math.max(1, Math.min(20, Math.round(num)));
    const freq = C_MAJOR_SCALE_HZ[clamped - 1] ?? C_MAJOR_SCALE_HZ[0];
    const now = ctx.currentTime;

    // Warm marimba body + resonant sub-octave anchor on 11..20 (never shrill dog-whistles)
    const highNoteScale = clamped > 10 ? 0.75 : 1.0;
    this.playMarimbaNote(ctx, this.sfxBus, freq, now, 0.42, 0.28 * highNoteScale);

    if (clamped > 10) {
      this.playMarimbaNote(
        ctx,
        this.sfxBus,
        freq * 0.5,
        now + 0.008,
        0.44,
        0.18
      );
    } else {
      this.playGlockenspielNote(
        ctx,
        this.sfxBus,
        freq * 2,
        now + 0.008,
        0.38,
        0.16 * highNoteScale
      );
    }

    const fifthFreq = freq * 1.5 <= 2200 ? freq * 1.5 : freq * 0.75;
    this.playGlockenspielNote(
      ctx,
      this.sfxBus,
      fifthFreq,
      now + 0.014,
      0.28,
      0.08 * highNoteScale
    );
  }

  public playDramaWhoosh(): void {
    if (this.disposed || !this.settings.sfxEnabled) return;
    const ctx = this.getReadyContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;

    // 1. Deep cinematic sub-bass bullet-time drop
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(145, now);
    sub.frequency.exponentialRampToValueAtTime(38, now + 0.48);

    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.36, now + 0.03);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.56);

    sub.connect(subGain);
    subGain.connect(this.sfxBus);
    sub.start(now);
    sub.stop(now + 0.58);

    // 2. Soft lowpass-swept air whoosh
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(1.8, now);
    filter.frequency.setValueAtTime(1800, now);
    filter.frequency.exponentialRampToValueAtTime(260, now + 0.45);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, now);
    noiseGain.gain.linearRampToValueAtTime(0.18, now + 0.06);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.sfxBus);
    noise.start(now);
    noise.stop(now + 0.5);

    // 3. Rising crystalline chime shimmer
    const chimes = [1046.5, 1318.51, 1567.98, 1975.53, 2349.32];
    chimes.forEach((hz, idx) => {
      const t = now + 0.04 + idx * 0.055;
      this.playGlockenspielNote(ctx, this.sfxBus!, hz, t, 0.46, 0.13);
    });
  }

  public playDramaReveal(): void {
    if (this.disposed || !this.settings.sfxEnabled) return;
    const ctx = this.getReadyContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;

    // 1. Punchy triumphant bass anchor (C3)
    const bass = ctx.createOscillator();
    const bassGain = ctx.createGain();
    bass.type = 'triangle';
    bass.frequency.setValueAtTime(130.81, now);
    bassGain.gain.setValueAtTime(0.001, now);
    bassGain.gain.linearRampToValueAtTime(0.32, now + 0.015);
    bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    bass.connect(bassGain);
    bassGain.connect(this.sfxBus);
    bass.start(now);
    bass.stop(now + 0.68);

    // 2. Radiant major-9th warm brass swell (C4, G4, E5, B5, D6)
    const brassChord = [261.63, 392.0, 659.25, 987.77, 1174.66];
    brassChord.forEach((hz, idx) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(hz, now);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(900, now);
      filter.frequency.exponentialRampToValueAtTime(3400, now + 0.08);
      filter.frequency.exponentialRampToValueAtTime(1600, now + 0.72);

      const peakVol = idx < 2 ? 0.12 : 0.09;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(peakVol, now + 0.025);
      gain.gain.setValueAtTime(peakVol * 0.85, now + 0.28);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.76);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxBus!);
      osc.start(now);
      osc.stop(now + 0.78);
    });

    // 3. Sparkling major-9th harp cascade
    const harp = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98, 2093.0];
    harp.forEach((hz, idx) => {
      const t = now + idx * 0.038;
      this.playGlockenspielNote(ctx, this.sfxBus!, hz, t, 0.56, 0.16);
    });
  }

  public playJump(): void {
    if (this.disposed || !this.settings.sfxEnabled) return;
    const ctx = this.getReadyContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const sub = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(590, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.2);

    sub.type = 'triangle';
    sub.frequency.setValueAtTime(480, now);
    sub.frequency.exponentialRampToValueAtTime(920, now + 0.15);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.25, now);

    osc.connect(gain);
    sub.connect(subGain);
    subGain.connect(gain);
    gain.connect(this.sfxBus);

    osc.start(now);
    sub.start(now);
    osc.stop(now + 0.24);
    sub.stop(now + 0.24);
  }

  public playBoost(): void {
    if (this.disposed || !this.settings.sfxEnabled) return;
    const ctx = this.getReadyContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;

    // 1. Filtered rainbow noise whoosh
    const noiseBuf = this.getNoiseBuffer(ctx);
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(2.6, now);
    filter.frequency.setValueAtTime(360, now);
    filter.frequency.exponentialRampToValueAtTime(3400, now + 0.38);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, now);
    noiseGain.gain.linearRampToValueAtTime(0.22, now + 0.07);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.sfxBus);
    noise.start(now);
    noise.stop(now + 0.46);

    // 2. Exhilarating rising rainbow chord sweep
    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    chord.forEach((hz, idx) => {
      const start = now + idx * 0.04;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(hz * 0.92, start);
      osc.frequency.exponentialRampToValueAtTime(hz * 1.12, start + 0.26);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.14, start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.34);

      osc.connect(gain);
      gain.connect(this.sfxBus!);
      osc.start(start);
      osc.stop(start + 0.36);
    });
  }

  public playBlobPickup(): void {
    if (this.disposed || !this.settings.sfxEnabled) return;
    const ctx = this.getReadyContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;
    // Bright happy coin/marimba double-chime (B5 -> E6)
    this.playGlockenspielNote(ctx, this.sfxBus, 987.77, now, 0.14, 0.24);
    this.playGlockenspielNote(ctx, this.sfxBus, 1318.51, now + 0.065, 0.26, 0.28);
  }

  public playBumpSubtract(): void {
    if (this.disposed || !this.settings.sfxEnabled) return;
    const ctx = this.getReadyContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;

    // 1. Silly non-scary cartoon bonk
    const bonk = ctx.createOscillator();
    const bonkGain = ctx.createGain();
    bonk.type = 'triangle';
    bonk.frequency.setValueAtTime(280, now);
    bonk.frequency.exponentialRampToValueAtTime(92, now + 0.16);

    bonkGain.gain.setValueAtTime(0.001, now);
    bonkGain.gain.linearRampToValueAtTime(0.32, now + 0.01);
    bonkGain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);

    bonk.connect(bonkGain);
    bonkGain.connect(this.sfxBus);
    bonk.start(now);
    bonk.stop(now + 0.21);

    // 2. Bouncy cartoon wheel-pop blip
    const pop = ctx.createOscillator();
    const popGain = ctx.createGain();
    pop.type = 'sine';
    pop.frequency.setValueAtTime(190, now + 0.09);
    pop.frequency.exponentialRampToValueAtTime(460, now + 0.18);

    popGain.gain.setValueAtTime(0.001, now + 0.09);
    popGain.gain.linearRampToValueAtTime(0.22, now + 0.105);
    popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    pop.connect(popGain);
    popGain.connect(this.sfxBus);
    pop.start(now + 0.09);
    pop.stop(now + 0.24);
  }

  public playCombineMagic(): void {
    if (this.disposed || !this.settings.sfxEnabled) return;
    const ctx = this.getReadyContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;
    // Radiant magical harp/bell ascending arpeggio
    const arp = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51, 1567.98];
    arp.forEach((hz, i) => {
      const t = now + i * 0.052;
      this.playGlockenspielNote(ctx, this.sfxBus!, hz, t, 0.42, 0.18);
    });
  }

  public playMudSplash(): void {
    if (this.disposed || !this.settings.sfxEnabled) return;
    const ctx = this.getReadyContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;

    // 1. Squishy comical lowpass noise splat
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(3.2, now);
    filter.frequency.setValueAtTime(1600, now);
    filter.frequency.exponentialRampToValueAtTime(240, now + 0.24);

    const splatGain = ctx.createGain();
    splatGain.gain.setValueAtTime(0.001, now);
    splatGain.gain.linearRampToValueAtTime(0.3, now + 0.015);
    splatGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

    noise.connect(filter);
    filter.connect(splatGain);
    splatGain.connect(this.sfxBus);
    noise.start(now);
    noise.stop(now + 0.28);

    // 2. Three bubbly rising sine bloop pops
    const bloops = [
      { delay: 0.03, f0: 210, f1: 480, dur: 0.09 },
      { delay: 0.1, f0: 270, f1: 620, dur: 0.09 },
      { delay: 0.17, f0: 340, f1: 790, dur: 0.1 },
    ];
    bloops.forEach((b) => {
      const t = now + b.delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(b.f0, t);
      osc.frequency.exponentialRampToValueAtTime(b.f1, t + b.dur);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.2, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + b.dur + 0.015);

      osc.connect(gain);
      gain.connect(this.sfxBus!);
      osc.start(t);
      osc.stop(t + b.dur + 0.03);
    });
  }

  public playCrowdCheer(): void {
    if (this.disposed || !this.settings.sfxEnabled) return;
    const ctx = this.getReadyContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;

    // 1. Warm bandpass-filtered stadium applause swell
    const applause = ctx.createBufferSource();
    applause.buffer = this.getNoiseBuffer(ctx);
    applause.loop = true;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1450, now);
    bp.Q.setValueAtTime(0.85, now);

    const warmth = ctx.createBiquadFilter();
    warmth.type = 'lowpass';
    warmth.frequency.setValueAtTime(3600, now);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.22, now + 0.18);
    env.gain.setValueAtTime(0.2, now + 0.55);
    env.gain.exponentialRampToValueAtTime(0.001, now + 1.15);

    applause.connect(bp);
    bp.connect(warmth);
    warmth.connect(env);
    env.connect(this.sfxBus);
    applause.start(now);
    applause.stop(now + 1.18);

    // 2. Joyful celebration whistle & chime sparkle
    const whistle = ctx.createOscillator();
    const wGain = ctx.createGain();
    whistle.type = 'sine';
    whistle.frequency.setValueAtTime(780, now + 0.08);
    whistle.frequency.exponentialRampToValueAtTime(1560, now + 0.28);
    whistle.frequency.exponentialRampToValueAtTime(1320, now + 0.36);

    wGain.gain.setValueAtTime(0.001, now + 0.08);
    wGain.gain.linearRampToValueAtTime(0.11, now + 0.13);
    wGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

    whistle.connect(wGain);
    wGain.connect(this.sfxBus);
    whistle.start(now + 0.08);
    whistle.stop(now + 0.44);

    const chimes = [1046.5, 1318.51, 1567.98];
    chimes.forEach((hz, idx) => {
      this.playGlockenspielNote(ctx, this.sfxBus!, hz, now + 0.14 + idx * 0.075, 0.35, 0.14);
    });
  }

  public playConeBonk(): void {
    if (this.disposed || !this.settings.sfxEnabled) return;
    const ctx = this.getReadyContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;

    // 1. Playful hollow rubber boink-pop
    const boink = ctx.createOscillator();
    const boinkGain = ctx.createGain();
    boink.type = 'sine';
    boink.frequency.setValueAtTime(210, now);
    boink.frequency.exponentialRampToValueAtTime(420, now + 0.055);
    boink.frequency.exponentialRampToValueAtTime(170, now + 0.17);

    boinkGain.gain.setValueAtTime(0.001, now);
    boinkGain.gain.linearRampToValueAtTime(0.24, now + 0.012);
    boinkGain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);

    boink.connect(boinkGain);
    boinkGain.connect(this.sfxBus);
    boink.start(now);
    boink.stop(now + 0.21);

    // 2. Crisp hollow plastic pop accent
    const pop = ctx.createOscillator();
    const popGain = ctx.createGain();
    pop.type = 'triangle';
    pop.frequency.setValueAtTime(360, now + 0.01);
    pop.frequency.exponentialRampToValueAtTime(135, now + 0.095);

    popGain.gain.setValueAtTime(0.001, now + 0.01);
    popGain.gain.linearRampToValueAtTime(0.16, now + 0.018);
    popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    pop.connect(popGain);
    popGain.connect(this.sfxBus);
    pop.start(now + 0.01);
    pop.stop(now + 0.13);
  }

  public playRampLaunch(): void {
    if (this.disposed || !this.settings.sfxEnabled) return;
    const ctx = this.getReadyContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;

    // 1. Chunky wooden plank thump
    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(175, now);
    thump.frequency.exponentialRampToValueAtTime(58, now + 0.11);

    thumpGain.gain.setValueAtTime(0.001, now);
    thumpGain.gain.linearRampToValueAtTime(0.32, now + 0.008);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

    thump.connect(thumpGain);
    thumpGain.connect(this.sfxBus);
    thump.start(now);
    thump.stop(now + 0.15);

    // 2. Soaring upward whoosh
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    noise.loop = true;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.setValueAtTime(2.0, now);
    bp.frequency.setValueAtTime(320, now + 0.02);
    bp.frequency.exponentialRampToValueAtTime(2900, now + 0.36);

    const whooshGain = ctx.createGain();
    whooshGain.gain.setValueAtTime(0.001, now + 0.02);
    whooshGain.gain.linearRampToValueAtTime(0.2, now + 0.08);
    whooshGain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

    noise.connect(bp);
    bp.connect(whooshGain);
    whooshGain.connect(this.sfxBus);
    noise.start(now + 0.02);
    noise.stop(now + 0.42);

    // 3. Sparkle launch chime
    const sparkle = [783.99, 987.77, 1174.66, 1567.98];
    sparkle.forEach((hz, idx) => {
      this.playGlockenspielNote(ctx, this.sfxBus!, hz, now + 0.04 + idx * 0.045, 0.3, 0.15);
    });
  }

  public playCountdownBeep(go: boolean): void {
    if (this.disposed || !this.settings.sfxEnabled) return;
    const ctx = this.getReadyContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;

    if (!go) {
      // Crisp Mario-Kart 3-2-1 medium tone (G4 + subtle G5)
      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const gain = ctx.createGain();
      const overGain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(392.0, now);

      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(783.99, now);
      overGain.gain.setValueAtTime(0.3, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.28, now + 0.012);
      gain.gain.setValueAtTime(0.26, now + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

      osc.connect(gain);
      overtone.connect(overGain);
      overGain.connect(gain);
      gain.connect(this.sfxBus);

      osc.start(now);
      overtone.start(now);
      osc.stop(now + 0.28);
      overtone.stop(now + 0.28);
    } else {
      // Bright triumphant double-tone for GO!
      const notes = [
        { hz: 783.99, delay: 0, dur: 0.14 },
        { hz: 1046.5, delay: 0.06, dur: 0.48 },
        { hz: 1318.51, delay: 0.06, dur: 0.48 },
      ];
      notes.forEach(({ hz, delay, dur }) => {
        const t = now + delay;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(hz, t);

        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.26, t + 0.015);
        gain.gain.setValueAtTime(0.22, t + dur * 0.55);
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

        osc.connect(gain);
        gain.connect(this.sfxBus!);
        osc.start(t);
        osc.stop(t + dur + 0.02);
      });
    }
  }

  public playFinishFanfare(): void {
    if (this.disposed || !this.settings.sfxEnabled) return;
    const ctx = this.getReadyContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;
    // Joyful celebratory finish melody: C5 E5 G5 C6 (bounce) G5 C6! + sparkle chord
    const melody: Array<{ hz: number; t: number; dur: number; vol: number }> = [
      { hz: 523.25, t: 0.0, dur: 0.13, vol: 0.24 },
      { hz: 659.25, t: 0.1, dur: 0.13, vol: 0.24 },
      { hz: 783.99, t: 0.2, dur: 0.13, vol: 0.25 },
      { hz: 1046.5, t: 0.3, dur: 0.22, vol: 0.28 },
      { hz: 783.99, t: 0.48, dur: 0.12, vol: 0.23 },
      { hz: 1046.5, t: 0.6, dur: 0.55, vol: 0.3 },
      { hz: 1318.51, t: 0.6, dur: 0.55, vol: 0.22 },
      { hz: 1567.98, t: 0.63, dur: 0.52, vol: 0.18 },
    ];

    melody.forEach((n) => {
      const start = now + n.t;
      this.playWarmLeadNote(ctx, this.sfxBus!, n.hz, start, n.dur, n.vol);
      this.playGlockenspielNote(ctx, this.sfxBus!, n.hz * 2, start, n.dur * 0.7, n.vol * 0.25);
    });
  }

  public playUiClick(): void {
    if (this.disposed || !this.settings.sfxEnabled) return;
    const ctx = this.getReadyContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(540, now);
    osc.frequency.exponentialRampToValueAtTime(840, now + 0.045);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

    osc.connect(gain);
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  public playSneeze(): void {
    if (this.disposed || !this.settings.sfxEnabled) return;
    const ctx = this.getReadyContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;

    // 1. "Ah..." comedic rising inhale tone
    const inhale = ctx.createOscillator();
    const inhaleGain = ctx.createGain();
    inhale.type = 'triangle';
    inhale.frequency.setValueAtTime(340, now);
    inhale.frequency.exponentialRampToValueAtTime(580, now + 0.14);

    inhaleGain.gain.setValueAtTime(0.001, now);
    inhaleGain.gain.linearRampToValueAtTime(0.16, now + 0.04);
    inhaleGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    inhale.connect(inhaleGain);
    inhaleGain.connect(this.sfxBus);
    inhale.start(now);
    inhale.stop(now + 0.16);

    // 2. "CHOO!" filter-swept playful burst
    const chooTime = now + 0.18;
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(2.2, chooTime);
    filter.frequency.setValueAtTime(3200, chooTime);
    filter.frequency.exponentialRampToValueAtTime(750, chooTime + 0.22);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, chooTime);
    noiseGain.gain.linearRampToValueAtTime(0.34, chooTime + 0.018);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, chooTime + 0.25);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.sfxBus);
    noise.start(chooTime);
    noise.stop(chooTime + 0.26);

    // 3. Cute cartoon "oo!" pitch-drop squeak
    const squeak = ctx.createOscillator();
    const squeakGain = ctx.createGain();
    squeak.type = 'sine';
    squeak.frequency.setValueAtTime(760, chooTime);
    squeak.frequency.exponentialRampToValueAtTime(260, chooTime + 0.19);

    squeakGain.gain.setValueAtTime(0.001, chooTime);
    squeakGain.gain.linearRampToValueAtTime(0.18, chooTime + 0.015);
    squeakGain.gain.exponentialRampToValueAtTime(0.001, chooTime + 0.21);

    squeak.connect(squeakGain);
    squeakGain.connect(this.sfxBus);
    squeak.start(chooTime);
    squeak.stop(chooTime + 0.22);
  }

  // =========================================================================
  // 3-Tier Voice Pipeline
  // =========================================================================

  public async reloadFamilyVoices(): Promise<void> {
    if (this.disposed) return;
    try {
      const blobs = await this.familyStore.loadAllBlobs();
      if (this.disposed) return;

      this.familyBlobs = blobs;
      this.familyBuffers.clear();

      if (this.ctx) {
        await this.decodeFamilyBlobs(this.ctx);
      }
    } catch {
      // Never throw on storage/decode errors
    }
  }

  public getVoicePackStatus(): VoicePackStatus {
    const familyClipsCount = Math.max(this.familyBuffers.size, this.familyBlobs.size);
    const geminiClipsLoaded = Math.max(this.geminiBuffers.size, this.geminiRawClips.size);

    let activeTier: VoicePackStatus['activeTier'] = 'webspeech';
    if (this.settings.useFamilyVoice && familyClipsCount > 0) {
      activeTier = 'family';
    } else if (geminiClipsLoaded > 0) {
      activeTier = 'gemini';
    }

    return {
      geminiClipsLoaded,
      familyClipsCount,
      activeTier,
    };
  }

  public getLastVoiceEvent(): VoiceEventRecord | null {
    return this.lastVoiceEvent
      ? { ...this.lastVoiceEvent, clipIds: [...this.lastVoiceEvent.clipIds] }
      : null;
  }

  public stopVoice(): void {
    this.voiceSeqGen++;
    this.clearFollowUpSpeechTimer();
    this.stopActiveVoiceBuffers();
    this.cancelSpeech();
  }

  public hasClipAvailable(clipId: string): boolean {
    if (
      this.settings.useFamilyVoice &&
      (this.familyBuffers.has(clipId) || this.familyBlobs.has(clipId))
    ) {
      return true;
    }
    return this.geminiBuffers.has(clipId) || this.geminiRawClips.has(clipId);
  }

  private clearFollowUpSpeechTimer(): void {
    if (this.followUpSpeechTimer !== null) {
      window.clearTimeout(this.followUpSpeechTimer);
      this.followUpSpeechTimer = null;
    }
  }

  private recordVoiceEvent(
    clipIds: string[],
    speaker: VoiceSpeakerId,
    text: string | undefined,
    usedStudioClip: boolean,
    voiceName?: string,
    pitch?: number,
    mode?: 'clip' | 'speech',
    kind?: 'prompt' | 'celebration' | 'hint' | 'catchphrase'
  ): void {
    const profile =
      CHARACTER_VOICE_PROFILES[speaker] ?? CHARACTER_VOICE_PROFILES.announcer;
    this.lastVoiceEvent = {
      clipIds: [...clipIds],
      speaker,
      text,
      usedStudioClip,
      webSpeechGender: profile.webSpeechGender,
      voiceName,
      pitch: pitch ?? profile.webSpeechPitch,
      timestamp: Date.now(),
      mode: mode ?? (usedStudioClip ? 'clip' : 'speech'),
      kind,
    };
  }

  private getCachedClipBuffer(clipId: string): AudioBuffer | undefined {
    return (
      (this.settings.useFamilyVoice ? this.familyBuffers.get(clipId) : undefined) ??
      this.geminiBuffers.get(clipId)
    );
  }

  private async resolveClipBuffer(clipId: string): Promise<AudioBuffer | undefined> {
    if (this.disposed) return undefined;
    const cached = this.getCachedClipBuffer(clipId);
    if (cached) return cached;

    if (
      !this.geminiRawClips.has(clipId) &&
      (!this.settings.useFamilyVoice || !this.familyBlobs.has(clipId)) &&
      this.manifestReadyPromise
    ) {
      await this.manifestReadyPromise;
    }

    const postWaitCached = this.getCachedClipBuffer(clipId);
    if (postWaitCached) return postWaitCached;

    const existingPromise = this.decodingPromises.get(clipId);
    if (existingPromise) return existingPromise;

    const decodePromise = (async (): Promise<AudioBuffer | undefined> => {
      const ctx = this.ensureContext();
      if (!ctx || this.disposed) return undefined;

      if (this.settings.useFamilyVoice) {
        const famBlob = this.familyBlobs.get(clipId);
        if (famBlob) {
          try {
            const arr = await famBlob.arrayBuffer();
            const decoded = await ctx.decodeAudioData(arr);
            if (!this.disposed) {
              this.familyBuffers.set(clipId, decoded);
            }
            return decoded;
          } catch {
            // Fall through to Gemini raw clip
          }
        }
      }

      const rawBuf = this.geminiRawClips.get(clipId);
      if (rawBuf) {
        try {
          const copy = rawBuf.slice(0);
          const decoded = await ctx.decodeAudioData(copy);
          if (!this.disposed) {
            this.geminiBuffers.set(clipId, decoded);
          }
          return decoded;
        } catch {
          return undefined;
        }
      }
      return undefined;
    })();

    this.decodingPromises.set(clipId, decodePromise);
    try {
      return await decodePromise;
    } finally {
      this.decodingPromises.delete(clipId);
    }
  }

  private isVoiceBusy(): boolean {
    return (
      this.activeVoiceSources.size > 0 ||
      this.activeUtterances.size > 0 ||
      this.speechDeferTimer !== null ||
      this.followUpSpeechTimer !== null
    );
  }

  public playClip(
    clipId: string,
    fallbackText?: string,
    speaker: VoiceSpeakerId = 'announcer',
    priority: 'high' | 'normal' = 'normal'
  ): void {
    if (this.disposed || !this.settings.voiceEnabled) return;

    if (priority === 'normal' && this.isVoiceBusy()) {
      return;
    }

    const seqGen = priority === 'high' ? ++this.voiceSeqGen : this.voiceSeqGen;
    if (priority === 'high') {
      this.clearFollowUpSpeechTimer();
      this.stopActiveVoiceBuffers();
      this.cancelSpeech();
    }

    const cached = this.getCachedClipBuffer(clipId);
    if (cached) {
      this.recordVoiceEvent([clipId], speaker, fallbackText, true);
      const played = this.playVoiceBufferSequence([cached], priority);
      if (!played && fallbackText && fallbackText.trim()) {
        this.speakWithCharacterProfileInternal(
          speaker,
          fallbackText,
          priority,
          false,
          [clipId]
        );
      }
      return;
    }

    if (this.hasClipAvailable(clipId)) {
      this.recordVoiceEvent([clipId], speaker, fallbackText, true);
    }
    void this.playClipAsync(clipId, fallbackText, speaker, priority, seqGen);
  }

  private async playClipAsync(
    clipId: string,
    fallbackText: string | undefined,
    speaker: VoiceSpeakerId,
    priority: 'high' | 'normal',
    seqGen: number
  ): Promise<void> {
    const buf = await this.resolveClipBuffer(clipId);
    if (this.disposed || !this.settings.voiceEnabled || seqGen !== this.voiceSeqGen) {
      return;
    }
    if (buf) {
      this.recordVoiceEvent([clipId], speaker, fallbackText, true);
      const played = this.playVoiceBufferSequence([buf], priority);
      if (!played && fallbackText && fallbackText.trim()) {
        this.speakWithCharacterProfileInternal(
          speaker,
          fallbackText,
          priority,
          false,
          [clipId]
        );
      }
      return;
    }
    if (fallbackText && fallbackText.trim()) {
      this.speakWithCharacterProfileInternal(
        speaker,
        fallbackText,
        priority,
        false
      );
    }
  }

  public playClipSequence(
    clipIds: string[],
    fallbackText?: string,
    speaker: VoiceSpeakerId = 'announcer',
    priority: 'high' | 'normal' = 'high',
    overlapSec = 0.04
  ): void {
    if (this.disposed || !this.settings.voiceEnabled || clipIds.length === 0) return;

    if (priority === 'normal' && this.isVoiceBusy()) {
      return;
    }

    const seqGen = priority === 'high' ? ++this.voiceSeqGen : this.voiceSeqGen;
    if (priority === 'high') {
      this.clearFollowUpSpeechTimer();
      this.stopActiveVoiceBuffers();
      this.cancelSpeech();
    }

    const cachedBuffers: AudioBuffer[] = [];
    for (const id of clipIds) {
      const buf = this.getCachedClipBuffer(id);
      if (!buf) {
        cachedBuffers.length = 0;
        break;
      }
      cachedBuffers.push(buf);
    }

    if (cachedBuffers.length === clipIds.length) {
      this.recordVoiceEvent(clipIds, speaker, fallbackText, true);
      const played = this.playVoiceBufferSequence(cachedBuffers, priority, overlapSec);
      if (!played && fallbackText && fallbackText.trim()) {
        this.speakWithCharacterProfileInternal(
          speaker,
          fallbackText,
          priority,
          false,
          clipIds
        );
      }
      return;
    }

    if (clipIds.every((id) => this.hasClipAvailable(id))) {
      this.recordVoiceEvent(clipIds, speaker, fallbackText, true);
    }
    void this.playClipSequenceAsync(
      clipIds,
      fallbackText,
      speaker,
      priority,
      overlapSec,
      seqGen
    );
  }

  private async playClipSequenceAsync(
    clipIds: string[],
    fallbackText: string | undefined,
    speaker: VoiceSpeakerId,
    priority: 'high' | 'normal',
    overlapSec: number,
    seqGen: number
  ): Promise<void> {
    const resolved = await Promise.all(
      clipIds.map((id) => this.resolveClipBuffer(id))
    );
    if (this.disposed || !this.settings.voiceEnabled || seqGen !== this.voiceSeqGen) {
      return;
    }

    const readyBuffers = resolved.filter((b): b is AudioBuffer => Boolean(b));
    if (readyBuffers.length === clipIds.length) {
      this.recordVoiceEvent(clipIds, speaker, fallbackText, true);
      const played = this.playVoiceBufferSequence(
        readyBuffers,
        priority,
        overlapSec
      );
      if (!played && fallbackText && fallbackText.trim()) {
        this.speakWithCharacterProfileInternal(
          speaker,
          fallbackText,
          priority,
          false,
          clipIds
        );
      }
      return;
    }

    if (fallbackText && fallbackText.trim()) {
      this.speakWithCharacterProfileInternal(
        speaker,
        fallbackText,
        priority,
        false
      );
    }
  }

  public playClipThenSpeak(
    clipId: string,
    speaker: VoiceSpeakerId,
    text: string,
    priority: 'high' | 'normal' = 'high',
    clipSpokenText?: string
  ): void {
    if (this.disposed || !this.settings.voiceEnabled) return;

    if (priority === 'normal' && this.isVoiceBusy()) {
      return;
    }

    const seqGen = priority === 'high' ? ++this.voiceSeqGen : this.voiceSeqGen;
    if (priority === 'high') {
      this.clearFollowUpSpeechTimer();
      this.stopActiveVoiceBuffers();
      this.cancelSpeech();
    }

    const trimmedText = text.trim();
    const skipFollowUp =
      !trimmedText ||
      (clipSpokenText !== undefined &&
        clipSpokenText.trim().toLowerCase() === trimmedText.toLowerCase());

    if (this.hasClipAvailable(clipId)) {
      this.recordVoiceEvent([clipId], speaker, trimmedText, true);
    }

    const cached = this.getCachedClipBuffer(clipId);
    if (cached) {
      this.recordVoiceEvent([clipId], speaker, trimmedText, true);
      const played = this.playVoiceBufferSequence(
        [cached],
        priority,
        0,
        skipFollowUp
          ? undefined
          : () => {
              if (
                this.disposed ||
                !this.settings.voiceEnabled ||
                seqGen !== this.voiceSeqGen
              ) {
                return;
              }
              this.clearFollowUpSpeechTimer();
              this.followUpSpeechTimer = window.setTimeout(() => {
                this.followUpSpeechTimer = null;
                if (
                  this.disposed ||
                  !this.settings.voiceEnabled ||
                  seqGen !== this.voiceSeqGen
                ) {
                  return;
                }
                this.speakWithCharacterProfileInternal(
                  speaker,
                  trimmedText,
                  'high',
                  false,
                  [clipId]
                );
              }, 60);
            }
      );
      if (!played && trimmedText) {
        this.speakWithCharacterProfileInternal(
          speaker,
          trimmedText,
          priority,
          false,
          [clipId]
        );
      }
      return;
    }

    void this.playClipThenSpeakAsync(
      clipId,
      speaker,
      trimmedText,
      skipFollowUp,
      priority,
      seqGen
    );
  }

  private async playClipThenSpeakAsync(
    clipId: string,
    speaker: VoiceSpeakerId,
    trimmedText: string,
    skipFollowUp: boolean,
    priority: 'high' | 'normal',
    seqGen: number
  ): Promise<void> {
    const buf = await this.resolveClipBuffer(clipId);
    if (this.disposed || !this.settings.voiceEnabled || seqGen !== this.voiceSeqGen) {
      return;
    }

    if (buf) {
      this.recordVoiceEvent([clipId], speaker, trimmedText, true);
      const played = this.playVoiceBufferSequence(
        [buf],
        priority,
        0,
        skipFollowUp
          ? undefined
          : () => {
              if (
                this.disposed ||
                !this.settings.voiceEnabled ||
                seqGen !== this.voiceSeqGen
              ) {
                return;
              }
              this.clearFollowUpSpeechTimer();
              this.followUpSpeechTimer = window.setTimeout(() => {
                this.followUpSpeechTimer = null;
                if (
                  this.disposed ||
                  !this.settings.voiceEnabled ||
                  seqGen !== this.voiceSeqGen
                ) {
                  return;
                }
                this.speakWithCharacterProfileInternal(
                  speaker,
                  trimmedText,
                  'high',
                  false,
                  [clipId]
                );
              }, 60);
            }
      );
      if (!played && trimmedText) {
        this.speakWithCharacterProfileInternal(
          speaker,
          trimmedText,
          priority,
          false,
          [clipId]
        );
      }
      return;
    }

    if (trimmedText) {
      this.speakWithCharacterProfileInternal(speaker, trimmedText, priority, false);
    }
  }

  public playCharacterCatchphrase(
    id: NumberblockId,
    priority: 'high' | 'normal' = 'high'
  ): void {
    if (this.disposed || !this.settings.voiceEnabled) return;
    const spec = NUMBERBLOCK_SPECS[id];
    const clipId = `char_${id}_catchphrase`;
    if (id <= 10 || this.hasClipAvailable(clipId)) {
      this.playClip(clipId, spec.catchphrase, id, priority);
      return;
    }
    this.speakWithCharacterProfileInternal(
      id,
      spec.catchphrase,
      priority,
      true,
      undefined,
      'catchphrase'
    );
  }

  public speakCharacterPrompt(
    speaker: VoiceSpeakerId,
    text: string,
    priority: 'high' | 'normal' = 'high'
  ): void {
    if (this.disposed || !this.settings.voiceEnabled) return;
    const normalized = normalizeMathSpeech(text);
    if (!normalized) return;

    if (priority === 'normal' && this.isVoiceBusy()) {
      return;
    }

    if (priority === 'high') {
      this.voiceSeqGen++;
      this.clearFollowUpSpeechTimer();
      this.stopActiveVoiceBuffers();
      this.cancelSpeech();
    }

    this.speakWithCharacterProfileInternal(
      speaker,
      normalized,
      priority,
      false,
      [],
      'prompt'
    );
  }

  public speakCharacterCelebration(
    speaker: VoiceSpeakerId,
    text: string,
    priority: 'high' | 'normal' = 'high'
  ): void {
    if (this.disposed || !this.settings.voiceEnabled) return;
    const normalized = normalizeMathSpeech(text);
    if (!normalized) return;

    if (priority === 'normal' && this.isVoiceBusy()) {
      return;
    }

    if (priority === 'high') {
      this.voiceSeqGen++;
      this.clearFollowUpSpeechTimer();
      this.stopActiveVoiceBuffers();
      this.cancelSpeech();
    }

    this.speakWithCharacterProfileInternal(
      speaker,
      normalized,
      priority,
      false,
      [],
      'celebration'
    );
  }

  public speakCharacterHint(
    speaker: VoiceSpeakerId,
    text: string
  ): void {
    if (this.disposed || !this.settings.voiceEnabled) return;
    const normalized = normalizeMathSpeech(text);
    if (!normalized) return;

    this.voiceSeqGen++;
    this.clearFollowUpSpeechTimer();
    this.stopActiveVoiceBuffers();
    this.cancelSpeech();

    this.speakWithCharacterProfileInternal(
      speaker,
      normalized,
      'high',
      false,
      [],
      'hint'
    );
  }

  public playCharacterCelebration(
    speaker: VoiceSpeakerId,
    text: string,
    priority: 'high' | 'normal' = 'high'
  ): void {
    if (this.disposed || !this.settings.voiceEnabled) return;
    if (speaker === 1) {
      this.playClip('one_wins_trophy', text, 1, priority);
      return;
    }
    if (typeof speaker === 'number' && speaker >= 2 && speaker <= 10) {
      this.playClipSequence(
        [`num_${speaker}`, 'cheer_hooray'],
        text,
        speaker,
        priority,
        0.04
      );
      return;
    }
    if (typeof speaker === 'number' && speaker > 10) {
      this.playClipThenSpeak('cheer_hooray', speaker, text, priority);
      return;
    }
    this.playClip('cheer_hooray', text, speaker, priority);
  }

  public speakCharacter(
    speaker: VoiceSpeakerId,
    text: string,
    clipId?: string,
    priority: 'high' | 'normal' = 'normal'
  ): void {
    if (this.disposed || !this.settings.voiceEnabled) return;
    if (clipId) {
      this.playClip(clipId, text, speaker, priority);
      return;
    }
    this.speakWithCharacterProfileInternal(speaker, text, priority, true);
  }

  public speak(text: string, priority: 'high' | 'normal' = 'normal'): void {
    if (this.disposed || !this.settings.voiceEnabled) return;
    this.speakWithCharacterProfileInternal('announcer', text, priority, true);
  }

  public speakNumber(num: number, speaker?: VoiceSpeakerId): void {
    if (this.disposed) return;
    const clamped = Math.max(1, Math.min(20, Math.round(num))) as NumberblockId;
    this.playCountNote(clamped);
    this.playClip(
      `num_${clamped}`,
      `${NUMBER_WORDS[clamped]}!`,
      speaker ?? clamped,
      'high'
    );
  }

  public speakEquation(
    left: number,
    op: MathOperator,
    right: number,
    result: number
  ): void {
    if (this.disposed || !this.settings.voiceEnabled) return;

    const seqGen = ++this.voiceSeqGen;
    this.clearFollowUpSpeechTimer();
    this.stopActiveVoiceBuffers();
    this.cancelSpeech();

    const leftWord = this.numberToWord(left);
    const rightWord = this.numberToWord(right);
    const resultWord = this.numberToWord(result);
    const opWord =
      op === '+'
        ? 'plus'
        : op === '-'
          ? 'minus'
          : op === '×'
            ? 'times'
            : 'divided by';
    const fallbackText = `${leftWord}... ${opWord} ${rightWord}... equals ${resultWord}!`;

    // 1. Check iconic hero equation clip in Gemini/Family cache
    const heroClipId = getEquationClipId(left, op, right, result);
    const cachedHero = this.getCachedClipBuffer(heroClipId);
    if (cachedHero) {
      this.recordVoiceEvent([heroClipId], 'announcer', fallbackText, true);
      const played = this.playVoiceBufferSequence([cachedHero], 'high');
      if (!played) {
        this.speakWithCharacterProfileInternal(
          'announcer',
          fallbackText,
          'high',
          false,
          [heroClipId]
        );
      }
      return;
    }

    // 2. Check modular stitched clips (num_L + op + num_R + equals + num_Result)
    const opClipId =
      op === '+'
        ? 'op_plus'
        : op === '-'
          ? 'op_minus'
          : op === '×'
            ? 'op_times'
            : 'op_divided_by';
    const modularIds = [
      `num_${Math.round(left)}`,
      opClipId,
      `num_${Math.round(right)}`,
      'op_equals',
      `num_${Math.round(result)}`,
    ];
    const cachedModular: AudioBuffer[] = [];
    for (const id of modularIds) {
      const buf = this.getCachedClipBuffer(id);
      if (!buf) {
        cachedModular.length = 0;
        break;
      }
      cachedModular.push(buf);
    }

    if (cachedModular.length === modularIds.length) {
      this.recordVoiceEvent(modularIds, 'announcer', fallbackText, true);
      const played = this.playVoiceBufferSequence(cachedModular, 'high', 0.06);
      if (!played) {
        this.speakWithCharacterProfileInternal(
          'announcer',
          fallbackText,
          'high',
          false,
          modularIds
        );
      }
      return;
    }

    if (this.hasClipAvailable(heroClipId)) {
      this.recordVoiceEvent([heroClipId], 'announcer', fallbackText, true);
    } else if (modularIds.every((id) => this.hasClipAvailable(id))) {
      this.recordVoiceEvent(modularIds, 'announcer', fallbackText, true);
    }

    void this.speakEquationAsync(heroClipId, modularIds, fallbackText, seqGen);
  }

  private async speakEquationAsync(
    heroClipId: string,
    modularIds: string[],
    fallbackText: string,
    seqGen: number
  ): Promise<void> {
    const heroBuf = await this.resolveClipBuffer(heroClipId);
    if (this.disposed || !this.settings.voiceEnabled || seqGen !== this.voiceSeqGen) {
      return;
    }
    if (heroBuf) {
      this.recordVoiceEvent([heroClipId], 'announcer', fallbackText, true);
      const played = this.playVoiceBufferSequence([heroBuf], 'high');
      if (!played) {
        this.speakWithCharacterProfileInternal(
          'announcer',
          fallbackText,
          'high',
          false,
          [heroClipId]
        );
      }
      return;
    }

    const resolvedModular = await Promise.all(
      modularIds.map((id) => this.resolveClipBuffer(id))
    );
    if (this.disposed || !this.settings.voiceEnabled || seqGen !== this.voiceSeqGen) {
      return;
    }
    const readyModular = resolvedModular.filter((b): b is AudioBuffer => Boolean(b));
    if (readyModular.length === modularIds.length) {
      this.recordVoiceEvent(modularIds, 'announcer', fallbackText, true);
      const played = this.playVoiceBufferSequence(readyModular, 'high', 0.06);
      if (!played) {
        this.speakWithCharacterProfileInternal(
          'announcer',
          fallbackText,
          'high',
          false,
          modularIds
        );
      }
      return;
    }

    // 3. Cheerful announcer Web Speech fallback with crisp slow-mo friendly spacing
    this.speakWithCharacterProfileInternal(
      'announcer',
      fallbackText,
      'high',
      false
    );
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.voiceSeqGen++;
    this.musicShouldPlay = false;
    this.finalStretchActive = false;
    this.boostIntensityActive = false;
    this.teardownScheduler();
    this.teardownKartMotionRig();
    this.clearFollowUpSpeechTimer();
    this.stopActiveVoiceBuffers();
    this.cancelSpeech();
    this.unbindSpeechVoices();

    this.geminiBuffers.clear();
    this.geminiRawClips.clear();
    this.familyBuffers.clear();
    this.familyBlobs.clear();
    this.decodingPromises.clear();
    this.audioStateListeners.clear();

    if (this.ctx) {
      try {
        this.ctx.onstatechange = null;
        void this.ctx.close();
      } catch {
        // Ignore close errors
      }
      this.ctx = null;
    }

    this.masterGain = null;
    this.musicBus = null;
    this.musicFilter = null;
    this.sfxBus = null;
    this.voiceBus = null;
    this.noiseBuffer = null;
  }

  // =========================================================================
  // Internal Audio Context & Routing
  // =========================================================================

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    if (typeof window === 'undefined') return null;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

    if (!AudioCtx) return null;

    try {
      const ctx = new AudioCtx();
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-12, ctx.currentTime);
      compressor.knee.setValueAtTime(16, ctx.currentTime);
      compressor.ratio.setValueAtTime(3.5, ctx.currentTime);
      compressor.attack.setValueAtTime(0.005, ctx.currentTime);
      compressor.release.setValueAtTime(0.15, ctx.currentTime);

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.95, ctx.currentTime);

      const musicBus = ctx.createGain();
      musicBus.gain.setValueAtTime(
        this.dramaSlowMoActive
          ? 0.62 * 0.24
          : this.speechDuckActive
            ? 0.24
            : 0.62,
        ctx.currentTime
      );

      const musicFilter = ctx.createBiquadFilter();
      musicFilter.type = 'lowpass';
      musicFilter.frequency.setValueAtTime(
        this.dramaSlowMoActive ? 420 : 18000,
        ctx.currentTime
      );
      musicFilter.Q.setValueAtTime(0.85, ctx.currentTime);

      const sfxBus = ctx.createGain();
      sfxBus.gain.setValueAtTime(0.95, ctx.currentTime);

      const voiceBus = ctx.createGain();
      voiceBus.gain.setValueAtTime(1.18, ctx.currentTime);

      musicBus.connect(musicFilter);
      musicFilter.connect(masterGain);
      sfxBus.connect(masterGain);
      voiceBus.connect(masterGain);
      masterGain.connect(compressor);
      compressor.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = masterGain;
      this.musicBus = musicBus;
      this.musicFilter = musicFilter;
      this.sfxBus = sfxBus;
      this.voiceBus = voiceBus;

      ctx.onstatechange = (): void => {
        if (this.disposed) return;
        this.notifyAudioState();
        if (
          ctx.state === 'running' &&
          this.musicShouldPlay &&
          this.settings.musicEnabled &&
          this.musicTimerId === null
        ) {
          this.beginScheduler(this.currentMusicMode);
        }
      };

      void this.decodePendingBuffers();
      this.notifyAudioState();
      return ctx;
    } catch {
      return null;
    }
  }

  private getReadyContext(): AudioContext | null {
    const ctx = this.ensureContext();
    if (!ctx) return null;
    if (ctx.state !== 'running') {
      ctx.resume().catch(() => {
        // Will resume on next user gesture
      });
      return null;
    }
    return ctx;
  }

  private playSilentUnlockTick(ctx: AudioContext): void {
    try {
      const buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start(0);
    } catch {
      // Ignore
    }
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer) return this.noiseBuffer;
    const length = Math.floor(ctx.sampleRate * 1.0);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  // =========================================================================
  // Continuous Pedal-Kart Motion Rig
  // =========================================================================

  private ensureKartMotionRig(ctx: AudioContext, dest: AudioNode): KartMotionRig {
    if (this.kartRig) return this.kartRig;

    const now = ctx.currentTime;

    // Layer 1: Warm triangle fundamental
    const purrOsc = ctx.createOscillator();
    purrOsc.type = 'triangle';
    purrOsc.frequency.setValueAtTime(52, now);

    const purrFilter = ctx.createBiquadFilter();
    purrFilter.type = 'lowpass';
    purrFilter.frequency.setValueAtTime(220, now);
    purrFilter.Q.setValueAtTime(1.2, now);

    const purrGain = ctx.createGain();
    purrGain.gain.setValueAtTime(0, now);

    // Soft rhythmic pedal cadence LFO modulating filter frequency gently
    const chugLfo = ctx.createOscillator();
    chugLfo.type = 'sine';
    chugLfo.frequency.setValueAtTime(7, now);

    const chugDepth = ctx.createGain();
    chugDepth.gain.setValueAtTime(55, now);

    chugLfo.connect(chugDepth);
    chugDepth.connect(purrFilter.frequency);

    purrOsc.connect(purrFilter);
    purrFilter.connect(purrGain);
    purrGain.connect(dest);

    // Layer 2: Soft sawtooth 2nd harmonic filtered through dynamic lowpass
    const harmonicOsc = ctx.createOscillator();
    harmonicOsc.type = 'sawtooth';
    harmonicOsc.frequency.setValueAtTime(104, now);

    const harmonicFilter = ctx.createBiquadFilter();
    harmonicFilter.type = 'lowpass';
    harmonicFilter.frequency.setValueAtTime(240, now);
    harmonicFilter.Q.setValueAtTime(1.3, now);

    const harmonicGain = ctx.createGain();
    harmonicGain.gain.setValueAtTime(0, now);

    harmonicOsc.connect(harmonicFilter);
    harmonicFilter.connect(harmonicGain);
    harmonicGain.connect(dest);

    // Layer 3: Gentle sub-octave rumble
    const subOsc = ctx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(26, now);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0, now);

    subOsc.connect(subGain);
    subGain.connect(dest);

    // Boost shimmer layer (warm fifth harmonic)
    const boostOscA = ctx.createOscillator();
    boostOscA.type = 'sine';
    boostOscA.frequency.setValueAtTime(523.25, now);

    const boostOscB = ctx.createOscillator();
    boostOscB.type = 'triangle';
    boostOscB.frequency.setValueAtTime(783.99, now);

    const boostFilter = ctx.createBiquadFilter();
    boostFilter.type = 'bandpass';
    boostFilter.frequency.setValueAtTime(1800, now);
    boostFilter.Q.setValueAtTime(1.4, now);

    const boostGain = ctx.createGain();
    boostGain.gain.setValueAtTime(0, now);

    boostOscA.connect(boostFilter);
    boostOscB.connect(boostFilter);
    boostFilter.connect(boostGain);
    boostGain.connect(dest);

    // Bandpass-filtered rubber tire chirp noise channel
    const chirpNoise = ctx.createBufferSource();
    chirpNoise.buffer = this.getNoiseBuffer(ctx);
    chirpNoise.loop = true;

    const chirpFilter = ctx.createBiquadFilter();
    chirpFilter.type = 'bandpass';
    chirpFilter.frequency.setValueAtTime(1320, now);
    chirpFilter.Q.setValueAtTime(3.2, now);

    const chirpGain = ctx.createGain();
    chirpGain.gain.setValueAtTime(0, now);

    chirpNoise.connect(chirpFilter);
    chirpFilter.connect(chirpGain);
    chirpGain.connect(dest);

    purrOsc.start(now);
    harmonicOsc.start(now);
    subOsc.start(now);
    chugLfo.start(now);
    boostOscA.start(now);
    boostOscB.start(now);
    chirpNoise.start(now);

    this.kartRig = {
      purrOsc,
      purrFilter,
      purrGain,
      harmonicOsc,
      harmonicFilter,
      harmonicGain,
      subOsc,
      subGain,
      chugLfo,
      chugDepth,
      boostOscA,
      boostOscB,
      boostFilter,
      boostGain,
      chirpNoise,
      chirpFilter,
      chirpGain,
    };

    return this.kartRig;
  }

  private silenceKartMotion(): void {
    if (!this.kartRig || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      this.kartRig.purrGain.gain.setTargetAtTime(0, now, 0.04);
      this.kartRig.harmonicGain.gain.setTargetAtTime(0, now, 0.04);
      this.kartRig.subGain.gain.setTargetAtTime(0, now, 0.04);
      this.kartRig.boostGain.gain.setTargetAtTime(0, now, 0.04);
      this.kartRig.chirpGain.gain.setTargetAtTime(0, now, 0.04);
    } catch {
      // Ignore
    }
  }

  private teardownKartMotionRig(): void {
    if (!this.kartRig) return;
    const rig = this.kartRig;
    this.kartRig = null;
    const nodes: AudioNode[] = [
      rig.purrOsc,
      rig.purrFilter,
      rig.purrGain,
      rig.harmonicOsc,
      rig.harmonicFilter,
      rig.harmonicGain,
      rig.subOsc,
      rig.subGain,
      rig.chugLfo,
      rig.chugDepth,
      rig.boostOscA,
      rig.boostOscB,
      rig.boostFilter,
      rig.boostGain,
      rig.chirpNoise,
      rig.chirpFilter,
      rig.chirpGain,
    ];
    for (const node of nodes) {
      try {
        if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
          (node as OscillatorNode).stop();
        }
      } catch {
        // Ignore stop errors
      }
      try {
        node.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    }
  }

  // =========================================================================
  // Voice Buffer Loading, Decoding & Active Source Management
  // =========================================================================

  private preloadVoiceManifest(): Promise<void> {
    if (this.manifestReadyPromise) return this.manifestReadyPromise;
    this.manifestReadyPromise = this.preloadVoiceManifestInternal();
    return this.manifestReadyPromise;
  }

  private async preloadVoiceManifestInternal(): Promise<void> {
    if (this.manifestLoadStarted || this.disposed) return;
    if (typeof fetch !== 'function') return;
    this.manifestLoadStarted = true;

    try {
      const resp = await fetch('./audio/voices/manifest.json', {
        cache: 'no-cache',
      });
      if (!resp.ok) return;

      const text = await resp.text();
      if (!text.trim()) return;

      const manifest = JSON.parse(text) as Partial<GeneratedVoiceManifest>;
      if (!manifest || !manifest.clips || typeof manifest.clips !== 'object') {
        return;
      }

      const entries = Object.entries(manifest.clips).filter(
        (pair): pair is [string, string] =>
          typeof pair[0] === 'string' && typeof pair[1] === 'string' && pair[1].length > 0
      );
      if (entries.length === 0) return;

      await Promise.allSettled(
        entries.map(async ([clipId, rawPath]) => {
          if (this.disposed) return;
          const url = this.resolveManifestClipUrl(rawPath);
          const clipResp = await fetch(url);
          if (!clipResp.ok) return;
          const arrayBuf = await clipResp.arrayBuffer();
          if (this.disposed || arrayBuf.byteLength === 0) return;
          this.geminiRawClips.set(clipId, arrayBuf);
        })
      );

      if (this.ctx) {
        await this.decodePendingBuffers();
      }
    } catch {
      // Safe offline / empty manifest fallback: silently use Web Speech
    }
  }

  private resolveManifestClipUrl(rawPath: string): string {
    if (
      rawPath.startsWith('./') ||
      rawPath.startsWith('/') ||
      rawPath.startsWith('http://') ||
      rawPath.startsWith('https://')
    ) {
      return rawPath;
    }
    if (rawPath.startsWith('audio/')) {
      return `./${rawPath}`;
    }
    return `./audio/voices/${rawPath}`;
  }

  private async decodePendingBuffers(): Promise<void> {
    const ctx = this.ctx;
    if (!ctx || this.disposed || this.manifestDecodeInFlight) return;

    this.manifestDecodeInFlight = true;
    try {
      const pending = Array.from(this.geminiRawClips.entries()).filter(
        ([clipId]) => !this.geminiBuffers.has(clipId)
      );
      const CONCURRENCY = 8;
      for (let i = 0; i < pending.length; i += CONCURRENCY) {
        if (this.disposed) return;
        const batch = pending.slice(i, i + CONCURRENCY);
        await Promise.allSettled(
          batch.map(async ([clipId, rawBuf]) => {
            if (this.disposed || this.geminiBuffers.has(clipId)) return;
            try {
              // Copy buffer before decodeAudioData detaches it
              const copy = rawBuf.slice(0);
              const decoded = await ctx.decodeAudioData(copy);
              if (!this.disposed) {
                this.geminiBuffers.set(clipId, decoded);
              }
            } catch {
              // Skip invalid audio file cleanly
            }
          })
        );
      }

      await this.decodeFamilyBlobs(ctx);
    } finally {
      this.manifestDecodeInFlight = false;
    }
  }

  private async decodeFamilyBlobs(ctx: AudioContext): Promise<void> {
    for (const [clipId, blob] of this.familyBlobs.entries()) {
      if (this.disposed) return;
      if (this.familyBuffers.has(clipId)) continue;
      try {
        const arr = await blob.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arr);
        if (!this.disposed) {
          this.familyBuffers.set(clipId, decoded);
        }
      } catch {
        // Ignore corrupted/unsupported recording
      }
    }
  }

  private stopActiveVoiceBuffers(): void {
    this.voicePlaybackGen++;
    for (const src of this.activeVoiceSources) {
      try {
        src.onended = null;
        src.stop();
      } catch {
        // Ignore already-stopped nodes
      }
      try {
        src.disconnect();
      } catch {
        // Ignore
      }
    }
    this.activeVoiceSources.clear();
    this.setSpeechDuck(false);
  }

  private playVoiceBufferSequence(
    buffers: AudioBuffer[],
    priority: 'high' | 'normal',
    overlapSec = 0,
    onComplete?: () => void
  ): boolean {
    if (this.disposed || buffers.length === 0) return false;

    if (priority === 'high') {
      this.stopActiveVoiceBuffers();
      this.cancelSpeech();
    } else if (this.activeVoiceSources.size > 0) {
      // Never talk over an active voice clip on normal priority
      return false;
    }

    const ctx = this.getReadyContext();
    if (!ctx || !this.voiceBus) return false;

    const playbackGen = ++this.voicePlaybackGen;
    this.setSpeechDuck(true);

    let cursorTime = ctx.currentTime + 0.01;
    let remaining = buffers.length;
    let completed = false;

    for (let i = 0; i < buffers.length; i++) {
      const buffer = buffers[i];
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(this.voiceBus);

      this.activeVoiceSources.add(src);
      src.onended = () => {
        this.activeVoiceSources.delete(src);
        try {
          src.disconnect();
        } catch {
          // Ignore
        }
        remaining--;
        if (!completed && remaining <= 0) {
          completed = true;
          if (!this.disposed && playbackGen === this.voicePlaybackGen) {
            this.setSpeechDuck(false);
            onComplete?.();
          }
        }
      };

      src.start(cursorTime);
      const stepAdvance =
        i < buffers.length - 1
          ? Math.max(0.1, buffer.duration - overlapSec)
          : buffer.duration;
      cursorTime += stepAdvance;
    }
    return true;
  }

  // =========================================================================
  // Procedural Music Lookahead Scheduler
  // =========================================================================

  private beginScheduler(mode: MusicMode): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus || this.disposed) return;

    this.teardownScheduler();

    const sessionId = ++this.musicSessionCounter;
    const sessionGain = ctx.createGain();
    sessionGain.gain.setValueAtTime(0.001, ctx.currentTime);
    sessionGain.gain.linearRampToValueAtTime(1.0, ctx.currentTime + 0.08);
    sessionGain.connect(this.musicBus);
    this.musicSessionGain = sessionGain;

    this.currentStepIndex = 0;
    this.nextStepTime = ctx.currentTime + 0.04;

    const pattern = PATTERNS[mode];
    const scheduleAheadTime = 0.26;

    const tick = (): void => {
      if (
        this.disposed ||
        sessionId !== this.musicSessionCounter ||
        !this.ctx ||
        !this.musicSessionGain ||
        !this.settings.musicEnabled ||
        !this.musicShouldPlay
      ) {
        return;
      }

      if (this.ctx.state !== 'running') {
        return;
      }

      // Catch up gracefully if tab was backgrounded
      if (this.nextStepTime < this.ctx.currentTime - 0.25) {
        this.nextStepTime = this.ctx.currentTime + 0.03;
      }

      const isFinal = mode === 'race' && this.finalStretchActive;
      const tempoMult = isFinal ? 1.12 : 1.0;
      const semitoneShift = isFinal ? 1 : 0;
      const secondsPerStep = 60 / (pattern.bpm * tempoMult) / pattern.stepsPerBeat;

      while (this.nextStepTime < this.ctx.currentTime + scheduleAheadTime) {
        const step = pattern.steps[this.currentStepIndex % pattern.steps.length];
        this.scheduleMusicStep(
          this.ctx,
          this.musicSessionGain,
          step,
          this.nextStepTime,
          secondsPerStep,
          mode,
          semitoneShift
        );
        this.nextStepTime += secondsPerStep;
        this.currentStepIndex = (this.currentStepIndex + 1) % pattern.steps.length;
      }
    };

    tick();
    this.musicTimerId = window.setInterval(tick, 25);
  }

  private teardownScheduler(): void {
    this.musicSessionCounter++;

    if (this.musicTimerId !== null) {
      window.clearInterval(this.musicTimerId);
      this.musicTimerId = null;
    }

    if (this.musicSessionGain && this.ctx) {
      const oldGain = this.musicSessionGain;
      this.musicSessionGain = null;
      try {
        const now = this.ctx.currentTime;
        oldGain.gain.cancelScheduledValues(now);
        oldGain.gain.setValueAtTime(oldGain.gain.value, now);
        oldGain.gain.linearRampToValueAtTime(0.0001, now + 0.06);
        window.setTimeout(() => {
          try {
            oldGain.disconnect();
          } catch {
            // Ignore
          }
        }, 90);
      } catch {
        // Ignore
      }
    }
  }

  private scheduleMusicStep(
    ctx: AudioContext,
    dest: AudioNode,
    step: StepNote,
    time: number,
    stepDur: number,
    mode: MusicMode,
    semitoneShift = 0
  ): void {
    const accentMult = step.accent ? 1.18 : 1.0;

    if (step.lead !== undefined) {
      const hz = midiToHz(step.lead + semitoneShift);
      if (mode === 'race') {
        this.playMarimbaNote(ctx, dest, hz, time, stepDur * 1.15, 0.24 * accentMult);
        if (this.boostIntensityActive) {
          this.playGlockenspielNote(ctx, dest, hz * 2, time, stepDur * 0.9, 0.13 * accentMult);
        }
      } else if (mode === 'podium') {
        this.playGlockenspielNote(ctx, dest, hz, time, stepDur * 1.5, 0.2 * accentMult);
      } else {
        this.playMarimbaNote(ctx, dest, hz, time, stepDur * 1.35, 0.22 * accentMult);
      }
    }

    if (step.harmony !== undefined) {
      const hz = midiToHz(step.harmony + semitoneShift);
      this.playWarmLeadNote(ctx, dest, hz, time, stepDur * 1.25, 0.11 * accentMult);
    }

    if (step.bass !== undefined) {
      const hz = midiToHz(step.bass + semitoneShift);
      this.playBouncyBassNote(ctx, dest, hz, time, stepDur * 0.9, 0.26);
    }

    if (step.kick) {
      this.playSoftKick(ctx, dest, time, mode === 'race' ? 0.26 : 0.18);
    }

    if (step.shaker) {
      const shakerBoost = mode === 'race' && this.boostIntensityActive ? 1.32 : 1.0;
      this.playGentleShaker(ctx, dest, time, (mode === 'race' ? 0.085 : 0.055) * shakerBoost);
    }
  }

  private playFinalStretchStinger(ctx: AudioContext, dest: AudioNode): void {
    const now = ctx.currentTime;
    // Brief 3-note upbeat final-stretch stinger (G5 -> A5 -> Db6 to match +1 semitone key!)
    const stinger = [
      { hz: midiToHz(N.G5), delay: 0.0, dur: 0.11 },
      { hz: midiToHz(N.A5), delay: 0.09, dur: 0.11 },
      { hz: midiToHz(N.C6 + 1), delay: 0.18, dur: 0.34 },
    ];
    stinger.forEach((n) => {
      const t = now + n.delay;
      this.playWarmLeadNote(ctx, dest, n.hz, t, n.dur, 0.34);
      this.playGlockenspielNote(ctx, dest, n.hz * 2, t, n.dur * 0.85, 0.16);
    });
  }

  // =========================================================================
  // Instrument Voice Primitives
  // =========================================================================

  private playMarimbaNote(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    time: number,
    dur: number,
    volume: number
  ): void {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);

    const overtoneFreq = freq * 4;
    let overtone: OscillatorNode | null = null;
    if (overtoneFreq <= 3400) {
      overtone = ctx.createOscillator();
      const overGain = ctx.createGain();
      overtone.type = 'sine';
      overtone.frequency.setValueAtTime(overtoneFreq, time); // bright wooden marimba strike
      overGain.gain.setValueAtTime(0.16, time);
      overGain.gain.exponentialRampToValueAtTime(0.005, time + 0.045);
      overtone.connect(overGain);
      overGain.connect(filter);
    }

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(freq * 5, 3400), time);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, time + Math.max(0.08, dur));

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    osc.start(time);
    osc.stop(time + dur + 0.03);
    if (overtone) {
      overtone.start(time);
      overtone.stop(time + 0.06);
    }
  }

  private playGlockenspielNote(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    time: number,
    dur: number,
    volume: number
  ): void {
    const fundamental = ctx.createOscillator();
    const master = ctx.createGain();

    fundamental.type = 'sine';
    fundamental.frequency.setValueAtTime(freq, time);

    master.gain.setValueAtTime(0.001, time);
    master.gain.linearRampToValueAtTime(volume, time + 0.005);
    master.gain.exponentialRampToValueAtTime(0.001, time + dur);

    fundamental.connect(master);

    const stopAt = time + dur + 0.03;
    const harmonicFreq = freq * 2;
    let harmonic: OscillatorNode | null = null;
    if (harmonicFreq <= 3400) {
      harmonic = ctx.createOscillator();
      const harmGain = ctx.createGain();
      harmonic.type = 'sine';
      harmonic.frequency.setValueAtTime(harmonicFreq, time);
      harmGain.gain.setValueAtTime(0.28, time);
      harmGain.gain.exponentialRampToValueAtTime(0.01, time + dur * 0.65);
      harmonic.connect(harmGain);
      harmGain.connect(master);
    }

    const shimmerFreq = freq * 3.01;
    let shimmer: OscillatorNode | null = null;
    if (shimmerFreq <= 3400) {
      shimmer = ctx.createOscillator();
      const shimGain = ctx.createGain();
      shimmer.type = 'sine';
      shimmer.frequency.setValueAtTime(shimmerFreq, time);
      shimGain.gain.setValueAtTime(0.12, time);
      shimGain.gain.exponentialRampToValueAtTime(0.001, time + Math.min(0.12, dur * 0.4));
      shimmer.connect(shimGain);
      shimGain.connect(master);
    }

    master.connect(dest);

    fundamental.start(time);
    fundamental.stop(stopAt);
    if (harmonic) {
      harmonic.start(time);
      harmonic.stop(stopAt);
    }
    if (shimmer) {
      shimmer.start(time);
      shimmer.stop(stopAt);
    }
  }

  private playWarmLeadNote(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    time: number,
    dur: number,
    volume: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(time);
    osc.stop(time + dur + 0.03);
  }

  private playBouncyBassNote(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    time: number,
    dur: number,
    volume: number
  ): void {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(freq * 3.5, time);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, time + Math.max(0.08, dur));

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    osc.start(time);
    osc.stop(time + dur + 0.03);
  }

  private playSoftKick(
    ctx: AudioContext,
    dest: AudioNode,
    time: number,
    volume: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(135, time);
    osc.frequency.exponentialRampToValueAtTime(52, time + 0.085);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.11);

    osc.connect(gain);
    gain.connect(dest);

    osc.start(time);
    osc.stop(time + 0.13);
  }

  private playGentleShaker(
    ctx: AudioContext,
    dest: AudioNode,
    time: number,
    volume: number
  ): void {
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(5200, time);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.045);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    noise.start(time);
    noise.stop(time + 0.055);
  }

  // =========================================================================
  // Expressive Character Web Speech API Helpers
  // =========================================================================

  private unlockSpeechSynthesis(): void {
    if (this.speechUnlocked || this.disposed) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (typeof SpeechSynthesisUtterance === 'undefined') return;

    this.speechUnlocked = true;
    try {
      const synth = window.speechSynthesis;
      const primer = new SpeechSynthesisUtterance(' ');
      primer.volume = 0;
      primer.rate = 2;
      primer.pitch = 1;
      this.activeUtterances.add(primer);
      const releasePrimer = (): void => {
        this.activeUtterances.delete(primer);
      };
      primer.onend = releasePrimer;
      primer.onerror = releasePrimer;
      if (synth.paused) {
        synth.resume();
      }
      synth.speak(primer);
      this.selectPreferredVoice();
    } catch {
      // Ignore if speechSynthesis is restricted
    }
  }

  private setSpeechDuck(active: boolean): void {
    if (this.speechDuckReleaseTimer !== null) {
      window.clearTimeout(this.speechDuckReleaseTimer);
      this.speechDuckReleaseTimer = null;
    }

    this.speechDuckActive = active;

    if (active && !this.disposed) {
      this.speechDuckReleaseTimer = window.setTimeout(() => {
        this.speechDuckReleaseTimer = null;
        this.activeUtterances.clear();
        this.setSpeechDuck(false);
      }, 4200);
    }

    const ctx = this.ctx;
    if (!ctx || !this.musicBus) return;

    try {
      const now = ctx.currentTime;
      if (active) {
        if (this.dramaSlowMoActive) return;
        this.musicBus.gain.cancelScheduledValues(now);
        this.musicBus.gain.setValueAtTime(this.musicBus.gain.value, now);
        this.musicBus.gain.setTargetAtTime(0.24, now, 0.06);
      } else {
        const targetGain = this.dramaSlowMoActive ? 0.62 * 0.24 : 0.62;
        this.musicBus.gain.cancelScheduledValues(now);
        this.musicBus.gain.setValueAtTime(this.musicBus.gain.value, now);
        this.musicBus.gain.setTargetAtTime(targetGain, now, 0.12);
      }
    } catch {
      // Ignore WebAudio scheduling errors during teardown
    }
  }

  private speakWithCharacterProfile(
    speaker: VoiceSpeakerId,
    text: string,
    priority: 'high' | 'normal'
  ): void {
    this.speakWithCharacterProfileInternal(speaker, text, priority, true);
  }

  private speakWithCharacterProfileInternal(
    speaker: VoiceSpeakerId,
    text: string,
    priority: 'high' | 'normal',
    bumpSeq: boolean,
    studioOverrideClipIds?: string[],
    eventKind?: VoiceEventRecord['kind']
  ): void {
    if (this.disposed || !this.settings.voiceEnabled) return;
    const normalized = normalizeMathSpeech(text);
    if (!normalized) return;

    const profile =
      CHARACTER_VOICE_PROFILES[speaker] ?? CHARACTER_VOICE_PROFILES.announcer;
    const isBusy =
      this.activeVoiceSources.size > 0 ||
      this.activeUtterances.size > 0 ||
      this.speechDeferTimer !== null ||
      this.followUpSpeechTimer !== null;

    if (priority === 'normal' && isBusy) {
      return;
    }

    if (bumpSeq) {
      this.voiceSeqGen++;
    }

    const activeSeq = this.voiceSeqGen;

    if (priority === 'high') {
      this.clearFollowUpSpeechTimer();
      this.stopActiveVoiceBuffers();
      this.cancelSpeech();
    }

    if (
      this.britishFemaleVoices.length === 0 &&
      this.britishMaleVoices.length === 0 &&
      this.otherFemaleVoices.length === 0 &&
      this.otherMaleVoices.length === 0 &&
      !this.preferredVoice
    ) {
      this.selectPreferredVoice();
    }

    const selection = this.selectVoiceForSpeaker(speaker);
    const selectedVoice = selection.voice ?? this.preferredVoice;
    let tunedPitch = profile.webSpeechPitch;
    if (profile.webSpeechGender === 'male' && selection.genderMatched === false) {
      tunedPitch = Math.max(0.55, profile.webSpeechPitch * 0.84);
    } else if (
      profile.webSpeechGender === 'female' &&
      selection.genderMatched === false
    ) {
      tunedPitch = Math.min(1.65, profile.webSpeechPitch * 1.16);
    }
    const clampedPitch = Math.max(0.5, Math.min(2.0, tunedPitch));
    const usedStudio = Boolean(studioOverrideClipIds && studioOverrideClipIds.length > 0);

    this.recordVoiceEvent(
      studioOverrideClipIds ?? [],
      speaker,
      normalized,
      usedStudio,
      selectedVoice?.name,
      clampedPitch,
      usedStudio ? 'clip' : 'speech',
      eventKind
    );

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (typeof SpeechSynthesisUtterance === 'undefined') return;

    try {
      const synth = window.speechSynthesis;

      if (this.speechDeferTimer !== null) {
        window.clearTimeout(this.speechDeferTimer);
        this.speechDeferTimer = null;
      }

      const gen = ++this.speechGen;
      if (priority === 'normal') {
        synth.cancel();
      }

      this.speechDeferTimer = window.setTimeout(() => {
        this.speechDeferTimer = null;
        if (
          this.disposed ||
          !this.settings.voiceEnabled ||
          gen !== this.speechGen ||
          activeSeq !== this.voiceSeqGen
        ) {
          return;
        }

        try {
          if (
            this.britishFemaleVoices.length === 0 &&
            this.britishMaleVoices.length === 0 &&
            this.otherFemaleVoices.length === 0 &&
            this.otherMaleVoices.length === 0 &&
            !this.preferredVoice
          ) {
            this.selectPreferredVoice();
          }

          const latestSel = this.selectVoiceForSpeaker(speaker);
          const voiceToUse = latestSel.voice ?? this.preferredVoice;
          let finalPitch = profile.webSpeechPitch;
          if (profile.webSpeechGender === 'male' && latestSel.genderMatched === false) {
            finalPitch = Math.max(0.55, profile.webSpeechPitch * 0.84);
          } else if (
            profile.webSpeechGender === 'female' &&
            latestSel.genderMatched === false
          ) {
            finalPitch = Math.min(1.65, profile.webSpeechPitch * 1.16);
          }

          const utterance = new SpeechSynthesisUtterance(normalized);

          if (voiceToUse) {
            utterance.voice = voiceToUse;
            utterance.lang = voiceToUse.lang;
          } else {
            utterance.lang = 'en-GB';
          }

          utterance.pitch = Math.max(0.5, Math.min(2.0, finalPitch));
          utterance.rate = Math.max(0.5, Math.min(2.0, profile.webSpeechRate));
          utterance.volume = 0.96;

          this.activeUtterances.add(utterance);

          const finish = (): void => {
            this.activeUtterances.delete(utterance);
            if (gen === this.speechGen) {
              this.setSpeechDuck(false);
            }
          };

          utterance.onstart = (): void => {
            if (this.disposed || gen !== this.speechGen) return;
            this.setSpeechDuck(true);
          };
          utterance.onend = finish;
          utterance.onerror = finish;

          if (synth.paused) {
            synth.resume();
          }
          synth.speak(utterance);
        } catch {
          this.setSpeechDuck(false);
        }
      }, 35);
    } catch {
      // Never throw if speechSynthesis is blocked or unavailable
    }
  }

  private bindSpeechVoices(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      this.selectPreferredVoice();
      if (!this.voicesBound && typeof window.speechSynthesis.addEventListener === 'function') {
        window.speechSynthesis.addEventListener('voiceschanged', this.handleVoicesChanged);
        this.voicesBound = true;
      }
    } catch {
      // Ignore if speechSynthesis is restricted
    }
  }

  private unbindSpeechVoices(): void {
    if (!this.voicesBound || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }
    try {
      if (typeof window.speechSynthesis.removeEventListener === 'function') {
        window.speechSynthesis.removeEventListener('voiceschanged', this.handleVoicesChanged);
      }
    } catch {
      // Ignore
    }
    this.voicesBound = false;
  }

  private classifyVoiceGender(voice: SpeechSynthesisVoice): 'female' | 'male' | 'unknown' {
    const n = voice.name.toLowerCase();
    const femaleHints = [
      'female',
      'woman',
      'girl',
      'martha',
      'serena',
      'kate',
      'libby',
      'sonia',
      'maisie',
      'hazel',
      'susan',
      'stephanie',
      'fiona',
      'moira',
      'samantha',
      'victoria',
      'karen',
      'tessa',
      'ava',
      'allison',
      'zoe',
      'nicky',
      'kathy',
      'princess',
      'zira',
      'aria',
      'jenny',
      'ana',
      'emma',
      'clara',
      'amy',
      'joanna',
      'kendra',
      'kimberly',
      'salli',
      'ivy',
      'olivia',
      'alice',
      'shelley',
      'sandy',
      'ellen',
      'catherine',
    ];
    for (const hint of femaleHints) {
      if (n.includes(hint)) return 'female';
    }
    if (/\ben\+f/.test(n)) return 'female';

    const maleHints = [
      'daniel',
      'arthur',
      'oliver',
      'ryan',
      'alfie',
      'thomas',
      'george',
      'william',
      'graham',
      'malcolm',
      'alex',
      'fred',
      'ralph',
      'junior',
      'bruce',
      'david',
      'mark',
      'guy',
      'christopher',
      'eric',
      'davis',
      'jason',
      'tony',
      'steffan',
      'andrew',
      'brian',
      'roger',
      'matthew',
      'justin',
      'joey',
      'russell',
      'eddy',
      'reed',
      'grandpa',
      'rocko',
      'albert',
      'harry',
      'jack',
      'rishi',
      'lee',
    ];
    if (/\bmale\b/.test(n) || /\bman\b/.test(n) || /\bboy\b/.test(n) || /\ben\+m/.test(n)) {
      return 'male';
    }
    for (const hint of maleHints) {
      if (n.includes(hint)) return 'male';
    }
    return 'unknown';
  }

  private sortVoicePool(
    pool: SpeechSynthesisVoice[],
    preferredOrder: string[]
  ): SpeechSynthesisVoice[] {
    return [...pool].sort((a, b) => {
      const an = a.name.toLowerCase();
      const bn = b.name.toLowerCase();
      const ai = preferredOrder.findIndex((p) => an.includes(p));
      const bi = preferredOrder.findIndex((p) => bn.includes(p));
      const ar = ai >= 0 ? ai : preferredOrder.length;
      const br = bi >= 0 ? bi : preferredOrder.length;
      if (ar !== br) return ar - br;
      return an.localeCompare(bn);
    });
  }

  private selectVoiceForSpeaker(speaker: VoiceSpeakerId): {
    voice: SpeechSynthesisVoice | null;
    genderMatched: boolean | null;
  } {
    const profile =
      CHARACTER_VOICE_PROFILES[speaker] ?? CHARACTER_VOICE_PROFILES.announcer;
    const slot = Math.max(0, profile.webSpeechVoiceSlot);

    if (profile.webSpeechGender === 'male') {
      const matchedPool =
        this.britishMaleVoices.length > 0
          ? this.britishMaleVoices
          : this.otherMaleVoices;
      if (matchedPool.length > 0) {
        return {
          voice: matchedPool[slot % matchedPool.length],
          genderMatched: true,
        };
      }
      const fallbackPool =
        this.britishFemaleVoices.length > 0
          ? this.britishFemaleVoices
          : this.otherFemaleVoices;
      if (fallbackPool.length > 0) {
        return {
          voice: fallbackPool[slot % fallbackPool.length],
          genderMatched: false,
        };
      }
      return { voice: this.preferredVoice, genderMatched: null };
    }

    const matchedPool =
      this.britishFemaleVoices.length > 0
        ? this.britishFemaleVoices
        : this.otherFemaleVoices;
    if (matchedPool.length > 0) {
      return {
        voice: matchedPool[slot % matchedPool.length],
        genderMatched: true,
      };
    }
    const fallbackPool =
      this.britishMaleVoices.length > 0
        ? this.britishMaleVoices
        : this.otherMaleVoices;
    if (fallbackPool.length > 0) {
      return {
        voice: fallbackPool[slot % fallbackPool.length],
        genderMatched: false,
      };
    }
    return { voice: this.preferredVoice, genderMatched: null };
  }

  private selectPreferredVoice(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const voices = window.speechSynthesis.getVoices();
      if (!voices || voices.length === 0) return;

      const englishVoices = voices.filter((v) =>
        v.lang.toLowerCase().startsWith('en')
      );
      if (englishVoices.length === 0) return;

      const rawBritFemale: SpeechSynthesisVoice[] = [];
      const rawBritMale: SpeechSynthesisVoice[] = [];
      const rawOtherFemale: SpeechSynthesisVoice[] = [];
      const rawOtherMale: SpeechSynthesisVoice[] = [];
      const unknownBrit: SpeechSynthesisVoice[] = [];
      const unknownOther: SpeechSynthesisVoice[] = [];

      for (const v of englishVoices) {
        const lang = v.lang.toLowerCase();
        const n = v.name.toLowerCase();
        const isBritish =
          lang.startsWith('en-gb') ||
          lang.startsWith('en_gb') ||
          n.includes('uk english') ||
          n.includes('great britain') ||
          n.includes('british');
        const gender = this.classifyVoiceGender(v);
        if (gender === 'female') {
          if (isBritish) rawBritFemale.push(v);
          else rawOtherFemale.push(v);
        } else if (gender === 'male') {
          if (isBritish) rawBritMale.push(v);
          else rawOtherMale.push(v);
        } else {
          if (isBritish) unknownBrit.push(v);
          else unknownOther.push(v);
        }
      }

      if (rawBritFemale.length === 0 && unknownBrit.length > 0) {
        rawBritFemale.push(...unknownBrit);
      }
      if (rawOtherFemale.length === 0 && unknownOther.length > 0) {
        rawOtherFemale.push(...unknownOther);
      }

      this.britishFemaleVoices = this.sortVoicePool(rawBritFemale, [
        'google uk english female',
        'martha',
        'serena',
        'kate',
        'libby',
        'sonia',
        'maisie',
        'hazel',
        'stephanie',
      ]);
      this.britishMaleVoices = this.sortVoicePool(rawBritMale, [
        'google uk english male',
        'daniel',
        'arthur',
        'oliver',
        'ryan',
        'alfie',
        'thomas',
        'george',
        'william',
      ]);
      this.otherFemaleVoices = this.sortVoicePool(rawOtherFemale, [
        'samantha',
        'google us english',
        'aria',
        'jenny',
        'karen',
        'victoria',
        'zira',
      ]);
      this.otherMaleVoices = this.sortVoicePool(rawOtherMale, [
        'alex',
        'david',
        'guy',
        'andrew',
        'brian',
        'matthew',
        'mark',
        'fred',
      ]);

      this.preferredVoice =
        this.britishFemaleVoices[0] ??
        this.otherFemaleVoices[0] ??
        this.britishMaleVoices[0] ??
        this.otherMaleVoices[0] ??
        englishVoices[0];
    } catch {
      // Ignore
    }
  }

  private cancelSpeech(): void {
    this.speechGen++;
    this.clearFollowUpSpeechTimer();
    if (this.speechDeferTimer !== null) {
      window.clearTimeout(this.speechDeferTimer);
      this.speechDeferTimer = null;
    }
    this.activeUtterances.clear();
    this.setSpeechDuck(false);

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
  }

  private numberToWord(num: number): string {
    const rounded = Math.round(num);
    if (rounded === 0) return 'Zero';
    if (rounded >= 1 && rounded <= 20) {
      return NUMBER_WORDS[rounded as NumberblockId];
    }
    return String(rounded);
  }
}
