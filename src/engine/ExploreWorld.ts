import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import * as exploreCurriculum from '../data/exploreCurriculum';
import {
  EXPLORE_CHEST_SPOTS,
  EXPLORE_FOUNTAIN_POS,
  EXPLORE_MORPH_PAD_POS,
  EXPLORE_NPCS,
  EXPLORE_RAMPS,
  EXPLORE_REALMS,
  EXPLORE_REALM_SHRINES,
} from '../data/exploreCurriculum';
import { NUMBERBLOCK_SPECS } from '../data/numberblocks';
import { isSoftwareGpuDetected } from '../platform/capabilities';
import type {
  ExploreBuddyCollisionMode,
  ExploreNpcId,
  ExploreNpcSpec,
  ExploreRealmId,
  ExploreRealmShrineSpec,
  ExploreRealmSpec,
  ExploreVisualModel,
  ExploreWeightPadSpec,
  NumberblockId,
} from '../types/game';
import {
  createContactShadowTexture,
  createDiceFaceTexture,
  createGrassTexture,
  createNumberBadgeTexture,
  createWoodRampTexture,
  getMaxTextureAnisotropy,
} from '../utils/textures';
import { AssetLibrary } from './AssetLibrary';
import { NumberblockAnimState, NumberblockRig } from './NumberblockMesh';

export interface ExploreRampSpec {
  id: string;
  x: number;
  z: number;
  yawRad: number;
  width: number;
  length: number;
  height: number;
}

export interface ExploreRampSample {
  ramp: ExploreRampSpec;
  surfaceY: number;
  progress: number;
  forwardX: number;
  forwardZ: number;
  slopeAngle: number;
}

export interface ExploreCollider {
  x: number;
  z: number;
  radius: number;
  kind: 'fountain' | 'npc' | 'tree' | 'landmark';
}

export interface ExploreBlobPickup {
  id: string;
  index: number;
  x: number;
  z: number;
  baseY: number;
  color: string;
  collected: boolean;
  mesh: THREE.Group;
  phase: number;
  realmId?: ExploreRealmId;
}

export interface ExploreBuddyActor {
  id: string;
  index: number;
  numberId: NumberblockId;
  x: number;
  y: number;
  z: number;
  consumed: boolean;
  active: boolean;
  pickupCooldown: number;
  spawnCooldown: number;
  rig: NumberblockRig;
  shadowMesh: THREE.Mesh;
  badgeSprite: THREE.Sprite;
  patrolMode: 'ring' | 'circle';
  centerX: number;
  centerZ: number;
  angle: number;
  radius: number;
  angularSpeed: number;
  phase: number;
  currentYaw: number;
  greetCooldown: number;
  isWaving: boolean;
  isSplitSpawned: boolean;
  respawnTimer: number;
  velX: number;
  velY: number;
  velZ: number;
  isAirborne: boolean;
}

export interface ExploreBouncePadSample {
  active: boolean;
  boostVy: number;
  noteIndex?: number;
  color?: string;
}

export interface ExploreWeightPadActor {
  spec: ExploreWeightPadSpec;
  x: number;
  z: number;
  radius: number;
  activated: boolean;
  group: THREE.Group;
  outerRing: THREE.Mesh;
  outerRingMat: THREE.MeshStandardMaterial;
  discMat: THREE.MeshStandardMaterial;
  cornerCrystals: THREE.Mesh[];
  cornerMat: THREE.MeshStandardMaterial;
}

export interface ExploreShrineActor {
  spec: ExploreRealmShrineSpec;
  group: THREE.Group;
  crystalMesh: THREE.Mesh;
  beaconGroup: THREE.Group;
  uncompletedMarker: THREE.Object3D;
  completedMarker: THREE.Object3D;
  ringMat: THREE.MeshStandardMaterial;
  completed: boolean;
}

interface ExploreRealmBuild {
  spec: ExploreRealmSpec;
  group: THREE.Group;
  bridgeGroup: THREE.Group;
  sealedGateGroup: THREE.Group;
  barrierBeam: THREE.Mesh;
  foamRing: THREE.Mesh;
  landmarkSpinObj: THREE.Object3D | null;
  landmarkFloatObj: THREE.Object3D | null;
  landmarkFloatBaseY: number;
  unlocked: boolean;
  unlockProgress: number;
  shrines: ExploreShrineActor[];
}

interface ExploreNpcActor {
  spec: ExploreNpcSpec;
  pedestalGroup: THREE.Group;
  rig: NumberblockRig;
  currentYaw: number;
  beaconGroup: THREE.Group;
  uncompletedMarker: THREE.Object3D;
  completedMarker: THREE.Object3D;
  baseBeaconY: number;
}

interface ExploreChestActor {
  id: string;
  title: string;
  x: number;
  z: number;
  accentHex: string;
  group: THREE.Group;
  lidPivot: THREE.Group;
  lidAngle: number;
  questionMark: THREE.Object3D;
  shimmerRing: THREE.Mesh;
  treasureGem: THREE.Mesh;
}

interface ExploreBalloon {
  group: THREE.Group;
  angle: number;
  radius: number;
  baseY: number;
  speed: number;
  phase: number;
}

interface ExploreButterfly {
  group: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  centerX: number;
  centerZ: number;
  baseY: number;
  rx: number;
  rz: number;
  angle: number;
  speed: number;
  phase: number;
}

interface ExploreCloudShadow {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  speedX: number;
  speedZ: number;
  scaleX: number;
  scaleZ: number;
}

interface ExploreFootprint {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  maxAge: number;
  active: boolean;
}

interface ExploreBouncePadActor {
  x: number;
  z: number;
  radius: number;
  group: THREE.Group;
  starPad: THREE.Mesh;
  starMat: THREE.MeshStandardMaterial;
  pulseRing: THREE.Mesh;
  noteSprite: THREE.Sprite;
  reboundTimer: number;
  phase: number;
}

interface BrookSamplePoint {
  x: number;
  z: number;
  tx: number;
  tz: number;
  nx: number;
  nz: number;
  halfW: number;
  t: number;
}

interface FlatZone {
  x: number;
  z: number;
  innerR: number;
  outerR: number;
  innerSq: number;
  outerSq: number;
  invSpan: number;
}

const FALLBACK_EXPLORE_WEIGHT_PADS: ExploreWeightPadSpec[] = [
  {
    id: 'pad-square',
    title: 'Square Weight Pad',
    rule: 'square',
    validNumbers: [1, 4, 9, 16],
    districtId: 'npc-four',
    biomeName: 'Square Square',
    worldX: 26,
    worldZ: 28,
    radius: 3.4,
    accentHex: '#43A047',
    rewardXp: 50,
    rewardStars: 3,
    hintPrompt: 'Step on me as a Square Number (1, 4, 9, or 16)!',
    unlockMessage: 'Square Pad Unlocked!',
  },
  {
    id: 'pad-rainbow',
    title: 'Seven Rainbow Weight Pad',
    rule: 'exact',
    targetNumber: 7,
    validNumbers: [7],
    districtId: 'npc-seven',
    biomeName: 'Rainbow Overlook',
    worldX: -38,
    worldZ: -50,
    radius: 3.4,
    accentHex: '#AB47BC',
    rewardXp: 50,
    rewardStars: 3,
    hintPrompt: 'Become Seven to unlock the Rainbow Bridge!',
    unlockMessage: 'Rainbow Pad Unlocked!',
  },
  {
    id: 'pad-rocket',
    title: 'Ten Rocket Weight Pad',
    rule: 'exact',
    targetNumber: 10,
    validNumbers: [10],
    districtId: 'npc-ten',
    biomeName: 'Rocket Ridge',
    worldX: 36,
    worldZ: -54,
    radius: 3.4,
    accentHex: '#E53935',
    rewardXp: 50,
    rewardStars: 3,
    hintPrompt: 'Become Ten to ignite the Rocket Launchpad!',
    unlockMessage: 'Rocket Pad Unlocked!',
  },
  {
    id: 'pad-rectangle',
    title: 'Twelve Rectangle Weight Pad',
    rule: 'exact',
    targetNumber: 12,
    validNumbers: [12],
    districtId: 'npc-twelve',
    biomeName: 'Rectangle Gardens',
    worldX: 0,
    worldZ: -60,
    radius: 3.4,
    accentHex: '#FB8C00',
    rewardXp: 50,
    rewardStars: 3,
    hintPrompt: 'Become Twelve to bloom the Conservatory!',
    unlockMessage: 'Conservatory Pad Unlocked!',
  },
];

const RESOLVED_WEIGHT_PADS: ExploreWeightPadSpec[] =
  (exploreCurriculum as unknown as { EXPLORE_WEIGHT_PADS?: ExploreWeightPadSpec[] })
    .EXPLORE_WEIGHT_PADS ?? FALLBACK_EXPLORE_WEIGHT_PADS;

// Key bridges & canyon coordinates
const BRIDGE_NORTH = {
  cx: 0,
  cz: -22.5,
  fx: 0,
  fz: 1,
  halfLen: 4.8,
  halfWid: 3.9,
  archH: 1.15,
} as const;

const BRIDGE_EAST = {
  cx: 31.5,
  cz: 0,
  fx: 1,
  fz: 0,
  halfLen: 4.8,
  halfWid: 3.9,
  archH: 1.15,
} as const;

const FOUR_BRIDGE = (() => {
  const dx = 0.88;
  const dz = -0.47;
  const len = Math.hypot(dx, dz);
  return {
    cx: 61.5,
    cz: 30.5,
    fx: dx / len,
    fz: dz / len,
    halfLen: 5.7,
    halfWid: 2.7,
    archH: 0.85,
  };
})();

const RAINBOW_BRIDGE = (() => {
  const sx = -39.0;
  const sz = -56.0;
  const ex = -53.0;
  const ez = -67.0;
  const dx = ex - sx;
  const dz = ez - sz;
  const fullLen = Math.hypot(dx, dz);
  return {
    cx: (sx + ex) * 0.5,
    cz: (sz + ez) * 0.5,
    fx: dx / fullLen,
    fz: dz / fullLen,
    halfLen: fullLen * 0.5,
    halfWid: 3.1,
    archH: 3.2,
  };
})();

const NW_CANYON = (() => {
  const ax = -52.0;
  const az = -53.0;
  const bx = -40.0;
  const bz = -69.0;
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  return { ax, az, bx, bz, dx, dz, lenSq, halfW: 4.8, depth: 1.65 };
})();

const WATERFALL_POOL = { x: -56.0, z: -26.0, radius: 4.9 } as const;
const WATERFALL_CLIFF = { x: -63.0, z: -27.5 } as const;

const BOUNCE_PAD_SPOTS: ReadonlyArray<{ x: number; z: number; radius: number }> = [
  { x: -68.0, z: -13.0, radius: 2.25 },
  { x: -68.0, z: -20.0, radius: 2.25 },
  { x: -73.0, z: -8.0, radius: 2.25 },
];

// Precomputed Sparkle Brook curve samples (84 segments)
const BROOK_SAMPLES: BrookSamplePoint[] = (() => {
  const ctrl = [
    new THREE.Vector3(-56.0, 0, -26.0),
    new THREE.Vector3(-46.0, 0, -25.5),
    new THREE.Vector3(-31.0, 0, -24.5),
    new THREE.Vector3(-18.0, 0, -23.5),
    new THREE.Vector3(0.0, 0, -22.5),
    new THREE.Vector3(18.0, 0, -17.0),
    new THREE.Vector3(28.0, 0, -8.0),
    new THREE.Vector3(31.5, 0, 0.0),
    new THREE.Vector3(33.2, 0, 21.5),
    new THREE.Vector3(47.0, 0, 23.0),
    new THREE.Vector3(61.5, 0, 30.5),
    new THREE.Vector3(62.5, 0, 50.0),
    new THREE.Vector3(74.0, 0, 72.0),
    new THREE.Vector3(84.0, 0, 86.0),
  ];
  const curve = new THREE.CatmullRomCurve3(ctrl, false, 'catmullrom', 0.45);
  const count = 84;
  const pts: BrookSamplePoint[] = [];
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const p = curve.getPointAt(t);
    const tang = curve.getTangentAt(t);
    const tLen = Math.hypot(tang.x, tang.z) || 1;
    const tx = tang.x / tLen;
    const tz = tang.z / tLen;
    const nx = -tz;
    const nz = tx;
    const halfW = t > 0.85 ? 2.45 + (t - 0.85) * 9.0 : 2.45;
    pts.push({ x: p.x, z: p.z, tx, tz, nx, nz, halfW, t });
  }
  return pts;
})();

function buildFlatZone(x: number, z: number, innerR: number, outerR: number): FlatZone {
  const span = Math.max(0.1, outerR - innerR);
  return {
    x,
    z,
    innerR,
    outerR,
    innerSq: innerR * innerR,
    outerSq: outerR * outerR,
    invSpan: 1 / span,
  };
}

const FLAT_ZONES: FlatZone[] = (() => {
  const zones: FlatZone[] = [
    buildFlatZone(0, 56, 7.0, 12.0), // Arrival Meadow
    buildFlatZone(0, 30, 8.0, 12.5), // Morph Pad
    buildFlatZone(-58, 60, 8.5, 13.5), // Three's Big Top
    buildFlatZone(68, 44, 7.5, 12.5), // Four's Square Fort
    buildFlatZone(-75, -18, 8.5, 13.5), // Five's Starlight Stage
    buildFlatZone(62, -38, 7.5, 12.5), // Six's Dice Pavilion
    buildFlatZone(-56, -74, 8.0, 13.0), // Rainbow Arch
    buildFlatZone(-62, -70, 6.5, 11.5), // Seven's Rainbow Tower
    buildFlatZone(58, -74, 8.5, 13.5), // Ten's Rocket Launchpad
    buildFlatZone(0, -68, 8.5, 13.5), // Conservatory Arch
    buildFlatZone(-42, 82, 7.0, 11.5), // Golden Sun Beach Pier
    buildFlatZone(WATERFALL_POOL.x, WATERFALL_POOL.z, 6.5, 10.5),
    buildFlatZone(WATERFALL_CLIFF.x, WATERFALL_CLIFF.z, 5.5, 9.5),
    buildFlatZone(FOUR_BRIDGE.cx, FOUR_BRIDGE.cz, 7.0, 11.0),
    buildFlatZone(RAINBOW_BRIDGE.cx, RAINBOW_BRIDGE.cz, 10.0, 14.5),
  ];
  for (const npc of EXPLORE_NPCS) {
    zones.push(buildFlatZone(npc.worldX, npc.worldZ, 6.5, 11.5));
  }
  for (const chest of EXPLORE_CHEST_SPOTS) {
    zones.push(buildFlatZone(chest.worldX, chest.worldZ, 5.5, 10.0));
  }
  for (const pad of RESOLVED_WEIGHT_PADS) {
    zones.push(buildFlatZone(pad.worldX, pad.worldZ, 5.5, 9.5));
  }
  for (const bp of BOUNCE_PAD_SPOTS) {
    zones.push(buildFlatZone(bp.x, bp.z, 4.5, 8.5));
  }
  return zones;
})();

const SUPPORTS_EXPLORE_ANIMS = (() => {
  try {
    const fnStr = NumberblockRig.prototype.update.toString();
    return fnStr.includes('wave') && fnStr.includes('walk') && fnStr.includes('happy');
  } catch {
    return false;
  }
})();

export function resolveExploreAnimState(
  desired: 'wave' | 'happy' | 'walk' | 'hop'
): NumberblockAnimState {
  if (SUPPORTS_EXPLORE_ANIMS) {
    return desired as unknown as NumberblockAnimState;
  }
  switch (desired) {
    case 'wave':
      return 'celebrate';
    case 'walk':
      return 'racing';
    case 'hop':
      return 'airborne';
    case 'happy':
    default:
      return 'idle';
  }
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createStarShape(outerR: number, innerR: number, points = 5): THREE.Shape {
  const shape = new THREE.Shape();
  const step = Math.PI / points;
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = i * step + Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

function clampBlockId(num: number): NumberblockId {
  const rounded = Math.round(Number.isFinite(num) ? num : 1);
  return Math.max(1, Math.min(20, rounded)) as NumberblockId;
}

function smoothstep01(t: number): number {
  const c = t <= 0 ? 0 : t >= 1 ? 1 : t;
  return c * c * (3 - 2 * c);
}

function distToBrookCenterline(x: number, z: number): { dist: number; halfW: number; t: number } {
  if (x < -64 || x > 92 || z < -34 || z > 94) {
    return { dist: 999, halfW: 2.45, t: 0 };
  }
  let bestDistSq = Infinity;
  let bestHalfW = 2.45;
  let bestT = 0;

  for (let i = 0; i < BROOK_SAMPLES.length - 1; i++) {
    const a = BROOK_SAMPLES[i];
    const b = BROOK_SAMPLES[i + 1];
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const lenSq = abx * abx + abz * abz;
    const proj = lenSq > 0.0001 ? THREE.MathUtils.clamp(((x - a.x) * abx + (z - a.z) * abz) / lenSq, 0, 1) : 0;
    const px = a.x + abx * proj;
    const pz = a.z + abz * proj;
    const dx = x - px;
    const dz = z - pz;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestHalfW = a.halfW + (b.halfW - a.halfW) * proj;
      bestT = a.t + (b.t - a.t) * proj;
    }
  }

  const poolDx = x - WATERFALL_POOL.x;
  const poolDz = z - WATERFALL_POOL.z;
  const poolDist = Math.hypot(poolDx, poolDz);
  if (poolDist < WATERFALL_POOL.radius + 2.5) {
    const equivDist = Math.max(0, poolDist - (WATERFALL_POOL.radius - 2.45));
    if (equivDist * equivDist < bestDistSq) {
      return { dist: equivDist, halfW: 2.45, t: 0 };
    }
  }

  return { dist: Math.sqrt(bestDistSq), halfW: bestHalfW, t: bestT };
}

function distToNwCanyon(x: number, z: number): { dist: number; alongT: number } {
  const { ax, az, dx, dz, lenSq } = NW_CANYON;
  if (x < -62 || x > -30 || z < -78 || z > -44) {
    return { dist: 999, alongT: 0 };
  }
  const t = THREE.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / lenSq, 0, 1);
  const px = ax + dx * t;
  const pz = az + dz * t;
  return { dist: Math.hypot(x - px, z - pz), alongT: t };
}

export class ExploreWorld {
  public readonly root = new THREE.Group();
  public readonly colliders: ExploreCollider[] = [];
  public readonly blobs: ExploreBlobPickup[] = [];
  public readonly buddies: ExploreBuddyActor[] = [];
  public readonly weightPads: ExploreWeightPadActor[] = [];

  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly ownedTextures: THREE.Texture[] = [];
  private readonly ownedRigs: NumberblockRig[] = [];

  private readonly npcs: ExploreNpcActor[] = [];
  private readonly chests: ExploreChestActor[] = [];
  private readonly balloons: ExploreBalloon[] = [];
  private readonly butterflies: ExploreButterfly[] = [];
  private readonly cloudShadows: ExploreCloudShadow[] = [];
  private readonly footprints: ExploreFootprint[] = [];
  private readonly bouncePads: ExploreBouncePadActor[] = [];
  private readonly realms: ExploreRealmBuild[] = [];
  public readonly shrines: ExploreShrineActor[] = [];
  private readonly unlockedRealms = new Set<ExploreRealmId>();

  private footprintCursor = 0;
  private footprintLeftRight = 1;

  private waterShaderMat: THREE.ShaderMaterial | null = null;
  private coastalFoamMat: THREE.ShaderMaterial | null = null;
  private brookWaterMat: THREE.ShaderMaterial | null = null;
  private waterfallShaderMat: THREE.ShaderMaterial | null = null;
  private waterfallPoolMat: THREE.ShaderMaterial | null = null;
  private fountainWaterMat: THREE.ShaderMaterial | null = null;

  private fountainCrystal: THREE.Object3D | null = null;
  private fountainJetMeshes: THREE.Mesh[] = [];
  private morphRings: THREE.Mesh[] = [];
  private morphHologram: THREE.Object3D | null = null;
  private morphCenterOrb: THREE.Mesh | null = null;
  private diceStageDie: THREE.Object3D | null = null;
  private flowerWindUniform = { value: 0 };

  private treesGroup: THREE.Group | null = null;
  private hasSculptedTrees = false;
  private readonly treePlacements: Array<{
    x: number;
    z: number;
    scale: number;
    rotY: number;
    isOak: boolean;
    colorIdx: number;
  }> = [];

  private grassMaterial: THREE.MeshStandardMaterial | null = null;
  private cobbleMaterial: THREE.MeshStandardMaterial | null = null;
  private hasPbrApplied = false;

  // Quest-transformable world objects & state
  private readonly transformedDistricts = new Set<string>();
  private bouncePadsActive = false;

  // 'npc-four' Cube-by-cube Stone Bridge
  private fourBridgeGroup: THREE.Group | null = null;
  private readonly fourBridgeCubes: Array<{
    mesh: THREE.Mesh;
    targetY: number;
    delayFrac: number;
  }> = [];
  private fourBridgeActive = false;
  private fourBridgeProgress = 0;

  // 'npc-ten' Rocket Launch
  private tenRocketBodyGroup: THREE.Group | null = null;
  private tenRocketFlame: THREE.Mesh | null = null;
  private readonly tenStarburstRings: THREE.Mesh[] = [];
  private tenRocketColliderIdx = -1;
  private tenLaunchActive = false;
  private tenLaunchProgress = 0;

  // 'npc-seven' Driveable Rainbow Sky Bridge
  private sevenBridgeGroup: THREE.Group | null = null;
  private readonly sevenBridgeBands: THREE.Mesh[] = [];
  private sevenBridgeActive = false;
  private sevenBridgeProgress = 0;

  // 'npc-five' Starlight Stage Spotlights
  private readonly fiveSpotBeams: THREE.Mesh[] = [];
  private fiveLightsActive = false;

  // 'npc-three' Big Top Pennant Garlands & Spinning Aerial Rings
  private threeGarlandsGroup: THREE.Group | null = null;
  private readonly threeAerialRings: THREE.Mesh[] = [];
  private threeActive = false;
  private threeProgress = 0;

  // 'npc-twelve' Array Pillars & Conservatory Blooms
  private readonly twelvePillars: Array<{
    shaft: THREE.Mesh;
    topper: THREE.Mesh;
    baseY: number;
    targetLift: number;
  }> = [];
  private readonly twelveBlossoms: THREE.Mesh[] = [];
  private twelvePillarMat: THREE.MeshStandardMaterial | null = null;
  private twelveActive = false;
  private twelveProgress = 0;

  // Floating 3D Dialogue Math Blocks Pool
  private dialogueGroup: THREE.Group | null = null;
  private dialogueBasePos = new THREE.Vector3();
  private readonly dialogueCubePool: THREE.Mesh[] = [];
  private readonly dialogueColorMats = new Map<string, THREE.MeshStandardMaterial>();
  private dialogueEmptySlotMat: THREE.MeshStandardMaterial | null = null;
  private dialogueGoldMat: THREE.MeshStandardMaterial | null = null;
  private dialogueDiceMesh: THREE.Mesh | null = null;
  private readonly dialogueDiceMatSets: THREE.MeshStandardMaterial[][] = [];
  private dialogueQuestionMesh: THREE.Mesh | null = null;
  private dialogueHighlightRing: THREE.Mesh | null = null;

  // Shared buddy badge material cache
  private readonly buddyBadgeMaterials = new Map<number, THREE.SpriteMaterial>();

  private readonly rampSampleCache: ExploreRampSample = {
    ramp: { id: '', x: 0, z: 0, yawRad: 0, width: 1, length: 1, height: 1 },
    surfaceY: 0,
    progress: 0,
    forwardX: 0,
    forwardZ: 1,
    slopeAngle: 0,
  };

  private readonly scratchDummy = new THREE.Object3D();
  private readonly scratchMat4 = new THREE.Matrix4();
  private readonly scratchVecA = new THREE.Vector3();
  private readonly onAssetReadyUnsub: () => void;
  private disposed = false;
  private configuredRoamingCount = 12;
  private buddyCollisionMode: ExploreBuddyCollisionMode = 'combine';

  constructor(
    roamingCount = 12,
    buddyCollisionMode: ExploreBuddyCollisionMode = 'combine'
  ) {
    this.configuredRoamingCount = Math.max(0, Math.min(20, Math.round(roamingCount)));
    this.buddyCollisionMode = buddyCollisionMode;
    this.root.name = 'explore-numberland-island';

    this.buildOceanWaterSkirt();
    this.buildIslandTerrain();
    this.buildSparkleBrookAndWaterfall();
    this.buildCobblestoneRoads();
    this.buildCentralFountain();
    this.buildMagicMorphPad();
    this.buildWeightPads();
    this.buildStuntRamps();
    this.buildBiomeLandmarks();
    this.buildTreesAndFlowers();
    this.buildAmbientAtmosphere();
    this.buildSkyBalloons();
    this.buildNpcs();
    this.buildMysteryChests();
    this.buildCollectibleBlobs();
    this.buildExpandedRealms();
    this.buildWanderingBuddies();
    this.buildDialogueBlockPool();

    this.onAssetReadyUnsub = AssetLibrary.onReady(() => {
      if (!this.disposed) {
        this.refreshLoadedAssets();
      }
    });
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    if (!AssetLibrary.isSharedAsset(geo)) {
      this.ownedGeometries.push(geo);
    }
    return geo;
  }

  private trackMat<T extends THREE.Material>(mat: T): T {
    if (!AssetLibrary.isSharedAsset(mat)) {
      this.ownedMaterials.push(mat);
    }
    return mat;
  }

  private trackTex<T extends THREE.Texture>(tex: T): T {
    if (!AssetLibrary.isSharedAsset(tex)) {
      this.ownedTextures.push(tex);
    }
    return tex;
  }

  private trackRig(rig: NumberblockRig): NumberblockRig {
    this.ownedRigs.push(rig);
    return rig;
  }

  // =========================================================================
  // Terrain Height, Bridges, Bounce Pads & Collision Queries (ZERO allocations)
  // =========================================================================

  private computeFlatMask(x: number, z: number, r: number): number {
    if (r <= 60.5) return 0;
    let mask = smoothstep01((r - 60.5) / 9.5) * (1 - smoothstep01((r - 83.5) / 5.5));
    if (mask <= 0.001) return 0;

    // Cardinal North & South outer spurs
    if (Math.abs(x) < 10.5 && (z < -56 || z > 54)) {
      const sideFactor = smoothstep01((Math.abs(x) - 5.5) / 5.0);
      mask *= sideFactor;
    }

    for (let i = 0; i < FLAT_ZONES.length; i++) {
      const fz = FLAT_ZONES[i];
      const dx = x - fz.x;
      const dz = z - fz.z;
      const dSq = dx * dx + dz * dz;
      if (dSq >= fz.outerSq) continue;
      if (dSq <= fz.innerSq) return 0;
      const d = Math.sqrt(dSq);
      mask *= smoothstep01((d - fz.innerR) * fz.invSpan);
      if (mask <= 0.001) return 0;
    }
    return mask;
  }

  public sampleBaseGroundHeight(x: number, z: number): number {
    const fdx = x - EXPLORE_FOUNTAIN_POS.x;
    const fdz = z - EXPLORE_FOUNTAIN_POS.z;
    const fDist = Math.hypot(fdx, fdz);

    let y = 0;
    if (fDist < 15.0) {
      const u = 1.0 - fDist / 15.0;
      const smooth = u * u * (3 - 2 * u);
      y += 0.55 * smooth;
    }

    const r = Math.hypot(x, z);

    // Scenic rolling outer hills & bluffs (r > 60.5m, blended smoothly to 0 near roads/NPCs/chests/pads)
    if (r > 60.5 && r < 89.0) {
      const flatMask = this.computeFlatMask(x, z, r);
      if (flatMask > 0.001) {
        const rocketRidgeNE =
          4.35 * Math.exp(-((x - 64) * (x - 64) + (z + 52) * (z + 52)) / 380) +
          3.5 * Math.exp(-((x - 28) * (x - 28) + (z + 80) * (z + 80)) / 260);
        const rainbowOverlookNW =
          3.85 * Math.exp(-((x + 74) * (x + 74) + (z + 38) * (z + 38)) / 310) +
          3.35 * Math.exp(-((x + 32) * (x + 32) + (z + 80) * (z + 80)) / 270);
        const diceHillsE =
          3.1 * Math.exp(-((x - 80) * (x - 80) + (z + 8) * (z + 8)) / 280) +
          2.4 * Math.exp(-((x - 78) * (x - 78) + (z - 12) * (z - 12)) / 230);
        const waterfallBluffW =
          2.9 * Math.exp(-((x + 69) * (x + 69) + (z + 31) * (z + 31)) / 135);
        const southernBluffs =
          2.35 * Math.exp(-((x + 72) * (x + 72) + (z - 34) * (z - 34)) / 250) +
          2.45 * Math.exp(-((x - 72) * (x - 72) + (z - 62) * (z - 62)) / 260) +
          2.2 * Math.exp(-((x - 32) * (x - 32) + (z - 76) * (z - 76)) / 240);
        const ridgeWave =
          0.65 * (Math.sin(x * 0.095) * Math.cos(z * 0.085) + 0.45 * Math.sin((x - z) * 0.12));

        const hillSum = Math.max(
          0,
          rocketRidgeNE + rainbowOverlookNW + diceHillsE + waterfallBluffW + southernBluffs + ridgeWave
        );
        y += Math.min(4.5, hillSum) * flatMask;
      }
    }

    // NW Canyon gorge between (-52,-53) and (-40,-69)
    const canyon = distToNwCanyon(x, z);
    if (canyon.dist < NW_CANYON.halfW) {
      const edgeFade = 1 - smoothstep01((canyon.dist - 1.2) / (NW_CANYON.halfW - 1.2));
      const endFade = Math.sin(canyon.alongT * Math.PI);
      y -= NW_CANYON.depth * edgeFade * (0.25 + 0.75 * endFade);
    }

    // Sparkle Brook recessed stream channel (kept flush under cobble ring-road culverts!)
    const onRingRoadCulvert = r >= 47.6 && r <= 60.4;
    if (!onRingRoadCulvert) {
      const brook = distToBrookCenterline(x, z);
      const bankW = brook.halfW + 1.85;
      if (brook.dist < bankW) {
        const edgeMix = 1 - smoothstep01((brook.dist - (brook.halfW - 0.8)) / 2.65);
        const ringBlend =
          r >= 45.2 && r <= 47.6
            ? 1 - smoothstep01((r - 45.2) / 2.4)
            : r >= 60.4 && r <= 62.8
              ? smoothstep01((r - 60.4) / 2.4)
              : 1.0;
        y -= 0.56 * edgeMix * ringBlend;
      }
    }

    // Island shoreline drop into ocean (water level -1.35m meets shore around r ~ 95.5m)
    if (r > 88.2) {
      const t = THREE.MathUtils.clamp((r - 88.2) / 14.0, 0, 1);
      const s = t * t * (3 - 2 * t);
      y -= 2.45 * s;
    }

    // Satellite Realm Islands (centered at R = 160m, radius 35m)
    if (r > 120.0) {
      for (let i = 0; i < EXPLORE_REALMS.length; i++) {
        const satY = this.sampleSatelliteIslandGround(x, z, EXPLORE_REALMS[i]);
        if (satY > y) y = satY;
      }
    }
    return y;
  }

  public getRampInfoAt(x: number, z: number): ExploreRampSample | null {
    for (let i = 0; i < EXPLORE_RAMPS.length; i++) {
      const ramp = EXPLORE_RAMPS[i];
      const dx = x - ramp.x;
      const dz = z - ramp.z;
      const cosY = Math.cos(ramp.yawRad);
      const sinY = Math.sin(ramp.yawRad);
      const lx = dx * cosY - dz * sinY;
      const lz = dx * sinY + dz * cosY;

      const halfW = ramp.width * 0.5;
      const halfL = ramp.length * 0.5;
      if (Math.abs(lx) <= halfW && Math.abs(lz) <= halfL) {
        const progress = THREE.MathUtils.clamp((lz + halfL) / Math.max(0.01, ramp.length), 0, 1);
        const baseGround = this.sampleBaseGroundHeight(ramp.x, ramp.z);
        this.rampSampleCache.ramp = ramp;
        this.rampSampleCache.surfaceY = baseGround + progress * ramp.height;
        this.rampSampleCache.progress = progress;
        this.rampSampleCache.forwardX = sinY;
        this.rampSampleCache.forwardZ = cosY;
        this.rampSampleCache.slopeAngle = Math.atan2(ramp.height, Math.max(0.1, ramp.length));
        return this.rampSampleCache;
      }
    }
    return null;
  }

  private sampleBridgeArch(
    x: number,
    z: number,
    cx: number,
    cz: number,
    fx: number,
    fz: number,
    halfLen: number,
    halfWid: number,
    archH: number
  ): number {
    const dx = x - cx;
    const dz = z - cz;
    const along = dx * fx + dz * fz;
    if (Math.abs(along) > halfLen) return -999;
    const across = -dx * fz + dz * fx;
    if (Math.abs(across) > halfWid) return -999;
    const u = (along + halfLen) / (halfLen * 2);
    return Math.sin(u * Math.PI) * archH + 0.05;
  }

  public sampleTerrainHeight(x: number, z: number): number {
    let h = this.sampleBaseGroundHeight(x, z);

    // 1. Permanent Arched Wooden Footbridges over Sparkle Brook
    const nDeck = this.sampleBridgeArch(
      x,
      z,
      BRIDGE_NORTH.cx,
      BRIDGE_NORTH.cz,
      BRIDGE_NORTH.fx,
      BRIDGE_NORTH.fz,
      BRIDGE_NORTH.halfLen,
      BRIDGE_NORTH.halfWid,
      BRIDGE_NORTH.archH
    );
    if (nDeck > h) h = nDeck;

    const eDeck = this.sampleBridgeArch(
      x,
      z,
      BRIDGE_EAST.cx,
      BRIDGE_EAST.cz,
      BRIDGE_EAST.fx,
      BRIDGE_EAST.fz,
      BRIDGE_EAST.halfLen,
      BRIDGE_EAST.halfWid,
      BRIDGE_EAST.archH
    );
    if (eDeck > h) h = eDeck;

    // 2. Quest-unlocked Four's Square Stone Bridge
    if (this.fourBridgeActive) {
      const fDeck = this.sampleBridgeArch(
        x,
        z,
        FOUR_BRIDGE.cx,
        FOUR_BRIDGE.cz,
        FOUR_BRIDGE.fx,
        FOUR_BRIDGE.fz,
        FOUR_BRIDGE.halfLen,
        FOUR_BRIDGE.halfWid,
        FOUR_BRIDGE.archH
      );
      if (fDeck > h) h = fDeck;
    }

    // 3. Quest-unlocked Seven's Driveable Rainbow Sky Bridge
    if (this.sevenBridgeActive) {
      const rDeck = this.sampleBridgeArch(
        x,
        z,
        RAINBOW_BRIDGE.cx,
        RAINBOW_BRIDGE.cz,
        RAINBOW_BRIDGE.fx,
        RAINBOW_BRIDGE.fz,
        RAINBOW_BRIDGE.halfLen,
        RAINBOW_BRIDGE.halfWid,
        RAINBOW_BRIDGE.archH
      );
      if (rDeck > h) h = rDeck;
    }

    // 3b. Unlocked Satellite Realm Causeway Bridges
    for (let i = 0; i < EXPLORE_REALMS.length; i++) {
      const realm = EXPLORE_REALMS[i];
      if (!this.unlockedRealms.has(realm.id)) continue;
      const deckY = this.sampleRealmBridgeHeight(x, z, realm);
      if (deckY > h) h = deckY;
    }

    // 4. Stunt Ramps
    const rampSample = this.getRampInfoAt(x, z);
    if (rampSample && rampSample.surfaceY > h) {
      h = rampSample.surfaceY;
    }

    return h;
  }

  public checkBouncePadAt(x: number, z: number): ExploreBouncePadSample | null {
    if (!this.bouncePadsActive) return null;
    for (let i = 0; i < this.bouncePads.length; i++) {
      const pad = this.bouncePads[i];
      const dx = x - pad.x;
      const dz = z - pad.z;
      if (dx * dx + dz * dz <= pad.radius * pad.radius) {
        pad.reboundTimer = 0.45;
        return { active: true, boostVy: 19.5, noteIndex: i + 1, color: '#29B6F6' };
      }
    }
    return null;
  }

  public resolveHorizontalCollision(
    pos: THREE.Vector3,
    entityRadius: number,
    outNormal?: THREE.Vector2
  ): boolean {
    let hit = false;
    if (outNormal) outNormal.set(0, 0);

    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      if (c.radius <= 0) continue;
      const dx = pos.x - c.x;
      const dz = pos.z - c.z;
      const minDist = c.radius + entityRadius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq);
        const nx = dist > 0.0001 ? dx / dist : 1;
        const nz = dist > 0.0001 ? dz / dist : 0;
        pos.x = c.x + nx * minDist;
        pos.z = c.z + nz * minDist;
        hit = true;
        if (outNormal) {
          outNormal.x += nx;
          outNormal.y += nz;
        }
      }
    }
    if (hit && outNormal && outNormal.lengthSq() > 0.0001) {
      outNormal.normalize();
    }
    return hit;
  }

  public collectBlob(index: number): ExploreBlobPickup | null {
    const blob = this.blobs[index];
    if (!blob || blob.collected) return null;
    blob.collected = true;
    blob.mesh.visible = false;
    return blob;
  }

  public markBlobCollectedById(id: string): void {
    for (let i = 0; i < this.blobs.length; i++) {
      const blob = this.blobs[i];
      if (blob.id === id) {
        blob.collected = true;
        blob.mesh.visible = false;
        break;
      }
    }
  }

  public emitFootprint(x: number, y: number, z: number, yawRad: number): void {
    if (this.disposed || this.footprints.length === 0) return;
    const fp = this.footprints[this.footprintCursor];
    this.footprintCursor = (this.footprintCursor + 1) % this.footprints.length;
    this.footprintLeftRight *= -1;

    const sideOffset = this.footprintLeftRight * 0.14;
    const rx = Math.cos(yawRad) * sideOffset;
    const rz = -Math.sin(yawRad) * sideOffset;

    fp.age = 0;
    fp.active = true;
    fp.mat.opacity = 0.42;
    fp.mesh.visible = true;
    fp.mesh.position.set(x + rx, y + 0.048, z + rz);
    fp.mesh.rotation.order = 'YXZ';
    fp.mesh.rotation.set(-Math.PI / 2, yawRad + Math.PI, 0);
  }

  public consumeBuddy(
    index: number
  ): { numberId: NumberblockId; x: number; z: number } | null {
    const buddy = this.buddies[index];
    if (!buddy || buddy.consumed || buddy.pickupCooldown > 0 || buddy.spawnCooldown > 0) return null;

    buddy.consumed = true;
    buddy.active = false;
    buddy.rig.group.visible = false;
    buddy.shadowMesh.visible = false;
    buddy.badgeSprite.visible = false;
    if (!buddy.isSplitSpawned) {
      buddy.respawnTimer = 42.0;
    }

    return {
      numberId: buddy.numberId,
      x: buddy.x,
      z: buddy.z,
    };
  }

  public setRoamingBuddyCount(count: number): void {
    const clamped = Math.max(0, Math.min(20, Math.round(count)));
    this.configuredRoamingCount = clamped;
    for (let i = 0; i < this.buddies.length; i++) {
      const b = this.buddies[i];
      if (!b || b.isSplitSpawned) continue;
      const shouldShow = b.index < clamped && !b.consumed;
      b.active = shouldShow;
      b.rig.group.visible = shouldShow;
      b.shadowMesh.visible = shouldShow;
      b.badgeSprite.visible = shouldShow;
    }
  }

  public getConfiguredRoamingCount(): number {
    return this.configuredRoamingCount;
  }

  public getActiveBuddyCount(): number {
    let total = 0;
    for (let i = 0; i < this.buddies.length; i++) {
      const b = this.buddies[i];
      if (b && b.active && !b.consumed) total++;
    }
    return total;
  }

  public setBuddyCollisionMode(mode: ExploreBuddyCollisionMode): void {
    this.buddyCollisionMode = mode;
  }

  public getBuddyCollisionMode(): ExploreBuddyCollisionMode {
    return this.buddyCollisionMode;
  }

  public bounceBuddy(index: number, awayX: number, awayZ: number): boolean {
    const b = this.buddies[index];
    if (!b || b.consumed || !b.active || b.pickupCooldown > 0 || b.spawnCooldown > 0) return false;
    const len = Math.hypot(awayX, awayZ);
    const dirX = len > 0.001 ? awayX / len : Math.sin(b.currentYaw);
    const dirZ = len > 0.001 ? awayZ / len : Math.cos(b.currentYaw);
    b.pickupCooldown = 1.15;
    b.isAirborne = true;
    b.velX = dirX * 9.5;
    b.velZ = dirZ * 9.5;
    b.velY = 8.8;
    const groundY = this.sampleTerrainHeight(b.x, b.z);
    b.y = Math.max(b.y, groundY + 0.12);
    return true;
  }

  public spawnSplitBuddy(
    numberId: NumberblockId,
    startPos: THREE.Vector3,
    launchDir: THREE.Vector3
  ): void {
    if (this.disposed) return;
    const safeId = clampBlockId(numberId);

    const lx = launchDir.x;
    const lz = launchDir.z;
    const len = Math.hypot(lx, lz);
    const dirX = len > 0.001 ? lx / len : 1;
    const dirZ = len > 0.001 ? lz / len : 0;

    // Prefer reusing an already-consumed split buddy slot of matching numberId
    let slot: ExploreBuddyActor | null = null;
    for (let i = 0; i < this.buddies.length; i++) {
      const b = this.buddies[i];
      if (b.isSplitSpawned && b.consumed && b.numberId === safeId) {
        slot = b;
        break;
      }
    }

    if (!slot && this.buddies.length >= 34) {
      // Recycle oldest consumed split buddy (disposing its previous rig cleanly)
      for (let i = 0; i < this.buddies.length; i++) {
        const b = this.buddies[i];
        if (b.isSplitSpawned && b.consumed) {
          b.rig.group.removeFromParent();
          b.rig.dispose();
          const rIdx = this.ownedRigs.indexOf(b.rig);
          if (rIdx >= 0) this.ownedRigs.splice(rIdx, 1);
          b.numberId = safeId;
          b.rig = this.trackRig(new NumberblockRig(safeId, 0.36, undefined, 'grid'));
          this.root.add(b.rig.group);
          b.badgeSprite.material = this.getOrCreatePlusBadgeMaterial(safeId);
          slot = b;
          break;
        }
      }
    }

    if (!slot) {
      const idx = this.buddies.length;
      const rig = this.trackRig(new NumberblockRig(safeId, 0.36, undefined, 'grid'));
      this.root.add(rig.group);

      const shadowTex = this.trackTex(createContactShadowTexture());
      const shadowMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          opacity: 0.65,
          depthWrite: false,
        })
      );
      const shadowGeo = this.trackGeo(new THREE.PlaneGeometry(1.15, 1.15));
      const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
      shadowMesh.rotation.x = -Math.PI / 2;
      shadowMesh.userData.skipAO = true;
      this.root.add(shadowMesh);

      const badgeSprite = new THREE.Sprite(this.getOrCreatePlusBadgeMaterial(safeId));
      badgeSprite.scale.set(0.74, 0.44, 1);
      badgeSprite.userData.skipAO = true;
      this.root.add(badgeSprite);

      slot = {
        id: `explore-split-buddy-${idx}`,
        index: idx,
        numberId: safeId,
        x: startPos.x,
        y: startPos.y,
        z: startPos.z,
        consumed: false,
        active: true,
        pickupCooldown: 1.2,
        spawnCooldown: 1.2,
        rig,
        shadowMesh,
        badgeSprite,
        patrolMode: 'circle',
        centerX: startPos.x + dirX * 4.5,
        centerZ: startPos.z + dirZ * 4.5,
        angle: 0,
        radius: 1.6,
        angularSpeed: 0.35,
        phase: idx * 0.9,
        currentYaw: Math.atan2(dirX, dirZ),
        greetCooldown: 0,
        isWaving: false,
        isSplitSpawned: true,
        respawnTimer: 0,
        velX: dirX * 6.8,
        velY: 8.8,
        velZ: dirZ * 6.8,
        isAirborne: true,
      };
      this.buddies.push(slot);
    }

    const groundY = this.sampleTerrainHeight(startPos.x, startPos.z);
    slot.consumed = false;
    slot.active = true;
    slot.pickupCooldown = 1.2;
    slot.spawnCooldown = 1.2;
    slot.x = startPos.x;
    slot.y = Math.max(groundY, startPos.y + 0.35);
    slot.z = startPos.z;
    slot.velX = dirX * 6.8;
    slot.velY = 8.8;
    slot.velZ = dirZ * 6.8;
    slot.isAirborne = true;
    slot.centerX = startPos.x + dirX * 4.5;
    slot.centerZ = startPos.z + dirZ * 4.5;
    slot.currentYaw = Math.atan2(dirX, dirZ);
    slot.rig.group.position.set(slot.x, slot.y, slot.z);
    slot.rig.group.rotation.y = slot.currentYaw;
    slot.rig.group.visible = true;
    slot.shadowMesh.position.set(slot.x, groundY + 0.05, slot.z);
    slot.shadowMesh.visible = true;
    slot.badgeSprite.position.set(slot.x, slot.y + slot.rig.totalHeight + 0.85, slot.z);
    slot.badgeSprite.visible = true;
  }

  public setPadActivated(padId: string, active: boolean): void {
    for (let i = 0; i < this.weightPads.length; i++) {
      const pad = this.weightPads[i];
      if (pad.spec.id === padId) {
        this.applyPadVisualState(pad, active);
        break;
      }
    }
  }

  private applyPadVisualState(pad: ExploreWeightPadActor, active: boolean): void {
    if (pad.activated === active) return;
    pad.activated = active;
    if (active) {
      pad.outerRingMat.emissive.set('#FFD54F');
      pad.outerRingMat.emissiveIntensity = 1.95;
      pad.discMat.emissive.set('#10B981');
      pad.discMat.emissiveIntensity = 1.25;
      pad.cornerMat.emissive.set('#10B981');
      pad.cornerMat.emissiveIntensity = 1.9;
    } else {
      pad.outerRingMat.emissive.set(pad.spec.accentHex);
      pad.outerRingMat.emissiveIntensity = 1.25;
      pad.discMat.emissive.set(pad.spec.accentHex);
      pad.discMat.emissiveIntensity = 0.55;
      pad.cornerMat.emissive.set(pad.spec.accentHex);
      pad.cornerMat.emissiveIntensity = 1.3;
    }
  }

  public applyDistrictTransform(districtId: string, animate: boolean): void {
    if (this.disposed) return;
    const alreadyDone = this.transformedDistricts.has(districtId);
    this.transformedDistricts.add(districtId);

    switch (districtId) {
      case 'npc-four': {
        this.fourBridgeActive = true;
        if (this.fourBridgeGroup) this.fourBridgeGroup.visible = true;
        if (!animate || alreadyDone) {
          this.fourBridgeProgress = 1;
          this.syncFourBridgeVisuals();
        }
        break;
      }
      case 'npc-ten': {
        this.tenLaunchActive = true;
        if (!animate || alreadyDone) {
          this.tenLaunchProgress = 1;
          this.syncTenRocketVisuals(0);
        }
        if (this.tenRocketColliderIdx >= 0 && this.colliders[this.tenRocketColliderIdx]) {
          this.colliders[this.tenRocketColliderIdx].radius = 0;
        }
        break;
      }
      case 'npc-seven': {
        this.sevenBridgeActive = true;
        if (this.sevenBridgeGroup) this.sevenBridgeGroup.visible = true;
        if (!animate || alreadyDone) {
          this.sevenBridgeProgress = 1;
          this.syncSevenBridgeVisuals();
        }
        break;
      }
      case 'npc-five': {
        this.fiveLightsActive = true;
        this.bouncePadsActive = true;
        for (let i = 0; i < this.fiveSpotBeams.length; i++) {
          this.fiveSpotBeams[i].visible = true;
        }
        for (let i = 0; i < this.bouncePads.length; i++) {
          const bp = this.bouncePads[i];
          bp.starMat.emissive.set('#00E5FF');
          bp.starMat.emissiveIntensity = 1.85;
          bp.pulseRing.visible = true;
          bp.noteSprite.visible = true;
        }
        break;
      }
      case 'npc-three': {
        this.threeActive = true;
        if (this.threeGarlandsGroup) this.threeGarlandsGroup.visible = true;
        for (let i = 0; i < this.threeAerialRings.length; i++) {
          this.threeAerialRings[i].visible = true;
        }
        if (!animate || alreadyDone) {
          this.threeProgress = 1;
          this.syncThreeVisuals(0);
        }
        break;
      }
      case 'npc-twelve': {
        this.twelveActive = true;
        if (!animate || alreadyDone) {
          this.twelveProgress = 1;
          this.syncTwelveVisuals(0);
        }
        break;
      }
      default:
        break;
    }
  }

  public setRealmUnlocked(
    realmId: ExploreRealmId,
    unlocked: boolean,
    animate: boolean
  ): void {
    if (this.disposed) return;
    if (unlocked) {
      this.unlockedRealms.add(realmId);
    } else {
      this.unlockedRealms.delete(realmId);
    }
    for (let i = 0; i < this.realms.length; i++) {
      const realm = this.realms[i];
      if (realm.spec.id !== realmId) continue;
      const wasUnlocked = realm.unlocked;
      realm.unlocked = unlocked;
      if (!unlocked) {
        realm.unlockProgress = 0;
        realm.bridgeGroup.visible = false;
        realm.bridgeGroup.position.y = -3.6;
        realm.sealedGateGroup.visible = true;
      } else if (!animate || wasUnlocked) {
        realm.unlockProgress = 1;
        realm.bridgeGroup.visible = true;
        realm.bridgeGroup.position.y = 0;
        realm.sealedGateGroup.visible = false;
      }
      break;
    }
  }

  public setShrineCompleted(shrineId: string, completed: boolean): void {
    for (let i = 0; i < this.shrines.length; i++) {
      const sh = this.shrines[i];
      if (sh.spec.id === shrineId) {
        sh.completed = completed;
        sh.uncompletedMarker.visible = !completed;
        sh.completedMarker.visible = completed;
        break;
      }
    }
  }

  public clampPlayablePosition(
    pos: THREE.Vector3,
    unlockedRealms: ReadonlySet<ExploreRealmId>
  ): { clamped: boolean; blockedLockedRealm: ExploreRealmSpec | null } {
    const x = pos.x;
    const z = pos.z;
    const r = Math.hypot(x, z);

    // 1. Check any unlocked satellite island or bridge corridor first
    for (let i = 0; i < EXPLORE_REALMS.length; i++) {
      const realm = EXPLORE_REALMS[i];
      if (!unlockedRealms.has(realm.id)) continue;
      if (Math.hypot(x - realm.centerX, z - realm.centerZ) <= realm.playableRadius) {
        return { clamped: false, blockedLockedRealm: null };
      }
      const sinA = Math.sin(realm.angleRad);
      const cosA = Math.cos(realm.angleRad);
      const along = x * sinA + z * cosA;
      const across = -x * cosA + z * sinA;
      if (
        along >= realm.bridgeStartR - 1.0 &&
        along <= realm.bridgeEndR + 1.0 &&
        Math.abs(across) <= 4.15
      ) {
        return { clamped: false, blockedLockedRealm: null };
      }
    }

    // 2. Check Hub interior & shoreline portal barrier for locked realms
    let blockedLockedRealm: ExploreRealmSpec | null = null;
    for (let i = 0; i < EXPLORE_REALMS.length; i++) {
      const realm = EXPLORE_REALMS[i];
      if (unlockedRealms.has(realm.id)) continue;
      const sinA = Math.sin(realm.angleRad);
      const cosA = Math.cos(realm.angleRad);
      const along = x * sinA + z * cosA;
      const across = -x * cosA + z * sinA;
      if (along >= 87.2 && along <= 94.5 && Math.abs(across) <= 5.4) {
        blockedLockedRealm = realm;
        if (along > 87.6) {
          const backX = 87.6 * sinA - across * cosA;
          const backZ = 87.6 * cosA + across * sinA;
          pos.x = backX;
          pos.z = backZ;
          return { clamped: true, blockedLockedRealm };
        }
      }
    }

    if (r <= 90.0) {
      return { clamped: false, blockedLockedRealm: null };
    }

    // 3. Project out-of-bounds point onto the nearest valid walkable edge (Hub, unlocked bridge, or unlocked island)
    let bestDistSq = Infinity;
    let bestX = r > 0.001 ? (x / r) * 90.0 : 0;
    let bestZ = r > 0.001 ? (z / r) * 90.0 : 90.0;
    bestDistSq = (x - bestX) * (x - bestX) + (z - bestZ) * (z - bestZ);

    for (let i = 0; i < EXPLORE_REALMS.length; i++) {
      const realm = EXPLORE_REALMS[i];
      if (!unlockedRealms.has(realm.id)) continue;

      const dx = x - realm.centerX;
      const dz = z - realm.centerZ;
      const rd = Math.hypot(dx, dz);
      const rx =
        rd > 0.001
          ? realm.centerX + (dx / rd) * realm.playableRadius
          : realm.teleportX;
      const rz =
        rd > 0.001
          ? realm.centerZ + (dz / rd) * realm.playableRadius
          : realm.teleportZ;
      const rDistSq = (x - rx) * (x - rx) + (z - rz) * (z - rz);
      if (rDistSq < bestDistSq) {
        bestDistSq = rDistSq;
        bestX = rx;
        bestZ = rz;
      }

      const sinA = Math.sin(realm.angleRad);
      const cosA = Math.cos(realm.angleRad);
      const along = x * sinA + z * cosA;
      const across = -x * cosA + z * sinA;
      const clampedAlong = THREE.MathUtils.clamp(
        along,
        realm.bridgeStartR - 1.0,
        realm.bridgeEndR + 1.0
      );
      const clampedAcross = THREE.MathUtils.clamp(across, -4.15, 4.15);
      const bx = clampedAlong * sinA - clampedAcross * cosA;
      const bz = clampedAlong * cosA + clampedAcross * sinA;
      const bDistSq = (x - bx) * (x - bx) + (z - bz) * (z - bz);
      if (bDistSq < bestDistSq) {
        bestDistSq = bDistSq;
        bestX = bx;
        bestZ = bz;
      }
    }

    pos.x = bestX;
    pos.z = bestZ;
    return { clamped: true, blockedLockedRealm };
  }

  // =========================================================================
  // Floating 3D Dialogue Math Blocks (Pooled, Zero-GC!)
  // =========================================================================

  public showDialogueBlocks(centerPos: THREE.Vector3, visual: ExploreVisualModel): void {
    if (this.disposed || !this.dialogueGroup) return;
    this.clearDialogueBlocks();

    this.dialogueBasePos.set(centerPos.x, centerPos.y + 1.95, centerPos.z);
    this.dialogueGroup.position.copy(this.dialogueBasePos);
    this.dialogueGroup.visible = true;

    let cursor = 0;
    const placeCube = (x: number, y: number, z: number, colorHex: string, isEmpty = false): void => {
      if (cursor >= this.dialogueCubePool.length) return;
      const cube = this.dialogueCubePool[cursor++];
      cube.position.set(x, y, z);
      cube.scale.setScalar(1);
      cube.material = isEmpty
        ? (this.dialogueEmptySlotMat as THREE.Material)
        : this.getDialogueColorMat(colorHex);
      cube.visible = true;
    };

    const placeQuestion = (x: number, y: number, z: number): void => {
      if (!this.dialogueQuestionMesh) return;
      this.dialogueQuestionMesh.position.set(x, y, z);
      this.dialogueQuestionMesh.visible = true;
    };

    switch (visual.kind) {
      case 'subitize-dice': {
        const pips = Math.max(1, Math.min(6, Math.round(visual.totalNum ?? 6)));
        if (this.dialogueDiceMesh && this.dialogueDiceMatSets[pips - 1]) {
          this.dialogueDiceMesh.material = this.dialogueDiceMatSets[pips - 1];
          this.dialogueDiceMesh.position.set(0, 0.2, 0);
          this.dialogueDiceMesh.visible = true;
        }
        break;
      }

      case 'ten-frame': {
        const slots = visual.targetNum === 5 ? 5 : 10;
        const cols = 5;
        const rows = slots > 5 ? 2 : 1;
        const filled = Math.max(0, Math.min(slots, Math.round(visual.leftNum ?? visual.totalNum ?? 5)));
        const fillCol = NUMBERBLOCK_SPECS[clampBlockId(Math.max(1, filled))].primaryColor;
        const spacing = 0.34;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const idx = r * cols + c;
            if (idx >= slots) break;
            const px = (c - (cols - 1) * 0.5) * spacing;
            const py = ((rows - 1) * 0.5 - r) * spacing + 0.15;
            placeCube(px, py, 0, fillCol, idx >= filled);
          }
        }
        break;
      }

      case 'array-grid': {
        const rows = Math.max(1, Math.min(5, Math.round(visual.rows ?? 2)));
        const cols = Math.max(1, Math.min(6, Math.round(visual.cols ?? 3)));
        const prodId = clampBlockId(visual.totalNum ?? rows * cols);
        const colHex = NUMBERBLOCK_SPECS[prodId].primaryColor;
        const spacing = 0.33;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const px = (c - (cols - 1) * 0.5) * spacing;
            const py = (r - (rows - 1) * 0.5) * spacing + 0.2;
            placeCube(px, py, 0, colHex, false);
          }
        }
        break;
      }

      case 'fair-share': {
        const parts = visual.parts && visual.parts.length > 0 ? visual.parts : [2, 2];
        const groupCount = Math.min(5, parts.length);
        const groupSpacing = 0.56;
        for (let g = 0; g < groupCount; g++) {
          const val = Math.max(1, Math.min(6, Math.round(parts[g])));
          const colHex = NUMBERBLOCK_SPECS[clampBlockId(val)].primaryColor;
          const gx = (g - (groupCount - 1) * 0.5) * groupSpacing;
          for (let k = 0; k < val; k++) {
            placeCube(gx, (k - (val - 1) * 0.5) * 0.31 + 0.2, 0, colHex, false);
          }
        }
        break;
      }

      case 'equation-blocks': {
        const left = Math.max(1, Math.min(10, Math.round(visual.leftNum ?? 3)));
        const right = Math.max(1, Math.min(10, Math.round(visual.rightNum ?? 2)));
        const leftCol = NUMBERBLOCK_SPECS[clampBlockId(left)].primaryColor;
        const rightCol = NUMBERBLOCK_SPECS[clampBlockId(right)].primaryColor;
        const placeStack = (count: number, offsetX: number, colHex: string) => {
          const cols = count > 5 ? 2 : 1;
          const rows = Math.ceil(count / cols);
          for (let i = 0; i < count; i++) {
            const c = i % cols;
            const r = Math.floor(i / cols);
            placeCube(
              offsetX + (c - (cols - 1) * 0.5) * 0.32,
              (r - (rows - 1) * 0.5) * 0.32 + 0.2,
              0,
              colHex,
              false
            );
          }
        };
        placeStack(left, -0.68, leftCol);
        placeStack(right, 0.68, rightCol);
        break;
      }

      case 'number-bond': {
        const known = Math.max(1, Math.min(10, Math.round(visual.leftNum ?? visual.parts?.[0] ?? 4)));
        const colHex = NUMBERBLOCK_SPECS[clampBlockId(known)].primaryColor;
        const cols = known > 5 ? 2 : 1;
        const rows = Math.ceil(known / cols);
        for (let i = 0; i < known; i++) {
          const c = i % cols;
          const r = Math.floor(i / cols);
          placeCube(
            -0.62 + (c - (cols - 1) * 0.5) * 0.32,
            (r - (rows - 1) * 0.5) * 0.32 + 0.2,
            0,
            colHex,
            false
          );
        }
        placeQuestion(0.62, 0.2, 0);
        break;
      }

      case 'pattern': {
        const seq = visual.patternSeq ?? [1, 2, 3, null];
        const count = Math.min(6, seq.length);
        const spacing = 0.44;
        for (let i = 0; i < count; i++) {
          const px = (i - (count - 1) * 0.5) * spacing;
          const v = seq[i];
          if (v === null) {
            placeQuestion(px, 0.22, 0);
          } else {
            const id = clampBlockId(v);
            const colHex = NUMBERBLOCK_SPECS[id].primaryColor;
            const stackH = Math.min(4, Math.max(1, Math.round(v / 3) || 1));
            for (let k = 0; k < stackH; k++) {
              placeCube(px, k * 0.31, 0, colHex, false);
            }
          }
        }
        break;
      }

      case 'place-value': {
        const ones = Math.max(1, Math.min(9, Math.round(visual.rightNum ?? 3)));
        const onesCol = NUMBERBLOCK_SPECS[clampBlockId(ones)].primaryColor;
        // 2x5 Ten block on left
        for (let r = 0; r < 5; r++) {
          for (let c = 0; c < 2; c++) {
            placeCube(-0.72 + (c - 0.5) * 0.31, (r - 2) * 0.31 + 0.3, 0, '#FFFFFF', false);
          }
        }
        // Ones column on right
        const oCols = ones > 5 ? 2 : 1;
        const oRows = Math.ceil(ones / oCols);
        for (let i = 0; i < ones; i++) {
          const c = i % oCols;
          const r = Math.floor(i / oCols);
          placeCube(
            0.66 + (c - (oCols - 1) * 0.5) * 0.31,
            (r - (oRows - 1) * 0.5) * 0.31 + 0.2,
            0,
            onesCol,
            false
          );
        }
        break;
      }

      case 'counting':
      default: {
        const total = Math.max(1, Math.min(12, Math.round(visual.totalNum ?? 4)));
        const colHex = NUMBERBLOCK_SPECS[clampBlockId(total)].primaryColor;
        const cols = Math.min(5, total);
        const rows = Math.ceil(total / cols);
        for (let i = 0; i < total; i++) {
          const c = i % cols;
          const r = Math.floor(i / cols);
          placeCube(
            (c - (cols - 1) * 0.5) * 0.34,
            (r - (rows - 1) * 0.5) * 0.34 + 0.18,
            0,
            colHex,
            false
          );
        }
        break;
      }
    }
  }

  public clearDialogueBlocks(): void {
    if (!this.dialogueGroup) return;
    this.dialogueGroup.visible = false;
    for (let i = 0; i < this.dialogueCubePool.length; i++) {
      this.dialogueCubePool[i].visible = false;
    }
    if (this.dialogueDiceMesh) this.dialogueDiceMesh.visible = false;
    if (this.dialogueQuestionMesh) this.dialogueQuestionMesh.visible = false;
  }

  private getDialogueColorMat(colorHex: string): THREE.MeshStandardMaterial {
    let mat = this.dialogueColorMats.get(colorHex);
    if (!mat) {
      mat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: colorHex,
          roughness: 0.22,
          metalness: 0.06,
          emissive: colorHex === '#FFFFFF' ? '#FFCDD2' : colorHex,
          emissiveIntensity: 0.14,
        })
      );
      this.dialogueColorMats.set(colorHex, mat);
    }
    return mat;
  }

  // =========================================================================
  // Texture Generators (crisp mipmapped procedural canvas textures)
  // =========================================================================

  private createCobbleTexture(): THREE.CanvasTexture {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const rand = mulberry32(8192);

    if (ctx) {
      ctx.fillStyle = '#B8A890';
      ctx.fillRect(0, 0, size, size);

      const rows = 8;
      const cols = 8;
      const cellW = size / cols;
      const cellH = size / rows;
      const stonePalette = ['#EAE2D0', '#DDD3BE', '#F2EBD9', '#D6CCB6', '#E5DCC8'];

      for (let r = 0; r < rows; r++) {
        const stagger = r % 2 === 1 ? cellW * 0.5 : 0;
        for (let c = -1; c <= cols; c++) {
          const x = c * cellW + stagger + 3;
          const y = r * cellH + 3;
          const w = cellW - 6;
          const h = cellH - 6;
          const fill = stonePalette[Math.floor(rand() * stonePalette.length)];
          ctx.fillStyle = fill;
          ctx.beginPath();
          ctx.roundRect(x, y, w, h, 10);
          ctx.fill();

          ctx.strokeStyle = 'rgba(255, 252, 244, 0.55)';
          ctx.lineWidth = 2.5;
          ctx.stroke();

          ctx.strokeStyle = 'rgba(92, 78, 60, 0.22)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(x + 1, y + 1, w - 1, h - 1, 9);
          ctx.stroke();
        }
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.anisotropy = Math.min(8, getMaxTextureAnisotropy());
    tex.needsUpdate = true;
    return this.trackTex(tex);
  }

  private createCircusTentTexture(): THREE.CanvasTexture {
    const w = 512;
    const h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const stripes = 12;
      const sw = w / stripes;
      for (let i = 0; i < stripes; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#E53935' : '#FDD835';
        ctx.fillRect(i * sw, 0, sw + 1, h);
      }
      // Crisp cream-gold scalloped valance stripe near base
      ctx.fillStyle = '#FFF8E1';
      ctx.fillRect(0, h * 0.86, w, h * 0.14);
      ctx.fillStyle = '#FB8C00';
      ctx.fillRect(0, h * 0.83, w, h * 0.04);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return this.trackTex(tex);
  }

  private createArrowDecalTexture(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, size, size);
      ctx.fillStyle = 'rgba(255, 213, 79, 0.25)';
      ctx.beginPath();
      ctx.roundRect(16, 16, 224, 224, 34);
      ctx.fill();

      ctx.strokeStyle = '#FFD54F';
      ctx.lineWidth = 10;
      ctx.stroke();

      for (const cy of [95, 175]) {
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 24;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(64, cy + 28);
        ctx.lineTo(128, cy - 26);
        ctx.lineTo(192, cy + 28);
        ctx.stroke();

        ctx.strokeStyle = '#FFAB00';
        ctx.lineWidth = 14;
        ctx.beginPath();
        ctx.moveTo(64, cy + 28);
        ctx.lineTo(128, cy - 26);
        ctx.lineTo(192, cy + 28);
        ctx.stroke();
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(4, getMaxTextureAnisotropy());
    tex.needsUpdate = true;
    return this.trackTex(tex);
  }

  private createQuestExclamationTexture(): THREE.CanvasTexture {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, size, size);
      ctx.fillStyle = '#FFD54F';
      ctx.beginPath();
      ctx.arc(64, 64, 54, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 8;
      ctx.stroke();

      ctx.fillStyle = '#7C2D12';
      ctx.font = '900 84px "Fredoka", "Nunito", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', 64, 68);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return this.trackTex(tex);
  }

  private createQuestionBadgeTexture(accentHex: string): THREE.CanvasTexture {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, size, size);
      ctx.fillStyle = accentHex;
      ctx.beginPath();
      ctx.arc(64, 64, 54, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFF59D';
      ctx.lineWidth = 8;
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 78px "Fredoka", "Nunito", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', 64, 68);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return this.trackTex(tex);
  }

  private createMorphPadTexture(): THREE.CanvasTexture {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(256, 256, 24, 256, 256, 248);
      grad.addColorStop(0, '#E0F7FA');
      grad.addColorStop(0.28, '#29B6F6');
      grad.addColorStop(0.62, '#7E57C2');
      grad.addColorStop(0.86, '#EC407A');
      grad.addColorStop(1, '#FFD54F');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(256, 256, 248, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(256, 256, 200, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 74px "Fredoka", "Nunito", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeStyle = '#1E1B4B';
      ctx.lineWidth = 14;
      ctx.strokeText('MORPH', 256, 210);
      ctx.fillText('MORPH', 256, 210);
      ctx.font = '900 84px "Fredoka", "Nunito", sans-serif';
      ctx.strokeText('1 – 20', 256, 304);
      ctx.fillText('1 – 20', 256, 304);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(8, getMaxTextureAnisotropy());
    tex.needsUpdate = true;
    return this.trackTex(tex);
  }

  private createWeightPadTexture(label: string, accentHex: string): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
      grad.addColorStop(0, '#FFFFFF');
      grad.addColorStop(0.45, accentHex);
      grad.addColorStop(1, '#1E293B');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(128, 128, 124, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 8;
      ctx.setLineDash([18, 10]);
      ctx.beginPath();
      ctx.arc(128, 128, 104, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.font = `900 ${label.length >= 2 ? 92 : 112}px "Fredoka", "Nunito", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 14;
      ctx.strokeText(label, 128, 134);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(label, 128, 134);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(4, getMaxTextureAnisotropy());
    tex.needsUpdate = true;
    return this.trackTex(tex);
  }

  private createCloudShadowTexture(): THREE.CanvasTexture {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, size, size);
      const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
      grad.addColorStop(0, 'rgba(18, 38, 72, 0.20)');
      grad.addColorStop(0.55, 'rgba(20, 42, 78, 0.11)');
      grad.addColorStop(1, 'rgba(20, 42, 78, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(64, 64, 60, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return this.trackTex(tex);
  }

  private createFootprintTexture(): THREE.CanvasTexture {
    const w = 64;
    const h = 96;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(72, 54, 38, 0.85)';
      // Sole front oval
      ctx.beginPath();
      ctx.ellipse(32, 34, 15, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      // Heel oval
      ctx.beginPath();
      ctx.ellipse(32, 72, 12, 13, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return this.trackTex(tex);
  }

  private createMusicNoteTexture(): THREE.CanvasTexture {
    const size = 96;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, size, size);
      ctx.fillStyle = '#00E5FF';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(32, 66, 13, 10, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(41, 20, 7, 46);
      ctx.beginPath();
      ctx.moveTo(41, 20);
      ctx.quadraticCurveTo(68, 22, 66, 40);
      ctx.lineTo(48, 34);
      ctx.closePath();
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return this.trackTex(tex);
  }

  private getOrCreatePlusBadgeMaterial(numId: NumberblockId): THREE.SpriteMaterial {
    let mat = this.buddyBadgeMaterials.get(numId);
    if (mat) return mat;

    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = 80;
    const ctx = canvas.getContext('2d');
    const accent = NUMBERBLOCK_SPECS[numId].primaryColor;
    const isLight = numId === 10 || numId === 3;
    if (ctx) {
      ctx.clearRect(0, 0, size, 80);
      ctx.fillStyle = isLight ? '#1E293B' : accent;
      ctx.beginPath();
      ctx.roundRect(10, 10, size - 20, 60, 28);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 6;
      ctx.stroke();

      ctx.fillStyle = isLight ? '#FFD54F' : '#FFFFFF';
      ctx.font = '900 40px "Fredoka", "Nunito", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`+${numId}`, size * 0.5, 42);
    }

    const tex = this.trackTex(new THREE.CanvasTexture(canvas));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    mat = this.trackMat(
      new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false })
    );
    this.buddyBadgeMaterials.set(numId, mat);
    return mat;
  }

  // =========================================================================
  // Island Terrain, Ocean Water & Coastal Foam Ring
  // =========================================================================

  private buildOceanWaterSkirt(): void {
    const waterShaderMat = new THREE.ShaderMaterial({
      uniforms: {
        uDeepColor: { value: new THREE.Color('#0288D1') },
        uShallowColor: { value: new THREE.Color('#26C6DA') },
        uFoamColor: { value: new THREE.Color('#E8FBFF') },
        uTime: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        uniform float uTime;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          float r = length(wp.xz);
          float wave = sin(wp.x * 0.14 + uTime * 1.9) * 0.08 + cos(wp.z * 0.12 - uTime * 1.5) * 0.07;
          wp.y += wave * smoothstep(88.0, 140.0, r);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uDeepColor;
        uniform vec3 uShallowColor;
        uniform vec3 uFoamColor;
        uniform float uTime;
        varying vec3 vWorldPos;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        void main() {
          float r = length(vWorldPos.xz);
          vec2 flowA = vWorldPos.xz * 0.08 + vec2(uTime * 0.18, uTime * 0.12);
          vec2 flowB = vWorldPos.xz * 0.13 - vec2(uTime * 0.14, uTime * 0.16);
          float nA = noise(flowA);
          float nB = noise(flowB);
          float caustic = smoothstep(0.62, 0.90, nA * 0.55 + nB * 0.52);

          float shallow = 1.0 - smoothstep(94.0, 140.0, r);
          vec3 col = mix(uDeepColor, uShallowColor, clamp(shallow * 0.8 + nA * 0.2, 0.0, 1.0));
          col = mix(col, uFoamColor, caustic * 0.34);

          // Animated shoreline surf lapping around the island shore (r ~ 95m)
          float shoreWave = sin(atan(vWorldPos.z, vWorldPos.x) * 14.0 + uTime * 1.9) * 0.85;
          float shoreDist = abs(r - (95.4 + shoreWave));
          float shoreFoam = 1.0 - smoothstep(0.25, 2.5, shoreDist);
          col = mix(col, uFoamColor, shoreFoam * 0.85);

          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float fresnel = pow(1.0 - max(viewDir.y, 0.0), 3.0);
          col += vec3(0.30, 0.58, 0.78) * fresnel * 0.45;

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    this.waterShaderMat = this.trackMat(waterShaderMat);
    const geo = this.trackGeo(new THREE.RingGeometry(82, 540, 96, 8));
    const waterMesh = new THREE.Mesh(geo, waterShaderMat);
    waterMesh.rotation.x = -Math.PI / 2;
    waterMesh.position.y = -1.35;
    waterMesh.userData.skipAO = true;
    waterMesh.receiveShadow = false;
    this.root.add(waterMesh);

    // Dedicated animated Coastal Water Foam Ring around r ≈ 95m
    const coastalFoamMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vPos;
        void main() {
          vUv = uv;
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vPos;
        void main() {
          float ang = atan(vPos.y, vPos.x);
          float r = length(vPos.xy);
          float wave = sin(ang * 18.0 + uTime * 2.2) * 0.45 + cos(ang * 11.0 - uTime * 1.6) * 0.35;
          float band = 1.0 - smoothstep(0.3, 1.8, abs(r - (95.2 + wave)));
          float froth = 0.55 + 0.45 * sin(ang * 36.0 - uTime * 3.1 + r * 2.5);
          float alpha = clamp(band * froth * 0.88, 0.0, 0.9);
          gl_FragColor = vec4(0.95, 0.99, 1.0, alpha);
        }
      `,
    });
    this.coastalFoamMat = this.trackMat(coastalFoamMat);
    const foamRingGeo = this.trackGeo(new THREE.RingGeometry(92.4, 98.2, 128, 2));
    const foamRingMesh = new THREE.Mesh(foamRingGeo, coastalFoamMat);
    foamRingMesh.rotation.x = -Math.PI / 2;
    foamRingMesh.position.y = -1.26;
    foamRingMesh.userData.skipAO = true;
    this.root.add(foamRingMesh);
  }

  private buildIslandTerrain(): void {
    const radialSegs = 144;
    const ringSegs = 64;
    const maxRadius = 110; // 220m x 220m island footprint

    const vertCount = (ringSegs + 1) * (radialSegs + 1);
    const positions = new Float32Array(vertCount * 3);
    const colors = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices: number[] = [];

    const lushMeadow = new THREE.Color('#7BD864');
    const sunlitMeadow = new THREE.Color('#9AE972');
    const highlandGrass = new THREE.Color('#B4EA6E');
    const limestoneRock = new THREE.Color('#ADBAA8');
    const streamJade = new THREE.Color('#57C666');
    const streamBankSand = new THREE.Color('#E8CF90');
    const beachSand = new THREE.Color('#F4D288');
    const wetSand = new THREE.Color('#D4AA5E');
    const tmpCol = new THREE.Color();

    for (let ring = 0; ring <= ringSegs; ring++) {
      const rFrac = ring / ringSegs;
      const r = rFrac * maxRadius;

      for (let seg = 0; seg <= radialSegs; seg++) {
        const theta = (seg / radialSegs) * Math.PI * 2;
        const x = Math.cos(theta) * r;
        const z = Math.sin(theta) * r;
        const y = this.sampleBaseGroundHeight(x, z);

        const idx = ring * (radialSegs + 1) + seg;
        positions[idx * 3] = x;
        positions[idx * 3 + 1] = y;
        positions[idx * 3 + 2] = z;

        uvs[idx * 2] = x / 14;
        uvs[idx * 2 + 1] = z / 14;

        if (r < 85.0) {
          const wave = 0.5 + 0.5 * Math.sin(x * 0.08 + z * 0.07);
          tmpCol.copy(lushMeadow).lerp(sunlitMeadow, wave * 0.55);

          if (y > 0.4) {
            const hillMix = smoothstep01((y - 0.4) / 3.6);
            tmpCol.lerp(highlandGrass, hillMix * 0.65);
          }

          // Brook & canyon natural shore/rock tinting
          if (y < -0.1) {
            const brook = distToBrookCenterline(x, z);
            if (brook.dist < brook.halfW + 2.2) {
              const bankMix = 1 - smoothstep01((brook.dist - brook.halfW * 0.7) / 2.4);
              tmpCol.lerp(streamJade, bankMix * 0.55);
              if (y < -0.25) {
                tmpCol.lerp(streamBankSand, smoothstep01((-y - 0.22) / 0.34) * 0.75);
              }
            } else {
              // NW Canyon rocky tint
              const canMix = smoothstep01((-y - 0.15) / 1.3);
              tmpCol.lerp(limestoneRock, canMix * 0.85);
            }
          }
        } else if (r < 93.0) {
          const sMix = THREE.MathUtils.smoothstep(r, 85.0, 93.0);
          tmpCol.copy(lushMeadow).lerp(beachSand, sMix);
        } else {
          const wMix = THREE.MathUtils.smoothstep(r, 94.0, 108.0);
          tmpCol.copy(beachSand).lerp(wetSand, wMix);
        }

        colors[idx * 3] = tmpCol.r;
        colors[idx * 3 + 1] = tmpCol.g;
        colors[idx * 3 + 2] = tmpCol.b;
      }
    }

    for (let ring = 0; ring < ringSegs; ring++) {
      for (let seg = 0; seg < radialSegs; seg++) {
        const a = ring * (radialSegs + 1) + seg;
        const b = (ring + 1) * (radialSegs + 1) + seg;
        const c = (ring + 1) * (radialSegs + 1) + seg + 1;
        const d = ring * (radialSegs + 1) + seg + 1;
        indices.push(a, c, b, a, d, c);
      }
    }

    const geom = this.trackGeo(new THREE.BufferGeometry());
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();

    const grassTex = this.trackTex(createGrassTexture());
    grassTex.repeat.set(1, 1);

    const grassMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: grassTex,
        vertexColors: true,
        roughness: 0.88,
        metalness: 0.02,
      })
    );
    this.grassMaterial = grassMat;

    const islandMesh = new THREE.Mesh(geom, grassMat);
    islandMesh.receiveShadow = true;
    islandMesh.castShadow = false;
    this.root.add(islandMesh);
  }

  // =========================================================================
  // Sparkle Brook + Waterfall Cliff + 2 Arched Wooden Footbridges
  // =========================================================================

  private buildSparkleBrookAndWaterfall(): void {
    // 1. Animated Cerulean Sparkle Brook Water Strip with Foam Banks
    const brookWaterMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uWaterDeep: { value: new THREE.Color('#029BE5') },
        uWaterLight: { value: new THREE.Color('#38E2F7') },
        uFoam: { value: new THREE.Color('#F2FDFF') },
      },
      transparent: true,
      depthWrite: true,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        uniform float uTime;
        void main() {
          vUv = uv;
          vec3 pos = position;
          pos.y += sin(uv.y * 28.0 - uTime * 3.4 + uv.x * 6.0) * 0.025;
          vec4 wp = modelMatrix * vec4(pos, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uWaterDeep;
        uniform vec3 uWaterLight;
        uniform vec3 uFoam;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        void main() {
          float flow = vUv.y * 22.0 - uTime * 1.9;
          float rippleA = sin(flow + vUv.x * 10.0) * 0.5 + 0.5;
          float rippleB = cos(vUv.y * 34.0 - uTime * 2.8 - vUv.x * 12.0) * 0.5 + 0.5;
          float caustic = smoothstep(0.66, 0.96, rippleA * 0.55 + rippleB * 0.52);

          vec3 col = mix(uWaterDeep, uWaterLight, 0.35 + 0.45 * rippleA);
          col = mix(col, uFoam, caustic * 0.42);

          // Bright frothy animated foam banks along left/right stream edges
          float edge = abs(vUv.x - 0.5) * 2.0;
          float foamWobble = sin(vUv.y * 42.0 - uTime * 2.6) * 0.05;
          float bankFoam = smoothstep(0.70, 0.94, edge + foamWobble);
          col = mix(col, uFoam, bankFoam * 0.9);

          // Sun sparkle glint
          float glint = pow(rippleA * rippleB, 6.0);
          col += vec3(0.45, 0.68, 0.80) * glint;

          float alpha = mix(0.86, 0.96, bankFoam);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    this.brookWaterMat = this.trackMat(brookWaterMat);

    const bPos: number[] = [];
    const bUv: number[] = [];
    const bIdx: number[] = [];
    for (let i = 0; i < BROOK_SAMPLES.length; i++) {
      const s = BROOK_SAMPLES[i];
      const hw = s.halfW + 0.25;
      // Taper down gently near SE shoreline so brook meets ocean cleanly
      const shoreDrop = s.t > 0.88 ? smoothstep01((s.t - 0.88) / 0.12) * 1.12 : 0;
      const wy = -0.22 - shoreDrop;

      bPos.push(s.x - s.nx * hw, wy, s.z - s.nz * hw);
      bPos.push(s.x + s.nx * hw, wy, s.z + s.nz * hw);
      bUv.push(0, s.t * 4.5);
      bUv.push(1, s.t * 4.5);

      if (i < BROOK_SAMPLES.length - 1) {
        const base = i * 2;
        bIdx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
      }
    }
    const brookGeo = this.trackGeo(new THREE.BufferGeometry());
    brookGeo.setAttribute('position', new THREE.Float32BufferAttribute(bPos, 3));
    brookGeo.setAttribute('uv', new THREE.Float32BufferAttribute(bUv, 2));
    brookGeo.setIndex(bIdx);
    brookGeo.computeVertexNormals();

    const brookMesh = new THREE.Mesh(brookGeo, brookWaterMat);
    brookMesh.userData.skipAO = true;
    brookMesh.receiveShadow = true;
    this.root.add(brookMesh);

    // 2. Stepped Stone Waterfall Cliff at (-63, -27.5) pouring into Splash Pool (-56, -26)
    const cliffGroup = new THREE.Group();
    cliffGroup.position.set(WATERFALL_CLIFF.x, 0, WATERFALL_CLIFF.z);

    const rockMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#8A9A9E', roughness: 0.84 })
    );
    const mossMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#58C456', roughness: 0.78 })
    );
    const rockPbr = AssetLibrary.getPbrSet('rock');
    if (rockPbr && !isSoftwareGpuDetected()) {
      rockMat.normalMap = rockPbr.normal;
      rockMat.normalScale.set(0.7, 0.7);
      rockMat.roughnessMap = rockPbr.roughness;
    }

    const tiers = [
      { x: -1.4, y: 1.5, z: -0.4, w: 6.4, h: 3.2, d: 7.4 },
      { x: -2.0, y: 3.4, z: -0.2, w: 5.2, h: 3.0, d: 6.2 },
      { x: -2.5, y: 5.2, z: 0.0, w: 4.0, h: 2.6, d: 4.8 },
    ];
    for (let i = 0; i < tiers.length; i++) {
      const t = tiers[i];
      const ledge = new THREE.Mesh(
        this.trackGeo(new RoundedBoxGeometry(t.w, t.h, t.d, 2, 0.35)),
        rockMat
      );
      ledge.position.set(t.x, t.y, t.z);
      ledge.castShadow = true;
      ledge.receiveShadow = true;
      cliffGroup.add(ledge);

      const mossCap = new THREE.Mesh(
        this.trackGeo(new RoundedBoxGeometry(t.w * 0.94, 0.38, t.d * 0.94, 1, 0.14)),
        mossMat
      );
      mossCap.position.set(t.x, t.y + t.h * 0.5 + 0.05, t.z);
      mossCap.receiveShadow = true;
      cliffGroup.add(mossCap);
    }

    // Riverbank accent boulders around Waterfall Pool
    const boulderGeo = this.trackGeo(new THREE.DodecahedronGeometry(1.0, 1));
    const boulderSpots = [
      { x: 2.2, y: 0.25, z: -3.2, s: 1.25 },
      { x: 2.8, y: 0.2, z: 3.6, s: 1.1 },
      { x: 0.2, y: 0.65, z: -3.6, s: 1.5 },
      { x: 0.5, y: 0.65, z: 3.9, s: 1.4 },
    ];
    for (let i = 0; i < boulderSpots.length; i++) {
      const bs = boulderSpots[i];
      const b = new THREE.Mesh(boulderGeo, rockMat);
      b.position.set(bs.x, bs.y, bs.z);
      b.scale.set(bs.s * 1.1, bs.s * 0.85, bs.s);
      b.rotation.set(i * 0.7, i * 1.1, 0.3);
      b.castShadow = true;
      b.receiveShadow = true;
      cliffGroup.add(b);
    }

    // Animated cascading waterfall sheet
    const waterfallShaderMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
      },
      transparent: true,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          float fall = vUv.y * 5.0 + uTime * 2.8;
          float streakA = sin(vUv.x * 24.0) * 0.5 + 0.5;
          float streakB = sin(fall + vUv.x * 16.0) * 0.5 + 0.5;
          float mist = smoothstep(0.18, 0.0, vUv.y);
          vec3 col = mix(vec3(0.16, 0.78, 0.96), vec3(0.92, 0.99, 1.0), streakA * streakB * 0.8 + mist * 0.75);
          float alpha = mix(0.85, 0.98, mist);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    this.waterfallShaderMat = this.trackMat(waterfallShaderMat);

    // Curved cascade plane from cliff top lip down to pool
    const fallGeo = this.trackGeo(new THREE.PlaneGeometry(3.2, 6.8, 6, 12));
    const fPos = fallGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < fPos.count; i++) {
      const lx = fPos.getX(i);
      const ly = fPos.getY(i); // -3.4 .. +3.4
      const frac = (3.4 - ly) / 6.8; // 0 at top -> 1 at bottom
      const curveOut = Math.sin(frac * Math.PI * 0.5) * 2.8;
      fPos.setXYZ(i, curveOut, ly + 3.1, lx);
    }
    fallGeo.computeVertexNormals();
    const waterfallMesh = new THREE.Mesh(fallGeo, waterfallShaderMat);
    waterfallMesh.position.set(1.2, 0, 1.1);
    waterfallMesh.userData.skipAO = true;
    cliffGroup.add(waterfallMesh);

    this.root.add(cliffGroup);
    this.colliders.push({
      x: WATERFALL_CLIFF.x - 0.8,
      z: WATERFALL_CLIFF.z,
      radius: 4.1,
      kind: 'landmark',
    });

    // Circular Splash Pool at (-56, -26) with pulsing splash froth ring
    const waterfallPoolMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv - 0.5;
          float d = length(p) * 2.0;
          float ring = sin(d * 20.0 - uTime * 4.5) * 0.5 + 0.5;
          float foam = smoothstep(0.65, 0.95, ring) * (1.0 - smoothstep(0.6, 1.0, d));
          vec3 col = mix(vec3(0.15, 0.76, 0.95), vec3(0.95, 0.99, 1.0), foam * 0.92 + smoothstep(0.78, 0.98, d) * 0.7);
          gl_FragColor = vec4(col, 0.90);
        }
      `,
    });
    this.waterfallPoolMat = this.trackMat(waterfallPoolMat);
    const poolMesh = new THREE.Mesh(
      this.trackGeo(new THREE.CircleGeometry(WATERFALL_POOL.radius, 32)),
      waterfallPoolMat
    );
    poolMesh.rotation.x = -Math.PI / 2;
    poolMesh.position.set(WATERFALL_POOL.x, -0.19, WATERFALL_POOL.z);
    poolMesh.userData.skipAO = true;
    this.root.add(poolMesh);

    // 3. Two Charming Arched Wooden Footbridges over Sparkle Brook
    this.buildWoodenFootbridge(
      BRIDGE_NORTH.cx,
      BRIDGE_NORTH.cz,
      0,
      BRIDGE_NORTH.halfLen * 2,
      BRIDGE_NORTH.halfWid * 2,
      BRIDGE_NORTH.archH
    );
    this.buildWoodenFootbridge(
      BRIDGE_EAST.cx,
      BRIDGE_EAST.cz,
      Math.PI / 2,
      BRIDGE_EAST.halfLen * 2,
      BRIDGE_EAST.halfWid * 2,
      BRIDGE_EAST.archH
    );
  }

  private buildWoodenFootbridge(
    cx: number,
    cz: number,
    yawRad: number,
    length: number,
    width: number,
    archH: number
  ): void {
    const woodTex = this.trackTex(createWoodRampTexture());
    const plankMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: woodTex, color: '#D89B58', roughness: 0.58 })
    );
    const railMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#7D4E26', roughness: 0.72 })
    );
    const lanternMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FFF9C4',
        emissive: '#FFC107',
        emissiveIntensity: 1.75,
        roughness: 0.2,
      })
    );
    const woodPbr = AssetLibrary.getPbrSet('wood');
    if (woodPbr && !isSoftwareGpuDetected()) {
      plankMat.normalMap = woodPbr.normal;
      plankMat.normalScale.set(0.5, 0.5);
      plankMat.roughnessMap = woodPbr.roughness;
    }

    const group = new THREE.Group();
    group.position.set(cx, 0, cz);
    group.rotation.y = yawRad;

    const plankCount = 16;
    const plankLen = length / plankCount;
    const plankGeo = this.trackGeo(new THREE.BoxGeometry(width, 0.22, plankLen * 0.9));
    for (let i = 0; i < plankCount; i++) {
      const u = (i + 0.5) / plankCount;
      const lz = (u - 0.5) * length;
      const ly = Math.sin(u * Math.PI) * archH;
      const slope = Math.cos(u * Math.PI) * ((Math.PI * archH) / length);
      const plank = new THREE.Mesh(plankGeo, plankMat);
      plank.position.set(0, ly - 0.04, lz);
      plank.rotation.x = -Math.atan(slope);
      plank.castShadow = true;
      plank.receiveShadow = true;
      group.add(plank);
    }

    // Arched side handrails & lantern corner posts
    const postGeo = this.trackGeo(new THREE.BoxGeometry(0.28, 1.05, 0.28));
    const lanternGeo = this.trackGeo(new THREE.OctahedronGeometry(0.24, 0));
    const hw = width * 0.5 - 0.14;
    for (const side of [-1, 1]) {
      for (let p = 0; p <= 4; p++) {
        const u = p / 4;
        const lz = (u - 0.5) * length;
        const ly = Math.sin(u * Math.PI) * archH;
        const post = new THREE.Mesh(postGeo, railMat);
        post.position.set(side * hw, ly + 0.48, lz);
        post.castShadow = true;
        group.add(post);

        if (p === 0 || p === 4) {
          const lantern = new THREE.Mesh(lanternGeo, lanternMat);
          lantern.position.set(side * hw, ly + 1.15, lz);
          group.add(lantern);
        }
      }

      // Curved handrail beam connecting posts
      const segs = 12;
      const railSegGeo = this.trackGeo(new THREE.BoxGeometry(0.22, 0.16, length / segs + 0.06));
      for (let s = 0; s < segs; s++) {
        const u = (s + 0.5) / segs;
        const lz = (u - 0.5) * length;
        const ly = Math.sin(u * Math.PI) * archH + 0.92;
        const slope = Math.cos(u * Math.PI) * ((Math.PI * archH) / length);
        const rail = new THREE.Mesh(railSegGeo, railMat);
        rail.position.set(side * hw, ly, lz);
        rail.rotation.x = -Math.atan(slope);
        rail.castShadow = true;
        group.add(rail);
      }
    }

    this.root.add(group);
  }

  // =========================================================================
  // Cobblestone Roads, Central Fountain & Morph Pad
  // =========================================================================

  private buildCobblestoneRoads(): void {
    const cobbleTex = this.createCobbleTexture();
    const cobbleMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: cobbleTex,
        color: '#FAF3E6',
        roughness: 0.78,
        metalness: 0.04,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    this.cobbleMaterial = cobbleMat;

    // 1. Central Plaza disc conforming to fountain mound
    const plazaSegs = 48;
    const plazaRings = 8;
    const plazaR = 14.6;
    const pVerts: number[] = [];
    const pUvs: number[] = [];
    const pIndices: number[] = [];
    for (let ri = 0; ri <= plazaRings; ri++) {
      const r = (ri / plazaRings) * plazaR;
      for (let si = 0; si <= plazaSegs; si++) {
        const th = (si / plazaSegs) * Math.PI * 2;
        const px = Math.cos(th) * r;
        const pz = Math.sin(th) * r;
        const py = this.sampleBaseGroundHeight(px, pz) + 0.042;
        pVerts.push(px, py, pz);
        pUvs.push(px / 5.5, pz / 5.5);
      }
    }
    for (let ri = 0; ri < plazaRings; ri++) {
      for (let si = 0; si < plazaSegs; si++) {
        const a = ri * (plazaSegs + 1) + si;
        const b = (ri + 1) * (plazaSegs + 1) + si;
        const c = (ri + 1) * (plazaSegs + 1) + si + 1;
        const d = ri * (plazaSegs + 1) + si + 1;
        pIndices.push(a, c, b, a, d, c);
      }
    }
    const plazaGeo = this.trackGeo(new THREE.BufferGeometry());
    plazaGeo.setAttribute('position', new THREE.Float32BufferAttribute(pVerts, 3));
    plazaGeo.setAttribute('uv', new THREE.Float32BufferAttribute(pUvs, 2));
    plazaGeo.setIndex(pIndices);
    plazaGeo.computeVertexNormals();
    const plazaMesh = new THREE.Mesh(plazaGeo, cobbleMat);
    plazaMesh.receiveShadow = true;
    plazaMesh.userData.skipAO = true;
    this.root.add(plazaMesh);

    const plazaRimMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FFD54F',
        roughness: 0.35,
        metalness: 0.35,
      })
    );
    const plazaRim = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(plazaR, 0.24, 8, 64)),
      plazaRimMat
    );
    plazaRim.rotation.x = Math.PI / 2;
    plazaRim.position.y = 0.05;
    plazaRim.receiveShadow = true;
    this.root.add(plazaRim);

    // 2. Outer Cobblestone Ring Road at radius ~54m (48.5..59.5)
    const ringGeo = this.trackGeo(new THREE.RingGeometry(48.5, 59.5, 96, 1));
    const ringPos = ringGeo.attributes.position as THREE.BufferAttribute;
    const ringUv = ringGeo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < ringPos.count; i++) {
      ringUv.setXY(i, ringPos.getX(i) / 5.5, ringPos.getY(i) / 5.5);
    }
    const ringMesh = new THREE.Mesh(ringGeo, cobbleMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.038;
    ringMesh.receiveShadow = true;
    ringMesh.userData.skipAO = true;
    this.root.add(ringMesh);

    const curbMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#E2D8C4', roughness: 0.65 })
    );
    for (const curbR of [48.5, 59.5]) {
      const curb = new THREE.Mesh(
        this.trackGeo(new THREE.TorusGeometry(curbR, 0.22, 6, 96)),
        curbMat
      );
      curb.rotation.x = Math.PI / 2;
      curb.position.y = 0.04;
      curb.receiveShadow = true;
      this.root.add(curb);
    }

    // Decorative culvert parapets on Ring Road edges over Sparkle Brook crossings
    const culvertCapMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.55 })
    );
    const culvertParapetGeo = this.trackGeo(new THREE.BoxGeometry(4.8, 0.48, 0.42));
    for (const ang of [Math.atan2(-25.5, -48.0), Math.atan2(23.0, 47.0)]) {
      for (const curbR of [48.4, 59.6]) {
        const parapet = new THREE.Mesh(culvertParapetGeo, culvertCapMat);
        parapet.position.set(Math.cos(ang) * curbR, 0.24, Math.sin(ang) * curbR);
        parapet.rotation.y = -ang + Math.PI / 2;
        parapet.castShadow = true;
        this.root.add(parapet);
      }
    }

    // 3. Cross-Island Pathways (split neatly around Bridge 1 & Bridge 2)
    const buildPathStrip = (x0: number, z0: number, x1: number, z1: number, width: number) => {
      const dx = x1 - x0;
      const dz = z1 - z0;
      const len = Math.hypot(dx, dz);
      const geo = this.trackGeo(new THREE.PlaneGeometry(width, len, 1, 8));
      const posAttr = geo.attributes.position as THREE.BufferAttribute;
      const uvAttr = geo.attributes.uv as THREE.BufferAttribute;
      const cx = (x0 + x1) * 0.5;
      const cz = (z0 + z1) * 0.5;
      const yaw = Math.atan2(dx, dz);
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);

      for (let i = 0; i < posAttr.count; i++) {
        const lx = posAttr.getX(i);
        const lz = -posAttr.getY(i);
        const wx = cx + lx * cosY + lz * sinY;
        const wz = cz - lx * sinY + lz * cosY;
        const wy = this.sampleBaseGroundHeight(wx, wz) + 0.032;
        posAttr.setXYZ(i, wx, wy, wz);
        uvAttr.setXY(i, wx / 5.5, wz / 5.5);
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, cobbleMat);
      mesh.receiveShadow = true;
      mesh.userData.skipAO = true;
      this.root.add(mesh);
    };

    // North spoke split cleanly around Wooden Bridge 1 (z = -27.3 .. -17.7)
    buildPathStrip(0, -14.4, 0, -17.7, 7.2);
    buildPathStrip(0, -27.3, 0, -48.7, 7.2);
    // South spoke
    buildPathStrip(0, 14.4, 0, 48.7, 7.2);
    // West spoke
    buildPathStrip(-14.4, 0, -48.7, 0, 7.2);
    // East spoke split cleanly around Wooden Bridge 2 (x = 26.7 .. 36.3)
    buildPathStrip(14.4, 0, 26.7, 0, 7.2);
    buildPathStrip(36.3, 0, 48.7, 0, 7.2);

    // North Conservatory Avenue & South Arrival Spur
    buildPathStrip(0, -59.3, 0, -73.0, 6.6);
    buildPathStrip(0, 59.3, 0, 65.5, 8.2);
  }

  private buildCentralFountain(): void {
    const fx = EXPLORE_FOUNTAIN_POS.x;
    const fz = EXPLORE_FOUNTAIN_POS.z;
    const fy = this.sampleBaseGroundHeight(fx, fz);

    const fountain = new THREE.Group();
    fountain.position.set(fx, fy, fz);

    const marbleMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.36, metalness: 0.08 })
    );
    const goldMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FFD54F',
        emissive: '#FFAB00',
        emissiveIntensity: 0.45,
        roughness: 0.22,
        metalness: 0.55,
      })
    );
    const crystalMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FFFDE7',
        emissive: '#FFD600',
        emissiveIntensity: 1.85,
        roughness: 0.14,
        metalness: 0.25,
      })
    );

    const plinth = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(4.7, 5.1, 0.55, 24)),
      marbleMat
    );
    plinth.position.y = 0.27;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    fountain.add(plinth);

    const basinWall = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(4.3, 0.38, 12, 32)),
      marbleMat
    );
    basinWall.rotation.x = Math.PI / 2;
    basinWall.position.y = 0.88;
    basinWall.castShadow = true;
    fountain.add(basinWall);

    const goldRim = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(4.3, 0.12, 8, 32)),
      goldMat
    );
    goldRim.rotation.x = Math.PI / 2;
    goldRim.position.y = 1.24;
    fountain.add(goldRim);

    const fountainWaterMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColorA: { value: new THREE.Color('#00B0FF') },
        uColorB: { value: new THREE.Color('#80DEEA') },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv - 0.5;
          float dist = length(p);
          float ang = atan(p.y, p.x);
          float swirl = sin(dist * 26.0 - uTime * 3.8 + ang * 3.0) * 0.5 + 0.5;
          vec3 col = mix(uColorA, uColorB, swirl * 0.72);
          col += vec3(0.35, 0.65, 0.8) * smoothstep(0.7, 1.0, swirl) * 0.45;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.fountainWaterMat = this.trackMat(fountainWaterMat);

    const waterDisc = new THREE.Mesh(
      this.trackGeo(new THREE.CircleGeometry(4.15, 32)),
      fountainWaterMat
    );
    waterDisc.rotation.x = -Math.PI / 2;
    waterDisc.position.y = 0.98;
    waterDisc.userData.skipAO = true;
    fountain.add(waterDisc);

    const lowerCol = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.9, 1.35, 1.85, 16)),
      marbleMat
    );
    lowerCol.position.y = 1.45;
    lowerCol.castShadow = true;
    fountain.add(lowerCol);

    const upperBowl = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(2.15, 1.05, 0.55, 20)),
      goldMat
    );
    upperBowl.position.y = 2.45;
    upperBowl.castShadow = true;
    fountain.add(upperBowl);

    const upperWater = new THREE.Mesh(
      this.trackGeo(new THREE.CircleGeometry(1.92, 24)),
      fountainWaterMat
    );
    upperWater.rotation.x = -Math.PI / 2;
    upperWater.position.y = 2.74;
    fountain.add(upperWater);

    const spire = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.35, 0.6, 1.65, 12)),
      goldMat
    );
    spire.position.y = 3.35;
    spire.castShadow = true;
    fountain.add(spire);

    const crystalGroup = new THREE.Group();
    crystalGroup.position.y = 4.95;
    const crystal = new THREE.Mesh(
      this.trackGeo(new THREE.OctahedronGeometry(0.75, 0)),
      crystalMat
    );
    crystal.scale.set(0.95, 1.35, 0.95);
    crystalGroup.add(crystal);

    const halo = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(1.15, 0.08, 8, 28)),
      crystalMat
    );
    halo.rotation.x = Math.PI * 0.35;
    crystalGroup.add(halo);
    fountain.add(crystalGroup);
    this.fountainCrystal = crystalGroup;

    const jetMat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: '#B2EBF2', transparent: true, opacity: 0.72 })
    );
    const jetGeo = this.trackGeo(new THREE.CylinderGeometry(0.08, 0.14, 1.4, 8));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const jet = new THREE.Mesh(jetGeo, jetMat);
      jet.position.set(Math.cos(a) * 2.55, 1.85, Math.sin(a) * 2.55);
      jet.rotation.z = -Math.cos(a) * 0.55;
      jet.rotation.x = Math.sin(a) * 0.55;
      jet.userData.skipAO = true;
      fountain.add(jet);
      this.fountainJetMeshes.push(jet);
    }

    this.root.add(fountain);
    this.colliders.push({ x: fx, z: fz, radius: 4.85, kind: 'fountain' });
  }

  private buildMagicMorphPad(): void {
    const mx = EXPLORE_MORPH_PAD_POS.x;
    const mz = EXPLORE_MORPH_PAD_POS.z;
    const my = this.sampleBaseGroundHeight(mx, mz);
    const padRadius = Math.max(4.4, EXPLORE_MORPH_PAD_POS.radius);

    const group = new THREE.Group();
    group.position.set(mx, my, mz);

    const hexMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#2D1B69',
        emissive: '#4A148C',
        emissiveIntensity: 0.35,
        roughness: 0.25,
        metalness: 0.28,
      })
    );
    const hexBase = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(padRadius, padRadius + 0.45, 0.28, 6)),
      hexMat
    );
    hexBase.position.y = 0.14;
    hexBase.receiveShadow = true;
    group.add(hexBase);

    const padTex = this.createMorphPadTexture();
    const topMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: padTex,
        emissive: '#7C4DFF',
        emissiveMap: padTex,
        emissiveIntensity: 0.72,
        roughness: 0.22,
      })
    );
    const topDisc = new THREE.Mesh(
      this.trackGeo(new THREE.CircleGeometry(padRadius * 0.84, 32)),
      topMat
    );
    topDisc.rotation.x = -Math.PI / 2;
    topDisc.position.y = 0.295;
    topDisc.userData.skipAO = true;
    group.add(topDisc);

    const ringColors = ['#FF5252', '#FFD54F', '#00E5FF', '#E040FB'];
    const ringRadii = [padRadius * 0.48, padRadius * 0.68, padRadius * 0.88, padRadius * 1.04];
    for (let i = 0; i < ringColors.length; i++) {
      const rMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#FFFFFF',
          emissive: ringColors[i],
          emissiveIntensity: 1.8,
          roughness: 0.15,
        })
      );
      const ring = new THREE.Mesh(
        this.trackGeo(new THREE.TorusGeometry(ringRadii[i], 0.11, 8, 36)),
        rMat
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.34 + i * 0.04;
      ring.userData.skipAO = true;
      group.add(ring);
      this.morphRings.push(ring);
    }

    const pylonMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#E0F7FA',
        emissive: '#00E5FF',
        emissiveIntensity: 1.55,
        roughness: 0.18,
      })
    );
    const pylonGeo = this.trackGeo(new THREE.OctahedronGeometry(0.38, 0));
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const pylon = new THREE.Mesh(pylonGeo, pylonMat);
      pylon.position.set(
        Math.cos(ang) * (padRadius * 0.92),
        0.72,
        Math.sin(ang) * (padRadius * 0.92)
      );
      pylon.scale.set(0.85, 1.55, 0.85);
      group.add(pylon);
    }

    const holoGroup = new THREE.Group();
    holoGroup.position.y = 2.45;
    const holoMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        emissive: '#00E5FF',
        emissiveIntensity: 1.65,
        transparent: true,
        opacity: 0.78,
        roughness: 0.14,
      })
    );
    const holoPrism = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.45, 0.45, 1.6, 6)),
      holoMat
    );
    holoGroup.add(holoPrism);

    const badgeTex = this.trackTex(createNumberBadgeTexture(10, '#7C4DFF'));
    const badgeMat = this.trackMat(
      new THREE.MeshBasicMaterial({ map: badgeTex, transparent: true, side: THREE.DoubleSide })
    );
    const badgeDisk = new THREE.Mesh(this.trackGeo(new THREE.CircleGeometry(0.85, 24)), badgeMat);
    badgeDisk.position.y = 1.25;
    holoGroup.add(badgeDisk);
    group.add(holoGroup);
    this.morphHologram = holoGroup;

    const orbMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FFFDE7',
        emissive: '#FFD600',
        emissiveIntensity: 1.9,
      })
    );
    const orb = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.28, 12, 10)), orbMat);
    orb.position.y = 1.15;
    group.add(orb);
    this.morphCenterOrb = orb;

    this.root.add(group);
  }

  // =========================================================================
  // 4 Glowing Recessed Number Weight Pads
  // =========================================================================

  private buildWeightPads(): void {
    const rimMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.45, metalness: 0.35 })
    );
    const crystalGeo = this.trackGeo(new THREE.OctahedronGeometry(0.26, 0));

    for (const spec of RESOLVED_WEIGHT_PADS) {
      const groundY = this.sampleBaseGroundHeight(spec.worldX, spec.worldZ);
      const radius = Math.max(2.6, spec.radius);
      const group = new THREE.Group();
      group.position.set(spec.worldX, groundY, spec.worldZ);

      const baseMesh = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(radius, radius + 0.35, 0.14, 16)),
        rimMat
      );
      baseMesh.position.y = 0.04;
      baseMesh.receiveShadow = true;
      group.add(baseMesh);

      const label =
        spec.rule === 'square'
          ? '?²'
          : spec.rule === 'multiple-of-3'
            ? '×3'
            : String(spec.targetNumber ?? spec.validNumbers[0] ?? '?');

      const padTex = this.createWeightPadTexture(label, spec.accentHex);
      const discMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          map: padTex,
          emissive: spec.accentHex,
          emissiveMap: padTex,
          emissiveIntensity: 0.55,
          roughness: 0.25,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        })
      );
      const discMesh = new THREE.Mesh(
        this.trackGeo(new THREE.CircleGeometry(radius * 0.84, 32)),
        discMat
      );
      discMesh.rotation.x = -Math.PI / 2;
      discMesh.position.y = 0.118;
      discMesh.userData.skipAO = true;
      group.add(discMesh);

      const outerRingMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#FFFFFF',
          emissive: spec.accentHex,
          emissiveIntensity: 1.25,
          roughness: 0.18,
        })
      );
      const outerRing = new THREE.Mesh(
        this.trackGeo(new THREE.TorusGeometry(radius * 0.94, 0.11, 8, 32)),
        outerRingMat
      );
      outerRing.rotation.x = Math.PI / 2;
      outerRing.position.y = 0.14;
      outerRing.userData.skipAO = true;
      group.add(outerRing);

      const cornerMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#FFFFFF',
          emissive: spec.accentHex,
          emissiveIntensity: 1.3,
          roughness: 0.16,
        })
      );
      const cornerCrystals: THREE.Mesh[] = [];
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
        const c = new THREE.Mesh(crystalGeo, cornerMat);
        c.position.set(Math.cos(a) * radius * 0.96, 0.34, Math.sin(a) * radius * 0.96);
        c.scale.set(0.85, 1.35, 0.85);
        group.add(c);
        cornerCrystals.push(c);
      }

      this.root.add(group);
      this.weightPads.push({
        spec,
        x: spec.worldX,
        z: spec.worldZ,
        radius,
        activated: false,
        group,
        outerRing,
        outerRingMat,
        discMat,
        cornerCrystals,
        cornerMat,
      });
    }
  }

  // =========================================================================
  // Stunt Ramps
  // =========================================================================

  private buildStuntRamps(): void {
    const rampTex = this.trackTex(createWoodRampTexture());
    const arrowTex = this.createArrowDecalTexture();

    const deckMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: rampTex, roughness: 0.48 })
    );
    const railMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#FFB300', roughness: 0.34 })
    );
    const glowMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FFF9C4',
        emissive: '#FFC400',
        emissiveIntensity: 1.85,
        roughness: 0.16,
      })
    );
    const arrowMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: arrowTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );

    const woodPbr = AssetLibrary.getPbrSet('wood');
    if (woodPbr && !isSoftwareGpuDetected()) {
      deckMat.normalMap = woodPbr.normal;
      deckMat.normalScale.set(0.55, 0.55);
      deckMat.roughnessMap = woodPbr.roughness;
    }

    for (const r of EXPLORE_RAMPS) {
      const groundY = this.sampleBaseGroundHeight(r.x, r.z);
      const group = new THREE.Group();
      group.position.set(r.x, groundY, r.z);
      group.rotation.y = r.yawRad;

      const hw = r.width * 0.5;
      const hl = r.length * 0.5;
      const h = r.height;

      const shape = new THREE.Shape();
      shape.moveTo(-hl, 0);
      shape.lineTo(hl, 0);
      shape.lineTo(hl, h);
      shape.closePath();

      const bodyGeo = this.trackGeo(
        new THREE.ExtrudeGeometry(shape, { depth: r.width - 0.16, bevelEnabled: false })
      );
      bodyGeo.translate(0, 0, -(r.width - 0.16) * 0.5);
      const bodyMesh = new THREE.Mesh(bodyGeo, railMat);
      bodyMesh.rotation.y = -Math.PI / 2;
      bodyMesh.castShadow = true;
      bodyMesh.receiveShadow = true;
      group.add(bodyMesh);

      const slopeLen = Math.hypot(r.length, h);
      const slopeAngle = Math.atan2(h, r.length);
      const deckGeo = this.trackGeo(new THREE.PlaneGeometry(r.width - 0.24, slopeLen));
      const deckMesh = new THREE.Mesh(deckGeo, deckMat);
      deckMesh.position.set(0, h * 0.5 + 0.02, 0);
      deckMesh.rotation.order = 'YXZ';
      deckMesh.rotation.x = -Math.PI / 2 - slopeAngle;
      deckMesh.rotation.z = Math.PI;
      deckMesh.receiveShadow = true;
      group.add(deckMesh);

      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(
          this.trackGeo(new THREE.BoxGeometry(0.24, 0.28, slopeLen)),
          glowMat
        );
        rail.position.set(side * (hw - 0.12), h * 0.5 + 0.12, 0);
        rail.rotation.x = -slopeAngle;
        group.add(rail);
      }

      const barGeo = this.trackGeo(new THREE.BoxGeometry(r.width * 0.28, 0.07, 0.24));
      for (const frac of [0.28, 0.54, 0.8]) {
        const lz = THREE.MathUtils.lerp(-hl, hl, frac);
        const ly = frac * h + 0.05;
        for (const side of [-1, 1]) {
          const bar = new THREE.Mesh(barGeo, glowMat);
          bar.position.set(side * (r.width * 0.11), ly, lz);
          bar.rotation.order = 'XYZ';
          bar.rotation.y = side * 0.55;
          bar.rotation.x = -slopeAngle;
          group.add(bar);
        }
      }

      const arrowDecal = new THREE.Mesh(
        this.trackGeo(new THREE.PlaneGeometry(r.width * 0.85, 3.6)),
        arrowMat
      );
      arrowDecal.rotation.order = 'YXZ';
      arrowDecal.rotation.x = -Math.PI / 2;
      arrowDecal.rotation.z = Math.PI;
      arrowDecal.position.set(0, 0.04, -hl - 2.2);
      arrowDecal.userData.skipAO = true;
      group.add(arrowDecal);

      this.root.add(group);
    }
  }

  private isPosClearForProp(x: number, z: number, minPad = 5.0): boolean {
    if (Math.hypot(x - EXPLORE_FOUNTAIN_POS.x, z - EXPLORE_FOUNTAIN_POS.z) < 16.5) return false;
    if (Math.hypot(x - EXPLORE_MORPH_PAD_POS.x, z - EXPLORE_MORPH_PAD_POS.z) < 9.5) return false;
    if (Math.hypot(x, z - 56) < 8.5) return false;

    const r = Math.hypot(x, z);
    if (r > 46.5 && r < 61.5) return false;
    if (r < 64 && (Math.abs(x) < 5.6 || Math.abs(z) < 5.6)) return false;
    if (r > 84.5) return false;

    const brook = distToBrookCenterline(x, z);
    if (brook.dist < brook.halfW + 3.2) return false;

    const canyon = distToNwCanyon(x, z);
    if (canyon.dist < NW_CANYON.halfW + 2.4) return false;

    if (Math.hypot(x - WATERFALL_CLIFF.x, z - WATERFALL_CLIFF.z) < 9.0) return false;
    if (Math.hypot(x - WATERFALL_POOL.x, z - WATERFALL_POOL.z) < 8.5) return false;

    for (const npc of EXPLORE_NPCS) {
      if (Math.hypot(x - npc.worldX, z - npc.worldZ) < minPad + 1.5) return false;
    }
    for (const chest of EXPLORE_CHEST_SPOTS) {
      if (Math.hypot(x - chest.worldX, z - chest.worldZ) < minPad) return false;
    }
    for (const pad of RESOLVED_WEIGHT_PADS) {
      if (Math.hypot(x - pad.worldX, z - pad.worldZ) < pad.radius + 3.5) return false;
    }
    for (const bp of BOUNCE_PAD_SPOTS) {
      if (Math.hypot(x - bp.x, z - bp.z) < bp.radius + 3.0) return false;
    }
    for (const ramp of EXPLORE_RAMPS) {
      if (Math.hypot(x - ramp.x, z - ramp.z) < 8.5) return false;
    }
    return true;
  }

  // =========================================================================
  // Bespoke 3D District Landmarks & Quest-Transformable Structures
  // =========================================================================

  private buildBiomeLandmarks(): void {
    const stoneMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.62 })
    );
    const goldMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FFD54F',
        emissive: '#FFAB00',
        emissiveIntensity: 0.35,
        roughness: 0.25,
        metalness: 0.45,
      })
    );
    const whiteMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.24 })
    );
    const redMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#E53935', roughness: 0.26 })
    );

    // -----------------------------------------------------------------------
    // 1. Twelve's Rectangle Conservatory (Glass & Gold Archway + Array Pillars)
    // -----------------------------------------------------------------------
    const consX = 0;
    const consZ = -68;
    const consGroup = new THREE.Group();
    consGroup.position.set(consX, this.sampleBaseGroundHeight(consX, consZ), consZ);

    const glassMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#B2EBF2',
        emissive: '#29B6F6',
        emissiveIntensity: 0.18,
        transparent: true,
        opacity: 0.46,
        roughness: 0.12,
        metalness: 0.15,
        side: THREE.DoubleSide,
      })
    );
    const conservatorySpan = 10.6;
    const archGlass = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(5.6, 0.95, 8, 28, Math.PI)),
      glassMat
    );
    archGlass.position.y = 1.6;
    consGroup.add(archGlass);

    // Gold structural conservatory ribs & 3x4 mullion bars
    for (const rOffset of [4.65, 5.6, 6.55]) {
      const rib = new THREE.Mesh(
        this.trackGeo(new THREE.TorusGeometry(rOffset, 0.16, 8, 32, Math.PI)),
        goldMat
      );
      rib.position.y = 1.6;
      consGroup.add(rib);
    }
    const pillarBaseGeo = this.trackGeo(new THREE.BoxGeometry(1.4, 2.2, 1.4));
    for (const side of [-1, 1]) {
      const plinth = new THREE.Mesh(pillarBaseGeo, stoneMat);
      plinth.position.set(side * (conservatorySpan * 0.5 + 0.3), 1.1, 0);
      plinth.castShadow = true;
      consGroup.add(plinth);
    }

    // 12-color Conservatory Crest Toppers + Transformable Blossoms
    const blossomCols = ['#FF7043', '#FFD54F', '#66BB6A', '#29B6F6', '#AB47BC', '#EC407A'];
    const blossomGeo = this.trackGeo(new THREE.OctahedronGeometry(0.42, 0));
    for (let i = 0; i < 5; i++) {
      const ang = (i / 4) * Math.PI * 0.72 + Math.PI * 0.14;
      const bMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#FFFDE7',
          emissive: blossomCols[i % blossomCols.length],
          emissiveIntensity: 0.4,
          roughness: 0.2,
        })
      );
      const bl = new THREE.Mesh(blossomGeo, bMat);
      bl.position.set(Math.cos(ang) * 6.8, 1.6 + Math.sin(ang) * 6.8, 0);
      bl.scale.setScalar(0.35);
      consGroup.add(bl);
      this.twelveBlossoms.push(bl);
    }
    this.root.add(consGroup);
    this.colliders.push({ x: consX - 5.6, z: consZ, radius: 1.45, kind: 'landmark' });
    this.colliders.push({ x: consX + 5.6, z: consZ, radius: 1.45, kind: 'landmark' });

    // 6 Luminous Array Pillars flanking Rectangle Gardens (3 left, 3 right = 2x3 array)
    this.twelvePillarMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FFF8E1',
        emissive: '#FFB300',
        emissiveIntensity: 0.25,
        roughness: 0.24,
        metalness: 0.45,
      })
    );
    const arrayBaseGeo = this.trackGeo(new THREE.BoxGeometry(1.25, 0.55, 1.25));
    const arrayShaftGeo = this.trackGeo(new THREE.BoxGeometry(0.75, 2.4, 0.75));
    const arrayTopperGeo = this.trackGeo(new RoundedBoxGeometry(0.92, 0.92, 0.92, 2, 0.12));
    for (const sx of [-6.0, 6.0]) {
      for (const pz of [-63.5, -69.5, -75.5]) {
        const gY = this.sampleBaseGroundHeight(sx, pz);
        const pGroup = new THREE.Group();
        pGroup.position.set(sx, gY, pz);

        const base = new THREE.Mesh(arrayBaseGeo, stoneMat);
        base.position.y = 0.27;
        base.receiveShadow = true;
        pGroup.add(base);

        const shaft = new THREE.Mesh(arrayShaftGeo, this.twelvePillarMat);
        shaft.position.y = 0.35; // rises up +1.6m on transform!
        shaft.castShadow = true;
        pGroup.add(shaft);

        const topper = new THREE.Mesh(arrayTopperGeo, this.twelvePillarMat);
        topper.position.y = 1.75;
        pGroup.add(topper);

        this.root.add(pGroup);
        this.twelvePillars.push({ shaft, topper, baseY: 0.35, targetLift: 1.55 });
        this.colliders.push({ x: sx, z: pz, radius: 0.95, kind: 'landmark' });
      }
    }

    // -----------------------------------------------------------------------
    // 2. Seven's Rainbow Tower & Overlook Arch + Driveable Rainbow Sky Bridge
    // -----------------------------------------------------------------------
    const rbX = -56;
    const rbZ = -74;
    const rbGroup = new THREE.Group();
    rbGroup.position.set(rbX, this.sampleBaseGroundHeight(rbX, rbZ), rbZ);
    rbGroup.lookAt(0, rbGroup.position.y, 0);

    const rainbowClone = !isSoftwareGpuDetected()
      ? AssetLibrary.getModelClone('rainbow_arch_prop', undefined, {
          castShadow: false,
          receiveShadow: true,
        })
      : null;
    if (rainbowClone) {
      rainbowClone.scale.setScalar(1.8);
      rbGroup.add(rainbowClone);
    } else {
      const rbCols = ['#FF4B4B', '#FF9626', '#FFE135', '#4CD964', '#32B5FF', '#5C6BC0', '#AB47BC'];
      for (let i = 0; i < rbCols.length; i++) {
        const bandMat = this.trackMat(
          new THREE.MeshStandardMaterial({
            color: rbCols[i],
            emissive: rbCols[i],
            emissiveIntensity: 0.28,
            roughness: 0.24,
          })
        );
        const band = new THREE.Mesh(
          this.trackGeo(new THREE.TorusGeometry(4.4 + i * 0.36, 0.2, 8, 28, Math.PI)),
          bandMat
        );
        band.position.y = 0.4;
        rbGroup.add(band);
      }
    }
    this.root.add(rbGroup);

    // Seven's Tall Rainbow Prism Spire at (-62, -70)
    const towX = -62;
    const towZ = -70;
    const towGroup = new THREE.Group();
    towGroup.position.set(towX, this.sampleBaseGroundHeight(towX, towZ), towZ);
    const towPlinth = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(2.6, 3.0, 0.6, 8)),
      stoneMat
    );
    towPlinth.position.y = 0.3;
    towPlinth.castShadow = true;
    towPlinth.receiveShadow = true;
    towGroup.add(towPlinth);

    const prismCols = ['#E53935', '#FB8C00', '#FDD835', '#43A047', '#29B6F6', '#5C6BC0', '#AB47BC'];
    for (let i = 0; i < 7; i++) {
      const rBot = 2.0 - i * 0.18;
      const rTop = 1.85 - i * 0.18;
      const segMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: prismCols[i],
          emissive: prismCols[i],
          emissiveIntensity: 0.32,
          roughness: 0.22,
        })
      );
      const tier = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(rTop, rBot, 1.15, 7)),
        segMat
      );
      tier.position.y = 1.15 + i * 1.15;
      tier.castShadow = true;
      towGroup.add(tier);
    }
    const crownPrism = new THREE.Mesh(
      this.trackGeo(new THREE.OctahedronGeometry(0.95, 0)),
      goldMat
    );
    crownPrism.position.y = 9.75;
    crownPrism.scale.set(0.9, 1.5, 0.9);
    towGroup.add(crownPrism);
    this.root.add(towGroup);
    this.colliders.push({ x: towX, z: towZ, radius: 2.9, kind: 'landmark' });

    // Seven's Quest-Transformable Driveable Rainbow Sky Bridge over NW Canyon
    const sevenBridgeGroup = new THREE.Group();
    sevenBridgeGroup.position.set(RAINBOW_BRIDGE.cx, 0, RAINBOW_BRIDGE.cz);
    sevenBridgeGroup.rotation.y = Math.atan2(RAINBOW_BRIDGE.fx, RAINBOW_BRIDGE.fz);
    sevenBridgeGroup.visible = false;

    const fullLen = RAINBOW_BRIDGE.halfLen * 2;
    const rbSegs = 20;
    const stripeW = (RAINBOW_BRIDGE.halfWid * 2) / 7;
    for (let s = 0; s < 7; s++) {
      const sx = (s - 3) * stripeW;
      const sMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: prismCols[s],
          emissive: prismCols[s],
          emissiveIntensity: 0.45,
          roughness: 0.24,
        })
      );
      const bPos: number[] = [];
      const bIdx: number[] = [];
      for (let k = 0; k <= rbSegs; k++) {
        const u = k / rbSegs;
        const lz = (u - 0.5) * fullLen;
        const ly = Math.sin(u * Math.PI) * RAINBOW_BRIDGE.archH + 0.05;
        bPos.push(sx - stripeW * 0.5, ly, lz);
        bPos.push(sx + stripeW * 0.5, ly, lz);
        bPos.push(sx - stripeW * 0.5, ly - 0.35, lz);
        bPos.push(sx + stripeW * 0.5, ly - 0.35, lz);
        if (k < rbSegs) {
          const base = k * 4;
          const next = (k + 1) * 4;
          // Top face
          bIdx.push(base, next, base + 1, base + 1, next, next + 1);
          // Bottom face
          bIdx.push(base + 2, base + 3, next + 2, base + 3, next + 3, next + 2);
        }
      }
      const sGeo = this.trackGeo(new THREE.BufferGeometry());
      sGeo.setAttribute('position', new THREE.Float32BufferAttribute(bPos, 3));
      sGeo.setIndex(bIdx);
      sGeo.computeVertexNormals();
      const bandMesh = new THREE.Mesh(sGeo, sMat);
      bandMesh.receiveShadow = true;
      bandMesh.castShadow = true;
      bandMesh.scale.set(1, 1, 0.01);
      sevenBridgeGroup.add(bandMesh);
      this.sevenBridgeBands.push(bandMesh);
    }
    this.root.add(sevenBridgeGroup);
    this.sevenBridgeGroup = sevenBridgeGroup;

    // -----------------------------------------------------------------------
    // 3. Six's Dice Pavilion (Columned Purple Gazebo UNDER Huge 6-Pip Die)
    // -----------------------------------------------------------------------
    const diceX = 62;
    const diceZ = -38;
    const diceStage = new THREE.Group();
    diceStage.position.set(diceX, this.sampleBaseGroundHeight(diceX, diceZ), diceZ);
    const stageMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#5E35B1', roughness: 0.35 })
    );
    const lightPurpleMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#B39DDB', roughness: 0.38 })
    );
    const stageBase = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(4.6, 5.2, 0.65, 8)),
      stageMat
    );
    stageBase.position.y = 0.32;
    stageBase.receiveShadow = true;
    stageBase.castShadow = true;
    diceStage.add(stageBase);

    const stageTrim = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(4.65, 0.14, 8, 32)),
      goldMat
    );
    stageTrim.rotation.x = Math.PI / 2;
    stageTrim.position.y = 0.66;
    diceStage.add(stageTrim);

    // 6 classical purple-white columns & golden canopy ring supporting gazebo roof
    const colGeo = this.trackGeo(new THREE.CylinderGeometry(0.32, 0.38, 3.6, 12));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const col = new THREE.Mesh(colGeo, lightPurpleMat);
      col.position.set(Math.cos(a) * 3.85, 2.4, Math.sin(a) * 3.85);
      col.castShadow = true;
      diceStage.add(col);
    }
    const cupolaRing = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(4.2, 4.45, 0.45, 6)),
      stageMat
    );
    cupolaRing.position.y = 4.35;
    cupolaRing.castShadow = true;
    diceStage.add(cupolaRing);

    const cupolaTrim = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(4.35, 0.13, 8, 24)),
      goldMat
    );
    cupolaTrim.rotation.x = Math.PI / 2;
    cupolaTrim.position.y = 4.58;
    diceStage.add(cupolaTrim);

    // Giant 6-pip rotating die poised gloriously above the Dice Pavilion gazebo
    const diceMats = [1, 2, 3, 4, 5, 6].map((pip) => {
      const tex = this.trackTex(createDiceFaceTexture(pip, '#7E57C2'));
      return this.trackMat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.22 }));
    });
    const dieGeo = this.trackGeo(new RoundedBoxGeometry(2.8, 2.8, 2.8, 2, 0.28));
    const dieMesh = new THREE.Mesh(dieGeo, diceMats);
    dieMesh.position.y = 6.7;
    dieMesh.rotation.set(0.35, 0.45, 0.2);
    dieMesh.castShadow = true;
    diceStage.add(dieMesh);
    this.diceStageDie = dieMesh;

    this.root.add(diceStage);
    this.colliders.push({ x: diceX, z: diceZ, radius: 4.8, kind: 'landmark' });

    // -----------------------------------------------------------------------
    // 4. Five's Starlight Concert Stage + 3 Musical Bounce Pads + Spotlights
    // -----------------------------------------------------------------------
    const ampX = -75;
    const ampZ = -18;
    const ampGroup = new THREE.Group();
    ampGroup.position.set(ampX, this.sampleBaseGroundHeight(ampX, ampZ), ampZ);
    ampGroup.lookAt(-60, ampGroup.position.y, -10);

    const indigoMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#1E3A8A',
        emissive: '#29B6F6',
        emissiveIntensity: 0.28,
        roughness: 0.28,
      })
    );
    const ampFloor = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(4.3, 4.7, 0.42, 24)),
      indigoMat
    );
    ampFloor.position.y = 0.21;
    ampFloor.receiveShadow = true;
    ampGroup.add(ampFloor);

    const stageNeonRim = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(4.35, 0.13, 8, 32)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#E0F7FA',
          emissive: '#00E5FF',
          emissiveIntensity: 1.5,
        })
      )
    );
    stageNeonRim.rotation.x = Math.PI / 2;
    stageNeonRim.position.y = 0.43;
    ampGroup.add(stageNeonRim);

    for (let tier = 0; tier < 3; tier++) {
      const r = 5.2 + tier * 1.45;
      const bench = new THREE.Mesh(
        this.trackGeo(
          new THREE.CylinderGeometry(
            r + 0.6,
            r + 0.6,
            0.55 + tier * 0.45,
            20,
            1,
            false,
            Math.PI * 0.55,
            Math.PI * 0.9
          )
        ),
        stoneMat
      );
      bench.position.y = (0.55 + tier * 0.45) * 0.5;
      bench.castShadow = true;
      bench.receiveShadow = true;
      ampGroup.add(bench);
    }

    const starMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FFF59D',
        emissive: '#FFD600',
        emissiveIntensity: 1.7,
        roughness: 0.16,
      })
    );
    const starGeo = this.trackGeo(
      new THREE.ExtrudeGeometry(createStarShape(0.85, 0.38, 5), {
        depth: 0.2,
        bevelEnabled: true,
        bevelThickness: 0.04,
        bevelSize: 0.04,
        bevelSegments: 1,
      })
    );
    starGeo.center();

    // Twin truss columns + horizontal overhead lighting truss
    const trussGeo = this.trackGeo(new THREE.CylinderGeometry(0.32, 0.4, 5.2, 10));
    const spotBeamGeo = this.trackGeo(new THREE.ConeGeometry(2.1, 10.5, 16, 1, true));
    const spotColors = ['#00E5FF', '#FFD54F', '#EC407A', '#7C4DFF'];

    for (const side of [-1, 1]) {
      const col = new THREE.Mesh(trussGeo, stoneMat);
      col.position.set(side * 4.2, 2.6, -0.4);
      col.castShadow = true;
      ampGroup.add(col);

      const topper = new THREE.Mesh(starGeo, starMat);
      topper.position.set(side * 4.2, 5.7, -0.4);
      ampGroup.add(topper);
    }
    const crossTruss = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(8.8, 0.32, 0.32)),
      stoneMat
    );
    crossTruss.position.set(0, 5.05, -0.4);
    ampGroup.add(crossTruss);

    // 4 Quest-activated sweeping Stage Spotlight Beams
    for (let i = 0; i < 4; i++) {
      const beamMat = this.trackMat(
        new THREE.MeshBasicMaterial({
          color: spotColors[i],
          transparent: true,
          opacity: 0.24,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      const beam = new THREE.Mesh(spotBeamGeo, beamMat);
      beam.position.set((i - 1.5) * 2.1, 2.2, 1.8);
      beam.rotation.x = 0.45;
      beam.visible = false;
      beam.userData.skipAO = true;
      ampGroup.add(beam);
      this.fiveSpotBeams.push(beam);
    }

    this.root.add(ampGroup);
    this.colliders.push({ x: ampX - 1.5, z: ampZ, radius: 4.5, kind: 'landmark' });

    // 3 Glowing Star Musical Bounce Pads around Starlight Stage
    const bpStarGeo = this.trackGeo(
      new THREE.ExtrudeGeometry(createStarShape(1.65, 0.82, 5), {
        depth: 0.16,
        bevelEnabled: true,
        bevelThickness: 0.04,
        bevelSize: 0.04,
        bevelSegments: 1,
      })
    );
    bpStarGeo.center();
    bpStarGeo.rotateX(-Math.PI / 2);
    const bpRimGeo = this.trackGeo(new THREE.CylinderGeometry(2.15, 2.35, 0.2, 20));
    const bpRingGeo = this.trackGeo(new THREE.TorusGeometry(1.9, 0.08, 8, 28));
    const noteTex = this.createMusicNoteTexture();
    const noteMat = this.trackMat(
      new THREE.SpriteMaterial({ map: noteTex, transparent: true, depthWrite: false })
    );

    for (let i = 0; i < BOUNCE_PAD_SPOTS.length; i++) {
      const spot = BOUNCE_PAD_SPOTS[i];
      const gy = this.sampleBaseGroundHeight(spot.x, spot.z);
      const bpGroup = new THREE.Group();
      bpGroup.position.set(spot.x, gy, spot.z);

      const rim = new THREE.Mesh(bpRimGeo, indigoMat);
      rim.position.y = 0.1;
      rim.receiveShadow = true;
      bpGroup.add(rim);

      const starPadMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#29B6F6',
          emissive: '#0288D1',
          emissiveIntensity: 0.35,
          roughness: 0.2,
        })
      );
      const starPad = new THREE.Mesh(bpStarGeo, starPadMat);
      starPad.position.y = 0.24;
      bpGroup.add(starPad);

      const pulseRing = new THREE.Mesh(bpRingGeo, starMat);
      pulseRing.rotation.x = Math.PI / 2;
      pulseRing.position.y = 0.32;
      pulseRing.visible = false;
      pulseRing.userData.skipAO = true;
      bpGroup.add(pulseRing);

      const noteSprite = new THREE.Sprite(noteMat);
      noteSprite.position.set(0, 1.35, 0);
      noteSprite.scale.set(0.85, 0.85, 1);
      noteSprite.visible = false;
      noteSprite.userData.skipAO = true;
      bpGroup.add(noteSprite);

      this.root.add(bpGroup);
      this.bouncePads.push({
        x: spot.x,
        z: spot.z,
        radius: spot.radius,
        group: bpGroup,
        starPad,
        starMat: starPadMat,
        pulseRing,
        noteSprite,
        reboundTimer: 0,
        phase: i * 1.1,
      });
    }

    // -----------------------------------------------------------------------
    // 5. Ten's Rocket Launch Pad & Steel Lattice Gantry + Launchable 3D Rocket
    // -----------------------------------------------------------------------
    const rockX = 58;
    const rockZ = -74;
    const rocketPadGroup = new THREE.Group();
    rocketPadGroup.position.set(rockX, this.sampleBaseGroundHeight(rockX, rockZ), rockZ);

    const blastPadMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#37474F', roughness: 0.55 })
    );
    const padBase = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(4.6, 5.2, 0.34, 8)),
      blastPadMat
    );
    padBase.position.y = 0.17;
    padBase.receiveShadow = true;
    rocketPadGroup.add(padBase);

    // Steel Gantry Tower beside Rocket
    const gantryMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#CFD8DC', roughness: 0.42, metalness: 0.65 })
    );
    const gantryGroup = new THREE.Group();
    gantryGroup.position.set(-3.1, 0.3, -1.6);
    const legGeo = this.trackGeo(new THREE.CylinderGeometry(0.14, 0.18, 7.6, 8));
    for (const gx of [-0.85, 0.85]) {
      for (const gz of [-0.85, 0.85]) {
        const leg = new THREE.Mesh(legGeo, gantryMat);
        leg.position.set(gx, 3.8, gz);
        leg.castShadow = true;
        gantryGroup.add(leg);
      }
    }
    const platGeo = this.trackGeo(new THREE.BoxGeometry(2.1, 0.16, 2.1));
    for (const py of [2.2, 4.4, 6.6]) {
      const plat = new THREE.Mesh(platGeo, redMat);
      plat.position.y = py;
      gantryGroup.add(plat);
    }
    // Service arm reaching toward rocket
    const armBeam = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(2.4, 0.22, 0.6)),
      redMat
    );
    armBeam.position.set(1.5, 4.6, 0.7);
    armBeam.rotation.y = -0.35;
    gantryGroup.add(armBeam);
    const gantryBeacon = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.28, 10, 8)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#FF5252',
          emissive: '#FF1744',
          emissiveIntensity: 1.9,
        })
      )
    );
    gantryBeacon.position.y = 7.9;
    gantryGroup.add(gantryBeacon);
    rocketPadGroup.add(gantryGroup);

    // Launchable 3D Rocket Body Group
    const rocketBody = new THREE.Group();
    const flameMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FFF59D',
        emissive: '#FF6D00',
        emissiveIntensity: 1.9,
      })
    );

    const bodyLower = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(1.15, 1.35, 3.4, 18)),
      whiteMat
    );
    bodyLower.position.y = 2.6;
    bodyLower.castShadow = true;
    rocketBody.add(bodyLower);

    const bodyBand = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(1.18, 1.18, 0.7, 18)),
      redMat
    );
    bodyBand.position.y = 3.2;
    rocketBody.add(bodyBand);

    const noseCone = new THREE.Mesh(
      this.trackGeo(new THREE.ConeGeometry(1.16, 2.2, 18)),
      redMat
    );
    noseCone.position.y = 5.4;
    noseCone.castShadow = true;
    rocketBody.add(noseCone);

    const thruster = new THREE.Mesh(
      this.trackGeo(new THREE.ConeGeometry(0.95, 1.8, 14)),
      flameMat
    );
    thruster.rotation.x = Math.PI;
    thruster.position.y = 0.55;
    thruster.scale.set(0.75, 0.45, 0.75);
    rocketBody.add(thruster);
    this.tenRocketFlame = thruster;

    const finGeo = this.trackGeo(new THREE.BoxGeometry(0.18, 1.6, 1.2));
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2;
      const fin = new THREE.Mesh(finGeo, redMat);
      fin.position.set(Math.cos(ang) * 1.4, 1.75, Math.sin(ang) * 1.4);
      fin.rotation.y = -ang;
      fin.castShadow = true;
      rocketBody.add(fin);
    }
    rocketPadGroup.add(rocketBody);
    this.tenRocketBodyGroup = rocketBody;

    // 8 Pre-allocated starburst rings for rocket launch celebration
    const burstGeo = this.trackGeo(new THREE.TorusGeometry(1.4, 0.14, 8, 24));
    for (let i = 0; i < 8; i++) {
      const bRing = new THREE.Mesh(burstGeo, flameMat);
      bRing.rotation.x = Math.PI / 2;
      bRing.position.y = 0.5;
      bRing.visible = false;
      bRing.userData.skipAO = true;
      rocketPadGroup.add(bRing);
      this.tenStarburstRings.push(bRing);
    }

    this.root.add(rocketPadGroup);
    this.colliders.push({ x: rockX - 3.1, z: rockZ - 1.6, radius: 1.7, kind: 'landmark' });
    this.tenRocketColliderIdx = this.colliders.length;
    this.colliders.push({ x: rockX, z: rockZ, radius: 2.3, kind: 'landmark' });

    // -----------------------------------------------------------------------
    // 6. Four's Crenellated Square Fort (at (68, 44) beside Four at (56, 36))
    //    + Quest-unlocked Cube-by-Cube Square Stone Bridge at (61.5, 30.5)
    // -----------------------------------------------------------------------
    const fortX = 68;
    const fortZ = 44;
    const fortGroup = new THREE.Group();
    fortGroup.position.set(fortX, this.sampleBaseGroundHeight(fortX, fortZ), fortZ);
    fortGroup.lookAt(56, fortGroup.position.y, 36);

    const greenMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#43A047', roughness: 0.34 })
    );
    const fortPlinth = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(8.6, 0.5, 8.6)),
      stoneMat
    );
    fortPlinth.position.y = 0.25;
    fortPlinth.receiveShadow = true;
    fortGroup.add(fortPlinth);

    const keepBody = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(5.8, 3.8, 5.8)),
      stoneMat
    );
    keepBody.position.y = 2.4;
    keepBody.castShadow = true;
    keepBody.receiveShadow = true;
    fortGroup.add(keepBody);

    const fortBand = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(6.05, 0.55, 6.05)),
      greenMat
    );
    fortBand.position.y = 4.25;
    fortGroup.add(fortBand);

    // Corner square turrets & crenellations
    const turretGeo = this.trackGeo(new THREE.BoxGeometry(1.6, 5.2, 1.6));
    const merlonGeo = this.trackGeo(new THREE.BoxGeometry(0.65, 0.65, 0.65));
    for (const sx of [-2.8, 2.8]) {
      for (const sz of [-2.8, 2.8]) {
        const turret = new THREE.Mesh(turretGeo, stoneMat);
        turret.position.set(sx, 2.85, sz);
        turret.castShadow = true;
        fortGroup.add(turret);

        const cap = new THREE.Mesh(merlonGeo, greenMat);
        cap.position.set(sx, 5.75, sz);
        cap.scale.set(1.9, 0.7, 1.9);
        fortGroup.add(cap);
      }
    }
    // Wall merlons along perimeter
    for (const side of [-1, 1]) {
      for (const offset of [-1.2, 0, 1.2]) {
        const m1 = new THREE.Mesh(merlonGeo, greenMat);
        m1.position.set(offset, 4.78, side * 2.75);
        fortGroup.add(m1);
        const m2 = new THREE.Mesh(merlonGeo, greenMat);
        m2.position.set(side * 2.75, 4.78, offset);
        fortGroup.add(m2);
      }
    }
    // Central square flag spire
    const pole = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 2.6, 8)),
      goldMat
    );
    pole.position.y = 5.6;
    fortGroup.add(pole);
    const squareFlag = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.1, 1.1, 0.12)),
      greenMat
    );
    squareFlag.position.set(0.6, 6.3, 0);
    fortGroup.add(squareFlag);

    this.root.add(fortGroup);
    this.colliders.push({ x: fortX, z: fortZ, radius: 4.7, kind: 'landmark' });

    // Four's Quest-Transformable Cube-by-Cube Stone Bridge across Sparkle Brook
    const fourBridgeGroup = new THREE.Group();
    fourBridgeGroup.position.set(FOUR_BRIDGE.cx, 0, FOUR_BRIDGE.cz);
    fourBridgeGroup.rotation.y = Math.atan2(FOUR_BRIDGE.fx, FOUR_BRIDGE.fz);
    fourBridgeGroup.visible = false;

    const cubeGeo = this.trackGeo(new RoundedBoxGeometry(1.38, 0.55, 1.38, 2, 0.08));
    const parapetGeo = this.trackGeo(new RoundedBoxGeometry(0.55, 0.55, 1.32, 2, 0.08));
    const bridgeLen = FOUR_BRIDGE.halfLen * 2;
    const rowsAlong = 8;
    const colsAcross = 3;
    let cubeIndex = 0;
    const totalBridgeCubes = rowsAlong * colsAcross + rowsAlong * 2;

    for (let r = 0; r < rowsAlong; r++) {
      const u = (r + 0.5) / rowsAlong;
      const lz = (u - 0.5) * bridgeLen;
      const ly = Math.sin(u * Math.PI) * FOUR_BRIDGE.archH;
      const slope = Math.cos(u * Math.PI) * ((Math.PI * FOUR_BRIDGE.archH) / bridgeLen);
      const tiltX = -Math.atan(slope);

      for (let c = 0; c < colsAcross; c++) {
        const lx = (c - 1) * 1.45;
        const cMesh = new THREE.Mesh(cubeGeo, (r + c) % 2 === 0 ? stoneMat : greenMat);
        cMesh.position.set(lx, ly - 0.22, lz);
        cMesh.rotation.x = tiltX;
        cMesh.castShadow = true;
        cMesh.receiveShadow = true;
        cMesh.scale.setScalar(0.001);
        fourBridgeGroup.add(cMesh);
        this.fourBridgeCubes.push({
          mesh: cMesh,
          targetY: ly - 0.22,
          delayFrac: cubeIndex++ / totalBridgeCubes,
        });
      }

      for (const side of [-1, 1]) {
        const pMesh = new THREE.Mesh(parapetGeo, r % 2 === 0 ? greenMat : stoneMat);
        pMesh.position.set(side * 2.45, ly + 0.26, lz);
        pMesh.rotation.x = tiltX;
        pMesh.castShadow = true;
        pMesh.scale.setScalar(0.001);
        fourBridgeGroup.add(pMesh);
        this.fourBridgeCubes.push({
          mesh: pMesh,
          targetY: ly + 0.26,
          delayFrac: cubeIndex++ / totalBridgeCubes,
        });
      }
    }
    this.root.add(fourBridgeGroup);
    this.fourBridgeGroup = fourBridgeGroup;

    // -----------------------------------------------------------------------
    // 7. Three's Big Top Tent (at (-58, 60) near Three at (-46, 52))
    //    + Quest-unlocked Pennant Garlands & Spinning Aerial Rings
    // -----------------------------------------------------------------------
    const tentX = -58;
    const tentZ = 60;
    const tentGroup = new THREE.Group();
    tentGroup.position.set(tentX, this.sampleBaseGroundHeight(tentX, tentZ), tentZ);
    tentGroup.lookAt(-46, tentGroup.position.y, 52);

    const tentTex = this.createCircusTentTexture();
    const tentMat = this.trackMat(
      new THREE.MeshStandardMaterial({ map: tentTex, roughness: 0.45 })
    );
    const yellowMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#FDD835', roughness: 0.28 })
    );

    const tentBase = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(5.2, 5.5, 2.2, 24)),
      tentMat
    );
    tentBase.position.y = 1.1;
    tentBase.castShadow = true;
    tentBase.receiveShadow = true;
    tentGroup.add(tentBase);

    const tentCone = new THREE.Mesh(
      this.trackGeo(new THREE.ConeGeometry(6.1, 4.8, 24)),
      tentMat
    );
    tentCone.position.y = 4.55;
    tentCone.castShadow = true;
    tentGroup.add(tentCone);

    const tentApex = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.45, 12, 10)),
      goldMat
    );
    tentApex.position.y = 7.05;
    tentGroup.add(tentApex);

    const flagPole = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.07, 0.09, 1.8, 8)),
      goldMat
    );
    flagPole.position.y = 7.8;
    tentGroup.add(flagPole);

    const tentFlag = new THREE.Mesh(
      this.trackGeo(new THREE.ConeGeometry(0.48, 1.1, 4)),
      redMat
    );
    tentFlag.rotation.z = -Math.PI / 2;
    tentFlag.position.set(0.55, 8.35, 0);
    tentGroup.add(tentFlag);

    this.root.add(tentGroup);
    this.colliders.push({ x: tentX, z: tentZ, radius: 5.5, kind: 'landmark' });

    // Three's Quest-Transformable Pennant Garlands & Aerial Juggling Rings
    const threeGarlandsGroup = new THREE.Group();
    threeGarlandsGroup.position.set(tentX, this.sampleBaseGroundHeight(tentX, tentZ), tentZ);
    threeGarlandsGroup.visible = false;

    const pennantGeo = this.trackGeo(new THREE.ConeGeometry(0.32, 0.65, 3));
    const garlandCols = [redMat, yellowMat, this.trackMat(new THREE.MeshStandardMaterial({ color: '#29B6F6', roughness: 0.3 }))];
    const poleOffsets: Array<[number, number]> = [
      [11, -3],
      [6, -12],
      [-9, -8],
    ];
    const poleGeo = this.trackGeo(new THREE.CylinderGeometry(0.14, 0.18, 4.6, 8));
    for (let p = 0; p < poleOffsets.length; p++) {
      const [px, pz] = poleOffsets[p];
      const fPole = new THREE.Mesh(poleGeo, goldMat);
      fPole.position.set(px, 2.3, pz);
      fPole.castShadow = true;
      threeGarlandsGroup.add(fPole);

      for (let f = 1; f <= 7; f++) {
        const t = f / 8;
        const fx = px * t;
        const fz = pz * t;
        const fy = THREE.MathUtils.lerp(6.8, 4.4, t) - Math.sin(t * Math.PI) * 1.15;
        const flag = new THREE.Mesh(pennantGeo, garlandCols[(p + f) % garlandCols.length]);
        flag.position.set(fx, fy, fz);
        flag.rotation.x = Math.PI;
        threeGarlandsGroup.add(flag);
      }
    }
    threeGarlandsGroup.scale.setScalar(0.01);
    this.root.add(threeGarlandsGroup);
    this.threeGarlandsGroup = threeGarlandsGroup;

    // 3 Spinning Aerial Juggling Rings above Juggling Plaza (-46, 52)
    const aerialGeo = this.trackGeo(new THREE.TorusGeometry(1.65, 0.14, 10, 28));
    const aerialRingCols = ['#FF5252', '#FFD54F', '#29B6F6'];
    for (let i = 0; i < 3; i++) {
      const aMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: aerialRingCols[i],
          emissive: aerialRingCols[i],
          emissiveIntensity: 0.85,
          roughness: 0.2,
        })
      );
      const aRing = new THREE.Mesh(aerialGeo, aMat);
      aRing.position.set(-46 + (i - 1) * 4.5, 6.2 + (i === 1 ? 1.4 : 0), 52 + (i - 1) * 2.2);
      aRing.visible = false;
      this.root.add(aRing);
      this.threeAerialRings.push(aRing);
    }

    // -----------------------------------------------------------------------
    // 8. Golden Sun Beach Pier (South-West shore at (-42, 82))
    // -----------------------------------------------------------------------
    const pierX = -42;
    const pierZ = 82;
    const pierGroup = new THREE.Group();
    pierGroup.position.set(pierX, -0.35, pierZ);
    pierGroup.rotation.y = Math.atan2(pierX, pierZ);

    const woodMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#A96B31', roughness: 0.65 })
    );
    const pierDeck = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(4.4, 0.3, 18.0)),
      woodMat
    );
    pierDeck.position.set(0, 0.7, 7.5);
    pierDeck.castShadow = true;
    pierDeck.receiveShadow = true;
    pierGroup.add(pierDeck);

    const postPilingGeo = this.trackGeo(new THREE.CylinderGeometry(0.24, 0.28, 3.0, 8));
    for (const px of [-1.9, 1.9]) {
      for (const pz of [1.0, 6.5, 12.0, 16.0]) {
        const piling = new THREE.Mesh(postPilingGeo, woodMat);
        piling.position.set(px, -0.3, pz);
        pierGroup.add(piling);
      }
    }
    this.root.add(pierGroup);
  }

  // =========================================================================
  // Trees, Flower Beds & Swaying Instanced Grass Tufts
  // =========================================================================

  private buildTreesAndFlowers(): void {
    const rand = mulberry32(4042);

    this.treePlacements.length = 0;
    const candidates = 220;
    for (let i = 0; i < candidates && this.treePlacements.length < 76; i++) {
      const ang = rand() * Math.PI * 2;
      const rad = 18.5 + rand() * 64.0;
      const x = Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad;
      if (!this.isPosClearForProp(x, z, 5.2)) continue;
      if (Math.hypot(x - 62, z + 38) < 9.0) continue; // Dice Pavilion
      if (Math.hypot(x + 75, z + 18) < 10.0) continue; // Starlight Stage
      if (Math.hypot(x - 58, z + 74) < 9.5) continue; // Rocket Launchpad
      if (Math.hypot(x - 68, z - 44) < 9.5) continue; // Square Fort
      if (Math.hypot(x + 58, z - 60) < 10.5) continue; // Three's Big Top
      if (Math.hypot(x, z + 68) < 10.5) continue; // Rectangle Conservatory
      if (Math.hypot(x + 56, z + 74) < 9.0) continue; // Rainbow Arch
      if (Math.hypot(x + 62, z + 70) < 8.0) continue; // Rainbow Tower

      let tooClose = false;
      for (let j = 0; j < this.treePlacements.length; j++) {
        const tp = this.treePlacements[j];
        if (Math.hypot(x - tp.x, z - tp.z) < 6.4) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      const scale = 0.88 + rand() * 0.42;
      this.treePlacements.push({
        x,
        z,
        scale,
        rotY: rand() * Math.PI * 2,
        isOak: i % 2 === 0,
        colorIdx: i,
      });
      this.colliders.push({ x, z, radius: 1.05 * scale, kind: 'tree' });
    }

    this.treesGroup = new THREE.Group();
    this.root.add(this.treesGroup);
    this.populateTrees();

    // Numberblock-colored flower beds across meadows (also saves cluster centers for butterflies!)
    const flowerPalette = ['#FF5252', '#FB8C00', '#FDD835', '#43A047', '#29B6F6', '#7E57C2', '#EC407A'];
    const stemMatrices: THREE.Matrix4[] = [];
    const petalMatrices: THREE.Matrix4[] = [];
    const petalColors: THREE.Color[] = [];
    const flowerClusterCenters: Array<{ x: number; z: number }> = [];

    const stemObj = new THREE.Object3D();
    const petalObj = new THREE.Object3D();
    const dummyParent = new THREE.Object3D();

    let flowerClusters = 0;
    for (let i = 0; i < 180 && flowerClusters < 48; i++) {
      const ang = rand() * Math.PI * 2;
      const rad = 16.0 + rand() * 64.0;
      const cx = Math.cos(ang) * rad;
      const cz = Math.sin(ang) * rad;
      if (!this.isPosClearForProp(cx, cz, 3.6)) continue;

      flowerClusters++;
      flowerClusterCenters.push({ x: cx, z: cz });
      const bedColor = flowerPalette[i % flowerPalette.length];
      const count = 4 + (i % 4);
      for (let k = 0; k < count; k++) {
        const fx = cx + (rand() - 0.5) * 2.8;
        const fz = cz + (rand() - 0.5) * 2.8;
        const fy = this.sampleBaseGroundHeight(fx, fz);

        dummyParent.position.set(fx, fy, fz);
        dummyParent.rotation.set(0, rand() * Math.PI * 2, 0);
        dummyParent.scale.setScalar(0.85 + rand() * 0.35);
        dummyParent.updateMatrix();

        stemObj.position.set(0, 0.38, 0);
        stemObj.scale.set(0.08, 0.76, 0.08);
        stemObj.updateMatrix();
        stemMatrices.push(this.scratchMat4.multiplyMatrices(dummyParent.matrix, stemObj.matrix).clone());

        petalObj.position.set(0, 0.82, 0);
        petalObj.scale.set(0.32, 0.16, 0.32);
        petalObj.updateMatrix();
        petalMatrices.push(this.scratchMat4.multiplyMatrices(dummyParent.matrix, petalObj.matrix).clone());
        petalColors.push(new THREE.Color(k === 0 ? '#FFD54F' : bedColor));
      }
    }

    if (stemMatrices.length > 0) {
      const stemGeo = this.trackGeo(new THREE.CylinderGeometry(0.8, 1.0, 1.0, 6));
      const stemMat = this.trackMat(
        new THREE.MeshStandardMaterial({ color: '#388E3C', roughness: 0.7 })
      );
      const stemInst = new THREE.InstancedMesh(stemGeo, stemMat, stemMatrices.length);
      for (let i = 0; i < stemMatrices.length; i++) stemInst.setMatrixAt(i, stemMatrices[i]);
      stemInst.instanceMatrix.needsUpdate = true;
      this.root.add(stemInst);

      const petalGeo = this.trackGeo(new THREE.SphereGeometry(1.0, 8, 6));
      const petalMat = this.trackMat(
        new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.45 })
      );
      petalMat.onBeforeCompile = (shader) => {
        shader.uniforms.uWindTime = this.flowerWindUniform;
        shader.vertexShader = shader.vertexShader.replace(
          '#include <common>',
          `#include <common>\nuniform float uWindTime;`
        );
        shader.vertexShader = shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           transformed.x += sin(uWindTime * 2.4 + position.y * 2.0) * 0.08;`
        );
      };
      const petalInst = new THREE.InstancedMesh(petalGeo, petalMat, petalMatrices.length);
      for (let i = 0; i < petalMatrices.length; i++) {
        petalInst.setMatrixAt(i, petalMatrices[i]);
        petalInst.setColorAt(i, petalColors[i]);
      }
      petalInst.instanceMatrix.needsUpdate = true;
      if (petalInst.instanceColor) petalInst.instanceColor.needsUpdate = true;
      this.root.add(petalInst);
    }

    // Swaying Instanced Grass & Wildflower Tufts (240 on hardware GPU, 80 on SwiftShader)
    const grassCount = isSoftwareGpuDetected() ? 80 : 240;
    const grassGeo = this.createGrassTuftGeometry();
    const grassMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        roughness: 0.78,
        side: THREE.DoubleSide,
      })
    );
    grassMat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = this.flowerWindUniform;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `#include <common>\nuniform float uWindTime;`
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float wPhase = 0.0;
         #ifdef USE_INSTANCING
           wPhase = instanceMatrix[3][0] * 0.32 + instanceMatrix[3][2] * 0.27;
         #endif
         float tipFactor = clamp(position.y, 0.0, 1.0);
         transformed.x += sin(uWindTime * 2.3 + wPhase) * 0.16 * tipFactor;
         transformed.z += cos(uWindTime * 1.9 + wPhase * 1.1) * 0.10 * tipFactor;`
      );
    };

    const grassMatrices: THREE.Matrix4[] = [];
    const grassCols: THREE.Color[] = [];
    const grassPalette = ['#5CD456', '#7BE668', '#4BBF4D', '#99ED6B'];
    for (let i = 0; i < grassCount * 4 && grassMatrices.length < grassCount; i++) {
      const ang = rand() * Math.PI * 2;
      const rad = 16.0 + rand() * 67.0;
      const gx = Math.cos(ang) * rad;
      const gz = Math.sin(ang) * rad;
      if (!this.isPosClearForProp(gx, gz, 2.2)) continue;
      const gy = this.sampleBaseGroundHeight(gx, gz);
      this.scratchDummy.position.set(gx, gy, gz);
      this.scratchDummy.rotation.set(0, rand() * Math.PI * 2, 0);
      this.scratchDummy.scale.setScalar(0.8 + rand() * 0.55);
      this.scratchDummy.updateMatrix();
      grassMatrices.push(this.scratchDummy.matrix.clone());
      grassCols.push(new THREE.Color(grassPalette[i % grassPalette.length]));
    }

    if (grassMatrices.length > 0) {
      const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassMatrices.length);
      grassInst.castShadow = false;
      grassInst.receiveShadow = false;
      for (let i = 0; i < grassMatrices.length; i++) {
        grassInst.setMatrixAt(i, grassMatrices[i]);
        grassInst.setColorAt(i, grassCols[i]);
      }
      grassInst.instanceMatrix.needsUpdate = true;
      if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
      this.root.add(grassInst);
    }

    // 14 Fluttering 3D Butterflies orbiting flower clusters (10 on software GPU)
    const butterflyCount = isSoftwareGpuDetected() ? 10 : 14;
    const bodyGeo = this.trackGeo(new THREE.BoxGeometry(0.05, 0.05, 0.24));
    const bodyMat = this.trackMat(new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.5 }));
    const wingGeo = this.trackGeo(new THREE.PlaneGeometry(0.24, 0.2));
    wingGeo.translate(0.12, 0, 0);
    const wingPalette = ['#FF80AB', '#FFD54F', '#40C4FF', '#CE93D8', '#FFAB40', '#69F0AE'];
    const wingMats = wingPalette.map((col) =>
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 0.35,
          roughness: 0.3,
          side: THREE.DoubleSide,
        })
      )
    );

    for (let i = 0; i < butterflyCount; i++) {
      const cluster =
        flowerClusterCenters.length > 0
          ? flowerClusterCenters[(i * 3) % flowerClusterCenters.length]
          : { x: Math.cos(i * 1.1) * 26, z: Math.sin(i * 1.1) * 26 };
      const bGroup = new THREE.Group();
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      bGroup.add(body);

      const wMat = wingMats[i % wingMats.length];
      const leftWing = new THREE.Mesh(wingGeo, wMat);
      leftWing.rotation.x = -Math.PI / 2;
      bGroup.add(leftWing);

      const rightWing = new THREE.Mesh(wingGeo, wMat);
      rightWing.rotation.x = -Math.PI / 2;
      rightWing.scale.x = -1;
      bGroup.add(rightWing);

      const baseY = this.sampleBaseGroundHeight(cluster.x, cluster.z) + 1.35 + (i % 3) * 0.35;
      const angle = (i / butterflyCount) * Math.PI * 2;
      const rx = 1.6 + (i % 3) * 0.7;
      const rz = 1.4 + ((i + 1) % 3) * 0.7;

      bGroup.position.set(cluster.x + Math.cos(angle) * rx, baseY, cluster.z + Math.sin(angle) * rz);
      bGroup.userData.skipAO = true;
      this.root.add(bGroup);

      this.butterflies.push({
        group: bGroup,
        leftWing,
        rightWing,
        centerX: cluster.x,
        centerZ: cluster.z,
        baseY,
        rx,
        rz,
        angle,
        speed: 0.85 + (i % 4) * 0.22,
        phase: i * 1.37,
      });
    }
  }

  private createGrassTuftGeometry(): THREE.BufferGeometry {
    // 3 crossed tapered grass blades in one tiny BufferGeometry (18 tris total)
    const verts: number[] = [];
    const norms: number[] = [];
    const idxs: number[] = [];
    const blades = 3;
    for (let b = 0; b < blades; b++) {
      const ang = (b / blades) * Math.PI;
      const cx = Math.cos(ang);
      const cz = Math.sin(ang);
      const hw = 0.09;
      const h = 0.62 + (b % 2) * 0.14;
      const base = b * 5;

      verts.push(-cx * hw, 0, -cz * hw);
      verts.push(cx * hw, 0, cz * hw);
      verts.push(-cx * hw * 0.55 + cz * 0.05, h * 0.55, -cz * hw * 0.55 - cx * 0.05);
      verts.push(cx * hw * 0.55 + cz * 0.05, h * 0.55, cz * hw * 0.55 - cx * 0.05);
      verts.push(cz * 0.12, h, -cx * 0.12);

      for (let k = 0; k < 5; k++) norms.push(0, 1, 0);

      idxs.push(base, base + 1, base + 2);
      idxs.push(base + 1, base + 3, base + 2);
      idxs.push(base + 2, base + 3, base + 4);
    }

    const geo = this.trackGeo(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(norms, 3));
    geo.setIndex(idxs);
    return geo;
  }

  private populateTrees(): void {
    if (!this.treesGroup || this.treePlacements.length === 0) return;

    const oakTrunk = AssetLibrary.getExtractedSubGeometry('tree_oak', 'Trunk');
    const oakCanopy = AssetLibrary.getExtractedSubGeometry('tree_oak', 'Canopy');
    const pineTrunk = AssetLibrary.getExtractedSubGeometry('tree_pine', 'Trunk');
    const pineCanopy = AssetLibrary.getExtractedSubGeometry('tree_pine', 'Canopy');
    const useSculpted = Boolean(oakTrunk && oakCanopy && pineTrunk && pineCanopy);
    this.hasSculptedTrees = useSculpted;

    this.treesGroup.traverse((obj) => {
      if (obj instanceof THREE.InstancedMesh) {
        if (obj.geometry && !AssetLibrary.isSharedAsset(obj.geometry)) obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m && !AssetLibrary.isSharedAsset(m)) m.dispose();
        }
      }
    });
    this.treesGroup.clear();

    const trunkMat = new THREE.MeshStandardMaterial({ color: '#84563C', roughness: 0.74 });
    const palette = ['#43A047', '#58C152', '#2E8B3E', '#6FD956', '#FF7043', '#FDD835', '#29B6F6'];

    if (useSculpted && oakTrunk && oakCanopy && pineTrunk && pineCanopy) {
      const oakMatrices: THREE.Matrix4[] = [];
      const oakCols: THREE.Color[] = [];
      const pineMatrices: THREE.Matrix4[] = [];
      const pineCols: THREE.Color[] = [];

      for (const tp of this.treePlacements) {
        const y = this.sampleBaseGroundHeight(tp.x, tp.z);
        this.scratchDummy.position.set(tp.x, y, tp.z);
        this.scratchDummy.rotation.set(0, tp.rotY, 0);
        this.scratchDummy.scale.setScalar(tp.scale);
        this.scratchDummy.updateMatrix();
        if (tp.isOak) {
          oakMatrices.push(this.scratchDummy.matrix.clone());
          oakCols.push(new THREE.Color(palette[tp.colorIdx % palette.length]));
        } else {
          pineMatrices.push(this.scratchDummy.matrix.clone());
          pineCols.push(new THREE.Color(tp.colorIdx % 2 === 0 ? '#2E8B3E' : '#48B849'));
        }
      }

      const canopyMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.58 });
      const addBatch = (
        geo: THREE.BufferGeometry,
        mat: THREE.Material,
        mats: THREE.Matrix4[],
        cols: THREE.Color[] | null,
        castShadow: boolean
      ) => {
        if (mats.length === 0) return;
        const inst = new THREE.InstancedMesh(geo, mat, mats.length);
        inst.castShadow = castShadow;
        inst.receiveShadow = true;
        for (let i = 0; i < mats.length; i++) {
          inst.setMatrixAt(i, mats[i]);
          if (cols) inst.setColorAt(i, cols[i]);
        }
        inst.instanceMatrix.needsUpdate = true;
        if (cols && inst.instanceColor) inst.instanceColor.needsUpdate = true;
        this.treesGroup!.add(inst);
      };

      addBatch(oakTrunk, trunkMat, oakMatrices, null, false);
      addBatch(oakCanopy, canopyMat, oakMatrices, oakCols, true);
      addBatch(pineTrunk, trunkMat, pineMatrices, null, false);
      addBatch(pineCanopy, canopyMat, pineMatrices, pineCols, true);
      return;
    }

    const trunkMats: THREE.Matrix4[] = [];
    const canopyMats: THREE.Matrix4[] = [];
    const canopyCols: THREE.Color[] = [];
    const partObj = new THREE.Object3D();

    for (const tp of this.treePlacements) {
      const y = this.sampleBaseGroundHeight(tp.x, tp.z);
      this.scratchDummy.position.set(tp.x, y, tp.z);
      this.scratchDummy.rotation.set(0, tp.rotY, 0);
      this.scratchDummy.scale.setScalar(tp.scale);
      this.scratchDummy.updateMatrix();

      partObj.position.set(0, 1.5, 0);
      partObj.rotation.set(0, 0, 0);
      partObj.scale.set(0.38, 3.0, 0.38);
      partObj.updateMatrix();
      trunkMats.push(this.scratchMat4.multiplyMatrices(this.scratchDummy.matrix, partObj.matrix).clone());

      const col = new THREE.Color(
        tp.isOak ? palette[tp.colorIdx % palette.length] : tp.colorIdx % 2 === 0 ? '#2E8B3E' : '#48B849'
      );
      const puffs = tp.isOak
        ? [
            { x: 0, y: 3.7, z: 0, r: 1.55 },
            { x: -0.95, y: 3.3, z: 0.4, r: 1.05 },
            { x: 0.95, y: 3.35, z: -0.35, r: 1.1 },
            { x: 0.1, y: 4.7, z: 0.1, r: 1.05 },
          ]
        : [
            { x: 0, y: 2.6, z: 0, r: 1.65 },
            { x: 0, y: 3.75, z: 0, r: 1.25 },
            { x: 0, y: 4.75, z: 0, r: 0.88 },
          ];
      for (const p of puffs) {
        partObj.position.set(p.x, p.y, p.z);
        partObj.scale.setScalar(p.r);
        partObj.updateMatrix();
        canopyMats.push(
          this.scratchMat4.multiplyMatrices(this.scratchDummy.matrix, partObj.matrix).clone()
        );
        canopyCols.push(col);
      }
    }

    const trunkGeo = new THREE.CylinderGeometry(0.75, 1.1, 1.0, 8);
    const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, trunkMats.length);
    for (let i = 0; i < trunkMats.length; i++) trunkInst.setMatrixAt(i, trunkMats[i]);
    trunkInst.instanceMatrix.needsUpdate = true;
    this.treesGroup.add(trunkInst);

    const canopyGeo = new THREE.SphereGeometry(1.0, 10, 8);
    const canopyMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.58 });
    const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, canopyMats.length);
    canopyInst.castShadow = true;
    canopyInst.receiveShadow = true;
    for (let i = 0; i < canopyMats.length; i++) {
      canopyInst.setMatrixAt(i, canopyMats[i]);
      canopyInst.setColorAt(i, canopyCols[i]);
    }
    canopyInst.instanceMatrix.needsUpdate = true;
    if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
    this.treesGroup.add(canopyInst);
  }

  // =========================================================================
  // Drifting Cloud Shadow Decals & 28 Pooled Footprint Decals
  // =========================================================================

  private buildAmbientAtmosphere(): void {
    // 1. 6 Drifting Cloud Shadow Decals sliding gently across grass
    const cloudShadowTex = this.createCloudShadowTexture();
    const cloudShadowMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: cloudShadowTex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    const cloudGeo = this.trackGeo(new THREE.PlaneGeometry(1, 1));
    const rand = mulberry32(9912);
    for (let i = 0; i < 6; i++) {
      const cx = (rand() - 0.5) * 160;
      const cz = (rand() - 0.5) * 160;
      const sx = 20 + rand() * 14;
      const sz = 15 + rand() * 10;
      const mesh = new THREE.Mesh(cloudGeo, cloudShadowMat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.scale.set(sx, sz, 1);
      mesh.position.set(cx, this.sampleBaseGroundHeight(cx, cz) + 0.08, cz);
      mesh.userData.skipAO = true;
      this.root.add(mesh);

      this.cloudShadows.push({
        mesh,
        x: cx,
        z: cz,
        speedX: 1.45 + rand() * 0.9,
        speedZ: 0.35 + rand() * 0.45,
        scaleX: sx,
        scaleZ: sz,
      });
    }

    // 2. Pooled 28 Fading Oval Footprint Decals
    const fpTex = this.createFootprintTexture();
    const fpGeo = this.trackGeo(new THREE.PlaneGeometry(0.32, 0.48));
    for (let i = 0; i < 28; i++) {
      const mat = this.trackMat(
        new THREE.MeshBasicMaterial({
          map: fpTex,
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        })
      );
      const mesh = new THREE.Mesh(fpGeo, mat);
      mesh.visible = false;
      mesh.userData.skipAO = true;
      this.root.add(mesh);

      this.footprints.push({
        mesh,
        mat,
        age: 0,
        maxAge: 4.5,
        active: false,
      });
    }
  }

  private buildSkyBalloons(): void {
    const specs = [
      { col: '#E53935', angle: 0.5, rad: 78, y: 34, speed: 0.032 },
      { col: '#FDD835', angle: 1.8, rad: 88, y: 40, speed: 0.025 },
      { col: '#29B6F6', angle: 3.1, rad: 74, y: 36, speed: 0.029 },
      { col: '#43A047', angle: 4.5, rad: 92, y: 44, speed: 0.022 },
      { col: '#AB47BC', angle: 5.6, rad: 82, y: 38, speed: 0.027 },
    ];

    const lathePts = [
      new THREE.Vector2(0.01, -2.6),
      new THREE.Vector2(1.1, -1.9),
      new THREE.Vector2(2.3, 0.2),
      new THREE.Vector2(2.1, 1.9),
      new THREE.Vector2(0.9, 2.9),
      new THREE.Vector2(0.01, 3.0),
    ];
    const envGeo = this.trackGeo(new THREE.LatheGeometry(lathePts, 18));
    const basketGeo = this.trackGeo(new THREE.BoxGeometry(1.1, 0.9, 1.1));
    const basketMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#C68642', roughness: 0.85 })
    );

    specs.forEach((bs, idx) => {
      const grp = new THREE.Group();
      const glb = !isSoftwareGpuDetected()
        ? AssetLibrary.getModelClone('hot_air_balloon', undefined, {
            castShadow: false,
            receiveShadow: false,
          })
        : null;
      if (glb) {
        glb.scale.setScalar(1.6);
        grp.add(glb);
      } else {
        const envMat = this.trackMat(
          new THREE.MeshStandardMaterial({ color: bs.col, roughness: 0.35 })
        );
        const env = new THREE.Mesh(envGeo, envMat);
        env.position.y = 2.0;
        grp.add(env);

        const basket = new THREE.Mesh(basketGeo, basketMat);
        basket.position.y = -1.6;
        grp.add(basket);
      }
      grp.position.set(Math.cos(bs.angle) * bs.rad, bs.y, Math.sin(bs.angle) * bs.rad);
      grp.userData.skipAO = true;
      this.root.add(grp);
      this.balloons.push({
        group: grp,
        angle: bs.angle,
        radius: bs.rad,
        baseY: bs.y,
        speed: bs.speed,
        phase: idx * 1.3,
      });
    });
  }

  // =========================================================================
  // 8 Animated 3D Numberblock NPCs with Floating Quest Beacons
  // =========================================================================

  private buildNpcs(): void {
    const exclamationTex = this.createQuestExclamationTexture();
    const exclamationMat = this.trackMat(
      new THREE.SpriteMaterial({ map: exclamationTex, transparent: true, depthWrite: false })
    );
    const diamondGeo = this.trackGeo(new THREE.OctahedronGeometry(0.42, 0));
    const diamondMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FFFDE7',
        emissive: '#FFC107',
        emissiveIntensity: 1.8,
        roughness: 0.16,
      })
    );
    const starGeo = this.trackGeo(
      new THREE.ExtrudeGeometry(createStarShape(0.48, 0.22, 5), {
        depth: 0.14,
        bevelEnabled: true,
        bevelThickness: 0.03,
        bevelSize: 0.03,
        bevelSegments: 1,
      })
    );
    starGeo.center();
    const starMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#D1FAE5',
        emissive: '#10B981',
        emissiveIntensity: 1.85,
        roughness: 0.15,
      })
    );
    const shadowTex = this.trackTex(createContactShadowTexture());
    const shadowMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      })
    );
    const shadowGeo = this.trackGeo(new THREE.PlaneGeometry(2.6, 2.6));

    for (const spec of EXPLORE_NPCS) {
      const groundY = this.sampleBaseGroundHeight(spec.worldX, spec.worldZ);
      const pedestalGroup = new THREE.Group();
      pedestalGroup.position.set(spec.worldX, groundY, spec.worldZ);

      const baseMat = this.trackMat(
        new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.35 })
      );
      const accentMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: spec.accentHex,
          emissive: spec.accentHex,
          emissiveIntensity: 0.9,
          roughness: 0.2,
        })
      );

      const pedestal = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(1.55, 1.75, 0.24, 24)),
        baseMat
      );
      pedestal.position.y = 0.12;
      pedestal.receiveShadow = true;
      pedestal.castShadow = true;
      pedestalGroup.add(pedestal);

      const ring = new THREE.Mesh(
        this.trackGeo(new THREE.TorusGeometry(1.58, 0.09, 8, 28)),
        accentMat
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.24;
      pedestalGroup.add(ring);

      const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
      shadowMesh.rotation.x = -Math.PI / 2;
      shadowMesh.position.y = 0.25;
      shadowMesh.userData.skipAO = true;
      pedestalGroup.add(shadowMesh);

      const rig = this.trackRig(new NumberblockRig(spec.numberId, 0.52, undefined, 'hero'));
      rig.group.position.set(0, 0.24, 0);
      rig.group.rotation.y = spec.facingRad;
      pedestalGroup.add(rig.group);

      const baseBeaconY = rig.totalHeight + 1.45;
      const beaconGroup = new THREE.Group();
      beaconGroup.position.set(0, baseBeaconY, 0);

      const uncompletedGroup = new THREE.Group();
      const diamond = new THREE.Mesh(diamondGeo, diamondMat);
      diamond.scale.set(0.85, 1.35, 0.85);
      uncompletedGroup.add(diamond);
      const sprite = new THREE.Sprite(exclamationMat);
      sprite.position.y = 0.9;
      sprite.scale.set(0.75, 0.75, 1);
      sprite.userData.skipAO = true;
      uncompletedGroup.add(sprite);
      beaconGroup.add(uncompletedGroup);

      const completedStar = new THREE.Mesh(starGeo, starMat);
      completedStar.visible = false;
      beaconGroup.add(completedStar);

      pedestalGroup.add(beaconGroup);
      this.root.add(pedestalGroup);

      this.npcs.push({
        spec,
        pedestalGroup,
        rig,
        currentYaw: spec.facingRad,
        beaconGroup,
        uncompletedMarker: uncompletedGroup,
        completedMarker: completedStar,
        baseBeaconY,
      });

      this.colliders.push({
        x: spec.worldX,
        z: spec.worldZ,
        radius: 1.5,
        kind: 'npc',
      });
    }
  }

  // =========================================================================
  // 6 Mystery Math Chests
  // =========================================================================

  private buildMysteryChests(): void {
    const woodMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#6D4C41', roughness: 0.55 })
    );
    const goldTrimMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FFD54F',
        emissive: '#FFAB00',
        emissiveIntensity: 0.45,
        roughness: 0.22,
        metalness: 0.55,
      })
    );
    const gemMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FFFDE7',
        emissive: '#FFD600',
        emissiveIntensity: 1.9,
        roughness: 0.14,
      })
    );
    const baseGeo = this.trackGeo(new RoundedBoxGeometry(1.35, 0.75, 0.95, 2, 0.08));
    const lidGeo = this.trackGeo(new RoundedBoxGeometry(1.38, 0.34, 0.98, 2, 0.1));
    const strapGeo = this.trackGeo(new THREE.BoxGeometry(0.14, 0.78, 1.0));
    const lockGeo = this.trackGeo(new THREE.BoxGeometry(0.28, 0.32, 0.12));
    const gemGeo = this.trackGeo(new THREE.OctahedronGeometry(0.32, 0));

    for (const spot of EXPLORE_CHEST_SPOTS) {
      const groundY = this.sampleBaseGroundHeight(spot.worldX, spot.worldZ);
      const group = new THREE.Group();
      group.position.set(spot.worldX, groundY, spot.worldZ);
      group.lookAt(0, groundY, 0);

      const shimmerMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#FFFFFF',
          emissive: spot.accentHex,
          emissiveIntensity: 1.65,
          roughness: 0.2,
        })
      );
      const shimmerRing = new THREE.Mesh(
        this.trackGeo(new THREE.TorusGeometry(1.25, 0.08, 8, 28)),
        shimmerMat
      );
      shimmerRing.rotation.x = Math.PI / 2;
      shimmerRing.position.y = 0.07;
      group.add(shimmerRing);

      const base = new THREE.Mesh(baseGeo, woodMat);
      base.position.y = 0.38;
      base.castShadow = true;
      base.receiveShadow = true;
      group.add(base);

      for (const sx of [-0.42, 0.42]) {
        const strap = new THREE.Mesh(strapGeo, goldTrimMat);
        strap.position.set(sx, 0.39, 0);
        group.add(strap);
      }

      const lockPlate = new THREE.Mesh(lockGeo, goldTrimMat);
      lockPlate.position.set(0, 0.62, 0.49);
      group.add(lockPlate);

      const lidPivot = new THREE.Group();
      lidPivot.position.set(0, 0.74, -0.46);
      const lidMesh = new THREE.Mesh(lidGeo, woodMat);
      lidMesh.position.set(0, 0.16, 0.46);
      lidMesh.castShadow = true;
      lidPivot.add(lidMesh);

      const lidTrim = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(1.42, 0.1, 0.16)),
        goldTrimMat
      );
      lidTrim.position.set(0, 0.06, 0.93);
      lidPivot.add(lidTrim);
      group.add(lidPivot);

      const treasureGem = new THREE.Mesh(gemGeo, gemMat);
      treasureGem.position.set(0, 0.62, 0);
      treasureGem.visible = false;
      group.add(treasureGem);

      const qTex = this.createQuestionBadgeTexture(spot.accentHex);
      const qMat = this.trackMat(
        new THREE.SpriteMaterial({ map: qTex, transparent: true, depthWrite: false })
      );
      const questionMark = new THREE.Sprite(qMat);
      questionMark.position.set(0, 1.85, 0);
      questionMark.scale.set(0.85, 0.85, 1);
      questionMark.userData.skipAO = true;
      group.add(questionMark);

      this.root.add(group);
      this.chests.push({
        id: spot.id,
        title: spot.title,
        x: spot.worldX,
        z: spot.worldZ,
        accentHex: spot.accentHex,
        group,
        lidPivot,
        lidAngle: 0,
        questionMark,
        shimmerRing,
        treasureGem,
      });
    }
  }

  // =========================================================================
  // 24 Floating Spinning Collectibles & 12 Wandering +1/+2/+3 Combine Buddies
  // =========================================================================

  private createBlobFaceMat(colorHex: string): THREE.MeshStandardMaterial {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = colorHex;
      ctx.fillRect(0, 0, 128, 64);
      for (const dx of [-7.5, 7.5]) {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.ellipse(64 + dx, 27, 4.2, 5.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#111111';
        ctx.beginPath();
        ctx.ellipse(64 + dx, 27.5, 2.2, 2.9, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = '#111111';
      ctx.lineWidth = 2.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(64, 34, 6.0, 0.2 * Math.PI, 0.8 * Math.PI);
      ctx.stroke();
    }
    const tex = this.trackTex(new THREE.CanvasTexture(canvas));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        map: tex,
        roughness: 0.24,
        metalness: 0.06,
      })
    );
  }

  private buildCollectibleBlobs(): void {
    const colors = ['#FF5252', '#FF9800', '#FFEB3B', '#4CAF50', '#29B6F6', '#7E57C2', '#EC407A'];
    const faceMats = colors.map((c) => this.createBlobFaceMat(c));
    const earMats = colors.map((c) =>
      this.trackMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.24 }))
    );
    const bodyGeo = this.trackGeo(new THREE.SphereGeometry(0.62, 12, 10));
    const earGeo = this.trackGeo(new THREE.SphereGeometry(0.19, 8, 6));
    const ringGeo = this.trackGeo(new THREE.TorusGeometry(0.75, 0.06, 6, 20));
    const goldGlowMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FFF9C4',
        emissive: '#FFC107',
        emissiveIntensity: 1.5,
      })
    );

    const spots: Array<{ x: number; z: number }> = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.22;
      spots.push({ x: Math.cos(a) * 54, z: Math.sin(a) * 54 });
    }
    for (const r of [22, 37]) {
      spots.push({ x: 0, z: -r });
      spots.push({ x: r, z: 0 });
      spots.push({ x: -r, z: 0 });
    }
    spots.push({ x: 8.5, z: 22 }, { x: -8.5, z: 22 }, { x: 10, z: -10 }, { x: -10, z: -10 });

    for (let i = 0; i < 24 && i < spots.length; i++) {
      const s = spots[i];
      const baseY = this.sampleTerrainHeight(s.x, s.z) + 0.65;
      const colorIdx = i % colors.length;

      const mesh = new THREE.Group();
      const body = new THREE.Mesh(bodyGeo, faceMats[colorIdx]);
      body.scale.set(1.05, 0.92, 1.0);
      body.rotation.y = -Math.PI / 2;
      mesh.add(body);

      const earL = new THREE.Mesh(earGeo, earMats[colorIdx]);
      earL.position.set(-0.4, 0.5, 0);
      const earR = new THREE.Mesh(earGeo, earMats[colorIdx]);
      earR.position.set(0.4, 0.5, 0);
      mesh.add(earL, earR);

      if (i % 3 === 0) {
        const ring = new THREE.Mesh(ringGeo, goldGlowMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = -0.35;
        mesh.add(ring);
      }

      mesh.position.set(s.x, baseY, s.z);
      this.root.add(mesh);

      this.blobs.push({
        id: `explore-blob-${i + 1}`,
        index: i,
        x: s.x,
        z: s.z,
        baseY,
        color: colors[colorIdx],
        collected: false,
        mesh,
        phase: i * 0.72,
      });
    }
  }

  private sampleSatelliteIslandGround(
    x: number,
    z: number,
    realm: ExploreRealmSpec
  ): number {
    const dx = x - realm.centerX;
    const dz = z - realm.centerZ;
    const rd = Math.hypot(dx, dz);
    if (rd > realm.islandRadius + 2.5) return -3.0;

    // Smooth island plateau at y = 0.35m out to rd = 28m, then golden beach drop into ocean
    let flatMask = 1.0;
    if (rd < 10.5) {
      flatMask = smoothstep01((rd - 5.5) / 5.0);
    }
    const bridgeEntryX = realm.centerX - Math.sin(realm.angleRad) * 27.5;
    const bridgeEntryZ = realm.centerZ - Math.cos(realm.angleRad) * 27.5;
    const entryDist = Math.hypot(x - bridgeEntryX, z - bridgeEntryZ);
    if (entryDist < 9.5) {
      flatMask *= smoothstep01((entryDist - 5.0) / 4.5);
    }
    for (let i = 0; i < EXPLORE_REALM_SHRINES.length; i++) {
      const sh = EXPLORE_REALM_SHRINES[i];
      if (sh.realmId !== realm.id) continue;
      const sd = Math.hypot(x - sh.worldX, z - sh.worldZ);
      if (sd < 7.5) {
        flatMask *= smoothstep01((sd - 4.0) / 3.5);
      }
    }

    const gentleHill =
      Math.max(0, Math.sin(x * 0.085) * Math.cos(z * 0.075) * 0.42 + 0.16) *
      flatMask *
      (1 - smoothstep01((rd - 21.0) / 6.0));
    let y = 0.35 + gentleHill;
    if (rd > 28.5) {
      const beachT = smoothstep01((rd - 28.5) / 7.2);
      y -= 2.25 * beachT;
    }
    return y;
  }

  private sampleRealmBridgeHeight(
    x: number,
    z: number,
    realm: ExploreRealmSpec
  ): number {
    const sinA = Math.sin(realm.angleRad);
    const cosA = Math.cos(realm.angleRad);
    const along = x * sinA + z * cosA;
    if (along < realm.bridgeStartR - 0.8 || along > realm.bridgeEndR + 0.8) {
      return -999;
    }
    const across = Math.abs(-x * cosA + z * sinA);
    if (across > 4.6) return -999;
    const span = realm.bridgeEndR - realm.bridgeStartR;
    const u = THREE.MathUtils.clamp((along - realm.bridgeStartR) / span, 0, 1);
    return 0.15 * (1 - u) + 0.35 * u + Math.sin(u * Math.PI) * 1.9;
  }

  private buildSatelliteIslandTerrainMesh(realm: ExploreRealmSpec): THREE.Mesh {
    const radialSegs = 48;
    const ringSegs = 22;
    const maxR = realm.islandRadius + 1.2;
    const vCount = (ringSegs + 1) * (radialSegs + 1);
    const positions = new Float32Array(vCount * 3);
    const colors = new Float32Array(vCount * 3);
    const uvs = new Float32Array(vCount * 2);
    const indices: number[] = [];

    const colInner = new THREE.Color(realm.groundHex);
    const colOuter = new THREE.Color('#81C784').lerp(new THREE.Color(realm.accentHex), 0.14);
    const colSand = new THREE.Color('#FDE68A');
    const tmpCol = new THREE.Color();

    let v = 0;
    for (let rIdx = 0; rIdx <= ringSegs; rIdx++) {
      const rFrac = rIdx / ringSegs;
      const rad = rFrac * maxR;
      for (let aIdx = 0; aIdx <= radialSegs; aIdx++) {
        const aFrac = aIdx / radialSegs;
        const theta = aFrac * Math.PI * 2;
        const wx = realm.centerX + Math.cos(theta) * rad;
        const wz = realm.centerZ + Math.sin(theta) * rad;
        const wy = this.sampleSatelliteIslandGround(wx, wz, realm);

        positions[v * 3] = wx;
        positions[v * 3 + 1] = wy;
        positions[v * 3 + 2] = wz;

        if (rad < 27.5) {
          tmpCol.copy(colInner).lerp(colOuter, THREE.MathUtils.clamp(rad / 27.5, 0, 1));
        } else {
          const sandMix = smoothstep01((rad - 27.5) / 3.8);
          tmpCol.copy(colOuter).lerp(colSand, sandMix);
        }
        colors[v * 3] = tmpCol.r;
        colors[v * 3 + 1] = tmpCol.g;
        colors[v * 3 + 2] = tmpCol.b;

        uvs[v * 2] = wx * 0.08;
        uvs[v * 2 + 1] = wz * 0.08;
        v++;
      }
    }

    const rowStride = radialSegs + 1;
    for (let rIdx = 0; rIdx < ringSegs; rIdx++) {
      for (let aIdx = 0; aIdx < radialSegs; aIdx++) {
        const i0 = rIdx * rowStride + aIdx;
        const i1 = i0 + 1;
        const i2 = i0 + rowStride;
        const i3 = i2 + 1;
        indices.push(i0, i1, i2, i1, i3, i2);
      }
    }

    const geo = this.trackGeo(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const mat = this.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.78,
        metalness: 0.02,
      })
    );
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.userData.skipAO = true;
    return mesh;
  }

  private buildRealmCauseway(realm: ExploreRealmSpec): {
    bridgeGroup: THREE.Group;
    sealedGateGroup: THREE.Group;
    barrierBeam: THREE.Mesh;
  } {
    const sinA = Math.sin(realm.angleRad);
    const cosA = Math.cos(realm.angleRad);

    const bridgeGroup = new THREE.Group();
    const span = realm.bridgeEndR - realm.bridgeStartR;
    const segs = 12;
    const segLen = span / segs + 0.35;

    const stoneMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#E2E8F0',
        roughness: 0.55,
      })
    );
    const trimMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: realm.accentHex,
        emissive: realm.accentHex,
        emissiveIntensity: 0.55,
        roughness: 0.28,
      })
    );
    const lanternGlowMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FFFBEB',
        emissive: '#FACC15',
        emissiveIntensity: 1.55,
        roughness: 0.16,
      })
    );
    const pillarMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.65 })
    );

    const deckGeo = this.trackGeo(new RoundedBoxGeometry(9.0, 0.45, segLen, 2, 0.08));
    const railGeo = this.trackGeo(new THREE.BoxGeometry(0.45, 0.62, segLen));
    const pierGeo = this.trackGeo(new THREE.CylinderGeometry(0.48, 0.62, 4.2, 8));
    const lanternGeo = this.trackGeo(new THREE.SphereGeometry(0.28, 10, 8));

    for (let s = 0; s < segs; s++) {
      const u = (s + 0.5) / segs;
      const rMid = realm.bridgeStartR + u * span;
      const deckY = 0.15 * (1 - u) + 0.35 * u + Math.sin(u * Math.PI) * 1.9;
      const slopeTan =
        (0.2 + Math.cos(u * Math.PI) * Math.PI * 1.9) / Math.max(1, span);
      const slopePitch = Math.atan(slopeTan);

      const segNode = new THREE.Group();
      segNode.position.set(sinA * rMid, deckY, cosA * rMid);
      segNode.rotation.set(0, realm.angleRad, 0);

      const plank = new THREE.Mesh(deckGeo, stoneMat);
      plank.position.y = -0.22;
      plank.rotation.x = -slopePitch;
      plank.receiveShadow = true;
      plank.castShadow = true;
      segNode.add(plank);

      for (const side of [-4.35, 4.35]) {
        const rail = new THREE.Mesh(railGeo, trimMat);
        rail.position.set(side, 0.25, 0);
        rail.rotation.x = -slopePitch;
        segNode.add(rail);
      }

      if (s % 3 === 1) {
        for (const side of [-4.35, 4.35]) {
          const pier = new THREE.Mesh(pierGeo, pillarMat);
          pier.position.set(side * 0.9, -2.05, 0);
          segNode.add(pier);

          const lamp = new THREE.Mesh(lanternGeo, lanternGlowMat);
          lamp.position.set(side, 0.78, 0);
          segNode.add(lamp);
        }
      }
      bridgeGroup.add(segNode);
    }

    bridgeGroup.visible = false;
    bridgeGroup.position.y = -3.6;

    // Sealed Portal Archway at Hub shoreline (r = 86.4m) when Realm is locked
    const sealedGateGroup = new THREE.Group();
    const gateR = 86.4;
    const gateY = this.sampleBaseGroundHeight(sinA * gateR, cosA * gateR);
    sealedGateGroup.position.set(sinA * gateR, gateY, cosA * gateR);
    sealedGateGroup.rotation.y = realm.angleRad;

    const postGeo = this.trackGeo(new RoundedBoxGeometry(0.95, 5.2, 0.95, 2, 0.1));
    const capGeo = this.trackGeo(new RoundedBoxGeometry(10.8, 0.9, 1.1, 2, 0.12));
    for (const gx of [-4.6, 4.6]) {
      const post = new THREE.Mesh(postGeo, pillarMat);
      post.position.set(gx, 2.5, 0);
      post.castShadow = true;
      sealedGateGroup.add(post);

      const postTrim = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.65, 0.65, 0.35, 16)),
        trimMat
      );
      postTrim.position.set(gx, 5.15, 0);
      sealedGateGroup.add(postTrim);
    }

    const lintel = new THREE.Mesh(capGeo, trimMat);
    lintel.position.set(0, 5.35, 0);
    lintel.castShadow = true;
    sealedGateGroup.add(lintel);

    const beamMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: realm.accentHex,
        emissive: realm.accentHex,
        emissiveIntensity: 1.45,
        transparent: true,
        opacity: 0.45,
        roughness: 0.15,
      })
    );
    const barrierBeam = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(8.2, 4.2, 0.25)),
      beamMat
    );
    barrierBeam.position.set(0, 2.2, 0);
    sealedGateGroup.add(barrierBeam);

    const lockGem = new THREE.Mesh(
      this.trackGeo(new THREE.OctahedronGeometry(0.82, 0)),
      this.trackMat(
        new THREE.MeshStandardMaterial({
          color: '#FFFBEB',
          emissive: '#FACC15',
          emissiveIntensity: 1.85,
          roughness: 0.15,
        })
      )
    );
    lockGem.position.set(0, 2.5, 0);
    sealedGateGroup.add(lockGem);

    return { bridgeGroup, sealedGateGroup, barrierBeam };
  }

  private buildRealmLandmark(realm: ExploreRealmSpec): {
    group: THREE.Group;
    spinObj: THREE.Object3D | null;
    floatObj: THREE.Object3D | null;
    floatBaseY: number;
  } {
    const group = new THREE.Group();
    const baseY = this.sampleSatelliteIslandGround(realm.centerX, realm.centerZ, realm);
    group.position.set(realm.centerX, baseY, realm.centerZ);

    const whiteStoneMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.36 })
    );
    const accentMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: realm.accentHex,
        emissive: realm.accentHex,
        emissiveIntensity: 0.45,
        roughness: 0.25,
      })
    );
    const goldMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FFD54F',
        emissive: '#FFA000',
        emissiveIntensity: 0.9,
        roughness: 0.2,
        metalness: 0.45,
      })
    );

    // Central circular courtyard plinth
    const plinth = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(5.6, 6.4, 0.4, 28)),
      whiteStoneMat
    );
    plinth.position.y = 0.2;
    plinth.receiveShadow = true;
    group.add(plinth);

    const plinthRing = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(5.65, 0.16, 10, 36)),
      accentMat
    );
    plinthRing.rotation.x = Math.PI / 2;
    plinthRing.position.y = 0.4;
    group.add(plinthRing);

    let spinObj: THREE.Object3D | null = null;
    let floatObj: THREE.Object3D | null = null;
    let floatBaseY = 4.0;

    switch (realm.numberId) {
      case 1: {
        // Giant Golden Trophy Arch & Crown Star
        const archTorus = new THREE.Mesh(
          this.trackGeo(new THREE.TorusGeometry(4.2, 0.45, 12, 32, Math.PI)),
          accentMat
        );
        archTorus.position.y = 1.6;
        group.add(archTorus);

        const star = new THREE.Mesh(
          this.trackGeo(
            new THREE.ExtrudeGeometry(createStarShape(1.55, 0.72, 5), {
              depth: 0.45,
              bevelEnabled: true,
              bevelThickness: 0.1,
              bevelSize: 0.1,
              bevelSegments: 2,
            })
          ),
          goldMat
        );
        star.geometry.center();
        star.position.y = 4.6;
        group.add(star);
        spinObj = star;
        floatObj = star;
        floatBaseY = 4.6;
        this.colliders.push({ x: realm.centerX, z: realm.centerZ, radius: 1.4, kind: 'landmark' });
        break;
      }
      case 3: {
        // 3-Ring Big Top Tent & Juggling Hoops
        const tentCone = new THREE.Mesh(
          this.trackGeo(new THREE.ConeGeometry(4.8, 4.6, 12)),
          accentMat
        );
        tentCone.position.y = 5.4;
        tentCone.castShadow = true;
        group.add(tentCone);
        for (let p = 0; p < 3; p++) {
          const a = (p / 3) * Math.PI * 2;
          const post = new THREE.Mesh(
            this.trackGeo(new THREE.CylinderGeometry(0.32, 0.36, 3.2, 10)),
            whiteStoneMat
          );
          post.position.set(Math.cos(a) * 3.4, 1.8, Math.sin(a) * 3.4);
          group.add(post);
        }
        const hoopCluster = new THREE.Group();
        hoopCluster.position.y = 8.4;
        for (let h = 0; h < 3; h++) {
          const hoop = new THREE.Mesh(
            this.trackGeo(new THREE.TorusGeometry(1.15, 0.12, 8, 24)),
            goldMat
          );
          hoop.rotation.x = h * 0.7;
          hoop.rotation.y = (h * Math.PI) / 3;
          hoopCluster.add(hoop);
        }
        group.add(hoopCluster);
        spinObj = hoopCluster;
        floatObj = hoopCluster;
        floatBaseY = 8.4;
        this.colliders.push({ x: realm.centerX, z: realm.centerZ, radius: 2.0, kind: 'landmark' });
        break;
      }
      case 4: {
        // 2x2 Square Emerald Castle & Turrets
        const castleColors = ['#43A047', '#66BB6A', '#2E7D32', '#81C784'];
        let ci = 0;
        for (const ox of [-2.4, 2.4]) {
          for (const oz of [-2.4, 2.4]) {
            const tower = new THREE.Mesh(
              this.trackGeo(new RoundedBoxGeometry(1.85, 4.4, 1.85, 2, 0.12)),
              this.trackMat(
                new THREE.MeshStandardMaterial({ color: castleColors[ci++ % 4], roughness: 0.32 })
              )
            );
            tower.position.set(ox, 2.4, oz);
            tower.castShadow = true;
            group.add(tower);
          }
        }
        const cubeCenter = new THREE.Mesh(
          this.trackGeo(new RoundedBoxGeometry(2.1, 2.1, 2.1, 2, 0.14)),
          goldMat
        );
        cubeCenter.position.y = 5.4;
        group.add(cubeCenter);
        spinObj = cubeCenter;
        floatObj = cubeCenter;
        floatBaseY = 5.4;
        this.colliders.push({ x: realm.centerX, z: realm.centerZ, radius: 1.9, kind: 'landmark' });
        break;
      }
      case 5: {
        // Starlight Stage & Giant 5-Point Glowing Star
        const star = new THREE.Mesh(
          this.trackGeo(
            new THREE.ExtrudeGeometry(createStarShape(2.4, 1.05, 5), {
              depth: 0.5,
              bevelEnabled: true,
              bevelThickness: 0.1,
              bevelSize: 0.1,
              bevelSegments: 2,
            })
          ),
          accentMat
        );
        star.geometry.center();
        star.position.y = 4.6;
        group.add(star);
        spinObj = star;
        floatObj = star;
        floatBaseY = 4.6;
        this.colliders.push({ x: realm.centerX, z: realm.centerZ, radius: 1.5, kind: 'landmark' });
        break;
      }
      case 6: {
        // Giant Spinning Indigo 6-Sided Die Monument
        const diePillar = new THREE.Mesh(
          this.trackGeo(new THREE.CylinderGeometry(1.25, 1.65, 2.8, 12)),
          whiteStoneMat
        );
        diePillar.position.y = 1.6;
        group.add(diePillar);
        const faceMats = [1, 2, 3, 4, 5, 6].map((dots) => {
          const tex = this.trackTex(createDiceFaceTexture(dots, '#5E35B1'));
          return this.trackMat(
            new THREE.MeshStandardMaterial({
              map: tex,
              roughness: 0.25,
            })
          );
        });
        const bigDie = new THREE.Mesh(
          this.trackGeo(new THREE.BoxGeometry(2.6, 2.6, 2.6)),
          faceMats
        );
        bigDie.position.y = 5.2;
        bigDie.castShadow = true;
        group.add(bigDie);
        spinObj = bigDie;
        floatObj = bigDie;
        floatBaseY = 5.2;
        this.colliders.push({ x: realm.centerX, z: realm.centerZ, radius: 1.85, kind: 'landmark' });
        break;
      }
      case 7: {
        // 7-Band Luminous Crystal Rainbow Sanctuary
        const rainbowHexes = ['#E53935', '#FB8C00', '#FDD835', '#43A047', '#29B6F6', '#5C6BC0', '#AB47BC'];
        for (let b = 0; b < 7; b++) {
          const band = new THREE.Mesh(
            this.trackGeo(new THREE.TorusGeometry(5.2 - b * 0.42, 0.2, 8, 32, Math.PI)),
            this.trackMat(
              new THREE.MeshStandardMaterial({
                color: rainbowHexes[b],
                emissive: rainbowHexes[b],
                emissiveIntensity: 0.65,
                roughness: 0.2,
              })
            )
          );
          band.position.y = 0.5;
          group.add(band);
        }
        const prism = new THREE.Mesh(
          this.trackGeo(new THREE.OctahedronGeometry(1.25, 0)),
          goldMat
        );
        prism.position.y = 2.6;
        group.add(prism);
        spinObj = prism;
        floatObj = prism;
        floatBaseY = 2.6;
        this.colliders.push({ x: realm.centerX, z: realm.centerZ, radius: 1.4, kind: 'landmark' });
        break;
      }
      case 10: {
        // Ten's Spaceport Gantry & White-Red Ten Rocket Tower
        const towerBody = new THREE.Mesh(
          this.trackGeo(new RoundedBoxGeometry(1.6, 6.2, 1.6, 2, 0.14)),
          this.trackMat(
            new THREE.MeshStandardMaterial({
              color: '#FFFFFF',
              emissive: '#E53935',
              emissiveIntensity: 0.18,
              roughness: 0.22,
            })
          )
        );
        towerBody.position.y = 3.5;
        towerBody.castShadow = true;
        group.add(towerBody);
        const noseCone = new THREE.Mesh(
          this.trackGeo(new THREE.ConeGeometry(1.25, 2.1, 12)),
          accentMat
        );
        noseCone.position.y = 7.6;
        group.add(noseCone);
        const orbitRing = new THREE.Mesh(
          this.trackGeo(new THREE.TorusGeometry(3.2, 0.16, 8, 32)),
          goldMat
        );
        orbitRing.rotation.x = Math.PI * 0.35;
        orbitRing.position.y = 4.6;
        group.add(orbitRing);
        spinObj = orbitRing;
        this.colliders.push({ x: realm.centerX, z: realm.centerZ, radius: 1.8, kind: 'landmark' });
        break;
      }
      case 12:
      default: {
        // Twelve's 3x4 Super Rectangle Array Pergola & Sun Clock
        for (let r = 0; r < 3; r++) {
          for (let c = 0; c < 4; c++) {
            const tile = new THREE.Mesh(
              this.trackGeo(new RoundedBoxGeometry(1.15, 0.24, 1.15, 2, 0.06)),
              r === 0 || r === 2 || c === 0 || c === 3 ? accentMat : goldMat
            );
            tile.position.set((c - 1.5) * 1.4, 0.45, (r - 1.0) * 1.4);
            group.add(tile);
          }
        }
        const sunStar = new THREE.Mesh(
          this.trackGeo(
            new THREE.ExtrudeGeometry(createStarShape(1.9, 0.9, 12), {
              depth: 0.35,
              bevelEnabled: true,
              bevelThickness: 0.08,
              bevelSize: 0.08,
              bevelSegments: 1,
            })
          ),
          goldMat
        );
        sunStar.geometry.center();
        sunStar.position.y = 5.4;
        group.add(sunStar);
        spinObj = sunStar;
        floatObj = sunStar;
        floatBaseY = 5.4;
        this.colliders.push({ x: realm.centerX, z: realm.centerZ, radius: 1.5, kind: 'landmark' });
        break;
      }
    }

    return { group, spinObj, floatObj, floatBaseY };
  }

  private buildExpandedRealms(): void {
    const shrineBaseGeo = this.trackGeo(new THREE.CylinderGeometry(1.45, 1.75, 0.32, 20));
    const shrineRingGeo = this.trackGeo(new THREE.TorusGeometry(1.52, 0.09, 8, 28));
    const crystalGeo = this.trackGeo(new THREE.OctahedronGeometry(0.62, 0));
    const starGeo = this.trackGeo(
      new THREE.ExtrudeGeometry(createStarShape(0.46, 0.22, 5), {
        depth: 0.14,
        bevelEnabled: true,
        bevelThickness: 0.03,
        bevelSize: 0.03,
        bevelSegments: 1,
      })
    );
    starGeo.center();
    const whiteMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.32 })
    );
    const goldBeaconMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FFFDE7',
        emissive: '#FFC107',
        emissiveIntensity: 1.85,
        roughness: 0.15,
      })
    );
    const greenStarMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#D1FAE5',
        emissive: '#10B981',
        emissiveIntensity: 1.85,
        roughness: 0.15,
      })
    );
    const foamMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: '#E0F7FA',
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      })
    );

    const blobColors = ['#FF5252', '#FF9800', '#FFEB3B', '#4CAF50', '#29B6F6', '#7E57C2', '#EC407A'];
    const blobFaceMats = blobColors.map((c) => this.createBlobFaceMat(c));
    const blobEarMats = blobColors.map((c) =>
      this.trackMat(new THREE.MeshStandardMaterial({ color: c, roughness: 0.24 }))
    );
    const blobBodyGeo = this.trackGeo(new THREE.SphereGeometry(0.62, 12, 10));
    const blobEarGeo = this.trackGeo(new THREE.SphereGeometry(0.19, 8, 6));

    for (let rIdx = 0; rIdx < EXPLORE_REALMS.length; rIdx++) {
      const realmSpec = EXPLORE_REALMS[rIdx];
      const realmRoot = new THREE.Group();
      realmRoot.name = `explore-${realmSpec.id}`;

      // 1. Sculpted Satellite Island Terrain + White Surf Ring
      const terrainMesh = this.buildSatelliteIslandTerrainMesh(realmSpec);
      realmRoot.add(terrainMesh);

      const foamRing = new THREE.Mesh(
        this.trackGeo(new THREE.RingGeometry(realmSpec.islandRadius - 2.6, realmSpec.islandRadius - 0.6, 48, 1)),
        foamMat
      );
      foamRing.rotation.x = -Math.PI / 2;
      foamRing.position.set(realmSpec.centerX, -1.24, realmSpec.centerZ);
      foamRing.userData.skipAO = true;
      realmRoot.add(foamRing);

      // 2. Causeway Bridge & Shoreline Portal Gate
      const { bridgeGroup, sealedGateGroup, barrierBeam } = this.buildRealmCauseway(realmSpec);
      realmRoot.add(bridgeGroup, sealedGateGroup);

      // 3. Themed Numberblock Landmark Monument
      const lm = this.buildRealmLandmark(realmSpec);
      realmRoot.add(lm.group);

      // 4. 3 Puzzle Shrines per Realm (24 total)
      const realmShrines: ExploreShrineActor[] = [];
      const shrineAccentMat = this.trackMat(
        new THREE.MeshStandardMaterial({
          color: realmSpec.accentHex,
          emissive: realmSpec.accentHex,
          emissiveIntensity: 1.15,
          roughness: 0.2,
        })
      );
      const qTex = this.createQuestionBadgeTexture(realmSpec.accentHex);
      const qSpriteMat = this.trackMat(
        new THREE.SpriteMaterial({ map: qTex, transparent: true, depthWrite: false })
      );

      for (const shSpec of EXPLORE_REALM_SHRINES) {
        if (shSpec.realmId !== realmSpec.id) continue;
        const groundY = this.sampleSatelliteIslandGround(shSpec.worldX, shSpec.worldZ, realmSpec);
        const sGroup = new THREE.Group();
        sGroup.position.set(shSpec.worldX, groundY, shSpec.worldZ);

        const pedestal = new THREE.Mesh(shrineBaseGeo, whiteMat);
        pedestal.position.y = 0.16;
        pedestal.receiveShadow = true;
        pedestal.castShadow = true;
        sGroup.add(pedestal);

        const ring = new THREE.Mesh(shrineRingGeo, shrineAccentMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.34;
        sGroup.add(ring);

        const crystalMesh = new THREE.Mesh(crystalGeo, shrineAccentMat);
        crystalMesh.position.y = 1.65;
        sGroup.add(crystalMesh);

        const beaconGroup = new THREE.Group();
        beaconGroup.position.y = 3.25;
        const uncomp = new THREE.Group();
        const diamond = new THREE.Mesh(
          this.trackGeo(new THREE.OctahedronGeometry(0.36, 0)),
          goldBeaconMat
        );
        diamond.scale.set(0.85, 1.35, 0.85);
        uncomp.add(diamond);
        const qSp = new THREE.Sprite(qSpriteMat);
        qSp.position.y = 0.8;
        qSp.scale.set(0.75, 0.75, 1);
        qSp.userData.skipAO = true;
        uncomp.add(qSp);
        beaconGroup.add(uncomp);

        const compStar = new THREE.Mesh(starGeo, greenStarMat);
        compStar.visible = false;
        beaconGroup.add(compStar);
        sGroup.add(beaconGroup);

        realmRoot.add(sGroup);
        this.colliders.push({
          x: shSpec.worldX,
          z: shSpec.worldZ,
          radius: 1.25,
          kind: 'landmark',
        });

        const actor: ExploreShrineActor = {
          spec: shSpec,
          group: sGroup,
          crystalMesh,
          beaconGroup,
          uncompletedMarker: uncomp,
          completedMarker: compStar,
          ringMat: shrineAccentMat,
          completed: false,
        };
        realmShrines.push(actor);
        this.shrines.push(actor);
      }

      // 5. 2 Golden Numberblobs per Realm (visible once unlocked)
      for (let b = 0; b < 2; b++) {
        const ang = realmSpec.angleRad + (b === 0 ? -0.52 : 0.52);
        const bx = realmSpec.centerX + Math.sin(ang) * 10.5;
        const bz = realmSpec.centerZ + Math.cos(ang) * 10.5;
        const by = this.sampleSatelliteIslandGround(bx, bz, realmSpec) + 0.65;
        const cIdx = (rIdx * 2 + b) % blobColors.length;

        const bMesh = new THREE.Group();
        const body = new THREE.Mesh(blobBodyGeo, blobFaceMats[cIdx]);
        body.scale.set(1.05, 0.92, 1.0);
        body.rotation.y = -Math.PI / 2;
        bMesh.add(body);
        const earL = new THREE.Mesh(blobEarGeo, blobEarMats[cIdx]);
        earL.position.set(-0.4, 0.5, 0);
        const earR = new THREE.Mesh(blobEarGeo, blobEarMats[cIdx]);
        earR.position.set(0.4, 0.5, 0);
        bMesh.add(earL, earR);
        bMesh.position.set(bx, by, bz);
        bMesh.visible = false;
        this.root.add(bMesh);

        this.blobs.push({
          id: `${realmSpec.id}-blob-${b + 1}`,
          index: this.blobs.length,
          x: bx,
          z: bz,
          baseY: by,
          color: blobColors[cIdx],
          collected: false,
          mesh: bMesh,
          phase: (rIdx * 2 + b) * 0.72,
          realmId: realmSpec.id,
        });
      }

      this.root.add(realmRoot);
      this.realms.push({
        spec: realmSpec,
        group: realmRoot,
        bridgeGroup,
        sealedGateGroup,
        barrierBeam,
        foamRing,
        landmarkSpinObj: lm.spinObj,
        landmarkFloatObj: lm.floatObj,
        landmarkFloatBaseY: lm.floatBaseY,
        unlocked: false,
        unlockProgress: 0,
        shrines: realmShrines,
      });
    }
  }

  private buildWanderingBuddies(): void {
    const shadowTex = this.trackTex(createContactShadowTexture());
    const shadowMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      })
    );
    const shadowGeo = this.trackGeo(new THREE.PlaneGeometry(1.2, 1.2));

    // Up to 20 ring-road & meadow patrols (+1..+5 mix), toggled live by configuredRoamingCount
    const buddySpecs: Array<{
      numberId: NumberblockId;
      patrolMode: 'ring' | 'circle';
      centerX: number;
      centerZ: number;
      radius: number;
      angle: number;
      speed: number;
    }> = [
      { numberId: 1, patrolMode: 'ring', centerX: 0, centerZ: 0, radius: 51.5, angle: 0.35, speed: 0.042 },
      { numberId: 2, patrolMode: 'ring', centerX: 0, centerZ: 0, radius: 56.5, angle: 1.15, speed: -0.036 },
      { numberId: 1, patrolMode: 'ring', centerX: 0, centerZ: 0, radius: 52.0, angle: 2.05, speed: 0.045 },
      { numberId: 3, patrolMode: 'ring', centerX: 0, centerZ: 0, radius: 56.0, angle: 2.85, speed: -0.034 },
      { numberId: 2, patrolMode: 'ring', centerX: 0, centerZ: 0, radius: 51.5, angle: 3.65, speed: 0.04 },
      { numberId: 1, patrolMode: 'ring', centerX: 0, centerZ: 0, radius: 56.5, angle: 4.45, speed: -0.044 },
      { numberId: 3, patrolMode: 'ring', centerX: 0, centerZ: 0, radius: 52.0, angle: 5.2, speed: 0.035 },
      { numberId: 2, patrolMode: 'ring', centerX: 0, centerZ: 0, radius: 56.0, angle: 5.95, speed: -0.038 },
      // 4 Meadow Buddies near arrival/districts
      { numberId: 1, patrolMode: 'circle', centerX: -24, centerZ: 34, radius: 4.5, angle: 0.4, speed: 0.32 },
      { numberId: 2, patrolMode: 'circle', centerX: 22, centerZ: -34, radius: 4.2, angle: 1.8, speed: -0.28 },
      { numberId: 3, patrolMode: 'circle', centerX: -28, centerZ: -40, radius: 3.8, angle: 2.6, speed: 0.26 },
      { numberId: 1, patrolMode: 'circle', centerX: 16, centerZ: 44, radius: 4.4, angle: 4.1, speed: -0.34 },
      // 8 Extended Explore buddies (indices 12..19 for 13..20 count settings)
      { numberId: 2, patrolMode: 'circle', centerX: -42, centerZ: 14, radius: 4.5, angle: 0.7, speed: 0.30 },
      { numberId: 1, patrolMode: 'circle', centerX: 44, centerZ: -22, radius: 4.2, angle: 1.4, speed: -0.29 },
      { numberId: 4, patrolMode: 'circle', centerX: -14, centerZ: -48, radius: 4.0, angle: 2.2, speed: 0.25 },
      { numberId: 3, patrolMode: 'circle', centerX: 46, centerZ: 18, radius: 4.6, angle: 3.1, speed: -0.27 },
      { numberId: 1, patrolMode: 'ring', centerX: 0, centerZ: 0, radius: 54.0, angle: 0.75, speed: 0.039 },
      { numberId: 2, patrolMode: 'ring', centerX: 0, centerZ: 0, radius: 54.0, angle: 3.25, speed: -0.037 },
      { numberId: 5, patrolMode: 'circle', centerX: -44, centerZ: -20, radius: 3.9, angle: 4.5, speed: 0.24 },
      { numberId: 1, patrolMode: 'circle', centerX: -18, centerZ: 54, radius: 4.2, angle: 5.1, speed: -0.31 },
    ];

    for (let i = 0; i < buddySpecs.length; i++) {
      const sp = buddySpecs[i];
      const activeByCount = i < this.configuredRoamingCount;
      const rig = this.trackRig(new NumberblockRig(sp.numberId, 0.38, undefined, 'grid'));
      const x = sp.centerX + Math.cos(sp.angle) * sp.radius;
      const z = sp.centerZ + Math.sin(sp.angle) * sp.radius;
      const y = this.sampleTerrainHeight(x, z);
      const dir = sp.speed >= 0 ? 1 : -1;
      const walkYaw = Math.atan2(-dir * Math.sin(sp.angle), dir * Math.cos(sp.angle));

      rig.group.position.set(x, y, z);
      rig.group.rotation.y = walkYaw;
      rig.group.visible = activeByCount;
      this.root.add(rig.group);

      const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
      shadowMesh.rotation.x = -Math.PI / 2;
      shadowMesh.position.set(x, y + 0.05, z);
      shadowMesh.userData.skipAO = true;
      shadowMesh.visible = activeByCount;
      this.root.add(shadowMesh);

      const badgeSprite = new THREE.Sprite(this.getOrCreatePlusBadgeMaterial(sp.numberId));
      badgeSprite.position.set(x, y + rig.totalHeight + 0.85, z);
      badgeSprite.scale.set(0.76, 0.46, 1);
      badgeSprite.userData.skipAO = true;
      badgeSprite.visible = activeByCount;
      this.root.add(badgeSprite);

      this.buddies.push({
        id: `explore-buddy-${i + 1}`,
        index: i,
        numberId: sp.numberId,
        x,
        y,
        z,
        consumed: false,
        active: activeByCount,
        pickupCooldown: 0,
        spawnCooldown: 0,
        rig,
        shadowMesh,
        badgeSprite,
        patrolMode: sp.patrolMode,
        centerX: sp.centerX,
        centerZ: sp.centerZ,
        angle: sp.angle,
        radius: sp.radius,
        angularSpeed: sp.speed,
        phase: i * 1.35,
        currentYaw: walkYaw,
        greetCooldown: 0,
        isWaving: false,
        isSplitSpawned: false,
        respawnTimer: 0,
        velX: 0,
        velY: 0,
        velZ: 0,
        isAirborne: false,
      });
    }
  }

  private buildDialogueBlockPool(): void {
    const group = new THREE.Group();
    group.visible = false;
    this.root.add(group);
    this.dialogueGroup = group;

    const cubeGeo = this.trackGeo(new RoundedBoxGeometry(0.28, 0.28, 0.28, 2, 0.04));
    this.dialogueEmptySlotMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#334155',
        transparent: true,
        opacity: 0.35,
        roughness: 0.5,
      })
    );
    this.dialogueGoldMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FFF9C4',
        emissive: '#FFC107',
        emissiveIntensity: 1.55,
        roughness: 0.16,
      })
    );

    const defaultMat = this.getDialogueColorMat('#29B6F6');
    for (let i = 0; i < 30; i++) {
      const m = new THREE.Mesh(cubeGeo, defaultMat);
      m.visible = false;
      m.castShadow = true;
      m.userData.skipAO = true;
      group.add(m);
      this.dialogueCubePool.push(m);
    }

    // 6-pip Dice mesh sets (1..6) for subitize-dice puzzles
    const diceGeo = this.trackGeo(new RoundedBoxGeometry(0.58, 0.58, 0.58, 2, 0.07));
    for (let pip = 1; pip <= 6; pip++) {
      const faceTex = this.trackTex(createDiceFaceTexture(pip, '#7E57C2'));
      const faceMat = this.trackMat(new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.22 }));
      const sideMat = this.trackMat(
        new THREE.MeshStandardMaterial({ color: '#7E57C2', roughness: 0.24 })
      );
      this.dialogueDiceMatSets.push([sideMat, sideMat, sideMat, sideMat, faceMat, faceMat]);
    }
    const diceMesh = new THREE.Mesh(diceGeo, this.dialogueDiceMatSets[5]);
    diceMesh.visible = false;
    diceMesh.userData.skipAO = true;
    group.add(diceMesh);
    this.dialogueDiceMesh = diceMesh;

    const qGeo = this.trackGeo(new THREE.OctahedronGeometry(0.26, 0));
    const qMesh = new THREE.Mesh(qGeo, this.dialogueGoldMat);
    qMesh.visible = false;
    qMesh.userData.skipAO = true;
    group.add(qMesh);
    this.dialogueQuestionMesh = qMesh;

    // Ground dialogue highlight ring
    const hlMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: '#FFD54F',
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const hlMesh = new THREE.Mesh(this.trackGeo(new THREE.RingGeometry(1.75, 2.25, 32)), hlMat);
    hlMesh.rotation.x = -Math.PI / 2;
    hlMesh.visible = false;
    hlMesh.userData.skipAO = true;
    this.root.add(hlMesh);
    this.dialogueHighlightRing = hlMesh;
  }

  // =========================================================================
  // Quest Transform Visual Sync Helpers (zero allocations)
  // =========================================================================

  private syncFourBridgeVisuals(): void {
    const p = this.fourBridgeProgress;
    for (let i = 0; i < this.fourBridgeCubes.length; i++) {
      const c = this.fourBridgeCubes[i];
      const localT = THREE.MathUtils.clamp((p - c.delayFrac * 0.72) / 0.28, 0, 1);
      if (localT <= 0.001) {
        c.mesh.scale.setScalar(0.001);
        c.mesh.position.y = c.targetY + 1.2;
      } else {
        // Elastic pop-in curve
        const s =
          localT < 0.7
            ? (localT / 0.7) * 1.15
            : 1.15 - ((localT - 0.7) / 0.3) * 0.15;
        c.mesh.scale.setScalar(s);
        c.mesh.position.y = c.targetY + (1 - localT) * 1.1;
      }
    }
  }

  private syncTenRocketVisuals(time: number): void {
    const p = this.tenLaunchProgress;
    const ease = p * p * (3 - 2 * p);
    if (this.tenRocketBodyGroup) {
      const hover = p >= 0.99 ? Math.sin(time * 2.2) * 0.65 : 0;
      const shake = p > 0.02 && p < 0.35 ? Math.sin(time * 48) * 0.08 : 0;
      this.tenRocketBodyGroup.position.set(shake, ease * 38.0 + hover, 0);
      this.tenRocketBodyGroup.rotation.z = p >= 0.99 ? Math.sin(time * 0.9) * 0.04 : 0;
    }
    if (this.tenRocketFlame) {
      const flare = this.tenLaunchActive
        ? 1.7 + Math.sin(time * 32) * 0.35
        : 0.45 + Math.sin(time * 16) * 0.1;
      this.tenRocketFlame.scale.set(this.tenLaunchActive ? 1.25 : 0.75, flare, this.tenLaunchActive ? 1.25 : 0.75);
    }
    for (let i = 0; i < this.tenStarburstRings.length; i++) {
      const ring = this.tenStarburstRings[i];
      if (!this.tenLaunchActive || p >= 0.98) {
        ring.visible = false;
        continue;
      }
      const localP = THREE.MathUtils.clamp((p - i * 0.05) / 0.45, 0, 1);
      ring.visible = localP > 0.01 && localP < 0.99;
      if (ring.visible) {
        const s = 0.6 + localP * 5.2;
        ring.scale.set(s, s, 1);
        ring.position.y = 0.4 + localP * 3.8;
      }
    }
  }

  private syncSevenBridgeVisuals(): void {
    const p = this.sevenBridgeProgress;
    for (let i = 0; i < this.sevenBridgeBands.length; i++) {
      const localT = THREE.MathUtils.clamp((p - i * 0.08) / 0.44, 0.005, 1);
      this.sevenBridgeBands[i].scale.set(1, localT, localT);
    }
  }

  private syncThreeVisuals(time: number): void {
    const p = this.threeProgress;
    if (this.threeGarlandsGroup) {
      const s = Math.max(0.01, p);
      this.threeGarlandsGroup.scale.setScalar(s);
    }
    for (let i = 0; i < this.threeAerialRings.length; i++) {
      const ring = this.threeAerialRings[i];
      ring.visible = this.threeActive;
      if (this.threeActive) {
        ring.scale.setScalar(Math.max(0.01, p));
        ring.rotation.y = time * (1.2 + i * 0.35);
        ring.rotation.x = Math.sin(time * 1.4 + i) * 0.35;
      }
    }
  }

  private syncTwelveVisuals(time: number): void {
    const p = this.twelveProgress;
    const ease = p * p * (3 - 2 * p);
    for (let i = 0; i < this.twelvePillars.length; i++) {
      const pil = this.twelvePillars[i];
      const lift = ease * pil.targetLift;
      pil.shaft.position.y = pil.baseY + lift;
      pil.topper.position.y = pil.baseY + 1.45 + lift + Math.sin(time * 2.4 + i) * 0.08 * ease;
      pil.topper.rotation.y = time * 0.9 + i * 0.5;
    }
    if (this.twelvePillarMat) {
      this.twelvePillarMat.emissiveIntensity = 0.25 + ease * 1.45;
    }
    for (let i = 0; i < this.twelveBlossoms.length; i++) {
      const bl = this.twelveBlossoms[i];
      bl.scale.setScalar(0.35 + ease * 0.85);
      bl.rotation.y = time * 1.4 + i;
    }
  }

  // =========================================================================
  // Async Asset Refresh (GLB Trees & PBR Surfaces)
  // =========================================================================

  public refreshLoadedAssets(): void {
    if (this.disposed) return;

    if (!this.hasSculptedTrees) {
      const hasModels =
        Boolean(AssetLibrary.getExtractedSubGeometry('tree_oak', 'Trunk')) &&
        Boolean(AssetLibrary.getExtractedSubGeometry('tree_oak', 'Canopy')) &&
        Boolean(AssetLibrary.getExtractedSubGeometry('tree_pine', 'Trunk')) &&
        Boolean(AssetLibrary.getExtractedSubGeometry('tree_pine', 'Canopy'));
      if (hasModels) {
        this.populateTrees();
      }
    }

    if (!this.hasPbrApplied && !isSoftwareGpuDetected()) {
      const grassPbr = AssetLibrary.getPbrSet('grass');
      if (grassPbr && this.grassMaterial) {
        this.grassMaterial.normalMap = grassPbr.normal;
        this.grassMaterial.normalScale.set(0.55, 0.55);
        this.grassMaterial.roughnessMap = grassPbr.roughness;
        this.grassMaterial.roughness = 0.9;
        this.grassMaterial.needsUpdate = true;
      }
      const stonePbr = AssetLibrary.getPbrSet('stone');
      if (stonePbr && this.cobbleMaterial) {
        this.cobbleMaterial.normalMap = stonePbr.normal;
        this.cobbleMaterial.normalScale.set(0.5, 0.5);
        this.cobbleMaterial.roughnessMap = stonePbr.roughness;
        this.cobbleMaterial.needsUpdate = true;
      }
      this.hasPbrApplied = Boolean(grassPbr || stonePbr);
    }
  }

  // =========================================================================
  // Frame Update (ZERO per-frame allocations!)
  // =========================================================================

  public update(
    dt: number,
    time: number,
    playerPos: THREE.Vector3,
    _onFoot: boolean,
    befriendedNpcs: ReadonlySet<ExploreNpcId>,
    openedChests: ReadonlySet<string>,
    activatedPadsOrCb?: ReadonlySet<string> | ((buddyPos: THREE.Vector3) => void),
    dialogueHighlightPos?: THREE.Vector3 | null,
    onGreetBuddyCb?: (buddyPos: THREE.Vector3) => void,
    completedShrines?: ReadonlySet<string>
  ): void {
    if (this.disposed) return;
    const clampedDt = Math.min(Math.max(dt, 0), 0.05);

    const activatedPads =
      activatedPadsOrCb && typeof activatedPadsOrCb !== 'function' ? activatedPadsOrCb : undefined;
    const onGreetBuddy =
      typeof activatedPadsOrCb === 'function' ? activatedPadsOrCb : onGreetBuddyCb;

    this.flowerWindUniform.value = time;

    // 1. Water shaders, Sparkle Brook, Waterfall & Fountain
    if (this.waterShaderMat) this.waterShaderMat.uniforms.uTime.value = time;
    if (this.coastalFoamMat) this.coastalFoamMat.uniforms.uTime.value = time;
    if (this.brookWaterMat) this.brookWaterMat.uniforms.uTime.value = time;
    if (this.waterfallShaderMat) this.waterfallShaderMat.uniforms.uTime.value = time;
    if (this.waterfallPoolMat) this.waterfallPoolMat.uniforms.uTime.value = time;
    if (this.fountainWaterMat) this.fountainWaterMat.uniforms.uTime.value = time;

    if (this.fountainCrystal) {
      this.fountainCrystal.rotation.y = time * 1.15;
      this.fountainCrystal.position.y = 4.95 + Math.sin(time * 2.4) * 0.22;
    }
    for (let i = 0; i < this.fountainJetMeshes.length; i++) {
      const pulse = 0.9 + Math.sin(time * 7.5 + i * 1.1) * 0.14;
      this.fountainJetMeshes[i].scale.set(1, pulse, 1);
    }

    // 2. Magic Morph Pad pulsing rings & hologram
    for (let i = 0; i < this.morphRings.length; i++) {
      const ring = this.morphRings[i];
      const s = 1 + Math.sin(time * 3.2 - i * 0.85) * 0.045;
      ring.scale.set(s, s, 1);
      ring.position.y = 0.34 + i * 0.04 + Math.sin(time * 2.8 - i * 0.8) * 0.04;
    }
    if (this.morphHologram) {
      this.morphHologram.rotation.y = time * 0.9;
      this.morphHologram.position.y = 2.45 + Math.sin(time * 2.4) * 0.18;
    }
    if (this.morphCenterOrb) {
      this.morphCenterOrb.position.y = 1.1 + Math.sin(time * 3.6) * 0.12;
    }

    // 3. Dice Pavilion floating giant die
    if (this.diceStageDie) {
      this.diceStageDie.rotation.y = time * 0.55;
      this.diceStageDie.position.y = 6.7 + Math.sin(time * 2.0) * 0.22;
    }

    // 4. Weight Pads & Musical Bounce Pads
    for (let i = 0; i < this.weightPads.length; i++) {
      const wp = this.weightPads[i];
      if (activatedPads) {
        this.applyPadVisualState(wp, activatedPads.has(wp.spec.id));
      }
      const pulse = wp.activated ? 1.02 + Math.sin(time * 4.5 + i) * 0.025 : 1 + Math.sin(time * 2.4 + i) * 0.015;
      wp.outerRing.scale.set(pulse, pulse, 1);
      for (let k = 0; k < wp.cornerCrystals.length; k++) {
        wp.cornerCrystals[k].rotation.y = time * 1.6 + k;
      }
    }

    for (let i = 0; i < this.bouncePads.length; i++) {
      const bp = this.bouncePads[i];
      if (bp.reboundTimer > 0) {
        bp.reboundTimer = Math.max(0, bp.reboundTimer - clampedDt);
        const bounceOffset = Math.sin((bp.reboundTimer / 0.45) * Math.PI * 2) * 0.16;
        bp.starPad.position.y = 0.24 + bounceOffset;
      } else {
        bp.starPad.position.y = 0.24 + (this.bouncePadsActive ? Math.sin(time * 4.0 + bp.phase) * 0.035 : 0);
      }
      if (this.bouncePadsActive) {
        const ringScale = 1 + Math.sin(time * 4.2 + bp.phase) * 0.08;
        bp.pulseRing.scale.set(ringScale, ringScale, 1);
        bp.noteSprite.position.y = 1.35 + Math.sin(time * 3.4 + bp.phase) * 0.25;
      }
    }

    // 5. Quest-Transform Animations
    if (this.fourBridgeActive && this.fourBridgeProgress < 1) {
      this.fourBridgeProgress = Math.min(1, this.fourBridgeProgress + clampedDt / 1.6);
      this.syncFourBridgeVisuals();
    }
    if (this.tenLaunchActive && this.tenLaunchProgress < 1) {
      this.tenLaunchProgress = Math.min(1, this.tenLaunchProgress + clampedDt / 4.2);
    }
    this.syncTenRocketVisuals(time);

    if (this.sevenBridgeActive && this.sevenBridgeProgress < 1) {
      this.sevenBridgeProgress = Math.min(1, this.sevenBridgeProgress + clampedDt / 1.5);
      this.syncSevenBridgeVisuals();
    }
    if (this.fiveLightsActive) {
      for (let i = 0; i < this.fiveSpotBeams.length; i++) {
        const beam = this.fiveSpotBeams[i];
        beam.rotation.z = Math.sin(time * 2.1 + i * 1.4) * 0.38;
        beam.rotation.x = 0.45 + Math.cos(time * 1.6 + i) * 0.18;
      }
    }
    if (this.threeActive) {
      if (this.threeProgress < 1) {
        this.threeProgress = Math.min(1, this.threeProgress + clampedDt / 1.2);
      }
      this.syncThreeVisuals(time);
    }
    if (this.twelveActive) {
      if (this.twelveProgress < 1) {
        this.twelveProgress = Math.min(1, this.twelveProgress + clampedDt / 1.4);
      }
      this.syncTwelveVisuals(time);
    }

    // 6. Floating Sky Balloons
    for (let i = 0; i < this.balloons.length; i++) {
      const b = this.balloons[i];
      b.angle += b.speed * clampedDt;
      b.group.position.set(
        Math.cos(b.angle) * b.radius,
        b.baseY + Math.sin(time * 0.65 + b.phase) * 2.2,
        Math.sin(b.angle) * b.radius
      );
      b.group.rotation.y += 0.12 * clampedDt;
    }

    // 7. Butterflies orbiting flower clusters
    for (let i = 0; i < this.butterflies.length; i++) {
      const bf = this.butterflies[i];
      bf.angle += bf.speed * clampedDt;
      const bx = bf.centerX + Math.cos(bf.angle) * bf.rx;
      const bz = bf.centerZ + Math.sin(bf.angle) * bf.rz;
      const by = bf.baseY + Math.sin(time * 2.8 + bf.phase) * 0.42;
      bf.group.position.set(bx, by, bz);
      bf.group.rotation.y = Math.atan2(-Math.sin(bf.angle) * bf.rx, Math.cos(bf.angle) * bf.rz);
      const flap = Math.sin(time * 18.0 + bf.phase) * 0.85;
      bf.leftWing.rotation.z = flap;
      bf.rightWing.rotation.z = -flap;
    }

    // 8. Drifting Cloud Shadow Decals
    for (let i = 0; i < this.cloudShadows.length; i++) {
      const cs = this.cloudShadows[i];
      cs.x += cs.speedX * clampedDt;
      cs.z += cs.speedZ * clampedDt;
      if (cs.x > 112) cs.x = -112;
      if (cs.z > 112) cs.z = -112;
      const cy = this.sampleBaseGroundHeight(cs.x, cs.z) + 0.08;
      cs.mesh.position.set(cs.x, cy, cs.z);
    }

    // 9. Fading Footprint Decals
    for (let i = 0; i < this.footprints.length; i++) {
      const fp = this.footprints[i];
      if (!fp.active) continue;
      fp.age += clampedDt;
      if (fp.age >= fp.maxAge) {
        fp.active = false;
        fp.mesh.visible = false;
      } else {
        fp.mat.opacity = 0.42 * (1 - fp.age / fp.maxAge);
      }
    }

    // 10. 8 Animated Numberblock NPCs & Quest Beacons
    const yawLerp = 1 - Math.exp(-6.5 * clampedDt);
    for (let i = 0; i < this.npcs.length; i++) {
      const npc = this.npcs[i];
      const dx = playerPos.x - npc.spec.worldX;
      const dz = playerPos.z - npc.spec.worldZ;
      const distSq = dx * dx + dz * dz;

      const isNearWave = distSq <= 144;
      const isNearLook = distSq <= 196;

      const targetYaw = isNearLook ? Math.atan2(dx, dz) : npc.spec.facingRad;
      let diff = targetYaw - npc.currentYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      npc.currentYaw += diff * yawLerp;
      npc.rig.group.rotation.y = npc.currentYaw;

      const anim = resolveExploreAnimState(isNearWave ? 'wave' : 'happy');
      npc.rig.update(clampedDt, time, anim, 0);

      const befriended = befriendedNpcs.has(npc.spec.id);
      npc.uncompletedMarker.visible = !befriended;
      npc.completedMarker.visible = befriended;
      npc.beaconGroup.position.y = npc.baseBeaconY + Math.sin(time * 3.1 + i * 0.9) * 0.18;
      npc.beaconGroup.rotation.y = time * 1.4 + i * 0.6;
    }

    // 11. 6 Mystery Math Chests
    const lidLerp = 1 - Math.exp(-8.5 * clampedDt);
    for (let i = 0; i < this.chests.length; i++) {
      const chest = this.chests[i];
      const opened = openedChests.has(chest.id);
      const targetAngle = opened ? -1.48 : 0;
      chest.lidAngle += (targetAngle - chest.lidAngle) * lidLerp;
      chest.lidPivot.rotation.x = chest.lidAngle;

      chest.questionMark.visible = !opened;
      if (!opened) {
        chest.questionMark.position.y = 1.85 + Math.sin(time * 3.4 + i) * 0.15;
        const pulse = 1 + Math.sin(time * 4.0 + i) * 0.08;
        chest.shimmerRing.scale.set(pulse, pulse, 1);
      } else {
        chest.shimmerRing.scale.set(1, 1, 1);
      }

      chest.treasureGem.visible = opened || chest.lidAngle < -0.25;
      if (chest.treasureGem.visible) {
        chest.treasureGem.position.y = 0.85 + Math.sin(time * 3.6 + i) * 0.14;
        chest.treasureGem.rotation.y = time * 1.8;
      }
    }

    // 12. 24+16 Collectible Numberblobs
    for (let i = 0; i < this.blobs.length; i++) {
      const blob = this.blobs[i];
      if (blob.collected) continue;
      if (blob.realmId) {
        const canSee = this.unlockedRealms.has(blob.realmId);
        blob.mesh.visible = canSee;
        if (!canSee) continue;
      }
      blob.mesh.position.y = blob.baseY + Math.sin(time * 3.8 + blob.phase) * 0.18;
      blob.mesh.rotation.y += 1.45 * clampedDt;
    }

    // 12b. 8 Satellite Realms, Rising Causeway Bridges & 24 Puzzle Shrines
    for (let i = 0; i < this.realms.length; i++) {
      const realm = this.realms[i];
      if (realm.unlocked) {
        if (realm.unlockProgress < 1) {
          realm.unlockProgress = Math.min(1, realm.unlockProgress + clampedDt / 1.15);
        }
        const t = realm.unlockProgress;
        const ease = 1 - Math.pow(1 - t, 3);
        realm.bridgeGroup.visible = true;
        realm.bridgeGroup.position.y = (1 - ease) * -3.6;
        realm.sealedGateGroup.visible = false;
      } else {
        realm.unlockProgress = 0;
        realm.bridgeGroup.visible = false;
        realm.sealedGateGroup.visible = true;
        const pulse = 1 + Math.sin(time * 3.5 + i) * 0.08;
        realm.barrierBeam.scale.set(1, pulse, 1);
      }
      if (realm.landmarkSpinObj) {
        realm.landmarkSpinObj.rotation.y = time * 0.85 + i * 0.7;
      }
      if (realm.landmarkFloatObj) {
        realm.landmarkFloatObj.position.y =
          realm.landmarkFloatBaseY + Math.sin(time * 2.1 + i * 0.8) * 0.28;
      }
      realm.foamRing.rotation.z = time * 0.18 + i;
      const foamS = 1 + Math.sin(time * 2.2 + i) * 0.014;
      realm.foamRing.scale.set(foamS, foamS, 1);
    }

    for (let i = 0; i < this.shrines.length; i++) {
      const sh = this.shrines[i];
      const done = completedShrines ? completedShrines.has(sh.spec.id) : sh.completed;
      sh.completed = done;
      sh.uncompletedMarker.visible = !done;
      sh.completedMarker.visible = done;
      sh.crystalMesh.rotation.y = time * 1.4 + i * 0.5;
      sh.crystalMesh.position.y = 1.65 + Math.sin(time * 2.8 + i * 0.7) * 0.16;
      sh.beaconGroup.position.y = 3.25 + Math.sin(time * 3.1 + i * 0.9) * 0.18;
      sh.beaconGroup.rotation.y = time * 1.45 + i * 0.6;
    }

    // 13. Wandering & Split-Spawned +1/+2/+3 Combine Buddies
    for (let i = 0; i < this.buddies.length; i++) {
      const b = this.buddies[i];

      if (!b.isSplitSpawned && b.index >= this.configuredRoamingCount) {
        if (b.active || b.rig.group.visible) {
          b.active = false;
          b.rig.group.visible = false;
          b.shadowMesh.visible = false;
          b.badgeSprite.visible = false;
        }
        continue;
      }

      if (b.consumed) {
        if (!b.isSplitSpawned && b.respawnTimer > 0) {
          b.respawnTimer -= clampedDt;
          if (b.respawnTimer <= 0) {
            b.respawnTimer = 0;
            b.consumed = false;
            b.active = true;
            b.rig.group.visible = true;
            b.shadowMesh.visible = true;
            b.badgeSprite.visible = true;
          }
        }
        continue;
      }

      if (b.pickupCooldown > 0) b.pickupCooldown = Math.max(0, b.pickupCooldown - clampedDt);
      if (b.spawnCooldown > 0) b.spawnCooldown = Math.max(0, b.spawnCooldown - clampedDt);
      if (b.greetCooldown > 0) b.greetCooldown = Math.max(0, b.greetCooldown - clampedDt);

      // Airborne launch physics for split-spawned & bounced buddies
      if (b.isAirborne) {
        b.velY -= 26.0 * clampedDt;
        b.x += b.velX * clampedDt;
        b.z += b.velZ * clampedDt;
        b.y += b.velY * clampedDt;

        const rClamp = Math.hypot(b.x, b.z);
        if (rClamp > 88.0) {
          b.x *= 88.0 / rClamp;
          b.z *= 88.0 / rClamp;
        }
        const groundY = this.sampleTerrainHeight(b.x, b.z);
        if (b.y <= groundY) {
          b.y = groundY;
          if (b.velY < -4.0) {
            b.velY = -b.velY * 0.32;
            b.velX *= 0.45;
            b.velZ *= 0.45;
          } else {
            b.velY = 0;
            b.velX = 0;
            b.velZ = 0;
            b.isAirborne = false;
            if (b.patrolMode === 'ring') {
              b.centerX = 0;
              b.centerZ = 0;
              b.angle = Math.atan2(b.z, b.x);
              b.radius = THREE.MathUtils.clamp(Math.hypot(b.x, b.z), 46, 59);
            } else {
              b.centerX = b.x;
              b.centerZ = b.z;
              b.angle = 0;
            }
          }
        }
        b.rig.group.position.set(b.x, b.y, b.z);
        b.shadowMesh.position.set(b.x, groundY + 0.05, b.z);
        b.badgeSprite.position.set(b.x, b.y + b.rig.totalHeight + 0.85 + Math.sin(time * 3.4 + b.phase) * 0.08, b.z);
        b.rig.update(clampedDt, time, resolveExploreAnimState('hop'), 0);
        continue;
      }

      const dx = playerPos.x - b.x;
      const dz = playerPos.z - b.z;
      const distSq = dx * dx + dz * dz;
      const nearPlayer = distSq <= 49.0;

      if (nearPlayer) {
        if (!b.isWaving && b.greetCooldown <= 0) {
          b.greetCooldown = 6.5;
          if (onGreetBuddy) {
            this.scratchVecA.set(b.x, b.y + 0.9, b.z);
            onGreetBuddy(this.scratchVecA);
          }
        }
        b.isWaving = true;
        const targetYaw = Math.atan2(dx, dz);
        let diff = targetYaw - b.currentYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        b.currentYaw += diff * yawLerp;
        b.rig.group.rotation.y = b.currentYaw;
        b.rig.update(clampedDt, time, resolveExploreAnimState('wave'), 0);
      } else {
        b.isWaving = false;
        b.angle += b.angularSpeed * clampedDt;
        const nx = b.centerX + Math.cos(b.angle) * b.radius;
        const nz = b.centerZ + Math.sin(b.angle) * b.radius;
        const ny = this.sampleTerrainHeight(nx, nz);
        const dir = b.angularSpeed >= 0 ? 1 : -1;
        const walkYaw = Math.atan2(-dir * Math.sin(b.angle), dir * Math.cos(b.angle));

        let diff = walkYaw - b.currentYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        b.currentYaw += diff * yawLerp;

        b.x = nx;
        b.y = ny;
        b.z = nz;
        b.rig.group.position.set(nx, ny, nz);
        b.rig.group.rotation.y = b.currentYaw;
        b.shadowMesh.position.set(nx, ny + 0.05, nz);
        b.rig.update(clampedDt, time, resolveExploreAnimState('walk'), 0, 0.85);
      }

      b.badgeSprite.position.set(
        b.x,
        b.y + b.rig.totalHeight + 0.85 + Math.sin(time * 3.4 + b.phase) * 0.08,
        b.z
      );
    }

    // 14. Floating 3D Dialogue Math Blocks & Highlight Ring
    if (this.dialogueGroup && this.dialogueGroup.visible) {
      this.dialogueGroup.position.y = this.dialogueBasePos.y + Math.sin(time * 2.5) * 0.14;
      const toCamYaw = Math.atan2(
        playerPos.x - this.dialogueBasePos.x,
        playerPos.z - this.dialogueBasePos.z
      );
      this.dialogueGroup.rotation.y = toCamYaw + Math.sin(time * 1.1) * 0.16;
      if (this.dialogueDiceMesh && this.dialogueDiceMesh.visible) {
        this.dialogueDiceMesh.rotation.y = Math.sin(time * 1.5) * 0.35;
        this.dialogueDiceMesh.rotation.x = Math.cos(time * 1.2) * 0.15;
      }
      if (this.dialogueQuestionMesh && this.dialogueQuestionMesh.visible) {
        this.dialogueQuestionMesh.rotation.y = time * 2.0;
      }
    }

    if (this.dialogueHighlightRing) {
      if (dialogueHighlightPos) {
        const hy = this.sampleTerrainHeight(dialogueHighlightPos.x, dialogueHighlightPos.z);
        this.dialogueHighlightRing.visible = true;
        this.dialogueHighlightRing.position.set(dialogueHighlightPos.x, hy + 0.07, dialogueHighlightPos.z);
        const hs = 1 + Math.sin(time * 4.2) * 0.09;
        this.dialogueHighlightRing.scale.set(hs, hs, 1);
      } else {
        this.dialogueHighlightRing.visible = false;
      }
    }
  }

  // =========================================================================
  // Clean Memory Disposal
  // =========================================================================

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.onAssetReadyUnsub();

    this.root.removeFromParent();

    for (const rig of this.ownedRigs) {
      rig.group.removeFromParent();
      rig.dispose();
    }
    this.ownedRigs.length = 0;

    const geos = new Set<THREE.BufferGeometry>(this.ownedGeometries);
    const mats = new Set<THREE.Material>(this.ownedMaterials);
    const texs = new Set<THREE.Texture>(this.ownedTextures);

    this.root.traverse((obj) => {
      if (
        obj instanceof THREE.Mesh ||
        obj instanceof THREE.InstancedMesh ||
        obj instanceof THREE.Sprite
      ) {
        if ('geometry' in obj && obj.geometry && !AssetLibrary.isSharedAsset(obj.geometry)) {
          geos.add(obj.geometry);
        }
        const matList = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of matList) {
          if (m && !AssetLibrary.isSharedAsset(m)) {
            mats.add(m);
          }
        }
      }
    });

    for (const g of geos) {
      if (!AssetLibrary.isSharedAsset(g)) g.dispose();
    }
    for (const m of mats) {
      const anyMat = m as unknown as {
        map?: THREE.Texture | null;
        normalMap?: THREE.Texture | null;
        roughnessMap?: THREE.Texture | null;
        emissiveMap?: THREE.Texture | null;
      };
      for (const t of [anyMat.map, anyMat.normalMap, anyMat.roughnessMap, anyMat.emissiveMap]) {
        if (t && !AssetLibrary.isSharedAsset(t)) texs.add(t);
      }
      if (!AssetLibrary.isSharedAsset(m)) m.dispose();
    }
    for (const t of texs) {
      if (!AssetLibrary.isSharedAsset(t)) t.dispose();
    }

    this.ownedGeometries.length = 0;
    this.ownedMaterials.length = 0;
    this.ownedTextures.length = 0;
    this.npcs.length = 0;
    this.chests.length = 0;
    this.buddies.length = 0;
    this.blobs.length = 0;
    this.balloons.length = 0;
    this.butterflies.length = 0;
    this.cloudShadows.length = 0;
    this.footprints.length = 0;
    this.weightPads.length = 0;
    this.bouncePads.length = 0;
    this.realms.length = 0;
    this.shrines.length = 0;
    this.unlockedRealms.clear();
    this.colliders.length = 0;
    this.morphRings.length = 0;
    this.fountainJetMeshes.length = 0;
    this.fourBridgeCubes.length = 0;
    this.tenStarburstRings.length = 0;
    this.sevenBridgeBands.length = 0;
    this.fiveSpotBeams.length = 0;
    this.threeAerialRings.length = 0;
    this.twelvePillars.length = 0;
    this.twelveBlossoms.length = 0;
    this.dialogueCubePool.length = 0;
    this.dialogueColorMats.clear();
    this.dialogueDiceMatSets.length = 0;
    this.buddyBadgeMaterials.clear();
    this.transformedDistricts.clear();

    this.waterShaderMat = null;
    this.coastalFoamMat = null;
    this.brookWaterMat = null;
    this.waterfallShaderMat = null;
    this.waterfallPoolMat = null;
    this.fountainWaterMat = null;
    this.grassMaterial = null;
    this.cobbleMaterial = null;
    this.treesGroup = null;
    this.fourBridgeGroup = null;
    this.tenRocketBodyGroup = null;
    this.tenRocketFlame = null;
    this.sevenBridgeGroup = null;
    this.threeGarlandsGroup = null;
    this.twelvePillarMat = null;
    this.dialogueGroup = null;
    this.dialogueEmptySlotMat = null;
    this.dialogueGoldMat = null;
    this.dialogueDiceMesh = null;
    this.dialogueQuestionMesh = null;
    this.dialogueHighlightRing = null;
  }
}
