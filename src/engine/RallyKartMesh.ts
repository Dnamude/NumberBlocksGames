import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { NUMBERBLOCK_SPECS } from '../data/numberblocks';
import { isSoftwareGpuDetected } from '../platform/capabilities';
import {
  KartSuspensionTelemetry,
  ModelKey,
  NumberblockId,
  NumberblockLayoutOverride,
} from '../types/game';
import {
  createContactShadowTexture,
  createDiceFaceTexture,
  createNumberBadgeTexture,
} from '../utils/textures';
import { AssetLibrary } from './AssetLibrary';
import { applyPixarRimShader, NumberblockAnimState, NumberblockRig } from './NumberblockMesh';

const RAINBOW_COLORS = [
  '#E53935', // Red
  '#FB8C00', // Orange
  '#FDD835', // Yellow
  '#43A047', // Green
  '#29B6F6', // Blue
  '#5C6BC0', // Indigo
  '#AB47BC', // Violet
] as const;

let cachedHeadlightBeamAlpha: THREE.CanvasTexture | null = null;
function getHeadlightBeamAlphaTexture(): THREE.CanvasTexture {
  if (cachedHeadlightBeamAlpha) return cachedHeadlightBeamAlpha;
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // ConeGeometry UV v=1 is apex (lens, canvas y=0) and v=0 is open far end (canvas y=64)
    const grad = ctx.createLinearGradient(0, 0, 0, 64);
    grad.addColorStop(0.0, 'rgb(255,255,255)');
    grad.addColorStop(0.28, 'rgb(165,165,165)');
    grad.addColorStop(0.62, 'rgb(52,52,52)');
    grad.addColorStop(0.88, 'rgb(10,10,10)');
    grad.addColorStop(1.0, 'rgb(0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 16, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  cachedHeadlightBeamAlpha = tex;
  return tex;
}

function getSmartDriverBlockSize(id: NumberblockId): number {
  switch (id) {
    case 1:
      return 0.54;
    case 2:
      return 0.48;
    case 3:
      return 0.42;
    case 4:
      return 0.44;
    case 5:
      return 0.33;
    case 6:
      return 0.38;
    case 7:
      return 0.27;
    case 8:
      return 0.34;
    case 9:
      return 0.33;
    case 10:
      return 0.31;
    case 11:
      return 0.29;
    case 12:
      return 0.34;
    case 13:
      return 0.28;
    case 14:
      return 0.28;
    case 15:
      return 0.3;
    case 16:
      return 0.35;
    case 17:
      return 0.28;
    case 18:
      return 0.29;
    case 19:
      return 0.28;
    case 20:
      return 0.32;
    default:
      return 0.3;
  }
}

function createStarShape(outerRadius: number, innerRadius: number, points = 5): THREE.Shape {
  const shape = new THREE.Shape();
  const step = Math.PI / points;
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerRadius : innerRadius;
    const angle = i * step + Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

function createDominoMaskShape(width: number, height: number): THREE.Shape {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw + 0.04, hh);
  shape.quadraticCurveTo(0, hh * 0.62, hw - 0.04, hh);
  shape.quadraticCurveTo(hw + 0.06, 0, hw - 0.04, -hh);
  shape.quadraticCurveTo(0, -hh * 0.52, -hw + 0.04, -hh);
  shape.quadraticCurveTo(-hw - 0.06, 0, -hw + 0.04, hh);
  shape.closePath();
  return shape;
}

interface WheelSpinEntry {
  pivot: THREE.Group;
  radius: number;
}

interface WheelSuspensionRecord {
  pivot: THREE.Group;
  restY: number;
  isFront: boolean;
  sideSign: number;
  currentOffset: number;
  strut?: THREE.Object3D;
  strutBaseScaleY?: number;
}

interface WheelConfig {
  x: number;
  y: number;
  z: number;
  radius: number;
  width: number;
  rimColor: string;
  hubColor?: string;
  isFront: boolean;
  centerMounted?: boolean;
  treadStuds?: boolean;
  glowingRim?: boolean;
}

interface OctoLegEntry {
  pivot: THREE.Group;
  side: number;
  index: number;
  baseRotZ: number;
}

interface SharedCarMaterials {
  body: THREE.MeshStandardMaterial;
  stripe: THREE.MeshStandardMaterial;
  accent: THREE.MeshStandardMaterial;
  darkFrame: THREE.MeshStandardMaterial;
  chrome: THREE.MeshStandardMaterial;
  cushion: THREE.MeshStandardMaterial;
  tire: THREE.MeshStandardMaterial;
  headlight: THREE.MeshStandardMaterial;
}

interface CachedModelBounds {
  size: THREE.Vector3;
  center: THREE.Vector3;
  minY: number;
}

const modelBoundsCache = new Map<ModelKey, CachedModelBounds>();

let cachedGridStrutGeom: THREE.CylinderGeometry | null = null;
function getGridStrutGeometry(): THREE.CylinderGeometry {
  if (!cachedGridStrutGeom) {
    cachedGridStrutGeom = new THREE.CylinderGeometry(0.055, 0.055, 0.42, 8);
    cachedGridStrutGeom.translate(0, 0.21, 0);
    cachedGridStrutGeom.userData.sharedAsset = true;
  }
  return cachedGridStrutGeom;
}

let cachedUnitTireCylGeom: THREE.CylinderGeometry | null = null;
function getUnitTireCylGeom(): THREE.CylinderGeometry {
  if (!cachedUnitTireCylGeom) {
    cachedUnitTireCylGeom = new THREE.CylinderGeometry(1, 1, 1, 16);
    cachedUnitTireCylGeom.userData.sharedAsset = true;
  }
  return cachedUnitTireCylGeom;
}

let cachedUnitRimCylGeom: THREE.CylinderGeometry | null = null;
function getUnitRimCylGeom(): THREE.CylinderGeometry {
  if (!cachedUnitRimCylGeom) {
    cachedUnitRimCylGeom = new THREE.CylinderGeometry(1, 1, 1, 14);
    cachedUnitRimCylGeom.userData.sharedAsset = true;
  }
  return cachedUnitRimCylGeom;
}

let cachedUnitSidewallTorusGeom: THREE.TorusGeometry | null = null;
function getUnitSidewallTorusGeom(): THREE.TorusGeometry {
  if (!cachedUnitSidewallTorusGeom) {
    cachedUnitSidewallTorusGeom = new THREE.TorusGeometry(0.74, 0.25, 6, 16);
    cachedUnitSidewallTorusGeom.userData.sharedAsset = true;
  }
  return cachedUnitSidewallTorusGeom;
}

let cachedUnitHubSphereGeom: THREE.SphereGeometry | null = null;
function getUnitHubSphereGeom(): THREE.SphereGeometry {
  if (!cachedUnitHubSphereGeom) {
    cachedUnitHubSphereGeom = new THREE.SphereGeometry(1, 8, 6);
    cachedUnitHubSphereGeom.userData.sharedAsset = true;
  }
  return cachedUnitHubSphereGeom;
}

let cachedUnitStudBoxGeom: THREE.BoxGeometry | null = null;
function getUnitStudBoxGeom(): THREE.BoxGeometry {
  if (!cachedUnitStudBoxGeom) {
    cachedUnitStudBoxGeom = new THREE.BoxGeometry(1, 1, 1);
    cachedUnitStudBoxGeom.userData.sharedAsset = true;
  }
  return cachedUnitStudBoxGeom;
}

let cachedUnitSpokeBarGeom: THREE.BoxGeometry | null = null;
function getUnitSpokeBarGeom(): THREE.BoxGeometry {
  if (!cachedUnitSpokeBarGeom) {
    cachedUnitSpokeBarGeom = new THREE.BoxGeometry(1, 1, 1);
    cachedUnitSpokeBarGeom.userData.sharedAsset = true;
  }
  return cachedUnitSpokeBarGeom;
}

function getModelBounds(key: ModelKey): CachedModelBounds | null {
  const cached = modelBoundsCache.get(key);
  if (cached) return cached;
  const proto = AssetLibrary.getModelScene(key);
  if (!proto) return null;
  const box = new THREE.Box3().setFromObject(proto);
  if (box.isEmpty()) return null;
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  const entry: CachedModelBounds = { size, center, minY: box.min.y };
  modelBoundsCache.set(key, entry);
  return entry;
}

function tagTransparentMeshesSkipAO(root: THREE.Object3D): void {
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      if (
        m &&
        (m.transparent ||
          m.opacity < 1.0 ||
          ((m as THREE.MeshPhysicalMaterial).transmission ?? 0) > 0)
      ) {
        mesh.userData.skipAO = true;
        break;
      }
    }
  });
}

function makeToyMaterial(
  params: THREE.MeshPhysicalMaterialParameters,
  usePhysical: boolean
): THREE.MeshStandardMaterial {
  if (usePhysical) {
    return new THREE.MeshPhysicalMaterial(params);
  }
  const {
    clearcoat: _clearcoat,
    clearcoatRoughness: _clearcoatRoughness,
    sheen: _sheen,
    sheenRoughness: _sheenRoughness,
    sheenColor: _sheenColor,
    ior: _ior,
    reflectivity: _reflectivity,
    ...stdParams
  } = params;
  return new THREE.MeshStandardMaterial(stdParams);
}

/**
 * Expressive 3D Numberblock flight actor used both when blocks/wheels pop off
 * during subtraction/division (`mode === 'pop'`) and when friendly Numberblocks
 * leap onto the player's kart during addition/multiplication (`mode === 'leap'`).
 */
export function createPoppedNumberblockActor(
  id: NumberblockId,
  mode: 'pop' | 'leap' = 'pop'
): THREE.Group {
  const group = new THREE.Group();
  group.name = `popped-numberblock-${id}-${mode}`;

  const spec = NUMBERBLOCK_SPECS[id];
  const blockSize = id >= 10 ? 0.25 : id >= 6 ? 0.3 : mode === 'leap' ? 0.35 : 0.34;
  const miniBlock = new NumberblockRig(
    id,
    blockSize,
    undefined,
    isSoftwareGpuDetected() ? 'grid' : 'hero'
  );

  // Pose hero close-up expressions cleanly with eyes wide open:
  // 'leap' = excited arms raised cheering, 'pop' = arms stretched out tumbling
  if (mode === 'leap') {
    miniBlock.update(0, Math.PI / 24 - id * 0.93, 'celebrate');
    miniBlock.group.position.set(0, -miniBlock.totalHeight * 0.45, 0);
  } else {
    miniBlock.update(0, 0.15 - id * 0.93, 'bump');
    miniBlock.group.position.set(-0.2, -miniBlock.totalHeight * 0.35, 0);
  }
  group.add(miniBlock.group);

  if (mode === 'leap') {
    // Glowing HDR ring + orbiting star halo that shimmers under selective bloom (threshold 1.28)
    const spanCols = Math.max(1, spec.columns);
    const haloRadius = Math.max(0.56, Math.max(miniBlock.totalHeight, spanCols * blockSize) * 0.58);

    const haloGroup = new THREE.Group();
    haloGroup.rotation.set(Math.PI * 0.36, 0.18, 0);

    const haloMat = new THREE.MeshStandardMaterial({
      color: '#FFF9C4',
      emissive: spec.primaryColor,
      emissiveIntensity: 1.9,
      roughness: 0.14,
      metalness: 0.2,
      transparent: true,
      opacity: 0.92,
    });

    const haloRing = new THREE.Mesh(
      new THREE.TorusGeometry(haloRadius, 0.03, 10, 32),
      haloMat
    );
    haloRing.castShadow = false;
    haloRing.userData.skipAO = true;
    haloGroup.add(haloRing);

    const starGeo = new THREE.ExtrudeGeometry(createStarShape(0.11, 0.048, 5), {
      depth: 0.03,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.006,
      bevelSegments: 1,
    });
    starGeo.center();

    const starMat = new THREE.MeshStandardMaterial({
      color: '#FFFDE7',
      emissive: '#FFD54F',
      emissiveIntensity: 1.9,
      roughness: 0.12,
      metalness: 0.25,
    });

    const starCount = 5;
    for (let i = 0; i < starCount; i++) {
      const ang = (i / starCount) * Math.PI * 2;
      const star = new THREE.Mesh(starGeo, starMat);
      star.position.set(Math.cos(ang) * haloRadius, Math.sin(ang) * haloRadius, 0);
      star.rotation.z = ang;
      star.castShadow = false;
      haloGroup.add(star);
    }

    group.add(haloGroup);
    return group;
  }

  // Chunky loose toy tire beside the popped Numberblock during split/subtraction
  const wheelGroup = new THREE.Group();
  wheelGroup.position.set(0.24, -0.04, 0.04);
  wheelGroup.rotation.set(0.22, 0.35, -0.18);

  const usePhysical = !isSoftwareGpuDetected();
  const tireMat = makeToyMaterial(
    {
      color: '#21252D',
      roughness: 0.72,
      clearcoat: 0.12,
    },
    usePhysical
  );
  const rimColor = spec.id === 10 ? '#E53935' : spec.primaryColor;
  const rimMat = makeToyMaterial(
    {
      color: rimColor,
      emissive: rimColor,
      emissiveIntensity: 1.35,
      clearcoat: 0.72,
      roughness: 0.2,
    },
    usePhysical
  );
  const chromeMat = makeToyMaterial(
    {
      color: '#ECEFF1',
      metalness: 0.65,
      roughness: 0.2,
      clearcoat: 0.5,
    },
    usePhysical
  );

  const radius = 0.22;
  const width = 0.18;

  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 20), tireMat);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  wheelGroup.add(tire);

  const sidewall = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.74, radius * 0.25, 8, 20),
    tireMat
  );
  sidewall.rotation.y = Math.PI / 2;
  wheelGroup.add(sidewall);

  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, width + 0.015, 16),
    rimMat
  );
  rim.rotation.z = Math.PI / 2;
  wheelGroup.add(rim);

  for (const side of [-1, 1]) {
    const hub = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.26, 10, 10), chromeMat);
    hub.scale.set(0.55, 1, 1);
    hub.position.x = side * (width * 0.5 + 0.008);
    wheelGroup.add(hub);
  }

  group.add(wheelGroup);
  return group;
}

export class RallyKartRig {
  public readonly group: THREE.Group;
  public readonly chassisGroup: THREE.Group;
  public readonly wheelsGroup: THREE.Group;
  public readonly driverMount: THREE.Group;
  public driverRig: NumberblockRig;
  public driverOccupied = true;
  public readonly wheels: THREE.Group[] = [];
  public readonly steeringWheel: THREE.Group;
  public currentId: NumberblockId;

  private static readonly activeRigs = new Set<RallyKartRig>();

  private readonly frontWheelSteerPivots: THREE.Group[] = [];
  private readonly wheelSpinEntries: WheelSpinEntry[] = [];
  private readonly wheelSuspensionRecords: WheelSuspensionRecord[] = [];
  private readonly wheelHighlightMats: Array<{
    rimMat: THREE.MeshStandardMaterial;
    spokeMat: THREE.MeshStandardMaterial;
    tireMat: THREE.MeshStandardMaterial;
    baseRimEmissive: number;
    baseRimEmissiveIntensity: number;
  }> = [];
  private readonly flashChassisMaterials: Array<{
    mat: THREE.MeshStandardMaterial;
    baseEmissive: THREE.Color;
    baseIntensity: number;
  }> = [];
  private readonly disposableTextures: THREE.Texture[] = [];
  private readonly contactShadowMesh: THREE.Mesh;
  private readonly contactShadowMaterial: THREE.MeshBasicMaterial;
  private readonly headlightCones: THREE.Mesh[] = [];
  private readonly headlightConeMaterials: THREE.MeshBasicMaterial[] = [];
  private readonly underglowRing: THREE.Mesh;
  private readonly underglowMaterial: THREE.MeshStandardMaterial;
  private readonly shieldMesh: THREE.Mesh;
  private readonly shieldMaterial: THREE.MeshStandardMaterial;
  private heroSpotLight: THREE.SpotLight | null = null;
  private heroSpotTarget: THREE.Object3D | null = null;
  private nightLightIntensity = 0;

  private pedalCrankPivot: THREE.Group | null = null;
  private leftPedalArm: THREE.Group | null = null;
  private rightPedalArm: THREE.Group | null = null;
  private isHandlebarSteer = false;
  private steeringWheelTiltX = 0.54;
  private steeringWheelRadius = 0.185;
  private readonly wheelLocalCenterScratch = new THREE.Vector3();

  // Character-specific animated extras
  private jesterTailFin: THREE.Group | null = null;
  private luckyStarFlag: THREE.Group | null = null;
  private rainbowArch: THREE.Group | null = null;
  private octoLegs: OctoLegEntry[] = [];
  private sneezePipes: THREE.Group[] = [];
  private rocketFlames: THREE.Mesh[] = [];
  private boostAfterburners: THREE.Mesh[] = [];
  private boostAfterburnerGroup: THREE.Group | null = null;

  private wheelDistance = 0;
  private pedalAngle = 0;
  private swapPopTimer = 0;
  private happyHopTimer = 0;
  private transformFlashTimer = 0;
  private transformBounceTimer = 0;
  private readonly transformFlashColor = new THREE.Color('#FFD54F');
  private readonly tempFlashColor = new THREE.Color();
  private highlightedWheelIndex: number | null = null;
  private smoothedSteer = 0;
  private smoothedAirborne = 0;
  private smoothedPhysicsPitch = 0;
  private smoothedPhysicsRoll = 0;

  // Spring-driven landing squash-and-stretch (~0.8 Y squash -> ~1.1 rebound settling in ~280ms)
  private landingSquashPos = 0;
  private landingSquashVel = 0;
  private landingAutoDebounce = 0;
  private wasAirborneKart = false;
  private peakAirAltitude = 0;

  // Longitudinal brake / boost weight-transfer pitch state
  private prevSpeed = 0;
  private smoothedLongAccel = 0;
  private usedProceduralFallback = false;
  private static upgradeHookInstalled = false;
  private static upgradeDebounceTimer: number | null = null;

  private disposed = false;
  private readonly detailLevel: 'hero' | 'grid';
  private strutCount = 0;

  private roundedBox(w: number, h: number, d: number, radius: number): RoundedBoxGeometry {
    return new RoundedBoxGeometry(w, h, d, this.detailLevel === 'grid' ? 1 : 2, radius);
  }

  private usePhysical(): boolean {
    return this.detailLevel === 'hero' && !isSoftwareGpuDetected();
  }

  private toyMat(params: THREE.MeshPhysicalMaterialParameters): THREE.MeshStandardMaterial {
    return makeToyMaterial(params, this.usePhysical());
  }

  private applyRimIfPhysical(mat: THREE.MeshStandardMaterial): void {
    if (mat instanceof THREE.MeshPhysicalMaterial) {
      applyPixarRimShader(mat);
    }
  }

  constructor(id: NumberblockId, detailLevel: 'hero' | 'grid' = 'hero') {
    this.currentId = id;
    this.detailLevel = detailLevel;
    RallyKartRig.activeRigs.add(this);
    RallyKartRig.ensureAssetUpgradeListener();

    this.group = new THREE.Group();
    this.group.name = `rally-kart-${id}`;

    // Grounded soft contact shadow disc mounted on this.group at road level
    const shadowTex = createContactShadowTexture();
    this.contactShadowMaterial = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.contactShadowMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 3.8),
      this.contactShadowMaterial
    );
    this.contactShadowMesh.rotation.x = -Math.PI / 2;
    this.contactShadowMesh.position.set(0, 0.03, 0);
    this.contactShadowMesh.renderOrder = 1;
    this.contactShadowMesh.userData.skipAO = true;
    this.group.add(this.contactShadowMesh);

    // Character-colored neon underglow ring hovering cleanly at road level
    const initialSpec = NUMBERBLOCK_SPECS[id];
    this.underglowMaterial = new THREE.MeshStandardMaterial({
      color: initialSpec.primaryColor,
      emissive: initialSpec.primaryColor,
      emissiveIntensity: 1.85,
      roughness: 0.25,
      metalness: 0.1,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.underglowRing = new THREE.Mesh(
      new THREE.RingGeometry(0.68, 1.08, 36),
      this.underglowMaterial
    );
    this.underglowRing.rotation.x = -Math.PI / 2;
    this.underglowRing.scale.set(1.0, 1.28, 1.0);
    this.underglowRing.position.set(0, 0.05, 0);
    this.underglowRing.renderOrder = 2;
    this.underglowRing.visible = false;
    this.underglowRing.userData.skipAO = true;
    this.group.add(this.underglowRing);

    this.shieldMaterial = new THREE.MeshStandardMaterial({
      color: '#FFF5FF',
      emissive: '#64B5F6',
      emissiveIntensity: 0.55,
      roughness: 0.14,
      metalness: 0.15,
      transparent: true,
      opacity: 0.30,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    this.shieldMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.85, 22, 16),
      this.shieldMaterial
    );
    this.shieldMesh.scale.set(1.05, 1.15, 1.25);
    this.shieldMesh.position.set(0, 1.45, 0);
    this.shieldMesh.userData.skipAO = true;
    this.shieldMesh.castShadow = false;
    this.shieldMesh.receiveShadow = false;
    this.shieldMesh.visible = false;
    this.group.add(this.shieldMesh);

    this.wheelsGroup = new THREE.Group();
    this.wheelsGroup.name = 'kart-wheels';
    this.group.add(this.wheelsGroup);

    this.chassisGroup = new THREE.Group();
    this.group.add(this.chassisGroup);

    this.steeringWheel = new THREE.Group();
    this.driverMount = new THREE.Group();

    this.driverRig = new NumberblockRig(id, getSmartDriverBlockSize(id), undefined, this.detailLevel);
    this.buildVehicleForId(id);
  }

  public setDriverOccupied(occupied: boolean): void {
    this.driverOccupied = occupied;
    this.driverRig.root.visible = occupied;
  }

  public setDriver(newId: NumberblockId): void {
    if (newId === this.currentId) {
      this.driverRig.root.visible = this.driverOccupied;
      this.swapPopTimer = 0.35;
      return;
    }

    this.currentId = newId;
    this.group.name = `rally-kart-${newId}`;

    // Remove and dispose old driver cleanly before disposing chassis contents
    this.driverMount.remove(this.driverRig.group);
    this.driverRig.dispose();

    this.disposeChassisContents();

    // Build new driver + bespoke N-wheel car
    this.driverRig = new NumberblockRig(newId, getSmartDriverBlockSize(newId), undefined, this.detailLevel);
    this.driverRig.root.visible = this.driverOccupied;
    this.buildVehicleForId(newId);

    // Trigger joyful springy pop-in animation
    this.swapPopTimer = 0.42;
  }

  private static ensureAssetUpgradeListener(): void {
    if (RallyKartRig.upgradeHookInstalled) return;
    RallyKartRig.upgradeHookInstalled = true;
    AssetLibrary.onAssetUpgraded((ev) => {
      if (ev.kind !== 'model') return;
      // Debounce rapid back-to-back GLB completions so active fallback karts hot-swap cleanly once
      if (RallyKartRig.upgradeDebounceTimer !== null) {
        window.clearTimeout(RallyKartRig.upgradeDebounceTimer);
      }
      RallyKartRig.upgradeDebounceTimer = window.setTimeout(() => {
        RallyKartRig.upgradeDebounceTimer = null;
        for (const rig of RallyKartRig.activeRigs) {
          if (rig.usedProceduralFallback) {
            rig.refreshSculptedGeometry();
          }
        }
      }, 120);
    });
  }

  public static refreshAllActiveKarts(): void {
    for (const rig of RallyKartRig.activeRigs) {
      rig.refreshSculptedGeometry();
    }
  }

  public refreshSculptedGeometry(): void {
    if (this.disposed || this.detailLevel === 'grid' || this.highlightedWheelIndex !== null) return;
    this.driverMount.remove(this.driverRig.group);
    this.disposeChassisContents();
    this.usedProceduralFallback = false;
    this.buildVehicleForId(this.currentId);
    this.driverRig.root.visible = this.driverOccupied;
  }

  private createSharedMaterials(id: NumberblockId): SharedCarMaterials {
    const spec = NUMBERBLOCK_SPECS[id];
    if (this.detailLevel === 'grid' || isSoftwareGpuDetected()) {
      return {
        body: new THREE.MeshStandardMaterial({
          color: spec.kartColor,
          roughness: 0.24,
          metalness: 0.22,
          envMapIntensity: 1.35,
        }),
        stripe: new THREE.MeshStandardMaterial({
          color: spec.kartStripeColor,
          roughness: 0.24,
          metalness: 0.22,
          envMapIntensity: 1.35,
        }),
        accent: new THREE.MeshStandardMaterial({
          color: spec.accentColor,
          roughness: 0.24,
          metalness: 0.22,
          envMapIntensity: 1.25,
        }),
        darkFrame: new THREE.MeshStandardMaterial({
          color: '#263238',
          roughness: 0.42,
          metalness: 0.28,
        }),
        chrome: new THREE.MeshStandardMaterial({
          color: '#ECEFF1',
          metalness: 0.94,
          roughness: 0.14,
        }),
        cushion: new THREE.MeshStandardMaterial({
          color: '#37474F',
          roughness: 0.58,
        }),
        tire: new THREE.MeshStandardMaterial({
          color: '#21252D',
          roughness: 0.82,
        }),
        headlight: new THREE.MeshStandardMaterial({
          color: '#FFFDE7',
          emissive: '#FFF59D',
          emissiveIntensity: 1.65,
          roughness: 0.12,
        }),
      };
    }

    const body = new THREE.MeshPhysicalMaterial({
      color: spec.kartColor,
      clearcoat: 1.0,
      clearcoatRoughness: 0.09,
      roughness: 0.24,
      metalness: 0.22,
      envMapIntensity: 1.35,
    });
    applyPixarRimShader(body);

    const stripe = new THREE.MeshPhysicalMaterial({
      color: spec.kartStripeColor,
      clearcoat: 1.0,
      clearcoatRoughness: 0.09,
      roughness: 0.24,
      metalness: 0.22,
      envMapIntensity: 1.35,
    });
    applyPixarRimShader(stripe);

    const accent = new THREE.MeshPhysicalMaterial({
      color: spec.accentColor,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
      roughness: 0.24,
      metalness: 0.22,
      envMapIntensity: 1.25,
    });
    applyPixarRimShader(accent);

    return {
      body,
      stripe,
      accent,
      darkFrame: new THREE.MeshPhysicalMaterial({
        color: '#263238',
        clearcoat: 0.32,
        roughness: 0.42,
        metalness: 0.28,
      }),
      chrome: new THREE.MeshPhysicalMaterial({
        color: '#ECEFF1',
        metalness: 0.94,
        roughness: 0.14,
        clearcoat: 0.6,
      }),
      cushion: new THREE.MeshPhysicalMaterial({
        color: '#37474F',
        roughness: 0.58,
        clearcoat: 0.12,
      }),
      tire: new THREE.MeshPhysicalMaterial({
        color: '#21252D',
        roughness: 0.82,
        clearcoat: 0.08,
      }),
      headlight: new THREE.MeshStandardMaterial({
        color: '#FFFDE7',
        emissive: '#FFF59D',
        emissiveIntensity: 1.65,
        roughness: 0.12,
      }),
    };
  }

  private getChassisModelKey(id: NumberblockId): ModelKey {
    switch (id) {
      case 1:
        return 'chassis_unicycle';
      case 2:
        return 'chassis_moto';
      case 3:
        return 'chassis_trike';
      case 4:
      case 16:
        return 'chassis_jeep';
      case 10:
      case 18:
        return 'chassis_rocket';
      case 14:
        return 'chassis_skate_deck';
      case 11:
      case 12:
      case 20:
        return 'chassis_limo';
      default:
        return 'chassis_cruiser';
    }
  }

  private createCarMaterialMap(
    mats: SharedCarMaterials,
    primaryOverride?: THREE.Material,
    stripeOverride?: THREE.Material,
    accentOverride?: THREE.Material
  ): Record<string, THREE.Material> {
    const primary = primaryOverride ?? mats.body;
    const stripe = stripeOverride ?? mats.stripe;
    const accent = accentOverride ?? mats.accent;
    const glassMat: THREE.Material = isSoftwareGpuDetected()
      ? new THREE.MeshStandardMaterial({
          color: '#E1F5FE',
          transparent: true,
          opacity: 0.45,
          roughness: 0.08,
          metalness: 0.05,
        })
      : new THREE.MeshPhysicalMaterial({
          color: '#E1F5FE',
          transparent: true,
          opacity: 0.45,
          roughness: 0.08,
          clearcoat: 1.0,
          metalness: 0.05,
        });

    return {
      Mat_Body: primary,
      Mat_Paint: primary,
      Mat_Primary: primary,
      Mat_Chassis: primary,
      Mat_Stripe: stripe,
      Mat_Secondary: stripe,
      Mat_Accent: accent,
      Mat_Trim: accent,
      Mat_DarkFrame: mats.darkFrame,
      Mat_Frame: mats.darkFrame,
      Mat_Carbon: mats.darkFrame,
      Mat_Grip: mats.darkFrame,
      Mat_Chrome: mats.chrome,
      Mat_Metal: mats.chrome,
      Mat_Seat: mats.cushion,
      Mat_Cushion: mats.cushion,
      Mat_Leather: mats.cushion,
      Mat_Tire: mats.tire,
      Mat_Glass: glassMat,
      Mat_Lens: glassMat,
      Mat_Windshield: glassMat,
      Mat_Headlight: mats.headlight,
      Mat_Emissive: mats.headlight,
      Mat_Glow: mats.headlight,
    };
  }

  private tryAddSculptedChassis(
    id: NumberblockId,
    targetWidth: number,
    targetHeight: number,
    targetLength: number,
    yBase: number,
    zCenter: number,
    mats: SharedCarMaterials,
    primaryOverride?: THREE.Material,
    stripeOverride?: THREE.Material,
    accentOverride?: THREE.Material
  ): boolean {
    if (this.detailLevel !== 'hero') return false;
    const key = this.getChassisModelKey(id);
    const matMap = this.createCarMaterialMap(mats, primaryOverride, stripeOverride, accentOverride);
    const clone = AssetLibrary.getModelClone(key, matMap);
    if (!clone) {
      this.usedProceduralFallback = true;
      return false;
    }

    const bounds = getModelBounds(key);
    if (bounds) {
      const sx = targetWidth / Math.max(0.25, bounds.size.x);
      const sy = targetHeight / Math.max(0.2, bounds.size.y);
      const sz = targetLength / Math.max(0.4, bounds.size.z);
      clone.scale.set(sx, sy, sz);
      clone.position.set(
        -bounds.center.x * sx,
        yBase - bounds.minY * sy,
        zCenter - bounds.center.z * sz
      );
    } else {
      clone.position.set(0, yBase, zCenter);
    }

    tagTransparentMeshesSkipAO(clone);
    this.chassisGroup.add(clone);
    return true;
  }

  private addSeatMesh(
    pos: THREE.Vector3,
    width: number,
    depth: number,
    mats: SharedCarMaterials,
    matOverride?: THREE.Material
  ): void {
    if (this.detailLevel === 'hero') {
      const key: ModelKey = 'seat_bucket';
      const matMap = this.createCarMaterialMap(mats, matOverride ?? mats.body);
      const clone = AssetLibrary.getModelClone(key, matMap);
      if (clone) {
        const bounds = getModelBounds(key);
        if (bounds) {
          const sx = width / Math.max(0.2, bounds.size.x);
          const sy = Math.min(0.55, Math.max(0.32, width * 0.6)) / Math.max(0.2, bounds.size.y);
          const sz = depth / Math.max(0.2, bounds.size.z);
          clone.scale.set(sx, sy, sz);
          clone.position.set(
            pos.x - bounds.center.x * sx,
            pos.y - 0.05 - bounds.minY * sy,
            pos.z - bounds.center.z * sz
          );
        } else {
          clone.position.copy(pos);
        }
        tagTransparentMeshesSkipAO(clone);
        this.chassisGroup.add(clone);
        return;
      }
    }

    const seat = new THREE.Mesh(
      this.roundedBox(width, 0.14, depth, 0.05),
      matOverride ?? mats.cushion
    );
    seat.position.copy(pos);
    this.chassisGroup.add(seat);
  }

  private addSpoilerAero(
    pos: THREE.Vector3,
    width: number,
    rotX: number,
    wingMat: THREE.Material,
    mats: SharedCarMaterials
  ): void {
    if (this.detailLevel === 'hero') {
      const key: ModelKey = 'spoiler_aero';
      const matMap = this.createCarMaterialMap(mats, wingMat, mats.stripe, wingMat);
      const clone = AssetLibrary.getModelClone(key, matMap);
      if (clone) {
        const bounds = getModelBounds(key);
        if (bounds) {
          const sx = width / Math.max(0.3, bounds.size.x);
          const sy = 0.5 / Math.max(0.15, bounds.size.y);
          const sz = 0.42 / Math.max(0.15, bounds.size.z);
          clone.scale.set(sx, sy, sz);
          clone.position.set(pos.x, pos.y - 0.25, pos.z);
        } else {
          clone.position.copy(pos);
        }
        clone.rotation.x = rotX;
        tagTransparentMeshesSkipAO(clone);
        this.chassisGroup.add(clone);
        return;
      }
    }

    const wing = new THREE.Mesh(
      this.roundedBox(width, 0.12, 0.36, 0.04),
      wingMat
    );
    wing.position.copy(pos);
    wing.rotation.x = rotX;
    wing.castShadow = this.detailLevel === 'hero';
    this.chassisGroup.add(wing);
  }

  private buildVehicleForId(id: NumberblockId): void {
    this.chassisGroup.clear();
    this.wheelsGroup.clear();
    this.steeringWheel.clear();
    this.driverMount.clear();

    this.wheels.length = 0;
    this.frontWheelSteerPivots.length = 0;
    this.wheelSpinEntries.length = 0;
    this.wheelSuspensionRecords.length = 0;
    this.strutCount = 0;
    this.wheelHighlightMats.length = 0;
    this.flashChassisMaterials.length = 0;
    this.headlightCones.length = 0;
    this.headlightConeMaterials.length = 0;
    this.highlightedWheelIndex = null;
    this.octoLegs = [];
    this.sneezePipes = [];
    this.rocketFlames = [];
    this.boostAfterburners = [];
    this.boostAfterburnerGroup = null;
    this.jesterTailFin = null;
    this.luckyStarFlag = null;
    this.rainbowArch = null;
    this.pedalCrankPivot = null;
    this.leftPedalArm = null;
    this.rightPedalArm = null;
    this.isHandlebarSteer = false;

    const spec = NUMBERBLOCK_SPECS[id];
    this.underglowMaterial.color.set(spec.primaryColor);
    this.underglowMaterial.emissive.set(spec.primaryColor);

    this.chassisGroup.add(this.steeringWheel);
    this.chassisGroup.add(this.driverMount);
    this.driverRig.root.visible = this.driverOccupied;
    this.driverMount.add(this.driverRig.group);

    const mats = this.createSharedMaterials(id);

    switch (id) {
      case 1:
        this.buildCarOne(mats);
        break;
      case 2:
        this.buildCarTwo(mats);
        break;
      case 3:
        this.buildCarThree(mats);
        break;
      case 4:
        this.buildCarFour(mats);
        break;
      case 5:
        this.buildCarFive(mats);
        break;
      case 6:
        this.buildCarSix(mats);
        break;
      case 7:
        this.buildCarSeven(mats);
        break;
      case 8:
        this.buildCarEight(mats);
        break;
      case 9:
        this.buildCarNine(mats);
        break;
      case 10:
        this.buildCarTen(mats);
        break;
      case 11:
        this.buildCarEleven(mats);
        break;
      case 12:
        this.buildCarTwelve(mats);
        break;
      case 13:
        this.buildCarThirteen(mats);
        break;
      case 14:
        this.buildCarFourteen(mats);
        break;
      case 15:
        this.buildCarFifteen(mats);
        break;
      case 16:
        this.buildCarSixteen(mats);
        break;
      case 17:
        this.buildCarSeventeen(mats);
        break;
      case 18:
        this.buildCarEighteen(mats);
        break;
      case 19:
        this.buildCarNineteen(mats);
        break;
      case 20:
        this.buildCarTwenty(mats);
        break;
    }

    const afterburnerGroup = new THREE.Group();
    afterburnerGroup.visible = false;
    const outerABMat = new THREE.MeshBasicMaterial({
      color: '#38BDF8',
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const coreABMat = new THREE.MeshBasicMaterial({
      color: '#FEF08A',
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    for (const side of [-1, 1]) {
      const nozzle = new THREE.Group();
      nozzle.position.set(side * 0.34, 0.44, -1.55);

      const outerCone = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.95, 14), outerABMat);
      outerCone.rotation.x = -Math.PI / 2;
      outerCone.position.z = -0.42;
      outerCone.userData.skipAO = true;
      nozzle.add(outerCone);
      this.boostAfterburners.push(outerCone);

      const coreCone = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.68, 12), coreABMat);
      coreCone.rotation.x = -Math.PI / 2;
      coreCone.position.z = -0.3;
      coreCone.userData.skipAO = true;
      nozzle.add(coreCone);
      this.boostAfterburners.push(coreCone);

      afterburnerGroup.add(nozzle);
    }
    this.chassisGroup.add(afterburnerGroup);
    this.boostAfterburnerGroup = afterburnerGroup;

    this.captureFlashMaterials();
    this.applyNightLightsState();
  }

  private captureFlashMaterials(): void {
    const seen = new Set<THREE.Material>();
    this.chassisGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        // Skip driver subtree so character colors stay crisp during chassis transform flash
        let p: THREE.Object3D | null = obj;
        while (p) {
          if (p === this.driverMount) return;
          p = p.parent;
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (
            mat instanceof THREE.MeshStandardMaterial &&
            !seen.has(mat) &&
            mat.color.getHex() !== 0x21252d
          ) {
            seen.add(mat);
            this.flashChassisMaterials.push({
              mat,
              baseEmissive: mat.emissive.clone(),
              baseIntensity: mat.emissiveIntensity,
            });
          }
        }
      }
    });
    if (this.detailLevel === 'grid') {
      this.chassisGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = false;
        }
      });
    }
  }

  private selectWheelModelKey(cfg: WheelConfig): ModelKey {
    if (cfg.centerMounted || Math.abs(cfg.x) < 0.08) {
      return 'wheel_mono';
    }
    if (this.currentId === 4 || this.currentId === 16) {
      return 'wheel_offroad';
    }
    if (
      this.currentId === 10 ||
      this.currentId === 11 ||
      this.currentId === 12 ||
      this.currentId === 18 ||
      this.currentId === 20
    ) {
      return 'wheel_f1';
    }
    return 'wheel_sport';
  }

  private addWheel(cfg: WheelConfig, mats: SharedCarMaterials): THREE.Group {
    const wheelPivot = new THREE.Group();
    wheelPivot.position.set(cfg.x, cfg.y, cfg.z);

    const spinPivot = new THREE.Group();
    wheelPivot.add(spinPivot);

    const isCenter = Boolean(cfg.centerMounted || Math.abs(cfg.x) < 0.08);
    const sideSign = isCenter ? 0 : Math.sign(cfg.x);

    const isHero = this.detailLevel === 'hero';
    const usePhysical = isHero && !isSoftwareGpuDetected();
    const wheelTireMat = isHero
      ? new THREE.MeshStandardMaterial({
          color: '#21252D',
          roughness: 0.82,
          metalness: 0.04,
        })
      : mats.tire;

    const rimMat: THREE.MeshStandardMaterial = usePhysical
      ? new THREE.MeshPhysicalMaterial({
          color: cfg.rimColor,
          emissive: cfg.glowingRim ? cfg.rimColor : '#000000',
          emissiveIntensity: cfg.glowingRim ? 1.8 : 0,
          clearcoat: 0.78,
          clearcoatRoughness: 0.14,
          roughness: 0.22,
          metalness: 0.85,
        })
      : new THREE.MeshStandardMaterial({
          color: cfg.rimColor,
          emissive: cfg.glowingRim ? cfg.rimColor : '#000000',
          emissiveIntensity: cfg.glowingRim ? 1.8 : 0,
          roughness: 0.22,
          metalness: 0.85,
        });

    const spokeMat: THREE.MeshStandardMaterial = usePhysical
      ? new THREE.MeshPhysicalMaterial({
          color: cfg.hubColor ?? '#FFFFFF',
          clearcoat: 0.65,
          roughness: 0.24,
          metalness: 0.62,
        })
      : new THREE.MeshStandardMaterial({
          color: cfg.hubColor ?? '#FFFFFF',
          roughness: 0.24,
          metalness: 0.62,
        });

    let wheelClone: THREE.Group | null = null;
    if (isHero) {
      const wheelChromeMat: THREE.MeshStandardMaterial = usePhysical
        ? new THREE.MeshPhysicalMaterial({
            color: '#ECEFF1',
            metalness: 0.94,
            roughness: 0.14,
            clearcoat: 0.6,
          })
        : new THREE.MeshStandardMaterial({
            color: '#ECEFF1',
            metalness: 0.94,
            roughness: 0.14,
          });

      const spec = NUMBERBLOCK_SPECS[this.currentId];
      const caliperHex = spec.kartColor.toUpperCase() === '#FFFFFF' ? '#E53935' : spec.kartColor;
      const caliperMat: THREE.MeshStandardMaterial = usePhysical
        ? new THREE.MeshPhysicalMaterial({
            color: caliperHex,
            clearcoat: 0.75,
            roughness: 0.24,
            metalness: 0.25,
          })
        : new THREE.MeshStandardMaterial({
            color: caliperHex,
            roughness: 0.24,
            metalness: 0.25,
          });

      const wheelKey = this.selectWheelModelKey(cfg);
      wheelClone = AssetLibrary.getModelClone(
        wheelKey,
        {
          Mat_Tire: wheelTireMat,
          Mat_Rim: rimMat,
          Mat_Spoke: spokeMat,
          Mat_Chrome: wheelChromeMat,
          Mat_Caliper: caliperMat,
        },
        { castShadow: false, receiveShadow: true }
      );
      if (!wheelClone && this.detailLevel === 'hero') {
        this.usedProceduralFallback = true;
      }
    }

    if (wheelClone) {
      if (this.detailLevel === 'hero') {
        wheelClone.traverse((node) => {
          const mesh = node as THREE.Mesh;
          if (mesh.isMesh && (mesh.name || '').toLowerCase().includes('tire')) {
            mesh.castShadow = true;
          }
        });
      }
      const sx = cfg.width / 0.3;
      const syz = cfg.radius / 0.5;
      const yawFlip = !isCenter && cfg.x < -0.08 ? Math.PI : 0;

      const spinSub = new THREE.Group();
      spinSub.scale.set(sx, syz, syz);
      spinSub.rotation.y = yawFlip;

      const knuckleSub = new THREE.Group();
      knuckleSub.scale.set(sx, syz, syz);
      knuckleSub.rotation.y = yawFlip;

      const children = [...wheelClone.children];
      let hasKnuckle = false;
      for (const child of children) {
        const nameLower = (child.name || '').toLowerCase();
        if (nameLower.includes('staticknuckle') || nameLower.includes('knuckle')) {
          knuckleSub.add(child);
          hasKnuckle = true;
        } else {
          spinSub.add(child);
        }
      }

      tagTransparentMeshesSkipAO(spinSub);
      spinPivot.add(spinSub);
      if (hasKnuckle) {
        tagTransparentMeshesSkipAO(knuckleSub);
        wheelPivot.add(knuckleSub);
      }
    } else {
      const tireCyl = new THREE.Mesh(getUnitTireCylGeom(), wheelTireMat);
      tireCyl.rotation.z = Math.PI / 2;
      tireCyl.scale.set(cfg.radius, cfg.width, cfg.radius);
      tireCyl.castShadow = this.detailLevel === 'hero';
      tireCyl.receiveShadow = true;
      spinPivot.add(tireCyl);

      if (this.detailLevel === 'hero') {
        const sidewall = new THREE.Mesh(getUnitSidewallTorusGeom(), wheelTireMat);
        sidewall.rotation.y = Math.PI / 2;
        sidewall.scale.setScalar(cfg.radius);
        spinPivot.add(sidewall);

        // Optional chunky tread lugs so off-road / big wheel rotation pops visually
        if (cfg.treadStuds) {
          const studGeom = getUnitStudBoxGeom();
          const studCount = 8;
          for (let i = 0; i < studCount; i++) {
            const angle = (i / studCount) * Math.PI * 2;
            const stud = new THREE.Mesh(studGeom, wheelTireMat);
            stud.scale.set(cfg.width * 0.86, 0.045, 0.08);
            stud.position.set(0, Math.cos(angle) * cfg.radius, Math.sin(angle) * cfg.radius);
            stud.rotation.x = -angle;
            spinPivot.add(stud);
          }
        }
      }

      const rim = new THREE.Mesh(getUnitRimCylGeom(), rimMat);
      rim.rotation.z = Math.PI / 2;
      rim.scale.set(cfg.radius * 0.56, cfg.width + 0.02, cfg.radius * 0.56);
      spinPivot.add(rim);

      if (cfg.glowingRim) {
        const glowSide = isCenter ? [-1, 1] : [Math.sign(cfg.x)];
        for (const side of glowSide) {
          const ring = new THREE.Mesh(
            new THREE.TorusGeometry(cfg.radius * 0.58, cfg.radius * 0.055, 6, 16),
            rimMat
          );
          ring.rotation.y = Math.PI / 2;
          ring.position.x = side * (cfg.width * 0.5 + 0.014);
          spinPivot.add(ring);
        }
      }

      // Visible spokes on wheel faces so wheel rotation reads cleanly at minimal draw cost
      const spokeSides = isCenter ? [-1, 1] : [Math.sign(cfg.x)];
      const activeSpokeSides = this.detailLevel === 'hero' ? spokeSides : [spokeSides[0]];
      const spokeGeom = getUnitSpokeBarGeom();
      for (const side of activeSpokeSides) {
        const faceX = side * (cfg.width * 0.5 + 0.012);
        if (this.detailLevel === 'hero') {
          const hubcap = new THREE.Mesh(getUnitHubSphereGeom(), mats.chrome);
          const hubR = cfg.radius * 0.23;
          hubcap.scale.set(hubR * 0.55, hubR, hubR);
          hubcap.position.x = faceX;
          spinPivot.add(hubcap);
        }

        const spokeV = new THREE.Mesh(spokeGeom, spokeMat);
        spokeV.scale.set(0.025, cfg.radius * 0.84, cfg.radius * 0.14);
        spokeV.position.x = faceX;
        spinPivot.add(spokeV);

        if (this.detailLevel === 'hero') {
          const spokeH = new THREE.Mesh(spokeGeom, spokeMat);
          spokeH.scale.set(0.025, cfg.radius * 0.14, cfg.radius * 0.84);
          spokeH.position.x = faceX;
          spinPivot.add(spokeH);
        }
      }
    }

    // Axle strut & suspension coil connecting wheel to chassis (hero karts only)
    let strutObj: THREE.Object3D | undefined;
    let strutBaseScaleY: number | undefined;
    if (isHero) {
      if (isCenter) {
        for (const side of [-1, 1]) {
          const forkLeg = new THREE.Mesh(
            new THREE.CylinderGeometry(0.036, 0.036, 0.36, 10),
            mats.chrome
          );
          forkLeg.position.set(side * (cfg.width * 0.5 + 0.06), cfg.radius * 0.48, 0);
          forkLeg.rotation.z = side * 0.08;
          forkLeg.castShadow = true;
          wheelPivot.add(forkLeg);
        }
        const axlePin = new THREE.Mesh(
          new THREE.CylinderGeometry(0.04, 0.04, cfg.width + 0.16, 10),
          mats.darkFrame
        );
        axlePin.rotation.z = Math.PI / 2;
        wheelPivot.add(axlePin);
      } else {
        const axleStrut = new THREE.Mesh(
          new THREE.CylinderGeometry(0.045, 0.045, 0.28, 10),
          mats.darkFrame
        );
        axleStrut.rotation.z = Math.PI / 2;
        axleStrut.position.set(-sideSign * 0.16, 0, 0);
        wheelPivot.add(axleStrut);
      }

      if (!cfg.centerMounted && this.strutCount < 4) {
        this.strutCount++;
        const coilClone = AssetLibrary.getModelClone(
          'suspension_coil',
          {
            Mat_Frame: mats.darkFrame,
            Mat_Chrome: mats.chrome,
            Mat_Accent: mats.accent,
            Mat_Spring: mats.accent,
          },
          { castShadow: false, receiveShadow: false }
        );
        if (coilClone) {
          const bounds = getModelBounds('suspension_coil');
          const sy = 0.42 / Math.max(0.25, bounds?.size.y ?? 1.0);
          const sxz = 0.82;
          coilClone.scale.set(sxz, sy, sxz);
          coilClone.position.set(cfg.x - sideSign * 0.24, cfg.y + 0.04, cfg.z);
          coilClone.rotation.z = sideSign * 0.22;
          tagTransparentMeshesSkipAO(coilClone);
          this.chassisGroup.add(coilClone);
          strutObj = coilClone;
          strutBaseScaleY = sy;
        } else {
          const fallbackStrut = new THREE.Mesh(getGridStrutGeometry(), mats.accent);
          fallbackStrut.castShadow = false;
          fallbackStrut.receiveShadow = false;
          fallbackStrut.position.set(cfg.x - sideSign * 0.24, cfg.y + 0.04, cfg.z);
          fallbackStrut.rotation.z = sideSign * 0.22;
          this.chassisGroup.add(fallbackStrut);
          strutObj = fallbackStrut;
          strutBaseScaleY = 1.0;
        }
      }
    }

    this.wheelsGroup.add(wheelPivot);
    this.wheels.push(wheelPivot);
    if (isHero) {
      this.wheelHighlightMats.push({
        rimMat,
        spokeMat,
        tireMat: wheelTireMat,
        baseRimEmissive: cfg.glowingRim ? new THREE.Color(cfg.rimColor).getHex() : 0x000000,
        baseRimEmissiveIntensity: cfg.glowingRim ? 1.8 : 0,
      });
    }
    this.wheelSpinEntries.push({ pivot: spinPivot, radius: cfg.radius });
    this.wheelSuspensionRecords.push({
      pivot: wheelPivot,
      restY: cfg.y,
      isFront: cfg.isFront,
      sideSign,
      currentOffset: 0,
      strut: strutObj,
      strutBaseScaleY,
    });
    if (cfg.isFront) {
      this.frontWheelSteerPivots.push(wheelPivot);
    }
    return wheelPivot;
  }

  private addNumberMedallion(
    id: NumberblockId,
    pos: THREE.Vector3,
    rotX: number,
    radius: number,
    mats: SharedCarMaterials
  ): THREE.Group {
    const spec = NUMBERBLOCK_SPECS[id];
    const badgeTex = createNumberBadgeTexture(id, spec.primaryColor);
    this.disposableTextures.push(badgeTex);

    const badgeMat = new THREE.MeshStandardMaterial({
      map: badgeTex,
      roughness: 0.24,
      metalness: 0.05,
      transparent: true,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    const mount = new THREE.Group();
    mount.position.copy(pos);
    mount.rotation.x = rotX;

    const backing = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 1.04, radius * 1.1, 0.036, 26),
      mats.chrome
    );
    backing.rotation.x = Math.PI / 2;
    backing.position.z = -0.02;
    mount.add(backing);

    const disc = new THREE.Mesh(new THREE.CircleGeometry(radius, 26), badgeMat);
    disc.position.z = 0.002;
    disc.renderOrder = 2;
    mount.add(disc);

    this.chassisGroup.add(mount);
    return mount;
  }

  private addRoundSteeringWheel(
    pos: THREE.Vector3,
    tiltX: number,
    rimColorMat: THREE.Material,
    hubMat: THREE.Material,
    mats: SharedCarMaterials
  ): void {
    const col = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.052, 0.44, 10),
      mats.darkFrame
    );
    col.position.set(pos.x, pos.y - 0.18, pos.z + 0.14);
    col.rotation.x = tiltX;
    this.chassisGroup.add(col);

    this.steeringWheel.position.copy(pos);
    this.steeringWheel.rotation.set(tiltX, 0, 0);
    this.steeringWheelTiltX = tiltX;
    this.steeringWheelRadius = 0.185;

    const gtClone =
      this.detailLevel === 'hero'
        ? AssetLibrary.getModelClone(
            'steering_gt',
            this.createCarMaterialMap(mats, rimColorMat, mats.chrome, hubMat)
          )
        : null;
    if (gtClone) {
      const bounds = getModelBounds('steering_gt');
      if (bounds) {
        const targetDiam = 0.37;
        const maxXY = Math.max(0.15, bounds.size.x, bounds.size.y);
        const s = targetDiam / maxXY;
        gtClone.scale.setScalar(s);
        gtClone.position.set(
          -bounds.center.x * s,
          -bounds.center.y * s,
          -bounds.center.z * s
        );
      }
      this.steeringWheel.add(gtClone);
      return;
    }
    if (this.detailLevel === 'hero') {
      this.usedProceduralFallback = true;
    }

    const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.034, 10, 24), rimColorMat);
    this.steeringWheel.add(wheelRim);

    const wheelHub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.062, 0.062, 0.048, 14),
      hubMat
    );
    wheelHub.rotation.x = Math.PI / 2;
    this.steeringWheel.add(wheelHub);

    for (let sp = 0; sp < 3; sp++) {
      const spoke = new THREE.Mesh(
        this.roundedBox(0.034, 0.15, 0.024, 0.01),
        mats.chrome
      );
      const ang = (sp * Math.PI * 2) / 3 + Math.PI / 2;
      spoke.position.set(Math.cos(ang) * 0.088, Math.sin(ang) * 0.088, 0);
      spoke.rotation.z = ang + Math.PI / 2;
      this.steeringWheel.add(spoke);
    }
  }

  private addHandlebars(
    pos: THREE.Vector3,
    tiltX: number,
    gripColorMat: THREE.Material,
    barMat: THREE.Material,
    mats: SharedCarMaterials
  ): void {
    this.isHandlebarSteer = true;

    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.05, 0.44, 10),
      mats.chrome
    );
    stem.position.set(pos.x, pos.y - 0.19, pos.z + 0.08);
    stem.rotation.x = -tiltX;
    this.chassisGroup.add(stem);

    this.steeringWheel.position.copy(pos);
    this.steeringWheel.rotation.set(-tiltX, 0, 0);
    this.steeringWheelTiltX = -tiltX;
    this.steeringWheelRadius = 0.30;

    const barClone =
      this.detailLevel === 'hero'
        ? AssetLibrary.getModelClone(
            'handlebar_rally',
            this.createCarMaterialMap(mats, barMat, gripColorMat, gripColorMat)
          )
        : null;
    if (barClone) {
      const bounds = getModelBounds('handlebar_rally');
      if (bounds) {
        const s = 0.72 / Math.max(0.2, bounds.size.x);
        barClone.scale.setScalar(s);
        barClone.position.set(
          -bounds.center.x * s,
          -bounds.center.y * s,
          -bounds.center.z * s
        );
      }
      this.steeringWheel.add(barClone);
      return;
    }
    if (this.detailLevel === 'hero') {
      this.usedProceduralFallback = true;
    }

    const crossBar = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.034, 0.56, 6, 12),
      barMat
    );
    crossBar.rotation.z = Math.PI / 2;
    this.steeringWheel.add(crossBar);

    const stemCap = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), gripColorMat);
    this.steeringWheel.add(stemCap);

    for (const side of [-1, 1]) {
      const grip = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.046, 0.16, 6, 10),
        gripColorMat
      );
      grip.rotation.z = Math.PI / 2;
      grip.position.set(side * 0.3, 0, -0.02);
      grip.rotation.y = side * 0.22;
      this.steeringWheel.add(grip);
    }
  }

  private addPedalAssembly(
    pos: THREE.Vector3,
    axleHalfWidth: number,
    pedalMat: THREE.Material,
    mats: SharedCarMaterials
  ): void {
    if (this.detailLevel === 'grid') return;

    const crankPivot = new THREE.Group();
    crankPivot.position.copy(pos);

    const crankAxle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.028, axleHalfWidth * 2 + 0.04, 10),
      mats.chrome
    );
    crankAxle.rotation.z = Math.PI / 2;
    crankPivot.add(crankAxle);

    const makeArm = (side: -1 | 1): THREE.Group => {
      const armGroup = new THREE.Group();
      armGroup.position.set(side * axleHalfWidth, 0, 0);

      const crankBar = new THREE.Mesh(
        this.roundedBox(0.034, 0.16, 0.034, 0.01),
        mats.chrome
      );
      crankBar.position.set(0, side * 0.075, 0);
      armGroup.add(crankBar);

      const pedalPad = new THREE.Mesh(
        this.roundedBox(0.14, 0.042, 0.1, 0.015),
        pedalMat
      );
      pedalPad.position.set(side * 0.045, side * 0.145, 0);
      armGroup.add(pedalPad);

      crankPivot.add(armGroup);
      return armGroup;
    };

    this.leftPedalArm = makeArm(-1);
    this.rightPedalArm = makeArm(1);
    this.pedalCrankPivot = crankPivot;
    this.chassisGroup.add(crankPivot);
  }

  private addHeadlights(
    positions: THREE.Vector3[],
    squareStyle: boolean,
    mats: SharedCarMaterials,
    bezelMat?: THREE.Material
  ): void {
    const frameMat = bezelMat ?? mats.chrome;
    const modelKey: ModelKey = squareStyle ? 'headlight_square' : 'headlight_round';
    const matMap = this.createCarMaterialMap(mats, frameMat, mats.chrome, frameMat);

    for (const p of positions) {
      if (this.detailLevel === 'grid') {
        if (squareStyle) {
          const lens = new THREE.Mesh(
            new THREE.BoxGeometry(0.22, 0.16, 0.08),
            mats.headlight
          );
          lens.position.set(p.x, p.y, p.z + 0.02);
          this.chassisGroup.add(lens);
        } else {
          const lens = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 6), mats.headlight);
          lens.scale.set(1, 1, 0.5);
          lens.position.set(p.x, p.y, p.z + 0.025);
          this.chassisGroup.add(lens);
        }
      } else {
        const hlClone = AssetLibrary.getModelClone(modelKey, matMap);
        if (hlClone) {
          const bounds = getModelBounds(modelKey);
          if (bounds) {
            const targetW = squareStyle ? 0.24 : 0.22;
            const s = targetW / Math.max(0.1, bounds.size.x, bounds.size.y);
            hlClone.scale.setScalar(s);
            hlClone.position.set(
              p.x - bounds.center.x * s,
              p.y - bounds.center.y * s,
              p.z - bounds.center.z * s
            );
          } else {
            hlClone.position.copy(p);
          }
          tagTransparentMeshesSkipAO(hlClone);
          this.chassisGroup.add(hlClone);
        } else if (squareStyle) {
          const bezel = new THREE.Mesh(
            this.roundedBox(0.24, 0.2, 0.08, 0.03),
            frameMat
          );
          bezel.position.copy(p);
          this.chassisGroup.add(bezel);

          const lens = new THREE.Mesh(
            this.roundedBox(0.18, 0.14, 0.04, 0.02),
            mats.headlight
          );
          lens.position.set(p.x, p.y, p.z + 0.032);
          this.chassisGroup.add(lens);
        } else {
          const bezel = new THREE.Mesh(
            new THREE.CylinderGeometry(0.105, 0.115, 0.08, 14),
            frameMat
          );
          bezel.rotation.x = Math.PI / 2;
          bezel.position.copy(p);
          this.chassisGroup.add(bezel);

          const lens = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), mats.headlight);
          lens.scale.set(1, 1, 0.42);
          lens.position.set(p.x, p.y, p.z + 0.038);
          this.chassisGroup.add(lens);
        }
      }

      // Soft additive volumetric headlight beam cone with smooth longitudinal fade-out
      const beamLength = 3.1;
      const beamGeo = new THREE.ConeGeometry(0.54, beamLength, 18, 1, true);
      // Tip at headlight lens (0, 0, 0), flaring forward along +Z and slightly downward
      beamGeo.translate(0, -beamLength * 0.5, 0);
      beamGeo.rotateX(-Math.PI / 2);

      const coneMat = new THREE.MeshBasicMaterial({
        color: '#FFF6D8',
        alphaMap: getHeadlightBeamAlphaTexture(),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });

      const cone = new THREE.Mesh(beamGeo, coneMat);
      cone.position.set(p.x, p.y, p.z + 0.06);
      cone.rotation.x = 0.09;
      cone.castShadow = false;
      cone.receiveShadow = false;
      cone.visible = false;
      cone.userData.skipAO = true;
      this.chassisGroup.add(cone);

      this.headlightCones.push(cone);
      this.headlightConeMaterials.push(coneMat);
    }
  }

  // =========================================================================
  // 1 (ONE) — 1-Wheel Red Unicycle Pedal Car (EXACTLY 1 spinning wheel)
  // =========================================================================
  private buildCarOne(mats: SharedCarMaterials): void {
    const redMat = this.toyMat({
      color: '#E53935',
      clearcoat: 0.78,
      clearcoatRoughness: 0.14,
      roughness: 0.2,
    });
    this.applyRimIfPhysical(redMat);

    // 1. Single giant centered glossy wheel
    this.addWheel(
      {
        x: 0,
        y: 0.5,
        z: 0,
        radius: 0.5,
        width: 0.44,
        rimColor: '#E53935',
        hubColor: '#FFFFFF',
        isFront: true,
        centerMounted: true,
        treadStuds: true,
      },
      mats
    );

    // Pedals spinning directly on the unicycle hub!
    this.addPedalAssembly(new THREE.Vector3(0, 0.5, 0), 0.34, redMat, mats);

    // 2. Sculpted unicycle shell or procedural fallback
    if (!this.tryAddSculptedChassis(1, 0.78, 0.68, 1.25, 0.56, 0.12, mats, redMat, mats.stripe, mats.accent)) {
      for (const side of [-1, 1]) {
        const lowerPost = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.055, 0.54, 6, 10),
          redMat
        );
        lowerPost.position.set(side * 0.31, 0.78, 0);
        lowerPost.castShadow = true;
        this.chassisGroup.add(lowerPost);
      }

      const mudguard = new THREE.Mesh(
        new THREE.CylinderGeometry(0.58, 0.58, 0.48, 22, 1, false, -Math.PI * 0.45, Math.PI * 0.9),
        redMat
      );
      mudguard.rotation.z = Math.PI / 2;
      mudguard.rotation.y = Math.PI / 2;
      mudguard.position.set(0, 0.5, 0);
      mudguard.castShadow = true;
      this.chassisGroup.add(mudguard);

      const saddleDeck = new THREE.Mesh(
        this.roundedBox(0.76, 0.22, 1.18, 0.09),
        redMat
      );
      saddleDeck.position.set(0, 1.04, 0.06);
      saddleDeck.castShadow = true;
      saddleDeck.receiveShadow = true;
      this.chassisGroup.add(saddleDeck);

      const stripe = new THREE.Mesh(
        this.roundedBox(0.18, 0.04, 0.95, 0.015),
        mats.stripe
      );
      stripe.position.set(0, 1.16, 0.08);
      this.chassisGroup.add(stripe);

      const noseFairing = new THREE.Mesh(
        this.roundedBox(0.66, 0.3, 0.48, 0.11),
        redMat
      );
      noseFairing.position.set(0, 1.06, 0.56);
      noseFairing.rotation.x = 0.24;
      noseFairing.castShadow = true;
      this.chassisGroup.add(noseFairing);
    }

    this.addHeadlights([new THREE.Vector3(0, 1.02, 0.81)], false, mats);
    this.addNumberMedallion(1, new THREE.Vector3(0, 1.21, 0.58), -Math.PI / 2 + 0.42, 0.24, mats);

    // Cozy unicycle saddle + tiny rear tail-bumper
    this.addSeatMesh(new THREE.Vector3(0, 1.17, -0.14), 0.58, 0.54, mats);

    const tailLight = new THREE.Mesh(
      this.roundedBox(0.32, 0.09, 0.1, 0.03),
      mats.accent
    );
    tailLight.position.set(0, 1.08, -0.54);
    this.chassisGroup.add(tailLight);

    // Handlebars + Driver mount
    this.addHandlebars(new THREE.Vector3(0, 1.38, 0.28), 0.35, redMat, redMat, mats);
    this.driverMount.position.set(0, 1.23, -0.14);
  }

  // =========================================================================
  // 2 (TWO) — 2-Wheel Orange Tandem Bike-Car (EXACTLY 2 spinning wheels)
  // =========================================================================
  private buildCarTwo(mats: SharedCarMaterials): void {
    const purpleMat = this.toyMat({
      color: '#8E24AA',
      clearcoat: 0.72,
      roughness: 0.2,
    });
    const lensMat = this.toyMat({
      color: '#E1F5FE',
      transparent: true,
      opacity: 0.62,
      clearcoat: 0.9,
      roughness: 0.08,
    });

    // 2 inline wheels: front steering + rear drive
    this.addWheel(
      {
        x: 0,
        y: 0.38,
        z: 0.8,
        radius: 0.38,
        width: 0.24,
        rimColor: '#8E24AA',
        hubColor: '#FFA726',
        isFront: true,
        centerMounted: true,
      },
      mats
    );
    this.addWheel(
      {
        x: 0,
        y: 0.4,
        z: -0.78,
        radius: 0.4,
        width: 0.28,
        rimColor: '#8E24AA',
        hubColor: '#FFA726',
        isFront: false,
        centerMounted: true,
      },
      mats
    );

    // Sleek narrow orange bike-car chassis frame
    if (!this.tryAddSculptedChassis(2, 0.64, 0.54, 1.88, 0.34, 0.05, mats, mats.body, purpleMat, purpleMat)) {
      const frameBody = new THREE.Mesh(
        this.roundedBox(0.62, 0.34, 1.86, 0.14),
        mats.body
      );
      frameBody.position.set(0, 0.52, -0.02);
      frameBody.castShadow = true;
      frameBody.receiveShadow = true;
      this.chassisGroup.add(frameBody);

      for (const side of [-1, 1]) {
        const sideStripe = new THREE.Mesh(
          this.roundedBox(0.06, 0.1, 1.48, 0.025),
          purpleMat
        );
        sideStripe.position.set(side * 0.31, 0.56, -0.04);
        this.chassisGroup.add(sideStripe);
      }

      const frontCowl = new THREE.Mesh(
        this.roundedBox(0.56, 0.32, 0.66, 0.12),
        mats.body
      );
      frontCowl.position.set(0, 0.72, 0.66);
      frontCowl.rotation.x = 0.22;
      frontCowl.castShadow = true;
      this.chassisGroup.add(frontCowl);
    }

    // Signature purple glasses-shaped front windshield fairing!
    const glassesGroup = new THREE.Group();
    glassesGroup.position.set(0, 1.0, 0.55);
    glassesGroup.rotation.x = -0.22;
    for (const side of [-1, 1]) {
      const frame = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.032, 10, 22), purpleMat);
      frame.position.set(side * 0.175, 0, 0);
      glassesGroup.add(frame);

      const glass = new THREE.Mesh(new THREE.CircleGeometry(0.135, 18), lensMat);
      glass.position.set(side * 0.175, 0, 0.005);
      glass.userData.skipAO = true;
      glassesGroup.add(glass);
    }
    const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.1, 8), purpleMat);
    bridge.rotation.z = Math.PI / 2;
    bridge.position.set(0, 0.02, 0);
    glassesGroup.add(bridge);
    this.chassisGroup.add(glassesGroup);

    this.addHeadlights([new THREE.Vector3(0, 0.65, 1.01)], false, mats, purpleMat);
    this.addNumberMedallion(2, new THREE.Vector3(0, 0.89, 0.78), -Math.PI / 2 + 0.44, 0.22, mats);

    // Tandem dual-cushion saddle + rear purple pillion grab bar
    this.addSeatMesh(new THREE.Vector3(0, 0.7, -0.1), 0.52, 0.56, mats);

    const rearSeat = new THREE.Mesh(
      this.roundedBox(0.48, 0.12, 0.42, 0.05),
      purpleMat
    );
    rearSeat.position.set(0, 0.74, -0.62);
    this.chassisGroup.add(rearSeat);

    const grabRail = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.036, 8, 18, Math.PI),
      mats.chrome
    );
    grabRail.position.set(0, 0.8, -0.86);
    this.chassisGroup.add(grabRail);

    // Handlebars, pedals, and driver
    this.addHandlebars(new THREE.Vector3(0, 1.06, 0.34), 0.38, purpleMat, mats.chrome, mats);
    this.addPedalAssembly(new THREE.Vector3(0, 0.48, 0.22), 0.38, purpleMat, mats);
    this.driverMount.position.set(0, 0.76, -0.1);
  }

  // =========================================================================
  // 3 (THREE) — 3-Wheel Yellow Jester Trike (EXACTLY 3 spinning wheels)
  // =========================================================================
  private buildCarThree(mats: SharedCarMaterials): void {
    const redMat = this.toyMat({
      color: '#E53935',
      clearcoat: 0.75,
      roughness: 0.2,
    });
    const goldMat = this.toyMat({
      color: '#FFEB3B',
      clearcoat: 0.75,
      roughness: 0.18,
    });

    // 1 front steering wheel + 2 chunky rear wheels = 3 wheels
    this.addWheel(
      {
        x: 0,
        y: 0.38,
        z: 0.88,
        radius: 0.38,
        width: 0.28,
        rimColor: '#E53935',
        hubColor: '#FDD835',
        isFront: true,
        centerMounted: true,
      },
      mats
    );
    for (const side of [-1, 1]) {
      this.addWheel(
        {
          x: side * 0.8,
          y: 0.42,
          z: -0.74,
          radius: 0.42,
          width: 0.34,
          rimColor: '#E53935',
          hubColor: '#FDD835',
          isFront: false,
        },
        mats
      );
    }

    // Tapered yellow trike body + wide rear axle deck
    if (!this.tryAddSculptedChassis(3, 1.34, 0.46, 1.96, 0.32, -0.04, mats, mats.body, redMat, redMat)) {
      const frontSpine = new THREE.Mesh(
        this.roundedBox(0.76, 0.32, 1.4, 0.12),
        mats.body
      );
      frontSpine.position.set(0, 0.48, 0.2);
      frontSpine.castShadow = true;
      frontSpine.receiveShadow = true;
      this.chassisGroup.add(frontSpine);

      const rearDeck = new THREE.Mesh(
        this.roundedBox(1.36, 0.38, 0.96, 0.14),
        mats.body
      );
      rearDeck.position.set(0, 0.5, -0.68);
      rearDeck.castShadow = true;
      rearDeck.receiveShadow = true;
      this.chassisGroup.add(rearDeck);

      for (const side of [-1, 1]) {
        const fender = new THREE.Mesh(
          this.roundedBox(0.28, 0.16, 0.66, 0.06),
          redMat
        );
        fender.position.set(side * 0.62, 0.68, -0.72);
        this.chassisGroup.add(fender);
      }
    }

    // 3 iconic glossy red button-lights along the front yellow hood!
    for (let i = 0; i < 3; i++) {
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 12), redMat);
      btn.scale.set(1, 0.55, 1);
      btn.position.set((i - 1) * 0.22, 0.66, 0.52);
      this.chassisGroup.add(btn);
    }

    this.addHeadlights(
      [new THREE.Vector3(-0.28, 0.52, 0.9), new THREE.Vector3(0.28, 0.52, 0.9)],
      false,
      mats,
      redMat
    );
    this.addNumberMedallion(3, new THREE.Vector3(0, 0.68, 0.8), -Math.PI / 2 + 0.36, 0.24, mats);

    // Red 3-point jester-crown rear tailfin!
    const jesterFin = new THREE.Group();
    jesterFin.position.set(0, 0.72, -1.04);
    const finBase = new THREE.Mesh(
      this.roundedBox(0.92, 0.14, 0.24, 0.05),
      redMat
    );
    jesterFin.add(finBase);

    const prongDefs = [
      { x: -0.34, rotZ: 0.42, h: 0.5 },
      { x: 0, rotZ: 0, h: 0.62 },
      { x: 0.34, rotZ: -0.42, h: 0.5 },
    ];
    for (const p of prongDefs) {
      const pivot = new THREE.Group();
      pivot.position.set(p.x, 0.04, 0);
      pivot.rotation.z = p.rotZ;
      pivot.rotation.x = -0.22;

      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.11, p.h, 14), redMat);
      cone.position.y = p.h * 0.5;
      cone.castShadow = true;
      pivot.add(cone);

      const bell = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), goldMat);
      bell.position.y = p.h + 0.03;
      pivot.add(bell);

      jesterFin.add(pivot);
    }
    this.jesterTailFin = jesterFin;
    this.chassisGroup.add(jesterFin);

    // Seat, handlebars, pedals & driver
    this.addSeatMesh(new THREE.Vector3(0, 0.62, -0.22), 0.68, 0.62, mats);

    const seatBack = new THREE.Mesh(
      this.roundedBox(0.68, 0.46, 0.16, 0.06),
      redMat
    );
    seatBack.position.set(0, 0.82, -0.52);
    seatBack.rotation.x = -0.14;
    this.chassisGroup.add(seatBack);

    this.addHandlebars(new THREE.Vector3(0, 1.0, 0.28), 0.4, redMat, mats.chrome, mats);
    this.addPedalAssembly(new THREE.Vector3(0, 0.44, 0.44), 0.4, redMat, mats);
    this.driverMount.position.set(0, 0.69, -0.22);
  }

  // =========================================================================
  // 4 (FOUR) — 4-Wheel Green Square Jeep ("Four-Wheel Drive!") (EXACTLY 4 wheels)
  // =========================================================================
  private buildCarFour(mats: SharedCarMaterials): void {
    const darkGreenMat = this.toyMat({
      color: '#1B5E20',
      clearcoat: 0.42,
      roughness: 0.34,
    });

    // 4 big beefy green-rimmed off-road tires!
    const jeepWheels: Array<{ x: number; z: number; isFront: boolean }> = [
      { x: -0.9, z: 0.76, isFront: true },
      { x: 0.9, z: 0.76, isFront: true },
      { x: -0.9, z: -0.76, isFront: false },
      { x: 0.9, z: -0.76, isFront: false },
    ];
    for (const w of jeepWheels) {
      this.addWheel(
        {
          x: w.x,
          y: 0.44,
          z: w.z,
          radius: 0.44,
          width: 0.36,
          rimColor: '#43A047',
          hubColor: '#C8E6C9',
          isFront: w.isFront,
          treadStuds: true,
        },
        mats
      );
    }

    // Boxy 2x2 square-block jeep chassis
    if (!this.tryAddSculptedChassis(4, 1.44, 0.58, 2.24, 0.32, 0.02, mats, mats.body, mats.stripe, darkGreenMat)) {
      const lowerPan = new THREE.Mesh(
        this.roundedBox(1.48, 0.24, 2.26, 0.06),
        darkGreenMat
      );
      lowerPan.position.set(0, 0.44, 0);
      lowerPan.castShadow = true;
      lowerPan.receiveShadow = true;
      this.chassisGroup.add(lowerPan);

      for (const side of [-1, 1]) {
        const hoodBlock = new THREE.Mesh(
          this.roundedBox(0.64, 0.36, 0.88, 0.07),
          mats.body
        );
        hoodBlock.position.set(side * 0.34, 0.7, 0.68);
        hoodBlock.castShadow = true;
        hoodBlock.receiveShadow = true;
        this.chassisGroup.add(hoodBlock);

        const sideDoor = new THREE.Mesh(
          this.roundedBox(0.24, 0.4, 1.24, 0.06),
          mats.body
        );
        sideDoor.position.set(side * 0.64, 0.68, -0.08);
        sideDoor.castShadow = true;
        this.chassisGroup.add(sideDoor);

        for (const zPos of [0.76, -0.76]) {
          const arch = new THREE.Mesh(
            this.roundedBox(0.32, 0.12, 0.72, 0.03),
            darkGreenMat
          );
          arch.position.set(side * 0.82, 0.92, zPos);
          this.chassisGroup.add(arch);
        }
      }

      const rearDeck = new THREE.Mesh(
        this.roundedBox(1.36, 0.42, 0.56, 0.07),
        mats.body
      );
      rearDeck.position.set(0, 0.72, -0.84);
      rearDeck.castShadow = true;
      this.chassisGroup.add(rearDeck);
    }

    // Rugged square bull-bar front bumper & square headlights
    const bullBar = new THREE.Mesh(
      this.roundedBox(1.36, 0.18, 0.16, 0.04),
      darkGreenMat
    );
    bullBar.position.set(0, 0.48, 1.18);
    bullBar.castShadow = true;
    this.chassisGroup.add(bullBar);

    this.addHeadlights(
      [new THREE.Vector3(-0.44, 0.7, 1.12), new THREE.Vector3(0.44, 0.7, 1.12)],
      true,
      mats,
      darkGreenMat
    );

    this.addNumberMedallion(4, new THREE.Vector3(0, 0.9, 0.72), -Math.PI / 2 + 0.16, 0.28, mats);

    // Dark-green square rollcage arch
    const cageTop = new THREE.Mesh(
      this.roundedBox(1.26, 0.1, 0.12, 0.03),
      darkGreenMat
    );
    cageTop.position.set(0, 1.56, -0.68);
    cageTop.castShadow = true;
    this.chassisGroup.add(cageTop);

    for (const side of [-1, 1]) {
      const pillar = new THREE.Mesh(
        this.roundedBox(0.11, 0.72, 0.12, 0.03),
        darkGreenMat
      );
      pillar.position.set(side * 0.57, 1.22, -0.68);
      pillar.castShadow = true;
      this.chassisGroup.add(pillar);
    }

    // Seat, steering wheel, pedals, driver
    this.addSeatMesh(new THREE.Vector3(0, 0.58, -0.18), 0.92, 0.7, mats);

    this.addRoundSteeringWheel(
      new THREE.Vector3(0, 1.0, 0.24),
      0.55,
      darkGreenMat,
      mats.body,
      mats
    );
    this.addPedalAssembly(new THREE.Vector3(0, 0.54, 0.44), 0.24, darkGreenMat, mats);
    this.driverMount.position.set(0, 0.65, -0.18);
  }

  // =========================================================================
  // 5 (FIVE) — 5-Wheel Sky-Blue Star Cruiser (EXACTLY 5 spinning wheels)
  // =========================================================================
  private buildCarFive(mats: SharedCarMaterials): void {
    const redMat = this.toyMat({
      color: '#E53935',
      clearcoat: 0.75,
      roughness: 0.2,
    });
    const gloveBlueMat = this.toyMat({
      color: '#1565C0',
      clearcoat: 0.72,
      roughness: 0.18,
    });

    // 2 front + 2 rear + 1 prominent center rear 5th boost wheel = 5 wheels!
    for (const side of [-1, 1]) {
      this.addWheel(
        {
          x: side * 0.84,
          y: 0.36,
          z: 0.82,
          radius: 0.36,
          width: 0.28,
          rimColor: '#29B6F6',
          hubColor: '#FF5252',
          isFront: true,
        },
        mats
      );
      this.addWheel(
        {
          x: side * 0.92,
          y: 0.39,
          z: -0.74,
          radius: 0.39,
          width: 0.3,
          rimColor: '#29B6F6',
          hubColor: '#FF5252',
          isFront: false,
        },
        mats
      );
    }

    // The 5th center rear boost wheel rolling cleanly on the road!
    this.addWheel(
      {
        x: 0,
        y: 0.41,
        z: -1.02,
        radius: 0.41,
        width: 0.34,
        rimColor: '#E53935',
        hubColor: '#FFEB3B',
        isFront: false,
        centerMounted: true,
        treadStuds: true,
      },
      mats
    );

    // Sky-blue cruiser shell
    if (!this.tryAddSculptedChassis(5, 1.38, 0.52, 2.22, 0.28, 0.0, mats, mats.body, redMat, gloveBlueMat)) {
      const floor = new THREE.Mesh(
        this.roundedBox(1.38, 0.2, 2.28, 0.08),
        mats.darkFrame
      );
      floor.position.set(0, 0.36, 0.02);
      floor.castShadow = true;
      this.chassisGroup.add(floor);

      const nose = new THREE.Mesh(
        this.roundedBox(1.12, 0.34, 0.98, 0.14),
        mats.body
      );
      nose.position.set(0, 0.54, 0.76);
      nose.rotation.x = 0.08;
      nose.castShadow = true;
      this.chassisGroup.add(nose);

      for (const side of [-1, 1]) {
        const pod = new THREE.Mesh(
          this.roundedBox(0.32, 0.36, 1.32, 0.12),
          mats.body
        );
        pod.position.set(side * 0.64, 0.52, -0.02);
        pod.castShadow = true;
        this.chassisGroup.add(pod);

        const stripe = new THREE.Mesh(
          this.roundedBox(0.34, 0.08, 1.08, 0.03),
          redMat
        );
        stripe.position.set(side * 0.64, 0.58, -0.02);
        this.chassisGroup.add(stripe);
      }

      const rearDeck = new THREE.Mesh(
        this.roundedBox(1.34, 0.26, 0.66, 0.1),
        mats.body
      );
      rearDeck.position.set(0, 0.78, -0.82);
      rearDeck.castShadow = true;
      this.chassisGroup.add(rearDeck);
    }

    // Red 5-point star emblem on front nose!
    const starGeo = new THREE.ExtrudeGeometry(createStarShape(0.24, 0.105, 5), {
      depth: 0.05,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
    });
    starGeo.center();
    const noseStar = new THREE.Mesh(starGeo, redMat);
    noseStar.position.set(0, 0.52, 1.26);
    noseStar.castShadow = true;
    this.chassisGroup.add(noseStar);

    this.addHeadlights(
      [new THREE.Vector3(-0.4, 0.54, 1.24), new THREE.Vector3(0.4, 0.54, 1.24)],
      false,
      mats
    );
    this.addNumberMedallion(5, new THREE.Vector3(0, 0.74, 0.84), -Math.PI / 2 + 0.32, 0.27, mats);

    // High-five blue glove-wing rear spoiler!
    this.addSpoilerAero(new THREE.Vector3(0, 1.18, -1.04), 1.52, -0.12, mats.body, mats);

    for (const side of [-1, 1]) {
      const strut = new THREE.Mesh(
        this.roundedBox(0.08, 0.36, 0.14, 0.02),
        mats.darkFrame
      );
      strut.position.set(side * 0.42, 0.98, -0.98);
      this.chassisGroup.add(strut);

      const glovePlate = new THREE.Mesh(
        this.roundedBox(0.08, 0.28, 0.42, 0.04),
        gloveBlueMat
      );
      glovePlate.position.set(side * 0.76, 1.2, -1.04);
      this.chassisGroup.add(glovePlate);
    }

    this.addSeatMesh(new THREE.Vector3(0, 0.48, -0.14), 0.72, 0.66, mats);

    this.addRoundSteeringWheel(new THREE.Vector3(0, 0.94, 0.24), 0.56, mats.darkFrame, redMat, mats);
    this.addPedalAssembly(new THREE.Vector3(0, 0.5, 0.44), 0.22, redMat, mats);
    this.driverMount.position.set(0, 0.55, -0.14);
  }

  // =========================================================================
  // 6 (SIX) — 6-Wheel Purple Dice Roller (EXACTLY 6 spinning wheels)
  // =========================================================================
  private buildCarSix(mats: SharedCarMaterials): void {
    const deepPurpleMat = this.toyMat({
      color: '#5E35B1',
      clearcoat: 0.65,
      roughness: 0.22,
    });

    // 3 pairs along left & right sides = 6 spinning wheels with crisp white rims!
    const zPositions = [0.88, 0.0, -0.88];
    for (let i = 0; i < zPositions.length; i++) {
      for (const side of [-1, 1]) {
        this.addWheel(
          {
            x: side * 0.88,
            y: 0.35,
            z: zPositions[i],
            radius: 0.35,
            width: 0.25,
            rimColor: '#FFFFFF',
            hubColor: '#7E57C2',
            isFront: i === 0,
          },
          mats
        );
      }
    }

    // Purple rectangular dice-box chassis
    if (!this.tryAddSculptedChassis(6, 1.38, 0.54, 2.42, 0.26, 0.0, mats, mats.body, mats.stripe, deepPurpleMat)) {
      const floor = new THREE.Mesh(
        this.roundedBox(1.44, 0.2, 2.52, 0.07),
        deepPurpleMat
      );
      floor.position.set(0, 0.34, 0);
      floor.castShadow = true;
      this.chassisGroup.add(floor);

      const nose = new THREE.Mesh(
        this.roundedBox(1.2, 0.38, 0.92, 0.12),
        mats.body
      );
      nose.position.set(0, 0.54, 0.84);
      nose.castShadow = true;
      this.chassisGroup.add(nose);

      const rearDeck = new THREE.Mesh(
        this.roundedBox(1.24, 0.44, 0.66, 0.12),
        mats.body
      );
      rearDeck.position.set(0, 0.58, -0.88);
      rearDeck.castShadow = true;
      this.chassisGroup.add(rearDeck);
    }

    // Giant dice-dot panels decorating left & right side pods!
    const diceMatList: THREE.MeshStandardMaterial[] = [];
    for (const pips of [1, 2, 3, 4, 5, 6]) {
      const tex = createDiceFaceTexture(pips, '#7E57C2');
      this.disposableTextures.push(tex);
      diceMatList.push(
        this.toyMat({
          color: '#FFFFFF',
          map: tex,
          clearcoat: 0.65,
          roughness: 0.2,
        })
      );
    }

    const sideCubeGeo = this.roundedBox(0.32, 0.34, 0.34, 0.05);
    const leftPips = [0, 2, 4]; // dice faces 1, 3, 5
    const rightPips = [1, 3, 5]; // dice faces 2, 4, 6
    const podZs = [0.44, 0.0, -0.44];

    for (let i = 0; i < 3; i++) {
      const leftBlock = new THREE.Mesh(sideCubeGeo, diceMatList[leftPips[i]]);
      leftBlock.position.set(-0.64, 0.56, podZs[i]);
      leftBlock.castShadow = true;
      this.chassisGroup.add(leftBlock);

      const rightBlock = new THREE.Mesh(sideCubeGeo, diceMatList[rightPips[i]]);
      rightBlock.position.set(0.64, 0.56, podZs[i]);
      rightBlock.castShadow = true;
      this.chassisGroup.add(rightBlock);
    }

    // White dice-inspired rear spoiler & bumpers
    this.addSpoilerAero(new THREE.Vector3(0, 1.08, -1.08), 1.42, -0.12, mats.stripe, mats);

    for (const side of [-1, 1]) {
      const strut = new THREE.Mesh(
        this.roundedBox(0.08, 0.34, 0.14, 0.02),
        deepPurpleMat
      );
      strut.position.set(side * 0.4, 0.9, -1.02);
      this.chassisGroup.add(strut);
    }

    this.addHeadlights(
      [new THREE.Vector3(-0.42, 0.54, 1.3), new THREE.Vector3(0.42, 0.54, 1.3)],
      true,
      mats,
      mats.stripe
    );
    this.addNumberMedallion(6, new THREE.Vector3(0, 0.76, 0.9), -Math.PI / 2 + 0.25, 0.27, mats);

    this.addSeatMesh(new THREE.Vector3(0, 0.48, -0.16), 0.84, 0.68, mats);

    this.addRoundSteeringWheel(
      new THREE.Vector3(0, 0.94, 0.24),
      0.56,
      mats.stripe,
      deepPurpleMat,
      mats
    );
    this.addPedalAssembly(new THREE.Vector3(0, 0.5, 0.46), 0.23, mats.stripe, mats);
    this.driverMount.position.set(0, 0.55, -0.16);
  }

  // =========================================================================
  // 7 (SEVEN) — 7-Wheel Rainbow Racer (EXACTLY 7 spinning wheels)
  // =========================================================================
  private buildCarSeven(mats: SharedCarMaterials): void {
    const goldMat = this.toyMat({
      color: '#FFD54F',
      emissive: '#FF8F00',
      emissiveIntensity: 1.45,
      clearcoat: 0.78,
      roughness: 0.18,
      metalness: 0.22,
    });

    // 1 leading front nose wheel + 3 pairs of side wheels = 7 spinning wheels with the 7 rainbow colors!
    this.addWheel(
      {
        x: 0,
        y: 0.35,
        z: 1.08,
        radius: 0.35,
        width: 0.28,
        rimColor: RAINBOW_COLORS[0], // Red
        hubColor: '#FFD54F',
        isFront: true,
        centerMounted: true,
      },
      mats
    );

    const pairDefs: Array<{ z: number; leftColor: string; rightColor: string; isFront: boolean; radius: number }> = [
      { z: 0.46, leftColor: RAINBOW_COLORS[1], rightColor: RAINBOW_COLORS[2], isFront: true, radius: 0.34 },
      { z: -0.26, leftColor: RAINBOW_COLORS[3], rightColor: RAINBOW_COLORS[4], isFront: false, radius: 0.34 },
      { z: -0.96, leftColor: RAINBOW_COLORS[5], rightColor: RAINBOW_COLORS[6], isFront: false, radius: 0.36 },
    ];
    for (const p of pairDefs) {
      this.addWheel(
        {
          x: -0.86,
          y: p.radius,
          z: p.z,
          radius: p.radius,
          width: 0.24,
          rimColor: p.leftColor,
          hubColor: '#FFFFFF',
          isFront: p.isFront,
        },
        mats
      );
      this.addWheel(
        {
          x: 0.86,
          y: p.radius,
          z: p.z,
          radius: p.radius,
          width: 0.24,
          rimColor: p.rightColor,
          hubColor: '#FFFFFF',
          isFront: p.isFront,
        },
        mats
      );
    }

    // 7-segment rainbow-striped dragster chassis!
    if (!this.tryAddSculptedChassis(7, 1.34, 0.52, 2.38, 0.26, -0.05, mats, mats.body, goldMat, mats.accent)) {
      const floor = new THREE.Mesh(
        this.roundedBox(1.36, 0.18, 2.56, 0.07),
        mats.darkFrame
      );
      floor.position.set(0, 0.34, -0.04);
      floor.castShadow = true;
      this.chassisGroup.add(floor);

      for (let i = 0; i < 7; i++) {
        const bandMat = this.toyMat({
          color: RAINBOW_COLORS[i],
          clearcoat: 0.76,
          clearcoatRoughness: 0.15,
          roughness: 0.2,
        });
        this.applyRimIfPhysical(bandMat);
        const zCenter = 0.82 - i * 0.33;
        const bandWidth = i < 2 ? 0.92 + i * 0.14 : 1.28;
        const bandHeight = i >= 5 ? 0.42 : 0.32;
        const band = new THREE.Mesh(
          this.roundedBox(bandWidth, bandHeight, 0.31, 0.07),
          bandMat
        );
        band.position.set(0, 0.52 + (i >= 5 ? 0.05 : 0), zCenter);
        band.castShadow = true;
        band.receiveShadow = true;
        this.chassisGroup.add(band);
      }
    }

    // Rainbow arch spoiler at the back
    const archGroup = new THREE.Group();
    archGroup.position.set(0, 0.82, -1.04);
    for (let i = 0; i < 7; i++) {
      const arcMat = this.toyMat({
        color: RAINBOW_COLORS[i],
        clearcoat: 0.72,
        roughness: 0.2,
      });
      const arc = new THREE.Mesh(
        new THREE.TorusGeometry(0.68 - i * 0.045, 0.028, 8, 20, Math.PI),
        arcMat
      );
      archGroup.add(arc);
    }
    this.rainbowArch = archGroup;
    this.chassisGroup.add(archGroup);

    // Spinning golden lucky star flag at the back!
    const flagGroup = new THREE.Group();
    flagGroup.position.set(0.46, 0.78, -1.24);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.9, 8), mats.chrome);
    pole.position.y = 0.45;
    flagGroup.add(pole);

    const starSpinner = new THREE.Group();
    starSpinner.position.y = 0.96;
    const starGeo = new THREE.ExtrudeGeometry(createStarShape(0.22, 0.095, 5), {
      depth: 0.05,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.014,
      bevelSegments: 2,
    });
    starGeo.center();
    const luckyStar = new THREE.Mesh(starGeo, goldMat);
    luckyStar.castShadow = true;
    starSpinner.add(luckyStar);
    flagGroup.add(starSpinner);

    this.luckyStarFlag = starSpinner;
    this.chassisGroup.add(flagGroup);

    this.addHeadlights(
      [new THREE.Vector3(-0.34, 0.56, 0.98), new THREE.Vector3(0.34, 0.56, 0.98)],
      false,
      mats,
      goldMat
    );
    this.addNumberMedallion(7, new THREE.Vector3(0, 0.72, 0.68), -Math.PI / 2 + 0.34, 0.26, mats);

    this.addSeatMesh(new THREE.Vector3(0, 0.64, -0.2), 0.74, 0.62, mats);

    this.addRoundSteeringWheel(new THREE.Vector3(0, 0.98, 0.2), 0.52, goldMat, mats.body, mats);
    this.addPedalAssembly(new THREE.Vector3(0, 0.54, 0.42), 0.22, goldMat, mats);
    this.driverMount.position.set(0, 0.71, -0.2);
  }

  // =========================================================================
  // 8 (EIGHT) — 8-Wheel Magenta Octo-Racer (EXACTLY 8 spinning wheels)
  // =========================================================================
  private buildCarEight(mats: SharedCarMaterials): void {
    const maskPlumMat = this.toyMat({
      color: '#AD1457',
      clearcoat: 0.7,
      roughness: 0.2,
    });
    const pinkLegMat = this.toyMat({
      color: '#F48FB1',
      clearcoat: 0.65,
      roughness: 0.22,
    });

    // 4 pairs along left & right sides = 8 spinning wheels with hot-pink rims!
    const zPairs = [0.96, 0.32, -0.32, -0.96];
    for (let i = 0; i < zPairs.length; i++) {
      for (const side of [-1, 1]) {
        this.addWheel(
          {
            x: side * 0.88,
            y: 0.32,
            z: zPairs[i],
            radius: 0.32,
            width: 0.24,
            rimColor: '#EC407A',
            hubColor: '#FCE4EC',
            isFront: i === 0,
          },
          mats
        );

        // 8 cute articulated pink bumper-legs arching over each fender!
        const legPivot = new THREE.Group();
        legPivot.position.set(side * 0.62, 0.64, zPairs[i]);
        const baseRotZ = -side * 0.25;
        legPivot.rotation.z = baseRotZ;

        const archSegment = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.065, 0.34, 6, 10),
          mats.body
        );
        archSegment.rotation.z = side * (Math.PI / 2.2);
        archSegment.position.set(side * 0.16, 0.06, 0);
        archSegment.castShadow = true;
        legPivot.add(archSegment);

        const tipPad = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), pinkLegMat);
        tipPad.position.set(side * 0.35, -0.02, 0);
        legPivot.add(tipPad);

        this.chassisGroup.add(legPivot);
        this.octoLegs.push({ pivot: legPivot, side, index: i, baseRotZ });
      }
    }

    // Heroic magenta Octoblock crawler hull
    if (!this.tryAddSculptedChassis(8, 1.36, 0.52, 2.46, 0.28, 0.0, mats, mats.body, pinkLegMat, maskPlumMat)) {
      const hull = new THREE.Mesh(
        this.roundedBox(1.36, 0.36, 2.52, 0.13),
        mats.body
      );
      hull.position.set(0, 0.48, 0);
      hull.castShadow = true;
      hull.receiveShadow = true;
      this.chassisGroup.add(hull);
    }

    // Superhero domino eye-mask grille on front nose!
    const maskGeo = new THREE.ExtrudeGeometry(createDominoMaskShape(1.12, 0.36), {
      depth: 0.08,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2,
    });
    maskGeo.center();
    const frontMask = new THREE.Mesh(maskGeo, maskPlumMat);
    frontMask.position.set(0, 0.52, 1.26);
    frontMask.castShadow = true;
    this.chassisGroup.add(frontMask);

    this.addHeadlights(
      [new THREE.Vector3(-0.34, 0.52, 1.3), new THREE.Vector3(0.34, 0.52, 1.3)],
      false,
      mats,
      pinkLegMat
    );
    this.addNumberMedallion(8, new THREE.Vector3(0, 0.7, 0.88), -Math.PI / 2 + 0.24, 0.27, mats);

    // Rear Octo-fin & seat
    this.addSpoilerAero(new THREE.Vector3(0, 0.94, -1.1), 1.32, -0.15, maskPlumMat, mats);

    this.addSeatMesh(new THREE.Vector3(0, 0.62, -0.16), 0.84, 0.68, mats);

    this.addRoundSteeringWheel(new THREE.Vector3(0, 0.98, 0.24), 0.54, maskPlumMat, pinkLegMat, mats);
    this.addPedalAssembly(new THREE.Vector3(0, 0.54, 0.46), 0.23, pinkLegMat, mats);
    this.driverMount.position.set(0, 0.69, -0.16);
  }

  // =========================================================================
  // 9 (NINE) — 9-Wheel 3-Tone Grey Square Cruiser (EXACTLY 9 spinning wheels)
  // =========================================================================
  private buildCarNine(mats: SharedCarMaterials): void {
    const greyLight = this.toyMat({
      color: '#BDBDBD',
      clearcoat: 0.58,
      roughness: 0.26,
    });
    this.applyRimIfPhysical(greyLight);
    const greyMid = this.toyMat({
      color: '#9E9E9E',
      clearcoat: 0.58,
      roughness: 0.26,
    });
    this.applyRimIfPhysical(greyMid);
    const greyDark = this.toyMat({
      color: '#757575',
      clearcoat: 0.58,
      roughness: 0.26,
    });
    this.applyRimIfPhysical(greyDark);
    const charcoal = this.toyMat({
      color: '#424242',
      clearcoat: 0.35,
      roughness: 0.38,
    });

    // 1 wide center front steering wheel + 4 pairs along left & right sides = 9 wheels!
    this.addWheel(
      {
        x: 0,
        y: 0.36,
        z: 1.08,
        radius: 0.36,
        width: 0.4,
        rimColor: '#BDBDBD',
        hubColor: '#424242',
        isFront: true,
        centerMounted: true,
        treadStuds: true,
      },
      mats
    );

    const sideZ = [0.6, 0.06, -0.48, -1.02];
    const sideColors = ['#BDBDBD', '#9E9E9E', '#757575', '#616161'];
    for (let i = 0; i < sideZ.length; i++) {
      for (const side of [-1, 1]) {
        this.addWheel(
          {
            x: side * 0.9,
            y: i === 3 ? 0.34 : 0.32,
            z: sideZ[i],
            radius: i === 3 ? 0.34 : 0.32,
            width: 0.23,
            rimColor: sideColors[i],
            hubColor: '#ECEFF1',
            isFront: false,
          },
          mats
        );
      }
    }

    // Wide sturdy 3x3 three-tone grey stepped block chassis!
    if (!this.tryAddSculptedChassis(9, 1.44, 0.54, 2.36, 0.28, -0.1, mats, greyMid, greyLight, greyDark)) {
      const baseFrame = new THREE.Mesh(
        this.roundedBox(1.48, 0.2, 2.38, 0.06),
        charcoal
      );
      baseFrame.position.set(0, 0.34, -0.14);
      baseFrame.castShadow = true;
      this.chassisGroup.add(baseFrame);

      const bandSpecs = [
        { x: -0.46, mat: greyLight },
        { x: 0, mat: greyMid },
        { x: 0.46, mat: greyDark },
      ];
      for (const b of bandSpecs) {
        const hoodPiece = new THREE.Mesh(
          this.roundedBox(0.44, 0.32, 0.8, 0.06),
          b.mat
        );
        hoodPiece.position.set(b.x, 0.56, 0.56);
        hoodPiece.castShadow = true;
        this.chassisGroup.add(hoodPiece);

        const rearPiece = new THREE.Mesh(
          this.roundedBox(0.44, 0.38, 0.72, 0.06),
          b.mat
        );
        rearPiece.position.set(b.x, 0.6, -0.88);
        rearPiece.castShadow = true;
        this.chassisGroup.add(rearPiece);
      }
    }

    // Dual chrome sneeze-horn pipes curving up at the rear!
    for (const side of [-1, 1]) {
      const hornGroup = new THREE.Group();
      hornGroup.position.set(side * 0.46, 0.78, -1.04);

      const stack = new THREE.Mesh(
        new THREE.CylinderGeometry(0.065, 0.055, 0.46, 12),
        mats.chrome
      );
      stack.position.y = 0.22;
      stack.rotation.x = -0.24;
      stack.castShadow = true;
      hornGroup.add(stack);

      const bell = new THREE.Mesh(
        new THREE.CylinderGeometry(0.115, 0.065, 0.12, 14),
        mats.chrome
      );
      bell.position.set(0, 0.46, -0.06);
      bell.rotation.x = -0.24;
      hornGroup.add(bell);

      this.sneezePipes.push(hornGroup);
      this.chassisGroup.add(hornGroup);
    }

    this.addHeadlights(
      [new THREE.Vector3(-0.46, 0.56, 0.98), new THREE.Vector3(0.46, 0.56, 0.98)],
      true,
      mats,
      charcoal
    );
    this.addNumberMedallion(9, new THREE.Vector3(0, 0.74, 0.66), -Math.PI / 2 + 0.2, 0.27, mats);

    this.addSeatMesh(new THREE.Vector3(0, 0.48, -0.2), 1.06, 0.66, mats);

    this.addRoundSteeringWheel(new THREE.Vector3(0, 0.94, 0.18), 0.54, charcoal, greyLight, mats);
    this.addPedalAssembly(new THREE.Vector3(0, 0.5, 0.38), 0.24, charcoal, mats);
    this.driverMount.position.set(0, 0.55, -0.2);
  }

  // =========================================================================
  // 10 (TEN) — 10-Wheel White & Red Rocket Car (EXACTLY 10 spinning wheels)
  // =========================================================================
  private buildCarTen(mats: SharedCarMaterials): void {
    const whiteShellMat = this.toyMat({
      color: '#FFFFFF',
      clearcoat: 0.82,
      clearcoatRoughness: 0.12,
      roughness: 0.16,
    });
    this.applyRimIfPhysical(whiteShellMat);
    const redBorderMat = this.toyMat({
      color: '#E53935',
      clearcoat: 0.78,
      clearcoatRoughness: 0.14,
      roughness: 0.18,
    });
    this.applyRimIfPhysical(redBorderMat);
    const flameMat = new THREE.MeshStandardMaterial({
      color: '#FFF59D',
      emissive: '#FFAB00',
      emissiveIntensity: 1.9,
      roughness: 0.2,
    });
    const innerFlameMat = new THREE.MeshStandardMaterial({
      color: '#FF5722',
      emissive: '#FF3D00',
      emissiveIntensity: 1.8,
      roughness: 0.2,
    });

    // 5 pairs neatly spaced along left & right sides = 10 spinning wheels with glowing HDR red rims!
    const zPairs = [1.1, 0.55, 0.0, -0.55, -1.1];
    for (let i = 0; i < zPairs.length; i++) {
      for (const side of [-1, 1]) {
        this.addWheel(
          {
            x: side * 0.88,
            y: 0.3,
            z: zPairs[i],
            radius: 0.3,
            width: 0.23,
            rimColor: '#E53935',
            hubColor: '#FFFFFF',
            isFront: i === 0,
            glowingRim: true,
          },
          mats
        );
      }
    }

    // Long sleek white-with-red-border rocket chassis
    if (!this.tryAddSculptedChassis(10, 1.36, 0.56, 2.86, 0.24, 0.04, mats, whiteShellMat, redBorderMat, redBorderMat)) {
      const floor = new THREE.Mesh(
        this.roundedBox(1.38, 0.18, 2.84, 0.07),
        redBorderMat
      );
      floor.position.set(0, 0.32, 0);
      floor.castShadow = true;
      this.chassisGroup.add(floor);

      const nose = new THREE.Mesh(
        this.roundedBox(1.08, 0.32, 1.08, 0.14),
        whiteShellMat
      );
      nose.position.set(0, 0.5, 0.9);
      nose.rotation.x = 0.08;
      nose.castShadow = true;
      this.chassisGroup.add(nose);

      const rocketNoseTip = new THREE.Mesh(
        new THREE.ConeGeometry(0.46, 0.56, 20),
        redBorderMat
      );
      rocketNoseTip.rotation.x = Math.PI / 2;
      rocketNoseTip.scale.set(1.15, 1, 0.65);
      rocketNoseTip.position.set(0, 0.44, 1.56);
      rocketNoseTip.castShadow = true;
      this.chassisGroup.add(rocketNoseTip);

      for (const side of [-1, 1]) {
        const sidePod = new THREE.Mesh(
          this.roundedBox(0.32, 0.34, 1.62, 0.1),
          whiteShellMat
        );
        sidePod.position.set(side * 0.64, 0.48, -0.02);
        sidePod.castShadow = true;
        this.chassisGroup.add(sidePod);

        const redTrim = new THREE.Mesh(
          this.roundedBox(0.34, 0.085, 1.48, 0.03),
          redBorderMat
        );
        redTrim.position.set(side * 0.64, 0.56, -0.02);
        this.chassisGroup.add(redTrim);

        const fin = new THREE.Mesh(
          this.roundedBox(0.08, 0.46, 0.54, 0.03),
          redBorderMat
        );
        fin.position.set(side * 0.58, 0.86, -1.16);
        fin.rotation.x = -0.32;
        fin.rotation.z = -side * 0.16;
        fin.castShadow = true;
        this.chassisGroup.add(fin);
      }

      const rearDeck = new THREE.Mesh(
        this.roundedBox(1.18, 0.36, 0.72, 0.12),
        whiteShellMat
      );
      rearDeck.position.set(0, 0.54, -1.04);
      rearDeck.castShadow = true;
      this.chassisGroup.add(rearDeck);
    }

    // Red star nose badge + crisp 10 medallion
    const starGeo = new THREE.ExtrudeGeometry(createStarShape(0.2, 0.09, 5), {
      depth: 0.04,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.01,
      bevelSegments: 2,
    });
    starGeo.center();
    const starBadge = new THREE.Mesh(starGeo, whiteShellMat);
    starBadge.position.set(0, 0.5, 1.62);
    this.chassisGroup.add(starBadge);

    this.addHeadlights(
      [new THREE.Vector3(-0.38, 0.5, 1.42), new THREE.Vector3(0.38, 0.5, 1.42)],
      false,
      mats,
      redBorderMat
    );
    this.addNumberMedallion(10, new THREE.Vector3(0, 0.7, 0.94), -Math.PI / 2 + 0.3, 0.28, mats);

    // Twin glowing red-and-gold rocket thrusters on the back!
    const thrusterTwin =
      this.detailLevel === 'hero'
        ? AssetLibrary.getModelClone(
            'exhaust_twin',
            this.createCarMaterialMap(mats, redBorderMat, mats.chrome, redBorderMat)
          )
        : null;
    if (thrusterTwin) {
      const bounds = getModelBounds('exhaust_twin');
      if (bounds) {
        const sx = 0.88 / Math.max(0.2, bounds.size.x);
        const sy = 0.34 / Math.max(0.1, bounds.size.y);
        const sz = 0.52 / Math.max(0.2, bounds.size.z);
        thrusterTwin.scale.set(sx, sy, sz);
        thrusterTwin.position.set(-bounds.center.x * sx, 0.58 - bounds.center.y * sy, -1.36 - bounds.center.z * sz);
      } else {
        thrusterTwin.position.set(0, 0.58, -1.36);
      }
      this.chassisGroup.add(thrusterTwin);
    }

    for (const side of [-1, 1]) {
      const thruster = new THREE.Group();
      thruster.position.set(side * 0.3, 0.58, -1.36);

      if (!thrusterTwin) {
        const housing = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.16, 0.42, 16),
          redBorderMat
        );
        housing.rotation.x = Math.PI / 2;
        housing.castShadow = true;
        thruster.add(housing);

        const nozzle = new THREE.Mesh(
          new THREE.CylinderGeometry(0.16, 0.11, 0.14, 14),
          mats.chrome
        );
        nozzle.rotation.x = Math.PI / 2;
        nozzle.position.z = -0.24;
        thruster.add(nozzle);
      }

      const outerFlame = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.44, 14), innerFlameMat);
      outerFlame.rotation.x = -Math.PI / 2;
      outerFlame.position.z = -0.48;
      outerFlame.userData.skipAO = true;
      thruster.add(outerFlame);
      this.rocketFlames.push(outerFlame);

      const coreFlame = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.32, 12), flameMat);
      coreFlame.rotation.x = -Math.PI / 2;
      coreFlame.position.z = -0.44;
      coreFlame.userData.skipAO = true;
      thruster.add(coreFlame);
      this.rocketFlames.push(coreFlame);

      this.chassisGroup.add(thruster);
    }

    this.addSeatMesh(new THREE.Vector3(0, 0.46, -0.18), 0.76, 0.66, mats);

    this.addRoundSteeringWheel(
      new THREE.Vector3(0, 0.94, 0.24),
      0.56,
      redBorderMat,
      whiteShellMat,
      mats
    );
    this.addPedalAssembly(new THREE.Vector3(0, 0.48, 0.48), 0.22, redBorderMat, mats);
    this.driverMount.position.set(0, 0.53, -0.18);
  }

  // Helper for adding twin turbo exhaust flames on 11-20 high-tech rally cars
  private addTurboExhausts(
    zPos: number,
    xSpread: number,
    yPos: number,
    housingMat: THREE.Material,
    flameColor: string,
    mats: SharedCarMaterials
  ): void {
    const outerMat = new THREE.MeshStandardMaterial({
      color: flameColor,
      emissive: flameColor,
      emissiveIntensity: 1.8,
      roughness: 0.2,
    });
    const coreMat = new THREE.MeshStandardMaterial({
      color: '#FFF9C4',
      emissive: '#FFF59D',
      emissiveIntensity: 2.0,
      roughness: 0.15,
    });

    const exhaustTwin =
      this.detailLevel === 'hero'
        ? AssetLibrary.getModelClone(
            'exhaust_twin',
            this.createCarMaterialMap(mats, housingMat, mats.chrome, housingMat)
          )
        : null;
    if (exhaustTwin) {
      const bounds = getModelBounds('exhaust_twin');
      if (bounds) {
        const sx = (xSpread * 2 + 0.28) / Math.max(0.25, bounds.size.x);
        const sy = 0.3 / Math.max(0.1, bounds.size.y);
        const sz = 0.46 / Math.max(0.2, bounds.size.z);
        exhaustTwin.scale.set(sx, sy, sz);
        exhaustTwin.position.set(-bounds.center.x * sx, yPos - bounds.center.y * sy, zPos - bounds.center.z * sz);
      } else {
        exhaustTwin.position.set(0, yPos, zPos);
      }
      this.chassisGroup.add(exhaustTwin);
    }

    for (const side of [-1, 1]) {
      const exhaust = new THREE.Group();
      exhaust.position.set(side * xSpread, yPos, zPos);

      if (!exhaustTwin) {
        const pipe = new THREE.Mesh(
          new THREE.CylinderGeometry(0.12, 0.14, 0.4, 14),
          housingMat
        );
        pipe.rotation.x = Math.PI / 2;
        pipe.castShadow = true;
        exhaust.add(pipe);

        const rim = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.1, 0.12, 14),
          mats.chrome
        );
        rim.rotation.x = Math.PI / 2;
        rim.position.z = -0.22;
        exhaust.add(rim);
      }

      const outerFlame = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.38, 12), outerMat);
      outerFlame.rotation.x = -Math.PI / 2;
      outerFlame.position.z = -0.44;
      outerFlame.userData.skipAO = true;
      exhaust.add(outerFlame);
      this.rocketFlames.push(outerFlame);

      const coreFlame = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.28, 10), coreMat);
      coreFlame.rotation.x = -Math.PI / 2;
      coreFlame.position.z = -0.4;
      coreFlame.userData.skipAO = true;
      exhaust.add(coreFlame);
      this.rocketFlames.push(coreFlame);

      this.chassisGroup.add(exhaust);
    }
  }

  private addTurboWheels(
    pairs: number[],
    halfWidth: number,
    radius: number,
    rimColor: string,
    hubColor: string,
    mats: SharedCarMaterials,
    treadStuds = false
  ): void {
    for (let i = 0; i < pairs.length; i++) {
      for (const side of [-1, 1]) {
        this.addWheel(
          {
            x: side * halfWidth,
            y: radius,
            z: pairs[i],
            radius,
            width: 0.25,
            rimColor,
            hubColor,
            isFront: i === 0,
            treadStuds,
            glowingRim: true,
          },
          mats
        );
      }
    }
  }

  // =========================================================================
  // 11 (ELEVEN) — Red & White Soccer Turbo Car (6 glowing-rim wheels)
  // =========================================================================
  private buildCarEleven(mats: SharedCarMaterials): void {
    const redMat = this.toyMat({
      color: '#E53935',
      clearcoat: 0.82,
      roughness: 0.18,
    });
    this.applyRimIfPhysical(redMat);
    const whiteMat = this.toyMat({
      color: '#FFFFFF',
      clearcoat: 0.82,
      roughness: 0.16,
    });
    this.applyRimIfPhysical(whiteMat);
    const darkTrim = this.toyMat({
      color: '#1E2430',
      clearcoat: 0.5,
      roughness: 0.3,
    });

    this.addTurboWheels([1.02, 0.0, -1.02], 0.92, 0.34, '#E53935', '#FFFFFF', mats, true);

    if (!this.tryAddSculptedChassis(11, 1.42, 0.52, 2.68, 0.26, 0.0, mats, whiteMat, redMat, redMat)) {
      const floor = new THREE.Mesh(this.roundedBox(1.42, 0.2, 2.72, 0.08), darkTrim);
      floor.position.set(0, 0.34, 0);
      floor.castShadow = true;
      this.chassisGroup.add(floor);

      const hood = new THREE.Mesh(this.roundedBox(1.18, 0.36, 1.02, 0.14), whiteMat);
      hood.position.set(0, 0.54, 0.82);
      hood.castShadow = true;
      this.chassisGroup.add(hood);

      for (const side of [-1, 1]) {
        const pod = new THREE.Mesh(this.roundedBox(0.32, 0.34, 1.48, 0.1), redMat);
        pod.position.set(side * 0.66, 0.52, -0.04);
        pod.castShadow = true;
        this.chassisGroup.add(pod);
      }

      const rearDeck = new THREE.Mesh(this.roundedBox(1.22, 0.38, 0.68, 0.12), redMat);
      rearDeck.position.set(0, 0.58, -0.96);
      rearDeck.castShadow = true;
      this.chassisGroup.add(rearDeck);
    }

    // Checkered soccer goal-post rear wing
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.68, 12), whiteMat);
      post.position.set(side * 0.58, 0.88, -1.16);
      this.chassisGroup.add(post);
    }

    const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.24, 12), whiteMat);
    crossbar.rotation.z = Math.PI / 2;
    crossbar.position.set(0, 1.2, -1.16);
    crossbar.castShadow = true;
    this.chassisGroup.add(crossbar);

    // Mini soccer-ball hood crest
    const hoodBall = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 14), whiteMat);
    hoodBall.position.set(0, 0.54, 1.34);
    this.chassisGroup.add(hoodBall);

    this.addHeadlights(
      [new THREE.Vector3(-0.4, 0.54, 1.32), new THREE.Vector3(0.4, 0.54, 1.32)],
      false,
      mats,
      redMat
    );
    this.addNumberMedallion(11, new THREE.Vector3(0, 0.74, 0.86), -Math.PI / 2 + 0.28, 0.29, mats);
    this.addTurboExhausts(-1.34, 0.34, 0.54, redMat, '#FF6D00', mats);

    this.addSeatMesh(new THREE.Vector3(0, 0.48, -0.18), 0.8, 0.66, mats);

    this.addRoundSteeringWheel(new THREE.Vector3(0, 0.94, 0.24), 0.56, redMat, whiteMat, mats);
    this.addPedalAssembly(new THREE.Vector3(0, 0.5, 0.46), 0.22, redMat, mats);
    this.driverMount.position.set(0, 0.55, -0.18);
  }

  // =========================================================================
  // 12 (TWELVE) — Glowing Golden Super-Rectangle Array Cruiser (8 wheels)
  // =========================================================================
  private buildCarTwelve(mats: SharedCarMaterials): void {
    const goldMat = this.toyMat({
      color: '#FFD54F',
      emissive: '#FFAB00',
      emissiveIntensity: 1.8,
      clearcoat: 0.85,
      roughness: 0.15,
      metalness: 0.32,
    });
    const orangeMat = this.toyMat({
      color: '#FB8C00',
      clearcoat: 0.78,
      roughness: 0.2,
    });
    this.applyRimIfPhysical(orangeMat);

    this.addTurboWheels([1.05, 0.35, -0.35, -1.05], 0.94, 0.32, '#FFD54F', '#FB8C00', mats);

    if (!this.tryAddSculptedChassis(12, 1.48, 0.52, 2.84, 0.26, 0.0, mats, orangeMat, goldMat, goldMat)) {
      const floor = new THREE.Mesh(this.roundedBox(1.5, 0.2, 2.86, 0.08), orangeMat);
      floor.position.set(0, 0.34, 0);
      floor.castShadow = true;
      this.chassisGroup.add(floor);

      const aeroHood = new THREE.Mesh(this.roundedBox(1.26, 0.34, 1.04, 0.13), mats.body);
      aeroHood.position.set(0, 0.52, 0.9);
      aeroHood.castShadow = true;
      this.chassisGroup.add(aeroHood);

      for (const side of [-1, 1]) {
        const sidePod = new THREE.Mesh(this.roundedBox(0.34, 0.36, 1.82, 0.1), orangeMat);
        sidePod.position.set(side * 0.68, 0.52, -0.02);
        sidePod.castShadow = true;
        this.chassisGroup.add(sidePod);
      }
    }

    // 3x4 golden array light bars along both side pods
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const pip = new THREE.Mesh(this.roundedBox(0.08, 0.16, 0.28, 0.03), goldMat);
        pip.position.set(side * 0.84, 0.56, 0.62 - i * 0.42);
        this.chassisGroup.add(pip);
      }
    }

    this.addSpoilerAero(new THREE.Vector3(0, 1.12, -1.2), 1.58, -0.14, goldMat, mats);

    // Glowing Super-Rectangle star emblem on nose
    const starGeo = new THREE.ExtrudeGeometry(createStarShape(0.26, 0.11, 5), {
      depth: 0.05,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 2,
    });
    starGeo.center();
    const noseStar = new THREE.Mesh(starGeo, goldMat);
    noseStar.position.set(0, 0.54, 1.43);
    this.chassisGroup.add(noseStar);

    this.addHeadlights(
      [new THREE.Vector3(-0.44, 0.54, 1.42), new THREE.Vector3(0.44, 0.54, 1.42)],
      true,
      mats,
      goldMat
    );
    this.addNumberMedallion(12, new THREE.Vector3(0, 0.72, 0.94), -Math.PI / 2 + 0.28, 0.3, mats);
    this.addTurboExhausts(-1.42, 0.34, 0.52, orangeMat, '#FFEA00', mats);

    this.addSeatMesh(new THREE.Vector3(0, 0.48, -0.18), 0.86, 0.66, mats);

    this.addRoundSteeringWheel(new THREE.Vector3(0, 0.94, 0.24), 0.56, goldMat, orangeMat, mats);
    this.addPedalAssembly(new THREE.Vector3(0, 0.5, 0.46), 0.22, goldMat, mats);
    this.driverMount.position.set(0, 0.55, -0.18);
  }

  // =========================================================================
  // 13 (THIRTEEN) — Unlucky-Turned-Hero Turbo Stunt Buggy (6 wheels)
  // =========================================================================
  private buildCarThirteen(mats: SharedCarMaterials): void {
    const amberMat = this.toyMat({
      color: '#FFB300',
      clearcoat: 0.8,
      roughness: 0.2,
    });
    const redMat = this.toyMat({
      color: '#E53935',
      clearcoat: 0.75,
      roughness: 0.2,
    });

    this.addTurboWheels([1.0, 0.0, -1.0], 0.92, 0.35, '#FFB300', '#E53935', mats, true);

    if (!this.tryAddSculptedChassis(13, 1.38, 0.52, 2.64, 0.28, 0.0, mats, mats.body, amberMat, redMat)) {
      const hull = new THREE.Mesh(this.roundedBox(1.4, 0.34, 2.66, 0.12), mats.body);
      hull.position.set(0, 0.46, 0);
      hull.castShadow = true;
      this.chassisGroup.add(hull);
    }

    // Playful zig-zag asymmetric twin spoilers!
    for (const side of [-1, 1]) {
      const fin = new THREE.Mesh(
        this.roundedBox(0.28, 0.44, 0.46, 0.06),
        side < 0 ? amberMat : redMat
      );
      fin.position.set(side * 0.56, 0.86, -1.08);
      fin.rotation.z = side * (side < 0 ? 0.22 : -0.14);
      fin.castShadow = true;
      this.chassisGroup.add(fin);
    }

    const frontBumper = new THREE.Mesh(this.roundedBox(1.36, 0.18, 0.22, 0.05), amberMat);
    frontBumper.position.set(0, 0.44, 1.38);
    this.chassisGroup.add(frontBumper);

    this.addHeadlights(
      [new THREE.Vector3(-0.4, 0.54, 1.32), new THREE.Vector3(0.4, 0.54, 1.32)],
      false,
      mats,
      amberMat
    );
    this.addNumberMedallion(13, new THREE.Vector3(0, 0.66, 0.86), -Math.PI / 2 + 0.24, 0.29, mats);
    this.addTurboExhausts(-1.34, 0.32, 0.52, redMat, '#FFAB00', mats);

    this.addSeatMesh(new THREE.Vector3(0, 0.64, -0.18), 0.8, 0.64, mats);

    this.addRoundSteeringWheel(new THREE.Vector3(0, 1.0, 0.24), 0.54, amberMat, redMat, mats);
    this.addPedalAssembly(new THREE.Vector3(0, 0.54, 0.46), 0.22, amberMat, mats);
    this.driverMount.position.set(0, 0.71, -0.18);
  }

  // =========================================================================
  // 14 (FOURTEEN) — Green-and-Rainbow Extreme Skateboard Racer (8 skate wheels)
  // =========================================================================
  private buildCarFourteen(mats: SharedCarMaterials): void {
    const greenMat = this.toyMat({
      color: '#43A047',
      clearcoat: 0.82,
      roughness: 0.18,
    });
    this.applyRimIfPhysical(greenMat);
    const gripMat = this.toyMat({
      color: '#263238',
      roughness: 0.78,
      clearcoat: 0.15,
    });

    // 8 neon-green & rainbow-hub skate wheels!
    this.addTurboWheels([1.08, 0.54, -0.54, -1.08], 0.9, 0.31, '#66BB6A', '#FDD835', mats);

    // Wide extreme skateboard deck!
    if (!this.tryAddSculptedChassis(14, 1.46, 0.36, 2.82, 0.34, 0.0, mats, greenMat, gripMat, mats.accent)) {
      const deck = new THREE.Mesh(this.roundedBox(1.46, 0.18, 2.74, 0.08), greenMat);
      deck.position.set(0, 0.44, 0);
      deck.castShadow = true;
      this.chassisGroup.add(deck);

      const gripTop = new THREE.Mesh(this.roundedBox(1.22, 0.04, 2.32, 0.02), gripMat);
      gripTop.position.set(0, 0.54, 0);
      this.chassisGroup.add(gripTop);

      const kickNose = new THREE.Mesh(this.roundedBox(1.36, 0.16, 0.56, 0.07), greenMat);
      kickNose.position.set(0, 0.56, 1.38);
      kickNose.rotation.x = -0.34;
      kickNose.castShadow = true;
      this.chassisGroup.add(kickNose);

      const kickTail = new THREE.Mesh(this.roundedBox(1.36, 0.16, 0.56, 0.07), greenMat);
      kickTail.position.set(0, 0.62, -1.36);
      kickTail.rotation.x = 0.4;
      kickTail.castShadow = true;
      this.chassisGroup.add(kickTail);
    }

    // Rainbow side rails + swept green wing fins!
    for (const side of [-1, 1]) {
      for (let i = 0; i < 7; i++) {
        const stripeSeg = new THREE.Mesh(
          this.roundedBox(0.12, 0.12, 0.32, 0.02),
          this.toyMat({ color: RAINBOW_COLORS[i], clearcoat: 0.7, roughness: 0.2 })
        );
        stripeSeg.position.set(side * 0.72, 0.45, 0.96 - i * 0.32);
        this.chassisGroup.add(stripeSeg);
      }

      const wingFin = new THREE.Mesh(this.roundedBox(0.1, 0.52, 0.72, 0.04), greenMat);
      wingFin.position.set(side * 0.74, 0.88, -1.04);
      wingFin.rotation.x = -0.28;
      wingFin.rotation.z = -side * 0.28;
      wingFin.castShadow = true;
      this.chassisGroup.add(wingFin);
    }

    this.addHeadlights(
      [new THREE.Vector3(-0.42, 0.56, 1.5), new THREE.Vector3(0.42, 0.56, 1.5)],
      false,
      mats,
      greenMat
    );
    this.addNumberMedallion(14, new THREE.Vector3(0, 0.68, 1.08), -Math.PI / 2 + 0.32, 0.29, mats);
    this.addTurboExhausts(-1.44, 0.36, 0.52, greenMat, '#76FF03', mats);

    this.addSeatMesh(new THREE.Vector3(0, 0.58, -0.18), 0.76, 0.62, mats);

    this.addRoundSteeringWheel(new THREE.Vector3(0, 0.98, 0.26), 0.52, greenMat, mats.chrome, mats);
    this.addPedalAssembly(new THREE.Vector3(0, 0.56, 0.5), 0.22, greenMat, mats);
    this.driverMount.position.set(0, 0.64, -0.18);
  }

  // =========================================================================
  // 15 (FIFTEEN) — Secret-Agent Step-Squad Jet Car (8 wheels)
  // =========================================================================
  private buildCarFifteen(mats: SharedCarMaterials): void {
    const agentBlueMat = this.toyMat({
      color: '#1E88E5',
      clearcoat: 0.82,
      roughness: 0.16,
    });
    this.applyRimIfPhysical(agentBlueMat);
    const goldMat = this.toyMat({
      color: '#FFD54F',
      emissive: '#FF8F00',
      emissiveIntensity: 1.55,
      clearcoat: 0.8,
      roughness: 0.18,
    });

    this.addTurboWheels([1.05, 0.35, -0.35, -1.05], 0.92, 0.33, '#29B6F6', '#FFD54F', mats);

    // 5-stepped aerodynamic nose & tail deck!
    if (!this.tryAddSculptedChassis(15, 1.42, 0.52, 2.58, 0.28, -0.08, mats, agentBlueMat, goldMat, mats.accent)) {
      const stepColors = ['#E53935', '#FB8C00', '#FDD835', '#43A047', '#29B6F6'];
      for (let s = 0; s < 5; s++) {
        const stepMat = this.toyMat({
          color: stepColors[s],
          clearcoat: 0.75,
          roughness: 0.2,
        });
        const stepBlock = new THREE.Mesh(
          this.roundedBox(1.18 - s * 0.08, 0.14 + s * 0.04, 0.32, 0.04),
          stepMat
        );
        stepBlock.position.set(0, 0.42 + s * 0.06, 1.24 - s * 0.22);
        stepBlock.castShadow = true;
        this.chassisGroup.add(stepBlock);
      }

      const hull = new THREE.Mesh(this.roundedBox(1.44, 0.32, 2.36, 0.1), agentBlueMat);
      hull.position.set(0, 0.46, -0.22);
      hull.castShadow = true;
      this.chassisGroup.add(hull);
    }

    // Step-squad domino mask grille
    const maskGeo = new THREE.ExtrudeGeometry(createDominoMaskShape(1.12, 0.34), {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
    });
    maskGeo.center();
    const maskGrille = new THREE.Mesh(maskGeo, agentBlueMat);
    maskGrille.position.set(0, 0.48, 1.4);
    this.chassisGroup.add(maskGrille);

    this.addSpoilerAero(new THREE.Vector3(0, 1.06, -1.16), 1.52, -0.15, goldMat, mats);

    this.addHeadlights(
      [new THREE.Vector3(-0.36, 0.48, 1.44), new THREE.Vector3(0.36, 0.48, 1.44)],
      false,
      mats,
      goldMat
    );
    this.addNumberMedallion(15, new THREE.Vector3(0, 0.72, 0.72), -Math.PI / 2 + 0.28, 0.29, mats);
    this.addTurboExhausts(-1.4, 0.34, 0.52, agentBlueMat, '#40C4FF', mats);

    this.addSeatMesh(new THREE.Vector3(0, 0.62, -0.22), 0.84, 0.66, mats);

    this.addRoundSteeringWheel(new THREE.Vector3(0, 0.98, 0.22), 0.54, goldMat, agentBlueMat, mats);
    this.addPedalAssembly(new THREE.Vector3(0, 0.54, 0.46), 0.22, goldMat, mats);
    this.driverMount.position.set(0, 0.69, -0.22);
  }

  // =========================================================================
  // 16 (SIXTEEN) — Wide 4x4 Square Monster Jeep (8 big off-road wheels)
  // =========================================================================
  private buildCarSixteen(mats: SharedCarMaterials): void {
    const purpleMat = this.toyMat({
      color: '#7E57C2',
      clearcoat: 0.75,
      roughness: 0.2,
    });
    this.applyRimIfPhysical(purpleMat);
    const goldMat = this.toyMat({
      color: '#FFD54F',
      emissive: '#FFA000',
      emissiveIntensity: 1.45,
      clearcoat: 0.8,
      roughness: 0.18,
    });

    this.addTurboWheels([1.06, 0.36, -0.36, -1.06], 1.06, 0.42, '#7E57C2', '#FFD54F', mats, true);

    // Extra-wide 4x4 monster chassis!
    if (!this.tryAddSculptedChassis(16, 1.72, 0.64, 2.74, 0.34, 0.0, mats, purpleMat, mats.stripe, goldMat)) {
      const monsterPan = new THREE.Mesh(
        this.roundedBox(1.76, 0.28, 2.74, 0.08),
        purpleMat
      );
      monsterPan.position.set(0, 0.48, 0);
      monsterPan.castShadow = true;
      this.chassisGroup.add(monsterPan);

      for (const side of [-1, 1]) {
        const hoodPod = new THREE.Mesh(
          this.roundedBox(0.76, 0.36, 0.96, 0.07),
          mats.body
        );
        hoodPod.position.set(side * 0.42, 0.74, 0.78);
        hoodPod.castShadow = true;
        this.chassisGroup.add(hoodPod);

        const fender = new THREE.Mesh(this.roundedBox(0.32, 0.12, 2.38, 0.03), goldMat);
        fender.position.set(side * 0.94, 0.9, 0);
        this.chassisGroup.add(fender);
      }
    }

    const bullBar = new THREE.Mesh(this.roundedBox(1.66, 0.22, 0.2, 0.05), goldMat);
    bullBar.position.set(0, 0.52, 1.44);
    bullBar.castShadow = true;
    this.chassisGroup.add(bullBar);

    // Golden square rollbar behind driver
    const rollTop = new THREE.Mesh(this.roundedBox(1.56, 0.12, 0.14, 0.03), goldMat);
    rollTop.position.set(0, 1.62, -0.76);
    this.chassisGroup.add(rollTop);
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(this.roundedBox(0.12, 0.88, 0.14, 0.03), goldMat);
      post.position.set(side * 0.72, 1.2, -0.76);
      this.chassisGroup.add(post);
    }

    this.addHeadlights(
      [new THREE.Vector3(-0.52, 0.74, 1.28), new THREE.Vector3(0.52, 0.74, 1.28)],
      true,
      mats,
      goldMat
    );
    this.addNumberMedallion(16, new THREE.Vector3(0, 0.94, 0.84), -Math.PI / 2 + 0.18, 0.31, mats);
    this.addTurboExhausts(-1.38, 0.46, 0.62, goldMat, '#EA80FC', mats);

    this.addSeatMesh(new THREE.Vector3(0, 0.62, -0.2), 1.24, 0.68, mats);

    this.addRoundSteeringWheel(new THREE.Vector3(0, 1.04, 0.24), 0.54, goldMat, purpleMat, mats);
    this.addPedalAssembly(new THREE.Vector3(0, 0.58, 0.48), 0.26, goldMat, mats);
    this.driverMount.position.set(0, 0.69, -0.2);
  }

  // =========================================================================
  // 17 (SEVENTEEN) — Colorful Painter Art-Turbo Roadster (6 wheels)
  // =========================================================================
  private buildCarSeventeen(mats: SharedCarMaterials): void {
    const tealMat = this.toyMat({
      color: '#26A69A',
      clearcoat: 0.78,
      roughness: 0.18,
    });
    this.applyRimIfPhysical(tealMat);
    const pinkMat = this.toyMat({
      color: '#EC407A',
      clearcoat: 0.78,
      roughness: 0.18,
    });
    this.applyRimIfPhysical(pinkMat);

    this.addTurboWheels([1.02, 0.0, -1.02], 0.92, 0.34, '#EC407A', '#FDD835', mats);

    if (!this.tryAddSculptedChassis(17, 1.42, 0.52, 2.66, 0.28, 0.0, mats, tealMat, pinkMat, pinkMat)) {
      const hull = new THREE.Mesh(this.roundedBox(1.42, 0.34, 2.68, 0.12), tealMat);
      hull.position.set(0, 0.46, 0);
      hull.castShadow = true;
      this.chassisGroup.add(hull);
    }

    // Colorful paint-palette side tanks + brush-tail spoiler!
    const paintColors = ['#FDD835', '#29B6F6', '#EC407A', '#66BB6A', '#FF7043'];
    for (const side of [-1, 1]) {
      for (let i = 0; i < paintColors.length; i++) {
        const dab = new THREE.Mesh(
          new THREE.SphereGeometry(0.14, 12, 10),
          this.toyMat({
            color: paintColors[i],
            clearcoat: 0.75,
            roughness: 0.18,
          })
        );
        dab.scale.set(0.65, 1, 1);
        dab.position.set(side * 0.74, 0.52, 0.8 - i * 0.4);
        this.chassisGroup.add(dab);
      }
    }

    this.addSpoilerAero(new THREE.Vector3(0, 1.04, -1.14), 1.46, -0.14, pinkMat, mats);

    this.addHeadlights(
      [new THREE.Vector3(-0.42, 0.5, 1.36), new THREE.Vector3(0.42, 0.5, 1.36)],
      false,
      mats,
      pinkMat
    );
    this.addNumberMedallion(17, new THREE.Vector3(0, 0.66, 0.88), -Math.PI / 2 + 0.25, 0.29, mats);
    this.addTurboExhausts(-1.36, 0.34, 0.5, pinkMat, '#00E5FF', mats);

    this.addSeatMesh(new THREE.Vector3(0, 0.62, -0.18), 0.84, 0.66, mats);

    this.addRoundSteeringWheel(new THREE.Vector3(0, 0.98, 0.24), 0.55, pinkMat, tealMat, mats);
    this.addPedalAssembly(new THREE.Vector3(0, 0.54, 0.46), 0.22, pinkMat, mats);
    this.driverMount.position.set(0, 0.69, -0.18);
  }

  // =========================================================================
  // 18 (EIGHTEEN) — Lightning-Bolt Speedster (8 glowing turbo wheels)
  // =========================================================================
  private buildCarEighteen(mats: SharedCarMaterials): void {
    const magentaMat = this.toyMat({
      color: '#D81B60',
      clearcoat: 0.85,
      roughness: 0.15,
    });
    this.applyRimIfPhysical(magentaMat);
    const boltYellowMat = this.toyMat({
      color: '#FFEA00',
      emissive: '#FFC400',
      emissiveIntensity: 1.85,
      clearcoat: 0.85,
      roughness: 0.14,
    });

    this.addTurboWheels([1.08, 0.36, -0.36, -1.08], 0.94, 0.32, '#FFEA00', '#D81B60', mats);

    if (!this.tryAddSculptedChassis(18, 1.42, 0.54, 2.84, 0.26, 0.0, mats, mats.body, magentaMat, boltYellowMat)) {
      const floor = new THREE.Mesh(this.roundedBox(1.44, 0.2, 2.86, 0.08), magentaMat);
      floor.position.set(0, 0.34, 0);
      floor.castShadow = true;
      this.chassisGroup.add(floor);

      const aeroNose = new THREE.Mesh(this.roundedBox(1.12, 0.34, 1.16, 0.15), mats.body);
      aeroNose.position.set(0, 0.5, 0.88);
      aeroNose.rotation.x = 0.08;
      aeroNose.castShadow = true;
      this.chassisGroup.add(aeroNose);
    }

    // Swept glowing lightning-bolt side wings!
    const boltShape = new THREE.Shape();
    boltShape.moveTo(0, 0);
    boltShape.lineTo(0.45, 0.38);
    boltShape.lineTo(0.2, 0.38);
    boltShape.lineTo(0.62, 0.82);
    boltShape.lineTo(0.14, 0.46);
    boltShape.lineTo(0.32, 0.46);
    boltShape.closePath();
    const boltGeo = new THREE.ExtrudeGeometry(boltShape, {
      depth: 0.08,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
    });
    boltGeo.center();

    for (const side of [-1, 1]) {
      const boltWing = new THREE.Mesh(boltGeo, boltYellowMat);
      boltWing.position.set(side * 0.78, 0.78, -0.78);
      boltWing.rotation.y = side * (Math.PI / 2);
      boltWing.rotation.z = -0.25;
      boltWing.castShadow = true;
      this.chassisGroup.add(boltWing);
    }

    this.addSpoilerAero(new THREE.Vector3(0, 1.12, -1.2), 1.56, -0.15, boltYellowMat, mats);

    this.addHeadlights(
      [new THREE.Vector3(-0.38, 0.5, 1.46), new THREE.Vector3(0.38, 0.5, 1.46)],
      false,
      mats,
      boltYellowMat
    );
    this.addNumberMedallion(18, new THREE.Vector3(0, 0.72, 0.94), -Math.PI / 2 + 0.3, 0.3, mats);
    this.addTurboExhausts(-1.44, 0.34, 0.52, magentaMat, '#FFEA00', mats);

    this.addSeatMesh(new THREE.Vector3(0, 0.48, -0.18), 0.92, 0.66, mats);

    this.addRoundSteeringWheel(new THREE.Vector3(0, 0.96, 0.24), 0.56, boltYellowMat, magentaMat, mats);
    this.addPedalAssembly(new THREE.Vector3(0, 0.5, 0.46), 0.22, boltYellowMat, mats);
    this.driverMount.position.set(0, 0.55, -0.18);
  }

  // =========================================================================
  // 19 (NINETEEN) — Crazy-Shapes Geometric Rally Kart (8 wheels)
  // =========================================================================
  private buildCarNineteen(mats: SharedCarMaterials): void {
    const pinkMat = this.toyMat({
      color: '#EC407A',
      clearcoat: 0.78,
      roughness: 0.18,
    });
    this.applyRimIfPhysical(pinkMat);
    const cyanMat = this.toyMat({
      color: '#26C6DA',
      clearcoat: 0.78,
      roughness: 0.18,
    });
    this.applyRimIfPhysical(cyanMat);
    const goldMat = this.toyMat({
      color: '#FFD54F',
      emissive: '#FFAB00',
      emissiveIntensity: 1.5,
      clearcoat: 0.8,
      roughness: 0.18,
    });

    this.addTurboWheels([1.04, 0.34, -0.34, -1.04], 0.94, 0.32, '#26C6DA', '#EC407A', mats);

    if (!this.tryAddSculptedChassis(19, 1.44, 0.52, 2.72, 0.28, 0.0, mats, pinkMat, cyanMat, goldMat)) {
      const hull = new THREE.Mesh(this.roundedBox(1.44, 0.34, 2.74, 0.1), pinkMat);
      hull.position.set(0, 0.46, 0);
      hull.castShadow = true;
      this.chassisGroup.add(hull);
    }

    // Playful geometric prisms along side pods!
    for (const side of [-1, 1]) {
      const hexPod = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.5, 6), cyanMat);
      hexPod.rotation.x = Math.PI / 2;
      hexPod.position.set(side * 0.72, 0.54, -0.04);
      hexPod.castShadow = true;
      this.chassisGroup.add(hexPod);

      const coneFin = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.52, 5), goldMat);
      coneFin.position.set(side * 0.62, 0.96, -1.12);
      coneFin.rotation.x = -0.3;
      this.chassisGroup.add(coneFin);
    }

    this.addHeadlights(
      [new THREE.Vector3(-0.4, 0.5, 1.38), new THREE.Vector3(0.4, 0.5, 1.38)],
      true,
      mats,
      cyanMat
    );
    this.addNumberMedallion(19, new THREE.Vector3(0, 0.66, 0.9), -Math.PI / 2 + 0.25, 0.3, mats);
    this.addTurboExhausts(-1.38, 0.34, 0.5, cyanMat, '#FF80AB', mats);

    this.addSeatMesh(new THREE.Vector3(0, 0.62, -0.18), 0.86, 0.66, mats);

    this.addRoundSteeringWheel(new THREE.Vector3(0, 0.98, 0.24), 0.55, cyanMat, goldMat, mats);
    this.addPedalAssembly(new THREE.Vector3(0, 0.54, 0.46), 0.22, goldMat, mats);
    this.driverMount.position.set(0, 0.69, -0.18);
  }

  // =========================================================================
  // 20 (TWENTY) — Twin-Ten Apricot & Gold Grand Champion Limousine (10 wheels!)
  // =========================================================================
  private buildCarTwenty(mats: SharedCarMaterials): void {
    const apricotMat = this.toyMat({
      color: '#FFAB91',
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
      roughness: 0.16,
    });
    this.applyRimIfPhysical(apricotMat);
    const goldMat = this.toyMat({
      color: '#FFD54F',
      emissive: '#FFAB00',
      emissiveIntensity: 1.8,
      clearcoat: 0.88,
      roughness: 0.14,
      metalness: 0.36,
    });
    const orangeTrimMat = this.toyMat({
      color: '#FF7043',
      clearcoat: 0.78,
      roughness: 0.18,
    });
    this.applyRimIfPhysical(orangeTrimMat);

    // 5 pairs = 10 chunky glowing golden-rim wheels along the grand limousine chassis!
    this.addTurboWheels([1.22, 0.61, 0.0, -0.61, -1.22], 1.02, 0.33, '#FFD54F', '#FF7043', mats);

    if (!this.tryAddSculptedChassis(20, 1.62, 0.56, 3.16, 0.26, 0.0, mats, apricotMat, orangeTrimMat, goldMat)) {
      const floor = new THREE.Mesh(
        this.roundedBox(1.66, 0.22, 3.16, 0.08),
        orangeTrimMat
      );
      floor.position.set(0, 0.35, 0);
      floor.castShadow = true;
      this.chassisGroup.add(floor);

      const limoHood = new THREE.Mesh(
        this.roundedBox(1.42, 0.38, 1.18, 0.14),
        apricotMat
      );
      limoHood.position.set(0, 0.54, 0.98);
      limoHood.castShadow = true;
      this.chassisGroup.add(limoHood);

      const hoodStripe = new THREE.Mesh(
        this.roundedBox(0.32, 0.05, 1.08, 0.02),
        orangeTrimMat
      );
      hoodStripe.position.set(0, 0.74, 0.96);
      this.chassisGroup.add(hoodStripe);

      for (const side of [-1, 1]) {
        const sideBody = new THREE.Mesh(
          this.roundedBox(0.36, 0.38, 2.02, 0.11),
          apricotMat
        );
        sideBody.position.set(side * 0.76, 0.54, -0.02);
        sideBody.castShadow = true;
        this.chassisGroup.add(sideBody);

        const goldRail = new THREE.Mesh(
          this.roundedBox(0.38, 0.09, 1.92, 0.03),
          goldMat
        );
        goldRail.position.set(side * 0.76, 0.62, -0.02);
        this.chassisGroup.add(goldRail);
      }

      const rearDeck = new THREE.Mesh(
        this.roundedBox(1.42, 0.4, 0.76, 0.12),
        apricotMat
      );
      rearDeck.position.set(0, 0.58, -1.14);
      rearDeck.castShadow = true;
      this.chassisGroup.add(rearDeck);
    }

    // Regal golden front radiator grille
    const grille = new THREE.Mesh(this.roundedBox(0.82, 0.28, 0.14, 0.04), goldMat);
    grille.position.set(0, 0.5, 1.56);
    this.chassisGroup.add(grille);

    for (const side of [-1, 1]) {
      // Swept gold champion tail fins
      const fin = new THREE.Mesh(
        this.roundedBox(0.1, 0.5, 0.58, 0.04),
        goldMat
      );
      fin.position.set(side * 0.68, 0.96, -1.28);
      fin.rotation.x = -0.26;
      fin.rotation.z = -side * 0.14;
      fin.castShadow = true;
      this.chassisGroup.add(fin);
    }

    // Grand Champion rear wing
    this.addSpoilerAero(new THREE.Vector3(0, 1.18, -1.32), 1.68, -0.14, goldMat, mats);

    this.addHeadlights(
      [new THREE.Vector3(-0.52, 0.54, 1.56), new THREE.Vector3(0.52, 0.54, 1.56)],
      false,
      mats,
      goldMat
    );
    this.addNumberMedallion(20, new THREE.Vector3(0, 0.78, 1.06), -Math.PI / 2 + 0.28, 0.32, mats);

    // Twin golden exhausts with glowing boost flames!
    this.addTurboExhausts(-1.54, 0.42, 0.58, goldMat, '#FFAB00', mats);

    this.addSeatMesh(new THREE.Vector3(0, 0.5, -0.2), 1.18, 0.7, mats);

    this.addRoundSteeringWheel(new THREE.Vector3(0, 0.98, 0.28), 0.55, goldMat, orangeTrimMat, mats);
    this.addPedalAssembly(new THREE.Vector3(0, 0.52, 0.52), 0.24, goldMat, mats);
    this.driverMount.position.set(0, 0.57, -0.2);
  }

  public highlightWheel(index: number | null): void {
    // Reset previously highlighted wheel (or all wheels for safety)
    for (let i = 0; i < this.wheels.length; i++) {
      this.wheels[i].scale.setScalar(1.0);
      const matSet = this.wheelHighlightMats[i];
      if (matSet) {
        matSet.rimMat.emissive.setHex(matSet.baseRimEmissive);
        matSet.rimMat.emissiveIntensity = matSet.baseRimEmissiveIntensity;
        matSet.spokeMat.emissive.setHex(0x000000);
        matSet.spokeMat.emissiveIntensity = 0;
        matSet.tireMat.emissive.setHex(0x000000);
        matSet.tireMat.emissiveIntensity = 0;
      }
    }

    this.highlightedWheelIndex =
      index !== null && index >= 0 && index < this.wheels.length ? index : null;

    if (this.highlightedWheelIndex !== null) {
      const targetWheel = this.wheels[this.highlightedWheelIndex];
      targetWheel.scale.setScalar(1.28);

      const matSet = this.wheelHighlightMats[this.highlightedWheelIndex];
      if (matSet) {
        matSet.rimMat.emissive.setHex(0xffd54f);
        matSet.rimMat.emissiveIntensity = 1.8;
        matSet.spokeMat.emissive.setHex(0xffd54f);
        matSet.spokeMat.emissiveIntensity = 1.45;
        matSet.tireMat.emissive.setHex(0x8c6200);
        matSet.tireMat.emissiveIntensity = 0.25;
      }
    }
  }

  public triggerHappyHop(): void {
    this.happyHopTimer = 0.55;
  }

  /**
   * Spring-driven Pixar landing squash-and-stretch kick scaled by impact speed:
   * compresses Y to ~0.80 (widening XZ to preserve volume), rebounds to ~1.10, and settles in ~280ms.
   */
  public triggerLandingSquash(impactSpeed: number): void {
    const safeSpeed = Number.isFinite(impactSpeed) ? Math.abs(impactSpeed) : 10;
    const intensity = THREE.MathUtils.clamp(safeSpeed / 14.0, 0.35, 1.25);
    this.landingSquashPos = Math.min(this.landingSquashPos, -0.20 * intensity);
    this.landingSquashVel = Math.max(this.landingSquashVel, 2.8 * intensity);
    this.landingAutoDebounce = 0.25;
  }

  public triggerTransformFlash(colorHex: string): void {
    this.transformFlashTimer = 0.85;
    this.transformBounceTimer = 0.45;
    this.transformFlashColor.set(colorHex);
    this.chassisGroup.scale.set(1.18, 0.84, 1.18);
  }

  /**
   * Returns lateral rear-wheel half-track width in kart-local X units so
   * TireTrailRenderer aligns directly under each kart's actual rear tires.
   * Returns 0 for inline 1-wheel (One) and 2-wheel (Two) vehicles.
   */
  public getRearWheelTrackHalfWidth(): number {
    if (this.currentId === 1 || this.currentId === 2) {
      return 0;
    }
    let maxHalfWidth = 0;
    for (const wheel of this.wheels) {
      if (wheel.position.z <= 0.15) {
        const absX = Math.abs(wheel.position.x);
        if (absX > maxHalfWidth) {
          maxHalfWidth = absX;
        }
      }
    }
    return maxHalfWidth > 0.05 ? maxHalfWidth : 0.95;
  }

  /**
   * Attaches a real forward SpotLight + target onto the player kart for Sunset & Starlight GP.
   */
  public enableHeroSpotLight(): void {
    if (this.heroSpotLight) return;

    const spot = new THREE.SpotLight('#FFF4D6', 0, 48, Math.PI / 4.2, 0.55, 1.4);
    spot.position.set(0, 0.88, 1.18);
    spot.castShadow = false;

    const target = new THREE.Object3D();
    target.position.set(0, 0.05, 14.0);

    this.chassisGroup.add(spot);
    this.chassisGroup.add(target);
    spot.target = target;

    this.heroSpotLight = spot;
    this.heroSpotTarget = target;
    this.applyNightLightsState();
  }

  /**
   * Controls atmospheric headlight cones, colored neon underglow, and hero SpotLight:
   * 0 = Morning (hidden), ~0.45 = Sunset, 1.0 = Starlight GP.
   */
  public setNightLights(intensity: number): void {
    this.nightLightIntensity = THREE.MathUtils.clamp(intensity, 0, 1);
    this.applyNightLightsState();
  }

  public setShieldActive(active: boolean, time = 0): void {
    this.shieldMesh.visible = active;
    if (!active) return;
    const pulse = 1 + Math.sin(time * 4.2) * 0.035;
    this.shieldMesh.scale.set(1.05 * pulse, 1.15 * pulse, 1.25 * pulse);
    const hue = (((time * 0.18) % 1) + 1) % 1;
    this.shieldMaterial.emissive.setHSL(hue, 0.85, 0.6);
    this.shieldMaterial.emissiveIntensity = 0.42 + Math.sin(time * 5.0) * 0.12;
  }

  private applyNightLightsState(): void {
    const level = this.nightLightIntensity;
    const active = level > 0.01;

    for (let i = 0; i < this.headlightCones.length; i++) {
      this.headlightCones[i].visible = active;
      this.headlightConeMaterials[i].opacity = active ? level * 0.22 : 0;
    }

    this.underglowRing.visible = active;
    this.underglowMaterial.opacity = active ? level * 0.48 : 0;
    this.underglowMaterial.emissiveIntensity = 1.85 * Math.max(0.2, level);

    if (this.heroSpotLight) {
      this.heroSpotLight.visible = active;
      this.heroSpotLight.intensity = active ? level * 32.0 : 0;
    }
  }

  /**
   * Morphs the seated Numberblock driver into an alternate factor-array rectangle
   * (or resets to default formation when undefined) with a joyful hop + transform flash.
   */
  public setDriverLayout(override?: NumberblockLayoutOverride): void {
    this.driverRig.setLayoutOverride(override);
    this.triggerHappyHop();
    this.triggerTransformFlash(NUMBERBLOCK_SPECS[this.currentId].primaryColor);
  }

  public update(
    dt: number,
    time: number,
    speed: number,
    steerAngle: number,
    isAirborne: boolean,
    animState?: NumberblockAnimState,
    altitude = 0,
    suspension?: KartSuspensionTelemetry
  ): void {
    const clampedDt = Math.min(dt, 0.05);
    const tel =
      suspension ?? (this.group.userData.suspensionTelemetry as KartSuspensionTelemetry | undefined);
    const isPhysicsDriven = Boolean(tel?.isPhysicsDriven);

    // Smooth steering & airborne transitions (when unoccupied, smoothly center steering wheel)
    const steerLerp = 1 - Math.exp(-12 * clampedDt);
    const targetSteerAngle = this.driverOccupied ? steerAngle : 0;
    this.smoothedSteer += (targetSteerAngle - this.smoothedSteer) * steerLerp;

    const airTarget = isAirborne ? 1 : 0;
    this.smoothedAirborne += (airTarget - this.smoothedAirborne) * (1 - Math.exp(-10 * clampedDt));

    // Spin all N wheels smoothly proportional to each wheel's radius
    this.wheelDistance += speed * clampedDt;
    for (const entry of this.wheelSpinEntries) {
      entry.pivot.rotation.x = this.wheelDistance / entry.radius;
    }

    // Live Rapier3D wheel suspension compression offsets (anchored to each wheel's restY so zero cumulative drift!)
    const suspLerp = 1 - Math.exp(-20 * clampedDt);
    for (const rec of this.wheelSuspensionRecords) {
      let targetOffset = 0;
      if (isPhysicsDriven && tel) {
        const c = tel.wheelCompressions;
        if (rec.isFront) {
          targetOffset =
            rec.sideSign < 0 ? c[0] : rec.sideSign > 0 ? c[1] : (c[0] + c[1]) * 0.5;
        } else {
          targetOffset =
            rec.sideSign < 0 ? c[2] : rec.sideSign > 0 ? c[3] : (c[2] + c[3]) * 0.5;
        }
        targetOffset = THREE.MathUtils.clamp(targetOffset, -0.22, 0.24);
      }
      rec.currentOffset += (targetOffset - rec.currentOffset) * suspLerp;
      rec.pivot.position.y = rec.restY + rec.currentOffset;
      if (rec.strut && rec.strutBaseScaleY !== undefined) {
        rec.strut.scale.y =
          rec.strutBaseScaleY * THREE.MathUtils.clamp(1.0 - rec.currentOffset * 2.2, 0.52, 1.32);
      }
    }

    // Front wheel steering pivot & steering wheel / handlebars rotation
    const visualFrontSteer = THREE.MathUtils.clamp(this.smoothedSteer, -0.52, 0.52);
    for (const frontPivot of this.frontWheelSteerPivots) {
      frontPivot.rotation.y = visualFrontSteer;
    }
    if (this.isHandlebarSteer) {
      this.steeringWheel.rotation.y = visualFrontSteer * 0.9;
      this.steeringWheel.rotation.z = 0;
    } else {
      this.steeringWheel.rotation.y = 0;
      this.steeringWheel.rotation.z = -visualFrontSteer * 1.55;
    }

    // Pedal crank spin proportional to speed (parked when unoccupied and stationary)
    const isParkedUnoccupied = !this.driverOccupied && Math.abs(speed) < 0.15;
    const pedalRate = isParkedUnoccupied ? 0 : Math.max(1.2, Math.abs(speed) * 0.65);
    this.pedalAngle += pedalRate * clampedDt;
    if (this.pedalCrankPivot) {
      this.pedalCrankPivot.rotation.x = this.pedalAngle;
    }
    if (this.leftPedalArm) {
      this.leftPedalArm.rotation.x = -this.pedalAngle;
    }
    if (this.rightPedalArm) {
      this.rightPedalArm.rotation.x = -this.pedalAngle;
    }

    // Bouncy suspension spring & dynamic lean into turns (attenuated when Rapier3D physics suspension drives pitch/roll!)
    const speedNorm = THREE.MathUtils.clamp(Math.abs(speed) / 28, 0, 1.4);
    const rawBounce =
      !isAirborne && speedNorm > 0.05
        ? Math.sin(time * (14 + speedNorm * 8)) * 0.022 * speedNorm
        : isParkedUnoccupied
          ? Math.sin(time * 2.0) * 0.0015
          : Math.sin(time * 3.5) * 0.008;
    const roadBounce = isPhysicsDriven ? rawBounce * 0.15 : rawBounce;

    const leanMultiplier = this.currentId <= 2 ? 1.35 : 1.0;
    const rawLeanRoll = -this.smoothedSteer * (0.14 + 0.06 * speedNorm) * leanMultiplier;
    const rawPitchTilt = this.smoothedAirborne * -0.14 + (speed > 2 ? -0.025 * speedNorm : 0);

    const physAttitudeLerp = 1 - Math.exp(-18 * clampedDt);
    const targetPhysPitch = isPhysicsDriven && tel ? THREE.MathUtils.clamp(tel.chassisPitch, -0.35, 0.35) : 0;
    const targetPhysRoll = isPhysicsDriven && tel ? THREE.MathUtils.clamp(tel.chassisRoll, -0.35, 0.35) : 0;
    this.smoothedPhysicsPitch += (targetPhysPitch - this.smoothedPhysicsPitch) * physAttitudeLerp;
    this.smoothedPhysicsRoll += (targetPhysRoll - this.smoothedPhysicsRoll) * physAttitudeLerp;

    const leanRoll = (isPhysicsDriven ? rawLeanRoll * 0.25 : rawLeanRoll) + this.smoothedPhysicsRoll;

    // Longitudinal brake / boost weight-transfer pitch (nose lifts on boost/accel, dips on braking)
    const rawLongAccel = clampedDt > 0.001 ? THREE.MathUtils.clamp((speed - this.prevSpeed) / clampedDt, -28, 28) : 0;
    this.prevSpeed = speed;
    const accelLerp = 1 - Math.exp(-9.0 * clampedDt);
    this.smoothedLongAccel += (rawLongAccel - this.smoothedLongAccel) * accelLerp;
    const boostPitchPush = animState === 'boost' ? 6.5 : 0;
    const weightTransferPitch = THREE.MathUtils.clamp(
      -(this.smoothedLongAccel + boostPitchPush) * 0.0072,
      -0.095,
      0.095
    );

    const pitchTilt =
      (isPhysicsDriven ? rawPitchTilt * 0.2 : rawPitchTilt) +
      this.smoothedPhysicsPitch +
      weightTransferPitch;

    // Automatic landing squash detection fallback when transitioning airborne -> grounded
    if (this.landingAutoDebounce > 0) {
      this.landingAutoDebounce = Math.max(0, this.landingAutoDebounce - clampedDt);
    }
    const effectiveAirState = isAirborne || altitude > 0.14;
    if (effectiveAirState) {
      this.peakAirAltitude = Math.max(this.peakAirAltitude, altitude);
    } else if (this.wasAirborneKart && this.peakAirAltitude > 0.28 && this.landingAutoDebounce <= 0) {
      const approxImpactSpeed = Math.sqrt(2 * 24 * this.peakAirAltitude);
      this.triggerLandingSquash(approxImpactSpeed);
      this.peakAirAltitude = 0;
    } else if (!effectiveAirState) {
      this.peakAirAltitude = 0;
    }
    this.wasAirborneKart = effectiveAirState;

    // Integrate damped harmonic spring for landing squash-and-stretch (~0.8 squash -> ~1.1 rebound in ~280ms)
    if (Math.abs(this.landingSquashPos) > 0.0008 || Math.abs(this.landingSquashVel) > 0.002) {
      const omega = 24.5;
      const zeta = 0.44;
      const subDt = clampedDt * 0.5;
      for (let sub = 0; sub < 2; sub++) {
        const accel = -omega * omega * this.landingSquashPos - 2 * zeta * omega * this.landingSquashVel;
        this.landingSquashVel += accel * subDt;
        this.landingSquashPos += this.landingSquashVel * subDt;
      }
      this.landingSquashPos = THREE.MathUtils.clamp(this.landingSquashPos, -0.26, 0.16);
    } else {
      this.landingSquashPos = 0;
      this.landingSquashVel = 0;
    }
    const landScaleY = THREE.MathUtils.clamp(1.0 + this.landingSquashPos, 0.74, 1.16);
    const landScaleXZ = 1 / Math.sqrt(Math.max(0.7, landScaleY));

    // Playful 0.55s Happy Hop in Garage when tapped
    let hopY = 0;
    let hopWiggleZ = 0;
    let hopPitchX = 0;
    let hopSquashY = 1;
    if (this.happyHopTimer > 0) {
      this.happyHopTimer = Math.max(0, this.happyHopTimer - clampedDt);
      const p = 1 - this.happyHopTimer / 0.55;
      hopY = Math.sin(p * Math.PI) * 0.54;
      hopWiggleZ = Math.sin(p * Math.PI * 4) * (1 - p) * 0.16;
      hopPitchX = -Math.sin(p * Math.PI * 2) * (1 - p) * 0.08;
      hopSquashY = 1 + Math.sin(p * Math.PI * 2) * 0.09 * (1 - p * 0.25);
    }

    // Dramatic 0.85s glowing white-gold transformation pulse & hover lift
    let flashHoverY = 0;
    let flashSpinY = 0;
    let flashPopScale = 1;
    if (this.transformFlashTimer > 0) {
      this.transformFlashTimer = Math.max(0, this.transformFlashTimer - clampedDt);
      const p = 1 - this.transformFlashTimer / 0.85;
      const pulse = Math.sin(p * Math.PI);
      flashHoverY = pulse * 0.72;
      flashSpinY = (1 - Math.pow(1 - p, 2)) * Math.PI * 2;
      flashPopScale = 1 + pulse * 0.1;

      this.tempFlashColor.set('#FFF8E1').lerp(this.transformFlashColor, 0.35);
      for (const entry of this.flashChassisMaterials) {
        entry.mat.emissive.copy(entry.baseEmissive).lerp(this.tempFlashColor, pulse * 0.92);
        entry.mat.emissiveIntensity = entry.baseIntensity + pulse * 1.65;
      }

      if (this.transformFlashTimer === 0) {
        for (const entry of this.flashChassisMaterials) {
          entry.mat.emissive.copy(entry.baseEmissive);
          entry.mat.emissiveIntensity = entry.baseIntensity;
        }
      }
    }

    // Juicy Pixar squash-and-stretch elastic bounce over ~0.45s:
    // (1.18, 0.84, 1.18) -> (0.94, 1.12, 0.94) -> (1, 1, 1)
    let bounceScaleX = 1;
    let bounceScaleY = 1;
    let bounceScaleZ = 1;
    const hasTransformBounce = this.transformBounceTimer > 0;
    if (hasTransformBounce) {
      this.transformBounceTimer = Math.max(0, this.transformBounceTimer - clampedDt);
      const bp = 1 - this.transformBounceTimer / 0.45;
      if (bp < 0.42) {
        const u = bp / 0.42;
        const s = u * u * (3 - 2 * u);
        bounceScaleX = THREE.MathUtils.lerp(1.18, 0.94, s);
        bounceScaleY = THREE.MathUtils.lerp(0.84, 1.12, s);
        bounceScaleZ = THREE.MathUtils.lerp(1.18, 0.94, s);
      } else {
        const u = (bp - 0.42) / 0.58;
        const s = u * u * (3 - 2 * u);
        bounceScaleX = THREE.MathUtils.lerp(0.94, 1.0, s);
        bounceScaleY = THREE.MathUtils.lerp(1.12, 1.0, s);
        bounceScaleZ = THREE.MathUtils.lerp(0.94, 1.0, s);
      }
    }

    this.chassisGroup.position.y = roadBounce + hopY + flashHoverY;
    this.chassisGroup.rotation.y = flashSpinY;
    this.chassisGroup.rotation.z = leanRoll + hopWiggleZ;
    this.chassisGroup.rotation.x = pitchTilt + hopPitchX;

    // Grounded Wheel Suspension: keep tires planted firmly at y = 0 on the asphalt while chassis bounces/leans,
    // and lift gently off the ground during hops/airtime.
    const hopLift = hopY > 0.08 ? hopY * 0.85 : 0;
    const airWheelLift = altitude > 0.05 ? Math.min(0.18, altitude * 0.08) : 0;
    this.wheelsGroup.position.y = hopLift + airWheelLift + flashHoverY * 0.72;
    this.wheelsGroup.rotation.y = flashSpinY;

    // Grounded Contact Shadow & Underglow Ring stay pinned to road ground level underneath the kart
    const effectiveAlt = Math.max(0, altitude);
    const shadowTotalAlt = effectiveAlt + (hopY + flashHoverY) * 0.85;
    this.contactShadowMesh.position.y = 0.03 - effectiveAlt;
    const shadowScale = Math.max(0.55, 1 - shadowTotalAlt * 0.075);
    this.contactShadowMesh.scale.set(shadowScale, shadowScale, 1);
    this.contactShadowMaterial.opacity = Math.max(0.18, 0.85 - shadowTotalAlt * 0.08);

    this.underglowRing.position.y = 0.05 - effectiveAlt;
    if (this.underglowRing.visible) {
      const glowScale = Math.max(0.72, 1 - shadowTotalAlt * 0.05);
      this.underglowRing.scale.set(glowScale, glowScale * 1.28, 1);
      this.underglowMaterial.opacity =
        Math.max(0.08, this.nightLightIntensity * 0.48 * Math.max(0.25, 1 - shadowTotalAlt * 0.1));
    }

    // Character-specific car extras animation
    if (this.jesterTailFin) {
      this.jesterTailFin.rotation.z = Math.sin(time * (6 + speedNorm * 8)) * (0.04 + 0.05 * speedNorm);
    }
    if (this.luckyStarFlag) {
      this.luckyStarFlag.rotation.y = time * (2.4 + speedNorm * 4.2);
    }
    if (this.rainbowArch) {
      this.rainbowArch.rotation.z = Math.sin(time * 5.2) * (0.03 + 0.04 * speedNorm);
    }
    for (const leg of this.octoLegs) {
      const waveFreq = 5 + speedNorm * 10;
      const phase = leg.index * 0.7 + (leg.side > 0 ? 0 : Math.PI * 0.5);
      leg.pivot.rotation.z = leg.baseRotZ + Math.sin(time * waveFreq + phase) * 0.16 * leg.side;
    }
    for (let i = 0; i < this.sneezePipes.length; i++) {
      const pipe = this.sneezePipes[i];
      if (animState === 'sneeze') {
        const jiggle = Math.sin(time * 26 + i) * 0.18;
        pipe.scale.set(1 + Math.abs(jiggle) * 0.35, 1 + jiggle * 0.4, 1 + Math.abs(jiggle) * 0.35);
        pipe.rotation.z = jiggle * 0.6;
      } else {
        const chug = 1 + Math.sin(time * (6 + speedNorm * 12) + i * Math.PI) * 0.04;
        pipe.scale.set(chug, 1, chug);
        pipe.rotation.z = 0;
      }
    }
    for (let i = 0; i < this.rocketFlames.length; i++) {
      const flame = this.rocketFlames[i];
      const baseLen =
        !this.driverOccupied && speedNorm < 0.05
          ? 0.25
          : 0.65 +
            speedNorm * 0.95 +
            (animState === 'boost' ? 0.65 : animState === 'celebrate' ? 0.35 : 0);
      const flicker = 0.85 + Math.sin(time * 28 + i * 1.7) * 0.26;
      flame.scale.set(1, baseLen * flicker, 1);
    }

    if (this.boostAfterburnerGroup) {
      const boosting = animState === 'boost';
      this.boostAfterburnerGroup.visible = boosting;
      if (boosting) {
        for (let i = 0; i < this.boostAfterburners.length; i++) {
          const cone = this.boostAfterburners[i];
          const flicker = 1 + Math.sin(time * 36 + i * 1.9) * 0.22;
          cone.scale.set(1 + (flicker - 1) * 0.35, flicker, 1 + (flicker - 1) * 0.35);
        }
      }
    }

    // Springy pop-in scale animation on driver swap + happy hop + landing squash-and-stretch + transform bounce
    const hopSquashXZ = (1 / Math.sqrt(Math.max(0.7, hopSquashY))) * landScaleXZ;
    const totalSquashY = hopSquashY * landScaleY;
    if (this.swapPopTimer > 0) {
      this.swapPopTimer = Math.max(0, this.swapPopTimer - clampedDt);
      const progress = 1 - this.swapPopTimer / 0.42;
      const overshoot = 1 + Math.sin(progress * Math.PI) * 0.24 * (1 - progress * 0.4);
      this.driverMount.scale.setScalar(overshoot);
      if (hasTransformBounce) {
        this.chassisGroup.scale.set(
          hopSquashXZ * bounceScaleX,
          totalSquashY * bounceScaleY,
          hopSquashXZ * bounceScaleZ
        );
      } else {
        this.chassisGroup.scale.set(
          (1 + (overshoot - 1) * 0.25) * hopSquashXZ * flashPopScale,
          overshoot * totalSquashY * flashPopScale,
          hopSquashXZ * flashPopScale
        );
      }
    } else {
      this.driverMount.scale.setScalar(1);
      const popFactor = hasTransformBounce ? 1 : flashPopScale;
      this.chassisGroup.scale.set(
        hopSquashXZ * bounceScaleX * popFactor,
        totalSquashY * bounceScaleY * popFactor,
        hopSquashXZ * bounceScaleZ * popFactor
      );
    }

    // Keep highlighted wheel popped cleanly
    if (this.highlightedWheelIndex !== null && this.wheels[this.highlightedWheelIndex]) {
      this.wheels[this.highlightedWheelIndex].scale.setScalar(1.28);
    }

    // Delegate animation to driver NumberblockRig (with live 2-bone steering wheel IK & pedal-sync!)
    if (this.driverOccupied) {
      this.wheelLocalCenterScratch
        .copy(this.steeringWheel.position)
        .sub(this.driverMount.position);
      const wheelAngle = this.isHandlebarSteer
        ? this.steeringWheel.rotation.y
        : this.steeringWheel.rotation.z;
      this.driverRig.setSteeringRigTarget(
        wheelAngle,
        this.pedalAngle,
        this.wheelLocalCenterScratch,
        this.steeringWheelRadius,
        this.isHandlebarSteer,
        this.steeringWheelTiltX
      );
      const resolvedAnim: NumberblockAnimState =
        animState ?? (Math.abs(speed) > 1.5 ? 'racing' : 'idle');
      this.driverRig.update(clampedDt, time, resolvedAnim, -steerAngle * 1.4);
    }
  }

  private disposeObjectTree(root: THREE.Object3D): void {
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();

    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (
          obj.geometry &&
          !AssetLibrary.isSharedAsset(obj.geometry) &&
          !disposedGeos.has(obj.geometry)
        ) {
          obj.geometry.dispose();
          disposedGeos.add(obj.geometry);
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (mat && !AssetLibrary.isSharedAsset(mat) && !disposedMats.has(mat)) {
            const anyMat = mat as unknown as {
              map?: THREE.Texture | null;
              normalMap?: THREE.Texture | null;
              roughnessMap?: THREE.Texture | null;
              alphaMap?: THREE.Texture | null;
            };
            for (const tex of [anyMat.map, anyMat.normalMap, anyMat.roughnessMap, anyMat.alphaMap]) {
              if (
                tex instanceof THREE.Texture &&
                tex !== cachedHeadlightBeamAlpha &&
                !AssetLibrary.isSharedAsset(tex)
              ) {
                tex.dispose();
              }
            }
            mat.dispose();
            disposedMats.add(mat);
          }
        }
      }
    });
  }

  private disposeChassisContents(): void {
    if (this.heroSpotLight) {
      this.chassisGroup.remove(this.heroSpotLight);
    }
    if (this.heroSpotTarget) {
      this.chassisGroup.remove(this.heroSpotTarget);
    }

    this.disposeObjectTree(this.chassisGroup);
    this.disposeObjectTree(this.wheelsGroup);

    if (this.heroSpotLight) {
      this.chassisGroup.add(this.heroSpotLight);
    }
    if (this.heroSpotTarget) {
      this.chassisGroup.add(this.heroSpotTarget);
    }

    for (const tex of this.disposableTextures) {
      if (!AssetLibrary.isSharedAsset(tex)) {
        tex.dispose();
      }
    }
    this.disposableTextures.length = 0;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    RallyKartRig.activeRigs.delete(this);

    this.driverMount.remove(this.driverRig.group);
    this.driverRig.dispose();
    this.disposeChassisContents();

    if (this.heroSpotLight) {
      this.heroSpotLight.dispose();
      this.heroSpotLight = null;
      this.heroSpotTarget = null;
    }

    this.contactShadowMesh.geometry.dispose();
    if (this.contactShadowMaterial.map) {
      this.contactShadowMaterial.map.dispose();
    }
    this.contactShadowMaterial.dispose();

    this.underglowRing.geometry.dispose();
    this.underglowMaterial.dispose();

    this.shieldMesh.geometry.dispose();
    this.shieldMaterial.dispose();
  }
}
