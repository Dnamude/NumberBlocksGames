import * as THREE from 'three';
import { NUMBERBLOCK_SPECS } from '../data/numberblocks';
import {
  CountTargetSetting,
  GameMode,
  NumberblockId,
  TrackFeature,
} from '../types/game';
import {
  createAsphaltBumpTexture,
  createCheckerTexture,
  createGrassTexture,
  createMudTexture,
  createNumberBadgeTexture,
  createRoadTexture,
  createTrackNumberDecalTexture,
  createWaterTexture,
  createWoodRampTexture,
} from '../utils/textures';

export interface TrackSample {
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  width: number;
  dipHeight: number;
}

export interface BlobPickup {
  id: string;
  mesh: THREE.Group;
  s: number;
  laneX: number;
  collected: boolean;
  color: string;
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

interface AnimatedFlower {
  mesh: THREE.Object3D;
  phase: number;
  baseRotZ: number;
}

export class RallyTrack {
  public group: THREE.Group;
  public length: number;
  public roadHalfWidth = 11;
  public features: TrackFeature[] = [];
  public featureMeshes: Map<string, THREE.Object3D> = new Map();
  public blobPickups: BlobPickup[] = [];
  public finishTrophy: THREE.Group;

  private windmills: THREE.Object3D[] = [];
  private animatedBadges: AnimatedBadge[] = [];
  private spectators: AnimatedSpectator[] = [];
  private animatedFlowers: AnimatedFlower[] = [];
  private riverTexture: THREE.CanvasTexture | null = null;
  private treeSphereCache: Map<number, THREE.SphereGeometry> = new Map();
  private pineResources: {
    trunkMat: THREE.MeshStandardMaterial;
    lowerTrunkGeom: THREE.CylinderGeometry;
    upperTrunkGeom: THREE.CylinderGeometry;
    deepGreen: THREE.MeshStandardMaterial;
    sunnyGreen: THREE.MeshStandardMaterial;
    highlightGreen: THREE.MeshStandardMaterial;
  } | null = null;
  private lollipopResources: {
    trunkMat: THREE.MeshStandardMaterial;
    baseTrunkGeom: THREE.CylinderGeometry;
    upperTrunkGeom: THREE.CylinderGeometry;
    canopyMats: Map<
      string,
      {
        main: THREE.MeshStandardMaterial;
        highlight: THREE.MeshStandardMaterial;
        shade: THREE.MeshStandardMaterial;
      }
    >;
  } | null = null;
  private daisyResources: {
    stemMat: THREE.MeshStandardMaterial;
    petalMat: THREE.MeshStandardMaterial;
    centerMats: Map<string, THREE.MeshStandardMaterial>;
    stemGeom: THREE.CylinderGeometry;
    leafGeom: THREE.SphereGeometry;
    buttonGeom: THREE.SphereGeometry;
    petalGeom: THREE.SphereGeometry;
  } | null = null;
  private buntingResources: {
    poleMat: THREE.MeshStandardMaterial;
    cordMat: THREE.MeshStandardMaterial;
    goldMat: THREE.MeshStandardMaterial;
    flagMats: THREE.MeshStandardMaterial[];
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
  private disposed = false;

  constructor(mode: GameMode, maxCountTarget: CountTargetSetting, trackLength = 1950) {
    this.length = trackLength;
    this.group = new THREE.Group();
    this.finishTrophy = new THREE.Group();

    this.buildTerrainAndRoad();
    this.buildStartGantry(12);
    this.buildFinishArea(this.length - 44);
    this.buildScenicProps();

    if (mode === 'count-cruise') {
      this.buildCountCruiseFeatures(maxCountTarget);
    } else if (mode === 'times-share') {
      this.buildTimesShareFeatures();
    } else {
      this.buildRallyMathFeatures();
    }
  }

  private computeTrackPoint(s: number, out: THREE.Vector3): number {
    const x =
      Math.sin(s * 0.0075) * 34 +
      Math.sin(s * 0.017) * 14 +
      Math.sin(s * 0.0032) * 18;
    let dipHeight = 0;

    const dipStart = this.length * 0.5;
    const dipEnd = this.length * 0.64;
    const dipSpan = Math.max(120, dipEnd - dipStart);

    if (s >= dipStart && s <= dipEnd) {
      const t = (s - dipStart) / dipSpan;
      // Smooth twin rollercoaster dips with zero slope at entry/exit
      dipHeight = -6.2 * 0.5 * (1 - Math.cos(4 * Math.PI * t));
    }

    const startY = Math.max(40, this.length * 0.046);
    const endY = 4;
    const progress = THREE.MathUtils.clamp(s / Math.max(1, this.length), -0.05, 1.05);
    const y = THREE.MathUtils.lerp(startY, endY, progress) + dipHeight;
    const z = s;
    out.set(x, y, z);
    return dipHeight;
  }

  public sampleAt(s: number): TrackSample {
    const clampedS = THREE.MathUtils.clamp(s, -30, this.length + 50);
    const position = new THREE.Vector3();
    const dipHeight = this.computeTrackPoint(clampedS, position);

    const prev = new THREE.Vector3();
    const next = new THREE.Vector3();
    this.computeTrackPoint(clampedS - 0.5, prev);
    this.computeTrackPoint(clampedS + 0.5, next);

    const tangent = next.sub(prev).normalize();
    // Right-handed: tangent (+Z) x up (+Y) = -X (screen-right from chase cam)
    const right = new THREE.Vector3().crossVectors(tangent, WORLD_UP).normalize();

    return {
      position,
      tangent,
      right,
      width: this.roadHalfWidth * 2,
      dipHeight,
    };
  }

  public getWorldPosition(s: number, laneOffset: number, yOffset = 0): THREE.Vector3 {
    const sample = this.sampleAt(s);
    const pos = sample.position.clone();
    pos.addScaledVector(sample.right, laneOffset * this.roadHalfWidth);
    pos.y += yOffset;
    return pos;
  }

  private orientToTrack(obj: THREE.Object3D, sample: TrackSample): void {
    const lookTarget = sample.position.clone().add(sample.tangent);
    obj.position.copy(sample.position);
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

    // 1. Asphalt Road Ribbon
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

    const roadBumpTex = createAsphaltBumpTexture();
    roadBumpTex.wrapS = THREE.RepeatWrapping;
    roadBumpTex.wrapT = THREE.RepeatWrapping;
    roadBumpTex.repeat.set(3, 5);

    const roadMat = new THREE.MeshStandardMaterial({
      map: roadTex,
      bumpMap: roadBumpTex,
      bumpScale: 0.04,
      roughness: 0.72,
      metalness: 0.05,
    });
    const roadMesh = new THREE.Mesh(roadGeom, roadMat);
    roadMesh.receiveShadow = true;
    this.group.add(roadMesh);

    // 2. Red-and-White Racing Curbs (left & right)
    const curbWidth = 1.25;
    const leftCurbGeom = this.buildCurbGeometry(
      samples,
      -this.roadHalfWidth - curbWidth,
      -this.roadHalfWidth + 0.08,
      0.06,
      0.02,
      step
    );
    const rightCurbGeom = this.buildCurbGeometry(
      samples,
      this.roadHalfWidth - 0.08,
      this.roadHalfWidth + curbWidth,
      0.02,
      0.06,
      step
    );
    const curbMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.38,
      metalness: 0.05,
    });
    const leftCurb = new THREE.Mesh(leftCurbGeom, curbMat);
    const rightCurb = new THREE.Mesh(rightCurbGeom, curbMat);
    leftCurb.receiveShadow = true;
    rightCurb.receiveShadow = true;
    this.group.add(leftCurb, rightCurb);

    // 3. Lush Rolling Green Hillside Terrain Aprons (±75 units)
    const grassTex = createGrassTexture();
    grassTex.wrapS = THREE.RepeatWrapping;
    grassTex.wrapT = THREE.RepeatWrapping;
    grassTex.repeat.set(1, 1);
    const grassMat = new THREE.MeshStandardMaterial({
      map: grassTex,
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.0,
    });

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
    const indices: number[] = [];

    const pL = new THREE.Vector3();
    const pR = new THREE.Vector3();

    for (let i = 0; i < count; i++) {
      const smp = samples[i];
      pL.copy(smp.position).addScaledVector(smp.right, leftOffset);
      pL.y += leftY;
      pR.copy(smp.position).addScaledVector(smp.right, rightOffset);
      pR.y += rightY;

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

    const red = new THREE.Color('#E53935');
    const white = new THREE.Color('#FFFFFF');
    const p0L = new THREE.Vector3();
    const p0R = new THREE.Vector3();
    const p1L = new THREE.Vector3();
    const p1R = new THREE.Vector3();

    for (let i = 0; i < segs; i++) {
      const s0 = samples[i];
      const s1 = samples[i + 1];

      p0L.copy(s0.position).addScaledVector(s0.right, innerOffset);
      p0L.y += innerY;
      p0R.copy(s0.position).addScaledVector(s0.right, outerOffset);
      p0R.y += outerY;

      p1L.copy(s1.position).addScaledVector(s1.right, innerOffset);
      p1L.y += innerY;
      p1R.copy(s1.position).addScaledVector(s1.right, outerOffset);
      p1R.y += outerY;

      const base = i * 4;
      const pts = [p0L, p0R, p1L, p1R];
      const isRed = Math.floor((i * step) / 4) % 2 === 0;
      const c = isRed ? red : white;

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
    // Multi-strip cross-section from curb edge out to ±75 units
    const latOffsets = [12.1, 18, 28, 46, 75];
    const cols = latOffsets.length;
    const rows = samples.length;

    const positions = new Float32Array(rows * cols * 3);
    const colors = new Float32Array(rows * cols * 3);
    const uvs = new Float32Array(rows * cols * 2);
    const indices: number[] = [];

    const lightGrass = new THREE.Color('#80DB68');
    const midGrass = new THREE.Color('#64C250');
    const hillGrass = new THREE.Color('#4BA83E');
    const tempCol = new THREE.Color();
    const p = new THREE.Vector3();

    for (let r = 0; r < rows; r++) {
      const smp = samples[r];
      const sVal = r * step;

      for (let c = 0; c < cols; c++) {
        const lat = latOffsets[c] * sideSign;
        p.copy(smp.position).addScaledVector(smp.right, lat);

        let hillY = -0.08;
        if (c === 1) {
          hillY = -0.25 + Math.sin(sVal * 0.04 + sideSign) * 0.35;
        } else if (c === 2) {
          hillY = 1.2 + Math.sin(sVal * 0.032 + sideSign * 1.4) * 1.4;
        } else if (c === 3) {
          hillY = 4.8 + Math.sin(sVal * 0.025 + sideSign * 2.1) * 2.6;
        } else if (c === 4) {
          hillY = 10.5 + Math.sin(sVal * 0.02 + sideSign * 0.7) * 4.0;
        }
        p.y += hillY;

        const vIdx = r * cols + c;
        positions[vIdx * 3] = p.x;
        positions[vIdx * 3 + 1] = p.y;
        positions[vIdx * 3 + 2] = p.z;

        uvs[vIdx * 2] = latOffsets[c] / 12;
        uvs[vIdx * 2 + 1] = sVal / 12;

        if (c <= 1) {
          tempCol.copy(lightGrass);
        } else if (c === 2) {
          tempCol.copy(midGrass);
        } else {
          tempCol.copy(hillGrass);
        }
        const wave = Math.sin(sVal * 0.06 + c) * 0.04;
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

    // Candy-striped pillars (raised +1.6 units so Title logo sits cleanly in sky/frame)
    for (const side of [-1, 1]) {
      const pillarX = side * span;
      for (let seg = 0; seg < 7; seg++) {
        const cyl = new THREE.Mesh(
          new THREE.CylinderGeometry(0.65, 0.72, 1.62, 16),
          seg % 2 === 0 ? redMat : whiteMat
        );
        cyl.position.set(pillarX, 0.81 + seg * 1.58, 0);
        cyl.castShadow = true;
        gantry.add(cyl);
      }
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.95, 16, 12), goldMat);
      cap.position.set(pillarX, 11.8, 0);
      cap.castShadow = true;
      gantry.add(cap);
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
    gantry.add(startStrip);

    // Colorful pennant triangles under banner
    const pennantColors = ['#FF4B4B', '#FF9800', '#FFEB3B', '#4CAF50', '#29B6F6', '#AB47BC'];
    const pennantGeom = new THREE.ConeGeometry(0.55, 1.15, 3);
    for (let i = -8; i <= 8; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: pennantColors[Math.abs(i) % pennantColors.length],
        roughness: 0.4,
      });
      const pennant = new THREE.Mesh(pennantGeom, mat);
      pennant.rotation.x = Math.PI;
      pennant.position.set(i * 1.35, 9.5, 0);
      gantry.add(pennant);
    }

    // Major Three's Red-and-Yellow Wooden Commentary Booth on the right sideline
    const booth = this.createCommentaryBooth();
    booth.position.set(-(this.roadHalfWidth + 5.2), 0, -2.5);
    booth.rotation.y = Math.PI - 0.55;
    gantry.add(booth);

    this.group.add(gantry);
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
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.85, 1.0, 11.5, 18),
        checkerMat
      );
      pillar.position.set(side * span, 5.75, 0);
      pillar.castShadow = true;
      finishGroup.add(pillar);

      const star = new THREE.Mesh(new THREE.OctahedronGeometry(1.3, 0), goldMat);
      star.position.set(side * span, 12.2, 0);
      finishGroup.add(star);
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
    finishGroup.add(strip);

    // Cheering Crowd Bleachers on both sides
    for (const side of [-1, 1]) {
      const bleacher = this.createBleacherGroup(8);
      bleacher.position.set(side * (this.roadHalfWidth + 6.5), 0, -4);
      bleacher.rotation.y = side === 1 ? -Math.PI * 0.42 : Math.PI * 0.42;
      finishGroup.add(bleacher);
    }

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

    // Build spinning Golden Trophy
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
      bench.castShadow = true;
      bench.receiveShadow = true;
      g.add(bench);
    }

    for (let i = 0; i < spectatorCount; i++) {
      const row = i % 3;
      const col = Math.floor(i / 3);
      const colColor = BLOB_COLORS[i % BLOB_COLORS.length];
      const blob = this.createNumberblobMesh(colColor, 0.65);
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

  private buildScenicProps(): void {
    const riverS = this.length * 0.3;

    // 1. Multi-puff sculpted Pixar trees along the sunny valley hillsides (~45–65 scaled gently with trackLength)
    const treeStartS = 30;
    const treeEndS = this.length - 54;
    const treeSpan = Math.max(100, treeEndS - treeStartS);
    const lengthFactor = THREE.MathUtils.clamp((this.length - 1150) / (2850 - 1150), 0, 1);
    const treeRowCount = Math.round(THREE.MathUtils.lerp(23, 33, lengthFactor));
    const treeStep = treeSpan / Math.max(1, treeRowCount - 1);

    for (let i = 0; i < treeRowCount; i++) {
      for (const side of [-1, 1]) {
        const s = treeStartS + i * treeStep + (side > 0 ? treeStep * 0.42 : 0);
        if (s >= treeEndS) continue;
        // Leave clear sightline right at the river crossing
        if (Math.abs(s - riverS) < 22) continue;

        const sample = this.sampleAt(s);
        const dist = this.roadHalfWidth + 6.5 + ((Math.round(s) * 7 + (side > 0 ? 13 : 3)) % 14);
        const pos = sample.position.clone().addScaledVector(sample.right, side * dist);
        pos.y += (dist - this.roadHalfWidth) * 0.08;

        if ((i + (side > 0 ? 1 : 0)) % 2 === 0) {
          const colorIdx = (i + (side > 0 ? 2 : 0)) % BLOB_COLORS.length;
          const tree = this.createLollipopTree(BLOB_COLORS[colorIdx]);
          tree.position.copy(pos);
          tree.rotation.y = (s * 0.37 + side) % (Math.PI * 2);
          this.group.add(tree);
        } else {
          const pine = this.createPineTree(0.92 + (i % 5) * 0.14);
          pine.position.copy(pos);
          pine.rotation.y = (s * 0.51 + side * 1.3) % (Math.PI * 2);
          this.group.add(pine);
        }
      }
    }

    // 2. Giant cheerful roadside Numberland daisies & flowers swaying along grass edges
    this.buildRoadsideFlowers(riverS);

    // 3. White toy-box wooden picket fence sections curving gracefully along scenic outer bends
    this.buildScenicPicketFences(riverS);

    // 4. Sparkling Blue River & Wooden Boardwalk Bridge crossing under the road around s ≈ 0.30 * length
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
      const pos = sample.position.clone().addScaledVector(sample.right, wp.side * 28);
      pos.y += 1.25;
      const mill = this.createWindmill(wp.towerColor, wp.accentColor);
      mill.position.copy(pos);
      mill.rotation.y = wp.side === 1 ? -0.52 : 0.52;
      this.group.add(mill);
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
      const container = new THREE.Group();
      this.orientToTrack(container, sample);
      const bleacher = this.createBleacherGroup(6);
      bleacher.position.set(mb.side * (this.roadHalfWidth + 6.5), 0.15, 0);
      bleacher.rotation.y = mb.side === 1 ? -Math.PI * 0.45 : Math.PI * 0.45;
      container.add(bleacher);
      this.group.add(container);
    }
  }

  private buildRoadsideFlowers(riverS: number): void {
    const centerPalette = ['#FFD54F', '#FF80AB', '#FFB74D', '#F06292'];
    const flowerStartS = 28;
    const flowerEndS = this.length - 58;
    const lengthFactor = THREE.MathUtils.clamp((this.length - 1150) / (2850 - 1150), 0, 1);
    const clusterCount = Math.round(THREE.MathUtils.lerp(21, 31, lengthFactor));
    const flowerStep = Math.max(18, (flowerEndS - flowerStartS) / Math.max(1, clusterCount - 1));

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
        pos.y -= 0.05;

        const centerColor = centerPalette[(i + c + (side > 0 ? 1 : 0)) % centerPalette.length];
        const flower = this.createNumberlandDaisy(centerColor, 0.85 + ((i + c) % 3) * 0.14);
        flower.position.copy(pos);
        flower.rotation.y = Math.atan2(localSample.right.x * -side, localSample.right.z * -side);
        this.group.add(flower);

        this.animatedFlowers.push({
          mesh: flower,
          phase: s * 0.13 + side * 1.1 + c * 0.8,
          baseRotZ: flower.rotation.z,
        });
      }
    }
  }

  private getDaisyResources() {
    if (!this.daisyResources) {
      this.daisyResources = {
        stemMat: new THREE.MeshStandardMaterial({
          color: '#43A047',
          roughness: 0.65,
          metalness: 0.0,
          envMapIntensity: 0.45,
        }),
        petalMat: new THREE.MeshStandardMaterial({
          color: '#FFFFFF',
          roughness: 0.55,
          metalness: 0.0,
          envMapIntensity: 0.45,
        }),
        centerMats: new Map(),
        stemGeom: new THREE.CylinderGeometry(0.085, 0.12, 1.35, 8),
        leafGeom: new THREE.SphereGeometry(0.24, 8, 6),
        buttonGeom: new THREE.SphereGeometry(0.27, 10, 8),
        petalGeom: new THREE.SphereGeometry(0.22, 8, 6),
      };
    }
    return this.daisyResources;
  }

  private createNumberlandDaisy(centerHex: string, scale = 1): THREE.Group {
    const g = new THREE.Group();
    const res = this.getDaisyResources();

    let centerMat = res.centerMats.get(centerHex);
    if (!centerMat) {
      centerMat = new THREE.MeshStandardMaterial({
        color: centerHex,
        roughness: 0.55,
        metalness: 0.0,
        envMapIntensity: 0.45,
        emissive: centerHex,
        emissiveIntensity: 0.08,
      });
      res.centerMats.set(centerHex, centerMat);
    }

    // Tapered green stem + two cheerful leaves (shadow casting off for mobile 60fps)
    const stem = new THREE.Mesh(res.stemGeom, res.stemMat);
    stem.position.y = 0.67;
    stem.castShadow = false;
    g.add(stem);

    for (const side of [-1, 1]) {
      const leaf = new THREE.Mesh(res.leafGeom, res.stemMat);
      leaf.scale.set(1.5, 0.35, 0.75);
      leaf.position.set(side * 0.24, 0.45 + (side > 0 ? 0.12 : 0), 0);
      leaf.rotation.z = side * 0.45;
      leaf.castShadow = false;
      g.add(leaf);
    }

    // Flower head tilted slightly toward the road
    const head = new THREE.Group();
    head.position.set(0, 1.38, 0.06);
    head.rotation.x = 0.35;

    const button = new THREE.Mesh(res.buttonGeom, centerMat);
    button.scale.set(1, 1, 0.55);
    button.castShadow = false;
    head.add(button);

    const petalCount = 7;
    for (let i = 0; i < petalCount; i++) {
      const angle = (i / petalCount) * Math.PI * 2;
      const petal = new THREE.Mesh(res.petalGeom, res.petalMat);
      petal.scale.set(0.82, 1.42, 0.42);
      petal.position.set(Math.cos(angle) * 0.4, Math.sin(angle) * 0.4, -0.04);
      petal.rotation.z = angle - Math.PI / 2;
      petal.castShadow = false;
      head.add(petal);
    }

    g.add(head);
    g.scale.setScalar(scale);
    return g;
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

      // Pick the outer side of the primary track curve at this section
      const dxdS = Math.cos(s * 0.0075) * 34 * 0.0075;
      const side: -1 | 1 = dxdS >= 0 ? -1 : 1;
      fenceSections.push({ startS: s, endS: s + spanLen, side });
    }

    const postStep = 2.6;
    const picketGeo = new THREE.BoxGeometry(0.32, 1.32, 0.14);
    const picketCapGeo = new THREE.ConeGeometry(0.22, 0.32, 4);
    const postGeo = new THREE.BoxGeometry(0.42, 1.56, 0.42);
    const finialGeo = new THREE.SphereGeometry(0.24, 8, 6);
    const railUnitGeo = new THREE.BoxGeometry(0.14, 0.18, 1);

    for (const sec of fenceSections) {
      const fenceGroup = new THREE.Group();
      const latDist = this.roadHalfWidth + 3.0;
      const pts: THREE.Vector3[] = [];

      for (let s = sec.startS; s <= sec.endS; s += postStep) {
        const smp = this.sampleAt(s);
        const pos = smp.position.clone().addScaledVector(smp.right, sec.side * latDist);
        pos.y += 0.02;
        pts.push(pos);

        const yaw = Math.atan2(smp.tangent.x, smp.tangent.z);
        const isAnchorPost = Math.round((s - sec.startS) / postStep) % 3 === 0;

        if (isAnchorPost) {
          const post = new THREE.Mesh(postGeo, whitePaint);
          post.position.set(pos.x, pos.y + 0.78, pos.z);
          post.rotation.y = yaw;
          post.castShadow = false;
          post.receiveShadow = true;
          fenceGroup.add(post);

          const finial = new THREE.Mesh(finialGeo, capGold);
          finial.position.set(pos.x, pos.y + 1.66, pos.z);
          finial.castShadow = false;
          fenceGroup.add(finial);
        } else {
          const picket = new THREE.Mesh(picketGeo, whitePaint);
          picket.position.set(pos.x, pos.y + 0.66, pos.z);
          picket.rotation.y = yaw + Math.PI / 2;
          picket.castShadow = false;
          fenceGroup.add(picket);

          const tip = new THREE.Mesh(picketCapGeo, whitePaint);
          tip.position.set(pos.x, pos.y + 1.48, pos.z);
          tip.rotation.y = yaw + Math.PI / 4;
          tip.castShadow = false;
          fenceGroup.add(tip);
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
        const midX = (a.x + b.x) * 0.5;
        const midY = (a.y + b.y) * 0.5;
        const midZ = (a.z + b.z) * 0.5;
        const yaw = Math.atan2(dx, dz);
        const pitch = -Math.atan2(dy, Math.sqrt(dx * dx + dz * dz));

        for (const railY of [0.46, 1.02]) {
          const rail = new THREE.Mesh(railUnitGeo, whitePaint);
          rail.scale.z = segLen + 0.08;
          rail.position.set(midX, midY + railY, midZ);
          rail.rotation.order = 'YXZ';
          rail.rotation.y = yaw;
          rail.rotation.x = pitch;
          rail.castShadow = false;
          fenceGroup.add(rail);
        }
      }

      this.group.add(fenceGroup);
    }
  }

  private buildRiverAndBoardwalkBridge(s: number): void {
    const sample = this.sampleAt(s);
    const bridgeGroup = new THREE.Group();
    this.orientToTrack(bridgeGroup, sample);

    // 1. Sparkling Blue Animated River Ribbon crossing smoothly beneath the road
    const waterTex = createWaterTexture();
    waterTex.wrapS = THREE.RepeatWrapping;
    waterTex.wrapT = THREE.RepeatWrapping;
    waterTex.repeat.set(9, 2);
    this.riverTexture = waterTex;

    const waterMat = new THREE.MeshPhysicalMaterial({
      map: waterTex,
      roughness: 0.14,
      metalness: 0.08,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
      emissive: '#0288D1',
      emissiveIntensity: 0.14,
    });

    const riverWidth = 22;
    const riverSpan = 160;
    const riverMesh = new THREE.Mesh(new THREE.PlaneGeometry(riverSpan, riverWidth), waterMat);
    riverMesh.rotation.x = -Math.PI / 2;
    riverMesh.position.set(0, -1.65, 0);
    riverMesh.receiveShadow = true;
    bridgeGroup.add(riverMesh);

    // Sandy pebble riverbanks framing both edges of the stream
    const bankMat = new THREE.MeshStandardMaterial({ color: '#E6C288', roughness: 0.85 });
    for (const bankSide of [-1, 1]) {
      const bank = new THREE.Mesh(new THREE.BoxGeometry(riverSpan, 1.35, 3.2), bankMat);
      bank.position.set(0, -1.6, bankSide * (riverWidth * 0.5 + 1.1));
      bank.receiveShadow = true;
      bridgeGroup.add(bank);
    }

    // 2. Wooden Boardwalk Bridge Deck Edge Beams, Railings & Festive Red/White Flags
    const woodMat = new THREE.MeshStandardMaterial({ color: '#A96B31', roughness: 0.62 });
    const darkWoodMat = new THREE.MeshStandardMaterial({ color: '#6D421B', roughness: 0.72 });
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

    // Crosswise boardwalk wooden deck planks slightly proud along the outer shoulders
    const plankCount = 18;
    for (let i = 0; i < plankCount; i++) {
      const pz = THREE.MathUtils.lerp(-bridgeLength * 0.5, bridgeLength * 0.5, i / (plankCount - 1));
      for (const side of [-1, 1]) {
        const shoulderPlank = new THREE.Mesh(
          new THREE.BoxGeometry(1.9, 0.22, 1.15),
          i % 2 === 0 ? woodMat : darkWoodMat
        );
        shoulderPlank.position.set(side * (this.roadHalfWidth + 0.65), 0.04, pz);
        shoulderPlank.castShadow = true;
        shoulderPlank.receiveShadow = true;
        bridgeGroup.add(shoulderPlank);
      }
    }

    // Bridge support pilings dipping down into the sparkling river
    for (const side of [-1, 1]) {
      for (const pz of [-9.5, -3.2, 3.2, 9.5]) {
        const piling = new THREE.Mesh(
          new THREE.CylinderGeometry(0.42, 0.48, 3.2, 12),
          darkWoodMat
        );
        piling.position.set(side * (this.roadHalfWidth + 0.9), -1.1, pz);
        piling.castShadow = true;
        bridgeGroup.add(piling);
      }

      // Heavy timber bridge side girders
      const girder = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.52, bridgeLength), darkWoodMat);
      girder.position.set(side * railX, 0.22, 0);
      girder.castShadow = true;
      bridgeGroup.add(girder);

      // Top & mid wooden handrails
      for (const ry of [0.95, 1.68]) {
        const handrail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, bridgeLength), woodMat);
        handrail.position.set(side * railX, ry, 0);
        handrail.castShadow = true;
        bridgeGroup.add(handrail);
      }

      // Bridge railing posts with alternating red & white festive triangular flags!
      const postCount = 9;
      for (let p = 0; p < postCount; p++) {
        const pz = THREE.MathUtils.lerp(-bridgeLength * 0.48, bridgeLength * 0.48, p / (postCount - 1));
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.36, 2.05, 0.36), darkWoodMat);
        post.position.set(side * railX, 1.02, pz);
        post.castShadow = true;
        bridgeGroup.add(post);

        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), goldCapMat);
        cap.position.set(side * railX, 2.15, pz);
        bridgeGroup.add(cap);

        // Tall flagstaff on every other post with crisp red/white bunting pennant
        if (p % 2 === 0) {
          const staff = new THREE.Mesh(
            new THREE.CylinderGeometry(0.055, 0.065, 2.5, 8),
            goldCapMat
          );
          staff.position.set(side * railX, 3.2, pz);
          bridgeGroup.add(staff);

          const flagShape = new THREE.Shape();
          flagShape.moveTo(0, 0.45);
          flagShape.lineTo(1.25, 0.08);
          flagShape.lineTo(0, -0.35);
          flagShape.closePath();

          const flag = new THREE.Mesh(
            new THREE.ShapeGeometry(flagShape),
            (p / 2) % 2 === 0 ? redFlagMat : whiteFlagMat
          );
          flag.position.set(side * railX, 3.95, pz);
          flag.rotation.y = side === 1 ? Math.PI * 0.82 : -Math.PI * 0.18;
          bridgeGroup.add(flag);
        }
      }
    }

    this.group.add(bridgeGroup);
  }

  private getTreeSphereGeometry(radius: number): THREE.SphereGeometry {
    let geom = this.treeSphereCache.get(radius);
    if (!geom) {
      geom = new THREE.SphereGeometry(radius, 10, 8);
      this.treeSphereCache.set(radius, geom);
    }
    return geom;
  }

  private getPineResources() {
    if (!this.pineResources) {
      this.pineResources = {
        trunkMat: new THREE.MeshStandardMaterial({
          color: '#7D5239',
          roughness: 0.72,
          metalness: 0.0,
          envMapIntensity: 0.45,
        }),
        lowerTrunkGeom: new THREE.CylinderGeometry(0.38, 0.62, 1.5, 10),
        upperTrunkGeom: new THREE.CylinderGeometry(0.24, 0.39, 1.4, 10),
        deepGreen: new THREE.MeshStandardMaterial({
          color: '#2E8B3E',
          roughness: 0.66,
          metalness: 0.0,
          envMapIntensity: 0.45,
        }),
        sunnyGreen: new THREE.MeshStandardMaterial({
          color: '#48B849',
          roughness: 0.60,
          metalness: 0.0,
          envMapIntensity: 0.45,
        }),
        highlightGreen: new THREE.MeshStandardMaterial({
          color: '#6FD956',
          roughness: 0.56,
          metalness: 0.0,
          envMapIntensity: 0.45,
        }),
      };
    }
    return this.pineResources;
  }

  private createPineTree(scale: number): THREE.Group {
    const tree = new THREE.Group();
    const res = this.getPineResources();

    // Curved tapered wooden trunk (lower + upper gently tilted segments)
    const lowerTrunk = new THREE.Mesh(res.lowerTrunkGeom, res.trunkMat);
    lowerTrunk.position.set(0, 0.75, 0);
    lowerTrunk.rotation.z = 0.06;
    lowerTrunk.castShadow = true;
    tree.add(lowerTrunk);

    const upperTrunk = new THREE.Mesh(res.upperTrunkGeom, res.trunkMat);
    upperTrunk.position.set(-0.08, 2.0, 0.04);
    upperTrunk.rotation.z = -0.07;
    upperTrunk.castShadow = true;
    tree.add(upperTrunk);

    // Multi-puff sculpted Pixar foliage in 3 sunny greens (shared geometries & bright MeshStandardMaterial)
    const puffs: Array<{ x: number; y: number; z: number; r: number; sx?: number; sy?: number; mat: THREE.Material }> = [
      { x: 0, y: 3.1, z: 0, r: 1.75, sx: 1.12, sy: 0.88, mat: res.deepGreen },
      { x: -1.15, y: 2.9, z: 0.55, r: 1.25, sy: 0.92, mat: res.sunnyGreen },
      { x: 1.15, y: 2.95, z: -0.45, r: 1.28, sy: 0.92, mat: res.deepGreen },
      { x: 0.35, y: 3.15, z: 1.1, r: 1.18, sy: 0.9, mat: res.sunnyGreen },
      { x: -0.35, y: 3.2, z: -1.05, r: 1.15, sy: 0.9, mat: res.sunnyGreen },
      { x: -0.55, y: 4.35, z: 0.35, r: 1.22, sy: 0.95, mat: res.sunnyGreen },
      { x: 0.62, y: 4.4, z: -0.25, r: 1.18, sy: 0.95, mat: res.highlightGreen },
      { x: 0, y: 5.35, z: 0.05, r: 1.05, sy: 1.04, mat: res.highlightGreen },
    ];

    for (const p of puffs) {
      const puff = new THREE.Mesh(this.getTreeSphereGeometry(p.r), p.mat);
      puff.position.set(p.x, p.y, p.z);
      puff.scale.set(p.sx ?? 1, p.sy ?? 1, p.sx ?? 1);
      puff.castShadow = true;
      puff.receiveShadow = true;
      tree.add(puff);
    }

    tree.scale.setScalar(scale);
    return tree;
  }

  private getLollipopResources() {
    if (!this.lollipopResources) {
      this.lollipopResources = {
        trunkMat: new THREE.MeshStandardMaterial({
          color: '#8D5B42',
          roughness: 0.70,
          metalness: 0.0,
          envMapIntensity: 0.45,
        }),
        baseTrunkGeom: new THREE.CylinderGeometry(0.36, 0.56, 2.0, 10),
        upperTrunkGeom: new THREE.CylinderGeometry(0.24, 0.37, 2.0, 10),
        canopyMats: new Map(),
      };
    }
    return this.lollipopResources;
  }

  private createLollipopTree(colorHex: string): THREE.Group {
    const tree = new THREE.Group();
    const res = this.getLollipopResources();

    // Curved tapered wooden trunk
    const baseTrunk = new THREE.Mesh(res.baseTrunkGeom, res.trunkMat);
    baseTrunk.position.set(0, 1.0, 0);
    baseTrunk.rotation.z = -0.07;
    baseTrunk.castShadow = true;
    tree.add(baseTrunk);

    const upperTrunk = new THREE.Mesh(res.upperTrunkGeom, res.trunkMat);
    upperTrunk.position.set(0.11, 2.85, 0);
    upperTrunk.rotation.z = 0.08;
    upperTrunk.castShadow = true;
    tree.add(upperTrunk);

    // Build & cache 3 harmonious sunny shades blended from the cheerful canopy color & sunny green
    let mats = res.canopyMats.get(colorHex);
    if (!mats) {
      const baseCol = new THREE.Color(colorHex);
      const brightCol = baseCol.clone().lerp(new THREE.Color('#FFF59D'), 0.28);
      const deepCol = baseCol.clone().lerp(new THREE.Color('#2E7D32'), 0.24);

      mats = {
        main: new THREE.MeshStandardMaterial({
          color: baseCol,
          roughness: 0.58,
          metalness: 0.0,
          envMapIntensity: 0.45,
        }),
        highlight: new THREE.MeshStandardMaterial({
          color: brightCol,
          roughness: 0.55,
          metalness: 0.0,
          envMapIntensity: 0.45,
        }),
        shade: new THREE.MeshStandardMaterial({
          color: deepCol,
          roughness: 0.64,
          metalness: 0.0,
          envMapIntensity: 0.45,
        }),
      };
      res.canopyMats.set(colorHex, mats);
    }

    // Sculpted multi-puff cluster canopy
    const puffs: Array<{ x: number; y: number; z: number; r: number; mat: THREE.Material }> = [
      { x: 0.05, y: 4.55, z: 0, r: 1.65, mat: mats.main },
      { x: -1.15, y: 4.25, z: 0.45, r: 1.15, mat: mats.shade },
      { x: 1.2, y: 4.3, z: -0.35, r: 1.18, mat: mats.main },
      { x: 0.2, y: 4.35, z: 1.1, r: 1.08, mat: mats.highlight },
      { x: -0.25, y: 4.3, z: -1.05, r: 1.05, mat: mats.shade },
      { x: 0.15, y: 5.7, z: 0.15, r: 1.12, mat: mats.highlight },
    ];
    for (const p of puffs) {
      const sphere = new THREE.Mesh(this.getTreeSphereGeometry(p.r), p.mat);
      sphere.position.set(p.x, p.y, p.z);
      sphere.castShadow = true;
      sphere.receiveShadow = true;
      tree.add(sphere);
    }

    return tree;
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
      const palette = ['#FF5252', '#FFD54F', '#4FC3F7', '#66BB6A', '#BA68C8', '#FF9800'];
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
        flagMats: palette.map(
          (color) =>
            new THREE.MeshStandardMaterial({
              color,
              roughness: 0.38,
            })
        ),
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

    for (let i = 0; i < segCount; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);

      const cord = new THREE.Mesh(res.cordSegGeom, res.cordMat);
      cord.scale.y = len + 0.04;
      cord.position.set((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, 0);
      cord.rotation.z = Math.atan2(dy, dx) - Math.PI / 2;
      cord.castShadow = false;
      g.add(cord);

      // Hang one cheerful triangular pennant from the midpoint of each cord segment
      const flag = new THREE.Mesh(
        res.flagGeom,
        res.flagMats[i % res.flagMats.length]
      );
      flag.position.set((a.x + b.x) * 0.5, (a.y + b.y) * 0.5 - 0.5, 0);
      flag.rotation.x = Math.PI;
      flag.rotation.z = Math.atan2(dy, dx) * 0.45;
      flag.castShadow = false;
      g.add(flag);
    }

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

  private createNumberblobMesh(colorHex: string, scale = 1): THREE.Group {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.24,
      metalness: 0.06,
    });
    const whiteMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
    const pupilMat = new THREE.MeshBasicMaterial({ color: '#111111' });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.72, 16, 14), bodyMat);
    body.scale.set(1.05, 0.92, 1.0);
    body.position.y = 0.66;
    body.castShadow = true;
    g.add(body);

    const earL = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), bodyMat);
    earL.position.set(-0.46, 1.24, 0);
    const earR = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), bodyMat);
    earR.position.set(0.46, 1.24, 0);
    g.add(earL, earR);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), whiteMat);
      eye.position.set(side * 0.24, 0.78, 0.6);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), pupilMat);
      pupil.position.set(side * 0.24, 0.78, 0.71);
      g.add(eye, pupil);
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
        collected: false,
        color,
      });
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

    return g;
  }

  private buildCountCruiseFeatures(maxCountTarget: CountTargetSetting): void {
    let startS = 90;
    let endS = Math.max(startS + 100, this.length - 100);
    const intervals = Math.max(1, maxCountTarget - 1);
    const minSpacing = maxCountTarget >= 20 ? 48 : 60;

    // Enforce comfortable minimum spacing seamlessly across track length
    if ((endS - startS) / intervals < minSpacing) {
      startS = Math.max(48, startS - 35);
      endS = Math.min(this.length - 62, Math.max(startS + minSpacing * intervals, this.length - 68));
    }

    const gatePositions: number[] = [];

    // 1. Counting Gates 1..maxCountTarget evenly spaced along the track
    for (let i = 0; i < maxCountTarget; i++) {
      const num = (i + 1) as NumberblockId;
      const t = i / intervals;
      const s = THREE.MathUtils.lerp(startS, endS, t);
      gatePositions.push(s);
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
    }

    // 2. Playful Jump Ramps nestled cleanly between Counting Gates
    const desiredRamps = this.length >= 2400 ? 7 : this.length >= 1500 ? 5 : 3;
    const intervalCount = Math.max(1, gatePositions.length - 1);
    const rampCount = Math.min(desiredRamps, intervalCount);
    const laneSequence = [-0.35, 0.0, 0.35];

    for (let i = 0; i < rampCount; i++) {
      const gapIdx = Math.min(
        intervalCount - 1,
        Math.floor(((i + 0.5) * intervalCount) / rampCount)
      );
      const rampS = (gatePositions[gapIdx] + gatePositions[gapIdx + 1]) * 0.5;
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
    }

    // 3. Cheerful bouncing Numberblobs in curved steering ribbons scaled to track length
    const blobCount = this.length >= 2400 ? 64 : this.length >= 1500 ? 46 : 28;
    this.spawnBlobLine(blobCount, 55, this.length - 70, 0.55, 0.4);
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
    }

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
    g.add(decal);

    return g;
  }

  private buildRallyMathFeatures(): void {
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

    // Rocks (-1, -2, -3) scaled by race length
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
    });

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
    });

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

    // Floating "-N" warning badge above rock
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 256;
    signCanvas.height = 256;
    const ctx = signCanvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#E53935';
      ctx.beginPath();
      ctx.arc(128, 128, 114, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 14;
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 112px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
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
    signGroup.position.set(0, 3.65, 0);

    const signGeom = new THREE.CircleGeometry(1.05, 24);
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
      baseY: 3.65,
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

  public update(dt: number, time: number): void {
    if (this.disposed) return;

    // Rotate windmill blades
    for (const blades of this.windmills) {
      blades.rotation.z -= dt * 1.6;
    }

    // Spin golden finish trophy
    this.finishTrophy.rotation.y += dt * 1.4;
    this.finishTrophy.position.y = 2.05 + Math.sin(time * 2.6) * 0.22;

    // Bounce uncollected Numberblobs
    for (let i = 0; i < this.blobPickups.length; i++) {
      const b = this.blobPickups[i];
      if (b.collected) {
        if (b.mesh.visible) b.mesh.visible = false;
        continue;
      }
      const bounce = Math.abs(Math.sin(time * 4.2 + i * 0.65)) * 0.48;
      b.mesh.position.y = this.sampleAt(b.s).position.y + 0.22 + bounce;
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

    // Gentle sunny breeze sway on roadside daisies
    for (const fl of this.animatedFlowers) {
      fl.mesh.rotation.z = fl.baseRotZ + Math.sin(time * 2.4 + fl.phase) * 0.08;
    }

    // Subtle animated river UV scroll
    if (this.riverTexture) {
      this.riverTexture.offset.x = (time * 0.22) % 1;
      this.riverTexture.offset.y = Math.sin(time * 0.65) * 0.04;
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const textures = new Set<THREE.Texture>();

    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        geometries.add(obj.geometry);
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m) materials.add(m);
        }
      }
    });

    for (const geom of this.treeSphereCache.values()) {
      geometries.add(geom);
    }
    if (this.pineResources) {
      geometries.add(this.pineResources.lowerTrunkGeom);
      geometries.add(this.pineResources.upperTrunkGeom);
      materials.add(this.pineResources.trunkMat);
      materials.add(this.pineResources.deepGreen);
      materials.add(this.pineResources.sunnyGreen);
      materials.add(this.pineResources.highlightGreen);
    }
    if (this.lollipopResources) {
      geometries.add(this.lollipopResources.baseTrunkGeom);
      geometries.add(this.lollipopResources.upperTrunkGeom);
      materials.add(this.lollipopResources.trunkMat);
      for (const triplet of this.lollipopResources.canopyMats.values()) {
        materials.add(triplet.main);
        materials.add(triplet.highlight);
        materials.add(triplet.shade);
      }
    }
    if (this.daisyResources) {
      geometries.add(this.daisyResources.stemGeom);
      geometries.add(this.daisyResources.leafGeom);
      geometries.add(this.daisyResources.buttonGeom);
      geometries.add(this.daisyResources.petalGeom);
      materials.add(this.daisyResources.stemMat);
      materials.add(this.daisyResources.petalMat);
      for (const m of this.daisyResources.centerMats.values()) {
        materials.add(m);
      }
    }
    if (this.buntingResources) {
      geometries.add(this.buntingResources.poleGeom);
      geometries.add(this.buntingResources.capGeom);
      geometries.add(this.buntingResources.flagGeom);
      geometries.add(this.buntingResources.cordSegGeom);
      materials.add(this.buntingResources.poleMat);
      materials.add(this.buntingResources.cordMat);
      materials.add(this.buntingResources.goldMat);
      for (const m of this.buntingResources.flagMats) {
        materials.add(m);
      }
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

    for (const geom of geometries) {
      geom.dispose();
    }
    for (const mat of materials) {
      const anyMat = mat as unknown as {
        map?: THREE.Texture | null;
        bumpMap?: THREE.Texture | null;
        emissiveMap?: THREE.Texture | null;
      };
      if (anyMat.map) textures.add(anyMat.map);
      if (anyMat.bumpMap) textures.add(anyMat.bumpMap);
      if (anyMat.emissiveMap) textures.add(anyMat.emissiveMap);
      mat.dispose();
    }
    for (const tex of textures) {
      tex.dispose();
    }

    this.treeSphereCache.clear();
    this.pineResources = null;
    this.lollipopResources = null;
    this.daisyResources = null;
    this.buntingResources = null;
    this.windmillResources = null;
    this.featureMeshes.clear();
    this.blobPickups = [];
    this.windmills = [];
    this.animatedBadges = [];
    this.spectators = [];
    this.animatedFlowers = [];
    this.riverTexture = null;
  }
}
