import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  EXPLORE_CHEST_SPOTS,
  EXPLORE_FOUNTAIN_POS,
  EXPLORE_MORPH_PAD_POS,
  EXPLORE_NPCS,
  EXPLORE_RAMPS,
} from '../data/exploreCurriculum';
import { isSoftwareGpuDetected } from '../platform/capabilities';
import type { ExploreNpcId, ExploreNpcSpec } from '../types/game';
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

interface ExploreMiniBuddy {
  rig: NumberblockRig;
  shadowMesh: THREE.Mesh;
  angle: number;
  radius: number;
  angularSpeed: number;
  phase: number;
  currentYaw: number;
  greetCooldown: number;
  isWaving: boolean;
}

interface ExploreBalloon {
  group: THREE.Group;
  angle: number;
  radius: number;
  baseY: number;
  speed: number;
  phase: number;
}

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

export class ExploreWorld {
  public readonly root = new THREE.Group();
  public readonly colliders: ExploreCollider[] = [];
  public readonly blobs: ExploreBlobPickup[] = [];

  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly ownedTextures: THREE.Texture[] = [];
  private readonly ownedRigs: NumberblockRig[] = [];

  private readonly npcs: ExploreNpcActor[] = [];
  private readonly chests: ExploreChestActor[] = [];
  private readonly miniBuddies: ExploreMiniBuddy[] = [];
  private readonly balloons: ExploreBalloon[] = [];

  private waterShaderMat: THREE.ShaderMaterial | null = null;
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
  private readonly treePlacements: Array<{ x: number; z: number; scale: number; rotY: number; isOak: boolean; colorIdx: number }> = [];

  private grassMaterial: THREE.MeshStandardMaterial | null = null;
  private cobbleMaterial: THREE.MeshStandardMaterial | null = null;
  private hasPbrApplied = false;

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

  constructor() {
    this.root.name = 'explore-numberland-island';

    this.buildOceanWaterSkirt();
    this.buildIslandTerrain();
    this.buildCobblestoneRoads();
    this.buildCentralFountain();
    this.buildMagicMorphPad();
    this.buildStuntRamps();
    this.buildBiomeLandmarks();
    this.buildTreesAndFlowers();
    this.buildSkyBalloons();
    this.buildNpcs();
    this.buildMysteryChests();
    this.buildCollectibleBlobs();
    this.buildWanderingMiniOnes();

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
  // Terrain Height & Collision Queries (zero allocations!)
  // =========================================================================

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
    if (r > 88.0) {
      const t = THREE.MathUtils.clamp((r - 88.0) / 16.0, 0, 1);
      const s = t * t * (3 - 2 * t);
      y -= 1.85 * s;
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

  public sampleTerrainHeight(x: number, z: number): number {
    let h = this.sampleBaseGroundHeight(x, z);
    const rampSample = this.getRampInfoAt(x, z);
    if (rampSample && rampSample.surfaceY > h) {
      h = rampSample.surfaceY;
    }
    return h;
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

  // =========================================================================
  // Texture Generators (crisp mipmapped canvas textures)
  // =========================================================================

  private createCobbleTexture(): THREE.CanvasTexture {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const rand = mulberry32(8192);

    if (ctx) {
      // Warm cream-sandstone mortar base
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

  // =========================================================================
  // Island Terrain & Water Construction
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

          float shallow = 1.0 - smoothstep(95.0, 142.0, r);
          vec3 col = mix(uDeepColor, uShallowColor, clamp(shallow * 0.8 + nA * 0.2, 0.0, 1.0));
          col = mix(col, uFoamColor, caustic * 0.34);

          // Animated shoreline surf lapping around the island shore (r ~ 98m)
          float shoreWave = sin(atan(vWorldPos.z, vWorldPos.x) * 14.0 + uTime * 1.9) * 0.85;
          float shoreDist = abs(r - (99.0 + shoreWave));
          float shoreFoam = 1.0 - smoothstep(0.25, 2.4, shoreDist);
          col = mix(col, uFoamColor, shoreFoam * 0.85);

          // Subtle sky Fresnel sparkle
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
  }

  private buildIslandTerrain(): void {
    const radialSegs = 96;
    const ringSegs = 36;
    const maxRadius = 110; // 220m x 220m island footprint

    const vertCount = (ringSegs + 1) * (radialSegs + 1);
    const positions = new Float32Array(vertCount * 3);
    const colors = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices: number[] = [];

    const lushMeadow = new THREE.Color('#80DB68');
    const sunlitMeadow = new THREE.Color('#97E672');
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
          tmpCol.copy(lushMeadow).lerp(sunlitMeadow, wave * 0.5);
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
    // Recompute planar UVs so cobblestones tile cleanly around the ring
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

    // Warm stone curb borders on inner & outer edge of ring road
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

    // 3. Cross-Island Pathways (North, South, East, West) + South Kart Spawn Apron
    const buildPathStrip = (x0: number, z0: number, x1: number, z1: number, width: number) => {
      const dx = x1 - x0;
      const dz = z1 - z0;
      const len = Math.hypot(dx, dz);
      const geo = this.trackGeo(new THREE.PlaneGeometry(width, len, 1, 10));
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

    // Cardinal spokes from central plaza edge (14.4m) to inner ring road edge (48.7m)
    buildPathStrip(0, -14.4, 0, -48.7, 7.2);
    buildPathStrip(0, 14.4, 0, 48.7, 7.2);
    buildPathStrip(-14.4, 0, -48.7, 0, 7.2);
    buildPathStrip(14.4, 0, 48.7, 0, 7.2);
    // North Rainbow Overlook spur & South harbor spur
    buildPathStrip(0, -59.3, 0, -68.5, 6.4);
    buildPathStrip(0, 59.3, 0, 65.5, 8.2);
  }

  private buildCentralFountain(): void {
    const fx = EXPLORE_FOUNTAIN_POS.x;
    const fz = EXPLORE_FOUNTAIN_POS.z;
    const fy = this.sampleBaseGroundHeight(fx, fz);

    const fountain = new THREE.Group();
    fountain.position.set(fx, fy, fz);

    const marbleMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#F8FAFC',
        roughness: 0.36,
        metalness: 0.08,
      })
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

    // Outer stepped basin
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

    // Swirling azure water shader inside basin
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

    // Tiered central golden column & upper basin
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

    // Floating Golden Star Crystal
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

    // 6 cascading azure water jet arcs around the upper bowl
    const jetMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: '#B2EBF2',
        transparent: true,
        opacity: 0.72,
      })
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
    this.colliders.push({
      x: fx,
      z: fz,
      radius: 4.85,
      kind: 'fountain',
    });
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

    // Pulsing concentric rainbow HDR rings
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

    // 6 corner crystal pylons around hexagon vertices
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

    // Floating holographic numeral pillar above center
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

  private buildStuntRamps(): void {
    const rampTex = this.trackTex(createWoodRampTexture());
    const arrowTex = this.createArrowDecalTexture();

    const deckMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: rampTex,
        roughness: 0.48,
      })
    );
    const railMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FFB300',
        roughness: 0.34,
      })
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

      // Side wedge shape in YZ plane extruded across width
      const shape = new THREE.Shape();
      shape.moveTo(-hl, 0);
      shape.lineTo(hl, 0);
      shape.lineTo(hl, h);
      shape.closePath();

      const bodyGeo = this.trackGeo(
        new THREE.ExtrudeGeometry(shape, {
          depth: r.width - 0.16,
          bevelEnabled: false,
        })
      );
      bodyGeo.translate(0, 0, -(r.width - 0.16) * 0.5);
      // Rotate so shape X maps to local +Z (entry -hl -> launch +hl)
      const bodyMesh = new THREE.Mesh(bodyGeo, railMat);
      bodyMesh.rotation.y = -Math.PI / 2;
      bodyMesh.castShadow = true;
      bodyMesh.receiveShadow = true;
      group.add(bodyMesh);

      // Sloped wooden deck plane on top with chevrons pointing toward +Z
      const slopeLen = Math.hypot(r.length, h);
      const slopeAngle = Math.atan2(h, r.length);
      const deckGeo = this.trackGeo(new THREE.PlaneGeometry(r.width - 0.24, slopeLen));
      const deckMesh = new THREE.Mesh(deckGeo, deckMat);
      deckMesh.position.set(0, h * 0.5 + 0.02, 0);
      deckMesh.rotation.order = 'YXZ';
      // Flip plane horizontal with +Y upward (tilted up toward +Z)
      deckMesh.rotation.x = -Math.PI / 2 - slopeAngle;
      deckMesh.rotation.z = Math.PI;
      deckMesh.receiveShadow = true;
      group.add(deckMesh);

      // Glowing side guard rails
      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(
          this.trackGeo(new THREE.BoxGeometry(0.24, 0.28, slopeLen)),
          glowMat
        );
        rail.position.set(side * (hw - 0.12), h * 0.5 + 0.12, 0);
        rail.rotation.x = -slopeAngle;
        group.add(rail);
      }

      // 3 raised glowing boost chevron bars along deck
      const barGeo = this.trackGeo(new THREE.BoxGeometry(r.width * 0.28, 0.07, 0.24));
      for (const frac of [0.28, 0.54, 0.80]) {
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

      // Directional arrow entry decal on ground right before entry (-hl - 2.3)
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
    if (Math.hypot(x - 0, z - 56) < 8.5) return false; // Player/kart start pad

    const r = Math.hypot(x, z);
    if (r > 46.5 && r < 61.5) return false; // Ring road
    if (r < 64 && (Math.abs(x) < 5.6 || Math.abs(z) < 5.6)) return false; // Cardinal paths
    if (r > 84.5) return false; // Shoreline

    for (const npc of EXPLORE_NPCS) {
      if (Math.hypot(x - npc.worldX, z - npc.worldZ) < minPad + 1.5) return false;
    }
    for (const chest of EXPLORE_CHEST_SPOTS) {
      if (Math.hypot(x - chest.worldX, z - chest.worldZ) < minPad) return false;
    }
    for (const ramp of EXPLORE_RAMPS) {
      if (Math.hypot(x - ramp.x, z - ramp.z) < 8.5) return false;
    }
    return true;
  }

  private buildBiomeLandmarks(): void {
    // 1. Rectangle Gardens Floral / Rainbow Welcome Arch (North avenue at (0, -68) leading to Twelve at (0, -76))
    const archX = 0;
    const archZ = -68;
    const archGroup = new THREE.Group();
    archGroup.position.set(archX, this.sampleBaseGroundHeight(archX, archZ), archZ);

    const rainbowClone = !isSoftwareGpuDetected()
      ? AssetLibrary.getModelClone('rainbow_arch_prop', undefined, {
          castShadow: false,
          receiveShadow: true,
        })
      : null;
    if (rainbowClone) {
      rainbowClone.scale.setScalar(2.4);
      archGroup.add(rainbowClone);
    } else {
      const rainbowCols = ['#FF4B4B', '#FF9626', '#FFE135', '#4CD964', '#32B5FF', '#5C6BC0', '#AB47BC'];
      for (let i = 0; i < rainbowCols.length; i++) {
        const bandMat = this.trackMat(
          new THREE.MeshStandardMaterial({
            color: rainbowCols[i],
            emissive: rainbowCols[i],
            emissiveIntensity: 0.2,
            roughness: 0.25,
          })
        );
        const band = new THREE.Mesh(
          this.trackGeo(new THREE.TorusGeometry(6.2 + i * 0.45, 0.24, 10, 36, Math.PI)),
          bandMat
        );
        band.position.y = 0.6;
        archGroup.add(band);
      }
      const cloudMat = this.trackMat(
        new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.72 })
      );
      const puffGeo = this.trackGeo(new THREE.SphereGeometry(1.4, 12, 10));
      for (const side of [-1, 1]) {
        for (let k = -1; k <= 1; k++) {
          const puff = new THREE.Mesh(puffGeo, cloudMat);
          puff.position.set(side * (7.2 + k * 0.8), 0.75 + (k === 0 ? 0.35 : 0), k * 0.5);
          puff.scale.set(1.2, 0.75, 1.0);
          archGroup.add(puff);
        }
      }
    }
    this.root.add(archGroup);
    this.colliders.push({ x: archX - 7.2, z: archZ, radius: 2.0, kind: 'landmark' });
    this.colliders.push({ x: archX + 7.2, z: archZ, radius: 2.0, kind: 'landmark' });

    // 1b. Rainbow Overlook Second Arch near Seven (-56, -74)
    const rbX = -56;
    const rbZ = -74;
    const rbGroup = new THREE.Group();
    rbGroup.position.set(rbX, this.sampleBaseGroundHeight(rbX, rbZ), rbZ);
    rbGroup.lookAt(0, rbGroup.position.y, 0);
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
    this.root.add(rbGroup);

    // 2. Dice Meadow Stage (at (62, -38) beside Six at (66, -24))
    const diceX = 62;
    const diceZ = -38;
    const diceStage = new THREE.Group();
    diceStage.position.set(diceX, this.sampleBaseGroundHeight(diceX, diceZ), diceZ);
    const stageMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#5E35B1', roughness: 0.35 })
    );
    const goldMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#FFD54F', roughness: 0.25, metalness: 0.45 })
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

    // Giant 6-faced sculpted die rotating above stage
    const diceMats = [1, 2, 3, 4, 5, 6].map((pip) => {
      const tex = this.trackTex(createDiceFaceTexture(pip, '#7E57C2'));
      return this.trackMat(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.22 }));
    });
    const dieGeo = this.trackGeo(new RoundedBoxGeometry(2.8, 2.8, 2.8, 2, 0.28));
    const dieMesh = new THREE.Mesh(dieGeo, diceMats);
    dieMesh.position.y = 2.85;
    dieMesh.rotation.set(0.35, 0.45, 0.2);
    dieMesh.castShadow = true;
    diceStage.add(dieMesh);
    this.diceStageDie = dieMesh;

    this.root.add(diceStage);
    this.colliders.push({ x: diceX, z: diceZ, radius: 4.8, kind: 'landmark' });

    // 3. Starlight Amphitheater Stage (at (-72, -22) beside Five at (-64, -10))
    const ampX = -72;
    const ampZ = -22;
    const ampGroup = new THREE.Group();
    ampGroup.position.set(ampX, this.sampleBaseGroundHeight(ampX, ampZ), ampZ);
    ampGroup.lookAt(0, ampGroup.position.y, 0);

    const stoneMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.62 })
    );
    const indigoMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#3949AB',
        emissive: '#5C6BC0',
        emissiveIntensity: 0.25,
        roughness: 0.32,
      })
    );
    const ampFloor = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(4.2, 4.5, 0.35, 24)),
      indigoMat
    );
    ampFloor.position.y = 0.17;
    ampFloor.receiveShadow = true;
    ampGroup.add(ampFloor);

    // 3 stepped semicircular bench tiers behind the stage
    for (let tier = 0; tier < 3; tier++) {
      const r = 5.2 + tier * 1.45;
      const bench = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(r + 0.6, r + 0.6, 0.55 + tier * 0.45, 20, 1, false, Math.PI * 0.55, Math.PI * 0.9)),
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
    for (const side of [-1, 1]) {
      const col = new THREE.Mesh(
        this.trackGeo(new THREE.CylinderGeometry(0.36, 0.44, 4.4, 12)),
        stoneMat
      );
      col.position.set(side * 4.4, 2.2, -0.5);
      col.castShadow = true;
      ampGroup.add(col);

      const topper = new THREE.Mesh(starGeo, starMat);
      topper.position.set(side * 4.4, 5.0, -0.5);
      ampGroup.add(topper);
    }
    this.root.add(ampGroup);
    this.colliders.push({ x: ampX, z: ampZ, radius: 5.5, kind: 'landmark' });

    // 4. Ten's Rocket Ridge Launchpad (at (58, -74) beside Ten at (46, -68))
    const rockX = 58;
    const rockZ = -74;
    const rocketGroup = new THREE.Group();
    rocketGroup.position.set(rockX, this.sampleBaseGroundHeight(rockX, rockZ), rockZ);

    const padBase = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(4.4, 4.9, 0.55, 24)),
      this.trackMat(new THREE.MeshStandardMaterial({ color: '#37474F', roughness: 0.55 }))
    );
    padBase.position.y = 0.27;
    padBase.receiveShadow = true;
    rocketGroup.add(padBase);

    const redMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#E53935', roughness: 0.26 })
    );
    const whiteMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.24 })
    );
    const flameMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#FFF59D',
        emissive: '#FF6D00',
        emissiveIntensity: 1.9,
      })
    );

    const bodyLower = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(1.15, 1.35, 3.2, 18)),
      whiteMat
    );
    bodyLower.position.y = 2.6;
    bodyLower.castShadow = true;
    rocketGroup.add(bodyLower);

    const bodyBand = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(1.18, 1.18, 0.7, 18)),
      redMat
    );
    bodyBand.position.y = 3.2;
    rocketGroup.add(bodyBand);

    const noseCone = new THREE.Mesh(
      this.trackGeo(new THREE.ConeGeometry(1.16, 2.2, 18)),
      redMat
    );
    noseCone.position.y = 5.3;
    noseCone.castShadow = true;
    rocketGroup.add(noseCone);

    const thruster = new THREE.Mesh(
      this.trackGeo(new THREE.ConeGeometry(0.9, 1.4, 14)),
      flameMat
    );
    thruster.rotation.x = Math.PI;
    thruster.position.y = 0.8;
    rocketGroup.add(thruster);

    const finGeo = this.trackGeo(new THREE.BoxGeometry(0.18, 1.6, 1.2));
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2;
      const fin = new THREE.Mesh(finGeo, redMat);
      fin.position.set(Math.cos(ang) * 1.4, 1.75, Math.sin(ang) * 1.4);
      fin.rotation.y = -ang;
      fin.castShadow = true;
      rocketGroup.add(fin);
    }

    this.root.add(rocketGroup);
    this.colliders.push({ x: rockX, z: rockZ, radius: 4.5, kind: 'landmark' });

    // 5. Four's Square Garden Gazebo (at (68, 44) beside Four at (56, 36))
    const garX = 68;
    const garZ = 44;
    const gardenGroup = new THREE.Group();
    gardenGroup.position.set(garX, this.sampleBaseGroundHeight(garX, garZ), garZ);

    const greenMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#43A047', roughness: 0.35 })
    );
    const gardenDeck = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(4.0, 4.3, 0.35, 16)),
      stoneMat
    );
    gardenDeck.position.y = 0.17;
    gardenDeck.receiveShadow = true;
    gardenGroup.add(gardenDeck);

    const postGeo = this.trackGeo(new THREE.BoxGeometry(0.42, 3.6, 0.42));
    for (const sx of [-2.4, 2.4]) {
      for (const sz of [-2.4, 2.4]) {
        const post = new THREE.Mesh(postGeo, whiteMat);
        post.position.set(sx, 2.0, sz);
        post.castShadow = true;
        gardenGroup.add(post);
      }
    }
    const gazeboRoof = new THREE.Mesh(
      this.trackGeo(new THREE.ConeGeometry(4.2, 2.1, 4)),
      greenMat
    );
    gazeboRoof.rotation.y = Math.PI / 4;
    gazeboRoof.position.y = 4.85;
    gazeboRoof.castShadow = true;
    gardenGroup.add(gazeboRoof);
    this.root.add(gardenGroup);
    this.colliders.push({ x: garX, z: garZ, radius: 4.2, kind: 'landmark' });

    // 6. Golden Sun Beach Pier (South-West shore at (-42, 82))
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

  private buildTreesAndFlowers(): void {
    const rand = mulberry32(4042);

    // Deterministic scenic tree placements across all 6 biome lawns (never blocking roads/NPCs/ramps/chests)
    this.treePlacements.length = 0;
    const candidates = 190;
    for (let i = 0; i < candidates && this.treePlacements.length < 76; i++) {
      const ang = rand() * Math.PI * 2;
      const rad = 18.5 + rand() * 64.0;
      const x = Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad;
      if (!this.isPosClearForProp(x, z, 5.2)) continue;
      if (Math.hypot(x - 62, z + 38) < 8.5) continue; // Dice Stage
      if (Math.hypot(x + 72, z + 22) < 9.5) continue; // Amphitheater
      if (Math.hypot(x - 58, z + 74) < 8.5) continue; // Rocket Ridge Launchpad
      if (Math.hypot(x - 68, z - 44) < 8.5) continue; // Square Gazebo
      if (Math.hypot(x, z + 68) < 9.5) continue; // Rectangle Gardens Arch
      if (Math.hypot(x + 56, z + 74) < 8.5) continue; // Rainbow Overlook Arch

      // Avoid clustering too tightly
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

    // Numberblock-colored flower beds across meadows
    const flowerPalette = ['#FF5252', '#FB8C00', '#FDD835', '#43A047', '#29B6F6', '#7E57C2', '#EC407A'];
    const stemMatrices: THREE.Matrix4[] = [];
    const petalMatrices: THREE.Matrix4[] = [];
    const petalColors: THREE.Color[] = [];

    const stemObj = new THREE.Object3D();
    const petalObj = new THREE.Object3D();
    const dummyParent = new THREE.Object3D();

    let flowerClusters = 0;
    for (let i = 0; i < 160 && flowerClusters < 48; i++) {
      const ang = rand() * Math.PI * 2;
      const rad = 16.0 + rand() * 64.0;
      const cx = Math.cos(ang) * rad;
      const cz = Math.sin(ang) * rad;
      if (!this.isPosClearForProp(cx, cz, 3.6)) continue;

      flowerClusters++;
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
  }

  private populateTrees(): void {
    if (!this.treesGroup || this.treePlacements.length === 0) return;

    const oakTrunk = AssetLibrary.getExtractedSubGeometry('tree_oak', 'Trunk');
    const oakCanopy = AssetLibrary.getExtractedSubGeometry('tree_oak', 'Canopy');
    const pineTrunk = AssetLibrary.getExtractedSubGeometry('tree_pine', 'Trunk');
    const pineCanopy = AssetLibrary.getExtractedSubGeometry('tree_pine', 'Canopy');
    const useSculpted = Boolean(oakTrunk && oakCanopy && pineTrunk && pineCanopy);
    this.hasSculptedTrees = useSculpted;

    // Clean existing children before rebuilding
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

    // Stylized Pixar lollipop & pine fallback clusters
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

      // Floating Quest Beacon (! gold diamond when uncompleted, glowing emerald star when befriended)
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

      // Glowing accent ring pad on ground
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

      // Chest body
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

      // Hinged lid pivot at rear top edge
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

      // Inner treasure gem (rises and glows when chest opens!)
      const treasureGem = new THREE.Mesh(gemGeo, gemMat);
      treasureGem.position.set(0, 0.62, 0);
      treasureGem.visible = false;
      group.add(treasureGem);

      // Floating "?" badge above unopened chest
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
  // 24 Floating Spinning Collectibles & 6 Wandering Mini Numberblock 1 Buddies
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
    // 12 evenly spaced along cobblestone ring road (r = 54m)
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.22;
      spots.push({ x: Math.cos(a) * 54, z: Math.sin(a) * 54 });
    }
    // 8 along the 4 cardinal paths (r = 22, 37)
    for (const r of [22, 37]) {
      spots.push({ x: 0, z: -r });
      spots.push({ x: r, z: 0 });
      spots.push({ x: -r, z: 0 });
    }
    // 4 scenic extras around South / Morph Pad / Fountain rim
    spots.push({ x: 8.5, z: 22 }, { x: -8.5, z: 22 }, { x: 10, z: -10 }, { x: -10, z: -10 });

    for (let i = 0; i < 24 && i < spots.length; i++) {
      const s = spots[i];
      const baseY = this.sampleBaseGroundHeight(s.x, s.z) + 0.65;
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

  private buildWanderingMiniOnes(): void {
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

    for (let i = 0; i < 6; i++) {
      const rig = this.trackRig(new NumberblockRig(1, 0.4, undefined, 'grid'));
      const angle = (i / 6) * Math.PI * 2 + 0.35;
      const radius = 51.5 + (i % 2) * 5.0;
      const dir = i % 2 === 0 ? 1 : -1;
      const angularSpeed = dir * (0.042 + (i % 3) * 0.008);
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const y = this.sampleBaseGroundHeight(x, z);

      rig.group.position.set(x, y, z);
      const walkYaw = Math.atan2(-dir * Math.sin(angle), dir * Math.cos(angle));
      rig.group.rotation.y = walkYaw;
      this.root.add(rig.group);

      const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
      shadowMesh.rotation.x = -Math.PI / 2;
      shadowMesh.position.set(x, y + 0.05, z);
      shadowMesh.userData.skipAO = true;
      this.root.add(shadowMesh);

      this.miniBuddies.push({
        rig,
        shadowMesh,
        angle,
        radius,
        angularSpeed,
        phase: i * 1.4,
        currentYaw: walkYaw,
        greetCooldown: 0,
        isWaving: false,
      });
    }
  }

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
    befriendedSet: ReadonlySet<ExploreNpcId>,
    openedChestSet: ReadonlySet<string>,
    onGreetBuddy?: (buddyPos: THREE.Vector3) => void
  ): void {
    if (this.disposed) return;
    const clampedDt = Math.min(Math.max(dt, 0), 0.05);

    this.flowerWindUniform.value = time;

    // 1. Water shaders & fountain crystal
    if (this.waterShaderMat) {
      this.waterShaderMat.uniforms.uTime.value = time;
    }
    if (this.fountainWaterMat) {
      this.fountainWaterMat.uniforms.uTime.value = time;
    }
    if (this.fountainCrystal) {
      this.fountainCrystal.rotation.y = time * 1.15;
      this.fountainCrystal.position.y = 4.95 + Math.sin(time * 2.4) * 0.22;
    }
    for (let i = 0; i < this.fountainJetMeshes.length; i++) {
      const jet = this.fountainJetMeshes[i];
      const pulse = 0.9 + Math.sin(time * 7.5 + i * 1.1) * 0.14;
      jet.scale.set(1, pulse, 1);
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

    // 3. Dice Stage floating giant die
    if (this.diceStageDie) {
      this.diceStageDie.rotation.y = time * 0.55;
      this.diceStageDie.position.y = 2.85 + Math.sin(time * 2.0) * 0.18;
    }

    // 4. Floating Sky Balloons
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

    // 5. 8 Animated Numberblock NPCs & Quest Beacons
    const yawLerp = 1 - Math.exp(-6.5 * clampedDt);
    for (let i = 0; i < this.npcs.length; i++) {
      const npc = this.npcs[i];
      const dx = playerPos.x - npc.spec.worldX;
      const dz = playerPos.z - npc.spec.worldZ;
      const distSq = dx * dx + dz * dz;

      const isNearWave = distSq <= 144; // 12m
      const isNearLook = distSq <= 196; // 14m

      const targetYaw = isNearLook ? Math.atan2(dx, dz) : npc.spec.facingRad;
      let diff = targetYaw - npc.currentYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      npc.currentYaw += diff * yawLerp;
      npc.rig.group.rotation.y = npc.currentYaw;

      const anim = resolveExploreAnimState(isNearWave ? 'wave' : 'happy');
      npc.rig.update(clampedDt, time, anim, 0);

      const befriended = befriendedSet.has(npc.spec.id);
      npc.uncompletedMarker.visible = !befriended;
      npc.completedMarker.visible = befriended;
      npc.beaconGroup.position.y = npc.baseBeaconY + Math.sin(time * 3.1 + i * 0.9) * 0.18;
      npc.beaconGroup.rotation.y = time * 1.4 + i * 0.6;
    }

    // 6. 6 Mystery Math Chests (smooth hinged lid open + golden sparkle)
    const lidLerp = 1 - Math.exp(-8.5 * clampedDt);
    for (let i = 0; i < this.chests.length; i++) {
      const chest = this.chests[i];
      const opened = openedChestSet.has(chest.id);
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

    // 7. 24 Collectible Numberblobs
    for (let i = 0; i < this.blobs.length; i++) {
      const blob = this.blobs[i];
      if (blob.collected) continue;
      blob.mesh.position.y = blob.baseY + Math.sin(time * 3.8 + blob.phase) * 0.18;
      blob.mesh.rotation.y += 1.45 * clampedDt;
    }

    // 8. 6 Friendly Wandering Mini Numberblock 1 Buddies
    for (let i = 0; i < this.miniBuddies.length; i++) {
      const b = this.miniBuddies[i];
      if (b.greetCooldown > 0) b.greetCooldown = Math.max(0, b.greetCooldown - clampedDt);

      const bx = b.rig.group.position.x;
      const bz = b.rig.group.position.z;
      const dx = playerPos.x - bx;
      const dz = playerPos.z - bz;
      const distSq = dx * dx + dz * dz;
      const nearPlayer = distSq <= 49.0; // 7m

      if (nearPlayer) {
        if (!b.isWaving && b.greetCooldown <= 0) {
          b.greetCooldown = 6.5;
          if (onGreetBuddy) {
            this.scratchVecA.set(bx, b.rig.group.position.y + 0.9, bz);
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
        const nx = Math.cos(b.angle) * b.radius;
        const nz = Math.sin(b.angle) * b.radius;
        const ny = this.sampleBaseGroundHeight(nx, nz);
        const dir = b.angularSpeed >= 0 ? 1 : -1;
        const walkYaw = Math.atan2(-dir * Math.sin(b.angle), dir * Math.cos(b.angle));

        let diff = walkYaw - b.currentYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        b.currentYaw += diff * yawLerp;

        b.rig.group.position.set(nx, ny, nz);
        b.rig.group.rotation.y = b.currentYaw;
        b.shadowMesh.position.set(nx, ny + 0.05, nz);
        b.rig.update(clampedDt, time, resolveExploreAnimState('walk'), 0, 0.85);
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
    this.miniBuddies.length = 0;
    this.blobs.length = 0;
    this.balloons.length = 0;
    this.colliders.length = 0;
    this.morphRings.length = 0;
    this.fountainJetMeshes.length = 0;
    this.waterShaderMat = null;
    this.fountainWaterMat = null;
    this.grassMaterial = null;
    this.cobbleMaterial = null;
    this.treesGroup = null;
  }
}
