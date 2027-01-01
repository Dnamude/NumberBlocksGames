import * as THREE from 'three';
import { COURSE_LAYOUT_SPECS, NUMBERBLOCK_SPECS } from '../data/numberblocks';
import { isSoftwareGpuDetected } from '../platform/capabilities';
import {
  CountArchBehavior,
  CountTargetSetting,
  CourseLayoutSetting,
  GameMode,
  ModelKey,
  NumberblockId,
  RaceMathOpsSetting,
  TrackFeature,
  TrackFeatureType,
  WeatherSetting,
} from '../types/game';
import { AssetLibrary } from './AssetLibrary';

export interface TrackBuildOptions {
  countArchBehavior?: CountArchBehavior;
  raceMathOps?: RaceMathOpsSetting;
  splitObstacles?: boolean;
  courseLayout?: CourseLayoutSetting;
}
import {
  createAsphaltBumpTexture,
  createCheckerTexture,
  createContactShadowTexture,
  createGrassTexture,
  createMudTexture,
  createNumberBadgeTexture,
  createRoadRoughnessTexture,
  createRoadTexture,
  createTrackNumberDecalTexture,
  createWoodRampTexture,
} from '../utils/textures';

export interface TrackSample {
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
  width: number;
  dipHeight: number;
}

export interface TrackSampleLUT {
  minS: number;
  maxS: number;
  step: number;
  invStep: number;
  count: number;
  positions: Float32Array;
  tangents: Float32Array;
  rights: Float32Array;
  ups: Float32Array;
  bankAngles: Float32Array;
  curvatures: Float32Array;
  widths: Float32Array;
  dipHeights: Float32Array;
}

export interface TrackProjectionResult {
  s: number;
  laneX: number;
}

export interface BlobPickup {
  id: string;
  mesh: THREE.Group;
  s: number;
  laneX: number;
  baseY: number;
  collected: boolean;
  color: string;
  clusterId?: number;
  clusterIndex?: number;
  clusterSize?: number;
}

interface AnimatedBadge {
  mesh: THREE.Object3D;
  baseY: number;
  phase: number;
  spin: boolean;
}

interface AnimatedSpectator {
  mesh: THREE.Object3D;
  baseY: number;
  phase: number;
  speed: number;
}

const WORLD_UP = new THREE.Vector3(0, 1, 0);

const BLOB_COLORS = [
  '#FF5252',
  '#FF9800',
  '#FFEB3B',
  '#4CAF50',
  '#29B6F6',
  '#7E57C2',
  '#EC407A',
];

let cachedBlobBodyGeom: THREE.SphereGeometry | null = null;
let cachedBlobEarGeom: THREE.SphereGeometry | null = null;
const blobFaceMatCache = new Map<string, THREE.MeshStandardMaterial>();
const blobEarMatCache = new Map<string, THREE.MeshStandardMaterial>();

function getSharedBlobBodyGeometry(): THREE.SphereGeometry {
  if (!cachedBlobBodyGeom) {
    cachedBlobBodyGeom = new THREE.SphereGeometry(0.72, 12, 10);
    cachedBlobBodyGeom.userData.sharedAsset = true;
  }
  return cachedBlobBodyGeom;
}

function getSharedBlobEarGeometry(): THREE.SphereGeometry {
  if (!cachedBlobEarGeom) {
    cachedBlobEarGeom = new THREE.SphereGeometry(0.22, 8, 6);
    cachedBlobEarGeom.userData.sharedAsset = true;
  }
  return cachedBlobEarGeom;
}

function getSharedBlobFaceMaterial(colorHex: string): THREE.MeshStandardMaterial {
  const key = colorHex.toUpperCase();
  const cached = blobFaceMatCache.get(key);
  if (cached) return cached;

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

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(64 + dx - 0.8, 25.8, 0.85, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(64, 34, 6.0, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.sharedAsset = true;
  tex.needsUpdate = true;

  const mat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    map: tex,
    roughness: 0.24,
    metalness: 0.06,
  });
  mat.userData.sharedAsset = true;
  blobFaceMatCache.set(key, mat);
  return mat;
}

function getSharedBlobEarMaterial(colorHex: string): THREE.MeshStandardMaterial {
  const key = colorHex.toUpperCase();
  const cached = blobEarMatCache.get(key);
  if (cached) return cached;

  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.24,
    metalness: 0.06,
  });
  mat.userData.sharedAsset = true;
  blobEarMatCache.set(key, mat);
  return mat;
}

interface ShadowDiscSpec {
  position: THREE.Vector3;
  radius: number;
  up: THREE.Vector3;
  right: THREE.Vector3;
  tangent: THREE.Vector3;
}

interface StartLightMats {
  red: THREE.MeshStandardMaterial;
  amber: THREE.MeshStandardMaterial;
  green: THREE.MeshStandardMaterial;
}

interface TrackModelBounds {
  size: THREE.Vector3;
  center: THREE.Vector3;
  minY: number;
}

const trackModelBoundsCache = new Map<ModelKey, TrackModelBounds>();

function getTrackModelBounds(key: ModelKey): TrackModelBounds | null {
  const cached = trackModelBoundsCache.get(key);
  if (cached) return cached;
  const proto = AssetLibrary.getModelScene(key);
  if (!proto) return null;
  const box = new THREE.Box3().setFromObject(proto);
  if (box.isEmpty()) return null;
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  const entry: TrackModelBounds = { size, center, minY: box.min.y };
  trackModelBoundsCache.set(key, entry);
  return entry;
}

export interface TrackConeEntry {
  index: number;
  s: number;
  laneX: number;
  worldPos: THREE.Vector3;
  active: boolean;
}

export class RallyTrack {
  public group: THREE.Group;
  public length: number;
  public readonly courseLayout: CourseLayoutSetting;
  public roadHalfWidth = 11;
  public features: TrackFeature[] = [];
  public featureMeshes: Map<string, THREE.Object3D> = new Map();
  public blobPickups: BlobPickup[] = [];
  public finishTrophy: THREE.Group;
  public readonly cones: ReadonlyArray<TrackConeEntry>;
  public readonly sampleLUT: TrackSampleLUT;

  private readonly conesMutable: TrackConeEntry[] = [];
  private coneMesh: THREE.InstancedMesh | null = null;
  private readonly zeroScaleMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
  private roadWetnessUniform = { value: 0.0 };
  private roadTimeUniform = { value: 0.0 };
  private roadSunDirUniform = { value: new THREE.Vector3(0.48, 0.72, 0.34).normalize() };
  private roadSunColorUniform = { value: new THREE.Color('#FFF3CC') };
  private static activeThemeSunDir = new THREE.Vector3(0.48, 0.72, 0.34).normalize();
  private static activeThemeSunColor = new THREE.Color('#FFF3CC');

  private windmills: THREE.Object3D[] = [];
  private animatedBadges: AnimatedBadge[] = [];
  private spectators: AnimatedSpectator[] = [];
  private waterShaderMat: THREE.ShaderMaterial | null = null;
  private waterfallShaderMat: THREE.ShaderMaterial | null = null;
  private waterfallMistSpheres: Array<{ mesh: THREE.Mesh; baseScale: number; phase: number }> = [];
  private windUniform = { value: 0 };
  private startLightMats: StartLightMats | null = null;
  private contactShadowSpecs: ShadowDiscSpec[] = [];
  private extraDisposableMaterials: THREE.Material[] = [];
  private extraDisposableGeometries: THREE.BufferGeometry[] = [];
  private extraDisposableTextures: THREE.Texture[] = [];

  private buntingResources: {
    poleMat: THREE.MeshStandardMaterial;
    cordMat: THREE.MeshStandardMaterial;
    goldMat: THREE.MeshStandardMaterial;
    flagInstMat: THREE.MeshStandardMaterial;
    poleGeom: THREE.CylinderGeometry;
    capGeom: THREE.SphereGeometry;
    flagGeom: THREE.ConeGeometry;
    cordSegGeom: THREE.CylinderGeometry;
  } | null = null;
  private windmillResources: {
    whiteMat: THREE.MeshStandardMaterial;
    darkTrimMat: THREE.MeshStandardMaterial;
    towerGeom: THREE.CylinderGeometry;
    collarGeom: THREE.CylinderGeometry;
    roofGeom: THREE.ConeGeometry;
    hubGeom: THREE.SphereGeometry;
    armSpokeGeom: THREE.CylinderGeometry;
    sailGeom: THREE.BoxGeometry;
  } | null = null;
  private static readonly activeTracks = new Set<RallyTrack>();

  private disposed = false;
  private options: TrackBuildOptions;
  private roadMaterial: THREE.MeshStandardMaterial | null = null;
  private grassMaterial: THREE.MeshStandardMaterial | null = null;
  private cliffMaterials: THREE.MeshStandardMaterial[] = [];
  private rockMaterials: THREE.MeshStandardMaterial[] = [];
  private woodMaterials: THREE.MeshStandardMaterial[] = [];
  private rampDeckMaterials: THREE.MeshStandardMaterial[] = [];
  private treesGroup: THREE.Group | null = null;
  private hasSculptedTrees = false;
  private gpBarriersGroup: THREE.Group | null = null;
  private hasSculptedBarriers = false;
  private gpBarrierTransforms: THREE.Matrix4[] = [];
  private aliveHeroPropsGroup: THREE.Group | null = null;
  private hasAliveHeroProps = false;
  private animBalloons: Array<{ mesh: THREE.Object3D; basePos: THREE.Vector3; phase: number }> = [];
  private animGrandstands: Array<{ mesh: THREE.Object3D; baseScaleY: number; phase: number }> = [];
  private animWaterfallMats: Array<{ mat: THREE.MeshStandardMaterial; phase: number }> = [];
  private riverS = 0;

  private centerMinS = -40;
  private centerMaxS = 0;
  private centerXTable: Float32Array;
  private centerYTable: Float32Array;
  private readonly clearanceResult = { edgeClearance: 0, centerDist: 0, roadY: 0 };
  private readonly scratchPrev = new THREE.Vector3();
  private readonly scratchNext = new THREE.Vector3();
  private readonly scratchFlatRight = new THREE.Vector3();
  private readonly scratchCurvMinus = new THREE.Vector3();
  private readonly scratchCurvMid = new THREE.Vector3();
  private readonly scratchCurvPlus = new THREE.Vector3();

  constructor(
    mode: GameMode,
    maxCountTarget: CountTargetSetting,
    trackLength = 1950,
    options: TrackBuildOptions = {}
  ) {
    this.length = trackLength;
    this.options = options;
    this.courseLayout = options.courseLayout ?? 'grand-prix';
    this.roadHalfWidth = COURSE_LAYOUT_SPECS[this.courseLayout].roadHalfWidth;
    this.group = new THREE.Group();
    this.finishTrophy = new THREE.Group();
    this.cones = this.conesMutable;

    // Precompute dense 1m-step centerline lookup tables BEFORE building terrain/props
    this.centerMinS = -40;
    this.centerMaxS = Math.ceil(this.length + 60);
    const tableLen = this.centerMaxS - this.centerMinS + 1;
    this.centerXTable = new Float32Array(tableLen);
    this.centerYTable = new Float32Array(tableLen);
    const tmpCenter = new THREE.Vector3();
    for (let i = 0; i < tableLen; i++) {
      const s = this.centerMinS + i;
      this.computeTrackPoint(s, tmpCenter);
      this.centerXTable[i] = tmpCenter.x;
      this.centerYTable[i] = tmpCenter.y;
    }

    // Precompute 0.5m arc-length lookup table (TrackSampleLUT) for zero-allocation hot-loop queries
    this.sampleLUT = this.buildSampleLUT();
    this.roadSunDirUniform.value.copy(RallyTrack.activeThemeSunDir);
    this.roadSunColorUniform.value.copy(RallyTrack.activeThemeSunColor);

    this.buildTerrainAndRoad();
    this.buildStartGantry(66);
    this.buildFinishArea(this.length - 44);
    this.buildScenicProps();

    if (mode === 'count-cruise') {
      this.buildCountCruiseFeatures(maxCountTarget, options.countArchBehavior ?? 'keep');
    } else if (mode === 'times-share') {
      this.buildTimesShareFeatures();
    } else if (mode === 'rebuild-rally') {
      this.buildRebuildRallyFeatures();
    } else {
      this.buildRallyMathFeatures(options);
    }

    // Build single-draw-call InstancedMesh contact shadows for all ground props & gates
    this.buildContactShadowBatch();

    RallyTrack.activeTracks.add(this);
    this.refreshPbrAndProps();
  }

  public static refreshAllActivePbrAndProps(): void {
    for (const track of RallyTrack.activeTracks) {
      track.refreshPbrAndProps();
    }
  }

  public static updateAllThemeSunDirections(dir: THREE.Vector3, sunColorHex?: string): void {
    RallyTrack.activeThemeSunDir.copy(dir);
    if (RallyTrack.activeThemeSunDir.lengthSq() > 1e-6) {
      RallyTrack.activeThemeSunDir.normalize();
    } else {
      RallyTrack.activeThemeSunDir.set(0.48, 0.72, 0.34).normalize();
    }
    if (sunColorHex) {
      RallyTrack.activeThemeSunColor.set(sunColorHex);
    }
    for (const track of RallyTrack.activeTracks) {
      track.updateThemeSunDirection(RallyTrack.activeThemeSunDir, sunColorHex);
    }
  }

  public updateThemeSunDirection(dir: THREE.Vector3, sunColorHex?: string): void {
    if (this.disposed) return;
    this.roadSunDirUniform.value.copy(dir);
    if (this.roadSunDirUniform.value.lengthSq() > 1e-6) {
      this.roadSunDirUniform.value.normalize();
    } else {
      this.roadSunDirUniform.value.set(0.48, 0.72, 0.34).normalize();
    }
    if (sunColorHex) {
      this.roadSunColorUniform.value.set(sunColorHex);
    }
  }

  public refreshPbrAndProps(): void {
    if (this.disposed) return;

    if (!isSoftwareGpuDetected()) {
      const asphaltPbr = AssetLibrary.getPbrSet('asphalt');
      if (asphaltPbr && this.roadMaterial && !this.roadMaterial.normalMap) {
        const nTex = asphaltPbr.normal.clone();
        nTex.userData.sharedAsset = false;
        nTex.channel = 1;
        nTex.wrapS = THREE.RepeatWrapping;
        nTex.wrapT = THREE.RepeatWrapping;
        nTex.needsUpdate = true;

        const rTex = asphaltPbr.roughness.clone();
        rTex.userData.sharedAsset = false;
        rTex.channel = 1;
        rTex.wrapS = THREE.RepeatWrapping;
        rTex.wrapT = THREE.RepeatWrapping;
        rTex.needsUpdate = true;

        this.extraDisposableTextures.push(nTex, rTex);
        if (this.roadMaterial.bumpMap && !AssetLibrary.isSharedAsset(this.roadMaterial.bumpMap)) {
          this.extraDisposableTextures.push(this.roadMaterial.bumpMap);
        }
        this.roadMaterial.bumpMap = null;
        this.roadMaterial.normalMap = nTex;
        this.roadMaterial.normalScale.set(0.8, 0.8);
        this.roadMaterial.roughnessMap = rTex;
        this.roadMaterial.roughness = 0.92;
        this.roadMaterial.needsUpdate = true;
      }

      if (this.courseLayout === 'classic') {
        const grassPbr = AssetLibrary.getPbrSet('grass');
        if (grassPbr && this.grassMaterial && !this.grassMaterial.normalMap) {
          if (this.grassMaterial.map && !AssetLibrary.isSharedAsset(this.grassMaterial.map)) {
            this.extraDisposableTextures.push(this.grassMaterial.map);
          }
          this.grassMaterial.map = grassPbr.albedo;
          this.grassMaterial.normalMap = grassPbr.normal;
          this.grassMaterial.normalScale.set(0.55, 0.55);
          this.grassMaterial.roughnessMap = grassPbr.roughness;
          this.grassMaterial.roughness = 0.9;
          this.grassMaterial.needsUpdate = true;
        }
      } else if (this.courseLayout === 'grand-prix') {
        const rockPbr = AssetLibrary.getPbrSet('rock');
        if (rockPbr && this.grassMaterial && !this.grassMaterial.normalMap) {
          this.grassMaterial.normalMap = rockPbr.normal;
          this.grassMaterial.normalScale.set(0.55, 0.55);
          this.grassMaterial.roughnessMap = rockPbr.roughness;
          this.grassMaterial.roughness = 0.92;
          this.grassMaterial.needsUpdate = true;
        }
      }

      const rockPbr = AssetLibrary.getPbrSet('rock');
      if (rockPbr) {
        for (const mat of this.cliffMaterials) {
          if (mat.normalMap) continue;
          mat.map = rockPbr.albedo;
          mat.normalMap = rockPbr.normal;
          mat.normalScale.set(0.75, 0.75);
          mat.roughnessMap = rockPbr.roughness;
          mat.flatShading = false;
          mat.needsUpdate = true;
        }
        for (const mat of this.rockMaterials) {
          if (mat.normalMap) continue;
          mat.map = rockPbr.albedo;
          mat.normalMap = rockPbr.normal;
          mat.normalScale.set(0.75, 0.75);
          mat.roughnessMap = rockPbr.roughness;
          mat.flatShading = false;
          mat.needsUpdate = true;
        }
      }

      const woodPbr = AssetLibrary.getPbrSet('wood');
      if (woodPbr) {
        for (const mat of this.woodMaterials) {
          if (mat.normalMap) continue;
          mat.map = woodPbr.albedo;
          mat.normalMap = woodPbr.normal;
          mat.normalScale.set(0.65, 0.65);
          mat.roughnessMap = woodPbr.roughness;
          mat.needsUpdate = true;
        }
        for (const mat of this.rampDeckMaterials) {
          if (mat.normalMap) continue;
          mat.normalMap = woodPbr.normal;
          mat.normalScale.set(0.55, 0.55);
          mat.roughnessMap = woodPbr.roughness;
          mat.needsUpdate = true;
        }
      }
    }

    if (!this.hasSculptedTrees && this.treesGroup && this.courseLayout !== 'coaster') {
      const hasTreeModels =
        Boolean(AssetLibrary.getExtractedSubGeometry('tree_oak', 'Trunk')) &&
        Boolean(AssetLibrary.getExtractedSubGeometry('tree_oak', 'Canopy')) &&
        Boolean(AssetLibrary.getExtractedSubGeometry('tree_pine', 'Trunk')) &&
        Boolean(AssetLibrary.getExtractedSubGeometry('tree_pine', 'Canopy'));
      if (hasTreeModels) {
        this.treesGroup.traverse((obj) => {
          if (obj instanceof THREE.InstancedMesh) {
            if (obj.geometry && !AssetLibrary.isSharedAsset(obj.geometry)) {
              obj.geometry.dispose();
            }
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const m of mats) {
              if (m && !AssetLibrary.isSharedAsset(m)) m.dispose();
            }
          }
        });
        this.treesGroup.clear();
        this.buildBatchedTrees(this.riverS);
      }
    }

    if (
      !this.hasSculptedBarriers &&
      !isSoftwareGpuDetected() &&
      this.gpBarriersGroup &&
      this.courseLayout === 'grand-prix' &&
      this.gpBarrierTransforms.length > 0 &&
      AssetLibrary.getModelScene('barrier_curb')
    ) {
      this.gpBarriersGroup.traverse((obj) => {
        if (obj instanceof THREE.InstancedMesh) {
          if (obj.geometry && !AssetLibrary.isSharedAsset(obj.geometry)) {
            obj.geometry.dispose();
          }
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (m && !AssetLibrary.isSharedAsset(m)) m.dispose();
          }
        }
      });
      this.gpBarriersGroup.clear();
      this.populateGrandPrixBarriers();
    }

    if (!this.hasAliveHeroProps) {
      this.buildAliveHeroProps(this.riverS);
    }
  }

  public setWeather(weather: WeatherSetting): void {
    if (this.disposed) return;
    this.roadWetnessUniform.value = weather === 'sunshower' ? 0.85 : 0.0;
  }

  public hideCone(index: number): boolean {
    const cone = this.conesMutable[index];
    if (!cone || !cone.active) return false;
    cone.active = false;
    if (this.coneMesh) {
      this.coneMesh.setMatrixAt(index, this.zeroScaleMatrix);
      this.coneMesh.instanceMatrix.needsUpdate = true;
    }
    return true;
  }

  public getRoadClearanceXZ(
    wx: number,
    wz: number
  ): { edgeClearance: number; centerDist: number; roadY: number } {
    const approxS = Math.round(wz);
    const startS = Math.max(this.centerMinS, approxS - 72);
    const endS = Math.min(this.centerMaxS, approxS + 72);
    let minDistSq = Infinity;
    let bestY = 0;

    if (startS <= endS) {
      for (let s = startS; s <= endS; s++) {
        const idx = s - this.centerMinS;
        const dx = wx - this.centerXTable[idx];
        const dz = wz - s;
        const dSq = dx * dx + dz * dz;
        if (dSq < minDistSq) {
          minDistSq = dSq;
          bestY = this.centerYTable[idx];
        }
      }
    } else {
      const clampedS = THREE.MathUtils.clamp(approxS, this.centerMinS, this.centerMaxS);
      const idx = clampedS - this.centerMinS;
      const dx = wx - this.centerXTable[idx];
      const dz = wz - clampedS;
      minDistSq = dx * dx + dz * dz;
      bestY = this.centerYTable[idx];
    }

    const centerDist = Math.sqrt(minDistSq);
    this.clearanceResult.centerDist = centerDist;
    this.clearanceResult.edgeClearance = centerDist - this.roadHalfWidth;
    this.clearanceResult.roadY = bestY;
    return this.clearanceResult;
  }

  private addContactShadow(sample: TrackSample, lateralMeters: number, radius: number, yOffset = 0): void {
    const pos = sample.position.clone().addScaledVector(sample.right, lateralMeters);
    pos.addScaledVector(sample.up, yOffset + 0.045);
    this.contactShadowSpecs.push({
      position: pos,
      radius,
      up: sample.up.clone(),
      right: sample.right.clone(),
      tangent: sample.tangent.clone(),
    });
  }

  private addWorldContactShadow(position: THREE.Vector3, radius: number, up = WORLD_UP): void {
    const right = new THREE.Vector3(1, 0, 0);
    const tangent = new THREE.Vector3(0, 0, 1);
    const pos = position.clone();
    pos.y += 0.05;
    this.contactShadowSpecs.push({
      position: pos,
      radius,
      up: up.clone(),
      right,
      tangent,
    });
  }

  private buildContactShadowBatch(): void {
    if (this.contactShadowSpecs.length === 0) return;
    const shadowTex = createContactShadowTexture();
    const geom = new THREE.PlaneGeometry(1, 1);
    geom.rotateX(-Math.PI / 2);

    const mat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });

    const inst = new THREE.InstancedMesh(geom, mat, this.contactShadowSpecs.length);
    inst.receiveShadow = false;
    inst.castShadow = false;

    const dummy = new THREE.Object3D();
    const m4 = new THREE.Matrix4();
    const basis = new THREE.Matrix4();
    const forward = new THREE.Vector3();

    for (let i = 0; i < this.contactShadowSpecs.length; i++) {
      const spec = this.contactShadowSpecs[i];
      forward.crossVectors(spec.up, spec.right).normalize();
      basis.makeBasis(spec.right, spec.up, forward);
      dummy.position.copy(spec.position);
      dummy.quaternion.setFromRotationMatrix(basis);
      dummy.scale.set(spec.radius * 2, 1, spec.radius * 2);
      dummy.updateMatrix();
      m4.copy(dummy.matrix);
      inst.setMatrixAt(i, m4);
    }
    inst.instanceMatrix.needsUpdate = true;
    this.group.add(inst);
  }

  private computeTrackPoint(s: number, out: THREE.Vector3): number {
    const sRel = Math.max(0, s - 64);
    const entryBlend = THREE.MathUtils.smoothstep(s, 64, 145);
    const exitBlend = 1 - THREE.MathUtils.smoothstep(s, this.length - 125, this.length - 48);
    const curveMask = entryBlend * exitBlend;

    let waveX: number;
    if (this.courseLayout === 'grand-prix') {
      waveX =
        Math.sin(sRel * 0.0105) * 54 +
        Math.sin(sRel * 0.021) * 20 +
        Math.sin(sRel * 0.0048) * 24;
    } else if (this.courseLayout === 'coaster') {
      waveX =
        Math.sin(sRel * 0.009) * 44 +
        Math.sin(sRel * 0.0185) * 18 +
        Math.sin(sRel * 0.004) * 20;
    } else {
      waveX =
        Math.sin(sRel * 0.0075) * 34 +
        Math.sin(sRel * 0.017) * 14 +
        Math.sin(sRel * 0.0032) * 18;
    }
    const x = waveX * curveMask;
    let dipHeight = 0;

    const dipStart = this.length * 0.5;
    const dipEnd = this.length * 0.64;
    const dipSpan = Math.max(120, dipEnd - dipStart);

    if (s >= dipStart && s <= dipEnd) {
      const t = (s - dipStart) / dipSpan;
      // Smooth twin rollercoaster dips with zero slope at entry/exit
      dipHeight = -6.2 * 0.5 * (1 - Math.cos(4 * Math.PI * t));
    }

    let coasterY = 0;
    if (this.courseLayout === 'coaster') {
      const riverS = this.length * 0.3;
      const riverClear = THREE.MathUtils.smoothstep(Math.abs(s - riverS), 28, 62);
      const dipMid = (dipStart + dipEnd) * 0.5;
      const dipHalf = (dipEnd - dipStart) * 0.5;
      const dipClear = THREE.MathUtils.smoothstep(
        Math.abs(s - dipMid),
        dipHalf + 8,
        dipHalf + 42
      );
      const coasterMask = entryBlend * exitBlend * riverClear * dipClear;
      coasterY = (Math.sin(sRel * 0.014) * 7.2 + Math.sin(sRel * 0.027) * 3.2) * coasterMask;
    }

    const startY = Math.max(40, this.length * 0.046);
    const endY = 4;
    const progress = THREE.MathUtils.clamp(s / Math.max(1, this.length), -0.05, 1.05);
    const y = THREE.MathUtils.lerp(startY, endY, progress) + dipHeight + coasterY;
    const z = s;
    out.set(x, y, z);
    return dipHeight;
  }

  private computeCurvatureRaw(s: number): number {
    const eps = 0.6;
    this.computeTrackPoint(s - eps, this.scratchCurvMinus);
    this.computeTrackPoint(s, this.scratchCurvMid);
    this.computeTrackPoint(s + eps, this.scratchCurvPlus);
    return (
      (this.scratchCurvPlus.x - 2 * this.scratchCurvMid.x + this.scratchCurvMinus.x) /
      (eps * eps)
    );
  }

  private buildSampleLUT(): TrackSampleLUT {
    const minS = -30;
    const maxS = Math.ceil(this.length + 50);
    const step = 0.5;
    const invStep = 2.0;
    const count = Math.round((maxS - minS) * invStep) + 1;

    const positions = new Float32Array(count * 3);
    const tangents = new Float32Array(count * 3);
    const rights = new Float32Array(count * 3);
    const ups = new Float32Array(count * 3);
    const bankAngles = new Float32Array(count);
    const curvatures = new Float32Array(count);
    const widths = new Float32Array(count);
    const dipHeights = new Float32Array(count);

    const bankGain =
      this.courseLayout === 'grand-prix'
        ? 24.0
        : this.courseLayout === 'coaster'
          ? 20.0
          : 16.0;
    const maxBank =
      this.courseLayout === 'grand-prix'
        ? Math.PI / 17.1
        : this.courseLayout === 'coaster'
          ? Math.PI / 22.5
          : Math.PI / 30;
    const fullWidth = this.roadHalfWidth * 2;

    const pos = new THREE.Vector3();
    const tan = new THREE.Vector3();
    const rightBanked = new THREE.Vector3();
    const upBanked = new THREE.Vector3();

    for (let i = 0; i < count; i++) {
      const s = minS + i * step;
      const dipHeight = this.computeTrackPoint(s, pos);

      this.computeTrackPoint(s - 0.5, this.scratchPrev);
      this.computeTrackPoint(s + 0.5, this.scratchNext);

      tan.subVectors(this.scratchNext, this.scratchPrev).normalize();
      this.scratchFlatRight.crossVectors(tan, WORLD_UP).normalize();

      const ddx = this.computeCurvatureRaw(s);
      const bank = THREE.MathUtils.clamp(ddx * bankGain, -maxBank, maxBank);

      rightBanked
        .copy(this.scratchFlatRight)
        .multiplyScalar(Math.cos(bank))
        .addScaledVector(WORLD_UP, Math.sin(bank))
        .normalize();
      upBanked.crossVectors(rightBanked, tan).normalize();

      const v3 = i * 3;
      positions[v3] = pos.x;
      positions[v3 + 1] = pos.y;
      positions[v3 + 2] = pos.z;

      tangents[v3] = tan.x;
      tangents[v3 + 1] = tan.y;
      tangents[v3 + 2] = tan.z;

      rights[v3] = rightBanked.x;
      rights[v3 + 1] = rightBanked.y;
      rights[v3 + 2] = rightBanked.z;

      ups[v3] = upBanked.x;
      ups[v3 + 1] = upBanked.y;
      ups[v3 + 2] = upBanked.z;

      bankAngles[i] = bank;
      curvatures[i] = ddx;
      widths[i] = fullWidth;
      dipHeights[i] = dipHeight;
    }

    return {
      minS,
      maxS,
      step,
      invStep,
      count,
      positions,
      tangents,
      rights,
      ups,
      bankAngles,
      curvatures,
      widths,
      dipHeights,
    };
  }

  public getCurvatureAt(s: number): number {
    const lut = this.sampleLUT;
    const clampedS = THREE.MathUtils.clamp(s, lut.minS, lut.maxS);
    const fIdx = (clampedS - lut.minS) * lut.invStep;
    const i0 = Math.min(lut.count - 1, Math.max(0, Math.floor(fIdx)));
    const i1 = Math.min(lut.count - 1, i0 + 1);
    const t = fIdx - i0;
    return lut.curvatures[i0] * (1 - t) + lut.curvatures[i1] * t;
  }

  /**
   * Zero-allocation O(1) interpolated spline lookup from the precomputed 0.5m TrackSampleLUT.
   */
  public sampleAtInto(s: number, out: TrackSample): TrackSample {
    const lut = this.sampleLUT;
    const clampedS = THREE.MathUtils.clamp(s, lut.minS, lut.maxS);
    const fIdx = (clampedS - lut.minS) * lut.invStep;
    const i0 = Math.min(lut.count - 1, Math.max(0, Math.floor(fIdx)));
    const i1 = Math.min(lut.count - 1, i0 + 1);
    const t = fIdx - i0;
    const invT = 1 - t;

    const a3 = i0 * 3;
    const b3 = i1 * 3;
    const pos = lut.positions;
    const tan = lut.tangents;
    const rgt = lut.rights;
    const up = lut.ups;

    out.position.set(
      pos[a3] * invT + pos[b3] * t,
      pos[a3 + 1] * invT + pos[b3 + 1] * t,
      pos[a3 + 2] * invT + pos[b3 + 2] * t
    );
    out.tangent
      .set(
        tan[a3] * invT + tan[b3] * t,
        tan[a3 + 1] * invT + tan[b3 + 1] * t,
        tan[a3 + 2] * invT + tan[b3 + 2] * t
      )
      .normalize();
    out.right
      .set(
        rgt[a3] * invT + rgt[b3] * t,
        rgt[a3 + 1] * invT + rgt[b3 + 1] * t,
        rgt[a3 + 2] * invT + rgt[b3 + 2] * t
      )
      .normalize();
    out.up
      .set(
        up[a3] * invT + up[b3] * t,
        up[a3 + 1] * invT + up[b3 + 1] * t,
        up[a3 + 2] * invT + up[b3 + 2] * t
      )
      .normalize();
    out.width = lut.widths[i0] * invT + lut.widths[i1] * t;
    out.dipHeight = lut.dipHeights[i0] * invT + lut.dipHeights[i1] * t;
    return out;
  }

  public sampleAt(s: number): TrackSample {
    return this.sampleAtInto(s, {
      position: new THREE.Vector3(),
      tangent: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(),
      width: this.roadHalfWidth * 2,
      dipHeight: 0,
    });
  }

  /**
   * Zero-allocation world-to-track projection using the 0.5m TrackSampleLUT.
   * Searches +-3m around hintS first, automatically widening to +-18m or full LUT fallback
   * after teleports or big jumps, followed by 2 scalar tangent Newton refinements.
   */
  public projectWorldToTrackFast(
    x: number,
    z: number,
    hintS: number,
    out: TrackProjectionResult,
    worldY?: number
  ): TrackProjectionResult {
    const lut = this.sampleLUT;
    const pos = lut.positions;
    const tan = lut.tangents;
    const rgt = lut.rights;
    const maxIdx = lut.count - 1;
    const hasY = worldY !== undefined;
    const wy = worldY ?? 0;

    const clampedHintS = THREE.MathUtils.clamp(hintS, lut.minS, lut.maxS);
    const centerIdx = Math.min(maxIdx, Math.max(0, Math.round((clampedHintS - lut.minS) * lut.invStep)));

    const scanRange = (startIdx: number, endIdx: number, stride: number): { idx: number; distSq: number } => {
      let bestIdx = startIdx;
      let bestDistSq = Infinity;
      for (let i = startIdx; i <= endIdx; i += stride) {
        const i3 = i * 3;
        const dx = x - pos[i3];
        const dz = z - pos[i3 + 2];
        let dSq = dx * dx + dz * dz;
        if (hasY) {
          const dy = wy - pos[i3 + 1];
          dSq += dy * dy;
        }
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = i;
        }
      }
      return { idx: bestIdx, distSq: bestDistSq };
    };

    // 1. Fast local +-3m window around hintS (13 LUT entries at 0.5m spacing)
    const localHalf = 6;
    const localStart = Math.max(0, centerIdx - localHalf);
    const localEnd = Math.min(maxIdx, centerIdx + localHalf);
    let best = scanRange(localStart, localEnd, 1);

    // 2. Widen to +-18m if hit window edge or distance exceeds road width margin
    const wideThreshSq = (this.roadHalfWidth + 6) * (this.roadHalfWidth + 6);
    if (
      (best.idx === localStart && localStart > 0) ||
      (best.idx === localEnd && localEnd < maxIdx) ||
      best.distSq > wideThreshSq
    ) {
      const midHalf = 36;
      const midStart = Math.max(0, centerIdx - midHalf);
      const midEnd = Math.min(maxIdx, centerIdx + midHalf);
      best = scanRange(midStart, midEnd, 1);

      // 3. Full LUT coarse+fine fallback if still far (e.g., teleport/reset)
      const fullThreshSq = (this.roadHalfWidth + 14) * (this.roadHalfWidth + 14);
      if (
        (best.idx === midStart && midStart > 0) ||
        (best.idx === midEnd && midEnd < maxIdx) ||
        best.distSq > fullThreshSq
      ) {
        const coarse = scanRange(0, maxIdx, 8);
        const fineStart = Math.max(0, coarse.idx - 8);
        const fineEnd = Math.min(maxIdx, coarse.idx + 8);
        best = scanRange(fineStart, fineEnd, 1);
      }
    }

    let bestS = lut.minS + best.idx * lut.step;

    // 4. Two scalar Newton tangent projection refinements (zero Vector3 allocations!)
    for (let iter = 0; iter < 2; iter++) {
      const fIdx = (bestS - lut.minS) * lut.invStep;
      const i0 = Math.min(maxIdx, Math.max(0, Math.floor(fIdx)));
      const i1 = Math.min(maxIdx, i0 + 1);
      const t = fIdx - i0;
      const invT = 1 - t;
      const a3 = i0 * 3;
      const b3 = i1 * 3;

      const px = pos[a3] * invT + pos[b3] * t;
      const py = pos[a3 + 1] * invT + pos[b3 + 1] * t;
      const pz = pos[a3 + 2] * invT + pos[b3 + 2] * t;

      let tx = tan[a3] * invT + tan[b3] * t;
      let ty = tan[a3 + 1] * invT + tan[b3 + 1] * t;
      let tz = tan[a3 + 2] * invT + tan[b3 + 2] * t;
      const tLen = Math.hypot(tx, ty, tz) || 1;
      tx /= tLen;
      ty /= tLen;
      tz /= tLen;

      const ds = (x - px) * tx + (z - pz) * tz + (hasY ? (wy - py) * ty : 0);
      bestS = THREE.MathUtils.clamp(bestS + ds, lut.minS, lut.maxS);
    }

    // 5. Final height-invariant laneX projection in horizontal XZ track frame
    const fIdx = (bestS - lut.minS) * lut.invStep;
    const i0 = Math.min(maxIdx, Math.max(0, Math.floor(fIdx)));
    const i1 = Math.min(maxIdx, i0 + 1);
    const t = fIdx - i0;
    const invT = 1 - t;
    const a3 = i0 * 3;
    const b3 = i1 * 3;

    const px = pos[a3] * invT + pos[b3] * t;
    const pz = pos[a3 + 2] * invT + pos[b3 + 2] * t;
    const tx = tan[a3] * invT + tan[b3] * t;
    const tz = tan[a3 + 2] * invT + tan[b3 + 2] * t;
    const rx = rgt[a3] * invT + rgt[b3] * t;
    const rz = rgt[a3 + 2] * invT + rgt[b3 + 2] * t;

    const tanXZ = Math.hypot(tx, tz);
    const flatFwdX = tanXZ > 1e-5 ? tx / tanXZ : 0;
    const flatFwdZ = tanXZ > 1e-5 ? tz / tanXZ : 1;
    const flatRightX = -flatFwdZ;
    const flatRightZ = flatFwdX;
    const cosBank = Math.max(0.5, rx * flatRightX + rz * flatRightZ);

    out.s = bestS;
    out.laneX = ((x - px) * flatRightX + (z - pz) * flatRightZ) / cosBank;
    return out;
  }

  public getWorldPosition(s: number, laneOffset: number, yOffset = 0): THREE.Vector3 {
    const sample = this.sampleAt(s);
    const pos = sample.position.clone();
    pos.addScaledVector(sample.right, laneOffset * this.roadHalfWidth);
    pos.addScaledVector(sample.up, yOffset);
    return pos;
  }

  private orientToTrack(obj: THREE.Object3D, sample: TrackSample): void {
    const lookTarget = sample.position.clone().add(sample.tangent);
    obj.position.copy(sample.position);
    obj.up.copy(sample.up);
    obj.lookAt(lookTarget);
  }

  private buildTerrainAndRoad(): void {
    const startS = -28;
    const endS = this.length + 44;
    const step = 2;
    const samples: TrackSample[] = [];
    for (let s = startS; s <= endS; s += step) {
      samples.push(this.sampleAt(s));
    }

    // 1. Asphalt Road Ribbon with PBR Roughness Map (0.36 tire grooves .. 0.84 outer asphalt)
    const roadGeom = this.buildRibbonGeometry(
      samples,
      -this.roadHalfWidth,
      this.roadHalfWidth,
      0,
      0,
      step,
      1,
      14
    );
    const roadTex = createRoadTexture();
    roadTex.wrapS = THREE.RepeatWrapping;
    roadTex.wrapT = THREE.RepeatWrapping;
    roadTex.repeat.set(1, 1);

    const roadRoughnessTex = createRoadRoughnessTexture();
    roadRoughnessTex.wrapS = THREE.RepeatWrapping;
    roadRoughnessTex.wrapT = THREE.RepeatWrapping;
    roadRoughnessTex.repeat.set(1, 1.4);

    const useBump = !isSoftwareGpuDetected();
    let roadBumpTex: THREE.CanvasTexture | undefined;
    if (useBump) {
      roadBumpTex = createAsphaltBumpTexture();
      roadBumpTex.wrapS = THREE.RepeatWrapping;
      roadBumpTex.wrapT = THREE.RepeatWrapping;
      roadBumpTex.repeat.set(3, 5);
    }

    const roadMat = new THREE.MeshStandardMaterial({
      map: roadTex,
      roughnessMap: roadRoughnessTex,
      ...(roadBumpTex ? { bumpMap: roadBumpTex, bumpScale: 0.04 } : {}),
      roughness: 1.0,
      metalness: 0.05,
    });
    const wetnessU = this.roadWetnessUniform;
    const timeU = this.roadTimeUniform;
    const sunDirU = this.roadSunDirUniform;
    const sunColorU = this.roadSunColorUniform;
    roadMat.customProgramCacheKey = () => 'nb-wet-asphalt-v2';
    roadMat.onBeforeCompile = (shader) => {
      shader.uniforms.uWetness = wetnessU;
      shader.uniforms.uRoadTime = timeU;
      shader.uniforms.uSunDir = sunDirU;
      shader.uniforms.uSunColor = sunColorU;

      shader.vertexShader =
        `varying vec3 vWorldPos;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        );

      shader.fragmentShader =
        `uniform float uWetness;
        uniform float uRoadTime;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        varying vec3 vWorldPos;

        float nbRoadHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float nbRoadNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(nbRoadHash(i + vec2(0.0, 0.0)), nbRoadHash(i + vec2(1.0, 0.0)), u.x),
            mix(nbRoadHash(i + vec2(0.0, 1.0)), nbRoadHash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }\n` +
        shader.fragmentShader
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
            float nbWetMask = 0.0;
            float nbPuddleMask = 0.0;
            if (uWetness > 0.001) {
              float nbN1 = nbRoadNoise(vWorldPos.xz * 0.13);
              float nbN2 = nbRoadNoise(vWorldPos.xz * 0.34 + vec2(7.3, -4.1));
              float nbField = nbN1 * 0.65 + nbN2 * 0.35;
              nbPuddleMask = smoothstep(0.50, 0.70, nbField) * clamp(uWetness * 1.15, 0.0, 1.0);
              nbWetMask = clamp(uWetness * (0.55 + 0.45 * nbN1), 0.0, 1.0);
              diffuseColor.rgb *= mix(1.0, 0.84, nbWetMask);
            }`
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `#include <roughnessmap_fragment>
            if (uWetness > 0.001) {
              float nbDampRough = mix(roughnessFactor, min(roughnessFactor, 0.36), nbWetMask * 0.7);
              roughnessFactor = mix(nbDampRough, 0.06, nbPuddleMask);
            }`
          )
          .replace(
            '#include <dithering_fragment>',
            `#include <dithering_fragment>
            if (uWetness > 0.001) {
              vec3 nbV = normalize(vViewPosition);
              vec3 nbN = normalize(normal);
              float nbRipple = sin(vWorldPos.x * 5.2 + uRoadTime * 6.4) * cos(vWorldPos.z * 5.2 - uRoadTime * 5.1);
              nbN = normalize(nbN + vec3(nbRipple * 0.035, 0.0, nbRipple * 0.035) * nbPuddleMask);
              float nbFres = pow(1.0 - clamp(dot(nbN, nbV), 0.0, 1.0), 3.0);
              float nbReflStrength = mix(0.14 * nbWetMask, 0.66, nbPuddleMask);
              vec3 nbSkyGlint = vec3(0.76, 0.90, 1.05) * (0.28 + 0.72 * nbFres);
              vec3 nbSunDirView = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
              vec3 nbHalfVec = normalize(nbSunDirView + nbV);
              float nbSunSpec = pow(max(dot(nbN, nbHalfVec), 0.0), 48.0) * nbPuddleMask * 0.52;
              vec3 nbWetGlare = nbSkyGlint * nbReflStrength + uSunColor * nbSunSpec;
              gl_FragColor.rgb = min(gl_FragColor.rgb + nbWetGlare, vec3(1.18));
            }`
          );
    };
    this.roadMaterial = roadMat;
    const roadMesh = new THREE.Mesh(roadGeom, roadMat);
    roadMesh.receiveShadow = true;
    this.group.add(roadMesh);

    // 2. Racing Curbs (Red-and-White for Classic/GP, Sleek Sky-Viaduct Concrete/White for Coaster)
    const curbWidth = 1.25;
    const leftCurbGeom = this.buildCurbGeometry(
      samples,
      -this.roadHalfWidth - curbWidth,
      -this.roadHalfWidth + 0.08,
      0.08,
      this.courseLayout === 'coaster' ? 0.14 : 0.02,
      step
    );
    const rightCurbGeom = this.buildCurbGeometry(
      samples,
      this.roadHalfWidth - 0.08,
      this.roadHalfWidth + curbWidth,
      this.courseLayout === 'coaster' ? 0.14 : 0.02,
      0.08,
      step
    );
    const curbMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: this.courseLayout === 'coaster' ? 0.32 : 0.36,
      metalness: 0.05,
    });
    const leftCurb = new THREE.Mesh(leftCurbGeom, curbMat);
    const rightCurb = new THREE.Mesh(rightCurbGeom, curbMat);
    leftCurb.receiveShadow = true;
    rightCurb.receiveShadow = true;
    this.group.add(leftCurb, rightCurb);

    // Sleek concrete sky-viaduct under-edge trim for Sky Coaster
    if (this.courseLayout === 'coaster') {
      const viaductMat = new THREE.MeshStandardMaterial({
        color: '#E2E8F0',
        roughness: 0.42,
        metalness: 0.08,
      });
      const leftDeck = new THREE.Mesh(
        this.buildRibbonGeometry(
          samples,
          -this.roadHalfWidth - curbWidth - 0.35,
          -this.roadHalfWidth - curbWidth,
          -1.4,
          0.08,
          step,
          1,
          8
        ),
        viaductMat
      );
      const rightDeck = new THREE.Mesh(
        this.buildRibbonGeometry(
          samples,
          this.roadHalfWidth + curbWidth,
          this.roadHalfWidth + curbWidth + 0.35,
          0.08,
          -1.4,
          step,
          1,
          8
        ),
        viaductMat
      );
      this.group.add(leftDeck, rightDeck);
    }

    // 3. Continuous Valley Skirt (±240m) — Emerald Meadow / Terracotta Canyon / Cloud Dropoff
    let grassMat: THREE.MeshStandardMaterial;
    if (this.courseLayout === 'classic') {
      const grassTex = createGrassTexture();
      grassTex.wrapS = THREE.RepeatWrapping;
      grassTex.wrapT = THREE.RepeatWrapping;
      grassTex.repeat.set(1, 1);
      grassMat = new THREE.MeshStandardMaterial({
        map: grassTex,
        vertexColors: true,
        roughness: 0.88,
        metalness: 0.0,
      });
    } else {
      grassMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: this.courseLayout === 'coaster' ? 0.94 : 0.9,
        metalness: 0.0,
      });
    }
    this.grassMaterial = grassMat;

    const leftHillGeom = this.buildHillsideGeometry(samples, -1, step);
    const rightHillGeom = this.buildHillsideGeometry(samples, 1, step);
    const leftHill = new THREE.Mesh(leftHillGeom, grassMat);
    const rightHill = new THREE.Mesh(rightHillGeom, grassMat);
    leftHill.receiveShadow = true;
    rightHill.receiveShadow = true;
    this.group.add(leftHill, rightHill);
  }

  private buildRibbonGeometry(
    samples: TrackSample[],
    leftOffset: number,
    rightOffset: number,
    leftY: number,
    rightY: number,
    step: number,
    uRepeat: number,
    vScale: number
  ): THREE.BufferGeometry {
    const count = samples.length;
    const positions = new Float32Array(count * 2 * 3);
    const uvs = new Float32Array(count * 2 * 2);
    const uv1s = new Float32Array(count * 2 * 2);
    const indices: number[] = [];

    const pL = new THREE.Vector3();
    const pR = new THREE.Vector3();
    const roadWidthMeters = Math.max(1, rightOffset - leftOffset);
    const u1Right = roadWidthMeters / 4.0;

    for (let i = 0; i < count; i++) {
      const smp = samples[i];
      pL.copy(smp.position)
        .addScaledVector(smp.right, leftOffset)
        .addScaledVector(smp.up, leftY);
      pR.copy(smp.position)
        .addScaledVector(smp.right, rightOffset)
        .addScaledVector(smp.up, rightY);

      const vIdx = i * 2;
      positions[vIdx * 3] = pL.x;
      positions[vIdx * 3 + 1] = pL.y;
      positions[vIdx * 3 + 2] = pL.z;

      positions[(vIdx + 1) * 3] = pR.x;
      positions[(vIdx + 1) * 3 + 1] = pR.y;
      positions[(vIdx + 1) * 3 + 2] = pR.z;

      const vCoord = (i * step) / vScale;
      uvs[vIdx * 2] = 0;
      uvs[vIdx * 2 + 1] = vCoord;
      uvs[(vIdx + 1) * 2] = uRepeat;
      uvs[(vIdx + 1) * 2 + 1] = vCoord;

      const v1Coord = (i * step) / 4.0;
      uv1s[vIdx * 2] = 0;
      uv1s[vIdx * 2 + 1] = v1Coord;
      uv1s[(vIdx + 1) * 2] = u1Right;
      uv1s[(vIdx + 1) * 2 + 1] = v1Coord;

      if (i < count - 1) {
        const a = vIdx;
        const b = vIdx + 1;
        const c = vIdx + 2;
        const d = vIdx + 3;
        indices.push(a, b, c, b, d, c);
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geom.setAttribute('uv1', new THREE.BufferAttribute(uv1s, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    return geom;
  }

  private buildCurbGeometry(
    samples: TrackSample[],
    innerOffset: number,
    outerOffset: number,
    innerY: number,
    outerY: number,
    step: number
  ): THREE.BufferGeometry {
    const segs = samples.length - 1;
    const positions = new Float32Array(segs * 4 * 3);
    const colors = new Float32Array(segs * 4 * 3);
    const indices: number[] = [];

    const colorA = new THREE.Color(this.courseLayout === 'coaster' ? '#F8FAFC' : '#E53935');
    const colorB = new THREE.Color(this.courseLayout === 'coaster' ? '#CBD5E1' : '#FFFFFF');
    const p0L = new THREE.Vector3();
    const p0R = new THREE.Vector3();
    const p1L = new THREE.Vector3();
    const p1R = new THREE.Vector3();

    for (let i = 0; i < segs; i++) {
      const s0 = samples[i];
      const s1 = samples[i + 1];

      p0L.copy(s0.position).addScaledVector(s0.right, innerOffset).addScaledVector(s0.up, innerY);
      p0R.copy(s0.position).addScaledVector(s0.right, outerOffset).addScaledVector(s0.up, outerY);

      p1L.copy(s1.position).addScaledVector(s1.right, innerOffset).addScaledVector(s1.up, innerY);
      p1R.copy(s1.position).addScaledVector(s1.right, outerOffset).addScaledVector(s1.up, outerY);

      const base = i * 4;
      const pts = [p0L, p0R, p1L, p1R];
      const isAlt = Math.floor((i * step) / 4) % 2 === 0;
      const c = isAlt ? colorA : colorB;

      for (let k = 0; k < 4; k++) {
        const idx = (base + k) * 3;
        positions[idx] = pts[k].x;
        positions[idx + 1] = pts[k].y;
        positions[idx + 2] = pts[k].z;
        colors[idx] = c.r;
        colors[idx + 1] = c.g;
        colors[idx + 2] = c.b;
      }

      indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    return geom;
  }

  private buildHillsideGeometry(
    samples: TrackSample[],
    sideSign: -1 | 1,
    step: number
  ): THREE.BufferGeometry {
    // Continuous valley skirt out to ±240m so terrain blends seamlessly into distant mountains
    const latOffsets = [
      this.roadHalfWidth + 1.15,
      this.roadHalfWidth + 7.0,
      this.roadHalfWidth + 17.0,
      48,
      85,
      145,
      240,
    ];
    const cols = latOffsets.length;
    const rows = samples.length;

    const positions = new Float32Array(rows * cols * 3);
    const colors = new Float32Array(rows * cols * 3);
    const uvs = new Float32Array(rows * cols * 2);
    const indices: number[] = [];

    const isGP = this.courseLayout === 'grand-prix';
    const isCoaster = this.courseLayout === 'coaster';

    const lightGrass = new THREE.Color(
      isGP ? '#E59A64' : isCoaster ? '#DCEEFF' : '#80DB68'
    );
    const midGrass = new THREE.Color(
      isGP ? '#D9824C' : isCoaster ? '#C2E3FF' : '#64C250'
    );
    const hillGrass = new THREE.Color(
      isGP ? '#C46A41' : isCoaster ? '#A8D6FF' : '#4BA83E'
    );
    const valleyGrass = new THREE.Color(
      isGP ? '#9C4A28' : isCoaster ? '#CFE9FF' : '#459A4D'
    );
    const mistEmerald = new THREE.Color(
      isGP ? '#B55B34' : isCoaster ? '#E3F4FF' : '#5AA682'
    );
    const tempCol = new THREE.Color();
    const p = new THREE.Vector3();
    const sideRight = new THREE.Vector3();
    const worldOut = new THREE.Vector3();
    const extrudeDir = new THREE.Vector3();

    for (let r = 0; r < rows; r++) {
      const smp = samples[r];
      const sVal = r * step;
      // Verify sign of smp.right.x (tangent (+Z) x WORLD_UP (+Y) = -X) so worldOut matches sideSign
      const rightSignX = smp.right.x < 0 ? -1 : 1;
      worldOut.set(rightSignX * sideSign, 0, 0);
      sideRight.copy(smp.right).multiplyScalar(sideSign);

      for (let c = 0; c < cols; c++) {
        const absLat = latOffsets[c];
        if (c >= 2) {
          const horizBlend = THREE.MathUtils.clamp((c - 1) / 3, 0, 1);
          extrudeDir.copy(sideRight).lerp(worldOut, horizBlend).normalize();
        } else {
          extrudeDir.copy(sideRight);
        }
        p.copy(smp.position).addScaledVector(extrudeDir, absLat);

        let hillY = -0.08;
        if (isCoaster) {
          if (c === 1) {
            hillY = -3.8 + Math.sin(sVal * 0.03 + sideSign) * 0.6;
          } else if (c === 2) {
            hillY = -11.5 + Math.sin(sVal * 0.025 + sideSign * 1.4) * 1.4;
          } else if (c === 3) {
            hillY = -22.0 + Math.sin(sVal * 0.02 + sideSign * 2.1) * 2.2;
          } else if (c === 4) {
            hillY = -34.0 + Math.sin(sVal * 0.016 + sideSign * 0.7) * 3.0;
          } else if (c === 5) {
            hillY = -44.0 + Math.sin(sVal * 0.012 + sideSign * 1.9) * 3.5;
          } else if (c === 6) {
            hillY = -52.0 + Math.sin(sVal * 0.01 + sideSign * 2.6) * 4.0;
          }
        } else {
          if (c === 1) {
            hillY = -0.22 + Math.sin(sVal * 0.04 + sideSign) * 0.32;
          } else if (c === 2) {
            hillY = 1.2 + Math.sin(sVal * 0.032 + sideSign * 1.4) * 1.35;
          } else if (c === 3) {
            hillY = 4.6 + Math.sin(sVal * 0.024 + sideSign * 2.1) * 2.6;
          } else if (c === 4) {
            hillY = 9.5 + Math.sin(sVal * 0.018 + sideSign * 0.7) * 4.2;
          } else if (c === 5) {
            hillY = 14.0 + Math.sin(sVal * 0.014 + sideSign * 1.9) * 5.8;
          } else if (c === 6) {
            hillY = 18.5 + Math.sin(sVal * 0.011 + sideSign * 2.6) * 7.2;
          }
        }

        if (c >= 1) {
          const clr = this.getRoadClearanceXZ(p.x, p.z);
          const hillFade = THREE.MathUtils.smoothstep(clr.edgeClearance, 2.5, 12.0);
          p.y += hillY * hillFade;
          if (clr.edgeClearance < 2.2) {
            p.y = Math.min(p.y, clr.roadY - 0.85);
          }
        } else {
          p.y += hillY;
        }

        const vIdx = r * cols + c;
        positions[vIdx * 3] = p.x;
        positions[vIdx * 3 + 1] = p.y;
        positions[vIdx * 3 + 2] = p.z;

        uvs[vIdx * 2] = latOffsets[c] / 14;
        uvs[vIdx * 2 + 1] = sVal / 14;

        if (c <= 1) {
          tempCol.copy(lightGrass);
        } else if (c === 2) {
          tempCol.copy(midGrass);
        } else if (c === 3) {
          tempCol.copy(hillGrass);
        } else if (c === 4) {
          tempCol.copy(valleyGrass);
        } else if (c === 5) {
          tempCol.copy(valleyGrass).lerp(mistEmerald, 0.52);
        } else {
          tempCol.copy(mistEmerald);
        }
        const wave = Math.sin(sVal * 0.06 + c) * 0.035;
        colors[vIdx * 3] = THREE.MathUtils.clamp(tempCol.r + wave, 0, 1);
        colors[vIdx * 3 + 1] = THREE.MathUtils.clamp(tempCol.g + wave, 0, 1);
        colors[vIdx * 3 + 2] = THREE.MathUtils.clamp(tempCol.b + wave, 0, 1);
      }

      if (r < rows - 1) {
        for (let c = 0; c < cols - 1; c++) {
          const a = r * cols + c;
          const b = a + 1;
          const d = (r + 1) * cols + c;
          const e = d + 1;

          if (sideSign === 1) {
            indices.push(a, b, d, b, e, d);
          } else {
            indices.push(a, d, b, b, d, e);
          }
        }
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    return geom;
  }

  public setStartLightStage(stage: 'off' | 'red' | 'amber' | 'green'): void {
    if (!this.startLightMats) return;
    const { red, amber, green } = this.startLightMats;
    red.emissiveIntensity = stage === 'red' ? 2.4 : 0.08;
    amber.emissiveIntensity = stage === 'amber' ? 2.4 : 0.08;
    green.emissiveIntensity = stage === 'green' ? 2.5 : 0.08;
  }

  private buildStartGantry(s: number): void {
    const sample = this.sampleAt(s);
    const gantry = new THREE.Group();
    this.orientToTrack(gantry, sample);

    const span = this.roadHalfWidth + 1.5;
    const redMat = new THREE.MeshStandardMaterial({ color: '#E53935', roughness: 0.3 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.3 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#FFD54F',
      roughness: 0.25,
      metalness: 0.35,
    });
    const darkPodMat = new THREE.MeshStandardMaterial({
      color: '#263238',
      roughness: 0.38,
      metalness: 0.35,
    });

    // Candy-striped or sculpted pillars (raised +1.6 units so Title logo sits cleanly in sky/frame)
    for (const side of [-1, 1]) {
      const pillarX = side * span;
      const sculptedPillar = this.createSculptedArchPillar(11.0, 1.44, redMat, whiteMat, goldMat);
      if (sculptedPillar) {
        sculptedPillar.position.set(pillarX, 0, 0);
        gantry.add(sculptedPillar);
      } else {
        for (let seg = 0; seg < 7; seg++) {
          const cyl = new THREE.Mesh(
            new THREE.CylinderGeometry(0.65, 0.72, 1.62, 16),
            seg % 2 === 0 ? redMat : whiteMat
          );
          cyl.position.set(pillarX, 0.81 + seg * 1.58, 0);
          cyl.castShadow = true;
          gantry.add(cyl);
        }
      }
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.95, 16, 12), goldMat);
      cap.position.set(pillarX, 11.8, 0);
      cap.castShadow = true;
      gantry.add(cap);

      this.addContactShadow(sample, pillarX, 1.4);
    }

    // Checkered overhead banner
    const checkerTex = createCheckerTexture();
    checkerTex.wrapS = THREE.RepeatWrapping;
    checkerTex.wrapT = THREE.RepeatWrapping;
    checkerTex.repeat.set(6, 1.5);
    const bannerMat = new THREE.MeshStandardMaterial({
      map: checkerTex,
      roughness: 0.35,
    });
    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(span * 2 + 1.6, 2.2, 0.9),
      bannerMat
    );
    banner.position.set(0, 11.2, 0);
    banner.castShadow = true;
    gantry.add(banner);

    // Hanging 3-Lamp Countdown Traffic Light Pod suspended at center under banner
    const podGroup = new THREE.Group();
    podGroup.position.set(0, 8.75, 0);

    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.5, 10), darkPodMat);
    strut.position.set(0, 1.1, 0);
    podGroup.add(strut);

    const podHousing = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.45, 0.85), darkPodMat);
    podHousing.castShadow = true;
    podGroup.add(podHousing);

    const podTrim = new THREE.Mesh(new THREE.BoxGeometry(4.65, 0.22, 0.96), goldMat);
    podTrim.position.set(0, 0.72, 0);
    podGroup.add(podTrim);

    const redLampMat = new THREE.MeshStandardMaterial({
      color: '#FF5252',
      emissive: '#FF1744',
      emissiveIntensity: 0.08,
      roughness: 0.15,
    });
    const amberLampMat = new THREE.MeshStandardMaterial({
      color: '#FFD740',
      emissive: '#FFAB00',
      emissiveIntensity: 0.08,
      roughness: 0.15,
    });
    const greenLampMat = new THREE.MeshStandardMaterial({
      color: '#69F0AE',
      emissive: '#00E676',
      emissiveIntensity: 0.08,
      roughness: 0.15,
    });
    this.startLightMats = {
      red: redLampMat,
      amber: amberLampMat,
      green: greenLampMat,
    };

    const bulbGeom = new THREE.SphereGeometry(0.42, 16, 12);
    const visorGeom = new THREE.CylinderGeometry(0.48, 0.48, 0.35, 16, 1, true, 0, Math.PI);
    const lampSpecs: Array<{ x: number; mat: THREE.MeshStandardMaterial }> = [
      { x: -1.3, mat: redLampMat },
      { x: 0, mat: amberLampMat },
      { x: 1.3, mat: greenLampMat },
    ];
    for (const ls of lampSpecs) {
      for (const zSide of [-1, 1]) {
        const bulb = new THREE.Mesh(bulbGeom, ls.mat);
        bulb.position.set(ls.x, 0, zSide * 0.36);
        bulb.scale.set(1, 1, 0.65);
        podGroup.add(bulb);

        const visor = new THREE.Mesh(visorGeom, darkPodMat);
        visor.rotation.z = Math.PI / 2;
        visor.rotation.y = zSide > 0 ? 0 : Math.PI;
        visor.position.set(ls.x, 0.12, zSide * 0.48);
        podGroup.add(visor);
      }
    }
    gantry.add(podGroup);

    // Painted starting grid decal
    const startLineMat = new THREE.MeshStandardMaterial({
      map: checkerTex,
      roughness: 0.7,
    });
    const startStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(this.roadHalfWidth * 1.9, 2.6),
      startLineMat
    );
    startStrip.rotation.x = -Math.PI / 2;
    startStrip.position.set(0, 0.04, 0);
    startStrip.receiveShadow = true;
    startStrip.userData.skipAO = true;
    gantry.add(startStrip);

    // Painted staggered F1 P1..P10 starting grid brackets (s = 59..14)
    this.buildF1StartGrid();

    // Colorful pennant triangles under banner (skip center around traffic light pod)
    const pennantColors = ['#FF4B4B', '#FF9800', '#FFEB3B', '#4CAF50', '#29B6F6', '#AB47BC'];
    const pennantGeom = new THREE.ConeGeometry(0.55, 1.15, 3);
    const maxPennantIdx = Math.floor((span - 1.2) / 1.35);
    const pennantIndices: number[] = [];
    for (let i = -maxPennantIdx; i <= maxPennantIdx; i++) {
      if (Math.abs(i) <= 2) continue;
      pennantIndices.push(i);
    }
    if (pennantIndices.length > 0) {
      const whitePennantMat = new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        roughness: 0.4,
      });
      const pennantInst = new THREE.InstancedMesh(pennantGeom, whitePennantMat, pennantIndices.length);
      const dummy = new THREE.Object3D();
      const tint = new THREE.Color();
      for (let k = 0; k < pennantIndices.length; k++) {
        const idx = pennantIndices[k];
        dummy.position.set(idx * 1.35, 9.5, 0);
        dummy.rotation.set(Math.PI, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        pennantInst.setMatrixAt(k, dummy.matrix);
        tint.set(pennantColors[Math.abs(idx) % pennantColors.length]);
        pennantInst.setColorAt(k, tint);
      }
      pennantInst.instanceMatrix.needsUpdate = true;
      if (pennantInst.instanceColor) pennantInst.instanceColor.needsUpdate = true;
      gantry.add(pennantInst);
    }

    // Major Three's Red-and-Yellow Wooden Commentary Booth on the right sideline
    const booth = this.createCommentaryBooth();
    booth.position.set(-(this.roadHalfWidth + 5.2), 0, -2.5);
    booth.rotation.y = Math.PI - 0.55;
    gantry.add(booth);

    this.group.add(gantry);
  }

  private buildF1StartGrid(): void {
    const gridMat = new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const unitPlaneGeom = new THREE.PlaneGeometry(1, 1);
    const numDecalGeom = new THREE.PlaneGeometry(1.75, 1.75);
    const barMatrices: THREE.Matrix4[] = [];
    const barObj = new THREE.Object3D();
    const m4 = new THREE.Matrix4();

    for (let slot = 0; slot < 10; slot++) {
      const gridS = 59 - slot * 5.0; // 59, 54, 49, 44, 39, 34, 29, 24, 19, 14
      const laneX = slot % 2 === 0 ? -4.2 : 4.2;
      const gSmp = this.sampleAt(gridS);

      const boxGroup = new THREE.Group();
      this.orientToTrack(boxGroup, gSmp);
      boxGroup.position.addScaledVector(gSmp.right, laneX);
      boxGroup.position.addScaledVector(gSmp.up, 0.045);
      boxGroup.updateMatrix();

      // F1 U-bracket: front horizontal bar + left/right side arms batched in world space
      barObj.position.set(0, 0, 1.45);
      barObj.rotation.set(-Math.PI / 2, 0, 0);
      barObj.scale.set(3.2, 0.28, 1);
      barObj.updateMatrix();
      barMatrices.push(m4.multiplyMatrices(boxGroup.matrix, barObj.matrix).clone());

      for (const side of [-1, 1]) {
        barObj.position.set(side * 1.46, 0, 0.49);
        barObj.rotation.set(-Math.PI / 2, 0, 0);
        barObj.scale.set(0.28, 2.2, 1);
        barObj.updateMatrix();
        barMatrices.push(m4.multiplyMatrices(boxGroup.matrix, barObj.matrix).clone());
      }

      // Crisp P1..P10 painted slot label
      const canvas = document.createElement('canvas');
      canvas.width = 192;
      canvas.height = 192;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, 192, 192);
        ctx.font = '900 84px "Fredoka", "Nunito", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = slot === 0 ? 'rgba(255, 213, 79, 0.92)' : 'rgba(255, 255, 255, 0.85)';
        ctx.fillText(`P${slot + 1}`, 96, 98);
      }
      const numTex = new THREE.CanvasTexture(canvas);
      numTex.colorSpace = THREE.SRGBColorSpace;
      const numMat = new THREE.MeshBasicMaterial({
        map: numTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const numDecal = new THREE.Mesh(numDecalGeom, numMat);
      numDecal.rotation.set(-Math.PI / 2, 0, Math.PI);
      numDecal.position.set(0, 0.004, 0.12);
      numDecal.userData.skipAO = true;
      boxGroup.add(numDecal);

      this.group.add(boxGroup);
    }

    const barsInst = this.createInstancedBatch(unitPlaneGeom, gridMat, barMatrices, null, false, false);
    if (barsInst) {
      barsInst.userData.skipAO = true;
    }
  }

  private createCommentaryBooth(): THREE.Group {
    const booth = new THREE.Group();

    const woodRed = new THREE.MeshStandardMaterial({ color: '#D32F2F', roughness: 0.55 });
    const woodYellow = new THREE.MeshStandardMaterial({ color: '#FDD835', roughness: 0.45 });
    const deskMat = new THREE.MeshStandardMaterial({ color: '#8D6E63', roughness: 0.65 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.3 });

    // Raised wooden platform
    const deck = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.8, 4.4), deskMat);
    deck.position.y = 0.4;
    deck.castShadow = true;
    deck.receiveShadow = true;
    booth.add(deck);

    // Lower front & side booth walls
    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.2, 0.35), woodRed);
    frontWall.position.set(0, 1.9, 1.9);
    frontWall.castShadow = true;
    booth.add(frontWall);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.4, 0.55), woodYellow);
    trim.position.set(0, 3.05, 1.9);
    booth.add(trim);

    // 4 corner posts
    for (const px of [-2.3, 2.3]) {
      for (const pz of [-1.8, 1.8]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 4.4, 10), woodYellow);
        post.position.set(px, 3.0, pz);
        post.castShadow = true;
        booth.add(post);
      }
    }

    // Striped pitched canopy roof
    const roofLeft = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.28, 4.8), woodRed);
    roofLeft.position.set(-1.3, 5.5, 0);
    roofLeft.rotation.z = 0.35;
    roofLeft.castShadow = true;
    booth.add(roofLeft);

    const roofRight = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.28, 4.8), woodYellow);
    roofRight.position.set(1.3, 5.5, 0);
    roofRight.rotation.z = -0.35;
    roofRight.castShadow = true;
    booth.add(roofRight);

    // "3" crest on booth front
    const badgeTex = createNumberBadgeTexture(3, '#FDD835', '#D32F2F');
    const crest = new THREE.Mesh(
      new THREE.CircleGeometry(0.75, 24),
      new THREE.MeshBasicMaterial({ map: badgeTex })
    );
    crest.position.set(0, 1.95, 2.1);
    booth.add(crest);

    // Cheerful Major Three commentator figure inside booth
    const threeGroup = new THREE.Group();
    const blockMat = new THREE.MeshStandardMaterial({ color: '#FDD835', roughness: 0.25 });
    for (let i = 0; i < 3; i++) {
      const cube = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.85, 0.85), blockMat);
      cube.position.y = 0.42 + i * 0.86;
      cube.castShadow = true;
      threeGroup.add(cube);
    }
    // Jester crown hat
    const hatA = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.75, 10), woodRed);
    hatA.position.set(-0.28, 3.1, 0);
    hatA.rotation.z = 0.35;
    const hatB = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.75, 10), woodRed);
    hatB.position.set(0.28, 3.1, 0);
    hatB.rotation.z = -0.35;
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#1A1A1A' });
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), whiteMat);
    const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), whiteMat);
    const pupilL = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), eyeMat);
    const pupilR = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), eyeMat);
    eyeL.position.set(-0.18, 2.25, 0.42);
    eyeR.position.set(0.18, 2.25, 0.42);
    pupilL.position.set(-0.18, 2.25, 0.47);
    pupilR.position.set(0.18, 2.25, 0.47);
    threeGroup.add(hatA, hatB, eyeL, eyeR, pupilL, pupilR);
    threeGroup.position.set(0, 1.3, 0.4);
    booth.add(threeGroup);

    return booth;
  }

  private buildFinishArea(s: number): void {
    const sample = this.sampleAt(s);
    const finishGroup = new THREE.Group();
    this.orientToTrack(finishGroup, sample);

    const span = this.roadHalfWidth + 1.8;
    const checkerTex = createCheckerTexture();
    checkerTex.wrapS = THREE.RepeatWrapping;
    checkerTex.wrapT = THREE.RepeatWrapping;
    checkerTex.repeat.set(8, 2);

    const checkerMat = new THREE.MeshStandardMaterial({ map: checkerTex, roughness: 0.35 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#FFD54F',
      emissive: '#FFA000',
      emissiveIntensity: 0.25,
      roughness: 0.22,
      metalness: 0.65,
    });
    const redMat = new THREE.MeshStandardMaterial({ color: '#E53935', roughness: 0.3 });

    // Giant Finish Arch Pillars
    for (const side of [-1, 1]) {
      const sculptedPillar = this.createSculptedArchPillar(11.5, 1.9, checkerMat, goldMat, goldMat);
      if (sculptedPillar) {
        sculptedPillar.position.set(side * span, 0, 0);
        finishGroup.add(sculptedPillar);
      } else {
        const pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.85, 1.0, 11.5, 18),
          checkerMat
        );
        pillar.position.set(side * span, 5.75, 0);
        pillar.castShadow = true;
        finishGroup.add(pillar);
      }

      const star = new THREE.Mesh(new THREE.OctahedronGeometry(1.3, 0), goldMat);
      star.position.set(side * span, 12.2, 0);
      finishGroup.add(star);

      this.addContactShadow(sample, side * span, 1.7);
    }

    // Overhead Checkered Arch Beam
    const archBeam = new THREE.Mesh(
      new THREE.BoxGeometry(span * 2 + 2.2, 2.8, 1.2),
      checkerMat
    );
    archBeam.position.set(0, 10.8, 0);
    archBeam.castShadow = true;
    finishGroup.add(archBeam);

    // Golden Crown Accent on Arch
    const archTrim = new THREE.Mesh(
      new THREE.BoxGeometry(span * 2 + 2.6, 0.45, 1.35),
      goldMat
    );
    archTrim.position.set(0, 12.35, 0);
    finishGroup.add(archTrim);

    // Finish line checkered strip on road
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(this.roadHalfWidth * 1.95, 3.4),
      new THREE.MeshStandardMaterial({ map: checkerTex, roughness: 0.65 })
    );
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(0, 0.05, 0);
    strip.receiveShadow = true;
    strip.userData.skipAO = true;
    finishGroup.add(strip);

    // Cheering Crowd Bleachers on both sides
    for (const side of [-1, 1]) {
      const bleacher = this.createBleacherGroup(8);
      bleacher.position.set(side * (this.roadHalfWidth + 6.5), 0, -4);
      bleacher.rotation.y = side === 1 ? -Math.PI * 0.42 : Math.PI * 0.42;
      finishGroup.add(bleacher);
      this.addContactShadow(sample, side * (this.roadHalfWidth + 6.5), 5.5);
    }

    // Grand Prix Finish Stadium: 4 tall stadium light towers (HDR emissive 2.0) + colorful curbside banner flags framing final 80m
    const poleSteelMat = new THREE.MeshStandardMaterial({
      color: '#CFD8DC',
      roughness: 0.32,
      metalness: 0.6,
    });
    const stadiumLampMat = new THREE.MeshStandardMaterial({
      color: '#FFFDE7',
      emissive: '#FFF59D',
      emissiveIntensity: 2.0,
      roughness: 0.12,
    });
    const stadiumHousingMat = new THREE.MeshStandardMaterial({
      color: '#37474F',
      roughness: 0.45,
      metalness: 0.4,
    });

    const towerFracs = [s - 62, s - 22];
    const mastGeom = new THREE.CylinderGeometry(0.32, 0.52, 16.5, 12);
    const bankFrameGeom = new THREE.BoxGeometry(4.6, 2.2, 0.75);
    const lampGeom = new THREE.BoxGeometry(0.75, 0.65, 0.25);
    const lampMatrices: THREE.Matrix4[] = [];
    const lampLocalObj = new THREE.Object3D();
    const lampMat4 = new THREE.Matrix4();

    for (const ts of towerFracs) {
      const tSample = this.sampleAt(ts);
      for (const side of [-1, 1]) {
        const tower = new THREE.Group();
        const pos = tSample.position.clone().addScaledVector(tSample.right, side * (this.roadHalfWidth + 10.5));
        tower.position.copy(pos);
        tower.rotation.y = Math.atan2(tSample.tangent.x, tSample.tangent.z) + (side === 1 ? -0.45 : 0.45);
        tower.updateMatrix();

        const mast = new THREE.Mesh(mastGeom, poleSteelMat);
        mast.position.y = 8.25;
        mast.castShadow = true;
        tower.add(mast);

        const bankFrame = new THREE.Mesh(bankFrameGeom, stadiumHousingMat);
        bankFrame.position.set(0, 16.4, 0);
        bankFrame.rotation.x = 0.28;
        tower.add(bankFrame);

        for (let lx = -1.5; lx <= 1.5; lx += 1.0) {
          for (let ly = -0.45; ly <= 0.45; ly += 0.9) {
            lampLocalObj.position.set(lx, 16.4 + ly, -0.35);
            lampLocalObj.rotation.set(0.28, 0, 0);
            lampLocalObj.scale.setScalar(1);
            lampLocalObj.updateMatrix();
            lampMat4.multiplyMatrices(tower.matrix, lampLocalObj.matrix);
            lampMatrices.push(lampMat4.clone());
          }
        }
        this.group.add(tower);
        this.addWorldContactShadow(pos, 1.5);
      }
    }
    this.createInstancedBatch(lampGeom, stadiumLampMat, lampMatrices, null, false, false);

    // Colorful curbside Grand Prix banner flags along the final 80m before the finish arch
    const flagColors = ['#E53935', '#FB8C00', '#FDD835', '#43A047', '#29B6F6', '#AB47BC'];
    const whiteBannerMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      roughness: 0.38,
      side: THREE.DoubleSide,
    });
    const flagPoleGeom = new THREE.CylinderGeometry(0.08, 0.1, 4.8, 8);
    const bannerClothGeom = new THREE.PlaneGeometry(1.15, 2.35);
    const flagPoleMatrices: THREE.Matrix4[] = [];
    const flagClothMatrices: THREE.Matrix4[] = [];
    const flagClothColors: THREE.Color[] = [];
    const flagAnchorObj = new THREE.Object3D();
    const flagPartObj = new THREE.Object3D();
    const flagMat4 = new THREE.Matrix4();

    for (let i = 0; i < 8; i++) {
      const fs = s - 78 + i * 10;
      const fSample = this.sampleAt(fs);
      for (const side of [-1, 1]) {
        const pos = fSample.position.clone().addScaledVector(fSample.right, side * (this.roadHalfWidth + 1.85));
        flagAnchorObj.position.copy(pos);
        flagAnchorObj.rotation.set(0, Math.atan2(fSample.tangent.x, fSample.tangent.z), 0);
        flagAnchorObj.scale.setScalar(1);
        flagAnchorObj.updateMatrix();

        flagPartObj.position.set(0, 2.4, 0);
        flagPartObj.rotation.set(0, 0, 0);
        flagPartObj.scale.setScalar(1);
        flagPartObj.updateMatrix();
        flagPoleMatrices.push(flagMat4.multiplyMatrices(flagAnchorObj.matrix, flagPartObj.matrix).clone());

        flagPartObj.position.set(side * -0.62, 3.45, 0);
        flagPartObj.rotation.set(0, 0, 0);
        flagPartObj.scale.setScalar(1);
        flagPartObj.updateMatrix();
        flagClothMatrices.push(flagMat4.multiplyMatrices(flagAnchorObj.matrix, flagPartObj.matrix).clone());
        flagClothColors.push(new THREE.Color(flagColors[(i + (side > 0 ? 3 : 0)) % flagColors.length]));
      }
    }
    this.createInstancedBatch(flagPoleGeom, poleSteelMat, flagPoleMatrices, null, false, false);
    this.createInstancedBatch(
      bannerClothGeom,
      whiteBannerMat,
      flagClothMatrices,
      flagClothColors,
      false,
      false
    );

    // Golden Numberblock Rally Trophy on Podium Pedestal past the finish line
    const podiumSample = this.sampleAt(s + 22);
    const podiumBase = new THREE.Group();
    this.orientToTrack(podiumBase, podiumSample);

    const basePedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 3.1, 1.8, 24),
      redMat
    );
    basePedestal.position.y = 0.9;
    basePedestal.castShadow = true;
    basePedestal.receiveShadow = true;
    podiumBase.add(basePedestal);

    const goldRing = new THREE.Mesh(
      new THREE.CylinderGeometry(2.75, 2.75, 0.35, 24),
      goldMat
    );
    goldRing.position.y = 1.85;
    podiumBase.add(goldRing);

    const trophyGoldMat = new THREE.MeshStandardMaterial({
      color: '#FFE082',
      emissive: '#FFC107',
      emissiveIntensity: 1.82,
      roughness: 0.16,
      metalness: 0.72,
    });
    const trophyCrownMat = new THREE.MeshStandardMaterial({
      color: '#FFF8E1',
      emissive: '#FFD54F',
      emissiveIntensity: 2.05,
      roughness: 0.12,
      metalness: 0.5,
    });

    const podiumGlowRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.76, 0.12, 10, 32),
      trophyCrownMat
    );
    podiumGlowRing.rotation.x = Math.PI / 2;
    podiumGlowRing.position.y = 1.98;
    podiumBase.add(podiumGlowRing);

    // Build spinning Golden Trophy (sculpted GLB with procedural fallback)
    const trophyPedestalMat = new THREE.MeshStandardMaterial({
      color: '#ECEFF1',
      roughness: 0.32,
      metalness: 0.12,
    });
    const trophyClone = AssetLibrary.getModelClone('trophy_cup', {
      Mat_Gold: trophyGoldMat,
      Mat_Trophy: trophyGoldMat,
      Mat_Metal: trophyGoldMat,
      Mat_Stone: trophyPedestalMat,
      Mat_Crown: trophyCrownMat,
      Mat_Star: trophyCrownMat,
      Mat_Gem: trophyCrownMat,
    });
    if (trophyClone) {
      const bounds = getTrackModelBounds('trophy_cup');
      if (bounds) {
        const s = 4.0 / Math.max(0.4, bounds.size.y);
        trophyClone.scale.setScalar(s);
        trophyClone.position.set(
          -bounds.center.x * s,
          -bounds.minY * s,
          -bounds.center.z * s
        );
      }
      this.finishTrophy.add(trophyClone);
    } else {
      const cupStem = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.75, 1.5, 16), trophyGoldMat);
      cupStem.position.y = 0.75;
      const cupBowl = new THREE.Mesh(
        new THREE.CylinderGeometry(1.45, 0.65, 1.9, 20),
        trophyGoldMat
      );
      cupBowl.position.y = 2.15;
      const handleL = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.16, 10, 18), trophyGoldMat);
      handleL.position.set(-1.35, 2.25, 0);
      const handleR = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.16, 10, 18), trophyGoldMat);
      handleR.position.set(1.35, 2.25, 0);
      const crownStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), trophyCrownMat);
      crownStar.position.y = 3.55;

      this.finishTrophy.add(cupStem, cupBowl, handleL, handleR, crownStar);
    }
    this.finishTrophy.position.set(0, 2.05, 0);
    this.finishTrophy.traverse((c) => {
      if (c instanceof THREE.Mesh) c.castShadow = true;
    });
    podiumBase.add(this.finishTrophy);

    this.group.add(finishGroup, podiumBase);
  }

  private createBleacherGroup(spectatorCount: number): THREE.Group {
    const g = new THREE.Group();
    const plankMat = new THREE.MeshStandardMaterial({ color: '#1E88E5', roughness: 0.55 });
    const stepMat = new THREE.MeshStandardMaterial({ color: '#FDD835', roughness: 0.45 });

    for (let row = 0; row < 3; row++) {
      const bench = new THREE.Mesh(
        new THREE.BoxGeometry(11, 0.5, 1.4),
        row % 2 === 0 ? plankMat : stepMat
      );
      bench.position.set(0, 0.5 + row * 0.9, -row * 1.45);
      bench.castShadow = false;
      bench.receiveShadow = true;
      g.add(bench);
    }

    for (let i = 0; i < spectatorCount; i++) {
      const row = i % 3;
      const col = Math.floor(i / 3);
      const colColor = BLOB_COLORS[i % BLOB_COLORS.length];
      const blob = this.createNumberblobMesh(colColor, 0.65, true);
      const bx = -3.8 + col * 3.1 + (row % 2) * 0.8;
      const by = 0.8 + row * 0.9;
      const bz = -row * 1.45;
      blob.position.set(bx, by, bz);
      g.add(blob);
      this.spectators.push({
        mesh: blob,
        baseY: by,
        phase: i * 0.85,
        speed: 4.5 + (i % 3) * 0.8,
      });
    }

    return g;
  }

  private applyWindSwayMaterial(mat: THREE.MeshStandardMaterial, amplitude = 0.14): void {
    const windU = this.windUniform;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = windU;
      shader.vertexShader =
        `uniform float uWindTime;\n` +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float instX = 0.0;
          float instZ = 0.0;
          #ifdef USE_INSTANCING
            instX = instanceMatrix[3][0];
            instZ = instanceMatrix[3][2];
          #endif
          float heightFactor = clamp(position.y * 0.5 + 0.35, 0.0, 1.5);
          transformed.x += sin(uWindTime * 1.8 + instX * 0.17 + instZ * 0.13) * heightFactor * ${amplitude.toFixed(3)};
          transformed.z += cos(uWindTime * 1.45 + instZ * 0.19) * heightFactor * ${(amplitude * 0.55).toFixed(3)};`
        );
    };
    mat.customProgramCacheKey = () => `wind_sway_${amplitude.toFixed(3)}`;
  }

  private createSculptedArchPillar(
    targetHeight: number,
    targetDiameter: number,
    primaryMat: THREE.Material,
    accentMat: THREE.Material,
    glowMat: THREE.Material
  ): THREE.Group | null {
    const clone = AssetLibrary.getModelClone('arch_pillar', {
      Mat_Primary: primaryMat,
      Mat_Pillar: primaryMat,
      Mat_Body: primaryMat,
      Mat_Stone: accentMat,
      Mat_Accent: accentMat,
      Mat_Trim: accentMat,
      Mat_Gold: glowMat,
      Mat_Ring: glowMat,
      Mat_Glow: glowMat,
    });
    if (!clone) return null;

    const bounds = getTrackModelBounds('arch_pillar');
    if (bounds) {
      const sx = targetDiameter / Math.max(0.25, bounds.size.x);
      const sy = targetHeight / Math.max(0.5, bounds.size.y);
      const sz = targetDiameter / Math.max(0.25, bounds.size.z);
      clone.scale.set(sx, sy, sz);
      clone.position.set(
        -bounds.center.x * sx,
        -bounds.minY * sy,
        -bounds.center.z * sz
      );
    }
    return clone;
  }

  private createInstancedBatch(
    geom: THREE.BufferGeometry,
    mat: THREE.Material,
    transforms: THREE.Matrix4[],
    colors: THREE.Color[] | null,
    castShadow: boolean,
    receiveShadow: boolean,
    targetParent: THREE.Group = this.group
  ): THREE.InstancedMesh | null {
    if (transforms.length === 0) return null;
    const inst = new THREE.InstancedMesh(geom, mat, transforms.length);
    inst.castShadow = castShadow;
    inst.receiveShadow = receiveShadow;
    for (let i = 0; i < transforms.length; i++) {
      inst.setMatrixAt(i, transforms[i]);
      if (colors) {
        inst.setColorAt(i, colors[i]);
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    if (colors && inst.instanceColor) {
      inst.instanceColor.needsUpdate = true;
    }
    targetParent.add(inst);
    return inst;
  }

  private buildScenicProps(): void {
    const riverS = this.length * 0.3;
    this.riverS = riverS;

    // 1. Batched InstancedMesh Pixar Trees (skipped on Sky Coaster so cloud-puff islands take center stage)
    if (this.courseLayout !== 'coaster') {
      if (!this.treesGroup) {
        this.treesGroup = new THREE.Group();
        this.group.add(this.treesGroup);
      }
      this.buildBatchedTrees(riverS, true);

      // 2. Batched InstancedMesh Roadside Numberland Daisies with vertex-wind sway
      this.buildRoadsideFlowers(riverS);

      // 3. Batched InstancedMesh White Picket Fences curving gracefully along scenic outer bends
      this.buildScenicPicketFences(riverS);
    }

    // 3b. High-visibility Yellow/Black Chevron Turn Sign Boards on outside of bold curves
    this.buildCornerChevrons(riverS);

    // 3c. Biome-Specific Apex Barriers (Switchback GP) or Sunlit Cloud-Puff Islands (Sky Coaster)
    if (this.courseLayout === 'grand-prix') {
      this.buildGrandPrixApexBarriers(riverS);
    } else if (this.courseLayout === 'coaster') {
      this.buildCoasterCloudIslands();
    }

    // 3d. Destructible Trackside Orange-and-White Safety Cones (~28-44 along curve apex shoulders)
    this.buildTracksideCones(riverS);

    // 4. Animated Stylized Shader Water River, Cliffside Waterfall & Wooden Boardwalk Bridge
    this.buildRiverAndBoardwalkBridge(riverS);

    // 5. Four colorful animated Numberland Windmills placed cleanly off the roadside (±28m at 20%, 45%, 70%, 88%)
    const windmillPlacements: Array<{
      frac: number;
      side: -1 | 1;
      towerColor: string;
      accentColor: string;
    }> = [
      { frac: 0.20, side: -1, towerColor: '#FFF8E7', accentColor: '#FF6B6B' },
      { frac: 0.45, side: 1, towerColor: '#E8F7FF', accentColor: '#29B6F6' },
      { frac: 0.70, side: -1, towerColor: '#FFF3E0', accentColor: '#AB47BC' },
      { frac: 0.88, side: 1, towerColor: '#F3FCEB', accentColor: '#FFA726' },
    ];
    for (const wp of windmillPlacements) {
      const s = this.length * wp.frac;
      const sample = this.sampleAt(s);
      let lat = 28;
      const pos = sample.position.clone().addScaledVector(sample.right, wp.side * lat);
      let clr = this.getRoadClearanceXZ(pos.x, pos.z);
      for (let stepIdx = 0; stepIdx < 3 && clr.edgeClearance < 9.0; stepIdx++) {
        lat += 6;
        pos.copy(sample.position).addScaledVector(sample.right, wp.side * lat);
        clr = this.getRoadClearanceXZ(pos.x, pos.z);
      }
      if (clr.edgeClearance < 9.0) continue;
      pos.y += 1.25;
      const mill = this.createWindmill(wp.towerColor, wp.accentColor);
      mill.position.copy(pos);
      mill.rotation.y = wp.side === 1 ? -0.52 : 0.52;
      this.group.add(mill);
      this.addWorldContactShadow(pos, 3.2);
    }

    // 5b. Three festive overhead Pennant Bunting Garlands strung across scenic milestones
    const buntingFractions = [0.16, 0.54, 0.82];
    for (const frac of buntingFractions) {
      const s = this.length * frac;
      const sample = this.sampleAt(s);
      const garland = this.createPennantBuntingGarland();
      this.orientToTrack(garland, sample);
      this.group.add(garland);
    }

    // 6. Rainbow celebration arches over scenic track sections
    const rainbowFractions =
      this.length >= 2400
        ? [0.18, 0.38, 0.72, 0.90]
        : this.length >= 1500
          ? [0.20, 0.42, 0.76]
          : [0.22, 0.75];
    for (const frac of rainbowFractions) {
      const rs = this.length * frac;
      const sample = this.sampleAt(rs);
      const arch = this.createRainbowGateArch();
      this.orientToTrack(arch, sample);
      this.group.add(arch);
    }

    // 7. Mid-track cheering bleachers scaled proportionally to track length
    const midBleacherSpecs =
      this.length >= 2400
        ? [
            { f: 0.20, side: -1 },
            { f: 0.41, side: 1 },
            { f: 0.69, side: -1 },
            { f: 0.89, side: 1 },
          ]
        : this.length >= 1500
          ? [
              { f: 0.24, side: -1 },
              { f: 0.46, side: 1 },
              { f: 0.74, side: -1 },
            ]
          : [
              { f: 0.28, side: -1 },
              { f: 0.72, side: 1 },
            ];
    for (const mb of midBleacherSpecs) {
      const sample = this.sampleAt(this.length * mb.f);
      let lat = this.roadHalfWidth + 6.5;
      const worldPos = sample.position.clone().addScaledVector(sample.right, mb.side * lat);
      let clr = this.getRoadClearanceXZ(worldPos.x, worldPos.z);
      for (let stepIdx = 0; stepIdx < 3 && clr.edgeClearance < 5.5; stepIdx++) {
        lat += 4.5;
        worldPos.copy(sample.position).addScaledVector(sample.right, mb.side * lat);
        clr = this.getRoadClearanceXZ(worldPos.x, worldPos.z);
      }
      if (clr.edgeClearance < 5.5) continue;

      const container = new THREE.Group();
      this.orientToTrack(container, sample);
      const bleacher = this.createBleacherGroup(6);
      bleacher.position.set(mb.side * lat, 0.15, 0);
      bleacher.rotation.y = mb.side === 1 ? -Math.PI * 0.45 : Math.PI * 0.45;
      container.add(bleacher);
      this.group.add(container);
      this.addContactShadow(sample, mb.side * lat, 5.2, 0.15);
    }

    this.buildAliveHeroProps(riverS);
  }

  private buildAliveHeroProps(riverS: number): void {
    if (isSoftwareGpuDetected()) {
      this.hasAliveHeroProps = true;
      return;
    }
    if (!AssetLibrary.getModelScene('hot_air_balloon')) {
      return;
    }
    this.hasAliveHeroProps = true;
    this.animBalloons = [];
    this.animGrandstands = [];
    this.animWaterfallMats = [];

    if (!this.aliveHeroPropsGroup) {
      this.aliveHeroPropsGroup = new THREE.Group();
      this.group.add(this.aliveHeroPropsGroup);
    } else {
      this.aliveHeroPropsGroup.clear();
    }
    const heroGroup = this.aliveHeroPropsGroup;

    // 1. Drifting Hot Air Balloons high in the valley vista across all courses
    const balloonSpecs: Array<{ frac: number; side: -1 | 1; lat: number; alt: number; scale: number }> = [
      { frac: 0.16, side: 1, lat: 42, alt: 22, scale: 2.4 },
      { frac: 0.38, side: -1, lat: 48, alt: 26, scale: 2.8 },
      { frac: 0.62, side: 1, lat: 38, alt: 19, scale: 2.2 },
      { frac: 0.82, side: -1, lat: 52, alt: 25, scale: 2.6 },
    ];
    for (let idx = 0; idx < balloonSpecs.length; idx++) {
      const bs = balloonSpecs[idx];
      const smp = this.sampleAt(this.length * bs.frac);
      const bNode = AssetLibrary.getModelClone('hot_air_balloon', undefined, {
        castShadow: false,
        receiveShadow: true,
      });
      if (!bNode) continue;
      const pos = smp.position
        .clone()
        .addScaledVector(smp.right, bs.side * (this.roadHalfWidth + bs.lat));
      pos.y += bs.alt;
      bNode.position.copy(pos);
      bNode.scale.setScalar(bs.scale);
      bNode.rotation.y = idx * 1.4;
      heroGroup.add(bNode);
      this.animBalloons.push({
        mesh: bNode,
        basePos: pos,
        phase: idx * 1.73,
      });
    }

    // 2. Sculpted Cloud-Anchored Rainbow Arch GLB on classic & coaster routes
    if (this.courseLayout !== 'grand-prix') {
      const archFracs = this.courseLayout === 'coaster' ? [0.30, 0.64] : [0.30];
      for (const frac of archFracs) {
        let sArch = THREE.MathUtils.clamp(this.length * frac, 35, this.length - 35);
        if (this.courseLayout === 'classic' && Math.abs(sArch - riverS) < 16) {
          sArch += 18;
        }
        const smp = this.sampleAt(sArch);
        const arch = AssetLibrary.getModelClone('rainbow_arch_prop', undefined, {
          castShadow: false,
          receiveShadow: true,
        });
        if (!arch) continue;
        const spanScale = Math.max(2.05, (this.roadHalfWidth + 3.2) / 5.6);
        arch.scale.set(spanScale, spanScale * 0.92, spanScale);
        this.orientToTrack(arch, smp);
        arch.position.copy(smp.position);
        arch.position.y -= 0.35;
        heroGroup.add(arch);
      }
    }

    if (this.courseLayout === 'coaster') {
      return;
    }

    // 3. Sculpted Stadium Grandstands with animated cheering stands
    const standSpecs: Array<{ frac: number; side: -1 | 1; lat: number; scale: number }> = [
      { frac: 0.055, side: -1, lat: this.roadHalfWidth + 9.2, scale: 2.4 },
      { frac: 0.48, side: 1, lat: this.roadHalfWidth + 9.6, scale: 2.6 },
      { frac: 0.87, side: -1, lat: this.roadHalfWidth + 9.4, scale: 2.5 },
    ];
    for (let gIdx = 0; gIdx < standSpecs.length; gIdx++) {
      const gs = standSpecs[gIdx];
      const sVal = this.length * gs.frac;
      if (this.courseLayout === 'classic' && Math.abs(sVal - riverS) < 14) {
        continue;
      }
      const smp = this.sampleAt(sVal);
      const gPos = smp.position.clone().addScaledVector(smp.right, gs.side * gs.lat);
      const clr = this.getRoadClearanceXZ(gPos.x, gPos.z);
      if (clr.edgeClearance < 5.5) continue;

      const stand = AssetLibrary.getModelClone('grandstand_crowd', undefined, {
        castShadow: false,
        receiveShadow: true,
      });
      if (!stand) continue;
      stand.position.set(gPos.x, gPos.y - 0.15, gPos.z);
      stand.scale.setScalar(gs.scale);
      stand.lookAt(smp.position.x, stand.position.y, smp.position.z);
      heroGroup.add(stand);
      this.animGrandstands.push({
        mesh: stand,
        baseScaleY: gs.scale,
        phase: gIdx * 1.9,
      });
    }

    // 4. Sculpted Cliffside Waterfalls with pulsing shimmer water & plunge mist
    const wfSpecs =
      this.courseLayout === 'classic'
        ? [
            { s: Math.max(40, riverS - 14), side: 1 as const, lat: this.roadHalfWidth + 20.5, scale: 2.3 },
            { s: this.length * 0.74, side: -1 as const, lat: this.roadHalfWidth + 21.0, scale: 2.5 },
          ]
        : [{ s: this.length * 0.56, side: 1 as const, lat: this.roadHalfWidth + 23.0, scale: 2.4 }];

    const mistGeom = new THREE.SphereGeometry(1.4, 10, 8);
    const mistMat = new THREE.MeshBasicMaterial({
      color: '#E0F7FA',
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    this.extraDisposableGeometries.push(mistGeom);
    this.extraDisposableMaterials.push(mistMat);

    for (let wIdx = 0; wIdx < wfSpecs.length; wIdx++) {
      const ws = wfSpecs[wIdx];
      const smp = this.sampleAt(ws.s);
      const wPos = smp.position.clone().addScaledVector(smp.right, ws.side * ws.lat);
      if (this.getRoadClearanceXZ(wPos.x, wPos.z).edgeClearance < 9.0) {
        continue;
      }
      const waterMat = new THREE.MeshStandardMaterial({
        color: '#38BDF8',
        roughness: 0.08,
        metalness: 0.06,
        emissive: '#7DD3FC',
        emissiveIntensity: 0.52,
      });
      const wf = AssetLibrary.getModelClone(
        'waterfall_cliff',
        { Mat_Water: waterMat },
        { castShadow: false, receiveShadow: true }
      );
      if (!wf) {
        waterMat.dispose();
        continue;
      }
      this.extraDisposableMaterials.push(waterMat);
      wf.position.set(wPos.x, wPos.y - 0.45, wPos.z);
      wf.scale.setScalar(ws.scale);
      wf.lookAt(smp.position.x, wf.position.y, smp.position.z);
      wf.traverse((obj) => {
        if (
          obj instanceof THREE.Mesh &&
          (obj.name.includes('Water') || obj.name.includes('Splash') || obj.name.includes('Chute'))
        ) {
          obj.material = waterMat;
        }
      });
      heroGroup.add(wf);
      this.animWaterfallMats.push({ mat: waterMat, phase: wIdx * 2.1 });

      const fwd = new THREE.Vector3(smp.position.x - wf.position.x, 0, smp.position.z - wf.position.z).normalize();
      for (let m = 0; m < 2; m++) {
        const mist = new THREE.Mesh(mistGeom, mistMat);
        mist.position
          .copy(wf.position)
          .addScaledVector(fwd, 2.5 * ws.scale)
          .addScaledVector(smp.right, (m === 0 ? -1.4 : 1.4) * ws.scale);
        mist.position.y += 1.0;
        mist.scale.set(1.2, 0.72, 1.2);
        mist.userData.skipAO = true;
        heroGroup.add(mist);
        this.waterfallMistSpheres.push({
          mesh: mist,
          baseScale: m === 0 ? 1.1 : 0.9,
          phase: wIdx * 2.4 + m * 1.6,
        });
      }
    }
  }

  private buildBatchedTrees(riverS: number, registerContactShadows = false): void {
    const treeStartS = 30;
    const treeEndS = this.length - 54;
    const treeSpan = Math.max(100, treeEndS - treeStartS);
    const lengthFactor = THREE.MathUtils.clamp((this.length - 1150) / (2850 - 1150), 0, 1);
    const treeRowCount = Math.round(THREE.MathUtils.lerp(23, 33, lengthFactor));
    const treeStep = treeSpan / Math.max(1, treeRowCount - 1);

    const oakTrunkGeom = AssetLibrary.getExtractedSubGeometry('tree_oak', 'Trunk');
    const oakCanopyGeom = AssetLibrary.getExtractedSubGeometry('tree_oak', 'Canopy');
    const pineTrunkGeom = AssetLibrary.getExtractedSubGeometry('tree_pine', 'Trunk');
    const pineCanopyGeom = AssetLibrary.getExtractedSubGeometry('tree_pine', 'Canopy');
    const useSculptedTrees = Boolean(
      oakTrunkGeom && oakCanopyGeom && pineTrunkGeom && pineCanopyGeom
    );
    this.hasSculptedTrees = useSculptedTrees;

    const targetGroup = this.treesGroup ?? this.group;

    const oakMatrices: THREE.Matrix4[] = [];
    const oakCanopyColors: THREE.Color[] = [];
    const pineMatrices: THREE.Matrix4[] = [];
    const pineCanopyColors: THREE.Color[] = [];

    const trunkMatrices: THREE.Matrix4[] = [];
    const canopyMatrices: THREE.Matrix4[] = [];
    const canopyColors: THREE.Color[] = [];

    const parentObj = new THREE.Object3D();
    const childObj = new THREE.Object3D();
    const m4 = new THREE.Matrix4();

    const pineDeep = new THREE.Color('#2E8B3E');
    const pineSunny = new THREE.Color('#48B849');
    const pineHi = new THREE.Color('#6FD956');
    const warmYellow = new THREE.Color('#FFF59D');
    const deepGreen = new THREE.Color('#2E7D32');

    const lollipopPuffs = [
      { x: 0.05, y: 4.55, z: 0, r: 1.65, tone: 'main' as const },
      { x: -1.15, y: 4.25, z: 0.45, r: 1.15, tone: 'shade' as const },
      { x: 1.2, y: 4.3, z: -0.35, r: 1.18, tone: 'main' as const },
      { x: 0.2, y: 4.35, z: 1.1, r: 1.08, tone: 'hi' as const },
      { x: -0.25, y: 4.3, z: -1.05, r: 1.05, tone: 'shade' as const },
      { x: 0.15, y: 5.7, z: 0.15, r: 1.12, tone: 'hi' as const },
    ];

    const pinePuffs = [
      { x: 0, y: 3.1, z: 0, r: 1.75, sx: 1.12, sy: 0.88, col: pineDeep },
      { x: -1.15, y: 2.9, z: 0.55, r: 1.25, sx: 1, sy: 0.92, col: pineSunny },
      { x: 1.15, y: 2.95, z: -0.45, r: 1.28, sx: 1, sy: 0.92, col: pineDeep },
      { x: 0.35, y: 3.15, z: 1.1, r: 1.18, sx: 1, sy: 0.9, col: pineSunny },
      { x: -0.35, y: 3.2, z: -1.05, r: 1.15, sx: 1, sy: 0.9, col: pineSunny },
      { x: -0.55, y: 4.35, z: 0.35, r: 1.22, sx: 1, sy: 0.95, col: pineSunny },
      { x: 0.62, y: 4.4, z: -0.25, r: 1.18, sx: 1, sy: 0.95, col: pineHi },
      { x: 0, y: 5.35, z: 0.05, r: 1.05, sx: 1, sy: 1.04, col: pineHi },
    ];

    for (let i = 0; i < treeRowCount; i++) {
      for (const side of [-1, 1]) {
        const s = treeStartS + i * treeStep + (side > 0 ? treeStep * 0.42 : 0);
        if (s >= treeEndS) continue;
        if (Math.abs(s - riverS) < 22) continue;

        const sample = this.sampleAt(s);
        const dist = this.roadHalfWidth + 6.5 + ((Math.round(s) * 7 + (side > 0 ? 13 : 3)) % 14);
        const pos = sample.position.clone().addScaledVector(sample.right, side * dist);
        if (this.getRoadClearanceXZ(pos.x, pos.z).edgeClearance < 5.5) continue;
        pos.y += (dist - this.roadHalfWidth) * 0.08;

        const isLollipop = (i + (side > 0 ? 1 : 0)) % 2 === 0;
        const scale = isLollipop ? 1.0 : 0.92 + (i % 5) * 0.14;
        const rotY = isLollipop
          ? (s * 0.37 + side) % (Math.PI * 2)
          : (s * 0.51 + side * 1.3) % (Math.PI * 2);

        parentObj.position.copy(pos);
        parentObj.rotation.set(0, rotY, 0);
        parentObj.scale.setScalar(scale);
        parentObj.updateMatrix();

        if (registerContactShadows) {
          this.addWorldContactShadow(pos, 2.3 * scale);
        }

        if (useSculptedTrees) {
          if (isLollipop) {
            oakMatrices.push(parentObj.matrix.clone());
            const colorIdx = (i + (side > 0 ? 2 : 0)) % BLOB_COLORS.length;
            const baseCol =
              this.courseLayout === 'grand-prix'
                ? new THREE.Color(['#E69F45', '#D97724', '#F2C14E', '#A3B146'][i % 4])
                : new THREE.Color(BLOB_COLORS[colorIdx]).lerp(warmYellow, 0.12);
            oakCanopyColors.push(baseCol);
          } else {
            pineMatrices.push(parentObj.matrix.clone());
            const pCol =
              this.courseLayout === 'grand-prix'
                ? new THREE.Color(i % 2 === 0 ? '#9EB25D' : '#C98A3A')
                : i % 3 === 0
                  ? pineDeep
                  : i % 3 === 1
                    ? pineSunny
                    : pineHi;
            pineCanopyColors.push(pCol.clone());
          }
          continue;
        }

        if (isLollipop) {
          childObj.position.set(0, 1.0, 0);
          childObj.rotation.set(0, 0, -0.07);
          childObj.scale.set(0.46, 2.0, 0.46);
          childObj.updateMatrix();
          trunkMatrices.push(m4.multiplyMatrices(parentObj.matrix, childObj.matrix).clone());

          childObj.position.set(0.11, 2.85, 0);
          childObj.rotation.set(0, 0, 0.08);
          childObj.scale.set(0.31, 2.0, 0.31);
          childObj.updateMatrix();
          trunkMatrices.push(m4.multiplyMatrices(parentObj.matrix, childObj.matrix).clone());

          const colorIdx = (i + (side > 0 ? 2 : 0)) % BLOB_COLORS.length;
          const baseCol = new THREE.Color(BLOB_COLORS[colorIdx]);
          const hiCol = baseCol.clone().lerp(warmYellow, 0.28);
          const shadeCol = baseCol.clone().lerp(deepGreen, 0.24);

          for (const p of lollipopPuffs) {
            childObj.position.set(p.x, p.y, p.z);
            childObj.rotation.set(0, 0, 0);
            childObj.scale.setScalar(p.r);
            childObj.updateMatrix();
            canopyMatrices.push(m4.multiplyMatrices(parentObj.matrix, childObj.matrix).clone());
            canopyColors.push(
              p.tone === 'hi' ? hiCol.clone() : p.tone === 'shade' ? shadeCol.clone() : baseCol.clone()
            );
          }
        } else {
          childObj.position.set(0, 0.75, 0);
          childObj.rotation.set(0, 0, 0.06);
          childObj.scale.set(0.5, 1.5, 0.5);
          childObj.updateMatrix();
          trunkMatrices.push(m4.multiplyMatrices(parentObj.matrix, childObj.matrix).clone());

          childObj.position.set(-0.08, 2.0, 0.04);
          childObj.rotation.set(0, 0, -0.07);
          childObj.scale.set(0.32, 1.4, 0.32);
          childObj.updateMatrix();
          trunkMatrices.push(m4.multiplyMatrices(parentObj.matrix, childObj.matrix).clone());

          for (const p of pinePuffs) {
            childObj.position.set(p.x, p.y, p.z);
            childObj.rotation.set(0, 0, 0);
            childObj.scale.set(p.r * p.sx, p.r * p.sy, p.r * p.sx);
            childObj.updateMatrix();
            canopyMatrices.push(m4.multiplyMatrices(parentObj.matrix, childObj.matrix).clone());
            canopyColors.push(p.col.clone());
          }
        }
      }
    }

    const trunkMat = new THREE.MeshStandardMaterial({
      color: '#84563C',
      roughness: 0.72,
      metalness: 0.0,
      envMapIntensity: 0.45,
    });

    if (useSculptedTrees && oakTrunkGeom && oakCanopyGeom && pineTrunkGeom && pineCanopyGeom) {
      const oakCanopyMat = new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        roughness: 0.56,
        metalness: 0.0,
        envMapIntensity: 0.45,
      });
      this.applyWindSwayMaterial(oakCanopyMat, 0.14);

      const pineCanopyMat = new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        roughness: 0.6,
        metalness: 0.0,
        envMapIntensity: 0.45,
      });
      this.applyWindSwayMaterial(pineCanopyMat, 0.12);

      this.createInstancedBatch(oakTrunkGeom, trunkMat, oakMatrices, null, false, false, targetGroup);
      this.createInstancedBatch(
        oakCanopyGeom,
        oakCanopyMat,
        oakMatrices,
        oakCanopyColors,
        false,
        true,
        targetGroup
      );
      this.createInstancedBatch(pineTrunkGeom, trunkMat, pineMatrices, null, false, false, targetGroup);
      this.createInstancedBatch(
        pineCanopyGeom,
        pineCanopyMat,
        pineMatrices,
        pineCanopyColors,
        false,
        true,
        targetGroup
      );
      return;
    }

    const trunkGeom = new THREE.CylinderGeometry(0.8, 1.15, 1.0, 10);
    this.createInstancedBatch(trunkGeom, trunkMat, trunkMatrices, null, false, false, targetGroup);

    const canopyGeom = new THREE.SphereGeometry(1.0, 10, 8);
    const canopyMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      roughness: 0.58,
      metalness: 0.0,
      envMapIntensity: 0.45,
    });
    this.applyWindSwayMaterial(canopyMat, 0.14);
    this.createInstancedBatch(
      canopyGeom,
      canopyMat,
      canopyMatrices,
      canopyColors,
      false,
      true,
      targetGroup
    );
  }

  private buildRoadsideFlowers(riverS: number): void {
    const centerPalette = ['#FFD54F', '#FF80AB', '#FFB74D', '#F06292'];
    const flowerStartS = 28;
    const flowerEndS = this.length - 58;
    const lengthFactor = THREE.MathUtils.clamp((this.length - 1150) / (2850 - 1150), 0, 1);
    const clusterCount = Math.round(THREE.MathUtils.lerp(21, 31, lengthFactor));
    const flowerStep = Math.max(18, (flowerEndS - flowerStartS) / Math.max(1, clusterCount - 1));

    const stemMatrices: THREE.Matrix4[] = [];
    const centerMatrices: THREE.Matrix4[] = [];
    const centerColors: THREE.Color[] = [];
    const petalMatrices: THREE.Matrix4[] = [];

    const flowerObj = new THREE.Object3D();
    const headObj = new THREE.Object3D();
    const partObj = new THREE.Object3D();
    const headWorld = new THREE.Matrix4();
    const m4 = new THREE.Matrix4();

    for (let i = 0; i < clusterCount; i++) {
      const s = flowerStartS + i * flowerStep;
      if (Math.abs(s - riverS) < 18) continue;

      const side: -1 | 1 = i % 2 === 0 ? -1 : 1;
      const sample = this.sampleAt(s);
      const baseLat = this.roadHalfWidth + 2.2 + ((i * 3 + (side > 0 ? 5 : 1)) % 3) * 0.75;
      const clusterSize = i % 3 === 0 ? 2 : 1;

      for (let c = 0; c < clusterSize; c++) {
        const sOffset = c === 0 ? 0 : 2.3;
        const localSample = c === 0 ? sample : this.sampleAt(s + sOffset);
        const lat = baseLat + c * 0.65;
        const pos = localSample.position
          .clone()
          .addScaledVector(localSample.right, side * lat);
        if (this.getRoadClearanceXZ(pos.x, pos.z).edgeClearance < 2.2) continue;
        pos.y -= 0.05;

        const scale = 0.85 + ((i + c) % 3) * 0.14;
        const yaw = Math.atan2(localSample.right.x * -side, localSample.right.z * -side);

        flowerObj.position.copy(pos);
        flowerObj.rotation.set(0, yaw, 0);
        flowerObj.scale.setScalar(scale);
        flowerObj.updateMatrix();

        // Stem + 2 leaves
        partObj.position.set(0, 0.67, 0);
        partObj.rotation.set(0, 0, 0);
        partObj.scale.set(0.1, 1.35, 0.1);
        partObj.updateMatrix();
        stemMatrices.push(m4.multiplyMatrices(flowerObj.matrix, partObj.matrix).clone());

        for (const lSide of [-1, 1]) {
          partObj.position.set(lSide * 0.24, 0.45 + (lSide > 0 ? 0.12 : 0), 0);
          partObj.rotation.set(0, 0, lSide * 0.45);
          partObj.scale.set(0.36, 0.09, 0.18);
          partObj.updateMatrix();
          stemMatrices.push(m4.multiplyMatrices(flowerObj.matrix, partObj.matrix).clone());
        }

        // Tilted flower head
        headObj.position.set(0, 1.38, 0.06);
        headObj.rotation.set(0.35, 0, 0);
        headObj.scale.setScalar(1);
        headObj.updateMatrix();
        headWorld.multiplyMatrices(flowerObj.matrix, headObj.matrix);

        const centerColorHex = centerPalette[(i + c + (side > 0 ? 1 : 0)) % centerPalette.length];
        partObj.position.set(0, 0, 0);
        partObj.rotation.set(0, 0, 0);
        partObj.scale.set(0.27, 0.27, 0.15);
        partObj.updateMatrix();
        centerMatrices.push(m4.multiplyMatrices(headWorld, partObj.matrix).clone());
        centerColors.push(new THREE.Color(centerColorHex));

        const petalCount = 7;
        for (let p = 0; p < petalCount; p++) {
          const angle = (p / petalCount) * Math.PI * 2;
          partObj.position.set(Math.cos(angle) * 0.4, Math.sin(angle) * 0.4, -0.04);
          partObj.rotation.set(0, 0, angle - Math.PI / 2);
          partObj.scale.set(0.18, 0.31, 0.09);
          partObj.updateMatrix();
          petalMatrices.push(m4.multiplyMatrices(headWorld, partObj.matrix).clone());
        }
      }
    }

    const stemGeom = new THREE.CylinderGeometry(0.85, 1.15, 1.0, 8);
    const stemMat = new THREE.MeshStandardMaterial({
      color: '#43A047',
      roughness: 0.65,
      metalness: 0.0,
      envMapIntensity: 0.45,
    });
    this.applyWindSwayMaterial(stemMat, 0.09);
    this.createInstancedBatch(stemGeom, stemMat, stemMatrices, null, false, false);

    const sphereGeom = new THREE.SphereGeometry(1.0, 8, 6);
    const centerMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      roughness: 0.55,
      metalness: 0.0,
      envMapIntensity: 0.45,
    });
    this.applyWindSwayMaterial(centerMat, 0.14);
    this.createInstancedBatch(sphereGeom, centerMat, centerMatrices, centerColors, false, false);

    const petalMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      roughness: 0.55,
      metalness: 0.0,
      envMapIntensity: 0.45,
    });
    this.applyWindSwayMaterial(petalMat, 0.14);
    this.createInstancedBatch(sphereGeom, petalMat, petalMatrices, null, false, false);
  }

  private buildScenicPicketFences(riverS: number): void {
    const whitePaint = new THREE.MeshStandardMaterial({
      color: '#FFFDF7',
      roughness: 0.56,
      metalness: 0.0,
      envMapIntensity: 0.45,
    });
    const capGold = new THREE.MeshStandardMaterial({
      color: '#FFE082',
      roughness: 0.55,
      metalness: 0.0,
      envMapIntensity: 0.45,
    });

    // Place 4–6 curved white toy-box picket fence runs along scenic outer bends
    const fenceSections: Array<{ startS: number; endS: number; side: -1 | 1 }> = [];
    const spanLen = 44;
    const targetRuns = this.length >= 2400 ? 6 : this.length >= 1500 ? 5 : 4;
    const minS = 55;
    const maxS = this.length - 140;
    const usableSpan = Math.max(spanLen, maxS - minS);

    for (let i = 0; i < targetRuns; i++) {
      const t = i / (targetRuns - 1);
      let s = minS + t * usableSpan;
      if (Math.abs(s + spanLen * 0.5 - riverS) < 34) {
        s = s + spanLen * 0.5 < riverS ? riverS - spanLen - 18 : riverS + 26;
      }
      if (s < 35 || s + spanLen > this.length - 60) continue;

      const side: -1 | 1 = this.sampleAt(s).tangent.x >= 0 ? -1 : 1;
      fenceSections.push({ startS: s, endS: s + spanLen, side });
    }

    const postStep = 2.6;
    const whiteBoxMatrices: THREE.Matrix4[] = [];
    const tipMatrices: THREE.Matrix4[] = [];
    const finialMatrices: THREE.Matrix4[] = [];

    const dummy = new THREE.Object3D();

    for (const sec of fenceSections) {
      const latDist = this.roadHalfWidth + 3.0;
      const pts: THREE.Vector3[] = [];

      for (let s = sec.startS; s <= sec.endS; s += postStep) {
        const smp = this.sampleAt(s);
        const pos = smp.position.clone().addScaledVector(smp.right, sec.side * latDist);
        if (this.getRoadClearanceXZ(pos.x, pos.z).edgeClearance < 2.6) continue;
        pos.y += 0.02;
        pts.push(pos);

        const yaw = Math.atan2(smp.tangent.x, smp.tangent.z);
        const isAnchorPost = Math.round((s - sec.startS) / postStep) % 3 === 0;

        if (isAnchorPost) {
          dummy.position.set(pos.x, pos.y + 0.78, pos.z);
          dummy.rotation.set(0, yaw, 0);
          dummy.scale.set(0.42, 1.56, 0.42);
          dummy.updateMatrix();
          whiteBoxMatrices.push(dummy.matrix.clone());

          dummy.position.set(pos.x, pos.y + 1.66, pos.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(0.24);
          dummy.updateMatrix();
          finialMatrices.push(dummy.matrix.clone());
        } else {
          dummy.position.set(pos.x, pos.y + 0.66, pos.z);
          dummy.rotation.set(0, yaw + Math.PI / 2, 0);
          dummy.scale.set(0.32, 1.32, 0.14);
          dummy.updateMatrix();
          whiteBoxMatrices.push(dummy.matrix.clone());

          dummy.position.set(pos.x, pos.y + 1.48, pos.z);
          dummy.rotation.set(0, yaw + Math.PI / 4, 0);
          dummy.scale.set(0.22, 0.32, 0.22);
          dummy.updateMatrix();
          tipMatrices.push(dummy.matrix.clone());
        }
      }

      // Curved upper & lower horizontal fence rails connecting consecutive posts
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dz = b.z - a.z;
        const segLen = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (segLen > postStep * 1.9) continue;
        const midX = (a.x + b.x) * 0.5;
        const midY = (a.y + b.y) * 0.5;
        const midZ = (a.z + b.z) * 0.5;
        if (this.getRoadClearanceXZ(midX, midZ).edgeClearance < 2.6) continue;
        const yaw = Math.atan2(dx, dz);
        const pitch = -Math.atan2(dy, Math.sqrt(dx * dx + dz * dz));

        for (const railY of [0.46, 1.02]) {
          dummy.rotation.order = 'YXZ';
          dummy.position.set(midX, midY + railY, midZ);
          dummy.rotation.set(pitch, yaw, 0);
          dummy.scale.set(0.14, 0.18, segLen + 0.08);
          dummy.updateMatrix();
          whiteBoxMatrices.push(dummy.matrix.clone());
        }
        dummy.rotation.order = 'XYZ';
      }
    }

    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    const tipCone = new THREE.ConeGeometry(1, 1, 4);
    const finialSphere = new THREE.SphereGeometry(1, 8, 6);

    this.createInstancedBatch(unitBox, whitePaint, whiteBoxMatrices, null, false, true);
    this.createInstancedBatch(tipCone, whitePaint, tipMatrices, null, false, false);
    this.createInstancedBatch(finialSphere, capGold, finialMatrices, null, false, false);
  }

  private buildCornerChevrons(riverS = this.length * 0.3): void {
    const postMatrices: THREE.Matrix4[] = [];
    const backMatrices: THREE.Matrix4[] = [];
    const faceMatrices: THREE.Matrix4[] = [];

    const signAnchor = new THREE.Object3D();
    const partObj = new THREE.Object3D();
    const m4 = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const lookBack = new THREE.Vector3();

    const maxS = this.length - 95;
    for (let s = 88; s <= maxS; s += 18) {
      if (Math.abs(s - riverS) < 24) continue;
      const ddx = this.getCurvatureAt(s);
      if (Math.abs(ddx) <= 0.0028) continue;

      // ddx > 0 curves toward +X (driver's left), so outside edge is +right (+1)
      const outerSide: -1 | 1 = ddx > 0 ? 1 : -1;
      const sample = this.sampleAt(s);
      pos.copy(sample.position).addScaledVector(sample.right, outerSide * (this.roadHalfWidth + 2.4));

      if (this.getRoadClearanceXZ(pos.x, pos.z).edgeClearance < 1.8) continue;

      signAnchor.position.copy(pos);
      signAnchor.up.copy(sample.up);
      lookBack.copy(pos).sub(sample.tangent);
      signAnchor.lookAt(lookBack);
      signAnchor.updateMatrix();

      // Metal post
      partObj.position.set(0, 1.35, -0.06);
      partObj.rotation.set(0, 0, 0);
      partObj.scale.set(1, 1, 1);
      partObj.updateMatrix();
      postMatrices.push(m4.multiplyMatrices(signAnchor.matrix, partObj.matrix).clone());

      // Dark backing board
      partObj.position.set(0, 2.35, -0.02);
      partObj.rotation.set(0, 0, 0);
      partObj.scale.set(1, 1, 1);
      partObj.updateMatrix();
      backMatrices.push(m4.multiplyMatrices(signAnchor.matrix, partObj.matrix).clone());

      // Yellow/Black chevron face (texture arrows point LEFT; rotate Z PI to point RIGHT)
      partObj.position.set(0, 2.35, 0.055);
      partObj.rotation.set(0, 0, outerSide === 1 ? 0 : Math.PI);
      partObj.scale.set(1, 1, 1);
      partObj.updateMatrix();
      faceMatrices.push(m4.multiplyMatrices(signAnchor.matrix, partObj.matrix).clone());

      this.addWorldContactShadow(pos, 0.75);
    }

    if (faceMatrices.length === 0) return;

    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 192;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(0, 0, 256, 192);
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 14;
      ctx.strokeRect(7, 7, 242, 178);

      // Two bold left-pointing black chevrons
      ctx.fillStyle = '#111827';
      for (const offsetX of [108, 194]) {
        ctx.beginPath();
        ctx.moveTo(offsetX, 30);
        ctx.lineTo(offsetX - 42, 30);
        ctx.lineTo(offsetX - 88, 96);
        ctx.lineTo(offsetX - 42, 162);
        ctx.lineTo(offsetX, 162);
        ctx.lineTo(offsetX - 46, 96);
        ctx.closePath();
        ctx.fill();
      }
    }
    const chevronTex = new THREE.CanvasTexture(canvas);
    chevronTex.colorSpace = THREE.SRGBColorSpace;
    chevronTex.anisotropy = 4;
    chevronTex.needsUpdate = true;

    const postGeom = new THREE.CylinderGeometry(0.11, 0.14, 2.7, 8);
    const postMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.45,
      metalness: 0.55,
    });
    this.createInstancedBatch(postGeom, postMat, postMatrices, null, false, false);

    const backGeom = new THREE.BoxGeometry(2.3, 1.72, 0.1);
    const backMat = new THREE.MeshStandardMaterial({
      color: '#1E293B',
      roughness: 0.5,
      metalness: 0.25,
    });
    this.createInstancedBatch(backGeom, backMat, backMatrices, null, false, false);

    const faceGeom = new THREE.PlaneGeometry(2.14, 1.56);
    const faceMat = new THREE.MeshStandardMaterial({
      map: chevronTex,
      emissive: '#FACC15',
      emissiveMap: chevronTex,
      emissiveIntensity: 0.28,
      roughness: 0.35,
    });
    this.createInstancedBatch(faceGeom, faceMat, faceMatrices, null, false, false);
  }

  private buildRiverAndBoardwalkBridge(s: number): void {
    const sample = this.sampleAt(s);
    const bridgeGroup = new THREE.Group();
    this.orientToTrack(bridgeGroup, sample);

    // 1. Animated Stylized Shader River Water (caustics, shoreline & bridge-piling foam, Fresnel sky glint)
    const waterShaderMat = new THREE.ShaderMaterial({
      uniforms: {
        uDeepColor: { value: new THREE.Color('#0288D1') },
        uShallowColor: { value: new THREE.Color('#26C6DA') },
        uFoamColor: { value: new THREE.Color('#E8FBFF') },
        uTime: { value: 0 },
        uPilingOffset: { value: this.roadHalfWidth + 0.9 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        uniform float uTime;
        void main() {
          vUv = uv;
          vec3 pos = position;
          float wave = sin(uv.x * 38.0 + uTime * 2.2) * 0.045 + cos(uv.y * 14.0 - uTime * 1.7) * 0.035;
          pos.z += wave;
          vec4 wp = modelMatrix * vec4(pos, 1.0);
          vWorldPos = wp.xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uDeepColor;
        uniform vec3 uShallowColor;
        uniform vec3 uFoamColor;
        uniform float uTime;
        uniform float uPilingOffset;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;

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
          vec2 flowA = vec2(vUv.x * 16.0 - uTime * 0.55, vUv.y * 4.5 + sin(vUv.x * 10.0 + uTime) * 0.12);
          vec2 flowB = vec2(vUv.x * 12.0 - uTime * 0.34, vUv.y * 6.0 - uTime * 0.18);
          float nA = noise(flowA);
          float nB = noise(flowB);
          float caustic = smoothstep(0.56, 0.86, nA * 0.58 + nB * 0.52);

          // Shallow bank gradient along vUv.y (0 and 1 are banks)
          float bankDist = min(vUv.y, 1.0 - vUv.y);
          float shallowMix = 1.0 - smoothstep(0.0, 0.36, bankDist);
          vec3 col = mix(uDeepColor, uShallowColor, clamp(shallowMix * 0.72 + nA * 0.28, 0.0, 1.0));
          col = mix(col, uFoamColor, caustic * 0.44);

          // Animated shoreline foam bands
          float shoreWave = sin(vUv.x * 48.0 - uTime * 2.6 + nB * 4.0) * 0.015;
          float shoreFoam = 1.0 - smoothstep(0.018, 0.075, bankDist + shoreWave);
          col = mix(col, uFoamColor, shoreFoam * 0.85);

          // Bridge piling foam rings near center span (u in ~0.41..0.59)
          float centerX = abs(vUv.x - 0.5) * 160.0;
          float pilingX = abs(centerX - uPilingOffset);
          float pilingZ = min(abs(abs(vUv.y - 0.5) * 22.0 - 3.2), abs(abs(vUv.y - 0.5) * 22.0 - 9.5));
          float pilingDist = length(vec2(pilingX, pilingZ));
          float pilingFoam = (1.0 - smoothstep(0.45, 1.45, pilingDist - sin(uTime * 3.5 + pilingDist * 4.0) * 0.12));
          col = mix(col, uFoamColor, pilingFoam * 0.78);

          // Sky Fresnel glint
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float fresnel = pow(1.0 - max(dot(viewDir, normalize(vWorldNormal)), 0.0), 3.0);
          col += vec3(0.32, 0.62, 0.78) * fresnel * 0.55;

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.waterShaderMat = waterShaderMat;

    const riverWidth = 22;
    const riverSpan = 160;
    const riverMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(riverSpan, riverWidth, 48, 12),
      waterShaderMat
    );
    riverMesh.rotation.x = -Math.PI / 2;
    riverMesh.position.set(0, -1.65, 0);
    bridgeGroup.add(riverMesh);

    // Sandy pebble riverbanks framing both edges of the stream
    const bankMat = new THREE.MeshStandardMaterial({ color: '#E6C288', roughness: 0.85 });
    for (const bankSide of [-1, 1]) {
      const bank = new THREE.Mesh(new THREE.BoxGeometry(riverSpan, 1.35, 3.2), bankMat);
      bank.position.set(0, -1.6, bankSide * (riverWidth * 0.5 + 1.1));
      bank.receiveShadow = true;
      bridgeGroup.add(bank);
    }

    // Cliffside Waterfall on the left cliffside beside the river bridge
    const waterfallGroup = new THREE.Group();
    waterfallGroup.position.set(-(this.roadHalfWidth + 24), -1.6, 0);

    const cliffColor =
      this.courseLayout === 'grand-prix'
        ? '#C46A41'
        : this.courseLayout === 'coaster'
          ? '#CBD5E1'
          : '#78909C';
    const cliffMat = new THREE.MeshStandardMaterial({
      color: cliffColor,
      roughness: 0.84,
      flatShading: true,
    });
    this.cliffMaterials.push(cliffMat);
    const cliffMain = new THREE.Mesh(new THREE.DodecahedronGeometry(9.5, 1), cliffMat);
    cliffMain.scale.set(1.15, 1.6, 1.3);
    cliffMain.position.set(-4.2, 8.5, 0);
    cliffMain.castShadow = true;
    cliffMain.receiveShadow = true;
    waterfallGroup.add(cliffMain);

    const cliffCap = new THREE.Mesh(new THREE.DodecahedronGeometry(6.2, 1), cliffMat);
    cliffCap.scale.set(1.3, 0.7, 1.25);
    cliffCap.position.set(-3.5, 16.5, 0.6);
    waterfallGroup.add(cliffCap);

    // Curved ribbon mesh for cascading waterfall
    const fallCols = 8;
    const fallRows = 14;
    const fallGeom = new THREE.PlaneGeometry(5.6, 17.5, fallCols, fallRows);
    const fallPos = fallGeom.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < fallPos.count; i++) {
      const y = fallPos.getY(i); // -8.75..+8.75
      const t = (8.75 - y) / 17.5; // 0 at top, 1 at plunge pool
      const curveZ = Math.pow(t, 1.45) * 3.8;
      fallPos.setZ(i, curveZ);
    }
    fallGeom.computeVertexNormals();

    const waterfallShaderMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uWaterColor: { value: new THREE.Color('#29B6F6') },
        uFoamColor: { value: new THREE.Color('#E8FBFF') },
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
        uniform vec3 uWaterColor;
        uniform vec3 uFoamColor;
        varying vec2 vUv;
        void main() {
          float streakA = sin(vUv.x * 26.0) * 0.5 + 0.5;
          float streakB = sin(vUv.x * 42.0 + 1.4) * 0.5 + 0.5;
          float scroll = sin((vUv.y * 12.0 + uTime * 3.8) + streakA * 1.6) * 0.5 + 0.5;
          float foam = smoothstep(0.42, 0.88, streakA * 0.48 + streakB * 0.32 + scroll * 0.5);
          // Extra crest & plunge pool foam
          foam = max(foam, smoothstep(0.82, 1.0, vUv.y));
          foam = max(foam, 1.0 - smoothstep(0.0, 0.22, vUv.y));
          vec3 col = mix(uWaterColor, uFoamColor, foam);
          gl_FragColor = vec4(col, 0.92);
        }
      `,
    });
    this.waterfallShaderMat = waterfallShaderMat;

    const fallRibbon = new THREE.Mesh(fallGeom, waterfallShaderMat);
    fallRibbon.position.set(1.2, 8.6, 0);
    fallRibbon.rotation.y = Math.PI / 2;
    waterfallGroup.add(fallRibbon);

    // 2 pulsing mist cloud spheres at the plunge pool
    const mistMat = new THREE.MeshStandardMaterial({
      color: '#F4FCFF',
      emissive: '#B2EBF2',
      emissiveIntensity: 0.25,
      transparent: true,
      opacity: 0.72,
      roughness: 0.9,
    });
    const mistGeom = new THREE.SphereGeometry(2.1, 12, 10);
    for (let m = 0; m < 2; m++) {
      const mist = new THREE.Mesh(mistGeom, mistMat);
      mist.position.set(4.5, 0.45, m === 0 ? -1.4 : 1.5);
      mist.scale.set(1.35, 0.75, 1.35);
      waterfallGroup.add(mist);
      this.waterfallMistSpheres.push({
        mesh: mist,
        baseScale: m === 0 ? 1.15 : 0.95,
        phase: m * 1.9,
      });
    }
    bridgeGroup.add(waterfallGroup);

    // 2. Wooden Boardwalk Bridge Deck Edge Beams, Railings & Festive Red/White Flags
    const woodMat = new THREE.MeshStandardMaterial({ color: '#A96B31', roughness: 0.62 });
    const darkWoodMat = new THREE.MeshStandardMaterial({ color: '#6D421B', roughness: 0.72 });
    this.woodMaterials.push(woodMat, darkWoodMat);
    const redFlagMat = new THREE.MeshStandardMaterial({
      color: '#E53935',
      roughness: 0.35,
      side: THREE.DoubleSide,
    });
    const whiteFlagMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      roughness: 0.35,
      side: THREE.DoubleSide,
    });
    const goldCapMat = new THREE.MeshStandardMaterial({
      color: '#FFD54F',
      roughness: 0.25,
      metalness: 0.35,
    });

    const bridgeLength = 26;
    const railX = this.roadHalfWidth + 1.35;

    // Crosswise boardwalk wooden deck planks slightly proud along the outer shoulders (instanced)
    const plankCount = 18;
    const plankGeom = new THREE.BoxGeometry(1.9, 0.22, 1.15);
    const lightPlankMatrices: THREE.Matrix4[] = [];
    const darkPlankMatrices: THREE.Matrix4[] = [];
    const bridgeDummy = new THREE.Object3D();

    for (let i = 0; i < plankCount; i++) {
      const pz = THREE.MathUtils.lerp(-bridgeLength * 0.5, bridgeLength * 0.5, i / (plankCount - 1));
      for (const side of [-1, 1]) {
        bridgeDummy.position.set(side * (this.roadHalfWidth + 0.65), 0.04, pz);
        bridgeDummy.rotation.set(0, 0, 0);
        bridgeDummy.scale.setScalar(1);
        bridgeDummy.updateMatrix();
        if (i % 2 === 0) {
          lightPlankMatrices.push(bridgeDummy.matrix.clone());
        } else {
          darkPlankMatrices.push(bridgeDummy.matrix.clone());
        }
      }
    }
    this.createInstancedBatch(plankGeom, woodMat, lightPlankMatrices, null, false, true, bridgeGroup);
    this.createInstancedBatch(plankGeom, darkWoodMat, darkPlankMatrices, null, false, true, bridgeGroup);

    // Bridge support pilings dipping down into the sparkling river
    const pilingGeom = new THREE.CylinderGeometry(0.42, 0.48, 3.2, 12);
    const girderGeom = new THREE.BoxGeometry(0.55, 0.52, bridgeLength);
    const handrailGeom = new THREE.BoxGeometry(0.32, 0.2, bridgeLength);
    const postGeom = new THREE.BoxGeometry(0.36, 2.05, 0.36);
    const capGeom = new THREE.SphereGeometry(0.24, 10, 8);
    const staffGeom = new THREE.CylinderGeometry(0.055, 0.065, 2.5, 8);

    const flagShape = new THREE.Shape();
    flagShape.moveTo(0, 0.45);
    flagShape.lineTo(1.25, 0.08);
    flagShape.lineTo(0, -0.35);
    flagShape.closePath();
    const flagGeom = new THREE.ShapeGeometry(flagShape);

    const pilingMatrices: THREE.Matrix4[] = [];
    const girderMatrices: THREE.Matrix4[] = [];
    const handrailMatrices: THREE.Matrix4[] = [];
    const postMatrices: THREE.Matrix4[] = [];
    const capMatrices: THREE.Matrix4[] = [];
    const staffMatrices: THREE.Matrix4[] = [];
    const redFlagMatrices: THREE.Matrix4[] = [];
    const whiteFlagMatrices: THREE.Matrix4[] = [];

    for (const side of [-1, 1]) {
      for (const pz of [-9.5, -3.2, 3.2, 9.5]) {
        bridgeDummy.position.set(side * (this.roadHalfWidth + 0.9), -1.1, pz);
        bridgeDummy.rotation.set(0, 0, 0);
        bridgeDummy.scale.setScalar(1);
        bridgeDummy.updateMatrix();
        pilingMatrices.push(bridgeDummy.matrix.clone());
      }

      // Heavy timber bridge side girders
      bridgeDummy.position.set(side * railX, 0.22, 0);
      bridgeDummy.rotation.set(0, 0, 0);
      bridgeDummy.scale.setScalar(1);
      bridgeDummy.updateMatrix();
      girderMatrices.push(bridgeDummy.matrix.clone());

      // Top & mid wooden handrails
      for (const ry of [0.95, 1.68]) {
        bridgeDummy.position.set(side * railX, ry, 0);
        bridgeDummy.rotation.set(0, 0, 0);
        bridgeDummy.scale.setScalar(1);
        bridgeDummy.updateMatrix();
        handrailMatrices.push(bridgeDummy.matrix.clone());
      }

      // Bridge railing posts with alternating red & white festive triangular flags!
      const postCount = 9;
      for (let p = 0; p < postCount; p++) {
        const pz = THREE.MathUtils.lerp(-bridgeLength * 0.48, bridgeLength * 0.48, p / (postCount - 1));
        bridgeDummy.position.set(side * railX, 1.02, pz);
        bridgeDummy.rotation.set(0, 0, 0);
        bridgeDummy.scale.setScalar(1);
        bridgeDummy.updateMatrix();
        postMatrices.push(bridgeDummy.matrix.clone());

        bridgeDummy.position.set(side * railX, 2.15, pz);
        bridgeDummy.rotation.set(0, 0, 0);
        bridgeDummy.scale.setScalar(1);
        bridgeDummy.updateMatrix();
        capMatrices.push(bridgeDummy.matrix.clone());

        // Tall flagstaff on every other post with crisp red/white bunting pennant
        if (p % 2 === 0) {
          bridgeDummy.position.set(side * railX, 3.2, pz);
          bridgeDummy.rotation.set(0, 0, 0);
          bridgeDummy.scale.setScalar(1);
          bridgeDummy.updateMatrix();
          staffMatrices.push(bridgeDummy.matrix.clone());

          bridgeDummy.position.set(side * railX, 3.95, pz);
          bridgeDummy.rotation.set(0, side === 1 ? Math.PI * 0.82 : -Math.PI * 0.18, 0);
          bridgeDummy.scale.setScalar(1);
          bridgeDummy.updateMatrix();
          if ((p / 2) % 2 === 0) {
            redFlagMatrices.push(bridgeDummy.matrix.clone());
          } else {
            whiteFlagMatrices.push(bridgeDummy.matrix.clone());
          }
        }
      }
    }

    this.createInstancedBatch(pilingGeom, darkWoodMat, pilingMatrices, null, false, false, bridgeGroup);
    this.createInstancedBatch(girderGeom, darkWoodMat, girderMatrices, null, false, false, bridgeGroup);
    this.createInstancedBatch(handrailGeom, woodMat, handrailMatrices, null, false, false, bridgeGroup);
    this.createInstancedBatch(postGeom, darkWoodMat, postMatrices, null, false, false, bridgeGroup);
    this.createInstancedBatch(capGeom, goldCapMat, capMatrices, null, false, false, bridgeGroup);
    this.createInstancedBatch(staffGeom, goldCapMat, staffMatrices, null, false, false, bridgeGroup);
    this.createInstancedBatch(flagGeom, redFlagMat, redFlagMatrices, null, false, false, bridgeGroup);
    this.createInstancedBatch(flagGeom, whiteFlagMat, whiteFlagMatrices, null, false, false, bridgeGroup);

    this.group.add(bridgeGroup);
  }

  private buildGrandPrixApexBarriers(riverS: number): void {
    this.gpBarrierTransforms = [];
    const anchor = new THREE.Object3D();
    const pos = new THREE.Vector3();
    const lookTarget = new THREE.Vector3();
    const maxS = this.length - 85;

    for (let s = 82; s <= maxS; s += 10) {
      if (Math.abs(s - riverS) < 20) continue;
      const ddx = this.getCurvatureAt(s);
      if (Math.abs(ddx) <= 0.0024) continue;

      const outerSide: -1 | 1 = ddx > 0 ? 1 : -1;
      const sample = this.sampleAt(s);
      pos.copy(sample.position).addScaledVector(sample.right, outerSide * (this.roadHalfWidth + 1.48));
      if (this.getRoadClearanceXZ(pos.x, pos.z).edgeClearance < 1.1) continue;

      anchor.position.copy(pos);
      anchor.up.copy(sample.up);
      lookTarget.copy(pos).add(sample.tangent);
      anchor.lookAt(lookTarget);
      if (outerSide === -1) {
        anchor.rotateY(Math.PI);
      }
      anchor.updateMatrix();
      this.gpBarrierTransforms.push(anchor.matrix.clone());
    }

    if (this.gpBarrierTransforms.length === 0) return;

    if (!this.gpBarriersGroup) {
      this.gpBarriersGroup = new THREE.Group();
      this.group.add(this.gpBarriersGroup);
    }
    this.populateGrandPrixBarriers();
  }

  private populateGrandPrixBarriers(): void {
    if (!this.gpBarriersGroup || this.gpBarrierTransforms.length === 0) return;

    const proto = AssetLibrary.getModelScene('barrier_curb');
    const bounds = getTrackModelBounds('barrier_curb');
    if (!isSoftwareGpuDetected() && proto && bounds) {
      this.hasSculptedBarriers = true;
      const sx = 0.85 / Math.max(0.15, bounds.size.x);
      const sy = 0.9 / Math.max(0.15, bounds.size.y);
      const sz = 3.4 / Math.max(0.3, bounds.size.z);
      const localOffset = new THREE.Matrix4().compose(
        new THREE.Vector3(-bounds.center.x * sx, -bounds.minY * sy, -bounds.center.z * sz),
        new THREE.Quaternion(),
        new THREE.Vector3(sx, sy, sz)
      );
      const subMatrices = this.gpBarrierTransforms.map((m) => m.clone().multiply(localOffset));

      proto.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (!mesh.isMesh || !mesh.geometry) return;
        const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
        this.createInstancedBatch(
          mesh.geometry,
          mat,
          subMatrices,
          null,
          false,
          true,
          this.gpBarriersGroup!
        );
      });
      return;
    }

    // Crisp procedural red/white apex racing barrier fallback until GLB finishes streaming
    this.hasSculptedBarriers = false;
    const barrierGeom = new THREE.BoxGeometry(0.65, 0.82, 3.2);
    const barrierMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      roughness: 0.35,
      metalness: 0.08,
    });
    const colors = this.gpBarrierTransforms.map((_, idx) =>
      new THREE.Color(idx % 2 === 0 ? '#E53935' : '#FFFFFF')
    );
    this.createInstancedBatch(
      barrierGeom,
      barrierMat,
      this.gpBarrierTransforms,
      colors,
      false,
      true,
      this.gpBarriersGroup
    );
  }

  private buildCoasterCloudIslands(): void {
    const puffTransforms: THREE.Matrix4[] = [];
    const puffColors: THREE.Color[] = [];
    const dummy = new THREE.Object3D();
    const pos = new THREE.Vector3();

    const cloudTop = new THREE.Color('#FFFFFF');
    const cloudUnder = new THREE.Color('#CFE9FF');
    const cloudMid = new THREE.Color('#E8F5FF');

    const count = 32;
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const s = THREE.MathUtils.lerp(45, this.length - 55, t);
      const sample = this.sampleAt(s);
      const side: -1 | 1 = i % 2 === 0 ? -1 : 1;
      const latDist = this.roadHalfWidth + 18 + ((i * 11) % 26);
      pos.copy(sample.position).addScaledVector(sample.right, side * latDist);
      if (this.getRoadClearanceXZ(pos.x, pos.z).edgeClearance < 12) continue;

      const yOffset = -9.5 + Math.sin(i * 1.7) * 7.5;
      const basePosY = pos.y + yOffset;
      const islandScale = 1.6 + (i % 4) * 0.45;

      const puffs = [
        { x: 0, y: 0.4, z: 0, sx: 4.8, sy: 2.4, sz: 4.2, col: cloudTop },
        { x: -3.4, y: -0.3, z: 1.2, sx: 3.4, sy: 1.9, sz: 3.1, col: cloudMid },
        { x: 3.6, y: -0.2, z: -0.9, sx: 3.6, sy: 2.0, sz: 3.2, col: cloudMid },
        { x: 0.4, y: -1.1, z: 0.2, sx: 4.2, sy: 1.6, sz: 3.8, col: cloudUnder },
        { x: -1.3, y: 1.35, z: -0.6, sx: 2.8, sy: 1.8, sz: 2.6, col: cloudTop },
      ];

      for (const pf of puffs) {
        dummy.position.set(
          pos.x + pf.x * islandScale,
          basePosY + pf.y * islandScale,
          pos.z + pf.z * islandScale
        );
        dummy.rotation.set(0, (i * 0.7) % (Math.PI * 2), 0);
        dummy.scale.set(pf.sx * islandScale, pf.sy * islandScale, pf.sz * islandScale);
        dummy.updateMatrix();
        puffTransforms.push(dummy.matrix.clone());
        puffColors.push(pf.col);
      }
    }

    if (puffTransforms.length === 0) return;
    const puffGeom = new THREE.SphereGeometry(1, 12, 10);
    const puffMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      emissive: '#CFE9FF',
      emissiveIntensity: 0.16,
      roughness: 0.88,
      metalness: 0.0,
    });
    const mesh = this.createInstancedBatch(
      puffGeom,
      puffMat,
      puffTransforms,
      puffColors,
      false,
      false
    );
    if (mesh) {
      mesh.userData.skipAO = true;
    }
  }

  private createSafetyConeTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FF6D00';
      ctx.fillRect(0, 0, 64, 128);
      // Dark/deep orange base skirt
      ctx.fillStyle = '#E65100';
      ctx.fillRect(0, 108, 64, 20);
      // Two crisp white reflective stripes
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 34, 64, 18);
      ctx.fillRect(0, 68, 64, 18);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    this.extraDisposableTextures.push(tex);
    return tex;
  }

  private buildTracksideCones(riverS: number): void {
    this.conesMutable.length = 0;
    const selected: Array<{ s: number; side: -1 | 1 }> = [];
    const startS = 84;
    const endS = this.length - 84;

    // Pass 1: Curve apex shoulders where |curvature| is pronounced
    let lastPlacedS = -999;
    for (let s = startS; s <= endS && selected.length < 44; s += 8) {
      if (Math.abs(s - riverS) < 20) continue;
      if (Math.abs(s - this.length * 0.85) < 16) continue;
      if (s - lastPlacedS < 20) continue;
      const ddx = this.getCurvatureAt(s);
      if (Math.abs(ddx) > 0.0014) {
        const side: -1 | 1 = ddx > 0 ? -1 : 1;
        selected.push({ s, side });
        lastPlacedS = s;
      }
    }

    // Pass 2: Guarantee at least 28 cones on shorter/straighter tracks
    if (selected.length < 28) {
      const needed = 30 - selected.length;
      const span = Math.max(40, endS - startS);
      for (let k = 0; k < needed * 3 && selected.length < 32; k++) {
        const s = startS + ((k + 0.5) / (needed * 3)) * span;
        if (Math.abs(s - riverS) < 20) continue;
        if (Math.abs(s - this.length * 0.85) < 16) continue;
        if (selected.some((c) => Math.abs(c.s - s) < 15)) continue;
        const ddx = this.getCurvatureAt(s);
        const side: -1 | 1 = Math.abs(ddx) > 0.0002 ? (ddx > 0 ? -1 : 1) : k % 2 === 0 ? -1 : 1;
        selected.push({ s, side });
      }
    }

    selected.sort((a, b) => a.s - b.s);
    const capped = selected.slice(0, 44);
    if (capped.length === 0) return;

    const coneProfile = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.42, 0.0),
      new THREE.Vector2(0.43, 0.08),
      new THREE.Vector2(0.32, 0.11),
      new THREE.Vector2(0.28, 0.14),
      new THREE.Vector2(0.11, 1.02),
      new THREE.Vector2(0.075, 1.09),
      new THREE.Vector2(0.0, 1.12),
    ];
    const coneGeom = new THREE.LatheGeometry(coneProfile, 14);
    const coneTex = this.createSafetyConeTexture();
    const coneMat = new THREE.MeshStandardMaterial({
      map: coneTex,
      roughness: 0.34,
      metalness: 0.04,
    });

    const inst = new THREE.InstancedMesh(coneGeom, coneMat, capped.length);
    inst.castShadow = false;
    inst.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const quat = new THREE.Quaternion();
    const latMetersMag = this.roadHalfWidth - 1.35;

    for (let i = 0; i < capped.length; i++) {
      const item = capped[i];
      const sample = this.sampleAt(item.s);
      const latMeters = item.side * latMetersMag;
      const worldPos = sample.position.clone().addScaledVector(sample.right, latMeters);

      quat.setFromUnitVectors(WORLD_UP, sample.up);
      dummy.position.copy(worldPos);
      dummy.quaternion.copy(quat);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);

      this.conesMutable.push({
        index: i,
        s: item.s,
        laneX: latMeters / this.roadHalfWidth,
        worldPos,
        active: true,
      });
    }

    inst.instanceMatrix.needsUpdate = true;
    this.coneMesh = inst;
    this.group.add(inst);
  }

  private getWindmillResources() {
    if (!this.windmillResources) {
      this.windmillResources = {
        whiteMat: new THREE.MeshStandardMaterial({
          color: '#FFFFFF',
          roughness: 0.42,
        }),
        darkTrimMat: new THREE.MeshStandardMaterial({
          color: '#5D4037',
          roughness: 0.68,
        }),
        towerGeom: new THREE.CylinderGeometry(1.35, 2.25, 9.2, 16),
        collarGeom: new THREE.CylinderGeometry(1.48, 1.48, 0.45, 16),
        roofGeom: new THREE.ConeGeometry(1.85, 2.7, 16),
        hubGeom: new THREE.SphereGeometry(0.62, 12, 10),
        armSpokeGeom: new THREE.CylinderGeometry(0.08, 0.1, 4.1, 8),
        sailGeom: new THREE.BoxGeometry(0.95, 3.65, 0.14),
      };
    }
    return this.windmillResources;
  }

  private createWindmill(towerHex = '#FFF8E7', accentHex = '#FF6B6B'): THREE.Group {
    const mill = new THREE.Group();
    const res = this.getWindmillResources();
    const towerMat = new THREE.MeshStandardMaterial({
      color: towerHex,
      roughness: 0.46,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      roughness: 0.34,
    });
    const sailAltColors = ['#FFD54F', '#4FC3F7', '#FF6B6B', '#81C784'];

    const tower = new THREE.Mesh(res.towerGeom, towerMat);
    tower.position.y = 4.6;
    tower.castShadow = true;
    tower.receiveShadow = true;
    mill.add(tower);

    const collar = new THREE.Mesh(res.collarGeom, accentMat);
    collar.position.y = 9.05;
    mill.add(collar);

    const roof = new THREE.Mesh(res.roofGeom, accentMat);
    roof.position.y = 10.55;
    roof.castShadow = true;
    mill.add(roof);

    // Cute wooden door at tower base
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.9, 0.3), res.darkTrimMat);
    door.position.set(0, 0.95, 2.02);
    mill.add(door);

    const bladesPivot = new THREE.Group();
    bladesPivot.position.set(0, 8.15, 1.65);
    const hub = new THREE.Mesh(res.hubGeom, accentMat);
    bladesPivot.add(hub);

    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Group();
      arm.rotation.z = (i * Math.PI) / 2;

      const spoke = new THREE.Mesh(res.armSpokeGeom, res.darkTrimMat);
      spoke.position.y = 2.05;
      arm.add(spoke);

      const sailMat = new THREE.MeshStandardMaterial({
        color: i % 2 === 0 ? accentHex : sailAltColors[i % sailAltColors.length],
        roughness: 0.36,
      });
      const sail = new THREE.Mesh(res.sailGeom, sailMat);
      sail.position.set(0.32, 2.45, 0.06);
      sail.rotation.y = 0.14;
      sail.castShadow = true;
      arm.add(sail);
      bladesPivot.add(arm);
    }

    mill.add(bladesPivot);
    this.windmills.push(bladesPivot);
    return mill;
  }

  private getBuntingResources() {
    if (!this.buntingResources) {
      this.buntingResources = {
        poleMat: new THREE.MeshStandardMaterial({
          color: '#FFFFFF',
          roughness: 0.42,
        }),
        cordMat: new THREE.MeshStandardMaterial({
          color: '#FFF8E1',
          roughness: 0.55,
        }),
        goldMat: new THREE.MeshStandardMaterial({
          color: '#FFD54F',
          roughness: 0.28,
          metalness: 0.35,
        }),
        flagInstMat: new THREE.MeshStandardMaterial({
          color: '#FFFFFF',
          roughness: 0.38,
        }),
        poleGeom: new THREE.CylinderGeometry(0.28, 0.36, 9.4, 10),
        capGeom: new THREE.SphereGeometry(0.46, 10, 8),
        flagGeom: new THREE.ConeGeometry(0.46, 0.96, 3),
        cordSegGeom: new THREE.CylinderGeometry(0.055, 0.055, 1, 6),
      };
    }
    return this.buntingResources;
  }

  private createPennantBuntingGarland(): THREE.Group {
    const g = new THREE.Group();
    const res = this.getBuntingResources();
    const span = this.roadHalfWidth + 1.2;

    for (const side of [-1, 1]) {
      const pole = new THREE.Mesh(res.poleGeom, res.poleMat);
      pole.position.set(side * span, 4.7, 0);
      pole.castShadow = false;
      g.add(pole);

      const cap = new THREE.Mesh(res.capGeom, res.goldMat);
      cap.position.set(side * span, 9.5, 0);
      cap.castShadow = false;
      g.add(cap);
    }

    // Catenary rope & colorful pennant triangles strung overhead
    const segCount = 16;
    const anchorY = 9.05;
    const sag = 1.65;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= segCount; i++) {
      const t = i / segCount;
      const x = THREE.MathUtils.lerp(-span, span, t);
      const y = anchorY - Math.sin(t * Math.PI) * sag;
      pts.push(new THREE.Vector3(x, y, 0));
    }

    const cordInst = new THREE.InstancedMesh(res.cordSegGeom, res.cordMat, segCount);
    cordInst.castShadow = false;
    const flagInst = new THREE.InstancedMesh(res.flagGeom, res.flagInstMat, segCount);
    flagInst.castShadow = false;

    const palette = ['#FF5252', '#FFD54F', '#4FC3F7', '#66BB6A', '#BA68C8', '#FF9800'];
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();

    for (let i = 0; i < segCount; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);

      dummy.position.set((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, 0);
      dummy.rotation.set(0, 0, Math.atan2(dy, dx) - Math.PI / 2);
      dummy.scale.set(1, len + 0.04, 1);
      dummy.updateMatrix();
      cordInst.setMatrixAt(i, dummy.matrix);

      // Hang one cheerful triangular pennant from the midpoint of each cord segment
      dummy.position.set((a.x + b.x) * 0.5, (a.y + b.y) * 0.5 - 0.5, 0);
      dummy.rotation.set(Math.PI, 0, Math.atan2(dy, dx) * 0.45);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      flagInst.setMatrixAt(i, dummy.matrix);
      tint.set(palette[i % palette.length]);
      flagInst.setColorAt(i, tint);
    }

    cordInst.instanceMatrix.needsUpdate = true;
    flagInst.instanceMatrix.needsUpdate = true;
    if (flagInst.instanceColor) flagInst.instanceColor.needsUpdate = true;
    g.add(cordInst, flagInst);

    return g;
  }

  private createRainbowGateArch(): THREE.Group {
    const g = new THREE.Group();
    const colors = ['#FF4B4B', '#FF9626', '#FFE135', '#4CD964', '#32B5FF', '#5C6BC0', '#AB47BC'];
    const baseRadius = this.roadHalfWidth + 1.8;

    colors.forEach((col, i) => {
      const torus = new THREE.Mesh(
        new THREE.TorusGeometry(baseRadius + i * 0.42, 0.22, 10, 36, Math.PI),
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 0.15,
          roughness: 0.25,
        })
      );
      torus.position.y = 0.5;
      g.add(torus);
    });

    return g;
  }

  private createNumberblobMesh(colorHex: string, scale = 1, isSpectator = false): THREE.Group {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      getSharedBlobBodyGeometry(),
      getSharedBlobFaceMaterial(colorHex)
    );
    body.scale.set(1.05, 0.92, 1.0);
    body.position.y = 0.66;
    body.rotation.y = -Math.PI / 2;
    body.castShadow = false;
    body.receiveShadow = !isSpectator;
    g.add(body);

    if (!isSpectator) {
      const earGeom = getSharedBlobEarGeometry();
      const earMat = getSharedBlobEarMaterial(colorHex);
      const earL = new THREE.Mesh(earGeom, earMat);
      earL.position.set(-0.46, 1.24, 0);
      const earR = new THREE.Mesh(earGeom, earMat);
      earR.position.set(0.46, 1.24, 0);
      g.add(earL, earR);
    }

    g.scale.setScalar(scale);
    return g;
  }

  private spawnBlobLine(count: number, startS: number, endS: number, waveAmp: number, phaseOffset: number): void {
    const waveCycles = Math.max(5, Math.round((endS - startS) / 170));
    for (let i = 0; i < count; i++) {
      const t = i / Math.max(1, count - 1);
      const s = THREE.MathUtils.lerp(startS, endS, t);
      const laneX = Math.sin(t * Math.PI * waveCycles + phaseOffset) * waveAmp;
      const color = BLOB_COLORS[i % BLOB_COLORS.length];

      const mesh = this.createNumberblobMesh(color, 0.95);
      const worldPos = this.getWorldPosition(s, laneX, 0.25);
      mesh.position.copy(worldPos);
      // Face toward approaching racers (-tangent)
      const sample = this.sampleAt(s);
      mesh.lookAt(worldPos.clone().sub(sample.tangent));

      this.group.add(mesh);
      this.blobPickups.push({
        id: `blob-${this.blobPickups.length + 1}`,
        mesh,
        s,
        laneX,
        baseY: worldPos.y,
        collected: false,
        color,
      });
    }
  }

  private spawnRhythmCountClusters(gatePositions: number[]): void {
    const laneChoices = [-0.52, 0.0, 0.52];
    let clusterCounter = 0;

    for (let g = 0; g < gatePositions.length - 1; g++) {
      const sA = gatePositions[g] + 10;
      const sB = gatePositions[g + 1] - 10;
      const span = sB - sA;
      if (span < 14) continue;

      const clusterSize = Math.min(5, Math.max(3, Math.floor(span / 5.5) + 1));
      const actualSpan = (clusterSize - 1) * 5.5;
      const startS = (sA + sB - actualSpan) * 0.5;
      const laneX = laneChoices[g % laneChoices.length];
      const clusterId = ++clusterCounter;
      const clusterColor = BLOB_COLORS[g % BLOB_COLORS.length];

      for (let k = 0; k < clusterSize; k++) {
        const s = startS + k * 5.5;
        const color = k === clusterSize - 1 ? '#FFD54F' : clusterColor;
        const mesh = this.createNumberblobMesh(color, 0.96);
        const worldPos = this.getWorldPosition(s, laneX, 0.25);
        mesh.position.copy(worldPos);
        const sample = this.sampleAt(s);
        mesh.lookAt(worldPos.clone().sub(sample.tangent));

        this.group.add(mesh);
        this.blobPickups.push({
          id: `blob-${this.blobPickups.length + 1}`,
          mesh,
          s,
          laneX,
          baseY: worldPos.y,
          collected: false,
          color,
          clusterId,
          clusterIndex: k + 1,
          clusterSize,
        });
      }
    }
  }

  private createJumpRampMesh(): THREE.Group {
    const g = new THREE.Group();
    const rampTex = createWoodRampTexture();
    const rampMat = new THREE.MeshStandardMaterial({
      map: rampTex,
      roughness: 0.48,
    });
    const sideMat = new THREE.MeshStandardMaterial({
      color: '#FFB300',
      roughness: 0.35,
    });
    const chevronGlowMat = new THREE.MeshStandardMaterial({
      color: '#FFF9C4',
      emissive: '#FFC400',
      emissiveIntensity: 1.9,
      roughness: 0.15,
      metalness: 0.1,
    });
    this.rampDeckMaterials.push(rampMat);
    this.woodMaterials.push(sideMat);

    const woodPbr = AssetLibrary.getPbrSet('wood');
    if (woodPbr) {
      rampMat.normalMap = woodPbr.normal;
      rampMat.normalScale.set(0.55, 0.55);
      rampMat.roughnessMap = woodPbr.roughness;
      sideMat.map = woodPbr.albedo;
      sideMat.normalMap = woodPbr.normal;
      sideMat.normalScale.set(0.65, 0.65);
      sideMat.roughnessMap = woodPbr.roughness;
    }

    const rampClone = AssetLibrary.getModelClone('ramp_wedge', {
      Mat_Wood: rampMat,
      Mat_Deck: rampMat,
      Mat_Ramp: rampMat,
      Mat_Body: sideMat,
      Mat_Accent: chevronGlowMat,
      Mat_Rail: sideMat,
      Mat_Trim: sideMat,
      Mat_Glow: chevronGlowMat,
      Mat_Chevron: chevronGlowMat,
    });

    if (rampClone) {
      const bounds = getTrackModelBounds('ramp_wedge');
      if (bounds) {
        const sx = 5.0 / Math.max(0.4, bounds.size.x);
        const sy = 1.38 / Math.max(0.2, bounds.size.y);
        const sz = 5.2 / Math.max(0.4, bounds.size.z);
        rampClone.scale.set(sx, sy, sz);
        rampClone.position.set(
          -bounds.center.x * sx,
          -bounds.minY * sy,
          -bounds.center.z * sz
        );
      }
      g.add(rampClone);
    } else {
      // Wedge prism built with ExtrudeGeometry for crisp bevels
      const shape = new THREE.Shape();
      shape.moveTo(-2.6, 0);
      shape.lineTo(2.6, 0);
      shape.lineTo(2.6, 1.35);
      shape.closePath();

      const extrude = new THREE.ExtrudeGeometry(shape, {
        depth: 4.8,
        bevelEnabled: true,
        bevelSegments: 2,
        steps: 1,
        bevelSize: 0.08,
        bevelThickness: 0.08,
      });
      extrude.center();

      // Rotate so ramp rises along +Z
      const wedge = new THREE.Mesh(extrude, rampMat);
      wedge.rotation.y = -Math.PI / 2;
      wedge.position.y = 0.68;
      wedge.castShadow = true;
      wedge.receiveShadow = true;
      g.add(wedge);

      // Yellow glowing side rails + HDR edge strips
      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.35, 5.2), sideMat);
        rail.position.set(side * 2.45, 0.45, 0);
        rail.rotation.x = -0.24;
        g.add(rail);

        const glowStrip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 5.15), chevronGlowMat);
        glowStrip.position.set(side * 2.45, 0.66, 0);
        glowStrip.rotation.x = -0.24;
        g.add(glowStrip);
      }
    }

    // Luminous HDR boost chevrons along the ramp surface (emissive > 1.28 bloom threshold)
    const barGeom = new THREE.BoxGeometry(1.35, 0.08, 0.26);
    for (const zOff of [-1.25, 0.15, 1.55]) {
      const ySurf = THREE.MathUtils.lerp(0.18, 1.32, (zOff + 2.4) / 4.8) + 0.05;
      for (const side of [-1, 1]) {
        const bar = new THREE.Mesh(barGeom, chevronGlowMat);
        bar.position.set(side * 0.44, ySurf, zOff);
        bar.rotation.order = 'YXZ';
        bar.rotation.y = side * -0.58;
        bar.rotation.x = -0.255;
        g.add(bar);
      }
    }

    return g;
  }

  private buildCountCruiseFeatures(
    maxCountTarget: CountTargetSetting,
    archBehavior: CountArchBehavior = 'keep'
  ): void {
    let startS = 108;
    let endS = Math.max(startS + 100, this.length - 100);
    const intervals = Math.max(1, maxCountTarget - 1);
    const minSpacing = maxCountTarget >= 20 ? 48 : 60;

    // Enforce comfortable minimum spacing seamlessly across track length
    if ((endS - startS) / intervals < minSpacing) {
      startS = Math.max(96, startS - 12);
      endS = Math.min(this.length - 62, Math.max(startS + minSpacing * intervals, this.length - 68));
    }

    const stationPositions: number[] = [];

    // 1. Counting station positions 1..maxCountTarget evenly spaced along the track
    for (let i = 0; i < maxCountTarget; i++) {
      const num = (i + 1) as NumberblockId;
      const t = i / intervals;
      const s = THREE.MathUtils.lerp(startS, endS, t);
      stationPositions.push(s);

      if (archBehavior !== 'off') {
        const id = `count-gate-${num}`;
        const feature: TrackFeature = {
          id,
          type: 'count-gate',
          z: s,
          laneX: 0,
          value: num,
          label: `${num}`,
          triggered: false,
        };
        this.features.push(feature);

        const gateMesh = this.createCountingGateMesh(num);
        const sample = this.sampleAt(s);
        this.orientToTrack(gateMesh, sample);
        this.group.add(gateMesh);
        this.featureMeshes.set(id, gateMesh);
        this.addContactShadow(sample, -(this.roadHalfWidth - 0.6), 1.3);
        this.addContactShadow(sample, this.roadHalfWidth - 0.6, 1.3);
      }
    }

    // 2. Playful Jump Ramps nestled cleanly between Counting Stations
    const desiredRamps = this.length >= 2400 ? 7 : this.length >= 1500 ? 5 : 3;
    const intervalCount = Math.max(1, stationPositions.length - 1);
    const rampCount = Math.min(desiredRamps, intervalCount);
    const laneSequence = [-0.35, 0.0, 0.35];

    for (let i = 0; i < rampCount; i++) {
      const gapIdx = Math.min(
        intervalCount - 1,
        Math.floor(((i + 0.5) * intervalCount) / rampCount)
      );
      const rampS = (stationPositions[gapIdx] + stationPositions[gapIdx + 1]) * 0.5;
      const laneX = laneSequence[i % laneSequence.length];
      const id = `cruise-ramp-${i + 1}`;

      const feature: TrackFeature = {
        id,
        type: 'ramp',
        z: rampS,
        laneX,
        value: 1,
        label: 'JUMP!',
        triggered: false,
      };
      this.features.push(feature);

      const ramp = this.createJumpRampMesh();
      const sample = this.sampleAt(rampS);
      this.orientToTrack(ramp, sample);
      ramp.position.addScaledVector(sample.right, laneX * this.roadHalfWidth);
      this.group.add(ramp);
      this.featureMeshes.set(id, ramp);
      this.addContactShadow(sample, laneX * this.roadHalfWidth, 3.1);
    }

    // 2b. Wave B: Subitizing Fork Choice Gates (around 30%, 62%, 84%)
    const cruiseForks: Array<{ frac: number; dots: number; distractor: number; leftCorrect: boolean }> = [
      { frac: 0.30, dots: Math.min(maxCountTarget, 3), distractor: 2, leftCorrect: true },
      { frac: 0.62, dots: Math.min(maxCountTarget, 4), distractor: 5, leftCorrect: false },
      { frac: 0.84, dots: Math.min(maxCountTarget, 5), distractor: 3, leftCorrect: true },
    ];
    cruiseForks.forEach((fk, idx) => {
      const feature: TrackFeature = {
        id: `fork-choice-cruise-${idx + 1}`,
        type: 'fork-choice',
        z: this.length * fk.frac,
        laneX: 0,
        value: fk.dots,
        label: `${fk.dots}`,
        triggered: false,
        forkKind: 'subitize',
        forkPrompt: `FIND ${fk.dots}!`,
        forkTarget: fk.dots,
        forkVisualCount: fk.dots,
        forkLeftValue: fk.leftCorrect ? fk.dots : fk.distractor,
        forkRightValue: fk.leftCorrect ? fk.distractor : fk.dots,
      };
      this.features.push(feature);
      this.buildForkChoiceGate(feature);
    });

    // 3. Cheerful bouncing Numberblobs in Rhythm-Count Clusters (3–5 blobs spaced 5.5m apart)
    this.spawnRhythmCountClusters(stationPositions);
  }

  private createCountingGateMesh(num: NumberblockId): THREE.Group {
    const fallbackColors = [
      '#E53935', '#FB8C00', '#FDD835', '#43A047', '#29B6F6',
      '#7E57C2', '#AB47BC', '#EC407A', '#9E9E9E', '#E53935',
      '#FF7043', '#FFA726', '#26A69A', '#5C6BC0', '#66BB6A',
      '#8D6E63', '#42A5F5', '#EC407A', '#78909C', '#FFD54F',
    ];
    const spec = NUMBERBLOCK_SPECS[num as NumberblockId];
    const primaryColor =
      spec?.primaryColor ?? fallbackColors[(num - 1) % fallbackColors.length];
    const g = new THREE.Group();
    const span = this.roadHalfWidth - 0.6;

    const pillarMat = new THREE.MeshStandardMaterial({
      color: primaryColor,
      emissive: primaryColor,
      emissiveIntensity: 0.22,
      roughness: 0.25,
    });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.25 });

    // High-luminance HDR glow accent for selective UnrealBloomPass (threshold 1.28)
    const glowBase = primaryColor.toUpperCase() === '#FFFFFF' ? '#FF5252' : primaryColor;
    const bloomColor = new THREE.Color(glowBase).lerp(new THREE.Color('#FFFFFF'), 0.45);
    const haloMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      emissive: bloomColor,
      emissiveIntensity: 1.85,
      roughness: 0.16,
      metalness: 0.1,
    });

    for (const side of [-1, 1]) {
      const sculptedPillar = this.createSculptedArchPillar(8.2, 1.44, pillarMat, whiteMat, haloMat);
      if (sculptedPillar) {
        sculptedPillar.position.set(side * span, 0, 0);
        g.add(sculptedPillar);
      } else {
        const pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.58, 0.72, 8.2, 16),
          pillarMat
        );
        pillar.position.set(side * span, 4.1, 0);
        pillar.castShadow = true;
        g.add(pillar);

        const baseRing = new THREE.Mesh(
          new THREE.CylinderGeometry(0.95, 1.05, 0.5, 16),
          whiteMat
        );
        baseRing.position.set(side * span, 0.25, 0);
        g.add(baseRing);

        const topCollar = new THREE.Mesh(
          new THREE.TorusGeometry(0.68, 0.11, 8, 20),
          haloMat
        );
        topCollar.rotation.x = Math.PI / 2;
        topCollar.position.set(side * span, 7.65, 0);
        g.add(topCollar);
      }
    }

    // Overhead luminous arch beam + neon bloom trim
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(span, 0.48, 12, 32, Math.PI),
      pillarMat
    );
    arch.position.y = 7.6;
    arch.scale.y = 0.42;
    g.add(arch);

    const archNeonHalo = new THREE.Mesh(
      new THREE.TorusGeometry(span - 0.42, 0.14, 10, 32, Math.PI),
      haloMat
    );
    archNeonHalo.position.y = 7.52;
    archNeonHalo.scale.y = 0.42;
    g.add(archNeonHalo);

    // Giant spinning Number Badge in center (two back-to-back discs so numerals are never mirrored)
    const badgeTex = createNumberBadgeTexture(num, primaryColor);
    const badgeMat = new THREE.MeshBasicMaterial({
      map: badgeTex,
      transparent: true,
      side: THREE.FrontSide,
    });
    const badgeGroup = new THREE.Group();
    badgeGroup.position.set(0, 7.6, 0);

    const badgeGeom = new THREE.CircleGeometry(2.35, 32);
    const frontBadge = new THREE.Mesh(badgeGeom, badgeMat);
    frontBadge.rotation.y = Math.PI; // Faces approaching player (-tangent)
    frontBadge.position.z = -0.04;
    badgeGroup.add(frontBadge);

    const backBadge = new THREE.Mesh(badgeGeom, badgeMat);
    backBadge.position.z = 0.04;
    badgeGroup.add(backBadge);

    // Glow halo ring around badge
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(2.48, 0.18, 10, 32),
      haloMat
    );
    badgeGroup.add(halo);
    g.add(badgeGroup);

    this.animatedBadges.push({
      mesh: badgeGroup,
      baseY: 7.6,
      phase: num * 0.7,
      spin: true,
    });

    // Painted road decal (oriented upright & un-mirrored toward approaching player) with subtle HDR neon numeral glow
    const decalTex = createTrackNumberDecalTexture(num);
    const decalMat = new THREE.MeshStandardMaterial({
      map: decalTex,
      emissive: bloomColor,
      emissiveMap: decalTex,
      emissiveIntensity: 1.78,
      transparent: true,
      roughness: 0.5,
      depthWrite: false,
    });
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 7.2), decalMat);
    decal.rotation.set(-Math.PI / 2, 0, Math.PI);
    decal.position.set(0, 0.05, 0);
    decal.receiveShadow = true;
    decal.userData.skipAO = true;
    g.add(decal);

    return g;
  }

  private buildTimesShareFeatures(): void {
    const isLong = this.length >= 2400;
    const isMedium = !isLong && this.length >= 1500;

    // 1. Cheerful Zone Banner Arches guiding players through Rectangle Racers & Divide and Drive
    const zoneArches: Array<{ s: number; title: string; accent: string }> = [
      { s: this.length * 0.075, title: 'TIMES TURBO!', accent: '#7C4DFF' },
      { s: this.length * 0.44, title: 'SHARE LANES!', accent: '#00ACC1' },
      { s: this.length * 0.77, title: 'SUPER RECTANGLE RUN!', accent: '#FF8F00' },
    ];
    for (const za of zoneArches) {
      const arch = this.createZoneBannerArch(za.title, za.accent);
      const sample = this.sampleAt(za.s);
      this.orientToTrack(arch, sample);
      this.group.add(arch);
    }

    // 2. Multiply Ray Gates (×2, ×3, ×4, ×5) & Divide Share Gates (÷2, ÷3, ÷4, ÷5)
    // Placed in alternating left/right choice lanes plus centered hero ray arches
    interface GateStation {
      frac: number;
      gates: Array<{
        type: 'multiply-gate' | 'divide-gate';
        laneX: number;
        value: number;
        wide?: boolean;
      }>;
    }

    const stations: GateStation[] = isLong
      ? [
          {
            frac: 0.11,
            gates: [
              { type: 'multiply-gate', laneX: -0.46, value: 2 },
              { type: 'divide-gate', laneX: 0.46, value: 2 },
            ],
          },
          {
            frac: 0.20,
            gates: [
              { type: 'divide-gate', laneX: -0.46, value: 3 },
              { type: 'multiply-gate', laneX: 0.46, value: 3 },
            ],
          },
          {
            frac: 0.29,
            gates: [{ type: 'multiply-gate', laneX: 0, value: 2, wide: true }],
          },
          {
            frac: 0.38,
            gates: [
              { type: 'multiply-gate', laneX: -0.46, value: 4 },
              { type: 'divide-gate', laneX: 0.46, value: 2 },
            ],
          },
          {
            frac: 0.49,
            gates: [
              { type: 'divide-gate', laneX: -0.46, value: 4 },
              { type: 'multiply-gate', laneX: 0.46, value: 3 },
            ],
          },
          {
            frac: 0.59,
            gates: [
              { type: 'multiply-gate', laneX: -0.46, value: 5 },
              { type: 'divide-gate', laneX: 0.46, value: 3 },
            ],
          },
          {
            frac: 0.69,
            gates: [{ type: 'multiply-gate', laneX: 0, value: 3, wide: true }],
          },
          {
            frac: 0.79,
            gates: [
              { type: 'divide-gate', laneX: -0.46, value: 5 },
              { type: 'multiply-gate', laneX: 0.46, value: 4 },
            ],
          },
          {
            frac: 0.87,
            gates: [
              { type: 'multiply-gate', laneX: -0.46, value: 3 },
              { type: 'divide-gate', laneX: 0.46, value: 4 },
            ],
          },
          {
            frac: 0.94,
            gates: [
              { type: 'divide-gate', laneX: -0.46, value: 2 },
              { type: 'multiply-gate', laneX: 0.46, value: 5 },
            ],
          },
        ]
      : isMedium
        ? [
            {
              frac: 0.13,
              gates: [
                { type: 'multiply-gate', laneX: -0.46, value: 2 },
                { type: 'divide-gate', laneX: 0.46, value: 2 },
              ],
            },
            {
              frac: 0.25,
              gates: [
                { type: 'divide-gate', laneX: -0.46, value: 3 },
                { type: 'multiply-gate', laneX: 0.46, value: 3 },
              ],
            },
            {
              frac: 0.37,
              gates: [{ type: 'multiply-gate', laneX: 0, value: 2, wide: true }],
            },
            {
              frac: 0.50,
              gates: [
                { type: 'multiply-gate', laneX: -0.46, value: 4 },
                { type: 'divide-gate', laneX: 0.46, value: 2 },
              ],
            },
            {
              frac: 0.64,
              gates: [
                { type: 'divide-gate', laneX: -0.46, value: 4 },
                { type: 'multiply-gate', laneX: 0.46, value: 3 },
              ],
            },
            {
              frac: 0.78,
              gates: [
                { type: 'multiply-gate', laneX: -0.46, value: 5 },
                { type: 'divide-gate', laneX: 0.46, value: 5 },
              ],
            },
            {
              frac: 0.90,
              gates: [
                { type: 'divide-gate', laneX: -0.46, value: 3 },
                { type: 'multiply-gate', laneX: 0.46, value: 4 },
              ],
            },
          ]
        : [
            {
              frac: 0.15,
              gates: [
                { type: 'multiply-gate', laneX: -0.46, value: 2 },
                { type: 'divide-gate', laneX: 0.46, value: 2 },
              ],
            },
            {
              frac: 0.31,
              gates: [
                { type: 'divide-gate', laneX: -0.46, value: 3 },
                { type: 'multiply-gate', laneX: 0.46, value: 3 },
              ],
            },
            {
              frac: 0.48,
              gates: [{ type: 'multiply-gate', laneX: 0, value: 2, wide: true }],
            },
            {
              frac: 0.67,
              gates: [
                { type: 'multiply-gate', laneX: -0.46, value: 4 },
                { type: 'divide-gate', laneX: 0.46, value: 4 },
              ],
            },
            {
              frac: 0.85,
              gates: [
                { type: 'divide-gate', laneX: -0.46, value: 5 },
                { type: 'multiply-gate', laneX: 0.46, value: 5 },
              ],
            },
          ];

    let multCount = 0;
    let divCount = 0;
    for (const station of stations) {
      const s = this.length * station.frac;
      const sample = this.sampleAt(s);
      for (const gSpec of station.gates) {
        const isMult = gSpec.type === 'multiply-gate';
        const idx = isMult ? ++multCount : ++divCount;
        const id = `${gSpec.type}-${idx}`;
        const opSymbol = isMult ? '×' : '÷';

        this.features.push({
          id,
          type: gSpec.type,
          z: s,
          laneX: gSpec.laneX,
          value: gSpec.value,
          label: `${opSymbol}${gSpec.value}`,
          triggered: false,
        });

        const gateMesh = this.createMultiplyDivideGateMesh(
          isMult,
          gSpec.value,
          gSpec.wide ? 3.5 : 2.8
        );
        this.orientToTrack(gateMesh, sample);
        gateMesh.position.addScaledVector(sample.right, gSpec.laneX * this.roadHalfWidth);
        this.group.add(gateMesh);
        this.featureMeshes.set(id, gateMesh);
        const halfW = gSpec.wide ? 3.5 : 2.8;
        this.addContactShadow(sample, gSpec.laneX * this.roadHalfWidth - halfW, 1.0);
        this.addContactShadow(sample, gSpec.laneX * this.roadHalfWidth + halfW, 1.0);
      }
    }

    // 3. Playful wooden Jump Ramps between gate stations
    const rampCount = isLong ? 7 : isMedium ? 5 : 3;
    const rampLanes = [-0.32, 0.32, 0.0];
    for (let i = 0; i < rampCount; i++) {
      const a = stations[Math.min(stations.length - 2, Math.floor((i * (stations.length - 1)) / rampCount))];
      const b = stations[Math.min(stations.length - 1, Math.floor((i * (stations.length - 1)) / rampCount) + 1)];
      const rampS = this.length * ((a.frac + b.frac) * 0.5);
      const laneX = rampLanes[i % rampLanes.length];
      const id = `times-ramp-${i + 1}`;

      this.features.push({
        id,
        type: 'ramp',
        z: rampS,
        laneX,
        value: 1,
        label: 'BOOST!',
        triggered: false,
      });

      const rampMesh = this.createJumpRampMesh();
      const sample = this.sampleAt(rampS);
      this.orientToTrack(rampMesh, sample);
      rampMesh.position.addScaledVector(sample.right, laneX * this.roadHalfWidth);
      this.group.add(rampMesh);
      this.featureMeshes.set(id, rampMesh);
      this.addContactShadow(sample, laneX * this.roadHalfWidth, 3.1);
    }

    // 3b. Wave B: Factor Fork Choice Gates (around 30%, 62%, 84%)
    const factorForks: Array<{
      frac: number;
      prompt: string;
      target: number;
      leftVal: number;
      rightVal: number;
      leftOp: '×' | '÷';
      rightOp: '×' | '÷';
    }> = [
      { frac: 0.30, prompt: 'SUPER 12!', target: 12, leftVal: 2, rightVal: 3, leftOp: '×', rightOp: '×' },
      { frac: 0.62, prompt: 'MAKE 10!', target: 10, leftVal: 2, rightVal: 5, leftOp: '÷', rightOp: '×' },
      { frac: 0.84, prompt: 'SUPER 12!', target: 12, leftVal: 4, rightVal: 2, leftOp: '×', rightOp: '÷' },
    ];
    factorForks.forEach((ff, idx) => {
      const feature: TrackFeature = {
        id: `fork-choice-times-${idx + 1}`,
        type: 'fork-choice',
        z: this.length * ff.frac,
        laneX: 0,
        value: ff.target,
        label: ff.prompt,
        triggered: false,
        forkKind: 'factor',
        forkPrompt: ff.prompt,
        forkTarget: ff.target,
        forkLeftValue: ff.leftVal,
        forkRightValue: ff.rightVal,
        forkLeftOp: ff.leftOp,
        forkRightOp: ff.rightOp,
      };
      this.features.push(feature);
      this.buildForkChoiceGate(feature);
    });

    // 3c. Wave B: Array Morph Holographic Floor Pads (2x6, 4x3, 3x4)
    const arrayPads: Array<{ frac: number; laneX: number; cols: number; rows: number }> = [
      { frac: 0.24, laneX: 0.0, cols: 2, rows: 6 },
      { frac: 0.55, laneX: -0.35, cols: 4, rows: 3 },
      { frac: 0.73, laneX: 0.35, cols: 3, rows: 4 },
    ];
    arrayPads.forEach((ap, idx) => {
      const feature: TrackFeature = {
        id: `array-morph-${idx + 1}`,
        type: 'array-morph',
        z: this.length * ap.frac,
        laneX: ap.laneX,
        value: ap.cols * ap.rows,
        label: `${ap.cols} × ${ap.rows}`,
        triggered: false,
        arrayCols: ap.cols,
        arrayRows: ap.rows,
      };
      this.features.push(feature);
      this.buildArrayMorphPad(feature);
    });

    // 4. Plenty of collectible Numberblobs weaving through the choice lanes
    const blobCount = isLong ? 68 : isMedium ? 48 : 30;
    this.spawnBlobLine(blobCount, 55, this.length - 70, 0.62, 0.55);
  }

  private createOpBadgeTexture(
    op: '×' | '÷',
    value: number,
    isMultiply: boolean
  ): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const cx = size * 0.5;
    const cy = size * 0.5;

    if (ctx) {
      ctx.clearRect(0, 0, size, size);

      // Outer luminous ring
      ctx.fillStyle = isMultiply ? '#FFD54F' : '#84FFFF';
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.47, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.lineWidth = 4;
      ctx.stroke();

      // Rich radial medallion fill
      const fillGrad = ctx.createRadialGradient(cx, cy - 18, 12, cx, cy, size * 0.4);
      if (isMultiply) {
        fillGrad.addColorStop(0, '#9C4DFF');
        fillGrad.addColorStop(0.7, '#651FFF');
        fillGrad.addColorStop(1, '#4A148C');
      } else {
        fillGrad.addColorStop(0, '#26C6DA');
        fillGrad.addColorStop(0.7, '#0097A7');
        fillGrad.addColorStop(1, '#006064');
      }
      ctx.fillStyle = fillGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.39, 0, Math.PI * 2);
      ctx.fill();

      // Glossy top plastic highlight
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.38, 0, Math.PI * 2);
      ctx.clip();
      const shine = ctx.createLinearGradient(0, size * 0.1, 0, size * 0.46);
      shine.addColorStop(0, 'rgba(255, 255, 255, 0.42)');
      shine.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = shine;
      ctx.beginPath();
      ctx.ellipse(cx, size * 0.26, size * 0.32, size * 0.15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const label = `${op}${value}`;
      ctx.font = '900 124px "Fredoka", "Nunito", "Arial Rounded MT Bold", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      ctx.save();
      ctx.shadowColor = 'rgba(10, 14, 30, 0.55)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 5;
      ctx.strokeStyle = '#1E1B4B';
      ctx.lineWidth = 14;
      ctx.strokeText(label, cx, cy + 6);
      ctx.restore();

      ctx.fillStyle = isMultiply ? '#FFF59D' : '#FFFFFF';
      ctx.fillText(label, cx, cy + 6);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    return tex;
  }

  private createOpRoadDecalTexture(
    op: '×' | '÷',
    value: number,
    isMultiply: boolean
  ): THREE.CanvasTexture {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const cx = size * 0.5;
    const cy = size * 0.5;

    if (ctx) {
      ctx.clearRect(0, 0, size, size);

      ctx.fillStyle = isMultiply
        ? 'rgba(124, 77, 255, 0.24)'
        : 'rgba(0, 229, 255, 0.22)';
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.44, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = isMultiply
        ? 'rgba(255, 213, 79, 0.92)'
        : 'rgba(132, 255, 255, 0.92)';
      ctx.lineWidth = 18;
      ctx.setLineDash([34, 18]);
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.41, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      const label = `${op}${value}`;
      ctx.font = '900 230px "Fredoka", "Nunito", "Arial Rounded MT Bold", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';

      ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
      ctx.fillText(label, cx + 6, cy + 16);

      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 30;
      ctx.strokeText(label, cx, cy + 6);

      ctx.fillStyle = isMultiply ? '#FFB300' : '#00ACC1';
      ctx.fillText(label, cx, cy + 6);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    return tex;
  }

  private createMultiplyDivideGateMesh(
    isMultiply: boolean,
    operand: number,
    halfW = 2.8
  ): THREE.Group {
    const g = new THREE.Group();
    const opSymbol: '×' | '÷' = isMultiply ? '×' : '÷';

    const pillarMat = new THREE.MeshStandardMaterial({
      color: isMultiply ? '#651FFF' : '#00838F',
      emissive: isMultiply ? '#7C4DFF' : '#00BCD4',
      emissiveIntensity: 0.28,
      roughness: 0.22,
      metalness: 0.15,
    });
    const baseCapMat = new THREE.MeshStandardMaterial({
      color: isMultiply ? '#FFD54F' : '#80DEEA',
      roughness: 0.24,
      metalness: 0.35,
    });

    // High-luminance HDR neon rings for selective UnrealBloomPass (threshold 1.28)
    const primaryNeonMat = new THREE.MeshStandardMaterial({
      color: isMultiply ? '#FFE082' : '#B2FEFA',
      emissive: isMultiply ? '#FFC107' : '#00E5FF',
      emissiveIntensity: isMultiply ? 1.95 : 1.9,
      roughness: 0.15,
      metalness: 0.1,
    });
    const secondaryNeonMat = new THREE.MeshStandardMaterial({
      color: isMultiply ? '#E0B0FF' : '#A7FFEB',
      emissive: isMultiply ? '#D500F9' : '#1DE9B6',
      emissiveIntensity: isMultiply ? 1.82 : 1.8,
      roughness: 0.18,
      metalness: 0.1,
    });
    const haloMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      emissive: isMultiply ? '#FFD54F' : '#84FFFF',
      emissiveIntensity: isMultiply ? 2.05 : 2.0,
      roughness: 0.14,
      metalness: 0.1,
    });

    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.42, 4.7, 14),
        pillarMat
      );
      post.position.set(side * halfW, 2.35, 0);
      post.castShadow = true;
      g.add(post);

      const collar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.56, 0.64, 0.42, 14),
        baseCapMat
      );
      collar.position.set(side * halfW, 0.21, 0);
      g.add(collar);

      // Emitter pod at top of pillar
      const pod = new THREE.Mesh(
        new THREE.SphereGeometry(0.46, 12, 10),
        primaryNeonMat
      );
      pod.position.set(side * halfW, 4.72, 0);
      g.add(pod);

      // Accent neon ring halfway up pillar
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.42, 0.08, 8, 20),
        secondaryNeonMat
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(side * halfW, 2.75, 0);
      g.add(ring);
    }

    // Main Glowing Ray Arch Neon Rings spanning over the lane
    const outerNeonArch = new THREE.Mesh(
      new THREE.TorusGeometry(halfW, 0.26, 12, 32, Math.PI),
      primaryNeonMat
    );
    outerNeonArch.position.y = 4.65;
    outerNeonArch.scale.y = 0.72;
    g.add(outerNeonArch);

    const innerNeonArch = new THREE.Mesh(
      new THREE.TorusGeometry(halfW - 0.34, 0.13, 10, 28, Math.PI),
      secondaryNeonMat
    );
    innerNeonArch.position.y = 4.6;
    innerNeonArch.scale.y = 0.7;
    g.add(innerNeonArch);

    // Subtle translucent ray curtain inside the arch
    const rayCurtainMat = new THREE.MeshBasicMaterial({
      color: isMultiply ? '#FFCA28' : '#18FFFF',
      transparent: true,
      opacity: 0.11,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const rayCurtain = new THREE.Mesh(
      new THREE.CircleGeometry(halfW - 0.35, 24, 0, Math.PI),
      rayCurtainMat
    );
    rayCurtain.position.y = 4.58;
    rayCurtain.scale.y = 0.68;
    g.add(rayCurtain);

    // Bold un-mirrored ×N / ÷N Medallion on front & back with glowing halo ring
    const badgeTex = this.createOpBadgeTexture(opSymbol, operand, isMultiply);
    const badgeMat = new THREE.MeshBasicMaterial({
      map: badgeTex,
      transparent: true,
      side: THREE.FrontSide,
    });
    const badgeY = 4.65 + halfW * 0.72;
    const badgeGroup = new THREE.Group();
    badgeGroup.position.set(0, badgeY, 0);

    const badgeGeom = new THREE.CircleGeometry(1.32, 28);
    const frontBadge = new THREE.Mesh(badgeGeom, badgeMat);
    frontBadge.rotation.y = Math.PI; // Faces approaching player (-tangent)
    frontBadge.position.z = -0.04;
    badgeGroup.add(frontBadge);

    const backBadge = new THREE.Mesh(badgeGeom, badgeMat);
    backBadge.position.z = 0.04;
    badgeGroup.add(backBadge);

    const badgeHalo = new THREE.Mesh(
      new THREE.TorusGeometry(1.38, 0.12, 10, 28),
      haloMat
    );
    badgeGroup.add(badgeHalo);
    g.add(badgeGroup);

    this.animatedBadges.push({
      mesh: badgeGroup,
      baseY: badgeY,
      phase: operand * 0.9 + (isMultiply ? 0.3 : 1.7),
      spin: true,
    });

    // Painted road decal under arch (upright & un-mirrored toward approaching player)
    const decalTex = this.createOpRoadDecalTexture(opSymbol, operand, isMultiply);
    const decalMat = new THREE.MeshStandardMaterial({
      map: decalTex,
      transparent: true,
      roughness: 0.65,
      depthWrite: false,
    });
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(5.0, 5.0), decalMat);
    decal.rotation.set(-Math.PI / 2, 0, Math.PI);
    decal.position.set(0, 0.05, 0);
    decal.receiveShadow = true;
    decal.userData.skipAO = true;
    g.add(decal);

    return g;
  }

  private buildRallyMathFeatures(options: TrackBuildOptions = this.options): void {
    const dipStart = this.length * 0.5;
    const dipEnd = this.length * 0.64;
    const dipSpan = Math.max(120, dipEnd - dipStart);
    const dip1S = dipStart + dipSpan * 0.22;
    const dip2S = dipStart + dipSpan * 0.72;
    const mudS = this.length * 0.85;

    // Episode Story Zone Arches (decorative landmarks guiding players into iconic zones)
    const zoneArches: Array<{ s: number; title: string; accent: string }> = [
      { s: this.length * 0.075, title: 'BOULDER PASS!', accent: '#FF8F00' },
      { s: dipStart - 14, title: 'DOUBLE-DIPPER!', accent: '#FF5722' },
      { s: mudS - 20, title: 'MUD PUDDLE!', accent: '#8D6E63' },
    ];
    for (const za of zoneArches) {
      const arch = this.createZoneBannerArch(za.title, za.accent);
      const sample = this.sampleAt(za.s);
      this.orientToTrack(arch, sample);
      this.group.add(arch);
    }

    const isLong = this.length >= 2400;
    const isMedium = !isLong && this.length >= 1500;
    const spawnRocks = options.splitObstacles !== false;
    const allOps = options.raceMathOps === 'all-ops';

    // Rocks (-1, -2, -3) scaled by race length (gated by splitObstacles toggle)
    if (spawnRocks) {
      const rocks: Array<{ s: number; laneX: number; value: number }> = isLong
        ? [
            { s: this.length * 0.095, laneX: -0.45, value: 1 },
            { s: this.length * 0.155, laneX: 0.46, value: 2 },
            { s: this.length * 0.225, laneX: -0.38, value: 1 },
            { s: this.length * 0.295, laneX: 0.44, value: 3 },
            { s: this.length * 0.37, laneX: -0.32, value: 2 },
            { s: this.length * 0.445, laneX: 0.4, value: 2 },
            { s: this.length * 0.665, laneX: -0.48, value: 3 },
            { s: this.length * 0.725, laneX: 0.42, value: 2 },
            { s: this.length * 0.79, laneX: -0.36, value: 1 },
            { s: this.length * 0.895, laneX: 0.44, value: 2 },
            { s: this.length * 0.945, laneX: -0.38, value: 3 },
          ]
        : isMedium
          ? [
              { s: this.length * 0.1, laneX: -0.45, value: 1 },
              { s: this.length * 0.19, laneX: 0.48, value: 2 },
              { s: this.length * 0.31, laneX: -0.35, value: 1 },
              { s: this.length * 0.42, laneX: 0.42, value: 2 },
              { s: this.length * 0.68, laneX: -0.46, value: 3 },
              { s: this.length * 0.78, laneX: 0.38, value: 2 },
              { s: this.length * 0.91, laneX: -0.32, value: 1 },
            ]
          : [
              { s: this.length * 0.11, laneX: -0.45, value: 1 },
              { s: this.length * 0.23, laneX: 0.45, value: 2 },
              { s: this.length * 0.4, laneX: -0.35, value: 2 },
              { s: this.length * 0.72, laneX: 0.4, value: 3 },
            ];

      rocks.forEach((rk, idx) => {
        const id = `rock-${idx + 1}`;
        this.features.push({
          id,
          type: 'rock',
          z: rk.s,
          laneX: rk.laneX,
          value: rk.value,
          label: `-${rk.value}`,
          triggered: false,
        });

        const rockMesh = this.createRockHazardMesh(rk.value);
        const sample = this.sampleAt(rk.s);
        this.orientToTrack(rockMesh, sample);
        rockMesh.position.addScaledVector(sample.right, rk.laneX * this.roadHalfWidth);
        this.group.add(rockMesh);
        this.featureMeshes.set(id, rockMesh);
        this.addContactShadow(sample, rk.laneX * this.roadHalfWidth, 2.2);
      });
    }

    // Wooden Jump Ramps (including Double-Dipper bypass ramps)
    const ramps: Array<{ s: number; laneX: number }> = isLong
      ? [
          { s: this.length * 0.14, laneX: -0.35 },
          { s: this.length * 0.245, laneX: 0.38 },
          { s: this.length * 0.35, laneX: 0.32 },
          { s: this.length * 0.47, laneX: -0.36 },
          { s: dip1S, laneX: 0.58 },
          { s: dip2S, laneX: -0.58 },
          { s: this.length * 0.742, laneX: 0.0 },
          { s: this.length * 0.81, laneX: 0.35 },
          { s: this.length * 0.955, laneX: 0.0 },
        ]
      : isMedium
        ? [
            { s: this.length * 0.22, laneX: 0.35 },
            { s: this.length * 0.46, laneX: -0.35 },
            { s: dip1S, laneX: 0.58 },
            { s: dip2S, laneX: -0.58 },
            { s: this.length * 0.715, laneX: 0.0 },
            { s: this.length * 0.94, laneX: 0.32 },
          ]
        : [
            { s: this.length * 0.28, laneX: 0.35 },
            { s: dip1S, laneX: 0.58 },
            { s: dip2S, laneX: -0.58 },
          ];

    ramps.forEach((rp, idx) => {
      const id = `rally-ramp-${idx + 1}`;
      this.features.push({
        id,
        type: 'ramp',
        z: rp.s,
        laneX: rp.laneX,
        value: 1,
        label: 'BOOST!',
        triggered: false,
      });

      const rampMesh = this.createJumpRampMesh();
      const sample = this.sampleAt(rp.s);
      this.orientToTrack(rampMesh, sample);
      rampMesh.position.addScaledVector(sample.right, rp.laneX * this.roadHalfWidth);
      this.group.add(rampMesh);
      this.featureMeshes.set(id, rampMesh);
      this.addContactShadow(sample, rp.laneX * this.roadHalfWidth, 3.1);
    });

    // Combine Boost Gates (+1, +2, +3) scaled by race length
    const mergeGates: Array<{ s: number; laneX: number; value: number }> = isLong
      ? [
          { s: this.length * 0.125, laneX: 0.22, value: 1 },
          { s: this.length * 0.19, laneX: -0.25, value: 2 },
          { s: this.length * 0.26, laneX: 0.0, value: 3 },
          { s: this.length * 0.335, laneX: -0.32, value: 1 },
          { s: this.length * 0.41, laneX: 0.28, value: 2 },
          { s: this.length * 0.695, laneX: 0.26, value: 2 },
          { s: this.length * 0.76, laneX: -0.22, value: 3 },
          { s: this.length * 0.88, laneX: -0.28, value: 1 },
          { s: this.length * 0.925, laneX: 0.18, value: 2 },
        ]
      : isMedium
        ? [
            { s: this.length * 0.145, laneX: 0.25, value: 1 },
            { s: this.length * 0.25, laneX: -0.25, value: 2 },
            { s: this.length * 0.37, laneX: 0.0, value: 2 },
            { s: this.length * 0.655, laneX: 0.3, value: 3 },
            { s: this.length * 0.74, laneX: -0.25, value: 1 },
            { s: this.length * 0.885, laneX: 0.2, value: 2 },
          ]
        : [
            { s: this.length * 0.17, laneX: 0.0, value: 1 },
            { s: this.length * 0.34, laneX: -0.3, value: 2 },
            { s: this.length * 0.67, laneX: 0.28, value: 2 },
            { s: this.length * 0.9, laneX: -0.2, value: 3 },
          ];

    mergeGates.forEach((mg, idx) => {
      const id = `merge-gate-${idx + 1}`;
      this.features.push({
        id,
        type: 'merge-gate',
        z: mg.s,
        laneX: mg.laneX,
        value: mg.value,
        label: `+${mg.value}`,
        triggered: false,
      });

      const gateMesh = this.createMergeGateMesh(mg.value);
      const sample = this.sampleAt(mg.s);
      this.orientToTrack(gateMesh, sample);
      gateMesh.position.addScaledVector(sample.right, mg.laneX * this.roadHalfWidth);
      this.group.add(gateMesh);
      this.featureMeshes.set(id, gateMesh);
      this.addContactShadow(sample, mg.laneX * this.roadHalfWidth - 3.2, 1.0);
      this.addContactShadow(sample, mg.laneX * this.roadHalfWidth + 3.2, 1.0);
    });

    // Wave B: Number Bond Fork Choice Gates (with one factor fork when raceMathOps === 'all-ops')
    const bondForks: Array<{
      frac: number;
      kind: 'bond' | 'factor';
      prompt: string;
      target: number;
      leftVal: number;
      rightVal: number;
      leftOp: '+' | '×';
      rightOp: '+' | '×';
    }> = [
      { frac: 0.30, kind: 'bond', prompt: 'MAKE 10!', target: 10, leftVal: 4, rightVal: 2, leftOp: '+', rightOp: '+' },
      allOps
        ? { frac: 0.66, kind: 'factor', prompt: 'SUPER 12!', target: 12, leftVal: 2, rightVal: 3, leftOp: '×', rightOp: '×' }
        : { frac: 0.66, kind: 'bond', prompt: 'MAKE 10!', target: 10, leftVal: 3, rightVal: 5, leftOp: '+', rightOp: '+' },
      { frac: 0.81, kind: 'bond', prompt: 'MAKE 10!', target: 10, leftVal: 1, rightVal: 4, leftOp: '+', rightOp: '+' },
    ];
    bondForks.forEach((bf, idx) => {
      const feature: TrackFeature = {
        id: `fork-choice-rally-${idx + 1}`,
        type: 'fork-choice',
        z: this.length * bf.frac,
        laneX: 0,
        value: bf.target,
        label: bf.prompt,
        triggered: false,
        forkKind: bf.kind,
        forkPrompt: bf.prompt,
        forkTarget: bf.target,
        forkLeftValue: bf.leftVal,
        forkRightValue: bf.rightVal,
        forkLeftOp: bf.leftOp,
        forkRightOp: bf.rightOp,
      };
      this.features.push(feature);
      this.buildForkChoiceGate(feature);
    });

    // When raceMathOps === 'all-ops', interleave side-lane multiply/divide portals & array morph floor pads
    if (allOps) {
      const opPortals: Array<{
        frac: number;
        type: 'multiply-gate' | 'divide-gate';
        laneX: number;
        value: number;
      }> = isLong || isMedium
        ? [
            { frac: 0.16, type: 'multiply-gate', laneX: -0.46, value: 2 },
            { frac: 0.34, type: 'divide-gate', laneX: 0.46, value: 2 },
            { frac: 0.56, type: 'multiply-gate', laneX: -0.46, value: 3 },
            { frac: 0.74, type: 'divide-gate', laneX: 0.46, value: 3 },
            { frac: 0.87, type: 'multiply-gate', laneX: -0.46, value: 2 },
          ]
        : [
            { frac: 0.16, type: 'multiply-gate', laneX: -0.46, value: 2 },
            { frac: 0.34, type: 'divide-gate', laneX: 0.46, value: 2 },
            { frac: 0.74, type: 'multiply-gate', laneX: -0.46, value: 3 },
          ];

      let multIdx = 0;
      let divIdx = 0;
      for (const op of opPortals) {
        const isMult = op.type === 'multiply-gate';
        const idx = isMult ? ++multIdx : ++divIdx;
        const id = `rally-${op.type}-${idx}`;
        const opSymbol = isMult ? '×' : '÷';
        const s = this.length * op.frac;

        this.features.push({
          id,
          type: op.type,
          z: s,
          laneX: op.laneX,
          value: op.value,
          label: `${opSymbol}${op.value}`,
          triggered: false,
        });

        const gateMesh = this.createMultiplyDivideGateMesh(isMult, op.value, 2.8);
        const sample = this.sampleAt(s);
        this.orientToTrack(gateMesh, sample);
        gateMesh.position.addScaledVector(sample.right, op.laneX * this.roadHalfWidth);
        this.group.add(gateMesh);
        this.featureMeshes.set(id, gateMesh);
        this.addContactShadow(sample, op.laneX * this.roadHalfWidth - 2.8, 1.0);
        this.addContactShadow(sample, op.laneX * this.roadHalfWidth + 2.8, 1.0);
      }

      const rallyArrayPads: Array<{ frac: number; laneX: number; cols: number; rows: number }> = [
        { frac: 0.24, laneX: 0.35, cols: 2, rows: 6 },
        { frac: 0.69, laneX: -0.35, cols: 3, rows: 4 },
      ];
      rallyArrayPads.forEach((ap, idx) => {
        const feature: TrackFeature = {
          id: `rally-array-morph-${idx + 1}`,
          type: 'array-morph',
          z: this.length * ap.frac,
          laneX: ap.laneX,
          value: ap.cols * ap.rows,
          label: `${ap.cols} × ${ap.rows}`,
          triggered: false,
          arrayCols: ap.cols,
          arrayRows: ap.rows,
        };
        this.features.push(feature);
        this.buildArrayMorphPad(feature);
      });
    }

    // Iconic Double-Dipper Twin Dip Gates (-3)
    const dippers = [dip1S, dip2S];
    dippers.forEach((ds, idx) => {
      const id = `double-dipper-${idx + 1}`;
      this.features.push({
        id,
        type: 'double-dipper',
        z: ds,
        laneX: 0,
        value: 3,
        label: 'DOUBLE DIPPER!',
        triggered: false,
      });

      const dipArch = this.createDoubleDipperArch(idx + 1);
      const sample = this.sampleAt(ds);
      this.orientToTrack(dipArch, sample);
      this.group.add(dipArch);
      this.featureMeshes.set(id, dipArch);
      this.addContactShadow(sample, -(this.roadHalfWidth + 0.5), 1.3);
      this.addContactShadow(sample, this.roadHalfWidth + 0.5, 1.3);
    });

    // Mud Puddle splash zone (~0.85 * length) surrounded by cheering mini-Ones
    const mudId = 'mud-puddle-1';
    this.features.push({
      id: mudId,
      type: 'mud-puddle',
      z: mudS,
      laneX: 0,
      value: 1,
      label: 'SPLASH!',
      triggered: false,
    });
    const mudMesh = this.createMudPuddleMesh();
    const mudSample = this.sampleAt(mudS);
    this.orientToTrack(mudMesh, mudSample);
    this.group.add(mudMesh);
    this.featureMeshes.set(mudId, mudMesh);

    // Collectible Numberblobs in racing lines scaled by race length
    const blobCount = isLong ? 64 : isMedium ? 46 : 28;
    this.spawnBlobLine(blobCount, 60, this.length - 75, 0.68, 0.9);
  }

  private buildRebuildRallyFeatures(): void {
    const isLong = this.length >= 2400;
    const isMedium = !isLong && this.length >= 1500;

    // Zone banner introducing Rebuild Rally (always cleanly past s=66 Start Gantry)
    const introArch = this.createZoneBannerArch('DODGE & REBUILD!', '#F59E0B');
    this.orientToTrack(introArch, this.sampleAt(Math.max(this.length * 0.085, 94)));
    this.group.add(introArch);

    // 1. Golden-Amber & Emerald Rebuild Arches spanning the full road
    const archFracs = isLong
      ? [0.20, 0.40, 0.60, 0.80, 0.93]
      : isMedium
        ? [0.25, 0.50, 0.75, 0.92]
        : [0.33, 0.66, 0.90];
    const archPositions = archFracs.map((f) => this.length * f);

    archPositions.forEach((archS, idx) => {
      const id = `rebuild-gate-${idx + 1}`;
      this.features.push({
        id,
        type: 'rebuild-gate',
        z: archS,
        laneX: 0,
        value: 1,
        label: 'REBUILD!',
        triggered: false,
      });

      const gateMesh = this.createRebuildGateMesh(idx + 1);
      const sample = this.sampleAt(archS);
      this.orientToTrack(gateMesh, sample);
      this.group.add(gateMesh);
      this.featureMeshes.set(id, gateMesh);
      this.addContactShadow(sample, -(this.roadHalfWidth - 0.6), 1.4);
      this.addContactShadow(sample, this.roadHalfWidth - 0.6, 1.4);
    });

    // 2. Fair, joyful slalom of jumpable -1, -2, -3 Split-Bumpers (>= 22m clear of any Rebuild Arch)
    const rockCount = isLong ? 28 : isMedium ? 18 : 10;
    const slalomLanes = [-0.52, 0.0, 0.52, -0.35, 0.35];
    const dropValues = [1, 2, 1, 3, 2];
    const minS = 72;
    const maxS = this.length - 85;
    const rockPositions: number[] = [];

    let placedRocks = 0;
    for (let i = 0; i < rockCount * 2 && placedRocks < rockCount; i++) {
      const candidateS = THREE.MathUtils.lerp(minS, maxS, (i + 0.4) / (rockCount + 1));
      const tooCloseToArch = archPositions.some((as) => Math.abs(candidateS - as) < 22);
      const tooCloseToPrev = rockPositions.some((rs) => Math.abs(candidateS - rs) < 18);
      if (tooCloseToArch || tooCloseToPrev) continue;

      const laneX = slalomLanes[placedRocks % slalomLanes.length];
      const dropVal = dropValues[placedRocks % dropValues.length];
      const id = `rebuild-rock-${placedRocks + 1}`;

      this.features.push({
        id,
        type: 'rock',
        z: candidateS,
        laneX,
        value: dropVal,
        label: `-${dropVal}`,
        triggered: false,
      });

      const rockMesh = this.createRockHazardMesh(dropVal);
      const sample = this.sampleAt(candidateS);
      this.orientToTrack(rockMesh, sample);
      rockMesh.position.addScaledVector(sample.right, laneX * this.roadHalfWidth);
      this.group.add(rockMesh);
      this.featureMeshes.set(id, rockMesh);
      this.addContactShadow(sample, laneX * this.roadHalfWidth, 2.2);

      rockPositions.push(candidateS);
      placedRocks++;
    }

    // 3. Wooden Jump Ramps (4–8) placed cleanly away from Rebuild Arches & Split-Bumpers
    const desiredRamps = isLong ? 8 : isMedium ? 6 : 4;
    const rampLanes = [-0.4, 0.4, 0.0];
    let placedRamps = 0;
    for (let i = 0; i < desiredRamps * 3 && placedRamps < desiredRamps; i++) {
      const candidateS = THREE.MathUtils.lerp(82, this.length - 95, (i + 0.5) / (desiredRamps * 2));
      const nearArch = archPositions.some((as) => Math.abs(candidateS - as) < 20);
      const nearRock = rockPositions.some((rs) => Math.abs(candidateS - rs) < 14);
      if (nearArch || nearRock) continue;

      const laneX = rampLanes[placedRamps % rampLanes.length];
      const id = `rebuild-ramp-${placedRamps + 1}`;
      this.features.push({
        id,
        type: 'ramp',
        z: candidateS,
        laneX,
        value: 1,
        label: 'JUMP!',
        triggered: false,
      });

      const rampMesh = this.createJumpRampMesh();
      const sample = this.sampleAt(candidateS);
      this.orientToTrack(rampMesh, sample);
      rampMesh.position.addScaledVector(sample.right, laneX * this.roadHalfWidth);
      this.group.add(rampMesh);
      this.featureMeshes.set(id, rampMesh);
      this.addContactShadow(sample, laneX * this.roadHalfWidth, 3.1);
      placedRamps++;
    }

    // 4. Cheerful collectible Numberblobs weaving through the course
    const blobCount = isLong ? 66 : isMedium ? 48 : 30;
    this.spawnBlobLine(blobCount, 55, this.length - 70, 0.65, 0.7);
  }

  private createRebuildGateMesh(gateIndex = 1): THREE.Group {
    const g = new THREE.Group();
    const span = this.roadHalfWidth - 0.6;

    const emeraldMat = new THREE.MeshStandardMaterial({
      color: '#10B981',
      emissive: '#059669',
      emissiveIntensity: 0.35,
      roughness: 0.24,
      metalness: 0.12,
    });
    const amberMat = new THREE.MeshStandardMaterial({
      color: '#F59E0B',
      emissive: '#D97706',
      emissiveIntensity: 0.3,
      roughness: 0.24,
      metalness: 0.25,
    });
    const goldHdrMat = new THREE.MeshStandardMaterial({
      color: '#FFF8E1',
      emissive: '#FFB300',
      emissiveIntensity: 1.95,
      roughness: 0.14,
      metalness: 0.25,
    });
    const emeraldHdrMat = new THREE.MeshStandardMaterial({
      color: '#D1FAE5',
      emissive: '#10B981',
      emissiveIntensity: 1.85,
      roughness: 0.16,
      metalness: 0.15,
    });

    // Golden/emerald double-pillar repair arch spanning the full road
    for (const side of [-1, 1]) {
      const outerPillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.46, 0.62, 8.2, 16),
        emeraldMat
      );
      outerPillar.position.set(side * span, 4.1, 0);
      outerPillar.castShadow = true;
      g.add(outerPillar);

      const innerPillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.32, 7.6, 12),
        amberMat
      );
      innerPillar.position.set(side * (span - 0.95), 3.8, 0);
      innerPillar.castShadow = true;
      g.add(innerPillar);

      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(1.9, 0.55, 1.35),
        amberMat
      );
      plinth.position.set(side * (span - 0.45), 0.275, 0);
      g.add(plinth);

      const beaconOrb = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), goldHdrMat);
      beaconOrb.position.set(side * span, 8.35, 0);
      g.add(beaconOrb);

      const collarRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.56, 0.1, 8, 20),
        emeraldHdrMat
      );
      collarRing.rotation.x = Math.PI / 2;
      collarRing.position.set(side * span, 5.2, 0);
      g.add(collarRing);
    }

    // Dual golden-amber & emerald arch span
    const outerArch = new THREE.Mesh(
      new THREE.TorusGeometry(span, 0.42, 12, 32, Math.PI),
      amberMat
    );
    outerArch.position.y = 7.7;
    outerArch.scale.y = 0.42;
    g.add(outerArch);

    const innerNeonArch = new THREE.Mesh(
      new THREE.TorusGeometry(span - 0.72, 0.16, 10, 32, Math.PI),
      goldHdrMat
    );
    innerNeonArch.position.y = 7.62;
    innerNeonArch.scale.y = 0.42;
    g.add(innerNeonArch);

    // Overhead REBUILD ARCH banner header
    const bannerCanvas = document.createElement('canvas');
    bannerCanvas.width = 512;
    bannerCanvas.height = 128;
    const bCtx = bannerCanvas.getContext('2d');
    if (bCtx) {
      bCtx.fillStyle = '#065F46';
      bCtx.fillRect(0, 0, 512, 128);
      bCtx.strokeStyle = '#FBBF24';
      bCtx.lineWidth = 12;
      bCtx.strokeRect(8, 8, 496, 112);
      bCtx.fillStyle = '#FEF08A';
      bCtx.font = '900 46px "Fredoka", "Nunito", sans-serif';
      bCtx.textAlign = 'center';
      bCtx.textBaseline = 'middle';
      bCtx.fillText('REBUILD ARCH', 256, 66);
    }
    const bannerTex = new THREE.CanvasTexture(bannerCanvas);
    bannerTex.colorSpace = THREE.SRGBColorSpace;
    const bannerMat = new THREE.MeshBasicMaterial({ map: bannerTex, side: THREE.FrontSide });
    const bannerGeom = new THREE.PlaneGeometry(9.4, 2.25);

    const frontBanner = new THREE.Mesh(bannerGeom, bannerMat);
    frontBanner.rotation.y = Math.PI;
    frontBanner.position.set(0, 10.75, -0.05);
    g.add(frontBanner);

    const backBanner = new THREE.Mesh(bannerGeom, bannerMat);
    backBanner.position.set(0, 10.75, 0.05);
    g.add(backBanner);

    // Glowing "+ ?" rotating golden cube emblem suspended in center
    const cubeCanvas = document.createElement('canvas');
    cubeCanvas.width = 256;
    cubeCanvas.height = 256;
    const cCtx = cubeCanvas.getContext('2d');
    if (cCtx) {
      const grad = cCtx.createLinearGradient(0, 0, 256, 256);
      grad.addColorStop(0, '#FDE047');
      grad.addColorStop(0.55, '#F59E0B');
      grad.addColorStop(1, '#10B981');
      cCtx.fillStyle = grad;
      cCtx.fillRect(0, 0, 256, 256);
      cCtx.strokeStyle = '#FFFFFF';
      cCtx.lineWidth = 18;
      cCtx.strokeRect(12, 12, 232, 232);
      cCtx.fillStyle = '#FFFFFF';
      cCtx.font = '900 108px "Fredoka", "Nunito", sans-serif';
      cCtx.textAlign = 'center';
      cCtx.textBaseline = 'middle';
      cCtx.strokeStyle = '#78350F';
      cCtx.lineWidth = 14;
      cCtx.strokeText('+ ?', 128, 134);
      cCtx.fillText('+ ?', 128, 134);
    }
    const cubeTex = new THREE.CanvasTexture(cubeCanvas);
    cubeTex.colorSpace = THREE.SRGBColorSpace;
    const cubeMat = new THREE.MeshStandardMaterial({
      map: cubeTex,
      emissive: '#F59E0B',
      emissiveMap: cubeTex,
      emissiveIntensity: 1.55,
      roughness: 0.18,
      metalness: 0.2,
    });

    const emblemGroup = new THREE.Group();
    emblemGroup.position.set(0, 7.25, 0);
    const cubeEmblem = new THREE.Mesh(new THREE.BoxGeometry(2.35, 2.35, 2.35), cubeMat);
    cubeEmblem.rotation.set(0.25, Math.PI / 4, 0.18);
    emblemGroup.add(cubeEmblem);

    const emblemHalo = new THREE.Mesh(
      new THREE.TorusGeometry(2.35, 0.14, 10, 32),
      emeraldHdrMat
    );
    emblemGroup.add(emblemHalo);
    g.add(emblemGroup);

    this.animatedBadges.push({
      mesh: emblemGroup,
      baseY: 7.25,
      phase: gateIndex * 0.85,
      spin: true,
    });

    // Glowing emerald & gold road restore strip underneath arch
    const stripCanvas = document.createElement('canvas');
    stripCanvas.width = 512;
    stripCanvas.height = 192;
    const sCtx = stripCanvas.getContext('2d');
    if (sCtx) {
      sCtx.fillStyle = 'rgba(16, 185, 129, 0.34)';
      sCtx.fillRect(0, 0, 512, 192);
      sCtx.strokeStyle = '#FBBF24';
      sCtx.lineWidth = 14;
      sCtx.strokeRect(8, 8, 496, 176);
      sCtx.fillStyle = '#FEF08A';
      sCtx.font = '900 72px "Fredoka", "Nunito", sans-serif';
      sCtx.textAlign = 'center';
      sCtx.textBaseline = 'middle';
      sCtx.fillText('REBUILD + ?', 256, 98);
    }
    const stripTex = new THREE.CanvasTexture(stripCanvas);
    stripTex.colorSpace = THREE.SRGBColorSpace;
    const stripMat = new THREE.MeshStandardMaterial({
      map: stripTex,
      emissive: '#10B981',
      emissiveMap: stripTex,
      emissiveIntensity: 1.65,
      transparent: true,
      roughness: 0.35,
      depthWrite: false,
    });
    const roadStrip = new THREE.Mesh(new THREE.PlaneGeometry(span * 1.75, 4.6), stripMat);
    roadStrip.rotation.set(-Math.PI / 2, 0, Math.PI);
    roadStrip.position.set(0, 0.05, 0);
    roadStrip.userData.skipAO = true;
    g.add(roadStrip);

    return g;
  }

  public buildForkChoiceGate(feature: TrackFeature): void {
    // 1. Overhead Prompt Banner Arch 40m ahead of feature.z
    const promptS = Math.max(24, feature.z - 40);
    const promptSample = this.sampleAt(promptS);
    const promptGroup = new THREE.Group();
    this.orientToTrack(promptGroup, promptSample);

    const span = this.roadHalfWidth + 0.7;
    const accentHex =
      feature.forkKind === 'subitize'
        ? '#FF7043'
        : feature.forkKind === 'bond'
          ? '#00C853'
          : '#7C4DFF';

    const postMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.3 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#FFD54F',
      emissive: '#FFB300',
      emissiveIntensity: 0.35,
      roughness: 0.25,
      metalness: 0.3,
    });

    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.54, 7.8, 12), postMat);
      post.position.set(side * span, 3.9, 0);
      post.castShadow = true;
      promptGroup.add(post);

      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.65, 10, 8), goldMat);
      cap.position.set(side * span, 8.0, 0);
      promptGroup.add(cap);
      this.addContactShadow(promptSample, side * span, 1.1);
    }

    const bannerCanvas = document.createElement('canvas');
    bannerCanvas.width = 640;
    bannerCanvas.height = 192;
    const bCtx = bannerCanvas.getContext('2d');
    if (bCtx) {
      bCtx.fillStyle = '#1E293B';
      bCtx.fillRect(0, 0, 640, 192);
      bCtx.strokeStyle = '#FFD54F';
      bCtx.lineWidth = 14;
      bCtx.strokeRect(10, 10, 620, 172);

      if (feature.forkKind === 'subitize' && feature.forkVisualCount) {
        const dotCount = feature.forkVisualCount;
        const dotColors = ['#FF5252', '#FFB300', '#4CAF50', '#29B6F6', '#AB47BC'];
        const spacing = 74;
        const startX = 320 - ((dotCount - 1) * spacing) * 0.5;
        for (let d = 0; d < dotCount; d++) {
          bCtx.fillStyle = dotColors[d % dotColors.length];
          bCtx.beginPath();
          bCtx.arc(startX + d * spacing, 118, 26, 0, Math.PI * 2);
          bCtx.fill();
          bCtx.lineWidth = 5;
          bCtx.strokeStyle = '#FFFFFF';
          bCtx.stroke();
        }
        bCtx.fillStyle = '#FFF59D';
        bCtx.font = '900 38px "Fredoka", sans-serif';
        bCtx.textAlign = 'center';
        bCtx.textBaseline = 'middle';
        bCtx.fillText(feature.forkPrompt ?? 'HOW MANY?', 320, 48);
      } else {
        bCtx.fillStyle = '#FFFFFF';
        bCtx.font = '900 64px "Fredoka", sans-serif';
        bCtx.textAlign = 'center';
        bCtx.textBaseline = 'middle';
        bCtx.fillText(feature.forkPrompt ?? 'CHOOSE!', 320, 96);
      }
    }
    const bannerTex = new THREE.CanvasTexture(bannerCanvas);
    bannerTex.colorSpace = THREE.SRGBColorSpace;
    const bannerMat = new THREE.MeshBasicMaterial({ map: bannerTex, side: THREE.FrontSide });
    const bannerGeom = new THREE.PlaneGeometry(11.0, 3.3);

    const frontSign = new THREE.Mesh(bannerGeom, bannerMat);
    frontSign.rotation.y = Math.PI;
    frontSign.position.set(0, 8.6, -0.05);
    promptGroup.add(frontSign);

    const backSign = new THREE.Mesh(bannerGeom, bannerMat);
    backSign.position.set(0, 8.6, 0.05);
    promptGroup.add(backSign);
    this.group.add(promptGroup);

    // 2. Two wide glowing choice portals at feature.z (laneX = -0.48 and +0.48) with NO center pillar at x = 0!
    const gateSample = this.sampleAt(feature.z);
    const gateRoot = new THREE.Group();
    this.orientToTrack(gateRoot, gateSample);

    const leftVal = feature.forkLeftValue ?? 2;
    const rightVal = feature.forkRightValue ?? 3;
    const leftText = feature.forkLeftOp ? `${feature.forkLeftOp}${leftVal}` : `${leftVal}`;
    const rightText = feature.forkRightOp ? `${feature.forkRightOp}${rightVal}` : `${rightVal}`;

    const portals: Array<{ laneNorm: number; label: string; color: string; glow: string }> = [
      { laneNorm: -0.48, label: leftText, color: '#29B6F6', glow: '#00E5FF' },
      { laneNorm: 0.48, label: rightText, color: '#FF7043', glow: '#FFCA28' },
    ];

    const halfPortalW = 3.6; // Leaves a wide clear gap around x = 0 with zero center blocking pillar
    for (const p of portals) {
      const pGroup = new THREE.Group();
      pGroup.position.set(p.laneNorm * this.roadHalfWidth, 0, 0);

      const frameMat = new THREE.MeshStandardMaterial({
        color: p.color,
        emissive: p.glow,
        emissiveIntensity: 0.4,
        roughness: 0.22,
      });
      const neonMat = new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        emissive: p.glow,
        emissiveIntensity: 1.9,
        roughness: 0.14,
      });

      // Outer post only on the outer shoulder side + light inner guide post away from x=0
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 5.2, 12), frameMat);
        post.position.set(side * halfPortalW, 2.6, 0);
        post.castShadow = true;
        pGroup.add(post);

        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), neonMat);
        cap.position.set(side * halfPortalW, 5.3, 0);
        pGroup.add(cap);
        this.addContactShadow(gateSample, p.laneNorm * this.roadHalfWidth + side * halfPortalW, 0.8);
      }

      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(halfPortalW, 0.24, 10, 28, Math.PI),
        neonMat
      );
      arch.position.y = 5.2;
      arch.scale.y = 0.65;
      pGroup.add(arch);

      const curtainMat = new THREE.MeshBasicMaterial({
        color: p.glow,
        transparent: true,
        opacity: 0.12,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const curtain = new THREE.Mesh(
        new THREE.CircleGeometry(halfPortalW - 0.25, 22, 0, Math.PI),
        curtainMat
      );
      curtain.position.y = 5.15;
      curtain.scale.y = 0.63;
      pGroup.add(curtain);

      // Choice medallion badge
      const cCanvas = document.createElement('canvas');
      cCanvas.width = 256;
      cCanvas.height = 256;
      const cCtx = cCanvas.getContext('2d');
      if (cCtx) {
        cCtx.fillStyle = '#FFFFFF';
        cCtx.beginPath();
        cCtx.arc(128, 128, 118, 0, Math.PI * 2);
        cCtx.fill();
        cCtx.fillStyle = p.color;
        cCtx.beginPath();
        cCtx.arc(128, 128, 98, 0, Math.PI * 2);
        cCtx.fill();
        cCtx.fillStyle = '#FFFFFF';
        cCtx.font = '900 112px "Fredoka", sans-serif';
        cCtx.textAlign = 'center';
        cCtx.textBaseline = 'middle';
        cCtx.fillText(p.label, 128, 134);
      }
      const cTex = new THREE.CanvasTexture(cCanvas);
      cTex.colorSpace = THREE.SRGBColorSpace;
      const cMat = new THREE.MeshBasicMaterial({
        map: cTex,
        transparent: true,
        side: THREE.FrontSide,
      });
      const badgeGroup = new THREE.Group();
      const badgeY = 5.2 + halfPortalW * 0.65;
      badgeGroup.position.set(0, badgeY, 0);
      const cGeom = new THREE.CircleGeometry(1.45, 24);
      const frontB = new THREE.Mesh(cGeom, cMat);
      frontB.rotation.y = Math.PI;
      frontB.position.z = -0.04;
      const backB = new THREE.Mesh(cGeom, cMat);
      backB.position.z = 0.04;
      badgeGroup.add(frontB, backB);
      pGroup.add(badgeGroup);

      this.animatedBadges.push({
        mesh: badgeGroup,
        baseY: badgeY,
        phase: feature.z * 0.05 + p.laneNorm,
        spin: true,
      });

      gateRoot.add(pGroup);
    }

    this.group.add(gateRoot);
    this.featureMeshes.set(feature.id, gateRoot);
  }

  public buildArrayMorphPad(feature: TrackFeature): void {
    const cols = feature.arrayCols ?? 3;
    const rows = feature.arrayRows ?? 4;
    const sample = this.sampleAt(feature.z);
    const padGroup = new THREE.Group();
    this.orientToTrack(padGroup, sample);
    padGroup.position.addScaledVector(sample.right, feature.laneX * this.roadHalfWidth);
    padGroup.position.addScaledVector(sample.up, 0.06);

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 512, 512);
      const grad = ctx.createRadialGradient(256, 256, 30, 256, 256, 246);
      grad.addColorStop(0, 'rgba(0, 229, 255, 0.45)');
      grad.addColorStop(0.7, 'rgba(255, 213, 79, 0.32)');
      grad.addColorStop(1, 'rgba(0, 229, 255, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(16, 16, 480, 480, 64);
      ctx.fill();

      ctx.strokeStyle = '#FFD54F';
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.roundRect(24, 24, 464, 464, 56);
      ctx.stroke();

      // Mini array grid preview dots
      const cellS = 28;
      const gap = 8;
      const gridW = cols * cellS + (cols - 1) * gap;
      const gridH = rows * cellS + (rows - 1) * gap;
      const gx0 = 256 - gridW * 0.5;
      const gy0 = 158 - gridH * 0.5;
      ctx.fillStyle = '#84FFFF';
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          ctx.beginPath();
          ctx.roundRect(gx0 + c * (cellS + gap), gy0 + r * (cellS + gap), cellS, cellS, 6);
          ctx.fill();
        }
      }

      const label = `${cols} × ${rows}`;
      ctx.font = '900 124px "Fredoka", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 22;
      ctx.strokeText(label, 256, 365);
      ctx.fillStyle = '#FFF59D';
      ctx.fillText(label, 256, 365);
    }

    const padTex = new THREE.CanvasTexture(canvas);
    padTex.colorSpace = THREE.SRGBColorSpace;
    const padMat = new THREE.MeshStandardMaterial({
      map: padTex,
      emissive: '#00E5FF',
      emissiveMap: padTex,
      emissiveIntensity: 1.65,
      transparent: true,
      roughness: 0.25,
      depthWrite: false,
    });
    const padMesh = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 6.2), padMat);
    padMesh.rotation.set(-Math.PI / 2, 0, Math.PI);
    padMesh.userData.skipAO = true;
    padGroup.add(padMesh);

    const rimMat = new THREE.MeshStandardMaterial({
      color: '#FFF59D',
      emissive: '#FFD600',
      emissiveIntensity: 1.85,
      roughness: 0.18,
    });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(3.25, 0.12, 8, 32), rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.04;
    padGroup.add(rim);

    this.group.add(padGroup);
    this.featureMeshes.set(feature.id, padGroup);
  }

  private createZoneBannerArch(title: string, accentHex: string): THREE.Group {
    const g = new THREE.Group();
    const postMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      roughness: 0.32,
    });
    const whiteMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      roughness: 0.3,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#FFD54F',
      roughness: 0.25,
      metalness: 0.35,
    });

    const span = this.roadHalfWidth + 0.7;
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.46, 0.6, 8.0, 14),
        postMat
      );
      post.position.set(side * span, 4.0, 0);
      post.castShadow = true;
      g.add(post);

      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 10), goldMat);
      cap.position.set(side * span, 8.2, 0);
      g.add(cap);
    }

    const crossbar = new THREE.Mesh(
      new THREE.BoxGeometry(span * 2 + 1.0, 0.55, 0.55),
      whiteMat
    );
    crossbar.position.set(0, 7.8, 0);
    g.add(crossbar);

    const signCanvas = document.createElement('canvas');
    signCanvas.width = 512;
    signCanvas.height = 144;
    const ctx = signCanvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = accentHex;
      ctx.fillRect(0, 0, 512, 144);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 10;
      ctx.strokeRect(8, 8, 496, 128);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 46px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(title, 256, 74);
    }
    const signTex = new THREE.CanvasTexture(signCanvas);
    signTex.colorSpace = THREE.SRGBColorSpace;
    const signMat = new THREE.MeshBasicMaterial({
      map: signTex,
      side: THREE.FrontSide,
    });
    const signGeom = new THREE.PlaneGeometry(9.2, 2.6);

    const frontBoard = new THREE.Mesh(signGeom, signMat);
    frontBoard.rotation.y = Math.PI;
    frontBoard.position.set(0, 9.2, -0.04);
    g.add(frontBoard);

    const backBoard = new THREE.Mesh(signGeom, signMat);
    backBoard.position.set(0, 9.2, 0.04);
    g.add(backBoard);

    return g;
  }

  private createRockHazardMesh(subtractVal: number): THREE.Group {
    const g = new THREE.Group();

    // 1. High-contrast yellow/black diagonal hazard chevron road pad underneath (y = 0.035, skipAO)
    const padCanvas = document.createElement('canvas');
    padCanvas.width = 256;
    padCanvas.height = 256;
    const pCtx = padCanvas.getContext('2d');
    if (pCtx) {
      pCtx.fillStyle = '#FACC15';
      pCtx.fillRect(0, 0, 256, 256);
      pCtx.fillStyle = '#111827';
      for (let offset = -256; offset < 512; offset += 48) {
        pCtx.beginPath();
        pCtx.moveTo(offset, 0);
        pCtx.lineTo(offset + 24, 0);
        pCtx.lineTo(offset - 232, 256);
        pCtx.lineTo(offset - 256, 256);
        pCtx.closePath();
        pCtx.fill();
      }
      pCtx.strokeStyle = '#EF4444';
      pCtx.lineWidth = 14;
      pCtx.strokeRect(7, 7, 242, 242);
    }
    const padTex = new THREE.CanvasTexture(padCanvas);
    padTex.colorSpace = THREE.SRGBColorSpace;
    const padMat = new THREE.MeshStandardMaterial({
      map: padTex,
      roughness: 0.45,
      metalness: 0.05,
    });
    const hazardPad = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6), padMat);
    hazardPad.rotation.x = -Math.PI / 2;
    hazardPad.position.y = 0.035;
    hazardPad.receiveShadow = true;
    hazardPad.userData.skipAO = true;
    g.add(hazardPad);

    // 2. Chunky sculpted or procedural boulders + glowing coral-red HDR bumper torus
    const rockMat = new THREE.MeshStandardMaterial({
      color: '#78909C',
      roughness: 0.78,
      flatShading: true,
    });
    const rockDark = new THREE.MeshStandardMaterial({
      color: '#546E7A',
      roughness: 0.85,
      flatShading: true,
    });
    const bumperNeonMat = new THREE.MeshStandardMaterial({
      color: '#FF8A80',
      emissive: '#FF5252',
      emissiveIntensity: 1.55,
      roughness: 0.18,
      metalness: 0.12,
    });
    this.rockMaterials.push(rockMat, rockDark);

    const rockPbr = AssetLibrary.getPbrSet('rock');
    if (rockPbr) {
      for (const rm of [rockMat, rockDark]) {
        rm.map = rockPbr.albedo;
        rm.normalMap = rockPbr.normal;
        rm.normalScale.set(0.75, 0.75);
        rm.roughnessMap = rockPbr.roughness;
        rm.flatShading = false;
      }
    }

    const boulderClone = AssetLibrary.getModelClone('boulder_split', {
      Mat_Rock: rockMat,
      Mat_Boulder: rockMat,
      Mat_Stone: rockMat,
      Mat_Dark: rockDark,
      Mat_Bumper: bumperNeonMat,
      Mat_Glow: bumperNeonMat,
    });

    if (boulderClone) {
      const bounds = getTrackModelBounds('boulder_split');
      if (bounds) {
        const s = 3.5 / Math.max(0.4, bounds.size.x, bounds.size.z);
        boulderClone.scale.setScalar(s);
        boulderClone.position.set(
          -bounds.center.x * s,
          -bounds.minY * s,
          -bounds.center.z * s
        );
      }
      g.add(boulderClone);
    } else {
      const mainBoulder = new THREE.Mesh(new THREE.DodecahedronGeometry(1.75, 1), rockMat);
      mainBoulder.scale.set(1.25, 0.92, 1.1);
      mainBoulder.position.y = 1.2;
      mainBoulder.castShadow = true;
      mainBoulder.receiveShadow = true;
      g.add(mainBoulder);

      const sideStone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), rockDark);
      sideStone.position.set(1.25, 0.65, 0.55);
      sideStone.castShadow = true;
      g.add(sideStone);
    }

    const bumperTorus = new THREE.Mesh(
      new THREE.TorusGeometry(2.15, 0.18, 10, 28),
      bumperNeonMat
    );
    bumperTorus.rotation.x = Math.PI / 2;
    bumperTorus.position.y = 0.48;
    bumperTorus.userData.skipAO = true;
    g.add(bumperTorus);

    // 3. Bold floating "-1 / -2 / -3" shield badge above rock
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 256;
    signCanvas.height = 256;
    const ctx = signCanvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(128, 128, 120, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#E53935';
      ctx.beginPath();
      ctx.arc(128, 128, 102, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 10;
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 116px "Fredoka", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeStyle = '#7F1D1D';
      ctx.lineWidth = 14;
      ctx.strokeText(`-${subtractVal}`, 128, 134);
      ctx.fillText(`-${subtractVal}`, 128, 134);
    }
    const signTex = new THREE.CanvasTexture(signCanvas);
    signTex.colorSpace = THREE.SRGBColorSpace;

    const signMat = new THREE.MeshBasicMaterial({
      map: signTex,
      transparent: true,
      side: THREE.FrontSide,
    });
    const signGroup = new THREE.Group();
    signGroup.position.set(0, 3.85, 0);

    const signGeom = new THREE.CircleGeometry(1.18, 24);
    const frontSign = new THREE.Mesh(signGeom, signMat);
    frontSign.rotation.y = Math.PI; // Faces approaching player (-tangent)
    frontSign.position.z = -0.02;
    signGroup.add(frontSign);

    const backSign = new THREE.Mesh(signGeom, signMat);
    backSign.position.z = 0.02;
    signGroup.add(backSign);

    g.add(signGroup);

    this.animatedBadges.push({
      mesh: signGroup,
      baseY: 3.85,
      phase: subtractVal * 1.2,
      spin: false,
    });

    return g;
  }

  private createMergeGateMesh(addVal: number): THREE.Group {
    const g = new THREE.Group();
    const emeraldMat = new THREE.MeshStandardMaterial({
      color: '#00E676',
      emissive: '#00C853',
      emissiveIntensity: 0.35,
      roughness: 0.22,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#FFD54F',
      emissive: '#FFA000',
      emissiveIntensity: 0.35,
      roughness: 0.2,
      metalness: 0.4,
    });
    const combineRingNeonMat = new THREE.MeshStandardMaterial({
      color: '#FFF59D',
      emissive: '#FFD600',
      emissiveIntensity: 1.92,
      roughness: 0.15,
      metalness: 0.2,
    });
    const emeraldGlowStripMat = new THREE.MeshStandardMaterial({
      color: '#B9F6CA',
      emissive: '#00E676',
      emissiveIntensity: 1.82,
      roughness: 0.16,
      metalness: 0.15,
    });

    const halfW = 3.2;
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.4, 5.2, 12),
        emeraldMat
      );
      post.position.set(side * halfW, 2.6, 0);
      post.castShadow = true;
      g.add(post);

      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.52, 12, 10), combineRingNeonMat);
      orb.position.set(side * halfW, 5.35, 0);
      g.add(orb);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.42, 0.08, 8, 20),
        combineRingNeonMat
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(side * halfW, 3.0, 0);
      g.add(ring);
    }

    const topBar = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 + 0.6, 0.5, 0.5), goldMat);
    topBar.position.set(0, 5.2, 0);
    g.add(topBar);

    const topGlowStrip = new THREE.Mesh(
      new THREE.BoxGeometry(halfW * 2 + 0.2, 0.14, 0.56),
      emeraldGlowStripMat
    );
    topGlowStrip.position.set(0, 5.2, 0);
    g.add(topGlowStrip);

    const signCanvas = document.createElement('canvas');
    signCanvas.width = 256;
    signCanvas.height = 256;
    const ctx = signCanvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#00C853';
      ctx.beginPath();
      ctx.arc(128, 128, 114, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 14;
      ctx.strokeStyle = '#FFD54F';
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 112px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`+${addVal}`, 128, 134);
    }
    const signTex = new THREE.CanvasTexture(signCanvas);
    signTex.colorSpace = THREE.SRGBColorSpace;

    const badgeMat = new THREE.MeshBasicMaterial({
      map: signTex,
      transparent: true,
      side: THREE.FrontSide,
    });
    const badgeGroup = new THREE.Group();
    badgeGroup.position.set(0, 4.1, 0);

    const badgeGeom = new THREE.CircleGeometry(1.35, 24);
    const frontBadge = new THREE.Mesh(badgeGeom, badgeMat);
    frontBadge.rotation.y = Math.PI; // Faces approaching player (-tangent)
    frontBadge.position.z = -0.03;
    badgeGroup.add(frontBadge);

    const backBadge = new THREE.Mesh(badgeGeom, badgeMat);
    backBadge.position.z = 0.03;
    badgeGroup.add(backBadge);

    const badgeHalo = new THREE.Mesh(
      new THREE.TorusGeometry(1.42, 0.12, 10, 28),
      combineRingNeonMat
    );
    badgeGroup.add(badgeHalo);

    g.add(badgeGroup);

    this.animatedBadges.push({
      mesh: badgeGroup,
      baseY: 4.1,
      phase: addVal * 1.1,
      spin: true,
    });

    return g;
  }

  private createDoubleDipperArch(dipNumber: number): THREE.Group {
    const g = new THREE.Group();
    const checkerTex = createCheckerTexture();
    checkerTex.wrapS = THREE.RepeatWrapping;
    checkerTex.wrapT = THREE.RepeatWrapping;
    checkerTex.repeat.set(5, 1);

    const archMat = new THREE.MeshStandardMaterial({ map: checkerTex, roughness: 0.35 });
    const orangeMat = new THREE.MeshStandardMaterial({
      color: '#FF7043',
      emissive: '#FF5722',
      emissiveIntensity: 0.2,
      roughness: 0.3,
    });

    const span = this.roadHalfWidth + 0.5;
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 7.5, 14), orangeMat);
      post.position.set(side * span, 3.75, 0);
      post.castShadow = true;
      g.add(post);
    }

    const banner = new THREE.Mesh(new THREE.BoxGeometry(span * 2 + 1.2, 1.8, 0.8), archMat);
    banner.position.set(0, 7.4, 0);
    g.add(banner);

    const signCanvas = document.createElement('canvas');
    signCanvas.width = 512;
    signCanvas.height = 160;
    const ctx = signCanvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FF6D00';
      ctx.fillRect(0, 0, 512, 160);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 12;
      ctx.strokeRect(8, 8, 496, 144);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 48px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`DOUBLE DIPPER ${dipNumber}!`, 256, 82);
    }
    const signTex = new THREE.CanvasTexture(signCanvas);
    signTex.colorSpace = THREE.SRGBColorSpace;
    const signMat = new THREE.MeshBasicMaterial({ map: signTex, side: THREE.FrontSide });
    const signGeom = new THREE.PlaneGeometry(9.6, 3.0);

    const frontBoard = new THREE.Mesh(signGeom, signMat);
    frontBoard.rotation.y = Math.PI; // Faces approaching player (-tangent)
    frontBoard.position.set(0, 9.6, -0.04);
    g.add(frontBoard);

    const backBoard = new THREE.Mesh(signGeom, signMat);
    backBoard.position.set(0, 9.6, 0.04);
    g.add(backBoard);

    return g;
  }

  private createMudPuddleMesh(): THREE.Group {
    const g = new THREE.Group();
    const mudTex = createMudTexture();
    const mudMat = new THREE.MeshStandardMaterial({
      map: mudTex,
      roughness: 0.16,
      metalness: 0.12,
    });

    const puddle = new THREE.Mesh(new THREE.CircleGeometry(1.0, 28), mudMat);
    puddle.rotation.x = -Math.PI / 2;
    puddle.scale.set(this.roadHalfWidth * 0.88, 6.2, 1);
    puddle.position.y = 0.05;
    puddle.receiveShadow = true;
    g.add(puddle);

    // Cheering mini-Ones on the banks of the mud puddle
    for (const side of [-1, 1]) {
      for (let k = -1; k <= 1; k += 2) {
        const miniOne = new THREE.Group();
        const block = new THREE.Mesh(
          new THREE.BoxGeometry(0.9, 0.9, 0.9),
          new THREE.MeshStandardMaterial({ color: '#E53935', roughness: 0.25 })
        );
        block.position.y = 0.45;
        block.castShadow = true;
        miniOne.add(block);
        miniOne.position.set(side * (this.roadHalfWidth + 2.4), 0.1, k * 2.2);
        miniOne.rotation.y = side === 1 ? -Math.PI / 2 : Math.PI / 2;
        g.add(miniOne);

        this.spectators.push({
          mesh: miniOne,
          baseY: 0.1,
          phase: (side + 2) + k,
          speed: 6.0,
        });
      }
    }

    return g;
  }

  public hideFeature(featureId: string): void {
    const obj = this.featureMeshes.get(featureId);
    if (obj) {
      obj.visible = false;
    }
  }

  public setFeatureTypeVisible(type: TrackFeatureType, visible: boolean): void {
    for (const f of this.features) {
      if (f.type === type) {
        const obj = this.featureMeshes.get(f.id);
        if (obj) {
          obj.visible = visible && !f.triggered;
        }
      }
    }
  }

  public update(dt: number, time: number): void {
    if (this.disposed) return;

    // Update vertex-wind sway shader uniform (flowers & tree canopies) & wet-road ripple timer
    this.windUniform.value = time;
    this.roadTimeUniform.value = time;

    // Rotate windmill blades
    for (const blades of this.windmills) {
      blades.rotation.z -= dt * 1.6;
    }

    // Spin golden finish trophy
    this.finishTrophy.rotation.y += dt * 1.4;
    this.finishTrophy.position.y = 2.05 + Math.sin(time * 2.6) * 0.22;

    // Bounce uncollected Numberblobs using cached baseY (zero sampleAt calls per frame!)
    for (let i = 0; i < this.blobPickups.length; i++) {
      const b = this.blobPickups[i];
      if (b.collected) {
        if (b.mesh.visible) b.mesh.visible = false;
        continue;
      }
      b.mesh.position.y = b.baseY + Math.sin(time * 4.2 + i * 0.65) * 0.22;
      b.mesh.rotation.y += dt * 1.3;
    }

    // Bounce cheering crowd spectators
    for (const sp of this.spectators) {
      sp.mesh.position.y = sp.baseY + Math.abs(Math.sin(time * sp.speed + sp.phase)) * 0.35;
    }

    // Pulse/spin gate badges
    for (const badge of this.animatedBadges) {
      const pulse = 1 + Math.sin(time * 3.4 + badge.phase) * 0.06;
      badge.mesh.scale.setScalar(pulse);
      badge.mesh.position.y = badge.baseY + Math.sin(time * 2.5 + badge.phase) * 0.18;
      if (badge.spin) {
        badge.mesh.rotation.y = Math.sin(time * 1.4 + badge.phase) * 0.35;
      }
    }

    // Animate stylized river water shader, cliffside waterfall shader, and plunge pool mist
    if (this.waterShaderMat) {
      this.waterShaderMat.uniforms.uTime.value = time;
    }
    if (this.waterfallShaderMat) {
      this.waterfallShaderMat.uniforms.uTime.value = time;
    }
    for (const m of this.waterfallMistSpheres) {
      const pulse = m.baseScale + Math.sin(time * 2.8 + m.phase) * 0.16;
      m.mesh.scale.set(pulse * 1.35, pulse * 0.75, pulse * 1.35);
    }

    // Animate drifting hot air balloons, cheering hero grandstands, and waterfall cliff glow
    for (const b of this.animBalloons) {
      b.mesh.position.set(
        b.basePos.x + Math.sin(time * 0.26 + b.phase) * 1.6,
        b.basePos.y + Math.sin(time * 0.68 + b.phase) * 1.35,
        b.basePos.z + Math.cos(time * 0.22 + b.phase) * 1.4
      );
      b.mesh.rotation.y += dt * 0.14;
    }
    for (const g of this.animGrandstands) {
      g.mesh.scale.y = g.baseScaleY * (1 + Math.abs(Math.sin(time * 5.0 + g.phase)) * 0.028);
    }
    for (const wf of this.animWaterfallMats) {
      wf.mat.emissiveIntensity = 0.45 + Math.sin(time * 4.5 + wf.phase) * 0.28;
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    RallyTrack.activeTracks.delete(this);

    const geometries = new Set<THREE.BufferGeometry>(this.extraDisposableGeometries);
    const materials = new Set<THREE.Material>(this.extraDisposableMaterials);
    const textures = new Set<THREE.Texture>(this.extraDisposableTextures);

    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
        if (obj.geometry && !AssetLibrary.isSharedAsset(obj.geometry)) {
          geometries.add(obj.geometry);
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m && !AssetLibrary.isSharedAsset(m)) materials.add(m);
        }
      }
    });

    if (this.buntingResources) {
      geometries.add(this.buntingResources.poleGeom);
      geometries.add(this.buntingResources.capGeom);
      geometries.add(this.buntingResources.flagGeom);
      geometries.add(this.buntingResources.cordSegGeom);
      materials.add(this.buntingResources.poleMat);
      materials.add(this.buntingResources.cordMat);
      materials.add(this.buntingResources.goldMat);
      materials.add(this.buntingResources.flagInstMat);
    }
    if (this.windmillResources) {
      geometries.add(this.windmillResources.towerGeom);
      geometries.add(this.windmillResources.collarGeom);
      geometries.add(this.windmillResources.roofGeom);
      geometries.add(this.windmillResources.hubGeom);
      geometries.add(this.windmillResources.armSpokeGeom);
      geometries.add(this.windmillResources.sailGeom);
      materials.add(this.windmillResources.whiteMat);
      materials.add(this.windmillResources.darkTrimMat);
    }
    if (this.waterShaderMat) {
      materials.add(this.waterShaderMat);
    }
    if (this.waterfallShaderMat) {
      materials.add(this.waterfallShaderMat);
    }
    if (this.startLightMats) {
      materials.add(this.startLightMats.red);
      materials.add(this.startLightMats.amber);
      materials.add(this.startLightMats.green);
    }

    for (const geom of geometries) {
      if (!AssetLibrary.isSharedAsset(geom)) {
        geom.dispose();
      }
    }
    for (const mat of materials) {
      const anyMat = mat as unknown as {
        map?: THREE.Texture | null;
        bumpMap?: THREE.Texture | null;
        normalMap?: THREE.Texture | null;
        roughnessMap?: THREE.Texture | null;
        emissiveMap?: THREE.Texture | null;
      };
      if (anyMat.map && !AssetLibrary.isSharedAsset(anyMat.map)) textures.add(anyMat.map);
      if (anyMat.bumpMap && !AssetLibrary.isSharedAsset(anyMat.bumpMap)) textures.add(anyMat.bumpMap);
      if (anyMat.normalMap && !AssetLibrary.isSharedAsset(anyMat.normalMap)) textures.add(anyMat.normalMap);
      if (anyMat.roughnessMap && !AssetLibrary.isSharedAsset(anyMat.roughnessMap)) {
        textures.add(anyMat.roughnessMap);
      }
      if (anyMat.emissiveMap && !AssetLibrary.isSharedAsset(anyMat.emissiveMap)) {
        textures.add(anyMat.emissiveMap);
      }
      if (!AssetLibrary.isSharedAsset(mat)) {
        mat.dispose();
      }
    }
    for (const tex of textures) {
      if (!AssetLibrary.isSharedAsset(tex)) {
        tex.dispose();
      }
    }

    this.buntingResources = null;
    this.windmillResources = null;
    this.waterShaderMat = null;
    this.waterfallShaderMat = null;
    this.waterfallMistSpheres = [];
    this.startLightMats = null;
    this.roadMaterial = null;
    this.grassMaterial = null;
    this.cliffMaterials = [];
    this.rockMaterials = [];
    this.woodMaterials = [];
    this.rampDeckMaterials = [];
    this.treesGroup = null;
    this.gpBarriersGroup = null;
    this.gpBarrierTransforms = [];
    this.coneMesh = null;
    this.conesMutable.length = 0;
    this.contactShadowSpecs = [];
    this.extraDisposableGeometries = [];
    this.extraDisposableMaterials = [];
    this.extraDisposableTextures = [];
    this.featureMeshes.clear();
    this.blobPickups = [];
    this.windmills = [];
    this.animatedBadges = [];
    this.spectators = [];
    this.aliveHeroPropsGroup = null;
    this.animBalloons = [];
    this.animGrandstands = [];
    this.animWaterfallMats = [];
  }
}
