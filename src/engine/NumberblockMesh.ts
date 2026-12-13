import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { NUMBERBLOCK_SPECS } from '../data/numberblocks';
import { isSoftwareGpuDetected } from '../platform/capabilities';
import { BlockOffset, NumberblockId, NumberblockLayoutOverride } from '../types/game';
import {
  createBorderedBlockTexture,
  createDiceFaceTexture,
  createNumberBadgeTexture,
  createNumberlingSprite,
} from '../utils/textures';

export type NumberblockAnimState =
  | 'idle'
  | 'racing'
  | 'celebrate'
  | 'sneeze'
  | 'bump'
  | 'drift'
  | 'airborne'
  | 'boost'
  | 'walk'
  | 'wave'
  | 'hop'
  | 'happy';

let cachedBlockSeamAoTexture: THREE.CanvasTexture | null = null;

/**
 * 128x128 procedural block-seam ambient occlusion map:
 * pure #FFFFFF center fading smoothly over a 9px border to #A8A8A8,
 * explicitly pinned to UV channel 0 for Three r170 RoundedBoxGeometry.
 */
function getBlockSeamAoTexture(): THREE.CanvasTexture {
  if (cachedBlockSeamAoTexture) {
    return cachedBlockSeamAoTexture;
  }

  const size = 128;
  const border = 9;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Base edge AO color (#A8A8A8)
    ctx.fillStyle = '#A8A8A8';
    ctx.fillRect(0, 0, size, size);

    // Smoothly step inward across the 9px border from #A8A8A8 (168) to #FFFFFF (255)
    for (let i = 0; i <= border; i++) {
      const t = i / border;
      const smooth = t * t * (3 - 2 * t);
      const val = Math.round(168 + (255 - 168) * smooth);
      ctx.fillStyle = `rgb(${val},${val},${val})`;
      const inset = i;
      const extent = size - i * 2;
      if (extent > 0) {
        const cornerR = Math.max(2, 10 - i * 0.6);
        ctx.beginPath();
        ctx.roundRect(inset, inset, extent, extent, cornerR);
        ctx.fill();
      }
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(border, border, size - border * 2, size - border * 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.channel = 0;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  cachedBlockSeamAoTexture = tex;
  return tex;
}

/**
 * Injects a subtle Pixar studio Fresnel rim + warm ground bounce highlight into
 * MeshPhysicalMaterial at `#include <dithering_fragment>`, strictly capped below
 * the HDR bloom threshold (1.28) so silhouettes pop cleanly without glowing white.
 */
export function applyPixarRimShader(mat: THREE.MeshPhysicalMaterial): void {
  mat.customProgramCacheKey = () => 'nb-pixar-rim-v1';
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `
      #include <dithering_fragment>
      {
        vec3 nbViewDir = normalize(vViewPosition);
        vec3 nbN = normalize(normal);
        float nbFresnel = pow(1.0 - clamp(abs(dot(nbN, nbViewDir)), 0.0, 1.0), 3.0);
        gl_FragColor.rgb += vec3(1.0, 0.97, 0.88) * nbFresnel * 0.24;
      }
      `
    );
  };
  mat.needsUpdate = true;
}

function makeToyMaterial(
  params: THREE.MeshPhysicalMaterialParameters,
  usePhysical: boolean
): THREE.MeshStandardMaterial {
  if (usePhysical) {
    return new THREE.MeshPhysicalMaterial(params);
  }
  const {
    clearcoat: _c,
    clearcoatRoughness: _cr,
    sheen: _s,
    sheenRoughness: _sr,
    sheenColor: _sc,
    ior: _ior,
    reflectivity: _ref,
    iridescence: _ir,
    iridescenceIOR: _irIor,
    transmission: _tr,
    thickness: _th,
    ...stdParams
  } = params;
  return new THREE.MeshStandardMaterial(stdParams);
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

function createStarFrameShape(
  outerRadius: number,
  innerRadius: number,
  holeRadius: number
): THREE.Shape {
  const shape = createStarShape(outerRadius, innerRadius, 5);
  const hole = new THREE.Path();
  hole.absarc(0, 0, holeRadius, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  return shape;
}

function createDominoMaskShape(width: number, height: number): THREE.Shape {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw + 0.04, hh);
  shape.quadraticCurveTo(0, hh * 0.65, hw - 0.04, hh);
  shape.quadraticCurveTo(hw + 0.05, 0, hw - 0.04, -hh);
  shape.quadraticCurveTo(0, -hh * 0.52, -hw + 0.04, -hh);
  shape.quadraticCurveTo(-hw - 0.05, 0, -hw + 0.04, hh);
  shape.closePath();
  return shape;
}

export class NumberblockRig {
  public readonly group: THREE.Group;
  public readonly id: NumberblockId;
  public readonly blockMeshes: THREE.Mesh[] = [];
  public numberling: THREE.Sprite;
  public totalHeight: number;

  public get root(): THREE.Group {
    return this.group;
  }

  private readonly baseBlockSize: number;
  private blockSize: number;
  private currentLayoutOverride?: NumberblockLayoutOverride;
  private readonly bodyGroup: THREE.Group;
  private faceGroup: THREE.Group;
  private readonly eyeGroups: THREE.Group[] = [];
  private readonly eyelids: THREE.Mesh[] = [];
  private readonly eyebrows: Array<{
    mesh: THREE.Mesh;
    side: number;
    baseY: number;
    baseRotZ: number;
  }> = [];
  private mouthGroup: THREE.Group | null = null;
  private smileMesh: THREE.Mesh | null = null;
  private oMouthMesh: THREE.Mesh | null = null;
  private tongueMesh: THREE.Mesh | null = null;
  private readonly pupilEntries: Array<{ mesh: THREE.Mesh; baseX: number }> = [];
  private smoothedSteerLook = 0;
  private targetLookYaw = 0;
  private currentLookYaw = 0;
  private leftArm: THREE.Group;
  private rightArm: THREE.Group;
  private leftLegGroup: THREE.Group;
  private rightLegGroup: THREE.Group;
  private readonly tentacles: Array<{ pivot: THREE.Group; side: number; index: number }> = [];
  private readonly rocketFlames: THREE.Mesh[] = [];
  private readonly speedBoltWings: THREE.Group[] = [];
  private baseNumberlingY: number;
  private readonly phaseOffset: number;
  private readonly disposableTextures: THREE.Texture[] = [];
  private readonly blockBaseColors: number[] = [];
  private highlightedIndex: number | null = null;
  private readonly detailLevel: 'hero' | 'grid';
  private static readonly rearBadgeTexCache = new Map<string, THREE.CanvasTexture>();

  private usePhysical(): boolean {
    return this.detailLevel === 'hero' && !isSoftwareGpuDetected();
  }

  private toyMat(params: THREE.MeshPhysicalMaterialParameters): THREE.MeshStandardMaterial {
    return makeToyMaterial(params, this.usePhysical());
  }

  constructor(
    id: NumberblockId,
    blockSize = 0.56,
    layoutOverride?: NumberblockLayoutOverride,
    detailLevel: 'hero' | 'grid' = 'hero'
  ) {
    this.id = id;
    this.baseBlockSize = blockSize;
    this.blockSize = blockSize;
    this.phaseOffset = id * 0.93;
    this.detailLevel = detailLevel;

    this.group = new THREE.Group();
    this.group.name = `numberblock-${id}`;

    this.bodyGroup = new THREE.Group();
    this.group.add(this.bodyGroup);

    this.faceGroup = new THREE.Group();
    this.leftArm = new THREE.Group();
    this.rightArm = new THREE.Group();
    this.leftLegGroup = new THREE.Group();
    this.rightLegGroup = new THREE.Group();
    this.totalHeight = blockSize;
    this.baseNumberlingY = blockSize;

    const spec = NUMBERBLOCK_SPECS[id];
    this.numberling = createNumberlingSprite(id, spec.primaryColor);
    this.numberling.userData.skipAO = true;
    this.group.add(this.numberling);

    this.currentLayoutOverride = this.normalizeLayoutOverride(layoutOverride);
    this.rebuildStructure(this.currentLayoutOverride);
  }

  private normalizeLayoutOverride(
    override?: NumberblockLayoutOverride
  ): NumberblockLayoutOverride | undefined {
    if (
      override &&
      Number.isFinite(override.cols) &&
      Number.isFinite(override.rows) &&
      override.cols > 0 &&
      override.rows > 0 &&
      Math.round(override.cols) * Math.round(override.rows) === this.id
    ) {
      return {
        cols: Math.round(override.cols),
        rows: Math.round(override.rows),
      };
    }
    return undefined;
  }

  public setLayoutOverride(override?: NumberblockLayoutOverride): void {
    const normalized = this.normalizeLayoutOverride(override);
    const same =
      (!this.currentLayoutOverride && !normalized) ||
      (this.currentLayoutOverride &&
        normalized &&
        this.currentLayoutOverride.cols === normalized.cols &&
        this.currentLayoutOverride.rows === normalized.rows);
    if (same) return;

    this.currentLayoutOverride = normalized;
    this.disposeBodyContents();
    this.rebuildStructure(normalized);
  }

  public setLookTargetYaw(relYawRad: number): void {
    const safe = Number.isFinite(relYawRad) ? relYawRad : 0;
    this.targetLookYaw = THREE.MathUtils.clamp(safe, -0.55, 0.55);
  }

  private resolveBlocksForLayout(override?: NumberblockLayoutOverride): BlockOffset[] {
    const spec = NUMBERBLOCK_SPECS[this.id];
    if (!override) {
      return spec.blocks;
    }

    const { cols, rows } = override;
    const arrayBlocks: BlockOffset[] = [];
    const halfCols = (cols - 1) * 0.5;
    let idx = 0;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const template = spec.blocks[idx] ?? spec.blocks[spec.blocks.length - 1];
        arrayBlocks.push({
          x: c - halfCols,
          y: r,
          z: 0,
          color: template ? template.color : spec.primaryColor,
          borderColor: template?.borderColor,
          hasDiceDots: template?.hasDiceDots,
        });
        idx++;
      }
    }
    return arrayBlocks;
  }

  private rebuildStructure(override?: NumberblockLayoutOverride): void {
    const spec = NUMBERBLOCK_SPECS[this.id];
    const blocks = this.resolveBlocksForLayout(override);

    if (override && (override.cols >= 5 || override.rows >= 6)) {
      this.blockSize = Math.min(this.baseBlockSize, 0.38);
    } else {
      this.blockSize = this.baseBlockSize;
    }
    const blockSize = this.blockSize;

    const minX = blocks.length > 0 ? Math.min(...blocks.map((b) => b.x)) : 0;
    const maxX = blocks.length > 0 ? Math.max(...blocks.map((b) => b.x)) : 0;
    const minY = blocks.length > 0 ? Math.min(...blocks.map((b) => b.y)) : 0;
    const maxY = blocks.length > 0 ? Math.max(...blocks.map((b) => b.y)) : Math.max(0, spec.rows - 1);
    const centerOffsetX = (minX + maxX) * 0.5;
    const overallSpanCols = Math.max(1, Math.round(maxX - minX + 1));
    const overallFrontZ = blocks.length > 0 ? Math.max(...blocks.map((b) => b.z)) : 0;
    const overallBackZ = blocks.length > 0 ? Math.min(...blocks.map((b) => b.z)) : 0;
    const rowCount = Math.max(1, Math.round(maxY - minY + 1));

    this.totalHeight = rowCount * blockSize;

    const aoTex = getBlockSeamAoTexture();

    // Build glossy toy-plastic blocks with seam AO + Pixar studio Fresnel rim
    const cubeExtent = blockSize * 0.96;
    const cubeRadius = blockSize * 0.14;
    const bevelSegments = this.detailLevel === 'grid' ? 1 : 2;
    const usePhysical = this.detailLevel === 'hero' && !isSoftwareGpuDetected();
    const blockGeo = new RoundedBoxGeometry(
      cubeExtent,
      cubeExtent,
      cubeExtent,
      bevelSegments,
      cubeRadius
    );

    for (const block of blocks) {
      let materialOrArray: THREE.Material | THREE.Material[];

      if (block.hasDiceDots !== undefined) {
        const diceTex = createDiceFaceTexture(block.hasDiceDots, block.color);
        this.disposableTextures.push(diceTex);

        let sideMat: THREE.Material;
        let faceMat: THREE.Material;
        if (usePhysical) {
          const sidePhys = new THREE.MeshPhysicalMaterial({
            color: block.color,
            aoMap: aoTex,
            aoMapIntensity: 0.55,
            clearcoat: 0.55,
            clearcoatRoughness: 0.18,
            roughness: 0.25,
            metalness: 0.04,
          });
          applyPixarRimShader(sidePhys);

          const facePhys = new THREE.MeshPhysicalMaterial({
            color: '#ffffff',
            map: diceTex,
            aoMap: aoTex,
            aoMapIntensity: 0.55,
            clearcoat: 0.55,
            clearcoatRoughness: 0.18,
            roughness: 0.25,
            metalness: 0.04,
          });
          applyPixarRimShader(facePhys);

          sideMat = sidePhys;
          faceMat = facePhys;
        } else {
          sideMat = new THREE.MeshStandardMaterial({
            color: block.color,
            aoMap: aoTex,
            aoMapIntensity: 0.55,
            roughness: 0.25,
            metalness: 0.04,
          });
          faceMat = new THREE.MeshStandardMaterial({
            color: '#ffffff',
            map: diceTex,
            aoMap: aoTex,
            aoMapIntensity: 0.55,
            roughness: 0.25,
            metalness: 0.04,
          });
        }

        // RoundedBoxGeometry material groups: 0:+X, 1:-X, 2:+Y, 3:-Y, 4:+Z (front), 5:-Z (back)
        materialOrArray = [
          sideMat,
          sideMat,
          sideMat,
          sideMat,
          faceMat,
          faceMat,
        ];
      } else if (block.borderColor) {
        const borderTex = createBorderedBlockTexture(block.color, block.borderColor);
        this.disposableTextures.push(borderTex);
        if (usePhysical) {
          const mat = new THREE.MeshPhysicalMaterial({
            color: '#ffffff',
            map: borderTex,
            aoMap: aoTex,
            aoMapIntensity: 0.55,
            clearcoat: 0.55,
            clearcoatRoughness: 0.18,
            roughness: 0.25,
            metalness: 0.04,
          });
          applyPixarRimShader(mat);
          materialOrArray = mat;
        } else {
          materialOrArray = new THREE.MeshStandardMaterial({
            color: '#ffffff',
            map: borderTex,
            aoMap: aoTex,
            aoMapIntensity: 0.55,
            roughness: 0.25,
            metalness: 0.04,
          });
        }
      } else {
        if (usePhysical) {
          const mat = new THREE.MeshPhysicalMaterial({
            color: block.color,
            aoMap: aoTex,
            aoMapIntensity: 0.55,
            clearcoat: 0.55,
            clearcoatRoughness: 0.18,
            roughness: 0.25,
            metalness: 0.04,
          });
          applyPixarRimShader(mat);
          materialOrArray = mat;
        } else {
          materialOrArray = new THREE.MeshStandardMaterial({
            color: block.color,
            aoMap: aoTex,
            aoMapIntensity: 0.55,
            roughness: 0.25,
            metalness: 0.04,
          });
        }
      }

      const mesh = new THREE.Mesh(blockGeo, materialOrArray);
      mesh.position.set(
        (block.x - centerOffsetX) * blockSize,
        (block.y - minY + 0.5) * blockSize,
        block.z * blockSize
      );
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.bodyGroup.add(mesh);
      this.blockMeshes.push(mesh);
      this.blockBaseColors.push(new THREE.Color(block.color).getHex());
    }

    // Top-row geometry metrics so eyes, smile & hats sit cleanly even on 3-wide, 4-wide, or stepped shapes
    const topBlocks = blocks.filter((b) => Math.abs(b.y - maxY) < 0.01);
    const minTopX =
      topBlocks.length > 0 ? Math.min(...topBlocks.map((b) => b.x - centerOffsetX)) : 0;
    const maxTopX =
      topBlocks.length > 0 ? Math.max(...topBlocks.map((b) => b.x - centerOffsetX)) : 0;
    const topCenterX = (minTopX + maxTopX) * 0.5;
    const topSpanCols = Math.max(1, Math.round(maxTopX - minTopX + 1));
    const topFrontZ = topBlocks.length > 0 ? Math.max(...topBlocks.map((b) => b.z)) : 0;
    const topBackZ = topBlocks.length > 0 ? Math.min(...topBlocks.map((b) => b.z)) : 0;

    // Face position on upper front block(s)
    const faceX = topCenterX * blockSize;
    const faceZ = (topFrontZ + 0.485) * blockSize;
    const faceY =
      rowCount === 1
        ? blockSize * 0.5
        : rowCount === 2
          ? blockSize * 1.46
          : topSpanCols === 1 && rowCount >= 4
            ? (maxY - minY + 0.48) * blockSize
            : (maxY - minY + 0.38) * blockSize;

    this.faceGroup = new THREE.Group();
    this.faceGroup.position.set(faceX, faceY, faceZ);
    this.bodyGroup.add(this.faceGroup);

    this.buildFace(spec.id, topSpanCols, spec.primaryColor);
    this.buildAccessory(
      spec.id,
      spec.accessory,
      topSpanCols,
      overallSpanCols,
      topCenterX * blockSize,
      faceY,
      faceZ,
      (overallFrontZ + 0.485) * blockSize
    );
    this.buildBackDetails(
      spec.id,
      spec.primaryColor,
      spec.accentColor,
      topCenterX * blockSize,
      (maxY - minY + 0.5) * blockSize,
      (topBackZ - 0.49) * blockSize,
      topSpanCols,
      overallSpanCols,
      rowCount,
      (overallBackZ - 0.49) * blockSize
    );

    // Stubby toy-plastic arms
    const { leftArm, rightArm } = this.buildArms(spec.id, overallSpanCols, spec.primaryColor);
    this.leftArm = leftArm;
    this.rightArm = rightArm;

    // Articulated compact pedalling legs & boots tucked cleanly beneath the base
    const { leftLegGroup, rightLegGroup } = this.buildLegs(spec.id, overallSpanCols, spec.primaryColor);
    this.leftLegGroup = leftLegGroup;
    this.rightLegGroup = rightLegGroup;

    // Floating Numberling sprite above head (and above tall hats)
    let hatHeadroom = blockSize * 0.55;
    if (spec.accessory === 'top-hat') hatHeadroom = blockSize * 1.15;
    else if (
      spec.accessory === 'jester-hat' ||
      spec.accessory === 'big-square' ||
      spec.accessory === 'crazy-shapes'
    ) {
      hatHeadroom = blockSize * 0.98;
    } else if (
      spec.accessory === 'rainbow' ||
      spec.accessory === 'skater-helmet' ||
      spec.accessory === 'painter-beret' ||
      spec.accessory === 'soccer-fan'
    ) {
      hatHeadroom = blockSize * 0.85;
    }

    this.baseNumberlingY = this.totalHeight + hatHeadroom;
    this.numberling.position.set(topCenterX * blockSize, this.baseNumberlingY, 0);
    const numScale = Math.max(0.56, Math.min(0.88, blockSize * (this.id >= 10 ? 1.38 : 1.28)));
    this.numberling.scale.set(numScale, numScale, 1);

    if (this.highlightedIndex !== null) {
      const idx = this.highlightedIndex < this.blockMeshes.length ? this.highlightedIndex : null;
      this.highlightBlock(idx);
    }
  }

  private disposeBodyContents(): void {
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();

    this.bodyGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (obj.geometry && !disposedGeos.has(obj.geometry)) {
          obj.geometry.dispose();
          disposedGeos.add(obj.geometry);
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (mat && !disposedMats.has(mat)) {
            if (
              'map' in mat &&
              mat.map instanceof THREE.Texture &&
              !mat.map.userData?.sharedCached
            ) {
              mat.map.dispose();
            }
            mat.dispose();
            disposedMats.add(mat);
          }
        }
      }
    });

    for (const tex of this.disposableTextures) {
      tex.dispose();
    }
    this.disposableTextures.length = 0;

    this.bodyGroup.clear();
    this.blockMeshes.length = 0;
    this.blockBaseColors.length = 0;
    this.eyeGroups.length = 0;
    this.eyelids.length = 0;
    this.eyebrows.length = 0;
    this.mouthGroup = null;
    this.smileMesh = null;
    this.oMouthMesh = null;
    this.tongueMesh = null;
    this.pupilEntries.length = 0;
    this.tentacles.length = 0;
    this.rocketFlames.length = 0;
    this.speedBoltWings.length = 0;
  }

  private buildFace(id: NumberblockId, columns: number, primaryColor: string): void {
    const s = this.blockSize;
    const whiteMat = this.toyMat({
      color: '#FFFFFF',
      clearcoat: 0.7,
      roughness: 0.14,
    });
    const pupilMat = this.toyMat({
      color: '#1A1E29',
      clearcoat: 0.85,
      roughness: 0.1,
    });
    const shineMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
    const rimMat = new THREE.MeshStandardMaterial({
      color: id === 10 ? '#E53935' : '#1E2430',
      roughness: 0.4,
    });
    const lidColor = id === 10 ? '#E53935' : primaryColor;
    const lidMat = this.toyMat({
      color: lidColor,
      clearcoat: 0.45,
      roughness: 0.28,
    });

    if (id === 1) {
      // Adorable single centered eye for One
      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(0, s * 0.08, 0);

      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(s * 0.195, s * 0.022, 10, 28),
        rimMat
      );
      eyeGroup.add(rim);

      const eyeball = new THREE.Mesh(new THREE.SphereGeometry(s * 0.19, 20, 16), whiteMat);
      eyeball.scale.set(1, 1.04, 0.42);
      eyeGroup.add(eyeball);

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(s * 0.095, 16, 14), pupilMat);
      pupil.scale.set(1, 1, 0.45);
      pupil.position.set(0, -s * 0.01, s * 0.068);
      eyeGroup.add(pupil);
      this.pupilEntries.push({ mesh: pupil, baseX: 0 });

      const shine1 = new THREE.Mesh(new THREE.SphereGeometry(s * 0.032, 10, 10), shineMat);
      shine1.position.set(s * 0.038, s * 0.036, s * 0.1);
      eyeGroup.add(shine1);

      const shine2 = new THREE.Mesh(new THREE.SphereGeometry(s * 0.017, 8, 8), shineMat);
      shine2.position.set(-s * 0.028, -s * 0.03, s * 0.1);
      eyeGroup.add(shine2);

      const lid = new THREE.Mesh(
        new THREE.SphereGeometry(s * 0.2, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
        lidMat
      );
      lid.scale.set(1, 0.05, 0.5);
      lid.position.set(0, s * 0.02, s * 0.01);
      eyeGroup.add(lid);
      this.eyelids.push(lid);

      this.eyeGroups.push(eyeGroup);
      this.faceGroup.add(eyeGroup);
    } else {
      // Expressive pair of eyes for 2-20, scaling spread cleanly for 1-4 wide formations
      const eyeSpread =
        columns >= 4
          ? s * 0.42
          : columns === 3
            ? s * 0.34
            : columns === 2
              ? s * 0.25
              : s * 0.21;
      const eyeRadius = columns >= 3 ? s * 0.145 : s * 0.132;
      const eyeY = s * 0.095;

      for (const side of [-1, 1]) {
        const eyeGroup = new THREE.Group();
        eyeGroup.position.set(side * eyeSpread, eyeY, 0);

        const rim = new THREE.Mesh(
          new THREE.TorusGeometry(eyeRadius * 1.04, s * 0.017, 8, 22),
          rimMat
        );
        eyeGroup.add(rim);

        const eyeball = new THREE.Mesh(new THREE.SphereGeometry(eyeRadius, 18, 14), whiteMat);
        eyeball.scale.set(0.96, 1.08, 0.42);
        eyeGroup.add(eyeball);

        const pupilBaseX = -side * s * 0.01;
        const pupil = new THREE.Mesh(
          new THREE.SphereGeometry(eyeRadius * 0.52, 14, 12),
          pupilMat
        );
        pupil.scale.set(1, 1, 0.45);
        pupil.position.set(pupilBaseX, -s * 0.008, s * 0.048);
        eyeGroup.add(pupil);
        this.pupilEntries.push({ mesh: pupil, baseX: pupilBaseX });

        const shine1 = new THREE.Mesh(new THREE.SphereGeometry(s * 0.023, 8, 8), shineMat);
        shine1.position.set(s * 0.024, s * 0.028, s * 0.072);
        eyeGroup.add(shine1);

        const lid = new THREE.Mesh(
          new THREE.SphereGeometry(eyeRadius * 1.06, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
          lidMat
        );
        lid.scale.set(1, 0.05, 0.52);
        lid.position.set(0, s * 0.015, s * 0.008);
        eyeGroup.add(lid);
        this.eyelids.push(lid);

        this.eyeGroups.push(eyeGroup);
        this.faceGroup.add(eyeGroup);
      }
    }

    // Sculpted rounded 3D eyebrows (1 expressive arched brow on One, 2 brow bars on 2..20)
    const browColor =
      id === 4
        ? new THREE.Color('#1B5E20')
        : id === 6
          ? new THREE.Color('#4A148C')
          : id === 9
            ? new THREE.Color('#424242')
            : id === 10 || id === 1
              ? new THREE.Color('#9E1C1C')
              : new THREE.Color(primaryColor).lerp(new THREE.Color('#181C24'), 0.58);
    const browMat = this.toyMat({
      color: browColor,
      clearcoat: 0.42,
      roughness: 0.28,
    });

    if (id === 1) {
      const browGeo = new RoundedBoxGeometry(s * 0.28, s * 0.058, s * 0.055, 2, s * 0.015);
      const brow = new THREE.Mesh(browGeo, browMat);
      const baseY = s * 0.325;
      const baseRotZ = 0.04;
      brow.position.set(0, baseY, s * 0.036);
      brow.rotation.z = baseRotZ;
      this.faceGroup.add(brow);
      this.eyebrows.push({ mesh: brow, side: 0, baseY, baseRotZ });
    } else {
      const browSpread =
        columns >= 4
          ? s * 0.42
          : columns === 3
            ? s * 0.34
            : columns === 2
              ? s * 0.25
              : s * 0.21;
      const browW = id === 4 ? s * 0.26 : id === 9 ? s * 0.28 : s * 0.215;
      const browH = id === 4 ? s * 0.085 : id === 9 ? s * 0.095 : s * 0.058;
      const browY = id === 2 ? s * 0.295 : id === 9 ? s * 0.29 : s * 0.28;
      const browZ = id === 10 ? s * 0.048 : s * 0.038;
      const browGeo = new RoundedBoxGeometry(browW, browH, s * 0.055, 2, s * 0.014);

      for (const side of [-1, 1]) {
        const brow = new THREE.Mesh(browGeo, browMat);
        const baseRotZ = id === 4 ? -side * 0.08 : side * 0.12;
        brow.position.set(side * browSpread, browY, browZ);
        brow.rotation.z = baseRotZ;
        this.faceGroup.add(brow);
        this.eyebrows.push({ mesh: brow, side, baseY: browY, baseRotZ });
      }
    }

    // Animated Mouth Group (cheerful smile + cute tongue + surprised "O" mouth)
    const smileRadius =
      id === 1 ? s * 0.145 : columns >= 4 ? s * 0.21 : columns === 3 ? s * 0.18 : s * 0.155;
    const smileY = id === 1 ? -s * 0.12 : -s * 0.11;
    const mouthMat = new THREE.MeshStandardMaterial({ color: '#2B1B24', roughness: 0.35 });
    const tongueMat = new THREE.MeshStandardMaterial({ color: '#FF6B8B', roughness: 0.3 });

    const mouthGroup = new THREE.Group();
    mouthGroup.position.set(0, smileY, s * 0.018);

    const smile = new THREE.Mesh(
      new THREE.TorusGeometry(smileRadius, s * 0.024, 10, 24, Math.PI),
      mouthMat
    );
    smile.rotation.z = Math.PI;
    mouthGroup.add(smile);

    const tongue = new THREE.Mesh(new THREE.SphereGeometry(s * 0.042, 10, 10), tongueMat);
    tongue.scale.set(1.2, 0.65, 0.5);
    tongue.position.set(0, -smileRadius * 0.72, s * 0.007);
    mouthGroup.add(tongue);

    const oMouth = new THREE.Mesh(
      new THREE.TorusGeometry(s * 0.085, s * 0.024, 10, 22),
      mouthMat
    );
    oMouth.position.set(0, -s * 0.03, s * 0.006);
    const oInterior = new THREE.Mesh(new THREE.CircleGeometry(s * 0.075, 16), mouthMat);
    oInterior.position.set(0, 0, -s * 0.004);
    oMouth.add(oInterior);
    oMouth.visible = false;
    mouthGroup.add(oMouth);

    this.faceGroup.add(mouthGroup);
    this.mouthGroup = mouthGroup;
    this.smileMesh = smile;
    this.tongueMesh = tongue;
    this.oMouthMesh = oMouth;

    // Rosy cheeks
    const cheekColor = id === 1 || id === 8 ? '#FF8A80' : '#FF7EB6';
    const cheekMat = new THREE.MeshStandardMaterial({
      color: cheekColor,
      roughness: 0.45,
      transparent: true,
      opacity: 0.78,
    });
    const cheekSpread =
      columns >= 4 ? s * 0.6 : columns === 3 ? s * 0.48 : columns >= 2 ? s * 0.36 : s * 0.29;
    for (const side of [-1, 1]) {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(s * 0.052, 10, 10), cheekMat);
      cheek.scale.set(1.2, 0.8, 0.32);
      cheek.position.set(side * cheekSpread, -s * 0.13, s * 0.012);
      cheek.userData.skipAO = true;
      this.faceGroup.add(cheek);
    }
  }

  private createSoccerBallTexture(): THREE.CanvasTexture {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = '#1E2430';
      const cells = 4;
      const cell = size / cells;
      for (let r = 0; r < cells; r++) {
        for (let c = 0; c < cells; c++) {
          if ((r + c) % 2 === 0) {
            ctx.beginPath();
            ctx.arc((c + 0.5) * cell, (r + 0.5) * cell, cell * 0.36, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    this.disposableTextures.push(tex);
    return tex;
  }

  private buildAccessory(
    id: NumberblockId,
    accessory: string,
    headCols: number,
    torsoCols: number,
    headCenterX: number,
    faceY: number,
    faceZ: number,
    torsoFrontZ: number
  ): void {
    const s = this.blockSize;

    switch (accessory) {
      case 'glasses': {
        // Two's purple glasses frames bridging eyes
        const purpleMat = this.toyMat({
          color: '#8E24AA',
          clearcoat: 0.65,
          roughness: 0.2,
        });
        const spread = s * 0.21;
        const eyeY = s * 0.095;
        for (const side of [-1, 1]) {
          const ring = new THREE.Mesh(
            new THREE.TorusGeometry(s * 0.165, s * 0.025, 10, 24),
            purpleMat
          );
          ring.position.set(side * spread, eyeY, s * 0.04);
          this.faceGroup.add(ring);

          // Temple arm wrapping to side of head
          const temple = new THREE.Mesh(
            new THREE.BoxGeometry(s * 0.03, s * 0.03, s * 0.48),
            purpleMat
          );
          temple.position.set(side * (s * 0.48), eyeY + s * 0.02, -s * 0.22);
          this.faceGroup.add(temple);
        }
        const bridge = new THREE.Mesh(
          new THREE.CylinderGeometry(s * 0.02, s * 0.02, s * 0.13, 8),
          purpleMat
        );
        bridge.rotation.z = Math.PI / 2;
        bridge.position.set(0, eyeY + s * 0.02, s * 0.045);
        this.faceGroup.add(bridge);
        break;
      }

      case 'jester-hat': {
        // Three's iconic red 3-point jester crown hat + 3 red chest buttons
        const redMat = this.toyMat({
          color: '#E53935',
          clearcoat: 0.6,
          roughness: 0.22,
        });
        const goldBallMat = this.toyMat({
          color: '#FFEB3B',
          clearcoat: 0.65,
          roughness: 0.2,
        });

        const hatGroup = new THREE.Group();
        hatGroup.position.set(0, this.totalHeight - s * 0.02, 0);

        const headband = new THREE.Mesh(
          new THREE.CylinderGeometry(s * 0.36, s * 0.39, s * 0.14, 18),
          redMat
        );
        headband.position.y = s * 0.05;
        hatGroup.add(headband);

        const prongs: Array<{ angleZ: number; height: number }> = [
          { angleZ: 0.56, height: s * 0.42 },
          { angleZ: 0, height: s * 0.48 },
          { angleZ: -0.56, height: s * 0.42 },
        ];
        for (const p of prongs) {
          const pivot = new THREE.Group();
          pivot.rotation.z = p.angleZ;
          const cone = new THREE.Mesh(
            new THREE.ConeGeometry(s * 0.115, p.height, 14),
            redMat
          );
          cone.position.y = p.height * 0.5 + s * 0.06;
          cone.castShadow = true;
          pivot.add(cone);

          const tipBall = new THREE.Mesh(new THREE.SphereGeometry(s * 0.075, 12, 12), goldBallMat);
          tipBall.position.y = p.height + s * 0.06;
          pivot.add(tipBall);
          hatGroup.add(pivot);
        }
        this.bodyGroup.add(hatGroup);

        // 3 red chest buttons down the front
        for (let b = 0; b < 3; b++) {
          const btn = new THREE.Mesh(new THREE.CylinderGeometry(s * 0.068, s * 0.068, s * 0.04, 14), redMat);
          btn.rotation.x = Math.PI / 2;
          btn.position.set(0, (b + 0.5) * s - (b === 2 ? s * 0.32 : 0), faceZ + s * 0.01);
          if (b < 2) {
            this.bodyGroup.add(btn);
          } else {
            // Third button sits cleanly on lower part of middle/top transition
            btn.position.set(0, s * 1.88, faceZ + s * 0.01);
            this.bodyGroup.add(btn);
          }
        }
        break;
      }

      case 'square-brows': {
        // Four's animated square eyebrows are built and registered in buildFace()
        break;
      }

      case 'star-eye': {
        // Five's bright red 5-point star patch around right eye (viewer's left = -X, or character's right = -X)
        const starShape = createStarShape(s * 0.26, s * 0.115, 5);
        const starGeo = new THREE.ExtrudeGeometry(starShape, {
          depth: s * 0.028,
          bevelEnabled: true,
          bevelThickness: s * 0.008,
          bevelSize: s * 0.008,
          bevelSegments: 2,
        });
        const starMat = this.toyMat({
          color: '#E53935',
          clearcoat: 0.55,
          roughness: 0.22,
        });
        const starPatch = new THREE.Mesh(starGeo, starMat);
        // Character's right eye is at -X from viewer's perspective when facing +Z
        starPatch.position.set(-s * 0.21, s * 0.095, s * 0.004);
        this.faceGroup.add(starPatch);
        break;
      }

      case 'dice': {
        // Six's animated eyebrows are built and registered in buildFace()
        break;
      }

      case 'rainbow': {
        // Seven's gold lucky star on top of the violet top block
        const starShape = createStarShape(s * 0.26, s * 0.11, 5);
        const starGeo = new THREE.ExtrudeGeometry(starShape, {
          depth: s * 0.08,
          bevelEnabled: true,
          bevelThickness: s * 0.015,
          bevelSize: s * 0.015,
          bevelSegments: 2,
        });
        starGeo.center();
        const goldMat = this.toyMat({
          color: '#FFD54F',
          emissive: '#FF8F00',
          emissiveIntensity: 0.18,
          clearcoat: 0.75,
          roughness: 0.18,
          metalness: 0.25,
        });
        const star = new THREE.Mesh(starGeo, goldMat);
        star.position.set(0, this.totalHeight + s * 0.24, 0);
        star.castShadow = true;
        this.bodyGroup.add(star);
        break;
      }

      case 'octo-mask': {
        // Eight's magenta superhero eye-mask + 8 lively tentacles along sides
        const maskShape = createDominoMaskShape(s * 0.92, s * 0.34);
        const maskGeo = new THREE.ExtrudeGeometry(maskShape, {
          depth: s * 0.03,
          bevelEnabled: true,
          bevelThickness: s * 0.01,
          bevelSize: s * 0.01,
          bevelSegments: 2,
        });
        const maskMat = this.toyMat({
          color: '#AD1457',
          clearcoat: 0.6,
          roughness: 0.2,
        });
        const mask = new THREE.Mesh(maskGeo, maskMat);
        mask.position.set(0, s * 0.095, s * 0.006);
        this.faceGroup.add(mask);

        // 8 tentacles (4 per side)
        const tentacleMat = this.toyMat({
          color: '#EC407A',
          clearcoat: 0.55,
          roughness: 0.25,
        });
        const tipMat = this.toyMat({
          color: '#F48FB1',
          clearcoat: 0.6,
          roughness: 0.2,
        });

        const sideOffset = (torsoCols * 0.5) * s - s * 0.02;
        for (let row = 0; row < 4; row++) {
          for (const side of [-1, 1]) {
            const pivot = new THREE.Group();
            pivot.position.set(side * sideOffset, (row + 0.5) * s, 0);

            const limb = new THREE.Mesh(
              new THREE.CapsuleGeometry(s * 0.078, s * 0.34, 6, 10),
              tentacleMat
            );
            limb.rotation.z = side * (Math.PI / 2);
            limb.position.set(side * s * 0.22, 0, 0);
            limb.castShadow = true;
            pivot.add(limb);

            const tip = new THREE.Mesh(new THREE.SphereGeometry(s * 0.095, 10, 10), tipMat);
            tip.position.set(side * s * 0.42, 0, 0);
            pivot.add(tip);

            this.bodyGroup.add(pivot);
            this.tentacles.push({ pivot, side, index: row });
          }
        }
        break;
      }

      case 'grey-square': {
        // Nine's animated thick eyebrows are built and registered in buildFace()
        break;
      }

      case 'rocket-stars': {
        // Ten's red star-shaped eye frames + dual mini rocket thrusters on back
        const starFrameShape = createStarFrameShape(s * 0.245, s * 0.135, s * 0.115);
        const starFrameGeo = new THREE.ExtrudeGeometry(starFrameShape, {
          depth: s * 0.032,
          bevelEnabled: true,
          bevelThickness: s * 0.008,
          bevelSize: s * 0.008,
          bevelSegments: 2,
        });
        const redMat = this.toyMat({
          color: '#E53935',
          clearcoat: 0.65,
          roughness: 0.2,
        });
        const spread = s * 0.25;
        const eyeY = s * 0.095;
        for (const side of [-1, 1]) {
          const starFrame = new THREE.Mesh(starFrameGeo, redMat);
          starFrame.position.set(side * spread, eyeY, s * 0.025);
          this.faceGroup.add(starFrame);
        }
        const bridge = new THREE.Mesh(
          new THREE.CylinderGeometry(s * 0.02, s * 0.02, s * 0.16, 8),
          redMat
        );
        bridge.rotation.z = Math.PI / 2;
        bridge.position.set(0, eyeY, s * 0.038);
        this.faceGroup.add(bridge);
        break;
      }

      case 'soccer-fan': {
        // Eleven: sporty red headband + mini checkered soccer ball emblem!
        const redBandMat = this.toyMat({
          color: '#E53935',
          clearcoat: 0.55,
          roughness: 0.24,
        });
        const bandWidth = Math.max(0.98, headCols * 0.98) * s;
        const headband = new THREE.Mesh(
          new RoundedBoxGeometry(bandWidth + s * 0.06, s * 0.16, s * 1.04, 3, s * 0.04),
          redBandMat
        );
        headband.position.set(headCenterX, this.totalHeight - s * 0.12, 0);
        headband.castShadow = true;
        this.bodyGroup.add(headband);

        const ballTex = this.createSoccerBallTexture();
        const ballMat = this.toyMat({
          color: '#FFFFFF',
          map: ballTex,
          clearcoat: 0.75,
          roughness: 0.18,
        });
        const soccerBall = new THREE.Mesh(new THREE.SphereGeometry(s * 0.22, 16, 14), ballMat);
        soccerBall.position.set(headCenterX + s * 0.24, this.totalHeight + s * 0.1, s * 0.42);
        soccerBall.castShadow = true;
        this.bodyGroup.add(soccerBall);
        break;
      }

      case 'super-rectangle': {
        // Twelve: golden glowing star medallion & super-rectangle array belt!
        const goldGlowMat = this.toyMat({
          color: '#FFD54F',
          emissive: '#FFAB00',
          emissiveIntensity: 0.62,
          clearcoat: 0.85,
          roughness: 0.15,
          metalness: 0.35,
        });
        const beltMat = this.toyMat({
          color: '#FB8C00',
          clearcoat: 0.65,
          roughness: 0.22,
        });

        const beltY = Math.max(s * 0.85, this.totalHeight * 0.4);
        const beltWidth = torsoCols * s + s * 0.08;
        const belt = new THREE.Mesh(
          new RoundedBoxGeometry(beltWidth, s * 0.2, s * 1.06, 3, s * 0.04),
          beltMat
        );
        belt.position.set(0, beltY, 0);
        belt.castShadow = true;
        this.bodyGroup.add(belt);

        // Glowing golden star medallion on front buckle
        const starGeo = new THREE.ExtrudeGeometry(createStarShape(s * 0.24, s * 0.105, 5), {
          depth: s * 0.05,
          bevelEnabled: true,
          bevelThickness: s * 0.012,
          bevelSize: s * 0.012,
          bevelSegments: 2,
        });
        starGeo.center();
        const starMedallion = new THREE.Mesh(starGeo, goldGlowMat);
        starMedallion.position.set(0, beltY, torsoFrontZ + s * 0.045);
        starMedallion.castShadow = true;
        this.bodyGroup.add(starMedallion);

        // Super-rectangle 3x4 golden array pips on shoulder/chest badge
        const badgePlate = new THREE.Mesh(
          new RoundedBoxGeometry(s * 0.42, s * 0.32, s * 0.06, 2, s * 0.02),
          goldGlowMat
        );
        badgePlate.position.set(0, Math.min(this.totalHeight - s * 1.02, beltY + s * 0.68), torsoFrontZ + s * 0.02);
        this.bodyGroup.add(badgePlate);
        break;
      }

      case 'skater-helmet': {
        // Fourteen: cool green-and-gold skate helmet!
        const greenShellMat = this.toyMat({
          color: '#43A047',
          clearcoat: 0.82,
          clearcoatRoughness: 0.12,
          roughness: 0.18,
        });
        const goldTrimMat = this.toyMat({
          color: '#FFD54F',
          emissive: '#FF8F00',
          emissiveIntensity: 0.2,
          clearcoat: 0.75,
          roughness: 0.18,
          metalness: 0.25,
        });

        const helmetGroup = new THREE.Group();
        helmetGroup.position.set(headCenterX, this.totalHeight - s * 0.05, 0);

        const domeScaleX = Math.max(1.0, headCols * 0.56);
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(s * 0.54, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55),
          greenShellMat
        );
        dome.scale.set(domeScaleX, 0.92, 1.04);
        dome.castShadow = true;
        helmetGroup.add(dome);

        const stripe = new THREE.Mesh(
          new RoundedBoxGeometry(s * 0.16, s * 0.54, s * 1.06, 3, s * 0.04),
          goldTrimMat
        );
        stripe.position.set(0, s * 0.24, 0);
        helmetGroup.add(stripe);

        const visor = new THREE.Mesh(
          new RoundedBoxGeometry(s * 0.86 * domeScaleX, s * 0.08, s * 0.28, 2, s * 0.025),
          goldTrimMat
        );
        visor.position.set(0, s * 0.02, s * 0.52);
        visor.rotation.x = 0.2;
        helmetGroup.add(visor);

        this.bodyGroup.add(helmetGroup);
        break;
      }

      case 'step-mask': {
        // Fifteen: blue secret-agent domino mask + gold star!
        const maskWidth = Math.max(0.95, headCols * 0.48) * s;
        const maskShape = createDominoMaskShape(maskWidth, s * 0.35);
        const maskGeo = new THREE.ExtrudeGeometry(maskShape, {
          depth: s * 0.032,
          bevelEnabled: true,
          bevelThickness: s * 0.01,
          bevelSize: s * 0.01,
          bevelSegments: 2,
        });
        const agentBlueMat = this.toyMat({
          color: '#1565C0',
          clearcoat: 0.72,
          roughness: 0.18,
        });
        const goldMat = this.toyMat({
          color: '#FFD54F',
          emissive: '#FF8F00',
          emissiveIntensity: 0.35,
          clearcoat: 0.8,
          roughness: 0.16,
          metalness: 0.3,
        });

        const mask = new THREE.Mesh(maskGeo, agentBlueMat);
        mask.position.set(0, s * 0.095, s * 0.008);
        this.faceGroup.add(mask);

        const starGeo = new THREE.ExtrudeGeometry(createStarShape(s * 0.13, s * 0.056, 5), {
          depth: s * 0.03,
          bevelEnabled: true,
          bevelThickness: s * 0.006,
          bevelSize: s * 0.006,
          bevelSegments: 2,
        });
        starGeo.center();
        const star = new THREE.Mesh(starGeo, goldMat);
        star.position.set(0, s * 0.28, s * 0.04);
        this.faceGroup.add(star);
        break;
      }

      case 'big-square': {
        // Sixteen: festive purple-and-gold party square crown!
        const purpleMat = this.toyMat({
          color: '#7E57C2',
          clearcoat: 0.65,
          roughness: 0.2,
        });
        const goldMat = this.toyMat({
          color: '#FFD54F',
          emissive: '#FFA000',
          emissiveIntensity: 0.3,
          clearcoat: 0.8,
          roughness: 0.16,
          metalness: 0.3,
        });

        const crownGroup = new THREE.Group();
        crownGroup.position.set(headCenterX, this.totalHeight - s * 0.02, 0);

        const crownW = Math.min(2.4, Math.max(1.1, headCols * 0.62)) * s;
        const base = new THREE.Mesh(
          new RoundedBoxGeometry(crownW, s * 0.24, s * 0.92, 3, s * 0.04),
          goldMat
        );
        base.position.y = s * 0.12;
        base.castShadow = true;
        crownGroup.add(base);

        const velvet = new THREE.Mesh(
          new RoundedBoxGeometry(crownW * 0.82, s * 0.28, s * 0.72, 3, s * 0.05),
          purpleMat
        );
        velvet.position.y = s * 0.24;
        crownGroup.add(velvet);

        // 4 square golden party crown spires
        for (let i = 0; i < 4; i++) {
          const px = ((i - 1.5) / 3) * crownW * 0.76;
          const spire = new THREE.Mesh(
            new RoundedBoxGeometry(s * 0.18, s * 0.28, s * 0.18, 2, s * 0.02),
            goldMat
          );
          spire.position.set(px, s * 0.36, s * 0.34);
          spire.castShadow = true;
          crownGroup.add(spire);
        }

        const gem = new THREE.Mesh(
          new RoundedBoxGeometry(s * 0.2, s * 0.2, s * 0.08, 2, s * 0.02),
          purpleMat
        );
        gem.position.set(0, s * 0.14, s * 0.47);
        crownGroup.add(gem);

        this.bodyGroup.add(crownGroup);
        break;
      }

      case 'painter-beret': {
        // Seventeen: tilted colorful artist beret!
        const beretMat = this.toyMat({
          color: '#EC407A',
          clearcoat: 0.45,
          roughness: 0.34,
        });
        const bandMat = this.toyMat({
          color: '#26A69A',
          clearcoat: 0.55,
          roughness: 0.25,
        });

        const beretGroup = new THREE.Group();
        beretGroup.position.set(headCenterX + s * 0.08, this.totalHeight + s * 0.04, 0);
        beretGroup.rotation.z = -0.22;

        const brim = new THREE.Mesh(
          new THREE.CylinderGeometry(s * 0.44, s * 0.46, s * 0.1, 18),
          bandMat
        );
        beretGroup.add(brim);

        const puff = new THREE.Mesh(
          new THREE.SphereGeometry(s * 0.58, 18, 14),
          beretMat
        );
        puff.scale.set(1.15, 0.42, 1.1);
        puff.position.set(s * 0.08, s * 0.16, 0);
        puff.castShadow = true;
        beretGroup.add(puff);

        const stem = new THREE.Mesh(
          new THREE.CylinderGeometry(s * 0.04, s * 0.06, s * 0.14, 8),
          bandMat
        );
        stem.position.set(s * 0.08, s * 0.4, 0);
        beretGroup.add(stem);

        // Colorful paint dabs around beret
        const dabColors = ['#FDD835', '#29B6F6', '#66BB6A', '#FF7043'];
        for (let d = 0; d < dabColors.length; d++) {
          const ang = (d / dabColors.length) * Math.PI * 2 + 0.4;
          const dab = new THREE.Mesh(
            new THREE.SphereGeometry(s * 0.075, 8, 8),
            this.toyMat({ color: dabColors[d], clearcoat: 0.7, roughness: 0.2 })
          );
          dab.scale.set(1, 0.45, 1);
          dab.position.set(
            s * 0.08 + Math.cos(ang) * s * 0.42,
            s * 0.28,
            Math.sin(ang) * s * 0.4
          );
          beretGroup.add(dab);
        }

        this.bodyGroup.add(beretGroup);
        break;
      }

      case 'speed-bolts': {
        // Eighteen: bright yellow twin lightning-bolt ear wings!
        const boltShape = new THREE.Shape();
        boltShape.moveTo(0, 0);
        boltShape.lineTo(s * 0.34, s * 0.32);
        boltShape.lineTo(s * 0.16, s * 0.32);
        boltShape.lineTo(s * 0.46, s * 0.66);
        boltShape.lineTo(s * 0.1, s * 0.38);
        boltShape.lineTo(s * 0.24, s * 0.38);
        boltShape.closePath();

        const boltGeo = new THREE.ExtrudeGeometry(boltShape, {
          depth: s * 0.055,
          bevelEnabled: true,
          bevelThickness: s * 0.012,
          bevelSize: s * 0.012,
          bevelSegments: 2,
        });
        boltGeo.center();

        const yellowBoltMat = this.toyMat({
          color: '#FFEA00',
          emissive: '#FFC400',
          emissiveIntensity: 0.55,
          clearcoat: 0.8,
          roughness: 0.16,
        });

        const wingX = headCols * 0.5 * s + s * 0.05;
        const wingY = Math.min(this.totalHeight - s * 0.25, faceY + s * 0.14);
        for (const side of [-1, 1]) {
          const wingPivot = new THREE.Group();
          wingPivot.position.set(headCenterX + side * wingX, wingY, -s * 0.05);
          const wingMesh = new THREE.Mesh(boltGeo, yellowBoltMat);
          wingMesh.scale.x = side;
          wingMesh.position.set(side * s * 0.18, s * 0.18, 0);
          wingMesh.rotation.z = -side * 0.24;
          wingMesh.castShadow = true;
          wingPivot.add(wingMesh);
          this.bodyGroup.add(wingPivot);
          this.speedBoltWings.push(wingPivot);
        }
        break;
      }

      case 'crazy-shapes': {
        // Nineteen: playful tilted geometric star-hat!
        const hatMat = this.toyMat({
          color: '#EC407A',
          clearcoat: 0.68,
          roughness: 0.2,
        });
        const tealMat = this.toyMat({
          color: '#26C6DA',
          clearcoat: 0.72,
          roughness: 0.18,
        });
        const goldMat = this.toyMat({
          color: '#FFD54F',
          emissive: '#FFAB00',
          emissiveIntensity: 0.4,
          clearcoat: 0.8,
          roughness: 0.16,
        });

        const hatGroup = new THREE.Group();
        hatGroup.position.set(headCenterX, this.totalHeight - s * 0.02, 0);
        hatGroup.rotation.z = 0.18;

        const brim = new THREE.Mesh(
          new THREE.CylinderGeometry(s * 0.54, s * 0.58, s * 0.09, 6),
          tealMat
        );
        brim.position.y = s * 0.04;
        hatGroup.add(brim);

        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(s * 0.38, s * 0.68, 6),
          hatMat
        );
        cone.position.y = s * 0.38;
        cone.castShadow = true;
        hatGroup.add(cone);

        const starGeo = new THREE.ExtrudeGeometry(createStarShape(s * 0.19, s * 0.085, 5), {
          depth: s * 0.05,
          bevelEnabled: true,
          bevelThickness: s * 0.01,
          bevelSize: s * 0.01,
          bevelSegments: 2,
        });
        starGeo.center();
        const topStar = new THREE.Mesh(starGeo, goldMat);
        topStar.position.y = s * 0.78;
        hatGroup.add(topStar);

        this.bodyGroup.add(hatGroup);
        break;
      }

      case 'top-hat': {
        // Twenty: iconic black-and-orange glossy top hat + orange bow tie!
        const blackGlossMat = this.toyMat({
          color: '#1A1E29',
          clearcoat: 0.85,
          clearcoatRoughness: 0.12,
          roughness: 0.16,
        });
        const orangeMat = this.toyMat({
          color: '#FF7043',
          emissive: '#E65100',
          emissiveIntensity: 0.18,
          clearcoat: 0.72,
          roughness: 0.2,
        });

        const hatScale = Math.min(1.55, Math.max(1.0, headCols * 0.45));
        const hatGroup = new THREE.Group();
        hatGroup.position.set(headCenterX, this.totalHeight - s * 0.02, 0);
        hatGroup.rotation.z = -0.1;

        const brim = new THREE.Mesh(
          new THREE.CylinderGeometry(s * 0.58 * hatScale, s * 0.6 * hatScale, s * 0.08, 22),
          blackGlossMat
        );
        brim.position.y = s * 0.04;
        brim.castShadow = true;
        hatGroup.add(brim);

        const crown = new THREE.Mesh(
          new THREE.CylinderGeometry(s * 0.42 * hatScale, s * 0.38 * hatScale, s * 0.74, 20),
          blackGlossMat
        );
        crown.position.y = s * 0.44;
        crown.castShadow = true;
        hatGroup.add(crown);

        const ribbon = new THREE.Mesh(
          new THREE.CylinderGeometry(s * 0.4 * hatScale, s * 0.39 * hatScale, s * 0.14, 20),
          orangeMat
        );
        ribbon.position.y = s * 0.18;
        hatGroup.add(ribbon);

        this.bodyGroup.add(hatGroup);

        // Orange bow tie on chest below face
        const bowGroup = new THREE.Group();
        bowGroup.position.set(headCenterX, Math.max(s * 0.55, faceY - s * 0.68), torsoFrontZ + s * 0.03);
        for (const side of [-1, 1]) {
          const wing = new THREE.Mesh(
            new THREE.ConeGeometry(s * 0.14, s * 0.26, 4),
            orangeMat
          );
          wing.rotation.z = side * (Math.PI / 2);
          wing.scale.z = 0.45;
          wing.position.x = side * s * 0.14;
          bowGroup.add(wing);
        }
        const knot = new THREE.Mesh(new THREE.SphereGeometry(s * 0.085, 10, 10), orangeMat);
        knot.scale.z = 0.65;
        bowGroup.add(knot);
        this.bodyGroup.add(bowGroup);
        break;
      }

      default:
        break;
    }

    // Keep unused parameter reference clean
    void id;
    void faceY;
  }

  private buildBackDetails(
    id: NumberblockId,
    primaryColor: string,
    accentColor: string,
    topCenterX: number,
    topCenterY: number,
    topBackZ: number,
    topSpanCols: number,
    torsoCols: number,
    rowCount: number,
    torsoBackZ: number
  ): void {
    const s = this.blockSize;

    // 1. Crisp rear Numberling badge on -Z back face of the top center block
    const badgeSize = s * (topSpanCols >= 2 ? 0.72 : 0.68);
    const badgeCacheKey = `${id}|${primaryColor}|${accentColor}`;
    let badgeTex = NumberblockRig.rearBadgeTexCache.get(badgeCacheKey);
    if (!badgeTex) {
      badgeTex = createNumberBadgeTexture(id, primaryColor, accentColor);
      badgeTex.userData.sharedCached = true;
      NumberblockRig.rearBadgeTexCache.set(badgeCacheKey, badgeTex);
    }
    const badgeMat = this.toyMat({
      color: '#FFFFFF',
      map: badgeTex,
      transparent: true,
      alphaTest: 0.08,
      clearcoat: 0.62,
      roughness: 0.2,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const badgeMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(badgeSize, badgeSize),
      badgeMat
    );
    badgeMesh.position.set(topCenterX, topCenterY, topBackZ);
    badgeMesh.rotation.y = Math.PI;
    badgeMesh.userData.skipAO = true;
    this.bodyGroup.add(badgeMesh);

    if (this.detailLevel !== 'hero') return;

    // 2. Signature 3D rear accents visible from behind for hero Numberblocks
    switch (id) {
      case 3: {
        // Red circus Juggler Trio scarf + trailing tails + 3 rear buttons on -Z
        const redMat = this.toyMat({
          color: '#E53935',
          clearcoat: 0.6,
          roughness: 0.22,
        });
        const goldMat = this.toyMat({
          color: '#FFEB3B',
          clearcoat: 0.65,
          roughness: 0.2,
        });
        const scarfY = Math.min(this.totalHeight - s * 1.15, s * 1.85);
        const scarfCollar = new THREE.Mesh(
          new THREE.BoxGeometry(torsoCols * s + s * 0.08, s * 0.14, s * 1.04),
          redMat
        );
        scarfCollar.position.set(0, scarfY, 0);
        this.bodyGroup.add(scarfCollar);

        for (const side of [-1, 1]) {
          const tailGroup = new THREE.Group();
          tailGroup.position.set(side * s * 0.14, scarfY - s * 0.06, torsoBackZ - s * 0.03);
          tailGroup.rotation.z = side * 0.22;
          tailGroup.rotation.x = 0.12;

          const tail = new THREE.Mesh(
            new RoundedBoxGeometry(s * 0.15, s * 0.44, s * 0.05, 2, s * 0.015),
            redMat
          );
          tail.position.y = -s * 0.22;
          tailGroup.add(tail);

          const tip = new THREE.Mesh(
            new THREE.SphereGeometry(s * 0.068, 10, 10),
            goldMat
          );
          tip.position.y = -s * 0.46;
          tailGroup.add(tip);

          this.bodyGroup.add(tailGroup);
        }

        const btnHeights = [s * 0.42, s * 0.92, s * 1.38];
        for (const by of btnHeights) {
          const btn = new THREE.Mesh(
            new THREE.CylinderGeometry(s * 0.072, s * 0.072, s * 0.045, 14),
            redMat
          );
          btn.rotation.x = Math.PI / 2;
          btn.position.set(0, by, torsoBackZ - s * 0.015);
          this.bodyGroup.add(btn);

          const rim = new THREE.Mesh(
            new THREE.TorusGeometry(s * 0.07, s * 0.014, 6, 14),
            goldMat
          );
          rim.position.set(0, by, torsoBackZ - s * 0.036);
          this.bodyGroup.add(rim);
        }
        break;
      }

      case 4: {
        // Square green ranger backpack & belt buckle on -Z
        const darkGreenMat = this.toyMat({
          color: '#1B5E20',
          clearcoat: 0.55,
          roughness: 0.24,
        });
        const packGreenMat = this.toyMat({
          color: '#2E7D32',
          clearcoat: 0.52,
          roughness: 0.26,
        });
        const mintBadgeMat = this.toyMat({
          color: '#A5D6A7',
          clearcoat: 0.65,
          roughness: 0.2,
        });
        const buckleGoldMat = this.toyMat({
          color: '#FFD54F',
          clearcoat: 0.72,
          roughness: 0.18,
          metalness: 0.25,
        });

        const beltY = rowCount >= 2 ? s * 0.52 : s * 0.28;
        const belt = new THREE.Mesh(
          new RoundedBoxGeometry(torsoCols * s + s * 0.08, s * 0.16, s * 1.05, 2, s * 0.03),
          darkGreenMat
        );
        belt.position.set(0, beltY, 0);
        this.bodyGroup.add(belt);

        const buckleOuter = new THREE.Mesh(
          new RoundedBoxGeometry(s * 0.28, s * 0.22, s * 0.07, 2, s * 0.02),
          buckleGoldMat
        );
        buckleOuter.position.set(0, beltY, torsoBackZ - s * 0.035);
        this.bodyGroup.add(buckleOuter);

        const buckleInner = new THREE.Mesh(
          new RoundedBoxGeometry(s * 0.15, s * 0.12, s * 0.08, 2, s * 0.015),
          darkGreenMat
        );
        buckleInner.position.set(0, beltY, torsoBackZ - s * 0.042);
        this.bodyGroup.add(buckleInner);

        const packW = Math.min(torsoCols * s * 0.58, s * 1.02);
        const packH = rowCount >= 2 ? s * 0.6 : s * 0.44;
        const packX = rowCount === 1 ? -s * 0.92 : 0;
        const packY = rowCount >= 2 ? s * 0.62 : s * 0.46;
        const packGroup = new THREE.Group();
        packGroup.position.set(packX, packY, torsoBackZ - s * 0.12);

        const packBody = new THREE.Mesh(
          new RoundedBoxGeometry(packW, packH, s * 0.24, 3, s * 0.05),
          packGreenMat
        );
        packGroup.add(packBody);

        const packFlap = new THREE.Mesh(
          new RoundedBoxGeometry(packW * 1.02, packH * 0.34, s * 0.26, 2, s * 0.04),
          darkGreenMat
        );
        packFlap.position.set(0, packH * 0.32, -s * 0.01);
        packGroup.add(packFlap);

        const packPatch = new THREE.Mesh(
          new RoundedBoxGeometry(packW * 0.38, packW * 0.38, s * 0.05, 2, s * 0.02),
          mintBadgeMat
        );
        packPatch.position.set(0, -packH * 0.06, -s * 0.12);
        packGroup.add(packPatch);

        this.bodyGroup.add(packGroup);
        break;
      }

      case 5: {
        // Azure star badge / capelet flutter on -Z
        const azureMat = this.toyMat({
          color: '#0288D1',
          clearcoat: 0.58,
          roughness: 0.24,
        });
        const redTrimMat = this.toyMat({
          color: '#E53935',
          clearcoat: 0.6,
          roughness: 0.22,
        });
        const goldMat = this.toyMat({
          color: '#FFD54F',
          emissive: '#FF8F00',
          emissiveIntensity: 0.22,
          clearcoat: 0.78,
          roughness: 0.18,
        });

        const collarY = Math.max(s * 1.5, this.totalHeight - s * 1.05);
        const collar = new THREE.Mesh(
          new RoundedBoxGeometry(torsoCols * s + s * 0.06, s * 0.14, s * 1.02, 2, s * 0.03),
          redTrimMat
        );
        collar.position.set(0, collarY, 0);
        this.bodyGroup.add(collar);

        const capeGroup = new THREE.Group();
        capeGroup.position.set(0, collarY - s * 0.04, torsoBackZ - s * 0.03);
        capeGroup.rotation.x = -0.18;

        const capeH = Math.min(s * 1.65, Math.max(s * 0.9, this.totalHeight * 0.36));
        const capeW = Math.max(s * 0.88, torsoCols * s * 0.9);
        const capeMesh = new THREE.Mesh(
          new RoundedBoxGeometry(capeW, capeH, s * 0.06, 2, s * 0.025),
          azureMat
        );
        capeMesh.position.y = -capeH * 0.5;
        capeGroup.add(capeMesh);

        const starGeo = new THREE.ExtrudeGeometry(createStarShape(s * 0.21, s * 0.095, 5), {
          depth: s * 0.04,
          bevelEnabled: true,
          bevelThickness: s * 0.008,
          bevelSize: s * 0.008,
          bevelSegments: 2,
        });
        starGeo.center();
        const starBadge = new THREE.Mesh(starGeo, redTrimMat);
        starBadge.position.set(0, -capeH * 0.45, -s * 0.04);
        starBadge.rotation.y = Math.PI;
        capeGroup.add(starBadge);

        const starPip = new THREE.Mesh(new THREE.SphereGeometry(s * 0.065, 10, 10), goldMat);
        starPip.position.set(0, -capeH * 0.45, -s * 0.06);
        capeGroup.add(starPip);

        this.bodyGroup.add(capeGroup);
        break;
      }

      case 7: {
        // Vertical 7-color rainbow stripe ribbon down -Z back
        const rainbowHex = [
          '#E53935',
          '#FB8C00',
          '#FDD835',
          '#43A047',
          '#29B6F6',
          '#5C6BC0',
          '#AB47BC',
        ];
        const whiteBackMat = this.toyMat({
          color: '#FFFFFF',
          clearcoat: 0.62,
          roughness: 0.2,
        });
        const ribbonTop = Math.max(s * 0.85, this.totalHeight - s * 1.06);
        const ribbonBottom = s * 0.24;
        const ribbonH = Math.max(s * 0.7, ribbonTop - ribbonBottom);
        const ribbonCenterY = (ribbonTop + ribbonBottom) * 0.5;
        const ribbonW = s * 0.64;

        const backing = new THREE.Mesh(
          new RoundedBoxGeometry(ribbonW, ribbonH, s * 0.045, 2, s * 0.015),
          whiteBackMat
        );
        backing.position.set(0, ribbonCenterY, torsoBackZ - s * 0.015);
        this.bodyGroup.add(backing);

        const stripeW = (ribbonW * 0.84) / rainbowHex.length;
        const startX = -stripeW * (rainbowHex.length - 1) * 0.5;
        for (let i = 0; i < rainbowHex.length; i++) {
          const stripeMat = this.toyMat({
            color: rainbowHex[i],
            clearcoat: 0.65,
            roughness: 0.2,
          });
          const stripe = new THREE.Mesh(
            new THREE.BoxGeometry(stripeW * 0.92, ribbonH * 0.94, s * 0.03),
            stripeMat
          );
          stripe.position.set(
            startX + i * stripeW,
            ribbonCenterY,
            torsoBackZ - s * 0.034
          );
          this.bodyGroup.add(stripe);
        }

        // Cute flared ribbon tail at bottom of back
        const tailRibbon = new THREE.Mesh(
          new RoundedBoxGeometry(ribbonW * 0.92, s * 0.22, s * 0.04, 2, s * 0.012),
          whiteBackMat
        );
        tailRibbon.position.set(0, ribbonBottom - s * 0.08, torsoBackZ - s * 0.06);
        tailRibbon.rotation.x = -0.35;
        this.bodyGroup.add(tailRibbon);
        break;
      }

      case 10: {
        // Sleek twin red-white Space Rocket thrusters + swept fins on -Z back
        const redMat = this.toyMat({
          color: '#E53935',
          clearcoat: 0.68,
          roughness: 0.18,
        });
        const whiteMat = this.toyMat({
          color: '#FFFFFF',
          clearcoat: 0.7,
          roughness: 0.18,
        });
        const silverMat = this.toyMat({
          color: '#CFD8DC',
          metalness: 0.45,
          roughness: 0.25,
          clearcoat: 0.5,
        });
        const flameMat = new THREE.MeshBasicMaterial({ color: '#FFAB00' });

        const wideLowLayout = rowCount <= 2 && torsoCols >= 4;
        const spreadX = wideLowLayout
          ? s * 0.88
          : torsoCols >= 2
            ? s * 0.46
            : s * 0.32;
        const mountY = wideLowLayout
          ? s * 0.92
          : Math.min(this.totalHeight - s * 1.35, s * 1.65);
        const thrusterScale = wideLowLayout ? 0.8 : 1.0;

        const connector = new THREE.Mesh(
          new RoundedBoxGeometry(spreadX * 2, s * 0.16 * thrusterScale, s * 0.1, 2, s * 0.03),
          whiteMat
        );
        connector.position.set(0, mountY, torsoBackZ - s * 0.04);
        this.bodyGroup.add(connector);

        for (const side of [-1, 1]) {
          const rocket = new THREE.Group();
          rocket.position.set(side * spreadX, mountY, torsoBackZ - s * 0.13);
          rocket.scale.setScalar(thrusterScale);

          const body = new THREE.Mesh(
            new THREE.CylinderGeometry(s * 0.135, s * 0.145, s * 0.72, 14),
            redMat
          );
          rocket.add(body);

          const whiteBand = new THREE.Mesh(
            new THREE.CylinderGeometry(s * 0.142, s * 0.144, s * 0.22, 14),
            whiteMat
          );
          whiteBand.position.y = s * 0.05;
          rocket.add(whiteBand);

          const nose = new THREE.Mesh(
            new THREE.ConeGeometry(s * 0.138, s * 0.28, 14),
            whiteMat
          );
          nose.position.y = s * 0.5;
          rocket.add(nose);

          const noseTip = new THREE.Mesh(
            new THREE.ConeGeometry(s * 0.065, s * 0.12, 12),
            redMat
          );
          noseTip.position.y = s * 0.62;
          rocket.add(noseTip);

          // Sleek swept aerodynamic delta fin on outer & back side
          const outerFin = new THREE.Mesh(
            new RoundedBoxGeometry(s * 0.22, s * 0.34, s * 0.045, 2, s * 0.012),
            redMat
          );
          outerFin.position.set(side * s * 0.16, -s * 0.16, 0);
          outerFin.rotation.z = side * 0.38;
          rocket.add(outerFin);

          const finStripe = new THREE.Mesh(
            new RoundedBoxGeometry(s * 0.12, s * 0.22, s * 0.05, 1, s * 0.01),
            whiteMat
          );
          finStripe.position.set(side * s * 0.15, -s * 0.18, 0);
          finStripe.rotation.z = side * 0.38;
          rocket.add(finStripe);

          const nozzle = new THREE.Mesh(
            new THREE.CylinderGeometry(s * 0.095, s * 0.135, s * 0.14, 12),
            silverMat
          );
          nozzle.position.y = -s * 0.41;
          rocket.add(nozzle);

          const flame = new THREE.Mesh(
            new THREE.ConeGeometry(s * 0.1, s * 0.28, 12),
            flameMat
          );
          flame.rotation.x = Math.PI;
          flame.position.y = -s * 0.6;
          flame.userData.skipAO = true;
          rocket.add(flame);
          this.rocketFlames.push(flame);

          this.bodyGroup.add(rocket);
        }
        break;
      }

      case 12: {
        // Golden Rectangle Array belt clasp on -Z
        const goldGlowMat = this.toyMat({
          color: '#FFD54F',
          emissive: '#FFAB00',
          emissiveIntensity: 0.58,
          clearcoat: 0.85,
          roughness: 0.16,
          metalness: 0.35,
        });
        const orangePipMat = this.toyMat({
          color: '#FB8C00',
          clearcoat: 0.68,
          roughness: 0.2,
        });
        const beltY = Math.max(s * 0.85, this.totalHeight * 0.4);

        const claspPlate = new THREE.Mesh(
          new RoundedBoxGeometry(s * 0.54, s * 0.32, s * 0.08, 2, s * 0.025),
          goldGlowMat
        );
        claspPlate.position.set(0, beltY, torsoBackZ - s * 0.045);
        this.bodyGroup.add(claspPlate);

        // 3x2 golden-framed Rectangle Array pips on rear clasp
        for (let r = 0; r < 2; r++) {
          for (let c = 0; c < 3; c++) {
            const pip = new THREE.Mesh(
              new RoundedBoxGeometry(s * 0.11, s * 0.09, s * 0.04, 1, s * 0.012),
              orangePipMat
            );
            pip.position.set(
              (c - 1) * s * 0.145,
              beltY + (r - 0.5) * s * 0.125,
              torsoBackZ - s * 0.08
            );
            this.bodyGroup.add(pip);
          }
        }
        break;
      }

      default:
        break;
    }
  }

  private buildArms(
    id: NumberblockId,
    columns: number,
    primaryColor: string
  ): { leftArm: THREE.Group; rightArm: THREE.Group } {
    const s = this.blockSize;
    const armColor = id === 7 ? '#29B6F6' : id === 10 ? '#E53935' : primaryColor;
    const armMat = this.toyMat({
      color: armColor,
      clearcoat: 0.5,
      roughness: 0.26,
    });
    const handMat = this.toyMat({
      color: id === 10 ? '#E53935' : armColor,
      clearcoat: 0.55,
      roughness: 0.22,
    });
    const fiveGloveMat = this.toyMat({
      color: '#1565C0',
      clearcoat: 0.65,
      roughness: 0.18,
    });
    const cuffMat = this.toyMat({
      color: '#FFFFFF',
      clearcoat: 0.5,
      roughness: 0.25,
    });

    const mountY =
      this.totalHeight <= s * 1.1 ? s * 0.42 : Math.min(this.totalHeight * 0.55, s * 2.5);
    const sideOffset = columns * 0.5 * s + s * 0.02;

    const makeArm = (side: -1 | 1): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(side * sideOffset, mountY, 0);

      // For Octoblock (8), tentacles act as his side arms; keep invisible helper pivots or small hero arms
      if (id === 8) {
        return pivot;
      }

      const limb = new THREE.Mesh(
        new THREE.CapsuleGeometry(s * 0.085, s * 0.26, 6, 10),
        armMat
      );
      limb.rotation.z = side * (Math.PI / 2.6);
      limb.position.set(side * s * 0.16, -s * 0.06, s * 0.04);
      limb.castShadow = true;
      pivot.add(limb);

      // Five wears a bright blue hero glove on her right hand (side === -1 when facing +Z)
      const isFiveGlove = id === 5 && side === -1;
      if (isFiveGlove) {
        const cuff = new THREE.Mesh(
          new THREE.CylinderGeometry(s * 0.105, s * 0.105, s * 0.06, 12),
          cuffMat
        );
        cuff.rotation.z = side * (Math.PI / 2.6);
        cuff.position.set(side * s * 0.26, -s * 0.1, s * 0.06);
        pivot.add(cuff);
      }

      const hand = new THREE.Mesh(
        new THREE.SphereGeometry(isFiveGlove ? s * 0.135 : s * 0.11, 12, 12),
        isFiveGlove ? fiveGloveMat : handMat
      );
      hand.position.set(side * s * 0.33, -s * 0.13, s * 0.08);
      hand.castShadow = true;
      pivot.add(hand);

      this.bodyGroup.add(pivot);
      return pivot;
    };

    const rightArm = makeArm(-1); // Character's right
    const leftArm = makeArm(1); // Character's left
    return { leftArm, rightArm };
  }

  private buildLegs(
    id: NumberblockId,
    columns: number,
    primaryColor: string
  ): { leftLegGroup: THREE.Group; rightLegGroup: THREE.Group } {
    const s = this.blockSize;
    const legColor = id === 7 ? '#AB47BC' : id === 10 ? '#E53935' : primaryColor;
    const bootColor = id === 2 ? '#8E24AA' : id === 10 ? '#FFFFFF' : legColor;
    const legMat = this.toyMat({
      color: legColor,
      clearcoat: 0.5,
      roughness: 0.26,
    });
    const bootMat = this.toyMat({
      color: bootColor,
      clearcoat: 0.65,
      roughness: 0.2,
    });

    const spreadX = Math.min(s * 0.42, Math.max(s * 0.17, columns * 0.16 * s));

    const makeLeg = (side: -1 | 1): THREE.Group => {
      const pivot = new THREE.Group();
      // Tuck pivot cleanly at base front so pumping knees/boots pedal forward toward pedals without clipping floor
      pivot.position.set(side * spreadX, s * 0.08, s * 0.24);

      const thigh = new THREE.Mesh(
        new THREE.CapsuleGeometry(s * 0.068, s * 0.11, 5, 10),
        legMat
      );
      thigh.rotation.x = Math.PI / 2.8;
      thigh.position.set(0, -s * 0.03, s * 0.11);
      thigh.castShadow = true;
      pivot.add(thigh);

      const boot = new THREE.Mesh(
        new THREE.SphereGeometry(s * 0.092, 12, 10),
        bootMat
      );
      boot.scale.set(0.95, 0.78, 1.32);
      boot.position.set(0, -s * 0.06, s * 0.22);
      boot.castShadow = true;
      pivot.add(boot);

      this.bodyGroup.add(pivot);
      return pivot;
    };

    const rightLegGroup = makeLeg(-1);
    const leftLegGroup = makeLeg(1);
    return { leftLegGroup, rightLegGroup };
  }

  public highlightBlock(index: number | null): void {
    this.highlightedIndex = index;

    for (let i = 0; i < this.blockMeshes.length; i++) {
      const mesh = this.blockMeshes[i];
      const isSelected = index !== null && i === index;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];

      for (const mat of mats) {
        if (mat instanceof THREE.MeshStandardMaterial) {
          if (isSelected) {
            mat.emissive.setHex(0xffd54f);
            mat.emissiveIntensity = 0.55;
          } else {
            mat.emissive.setHex(0x000000);
            mat.emissiveIntensity = 0;
          }
        }
      }

      const scale = isSelected ? 1.18 : 1.0;
      mesh.scale.set(scale, scale, scale);
    }
  }

  public update(
    dt: number,
    time: number,
    animState: NumberblockAnimState,
    steerLook = 0,
    moveSpeed = 1
  ): void {
    const clampedDt = Math.min(Math.max(dt, 0), 0.05);
    const t = time + this.phaseOffset;

    // Smooth Head/Eye Curiosity Look-At (zero per-frame allocations)
    const idleCuriosity =
      animState === 'idle' || animState === 'happy'
        ? Math.sin(t * 0.85) * 0.14 + Math.sin(t * 0.37) * 0.06
        : 0;
    const targetAttention = Math.min(1, Math.abs(this.targetLookYaw) * 1.4);
    const desiredLookYaw = THREE.MathUtils.clamp(
      this.targetLookYaw + idleCuriosity * (1 - targetAttention),
      -0.55,
      0.55
    );
    if (clampedDt > 0) {
      const yawLerp = 1 - Math.exp(-8.5 * clampedDt);
      this.currentLookYaw += (desiredLookYaw - this.currentLookYaw) * yawLerp;
    } else {
      this.currentLookYaw = desiredLookYaw;
    }

    // Smooth corner-looking & curiosity pupil tracking
    const targetLook = THREE.MathUtils.clamp(steerLook, -1, 1);
    if (clampedDt > 0) {
      const lookLerp = 1 - Math.exp(-14 * clampedDt);
      this.smoothedSteerLook += (targetLook - this.smoothedSteerLook) * lookLerp;
    } else {
      this.smoothedSteerLook = targetLook;
    }
    const s = this.blockSize;
    const yawNorm = this.currentLookYaw / 0.55;
    const pupilShiftX = THREE.MathUtils.clamp(
      this.smoothedSteerLook * 0.032 + yawNorm * (0.024 * s),
      -0.044,
      0.044
    );
    for (const entry of this.pupilEntries) {
      entry.mesh.position.x = entry.baseX + pupilShiftX;
    }

    // Periodic blinking (~3.2s cycle) + expressive face states + subtle eye curiosity yaw/tilt
    const blinkCycle = (t % 3.2) / 3.2;
    const isBlinking = blinkCycle > 0.94;
    const blinkAmount = isBlinking
      ? Math.sin(((blinkCycle - 0.94) / 0.06) * Math.PI)
      : 0;
    const eyeYaw = this.currentLookYaw * 0.16;
    const eyeTiltZ = -this.currentLookYaw * 0.05;
    const eyePopZ = Math.abs(this.currentLookYaw) * 0.032 * s;

    if (animState === 'sneeze') {
      for (const eyeGrp of this.eyeGroups) {
        eyeGrp.scale.set(1.06, 0.14, 1);
        eyeGrp.rotation.y = eyeYaw;
        eyeGrp.rotation.z = eyeTiltZ;
        eyeGrp.position.z = eyePopZ;
      }
      for (const lid of this.eyelids) {
        lid.scale.y = 0.14;
      }
    } else if (animState === 'bump') {
      for (const eyeGrp of this.eyeGroups) {
        eyeGrp.scale.set(1.12, 1.16, 1);
        eyeGrp.rotation.y = eyeYaw;
        eyeGrp.rotation.z = eyeTiltZ;
        eyeGrp.position.z = eyePopZ;
      }
      for (const lid of this.eyelids) {
        lid.scale.y = 0.02;
      }
    } else {
      for (const eyeGrp of this.eyeGroups) {
        eyeGrp.scale.set(1, 1, 1);
        eyeGrp.rotation.y = eyeYaw;
        eyeGrp.rotation.z = eyeTiltZ;
        eyeGrp.position.z = eyePopZ;
      }
      for (const lid of this.eyelids) {
        lid.scale.y = 0.05 + blinkAmount * 0.95;
      }
    }

    // Expressive 3D Eyebrow animation
    for (const brow of this.eyebrows) {
      let yOff = 0;
      let rotZ = brow.baseRotZ;
      if (animState === 'idle') {
        yOff = Math.sin(t * 2.2) * s * 0.008;
      } else if (animState === 'racing') {
        yOff = -s * 0.018;
        rotZ = brow.side === 0 ? 0.06 : brow.baseRotZ - brow.side * 0.22;
      } else if (animState === 'drift') {
        yOff = -s * 0.026;
        rotZ =
          brow.side === 0
            ? 0.08
            : brow.baseRotZ - brow.side * 0.28 + Math.sign(this.smoothedSteerLook) * 0.06;
      } else if (animState === 'airborne') {
        yOff = s * 0.068 + Math.sin(t * 9.0) * s * 0.012;
        rotZ = brow.side === 0 ? 0.14 : brow.baseRotZ + brow.side * 0.22;
      } else if (animState === 'boost') {
        yOff = -s * 0.032;
        rotZ = brow.side === 0 ? 0.1 : brow.baseRotZ - brow.side * 0.34;
      } else if (animState === 'bump') {
        yOff = s * 0.065;
        rotZ = brow.side === 0 ? 0.12 : brow.baseRotZ + brow.side * 0.24;
      } else if (animState === 'sneeze') {
        yOff = -s * 0.045;
        rotZ = brow.side === 0 ? -0.16 : brow.baseRotZ - brow.side * 0.34;
      } else if (animState === 'celebrate') {
        yOff = s * 0.055 + Math.abs(Math.sin(t * 7.5)) * s * 0.025;
        rotZ = brow.side === 0 ? 0.08 : brow.baseRotZ + brow.side * 0.14;
      } else if (animState === 'walk') {
        yOff = Math.abs(Math.sin(t * 9.5)) * s * 0.015;
        rotZ = brow.baseRotZ;
      } else if (animState === 'wave') {
        yOff = s * 0.036 + Math.abs(Math.sin(t * 4.2)) * s * 0.015;
        rotZ = brow.side === 0 ? 0.06 : brow.baseRotZ + brow.side * 0.12;
      } else if (animState === 'happy') {
        yOff = s * 0.024 + Math.sin(t * 3.8) * s * 0.012;
        rotZ = brow.side === 0 ? 0.05 : brow.baseRotZ + brow.side * 0.08;
      } else if (animState === 'hop') {
        yOff = s * 0.062 + Math.sin(t * 8.5) * s * 0.014;
        rotZ = brow.side === 0 ? 0.12 : brow.baseRotZ + brow.side * 0.2;
      }
      brow.mesh.position.y = brow.baseY + yOff;
      brow.mesh.rotation.z = rotZ;
    }

    // Expressive Mouth scaling & shape ("O" mouth on bump/sneeze, eager grin on racing/drift, cheer on airborne/boost/celebrate)
    if (this.mouthGroup && this.smileMesh && this.oMouthMesh && this.tongueMesh) {
      if (animState === 'bump') {
        this.smileMesh.visible = false;
        this.tongueMesh.visible = false;
        this.oMouthMesh.visible = true;
        const pulse = 1 + Math.sin(t * 16) * 0.12;
        this.mouthGroup.scale.set(1.05 * pulse, 1.15 * pulse, 1);
      } else if (animState === 'sneeze') {
        this.smileMesh.visible = false;
        this.tongueMesh.visible = false;
        this.oMouthMesh.visible = true;
        this.mouthGroup.scale.set(0.75, 0.65 + Math.abs(Math.sin(t * 18)) * 0.45, 1);
      } else if (animState === 'celebrate') {
        this.smileMesh.visible = true;
        this.tongueMesh.visible = true;
        this.oMouthMesh.visible = false;
        const cheer = 1 + Math.abs(Math.sin(t * 7.5)) * 0.12;
        this.mouthGroup.scale.set(1.24 * cheer, 1.28 * cheer, 1);
      } else if (animState === 'hop') {
        this.smileMesh.visible = true;
        this.tongueMesh.visible = true;
        this.oMouthMesh.visible = false;
        const whoop = 1 + Math.abs(Math.sin(t * 9.0)) * 0.1;
        this.mouthGroup.scale.set(1.22 * whoop, 1.28 * whoop, 1);
      } else if (animState === 'wave' || animState === 'happy') {
        this.smileMesh.visible = true;
        this.tongueMesh.visible = true;
        this.oMouthMesh.visible = false;
        const grin = 1 + Math.abs(Math.sin(t * 4.2)) * 0.08;
        this.mouthGroup.scale.set(1.18 * grin, 1.16 * grin, 1);
      } else if (animState === 'airborne') {
        this.smileMesh.visible = true;
        this.tongueMesh.visible = true;
        this.oMouthMesh.visible = false;
        const whoop = 1 + Math.sin(t * 10) * 0.1;
        this.mouthGroup.scale.set(1.2 * whoop, 1.32 * whoop, 1);
      } else if (animState === 'boost') {
        this.smileMesh.visible = true;
        this.tongueMesh.visible = true;
        this.oMouthMesh.visible = false;
        const roar = 1 + Math.abs(Math.sin(t * 16)) * 0.1;
        this.mouthGroup.scale.set(1.32 * roar, 1.24 * roar, 1);
      } else if (animState === 'drift') {
        this.smileMesh.visible = true;
        this.tongueMesh.visible = true;
        this.oMouthMesh.visible = false;
        this.mouthGroup.scale.set(1.18, 0.98, 1);
      } else if (animState === 'racing') {
        this.smileMesh.visible = true;
        this.tongueMesh.visible = true;
        this.oMouthMesh.visible = false;
        const excited = 1 + Math.max(0, Math.sin(t * 6.5)) * 0.14;
        this.mouthGroup.scale.set(1.12 * excited, 1.06, 1);
      } else if (animState === 'walk') {
        this.smileMesh.visible = true;
        this.tongueMesh.visible = true;
        this.oMouthMesh.visible = false;
        const happy = 1 + Math.abs(Math.sin(t * 9.5)) * 0.08;
        this.mouthGroup.scale.set(1.08 * happy, 1.06, 1);
      } else {
        this.smileMesh.visible = true;
        this.tongueMesh.visible = true;
        this.oMouthMesh.visible = false;
        this.mouthGroup.scale.set(1, 1, 1);
      }
    }

    // Reset body transforms smoothly
    let bobY = 0;
    let squashX = 1;
    let squashY = 1;
    let rotX = 0;
    let rotZ = 0;
    let leftLegRotX = 0;
    let rightLegRotX = 0;
    let leftLegY = this.blockSize * 0.08;
    let rightLegY = this.blockSize * 0.08;
    this.leftArm.rotation.y = 0;
    this.rightArm.rotation.y = 0;

    if (animState === 'idle') {
      bobY = Math.sin(t * 3.1) * 0.025 * this.blockSize;
      const stretch = Math.sin(t * 3.1) * 0.035;
      squashY = 1 + stretch;
      squashX = 1 - stretch * 0.5;
      this.leftArm.rotation.z = Math.sin(t * 3.0) * 0.14;
      this.rightArm.rotation.z = -Math.sin(t * 3.0) * 0.14;
      this.leftArm.rotation.x = 0;
      this.rightArm.rotation.x = 0;
      leftLegRotX = Math.sin(t * 3.0) * 0.08;
      rightLegRotX = -Math.sin(t * 3.0) * 0.08;
    } else if (animState === 'walk') {
      const strideAmp = THREE.MathUtils.clamp(Math.abs(moveSpeed), 0.25, 1.45);
      const stride = Math.sin(t * 9.5);
      const stepBounce = Math.abs(stride);
      bobY = stepBounce * 0.068 * this.blockSize * strideAmp;
      squashY = 1 + (stepBounce - 0.5) * 0.055 * strideAmp;
      squashX = 1 - (stepBounce - 0.5) * 0.028 * strideAmp;
      rotX = 0.065 * strideAmp;
      rotZ = Math.cos(t * 9.5) * 0.045 * strideAmp;
      // Counter-swinging arms in opposite phase to legs
      this.leftArm.rotation.z = -0.26;
      this.rightArm.rotation.z = 0.26;
      this.leftArm.rotation.y = stride * 0.48 * strideAmp;
      this.rightArm.rotation.y = stride * 0.48 * strideAmp;
      this.leftArm.rotation.x = -0.18 + stride * 0.16 * strideAmp;
      this.rightArm.rotation.x = -0.18 - stride * 0.16 * strideAmp;
      // Crisp alternating leg stride + foot lift
      leftLegRotX = -0.14 + stride * 0.44 * strideAmp;
      rightLegRotX = -0.14 - stride * 0.44 * strideAmp;
      leftLegY = this.blockSize * 0.08 + Math.max(0, stride) * this.blockSize * 0.055 * strideAmp;
      rightLegY = this.blockSize * 0.08 + Math.max(0, -stride) * this.blockSize * 0.055 * strideAmp;
    } else if (animState === 'wave') {
      const bob = Math.sin(t * 4.2);
      bobY = (0.035 + bob * 0.04) * this.blockSize;
      squashY = 1 + bob * 0.035;
      squashX = 1 - bob * 0.018;
      rotZ = bob * 0.055;
      // Right arm raised high & waving merrily!
      this.rightArm.rotation.z = -1.05 + Math.sin(t * 10.5) * 0.34;
      this.rightArm.rotation.x = -0.24;
      this.rightArm.rotation.y = Math.cos(t * 10.5) * 0.14;
      this.leftArm.rotation.z = -0.22 + Math.sin(t * 3.5) * 0.08;
      this.leftArm.rotation.x = 0;
      leftLegRotX = bob * 0.08;
      rightLegRotX = -bob * 0.08;
    } else if (animState === 'happy') {
      const sway = Math.sin(t * 3.8);
      const bounce = Math.abs(Math.sin(t * 3.8));
      bobY = bounce * 0.048 * this.blockSize;
      squashY = 1 + (bounce - 0.4) * 0.045;
      squashX = 1 - (bounce - 0.4) * 0.022;
      rotZ = sway * 0.045;
      this.leftArm.rotation.z = 0.28 + Math.sin(t * 3.8) * 0.14;
      this.rightArm.rotation.z = -0.28 - Math.sin(t * 3.8) * 0.14;
      this.leftArm.rotation.x = -0.08;
      this.rightArm.rotation.x = -0.08;
      leftLegRotX = sway * 0.1;
      rightLegRotX = -sway * 0.1;
    } else if (animState === 'hop') {
      const leapWave = Math.sin(t * 8.5);
      bobY = (0.12 + Math.abs(leapWave) * 0.08) * this.blockSize;
      squashY = 1.07;
      squashX = 0.95;
      rotX = -0.12;
      rotZ = Math.sin(t * 6.5) * 0.06;
      // Arms raised skyward + tucked legs pose
      this.leftArm.rotation.z = 1.05 + Math.sin(t * 10) * 0.14;
      this.rightArm.rotation.z = -1.05 - Math.sin(t * 10) * 0.14;
      this.leftArm.rotation.x = -0.22;
      this.rightArm.rotation.x = -0.22;
      leftLegRotX = -0.68 + Math.sin(t * 12) * 0.12;
      rightLegRotX = -0.68 - Math.sin(t * 12) * 0.12;
      leftLegY = this.blockSize * 0.16;
      rightLegY = this.blockSize * 0.16;
    } else if (animState === 'racing') {
      bobY = Math.abs(Math.sin(t * 11)) * 0.022 * this.blockSize;
      rotX = 0.08 + Math.sin(t * 11) * 0.025;
      this.leftArm.rotation.x = -0.55 + Math.sin(t * 12) * 0.12;
      this.rightArm.rotation.x = -0.55 - Math.sin(t * 12) * 0.12;
      this.leftArm.rotation.z = -0.22;
      this.rightArm.rotation.z = 0.22;
      // Alternating pedalling rhythm tucked cleanly over the kart floor
      const pedalWave = Math.sin(t * 13);
      leftLegRotX = -0.28 + pedalWave * 0.34;
      rightLegRotX = -0.28 - pedalWave * 0.34;
      leftLegY = this.blockSize * 0.1 + Math.max(0, pedalWave) * this.blockSize * 0.035;
      rightLegY = this.blockSize * 0.1 + Math.max(0, -pedalWave) * this.blockSize * 0.035;
    } else if (animState === 'drift') {
      const leanSign = THREE.MathUtils.clamp(-this.smoothedSteerLook * 0.9, -1, 1);
      bobY = Math.sin(t * 18) * 0.015 * this.blockSize;
      rotX = 0.14;
      rotZ = leanSign * 0.18;
      squashY = 0.96;
      squashX = 1.03;
      this.leftArm.rotation.x = -0.68 - leanSign * 0.18;
      this.rightArm.rotation.x = -0.68 + leanSign * 0.18;
      this.leftArm.rotation.z = -0.32 + leanSign * 0.14;
      this.rightArm.rotation.z = 0.32 + leanSign * 0.14;
      const pedalWave = Math.sin(t * 16);
      leftLegRotX = -0.32 + pedalWave * 0.28;
      rightLegRotX = -0.32 - pedalWave * 0.28;
    } else if (animState === 'airborne') {
      bobY = Math.sin(t * 6.5) * 0.06 * this.blockSize;
      rotX = -0.14;
      rotZ = THREE.MathUtils.clamp(-this.smoothedSteerLook * 0.12, -0.14, 0.14);
      squashY = 1.06;
      squashX = 0.96;
      this.leftArm.rotation.z = 0.92 + Math.sin(t * 11) * 0.22;
      this.rightArm.rotation.z = -0.92 - Math.sin(t * 11) * 0.22;
      this.leftArm.rotation.x = -0.35 + Math.sin(t * 9) * 0.12;
      this.rightArm.rotation.x = -0.35 - Math.sin(t * 9) * 0.12;
      leftLegRotX = -0.38 + Math.sin(t * 10) * 0.24;
      rightLegRotX = -0.38 - Math.sin(t * 10) * 0.24;
    } else if (animState === 'boost') {
      bobY = Math.sin(t * 22) * 0.018 * this.blockSize;
      rotX = 0.18;
      rotZ = THREE.MathUtils.clamp(-this.smoothedSteerLook * 0.1, -0.12, 0.12);
      squashY = 0.94;
      squashX = 1.04;
      this.leftArm.rotation.x = -0.78 + Math.sin(t * 20) * 0.08;
      this.rightArm.rotation.x = -0.78 - Math.sin(t * 20) * 0.08;
      this.leftArm.rotation.z = -0.16;
      this.rightArm.rotation.z = 0.16;
      const pedalFast = Math.sin(t * 22);
      leftLegRotX = -0.36 + pedalFast * 0.38;
      rightLegRotX = -0.36 - pedalFast * 0.38;
      leftLegY = this.blockSize * 0.1 + Math.max(0, pedalFast) * this.blockSize * 0.04;
      rightLegY = this.blockSize * 0.1 + Math.max(0, -pedalFast) * this.blockSize * 0.04;
    } else if (animState === 'celebrate') {
      const bounce = Math.abs(Math.sin(t * 7.5));
      bobY = bounce * 0.22 * this.blockSize;
      squashY = 1 + (bounce - 0.4) * 0.09;
      squashX = 1 - (bounce - 0.4) * 0.045;
      rotZ = Math.sin(t * 5.2) * 0.09;
      this.leftArm.rotation.z = 0.85 + Math.sin(t * 12) * 0.35;
      this.rightArm.rotation.z = -0.85 - Math.sin(t * 12) * 0.35;
      this.leftArm.rotation.x = -0.25;
      this.rightArm.rotation.x = -0.25;
      leftLegRotX = -0.2 + Math.sin(t * 15) * 0.28;
      rightLegRotX = -0.2 - Math.sin(t * 15) * 0.28;
    } else if (animState === 'sneeze') {
      // Classic Nine "Achoo!" wobble
      const sneezeWave = Math.sin(t * 18);
      rotX = -0.14 + sneezeWave * 0.16;
      rotZ = Math.cos(t * 22) * 0.1;
      squashY = 0.94 + Math.abs(sneezeWave) * 0.1;
      squashX = 1.05 - Math.abs(sneezeWave) * 0.05;
      this.leftArm.rotation.z = 0.35;
      this.rightArm.rotation.z = -0.35;
      leftLegRotX = -0.15;
      rightLegRotX = -0.15;
    } else if (animState === 'bump') {
      const wobble = Math.sin(t * 22);
      rotZ = wobble * 0.16;
      rotX = Math.cos(t * 19) * 0.12;
      squashY = 0.92;
      squashX = 1.08;
      this.leftArm.rotation.z = 0.65;
      this.rightArm.rotation.z = -0.65;
      leftLegRotX = -0.25;
      rightLegRotX = 0.15;
    }

    this.leftLegGroup.rotation.x = leftLegRotX;
    this.rightLegGroup.rotation.x = rightLegRotX;
    this.leftLegGroup.position.y = leftLegY;
    this.rightLegGroup.position.y = rightLegY;

    this.bodyGroup.position.y = bobY;
    this.bodyGroup.scale.set(squashX, squashY, squashX);
    this.bodyGroup.rotation.set(rotX, this.currentLookYaw * 0.28, rotZ);

    // Octoblock tentacle wiggle
    for (const tent of this.tentacles) {
      const waveFreq =
        animState === 'boost'
          ? 18
          : animState === 'airborne' || animState === 'celebrate' || animState === 'hop'
            ? 14
            : animState === 'racing' || animState === 'drift' || animState === 'walk'
              ? 11
              : 5;
      const phase = tent.index * 0.75 + (tent.side > 0 ? 0 : Math.PI * 0.5);
      tent.pivot.rotation.z = Math.sin(t * waveFreq + phase) * 0.24 * tent.side;
      tent.pivot.rotation.y = Math.cos(t * waveFreq * 0.8 + phase) * 0.16;
    }

    // Eighteen's speed-bolt wing flutter
    for (let i = 0; i < this.speedBoltWings.length; i++) {
      const wing = this.speedBoltWings[i];
      const side = i === 0 ? -1 : 1;
      const freq =
        animState === 'boost'
          ? 24
          : animState === 'airborne' || animState === 'celebrate' || animState === 'hop'
            ? 18
            : animState === 'racing' || animState === 'drift' || animState === 'walk'
              ? 16
              : 6;
      wing.rotation.y = side * Math.sin(t * freq) * 0.18;
      wing.rotation.z = side * Math.cos(t * freq) * 0.08;
    }

    // Ten's rocket booster flame flicker
    for (let i = 0; i < this.rocketFlames.length; i++) {
      const flame = this.rocketFlames[i];
      const baseScale =
        animState === 'boost'
          ? 1.85
          : animState === 'celebrate' || animState === 'airborne' || animState === 'hop'
            ? 1.55
            : animState === 'racing' || animState === 'drift' || animState === 'walk'
              ? 1.35
              : 0.7;
      const flicker = 0.85 + Math.sin(t * 26 + i * 1.4) * 0.25;
      flame.scale.set(1, baseScale * flicker, 1);
    }

    // Floating Numberling gentle bob
    this.numberling.position.y =
      this.baseNumberlingY + bobY * 0.6 + Math.sin(time * 2.8 + this.phaseOffset) * 0.055;

    // Keep highlighted block scale crisp if highlighted
    if (this.highlightedIndex !== null && this.blockMeshes[this.highlightedIndex]) {
      this.blockMeshes[this.highlightedIndex].scale.set(1.18, 1.18, 1.18);
    }
  }

  public dispose(): void {
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();

    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Sprite) {
        if (obj.geometry && !disposedGeos.has(obj.geometry)) {
          obj.geometry.dispose();
          disposedGeos.add(obj.geometry);
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (mat && !disposedMats.has(mat)) {
            if (
              'map' in mat &&
              mat.map instanceof THREE.Texture &&
              !mat.map.userData?.sharedCached
            ) {
              mat.map.dispose();
            }
            mat.dispose();
            disposedMats.add(mat);
          }
        }
      }
    });

    for (const tex of this.disposableTextures) {
      tex.dispose();
    }
    this.disposableTextures.length = 0;
  }
}
