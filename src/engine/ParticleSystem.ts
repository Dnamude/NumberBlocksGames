import * as THREE from 'three';

type ParticleKind =
  | 'confetti'
  | 'magic'
  | 'stardust'
  | 'spark'
  | 'dust'
  | 'mud'
  | 'block'
  | 'shockwave'
  | 'spray'
  | 'slipstream';

interface ParticleSlot {
  kind: ParticleKind;
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
  active: boolean;
  age: number;
  maxAge: number;
  velocity: THREE.Vector3;
  rotVel: THREE.Vector3;
  gravity: number;
  groundY: number;
  bounceFactor: number;
  startScale: number;
  endScale: number;
  fadeOut: boolean;
  swirlPhase: number;
  swirlSpeed: number;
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

export class ParticleSystem {
  public group: THREE.Group;

  private slots: ParticleSlot[] = [];
  private geometries: THREE.BufferGeometry[] = [];
  private disposed = false;
  private readonly tempFwd = new THREE.Vector3();
  private readonly tempRight = new THREE.Vector3();
  private readonly tempUnitZ = new THREE.Vector3(0, 0, 1);

  constructor() {
    this.group = new THREE.Group();
    this.group.userData.skipAO = true;

    const confettiGeom = new THREE.PlaneGeometry(0.42, 0.26);
    const magicGeom = new THREE.OctahedronGeometry(0.24, 0);
    const stardustGeom = new THREE.OctahedronGeometry(0.17, 0);
    const sparkGeom = new THREE.OctahedronGeometry(0.14, 0);
    const dustGeom = new THREE.SphereGeometry(0.28, 10, 8);
    const mudGeom = new THREE.SphereGeometry(0.18, 8, 6);
    const blockGeom = new THREE.BoxGeometry(0.68, 0.68, 0.68);
    const shockwaveGeom = new THREE.TorusGeometry(1.0, 0.085, 14, 48);
    const sprayGeom = new THREE.SphereGeometry(0.11, 7, 6);
    const slipstreamGeom = new THREE.BoxGeometry(0.06, 0.045, 1.45);

    this.geometries.push(
      confettiGeom,
      magicGeom,
      stardustGeom,
      sparkGeom,
      dustGeom,
      mudGeom,
      blockGeom,
      shockwaveGeom,
      sprayGeom,
      slipstreamGeom
    );

    // Pre-allocate pools for zero-GC runtime performance
    this.allocatePool('confetti', 90, confettiGeom, () =>
      new THREE.MeshBasicMaterial({
        color: '#FFFFFF',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 1,
      })
    );

    this.allocatePool('magic', 108, magicGeom, () =>
      new THREE.MeshStandardMaterial({
        color: '#FFD54F',
        emissive: '#FFC107',
        emissiveIntensity: 1.35,
        roughness: 0.2,
        metalness: 0.15,
        transparent: true,
        opacity: 1,
      })
    );

    this.allocatePool('stardust', 80, stardustGeom, () =>
      new THREE.MeshStandardMaterial({
        color: '#FFFDE7',
        emissive: '#FFD54F',
        emissiveIntensity: 2.0,
        roughness: 0.12,
        metalness: 0.15,
        transparent: true,
        opacity: 1,
        toneMapped: false,
        depthWrite: false,
      })
    );

    this.allocatePool('spark', 72, sparkGeom, () =>
      new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        emissive: '#00E5FF',
        emissiveIntensity: 2.1,
        roughness: 0.1,
        metalness: 0.2,
        transparent: true,
        opacity: 1,
        toneMapped: false,
        depthWrite: false,
      })
    );

    this.allocatePool('dust', 60, dustGeom, () =>
      new THREE.MeshStandardMaterial({
        color: '#FFF6E5',
        roughness: 0.9,
        metalness: 0.0,
        transparent: true,
        opacity: 0.65,
      })
    );

    this.allocatePool('mud', 45, mudGeom, () =>
      new THREE.MeshStandardMaterial({
        color: '#6D4C41',
        roughness: 0.35,
        metalness: 0.05,
        transparent: true,
        opacity: 0.95,
      })
    );

    this.allocatePool('block', 24, blockGeom, () =>
      new THREE.MeshStandardMaterial({
        color: '#E53935',
        roughness: 0.22,
        metalness: 0.08,
        transparent: true,
        opacity: 1,
      })
    );

    this.allocatePool('shockwave', 8, shockwaveGeom, () =>
      new THREE.MeshStandardMaterial({
        color: '#FFF8E1',
        emissive: '#FFD54F',
        emissiveIntensity: 2.2,
        roughness: 0.12,
        metalness: 0.2,
        transparent: true,
        opacity: 1,
        depthWrite: false,
      })
    );

    this.allocatePool('spray', 72, sprayGeom, () =>
      new THREE.MeshStandardMaterial({
        color: '#E8FAFF',
        emissive: '#80DEEA',
        emissiveIntensity: 0.42,
        roughness: 0.12,
        metalness: 0.05,
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
      })
    );

    this.allocatePool('slipstream', 48, slipstreamGeom, () =>
      new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        emissive: '#84FFFF',
        emissiveIntensity: 1.45,
        roughness: 0.1,
        metalness: 0.1,
        transparent: true,
        opacity: 0.86,
        depthWrite: false,
      })
    );
  }

  private allocatePool(
    kind: ParticleKind,
    count: number,
    geometry: THREE.BufferGeometry,
    createMat: () => THREE.MeshStandardMaterial | THREE.MeshBasicMaterial
  ): void {
    for (let i = 0; i < count; i++) {
      const material = createMat();
      const mesh = new THREE.Mesh(geometry, material);
      mesh.visible = false;
      mesh.castShadow = kind === 'block';
      mesh.receiveShadow = false;
      mesh.userData.skipAO = true;
      this.group.add(mesh);

      this.slots.push({
        kind,
        mesh,
        material,
        active: false,
        age: 0,
        maxAge: 1,
        velocity: new THREE.Vector3(),
        rotVel: new THREE.Vector3(),
        gravity: 0,
        groundY: -999,
        bounceFactor: 0,
        startScale: 1,
        endScale: 0,
        fadeOut: true,
        swirlPhase: 0,
        swirlSpeed: 0,
      });
    }
  }

  private acquireSlot(kind: ParticleKind): ParticleSlot | null {
    let oldest: ParticleSlot | null = null;
    for (const slot of this.slots) {
      if (slot.kind !== kind) continue;
      if (!slot.active) return slot;
      if (!oldest || slot.age / slot.maxAge > oldest.age / oldest.maxAge) {
        oldest = slot;
      }
    }
    return oldest;
  }

  public emitConfetti(pos: THREE.Vector3, count = 32): void {
    if (this.disposed) return;
    for (let i = 0; i < count; i++) {
      const slot = this.acquireSlot('confetti');
      if (!slot) break;

      const angle = Math.random() * Math.PI * 2;
      const horiz = 3.5 + Math.random() * 8.5;
      slot.active = true;
      slot.age = 0;
      slot.maxAge = 1.6 + Math.random() * 0.9;
      slot.mesh.position.set(
        pos.x + (Math.random() - 0.5) * 1.4,
        pos.y + Math.random() * 1.0,
        pos.z + (Math.random() - 0.5) * 1.4
      );
      slot.mesh.rotation.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI
      );
      slot.velocity.set(
        Math.cos(angle) * horiz,
        7.5 + Math.random() * 8.5,
        Math.sin(angle) * horiz
      );
      slot.rotVel.set(
        (Math.random() - 0.5) * 12,
        (Math.random() - 0.5) * 12,
        (Math.random() - 0.5) * 12
      );
      slot.gravity = -11.5;
      slot.groundY = pos.y - 0.8;
      slot.bounceFactor = 0.15;
      slot.startScale = 0.9 + Math.random() * 0.6;
      slot.endScale = 0.65;
      slot.fadeOut = true;
      slot.swirlPhase = Math.random() * Math.PI * 2;
      slot.swirlSpeed = 5 + Math.random() * 4;

      const col = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
      slot.material.color.set(col);
      slot.material.opacity = 1;
      slot.mesh.scale.setScalar(slot.startScale);
      slot.mesh.visible = true;
    }
  }

  public emitMathMagic(pos: THREE.Vector3, colorHex: string, count = 24): void {
    if (this.disposed) return;
    for (let i = 0; i < count; i++) {
      const slot = this.acquireSlot('magic');
      if (!slot) break;

      const angle = (i / Math.max(1, count)) * Math.PI * 2 + Math.random() * 0.35;
      const speed = 4.2 + Math.random() * 5.2;
      const isGold = i % 2 === 0;

      slot.active = true;
      slot.age = 0;
      slot.maxAge = 0.85 + Math.random() * 0.45;
      slot.mesh.position.set(
        pos.x + Math.cos(angle) * 0.6,
        pos.y + 0.8 + Math.random() * 0.8,
        pos.z + Math.sin(angle) * 0.6
      );
      slot.mesh.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      slot.velocity.set(
        Math.cos(angle) * speed,
        3.8 + Math.random() * 5.0,
        Math.sin(angle) * speed
      );
      slot.rotVel.set(4, 6, 5);
      slot.gravity = -4.0;
      slot.groundY = -999;
      slot.bounceFactor = 0;
      slot.startScale = 0.95 + Math.random() * 0.55;
      slot.endScale = 0.08;
      slot.fadeOut = true;
      slot.swirlPhase = angle;
      slot.swirlSpeed = 8.0;

      slot.material.color.set(isGold ? '#FFE066' : colorHex);
      if (slot.material instanceof THREE.MeshStandardMaterial) {
        slot.material.emissive.set(isGold ? '#FFB300' : colorHex);
      }
      slot.material.opacity = 1;
      slot.mesh.scale.setScalar(slot.startScale);
      slot.mesh.visible = true;
    }
  }

  public emitDust(pos: THREE.Vector3, count = 5): void {
    if (this.disposed) return;
    for (let i = 0; i < count; i++) {
      const slot = this.acquireSlot('dust');
      if (!slot) break;

      slot.active = true;
      slot.age = 0;
      slot.maxAge = 0.42 + Math.random() * 0.25;
      slot.mesh.position.set(
        pos.x + (Math.random() - 0.5) * 1.1,
        pos.y + 0.15 + Math.random() * 0.2,
        pos.z + (Math.random() - 0.5) * 1.1
      );
      slot.velocity.set(
        (Math.random() - 0.5) * 2.2,
        1.1 + Math.random() * 1.4,
        (Math.random() - 0.5) * 2.2
      );
      slot.rotVel.set(0, 0, 0);
      slot.gravity = 0.5;
      slot.groundY = -999;
      slot.bounceFactor = 0;
      slot.startScale = 0.65 + Math.random() * 0.45;
      slot.endScale = 1.65;
      slot.fadeOut = true;
      slot.swirlPhase = 0;
      slot.swirlSpeed = 0;

      slot.material.color.set('#FFF6E5');
      slot.material.opacity = 0.55;
      slot.mesh.scale.setScalar(slot.startScale);
      slot.mesh.visible = true;
    }
  }

  public emitBoostTrail(pos: THREE.Vector3, colorHex: string): void {
    if (this.disposed) return;

    // Sparkling golden & character-colored star puffs trailing behind the kart
    for (let i = 0; i < 4; i++) {
      const slot = this.acquireSlot('magic');
      if (!slot) break;

      const isGold = i % 2 === 0;
      const spreadAngle = Math.random() * Math.PI * 2;
      slot.active = true;
      slot.age = 0;
      slot.maxAge = 0.42 + Math.random() * 0.22;
      slot.mesh.position.set(
        pos.x + (Math.random() - 0.5) * 1.25,
        pos.y + 0.35 + Math.random() * 0.55,
        pos.z + (Math.random() - 0.5) * 1.0
      );
      slot.mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      slot.velocity.set(
        Math.cos(spreadAngle) * (1.2 + Math.random() * 2.2),
        1.6 + Math.random() * 2.4,
        -2.5 - Math.random() * 3.0
      );
      slot.rotVel.set(7, 9, 6);
      slot.gravity = -1.5;
      slot.groundY = -999;
      slot.bounceFactor = 0;
      slot.startScale = 0.72 + Math.random() * 0.45;
      slot.endScale = 0.05;
      slot.fadeOut = true;
      slot.swirlPhase = spreadAngle;
      slot.swirlSpeed = 10.0;

      const col = isGold ? '#FFE066' : colorHex;
      slot.material.color.set(col);
      if (slot.material instanceof THREE.MeshStandardMaterial) {
        slot.material.emissive.set(isGold ? '#FFAB00' : colorHex);
      }
      slot.material.opacity = 1;
      slot.mesh.scale.setScalar(slot.startScale);
      slot.mesh.visible = true;
    }

    // Crisp trailing ribbon flakes
    for (let i = 0; i < 3; i++) {
      const slot = this.acquireSlot('confetti');
      if (!slot) break;

      slot.active = true;
      slot.age = 0;
      slot.maxAge = 0.48 + Math.random() * 0.22;
      slot.mesh.position.set(
        pos.x + (Math.random() - 0.5) * 1.1,
        pos.y + 0.3 + Math.random() * 0.5,
        pos.z - 0.4 + (Math.random() - 0.5) * 0.6
      );
      slot.mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      slot.velocity.set(
        (Math.random() - 0.5) * 3.2,
        1.8 + Math.random() * 2.4,
        -2.8 - Math.random() * 2.6
      );
      slot.rotVel.set(
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14
      );
      slot.gravity = -4.5;
      slot.groundY = -999;
      slot.bounceFactor = 0;
      slot.startScale = 0.85 + Math.random() * 0.35;
      slot.endScale = 0.15;
      slot.fadeOut = true;
      slot.swirlPhase = Math.random() * Math.PI * 2;
      slot.swirlSpeed = 8;

      const col = i === 0 ? '#FFD54F' : i === 1 ? colorHex : '#FFFFFF';
      slot.material.color.set(col);
      slot.material.opacity = 1;
      slot.mesh.scale.setScalar(slot.startScale);
      slot.mesh.visible = true;
    }

    // Warm sunlit speed puff
    const dustSlot = this.acquireSlot('dust');
    if (dustSlot) {
      dustSlot.active = true;
      dustSlot.age = 0;
      dustSlot.maxAge = 0.36 + Math.random() * 0.14;
      dustSlot.mesh.position.set(
        pos.x + (Math.random() - 0.5) * 0.9,
        pos.y + 0.22,
        pos.z - 0.5
      );
      dustSlot.velocity.set((Math.random() - 0.5) * 1.8, 0.9 + Math.random() * 1.0, -1.6);
      dustSlot.rotVel.set(0, 0, 0);
      dustSlot.gravity = 0.4;
      dustSlot.groundY = -999;
      dustSlot.bounceFactor = 0;
      dustSlot.startScale = 0.6;
      dustSlot.endScale = 1.45;
      dustSlot.fadeOut = true;
      dustSlot.swirlPhase = 0;
      dustSlot.swirlSpeed = 0;

      dustSlot.material.color.set('#FFF3C4');
      dustSlot.material.opacity = 0.5;
      dustSlot.mesh.scale.setScalar(dustSlot.startScale);
      dustSlot.mesh.visible = true;
    }
  }

  public emitTapPop(pos: THREE.Vector3, colorHex: string): void {
    if (this.disposed) return;

    // Snappy golden & character-colored starburst gems
    const starCount = 14;
    for (let i = 0; i < starCount; i++) {
      const slot = this.acquireSlot('magic');
      if (!slot) break;

      const angle = (i / starCount) * Math.PI * 2 + Math.random() * 0.25;
      const speed = 2.8 + Math.random() * 3.4;
      const isGold = i % 2 === 0;

      slot.active = true;
      slot.age = 0;
      slot.maxAge = 0.55 + Math.random() * 0.25;
      slot.mesh.position.set(
        pos.x + Math.cos(angle) * 0.18,
        pos.y + Math.sin(angle) * 0.18,
        pos.z + (Math.random() - 0.5) * 0.25
      );
      slot.mesh.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      slot.velocity.set(
        Math.cos(angle) * speed,
        2.4 + Math.random() * 3.2,
        Math.sin(angle) * speed
      );
      slot.rotVel.set(8, 10, 8);
      slot.gravity = -8.5;
      slot.groundY = -999;
      slot.bounceFactor = 0;
      slot.startScale = 0.78 + Math.random() * 0.4;
      slot.endScale = 0.05;
      slot.fadeOut = true;
      slot.swirlPhase = angle;
      slot.swirlSpeed = 5.0;

      slot.material.color.set(isGold ? '#FFE066' : colorHex);
      if (slot.material instanceof THREE.MeshStandardMaterial) {
        slot.material.emissive.set(isGold ? '#FFB300' : colorHex);
      }
      slot.material.opacity = 1;
      slot.mesh.scale.setScalar(slot.startScale);
      slot.mesh.visible = true;
    }

    // Crisp celebratory confetti pop flakes
    const flakeCount = 10;
    for (let i = 0; i < flakeCount; i++) {
      const slot = this.acquireSlot('confetti');
      if (!slot) break;

      const angle = (i / flakeCount) * Math.PI * 2 + Math.random() * 0.3;
      const speed = 2.4 + Math.random() * 3.6;

      slot.active = true;
      slot.age = 0;
      slot.maxAge = 0.65 + Math.random() * 0.3;
      slot.mesh.position.copy(pos);
      slot.mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      slot.velocity.set(
        Math.cos(angle) * speed,
        3.2 + Math.random() * 3.5,
        Math.sin(angle) * speed
      );
      slot.rotVel.set(
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14
      );
      slot.gravity = -9.5;
      slot.groundY = -999;
      slot.bounceFactor = 0;
      slot.startScale = 0.8 + Math.random() * 0.35;
      slot.endScale = 0.2;
      slot.fadeOut = true;
      slot.swirlPhase = Math.random() * Math.PI * 2;
      slot.swirlSpeed = 6;

      const col = i % 3 === 0 ? '#FFFFFF' : i % 2 === 0 ? colorHex : CONFETTI_COLORS[i % CONFETTI_COLORS.length];
      slot.material.color.set(col);
      slot.material.opacity = 1;
      slot.mesh.scale.setScalar(slot.startScale);
      slot.mesh.visible = true;
    }
  }

  public emitMudSplash(pos: THREE.Vector3, count = 18): void {
    if (this.disposed) return;
    for (let i = 0; i < count; i++) {
      const slot = this.acquireSlot('mud');
      if (!slot) break;

      const angle = Math.random() * Math.PI * 2;
      const horiz = 2.5 + Math.random() * 6.0;
      slot.active = true;
      slot.age = 0;
      slot.maxAge = 0.75 + Math.random() * 0.35;
      slot.mesh.position.set(
        pos.x + (Math.random() - 0.5) * 1.2,
        pos.y + 0.2,
        pos.z + (Math.random() - 0.5) * 1.2
      );
      slot.velocity.set(
        Math.cos(angle) * horiz,
        5.5 + Math.random() * 5.5,
        Math.sin(angle) * horiz
      );
      slot.rotVel.set(3, 4, 2);
      slot.gravity = -18.0;
      slot.groundY = pos.y;
      slot.bounceFactor = 0.2;
      slot.startScale = 0.8 + Math.random() * 0.8;
      slot.endScale = 0.2;
      slot.fadeOut = true;
      slot.swirlPhase = 0;
      slot.swirlSpeed = 0;

      slot.material.color.set(i % 3 === 0 ? '#8D6E63' : '#5D4037');
      slot.material.opacity = 0.95;
      slot.mesh.scale.setScalar(slot.startScale);
      slot.mesh.visible = true;
    }
  }

  public emitPoppedBlocks(pos: THREE.Vector3, count: number, colorHex: string): void {
    if (this.disposed) return;
    const clampedCount = Math.max(1, Math.min(count, 10));
    for (let i = 0; i < clampedCount; i++) {
      const slot = this.acquireSlot('block');
      if (!slot) break;

      const side = i % 2 === 0 ? -1 : 1;
      const spread = 0.4 + (i * 0.25);
      slot.active = true;
      slot.age = 0;
      slot.maxAge = 1.45 + Math.random() * 0.4;
      slot.mesh.position.set(
        pos.x + side * 0.6,
        pos.y + 1.2 + i * 0.25,
        pos.z + (Math.random() - 0.5) * 0.8
      );
      slot.mesh.rotation.set(
        Math.random() * 1.2,
        Math.random() * 1.2,
        Math.random() * 1.2
      );
      slot.velocity.set(
        side * (3.8 + spread * 1.8),
        7.5 + Math.random() * 4.2,
        (Math.random() - 0.5) * 5.0
      );
      slot.rotVel.set(
        (Math.random() - 0.5) * 9,
        (Math.random() - 0.5) * 9,
        (Math.random() - 0.5) * 9
      );
      slot.gravity = -20.0;
      slot.groundY = pos.y + 0.34;
      slot.bounceFactor = 0.52;
      slot.startScale = 1.0;
      slot.endScale = 0.15;
      slot.fadeOut = true;
      slot.swirlPhase = 0;
      slot.swirlSpeed = 0;

      slot.material.color.set(colorHex);
      slot.material.opacity = 1;
      slot.mesh.scale.setScalar(1.0);
      slot.mesh.visible = true;
    }
  }

  public emitFlightTrail(origin: THREE.Vector3, colorHex: string, count = 4): void {
    if (this.disposed) return;

    for (let i = 0; i < count; i++) {
      const slot = this.acquireSlot('stardust');
      if (!slot) break;

      const angle = Math.random() * Math.PI * 2;
      const radialSpeed = 0.55 + Math.random() * 1.15;
      const isGold = i % 2 === 0;
      const isWhiteCore = i % 4 === 0;

      slot.active = true;
      slot.age = 0;
      slot.maxAge = 0.42 + Math.random() * 0.22;
      slot.mesh.position.set(
        origin.x + (Math.random() - 0.5) * 0.34,
        origin.y + (Math.random() - 0.5) * 0.34,
        origin.z + (Math.random() - 0.5) * 0.34
      );
      slot.mesh.rotation.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI
      );
      slot.velocity.set(
        Math.cos(angle) * radialSpeed,
        0.5 + Math.random() * 1.0,
        Math.sin(angle) * radialSpeed
      );
      slot.rotVel.set(
        (Math.random() - 0.5) * 8,
        6 + Math.random() * 6,
        (Math.random() - 0.5) * 8
      );
      slot.gravity = -0.7;
      slot.groundY = -999;
      slot.bounceFactor = 0;
      slot.startScale = isWhiteCore ? 1.1 : 0.78 + Math.random() * 0.38;
      slot.endScale = 0.04;
      slot.fadeOut = true;
      slot.swirlPhase = angle;
      slot.swirlSpeed = 6.5;

      const col = isWhiteCore ? '#FFFDE7' : isGold ? '#FFD54F' : colorHex;
      slot.material.color.set(col);
      if (slot.material instanceof THREE.MeshStandardMaterial) {
        slot.material.emissive.set(isWhiteCore ? '#FFE082' : isGold ? '#FFC107' : colorHex);
        slot.material.emissiveIntensity = 2.0;
      }
      slot.material.opacity = 1;
      slot.mesh.scale.setScalar(slot.startScale);
      slot.mesh.visible = true;
    }
  }

  public emitDriftSparks(origin: THREE.Vector3, tier: 1 | 2 | 3): void {
    if (this.disposed) return;

    const tierColor =
      tier === 3 ? '#E040FB' : tier === 2 ? '#FF9100' : '#00E5FF';
    const count = tier === 3 ? 6 : tier === 2 ? 5 : 4;

    for (let i = 0; i < count; i++) {
      const slot = this.acquireSlot('spark');
      if (!slot) break;

      const side = i % 2 === 0 ? -1 : 1;
      const spreadX = side * (1.8 + Math.random() * 2.8 + tier * 0.45);
      const speedY = 2.0 + Math.random() * (2.6 + tier * 0.6);
      const speedZ = -3.4 - Math.random() * (2.8 + tier * 0.7);

      slot.active = true;
      slot.age = 0;
      slot.maxAge = 0.24 + Math.random() * 0.14;
      slot.mesh.position.set(
        origin.x + (Math.random() - 0.5) * 0.28,
        origin.y + 0.08 + Math.random() * 0.16,
        origin.z + (Math.random() - 0.5) * 0.24
      );
      slot.mesh.rotation.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI
      );
      slot.velocity.set(spreadX, speedY, speedZ);
      slot.rotVel.set(
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14
      );
      slot.gravity = -14.0;
      slot.groundY = origin.y - 0.06;
      slot.bounceFactor = 0.35;
      slot.startScale = 0.75 + tier * 0.18 + Math.random() * 0.3;
      slot.endScale = 0.08;
      slot.fadeOut = true;
      slot.swirlPhase = 0;
      slot.swirlSpeed = 0;

      const isHotCore = i === 0;
      slot.material.color.set(isHotCore ? '#FFFFFF' : tierColor);
      if (slot.material instanceof THREE.MeshStandardMaterial) {
        slot.material.emissive.set(tierColor);
        slot.material.emissiveIntensity = 2.1;
      }
      slot.material.opacity = 1;
      slot.mesh.scale.set(slot.startScale * 0.85, slot.startScale * 0.85, slot.startScale * 1.9);
      slot.mesh.visible = true;
    }
  }

  public emitDramaShockwave(pos: THREE.Vector3, colorHex: string): void {
    if (this.disposed) return;

    // 1. Expanding luminous 3D Shockwave Halo Torus Ring (catches UnrealBloomPass)
    const ringSlot = this.acquireSlot('shockwave');
    if (ringSlot) {
      ringSlot.active = true;
      ringSlot.age = 0;
      ringSlot.maxAge = 0.85;
      ringSlot.mesh.position.set(pos.x, pos.y + 0.55, pos.z);
      ringSlot.mesh.rotation.set(Math.PI / 2, 0, 0);
      ringSlot.velocity.set(0, 0.28, 0);
      ringSlot.rotVel.set(0, 0, 2.2);
      ringSlot.gravity = 0;
      ringSlot.groundY = -999;
      ringSlot.bounceFactor = 0;
      ringSlot.startScale = 0.55;
      ringSlot.endScale = 6.2;
      ringSlot.fadeOut = true;
      ringSlot.swirlPhase = 0;
      ringSlot.swirlSpeed = 0;

      ringSlot.material.color.set('#FFF9C4');
      if (ringSlot.material instanceof THREE.MeshStandardMaterial) {
        ringSlot.material.emissive.set(colorHex);
        ringSlot.material.emissiveIntensity = 2.2;
      }
      ringSlot.material.opacity = 1;
      ringSlot.mesh.scale.set(ringSlot.startScale, ringSlot.startScale, ringSlot.startScale * 1.4);
      ringSlot.mesh.visible = true;
    }

    // 2. Radiant swirl of 28 golden/character-colored stars
    const starCount = 28;
    for (let i = 0; i < starCount; i++) {
      const slot = this.acquireSlot('magic');
      if (!slot) break;

      const angle = (i / starCount) * Math.PI * 2;
      const tier = i % 3;
      const speed = 5.4 + tier * 2.1 + Math.random() * 1.8;
      const isGold = i % 2 === 0;

      slot.active = true;
      slot.age = 0;
      slot.maxAge = 0.85 + Math.random() * 0.2;
      slot.mesh.position.set(
        pos.x + Math.cos(angle) * 0.8,
        pos.y + 0.6 + tier * 0.38,
        pos.z + Math.sin(angle) * 0.8
      );
      slot.mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
      slot.velocity.set(
        Math.cos(angle) * speed,
        2.8 + tier * 1.6 + Math.random() * 1.8,
        Math.sin(angle) * speed
      );
      slot.rotVel.set(7, 9, 6);
      slot.gravity = -3.8;
      slot.groundY = -999;
      slot.bounceFactor = 0;
      slot.startScale = 1.1 + Math.random() * 0.45;
      slot.endScale = 0.08;
      slot.fadeOut = true;
      slot.swirlPhase = angle;
      slot.swirlSpeed = 10.5;

      slot.material.color.set(isGold ? '#FFE57F' : colorHex);
      if (slot.material instanceof THREE.MeshStandardMaterial) {
        slot.material.emissive.set(isGold ? '#FFB300' : colorHex);
        slot.material.emissiveIntensity = 1.65;
      }
      slot.material.opacity = 1;
      slot.mesh.scale.setScalar(slot.startScale);
      slot.mesh.visible = true;
    }
  }

  public emitWaterSpray(pos: THREE.Vector3, count = 4): void {
    if (this.disposed) return;
    const clamped = Math.max(1, Math.min(count, 16));
    for (let i = 0; i < clamped; i++) {
      const slot = this.acquireSlot('spray');
      if (!slot) break;

      const side = i % 2 === 0 ? -1 : 1;
      slot.active = true;
      slot.age = 0;
      slot.maxAge = 0.32 + Math.random() * 0.18;
      slot.mesh.position.set(
        pos.x + (Math.random() - 0.5) * 0.55,
        pos.y + 0.08 + Math.random() * 0.18,
        pos.z + (Math.random() - 0.5) * 0.45
      );
      slot.mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
      slot.velocity.set(
        side * (0.9 + Math.random() * 2.1),
        2.1 + Math.random() * 2.6,
        -2.2 - Math.random() * 2.4
      );
      slot.rotVel.set(2, 3, 2);
      slot.gravity = -11.5;
      slot.groundY = pos.y - 0.05;
      slot.bounceFactor = 0.15;
      slot.startScale = 0.72 + Math.random() * 0.55;
      slot.endScale = 0.14;
      slot.fadeOut = true;
      slot.swirlPhase = 0;
      slot.swirlSpeed = 0;

      const isFoam = i % 3 === 0;
      slot.material.color.set(isFoam ? '#FFFFFF' : '#D4F6FF');
      if (slot.material instanceof THREE.MeshStandardMaterial) {
        slot.material.emissive.set(isFoam ? '#B2EBF2' : '#4DD0E1');
      }
      slot.material.opacity = 0.82;
      slot.mesh.scale.setScalar(slot.startScale);
      slot.mesh.visible = true;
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
      const slot = this.acquireSlot('slipstream');
      if (!slot) break;

      const sideOffset = (i === 0 ? -1 : i === 1 ? 1 : (Math.random() - 0.5) * 0.9) * (0.65 + Math.random() * 0.55);
      const heightOffset = 0.25 + Math.random() * 0.95;

      slot.active = true;
      slot.age = 0;
      slot.maxAge = 0.22 + Math.random() * 0.12;
      slot.mesh.position
        .copy(pos)
        .addScaledVector(this.tempRight, sideOffset)
        .addScaledVector(this.tempFwd, 0.6 + Math.random() * 0.7);
      slot.mesh.position.y += heightOffset;

      slot.mesh.quaternion.setFromUnitVectors(this.tempUnitZ, this.tempFwd);
      const whipSpeed = 16 + Math.random() * 8;
      slot.velocity
        .copy(this.tempFwd)
        .multiplyScalar(-whipSpeed)
        .addScaledVector(this.tempRight, sideOffset * 1.4);
      slot.velocity.y += (Math.random() - 0.35) * 1.2;
      slot.rotVel.set(0, 0, 0);
      slot.gravity = 0;
      slot.groundY = -999;
      slot.bounceFactor = 0;
      slot.startScale = 0.95 + Math.random() * 0.45;
      slot.endScale = 0.4;
      slot.fadeOut = true;
      slot.swirlPhase = 0;
      slot.swirlSpeed = 0;

      const col = i === 0 ? '#FFFFFF' : i === 1 ? '#84FFFF' : colorHex;
      slot.material.color.set(col);
      if (slot.material instanceof THREE.MeshStandardMaterial) {
        slot.material.emissive.set(i === 2 ? colorHex : '#84FFFF');
        slot.material.emissiveIntensity = 1.45;
      }
      slot.material.opacity = 0.85;
      slot.mesh.scale.set(slot.startScale, slot.startScale, slot.startScale * 1.35);
      slot.mesh.visible = true;
    }
  }

  public update(dt: number): void {
    if (this.disposed) return;
    const step = Math.min(dt, 0.05);

    for (const slot of this.slots) {
      if (!slot.active) continue;

      slot.age += step;
      const t = slot.age / slot.maxAge;
      if (t >= 1) {
        slot.active = false;
        slot.mesh.visible = false;
        continue;
      }

      if (slot.kind === 'shockwave') {
        slot.mesh.position.addScaledVector(slot.velocity, step);
        slot.mesh.rotation.z += slot.rotVel.z * step;
        const easeOut = 1 - Math.pow(1 - t, 3);
        const radiusScale = THREE.MathUtils.lerp(slot.startScale, slot.endScale, easeOut);
        const thicknessScale = THREE.MathUtils.lerp(1.4, 0.45, t);
        slot.mesh.scale.set(radiusScale, radiusScale, thicknessScale);
        slot.material.opacity = Math.max(0, 1 - t * t);
        if (slot.material instanceof THREE.MeshStandardMaterial) {
          slot.material.emissiveIntensity = 2.2 * (1 - t * 0.4);
        }
        continue;
      }

      slot.velocity.y += slot.gravity * step;

      if (slot.kind === 'confetti') {
        slot.velocity.x *= 1 - 1.2 * step;
        slot.velocity.z *= 1 - 1.2 * step;
        slot.mesh.position.x += Math.sin(slot.age * slot.swirlSpeed + slot.swirlPhase) * 1.6 * step;
      } else if (slot.kind === 'magic') {
        const swirl = slot.age * slot.swirlSpeed + slot.swirlPhase;
        slot.mesh.position.x += Math.cos(swirl) * 1.4 * step;
        slot.mesh.position.z += Math.sin(swirl) * 1.4 * step;
      } else if (slot.kind === 'stardust') {
        const swirl = slot.age * slot.swirlSpeed + slot.swirlPhase;
        slot.mesh.position.x += Math.cos(swirl) * 0.45 * step;
        slot.mesh.position.z += Math.sin(swirl) * 0.45 * step;
      }

      slot.mesh.position.addScaledVector(slot.velocity, step);

      if (slot.mesh.position.y < slot.groundY) {
        slot.mesh.position.y = slot.groundY;
        if (slot.bounceFactor > 0 && Math.abs(slot.velocity.y) > 0.8) {
          slot.velocity.y = -slot.velocity.y * slot.bounceFactor;
          slot.velocity.x *= 0.78;
          slot.velocity.z *= 0.78;
        } else {
          slot.velocity.y = 0;
        }
      }

      if (slot.kind !== 'slipstream') {
        slot.mesh.rotation.x += slot.rotVel.x * step;
        slot.mesh.rotation.y += slot.rotVel.y * step;
        slot.mesh.rotation.z += slot.rotVel.z * step;
      }

      const scale = THREE.MathUtils.lerp(slot.startScale, slot.endScale, t * t);
      if (slot.kind === 'slipstream') {
        slot.mesh.scale.set(Math.max(0.01, scale), Math.max(0.01, scale), Math.max(0.05, scale * 1.35));
      } else {
        slot.mesh.scale.setScalar(Math.max(0.01, scale));
      }

      if (slot.fadeOut) {
        const alpha = t < 0.65 ? 1 : 1 - (t - 0.65) / 0.35;
        const baseAlpha =
          slot.kind === 'dust'
            ? 0.55
            : slot.kind === 'spray'
              ? 0.82
              : slot.kind === 'slipstream'
                ? 0.85
                : 1;
        slot.material.opacity = baseAlpha * Math.max(0, alpha);
      }
    }
  }

  public clear(): void {
    for (const slot of this.slots) {
      slot.active = false;
      slot.mesh.visible = false;
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clear();

    for (const geom of this.geometries) {
      geom.dispose();
    }
    for (const slot of this.slots) {
      slot.material.dispose();
    }
    this.geometries = [];
    this.slots = [];
  }
}
