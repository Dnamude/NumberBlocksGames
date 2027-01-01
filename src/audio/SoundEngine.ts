import { NUMBER_WORDS, NUMBERBLOCK_SPECS } from '../data/numberblocks';
import {
  CHARACTER_VOICE_PROFILES,
  GeneratedVoiceManifest,
  VoiceSpeakerId,
  getEquationClipId,
  getVoiceClipFallbackText,
  resolveManifestClipPath,
} from '../data/voiceManifest';
import {
  ExploreRealmId,
  MathOperator,
  NumberblockId,
  ParentSettings,
  SurfaceType,
} from '../types/game';
import { FamilyVoiceStore } from './FamilyVoiceStore';

export type MusicMode = 'menu' | 'race' | 'podium' | 'explore';

export type VoicePriority = 'critical' | 'teaching' | 'gameplay' | 'flavor';
export type LegacyVoicePriority = 'high' | 'normal';
export type AnyVoicePriority = VoicePriority | LegacyVoicePriority;

export type MusicLayerName = 'bed' | 'rhythm' | 'melody' | 'sparkle';
export type MusicLayerMix = Record<MusicLayerName, number>;

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export type SpatialSourceKind = 'rival-kart' | 'waterfall' | 'fountain' | 'friend';

export interface SpatialAudioSource {
  id: string;
  kind: SpatialSourceKind;
  position: Vec3Like;
  intensity?: number;
  pitchFactor?: number;
}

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
  priority?: VoicePriority;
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

// ===========================================================================
// Constants: Sidechain Mix Levels & Priority Rules
// ===========================================================================

const BASE_MUSIC_GAIN = 0.62;
const BASE_ENGINE_GAIN = 1.0;
const BASE_SFX_GAIN = 0.95;

// Exact dialogue sidechain attenuation ratios: Music -10 dB, Engine -8 dB, SFX -4 dB
const DUCK_MUSIC_MULT = Math.pow(10, -10 / 20); // ~0.3162
const DUCK_ENGINE_MULT = Math.pow(10, -8 / 20); // ~0.3981
const DUCK_SFX_MULT = Math.pow(10, -4 / 20); // ~0.6310
const SIDECHAIN_ATTACK_SEC = 0.06; // 60 ms
const SIDECHAIN_RELEASE_SEC = 0.35; // 350 ms

const VOICE_WAIT_WINDOW_MS = 400;
const VOICE_FADE_OUT_SEC = 0.08; // 80 ms fade envelope on voice interruption
const SURFACE_CROSSFADE_SEC = 0.12; // 120 ms surface crossfade

const VOICE_PRIORITY_RANK: Record<VoicePriority, number> = {
  flavor: 1,
  gameplay: 2,
  teaching: 3,
  critical: 4,
};

const VOICE_DEFAULT_EXPIRY_MS: Record<VoicePriority, number> = {
  critical: 2600,
  teaching: 3200,
  gameplay: 1200,
  flavor: 400,
};

function normalizeVoicePriority(
  priority: AnyVoicePriority,
  highMapsTo: VoicePriority = 'teaching',
  normalMapsTo: VoicePriority = 'flavor'
): VoicePriority {
  if (
    priority === 'critical' ||
    priority === 'teaching' ||
    priority === 'gameplay' ||
    priority === 'flavor'
  ) {
    return priority;
  }
  return priority === 'high' ? highMapsTo : normalMapsTo;
}

// ===========================================================================
// Musical Scales & 16-Bar 4-Layer Adaptive Arrangements
// ===========================================================================

interface StepNote {
  lead?: number;
  harmony?: number;
  bass?: number;
  pad?: readonly number[];
  sparkle?: number;
  kick?: boolean;
  snare?: boolean;
  shaker?: boolean;
  accent?: boolean;
}

interface MusicPattern {
  bpm: number;
  stepsPerBeat: number;
  steps: StepNote[];
}

type RealmLeadVoice =
  | 'marimba'
  | 'flute'
  | 'square-pluck'
  | 'epiano'
  | 'vibraphone'
  | 'celesta'
  | 'brass'
  | 'kalimba';

const REALM_LEAD_VOICES: Record<string, RealmLeadVoice> = {
  'realm-one': 'flute',
  'realm-three': 'marimba',
  'realm-four': 'square-pluck',
  'realm-five': 'epiano',
  'realm-six': 'vibraphone',
  'realm-seven': 'celesta',
  'realm-ten': 'brass',
  'realm-twelve': 'kalimba',
};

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

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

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
  Bb5: 82,
  B5: 83,
  C6: 84,
  D6: 86,
  E6: 88,
  F6: 89,
  G6: 91,
} as const;

// Helper to build a rich 16-bar (128-step, ~28-34 s) evolving A-A'-B-C arrangement
// with dedicated bed (pads + bass), rhythm (kick/snare/shaker), melody (lead/harmony),
// and sparkle (bell counter-arpeggios) data per step.
interface BarSpec {
  pad: readonly number[];
  bass: readonly (number | undefined)[];
  lead: readonly (number | undefined)[];
  harmony?: readonly (number | undefined)[];
  sparkle?: readonly (number | undefined)[];
  kick?: readonly boolean[];
  snare?: readonly boolean[];
  shaker?: readonly boolean[];
  accent?: readonly boolean[];
}

function compileBars(bpm: number, bars: BarSpec[]): MusicPattern {
  const steps: StepNote[] = [];
  for (const bar of bars) {
    for (let i = 0; i < 8; i++) {
      steps.push({
        pad: i === 0 ? bar.pad : undefined,
        bass: bar.bass[i],
        lead: bar.lead[i],
        harmony: bar.harmony?.[i],
        sparkle: bar.sparkle?.[i],
        kick: bar.kick ? bar.kick[i] : i === 0 || i === 4,
        snare: bar.snare ? bar.snare[i] : i === 2 || i === 6,
        shaker: bar.shaker ? bar.shaker[i] : i % 2 === 1,
        accent: bar.accent ? bar.accent[i] : i === 0 || i === 4,
      });
    }
  }
  return { bpm, stepsPerBeat: 2, steps };
}

const CH_C: readonly number[] = [N.C4, N.E4, N.G4];
const CH_F: readonly number[] = [N.F4, N.A4, N.C5];
const CH_G: readonly number[] = [N.G4, N.B4, N.D5];
const CH_AM: readonly number[] = [N.A4, N.C5, N.E5];
const CH_DM: readonly number[] = [N.D4, N.F4, N.A4];
const CH_EM: readonly number[] = [N.E4, N.G4, N.B4];
const CH_BB: readonly number[] = [N.Bb4, N.D5, N.F5];

const U = undefined;

// 16-bar cheerful Menu Theme (~33 s before loop)
const MENU_PATTERN: MusicPattern = compileBars(116, [
  // Section A (Bars 1-4)
  { pad: CH_C, bass: [N.C3, U, N.G3, U, N.C3, U, N.G3, U], lead: [N.E5, N.G5, N.C6, N.G5, N.A5, N.G5, N.E5, N.D5], harmony: [U, U, U, U, N.F5, U, U, U], sparkle: [N.C6, U, N.E6, U, N.G6, U, N.E6, U] },
  { pad: CH_F, bass: [N.F3, U, N.C4, U, N.G3, U, N.D3, U], lead: [N.F5, N.A5, N.G5, N.E5, N.D5, N.E5, N.G5, U], harmony: [N.A4, U, U, U, N.B4, U, U, U], sparkle: [N.A5, U, N.C6, U, N.B5, U, N.D6, U] },
  { pad: CH_AM, bass: [N.C3, U, N.G3, U, N.A3, U, N.E3, U], lead: [N.C5, N.E5, N.G5, N.C6, N.E6, N.D6, N.C6, N.A5], harmony: [U, U, U, U, N.C6, U, U, U], sparkle: [N.E6, U, N.C6, U, N.A5, U, N.E6, U] },
  { pad: CH_G, bass: [N.F3, U, N.G3, U, N.C3, U, N.G3, U], lead: [N.F5, N.G5, N.A5, N.B5, N.C6, U, N.G5, U], harmony: [N.A5, U, U, U, N.E5, U, U, U], sparkle: [N.F6, U, N.D6, U, N.C6, N.E6, N.G6, U] },
  // Section A' (Bars 5-8: brighter variation)
  { pad: CH_C, bass: [N.C3, N.G3, N.C4, U, N.C3, N.E3, N.G3, U], lead: [N.G5, N.A5, N.C6, N.D6, N.E6, N.C6, N.G5, N.E5], harmony: [N.E5, U, N.G5, U, N.C6, U, U, U], sparkle: [N.E6, U, N.G6, U, N.C6, U, N.E6, U] },
  { pad: CH_F, bass: [N.F3, N.A3, N.C4, U, N.G3, N.B3, N.D3, U], lead: [N.A5, N.C6, N.B5, N.A5, N.G5, N.F5, N.E5, N.D5], harmony: [N.F5, U, U, U, N.D5, U, U, U], sparkle: [N.C6, U, N.F6, U, N.D6, U, N.B5, U] },
  { pad: CH_DM, bass: [N.D3, U, N.A3, U, N.G3, U, N.B3, U], lead: [N.F5, N.E5, N.D5, N.F5, N.G5, N.A5, N.B5, N.D6], harmony: [N.A4, U, U, U, N.D5, U, U, U], sparkle: [N.A5, U, N.D6, U, N.B5, U, N.G6, U] },
  { pad: CH_C, bass: [N.C3, U, N.G3, U, N.C3, U, N.G3, N.B3], lead: [N.C6, N.G5, N.E5, N.G5, N.C6, U, U, U], harmony: [N.E5, U, U, U, N.G5, U, U, U], sparkle: [N.E6, N.C6, N.G5, N.C6, N.E6, U, N.G6, U] },
  // Section B (Bars 9-12: playful F -> Em -> Dm -> G bridge)
  { pad: CH_F, bass: [N.F3, U, N.C4, U, N.F3, U, N.A3, U], lead: [N.C6, N.A5, N.F5, N.A5, N.C6, N.D6, N.C6, N.A5], harmony: [N.A5, U, U, U, N.F5, U, U, U], sparkle: [N.F6, U, N.C6, U, N.A5, U, N.C6, U] },
  { pad: CH_EM, bass: [N.E3, U, N.B3, U, N.A3, U, N.E3, U], lead: [N.B5, N.G5, N.E5, N.G5, N.A5, N.C6, N.E6, N.C6], harmony: [N.G5, U, U, U, N.E5, U, U, U], sparkle: [N.E6, U, N.B5, U, N.C6, U, N.E6, U] },
  { pad: CH_DM, bass: [N.D3, U, N.A3, U, N.F3, U, N.C4, U], lead: [N.D6, N.C6, N.A5, N.F5, N.A5, N.G5, N.F5, N.A5], harmony: [N.F5, U, U, U, N.C5, U, U, U], sparkle: [N.D6, U, N.A5, U, N.F6, U, N.C6, U] },
  { pad: CH_G, bass: [N.G3, U, N.D3, U, N.G3, N.A3, N.B3, N.G3], lead: [N.G5, N.B5, N.D6, N.B5, N.G5, N.A5, N.B5, N.G5], harmony: [N.D5, U, N.G5, U, N.B4, U, U, U], sparkle: [N.G6, U, N.D6, U, N.B5, N.D6, N.G6, U] },
  // Section C (Bars 13-16: joyful return & turnaround)
  { pad: CH_C, bass: [N.C3, U, N.E3, U, N.G3, U, N.C4, U], lead: [N.E5, N.G5, N.C6, N.E6, N.D6, N.C6, N.A5, N.G5], harmony: [N.C5, U, N.E5, U, N.G5, U, U, U], sparkle: [N.C6, N.E6, N.G6, U, N.E6, U, N.C6, U] },
  { pad: CH_F, bass: [N.F3, U, N.A3, U, N.D3, U, N.A3, U], lead: [N.A5, N.C6, N.F6, N.E6, N.D6, N.C6, N.A5, N.F5], harmony: [N.F5, U, N.A5, U, N.F5, U, U, U], sparkle: [N.F6, U, N.A5, U, N.D6, U, N.A5, U] },
  { pad: CH_G, bass: [N.G3, U, N.B3, U, N.D3, U, N.G3, U], lead: [N.G5, N.A5, N.B5, N.C6, N.D6, N.B5, N.G5, N.D5], harmony: [N.B4, U, N.D5, U, N.G5, U, U, U], sparkle: [N.D6, U, N.G6, U, N.B5, U, N.D6, U] },
  { pad: CH_C, bass: [N.C3, U, N.G3, U, N.C3, U, N.G3, U], lead: [N.E5, N.G5, N.C6, U, N.G5, U, N.E5, U], harmony: [N.C5, U, N.E5, U, U, U, U, U], sparkle: [N.C6, U, N.E6, U, N.G6, U, U, U] },
]);

// 16-bar high-energy Mario-Kart inspired Race Theme (~28 s before loop)
const RACE_PATTERN: MusicPattern = compileBars(138, [
  // Section A (Bars 1-4: signature C rally hook)
  { pad: CH_C, bass: [N.C3, N.C4, N.C3, N.C4, N.G3, U, N.E3, N.G3], lead: [N.C5, N.C5, N.E5, N.G5, N.C6, N.A5, N.G5, N.E5], harmony: [N.E5, U, U, U, N.G5, U, U, U], sparkle: [N.C6, U, N.G6, U, N.E6, U, N.C6, U] },
  { pad: CH_F, bass: [N.F3, N.F4, N.F3, N.C4, N.Bb3, U, N.G3, N.G3], lead: [N.F5, N.G5, N.A5, N.C6, N.Bb5, N.A5, N.G5, N.F5], harmony: [N.A5, U, U, U, N.D5, U, U, U], sparkle: [N.F6, U, N.C6, U, N.D6, U, N.Bb5, U] },
  { pad: CH_AM, bass: [N.C3, N.C4, N.E3, N.G3, N.A3, U, N.E3, N.A3], lead: [N.E5, N.G5, N.C6, N.D6, N.E6, N.C6, N.A5, N.G5], harmony: [N.C5, U, U, U, N.C6, U, U, U], sparkle: [N.E6, U, N.G6, U, N.E6, U, N.C6, U] },
  { pad: CH_G, bass: [N.F3, N.F3, N.G3, N.G3, N.G3, U, N.G3, N.B3], lead: [N.F5, N.A5, N.G5, N.B5, N.D6, N.B5, N.G5, N.D5], harmony: [N.A5, U, N.B5, U, N.G5, U, U, U], sparkle: [N.A5, N.C6, N.B5, N.D6, N.G6, U, N.D6, U] },
  // Section A' (Bars 5-8: soaring answer phrase)
  { pad: CH_C, bass: [N.C3, N.G3, N.C4, N.G3, N.E3, U, N.G3, N.C4], lead: [N.E5, N.G5, N.C6, N.G5, N.E6, N.D6, N.C6, N.G5], harmony: [N.C5, U, N.E5, U, N.C6, U, U, U], sparkle: [N.G6, U, N.E6, U, N.C6, N.E6, N.G6, U] },
  { pad: CH_F, bass: [N.F3, N.C4, N.F3, N.A3, N.D3, U, N.A3, N.F3], lead: [N.A5, N.C6, N.F6, N.D6, N.C6, N.A5, N.G5, N.F5], harmony: [N.F5, U, N.A5, U, N.A5, U, U, U], sparkle: [N.C6, U, N.F6, U, N.D6, U, N.A5, U] },
  { pad: CH_G, bass: [N.G3, N.D3, N.G3, N.B3, N.G3, N.A3, N.B3, N.D3], lead: [N.G5, N.B5, N.D6, N.E6, N.D6, N.B5, N.A5, N.G5], harmony: [N.D5, U, N.G5, U, N.B5, U, U, U], sparkle: [N.D6, U, N.G6, U, N.F6, U, N.D6, U] },
  { pad: CH_C, bass: [N.C3, N.C4, N.G3, N.E3, N.C3, U, N.G3, N.B3], lead: [N.C6, N.G5, N.E5, N.C5, N.C6, U, N.G5, N.A5], harmony: [N.E5, U, U, U, N.E6, U, U, U], sparkle: [N.E6, N.C6, N.G5, N.C6, N.E6, N.G6, U, U] },
  // Section B (Bars 9-12: upbeat Mario-Kart Bb/F key-lift turbo section)
  { pad: CH_BB, bass: [N.Bb3, N.F3, N.Bb3, N.D3, N.Bb3, N.F3, N.D3, N.F3], lead: [N.Bb5, N.F5, N.D5, N.F5, N.Bb5, N.C6, N.D6, N.Bb5], harmony: [N.D5, U, U, U, N.F5, U, U, U], sparkle: [N.D6, U, N.F6, U, N.D6, U, N.Bb5, U] },
  { pad: CH_F, bass: [N.F3, N.C4, N.A3, N.F3, N.C3, N.G3, N.C4, N.G3], lead: [N.C6, N.A5, N.F5, N.A5, N.G5, N.C6, N.E6, N.C6], harmony: [N.A5, U, U, U, N.E5, U, U, U], sparkle: [N.F6, U, N.C6, U, N.E6, U, N.G6, U] },
  { pad: CH_DM, bass: [N.D3, N.A3, N.D3, N.F3, N.A3, N.E3, N.A3, N.C4], lead: [N.D6, N.C6, N.A5, N.F5, N.E6, N.D6, N.C6, N.A5], harmony: [N.F5, U, U, U, N.C6, U, U, U], sparkle: [N.A5, N.D6, N.F6, U, N.E6, N.C6, N.A5, U] },
  { pad: CH_G, bass: [N.G3, N.G3, N.A3, N.A3, N.B3, N.B3, N.G3, N.D3], lead: [N.G5, N.A5, N.B5, N.C6, N.D6, N.E6, N.F6, N.D6], harmony: [N.B4, U, N.D5, U, N.G5, U, N.B5, U], sparkle: [N.G5, N.B5, N.D6, N.G6, N.D6, N.B5, N.G6, U] },
  // Section C (Bars 13-16: heroic sprint cadence back to C)
  { pad: CH_C, bass: [N.C3, N.C4, N.E3, N.G3, N.C3, N.G3, N.E3, N.C3], lead: [N.E6, N.C6, N.G5, N.C6, N.E6, N.G6, N.E6, N.C6], harmony: [N.C6, U, N.E5, U, N.C6, U, N.G5, U], sparkle: [N.G6, U, N.E6, U, N.C6, U, N.G6, U] },
  { pad: CH_F, bass: [N.F3, N.F4, N.A3, N.C4, N.F3, N.C4, N.A3, N.F3], lead: [N.F6, N.D6, N.C6, N.A5, N.C6, N.D6, N.C6, N.A5], harmony: [N.A5, U, N.F5, U, N.A5, U, U, U], sparkle: [N.F6, U, N.C6, U, N.A5, U, N.F6, U] },
  { pad: CH_G, bass: [N.G3, N.G3, N.B3, N.D3, N.G3, N.B3, N.D3, N.G3], lead: [N.D6, N.B5, N.G5, N.B5, N.D6, N.G6, N.D6, N.B5], harmony: [N.G5, U, N.D5, U, N.B5, U, U, U], sparkle: [N.G6, U, N.D6, U, N.B5, U, N.G6, U] },
  { pad: CH_C, bass: [N.C3, N.G3, N.C4, U, N.G3, N.A3, N.B3, N.G3], lead: [N.C6, N.E6, N.G6, U, N.E6, N.D6, N.C6, N.G5], harmony: [N.E5, U, N.C6, U, N.G5, U, U, U], sparkle: [N.C6, N.E6, N.G6, N.E6, N.C6, U, N.G6, U] },
]);

// 16-bar adventurous Explore Archipelago Theme (~34 s before loop)
// Shares a warm storybook harmonic progression while each realm swaps lead timbre!
const EXPLORE_PATTERN: MusicPattern = compileBars(112, [
  // Section A (Bars 1-4: sunny meadow discovery)
  { pad: CH_C, bass: [N.C3, U, U, N.G3, N.C3, U, N.E3, U], lead: [N.G5, U, N.E5, N.G5, N.C6, U, N.B5, N.A5], harmony: [N.E5, U, U, U, N.G5, U, U, U], sparkle: [N.E6, U, U, N.C6, U, N.G6, U, N.E6], kick: [true, false, false, false, true, false, false, false], snare: [false, false, false, false, false, false, true, false] },
  { pad: CH_F, bass: [N.F3, U, U, N.C4, N.F3, U, N.A3, U], lead: [N.A5, U, N.F5, N.A5, N.C6, N.A5, N.G5, U], harmony: [N.F5, U, U, U, N.A5, U, U, U], sparkle: [N.C6, U, N.A5, U, N.F6, U, N.C6, U], kick: [true, false, false, false, true, false, false, false], snare: [false, false, false, false, false, false, true, false] },
  { pad: CH_DM, bass: [N.D3, U, U, N.A3, N.G3, U, N.D3, U], lead: [N.F5, N.G5, N.A5, N.F5, N.G5, U, N.B5, N.D6], harmony: [N.A4, U, U, U, N.D5, U, U, U], sparkle: [N.D6, U, U, N.A5, N.B5, U, N.G6, U], kick: [true, false, false, false, true, false, false, false], snare: [false, false, false, false, false, false, true, false] },
  { pad: CH_C, bass: [N.C3, U, N.G3, U, N.C3, U, N.G3, U], lead: [N.C6, U, N.G5, N.E5, N.G5, U, U, U], harmony: [N.E5, U, U, U, N.C5, U, U, U], sparkle: [N.E6, U, N.C6, U, N.G6, U, N.E6, U], kick: [true, false, false, false, true, false, false, false], snare: [false, false, false, false, false, false, true, false] },
  // Section A' (Bars 5-8: soaring hilltop vista)
  { pad: CH_C, bass: [N.C3, U, N.G3, U, N.E3, U, N.C4, U], lead: [N.E5, N.G5, N.C6, N.D6, N.E6, U, N.D6, N.C6], harmony: [N.C5, U, N.E5, U, N.C6, U, U, U], sparkle: [N.G6, U, N.E6, U, N.C6, U, N.G6, U], kick: [true, false, false, false, true, false, false, false], snare: [false, false, false, false, false, false, true, false] },
  { pad: CH_AM, bass: [N.A3, U, N.E3, U, N.F3, U, N.C4, U], lead: [N.A5, U, N.C6, N.E6, N.F6, N.E6, N.D6, N.C6], harmony: [N.E5, U, U, U, N.A5, U, U, U], sparkle: [N.E6, U, N.C6, U, N.A5, U, N.F6, U], kick: [true, false, false, false, true, false, false, false], snare: [false, false, false, false, false, false, true, false] },
  { pad: CH_G, bass: [N.G3, U, N.D3, U, N.G3, U, N.B3, U], lead: [N.B5, N.C6, N.D6, N.B5, N.G5, N.A5, N.B5, N.G5], harmony: [N.G5, U, U, U, N.D5, U, U, U], sparkle: [N.D6, U, N.B5, U, N.G6, U, N.D6, U], kick: [true, false, false, false, true, false, false, false], snare: [false, false, false, false, false, false, true, false] },
  { pad: CH_C, bass: [N.C3, U, N.G3, U, N.C3, U, U, U], lead: [N.C6, U, N.E6, N.D6, N.C6, U, U, U], harmony: [N.E5, U, N.G5, U, N.E5, U, U, U], sparkle: [N.E6, N.C6, N.G5, N.C6, N.E6, U, N.G6, U], kick: [true, false, false, false, true, false, false, false], snare: [false, false, false, false, false, false, true, false] },
  // Section B (Bars 9-12: curious Lydian-touched bridge)
  { pad: CH_F, bass: [N.F3, U, N.C4, U, N.F3, U, N.C4, U], lead: [N.A5, N.B5, N.C6, N.A5, N.F5, N.G5, N.A5, N.C6], harmony: [N.F5, U, U, U, N.C5, U, U, U], sparkle: [N.F6, U, N.C6, U, N.A5, U, N.C6, U], kick: [true, false, false, false, true, false, false, false], snare: [false, false, false, false, false, false, true, false] },
  { pad: CH_EM, bass: [N.E3, U, N.B3, U, N.E3, U, N.B3, U], lead: [N.B5, U, N.G5, N.B5, N.E6, N.D6, N.B5, N.G5], harmony: [N.G5, U, U, U, N.B5, U, U, U], sparkle: [N.E6, U, N.B5, U, N.G6, U, N.E6, U], kick: [true, false, false, false, true, false, false, false], snare: [false, false, false, false, false, false, true, false] },
  { pad: CH_DM, bass: [N.D3, U, N.A3, U, N.F3, U, N.A3, U], lead: [N.A5, N.G5, N.F5, N.A5, N.D6, N.C6, N.A5, N.F5], harmony: [N.F5, U, U, U, N.A5, U, U, U], sparkle: [N.D6, U, N.A5, U, N.F6, U, N.D6, U], kick: [true, false, false, false, true, false, false, false], snare: [false, false, false, false, false, false, true, false] },
  { pad: CH_G, bass: [N.G3, U, N.D3, U, N.G3, N.A3, N.B3, U], lead: [N.G5, N.A5, N.B5, N.D6, N.G6, U, N.D6, N.B5], harmony: [N.D5, U, N.G5, U, N.B5, U, U, U], sparkle: [N.G6, U, N.D6, U, N.B5, N.D6, N.G6, U], kick: [true, false, false, false, true, false, false, false], snare: [false, false, false, false, false, false, true, false] },
  // Section C (Bars 13-16: warm homecoming cadence)
  { pad: CH_AM, bass: [N.A3, U, N.E3, U, N.A3, U, N.C4, U], lead: [N.C6, N.B5, N.A5, N.E5, N.A5, N.B5, N.C6, N.E6], harmony: [N.E5, U, U, U, N.E5, U, N.A5, U], sparkle: [N.E6, U, N.C6, U, N.A5, U, N.E6, U], kick: [true, false, false, false, true, false, false, false], snare: [false, false, false, false, false, false, true, false] },
  { pad: CH_F, bass: [N.F3, U, N.C4, U, N.F3, U, N.A3, U], lead: [N.F6, N.E6, N.D6, N.C6, N.A5, U, N.F5, N.A5], harmony: [N.A5, U, U, U, N.F5, U, U, U], sparkle: [N.C6, U, N.F6, U, N.C6, U, N.A5, U], kick: [true, false, false, false, true, false, false, false], snare: [false, false, false, false, false, false, true, false] },
  { pad: CH_G, bass: [N.G3, U, N.D3, U, N.G3, U, N.B3, U], lead: [N.G5, N.B5, N.D6, N.C6, N.B5, N.A5, N.G5, N.D5], harmony: [N.D5, U, N.G5, U, N.G5, U, U, U], sparkle: [N.D6, U, N.B5, U, N.G6, U, N.D6, U], kick: [true, false, false, false, true, false, false, false], snare: [false, false, false, false, false, false, true, false] },
  { pad: CH_C, bass: [N.C3, U, N.G3, U, N.C3, U, N.G3, U], lead: [N.E5, N.G5, N.C6, U, N.G5, U, N.E5, U], harmony: [N.C5, U, N.E5, U, N.E5, U, U, U], sparkle: [N.C6, U, N.E6, U, N.G6, U, N.C6, U], kick: [true, false, false, false, true, false, false, false], snare: [false, false, false, false, false, false, true, false] },
]);

// 16-bar celebratory Podium Fanfare (~31 s before loop)
const PODIUM_PATTERN: MusicPattern = compileBars(124, [
  // Section A (Bars 1-4)
  { pad: CH_C, bass: [N.C3, U, N.G3, U, N.C3, U, N.G3, U], lead: [N.C6, N.G5, N.E5, N.G5, N.C6, U, N.D6, N.E6], harmony: [N.E5, U, U, U, N.E6, U, N.F5, U], sparkle: [N.C6, N.E6, N.G6, U, N.E6, U, N.G6, U] },
  { pad: CH_F, bass: [N.F3, U, N.C4, U, N.G3, U, N.G3, U], lead: [N.F5, N.A5, N.C6, N.A5, N.G5, N.B5, N.D6, N.G5], harmony: [N.A5, U, U, U, N.B5, U, U, U], sparkle: [N.F6, U, N.C6, U, N.G6, U, N.D6, U] },
  { pad: CH_AM, bass: [N.C3, U, N.A3, U, N.F3, U, N.D3, U], lead: [N.E6, N.D6, N.C6, N.A5, N.F5, N.G5, N.A5, N.B5], harmony: [N.C6, U, U, U, N.A5, U, U, U], sparkle: [N.E6, U, N.C6, U, N.F6, U, N.D6, U] },
  { pad: CH_C, bass: [N.C3, U, N.G3, U, N.C3, U, N.G3, U], lead: [N.C6, N.E5, N.G5, N.C6, N.E6, U, N.G6, U], harmony: [N.G5, U, U, U, N.C6, U, N.E6, U], sparkle: [N.C6, N.E6, N.G6, N.E6, N.G6, U, N.C6, U] },
  // Section A' (Bars 5-8)
  { pad: CH_C, bass: [N.C3, N.G3, N.C4, U, N.E3, U, N.G3, U], lead: [N.G5, N.C6, N.E6, N.D6, N.C6, N.G5, N.A5, N.C6], harmony: [N.E5, U, N.C6, U, N.G5, U, U, U], sparkle: [N.G6, U, N.E6, U, N.C6, U, N.E6, U] },
  { pad: CH_F, bass: [N.F3, N.C4, N.A3, U, N.G3, U, N.B3, U], lead: [N.F6, N.E6, N.D6, N.C6, N.D6, N.B5, N.G5, N.B5], harmony: [N.A5, U, U, U, N.G5, U, U, U], sparkle: [N.F6, U, N.C6, U, N.D6, U, N.G6, U] },
  { pad: CH_DM, bass: [N.D3, U, N.A3, U, N.G3, U, N.D3, U], lead: [N.A5, N.D6, N.C6, N.A5, N.B5, N.C6, N.D6, N.G6], harmony: [N.F5, U, U, U, N.G5, U, N.B5, U], sparkle: [N.D6, U, N.F6, U, N.G6, U, N.D6, U] },
  { pad: CH_C, bass: [N.C3, U, N.G3, U, N.C3, N.E3, N.G3, U], lead: [N.E6, N.C6, N.G5, N.C6, N.C6, U, U, U], harmony: [N.C6, U, U, U, N.E5, U, U, U], sparkle: [N.E6, N.G6, N.C6, N.E6, N.G6, U, U, U] },
  // Section B (Bars 9-12: regal trophy march)
  { pad: CH_F, bass: [N.F3, U, N.C4, U, N.F3, U, N.A3, U], lead: [N.C6, N.C6, N.A5, N.C6, N.F6, U, N.E6, N.D6], harmony: [N.A5, U, U, U, N.C6, U, U, U], sparkle: [N.F6, U, N.C6, U, N.A5, U, N.F6, U] },
  { pad: CH_C, bass: [N.C3, U, N.G3, U, N.E3, U, N.C3, U], lead: [N.E6, N.E6, N.C6, N.E6, N.G6, U, N.E6, N.C6], harmony: [N.C6, U, U, U, N.E6, U, U, U], sparkle: [N.G6, U, N.E6, U, N.C6, U, N.G6, U] },
  { pad: CH_DM, bass: [N.D3, U, N.A3, U, N.F3, U, N.D3, U], lead: [N.D6, N.E6, N.F6, N.D6, N.C6, N.B5, N.A5, N.F5], harmony: [N.A5, U, U, U, N.A5, U, U, U], sparkle: [N.F6, U, N.D6, U, N.A5, U, N.D6, U] },
  { pad: CH_G, bass: [N.G3, U, N.D3, U, N.G3, N.A3, N.B3, N.G3], lead: [N.G5, N.B5, N.D6, N.G6, N.F6, N.D6, N.B5, N.G5], harmony: [N.D5, U, N.G5, U, N.B5, U, U, U], sparkle: [N.G6, N.D6, N.B5, N.G6, N.D6, U, N.B5, U] },
  // Section C (Bars 13-16: grand finale)
  { pad: CH_C, bass: [N.C3, U, N.G3, U, N.C3, U, N.E3, U], lead: [N.C6, N.E6, N.G6, N.E6, N.C6, N.G5, N.C6, N.E6], harmony: [N.E5, U, N.C6, U, N.G5, U, U, U], sparkle: [N.E6, U, N.G6, U, N.C6, U, N.E6, U] },
  { pad: CH_F, bass: [N.F3, U, N.C4, U, N.D3, U, N.A3, U], lead: [N.F6, N.D6, N.C6, N.A5, N.D6, N.C6, N.A5, N.F5], harmony: [N.A5, U, N.F5, U, N.A5, U, U, U], sparkle: [N.F6, U, N.A5, U, N.D6, U, N.C6, U] },
  { pad: CH_G, bass: [N.G3, U, N.B3, U, N.G3, U, N.D3, U], lead: [N.G5, N.A5, N.B5, N.C6, N.D6, N.E6, N.D6, N.B5], harmony: [N.D5, U, N.G5, U, N.B5, U, U, U], sparkle: [N.D6, U, N.G6, U, N.B5, U, N.G6, U] },
  { pad: CH_C, bass: [N.C3, U, N.G3, U, N.C3, U, N.G3, U], lead: [N.C6, U, N.E6, U, N.G6, U, N.C6, U], harmony: [N.E5, U, N.C6, U, N.E6, U, N.G5, U], sparkle: [N.C6, N.E6, N.G6, U, N.G6, N.E6, N.C6, U] },
]);

const PATTERNS: Record<MusicMode, MusicPattern> = {
  menu: MENU_PATTERN,
  race: RACE_PATTERN,
  podium: PODIUM_PATTERN,
  explore: EXPLORE_PATTERN,
};

// ===========================================================================
// Surface Acoustic Profiles
// ===========================================================================

interface SurfaceAcousticProfile {
  filterType: BiquadFilterType;
  baseFreq: number;
  speedFreqSpan: number;
  q: number;
  gainScale: number;
  rumbleFreq: number;
  rumbleGain: number;
}

const SURFACE_PROFILES: Record<SurfaceType, SurfaceAcousticProfile> = {
  asphalt: {
    filterType: 'bandpass',
    baseFreq: 420,
    speedFreqSpan: 380,
    q: 1.1,
    gainScale: 0.028,
    rumbleFreq: 68,
    rumbleGain: 0.012,
  },
  grass: {
    filterType: 'bandpass',
    baseFreq: 1650,
    speedFreqSpan: 850,
    q: 0.9,
    gainScale: 0.042,
    rumbleFreq: 54,
    rumbleGain: 0.008,
  },
  mud: {
    filterType: 'bandpass',
    baseFreq: 310,
    speedFreqSpan: 240,
    q: 2.3,
    gainScale: 0.056,
    rumbleFreq: 46,
    rumbleGain: 0.024,
  },
  wood: {
    filterType: 'bandpass',
    baseFreq: 260,
    speedFreqSpan: 190,
    q: 3.1,
    gainScale: 0.048,
    rumbleFreq: 92,
    rumbleGain: 0.022,
  },
  stone: {
    filterType: 'bandpass',
    baseFreq: 1120,
    speedFreqSpan: 720,
    q: 1.65,
    gainScale: 0.044,
    rumbleFreq: 82,
    rumbleGain: 0.018,
  },
  water: {
    filterType: 'bandpass',
    baseFreq: 2150,
    speedFreqSpan: 1200,
    q: 0.78,
    gainScale: 0.062,
    rumbleFreq: 115,
    rumbleGain: 0.014,
  },
};

// ===========================================================================
// Internal Node Interfaces
// ===========================================================================

interface SurfaceFoleySlot {
  noise: AudioBufferSourceNode;
  filter: BiquadFilterNode;
  gain: GainNode;
  surface: SurfaceType;
}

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
  surfaceSlots: [SurfaceFoleySlot, SurfaceFoleySlot];
  activeSurfaceSlot: 0 | 1;
  currentSurface: SurfaceType;
  surfaceRumbleOsc: OscillatorNode;
  surfaceRumbleGain: GainNode;
}

interface MusicLayerBuses {
  sessionGain: GainNode;
  bedGain: GainNode;
  rhythmGain: GainNode;
  melodyGain: GainNode;
  sparkleGain: GainNode;
}

interface SpatialRivalSlot {
  osc: OscillatorNode;
  filter: BiquadFilterNode;
  gain: GainNode;
  panner: PannerNode;
}

interface SpatialAmbientSlot {
  noise: AudioBufferSourceNode;
  filter: BiquadFilterNode;
  gain: GainNode;
  panner: PannerNode;
}

interface SpatialFriendSlot {
  osc: OscillatorNode;
  lfo: OscillatorNode;
  lfoGain: GainNode;
  gain: GainNode;
  panner: PannerNode;
}

interface SpatialAudioPool {
  rivals: SpatialRivalSlot[];
  waterfall: SpatialAmbientSlot;
  fountain: SpatialAmbientSlot;
  friend: SpatialFriendSlot;
}

interface ActiveVoicePlaybackGroup {
  fadeGain: GainNode;
  sources: Set<AudioBufferSourceNode>;
  priority: VoicePriority;
  gen: number;
}

interface QueuedVoiceEntry {
  id: number;
  priority: VoicePriority;
  createdAt: number;
  expiresAt: number;
  execute: () => void;
}

// ===========================================================================
// SoundEngine
// ===========================================================================

export class SoundEngine {
  private settings: ParentSettings;
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;
  private engineBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private reverbSendGain: GainNode | null = null;
  private reverbConvolver: ConvolverNode | null = null;
  private voiceBus: GainNode | null = null;
  private voiceAnalyser: AnalyserNode | null = null;
  private voiceAnalyserData: Uint8Array | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  // Adaptive 4-layer music state
  private musicTimerId: number | null = null;
  private musicLayers: MusicLayerBuses | null = null;
  private currentMusicMode: MusicMode = 'menu';
  private activeMusicRealm: string | null = null;
  private musicShouldPlay = false;
  private finalStretchActive = false;
  private boostIntensityActive = false;
  private dramaSlowMoActive = false;
  private musicPuzzleFocus = false;
  private customLayerTargets: Partial<MusicLayerMix> | null = null;
  private appliedLayerMix: MusicLayerMix = {
    bed: 0.9,
    rhythm: 0.78,
    melody: 0.95,
    sparkle: 0.55,
  };
  private layerMixDirty = true;
  private lastPassByWhooshTime = -10;
  private nextStepTime = 0;
  private currentStepIndex = 0;
  private musicSessionCounter = 0;
  private tunnelReverbActive = false;

  // Optional streamed .opus stems cache & live sources
  private stemBaseUrl: string | null = null;
  private loadedStems = new Map<string, Partial<Record<MusicLayerName, AudioBuffer>>>();
  private activeStemSources = new Map<MusicLayerName, AudioBufferSourceNode>();
  private activeStemThemeKey: string | null = null;

  // Continuous pedal-kart motion synth + surface foley
  private kartRig: KartMotionRig | null = null;

  // Spatial 3D audio pool
  private spatialPool: SpatialAudioPool | null = null;

  // Background suspend state (B17)
  private backgroundSuspended = false;

  // 3-Tier Voice Pipeline + 4-Priority Voice Queue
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
  private activeVoiceGroups = new Set<ActiveVoicePlaybackGroup>();

  private activeVoicePriority: VoicePriority | null = null;
  private activeVoiceStartedAt = 0;
  private readonly voiceQueue: QueuedVoiceEntry[] = [];
  private nextVoiceQueueId = 1;
  private voiceQueueTimer: number | null = null;

  // Lip-sync telemetry
  private smoothedVoiceAmp = 0;
  private lastSpeechBoundaryAt = 0;
  private speechBoundaryKick = 0;
  private lastAmpReadAt = 0;

  // Web Speech state + B16 watchdog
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
  private speechDuckStartedAt = 0;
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
      if (this.disposed || this.backgroundSuspended) return;
      this.notifyAudioState();
      void this.preloadVoiceManifest();
      void this.decodePendingBuffers();
      if (this.musicShouldPlay && this.settings.musicEnabled && this.musicTimerId === null && this.activeStemSources.size === 0) {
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

  // =========================================================================
  // Background Tab Suspend / Resume (B17)
  // =========================================================================

  public isSuspendedForBackground(): boolean {
    return this.backgroundSuspended;
  }

  public suspendForBackground(): void {
    if (this.disposed || this.backgroundSuspended) return;
    this.backgroundSuspended = true;

    this.silenceKartMotion();
    this.silenceSpatialSources();
    this.teardownScheduler();
    this.clearVoiceQueue();
    this.stopActiveVoiceBuffers(0.02);

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
          window.speechSynthesis.pause();
        }
      } catch {
        // Ignore speech pause errors
      }
    }

    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {
        // Ignore suspend errors
      });
    }
  }

  public resumeFromBackground(): void {
    if (this.disposed || !this.backgroundSuspended) return;
    this.backgroundSuspended = false;

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
      } catch {
        // Ignore speech resume errors
      }
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx
        .resume()
        .then(() => {
          if (this.disposed || this.backgroundSuspended) return;
          this.notifyAudioState();
          if (this.musicShouldPlay && this.settings.musicEnabled) {
            this.beginScheduler(this.currentMusicMode);
          }
        })
        .catch(() => {
          this.notifyAudioState();
        });
    } else if (
      this.ctx &&
      this.ctx.state === 'running' &&
      this.musicShouldPlay &&
      this.settings.musicEnabled
    ) {
      this.beginScheduler(this.currentMusicMode);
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
        this.playClip('cheer_hooray', 'Sound is ready! Let us race!', 'announcer', 'critical');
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
    } else if (
      settings.musicEnabled &&
      !prevMusic &&
      this.musicShouldPlay &&
      !this.backgroundSuspended
    ) {
      this.startMusic(this.currentMusicMode);
    }

    if (!settings.sfxEnabled) {
      this.silenceKartMotion();
      this.silenceSpatialSources();
    }

    if (!settings.voiceEnabled && prevVoice) {
      this.stopVoice();
    }

    this.notifyAudioState();
  }

  // =========================================================================
  // 4-Layer Adaptive Music Controls & Optional .opus Stems
  // =========================================================================

  public startMusic(mode: MusicMode = 'menu'): void {
    if (this.disposed) return;

    const modeChanged = this.currentMusicMode !== mode;
    if (modeChanged) {
      this.finalStretchActive = false;
      this.boostIntensityActive = false;
      this.musicPuzzleFocus = false;
      this.layerMixDirty = true;
    }
    this.currentMusicMode = mode;
    this.musicShouldPlay = true;

    if (!this.settings.musicEnabled || this.backgroundSuspended) {
      this.teardownScheduler();
      return;
    }

    if (!modeChanged && (this.musicTimerId !== null || this.activeStemSources.size > 0)) {
      return;
    }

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
          if (
            !this.disposed &&
            !this.backgroundSuspended &&
            this.musicShouldPlay &&
            this.settings.musicEnabled
          ) {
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
    this.musicPuzzleFocus = false;
    this.teardownScheduler();
  }

  public setMusicRealm(realmId: ExploreRealmId | string | null): void {
    if (this.disposed) return;
    if (this.activeMusicRealm === realmId) return;
    this.activeMusicRealm = realmId;
    this.layerMixDirty = true;

    if (this.stemBaseUrl && realmId) {
      const themeKey = `explore_${realmId}`;
      if (!this.loadedStems.has(themeKey)) {
        const base = this.stemBaseUrl.replace(/\/+$/, '');
        void this.loadMusicStems(themeKey, {
          bed: `${base}/${themeKey}/bed.opus`,
          rhythm: `${base}/${themeKey}/rhythm.opus`,
          melody: `${base}/${themeKey}/melody.opus`,
          sparkle: `${base}/${themeKey}/sparkle.opus`,
        });
      }
    }
  }

  public setMusicPuzzleFocus(active: boolean): void {
    if (this.disposed || this.musicPuzzleFocus === active) return;
    this.musicPuzzleFocus = active;
    this.layerMixDirty = true;
    // If playing streamed stems (no step timer), crossfade smoothly right away
    if (this.activeStemSources.size > 0 && this.ctx) {
      this.applyMusicLayerTargetsAt(this.ctx.currentTime + 0.02, 0.35);
    }
  }

  public setMusicLayerTargets(targets: Partial<MusicLayerMix> | null): void {
    if (this.disposed) return;
    this.customLayerTargets = targets ? { ...targets } : null;
    this.layerMixDirty = true;
    if (this.activeStemSources.size > 0 && this.ctx) {
      this.applyMusicLayerTargetsAt(this.ctx.currentTime + 0.02, 0.35);
    }
  }

  public registerMusicStemBaseUrl(baseUrl: string | null): void {
    this.stemBaseUrl = baseUrl;
  }

  /**
   * Optional streamed `.opus` stem loader. When stems are loaded for the active
   * theme key (e.g. `'race'`, `'explore'`, `'explore_realm-four'`), synchronized
   * looping stem buffers seamlessly feed the exact same 4 adaptive layer buses.
   */
  public async loadMusicStems(
    themeKey: string,
    stemUrls: Partial<Record<MusicLayerName, string>>
  ): Promise<boolean> {
    if (this.disposed || typeof fetch !== 'function') return false;
    const ctx = this.ensureContext();
    if (!ctx) return false;

    const layers: MusicLayerName[] = ['bed', 'rhythm', 'melody', 'sparkle'];
    const decoded: Partial<Record<MusicLayerName, AudioBuffer>> = {};

    await Promise.allSettled(
      layers.map(async (layer) => {
        const url = stemUrls[layer];
        if (!url) return;
        const resp = await fetch(url);
        if (!resp.ok) return;
        const raw = await resp.arrayBuffer();
        if (this.disposed || raw.byteLength === 0) return;
        const audioBuf = await ctx.decodeAudioData(raw);
        if (!this.disposed) {
          decoded[layer] = audioBuf;
        }
      })
    );

    if (Object.keys(decoded).length === 0) {
      return false;
    }

    this.loadedStems.set(themeKey, decoded);

    // If this stem set matches the currently playing theme, hot-swap seamlessly
    if (
      !this.disposed &&
      !this.backgroundSuspended &&
      this.musicShouldPlay &&
      this.settings.musicEnabled &&
      this.resolveCurrentStemThemeKey() === themeKey &&
      ctx.state === 'running'
    ) {
      this.beginScheduler(this.currentMusicMode);
    }
    return true;
  }

  public setTunnelReverb(active: boolean): void {
    if (this.disposed || this.tunnelReverbActive === active) return;
    this.tunnelReverbActive = active;
    if (!this.ctx || !this.reverbSendGain) return;
    const now = this.ctx.currentTime;
    const target = active ? 0.42 : 0.12;
    this.reverbSendGain.gain.cancelScheduledValues(now);
    this.reverbSendGain.gain.setValueAtTime(this.reverbSendGain.gain.value, now);
    this.reverbSendGain.gain.setTargetAtTime(target, now, 0.12);
  }

  public setFinalStretch(active: boolean): void {
    if (this.disposed) return;
    if (this.finalStretchActive === active) return;
    this.finalStretchActive = active;
    this.layerMixDirty = true;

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
      ? BASE_MUSIC_GAIN * 0.24
      : this.speechDuckActive
        ? BASE_MUSIC_GAIN * DUCK_MUSIC_MULT
        : BASE_MUSIC_GAIN;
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
    if (this.disposed || this.boostIntensityActive === active) return;
    this.boostIntensityActive = active;
    this.layerMixDirty = true;
    if (this.activeStemSources.size > 0 && this.ctx) {
      this.applyMusicLayerTargetsAt(this.ctx.currentTime + 0.02, 0.28);
    }
  }

  // =========================================================================
  // Spatial 3D Audio (PannerNode Pool)
  // =========================================================================

  public updateSpatialSources(
    listenerPos: Vec3Like,
    listenerForward: Vec3Like,
    sources: SpatialAudioSource[]
  ): void {
    if (this.disposed || this.backgroundSuspended || !this.settings.sfxEnabled) {
      this.silenceSpatialSources();
      return;
    }

    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || !this.engineBus || !this.sfxBus) {
      return;
    }

    const pool = this.ensureSpatialPool(ctx);
    if (!pool) return;

    const now = ctx.currentTime;
    this.updateAudioListener(ctx, listenerPos, listenerForward, now);

    // Bucket & sort by squared distance
    const rivals: Array<{ src: SpatialAudioSource; distSq: number }> = [];
    let bestWaterfall: { src: SpatialAudioSource; distSq: number } | null = null;
    let bestFountain: { src: SpatialAudioSource; distSq: number } | null = null;
    let bestFriend: { src: SpatialAudioSource; distSq: number } | null = null;

    for (let i = 0; i < sources.length; i++) {
      const s = sources[i];
      const dx = s.position.x - listenerPos.x;
      const dy = s.position.y - listenerPos.y;
      const dz = s.position.z - listenerPos.z;
      const distSq = dx * dx + dy * dy + dz * dz;

      switch (s.kind) {
        case 'rival-kart':
          if (distSq <= 65 * 65) {
            rivals.push({ src: s, distSq });
          }
          break;
        case 'waterfall':
          if (distSq <= 95 * 95 && (!bestWaterfall || distSq < bestWaterfall.distSq)) {
            bestWaterfall = { src: s, distSq };
          }
          break;
        case 'fountain':
          if (distSq <= 55 * 55 && (!bestFountain || distSq < bestFountain.distSq)) {
            bestFountain = { src: s, distSq };
          }
          break;
        case 'friend':
          if (distSq <= 36 * 36 && (!bestFriend || distSq < bestFriend.distSq)) {
            bestFriend = { src: s, distSq };
          }
          break;
      }
    }

    if (rivals.length > 1) {
      rivals.sort((a, b) => a.distSq - b.distSq);
    }

    // Update up to 4 nearest rival kart spatial emitters
    for (let i = 0; i < pool.rivals.length; i++) {
      const slot = pool.rivals[i];
      const hit = rivals[i];
      if (!hit) {
        slot.gain.gain.setTargetAtTime(0, now, 0.08);
        continue;
      }
      this.setPannerPosition(slot.panner, hit.src.position, now);
      const speed = Math.max(0, Math.min(1.5, hit.src.intensity ?? 0.7));
      const pitchMult = Math.max(0.6, Math.min(1.6, hit.src.pitchFactor ?? 1.0));
      const baseHz = (52 + speed * 44) * pitchMult;
      const dist = Math.sqrt(hit.distSq);
      const prox = Math.max(0, 1 - dist / 65);
      const vol = speed < 0.05 ? 0 : Math.min(0.11, 0.02 + prox * speed * 0.08);

      slot.osc.frequency.setTargetAtTime(baseHz, now, 0.06);
      slot.filter.frequency.setTargetAtTime(220 + speed * 320, now, 0.06);
      slot.gain.gain.setTargetAtTime(vol, now, 0.06);
    }

    // Update waterfall ambient emitter
    if (bestWaterfall) {
      this.setPannerPosition(pool.waterfall.panner, bestWaterfall.src.position, now);
      const dist = Math.sqrt(bestWaterfall.distSq);
      const prox = Math.max(0, 1 - dist / 95);
      const intensity = Math.max(0.2, Math.min(1.5, bestWaterfall.src.intensity ?? 1.0));
      pool.waterfall.filter.frequency.setTargetAtTime(520 + prox * 620, now, 0.1);
      pool.waterfall.gain.gain.setTargetAtTime(prox * 0.14 * intensity, now, 0.1);
    } else {
      pool.waterfall.gain.gain.setTargetAtTime(0, now, 0.12);
    }

    // Update fountain ambient emitter
    if (bestFountain) {
      this.setPannerPosition(pool.fountain.panner, bestFountain.src.position, now);
      const dist = Math.sqrt(bestFountain.distSq);
      const prox = Math.max(0, 1 - dist / 55);
      const intensity = Math.max(0.2, Math.min(1.5, bestFountain.src.intensity ?? 1.0));
      pool.fountain.filter.frequency.setTargetAtTime(1900 + prox * 900, now, 0.1);
      pool.fountain.gain.gain.setTargetAtTime(prox * 0.085 * intensity, now, 0.1);
    } else {
      pool.fountain.gain.gain.setTargetAtTime(0, now, 0.12);
    }

    // Update nearest waving friend spatial sparkle presence
    if (bestFriend) {
      this.setPannerPosition(pool.friend.panner, bestFriend.src.position, now);
      const dist = Math.sqrt(bestFriend.distSq);
      const prox = Math.max(0, 1 - dist / 36);
      const intensity = Math.max(0.2, Math.min(1.5, bestFriend.src.intensity ?? 1.0));
      const pitchMult = Math.max(0.75, Math.min(1.6, bestFriend.src.pitchFactor ?? 1.0));
      pool.friend.osc.frequency.setTargetAtTime(659.25 * pitchMult, now, 0.08);
      pool.friend.gain.gain.setTargetAtTime(prox * 0.028 * intensity, now, 0.1);
    } else {
      pool.friend.gain.gain.setTargetAtTime(0, now, 0.1);
    }
  }

  public silenceSpatialSources(): void {
    if (!this.spatialPool || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      for (const slot of this.spatialPool.rivals) {
        slot.gain.gain.setTargetAtTime(0, now, 0.05);
      }
      this.spatialPool.waterfall.gain.gain.setTargetAtTime(0, now, 0.05);
      this.spatialPool.fountain.gain.gain.setTargetAtTime(0, now, 0.05);
      this.spatialPool.friend.gain.gain.setTargetAtTime(0, now, 0.05);
    } catch {
      // Ignore
    }
  }

  // =========================================================================
  // Kart Motion, Surface-Dependent Foley & Footsteps
  // =========================================================================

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
    lateralSlip = 0,
    surface: SurfaceType = 'asphalt'
  ): void {
    if (this.disposed || this.backgroundSuspended) return;
    if (!this.settings.sfxEnabled) {
      this.silenceKartMotion();
      return;
    }

    const ctx = this.ctx;
    if (!ctx || !this.engineBus || ctx.state !== 'running') {
      return;
    }

    const rig = this.ensureKartMotionRig(ctx, this.engineBus);
    const now = ctx.currentTime;
    const clampedSpeed = Math.max(0, Math.min(1.35, speedRatio));
    const isMoving = clampedSpeed >= 0.05;

    if (!isMoving) {
      rig.purrGain.gain.setTargetAtTime(0, now, 0.055);
      rig.harmonicGain.gain.setTargetAtTime(0, now, 0.055);
      rig.subGain.gain.setTargetAtTime(0, now, 0.055);
      rig.boostGain.gain.setTargetAtTime(0, now, 0.055);
      rig.chirpGain.gain.setTargetAtTime(0, now, 0.045);
      rig.surfaceSlots[0].gain.gain.setTargetAtTime(0, now, 0.045);
      rig.surfaceSlots[1].gain.gain.setTargetAtTime(0, now, 0.045);
      rig.surfaceRumbleGain.gain.setTargetAtTime(0, now, 0.045);
      return;
    }

    // 3-layer harmonic pedal-kart engine routed through sidechained engineBus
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

    const harmCutoff = 195 + clampedSpeed * 460 + (isBoosting ? 240 : 0);
    const targetHarm = (0.012 + Math.min(1, clampedSpeed) * 0.026 + (isBoosting ? 0.008 : 0)) * airVolScale;
    rig.harmonicOsc.frequency.setTargetAtTime(baseFreq * 2.0, now, 0.06);
    rig.harmonicFilter.frequency.setTargetAtTime(harmCutoff, now, 0.06);
    rig.harmonicGain.gain.setTargetAtTime(targetHarm, now, 0.06);

    const targetSub = (0.018 + Math.min(1, clampedSpeed) * 0.026) * (isAirborne ? 0.35 : 1.0);
    rig.subOsc.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.06);
    rig.subGain.gain.setTargetAtTime(targetSub, now, 0.06);

    // Surface-dependent foley with 120 ms crossfade between dual noise slots
    const validSurface: SurfaceType = SURFACE_PROFILES[surface] ? surface : 'asphalt';
    if (rig.currentSurface !== validSurface) {
      const oldSlot = rig.surfaceSlots[rig.activeSurfaceSlot];
      const nextIdx: 0 | 1 = rig.activeSurfaceSlot === 0 ? 1 : 0;
      const newSlot = rig.surfaceSlots[nextIdx];
      const prof = SURFACE_PROFILES[validSurface];

      // Fade out previous surface slot cleanly over 120 ms
      oldSlot.gain.gain.cancelScheduledValues(now);
      oldSlot.gain.gain.setValueAtTime(oldSlot.gain.gain.value, now);
      oldSlot.gain.gain.linearRampToValueAtTime(0, now + SURFACE_CROSSFADE_SEC);

      // Prepare new surface slot filter and flip active index
      newSlot.surface = validSurface;
      newSlot.filter.type = prof.filterType;
      newSlot.filter.Q.setValueAtTime(prof.q, now);
      newSlot.filter.frequency.setValueAtTime(
        prof.baseFreq + Math.min(1, clampedSpeed) * prof.speedFreqSpan,
        now
      );
      newSlot.gain.gain.cancelScheduledValues(now);
      newSlot.gain.gain.setValueAtTime(newSlot.gain.gain.value, now);

      rig.activeSurfaceSlot = nextIdx;
      rig.currentSurface = validSurface;
    }

    const activeSlot = rig.surfaceSlots[rig.activeSurfaceSlot];
    const inactiveSlot = rig.surfaceSlots[rig.activeSurfaceSlot === 0 ? 1 : 0];
    const surfProfile = SURFACE_PROFILES[rig.currentSurface];

    if (isAirborne) {
      activeSlot.gain.gain.setTargetAtTime(0, now, 0.045);
      inactiveSlot.gain.gain.setTargetAtTime(0, now, 0.045);
      rig.surfaceRumbleGain.gain.setTargetAtTime(0, now, 0.045);
    } else {
      const speedNorm = Math.min(1.2, clampedSpeed);
      const targetSurfHz = surfProfile.baseFreq + speedNorm * surfProfile.speedFreqSpan;
      const targetSurfGain = surfProfile.gainScale * (0.25 + speedNorm * 0.75);
      activeSlot.filter.frequency.setTargetAtTime(targetSurfHz, now, 0.05);
      activeSlot.gain.gain.setTargetAtTime(targetSurfGain, now, SURFACE_CROSSFADE_SEC / 3);

      const rumbleHz = surfProfile.rumbleFreq * (0.85 + speedNorm * 0.45);
      rig.surfaceRumbleOsc.frequency.setTargetAtTime(rumbleHz, now, 0.06);
      rig.surfaceRumbleGain.gain.setTargetAtTime(
        surfProfile.rumbleGain * speedNorm,
        now,
        0.05
      );
    }

    // Rubber tire chirp modulated by cornering lateralSlip
    const clampedSlip = Math.max(0, Math.min(1.5, lateralSlip));
    if (!isAirborne && clampedSpeed >= 0.14 && clampedSlip > 0.28) {
      const slipNorm = Math.min(1, (clampedSlip - 0.28) / 0.68);
      const chirpHz =
        validSurface === 'mud' || validSurface === 'water'
          ? 640 + slipNorm * 340
          : 1120 + slipNorm * 680 + clampedSpeed * 160;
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

  /**
   * Plays an organic, surface-matched footstep foley burst for Explore walking.
   */
  public playFootstep(surface: SurfaceType = 'grass', intensity = 1.0): void {
    if (this.disposed || this.backgroundSuspended || !this.settings.sfxEnabled) return;
    const ctx = this.getReadyContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;
    const vol = Math.max(0.15, Math.min(1.4, intensity));
    const jitter = 0.92 + Math.random() * 0.16;

    switch (surface) {
      case 'wood': {
        // Warm hollow wooden plank knock
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(240 * jitter, now);
        osc.frequency.exponentialRampToValueAtTime(105 * jitter, now + 0.065);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.14 * vol, now + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
        osc.connect(gain);
        gain.connect(this.sfxBus);
        osc.start(now);
        osc.stop(now + 0.085);
        break;
      }

      case 'stone':
      case 'asphalt': {
        // Crisp rubber/cobblestone tap
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        const startHz = (surface === 'stone' ? 320 : 195) * jitter;
        osc.frequency.setValueAtTime(startHz, now);
        osc.frequency.exponentialRampToValueAtTime(startHz * 0.42, now + 0.048);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.11 * vol, now + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
        osc.connect(gain);
        gain.connect(this.sfxBus);
        osc.start(now);
        osc.stop(now + 0.062);

        const noise = ctx.createBufferSource();
        noise.buffer = this.getNoiseBuffer(ctx);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime((surface === 'stone' ? 2100 : 1200) * jitter, now);
        bp.Q.setValueAtTime(2.0, now);
        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.001, now);
        nGain.gain.linearRampToValueAtTime(0.065 * vol, now + 0.005);
        nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
        noise.connect(bp);
        bp.connect(nGain);
        nGain.connect(this.sfxBus);
        noise.start(now);
        noise.stop(now + 0.055);
        break;
      }

      case 'mud': {
        // Playful soft wet squelch
        const noise = ctx.createBufferSource();
        noise.buffer = this.getNoiseBuffer(ctx);
        const lp = ctx.createBiquadFilter();
        lp.type = 'bandpass';
        lp.Q.setValueAtTime(3.2, now);
        lp.frequency.setValueAtTime(980 * jitter, now);
        lp.frequency.exponentialRampToValueAtTime(260 * jitter, now + 0.09);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.15 * vol, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        noise.connect(lp);
        lp.connect(gain);
        gain.connect(this.sfxBus);
        noise.start(now);
        noise.stop(now + 0.11);
        break;
      }

      case 'water': {
        // Frothy splash step + tiny bubble bloop
        const noise = ctx.createBufferSource();
        noise.buffer = this.getNoiseBuffer(ctx);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(2600 * jitter, now);
        bp.Q.setValueAtTime(0.9, now);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.14 * vol, now + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        noise.connect(bp);
        bp.connect(gain);
        gain.connect(this.sfxBus);
        noise.start(now);
        noise.stop(now + 0.13);

        const bloop = ctx.createOscillator();
        const bGain = ctx.createGain();
        bloop.type = 'sine';
        bloop.frequency.setValueAtTime(340 * jitter, now + 0.01);
        bloop.frequency.exponentialRampToValueAtTime(640 * jitter, now + 0.07);
        bGain.gain.setValueAtTime(0.001, now + 0.01);
        bGain.gain.linearRampToValueAtTime(0.07 * vol, now + 0.02);
        bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
        bloop.connect(bGain);
        bGain.connect(this.sfxBus);
        bloop.start(now + 0.01);
        bloop.stop(now + 0.085);
        break;
      }

      case 'grass':
      default: {
        // Soft leafy brush step
        const noise = ctx.createBufferSource();
        noise.buffer = this.getNoiseBuffer(ctx);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1950 * jitter, now);
        bp.Q.setValueAtTime(1.1, now);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.095 * vol, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
        noise.connect(bp);
        bp.connect(gain);
        gain.connect(this.sfxBus);
        noise.start(now);
        noise.stop(now + 0.085);
        break;
      }
    }
  }

  /**
   * Distinct rising harmonic chime for Drift Mini-Turbo charge tiers 1, 2, and 3.
   */
  public playDriftTierChime(tier: 1 | 2 | 3): void {
    if (this.disposed || !this.settings.sfxEnabled) return;
    const ctx = this.getReadyContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;
    const chords: Record<1 | 2 | 3, number[]> = {
      1: [523.25, 659.25], // Blue spark: C5-E5
      2: [659.25, 783.99, 987.77], // Orange spark: E5-G5-B5
      3: [783.99, 1046.5, 1318.51, 1567.98], // Rainbow ultra spark: G5-C6-E6-G6
    };
    const notes = chords[tier] ?? chords[1];
    notes.forEach((hz, idx) => {
      const t = now + idx * 0.032;
      this.playGlockenspielNote(ctx, this.sfxBus!, hz, t, 0.24 + tier * 0.06, 0.16 + tier * 0.025);
    });
  }

  // =========================================================================
  // Core Gameplay Sound Effects
  // =========================================================================

  public playCountNote(num: number): void {
    if (this.disposed || !this.settings.sfxEnabled) return;
    const ctx = this.getReadyContext();
    if (!ctx || !this.sfxBus) return;

    const clamped = Math.max(1, Math.min(20, Math.round(num)));
    const freq = C_MAJOR_SCALE_HZ[clamped - 1] ?? C_MAJOR_SCALE_HZ[0];
    const now = ctx.currentTime;

    const highNoteScale = clamped > 10 ? 0.75 : 1.0;
    this.playMarimbaNote(ctx, this.sfxBus, freq, now, 0.42, 0.28 * highNoteScale);

    if (clamped > 10) {
      this.playMarimbaNote(ctx, this.sfxBus, freq * 0.5, now + 0.008, 0.44, 0.18);
    } else {
      this.playGlockenspielNote(ctx, this.sfxBus, freq * 2, now + 0.008, 0.38, 0.16 * highNoteScale);
    }

    const fifthFreq = freq * 1.5 <= 2200 ? freq * 1.5 : freq * 0.75;
    this.playGlockenspielNote(ctx, this.sfxBus, fifthFreq, now + 0.014, 0.28, 0.08 * highNoteScale);
  }

  public playDramaWhoosh(): void {
    if (this.disposed || !this.settings.sfxEnabled) return;
    const ctx = this.getReadyContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;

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
    this.playGlockenspielNote(ctx, this.sfxBus, 987.77, now, 0.14, 0.24);
    this.playGlockenspielNote(ctx, this.sfxBus, 1318.51, now + 0.065, 0.26, 0.28);
  }

  public playBumpSubtract(): void {
    if (this.disposed || !this.settings.sfxEnabled) return;
    const ctx = this.getReadyContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;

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
  // Real-Time Voice Lip-Sync Amplitude (AnalyserNode + Speech Fallback)
  // =========================================================================

  /**
   * Returns normalized voice amplitude in `0..1` suitable for driving character
   * mouth shapes every frame. Uses zero-allocation `AnalyserNode` RMS when studio
   * or family voice clips play, and `onboundary` syllable pulses + natural cadence
   * fallback when Web Speech synthesis is active.
   */
  public getVoiceAmplitude(): number {
    if (this.disposed || this.backgroundSuspended) {
      this.smoothedVoiceAmp = 0;
      return 0;
    }

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const dtMs = this.lastAmpReadAt > 0 ? Math.max(1, Math.min(100, nowMs - this.lastAmpReadAt)) : 16;
    this.lastAmpReadAt = nowMs;

    // 1) WebAudio studio/family clips via shared voice AnalyserNode
    if (this.activeVoiceSources.size > 0 && this.voiceAnalyser && this.voiceAnalyserData) {
      this.voiceAnalyser.getByteTimeDomainData(this.voiceAnalyserData as Uint8Array<ArrayBuffer>);
      let sumSq = 0;
      const len = this.voiceAnalyserData.length;
      for (let i = 0; i < len; i++) {
        const centered = (this.voiceAnalyserData[i] - 128) / 128;
        sumSq += centered * centered;
      }
      const rms = Math.sqrt(sumSq / len);
      const rawAmp = Math.min(1, rms * 4.6);
      this.smoothedVoiceAmp = this.smoothedVoiceAmp * 0.42 + rawAmp * 0.58;
      return this.smoothedVoiceAmp;
    }

    // 2) Web Speech synthesis via onboundary syllable pulses + rhythmic fallback
    const synthSpeaking =
      this.activeUtterances.size > 0 ||
      (typeof window !== 'undefined' &&
        'speechSynthesis' in window &&
        Boolean(window.speechSynthesis?.speaking));

    if (synthSpeaking) {
      // Exponential decay on boundary kick (~150 ms)
      this.speechBoundaryKick *= Math.exp(-dtMs / 135);

      const msSinceBoundary = nowMs - this.lastSpeechBoundaryAt;
      let targetAmp: number;
      if (this.lastSpeechBoundaryAt > 0 && msSinceBoundary < 320) {
        targetAmp = Math.min(1, 0.16 + this.speechBoundaryKick * 0.84);
      } else {
        // Organic syllable-flap fallback when browser doesn't emit onboundary
        const tSec = nowMs * 0.001;
        const primary = Math.abs(Math.sin(tSec * 12.2));
        const mod = 0.62 + 0.38 * Math.sin(tSec * 4.7 + 0.8);
        targetAmp = Math.min(0.88, 0.18 + primary * mod * 0.68);
      }
      this.smoothedVoiceAmp = this.smoothedVoiceAmp * 0.4 + targetAmp * 0.6;
      return this.smoothedVoiceAmp;
    }

    // Smooth decay back to resting mouth
    if (this.smoothedVoiceAmp > 0.005) {
      this.smoothedVoiceAmp *= Math.exp(-dtMs / 55);
      if (this.smoothedVoiceAmp < 0.005) this.smoothedVoiceAmp = 0;
    }
    return this.smoothedVoiceAmp;
  }

  public getActiveVoicePriority(): VoicePriority | null {
    return this.isVoiceBusy() ? this.activeVoicePriority : null;
  }

  public getQueuedVoiceCount(): number {
    this.purgeExpiredVoiceQueue();
    return this.voiceQueue.length;
  }

  // =========================================================================
  // 3-Tier Voice Pipeline + 4-Priority Voice Queue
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
    this.clearVoiceQueue();
    this.clearFollowUpSpeechTimer();
    this.stopActiveVoiceBuffers(0.02);
    this.cancelSpeech();
    this.activeVoicePriority = null;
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

  private clearVoiceQueue(): void {
    this.voiceQueue.length = 0;
    if (this.voiceQueueTimer !== null) {
      window.clearTimeout(this.voiceQueueTimer);
      this.voiceQueueTimer = null;
    }
  }

  private purgeExpiredVoiceQueue(): void {
    const now = Date.now();
    for (let i = this.voiceQueue.length - 1; i >= 0; i--) {
      if (this.voiceQueue[i].expiresAt <= now) {
        this.voiceQueue.splice(i, 1);
      }
    }
  }

  private scheduleVoiceQueueCheck(): void {
    if (this.disposed || this.voiceQueue.length === 0) return;
    if (this.voiceQueueTimer !== null) return;
    this.voiceQueueTimer = window.setTimeout(() => {
      this.voiceQueueTimer = null;
      this.drainVoiceQueue();
    }, VOICE_WAIT_WINDOW_MS);
  }

  private drainVoiceQueue(): void {
    if (this.disposed || !this.settings.voiceEnabled || this.backgroundSuspended) {
      this.clearVoiceQueue();
      return;
    }
    this.purgeExpiredVoiceQueue();
    if (this.voiceQueue.length === 0) {
      if (!this.isVoiceBusy()) {
        this.activeVoicePriority = null;
        this.setSpeechDuck(false);
      }
      return;
    }

    if (this.isVoiceBusy()) {
      this.scheduleVoiceQueueCheck();
      return;
    }

    // Pop highest-priority, earliest non-expired item
    this.voiceQueue.sort(
      (a, b) => VOICE_PRIORITY_RANK[b.priority] - VOICE_PRIORITY_RANK[a.priority] || a.id - b.id
    );
    const next = this.voiceQueue.shift();
    if (next) {
      next.execute();
    }
    if (this.voiceQueue.length > 0) {
      this.scheduleVoiceQueueCheck();
    }
  }

  /**
   * 4-priority voice scheduler implementing:
   * - Strict rule: `flavor` NEVER interrupts `teaching` or `critical` (nor `gameplay`)
   * - `critical` interrupts anything with an 80 ms fade-out
   * - `teaching` interrupts `flavor`/`gameplay` (80 ms fade), queues behind `critical`
   * - `gameplay` interrupts `flavor` (80 ms fade), waits up to 400 ms window behind `teaching`/`critical`
   * - `flavor` waits up to 400 ms window & expires cleanly if bus stays busy
   */
  private submitVoiceRequest(
    priority: VoicePriority,
    execute: () => void,
    expiryMs?: number
  ): void {
    if (this.disposed || !this.settings.voiceEnabled || this.backgroundSuspended) return;

    const busy = this.isVoiceBusy();
    const curPri = this.activeVoicePriority;

    if (!busy || curPri === null) {
      this.activeVoicePriority = priority;
      this.activeVoiceStartedAt = Date.now();
      execute();
      return;
    }

    const inRank = VOICE_PRIORITY_RANK[priority];
    const curRank = VOICE_PRIORITY_RANK[curPri];

    // STRICT: Flavor NEVER interrupts teaching, critical, gameplay, or active flavor!
    const shouldInterrupt =
      priority === 'critical' ||
      (priority === 'teaching' && curRank < VOICE_PRIORITY_RANK.critical) ||
      (priority === 'gameplay' && curPri === 'flavor');

    if (shouldInterrupt) {
      // Drop queued items of strictly lower priority than the interrupting request
      for (let i = this.voiceQueue.length - 1; i >= 0; i--) {
        if (VOICE_PRIORITY_RANK[this.voiceQueue[i].priority] < inRank) {
          this.voiceQueue.splice(i, 1);
        }
      }
      this.voiceSeqGen++;
      this.clearFollowUpSpeechTimer();
      this.stopActiveVoiceBuffers(VOICE_FADE_OUT_SEC);
      this.cancelSpeech(true);
      this.activeVoicePriority = priority;
      this.activeVoiceStartedAt = Date.now();
      execute();
      return;
    }

    // Cannot interrupt -> enqueue with expiry timestamp & 400 ms wait window
    const now = Date.now();
    const ttl = expiryMs ?? VOICE_DEFAULT_EXPIRY_MS[priority];

    // Keep queue compact: replace any older queued item of the same low priority
    if (priority === 'flavor' || priority === 'gameplay') {
      const existingIdx = this.voiceQueue.findIndex((item) => item.priority === priority);
      if (existingIdx >= 0) {
        this.voiceQueue.splice(existingIdx, 1);
      }
    }
    if (this.voiceQueue.length >= 6) {
      this.purgeExpiredVoiceQueue();
      if (this.voiceQueue.length >= 6) {
        this.voiceQueue.shift();
      }
    }

    this.voiceQueue.push({
      id: this.nextVoiceQueueId++,
      priority,
      createdAt: now,
      expiresAt: now + ttl,
      execute: () => {
        this.activeVoicePriority = priority;
        this.activeVoiceStartedAt = Date.now();
        execute();
      },
    });
    this.scheduleVoiceQueueCheck();
  }

  private recordVoiceEvent(
    clipIds: string[],
    speaker: VoiceSpeakerId,
    text: string | undefined,
    usedStudioClip: boolean,
    voiceName?: string,
    pitch?: number,
    mode?: 'clip' | 'speech',
    kind?: 'prompt' | 'celebration' | 'hint' | 'catchphrase',
    priority?: VoicePriority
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
      priority: priority ?? this.activeVoicePriority ?? undefined,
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
    const synthSpeaking =
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      Boolean(window.speechSynthesis?.speaking);
    return (
      this.activeVoiceSources.size > 0 ||
      this.activeUtterances.size > 0 ||
      this.speechDeferTimer !== null ||
      this.followUpSpeechTimer !== null ||
      (this.speechDuckActive && synthSpeaking)
    );
  }

  public playClip(
    clipId: string,
    fallbackText?: string,
    speaker: VoiceSpeakerId = 'announcer',
    priority: AnyVoicePriority = 'flavor'
  ): void {
    if (this.disposed || !this.settings.voiceEnabled) return;
    const resolvedText = fallbackText ?? getVoiceClipFallbackText(clipId);
    const normPri = normalizeVoicePriority(priority, 'teaching', 'flavor');

    this.submitVoiceRequest(normPri, () => {
      const seqGen = this.voiceSeqGen;
      const cached = this.getCachedClipBuffer(clipId);
      if (cached) {
        this.recordVoiceEvent([clipId], speaker, resolvedText, true, undefined, undefined, 'clip', undefined, normPri);
        const played = this.playVoiceBufferSequence([cached], normPri);
        if (!played && resolvedText && resolvedText.trim()) {
          this.speakWithCharacterProfileImmediate(
            speaker,
            resolvedText,
            normPri,
            [clipId]
          );
        }
        return;
      }

      if (this.hasClipAvailable(clipId)) {
        this.recordVoiceEvent([clipId], speaker, resolvedText, true, undefined, undefined, 'clip', undefined, normPri);
      }
      void this.playClipAsync(clipId, resolvedText, speaker, normPri, seqGen);
    });
  }

  private async playClipAsync(
    clipId: string,
    fallbackText: string | undefined,
    speaker: VoiceSpeakerId,
    priority: VoicePriority,
    seqGen: number
  ): Promise<void> {
    const buf = await this.resolveClipBuffer(clipId);
    if (this.disposed || !this.settings.voiceEnabled || seqGen !== this.voiceSeqGen) {
      return;
    }
    if (buf) {
      this.recordVoiceEvent([clipId], speaker, fallbackText, true, undefined, undefined, 'clip', undefined, priority);
      const played = this.playVoiceBufferSequence([buf], priority);
      if (!played && fallbackText && fallbackText.trim()) {
        this.speakWithCharacterProfileImmediate(speaker, fallbackText, priority, [clipId]);
      }
      return;
    }
    if (fallbackText && fallbackText.trim()) {
      this.speakWithCharacterProfileImmediate(speaker, fallbackText, priority);
    } else {
      this.onVoicePlaybackFinished();
    }
  }

  public playClipSequence(
    clipIds: string[],
    fallbackText?: string,
    speaker: VoiceSpeakerId = 'announcer',
    priority: AnyVoicePriority = 'teaching',
    overlapSec = 0.04
  ): void {
    if (this.disposed || !this.settings.voiceEnabled || clipIds.length === 0) return;
    const normPri = normalizeVoicePriority(priority, 'teaching', 'gameplay');

    this.submitVoiceRequest(normPri, () => {
      const seqGen = this.voiceSeqGen;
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
        this.recordVoiceEvent(clipIds, speaker, fallbackText, true, undefined, undefined, 'clip', undefined, normPri);
        const played = this.playVoiceBufferSequence(cachedBuffers, normPri, overlapSec);
        if (!played && fallbackText && fallbackText.trim()) {
          this.speakWithCharacterProfileImmediate(speaker, fallbackText, normPri, clipIds);
        }
        return;
      }

      if (clipIds.every((id) => this.hasClipAvailable(id))) {
        this.recordVoiceEvent(clipIds, speaker, fallbackText, true, undefined, undefined, 'clip', undefined, normPri);
      }
      void this.playClipSequenceAsync(clipIds, fallbackText, speaker, normPri, overlapSec, seqGen);
    });
  }

  private async playClipSequenceAsync(
    clipIds: string[],
    fallbackText: string | undefined,
    speaker: VoiceSpeakerId,
    priority: VoicePriority,
    overlapSec: number,
    seqGen: number
  ): Promise<void> {
    const resolved = await Promise.all(clipIds.map((id) => this.resolveClipBuffer(id)));
    if (this.disposed || !this.settings.voiceEnabled || seqGen !== this.voiceSeqGen) {
      return;
    }

    const readyBuffers = resolved.filter((b): b is AudioBuffer => Boolean(b));
    if (readyBuffers.length === clipIds.length) {
      this.recordVoiceEvent(clipIds, speaker, fallbackText, true, undefined, undefined, 'clip', undefined, priority);
      const played = this.playVoiceBufferSequence(readyBuffers, priority, overlapSec);
      if (!played && fallbackText && fallbackText.trim()) {
        this.speakWithCharacterProfileImmediate(speaker, fallbackText, priority, clipIds);
      }
      return;
    }

    if (fallbackText && fallbackText.trim()) {
      this.speakWithCharacterProfileImmediate(speaker, fallbackText, priority);
    } else {
      this.onVoicePlaybackFinished();
    }
  }

  public playClipThenSpeak(
    clipId: string,
    speaker: VoiceSpeakerId,
    text: string,
    priority: AnyVoicePriority = 'teaching',
    clipSpokenText?: string
  ): void {
    if (this.disposed || !this.settings.voiceEnabled) return;
    const normPri = normalizeVoicePriority(priority, 'teaching', 'gameplay');

    this.submitVoiceRequest(normPri, () => {
      const seqGen = this.voiceSeqGen;
      const trimmedText = text.trim();
      const skipFollowUp =
        !trimmedText ||
        (clipSpokenText !== undefined &&
          clipSpokenText.trim().toLowerCase() === trimmedText.toLowerCase());

      if (this.hasClipAvailable(clipId)) {
        this.recordVoiceEvent([clipId], speaker, trimmedText, true, undefined, undefined, 'clip', undefined, normPri);
      }

      const cached = this.getCachedClipBuffer(clipId);
      if (cached) {
        this.recordVoiceEvent([clipId], speaker, trimmedText, true, undefined, undefined, 'clip', undefined, normPri);
        const played = this.playVoiceBufferSequence(
          [cached],
          normPri,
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
                  this.speakWithCharacterProfileImmediate(speaker, trimmedText, normPri, [clipId]);
                }, 60);
              }
        );
        if (!played && trimmedText) {
          this.speakWithCharacterProfileImmediate(speaker, trimmedText, normPri, [clipId]);
        }
        return;
      }

      void this.playClipThenSpeakAsync(clipId, speaker, trimmedText, skipFollowUp, normPri, seqGen);
    });
  }

  private async playClipThenSpeakAsync(
    clipId: string,
    speaker: VoiceSpeakerId,
    trimmedText: string,
    skipFollowUp: boolean,
    priority: VoicePriority,
    seqGen: number
  ): Promise<void> {
    const buf = await this.resolveClipBuffer(clipId);
    if (this.disposed || !this.settings.voiceEnabled || seqGen !== this.voiceSeqGen) {
      return;
    }

    if (buf) {
      this.recordVoiceEvent([clipId], speaker, trimmedText, true, undefined, undefined, 'clip', undefined, priority);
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
                this.speakWithCharacterProfileImmediate(speaker, trimmedText, priority, [clipId]);
              }, 60);
            }
      );
      if (!played && trimmedText) {
        this.speakWithCharacterProfileImmediate(speaker, trimmedText, priority, [clipId]);
      }
      return;
    }

    if (trimmedText) {
      this.speakWithCharacterProfileImmediate(speaker, trimmedText, priority);
    } else {
      this.onVoicePlaybackFinished();
    }
  }

  public playCharacterCatchphrase(
    id: NumberblockId,
    priority: AnyVoicePriority = 'gameplay'
  ): void {
    if (this.disposed || !this.settings.voiceEnabled) return;
    const spec = NUMBERBLOCK_SPECS[id];
    const clipId = `char_${id}_catchphrase`;
    const normPri = normalizeVoicePriority(priority, 'gameplay', 'flavor');
    if (id <= 10 || this.hasClipAvailable(clipId)) {
      this.playClip(clipId, spec.catchphrase, id, normPri);
      return;
    }
    this.submitVoiceRequest(normPri, () => {
      this.speakWithCharacterProfileImmediate(
        id,
        spec.catchphrase,
        normPri,
        undefined,
        'catchphrase'
      );
    });
  }

  public speakCharacterPrompt(
    speaker: VoiceSpeakerId,
    text: string,
    priority: AnyVoicePriority = 'teaching'
  ): void {
    if (this.disposed || !this.settings.voiceEnabled) return;
    const normalized = normalizeMathSpeech(text);
    if (!normalized) return;
    const normPri = normalizeVoicePriority(priority, 'teaching', 'teaching');

    this.submitVoiceRequest(normPri, () => {
      this.speakWithCharacterProfileImmediate(speaker, normalized, normPri, [], 'prompt');
    });
  }

  public speakCharacterCelebration(
    speaker: VoiceSpeakerId,
    text: string,
    priority: AnyVoicePriority = 'gameplay'
  ): void {
    if (this.disposed || !this.settings.voiceEnabled) return;
    const normalized = normalizeMathSpeech(text);
    if (!normalized) return;
    const normPri = normalizeVoicePriority(priority, 'gameplay', 'flavor');

    this.submitVoiceRequest(normPri, () => {
      this.speakWithCharacterProfileImmediate(speaker, normalized, normPri, [], 'celebration');
    });
  }

  public speakCharacterHint(speaker: VoiceSpeakerId, text: string): void {
    if (this.disposed || !this.settings.voiceEnabled) return;
    const normalized = normalizeMathSpeech(text);
    if (!normalized) return;

    this.submitVoiceRequest('teaching', () => {
      this.speakWithCharacterProfileImmediate(speaker, normalized, 'teaching', [], 'hint');
    });
  }

  public playCharacterCelebration(
    speaker: VoiceSpeakerId,
    text: string,
    priority: AnyVoicePriority = 'gameplay'
  ): void {
    if (this.disposed || !this.settings.voiceEnabled) return;
    const normPri = normalizeVoicePriority(priority, 'gameplay', 'flavor');
    if (speaker === 1) {
      this.playClip('one_wins_trophy', text, 1, normPri);
      return;
    }
    if (
      typeof speaker === 'number' &&
      speaker >= 2 &&
      (speaker <= 10 || this.hasClipAvailable(`num_${speaker}`))
    ) {
      this.playClipSequence(
        [`num_${speaker}`, 'cheer_hooray'],
        text,
        speaker,
        normPri,
        0.04
      );
      return;
    }
    if (typeof speaker === 'number' && speaker > 10) {
      this.playClipThenSpeak('cheer_hooray', speaker, text, normPri);
      return;
    }
    this.playClip('cheer_hooray', text, speaker, normPri);
  }

  public speakCharacter(
    speaker: VoiceSpeakerId,
    text: string,
    clipId?: string,
    priority: AnyVoicePriority = 'flavor'
  ): void {
    if (this.disposed || !this.settings.voiceEnabled) return;
    const normPri = normalizeVoicePriority(priority, 'teaching', 'flavor');
    if (clipId) {
      this.playClip(clipId, text, speaker, normPri);
      return;
    }
    this.submitVoiceRequest(normPri, () => {
      this.speakWithCharacterProfileImmediate(speaker, text, normPri);
    });
  }

  public speak(text: string, priority: AnyVoicePriority = 'flavor'): void {
    if (this.disposed || !this.settings.voiceEnabled) return;
    const normPri = normalizeVoicePriority(priority, 'teaching', 'flavor');
    this.submitVoiceRequest(normPri, () => {
      this.speakWithCharacterProfileImmediate('announcer', text, normPri);
    });
  }

  public speakNumber(num: number, speaker?: VoiceSpeakerId): void {
    if (this.disposed) return;
    const clamped = Math.max(1, Math.min(20, Math.round(num))) as NumberblockId;
    this.playCountNote(clamped);
    this.playClip(
      `num_${clamped}`,
      `${NUMBER_WORDS[clamped]}!`,
      speaker ?? clamped,
      'teaching'
    );
  }

  public speakEquation(
    left: number,
    op: MathOperator,
    right: number,
    result: number
  ): void {
    if (this.disposed || !this.settings.voiceEnabled) return;

    this.submitVoiceRequest('teaching', () => {
      const seqGen = this.voiceSeqGen;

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

      const heroClipId = getEquationClipId(left, op, right, result);
      const cachedHero = this.getCachedClipBuffer(heroClipId);
      if (cachedHero) {
        this.recordVoiceEvent([heroClipId], 'announcer', fallbackText, true, undefined, undefined, 'clip', undefined, 'teaching');
        const played = this.playVoiceBufferSequence([cachedHero], 'teaching');
        if (!played) {
          this.speakWithCharacterProfileImmediate('announcer', fallbackText, 'teaching', [heroClipId]);
        }
        return;
      }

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
        this.recordVoiceEvent(modularIds, 'announcer', fallbackText, true, undefined, undefined, 'clip', undefined, 'teaching');
        const played = this.playVoiceBufferSequence(cachedModular, 'teaching', 0.06);
        if (!played) {
          this.speakWithCharacterProfileImmediate('announcer', fallbackText, 'teaching', modularIds);
        }
        return;
      }

      if (this.hasClipAvailable(heroClipId)) {
        this.recordVoiceEvent([heroClipId], 'announcer', fallbackText, true, undefined, undefined, 'clip', undefined, 'teaching');
      } else if (modularIds.every((id) => this.hasClipAvailable(id))) {
        this.recordVoiceEvent(modularIds, 'announcer', fallbackText, true, undefined, undefined, 'clip', undefined, 'teaching');
      }

      void this.speakEquationAsync(heroClipId, modularIds, fallbackText, seqGen);
    });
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
      this.recordVoiceEvent([heroClipId], 'announcer', fallbackText, true, undefined, undefined, 'clip', undefined, 'teaching');
      const played = this.playVoiceBufferSequence([heroBuf], 'teaching');
      if (!played) {
        this.speakWithCharacterProfileImmediate('announcer', fallbackText, 'teaching', [heroClipId]);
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
      this.recordVoiceEvent(modularIds, 'announcer', fallbackText, true, undefined, undefined, 'clip', undefined, 'teaching');
      const played = this.playVoiceBufferSequence(readyModular, 'teaching', 0.06);
      if (!played) {
        this.speakWithCharacterProfileImmediate('announcer', fallbackText, 'teaching', modularIds);
      }
      return;
    }

    this.speakWithCharacterProfileImmediate('announcer', fallbackText, 'teaching');
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.voiceSeqGen++;
    this.musicShouldPlay = false;
    this.finalStretchActive = false;
    this.boostIntensityActive = false;
    this.musicPuzzleFocus = false;
    this.clearVoiceQueue();
    this.teardownScheduler();
    this.teardownKartMotionRig();
    this.teardownSpatialPool();
    this.clearFollowUpSpeechTimer();
    this.stopActiveVoiceBuffers(0);
    this.cancelSpeech();
    this.unbindSpeechVoices();

    this.geminiBuffers.clear();
    this.geminiRawClips.clear();
    this.familyBuffers.clear();
    this.familyBlobs.clear();
    this.decodingPromises.clear();
    this.loadedStems.clear();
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
    this.engineBus = null;
    this.sfxBus = null;
    this.reverbSendGain = null;
    this.reverbConvolver = null;
    this.voiceBus = null;
    this.voiceAnalyser = null;
    this.voiceAnalyserData = null;
    this.noiseBuffer = null;
  }

  // =========================================================================
  // Internal Audio Context & Routing (Full Sidechain + Reverb + AnalyserNode)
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
      const now = ctx.currentTime;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-12, now);
      compressor.knee.setValueAtTime(16, now);
      compressor.ratio.setValueAtTime(3.5, now);
      compressor.attack.setValueAtTime(0.005, now);
      compressor.release.setValueAtTime(0.15, now);

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.95, now);

      // Music bus (-10 dB sidechain)
      const musicBus = ctx.createGain();
      musicBus.gain.setValueAtTime(
        this.dramaSlowMoActive
          ? BASE_MUSIC_GAIN * 0.24
          : this.speechDuckActive
            ? BASE_MUSIC_GAIN * DUCK_MUSIC_MULT
            : BASE_MUSIC_GAIN,
        now
      );

      const musicFilter = ctx.createBiquadFilter();
      musicFilter.type = 'lowpass';
      musicFilter.frequency.setValueAtTime(this.dramaSlowMoActive ? 420 : 18000, now);
      musicFilter.Q.setValueAtTime(0.85, now);

      // Engine bus (-8 dB sidechain: kart purr, surface foley, spatial rival karts)
      const engineBus = ctx.createGain();
      engineBus.gain.setValueAtTime(
        this.speechDuckActive ? BASE_ENGINE_GAIN * DUCK_ENGINE_MULT : BASE_ENGINE_GAIN,
        now
      );

      // SFX bus (-4 dB sidechain + shared short reverb/tunnel send)
      const sfxBus = ctx.createGain();
      sfxBus.gain.setValueAtTime(
        this.speechDuckActive ? BASE_SFX_GAIN * DUCK_SFX_MULT : BASE_SFX_GAIN,
        now
      );

      let reverbSendGain: GainNode | null = null;
      let reverbConvolver: ConvolverNode | null = null;
      if (typeof ctx.createConvolver === 'function') {
        try {
          reverbSendGain = ctx.createGain();
          reverbSendGain.gain.setValueAtTime(this.tunnelReverbActive ? 0.42 : 0.12, now);
          reverbConvolver = ctx.createConvolver();
          reverbConvolver.buffer = this.createShortReverbImpulse(ctx, 0.42, 2.4);
          sfxBus.connect(reverbSendGain);
          reverbSendGain.connect(reverbConvolver);
          reverbConvolver.connect(masterGain);
        } catch {
          reverbSendGain = null;
          reverbConvolver = null;
        }
      }

      // Voice bus -> shared AnalyserNode for real-time lip-sync -> masterGain
      const voiceBus = ctx.createGain();
      voiceBus.gain.setValueAtTime(1.18, now);

      let voiceAnalyser: AnalyserNode | null = null;
      if (typeof ctx.createAnalyser === 'function') {
        voiceAnalyser = ctx.createAnalyser();
        voiceAnalyser.fftSize = 256;
        voiceAnalyser.smoothingTimeConstant = 0.55;
        this.voiceAnalyserData = new Uint8Array(voiceAnalyser.fftSize);
        voiceBus.connect(voiceAnalyser);
        voiceAnalyser.connect(masterGain);
      } else {
        voiceBus.connect(masterGain);
      }

      musicBus.connect(musicFilter);
      musicFilter.connect(masterGain);
      engineBus.connect(masterGain);
      sfxBus.connect(masterGain);
      masterGain.connect(compressor);
      compressor.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = masterGain;
      this.musicBus = musicBus;
      this.musicFilter = musicFilter;
      this.engineBus = engineBus;
      this.sfxBus = sfxBus;
      this.reverbSendGain = reverbSendGain;
      this.reverbConvolver = reverbConvolver;
      this.voiceBus = voiceBus;
      this.voiceAnalyser = voiceAnalyser;

      ctx.onstatechange = (): void => {
        if (this.disposed) return;
        this.notifyAudioState();
        if (
          ctx.state === 'running' &&
          !this.backgroundSuspended &&
          this.musicShouldPlay &&
          this.settings.musicEnabled &&
          this.musicTimerId === null &&
          this.activeStemSources.size === 0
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

  private createShortReverbImpulse(
    ctx: AudioContext,
    durationSec: number,
    decay: number
  ): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        data[i] = (Math.random() * 2 - 1) * env * 0.55;
      }
    }
    return impulse;
  }

  private getReadyContext(): AudioContext | null {
    if (this.backgroundSuspended) return null;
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
  // Spatial Pool Helpers
  // =========================================================================

  private createPanner(ctx: AudioContext, refDistance: number, maxDistance: number): PannerNode {
    const p = ctx.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = refDistance;
    p.maxDistance = maxDistance;
    p.rolloffFactor = 1.3;
    return p;
  }

  private setPannerPosition(panner: PannerNode, pos: Vec3Like, now: number): void {
    if (panner.positionX) {
      panner.positionX.setTargetAtTime(pos.x, now, 0.04);
      panner.positionY.setTargetAtTime(pos.y, now, 0.04);
      panner.positionZ.setTargetAtTime(pos.z, now, 0.04);
    } else if (typeof panner.setPosition === 'function') {
      panner.setPosition(pos.x, pos.y, pos.z);
    }
  }

  private updateAudioListener(
    ctx: AudioContext,
    pos: Vec3Like,
    fwd: Vec3Like,
    now: number
  ): void {
    const listener = ctx.listener;
    if (!listener) return;
    const len = Math.hypot(fwd.x, fwd.y, fwd.z) || 1;
    const fx = fwd.x / len;
    const fy = fwd.y / len;
    const fz = fwd.z / len;

    try {
      if (listener.positionX && listener.forwardX && listener.upX) {
        listener.positionX.setTargetAtTime(pos.x, now, 0.03);
        listener.positionY.setTargetAtTime(pos.y, now, 0.03);
        listener.positionZ.setTargetAtTime(pos.z, now, 0.03);
        listener.forwardX.setTargetAtTime(fx, now, 0.03);
        listener.forwardY.setTargetAtTime(fy, now, 0.03);
        listener.forwardZ.setTargetAtTime(fz, now, 0.03);
        listener.upX.setValueAtTime(0, now);
        listener.upY.setValueAtTime(1, now);
        listener.upZ.setValueAtTime(0, now);
      } else {
        listener.setPosition?.(pos.x, pos.y, pos.z);
        listener.setOrientation?.(fx, fy, fz, 0, 1, 0);
      }
    } catch {
      // Ignore listener scheduling quirks
    }
  }

  private ensureSpatialPool(ctx: AudioContext): SpatialAudioPool | null {
    if (this.spatialPool) return this.spatialPool;
    if (typeof ctx.createPanner !== 'function' || !this.engineBus || !this.sfxBus) {
      return null;
    }

    const now = ctx.currentTime;
    const noiseBuf = this.getNoiseBuffer(ctx);

    // 4 pooled rival kart spatial emitters
    const rivals: SpatialRivalSlot[] = [];
    for (let i = 0; i < 4; i++) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(60 + i * 3, now);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(280, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, now);

      const panner = this.createPanner(ctx, 6, 65);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(panner);
      panner.connect(this.engineBus);
      osc.start(now);

      rivals.push({ osc, filter, gain, panner });
    }

    // Waterfall spatial ambient slot
    const wfNoise = ctx.createBufferSource();
    wfNoise.buffer = noiseBuf;
    wfNoise.loop = true;
    const wfFilter = ctx.createBiquadFilter();
    wfFilter.type = 'lowpass';
    wfFilter.frequency.setValueAtTime(850, now);
    const wfGain = ctx.createGain();
    wfGain.gain.setValueAtTime(0, now);
    const wfPanner = this.createPanner(ctx, 10, 95);
    wfNoise.connect(wfFilter);
    wfFilter.connect(wfGain);
    wfGain.connect(wfPanner);
    wfPanner.connect(this.sfxBus);
    wfNoise.start(now);

    // Fountain spatial ambient slot
    const ftNoise = ctx.createBufferSource();
    ftNoise.buffer = noiseBuf;
    ftNoise.loop = true;
    const ftFilter = ctx.createBiquadFilter();
    ftFilter.type = 'bandpass';
    ftFilter.frequency.setValueAtTime(2300, now);
    ftFilter.Q.setValueAtTime(1.6, now);
    const ftGain = ctx.createGain();
    ftGain.gain.setValueAtTime(0, now);
    const ftPanner = this.createPanner(ctx, 5, 55);
    ftNoise.connect(ftFilter);
    ftFilter.connect(ftGain);
    ftGain.connect(ftPanner);
    ftPanner.connect(this.sfxBus);
    ftNoise.start(now);

    // Waving friend gentle spatial sparkle slot
    const frOsc = ctx.createOscillator();
    frOsc.type = 'sine';
    frOsc.frequency.setValueAtTime(659.25, now);
    const frLfo = ctx.createOscillator();
    frLfo.type = 'sine';
    frLfo.frequency.setValueAtTime(2.6, now);
    const frLfoGain = ctx.createGain();
    frLfoGain.gain.setValueAtTime(14, now);
    frLfo.connect(frLfoGain);
    frLfoGain.connect(frOsc.frequency);

    const frGain = ctx.createGain();
    frGain.gain.setValueAtTime(0, now);
    const frPanner = this.createPanner(ctx, 4, 36);
    frOsc.connect(frGain);
    frGain.connect(frPanner);
    frPanner.connect(this.sfxBus);
    frOsc.start(now);
    frLfo.start(now);

    this.spatialPool = {
      rivals,
      waterfall: { noise: wfNoise, filter: wfFilter, gain: wfGain, panner: wfPanner },
      fountain: { noise: ftNoise, filter: ftFilter, gain: ftGain, panner: ftPanner },
      friend: { osc: frOsc, lfo: frLfo, lfoGain: frLfoGain, gain: frGain, panner: frPanner },
    };
    return this.spatialPool;
  }

  private teardownSpatialPool(): void {
    if (!this.spatialPool) return;
    const pool = this.spatialPool;
    this.spatialPool = null;
    const nodes: AudioNode[] = [];
    for (const r of pool.rivals) {
      nodes.push(r.osc, r.filter, r.gain, r.panner);
    }
    nodes.push(
      pool.waterfall.noise,
      pool.waterfall.filter,
      pool.waterfall.gain,
      pool.waterfall.panner,
      pool.fountain.noise,
      pool.fountain.filter,
      pool.fountain.gain,
      pool.fountain.panner,
      pool.friend.osc,
      pool.friend.lfo,
      pool.friend.lfoGain,
      pool.friend.gain,
      pool.friend.panner
    );
    for (const node of nodes) {
      try {
        if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
          (node as OscillatorNode).stop();
        }
      } catch {
        // Ignore
      }
      try {
        node.disconnect();
      } catch {
        // Ignore
      }
    }
  }

  // =========================================================================
  // Continuous Pedal-Kart Motion & Dual-Slot Surface Foley Rig
  // =========================================================================

  private createSurfaceSlot(
    ctx: AudioContext,
    dest: AudioNode,
    surface: SurfaceType
  ): SurfaceFoleySlot {
    const now = ctx.currentTime;
    const prof = SURFACE_PROFILES[surface];
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = prof.filterType;
    filter.frequency.setValueAtTime(prof.baseFreq, now);
    filter.Q.setValueAtTime(prof.q, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    noise.start(now);

    return { noise, filter, gain, surface };
  }

  private ensureKartMotionRig(ctx: AudioContext, dest: AudioNode): KartMotionRig {
    if (this.kartRig) return this.kartRig;

    const now = ctx.currentTime;

    const purrOsc = ctx.createOscillator();
    purrOsc.type = 'triangle';
    purrOsc.frequency.setValueAtTime(52, now);

    const purrFilter = ctx.createBiquadFilter();
    purrFilter.type = 'lowpass';
    purrFilter.frequency.setValueAtTime(220, now);
    purrFilter.Q.setValueAtTime(1.2, now);

    const purrGain = ctx.createGain();
    purrGain.gain.setValueAtTime(0, now);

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

    const subOsc = ctx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(26, now);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0, now);

    subOsc.connect(subGain);
    subGain.connect(dest);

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

    // Dual crossfading surface foley loops + tactile road/plank rumble
    const slotA = this.createSurfaceSlot(ctx, dest, 'asphalt');
    const slotB = this.createSurfaceSlot(ctx, dest, 'grass');

    const surfaceRumbleOsc = ctx.createOscillator();
    surfaceRumbleOsc.type = 'triangle';
    surfaceRumbleOsc.frequency.setValueAtTime(68, now);
    const surfaceRumbleGain = ctx.createGain();
    surfaceRumbleGain.gain.setValueAtTime(0, now);
    surfaceRumbleOsc.connect(surfaceRumbleGain);
    surfaceRumbleGain.connect(dest);

    purrOsc.start(now);
    harmonicOsc.start(now);
    subOsc.start(now);
    chugLfo.start(now);
    boostOscA.start(now);
    boostOscB.start(now);
    chirpNoise.start(now);
    surfaceRumbleOsc.start(now);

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
      surfaceSlots: [slotA, slotB],
      activeSurfaceSlot: 0,
      currentSurface: 'asphalt',
      surfaceRumbleOsc,
      surfaceRumbleGain,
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
      this.kartRig.surfaceSlots[0].gain.gain.setTargetAtTime(0, now, 0.04);
      this.kartRig.surfaceSlots[1].gain.gain.setTargetAtTime(0, now, 0.04);
      this.kartRig.surfaceRumbleGain.gain.setTargetAtTime(0, now, 0.04);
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
      rig.surfaceSlots[0].noise,
      rig.surfaceSlots[0].filter,
      rig.surfaceSlots[0].gain,
      rig.surfaceSlots[1].noise,
      rig.surfaceSlots[1].filter,
      rig.surfaceSlots[1].gain,
      rig.surfaceRumbleOsc,
      rig.surfaceRumbleGain,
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

      const entries: Array<[string, string]> = [];
      for (const clipId of Object.keys(manifest.clips)) {
        const rawPath = resolveManifestClipPath(manifest, clipId);
        if (rawPath) {
          entries.push([clipId, rawPath]);
        }
      }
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

  private stopActiveVoiceBuffers(fadeOutSec = VOICE_FADE_OUT_SEC): void {
    this.voicePlaybackGen++;
    const groups = Array.from(this.activeVoiceGroups);
    this.activeVoiceGroups.clear();
    this.activeVoiceSources.clear();

    const ctx = this.ctx;
    const useFade = Boolean(ctx && ctx.state === 'running' && fadeOutSec > 0.005);

    for (const group of groups) {
      if (useFade && ctx) {
        const now = ctx.currentTime;
        try {
          group.fadeGain.gain.cancelScheduledValues(now);
          group.fadeGain.gain.setValueAtTime(group.fadeGain.gain.value, now);
          group.fadeGain.gain.linearRampToValueAtTime(0.0001, now + fadeOutSec);
        } catch {
          // Ignore gain schedule errors
        }
        for (const src of group.sources) {
          src.onended = null;
          try {
            src.stop(now + fadeOutSec + 0.01);
          } catch {
            // Ignore
          }
        }
        const stopDelayMs = Math.ceil((fadeOutSec + 0.025) * 1000);
        window.setTimeout(() => {
          for (const src of group.sources) {
            try {
              src.disconnect();
            } catch {
              // Ignore
            }
          }
          try {
            group.fadeGain.disconnect();
          } catch {
            // Ignore
          }
        }, stopDelayMs);
      } else {
        for (const src of group.sources) {
          try {
            src.onended = null;
            src.stop();
          } catch {
            // Ignore
          }
          try {
            src.disconnect();
          } catch {
            // Ignore
          }
        }
        try {
          group.fadeGain.disconnect();
        } catch {
          // Ignore
        }
      }
    }
  }

  private onVoicePlaybackFinished(): void {
    if (this.disposed) return;
    if (!this.isVoiceBusy()) {
      this.activeVoicePriority = null;
      this.purgeExpiredVoiceQueue();
      if (this.voiceQueue.length > 0) {
        this.drainVoiceQueue();
      } else {
        this.setSpeechDuck(false);
      }
    }
  }

  private playVoiceBufferSequence(
    buffers: AudioBuffer[],
    priority: VoicePriority,
    overlapSec = 0,
    onComplete?: () => void
  ): boolean {
    if (this.disposed || this.backgroundSuspended || buffers.length === 0) return false;

    const ctx = this.getReadyContext();
    if (!ctx || !this.voiceBus) return false;

    const playbackGen = ++this.voicePlaybackGen;
    const now = ctx.currentTime;

    // Dedicated fade-in/fade-out envelope gain so interruptions never click
    const fadeGain = ctx.createGain();
    fadeGain.gain.setValueAtTime(0.001, now);
    fadeGain.gain.linearRampToValueAtTime(1.0, now + 0.014);
    fadeGain.connect(this.voiceBus);

    const group: ActiveVoicePlaybackGroup = {
      fadeGain,
      sources: new Set<AudioBufferSourceNode>(),
      priority,
      gen: playbackGen,
    };
    this.activeVoiceGroups.add(group);
    this.activeVoicePriority = priority;
    this.setSpeechDuck(true);

    let cursorTime = now + 0.012;
    let remaining = buffers.length;
    let completed = false;

    for (let i = 0; i < buffers.length; i++) {
      const buffer = buffers[i];
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(fadeGain);

      this.activeVoiceSources.add(src);
      group.sources.add(src);

      src.onended = () => {
        this.activeVoiceSources.delete(src);
        group.sources.delete(src);
        try {
          src.disconnect();
        } catch {
          // Ignore
        }
        remaining--;
        if (!completed && remaining <= 0) {
          completed = true;
          this.activeVoiceGroups.delete(group);
          try {
            fadeGain.disconnect();
          } catch {
            // Ignore
          }
          if (!this.disposed && playbackGen === this.voicePlaybackGen) {
            if (onComplete) {
              onComplete();
            } else {
              this.onVoicePlaybackFinished();
            }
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
  // 4-Layer Adaptive Music Lookahead Scheduler + Stem Playback
  // =========================================================================

  private resolveCurrentStemThemeKey(): string {
    if (this.currentMusicMode === 'explore' && this.activeMusicRealm) {
      const realmKey = `explore_${this.activeMusicRealm}`;
      if (this.loadedStems.has(realmKey)) {
        return realmKey;
      }
    }
    return this.currentMusicMode;
  }

  private computeDesiredLayerMix(): MusicLayerMix {
    let base: MusicLayerMix;
    if (this.musicPuzzleFocus) {
      // Strip down cleanly to calm harmonic bed + gentle sparkle on puzzles!
      base = { bed: 0.92, rhythm: 0.08, melody: 0.14, sparkle: 0.88 };
    } else if (this.currentMusicMode === 'race') {
      if (this.boostIntensityActive || this.finalStretchActive) {
        base = { bed: 0.95, rhythm: 1.15, melody: 1.12, sparkle: 1.15 };
      } else {
        base = { bed: 0.88, rhythm: 0.94, melody: 1.0, sparkle: 0.52 };
      }
    } else if (this.currentMusicMode === 'explore') {
      base = { bed: 0.92, rhythm: 0.62, melody: 0.96, sparkle: 0.68 };
    } else if (this.currentMusicMode === 'podium') {
      base = { bed: 0.92, rhythm: 0.82, melody: 1.0, sparkle: 0.95 };
    } else {
      base = { bed: 0.9, rhythm: 0.72, melody: 0.95, sparkle: 0.72 };
    }

    if (this.customLayerTargets) {
      return {
        bed: this.customLayerTargets.bed ?? base.bed,
        rhythm: this.customLayerTargets.rhythm ?? base.rhythm,
        melody: this.customLayerTargets.melody ?? base.melody,
        sparkle: this.customLayerTargets.sparkle ?? base.sparkle,
      };
    }
    return base;
  }

  private applyMusicLayerTargetsAt(when: number, fadeDur = 0.34): void {
    if (!this.musicLayers) return;
    const target = this.computeDesiredLayerMix();
    const layers = this.musicLayers;

    const ramp = (g: GainNode, val: number): void => {
      try {
        g.gain.cancelScheduledValues(when);
        g.gain.setValueAtTime(g.gain.value, when);
        g.gain.linearRampToValueAtTime(Math.max(0.0001, val), when + fadeDur);
      } catch {
        // Ignore
      }
    };

    ramp(layers.bedGain, target.bed);
    ramp(layers.rhythmGain, target.rhythm);
    ramp(layers.melodyGain, target.melody);
    ramp(layers.sparkleGain, target.sparkle);

    this.appliedLayerMix = target;
    this.layerMixDirty = false;
  }

  private beginScheduler(mode: MusicMode): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus || this.disposed || this.backgroundSuspended) return;

    this.teardownScheduler();

    const sessionId = ++this.musicSessionCounter;
    const now = ctx.currentTime;
    const initMix = this.computeDesiredLayerMix();

    const sessionGain = ctx.createGain();
    sessionGain.gain.setValueAtTime(0.001, now);
    sessionGain.gain.linearRampToValueAtTime(1.0, now + 0.1);
    sessionGain.connect(this.musicBus);

    const bedGain = ctx.createGain();
    bedGain.gain.setValueAtTime(Math.max(0.0001, initMix.bed), now);
    bedGain.connect(sessionGain);

    const rhythmGain = ctx.createGain();
    rhythmGain.gain.setValueAtTime(Math.max(0.0001, initMix.rhythm), now);
    rhythmGain.connect(sessionGain);

    const melodyGain = ctx.createGain();
    melodyGain.gain.setValueAtTime(Math.max(0.0001, initMix.melody), now);
    melodyGain.connect(sessionGain);

    const sparkleGain = ctx.createGain();
    sparkleGain.gain.setValueAtTime(Math.max(0.0001, initMix.sparkle), now);
    sparkleGain.connect(sessionGain);

    this.musicLayers = { sessionGain, bedGain, rhythmGain, melodyGain, sparkleGain };
    this.appliedLayerMix = initMix;
    this.layerMixDirty = false;

    // Optional streamed .opus stems path when stems are loaded for this theme
    const stemKey = this.resolveCurrentStemThemeKey();
    const stems = this.loadedStems.get(stemKey);
    if (stems && Object.keys(stems).length > 0) {
      const startAt = now + 0.04;
      const layerMap: Record<MusicLayerName, GainNode> = {
        bed: bedGain,
        rhythm: rhythmGain,
        melody: melodyGain,
        sparkle: sparkleGain,
      };
      for (const layerName of ['bed', 'rhythm', 'melody', 'sparkle'] as const) {
        const buf = stems[layerName];
        if (!buf) continue;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        src.connect(layerMap[layerName]);
        src.start(startAt);
        this.activeStemSources.set(layerName, src);
      }
      this.activeStemThemeKey = stemKey;
      return;
    }

    // Procedural 16-bar 4-layer adaptive lookahead scheduler
    this.currentStepIndex = 0;
    this.nextStepTime = now + 0.04;

    const pattern = PATTERNS[mode] ?? MENU_PATTERN;
    const scheduleAheadTime = 0.28;

    const tick = (): void => {
      if (
        this.disposed ||
        this.backgroundSuspended ||
        sessionId !== this.musicSessionCounter ||
        !this.ctx ||
        !this.musicLayers ||
        !this.settings.musicEnabled ||
        !this.musicShouldPlay
      ) {
        return;
      }

      if (this.ctx.state !== 'running') {
        return;
      }

      if (this.nextStepTime < this.ctx.currentTime - 0.25) {
        this.nextStepTime = this.ctx.currentTime + 0.03;
      }

      const isFinal = mode === 'race' && this.finalStretchActive;
      const tempoMult = isFinal ? 1.12 : 1.0;
      const semitoneShift = isFinal ? 1 : 0;
      const secondsPerStep = 60 / (pattern.bpm * tempoMult) / pattern.stepsPerBeat;

      while (this.nextStepTime < this.ctx.currentTime + scheduleAheadTime) {
        const stepIdx = this.currentStepIndex % pattern.steps.length;

        // Bar-synced layer crossfade (every 8 eighth-note steps = 1 bar of 4/4)
        if (this.layerMixDirty && stepIdx % 8 === 0) {
          this.applyMusicLayerTargetsAt(this.nextStepTime, 0.36);
        }

        const step = pattern.steps[stepIdx];
        this.scheduleMusicStep(
          this.ctx,
          this.musicLayers,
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

    if (this.activeStemSources.size > 0) {
      for (const src of this.activeStemSources.values()) {
        try {
          src.stop();
        } catch {
          // Ignore
        }
        try {
          src.disconnect();
        } catch {
          // Ignore
        }
      }
      this.activeStemSources.clear();
      this.activeStemThemeKey = null;
    }

    if (this.musicLayers && this.ctx) {
      const oldLayers = this.musicLayers;
      this.musicLayers = null;
      try {
        const now = this.ctx.currentTime;
        oldLayers.sessionGain.gain.cancelScheduledValues(now);
        oldLayers.sessionGain.gain.setValueAtTime(oldLayers.sessionGain.gain.value, now);
        oldLayers.sessionGain.gain.linearRampToValueAtTime(0.0001, now + 0.08);
        window.setTimeout(() => {
          try {
            oldLayers.bedGain.disconnect();
            oldLayers.rhythmGain.disconnect();
            oldLayers.melodyGain.disconnect();
            oldLayers.sparkleGain.disconnect();
            oldLayers.sessionGain.disconnect();
          } catch {
            // Ignore
          }
        }, 110);
      } catch {
        // Ignore
      }
    } else {
      this.musicLayers = null;
    }
  }

  private resolveLeadVoice(mode: MusicMode): RealmLeadVoice {
    if (mode === 'explore' && this.activeMusicRealm) {
      return REALM_LEAD_VOICES[this.activeMusicRealm] ?? 'marimba';
    }
    if (mode === 'podium') return 'celesta';
    if (mode === 'race') return 'marimba';
    return 'marimba';
  }

  private scheduleMusicStep(
    ctx: AudioContext,
    layers: MusicLayerBuses,
    step: StepNote,
    time: number,
    stepDur: number,
    mode: MusicMode,
    semitoneShift = 0
  ): void {
    const accentMult = step.accent ? 1.16 : 1.0;

    // 1) BED LAYER: warm chord pad on downbeats + grounded bass
    if (step.pad && step.pad.length > 0) {
      this.playWarmPadChord(
        ctx,
        layers.bedGain,
        step.pad.map((m) => midiToHz(m + semitoneShift)),
        time,
        stepDur * 7.6,
        mode === 'explore' ? 0.065 : 0.052
      );
    }

    if (step.bass !== undefined) {
      const hz = midiToHz(step.bass + semitoneShift);
      this.playBouncyBassNote(ctx, layers.bedGain, hz, time, stepDur * 0.92, 0.24);
    }

    // 2) RHYTHM LAYER: soft kick, brush rim/snare, gentle shaker
    if (step.kick) {
      this.playSoftKick(ctx, layers.rhythmGain, time, mode === 'race' ? 0.26 : 0.17);
    }
    if (step.snare) {
      this.playSoftBrushSnare(ctx, layers.rhythmGain, time, mode === 'race' ? 0.095 : 0.055);
    }
    if (step.shaker) {
      const shakerBoost = mode === 'race' && this.boostIntensityActive ? 1.28 : 1.0;
      this.playGentleShaker(
        ctx,
        layers.rhythmGain,
        time,
        (mode === 'race' ? 0.08 : 0.048) * shakerBoost
      );
    }

    // 3) MELODY LAYER: realm-distinct / mode-distinct lead voice + harmony
    if (step.lead !== undefined) {
      const hz = midiToHz(step.lead + semitoneShift);
      const voice = this.resolveLeadVoice(mode);
      this.playRealmLeadNote(
        ctx,
        layers.melodyGain,
        voice,
        hz,
        time,
        stepDur * (mode === 'race' ? 1.15 : 1.45),
        0.22 * accentMult
      );
    }

    if (step.harmony !== undefined) {
      const hz = midiToHz(step.harmony + semitoneShift);
      this.playWarmLeadNote(ctx, layers.melodyGain, hz, time, stepDur * 1.25, 0.1 * accentMult);
    }

    // 4) SPARKLE LAYER: celesta/glockenspiel counter-arpeggio & boost shimmer
    if (step.sparkle !== undefined) {
      const hz = midiToHz(step.sparkle + semitoneShift);
      this.playGlockenspielNote(
        ctx,
        layers.sparkleGain,
        hz,
        time,
        stepDur * 1.45,
        0.11 * accentMult
      );
    } else if (mode === 'race' && this.boostIntensityActive && step.lead !== undefined) {
      const hz = midiToHz(step.lead + semitoneShift) * 2;
      if (hz <= 3200) {
        this.playGlockenspielNote(ctx, layers.sparkleGain, hz, time, stepDur * 0.85, 0.11 * accentMult);
      }
    }
  }

  private playFinalStretchStinger(ctx: AudioContext, dest: AudioNode): void {
    const now = ctx.currentTime;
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
  // Instrument Voice Primitives (including Realm-Distinct Lead Timbres)
  // =========================================================================

  private playWarmPadChord(
    ctx: AudioContext,
    dest: AudioNode,
    freqs: number[],
    time: number,
    dur: number,
    volume: number
  ): void {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1150, time);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0005, time);
    env.gain.linearRampToValueAtTime(volume, time + Math.min(0.24, dur * 0.2));
    env.gain.setValueAtTime(volume * 0.85, time + dur * 0.65);
    env.gain.exponentialRampToValueAtTime(0.0005, time + dur);

    filter.connect(env);
    env.connect(dest);

    for (let i = 0; i < freqs.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freqs[i], time);
      osc.connect(filter);
      osc.start(time);
      osc.stop(time + dur + 0.03);
    }
  }

  private playRealmLeadNote(
    ctx: AudioContext,
    dest: AudioNode,
    voice: RealmLeadVoice,
    freq: number,
    time: number,
    dur: number,
    volume: number
  ): void {
    switch (voice) {
      case 'flute': {
        const osc = ctx.createOscillator();
        const vib = ctx.createOscillator();
        const vibGain = ctx.createGain();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, time);
        vib.type = 'sine';
        vib.frequency.setValueAtTime(5.2, time);
        vibGain.gain.setValueAtTime(freq * 0.008, time);
        vib.connect(vibGain);
        vibGain.connect(osc.frequency);
        gain.gain.setValueAtTime(0.001, time);
        gain.gain.linearRampToValueAtTime(volume * 0.85, time + 0.035);
        gain.gain.exponentialRampToValueAtTime(0.001, time + Math.max(0.12, dur));
        osc.connect(gain);
        gain.connect(dest);
        osc.start(time);
        vib.start(time);
        osc.stop(time + dur + 0.03);
        vib.stop(time + dur + 0.03);
        break;
      }

      case 'square-pluck': {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(freq, time);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(Math.min(freq * 4, 2800), time);
        filter.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 1.4), time + dur * 0.8);
        gain.gain.setValueAtTime(0.001, time);
        gain.gain.linearRampToValueAtTime(volume * 0.55, time + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.001, time + Math.max(0.09, dur * 0.85));
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(dest);
        osc.start(time);
        osc.stop(time + dur + 0.03);
        break;
      }

      case 'epiano': {
        this.playWarmLeadNote(ctx, dest, freq, time, dur * 1.1, volume * 0.82);
        if (freq * 2 <= 3200) {
          this.playGlockenspielNote(ctx, dest, freq * 2, time, dur * 0.55, volume * 0.25);
        }
        break;
      }

      case 'vibraphone': {
        const osc = ctx.createOscillator();
        const trem = ctx.createOscillator();
        const tremGain = ctx.createGain();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, time);
        trem.type = 'sine';
        trem.frequency.setValueAtTime(6.0, time);
        tremGain.gain.setValueAtTime(volume * 0.18, time);
        gain.gain.setValueAtTime(0.001, time);
        gain.gain.linearRampToValueAtTime(volume * 0.88, time + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.001, time + Math.max(0.16, dur * 1.25));
        trem.connect(tremGain);
        tremGain.connect(gain.gain);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(time);
        trem.start(time);
        osc.stop(time + dur * 1.3 + 0.03);
        trem.stop(time + dur * 1.3 + 0.03);
        break;
      }

      case 'celesta':
        this.playGlockenspielNote(ctx, dest, freq, time, dur * 1.25, volume * 0.88);
        break;

      case 'brass': {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, time);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(800, time);
        filter.frequency.exponentialRampToValueAtTime(Math.min(3000, freq * 3.8), time + 0.045);
        filter.frequency.exponentialRampToValueAtTime(Math.max(600, freq * 1.6), time + dur);
        gain.gain.setValueAtTime(0.001, time);
        gain.gain.linearRampToValueAtTime(volume * 0.56, time + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, time + Math.max(0.12, dur));
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(dest);
        osc.start(time);
        osc.stop(time + dur + 0.03);
        break;
      }

      case 'kalimba': {
        this.playMarimbaNote(ctx, dest, freq, time, dur * 0.85, volume * 0.85);
        if (freq * 3 <= 3400) {
          this.playGlockenspielNote(ctx, dest, freq * 3, time, 0.09, volume * 0.22);
        }
        break;
      }

      case 'marimba':
      default:
        this.playMarimbaNote(ctx, dest, freq, time, dur, volume);
        break;
    }
  }

  private playSoftBrushSnare(
    ctx: AudioContext,
    dest: AudioNode,
    time: number,
    volume: number
  ): void {
    const noise = ctx.createBufferSource();
    noise.buffer = this.getNoiseBuffer(ctx);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2400, time);
    bp.Q.setValueAtTime(1.1, time);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.085);

    noise.connect(bp);
    bp.connect(gain);
    gain.connect(dest);
    noise.start(time);
    noise.stop(time + 0.095);
  }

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
      overtone.frequency.setValueAtTime(overtoneFreq, time);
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
  // Dialogue Sidechain + B16 Adaptive Speech Watchdog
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

  /**
   * Full 3-bus dialogue sidechain:
   * - Music:  -10 dB
   * - Engine: -8 dB
   * - SFX:    -4 dB
   * Attack: 60 ms, Release: 350 ms.
   *
   * Also fixes B16 by extending the watchdog timer whenever
   * `speechSynthesis.speaking` (or active audio buffers) are still playing.
   */
  private setSpeechDuck(active: boolean): void {
    if (this.speechDuckReleaseTimer !== null) {
      window.clearTimeout(this.speechDuckReleaseTimer);
      this.speechDuckReleaseTimer = null;
    }

    this.speechDuckActive = active;

    if (active && !this.disposed) {
      this.speechDuckStartedAt = Date.now();
      this.armSpeechWatchdog(4200);
    }

    const ctx = this.ctx;
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const rampSec = active ? SIDECHAIN_ATTACK_SEC : SIDECHAIN_RELEASE_SEC;

      if (this.musicBus) {
        const musicTarget = this.dramaSlowMoActive
          ? BASE_MUSIC_GAIN * 0.24
          : active
            ? BASE_MUSIC_GAIN * DUCK_MUSIC_MULT
            : BASE_MUSIC_GAIN;
        this.musicBus.gain.cancelScheduledValues(now);
        this.musicBus.gain.setValueAtTime(this.musicBus.gain.value, now);
        this.musicBus.gain.linearRampToValueAtTime(musicTarget, now + rampSec);
      }

      if (this.engineBus) {
        const engineTarget = active
          ? BASE_ENGINE_GAIN * DUCK_ENGINE_MULT
          : BASE_ENGINE_GAIN;
        this.engineBus.gain.cancelScheduledValues(now);
        this.engineBus.gain.setValueAtTime(this.engineBus.gain.value, now);
        this.engineBus.gain.linearRampToValueAtTime(engineTarget, now + rampSec);
      }

      if (this.sfxBus) {
        const sfxTarget = active ? BASE_SFX_GAIN * DUCK_SFX_MULT : BASE_SFX_GAIN;
        this.sfxBus.gain.cancelScheduledValues(now);
        this.sfxBus.gain.setValueAtTime(this.sfxBus.gain.value, now);
        this.sfxBus.gain.linearRampToValueAtTime(sfxTarget, now + rampSec);
      }
    } catch {
      // Ignore WebAudio scheduling errors during teardown
    }
  }

  private armSpeechWatchdog(delayMs: number): void {
    if (this.speechDuckReleaseTimer !== null) {
      window.clearTimeout(this.speechDuckReleaseTimer);
      this.speechDuckReleaseTimer = null;
    }
    if (this.disposed || !this.speechDuckActive) return;

    this.speechDuckReleaseTimer = window.setTimeout(() => {
      this.speechDuckReleaseTimer = null;
      if (this.disposed || !this.speechDuckActive) return;

      const elapsedMs = Date.now() - this.speechDuckStartedAt;
      const synthActive =
        typeof window !== 'undefined' &&
        'speechSynthesis' in window &&
        Boolean(window.speechSynthesis?.speaking || window.speechSynthesis?.pending);
      const buffersActive = this.activeVoiceSources.size > 0;

      // B16 fix: keep extending while Web Speech or studio clips are genuinely still talking!
      // Only force-release after a generous 30 s safety ceiling in case an OS speech engine hangs.
      if ((synthActive || buffersActive) && elapsedMs < 30_000) {
        this.armSpeechWatchdog(1500);
        return;
      }

      this.activeUtterances.clear();
      this.activeVoicePriority = null;
      this.setSpeechDuck(false);
      this.drainVoiceQueue();
    }, delayMs);
  }

  // =========================================================================
  // Expressive Character Web Speech API Helpers
  // =========================================================================

  private speakWithCharacterProfileImmediate(
    speaker: VoiceSpeakerId,
    text: string,
    priority: VoicePriority,
    studioOverrideClipIds?: string[],
    eventKind?: VoiceEventRecord['kind']
  ): void {
    if (this.disposed || !this.settings.voiceEnabled || this.backgroundSuspended) {
      this.onVoicePlaybackFinished();
      return;
    }
    const normalized = normalizeMathSpeech(text);
    if (!normalized) {
      this.onVoicePlaybackFinished();
      return;
    }

    const profile =
      CHARACTER_VOICE_PROFILES[speaker] ?? CHARACTER_VOICE_PROFILES.announcer;
    const activeSeq = this.voiceSeqGen;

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
      eventKind,
      priority
    );

    if (
      typeof window === 'undefined' ||
      !('speechSynthesis' in window) ||
      typeof SpeechSynthesisUtterance === 'undefined'
    ) {
      this.onVoicePlaybackFinished();
      return;
    }

    try {
      const synth = window.speechSynthesis;

      if (this.speechDeferTimer !== null) {
        window.clearTimeout(this.speechDeferTimer);
        this.speechDeferTimer = null;
      }

      const gen = ++this.speechGen;
      // Note (B16): Only cancel active OS speech if we explicitly preempted via submitVoiceRequest;
      // never blindly call synth.cancel() when flavor/gameplay arrives while speech is active.
      this.activeVoicePriority = priority;

      this.speechDeferTimer = window.setTimeout(() => {
        this.speechDeferTimer = null;
        if (
          this.disposed ||
          this.backgroundSuspended ||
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
              this.onVoicePlaybackFinished();
            }
          };

          utterance.onstart = (): void => {
            if (this.disposed || gen !== this.speechGen) return;
            this.lastSpeechBoundaryAt =
              typeof performance !== 'undefined' ? performance.now() : Date.now();
            this.speechBoundaryKick = 0.85;
            this.setSpeechDuck(true);
          };
          utterance.onboundary = (): void => {
            if (this.disposed || gen !== this.speechGen) return;
            this.lastSpeechBoundaryAt =
              typeof performance !== 'undefined' ? performance.now() : Date.now();
            this.speechBoundaryKick = 0.92;
            // Extend watchdog whenever speech is actively progressing through words
            if (this.speechDuckActive) {
              this.armSpeechWatchdog(3000);
            }
          };
          utterance.onend = finish;
          utterance.onerror = finish;

          if (synth.paused) {
            synth.resume();
          }
          synth.speak(utterance);
        } catch {
          this.onVoicePlaybackFinished();
        }
      }, 35);
    } catch {
      this.onVoicePlaybackFinished();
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

  private cancelSpeech(keepDucking = false): void {
    this.speechGen++;
    this.clearFollowUpSpeechTimer();
    if (this.speechDeferTimer !== null) {
      window.clearTimeout(this.speechDeferTimer);
      this.speechDeferTimer = null;
    }
    this.activeUtterances.clear();
    if (!keepDucking) {
      this.setSpeechDuck(false);
    }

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
