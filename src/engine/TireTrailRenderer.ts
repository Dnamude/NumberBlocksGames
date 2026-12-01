import * as THREE from 'three';

interface RibbonTrack {
  mesh: THREE.Mesh;
  geometry: THREE.BufferGeometry;
  material: THREE.MeshBasicMaterial;
  positions: Float32Array;
  colors: Float32Array;
  points: Array<{
    left: THREE.Vector3;
    right: THREE.Vector3;
    r: number;
    g: number;
    b: number;
    life: number;
    maxLife: number;
  }>;
}

const MAX_RIBBON_POINTS = 44;

/**
 * Zero-allocation dynamic 3D rear-wheel tire skid & HDR boost energy ribbon renderer.
 * Supports twin wheels (karts 3..20) and single centered tracks (Unicycle 1 & Tandem Bike 2).
 */
export class TireTrailRenderer {
  public readonly group = new THREE.Group();

  private readonly leftTrack: RibbonTrack;
  private readonly rightTrack: RibbonTrack;
  private sampleAccum = 0;
  private readonly tempColor = new THREE.Color();
  private readonly tempLeftCenter = new THREE.Vector3();
  private readonly tempRightCenter = new THREE.Vector3();
  private readonly tempLeftEdgeA = new THREE.Vector3();
  private readonly tempLeftEdgeB = new THREE.Vector3();
  private readonly tempRightEdgeA = new THREE.Vector3();
  private readonly tempRightEdgeB = new THREE.Vector3();

  constructor() {
    this.leftTrack = this.createRibbonTrack();
    this.rightTrack = this.createRibbonTrack();
    this.group.add(this.leftTrack.mesh, this.rightTrack.mesh);
  }

  private createRibbonTrack(): RibbonTrack {
    const vertCount = MAX_RIBBON_POINTS * 2;
    const positions = new Float32Array(vertCount * 3);
    const colors = new Float32Array(vertCount * 3);
    const indices: number[] = [];

    for (let i = 0; i < MAX_RIBBON_POINTS - 1; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }

    const geometry = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(positions, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    const colAttr = new THREE.BufferAttribute(colors, 3);
    colAttr.setUsage(THREE.DynamicDrawUsage);

    geometry.setAttribute('position', posAttr);
    geometry.setAttribute('color', colAttr);
    geometry.setIndex(indices);
    geometry.setDrawRange(0, 0);

    const material = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;

    return {
      mesh,
      geometry,
      material,
      positions,
      colors,
      points: [],
    };
  }

  public update(
    dt: number,
    kartPos: THREE.Vector3,
    rightVec: THREE.Vector3,
    upVec: THREE.Vector3,
    fwdVec: THREE.Vector3,
    trackHalfWidth: number,
    isGrounded: boolean,
    isBoosting: boolean,
    isDrifting: boolean,
    accentHex: string
  ): void {
    const safeDt = Math.min(Math.max(dt, 0.001), 0.06);

    // Age existing trail samples
    this.ageTrack(this.leftTrack, safeDt);
    this.ageTrack(this.rightTrack, safeDt);

    const shouldEmit = isGrounded && (isBoosting || isDrifting);
    if (shouldEmit) {
      this.sampleAccum += safeDt;
      if (this.sampleAccum >= 0.028) {
        this.sampleAccum = 0;
        const halfRibbon = isBoosting ? 0.24 : 0.14;
        const maxLife = isBoosting ? 0.65 : 0.95;

        if (isBoosting) {
          this.tempColor.set(accentHex);
          // Boost into HDR (> 1.28) so UnrealBloomPass catches boost ribbons!
          this.tempColor.multiplyScalar(1.65);
          this.leftTrack.material.opacity = 0.88;
          this.rightTrack.material.opacity = 0.88;
        } else {
          // Crisp dark rubber drift mark on asphalt
          this.tempColor.setRGB(0.11, 0.13, 0.17);
          this.leftTrack.material.opacity = 0.56;
          this.rightTrack.material.opacity = 0.56;
        }

        const rearOffset = -0.88;
        const lift = 0.045;

        if (trackHalfWidth <= 0.05) {
          // Single-track Unicycle (1) or Tandem Bike (2): centered trail only!
          this.tempLeftCenter
            .copy(kartPos)
            .addScaledVector(fwdVec, rearOffset)
            .addScaledVector(upVec, lift);
          this.tempLeftEdgeA.copy(this.tempLeftCenter).addScaledVector(rightVec, -halfRibbon);
          this.tempLeftEdgeB.copy(this.tempLeftCenter).addScaledVector(rightVec, halfRibbon);
          this.pushSample(
            this.leftTrack,
            this.tempLeftEdgeA,
            this.tempLeftEdgeB,
            this.tempColor,
            maxLife
          );
        } else {
          // Twin rear wheels (3..20)
          this.tempLeftCenter
            .copy(kartPos)
            .addScaledVector(fwdVec, rearOffset)
            .addScaledVector(rightVec, -trackHalfWidth)
            .addScaledVector(upVec, lift);
          this.tempLeftEdgeA.copy(this.tempLeftCenter).addScaledVector(rightVec, -halfRibbon);
          this.tempLeftEdgeB.copy(this.tempLeftCenter).addScaledVector(rightVec, halfRibbon);
          this.pushSample(
            this.leftTrack,
            this.tempLeftEdgeA,
            this.tempLeftEdgeB,
            this.tempColor,
            maxLife
          );

          this.tempRightCenter
            .copy(kartPos)
            .addScaledVector(fwdVec, rearOffset)
            .addScaledVector(rightVec, trackHalfWidth)
            .addScaledVector(upVec, lift);
          this.tempRightEdgeA.copy(this.tempRightCenter).addScaledVector(rightVec, -halfRibbon);
          this.tempRightEdgeB.copy(this.tempRightCenter).addScaledVector(rightVec, halfRibbon);
          this.pushSample(
            this.rightTrack,
            this.tempRightEdgeA,
            this.tempRightEdgeB,
            this.tempColor,
            maxLife
          );
        }
      }
    } else {
      this.sampleAccum = 0.03;
    }

    this.flushTrack(this.leftTrack);
    this.flushTrack(this.rightTrack);
  }

  private ageTrack(track: RibbonTrack, dt: number): void {
    for (let i = track.points.length - 1; i >= 0; i--) {
      track.points[i].life -= dt;
      if (track.points[i].life <= 0) {
        track.points.splice(i, 1);
      }
    }
  }

  private pushSample(
    track: RibbonTrack,
    leftEdge: THREE.Vector3,
    rightEdge: THREE.Vector3,
    color: THREE.Color,
    maxLife: number
  ): void {
    // Avoid degenerate zero-distance segments
    const prev = track.points[track.points.length - 1];
    if (prev && prev.left.distanceToSquared(leftEdge) < 0.04) {
      return;
    }
    if (track.points.length >= MAX_RIBBON_POINTS) {
      track.points.shift();
    }
    track.points.push({
      left: leftEdge.clone(),
      right: rightEdge.clone(),
      r: color.r,
      g: color.g,
      b: color.b,
      life: maxLife,
      maxLife,
    });
  }

  private flushTrack(track: RibbonTrack): void {
    const count = track.points.length;
    if (count < 2) {
      track.geometry.setDrawRange(0, 0);
      return;
    }

    const pos = track.positions;
    const col = track.colors;

    for (let i = 0; i < count; i++) {
      const pt = track.points[i];
      const fade = THREE.MathUtils.clamp(pt.life / pt.maxLife, 0, 1);
      // Taper tail width cleanly into the asphalt
      const taper = fade < 0.25 ? fade / 0.25 : 1;
      const midX = (pt.left.x + pt.right.x) * 0.5;
      const midY = (pt.left.y + pt.right.y) * 0.5;
      const midZ = (pt.left.z + pt.right.z) * 0.5;

      const lx = THREE.MathUtils.lerp(midX, pt.left.x, taper);
      const ly = THREE.MathUtils.lerp(midY, pt.left.y, taper);
      const lz = THREE.MathUtils.lerp(midZ, pt.left.z, taper);

      const rx = THREE.MathUtils.lerp(midX, pt.right.x, taper);
      const ry = THREE.MathUtils.lerp(midY, pt.right.y, taper);
      const rz = THREE.MathUtils.lerp(midZ, pt.right.z, taper);

      const vi = i * 6;
      pos[vi] = lx;
      pos[vi + 1] = ly;
      pos[vi + 2] = lz;
      pos[vi + 3] = rx;
      pos[vi + 4] = ry;
      pos[vi + 5] = rz;

      const cr = pt.r * fade;
      const cg = pt.g * fade;
      const cb = pt.b * fade;
      col[vi] = cr;
      col[vi + 1] = cg;
      col[vi + 2] = cb;
      col[vi + 3] = cr;
      col[vi + 4] = cg;
      col[vi + 5] = cb;
    }

    (track.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (track.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    track.geometry.setDrawRange(0, (count - 1) * 6);
  }

  public clear(): void {
    this.leftTrack.points = [];
    this.rightTrack.points = [];
    this.leftTrack.geometry.setDrawRange(0, 0);
    this.rightTrack.geometry.setDrawRange(0, 0);
    this.sampleAccum = 0;
  }

  public dispose(): void {
    this.leftTrack.geometry.dispose();
    this.leftTrack.material.dispose();
    this.rightTrack.geometry.dispose();
    this.rightTrack.material.dispose();
  }
}
