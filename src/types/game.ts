export type GameMode =
  | 'count-cruise'
  | 'rally-math'
  | 'times-share'
  | 'rebuild-rally'
  | 'explore';

export type EducationLevel = 'explorer-2-4' | 'builder-4-6' | 'master-6-8';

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

export type CountArchBehavior = 'off' | 'keep' | 'step-up' | 'transform';
export type RaceMathOpsSetting = 'add-sub' | 'all-ops';
export type CourseLayoutSetting = 'classic' | 'grand-prix' | 'coaster';
export type AtmosphereTheme = 'morning' | 'sunset' | 'starlight';
export type DesktopQualityTier = 'ultra' | 'high' | 'balanced';

export type RacerAbilityKind =
  | 'slipstream'
  | 'air-ace'
  | 'boost-charge'
  | 'terrain-armor'
  | 'blob-surge'
  | 'lucky-dice'
  | 'rainbow-shield'
  | 'apex-master'
  | 'sneeze-jet'
  | 'rocket-start'
  | 'overtake-sprint';

export interface RacerAbilitySpec {
  id: NumberblockId;
  kind: RacerAbilityKind;
  name: string;
  shortTag: string;
  description: string;
  badgeColor: string;
}

export type WeatherSetting = 'clear' | 'sunshower';

export type ExploreBuddyCollisionMode = 'combine' | 'ask' | 'bounce' | 'wave';

export type SurfaceType = 'asphalt' | 'grass' | 'mud' | 'wood' | 'stone' | 'water';

export type AgeBand = 'toddler' | 'kid';

export interface ChildProfile {
  id: string;
  name: string;
  avatarNumber: NumberblockId;
  ageBand: AgeBand;
  createdAt: number;
}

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
  /** 0 (true zero pull) to 100 (strong toddler-friendly magnetism) */
  numberMagnetStrength: number;
  countArchBehavior: CountArchBehavior;
  raceMathOps: RaceMathOpsSetting;
  splitObstacles: boolean;
  /** Number of friendly roaming Numberblock 1 buddies on the road (0..8) */
  roamingOnesCount: number;
  /** Number of wandering Numberblocks roaming Numberland Island in Explore mode (0..20) */
  exploreRoamingCount: number;
  /** What happens when running into a wandering Numberblock in Explore mode */
  exploreBuddyCollision: ExploreBuddyCollisionMode;
  courseLayout: CourseLayoutSetting;
  racerAbilities: boolean;
  atmosphereTheme: AtmosphereTheme;
  weather: WeatherSetting;
  desktopQuality: DesktopQualityTier;
  showTouchControlsOnDesktop: boolean;
  educationLevel: EducationLevel;
  /** Reduces camera shake, speed-line jitter, and rapid motion; auto-respects prefers-reduced-motion */
  calmCamera?: boolean;
  /** Simplified UI density & target sizing preset ('toddler' = ages 2-4, 'kid' = ages 4-8) */
  ageBand?: AgeBand;
  /** Mirrors touch jump/action controls for left-handed players */
  leftHandedTouch?: boolean;
  /** Prefer drive-through answer gates over full-screen modal pit-stop quizzes */
  driveThroughQuizzes?: boolean;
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
  | 'twenty-champion'
  | 'rebuild-hero'
  | 'perfect-dodger'
  | 'numberland-explorer'
  | 'quest-hero'
  | 'pad-master'
  | 'super-shaper'
  | 'world-builder';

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
  visualType:
    | 'count-blocks'
    | 'count-wheels'
    | 'equation'
    | 'tap-count'
    | 'ten-frame'
    | 'rebuild-bond';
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
  /** Links race pit-stop quizzes into the mastery tracker (B6) */
  skillKey?: MathSkillKey;
}

export interface HudState {
  mode: GameMode;
  currentNumber: NumberblockId;
  targetNumber?: NumberblockId;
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
  weather?: WeatherSetting;
  courseLayout?: CourseLayoutSetting;
  abilityName?: string;
  abilityStatus?: string;
  abilityColor?: string;
  abilityTriggered?: boolean;
  shieldActive?: boolean;
  activePowerCharge?: number; // 0 to 1
  activePowerReady?: boolean;
  slipstreamCharge?: number; // 0 to 1
  isSlipstreaming?: boolean;
  activeProfileId?: string;
  coopP2Active?: boolean;
  surfaceType?: SurfaceType;
  isPaused?: boolean;
  exploreHud?: ExploreHudState | null;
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
  rebuiltCount?: number;
  perfectArches?: number;
  newlyUnlockedStickers?: StickerId[];
}

export interface InputState {
  left: boolean;
  right: boolean;
  jump: boolean;
  boost: boolean;
  drift?: boolean;
  power?: boolean;
  steerAnalog: number; // -1 to 1
  dragSteerX?: number | null; // normalized -1..1 target lane from 1-finger drag
  forward?: boolean;
  backward?: boolean;
  moveAnalogY?: number; // -1 (back/down) to +1 (forward/up)
  interact?: boolean;
  summonKart?: boolean;
  morphStep?: -1 | 0 | 1;
  dragMoveY?: number | null;
  cameraOrbitX?: number;
  cameraOrbitY?: number;
  trick?: boolean;
}

export type TrackFeatureType =
  | 'start'
  | 'count-gate'
  | 'rebuild-gate'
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

export type ModelKey =
  | 'wheel_sport'
  | 'wheel_offroad'
  | 'wheel_f1'
  | 'wheel_mono'
  | 'chassis_unicycle'
  | 'chassis_moto'
  | 'chassis_trike'
  | 'chassis_jeep'
  | 'chassis_cruiser'
  | 'chassis_rocket'
  | 'chassis_skate_deck'
  | 'chassis_limo'
  | 'seat_bucket'
  | 'steering_gt'
  | 'handlebar_rally'
  | 'spoiler_aero'
  | 'exhaust_twin'
  | 'headlight_round'
  | 'headlight_square'
  | 'tree_oak'
  | 'tree_pine'
  | 'boulder_split'
  | 'arch_pillar'
  | 'barrier_curb'
  | 'ramp_wedge'
  | 'trophy_cup'
  | 'suspension_coil'
  | 'grandstand_crowd'
  | 'hot_air_balloon'
  | 'rainbow_arch_prop'
  | 'waterfall_cliff';

export type PbrSurfaceKey = 'asphalt' | 'grass' | 'rock' | 'wood' | 'stone';

export interface KartSuspensionTelemetry {
  chassisPitch: number;
  chassisRoll: number;
  wheelCompressions: [number, number, number, number];
  lateralSlip: number;
  groundClearance: number;
  isPhysicsDriven: boolean;
}

export type ExploreVisualKind =
  | 'counting'
  | 'subitize-dice'
  | 'ten-frame'
  | 'number-bond'
  | 'equation-blocks'
  | 'pattern'
  | 'array-grid'
  | 'fair-share'
  | 'place-value';

export type ExploreNpcId =
  | 'npc-one'
  | 'npc-three'
  | 'npc-four'
  | 'npc-five'
  | 'npc-six'
  | 'npc-seven'
  | 'npc-ten'
  | 'npc-twelve';

export type ExploreRealmId =
  | 'realm-one'
  | 'realm-three'
  | 'realm-four'
  | 'realm-five'
  | 'realm-six'
  | 'realm-seven'
  | 'realm-ten'
  | 'realm-twelve';

export interface ExploreRealmSpec {
  id: ExploreRealmId;
  npcId: ExploreNpcId;
  numberId: NumberblockId;
  name: string;
  subtitle: string;
  focusSummary: string;
  centerX: number;
  centerZ: number;
  islandRadius: number;
  playableRadius: number;
  angleRad: number;
  bridgeStartR: number;
  bridgeEndR: number;
  teleportX: number;
  teleportZ: number;
  accentHex: string;
  groundHex: string;
  hostNumber?: NumberblockId;
  hostName?: string;
  weightPadTarget?: NumberblockId;
  chestId?: string;
}

export interface ExploreRealmShrineSpec {
  id: string;
  realmId: ExploreRealmId;
  numberId: NumberblockId;
  slotIndex: 0 | 1 | 2;
  title: string;
  topicTag: string;
  worldX: number;
  worldZ: number;
  accentHex: string;
}

export interface ExploreRealmHostSpec {
  id: string;
  realmId: ExploreRealmId;
  numberId: NumberblockId;
  name: string;
  role: string;
  biomeName: string;
  worldX: number;
  worldZ: number;
  facingRad: number;
  accentHex: string;
}

export interface ExploreRealmChestSpec {
  id: string;
  realmId: ExploreRealmId;
  numberId: NumberblockId;
  title: string;
  biomeName: string;
  worldX: number;
  worldZ: number;
  accentHex: string;
}

export interface ExploreTeleportPoint {
  id: string;
  kind: 'hub' | 'npc' | 'realm' | 'shrine' | 'realm-host' | 'realm-chest' | 'pad';
  label: string;
  subtitle: string;
  x: number;
  z: number;
  unlocked: boolean;
  lockedHint?: string;
  unlockNpcTeleportId?: string;
  numberId?: NumberblockId;
  realmId?: ExploreRealmId;
  accentHex: string;
  completedCount?: number;
  totalCount?: number;
  completed?: boolean;
}

export interface ExploreVisualModel {
  kind: ExploreVisualKind;
  op?: MathOperator;
  leftNum?: number;
  rightNum?: number;
  targetNum?: number;
  totalNum?: number;
  parts?: number[];
  patternSeq?: Array<number | null>;
  rows?: number;
  cols?: number;
  highlightNum?: number;
}

export type MathSkillKey =
  | 'counting'
  | 'subitizing'
  | 'bonds-to-10'
  | 'add-sub'
  | 'patterns'
  | 'multiplication-arrays'
  | 'division-fair-share'
  | 'place-value';

export interface SkillMasteryEntry {
  attempts: number;
  correct: number;
  streak: number;
  lastPracticedAt: number;
  masteryPct: number;
  /** Number of distinct calendar sessions where the learner answered correctly */
  sessionsPassed?: number;
  /** ISO date strings (YYYY-MM-DD) of distinct sessions with a correct answer */
  distinctSessionDays?: string[];
  /** Epoch ms timestamp when spaced review is next due */
  nextReviewAt?: number;
  /** Current spaced repetition interval in days (1, 3, or 7) */
  reviewIntervalDays?: number;
}

export interface ExploreSaveData {
  xp: number;
  explorerLevel: number;
  stars: number;
  befriendedNpcs: ExploreNpcId[];
  completedQuestIds: string[];
  openedChestIds: string[];
  activatedPadIds: string[];
  transformedDistrictIds: string[];
  collectedBlobIds: string[];
  lastNumberId: NumberblockId;
  unlockedRealmIds?: ExploreRealmId[];
  completedShrineIds?: string[];
  askedQuestionIds?: Record<string, string[]>;
  activatedRealmPads?: string[];
  openedRealmChests?: string[];
}

export interface MathProgressSummary {
  skills: Record<MathSkillKey, SkillMasteryEntry>;
  totalSolved: number;
  totalAttempts: number;
  recommendedLevel: EducationLevel;
  islandSave: ExploreSaveData | null;
  activeProfileId?: string;
  dueReviewSkills?: MathSkillKey[];
}

export type ExplorePadRule = 'exact' | 'square' | 'multiple-of-3';

export interface ExploreWeightPadSpec {
  id: string;
  title: string;
  rule: ExplorePadRule;
  targetNumber?: NumberblockId;
  validNumbers: NumberblockId[];
  districtId: string;
  realmId?: ExploreRealmId;
  biomeName: string;
  worldX: number;
  worldZ: number;
  radius: number;
  accentHex: string;
  rewardXp: number;
  rewardStars: number;
  hintPrompt: string;
  unlockMessage: string;
}

export interface ExplorePuzzle {
  id: string;
  title: string;
  npcId?: ExploreNpcId | 'chest' | 'morph' | 'shrine' | 'realm-host' | 'realm-chest';
  realmId?: ExploreRealmId;
  shrineId?: string;
  speakerNumber: NumberblockId;
  speakerName: string;
  greeting: string;
  prompt: string;
  hint: string;
  celebration: string;
  xpReward: number;
  starReward: number;
  morphReward?: NumberblockId;
  visual: ExploreVisualModel;
  choices: number[];
  correctChoice: number;
  educationLevel: EducationLevel;
  skillTag: string;
  skillKey?: MathSkillKey;
  interactiveMode?: 'tap-fill' | 'fair-share-deal' | 'array-reshape' | 'choice';
  manipulativeTarget?: number;
}

export interface ExploreNpcSpec {
  id: ExploreNpcId;
  numberId: NumberblockId;
  name: string;
  role: string;
  biomeName: string;
  worldX: number;
  worldZ: number;
  facingRad: number;
  accentHex: string;
}

export interface ExploreMinimapMarker {
  id: string;
  kind:
    | 'player'
    | 'kart'
    | 'npc'
    | 'chest'
    | 'morph'
    | 'blob'
    | 'fountain'
    | 'pad'
    | 'shrine'
    | 'realm'
    | 'realm-host'
    | 'realm-chest';
  x: number;
  z: number;
  numberId?: NumberblockId;
  label?: string;
  completed?: boolean;
  highlight?: boolean;
  realmId?: ExploreRealmId;
  unlocked?: boolean;
}

export interface ExplorePromptAction {
  kind:
    | 'hop-in'
    | 'hop-out'
    | 'talk-npc'
    | 'open-chest'
    | 'morph-pad'
    | 'fountain'
    | 'ramp'
    | 'combine-buddy'
    | 'weight-pad'
    | 'solve-shrine'
    | 'locked-realm'
    | 'talk-realm-host'
    | 'open-realm-chest';
  targetId?: string;
  label: string;
  keyHint: string;
}

export interface ExploreQuestToast {
  id: string;
  title: string;
  subtitle: string;
  xp: number;
  stars: number;
  accentHex: string;
}

export interface ExploreHudState {
  active: boolean;
  onFoot: boolean;
  playerNumberId: NumberblockId;
  worldX: number;
  worldZ: number;
  headingRad: number;
  speedKmh: number;
  biomeName: string;
  educationLevel: EducationLevel;
  xp: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  explorerLevel: number;
  explorerRankTitle: string;
  stars: number;
  blobsCollected: number;
  blobsTotal: number;
  chestsOpened: number;
  chestsTotal: number;
  questsCompleted: number;
  questsTotal: number;
  befriendedNpcs: ExploreNpcId[];
  completedQuestIds: string[];
  openedChestIds: string[];
  activePrompt: ExplorePromptAction | null;
  activePuzzle: ExplorePuzzle | null;
  puzzleAttempts: number;
  puzzleSolved: boolean;
  puzzleFeedback: string | null;
  kartDistanceMeters: number;
  kartParkedX: number;
  kartParkedZ: number;
  morphPadOpen: boolean;
  markers: ExploreMinimapMarker[];
  recentToast: ExploreQuestToast | null;
  activeLayoutCols?: number;
  activeLayoutRows?: number;
  availableLayouts?: Array<{ cols: number; rows: number }>;
  canSplit?: boolean;
  activatedPadIds: string[];
  transformedDistrictIds: string[];
  padsActivated: number;
  padsTotal: number;
  padFeedback?: string | null;
  countAlongActive?: boolean;
  countAlongStep?: number;
  countAlongTotal?: number;
  roamingBuddyCount?: number;
  dramaActive?: boolean;
  nearestBuddyPos?: { x: number; z: number; numberId: NumberblockId } | null;
  unlockedRealmIds: ExploreRealmId[];
  completedShrineIds: string[];
  shrinesSolved: number;
  shrinesTotal: number;
  worldMapOpen: boolean;
  teleportPoints: ExploreTeleportPoint[];
  /** Focused choice button index for gamepad/keyboard visibility in Explore puzzles (B9) */
  explorePuzzleFocusIndex?: number;
  activeProfileId?: string;
  coopP2Active?: boolean;
  surfaceType?: SurfaceType;
  p2NumberId?: NumberblockId;
  p2WorldX?: number;
  p2WorldZ?: number;
}
