import * as THREE from 'three';

interface RibbonSample {
  left: THREE.Vector3;
  right: THREE.Vector3;
  r: number;
  g: number;
  b: number;
  a: number;
  life: number;
  maxLife: number;
}

interface RibbonTrack {
  mesh: THREE.Mesh;
  geometry: THREE.BufferGeometry;
  material: THREE.MeshBasicMaterial;
  positions: Float32Array;
  colors: Float32Array;
  /** Preallocated ring buffer of sample records (zero GC allocations during play). */
  ring: RibbonSample[];
  head: number;
  count: number;
  isAdditive: boolean;
}

const MAX_RIBBON_POINTS = 44;

/**
 * Zero-allocation dynamic 3D rear-wheel tire skid & HDR boost/drift energy ribbon renderer.
 * Uses 4-component RGBA vertex colors so trails fade smoothly to alpha = 0 (never black!),
 * with separate meshes/materials for dark rubber skid marks (normal alpha blending) vs.
 * glowing drift & boost ribbons (additive blending with 3 drift-tier colors:
 * electric blue -> fiery orange -> rainbow gold).
 * Supports twin wheels (karts 3..20) and single centered tracks (Unicycle 1 & Tandem Bike 2).
 */
export class TireTrailRenderer {
  public readonly group = new THREE.Group();

  // Normal-blended dark rubber skid marks
  private readonly skidLeft: RibbonTrack;
  private readonly skidRight: RibbonTrack;
  // Additive-blended glowing HDR drift & boost energy ribbons
  private readonly glowLeft: RibbonTrack;
  private readonly glowRight: RibbonTrack;

  private sampleAccum = 0;
  private continuousDriftTime = 0;
  private elapsedTime = 0;

  private readonly tempSkidColor = new THREE.Color(0.11, 0.13, 0.17);
  private readonly tempGlowColor = new THREE.Color();
  private readonly tempLeftCenter = new THREE.Vector3();
  private readonly tempRightCenter = new THREE.Vector3();
  private readonly tempLeftEdgeA = new THREE.Vector3();
  private readonly tempLeftEdgeB = new THREE.Vector3();
  private readonly tempRightEdgeA = new THREE.Vector3();
  private readonly tempRightEdgeB = new THREE.Vector3();

  constructor() {
    this.group.userData.skipAO = true;
    this.group.userData.skipReflection = true;

    this.skidLeft = this.createRibbonTrack(false);
    this.skidRight = this.createRibbonTrack(false);
    this.glowLeft = this.createRibbonTrack(true);
    this.glowRight = this.createRibbonTrack(true);

    this.group.add(
      this.skidLeft.mesh,
      this.skidRight.mesh,
      this.glowLeft.mesh,
      this.glowRight.mesh
    );
  }

  private createRibbonTrack(isAdditive: boolean): RibbonTrack {
    const vertCount = MAX_RIBBON_POINTS * 2;
    const positions = new Float32Array(vertCount * 3);
    // 4-component RGBA vertex color buffer so trails fade cleanly to transparent (alpha = 0)!
    const colors = new Float32Array(vertCount * 4);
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
    const colAttr = new THREE.BufferAttribute(colors, 4);
    colAttr.setUsage(THREE.DynamicDrawUsage);

    geometry.setAttribute('position', posAttr);
    geometry.setAttribute('color', colAttr);
    geometry.setIndex(indices);
    geometry.setDrawRange(0, 0);

    const material = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 1.0,
      blending: isAdditive ? THREE.AdditiveBlending : THREE.NormalBlending,
      toneMapped: !isAdditive,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: isAdditive ? -3 : -2,
      polygonOffsetUnits: isAdditive ? -3 : -2,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = isAdditive ? 3 : 2;
    mesh.userData.skipAO = true;
    mesh.userData.skipReflection = true;

    const ring: RibbonSample[] = new Array(MAX_RIBBON_POINTS);
    for (let i = 0; i < MAX_RIBBON_POINTS; i++) {
      ring[i] = {
        left: new THREE.Vector3(),
        right: new THREE.Vector3(),
        r: 1,
        g: 1,
        b: 1,
        a: 0,
        life: 0,
        maxLife: 1,
      };
    }

    return {
      mesh,
      geometry,
      material,
      positions,
      colors,
      ring,
      head: 0,
      count: 0,
      isAdditive,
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
    accentHex: string,
    driftTier?: 0 | 1 | 2 | 3
  ): void {
    const safeDt = Math.min(Math.max(dt, 0.001), 0.06);
    this.elapsedTime += safeDt;

    if (isGrounded && isDrifting) {
      this.continuousDriftTime += safeDt;
    } else {
      this.continuousDriftTime = 0;
    }

    // Age existing trail samples
    this.ageTrack(this.skidLeft, safeDt);
    this.ageTrack(this.skidRight, safeDt);
    this.ageTrack(this.glowLeft, safeDt);
    this.ageTrack(this.glowRight, safeDt);

    const shouldEmit = isGrounded && (isBoosting || isDrifting);
    if (shouldEmit) {
      this.sampleAccum += safeDt;
      if (this.sampleAccum >= 0.026) {
        this.sampleAccum = 0;

        const rearOffset = -0.88;
        const skidLift = 0.042;
        const glowLift = 0.056;
        const singleTrack = trackHalfWidth <= 0.05;

        // 1. Dark rubber skid marks (normal alpha blending) when drifting
        if (isDrifting) {
          const halfSkid = 0.145;
          const skidLife = 0.95;
          const skidAlpha = 0.56;
          this.emitPair(
            this.skidLeft,
            this.skidRight,
            kartPos,
            rightVec,
            upVec,
            fwdVec,
            rearOffset,
            skidLift,
            trackHalfWidth,
            halfSkid,
            singleTrack,
            this.tempSkidColor,
            skidAlpha,
            skidLife
          );
        }

        // 2. Glowing HDR energy ribbons (additive blending, fading to alpha = 0, never black!)
        // Resolve effective drift tier (explicit tier or auto-escalated by continuous drift duration)
        let resolvedTier: 0 | 1 | 2 | 3 = driftTier ?? 0;
        if (isDrifting && resolvedTier === 0) {
          if (this.continuousDriftTime >= 1.92) resolvedTier = 3;
          else if (this.continuousDriftTime >= 1.24) resolvedTier = 2;
          else if (this.continuousDriftTime >= 0.35) resolvedTier = 1;
        }

        if (isBoosting || resolvedTier >= 1) {
          let halfGlow = 0.24;
          let glowLife = 0.65;
          let glowAlpha = 0.90;

          if (isBoosting) {
            this.tempGlowColor.set(accentHex).multiplyScalar(1.65);
            halfGlow = 0.25;
            glowLife = 0.64;
            glowAlpha = 0.92;
          } else if (resolvedTier === 3) {
            // Tier 3: Rainbow Gold prismatic shimmer!
            const rainbowHue = (this.elapsedTime * 1.45) % 1.0;
            this.tempGlowColor.setHSL(rainbowHue, 0.95, 0.62);
            // Warm golden core lift
            this.tempGlowColor.r = THREE.MathUtils.lerp(this.tempGlowColor.r, 1.0, 0.35);
            this.tempGlowColor.g = THREE.MathUtils.lerp(this.tempGlowColor.g, 0.86, 0.35);
            this.tempGlowColor.multiplyScalar(1.85);
            halfGlow = 0.23;
            glowLife = 0.56;
            glowAlpha = 0.92;
          } else if (resolvedTier === 2) {
            // Tier 2: Fiery Orange
            this.tempGlowColor.set('#FF9100').multiplyScalar(1.68);
            halfGlow = 0.19;
            glowLife = 0.50;
            glowAlpha = 0.86;
          } else {
            // Tier 1: Electric Blue
            this.tempGlowColor.set('#00E5FF').multiplyScalar(1.52);
            halfGlow = 0.15;
            glowLife = 0.44;
            glowAlpha = 0.78;
          }

          this.emitPair(
            this.glowLeft,
            this.glowRight,
            kartPos,
            rightVec,
            upVec,
            fwdVec,
            rearOffset,
            glowLift,
            trackHalfWidth,
            halfGlow,
            singleTrack,
            this.tempGlowColor,
            glowAlpha,
            glowLife
          );
        }
      }
    } else {
      this.sampleAccum = 0.026;
    }

    this.flushTrack(this.skidLeft);
    this.flushTrack(this.skidRight);
    this.flushTrack(this.glowLeft);
    this.flushTrack(this.glowRight);
  }

  private emitPair(
    leftTrack: RibbonTrack,
    rightTrack: RibbonTrack,
    kartPos: THREE.Vector3,
    rightVec: THREE.Vector3,
    upVec: THREE.Vector3,
    fwdVec: THREE.Vector3,
    rearOffset: number,
    lift: number,
    trackHalfWidth: number,
    halfRibbon: number,
    singleTrack: boolean,
    color: THREE.Color,
    alpha: number,
    maxLife: number
  ): void {
    if (singleTrack) {
      this.tempLeftCenter
        .copy(kartPos)
        .addScaledVector(fwdVec, rearOffset)
        .addScaledVector(upVec, lift);
      this.tempLeftEdgeA.copy(this.tempLeftCenter).addScaledVector(rightVec, -halfRibbon);
      this.tempLeftEdgeB.copy(this.tempLeftCenter).addScaledVector(rightVec, halfRibbon);
      this.pushSample(leftTrack, this.tempLeftEdgeA, this.tempLeftEdgeB, color, alpha, maxLife);
      return;
    }

    // Left rear wheel
    this.tempLeftCenter
      .copy(kartPos)
      .addScaledVector(fwdVec, rearOffset)
      .addScaledVector(rightVec, -trackHalfWidth)
      .addScaledVector(upVec, lift);
    this.tempLeftEdgeA.copy(this.tempLeftCenter).addScaledVector(rightVec, -halfRibbon);
    this.tempLeftEdgeB.copy(this.tempLeftCenter).addScaledVector(rightVec, halfRibbon);
    this.pushSample(leftTrack, this.tempLeftEdgeA, this.tempLeftEdgeB, color, alpha, maxLife);

    // Right rear wheel
    this.tempRightCenter
      .copy(kartPos)
      .addScaledVector(fwdVec, rearOffset)
      .addScaledVector(rightVec, trackHalfWidth)
      .addScaledVector(upVec, lift);
    this.tempRightEdgeA.copy(this.tempRightCenter).addScaledVector(rightVec, -halfRibbon);
    this.tempRightEdgeB.copy(this.tempRightCenter).addScaledVector(rightVec, halfRibbon);
    this.pushSample(rightTrack, this.tempRightEdgeA, this.tempRightEdgeB, color, alpha, maxLife);
  }

  private ageTrack(track: RibbonTrack, dt: number): void {
    if (track.count === 0) return;

    // Decrement life on all active samples
    for (let i = 0; i < track.count; i++) {
      const idx = (track.head + i) % MAX_RIBBON_POINTS;
      track.ring[idx].life -= dt;
    }

    // Drop expired oldest samples from head in O(1) each
    while (track.count > 0 && track.ring[track.head].life <= 0) {
      track.head = (track.head + 1) % MAX_RIBBON_POINTS;
      track.count--;
    }
  }

  private pushSample(
    track: RibbonTrack,
    leftEdge: THREE.Vector3,
    rightEdge: THREE.Vector3,
    color: THREE.Color,
    alpha: number,
    maxLife: number
  ): void {
    // Avoid degenerate zero-distance segments
    if (track.count > 0) {
      const prevIdx = (track.head + track.count - 1) % MAX_RIBBON_POINTS;
      if (track.ring[prevIdx].left.distanceToSquared(leftEdge) < 0.04) {
        return;
      }
    }

    let writeIdx: number;
    if (track.count >= MAX_RIBBON_POINTS) {
      // Overwrite oldest slot and advance head
      writeIdx = track.head;
      track.head = (track.head + 1) % MAX_RIBBON_POINTS;
    } else {
      writeIdx = (track.head + track.count) % MAX_RIBBON_POINTS;
      track.count++;
    }

    const slot = track.ring[writeIdx];
    slot.left.copy(leftEdge);
    slot.right.copy(rightEdge);
    slot.r = color.r;
    slot.g = color.g;
    slot.b = color.b;
    slot.a = alpha;
    slot.life = maxLife;
    slot.maxLife = maxLife;
  }

  private flushTrack(track: RibbonTrack): void {
    const count = track.count;
    if (count < 2) {
      track.geometry.setDrawRange(0, 0);
      return;
    }

    const pos = track.positions;
    const col = track.colors;

    for (let i = 0; i < count; i++) {
      const pt = track.ring[(track.head + i) % MAX_RIBBON_POINTS];
      const lifeRatio = THREE.MathUtils.clamp(pt.life / pt.maxLife, 0, 1);
      // Smooth tail fade + head ease so the oldest vertex always reaches exact alpha = 0
      const endFade = i === 0 ? 0 : i === 1 ? lifeRatio * 0.55 : lifeRatio;
      const alphaFade = endFade * endFade;
      const taper = lifeRatio < 0.25 ? lifeRatio / 0.25 : 1;

      const midX = (pt.left.x + pt.right.x) * 0.5;
      const midY = (pt.left.y + pt.right.y) * 0.5;
      const midZ = (pt.left.z + pt.right.z) * 0.5;

      const lx = THREE.MathUtils.lerp(midX, pt.left.x, taper);
      const ly = THREE.MathUtils.lerp(midY, pt.left.y, taper);
      const lz = THREE.MathUtils.lerp(midZ, pt.left.z, taper);

      const rx = THREE.MathUtils.lerp(midX, pt.right.x, taper);
      const ry = THREE.MathUtils.lerp(midY, pt.right.y, taper);
      const rz = THREE.MathUtils.lerp(midZ, pt.right.z, taper);

      const pi = i * 6;
      pos[pi] = lx;
      pos[pi + 1] = ly;
      pos[pi + 2] = lz;
      pos[pi + 3] = rx;
      pos[pi + 4] = ry;
      pos[pi + 5] = rz;

      // Keep true RGB chroma intact and fade ONLY alpha (and energy for additive), never turning dark/black!
      const ci = i * 8;
      const outA = pt.a * alphaFade;
      const rgbScale = track.isAdditive ? Math.sqrt(alphaFade) : 1.0;
      const cr = pt.r * rgbScale;
      const cg = pt.g * rgbScale;
      const cb = pt.b * rgbScale;

      col[ci] = cr;
      col[ci + 1] = cg;
      col[ci + 2] = cb;
      col[ci + 3] = outA;
      col[ci + 4] = cr;
      col[ci + 5] = cg;
      col[ci + 6] = cb;
      col[ci + 7] = outA;
    }

    (track.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (track.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    track.geometry.setDrawRange(0, (count - 1) * 6);
  }

  public clear(): void {
    this.clearTrack(this.skidLeft);
    this.clearTrack(this.skidRight);
    this.clearTrack(this.glowLeft);
    this.clearTrack(this.glowRight);
    this.sampleAccum = 0;
    this.continuousDriftTime = 0;
  }

  private clearTrack(track: RibbonTrack): void {
    track.head = 0;
    track.count = 0;
    track.geometry.setDrawRange(0, 0);
  }

  public dispose(): void {
    this.skidLeft.geometry.dispose();
    this.skidLeft.material.dispose();
    this.skidRight.geometry.dispose();
    this.skidRight.material.dispose();
    this.glowLeft.geometry.dispose();
    this.glowLeft.material.dispose();
    this.glowRight.geometry.dispose();
    this.glowRight.material.dispose();
  }
}
