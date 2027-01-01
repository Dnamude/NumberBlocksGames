import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { isSoftwareGpuDetected } from '../platform/capabilities';
import type { AtmosphereTheme, GameMode, ModelKey, PbrSurfaceKey } from '../types/game';
import { getMaxTextureAnisotropy } from '../utils/textures';

export interface PbrTextureSet {
  albedo: THREE.Texture;
  normal: THREE.Texture;
  roughness: THREE.Texture;
}

export interface AssetUpgradedEvent {
  kind: 'model' | 'pbr' | 'hdri' | 'glb';
  key: string;
}

const CRITICAL_MODEL_KEYS: readonly ModelKey[] = [
  'wheel_sport',
  'wheel_offroad',
  'wheel_f1',
  'wheel_mono',
  'chassis_unicycle',
  'chassis_moto',
  'chassis_trike',
  'chassis_jeep',
  'chassis_cruiser',
  'seat_bucket',
  'steering_gt',
  'handlebar_rally',
  'headlight_round',
  'headlight_square',
];

const RACE_EXTRA_MODEL_KEYS: readonly ModelKey[] = [
  'chassis_rocket',
  'chassis_skate_deck',
  'chassis_limo',
  'spoiler_aero',
  'exhaust_twin',
  'suspension_coil',
  'tree_oak',
  'tree_pine',
  'boulder_split',
  'arch_pillar',
  'barrier_curb',
  'ramp_wedge',
  'trophy_cup',
  'grandstand_crowd',
  'hot_air_balloon',
  'rainbow_arch_prop',
  'waterfall_cliff',
];

const EXPLORE_MODEL_KEYS: readonly ModelKey[] = [
  'tree_oak',
  'tree_pine',
  'boulder_split',
  'arch_pillar',
  'ramp_wedge',
  'trophy_cup',
  'hot_air_balloon',
  'rainbow_arch_prop',
  'waterfall_cliff',
];

const MODEL_KEYS: readonly ModelKey[] = [
  ...CRITICAL_MODEL_KEYS,
  ...RACE_EXTRA_MODEL_KEYS,
];

const SOFTWARE_SKIPPED_MODELS = new Set<ModelKey>([
  'barrier_curb',
  'grandstand_crowd',
  'hot_air_balloon',
  'rainbow_arch_prop',
  'waterfall_cliff',
]);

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

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function loadWithRetry<T>(
  loaderFn: () => Promise<T>,
  label: string,
  baseTimeoutMs: number,
  maxRetries = 2
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const attemptTimeout = Math.round(baseTimeoutMs * (1 + attempt * 0.45));
      return await withTimeout(loaderFn(), attemptTimeout, `${label}#${attempt}`);
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries) {
        // Exponential backoff: 400ms -> 1000ms
        const backoffMs = 400 * Math.pow(2.5, attempt);
        await sleep(backoffMs);
      }
    }
  }
  throw lastError;
}

function cloneTaggedGroup(
  proto: THREE.Group,
  matMap?: Record<string, THREE.Material>,
  options?: { castShadow?: boolean; receiveShadow?: boolean }
): THREE.Group {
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

class AssetLibraryImpl {
  private readonly gltfLoader = new GLTFLoader();
  private readonly textureLoader = new THREE.TextureLoader();
  private readonly rgbeLoader = new RGBELoader();

  constructor() {
    this.gltfLoader.setMeshoptDecoder(MeshoptDecoder);
  }

  private readonly models = new Map<ModelKey, THREE.Group>();
  private readonly modelPromises = new Map<ModelKey, Promise<THREE.Group | null>>();
  private readonly pbrSets = new Map<PbrSurfaceKey, PbrTextureSet>();
  private readonly pbrPromises = new Map<PbrSurfaceKey, Promise<PbrTextureSet | null>>();
  private readonly hdris = new Map<AtmosphereTheme, THREE.DataTexture>();
  private readonly hdriPromises = new Map<AtmosphereTheme, Promise<THREE.DataTexture | null>>();

  // Deduplicated arbitrary-URL GLB cache (shared by ExploreWorld, TrackBuilder, etc.)
  private readonly glbUrlCache = new Map<string, THREE.Group>();
  private readonly glbUrlPromises = new Map<string, Promise<THREE.Group | null>>();

  private readonly readyCallbacks = new Set<() => void>();
  private readonly upgradedCallbacks = new Set<(event: AssetUpgradedEvent) => void>();

  private criticalPromise: Promise<void> | null = null;
  private preloadPromise: Promise<void> | null = null;
  private idleScheduled = false;
  private ready = false;

  private getBaseTimeoutMs(): number {
    const isDesktop =
      typeof window !== 'undefined' &&
      Boolean((window as unknown as { nbDesktop?: unknown }).nbDesktop);
    return isDesktop ? 5500 : 12000;
  }

  private emitUpgraded(kind: AssetUpgradedEvent['kind'], key: string): void {
    const event: AssetUpgradedEvent = { kind, key };
    for (const cb of this.upgradedCallbacks) {
      try {
        cb(event);
      } catch {
        // Isolate listener errors
      }
    }
  }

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

  /**
   * Fires whenever a studio GLB, PBR texture set, HDRI, or cached GLB completes loading
   * (including via retry or background idle prefetch) so active fallback rigs can hot-swap.
   */
  public onAssetUpgraded(cb: (event: AssetUpgradedEvent) => void): () => void {
    this.upgradedCallbacks.add(cb);
    return () => {
      this.upgradedCallbacks.delete(cb);
    };
  }

  private loadModelKey(key: ModelKey): Promise<THREE.Group | null> {
    const existing = this.models.get(key);
    if (existing) return Promise.resolve(existing);

    const inflight = this.modelPromises.get(key);
    if (inflight) return inflight;

    if (isSoftwareGpuDetected() && SOFTWARE_SKIPPED_MODELS.has(key)) {
      return Promise.resolve(null);
    }

    const url = resolvePublicAssetUrl(`models/${key}.glb`);
    const p = loadWithRetry(
      () => this.gltfLoader.loadAsync(url),
      `model:${key}`,
      this.getBaseTimeoutMs(),
      2
    )
      .then((gltf) => {
        const root = gltf.scene;
        root.name = key;
        root.updateMatrixWorld(true);
        tagSharedObject(root);
        this.models.set(key, root);
        this.glbUrlCache.set(url, root);
        this.emitUpgraded('model', key);
        return root;
      })
      .catch(() => {
        this.modelPromises.delete(key);
        return null;
      });

    this.modelPromises.set(key, p);
    return p;
  }

  private loadPbrSurface(surface: PbrSurfaceKey): Promise<PbrTextureSet | null> {
    if (isSoftwareGpuDetected()) return Promise.resolve(null);
    const existing = this.pbrSets.get(surface);
    if (existing) return Promise.resolve(existing);

    const inflight = this.pbrPromises.get(surface);
    if (inflight) return inflight;

    const p = loadWithRetry(
      () =>
        Promise.all([
          this.textureLoader.loadAsync(resolvePublicAssetUrl(`textures/pbr/${surface}/albedo.jpg`)),
          this.textureLoader.loadAsync(resolvePublicAssetUrl(`textures/pbr/${surface}/normal.jpg`)),
          this.textureLoader.loadAsync(resolvePublicAssetUrl(`textures/pbr/${surface}/roughness.jpg`)),
        ]),
      `pbr:${surface}`,
      this.getBaseTimeoutMs(),
      2
    )
      .then(([albedo, normal, roughness]) => {
        const set: PbrTextureSet = {
          albedo: tagSharedTexture(albedo, true),
          normal: tagSharedTexture(normal, false),
          roughness: tagSharedTexture(roughness, false),
        };
        this.pbrSets.set(surface, set);
        this.emitUpgraded('pbr', surface);
        return set;
      })
      .catch(() => {
        this.pbrPromises.delete(surface);
        return null;
      });

    this.pbrPromises.set(surface, p);
    return p;
  }

  private loadHdriTheme(theme: AtmosphereTheme): Promise<THREE.DataTexture | null> {
    if (isSoftwareGpuDetected()) return Promise.resolve(null);
    const existing = this.hdris.get(theme);
    if (existing) return Promise.resolve(existing);

    const inflight = this.hdriPromises.get(theme);
    if (inflight) return inflight;

    const url = resolvePublicAssetUrl(`hdri/${theme}.hdr`);
    const p = loadWithRetry(
      () => this.rgbeLoader.loadAsync(url),
      `hdri:${theme}`,
      this.getBaseTimeoutMs(),
      2
    )
      .then((tex) => {
        tex.mapping = THREE.EquirectangularReflectionMapping;
        tex.userData.sharedAsset = true;
        this.hdris.set(theme, tex);
        this.emitUpgraded('hdri', theme);
        return tex;
      })
      .catch(() => {
        this.hdriPromises.delete(theme);
        return null;
      });

    this.hdriPromises.set(theme, p);
    return p;
  }

  /**
   * Tier 1: Critical title/garage kart chassis, wheels, and primary morning lighting.
   */
  public preloadCritical(): Promise<void> {
    if (this.criticalPromise) return this.criticalPromise;

    const tasks: Array<Promise<unknown>> = [
      ...CRITICAL_MODEL_KEYS.map((k) => this.loadModelKey(k)),
      this.loadHdriTheme('morning'),
      this.loadPbrSurface('asphalt'),
    ];

    this.criticalPromise = Promise.allSettled(tasks).then(() => {
      this.scheduleIdlePrefetch();
    });
    return this.criticalPromise;
  }

  /**
   * Tier 2: Load all models, PBR surfaces, and HDRIs required for the selected game mode.
   */
  public loadModeAssets(mode: GameMode | 'race' | 'garage'): Promise<void> {
    const tasks: Array<Promise<unknown>> = [this.preloadCritical()];

    if (mode === 'explore') {
      for (const k of EXPLORE_MODEL_KEYS) tasks.push(this.loadModelKey(k));
      for (const s of ['grass', 'rock', 'wood', 'stone'] as PbrSurfaceKey[]) {
        tasks.push(this.loadPbrSurface(s));
      }
      for (const theme of HDRI_THEMES) tasks.push(this.loadHdriTheme(theme));
    } else if (mode === 'garage') {
      for (const k of ['chassis_rocket', 'chassis_skate_deck', 'chassis_limo', 'spoiler_aero', 'exhaust_twin', 'suspension_coil'] as ModelKey[]) {
        tasks.push(this.loadModelKey(k));
      }
    } else {
      // Racing modes ('count-cruise', 'rally-math', 'times-share', 'rebuild-rally', 'race')
      for (const k of RACE_EXTRA_MODEL_KEYS) tasks.push(this.loadModelKey(k));
      for (const s of PBR_SURFACES) tasks.push(this.loadPbrSurface(s));
      for (const theme of HDRI_THEMES) tasks.push(this.loadHdriTheme(theme));
    }

    return Promise.allSettled(tasks).then(() => {
      this.scheduleIdlePrefetch();
    });
  }

  /**
   * Tier 3: Gently prefetch remaining assets during browser idle windows.
   */
  public scheduleIdlePrefetch(): void {
    if (this.idleScheduled) return;
    this.idleScheduled = true;

    const runPrefetch = () => {
      const remaining: Array<Promise<unknown>> = [];
      for (const k of MODEL_KEYS) {
        if (!this.models.has(k) && !this.modelPromises.has(k)) {
          remaining.push(this.loadModelKey(k));
        }
      }
      for (const s of PBR_SURFACES) {
        if (!this.pbrSets.has(s) && !this.pbrPromises.has(s)) {
          remaining.push(this.loadPbrSurface(s));
        }
      }
      for (const theme of HDRI_THEMES) {
        if (!this.hdris.has(theme) && !this.hdriPromises.has(theme)) {
          remaining.push(this.loadHdriTheme(theme));
        }
      }
      void Promise.allSettled(remaining);
    };

    const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number })
      .requestIdleCallback;
    if (typeof ric === 'function') {
      ric(runPrefetch, { timeout: 2500 });
    } else {
      window.setTimeout(runPrefetch, 600);
    }
  }

  /**
   * Tiered preload preserving full backwards compatibility with existing `preloadAll()` callers:
   * prioritizes critical title/kart assets first, then loads remaining mode assets with retries.
   */
  public preloadAll(): Promise<void> {
    if (this.preloadPromise) {
      return this.preloadPromise;
    }

    this.preloadPromise = this.preloadCritical()
      .then(() => {
        const secondaryTasks: Array<Promise<unknown>> = [
          ...RACE_EXTRA_MODEL_KEYS.map((k) => this.loadModelKey(k)),
          ...PBR_SURFACES.map((s) => this.loadPbrSurface(s)),
          ...HDRI_THEMES.map((t) => this.loadHdriTheme(t)),
        ];
        return Promise.allSettled(secondaryTasks);
      })
      .then(() => {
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

  /**
   * Deduplicated cached GLB loader (with MeshoptDecoder + 2 automatic exponential-backoff retries)
   * so ExploreWorld and other subsystems share one single GLB cache and loader pipeline.
   */
  public loadGlbCached(
    url: string,
    options?: { timeoutMs?: number; retries?: number }
  ): Promise<THREE.Group | null> {
    const existing = this.glbUrlCache.get(url);
    if (existing) return Promise.resolve(existing);

    const inflight = this.glbUrlPromises.get(url);
    if (inflight) return inflight;

    const timeoutMs = options?.timeoutMs ?? this.getBaseTimeoutMs();
    const retries = options?.retries ?? 2;

    const p = loadWithRetry(() => this.gltfLoader.loadAsync(url), `glb:${url}`, timeoutMs, retries)
      .then((gltf) => {
        const root = gltf.scene;
        root.updateMatrixWorld(true);
        tagSharedObject(root);
        this.glbUrlCache.set(url, root);
        this.emitUpgraded('glb', url);
        return root;
      })
      .catch(() => {
        this.glbUrlPromises.delete(url);
        return null;
      });

    this.glbUrlPromises.set(url, p);
    return p;
  }

  public getGlbCached(url: string): THREE.Group | null {
    return this.glbUrlCache.get(url) ?? null;
  }

  public cloneGlbCached(
    url: string,
    matMap?: Record<string, THREE.Material>,
    options?: { castShadow?: boolean; receiveShadow?: boolean }
  ): THREE.Group | null {
    const proto = this.glbUrlCache.get(url);
    if (!proto) return null;
    return cloneTaggedGroup(proto, matMap, options);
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
    return cloneTaggedGroup(proto, matMap, options);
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
