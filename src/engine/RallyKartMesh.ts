import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { NUMBERBLOCK_SPECS } from '../data/numberblocks';
import { NumberblockId, NumberblockLayoutOverride } from '../types/game';
import {
  createContactShadowTexture,
  createDiceFaceTexture,
  createNumberBadgeTexture,
} from '../utils/textures';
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
  body: THREE.MeshPhysicalMaterial;
  stripe: THREE.MeshPhysicalMaterial;
  accent: THREE.MeshPhysicalMaterial;
  darkFrame: THREE.MeshPhysicalMaterial;
  chrome: THREE.MeshPhysicalMaterial;
  cushion: THREE.MeshPhysicalMaterial;
  tire: THREE.MeshPhysicalMaterial;
  headlight: THREE.MeshStandardMaterial;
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
  const miniBlock = new NumberblockRig(id, blockSize);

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

  const tireMat = new THREE.MeshPhysicalMaterial({
    color: '#21252D',
    roughness: 0.72,
    clearcoat: 0.12,
  });
  const rimColor = spec.id === 10 ? '#E53935' : spec.primaryColor;
  const rimMat = new THREE.MeshPhysicalMaterial({
    color: rimColor,
    emissive: rimColor,
    emissiveIntensity: 1.35,
    clearcoat: 0.72,
    roughness: 0.2,
  });
  const chromeMat = new THREE.MeshPhysicalMaterial({
    color: '#ECEFF1',
    metalness: 0.65,
    roughness: 0.2,
    clearcoat: 0.5,
  });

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
  public readonly wheels: THREE.Group[] = [];
  public readonly steeringWheel: THREE.Group;
  public currentId: NumberblockId;

  private readonly frontWheelSteerPivots: THREE.Group[] = [];
  private readonly wheelSpinEntries: WheelSpinEntry[] = [];
  private readonly wheelHighlightMats: Array<{
    rimMat: THREE.MeshPhysicalMaterial;
    spokeMat: THREE.MeshPhysicalMaterial;
    tireMat: THREE.MeshPhysicalMaterial;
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
  private readonly shieldMaterial: THREE.MeshPhysicalMaterial;
  private heroSpotLight: THREE.SpotLight | null = null;
  private heroSpotTarget: THREE.Object3D | null = null;
  private nightLightIntensity = 0;

  private pedalCrankPivot: THREE.Group | null = null;
  private leftPedalArm: THREE.Group | null = null;
  private rightPedalArm: THREE.Group | null = null;
  private isHandlebarSteer = false;

  // Character-specific animated extras
  private jesterTailFin: THREE.Group | null = null;
  private luckyStarFlag: THREE.Group | null = null;
  private rainbowArch: THREE.Group | null = null;
  private octoLegs: OctoLegEntry[] = [];
  private sneezePipes: THREE.Group[] = [];
  private rocketFlames: THREE.Mesh[] = [];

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

  constructor(id: NumberblockId) {
    this.currentId = id;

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

    this.shieldMaterial = new THREE.MeshPhysicalMaterial({
      color: '#FFF5FF',
      emissive: '#64B5F6',
      emissiveIntensity: 0.45,
      roughness: 0.12,
      metalness: 0.05,
      iridescence: 1.0,
      iridescenceIOR: 1.35,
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

    this.driverRig = new NumberblockRig(id, getSmartDriverBlockSize(id));
    this.buildVehicleForId(id);
  }

  public setDriver(newId: NumberblockId): void {
    if (newId === this.currentId) {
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
    this.driverRig = new NumberblockRig(newId, getSmartDriverBlockSize(newId));
    this.buildVehicleForId(newId);

    // Trigger joyful springy pop-in animation
    this.swapPopTimer = 0.42;
  }

  private createSharedMaterials(id: NumberblockId): SharedCarMaterials {
    const spec = NUMBERBLOCK_SPECS[id];
    const body = new THREE.MeshPhysicalMaterial({
      color: spec.kartColor,
      clearcoat: 0.78,
      clearcoatRoughness: 0.14,
      roughness: 0.2,
      metalness: 0.06,
    });
    applyPixarRimShader(body);

    const stripe = new THREE.MeshPhysicalMaterial({
      color: spec.kartStripeColor,
      clearcoat: 0.65,
      clearcoatRoughness: 0.18,
      roughness: 0.22,
      metalness: 0.04,
    });
    applyPixarRimShader(stripe);

    const accent = new THREE.MeshPhysicalMaterial({
      color: spec.accentColor,
      clearcoat: 0.6,
      clearcoatRoughness: 0.2,
      roughness: 0.24,
      metalness: 0.08,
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
        metalness: 0.22,
      }),
      chrome: new THREE.MeshPhysicalMaterial({
        color: '#ECEFF1',
        metalness: 0.68,
        roughness: 0.18,
        clearcoat: 0.55,
      }),
      cushion: new THREE.MeshPhysicalMaterial({
        color: '#37474F',
        roughness: 0.55,
        clearcoat: 0.15,
      }),
      tire: new THREE.MeshPhysicalMaterial({
        color: '#21252D',
        roughness: 0.74,
        clearcoat: 0.1,
      }),
      headlight: new THREE.MeshStandardMaterial({
        color: '#FFFDE7',
        emissive: '#FFF59D',
        emissiveIntensity: 1.65,
        roughness: 0.12,
      }),
    };
  }

  private buildVehicleForId(id: NumberblockId): void {
    this.chassisGroup.clear();
    this.wheelsGroup.clear();
    this.steeringWheel.clear();
    this.driverMount.clear();

    this.wheels.length = 0;
    this.frontWheelSteerPivots.length = 0;
    this.wheelSpinEntries.length = 0;
    this.wheelHighlightMats.length = 0;
    this.flashChassisMaterials.length = 0;
    this.headlightCones.length = 0;
    this.headlightConeMaterials.length = 0;
    this.highlightedWheelIndex = null;
    this.octoLegs = [];
    this.sneezePipes = [];
    this.rocketFlames = [];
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
  }

  private addWheel(cfg: WheelConfig, mats: SharedCarMaterials): THREE.Group {
    const wheelPivot = new THREE.Group();
    wheelPivot.position.set(cfg.x, cfg.y, cfg.z);

    const spinPivot = new THREE.Group();
    wheelPivot.add(spinPivot);

    const wheelTireMat = mats.tire.clone();

    const tireCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(cfg.radius, cfg.radius, cfg.width, 24),
      wheelTireMat
    );
    tireCyl.rotation.z = Math.PI / 2;
    tireCyl.castShadow = true;
    tireCyl.receiveShadow = true;
    spinPivot.add(tireCyl);

    const sidewall = new THREE.Mesh(
      new THREE.TorusGeometry(cfg.radius * 0.74, cfg.radius * 0.25, 10, 24),
      wheelTireMat
    );
    sidewall.rotation.y = Math.PI / 2;
    spinPivot.add(sidewall);

    // Optional chunky tread lugs so off-road / big wheel rotation pops visually
    if (cfg.treadStuds) {
      const studCount = 10;
      for (let i = 0; i < studCount; i++) {
        const angle = (i / studCount) * Math.PI * 2;
        const stud = new THREE.Mesh(
          new RoundedBoxGeometry(cfg.width * 0.86, 0.045, 0.08, 2, 0.015),
          wheelTireMat
        );
        stud.position.set(0, Math.cos(angle) * cfg.radius, Math.sin(angle) * cfg.radius);
        stud.rotation.x = -angle;
        spinPivot.add(stud);
      }
    }

    const rimMat = new THREE.MeshPhysicalMaterial({
      color: cfg.rimColor,
      emissive: cfg.glowingRim ? cfg.rimColor : '#000000',
      emissiveIntensity: cfg.glowingRim ? 1.8 : 0,
      clearcoat: 0.78,
      clearcoatRoughness: 0.14,
      roughness: 0.18,
      metalness: 0.1,
    });

    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(cfg.radius * 0.56, cfg.radius * 0.56, cfg.width + 0.02, 18),
      rimMat
    );
    rim.rotation.z = Math.PI / 2;
    spinPivot.add(rim);

    if (cfg.glowingRim) {
      const glowSide = cfg.centerMounted || Math.abs(cfg.x) < 0.05 ? [-1, 1] : [Math.sign(cfg.x)];
      for (const side of glowSide) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(cfg.radius * 0.58, cfg.radius * 0.055, 8, 22),
          rimMat
        );
        ring.rotation.y = Math.PI / 2;
        ring.position.x = side * (cfg.width * 0.5 + 0.014);
        spinPivot.add(ring);
      }
    }

    // Visible spokes on both faces so wheel spinning is unmistakable
    const spokeMat = new THREE.MeshPhysicalMaterial({
      color: cfg.hubColor ?? '#FFFFFF',
      clearcoat: 0.65,
      roughness: 0.22,
    });
    const spokeSides = cfg.centerMounted || Math.abs(cfg.x) < 0.05 ? [-1, 1] : [Math.sign(cfg.x)];
    for (const side of spokeSides) {
      const faceX = side * (cfg.width * 0.5 + 0.012);
      const hubcap = new THREE.Mesh(
        new THREE.SphereGeometry(cfg.radius * 0.23, 12, 10),
        mats.chrome
      );
      hubcap.scale.set(0.55, 1, 1);
      hubcap.position.x = faceX;
      spinPivot.add(hubcap);

      for (let s = 0; s < 4; s++) {
        const ang = (s * Math.PI) / 2;
        const dot = new THREE.Mesh(
          new THREE.CylinderGeometry(cfg.radius * 0.075, cfg.radius * 0.075, 0.025, 8),
          spokeMat
        );
        dot.rotation.z = Math.PI / 2;
        dot.position.set(
          faceX,
          Math.cos(ang) * cfg.radius * 0.38,
          Math.sin(ang) * cfg.radius * 0.38
        );
        spinPivot.add(dot);
      }
    }

    // Axle strut connecting wheel to chassis
    if (cfg.centerMounted || Math.abs(cfg.x) < 0.05) {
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
      const sideSign = Math.sign(cfg.x);
      const axleStrut = new THREE.Mesh(
        new THREE.CylinderGeometry(0.045, 0.045, 0.28, 10),
        mats.darkFrame
      );
      axleStrut.rotation.z = Math.PI / 2;
      axleStrut.position.set(-sideSign * 0.16, 0, 0);
      wheelPivot.add(axleStrut);
    }

    this.wheelsGroup.add(wheelPivot);
    this.wheels.push(wheelPivot);
    this.wheelHighlightMats.push({
      rimMat,
      spokeMat,
      tireMat: wheelTireMat,
      baseRimEmissive: cfg.glowingRim ? new THREE.Color(cfg.rimColor).getHex() : 0x000000,
      baseRimEmissiveIntensity: cfg.glowingRim ? 1.8 : 0,
    });
    this.wheelSpinEntries.push({ pivot: spinPivot, radius: cfg.radius });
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
        new RoundedBoxGeometry(0.034, 0.15, 0.024, 2, 0.01),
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
        new RoundedBoxGeometry(0.034, 0.16, 0.034, 2, 0.01),
        mats.chrome
      );
      crankBar.position.set(0, side * 0.075, 0);
      armGroup.add(crankBar);

      const pedalPad = new THREE.Mesh(
        new RoundedBoxGeometry(0.14, 0.042, 0.1, 2, 0.015),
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
    for (const p of positions) {
      if (squareStyle) {
        const bezel = new THREE.Mesh(
          new RoundedBoxGeometry(0.24, 0.2, 0.08, 2, 0.03),
          frameMat
        );
        bezel.position.copy(p);
        this.chassisGroup.add(bezel);

        const lens = new THREE.Mesh(
          new RoundedBoxGeometry(0.18, 0.14, 0.04, 2, 0.02),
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
    const redMat = new THREE.MeshPhysicalMaterial({
      color: '#E53935',
      clearcoat: 0.78,
      clearcoatRoughness: 0.14,
      roughness: 0.2,
    });
    applyPixarRimShader(redMat);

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

    // 2. Twin curved red unicycle fork tubes rising to the saddle frame
    for (const side of [-1, 1]) {
      const lowerPost = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.055, 0.54, 6, 10),
        redMat
      );
      lowerPost.position.set(side * 0.31, 0.78, 0);
      lowerPost.castShadow = true;
      this.chassisGroup.add(lowerPost);
    }

    // Rounded arched mudguard & red saddle body perched over the wheel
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
      new RoundedBoxGeometry(0.76, 0.22, 1.18, 4, 0.09),
      redMat
    );
    saddleDeck.position.set(0, 1.04, 0.06);
    saddleDeck.castShadow = true;
    saddleDeck.receiveShadow = true;
    this.chassisGroup.add(saddleDeck);

    // Crisp white center stripe on unicycle fairing
    const stripe = new THREE.Mesh(
      new RoundedBoxGeometry(0.18, 0.04, 0.95, 2, 0.015),
      mats.stripe
    );
    stripe.position.set(0, 1.16, 0.08);
    this.chassisGroup.add(stripe);

    // Sloped front nose fairing + single cyclops rally headlight
    const noseFairing = new THREE.Mesh(
      new RoundedBoxGeometry(0.66, 0.3, 0.48, 4, 0.11),
      redMat
    );
    noseFairing.position.set(0, 1.06, 0.56);
    noseFairing.rotation.x = 0.24;
    noseFairing.castShadow = true;
    this.chassisGroup.add(noseFairing);

    this.addHeadlights([new THREE.Vector3(0, 1.02, 0.81)], false, mats);
    this.addNumberMedallion(1, new THREE.Vector3(0, 1.21, 0.58), -Math.PI / 2 + 0.42, 0.24, mats);

    // Cozy unicycle saddle + tiny rear tail-bumper
    const seat = new THREE.Mesh(
      new RoundedBoxGeometry(0.58, 0.12, 0.54, 3, 0.05),
      mats.cushion
    );
    seat.position.set(0, 1.17, -0.14);
    this.chassisGroup.add(seat);

    const tailLight = new THREE.Mesh(
      new RoundedBoxGeometry(0.32, 0.09, 0.1, 2, 0.03),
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
    const purpleMat = new THREE.MeshPhysicalMaterial({
      color: '#8E24AA',
      clearcoat: 0.72,
      roughness: 0.2,
    });
    const lensMat = new THREE.MeshPhysicalMaterial({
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
    const frameBody = new THREE.Mesh(
      new RoundedBoxGeometry(0.62, 0.34, 1.86, 4, 0.14),
      mats.body
    );
    frameBody.position.set(0, 0.52, -0.02);
    frameBody.castShadow = true;
    frameBody.receiveShadow = true;
    this.chassisGroup.add(frameBody);

    // Purple side racing stripes & chain guard
    for (const side of [-1, 1]) {
      const sideStripe = new THREE.Mesh(
        new RoundedBoxGeometry(0.06, 0.1, 1.48, 2, 0.025),
        purpleMat
      );
      sideStripe.position.set(side * 0.31, 0.56, -0.04);
      this.chassisGroup.add(sideStripe);
    }

    // Sloped front scooter cowling over front wheel
    const frontCowl = new THREE.Mesh(
      new RoundedBoxGeometry(0.56, 0.32, 0.66, 4, 0.12),
      mats.body
    );
    frontCowl.position.set(0, 0.72, 0.66);
    frontCowl.rotation.x = 0.22;
    frontCowl.castShadow = true;
    this.chassisGroup.add(frontCowl);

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
    const frontSeat = new THREE.Mesh(
      new RoundedBoxGeometry(0.52, 0.12, 0.56, 3, 0.05),
      mats.cushion
    );
    frontSeat.position.set(0, 0.7, -0.1);
    this.chassisGroup.add(frontSeat);

    const rearSeat = new THREE.Mesh(
      new RoundedBoxGeometry(0.48, 0.12, 0.42, 3, 0.05),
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
    const redMat = new THREE.MeshPhysicalMaterial({
      color: '#E53935',
      clearcoat: 0.75,
      roughness: 0.2,
    });
    const goldMat = new THREE.MeshPhysicalMaterial({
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
    const frontSpine = new THREE.Mesh(
      new RoundedBoxGeometry(0.76, 0.32, 1.4, 4, 0.12),
      mats.body
    );
    frontSpine.position.set(0, 0.48, 0.2);
    frontSpine.castShadow = true;
    frontSpine.receiveShadow = true;
    this.chassisGroup.add(frontSpine);

    const rearDeck = new THREE.Mesh(
      new RoundedBoxGeometry(1.36, 0.38, 0.96, 4, 0.14),
      mats.body
    );
    rearDeck.position.set(0, 0.5, -0.68);
    rearDeck.castShadow = true;
    rearDeck.receiveShadow = true;
    this.chassisGroup.add(rearDeck);

    // Red side trim pods
    for (const side of [-1, 1]) {
      const fender = new THREE.Mesh(
        new RoundedBoxGeometry(0.28, 0.16, 0.66, 3, 0.06),
        redMat
      );
      fender.position.set(side * 0.62, 0.68, -0.72);
      this.chassisGroup.add(fender);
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
      new RoundedBoxGeometry(0.92, 0.14, 0.24, 3, 0.05),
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
    const seat = new THREE.Mesh(
      new RoundedBoxGeometry(0.68, 0.14, 0.62, 3, 0.05),
      mats.cushion
    );
    seat.position.set(0, 0.62, -0.22);
    this.chassisGroup.add(seat);

    const seatBack = new THREE.Mesh(
      new RoundedBoxGeometry(0.68, 0.46, 0.16, 3, 0.06),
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
    const darkGreenMat = new THREE.MeshPhysicalMaterial({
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
    const lowerPan = new THREE.Mesh(
      new RoundedBoxGeometry(1.48, 0.24, 2.26, 3, 0.06),
      darkGreenMat
    );
    lowerPan.position.set(0, 0.44, 0);
    lowerPan.castShadow = true;
    lowerPan.receiveShadow = true;
    this.chassisGroup.add(lowerPan);

    // 2x2 boxy hood blocks up front
    for (const side of [-1, 1]) {
      const hoodBlock = new THREE.Mesh(
        new RoundedBoxGeometry(0.64, 0.36, 0.88, 3, 0.07),
        mats.body
      );
      hoodBlock.position.set(side * 0.34, 0.7, 0.68);
      hoodBlock.castShadow = true;
      hoodBlock.receiveShadow = true;
      this.chassisGroup.add(hoodBlock);

      // Boxy side doors
      const sideDoor = new THREE.Mesh(
        new RoundedBoxGeometry(0.24, 0.4, 1.24, 3, 0.06),
        mats.body
      );
      sideDoor.position.set(side * 0.64, 0.68, -0.08);
      sideDoor.castShadow = true;
      this.chassisGroup.add(sideDoor);

      // Square wheel arch fenders
      for (const zPos of [0.76, -0.76]) {
        const arch = new THREE.Mesh(
          new RoundedBoxGeometry(0.32, 0.12, 0.72, 2, 0.03),
          darkGreenMat
        );
        arch.position.set(side * 0.82, 0.92, zPos);
        this.chassisGroup.add(arch);
      }
    }

    // Rugged square bull-bar front bumper & square headlights
    const bullBar = new THREE.Mesh(
      new RoundedBoxGeometry(1.36, 0.18, 0.16, 2, 0.04),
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

    // Rear blocky deck + square rollcage behind Four!
    const rearDeck = new THREE.Mesh(
      new RoundedBoxGeometry(1.36, 0.42, 0.56, 3, 0.07),
      mats.body
    );
    rearDeck.position.set(0, 0.72, -0.84);
    rearDeck.castShadow = true;
    this.chassisGroup.add(rearDeck);

    // Dark-green square rollcage arch
    const cageTop = new THREE.Mesh(
      new RoundedBoxGeometry(1.26, 0.1, 0.12, 2, 0.03),
      darkGreenMat
    );
    cageTop.position.set(0, 1.56, -0.68);
    cageTop.castShadow = true;
    this.chassisGroup.add(cageTop);

    for (const side of [-1, 1]) {
      const pillar = new THREE.Mesh(
        new RoundedBoxGeometry(0.11, 0.72, 0.12, 2, 0.03),
        darkGreenMat
      );
      pillar.position.set(side * 0.57, 1.22, -0.68);
      pillar.castShadow = true;
      this.chassisGroup.add(pillar);
    }

    // Seat, steering wheel, pedals, driver
    const seat = new THREE.Mesh(
      new RoundedBoxGeometry(0.92, 0.14, 0.7, 3, 0.04),
      mats.cushion
    );
    seat.position.set(0, 0.58, -0.18);
    this.chassisGroup.add(seat);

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
    const redMat = new THREE.MeshPhysicalMaterial({
      color: '#E53935',
      clearcoat: 0.75,
      roughness: 0.2,
    });
    const gloveBlueMat = new THREE.MeshPhysicalMaterial({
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
    const floor = new THREE.Mesh(
      new RoundedBoxGeometry(1.38, 0.2, 2.28, 4, 0.08),
      mats.darkFrame
    );
    floor.position.set(0, 0.36, 0.02);
    floor.castShadow = true;
    this.chassisGroup.add(floor);

    const nose = new THREE.Mesh(
      new RoundedBoxGeometry(1.12, 0.34, 0.98, 5, 0.14),
      mats.body
    );
    nose.position.set(0, 0.54, 0.76);
    nose.rotation.x = 0.08;
    nose.castShadow = true;
    this.chassisGroup.add(nose);

    for (const side of [-1, 1]) {
      const pod = new THREE.Mesh(
        new RoundedBoxGeometry(0.32, 0.36, 1.32, 4, 0.12),
        mats.body
      );
      pod.position.set(side * 0.64, 0.52, -0.02);
      pod.castShadow = true;
      this.chassisGroup.add(pod);

      const stripe = new THREE.Mesh(
        new RoundedBoxGeometry(0.34, 0.08, 1.08, 2, 0.03),
        redMat
      );
      stripe.position.set(side * 0.64, 0.58, -0.02);
      this.chassisGroup.add(stripe);
    }

    // Rear cowling split cleanly above the 5th center wheel
    const rearDeck = new THREE.Mesh(
      new RoundedBoxGeometry(1.34, 0.26, 0.66, 4, 0.1),
      mats.body
    );
    rearDeck.position.set(0, 0.78, -0.82);
    rearDeck.castShadow = true;
    this.chassisGroup.add(rearDeck);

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
    const wing = new THREE.Mesh(
      new RoundedBoxGeometry(1.52, 0.1, 0.34, 3, 0.04),
      mats.body
    );
    wing.position.set(0, 1.18, -1.04);
    wing.rotation.x = -0.12;
    wing.castShadow = true;
    this.chassisGroup.add(wing);

    for (const side of [-1, 1]) {
      const strut = new THREE.Mesh(
        new RoundedBoxGeometry(0.08, 0.36, 0.14, 2, 0.02),
        mats.darkFrame
      );
      strut.position.set(side * 0.42, 0.98, -0.98);
      this.chassisGroup.add(strut);

      const glovePlate = new THREE.Mesh(
        new RoundedBoxGeometry(0.08, 0.28, 0.42, 3, 0.04),
        gloveBlueMat
      );
      glovePlate.position.set(side * 0.76, 1.2, -1.04);
      this.chassisGroup.add(glovePlate);
    }

    const seat = new THREE.Mesh(
      new RoundedBoxGeometry(0.72, 0.14, 0.66, 3, 0.05),
      mats.cushion
    );
    seat.position.set(0, 0.48, -0.14);
    this.chassisGroup.add(seat);

    this.addRoundSteeringWheel(new THREE.Vector3(0, 0.94, 0.24), 0.56, mats.darkFrame, redMat, mats);
    this.addPedalAssembly(new THREE.Vector3(0, 0.5, 0.44), 0.22, redMat, mats);
    this.driverMount.position.set(0, 0.55, -0.14);
  }

  // =========================================================================
  // 6 (SIX) — 6-Wheel Purple Dice Roller (EXACTLY 6 spinning wheels)
  // =========================================================================
  private buildCarSix(mats: SharedCarMaterials): void {
    const deepPurpleMat = new THREE.MeshPhysicalMaterial({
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
    const floor = new THREE.Mesh(
      new RoundedBoxGeometry(1.44, 0.2, 2.52, 4, 0.07),
      deepPurpleMat
    );
    floor.position.set(0, 0.34, 0);
    floor.castShadow = true;
    this.chassisGroup.add(floor);

    const nose = new THREE.Mesh(
      new RoundedBoxGeometry(1.2, 0.38, 0.92, 4, 0.12),
      mats.body
    );
    nose.position.set(0, 0.54, 0.84);
    nose.castShadow = true;
    this.chassisGroup.add(nose);

    const rearDeck = new THREE.Mesh(
      new RoundedBoxGeometry(1.24, 0.44, 0.66, 4, 0.12),
      mats.body
    );
    rearDeck.position.set(0, 0.58, -0.88);
    rearDeck.castShadow = true;
    this.chassisGroup.add(rearDeck);

    // Giant dice-dot panels decorating left & right side pods!
    const diceMatList: THREE.MeshPhysicalMaterial[] = [];
    for (const pips of [1, 2, 3, 4, 5, 6]) {
      const tex = createDiceFaceTexture(pips, '#7E57C2');
      this.disposableTextures.push(tex);
      diceMatList.push(
        new THREE.MeshPhysicalMaterial({
          color: '#FFFFFF',
          map: tex,
          clearcoat: 0.65,
          roughness: 0.2,
        })
      );
    }

    const sideCubeGeo = new RoundedBoxGeometry(0.32, 0.34, 0.34, 3, 0.05);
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
    const wing = new THREE.Mesh(
      new RoundedBoxGeometry(1.42, 0.1, 0.32, 3, 0.04),
      mats.stripe
    );
    wing.position.set(0, 1.08, -1.08);
    wing.rotation.x = -0.12;
    wing.castShadow = true;
    this.chassisGroup.add(wing);

    for (const side of [-1, 1]) {
      const strut = new THREE.Mesh(
        new RoundedBoxGeometry(0.08, 0.34, 0.14, 2, 0.02),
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

    const seat = new THREE.Mesh(
      new RoundedBoxGeometry(0.84, 0.14, 0.68, 3, 0.05),
      mats.cushion
    );
    seat.position.set(0, 0.48, -0.16);
    this.chassisGroup.add(seat);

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
    const goldMat = new THREE.MeshPhysicalMaterial({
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
    const floor = new THREE.Mesh(
      new RoundedBoxGeometry(1.36, 0.18, 2.56, 4, 0.07),
      mats.darkFrame
    );
    floor.position.set(0, 0.34, -0.04);
    floor.castShadow = true;
    this.chassisGroup.add(floor);

    // Rainbow horizontal color bands from front nose to rear deck
    for (let i = 0; i < 7; i++) {
      const bandMat = new THREE.MeshPhysicalMaterial({
        color: RAINBOW_COLORS[i],
        clearcoat: 0.76,
        clearcoatRoughness: 0.15,
        roughness: 0.2,
      });
      applyPixarRimShader(bandMat);
      const zCenter = 0.82 - i * 0.33;
      const bandWidth = i < 2 ? 0.92 + i * 0.14 : 1.28;
      const bandHeight = i >= 5 ? 0.42 : 0.32;
      const band = new THREE.Mesh(
        new RoundedBoxGeometry(bandWidth, bandHeight, 0.31, 3, 0.07),
        bandMat
      );
      band.position.set(0, 0.52 + (i >= 5 ? 0.05 : 0), zCenter);
      band.castShadow = true;
      band.receiveShadow = true;
      this.chassisGroup.add(band);
    }

    // Rainbow arch spoiler at the back
    const archGroup = new THREE.Group();
    archGroup.position.set(0, 0.82, -1.04);
    for (let i = 0; i < 7; i++) {
      const arcMat = new THREE.MeshPhysicalMaterial({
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

    const seat = new THREE.Mesh(
      new RoundedBoxGeometry(0.74, 0.14, 0.62, 3, 0.05),
      mats.cushion
    );
    seat.position.set(0, 0.64, -0.2);
    this.chassisGroup.add(seat);

    this.addRoundSteeringWheel(new THREE.Vector3(0, 0.98, 0.2), 0.52, goldMat, mats.body, mats);
    this.addPedalAssembly(new THREE.Vector3(0, 0.54, 0.42), 0.22, goldMat, mats);
    this.driverMount.position.set(0, 0.71, -0.2);
  }

  // =========================================================================
  // 8 (EIGHT) — 8-Wheel Magenta Octo-Racer (EXACTLY 8 spinning wheels)
  // =========================================================================
  private buildCarEight(mats: SharedCarMaterials): void {
    const maskPlumMat = new THREE.MeshPhysicalMaterial({
      color: '#AD1457',
      clearcoat: 0.7,
      roughness: 0.2,
    });
    const pinkLegMat = new THREE.MeshPhysicalMaterial({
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
    const hull = new THREE.Mesh(
      new RoundedBoxGeometry(1.36, 0.36, 2.52, 4, 0.13),
      mats.body
    );
    hull.position.set(0, 0.48, 0);
    hull.castShadow = true;
    hull.receiveShadow = true;
    this.chassisGroup.add(hull);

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
    const rearSpoiler = new THREE.Mesh(
      new RoundedBoxGeometry(1.32, 0.12, 0.32, 3, 0.05),
      maskPlumMat
    );
    rearSpoiler.position.set(0, 0.94, -1.1);
    rearSpoiler.rotation.x = -0.15;
    this.chassisGroup.add(rearSpoiler);

    const seat = new THREE.Mesh(
      new RoundedBoxGeometry(0.84, 0.14, 0.68, 3, 0.05),
      mats.cushion
    );
    seat.position.set(0, 0.62, -0.16);
    this.chassisGroup.add(seat);

    this.addRoundSteeringWheel(new THREE.Vector3(0, 0.98, 0.24), 0.54, maskPlumMat, pinkLegMat, mats);
    this.addPedalAssembly(new THREE.Vector3(0, 0.54, 0.46), 0.23, pinkLegMat, mats);
    this.driverMount.position.set(0, 0.69, -0.16);
  }

  // =========================================================================
  // 9 (NINE) — 9-Wheel 3-Tone Grey Square Cruiser (EXACTLY 9 spinning wheels)
  // =========================================================================
  private buildCarNine(mats: SharedCarMaterials): void {
    const greyLight = new THREE.MeshPhysicalMaterial({
      color: '#BDBDBD',
      clearcoat: 0.58,
      roughness: 0.26,
    });
    applyPixarRimShader(greyLight);
    const greyMid = new THREE.MeshPhysicalMaterial({
      color: '#9E9E9E',
      clearcoat: 0.58,
      roughness: 0.26,
    });
    applyPixarRimShader(greyMid);
    const greyDark = new THREE.MeshPhysicalMaterial({
      color: '#757575',
      clearcoat: 0.58,
      roughness: 0.26,
    });
    applyPixarRimShader(greyDark);
    const charcoal = new THREE.MeshPhysicalMaterial({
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
    const baseFrame = new THREE.Mesh(
      new RoundedBoxGeometry(1.48, 0.2, 2.38, 3, 0.06),
      charcoal
    );
    baseFrame.position.set(0, 0.34, -0.14);
    baseFrame.castShadow = true;
    this.chassisGroup.add(baseFrame);

    // 3-tone longitudinal block bands matching Nine's 3 grey shades!
    const bandSpecs = [
      { x: -0.46, mat: greyLight },
      { x: 0, mat: greyMid },
      { x: 0.46, mat: greyDark },
    ];
    for (const b of bandSpecs) {
      const hoodPiece = new THREE.Mesh(
        new RoundedBoxGeometry(0.44, 0.32, 0.8, 3, 0.06),
        b.mat
      );
      hoodPiece.position.set(b.x, 0.56, 0.56);
      hoodPiece.castShadow = true;
      this.chassisGroup.add(hoodPiece);

      const rearPiece = new THREE.Mesh(
        new RoundedBoxGeometry(0.44, 0.38, 0.72, 3, 0.06),
        b.mat
      );
      rearPiece.position.set(b.x, 0.6, -0.88);
      rearPiece.castShadow = true;
      this.chassisGroup.add(rearPiece);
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

    const seat = new THREE.Mesh(
      new RoundedBoxGeometry(1.06, 0.14, 0.66, 3, 0.04),
      mats.cushion
    );
    seat.position.set(0, 0.48, -0.2);
    this.chassisGroup.add(seat);

    this.addRoundSteeringWheel(new THREE.Vector3(0, 0.94, 0.18), 0.54, charcoal, greyLight, mats);
    this.addPedalAssembly(new THREE.Vector3(0, 0.5, 0.38), 0.24, charcoal, mats);
    this.driverMount.position.set(0, 0.55, -0.2);
  }

  // =========================================================================
  // 10 (TEN) — 10-Wheel White & Red Rocket Car (EXACTLY 10 spinning wheels)
  // =========================================================================
  private buildCarTen(mats: SharedCarMaterials): void {
    const whiteShellMat = new THREE.MeshPhysicalMaterial({
      color: '#FFFFFF',
      clearcoat: 0.82,
      clearcoatRoughness: 0.12,
      roughness: 0.16,
    });
    applyPixarRimShader(whiteShellMat);
    const redBorderMat = new THREE.MeshPhysicalMaterial({
      color: '#E53935',
      clearcoat: 0.78,
      clearcoatRoughness: 0.14,
      roughness: 0.18,
    });
    applyPixarRimShader(redBorderMat);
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
    const floor = new THREE.Mesh(
      new RoundedBoxGeometry(1.38, 0.18, 2.84, 4, 0.07),
      redBorderMat
    );
    floor.position.set(0, 0.32, 0);
    floor.castShadow = true;
    this.chassisGroup.add(floor);

    // Sleek white nose cone + pointed rocket tip
    const nose = new THREE.Mesh(
      new RoundedBoxGeometry(1.08, 0.32, 1.08, 5, 0.14),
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

    // Side pods: white core framed with crisp red border trim!
    for (const side of [-1, 1]) {
      const sidePod = new THREE.Mesh(
        new RoundedBoxGeometry(0.32, 0.34, 1.62, 4, 0.1),
        whiteShellMat
      );
      sidePod.position.set(side * 0.64, 0.48, -0.02);
      sidePod.castShadow = true;
      this.chassisGroup.add(sidePod);

      const redTrim = new THREE.Mesh(
        new RoundedBoxGeometry(0.34, 0.085, 1.48, 2, 0.03),
        redBorderMat
      );
      redTrim.position.set(side * 0.64, 0.56, -0.02);
      this.chassisGroup.add(redTrim);

      // Swept red rocket tail fin
      const fin = new THREE.Mesh(
        new RoundedBoxGeometry(0.08, 0.46, 0.54, 3, 0.03),
        redBorderMat
      );
      fin.position.set(side * 0.58, 0.86, -1.16);
      fin.rotation.x = -0.32;
      fin.rotation.z = -side * 0.16;
      fin.castShadow = true;
      this.chassisGroup.add(fin);
    }

    // Rear white rocket deck
    const rearDeck = new THREE.Mesh(
      new RoundedBoxGeometry(1.18, 0.36, 0.72, 4, 0.12),
      whiteShellMat
    );
    rearDeck.position.set(0, 0.54, -1.04);
    rearDeck.castShadow = true;
    this.chassisGroup.add(rearDeck);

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
    for (const side of [-1, 1]) {
      const thruster = new THREE.Group();
      thruster.position.set(side * 0.3, 0.58, -1.36);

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

    const seat = new THREE.Mesh(
      new RoundedBoxGeometry(0.76, 0.14, 0.66, 3, 0.05),
      mats.cushion
    );
    seat.position.set(0, 0.46, -0.18);
    this.chassisGroup.add(seat);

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
    for (const side of [-1, 1]) {
      const exhaust = new THREE.Group();
      exhaust.position.set(side * xSpread, yPos, zPos);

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
    const redMat = new THREE.MeshPhysicalMaterial({
      color: '#E53935',
      clearcoat: 0.82,
      roughness: 0.18,
    });
    applyPixarRimShader(redMat);
    const whiteMat = new THREE.MeshPhysicalMaterial({
      color: '#FFFFFF',
      clearcoat: 0.82,
      roughness: 0.16,
    });
    applyPixarRimShader(whiteMat);
    const darkTrim = new THREE.MeshPhysicalMaterial({
      color: '#1E2430',
      clearcoat: 0.5,
      roughness: 0.3,
    });

    this.addTurboWheels([1.02, 0.0, -1.02], 0.92, 0.34, '#E53935', '#FFFFFF', mats, true);

    const floor = new THREE.Mesh(new RoundedBoxGeometry(1.42, 0.2, 2.72, 4, 0.08), darkTrim);
    floor.position.set(0, 0.34, 0);
    floor.castShadow = true;
    this.chassisGroup.add(floor);

    const hood = new THREE.Mesh(new RoundedBoxGeometry(1.18, 0.36, 1.02, 4, 0.14), whiteMat);
    hood.position.set(0, 0.54, 0.82);
    hood.castShadow = true;
    this.chassisGroup.add(hood);

    // Checkered soccer goal-post rear wing + side pods
    for (const side of [-1, 1]) {
      const pod = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.34, 1.48, 4, 0.1), redMat);
      pod.position.set(side * 0.66, 0.52, -0.04);
      pod.castShadow = true;
      this.chassisGroup.add(pod);

      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.68, 12), whiteMat);
      post.position.set(side * 0.58, 0.88, -1.16);
      this.chassisGroup.add(post);
    }

    const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.24, 12), whiteMat);
    crossbar.rotation.z = Math.PI / 2;
    crossbar.position.set(0, 1.2, -1.16);
    crossbar.castShadow = true;
    this.chassisGroup.add(crossbar);

    const rearDeck = new THREE.Mesh(new RoundedBoxGeometry(1.22, 0.38, 0.68, 4, 0.12), redMat);
    rearDeck.position.set(0, 0.58, -0.96);
    rearDeck.castShadow = true;
    this.chassisGroup.add(rearDeck);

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

    const seat = new THREE.Mesh(new RoundedBoxGeometry(0.8, 0.14, 0.66, 3, 0.05), mats.cushion);
    seat.position.set(0, 0.48, -0.18);
    this.chassisGroup.add(seat);

    this.addRoundSteeringWheel(new THREE.Vector3(0, 0.94, 0.24), 0.56, redMat, whiteMat, mats);
    this.addPedalAssembly(new THREE.Vector3(0, 0.5, 0.46), 0.22, redMat, mats);
    this.driverMount.position.set(0, 0.55, -0.18);
  }

  // =========================================================================
  // 12 (TWELVE) — Glowing Golden Super-Rectangle Array Cruiser (8 wheels)
  // =========================================================================
  private buildCarTwelve(mats: SharedCarMaterials): void {
    const goldMat = new THREE.MeshPhysicalMaterial({
      color: '#FFD54F',
      emissive: '#FFAB00',
      emissiveIntensity: 1.8,
      clearcoat: 0.85,
      roughness: 0.15,
      metalness: 0.32,
    });
    const orangeMat = new THREE.MeshPhysicalMaterial({
      color: '#FB8C00',
      clearcoat: 0.78,
      roughness: 0.2,
    });
    applyPixarRimShader(orangeMat);

    this.addTurboWheels([1.05, 0.35, -0.35, -1.05], 0.94, 0.32, '#FFD54F', '#FB8C00', mats);

    const floor = new THREE.Mesh(new RoundedBoxGeometry(1.5, 0.2, 2.86, 4, 0.08), orangeMat);
    floor.position.set(0, 0.34, 0);
    floor.castShadow = true;
    this.chassisGroup.add(floor);

    const aeroHood = new THREE.Mesh(new RoundedBoxGeometry(1.26, 0.34, 1.04, 4, 0.13), mats.body);
    aeroHood.position.set(0, 0.52, 0.9);
    aeroHood.castShadow = true;
    this.chassisGroup.add(aeroHood);

    // 3x4 golden array light bars along both side pods
    for (const side of [-1, 1]) {
      const sidePod = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.36, 1.82, 4, 0.1), orangeMat);
      sidePod.position.set(side * 0.68, 0.52, -0.02);
      sidePod.castShadow = true;
      this.chassisGroup.add(sidePod);

      for (let i = 0; i < 4; i++) {
        const pip = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.16, 0.28, 2, 0.03), goldMat);
        pip.position.set(side * 0.84, 0.56, 0.62 - i * 0.42);
        this.chassisGroup.add(pip);
      }
    }

    const rearWing = new THREE.Mesh(new RoundedBoxGeometry(1.58, 0.12, 0.36, 3, 0.04), goldMat);
    rearWing.position.set(0, 1.12, -1.2);
    rearWing.rotation.x = -0.14;
    rearWing.castShadow = true;
    this.chassisGroup.add(rearWing);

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

    const seat = new THREE.Mesh(new RoundedBoxGeometry(0.86, 0.14, 0.66, 3, 0.05), mats.cushion);
    seat.position.set(0, 0.48, -0.18);
    this.chassisGroup.add(seat);

    this.addRoundSteeringWheel(new THREE.Vector3(0, 0.94, 0.24), 0.56, goldMat, orangeMat, mats);
    this.addPedalAssembly(new THREE.Vector3(0, 0.5, 0.46), 0.22, goldMat, mats);
    this.driverMount.position.set(0, 0.55, -0.18);
  }

  // =========================================================================
  // 13 (THIRTEEN) — Unlucky-Turned-Hero Turbo Stunt Buggy (6 wheels)
  // =========================================================================
  private buildCarThirteen(mats: SharedCarMaterials): void {
    const amberMat = new THREE.MeshPhysicalMaterial({
      color: '#FFB300',
      clearcoat: 0.8,
      roughness: 0.2,
    });
    const redMat = new THREE.MeshPhysicalMaterial({
      color: '#E53935',
      clearcoat: 0.75,
      roughness: 0.2,
    });

    this.addTurboWheels([1.0, 0.0, -1.0], 0.92, 0.35, '#FFB300', '#E53935', mats, true);

    const hull = new THREE.Mesh(new RoundedBoxGeometry(1.4, 0.34, 2.66, 4, 0.12), mats.body);
    hull.position.set(0, 0.46, 0);
    hull.castShadow = true;
    this.chassisGroup.add(hull);

    // Playful zig-zag asymmetric twin spoilers!
    for (const side of [-1, 1]) {
      const fin = new THREE.Mesh(
        new RoundedBoxGeometry(0.28, 0.44, 0.46, 3, 0.06),
        side < 0 ? amberMat : redMat
      );
      fin.position.set(side * 0.56, 0.86, -1.08);
      fin.rotation.z = side * (side < 0 ? 0.22 : -0.14);
      fin.castShadow = true;
      this.chassisGroup.add(fin);
    }

    const frontBumper = new THREE.Mesh(new RoundedBoxGeometry(1.36, 0.18, 0.22, 3, 0.05), amberMat);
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

    const seat = new THREE.Mesh(new RoundedBoxGeometry(0.8, 0.14, 0.64, 3, 0.05), mats.cushion);
    seat.position.set(0, 0.64, -0.18);
    this.chassisGroup.add(seat);

    this.addRoundSteeringWheel(new THREE.Vector3(0, 1.0, 0.24), 0.54, amberMat, redMat, mats);
    this.addPedalAssembly(new THREE.Vector3(0, 0.54, 0.46), 0.22, amberMat, mats);
    this.driverMount.position.set(0, 0.71, -0.18);
  }

  // =========================================================================
  // 14 (FOURTEEN) — Green-and-Rainbow Extreme Skateboard Racer (8 skate wheels)
  // =========================================================================
  private buildCarFourteen(mats: SharedCarMaterials): void {
    const greenMat = new THREE.MeshPhysicalMaterial({
      color: '#43A047',
      clearcoat: 0.82,
      roughness: 0.18,
    });
    applyPixarRimShader(greenMat);
    const gripMat = new THREE.MeshPhysicalMaterial({
      color: '#263238',
      roughness: 0.78,
      clearcoat: 0.15,
    });

    // 8 neon-green & rainbow-hub skate wheels!
    this.addTurboWheels([1.08, 0.54, -0.54, -1.08], 0.9, 0.31, '#66BB6A', '#FDD835', mats);

    // Wide extreme skateboard deck!
    const deck = new THREE.Mesh(new RoundedBoxGeometry(1.46, 0.18, 2.74, 4, 0.08), greenMat);
    deck.position.set(0, 0.44, 0);
    deck.castShadow = true;
    this.chassisGroup.add(deck);

    const gripTop = new THREE.Mesh(new RoundedBoxGeometry(1.22, 0.04, 2.32, 3, 0.02), gripMat);
    gripTop.position.set(0, 0.54, 0);
    this.chassisGroup.add(gripTop);

    // Upturned kick-nose & kick-tail
    const kickNose = new THREE.Mesh(new RoundedBoxGeometry(1.36, 0.16, 0.56, 4, 0.07), greenMat);
    kickNose.position.set(0, 0.56, 1.38);
    kickNose.rotation.x = -0.34;
    kickNose.castShadow = true;
    this.chassisGroup.add(kickNose);

    const kickTail = new THREE.Mesh(new RoundedBoxGeometry(1.36, 0.16, 0.56, 4, 0.07), greenMat);
    kickTail.position.set(0, 0.62, -1.36);
    kickTail.rotation.x = 0.4;
    kickTail.castShadow = true;
    this.chassisGroup.add(kickTail);

    // Rainbow side rails + swept green wing fins!
    for (const side of [-1, 1]) {
      for (let i = 0; i < 7; i++) {
        const stripeSeg = new THREE.Mesh(
          new RoundedBoxGeometry(0.12, 0.12, 0.32, 2, 0.02),
          new THREE.MeshPhysicalMaterial({ color: RAINBOW_COLORS[i], clearcoat: 0.7, roughness: 0.2 })
        );
        stripeSeg.position.set(side * 0.72, 0.45, 0.96 - i * 0.32);
        this.chassisGroup.add(stripeSeg);
      }

      const wingFin = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.52, 0.72, 3, 0.04), greenMat);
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

    const seat = new THREE.Mesh(new RoundedBoxGeometry(0.76, 0.12, 0.62, 3, 0.04), mats.cushion);
    seat.position.set(0, 0.58, -0.18);
    this.chassisGroup.add(seat);

    this.addRoundSteeringWheel(new THREE.Vector3(0, 0.98, 0.26), 0.52, greenMat, mats.chrome, mats);
    this.addPedalAssembly(new THREE.Vector3(0, 0.56, 0.5), 0.22, greenMat, mats);
    this.driverMount.position.set(0, 0.64, -0.18);
  }

  // =========================================================================
  // 15 (FIFTEEN) — Secret-Agent Step-Squad Jet Car (8 wheels)
  // =========================================================================
  private buildCarFifteen(mats: SharedCarMaterials): void {
    const agentBlueMat = new THREE.MeshPhysicalMaterial({
      color: '#1E88E5',
      clearcoat: 0.82,
      roughness: 0.16,
    });
    applyPixarRimShader(agentBlueMat);
    const goldMat = new THREE.MeshPhysicalMaterial({
      color: '#FFD54F',
      emissive: '#FF8F00',
      emissiveIntensity: 1.55,
      clearcoat: 0.8,
      roughness: 0.18,
    });

    this.addTurboWheels([1.05, 0.35, -0.35, -1.05], 0.92, 0.33, '#29B6F6', '#FFD54F', mats);

    // 5-stepped aerodynamic nose & tail deck!
    const stepColors = ['#E53935', '#FB8C00', '#FDD835', '#43A047', '#29B6F6'];
    for (let s = 0; s < 5; s++) {
      const stepMat = new THREE.MeshPhysicalMaterial({
        color: stepColors[s],
        clearcoat: 0.75,
        roughness: 0.2,
      });
      const stepBlock = new THREE.Mesh(
        new RoundedBoxGeometry(1.18 - s * 0.08, 0.14 + s * 0.04, 0.32, 3, 0.04),
        stepMat
      );
      stepBlock.position.set(0, 0.42 + s * 0.06, 1.24 - s * 0.22);
      stepBlock.castShadow = true;
      this.chassisGroup.add(stepBlock);
    }

    const hull = new THREE.Mesh(new RoundedBoxGeometry(1.44, 0.32, 2.36, 4, 0.1), agentBlueMat);
    hull.position.set(0, 0.46, -0.22);
    hull.castShadow = true;
    this.chassisGroup.add(hull);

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

    const wing = new THREE.Mesh(new RoundedBoxGeometry(1.52, 0.1, 0.34, 3, 0.04), goldMat);
    wing.position.set(0, 1.06, -1.16);
    wing.rotation.x = -0.15;
    wing.castShadow = true;
    this.chassisGroup.add(wing);

    this.addHeadlights(
      [new THREE.Vector3(-0.36, 0.48, 1.44), new THREE.Vector3(0.36, 0.48, 1.44)],
      false,
      mats,
      goldMat
    );
    this.addNumberMedallion(15, new THREE.Vector3(0, 0.72, 0.72), -Math.PI / 2 + 0.28, 0.29, mats);
    this.addTurboExhausts(-1.4, 0.34, 0.52, agentBlueMat, '#40C4FF', mats);

    const seat = new THREE.Mesh(new RoundedBoxGeometry(0.84, 0.14, 0.66, 3, 0.05), mats.cushion);
    seat.position.set(0, 0.62, -0.22);
    this.chassisGroup.add(seat);

    this.addRoundSteeringWheel(new THREE.Vector3(0, 0.98, 0.22), 0.54, goldMat, agentBlueMat, mats);
    this.addPedalAssembly(new THREE.Vector3(0, 0.54, 0.46), 0.22, goldMat, mats);
    this.driverMount.position.set(0, 0.69, -0.22);
  }

  // =========================================================================
  // 16 (SIXTEEN) — Wide 4x4 Square Monster Jeep (8 big off-road wheels)
  // =========================================================================
  private buildCarSixteen(mats: SharedCarMaterials): void {
    const purpleMat = new THREE.MeshPhysicalMaterial({
      color: '#7E57C2',
      clearcoat: 0.75,
      roughness: 0.2,
    });
    applyPixarRimShader(purpleMat);
    const goldMat = new THREE.MeshPhysicalMaterial({
      color: '#FFD54F',
      emissive: '#FFA000',
      emissiveIntensity: 1.45,
      clearcoat: 0.8,
      roughness: 0.18,
    });

    this.addTurboWheels([1.06, 0.36, -0.36, -1.06], 1.06, 0.42, '#7E57C2', '#FFD54F', mats, true);

    // Extra-wide 4x4 monster chassis!
    const monsterPan = new THREE.Mesh(
      new RoundedBoxGeometry(1.76, 0.28, 2.74, 3, 0.08),
      purpleMat
    );
    monsterPan.position.set(0, 0.48, 0);
    monsterPan.castShadow = true;
    this.chassisGroup.add(monsterPan);

    for (const side of [-1, 1]) {
      const hoodPod = new THREE.Mesh(
        new RoundedBoxGeometry(0.76, 0.36, 0.96, 3, 0.07),
        mats.body
      );
      hoodPod.position.set(side * 0.42, 0.74, 0.78);
      hoodPod.castShadow = true;
      this.chassisGroup.add(hoodPod);

      const fender = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.12, 2.38, 2, 0.03), goldMat);
      fender.position.set(side * 0.94, 0.9, 0);
      this.chassisGroup.add(fender);
    }

    const bullBar = new THREE.Mesh(new RoundedBoxGeometry(1.66, 0.22, 0.2, 2, 0.05), goldMat);
    bullBar.position.set(0, 0.52, 1.44);
    bullBar.castShadow = true;
    this.chassisGroup.add(bullBar);

    // Golden square rollbar behind driver
    const rollTop = new THREE.Mesh(new RoundedBoxGeometry(1.56, 0.12, 0.14, 2, 0.03), goldMat);
    rollTop.position.set(0, 1.62, -0.76);
    this.chassisGroup.add(rollTop);
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new RoundedBoxGeometry(0.12, 0.88, 0.14, 2, 0.03), goldMat);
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

    const seat = new THREE.Mesh(new RoundedBoxGeometry(1.24, 0.14, 0.68, 3, 0.05), mats.cushion);
    seat.position.set(0, 0.62, -0.2);
    this.chassisGroup.add(seat);

    this.addRoundSteeringWheel(new THREE.Vector3(0, 1.04, 0.24), 0.54, goldMat, purpleMat, mats);
    this.addPedalAssembly(new THREE.Vector3(0, 0.58, 0.48), 0.26, goldMat, mats);
    this.driverMount.position.set(0, 0.69, -0.2);
  }

  // =========================================================================
  // 17 (SEVENTEEN) — Colorful Painter Art-Turbo Roadster (6 wheels)
  // =========================================================================
  private buildCarSeventeen(mats: SharedCarMaterials): void {
    const tealMat = new THREE.MeshPhysicalMaterial({
      color: '#26A69A',
      clearcoat: 0.78,
      roughness: 0.18,
    });
    applyPixarRimShader(tealMat);
    const pinkMat = new THREE.MeshPhysicalMaterial({
      color: '#EC407A',
      clearcoat: 0.78,
      roughness: 0.18,
    });
    applyPixarRimShader(pinkMat);

    this.addTurboWheels([1.02, 0.0, -1.02], 0.92, 0.34, '#EC407A', '#FDD835', mats);

    const hull = new THREE.Mesh(new RoundedBoxGeometry(1.42, 0.34, 2.68, 4, 0.12), tealMat);
    hull.position.set(0, 0.46, 0);
    hull.castShadow = true;
    this.chassisGroup.add(hull);

    // Colorful paint-palette side tanks + brush-tail spoiler!
    const paintColors = ['#FDD835', '#29B6F6', '#EC407A', '#66BB6A', '#FF7043'];
    for (const side of [-1, 1]) {
      for (let i = 0; i < paintColors.length; i++) {
        const dab = new THREE.Mesh(
          new THREE.SphereGeometry(0.14, 12, 10),
          new THREE.MeshPhysicalMaterial({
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

    const wing = new THREE.Mesh(new RoundedBoxGeometry(1.46, 0.12, 0.36, 3, 0.04), pinkMat);
    wing.position.set(0, 1.04, -1.14);
    wing.rotation.x = -0.14;
    wing.castShadow = true;
    this.chassisGroup.add(wing);

    this.addHeadlights(
      [new THREE.Vector3(-0.42, 0.5, 1.36), new THREE.Vector3(0.42, 0.5, 1.36)],
      false,
      mats,
      pinkMat
    );
    this.addNumberMedallion(17, new THREE.Vector3(0, 0.66, 0.88), -Math.PI / 2 + 0.25, 0.29, mats);
    this.addTurboExhausts(-1.36, 0.34, 0.5, pinkMat, '#00E5FF', mats);

    const seat = new THREE.Mesh(new RoundedBoxGeometry(0.84, 0.14, 0.66, 3, 0.05), mats.cushion);
    seat.position.set(0, 0.62, -0.18);
    this.chassisGroup.add(seat);

    this.addRoundSteeringWheel(new THREE.Vector3(0, 0.98, 0.24), 0.55, pinkMat, tealMat, mats);
    this.addPedalAssembly(new THREE.Vector3(0, 0.54, 0.46), 0.22, pinkMat, mats);
    this.driverMount.position.set(0, 0.69, -0.18);
  }

  // =========================================================================
  // 18 (EIGHTEEN) — Lightning-Bolt Speedster (8 glowing turbo wheels)
  // =========================================================================
  private buildCarEighteen(mats: SharedCarMaterials): void {
    const magentaMat = new THREE.MeshPhysicalMaterial({
      color: '#D81B60',
      clearcoat: 0.85,
      roughness: 0.15,
    });
    applyPixarRimShader(magentaMat);
    const boltYellowMat = new THREE.MeshPhysicalMaterial({
      color: '#FFEA00',
      emissive: '#FFC400',
      emissiveIntensity: 1.85,
      clearcoat: 0.85,
      roughness: 0.14,
    });

    this.addTurboWheels([1.08, 0.36, -0.36, -1.08], 0.94, 0.32, '#FFEA00', '#D81B60', mats);

    const floor = new THREE.Mesh(new RoundedBoxGeometry(1.44, 0.2, 2.86, 4, 0.08), magentaMat);
    floor.position.set(0, 0.34, 0);
    floor.castShadow = true;
    this.chassisGroup.add(floor);

    const aeroNose = new THREE.Mesh(new RoundedBoxGeometry(1.12, 0.34, 1.16, 5, 0.15), mats.body);
    aeroNose.position.set(0, 0.5, 0.88);
    aeroNose.rotation.x = 0.08;
    aeroNose.castShadow = true;
    this.chassisGroup.add(aeroNose);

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

    const wing = new THREE.Mesh(new RoundedBoxGeometry(1.56, 0.1, 0.34, 3, 0.04), boltYellowMat);
    wing.position.set(0, 1.12, -1.2);
    wing.rotation.x = -0.15;
    this.chassisGroup.add(wing);

    this.addHeadlights(
      [new THREE.Vector3(-0.38, 0.5, 1.46), new THREE.Vector3(0.38, 0.5, 1.46)],
      false,
      mats,
      boltYellowMat
    );
    this.addNumberMedallion(18, new THREE.Vector3(0, 0.72, 0.94), -Math.PI / 2 + 0.3, 0.3, mats);
    this.addTurboExhausts(-1.44, 0.34, 0.52, magentaMat, '#FFEA00', mats);

    const seat = new THREE.Mesh(new RoundedBoxGeometry(0.92, 0.14, 0.66, 3, 0.05), mats.cushion);
    seat.position.set(0, 0.48, -0.18);
    this.chassisGroup.add(seat);

    this.addRoundSteeringWheel(new THREE.Vector3(0, 0.96, 0.24), 0.56, boltYellowMat, magentaMat, mats);
    this.addPedalAssembly(new THREE.Vector3(0, 0.5, 0.46), 0.22, boltYellowMat, mats);
    this.driverMount.position.set(0, 0.55, -0.18);
  }

  // =========================================================================
  // 19 (NINETEEN) — Crazy-Shapes Geometric Rally Kart (8 wheels)
  // =========================================================================
  private buildCarNineteen(mats: SharedCarMaterials): void {
    const pinkMat = new THREE.MeshPhysicalMaterial({
      color: '#EC407A',
      clearcoat: 0.78,
      roughness: 0.18,
    });
    applyPixarRimShader(pinkMat);
    const cyanMat = new THREE.MeshPhysicalMaterial({
      color: '#26C6DA',
      clearcoat: 0.78,
      roughness: 0.18,
    });
    applyPixarRimShader(cyanMat);
    const goldMat = new THREE.MeshPhysicalMaterial({
      color: '#FFD54F',
      emissive: '#FFAB00',
      emissiveIntensity: 1.5,
      clearcoat: 0.8,
      roughness: 0.18,
    });

    this.addTurboWheels([1.04, 0.34, -0.34, -1.04], 0.94, 0.32, '#26C6DA', '#EC407A', mats);

    const hull = new THREE.Mesh(new RoundedBoxGeometry(1.44, 0.34, 2.74, 4, 0.1), pinkMat);
    hull.position.set(0, 0.46, 0);
    hull.castShadow = true;
    this.chassisGroup.add(hull);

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

    const seat = new THREE.Mesh(new RoundedBoxGeometry(0.86, 0.14, 0.66, 3, 0.05), mats.cushion);
    seat.position.set(0, 0.62, -0.18);
    this.chassisGroup.add(seat);

    this.addRoundSteeringWheel(new THREE.Vector3(0, 0.98, 0.24), 0.55, cyanMat, goldMat, mats);
    this.addPedalAssembly(new THREE.Vector3(0, 0.54, 0.46), 0.22, goldMat, mats);
    this.driverMount.position.set(0, 0.69, -0.18);
  }

  // =========================================================================
  // 20 (TWENTY) — Twin-Ten Apricot & Gold Grand Champion Limousine (10 wheels!)
  // =========================================================================
  private buildCarTwenty(mats: SharedCarMaterials): void {
    const apricotMat = new THREE.MeshPhysicalMaterial({
      color: '#FFAB91',
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
      roughness: 0.16,
    });
    applyPixarRimShader(apricotMat);
    const goldMat = new THREE.MeshPhysicalMaterial({
      color: '#FFD54F',
      emissive: '#FFAB00',
      emissiveIntensity: 1.8,
      clearcoat: 0.88,
      roughness: 0.14,
      metalness: 0.36,
    });
    const orangeTrimMat = new THREE.MeshPhysicalMaterial({
      color: '#FF7043',
      clearcoat: 0.78,
      roughness: 0.18,
    });
    applyPixarRimShader(orangeTrimMat);

    // 5 pairs = 10 chunky glowing golden-rim wheels along the grand limousine chassis!
    this.addTurboWheels([1.22, 0.61, 0.0, -0.61, -1.22], 1.02, 0.33, '#FFD54F', '#FF7043', mats);

    const floor = new THREE.Mesh(
      new RoundedBoxGeometry(1.66, 0.22, 3.16, 4, 0.08),
      orangeTrimMat
    );
    floor.position.set(0, 0.35, 0);
    floor.castShadow = true;
    this.chassisGroup.add(floor);

    const limoHood = new THREE.Mesh(
      new RoundedBoxGeometry(1.42, 0.38, 1.18, 5, 0.14),
      apricotMat
    );
    limoHood.position.set(0, 0.54, 0.98);
    limoHood.castShadow = true;
    this.chassisGroup.add(limoHood);

    // Regal golden front radiator grille + orange racing stripe
    const grille = new THREE.Mesh(new RoundedBoxGeometry(0.82, 0.28, 0.14, 3, 0.04), goldMat);
    grille.position.set(0, 0.5, 1.56);
    this.chassisGroup.add(grille);

    const hoodStripe = new THREE.Mesh(
      new RoundedBoxGeometry(0.32, 0.05, 1.08, 2, 0.02),
      orangeTrimMat
    );
    hoodStripe.position.set(0, 0.74, 0.96);
    this.chassisGroup.add(hoodStripe);

    for (const side of [-1, 1]) {
      const sideBody = new THREE.Mesh(
        new RoundedBoxGeometry(0.36, 0.38, 2.02, 4, 0.11),
        apricotMat
      );
      sideBody.position.set(side * 0.76, 0.54, -0.02);
      sideBody.castShadow = true;
      this.chassisGroup.add(sideBody);

      const goldRail = new THREE.Mesh(
        new RoundedBoxGeometry(0.38, 0.09, 1.92, 2, 0.03),
        goldMat
      );
      goldRail.position.set(side * 0.76, 0.62, -0.02);
      this.chassisGroup.add(goldRail);

      // Swept gold champion tail fins
      const fin = new THREE.Mesh(
        new RoundedBoxGeometry(0.1, 0.5, 0.58, 3, 0.04),
        goldMat
      );
      fin.position.set(side * 0.68, 0.96, -1.28);
      fin.rotation.x = -0.26;
      fin.rotation.z = -side * 0.14;
      fin.castShadow = true;
      this.chassisGroup.add(fin);
    }

    const rearDeck = new THREE.Mesh(
      new RoundedBoxGeometry(1.42, 0.4, 0.76, 4, 0.12),
      apricotMat
    );
    rearDeck.position.set(0, 0.58, -1.14);
    rearDeck.castShadow = true;
    this.chassisGroup.add(rearDeck);

    // Grand Champion rear wing
    const grandWing = new THREE.Mesh(new RoundedBoxGeometry(1.68, 0.12, 0.38, 3, 0.04), goldMat);
    grandWing.position.set(0, 1.18, -1.32);
    grandWing.rotation.x = -0.14;
    grandWing.castShadow = true;
    this.chassisGroup.add(grandWing);

    this.addHeadlights(
      [new THREE.Vector3(-0.52, 0.54, 1.56), new THREE.Vector3(0.52, 0.54, 1.56)],
      false,
      mats,
      goldMat
    );
    this.addNumberMedallion(20, new THREE.Vector3(0, 0.78, 1.06), -Math.PI / 2 + 0.28, 0.32, mats);

    // Twin golden exhausts with glowing boost flames!
    this.addTurboExhausts(-1.54, 0.42, 0.58, goldMat, '#FFAB00', mats);

    const seat = new THREE.Mesh(new RoundedBoxGeometry(1.18, 0.14, 0.7, 3, 0.05), mats.cushion);
    seat.position.set(0, 0.5, -0.2);
    this.chassisGroup.add(seat);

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
    altitude = 0
  ): void {
    const clampedDt = Math.min(dt, 0.05);

    // Smooth steering & airborne transitions
    const steerLerp = 1 - Math.exp(-12 * clampedDt);
    this.smoothedSteer += (steerAngle - this.smoothedSteer) * steerLerp;

    const airTarget = isAirborne ? 1 : 0;
    this.smoothedAirborne += (airTarget - this.smoothedAirborne) * (1 - Math.exp(-10 * clampedDt));

    // Spin all N wheels smoothly proportional to each wheel's radius
    this.wheelDistance += speed * clampedDt;
    for (const entry of this.wheelSpinEntries) {
      entry.pivot.rotation.x = this.wheelDistance / entry.radius;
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

    // Pedal crank spin proportional to speed
    const pedalRate = Math.max(1.2, Math.abs(speed) * 0.65);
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

    // Bouncy suspension spring & dynamic lean into turns (extra expressive lean on 1 & 2!)
    const speedNorm = THREE.MathUtils.clamp(Math.abs(speed) / 28, 0, 1.4);
    const roadBounce =
      !isAirborne && speedNorm > 0.05
        ? Math.sin(time * (14 + speedNorm * 8)) * 0.022 * speedNorm
        : Math.sin(time * 3.5) * 0.008;

    const leanMultiplier = this.currentId <= 2 ? 1.35 : 1.0;
    const leanRoll = -this.smoothedSteer * (0.14 + 0.06 * speedNorm) * leanMultiplier;
    const pitchTilt = this.smoothedAirborne * -0.14 + (speed > 2 ? -0.025 * speedNorm : 0);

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
      const baseLen = 0.65 + speedNorm * 0.95 + (animState === 'celebrate' ? 0.35 : 0);
      const flicker = 0.85 + Math.sin(time * 28 + i * 1.7) * 0.26;
      flame.scale.set(1, baseLen * flicker, 1);
    }

    // Springy pop-in scale animation on driver swap + happy hop squash/stretch + transform elastic bounce
    const hopSquashXZ = 1 / Math.sqrt(Math.max(0.7, hopSquashY));
    if (this.swapPopTimer > 0) {
      this.swapPopTimer = Math.max(0, this.swapPopTimer - clampedDt);
      const progress = 1 - this.swapPopTimer / 0.42;
      const overshoot = 1 + Math.sin(progress * Math.PI) * 0.24 * (1 - progress * 0.4);
      this.driverMount.scale.setScalar(overshoot);
      if (hasTransformBounce) {
        this.chassisGroup.scale.set(
          hopSquashXZ * bounceScaleX,
          hopSquashY * bounceScaleY,
          hopSquashXZ * bounceScaleZ
        );
      } else {
        this.chassisGroup.scale.set(
          (1 + (overshoot - 1) * 0.25) * hopSquashXZ * flashPopScale,
          overshoot * hopSquashY * flashPopScale,
          hopSquashXZ * flashPopScale
        );
      }
    } else {
      this.driverMount.scale.setScalar(1);
      const popFactor = hasTransformBounce ? 1 : flashPopScale;
      this.chassisGroup.scale.set(
        hopSquashXZ * bounceScaleX * popFactor,
        hopSquashY * bounceScaleY * popFactor,
        hopSquashXZ * bounceScaleZ * popFactor
      );
    }

    // Keep highlighted wheel popped cleanly
    if (this.highlightedWheelIndex !== null && this.wheels[this.highlightedWheelIndex]) {
      this.wheels[this.highlightedWheelIndex].scale.setScalar(1.28);
    }

    // Delegate animation to driver NumberblockRig (forwarding steerAngle so pupils look into turns)
    const resolvedAnim: NumberblockAnimState =
      animState ?? (Math.abs(speed) > 1.5 ? 'racing' : 'idle');
    this.driverRig.update(clampedDt, time, resolvedAnim, -steerAngle * 1.4);
  }

  private disposeObjectTree(root: THREE.Object3D): void {
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();

    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (obj.geometry && !disposedGeos.has(obj.geometry)) {
          obj.geometry.dispose();
          disposedGeos.add(obj.geometry);
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (mat && !disposedMats.has(mat)) {
            if ('map' in mat && mat.map instanceof THREE.Texture) {
              mat.map.dispose();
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
      tex.dispose();
    }
    this.disposableTextures.length = 0;
  }

  public dispose(): void {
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
