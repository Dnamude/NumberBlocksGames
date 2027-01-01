import * as THREE from 'three';

type BucketKind =
  | 'confetti'
  | 'starGem'
  | 'spark'
  | 'puff'
  | 'mud'
  | 'block'
  | 'shockwave'
  | 'slipstream';

type ParticleBehavior =
  | 'confetti'
  | 'magic'
  | 'stardust'
  | 'spark'
  | 'dust'
  | 'spray'
  | 'mud'
  | 'block'
  | 'shockwave'
  | 'slipstream';

interface ParticleState {
  behavior: ParticleBehavior;
  age: number;
  maxAge: number;
  pos: THREE.Vector3;
  rot: THREE.Euler;
  quat: THREE.Quaternion;
  useQuat: boolean;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  gravity: number;
  groundY: number;
  bounceFactor: number;
  startScale: number;
  endScale: number;
  scaleAspectX: number;
  scaleAspectY: number;
  scaleAspectZ: number;
  baseAlpha: number;
  fadeOut: boolean;
  swirlPhase: number;
  swirlSpeed: number;
  color: THREE.Color;
  hdrBoost: number;
}

interface ParticleBucket {
  kind: BucketKind;
  mesh: THREE.InstancedMesh;
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  alphaArray: Float32Array | null;
  alphaAttr: THREE.InstancedBufferAttribute | null;
  capacity: number;
  isAdditive: boolean;
  states: ParticleState[];
  /** O(1) free-list stack of inactive slot indices */
  freeList: Int32Array;
  freeTop: number;
  /** Compact dense array of currently active slot indices [0..activeCount-1] */
  activeList: Int32Array;
  activeCount: number;
  /** O(1) ring cursor when stealing from a full bucket */
  stealCursor: number;
}

const CONFETTI_COLORS = [
  '#FF4B4B',
  '#FF9626',
  '#FFE135',
  '#4CD964',
  '#32B5FF',
  '#7E57C2',
  '#EC407A',
];

/**
 * Injects per-instance opacity (`aInstanceAlpha`) into an InstancedMesh material
 * so individual particles fade smoothly to transparent in a single draw call.
 */
function enableInstanceAlpha(mat: THREE.Material, cacheKey: string): void {
  mat.customProgramCacheKey = () => cacheKey;
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      `attribute float aInstanceAlpha;\nvarying float vInstanceAlpha;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nvInstanceAlpha = aInstanceAlpha;`
      );
    shader.fragmentShader =
      `varying float vInstanceAlpha;\n` +
      shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `gl_FragColor.a *= vInstanceAlpha;\n#include <dithering_fragment>`
      );
  };
}

/**
 * High-performance InstancedMesh ParticleSystem:
 * Consolidates 624 pooled particles into <= 8 InstancedMesh draw calls (0 draw calls for idle buckets!)
 * with O(1) free-list / ring-steal slot allocation and zero per-frame object allocations.
 */
export class ParticleSystem {
  public group: THREE.Group;

  private readonly buckets: Record<BucketKind, ParticleBucket>;
  private readonly bucketList: ParticleBucket[] = [];
  private disposed = false;

  // Scratch math objects for zero-GC updates & emissions
  private readonly tempFwd = new THREE.Vector3();
  private readonly tempRight = new THREE.Vector3();
  private readonly tempUnitZ = new THREE.Vector3(0, 0, 1);
  private readonly scratchScale = new THREE.Vector3();
  private readonly scratchQuat = new THREE.Quaternion();
  private readonly scratchMatrix = new THREE.Matrix4();
  private readonly scratchColor = new THREE.Color();
  private readonly shockwaveGold = new THREE.Color('#FFF9C4');

  constructor() {
    this.group = new THREE.Group();
    this.group.userData.skipAO = true;
    this.group.userData.skipReflection = true;

    const confettiMat = new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 1.0,
      depthWrite: false,
    });
    enableInstanceAlpha(confettiMat, 'nb-inst-alpha-confetti-v1');

    const starGemMat = new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      depthWrite: false,
    });

    const sparkMat = new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      depthWrite: false,
    });

    const puffMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      roughness: 0.78,
      metalness: 0.0,
      transparent: true,
      opacity: 1.0,
      depthWrite: false,
    });
    enableInstanceAlpha(puffMat, 'nb-inst-alpha-puff-v1');

    const mudMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      roughness: 0.35,
      metalness: 0.05,
      transparent: true,
      opacity: 1.0,
    });
    enableInstanceAlpha(mudMat, 'nb-inst-alpha-mud-v1');

    const blockMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      roughness: 0.22,
      metalness: 0.08,
      transparent: true,
      opacity: 1.0,
    });
    enableInstanceAlpha(blockMat, 'nb-inst-alpha-block-v1');

    const shockwaveMat = new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const slipstreamMat = new THREE.MeshBasicMaterial({
      color: '#FFFFFF',
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      depthWrite: false,
    });

    this.buckets = {
      confetti: this.createBucket(
        'confetti',
        96,
        new THREE.PlaneGeometry(0.42, 0.26),
        confettiMat,
        false,
        true,
        false
      ),
      starGem: this.createBucket(
        'starGem',
        188,
        new THREE.OctahedronGeometry(0.22, 0),
        starGemMat,
        true,
        false,
        false
      ),
      spark: this.createBucket(
        'spark',
        72,
        new THREE.OctahedronGeometry(0.14, 0),
        sparkMat,
        true,
        false,
        false
      ),
      puff: this.createBucket(
        'puff',
        132,
        new THREE.SphereGeometry(0.26, 9, 7),
        puffMat,
        false,
        true,
        false
      ),
      mud: this.createBucket(
        'mud',
        48,
        new THREE.SphereGeometry(0.18, 8, 6),
        mudMat,
        false,
        true,
        false
      ),
      block: this.createBucket(
        'block',
        28,
        new THREE.BoxGeometry(0.68, 0.68, 0.68),
        blockMat,
        false,
        true,
        true
      ),
      shockwave: this.createBucket(
        'shockwave',
        12,
        new THREE.TorusGeometry(1.0, 0.085, 14, 48),
        shockwaveMat,
        true,
        false,
        false
      ),
      slipstream: this.createBucket(
        'slipstream',
        48,
        new THREE.BoxGeometry(0.06, 0.045, 1.45),
        slipstreamMat,
        true,
        false,
        false
      ),
    };
  }

  private createBucket(
    kind: BucketKind,
    capacity: number,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    isAdditive: boolean,
    useInstanceAlpha: boolean,
    castShadow: boolean
  ): ParticleBucket {
    let alphaArray: Float32Array | null = null;
    let alphaAttr: THREE.InstancedBufferAttribute | null = null;
    if (useInstanceAlpha) {
      alphaArray = new Float32Array(capacity);
      alphaArray.fill(1.0);
      alphaAttr = new THREE.InstancedBufferAttribute(alphaArray, 1);
      alphaAttr.setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute('aInstanceAlpha', alphaAttr);
    }

    const mesh = new THREE.InstancedMesh(geometry, material, capacity);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.visible = false;
    mesh.userData.skipAO = true;
    mesh.userData.skipReflection = true;

    // Pre-initialize instanceColor buffer once so Three creates the GPU attribute immediately
    const white = new THREE.Color('#FFFFFF');
    for (let i = 0; i < capacity; i++) {
      mesh.setColorAt(i, white);
    }
    if (mesh.instanceColor) {
      mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      mesh.instanceColor.needsUpdate = true;
    }

    this.group.add(mesh);

    const states: ParticleState[] = new Array(capacity);
    const freeList = new Int32Array(capacity);
    const activeList = new Int32Array(capacity);
    for (let i = 0; i < capacity; i++) {
      freeList[i] = capacity - 1 - i;
      states[i] = {
        behavior: 'confetti',
        age: 0,
        maxAge: 1,
        pos: new THREE.Vector3(),
        rot: new THREE.Euler(),
        quat: new THREE.Quaternion(),
        useQuat: false,
        vel: new THREE.Vector3(),
        rotVel: new THREE.Vector3(),
        gravity: 0,
        groundY: -999,
        bounceFactor: 0,
        startScale: 1,
        endScale: 0,
        scaleAspectX: 1,
        scaleAspectY: 1,
        scaleAspectZ: 1,
        baseAlpha: 1,
        fadeOut: true,
        swirlPhase: 0,
        swirlSpeed: 0,
        color: new THREE.Color('#FFFFFF'),
        hdrBoost: 1,
      };
    }

    const bucket: ParticleBucket = {
      kind,
      mesh,
      geometry,
      material,
      alphaArray,
      alphaAttr,
      capacity,
      isAdditive,
      states,
      freeList,
      freeTop: capacity,
      activeList,
      activeCount: 0,
      stealCursor: 0,
    };
    this.bucketList.push(bucket);
    return bucket;
  }

  /**
   * O(1) free-list pop with O(1) ring overwrite fallback when the bucket is at capacity.
   */
  private acquireSlot(bucketKind: BucketKind): ParticleState | null {
    const bucket = this.buckets[bucketKind];
    if (!bucket || bucket.capacity === 0) return null;

    let slotIdx: number;
    if (bucket.freeTop > 0) {
      slotIdx = bucket.freeList[--bucket.freeTop];
      bucket.activeList[bucket.activeCount++] = slotIdx;
    } else {
      // Bucket is full: O(1) ring-buffer steal
      const activePos = bucket.stealCursor % bucket.activeCount;
      bucket.stealCursor = (bucket.stealCursor + 1) % bucket.capacity;
      slotIdx = bucket.activeList[activePos];
    }

    const st = bucket.states[slotIdx];
    st.age = 0;
    st.useQuat = false;
    st.scaleAspectX = 1;
    st.scaleAspectY = 1;
    st.scaleAspectZ = 1;
    st.baseAlpha = 1;
    st.fadeOut = true;
    st.swirlPhase = 0;
    st.swirlSpeed = 0;
    st.hdrBoost = 1;
    return st;
  }

  public emitConfetti(pos: THREE.Vector3, count = 32): void {
    if (this.disposed) return;
    for (let i = 0; i < count; i++) {
      const st = this.acquireSlot('confetti');
      if (!st) break;

      const angle = Math.random() * Math.PI * 2;
      const horiz = 3.5 + Math.random() * 8.5;
      st.behavior = 'confetti';
      st.maxAge = 1.6 + Math.random() * 0.9;
      st.pos.set(
        pos.x + (Math.random() - 0.5) * 1.4,
        pos.y + Math.random() * 1.0,
        pos.z + (Math.random() - 0.5) * 1.4
      );
      st.rot.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI
      );
      st.vel.set(
        Math.cos(angle) * horiz,
        7.5 + Math.random() * 8.5,
        Math.sin(angle) * horiz
      );
      st.rotVel.set(
        (Math.random() - 0.5) * 12,
        (Math.random() - 0.5) * 12,
        (Math.random() - 0.5) * 12
      );
      st.gravity = -11.5;
      st.groundY = pos.y - 0.8;
      st.bounceFactor = 0.15;
      st.startScale = 0.9 + Math.random() * 0.6;
      st.endScale = 0.65;
      st.swirlPhase = Math.random() * Math.PI * 2;
      st.swirlSpeed = 5 + Math.random() * 4;
      st.color.set(CONFETTI_COLORS[i % CONFETTI_COLORS.length]);
    }
  }

  public emitMathMagic(pos: THREE.Vector3, colorHex: string, count = 24): void {
    if (this.disposed) return;
    for (let i = 0; i < count; i++) {
      const st = this.acquireSlot('starGem');
      if (!st) break;

      const angle = (i / Math.max(1, count)) * Math.PI * 2 + Math.random() * 0.35;
      const speed = 4.2 + Math.random() * 5.2;
      const isGold = i % 2 === 0;

      st.behavior = 'magic';
      st.maxAge = 0.85 + Math.random() * 0.45;
      st.pos.set(
        pos.x + Math.cos(angle) * 0.6,
        pos.y + 0.8 + Math.random() * 0.8,
        pos.z + Math.sin(angle) * 0.6
      );
      st.rot.set(Math.random() * 3, Math.random() * 3, 0);
      st.vel.set(
        Math.cos(angle) * speed,
        3.8 + Math.random() * 5.0,
        Math.sin(angle) * speed
      );
      st.rotVel.set(4, 6, 5);
      st.gravity = -4.0;
      st.groundY = -999;
      st.bounceFactor = 0;
      st.startScale = 0.95 + Math.random() * 0.55;
      st.endScale = 0.08;
      st.swirlPhase = angle;
      st.swirlSpeed = 8.0;
      st.color.set(isGold ? '#FFE066' : colorHex);
      st.hdrBoost = 1.65;
    }
  }

  public emitDust(pos: THREE.Vector3, count = 5): void {
    if (this.disposed) return;
    for (let i = 0; i < count; i++) {
      const st = this.acquireSlot('puff');
      if (!st) break;

      st.behavior = 'dust';
      st.maxAge = 0.42 + Math.random() * 0.25;
      st.pos.set(
        pos.x + (Math.random() - 0.5) * 1.1,
        pos.y + 0.15 + Math.random() * 0.2,
        pos.z + (Math.random() - 0.5) * 1.1
      );
      st.rot.set(0, 0, 0);
      st.vel.set(
        (Math.random() - 0.5) * 2.2,
        1.1 + Math.random() * 1.4,
        (Math.random() - 0.5) * 2.2
      );
      st.rotVel.set(0, 0, 0);
      st.gravity = 0.5;
      st.groundY = -999;
      st.bounceFactor = 0;
      st.startScale = 0.68 + Math.random() * 0.48;
      st.endScale = 1.72;
      st.baseAlpha = 0.55;
      st.color.set('#FFF6E5');
    }
  }

  public emitBoostTrail(pos: THREE.Vector3, colorHex: string): void {
    if (this.disposed) return;

    // Sparkling golden & character-colored star puffs trailing behind the kart
    for (let i = 0; i < 4; i++) {
      const st = this.acquireSlot('starGem');
      if (!st) break;

      const isGold = i % 2 === 0;
      const spreadAngle = Math.random() * Math.PI * 2;
      st.behavior = 'magic';
      st.maxAge = 0.42 + Math.random() * 0.22;
      st.pos.set(
        pos.x + (Math.random() - 0.5) * 1.25,
        pos.y + 0.35 + Math.random() * 0.55,
        pos.z + (Math.random() - 0.5) * 1.0
      );
      st.rot.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      st.vel.set(
        Math.cos(spreadAngle) * (1.2 + Math.random() * 2.2),
        1.6 + Math.random() * 2.4,
        -2.5 - Math.random() * 3.0
      );
      st.rotVel.set(7, 9, 6);
      st.gravity = -1.5;
      st.groundY = -999;
      st.bounceFactor = 0;
      st.startScale = 0.72 + Math.random() * 0.45;
      st.endScale = 0.05;
      st.swirlPhase = spreadAngle;
      st.swirlSpeed = 10.0;
      st.color.set(isGold ? '#FFE066' : colorHex);
      st.hdrBoost = 1.7;
    }

    // Crisp trailing ribbon flakes
    for (let i = 0; i < 3; i++) {
      const st = this.acquireSlot('confetti');
      if (!st) break;

      st.behavior = 'confetti';
      st.maxAge = 0.48 + Math.random() * 0.22;
      st.pos.set(
        pos.x + (Math.random() - 0.5) * 1.1,
        pos.y + 0.3 + Math.random() * 0.5,
        pos.z - 0.4 + (Math.random() - 0.5) * 0.6
      );
      st.rot.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI
      );
      st.vel.set(
        (Math.random() - 0.5) * 3.2,
        1.8 + Math.random() * 2.4,
        -2.8 - Math.random() * 2.6
      );
      st.rotVel.set(
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14
      );
      st.gravity = -4.5;
      st.groundY = -999;
      st.bounceFactor = 0;
      st.startScale = 0.85 + Math.random() * 0.35;
      st.endScale = 0.15;
      st.swirlPhase = Math.random() * Math.PI * 2;
      st.swirlSpeed = 8;
      st.color.set(i === 0 ? '#FFD54F' : i === 1 ? colorHex : '#FFFFFF');
    }

    // Warm sunlit speed puff
    const dustSt = this.acquireSlot('puff');
    if (dustSt) {
      dustSt.behavior = 'dust';
      dustSt.maxAge = 0.36 + Math.random() * 0.14;
      dustSt.pos.set(
        pos.x + (Math.random() - 0.5) * 0.9,
        pos.y + 0.22,
        pos.z - 0.5
      );
      dustSt.rot.set(0, 0, 0);
      dustSt.vel.set((Math.random() - 0.5) * 1.8, 0.9 + Math.random() * 1.0, -1.6);
      dustSt.rotVel.set(0, 0, 0);
      dustSt.gravity = 0.4;
      dustSt.groundY = -999;
      dustSt.bounceFactor = 0;
      dustSt.startScale = 0.62;
      dustSt.endScale = 1.5;
      dustSt.baseAlpha = 0.5;
      dustSt.color.set('#FFF3C4');
    }
  }

  public emitTapPop(pos: THREE.Vector3, colorHex: string): void {
    if (this.disposed) return;

    const starCount = 14;
    for (let i = 0; i < starCount; i++) {
      const st = this.acquireSlot('starGem');
      if (!st) break;

      const angle = (i / starCount) * Math.PI * 2 + Math.random() * 0.25;
      const speed = 2.8 + Math.random() * 3.4;
      const isGold = i % 2 === 0;

      st.behavior = 'magic';
      st.maxAge = 0.55 + Math.random() * 0.25;
      st.pos.set(
        pos.x + Math.cos(angle) * 0.18,
        pos.y + Math.sin(angle) * 0.18,
        pos.z + (Math.random() - 0.5) * 0.25
      );
      st.rot.set(Math.random() * 3, Math.random() * 3, 0);
      st.vel.set(
        Math.cos(angle) * speed,
        2.4 + Math.random() * 3.2,
        Math.sin(angle) * speed
      );
      st.rotVel.set(8, 10, 8);
      st.gravity = -8.5;
      st.groundY = -999;
      st.bounceFactor = 0;
      st.startScale = 0.78 + Math.random() * 0.4;
      st.endScale = 0.05;
      st.swirlPhase = angle;
      st.swirlSpeed = 5.0;
      st.color.set(isGold ? '#FFE066' : colorHex);
      st.hdrBoost = 1.65;
    }

    const flakeCount = 10;
    for (let i = 0; i < flakeCount; i++) {
      const st = this.acquireSlot('confetti');
      if (!st) break;

      const angle = (i / flakeCount) * Math.PI * 2 + Math.random() * 0.3;
      const speed = 2.4 + Math.random() * 3.6;

      st.behavior = 'confetti';
      st.maxAge = 0.65 + Math.random() * 0.3;
      st.pos.copy(pos);
      st.rot.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI
      );
      st.vel.set(
        Math.cos(angle) * speed,
        3.2 + Math.random() * 3.5,
        Math.sin(angle) * speed
      );
      st.rotVel.set(
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14
      );
      st.gravity = -9.5;
      st.groundY = -999;
      st.bounceFactor = 0;
      st.startScale = 0.8 + Math.random() * 0.35;
      st.endScale = 0.2;
      st.swirlPhase = Math.random() * Math.PI * 2;
      st.swirlSpeed = 6;
      const col =
        i % 3 === 0 ? '#FFFFFF' : i % 2 === 0 ? colorHex : CONFETTI_COLORS[i % CONFETTI_COLORS.length];
      st.color.set(col);
    }
  }

  public emitMudSplash(pos: THREE.Vector3, count = 18): void {
    if (this.disposed) return;
    for (let i = 0; i < count; i++) {
      const st = this.acquireSlot('mud');
      if (!st) break;

      const angle = Math.random() * Math.PI * 2;
      const horiz = 2.5 + Math.random() * 6.0;
      st.behavior = 'mud';
      st.maxAge = 0.75 + Math.random() * 0.35;
      st.pos.set(
        pos.x + (Math.random() - 0.5) * 1.2,
        pos.y + 0.2,
        pos.z + (Math.random() - 0.5) * 1.2
      );
      st.rot.set(0, 0, 0);
      st.vel.set(
        Math.cos(angle) * horiz,
        5.5 + Math.random() * 5.5,
        Math.sin(angle) * horiz
      );
      st.rotVel.set(3, 4, 2);
      st.gravity = -18.0;
      st.groundY = pos.y;
      st.bounceFactor = 0.2;
      st.startScale = 0.8 + Math.random() * 0.8;
      st.endScale = 0.2;
      st.baseAlpha = 0.95;
      st.color.set(i % 3 === 0 ? '#8D6E63' : '#5D4037');
    }
  }

  public emitPoppedBlocks(pos: THREE.Vector3, count: number, colorHex: string): void {
    if (this.disposed) return;
    const clampedCount = Math.max(1, Math.min(count, 10));
    for (let i = 0; i < clampedCount; i++) {
      const st = this.acquireSlot('block');
      if (!st) break;

      const side = i % 2 === 0 ? -1 : 1;
      const spread = 0.4 + i * 0.25;
      st.behavior = 'block';
      st.maxAge = 1.45 + Math.random() * 0.4;
      st.pos.set(
        pos.x + side * 0.6,
        pos.y + 1.2 + i * 0.25,
        pos.z + (Math.random() - 0.5) * 0.8
      );
      st.rot.set(Math.random() * 1.2, Math.random() * 1.2, Math.random() * 1.2);
      st.vel.set(
        side * (3.8 + spread * 1.8),
        7.5 + Math.random() * 4.2,
        (Math.random() - 0.5) * 5.0
      );
      st.rotVel.set(
        (Math.random() - 0.5) * 9,
        (Math.random() - 0.5) * 9,
        (Math.random() - 0.5) * 9
      );
      st.gravity = -20.0;
      st.groundY = pos.y + 0.34;
      st.bounceFactor = 0.52;
      st.startScale = 1.0;
      st.endScale = 0.15;
      st.baseAlpha = 1.0;
      st.color.set(colorHex);
    }
  }

  public emitFlightTrail(origin: THREE.Vector3, colorHex: string, count = 4): void {
    if (this.disposed) return;
    for (let i = 0; i < count; i++) {
      const st = this.acquireSlot('starGem');
      if (!st) break;

      const angle = Math.random() * Math.PI * 2;
      const radialSpeed = 0.55 + Math.random() * 1.15;
      const isGold = i % 2 === 0;
      const isWhiteCore = i % 4 === 0;

      st.behavior = 'stardust';
      st.maxAge = 0.42 + Math.random() * 0.22;
      st.pos.set(
        origin.x + (Math.random() - 0.5) * 0.34,
        origin.y + (Math.random() - 0.5) * 0.34,
        origin.z + (Math.random() - 0.5) * 0.34
      );
      st.rot.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI
      );
      st.vel.set(
        Math.cos(angle) * radialSpeed,
        0.5 + Math.random() * 1.0,
        Math.sin(angle) * radialSpeed
      );
      st.rotVel.set(
        (Math.random() - 0.5) * 8,
        6 + Math.random() * 6,
        (Math.random() - 0.5) * 8
      );
      st.gravity = -0.7;
      st.groundY = -999;
      st.bounceFactor = 0;
      st.startScale = (isWhiteCore ? 1.1 : 0.78 + Math.random() * 0.38) * 0.76;
      st.endScale = 0.04;
      st.swirlPhase = angle;
      st.swirlSpeed = 6.5;
      st.color.set(isWhiteCore ? '#FFFDE7' : isGold ? '#FFD54F' : colorHex);
      st.hdrBoost = 1.95;
    }
  }

  public emitDriftSparks(origin: THREE.Vector3, tier: 1 | 2 | 3): void {
    if (this.disposed) return;

    const tierColor = tier === 3 ? '#FFD54F' : tier === 2 ? '#FF9100' : '#00E5FF';
    const tierAccent = tier === 3 ? '#E040FB' : tierColor;
    const count = tier === 3 ? 6 : tier === 2 ? 5 : 4;

    for (let i = 0; i < count; i++) {
      const st = this.acquireSlot('spark');
      if (!st) break;

      const side = i % 2 === 0 ? -1 : 1;
      const spreadX = side * (1.8 + Math.random() * 2.8 + tier * 0.45);
      const speedY = 2.0 + Math.random() * (2.6 + tier * 0.6);
      const speedZ = -3.4 - Math.random() * (2.8 + tier * 0.7);

      st.behavior = 'spark';
      st.maxAge = 0.24 + Math.random() * 0.14;
      st.pos.set(
        origin.x + (Math.random() - 0.5) * 0.28,
        origin.y + 0.08 + Math.random() * 0.16,
        origin.z + (Math.random() - 0.5) * 0.24
      );
      st.rot.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI
      );
      st.vel.set(spreadX, speedY, speedZ);
      st.rotVel.set(
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14
      );
      st.gravity = -14.0;
      st.groundY = origin.y - 0.06;
      st.bounceFactor = 0.35;
      st.startScale = 0.75 + tier * 0.18 + Math.random() * 0.3;
      st.endScale = 0.08;
      st.scaleAspectX = 0.85;
      st.scaleAspectY = 0.85;
      st.scaleAspectZ = 1.9;
      st.color.set(i === 0 ? '#FFFFFF' : i % 2 === 0 ? tierColor : tierAccent);
      st.hdrBoost = 2.1;
    }
  }

  public emitDramaShockwave(pos: THREE.Vector3, colorHex: string): void {
    if (this.disposed) return;

    // 1. Expanding luminous 3D Shockwave Halo Torus Ring (catches UnrealBloomPass)
    const ringSt = this.acquireSlot('shockwave');
    if (ringSt) {
      ringSt.behavior = 'shockwave';
      ringSt.maxAge = 0.85;
      ringSt.pos.set(pos.x, pos.y + 0.55, pos.z);
      ringSt.rot.set(Math.PI / 2, 0, 0);
      ringSt.vel.set(0, 0.28, 0);
      ringSt.rotVel.set(0, 0, 2.2);
      ringSt.gravity = 0;
      ringSt.groundY = -999;
      ringSt.bounceFactor = 0;
      ringSt.startScale = 0.55;
      ringSt.endScale = 6.2;
      ringSt.color.set(colorHex).lerp(this.shockwaveGold, 0.45);
      ringSt.hdrBoost = 2.2;
    }

    // 2. Radiant swirl of 28 golden/character-colored stars
    const starCount = 28;
    for (let i = 0; i < starCount; i++) {
      const st = this.acquireSlot('starGem');
      if (!st) break;

      const angle = (i / starCount) * Math.PI * 2;
      const tier = i % 3;
      const speed = 5.4 + tier * 2.1 + Math.random() * 1.8;
      const isGold = i % 2 === 0;

      st.behavior = 'magic';
      st.maxAge = 0.85 + Math.random() * 0.2;
      st.pos.set(
        pos.x + Math.cos(angle) * 0.8,
        pos.y + 0.6 + tier * 0.38,
        pos.z + Math.sin(angle) * 0.8
      );
      st.rot.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
      st.vel.set(
        Math.cos(angle) * speed,
        2.8 + tier * 1.6 + Math.random() * 1.8,
        Math.sin(angle) * speed
      );
      st.rotVel.set(7, 9, 6);
      st.gravity = -3.8;
      st.groundY = -999;
      st.bounceFactor = 0;
      st.startScale = 1.1 + Math.random() * 0.45;
      st.endScale = 0.08;
      st.swirlPhase = angle;
      st.swirlSpeed = 10.5;
      st.color.set(isGold ? '#FFE57F' : colorHex);
      st.hdrBoost = 1.85;
    }
  }

  public emitWaterSpray(pos: THREE.Vector3, count = 4): void {
    if (this.disposed) return;
    const clamped = Math.max(1, Math.min(count, 16));
    for (let i = 0; i < clamped; i++) {
      const st = this.acquireSlot('puff');
      if (!st) break;

      const side = i % 2 === 0 ? -1 : 1;
      st.behavior = 'spray';
      st.maxAge = 0.32 + Math.random() * 0.18;
      st.pos.set(
        pos.x + (Math.random() - 0.5) * 0.55,
        pos.y + 0.08 + Math.random() * 0.18,
        pos.z + (Math.random() - 0.5) * 0.45
      );
      st.rot.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
      st.vel.set(
        side * (0.9 + Math.random() * 2.1),
        2.1 + Math.random() * 2.6,
        -2.2 - Math.random() * 2.4
      );
      st.rotVel.set(2, 3, 2);
      st.gravity = -11.5;
      st.groundY = pos.y - 0.05;
      st.bounceFactor = 0.15;
      // Scale relative to shared 0.26 sphere radius to match original 0.11 water droplets
      st.startScale = (0.72 + Math.random() * 0.55) * 0.46;
      st.endScale = 0.08;
      st.baseAlpha = 0.82;
      st.color.set(i % 3 === 0 ? '#FFFFFF' : '#B2F5FF');
    }
  }

  public emitSlipstream(pos: THREE.Vector3, tangent: THREE.Vector3, colorHex: string): void {
    if (this.disposed) return;
    this.tempFwd.copy(tangent);
    if (this.tempFwd.lengthSq() < 0.0001) {
      this.tempFwd.set(0, 0, 1);
    } else {
      this.tempFwd.normalize();
    }
    this.tempRight.set(-this.tempFwd.z, 0, this.tempFwd.x);
    if (this.tempRight.lengthSq() < 0.0001) {
      this.tempRight.set(1, 0, 0);
    } else {
      this.tempRight.normalize();
    }

    for (let i = 0; i < 3; i++) {
      const st = this.acquireSlot('slipstream');
      if (!st) break;

      const sideOffset =
        (i === 0 ? -1 : i === 1 ? 1 : (Math.random() - 0.5) * 0.9) * (0.65 + Math.random() * 0.55);
      const heightOffset = 0.25 + Math.random() * 0.95;

      st.behavior = 'slipstream';
      st.maxAge = 0.22 + Math.random() * 0.12;
      st.pos
        .copy(pos)
        .addScaledVector(this.tempRight, sideOffset)
        .addScaledVector(this.tempFwd, 0.6 + Math.random() * 0.7);
      st.pos.y += heightOffset;

      st.useQuat = true;
      st.quat.setFromUnitVectors(this.tempUnitZ, this.tempFwd);
      const whipSpeed = 16 + Math.random() * 8;
      st.vel
        .copy(this.tempFwd)
        .multiplyScalar(-whipSpeed)
        .addScaledVector(this.tempRight, sideOffset * 1.4);
      st.vel.y += (Math.random() - 0.35) * 1.2;
      st.rotVel.set(0, 0, 0);
      st.gravity = 0;
      st.groundY = -999;
      st.bounceFactor = 0;
      st.startScale = 0.95 + Math.random() * 0.45;
      st.endScale = 0.4;
      st.scaleAspectZ = 1.35;
      st.baseAlpha = 0.85;
      st.color.set(i === 0 ? '#FFFFFF' : i === 1 ? '#84FFFF' : colorHex);
      st.hdrBoost = 1.5;
    }
  }

  // Convenience aliases preserving ergonomic API parity
  public emitSpark(pos: THREE.Vector3, tier: 1 | 2 | 3 = 1): void {
    this.emitDriftSparks(pos, tier);
  }

  public emitSplash(pos: THREE.Vector3, count = 8): void {
    this.emitWaterSpray(pos, count);
  }

  public emitBoost(pos: THREE.Vector3, colorHex = '#FFD54F'): void {
    this.emitBoostTrail(pos, colorHex);
  }

  public emitNumberPop(pos: THREE.Vector3, colorHex = '#FFD54F'): void {
    this.emitTapPop(pos, colorHex);
  }

  public update(dt: number): void {
    if (this.disposed) return;
    const step = Math.min(Math.max(dt, 0), 0.05);

    for (let b = 0; b < this.bucketList.length; b++) {
      const bucket = this.bucketList[b];
      if (bucket.activeCount === 0) {
        if (bucket.mesh.visible) {
          bucket.mesh.count = 0;
          bucket.mesh.visible = false;
        }
        continue;
      }

      const states = bucket.states;
      const activeList = bucket.activeList;
      const mesh = bucket.mesh;
      const alphaArr = bucket.alphaArray;

      let i = 0;
      while (i < bucket.activeCount) {
        const slotIdx = activeList[i];
        const st = states[slotIdx];

        st.age += step;
        const t = st.age / st.maxAge;
        if (t >= 1) {
          // O(1) swap-remove from activeList & return slot to freeList
          bucket.freeList[bucket.freeTop++] = slotIdx;
          bucket.activeCount--;
          activeList[i] = activeList[bucket.activeCount];
          continue;
        }

        if (st.behavior === 'shockwave') {
          st.pos.addScaledVector(st.vel, step);
          st.rot.z += st.rotVel.z * step;
          const easeOut = 1 - Math.pow(1 - t, 3);
          const radiusScale = THREE.MathUtils.lerp(st.startScale, st.endScale, easeOut);
          const thicknessScale = THREE.MathUtils.lerp(1.4, 0.45, t);
          this.scratchScale.set(radiusScale, radiusScale, thicknessScale);
          this.scratchQuat.setFromEuler(st.rot);
          this.scratchMatrix.compose(st.pos, this.scratchQuat, this.scratchScale);
          mesh.setMatrixAt(i, this.scratchMatrix);

          const fade = Math.max(0, 1 - t * t);
          this.scratchColor.copy(st.color).multiplyScalar(st.hdrBoost * fade);
          mesh.setColorAt(i, this.scratchColor);
          i++;
          continue;
        }

        st.vel.y += st.gravity * step;

        if (st.behavior === 'confetti') {
          const drag = Math.max(0, 1 - 1.2 * step);
          st.vel.x *= drag;
          st.vel.z *= drag;
          st.pos.x += Math.sin(st.age * st.swirlSpeed + st.swirlPhase) * 1.6 * step;
        } else if (st.behavior === 'magic') {
          const swirl = st.age * st.swirlSpeed + st.swirlPhase;
          st.pos.x += Math.cos(swirl) * 1.4 * step;
          st.pos.z += Math.sin(swirl) * 1.4 * step;
        } else if (st.behavior === 'stardust') {
          const swirl = st.age * st.swirlSpeed + st.swirlPhase;
          st.pos.x += Math.cos(swirl) * 0.45 * step;
          st.pos.z += Math.sin(swirl) * 0.45 * step;
        }

        st.pos.addScaledVector(st.vel, step);

        if (st.pos.y < st.groundY) {
          st.pos.y = st.groundY;
          if (st.bounceFactor > 0 && Math.abs(st.vel.y) > 0.8) {
            st.vel.y = -st.vel.y * st.bounceFactor;
            st.vel.x *= 0.78;
            st.vel.z *= 0.78;
          } else {
            st.vel.y = 0;
          }
        }

        if (!st.useQuat) {
          st.rot.x += st.rotVel.x * step;
          st.rot.y += st.rotVel.y * step;
          st.rot.z += st.rotVel.z * step;
          this.scratchQuat.setFromEuler(st.rot);
        } else {
          this.scratchQuat.copy(st.quat);
        }

        const scale = Math.max(0.01, THREE.MathUtils.lerp(st.startScale, st.endScale, t * t));
        this.scratchScale.set(
          scale * st.scaleAspectX,
          scale * st.scaleAspectY,
          scale * st.scaleAspectZ
        );
        this.scratchMatrix.compose(st.pos, this.scratchQuat, this.scratchScale);
        mesh.setMatrixAt(i, this.scratchMatrix);

        const alphaCurve = st.fadeOut ? (t < 0.65 ? 1 : Math.max(0, 1 - (t - 0.65) / 0.35)) : 1;
        const effectiveAlpha = st.baseAlpha * alphaCurve;

        if (bucket.isAdditive) {
          this.scratchColor.copy(st.color).multiplyScalar(st.hdrBoost * effectiveAlpha);
          mesh.setColorAt(i, this.scratchColor);
        } else {
          mesh.setColorAt(i, st.color);
          if (alphaArr) {
            alphaArr[i] = effectiveAlpha;
          }
        }

        i++;
      }

      mesh.count = bucket.activeCount;
      mesh.visible = bucket.activeCount > 0;
      if (bucket.activeCount > 0) {
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        if (bucket.alphaAttr) bucket.alphaAttr.needsUpdate = true;
      }
    }
  }

  public clear(): void {
    for (let b = 0; b < this.bucketList.length; b++) {
      const bucket = this.bucketList[b];
      bucket.activeCount = 0;
      bucket.freeTop = bucket.capacity;
      bucket.stealCursor = 0;
      for (let i = 0; i < bucket.capacity; i++) {
        bucket.freeList[i] = bucket.capacity - 1 - i;
      }
      bucket.mesh.count = 0;
      bucket.mesh.visible = false;
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clear();

    for (const bucket of this.bucketList) {
      bucket.geometry.dispose();
      bucket.material.dispose();
      this.group.remove(bucket.mesh);
    }
    this.bucketList.length = 0;
  }
}
