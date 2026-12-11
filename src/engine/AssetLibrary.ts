import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { isSoftwareGpuDetected } from '../platform/capabilities';
import type { AtmosphereTheme, ModelKey, PbrSurfaceKey } from '../types/game';
import { getMaxTextureAnisotropy } from '../utils/textures';

export interface PbrTextureSet {
  albedo: THREE.Texture;
  normal: THREE.Texture;
  roughness: THREE.Texture;
}

const MODEL_KEYS: readonly ModelKey[] = [
  'wheel_sport',
  'wheel_offroad',
  'wheel_f1',
  'wheel_mono',
  'chassis_unicycle',
  'chassis_moto',
  'chassis_trike',
  'chassis_jeep',
  'chassis_cruiser',
  'chassis_rocket',
  'chassis_skate_deck',
  'chassis_limo',
  'seat_bucket',
  'steering_gt',
  'handlebar_rally',
  'spoiler_aero',
  'exhaust_twin',
  'headlight_round',
  'headlight_square',
  'tree_oak',
  'tree_pine',
  'boulder_split',
  'arch_pillar',
  'barrier_curb',
  'ramp_wedge',
  'trophy_cup',
  'suspension_coil',
  'grandstand_crowd',
  'hot_air_balloon',
  'rainbow_arch_prop',
  'waterfall_cliff',
];

const PBR_SURFACES: readonly PbrSurfaceKey[] = ['asphalt', 'grass', 'rock', 'wood', 'stone'];
const HDRI_THEMES: readonly AtmosphereTheme[] = ['morning', 'sunset', 'starlight'];

export function resolvePublicAssetUrl(relPath: string): string {
  const cleanRel = relPath.replace(/^\/+/, '');
  const base = (import.meta.env.BASE_URL || './').trim();
  if (base === './' || base === '.') {
    try {
      return new URL(cleanRel, document.baseURI).toString();
    } catch {
      return `./${cleanRel}`;
    }
  }
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${cleanRel}`;
}

function tagSharedObject(root: THREE.Object3D): void {
  root.userData.sharedAsset = true;
  root.traverse((node) => {
    node.userData.sharedAsset = true;
    const mesh = node as THREE.Mesh;
    if (mesh.isMesh) {
      if (mesh.geometry) {
        mesh.geometry.userData.sharedAsset = true;
      }
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        if (mat) {
          mat.userData.sharedAsset = true;
        }
      }
    }
  });
}

function tagSharedTexture(tex: THREE.Texture, isColor: boolean): THREE.Texture {
  tex.userData.sharedAsset = true;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = isSoftwareGpuDetected() ? 1 : Math.min(8, getMaxTextureAnisotropy());
  tex.needsUpdate = true;
  return tex;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error(`AssetLibrary timeout (${ms}ms): ${label}`));
    }, ms);
    promise.then(
      (val) => {
        window.clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

class AssetLibraryImpl {
  private readonly gltfLoader = new GLTFLoader();
  private readonly textureLoader = new THREE.TextureLoader();
  private readonly rgbeLoader = new RGBELoader();

  constructor() {
    this.gltfLoader.setMeshoptDecoder(MeshoptDecoder);
  }

  private readonly models = new Map<ModelKey, THREE.Group>();
  private readonly pbrSets = new Map<PbrSurfaceKey, PbrTextureSet>();
  private readonly hdris = new Map<AtmosphereTheme, THREE.DataTexture>();
  private readonly readyCallbacks = new Set<() => void>();

  private preloadPromise: Promise<void> | null = null;
  private ready = false;

  public isReady(): boolean {
    return this.ready;
  }

  public onReady(cb: () => void): () => void {
    if (this.ready) {
      cb();
      return () => {};
    }
    this.readyCallbacks.add(cb);
    return () => {
      this.readyCallbacks.delete(cb);
    };
  }

  public preloadAll(): Promise<void> {
    if (this.preloadPromise) {
      return this.preloadPromise;
    }

    const isDesktop = typeof window !== 'undefined' && Boolean((window as unknown as { nbDesktop?: unknown }).nbDesktop);
    const isSoftware = isSoftwareGpuDetected();
    const timeoutMs = isDesktop ? 4000 : 15000;
    const swSkippedModels = new Set<ModelKey>([
      'barrier_curb',
      'grandstand_crowd',
      'hot_air_balloon',
      'rainbow_arch_prop',
      'waterfall_cliff',
    ]);

    const tasks: Promise<void>[] = [];

    for (const key of MODEL_KEYS) {
      if (isSoftware && swSkippedModels.has(key)) continue;
      const url = resolvePublicAssetUrl(`models/${key}.glb`);
      tasks.push(
        withTimeout(this.gltfLoader.loadAsync(url), timeoutMs, `model:${key}`)
          .then((gltf) => {
            const root = gltf.scene;
            root.name = key;
            tagSharedObject(root);
            this.models.set(key, root);
          })
          .catch(() => {
            // Graceful fallback to procedural geometry
          })
      );
    }

    if (!isSoftware) {
      for (const surface of PBR_SURFACES) {
        tasks.push(
          withTimeout(
            Promise.all([
              this.textureLoader.loadAsync(resolvePublicAssetUrl(`textures/pbr/${surface}/albedo.jpg`)),
              this.textureLoader.loadAsync(resolvePublicAssetUrl(`textures/pbr/${surface}/normal.jpg`)),
              this.textureLoader.loadAsync(resolvePublicAssetUrl(`textures/pbr/${surface}/roughness.jpg`)),
            ]),
            timeoutMs,
            `pbr:${surface}`
          )
            .then(([albedo, normal, roughness]) => {
              this.pbrSets.set(surface, {
                albedo: tagSharedTexture(albedo, true),
                normal: tagSharedTexture(normal, false),
                roughness: tagSharedTexture(roughness, false),
              });
            })
            .catch(() => {
              // Graceful fallback to procedural canvas textures
            })
        );
      }

      for (const theme of HDRI_THEMES) {
        const url = resolvePublicAssetUrl(`hdri/${theme}.hdr`);
        tasks.push(
          withTimeout(this.rgbeLoader.loadAsync(url), timeoutMs, `hdri:${theme}`)
            .then((tex) => {
              tex.mapping = THREE.EquirectangularReflectionMapping;
              tex.userData.sharedAsset = true;
              this.hdris.set(theme, tex);
            })
            .catch(() => {
              // Graceful fallback to procedural studio environment
            })
        );
      }
    }

    this.preloadPromise = Promise.allSettled(tasks).then(() => {
      this.ready = true;
      for (const cb of this.readyCallbacks) {
        try {
          cb();
        } catch {
          // Isolate listener errors
        }
      }
      this.readyCallbacks.clear();
    });

    return this.preloadPromise;
  }

  public getModelScene(key: ModelKey): THREE.Group | null {
    return this.models.get(key) ?? null;
  }

  public getModelClone(
    key: ModelKey,
    matMap?: Record<string, THREE.Material>,
    options?: { castShadow?: boolean; receiveShadow?: boolean }
  ): THREE.Group | null {
    const proto = this.models.get(key);
    if (!proto) return null;

    const clone = proto.clone(true);
    clone.userData.sharedAsset = false;

    const castShadow = options?.castShadow ?? true;
    const receiveShadow = options?.receiveShadow ?? true;

    clone.traverse((node) => {
      node.userData.sharedAsset = false;
      const mesh = node as THREE.Mesh;
      if (!mesh.isMesh) return;

      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
      if (mesh.geometry) {
        mesh.geometry.userData.sharedAsset = true;
      }

      const mapMaterial = (srcMat: THREE.Material): THREE.Material => {
        if (matMap && srcMat.name && matMap[srcMat.name]) {
          return matMap[srcMat.name];
        }
        // Fuzzy prefix fallback (e.g. "Mat_Body.001" -> "Mat_Body")
        if (matMap && srcMat.name) {
          const baseName = srcMat.name.split('.')[0];
          if (matMap[baseName]) {
            return matMap[baseName];
          }
        }
        if (isSoftwareGpuDetected() && srcMat instanceof THREE.MeshPhysicalMaterial) {
          const std = new THREE.MeshStandardMaterial({
            color: srcMat.color.clone(),
            emissive: srcMat.emissive.clone(),
            emissiveIntensity: srcMat.emissiveIntensity,
            roughness: srcMat.roughness,
            metalness: srcMat.metalness,
            map: srcMat.map,
            transparent: srcMat.transparent,
            opacity: srcMat.opacity,
            side: srcMat.side,
            vertexColors: srcMat.vertexColors,
          });
          std.userData.sharedAsset = false;
          return std;
        }
        const cloned = srcMat.clone();
        cloned.userData.sharedAsset = false;
        return cloned;
      };

      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map(mapMaterial);
      } else if (mesh.material) {
        mesh.material = mapMaterial(mesh.material);
      }
    });

    return clone;
  }

  public getExtractedSubGeometry(key: ModelKey, meshName: string): THREE.BufferGeometry | null {
    const proto = this.models.get(key);
    if (!proto) return null;

    const targetLower = meshName.toLowerCase();
    let found: THREE.BufferGeometry | null = null;
    proto.traverse((node) => {
      if (found) return;
      const mesh = node as THREE.Mesh;
      if (mesh.isMesh && mesh.geometry) {
        const nameLower = (mesh.name || '').toLowerCase();
        if (nameLower === targetLower || nameLower.startsWith(targetLower)) {
          mesh.geometry.userData.sharedAsset = true;
          found = mesh.geometry;
        }
      }
    });
    return found;
  }

  public getPbrSet(surface: PbrSurfaceKey): PbrTextureSet | null {
    return this.pbrSets.get(surface) ?? null;
  }

  public getHdri(theme: AtmosphereTheme): THREE.DataTexture | null {
    return this.hdris.get(theme) ?? null;
  }

  public isSharedAsset(
    obj: THREE.Object3D | THREE.BufferGeometry | THREE.Texture | THREE.Material | null | undefined
  ): boolean {
    if (!obj) return false;
    return Boolean((obj as { userData?: { sharedAsset?: boolean } }).userData?.sharedAsset);
  }
}

export const AssetLibrary = new AssetLibraryImpl();
