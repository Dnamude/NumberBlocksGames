#!/usr/bin/env node
/**
 * Numberblock Rally — Gemini 3.8 Flash TTS Pre-Generation & Studio Mastering Pipeline
 *
 * Pre-generates all 66 expressive British cartoon character & commentator
 * voice clips into `public/audio/voices/`, masters them with ffmpeg
 * (silence trimming, -18 LUFS / -1 dBTP EBU R128 loudness normalization,
 * 48 kHz mastering), and updates `manifest.json` for zero-latency,
 * zero-API-key runtime playback across Web, Electron, and Godot Ultra.
 *
 * Pure Node.js 22 ESM — zero external npm dependencies.
 *
 * Usage:
 *   node scripts/generate-voices.mjs --check-manifest
 *   GEMINI_API_KEY=your_key npm run generate:voices
 *   GEMINI_API_KEY=your_key node scripts/generate-voices.mjs --design-voices
 *   GEMINI_API_KEY=your_key node scripts/generate-voices.mjs --only=num_11,op_times --force
 *   node scripts/generate-voices.mjs --master-existing
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const OUTPUT_DIR = path.join(ROOT_DIR, 'public', 'audio', 'voices');
const MANIFEST_PATH = path.join(OUTPUT_DIR, 'manifest.json');
const SHARED_ASSET_MANIFEST_PATH = path.join(ROOT_DIR, 'shared', 'assets', 'manifest.json');
const VOICE_CACHE_PATH = path.join(__dirname, '.voice-cache.json');

const API_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const DEFAULT_MODEL = 'gemini-3.8-flash-tts';
const POLITE_DELAY_MS = 350;

// Broadcast / game-audio mastering standards (audit Section 6)
export const VOICE_MASTER_SPEC = {
  sampleRateHz: 48000,
  targetLufs: -18,
  truePeakDbtp: -1,
  loudnessRangeLu: 11,
  silenceThresholdDb: -45,
  mp3Bitrate: '96k',
};

/**
 * Character Voice Profiles — synced cleanly with `src/data/voiceManifest.ts`.
 */
export const CHARACTER_VOICE_PROFILES = {
  announcer: {
    speaker: 'announcer',
    label: 'Major Three (Commentator)',
    geminiPrebuiltVoice: 'Puck',
    geminiDesignPrompt:
      'Theatrical, bubbly, high-energy British animation voice actress performing a cheerful circus ringmaster and upbeat sports commentator, bright lively timbre, crisp storybook charm.',
    actingStyle: 'excited, bouncy British sports announcer',
  },
  1: {
    speaker: 1,
    label: 'One',
    geminiPrebuiltVoice: 'Leda',
    geminiDesignPrompt:
      'High-pitched, bubbly, bright-voiced British animation actress performing a cheerful whimsical sprite mascot, energetic, warm, and sparkling with joy.',
    actingStyle: 'bubbly, high-pitched, delighted British animation mascot',
  },
  2: {
    speaker: 2,
    label: 'Two',
    geminiPrebuiltVoice: 'Puck',
    geminiDesignPrompt:
      'Upbeat, bouncy, slightly quirky British male animation voice actor performing a cheerful musical tap-dancing character with playful rhythm.',
    actingStyle: 'cheerful, rhythmic, playful British voice',
  },
  3: {
    speaker: 3,
    label: 'Three',
    geminiPrebuiltVoice: 'Zephyr',
    geminiDesignPrompt:
      'Theatrical, lively, bouncy British female animation voice actor performing a cheeky, proud stage juggler with bright joyful energy.',
    actingStyle: 'theatrical, cheeky, proud British cartoon performer',
  },
  4: {
    speaker: 4,
    label: 'Four',
    geminiPrebuiltVoice: 'Achird',
    geminiDesignPrompt:
      'Warm, friendly, steady British male animation voice actor performing an enthusiastic, dependable buddy character with gentle good cheer.',
    actingStyle: 'warm, sturdy, friendly British cartoon buddy',
  },
  5: {
    speaker: 5,
    label: 'Five',
    geminiPrebuiltVoice: 'Aoede',
    geminiDesignPrompt:
      'Confident, bright, musical British female animation voice actor performing an upbeat pop-star character, cool, warm, and encouraging.',
    actingStyle: 'bright, musical, upbeat pop-star energy',
  },
  6: {
    speaker: 6,
    label: 'Six',
    geminiPrebuiltVoice: 'Kore',
    geminiDesignPrompt:
      'Playful, expressive British female animation voice actor performing a witty, game-loving character with jazzy rhythm and sparkling energy.',
    actingStyle: 'playful, jazzy, game-loving British charm',
  },
  7: {
    speaker: 7,
    label: 'Seven',
    geminiPrebuiltVoice: 'Vindemiatrix',
    geminiDesignPrompt:
      'Sunny, breezy, optimistic British male animation voice actor performing a cheerful lucky adventurer full of rainbow wonder and lighthearted warmth.',
    actingStyle: 'sunny, cheerful, breezy British voice',
  },
  8: {
    speaker: 8,
    label: 'Eight (Octoblock)',
    geminiPrebuiltVoice: 'Fenrir',
    geminiDesignPrompt:
      'Heroic, booming, friendly British baritone animation voice actor performing a bold, theatrical animated superhero with warm comedic flair.',
    actingStyle: 'heroic, booming, joyful cartoon superhero',
  },
  9: {
    speaker: 9,
    label: 'Nine',
    geminiPrebuiltVoice: 'Charon',
    geminiDesignPrompt:
      'Calm, gentle, slightly nasal British male animation voice actor performing a relaxed, good-natured gentle giant with dry comedic warmth.',
    actingStyle: 'calm, gentle, slightly stuffy British tone',
  },
  10: {
    speaker: 10,
    label: 'Ten',
    geminiPrebuiltVoice: 'Callirrhoe',
    geminiDesignPrompt:
      'Energetic, bright, courageous British female animation voice actor performing an adventurous rocket-captain hero, triumphant and inspiring.',
    actingStyle: 'energetic, heroic, bright rocket captain',
  },
  11: {
    speaker: 11,
    label: 'Eleven',
    geminiPrebuiltVoice: 'Puck',
    geminiDesignPrompt:
      'Sporty, enthusiastic, upbeat British female animation voice actor performing a spirited football fan cheering from the pitch, lively and cheerful.',
    actingStyle: 'sporty, bubbly, match-day British football fan',
  },
  12: {
    speaker: 12,
    label: 'Twelve',
    geminiPrebuiltVoice: 'Aoede',
    geminiDesignPrompt:
      'Poised, zen-cool, radiant British female animation voice actor performing a calm martial-arts super-rectangle master with bright joyful clarity.',
    actingStyle: 'serene, confident, radiant British super-rectangle',
  },
  13: {
    speaker: 13,
    label: 'Thirteen',
    geminiPrebuiltVoice: 'Zephyr',
    geminiDesignPrompt:
      'Zany, goofy, theatrical British male animation voice actor performing a slapstick circus juggler bursting with surprised giggles and upbeat charm.',
    actingStyle: 'zany, playful, comical British circus juggler',
  },
  14: {
    speaker: 14,
    label: 'Fourteen',
    geminiPrebuiltVoice: 'Achird',
    geminiDesignPrompt:
      'Cool, laid-back, radical British male animation voice actor performing an extreme skateboarder hero full of friendly thrills and smooth confidence.',
    actingStyle: 'cool, adventurous, upbeat British extreme skater',
  },
  15: {
    speaker: 15,
    label: 'Fifteen',
    geminiPrebuiltVoice: 'Kore',
    geminiDesignPrompt:
      'Clever, crisp, mysterious-yet-warm British female animation voice actor performing a secret-agent squad leader with sparkling teamwork energy.',
    actingStyle: 'sharp, encouraging, secret-agent British squad leader',
  },
  16: {
    speaker: 16,
    label: 'Sixteen',
    geminiPrebuiltVoice: 'Leda',
    geminiDesignPrompt:
      'Bubbly, disco-loving, big-hearted British female animation voice actor performing a bouncy square-party champion full of rhythm and sparkle.',
    actingStyle: 'bubbly, rhythmic, party-loving British square star',
  },
  17: {
    speaker: 17,
    label: 'Seventeen',
    geminiPrebuiltVoice: 'Vindemiatrix',
    geminiDesignPrompt:
      'Artistic, dreamy, enthusiastic British male animation voice actor performing an expressive rainbow painter delighted by every colour and brushstroke.',
    actingStyle: 'artistic, whimsical, warm British painter',
  },
  18: {
    speaker: 18,
    label: 'Eighteen',
    geminiPrebuiltVoice: 'Fenrir',
    geminiDesignPrompt:
      'Turbo-charged, electric, heroic British male animation voice actor performing a supersonic racer zooming with high-octane joy and friendly hype.',
    actingStyle: 'fast, electric, superhero British speedster',
  },
  19: {
    speaker: 19,
    label: 'Nineteen',
    geminiPrebuiltVoice: 'Charon',
    geminiDesignPrompt:
      'Quirky, creative, mischievous British female animation voice actor performing a shape-shifting trickster giggling with clever invention.',
    actingStyle: 'quirky, inventive, playful British shape-shifter',
  },
  20: {
    speaker: 20,
    label: 'Twenty',
    geminiPrebuiltVoice: 'Callirrhoe',
    geminiDesignPrompt:
      'Dashing, theatrical, show-stopping British male animation voice actor performing a dapper top-hatted swing-dance showman bursting with celebratory charm.',
    actingStyle: 'dapper, theatrical, triumphant British dance showman',
  },
};

/**
 * All 66 Studio Voice Clips — synced 1:1 with `src/data/voiceManifest.ts`
 * and `shared/assets/manifest.json`.
 * Includes all 25 previously-missing clips:
 *   - num_11 .. num_20 (10)
 *   - char_11_catchphrase .. char_20_catchphrase (10)
 *   - op_times, op_divided_by (2)
 *   - rebuild_arch_prompt, rebuild_perfect_dodge, rebuild_restored (3)
 */
export const STUDIO_VOICE_CLIPS = [
  // Counting 1-20 (spoken cheerfully by each matching Numberblock!)
  { id: 'num_1', speaker: 1, text: 'One!', geminiText: 'One!' },
  { id: 'num_2', speaker: 2, text: 'Two!', geminiText: 'Two!' },
  { id: 'num_3', speaker: 3, text: 'Three!', geminiText: 'Three!' },
  { id: 'num_4', speaker: 4, text: 'Four!', geminiText: 'Four!' },
  { id: 'num_5', speaker: 5, text: 'Five!', geminiText: 'Five!' },
  { id: 'num_6', speaker: 6, text: 'Six!', geminiText: 'Six!' },
  { id: 'num_7', speaker: 7, text: 'Seven!', geminiText: 'Seven!' },
  { id: 'num_8', speaker: 8, text: 'Eight!', geminiText: 'Eight!' },
  { id: 'num_9', speaker: 9, text: 'Nine!', geminiText: 'Nine!' },
  { id: 'num_10', speaker: 10, text: 'Ten!', geminiText: 'Ten!' },
  { id: 'num_11', speaker: 11, text: 'Eleven!', geminiText: 'Eleven!' },
  { id: 'num_12', speaker: 12, text: 'Twelve!', geminiText: 'Twelve!' },
  { id: 'num_13', speaker: 13, text: 'Thirteen!', geminiText: 'Thirteen!' },
  { id: 'num_14', speaker: 14, text: 'Fourteen!', geminiText: 'Fourteen!' },
  { id: 'num_15', speaker: 15, text: 'Fifteen!', geminiText: 'Fifteen!' },
  { id: 'num_16', speaker: 16, text: 'Sixteen!', geminiText: 'Sixteen!' },
  { id: 'num_17', speaker: 17, text: 'Seventeen!', geminiText: 'Seventeen!' },
  { id: 'num_18', speaker: 18, text: 'Eighteen!', geminiText: 'Eighteen!' },
  { id: 'num_19', speaker: 19, text: 'Nineteen!', geminiText: 'Nineteen!' },
  { id: 'num_20', speaker: 20, text: 'Twenty!', geminiText: 'Twenty!' },

  // Modular equation words for dynamic stitching
  { id: 'op_plus', speaker: 'announcer', text: 'plus' },
  { id: 'op_minus', speaker: 'announcer', text: 'minus' },
  { id: 'op_times', speaker: 'announcer', text: 'times' },
  { id: 'op_divided_by', speaker: 'announcer', text: 'divided by' },
  { id: 'op_equals', speaker: 'announcer', text: 'equals' },

  // Character catchphrases 1-20 (Garage & selection)
  { id: 'char_1_catchphrase', speaker: 1, text: 'One! Only one can lift the trophy!', geminiText: '<laugh> One! Only one can lift the trophy!' },
  { id: 'char_2_catchphrase', speaker: 2, text: 'Two! Two dancing shoes and cool glasses!' },
  { id: 'char_3_catchphrase', speaker: 3, text: 'Three! Look at me, one two three!' },
  { id: 'char_4_catchphrase', speaker: 4, text: 'Four! Four-wheel drive!' },
  { id: 'char_5_catchphrase', speaker: 5, text: 'Five! High five, super star!' },
  { id: 'char_6_catchphrase', speaker: 6, text: 'Six! Roll the dice, vroom vroom!' },
  { id: 'char_7_catchphrase', speaker: 7, text: 'Seven! Lucky rainbow racer!' },
  { id: 'char_8_catchphrase', speaker: 8, text: 'Eight! Octoblock, race!' },
  { id: 'char_9_catchphrase', speaker: 9, text: 'Nine! Nice day for it! Ah-choo!', geminiText: 'Nine! Nice day for it! <short pause> Ah-choo!' },
  { id: 'char_10_catchphrase', speaker: 10, text: 'Ten! Blast off to the finish line!' },
  { id: 'char_11_catchphrase', speaker: 11, text: 'Eleven! Football fan, goal!' },
  { id: 'char_12_catchphrase', speaker: 12, text: 'Twelve! Super rectangle, three by four!' },
  { id: 'char_13_catchphrase', speaker: 13, text: 'Thirteen! Ten and three, woo-hoo!' },
  { id: 'char_14_catchphrase', speaker: 14, text: 'Fourteen! Extreme double seven!' },
  { id: 'char_15_catchphrase', speaker: 15, text: 'Fifteen! Super secret Step Squad!' },
  { id: 'char_16_catchphrase', speaker: 16, text: 'Sixteen! Four by four big square!' },
  { id: 'char_17_catchphrase', speaker: 17, text: 'Seventeen! Ten and seven, let us paint!' },
  { id: 'char_18_catchphrase', speaker: 18, text: 'Eighteen! Super speedy rectangle!' },
  { id: 'char_19_catchphrase', speaker: 19, text: 'Nineteen! Crazy shapes coming through!' },
  { id: 'char_20_catchphrase', speaker: 20, text: 'Twenty! Two tens, let us dance!' },

  // Iconic Episode Hero Equations (S3E12 Numberblock Rally)
  { id: 'eq_10_minus_1_9', speaker: 'announcer', text: 'Ten minus one equals nine!', style: 'excited and clear educational sports announcer' },
  { id: 'eq_8_minus_2_6', speaker: 'announcer', text: 'Eight minus two equals six!', style: 'excited and clear educational sports announcer' },
  { id: 'eq_7_minus_3_4', speaker: 'announcer', text: 'Seven minus three equals four!', style: 'excited and clear educational sports announcer' },
  { id: 'eq_9_minus_3_6', speaker: 'announcer', text: 'Nine minus three equals six!', style: 'excited and clear educational sports announcer' },
  { id: 'eq_6_minus_3_3', speaker: 'announcer', text: 'Six minus three equals three!', style: 'excited and clear educational sports announcer' },
  { id: 'eq_3_plus_3_6', speaker: 'announcer', text: 'Three plus three equals six!', style: 'joyful celebratory British announcer' },
  { id: 'eq_9_minus_1_8', speaker: 8, text: 'Nine minus one equals eight! Octoblock, back in action!', style: 'heroic and delighted' },

  // Rally Commentary, Countdown, Celebrations & Rebuild Gates
  { id: 'countdown_ready', speaker: 'announcer', text: 'Welcome to the Numberblock Rally! Ready, steady, three!' },
  { id: 'countdown_go', speaker: 'announcer', text: 'GO! Pedal power!' },
  { id: 'double_dipper_warn', speaker: 'announcer', text: 'Mind the Double-Dipper up ahead!' },
  { id: 'three_arguing', speaker: 3, text: 'Do you mind? I am commentating here!' },
  { id: 'sneeze_nine', speaker: 9, text: 'Ah-CHOO! Oh dear!', geminiText: 'Ah-ah-CHOO! <sigh> Nice day for it!' },
  { id: 'mud_splash', speaker: 'announcer', text: 'Splash! Almost at the finish line!' },
  { id: 'super_jump', speaker: 'announcer', text: 'Woohoo! Super jump!' },
  { id: 'cheer_hooray', speaker: 'announcer', text: 'Hooray! Super counting!', geminiText: '<laugh> Hooray! Super counting!' },
  { id: 'one_wins_trophy', speaker: 1, text: 'Only ONE can lift the trophy! Hooray!', geminiText: '<laugh> Only ONE can lift the trophy! Hooray!' },
  { id: 'finish_celebrate', speaker: 'announcer', text: 'What a fantastic Numberblock Rally! You did it!' },
  { id: 'pitstop_try_again', speaker: 'announcer', text: 'Good try! Let us count them together!' },
  { id: 'rebuild_arch_prompt', speaker: 'announcer', text: 'Rebuild arch! How many more blocks do you need to get back?' },
  { id: 'rebuild_perfect_dodge', speaker: 'announcer', text: 'Perfect dodge! All your blocks are still there! Super boost!' },
  { id: 'rebuild_restored', speaker: 'announcer', text: 'You rebuilt your Numberblock! Back to full power!' },
];

function printUsage() {
  console.log(`
Numberblock Rally — Gemini 3.8 Flash TTS Voice Generator & Mastering Pipeline (66 clips)

Usage:
  node scripts/generate-voices.mjs --check-manifest
  GEMINI_API_KEY=<key> npm run generate:voices [-- options]

Options:
  --check-manifest   Verify all 66 expected clips exist in manifest.json and on disk (exits non-zero if incomplete)
  --master-existing  Re-master existing audio files on disk via ffmpeg (silence trim, -18 LUFS/-1 dBTP, 48 kHz)
  --model=<id>       TTS model: gemini-3.8-flash-tts (default) or gemini-3.8-flash-lite-tts
  --design-voices    Create & cache custom British cartoon voices via Gemini 3.8 Voice Design
  --force            Re-generate clips even if already saved on disk
  --compress         Master & encode to 48kHz 96kbps mono MP3 via ffmpeg (default if ffmpeg available)
  --no-compress      Master & keep 48kHz 16-bit mono WAV files instead of MP3
  --only=<ids>       Comma-separated list of clip IDs to generate (e.g. --only=num_11,op_times)
  -h, --help         Show this help message
`);
}

function printMissingApiKeyGuide() {
  console.error(`
========================================================================
  GEMINI_API_KEY is not set!
========================================================================

To pre-generate all 66 studio character voices with Gemini 3.8 Flash TTS:

  1. Visit Google AI Studio to get an API key:
     https://aistudio.google.com/apikey

  2. Run the generator with your key:
     GEMINI_API_KEY=your_api_key_here npm run generate:voices

  To inspect current manifest completeness without an API key:
     npm run check:voices
========================================================================
`);
}

function parseArgs(argv) {
  const options = {
    model: DEFAULT_MODEL,
    designVoices: false,
    force: false,
    compress: null, // null = auto-detect ffmpeg
    only: null,
    checkManifest: false,
    masterExisting: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '-h' || arg === '--help') {
      options.help = true;
    } else if (arg === '--check-manifest') {
      options.checkManifest = true;
    } else if (arg === '--master-existing') {
      options.masterExisting = true;
    } else if (arg === '--design-voices') {
      options.designVoices = true;
    } else if (arg === '--force') {
      options.force = true;
    } else if (arg === '--compress') {
      options.compress = true;
    } else if (arg === '--no-compress') {
      options.compress = false;
    } else if (arg.startsWith('--model=')) {
      options.model = arg.slice('--model='.length).trim();
    } else if (arg === '--model' && argv[i + 1]) {
      options.model = argv[++i].trim();
    } else if (arg.startsWith('--only=')) {
      const raw = arg.slice('--only='.length).trim();
      options.only = raw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    } else if (arg === '--only' && argv[i + 1]) {
      options.only = argv[++i]
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    } else {
      console.warn(`Warning: Unknown CLI flag ignored: ${arg}`);
    }
  }

  return options;
}

function hasFfmpeg() {
  try {
    const res = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return res.status === 0;
  } catch {
    return false;
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fileExists(filePath) {
  try {
    const stat = await fs.stat(filePath);
    return stat.isFile() && stat.size > 0;
  } catch {
    return false;
  }
}

/**
 * Builds the ffmpeg studio dialogue mastering filter chain:
 *   1. Trim leading silence (below -45 dB)
 *   2. Reverse + trim trailing silence + reverse back
 *   3. Normalize loudness to -18 LUFS / -1 dBTP true peak ceiling (EBU R128 loudnorm)
 */
export function buildMasterFilterGraph() {
  const { targetLufs, truePeakDbtp, loudnessRangeLu, silenceThresholdDb } = VOICE_MASTER_SPEC;
  return [
    `silenceremove=start_periods=1:start_duration=0.02:start_threshold=${silenceThresholdDb}dB:detection=peak`,
    'areverse',
    `silenceremove=start_periods=1:start_duration=0.04:start_threshold=${silenceThresholdDb}dB:detection=peak`,
    'areverse',
    `loudnorm=I=${targetLufs}:TP=${truePeakDbtp}:LRA=${loudnessRangeLu}`,
  ].join(',');
}

/**
 * Ensures raw 24kHz 16-bit mono PCM bytes have a valid 44-byte RIFF/WAVE header.
 */
function ensureWavBuffer(audioBytes) {
  if (
    audioBytes.length >= 12 &&
    audioBytes.subarray(0, 4).toString('ascii') === 'RIFF' &&
    audioBytes.subarray(8, 12).toString('ascii') === 'WAVE'
  ) {
    return audioBytes;
  }

  const sampleRate = 24000;
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = audioBytes.length;

  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16); // PCM fmt chunk size
  header.writeUInt16LE(1, 20); // AudioFormat = 1 (PCM)
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(dataSize, 40);

  return Buffer.concat([header, audioBytes]);
}

/**
 * Masters a voice clip through ffmpeg:
 *   - Silence trim (start & end)
 *   - -18 LUFS / -1 dBTP loudness normalization (loudnorm)
 *   - 48 kHz mono mastering
 *   - Outputs either compact MP3 (96 kbps) or 16-bit PCM WAV master.
 */
function masterAudioWithFfmpeg(inputPath, outputPath, format = 'mp3') {
  const filterGraph = buildMasterFilterGraph();
  const args = [
    '-y',
    '-loglevel',
    'error',
    '-i',
    inputPath,
    '-af',
    filterGraph,
    '-ac',
    '1',
    '-ar',
    String(VOICE_MASTER_SPEC.sampleRateHz),
  ];

  if (format === 'mp3') {
    args.push('-c:a', 'libmp3lame', '-b:a', VOICE_MASTER_SPEC.mp3Bitrate);
  } else {
    args.push('-c:a', 'pcm_s16le');
  }

  args.push(outputPath);
  execFileSync('ffmpeg', args, { stdio: 'inherit' });
}

async function readManifest() {
  try {
    const raw = await fs.readFile(MANIFEST_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      generatedAt: parsed.generatedAt ?? null,
      model: parsed.model ?? DEFAULT_MODEL,
      masterSpec: parsed.masterSpec ?? VOICE_MASTER_SPEC,
      clips: typeof parsed.clips === 'object' && parsed.clips !== null ? parsed.clips : {},
    };
  } catch {
    return {
      generatedAt: null,
      model: DEFAULT_MODEL,
      masterSpec: VOICE_MASTER_SPEC,
      clips: {},
    };
  }
}

async function writeManifest(manifest) {
  await fs.mkdir(OUTPUT_DIR, { recursive: true });
  const orderedClips = {};
  for (const clip of STUDIO_VOICE_CLIPS) {
    if (manifest.clips[clip.id]) {
      orderedClips[clip.id] = manifest.clips[clip.id];
    }
  }
  for (const [key, value] of Object.entries(manifest.clips)) {
    if (!orderedClips[key] && value) {
      orderedClips[key] = value;
    }
  }

  const payload = {
    generatedAt: manifest.generatedAt,
    model: manifest.model,
    masterSpec: VOICE_MASTER_SPEC,
    clips: orderedClips,
  };
  await fs.writeFile(MANIFEST_PATH, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
}

/**
 * Verifies voice manifest completeness against STUDIO_VOICE_CLIPS (66/66)
 * and shared/assets/manifest.json. Exits non-zero if any clip is missing.
 */
async function checkManifestCompleteness() {
  const manifest = await readManifest();
  const expectedIds = STUDIO_VOICE_CLIPS.map((c) => c.id);
  const expectedSet = new Set(expectedIds);

  const schemaErrors = [];
  if (expectedIds.length !== 66 || expectedSet.size !== 66) {
    schemaErrors.push(`Expected 66 unique scripted voice clips, found ${expectedSet.size}/${expectedIds.length}`);
  }

  // Cross-check shared/assets/manifest.json if present
  try {
    const sharedRaw = await fs.readFile(SHARED_ASSET_MANIFEST_PATH, 'utf8');
    const shared = JSON.parse(sharedRaw);
    const sharedVoiceIds = new Set((shared.voices?.clips || []).map((c) => c.id));
    for (const id of expectedIds) {
      if (!sharedVoiceIds.has(id)) {
        schemaErrors.push(`Clip "${id}" present in generate-voices.mjs but missing from shared/assets/manifest.json`);
      }
    }
    for (const id of sharedVoiceIds) {
      if (!expectedSet.has(id)) {
        schemaErrors.push(`Clip "${id}" present in shared/assets/manifest.json but missing from generate-voices.mjs`);
      }
    }
  } catch {
    // shared/assets/manifest.json optional when running standalone
  }

  const missingInManifest = [];
  const missingOnDisk = [];
  const presentIds = [];

  for (const id of expectedIds) {
    const filename = manifest.clips[id];
    if (!filename) {
      missingInManifest.push(id);
      continue;
    }
    const filePath = path.join(OUTPUT_DIR, filename);
    if (!(await fileExists(filePath))) {
      missingOnDisk.push(`${id} (${filename})`);
      continue;
    }
    presentIds.push(id);
  }

  console.log(`[check:voices] Scripted catalog: ${expectedIds.length} clips | Present & valid on disk: ${presentIds.length}/${expectedIds.length}`);

  if (schemaErrors.length > 0) {
    console.error(`[check:voices] Catalog/contract mismatches (${schemaErrors.length}):`);
    for (const err of schemaErrors) {
      console.error(`  - ${err}`);
    }
  }
  if (missingInManifest.length > 0) {
    console.error(`[check:voices] Missing from manifest.json (${missingInManifest.length}):`);
    console.error(`  ${missingInManifest.join(', ')}`);
  }
  if (missingOnDisk.length > 0) {
    console.error(`[check:voices] Listed in manifest.json but missing/empty on disk (${missingOnDisk.length}):`);
    console.error(`  ${missingOnDisk.join(', ')}`);
  }

  const ok = schemaErrors.length === 0 && missingInManifest.length === 0 && missingOnDisk.length === 0;
  if (!ok) {
    console.error(
      `\n[check:voices] FAILED: ${missingInManifest.length + missingOnDisk.length} voice clip(s) missing. Run:\n  GEMINI_API_KEY=<key> npm run generate:voices`
    );
    process.exit(1);
  }

  console.log('[check:voices] OK — all 66/66 studio voice clips are present and verified.');
  process.exit(0);
}

async function masterExistingClips(useCompression) {
  if (!hasFfmpeg()) {
    console.error('[generate-voices] Error: --master-existing requires ffmpeg on PATH.');
    process.exit(1);
  }
  const manifest = await readManifest();
  let processed = 0;
  for (const clip of STUDIO_VOICE_CLIPS) {
    const existing = manifest.clips[clip.id] || (await findExistingClipFile(clip.id, useCompression));
    if (!existing) continue;
    const srcPath = path.join(OUTPUT_DIR, existing);
    if (!(await fileExists(srcPath))) continue;
    const outFormat = useCompression ? 'mp3' : 'wav';
    const outName = `${clip.id}.${outFormat}`;
    const tmpOut = path.join(OUTPUT_DIR, `.${clip.id}.mastering.${outFormat}`);
    const finalPath = path.join(OUTPUT_DIR, outName);

    masterAudioWithFfmpeg(srcPath, tmpOut, outFormat);
    await fs.rename(tmpOut, finalPath);
    if (existing !== outName) {
      await fs.rm(srcPath, { force: true });
    }
    manifest.clips[clip.id] = outName;
    processed++;
    console.log(`[master] ${clip.id} -> ${outName} (48kHz, -18 LUFS, -1 dBTP, silence-trimmed)`);
  }
  manifest.masterSpec = VOICE_MASTER_SPEC;
  await writeManifest(manifest);
  console.log(`\n[generate-voices] Mastered ${processed} existing clip(s).`);
}

async function readVoiceCache() {
  try {
    const raw = await fs.readFile(VOICE_CACHE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.voices === 'object' && parsed.voices !== null) {
      return parsed;
    }
    return { model: DEFAULT_MODEL, updatedAt: null, voices: parsed || {} };
  } catch {
    return { model: DEFAULT_MODEL, updatedAt: null, voices: {} };
  }
}

async function writeVoiceCache(cache) {
  await fs.mkdir(path.dirname(VOICE_CACHE_PATH), { recursive: true });
  await fs.writeFile(VOICE_CACHE_PATH, `${JSON.stringify(cache, null, 2)}\n`, 'utf8');
}

function extractVoiceId(data) {
  const candidate =
    data?.voice?.name ||
    data?.voice?.voiceId ||
    data?.voice?.id ||
    data?.name ||
    data?.voiceId ||
    data?.id;

  if (typeof candidate !== 'string' || !candidate.trim()) {
    return null;
  }

  // Normalize "voices/voice_123" -> "voice_123" if prefixed, otherwise keep as-is
  return candidate.startsWith('voices/') ? candidate.slice('voices/'.length) : candidate;
}

class RateLimitError extends Error {
  constructor(message, retryAfterMs = 0) {
    super(message);
    this.name = 'RateLimitError';
    this.retryAfterMs = retryAfterMs;
  }
}

async function createDesignedVoice(apiKey, model, profile) {
  const endpoint = `${API_BASE}/voices`;
  const payloads = [
    {
      voice: {
        model,
        type: 'VOICE_TYPE_PROMPTED',
        prompted: { input: profile.geminiDesignPrompt },
      },
      store: true,
    },
    {
      voice: {
        model,
        type: 'prompted',
        prompted: { input: profile.geminiDesignPrompt },
      },
      store: true,
    },
  ];

  let lastErrorText = '';
  for (let attempt = 0; attempt < payloads.length; attempt++) {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(payloads[attempt]),
    });

    if (res.status === 429) {
      const retryAfterSec = Number(res.headers.get('retry-after')) || 0;
      throw new RateLimitError(
        `HTTP 429 rate limited while designing voice for ${profile.label}`,
        retryAfterSec * 1000
      );
    }

    if (res.ok) {
      const data = await res.json();
      const voiceId = extractVoiceId(data);
      if (!voiceId) {
        throw new Error(
          `Voice Design succeeded for ${profile.label} but returned unexpected payload: ${JSON.stringify(data)}`
        );
      }
      return voiceId;
    }

    lastErrorText = await res.text();
    if (res.status !== 400) {
      throw new Error(`HTTP ${res.status} designing voice for ${profile.label}: ${lastErrorText}`);
    }
  }

  throw new Error(`HTTP 400 designing voice for ${profile.label}: ${lastErrorText}`);
}

async function ensureDesignedVoices(apiKey, model, speakersNeeded) {
  const cache = await readVoiceCache();
  let updated = false;

  console.log(`\nDesigning persistent custom British cartoon voices (${model})...`);

  for (const speakerKey of speakersNeeded) {
    const key = String(speakerKey);
    const profile = CHARACTER_VOICE_PROFILES[speakerKey];
    if (!profile) continue;

    if (cache.voices[key]) {
      console.log(`  [cached] ${profile.label} -> ${cache.voices[key]}`);
      continue;
    }

    const voiceId = await createDesignedVoice(apiKey, model, profile);
    cache.voices[key] = voiceId;
    cache.model = model;
    cache.updatedAt = new Date().toISOString();
    updated = true;
    await writeVoiceCache(cache);
    console.log(`  [created] ${profile.label} -> ${voiceId}`);
    await sleep(POLITE_DELAY_MS);
  }

  if (updated) {
    console.log(`Saved custom voice IDs to ${path.relative(ROOT_DIR, VOICE_CACHE_PATH)}`);
  }

  return cache.voices;
}

async function synthesizeClip(apiKey, model, clip, profile, voiceIdOrPrebuilt) {
  const endpoint = `${API_BASE}/models/${encodeURIComponent(model)}:generateContent`;
  const text = clip.geminiText || clip.text;
  const style = clip.style || profile.actingStyle;

  const body = {
    contents: [
      {
        parts: [
          {
            text,
            speechMetadata: {
              style,
            },
          },
        ],
      },
    ],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          voice: voiceIdOrPrebuilt,
        },
      },
    },
  };

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify(body),
  });

  if (res.status === 429) {
    const retryAfterSec = Number(res.headers.get('retry-after')) || 0;
    throw new RateLimitError(`HTTP 429 rate limited on clip "${clip.id}"`, retryAfterSec * 1000);
  }

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`HTTP ${res.status} on clip "${clip.id}": ${errText}`);
  }

  const data = await res.json();
  const parts = data?.candidates?.[0]?.content?.parts || [];
  const audioPart = parts.find((p) => p?.inlineData?.data) || parts[0];
  const base64Data = audioPart?.inlineData?.data;

  if (!base64Data) {
    throw new Error(
      `No inlineData.data returned for clip "${clip.id}": ${JSON.stringify(data).slice(0, 300)}`
    );
  }

  return Buffer.from(base64Data, 'base64');
}

async function findExistingClipFile(clipId, preferMp3) {
  const candidates = preferMp3
    ? [`${clipId}.mp3`, `${clipId}.wav`]
    : [`${clipId}.wav`, `${clipId}.mp3`];

  for (const filename of candidates) {
    if (await fileExists(path.join(OUTPUT_DIR, filename))) {
      return filename;
    }
  }
  return null;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    printUsage();
    process.exit(0);
  }

  if (options.checkManifest) {
    await checkManifestCompleteness();
    return;
  }

  const ffmpegAvailable = hasFfmpeg();
  let useCompression = options.compress === null ? ffmpegAvailable : options.compress;
  if (options.compress === true && !ffmpegAvailable) {
    console.warn('Warning: --compress requested, but ffmpeg is not installed on PATH. Falling back to .wav.');
    useCompression = false;
  }

  if (options.masterExisting) {
    await masterExistingClips(useCompression);
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    printMissingApiKeyGuide();
    process.exit(1);
  }

  await fs.mkdir(OUTPUT_DIR, { recursive: true });
  const manifest = await readManifest();
  manifest.model = options.model;

  let targetClips = STUDIO_VOICE_CLIPS;
  if (options.only && options.only.length > 0) {
    const wanted = new Set(options.only);
    const knownIds = new Set(STUDIO_VOICE_CLIPS.map((c) => c.id));
    for (const id of wanted) {
      if (!knownIds.has(id)) {
        console.warn(`Warning: Unknown clip ID in --only: "${id}"`);
      }
    }
    targetClips = STUDIO_VOICE_CLIPS.filter((c) => wanted.has(c.id));
    if (targetClips.length === 0) {
      console.error('Error: No valid clip IDs matched --only filter.');
      process.exit(1);
    }
  }

  console.log(`Numberblock Rally Voice Generator`);
  console.log(`  Model:        ${options.model}`);
  console.log(`  Voice Mode:   ${options.designVoices ? 'Gemini 3.8 Voice Design (custom cached voices)' : 'Prebuilt Studio Voices + speechMetadata.style'}`);
  console.log(
    `  Mastering:    ${ffmpegAvailable ? `ffmpeg silenceremove + loudnorm (${VOICE_MASTER_SPEC.targetLufs} LUFS / ${VOICE_MASTER_SPEC.truePeakDbtp} dBTP) @ ${VOICE_MASTER_SPEC.sampleRateHz} Hz` : 'raw 24kHz PCM (ffmpeg not on PATH)'}`
  );
  console.log(`  Output Format:${useCompression ? ` ${VOICE_MASTER_SPEC.mp3Bitrate} 48kHz mono MP3` : ` ${ffmpegAvailable ? '48kHz' : '24kHz'} 16-bit mono WAV`}`);
  console.log(`  Clips Queued: ${targetClips.length} / ${STUDIO_VOICE_CLIPS.length}`);

  let designedVoiceMap = {};
  if (options.designVoices) {
    const speakersNeeded = [...new Set(targetClips.map((c) => c.speaker))];
    try {
      designedVoiceMap = await ensureDesignedVoices(apiKey, options.model, speakersNeeded);
    } catch (err) {
      if (err instanceof RateLimitError) {
        console.error(`\nRate limit reached during Voice Design (${err.message}).`);
        console.error('Cached voices so far are saved in scripts/.voice-cache.json. Re-run in a moment to resume!');
        await writeManifest(manifest);
        process.exit(1);
      }
      throw err;
    }
  }

  let generatedCount = 0;
  let skippedCount = 0;
  let failedCount = 0;

  for (let i = 0; i < targetClips.length; i++) {
    const clip = targetClips[i];
    const profile = CHARACTER_VOICE_PROFILES[clip.speaker];
    const progressTag = `[${String(i + 1).padStart(2, '0')}/${String(targetClips.length).padStart(2, '0')}]`;

    if (!options.force) {
      const existingFilename = await findExistingClipFile(clip.id, useCompression);
      if (existingFilename) {
        manifest.clips[clip.id] = existingFilename;
        skippedCount++;
        console.log(`${progressTag} [skip] ${clip.id} (${existingFilename} already exists)`);
        continue;
      }
    }

    const voiceIdOrPrebuilt = options.designVoices
      ? designedVoiceMap[String(clip.speaker)] || profile.geminiPrebuiltVoice
      : profile.geminiPrebuiltVoice;

    let rawAudio = null;
    try {
      rawAudio = await synthesizeClip(apiKey, options.model, clip, profile, voiceIdOrPrebuilt);
    } catch (err) {
      if (err instanceof RateLimitError) {
        const waitMs = Math.min(Math.max(err.retryAfterMs || 4000, 2000), 15000);
        console.warn(`${progressTag} [429] Rate limited on ${clip.id}. Waiting ${Math.round(waitMs / 1000)}s and retrying once...`);
        await sleep(waitMs);
        try {
          rawAudio = await synthesizeClip(apiKey, options.model, clip, profile, voiceIdOrPrebuilt);
        } catch {
          await writeManifest(manifest);
          console.error(`
========================================================================
  Quota / Rate Limit Reached (HTTP 429) on "${clip.id}"
========================================================================
  Progress saved! ${Object.keys(manifest.clips).length} clip(s) are recorded in:
  public/audio/voices/manifest.json

  Re-run the same command in a minute to resume where you left off:
  GEMINI_API_KEY=... npm run generate:voices${options.designVoices ? ' -- --design-voices' : ''}
========================================================================`);
          process.exit(1);
        }
      } else {
        failedCount++;
        console.error(`${progressTag} [fail] ${clip.id}: ${err.message}`);
        await sleep(POLITE_DELAY_MS);
        continue;
      }
    }

    const wavBuffer = ensureWavBuffer(rawAudio);
    const rawTmpWav = path.join(OUTPUT_DIR, `.${clip.id}.raw.wav`);
    const wavFilename = `${clip.id}.wav`;
    const wavPath = path.join(OUTPUT_DIR, wavFilename);

    let finalFilename = wavFilename;
    if (ffmpegAvailable) {
      await fs.writeFile(rawTmpWav, wavBuffer);
      const outFormat = useCompression ? 'mp3' : 'wav';
      const targetName = `${clip.id}.${outFormat}`;
      const targetPath = path.join(OUTPUT_DIR, targetName);
      try {
        masterAudioWithFfmpeg(rawTmpWav, targetPath, outFormat);
        await fs.rm(rawTmpWav, { force: true });
        finalFilename = targetName;
      } catch (convErr) {
        console.warn(`  Warning: ffmpeg mastering failed for ${clip.id}, keeping raw ${wavFilename}: ${convErr.message}`);
        await fs.rename(rawTmpWav, wavPath);
        finalFilename = wavFilename;
      }
    } else {
      await fs.writeFile(wavPath, wavBuffer);
    }

    manifest.clips[clip.id] = finalFilename;
    manifest.generatedAt = new Date().toISOString();
    await writeManifest(manifest);

    generatedCount++;
    console.log(
      `${progressTag} [ok]   ${clip.id} -> ${finalFilename} (${profile.label}, voice=${voiceIdOrPrebuilt})`
    );

    if (i < targetClips.length - 1) {
      await sleep(POLITE_DELAY_MS);
    }
  }

  if (generatedCount > 0 || !manifest.generatedAt) {
    manifest.generatedAt = generatedCount > 0 ? new Date().toISOString() : manifest.generatedAt;
  }
  await writeManifest(manifest);

  console.log(`\nDone!`);
  console.log(`  Generated: ${generatedCount}`);
  console.log(`  Skipped:   ${skippedCount}`);
  console.log(`  Failed:    ${failedCount}`);
  console.log(`  Manifest:  ${path.relative(ROOT_DIR, MANIFEST_PATH)} (${Object.keys(manifest.clips).length}/${STUDIO_VOICE_CLIPS.length} total clips)`);
}

main().catch((err) => {
  console.error('Fatal error in generate-voices:', err);
  process.exit(1);
});
