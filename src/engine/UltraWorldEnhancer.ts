import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { NUMBERBLOCK_SPECS } from '../data/numberblocks';
import {
  AtmosphereTheme,
  CourseLayoutSetting,
  DesktopQualityTier,
  NumberblockId,
  WeatherSetting,
} from '../types/game';
import { AssetLibrary } from './AssetLibrary';
import { RallyTrack } from './TrackBuilder';

const RAINBOW_HEX = [
  '#FF3B30', // Red
  '#FF9500', // Orange
  '#FFCC00', // Yellow
  '#34C759', // Green
  '#00B4D8', // Cyan-Blue
  '#5856D6', // Indigo
  '#AF52DE', // Violet
];

const CITADEL_TOWER_IDS: NumberblockId[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

interface AmbientParticleState {
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  vx: number;
  vy: number;
  vz: number;
  phase: number;
  rotSpeedX: number;
  rotSpeedY: number;
  scale: number;
}

interface FireworkSpark {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  life: number;
  color: THREE.Color;
  baseScale: number;
}

interface FireworkRocket {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  fuse: number;
  color: THREE.Color;
  secondaryColor: THREE.Color;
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

function markSkipAO(obj: THREE.Object3D): void {
  obj.userData.skipAO = true;
  obj.traverse((child) => {
    child.userData.skipAO = true;
  });
}

export class UltraWorldEnhancer {
  public readonly group = new THREE.Group();

  private readonly track: RallyTrack;
  private theme: AtmosphereTheme;
  private courseLayout: CourseLayoutSetting = 'classic';
  private weather: WeatherSetting = 'clear';
  private qualityTier: DesktopQualityTier = 'ultra';
  private disposed = false;

  private static readonly activeEnhancers = new Set<UltraWorldEnhancer>();

  // 1. Ten-Tower Numberland Grand Citadel
  private citadelStars: THREE.Object3D[] = [];
  private citadelWindowMats: THREE.MeshStandardMaterial[] = [];
  private citadelStoneMats: THREE.MeshStandardMaterial[] = [];
  private citadelPeakMat: THREE.MeshStandardMaterial | null = null;

  // 2. Crystal Rainbow Tunnel
  private tunnelRainbowMats: THREE.MeshStandardMaterial[] = [];
  private tunnelCrystalMat: THREE.MeshPhysicalMaterial | null = null;

  // 3. 10,000 Instanced 3D Swaying Grass Blades
  private grassMesh: THREE.InstancedMesh | null = null;
  private grassClassicColors: THREE.Color[] = [];
  private grassSavannahColors: THREE.Color[] = [];
  private readonly maxGrassCount = 10000;
  private placedGrassCount = 10000;
  private readonly grassWindUniform = { value: 0 };

  // 4. 2 Striped Numberland Zeppelins / Airships
  private zeppelins: Array<{
    group: THREE.Group;
    propellers: THREE.Object3D[];
    center: THREE.Vector3;
    radiusX: number;
    radiusZ: number;
    baseY: number;
    speed: number;
    phase: number;
  }> = [];

  // 5. Distance-Culled Alternate-Frame Planar River Reflection
  private reflector: Reflector | null = null;
  private reflectorUniforms: {
    uTime: { value: number };
    uOpacity: { value: number };
    uTint: { value: THREE.Color };
  } | null = null;
  private readonly riverWorldPos = new THREE.Vector3();
  private reflectorFrameIndex = 0;
  private reflectorHasRenderedOnce = false;
  private readonly reflectorHiddenCache: THREE.Object3D[] = [];

  // 6. Starlight GP Neon Road Curb Glow
  private readonly curbGlowGroup = new THREE.Group();

  // 7. Ambient Petals / Fireflies + Aerial Finish Fireworks
  private petalMesh: THREE.InstancedMesh | null = null;
  private petalMat: THREE.MeshStandardMaterial | null = null;
  private fireflyMesh: THREE.InstancedMesh | null = null;
  private fireflyMat: THREE.MeshStandardMaterial | null = null;
  private readonly maxAmbientCount = 180;
  private ambientStates: AmbientParticleState[] = [];
  private ambientInitialized = false;
  private readonly ambientAnchor = new THREE.Vector3();

  private fireworkSparkMesh: THREE.InstancedMesh | null = null;
  private fireworkRocketMesh: THREE.InstancedMesh | null = null;
  private fireworkSparks: FireworkSpark[] = [];
  private fireworkRockets: FireworkRocket[] = [];
  private readonly finishAnchorPos = new THREE.Vector3();
  private fireworkAnchorPos = new THREE.Vector3();
  private fireworkBoostTimer = 0;
  private fireworkSpawnTimer = 0;

  private readonly extraTextures: THREE.Texture[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly tempVecA = new THREE.Vector3();
  private readonly tempVecB = new THREE.Vector3();
  private readonly tempColor = new THREE.Color();

  constructor(track: RallyTrack, initialTheme: AtmosphereTheme = 'morning') {
    this.track = track;
    this.theme = initialTheme;

    const finishSample = this.track.sampleAt(this.track.length - 44);
    this.finishAnchorPos.copy(finishSample.position).add(new THREE.Vector3(0, 26, 0));
    this.fireworkAnchorPos.copy(this.finishAnchorPos);

    this.buildGrandCitadel();
    this.buildCrystalRainbowTunnel();
    this.buildInstancedGrass();
    this.buildZeppelins();
    this.buildRiverReflector();
    this.buildStarlightCurbGlow();
    this.buildAmbientParticles();
    this.buildFireworksSystem();

    UltraWorldEnhancer.activeEnhancers.add(this);
    this.refreshPbr();
    this.setTheme(initialTheme);
    this.setQuality('ultra');
  }

  public static refreshAllActivePbr(): void {
    for (const enhancer of UltraWorldEnhancer.activeEnhancers) {
      enhancer.refreshPbr();
    }
  }

  public refreshPbr(): void {
    if (this.disposed) return;
    const stonePbr = AssetLibrary.getPbrSet('stone');
    if (stonePbr) {
      for (const mat of this.citadelStoneMats) {
        mat.map = stonePbr.albedo;
        mat.normalMap = stonePbr.normal;
        mat.normalScale.set(0.65, 0.65);
        mat.roughnessMap = stonePbr.roughness;
        mat.roughness = 0.88;
        mat.needsUpdate = true;
      }
    }
  }

  // =========================================================================
  // 1. Ten-Tower Numberland Grand Citadel (behind/above start gantry s = -28)
  // =========================================================================

  private buildGrandCitadel(): void {
    const startSample = this.track.sampleAt(0);
    const citadel = new THREE.Group();

    // Place 132m behind the road start on a distant sculpted Mount Numberland peak
    // so all 10 colorful Numberblock towers + open sky / Sunset / Aurora frame behind the gantry!
    const anchorPos = startSample.position
      .clone()
      .addScaledVector(startSample.tangent, -132);
    anchorPos.y -= 10.0;

    citadel.position.copy(anchorPos);
    citadel.lookAt(anchorPos.clone().add(startSample.tangent));
    citadel.scale.setScalar(0.86);

    const stoneMat = new THREE.MeshStandardMaterial({
      color: '#ECEFF4',
      roughness: 0.72,
      metalness: 0.04,
    });
    const stoneTrimMat = new THREE.MeshStandardMaterial({
      color: '#B8C4D4',
      roughness: 0.65,
      metalness: 0.08,
    });
    this.citadelStoneMats.push(stoneMat, stoneTrimMat);
    const peakMat = new THREE.MeshStandardMaterial({
      color: '#469C43',
      roughness: 0.88,
      metalness: 0.0,
    });
    this.citadelPeakMat = peakMat;
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#FFD54F',
      emissive: '#FFAB00',
      emissiveIntensity: 0.65,
      roughness: 0.22,
      metalness: 0.65,
    });

    const windowWarmMat = new THREE.MeshStandardMaterial({
      color: '#FFF8E1',
      emissive: '#FFB300',
      emissiveIntensity: 0.2,
      roughness: 0.2,
    });
    const windowRoseMat = new THREE.MeshStandardMaterial({
      color: '#FFF3E0',
      emissive: '#FF8A65',
      emissiveIntensity: 0.2,
      roughness: 0.2,
    });
    this.citadelWindowMats.push(windowWarmMat, windowRoseMat);

    // Sculpted Mount Numberland peak + stone castle terrace grounded into the valley
    const mountainBase = new THREE.Mesh(new THREE.CylinderGeometry(35, 72, 42, 18), peakMat);
    mountainBase.position.set(0, -23.5, 0);
    mountainBase.receiveShadow = true;
    citadel.add(mountainBase);

    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(35, 38, 5, 16), stoneTrimMat);
    plinth.position.set(0, -1.5, 0);
    plinth.receiveShadow = true;
    citadel.add(plinth);

    const rampartWall = new THREE.Mesh(new THREE.BoxGeometry(62, 10, 18), stoneMat);
    rampartWall.position.set(0, 5, 0);
    rampartWall.castShadow = true;
    rampartWall.receiveShadow = true;
    citadel.add(rampartWall);

    // Rampart cornice & crenellated battlements
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(63.4, 1.1, 19.2), stoneTrimMat);
    cornice.position.set(0, 10.2, 0);
    citadel.add(cornice);

    const merlonGeom = new THREE.BoxGeometry(2.1, 1.8, 1.4);
    for (let x = -28; x <= 28; x += 4.0) {
      const merlonFront = new THREE.Mesh(merlonGeom, stoneMat);
      merlonFront.position.set(x, 11.6, 8.9);
      merlonFront.castShadow = true;
      citadel.add(merlonFront);
    }

    // Grand arched castle keep gateway facing the start gantry
    const archPillarGeom = new THREE.CylinderGeometry(1.1, 1.3, 8.2, 12);
    for (const side of [-1, 1]) {
      const ap = new THREE.Mesh(archPillarGeom, stoneTrimMat);
      ap.position.set(side * 4.4, 4.1, 9.2);
      citadel.add(ap);
    }
    const archHeader = new THREE.Mesh(
      new THREE.TorusGeometry(4.4, 1.05, 10, 20, Math.PI),
      goldMat
    );
    archHeader.position.set(0, 6.2, 9.2);
    citadel.add(archHeader);

    const portalGlow = new THREE.Mesh(
      new THREE.CircleGeometry(3.8, 20, 0, Math.PI),
      windowWarmMat
    );
    portalGlow.position.set(0, 5.5, 9.05);
    citadel.add(portalGlow);

    // 10 Ascending Color-Coded Numberblock Towers (1..10) arranged in a grand crescent
    // Ordered so tallest towers crown the center & outer flanks smoothly ascend 1 -> 10
    const towerPlacements: Array<{ id: NumberblockId; x: number; z: number }> = [
      { id: 1, x: -27.5, z: 3.5 },
      { id: 3, x: -21.5, z: 1.0 },
      { id: 5, x: -15.2, z: -1.5 },
      { id: 7, x: -8.8, z: -3.4 },
      { id: 9, x: -2.9, z: -5.2 },
      { id: 10, x: 3.1, z: -5.6 },
      { id: 8, x: 9.2, z: -3.2 },
      { id: 6, x: 15.5, z: -1.3 },
      { id: 4, x: 21.6, z: 1.2 },
      { id: 2, x: 27.5, z: 3.6 },
    ];

    const starGeom = new THREE.OctahedronGeometry(1.15, 0);
    const windowGeom = new THREE.BoxGeometry(1.15, 1.85, 0.35);

    for (let i = 0; i < CITADEL_TOWER_IDS.length; i++) {
      const tp = towerPlacements[i];
      const spec = NUMBERBLOCK_SPECS[tp.id];
      const n = tp.id;
      const towerHeight = 11 + n * 2.35; // 13.35m (One) up to 34.5m (Ten)
      const radius = 2.0 + Math.min(n, 10) * 0.14;

      const towerGroup = new THREE.Group();
      towerGroup.position.set(tp.x, 8.5, tp.z);

      const primaryColor = n === 10 ? '#FFFFFF' : spec.primaryColor;
      const spireColor = n === 10 ? '#E53935' : n === 9 ? '#546E7A' : spec.primaryColor;

      const bodyMat = new THREE.MeshStandardMaterial({
        color: primaryColor,
        roughness: 0.32,
        metalness: 0.06,
      });
      const spireMat = new THREE.MeshStandardMaterial({
        color: spireColor,
        roughness: 0.28,
        metalness: 0.14,
      });

      // Main cylindrical tower shaft
      const shaft = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 0.9, radius, towerHeight, 14),
        bodyMat
      );
      shaft.position.y = towerHeight * 0.5;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      towerGroup.add(shaft);

      // Decorative stone/red belt rings (Numberblock 10 gets iconic red border bands!)
      const bandColor = n === 10 ? '#E53935' : '#FFFFFF';
      const bandMat = new THREE.MeshStandardMaterial({ color: bandColor, roughness: 0.35 });
      const upperRing = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 1.06, radius * 1.06, 0.85, 14),
        bandMat
      );
      upperRing.position.y = towerHeight - 0.5;
      towerGroup.add(upperRing);

      if (n === 7) {
        // Lucky Seven gets a cheerful rainbow collar band
        for (let rb = 0; rb < 7; rb++) {
          const rbBand = new THREE.Mesh(
            new THREE.CylinderGeometry(radius * 0.96, radius * 0.96, 0.9, 14),
            new THREE.MeshStandardMaterial({ color: RAINBOW_HEX[rb], roughness: 0.3 })
          );
          rbBand.position.y = 3.5 + rb * 1.1;
          towerGroup.add(rbBand);
        }
      }

      // Conical spire roof
      const spireHeight = 4.6 + n * 0.32;
      const spire = new THREE.Mesh(
        new THREE.ConeGeometry(radius * 1.24, spireHeight, 14),
        spireMat
      );
      spire.position.y = towerHeight + spireHeight * 0.5;
      spire.castShadow = true;
      towerGroup.add(spire);

      // Spinning golden star finial at the apex
      const finialStem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.18, 1.5, 8),
        goldMat
      );
      finialStem.position.y = towerHeight + spireHeight + 0.5;
      towerGroup.add(finialStem);

      const star = new THREE.Mesh(starGeom, goldMat);
      star.position.y = towerHeight + spireHeight + 1.85;
      star.scale.set(1.0, 1.25, 0.45);
      towerGroup.add(star);
      this.citadelStars.push(star);

      // Warm glowing arched/framed castle windows facing the track
      const windowRows = Math.max(2, Math.floor(n / 2) + 1);
      for (let w = 0; w < windowRows; w++) {
        const wy = 3.5 + w * 4.2;
        if (wy > towerHeight - 2.2) break;
        const winMat = (w + n) % 2 === 0 ? windowWarmMat : windowRoseMat;
        const win = new THREE.Mesh(windowGeom, winMat);
        win.position.set(0, wy, radius * 0.92);
        towerGroup.add(win);
      }

      citadel.add(towerGroup);
    }

    this.group.add(citadel);
  }

  // =========================================================================
  // 2. Crystal Rainbow Tunnel (~90m starting at s = track.length * 0.36)
  // =========================================================================

  private buildCrystalRainbowTunnel(): void {
    const startS = this.track.length * 0.36;
    const tunnelLength = 90;
    const endS = Math.min(this.track.length - 75, startS + tunnelLength);
    if (endS - startS < 30) return;

    const tunnelGroup = new THREE.Group();
    const archRadius = this.track.roadHalfWidth + 3.2; // ~14.2m radius clearing curbs & arches
    const ribCount = 14;

    const crystalMat = new THREE.MeshPhysicalMaterial({
      color: '#D8F6FF',
      emissive: '#38BDF8',
      emissiveIntensity: 0.22,
      roughness: 0.12,
      metalness: 0.08,
      transmission: 0.35,
      transparent: true,
      opacity: 0.46,
      flatShading: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.tunnelCrystalMat = crystalMat;

    const crystalBaseMat = new THREE.MeshStandardMaterial({
      color: '#90E0EF',
      emissive: '#00B4D8',
      emissiveIntensity: 0.35,
      roughness: 0.22,
      metalness: 0.25,
      flatShading: true,
    });

    // Faceted arch rib segment geometry (7 faceted arch segments per rib)
    const ribSegGeom = new THREE.CylinderGeometry(0.68, 0.82, 1.0, 6, 1);
    const buttressGeom = new THREE.OctahedronGeometry(1.45, 0);

    const pA = new THREE.Vector3();
    const pB = new THREE.Vector3();
    const mid = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const upAxis = new THREE.Vector3(0, 1, 0);

    for (let r = 0; r < ribCount; r++) {
      const t = r / (ribCount - 1);
      const s = THREE.MathUtils.lerp(startS, endS, t);
      const sample = this.track.sampleAt(s);

      // Anchor crystal buttresses on both roadsides outside curbs
      for (const side of [-1, 1]) {
        const buttress = new THREE.Mesh(buttressGeom, crystalBaseMat);
        buttress.position
          .copy(sample.position)
          .addScaledVector(sample.right, side * archRadius)
          .addScaledVector(sample.up, 0.7);
        buttress.scale.set(1.1, 1.8, 1.1);
        buttress.rotation.y = (r * 0.4 + side) * 0.7;
        tunnelGroup.add(buttress);
      }

      // Faceted translucent crystal arch rib spanning from -right to +right over sample.up
      const facets = 10;
      for (let f = 0; f < facets; f++) {
        const a0 = (f / facets) * Math.PI;
        const a1 = ((f + 1) / facets) * Math.PI;

        pA.copy(sample.position)
          .addScaledVector(sample.right, -Math.cos(a0) * archRadius)
          .addScaledVector(sample.up, Math.sin(a0) * archRadius + 0.3);
        pB.copy(sample.position)
          .addScaledVector(sample.right, -Math.cos(a1) * archRadius)
          .addScaledVector(sample.up, Math.sin(a1) * archRadius + 0.3);

        mid.addVectors(pA, pB).multiplyScalar(0.5);
        dir.subVectors(pB, pA);
        const segLen = dir.length();
        dir.normalize();

        const seg = new THREE.Mesh(ribSegGeom, crystalMat);
        seg.position.copy(mid);
        quat.setFromUnitVectors(upAxis, dir);
        seg.quaternion.copy(quat);
        seg.scale.set(1.0, segLen + 0.35, 1.35);
        seg.userData.skipAO = true;
        tunnelGroup.add(seg);
      }
    }

    // 7-Band HDR Rainbow Neon Rails running smoothly along the entire ~90m curved tunnel
    const railSampleCount = 26;
    const bandCount = 7;
    const bandAngles = [0.22, 0.36, 0.5, 0.64, 0.78, 0.92, 1.06]; // symmetric spread? Let's span 0.16*PI .. 0.84*PI!

    for (let b = 0; b < bandCount; b++) {
      const frac = b / (bandCount - 1);
      const theta = THREE.MathUtils.lerp(Math.PI * 0.14, Math.PI * 0.86, frac);
      void bandAngles;
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k <= railSampleCount; k++) {
        const s = THREE.MathUtils.lerp(startS - 1.5, endS + 1.5, k / railSampleCount);
        const smp = this.track.sampleAt(s);
        const pt = smp.position
          .clone()
          .addScaledVector(smp.right, -Math.cos(theta) * (archRadius - 0.55))
          .addScaledVector(smp.up, Math.sin(theta) * (archRadius - 0.55) + 0.3);
        pts.push(pt);
      }

      const curve = new THREE.CatmullRomCurve3(pts);
      const tubeGeom = new THREE.TubeGeometry(curve, 44, 0.2, 6, false);
      const color = RAINBOW_HEX[b];
      const railMat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 1.35,
        roughness: 0.16,
        metalness: 0.1,
      });
      this.tunnelRainbowMats.push(railMat);

      const railMesh = new THREE.Mesh(tubeGeom, railMat);
      railMesh.userData.skipAO = true;
      tunnelGroup.add(railMesh);
    }

    this.group.add(tunnelGroup);
  }

  // =========================================================================
  // 3. 10,000 Instanced 3D Swaying Grass Blades (±12.6m .. ±30m)
  // =========================================================================

  private computeHillYAt(s: number, absLat: number, sideSign: -1 | 1): number {
    const sVal = s + 28;
    // Matches TrackBuilder.buildHillsideGeometry latOffsets [roadHalfWidth + 1.15, roadHalfWidth + 7.0, roadHalfWidth + 17.0, 48]
    const lat0 = this.track.roadHalfWidth + 1.15;
    const lat1 = this.track.roadHalfWidth + 7.0;
    const lat2 = this.track.roadHalfWidth + 17.0;
    const y0 = -0.08;
    const y1 = -0.22 + Math.sin(sVal * 0.04 + sideSign) * 0.32;
    const y2 = 1.2 + Math.sin(sVal * 0.032 + sideSign * 1.4) * 1.35;
    const y3 = 4.6 + Math.sin(sVal * 0.024 + sideSign * 2.1) * 2.6;

    if (absLat <= lat1) {
      return THREE.MathUtils.lerp(y0, y1, THREE.MathUtils.clamp((absLat - lat0) / (lat1 - lat0), 0, 1));
    }
    if (absLat <= lat2) {
      return THREE.MathUtils.lerp(y1, y2, THREE.MathUtils.clamp((absLat - lat1) / (lat2 - lat1), 0, 1));
    }
    return THREE.MathUtils.lerp(y2, y3, THREE.MathUtils.clamp((absLat - lat2) / (48 - lat2), 0, 1));
  }

  private buildGrassBladeGeometry(): THREE.BufferGeometry {
    // 2-segment tapered slightly arched blade quad (4 triangles) for rich 3D silhouette
    const positions = new Float32Array([
      // Base row (y = 0)
      -0.11, 0.0, 0.0,
       0.11, 0.0, 0.0,
      // Mid row (y = 0.52)
      -0.075, 0.52, 0.04,
       0.075, 0.52, 0.04,
      // Tip (y = 1.0)
       0.0, 1.0, 0.13,
    ]);
    const normals = new Float32Array([
      0, 0.3, 0.95,
      0, 0.3, 0.95,
      0, 0.45, 0.89,
      0, 0.45, 0.89,
      0, 0.6, 0.8,
    ]);
    const indices = [0, 1, 2, 1, 3, 2, 2, 3, 4];

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geom.setIndex(indices);
    return geom;
  }

  private buildInstancedGrass(): void {
    const rand = mulberry32(8842);
    const bladeGeom = this.buildGrassBladeGeometry();

    const grassMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      roughness: 0.78,
      metalness: 0.0,
      side: THREE.DoubleSide,
      envMapIntensity: 0.35,
    });

    const windU = this.grassWindUniform;
    grassMat.onBeforeCompile = (shader) => {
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
          float swayAmt = clamp(position.y, 0.0, 1.0);
          swayAmt = swayAmt * swayAmt;
          float gust = sin(uWindTime * 2.3 + instX * 0.14 + instZ * 0.11);
          float ripple = cos(uWindTime * 3.4 + instZ * 0.21 - instX * 0.09);
          transformed.x += (gust * 0.24 + ripple * 0.08) * swayAmt;
          transformed.z += (ripple * 0.16) * swayAmt;`
        );
    };
    grassMat.customProgramCacheKey = () => 'ultra_grass_wind_sway_v1';

    const inst = new THREE.InstancedMesh(bladeGeom, grassMat, this.maxGrassCount);
    inst.castShadow = false;
    inst.receiveShadow = true;
    inst.frustumCulled = false;
    inst.userData.skipReflection = true;
    markSkipAO(inst);

    const riverS = this.track.length * 0.3;
    const minS = -18;
    const maxS = this.track.length + 22;

    // Pre-sample track slices every 2m so building 10,000 instances takes < 5ms
    const sliceSamples: Array<{ s: number; sample: ReturnType<RallyTrack['sampleAt']> }> = [];
    for (let s = minS; s <= maxS; s += 2) {
      if (Math.abs(s - riverS) < 16.5) continue;
      sliceSamples.push({ s, sample: this.track.sampleAt(s) });
    }

    const palette = [
      new THREE.Color('#3FA844'),
      new THREE.Color('#53C24D'),
      new THREE.Color('#6FD658'),
      new THREE.Color('#8CE062'),
      new THREE.Color('#47B34B'),
    ];
    const savannahPalette = [
      new THREE.Color('#E6B84C'),
      new THREE.Color('#D9A043'),
      new THREE.Color('#C8893A'),
      new THREE.Color('#F0C968'),
      new THREE.Color('#B87B35'),
    ];
    const col = new THREE.Color();
    const savCol = new THREE.Color();
    const pos = new THREE.Vector3();
    this.grassClassicColors = [];
    this.grassSavannahColors = [];

    // Generate scattered order across the whole track so lowering count for High/Balanced
    // reduces density uniformly everywhere, while strictly enforcing road clearance!
    let placed = 0;
    const maxAttempts = this.maxGrassCount * 4;
    for (let attempt = 0; attempt < maxAttempts && placed < this.maxGrassCount; attempt++) {
      const slice = sliceSamples[Math.floor(rand() * sliceSamples.length)];
      const s = slice.s + (rand() - 0.5) * 2.0;
      const sample = slice.sample;
      const side: -1 | 1 = rand() > 0.5 ? 1 : -1;
      const minLat = this.track.roadHalfWidth + 1.6;
      const maxLat = this.track.roadHalfWidth + 19.0;
      const absLat = minLat + Math.pow(rand(), 1.15) * (maxLat - minLat);

      pos.copy(sample.position).addScaledVector(sample.right, side * absLat);
      if (this.track.getRoadClearanceXZ(pos.x, pos.z).edgeClearance < 1.8) {
        continue;
      }
      pos.y += this.computeHillYAt(s, absLat, side) - 0.04;

      this.dummy.position.copy(pos);
      this.dummy.rotation.set(
        (rand() - 0.5) * 0.25,
        rand() * Math.PI * 2,
        (rand() - 0.5) * 0.2
      );
      const wScale = 0.85 + rand() * 0.75;
      const hScale = 0.65 + rand() * 0.85;
      this.dummy.scale.set(wScale, hScale, wScale);
      this.dummy.updateMatrix();
      inst.setMatrixAt(placed, this.dummy.matrix);

      const palIdx = Math.floor(rand() * palette.length);
      col.copy(palette[palIdx]);
      savCol.copy(savannahPalette[palIdx]);
      const tintJitter = (rand() - 0.5) * 0.08;
      col.offsetHSL(tintJitter * 0.3, 0, tintJitter);
      savCol.offsetHSL(tintJitter * 0.2, 0, tintJitter);
      this.grassClassicColors.push(col.clone());
      this.grassSavannahColors.push(savCol.clone());
      inst.setColorAt(placed, col);
      placed++;
    }

    this.placedGrassCount = placed;
    inst.count = placed;
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;

    this.grassMesh = inst;
    this.group.add(inst);
  }

  // =========================================================================
  // 4. 2 Striped Numberland Zeppelins / Airships
  // =========================================================================

  private createZeppelinTexture(
    stripeA: string,
    stripeB: string,
    bandColor: string,
    badgeNumber: number
  ): THREE.CanvasTexture {
    const w = 512;
    const h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      // Longitudinal colorful racing stripes
      const stripes = 8;
      const sh = h / stripes;
      for (let i = 0; i < stripes; i++) {
        ctx.fillStyle = i % 2 === 0 ? stripeA : stripeB;
        ctx.fillRect(0, i * sh, w, sh + 1);
      }

      // Equatorial cream-white racing band
      ctx.fillStyle = bandColor;
      ctx.fillRect(w * 0.34, 0, w * 0.32, h);

      // Numeral roundels on both flanks
      for (const py of [h * 0.25, h * 0.75]) {
        ctx.fillStyle = stripeA;
        ctx.beginPath();
        ctx.arc(w * 0.5, py, 34, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#1E293B';
        ctx.lineWidth = 4;
        ctx.stroke();

        ctx.fillStyle = stripeA === '#FDD835' ? '#1E293B' : '#FFFFFF';
        ctx.font = '900 40px "Fredoka", "Nunito", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(badgeNumber), w * 0.5, py + 2);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.needsUpdate = true;
    this.extraTextures.push(tex);
    return tex;
  }

  private buildZeppelins(): void {
    const midSample = this.track.sampleAt(this.track.length * 0.45);
    const startSample = this.track.sampleAt(this.track.length * 0.18);
    const minZeppelinY = Math.max(startSample.position.y, midSample.position.y) + 65;

    const specs = [
      {
        stripeA: '#E53935',
        stripeB: '#FFFFFF',
        band: '#29B6F6',
        finColor: '#FDD835',
        num: 10,
        center: startSample.position.clone().add(new THREE.Vector3(-40, 86, 120)),
        radiusX: 145,
        radiusZ: 210,
        baseY: Math.max(minZeppelinY, startSample.position.y + 84),
        speed: 0.085,
        phase: 0.3,
        scale: 2.25,
      },
      {
        stripeA: '#FDD835',
        stripeB: '#FB8C00',
        band: '#FFFFFF',
        finColor: '#43A047',
        num: 7,
        center: midSample.position.clone().add(new THREE.Vector3(50, 96, 140)),
        radiusX: 165,
        radiusZ: 240,
        baseY: Math.max(minZeppelinY, midSample.position.y + 92),
        speed: -0.072,
        phase: 2.4,
        scale: 2.5,
      },
    ];

    const hullGeom = new THREE.SphereGeometry(1, 24, 18);
    hullGeom.scale(1.0, 1.0, 2.75); // Elongated blimp aligned along +Z

    const noseCapGeom = new THREE.ConeGeometry(0.42, 0.85, 12);
    noseCapGeom.rotateX(Math.PI / 2);

    const finGeom = new THREE.BoxGeometry(0.14, 1.55, 2.1);
    const gondolaGeom = new THREE.BoxGeometry(0.75, 0.55, 2.2);
    const cabinWinGeom = new THREE.BoxGeometry(0.8, 0.22, 0.35);
    const propHubGeom = new THREE.CylinderGeometry(0.12, 0.12, 0.24, 8);
    propHubGeom.rotateX(Math.PI / 2);
    const propBladeGeom = new THREE.BoxGeometry(0.12, 0.95, 0.05);

    const gondolaMat = new THREE.MeshStandardMaterial({
      color: '#37474F',
      roughness: 0.42,
      metalness: 0.35,
    });
    const cabinWinMat = new THREE.MeshStandardMaterial({
      color: '#FFFDE7',
      emissive: '#FFD54F',
      emissiveIntensity: 1.5,
      roughness: 0.15,
    });
    const propMat = new THREE.MeshStandardMaterial({
      color: '#CFD8DC',
      roughness: 0.25,
      metalness: 0.7,
    });

    for (const spec of specs) {
      const airship = new THREE.Group();
      const propellers: THREE.Object3D[] = [];

      const hullTex = this.createZeppelinTexture(
        spec.stripeA,
        spec.stripeB,
        spec.band,
        spec.num
      );
      const hullMat = new THREE.MeshStandardMaterial({
        map: hullTex,
        roughness: 0.34,
        metalness: 0.08,
      });
      const finMat = new THREE.MeshStandardMaterial({
        color: spec.finColor,
        roughness: 0.36,
        metalness: 0.1,
      });

      const hull = new THREE.Mesh(hullGeom, hullMat);
      hull.scale.setScalar(2.6);
      airship.add(hull);

      const nose = new THREE.Mesh(noseCapGeom, finMat);
      nose.position.set(0, 0, 7.2);
      airship.add(nose);

      // 4 cruciform tail fins (top, bottom, left, right)
      const topFin = new THREE.Mesh(finGeom, finMat);
      topFin.position.set(0, 2.1, -5.6);
      topFin.rotation.x = -0.18;
      airship.add(topFin);

      const botFin = new THREE.Mesh(finGeom, finMat);
      botFin.position.set(0, -1.9, -5.6);
      botFin.rotation.x = 0.18;
      airship.add(botFin);

      for (const side of [-1, 1]) {
        const sideFin = new THREE.Mesh(finGeom, finMat);
        sideFin.rotation.z = Math.PI / 2;
        sideFin.position.set(side * 2.05, 0, -5.6);
        airship.add(sideFin);
      }

      // Suspended passenger gondola + glowing windows
      const gondola = new THREE.Mesh(gondolaGeom, gondolaMat);
      gondola.position.set(0, -2.85, 0.3);
      airship.add(gondola);

      for (let w = -0.65; w <= 0.65; w += 0.65) {
        const win = new THREE.Mesh(cabinWinGeom, cabinWinMat);
        win.position.set(0, -2.8, 0.3 + w);
        airship.add(win);
      }

      // Twin spinning propellers mounted on outriggers beside gondola + rear tail prop
      for (const side of [-1, 1]) {
        const propPivot = new THREE.Group();
        propPivot.position.set(side * 0.72, -2.82, -0.75);
        const hub = new THREE.Mesh(propHubGeom, propMat);
        const bladeA = new THREE.Mesh(propBladeGeom, propMat);
        const bladeB = new THREE.Mesh(propBladeGeom, propMat);
        bladeB.rotation.z = Math.PI / 2;
        propPivot.add(hub, bladeA, bladeB);
        airship.add(propPivot);
        propellers.push(propPivot);
      }

      const rearProp = new THREE.Group();
      rearProp.position.set(0, 0, -7.3);
      rearProp.scale.setScalar(1.35);
      rearProp.add(
        new THREE.Mesh(propHubGeom, propMat),
        new THREE.Mesh(propBladeGeom, propMat),
        (() => {
          const b = new THREE.Mesh(propBladeGeom, propMat);
          b.rotation.z = Math.PI / 2;
          return b;
        })()
      );
      airship.add(rearProp);
      propellers.push(rearProp);

      airship.scale.setScalar(spec.scale);
      this.group.add(airship);

      this.zeppelins.push({
        group: airship,
        propellers,
        center: spec.center,
        radiusX: spec.radiusX,
        radiusZ: spec.radiusZ,
        baseY: spec.baseY,
        speed: spec.speed,
        phase: spec.phase,
      });
    }
  }

  // =========================================================================
  // 5. Distance-Culled Planar River Reflection (Reflector 512x512)
  // =========================================================================

  private buildRiverReflector(): void {
    const riverS = this.track.length * 0.3;
    const sample = this.track.sampleAt(riverS);

    const anchor = new THREE.Group();
    const lookTarget = sample.position.clone().add(sample.tangent);
    anchor.position.copy(sample.position);
    anchor.up.copy(sample.up);
    anchor.lookAt(lookTarget);

    // Match TrackBuilder's river plane (160m x 22m) positioned just above riverShaderMat (-1.65)
    // so the translucent planar reflection blends cleanly over the caustics & foam!
    const riverLocalY = -1.53;
    this.riverWorldPos
      .copy(sample.position)
      .addScaledVector(sample.up, riverLocalY);

    const reflShader = {
      name: 'NumberlandRiverReflectorShader',
      uniforms: {
        color: { value: new THREE.Color('#80DEEA') },
        tDiffuse: { value: null },
        textureMatrix: { value: new THREE.Matrix4() },
        uTime: { value: 0 },
        uOpacity: { value: 0.38 },
        uTint: { value: new THREE.Color('#B2EBF2') },
      },
      vertexShader: /* glsl */ `
        uniform mat4 textureMatrix;
        varying vec4 vUv;
        varying vec2 vPlaneUv;
        #include <common>
        #include <logdepthbuf_pars_vertex>
        void main() {
          vPlaneUv = uv;
          vUv = textureMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          #include <logdepthbuf_vertex>
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse;
        uniform float uTime;
        uniform float uOpacity;
        uniform vec3 uTint;
        varying vec4 vUv;
        varying vec2 vPlaneUv;
        #include <logdepthbuf_pars_fragment>
        void main() {
          #include <logdepthbuf_fragment>
          vec4 projUv = vUv;
          float rippleX = sin(vPlaneUv.x * 65.0 - uTime * 2.8) * 0.08 + cos(vPlaneUv.y * 28.0 + uTime * 2.1) * 0.05;
          float rippleY = cos(vPlaneUv.x * 52.0 + uTime * 2.4) * 0.06;
          projUv.xy += vec2(rippleX, rippleY) * projUv.w * 0.03;

          vec4 refl = texture2DProj(tDiffuse, projUv);
          vec3 col = mix(refl.rgb, refl.rgb * uTint, 0.25);

          // Soft fade near the sandy riverbanks so shoreline foam stays crisp
          float bankDist = min(vPlaneUv.y, 1.0 - vPlaneUv.y);
          float edgeFade = smoothstep(0.02, 0.18, bankDist);
          gl_FragColor = vec4(col, uOpacity * edgeFade);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    };

    try {
      const reflGeom = new THREE.PlaneGeometry(158, 21.2);
      const reflector = new Reflector(reflGeom, {
        clipBias: 0.003,
        textureWidth: 512,
        textureHeight: 512,
        color: 0x80deea,
        multisample: 0,
        shader: reflShader,
      });

      // Restrict reflection virtual camera strictly to layer 0 (strip auxiliary detail layers)
      reflector.camera.layers.set(0);

      // Wrap Reflector.onBeforeRender:
      // 1) Render reflection on alternate frames (reusing valid texture on odd frames)
      // 2) Strip tiny/non-essential grass, particles, trails, petals, fireflies & fireworks from reflection pass
      const origOnBeforeRender = reflector.onBeforeRender.bind(reflector);
      reflector.onBeforeRender = (renderer, scene, camera, geometry, material, group) => {
        const frameIdx = this.reflectorFrameIndex++;
        if (this.reflectorHasRenderedOnce && (frameIdx & 1) === 1) {
          return;
        }
        this.reflectorHasRenderedOnce = true;

        const hidden = this.reflectorHiddenCache;
        hidden.length = 0;

        const hideIfVisible = (obj: THREE.Object3D | null) => {
          if (obj && obj.visible) {
            obj.visible = false;
            hidden.push(obj);
          }
        };

        hideIfVisible(this.grassMesh);
        hideIfVisible(this.petalMesh);
        hideIfVisible(this.fireflyMesh);
        hideIfVisible(this.fireworkSparkMesh);
        hideIfVisible(this.fireworkRocketMesh);
        hideIfVisible(this.curbGlowGroup);

        // Strip scene-level tiny/non-essential groups (particles, tire trails, rain, etc.)
        for (let i = 0; i < scene.children.length; i++) {
          const child = scene.children[i];
          if (child.visible && child.userData?.skipReflection) {
            child.visible = false;
            hidden.push(child);
          }
        }

        try {
          origOnBeforeRender(renderer, scene, camera, geometry, material, group);
        } finally {
          for (let i = 0; i < hidden.length; i++) {
            hidden[i].visible = true;
          }
          hidden.length = 0;
        }
      };

      const reflMat = reflector.material as THREE.ShaderMaterial;
      reflMat.transparent = true;
      reflMat.depthWrite = false;
      reflMat.polygonOffset = true;
      reflMat.polygonOffsetFactor = -2;

      this.reflectorUniforms = {
        uTime: reflMat.uniforms.uTime as { value: number },
        uOpacity: reflMat.uniforms.uOpacity as { value: number },
        uTint: reflMat.uniforms.uTint as { value: THREE.Color },
      };

      reflector.rotation.x = -Math.PI / 2;
      reflector.position.set(0, riverLocalY, 0);
      markSkipAO(reflector);

      anchor.add(reflector);
      this.group.add(anchor);
      this.reflector = reflector;
    } catch {
      this.reflector = null;
      this.reflectorUniforms = null;
    }
  }

  // =========================================================================
  // 6. Starlight GP Neon Road Curb Glow (±(roadHalfWidth + 0.35))
  // =========================================================================

  private buildStarlightCurbGlow(): void {
    const startS = -24;
    const endS = this.track.length + 36;
    const segStep = 4.0;
    const curbLat = this.track.roadHalfWidth + 0.35;

    const bucketMatrices: THREE.Matrix4[][] = RAINBOW_HEX.map(() => []);
    const upAxis = new THREE.Vector3(0, 1, 0);
    const quat = new THREE.Quaternion();
    const pos = new THREE.Vector3();

    let segIndex = 0;
    for (let s = startS; s < endS; s += segStep) {
      const s0 = this.track.sampleAt(s);
      const s1 = this.track.sampleAt(s + segStep);
      const colorBucket = segIndex % RAINBOW_HEX.length;

      for (const side of [-1, 1]) {
        const p0 = this.tempVecA
          .copy(s0.position)
          .addScaledVector(s0.right, side * curbLat)
          .addScaledVector(s0.up, 0.14);
        const p1 = this.tempVecB
          .copy(s1.position)
          .addScaledVector(s1.right, side * curbLat)
          .addScaledVector(s1.up, 0.14);

        pos.addVectors(p0, p1).multiplyScalar(0.5);
        const dir = p1.clone().sub(p0);
        const len = dir.length();
        if (len < 0.01) continue;
        dir.normalize();

        quat.setFromUnitVectors(upAxis, dir);
        this.dummy.position.copy(pos);
        this.dummy.quaternion.copy(quat);
        this.dummy.scale.set(1, len * 0.88, 1);
        this.dummy.updateMatrix();
        bucketMatrices[colorBucket].push(this.dummy.matrix.clone());
      }
      segIndex++;
    }

    const tubeGeom = new THREE.CylinderGeometry(0.11, 0.11, 1.0, 8);
    for (let b = 0; b < RAINBOW_HEX.length; b++) {
      const matrices = bucketMatrices[b];
      if (matrices.length === 0) continue;

      const hex = RAINBOW_HEX[b];
      const mat = new THREE.MeshStandardMaterial({
        color: hex,
        emissive: hex,
        emissiveIntensity: 1.95,
        roughness: 0.16,
        metalness: 0.08,
      });

      const inst = new THREE.InstancedMesh(tubeGeom, mat, matrices.length);
      inst.castShadow = false;
      inst.receiveShadow = false;
      for (let i = 0; i < matrices.length; i++) {
        inst.setMatrixAt(i, matrices[i]);
      }
      inst.instanceMatrix.needsUpdate = true;
      markSkipAO(inst);
      this.curbGlowGroup.add(inst);
    }

    this.curbGlowGroup.visible = this.theme === 'starlight';
    this.group.add(this.curbGlowGroup);
  }

  // =========================================================================
  // 7A. Drifting Ambient Petals (Morning/Sunset) / Fireflies (Starlight)
  // =========================================================================

  private buildAmbientParticles(): void {
    const rand = mulberry32(5519);

    // Soft curved cherry-blossom petal geometry
    const petalGeom = new THREE.PlaneGeometry(0.32, 0.22, 2, 1);
    const petalPos = petalGeom.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < petalPos.count; i++) {
      const x = petalPos.getX(i);
      const y = petalPos.getY(i);
      petalPos.setZ(i, (x * x + y * y) * 1.4);
    }
    petalGeom.computeVertexNormals();

    const petalMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      emissive: '#FF80AB',
      emissiveIntensity: 0.25,
      roughness: 0.55,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const petalInst = new THREE.InstancedMesh(petalGeom, petalMat, this.maxAmbientCount);
    petalInst.castShadow = false;
    petalInst.receiveShadow = false;
    petalInst.frustumCulled = false;
    markSkipAO(petalInst);

    // Glowing HDR golden firefly orb geometry
    const fireflyGeom = new THREE.IcosahedronGeometry(0.11, 0);
    const fireflyMat = new THREE.MeshStandardMaterial({
      color: '#FFFDE7',
      emissive: '#FFD54F',
      emissiveIntensity: 2.35,
      roughness: 0.15,
    });

    const fireflyInst = new THREE.InstancedMesh(fireflyGeom, fireflyMat, this.maxAmbientCount);
    fireflyInst.castShadow = false;
    fireflyInst.receiveShadow = false;
    fireflyInst.frustumCulled = false;
    markSkipAO(fireflyInst);

    const petalColors = [
      new THREE.Color('#FFB7D5'),
      new THREE.Color('#FFD6E7'),
      new THREE.Color('#FF9CC2'),
      new THREE.Color('#FFF0F6'),
    ];
    const fireflyColors = [
      new THREE.Color('#FFE082'),
      new THREE.Color('#FFD54F'),
      new THREE.Color('#B9F6CA'),
    ];

    for (let i = 0; i < this.maxAmbientCount; i++) {
      this.ambientStates.push({
        offsetX: (rand() - 0.5) * 86,
        offsetY: -4 + rand() * 26,
        offsetZ: (rand() - 0.5) * 86,
        vx: (rand() - 0.5) * 2.4,
        vy: -0.75 - rand() * 0.75,
        vz: (rand() - 0.5) * 2.4,
        phase: rand() * Math.PI * 2,
        rotSpeedX: (rand() - 0.5) * 3.0,
        rotSpeedY: (rand() - 0.5) * 3.4,
        scale: 0.75 + rand() * 0.75,
      });

      petalInst.setColorAt(i, petalColors[i % petalColors.length]);
      fireflyInst.setColorAt(i, fireflyColors[i % fireflyColors.length]);
    }
    if (petalInst.instanceColor) petalInst.instanceColor.needsUpdate = true;
    if (fireflyInst.instanceColor) fireflyInst.instanceColor.needsUpdate = true;

    this.petalMat = petalMat;
    this.fireflyMat = fireflyMat;
    this.petalMesh = petalInst;
    this.fireflyMesh = fireflyInst;
    this.group.add(petalInst, fireflyInst);
  }

  // =========================================================================
  // 7B. Multi-Burst Aerial Finish Fireworks
  // =========================================================================

  private buildFireworksSystem(): void {
    const maxSparks = 480;
    const maxRockets = 16;

    const sparkGeom = new THREE.OctahedronGeometry(0.28, 0);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sparkMesh = new THREE.InstancedMesh(sparkGeom, sparkMat, maxSparks);
    sparkMesh.castShadow = false;
    sparkMesh.receiveShadow = false;
    sparkMesh.frustumCulled = false;
    sparkMesh.count = 0;
    markSkipAO(sparkMesh);

    const rocketGeom = new THREE.SphereGeometry(0.32, 8, 6);
    const rocketMat = new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const rocketMesh = new THREE.InstancedMesh(rocketGeom, rocketMat, maxRockets);
    rocketMesh.castShadow = false;
    rocketMesh.receiveShadow = false;
    rocketMesh.frustumCulled = false;
    rocketMesh.count = 0;
    markSkipAO(rocketMesh);

    for (let i = 0; i < maxSparks; i++) {
      this.fireworkSparks.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        age: 0,
        life: 1.5,
        color: new THREE.Color('#FFD54F'),
        baseScale: 1,
      });
    }
    for (let i = 0; i < maxRockets; i++) {
      this.fireworkRockets.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        age: 0,
        fuse: 1.1,
        color: new THREE.Color('#FF5252'),
        secondaryColor: new THREE.Color('#FFD54F'),
      });
    }

    this.fireworkSparkMesh = sparkMesh;
    this.fireworkRocketMesh = rocketMesh;
    this.group.add(sparkMesh, rocketMesh);
  }

  private launchFireworkRocket(basePos: THREE.Vector3): void {
    const rocket = this.fireworkRockets.find((r) => !r.active);
    if (!rocket) return;

    const palette = ['#FF5252', '#FFD54F', '#29B6F6', '#69F0AE', '#FF80AB', '#BA68C8', '#FF9100'];
    const c1 = palette[Math.floor(Math.random() * palette.length)];
    const c2 = palette[Math.floor(Math.random() * palette.length)];

    rocket.active = true;
    rocket.age = 0;
    rocket.fuse = 0.72 + Math.random() * 0.42;
    rocket.pos.set(
      basePos.x + (Math.random() - 0.5) * 34,
      basePos.y - 12,
      basePos.z + (Math.random() - 0.5) * 26
    );
    rocket.vel.set(
      (Math.random() - 0.5) * 6,
      24 + Math.random() * 10,
      (Math.random() - 0.5) * 6
    );
    rocket.color.set(c1).multiplyScalar(2.4); // HDR bloom!
    rocket.secondaryColor.set(c2).multiplyScalar(2.4);
  }

  private detonateFirework(rocket: FireworkRocket): void {
    const sparkCount = 44;
    let spawned = 0;

    for (let i = 0; i < this.fireworkSparks.length && spawned < sparkCount; i++) {
      const sp = this.fireworkSparks[i];
      if (sp.active) continue;

      // Uniform spherical shell + slight ring variation
      const u = Math.random() * 2 - 1;
      const theta = Math.random() * Math.PI * 2;
      const rHoriz = Math.sqrt(Math.max(0, 1 - u * u));
      const speed = 11 + Math.random() * 10;

      sp.active = true;
      sp.age = 0;
      sp.life = 1.25 + Math.random() * 0.7;
      sp.pos.copy(rocket.pos);
      sp.vel.set(
        rHoriz * Math.cos(theta) * speed,
        u * speed + 3.5,
        rHoriz * Math.sin(theta) * speed
      );
      sp.color.copy(spawned % 3 === 0 ? rocket.secondaryColor : rocket.color);
      sp.baseScale = 0.85 + Math.random() * 0.75;
      spawned++;
    }
  }

  public triggerFinishFireworks(anchorPos: THREE.Vector3): void {
    if (this.disposed) return;
    this.fireworkAnchorPos.copy(anchorPos);
    this.fireworkBoostTimer = Math.max(this.fireworkBoostTimer, 9.0);
    // Launch immediate celebratory multi-burst salvo
    for (let i = 0; i < 4; i++) {
      this.launchFireworkRocket(this.fireworkAnchorPos);
    }
  }

  // =========================================================================
  // Theme, Quality, Update & Dispose
  // =========================================================================

  public setCourseBiome(layout: CourseLayoutSetting): void {
    if (this.disposed) return;
    this.courseLayout = layout;
    this.refreshVisualState();
  }

  public setWeather(weather: WeatherSetting): void {
    if (this.disposed) return;
    this.weather = weather;
    this.refreshVisualState();
  }

  public setTheme(theme: AtmosphereTheme): void {
    if (this.disposed) return;
    this.theme = theme;
    this.refreshVisualState();
  }

  private refreshVisualState(): void {
    const isStarlight = this.theme === 'starlight';
    const isSunset = this.theme === 'sunset';
    const isGP = this.courseLayout === 'grand-prix';
    const isCoaster = this.courseLayout === 'coaster';
    const isSunshower = this.weather === 'sunshower';

    // Citadel windows: warm subtle glow in morning (0.2), bright cozy beacon in sunset & starlight (1.8)
    const windowIntensity = isStarlight || isSunset ? 1.8 : 0.2;
    for (const mat of this.citadelWindowMats) {
      mat.emissiveIntensity = windowIntensity;
    }

    // Citadel stone & peak biome tinting
    if (this.citadelStoneMats.length >= 2) {
      const stoneMat = this.citadelStoneMats[0];
      const trimMat = this.citadelStoneMats[1];
      if (isGP) {
        stoneMat.color.set('#F5D5B8');
        trimMat.color.set('#D99B6C');
        stoneMat.emissive.set('#FF8A50');
        trimMat.emissive.set('#FF7043');
        stoneMat.emissiveIntensity = 0.16;
        trimMat.emissiveIntensity = 0.14;
      } else if (isCoaster) {
        stoneMat.color.set('#F8FBFF');
        trimMat.color.set('#CFE6FF');
        stoneMat.emissive.set('#90CAF9');
        trimMat.emissive.set('#64B5F6');
        stoneMat.emissiveIntensity = 0.08;
        trimMat.emissiveIntensity = 0.06;
      } else {
        stoneMat.color.set('#ECEFF4');
        trimMat.color.set('#B8C4D4');
        stoneMat.emissive.set('#000000');
        trimMat.emissive.set('#000000');
        stoneMat.emissiveIntensity = 0;
        trimMat.emissiveIntensity = 0;
      }
    }
    if (this.citadelPeakMat) {
      this.citadelPeakMat.color.set(
        isGP ? '#C46A41' : isCoaster ? '#E3F4FF' : '#469C43'
      );
    }

    // Grass visibility & biome palette (hidden on Sky Coaster, golden savannah on GP, emerald on Classic)
    if (this.grassMesh) {
      this.grassMesh.visible = !isCoaster;
      if (!isCoaster) {
        const srcColors = isGP ? this.grassSavannahColors : this.grassClassicColors;
        const limit = Math.min(srcColors.length, this.placedGrassCount);
        for (let i = 0; i < limit; i++) {
          this.grassMesh.setColorAt(i, srcColors[i]);
        }
        if (this.grassMesh.instanceColor) {
          this.grassMesh.instanceColor.needsUpdate = true;
        }
      }
    }

    // Crystal Rainbow Tunnel HDR neon rails
    const tunnelIntensity = isStarlight ? 1.9 : 1.35;
    for (const mat of this.tunnelRainbowMats) {
      mat.emissiveIntensity = tunnelIntensity;
    }
    if (this.tunnelCrystalMat) {
      this.tunnelCrystalMat.emissiveIntensity = isStarlight ? 0.55 : isSunshower ? 0.34 : 0.22;
      this.tunnelCrystalMat.opacity = isStarlight ? 0.52 : 0.44;
    }

    // Starlight GP Neon Road Curb Glow
    this.curbGlowGroup.visible = isStarlight;

    // Ambient floating particles: petals/sparkles in morning/sunset, HDR golden fireflies in starlight
    if (this.petalMesh) this.petalMesh.visible = !isStarlight;
    if (this.fireflyMesh) this.fireflyMesh.visible = isStarlight;

    if (this.petalMat) {
      if (isSunshower) {
        this.petalMat.emissive.set('#B2F2FF');
        this.petalMat.emissiveIntensity = isCoaster ? 1.15 : 0.85;
        this.petalMat.opacity = 0.94;
      } else if (isCoaster) {
        this.petalMat.emissive.set('#BCE6FF');
        this.petalMat.emissiveIntensity = 0.72;
        this.petalMat.opacity = 0.92;
      } else {
        this.petalMat.emissive.set('#FF80AB');
        this.petalMat.emissiveIntensity = 0.25;
        this.petalMat.opacity = 0.88;
      }
    }
    if (this.fireflyMat) {
      this.fireflyMat.emissiveIntensity = isSunshower ? 2.75 : isCoaster ? 2.55 : 2.35;
    }

    // River Reflector tint & opacity (boosted shimmer on sunshower!)
    if (this.reflectorUniforms) {
      const shimmerBonus = isSunshower ? 0.14 : 0.0;
      if (isStarlight) {
        this.reflectorUniforms.uOpacity.value = Math.min(0.72, 0.52 + shimmerBonus);
        this.reflectorUniforms.uTint.value.set(isSunshower ? '#B3E5FC' : '#90CAF9');
      } else if (isSunset) {
        this.reflectorUniforms.uOpacity.value = Math.min(0.68, 0.44 + shimmerBonus);
        this.reflectorUniforms.uTint.value.set(isSunshower ? '#FFF3D6' : '#FFE0B2');
      } else {
        this.reflectorUniforms.uOpacity.value = Math.min(0.65, 0.38 + shimmerBonus);
        this.reflectorUniforms.uTint.value.set(isSunshower ? '#DCF9FF' : '#B2EBF2');
      }
    }
  }

  public setQuality(tier: DesktopQualityTier): void {
    if (this.disposed) return;
    this.qualityTier = tier;

    if (this.grassMesh) {
      const targetGrass =
        tier === 'ultra' ? this.maxGrassCount : tier === 'high' ? 5500 : 1800;
      this.grassMesh.count = Math.min(this.placedGrassCount, targetGrass);
    }

    const ambientCount = tier === 'ultra' ? 180 : tier === 'high' ? 120 : 65;
    if (this.petalMesh) this.petalMesh.count = ambientCount;
    if (this.fireflyMesh) this.fireflyMesh.count = ambientCount;

    if (this.reflector && tier === 'balanced') {
      this.reflector.visible = false;
    }
  }

  public update(dt: number, time: number, cameraPos: THREE.Vector3): void {
    if (this.disposed) return;
    const clampedDt = Math.min(Math.max(dt, 0), 0.05);

    // 1. Spin Citadel golden star finials
    for (let i = 0; i < this.citadelStars.length; i++) {
      this.citadelStars[i].rotation.y = time * 1.45 + i * 0.55;
    }

    // 2. Wind-sway uniform for 10,000 grass blades
    this.grassWindUniform.value = time;

    // 3. Patrol Striped Numberland Zeppelins & spin propellers
    for (const z of this.zeppelins) {
      const ang = time * z.speed + z.phase;
      const nextAng = ang + (z.speed >= 0 ? 0.05 : -0.05);

      const x = z.center.x + Math.cos(ang) * z.radiusX;
      const zPos = z.center.z + Math.sin(ang) * z.radiusZ;
      const y = z.baseY + Math.sin(time * 0.55 + z.phase) * 4.5;

      const nx = z.center.x + Math.cos(nextAng) * z.radiusX;
      const nz = z.center.z + Math.sin(nextAng) * z.radiusZ;

      z.group.position.set(x, y, zPos);
      z.group.lookAt(nx, y, nz);
      z.group.rotateZ(Math.sin(time * 0.5 + z.phase) * 0.04);

      for (const prop of z.propellers) {
        prop.rotation.z += clampedDt * 18;
      }
    }

    // 4. Distance-culled Alternate-Frame Planar River Reflection (0 GPU cost outside 90m or on Balanced tier)
    if (this.reflector) {
      const inRange = cameraPos.distanceToSquared(this.riverWorldPos) < 90 * 90;
      const shouldShow = inRange && this.qualityTier !== 'balanced';
      if (!shouldShow && this.reflector.visible) {
        this.reflectorHasRenderedOnce = false;
      }
      this.reflector.visible = shouldShow;
      if (shouldShow && this.reflectorUniforms) {
        this.reflectorUniforms.uTime.value = this.weather === 'sunshower' ? time * 1.45 : time;
      }
    }

    // 5. Ambient Petals / Fireflies orbiting gently around cameraPos
    this.updateAmbientParticles(clampedDt, time, cameraPos);

    // 6. Aerial Finish Fireworks (continuous in Starlight / when triggered at Finish)
    this.updateFireworks(clampedDt, cameraPos);
  }

  private updateAmbientParticles(dt: number, time: number, cameraPos: THREE.Vector3): void {
    const isStarlight = this.theme === 'starlight';
    const isCoaster = this.courseLayout === 'coaster';
    const isSunshower = this.weather === 'sunshower';
    const activeMesh = isStarlight ? this.fireflyMesh : this.petalMesh;
    if (!activeMesh) return;

    if (!this.ambientInitialized) {
      this.ambientAnchor.copy(cameraPos);
      this.ambientInitialized = true;
    }

    const halfSpan = 43;
    const count = activeMesh.count;
    const coasterHeightLift = isCoaster ? 3.8 : 0.0;
    const scaleBoost = (isCoaster ? 1.24 : 1.0) * (isSunshower ? 1.15 : 1.0);

    for (let i = 0; i < count; i++) {
      const st = this.ambientStates[i];
      if (isStarlight) {
        // Gentle firefly meander upward & sideways
        st.offsetX += (st.vx * 0.45 + Math.sin(time * 1.1 + st.phase) * 0.8) * dt;
        st.offsetY += Math.cos(time * 1.6 + st.phase) * 0.7 * dt;
        st.offsetZ += (st.vz * 0.45 + Math.cos(time * 0.9 + st.phase) * 0.8) * dt;
      } else {
        // Floating blossom petal / sky-sparkle drift
        st.offsetX += (st.vx + Math.sin(time * 1.4 + st.phase) * 1.1) * dt;
        st.offsetY += st.vy * (isCoaster ? 0.55 : 1.0) * dt;
        st.offsetZ += (st.vz + Math.cos(time * 1.2 + st.phase) * 1.1) * dt;
      }

      // Wrap relative to cameraPos so particles surround the player seamlessly
      const worldX = cameraPos.x + ((((st.offsetX - cameraPos.x + halfSpan) % (halfSpan * 2)) + halfSpan * 2) % (halfSpan * 2) - halfSpan);
      const worldZ = cameraPos.z + ((((st.offsetZ - cameraPos.z + halfSpan) % (halfSpan * 2)) + halfSpan * 2) % (halfSpan * 2) - halfSpan);

      if (st.offsetY < -5) st.offsetY = 22;
      if (st.offsetY > 24) st.offsetY = -3;

      this.dummy.position.set(worldX, cameraPos.y + st.offsetY + coasterHeightLift, worldZ);

      if (isStarlight) {
        const pulse = 0.55 + 0.65 * (0.5 + 0.5 * Math.sin(time * 4.2 + st.phase * 2.0));
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.setScalar(st.scale * pulse * scaleBoost);
      } else {
        const mistPulse = isSunshower || isCoaster
          ? 0.82 + 0.36 * (0.5 + 0.5 * Math.sin(time * 5.0 + st.phase * 2.3))
          : 1.0;
        this.dummy.rotation.set(
          time * st.rotSpeedX + st.phase,
          time * st.rotSpeedY + st.phase,
          Math.sin(time * 2.0 + st.phase) * 0.6
        );
        this.dummy.scale.setScalar(st.scale * scaleBoost * mistPulse);
      }

      this.dummy.updateMatrix();
      activeMesh.setMatrixAt(i, this.dummy.matrix);
    }

    activeMesh.instanceMatrix.needsUpdate = true;
  }

  private updateFireworks(dt: number, cameraPos: THREE.Vector3): void {
    const isStarlight = this.theme === 'starlight';
    const nearFinish = cameraPos.distanceTo(this.finishAnchorPos) < 340;
    const continuousShow = (isStarlight && nearFinish) || this.fireworkBoostTimer > 0;

    if (this.fireworkBoostTimer > 0) {
      this.fireworkBoostTimer = Math.max(0, this.fireworkBoostTimer - dt);
    }

    if (continuousShow) {
      this.fireworkSpawnTimer -= dt;
      if (this.fireworkSpawnTimer <= 0) {
        const anchor = this.fireworkBoostTimer > 0 ? this.fireworkAnchorPos : this.finishAnchorPos;
        this.launchFireworkRocket(anchor);
        this.fireworkSpawnTimer = this.fireworkBoostTimer > 0 ? 0.42 : 0.95;
      }
    }

    // Update rising rockets
    let activeRockets = 0;
    if (this.fireworkRocketMesh) {
      for (let i = 0; i < this.fireworkRockets.length; i++) {
        const r = this.fireworkRockets[i];
        if (!r.active) continue;

        r.age += dt;
        r.vel.y -= 9.5 * dt;
        r.pos.addScaledVector(r.vel, dt);

        if (r.age >= r.fuse) {
          r.active = false;
          this.detonateFirework(r);
          continue;
        }

        this.dummy.position.copy(r.pos);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.setScalar(1.0);
        this.dummy.updateMatrix();
        this.fireworkRocketMesh.setMatrixAt(activeRockets, this.dummy.matrix);
        this.fireworkRocketMesh.setColorAt(activeRockets, r.color);
        activeRockets++;
      }
      this.fireworkRocketMesh.count = activeRockets;
      this.fireworkRocketMesh.instanceMatrix.needsUpdate = true;
      if (this.fireworkRocketMesh.instanceColor) {
        this.fireworkRocketMesh.instanceColor.needsUpdate = true;
      }
    }

    // Update starburst sparks
    let activeSparks = 0;
    if (this.fireworkSparkMesh) {
      for (let i = 0; i < this.fireworkSparks.length; i++) {
        const sp = this.fireworkSparks[i];
        if (!sp.active) continue;

        sp.age += dt;
        if (sp.age >= sp.life) {
          sp.active = false;
          continue;
        }

        const t = sp.age / sp.life;
        sp.vel.multiplyScalar(Math.max(0, 1 - 1.45 * dt));
        sp.vel.y -= 7.8 * dt;
        sp.pos.addScaledVector(sp.vel, dt);

        const fade = (1 - t) * (1 - t * 0.4);
        this.dummy.position.copy(sp.pos);
        this.dummy.rotation.set(sp.age * 4, sp.age * 3, 0);
        this.dummy.scale.setScalar(sp.baseScale * Math.max(0.05, fade));
        this.dummy.updateMatrix();
        this.fireworkSparkMesh.setMatrixAt(activeSparks, this.dummy.matrix);

        this.tempColor.copy(sp.color).multiplyScalar(Math.max(0.1, fade));
        this.fireworkSparkMesh.setColorAt(activeSparks, this.tempColor);
        activeSparks++;
      }
      this.fireworkSparkMesh.count = activeSparks;
      this.fireworkSparkMesh.instanceMatrix.needsUpdate = true;
      if (this.fireworkSparkMesh.instanceColor) {
        this.fireworkSparkMesh.instanceColor.needsUpdate = true;
      }
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    UltraWorldEnhancer.activeEnhancers.delete(this);

    if (this.reflector) {
      this.reflector.geometry.dispose();
      this.reflector.dispose();
      this.reflector = null;
      this.reflectorUniforms = null;
    }

    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const textures = new Set<THREE.Texture>(this.extraTextures);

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

    for (const g of geometries) {
      if (!AssetLibrary.isSharedAsset(g)) g.dispose();
    }
    for (const m of materials) {
      const anyMat = m as unknown as {
        map?: THREE.Texture | null;
        normalMap?: THREE.Texture | null;
        roughnessMap?: THREE.Texture | null;
      };
      if (anyMat.map && !AssetLibrary.isSharedAsset(anyMat.map)) textures.add(anyMat.map);
      if (anyMat.normalMap && !AssetLibrary.isSharedAsset(anyMat.normalMap)) textures.add(anyMat.normalMap);
      if (anyMat.roughnessMap && !AssetLibrary.isSharedAsset(anyMat.roughnessMap)) {
        textures.add(anyMat.roughnessMap);
      }
      if (!AssetLibrary.isSharedAsset(m)) m.dispose();
    }
    for (const t of textures) {
      if (!AssetLibrary.isSharedAsset(t)) t.dispose();
    }

    this.citadelStars = [];
    this.citadelWindowMats = [];
    this.citadelStoneMats = [];
    this.citadelPeakMat = null;
    this.tunnelRainbowMats = [];
    this.tunnelCrystalMat = null;
    this.grassMesh = null;
    this.grassClassicColors = [];
    this.grassSavannahColors = [];
    this.zeppelins = [];
    this.petalMesh = null;
    this.petalMat = null;
    this.fireflyMesh = null;
    this.fireflyMat = null;
    this.ambientStates = [];
    this.fireworkSparkMesh = null;
    this.fireworkRocketMesh = null;
    this.fireworkSparks = [];
    this.fireworkRockets = [];
    this.group.clear();
  }
}
