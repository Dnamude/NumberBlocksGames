import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { SoundEngine, SpatialAudioSource } from '../audio/SoundEngine';
import tuningData from '../../shared/data/tuning.json';
import {
  buildBalancedChoices,
  resolveMakeTarget,
  resolveMathOp,
} from '../data/mathOps';
import {
  ALL_NUMBERBLOCK_IDS,
  CAR_SPEED_PRESETS,
  EPISODE_COMMENTARY_LINES,
  NUMBERBLOCK_SPECS,
  NUMBER_WORDS,
  RACE_LENGTH_PRESETS,
  RACER_ABILITIES,
} from '../data/numberblocks';
import {
  EXPLORE_CHEST_SPOTS,
  EXPLORE_FOUNTAIN_POS,
  EXPLORE_MORPH_PAD_POS,
  EXPLORE_NPCS,
  EXPLORE_REALMS,
  EXPLORE_REALM_BY_ID,
  EXPLORE_REALM_BY_NPC,
  EXPLORE_REALM_CHESTS,
  EXPLORE_REALM_HOSTS,
  EXPLORE_REALM_SHRINES,
  EXPLORE_REALM_WEIGHT_PADS,
  EXPLORE_WEIGHT_PADS,
  doesNumberSatisfyPad,
  generateChestPuzzle,
  generateRealmChestPuzzle,
  generateRealmHostPuzzle,
  generateRealmShrinePuzzle,
  getBiomeNameForPos,
  getCompositeLayoutsForNumber,
  getExplorerRankTitle,
  pickAdaptiveNpcPuzzle,
  xpRequiredForLevel,
} from '../data/exploreCurriculum';
import { mathProgressStore } from '../data/mathProgressStore';
import { StickerStore } from '../data/stickers';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  AtmosphereTheme,
  ChildProfile,
  CountTargetSetting,
  EducationLevel,
  ExploreHudState,
  ExploreMinimapMarker,
  ExploreNpcId,
  ExplorePromptAction,
  ExplorePuzzle,
  ExploreQuestToast,
  ExploreRealmId,
  ExploreTeleportPoint,
  ExploreVisualModel,
  GameMode,
  GameScreen,
  HudState,
  InputState,
  KartSuspensionTelemetry,
  MathEventPayload,
  MathOperator,
  MathProgressSummary,
  MathSkillKey,
  NumberblockId,
  NumberblockLayoutOverride,
  ParentSettings,
  PitStopQuestion,
  PodiumResult,
  StickerId,
  SurfaceType,
  TrackFeature,
} from '../types/game';
import { getDesktopBridge, IS_DESKTOP_EDITION, isSoftwareGpuDetected } from '../platform/capabilities';
import { GamepadController, GamepadSnapshot } from '../input/GamepadController';
import { DesktopHud } from '../ui/DesktopHud';
import { UIManager } from '../ui/UIManager';
import { AssetLibrary } from './AssetLibrary';
import {
  ExploreBuddyActor,
  ExploreRampSample,
  ExploreWorld,
  resolveExploreAnimState,
} from './ExploreWorld';
import { NumberblockAnimState, NumberblockRig } from './NumberblockMesh';
import { ParticleSystem } from './ParticleSystem';
import { PauseController, PauseReason } from './PauseController';
import { createPoppedNumberblockActor, RallyKartRig } from './RallyKartMesh';
import { SceneManager } from './SceneManager';
import { TireTrailRenderer } from './TireTrailRenderer';
import { RallyTrack, TrackSample } from './TrackBuilder';
import { UltraWorldEnhancer } from './UltraWorldEnhancer';
import { KartPhysicsPose, VehiclePhysicsWorld } from './VehiclePhysicsWorld';
import { createContactShadowTexture } from '../utils/textures';

interface SoundEngineWave4Ext {
  playCountChime?: (step: number) => void;
}

const EXPLORE_TRANSFORM_NPCS: ReadonlySet<ExploreNpcId> = new Set([
  'npc-three',
  'npc-four',
  'npc-five',
  'npc-seven',
  'npc-ten',
  'npc-twelve',
]);

interface AiPersonalityTraits {
  personality: string;
  lineAccuracy: number;
  aggression: number;
  driftSkill: number;
}

const DEFAULT_AI_TRAITS: AiPersonalityTraits = {
  personality: 'steady',
  lineAccuracy: 0.8,
  aggression: 0.45,
  driftSkill: 0.6,
};

const AI_TRAITS_BY_ID: Record<number, AiPersonalityTraits> = (() => {
  const map: Record<number, AiPersonalityTraits> = {};
  for (const r of tuningData.racers) {
    map[r.id] = {
      personality: r.aiTraits.personality,
      lineAccuracy: r.aiTraits.lineAccuracy,
      aggression: r.aiTraits.aggression,
      driftSkill: r.aiTraits.driftSkill,
    };
  }
  return map;
})();

interface AiRacer {
  physicsId: string;
  id: NumberblockId;
  kart: RallyKartRig;
  s: number;
  laneX: number; // world lateral offset from road center
  targetLaneX: number;
  homeLane: number;
  yOffset: number;
  vy: number;
  speedFactor: number;
  currentSpeed: number;
  phase: number;
  laneTimer: number;
  boostTimer: number;
  bumpCooldown: number;
  isFriendlyHelper: boolean;
  countsInStandings: boolean;
  isDrifting?: boolean;
  driftAccum?: number;
}

interface PoppedActor {
  mesh: THREE.Group;
  velocity: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  groundY: number;
}

interface ActiveDramaSequence {
  elapsed: number;
  duration: number;
  event: MathEventPayload;
  targetId: NumberblockId;
  transformed: boolean;
  revealed: boolean;
  sideSign: 1 | -1;
  poppedCount: number;
  poppedColor: string;
  isSubtraction: boolean;
  grantBoost: boolean;
  boostDuration: number;
  transformAt: number;
  isExplore?: boolean;
  buddyNum?: NumberblockId;
  explorePrevNum?: NumberblockId;
}

interface DramaActorFlight {
  mesh: THREE.Group;
  kind: 'leap-in' | 'fly-off';
  elapsed: number;
  duration: number;
  startOffset: THREE.Vector3; // local (right, up, forward) relative to playerKart
  endOffset: THREE.Vector3;
  arcHeight: number;
  spinVel: THREE.Vector3;
  colorHex: string;
  trailAccum: number;
}

const GARAGE_ORIGIN = new THREE.Vector3(0, 240, -180);
const COUNTDOWN_STEP_SECONDS = 0.75;
const CLASSIC_TEN_IDS: NumberblockId[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const F1_GRID_SLOTS: ReadonlyArray<{ s: number; laneX: number }> = Array.from(
  { length: 10 },
  (_, idx) => ({
    s: 59 - idx * 5.0,
    laneX: idx % 2 === 0 ? -4.2 : 4.2,
  })
);

function clampNumberblockId(val: number): NumberblockId {
  return Math.max(1, Math.min(20, Math.round(val))) as NumberblockId;
}

export class GameSimulation {
  private readonly sceneManager: SceneManager;
  private readonly ui: UIManager;
  private readonly sound: SoundEngine;
  private readonly particles: ParticleSystem;
  private readonly tireTrails: TireTrailRenderer;
  private readonly gamepad = new GamepadController();
  private readonly desktopHud: DesktopHud | null = null;
  private ultraWorld: UltraWorldEnhancer | null = null;
  private photoControls: OrbitControls | null = null;
  private isPhotoMode = false;
  private photoFov = 50;
  private photoBokeh = 0.55;
  private driftCharge = 0;
  private driftTier: 0 | 1 | 2 | 3 = 0;
  private driftSparkTimer = 0;
  private activeGamepad = false;
  private boostVisualFactor = 0;
  private bokehVisualFactor = 0;
  private readonly stickerStore = new StickerStore();
  private activeBlobClusterId = -1;
  private activeBlobClusterCount = 0;
  private arrayMorphToggleIndex = 0;

  private settings: ParentSettings;
  private screen: GameScreen = 'title';
  private mode: GameMode = 'count-cruise';
  private selectedRacer: NumberblockId = 4;
  private readonly pauseController = new PauseController();
  private unbindPauseListener: (() => void) | null = null;
  private activeSurfaceType: SurfaceType = 'asphalt';
  private rampLaunchGraceTimer = 0;
  private airTrickAwarded = false;
  private pitStopMisses = 0;
  private pitStopIsWarmup = false;
  private exploreMarkerVersion = 0;
  private cachedExploreMarkerVersion = -1;
  private cachedExploreStaticMarkers: ExploreMinimapMarker[] = [];
  private exploreMarkersBuf: ExploreMinimapMarker[] = [];
  private cachedExploreTeleportVersion = -1;
  private cachedExploreTeleportPoints: ExploreTeleportPoint[] = [];
  private readonly exploreRigPool = new Map<NumberblockId, NumberblockRig>();
  private exploreLastMusicRealm: ExploreRealmId | null = null;
  private exploreLastMusicPuzzleFocus = false;

  // Spatial 3D Audio scratch buffers (zero per-frame allocations)
  private readonly spatialSourcesBuf: SpatialAudioSource[] = Array.from({ length: 8 }, () => ({
    id: '',
    kind: 'rival-kart' as const,
    position: { x: 0, y: 0, z: 0 },
    intensity: 0.7,
    pitchFactor: 1.0,
  }));
  private readonly spatialListenerPos = { x: 0, y: 0, z: 0 };
  private readonly spatialListenerFwd = { x: 0, y: 0, z: 1 };
  private readonly spatialScratchPos = new THREE.Vector3();
  private readonly spatialScratchFriendPos = new THREE.Vector3();

  // Drop-In 2P Co-Op Explore state (Gamepad P2 or Keyboard IJKL+U)
  private coopP2Active = false;
  private coopP2NumberId: NumberblockId = 2;
  private readonly coopP2Pos = new THREE.Vector3(-2.6, 0, 56);
  private coopP2Heading = Math.PI;
  private coopP2Speed = 0;
  private coopP2Vy = 0;
  private coopP2Grounded = true;
  private coopP2Bubbling = false;
  private coopP2BounceCooldown = 0;
  private coopP2WaveTimer = 0;
  private coopP2PrevJump = false;
  private coopP2KeyInput = {
    left: false,
    right: false,
    forward: false,
    backward: false,
    jump: false,
  };
  private readonly coopCameraMidPos = new THREE.Vector3();
  private morphChimeTimers: number[] = [];

  private track: RallyTrack;
  private trackDirty = false;
  private playerKart: RallyKartRig;
  private garageKart: RallyKartRig;
  private titleKarts: RallyKartRig[] = [];
  private aiRacers: AiRacer[] = [];

  private garageGroup: THREE.Group;
  private garageTurntableSpin: THREE.Group;
  private garageOrbitStars: THREE.Object3D[] = [];

  // Input states (kept separate so keyboard & touch never overwrite each other)
  private keyboardInput: InputState = {
    left: false,
    right: false,
    jump: false,
    boost: false,
    power: false,
    steerAnalog: 0,
  };
  private touchInput: InputState = {
    left: false,
    right: false,
    jump: false,
    boost: false,
    power: false,
    steerAnalog: 0,
    dragSteerX: null,
  };
  private prevJumpPressed = false;
  private prevBoostPressed = false;
  private prevPowerPressed = false;

  // Player race physics state
  private currentNumber: NumberblockId = 4;
  private startingNumber: NumberblockId = 4;
  private playerS = 14;
  private playerLane = 0; // world lateral units along sample.right
  private playerY = 0;
  private playerVy = 0;
  private playerSpeed = 0;
  private wasAirborne = false;
  private launchedFromRamp = false;

  private boostTimer = 0;
  private boostCharge = 0;
  private bumpAnimTimer = 0;
  private bumpSlowTimer = 0;
  private sneezeAnimTimer = 0;
  private slowMoTimer = 0;
  private dustEmitTimer = 0;
  private boostTrailTimer = 0;
  private waterSprayTimer = 0;
  private slipstreamEmitTimer = 0;

  // Per-race 20 Numberblock Car Ability, Active Power & Slipstream state
  private abilityCooldownTimer = 0;
  private abilityFlashTimer = 0;
  private shieldReady = false;
  private shieldRechargeTimer = 0;
  private abilityBlobCounter = 0;
  private abilityStatusText = '';
  private mudSlowTimer = 0;
  private prevRacePosition = 10;
  private activePowerCharge = 0.45;
  private slipstreamCharge = 0;
  private slipstreamBoostTimer = 0;
  private isSlipstreaming = false;
  private lastCrowdCheerTime = -10;
  private lastAiRelS = new Map<string, number>();
  private hitConeIndices = new Set<number>();
  private unbindAudioState: (() => void) | null = null;
  private flyingConeBaseGeom: THREE.BoxGeometry | null = null;
  private flyingConeBodyGeom: THREE.ConeGeometry | null = null;
  private flyingConeCollarGeom: THREE.CylinderGeometry | null = null;
  private flyingConeOrangeMat: THREE.MeshStandardMaterial | null = null;
  private flyingConeWhiteMat: THREE.MeshStandardMaterial | null = null;

  // Neon's Choreographed Bullet-Time Math Drama Director
  private activeDrama: ActiveDramaSequence | null = null;
  private dramaSideSign: 1 | -1 = 1;

  private poppedActors: PoppedActor[] = [];
  private dramaFlights: DramaActorFlight[] = [];

  // Race progression & stats
  private countProgress = 0;
  private highestCount = 1;
  private blobsCollected = 0;
  private equationsSolved = 0;
  private bonusStars = 0;
  private commentary = 'Ready, steady, pedal!';
  private commentaryIndex = 0;
  private commentaryTimer = 0;

  // Per-race StickerBook milestone flags & Rebuild Rally counters
  private usedRampThisRace = false;
  private combinedFriendThisRace = false;
  private passedDoubleDipperThisRace = false;
  private reachedTenThisRace = false;
  private reachedTwelveThisRace = false;
  private reachedTwentyThisRace = false;
  private racedWithFourThisRace = false;
  private rebuiltArchesCount = 0;
  private perfectRebuildArches = 0;
  private pendingRebuildTarget: NumberblockId | null = null;

  // Scripted race moments & story beats
  private storyBeatIndex = 0;
  private pitStopCountTriggered = 0;
  private pitStopSecondTriggered = false;
  private pitStopSolved = false;
  private currentPitStop: PitStopQuestion | null = null;
  private pitStopFocusIndex = 0;
  private pitStopResumeTimerId: number | null = null;

  // Countdown state (driven inside update loop so pause works cleanly)
  private countdownElapsed = 0;
  private countdownStage = -1;
  private countdownHideTimer = 0;

  // Garage block/wheel count tour state
  private garageTourTimers: number[] = [];
  private garageTourSession = 0;

  // Garage camera framing state (smoothly lerped per driver height)
  private garageCamRadius = 7.9;
  private garageCamHeight = 3.1;
  private garageCamLookAtY = 1.45;

  // Podium celebration state
  private podiumConfettiTimer = 0;
  private podiumOrbitAngle = 0.55;

  // Frame loop state
  private rafId: number | null = null;
  private lastFrameTime = 0;
  private elapsedTime = 0;
  private raceSessionId = 0;
  private hudSyncTimer = 0;
  private disposed = false;

  // Reusable raycaster & scratch vectors (zero per-frame allocations)
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly tempPos = new THREE.Vector3();
  private readonly tempTailPos = new THREE.Vector3();
  private readonly tempForward = new THREE.Vector3();
  private readonly tempLookTarget = new THREE.Vector3();
  private readonly tempPodiumPos = new THREE.Vector3();
  private readonly tempCamTangent = new THREE.Vector3();
  private readonly tempBumpVec = new THREE.Vector3();
  private readonly tempSprayPos = new THREE.Vector3();
  private readonly tempSlipPos = new THREE.Vector3();

  // Rapier3D physics world & reusable telemetry/pose structs
  private readonly physicsWorld = new VehiclePhysicsWorld();
  private physicsRaceReady = false;
  private playerLateralSlip = 0;

  // Open-World Numberland Explore Mode state
  private exploreWorld: ExploreWorld | null = null;
  private explorePlayerRig: NumberblockRig | null = null;
  private exploreShadowMesh: THREE.Mesh | null = null;
  private exploreShadowMat: THREE.MeshBasicMaterial | null = null;
  private exploreOnFoot = true;
  private readonly explorePlayerPos = new THREE.Vector3(3.2, 0, 56);
  private explorePlayerHeading = Math.PI;
  private explorePlayerSpeed = 0;
  private explorePlayerVy = 0;
  private explorePlayerGrounded = true;
  private readonly exploreKartPos = new THREE.Vector3(0, 0, 56);
  private exploreKartHeading = Math.PI;
  private exploreKartSpeed = 0;
  private exploreKartVy = 0;
  private exploreKartGrounded = true;
  private exploreKartPitch = 0;
  private exploreKartBoostTimer = 0;
  private exploreKartDriftTimer = 0;
  private exploreKartDriftSparkTimer = 0;
  private exploreSteerVisual = 0;
  private exploreWasOnRamp = false;
  private exploreLastRampDirX = 0;
  private exploreLastRampDirZ = 1;
  private exploreLastRampProgress = 0;
  private exploreHopAnim: {
    elapsed: number;
    duration: number;
    entering: boolean;
    startPos: THREE.Vector3;
    endPos: THREE.Vector3;
  } | null = null;
  private exploreXp = 0;
  private exploreLevel = 1;
  private exploreStars = 0;
  private exploreBlobsCollected = 0;
  private readonly exploreBefriendedNpcs = new Set<ExploreNpcId>();
  private readonly exploreCompletedQuestIds = new Set<string>();
  private readonly exploreOpenedChestIds = new Set<string>();
  private readonly exploreNpcVariantCounts = new Map<ExploreNpcId, number>();
  private readonly exploreAskedQuestionIds = new Map<string, Set<string>>();
  private readonly exploreUnlockedRealms = new Set<ExploreRealmId>();
  private readonly exploreCompletedShrines = new Set<string>();
  private readonly exploreCompletedRealmHosts = new Set<string>();
  private readonly exploreOpenedRealmChests = new Set<string>();
  private exploreActivePuzzle: ExplorePuzzle | null = null;
  private exploreModalClosedAtMs = 0;
  private exploreActivePuzzleTarget: {
    kind: 'npc' | 'chest' | 'morph' | 'shrine' | 'realm-host' | 'realm-chest';
    npcId?: ExploreNpcId;
    chestId?: string;
    chestIndex?: number;
    shrineId?: string;
    hostId?: string;
    realmId?: ExploreRealmId;
    worldPos: THREE.Vector3;
  } | null = null;
  private explorePuzzleAttempts = 0;
  private explorePuzzleFocusIndex = 0;
  private explorePuzzleSolved = false;
  private explorePuzzleFeedback: string | null = null;
  private explorePuzzleCloseTimer: number | null = null;
  private exploreMorphPadOpen = false;
  private exploreMorphMinimized = false;
  private exploreWorldMapOpen = false;
  private exploreActivePrompt: ExplorePromptAction | null = null;
  private exploreRecentToast: ExploreQuestToast | null = null;
  private exploreToastTimer = 0;
  private explorePrevInteractPressed = false;
  private explorePrevSummonPressed = false;
  private explorePrevMorphStep = 0;
  private exploreDustTimer = 0;
  private userPickedRacerInGarage = false;
  private exploreWorldIsTitlePreview = false;
  private readonly exploreActivatedPads = new Set<string>();
  private readonly exploreActivatedRealmPads = new Set<string>();
  private readonly exploreAllActivatedPadsCache = new Set<string>();
  private readonly exploreTransformedDistricts = new Set<string>();
  private readonly exploreCollectedBlobIds = new Set<string>();
  private explorePadFeedback: string | null = null;
  private explorePadFeedbackTimer = 0;
  private exploreLastWrongPadId: string | null = null;
  private exploreLayoutCols: number | undefined = undefined;
  private exploreLayoutRows: number | undefined = undefined;
  private exploreCountAlongActive = false;
  private exploreCountAlongStep = 0;
  private exploreCountAlongTotal = 0;
  private exploreCountAlongTimerId: number | null = null;
  private exploreCountAlongSession = 0;
  private exploreBouncePadCooldown = 0;
  private exploreBounceNoteCounter = 0;
  private exploreFootprintAccumDist = 0;
  private readonly explorePrevFootPos = new THREE.Vector3(3.2, 0, 56);
  private exploreBuddyImmunityMap = new WeakMap<object, number>();
  private readonly exploreCollisionNormal = new THREE.Vector2();
  private readonly exploreTempVecA = new THREE.Vector3();
  private readonly exploreTempVecB = new THREE.Vector3();
  private readonly exploreTempVecC = new THREE.Vector3();
  private readonly neutralTelemetry: KartSuspensionTelemetry = {
    chassisPitch: 0,
    chassisRoll: 0,
    wheelCompressions: [0, 0, 0, 0],
    lateralSlip: 0,
    groundClearance: 0,
    isPhysicsDriven: false,
  };
  private readonly tempPlayerPose: KartPhysicsPose = {
    position: new THREE.Vector3(),
    quaternion: new THREE.Quaternion(),
    velocity: new THREE.Vector3(),
    s: 0,
    laneX: 0,
    forwardSpeed: 0,
    groundClearance: 0,
    isGrounded: true,
    justLanded: false,
    telemetry: {
      chassisPitch: 0,
      chassisRoll: 0,
      wheelCompressions: [0, 0, 0, 0],
      lateralSlip: 0,
      groundClearance: 0,
      isPhysicsDriven: false,
    },
  };
  private readonly tempAiPose: KartPhysicsPose = {
    position: new THREE.Vector3(),
    quaternion: new THREE.Quaternion(),
    velocity: new THREE.Vector3(),
    s: 0,
    laneX: 0,
    forwardSpeed: 0,
    groundClearance: 0,
    isGrounded: true,
    justLanded: false,
    telemetry: {
      chassisPitch: 0,
      chassisRoll: 0,
      wheelCompressions: [0, 0, 0, 0],
      lateralSlip: 0,
      groundClearance: 0,
      isPhysicsDriven: false,
    },
  };

  constructor(
    canvas: HTMLCanvasElement,
    ui: UIManager,
    sound: SoundEngine,
    initialSettings: ParentSettings
  ) {
    this.ui = ui;
    this.sound = sound;
    this.settings = { ...initialSettings };

    this.sceneManager = new SceneManager(
      canvas,
      this.settings.atmosphereTheme,
      this.settings.desktopQuality
    );
    this.particles = new ParticleSystem();
    this.sceneManager.scene.add(this.particles.group);
    this.tireTrails = new TireTrailRenderer();
    this.sceneManager.scene.add(this.tireTrails.group);

    const initialLength = RACE_LENGTH_PRESETS[this.settings.raceLength].trackLength;
    this.track = new RallyTrack(this.mode, this.settings.maxCountTarget, initialLength, {
      countArchBehavior: this.settings.countArchBehavior,
      raceMathOps: this.settings.raceMathOps,
      splitObstacles: this.settings.splitObstacles,
      courseLayout: this.settings.courseLayout,
    });
    this.sceneManager.scene.add(this.track.group);

    if (IS_DESKTOP_EDITION) {
      this.ultraWorld = new UltraWorldEnhancer(this.track, this.settings.atmosphereTheme);
      this.ultraWorld.setQuality(this.sceneManager.getDesktopQuality());
      this.sceneManager.scene.add(this.ultraWorld.group);
    }
    this.syncBiomeAndWeather();

    this.playerKart = new RallyKartRig(this.selectedRacer);
    if (IS_DESKTOP_EDITION) {
      this.playerKart.enableHeroSpotLight();
    }
    this.playerKart.group.visible = false;
    this.sceneManager.scene.add(this.playerKart.group);

    this.garageGroup = new THREE.Group();
    this.garageTurntableSpin = new THREE.Group();
    this.buildGarageTurntable();
    this.garageGroup.position.copy(GARAGE_ORIGIN);
    this.garageGroup.visible = false;
    this.sceneManager.scene.add(this.garageGroup);

    this.garageKart = new RallyKartRig(this.selectedRacer);
    this.garageKart.group.position.set(0, 0.24, 0);
    this.garageTurntableSpin.add(this.garageKart.group);

    const uiRoot = document.getElementById('ui-root');
    if (IS_DESKTOP_EDITION && uiRoot) {
      this.desktopHud = new DesktopHud(uiRoot, {
        onTogglePhotoMode: () => this.togglePhotoMode(),
        onSavePhoto: () => void this.savePhotoPoster(),
        onToggleFullscreen: () => void this.toggleDesktopFullscreen(),
        onChangeAtmosphere: (theme) => {
          this.updateSettings({ ...this.settings, atmosphereTheme: theme });
        },
        onPhotoFovChange: (fov) => {
          this.photoFov = THREE.MathUtils.clamp(fov, 25, 85);
          if (this.isPhotoMode) {
            this.sceneManager.camera.fov = this.photoFov;
            this.sceneManager.camera.updateProjectionMatrix();
          }
        },
        onPhotoBokehChange: (aperture) => {
          this.photoBokeh = THREE.MathUtils.clamp(aperture, 0, 1);
        },
        onTogglePause: () => this.togglePause(),
      });
      this.desktopHud.setCalmCamera(Boolean(this.settings.calmCamera));
      this.syncDesktopMinimapTrack();
    }

    this.sceneManager.setCalmCamera(Boolean(this.settings.calmCamera));

    this.unbindPauseListener = this.pauseController.subscribe((paused, reasons) => {
      if (this.disposed) return;
      if (paused) {
        this.sound.updateKartMotion(0, false, false);
        this.sound.silenceSpatialSources();
      }
      const inActiveRace =
        this.mode !== 'explore' &&
        (this.screen === 'playing' || this.screen === 'countdown');
      if (inActiveRace) {
        const showRacePauseCard =
          reasons.has('user') && !reasons.has('photo') && !this.isPhotoMode;
        this.ui.setRacePaused(
          showRacePauseCard,
          () => this.setPauseReason('user', false),
          () => {
            this.setPauseReason('user', false);
            this.startRace();
          },
          () => {
            this.ui.openSettingsDrawer();
          },
          () => {
            this.setPauseReason('user', false);
            this.openGarage();
          }
        );
      } else if (!reasons.has('user')) {
        this.ui.setRacePaused(false);
      }
    });

    this.setupTitleLineup();
    this.applyNightLightsToAllKarts();
    this.ui.updateStickerBook(this.stickerStore.getUnlocked());
    this.ui.setConnectStadiaHidHandler(() => this.gamepad.connectWebHidStadia());
    this.ui.updateGamepadStatus(this.gamepad.getStatus());
    this.unbindAudioState = this.sound.onAudioStateChange((blocked) => {
      this.ui.setAudioBlocked(blocked);
    });

    // Non-blocking WASM init so Rapier3D physics is ready before race start
    void VehiclePhysicsWorld.ensureInitialized();
  }

  // =========================================================================
  // Public Control API
  // =========================================================================

  public start(): void {
    if (this.disposed) return;
    this.lastFrameTime = performance.now();
    this.enterTitleState(false);

    const loop = (now: number): void => {
      if (this.disposed) return;
      const rawDt = (now - this.lastFrameTime) / 1000;
      this.lastFrameTime = now;
      const dt = Math.min(Math.max(rawDt, 0.0001), 0.05);

      this.sceneManager.recordFrameTime(rawDt * 1000);
      this.update(dt, rawDt);
      this.sceneManager.render();
      this.rafId = window.requestAnimationFrame(loop);
    };

    this.rafId = window.requestAnimationFrame(loop);
  }

  public getScreen(): GameScreen {
    return this.screen;
  }

  public getMode(): GameMode {
    return this.mode;
  }

  public getSelectedRacer(): NumberblockId {
    return this.selectedRacer;
  }

  public getSceneManager(): SceneManager {
    return this.sceneManager;
  }

  public isPaused(): boolean {
    return this.pauseController.isPaused();
  }

  public hasPauseReason(reason: PauseReason): boolean {
    return this.pauseController.hasReason(reason);
  }

  public setPauseReason(reason: PauseReason, active: boolean): void {
    if (this.disposed) return;
    if (reason === 'user' && active && this.screen !== 'playing' && this.screen !== 'countdown') {
      return;
    }
    this.pauseController.setReason(reason, active);
  }

  public isExploreMode(): boolean {
    return this.mode === 'explore';
  }

  public isExplorePuzzleOpen(): boolean {
    return Boolean(this.exploreActivePuzzle);
  }

  public isExploreMorphPadOpen(): boolean {
    return this.exploreMorphPadOpen && !this.exploreMorphMinimized;
  }

  public isExploreWorldMapOpen(): boolean {
    return this.exploreWorldMapOpen;
  }

  public hasActiveExploreModal(): boolean {
    return (
      Boolean(this.exploreActivePuzzle) ||
      (this.exploreMorphPadOpen && !this.exploreMorphMinimized) ||
      this.exploreWorldMapOpen
    );
  }

  public flushPersistentState(): void {
    if (this.disposed) return;
    if (this.mode === 'explore' && this.screen === 'playing' && this.exploreWorld) {
      this.persistExploreState();
    }
  }

  public resetMasteryProgress(): void {
    if (this.disposed) return;
    mathProgressStore.resetMasteryProgress();
    this.ui.refreshProgressPanel();
    this.sound.playUiClick();
  }

  public handleChildProfileChange(profile: ChildProfile): void {
    if (this.disposed) return;
    if (this.settings.ageBand !== profile.ageBand) {
      this.settings = { ...this.settings, ageBand: profile.ageBand };
      this.ui.updateSettings(this.settings);
    }
    if (this.mode === 'explore') {
      if (this.screen === 'playing') {
        this.teardownExploreWorld();
        this.startExploreSession();
      } else if (this.screen === 'title') {
        this.teardownExploreWorld();
        this.setupTitleExploreDiorama();
      }
    } else if (this.screen === 'title' || this.screen === 'garage') {
      this.selectRacer(profile.avatarNumber);
    }
    this.ui.refreshProgressPanel();
  }

  public setCoopP2KeyboardInput(
    patch: Partial<{ left: boolean; right: boolean; forward: boolean; backward: boolean; jump: boolean }>
  ): void {
    this.coopP2KeyInput = { ...this.coopP2KeyInput, ...patch };
  }

  public getPlayerNormalizedLane(): number {
    return THREE.MathUtils.clamp(
      this.playerLane / Math.max(1, this.track.roadHalfWidth - 2.0),
      -1,
      1
    );
  }

  public setMode(mode: GameMode): void {
    if (this.disposed) return;
    this.mode = mode;
    this.ui.setSelectedMode(mode);
    this.sound.playUiClick();

    if (mode === 'rebuild-rally' && this.selectedRacer === 1) {
      this.selectedRacer = 8;
      this.ui.setSelectedRacer(8);
    }

    if (this.screen === 'title') {
      if (mode === 'explore') {
        if (!this.exploreWorld) {
          this.setupTitleExploreDiorama();
        }
      } else if (this.exploreWorld || this.explorePlayerRig || this.exploreShadowMesh) {
        this.teardownExploreWorld();
        this.playerKart.group.visible = false;
        this.setPlayerKartOccupied(true);
        this.track.group.visible = true;
        if (this.ultraWorld) this.ultraWorld.group.visible = true;
        this.rebuildTrack(this.mode, this.settings.maxCountTarget);
        this.setupTitleLineup();
        this.sceneManager.resetCameraFollow();
      } else {
        this.rebuildTrack(this.mode, this.settings.maxCountTarget);
        this.positionTitleKartsOnTrack();
      }
    }
  }

  public openGarage(): void {
    if (this.disposed) return;
    this.raceSessionId++;
    this.cancelGarageTour();
    this.clearPitStopTimer();
    this.cancelDramaSequence();
    this.exitPhotoModeIfActive();
    this.teardownExploreWorld();
    this.pendingRebuildTarget = null;
    this.pauseController.removeReason('user');
    this.pauseController.removeReason('pitstop');
    this.pauseController.removeReason('photo');
    this.ui.setRacePaused(false);

    if (this.mode === 'rebuild-rally' && this.selectedRacer === 1) {
      this.selectedRacer = 8;
    }

    this.screen = 'garage';
    this.ui.setScreen('garage');
    this.ui.setSelectedRacer(this.selectedRacer);
    this.ui.hideCountdown();
    this.desktopHud?.setVisible(false);
    this.sceneManager.setCinemaParams(0, 12, 0);
    this.sound.playUiClick();
    this.sound.startMusic('menu');

    this.particles.clear();
    this.tireTrails.clear();
    this.clearPoppedActors();
    this.clearPhysicsDebris();
    this.clearDramaFlights();
    this.physicsRaceReady = false;
    this.physicsWorld.dispose();
    this.ui.hideForkBanner();
    this.sceneManager.setFogEnabled(false);
    this.track.group.visible = false;
    if (this.ultraWorld) this.ultraWorld.group.visible = false;
    this.playerKart.group.visible = false;
    this.resetAbilityState(false);
    this.setAiRacersVisible(false);
    this.setTitleKartsVisible(false);
    this.garageGroup.visible = true;

    this.garageKart.setDriver(this.selectedRacer);
    const driverHeight = this.garageKart.driverRig.totalHeight;
    const portraitFactor = this.sceneManager.getPortraitFactor();
    this.garageCamRadius = 6.6 + driverHeight * 1.15;
    this.garageCamHeight = 2.6 + driverHeight * 0.42 + portraitFactor * 0.5;
    this.garageCamLookAtY = 1.05 + driverHeight * 0.36 - portraitFactor * 0.15;
    this.sound.updateKartMotion(0, false, false);
    this.sound.setFinalStretch(false);
    this.sound.setBoostIntensity(false);
    this.sound.speakCharacter(
      this.selectedRacer,
      NUMBERBLOCK_SPECS[this.selectedRacer].catchphrase,
      `char_${this.selectedRacer}_catchphrase`,
      'high'
    );
  }

  public selectRacer(id: NumberblockId): void {
    if (this.disposed) return;
    if (this.mode === 'rebuild-rally' && id === 1) {
      if (this.selectedRacer === 1) {
        this.selectedRacer = 8;
        this.ui.setSelectedRacer(8);
      }
      this.sound.playUiClick();
      this.sound.speakCharacter(
        'announcer',
        'Pick two to twenty for Rebuild Rally!',
        undefined,
        'high'
      );
      return;
    }

    this.cancelGarageTour();
    this.selectedRacer = id;
    this.userPickedRacerInGarage = true;
    this.ui.setSelectedRacer(id);

    const spec = NUMBERBLOCK_SPECS[id];
    this.sound.playCountNote(id);
    this.sound.speakCharacter(
      id,
      spec.catchphrase,
      `char_${id}_catchphrase`,
      'high'
    );

    if (this.screen === 'garage') {
      this.garageKart.setDriver(id);
      this.tempPos.copy(GARAGE_ORIGIN);
      this.tempPos.y += 1.4;
      this.particles.emitMathMagic(this.tempPos, spec.primaryColor, 20);
    } else if (this.screen === 'title' && this.mode === 'explore' && this.exploreWorld) {
      this.setupTitleExploreDiorama();
    }
  }

  public startGarageBlockCount(id: NumberblockId): void {
    if (this.disposed || this.screen !== 'garage') return;

    this.cancelGarageTour();
    if (this.selectedRacer !== id) {
      this.selectedRacer = id;
      this.ui.setSelectedRacer(id);
      this.garageKart.setDriver(id);
    }

    const session = ++this.garageTourSession;
    const spec = NUMBERBLOCK_SPECS[id];
    let cumulativeDelay = 0;

    for (let i = 0; i < id; i++) {
      const delay = cumulativeDelay;
      cumulativeDelay += i + 1 <= 10 ? 550 : 820;
      const timerId = window.setTimeout(() => {
        if (this.disposed || this.screen !== 'garage' || session !== this.garageTourSession) {
          return;
        }
        this.garageKart.driverRig.highlightBlock(i);
        this.sound.speakNumber(i + 1, (i + 1) as NumberblockId);
        this.ui.updateGarageCountHighlight(i + 1, id);

        const blockMesh = this.garageKart.driverRig.blockMeshes[i];
        if (blockMesh) {
          blockMesh.getWorldPosition(this.tempPos);
        } else {
          this.tempPos.copy(GARAGE_ORIGIN).add(new THREE.Vector3(0, 1.5, 0));
        }
        this.particles.emitMathMagic(this.tempPos, spec.primaryColor, 14);
      }, delay);

      this.garageTourTimers.push(timerId);
    }

    const endTimer = window.setTimeout(() => {
      if (this.disposed || this.screen !== 'garage' || session !== this.garageTourSession) {
        return;
      }
      this.garageKart.driverRig.highlightBlock(null);
      this.ui.updateGarageCountHighlight(null, id);
      this.sound.playCombineMagic();
      this.sound.speakCharacter(id, `${NUMBER_WORDS[id]}! ${id} blocks!`, undefined, 'high');
      this.tempPos.copy(GARAGE_ORIGIN).add(new THREE.Vector3(0, 2.0, 0));
      this.particles.emitConfetti(this.tempPos, 28);
    }, cumulativeDelay + 420);

    this.garageTourTimers.push(endTimer);
  }

  public startGarageWheelCount(id: NumberblockId): void {
    if (this.disposed || this.screen !== 'garage') return;

    this.cancelGarageTour();
    if (this.selectedRacer !== id) {
      this.selectedRacer = id;
      this.ui.setSelectedRacer(id);
      this.garageKart.setDriver(id);
    }

    const session = ++this.garageTourSession;
    const wheelCount = Math.max(1, this.garageKart.wheels.length);
    let cumulativeDelay = 0;

    for (let i = 0; i < wheelCount; i++) {
      const delay = cumulativeDelay;
      cumulativeDelay += i + 1 <= 10 ? 550 : 820;
      const timerId = window.setTimeout(() => {
        if (this.disposed || this.screen !== 'garage' || session !== this.garageTourSession) {
          return;
        }
        this.garageKart.highlightWheel(i);
        this.sound.speakNumber(i + 1, id);
        this.ui.updateGarageCountHighlight(i + 1, id);

        const wheelObj = this.garageKart.wheels[i];
        if (wheelObj) {
          wheelObj.getWorldPosition(this.tempPos);
        } else {
          this.tempPos.copy(GARAGE_ORIGIN).add(new THREE.Vector3(0, 0.7, 0));
        }
        this.particles.emitMathMagic(this.tempPos, '#FFD54F', 14);
      }, delay);

      this.garageTourTimers.push(timerId);
    }

    const endTimer = window.setTimeout(() => {
      if (this.disposed || this.screen !== 'garage' || session !== this.garageTourSession) {
        return;
      }
      this.garageKart.highlightWheel(null);
      this.ui.updateGarageCountHighlight(null, id);
      this.sound.playCombineMagic();
      const wheelWord = id === 1 ? '1 wheel' : `${id} wheels`;
      this.sound.speakCharacter(id, `${NUMBER_WORDS[id]}! ${wheelWord}!`, undefined, 'high');
      this.tempPos.copy(GARAGE_ORIGIN).add(new THREE.Vector3(0, 1.8, 0));
      this.particles.emitConfetti(this.tempPos, 28);
    }, cumulativeDelay + 420);

    this.garageTourTimers.push(endTimer);
  }

  public handleCanvasTap(clientX: number, clientY: number): void {
    if (this.disposed || this.pauseController.isPaused()) return;
    if (this.screen !== 'garage' && this.screen !== 'playing') return;

    const rect = this.sceneManager.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.sceneManager.camera);

    if (this.screen === 'garage') {
      const blockHits = this.raycaster.intersectObjects(
        this.garageKart.driverRig.blockMeshes,
        false
      );
      if (blockHits.length > 0) {
        const idx = this.garageKart.driverRig.blockMeshes.indexOf(
          blockHits[0].object as THREE.Mesh
        );
        if (idx >= 0) {
          this.cancelGarageTour();
          const session = this.garageTourSession;
          const spec = NUMBERBLOCK_SPECS[this.selectedRacer];
          this.garageKart.driverRig.highlightBlock(idx);
          this.particles.emitTapPop(blockHits[0].point, spec.primaryColor);
          this.sound.speakNumber(idx + 1, this.selectedRacer);
          this.ui.updateGarageCountHighlight(idx + 1, this.selectedRacer);

          const clearId = window.setTimeout(() => {
            if (
              this.disposed ||
              this.screen !== 'garage' ||
              session !== this.garageTourSession
            ) {
              return;
            }
            this.garageKart.driverRig.highlightBlock(null);
            this.ui.updateGarageCountHighlight(null, this.selectedRacer);
          }, 900);
          this.garageTourTimers.push(clearId);
          return;
        }
      }

      const chassisHits = this.raycaster.intersectObject(this.garageKart.chassisGroup, true);
      if (chassisHits.length > 0) {
        const spec = NUMBERBLOCK_SPECS[this.selectedRacer];
        this.garageKart.triggerHappyHop();
        this.sound.playJump();
        this.particles.emitTapPop(chassisHits[0].point, spec.primaryColor);
        this.startGarageWheelCount(this.selectedRacer);
        return;
      }
      return;
    }

    if (this.mode === 'explore') {
      const morphBlocking = this.exploreMorphPadOpen && !this.exploreMorphMinimized;
      if (this.exploreActivePuzzle || morphBlocking || !this.exploreWorld) {
        return;
      }
      const activePos = this.exploreOnFoot ? this.explorePlayerPos : this.exploreKartPos;
      const blobMeshes: THREE.Object3D[] = [];
      for (const blob of this.exploreWorld.blobs) {
        if (!blob.collected && blob.mesh.visible) {
          blobMeshes.push(blob.mesh);
        }
      }
      if (blobMeshes.length > 0) {
        const hits = this.raycaster.intersectObjects(blobMeshes, true);
        if (hits.length > 0) {
          const hitObj = hits[0].object;
          const matched = this.exploreWorld.blobs.find((b) => {
            if (b.collected) return false;
            let cur: THREE.Object3D | null = hitObj;
            while (cur) {
              if (cur === b.mesh) return true;
              cur = cur.parent;
            }
            return false;
          });
          if (matched && Math.hypot(matched.x - activePos.x, matched.z - activePos.z) < 16) {
            this.handleExploreBlobCollected(matched.index);
            return;
          }
        }
      }
      if (
        this.exploreActivePrompt &&
        this.exploreActivePrompt.kind !== 'hop-out' &&
        this.exploreActivePrompt.kind !== 'weight-pad'
      ) {
        this.triggerExploreInteract();
        return;
      }
      this.tryExploreJump();
      return;
    }

    // Playing: tap uncollected Numberblobs directly on the road, or quick-tap to hop!
    const activeBlobMeshes: THREE.Object3D[] = [];
    for (const blob of this.track.blobPickups) {
      if (!blob.collected && blob.mesh.visible) {
        activeBlobMeshes.push(blob.mesh);
      }
    }

    if (activeBlobMeshes.length > 0) {
      const blobHits = this.raycaster.intersectObjects(activeBlobMeshes, true);
      if (blobHits.length > 0) {
        const hitObj = blobHits[0].object;
        const matched = this.track.blobPickups.find((b) => {
          if (b.collected) return false;
          let cur: THREE.Object3D | null = hitObj;
          while (cur) {
            if (cur === b.mesh) return true;
            cur = cur.parent;
          }
          return false;
        });
        if (matched) {
          this.handleBlobCollected(matched);
          this.particles.emitTapPop(blobHits[0].point, matched.color);
          return;
        }
      }
    }

    this.tryJump();
  }

  public backToTitle(): void {
    if (this.disposed) return;
    this.sound.playUiClick();
    this.enterTitleState(true);
  }

  public startRace(): void {
    if (this.disposed) return;
    this.raceSessionId++;
    this.cancelGarageTour();
    this.clearPitStopTimer();
    this.exitPhotoModeIfActive();
    if (this.mode !== 'explore') {
      this.teardownExploreWorld();
    }
    this.pauseController.removeReason('user');
    this.pauseController.removeReason('pitstop');
    this.pauseController.removeReason('photo');
    this.ui.setRacePaused(false);
    this.rampLaunchGraceTimer = 0;
    this.airTrickAwarded = false;
    this.pitStopMisses = 0;
    this.pitStopIsWarmup = false;
    void AssetLibrary.loadModeAssets(this.mode);

    this.sound.playUiClick();
    this.particles.clear();
    this.tireTrails.clear();
    this.clearPoppedActors();
    this.clearPhysicsDebris();
    this.clearDramaFlights();
    this.cancelDramaSequence();
    this.ui.hideForkBanner();
    this.desktopHud?.setVisible(false);
    this.activeBlobClusterId = -1;
    this.activeBlobClusterCount = 0;
    this.arrayMorphToggleIndex = 0;
    this.driftCharge = 0;
    this.driftTier = 0;
    this.driftSparkTimer = 0;
    this.boostVisualFactor = 0;
    this.bokehVisualFactor = 0;
    this.sceneManager.setCinemaParams(0, 12, 0);
    this.sceneManager.setFogEnabled(true);

    if (this.mode === 'explore') {
      this.startExploreSession();
      return;
    }

    // Rebuild fresh track for the selected mode, count goal & race length
    if (this.mode === 'rebuild-rally' && this.selectedRacer === 1) {
      this.selectedRacer = 8;
      this.ui.setSelectedRacer(8);
    }
    if (this.trackDirty) {
      this.rebuildTrack(this.mode, this.settings.maxCountTarget);
    }
    this.trackDirty = true;
    this.track.setStartLightStage('off');
    this.track.group.visible = true;
    if (this.ultraWorld) this.ultraWorld.group.visible = true;
    this.garageGroup.visible = false;
    this.disposeTitleKarts();
    this.setPlayerKartOccupied(true);

    // Reset player race state
    this.startingNumber = this.selectedRacer;
    this.currentNumber = this.selectedRacer;
    this.playerS = 14.0;
    this.playerLane =
      this.mode === 'rally-math' || this.mode === 'times-share' ? 4.2 : 0;
    this.playerY = 0;
    this.playerVy = 0;
    this.playerSpeed = 0;
    this.wasAirborne = false;
    this.launchedFromRamp = false;

    this.boostTimer = 0;
    this.boostCharge = 0;
    this.bumpAnimTimer = 0;
    this.bumpSlowTimer = 0;
    this.sneezeAnimTimer = 0;
    this.slowMoTimer = 0;
    this.dustEmitTimer = 0;
    this.boostTrailTimer = 0;
    this.waterSprayTimer = 0;
    this.slipstreamEmitTimer = 0;
    this.lastCrowdCheerTime = -10;
    this.lastAiRelS.clear();
    this.hitConeIndices.clear();

    this.countProgress = 0;
    this.highestCount = this.mode === 'count-cruise' ? 1 : this.selectedRacer;
    this.blobsCollected = 0;
    this.equationsSolved = 0;
    this.bonusStars = 0;
    this.commentaryIndex = 0;
    this.commentaryTimer = 0;
    this.commentary =
      this.mode === 'times-share'
        ? 'Times & Share Rally! Hit × and ÷ ray arches!'
        : this.mode === 'rebuild-rally'
          ? `Rebuild Rally! Dodge rocks & stay at ${this.startingNumber}!`
          : 'Welcome to the Numberblock Rally!';

    this.usedRampThisRace = false;
    this.combinedFriendThisRace = false;
    this.passedDoubleDipperThisRace = false;
    this.reachedTenThisRace = this.selectedRacer >= 10;
    this.reachedTwelveThisRace = this.selectedRacer === 12;
    this.reachedTwentyThisRace = this.selectedRacer === 20;
    this.racedWithFourThisRace = this.selectedRacer === 4;
    this.rebuiltArchesCount = 0;
    this.perfectRebuildArches = 0;
    this.pendingRebuildTarget = null;

    this.storyBeatIndex = 0;
    this.pitStopCountTriggered = 0;
    this.pitStopSecondTriggered = false;
    this.pitStopSolved = false;
    this.currentPitStop = null;
    this.prevJumpPressed = false;
    this.prevBoostPressed = false;
    this.prevPowerPressed = false;
    this.touchInput.dragSteerX = null;

    this.playerKart.setDriver(this.currentNumber);
    this.playerKart.group.visible = true;
    this.placeKartOnTrack(this.playerKart, this.playerS, this.playerLane, 0, 0);

    this.spawnAiRacers();
    this.resetAbilityState(true);
    this.initPhysicsForActiveRace();

    this.countdownElapsed = 0;
    this.countdownStage = -1;
    this.countdownHideTimer = 0;

    this.screen = 'countdown';
    this.ui.setScreen('countdown');
    this.ui.hideCountdown();
    this.desktopHud?.setVisible(true);
    this.sound.updateKartMotion(0, false, false);
    this.sound.setFinalStretch(false);
    this.sound.setBoostIntensity(false);
    this.sound.startMusic('race');

    this.syncHudImmediate();
    this.snapFollowCameraToPlayer();
  }

  public togglePause(forcePaused?: boolean): void {
    if (this.disposed) return;
    if (this.isPhotoMode) {
      this.togglePhotoMode(false);
      return;
    }
    if (this.screen !== 'playing' && this.screen !== 'countdown') return;
    const nextPaused =
      forcePaused !== undefined ? forcePaused : !this.pauseController.hasReason('user');
    if (this.mode === 'explore' && typeof document !== 'undefined') {
      if (nextPaused) {
        const explorePauseOpen = document.querySelector<HTMLElement>(
          '.nb-explore-modal-backdrop[aria-label="Explore Paused"].is-open'
        );
        if (!explorePauseOpen) {
          const pauseBtn = document.querySelector<HTMLButtonElement>(
            '.nb-explore-util-btn[aria-label="Pause"]'
          );
          if (pauseBtn) {
            pauseBtn.click();
          }
        }
      } else {
        const resumeBtn = document.querySelector<HTMLButtonElement>(
          '.nb-explore-modal-backdrop[aria-label="Explore Paused"].is-open button[aria-label="Resume Adventure"]'
        );
        if (resumeBtn) {
          resumeBtn.click();
        }
      }
    }
    this.pauseController.setReason('user', nextPaused);
  }

  public togglePhotoMode(forceActive?: boolean): void {
    if (this.disposed || !IS_DESKTOP_EDITION || !this.desktopHud) return;
    if (this.screen !== 'playing' && this.screen !== 'countdown' && !this.isPhotoMode) return;
    const next = forceActive !== undefined ? forceActive : !this.isPhotoMode;
    if (next === this.isPhotoMode) return;

    this.isPhotoMode = next;
    this.pauseController.setReason('photo', next);
    if (next) {
      this.photoFov = Math.round(this.sceneManager.camera.fov);
      this.sound.updateKartMotion(0, false, false);
      const controls = new OrbitControls(
        this.sceneManager.camera,
        this.sceneManager.renderer.domElement
      );
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.minDistance = 3.2;
      controls.maxDistance = 34;
      controls.maxPolarAngle = Math.PI * 0.49;
      const focusTarget =
        this.mode === 'explore' && this.exploreOnFoot && this.explorePlayerRig
          ? this.explorePlayerRig.group.position
          : this.playerKart.group.position;
      controls.target.copy(focusTarget).add(new THREE.Vector3(0, 1.35, 0));
      controls.update();
      this.photoControls = controls;
      this.desktopHud.setVisible(true);
      this.desktopHud.setPhotoMode(true, this.photoFov, this.photoBokeh, this.settings.atmosphereTheme);
      this.sound.playUiClick();
    } else {
      this.exitPhotoModeIfActive();
      this.sound.playUiClick();
    }
  }

  private exitPhotoModeIfActive(): void {
    if (this.photoControls) {
      this.photoControls.dispose();
      this.photoControls = null;
    }
    if (this.isPhotoMode) {
      this.isPhotoMode = false;
      this.pauseController.removeReason('photo');
      this.desktopHud?.setPhotoMode(false);
      if (this.mode === 'explore') {
        this.desktopHud?.setVisible(false);
      }
      this.sceneManager.setCinemaParams(0, 12, 0);
    }
  }

  private async savePhotoPoster(): Promise<void> {
    if (this.disposed || !IS_DESKTOP_EDITION) return;
    let dataUrl = '';
    try {
      // Fix B24: Render true 3840x2160 4K offscreen poster target!
      dataUrl = this.sceneManager.captureHighResPoster(3840, 2160);
      if (!dataUrl) {
        dataUrl = this.sceneManager.capturePosterDataUrl();
      }
    } catch {
      dataUrl = '';
    }

    if (!dataUrl) {
      this.ui.showPhotoSaveError('Could not render 4K Poster image right now.');
      this.desktopHud?.showPhotoSavedToast('Poster Capture Failed', 'error');
      return;
    }

    const spec = NUMBERBLOCK_SPECS[this.currentNumber];
    const suggestedName = `numberblock-rally-${spec.name.toLowerCase()}-${Date.now()}.png`;
    const bridge = getDesktopBridge();
    if (bridge) {
      try {
        const res = await bridge.savePhotoPng(dataUrl, suggestedName);
        if (res && res.saved) {
          this.sound.playCombineMagic();
          this.desktopHud?.showPhotoSavedToast('4K Poster Saved!', 'success');
        } else {
          const canceled = Boolean((res as { canceled?: boolean } | undefined)?.canceled);
          if (!canceled) {
            const errMsg =
              (res as { error?: string } | undefined)?.error ||
              'Could not save 4K Poster image. Please check disk space or folder permissions.';
            this.ui.showPhotoSaveError(errMsg);
            this.desktopHud?.showPhotoSavedToast('Could Not Save Poster', 'error');
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : undefined;
        this.ui.showPhotoSaveError(msg);
        this.desktopHud?.showPhotoSavedToast('Could Not Save Poster', 'error');
      }
      return;
    }
    // Browser ?ultra=1 fallback download
    try {
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = suggestedName;
      link.click();
      this.sound.playCombineMagic();
      this.desktopHud?.showPhotoSavedToast('4K Poster Downloaded!', 'success');
    } catch {
      this.ui.showPhotoSaveError('Browser blocked the poster download.');
      this.desktopHud?.showPhotoSavedToast('Download Blocked', 'error');
    }
  }

  private async toggleDesktopFullscreen(): Promise<void> {
    const bridge = getDesktopBridge();
    if (bridge) {
      await bridge.toggleFullscreen().catch(() => false);
      return;
    }
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen?.();
      } else {
        await document.exitFullscreen?.();
      }
    } catch {
      // Ignore browser fullscreen errors
    }
  }

  private getNightLightIntensity(theme: AtmosphereTheme = this.settings.atmosphereTheme): number {
    if (theme === 'starlight') return 1.0;
    if (theme === 'sunset') return 0.48;
    return 0.0;
  }

  private applyNightLightsToAllKarts(): void {
    const intensity = this.getNightLightIntensity();
    this.playerKart.setNightLights(intensity);
    for (const k of this.titleKarts) k.setNightLights(intensity);
    for (const r of this.aiRacers) r.kart.setNightLights(intensity);
  }

  private syncDesktopMinimapTrack(): void {
    if (!this.desktopHud) return;
    const pts: Array<{ x: number; z: number }> = [];
    const steps = 128;
    for (let i = 0; i <= steps; i++) {
      const s = (i / steps) * this.track.length;
      const sample = this.track.sampleAt(s);
      pts.push({ x: sample.position.x, z: sample.position.z });
    }
    const markers: Array<{
      x: number;
      z: number;
      kind: 'fork' | 'pitstop' | 'rebuild' | 'finish';
    }> = [];
    for (const f of this.track.features) {
      if (f.type === 'fork-choice') {
        const s = this.track.sampleAt(f.z);
        markers.push({ x: s.position.x, z: s.position.z, kind: 'fork' });
      } else if (f.type === 'rebuild-gate') {
        const s = this.track.sampleAt(f.z);
        markers.push({ x: s.position.x, z: s.position.z, kind: 'rebuild' });
      }
    }
    if (this.mode !== 'rebuild-rally') {
      const pitS = this.track.sampleAt(14 + (this.track.length - 56) * 0.46);
      markers.push({ x: pitS.position.x, z: pitS.position.z, kind: 'pitstop' });
    }
    const finS = this.track.sampleAt(this.track.length - 44);
    markers.push({ x: finS.position.x, z: finS.position.z, kind: 'finish' });
    this.desktopHud.setTrackOutline(pts, markers);
  }

  public updateSettings(settings: ParentSettings): void {
    if (this.disposed) return;
    const prevTarget = this.settings.maxCountTarget;
    const prevLength = this.settings.raceLength;
    const prevTheme = this.settings.atmosphereTheme;
    const prevWeather = this.settings.weather;
    const prevQuality = this.settings.desktopQuality;
    const prevArch = this.settings.countArchBehavior;
    const prevOps = this.settings.raceMathOps;
    const prevSplitObstacles = this.settings.splitObstacles;
    const prevCourse = this.settings.courseLayout;
    const prevAbilities = this.settings.racerAbilities;
    const prevEduLevel = this.settings.educationLevel;
    const prevExploreRoaming = this.settings.exploreRoamingCount;
    const prevExploreCollision = this.settings.exploreBuddyCollision;

    this.settings = { ...settings };
    this.sound.updateSettings(this.settings);
    this.ui.updateSettings(this.settings);
    this.sceneManager.setCalmCamera(Boolean(this.settings.calmCamera));
    this.desktopHud?.setCalmCamera(Boolean(this.settings.calmCamera));

    if (prevEduLevel !== settings.educationLevel && this.mode === 'explore' && this.screen === 'playing') {
      this.setExploreEducationLevel(settings.educationLevel);
    }

    if (this.exploreWorld) {
      if (prevExploreRoaming !== settings.exploreRoamingCount) {
        this.exploreWorld.setRoamingBuddyCount(settings.exploreRoamingCount);
      }
      if (prevExploreCollision !== settings.exploreBuddyCollision) {
        this.exploreWorld.setBuddyCollisionMode(settings.exploreBuddyCollision);
      }
      if (
        this.mode === 'explore' &&
        this.screen === 'playing' &&
        (prevExploreRoaming !== settings.exploreRoamingCount ||
          prevExploreCollision !== settings.exploreBuddyCollision)
      ) {
        this.updateExploreProximityPrompt();
        this.syncHudImmediate();
      }
    }

    if (!settings.racerAbilities) {
      this.shieldReady = false;
      this.shieldRechargeTimer = 0;
      this.abilityFlashTimer = 0;
      this.abilityStatusText = '';
      this.playerKart.setShieldActive(false, 0);
    } else if (!prevAbilities && (this.screen === 'playing' || this.screen === 'countdown')) {
      if (this.currentNumber === 7 || this.currentNumber === 17) {
        this.shieldReady = true;
        this.shieldRechargeTimer = 0;
        this.playerKart.setShieldActive(true, this.elapsedTime);
      } else if (this.currentNumber === 6) {
        this.abilityCooldownTimer = 12.0;
      } else if (this.currentNumber === 9) {
        this.abilityCooldownTimer = 14.0;
      }
    }

    if (prevTheme !== settings.atmosphereTheme) {
      this.sceneManager.setAtmosphereTheme(settings.atmosphereTheme);
      this.ultraWorld?.setTheme(settings.atmosphereTheme);
      this.exploreWorld?.setAtmosphereTheme(settings.atmosphereTheme);
      this.applyNightLightsToAllKarts();
    }

    if (prevCourse !== settings.courseLayout || prevWeather !== settings.weather) {
      this.syncBiomeAndWeather();
    }

    if (prevQuality !== settings.desktopQuality) {
      this.sceneManager.setDesktopQuality(settings.desktopQuality);
      this.ultraWorld?.setQuality(this.sceneManager.getDesktopQuality());
    }

    if (
      this.screen === 'title' &&
      this.mode !== 'explore' &&
      (prevLength !== settings.raceLength ||
        prevTarget !== settings.maxCountTarget ||
        prevArch !== settings.countArchBehavior ||
        prevOps !== settings.raceMathOps ||
        prevSplitObstacles !== settings.splitObstacles ||
        prevCourse !== settings.courseLayout)
    ) {
      this.rebuildTrack(this.mode, this.settings.maxCountTarget);
      this.positionTitleKartsOnTrack();
    } else if (this.screen === 'playing' || this.screen === 'countdown') {
      if (prevArch !== settings.countArchBehavior) {
        if (settings.countArchBehavior === 'off') {
          this.track.setFeatureTypeVisible('count-gate', false);
          for (const f of this.track.features) {
            if (f.type === 'count-gate' && !f.triggered) {
              f.triggered = true;
            }
          }
        } else if (prevArch === 'off') {
          this.track.setFeatureTypeVisible('count-gate', true);
          for (const f of this.track.features) {
            if (f.type === 'count-gate' && f.z > this.playerS) {
              f.triggered = false;
            }
          }
        }
      }
      if (this.mode === 'rally-math' && prevSplitObstacles !== settings.splitObstacles) {
        this.track.setFeatureTypeVisible('rock', settings.splitObstacles);
      }
      this.syncHudImmediate();
    }
  }

  public setKeyboardInput(patch: Partial<InputState>): void {
    this.keyboardInput = { ...this.keyboardInput, ...patch };
  }

  public setTouchInput(patch: Partial<InputState>): void {
    this.touchInput = { ...this.touchInput, ...patch };
  }

  public triggerActivePower(): void {
    if (this.disposed || this.screen !== 'playing' || this.pauseController.isPaused()) return;
    if (!this.settings.racerAbilities || this.activePowerCharge < 0.99 || this.activeDrama) {
      return;
    }

    this.activePowerCharge = 0;
    this.abilityFlashTimer = 1.8;
    const spec = NUMBERBLOCK_SPECS[this.currentNumber];
    const ability = RACER_ABILITIES[this.currentNumber];
    const pos = this.playerKart.group.position.clone();

    this.sceneManager.triggerCameraShake(0.26, 0.28);
    this.particles.emitDramaShockwave(pos, spec.primaryColor);
    this.gamepad.rumble(0.6, 0.4, 180);

    if (this.currentNumber === 7 || this.currentNumber === 17) {
      this.shieldReady = true;
      this.shieldRechargeTimer = 0;
      this.playerKart.setShieldActive(true, this.elapsedTime);
      this.grantBoost(1.5);
      this.sound.playCombineMagic();
      this.sound.playBoost();
      this.abilityStatusText = 'RAINBOW SHIELD!';
      this.setCommentary(`${spec.name}! Rainbow Shield Restored + Boost!`);
    } else if (this.currentNumber === 6) {
      this.grantBoost(2.2);
      this.sound.playBoost();
      this.particles.emitConfetti(pos, 32);
      this.abilityStatusText = 'LUCKY 6 TURBO!';
      this.setCommentary('Six! Lucky 6 Dice Turbo!');
    } else if (this.currentNumber === 9) {
      this.sound.playSneeze();
      this.sneezeAnimTimer = 0.7;
      this.particles.emitDust(pos, 12);
      this.particles.emitMathMagic(pos, '#ECEFF1', 18);
      this.grantBoost(2.2);
      this.sound.playBoost();
      this.abilityStatusText = 'AH-CHOO JET!';
      this.setCommentary('Nine! Ah-CHOO Sneeze Jet!');
    } else if (
      this.currentNumber === 10 ||
      this.currentNumber === 18 ||
      this.currentNumber === 20
    ) {
      this.grantBoost(2.6);
      this.sound.playBoost();
      this.particles.emitConfetti(pos, 38);
      this.ultraWorld?.triggerFinishFireworks(pos);
      this.abilityStatusText = 'MEGA OVERDRIVE!';
      this.setCommentary(`${spec.name}! Super Rocket Overdrive!`);
    } else if (
      this.currentNumber === 2 ||
      this.currentNumber === 13 ||
      this.currentNumber === 14
    ) {
      const jumpVel = 16.8;
      this.playerVy = jumpVel;
      if (this.physicsRaceReady) {
        this.physicsWorld.jumpKart('player', jumpVel);
      }
      this.playerKart.triggerHappyHop();
      this.sound.playJump();
      this.grantBoost(1.8);
      this.sound.playBoost();
      this.abilityStatusText = 'AIR ACE HOP!';
      this.setCommentary(`${spec.name}! Air Ace Super Hop + Turbo!`);
    } else {
      this.grantBoost(2.0);
      this.sound.playBoost();
      this.sound.playCombineMagic();
      this.particles.emitMathMagic(pos, spec.primaryColor, 26);
      this.abilityStatusText = ability.name.toUpperCase();
      this.setCommentary(`${spec.name}! ${ability.name}!`);
    }

    this.syncHudImmediate();
  }

  private buildGentleWarmupPitStop(original: PitStopQuestion): PitStopQuestion {
    const num = Math.max(2, Math.min(5, original.correctAnswer <= 5 ? original.correctAnswer : 3)) as NumberblockId;
    const a = Math.max(1, num - 1);
    const b = 1;
    const ans = a + b;
    return {
      prompt: `Warm-up teamwork! What is ${a} + ${b}?`,
      voicePrompt: `Let us try a friendly warm-up! What is ${NUMBER_WORDS[a as NumberblockId]} plus one?`,
      visualType: 'equation',
      visualCount: ans,
      leftNum: a,
      operator: '+',
      rightNum: b,
      correctAnswer: ans,
      choices: this.buildChoices(ans, 1, 8, '+', a, b),
      accentColor: NUMBERBLOCK_SPECS[ans as NumberblockId].primaryColor,
      skillKey: original.skillKey ?? 'counting',
    };
  }

  public handlePitStopAnswer(choice: number): void {
    if (this.disposed || this.screen !== 'pitstop' || !this.currentPitStop) return;
    if (this.pitStopSolved) return;

    const q = this.currentPitStop;
    const isCorrect = choice === q.correctAnswer;
    // Fix B6: Record every race pit-stop attempt into mathProgressStore!
    mathProgressStore.recordAttempt(q.skillKey ?? 'counting', isCorrect);

    if (isCorrect) {
      this.pitStopSolved = true;
      this.pitStopMisses = 0;
      this.equationsSolved++;
      const isRebuild = this.pendingRebuildTarget !== null;
      if (isRebuild) {
        this.rebuiltArchesCount++;
      }
      this.bonusStars = Math.min(3, this.bonusStars + 1);

      const word =
        choice >= 1 && choice <= 20
          ? NUMBER_WORDS[choice as NumberblockId]
          : String(choice);

      this.ui.showPitStopFeedback(
        true,
        isRebuild
          ? `Rebuilt! +${choice} gets back to ${this.pendingRebuildTarget}! Super Boost!`
          : `Yay! ${choice} is right! Super Boost!`
      );
      this.sound.playCombineMagic();
      this.sound.playCrowdCheer();
      this.gamepad.playHapticPreset('boost');
      this.sound.playClip(
        'cheer_hooray',
        `Hooray! ${word}! Super counting!`,
        'announcer',
        'high'
      );

      const worldPos = this.track.getWorldPosition(
        this.playerS,
        this.playerLane / this.track.roadHalfWidth,
        this.playerY + 1.2
      );
      this.particles.emitConfetti(worldPos, 40);

      const session = this.raceSessionId;
      this.clearPitStopTimer();
      this.pitStopResumeTimerId = window.setTimeout(() => {
        this.pitStopResumeTimerId = null;
        if (this.disposed || this.screen !== 'pitstop' || session !== this.raceSessionId) {
          return;
        }
        this.resumeFromPitStop();
      }, 1050);
    } else {
      // Escalating pedagogical scaffolding on consecutive misses (never repeats "Try again" infinitely!)
      this.pitStopMisses++;
      this.sound.playUiClick();
      const ansWord =
        q.correctAnswer >= 1 && q.correctAnswer <= 20
          ? NUMBER_WORDS[q.correctAnswer as NumberblockId]
          : String(q.correctAnswer);

      if (this.pitStopMisses === 1) {
        // 1st miss: friendly visual/spoken hint
        const hintMsg =
          q.operator === '+' && q.leftNum !== undefined && q.rightNum !== undefined
            ? `Hint: Start at ${q.leftNum} and count up ${q.rightNum} more!`
            : q.operator === '-' && q.leftNum !== undefined && q.rightNum !== undefined
              ? `Hint: Start at ${q.leftNum} and take away ${q.rightNum}!`
              : q.operator === '×' && q.leftNum !== undefined && q.rightNum !== undefined
                ? `Hint: Count ${q.rightNum} equal groups of ${q.leftNum}!`
                : q.operator === '÷' && q.leftNum !== undefined && q.rightNum !== undefined
                  ? `Hint: Share ${q.leftNum} fairly into ${q.rightNum} teams!`
                  : 'Hint: Look closely at the blocks and count each one!';
        this.ui.showPitStopFeedback(false, hintMsg);
        this.sound.speakCharacter('announcer', hintMsg, undefined, 'high');
      } else if (this.pitStopMisses === 2) {
        // 2nd miss: count-along helper highlight + ascending count chimes
        const correctIdx = q.choices.indexOf(q.correctAnswer);
        if (correctIdx >= 0) {
          this.pitStopFocusIndex = correctIdx;
          this.ui.setPitStopFocusIndex(correctIdx);
        }
        const countMsg = `Count along with me! Watch the glowing choice!`;
        this.ui.showPitStopFeedback(false, countMsg);
        this.playCountChimeSafe(Math.min(10, Math.max(1, q.correctAnswer)));
        this.sound.speakCharacter(
          'announcer',
          `Let us count along together! Take a peek at the glowing button!`,
          undefined,
          'high'
        );
      } else {
        // 3rd miss: guided solve-together celebration + re-ask a gentler warm-up (or award guided boost)
        this.pitStopSolved = true;
        this.sound.playCombineMagic();
        this.ui.showPitStopFeedback(
          true,
          `Let's solve it together! The answer is ${q.correctAnswer}!`
        );
        this.sound.speakCharacter(
          'announcer',
          `Let us solve it together! The answer is ${ansWord}! Awesome teamwork!`,
          undefined,
          'high'
        );
        const session = this.raceSessionId;
        this.clearPitStopTimer();
        if (!this.pitStopIsWarmup && this.pendingRebuildTarget === null) {
          this.pitStopResumeTimerId = window.setTimeout(() => {
            this.pitStopResumeTimerId = null;
            if (this.disposed || this.screen !== 'pitstop' || session !== this.raceSessionId) {
              return;
            }
            const warmup = this.buildGentleWarmupPitStop(q);
            this.pitStopIsWarmup = true;
            this.pitStopMisses = 0;
            this.pitStopSolved = false;
            this.currentPitStop = warmup;
            this.pitStopFocusIndex = 0;
            this.ui.showPitStopQuiz(warmup);
            this.sound.speakCharacter('announcer', warmup.voicePrompt, undefined, 'high');
          }, 1450);
        } else {
          this.pitStopResumeTimerId = window.setTimeout(() => {
            this.pitStopResumeTimerId = null;
            if (this.disposed || this.screen !== 'pitstop' || session !== this.raceSessionId) {
              return;
            }
            this.resumeFromPitStop();
          }, 1300);
        }
      }
    }
  }

  public handleTapCountStep(step: number, total: number): void {
    if (this.disposed || this.screen !== 'pitstop') return;
    void total;
    this.sound.speakNumber(step);
  }

  public handleTapCountComplete(total: number): void {
    if (this.disposed || this.screen !== 'pitstop' || this.pitStopSolved) return;

    this.pitStopSolved = true;
    this.pitStopMisses = 0;
    this.equationsSolved++;
    // Fix B6: Record tap-count / ten-frame / rebuild completion into mathProgressStore!
    mathProgressStore.recordAttempt(this.currentPitStop?.skillKey ?? 'counting', true);
    const isRebuild = this.pendingRebuildTarget !== null;
    if (isRebuild) {
      this.rebuiltArchesCount++;
    }
    this.bonusStars = Math.min(3, this.bonusStars + 1);

    const clampedTotal = Math.max(1, Math.min(20, Math.round(total))) as NumberblockId;
    const word = NUMBER_WORDS[clampedTotal];

    this.ui.showPitStopFeedback(
      true,
      isRebuild
        ? `Rebuilt! +${total} gets back to ${this.pendingRebuildTarget}! Super Boost!`
        : `Yay! You counted ${total}! Super Boost!`
    );
    this.sound.playCombineMagic();
    this.sound.playCrowdCheer();
    this.gamepad.playHapticPreset('boost');
    this.sound.playClip(
      'cheer_hooray',
      `Hooray! ${word}! Super counting!`,
      'announcer',
      'high'
    );

    const worldPos = this.track.getWorldPosition(
      this.playerS,
      this.playerLane / this.track.roadHalfWidth,
      this.playerY + 1.2
    );
    this.particles.emitConfetti(worldPos, 40);

    const session = this.raceSessionId;
    this.clearPitStopTimer();
    this.pitStopResumeTimerId = window.setTimeout(() => {
      this.pitStopResumeTimerId = null;
      if (this.disposed || this.screen !== 'pitstop' || session !== this.raceSessionId) {
        return;
      }
      this.resumeFromPitStop();
    }, 1100);
  }

  private resumeFromPitStop(): void {
    this.pauseController.removeReason('pitstop');
    this.screen = 'playing';
    this.ui.setScreen('playing');
    this.desktopHud?.setVisible(true);

    const rebuildTarget = this.pendingRebuildTarget;
    if (rebuildTarget !== null) {
      this.pendingRebuildTarget = null;
      const prev = this.currentNumber;
      const missing = clampNumberblockId(Math.max(1, rebuildTarget - prev));
      const spec = NUMBERBLOCK_SPECS[rebuildTarget];
      const worldPos = this.track.getWorldPosition(
        this.playerS,
        this.playerLane / this.track.roadHalfWidth,
        this.playerY + 0.9
      );

      this.combinedFriendThisRace = true;
      this.triggerMathDrama(
        {
          left: prev,
          operator: '+',
          right: missing,
          result: rebuildTarget,
          title: 'NUMBERBLOCK REBUILT!',
          subtitle: `${prev} + ${missing} = ${rebuildTarget}! Back to Full Power!`,
          voiceLine: '',
          color: spec.primaryColor,
          dramatic: true,
        },
        rebuildTarget,
        worldPos,
        {
          poppedCount: 0,
          poppedColor: spec.primaryColor,
          isSubtraction: false,
          grantBoost: true,
          boostDuration: 2.8,
        }
      );
      this.grantBoost(2.8);
      this.boostCharge = 0;
      this.sound.playBoost();
      this.setCommentary(`${prev} + ${missing} = ${rebuildTarget}! Super Rebuild Boost!`);
      this.syncHudImmediate();
      return;
    }

    this.grantBoost(2.5);
    this.boostCharge = 0;
    this.sound.playBoost();
    this.setCommentary('Pit-Stop Boost! Zoom zoom!');
  }

  public celebratePodiumNumber(id: NumberblockId): void {
    if (this.disposed || this.screen !== 'podium') return;
    this.currentNumber = id;
    this.playerKart.setDriver(id);
    this.sound.speakNumber(id, id);

    const spec = NUMBERBLOCK_SPECS[id];
    const pos = this.playerKart.group.position.clone().add(new THREE.Vector3(0, 1.8, 0));
    this.particles.emitConfetti(pos, 34);
    this.particles.emitMathMagic(pos, spec.primaryColor, 20);
  }

  public resize(): void {
    if (this.disposed) return;
    this.sceneManager.resize();
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.raceSessionId++;
    this.cancelGarageTour();
    this.clearPitStopTimer();
    this.cancelDramaSequence();
    this.exitPhotoModeIfActive();
    this.gamepad.dispose();
    this.sound.updateKartMotion(0, false, false);
    this.sound.setFinalStretch(false);
    this.sound.setBoostIntensity(false);

    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    this.unbindAudioState?.();
    this.unbindAudioState = null;
    this.unbindPauseListener?.();
    this.unbindPauseListener = null;
    this.pauseController.dispose();
    for (const id of this.morphChimeTimers) {
      window.clearTimeout(id);
    }
    this.morphChimeTimers = [];

    this.disposeTitleKarts();
    this.disposeAiRacers();
    this.teardownExploreWorld();
    this.clearPoppedActors();
    this.clearPhysicsDebris();
    this.clearDramaFlights();
    this.physicsRaceReady = false;
    this.physicsWorld.dispose();

    this.flyingConeBaseGeom?.dispose();
    this.flyingConeBaseGeom = null;
    this.flyingConeBodyGeom?.dispose();
    this.flyingConeBodyGeom = null;
    this.flyingConeCollarGeom?.dispose();
    this.flyingConeCollarGeom = null;
    this.flyingConeOrangeMat?.dispose();
    this.flyingConeOrangeMat = null;
    this.flyingConeWhiteMat?.dispose();
    this.flyingConeWhiteMat = null;

    this.sceneManager.scene.remove(this.playerKart.group);
    this.playerKart.dispose();

    this.garageTurntableSpin.remove(this.garageKart.group);
    this.garageKart.dispose();

    if (this.ultraWorld) {
      this.sceneManager.scene.remove(this.ultraWorld.group);
      this.ultraWorld.dispose();
      this.ultraWorld = null;
    }

    this.sceneManager.scene.remove(this.track.group);
    this.track.dispose();

    this.sceneManager.scene.remove(this.particles.group);
    this.particles.dispose();

    this.sceneManager.scene.remove(this.tireTrails.group);
    this.tireTrails.dispose();

    this.desktopHud?.dispose();
    this.sceneManager.dispose();
  }

  // =========================================================================
  // State Transitions & Scene Builders
  // =========================================================================

  private enterTitleState(rebuildTrack: boolean): void {
    this.raceSessionId++;
    this.cancelGarageTour();
    this.clearPitStopTimer();
    this.exitPhotoModeIfActive();
    this.teardownExploreWorld();
    this.pendingRebuildTarget = null;
    this.pauseController.removeReason('user');
    this.pauseController.removeReason('pitstop');
    this.pauseController.removeReason('photo');
    this.ui.setRacePaused(false);

    this.screen = 'title';
    this.ui.setScreen('title');
    this.ui.setSelectedMode(this.mode);
    this.ui.setSelectedRacer(this.selectedRacer);
    this.ui.hideCountdown();
    this.ui.hideForkBanner();
    this.desktopHud?.setVisible(false);
    this.sceneManager.setCinemaParams(0, 12, 0);
    this.sound.updateKartMotion(0, false, false);
    this.sound.setFinalStretch(false);
    this.sound.setBoostIntensity(false);
    this.sound.startMusic('menu');

    this.particles.clear();
    this.tireTrails.clear();
    this.clearPoppedActors();
    this.clearPhysicsDebris();
    this.clearDramaFlights();
    this.cancelDramaSequence();
    this.physicsRaceReady = false;
    this.physicsWorld.dispose();
    this.sceneManager.setFogEnabled(true);

    if (this.mode === 'explore') {
      this.garageGroup.visible = false;
      this.resetAbilityState(false);
      this.disposeAiRacers();
      this.setupTitleExploreDiorama();
      return;
    }

    if (rebuildTrack) {
      this.rebuildTrack(this.mode, this.settings.maxCountTarget);
    }

    this.track.group.visible = true;
    if (this.ultraWorld) this.ultraWorld.group.visible = true;
    this.garageGroup.visible = false;
    this.playerKart.group.visible = false;
    this.setPlayerKartOccupied(true);
    this.resetAbilityState(false);
    this.disposeAiRacers();
    this.setupTitleLineup();
  }

  private rebuildTrack(mode: GameMode, maxCountTarget: CountTargetSetting): void {
    this.hitConeIndices.clear();
    if (this.ultraWorld) {
      this.sceneManager.scene.remove(this.ultraWorld.group);
      this.ultraWorld.dispose();
      this.ultraWorld = null;
    }
    this.sceneManager.scene.remove(this.track.group);
    this.track.dispose();
    const trackLength = RACE_LENGTH_PRESETS[this.settings.raceLength].trackLength;
    this.track = new RallyTrack(mode, maxCountTarget, trackLength, {
      countArchBehavior: this.settings.countArchBehavior,
      raceMathOps: this.settings.raceMathOps,
      splitObstacles: this.settings.splitObstacles,
      courseLayout: this.settings.courseLayout,
    });
    this.sceneManager.scene.add(this.track.group);

    if (IS_DESKTOP_EDITION) {
      this.ultraWorld = new UltraWorldEnhancer(this.track, this.settings.atmosphereTheme);
      this.ultraWorld.setQuality(this.sceneManager.getDesktopQuality());
      this.sceneManager.scene.add(this.ultraWorld.group);
      this.syncDesktopMinimapTrack();
    }
    this.syncBiomeAndWeather();
    this.trackDirty = false;
  }

  private syncBiomeAndWeather(): void {
    this.sceneManager.setCourseBiome(this.settings.courseLayout);
    this.sceneManager.setWeather(this.settings.weather);
    this.track.setWeather(this.settings.weather);
    this.ultraWorld?.setCourseBiome(this.settings.courseLayout);
    this.ultraWorld?.setWeather(this.settings.weather);
  }

  private setupTitleLineup(): void {
    if (this.titleKarts.length === 0) {
      for (const id of CLASSIC_TEN_IDS) {
        const kart = new RallyKartRig(id, 'grid');
        this.sceneManager.scene.add(kart.group);
        this.titleKarts.push(kart);
      }
    }
    this.setTitleKartsVisible(true);
    this.positionTitleKartsOnTrack();
    this.applyNightLightsToAllKarts();
  }

  private positionTitleKartsOnTrack(): void {
    const maxLane = this.track.roadHalfWidth - 2.1;
    for (let i = 0; i < this.titleKarts.length; i++) {
      const kart = this.titleKarts[i];
      const slot = F1_GRID_SLOTS[i % F1_GRID_SLOTS.length];
      const laneX = THREE.MathUtils.clamp(slot.laneX, -maxLane, maxLane);
      this.placeKartOnTrack(kart, slot.s, laneX, 0, 0);
    }
  }

  private setTitleKartsVisible(visible: boolean): void {
    for (const kart of this.titleKarts) {
      kart.group.visible = visible;
    }
  }

  private disposeTitleKarts(): void {
    for (const kart of this.titleKarts) {
      this.sceneManager.scene.remove(kart.group);
      kart.dispose();
    }
    this.titleKarts = [];
  }

  private spawnAiRacers(): void {
    this.disposeAiRacers();
    const maxLane = this.track.roadHalfWidth - 2.1;
    const roamingCount = Math.max(
      0,
      Math.min(8, Math.round(this.settings.roamingOnesCount))
    );

    if (this.mode === 'rebuild-rally') {
      // Pure single-player obstacle & rebuild challenge
      return;
    }

    if (this.mode === 'count-cruise') {
      // Spawn exact roaming Numberblock 1 buddies spaced cleanly down the track
      const lanePattern = [-4.6, 4.6, -3.4, 3.6, -5.4, 5.4, -2.8, 2.8];
      for (let i = 0; i < roamingCount; i++) {
        const kart = new RallyKartRig(1, 'grid');
        this.sceneManager.scene.add(kart.group);
        const startS = Math.min(this.track.length - 58, 52 + i * 32);
        const laneX = THREE.MathUtils.clamp(
          lanePattern[i % lanePattern.length],
          -maxLane,
          maxLane
        );
        const racer: AiRacer = {
          physicsId: `ai-${i}`,
          id: 1,
          kart,
          s: startS,
          laneX,
          targetLaneX: laneX,
          homeLane: laneX,
          yOffset: 0,
          vy: 0,
          speedFactor: 0.72 + (i % 2) * 0.06,
          currentSpeed: 0,
          phase: i * 1.4,
          laneTimer: 1.8 + i * 0.5,
          boostTimer: 0,
          bumpCooldown: 1.4,
          isFriendlyHelper: true,
          countsInStandings: false,
        };
        this.placeKartOnTrack(kart, racer.s, racer.laneX, 0, 0);
        this.aiRacers.push(racer);
      }
      this.applyNightLightsToAllKarts();
      return;
    }

    const baseRoster: NumberblockId[] =
      this.mode === 'times-share'
        ? [2, 3, 4, 6, 8, 9, 10, 12, 16, 20]
        : CLASSIC_TEN_IDS;
    const filteredRoster = baseRoster.filter(
      (id) => id !== this.selectedRacer && !(roamingCount > 0 && id === 1)
    );
    // Keep 9 competitive pack rivals cleanly when 1 is excluded by roamingOnesCount
    const backupPool: NumberblockId[] = [12, 11, 14, 15, 16, 18, 20];
    for (const extra of backupPool) {
      if (filteredRoster.length >= 9) break;
      if (extra !== this.selectedRacer && !filteredRoster.includes(extra)) {
        filteredRoster.push(extra);
      }
    }
    const packIds = filteredRoster.slice(0, 9);

    // Authentic 10-car Formula 1 staggered grid: rivals occupy P1..P9 ahead of player at P10 (s = 14)
    packIds.forEach((id, idx) => {
      const kart = new RallyKartRig(id, 'grid');
      this.sceneManager.scene.add(kart.group);

      const slot = F1_GRID_SLOTS[idx];
      const startS = slot.s;
      const laneX = THREE.MathUtils.clamp(slot.laneX, -maxLane, maxLane);
      const speedFactor =
        idx <= 2
          ? 1.07 - idx * 0.015
          : idx <= 5
            ? 1.01 - (idx - 3) * 0.015
            : 0.95 - (idx - 6) * 0.015;

      const racer: AiRacer = {
        physicsId: `ai-${idx}`,
        id,
        kart,
        s: startS,
        laneX,
        targetLaneX: laneX,
        homeLane: laneX,
        yOffset: 0,
        vy: 0,
        speedFactor,
        currentSpeed: 0,
        phase: idx * 1.17,
        laneTimer: 4.5 + (idx % 3) * 0.7,
        boostTimer: 0,
        bumpCooldown: 2.6, // Clean 2.6s race launch grace off the F1 starting grid!
        isFriendlyHelper: false,
        countsInStandings: true,
      };

      this.placeKartOnTrack(kart, racer.s, racer.laneX, 0, 0);
      this.aiRacers.push(racer);
    });

    // Spawn extra friendly roaming Numberblock 1 karts past Turn 1 (excluded from 1st/10 standings!)
    const roamingLanes = [-6.4, 6.4, -5.6, 5.6, -7.2, 7.2, -4.8, 4.8];
    for (let i = 0; i < roamingCount; i++) {
      const kart = new RallyKartRig(1, 'grid');
      this.sceneManager.scene.add(kart.group);
      const startS = Math.min(this.track.length - 62, 95 + i * 52);
      const laneX = THREE.MathUtils.clamp(
        roamingLanes[i % roamingLanes.length],
        -maxLane,
        maxLane
      );
      const racer: AiRacer = {
        physicsId: `ai-${packIds.length + i}`,
        id: 1,
        kart,
        s: startS,
        laneX,
        targetLaneX: laneX,
        homeLane: laneX,
        yOffset: 0,
        vy: 0,
        speedFactor: 0.84 + (i % 3) * 0.04,
        currentSpeed: 0,
        phase: i * 1.53,
        laneTimer: 2.4 + (i % 3) * 0.5,
        boostTimer: 0,
        bumpCooldown: 1.2,
        isFriendlyHelper: true,
        countsInStandings: false,
      };
      this.placeKartOnTrack(kart, racer.s, racer.laneX, 0, 0);
      this.aiRacers.push(racer);
    }

    this.applyNightLightsToAllKarts();
  }

  private setAiRacersVisible(visible: boolean): void {
    for (const r of this.aiRacers) {
      r.kart.group.visible = visible;
    }
  }

  private disposeAiRacers(): void {
    for (const r of this.aiRacers) {
      this.sceneManager.scene.remove(r.kart.group);
      r.kart.dispose();
    }
    this.aiRacers = [];
  }

  private buildGarageTurntable(): void {
    const rainbowColors = [
      '#E53935',
      '#FB8C00',
      '#FDD835',
      '#43A047',
      '#29B6F6',
      '#7E57C2',
      '#EC407A',
      '#E53935',
      '#FB8C00',
      '#FDD835',
    ];

    const makeShowroomMat = (params: THREE.MeshPhysicalMaterialParameters): THREE.MeshStandardMaterial => {
      if (!isSoftwareGpuDetected()) {
        return new THREE.MeshPhysicalMaterial(params);
      }
      const { clearcoat: _c, clearcoatRoughness: _cr, ...std } = params;
      return new THREE.MeshStandardMaterial(std);
    };

    // Rich Pixar showroom base island (deep sky-royal blue for vivid white-block contrast!)
    const cloudDeck = new THREE.Mesh(
      new THREE.CylinderGeometry(9.2, 6.8, 1.15, 36),
      makeShowroomMat({
        color: '#1976D2',
        roughness: 0.36,
        clearcoat: 0.45,
      })
    );
    cloudDeck.position.y = -0.85;
    cloudDeck.receiveShadow = true;
    this.garageGroup.add(cloudDeck);

    // Outer metallic gold showroom trim ring
    const outerGoldRim = new THREE.Mesh(
      new THREE.TorusGeometry(8.9, 0.22, 12, 48),
      new THREE.MeshStandardMaterial({
        color: '#FFCA28',
        emissive: '#FF8F00',
        emissiveIntensity: 0.32,
        metalness: 0.55,
        roughness: 0.22,
      })
    );
    outerGoldRim.rotation.x = Math.PI / 2;
    outerGoldRim.position.y = -0.28;
    this.garageGroup.add(outerGoldRim);

    // Pedestal outer collar (rich cobalt navy)
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(3.95, 4.35, 0.58, 36),
      makeShowroomMat({
        color: '#1E3A5F',
        clearcoat: 0.65,
        roughness: 0.24,
      })
    );
    collar.position.y = -0.15;
    collar.receiveShadow = true;
    collar.castShadow = true;
    this.garageGroup.add(collar);

    // Turntable spinning disc (crisp matte racing-slate center so wheels & white blocks pop!)
    const topDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(3.55, 3.65, 0.28, 36),
      makeShowroomMat({
        color: '#34495E',
        clearcoat: 0.55,
        clearcoatRoughness: 0.18,
        roughness: 0.28,
      })
    );
    topDisc.position.y = 0.14;
    topDisc.receiveShadow = true;
    this.garageTurntableSpin.add(topDisc);

    // 10 colorful glossy wedges around the turntable rim
    const segAngle = (Math.PI * 2) / 10;
    for (let i = 0; i < 10; i++) {
      const wedgeGeom = new THREE.CylinderGeometry(
        3.58,
        3.58,
        0.3,
        6,
        1,
        false,
        i * segAngle,
        segAngle * 0.88
      );
      const wedgeMat = makeShowroomMat({
        color: rainbowColors[i],
        clearcoat: 0.7,
        roughness: 0.22,
      });
      const wedge = new THREE.Mesh(wedgeGeom, wedgeMat);
      wedge.position.y = 0.15;
      wedge.receiveShadow = true;
      this.garageTurntableSpin.add(wedge);
    }

    // Center golden star ring (subtle selective HDR sheen)
    const starRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.35, 0.09, 10, 40),
      makeShowroomMat({
        color: '#FFD54F',
        emissive: '#FFA000',
        emissiveIntensity: 0.85,
        metalness: 0.45,
        roughness: 0.2,
        clearcoat: 0.75,
      })
    );
    starRing.rotation.x = Math.PI / 2;
    starRing.position.y = 0.29;
    this.garageTurntableSpin.add(starRing);

    this.garageGroup.add(this.garageTurntableSpin);

    // Cheerful floating mini Numberblock cubes around the garage backdrop
    const floatGeom = new THREE.BoxGeometry(0.55, 0.55, 0.55);
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const dist = 5.4 + (i % 2) * 1.1;
      const cube = new THREE.Mesh(
        floatGeom,
        makeShowroomMat({
          color: rainbowColors[i],
          clearcoat: 0.6,
          roughness: 0.25,
        })
      );
      cube.position.set(
        Math.cos(angle) * dist,
        1.1 + (i % 3) * 0.65,
        Math.sin(angle) * dist
      );
      cube.castShadow = true;
      this.garageGroup.add(cube);
      this.garageOrbitStars.push(cube);
    }
  }

  // =========================================================================
  // Main Simulation Update Loop
  // =========================================================================

  private update(dt: number, rawDt = dt): void {
    this.elapsedTime += dt;

    // Poll Google Stadia (USB-C / Bluetooth / WebHID) & universal gamepads across ALL screens
    const gp = this.gamepad.poll();
    this.activeGamepad = gp.connected;
    this.ui.updateGamepadStatus(this.gamepad.getStatus());
    if (gp.connected) {
      this.handleControllerNavigation(gp, dt);
    }

    // Real-time Pixar voice lip-sync amplitude routed to the currently speaking character rig
    const voiceAmp = this.sound.getVoiceAmplitude();
    if (this.screen === 'garage') {
      this.garageKart.driverRig.setVoiceAmplitude(voiceAmp);
      this.playerKart.driverRig.setVoiceAmplitude(0);
    } else if (this.mode === 'explore' && this.exploreWorld) {
      const speakingNpcRig =
        this.exploreActivePuzzle && this.exploreActivePuzzleTarget
          ? this.exploreWorld.getSpeakingNpcRig(
              this.exploreActivePuzzleTarget.npcId,
              this.exploreActivePuzzleTarget.hostId
            )
          : null;
      if (speakingNpcRig) {
        speakingNpcRig.setVoiceAmplitude(voiceAmp);
        this.explorePlayerRig?.setVoiceAmplitude(0);
        this.playerKart.driverRig.setVoiceAmplitude(0);
      } else if (this.exploreOnFoot && this.explorePlayerRig) {
        this.explorePlayerRig.setVoiceAmplitude(voiceAmp);
        this.playerKart.driverRig.setVoiceAmplitude(0);
      } else {
        this.playerKart.driverRig.setVoiceAmplitude(voiceAmp);
        this.explorePlayerRig?.setVoiceAmplitude(0);
      }
    } else {
      this.playerKart.driverRig.setVoiceAmplitude(voiceAmp);
    }

    switch (this.screen) {
      case 'title':
        this.updateTitle(dt);
        break;
      case 'garage':
        this.updateGarage(dt);
        break;
      case 'countdown':
        this.updateCountdown(dt, rawDt);
        break;
      case 'playing':
        this.updatePlaying(dt, gp);
        break;
      case 'pitstop':
        this.updatePitStop(dt);
        break;
      case 'podium':
        this.updatePodium(dt);
        break;
    }

    if (!this.isPhotoMode) {
      const particleDt =
        this.screen === 'playing' && !this.pauseController.isPaused() && this.slowMoTimer > 0
          ? dt * 0.42
          : dt;
      this.particles.update(particleDt);
      this.updatePoppedActors(particleDt);
    }
  }

  private handleControllerNavigation(gp: GamepadSnapshot, dt: number): void {
    const anyButton =
      gp.confirmPressed ||
      gp.backPressed ||
      gp.garagePressed ||
      gp.settingsPressed ||
      gp.pausePressed ||
      gp.jumpPressed ||
      gp.boostPressed ||
      gp.powerPressed ||
      gp.navLeft ||
      gp.navRight ||
      gp.navUp ||
      gp.navDown ||
      gp.prevCoursePressed ||
      gp.nextCoursePressed;
    if (anyButton) {
      this.sound.unlock();
    }

    // 1. Sticker Book modal open: B or Start closes it cleanly
    if (this.ui.isStickerModalOpen()) {
      if (gp.backPressed || gp.pausePressed) {
        this.ui.closeStickerModal();
        this.sound.playUiClick();
      }
      return;
    }

    // 2. Settings drawer open: full D-pad/stick FocusManager navigation + L1/R1 tabs + A confirm + B/Start close (B9)
    if (this.ui.isSettingsOpen()) {
      if (gp.prevCoursePressed) {
        this.ui.cycleSettingsTab(-1);
        this.sound.playUiClick();
      } else if (gp.nextCoursePressed) {
        this.ui.cycleSettingsTab(1);
        this.sound.playUiClick();
      }
      if (gp.navUp) {
        this.ui.moveSettingsFocus('up');
        this.sound.playUiClick();
      } else if (gp.navDown) {
        this.ui.moveSettingsFocus('down');
        this.sound.playUiClick();
      } else if (gp.navLeft) {
        this.ui.moveSettingsFocus('left');
        this.sound.playUiClick();
      } else if (gp.navRight) {
        this.ui.moveSettingsFocus('right');
        this.sound.playUiClick();
      } else if (gp.confirmPressed && !gp.pausePressed) {
        this.ui.activateSettingsFocus();
        this.sound.playUiClick();
      }
      if (gp.backPressed || gp.pausePressed || gp.settingsPressed) {
        this.ui.closeSettingsDrawer();
        this.sound.playUiClick();
      }
      return;
    }

    // 2b. Race Pause overlay open: full D-pad/stick FocusManager navigation + A confirm + B/Start resume!
    if (this.ui.isRacePaused()) {
      if (gp.navUp || gp.navLeft) {
        this.ui.moveSettingsFocus('up');
        this.sound.playUiClick();
      } else if (gp.navDown || gp.navRight) {
        this.ui.moveSettingsFocus('down');
        this.sound.playUiClick();
      } else if (gp.confirmPressed && !gp.pausePressed) {
        this.ui.activateSettingsFocus();
        this.sound.playUiClick();
      } else if (gp.backPressed || gp.pausePressed) {
        this.setPauseReason('user', false);
        this.sound.playUiClick();
      }
      return;
    }

    switch (this.screen) {
      case 'title': {
        const modes: GameMode[] = [
          'count-cruise',
          'rally-math',
          'times-share',
          'rebuild-rally',
          'explore',
        ];
        if (gp.navLeft || gp.navRight) {
          const idx = Math.max(0, modes.indexOf(this.mode));
          const delta = gp.navRight ? 1 : -1;
          const nextMode = modes[(idx + delta + modes.length) % modes.length];
          this.setMode(nextMode);
        }
        if (gp.prevCoursePressed || gp.navUp) {
          this.ui.cycleCourse(-1);
          this.sound.playUiClick();
        } else if (gp.nextCoursePressed || gp.navDown) {
          this.ui.cycleCourse(1);
          this.sound.playUiClick();
        }
        if (gp.confirmPressed || gp.pausePressed) {
          this.startRace();
        } else if (gp.garagePressed) {
          this.openGarage();
        } else if (gp.settingsPressed) {
          this.ui.openSettingsDrawer();
          this.sound.playUiClick();
        }
        break;
      }

      case 'garage': {
        // Right stick smoothly spins the 3D showcase turntable
        if (Math.abs(gp.rightStickX) > 0.05) {
          this.garageTurntableSpin.rotation.y += gp.rightStickX * dt * 2.4;
        }
        if (gp.navLeft || gp.navRight || gp.navUp || gp.navDown) {
          const minId = this.mode === 'rebuild-rally' ? 2 : 1;
          let nextId = this.selectedRacer;
          if (gp.navRight) nextId += 1;
          else if (gp.navLeft) nextId -= 1;
          else if (gp.navDown) nextId += 5;
          else if (gp.navUp) nextId -= 5;
          if (nextId > 20) nextId = minId;
          if (nextId < minId) nextId = 20;
          this.selectRacer(nextId as NumberblockId);
        }
        if (gp.confirmPressed || gp.pausePressed) {
          this.startRace();
        } else if (gp.boostPressed) {
          this.startGarageBlockCount(this.selectedRacer);
        } else if (gp.garagePressed) {
          this.startGarageWheelCount(this.selectedRacer);
        } else if (gp.backPressed) {
          this.backToTitle();
        }
        break;
      }

      case 'countdown':
      case 'playing': {
        if (this.isPhotoMode) {
          if (gp.backPressed || gp.photoPressed) {
            this.togglePhotoMode(false);
          } else if (gp.confirmPressed) {
            void this.savePhotoPoster();
          }
          return;
        }
        const isSelectBackButton = gp.photoPressed && gp.settingsPressed && !gp.boostPressed;
        if (gp.photoPressed && IS_DESKTOP_EDITION && !(this.mode === 'explore' && isSelectBackButton)) {
          this.togglePhotoMode();
          return;
        }
        if (this.mode === 'explore' && !this.pauseController.isPaused()) {
          if (this.exploreWorldMapOpen) {
            if (gp.backPressed || isSelectBackButton || (gp.garagePressed && !this.exploreOnFoot)) {
              this.setExploreWorldMapOpen(false);
            }
            return;
          }
          if (this.exploreActivePuzzle) {
            const choices = this.exploreActivePuzzle.choices;
            if (gp.backPressed) {
              this.closeExplorePuzzle();
            } else if (!this.explorePuzzleSolved && choices.length > 0) {
              if (gp.navLeft || gp.navUp) {
                this.explorePuzzleFocusIndex =
                  (this.explorePuzzleFocusIndex - 1 + choices.length) % choices.length;
                this.sound.playUiClick();
                this.syncHudImmediate();
              } else if (gp.navRight || gp.navDown) {
                this.explorePuzzleFocusIndex =
                  (this.explorePuzzleFocusIndex + 1) % choices.length;
                this.sound.playUiClick();
                this.syncHudImmediate();
              } else if (gp.prevCoursePressed) {
                this.explorePuzzleFocusIndex = 0;
                this.answerExplorePuzzle(choices[0]);
              } else if (gp.nextCoursePressed) {
                this.explorePuzzleFocusIndex = choices.length - 1;
                this.answerExplorePuzzle(choices[choices.length - 1]);
              } else if (gp.confirmPressed) {
                this.answerExplorePuzzle(choices[this.explorePuzzleFocusIndex] ?? choices[0]);
              }
            }
            return;
          }
          if (this.exploreMorphPadOpen) {
            if (gp.backPressed) {
              this.closeExploreMorphPad();
            } else if (gp.navLeft || gp.prevCoursePressed) {
              const prevId = ((this.currentNumber - 2 + 20) % 20) + 1;
              this.morphExploreNumber(prevId as NumberblockId);
            } else if (gp.navRight || gp.nextCoursePressed) {
              const nextId = (this.currentNumber % 20) + 1;
              this.morphExploreNumber(nextId as NumberblockId);
            }
            return;
          }
          // Fix B9: Back/Select OR Y/Triangle while driving toggles World Map cleanly!
          if (isSelectBackButton || (gp.garagePressed && !this.exploreOnFoot)) {
            this.toggleExploreWorldMap();
            return;
          }
          if (gp.garagePressed && this.exploreOnFoot) {
            this.summonExploreKart();
            return;
          }
          // Fix B9: Decouple R1 Drift vs Morph — L1/R1 only morph when ON FOOT, never while driving!
          if (this.exploreOnFoot) {
            if (gp.prevCoursePressed) {
              const prevId = ((this.currentNumber - 2 + 20) % 20) + 1;
              this.morphExploreNumber(prevId as NumberblockId);
            } else if (gp.nextCoursePressed) {
              const nextId = (this.currentNumber % 20) + 1;
              this.morphExploreNumber(nextId as NumberblockId);
            }
          }
        }
        if (gp.pausePressed) {
          this.togglePause();
          this.sound.playUiClick();
          return;
        }
        if (this.pauseController.isPaused()) {
          if (gp.confirmPressed || gp.backPressed) {
            this.togglePause(false);
            this.sound.playUiClick();
          } else if (gp.garagePressed) {
            this.togglePause(false);
            this.backToTitle();
          }
        }
        break;
      }

      case 'pitstop': {
        if (this.pitStopSolved || !this.currentPitStop) return;
        if (this.currentPitStop.visualType === 'tap-count') {
          if (gp.confirmPressed || gp.jumpPressed || gp.boostPressed) {
            this.ui.triggerPitStopTapStep();
          }
          return;
        }
        const choices = this.currentPitStop.choices;
        if (choices.length === 0) return;
        if (gp.prevCoursePressed) {
          this.pitStopFocusIndex = 0;
          this.ui.setPitStopFocusIndex(0);
          this.handlePitStopAnswer(choices[0]);
          return;
        }
        if (gp.nextCoursePressed && choices.length >= 3) {
          const last = choices.length - 1;
          this.pitStopFocusIndex = last;
          this.ui.setPitStopFocusIndex(last);
          this.handlePitStopAnswer(choices[last]);
          return;
        }
        if (gp.navLeft || gp.navRight) {
          const delta = gp.navRight ? 1 : -1;
          this.pitStopFocusIndex =
            (this.pitStopFocusIndex + delta + choices.length) % choices.length;
          this.ui.setPitStopFocusIndex(this.pitStopFocusIndex);
          this.sound.playUiClick();
        }
        if (gp.confirmPressed) {
          const picked = choices[this.pitStopFocusIndex] ?? choices[0];
          this.handlePitStopAnswer(picked);
        }
        break;
      }

      case 'podium': {
        if (gp.confirmPressed || gp.pausePressed) {
          this.startRace();
        } else if (gp.backPressed) {
          this.backToTitle();
        } else if (gp.garagePressed) {
          this.openGarage();
        }
        break;
      }
    }
  }

  private updateTitle(dt: number): void {
    if (this.mode === 'explore' && this.exploreWorld) {
      this.playerKart.update(dt, this.elapsedTime, 0, 0, false, 'idle', 0);
      this.explorePlayerRig?.update(dt, this.elapsedTime, resolveExploreAnimState('happy'), 0);
      this.exploreWorld.update(
        dt,
        this.elapsedTime,
        this.explorePlayerPos,
        true,
        this.exploreBefriendedNpcs,
        this.exploreOpenedChestIds,
        this.exploreActivatedPads,
        null
      );
      this.sceneManager.setTitleIslandOrbitCamera(dt, this.elapsedTime);
      this.exploreTempVecA.set(0, 2, 12);
      this.sceneManager.updateEnvironment(dt, this.elapsedTime, this.exploreTempVecA);
      return;
    }

    this.track.update(dt, this.elapsedTime);

    for (let i = 0; i < this.titleKarts.length; i++) {
      const kart = this.titleKarts[i];
      kart.update(dt, this.elapsedTime + i * 0.35, 2.2, 0, false, 'idle', 0);
    }

    const gantrySample = this.track.sampleAt(60);
    const orbitAngle = Math.sin(this.elapsedTime * 0.22) * 0.36 + 0.16;
    const portraitFactor = this.sceneManager.getPortraitFactor();
    const isCompactViewport = portraitFactor > 0.2;
    const titleRadius = isCompactViewport ? 25.0 + portraitFactor * 1.8 : 25.5;
    const titleHeight = isCompactViewport ? 8.2 + portraitFactor * 1.0 : 7.5;
    const titleLookAtY = isCompactViewport ? 1.9 - portraitFactor * 0.25 : 2.2;

    this.sceneManager.setCameraOrbit(
      gantrySample.position,
      orbitAngle,
      titleRadius,
      titleHeight,
      titleLookAtY,
      true
    );
    this.sceneManager.updateEnvironment(dt, this.elapsedTime, gantrySample.position);
    this.ultraWorld?.update(dt, this.elapsedTime, this.sceneManager.camera.position);
  }

  private updateGarage(dt: number): void {
    this.garageTurntableSpin.rotation.y += dt * 0.55;
    this.garageKart.update(dt, this.elapsedTime, 2.0, 0.08, false, 'idle', 0);

    for (let i = 0; i < this.garageOrbitStars.length; i++) {
      const obj = this.garageOrbitStars[i];
      obj.rotation.x += dt * 0.8;
      obj.rotation.y += dt * 1.1;
      obj.position.y = 1.15 + (i % 3) * 0.6 + Math.sin(this.elapsedTime * 2.1 + i) * 0.28;
    }

    // Dynamically frame kart & tall Numberblocks between top banner and bottom 1-10 tiles
    const driverHeight = this.garageKart.driverRig.totalHeight;
    const portraitFactor = this.sceneManager.getPortraitFactor();
    const targetRadius = 6.6 + driverHeight * 1.15;
    const targetHeight = 2.6 + driverHeight * 0.42 + portraitFactor * 0.5;
    const targetLookAtY = 1.05 + driverHeight * 0.36 - portraitFactor * 0.15;
    const camAlpha = 1 - Math.exp(-7.5 * dt);
    this.garageCamRadius = THREE.MathUtils.lerp(this.garageCamRadius, targetRadius, camAlpha);
    this.garageCamHeight = THREE.MathUtils.lerp(this.garageCamHeight, targetHeight, camAlpha);
    this.garageCamLookAtY = THREE.MathUtils.lerp(this.garageCamLookAtY, targetLookAtY, camAlpha);

    this.sceneManager.setCameraOrbit(
      GARAGE_ORIGIN,
      0.32,
      this.garageCamRadius,
      this.garageCamHeight,
      this.garageCamLookAtY,
      true
    );
    this.sceneManager.updateEnvironment(dt, this.elapsedTime, GARAGE_ORIGIN);
  }

  private updateCountdown(dt: number, rawDt = dt): void {
    if (this.isPhotoMode) {
      this.photoControls?.update();
      const focusDist = this.sceneManager.camera.position.distanceTo(this.playerKart.group.position);
      this.sceneManager.setCinemaParams(0, focusDist, this.photoBokeh);
      return;
    }
    this.track.update(dt, this.elapsedTime);

    if (!this.pauseController.isPaused()) {
      this.countdownElapsed += Math.min(Math.max(rawDt, 0.0001), 0.25);
      const stage = Math.floor(this.countdownElapsed / COUNTDOWN_STEP_SECONDS);

      if (stage !== this.countdownStage) {
        this.countdownStage = stage;
        if (stage === 0) {
          this.track.setStartLightStage('red');
          this.ui.showCountdown('3', '#E53935');
          this.sound.playCountdownBeep(false);
          this.sound.playClip(
            'countdown_ready',
            'Welcome to the Numberblock Rally! Ready, steady, three!',
            'announcer',
            'high'
          );
        } else if (stage === 1) {
          this.track.setStartLightStage('amber');
          this.ui.showCountdown('2', '#FB8C00');
          this.sound.playCountdownBeep(false);
        } else if (stage === 2) {
          this.track.setStartLightStage('amber');
          this.ui.showCountdown('1', '#FDD835');
          this.sound.playCountdownBeep(false);
        } else if (stage >= 3) {
          this.track.setStartLightStage('green');
          this.ui.showCountdown('GO!', '#43A047');
          this.sound.playCountdownBeep(true);
          this.sound.playClip(
            'countdown_go',
            'GO! Pedal power!',
            'announcer',
            'high'
          );
          this.screen = 'playing';
          this.ui.setScreen('playing');
          this.desktopHud?.setVisible(true);
          this.applyNightLightsToAllKarts();
          this.countdownHideTimer = COUNTDOWN_STEP_SECONDS;
          if (
            this.settings.racerAbilities &&
            (this.currentNumber === 10 || this.currentNumber === 18)
          ) {
            this.boostTimer = this.currentNumber === 10 ? 2.6 : 2.2;
            this.abilityFlashTimer = 1.8;
            this.abilityStatusText = 'ROCKET BLAST-OFF!';
            this.sound.playBoost();
            this.particles.emitDramaShockwave(
              this.playerKart.group.position,
              NUMBERBLOCK_SPECS[this.currentNumber].primaryColor
            );
          } else {
            this.boostTimer = 0.85;
          }
          // Give starting-grid AI smooth launch parity so the pack peels off cleanly together!
          const speedPreset = CAR_SPEED_PRESETS[this.settings.carSpeed];
          const launchBase =
            this.mode === 'count-cruise' ? speedPreset.cruiseSpeed : speedPreset.rallySpeed;
          for (const ai of this.aiRacers) {
            ai.currentSpeed = Math.max(ai.currentSpeed, launchBase * 0.88);
          }
          if (
            this.settings.racerAbilities &&
            (this.currentNumber === 10 || this.currentNumber === 18)
          ) {
            this.setCommentary(
              this.currentNumber === 10
                ? 'Ten! Rocket Blast-Off!'
                : 'Eighteen! Ray-Rider Rocket Blast-Off!'
            );
          } else if (this.mode === 'count-cruise' && this.settings.countArchBehavior === 'keep') {
            this.setCommentary('Count through the arches — bump +1 friends to grow!');
          } else if (this.mode === 'rebuild-rally') {
            this.setCommentary('Dodge rocks! Rebuild lost blocks at the arches!');
          } else {
            this.setCommentary('Look at them zoom down Mount Numberland!');
          }
        }
      }
    }

    if (!this.physicsRaceReady && VehiclePhysicsWorld.isReady()) {
      this.initPhysicsForActiveRace();
    }

    if (this.physicsRaceReady && !this.pauseController.isPaused()) {
      this.physicsWorld.updateKartDrive('player', {
        targetSpeed: 0,
        desiredLaneX: this.playerLane,
        steerInput: 0,
        isDrifting: false,
        isInMud: false,
        isJumping: false,
        trackSample: this.track.sampleAt(this.playerS),
        lockToGrid: true,
        gridS: this.playerS,
      });
      for (const ai of this.aiRacers) {
        this.physicsWorld.updateKartDrive(ai.physicsId, {
          targetSpeed: 0,
          desiredLaneX: ai.laneX,
          steerInput: 0,
          isDrifting: false,
          isInMud: false,
          isJumping: false,
          trackSample: this.track.sampleAt(ai.s),
          lockToGrid: true,
          gridS: ai.s,
        });
      }
      this.physicsWorld.step(dt, this.track);

      const pPose = this.physicsWorld.getKartPose(
        'player',
        this.playerS,
        this.track,
        this.tempPlayerPose
      );
      if (pPose) {
        this.playerKart.group.position.copy(pPose.position);
        this.playerKart.group.quaternion.copy(pPose.quaternion);
        this.playerKart.group.userData.suspensionTelemetry = pPose.telemetry;
      }
      for (const ai of this.aiRacers) {
        const aPose = this.physicsWorld.getKartPose(
          ai.physicsId,
          ai.s,
          this.track,
          this.tempAiPose
        );
        if (aPose) {
          ai.kart.group.position.copy(aPose.position);
          ai.kart.group.quaternion.copy(aPose.quaternion);
          ai.kart.group.userData.suspensionTelemetry = aPose.telemetry;
        }
      }
    } else {
      this.playerKart.group.userData.suspensionTelemetry = this.neutralTelemetry;
      for (const ai of this.aiRacers) {
        ai.kart.group.userData.suspensionTelemetry = this.neutralTelemetry;
      }
    }

    this.playerKart.setShieldActive(
      this.settings.racerAbilities && this.shieldReady,
      this.elapsedTime
    );
    this.playerKart.update(dt, this.elapsedTime, 1.2, 0, false, 'idle', 0);
    for (const ai of this.aiRacers) {
      ai.kart.update(dt, this.elapsedTime + ai.phase, 1.2, 0, false, 'idle', 0);
    }

    const sample = this.track.sampleAt(this.playerS);
    if (this.mode === 'rally-math' || this.mode === 'times-share') {
      // Authentic Formula 1 rear grid view looking straight down all 9 staggered rivals & the 3-lamp start gantry!
      this.sceneManager.setCameraFollow(
        this.playerKart.group.position,
        sample.tangent,
        dt,
        0.12,
        false
      );
    } else {
      const sweepProgress = Math.min(1, this.countdownElapsed / (COUNTDOWN_STEP_SECONDS * 3));
      this.sceneManager.setCameraCinematicStart(
        this.playerKart.group.position,
        sample.tangent,
        sweepProgress,
        dt
      );
    }
    this.sceneManager.updateEnvironment(dt, this.elapsedTime, this.playerKart.group.position);
    this.ultraWorld?.update(dt, this.elapsedTime, this.sceneManager.camera.position);
  }

  private updatePlaying(dt: number, gp: GamepadSnapshot): void {
    if (this.mode === 'explore') {
      this.updateExplorePlaying(dt, gp);
      return;
    }

    // Cinematic Photo Mode: freeze simulation cleanly, orbit freely with custom FOV & Bokeh DoF!
    if (this.isPhotoMode) {
      this.photoControls?.update();
      const focusDist = this.sceneManager.camera.position.distanceTo(this.playerKart.group.position);
      this.sceneManager.setCinemaParams(0, focusDist, this.photoBokeh);
      this.sceneManager.updateEnvironment(dt, this.elapsedTime, this.playerKart.group.position);
      return;
    }

    if (this.countdownHideTimer > 0) {
      this.countdownHideTimer -= dt;
      if (this.countdownHideTimer <= 0) {
        this.ui.hideCountdown();
      }
    }

    if (this.pauseController.isPaused()) {
      this.track.update(dt, this.elapsedTime);
      this.sound.updateKartMotion(0, false, false);
      this.sceneManager.updateEnvironment(dt, this.elapsedTime, this.playerKart.group.position);
      return;
    }

    // Neon's Choreographed Bullet-Time Math Drama Director (or fallback light slow-mo)
    let simDt = dt;
    if (this.activeDrama) {
      simDt = this.stepActiveDrama(dt);
    } else if (this.slowMoTimer > 0) {
      this.slowMoTimer = Math.max(0, this.slowMoTimer - dt);
      simDt = dt * 0.28;
    }

    this.track.update(simDt, this.elapsedTime);

    // Update timers
    if (this.boostTimer > 0) this.boostTimer = Math.max(0, this.boostTimer - simDt);
    if (this.slipstreamBoostTimer > 0) {
      this.slipstreamBoostTimer = Math.max(0, this.slipstreamBoostTimer - simDt);
    }
    if (this.bumpAnimTimer > 0) this.bumpAnimTimer = Math.max(0, this.bumpAnimTimer - simDt);
    if (this.bumpSlowTimer > 0) this.bumpSlowTimer = Math.max(0, this.bumpSlowTimer - simDt);
    if (this.sneezeAnimTimer > 0) this.sneezeAnimTimer = Math.max(0, this.sneezeAnimTimer - simDt);
    if (this.mudSlowTimer > 0) this.mudSlowTimer = Math.max(0, this.mudSlowTimer - simDt);
    if (this.abilityFlashTimer > 0) {
      this.abilityFlashTimer = Math.max(0, this.abilityFlashTimer - simDt);
    }
    if (this.settings.racerAbilities && !this.activeDrama) {
      this.activePowerCharge = Math.min(1, this.activePowerCharge + 0.065 * simDt);
    }

    // Active 20-Car Ability Timers (Rainbow Shield recharge, Lucky Dice Roll, Ah-CHOO Jet)
    if (this.settings.racerAbilities && !this.activeDrama) {
      if (this.currentNumber === 7 || this.currentNumber === 17) {
        if (!this.shieldReady) {
          this.shieldRechargeTimer -= simDt;
          if (this.shieldRechargeTimer <= 0) {
            this.shieldReady = true;
            this.shieldRechargeTimer = 0;
            this.abilityFlashTimer = 1.4;
            this.abilityStatusText = 'SHIELD READY!';
          }
        }
      } else if (this.currentNumber === 6) {
        this.abilityCooldownTimer -= simDt;
        if (this.abilityCooldownTimer <= 0) {
          this.abilityCooldownTimer = 12.0;
          const roll = Math.floor(Math.random() * 6) + 1;
          if (roll >= 4) {
            this.grantBoost(1.8);
            this.sound.playBoost();
            this.setCommentary(`Lucky Roll ${roll}! Dice Turbo!`);
          } else {
            this.boostCharge = Math.min(1, this.boostCharge + 0.35);
            this.sound.playBlobPickup();
            this.setCommentary(`Lucky Roll ${roll}! Bonus Turbo Charge!`);
          }
          this.abilityFlashTimer = 1.8;
          this.abilityStatusText = 'LUCKY ROLL!';
          this.particles.emitMathMagic(this.playerKart.group.position, '#7E57C2', 18);
        }
      } else if (this.currentNumber === 9) {
        this.abilityCooldownTimer -= simDt;
        if (this.abilityCooldownTimer <= 0) {
          this.abilityCooldownTimer = 14.0;
          this.sound.playSneeze();
          this.sneezeAnimTimer = 0.7;
          this.particles.emitDust(this.playerKart.group.position, 10);
          this.particles.emitMathMagic(this.playerKart.group.position, '#ECEFF1', 14);
          this.grantBoost(1.9);
          this.sound.playBoost();
          this.abilityFlashTimer = 1.8;
          this.abilityStatusText = 'AH-CHOO JET!';
          this.setCommentary('Ah-CHOO! Safe Sneeze Jet Turbo!');
        }
      }
    }
    this.playerKart.setShieldActive(
      this.settings.racerAbilities && this.shieldReady,
      this.elapsedTime
    );

    // Combine keyboard, touch & Gamepad input (B7: includes touch drift button!)
    const left = this.keyboardInput.left || this.touchInput.left;
    const right = this.keyboardInput.right || this.touchInput.right;
    const jumpDown = this.keyboardInput.jump || this.touchInput.jump;
    const boostDown = this.keyboardInput.boost || this.touchInput.boost;
    const manualDriftHeld = Boolean(
      this.keyboardInput.drift || this.touchInput.drift || gp.driftHeld
    );
    const powerDown = Boolean(this.keyboardInput.power || this.touchInput.power);
    const manualSteer = THREE.MathUtils.clamp(
      (left ? -1 : 0) +
        (right ? 1 : 0) +
        this.keyboardInput.steerAnalog +
        this.touchInput.steerAnalog +
        gp.steerAnalog,
      -1,
      1
    );

    const jumpJustPressed = (jumpDown && !this.prevJumpPressed) || gp.jumpPressed;
    const boostJustPressed = (boostDown && !this.prevBoostPressed) || gp.boostPressed;
    const powerJustPressed = (powerDown && !this.prevPowerPressed) || gp.powerPressed;
    this.prevJumpPressed = jumpDown;
    this.prevBoostPressed = boostDown;
    this.prevPowerPressed = powerDown;

    if (this.rampLaunchGraceTimer > 0) {
      this.rampLaunchGraceTimer = Math.max(0, this.rampLaunchGraceTimer - simDt);
    }

    // Mid-air Ramp Trick! Pressing Jump/Trick while airborne off a ramp scores a celebratory landing turbo!
    if (
      this.launchedFromRamp &&
      !this.airTrickAwarded &&
      this.wasAirborne &&
      this.playerY > 0.65 &&
      (jumpJustPressed || Boolean(this.keyboardInput.trick))
    ) {
      this.airTrickAwarded = true;
      this.playerKart.triggerHappyHop();
      this.sound.playCombineMagic();
      this.gamepad.playHapticPreset('drift-tier');
      this.particles.emitConfetti(this.playerKart.group.position, 22);
      this.setCommentary('SUPER AIR TRICK! Landing Turbo Ready!');
    }

    if (powerJustPressed) {
      this.triggerActivePower();
    }

    // Look up CAR_SPEED_PRESETS dynamically every frame so Parent Settings apply immediately
    const speedPreset = CAR_SPEED_PRESETS[this.settings.carSpeed];
    const spec = NUMBERBLOCK_SPECS[this.currentNumber];
    const baseCruise =
      this.mode === 'count-cruise' ? speedPreset.cruiseSpeed : speedPreset.rallySpeed;
    const speedStat = this.settings.racerAbilities ? spec.baseSpeed : 1.05;
    let targetSpeed = baseCruise * speedStat;

    // Universal Slipstream Drafting in competitive Rally modes (+18% slingshot, +26% & instant for Numberblock 1!)
    if (
      !this.activeDrama &&
      (this.mode === 'rally-math' || this.mode === 'times-share')
    ) {
      let draftingAi: AiRacer | null = null;
      for (const ai of this.aiRacers) {
        if (!ai.countsInStandings) continue;
        const ds = ai.s - this.playerS;
        if (ds >= 4.0 && ds <= 18.5 && Math.abs(ai.laneX - this.playerLane) < 3.2) {
          draftingAi = ai;
          break;
        }
      }

      if (draftingAi) {
        this.isSlipstreaming = true;
        const isOnePocket = this.settings.racerAbilities && this.currentNumber === 1;
        this.slipstreamCharge = isOnePocket
          ? 1.0
          : Math.min(1, this.slipstreamCharge + simDt / 0.85);

        this.slipstreamEmitTimer += simDt;
        if (this.slipstreamEmitTimer >= 0.055) {
          this.slipstreamEmitTimer = 0;
          const slipSample = this.track.sampleAt(this.playerS);
          this.tempSlipPos
            .copy(this.playerKart.group.position)
            .addScaledVector(slipSample.tangent, 1.45)
            .addScaledVector(slipSample.up, 0.55);
          this.particles.emitSlipstream(
            this.tempSlipPos,
            slipSample.tangent,
            spec.primaryColor
          );
        }

        if (this.slipstreamCharge >= 1.0) {
          this.slipstreamCharge = 0;
          this.slipstreamBoostTimer = 1.6;
          this.activePowerCharge = Math.min(1, this.activePowerCharge + 0.18);
          this.sound.playBoost();
          this.gamepad.rumble(0.35, 0.25, 130);
          this.abilityFlashTimer = 1.6;
          this.abilityStatusText = 'SLIPSTREAM!';
          this.particles.emitDramaShockwave(this.playerKart.group.position, '#00E5FF');
          this.setCommentary(
            isOnePocket
              ? 'One! Pocket Slipstream Surge!'
              : 'SLIPSTREAM! Overtaking Slingshot!'
          );
        }
      } else {
        this.isSlipstreaming = false;
        this.slipstreamCharge = Math.max(0, this.slipstreamCharge - simDt * 0.45);
      }
    } else {
      this.isSlipstreaming = false;
      this.slipstreamCharge = 0;
    }

    if (this.slipstreamBoostTimer > 0) {
      const slipMult =
        this.settings.racerAbilities && this.currentNumber === 1 ? 1.26 : 1.18;
      targetSpeed *= slipMult;
    }

    // 11's straightaway pace bonus
    if (
      this.settings.racerAbilities &&
      this.currentNumber === 11 &&
      Math.abs(manualSteer) < 0.25
    ) {
      targetSpeed *= 1.05;
    }

    if (!this.physicsRaceReady && VehiclePhysicsWorld.isReady()) {
      this.initPhysicsForActiveRace();
    }

    if (this.boostTimer > 0) targetSpeed += speedPreset.boostBonus;
    if (this.bumpSlowTimer > 0) targetSpeed -= baseCruise * 0.24;
    if (this.mudSlowTimer > 0) targetSpeed *= 0.82;
    targetSpeed = Math.max(9.0, targetSpeed);

    // Lateral steering (+ 1-Finger Drag-to-Steer, Drift Power-Slide & Toddler Auto-Steer Assist)
    const maxLane = this.track.roadHalfWidth - 1.9;
    let effectiveSteer = manualSteer;
    let lateralDelta = 0;

    // Fix B7: Allow manual drift EVEN WHEN autoSteerAssist is ON, plus joyful auto-drift on sharp corners!
    const trackCurvAhead = this.track.getCurvatureAt(this.playerS + 9);
    const absCurvAhead = Math.abs(trackCurvAhead);
    const isSharpCorner = absCurvAhead > 0.0021;
    const hasTouchDrag =
      this.touchInput.dragSteerX !== null && this.touchInput.dragSteerX !== undefined;
    const touchDragDir = hasTouchDrag
      ? THREE.MathUtils.clamp(
          (this.touchInput.dragSteerX! * (this.track.roadHalfWidth - 2.0) - this.playerLane) * 0.35,
          -1,
          1
        )
      : 0;
    const driftSteerSignal =
      Math.abs(manualSteer) > 0.12
        ? manualSteer
        : Math.abs(touchDragDir) > 0.12
          ? touchDragDir
          : isSharpCorner
            ? Math.sign(-trackCurvAhead) * 0.72
            : 0;

    const autoCornerDrift =
      this.settings.autoSteerAssist &&
      !manualDriftHeld &&
      Math.abs(manualSteer) <= 0.12 &&
      !hasTouchDrag &&
      isSharpCorner &&
      this.playerY <= 0.1 &&
      !this.activeDrama;

    const driftPressed = (manualDriftHeld || autoCornerDrift) && !this.activeDrama;
    const isActivelyDrifting =
      driftPressed &&
      (Math.abs(driftSteerSignal) > 0.12 || this.driftCharge > 0.02) &&
      this.playerY <= 0.12 &&
      !this.activeDrama;

    let steerMult = isActivelyDrifting ? 1.18 : 1.0;
    if (this.settings.racerAbilities) {
      if (this.currentNumber === 8 || this.currentNumber === 12) {
        steerMult *= 1.22;
      } else if (this.currentNumber === 19) {
        steerMult *= 1.28;
      } else if (this.currentNumber === 4) {
        steerMult *= 1.08;
      }
    }
    const steerRate = (12.5 + baseCruise * 0.14) * steerMult;

    let desiredLaneX: number | null = null;
    if (Math.abs(manualSteer) > 0.05 || manualDriftHeld) {
      // Manual steering or manual drift temporarily overrides Auto-Steer Assist!
      desiredLaneX = null;
      const steerToApply = Math.abs(manualSteer) > 0.05 ? manualSteer : driftSteerSignal;
      effectiveSteer = steerToApply;
      if (!this.physicsRaceReady) {
        lateralDelta = steerToApply * steerRate * simDt;
        this.playerLane = THREE.MathUtils.clamp(
          this.playerLane + lateralDelta,
          -maxLane,
          maxLane
        );
      }
    } else if (hasTouchDrag) {
      const dragHalf = Math.max(1, this.track.roadHalfWidth - 2.0);
      const targetLane = THREE.MathUtils.clamp(this.touchInput.dragSteerX!, -1, 1) * dragHalf;
      desiredLaneX = targetLane;
      const diff = targetLane - this.playerLane;
      if (!this.physicsRaceReady) {
        const dragAlpha = 1 - Math.exp(-8.5 * simDt);
        const nextLane = THREE.MathUtils.clamp(
          THREE.MathUtils.lerp(this.playerLane, targetLane, dragAlpha),
          -maxLane,
          maxLane
        );
        lateralDelta = nextLane - this.playerLane;
        this.playerLane = nextLane;
      }
      effectiveSteer = THREE.MathUtils.clamp(diff * 0.28, -1, 1);
    } else if (this.settings.autoSteerAssist && !this.wasAirborne && this.playerY <= 0.35) {
      const desiredLane = this.computeAssistTargetLane();
      desiredLaneX = desiredLane;
      const diff = desiredLane - this.playerLane;
      if (!this.physicsRaceReady) {
        const maxStep = 5.4 * simDt;
        lateralDelta = THREE.MathUtils.clamp(diff * 2.2 * simDt, -maxStep, maxStep);
        this.playerLane = THREE.MathUtils.clamp(
          this.playerLane + lateralDelta,
          -maxLane,
          maxLane
        );
      }
      effectiveSteer = autoCornerDrift
        ? driftSteerSignal
        : THREE.MathUtils.clamp(diff * 0.22, -0.55, 0.55);
    }

    const driftChargeMult = this.settings.racerAbilities
      ? this.currentNumber === 12
        ? 1.45
        : this.currentNumber === 8 || this.currentNumber === 19
          ? 1.35
          : 1.0
      : 1.0;

    // Mario Kart Hop-Drift Mini-Turbo charging (Blue -> Orange -> Rainbow Gold Ultra-Turbo!)
    const prevDriftTier = this.driftTier;
    const handleDriftRelease = (releasedTier: 0 | 1 | 2 | 3): void => {
      if (releasedTier >= 1 && !this.activeDrama) {
        const boostDur = releasedTier === 3 ? 2.6 : releasedTier === 2 ? 1.85 : 1.15;
        this.grantBoost(boostDur);
        this.activePowerCharge = Math.min(1, this.activePowerCharge + 0.22);
        this.playerKart.triggerLandingSquash(5.4 + releasedTier * 1.1);
        this.sound.playBoost();
        this.gamepad.playHapticPreset('boost');
        if (releasedTier === 3) {
          this.particles.emitDramaShockwave(this.playerKart.group.position, '#FFD54F');
          this.setCommentary('ULTRA RAINBOW DRIFT TURBO!');
        } else if (releasedTier === 2) {
          this.setCommentary('Super Orange Drift Boost!');
        } else {
          this.setCommentary('Blue Mini-Turbo!');
        }
      }
    };

    if (!this.physicsRaceReady) {
      if (isActivelyDrifting) {
        this.driftCharge = Math.min(1, this.driftCharge + (simDt / 2.1) * driftChargeMult);
        const nextTier: 0 | 1 | 2 | 3 =
          this.driftCharge >= 0.92 ? 3 : this.driftCharge >= 0.60 ? 2 : this.driftCharge >= 0.26 ? 1 : 0;
        if (nextTier > prevDriftTier) {
          this.driftTier = nextTier;
          this.sound.playDriftTierChime(nextTier as 1 | 2 | 3);
          this.gamepad.playHapticPreset('drift-tier');
        }
      } else if (this.driftCharge > 0) {
        handleDriftRelease(this.driftTier);
        this.driftCharge = 0;
        this.driftTier = 0;
        this.driftSparkTimer = 0;
      }
    }

    // Jump & Turbo Boost trigger
    if (jumpJustPressed || boostJustPressed) {
      this.tryJump(jumpJustPressed);
    }

    let isAirborne = false;
    const physicsCollidedAiIds = new Set<string>();

    const triggerLandingPayoff = (landPos: THREE.Vector3, impactSpeed: number): void => {
      const clampedImpact = Math.max(4.0, impactSpeed);
      this.playerKart.triggerLandingSquash(clampedImpact);
      this.particles.emitDust(landPos, 6);
      if (this.launchedFromRamp || clampedImpact >= 6.8) {
        this.sceneManager.triggerCameraShake(0.24, 0.25);
        this.gamepad.playHapticPreset('landing');
        if (this.airTrickAwarded) {
          this.grantBoost(1.65);
          this.sound.playBoost();
          this.particles.emitMathMagic(landPos, '#FFD54F', 20);
          this.setCommentary('AIR TRICK LANDING TURBO!');
        }
        if (
          this.launchedFromRamp &&
          this.settings.racerAbilities &&
          (this.currentNumber === 2 ||
            this.currentNumber === 13 ||
            this.currentNumber === 14)
        ) {
          const landTurbo = this.currentNumber === 14 ? 2.4 : 1.5;
          this.grantBoost(landTurbo);
          this.sound.playBoost();
          this.abilityFlashTimer = 1.6;
          this.abilityStatusText =
            this.currentNumber === 14 ? 'SKATE LANDING TURBO!' : 'AIR LANDING TURBO!';
        }
      }
      this.launchedFromRamp = false;
      this.airTrickAwarded = false;
      this.rampLaunchGraceTimer = 0;
    };

    if (this.physicsRaceReady) {
      const playerSample = this.track.sampleAt(this.playerS);
      const isAirAce =
        this.settings.racerAbilities &&
        (this.currentNumber === 2 || this.currentNumber === 13 || this.currentNumber === 14);
      this.physicsWorld.updateKartDrive('player', {
        targetSpeed,
        desiredLaneX,
        steerInput: (Math.abs(manualSteer) > 0.05 ? manualSteer : driftSteerSignal) * steerMult,
        isDrifting: isActivelyDrifting,
        driftPressed,
        driftChargeMult,
        isInMud: this.mudSlowTimer > 0,
        isJumping: false,
        jumpHeld: jumpDown,
        jumpJustPressed,
        jumpImpulse: isAirAce ? 16.4 : 13.8,
        trackSample: playerSample,
        lockToGrid: false,
      });

      this.stepAiRacers(simDt, baseCruise, true);

      const stepRes = this.physicsWorld.step(simDt, this.track);
      const prevPlayerS = this.playerS;
      const prevPlayerLane = this.playerLane;

      // Sync committed Hop-Drift state from Rapier VehiclePhysicsWorld!
      const physDrift = this.physicsWorld.getKartDriftState('player');
      if (physDrift) {
        if (physDrift.isDrifting) {
          this.driftCharge = physDrift.charge;
          if (physDrift.tier > prevDriftTier && physDrift.tier >= 1) {
            this.sound.playDriftTierChime(physDrift.tier as 1 | 2 | 3);
            this.gamepad.playHapticPreset('drift-tier');
          }
          this.driftTier = physDrift.tier;
        } else {
          const releasedTier = this.physicsWorld.consumeDriftRelease('player');
          if (releasedTier >= 1) {
            handleDriftRelease(releasedTier);
          } else if (prevDriftTier >= 1 && !driftPressed) {
            handleDriftRelease(prevDriftTier);
          }
          this.driftCharge = 0;
          this.driftTier = 0;
          this.driftSparkTimer = 0;
        }
      }

      const pPose = this.physicsWorld.getKartPose(
        'player',
        this.playerS,
        this.track,
        this.tempPlayerPose
      );
      if (pPose) {
        this.playerS = pPose.s;
        this.playerLane = pPose.laneX;
        this.playerY = Math.max(0, pPose.groundClearance);
        this.playerVy = pPose.velocity.y;
        this.playerSpeed = Math.max(0, pPose.forwardSpeed);
        this.playerLateralSlip = pPose.telemetry.lateralSlip;

        this.playerKart.group.position.copy(pPose.position);
        this.playerKart.group.quaternion.copy(pPose.quaternion);
        this.playerKart.group.userData.suspensionTelemetry = pPose.telemetry;

        lateralDelta = this.playerLane - prevPlayerLane;
        void prevPlayerS;

        // Fix B8: Consume substep-latched justLanded + lastLandingSpeed reliably at 30, 60, and 120 Hz!
        if (pPose.justLanded) {
          triggerLandingPayoff(pPose.position, pPose.lastLandingSpeed ?? Math.abs(this.playerVy));
        } else if (pPose.isGrounded && this.rampLaunchGraceTimer <= 0) {
          this.launchedFromRamp = false;
          this.airTrickAwarded = false;
        }

        isAirborne = !pPose.isGrounded || this.playerY > 0.08;
        this.wasAirborne = isAirborne;
      }

      for (const ai of this.aiRacers) {
        const aPose = this.physicsWorld.getKartPose(
          ai.physicsId,
          ai.s,
          this.track,
          this.tempAiPose
        );
        if (aPose) {
          ai.s = aPose.s;
          ai.laneX = aPose.laneX;
          ai.yOffset = Math.max(0, aPose.groundClearance);
          ai.vy = aPose.velocity.y;
          ai.currentSpeed = Math.max(0, aPose.forwardSpeed);
          ai.kart.group.position.copy(aPose.position);
          ai.kart.group.quaternion.copy(aPose.quaternion);
          ai.kart.group.userData.suspensionTelemetry = aPose.telemetry;
          if (aPose.justLanded && (aPose.lastLandingSpeed ?? 0) > 4.5) {
            ai.kart.triggerLandingSquash(aPose.lastLandingSpeed ?? 6.0);
          }
        }
      }

      for (const [idA, idB] of stepRes.kartCollisions) {
        const aiId = idA === 'player' ? idB : idB === 'player' ? idA : null;
        if (aiId) {
          physicsCollidedAiIds.add(aiId);
          const ai = this.aiRacers.find((r) => r.physicsId === aiId);
          if (ai) {
            const smp = this.track.sampleAt(this.playerS);
            const pushSign = ai.laneX >= this.playerLane ? 1 : -1;
            this.tempBumpVec
              .copy(smp.right)
              .multiplyScalar(pushSign * 4.2)
              .addScaledVector(smp.tangent, 2.5);
            this.tempBumpVec.y = 2.6;
            this.physicsWorld.applyBumpImpulse(ai.physicsId, this.tempBumpVec, pushSign * 0.45);
            this.tempBumpVec
              .copy(smp.right)
              .multiplyScalar(-pushSign * 2.2)
              .addScaledVector(smp.tangent, -1.2);
            this.tempBumpVec.y = 0.8;
            this.physicsWorld.applyBumpImpulse('player', this.tempBumpVec, -pushSign * 0.2);
          }
        }
      }

      this.syncPhysicsDebris();
    } else {
      const accelAlpha = 1 - Math.exp(-5.5 * simDt);
      this.playerSpeed = THREE.MathUtils.lerp(this.playerSpeed, targetSpeed, accelAlpha);
      this.playerS += this.playerSpeed * simDt;
      this.playerLateralSlip = Math.abs(effectiveSteer) > 0.35 ? 0.45 : 0;

      // Vertical jump physics fallback
      const prevVy = this.playerVy;
      this.playerVy -= 30.0 * simDt;
      this.playerY += this.playerVy * simDt;
      if (this.playerY <= 0) {
        if (this.wasAirborne && prevVy < -3) {
          const landPos = this.track.getWorldPosition(
            this.playerS,
            this.playerLane / this.track.roadHalfWidth,
            0.1
          );
          triggerLandingPayoff(landPos, Math.abs(prevVy));
        } else if (this.rampLaunchGraceTimer <= 0) {
          this.launchedFromRamp = false;
          this.airTrickAwarded = false;
        }
        this.playerY = 0;
        this.playerVy = 0;
      }
      isAirborne = this.playerY > 0.08;
      this.wasAirborne = isAirborne;

      // Position and orient player kart (with expressive 18..32 deg drift yaw!)
      const driftYawExtra = isActivelyDrifting
        ? Math.sign(driftSteerSignal || 1) * 0.38
        : 0;
      const yawOffset =
        Math.atan2(lateralDelta / Math.max(simDt, 0.001), Math.max(this.playerSpeed, 10)) +
        driftYawExtra;
      this.placeKartOnTrack(
        this.playerKart,
        this.playerS,
        this.playerLane,
        this.playerY,
        yawOffset
      );
      this.playerKart.group.userData.suspensionTelemetry = this.neutralTelemetry;
    }

    // Emit drift sparks for active drift tiers (1: Blue, 2: Orange, 3: Rainbow Gold!)
    if (this.driftTier >= 1 && !isAirborne && !this.activeDrama) {
      this.driftSparkTimer += simDt;
      if (this.driftSparkTimer >= 0.055) {
        this.driftSparkTimer = 0;
        const sparkSample = this.track.sampleAt(this.playerS);
        this.tempTailPos
          .copy(this.playerKart.group.position)
          .addScaledVector(sparkSample.tangent, -1.05);
        this.tempTailPos.y += 0.22;
        this.particles.emitDriftSparks(this.tempTailPos, this.driftTier as 1 | 2 | 3);
      }
    }

    // Physical cornering sparks when lateral tire slip is high on Switchback GP bends
    if (
      !isActivelyDrifting &&
      this.playerLateralSlip > 0.46 &&
      !isAirborne &&
      !this.activeDrama
    ) {
      this.driftSparkTimer += simDt;
      if (this.driftSparkTimer >= 0.075) {
        this.driftSparkTimer = 0;
        const sparkSample = this.track.sampleAt(this.playerS);
        const sparkPos = this.playerKart.group.position
          .clone()
          .addScaledVector(sparkSample.tangent, -1.0);
        sparkPos.y += 0.2;
        this.particles.emitDriftSparks(sparkPos, 1);
      }
    }

    // Note: in RallyKartRig, positive steerAngle visually turns wheels/lean toward +X (left),
    // while positive effectiveSteer moves along +sample.right (screen-right, -X). Pass -effectiveSteer!
    const isBoostActive = this.boostTimer > 0 || this.slipstreamBoostTimer > 0;
    const isSlidingOrHardTurn =
      (Math.abs(effectiveSteer) > 0.35 ||
        this.playerLateralSlip > 0.34 ||
        isActivelyDrifting) &&
      !isAirborne &&
      !this.activeDrama;

    let animState: NumberblockAnimState = 'racing';
    if (this.sneezeAnimTimer > 0) animState = 'sneeze';
    else if (this.bumpAnimTimer > 0) animState = 'bump';
    else if (isAirborne) animState = 'airborne';
    else if (isBoostActive) animState = 'boost';
    else if (isSlidingOrHardTurn) animState = 'drift';

    this.playerKart.update(
      simDt,
      this.elapsedTime,
      this.playerSpeed,
      -effectiveSteer * 0.65,
      isAirborne,
      animState,
      this.playerY
    );

    // Emit glowing boost trail every ~0.06s while boosting, and wheel dust on the road
    if (isBoostActive) {
      this.boostTrailTimer += simDt;
      if (this.boostTrailTimer >= 0.06) {
        this.boostTrailTimer = 0;
        const boostSample = this.track.sampleAt(this.playerS);
        this.tempTailPos
          .copy(this.playerKart.group.position)
          .addScaledVector(boostSample.tangent, -1.25);
        this.tempTailPos.y += 0.42;
        this.particles.emitBoostTrail(this.tempTailPos, spec.primaryColor);
      }
    } else {
      this.boostTrailTimer = 0;
      this.dustEmitTimer += simDt;
      if (this.dustEmitTimer >= 0.16 && !isAirborne) {
        this.dustEmitTimer = 0;
        this.particles.emitDust(this.playerKart.group.position, 2);
      }
    }

    // Wet-road rear-tire water spray during sunshower weather or sunset wet sheen
    if (
      (this.settings.weather === 'sunshower' || this.settings.atmosphereTheme === 'sunset') &&
      !isAirborne &&
      this.playerSpeed > 6.0 &&
      !this.activeDrama
    ) {
      this.waterSprayTimer += simDt;
      if (this.waterSprayTimer >= 0.075) {
        this.waterSprayTimer = 0;
        const spraySample = this.track.sampleAt(this.playerS);
        const halfTrack = this.playerKart.getRearWheelTrackHalfWidth();
        for (const side of [-1, 1]) {
          this.tempSprayPos
            .copy(this.playerKart.group.position)
            .addScaledVector(spraySample.tangent, -1.15)
            .addScaledVector(spraySample.right, side * halfTrack)
            .addScaledVector(spraySample.up, 0.14);
          this.particles.emitWaterSpray(this.tempSprayPos, 3);
        }
      }
    } else {
      this.waterSprayTimer = 0;
    }

    const trackSpan = Math.max(1, this.track.length - 56);
    const trackProgress = THREE.MathUtils.clamp((this.playerS - 14) / trackSpan, 0, 1);

    // Check pickups, gates, rocks, ramps, Double-Dipper, multiply/divide, mud & story beats
    if (!this.activeDrama) {
      this.evaluateTrackInteractions(trackProgress, simDt);
      this.evaluateDestructibleCones();
    }

    // Update AI rivals via consolidated AI system & check bump addition (A + B = C)
    if (!this.physicsRaceReady) {
      this.stepAiRacers(simDt, baseCruise, false);
    } else {
      for (const ai of this.aiRacers) {
        const steerVisual = THREE.MathUtils.clamp(
          (ai.targetLaneX - ai.laneX) * -0.1,
          -0.45,
          0.45
        );
        const aiAnimState: NumberblockAnimState =
          ai.yOffset > 0.25
            ? 'airborne'
            : ai.boostTimer > 0
              ? 'boost'
              : ai.isDrifting || Math.abs(steerVisual) > 0.28
                ? 'drift'
                : 'racing';
        ai.kart.update(
          simDt,
          this.elapsedTime + ai.phase,
          ai.currentSpeed,
          steerVisual,
          ai.yOffset > 0.1,
          aiAnimState,
          ai.yOffset
        );
      }
    }
    if (!this.activeDrama) {
      for (const ai of this.aiRacers) {
        const relS = ai.s - this.playerS;
        const prevRelS = this.lastAiRelS.get(ai.physicsId);
        this.lastAiRelS.set(ai.physicsId, relS);
        if (
          prevRelS !== undefined &&
          prevRelS * relS <= 0 &&
          Math.abs(ai.laneX - this.playerLane) < 7.2
        ) {
          const relSpeed = Math.abs(this.playerSpeed - ai.currentSpeed);
          if (relSpeed > 3.2) {
            const pan = THREE.MathUtils.clamp((ai.laneX - this.playerLane) / 5.0, -0.9, 0.9);
            const intensity = THREE.MathUtils.clamp(relSpeed / 14, 0.45, 1.2);
            this.sound.playPassByWhoosh(pan, intensity);
          }
        }
      }
      this.evaluateAiBumpAddition(physicsCollidedAiIds);
    }

    // 11's Striker Overtake Sprint & Top-3 Crowd Cheer on overtakes
    const currentRacePos = this.computeRacePosition();
    if (
      !this.activeDrama &&
      (this.mode === 'rally-math' || this.mode === 'times-share') &&
      currentRacePos < this.prevRacePosition
    ) {
      if (currentRacePos <= 3 && this.elapsedTime - this.lastCrowdCheerTime >= 5.0) {
        this.lastCrowdCheerTime = this.elapsedTime;
        this.sound.playCrowdCheer();
      }
      if (this.settings.racerAbilities && this.currentNumber === 11) {
        this.grantBoost(1.4);
        this.sound.playBoost();
        this.abilityFlashTimer = 1.7;
        this.abilityStatusText = 'STRIKER PASS!';
        this.setCommentary('Eleven! Striker Pass Sprint!');
        this.particles.emitMathMagic(this.playerKart.group.position, '#FF7043', 18);
      }
    }
    this.prevRacePosition = currentRacePos;

    // Periodic ambient commentary refresh
    this.commentaryTimer += dt;
    if (this.commentaryTimer > 11.5 && !this.activeDrama) {
      this.commentaryTimer = 0;
      this.commentaryIndex = (this.commentaryIndex + 1) % EPISODE_COMMENTARY_LINES.length;
      this.setCommentary(EPISODE_COMMENTARY_LINES[this.commentaryIndex]);
    }

    // Camera follow (or Neon's Bullet-Time Drama Camera Director!) & live pedal-kart audio
    const sample = this.track.sampleAt(this.playerS);
    this.tireTrails.update(
      simDt,
      this.playerKart.group.position,
      sample.right,
      sample.up,
      sample.tangent,
      this.playerKart.getRearWheelTrackHalfWidth(),
      !isAirborne,
      isBoostActive && !this.activeDrama,
      isSlidingOrHardTurn,
      spec.primaryColor,
      this.driftTier
    );
    if (this.dramaFlights.length > 0) {
      this.updateDramaFlights(dt, this.playerKart.group.position, sample.right, sample.tangent);
    }
    const speedRatio = THREE.MathUtils.clamp(
      (this.playerSpeed - 10) / 24 + (isBoostActive ? 0.28 : 0),
      0,
      1.25
    );
    const effectiveLateralSlip = isActivelyDrifting
      ? Math.max(0.65, this.playerLateralSlip)
      : this.playerLateralSlip;
    const raceSurface: SurfaceType =
      this.mudSlowTimer > 0
        ? 'mud'
        : this.settings.weather === 'sunshower'
          ? 'water'
          : Math.abs(this.playerLane) > this.track.roadHalfWidth - 1.3
            ? 'grass'
            : 'asphalt';
    this.activeSurfaceType = raceSurface;
    this.sound.updateKartMotion(
      this.activeDrama ? speedRatio * 0.25 : speedRatio,
      this.playerY > 0.15,
      isBoostActive && !this.activeDrama,
      this.activeDrama ? 0 : effectiveLateralSlip,
      raceSurface
    );
    // Spatial 3D audio for nearest rival karts
    if (!this.activeDrama && this.aiRacers.length > 0) {
      const lp = this.playerKart.group.position;
      this.spatialListenerPos.x = lp.x;
      this.spatialListenerPos.y = lp.y + 1.0;
      this.spatialListenerPos.z = lp.z;
      this.spatialListenerFwd.x = sample.tangent.x;
      this.spatialListenerFwd.y = sample.tangent.y;
      this.spatialListenerFwd.z = sample.tangent.z;
      let count = 0;
      const limit = Math.min(this.aiRacers.length, this.spatialSourcesBuf.length);
      for (let i = 0; i < limit; i++) {
        const ai = this.aiRacers[i];
        const slot = this.spatialSourcesBuf[count++];
        slot.id = ai.physicsId;
        slot.kind = 'rival-kart';
        slot.position.x = ai.kart.group.position.x;
        slot.position.y = ai.kart.group.position.y + 0.8;
        slot.position.z = ai.kart.group.position.z;
        slot.intensity = THREE.MathUtils.clamp(ai.currentSpeed / 24, 0, 1.2);
        slot.pitchFactor = 0.85 + (ai.id % 6) * 0.08;
      }
      this.sound.updateSpatialSources(
        this.spatialListenerPos,
        this.spatialListenerFwd,
        this.spatialSourcesBuf.slice(0, count)
      );
    }
    this.sound.setBoostIntensity(isBoostActive && !this.activeDrama);
    this.sound.setFinalStretch(trackProgress > 0.78);

    if (this.activeDrama) {
      const dramaProgress = THREE.MathUtils.clamp(
        this.activeDrama.elapsed / this.activeDrama.duration,
        0,
        1
      );
      this.sceneManager.setCameraDramaFocus(
        this.playerKart.group.position,
        sample.tangent,
        dramaProgress,
        dt,
        this.activeDrama.sideSign
      );
    } else {
      const lookAheadSample = this.track.sampleAt(this.playerS + 14);
      this.tempCamTangent
        .copy(sample.tangent)
        .lerp(lookAheadSample.tangent, 0.35)
        .normalize();
      this.sceneManager.setCameraFollow(
        this.playerKart.group.position,
        this.tempCamTangent,
        dt,
        speedRatio,
        isAirborne,
        sample.up,
        trackCurvAhead
      );
    }
    this.sceneManager.updateEnvironment(dt, this.elapsedTime, this.playerKart.group.position);
    this.ultraWorld?.update(simDt, this.elapsedTime, this.sceneManager.camera.position);

    // Smooth Desktop Cinema post-FX: boost peripheral speed blur + Bullet-Time Bokeh DoF
    const targetBoostFx = isBoostActive && !this.activeDrama ? 1.0 : 0.0;
    const targetBokehFx = this.activeDrama ? 0.55 : 0.0;
    const fxLerp = 1 - Math.exp(-7 * dt);
    this.boostVisualFactor = THREE.MathUtils.lerp(this.boostVisualFactor, targetBoostFx, fxLerp);
    this.bokehVisualFactor = THREE.MathUtils.lerp(this.bokehVisualFactor, targetBokehFx, fxLerp);
    const focusDist = this.sceneManager.camera.position.distanceTo(this.playerKart.group.position);
    this.sceneManager.setCinemaParams(this.boostVisualFactor, focusDist, this.bokehVisualFactor);

    // Check normalized Pit-Stop midpoint quiz (or smooth Drive-Through Answer Gate when enabled!)
    // Skip random midpoint Pit-Stop quiz in Rebuild Rally (Rebuild Arches are the checkpoints!)
    if (this.settings.pitStopQuizzes && this.mode !== 'rebuild-rally' && !this.activeDrama) {
      const triggerCheckpoint = (slotNum: 1 | 2): boolean => {
        if (this.settings.driveThroughQuizzes) {
          this.spawnDriveThroughAnswerGate(slotNum);
          return false;
        }
        this.triggerPitStopChallenge();
        return true;
      };
      if (this.pitStopCountTriggered === 0 && trackProgress >= 0.44 && trackProgress < 0.56) {
        this.pitStopCountTriggered = 1;
        if (triggerCheckpoint(1)) return;
      }
      if (
        this.settings.raceLength === 'long' &&
        !this.pitStopSecondTriggered &&
        this.pitStopCountTriggered === 1 &&
        trackProgress >= 0.76 &&
        trackProgress < 0.86
      ) {
        this.pitStopSecondTriggered = true;
        this.pitStopCountTriggered = 2;
        if (triggerCheckpoint(2)) return;
      }
    }

    // Check Finish Line
    if (this.playerS >= this.track.length - 44) {
      this.finishRace();
      return;
    }

    // Throttled HUD update (~20 Hz keeps DOM snappy & 60fps rock-solid)
    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.05) {
      this.hudSyncTimer = 0;
      this.syncHudImmediate();
    }
  }

  private updatePitStop(dt: number): void {
    this.track.update(dt, this.elapsedTime);
    this.playerKart.update(
      dt,
      this.elapsedTime,
      0.5,
      0,
      false,
      this.pitStopSolved ? 'celebrate' : 'idle',
      this.playerY
    );
    for (const ai of this.aiRacers) {
      ai.kart.update(dt, this.elapsedTime + ai.phase, 0.5, 0, false, 'idle', ai.yOffset);
    }

    const sample = this.track.sampleAt(this.playerS);
    this.sceneManager.setCameraFollow(
      this.playerKart.group.position,
      sample.tangent,
      dt,
      0.1,
      false
    );
    this.sceneManager.updateEnvironment(dt, this.elapsedTime, this.playerKart.group.position);
    this.ultraWorld?.update(dt, this.elapsedTime, this.sceneManager.camera.position);
  }

  private updatePodium(dt: number): void {
    this.track.update(dt, this.elapsedTime);
    this.podiumOrbitAngle += dt * 0.42;

    this.playerKart.update(this.elapsedTime > 0 ? dt : 0, this.elapsedTime, 0, 0, false, 'celebrate', 0);

    // Keep AI buddies cheering near the finish area
    for (let i = 0; i < this.aiRacers.length; i++) {
      const ai = this.aiRacers[i];
      ai.kart.update(dt, this.elapsedTime + ai.phase, 0, 0, false, 'celebrate', 0);
    }

    this.podiumConfettiTimer += dt;
    if (this.podiumConfettiTimer >= 1.65) {
      this.podiumConfettiTimer = 0;
      this.tempPodiumPos.copy(this.playerKart.group.position).add(new THREE.Vector3(0, 2.2, 0));
      this.particles.emitConfetti(this.tempPodiumPos, 24);
    }

    const podiumCenter = this.track.sampleAt(this.track.length - 18).position;
    this.sceneManager.setCameraOrbit(
      podiumCenter,
      this.podiumOrbitAngle,
      11.8,
      4.4,
      1.6
    );
    this.sceneManager.updateEnvironment(dt, this.elapsedTime, podiumCenter);
    this.ultraWorld?.update(dt, this.elapsedTime, this.sceneManager.camera.position);
  }

  // =========================================================================
  // Track Feature & AI Logic
  // =========================================================================

  private computeAssistTargetLane(): number {
    const roadHalf = this.track.roadHalfWidth;
    const magnetFactor = THREE.MathUtils.clamp(
      this.settings.numberMagnetStrength / 100,
      0,
      1
    );
    const safeCurbLane = THREE.MathUtils.clamp(
      this.playerLane,
      -(roadHalf - 2.6),
      roadHalf - 2.6
    );

    // 0. Yield cleanly inside Split-Fork Choice Gate zones so the child steers their own choice!
    for (const f of this.track.features) {
      if (f.triggered || f.type !== 'fork-choice') continue;
      const ds = f.z - this.playerS;
      if (ds > -2 && ds < 46) {
        return safeCurbLane;
      }
    }

    // 1. In Rally Math (and NEVER in Rebuild Rally!), dodge rocks directly ahead
    if (this.mode === 'rally-math' && this.settings.splitObstacles) {
      for (const f of this.track.features) {
        if (f.triggered || f.type !== 'rock') continue;
        const ds = f.z - this.playerS;
        if (ds > 1 && ds < 26) {
          const rockLane = f.laneX * roadHalf;
          if (Math.abs(this.playerLane - rockLane) < 3.4) {
            return rockLane >= 0 ? -4.8 : 4.8;
          }
        }
      }
    }

    // True-Zero Magnetism: never pull toward blobs, gates, or ramps, and never snap to center 0!
    if (magnetFactor === 0) {
      return safeCurbLane;
    }

    // 2. Pull toward upcoming merge gates or ramps scaled smoothly with magnetFactor
    if (this.mode === 'rally-math') {
      const gateLookahead = THREE.MathUtils.lerp(8, 34, magnetFactor);
      const gateLaneRange = THREE.MathUtils.lerp(2.0, roadHalf * 1.6, magnetFactor);
      for (const f of this.track.features) {
        if (f.triggered) continue;
        if (f.type !== 'merge-gate' && f.type !== 'ramp') continue;
        const ds = f.z - this.playerS;
        const gateLane = f.laneX * roadHalf;
        if (
          ds > 2 &&
          ds < gateLookahead &&
          Math.abs(this.playerLane - gateLane) < gateLaneRange
        ) {
          return THREE.MathUtils.lerp(safeCurbLane, gateLane, magnetFactor);
        }
      }
    }

    // 3. Steer gently toward nearest uncollected Numberblob ahead within scaled range
    let bestBlobDist = THREE.MathUtils.lerp(8, 28, magnetFactor);
    const maxBlobLaneRange = THREE.MathUtils.lerp(2.2, roadHalf * 1.6, magnetFactor);
    let bestBlobLane: number | null = null;
    for (const blob of this.track.blobPickups) {
      if (blob.collected) continue;
      const ds = blob.s - this.playerS;
      const blobLane = blob.laneX * roadHalf;
      if (
        ds > 1 &&
        ds < bestBlobDist &&
        Math.abs(this.playerLane - blobLane) < maxBlobLaneRange
      ) {
        bestBlobDist = ds;
        bestBlobLane = blobLane;
      }
    }
    if (bestBlobLane !== null) {
      return THREE.MathUtils.lerp(safeCurbLane, bestBlobLane, magnetFactor);
    }

    // 4. Gently center only proportionally to magnetFactor
    return THREE.MathUtils.lerp(safeCurbLane, 0, magnetFactor);
  }

  private handleBlobCollected(blob: {
    collected: boolean;
    mesh: THREE.Group;
    color: string;
    clusterId?: number;
    clusterSize?: number;
  }): void {
    blob.collected = true;
    blob.mesh.visible = false;
    this.blobsCollected++;
    const chargeGain = this.settings.racerAbilities
      ? this.currentNumber === 3
        ? 0.33
        : this.currentNumber === 15
          ? 0.36
          : 0.22
      : 0.22;
    this.boostCharge = Math.min(1, this.boostCharge + chargeGain);
    this.activePowerCharge = Math.min(1, this.activePowerCharge + 0.14);
    this.particles.emitMathMagic(blob.mesh.position, blob.color, 12);

    // 5 / 15 / 20 Blob Surge automatic turbo burst
    if (
      this.settings.racerAbilities &&
      (this.currentNumber === 5 || this.currentNumber === 15 || this.currentNumber === 20)
    ) {
      this.abilityBlobCounter++;
      const threshold = this.currentNumber === 20 ? 5 : 4;
      if (this.abilityBlobCounter >= threshold) {
        this.abilityBlobCounter = 0;
        const surgeDur =
          this.currentNumber === 20 ? 2.2 : this.currentNumber === 15 ? 1.8 : 1.7;
        this.grantBoost(surgeDur);
        this.sound.playBoost();
        this.particles.emitConfetti(blob.mesh.position, 24);
        this.abilityFlashTimer = 1.6;
        this.abilityStatusText =
          this.currentNumber === 20
            ? 'TANGO SURGE!'
            : this.currentNumber === 15
              ? 'STEP SQUAD SURGE!'
              : 'STAR SURGE!';
        this.setCommentary(`${NUMBER_WORDS[this.currentNumber]}! ${this.abilityStatusText}`);
      }
    }

    // Rhythm-Count Blob Clusters in Count & Cruise: chime & count "1... 2... 3!" sequentially!
    if (this.mode === 'count-cruise' && blob.clusterId !== undefined && blob.clusterSize) {
      if (this.activeBlobClusterId !== blob.clusterId) {
        this.activeBlobClusterId = blob.clusterId;
        this.activeBlobClusterCount = 0;
      }
      this.activeBlobClusterCount++;
      const step = clampNumberblockId(this.activeBlobClusterCount);
      this.sound.playCountNote(step);
      this.sound.speakNumber(step, this.currentNumber);
      if (this.activeBlobClusterCount >= blob.clusterSize) {
        this.bonusStars++;
        this.grantBoost(1.2);
        this.particles.emitConfetti(blob.mesh.position, 24);
        this.ui.showCountPopup(step, `${step} Blobs! Great counting!`, blob.color);
      }
    } else {
      this.sound.playBlobPickup();
    }
  }

  private evaluateTrackInteractions(trackProgress: number, dt: number): void {
    const roadHalf = this.track.roadHalfWidth;
    const magnetFactor = THREE.MathUtils.clamp(
      this.settings.numberMagnetStrength / 100,
      0,
      1
    );
    const playerWorldPos = this.track.getWorldPosition(
      this.playerS,
      this.playerLane / roadHalf,
      this.playerY + 0.6
    );

    // 1. Numberblobs — zero pull at magnetFactor === 0, smooth scaled magnetism when > 0
    const pullDs = THREE.MathUtils.lerp(4.0, 18.0, magnetFactor);
    const pullLane = THREE.MathUtils.lerp(2.2, 8.2, magnetFactor);
    const pullRate = THREE.MathUtils.lerp(2.8, 13.5, magnetFactor);
    const pickupDs = magnetFactor === 0 ? 1.55 : THREE.MathUtils.lerp(1.55, 2.95, magnetFactor);
    const pickupLane = magnetFactor === 0 ? 1.45 : THREE.MathUtils.lerp(1.45, 3.35, magnetFactor);
    const pickupMaxY = magnetFactor === 0 ? 2.1 : 3.4;

    for (const blob of this.track.blobPickups) {
      if (blob.collected) continue;
      const signedDs = blob.s - this.playerS;
      const absDs = Math.abs(signedDs);

      if (magnetFactor > 0 && signedDs > -1.5 && signedDs < pullDs) {
        const blobLane = blob.laneX * roadHalf;
        const laneGap = Math.abs(this.playerLane - blobLane);
        if (laneGap < pullLane) {
          const pullAlpha = 1 - Math.exp(-Math.min(dt, 0.08) * pullRate);
          blob.mesh.position.lerp(playerWorldPos, pullAlpha);
          const captureDist = THREE.MathUtils.lerp(1.6, 2.75, magnetFactor);
          if (blob.mesh.position.distanceTo(playerWorldPos) < captureDist) {
            this.handleBlobCollected(blob);
            continue;
          }
        }
      }

      if (absDs > pickupDs) continue;

      const blobLane = blob.laneX * roadHalf;
      if (Math.abs(this.playerLane - blobLane) < pickupLane && this.playerY < pickupMaxY) {
        this.handleBlobCollected(blob);
      }
    }

    const rampHalfWidth = THREE.MathUtils.lerp(2.35, 2.75, magnetFactor);
    const mergeGateHalfWidth = THREE.MathUtils.lerp(2.65, 4.1, magnetFactor);
    const opGateHalfWidth = THREE.MathUtils.lerp(2.45, 3.6, magnetFactor);

    // 2. Track Features
    for (const feature of this.track.features) {
      if (feature.triggered) continue;

      switch (feature.type) {
        case 'ramp': {
          if (this.playerS >= feature.z + 0.35 && this.playerS <= feature.z + 3.15) {
            const rampLane = feature.laneX * roadHalf;
            if (Math.abs(this.playerLane - rampLane) < rampHalfWidth && this.playerY < 2.4) {
              feature.triggered = true;
              this.usedRampThisRace = true;
              this.launchedFromRamp = true;
              this.rampLaunchGraceTimer = 0.18;
              this.airTrickAwarded = false;
              this.playerVy = 17.5;
              if (this.physicsRaceReady) {
                this.physicsWorld.launchOffRamp(
                  'player',
                  16.5,
                  this.track.sampleAt(this.playerS)
                );
              }
              this.grantBoost(2.0);
              this.sound.playRampLaunch();
              this.sound.playBoost();
              this.gamepad.playHapticPreset('ramp');
              this.particles.emitMathMagic(playerWorldPos, '#FFD54F', 24);
              this.setCommentary('Woohoo! Super jump!');
              this.sound.playClip(
                'super_jump',
                'Woohoo! Super jump!',
                'announcer',
                'normal'
              );
            }
          }
          break;
        }

        case 'count-gate': {
          if (this.settings.countArchBehavior === 'off') {
            feature.triggered = true;
            break;
          }
          if (this.playerS >= feature.z) {
            feature.triggered = true;
            const prev = this.currentNumber;
            const val = clampNumberblockId(feature.value ?? 1);
            const archMode = this.settings.countArchBehavior;
            const shouldTransform =
              archMode === 'transform' || (archMode === 'step-up' && val > prev);

            this.countProgress = Math.max(this.countProgress, val);
            this.highestCount = Math.max(this.highestCount, val);
            this.activePowerCharge = Math.min(1, this.activePowerCharge + 0.15);
            this.grantBoost(1.35);

            if (shouldTransform) {
              this.applyPlayerNumberChange(val);
            }

            const spec = NUMBERBLOCK_SPECS[val];
            this.sound.speakNumber(val, val);
            this.particles.emitConfetti(playerWorldPos, 28);
            this.particles.emitMathMagic(playerWorldPos, spec.primaryColor, 18);

            if (shouldTransform) {
              const label =
                val === prev + 1 ? `+1! Now ${val} wheels!` : `${NUMBER_WORDS[val]}!`;
              this.ui.showCountPopup(val, label, spec.primaryColor);
              this.setCommentary(`${label} ${spec.catchphrase}`);
            } else {
              // Keep Car / Step-Up (already bigger): celebrate counting aloud without contradicting wheel count!
              this.ui.showCountPopup(val, `${val} — ${NUMBER_WORDS[val]}!`, spec.primaryColor);
              this.setCommentary(`${val} — ${NUMBER_WORDS[val]}! ${spec.catchphrase}`);
            }
          }
          break;
        }

        case 'rebuild-gate': {
          if (this.playerS >= feature.z) {
            feature.triggered = true;
            if (this.currentNumber < this.startingNumber) {
              this.triggerRebuildArchChallenge(this.currentNumber, this.startingNumber);
              return;
            } else {
              this.perfectRebuildArches++;
              this.bonusStars = Math.min(3, this.bonusStars + 1);
              this.grantBoost(2.4);
              this.sound.playBoost();
              this.sound.playCombineMagic();
              this.particles.emitConfetti(playerWorldPos, 36);
              this.particles.emitDramaShockwave(
                playerWorldPos,
                NUMBERBLOCK_SPECS[this.currentNumber].primaryColor
              );
              this.sound.playClip(
                'rebuild_perfect_dodge',
                'Perfect dodge! All your blocks are still there! Super boost!',
                'announcer',
                'high'
              );
              this.ui.showCountPopup(
                this.currentNumber,
                'PERFECT DODGE! +1 STAR!',
                '#26A69A'
              );
              this.setCommentary('PERFECT DODGE! +1 STAR!');
            }
          }
          break;
        }

        case 'rock': {
          if (this.mode !== 'rebuild-rally' && !this.settings.splitObstacles) {
            break;
          }
          if (Math.abs(this.playerS - feature.z) < 2.75) {
            const rockLane = feature.laneX * roadHalf;
            if (Math.abs(this.playerLane - rockLane) < 2.6) {
              feature.triggered = true;
              if (this.playerY >= 1.35) {
                // Jumped cleanly over rock!
                const hopBase =
                  this.settings.racerAbilities && this.currentNumber === 3 ? 0.525 : 0.35;
                const hopExtra =
                  this.settings.racerAbilities && this.currentNumber === 13 ? 0.35 : 0;
                this.boostCharge = Math.min(1, this.boostCharge + hopBase + hopExtra);
                if (hopExtra > 0) {
                  this.abilityFlashTimer = 1.4;
                  this.abilityStatusText = 'LUCKY JUGGLE HOP!';
                }
                this.particles.emitMathMagic(playerWorldPos, '#FFD54F', 16);
                this.setCommentary('Super jump! Way to go!');
                this.sound.playClip(
                  'super_jump',
                  'Woohoo! Super jump!',
                  'announcer',
                  'normal'
                );
              } else {
                // Immediately shatter rock away so player doesn't drive through a ghost rock!
                this.track.hideFeature(feature.id);

                // 7 / 17 Rainbow Shield absorbs 1 boulder hit cleanly!
                if (
                  this.settings.racerAbilities &&
                  (this.currentNumber === 7 || this.currentNumber === 17) &&
                  this.shieldReady
                ) {
                  this.shieldReady = false;
                  this.shieldRechargeTimer = this.currentNumber === 17 ? 18 : 22;
                  this.playerKart.setShieldActive(false, this.elapsedTime);
                  this.particles.emitDramaShockwave(playerWorldPos, '#AB47BC');
                  this.particles.emitConfetti(playerWorldPos, 24);
                  this.sound.playCombineMagic();
                  this.sceneManager.triggerCameraShake(0.20, 0.22);
                  this.abilityFlashTimer = 1.8;
                  if (this.currentNumber === 17) {
                    this.grantBoost(1.4);
                    this.sound.playBoost();
                    this.abilityStatusText = 'RAINBOW PAINT BOOST!';
                    this.setCommentary('Seventeen! Rainbow Shield blocked + Paint Boost!');
                  } else {
                    this.abilityStatusText = 'SHIELD BLOCKED!';
                    this.setCommentary('Seven! Rainbow Shield blocked the boulder!');
                  }
                  break;
                }

                const drop = feature.value ?? 1;

                // 16 Big Square Smash: crushes -1 boulders cleanly on contact!
                if (
                  this.settings.racerAbilities &&
                  this.currentNumber === 16 &&
                  drop === 1
                ) {
                  this.particles.emitConfetti(playerWorldPos, 28);
                  this.particles.emitDramaShockwave(playerWorldPos, '#7E57C2');
                  this.sound.playCombineMagic();
                  this.sceneManager.triggerCameraShake(0.22, 0.22);
                  this.abilityFlashTimer = 1.6;
                  this.abilityStatusText = 'BIG SQUARE SMASH!';
                  this.setCommentary('BIG SQUARE SMASH! Sixteen crushed the boulder!');
                  break;
                }

                const prev = this.currentNumber;
                const slowDur =
                  this.settings.racerAbilities && this.currentNumber === 19 ? 0.225 : 0.45;
                this.sceneManager.triggerCameraShake(0.32, 0.30);
                this.gamepad.playHapticPreset('bonk');
                const resolvedSub = resolveMathOp('-', prev, drop);
                if (!resolvedSub.valid) {
                  this.bumpAnimTimer = 0.65;
                  this.bumpSlowTimer = slowDur;
                  this.particles.emitPoppedBlocks(playerWorldPos, 2, '#90A4AE');
                  this.sound.playBumpSubtract();
                  this.setCommentary('Keep pedalling, One!');
                  this.sound.speakCharacter(1, 'Keep pedalling, One!', undefined, 'high');
                } else {
                  const nextVal = resolvedSub.result;
                  const actualDrop = resolvedSub.right;
                  const oldColor = NUMBERBLOCK_SPECS[prev].primaryColor;

                  this.bumpAnimTimer = 0.75;
                  this.bumpSlowTimer = slowDur;
                  this.equationsSolved++;
                  this.particles.emitPoppedBlocks(
                    playerWorldPos,
                    Math.min(10, actualDrop),
                    oldColor
                  );
                  this.spawnPhysicsPoppedBlocks(
                    playerWorldPos,
                    Math.min(6, actualDrop),
                    oldColor,
                    this.track.sampleAt(this.playerS)
                  );
                  if (this.physicsRaceReady) {
                    const smp = this.track.sampleAt(this.playerS);
                    this.tempBumpVec.copy(smp.up).multiplyScalar(3.2).addScaledVector(smp.tangent, -2.5);
                    this.physicsWorld.applyBumpImpulse('player', this.tempBumpVec, 0.35);
                  }

                  const wheelWord = actualDrop === 1 ? '1 wheel' : `${actualDrop} wheels`;
                  const subtitle =
                    this.mode === 'rebuild-rally'
                      ? `${prev} − ${actualDrop} = ${nextVal}! Rebuild at the arch!`
                      : nextVal === 4
                        ? `${prev} − ${actualDrop} = 4! Four-wheel drive!`
                        : `${prev} wheels − ${wheelWord} = ${nextVal} wheels left!`;

                  const splitEvent: MathEventPayload = {
                    left: prev,
                    operator: '-',
                    right: actualDrop,
                    result: nextVal,
                    title: 'Whoa! Wheels Popped Off!',
                    subtitle,
                    voiceLine: '',
                    color: NUMBERBLOCK_SPECS[nextVal].primaryColor,
                    dramatic: true,
                  };

                  this.triggerMathDrama(
                    splitEvent,
                    nextVal,
                    playerWorldPos,
                    {
                      poppedCount: actualDrop,
                      poppedColor: oldColor,
                      isSubtraction: true,
                      grantBoost: false,
                      duration: this.mode === 'rebuild-rally' ? 1.75 : 2.20,
                      transformAt: this.mode === 'rebuild-rally' ? 0.16 : 0.18,
                    }
                  );
                  this.setCommentary(subtitle);
                }
              }
            }
          }
          break;
        }

        case 'double-dipper': {
          if (this.playerS >= feature.z) {
            feature.triggered = true;
            this.passedDoubleDipperThisRace = true;
            const onSideBypassRamp = Math.abs(this.playerLane) > 5.0;
            if (this.playerY >= 1.4 || onSideBypassRamp) {
              this.grantBoost(1.8);
              this.particles.emitMathMagic(playerWorldPos, '#FF7043', 20);
              this.setCommentary('Awesome! Cleared the Double-Dipper!');
            } else if (
              this.settings.racerAbilities &&
              (this.currentNumber === 7 || this.currentNumber === 17) &&
              this.shieldReady
            ) {
              this.shieldReady = false;
              this.shieldRechargeTimer = this.currentNumber === 17 ? 18 : 22;
              this.playerKart.setShieldActive(false, this.elapsedTime);
              this.particles.emitDramaShockwave(playerWorldPos, '#AB47BC');
              this.particles.emitConfetti(playerWorldPos, 24);
              this.sound.playCombineMagic();
              this.sceneManager.triggerCameraShake(0.20, 0.22);
              this.abilityFlashTimer = 1.8;
              if (this.currentNumber === 17) {
                this.grantBoost(1.4);
                this.sound.playBoost();
                this.abilityStatusText = 'RAINBOW PAINT BOOST!';
                this.setCommentary('Seventeen! Rainbow Shield + Paint Boost over Double-Dipper!');
              } else {
                this.abilityStatusText = 'SHIELD BLOCKED!';
                this.setCommentary('Seven! Rainbow Shield protected you in the Double-Dipper!');
              }
            } else if (this.currentNumber > 1) {
              const prev = this.currentNumber;
              const splitAmt = prev >= 5 ? 3 : 2;
              const resolvedDip = resolveMathOp('-', prev, splitAmt);
              if (resolvedDip.valid) {
                const nextVal = resolvedDip.result;
                const actualDrop = resolvedDip.right;
                const oldColor = NUMBERBLOCK_SPECS[prev].primaryColor;

                this.bumpAnimTimer = 0.75;
                this.equationsSolved++;
                this.gamepad.playHapticPreset('bonk');
                this.spawnPhysicsPoppedBlocks(
                  playerWorldPos,
                  Math.min(6, actualDrop),
                  oldColor,
                  this.track.sampleAt(this.playerS)
                );
                const subtitle =
                  nextVal === 4
                    ? `${prev} − ${actualDrop} = 4! Four-wheel drive!`
                    : `${prev} wheels − ${actualDrop} wheels = ${nextVal} wheels left!`;

                this.triggerMathDrama(
                  {
                    left: prev,
                    operator: '-',
                    right: actualDrop,
                    result: nextVal,
                    title: 'Double-Dipper Split!',
                    subtitle,
                    voiceLine: '',
                    color: '#FF7043',
                    dramatic: true,
                  },
                  nextVal,
                  playerWorldPos,
                  { poppedCount: actualDrop, poppedColor: oldColor, isSubtraction: true, grantBoost: false }
                );
                this.setCommentary(subtitle);
              }
            } else {
              this.setCommentary('Tiny One zoomed right through the Double-Dipper!');
            }
          }
          break;
        }

        case 'merge-gate': {
          if (Math.abs(this.playerS - feature.z) < 2.6) {
            const gateLane = feature.laneX * roadHalf;
            if (Math.abs(this.playerLane - gateLane) < mergeGateHalfWidth) {
              feature.triggered = true;
              this.combinedFriendThisRace = true;
              this.activePowerCharge = Math.min(1, this.activePowerCharge + 0.15);
              const addAmt = feature.value ?? 1;
              const prev = this.currentNumber;
              const resolvedAdd = resolveMathOp('+', prev, addAmt);

              if (resolvedAdd.valid) {
                const nextVal = resolvedAdd.result;
                const actualAdded = resolvedAdd.right;
                this.equationsSolved++;
                this.triggerMathDrama(
                  {
                    left: prev,
                    operator: '+',
                    right: actualAdded,
                    result: nextVal,
                    title: 'Maths Magic Combine!',
                    subtitle: `${prev} + ${actualAdded} = ${nextVal}! Turbo Power!`,
                    voiceLine: '',
                    color: NUMBERBLOCK_SPECS[nextVal].primaryColor,
                    dramatic: true,
                  },
                  nextVal,
                  playerWorldPos,
                  { poppedCount: 0, poppedColor: NUMBERBLOCK_SPECS[nextVal].primaryColor, isSubtraction: false, grantBoost: true }
                );
                this.setCommentary(`${prev} + ${actualAdded} = ${nextVal}!`);
              } else {
                this.grantBoost(2.4);
                this.sound.playCombineMagic();
                this.particles.emitConfetti(playerWorldPos, 28);
                this.sound.speakCharacter(
                  20,
                  'Twenty! Two tens, super turbo boost!',
                  undefined,
                  'high'
                );
                this.setCommentary('Twenty! Maximum super boost!');
              }
            }
          }
          break;
        }

        case 'multiply-gate': {
          if (Math.abs(this.playerS - feature.z) < 2.8) {
            const gateLane = feature.laneX * roadHalf;
            const laneRadius = feature.laneX === 0 ? roadHalf + 1 : opGateHalfWidth;
            if (Math.abs(this.playerLane - gateLane) < laneRadius) {
              feature.triggered = true;
              this.combinedFriendThisRace = true;
              this.activePowerCharge = Math.min(1, this.activePowerCharge + 0.15);
              const prev = this.currentNumber;
              const resolvedMul = resolveMathOp('×', prev, feature.value ?? 2);

              if (resolvedMul.valid) {
                const mult = resolvedMul.right;
                const nextVal = resolvedMul.result;
                this.equationsSolved++;
                const subtitle = `${mult} equal groups of ${prev} = ${nextVal}!`;
                this.triggerMathDrama(
                  {
                    left: prev,
                    operator: '×',
                    right: mult,
                    result: nextVal,
                    title: 'MULTIPLY MAGIC!',
                    subtitle,
                    voiceLine: '',
                    color: NUMBERBLOCK_SPECS[nextVal].primaryColor,
                    dramatic: true,
                  },
                  nextVal,
                  playerWorldPos,
                  { poppedCount: 0, poppedColor: NUMBERBLOCK_SPECS[nextVal].primaryColor, isSubtraction: false, grantBoost: true }
                );
                this.setCommentary(`${prev} × ${mult} = ${nextVal}!`);
              } else {
                // Already huge (e.g. >10): joyful turbo wave & hint to try a ÷ Share Gate!
                this.grantBoost(2.2);
                this.sound.playBoost();
                this.particles.emitDramaShockwave(playerWorldPos, '#FFD54F');
                this.setCommentary(`Giant ${NUMBER_WORDS[prev]}! Try a ÷ Share Gate next!`);
              }
            }
          }
          break;
        }

        case 'divide-gate': {
          if (Math.abs(this.playerS - feature.z) < 2.8) {
            const gateLane = feature.laneX * roadHalf;
            const laneRadius = feature.laneX === 0 ? roadHalf + 1 : opGateHalfWidth;
            if (Math.abs(this.playerLane - gateLane) < laneRadius) {
              feature.triggered = true;
              this.activePowerCharge = Math.min(1, this.activePowerCharge + 0.15);
              const prev = this.currentNumber;
              const resolvedDiv = resolveMathOp('÷', prev, feature.value ?? 2);
              if (!resolvedDiv.valid) {
                this.grantBoost(1.5);
                this.sound.playBoost();
                this.particles.emitDramaShockwave(playerWorldPos, '#FFD54F');
                this.setCommentary(
                  prev === 1
                    ? 'One is ready to MULTIPLY! Look for a × gate!'
                    : `Prime ${NUMBER_WORDS[prev]}! Zoom boost — try adding +1 first!`
                );
              } else {
                const divisor = resolvedDiv.right;
                const nextVal = resolvedDiv.result;
                const poppedVisual = clampNumberblockId(Math.min(10, prev - nextVal));
                const oldColor = NUMBERBLOCK_SPECS[prev].primaryColor;
                this.equationsSolved++;
                this.spawnPhysicsPoppedBlocks(
                  playerWorldPos,
                  Math.min(6, poppedVisual),
                  oldColor,
                  this.track.sampleAt(this.playerS)
                );
                const subtitle = `${prev} shared into ${divisor} equal teams = ${nextVal}!`;

                this.triggerMathDrama(
                  {
                    left: prev,
                    operator: '÷',
                    right: divisor,
                    result: nextVal,
                    title: 'EQUAL SHARE SPLIT!',
                    subtitle,
                    voiceLine: '',
                    color: NUMBERBLOCK_SPECS[nextVal].primaryColor,
                    dramatic: true,
                  },
                  nextVal,
                  playerWorldPos,
                  { poppedCount: poppedVisual, poppedColor: oldColor, isSubtraction: true, grantBoost: true }
                );
                this.setCommentary(`${prev} ÷ ${divisor} = ${nextVal}!`);
              }
            }
          }
          break;
        }

        case 'fork-choice': {
          const ds = feature.z - this.playerS;
          // Show clean top callout banner ~44m ahead as player passes the overhead prompt arch!
          if (!feature.forkPromptShown && ds > 0 && ds < 44) {
            feature.forkPromptShown = true;
            const promptText = feature.forkPrompt ?? 'CHOOSE A GATE!';
            this.ui.showForkBanner(promptText, feature.forkVisualCount, '#FFCA28');
            this.setCommentary(promptText);
            if (feature.forkKind === 'subitize' && feature.forkVisualCount) {
              this.sound.speakCharacter(
                'announcer',
                `Steer to ${NUMBER_WORDS[clampNumberblockId(feature.forkVisualCount)]}!`,
                undefined,
                'normal'
              );
            } else {
              this.sound.speakCharacter('announcer', promptText, undefined, 'normal');
            }
          }

          if (this.playerS >= feature.z) {
            feature.triggered = true;
            this.activePowerCharge = Math.min(1, this.activePowerCharge + 0.15);
            this.ui.hideForkBanner();
            const choseLeft = this.playerLane < 0;
            const chosenVal = choseLeft
              ? (feature.forkLeftValue ?? 2)
              : (feature.forkRightValue ?? 3);
            const chosenOp: MathOperator = choseLeft
              ? (feature.forkLeftOp ?? '+')
              : (feature.forkRightOp ?? '+');

            if (feature.forkKind === 'subitize') {
              const target = feature.forkVisualCount ?? chosenVal;
              const isMatch = chosenVal === target;
              mathProgressStore.recordAttempt('subitizing', isMatch);
              const chosenId = clampNumberblockId(chosenVal);
              const spec = NUMBERBLOCK_SPECS[chosenId];
              this.sound.speakNumber(chosenId, chosenId);
              if (isMatch) {
                this.bonusStars++;
                this.grantBoost(2.2);
                this.sound.playCombineMagic();
                this.gamepad.playHapticPreset('boost');
                this.particles.emitConfetti(playerWorldPos, 36);
                this.particles.emitDramaShockwave(playerWorldPos, spec.primaryColor);
                this.ui.showCountPopup(chosenId, `Spot on! ${chosenId} dots!`, spec.primaryColor);
                this.setCommentary(`Spot on! ${NUMBER_WORDS[chosenId]} dots!`);
              } else {
                this.grantBoost(1.2);
                this.sound.playBlobPickup();
                this.particles.emitMathMagic(playerWorldPos, spec.primaryColor, 18);
                this.ui.showCountPopup(chosenId, `Ooh, ${chosenId}! Keep counting!`, spec.primaryColor);
                this.setCommentary(`Ooh, ${NUMBER_WORDS[chosenId]}! Great steering!`);
              }
            } else if (feature.forkKind === 'bond') {
              const prev = this.currentNumber;
              const target = feature.forkTarget ?? 10;
              const resolvedBond = resolveMakeTarget(prev, chosenVal, target);
              mathProgressStore.recordAttempt(
                target === 10 ? 'bonds-to-10' : 'add-sub',
                resolvedBond.hitTarget
              );
              if (resolvedBond.hitTarget) this.bonusStars++;
              if (resolvedBond.valid) {
                const nextVal = resolvedBond.result;
                const actualAdd = resolvedBond.right;
                this.equationsSolved++;
                const spec = NUMBERBLOCK_SPECS[nextVal];
                this.triggerMathDrama(
                  {
                    left: prev,
                    operator: '+',
                    right: actualAdd,
                    result: nextVal,
                    title: resolvedBond.hitTarget ? `TARGET ${nextVal} HIT!` : 'NICE ADDING!',
                    subtitle: resolvedBond.hitTarget
                      ? `${prev} + ${actualAdd} = ${nextVal}! Golden Star Bonus!`
                      : `${prev} + ${actualAdd} = ${nextVal}! Great choice!`,
                    voiceLine: '',
                    color: spec.primaryColor,
                    dramatic: true,
                  },
                  nextVal,
                  playerWorldPos,
                  { poppedCount: 0, poppedColor: spec.primaryColor, isSubtraction: false, grantBoost: true }
                );
                this.setCommentary(`${prev} + ${actualAdd} = ${nextVal}!`);
              } else {
                this.grantBoost(1.8);
                this.sound.playBoost();
                this.particles.emitConfetti(playerWorldPos, 24);
              }
            } else {
              // Times & Share factor choice fork (× or ÷) via pure MathOps resolver
              const prev = this.currentNumber;
              const resolvedFactor = resolveMathOp(chosenOp, prev, Math.max(2, chosenVal));
              const skill: MathSkillKey =
                chosenOp === '×' ? 'multiplication-arrays' : 'division-fair-share';
              const hitTarget =
                resolvedFactor.valid &&
                (feature.forkTarget === undefined || resolvedFactor.result === feature.forkTarget);
              mathProgressStore.recordAttempt(skill, hitTarget);
              if (resolvedFactor.valid) {
                const nextVal = resolvedFactor.result;
                const opRight = resolvedFactor.right;
                if (feature.forkTarget !== undefined && nextVal === feature.forkTarget) {
                  this.bonusStars++;
                }
                this.equationsSolved++;
                this.triggerMathDrama(
                  {
                    left: prev,
                    operator: chosenOp,
                    right: opRight,
                    result: nextVal,
                    title:
                      chosenOp === '×'
                        ? hitTarget
                          ? `SUPER ${nextVal} JACKPOT!`
                          : 'FACTOR CHOICE!'
                        : 'EQUAL TEAMS CHOICE!',
                    subtitle:
                      chosenOp === '×'
                        ? `${opRight} groups of ${prev} = ${nextVal}!`
                        : `${prev} shared into ${opRight} equal teams = ${nextVal}!`,
                    voiceLine: '',
                    color: NUMBERBLOCK_SPECS[nextVal].primaryColor,
                    dramatic: true,
                  },
                  nextVal,
                  playerWorldPos,
                  {
                    poppedCount: chosenOp === '÷' ? Math.min(10, prev - nextVal) : 0,
                    poppedColor:
                      chosenOp === '÷'
                        ? NUMBERBLOCK_SPECS[prev].primaryColor
                        : NUMBERBLOCK_SPECS[nextVal].primaryColor,
                    isSubtraction: chosenOp === '÷',
                    grantBoost: true,
                  }
                );
              } else {
                this.grantBoost(2.0);
                this.sound.playBoost();
                this.particles.emitDramaShockwave(playerWorldPos, '#FFD54F');
              }
            }
          }
          break;
        }

        case 'array-morph': {
          if (Math.abs(this.playerS - feature.z) < 2.8) {
            const padLane = feature.laneX * roadHalf;
            if (Math.abs(this.playerLane - padLane) < 3.5) {
              feature.triggered = true;
              this.activePowerCharge = Math.min(1, this.activePowerCharge + 0.15);
              const cur = this.currentNumber;
              const spec = NUMBERBLOCK_SPECS[cur];
              const factorMap: Partial<Record<NumberblockId, NumberblockLayoutOverride[]>> = {
                6: [{ cols: 2, rows: 3 }, { cols: 3, rows: 2 }],
                8: [{ cols: 2, rows: 4 }, { cols: 4, rows: 2 }],
                10: [{ cols: 2, rows: 5 }, { cols: 5, rows: 2 }],
                12: [{ cols: 3, rows: 4 }, { cols: 4, rows: 3 }, { cols: 2, rows: 6 }],
                15: [{ cols: 3, rows: 5 }, { cols: 5, rows: 3 }],
                16: [{ cols: 4, rows: 4 }, { cols: 2, rows: 8 }],
                18: [{ cols: 3, rows: 6 }, { cols: 6, rows: 3 }],
                20: [{ cols: 4, rows: 5 }, { cols: 5, rows: 4 }],
              };
              const options = factorMap[cur];
              if (options && options.length > 0) {
                let picked: NumberblockLayoutOverride | undefined;
                if (
                  feature.arrayCols &&
                  feature.arrayRows &&
                  feature.arrayCols * feature.arrayRows === cur
                ) {
                  picked = { cols: feature.arrayCols, rows: feature.arrayRows };
                } else {
                  this.arrayMorphToggleIndex = (this.arrayMorphToggleIndex + 1) % options.length;
                  picked = options[this.arrayMorphToggleIndex];
                }
                this.playerKart.setDriverLayout(picked);
                this.grantBoost(2.1);
                this.bonusStars++;
                this.sound.playCombineMagic();
                this.sound.speakCharacter(
                  cur,
                  `${NUMBER_WORDS[clampNumberblockId(picked.cols)]} by ${NUMBER_WORDS[clampNumberblockId(picked.rows)]}, still ${NUMBER_WORDS[cur]}!`,
                  undefined,
                  'high'
                );
                this.particles.emitDramaShockwave(playerWorldPos, spec.primaryColor);
                this.particles.emitConfetti(playerWorldPos, 32);
                this.ui.showCountPopup(
                  cur,
                  `Shape-Shift! ${picked.cols} × ${picked.rows} = ${cur}!`,
                  spec.primaryColor
                );
                this.setCommentary(`Super Rectangle! ${picked.cols} × ${picked.rows} = ${cur}!`);
              } else {
                this.grantBoost(1.8);
                this.sound.playBoost();
                this.particles.emitMathMagic(playerWorldPos, spec.primaryColor, 20);
                this.setCommentary(`${NUMBER_WORDS[cur]} zooms over the Array Pad!`);
              }
            }
          }
          break;
        }

        case 'mud-puddle': {
          if (Math.abs(this.playerS - feature.z) < 3.4) {
            feature.triggered = true;
            this.particles.emitMudSplash(playerWorldPos, 22);
            this.sound.playMudSplash();
            if (
              this.settings.racerAbilities &&
              (this.currentNumber === 4 || this.currentNumber === 16)
            ) {
              this.grantBoost(1.4);
              this.sound.playBoost();
              this.abilityFlashTimer = 1.6;
              this.abilityStatusText = '4×4 MUD IMMUNE!';
              this.setCommentary('4×4 Mud Immune! Powering right through!');
            } else {
              this.mudSlowTimer = 1.1;
              this.setCommentary('Splash! Look at all those Ones — finish line ahead!');
            }
            this.sound.playClip(
              'mud_splash',
              'Splash! Almost at the finish line!',
              'announcer',
              'normal'
            );
          }
          break;
        }

        default:
          break;
      }
    }

    // 3. Full Numberblock Rally Story Arc Beats (by Track Progress 0..1)
    if (this.mode === 'rally-math') {
      if (this.storyBeatIndex === 0 && trackProgress >= 0.08) {
        this.storyBeatIndex = 1;
        this.setCommentary(
          'Ten riders, ten pedal-powered cars! Watch for boulders and bump friends to ADD!'
        );
        this.sound.playClip(
          'story_start_rally',
          'Ten riders, ten pedal powered cars! Bump friends to add!',
          3,
          'normal'
        );
      } else if (this.storyBeatIndex <= 1 && trackProgress >= 0.28) {
        this.storyBeatIndex = 2;
        this.setCommentary("Who's got four-wheel drive? Count the wheels as you race!");
        this.sound.playClip(
          'story_four_wheel',
          'Who has got four wheel drive? Count the wheels as you race!',
          4,
          'normal'
        );
      } else if (this.storyBeatIndex <= 2 && trackProgress >= 0.48) {
        this.storyBeatIndex = 3;
        this.setCommentary('Mind the Double-Dipper up ahead!');
        this.sound.playClip(
          'double_dipper_warn',
          'Mind the Double-Dipper up ahead!',
          'announcer',
          'normal'
        );
      } else if (this.storyBeatIndex <= 3 && trackProgress >= 0.68) {
        this.storyBeatIndex = 4;
        if (this.currentNumber === 9) {
          this.sneezeAnimTimer = 1.0;
          this.equationsSolved++;
          this.sound.playSneeze();
          this.triggerMathDrama(
            {
              left: 9,
              operator: '-',
              right: 1,
              result: 8,
              title: 'Ah-CHOO! BLOCK SPLIT!',
              subtitle: 'Octoblock, back in action!',
              voiceLine: '',
              color: NUMBERBLOCK_SPECS[8].primaryColor,
              dramatic: true,
            },
            8,
            playerWorldPos,
            { poppedCount: 1, poppedColor: '#E53935', isSubtraction: true, grantBoost: true }
          );
          this.setCommentary('Ah-CHOO! Octoblock, back in action!');
        } else {
          this.sound.playSneeze();
          this.setCommentary('Dust cloud! Nine sneezed out a One!');
          this.sound.playClip(
            'sneeze_nine',
            'Dust cloud! Nine sneezed out a One!',
            3,
            'normal'
          );
          // Send a friendly Numberblock 1 zooming right onto the road ahead to bump & add if present!
          const helperOne = this.aiRacers.find((r) => r.id === 1);
          if (helperOne) {
            helperOne.s = Math.min(this.track.length - 60, this.playerS + 22);
            helperOne.laneX = THREE.MathUtils.clamp(this.playerLane * 0.6, -4.5, 4.5);
            helperOne.targetLaneX = helperOne.laneX;
            helperOne.homeLane = helperOne.laneX;
            helperOne.bumpCooldown = 0;
            helperOne.isFriendlyHelper = true;
            if (this.physicsRaceReady) {
              this.physicsWorld.teleportKart(
                helperOne.physicsId,
                helperOne.s,
                helperOne.laneX,
                this.track
              );
            }
          }
        }
      } else if (this.storyBeatIndex <= 4 && trackProgress >= 0.83) {
        this.storyBeatIndex = 5;
        this.setCommentary(
          'Splash into the Mud Puddle! Look at all those Ones — finish line ahead!'
        );
      }
    }
  }

  private evaluateDestructibleCones(): void {
    const cones = this.track.cones;
    if (!cones || cones.length === 0 || this.playerY > 1.5) return;

    const roadHalf = this.track.roadHalfWidth;
    for (const cone of cones) {
      if (!cone.active || this.hitConeIndices.has(cone.index)) continue;
      if (Math.abs(this.playerS - cone.s) >= 1.8) continue;
      const coneLaneMeters = cone.laneX * roadHalf;
      if (Math.abs(this.playerLane - coneLaneMeters) >= 1.6) continue;

      this.hitConeIndices.add(cone.index);
      if (this.track.hideCone(cone.index)) {
        this.sound.playConeBonk();
        this.gamepad.rumble(0.25, 0.35, 90);
        this.spawnFlyingCone(cone.s, coneLaneMeters);
      }
    }
  }

  private spawnFlyingCone(s: number, laneMeters: number): void {
    const sample = this.track.sampleAt(s);
    const spawnPos = sample.position
      .clone()
      .addScaledVector(sample.right, laneMeters)
      .addScaledVector(sample.up, 0.45);

    if (!this.flyingConeOrangeMat) {
      const m = isSoftwareGpuDetected()
        ? new THREE.MeshStandardMaterial({
            color: '#FF6D00',
            roughness: 0.28,
          })
        : new THREE.MeshPhysicalMaterial({
            color: '#FF6D00',
            clearcoat: 0.65,
            clearcoatRoughness: 0.2,
            roughness: 0.28,
          });
      m.userData.sharedAsset = true;
      this.flyingConeOrangeMat = m;
    }
    if (!this.flyingConeWhiteMat) {
      const m = isSoftwareGpuDetected()
        ? new THREE.MeshStandardMaterial({
            color: '#FFFFFF',
            roughness: 0.22,
          })
        : new THREE.MeshPhysicalMaterial({
            color: '#FFFFFF',
            clearcoat: 0.65,
            roughness: 0.22,
          });
      m.userData.sharedAsset = true;
      this.flyingConeWhiteMat = m;
    }
    if (!this.flyingConeBaseGeom) {
      const g = new THREE.BoxGeometry(0.68, 0.1, 0.68);
      g.userData.sharedAsset = true;
      this.flyingConeBaseGeom = g;
    }
    if (!this.flyingConeBodyGeom) {
      const g = new THREE.ConeGeometry(0.28, 0.85, 14);
      g.userData.sharedAsset = true;
      this.flyingConeBodyGeom = g;
    }
    if (!this.flyingConeCollarGeom) {
      const g = new THREE.CylinderGeometry(0.16, 0.22, 0.22, 14);
      g.userData.sharedAsset = true;
      this.flyingConeCollarGeom = g;
    }

    const coneGroup = new THREE.Group();

    const base = new THREE.Mesh(this.flyingConeBaseGeom, this.flyingConeOrangeMat);
    base.position.y = -0.35;
    base.castShadow = false;

    const body = new THREE.Mesh(this.flyingConeBodyGeom, this.flyingConeOrangeMat);
    body.position.y = 0.08;
    body.castShadow = false;

    const collar = new THREE.Mesh(this.flyingConeCollarGeom, this.flyingConeWhiteMat);
    collar.position.y = 0.06;

    coneGroup.add(base, body, collar);
    coneGroup.position.copy(spawnPos);
    this.sceneManager.scene.add(coneGroup);

    const side = laneMeters >= this.playerLane ? 1 : -1;
    const vel = new THREE.Vector3()
      .copy(sample.right)
      .multiplyScalar(side * (5.2 + Math.random() * 4.2))
      .addScaledVector(sample.tangent, Math.max(6.0, this.playerSpeed * 0.55 + 5.0));
    vel.y += 9.5 + Math.random() * 4.0;

    const angVel = new THREE.Vector3(
      (Math.random() - 0.5) * 18,
      (Math.random() - 0.5) * 18,
      (Math.random() - 0.5) * 18
    );

    this.particles.emitTapPop(spawnPos, '#FF6D00');
    const spawned = this.physicsWorld.spawnDebris(
      coneGroup,
      spawnPos,
      vel,
      angVel,
      2.5,
      0.32
    );
    if (!spawned) {
      this.poppedActors.push({
        mesh: coneGroup,
        velocity: vel,
        rotVel: angVel,
        life: 2.3,
        groundY: sample.position.y + 0.32,
      });
    }
  }

  private evaluateAiBumpAddition(physicsCollidedIds?: Set<string>): void {
    if (this.playerY >= 1.5 || this.activeDrama) return;

    const roadHalf = this.track.roadHalfWidth;
    const magnetFactor = THREE.MathUtils.clamp(
      this.settings.numberMagnetStrength / 100,
      0,
      1
    );
    const cruiseBumpDs = THREE.MathUtils.lerp(2.45, 3.55, magnetFactor);
    const cruiseBumpLane = THREE.MathUtils.lerp(1.75, 2.75, magnetFactor);

    const playerWorldPos = this.track.getWorldPosition(
      this.playerS,
      this.playerLane / roadHalf,
      this.playerY + 0.8
    );

    for (const ai of this.aiRacers) {
      if (ai.bumpCooldown > 0) continue;
      // Physical contact envelope matched to Rapier3D solid kart colliders (2.84m x 1.98m); magnet expansion strictly for count-cruise helpers
      const useCruiseMagnet = ai.isFriendlyHelper && this.mode === 'count-cruise';
      const bumpDs = useCruiseMagnet ? Math.max(3.05, cruiseBumpDs) : 3.05;
      const bumpLane = useCruiseMagnet ? Math.max(2.15, cruiseBumpLane) : 2.15;
      const hasPhysicsContact = physicsCollidedIds?.has(ai.physicsId) ?? false;
      if (
        !hasPhysicsContact &&
        (Math.abs(ai.s - this.playerS) >= bumpDs ||
          Math.abs(ai.laneX - this.playerLane) >= bumpLane)
      ) {
        continue;
      }

      const prev = this.currentNumber;

      if (this.mode === 'count-cruise') {
        ai.bumpCooldown = 2.6;
        // Reposition friendly 1 ahead
        ai.s = Math.min(this.track.length - 55, this.playerS + 75 + Math.random() * 45);
        ai.laneX = (Math.random() - 0.5) * (roadHalf * 1.1);
        ai.targetLaneX = ai.laneX;
        if (this.physicsRaceReady) {
          this.physicsWorld.teleportKart(ai.physicsId, ai.s, ai.laneX, this.track);
        }

        if (prev < this.settings.maxCountTarget) {
          const nextVal = clampNumberblockId(prev + 1);
          this.countProgress = Math.max(this.countProgress, nextVal);
          this.combinedFriendThisRace = true;
          this.equationsSolved++;
          const spec = NUMBERBLOCK_SPECS[nextVal];

          this.triggerMathDrama(
            {
              left: prev,
              operator: '+',
              right: 1,
              result: nextVal,
              title: 'COUNTING FRIEND!',
              subtitle: `${prev} wheels + 1 wheel = ${nextVal} wheels!`,
              voiceLine: '',
              color: spec.primaryColor,
              dramatic: true,
            },
            nextVal,
            playerWorldPos,
            { poppedCount: 0, poppedColor: spec.primaryColor, isSubtraction: false, grantBoost: true }
          );
          this.setCommentary(`${NUMBER_WORDS[prev]} plus One equals ${NUMBER_WORDS[nextVal]}!`);
        } else {
          this.boostTimer = Math.max(this.boostTimer, 1.2);
          this.sound.playBlobPickup();
          this.particles.emitMathMagic(playerWorldPos, '#E53935', 14);
          this.setCommentary(`High five! ${NUMBER_WORDS[prev]} is zooming!`);
        }
        return;
      }

      // Rally Math & Times & Share: Racer-to-Racer Bump Addition (A + B = C up to 20 via MathOps!)
      const A = prev;
      const B = ai.id;
      const resolvedBump = resolveMathOp('+', A, B);

      if (resolvedBump.valid && resolvedBump.right === B) {
        const C = resolvedBump.result;
        this.combinedFriendThisRace = true;
        this.equationsSolved++;
        const spec = NUMBERBLOCK_SPECS[C];
        const subtitle =
          C === 20
            ? 'TWENTY! Big Tum Power!'
            : C === 12
              ? 'SUPER RECTANGLE 3 × 4 = 12!'
              : C === 16
                ? 'BIG SQUARE 4 × 4 = 16!'
                : C === 10
                  ? 'Ten wheels! Blast off!'
                  : `${A} wheels + ${B} wheels = ${C} wheels!`;

        this.triggerMathDrama(
          {
            left: A,
            operator: '+',
            right: B,
            result: C,
            title: 'FRIENDS COMBINED!',
            subtitle,
            voiceLine: '',
            color: spec.primaryColor,
            dramatic: true,
          },
          C,
          playerWorldPos,
          { poppedCount: 0, poppedColor: spec.primaryColor, isSubtraction: false, grantBoost: true }
        );
        this.setCommentary(`${A} + ${B} = ${C}! ${subtitle}`);

        if (!ai.countsInStandings) {
          // Roaming Numberblock 1 stays 1 and recycles cleanly ahead
          ai.id = 1;
          ai.bumpCooldown = 2.8;
          ai.isFriendlyHelper = true;
          ai.s = Math.min(this.track.length - 55, this.playerS + 85 + Math.random() * 45);
          ai.laneX = THREE.MathUtils.clamp((Math.random() - 0.5) * roadHalf * 1.2, -roadHalf + 2.4, roadHalf - 2.4);
          ai.targetLaneX = ai.laneX;
          ai.homeLane = ai.laneX;
        } else {
          // Gently reposition the bumped competitive AI racer ahead reborn as a helpful small Numberblock (2..5)
          const nextSmallId = ((Math.floor(Math.random() * 4) + 2) as NumberblockId);
          ai.id = nextSmallId;
          ai.kart.setDriver(nextSmallId);
          ai.bumpCooldown = 2.8;
          ai.s = Math.min(this.track.length - 55, this.playerS + 85 + Math.random() * 45);
          ai.laneX = THREE.MathUtils.clamp((Math.random() - 0.5) * roadHalf * 1.2, -roadHalf + 2.4, roadHalf - 2.4);
          ai.targetLaneX = ai.laneX;
          ai.homeLane = ai.laneX;
        }
        if (this.physicsRaceReady) {
          this.physicsWorld.teleportKart(ai.physicsId, ai.s, ai.laneX, this.track);
        }
        return;
      } else if (resolvedBump.valid) {
        const added = resolvedBump.right;
        const rem = Math.max(1, B - added) as NumberblockId;
        this.combinedFriendThisRace = true;
        this.equationsSolved++;

        ai.id = rem;
        ai.kart.setDriver(rem);
        ai.vy = 9.0;
        ai.bumpCooldown = 3.0;
        if (this.physicsRaceReady) {
          this.physicsWorld.jumpKart(ai.physicsId, 9.0);
        }

        this.triggerMathDrama(
          {
            left: A,
            operator: '+',
            right: added,
            result: resolvedBump.result,
            title: 'BUILD TO TWENTY!',
            subtitle: 'Two Tens! Super Twenty Blast Off!',
            voiceLine: '',
            color: NUMBERBLOCK_SPECS[20].primaryColor,
            dramatic: true,
          },
          resolvedBump.result,
          playerWorldPos,
          { poppedCount: 0, poppedColor: NUMBERBLOCK_SPECS[20].primaryColor, isSubtraction: false, grantBoost: true }
        );
        this.setCommentary(`${A} + ${added} = ${resolvedBump.result}! Two Tens! Blast off!`);
        return;
      } else {
        ai.bumpCooldown = 2.5;
        ai.vy = 7.5;
        if (this.physicsRaceReady) {
          this.physicsWorld.jumpKart(ai.physicsId, 7.5);
        }
        this.bumpAnimTimer = 0.45;
        this.sound.playUiClick();
        this.particles.emitMathMagic(playerWorldPos, '#FFD54F', 12);
        this.setCommentary('Twenty is FULL POWER! Try a ÷ gate or rock to split!');
        return;
      }
    }
  }

  private updatePoppedActors(dt: number): void {
    if (this.poppedActors.length === 0) return;
    for (let i = this.poppedActors.length - 1; i >= 0; i--) {
      const actor = this.poppedActors[i];
      actor.life -= dt;
      if (actor.life <= 0) {
        this.sceneManager.scene.remove(actor.mesh);
        this.disposeObjectTree(actor.mesh);
        this.poppedActors.splice(i, 1);
        continue;
      }

      actor.velocity.y -= 21.0 * dt;
      actor.mesh.position.addScaledVector(actor.velocity, dt);
      if (actor.mesh.position.y < actor.groundY) {
        actor.mesh.position.y = actor.groundY;
        if (actor.velocity.y < -1.5) {
          actor.velocity.y = -actor.velocity.y * 0.52;
          actor.velocity.x *= 0.78;
          actor.velocity.z *= 0.78;
        } else {
          actor.velocity.y = 0;
        }
      }
      actor.mesh.rotation.x += actor.rotVel.x * dt;
      actor.mesh.rotation.y += actor.rotVel.y * dt;
      actor.mesh.rotation.z += actor.rotVel.z * dt;

      if (actor.life < 0.45) {
        const s = Math.max(0.05, actor.life / 0.45);
        actor.mesh.scale.setScalar(s);
      }
    }
  }

  private clearPoppedActors(): void {
    for (const actor of this.poppedActors) {
      this.sceneManager.scene.remove(actor.mesh);
      this.disposeObjectTree(actor.mesh);
    }
    this.poppedActors = [];
  }

  private disposeObjectTree(root: THREE.Object3D): void {
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Sprite) {
        if (
          'geometry' in obj &&
          obj.geometry instanceof THREE.BufferGeometry &&
          !AssetLibrary.isSharedAsset(obj.geometry)
        ) {
          geos.add(obj.geometry);
        }
        const matList = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of matList) {
          if (m && !AssetLibrary.isSharedAsset(m)) mats.add(m);
        }
      }
    });
    for (const g of geos) g.dispose();
    for (const m of mats) {
      if (
        'map' in m &&
        m.map instanceof THREE.Texture &&
        !AssetLibrary.isSharedAsset(m.map)
      ) {
        m.map.dispose();
      }
      m.dispose();
    }
  }

  private initPhysicsForActiveRace(): void {
    if (this.disposed || !VehiclePhysicsWorld.isReady()) {
      this.physicsRaceReady = false;
      return;
    }
    this.physicsWorld.resetForTrack(this.track);
    this.physicsWorld.addKart('player', this.playerS, this.playerLane, this.track);
    for (const ai of this.aiRacers) {
      this.physicsWorld.addKart(ai.physicsId, ai.s, ai.laneX, this.track);
    }
    this.physicsRaceReady = true;
  }

  private spawnPhysicsPoppedBlocks(
    worldPos: THREE.Vector3,
    count: number,
    colorHex: string,
    sample: TrackSample
  ): void {
    const spawnCount = Math.min(6, Math.max(1, count));
    for (let i = 0; i < spawnCount; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const spread = 0.35 + (i % 3) * 0.25;
      const spawnPos = worldPos
        .clone()
        .addScaledVector(sample.right, side * spread)
        .addScaledVector(sample.up, 0.95 + (i % 2) * 0.3);

      const group = new THREE.Group();
      const useSoftwareFallback = isSoftwareGpuDetected();
      const geom = new RoundedBoxGeometry(0.52, 0.52, 0.52, useSoftwareFallback ? 1 : 2, 0.08);
      const mat = useSoftwareFallback
        ? new THREE.MeshStandardMaterial({
            color: colorHex,
            roughness: 0.24,
          })
        : new THREE.MeshPhysicalMaterial({
            color: colorHex,
            clearcoat: 0.72,
            clearcoatRoughness: 0.16,
            roughness: 0.24,
          });
      const cube = new THREE.Mesh(geom, mat);
      cube.castShadow = true;
      group.add(cube);
      group.position.copy(spawnPos);
      this.sceneManager.scene.add(group);

      const vel = new THREE.Vector3()
        .copy(sample.right)
        .multiplyScalar(side * (4.2 + Math.random() * 4.5))
        .addScaledVector(sample.tangent, -2.0 + Math.random() * 3.5);
      vel.y += 7.5 + Math.random() * 5.0;

      const angVel = new THREE.Vector3(
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14
      );

      const spawned = this.physicsWorld.spawnDebris(group, spawnPos, vel, angVel, 2.4, 0.26);
      if (!spawned) {
        this.poppedActors.push({
          mesh: group,
          velocity: vel,
          rotVel: angVel,
          life: 2.2,
          groundY: sample.position.y + 0.26,
        });
      }
    }
  }

  private syncPhysicsDebris(): void {
    const expired = this.physicsWorld.drainExpiredDebris();
    for (const mesh of expired) {
      this.sceneManager.scene.remove(mesh);
      this.disposeObjectTree(mesh);
    }
    const active = this.physicsWorld.getActiveDebris();
    for (const d of active) {
      d.mesh.position.copy(d.position);
      d.mesh.quaternion.copy(d.quaternion);
      d.mesh.scale.setScalar(d.scale);
    }
  }

  private clearPhysicsDebris(): void {
    const active = this.physicsWorld.getActiveDebris();
    for (const d of active) {
      this.sceneManager.scene.remove(d.mesh);
      this.disposeObjectTree(d.mesh);
    }
    const expired = this.physicsWorld.drainExpiredDebris();
    for (const mesh of expired) {
      this.sceneManager.scene.remove(mesh);
      this.disposeObjectTree(mesh);
    }
  }

  /**
   * Consolidated AI racing & personality engine (merges physics & kinematic paths
   * and drives distinct character behaviors from shared/data/tuning.json!).
   */
  private stepAiRacers(dt: number, playerBaseCruise: number, physicsMode: boolean): void {
    const roadHalf = this.track.roadHalfWidth;
    const maxLane = roadHalf - 2.1;
    const magnetFactor = THREE.MathUtils.clamp(
      this.settings.numberMagnetStrength / 100,
      0,
      1
    );

    for (const ai of this.aiRacers) {
      if (ai.bumpCooldown > 0) ai.bumpCooldown = Math.max(0, ai.bumpCooldown - dt);
      if (ai.boostTimer > 0) ai.boostTimer = Math.max(0, ai.boostTimer - dt);

      const traits = AI_TRAITS_BY_ID[ai.id] ?? DEFAULT_AI_TRAITS;

      let deltaS = ai.s - this.playerS;
      let rubber = 0;

      if (this.mode === 'count-cruise' || ai.isFriendlyHelper) {
        if (magnetFactor === 0 || this.mode !== 'count-cruise') {
          if (deltaS < -35 && this.playerS < this.track.length - 85) {
            ai.s = Math.min(this.track.length - 30, this.playerS + 110 + Math.random() * 40);
            ai.laneX = THREE.MathUtils.clamp(
              (Math.random() * 2 - 1) * maxLane * 0.85,
              -maxLane,
              maxLane
            );
            ai.targetLaneX = ai.laneX;
            ai.homeLane = ai.laneX;
            if (physicsMode) {
              this.physicsWorld.teleportKart(ai.physicsId, ai.s, ai.laneX, this.track);
            }
            deltaS = ai.s - this.playerS;
          }
        } else {
          const maxAhead = 65;
          const minBehind = -12;
          if (deltaS > maxAhead) rubber = -playerBaseCruise * 0.34 * magnetFactor;
          else if (deltaS < minBehind) rubber = playerBaseCruise * 0.44 * magnetFactor;
        }
      } else {
        if (deltaS > 95) rubber = -playerBaseCruise * 0.14;
        else if (deltaS < -55) rubber = playerBaseCruise * 0.18;
      }

      // Personality pace cadence (One eager bursts, Seven lucky surges, Ten boost-hunter!)
      let personalitySpeedMult = 1.0;
      if (ai.countsInStandings) {
        if (traits.personality === 'eager') {
          personalitySpeedMult = 1.0 + Math.sin(this.elapsedTime * 1.4 + ai.phase) * 0.045;
        } else if (traits.personality === 'boost-hunter' || traits.personality === 'speedster') {
          personalitySpeedMult = 1.03;
        } else if (traits.personality === 'lucky') {
          if (Math.sin(this.elapsedTime * 0.65 + ai.phase) > 0.96 && ai.boostTimer <= 0) {
            ai.boostTimer = 1.1;
          }
        }
      }

      const baseAiSpeed = playerBaseCruise * ai.speedFactor * personalitySpeedMult;
      const targetSpeed =
        physicsMode && ai.s >= this.track.length - 14
          ? 0
          : Math.max(7.5, baseAiSpeed + rubber + (ai.boostTimer > 0 ? 4.5 : 0));

      let desiredLane = ai.homeLane;
      const ddxAhead = this.track.getCurvatureAt(ai.s + 14);
      const absCurv = Math.abs(ddxAhead);

      // AI corner drifting scaled by character driftSkill (Eight, Ten, Twelve, Fourteen, Eighteen...)
      const shouldDriftCorner =
        ai.countsInStandings &&
        absCurv > 0.0022 &&
        ai.yOffset <= 0.15 &&
        traits.driftSkill >= 0.58;
      if (shouldDriftCorner) {
        ai.isDrifting = true;
        ai.driftAccum = Math.min(1.6, (ai.driftAccum ?? 0) + dt * traits.driftSkill);
      } else {
        if (ai.isDrifting && (ai.driftAccum ?? 0) >= 0.65) {
          ai.boostTimer = Math.max(ai.boostTimer, 0.9 + traits.driftSkill * 0.55);
        }
        ai.isDrifting = false;
        ai.driftAccum = 0;
      }

      if (ai.countsInStandings) {
        ai.laneTimer -= dt;
        if (ai.laneTimer <= 0) {
          ai.laneTimer = 3.6 + (1.0 - traits.aggression) * 2.4 + ((ai.id * 0.37) % 1.2);
          if (traits.personality === 'bold' || traits.personality === 'powerhouse') {
            // Eight & Sixteen: bold center-road line holders
            ai.homeLane = Math.sin(this.elapsedTime * 0.28 + ai.phase) * (maxLane * 0.24);
          } else if (traits.personality === 'steady' || traits.personality === 'zen-master') {
            // Four & Twelve: crisp tidy racing line
            ai.homeLane = Math.sin(this.elapsedTime * 0.22 + ai.phase) * (maxLane * 0.36);
          } else {
            ai.homeLane = Math.sin(this.elapsedTime * 0.38 + ai.phase) * (maxLane * 0.58);
          }
        }
        const apexLane = THREE.MathUtils.clamp(-ddxAhead * 3600, -maxLane * 0.72, maxLane * 0.72);
        const curveWeight = Math.min(1, absCurv * 420 * traits.lineAccuracy);
        desiredLane = THREE.MathUtils.lerp(ai.homeLane, apexLane, curveWeight);

        // Player spacing: bold racers (Eight) defend closer while courteous racers give generous room
        const passClearance = THREE.MathUtils.lerp(4.4, 3.1, traits.aggression);
        if (
          -10.0 <= deltaS &&
          deltaS <= 22.0 &&
          Math.abs(ai.laneX - this.playerLane) < passClearance
        ) {
          if (traits.personality === 'bold' && deltaS > 2 && deltaS < 14) {
            // Eight holds center road boldly without ramming
            desiredLane = THREE.MathUtils.clamp(desiredLane * 0.5, -maxLane * 0.35, maxLane * 0.35);
          } else {
            const rightRoom = maxLane - this.playerLane;
            const leftRoom = this.playerLane - -maxLane;
            desiredLane =
              rightRoom >= leftRoom
                ? Math.min(maxLane, this.playerLane + 4.4)
                : Math.max(-maxLane, this.playerLane - 4.4);
          }
        }
      } else if (
        this.mode === 'count-cruise' &&
        magnetFactor >= 0.4 &&
        ai.bumpCooldown <= 0 &&
        deltaS > 3 &&
        deltaS < THREE.MathUtils.lerp(10, 28, magnetFactor)
      ) {
        desiredLane = THREE.MathUtils.lerp(
          ai.homeLane,
          THREE.MathUtils.clamp(this.playerLane, -maxLane, maxLane),
          magnetFactor * 0.65
        );
      }

      // AI-to-AI Separation & Pack Spread
      for (const other of this.aiRacers) {
        if (other === ai) continue;
        const aheadDs = other.s - ai.s;
        if (0 <= aheadDs && aheadDs < 12.0 && Math.abs(desiredLane - other.laneX) < 3.4) {
          const rightOpen = maxLane - other.laneX;
          const leftOpen = other.laneX - -maxLane;
          desiredLane =
            rightOpen >= leftOpen
              ? Math.min(maxLane, other.laneX + 3.8)
              : Math.max(-maxLane, other.laneX - 3.8);
        }
        if (!physicsMode && Math.abs(aheadDs) < 3.2 && Math.abs(ai.laneX - other.laneX) < 2.2) {
          const pushDir =
            ai.laneX !== other.laneX
              ? ai.laneX > other.laneX
                ? 1
                : -1
              : ai.phase >= other.phase
                ? 1
                : -1;
          ai.laneX = THREE.MathUtils.clamp(ai.laneX + pushDir * 4.5 * dt, -maxLane, maxLane);
        }
      }

      // Hazard avoidance + Boost/Ramp seeking scaled by character personality (Seven, Ten, Fourteen!)
      const isBoostSeeker =
        traits.personality === 'boost-hunter' ||
        traits.personality === 'lucky' ||
        traits.personality === 'daredevil' ||
        traits.personality === 'speedster';
      const mudImmune = ai.id === 4 || ai.id === 16;
      const rampSeekWindow = isBoostSeeker ? 7.8 : 5.5;
      let hazardAvoidLane: number | null = null;
      let rampSeekLane: number | null = null;

      for (const f of this.track.features) {
        if (f.type === 'rock' || (ai.countsInStandings && !mudImmune && f.type === 'mud-puddle')) {
          const ds = f.z - ai.s;
          if (ds > 0 && ds < 22) {
            const hazardLane = f.laneX * roadHalf;
            if (Math.abs(ai.laneX - hazardLane) < 3.4) {
              hazardAvoidLane = hazardLane >= 0 ? -5.0 : 5.0;
            }
          }
        } else if (f.type === 'ramp') {
          const dsAhead = f.z - ai.s;
          if (
            ai.countsInStandings &&
            dsAhead >= 4 &&
            dsAhead < (isBoostSeeker ? 34 : 26) &&
            Math.abs(ai.laneX - f.laneX * roadHalf) < rampSeekWindow
          ) {
            rampSeekLane = f.laneX * roadHalf;
          }
          const hitRamp = physicsMode
            ? ai.s >= f.z + 0.2 && ai.s <= f.z + 3.0 && ai.yOffset <= 0.15
            : Math.abs(f.z - ai.s) < 2.2 && ai.yOffset <= 0.05;
          if (hitRamp && Math.abs(ai.laneX - f.laneX * roadHalf) < 2.5) {
            if (physicsMode) {
              this.physicsWorld.launchOffRamp(ai.physicsId, 14.5, this.track.sampleAt(ai.s));
            } else {
              ai.vy = 14.5;
            }
            ai.boostTimer = Math.max(ai.boostTimer, isBoostSeeker ? 1.65 : 1.2);
          }
        }
      }
      if (hazardAvoidLane !== null) {
        desiredLane = hazardAvoidLane;
      } else if (rampSeekLane !== null) {
        desiredLane = rampSeekLane;
      }

      ai.targetLaneX = THREE.MathUtils.clamp(desiredLane, -maxLane, maxLane);

      if (physicsMode) {
        const steerHint = THREE.MathUtils.clamp((ai.targetLaneX - ai.laneX) * 0.25, -1, 1);
        this.physicsWorld.updateKartDrive(ai.physicsId, {
          targetSpeed,
          desiredLaneX: ai.targetLaneX,
          steerInput: steerHint,
          isDrifting: Boolean(ai.isDrifting),
          driftPressed: Boolean(ai.isDrifting),
          isInMud: false,
          isJumping: false,
          trackSample: this.track.sampleAt(ai.s),
          lockToGrid: false,
        });
      } else {
        ai.currentSpeed = THREE.MathUtils.lerp(
          ai.currentSpeed || targetSpeed,
          targetSpeed,
          1 - Math.exp(-3.5 * dt)
        );
        ai.s = Math.min(this.track.length - 12, ai.s + ai.currentSpeed * dt);

        const prevLane = ai.laneX;
        ai.laneX = THREE.MathUtils.lerp(
          ai.laneX,
          ai.targetLaneX,
          1 - Math.exp(-(2.8 + traits.lineAccuracy * 1.4) * dt)
        );
        ai.laneX = THREE.MathUtils.clamp(ai.laneX, -maxLane, maxLane);

        if (ai.yOffset > 0 || ai.vy > 0) {
          const prevVy = ai.vy;
          ai.vy -= 28 * dt;
          ai.yOffset += ai.vy * dt;
          if (ai.yOffset <= 0) {
            if (prevVy < -4.5) {
              ai.kart.triggerLandingSquash(Math.abs(prevVy));
            }
            ai.yOffset = 0;
            ai.vy = 0;
          }
        }

        const latVel = (ai.laneX - prevLane) / Math.max(dt, 0.001);
        const driftYaw = ai.isDrifting ? Math.sign(-ddxAhead || 1) * 0.26 : 0;
        const yawOffset = Math.atan2(latVel, Math.max(ai.currentSpeed, 8)) + driftYaw;
        this.placeKartOnTrack(ai.kart, ai.s, ai.laneX, ai.yOffset, yawOffset);
        ai.kart.group.userData.suspensionTelemetry = this.neutralTelemetry;

        const steerVisual = THREE.MathUtils.clamp(-latVel * 0.06, -0.45, 0.45);
        const aiAnimState: NumberblockAnimState =
          ai.yOffset > 0.25
            ? 'airborne'
            : ai.boostTimer > 0
              ? 'boost'
              : ai.isDrifting || Math.abs(steerVisual) > 0.28
                ? 'drift'
                : 'racing';
        ai.kart.update(
          dt,
          this.elapsedTime + ai.phase,
          ai.currentSpeed,
          steerVisual,
          ai.yOffset > 0.1,
          aiAnimState,
          ai.yOffset
        );
      }
    }
  }

  /**
   * Spawns a smooth in-world Drive-Through Answer Gate (`fork-choice`) ~56m ahead
   * when `settings.driveThroughQuizzes` is enabled so races never need to stop
   * for a full-screen modal mid-lap!
   */
  private spawnDriveThroughAnswerGate(slotNum: 1 | 2): void {
    const targetZ = Math.min(this.track.length - 65, this.playerS + 58);
    if (targetZ <= this.playerS + 26) return;

    // If a fork-choice gate already exists nearby ahead, let the player drive through it!
    for (const f of this.track.features) {
      if (f.type === 'fork-choice' && !f.triggered && Math.abs(f.z - targetZ) < 75) {
        return;
      }
    }

    const cur = this.currentNumber;
    let feat: TrackFeature;
    if (this.mode === 'count-cruise') {
      const targetDots = clampNumberblockId(2 + Math.floor(Math.random() * 4));
      const distractor = clampNumberblockId(targetDots >= 5 ? targetDots - 1 : targetDots + 1);
      const putCorrectLeft = Math.random() < 0.5;
      feat = {
        id: `drive-thru-fork-${slotNum}-${Math.round(targetZ)}`,
        type: 'fork-choice',
        z: targetZ,
        laneX: 0,
        triggered: false,
        forkKind: 'subitize',
        forkPrompt: `DRIVE THROUGH ${targetDots}!`,
        forkVisualCount: targetDots,
        forkLeftValue: putCorrectLeft ? targetDots : distractor,
        forkRightValue: putCorrectLeft ? distractor : targetDots,
        forkLeftOp: '+',
        forkRightOp: '+',
      };
    } else if (this.mode === 'times-share') {
      const canMul = cur <= 10;
      const opLeft: MathOperator = canMul ? '×' : '÷';
      const opRight: MathOperator = cur > 1 ? '÷' : '×';
      const leftVal = opLeft === '×' ? (cur * 3 <= 20 ? 3 : 2) : 2;
      const rightVal = opRight === '÷' ? 2 : 2;
      feat = {
        id: `drive-thru-fork-${slotNum}-${Math.round(targetZ)}`,
        type: 'fork-choice',
        z: targetZ,
        laneX: 0,
        triggered: false,
        forkKind: 'factor',
        forkPrompt: `PICK A MAGIC RAY GATE!`,
        forkLeftValue: leftVal,
        forkRightValue: rightVal,
        forkLeftOp: opLeft,
        forkRightOp: opRight,
      };
    } else {
      const target = cur < 10 ? 10 : 20;
      const needed = Math.max(1, target - cur);
      const wrong = needed > 1 ? needed - 1 : needed + 1;
      const putCorrectLeft = Math.random() < 0.5;
      feat = {
        id: `drive-thru-fork-${slotNum}-${Math.round(targetZ)}`,
        type: 'fork-choice',
        z: targetZ,
        laneX: 0,
        triggered: false,
        forkKind: 'bond',
        forkPrompt: `MAKE ${target}! (${cur} + ?)`,
        forkTarget: target,
        forkLeftValue: putCorrectLeft ? needed : wrong,
        forkRightValue: putCorrectLeft ? wrong : needed,
        forkLeftOp: '+',
        forkRightOp: '+',
      };
    }

    this.track.features.push(feat);
    this.track.buildForkChoiceGate(feat);
  }

  // =========================================================================
  // Pit-Stop & Finish Logic
  // =========================================================================

  private triggerPitStopChallenge(): void {
    this.cancelDramaSequence();
    this.exitPhotoModeIfActive();
    this.desktopHud?.setVisible(false);
    this.sceneManager.setCinemaParams(0, 12, 0);
    this.ui.hideForkBanner();
    this.sound.setBoostIntensity(false);
    this.pitStopSolved = false;
    this.pitStopMisses = 0;
    this.pitStopIsWarmup = false;
    this.pauseController.setReason('pitstop', true);
    this.screen = 'pitstop';

    // Clear held inputs cleanly
    this.keyboardInput = {
      left: false,
      right: false,
      jump: false,
      boost: false,
      drift: false,
      power: false,
      steerAnalog: 0,
    };
    this.touchInput = {
      left: false,
      right: false,
      jump: false,
      boost: false,
      drift: false,
      power: false,
      steerAnalog: 0,
      dragSteerX: null,
    };

    const question = this.buildPitStopQuestion();
    this.currentPitStop = question;
    this.pitStopFocusIndex = 0;
    this.ui.showPitStopQuiz(question);
    if (this.activeGamepad) {
      this.ui.setPitStopFocusIndex(0);
    }
    this.ui.setScreen('pitstop');
    this.sound.updateKartMotion(0, false, false);
    this.sound.playUiClick();
    this.sound.speakCharacter('announcer', question.voicePrompt, undefined, 'high');
  }

  private triggerRebuildArchChallenge(current: NumberblockId, target: NumberblockId): void {
    this.cancelDramaSequence();
    this.exitPhotoModeIfActive();
    this.desktopHud?.setVisible(false);
    this.sceneManager.setCinemaParams(0, 12, 0);
    this.ui.hideForkBanner();
    this.pitStopSolved = false;
    this.pitStopMisses = 0;
    this.pitStopIsWarmup = false;
    this.pendingRebuildTarget = target;
    this.pauseController.setReason('pitstop', true);
    this.screen = 'pitstop';

    this.keyboardInput = {
      left: false,
      right: false,
      jump: false,
      boost: false,
      drift: false,
      power: false,
      steerAnalog: 0,
    };
    this.touchInput = {
      left: false,
      right: false,
      jump: false,
      boost: false,
      drift: false,
      power: false,
      steerAnalog: 0,
      dragSteerX: null,
    };

    const missing = clampNumberblockId(Math.max(1, target - current));
    const question: PitStopQuestion = {
      prompt: `You have ${current}! How many more to get back to ${target}? (${current} + ? = ${target})`,
      voicePrompt: `Rebuild arch! You have ${NUMBER_WORDS[current]}. How many more do you need to make ${NUMBER_WORDS[target]}?`,
      visualType: 'rebuild-bond',
      filledCount: current,
      targetTotal: target,
      visualCount: missing,
      correctAnswer: missing,
      leftNum: current,
      operator: '+',
      rightNum: missing,
      choices: this.buildChoices(missing, 1, Math.max(missing + 3, target), '+', current, missing),
      accentColor: NUMBERBLOCK_SPECS[target].primaryColor,
      skillKey: target === 10 ? 'bonds-to-10' : 'add-sub',
    };

    this.currentPitStop = question;
    this.pitStopFocusIndex = 0;
    this.ui.showPitStopQuiz(question);
    if (this.activeGamepad) {
      this.ui.setPitStopFocusIndex(0);
    }
    this.ui.setScreen('pitstop');
    this.sound.updateKartMotion(0, false, false);
    this.sound.playUiClick();
    this.sound.speakCharacter('announcer', question.voicePrompt, undefined, 'high');
  }

  private buildMultDivPitStopQuestion(): PitStopQuestion {
    const multDivTemplates: Array<{
      left: number;
      op: MathOperator;
      right: number;
      answer: number;
      prompt: string;
      voice: string;
    }> = [
      { left: 3, op: '×', right: 2, answer: 6, prompt: '2 groups of 3 blocks! What is 3 × 2?', voice: 'Two groups of three! What is three times two?' },
      { left: 4, op: '×', right: 3, answer: 12, prompt: '3 groups of 4 blocks! What is 4 × 3?', voice: 'Three groups of four! What is four times three?' },
      { left: 5, op: '×', right: 2, answer: 10, prompt: '2 groups of 5 blocks! What is 5 × 2?', voice: 'Two groups of five! What is five times two?' },
      { left: 4, op: '×', right: 4, answer: 16, prompt: 'Big Square! What is 4 × 4?', voice: 'Big square! What is four times four?' },
      { left: 10, op: '×', right: 2, answer: 20, prompt: 'Two Tens! What is 10 × 2?', voice: 'Two tens! What is ten times two?' },
      { left: 12, op: '÷', right: 2, answer: 6, prompt: 'Share 12 into 2 equal teams! 12 ÷ 2 = ?', voice: 'Share twelve into two equal teams! What is twelve divided by two?' },
      { left: 12, op: '÷', right: 3, answer: 4, prompt: 'Share 12 into 3 equal teams! 12 ÷ 3 = ?', voice: 'Share twelve into three equal teams! What is twelve divided by three?' },
      { left: 18, op: '÷', right: 3, answer: 6, prompt: 'Share 18 into 3 equal teams! 18 ÷ 3 = ?', voice: 'Share eighteen into three equal teams! What is eighteen divided by three?' },
      { left: 20, op: '÷', right: 2, answer: 10, prompt: 'Share 20 into 2 equal teams! 20 ÷ 2 = ?', voice: 'Share twenty into two equal teams! What is twenty divided by two?' },
    ];
    const picked = multDivTemplates[Math.floor(Math.random() * multDivTemplates.length)];
    return {
      prompt: picked.prompt,
      voicePrompt: picked.voice,
      visualType: 'equation',
      visualCount: picked.answer,
      leftNum: picked.left,
      operator: picked.op,
      rightNum: picked.right,
      correctAnswer: picked.answer,
      choices: this.buildChoices(picked.answer, 2, 20, picked.op, picked.left, picked.right),
      accentColor: NUMBERBLOCK_SPECS[clampNumberblockId(picked.answer)].primaryColor,
      skillKey: picked.op === '×' ? 'multiplication-arrays' : 'division-fair-share',
    };
  }

  private buildPitStopQuestion(): PitStopQuestion {
    const spec = NUMBERBLOCK_SPECS[this.currentNumber];

    if (this.mode === 'count-cruise') {
      // Offer interactive 10-Frame Builder when Count Goal >= 10 on alternate Pit-Stops!
      if (this.settings.maxCountTarget >= 10 && this.pitStopCountTriggered % 2 === 0) {
        const filled = (4 + Math.floor(Math.random() * 5)) as NumberblockId; // 4..8
        const needed = 10 - filled;
        return {
          prompt: `Fill the 10-Frame! Tap empty slots: ${filled} + ? = 10`,
          voicePrompt: `Fill the ten frame! ${NUMBER_WORDS[filled]} needs how many more to make ten?`,
          visualType: 'ten-frame',
          visualCount: needed,
          filledCount: filled,
          targetTotal: 10,
          correctAnswer: needed,
          choices: this.buildChoices(needed, 1, 9, '+', filled, needed),
          accentColor: NUMBERBLOCK_SPECS[filled].primaryColor,
          skillKey: 'bonds-to-10',
        };
      }

      const maxTapCount = Math.min(this.settings.maxCountTarget, 6);
      const tapCount = Math.min(
        maxTapCount,
        Math.max(2, 2 + Math.floor(Math.random() * Math.max(1, maxTapCount - 1)))
      ) as NumberblockId;
      const tapItemKind: 'blocks' | 'wheels' =
        this.pitStopCountTriggered % 2 === 1 ? 'blocks' : 'wheels';

      return {
        // Fix B5: Never leak the answer total in the prompt!
        prompt:
          tapItemKind === 'blocks'
            ? 'Tap each block to count!'
            : 'Tap each wheel to count!',
        voicePrompt:
          tapItemKind === 'blocks'
            ? 'Pit stop! Tap each colorful block to count!'
            : 'Pit stop! Tap each wheel to count!',
        visualType: 'tap-count',
        tapItemKind,
        visualCount: tapCount,
        correctAnswer: tapCount,
        choices: this.buildChoices(tapCount, 1, maxTapCount),
        accentColor: NUMBERBLOCK_SPECS[tapCount].primaryColor,
        skillKey: 'counting',
      };
    }

    if (this.mode === 'times-share') {
      return this.buildMultDivPitStopQuestion();
    }

    // Rally Math: optionally surface × / ÷ questions when raceMathOps === 'all-ops'
    if (this.settings.raceMathOps === 'all-ops' && Math.random() < 0.42) {
      return this.buildMultDivPitStopQuestion();
    }

    // Rally Math: Interactive 10-Frame Builder, wheel-counting, & live episode equations!
    const roll = Math.random();
    if (roll < 0.42) {
      const filled = (3 + Math.floor(Math.random() * 6)) as NumberblockId; // 3..8
      const needed = 10 - filled;
      return {
        prompt: `Fill the 10-Frame Pit Crew! ${filled} + ? = 10`,
        voicePrompt: `Fill the ten frame! ${NUMBER_WORDS[filled]} needs how many more to make ten?`,
        visualType: 'ten-frame',
        visualCount: needed,
        filledCount: filled,
        targetTotal: 10,
        correctAnswer: needed,
        choices: this.buildChoices(needed, 1, 9, '+', filled, needed),
        accentColor: NUMBERBLOCK_SPECS[filled].primaryColor,
        skillKey: 'bonds-to-10',
      };
    }

    if (roll < 0.68 && this.currentNumber <= 10) {
      const wheelCount = this.currentNumber;
      return {
        prompt: `Count the wheels on ${spec.name}'s car! How many?`,
        voicePrompt: `Count the wheels! How many wheels are on ${spec.name}'s car?`,
        visualType: 'count-wheels',
        visualCount: wheelCount,
        correctAnswer: wheelCount,
        choices: this.buildChoices(wheelCount, 1, 10),
        accentColor: spec.primaryColor,
        skillKey: 'counting',
      };
    }

    const cur = this.currentNumber;
    const templates: Array<{ left: number; op: '+' | '-'; right: number; answer: number }> = [
      { left: cur, op: cur <= 16 ? '+' : '-', right: 2, answer: cur <= 16 ? cur + 2 : cur - 2 },
      { left: 4, op: '+', right: 3, answer: 7 },
      { left: 10, op: '-', right: 1, answer: 9 },
      { left: 10, op: '+', right: 2, answer: 12 },
      { left: 12, op: '-', right: 3, answer: 9 },
      { left: 8, op: '+', right: 6, answer: 14 },
    ];
    const picked = templates[Math.floor(Math.random() * templates.length)];
    const opWord = picked.op === '+' ? 'plus' : 'minus';

    return {
      prompt: `Maths Magic Pit-Stop! What is ${picked.left} ${picked.op === '-' ? '−' : '+'} ${picked.right}?`,
      voicePrompt: `Pit stop! What is ${NUMBER_WORDS[picked.left as NumberblockId]} ${opWord} ${NUMBER_WORDS[picked.right as NumberblockId]}?`,
      visualType: 'equation',
      visualCount: picked.answer,
      leftNum: picked.left,
      operator: picked.op,
      rightNum: picked.right,
      correctAnswer: picked.answer,
      choices: this.buildChoices(picked.answer, 1, 20, picked.op, picked.left, picked.right),
      accentColor: spec.primaryColor,
      skillKey: 'add-sub',
    };
  }

  // Fix B4: Delegate directly to uniform balanced choice generator (~33.3% per slot + plausible distractors)!
  private buildChoices(
    correct: number,
    min: number,
    max: number,
    operation?: MathOperator,
    left?: number,
    right?: number
  ): number[] {
    return buildBalancedChoices(correct, min, max, Math.random, operation, left, right);
  }

  private finishRace(): void {
    this.cancelDramaSequence();
    this.exitPhotoModeIfActive();
    this.desktopHud?.setVisible(false);
    this.sceneManager.setCinemaParams(0, 12, 0);
    this.ui.hideForkBanner();
    this.screen = 'podium';
    this.pauseController.removeReason('user');
    this.pauseController.removeReason('pitstop');
    this.pauseController.removeReason('photo');
    this.ui.setRacePaused(false);
    this.sound.silenceSpatialSources();
    this.playerKart.setShieldActive(false, 0);
    this.ui.hideCountdown();
    this.ui.setSpeedLines(false);

    const place =
      this.mode === 'count-cruise' || this.mode === 'rebuild-rally'
        ? 1
        : this.computeRacePosition();
    const isOneSurpriseWin = this.currentNumber === 1 && place === 1;

    let starsEarned: number;
    if (this.mode === 'count-cruise') {
      starsEarned = this.blobsCollected >= 8 || this.bonusStars > 0 ? 3 : 2;
    } else if (this.mode === 'rebuild-rally') {
      starsEarned =
        this.perfectRebuildArches > 0 ||
        this.rebuiltArchesCount >= 2 ||
        this.bonusStars >= 2
          ? 3
          : 2;
    } else {
      const baseStars = place <= 3 ? 3 : place <= 7 ? 2 : 1;
      starsEarned = Math.min(3, baseStars + (this.blobsCollected >= 10 || this.bonusStars > 0 ? 1 : 0));
      starsEarned = Math.max(2, starsEarned); // Warm & encouraging for young players!
    }

    const earnedStickers: StickerId[] = ['first-rally'];
    if (this.highestCount >= 5) earnedStickers.push('count-to-five');
    if (this.highestCount >= 10) earnedStickers.push('count-to-ten');
    if (
      this.racedWithFourThisRace ||
      this.currentNumber === 4 ||
      this.startingNumber === 4
    ) {
      earnedStickers.push('four-wheel-drive');
    }
    if (this.combinedFriendThisRace) earnedStickers.push('friend-combiner');
    if (this.usedRampThisRace) earnedStickers.push('ramp-jumper');
    if (this.blobsCollected >= 10) earnedStickers.push('blob-collector');
    if (this.passedDoubleDipperThisRace) earnedStickers.push('double-dipper-hero');
    if (this.currentNumber === 1) earnedStickers.push('one-lifts-trophy');
    if (this.reachedTenThisRace || this.currentNumber >= 10) {
      earnedStickers.push('ten-rocket-star');
    }
    if (this.reachedTwelveThisRace || this.currentNumber === 12) {
      earnedStickers.push('super-rectangle-twelve');
    }
    if (this.reachedTwentyThisRace || this.currentNumber === 20 || this.highestCount >= 20) {
      earnedStickers.push('twenty-champion');
    }
    if (this.rebuiltArchesCount > 0) {
      earnedStickers.push('rebuild-hero');
    }
    if (this.perfectRebuildArches > 0) {
      earnedStickers.push('perfect-dodger');
    }

    const newlyUnlockedStickers = this.stickerStore.unlockMany(earnedStickers);
    this.ui.updateStickerBook(this.stickerStore.getUnlocked());

    const result: PodiumResult = {
      mode: this.mode,
      finisherNumber: this.currentNumber,
      startingNumber: this.startingNumber,
      place,
      starsEarned,
      blobsCollected: this.blobsCollected,
      equationsSolved: this.equationsSolved,
      highestCount: this.highestCount,
      isOneSurpriseWin,
      rebuiltCount: this.rebuiltArchesCount,
      perfectArches: this.perfectRebuildArches,
      newlyUnlockedStickers,
    };

    this.clearPhysicsDebris();
    this.physicsRaceReady = false;
    this.physicsWorld.dispose();

    // Place player kart proudly beside the spinning Golden Trophy
    const podiumS = this.track.length - 21;
    this.placeKartOnTrack(this.playerKart, podiumS, -3.2, 0, -0.42);
    this.playerKart.group.userData.suspensionTelemetry = this.neutralTelemetry;

    // Park AI rivals cleanly behind the trophy arch
    for (let i = 0; i < this.aiRacers.length; i++) {
      const ai = this.aiRacers[i];
      const row = Math.floor(i / 4);
      const col = i % 4;
      const parkS = this.track.length - 30 - row * 3.8;
      const parkLane = (col - 1.5) * 4.2;
      this.placeKartOnTrack(ai.kart, parkS, parkLane, 0, 0);
      ai.kart.group.userData.suspensionTelemetry = this.neutralTelemetry;
    }

    this.podiumOrbitAngle = 0.55;
    this.podiumConfettiTimer = 0;

    this.sound.updateKartMotion(0, false, false);
    this.sound.setFinalStretch(false);
    this.sound.setBoostIntensity(false);
    this.sound.startMusic('podium');
    this.sound.playFinishFanfare();
    this.sound.playCrowdCheer();

    if (this.currentNumber === 1) {
      this.sound.playClip(
        'one_wins_trophy',
        'Only ONE can lift the trophy! Hooray!',
        1,
        'high'
      );
    } else if (this.mode === 'count-cruise') {
      this.sound.playClip(
        'finish_celebrate',
        `Hooray! ${NUMBER_WORDS[this.currentNumber]} counted all the way to ${this.highestCount}!`,
        'announcer',
        'high'
      );
    } else {
      this.sound.playClip(
        'finish_celebrate',
        `Hooray! ${NUMBER_WORDS[this.currentNumber]} finished the Numberblock Rally!`,
        'announcer',
        'high'
      );
    }

    const burstPos = this.playerKart.group.position.clone().add(new THREE.Vector3(0, 2.2, 0));
    this.particles.emitConfetti(burstPos, 48);
    this.ultraWorld?.triggerFinishFireworks(this.playerKart.group.position);

    this.ui.showPodium(result);
    this.ui.setScreen('podium');
  }

  // =========================================================================
  // Helpers
  // =========================================================================

  private placeKartOnTrack(
    kart: RallyKartRig,
    s: number,
    laneWorldX: number,
    yOffset: number,
    yawOffset: number
  ): void {
    const sample = this.track.sampleAt(s);
    this.tempPos
      .copy(sample.position)
      .addScaledVector(sample.right, laneWorldX)
      .addScaledVector(sample.up, yOffset);
    kart.group.position.copy(this.tempPos);

    // Align smoothly with banked road surface normal + forward tangent + slight lateral steering yaw
    kart.group.up.copy(sample.up);
    this.tempForward.copy(sample.tangent);
    if (Math.abs(yawOffset) > 0.001) {
      this.tempForward.addScaledVector(sample.right, Math.sin(yawOffset) * 0.65).normalize();
    }
    this.tempLookTarget.copy(this.tempPos).add(this.tempForward);
    kart.group.lookAt(this.tempLookTarget);
  }

  private snapFollowCameraToPlayer(): void {
    const sample = this.track.sampleAt(this.playerS);
    // Run multiple small steps or direct update so camera starts behind kart immediately
    this.sceneManager.setCameraFollow(
      this.playerKart.group.position,
      sample.tangent,
      0.5,
      0.1,
      false
    );
    this.sceneManager.updateEnvironment(0.016, this.elapsedTime, this.playerKart.group.position);
  }

  private computeRacePosition(): number {
    let ahead = 0;
    for (const ai of this.aiRacers) {
      if (ai.countsInStandings && ai.s > this.playerS) ahead++;
    }
    return ahead + 1;
  }

  private syncHudImmediate(): void {
    const totalRacers =
      this.aiRacers.filter((ai) => ai.countsInStandings).length + 1;
    let abilityName: string | undefined;
    let abilityStatus: string | undefined;
    let abilityColor: string | undefined;
    let abilityTriggered: boolean | undefined;
    let shieldActive: boolean | undefined;

    if (this.settings.racerAbilities) {
      const ability = RACER_ABILITIES[this.currentNumber];
      abilityName = ability.name;
      abilityColor = ability.badgeColor;
      abilityTriggered = this.abilityFlashTimer > 0;
      shieldActive = this.shieldReady;

      if (this.abilityFlashTimer > 0 && this.abilityStatusText) {
        abilityStatus = this.abilityStatusText;
      } else if (ability.kind === 'rainbow-shield') {
        abilityStatus = this.shieldReady
          ? 'SHIELD READY'
          : `RECHARGE ${Math.max(1, Math.ceil(this.shieldRechargeTimer))}s`;
      } else if (ability.kind === 'blob-surge') {
        const target = this.currentNumber === 20 ? 5 : 4;
        abilityStatus = `${this.abilityBlobCounter}/${target} BLOBS`;
      } else if (ability.kind === 'lucky-dice') {
        abilityStatus = `ROLL ${Math.max(1, Math.ceil(this.abilityCooldownTimer))}s`;
      } else if (ability.kind === 'sneeze-jet') {
        abilityStatus = `JET ${Math.max(1, Math.ceil(this.abilityCooldownTimer))}s`;
      } else if (ability.kind === 'slipstream') {
        abilityStatus = 'DRAFT RIVAL';
      } else {
        abilityStatus = ability.shortTag;
      }
    }

    const exploreState = this.mode === 'explore' ? this.getExploreState() : null;
    const activeSpeedKmh =
      exploreState !== null
        ? exploreState.speedKmh
        : Math.round(this.playerSpeed * 2.2);

    const hud: HudState = {
      mode: this.mode,
      currentNumber: this.currentNumber,
      targetNumber: this.mode === 'rebuild-rally' ? this.startingNumber : undefined,
      countProgress: this.countProgress,
      countTarget: this.settings.maxCountTarget,
      blobsCollected: exploreState ? exploreState.blobsCollected : this.blobsCollected,
      racePosition: this.computeRacePosition(),
      totalRacers,
      trackProgress:
        this.mode === 'explore'
          ? 0
          : THREE.MathUtils.clamp((this.playerS - 14) / (this.track.length - 56), 0, 1),
      speedKmh: activeSpeedKmh,
      boostCharge: this.boostCharge,
      starsEarned: exploreState ? exploreState.stars : this.bonusStars,
      commentary: this.commentary,
      isBoosting:
        this.mode === 'explore'
          ? !this.exploreOnFoot && this.exploreKartBoostTimer > 0
          : (this.boostTimer > 0 || this.slipstreamBoostTimer > 0) && !this.activeDrama,
      driftCharge:
        this.mode === 'explore'
          ? THREE.MathUtils.clamp(this.exploreKartDriftTimer / 1.4, 0, 1)
          : this.driftCharge,
      driftTier:
        this.mode === 'explore'
          ? this.exploreKartDriftTimer >= 1.25
            ? 3
            : this.exploreKartDriftTimer >= 0.75
              ? 2
              : this.exploreKartDriftTimer >= 0.3
                ? 1
                : 0
          : this.driftTier,
      isPhotoMode: this.isPhotoMode,
      activeGamepad: this.activeGamepad,
      atmosphereTheme: this.settings.atmosphereTheme,
      weather: this.settings.weather,
      courseLayout: this.settings.courseLayout,
      abilityName,
      abilityStatus,
      abilityColor,
      abilityTriggered,
      shieldActive,
      activePowerCharge: this.activePowerCharge,
      activePowerReady: this.settings.racerAbilities && this.activePowerCharge >= 0.99,
      slipstreamCharge: this.slipstreamCharge,
      isSlipstreaming: this.isSlipstreaming,
      activeProfileId: mathProgressStore.getActiveProfileId(),
      coopP2Active: this.coopP2Active,
      surfaceType: this.activeSurfaceType,
      isPaused: this.pauseController.hasReason('user') && !this.isPhotoMode,
      exploreHud: exploreState,
    };
    this.ui.updateHud(hud);

    if (this.desktopHud && this.mode !== 'explore') {
      this.desktopHud.update(hud);
      const racers: Array<{ id: number; x: number; z: number; color: string; isPlayer: boolean }> =
        [];
      for (const ai of this.aiRacers) {
        racers.push({
          id: ai.id,
          x: ai.kart.group.position.x,
          z: ai.kart.group.position.z,
          color: NUMBERBLOCK_SPECS[ai.id].primaryColor,
          isPlayer: false,
        });
      }
      racers.push({
        id: this.currentNumber,
        x: this.playerKart.group.position.x,
        z: this.playerKart.group.position.z,
        color: NUMBERBLOCK_SPECS[this.currentNumber].primaryColor,
        isPlayer: true,
      });
      this.desktopHud.updateMinimap(racers);
    }
  }

  private grantBoost(duration: number): void {
    const mult =
      this.settings.racerAbilities && this.currentNumber === 18 ? 1.15 : 1.0;
    this.boostTimer = Math.max(this.boostTimer, duration * mult);
  }

  private resetAbilityState(forActiveRace: boolean): void {
    this.abilityFlashTimer = 0;
    this.abilityBlobCounter = 0;
    this.abilityStatusText = '';
    this.mudSlowTimer = 0;
    this.shieldRechargeTimer = 0;
    this.abilityCooldownTimer = 0;
    this.shieldReady = false;
    this.activePowerCharge = 0.45;
    this.slipstreamCharge = 0;
    this.slipstreamBoostTimer = 0;
    this.isSlipstreaming = false;

    if (forActiveRace && this.settings.racerAbilities) {
      if (this.currentNumber === 7 || this.currentNumber === 17) {
        this.shieldReady = true;
      } else if (this.currentNumber === 6) {
        this.abilityCooldownTimer = 12.0;
      } else if (this.currentNumber === 9) {
        this.abilityCooldownTimer = 14.0;
      }
      this.prevRacePosition = this.computeRacePosition();
    } else {
      this.prevRacePosition = 10;
    }

    this.playerKart.setShieldActive(
      forActiveRace && this.settings.racerAbilities && this.shieldReady,
      this.elapsedTime
    );
  }

  private applyPlayerNumberChange(nextVal: NumberblockId): void {
    this.currentNumber = nextVal;
    this.highestCount = Math.max(this.highestCount, nextVal);
    if (nextVal === 4) this.racedWithFourThisRace = true;
    if (nextVal >= 10) this.reachedTenThisRace = true;
    if (nextVal === 12) this.reachedTwelveThisRace = true;
    if (nextVal === 20) this.reachedTwentyThisRace = true;
    this.playerKart.setDriver(nextVal);

    this.abilityBlobCounter = 0;
    this.abilityStatusText = '';
    this.abilityFlashTimer = 0;
    this.shieldRechargeTimer = 0;

    if (this.settings.racerAbilities) {
      if (nextVal === 7 || nextVal === 17) {
        this.shieldReady = true;
        this.abilityCooldownTimer = 0;
        this.abilityFlashTimer = 1.4;
        this.abilityStatusText = 'SHIELD READY!';
      } else {
        this.shieldReady = false;
        this.abilityCooldownTimer = nextVal === 6 ? 12.0 : nextVal === 9 ? 14.0 : 0;
      }
    } else {
      this.shieldReady = false;
      this.abilityCooldownTimer = 0;
    }
    this.playerKart.setShieldActive(
      this.settings.racerAbilities && this.shieldReady,
      this.elapsedTime
    );
  }

  /**
   * Neon's Choreographed Bullet-Time Math Drama Director.
   * Orchestrates 2.15s of slow-motion camera swoop, music ducking, shockwave FX,
   * synchronized voiceover, kart morph flash, and reveal confetti!
   */
  private triggerMathDrama(
    event: MathEventPayload,
    targetId: NumberblockId,
    worldPos: THREE.Vector3,
    opts: {
      poppedCount: number;
      poppedColor: string;
      isSubtraction: boolean;
      grantBoost: boolean;
      boostDuration?: number;
      duration?: number;
      transformAt?: number;
    }
  ): void {
    const sample = this.track.sampleAt(this.playerS);
    const side = this.dramaSideSign === 1 ? -1 : 1;
    this.dramaSideSign = side;
    const boostDur = opts.boostDuration ?? 2.3;

    // If parent disabled Dramatic Slow-Mo, still show snappy physical jump-on / fly-off 3D animation!
    if (!this.settings.dramaticSlowMo) {
      this.applyPlayerNumberChange(targetId);
      this.playerKart.triggerTransformFlash(event.color);
      this.slowMoTimer = 0.65;
      if (opts.grantBoost) {
        this.grantBoost(boostDur);
      }
      if (opts.isSubtraction) {
        this.launchSplitFlights(event, targetId, side, 1.15, sample);
        if (opts.poppedCount > 0) {
          this.particles.emitPoppedBlocks(worldPos, opts.poppedCount, opts.poppedColor);
        }
        this.sound.playBumpSubtract();
      } else {
        this.launchCombineFlights(event, side, 0.36, sample);
        this.sound.playCombineMagic();
        this.particles.emitMathMagic(worldPos, event.color, 26);
        this.particles.emitConfetti(worldPos, 24);
      }
      this.sound.speakEquation(event.left, event.operator, event.right, event.result);
      this.ui.showMathBanner(event);
      return;
    }

    this.cancelDramaSequence();
    if (this.physicsRaceReady) {
      this.physicsWorld.dampForDrama();
    }
    const isCombineOp = event.operator === '+' || event.operator === '×';
    const transformAt = opts.transformAt ?? (isCombineOp ? 0.54 : 0.18);
    const duration = opts.duration ?? 2.20;

    this.activeDrama = {
      elapsed: 0,
      duration,
      event,
      targetId,
      transformed: false,
      revealed: false,
      sideSign: side,
      poppedCount: opts.poppedCount,
      poppedColor: opts.poppedColor,
      isSubtraction: opts.isSubtraction,
      grantBoost: opts.grantBoost,
      boostDuration: boostDur,
      transformAt,
    };

    // Beat 0: Bullet-time entry — duck music, bass whoosh, shockwave ring, cinema overlay & voiceover
    this.sound.setDramaSlowMo(true);
    this.sound.playDramaWhoosh();
    this.sound.speakEquation(event.left, event.operator, event.right, event.result);
    this.sceneManager.setBloomBoost(true);
    this.sceneManager.triggerCameraShake(0.24, 0.25);
    this.particles.emitDramaShockwave(worldPos, event.color);
    this.ui.showDramaCutscene(event);
    this.ui.setSpeedLines(false);

    // For + and ×: immediately spawn incoming 3D Numberblock(s) leaping in an arc ONTO the player's car!
    if (isCombineOp) {
      this.launchCombineFlights(event, side, transformAt, sample);
    }
  }

  private launchCombineFlights(
    event: MathEventPayload,
    sideSign: 1 | -1,
    duration: number,
    sample: { right: THREE.Vector3; tangent: THREE.Vector3 }
  ): void {
    if (event.operator === '×') {
      // Multiplication (A × M = C): spawn M - 1 glowing clones of A leaping symmetrically from left & right!
      const cloneCount = Math.min(4, Math.max(1, event.right - 1));
      const cloneId = clampNumberblockId(event.left);
      const colorHex = NUMBERBLOCK_SPECS[cloneId].primaryColor;
      for (let i = 0; i < cloneCount; i++) {
        const sign = i % 2 === 0 ? sideSign : -sideSign;
        const spread = 3.2 + Math.floor(i / 2) * 1.4;
        const fwd = 3.0 + (i % 2) * 0.9;
        this.spawnDramaFlight({
          id: cloneId,
          kind: 'leap-in',
          duration,
          startOffset: new THREE.Vector3(sign * spread, 0.9 + i * 0.2, fwd),
          endOffset: new THREE.Vector3(0, 1.75, 0.1),
          arcHeight: 2.8 + (i % 2) * 0.5,
          spinVel: new THREE.Vector3(1.4, sign * 7.5, -sign * 2.2),
          colorHex,
          sample,
        });
      }
    } else {
      // Addition (A + B = C): spawn exact Numberblock B leaping excitedly ONTO the driver's car!
      const addId = clampNumberblockId(event.right);
      const colorHex = NUMBERBLOCK_SPECS[addId].primaryColor;
      this.spawnDramaFlight({
        id: addId,
        kind: 'leap-in',
        duration,
        startOffset: new THREE.Vector3(sideSign * 3.4, 0.85, 3.2),
        endOffset: new THREE.Vector3(0, 1.8, 0.05),
        arcHeight: 3.0,
        spinVel: new THREE.Vector3(1.2, sideSign * 8.0, -sideSign * 2.4),
        colorHex,
        sample,
      });
    }
  }

  private launchSplitFlights(
    event: MathEventPayload,
    remainingId: NumberblockId,
    sideSign: 1 | -1,
    duration: number,
    sample: { right: THREE.Vector3; tangent: THREE.Vector3 }
  ): void {
    if (event.operator === '÷') {
      // Division (A ÷ D = C): launch D - 1 equal 3D teams of size C arcing cleanly inside the hero drama frame!
      const extraTeams = Math.min(4, Math.max(1, event.right - 1));
      const colorHex = NUMBERBLOCK_SPECS[remainingId].primaryColor;
      for (let i = 0; i < extraTeams; i++) {
        const sign = i % 2 === 0 ? sideSign : -sideSign;
        const lateral = 2.8 + Math.floor(i / 2) * 1.3;
        const fwd = 1.6 + (i % 2) * 0.8;
        this.spawnDramaFlight({
          id: remainingId,
          kind: 'fly-off',
          duration,
          startOffset: new THREE.Vector3(sign * 0.35, 1.85, 0.15),
          endOffset: new THREE.Vector3(sign * lateral, 0.65, fwd),
          arcHeight: 2.35 + (i % 2) * 0.45,
          spinVel: new THREE.Vector3(2.8, sign * 5.8, -sign * 4.2),
          colorHex,
          sample,
        });
      }
    } else {
      // Subtraction (A - B = C): throw the exact popped 3D Numberblock B + loose tire into the forward-side hero frame!
      const droppedId = clampNumberblockId(event.right);
      const colorHex = NUMBERBLOCK_SPECS[droppedId].primaryColor;
      this.spawnDramaFlight({
        id: droppedId,
        kind: 'fly-off',
        duration,
        startOffset: new THREE.Vector3(0, 1.85, 0.2),
        endOffset: new THREE.Vector3(sideSign * 3.3, 0.65, 1.7),
        arcHeight: 2.55,
        spinVel: new THREE.Vector3(3.4, sideSign * 6.5, -sideSign * 5.0),
        colorHex,
        sample,
      });
    }
  }

  private spawnDramaFlight(params: {
    id: NumberblockId;
    kind: 'leap-in' | 'fly-off';
    duration: number;
    startOffset: THREE.Vector3;
    endOffset: THREE.Vector3;
    arcHeight: number;
    spinVel: THREE.Vector3;
    colorHex: string;
    sample: { right: THREE.Vector3; tangent: THREE.Vector3 };
    anchorPos?: THREE.Vector3;
  }): void {
    const actorMode = params.kind === 'leap-in' ? 'leap' : 'pop';
    const mesh = createPoppedNumberblockActor(params.id, actorMode);
    const anchor = params.anchorPos ?? this.playerKart.group.position;
    mesh.position
      .copy(anchor)
      .addScaledVector(params.sample.right, params.startOffset.x)
      .addScaledVector(params.sample.tangent, params.startOffset.z);
    mesh.position.y += params.startOffset.y;
    this.sceneManager.scene.add(mesh);

    this.dramaFlights.push({
      mesh,
      kind: params.kind,
      elapsed: 0,
      duration: Math.max(0.25, params.duration),
      startOffset: params.startOffset,
      endOffset: params.endOffset,
      arcHeight: params.arcHeight,
      spinVel: params.spinVel,
      colorHex: params.colorHex,
      trailAccum: 0,
    });
  }

  private updateDramaFlights(
    dt: number,
    anchorPos: THREE.Vector3,
    rightVec: THREE.Vector3,
    fwdVec: THREE.Vector3
  ): void {
    for (let i = this.dramaFlights.length - 1; i >= 0; i--) {
      const f = this.dramaFlights[i];
      f.elapsed += dt;
      const t = THREE.MathUtils.clamp(f.elapsed / f.duration, 0, 1);

      // Ease-out for fly-off (bursts fast off car then hangs heroically in slow-mo),
      // Ease-in-out for leap-in (lifts off gracefully then accelerates into landing impact!)
      const eased =
        f.kind === 'fly-off'
          ? 1 - Math.pow(1 - t, 2.2)
          : t < 0.5
            ? 2 * t * t
            : 1 - Math.pow(-2 * t + 2, 2) / 2;

      const lx = THREE.MathUtils.lerp(f.startOffset.x, f.endOffset.x, eased);
      const lz = THREE.MathUtils.lerp(f.startOffset.z, f.endOffset.z, eased);
      // Parabolic jump arc + joyful little bounce at the tail of a fly-off landing
      let ly =
        THREE.MathUtils.lerp(f.startOffset.y, f.endOffset.y, eased) +
        Math.sin(t * Math.PI) * f.arcHeight;
      if (f.kind === 'fly-off' && t > 0.78) {
        const bt = (t - 0.78) / 0.22;
        ly += Math.sin(bt * Math.PI) * 1.15;
      }

      f.mesh.position
        .copy(anchorPos)
        .addScaledVector(rightVec, lx)
        .addScaledVector(fwdVec, lz);
      f.mesh.position.y += Math.max(0.15, ly);

      f.mesh.rotation.x += f.spinVel.x * dt;
      f.mesh.rotation.y += f.spinVel.y * dt;
      f.mesh.rotation.z += f.spinVel.z * dt;

      // Expressive scale pop on entry / smooth shrink on fusion or exit
      if (f.kind === 'leap-in') {
        const scale =
          t > 0.85
            ? THREE.MathUtils.lerp(1.18, 0.4, (t - 0.85) / 0.15)
            : 1.05 + Math.sin(t * Math.PI) * 0.2;
        f.mesh.scale.setScalar(scale);
      } else {
        const scale =
          t > 0.84
            ? THREE.MathUtils.lerp(1.15, 0.12, (t - 0.84) / 0.16)
            : 1.08 + Math.sin(t * Math.PI) * 0.22;
        f.mesh.scale.setScalar(scale);
      }

      // Luminous HDR stardust ribbon trail following the flying/leaping Numberblock
      f.trailAccum += dt;
      if (f.trailAccum >= 0.045) {
        f.trailAccum = 0;
        this.particles.emitFlightTrail(f.mesh.position, f.colorHex, 3);
      }

      if (t >= 1) {
        this.sceneManager.scene.remove(f.mesh);
        this.disposeObjectTree(f.mesh);
        this.dramaFlights.splice(i, 1);
      }
    }
  }

  private clearDramaFlights(): void {
    for (const f of this.dramaFlights) {
      this.sceneManager.scene.remove(f.mesh);
      this.disposeObjectTree(f.mesh);
    }
    this.dramaFlights = [];
  }

  private stepActiveDrama(dt: number): number {
    const drama = this.activeDrama;
    if (!drama) return dt;

    drama.elapsed += dt;
    const progress = THREE.MathUtils.clamp(drama.elapsed / drama.duration, 0, 1);

    const sample = this.track.sampleAt(this.playerS);
    const worldPos = this.track.getWorldPosition(
      this.playerS,
      this.playerLane / this.track.roadHalfWidth,
      this.playerY + 0.9
    );

    // Beat 1: Physical 3D transformation right on touchdown (+/×) or knock-off launch (-/÷)!
    if (!drama.transformed && drama.elapsed >= drama.transformAt) {
      drama.transformed = true;
      this.applyPlayerNumberChange(drama.targetId);
      this.playerKart.triggerTransformFlash(drama.event.color);
      this.sceneManager.triggerCameraShake(0.30, 0.28);

      if (drama.isSubtraction) {
        this.sound.playBumpSubtract();
        this.launchSplitFlights(
          drama.event,
          drama.targetId,
          drama.sideSign,
          Math.max(1.35, drama.duration - drama.elapsed - 0.08),
          sample
        );
        if (drama.poppedCount > 0) {
          this.particles.emitPoppedBlocks(worldPos, Math.min(10, drama.poppedCount), drama.poppedColor);
        }
      } else {
        this.sound.playCombineMagic();
        this.particles.emitDramaShockwave(worldPos, drama.event.color);
      }
      this.syncHudImmediate();
    }

    // Beat 2: Triumphant reveal chord + confetti shower
    const revealAt = Math.min(1.15, drama.duration * 0.54);
    if (!drama.revealed && drama.elapsed >= revealAt) {
      drama.revealed = true;
      this.sound.playDramaReveal();
      this.particles.emitConfetti(worldPos, 44);
      this.particles.emitMathMagic(worldPos, drama.event.color, 32);
    }

    // Beat 3 (2.20s): Snap back into full speed with turbo boost!
    if (drama.elapsed >= drama.duration) {
      const shouldBoost = drama.grantBoost;
      const boostDur = drama.boostDuration;
      this.cancelDramaSequence();
      if (shouldBoost) {
        this.grantBoost(boostDur);
        this.sound.playBoost();
      }
      return dt;
    }

    // Smooth bullet-time dilation: 0.12× through peak drama, ramping smoothly back to 1.0× at end
    if (progress < 0.80) {
      return dt * 0.12;
    }
    const ramp = (progress - 0.80) / 0.20;
    return dt * THREE.MathUtils.lerp(0.12, 1.0, ramp * ramp);
  }

  private cancelDramaSequence(): void {
    if (!this.activeDrama) return;
    const prev = this.activeDrama;
    this.activeDrama = null;
    if (prev.isExplore && !prev.transformed && !this.disposed && this.mode === 'explore' && this.screen === 'playing') {
      this.morphExploreNumber(prev.targetId, { silentSpeech: true });
    }
    this.sound.setDramaSlowMo(false);
    this.sceneManager.setBloomBoost(false);
    this.ui.hideDramaCutscene();
  }

  private triggerExploreCombineDrama(
    prev: NumberblockId,
    buddyNum: NumberblockId,
    nextId: NumberblockId,
    buddyWorldPos: THREE.Vector3,
    activePos: THREE.Vector3,
    activeHeading: number
  ): void {
    const nextSpec = NUMBERBLOCK_SPECS[nextId];
    const buddySpec = NUMBERBLOCK_SPECS[buddyNum];
    const event: MathEventPayload = {
      left: prev,
      operator: '+',
      right: buddyNum,
      result: nextId,
      title: `${prev} + ${buddyNum} = ${nextId}!`,
      subtitle: `${prev} plus ${buddyNum} equals ${nextId}!`,
      voiceLine: `${prev} plus ${buddyNum} makes ${nextId}!`,
      color: nextSpec.primaryColor,
      dramatic: true,
    };

    const fwd = new THREE.Vector3(Math.sin(activeHeading), 0, Math.cos(activeHeading)).normalize();
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x).normalize();

    const dx = buddyWorldPos.x - activePos.x;
    const dz = buddyWorldPos.z - activePos.z;
    let relRight = dx * right.x + dz * right.z;
    let relFwd = dx * fwd.x + dz * fwd.z;
    const sideSign: 1 | -1 = relRight >= 0 ? 1 : -1;
    if (Math.hypot(relRight, relFwd) < 1.2) {
      relRight = sideSign * 2.5;
      relFwd = 2.4;
    } else if (Math.abs(relRight) < 1.1) {
      relRight = sideSign * 1.8;
    }

    this.cancelDramaSequence();
    const duration = 1.85;
    const transformAt = 0.85;

    this.activeDrama = {
      elapsed: 0,
      duration,
      event,
      targetId: nextId,
      transformed: false,
      revealed: false,
      sideSign,
      poppedCount: 0,
      poppedColor: buddySpec.primaryColor,
      isSubtraction: false,
      grantBoost: false,
      boostDuration: 0,
      transformAt,
      isExplore: true,
      buddyNum,
      explorePrevNum: prev,
    };

    this.sound.setDramaSlowMo(true);
    this.sound.playDramaWhoosh();
    this.sound.speakEquation(prev, '+', buddyNum, nextId);
    this.sceneManager.setBloomBoost(true);
    this.sceneManager.triggerCameraShake(0.22, 0.22);
    this.particles.emitDramaShockwave(activePos, nextSpec.primaryColor);
    this.ui.showDramaCutscene(event);
    this.ui.setSpeedLines(false);

    this.spawnDramaFlight({
      id: buddyNum,
      kind: 'leap-in',
      duration: transformAt,
      startOffset: new THREE.Vector3(relRight, 0.45, relFwd),
      endOffset: new THREE.Vector3(0, this.exploreOnFoot ? 1.05 : 1.75, 0.05),
      arcHeight: 2.75,
      spinVel: new THREE.Vector3(1.1, sideSign * 7.6, -sideSign * 2.1),
      colorHex: buddySpec.primaryColor,
      sample: { right, tangent: fwd },
      anchorPos: activePos,
    });
  }

  private stepExploreDrama(dt: number): number {
    const drama = this.activeDrama;
    if (!drama || !drama.isExplore) return dt;

    drama.elapsed += dt;
    const progress = THREE.MathUtils.clamp(drama.elapsed / drama.duration, 0, 1);
    const activePos = this.exploreOnFoot ? this.explorePlayerPos : this.exploreKartPos;

    if (!drama.transformed && drama.elapsed >= drama.transformAt) {
      drama.transformed = true;
      this.morphExploreNumber(drama.targetId, { silentSpeech: true });
      if (this.exploreOnFoot && this.explorePlayerGrounded) {
        this.explorePlayerVy = 5.6;
        this.explorePlayerGrounded = false;
      }
      this.playerKart.triggerHappyHop();
      this.playerKart.triggerTransformFlash(drama.event.color);
      this.sceneManager.triggerCameraShake(0.28, 0.24);
      this.sound.playCombineMagic();
      this.particles.emitDramaShockwave(activePos, drama.event.color);
      this.particles.emitTapPop(activePos, drama.event.color);
      this.updateExploreProximityPrompt();
      this.syncHudImmediate();
    }

    const revealAt = Math.min(1.02, drama.duration * 0.56);
    if (!drama.revealed && drama.elapsed >= revealAt) {
      drama.revealed = true;
      this.sound.playDramaReveal();
      this.particles.emitConfetti(activePos, 44);
      this.particles.emitMathMagic(activePos, drama.event.color, 30);
    }

    if (drama.elapsed >= drama.duration) {
      this.cancelDramaSequence();
      this.syncHudImmediate();
      return dt;
    }

    if (progress < 0.78) {
      return dt * 0.14;
    }
    const ramp = (progress - 0.78) / 0.22;
    return dt * THREE.MathUtils.lerp(0.14, 1.0, ramp * ramp);
  }

  private setCommentary(line: string): void {
    this.commentary = line;
    this.commentaryTimer = 0;
  }

  private tryJump(canHop = true): void {
    if (this.disposed || this.screen !== 'playing' || this.pauseController.isPaused()) return;

    const isGrounded = this.physicsRaceReady
      ? this.physicsWorld.isKartGrounded('player') || this.playerY <= 0.12
      : this.playerY <= 0.001 && this.playerVy <= 0.01;
    const isAirAce =
      this.settings.racerAbilities &&
      (this.currentNumber === 2 ||
        this.currentNumber === 13 ||
        this.currentNumber === 14);
    const jumpVel = isAirAce ? 16.4 : 13.8;
    if (canHop && isGrounded) {
      this.playerVy = jumpVel;
      if (this.physicsRaceReady) {
        this.physicsWorld.jumpKart('player', jumpVel);
      }
      this.sound.playJump();
      this.playerKart.triggerHappyHop();
      const dustPos = this.track.getWorldPosition(
        this.playerS,
        this.playerLane / this.track.roadHalfWidth,
        0.15
      );
      this.particles.emitDust(dustPos, 5);
    } else if (canHop && this.physicsRaceReady) {
      // Buffer jump input for 120ms before landing!
      this.physicsWorld.requestBufferedJump('player', jumpVel);
    }

    if (this.boostCharge >= 0.85) {
      const spec = NUMBERBLOCK_SPECS[this.currentNumber];
      this.boostCharge = 0;
      this.grantBoost(2.2);
      this.sound.playBoost();
      const magicPos = this.track.getWorldPosition(
        this.playerS,
        this.playerLane / this.track.roadHalfWidth,
        this.playerY + 0.9
      );
      this.particles.emitMathMagic(magicPos, spec.primaryColor, 22);
      this.setCommentary('Turbo Rainbow Boost!');
    }
  }

  private cancelGarageTour(): void {
    this.garageTourSession++;
    for (const id of this.garageTourTimers) {
      window.clearTimeout(id);
    }
    this.garageTourTimers = [];
    this.garageKart.driverRig.highlightBlock(null);
    this.garageKart.highlightWheel(null);
    this.ui.updateGarageCountHighlight(null, this.selectedRacer);
  }

  private clearPitStopTimer(): void {
    if (this.pitStopResumeTimerId !== null) {
      window.clearTimeout(this.pitStopResumeTimerId);
      this.pitStopResumeTimerId = null;
    }
  }

  // =========================================================================
  // Open-World Numberland Explore Mode Simulation & Public API
  // =========================================================================

  private setPlayerKartOccupied(occupied: boolean): void {
    this.playerKart.setDriverOccupied(occupied);
  }

  private clearExplorePuzzleTimer(): void {
    if (this.explorePuzzleCloseTimer !== null) {
      window.clearTimeout(this.explorePuzzleCloseTimer);
      this.explorePuzzleCloseTimer = null;
    }
  }

  private playCountChimeSafe(step: number): void {
    const ext = this.sound as unknown as SoundEngineWave4Ext;
    if (typeof ext.playCountChime === 'function') {
      ext.playCountChime(step);
    } else {
      this.sound.playCountNote(step);
    }
  }

  private getExploreSeenIds(deckKey: string): Set<string> {
    let set = this.exploreAskedQuestionIds.get(deckKey);
    if (!set) {
      set = new Set<string>();
      this.exploreAskedQuestionIds.set(deckKey, set);
    }
    return set;
  }

  private recordExploreAskedQuestion(deckKey: string, questionId: string): void {
    const set = this.getExploreSeenIds(deckKey);
    set.delete(questionId);
    set.add(questionId);
  }

  private rebuildExploreActivatedPadsCache(): void {
    this.exploreAllActivatedPadsCache.clear();
    for (const id of this.exploreActivatedPads) this.exploreAllActivatedPadsCache.add(id);
    for (const id of this.exploreActivatedRealmPads) this.exploreAllActivatedPadsCache.add(id);
  }

  private persistExploreState(): void {
    const askedObj: Record<string, string[]> = {};
    for (const [key, set] of this.exploreAskedQuestionIds) {
      if (set.size > 0) {
        askedObj[key] = Array.from(set);
      }
    }
    mathProgressStore.saveIslandState({
      xp: this.exploreXp,
      explorerLevel: this.exploreLevel,
      stars: this.exploreStars,
      befriendedNpcs: Array.from(this.exploreBefriendedNpcs),
      completedQuestIds: Array.from(this.exploreCompletedQuestIds),
      openedChestIds: Array.from(this.exploreOpenedChestIds),
      activatedPadIds: Array.from(this.exploreActivatedPads),
      transformedDistrictIds: Array.from(this.exploreTransformedDistricts),
      collectedBlobIds: Array.from(this.exploreCollectedBlobIds),
      lastNumberId: this.currentNumber,
      unlockedRealmIds: Array.from(this.exploreUnlockedRealms),
      completedShrineIds: Array.from(this.exploreCompletedShrines),
      askedQuestionIds: askedObj,
      activatedRealmPads: Array.from(this.exploreActivatedRealmPads),
      openedRealmChests: Array.from(this.exploreOpenedRealmChests),
    });
  }

  private ensureExploreShadowMesh(groundY: number): void {
    if (!this.exploreShadowMesh) {
      const shadowTex = createContactShadowTexture();
      this.exploreShadowMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      });
      this.exploreShadowMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(1.85, 1.85),
        this.exploreShadowMat
      );
      this.exploreShadowMesh.rotation.x = -Math.PI / 2;
      this.exploreShadowMesh.userData.skipAO = true;
      this.sceneManager.scene.add(this.exploreShadowMesh);
    }
    this.exploreShadowMesh.visible = this.exploreOnFoot;
    this.exploreShadowMesh.position.set(
      this.explorePlayerPos.x,
      groundY + 0.04,
      this.explorePlayerPos.z
    );
    this.exploreShadowMesh.scale.setScalar(1);
  }

  private stopExploreCountAlong(): void {
    this.exploreCountAlongSession++;
    if (this.exploreCountAlongTimerId !== null) {
      window.clearTimeout(this.exploreCountAlongTimerId);
      this.exploreCountAlongTimerId = null;
    }
    this.exploreCountAlongActive = false;
    this.exploreCountAlongStep = 0;
    this.exploreCountAlongTotal = 0;
    this.explorePlayerRig?.highlightBlock(null);
  }

  private setupTitleExploreDiorama(): void {
    this.track.group.visible = false;
    if (this.ultraWorld) this.ultraWorld.group.visible = false;
    this.garageGroup.visible = false;
    this.setTitleKartsVisible(false);

    if (!this.exploreWorld) {
      this.exploreWorld = new ExploreWorld(
        this.settings.exploreRoamingCount,
        this.settings.exploreBuddyCollision
      );
      this.sceneManager.scene.add(this.exploreWorld.root);
    } else {
      this.exploreWorld.setRoamingBuddyCount(this.settings.exploreRoamingCount);
      this.exploreWorld.setBuddyCollisionMode(this.settings.exploreBuddyCollision);
    }
    this.exploreWorld.setAtmosphereTheme(this.settings.atmosphereTheme);
    this.exploreWorldIsTitlePreview = true;

    this.exploreBefriendedNpcs.clear();
    this.exploreCompletedQuestIds.clear();
    this.exploreOpenedChestIds.clear();
    this.exploreActivatedPads.clear();
    this.exploreActivatedRealmPads.clear();
    this.exploreAllActivatedPadsCache.clear();
    this.exploreTransformedDistricts.clear();
    this.exploreCollectedBlobIds.clear();
    this.exploreUnlockedRealms.clear();
    this.exploreCompletedShrines.clear();
    this.exploreCompletedRealmHosts.clear();
    this.exploreOpenedRealmChests.clear();
    this.exploreAskedQuestionIds.clear();

    const saved = mathProgressStore.loadIslandSave();
    let previewNum = this.selectedRacer;
    if (saved) {
      for (const npcId of saved.befriendedNpcs) {
        this.exploreBefriendedNpcs.add(npcId);
        const realm = EXPLORE_REALM_BY_NPC[npcId];
        if (realm) this.exploreUnlockedRealms.add(realm.id);
      }
      for (const rId of saved.unlockedRealmIds ?? []) this.exploreUnlockedRealms.add(rId);
      for (const rId of this.exploreUnlockedRealms) this.exploreWorld.setRealmUnlocked(rId, true, false);
      for (const qId of saved.completedQuestIds) this.exploreCompletedQuestIds.add(qId);
      for (const sId of saved.completedShrineIds ?? []) {
        this.exploreCompletedShrines.add(sId);
        this.exploreWorld.setShrineCompleted(sId, true);
      }
      for (const cId of saved.openedChestIds) this.exploreOpenedChestIds.add(cId);
      for (const cId of saved.openedRealmChests ?? []) {
        this.exploreOpenedRealmChests.add(cId);
        this.exploreWorld.setRealmChestOpened(cId, true);
      }
      for (const pId of saved.activatedPadIds) {
        this.exploreActivatedPads.add(pId);
        this.exploreWorld.setPadActivated(pId, true);
      }
      for (const pId of saved.activatedRealmPads ?? []) {
        this.exploreActivatedRealmPads.add(pId);
        this.exploreWorld.setPadActivated(pId, true);
        const rPad = EXPLORE_REALM_WEIGHT_PADS.find((rp) => rp.id === pId);
        if (rPad) {
          this.exploreWorld.applyDistrictTransform(rPad.districtId, false);
        }
      }
      this.rebuildExploreActivatedPadsCache();
      for (const dId of saved.transformedDistrictIds) {
        this.exploreTransformedDistricts.add(dId);
        this.exploreWorld.applyDistrictTransform(dId, false);
      }
      for (const bId of saved.collectedBlobIds) {
        this.exploreCollectedBlobIds.add(bId);
        this.exploreWorld.markBlobCollectedById(bId);
      }
      if (!this.userPickedRacerInGarage && saved.lastNumberId >= 1 && saved.lastNumberId <= 20) {
        previewNum = clampNumberblockId(saved.lastNumberId);
      }
    }

    const kartY = this.exploreWorld.sampleTerrainHeight(0, 56);
    this.exploreKartPos.set(0, kartY, 56);
    this.exploreKartHeading = Math.PI;
    this.playerKart.setDriver(previewNum);
    this.setPlayerKartOccupied(false);
    this.playerKart.group.position.copy(this.exploreKartPos);
    this.playerKart.group.rotation.order = 'YXZ';
    this.playerKart.group.rotation.set(0, this.exploreKartHeading, 0);
    this.playerKart.group.userData.suspensionTelemetry = this.neutralTelemetry;
    this.playerKart.group.visible = true;
    this.applyNightLightsToAllKarts();

    const playerY = this.exploreWorld.sampleTerrainHeight(3.2, 56);
    this.explorePlayerPos.set(3.2, playerY, 56);
    this.explorePlayerHeading = Math.PI;
    this.exploreOnFoot = true;

    if (this.explorePlayerRig && this.explorePlayerRig.id !== previewNum) {
      this.sceneManager.scene.remove(this.explorePlayerRig.group);
      this.explorePlayerRig.dispose();
      this.explorePlayerRig = null;
    }
    if (!this.explorePlayerRig) {
      this.explorePlayerRig = new NumberblockRig(previewNum, 0.54, undefined, 'hero');
      this.sceneManager.scene.add(this.explorePlayerRig.group);
    } else {
      this.explorePlayerRig.setLayoutOverride(undefined);
    }
    this.explorePlayerRig.group.position.copy(this.explorePlayerPos);
    this.explorePlayerRig.group.rotation.set(0, this.explorePlayerHeading, 0);
    this.explorePlayerRig.group.visible = true;
    this.ensureExploreShadowMesh(playerY);

    this.sceneManager.resetCameraFollow();
    this.sceneManager.setTitleIslandOrbitCamera(0.016, this.elapsedTime);
    this.exploreTempVecA.set(0, 2, 12);
    this.sceneManager.updateEnvironment(0.016, this.elapsedTime, this.exploreTempVecA);
  }

  private teardownExploreWorld(): void {
    this.cancelDramaSequence();
    this.clearDramaFlights();
    this.clearExplorePuzzleTimer();
    this.stopExploreCountAlong();
    this.sceneManager.setTerrainHeightProvider(null);
    this.gamepad.setPlayer2Enabled(false);
    this.sound.setMusicRealm(null);
    this.sound.setMusicPuzzleFocus(false);
    this.sound.silenceSpatialSources();
    this.exploreLastMusicRealm = null;
    this.exploreLastMusicPuzzleFocus = false;
    this.coopP2Active = false;
    this.coopP2Bubbling = false;
    this.coopP2KeyInput = { left: false, right: false, forward: false, backward: false, jump: false };

    if (this.exploreWorld) {
      this.exploreWorld.clearDialogueBlocks();
      this.sceneManager.scene.remove(this.exploreWorld.root);
      this.exploreWorld.dispose();
      this.exploreWorld = null;
    }
    // Dispose pooled Explore player Numberblock rigs cleanly
    for (const rig of this.exploreRigPool.values()) {
      this.sceneManager.scene.remove(rig.group);
      rig.dispose();
    }
    this.exploreRigPool.clear();
    if (this.explorePlayerRig) {
      this.sceneManager.scene.remove(this.explorePlayerRig.group);
      this.explorePlayerRig.dispose();
      this.explorePlayerRig = null;
    }
    this.exploreMarkerVersion++;
    this.cachedExploreMarkerVersion = -1;
    this.cachedExploreTeleportVersion = -1;
    this.cachedExploreStaticMarkers = [];
    this.cachedExploreTeleportPoints = [];
    this.exploreMarkersBuf = [];
    if (this.exploreShadowMesh) {
      this.sceneManager.scene.remove(this.exploreShadowMesh);
      this.exploreShadowMesh.geometry.dispose();
      this.exploreShadowMesh = null;
    }
    if (this.exploreShadowMat) {
      this.exploreShadowMat.map?.dispose();
      this.exploreShadowMat.dispose();
      this.exploreShadowMat = null;
    }

    this.exploreWorldIsTitlePreview = false;
    this.exploreBefriendedNpcs.clear();
    this.exploreCompletedQuestIds.clear();
    this.exploreOpenedChestIds.clear();
    this.exploreActivatedPads.clear();
    this.exploreActivatedRealmPads.clear();
    this.exploreAllActivatedPadsCache.clear();
    this.exploreTransformedDistricts.clear();
    this.exploreCollectedBlobIds.clear();
    this.exploreNpcVariantCounts.clear();
    this.exploreAskedQuestionIds.clear();
    this.exploreUnlockedRealms.clear();
    this.exploreCompletedShrines.clear();
    this.exploreCompletedRealmHosts.clear();
    this.exploreOpenedRealmChests.clear();
    this.exploreActivePuzzle = null;
    this.exploreActivePuzzleTarget = null;
    this.explorePuzzleAttempts = 0;
    this.explorePuzzleSolved = false;
    this.explorePuzzleFeedback = null;
    this.explorePadFeedback = null;
    this.explorePadFeedbackTimer = 0;
    this.exploreLastWrongPadId = null;
    this.exploreBouncePadCooldown = 0;
    this.exploreFootprintAccumDist = 0;
    this.exploreLayoutCols = undefined;
    this.exploreLayoutRows = undefined;
    this.exploreMorphPadOpen = false;
    this.exploreMorphMinimized = false;
    this.exploreWorldMapOpen = false;
    this.exploreHopAnim = null;
    this.exploreActivePrompt = null;
    this.exploreRecentToast = null;
    this.exploreToastTimer = 0;
    this.exploreBuddyImmunityMap = new WeakMap<object, number>();
  }

  private startExploreSession(): void {
    this.track.group.visible = false;
    if (this.ultraWorld) this.ultraWorld.group.visible = false;
    this.garageGroup.visible = false;
    this.disposeTitleKarts();
    this.disposeAiRacers();
    this.physicsRaceReady = false;
    this.physicsWorld.dispose();
    this.resetAbilityState(false);

    const reuseDiorama = Boolean(this.exploreWorld && this.exploreWorldIsTitlePreview);
    if (!reuseDiorama) {
      this.teardownExploreWorld();
      this.exploreWorld = new ExploreWorld(
        this.settings.exploreRoamingCount,
        this.settings.exploreBuddyCollision
      );
      this.sceneManager.scene.add(this.exploreWorld.root);
    } else {
      this.cancelDramaSequence();
      this.clearDramaFlights();
      this.clearExplorePuzzleTimer();
      this.stopExploreCountAlong();
      this.exploreWorldIsTitlePreview = false;
      this.exploreWorld!.setRoamingBuddyCount(this.settings.exploreRoamingCount);
      this.exploreWorld!.setBuddyCollisionMode(this.settings.exploreBuddyCollision);
    }
    this.exploreWorld!.setAtmosphereTheme(this.settings.atmosphereTheme);
    this.sceneManager.setTerrainHeightProvider((x, z) =>
      this.exploreWorld ? this.exploreWorld.getTerrainHeightAt(x, z) : 0
    );
    this.gamepad.setPlayer2Enabled(true);
    this.coopP2Active = false;
    this.coopP2Bubbling = false;
    this.coopP2NumberId = this.selectedRacer === 2 ? 1 : 2;
    this.coopP2Speed = 0;
    this.coopP2Vy = 0;
    this.coopP2Grounded = true;
    this.coopP2BounceCooldown = 0;
    this.coopP2WaveTimer = 0;
    this.exploreMarkerVersion++;

    this.exploreXp = 0;
    this.exploreLevel = 1;
    this.exploreStars = 0;
    this.exploreBlobsCollected = 0;
    this.exploreBefriendedNpcs.clear();
    this.exploreCompletedQuestIds.clear();
    this.exploreOpenedChestIds.clear();
    this.exploreActivatedPads.clear();
    this.exploreActivatedRealmPads.clear();
    this.exploreAllActivatedPadsCache.clear();
    this.exploreTransformedDistricts.clear();
    this.exploreCollectedBlobIds.clear();
    this.exploreNpcVariantCounts.clear();
    this.exploreAskedQuestionIds.clear();
    this.exploreUnlockedRealms.clear();
    this.exploreCompletedShrines.clear();
    this.exploreCompletedRealmHosts.clear();
    this.exploreOpenedRealmChests.clear();
    this.exploreWorldMapOpen = false;
    this.explorePadFeedback = null;
    this.explorePadFeedbackTimer = 0;
    this.exploreLastWrongPadId = null;
    this.exploreBouncePadCooldown = 0;

    const saved = mathProgressStore.loadIslandSave();
    let initialNumber = this.selectedRacer;
    if (saved) {
      this.exploreXp = Math.max(0, saved.xp);
      const stats = this.computeExploreLevelStats(this.exploreXp);
      this.exploreLevel = Math.max(1, saved.explorerLevel || stats.explorerLevel);
      this.exploreStars = Math.max(0, saved.stars);

      for (const npcId of saved.befriendedNpcs) {
        this.exploreBefriendedNpcs.add(npcId);
        const realm = EXPLORE_REALM_BY_NPC[npcId];
        if (realm) {
          this.exploreUnlockedRealms.add(realm.id);
        }
      }
      for (const rId of saved.unlockedRealmIds ?? []) {
        this.exploreUnlockedRealms.add(rId);
      }
      for (const rId of this.exploreUnlockedRealms) {
        this.exploreWorld!.setRealmUnlocked(rId, true, false);
      }
      for (const qId of saved.completedQuestIds) {
        this.exploreCompletedQuestIds.add(qId);
      }
      for (const h of EXPLORE_REALM_HOSTS) {
        if (Array.from(this.exploreCompletedQuestIds).some((qid) => qid.startsWith(`${h.id}-`))) {
          this.exploreCompletedRealmHosts.add(h.id);
          this.exploreWorld!.setRealmHostCompleted(h.id, true);
        }
      }
      for (const sId of saved.completedShrineIds ?? []) {
        this.exploreCompletedShrines.add(sId);
        this.exploreWorld!.setShrineCompleted(sId, true);
      }
      for (const cId of saved.openedChestIds) {
        this.exploreOpenedChestIds.add(cId);
      }
      for (const cId of saved.openedRealmChests ?? []) {
        this.exploreOpenedRealmChests.add(cId);
        this.exploreWorld!.setRealmChestOpened(cId, true);
      }
      for (const pId of saved.activatedPadIds) {
        this.exploreActivatedPads.add(pId);
        this.exploreWorld!.setPadActivated(pId, true);
      }
      for (const pId of saved.activatedRealmPads ?? []) {
        this.exploreActivatedRealmPads.add(pId);
        this.exploreWorld!.setPadActivated(pId, true);
        const rPad = EXPLORE_REALM_WEIGHT_PADS.find((rp) => rp.id === pId);
        if (rPad) {
          this.exploreWorld!.applyDistrictTransform(rPad.districtId, false);
        }
      }
      this.rebuildExploreActivatedPadsCache();
      for (const dId of saved.transformedDistrictIds) {
        this.exploreTransformedDistricts.add(dId);
        this.exploreWorld!.applyDistrictTransform(dId, false);
      }
      if (saved.askedQuestionIds) {
        for (const [deckKey, ids] of Object.entries(saved.askedQuestionIds)) {
          if (Array.isArray(ids) && ids.length > 0) {
            this.exploreAskedQuestionIds.set(deckKey, new Set(ids));
          }
        }
      }
      for (const bId of saved.collectedBlobIds) {
        this.exploreCollectedBlobIds.add(bId);
        this.exploreWorld!.markBlobCollectedById(bId);
      }
      this.exploreBlobsCollected =
        this.exploreWorld!.blobs.filter((b) => b.collected).length ||
        this.exploreCollectedBlobIds.size;

      if (!this.userPickedRacerInGarage && saved.lastNumberId >= 1 && saved.lastNumberId <= 20) {
        initialNumber = clampNumberblockId(saved.lastNumberId);
        this.selectedRacer = initialNumber;
        this.ui.setSelectedRacer(initialNumber);
      }
    }
    this.userPickedRacerInGarage = false;

    this.startingNumber = initialNumber;
    this.currentNumber = initialNumber;
    const spec = NUMBERBLOCK_SPECS[this.currentNumber];
    this.exploreLayoutCols = spec.columns;
    this.exploreLayoutRows = spec.rows;
    this.exploreOnFoot = true;

    const kartStartY = this.exploreWorld!.sampleTerrainHeight(0, 56);
    this.exploreKartPos.set(0, kartStartY, 56);
    this.exploreKartHeading = Math.PI; // Facing North (-Z)
    this.exploreKartSpeed = 0;
    this.exploreKartVy = 0;
    this.exploreKartGrounded = true;
    this.exploreKartPitch = 0;
    this.exploreKartBoostTimer = 0;
    this.exploreKartDriftTimer = 0;
    this.exploreKartDriftSparkTimer = 0;
    this.exploreWasOnRamp = false;

    this.playerKart.setDriver(this.currentNumber);
    this.setPlayerKartOccupied(false);
    this.playerKart.group.position.copy(this.exploreKartPos);
    this.playerKart.group.rotation.order = 'YXZ';
    this.playerKart.group.rotation.set(0, this.exploreKartHeading, 0);
    this.playerKart.group.userData.suspensionTelemetry = this.neutralTelemetry;
    this.playerKart.group.visible = true;
    this.applyNightLightsToAllKarts();

    const playerStartY = this.exploreWorld!.sampleTerrainHeight(3.2, 56);
    this.explorePlayerPos.set(3.2, playerStartY, 56);
    this.explorePrevFootPos.copy(this.explorePlayerPos);
    this.exploreFootprintAccumDist = 0;
    this.explorePlayerHeading = Math.PI;
    this.explorePlayerSpeed = 0;
    this.explorePlayerVy = 0;
    this.explorePlayerGrounded = true;

    if (this.explorePlayerRig && this.explorePlayerRig.id !== this.currentNumber) {
      this.explorePlayerRig.group.visible = false;
      this.exploreRigPool.set(this.explorePlayerRig.id, this.explorePlayerRig);
      this.explorePlayerRig = null;
    }
    if (!this.explorePlayerRig) {
      const pooled = this.exploreRigPool.get(this.currentNumber);
      if (pooled) {
        this.explorePlayerRig = pooled;
        this.explorePlayerRig.setLayoutOverride(undefined);
      } else {
        this.explorePlayerRig = new NumberblockRig(this.currentNumber, 0.54, undefined, 'hero');
        this.exploreRigPool.set(this.currentNumber, this.explorePlayerRig);
        this.sceneManager.scene.add(this.explorePlayerRig.group);
      }
    } else {
      this.explorePlayerRig.setLayoutOverride(undefined);
      this.exploreRigPool.set(this.currentNumber, this.explorePlayerRig);
    }
    this.explorePlayerRig.group.position.copy(this.explorePlayerPos);
    this.explorePlayerRig.group.rotation.set(0, this.explorePlayerHeading, 0);
    this.explorePlayerRig.group.visible = true;
    this.ensureExploreShadowMesh(playerStartY);

    this.exploreActivePuzzle = null;
    this.exploreActivePuzzleTarget = null;
    this.explorePuzzleAttempts = 0;
    this.explorePuzzleSolved = false;
    this.explorePuzzleFeedback = null;
    this.exploreMorphPadOpen = false;
    this.exploreMorphMinimized = false;
    this.exploreHopAnim = null;
    this.exploreRecentToast = null;
    this.exploreToastTimer = 0;

    this.prevJumpPressed = false;
    this.prevBoostPressed = false;
    this.prevPowerPressed = false;
    this.explorePrevInteractPressed = false;
    this.explorePrevSummonPressed = false;
    this.explorePrevMorphStep = 0;
    this.touchInput.dragSteerX = null;

    this.commentary = 'Welcome to Numberland Island! Walk or hop in your kart!';
    this.screen = 'playing';
    this.ui.setScreen('playing');
    this.ui.hideCountdown();
    this.desktopHud?.setVisible(false);

    this.sound.updateKartMotion(0, false, false);
    this.sound.setFinalStretch(false);
    this.sound.setBoostIntensity(false);
    this.sound.startMusic('menu');
    this.sound.playCharacterCatchphrase(this.currentNumber, 'high');

    this.sceneManager.resetCameraFollow();
    this.sceneManager.setExploreCameraFollow(
      0.5,
      this.explorePlayerPos,
      this.explorePlayerHeading,
      0,
      true,
      null
    );
    this.sceneManager.updateEnvironment(0.016, this.elapsedTime, this.explorePlayerPos);
    this.updateExploreProximityPrompt();
    this.persistExploreState();
    this.syncHudImmediate();
  }

  public resetExploreProgress(): void {
    if (this.disposed) return;
    mathProgressStore.resetIslandSave();

    this.exploreXp = 0;
    this.exploreLevel = 1;
    this.exploreStars = 0;
    this.exploreBlobsCollected = 0;
    this.exploreBefriendedNpcs.clear();
    this.exploreCompletedQuestIds.clear();
    this.exploreOpenedChestIds.clear();
    this.exploreActivatedPads.clear();
    this.exploreActivatedRealmPads.clear();
    this.exploreAllActivatedPadsCache.clear();
    this.exploreTransformedDistricts.clear();
    this.exploreCollectedBlobIds.clear();
    this.exploreNpcVariantCounts.clear();
    this.exploreAskedQuestionIds.clear();
    this.exploreUnlockedRealms.clear();
    this.exploreCompletedShrines.clear();
    this.exploreCompletedRealmHosts.clear();
    this.exploreOpenedRealmChests.clear();
    this.exploreWorldMapOpen = false;
    this.explorePadFeedback = null;
    this.explorePadFeedbackTimer = 0;
    this.exploreLastWrongPadId = null;
    this.exploreRecentToast = null;
    this.exploreToastTimer = 0;
    this.stopExploreCountAlong();
    this.closeExplorePuzzle();
    this.closeExploreMorphPad();

    if (this.mode === 'explore') {
      if (this.screen === 'playing') {
        this.teardownExploreWorld();
        this.startExploreSession();
      } else if (this.screen === 'title') {
        this.teardownExploreWorld();
        this.setupTitleExploreDiorama();
      }
    }
  }

  public getProgressSummary(): MathProgressSummary {
    return mathProgressStore.getSummary();
  }

  private computeExploreLevelStats(totalXp: number): {
    explorerLevel: number;
    xpIntoLevel: number;
    xpForNextLevel: number;
  } {
    const req1 = xpRequiredForLevel(1);
    if (req1 <= 0) {
      let lvl = 1;
      while (lvl < 50 && totalXp >= xpRequiredForLevel(lvl + 1)) {
        lvl++;
      }
      const floorXp = xpRequiredForLevel(lvl);
      const nextXp = xpRequiredForLevel(lvl + 1);
      return {
        explorerLevel: lvl,
        xpIntoLevel: Math.max(0, totalXp - floorXp),
        xpForNextLevel: Math.max(1, nextXp - floorXp),
      };
    }

    let rem = Math.max(0, totalXp);
    let lvl = 1;
    while (lvl < 50) {
      const req = Math.max(1, xpRequiredForLevel(lvl));
      if (rem < req) {
        return { explorerLevel: lvl, xpIntoLevel: rem, xpForNextLevel: req };
      }
      rem -= req;
      lvl++;
    }
    return {
      explorerLevel: lvl,
      xpIntoLevel: rem,
      xpForNextLevel: Math.max(1, xpRequiredForLevel(lvl)),
    };
  }

  private grantExploreXp(amount: number): void {
    const prevLevel = this.exploreLevel;
    this.exploreXp += Math.max(0, Math.round(amount));
    const stats = this.computeExploreLevelStats(this.exploreXp);
    this.exploreLevel = stats.explorerLevel;

    if (this.exploreLevel > prevLevel) {
      const rank = getExplorerRankTitle(this.exploreLevel);
      const pos = this.exploreOnFoot ? this.explorePlayerPos : this.exploreKartPos;
      this.particles.emitConfetti(pos, 34);
      this.sound.playFinishFanfare();
      this.exploreRecentToast = {
        id: `level-${this.exploreLevel}`,
        title: `LEVEL ${this.exploreLevel} EXPLORER!`,
        subtitle: `New Rank: ${rank}`,
        xp: amount,
        stars: 0,
        accentHex: '#FFD54F',
      };
      this.exploreToastTimer = 3.8;
    }

    if (this.mode === 'explore' && this.screen === 'playing') {
      this.persistExploreState();
    }
  }

  private handleExploreBlobCollected(index: number): void {
    if (!this.exploreWorld) return;
    const blob = this.exploreWorld.collectBlob(index);
    if (!blob) return;

    this.exploreCollectedBlobIds.add(blob.id);
    this.exploreBlobsCollected++;
    this.exploreMarkerVersion++;
    this.exploreTempVecA.set(blob.x, blob.baseY, blob.z);
    this.particles.emitMathMagic(this.exploreTempVecA, blob.color, 14);
    this.sound.playBlobPickup();

    if (this.exploreBlobsCollected % 5 === 0) {
      this.exploreStars++;
      this.particles.emitConfetti(this.exploreTempVecA, 20);
      this.exploreRecentToast = {
        id: `blobs-${this.exploreBlobsCollected}`,
        title: `${this.exploreBlobsCollected} NUMBERBLOBS!`,
        subtitle: '+1 Explorer Star Bonus!',
        xp: 15,
        stars: 1,
        accentHex: blob.color,
      };
      this.exploreToastTimer = 3.0;
    }
    this.grantExploreXp(15);
    this.syncHudImmediate();
  }

  private isExploreBuddyInImmunity(buddy: ExploreBuddyActor): boolean {
    const mapUntil = this.exploreBuddyImmunityMap.get(buddy) ?? 0;
    return this.elapsedTime < mapUntil || buddy.pickupCooldown > 0;
  }

  private combineWithExploreBuddy(buddyIndex: number, buddyNum: NumberblockId): void {
    if (!this.exploreWorld || this.currentNumber + buddyNum > 20) return;
    const consumed = this.exploreWorld.consumeBuddy(buddyIndex);
    if (!consumed) return;

    const prev = this.currentNumber;
    const nextId = clampNumberblockId(prev + buddyNum);
    const activePos = this.exploreOnFoot ? this.explorePlayerPos : this.exploreKartPos;
    const activeHeading = this.exploreOnFoot ? this.explorePlayerHeading : this.exploreKartHeading;
    const buddyWorldPos = new THREE.Vector3(
      consumed.x,
      this.exploreWorld.sampleTerrainHeight(consumed.x, consumed.z),
      consumed.z
    );

    this.setCommentary(`${prev} + ${buddyNum} = ${nextId}!`);
    this.exploreRecentToast = {
      id: `combine-${prev}-${buddyNum}-${Math.round(this.elapsedTime * 10)}`,
      title: `${prev} + ${buddyNum} = ${nextId}!`,
      subtitle: `Combined into ${NUMBERBLOCK_SPECS[nextId].name}!`,
      xp: 10,
      stars: 0,
      accentHex: NUMBERBLOCK_SPECS[nextId].primaryColor,
    };
    this.exploreToastTimer = 2.8;
    this.grantExploreXp(10);

    if (this.settings.dramaticSlowMo) {
      this.triggerExploreCombineDrama(
        prev,
        buddyNum,
        nextId,
        buddyWorldPos,
        activePos,
        activeHeading
      );
      this.updateExploreProximityPrompt();
      this.syncHudImmediate();
      return;
    }

    this.morphExploreNumber(nextId, { silentSpeech: true });

    if (this.exploreOnFoot && this.explorePlayerGrounded) {
      this.explorePlayerVy = 6.2;
      this.explorePlayerGrounded = false;
    }
    this.playerKart.triggerHappyHop();
    this.particles.emitConfetti(activePos, 32);
    this.particles.emitTapPop(
      activePos,
      NUMBERBLOCK_SPECS[nextId].primaryColor
    );
    this.sound.playCombineMagic();
    this.sound.speakEquation(prev, '+', buddyNum, nextId);
    this.updateExploreProximityPrompt();
    this.syncHudImmediate();
  }

  public splitExploreNumber(): void {
    if (
      this.disposed ||
      this.mode !== 'explore' ||
      this.screen !== 'playing' ||
      !this.exploreWorld ||
      this.currentNumber < 2
    ) {
      return;
    }

    const total = this.currentNumber;
    const partA = clampNumberblockId(Math.ceil(total / 2));
    const partB = clampNumberblockId(total - partA);
    const pos = this.exploreOnFoot ? this.explorePlayerPos : this.exploreKartPos;
    const heading = this.exploreOnFoot ? this.explorePlayerHeading : this.exploreKartHeading;
    const sideDir = new THREE.Vector3(Math.cos(heading), 0, -Math.sin(heading)).normalize();

    this.morphExploreNumber(partA, { silentSpeech: true });

    const prevConsumedState = new Map<ExploreBuddyActor, boolean>();
    for (const b of this.exploreWorld.buddies) {
      prevConsumedState.set(b, b.consumed);
    }
    this.exploreWorld.spawnSplitBuddy(partB, pos.clone(), sideDir);
    for (const b of this.exploreWorld.buddies) {
      const wasMissingOrConsumed =
        !prevConsumedState.has(b) || prevConsumedState.get(b) === true;
      if (wasMissingOrConsumed && !b.consumed) {
        this.exploreBuddyImmunityMap.set(b, this.elapsedTime + 1.2);
      }
    }

    if (this.exploreOnFoot && this.explorePlayerGrounded) {
      this.explorePlayerVy = 6.0;
      this.explorePlayerGrounded = false;
    }
    this.sound.playBumpSubtract();
    this.sound.speakEquation(total, '-', partB, partA);
    this.particles.emitPoppedBlocks(
      pos,
      Math.min(8, partB),
      NUMBERBLOCK_SPECS[partB].primaryColor
    );
    this.particles.emitMathMagic(pos, NUMBERBLOCK_SPECS[partA].primaryColor, 18);
    this.setCommentary(`${total} splits into ${partA} and ${partB}!`);
    this.syncHudImmediate();
  }

  public setExploreLayout(cols: number, rows: number): void {
    if (this.disposed || this.mode !== 'explore') return;
    const safeCols = Math.max(1, Math.round(cols));
    const safeRows = Math.max(1, Math.round(rows));
    if (safeCols * safeRows !== this.currentNumber) return;

    this.exploreLayoutCols = safeCols;
    this.exploreLayoutRows = safeRows;
    this.explorePlayerRig?.setLayoutOverride({ cols: safeCols, rows: safeRows });

    const pos = this.exploreOnFoot ? this.explorePlayerPos : this.exploreKartPos;
    const spec = NUMBERBLOCK_SPECS[this.currentNumber];
    this.playerKart.triggerTransformFlash(spec.primaryColor);
    this.particles.emitMathMagic(pos, spec.primaryColor, 22);
    this.particles.emitConfetti(pos, 18);
    this.sound.playCombineMagic();
    this.sound.playClipThenSpeak(
      `num_${this.currentNumber}`,
      this.currentNumber,
      `${safeCols} times ${safeRows} makes ${this.currentNumber}!`,
      'high',
      NUMBER_WORDS[this.currentNumber]
    );
    this.setCommentary(`Super Rectangle! ${safeCols} × ${safeRows} = ${this.currentNumber}!`);

    const unlocked = this.stickerStore.unlockMany(['super-shaper']);
    if (unlocked.length > 0) {
      this.ui.updateStickerBook(this.stickerStore.getUnlocked());
    }

    if (this.screen === 'playing') {
      this.syncHudImmediate();
    }
  }

  public cycleExploreSuperRectangle(): void {
    if (this.disposed || this.mode !== 'explore') return;
    const layouts = getCompositeLayoutsForNumber(this.currentNumber);
    if (layouts.length <= 1) {
      this.sound.speakNumber(this.currentNumber, this.currentNumber);
      return;
    }

    const spec = NUMBERBLOCK_SPECS[this.currentNumber];
    const curCols = this.exploreLayoutCols ?? spec.columns;
    const curRows = this.exploreLayoutRows ?? spec.rows;
    const curIdx = layouts.findIndex((l) => l.cols === curCols && l.rows === curRows);
    const nextLayout = layouts[(curIdx >= 0 ? curIdx + 1 : 0) % layouts.length];
    this.setExploreLayout(nextLayout.cols, nextLayout.rows);
  }

  private updateExploreWeightPads(dt: number, activePos: THREE.Vector3): void {
    if (!this.exploreWorld) return;
    let onWrongPad = false;

    const handlePad = (pad: (typeof EXPLORE_WEIGHT_PADS)[number], isRealm: boolean): void => {
      if (isRealm) {
        if (pad.realmId && !this.exploreUnlockedRealms.has(pad.realmId)) return;
        if (this.exploreActivatedRealmPads.has(pad.id)) return;
      } else {
        if (this.exploreActivatedPads.has(pad.id)) return;
      }

      const radius = pad.radius > 0 ? pad.radius : 4.0;
      const dSq = (activePos.x - pad.worldX) ** 2 + (activePos.z - pad.worldZ) ** 2;
      if (dSq > radius * radius) return;

      if (doesNumberSatisfyPad(this.currentNumber, pad)) {
        if (isRealm) {
          this.exploreActivatedRealmPads.add(pad.id);
        } else {
          this.exploreActivatedPads.add(pad.id);
          this.exploreTransformedDistricts.add(pad.districtId);
        }
        this.rebuildExploreActivatedPadsCache();
        this.exploreMarkerVersion++;
        this.exploreWorld!.setPadActivated(pad.id, true);
        this.exploreWorld!.applyDistrictTransform(pad.districtId, true);
        this.gamepad.playHapticPreset('boost');

        this.exploreStars += pad.rewardStars;
        this.explorePadFeedback = pad.unlockMessage;
        this.explorePadFeedbackTimer = 3.5;
        this.exploreLastWrongPadId = null;

        this.exploreTempVecA.set(
          pad.worldX,
          this.exploreWorld!.sampleTerrainHeight(pad.worldX, pad.worldZ),
          pad.worldZ
        );
        this.particles.emitConfetti(this.exploreTempVecA, 44);
        this.particles.emitDramaShockwave(this.exploreTempVecA, pad.accentHex);
        this.sound.playCombineMagic();
        this.sound.playCrowdCheer();
        const padClips =
          this.currentNumber <= 10
            ? [`char_${this.currentNumber}_catchphrase`, 'cheer_hooray']
            : ['cheer_hooray'];
        this.sound.playClipSequence(
          padClips,
          pad.unlockMessage,
          this.currentNumber,
          'high'
        );

        this.exploreRecentToast = {
          id: `pad-${pad.id}`,
          title: `${pad.title} UNLOCKED!`,
          subtitle: pad.unlockMessage,
          xp: pad.rewardXp,
          stars: pad.rewardStars,
          accentHex: pad.accentHex,
        };
        this.exploreToastTimer = 4.0;

        const padStickers: StickerId[] = ['pad-master'];
        if (this.exploreTransformedDistricts.size >= 3) {
          padStickers.push('world-builder');
        }
        const unlocked = this.stickerStore.unlockMany(padStickers);
        if (unlocked.length > 0) {
          this.ui.updateStickerBook(this.stickerStore.getUnlocked());
        }

        this.grantExploreXp(pad.rewardXp);
        this.persistExploreState();
        this.syncHudImmediate();
      } else {
        onWrongPad = true;
        this.explorePadFeedback = pad.hintPrompt;
        this.explorePadFeedbackTimer = 0.6;
        if (this.exploreLastWrongPadId !== pad.id) {
          this.exploreLastWrongPadId = pad.id;
          this.sound.playUiClick();
          this.sound.speakCharacter('announcer', pad.hintPrompt, undefined, 'normal');
          this.syncHudImmediate();
        }
      }
    };

    for (const pad of EXPLORE_WEIGHT_PADS) {
      handlePad(pad, false);
    }
    for (const pad of EXPLORE_REALM_WEIGHT_PADS) {
      handlePad(pad, true);
    }

    if (!onWrongPad) {
      this.exploreLastWrongPadId = null;
      if (this.explorePadFeedbackTimer > 0) {
        this.explorePadFeedbackTimer = Math.max(0, this.explorePadFeedbackTimer - dt);
        if (this.explorePadFeedbackTimer === 0) {
          this.explorePadFeedback = null;
        }
      }
    }
  }

  private updateExploreLookAtAndFootprints(): void {
    if (!this.exploreWorld || !this.exploreOnFoot || !this.explorePlayerRig) return;

    if (this.explorePlayerGrounded && Math.abs(this.explorePlayerSpeed) > 0.6) {
      const stepDist = Math.hypot(
        this.explorePlayerPos.x - this.explorePrevFootPos.x,
        this.explorePlayerPos.z - this.explorePrevFootPos.z
      );
      this.explorePrevFootPos.copy(this.explorePlayerPos);
      this.exploreFootprintAccumDist += stepDist;
      if (this.exploreFootprintAccumDist > 1.3) {
        this.exploreFootprintAccumDist = 0;
        const surf = this.exploreWorld.getSurfaceTypeAt(
          this.explorePlayerPos.x,
          this.explorePlayerPos.z
        );
        this.activeSurfaceType = surf;
        this.sound.playFootstep(
          surf,
          THREE.MathUtils.clamp(Math.abs(this.explorePlayerSpeed) / 9.5, 0.45, 1.15)
        );
        this.exploreWorld.emitFootprint(
          this.explorePlayerPos.x,
          this.explorePlayerPos.y,
          this.explorePlayerPos.z,
          this.explorePlayerHeading
        );
      }
    } else {
      this.explorePrevFootPos.copy(this.explorePlayerPos);
    }

    // Look toward nearest NPC / Realm Host / unopened chest / active buddy within 10m
    let bestDistSq = 10.0 * 10.0;
    let targetX: number | null = null;
    let targetZ: number | null = null;
    const px = this.explorePlayerPos.x;
    const pz = this.explorePlayerPos.z;

    for (const npc of EXPLORE_NPCS) {
      const dSq = (npc.worldX - px) ** 2 + (npc.worldZ - pz) ** 2;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        targetX = npc.worldX;
        targetZ = npc.worldZ;
      }
    }
    for (const host of EXPLORE_REALM_HOSTS) {
      if (!this.exploreUnlockedRealms.has(host.realmId)) continue;
      const dSq = (host.worldX - px) ** 2 + (host.worldZ - pz) ** 2;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        targetX = host.worldX;
        targetZ = host.worldZ;
      }
    }
    for (const chest of EXPLORE_CHEST_SPOTS) {
      if (this.exploreOpenedChestIds.has(chest.id)) continue;
      const dSq = (chest.worldX - px) ** 2 + (chest.worldZ - pz) ** 2;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        targetX = chest.worldX;
        targetZ = chest.worldZ;
      }
    }
    for (const chest of EXPLORE_REALM_CHESTS) {
      if (!this.exploreUnlockedRealms.has(chest.realmId)) continue;
      if (this.exploreOpenedRealmChests.has(chest.id)) continue;
      const dSq = (chest.worldX - px) ** 2 + (chest.worldZ - pz) ** 2;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        targetX = chest.worldX;
        targetZ = chest.worldZ;
      }
    }
    for (const b of this.exploreWorld.buddies) {
      if (!b || b.consumed || !b.active || !b.rig.group.visible) continue;
      const dSq = (b.x - px) ** 2 + (b.z - pz) ** 2;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        targetX = b.x;
        targetZ = b.z;
      }
    }

    if (targetX !== null && targetZ !== null) {
      const worldYaw = Math.atan2(targetX - px, targetZ - pz);
      let relYaw = worldYaw - this.explorePlayerHeading;
      while (relYaw > Math.PI) relYaw -= Math.PI * 2;
      while (relYaw < -Math.PI) relYaw += Math.PI * 2;
      this.explorePlayerRig.setLookTargetYaw(relYaw);
    } else {
      this.explorePlayerRig.setLookTargetYaw(0);
    }
  }

  private updateExploreProximityPrompt(): void {
    const morphBlocking = this.exploreMorphPadOpen && !this.exploreMorphMinimized;
    if (
      !this.exploreWorld ||
      this.exploreActivePuzzle ||
      morphBlocking ||
      this.exploreHopAnim ||
      this.exploreWorldMapOpen
    ) {
      this.exploreActivePrompt = null;
      return;
    }

    const activePos = this.exploreOnFoot ? this.explorePlayerPos : this.exploreKartPos;
    const px = activePos.x;
    const pz = activePos.z;

    // 1. Nearby Hub NPC (within 5.5m on foot, 6.8m in kart)
    const npcRangeSq = this.exploreOnFoot ? 5.5 * 5.5 : 6.8 * 6.8;
    let bestNpcDistSq = npcRangeSq;
    let bestNpc = null;
    for (const npc of EXPLORE_NPCS) {
      const dSq = (px - npc.worldX) ** 2 + (pz - npc.worldZ) ** 2;
      if (dSq <= bestNpcDistSq) {
        bestNpcDistSq = dSq;
        bestNpc = npc;
      }
    }
    if (bestNpc) {
      this.exploreActivePrompt = {
        kind: 'talk-npc',
        targetId: bestNpc.id,
        label: `Talk to ${bestNpc.name} (${bestNpc.numberId})`,
        keyHint: 'E',
      };
      return;
    }

    // 1b. Nearby Unlocked Realm Host (within 5.5m on foot, 6.8m in kart)
    let bestHostDistSq = npcRangeSq;
    let bestHost = null;
    for (const host of EXPLORE_REALM_HOSTS) {
      if (!this.exploreUnlockedRealms.has(host.realmId)) continue;
      const dSq = (px - host.worldX) ** 2 + (pz - host.worldZ) ** 2;
      if (dSq <= bestHostDistSq) {
        bestHostDistSq = dSq;
        bestHost = host;
      }
    }
    if (bestHost) {
      this.exploreActivePrompt = {
        kind: 'talk-realm-host',
        targetId: bestHost.id,
        label: `Talk to ${bestHost.name} (${bestHost.numberId})`,
        keyHint: 'E',
      };
      return;
    }

    // 2. Nearby unopened Hub Chest (within 4.8m on foot, 6.2m in kart)
    const chestRangeSq = this.exploreOnFoot ? 4.8 * 4.8 : 6.2 * 6.2;
    let bestChestDistSq = chestRangeSq;
    let bestChest = null;
    for (const chest of EXPLORE_CHEST_SPOTS) {
      if (this.exploreOpenedChestIds.has(chest.id)) continue;
      const dSq = (px - chest.worldX) ** 2 + (pz - chest.worldZ) ** 2;
      if (dSq <= bestChestDistSq) {
        bestChestDistSq = dSq;
        bestChest = chest;
      }
    }
    if (bestChest) {
      this.exploreActivePrompt = {
        kind: 'open-chest',
        targetId: bestChest.id,
        label: `Open ${bestChest.title}`,
        keyHint: 'E',
      };
      return;
    }

    // 2b. Nearby unopened Unlocked Realm Chest
    let bestRealmChestDistSq = chestRangeSq;
    let bestRealmChest = null;
    for (const chest of EXPLORE_REALM_CHESTS) {
      if (!this.exploreUnlockedRealms.has(chest.realmId)) continue;
      if (this.exploreOpenedRealmChests.has(chest.id)) continue;
      const dSq = (px - chest.worldX) ** 2 + (pz - chest.worldZ) ** 2;
      if (dSq <= bestRealmChestDistSq) {
        bestRealmChestDistSq = dSq;
        bestRealmChest = chest;
      }
    }
    if (bestRealmChest) {
      this.exploreActivePrompt = {
        kind: 'open-realm-chest',
        targetId: bestRealmChest.id,
        label: `Open ${bestRealmChest.title}`,
        keyHint: 'E',
      };
      return;
    }

    // 3. Magic Morph Pad
    const morphDistSq = (px - EXPLORE_MORPH_PAD_POS.x) ** 2 + (pz - EXPLORE_MORPH_PAD_POS.z) ** 2;
    const morphRange = Math.max(5.5, EXPLORE_MORPH_PAD_POS.radius + 1.0);
    if (morphDistSq <= morphRange * morphRange) {
      this.exploreActivePrompt = {
        kind: 'morph-pad',
        label: 'Magic Morph Pad (1–20)',
        keyHint: 'E',
      };
      return;
    }

    // 3b. Unlocked Realm Math Shrines (always replayable with fresh non-repeating questions!)
    const shrineRangeSq = this.exploreOnFoot ? 5.2 * 5.2 : 6.4 * 6.4;
    let bestShrineDistSq = shrineRangeSq;
    let bestShrine = null;
    for (const shrine of EXPLORE_REALM_SHRINES) {
      if (!this.exploreUnlockedRealms.has(shrine.realmId)) continue;
      const dSq = (px - shrine.worldX) ** 2 + (pz - shrine.worldZ) ** 2;
      if (dSq <= bestShrineDistSq) {
        bestShrineDistSq = dSq;
        bestShrine = shrine;
      }
    }
    if (bestShrine) {
      const solved = this.exploreCompletedShrines.has(bestShrine.id);
      this.exploreActivePrompt = {
        kind: 'solve-shrine',
        targetId: bestShrine.id,
        label: solved ? `Solve ${bestShrine.title} (New Q!)` : `Solve ${bestShrine.title}`,
        keyHint: 'E',
      };
      return;
    }

    // 4. Nearby Combine Buddy (in combine or ask modes, on foot or in kart)
    if (
      this.settings.exploreBuddyCollision === 'combine' ||
      this.settings.exploreBuddyCollision === 'ask'
    ) {
      let bestBuddyIdx = -1;
      const maxRange = this.exploreOnFoot ? 3.8 : 4.4;
      let bestBuddyDistSq = maxRange * maxRange;
      let bestBuddyNum: NumberblockId = 1;
      for (let i = 0; i < this.exploreWorld.buddies.length; i++) {
        const b = this.exploreWorld.buddies[i];
        if (!b || b.consumed || !b.active || !b.rig.group.visible) continue;
        if (this.isExploreBuddyInImmunity(b)) continue;
        const buddyNum = clampNumberblockId(b.numberId);
        if (this.currentNumber + buddyNum > 20) continue;
        const dSq = (px - b.x) ** 2 + (pz - b.z) ** 2;
        if (dSq <= bestBuddyDistSq) {
          bestBuddyDistSq = dSq;
          bestBuddyIdx = i;
          bestBuddyNum = buddyNum;
        }
      }
      if (bestBuddyIdx >= 0) {
        this.exploreActivePrompt = {
          kind: 'combine-buddy',
          targetId: String(bestBuddyIdx),
          label: `Combine +${bestBuddyNum} (${this.currentNumber} + ${bestBuddyNum} = ${this.currentNumber + bestBuddyNum})`,
          keyHint: 'E',
        };
        return;
      }
    }

    // 5. Nearby unactivated Weight Pad (Hub + unlocked Realms)
    for (const pad of EXPLORE_WEIGHT_PADS) {
      if (this.exploreActivatedPads.has(pad.id)) continue;
      const r = pad.radius > 0 ? pad.radius : 4.0;
      const dSq = (px - pad.worldX) ** 2 + (pz - pad.worldZ) ** 2;
      if (dSq <= r * r) {
        this.exploreActivePrompt = {
          kind: 'weight-pad',
          targetId: pad.id,
          label: pad.title,
          keyHint: pad.targetNumber !== undefined ? String(pad.targetNumber) : '?',
        };
        return;
      }
    }
    for (const pad of EXPLORE_REALM_WEIGHT_PADS) {
      if (pad.realmId && !this.exploreUnlockedRealms.has(pad.realmId)) continue;
      if (this.exploreActivatedRealmPads.has(pad.id)) continue;
      const r = pad.radius > 0 ? pad.radius : 4.0;
      const dSq = (px - pad.worldX) ** 2 + (pz - pad.worldZ) ** 2;
      if (dSq <= r * r) {
        this.exploreActivePrompt = {
          kind: 'weight-pad',
          targetId: pad.id,
          label: pad.title,
          keyHint: pad.targetNumber !== undefined ? String(pad.targetNumber) : '?',
        };
        return;
      }
    }

    // 5b. Locked Realm Shoreline Gate
    for (const realm of EXPLORE_REALMS) {
      if (this.exploreUnlockedRealms.has(realm.id)) continue;
      const sinA = Math.sin(realm.angleRad);
      const cosA = Math.cos(realm.angleRad);
      const along = px * sinA + pz * cosA;
      const across = -px * cosA + pz * sinA;
      if (along >= 85.2 && along <= 90.5 && Math.abs(across) <= 5.0) {
        this.exploreActivePrompt = {
          kind: 'locked-realm',
          targetId: realm.id,
          label: `Help ${realm.numberId} to Unlock ${realm.name}`,
          keyHint: '🔒',
        };
        return;
      }
    }

    // 6. Parked Kart Hop-In (within 6.2m) or Driving Hop-Out
    if (this.exploreOnFoot) {
      const kartDistSq = (px - this.exploreKartPos.x) ** 2 + (pz - this.exploreKartPos.z) ** 2;
      if (kartDistSq <= 6.2 * 6.2) {
        this.exploreActivePrompt = {
          kind: 'hop-in',
          label: 'Hop In Kart',
          keyHint: 'E',
        };
        return;
      }
    } else {
      this.exploreActivePrompt = {
        kind: 'hop-out',
        label: 'Hop Out',
        keyHint: 'E',
      };
      return;
    }

    this.exploreActivePrompt = null;
  }

  private tryExploreJump(): void {
    if (this.mode !== 'explore' || this.screen !== 'playing' || this.pauseController.isPaused()) return;
    const morphBlocking = this.exploreMorphPadOpen && !this.exploreMorphMinimized;
    if (this.exploreHopAnim || this.exploreActivePuzzle || morphBlocking || this.exploreWorldMapOpen) return;

    if (this.exploreOnFoot) {
      if (this.explorePlayerGrounded) {
        this.explorePlayerVy = 12.5;
        this.explorePlayerGrounded = false;
        this.sound.playJump();
        this.particles.emitDust(this.explorePlayerPos, 5);
      }
    } else if (this.exploreKartGrounded) {
      this.exploreKartVy = 12.5;
      this.exploreKartGrounded = false;
      this.playerKart.triggerHappyHop();
      this.sound.playJump();
      this.particles.emitDust(this.exploreKartPos, 6);
    }
  }

  /**
   * Drop-In 2P Co-Op Explore helper update: reads a second gamepad or keyboard IJKL+U,
   * lets P2 run, jump, collect Numberblobs, trigger bounce pads, and bubble-tether back
   * smoothly whenever distance from P1 exceeds 22m. P2 can never fail or block P1!
   */
  private updateExploreCoopP2(dt: number, p1Pos: THREE.Vector3): void {
    if (!this.exploreWorld) return;
    const gp2 = this.gamepad.getPlayer2State();
    const k2 = this.coopP2KeyInput;

    const p2MoveX = THREE.MathUtils.clamp(
      (k2.left ? -1 : 0) + (k2.right ? 1 : 0) + (gp2.connected ? gp2.steerAnalog : 0),
      -1,
      1
    );
    const p2MoveY = THREE.MathUtils.clamp(
      (k2.forward ? 1 : 0) - (k2.backward ? 1 : 0) - (gp2.connected ? gp2.leftStickY : 0),
      -1,
      1
    );
    const p2JumpDown = k2.jump || (gp2.connected && gp2.jumpPressed);
    const p2JumpJustPressed = (k2.jump && !this.coopP2PrevJump) || (gp2.connected && gp2.jumpPressed);
    const p2InteractPressed = gp2.connected && (gp2.powerPressed || gp2.boostPressed);
    this.coopP2PrevJump = k2.jump;

    const hasP2Signal =
      Math.abs(p2MoveX) > 0.14 ||
      Math.abs(p2MoveY) > 0.14 ||
      p2JumpDown ||
      p2InteractPressed ||
      (gp2.connected && (gp2.confirmPressed || gp2.garagePressed));

    if (!this.coopP2Active) {
      if (!hasP2Signal) return;
      this.coopP2Active = true;
      this.coopP2NumberId = this.currentNumber === 2 ? 1 : 2;
      const spawnX = p1Pos.x - 2.6;
      const spawnZ = p1Pos.z + 1.4;
      const spawnY = this.exploreWorld.sampleTerrainHeight(spawnX, spawnZ);
      this.coopP2Pos.set(spawnX, spawnY, spawnZ);
      this.coopP2Heading = this.exploreOnFoot ? this.explorePlayerHeading : this.exploreKartHeading;
      this.coopP2Speed = 0;
      this.coopP2Vy = 0;
      this.coopP2Grounded = true;
      this.coopP2Bubbling = false;
      this.exploreWorld.spawnCoopP2(this.coopP2NumberId, spawnX, spawnZ);
      this.particles.emitConfetti(this.coopP2Pos, 28);
      this.sound.playCombineMagic();
      this.gamepad.playHapticPreset('boost', 2);
      this.exploreRecentToast = {
        id: `coop-p2-join-${Math.round(this.elapsedTime * 10)}`,
        title: 'PLAYER 2 HELPER JOINED!',
        subtitle: 'Collect Numberblobs, bounce on pads & explore together!',
        xp: 0,
        stars: 0,
        accentHex: '#FFD54F',
      };
      this.exploreToastTimer = 3.2;
      this.syncHudImmediate();
    }

    if (this.coopP2BounceCooldown > 0) {
      this.coopP2BounceCooldown = Math.max(0, this.coopP2BounceCooldown - dt);
    }
    if (this.coopP2WaveTimer > 0) {
      this.coopP2WaveTimer = Math.max(0, this.coopP2WaveTimer - dt);
    }

    // P2 Helper cheerful sparkle cheer / gentle hint assist during puzzles (never fails!)
    if (p2InteractPressed) {
      this.coopP2WaveTimer = 1.2;
      this.particles.emitTapPop(this.coopP2Pos, '#FFD54F');
      this.sound.playCountNote(this.coopP2NumberId);
      this.gamepad.playHapticPreset('drift-tier', 2);
      if (this.exploreActivePuzzle && !this.explorePuzzleSolved) {
        const correctIdx = this.exploreActivePuzzle.choices.indexOf(
          this.exploreActivePuzzle.correctChoice
        );
        if (correctIdx >= 0) {
          this.explorePuzzleFocusIndex = correctIdx;
          this.explorePuzzleFeedback = `P2 Helper cheered! Look at the glowing choice!`;
          this.syncHudImmediate();
        }
      }
    }

    const dxToP1 = p1Pos.x - this.coopP2Pos.x;
    const dzToP1 = p1Pos.z - this.coopP2Pos.z;
    const distToP1 = Math.hypot(dxToP1, dzToP1);

    // Bubble-tether smooth return when > 22m from P1!
    if (distToP1 > 22.0) {
      this.coopP2Bubbling = true;
    } else if (this.coopP2Bubbling && distToP1 <= 5.2) {
      this.coopP2Bubbling = false;
      this.particles.emitTapPop(this.coopP2Pos, '#4FC3F7');
      this.gamepad.playHapticPreset('bounce', 2);
    }

    if (this.coopP2Bubbling) {
      const pullDist = Math.min(distToP1, 17.5 * dt);
      const nx = distToP1 > 0.01 ? dxToP1 / distToP1 : 0;
      const nz = distToP1 > 0.01 ? dzToP1 / distToP1 : 1;
      this.coopP2Pos.x += nx * pullDist;
      this.coopP2Pos.z += nz * pullDist;
      const gY = this.exploreWorld.sampleTerrainHeight(this.coopP2Pos.x, this.coopP2Pos.z);
      this.coopP2Pos.y = THREE.MathUtils.lerp(
        this.coopP2Pos.y,
        gY + 1.85 + Math.sin(this.elapsedTime * 5.2) * 0.25,
        1 - Math.exp(-8 * dt)
      );
      this.coopP2Heading = Math.atan2(nx, nz);
      this.coopP2Speed = 0;
      this.coopP2Vy = 0;
      this.coopP2Grounded = false;
    } else {
      // Responsive 360-degree helper movement!
      const moveMag = Math.hypot(p2MoveX, p2MoveY);
      if (moveMag > 0.14) {
        const turnRate = 3.2;
        this.coopP2Heading -= p2MoveX * turnRate * dt;
        const targetSpd =
          p2MoveY > 0.05
            ? p2MoveY * 11.8
            : p2MoveY < -0.05
              ? p2MoveY * 6.8
              : Math.abs(p2MoveX) * 8.2;
        this.coopP2Speed = THREE.MathUtils.lerp(this.coopP2Speed, targetSpd, 1 - Math.exp(-12 * dt));
      } else {
        this.coopP2Speed = THREE.MathUtils.lerp(this.coopP2Speed, 0, 1 - Math.exp(-10 * dt));
      }

      this.coopP2Pos.x += Math.sin(this.coopP2Heading) * this.coopP2Speed * dt;
      this.coopP2Pos.z += Math.cos(this.coopP2Heading) * this.coopP2Speed * dt;
      this.exploreWorld.clampPlayablePosition(this.coopP2Pos, this.exploreUnlockedRealms);
      this.exploreWorld.resolveHorizontalCollision(this.coopP2Pos, 0.72);

      if (p2JumpJustPressed && this.coopP2Grounded) {
        this.coopP2Vy = 12.6;
        this.coopP2Grounded = false;
        this.sound.playJump();
        this.particles.emitDust(this.coopP2Pos, 4);
      }

      const gY = this.exploreWorld.sampleTerrainHeight(this.coopP2Pos.x, this.coopP2Pos.z);
      if (!this.coopP2Grounded || this.coopP2Pos.y > gY + 0.02) {
        this.coopP2Vy -= 28.0 * dt;
        this.coopP2Pos.y += this.coopP2Vy * dt;
        if (this.coopP2Pos.y <= gY) {
          this.coopP2Pos.y = gY;
          this.coopP2Vy = 0;
          this.coopP2Grounded = true;
          this.particles.emitDust(this.coopP2Pos, 3);
        }
      } else {
        this.coopP2Pos.y = gY;
        this.coopP2Vy = 0;
        this.coopP2Grounded = true;
      }

      // P2 triggers Musical Bounce Pads!
      if (this.coopP2BounceCooldown <= 0 && this.coopP2Pos.y <= gY + 1.1 && this.coopP2Vy <= 2.5) {
        const bounce = this.exploreWorld.checkBouncePadAt(this.coopP2Pos.x, this.coopP2Pos.z);
        if (bounce && bounce.active && bounce.boostVy > 0) {
          this.coopP2Vy = bounce.boostVy;
          this.coopP2Grounded = false;
          this.coopP2BounceCooldown = 0.42;
          const noteIdx = (this.exploreBounceNoteCounter++ % 8) + 1;
          this.playCountChimeSafe(noteIdx);
          this.gamepad.playHapticPreset('bounce', 2);
          this.particles.emitMathMagic(this.coopP2Pos, '#FFD54F', 16);
        }
      }

      // P2 collects Numberblobs for the shared Explorer counter!
      for (let i = 0; i < this.exploreWorld.blobs.length; i++) {
        const blob = this.exploreWorld.blobs[i];
        if (blob.collected) continue;
        if (blob.realmId && !this.exploreUnlockedRealms.has(blob.realmId)) continue;
        const dSq = (this.coopP2Pos.x - blob.x) ** 2 + (this.coopP2Pos.z - blob.z) ** 2;
        if (dSq <= 2.6 * 2.6) {
          this.handleExploreBlobCollected(i);
          this.gamepad.playHapticPreset('drift-tier', 2);
        }
      }
    }

    const p2Anim: 'happy' | 'walk' | 'hop' | 'wave' = this.coopP2Bubbling
      ? 'hop'
      : this.coopP2WaveTimer > 0
        ? 'wave'
        : !this.coopP2Grounded
          ? 'hop'
          : Math.abs(this.coopP2Speed) > 0.6
            ? 'walk'
            : 'happy';
    const p2SpeedNorm = THREE.MathUtils.clamp(Math.abs(this.coopP2Speed) / 9.5, 0.35, 1.3);
    this.exploreWorld.updateCoopP2(
      dt,
      this.elapsedTime,
      this.coopP2Pos,
      this.coopP2Heading,
      p2Anim,
      p2SpeedNorm,
      this.coopP2Bubbling,
      p1Pos
    );
  }

  private updateExplorePlaying(dt: number, gp: GamepadSnapshot): void {
    if (!this.exploreWorld) return;

    if (this.isPhotoMode) {
      this.photoControls?.update();
      const focusPos = this.exploreOnFoot ? this.explorePlayerPos : this.exploreKartPos;
      const focusDist = this.sceneManager.camera.position.distanceTo(focusPos);
      this.sceneManager.setCinemaParams(0, focusDist, this.photoBokeh);
      this.sceneManager.updateEnvironment(dt, this.elapsedTime, focusPos);
      return;
    }

    if (this.pauseController.isPaused()) {
      this.sound.updateKartMotion(0, false, false);
      const focusPos = this.exploreOnFoot ? this.explorePlayerPos : this.exploreKartPos;
      this.sceneManager.updateEnvironment(dt, this.elapsedTime, focusPos);
      return;
    }

    // Wire right-stick manual camera orbit in Explore (auto-recenters gently after 2s idle!)
    if (
      gp.connected &&
      !this.exploreActivePuzzle &&
      !this.exploreWorldMapOpen &&
      !(this.exploreMorphPadOpen && !this.exploreMorphMinimized) &&
      (Math.abs(gp.rightStickX) > 0.04 || Math.abs(gp.rightStickY) > 0.04)
    ) {
      this.sceneManager.setOrbitInput(gp.rightStickX * dt * 2.2, gp.rightStickY * dt * 1.4);
    }

    let exploreSimDt = dt;
    if (this.activeDrama?.isExplore) {
      exploreSimDt = this.stepExploreDrama(dt);
    }

    if (this.exploreToastTimer > 0) {
      this.exploreToastTimer = Math.max(0, this.exploreToastTimer - dt);
      if (this.exploreToastTimer === 0) {
        this.exploreRecentToast = null;
      }
    }

    // Edge-triggered Explore inputs
    const kb = this.keyboardInput;
    const tc = this.touchInput;
    const jumpDown = kb.jump || tc.jump;
    const interactDown = Boolean(kb.interact || tc.interact || kb.power || tc.power);
    const summonDown = Boolean(kb.summonKart || tc.summonKart);
    const morphStepVal = (kb.morphStep ?? 0) || (tc.morphStep ?? 0);

    const gpInteractWithA =
      gp.jumpPressed &&
      this.exploreActivePrompt !== null &&
      this.exploreActivePrompt.kind !== 'hop-out';
    const jumpJustPressed =
      ((jumpDown && !this.prevJumpPressed) || (gp.jumpPressed && !gpInteractWithA));
    const interactJustPressed =
      (interactDown && !this.explorePrevInteractPressed) || gp.powerPressed || gpInteractWithA;
    const summonJustPressed = summonDown && !this.explorePrevSummonPressed;

    this.prevJumpPressed = jumpDown;
    this.prevBoostPressed = kb.boost || tc.boost;
    this.prevPowerPressed = Boolean(kb.power || tc.power);
    this.explorePrevInteractPressed = interactDown;
    this.explorePrevSummonPressed = summonDown;

    const dramaBlocking = Boolean(this.activeDrama?.isExplore);
    if (morphStepVal !== 0 && this.explorePrevMorphStep === 0 && !this.exploreActivePuzzle && !dramaBlocking) {
      const nextId = ((this.currentNumber - 1 + morphStepVal + 20) % 20) + 1;
      this.morphExploreNumber(nextId as NumberblockId);
    }
    this.explorePrevMorphStep = morphStepVal;

    const morphBlocking = this.exploreMorphPadOpen && !this.exploreMorphMinimized;
    if (summonJustPressed && this.exploreOnFoot && !this.exploreActivePuzzle && !morphBlocking && !dramaBlocking) {
      this.summonExploreKart();
    }

    if (interactJustPressed && !this.exploreActivePuzzle && !this.exploreHopAnim && !dramaBlocking) {
      this.triggerExploreInteract();
    }

    // Handle active 0.38s parabolic Hop-In / Hop-Out transition arc
    if (this.exploreHopAnim) {
      this.exploreHopAnim.elapsed += dt;
      const t = THREE.MathUtils.clamp(
        this.exploreHopAnim.elapsed / this.exploreHopAnim.duration,
        0,
        1
      );
      this.explorePlayerPos.lerpVectors(
        this.exploreHopAnim.startPos,
        this.exploreHopAnim.endPos,
        t
      );
      this.explorePlayerPos.y += Math.sin(t * Math.PI) * 1.9;

      if (this.explorePlayerRig) {
        this.explorePlayerRig.group.position.copy(this.explorePlayerPos);
        this.explorePlayerRig.group.rotation.y = this.explorePlayerHeading;
        this.explorePlayerRig.update(dt, this.elapsedTime, resolveExploreAnimState('hop'), 0);
      }
      if (this.exploreShadowMesh) {
        const gY = this.exploreWorld.sampleTerrainHeight(
          this.explorePlayerPos.x,
          this.explorePlayerPos.z
        );
        this.exploreShadowMesh.position.set(this.explorePlayerPos.x, gY + 0.04, this.explorePlayerPos.z);
        const sScale = Math.max(0.45, 1 - (this.explorePlayerPos.y - gY) * 0.14);
        this.exploreShadowMesh.scale.setScalar(sScale);
      }

      if (t >= 1) {
        if (this.exploreHopAnim.entering) {
          this.exploreOnFoot = false;
          if (this.explorePlayerRig) this.explorePlayerRig.group.visible = false;
          if (this.exploreShadowMesh) this.exploreShadowMesh.visible = false;
          this.setPlayerKartOccupied(true);
          this.playerKart.triggerHappyHop();
          this.particles.emitTapPop(
            this.exploreKartPos,
            NUMBERBLOCK_SPECS[this.currentNumber].primaryColor
          );
          this.sound.playCombineMagic();
        } else {
          this.explorePlayerPos.copy(this.exploreHopAnim.endPos);
          this.explorePrevFootPos.copy(this.explorePlayerPos);
          this.exploreFootprintAccumDist = 0;
          this.explorePlayerGrounded = true;
          this.explorePlayerVy = 0;
          this.particles.emitDust(this.explorePlayerPos, 5);
        }
        this.exploreHopAnim = null;
        this.updateExploreProximityPrompt();
        this.syncHudImmediate();
      }
    } else if (
      this.exploreActivePuzzle ||
      (this.exploreMorphPadOpen && !this.exploreMorphMinimized) ||
      this.exploreWorldMapOpen ||
      dramaBlocking
    ) {
      // Gently coast to rest during dialogue / morph studio / slow-mo combine drama
      this.explorePlayerSpeed = 0;
      this.exploreKartSpeed = THREE.MathUtils.lerp(
        this.exploreKartSpeed,
        0,
        1 - Math.exp(-8 * dt)
      );
      this.sound.updateKartMotion(0, false, false);

      if (this.exploreOnFoot && this.explorePlayerRig) {
        const heroState = dramaBlocking
          ? (this.activeDrama?.transformed ? 'celebrate' : resolveExploreAnimState('happy'))
          : resolveExploreAnimState('happy');
        this.explorePlayerRig.update(
          dramaBlocking ? exploreSimDt : dt,
          this.elapsedTime,
          heroState,
          0
        );
      }
    } else {
      // Live 360-degree movement!
      const steerX = THREE.MathUtils.clamp(
        (kb.left || tc.left ? -1 : 0) +
          (kb.right || tc.right ? 1 : 0) +
          kb.steerAnalog +
          tc.steerAnalog +
          gp.steerAnalog +
          (tc.dragSteerX !== null && tc.dragSteerX !== undefined ? tc.dragSteerX : 0),
        -1,
        1
      );

      const kbFwd =
        kb.moveAnalogY !== undefined && kb.moveAnalogY !== 0
          ? kb.moveAnalogY
          : kb.forward !== undefined || kb.backward !== undefined
            ? (kb.forward ? 1 : 0) - (kb.backward ? 1 : 0)
            : kb.boost
              ? 1
              : 0;
      const tcFwd =
        (tc.moveAnalogY ?? 0) !== 0
          ? (tc.moveAnalogY ?? 0)
          : (tc.dragMoveY ?? 0) !== 0
            ? (tc.dragMoveY ?? 0)
            : (tc.forward ? 1 : 0) - (tc.backward ? 1 : 0);
      const throttleY = THREE.MathUtils.clamp(
        kbFwd + tcFwd - gp.leftStickY,
        -1,
        1
      );

      if (jumpJustPressed) {
        this.tryExploreJump();
      }

      if (this.exploreOnFoot) {
        // Turn briskly & walk smoothly in 360 degrees at ~11 m/s
        const turnRate = 2.95;
        this.explorePlayerHeading -= steerX * turnRate * dt;

        let targetSpeed = 0;
        if (throttleY > 0.05) {
          targetSpeed = throttleY * 11.0;
        } else if (throttleY < -0.05) {
          targetSpeed = throttleY * 6.5;
        } else if (Math.abs(steerX) > 0.14) {
          targetSpeed = Math.abs(steerX) * 7.8;
        }

        const speedAlpha = 1 - Math.exp(-12 * dt);
        this.explorePlayerSpeed = THREE.MathUtils.lerp(
          this.explorePlayerSpeed,
          targetSpeed,
          speedAlpha
        );

        const fwdX = Math.sin(this.explorePlayerHeading);
        const fwdZ = Math.cos(this.explorePlayerHeading);
        this.explorePlayerPos.x += fwdX * this.explorePlayerSpeed * dt;
        this.explorePlayerPos.z += fwdZ * this.explorePlayerSpeed * dt;

        // Soft archipelago playable boundary cushion (Hub, Unlocked Bridges & Realms)
        const footClamp = this.exploreWorld.clampPlayablePosition(
          this.explorePlayerPos,
          this.exploreUnlockedRealms
        );
        if (footClamp.blockedLockedRealm) {
          this.explorePadFeedback = `Help Numberblock ${footClamp.blockedLockedRealm.numberId} on Hub Island to unlock ${footClamp.blockedLockedRealm.name}!`;
          this.explorePadFeedbackTimer = 2.6;
        }

        // Solid collider push-out (fountain core, NPCs, trees, landmarks)
        this.exploreWorld.resolveHorizontalCollision(this.explorePlayerPos, 0.72);

        const groundY = this.exploreWorld.sampleTerrainHeight(
          this.explorePlayerPos.x,
          this.explorePlayerPos.z
        );
        if (!this.explorePlayerGrounded || this.explorePlayerPos.y > groundY + 0.02) {
          this.explorePlayerVy -= 28.0 * dt;
          this.explorePlayerPos.y += this.explorePlayerVy * dt;
          if (this.explorePlayerPos.y <= groundY) {
            this.explorePlayerPos.y = groundY;
            this.explorePlayerVy = 0;
            this.explorePlayerGrounded = true;
            this.particles.emitDust(this.explorePlayerPos, 4);
          }
        } else {
          this.explorePlayerPos.y = groundY;
          this.explorePlayerVy = 0;
          this.explorePlayerGrounded = true;
        }

        if (this.explorePlayerRig) {
          this.explorePlayerRig.group.position.copy(this.explorePlayerPos);
          this.explorePlayerRig.group.rotation.set(0, this.explorePlayerHeading, 0);
          const rigAnim = !this.explorePlayerGrounded
            ? resolveExploreAnimState('hop')
            : Math.abs(this.explorePlayerSpeed) > 0.6
              ? resolveExploreAnimState('walk')
              : resolveExploreAnimState('happy');
          const walkNorm = THREE.MathUtils.clamp(Math.abs(this.explorePlayerSpeed) / 9.5, 0.35, 1.3);
          this.explorePlayerRig.update(dt, this.elapsedTime, rigAnim, -steerX * 0.8, walkNorm);
        }
        if (this.exploreShadowMesh) {
          this.exploreShadowMesh.position.set(
            this.explorePlayerPos.x,
            groundY + 0.04,
            this.explorePlayerPos.z
          );
          const airLift = Math.max(0, this.explorePlayerPos.y - groundY);
          const sScale = Math.max(0.45, 1 - airLift * 0.14);
          this.exploreShadowMesh.scale.setScalar(sScale);
        }

        this.sound.updateKartMotion(0, false, false);
        this.sound.setBoostIntensity(false);
      } else {
        // Driving custom N-wheel kart freely across the island!
        if (this.exploreKartBoostTimer > 0) {
          this.exploreKartBoostTimer = Math.max(0, this.exploreKartBoostTimer - dt);
        }
        const driftHeld = Boolean(kb.drift || tc.drift || gp.driftHeld);
        const isDrifting =
          driftHeld &&
          Math.abs(steerX) > 0.14 &&
          Math.abs(this.exploreKartSpeed) > 9.0 &&
          this.exploreKartGrounded;

        const prevExploreDriftTier: 0 | 1 | 2 | 3 =
          this.exploreKartDriftTimer >= 1.25
            ? 3
            : this.exploreKartDriftTimer >= 0.75
              ? 2
              : this.exploreKartDriftTimer >= 0.3
                ? 1
                : 0;
        let activeExploreDriftTier: 0 | 1 | 2 | 3 = prevExploreDriftTier;

        if (isDrifting) {
          this.exploreKartDriftTimer = Math.min(1.5, this.exploreKartDriftTimer + dt);
          const tier: 0 | 1 | 2 | 3 =
            this.exploreKartDriftTimer >= 1.25
              ? 3
              : this.exploreKartDriftTimer >= 0.75
                ? 2
                : this.exploreKartDriftTimer >= 0.3
                  ? 1
                  : 0;
          activeExploreDriftTier = tier;
          if (tier > prevExploreDriftTier && tier >= 1) {
            this.sound.playDriftTierChime(tier as 1 | 2 | 3);
            this.gamepad.playHapticPreset('drift-tier');
          }
          if (tier >= 1) {
            this.exploreKartDriftSparkTimer += dt;
            if (this.exploreKartDriftSparkTimer >= 0.06) {
              this.exploreKartDriftSparkTimer = 0;
              this.exploreTempVecA
                .copy(this.exploreKartPos)
                .addScaledVector(
                  this.exploreTempVecB.set(
                    Math.sin(this.exploreKartHeading),
                    0,
                    Math.cos(this.exploreKartHeading)
                  ),
                  -1.05
                );
              this.exploreTempVecA.y += 0.2;
              this.particles.emitDriftSparks(this.exploreTempVecA, tier as 1 | 2 | 3);
            }
          }
        } else if (this.exploreKartDriftTimer > 0) {
          if (this.exploreKartDriftTimer >= 0.3) {
            const boostDur =
              this.exploreKartDriftTimer >= 1.25
                ? 2.2
                : this.exploreKartDriftTimer >= 0.75
                  ? 1.6
                  : 1.1;
            this.exploreKartBoostTimer = Math.max(this.exploreKartBoostTimer, boostDur);
            this.playerKart.triggerLandingSquash(5.5);
            this.sound.playBoost();
            this.gamepad.playHapticPreset('boost');
          }
          this.exploreKartDriftTimer = 0;
          this.exploreKartDriftSparkTimer = 0;
          activeExploreDriftTier = 0;
        }

        const spec = NUMBERBLOCK_SPECS[this.currentNumber];
        const maxTopSpeed =
          (28.0 * spec.baseSpeed) + (this.exploreKartBoostTimer > 0 ? 8.5 : 0);
        let desiredSpeed = 0;
        if (this.exploreKartBoostTimer > 0 && throttleY >= -0.05) {
          desiredSpeed = maxTopSpeed;
        } else if (throttleY > 0.05) {
          desiredSpeed = throttleY * maxTopSpeed;
        } else if (throttleY < -0.05) {
          desiredSpeed = throttleY * 11.0;
        }

        const accelRate =
          Math.abs(desiredSpeed) > Math.abs(this.exploreKartSpeed) ? 6.5 : 4.2;
        this.exploreKartSpeed = THREE.MathUtils.lerp(
          this.exploreKartSpeed,
          desiredSpeed,
          1 - Math.exp(-accelRate * dt)
        );

        const speedFactor = THREE.MathUtils.clamp(Math.abs(this.exploreKartSpeed) / 14, 0.38, 1.15);
        const dirSign = this.exploreKartSpeed >= -0.5 ? 1 : -1;
        const driftTurnMult = isDrifting ? 1.32 : 1.0;
        this.exploreKartHeading -=
          steerX * 2.35 * speedFactor * driftTurnMult * dirSign * dt;

        const fwdX = Math.sin(this.exploreKartHeading);
        const fwdZ = Math.cos(this.exploreKartHeading);
        this.exploreKartPos.x += fwdX * this.exploreKartSpeed * dt;
        this.exploreKartPos.z += fwdZ * this.exploreKartSpeed * dt;

        // Soft archipelago playable cushion (Hub, Unlocked Bridges & Realms)
        const clampRes = this.exploreWorld.clampPlayablePosition(
          this.exploreKartPos,
          this.exploreUnlockedRealms
        );
        if (clampRes.clamped) {
          this.exploreKartSpeed *= 0.6;
        }
        if (clampRes.blockedLockedRealm) {
          this.explorePadFeedback = `Help Numberblock ${clampRes.blockedLockedRealm.numberId} on Hub Island to unlock ${clampRes.blockedLockedRealm.name}!`;
          this.explorePadFeedbackTimer = 2.6;
        }

        // Solid collider bounce off fountain core, NPCs, trees & landmarks
        if (
          this.exploreWorld.resolveHorizontalCollision(
            this.exploreKartPos,
            1.28,
            this.exploreCollisionNormal
          )
        ) {
          if (Math.abs(this.exploreKartSpeed) > 8.0) {
            this.sound.playConeBonk();
            this.sceneManager.triggerCameraShake(0.14, 0.16);
            this.gamepad.playHapticPreset('bonk');
          }
          this.exploreKartSpeed *= 0.45;
        }

        // Stunt Ramp driving & launch physics (Fix B10: prevent 2.1m vertical teleport from high back edge!)
        const rampSample: ExploreRampSample | null = this.exploreWorld.getRampInfoAt(
          this.exploreKartPos.x,
          this.exploreKartPos.z
        );
        const rawBaseGroundY = this.exploreWorld.sampleBaseGroundHeight(
          this.exploreKartPos.x,
          this.exploreKartPos.z
        );
        const rampStepUp = rampSample ? rampSample.surfaceY - this.exploreKartPos.y : 0;
        const canClimbRamp =
          Boolean(rampSample) &&
          rampStepUp <= 0.4 &&
          this.exploreKartPos.y <= rampSample!.surfaceY + 0.55 &&
          this.exploreKartVy <= 4.5;

        // If approaching the tall back/side wall of a ramp (step > 0.4m), treat the edge as a soft wall collider!
        if (rampSample && rampStepUp > 0.4) {
          const pushSign =
            (this.exploreKartPos.x - rampSample.ramp.x) * rampSample.forwardX +
              (this.exploreKartPos.z - rampSample.ramp.z) * rampSample.forwardZ >=
            0
              ? 1
              : -1;
          this.exploreKartPos.x += rampSample.forwardX * pushSign * 0.45;
          this.exploreKartPos.z += rampSample.forwardZ * pushSign * 0.45;
          if (Math.abs(this.exploreKartSpeed) > 4.5) {
            this.sound.playConeBonk();
            this.sceneManager.triggerCameraShake(0.12, 0.14);
            this.gamepad.playHapticPreset('bonk');
          }
          this.exploreKartSpeed *= -0.25;
        }

        const baseTerrainY =
          rampSample && rampStepUp > 0.4
            ? rawBaseGroundY
            : this.exploreWorld.sampleTerrainHeight(
                this.exploreKartPos.x,
                this.exploreKartPos.z
              );

        let targetPitch = 0;
        if (rampSample && canClimbRamp) {
          const rampAlignDot = fwdX * rampSample.forwardX + fwdZ * rampSample.forwardZ;
          this.exploreKartPos.y = rampSample.surfaceY;
          this.exploreKartVy = 0;
          this.exploreKartGrounded = true;
          targetPitch = -rampSample.slopeAngle * rampAlignDot;
          this.exploreWasOnRamp = true;
          this.exploreLastRampDirX = rampSample.forwardX;
          this.exploreLastRampDirZ = rampSample.forwardZ;
          this.exploreLastRampProgress = rampSample.progress;

          if (rampSample.progress >= 0.90 && rampAlignDot * this.exploreKartSpeed > 9.0) {
            const launchSpeed = rampAlignDot * this.exploreKartSpeed;
            this.exploreKartVy = 12.2 + Math.min(5.5, launchSpeed * 0.25);
            this.exploreKartGrounded = false;
            this.exploreKartBoostTimer = Math.max(this.exploreKartBoostTimer, 1.5);
            this.exploreWasOnRamp = false;
            this.sound.playRampLaunch();
            this.gamepad.playHapticPreset('ramp');
            this.particles.emitMathMagic(this.exploreKartPos, '#FFD54F', 22);
            this.sceneManager.triggerCameraShake(0.22, 0.24);
            this.setCommentary('Woohoo! Stunt Ramp Boost!');
          }
        } else if (
          this.exploreWasOnRamp &&
          !rampSample &&
          this.exploreLastRampProgress >= 0.65 &&
          this.exploreKartGrounded
        ) {
          const launchDot =
            (fwdX * this.exploreLastRampDirX + fwdZ * this.exploreLastRampDirZ) *
            this.exploreKartSpeed;
          this.exploreWasOnRamp = false;
          if (launchDot > 9.0) {
            this.exploreKartVy = 12.2 + Math.min(5.5, launchDot * 0.25);
            this.exploreKartGrounded = false;
            this.exploreKartBoostTimer = Math.max(this.exploreKartBoostTimer, 1.5);
            this.sound.playRampLaunch();
            this.gamepad.playHapticPreset('ramp');
            this.particles.emitMathMagic(this.exploreKartPos, '#FFD54F', 22);
            this.sceneManager.triggerCameraShake(0.22, 0.24);
            this.setCommentary('Woohoo! Stunt Ramp Boost!');
          }
        } else {
          if (!this.exploreKartGrounded || this.exploreKartPos.y > baseTerrainY + 0.04) {
            const prevKartVy = this.exploreKartVy;
            this.exploreKartVy -= 28.0 * dt;
            this.exploreKartPos.y += this.exploreKartVy * dt;
            targetPitch = THREE.MathUtils.clamp(-this.exploreKartVy * 0.025, -0.26, 0.22);
            if (this.exploreKartPos.y <= baseTerrainY) {
              this.exploreKartPos.y = baseTerrainY;
              if (prevKartVy < -5.0) {
                this.playerKart.triggerLandingSquash(Math.abs(prevKartVy));
                this.particles.emitDust(this.exploreKartPos, 7);
                if (prevKartVy < -8.0) {
                  this.sceneManager.triggerCameraShake(0.18, 0.2);
                  this.gamepad.playHapticPreset('landing');
                }
              }
              this.exploreKartVy = 0;
              this.exploreKartGrounded = true;
              this.exploreWasOnRamp = false;
            }
          } else {
            this.exploreKartPos.y = baseTerrainY;
            this.exploreKartVy = 0;
            this.exploreKartGrounded = true;
            this.exploreWasOnRamp = false;
          }
        }

        this.exploreKartPitch = THREE.MathUtils.lerp(
          this.exploreKartPitch,
          targetPitch,
          1 - Math.exp(-12 * dt)
        );
        this.exploreSteerVisual = THREE.MathUtils.lerp(
          this.exploreSteerVisual,
          -steerX * 0.6,
          1 - Math.exp(-12 * dt)
        );

        const isBoostActive = this.exploreKartBoostTimer > 0;
        const speedRatio = THREE.MathUtils.clamp(Math.abs(this.exploreKartSpeed) / 28, 0, 1.25);
        const kartSurface = this.exploreWorld.getSurfaceTypeAt(
          this.exploreKartPos.x,
          this.exploreKartPos.z
        );
        this.activeSurfaceType = kartSurface;
        this.sound.updateKartMotion(
          speedRatio,
          !this.exploreKartGrounded,
          isBoostActive,
          isDrifting ? 0.65 : 0,
          kartSurface
        );
        this.sound.setBoostIntensity(isBoostActive);

        if (isBoostActive || (this.exploreKartGrounded && Math.abs(this.exploreKartSpeed) > 10)) {
          this.exploreDustTimer += dt;
          if (this.exploreDustTimer >= (isBoostActive ? 0.07 : 0.18)) {
            this.exploreDustTimer = 0;
            if (isBoostActive) {
              this.exploreTempVecA
                .copy(this.exploreKartPos)
                .addScaledVector(
                  this.exploreTempVecB.set(fwdX, 0, fwdZ),
                  -1.2
                );
              this.exploreTempVecA.y += 0.4;
              this.particles.emitBoostTrail(this.exploreTempVecA, spec.primaryColor);
            } else {
              this.particles.emitDust(this.exploreKartPos, 2);
            }
          }
        }

        // Tire trails when boosting or drifting (with 3-tier HDR drift color!)
        this.exploreTempVecA.set(fwdX, 0, fwdZ).normalize();
        this.exploreTempVecB.set(-fwdZ, 0, fwdX).normalize();
        this.exploreTempVecC.set(0, 1, 0);
        this.tireTrails.update(
          dt,
          this.exploreKartPos,
          this.exploreTempVecB,
          this.exploreTempVecC,
          this.exploreTempVecA,
          this.playerKart.getRearWheelTrackHalfWidth(),
          this.exploreKartGrounded,
          isBoostActive,
          isDrifting,
          spec.primaryColor,
          activeExploreDriftTier
        );
      }

      const activePos = this.exploreOnFoot ? this.explorePlayerPos : this.exploreKartPos;

      // Musical Bounce Pads check (when unlocked, near ground & not soaring upward)
      if (this.exploreBouncePadCooldown > 0) {
        this.exploreBouncePadCooldown = Math.max(0, this.exploreBouncePadCooldown - dt);
      } else {
        const groundHereY = this.exploreWorld.sampleTerrainHeight(activePos.x, activePos.z);
        const activeVy = this.exploreOnFoot ? this.explorePlayerVy : this.exploreKartVy;
        if (activePos.y <= groundHereY + 1.1 && activeVy <= 2.5) {
          const bounce = this.exploreWorld.checkBouncePadAt(activePos.x, activePos.z);
          if (bounce && bounce.active && bounce.boostVy > 0) {
            if (this.exploreOnFoot) {
              this.explorePlayerVy = bounce.boostVy;
              this.explorePlayerGrounded = false;
            } else {
              this.exploreKartVy = bounce.boostVy;
              this.exploreKartGrounded = false;
              this.playerKart.triggerHappyHop();
            }
            this.exploreBouncePadCooldown = 0.42;
            const noteIdx = (this.exploreBounceNoteCounter++ % 8) + 1;
            this.playCountChimeSafe(noteIdx);
            this.gamepad.playHapticPreset('bounce');
            this.particles.emitMathMagic(activePos, '#00E5FF', 20);
            this.particles.emitConfetti(activePos, 14);
          }
        }
      }

      // 4-mode Wandering/Split Buddy bump check (on foot & in kart)
      if (!this.activeDrama) {
        const hitRadius = this.exploreOnFoot ? 2.15 : 2.75;
        const collisionMode = this.settings.exploreBuddyCollision;
        for (let i = 0; i < this.exploreWorld.buddies.length; i++) {
          const b = this.exploreWorld.buddies[i];
          if (!b || b.consumed || !b.active || !b.rig.group.visible) continue;
          if (this.isExploreBuddyInImmunity(b)) continue;
          const buddyNum = clampNumberblockId(b.numberId);
          const dist = Math.hypot(activePos.x - b.x, activePos.z - b.z);
          if (dist > hitRadius) continue;

          if (collisionMode === 'combine') {
            if (this.currentNumber + buddyNum <= 20) {
              this.combineWithExploreBuddy(i, buddyNum);
              break;
            }
          } else if (collisionMode === 'ask') {
            // Handled via proximity [E] Combine prompt without auto-merging on contact
            break;
          } else if (collisionMode === 'bounce') {
            const awayX = b.x - activePos.x;
            const awayZ = b.z - activePos.z;
            if (this.exploreWorld.bounceBuddy(i, awayX, awayZ)) {
              this.exploreBuddyImmunityMap.set(b, this.elapsedTime + 1.2);
              if (this.exploreOnFoot) {
                if (this.explorePlayerGrounded) {
                  this.explorePlayerVy = 7.2;
                  this.explorePlayerGrounded = false;
                }
              } else {
                this.exploreKartSpeed =
                  -Math.sign(this.exploreKartSpeed || 1) *
                  Math.max(5.5, Math.abs(this.exploreKartSpeed) * 0.45);
                this.exploreKartVy = Math.max(this.exploreKartVy, 5.2);
                this.exploreKartGrounded = false;
                this.playerKart.triggerHappyHop();
              }
              this.sound.playJump();
              this.gamepad.playHapticPreset('bonk');
              this.particles.emitTapPop(
                this.exploreTempVecA.set(b.x, b.y + 0.8, b.z),
                NUMBERBLOCK_SPECS[buddyNum].primaryColor
              );
              this.sceneManager.triggerCameraShake(0.14, 0.16);
              this.setCommentary(`Boing! Bounced off ${NUMBERBLOCK_SPECS[buddyNum].name}!`);
              break;
            }
          } else if (collisionMode === 'wave') {
            this.exploreBuddyImmunityMap.set(b, this.elapsedTime + 2.4);
            b.pickupCooldown = 2.0;
            b.isWaving = true;
            b.greetCooldown = 4.0;
            this.sound.speakNumber(buddyNum, buddyNum);
            this.particles.emitMathMagic(
              this.exploreTempVecA.set(b.x, b.y + 1.0, b.z),
              NUMBERBLOCK_SPECS[buddyNum].primaryColor,
              10
            );
            this.setCommentary(`${NUMBERBLOCK_SPECS[buddyNum].name} waves hello!`);
            break;
          }
        }
      }

      // 4 Weight Pads check
      this.updateExploreWeightPads(dt, activePos);

      // Footprints & Look-At
      this.updateExploreLookAtAndFootprints();

      // Collectibles pickup check
      const pickupRadSq = this.exploreOnFoot ? 2.4 * 2.4 : 3.1 * 3.1;
      for (let i = 0; i < this.exploreWorld.blobs.length; i++) {
        const blob = this.exploreWorld.blobs[i];
        if (blob.collected) continue;
        if (blob.realmId && !this.exploreUnlockedRealms.has(blob.realmId)) continue;
        const dSq = (activePos.x - blob.x) ** 2 + (activePos.z - blob.z) ** 2;
        if (dSq <= pickupRadSq) {
          this.handleExploreBlobCollected(i);
        }
      }

      this.updateExploreProximityPrompt();
    }

    // Always keep kart model & idle animations updated smoothly (whether parked or driven!)
    this.playerKart.group.position.copy(this.exploreKartPos);
    this.playerKart.group.rotation.order = 'YXZ';
    this.playerKart.group.rotation.set(this.exploreKartPitch, this.exploreKartHeading, 0);
    const kartAlt = Math.max(
      0,
      this.exploreKartPos.y -
        this.exploreWorld.sampleTerrainHeight(this.exploreKartPos.x, this.exploreKartPos.z)
    );
    const kartAnimState: NumberblockAnimState = this.activeDrama?.isExplore
      ? this.activeDrama.transformed
        ? 'celebrate'
        : 'idle'
      : this.exploreOnFoot
        ? 'idle'
        : !this.exploreKartGrounded
          ? 'airborne'
          : this.exploreKartBoostTimer > 0
            ? 'boost'
            : this.exploreKartDriftTimer > 0.1
              ? 'drift'
              : Math.abs(this.exploreKartSpeed) > 1.5
                ? 'racing'
                : 'idle';
    this.playerKart.update(
      exploreSimDt,
      this.elapsedTime,
      this.exploreOnFoot ? 0 : this.exploreKartSpeed,
      this.exploreOnFoot ? 0 : this.exploreSteerVisual,
      !this.exploreKartGrounded,
      kartAnimState,
      kartAlt
    );

    // Update Drop-In 2P Co-Op Helper (Gamepad P2 or Keyboard IJKL+U)
    const activePos = this.exploreOnFoot ? this.explorePlayerPos : this.exploreKartPos;
    const activeHeading = this.exploreOnFoot
      ? this.explorePlayerHeading
      : this.exploreKartHeading;
    if (!this.activeDrama?.isExplore) {
      this.updateExploreCoopP2(exploreSimDt, activePos);
    }

    // Dynamic Explore realm music lead instrument & puzzle calm focus
    let currentRealmId: ExploreRealmId | null = null;
    for (let i = 0; i < EXPLORE_REALMS.length; i++) {
      const r = EXPLORE_REALMS[i];
      if (!this.exploreUnlockedRealms.has(r.id)) continue;
      const dx = activePos.x - r.centerX;
      const dz = activePos.z - r.centerZ;
      if (dx * dx + dz * dz <= r.islandRadius * r.islandRadius) {
        currentRealmId = r.id;
        break;
      }
    }
    if (currentRealmId !== this.exploreLastMusicRealm) {
      this.exploreLastMusicRealm = currentRealmId;
      this.sound.setMusicRealm(currentRealmId);
    }
    const puzzleFocus = Boolean(this.exploreActivePuzzle);
    if (puzzleFocus !== this.exploreLastMusicPuzzleFocus) {
      this.exploreLastMusicPuzzleFocus = puzzleFocus;
      this.sound.setMusicPuzzleFocus(puzzleFocus);
    }

    // Spatial 3D audio for Waterfall, Golden Fountain & nearest waving friend
    {
      this.spatialListenerPos.x = activePos.x;
      this.spatialListenerPos.y = activePos.y + 1.2;
      this.spatialListenerPos.z = activePos.z;
      this.spatialListenerFwd.x = Math.sin(activeHeading);
      this.spatialListenerFwd.y = 0;
      this.spatialListenerFwd.z = Math.cos(activeHeading);

      let sCount = 0;
      const wfPos = this.exploreWorld.getWaterfallPosition(this.spatialScratchPos);
      const sWf = this.spatialSourcesBuf[sCount++];
      sWf.id = 'explore-waterfall';
      sWf.kind = 'waterfall';
      sWf.position.x = wfPos.x;
      sWf.position.y = wfPos.y;
      sWf.position.z = wfPos.z;
      sWf.intensity = 1.0;
      sWf.pitchFactor = 1.0;

      const fnPos = this.exploreWorld.getFountainPosition(this.spatialScratchPos);
      const sFn = this.spatialSourcesBuf[sCount++];
      sFn.id = 'explore-fountain';
      sFn.kind = 'fountain';
      sFn.position.x = fnPos.x;
      sFn.position.y = fnPos.y;
      sFn.position.z = fnPos.z;
      sFn.intensity = 1.0;
      sFn.pitchFactor = 1.0;

      const friendPos = this.exploreWorld.getNearestWavingFriendPos(
        activePos,
        this.spatialScratchFriendPos
      );
      if (friendPos) {
        const sFr = this.spatialSourcesBuf[sCount++];
        sFr.id = 'explore-friend';
        sFr.kind = 'friend';
        sFr.position.x = friendPos.x;
        sFr.position.y = friendPos.y;
        sFr.position.z = friendPos.z;
        sFr.intensity = 0.85;
        sFr.pitchFactor = 1.0;
      }

      this.sound.updateSpatialSources(
        this.spatialListenerPos,
        this.spatialListenerFwd,
        this.spatialSourcesBuf.slice(0, sCount)
      );
    }

    if (this.dramaFlights.length > 0) {
      const fwd = this.exploreTempVecA.set(Math.sin(activeHeading), 0, Math.cos(activeHeading)).normalize();
      const right = this.exploreTempVecB.set(-fwd.z, 0, fwd.x).normalize();
      this.updateDramaFlights(dt, activePos, right, fwd);
    }

    const dialogueHighlightPos = this.exploreActivePuzzle
      ? (this.exploreActivePuzzleTarget?.worldPos ?? null)
      : null;
    this.exploreWorld.update(
      exploreSimDt,
      this.elapsedTime,
      activePos,
      this.exploreOnFoot,
      this.exploreBefriendedNpcs,
      this.exploreOpenedChestIds,
      this.exploreAllActivatedPadsCache,
      dialogueHighlightPos,
      (buddyPos) => {
        this.sound.playCountNote(1);
        this.particles.emitTapPop(buddyPos, '#E53935');
      },
      this.exploreCompletedShrines,
      this.exploreOpenedRealmChests,
      this.exploreCompletedRealmHosts
    );

    // Update smooth 3rd-person camera (with Hero Bullet-Time Drama Focus, NPC two-shot, or 2P Co-Op shared framing!)
    let camSpeedRatio = this.exploreOnFoot
      ? THREE.MathUtils.clamp(Math.abs(this.explorePlayerSpeed) / 11, 0, 1)
      : THREE.MathUtils.clamp(Math.abs(this.exploreKartSpeed) / 28, 0, 1.25);
    const dialoguePos =
      this.exploreActivePuzzle &&
      (this.exploreActivePuzzleTarget?.kind === 'npc' ||
        this.exploreActivePuzzleTarget?.kind === 'realm-host')
        ? this.exploreActivePuzzleTarget.worldPos
        : null;

    if (this.activeDrama?.isExplore) {
      const fwd = this.exploreTempVecA.set(Math.sin(activeHeading), 0, Math.cos(activeHeading)).normalize();
      const dramaProgress = THREE.MathUtils.clamp(
        this.activeDrama.elapsed / this.activeDrama.duration,
        0,
        1
      );
      const focusTarget = this.exploreTempVecB.copy(activePos);
      focusTarget.y += this.exploreOnFoot ? 0.65 : 0.85;
      this.sceneManager.setCameraDramaFocus(
        focusTarget,
        fwd,
        dramaProgress,
        dt,
        this.activeDrama.sideSign
      );
      this.bokehVisualFactor = THREE.MathUtils.lerp(
        this.bokehVisualFactor,
        0.82,
        1 - Math.exp(-8 * dt)
      );
      const focusDist = this.sceneManager.camera.position.distanceTo(focusTarget);
      this.sceneManager.setCinemaParams(0, focusDist, this.bokehVisualFactor);
    } else {
      if (this.bokehVisualFactor > 0.005) {
        this.bokehVisualFactor = THREE.MathUtils.lerp(
          this.bokehVisualFactor,
          0,
          1 - Math.exp(-8 * dt)
        );
        const focusDist = this.sceneManager.camera.position.distanceTo(activePos);
        this.sceneManager.setCinemaParams(0, focusDist, this.bokehVisualFactor);
      }

      // Dynamic 2P Co-Op shared camera: smoothly centers & pulls back to frame both players up to ~22m!
      let camTargetPos = activePos;
      let camOnFoot = this.exploreOnFoot;
      if (this.coopP2Active && !dialoguePos) {
        const sep = Math.hypot(
          this.coopP2Pos.x - activePos.x,
          this.coopP2Pos.z - activePos.z
        );
        const sepNorm = THREE.MathUtils.clamp((sep - 4.0) / 18.0, 0, 1);
        this.coopCameraMidPos.lerpVectors(activePos, this.coopP2Pos, 0.38);
        this.coopCameraMidPos.y += sepNorm * 2.4;
        camTargetPos = this.coopCameraMidPos;
        if (sep > 7.5) {
          camOnFoot = false; // widen base follow distance smoothly to frame both siblings
          camSpeedRatio = Math.max(camSpeedRatio, 0.35 + sepNorm * 0.95);
        }
      }

      this.sceneManager.setExploreCameraFollow(
        dt,
        camTargetPos,
        activeHeading,
        camSpeedRatio,
        camOnFoot,
        dialoguePos
      );
    }
    this.sceneManager.updateEnvironment(dt, this.elapsedTime, activePos);

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.05) {
      this.hudSyncTimer = 0;
      this.syncHudImmediate();
    }
  }

  public toggleExploreVehicle(): void {
    if (
      this.disposed ||
      this.mode !== 'explore' ||
      this.screen !== 'playing' ||
      !this.exploreWorld ||
      this.exploreHopAnim ||
      this.exploreActivePuzzle ||
      this.exploreWorldMapOpen
    ) {
      return;
    }

    this.exploreMorphPadOpen = false;
    this.exploreMorphMinimized = false;

    if (this.exploreOnFoot) {
      const dist = Math.hypot(
        this.explorePlayerPos.x - this.exploreKartPos.x,
        this.explorePlayerPos.z - this.exploreKartPos.z
      );
      if (dist > 6.2) {
        this.summonExploreKart();
      }
      this.explorePlayerSpeed = 0;
      this.explorePlayerGrounded = true;
      this.explorePlayerVy = 0;
      this.exploreHopAnim = {
        elapsed: 0,
        duration: 0.38,
        entering: true,
        startPos: this.explorePlayerPos.clone(),
        endPos: this.exploreKartPos.clone().add(new THREE.Vector3(0, 0.85, 0)),
      };
      this.sound.playJump();
      this.syncHudImmediate();
      return;
    }

    // Hop out of kart onto ground beside it
    this.exploreKartSpeed *= 0.2;
    this.exploreKartDriftTimer = 0;
    this.exploreKartBoostTimer = 0;
    this.exploreOnFoot = true;
    this.setPlayerKartOccupied(false);

    const h = this.exploreKartHeading;
    const exitPos = new THREE.Vector3(
      this.exploreKartPos.x + Math.cos(h) * 2.8,
      0,
      this.exploreKartPos.z - Math.sin(h) * 2.8
    );
    this.exploreWorld.clampPlayablePosition(exitPos, this.exploreUnlockedRealms);
    this.exploreWorld.resolveHorizontalCollision(exitPos, 0.72);
    exitPos.y = this.exploreWorld.sampleTerrainHeight(exitPos.x, exitPos.z);

    this.explorePlayerHeading = h;
    this.explorePlayerSpeed = 0;
    this.explorePlayerVy = 0;
    this.explorePlayerGrounded = true;
    this.explorePrevFootPos.copy(exitPos);
    this.exploreFootprintAccumDist = 0;

    if (this.explorePlayerRig) {
      this.explorePlayerRig.group.visible = true;
    }
    if (this.exploreShadowMesh) {
      this.exploreShadowMesh.visible = true;
    }

    this.exploreHopAnim = {
      elapsed: 0,
      duration: 0.38,
      entering: false,
      startPos: this.exploreKartPos.clone().add(new THREE.Vector3(0, 0.9, 0)),
      endPos: exitPos,
    };
    this.sound.playJump();
    this.syncHudImmediate();
  }

  public summonExploreKart(): void {
    if (
      this.disposed ||
      this.mode !== 'explore' ||
      this.screen !== 'playing' ||
      !this.exploreWorld ||
      !this.exploreOnFoot ||
      this.exploreHopAnim ||
      this.exploreWorldMapOpen
    ) {
      return;
    }
    const h = this.explorePlayerHeading;
    const pos = new THREE.Vector3(
      this.explorePlayerPos.x - Math.cos(h) * 3.1,
      0,
      this.explorePlayerPos.z + Math.sin(h) * 3.1
    );
    this.exploreWorld.clampPlayablePosition(pos, this.exploreUnlockedRealms);
    this.exploreWorld.resolveHorizontalCollision(pos, 1.3);
    pos.y = this.exploreWorld.sampleTerrainHeight(pos.x, pos.z);

    this.exploreKartPos.copy(pos);
    this.exploreKartHeading = h;
    this.exploreKartSpeed = 0;
    this.exploreKartVy = 0;
    this.exploreKartGrounded = true;
    this.exploreKartPitch = 0;
    this.playerKart.group.position.copy(this.exploreKartPos);
    this.playerKart.group.rotation.set(0, this.exploreKartHeading, 0);
    this.playerKart.triggerHappyHop();

    this.particles.emitDramaShockwave(
      this.exploreKartPos,
      NUMBERBLOCK_SPECS[this.currentNumber].primaryColor
    );
    this.sound.playCombineMagic();
    this.updateExploreProximityPrompt();
    this.syncHudImmediate();
  }

  private showDialogueBlocksForTarget(targetWorldPos: THREE.Vector3, visual: ExploreVisualModel): void {
    if (!this.exploreWorld) return;
    const activePos = this.exploreOnFoot ? this.explorePlayerPos : this.exploreKartPos;
    const midPoint = this.exploreTempVecA.lerpVectors(activePos, targetWorldPos, 0.5).clone();
    this.exploreWorld.showDialogueBlocks(midPoint, visual);
  }

  public triggerExploreInteract(): void {
    if (
      this.disposed ||
      this.mode !== 'explore' ||
      this.screen !== 'playing' ||
      !this.exploreWorld ||
      this.pauseController.isPaused() ||
      this.exploreHopAnim ||
      this.exploreActivePuzzle ||
      this.exploreWorldMapOpen ||
      Boolean(this.activeDrama?.isExplore)
    ) {
      return;
    }

    if (this.exploreMorphPadOpen) {
      this.closeExploreMorphPad();
      return;
    }

    this.updateExploreProximityPrompt();
    const prompt = this.exploreActivePrompt;
    if (!prompt) return;

    if (prompt.kind === 'hop-in' || prompt.kind === 'hop-out') {
      this.toggleExploreVehicle();
      return;
    }

    if (prompt.kind === 'combine-buddy' && prompt.targetId !== undefined) {
      const idx = Number(prompt.targetId);
      const buddy = Number.isFinite(idx) ? this.exploreWorld.buddies[idx] : undefined;
      if (buddy && !buddy.consumed && buddy.active && !this.isExploreBuddyInImmunity(buddy)) {
        const buddyNum = clampNumberblockId(buddy.numberId);
        if (this.currentNumber + buddyNum <= 20) {
          this.combineWithExploreBuddy(idx, buddyNum);
        }
      }
      return;
    }

    if (prompt.kind === 'weight-pad' && prompt.targetId) {
      const pad =
        EXPLORE_WEIGHT_PADS.find((p) => p.id === prompt.targetId) ??
        EXPLORE_REALM_WEIGHT_PADS.find((p) => p.id === prompt.targetId);
      if (pad) {
        this.explorePadFeedback = pad.hintPrompt;
        this.explorePadFeedbackTimer = 3.0;
        this.sound.playUiClick();
        this.sound.speakCharacter('announcer', pad.hintPrompt, undefined, 'high');
        this.syncHudImmediate();
      }
      return;
    }

    if (prompt.kind === 'locked-realm' && prompt.targetId) {
      const realm = EXPLORE_REALM_BY_ID[prompt.targetId as ExploreRealmId];
      if (realm) {
        const msg = `Help Numberblock ${realm.numberId} on Hub Island to unlock ${realm.name}!`;
        this.explorePadFeedback = msg;
        this.explorePadFeedbackTimer = 3.2;
        this.sound.playUiClick();
        this.sound.speakCharacter('announcer', msg, undefined, 'high');
        this.syncHudImmediate();
      }
      return;
    }

    if (prompt.kind === 'morph-pad') {
      this.exploreMorphPadOpen = true;
      this.exploreMorphMinimized = false;
      this.sound.playCombineMagic();
      this.sound.speakCharacter(
        'announcer',
        'Magic Morph Pad! Pick any number from one to twenty!',
        undefined,
        'high'
      );
      this.syncHudImmediate();
      return;
    }

    if (prompt.kind === 'talk-npc' && prompt.targetId) {
      const npc = EXPLORE_NPCS.find((n) => n.id === prompt.targetId);
      if (!npc) return;
      const variant = this.exploreNpcVariantCounts.get(npc.id) ?? 0;
      const seenIds = this.getExploreSeenIds(npc.id);
      const puzzle = pickAdaptiveNpcPuzzle(
        npc.id,
        this.settings.educationLevel,
        variant,
        mathProgressStore.getWeakestSkill(this.settings.educationLevel),
        seenIds
      );
      this.recordExploreAskedQuestion(npc.id, puzzle.id);
      const npcY = this.exploreWorld.sampleTerrainHeight(npc.worldX, npc.worldZ);
      const targetPos = new THREE.Vector3(npc.worldX, npcY, npc.worldZ);

      this.clearExplorePuzzleTimer();
      this.stopExploreCountAlong();
      this.exploreActivePuzzle = this.shuffleExplorePuzzleChoices(puzzle);
      this.exploreActivePuzzleTarget = {
        kind: 'npc',
        npcId: npc.id,
        worldPos: targetPos,
      };
      this.explorePuzzleAttempts = 0;
      this.explorePuzzleFocusIndex = 0;
      this.explorePuzzleSolved = false;
      this.explorePuzzleFeedback = null;

      // Turn player gently toward NPC
      if (this.exploreOnFoot) {
        this.explorePlayerHeading = Math.atan2(
          npc.worldX - this.explorePlayerPos.x,
          npc.worldZ - this.explorePlayerPos.z
        );
        if (this.explorePlayerRig) {
          this.explorePlayerRig.group.rotation.y = this.explorePlayerHeading;
        }
      }

      this.showDialogueBlocksForTarget(targetPos, puzzle.visual);
      this.sound.playUiClick();
      this.sound.speakCharacterPrompt(
        puzzle.speakerNumber,
        `${puzzle.greeting} ${puzzle.prompt}`,
        'high'
      );
      this.syncHudImmediate();
      return;
    }

    if (prompt.kind === 'talk-realm-host' && prompt.targetId) {
      const host = EXPLORE_REALM_HOSTS.find((h) => h.id === prompt.targetId);
      if (!host || !this.exploreUnlockedRealms.has(host.realmId)) return;
      const seenIds = this.getExploreSeenIds(host.id);
      const puzzle = generateRealmHostPuzzle(host.id, this.settings.educationLevel, seenIds);
      this.recordExploreAskedQuestion(host.id, puzzle.id);
      const hostY = this.exploreWorld.sampleTerrainHeight(host.worldX, host.worldZ);
      const targetPos = new THREE.Vector3(host.worldX, hostY, host.worldZ);

      this.clearExplorePuzzleTimer();
      this.stopExploreCountAlong();
      this.exploreActivePuzzle = this.shuffleExplorePuzzleChoices(puzzle);
      this.exploreActivePuzzleTarget = {
        kind: 'realm-host',
        hostId: host.id,
        realmId: host.realmId,
        worldPos: targetPos,
      };
      this.explorePuzzleAttempts = 0;
      this.explorePuzzleFocusIndex = 0;
      this.explorePuzzleSolved = false;
      this.explorePuzzleFeedback = null;

      if (this.exploreOnFoot) {
        this.explorePlayerHeading = Math.atan2(
          host.worldX - this.explorePlayerPos.x,
          host.worldZ - this.explorePlayerPos.z
        );
        if (this.explorePlayerRig) {
          this.explorePlayerRig.group.rotation.y = this.explorePlayerHeading;
        }
      }

      this.showDialogueBlocksForTarget(targetPos, puzzle.visual);
      this.sound.playUiClick();
      this.sound.speakCharacterPrompt(
        puzzle.speakerNumber,
        `${puzzle.greeting} ${puzzle.prompt}`,
        'high'
      );
      this.syncHudImmediate();
      return;
    }

    if (prompt.kind === 'solve-shrine' && prompt.targetId) {
      const shrine = EXPLORE_REALM_SHRINES.find((s) => s.id === prompt.targetId);
      if (!shrine || !this.exploreUnlockedRealms.has(shrine.realmId)) return;
      const seenIds = this.getExploreSeenIds(shrine.id);
      const puzzle = generateRealmShrinePuzzle(shrine.id, this.settings.educationLevel, seenIds);
      this.recordExploreAskedQuestion(shrine.id, puzzle.id);
      const shrineY = this.exploreWorld.sampleTerrainHeight(shrine.worldX, shrine.worldZ);
      const targetPos = new THREE.Vector3(shrine.worldX, shrineY, shrine.worldZ);

      this.clearExplorePuzzleTimer();
      this.stopExploreCountAlong();
      this.exploreActivePuzzle = this.shuffleExplorePuzzleChoices(puzzle);
      this.exploreActivePuzzleTarget = {
        kind: 'shrine',
        shrineId: shrine.id,
        realmId: shrine.realmId,
        worldPos: targetPos,
      };
      this.explorePuzzleAttempts = 0;
      this.explorePuzzleFocusIndex = 0;
      this.explorePuzzleSolved = false;
      this.explorePuzzleFeedback = null;

      if (this.exploreOnFoot) {
        this.explorePlayerHeading = Math.atan2(
          shrine.worldX - this.explorePlayerPos.x,
          shrine.worldZ - this.explorePlayerPos.z
        );
        if (this.explorePlayerRig) {
          this.explorePlayerRig.group.rotation.y = this.explorePlayerHeading;
        }
      }

      this.showDialogueBlocksForTarget(targetPos, puzzle.visual);
      this.sound.playUiClick();
      this.sound.speakCharacterPrompt(
        puzzle.speakerNumber,
        `${puzzle.greeting} ${puzzle.prompt}`,
        'high'
      );
      this.syncHudImmediate();
      return;
    }

    if (prompt.kind === 'open-chest' && prompt.targetId) {
      const chestIdx = EXPLORE_CHEST_SPOTS.findIndex((c) => c.id === prompt.targetId);
      if (chestIdx < 0) return;
      const spot = EXPLORE_CHEST_SPOTS[chestIdx];
      if (this.exploreOpenedChestIds.has(spot.id)) return;

      const seenIds = this.getExploreSeenIds(spot.id);
      const puzzle = generateChestPuzzle(chestIdx, this.settings.educationLevel, seenIds);
      this.recordExploreAskedQuestion(spot.id, puzzle.id);
      const chestY = this.exploreWorld.sampleTerrainHeight(spot.worldX, spot.worldZ);
      const targetPos = new THREE.Vector3(spot.worldX, chestY, spot.worldZ);

      this.clearExplorePuzzleTimer();
      this.stopExploreCountAlong();
      this.exploreActivePuzzle = this.shuffleExplorePuzzleChoices(puzzle);
      this.exploreActivePuzzleTarget = {
        kind: 'chest',
        chestId: spot.id,
        chestIndex: chestIdx,
        worldPos: targetPos,
      };
      this.explorePuzzleAttempts = 0;
      this.explorePuzzleFocusIndex = 0;
      this.explorePuzzleSolved = false;
      this.explorePuzzleFeedback = null;

      this.showDialogueBlocksForTarget(targetPos, puzzle.visual);
      this.sound.playUiClick();
      this.sound.speakCharacterPrompt(
        puzzle.speakerNumber,
        `${puzzle.greeting} ${puzzle.prompt}`,
        'high'
      );
      this.syncHudImmediate();
      return;
    }

    if (prompt.kind === 'open-realm-chest' && prompt.targetId) {
      const rChest = EXPLORE_REALM_CHESTS.find((c) => c.id === prompt.targetId);
      if (!rChest || !this.exploreUnlockedRealms.has(rChest.realmId)) return;
      if (this.exploreOpenedRealmChests.has(rChest.id)) return;

      const seenIds = this.getExploreSeenIds(rChest.id);
      const puzzle = generateRealmChestPuzzle(rChest.id, this.settings.educationLevel, seenIds);
      this.recordExploreAskedQuestion(rChest.id, puzzle.id);
      const chestY = this.exploreWorld.sampleTerrainHeight(rChest.worldX, rChest.worldZ);
      const targetPos = new THREE.Vector3(rChest.worldX, chestY, rChest.worldZ);

      this.clearExplorePuzzleTimer();
      this.stopExploreCountAlong();
      this.exploreActivePuzzle = this.shuffleExplorePuzzleChoices(puzzle);
      this.exploreActivePuzzleTarget = {
        kind: 'realm-chest',
        chestId: rChest.id,
        realmId: rChest.realmId,
        worldPos: targetPos,
      };
      this.explorePuzzleAttempts = 0;
      this.explorePuzzleFocusIndex = 0;
      this.explorePuzzleSolved = false;
      this.explorePuzzleFeedback = null;

      this.showDialogueBlocksForTarget(targetPos, puzzle.visual);
      this.sound.playUiClick();
      this.sound.speakCharacterPrompt(
        puzzle.speakerNumber,
        `${puzzle.greeting} ${puzzle.prompt}`,
        'high'
      );
      this.syncHudImmediate();
    }
  }

  public answerExplorePuzzle(choice: number): void {
    if (
      this.disposed ||
      this.mode !== 'explore' ||
      this.screen !== 'playing' ||
      !this.exploreActivePuzzle ||
      this.explorePuzzleSolved
    ) {
      return;
    }

    const puzzle = this.exploreActivePuzzle;
    const isCorrect = choice === puzzle.correctChoice;
    mathProgressStore.recordAttempt(puzzle.skillKey ?? 'counting', isCorrect);

    if (!isCorrect) {
      this.explorePuzzleAttempts++;
      this.sound.playUiClick();
      if (this.explorePuzzleAttempts === 1) {
        // 1st miss: friendly visual/spoken hint
        this.explorePuzzleFeedback = puzzle.hint;
        this.sound.speakCharacterHint(puzzle.speakerNumber, `Almost! ${puzzle.hint}`);
        this.triggerExploreCountAlong({ speakNumbers: false });
      } else if (this.explorePuzzleAttempts === 2) {
        // 2nd miss: spoken count-along helper highlight!
        this.explorePuzzleFeedback = `Let's count along together! ${puzzle.hint}`;
        this.sound.speakCharacterHint(
          puzzle.speakerNumber,
          `Let us count along together! Watch the glowing blocks!`
        );
        this.triggerExploreCountAlong({ speakNumbers: true });
      } else {
        // 3rd+ miss: guided solve-together reveal focusing the answer button!
        const correctIdx = puzzle.choices.indexOf(puzzle.correctChoice);
        if (correctIdx >= 0) {
          this.explorePuzzleFocusIndex = correctIdx;
        }
        const ansWord =
          puzzle.correctChoice >= 1 && puzzle.correctChoice <= 20
            ? NUMBER_WORDS[puzzle.correctChoice as NumberblockId]
            : String(puzzle.correctChoice);
        this.explorePuzzleFeedback = `Let's solve it together! The answer is ${puzzle.correctChoice}! Tap ${puzzle.correctChoice} to celebrate!`;
        this.sound.playCombineMagic();
        this.sound.speakCharacterHint(
          puzzle.speakerNumber,
          `Let us solve it together! The answer is ${ansWord}! Tap ${ansWord} to celebrate!`
        );
      }
      this.syncHudImmediate();
      return;
    }

    this.stopExploreCountAlong();
    this.explorePuzzleSolved = true;
    this.exploreMarkerVersion++;
    this.gamepad.playHapticPreset('boost');

    const target = this.exploreActivePuzzleTarget;
    let newlyOpenedRealmName: string | null = null;
    let isReplay = false;
    if (target?.kind === 'npc' && target.npcId) {
      this.recordExploreAskedQuestion(target.npcId, puzzle.id);
      isReplay = this.exploreBefriendedNpcs.has(target.npcId);
      this.exploreBefriendedNpcs.add(target.npcId);
      if (!isReplay) {
        this.exploreCompletedQuestIds.add(puzzle.id);
      }
      this.exploreNpcVariantCounts.set(
        target.npcId,
        (this.exploreNpcVariantCounts.get(target.npcId) ?? 0) + 1
      );
      if (EXPLORE_TRANSFORM_NPCS.has(target.npcId)) {
        this.exploreTransformedDistricts.add(target.npcId);
        this.exploreWorld?.applyDistrictTransform(target.npcId, true);
      }
      const realm = EXPLORE_REALM_BY_NPC[target.npcId];
      if (realm && !this.exploreUnlockedRealms.has(realm.id)) {
        this.exploreUnlockedRealms.add(realm.id);
        this.exploreWorld?.setRealmUnlocked(realm.id, true, true);
        newlyOpenedRealmName = realm.name;
      }
    } else if (target?.kind === 'realm-host' && target.hostId) {
      this.recordExploreAskedQuestion(target.hostId, puzzle.id);
      isReplay = this.exploreCompletedRealmHosts.has(target.hostId);
      this.exploreCompletedRealmHosts.add(target.hostId);
      this.exploreWorld?.setRealmHostCompleted(target.hostId, true);
      if (!isReplay) {
        this.exploreCompletedQuestIds.add(puzzle.id);
      }
    } else if (target?.kind === 'chest' && target.chestId) {
      this.recordExploreAskedQuestion(target.chestId, puzzle.id);
      this.exploreOpenedChestIds.add(target.chestId);
      this.exploreCompletedQuestIds.add(puzzle.id);
    } else if (target?.kind === 'realm-chest' && target.chestId) {
      this.recordExploreAskedQuestion(target.chestId, puzzle.id);
      this.exploreOpenedRealmChests.add(target.chestId);
      this.exploreCompletedQuestIds.add(puzzle.id);
      this.exploreWorld?.setRealmChestOpened(target.chestId, true);
    } else if (target?.kind === 'shrine' && target.shrineId) {
      this.recordExploreAskedQuestion(target.shrineId, puzzle.id);
      isReplay = this.exploreCompletedShrines.has(target.shrineId);
      if (!isReplay) {
        this.exploreCompletedShrines.add(target.shrineId);
        this.exploreCompletedQuestIds.add(puzzle.id);
        this.exploreWorld?.setShrineCompleted(target.shrineId, true);
      }
    }

    const xpAward = isReplay
      ? Math.max(20, Math.round(puzzle.xpReward * 0.6))
      : puzzle.xpReward;
    const starAward = isReplay
      ? Math.max(1, Math.ceil(puzzle.starReward * 0.5))
      : puzzle.starReward;

    this.explorePuzzleFeedback = puzzle.celebration;
    this.exploreStars += starAward;

    // Unlock Explorer Stickers!
    const earnedStickers: StickerId[] = [];
    if (this.exploreCompletedQuestIds.size >= 1 || this.exploreBefriendedNpcs.size >= 1) {
      earnedStickers.push('numberland-explorer');
    }
    if (this.exploreCompletedQuestIds.size >= 5) {
      earnedStickers.push('quest-hero');
    }
    if (this.exploreTransformedDistricts.size >= 3) {
      earnedStickers.push('world-builder');
    }
    if (earnedStickers.length > 0) {
      const unlocked = this.stickerStore.unlockMany(earnedStickers);
      if (unlocked.length > 0) {
        this.ui.updateStickerBook(this.stickerStore.getUnlocked());
      }
    }

    const burstPos = target?.worldPos ?? (this.exploreOnFoot ? this.explorePlayerPos : this.exploreKartPos);
    const speakerColor = NUMBERBLOCK_SPECS[puzzle.speakerNumber].primaryColor;
    this.particles.emitConfetti(burstPos, 42);
    this.particles.emitDramaShockwave(burstPos, speakerColor);
    this.sound.playCombineMagic();
    this.sound.playCrowdCheer();
    if (newlyOpenedRealmName) {
      this.sound.playFinishFanfare();
    }
    const celebrationSpeech = newlyOpenedRealmName
      ? `${puzzle.celebration} You unlocked ${newlyOpenedRealmName}!`
      : puzzle.celebration;
    this.sound.speakCharacterCelebration(
      puzzle.speakerNumber,
      celebrationSpeech,
      'high'
    );

    this.exploreRecentToast = newlyOpenedRealmName
      ? {
          id: `${puzzle.id}-realm`,
          title: `NEW REALM OPENED: ${newlyOpenedRealmName}!`,
          subtitle: 'Cross the glowing bridge or open the Map [Tab] to teleport!',
          xp: xpAward,
          stars: starAward,
          accentHex: speakerColor,
        }
      : {
          id: isReplay ? `${puzzle.id}-bonus` : puzzle.id,
          title: isReplay ? `Bonus Practice: ${puzzle.title}` : puzzle.title,
          subtitle: puzzle.celebration,
          xp: xpAward,
          stars: starAward,
          accentHex: speakerColor,
        };
    this.exploreToastTimer = 3.8;
    this.grantExploreXp(xpAward);

    if (puzzle.morphReward) {
      this.morphExploreNumber(puzzle.morphReward, { silentSpeech: true });
    }

    this.persistExploreState();
    this.syncHudImmediate();

    const session = this.raceSessionId;
    this.clearExplorePuzzleTimer();
    this.explorePuzzleCloseTimer = window.setTimeout(() => {
      this.explorePuzzleCloseTimer = null;
      if (this.disposed || session !== this.raceSessionId || this.mode !== 'explore') {
        return;
      }
      this.closeExplorePuzzle(true);
    }, 4500);
  }

  public closeExplorePuzzle(preserveVoice = false): void {
    if (this.exploreActivePuzzle !== null) {
      this.exploreModalClosedAtMs = performance.now();
      if (!preserveVoice) {
        this.sound.stopVoice();
      }
    }
    this.clearExplorePuzzleTimer();
    this.stopExploreCountAlong();
    this.exploreWorld?.clearDialogueBlocks();
    this.exploreActivePuzzle = null;
    this.exploreActivePuzzleTarget = null;
    this.explorePuzzleAttempts = 0;
    this.explorePuzzleSolved = false;
    this.explorePuzzleFeedback = null;
    if (this.mode === 'explore' && this.screen === 'playing') {
      this.updateExploreProximityPrompt();
      this.syncHudImmediate();
    }
  }

  public speakExplorePuzzlePrompt(): void {
    if (this.disposed || this.mode !== 'explore' || !this.exploreActivePuzzle) return;
    const p = this.exploreActivePuzzle;
    this.sound.speakCharacterPrompt(p.speakerNumber, p.prompt, 'high');
  }

  public speakExploreNumber(num: number): void {
    if (this.disposed) return;
    const clamped = clampNumberblockId(num);
    this.sound.speakNumber(clamped, clamped);
  }

  public triggerExploreCountAlong(opts?: { speakNumbers?: boolean }): void {
    if (this.disposed || this.mode !== 'explore' || !this.exploreActivePuzzle) return;
    this.stopExploreCountAlong();

    const puzzle = this.exploreActivePuzzle;
    const vis = puzzle.visual;
    const rawTotal =
      puzzle.manipulativeTarget ??
      vis.totalNum ??
      vis.targetNum ??
      vis.leftNum ??
      puzzle.correctChoice;
    const total = Math.max(1, Math.min(20, Math.round(rawTotal)));

    const session = ++this.exploreCountAlongSession;
    this.exploreCountAlongActive = true;
    this.exploreCountAlongTotal = total;
    this.exploreCountAlongStep = 0;

    const runStep = (step: number): void => {
      if (
        this.disposed ||
        session !== this.exploreCountAlongSession ||
        this.mode !== 'explore' ||
        !this.exploreActivePuzzle
      ) {
        return;
      }

      if (step > total) {
        this.exploreCountAlongActive = false;
        this.exploreCountAlongStep = 0;
        this.exploreCountAlongTimerId = null;
        this.explorePlayerRig?.highlightBlock(null);
        this.syncHudImmediate();
        return;
      }

      this.exploreCountAlongStep = step;
      const clampedStep = clampNumberblockId(step);
      this.playCountChimeSafe(clampedStep);
      if (opts?.speakNumbers !== false) {
        this.sound.playClip(
          `num_${clampedStep}`,
          NUMBER_WORDS[clampedStep],
          clampedStep,
          'high'
        );
      }

      if (this.explorePlayerRig && step - 1 < this.explorePlayerRig.blockMeshes.length) {
        this.explorePlayerRig.highlightBlock(step - 1);
      } else {
        this.explorePlayerRig?.highlightBlock(null);
      }

      this.syncHudImmediate();
      this.exploreCountAlongTimerId = window.setTimeout(() => {
        runStep(step + 1);
      }, 480);
    };

    runStep(1);
  }

  public morphExploreNumber(
    target: NumberblockId,
    opts?: { silentSpeech?: boolean }
  ): void {
    if (this.disposed) return;
    const prevVal = this.currentNumber;
    const clamped = clampNumberblockId(target);
    this.currentNumber = clamped;
    this.selectedRacer = clamped;
    this.ui.setSelectedRacer(clamped);

    const spec = NUMBERBLOCK_SPECS[clamped];
    this.exploreLayoutCols = spec.columns;
    this.exploreLayoutRows = spec.rows;

    this.playerKart.setDriver(clamped);
    this.setPlayerKartOccupied(!this.exploreOnFoot);
    this.playerKart.triggerTransformFlash(spec.primaryColor);

    // Pooled cube-by-cube morph choreography (reuses cached NumberblockRigs with zero 1-frame dispose churn!)
    if (this.explorePlayerRig) {
      this.explorePlayerRig.group.visible = false;
      this.exploreRigPool.set(this.explorePlayerRig.id, this.explorePlayerRig);

      let nextRig = this.exploreRigPool.get(clamped);
      if (!nextRig) {
        nextRig = new NumberblockRig(clamped, 0.54, undefined, 'hero');
        this.exploreRigPool.set(clamped, nextRig);
        this.sceneManager.scene.add(nextRig.group);
      } else {
        nextRig.setLayoutOverride(undefined);
      }
      nextRig.group.position.copy(this.explorePlayerPos);
      nextRig.group.rotation.set(0, this.explorePlayerHeading, 0);
      nextRig.group.visible = this.exploreOnFoot;
      nextRig.triggerCombineChoreography(prevVal, clamped);
      this.explorePlayerRig = nextRig;
    }

    // Play joyful ascending cube-stack chime notes when morphing to a new value
    for (const id of this.morphChimeTimers) {
      window.clearTimeout(id);
    }
    this.morphChimeTimers = [];
    if (clamped !== prevVal) {
      const steps = Math.min(5, Math.abs(clamped - prevVal));
      const dir = clamped > prevVal ? 1 : -1;
      for (let i = 0; i < steps; i++) {
        const noteVal = Math.max(1, Math.min(10, prevVal + dir * (i + 1)));
        const tId = window.setTimeout(() => {
          if (!this.disposed) {
            this.playCountChimeSafe(noteVal);
          }
        }, i * 55);
        this.morphChimeTimers.push(tId);
      }
    }

    const pos = this.exploreOnFoot ? this.explorePlayerPos : this.exploreKartPos;
    this.particles.emitDramaShockwave(pos, spec.primaryColor);
    this.particles.emitConfetti(pos, 26);
    this.sound.playCombineMagic();
    if (!opts?.silentSpeech) {
      this.sound.playCharacterCatchphrase(clamped, 'high');
    }

    if (this.mode === 'explore' && this.screen === 'playing') {
      this.persistExploreState();
      this.syncHudImmediate();
    }
  }

  public closeExploreMorphPad(): void {
    if (this.exploreMorphPadOpen) {
      this.exploreModalClosedAtMs = performance.now();
    }
    this.exploreMorphPadOpen = false;
    this.exploreMorphMinimized = false;
    if (this.mode === 'explore' && this.screen === 'playing') {
      this.updateExploreProximityPrompt();
      this.syncHudImmediate();
    }
  }

  public setExploreMorphMinimized(minimized: boolean): void {
    if (this.disposed) return;
    if (this.exploreMorphMinimized === minimized) return;
    this.exploreMorphMinimized = minimized;
    if (this.mode === 'explore' && this.screen === 'playing') {
      this.updateExploreProximityPrompt();
    }
  }

  public setExploreEducationLevel(level: EducationLevel): void {
    if (this.disposed) return;
    const changedSetting = this.settings.educationLevel !== level;
    if (changedSetting) {
      this.settings = { ...this.settings, educationLevel: level };
      this.ui.updateSettings(this.settings);
    }

    // Live-regenerate currently open dialogue/chest puzzle so difficulty toggle shows immediately!
    if (
      this.exploreActivePuzzle &&
      !this.explorePuzzleSolved &&
      this.exploreActivePuzzleTarget &&
      this.exploreActivePuzzle.educationLevel !== level
    ) {
      this.stopExploreCountAlong();
      const target = this.exploreActivePuzzleTarget;
      if (target.kind === 'npc' && target.npcId) {
        const variant = this.exploreNpcVariantCounts.get(target.npcId) ?? 0;
        const seenIds = this.getExploreSeenIds(target.npcId);
        this.exploreActivePuzzle = this.shuffleExplorePuzzleChoices(
          pickAdaptiveNpcPuzzle(
            target.npcId,
            level,
            variant,
            mathProgressStore.getWeakestSkill(level),
            seenIds
          )
        );
        this.recordExploreAskedQuestion(target.npcId, this.exploreActivePuzzle.id);
      } else if (target.kind === 'realm-host' && target.hostId) {
        const seenIds = this.getExploreSeenIds(target.hostId);
        this.exploreActivePuzzle = this.shuffleExplorePuzzleChoices(
          generateRealmHostPuzzle(target.hostId, level, seenIds)
        );
        this.recordExploreAskedQuestion(target.hostId, this.exploreActivePuzzle.id);
      } else if (target.kind === 'chest' && target.chestIndex !== undefined) {
        const deckKey = target.chestId ?? `chest-${target.chestIndex}`;
        const seenIds = this.getExploreSeenIds(deckKey);
        this.exploreActivePuzzle = this.shuffleExplorePuzzleChoices(
          generateChestPuzzle(target.chestIndex, level, seenIds)
        );
        this.recordExploreAskedQuestion(deckKey, this.exploreActivePuzzle.id);
      } else if (target.kind === 'realm-chest' && target.chestId) {
        const seenIds = this.getExploreSeenIds(target.chestId);
        this.exploreActivePuzzle = this.shuffleExplorePuzzleChoices(
          generateRealmChestPuzzle(target.chestId, level, seenIds)
        );
        this.recordExploreAskedQuestion(target.chestId, this.exploreActivePuzzle.id);
      } else if (target.kind === 'shrine' && target.shrineId) {
        const seenIds = this.getExploreSeenIds(target.shrineId);
        this.exploreActivePuzzle = this.shuffleExplorePuzzleChoices(
          generateRealmShrinePuzzle(target.shrineId, level, seenIds)
        );
        this.recordExploreAskedQuestion(target.shrineId, this.exploreActivePuzzle.id);
      }
      this.explorePuzzleAttempts = 0;
      this.explorePuzzleFocusIndex = 0;
      this.explorePuzzleFeedback = null;
      this.showDialogueBlocksForTarget(target.worldPos, this.exploreActivePuzzle.visual);
      this.sound.playUiClick();
      this.sound.speakCharacterPrompt(
        this.exploreActivePuzzle.speakerNumber,
        this.exploreActivePuzzle.prompt,
        'high'
      );
    }

    if (this.mode === 'explore' && this.screen === 'playing') {
      this.syncHudImmediate();
    }
  }

  private shuffleExplorePuzzleChoices(puzzle: ExplorePuzzle): ExplorePuzzle {
    const choices = [...puzzle.choices];
    for (let i = choices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = choices[i];
      choices[i] = choices[j];
      choices[j] = tmp;
    }
    return { ...puzzle, choices };
  }

  public setExploreWorldMapOpen(open: boolean): void {
    if (this.disposed || this.mode !== 'explore' || this.screen !== 'playing') return;
    if (open) {
      this.exploreMorphPadOpen = false;
      this.exploreMorphMinimized = false;
    }
    this.exploreWorldMapOpen = open;
    this.sound.playUiClick();
    this.syncHudImmediate();
  }

  public toggleExploreWorldMap(): void {
    this.setExploreWorldMapOpen(!this.exploreWorldMapOpen);
  }

  public buildExploreTeleportPoints(): ExploreTeleportPoint[] {
    const points: ExploreTeleportPoint[] = [
      {
        id: 'hub-welcome',
        kind: 'hub',
        label: 'Welcome Plaza',
        subtitle: 'Hub Island Spawn • Kart Garage Bay',
        x: 3.2,
        z: 56,
        unlocked: true,
        numberId: 4,
        accentHex: '#43A047',
      },
      {
        id: 'hub-fountain',
        kind: 'hub',
        label: 'Number Fountain',
        subtitle: 'Hub Island Center',
        x: 0,
        z: 12,
        unlocked: true,
        accentHex: '#29B6F6',
      },
      {
        id: 'hub-morph',
        kind: 'hub',
        label: 'Magic Morph Pad',
        subtitle: 'Transform Into 1–20',
        x: 0,
        z: 34.5,
        unlocked: true,
        accentHex: '#AB47BC',
      },
    ];

    for (const npc of EXPLORE_NPCS) {
      const nr = Math.hypot(npc.worldX, npc.worldZ);
      const scale = nr > 3.8 ? (nr - 3.8) / nr : 0.78;
      points.push({
        id: `hub-${npc.id}`,
        kind: 'npc',
        label: `${npc.name} (${npc.numberId})`,
        subtitle: `${npc.biomeName} • ${npc.role}`,
        x: Math.round(npc.worldX * scale * 10) / 10,
        z: Math.round(npc.worldZ * scale * 10) / 10,
        unlocked: true,
        numberId: npc.numberId,
        accentHex: npc.accentHex,
        completed: this.exploreBefriendedNpcs.has(npc.id),
      });
    }

    for (const pad of EXPLORE_WEIGHT_PADS) {
      const pr = Math.hypot(pad.worldX, pad.worldZ) || 1;
      const safeScale = pr > 3.4 ? (pr - 3.4) / pr : 0.85;
      points.push({
        id: pad.id,
        kind: 'pad',
        label: pad.title,
        subtitle: `${pad.biomeName} • Weight Pad`,
        x: Math.round(pad.worldX * safeScale * 10) / 10,
        z: Math.round(pad.worldZ * safeScale * 10) / 10,
        unlocked: true,
        numberId: pad.targetNumber,
        accentHex: pad.accentHex,
        completed: this.exploreActivatedPads.has(pad.id),
      });
    }

    for (const realm of EXPLORE_REALMS) {
      const unlocked = this.exploreUnlockedRealms.has(realm.id);
      const solvedCount = EXPLORE_REALM_SHRINES.filter(
        (s) => s.realmId === realm.id && this.exploreCompletedShrines.has(s.id)
      ).length;
      const npcSpec = NUMBERBLOCK_SPECS[realm.numberId];
      points.push({
        id: realm.id,
        kind: 'realm',
        label: realm.name,
        subtitle: realm.focusSummary,
        x: realm.teleportX,
        z: realm.teleportZ,
        unlocked,
        lockedHint: `Answer ${npcSpec.name} (${realm.numberId}) right on Hub Island to open ${realm.name}!`,
        unlockNpcTeleportId: `hub-${realm.npcId}`,
        numberId: realm.numberId,
        realmId: realm.id,
        accentHex: realm.accentHex,
        completedCount: solvedCount,
        totalCount: 3,
        completed: unlocked && solvedCount >= 3,
      });
    }

    for (const host of EXPLORE_REALM_HOSTS) {
      const realm = EXPLORE_REALM_BY_ID[host.realmId];
      const unlocked = this.exploreUnlockedRealms.has(host.realmId);
      const dx = host.worldX - realm.centerX;
      const dz = host.worldZ - realm.centerZ;
      const d = Math.hypot(dx, dz) || 1;
      const safeR = Math.max(4, d - 3.6);
      points.push({
        id: host.id,
        kind: 'realm-host',
        label: `${host.name} (${host.numberId})`,
        subtitle: `${realm.name} • ${host.role}`,
        x: Math.round((realm.centerX + (dx / d) * safeR) * 10) / 10,
        z: Math.round((realm.centerZ + (dz / d) * safeR) * 10) / 10,
        unlocked,
        lockedHint: `Help ${NUMBERBLOCK_SPECS[realm.numberId].name} (${realm.numberId}) to unlock ${realm.name}!`,
        unlockNpcTeleportId: `hub-${realm.npcId}`,
        numberId: host.numberId,
        realmId: host.realmId,
        accentHex: host.accentHex,
        completed: this.exploreCompletedRealmHosts.has(host.id),
      });
    }

    for (const shrine of EXPLORE_REALM_SHRINES) {
      const realm = EXPLORE_REALM_BY_ID[shrine.realmId];
      const unlocked = this.exploreUnlockedRealms.has(shrine.realmId);
      const dx = shrine.worldX - realm.centerX;
      const dz = shrine.worldZ - realm.centerZ;
      const d = Math.hypot(dx, dz) || 1;
      const safeR = Math.max(4, d - 3.6);
      const tx = Math.round((realm.centerX + (dx / d) * safeR) * 10) / 10;
      const tz = Math.round((realm.centerZ + (dz / d) * safeR) * 10) / 10;
      points.push({
        id: shrine.id,
        kind: 'shrine',
        label: shrine.title,
        subtitle: `${realm.name} • ${shrine.topicTag}`,
        x: tx,
        z: tz,
        unlocked,
        lockedHint: `Help ${NUMBERBLOCK_SPECS[realm.numberId].name} (${realm.numberId}) to unlock ${realm.name}!`,
        unlockNpcTeleportId: `hub-${realm.npcId}`,
        numberId: shrine.numberId,
        realmId: shrine.realmId,
        accentHex: shrine.accentHex,
        completed: this.exploreCompletedShrines.has(shrine.id),
      });
    }

    for (const rPad of EXPLORE_REALM_WEIGHT_PADS) {
      if (!rPad.realmId) continue;
      const realm = EXPLORE_REALM_BY_ID[rPad.realmId];
      const unlocked = this.exploreUnlockedRealms.has(rPad.realmId);
      const dx = rPad.worldX - realm.centerX;
      const dz = rPad.worldZ - realm.centerZ;
      const d = Math.hypot(dx, dz) || 1;
      const safeR = Math.max(4, d - 3.2);
      points.push({
        id: rPad.id,
        kind: 'pad',
        label: rPad.title,
        subtitle: `${realm.name} • Realm Weight Pad`,
        x: Math.round((realm.centerX + (dx / d) * safeR) * 10) / 10,
        z: Math.round((realm.centerZ + (dz / d) * safeR) * 10) / 10,
        unlocked,
        lockedHint: `Help ${NUMBERBLOCK_SPECS[realm.numberId].name} (${realm.numberId}) to unlock ${realm.name}!`,
        unlockNpcTeleportId: `hub-${realm.npcId}`,
        numberId: rPad.targetNumber,
        realmId: rPad.realmId,
        accentHex: rPad.accentHex,
        completed: this.exploreActivatedRealmPads.has(rPad.id),
      });
    }

    for (const chest of EXPLORE_REALM_CHESTS) {
      const realm = EXPLORE_REALM_BY_ID[chest.realmId];
      const unlocked = this.exploreUnlockedRealms.has(chest.realmId);
      const dx = chest.worldX - realm.centerX;
      const dz = chest.worldZ - realm.centerZ;
      const d = Math.hypot(dx, dz) || 1;
      const safeR = Math.max(4, d - 3.4);
      points.push({
        id: chest.id,
        kind: 'realm-chest',
        label: chest.title,
        subtitle: `${realm.name} • Treasure Chest`,
        x: Math.round((realm.centerX + (dx / d) * safeR) * 10) / 10,
        z: Math.round((realm.centerZ + (dz / d) * safeR) * 10) / 10,
        unlocked,
        lockedHint: `Help ${NUMBERBLOCK_SPECS[realm.numberId].name} (${realm.numberId}) to unlock ${realm.name}!`,
        unlockNpcTeleportId: `hub-${realm.npcId}`,
        numberId: chest.numberId,
        realmId: chest.realmId,
        accentHex: chest.accentHex,
        completed: this.exploreOpenedRealmChests.has(chest.id),
      });
    }

    return points;
  }

  public teleportExploreTo(targetId: string): boolean {
    if (
      this.disposed ||
      this.mode !== 'explore' ||
      this.screen !== 'playing' ||
      !this.exploreWorld
    ) {
      return false;
    }
    const target = this.buildExploreTeleportPoints().find((p) => p.id === targetId);
    if (!target) return false;

    if (!target.unlocked) {
      this.explorePadFeedback =
        target.lockedHint ?? 'Locked! Help that Numberblock first to open this realm!';
      this.explorePadFeedbackTimer = 3.2;
      this.sound.playUiClick();
      this.syncHudImmediate();
      return false;
    }

    this.closeExplorePuzzle();
    this.closeExploreMorphPad();
    this.cancelDramaSequence();
    this.clearDramaFlights();
    this.exploreHopAnim = null;
    this.exploreWorldMapOpen = false;

    const ty = this.exploreWorld.sampleTerrainHeight(target.x, target.z);
    const shrineTarget =
      target.kind === 'shrine'
        ? EXPLORE_REALM_SHRINES.find((s) => s.id === target.id)
        : undefined;
    const hostTarget =
      target.kind === 'realm-host'
        ? EXPLORE_REALM_HOSTS.find((h) => h.id === target.id)
        : undefined;
    const chestTarget =
      target.kind === 'realm-chest'
        ? EXPLORE_REALM_CHESTS.find((c) => c.id === target.id)
        : undefined;
    const padTarget =
      target.kind === 'pad'
        ? (EXPLORE_WEIGHT_PADS.find((p) => p.id === target.id) ??
          EXPLORE_REALM_WEIGHT_PADS.find((p) => p.id === target.id))
        : undefined;
    const lookTarget = shrineTarget ?? hostTarget ?? chestTarget ?? padTarget;
    const faceHeading = lookTarget
      ? Math.atan2(lookTarget.worldX - target.x, lookTarget.worldZ - target.z)
      : target.realmId && target.kind === 'realm'
        ? EXPLORE_REALM_BY_ID[target.realmId].angleRad
        : target.kind === 'npc' && target.unlockNpcTeleportId === undefined
          ? Math.atan2(-target.x, -target.z) + Math.PI
          : Math.PI;

    const kOffset = new THREE.Vector3(
      target.x + Math.cos(faceHeading) * 3.0,
      0,
      target.z - Math.sin(faceHeading) * 3.0
    );
    this.exploreWorld.clampPlayablePosition(kOffset, this.exploreUnlockedRealms);
    this.exploreWorld.resolveHorizontalCollision(kOffset, 1.3);
    kOffset.y = this.exploreWorld.sampleTerrainHeight(kOffset.x, kOffset.z);

    if (this.exploreOnFoot) {
      this.explorePlayerPos.set(target.x, ty, target.z);
      this.explorePlayerHeading = faceHeading;
      this.explorePlayerSpeed = 0;
      this.explorePlayerVy = 0;
      this.explorePlayerGrounded = true;
      this.explorePrevFootPos.copy(this.explorePlayerPos);
      if (this.explorePlayerRig) {
        this.explorePlayerRig.group.position.copy(this.explorePlayerPos);
        this.explorePlayerRig.group.rotation.set(0, this.explorePlayerHeading, 0);
      }
      this.exploreKartPos.copy(kOffset);
      this.exploreKartHeading = faceHeading;
      this.exploreKartSpeed = 0;
      this.exploreKartVy = 0;
      this.exploreKartGrounded = true;
      this.playerKart.group.position.copy(this.exploreKartPos);
      this.playerKart.group.rotation.set(0, this.exploreKartHeading, 0);
    } else {
      this.exploreKartPos.set(target.x, ty, target.z);
      this.exploreKartHeading = faceHeading;
      this.exploreKartSpeed = 0;
      this.exploreKartVy = 0;
      this.exploreKartGrounded = true;
      this.exploreKartPitch = 0;
      this.explorePlayerPos.copy(this.exploreKartPos);
      this.explorePlayerHeading = faceHeading;
      this.playerKart.group.position.copy(this.exploreKartPos);
      this.playerKart.group.rotation.set(0, this.exploreKartHeading, 0);
    }

    const activePos = this.exploreOnFoot ? this.explorePlayerPos : this.exploreKartPos;
    this.particles.emitDramaShockwave(activePos, target.accentHex);
    this.particles.emitConfetti(activePos, 24);
    this.sound.playCombineMagic();
    this.sound.playCharacterCatchphrase(
      target.numberId ?? this.currentNumber,
      'high'
    );
    this.exploreRecentToast = {
      id: `tp-${target.id}-${Math.round(this.elapsedTime * 10)}`,
      title: `Teleported to ${target.label}!`,
      subtitle: target.subtitle,
      xp: 0,
      stars: 0,
      accentHex: target.accentHex,
    };
    this.exploreToastTimer = 2.8;
    this.sceneManager.resetCameraFollow();
    this.sceneManager.setExploreCameraFollow(
      0.5,
      activePos,
      this.exploreOnFoot ? this.explorePlayerHeading : this.exploreKartHeading,
      0,
      this.exploreOnFoot,
      null
    );
    this.updateExploreProximityPrompt();
    this.persistExploreState();
    this.syncHudImmediate();
    return true;
  }

  private rebuildCachedExploreStaticMarkers(): void {
    if (!this.exploreWorld) {
      this.cachedExploreStaticMarkers = [];
      this.cachedExploreMarkerVersion = this.exploreMarkerVersion;
      return;
    }

    const markers: ExploreMinimapMarker[] = [
      {
        id: 'fountain',
        kind: 'fountain',
        x: EXPLORE_FOUNTAIN_POS.x,
        z: EXPLORE_FOUNTAIN_POS.z,
        label: 'Golden Fountain',
      },
      {
        id: 'morph-pad',
        kind: 'morph',
        x: EXPLORE_MORPH_PAD_POS.x,
        z: EXPLORE_MORPH_PAD_POS.z,
        label: 'Morph Pad',
      },
    ];

    for (const pad of EXPLORE_WEIGHT_PADS) {
      markers.push({
        id: pad.id,
        kind: 'pad',
        x: pad.worldX,
        z: pad.worldZ,
        numberId: pad.targetNumber,
        label: pad.title,
        completed: this.exploreActivatedPads.has(pad.id),
      });
    }
    for (const rPad of EXPLORE_REALM_WEIGHT_PADS) {
      if (rPad.realmId && !this.exploreUnlockedRealms.has(rPad.realmId)) continue;
      markers.push({
        id: rPad.id,
        kind: 'pad',
        x: rPad.worldX,
        z: rPad.worldZ,
        numberId: rPad.targetNumber,
        label: rPad.title,
        realmId: rPad.realmId,
        unlocked: true,
        completed: this.exploreActivatedRealmPads.has(rPad.id),
      });
    }

    for (const npc of EXPLORE_NPCS) {
      markers.push({
        id: npc.id,
        kind: 'npc',
        x: npc.worldX,
        z: npc.worldZ,
        numberId: npc.numberId,
        label: npc.name,
        completed: this.exploreBefriendedNpcs.has(npc.id),
      });
    }

    for (const realm of EXPLORE_REALMS) {
      const unlocked = this.exploreUnlockedRealms.has(realm.id);
      const solvedInRealm = EXPLORE_REALM_SHRINES.filter(
        (s) => s.realmId === realm.id && this.exploreCompletedShrines.has(s.id)
      ).length;
      markers.push({
        id: realm.id,
        kind: 'realm',
        x: realm.centerX,
        z: realm.centerZ,
        numberId: realm.numberId,
        label: realm.name,
        realmId: realm.id,
        unlocked,
        completed: unlocked && solvedInRealm >= 3,
      });
    }

    for (const host of EXPLORE_REALM_HOSTS) {
      const unlocked = this.exploreUnlockedRealms.has(host.realmId);
      if (!unlocked) continue;
      markers.push({
        id: host.id,
        kind: 'realm-host',
        x: host.worldX,
        z: host.worldZ,
        numberId: host.numberId,
        label: host.name,
        realmId: host.realmId,
        unlocked: true,
        completed: this.exploreCompletedRealmHosts.has(host.id),
      });
    }

    for (const shrine of EXPLORE_REALM_SHRINES) {
      const unlocked = this.exploreUnlockedRealms.has(shrine.realmId);
      if (!unlocked) continue;
      markers.push({
        id: shrine.id,
        kind: 'shrine',
        x: shrine.worldX,
        z: shrine.worldZ,
        numberId: shrine.numberId,
        label: shrine.title,
        realmId: shrine.realmId,
        unlocked: true,
        completed: this.exploreCompletedShrines.has(shrine.id),
      });
    }

    for (const spot of EXPLORE_CHEST_SPOTS) {
      markers.push({
        id: spot.id,
        kind: 'chest',
        x: spot.worldX,
        z: spot.worldZ,
        label: spot.title,
        completed: this.exploreOpenedChestIds.has(spot.id),
      });
    }
    for (const rChest of EXPLORE_REALM_CHESTS) {
      const unlocked = this.exploreUnlockedRealms.has(rChest.realmId);
      if (!unlocked) continue;
      markers.push({
        id: rChest.id,
        kind: 'realm-chest',
        x: rChest.worldX,
        z: rChest.worldZ,
        numberId: rChest.numberId,
        label: rChest.title,
        realmId: rChest.realmId,
        unlocked: true,
        completed: this.exploreOpenedRealmChests.has(rChest.id),
      });
    }

    for (const blob of this.exploreWorld.blobs) {
      if (blob.collected) continue;
      if (blob.realmId && !this.exploreUnlockedRealms.has(blob.realmId)) continue;
      markers.push({
        id: blob.id,
        kind: 'blob',
        x: blob.x,
        z: blob.z,
      });
    }

    this.cachedExploreStaticMarkers = markers;
    this.cachedExploreMarkerVersion = this.exploreMarkerVersion;
    this.exploreMarkersBuf = [
      ...markers,
      {
        id: 'player-kart',
        kind: 'kart',
        x: this.exploreKartPos.x,
        z: this.exploreKartPos.z,
        numberId: this.currentNumber,
      },
      {
        id: 'player',
        kind: 'player',
        x: this.explorePlayerPos.x,
        z: this.explorePlayerPos.z,
        numberId: this.currentNumber,
        highlight: true,
      },
    ];
  }

  public getExploreState(): ExploreHudState | null {
    if (this.mode !== 'explore' || !this.exploreWorld) return null;

    const activePos = this.exploreOnFoot ? this.explorePlayerPos : this.exploreKartPos;
    const activeHeading = this.exploreOnFoot
      ? this.explorePlayerHeading
      : this.exploreKartHeading;
    const activeSpeed = this.exploreOnFoot
      ? Math.abs(this.explorePlayerSpeed)
      : Math.abs(this.exploreKartSpeed);

    const xpStats = this.computeExploreLevelStats(this.exploreXp);
    const kartDist = Math.round(
      Math.hypot(
        this.explorePlayerPos.x - this.exploreKartPos.x,
        this.explorePlayerPos.z - this.exploreKartPos.z
      )
    );

    // Zero-churn cached markers: only rebuild the 55-190 marker list when progress/realms change!
    if (this.cachedExploreMarkerVersion !== this.exploreMarkerVersion) {
      this.rebuildCachedExploreStaticMarkers();
    }
    const len = this.exploreMarkersBuf.length;
    if (len >= 2) {
      const kartMarker = this.exploreMarkersBuf[len - 2];
      kartMarker.x = this.exploreKartPos.x;
      kartMarker.z = this.exploreKartPos.z;
      kartMarker.numberId = this.currentNumber;

      const playerMarker = this.exploreMarkersBuf[len - 1];
      playerMarker.x = activePos.x;
      playerMarker.z = activePos.z;
      playerMarker.numberId = this.currentNumber;
    }

    if (this.cachedExploreTeleportVersion !== this.exploreMarkerVersion) {
      this.cachedExploreTeleportPoints = this.buildExploreTeleportPoints();
      this.cachedExploreTeleportVersion = this.exploreMarkerVersion;
    }

    const curSpec = NUMBERBLOCK_SPECS[this.currentNumber];
    let nearestBuddyPos: { x: number; z: number; numberId: NumberblockId } | undefined;
    let nearestBuddyDistSq = Infinity;
    for (let i = 0; i < this.exploreWorld.buddies.length; i++) {
      const b = this.exploreWorld.buddies[i];
      if (!b || b.consumed || !b.active || !b.rig.group.visible) continue;
      const dSq = (activePos.x - b.x) ** 2 + (activePos.z - b.z) ** 2;
      if (dSq < nearestBuddyDistSq) {
        nearestBuddyDistSq = dSq;
        nearestBuddyPos = { x: b.x, z: b.z, numberId: b.numberId };
      }
    }

    return {
      active: this.screen === 'playing',
      onFoot: this.exploreOnFoot,
      playerNumberId: this.currentNumber,
      worldX: activePos.x,
      worldZ: activePos.z,
      headingRad: activeHeading,
      speedKmh: Math.round(activeSpeed * 2.2),
      biomeName: getBiomeNameForPos(activePos.x, activePos.z),
      educationLevel: this.settings.educationLevel,
      xp: this.exploreXp,
      xpIntoLevel: xpStats.xpIntoLevel,
      xpForNextLevel: xpStats.xpForNextLevel,
      explorerLevel: xpStats.explorerLevel,
      explorerRankTitle: getExplorerRankTitle(xpStats.explorerLevel),
      stars: this.exploreStars,
      blobsCollected: this.exploreBlobsCollected,
      blobsTotal: this.exploreWorld.blobs.length,
      chestsOpened: this.exploreOpenedChestIds.size + this.exploreOpenedRealmChests.size,
      chestsTotal: EXPLORE_CHEST_SPOTS.length + EXPLORE_REALM_CHESTS.length,
      questsCompleted: this.exploreCompletedQuestIds.size,
      questsTotal:
        EXPLORE_NPCS.length +
        EXPLORE_CHEST_SPOTS.length +
        EXPLORE_REALM_SHRINES.length +
        EXPLORE_REALM_HOSTS.length +
        EXPLORE_REALM_CHESTS.length,
      befriendedNpcs: Array.from(this.exploreBefriendedNpcs),
      completedQuestIds: Array.from(this.exploreCompletedQuestIds),
      openedChestIds: [
        ...Array.from(this.exploreOpenedChestIds),
        ...Array.from(this.exploreOpenedRealmChests),
      ],
      activePrompt: this.exploreActivePrompt,
      activePuzzle: this.exploreActivePuzzle,
      puzzleAttempts: this.explorePuzzleAttempts,
      puzzleSolved: this.explorePuzzleSolved,
      puzzleFeedback: this.explorePuzzleFeedback,
      kartDistanceMeters: kartDist,
      kartParkedX: this.exploreKartPos.x,
      kartParkedZ: this.exploreKartPos.z,
      morphPadOpen: this.exploreMorphPadOpen,
      markers: this.exploreMarkersBuf,
      recentToast: this.exploreRecentToast,
      activeLayoutCols: this.exploreLayoutCols ?? curSpec.columns,
      activeLayoutRows: this.exploreLayoutRows ?? curSpec.rows,
      availableLayouts: getCompositeLayoutsForNumber(this.currentNumber),
      canSplit: this.currentNumber >= 2,
      activatedPadIds: [
        ...Array.from(this.exploreActivatedPads),
        ...Array.from(this.exploreActivatedRealmPads),
      ],
      transformedDistrictIds: Array.from(this.exploreTransformedDistricts),
      padsActivated: this.exploreActivatedPads.size + this.exploreActivatedRealmPads.size,
      padsTotal: EXPLORE_WEIGHT_PADS.length + EXPLORE_REALM_WEIGHT_PADS.length,
      padFeedback: this.explorePadFeedback,
      countAlongActive: this.exploreCountAlongActive,
      countAlongStep: this.exploreCountAlongStep,
      countAlongTotal: this.exploreCountAlongTotal,
      roamingBuddyCount: this.exploreWorld.getActiveBuddyCount(),
      dramaActive: Boolean(this.activeDrama?.isExplore),
      nearestBuddyPos,
      unlockedRealmIds: Array.from(this.exploreUnlockedRealms),
      completedShrineIds: Array.from(this.exploreCompletedShrines),
      shrinesSolved: this.exploreCompletedShrines.size,
      shrinesTotal: EXPLORE_REALM_SHRINES.length,
      worldMapOpen: this.exploreWorldMapOpen,
      teleportPoints: this.cachedExploreTeleportPoints,
      explorePuzzleFocusIndex: this.explorePuzzleFocusIndex,
      activeProfileId: mathProgressStore.getActiveProfileId(),
      coopP2Active: this.coopP2Active,
      surfaceType: this.activeSurfaceType,
      p2NumberId: this.coopP2Active ? this.coopP2NumberId : undefined,
      p2WorldX: this.coopP2Active ? this.coopP2Pos.x : undefined,
      p2WorldZ: this.coopP2Active ? this.coopP2Pos.z : undefined,
    };
  }
}
