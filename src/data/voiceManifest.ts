import { MathOperator, NumberblockId } from '../types/game';

export type VoiceSpeakerId = NumberblockId | 'announcer';

export interface CharacterVoiceProfile {
  speaker: VoiceSpeakerId;
  label: string;
  /** Prebuilt Gemini 3.8 TTS studio voice fallback */
  geminiPrebuiltVoice: string;
  /** Natural-language Voice Design prompt for Gemini 3.8 Flash TTS */
  geminiDesignPrompt: string;
  /** Turn-level acting direction passed in speechMetadata.style */
  actingStyle: string;
  /** Expressive pitch & rate tuning for Web Speech fallback */
  webSpeechPitch: number;
  webSpeechRate: number;
  /** Matches the studio character's gender so Web Speech fallback never swaps male/female */
  webSpeechGender: 'female' | 'male';
  /** Deterministic slot across distinct OS voices of the same gender */
  webSpeechVoiceSlot: number;
}

export interface VoiceClipDefinition {
  id: string;
  speaker: VoiceSpeakerId;
  text: string;
  /** Verbatim transcript with optional Gemini 3.8 inline vocal tags (<laugh>, <sigh>, <short pause>) */
  geminiText?: string;
  style?: string;
  /** True for extended clips that gracefully fall back to Web Speech when not yet present in manifest.json */
  optional?: boolean;
}

export interface FamilyVoiceSlot {
  id: string;
  label: string;
  promptText: string;
  accentColor: string;
}

export const CHARACTER_VOICE_PROFILES: Record<VoiceSpeakerId, CharacterVoiceProfile> = {
  announcer: {
    speaker: 'announcer',
    label: 'Major Three (Commentator)',
    geminiPrebuiltVoice: 'Puck',
    geminiDesignPrompt:
      'Theatrical, bubbly, high-energy British animation voice actress performing a cheerful circus ringmaster and upbeat sports commentator, bright lively timbre, crisp storybook charm.',
    actingStyle: 'excited, bouncy British sports announcer',
    webSpeechPitch: 1.24,
    webSpeechRate: 1.0,
    webSpeechGender: 'female',
    webSpeechVoiceSlot: 0,
  },
  1: {
    speaker: 1,
    label: 'One',
    geminiPrebuiltVoice: 'Leda',
    geminiDesignPrompt:
      'High-pitched, bubbly, bright-voiced British animation actress performing a cheerful whimsical sprite mascot, energetic, warm, and sparkling with joy.',
    actingStyle: 'bubbly, high-pitched, delighted British animation mascot',
    webSpeechPitch: 1.48,
    webSpeechRate: 1.02,
    webSpeechGender: 'female',
    webSpeechVoiceSlot: 0,
  },
  2: {
    speaker: 2,
    label: 'Two',
    geminiPrebuiltVoice: 'Puck',
    geminiDesignPrompt:
      'Upbeat, bouncy, slightly quirky British male animation voice actor performing a cheerful musical tap-dancing character with playful rhythm.',
    actingStyle: 'cheerful, rhythmic, playful British voice',
    webSpeechPitch: 1.28,
    webSpeechRate: 1.0,
    webSpeechGender: 'male',
    webSpeechVoiceSlot: 0,
  },
  3: {
    speaker: 3,
    label: 'Three',
    geminiPrebuiltVoice: 'Zephyr',
    geminiDesignPrompt:
      'Theatrical, lively, bouncy British female animation voice actor performing a cheeky, proud stage juggler with bright joyful energy.',
    actingStyle: 'theatrical, cheeky, proud British cartoon performer',
    webSpeechPitch: 1.32,
    webSpeechRate: 1.02,
    webSpeechGender: 'female',
    webSpeechVoiceSlot: 1,
  },
  4: {
    speaker: 4,
    label: 'Four',
    geminiPrebuiltVoice: 'Achird',
    geminiDesignPrompt:
      'Warm, friendly, steady British male animation voice actor performing an enthusiastic, dependable buddy character with gentle good cheer.',
    actingStyle: 'warm, sturdy, friendly British cartoon buddy',
    webSpeechPitch: 1.06,
    webSpeechRate: 0.96,
    webSpeechGender: 'male',
    webSpeechVoiceSlot: 1,
  },
  5: {
    speaker: 5,
    label: 'Five',
    geminiPrebuiltVoice: 'Aoede',
    geminiDesignPrompt:
      'Confident, bright, musical British female animation voice actor performing an upbeat pop-star character, cool, warm, and encouraging.',
    actingStyle: 'bright, musical, upbeat pop-star energy',
    webSpeechPitch: 1.18,
    webSpeechRate: 0.99,
    webSpeechGender: 'female',
    webSpeechVoiceSlot: 2,
  },
  6: {
    speaker: 6,
    label: 'Six',
    geminiPrebuiltVoice: 'Kore',
    geminiDesignPrompt:
      'Playful, expressive British female animation voice actor performing a witty, game-loving character with jazzy rhythm and sparkling energy.',
    actingStyle: 'playful, jazzy, game-loving British charm',
    webSpeechPitch: 1.22,
    webSpeechRate: 1.01,
    webSpeechGender: 'female',
    webSpeechVoiceSlot: 3,
  },
  7: {
    speaker: 7,
    label: 'Seven',
    geminiPrebuiltVoice: 'Vindemiatrix',
    geminiDesignPrompt:
      'Sunny, breezy, optimistic British male animation voice actor performing a cheerful lucky adventurer full of rainbow wonder and lighthearted warmth.',
    actingStyle: 'sunny, cheerful, breezy British voice',
    webSpeechPitch: 1.16,
    webSpeechRate: 0.98,
    webSpeechGender: 'male',
    webSpeechVoiceSlot: 2,
  },
  8: {
    speaker: 8,
    label: 'Eight (Octoblock)',
    geminiPrebuiltVoice: 'Fenrir',
    geminiDesignPrompt:
      'Heroic, booming, friendly British baritone animation voice actor performing a bold, theatrical animated superhero with warm comedic flair.',
    actingStyle: 'heroic, booming, joyful cartoon superhero',
    webSpeechPitch: 0.86,
    webSpeechRate: 0.95,
    webSpeechGender: 'male',
    webSpeechVoiceSlot: 3,
  },
  9: {
    speaker: 9,
    label: 'Nine',
    geminiPrebuiltVoice: 'Charon',
    geminiDesignPrompt:
      'Calm, gentle, slightly nasal British male animation voice actor performing a relaxed, good-natured gentle giant with dry comedic warmth.',
    actingStyle: 'calm, gentle, slightly stuffy British tone',
    webSpeechPitch: 0.92,
    webSpeechRate: 0.92,
    webSpeechGender: 'male',
    webSpeechVoiceSlot: 4,
  },
  10: {
    speaker: 10,
    label: 'Ten',
    geminiPrebuiltVoice: 'Callirrhoe',
    geminiDesignPrompt:
      'Energetic, bright, courageous British female animation voice actor performing an adventurous rocket-captain hero, triumphant and inspiring.',
    actingStyle: 'energetic, heroic, bright rocket captain',
    webSpeechPitch: 1.12,
    webSpeechRate: 1.0,
    webSpeechGender: 'female',
    webSpeechVoiceSlot: 4,
  },
  11: {
    speaker: 11,
    label: 'Eleven',
    geminiPrebuiltVoice: 'Puck',
    geminiDesignPrompt:
      'Sporty, enthusiastic, upbeat British female animation voice actor performing a spirited football fan cheering from the pitch, lively and cheerful.',
    actingStyle: 'sporty, bubbly, match-day British football fan',
    webSpeechPitch: 1.26,
    webSpeechRate: 1.03,
    webSpeechGender: 'female',
    webSpeechVoiceSlot: 1,
  },
  12: {
    speaker: 12,
    label: 'Twelve',
    geminiPrebuiltVoice: 'Aoede',
    geminiDesignPrompt:
      'Poised, zen-cool, radiant British female animation voice actor performing a calm martial-arts super-rectangle master with bright joyful clarity.',
    actingStyle: 'serene, confident, radiant British super-rectangle',
    webSpeechPitch: 1.14,
    webSpeechRate: 0.97,
    webSpeechGender: 'female',
    webSpeechVoiceSlot: 2,
  },
  13: {
    speaker: 13,
    label: 'Thirteen',
    geminiPrebuiltVoice: 'Zephyr',
    geminiDesignPrompt:
      'Zany, goofy, theatrical British male animation voice actor performing a slapstick circus juggler bursting with surprised giggles and upbeat charm.',
    actingStyle: 'zany, playful, comical British circus juggler',
    webSpeechPitch: 1.24,
    webSpeechRate: 1.04,
    webSpeechGender: 'male',
    webSpeechVoiceSlot: 0,
  },
  14: {
    speaker: 14,
    label: 'Fourteen',
    geminiPrebuiltVoice: 'Achird',
    geminiDesignPrompt:
      'Cool, laid-back, radical British male animation voice actor performing an extreme skateboarder hero full of friendly thrills and smooth confidence.',
    actingStyle: 'cool, adventurous, upbeat British extreme skater',
    webSpeechPitch: 1.08,
    webSpeechRate: 1.02,
    webSpeechGender: 'male',
    webSpeechVoiceSlot: 1,
  },
  15: {
    speaker: 15,
    label: 'Fifteen',
    geminiPrebuiltVoice: 'Kore',
    geminiDesignPrompt:
      'Clever, crisp, mysterious-yet-warm British female animation voice actor performing a secret-agent squad leader with sparkling teamwork energy.',
    actingStyle: 'sharp, encouraging, secret-agent British squad leader',
    webSpeechPitch: 1.16,
    webSpeechRate: 1.0,
    webSpeechGender: 'female',
    webSpeechVoiceSlot: 3,
  },
  16: {
    speaker: 16,
    label: 'Sixteen',
    geminiPrebuiltVoice: 'Leda',
    geminiDesignPrompt:
      'Bubbly, disco-loving, big-hearted British female animation voice actor performing a bouncy square-party champion full of rhythm and sparkle.',
    actingStyle: 'bubbly, rhythmic, party-loving British square star',
    webSpeechPitch: 1.2,
    webSpeechRate: 1.01,
    webSpeechGender: 'female',
    webSpeechVoiceSlot: 0,
  },
  17: {
    speaker: 17,
    label: 'Seventeen',
    geminiPrebuiltVoice: 'Vindemiatrix',
    geminiDesignPrompt:
      'Artistic, dreamy, enthusiastic British male animation voice actor performing an expressive rainbow painter delighted by every colour and brushstroke.',
    actingStyle: 'artistic, whimsical, warm British painter',
    webSpeechPitch: 1.13,
    webSpeechRate: 0.98,
    webSpeechGender: 'male',
    webSpeechVoiceSlot: 2,
  },
  18: {
    speaker: 18,
    label: 'Eighteen',
    geminiPrebuiltVoice: 'Fenrir',
    geminiDesignPrompt:
      'Turbo-charged, electric, heroic British male animation voice actor performing a supersonic racer zooming with high-octane joy and friendly hype.',
    actingStyle: 'fast, electric, superhero British speedster',
    webSpeechPitch: 1.04,
    webSpeechRate: 1.08,
    webSpeechGender: 'male',
    webSpeechVoiceSlot: 3,
  },
  19: {
    speaker: 19,
    label: 'Nineteen',
    geminiPrebuiltVoice: 'Charon',
    geminiDesignPrompt:
      'Quirky, creative, mischievous British female animation voice actor performing a shape-shifting trickster giggling with clever invention.',
    actingStyle: 'quirky, inventive, playful British shape-shifter',
    webSpeechPitch: 1.19,
    webSpeechRate: 1.0,
    webSpeechGender: 'female',
    webSpeechVoiceSlot: 4,
  },
  20: {
    speaker: 20,
    label: 'Twenty',
    geminiPrebuiltVoice: 'Callirrhoe',
    geminiDesignPrompt:
      'Dashing, theatrical, show-stopping British male animation voice actor performing a dapper top-hatted swing-dance showman bursting with celebratory charm.',
    actingStyle: 'dapper, theatrical, triumphant British dance showman',
    webSpeechPitch: 0.96,
    webSpeechRate: 0.98,
    webSpeechGender: 'male',
    webSpeechVoiceSlot: 4,
  },
};

export const FAMILY_VOICE_SLOTS: FamilyVoiceSlot[] = [
  { id: 'num_1', label: '1', promptText: 'One!', accentColor: '#E53935' },
  { id: 'num_2', label: '2', promptText: 'Two!', accentColor: '#FB8C00' },
  { id: 'num_3', label: '3', promptText: 'Three!', accentColor: '#FDD835' },
  { id: 'num_4', label: '4', promptText: 'Four!', accentColor: '#43A047' },
  { id: 'num_5', label: '5', promptText: 'Five!', accentColor: '#29B6F6' },
  { id: 'num_6', label: '6', promptText: 'Six!', accentColor: '#7E57C2' },
  { id: 'num_7', label: '7', promptText: 'Seven!', accentColor: '#AB47BC' },
  { id: 'num_8', label: '8', promptText: 'Eight!', accentColor: '#EC407A' },
  { id: 'num_9', label: '9', promptText: 'Nine!', accentColor: '#757575' },
  { id: 'num_10', label: '10', promptText: 'Ten!', accentColor: '#E53935' },
  { id: 'countdown_go', label: 'GO!', promptText: 'GO! Pedal power!', accentColor: '#43A047' },
  { id: 'cheer_hooray', label: 'Yay!', promptText: 'Hooray! Super counting!', accentColor: '#FF9800' },
];

export const STUDIO_VOICE_CLIPS: VoiceClipDefinition[] = [
  // Counting 1-10 (spoken cheerfully by each matching Numberblock!)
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
  { id: 'num_11', speaker: 11, text: 'Eleven!', geminiText: 'Eleven!', optional: true },
  { id: 'num_12', speaker: 12, text: 'Twelve!', geminiText: 'Twelve!', optional: true },
  { id: 'num_13', speaker: 13, text: 'Thirteen!', geminiText: 'Thirteen!', optional: true },
  { id: 'num_14', speaker: 14, text: 'Fourteen!', geminiText: 'Fourteen!', optional: true },
  { id: 'num_15', speaker: 15, text: 'Fifteen!', geminiText: 'Fifteen!', optional: true },
  { id: 'num_16', speaker: 16, text: 'Sixteen!', geminiText: 'Sixteen!', optional: true },
  { id: 'num_17', speaker: 17, text: 'Seventeen!', geminiText: 'Seventeen!', optional: true },
  { id: 'num_18', speaker: 18, text: 'Eighteen!', geminiText: 'Eighteen!', optional: true },
  { id: 'num_19', speaker: 19, text: 'Nineteen!', geminiText: 'Nineteen!', optional: true },
  { id: 'num_20', speaker: 20, text: 'Twenty!', geminiText: 'Twenty!', optional: true },

  // Modular equation words for dynamic stitching
  { id: 'op_plus', speaker: 'announcer', text: 'plus' },
  { id: 'op_minus', speaker: 'announcer', text: 'minus' },
  { id: 'op_times', speaker: 'announcer', text: 'times', optional: true },
  { id: 'op_divided_by', speaker: 'announcer', text: 'divided by', optional: true },
  { id: 'op_equals', speaker: 'announcer', text: 'equals' },

  // Character catchphrases (Garage & selection)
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
  { id: 'char_11_catchphrase', speaker: 11, text: 'Eleven! Football fan, goal!', optional: true },
  { id: 'char_12_catchphrase', speaker: 12, text: 'Twelve! Super rectangle, three by four!', optional: true },
  { id: 'char_13_catchphrase', speaker: 13, text: 'Thirteen! Ten and three, woo-hoo!', optional: true },
  { id: 'char_14_catchphrase', speaker: 14, text: 'Fourteen! Extreme double seven!', optional: true },
  { id: 'char_15_catchphrase', speaker: 15, text: 'Fifteen! Super secret Step Squad!', optional: true },
  { id: 'char_16_catchphrase', speaker: 16, text: 'Sixteen! Four by four big square!', optional: true },
  { id: 'char_17_catchphrase', speaker: 17, text: 'Seventeen! Ten and seven, let us paint!', optional: true },
  { id: 'char_18_catchphrase', speaker: 18, text: 'Eighteen! Super speedy rectangle!', optional: true },
  { id: 'char_19_catchphrase', speaker: 19, text: 'Nineteen! Crazy shapes coming through!', optional: true },
  { id: 'char_20_catchphrase', speaker: 20, text: 'Twenty! Two tens, let us dance!', optional: true },

  // Iconic Episode Hero Equations (S3E12 Numberblock Rally)
  { id: 'eq_10_minus_1_9', speaker: 'announcer', text: 'Ten minus one equals nine!', style: 'excited and clear educational sports announcer' },
  { id: 'eq_8_minus_2_6', speaker: 'announcer', text: 'Eight minus two equals six!', style: 'excited and clear educational sports announcer' },
  { id: 'eq_7_minus_3_4', speaker: 'announcer', text: 'Seven minus three equals four!', style: 'excited and clear educational sports announcer' },
  { id: 'eq_9_minus_3_6', speaker: 'announcer', text: 'Nine minus three equals six!', style: 'excited and clear educational sports announcer' },
  { id: 'eq_6_minus_3_3', speaker: 'announcer', text: 'Six minus three equals three!', style: 'excited and clear educational sports announcer' },
  { id: 'eq_3_plus_3_6', speaker: 'announcer', text: 'Three plus three equals six!', style: 'joyful celebratory British announcer' },
  { id: 'eq_9_minus_1_8', speaker: 8, text: 'Nine minus one equals eight! Octoblock, back in action!', style: 'heroic and delighted' },

  // Rally Commentary, Countdown & Celebrations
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
  { id: 'rebuild_arch_prompt', speaker: 'announcer', text: 'Rebuild arch! How many more blocks do you need to get back?', optional: true },
  { id: 'rebuild_perfect_dodge', speaker: 'announcer', text: 'Perfect dodge! All your blocks are still there! Super boost!', optional: true },
  { id: 'rebuild_restored', speaker: 'announcer', text: 'You rebuilt your Numberblock! Back to full power!', optional: true },
];

/** Complete ordered list of all 66 declared studio voice clip IDs. */
export const STUDIO_VOICE_CLIP_IDS: readonly string[] = STUDIO_VOICE_CLIPS.map(
  (clip) => clip.id
);

/** Fast O(1) lookup table for all 66 voice clip definitions. */
export const STUDIO_VOICE_CLIP_BY_ID: Readonly<Record<string, VoiceClipDefinition>> =
  Object.freeze(
    Object.fromEntries(STUDIO_VOICE_CLIPS.map((clip) => [clip.id, clip]))
  );

export function getVoiceClipDefinition(clipId: string): VoiceClipDefinition | undefined {
  return STUDIO_VOICE_CLIP_BY_ID[clipId];
}

export function isOptionalVoiceClip(clipId: string): boolean {
  return Boolean(STUDIO_VOICE_CLIP_BY_ID[clipId]?.optional);
}

/**
 * Safely resolves a clip path from a loaded manifest, returning `null` without
 * throwing when an extended/optional clip has not been generated into manifest.json yet.
 */
export function resolveManifestClipPath(
  manifest: Partial<GeneratedVoiceManifest> | null | undefined,
  clipId: string
): string | null {
  if (!manifest?.clips || typeof manifest.clips !== 'object') {
    return null;
  }
  const raw = manifest.clips[clipId];
  return typeof raw === 'string' && raw.trim().length > 0 ? raw.trim() : null;
}

export function getVoiceClipFallbackText(clipId: string): string | undefined {
  return STUDIO_VOICE_CLIP_BY_ID[clipId]?.text;
}

export interface GeneratedVoiceManifest {
  generatedAt: string | null;
  model: string;
  clips: Record<string, string>;
}

export function getEquationClipId(
  left: number,
  op: MathOperator,
  right: number,
  result: number
): string {
  const opName =
    op === '+'
      ? 'plus'
      : op === '-'
        ? 'minus'
        : op === '×'
          ? 'times'
          : 'divided_by';
  return `eq_${left}_${opName}_${right}_${result}`;
}
