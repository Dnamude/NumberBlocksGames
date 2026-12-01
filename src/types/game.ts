export type GameMode = 'count-cruise' | 'rally-math' | 'times-share';

export type GameScreen =
  | 'title'
  | 'garage'
  | 'countdown'
  | 'playing'
  | 'pitstop'
  | 'podium';

export type NumberblockId =
  | 1
  | 2
  | 3
  | 4
  | 5
  | 6
  | 7
  | 8
  | 9
  | 10
  | 11
  | 12
  | 13
  | 14
  | 15
  | 16
  | 17
  | 18
  | 19
  | 20;

export type MathOperator = '+' | '-' | '×' | '÷';

export interface BlockOffset {
  x: number;
  y: number;
  z: number;
  color: string;
  borderColor?: string;
  hasDiceDots?: number;
}

export type CarSpeedSetting = 'slow' | 'normal' | 'fast';
export type RaceLengthSetting = 'short' | 'medium' | 'long';
export type CountTargetSetting = 5 | 10 | 20;

export interface NumberblockSpec {
  id: NumberblockId;
  name: string;
  primaryColor: string;
  accentColor: string;
  kartColor: string;
  kartStripeColor: string;
  catchphrase: string;
  rallyLine: string;
  columns: number;
  rows: number;
  blocks: BlockOffset[];
  accessory:
    | 'none'
    | 'glasses'
    | 'jester-hat'
    | 'square-brows'
    | 'star-eye'
    | 'dice'
    | 'rainbow'
    | 'octo-mask'
    | 'grey-square'
    | 'rocket-stars'
    | 'soccer-fan'
    | 'super-rectangle'
    | 'skater-helmet'
    | 'step-mask'
    | 'big-square'
    | 'painter-beret'
    | 'speed-bolts'
    | 'crazy-shapes'
    | 'top-hat';
  wheelCountLabel: string;
  carStyleName: string;
  baseSpeed: number;
}

export type CountArchBehavior = 'keep' | 'step-up' | 'transform';
export type AtmosphereTheme = 'morning' | 'sunset' | 'starlight';
export type DesktopQualityTier = 'ultra' | 'high' | 'balanced';

export interface NumberblockLayoutOverride {
  cols: number;
  rows: number;
}

export interface ParentSettings {
  musicEnabled: boolean;
  sfxEnabled: boolean;
  voiceEnabled: boolean;
  useFamilyVoice: boolean;
  autoSteerAssist: boolean;
  maxCountTarget: CountTargetSetting;
  pitStopQuizzes: boolean;
  carSpeed: CarSpeedSetting;
  raceLength: RaceLengthSetting;
  dramaticSlowMo: boolean;
  numberMagnet: boolean;
  countArchBehavior: CountArchBehavior;
  atmosphereTheme: AtmosphereTheme;
  desktopQuality: DesktopQualityTier;
  showTouchControlsOnDesktop: boolean;
}

export interface MathEventPayload {
  left: number;
  operator: MathOperator;
  right: number;
  result: number;
  title: string;
  subtitle: string;
  voiceLine: string;
  color: string;
  dramatic?: boolean;
}

export type StickerId =
  | 'first-rally'
  | 'count-to-five'
  | 'count-to-ten'
  | 'four-wheel-drive'
  | 'friend-combiner'
  | 'ramp-jumper'
  | 'blob-collector'
  | 'double-dipper-hero'
  | 'one-lifts-trophy'
  | 'ten-rocket-star'
  | 'super-rectangle-twelve'
  | 'twenty-champion';

export interface StickerSpec {
  id: StickerId;
  title: string;
  subtitle: string;
  badgeText: string;
  color: string;
  accentColor: string;
}

export interface PitStopQuestion {
  prompt: string;
  voicePrompt: string;
  visualType: 'count-blocks' | 'count-wheels' | 'equation' | 'tap-count' | 'ten-frame';
  tapItemKind?: 'blocks' | 'wheels';
  visualCount: number;
  filledCount?: number;
  targetTotal?: number;
  leftNum?: number;
  operator?: MathOperator;
  rightNum?: number;
  correctAnswer: number;
  choices: number[];
  accentColor: string;
}

export interface HudState {
  mode: GameMode;
  currentNumber: NumberblockId;
  countProgress: number;
  countTarget: number;
  blobsCollected: number;
  racePosition: number;
  totalRacers: number;
  trackProgress: number; // 0 to 1
  speedKmh: number;
  boostCharge: number; // 0 to 1
  starsEarned: number;
  commentary: string;
  isBoosting?: boolean;
  driftCharge?: number; // 0 to 1
  driftTier?: 0 | 1 | 2 | 3;
  isPhotoMode?: boolean;
  activeGamepad?: boolean;
  atmosphereTheme?: AtmosphereTheme;
}

export interface PodiumResult {
  mode: GameMode;
  finisherNumber: NumberblockId;
  startingNumber: NumberblockId;
  place: number;
  starsEarned: number;
  blobsCollected: number;
  equationsSolved: number;
  highestCount: number;
  isOneSurpriseWin: boolean;
  newlyUnlockedStickers?: StickerId[];
}

export interface InputState {
  left: boolean;
  right: boolean;
  jump: boolean;
  boost: boolean;
  drift?: boolean;
  steerAnalog: number; // -1 to 1
  dragSteerX?: number | null; // normalized -1..1 target lane from 1-finger drag
}

export type TrackFeatureType =
  | 'start'
  | 'count-gate'
  | 'rock'
  | 'double-dipper'
  | 'merge-gate'
  | 'multiply-gate'
  | 'divide-gate'
  | 'fork-choice'
  | 'array-morph'
  | 'ramp'
  | 'mud-puddle'
  | 'blob-cluster'
  | 'finish';

export interface TrackFeature {
  id: string;
  type: TrackFeatureType;
  z: number; // progress distance along track (0 to trackLength)
  laneX: number; // lateral position (-1 to 1 normalized)
  value?: number; // number for gate, subtract/add/multiply/divide operand
  label?: string;
  triggered: boolean;
  forkKind?: 'subitize' | 'bond' | 'factor';
  forkPrompt?: string;
  forkTarget?: number;
  forkVisualCount?: number;
  forkLeftValue?: number;
  forkRightValue?: number;
  forkLeftOp?: MathOperator;
  forkRightOp?: MathOperator;
  forkPromptShown?: boolean;
  arrayCols?: number;
  arrayRows?: number;
}
