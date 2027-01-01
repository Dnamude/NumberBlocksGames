import * as THREE from 'three';
import * as PP from 'postprocessing';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import {
  AtmosphereTheme,
  DesktopQualityTier,
  detectSoftwareRenderer,
  IS_DESKTOP_EDITION,
  setSoftwareGpuDetected,
} from '../platform/capabilities';
import type { CourseLayoutSetting, WeatherSetting } from '../types/game';
import { setMaxTextureAnisotropy } from '../utils/textures';
import { AssetLibrary } from './AssetLibrary';
import { RallyTrack } from './TrackBuilder';
import { UltraGraphicsPipeline } from './UltraGraphicsPipeline';

interface CloudEntry {
  scale: number;
  speed: number;
  baseY: number;
  phase: number;
  angle: number;
  radius: number;
}

interface BalloonEntry {
  group: THREE.Group;
  speed: number;
  baseY: number;
  phase: number;
  angle: number;
  radius: number;
  spinSpeed: number;
}

interface MountainRingEntry {
  mesh: THREE.Mesh;
  segments: number;
  rows: number;
  minHeight: number;
  maxHeight: number;
  ridgeHeights: Float32Array;
  material: THREE.MeshStandardMaterial;
}

interface RainDropEntry {
  x: number;
  y: number;
  z: number;
  speed: number;
  scaleY: number;
}

function probeSoftwareGpu(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const c = document.createElement('canvas');
    c.width = 1;
    c.height = 1;
    const gl =
      c.getContext('webgl2', { antialias: false }) ||
      c.getContext('webgl', { antialias: false });
    if (!gl) return false;
    const isSw = detectSoftwareRenderer(gl);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return isSw;
  } catch {
    return false;
  }
}

export class SceneManager {
  public scene: THREE.Scene;
  public camera: THREE.PerspectiveCamera;
  public renderer: THREE.WebGLRenderer;
  public sunLight: THREE.DirectionalLight;

  private hemiLight: THREE.HemisphereLight;
  private fillLight: THREE.DirectionalLight;
  private skyDome: THREE.Mesh;
  private sunFlareSprite: THREE.Sprite;
  private rainbowGroup: THREE.Group;
  private mountainsGroup: THREE.Group;
  private mountainRings: MountainRingEntry[] = [];
  private clouds: CloudEntry[] = [];
  private cloudsGroup: THREE.Group;
  private cloudPuffMesh: THREE.InstancedMesh | null = null;
  private readonly cloudDummy = new THREE.Object3D();
  private readonly cloudMat4 = new THREE.Matrix4();
  private cloudPuffLocalMatrices: THREE.Matrix4[] = [];
  private balloons: BalloonEntry[] = [];
  private balloonsGroup: THREE.Group;
  private rainMesh: THREE.InstancedMesh | null = null;
  private rainDrops: RainDropEntry[] = [];
  private readonly rainDummy = new THREE.Object3D();
  private static readonly activeInstances = new Set<SceneManager>();

  private envRT: THREE.WebGLRenderTarget | null = null;
  private readonly hdriEnvCache = new Map<AtmosphereTheme, THREE.WebGLRenderTarget>();
  private composer: PP.EffectComposer | null = null;
  private bloomEffect: PP.BloomEffect | null = null;
  private ultraPipeline: UltraGraphicsPipeline | null = null;
  private targetBloomStrength = 0.22;
  private currentTheme: AtmosphereTheme = 'morning';
  private currentBiome: CourseLayoutSetting = 'classic';
  private currentWeather: WeatherSetting = 'clear';
  private desktopQuality: DesktopQualityTier = 'ultra';
  private isSoftwareGpu = false;
  private readonly raceFog = new THREE.Fog('#88D4FF', 280, 860);

  private shakeIntensity = 0;
  private shakeDuration = 0;
  private shakeElapsed = 0;

  private readonly sunOffset = new THREE.Vector3(48, 72, 34);
  private readonly sunScreenTemp = new THREE.Vector3();
  private readonly shadowLightDir = new THREE.Vector3(0.48, 0.72, 0.34).normalize();
  private readonly shadowLightRight = new THREE.Vector3(1, 0, 0);
  private readonly shadowLightUp = new THREE.Vector3(0, 1, 0);
  private readonly shadowSnappedTarget = new THREE.Vector3();

  private readonly desiredCamPos = new THREE.Vector3();
  private readonly desiredLookAt = new THREE.Vector3();
  // Clean un-shaken smoothed camera follow state (shake is applied strictly as final post-follow offset!)
  private readonly followCamPos = new THREE.Vector3();
  private readonly currentLookAt = new THREE.Vector3();
  private readonly finalLookAtTemp = new THREE.Vector3();
  private readonly tempVecA = new THREE.Vector3();
  private readonly tempVecB = new THREE.Vector3();
  private readonly tempVecC = new THREE.Vector3();
  private readonly worldUp = new THREE.Vector3(0, 1, 0);
  private readonly desiredCamUp = new THREE.Vector3(0, 1, 0);
  private readonly currentCamUp = new THREE.Vector3(0, 1, 0);

  // Race corner look-ahead (4-6m) & Explore manual orbit / collision / Calm Camera state
  private readonly prevRaceFwd = new THREE.Vector3(0, 0, 1);
  private hasPrevRaceFwd = false;
  private smoothedTurnRate = 0;
  private orbitYawOffset = 0;
  private orbitPitchOffset = 0;
  private orbitIdleTimer = 0;
  private calmCamera = false;
  private reducedMotionMedia: MediaQueryList | null = null;
  private readonly handleReducedMotionChange = (e: MediaQueryListEvent): void => {
    this.calmCamera = e.matches;
  };
  private terrainHeightProvider: ((x: number, z: number) => number) | null = null;
  private cameraCollisionResolver:
    | ((targetPos: THREE.Vector3, desiredCamPos: THREE.Vector3, outPos: THREE.Vector3) => void)
    | null = null;
  private cameraObstacleGroup: THREE.Object3D | null = null;
  private readonly camRaycaster = new THREE.Raycaster();
  private readonly camRayOrigin = new THREE.Vector3();
  private readonly camRayDir = new THREE.Vector3();
  private readonly camResolvedPos = new THREE.Vector3();
  private smoothedCamClearDist = 12;

  // WebGL context-loss recovery hooks (B13)
  private contextLost = false;
  private readonly contextLostListeners = new Set<() => void>();
  private readonly contextRestoredListeners = new Set<() => void>();
  private readonly handleContextLost = (event: Event): void => {
    event.preventDefault();
    this.contextLost = true;
    for (const cb of this.contextLostListeners) {
      try {
        cb();
      } catch {
        // Isolate listener error
      }
    }
  };
  private readonly handleContextRestored = (): void => {
    this.contextLost = false;
    this.recoverFromContextRestore();
    for (const cb of this.contextRestoredListeners) {
      try {
        cb();
      } catch {
        // Isolate listener error
      }
    }
  };

  private cameraInitialized = false;
  private disposed = false;

  constructor(
    canvas: HTMLCanvasElement,
    initialTheme: AtmosphereTheme = 'morning',
    initialQuality: DesktopQualityTier = 'ultra'
  ) {
    this.scene = new THREE.Scene();
    this.currentTheme = initialTheme;
    // Crisp far-horizon linear fog: 0% fog from 0m to 260m so all karts, track, trees & gates are crystal clear!
    this.scene.fog = this.raceFog;

    const width = Math.max(window.visualViewport?.width || window.innerWidth, 1);
    const height = Math.max(window.visualViewport?.height || window.innerHeight, 1);
    const aspect = width / height;
    const initialPortraitFactor = THREE.MathUtils.clamp((1.0 - aspect) / 0.55, 0, 1);
    const initialFov = 58 + initialPortraitFactor * 14;
    this.camera = new THREE.PerspectiveCamera(initialFov, aspect, 0.3, 1400);
    this.camera.position.set(0, 64, -18);

    const probedSoftware = probeSoftwareGpu();
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !probedSoftware,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      this.reducedMotionMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.calmCamera = this.reducedMotionMedia.matches;
      this.reducedMotionMedia.addEventListener?.('change', this.handleReducedMotionChange);
    }
    const gl = this.renderer.getContext();
    this.isSoftwareGpu = detectSoftwareRenderer(gl) || probedSoftware;
    setSoftwareGpuDetected(this.isSoftwareGpu);
    this.desktopQuality = this.isSoftwareGpu ? 'balanced' : initialQuality;
    // Skip synchronous gl.getProgramInfoLog/getShaderInfoLog/getProgramParameter pipeline stalls in production
    this.renderer.debug.checkShaderErrors = false;

    this.renderer.setPixelRatio(this.getEffectivePixelRatio());
    this.renderer.setSize(width, height, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // AgX preserves vivid Pixar toy-plastic chroma on bright yellow/red/blue Numberblocks without ACES hue shift!
    this.renderer.toneMapping = THREE.AgXToneMapping;
    this.renderer.toneMappingExposure = 1.00;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = this.isSoftwareGpu
      ? THREE.BasicShadowMap
      : THREE.PCFSoftShadowMap;

    const maxHwAniso = this.renderer.capabilities.getMaxAnisotropy();
    setMaxTextureAnisotropy(
      this.isSoftwareGpu
        ? 1
        : IS_DESKTOP_EDITION
          ? Math.min(16, maxHwAniso)
          : Math.min(4, maxHwAniso)
    );

    // Procedural HDR Sunlit Numberland Studio Environment Map for rich clearcoat & chrome reflections
    this.envRT = this.createStudioEnvironmentMap();
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.50;

    // Rich Pixar sunlit Numberland lighting with crisp shadow contrast
    this.hemiLight = new THREE.HemisphereLight('#7AD2FF', '#2E7D32', 0.56);
    this.scene.add(this.hemiLight);

    const shadowRes = this.getShadowMapSize(this.desktopQuality);
    const shadowHalf = this.getShadowFrustumHalf(this.desktopQuality);
    this.sunLight = new THREE.DirectionalLight('#FFF3CC', 2.20);
    this.sunLight.position.copy(this.sunOffset);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = shadowRes;
    this.sunLight.shadow.mapSize.height = shadowRes;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = IS_DESKTOP_EDITION ? 240 : 210;
    this.sunLight.shadow.camera.left = -shadowHalf;
    this.sunLight.shadow.camera.right = shadowHalf;
    this.sunLight.shadow.camera.top = shadowHalf;
    this.sunLight.shadow.camera.bottom = -shadowHalf;
    this.sunLight.shadow.bias = -0.0003;
    this.sunLight.shadow.normalBias = 0.018;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.fillLight = new THREE.DirectionalLight('#FFD180', 0.38);
    this.fillLight.position.set(-40, 26, -38);
    this.scene.add(this.fillLight);

    // Sky dome + warm golden sun halo flare (tagged skipAO so GTAO never shades sky!)
    this.skyDome = this.createSkyDome();
    this.skyDome.userData.skipAO = true;
    this.scene.add(this.skyDome);

    this.sunFlareSprite = this.createSunFlareSprite();
    this.sunFlareSprite.userData.skipAO = true;
    this.scene.add(this.sunFlareSprite);

    // Rainbow arc across the Numberland horizon
    this.rainbowGroup = this.createRainbowArc();
    this.rainbowGroup.traverse((o) => {
      o.userData.skipAO = true;
    });
    this.scene.add(this.rainbowGroup);

    // Distant sculpted snow-capped Numberland mountain ridge rings
    this.mountainsGroup = this.createMountains();
    this.scene.add(this.mountainsGroup);

    // 18 stylized puffy 3D clouds
    this.cloudsGroup = new THREE.Group();
    this.createClouds(18);
    this.cloudsGroup.traverse((o) => {
      o.userData.skipAO = true;
    });
    this.scene.add(this.cloudsGroup);

    // 4 stylized colorful striped hot-air balloons drifting across the Numberland sky
    this.balloonsGroup = new THREE.Group();
    this.createHotAirBalloons();
    this.scene.add(this.balloonsGroup);

    // Lightweight 320-streak sunshower rain system (visible only when weather === 'sunshower')
    this.createRainStreaks();

    // Post-processing: full Desktop Ultra multi-pass pipeline on Desktop, lean HDR Bloom on Web/Mobile
    if (IS_DESKTOP_EDITION) {
      try {
        this.ultraPipeline = new UltraGraphicsPipeline(
          this.renderer,
          this.scene,
          this.camera,
          width,
          height,
          this.desktopQuality
        );
      } catch {
        this.ultraPipeline = null;
        this.rebuildWebPostProcessing(width, height);
      }
    } else {
      this.rebuildWebPostProcessing(width, height);
    }

    SceneManager.activeInstances.add(this);
    if (AssetLibrary.isReady()) {
      this.applyLoadedHdris();
    } else {
      this.setAtmosphereTheme(initialTheme);
    }
  }

  public static applyLoadedHdrisToAll(): void {
    for (const instance of SceneManager.activeInstances) {
      instance.applyLoadedHdris();
    }
  }

  private ensureHdriForTheme(theme: AtmosphereTheme): THREE.WebGLRenderTarget | null {
    if (this.disposed || this.isSoftwareGpu) return null;
    if (this.hdriEnvCache.has(theme)) {
      return this.hdriEnvCache.get(theme) ?? null;
    }
    const hdrTex = AssetLibrary.getHdri(theme);
    if (!hdrTex) return null;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    try {
      pmrem.compileEquirectangularShader();
      const rt = pmrem.fromEquirectangular(hdrTex);
      this.hdriEnvCache.set(theme, rt);
      return rt;
    } finally {
      pmrem.dispose();
    }
  }

  public applyLoadedHdris(): void {
    if (this.disposed) return;
    this.ensureHdriForTheme(this.currentTheme);
    this.setAtmosphereTheme(this.currentTheme);
  }

  public setFogEnabled(enabled: boolean): void {
    this.scene.fog = enabled ? this.raceFog : null;
  }

  private getEffectivePixelRatio(): number {
    const nativeDpr = window.devicePixelRatio || 1;
    if (this.isSoftwareGpu) {
      return 0.65;
    }
    if (IS_DESKTOP_EDITION) {
      if (this.desktopQuality === 'ultra') return Math.min(nativeDpr, 2);
      if (this.desktopQuality === 'high') return Math.min(nativeDpr, 1.5);
      return Math.min(nativeDpr, 1.25);
    }
    if (this.desktopQuality === 'ultra') return Math.min(nativeDpr, 1.5);
    if (this.desktopQuality === 'high') return Math.min(nativeDpr, 1.35);
    return Math.min(nativeDpr, 1.0);
  }

  private getShadowMapSize(tier: DesktopQualityTier): number {
    if (this.isSoftwareGpu) return 512;
    if (IS_DESKTOP_EDITION) {
      if (tier === 'ultra') return 4096;
      if (tier === 'high') return 2048;
      return 1024;
    }
    if (tier === 'ultra') return 2048;
    if (tier === 'high') return 1536;
    return 1024;
  }

  private getShadowFrustumHalf(tier: DesktopQualityTier): number {
    if (this.isSoftwareGpu) return 24;
    if (IS_DESKTOP_EDITION) {
      // Tight frustum around player gives ~1.3-2.9cm texels with light-space snapping!
      return tier === 'ultra' ? 28 : 32;
    }
    return 26;
  }

  public setDesktopQuality(tier: DesktopQualityTier): void {
    const effectiveTier = this.isSoftwareGpu ? 'balanced' : tier;
    this.desktopQuality = effectiveTier;

    const width = Math.max(window.visualViewport?.width || window.innerWidth, 1);
    const height = Math.max(window.visualViewport?.height || window.innerHeight, 1);
    this.renderer.setPixelRatio(this.getEffectivePixelRatio());
    this.renderer.setSize(width, height, false);

    const nextShadowSize = this.getShadowMapSize(effectiveTier);
    const nextShadowHalf = this.getShadowFrustumHalf(effectiveTier);
    const shadowCam = this.sunLight.shadow.camera;
    if (shadowCam.right !== nextShadowHalf) {
      shadowCam.left = -nextShadowHalf;
      shadowCam.right = nextShadowHalf;
      shadowCam.top = nextShadowHalf;
      shadowCam.bottom = -nextShadowHalf;
      shadowCam.updateProjectionMatrix();
    }
    if (this.sunLight.shadow.mapSize.width !== nextShadowSize) {
      this.sunLight.shadow.mapSize.set(nextShadowSize, nextShadowSize);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }

    if (this.ultraPipeline) {
      this.ultraPipeline.applyQualityTier(effectiveTier);
    } else {
      this.rebuildWebPostProcessing(width, height);
    }
  }

  public getDesktopQuality(): DesktopQualityTier {
    return this.desktopQuality;
  }

  public isRunningSoftwareGpu(): boolean {
    return this.isSoftwareGpu;
  }

  public isContextLost(): boolean {
    return this.contextLost;
  }

  public onContextLost(cb: () => void): () => void {
    this.contextLostListeners.add(cb);
    return () => {
      this.contextLostListeners.delete(cb);
    };
  }

  public onContextRestored(cb: () => void): () => void {
    this.contextRestoredListeners.add(cb);
    return () => {
      this.contextRestoredListeners.delete(cb);
    };
  }

  private recoverFromContextRestore(): void {
    if (this.disposed) return;

    // Dispose stale GPU handles and rebuild PMREM environments, shadow maps, and post-processing
    if (this.envRT) {
      this.envRT.dispose();
      this.envRT = null;
    }
    for (const rt of this.hdriEnvCache.values()) {
      rt.dispose();
    }
    this.hdriEnvCache.clear();

    try {
      this.envRT = this.createStudioEnvironmentMap();
      this.scene.environment = this.envRT.texture;
    } catch {
      this.envRT = null;
    }

    this.sunLight.shadow.map?.dispose();
    this.sunLight.shadow.map = null;

    const width = Math.max(window.visualViewport?.width || window.innerWidth, 1);
    const height = Math.max(window.visualViewport?.height || window.innerHeight, 1);

    if (this.ultraPipeline) {
      this.ultraPipeline.dispose();
      this.ultraPipeline = null;
      try {
        this.ultraPipeline = new UltraGraphicsPipeline(
          this.renderer,
          this.scene,
          this.camera,
          width,
          height,
          this.desktopQuality
        );
      } catch {
        this.ultraPipeline = null;
        this.rebuildWebPostProcessing(width, height);
      }
    } else {
      this.rebuildWebPostProcessing(width, height);
    }

    this.applyAtmosphereVisuals();
    this.resize();
  }

  public setCinemaParams(boostFactor: number, focusDist: number, bokehAperture: number): void {
    this.ultraPipeline?.setCinemaParams(boostFactor, focusDist, bokehAperture);
  }

  public recordFrameTime(ms: number): void {
    this.ultraPipeline?.recordFrameTime(ms);
  }

  public getSunDirection(out?: THREE.Vector3): THREE.Vector3 {
    const target = out ?? new THREE.Vector3();
    return target.copy(this.sunOffset).normalize();
  }

  public capturePosterDataUrl(): string {
    if (this.disposed || this.contextLost) return '';
    // Synchronous render-before-capture works cleanly without preserveDrawingBuffer: true
    this.render();
    return this.renderer.domElement.toDataURL('image/png');
  }

  /**
   * Renders a true offscreen high-resolution poster (default 3840x2160 4K) with AgX tone mapping
   * and Pixar saturation lift (1.16), independent of live viewport size (fixes B24).
   */
  public captureHighResPoster(width = 3840, height = 2160): string {
    if (this.disposed || this.contextLost) return '';

    const maxDim = Math.max(1024, Math.min(this.renderer.capabilities.maxTextureSize || 4096, 8192));
    const reqW = Math.max(1, Math.round(width));
    const reqH = Math.max(1, Math.round(height));
    const clampScale = Math.min(1, maxDim / Math.max(reqW, reqH));
    const targetW = Math.max(1, Math.floor(reqW * clampScale));
    const targetH = Math.max(1, Math.floor(reqH * clampScale));

    const prevAspect = this.camera.aspect;
    const prevToneMapping = this.renderer.toneMapping;
    const prevExposure = this.renderer.toneMappingExposure;
    const prevRenderTarget = this.renderer.getRenderTarget();
    const isWebGL2 = this.renderer.capabilities.isWebGL2;

    const hdrRT = new THREE.WebGLRenderTarget(targetW, targetH, {
      type: THREE.HalfFloatType,
      samples: isWebGL2 && !this.isSoftwareGpu ? 4 : 0,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });
    const tonemappedRT = new THREE.WebGLRenderTarget(targetW, targetH, {
      type: THREE.UnsignedByteType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });
    const finalRT = new THREE.WebGLRenderTarget(targetW, targetH, {
      type: THREE.UnsignedByteType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });
    const outputPass = new OutputPass();
    outputPass.renderToScreen = false;

    const satMat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: tonemappedRT.texture },
        uSaturation: { value: 1.16 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform float uSaturation;
        varying vec2 vUv;
        void main() {
          vec4 tex = texture2D(tDiffuse, vUv);
          float luma = dot(tex.rgb, vec3(0.2126, 0.7152, 0.0722));
          vec3 col = clamp(mix(vec3(luma), tex.rgb, uSaturation), 0.0, 1.0);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      depthTest: false,
      depthWrite: false,
    });
    const satQuad = new FullScreenQuad(satMat);

    try {
      this.camera.aspect = targetW / targetH;
      this.camera.updateProjectionMatrix();

      // 1. Render scene linear HDR at true target resolution (up to 3840x2160)
      this.renderer.toneMapping = THREE.NoToneMapping;
      this.renderer.setRenderTarget(hdrRT);
      this.renderer.clear(true, true, true);
      this.renderer.render(this.scene, this.camera);

      // 2. Apply AgX tone mapping + sRGB transfer
      this.renderer.toneMapping = THREE.AgXToneMapping;
      this.renderer.toneMappingExposure = this.getThemeExposure(this.currentTheme);
      outputPass.render(this.renderer, tonemappedRT, hdrRT, 0, false);

      // 3. Apply subtle Pixar 1.16 chroma lift
      this.renderer.setRenderTarget(finalRT);
      satQuad.render(this.renderer);

      // 4. Read RGBA pixels & flip Y onto an offscreen 2D canvas
      const pixels = new Uint8Array(targetW * targetH * 4);
      this.renderer.readRenderTargetPixels(finalRT, 0, 0, targetW, targetH, pixels);

      const outCanvas = document.createElement('canvas');
      outCanvas.width = targetW;
      outCanvas.height = targetH;
      const ctx = outCanvas.getContext('2d');
      if (!ctx) {
        return this.capturePosterDataUrl();
      }
      const imgData = ctx.createImageData(targetW, targetH);
      const rowBytes = targetW * 4;
      for (let y = 0; y < targetH; y++) {
        const srcRow = (targetH - 1 - y) * rowBytes;
        const dstRow = y * rowBytes;
        imgData.data.set(pixels.subarray(srcRow, srcRow + rowBytes), dstRow);
      }
      ctx.putImageData(imgData, 0, 0);
      return outCanvas.toDataURL('image/png');
    } catch {
      return this.capturePosterDataUrl();
    } finally {
      this.camera.aspect = prevAspect;
      this.camera.updateProjectionMatrix();
      this.renderer.toneMapping = prevToneMapping;
      this.renderer.toneMappingExposure = prevExposure;
      this.renderer.setRenderTarget(prevRenderTarget);
      satQuad.dispose();
      satMat.dispose();
      outputPass.dispose();
      hdrRT.dispose();
      tonemappedRT.dispose();
      finalRT.dispose();
    }
  }

  public setCourseBiome(layout: CourseLayoutSetting): void {
    if (this.disposed) return;
    this.currentBiome = layout;
    this.applyAtmosphereVisuals();
  }

  public setWeather(weather: WeatherSetting): void {
    if (this.disposed) return;
    this.currentWeather = weather;
    if (this.rainMesh) {
      this.rainMesh.visible = weather === 'sunshower';
    }
    this.applyAtmosphereVisuals();
  }

  public setAtmosphereTheme(theme: AtmosphereTheme): void {
    this.currentTheme = theme;
    this.applyAtmosphereVisuals();
  }

  private getThemeExposure(theme: AtmosphereTheme): number {
    if (theme === 'sunset') return 0.98;
    if (theme === 'starlight') return 1.02;
    return 1.00;
  }

  private applyAtmosphereVisuals(): void {
    const theme = this.currentTheme;
    const biome = this.currentBiome;
    const isSunshower = this.currentWeather === 'sunshower';
    const skyMat = this.skyDome.material as THREE.ShaderMaterial;
    const u = skyMat.uniforms;

    const hdriRT = this.ensureHdriForTheme(theme);
    const hasHdri = Boolean(hdriRT);
    this.scene.environment = hdriRT ? hdriRT.texture : (this.envRT?.texture ?? null);

    if (theme === 'sunset') {
      this.sunOffset.set(74, 28, 62);
      this.sunLight.color.set('#FFA05C');
      this.sunLight.intensity = 2.15;
      this.hemiLight.color.set('#F59A84');
      this.hemiLight.groundColor.set('#3A4E36');
      this.hemiLight.intensity = hasHdri ? 0.40 : 0.48;
      this.fillLight.color.set('#8E7CE6');
      this.fillLight.intensity = 0.40;
      this.scene.environmentIntensity = 0.44;
      this.renderer.toneMappingExposure = 0.98;
      this.raceFog.color.set('#E88A66');
      this.raceFog.near = 260;
      this.raceFog.far = 820;
      this.sunFlareSprite.visible = true;
      (this.sunFlareSprite.material as THREE.SpriteMaterial).opacity = 0.58;
      this.rainbowGroup.visible = true;

      if (u) {
        u.topColor.value.set('#1E1B5E');
        u.midColor.value.set('#B8426B');
        u.horizonColor.value.set('#FF9A52');
        u.groundColor.value.set('#4A6238');
        u.sunColor.value.set('#FFCF86');
        u.cloudColor.value.set('#FFD0B4');
        u.sunDir.value.copy(this.sunOffset).normalize();
        if (u.uStarlightMix) u.uStarlightMix.value = 0.0;
        if (u.uSunsetMix) u.uSunsetMix.value = 1.0;
      }
    } else if (theme === 'starlight') {
      this.sunOffset.set(-45, 58, 52);
      this.sunLight.color.set('#A8CEFF');
      this.sunLight.intensity = 1.05;
      this.hemiLight.color.set('#3E54B5');
      this.hemiLight.groundColor.set('#142340');
      this.hemiLight.intensity = hasHdri ? 0.34 : 0.42;
      this.fillLight.color.set('#6675F0');
      this.fillLight.intensity = 0.36;
      this.scene.environmentIntensity = hasHdri ? 0.40 : 0.32;
      this.renderer.toneMappingExposure = 1.02;
      this.raceFog.color.set('#101B3C');
      this.raceFog.near = 265;
      this.raceFog.far = 840;
      this.sunFlareSprite.visible = false;
      this.rainbowGroup.visible = true;

      if (u) {
        u.topColor.value.set('#050B1F');
        u.midColor.value.set('#0E1F4D');
        u.horizonColor.value.set('#1F3973');
        u.groundColor.value.set('#101D38');
        u.sunColor.value.set('#C6E2FF');
        u.cloudColor.value.set('#4A5F9E');
        u.auroraColorA.value.set('#1DE9B6');
        u.auroraColorB.value.set('#B94DFF');
        u.sunDir.value.copy(this.sunOffset).normalize();
        if (u.uStarlightMix) u.uStarlightMix.value = 1.0;
        if (u.uSunsetMix) u.uSunsetMix.value = 0.0;
      }
    } else {
      // Sunny Morning (default canonical Mount Numberland)
      this.sunOffset.set(48, 72, 34);
      this.sunLight.color.set('#FFF3CC');
      this.sunLight.intensity = hasHdri ? 2.10 : 2.20;
      this.hemiLight.color.set('#7AD2FF');
      this.hemiLight.groundColor.set('#2E7D32');
      this.hemiLight.intensity = hasHdri ? 0.46 : 0.56;
      this.fillLight.color.set('#FFD180');
      this.fillLight.intensity = 0.38;
      this.scene.environmentIntensity = hasHdri ? 0.46 : 0.50;
      this.renderer.toneMappingExposure = 1.00;
      this.raceFog.color.set('#88D4FF');
      this.raceFog.near = 280;
      this.raceFog.far = 860;
      this.sunFlareSprite.visible = true;
      (this.sunFlareSprite.material as THREE.SpriteMaterial).opacity = 0.50;
      this.rainbowGroup.visible = true;

      if (u) {
        u.topColor.value.set('#0E6ED6');
        u.midColor.value.set('#34B8F7');
        u.horizonColor.value.set('#BCEBFF');
        u.groundColor.value.set('#47B34B');
        u.sunColor.value.set('#FFF6D0');
        u.cloudColor.value.set('#FFFFFF');
        u.sunDir.value.copy(this.sunOffset).normalize();
        if (u.uStarlightMix) u.uStarlightMix.value = 0.0;
        if (u.uSunsetMix) u.uSunsetMix.value = 0.0;
      }
    }

    // Harmonize 3D puffy cloud meshes with active Time-of-Day atmosphere
    if (this.cloudPuffMesh) {
      const cloudMat = this.cloudPuffMesh.material as THREE.MeshStandardMaterial;
      if (theme === 'sunset') {
        cloudMat.color.set('#FFE2CC');
        cloudMat.emissive.set('#C96858');
        cloudMat.emissiveIntensity = 0.08;
      } else if (theme === 'starlight') {
        cloudMat.color.set('#5268A6');
        cloudMat.emissive.set('#1E2D5E');
        cloudMat.emissiveIntensity = 0.10;
      } else {
        cloudMat.color.set('#FFFFFF');
        cloudMat.emissive.set('#D8F3FF');
        cloudMat.emissiveIntensity = 0.05;
      }
    }

    // Apply Course Biome palette & theme-calibrated mountain/cloud-bank rings
    if (biome === 'grand-prix') {
      // Switchback GP: Red-Rock Canyon ridges calibrated per Time-of-Day
      if (theme === 'sunset') {
        if (this.mountainRings[0]) {
          this.recolorMountainRing(this.mountainRings[0], '#5C2A3E', '#A64638', '#F09458', false);
        }
        if (this.mountainRings[1]) {
          this.recolorMountainRing(this.mountainRings[1], '#6E324A', '#C25644', '#FFB670', false);
        }
        this.raceFog.color.lerp(new THREE.Color('#E89262'), 0.35);
        this.hemiLight.groundColor.set('#7A3D28');
        if (u) {
          u.horizonColor.value.lerp(new THREE.Color('#FFB26E'), 0.30);
          u.groundColor.value.set('#8F4429');
        }
      } else if (theme === 'starlight') {
        if (this.mountainRings[0]) {
          this.recolorMountainRing(this.mountainRings[0], '#1E1736', '#382852', '#6E5C8C', false);
        }
        if (this.mountainRings[1]) {
          this.recolorMountainRing(this.mountainRings[1], '#281E45', '#4A3466', '#8673A8', false);
        }
        this.raceFog.color.lerp(new THREE.Color('#2A1E44'), 0.35);
        this.hemiLight.groundColor.set('#3A2322');
      } else {
        if (this.mountainRings[0]) {
          this.recolorMountainRing(this.mountainRings[0], '#9C4A28', '#C46A41', '#E89B63', false);
        }
        if (this.mountainRings[1]) {
          this.recolorMountainRing(this.mountainRings[1], '#C46A41', '#E89B63', '#FDE68A', false);
        }
        this.raceFog.color.set('#F5CA8C');
        this.raceFog.near = 250;
        this.raceFog.far = 820;
        this.hemiLight.groundColor.set('#A85B32');
        this.sunLight.color.set('#FFE9B8');
        if (u) {
          u.horizonColor.value.set('#FFE4A8');
          u.groundColor.value.set('#C97A4B');
          u.midColor.value.set('#4EB8F0');
        }
      }
    } else if (biome === 'coaster') {
      // Sky Coaster: Billowing cloud-bank horizon rings calibrated per Time-of-Day
      if (theme === 'sunset') {
        if (this.mountainRings[0]) {
          this.recolorMountainRing(this.mountainRings[0], '#7A426E', '#C96A76', '#FFB58A', true);
        }
        if (this.mountainRings[1]) {
          this.recolorMountainRing(this.mountainRings[1], '#984F78', '#DF8482', '#FFD0A8', true);
        }
        this.raceFog.color.set('#E89A82');
        this.hemiLight.groundColor.set('#BA6F74');
        if (u) {
          u.horizonColor.value.set('#FFB480');
          u.groundColor.value.set('#B86D7C');
        }
      } else if (theme === 'starlight') {
        if (this.mountainRings[0]) {
          this.recolorMountainRing(this.mountainRings[0], '#243466', '#3F5696', '#8CA4D9', true);
        }
        if (this.mountainRings[1]) {
          this.recolorMountainRing(this.mountainRings[1], '#30447E', '#526BB0', '#AAC0EB', true);
        }
        this.raceFog.color.set('#1C2D5E');
        this.hemiLight.groundColor.set('#223469');
        if (u) {
          u.horizonColor.value.set('#2F4787');
          u.groundColor.value.set('#1A2959');
        }
      } else {
        if (this.mountainRings[0]) {
          this.recolorMountainRing(this.mountainRings[0], '#CFE9FF', '#E3F4FF', '#FFFFFF', true);
        }
        if (this.mountainRings[1]) {
          this.recolorMountainRing(this.mountainRings[1], '#E3F4FF', '#F2F9FF', '#FFFFFF', true);
        }
        this.raceFog.color.set('#CBEBFF');
        this.raceFog.near = 285;
        this.raceFog.far = 880;
        this.hemiLight.groundColor.set('#96D2FF');
        if (u) {
          u.midColor.value.set('#4EC2FA');
          u.horizonColor.value.set('#DCF4FF');
          u.groundColor.value.set('#B4E0FF');
        }
      }
    } else {
      // Classic: Mount Numberland silhouettes — alpine emerald/snow (Morning), warm violet-terracotta (Sunset), deep sapphire silhouettes (Starlight)
      if (theme === 'sunset') {
        if (this.mountainRings[0]) {
          this.recolorMountainRing(this.mountainRings[0], '#4C3058', '#8E4A5E', '#F2A47E', false);
        }
        if (this.mountainRings[1]) {
          this.recolorMountainRing(this.mountainRings[1], '#5A3668', '#A85468', '#FFB884', false);
        }
      } else if (theme === 'starlight') {
        if (this.mountainRings[0]) {
          this.recolorMountainRing(this.mountainRings[0], '#0F1C3A', '#1C2F5C', '#6D89BF', false);
        }
        if (this.mountainRings[1]) {
          this.recolorMountainRing(this.mountainRings[1], '#15254A', '#243B70', '#8CA8DB', false);
        }
      } else {
        if (this.mountainRings[0]) {
          this.recolorMountainRing(this.mountainRings[0], '#469B56', '#58A89A', '#F4FAFF', false);
        }
        if (this.mountainRings[1]) {
          this.recolorMountainRing(this.mountainRings[1], '#5A9FB8', '#7AB8D4', '#FFFFFF', false);
        }
      }
    }

    // Apply Sunshower crisp sunlit sky-glint adjustment
    if (isSunshower) {
      this.sunLight.intensity += 0.14;
      this.scene.environmentIntensity += 0.08;
      this.raceFog.near = Math.max(210, this.raceFog.near - 25);
      this.rainbowGroup.visible = true;
      if (this.sunFlareSprite.visible) {
        const flareMat = this.sunFlareSprite.material as THREE.SpriteMaterial;
        flareMat.opacity = Math.min(0.82, flareMat.opacity + 0.14);
      }
      if (u) {
        u.sunColor.value.lerp(new THREE.Color('#FFFFFF'), 0.30);
        if (theme === 'morning') {
          u.horizonColor.value.lerp(new THREE.Color('#E8F8FF'), 0.24);
        } else if (theme === 'sunset') {
          u.horizonColor.value.lerp(new THREE.Color('#FFDBB8'), 0.18);
        }
      }
    }

    // Sync real active theme sun direction & sun color to TrackBuilder's wet-road specular shader!
    this.shadowLightDir.copy(this.sunOffset).normalize();
    RallyTrack.updateAllThemeSunDirections(
      this.shadowLightDir,
      `#${this.sunLight.color.getHexString()}`
    );
  }

  private rebuildWebPostProcessing(width: number, height: number): void {
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
      this.bloomEffect = null;
    }

    if (this.desktopQuality === 'balanced' || this.isSoftwareGpu) {
      this.renderer.toneMapping = THREE.AgXToneMapping;
      this.renderer.toneMappingExposure = this.getThemeExposure(this.currentTheme);
      return;
    }

    try {
      const isWebGL2 = this.renderer.capabilities.isWebGL2;
      const composer = new PP.EffectComposer(this.renderer, {
        frameBufferType: THREE.HalfFloatType,
        multisampling: isWebGL2 ? 2 : 0,
      });

      const renderPass = new PP.RenderPass(this.scene, this.camera);
      composer.addPass(renderPass);

      const bloomEffect = new PP.BloomEffect({
        mipmapBlur: true,
        resolutionScale: this.desktopQuality === 'ultra' ? 0.4 : 0.3,
        levels: 3,
        luminanceThreshold: 1.15,
        intensity: 0.30,
        radius: 0.52,
      });
      const toneMappingEffect = new PP.ToneMappingEffect({
        mode: PP.ToneMappingMode.AGX,
      });
      const hueSatEffect = new PP.HueSaturationEffect({
        hue: 0,
        saturation: 0.16,
      });
      const vignetteEffect = new PP.VignetteEffect({
        offset: 0.32,
        darkness: 0.22,
      });

      const effectPass = !isWebGL2
        ? new PP.EffectPass(
            this.camera,
            new PP.SMAAEffect({ preset: PP.SMAAPreset.LOW }),
            bloomEffect,
            toneMappingEffect,
            hueSatEffect,
            vignetteEffect
          )
        : new PP.EffectPass(
            this.camera,
            bloomEffect,
            toneMappingEffect,
            hueSatEffect,
            vignetteEffect
          );
      composer.addPass(effectPass);
      composer.setSize(width, height, false);

      this.renderer.toneMapping = THREE.NoToneMapping;
      this.composer = composer;
      this.bloomEffect = bloomEffect;
    } catch {
      this.renderer.toneMapping = THREE.AgXToneMapping;
      this.renderer.toneMappingExposure = this.getThemeExposure(this.currentTheme);
      this.composer = null;
      this.bloomEffect = null;
    }
  }

  private createSunFlareSprite(): THREE.Sprite {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(128, 128, 4, 128, 128, 126);
      grad.addColorStop(0.0, 'rgba(255, 253, 232, 1.0)');
      grad.addColorStop(0.18, 'rgba(255, 240, 175, 0.85)');
      grad.addColorStop(0.42, 'rgba(255, 215, 110, 0.28)');
      grad.addColorStop(0.75, 'rgba(255, 200, 90, 0.06)');
      grad.addColorStop(1.0, 'rgba(255, 200, 90, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.55,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(125, 125, 1);
    sprite.renderOrder = -8;
    return sprite;
  }

  private createStudioEnvironmentMap(): THREE.WebGLRenderTarget {
    const envScene = new THREE.Scene();

    // Warm sky gradient dome inside the studio capture sphere
    const domeGeom = new THREE.SphereGeometry(50, 24, 16);
    const domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color('#3BA9FF') },
        horizonColor: { value: new THREE.Color('#E8FAFF') },
        bottomColor: { value: new THREE.Color('#6AD176') },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 bottomColor;
        varying vec3 vDir;
        void main() {
          float h = vDir.y;
          vec3 col = h >= 0.0
            ? mix(horizonColor, topColor, smoothstep(0.0, 0.78, h))
            : mix(horizonColor, bottomColor, smoothstep(0.0, -0.45, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const domeMesh = new THREE.Mesh(domeGeom, domeMat);
    envScene.add(domeMesh);

    // Bright golden sun disc light-panel for crisp glossy specular highlights
    const sunDiscGeom = new THREE.CircleGeometry(7.5, 24);
    const sunDiscMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(3.6, 3.1, 2.1),
      side: THREE.DoubleSide,
    });
    const sunDisc = new THREE.Mesh(sunDiscGeom, sunDiscMat);
    sunDisc.position.set(22, 30, 16);
    sunDisc.lookAt(0, 0, 0);
    envScene.add(sunDisc);

    // Warm overhead softbox bounce panel
    const keyPanelGeom = new THREE.PlaneGeometry(24, 16);
    const keyPanelMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.9, 1.85, 1.65),
      side: THREE.DoubleSide,
    });
    const keyPanel = new THREE.Mesh(keyPanelGeom, keyPanelMat);
    keyPanel.position.set(10, 36, -6);
    keyPanel.lookAt(0, 0, 0);
    envScene.add(keyPanel);

    // Cool-blue sky fill bounce panels
    const coolPanelMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(1.15, 1.55, 2.05),
      side: THREE.DoubleSide,
    });
    const coolPanelGeom = new THREE.PlaneGeometry(26, 14);
    const coolLeft = new THREE.Mesh(coolPanelGeom, coolPanelMat);
    coolLeft.position.set(-28, 16, 12);
    coolLeft.lookAt(0, 0, 0);
    envScene.add(coolLeft);

    const coolBack = new THREE.Mesh(coolPanelGeom, coolPanelMat);
    coolBack.position.set(-14, 14, -28);
    coolBack.lookAt(0, 0, 0);
    envScene.add(coolBack);

    // Lush meadow green ground bounce plane
    const groundGeom = new THREE.CircleGeometry(42, 24);
    const groundMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.46, 0.85, 0.42),
      side: THREE.DoubleSide,
    });
    const groundPlane = new THREE.Mesh(groundGeom, groundMat);
    groundPlane.rotation.x = -Math.PI / 2;
    groundPlane.position.y = -18;
    envScene.add(groundPlane);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    const rt = pmrem.fromScene(envScene, 0.04);

    // Clean up temporary generator and offscreen studio scene
    pmrem.dispose();
    domeGeom.dispose();
    domeMat.dispose();
    sunDiscGeom.dispose();
    sunDiscMat.dispose();
    keyPanelGeom.dispose();
    keyPanelMat.dispose();
    coolPanelGeom.dispose();
    coolPanelMat.dispose();
    groundGeom.dispose();
    groundMat.dispose();

    return rt;
  }

  private createSkyDome(): THREE.Mesh {
    const geom = new THREE.SphereGeometry(850, 36, 28);
    const sunDir = this.sunOffset.clone().normalize();
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        topColor: { value: new THREE.Color('#0E6ED6') },
        midColor: { value: new THREE.Color('#34B8F7') },
        horizonColor: { value: new THREE.Color('#BCEBFF') },
        groundColor: { value: new THREE.Color('#47B34B') },
        sunColor: { value: new THREE.Color('#FFF6D0') },
        cloudColor: { value: new THREE.Color('#FFFFFF') },
        auroraColorA: { value: new THREE.Color('#1DE9B6') },
        auroraColorB: { value: new THREE.Color('#B94DFF') },
        sunDir: { value: sunDir },
        uTime: { value: 0 },
        uStarlightMix: { value: 0 },
        uSunsetMix: { value: 0 },
      },
      vertexShader: `
        varying vec3 vLocalPos;
        void main() {
          vLocalPos = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        uniform vec3 groundColor;
        uniform vec3 sunColor;
        uniform vec3 cloudColor;
        uniform vec3 auroraColorA;
        uniform vec3 auroraColorB;
        uniform vec3 sunDir;
        uniform float uTime;
        uniform float uStarlightMix;
        uniform float uSunsetMix;
        varying vec3 vLocalPos;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        vec2 hash22(vec2 p) {
          vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
          p3 += dot(p3, p3.yzx + 33.33);
          return fract((p3.xx + p3.yz) * p3.zy);
        }

        float valueNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        // 4-octave rotated FBM on hardware GPUs (2 octaves on software WebGL to keep SwiftShader crisp & fast)
        float fbm(vec2 p) {
          float v = 0.0;
          float amp = ${this.isSoftwareGpu ? '0.68' : '0.52'};
          mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
          for (int i = 0; i < ${this.isSoftwareGpu ? 2 : 4}; i++) {
            v += amp * valueNoise(p);
            p = rot * p * 2.04 + vec2(13.7, 9.2);
            amp *= 0.5;
          }
          return v;
        }

        // Crisp anti-aliased circular star sampler (conformal stereographic UV)
        vec3 sampleStarLayer(vec2 uv, float scale, float densityThresh, float radiusScale, float time) {
          vec2 p = uv * scale;
          vec2 id = floor(p);
          vec2 gv = fract(p) - 0.5;
          float pick = hash21(id + 17.31);
          if (pick < densityThresh) {
            return vec3(0.0);
          }
          vec2 rnd = hash22(id + 3.17);
          // Clamp cell offset so outer halo stays cleanly inside [-0.5, 0.5]
          vec2 offset = (rnd - 0.5) * 0.56;
          float dist = length(gv - offset);
          float normPick = (pick - densityThresh) / max(1.0 - densityThresh, 0.001);
          float r = mix(0.045, 0.095, normPick) * radiusScale;
          float core = 1.0 - smoothstep(0.0, r, dist);
          core = core * core;
          float halo = (1.0 - smoothstep(0.0, r * 1.9, dist)) * 0.28;
          float twinkle = 0.64 + 0.36 * sin(time * (1.8 + rnd.x * 3.2) + rnd.y * 42.0);
          // Linear-space cool blue / crisp white / warm champagne star tints
          vec3 tint = mix(vec3(0.58, 0.78, 1.0), vec3(1.0, 0.84, 0.56), rnd.y);
          return tint * (core + halo) * twinkle * (0.52 + 0.48 * normPick);
        }

        void main() {
          vec3 dir = normalize(vLocalPos);
          float h = dir.y;
          vec3 col;
          if (h >= 0.0) {
            float t1 = smoothstep(0.0, 0.26, h);
            float t2 = smoothstep(0.20, 0.85, h);
            col = mix(horizonColor, midColor, t1);
            col = mix(col, topColor, t2);

            vec3 sDir = normalize(sunDir);
            float sunDot = max(dot(dir, sDir), 0.0);
            float dayFactor = 1.0 - uStarlightMix;

            // Directional Mie atmospheric scatter + crisp sun disc scatter in Sunset
            float broadMie = pow(sunDot, mix(10.0, 6.0, uSunsetMix)) * mix(0.22, 0.34, uSunsetMix);
            float tightMie = pow(sunDot, mix(64.0, 36.0, uSunsetMix)) * mix(0.22, 0.36, uSunsetMix);
            float sunDisc = smoothstep(0.9982, 0.9992, sunDot) * mix(0.28, 0.62, uSunsetMix);
            float mie = (broadMie + tightMie + sunDisc) * dayFactor;
            col = mix(col, sunColor, clamp(mie, 0.0, mix(0.45, 0.72, uSunsetMix)));

            // Starlight cosmos: Milky Way nebula, circular 2-scale stars, Full Moon & dual Aurora curtains
            if (uStarlightMix > 0.01 && h > 0.02) {
              // Conformal stereographic projection preserves true circular star discs across entire dome
              vec2 starUv = dir.xz / (1.0 + h);

              // Luminous Full Moon aligned with sunDir (crater mottling + silver atmospheric halo)
              vec3 refUp = abs(sDir.y) > 0.98 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
              vec3 moonRight = normalize(cross(refUp, sDir));
              vec3 moonUp = cross(sDir, moonRight);
              vec2 moonPlane = vec2(dot(dir, moonRight), dot(dir, moonUp));
              float moonAngle = length(moonPlane);
              float moonRadius = 0.056;
              float moonFront = step(0.0, dot(dir, sDir));
              float moonDisc = (1.0 - smoothstep(moonRadius * 0.90, moonRadius, moonAngle)) * moonFront;

              // Diagonal Milky Way stardust nebula band sweeping across the velvet sapphire zenith
              vec2 mwUv = mat2(0.81, -0.59, 0.59, 0.81) * starUv;
              float mwAxis = (mwUv.y - sin(mwUv.x * 2.6) * 0.10 - 0.06) * 4.2;
              float mwBand = exp(-(mwAxis * mwAxis));
              float mwCloud = fbm(mwUv * 3.6 + vec2(1.4, -0.8));
              float mwRift = smoothstep(0.46, 0.72, fbm(mwUv * 7.0 + vec2(-2.1, 3.3)));
              float mwMask = mwBand * smoothstep(0.28, 0.76, mwCloud) * (1.0 - mwRift * 0.42);
              float cosmicVis = smoothstep(0.04, 0.24, h) * (1.0 - moonDisc);
              vec3 mwCol = mix(vec3(0.040, 0.072, 0.275), vec3(0.155, 0.235, 0.555), smoothstep(0.45, 0.80, mwCloud));
              col += mwCol * (mwMask * 0.45 * cosmicVis * uStarlightMix);

              // Dual-scale crisp anti-aliased circular stars with warm/blue tints & smooth twinkle
              vec3 stars = sampleStarLayer(starUv, 40.0, 0.915, 1.0, uTime);
              stars += sampleStarLayer(starUv + vec2(11.3, 5.7), 86.0, 0.895, 0.95, uTime * 1.15) * 0.72;
              col += stars * (cosmicVis * 0.88 * uStarlightMix);

              // Silver moonlight atmospheric halo + cratered Full Moon disc
              float moonHalo = (pow(sunDot, 14.0) * 0.10 + pow(sunDot, 72.0) * 0.24) * uStarlightMix;
              col += vec3(0.32, 0.48, 0.82) * moonHalo * smoothstep(0.02, 0.14, h);
              if (moonDisc > 0.001) {
                vec2 moonUv = moonPlane / moonRadius;
                float rNorm = clamp(moonAngle / moonRadius, 0.0, 1.0);
                float limb = 0.84 + 0.16 * sqrt(max(0.0, 1.0 - rNorm * rNorm));
                float maria = fbm(moonUv * 2.4 + vec2(3.1, 1.7));
                float craters = valueNoise(moonUv * 7.5 + vec2(-1.4, 4.2));
                float mottle = mix(0.74, 1.0, smoothstep(0.32, 0.72, maria)) * mix(0.90, 1.0, craters);
                vec3 moonSurfCol = mix(vec3(0.42, 0.52, 0.66), vec3(0.91, 0.90, 0.83), mottle) * limb;
                col = mix(col, moonSurfCol, moonDisc * uStarlightMix);
              }

              // Dual undulating Aurora Borealis curtains with seamless vertical ray striations
              float auroraFade = smoothstep(0.05, 0.18, h) * (1.0 - smoothstep(0.76, 0.94, h));
              if (auroraFade > 0.001) {
                float az = atan(dir.z, dir.x);
                vec2 horizDir = dir.xz / max(length(dir.xz), 0.0001);

                // Curtain 1: lower-mid emerald-cyan rising to electric-violet
                float waveA = sin(dir.x * 4.2 + uTime * 0.36) * 0.11 + cos(dir.z * 3.1 - uTime * 0.28) * 0.08;
                float yA = h - (0.26 + waveA);
                float curtainA = smoothstep(-0.04, 0.03, yA) * exp(-max(yA, 0.0) * 7.2);
                float raysA = 0.50 + 0.50 * sin(az * 22.0 + uTime * 0.82 + sin(az * 6.0 - uTime * 0.36) * 1.8);
                raysA *= 0.62 + 0.38 * valueNoise(horizDir * 6.5 + vec2(uTime * 0.16, -uTime * 0.10));
                vec3 colA = mix(auroraColorA, auroraColorB, clamp(yA * 4.5 + 0.18 * sin(az * 3.0 + uTime * 0.30), 0.0, 1.0));

                // Curtain 2: upper-mid violet-emerald harmonic veil
                float waveB = cos(dir.x * 3.4 - uTime * 0.30 + 1.3) * 0.12 + sin(dir.z * 4.6 + uTime * 0.24) * 0.07;
                float yB = h - (0.38 + waveB);
                float curtainB = smoothstep(-0.04, 0.035, yB) * exp(-max(yB, 0.0) * 6.5);
                float raysB = 0.50 + 0.50 * sin(az * 30.0 - uTime * 0.68 + cos(az * 8.0 + uTime * 0.32) * 1.6);
                raysB *= 0.62 + 0.38 * valueNoise(horizDir * 8.5 + vec2(-uTime * 0.14, uTime * 0.12) + 4.2);
                vec3 colB = mix(auroraColorB, auroraColorA, clamp(0.42 - yB * 3.0 + 0.20 * cos(az * 2.0 - uTime * 0.25), 0.0, 1.0));

                col += (colA * curtainA * raysA * 0.52 + colB * curtainB * raysB * 0.38) * (auroraFade * uStarlightMix);
              }
            }

            // Volumetric-looking 4-octave Pixar cumulus deck with sun-stepped self-shadowing + wispy cirrus layer
            if (h > 0.04) {
              // Subtle high wispy cirrus layer
              float cirrusFade = smoothstep(0.14, 0.36, h) * (1.0 - smoothstep(0.78, 0.98, h));
              if (cirrusFade > 0.001) {
                vec2 cirrusUv = (dir.xz / (h + 0.52)) * vec2(2.4, 0.92) + vec2(uTime * 0.0045, -uTime * 0.0020);
                cirrusUv.x += valueNoise(cirrusUv * 1.6) * 0.52;
                float cirrusN = fbm(cirrusUv * 1.3);
                float cirrusMask = smoothstep(0.58, 0.84, cirrusN) * cirrusFade;
                vec3 cirrusCol = mix(cloudColor, vec3(0.92, 0.42, 0.26), uSunsetMix * 0.48);
                cirrusCol = mix(cirrusCol, vec3(0.055, 0.095, 0.25), uStarlightMix);
                col = mix(col, cirrusCol, cirrusMask * mix(0.22, 0.08, uStarlightMix));
              }

              // Sculptural cumulus cloud deck with sun-stepped self-shadowing & Mie silver-lining rim
              float cumulusFade = smoothstep(0.04, 0.19, h) * (1.0 - smoothstep(0.68, 0.94, h));
              if (cumulusFade > 0.001) {
                vec2 cloudUv = dir.xz / (h + 0.34) * 1.38 + vec2(uTime * 0.0075, uTime * 0.0035);
                float nBase = fbm(cloudUv);
                float cloudMask = smoothstep(0.48, 0.76, nBase);
                if (cloudMask > 0.001) {
                  float nTowardSun = fbm(cloudUv + sDir.xz * 0.18);
                  float cloudDirectLit = clamp(0.54 + (nBase - nTowardSun) * 2.5, 0.0, 1.0);

                  // Linear-space undersides: cool periwinkle (Morning), warm rose-plum to rose-gold (Sunset), deep sapphire (Starlight)
                  vec3 dayShadowCol = vec3(0.20, 0.34, 0.57);
                  vec3 sunsetShadowCol = mix(vec3(0.20, 0.045, 0.11), vec3(0.72, 0.18, 0.13), pow(sunDot, 1.5));
                  vec3 nightShadowCol = vec3(0.007, 0.015, 0.054);
                  vec3 cloudShadowCol = mix(dayShadowCol, sunsetShadowCol, uSunsetMix);
                  cloudShadowCol = mix(cloudShadowCol, nightShadowCol, uStarlightMix);

                  vec3 cloudLitCol = mix(cloudColor, vec3(0.96, 0.56, 0.36), uSunsetMix * 0.32);
                  vec3 cumulusCol = mix(cloudShadowCol, cloudLitCol, smoothstep(0.08, 0.88, cloudDirectLit));

                  // Warm golden/coral Mie silver-lining rim around sunlit cloud edges
                  float edgeBand = smoothstep(0.47, 0.58, nBase) * (1.0 - smoothstep(0.62, 0.82, nBase));
                  float mieRim = (pow(sunDot, 3.0) * 0.55 + pow(sunDot, 10.0) * 0.65) * (0.35 + 0.65 * cloudDirectLit);
                  vec3 rimTint = mix(vec3(0.96, 0.89, 0.55), vec3(0.96, 0.43, 0.135), uSunsetMix);
                  rimTint = mix(rimTint, vec3(0.46, 0.63, 0.93), uStarlightMix);
                  cumulusCol = mix(cumulusCol, rimTint, clamp(edgeBand * mieRim * 1.15, 0.0, 0.72));

                  float cumulusAlpha = cloudMask * cumulusFade * mix(0.66, 0.18, uStarlightMix);
                  col = mix(col, cumulusCol, cumulusAlpha);
                }
              }
            }
          } else {
            col = mix(horizonColor, groundColor, smoothstep(0.0, 0.32, -h));
          }

          // Strictly cap lit sky/cloud luminance <= 0.96 (cleanly below 1.28 HDR bloom threshold)
          float peak = max(max(col.r, max(col.g, col.b)), dot(col, vec3(0.2126, 0.7152, 0.0722)));
          if (peak > 0.96) {
            col *= 0.96 / peak;
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    const mesh = new THREE.Mesh(geom, mat);
    mesh.renderOrder = -10;
    return mesh;
  }

  private createRainbowArc(): THREE.Group {
    const group = new THREE.Group();
    const colors = [
      '#AF52DE', // Violet (inner)
      '#5856D6', // Indigo
      '#00B4D8', // Cyan-Blue
      '#34C759', // Green
      '#FFCC00', // Yellow
      '#FF9500', // Orange
      '#FF3B30', // Red (outer)
    ];

    const innerBase = 172;
    const bandWidth = 4.6;

    colors.forEach((color, idx) => {
      const rInner = innerBase + idx * bandWidth;
      const rOuter = rInner + bandWidth + 0.12;
      const geom = new THREE.RingGeometry(rInner, rOuter, 84, 1, 0, Math.PI);
      const mat = new THREE.MeshBasicMaterial({
        color,
        fog: false,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const band = new THREE.Mesh(geom, mat);
      band.renderOrder = -5;
      group.add(band);
    });

    group.position.set(15, -60, 280);
    group.rotation.y = Math.PI * 0.04;
    return group;
  }

  private buildMountainRidgeRing(
    radius: number,
    baseY: number,
    minHeight: number,
    maxHeight: number,
    segments: number,
    phase: number,
    baseColorHex: string,
    midColorHex: string,
    snowColorHex: string
  ): MountainRingEntry {
    const rows = 5;
    const positions: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const ridgeHeights = new Float32Array(segments + 1);

    const cBase = new THREE.Color(baseColorHex);
    const cMid = new THREE.Color(midColorHex);
    const cSnow = new THREE.Color(snowColorHex);
    const tmpCol = new THREE.Color();

    for (let i = 0; i <= segments; i++) {
      const u = i / segments;
      const angle = u * Math.PI * 2;
      // Rich harmonic ridge silhouette (peaks, saddles, alpine shoulders)
      const hNoise =
        0.5 +
        0.24 * Math.sin(angle * 5 + phase) +
        0.16 * Math.sin(angle * 11 + phase * 1.7) +
        0.10 * Math.cos(angle * 19 - phase * 0.9) +
        0.06 * Math.sin(angle * 31 + phase * 2.3);
      const ridgeH = THREE.MathUtils.lerp(minHeight, maxHeight, THREE.MathUtils.clamp(hNoise, 0, 1));
      ridgeHeights[i] = ridgeH;
      const radialWobble = Math.sin(angle * 7 + phase) * 24 + Math.cos(angle * 13 - phase) * 14;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);

      for (let r = 0; r <= rows; r++) {
        const v = r / rows; // 0 = base skirt, 1 = alpine peak crest
        // Gently lean outer skirt inward toward the crest like natural mountain slopes
        const slopePush = (1 - v) * 65;
        const dist = radius + radialWobble - slopePush;
        const y = baseY + Math.pow(v, 1.15) * ridgeH;

        positions.push(cosA * dist, y, sinA * dist);

        // Natural elevation gradient: meadow/rocky base -> teal-green alpine slope -> crisp sunlit snow cap
        const snowStart = 0.72 - (ridgeH - minHeight) / Math.max(1, maxHeight - minHeight) * 0.14;
        if (v < 0.45) {
          tmpCol.copy(cBase).lerp(cMid, v / 0.45);
        } else if (v < snowStart) {
          tmpCol.copy(cMid);
        } else {
          const st = THREE.MathUtils.clamp((v - snowStart) / Math.max(0.08, 1 - snowStart), 0, 1);
          tmpCol.copy(cMid).lerp(cSnow, st * st);
        }
        colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
      }
    }

    const stride = rows + 1;
    for (let i = 0; i < segments; i++) {
      for (let r = 0; r < rows; r++) {
        const a = i * stride + r;
        const b = a + 1;
        const c = (i + 1) * stride + r;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geom.setIndex(indices);
    geom.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.02,
      flatShading: true,
      side: THREE.DoubleSide,
    });

    const mesh = new THREE.Mesh(geom, mat);
    return {
      mesh,
      segments,
      rows,
      minHeight,
      maxHeight,
      ridgeHeights,
      material: mat,
    };
  }

  private recolorMountainRing(
    entry: MountainRingEntry,
    baseColorHex: string,
    midColorHex: string,
    peakColorHex: string,
    isCloudBank: boolean
  ): void {
    const colAttr = entry.mesh.geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
    if (!colAttr) return;

    const cBase = new THREE.Color(baseColorHex);
    const cMid = new THREE.Color(midColorHex);
    const cPeak = new THREE.Color(peakColorHex);
    const tmpCol = new THREE.Color();

    const stride = entry.rows + 1;
    for (let i = 0; i <= entry.segments; i++) {
      const ridgeH = entry.ridgeHeights[i];
      const snowStart =
        0.72 - ((ridgeH - entry.minHeight) / Math.max(1, entry.maxHeight - entry.minHeight)) * 0.14;
      for (let r = 0; r <= entry.rows; r++) {
        const v = r / entry.rows;
        if (isCloudBank) {
          if (v < 0.45) {
            tmpCol.copy(cBase).lerp(cMid, v / 0.45);
          } else {
            tmpCol.copy(cMid).lerp(cPeak, (v - 0.45) / 0.55);
          }
        } else if (v < 0.45) {
          tmpCol.copy(cBase).lerp(cMid, v / 0.45);
        } else if (v < snowStart) {
          tmpCol.copy(cMid);
        } else {
          const st = THREE.MathUtils.clamp((v - snowStart) / Math.max(0.08, 1 - snowStart), 0, 1);
          tmpCol.copy(cMid).lerp(cPeak, st * st);
        }
        const vertIdx = i * stride + r;
        colAttr.setXYZ(vertIdx, tmpCol.r, tmpCol.g, tmpCol.b);
      }
    }
    colAttr.needsUpdate = true;

    const wantsFlat = !isCloudBank;
    if (entry.material.flatShading !== wantsFlat) {
      entry.material.flatShading = wantsFlat;
      entry.material.needsUpdate = true;
    }
    if (isCloudBank) {
      entry.material.roughness = 0.96;
      if (this.currentTheme === 'starlight') {
        entry.material.emissive.set('#283C78');
        entry.material.emissiveIntensity = 0.14;
      } else if (this.currentTheme === 'sunset') {
        entry.material.emissive.set('#C86A5C');
        entry.material.emissiveIntensity = 0.18;
      } else {
        entry.material.emissive.set('#BFE4FF');
        entry.material.emissiveIntensity = 0.22;
      }
    } else {
      entry.material.roughness = 0.88;
      entry.material.emissive.set('#000000');
      entry.material.emissiveIntensity = 0;
    }
  }

  private createMountains(): THREE.Group {
    const group = new THREE.Group();
    this.mountainRings = [];

    // Inner verdant sculpted foothill range centered symmetrically around (0, 0, 0)
    const innerRing = this.buildMountainRidgeRing(
      440,
      -42,
      58,
      138,
      96,
      0.8,
      '#469B56',
      '#58A89A',
      '#F4FAFF'
    );
    this.mountainRings.push(innerRing);
    group.add(innerRing.mesh);

    // Outer majestic snow-capped Alpine Numberland horizon range centered symmetrically
    const outerRing = this.buildMountainRidgeRing(
      600,
      -52,
      108,
      225,
      112,
      2.4,
      '#5A9FB8',
      '#7AB8D4',
      '#FFFFFF'
    );
    this.mountainRings.push(outerRing);
    group.add(outerRing.mesh);

    return group;
  }

  private createRainStreaks(): void {
    const count = 320;
    const geom = new THREE.BoxGeometry(0.026, 1.65, 0.026);
    const mat = new THREE.MeshBasicMaterial({
      color: '#E8F8FF',
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      fog: false,
    });
    const inst = new THREE.InstancedMesh(geom, mat, count);
    inst.frustumCulled = false;
    inst.castShadow = false;
    inst.receiveShadow = false;
    inst.userData.skipAO = true;
    inst.userData.skipReflection = true;
    inst.visible = false;

    for (let i = 0; i < count; i++) {
      // Deterministic scatter around camera volume
      const fx = Math.sin(i * 12.9898) * 43758.5453;
      const fy = Math.sin(i * 78.233 + 1.3) * 43758.5453;
      const fz = Math.sin(i * 39.425 + 2.7) * 43758.5453;
      const rx = fx - Math.floor(fx);
      const ry = fy - Math.floor(fy);
      const rz = fz - Math.floor(fz);
      this.rainDrops.push({
        x: (rx - 0.5) * 52,
        y: ry * 24 - 4,
        z: (rz - 0.5) * 52,
        speed: 24 + (i % 7) * 2.4,
        scaleY: 0.78 + (i % 5) * 0.16,
      });
    }

    this.rainMesh = inst;
    this.scene.add(inst);
  }

  private createClouds(count: number): void {
    const cloudMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      emissive: '#D8F3FF',
      emissiveIntensity: 0.06,
      roughness: 0.72,
      metalness: 0.0,
    });

    const puffSpecs = [
      { x: 0, y: 0.4, z: 0, sx: 4.5, sy: 3.1, sz: 3.4 },
      { x: -3.6, y: -0.2, z: 0.4, sx: 3.3, sy: 2.4, sz: 2.8 },
      { x: 3.7, y: -0.1, z: -0.3, sx: 3.5, sy: 2.5, sz: 2.9 },
      { x: -1.6, y: 1.4, z: -0.5, sx: 2.8, sy: 2.3, sz: 2.5 },
      { x: 1.8, y: 1.2, z: 0.5, sx: 2.7, sy: 2.1, sz: 2.4 },
    ];
    const localDummy = new THREE.Object3D();
    this.cloudPuffLocalMatrices = puffSpecs.map((p) => {
      localDummy.position.set(p.x, p.y, p.z);
      localDummy.rotation.set(0, 0, 0);
      localDummy.scale.set(p.sx, p.sy, p.sz);
      localDummy.updateMatrix();
      return localDummy.matrix.clone();
    });

    const puffGeom = new THREE.SphereGeometry(1, 10, 8);
    const totalPuffs = count * puffSpecs.length;
    const inst = new THREE.InstancedMesh(puffGeom, cloudMat, totalPuffs);
    inst.frustumCulled = false;
    inst.castShadow = false;
    inst.receiveShadow = false;
    inst.userData.skipAO = true;
    this.cloudPuffMesh = inst;
    this.cloudsGroup.add(inst);

    for (let i = 0; i < count; i++) {
      const scale = 1.8 + (i % 5) * 0.55;
      const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.15;
      const radius = 150 + (i % 6) * 48;
      const baseY = 95 + (i % 4) * 16;

      this.cloudDummy.position.set(
        Math.cos(angle) * radius,
        baseY,
        Math.sin(angle) * radius + 120
      );
      this.cloudDummy.rotation.set(0, 0, 0);
      this.cloudDummy.scale.setScalar(scale);
      this.cloudDummy.updateMatrix();

      const baseIdx = i * puffSpecs.length;
      for (let p = 0; p < puffSpecs.length; p++) {
        this.cloudMat4.multiplyMatrices(this.cloudDummy.matrix, this.cloudPuffLocalMatrices[p]);
        inst.setMatrixAt(baseIdx + p, this.cloudMat4);
      }

      this.clouds.push({
        scale,
        speed: 0.012 + (i % 4) * 0.004,
        baseY,
        phase: i * 1.1,
        angle,
        radius,
      });
    }
    inst.instanceMatrix.needsUpdate = true;
  }

  private createBalloonTexture(
    primaryColor: string,
    stripeColor: string,
    badgeNumber: number
  ): THREE.CanvasTexture {
    const w = 512;
    const h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const stripes = 8;
      const stripeW = w / stripes;
      for (let s = 0; s < stripes; s++) {
        ctx.fillStyle = s % 2 === 0 ? primaryColor : stripeColor;
        ctx.fillRect(s * stripeW, 0, stripeW + 1, h);
      }

      // Crisp cream-white equatorial racing ribbon
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.fillRect(0, h * 0.41, w, h * 0.18);

      // Painted numeral badges on front & back of envelope
      const label = String(badgeNumber);
      for (const bx of [w * 0.25, w * 0.75]) {
        ctx.fillStyle = primaryColor;
        ctx.beginPath();
        ctx.arc(bx, h * 0.5, 34, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#1E293B';
        ctx.lineWidth = 4;
        ctx.stroke();

        ctx.font = '900 42px "Fredoka", "Nunito", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = primaryColor === '#FDD835' ? '#1E293B' : '#FFFFFF';
        ctx.fillText(label, bx, h * 0.51);
      }
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.needsUpdate = true;
    return texture;
  }

  private createHotAirBalloons(): void {
    // Chunky Pixar teardrop profile via LatheGeometry
    const lathePoints = [
      new THREE.Vector2(0.01, -4.4),
      new THREE.Vector2(1.25, -4.1),
      new THREE.Vector2(2.35, -2.8),
      new THREE.Vector2(3.65, -0.7),
      new THREE.Vector2(4.25, 1.3),
      new THREE.Vector2(3.95, 3.1),
      new THREE.Vector2(2.65, 4.45),
      new THREE.Vector2(0.95, 5.05),
      new THREE.Vector2(0.01, 5.15),
    ];
    const envelopeGeom = new THREE.LatheGeometry(lathePoints, 24);
    const collarGeom = new THREE.CylinderGeometry(1.15, 0.9, 0.65, 16);
    const basketGeom = new THREE.CylinderGeometry(1.05, 0.85, 1.45, 12);
    const ropeGeom = new THREE.CylinderGeometry(0.055, 0.055, 2.2, 6);

    const collarMat = new THREE.MeshStandardMaterial({
      color: '#F8FAFC',
      roughness: 0.45,
      metalness: 0.05,
    });
    const basketMat = new THREE.MeshStandardMaterial({
      color: '#C68642',
      roughness: 0.85,
      metalness: 0.04,
    });
    const ropeMat = new THREE.MeshStandardMaterial({
      color: '#6D4C41',
      roughness: 0.9,
      metalness: 0.0,
    });
    const burnerMat = new THREE.MeshBasicMaterial({
      color: '#FFAB40',
    });
    const burnerGeom = new THREE.SphereGeometry(0.42, 10, 8);

    const specs = [
      {
        primary: '#E53935', // Red (1)
        stripe: '#FFFFFF',
        num: 1,
        angle: 0.45,
        radius: 175,
        baseY: 64,
        scale: 1.55,
        speed: 0.016,
      },
      {
        primary: '#FDD835', // Yellow (3)
        stripe: '#FB8C00',
        num: 3,
        angle: 1.95,
        radius: 215,
        baseY: 76,
        scale: 1.75,
        speed: 0.013,
      },
      {
        primary: '#29B6F6', // Blue (5)
        stripe: '#FFFFFF',
        num: 5,
        angle: 3.65,
        radius: 190,
        baseY: 68,
        scale: 1.65,
        speed: 0.015,
      },
      {
        primary: '#43A047', // Green (4)
        stripe: '#FFEE58',
        num: 4,
        angle: 5.15,
        radius: 230,
        baseY: 82,
        scale: 1.8,
        speed: 0.011,
      },
    ];

    specs.forEach((spec, idx) => {
      const balloon = new THREE.Group();

      const envTex = this.createBalloonTexture(spec.primary, spec.stripe, spec.num);
      const envMat = new THREE.MeshStandardMaterial({
        map: envTex,
        roughness: 0.34,
        metalness: 0.05,
      });

      const envelope = new THREE.Mesh(envelopeGeom, envMat);
      envelope.position.y = 3.2;
      balloon.add(envelope);

      const collar = new THREE.Mesh(collarGeom, collarMat);
      collar.position.y = -1.25;
      balloon.add(collar);

      const burner = new THREE.Mesh(burnerGeom, burnerMat);
      burner.position.y = -1.75;
      balloon.add(burner);

      const basket = new THREE.Mesh(basketGeom, basketMat);
      basket.position.y = -3.7;
      balloon.add(basket);

      // 4 suspension ropes connecting envelope collar to wicker basket
      const ropeOffsets: Array<[number, number]> = [
        [0.82, 0.82],
        [-0.82, 0.82],
        [0.82, -0.82],
        [-0.82, -0.82],
      ];
      for (const [rx, rz] of ropeOffsets) {
        const rope = new THREE.Mesh(ropeGeom, ropeMat);
        rope.position.set(rx, -2.35, rz);
        rope.rotation.z = rx * 0.09;
        rope.rotation.x = -rz * 0.09;
        balloon.add(rope);
      }

      balloon.scale.setScalar(spec.scale);
      balloon.position.set(
        Math.cos(spec.angle) * spec.radius,
        spec.baseY,
        Math.sin(spec.angle) * spec.radius + 90
      );

      this.balloonsGroup.add(balloon);
      this.balloons.push({
        group: balloon,
        speed: spec.speed,
        baseY: spec.baseY,
        phase: idx * 1.65,
        angle: spec.angle,
        radius: spec.radius,
        spinSpeed: idx % 2 === 0 ? 0.14 : -0.12,
      });
    });
  }

  public updateEnvironment(dt: number, time: number, focusPos: THREE.Vector3): void {
    if (this.disposed) return;

    // Keep sky dome, golden sun halo, and distant mountains centered around the camera/focus area
    this.skyDome.position.copy(this.camera.position);
    const skyMat = this.skyDome.material as THREE.ShaderMaterial;
    if (skyMat.uniforms?.uTime) {
      skyMat.uniforms.uTime.value = time;
    }
    this.sunFlareSprite.position.set(
      this.camera.position.x + this.sunOffset.x * 5.2,
      this.camera.position.y + this.sunOffset.y * 4.2,
      this.camera.position.z + this.sunOffset.z * 5.2
    );
    this.mountainsGroup.position.set(focusPos.x * 0.25, focusPos.y - 24, focusPos.z);
    this.rainbowGroup.position.set(focusPos.x * 0.65 + 15, focusPos.y - 115, focusPos.z + 280);

    const bloomAlpha = 1 - Math.exp(-Math.min(dt, 0.1) * 7.5);
    if (this.ultraPipeline) {
      const nextBloom = THREE.MathUtils.lerp(
        this.ultraPipeline.getBloomStrength(),
        this.targetBloomStrength,
        bloomAlpha
      );
      this.ultraPipeline.setBloomStrength(nextBloom);

      // Project distant sun position to screen UV for Volumetric Crepuscular Sun Shafts
      this.sunScreenTemp.copy(this.sunFlareSprite.position).project(this.camera);
      const isInFront = this.sunScreenTemp.z < 1.0;
      const uvX = this.sunScreenTemp.x * 0.5 + 0.5;
      const uvY = this.sunScreenTemp.y * 0.5 + 0.5;
      const offscreenFade = isInFront
        ? THREE.MathUtils.clamp(
            1 - Math.max(Math.abs(uvX - 0.5) - 0.55, Math.abs(uvY - 0.5) - 0.55) * 1.4,
            0,
            1
          )
        : 0;
      const baseShaft =
        this.currentTheme === 'sunset'
          ? 0.28
          : this.currentTheme === 'starlight'
            ? 0.0
            : 0.18;
      const shaftColor = this.currentTheme === 'sunset' ? '#FFAE63' : '#FFE8AD';
      this.ultraPipeline.setSunScreen(uvX, uvY, baseShaft * offscreenFade, shaftColor);
    } else if (this.bloomEffect) {
      this.bloomEffect.intensity = THREE.MathUtils.lerp(
        this.bloomEffect.intensity,
        this.targetBloomStrength * 1.45,
        bloomAlpha
      );
    }

    // True Light-Space Texel Snapping: eliminates directional shadow edge crawling!
    const shadowCam = this.sunLight.shadow.camera;
    const frustumWorldWidth = shadowCam.right - shadowCam.left;
    const shadowMapSize = Math.max(1, this.sunLight.shadow.mapSize.width);
    const texelSize = frustumWorldWidth / shadowMapSize;

    this.shadowLightDir.copy(this.sunOffset).normalize();
    this.shadowLightRight.crossVectors(this.worldUp, this.shadowLightDir);
    if (this.shadowLightRight.lengthSq() < 1e-6) {
      this.shadowLightRight.set(1, 0, 0);
    } else {
      this.shadowLightRight.normalize();
    }
    this.shadowLightUp.crossVectors(this.shadowLightDir, this.shadowLightRight).normalize();

    const projX = Math.floor(focusPos.dot(this.shadowLightRight) / texelSize) * texelSize;
    const projY = Math.floor(focusPos.dot(this.shadowLightUp) / texelSize) * texelSize;
    const projZ = focusPos.dot(this.shadowLightDir);

    this.shadowSnappedTarget
      .set(0, 0, 0)
      .addScaledVector(this.shadowLightRight, projX)
      .addScaledVector(this.shadowLightUp, projY)
      .addScaledVector(this.shadowLightDir, projZ);

    this.sunLight.target.position.copy(this.shadowSnappedTarget);
    this.sunLight.position.copy(this.shadowSnappedTarget).add(this.sunOffset);
    this.sunLight.target.updateMatrixWorld();

    // Update falling sunshower rain-streaks around camera position
    if (this.rainMesh) {
      const showRain = this.currentWeather === 'sunshower';
      this.rainMesh.visible = showRain;
      if (showRain) {
        const clampedDt = Math.min(Math.max(dt, 0), 0.05);
        const camX = this.camera.position.x;
        const camY = this.camera.position.y;
        const camZ = this.camera.position.z;
        const spanXZ = 52;
        const halfSpanXZ = 26;
        const spanY = 24;

        for (let i = 0; i < this.rainDrops.length; i++) {
          const d = this.rainDrops[i];
          d.y -= d.speed * clampedDt;
          d.x -= d.speed * 0.16 * clampedDt;

          const wx = camX + ((((d.x - camX + halfSpanXZ) % spanXZ) + spanXZ) % spanXZ - halfSpanXZ);
          const wz = camZ + ((((d.z - camZ + halfSpanXZ) % spanXZ) + spanXZ) % spanXZ - halfSpanXZ);
          const wy = camY - 5 + ((((d.y - camY + 5) % spanY) + spanY) % spanY);

          this.rainDummy.position.set(wx, wy, wz);
          this.rainDummy.rotation.set(0.06, 0, -0.16);
          this.rainDummy.scale.set(1, d.scaleY, 1);
          this.rainDummy.updateMatrix();
          this.rainMesh.setMatrixAt(i, this.rainDummy.matrix);
        }
        this.rainMesh.instanceMatrix.needsUpdate = true;
      }
    }

    // Gently drift clouds strictly high above and clear of the road
    if (this.cloudPuffMesh) {
      const puffsPerCloud = this.cloudPuffLocalMatrices.length;
      for (let i = 0; i < this.clouds.length; i++) {
        const c = this.clouds[i];
        c.angle += c.speed * dt;
        const cloudRadius = Math.max(150, c.radius);
        const cx = focusPos.x + Math.cos(c.angle) * cloudRadius;
        const cz = focusPos.z + Math.sin(c.angle) * cloudRadius;
        const cy = focusPos.y + 58 + ((c.phase * 9) % 45) + Math.sin(time * 0.45 + c.phase) * 1.8;
        this.cloudDummy.position.set(cx, cy, cz);
        this.cloudDummy.lookAt(focusPos.x, cy, focusPos.z);
        this.cloudDummy.scale.setScalar(c.scale);
        this.cloudDummy.updateMatrix();
        const baseIdx = i * puffsPerCloud;
        for (let p = 0; p < puffsPerCloud; p++) {
          this.cloudMat4.multiplyMatrices(this.cloudDummy.matrix, this.cloudPuffLocalMatrices[p]);
          this.cloudPuffMesh.setMatrixAt(baseIdx + p, this.cloudMat4);
        }
      }
      this.cloudPuffMesh.instanceMatrix.needsUpdate = true;
    }

    // Lazily bob & drift colorful hot-air balloons strictly above and clear of the road
    for (const b of this.balloons) {
      b.angle += b.speed * dt;
      const balloonRadius = Math.max(140, b.radius);
      const bx = focusPos.x + Math.cos(b.angle) * balloonRadius;
      const bz = focusPos.z + Math.sin(b.angle) * balloonRadius;
      const by = focusPos.y + 38 + ((b.phase * 7) % 28) + Math.sin(time * 0.65 + b.phase) * 3.4;
      b.group.position.set(bx, by, bz);
      b.group.rotation.y += b.spinSpeed * dt;
      b.group.rotation.z = Math.sin(time * 0.9 + b.phase) * 0.04;
    }
  }

  public getAspect(): number {
    const aspect = this.camera?.aspect;
    return typeof aspect === 'number' && Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  }

  public getPortraitFactor(): number {
    return THREE.MathUtils.clamp((1.0 - this.getAspect()) / 0.55, 0, 1);
  }

  public setCalmCamera(enabled: boolean): void {
    this.calmCamera = Boolean(enabled);
  }

  public isCalmCamera(): boolean {
    return this.calmCamera;
  }

  /**
   * Right-stick / drag manual camera orbit delta (radians) for Explore mode.
   * Gently auto-recenters after 2 seconds of inactivity.
   */
  public setOrbitInput(yawDelta: number, pitchDelta: number): void {
    if (this.disposed) return;
    const dy = Number.isFinite(yawDelta) ? yawDelta : 0;
    const dp = Number.isFinite(pitchDelta) ? pitchDelta : 0;
    if (Math.abs(dy) > 0.0004 || Math.abs(dp) > 0.0004) {
      this.orbitYawOffset = THREE.MathUtils.clamp(this.orbitYawOffset + dy, -Math.PI, Math.PI);
      this.orbitPitchOffset = THREE.MathUtils.clamp(this.orbitPitchOffset + dp, -0.35, 0.65);
      this.orbitIdleTimer = 0;
    }
  }

  public resetOrbit(): void {
    this.orbitYawOffset = 0;
    this.orbitPitchOffset = 0;
    this.orbitIdleTimer = 0;
  }

  public setTerrainHeightProvider(fn: ((x: number, z: number) => number) | null): void {
    this.terrainHeightProvider = fn;
  }

  public setCameraObstacleGroup(group: THREE.Object3D | null): void {
    this.cameraObstacleGroup = group;
  }

  public setCameraCollisionResolver(
    resolver:
      | ((targetPos: THREE.Vector3, desiredCamPos: THREE.Vector3, outPos: THREE.Vector3) => void)
      | null
  ): void {
    this.cameraCollisionResolver = resolver;
  }

  public triggerCameraShake(intensity: number, duration = 0.28): void {
    if (this.disposed) return;
    const calmScale = this.calmCamera ? 0.22 : 1.0;
    const safeIntensity = Math.max(0, Math.min(0.85, intensity)) * calmScale;
    const safeDuration = Math.max(0.05, duration);
    if (safeIntensity >= this.shakeIntensity * 0.6 || this.shakeElapsed >= this.shakeDuration) {
      this.shakeIntensity = safeIntensity;
      this.shakeDuration = safeDuration;
      this.shakeElapsed = 0;
    }
  }

  /**
   * Applies damped screen-space camera shake strictly as a FINAL post-follow offset
   * onto `this.camera.position` & look target without ever mutating `this.followCamPos`
   * or `this.currentLookAt` (prevents shake from contaminating follow smoothing).
   */
  private applyPostFollowShake(dt: number, fwd: THREE.Vector3, scaleXY = 1.0): void {
    this.camera.position.copy(this.followCamPos);
    this.finalLookAtTemp.copy(this.currentLookAt);

    if (
      this.shakeDuration > 0 &&
      this.shakeElapsed < this.shakeDuration &&
      this.shakeIntensity > 0.001
    ) {
      this.shakeElapsed += Math.min(dt, 0.05);
      const t = Math.min(1, this.shakeElapsed / this.shakeDuration);
      const decay = (1 - t) * (1 - t);
      const calmMult = this.calmCamera ? 0.22 : 1.0;
      const amp = this.shakeIntensity * decay * calmMult * scaleXY;
      const phase = this.shakeElapsed * 44;

      const right = this.tempVecB.set(-fwd.z, 0, fwd.x);
      if (right.lengthSq() > 0.0001) {
        right.normalize();
      } else {
        right.set(1, 0, 0);
      }

      const offsetX = Math.sin(phase) * amp * 0.85;
      const offsetY = Math.cos(phase * 1.37) * amp * 0.65;

      this.camera.position.addScaledVector(right, offsetX);
      this.camera.position.y += offsetY;
      this.finalLookAtTemp.addScaledVector(right, offsetX * 0.35);
      this.finalLookAtTemp.y += offsetY * 0.3;

      if (t >= 1) {
        this.shakeIntensity = 0;
        this.shakeDuration = 0;
      }
    }

    this.camera.up.copy(this.currentCamUp);
    this.camera.lookAt(this.finalLookAtTemp);
  }

  public setCameraFollow(
    targetPos: THREE.Vector3,
    tangent: THREE.Vector3,
    dt: number,
    speedRatio: number,
    isAirborne: boolean,
    bankUp?: THREE.Vector3,
    cornerCurvature?: number
  ): void {
    if (this.disposed) return;

    const safeDt = Math.min(Math.max(dt, 0.0001), 0.1);
    const clampedSpeed = Math.max(0, Math.min(1.3, speedRatio));
    const portraitFactor = this.getPortraitFactor();
    const fwd = this.tempVecA.copy(tangent);
    if (fwd.lengthSq() < 0.0001) {
      fwd.set(0, 0, 1);
    } else {
      fwd.normalize();
    }

    // Track right vector orthogonal to forward on XZ plane: fwd x worldUp
    const trackRight = this.tempVecC.set(-fwd.z, 0, fwd.x);
    if (trackRight.lengthSq() > 0.0001) {
      trackRight.normalize();
    } else {
      trackRight.set(1, 0, 0);
    }

    // Compute 4-6m corner look-ahead from either explicit curvature or live tangent turn rate
    let rawTurnSignal = 0;
    if (cornerCurvature !== undefined && Number.isFinite(cornerCurvature)) {
      rawTurnSignal = THREE.MathUtils.clamp(-cornerCurvature * 28, -1, 1);
    } else if (this.hasPrevRaceFwd) {
      const crossY = this.prevRaceFwd.z * fwd.x - this.prevRaceFwd.x * fwd.z;
      const yawRate = crossY / safeDt;
      rawTurnSignal = THREE.MathUtils.clamp(yawRate * 2.2, -1, 1);
    }
    this.prevRaceFwd.copy(fwd);
    this.hasPrevRaceFwd = true;

    const turnSmoothAlpha = 1 - Math.exp(-safeDt * 4.5);
    this.smoothedTurnRate = THREE.MathUtils.lerp(this.smoothedTurnRate, rawTurnSignal, turnSmoothAlpha);
    const cornerLookScale = (this.calmCamera ? 0.42 : 1.0) * (0.45 + 0.55 * Math.min(1, clampedSpeed));
    const lateralLookAhead = THREE.MathUtils.clamp(this.smoothedTurnRate * 5.4 * cornerLookScale, -5.8, 5.8);

    const baseDistance = 9.2 + clampedSpeed * 1.4;
    const baseHeight = 4.5 + (isAirborne ? 1.15 : 0) + clampedSpeed * 0.35;
    const followDist = baseDistance + portraitFactor * 3.8;
    const followHeight = baseHeight + portraitFactor * 1.4;

    this.desiredCamPos
      .copy(targetPos)
      .addScaledVector(fwd, -followDist)
      .addScaledVector(trackRight, -lateralLookAhead * 0.14);
    this.desiredCamPos.y += followHeight;

    const lookAhead = 7.5 + clampedSpeed * 3.0 + portraitFactor * 1.5;
    this.desiredLookAt
      .copy(targetPos)
      .addScaledVector(fwd, lookAhead)
      .addScaledVector(trackRight, lateralLookAhead);
    this.desiredLookAt.y += (isAirborne ? 1.85 : 1.35) + portraitFactor * 0.25;

    if (bankUp) {
      const bankStrength = this.calmCamera ? 0.08 : 0.32;
      this.desiredCamUp.copy(this.worldUp).lerp(bankUp, bankStrength).normalize();
    } else {
      this.desiredCamUp.copy(this.worldUp);
    }

    const posAlpha = 1 - Math.exp(-safeDt * 9.5);
    const lookAlpha = 1 - Math.exp(-safeDt * 12.0);
    const upAlpha = 1 - Math.exp(-safeDt * 7.5);

    if (!this.cameraInitialized) {
      this.followCamPos.copy(this.desiredCamPos);
      this.currentLookAt.copy(this.desiredLookAt);
      this.currentCamUp.copy(this.desiredCamUp);
      this.cameraInitialized = true;
    } else {
      this.followCamPos.lerp(this.desiredCamPos, posAlpha);
      this.currentLookAt.lerp(this.desiredLookAt, lookAlpha);
      this.currentCamUp.lerp(this.desiredCamUp, upAlpha).normalize();
    }

    // Apply shake strictly AFTER smoothing (never contaminates followCamPos / currentLookAt!)
    this.applyPostFollowShake(safeDt, fwd, 1.0);

    // Dynamic Mario-Kart FOV kick (dampened under Calm Camera / prefers-reduced-motion)
    const baseFov = 58 + portraitFactor * 14;
    const speedFovBoost = this.calmCamera ? 2.4 : 9.0;
    const targetFov = baseFov + Math.min(1, clampedSpeed) * speedFovBoost;
    const fovAlpha = 1 - Math.exp(-safeDt * 7.0);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, fovAlpha);
      this.camera.updateProjectionMatrix();
    }
  }

  public resetCameraFollow(): void {
    this.cameraInitialized = false;
    this.hasPrevRaceFwd = false;
    this.smoothedTurnRate = 0;
    this.orbitYawOffset = 0;
    this.orbitPitchOffset = 0;
    this.orbitIdleTimer = 0;
  }

  private resolveExploreCameraCollision(
    targetPos: THREE.Vector3,
    desiredPos: THREE.Vector3,
    safeDt: number
  ): void {
    // 1. Optional custom world collision resolver hook
    if (this.cameraCollisionResolver) {
      this.camResolvedPos.copy(desiredPos);
      this.cameraCollisionResolver(targetPos, desiredPos, this.camResolvedPos);
      desiredPos.copy(this.camResolvedPos);
    }

    // 2. Sphere-cast against obstacle group (if registered) with smooth inward snap / gentle return
    this.camRayOrigin.set(targetPos.x, targetPos.y + 1.35, targetPos.z);
    this.camRayDir.subVectors(desiredPos, this.camRayOrigin);
    const fullDist = this.camRayDir.length();

    if (fullDist > 0.25 && this.cameraObstacleGroup) {
      this.camRayDir.multiplyScalar(1 / fullDist);
      this.camRaycaster.set(this.camRayOrigin, this.camRayDir);
      this.camRaycaster.near = 0.25;
      this.camRaycaster.far = fullDist;
      const hits = this.camRaycaster.intersectObject(this.cameraObstacleGroup, true);
      let blockedDist = fullDist;
      for (let i = 0; i < hits.length; i++) {
        const obj = hits[i].object;
        if (!obj.visible || obj.userData?.skipCameraCollision || obj.userData?.skipAO) continue;
        // Pull camera inward by 0.6m sphere margin so near plane never clips into cliff/building
        blockedDist = Math.max(2.1, hits[i].distance - 0.6);
        break;
      }

      const pullAlpha =
        blockedDist < this.smoothedCamClearDist
          ? 1 - Math.exp(-safeDt * 18.0)
          : 1 - Math.exp(-safeDt * 4.5);
      this.smoothedCamClearDist = THREE.MathUtils.lerp(
        this.smoothedCamClearDist,
        blockedDist,
        pullAlpha
      );
      if (this.smoothedCamClearDist < fullDist - 0.05) {
        desiredPos
          .copy(this.camRayOrigin)
          .addScaledVector(this.camRayDir, this.smoothedCamClearDist);
      }
    } else {
      this.smoothedCamClearDist = fullDist;
    }

    // 3. Terrain height-clearance sweep (camera + 3 samples along ray) so camera NEVER dips underground
    let minAllowedY = Math.max(targetPos.y + 0.85, 1.05);
    if (this.terrainHeightProvider) {
      const camGround = this.terrainHeightProvider(desiredPos.x, desiredPos.z);
      if (Number.isFinite(camGround)) {
        minAllowedY = Math.max(minAllowedY, camGround + 1.25);
      }
      // Sample midpoints between player & camera to clear hills/lips smoothly
      for (let s = 1; s <= 3; s++) {
        const frac = s * 0.25;
        const sx = THREE.MathUtils.lerp(targetPos.x, desiredPos.x, frac);
        const sz = THREE.MathUtils.lerp(targetPos.z, desiredPos.z, frac);
        const h = this.terrainHeightProvider(sx, sz);
        if (Number.isFinite(h)) {
          const rayYAtFrac = THREE.MathUtils.lerp(targetPos.y + 1.35, desiredPos.y, frac);
          if (rayYAtFrac < h + 0.95) {
            minAllowedY = Math.max(minAllowedY, h + 1.15);
          }
        }
      }
    }
    if (desiredPos.y < minAllowedY) {
      desiredPos.y = minAllowedY;
    }
  }

  public setExploreCameraFollow(
    dt: number,
    targetPos: THREE.Vector3,
    headingRad: number,
    speedRatio: number,
    onFoot: boolean,
    dialogueTargetPos?: THREE.Vector3 | null
  ): void {
    if (this.disposed) return;

    const safeDt = Math.min(Math.max(dt, 0.0001), 0.1);
    const portraitFactor = this.getPortraitFactor();
    const clampedSpeed = THREE.MathUtils.clamp(speedRatio, 0, 1.3);

    // Gentle auto-recentering of manual right-stick orbit after 2.0s idle
    if (!dialogueTargetPos) {
      this.orbitIdleTimer += safeDt;
      if (this.orbitIdleTimer >= 2.0 && (Math.abs(this.orbitYawOffset) > 0.001 || Math.abs(this.orbitPitchOffset) > 0.001)) {
        const recenterRate = 1.8 + clampedSpeed * 1.4;
        const decay = Math.exp(-safeDt * recenterRate);
        this.orbitYawOffset *= decay;
        this.orbitPitchOffset *= decay;
        if (Math.abs(this.orbitYawOffset) < 0.002) this.orbitYawOffset = 0;
        if (Math.abs(this.orbitPitchOffset) < 0.002) this.orbitPitchOffset = 0;
      }
    }

    const effectiveHeading = headingRad + (dialogueTargetPos ? 0 : this.orbitYawOffset);
    const fwd = this.tempVecA.set(Math.sin(effectiveHeading), 0, Math.cos(effectiveHeading));
    if (fwd.lengthSq() < 0.0001) {
      fwd.set(0, 0, -1);
    } else {
      fwd.normalize();
    }

    let targetFov: number;
    if (dialogueTargetPos) {
      // Over-the-shoulder two-shot framing BOTH the player, NPC & floating 3D blocks
      // cleanly in the UPPER HALF (~55%) of the viewport above the lower-third RPG dialogue dock!
      const toNpcX = dialogueTargetPos.x - targetPos.x;
      const toNpcZ = dialogueTargetPos.z - targetPos.z;
      const len = Math.hypot(toNpcX, toNpcZ);
      const dirX = len > 0.05 ? toNpcX / len : fwd.x;
      const dirZ = len > 0.05 ? toNpcZ / len : fwd.z;
      const rightX = -dirZ;
      const rightZ = dirX;

      const backDist = 7.4 + portraitFactor * 2.8;
      const sideOffset = 2.85 + portraitFactor * 0.55;
      this.desiredCamPos.set(
        targetPos.x - dirX * backDist + rightX * sideOffset,
        Math.max(targetPos.y, dialogueTargetPos.y) + 2.75 + portraitFactor * 0.7,
        targetPos.z - dirZ * backDist + rightZ * sideOffset
      );

      // Pitch camera slightly down toward ground foreground so characters + floating blocks rise into upper 55%
      this.desiredLookAt.set(
        THREE.MathUtils.lerp(targetPos.x, dialogueTargetPos.x, 0.54),
        (targetPos.y + dialogueTargetPos.y) * 0.5 + 0.25,
        THREE.MathUtils.lerp(targetPos.z, dialogueTargetPos.z, 0.54)
      );
      targetFov = 55 + portraitFactor * 12;
    } else {
      const baseDist = onFoot ? 7.5 : 10.5 + clampedSpeed * 1.4;
      const baseHeight = onFoot ? 3.6 : 4.8 + clampedSpeed * 0.35;
      const followDist = (baseDist + portraitFactor * (onFoot ? 2.6 : 3.6)) * Math.cos(this.orbitPitchOffset * 0.55);
      const followHeight =
        baseHeight + portraitFactor * 1.15 + Math.sin(this.orbitPitchOffset) * (baseDist * 0.65);

      this.desiredCamPos
        .copy(targetPos)
        .addScaledVector(fwd, -followDist);
      this.desiredCamPos.y = Math.max(targetPos.y + 1.35, this.desiredCamPos.y + followHeight);

      // Terrain & obstacle collision clearance so camera never clips underground or into cliffs
      this.resolveExploreCameraCollision(targetPos, this.desiredCamPos, safeDt);

      const lookAhead = onFoot ? 2.6 : 4.8 + clampedSpeed * 2.0;
      const lookWeight = Math.abs(this.orbitYawOffset) > 0.08 ? 0.35 : 1.0;
      this.desiredLookAt
        .copy(targetPos)
        .addScaledVector(fwd, lookAhead * lookWeight);
      this.desiredLookAt.y += onFoot ? 1.55 : 1.5;

      const baseFov = 58 + portraitFactor * 14;
      const speedFovBoost = this.calmCamera ? 1.5 : 6.5;
      targetFov = baseFov + (onFoot ? 0 : Math.min(1, clampedSpeed) * speedFovBoost);
    }

    const posAlpha = 1 - Math.exp(-safeDt * 8.5);
    const lookAlpha = 1 - Math.exp(-safeDt * 11.0);

    if (!this.cameraInitialized) {
      this.followCamPos.copy(this.desiredCamPos);
      this.currentLookAt.copy(this.desiredLookAt);
      this.currentCamUp.copy(this.worldUp);
      this.cameraInitialized = true;
    } else {
      this.followCamPos.lerp(this.desiredCamPos, posAlpha);
      this.currentLookAt.lerp(this.desiredLookAt, lookAlpha);
      this.currentCamUp.copy(this.worldUp);
    }

    // Apply shake strictly AFTER smoothing (zero follow contamination!)
    this.applyPostFollowShake(safeDt, fwd, 0.88);

    const fovAlpha = 1 - Math.exp(-safeDt * 7.0);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, fovAlpha);
      this.camera.updateProjectionMatrix();
    }
  }

  public setCameraCinematicStart(
    targetPos: THREE.Vector3,
    targetForward: THREE.Vector3,
    progress: number,
    dt: number
  ): void {
    if (this.disposed) return;

    const clamped = THREE.MathUtils.clamp(progress, 0, 1);
    const eased = clamped * clamped * (3 - 2 * clamped); // smoothstep
    const portraitFactor = this.getPortraitFactor();

    const fwd = this.tempVecA.copy(targetForward);
    if (fwd.lengthSq() < 0.0001) {
      fwd.set(0, 0, 1);
    } else {
      fwd.normalize();
    }

    // Right vector orthogonal to forward on XZ plane
    const right = this.tempVecB.set(-fwd.z, 0, fwd.x).normalize();

    // Sweeping Mario-Kart style arc:
    // Start (eased = 0): heroic front-quarter view looking back at player & grid
    // End   (eased = 1): exact chase camera pose matching setCameraFollow(speedRatio=0, airborne=false)
    const startAngle = -Math.PI * 0.28; // front-right quarter facing back toward kart
    const endAngle = Math.PI; // directly behind kart (-fwd)
    const orbitAngle = THREE.MathUtils.lerp(startAngle, endAngle, eased);

    const startRadius = 11.2 + portraitFactor * 4.2;
    const endRadius = 9.2 + portraitFactor * 3.8;
    const radius = THREE.MathUtils.lerp(startRadius, endRadius, eased);

    const startHeight = 3.2 + portraitFactor * 1.1;
    const endHeight = 4.5 + portraitFactor * 1.4;
    const arcLift = Math.sin(eased * Math.PI) * 2.1;
    const height = THREE.MathUtils.lerp(startHeight, endHeight, eased) + arcLift;

    const fwdComponent = Math.cos(orbitAngle) * radius;
    const sideComponent = Math.sin(orbitAngle) * radius;

    this.desiredCamPos
      .copy(targetPos)
      .addScaledVector(fwd, fwdComponent)
      .addScaledVector(right, sideComponent);
    this.desiredCamPos.y += height;

    // Look target transitions smoothly from hero kart face to road-ahead chase target
    const startLookForward = -0.35;
    const endLookForward = 7.5 + portraitFactor * 1.5;
    const lookAhead = THREE.MathUtils.lerp(startLookForward, endLookForward, eased);
    const lookY = THREE.MathUtils.lerp(1.55, 1.35 + portraitFactor * 0.25, eased);

    this.desiredLookAt
      .copy(targetPos)
      .addScaledVector(fwd, lookAhead);
    this.desiredLookAt.y += lookY;

    const safeDt = Math.min(Math.max(dt, 0.001), 0.1);
    const blend = !this.cameraInitialized ? 1 : 1 - Math.exp(-safeDt * 14);
    if (!this.cameraInitialized) {
      this.followCamPos.copy(this.desiredCamPos);
      this.currentLookAt.copy(this.desiredLookAt);
      this.cameraInitialized = true;
    } else {
      this.followCamPos.lerp(this.desiredCamPos, blend);
      this.currentLookAt.lerp(this.desiredLookAt, blend);
    }

    this.camera.position.copy(this.followCamPos);
    this.camera.up.set(0, 1, 0);
    this.currentCamUp.set(0, 1, 0);
    this.camera.lookAt(this.currentLookAt);

    // Subtle cinematic FOV pull-back into the race chase FOV
    const baseFov = 58 + portraitFactor * 14;
    const startFov = 50 + portraitFactor * 10;
    const targetFov = THREE.MathUtils.lerp(startFov, baseFov, eased);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, blend);
      this.camera.updateProjectionMatrix();
    }
  }

  public setCameraOrbit(
    center: THREE.Vector3,
    angle: number,
    radius: number,
    height: number,
    lookAtY = 1.2,
    adaptForPortrait = true
  ): void {
    if (this.disposed) return;

    const portraitFactor = adaptForPortrait ? this.getPortraitFactor() : 0;
    const effectiveRadius = radius * (1 + portraitFactor * 0.42);
    const effectiveHeight = height + portraitFactor * (height * 0.12);

    const x = center.x + Math.sin(angle) * effectiveRadius;
    const z = center.z + Math.cos(angle) * effectiveRadius;
    const y = center.y + effectiveHeight;

    this.followCamPos.set(x, y, z);
    this.camera.position.copy(this.followCamPos);
    this.tempVecB.set(center.x, center.y + lookAtY, center.z);
    this.currentLookAt.copy(this.tempVecB);
    this.camera.up.set(0, 1, 0);
    this.currentCamUp.set(0, 1, 0);
    this.camera.lookAt(this.tempVecB);
    this.cameraInitialized = false;

    const orbitFov = 54 + portraitFactor * 6;
    if (Math.abs(this.camera.fov - orbitFov) > 0.1) {
      this.camera.fov = orbitFov;
      this.camera.updateProjectionMatrix();
    }
  }

  public setTitleIslandOrbitCamera(dt: number, time: number): void {
    if (this.disposed) return;

    const safeDt = Math.min(Math.max(dt, 0.0001), 0.1);
    const portraitFactor = this.getPortraitFactor();

    // Scenic ~66m radius orbit at ~24m height sweeping smoothly across Numberland Island's
    // Fountain (0,0), Morph Pad (0,30), Spawn Meadow (0,56), and Rainbow Overlook (-56,-74)
    const angle = 0.42 + time * 0.11;
    const radius = 66 + portraitFactor * 14 + Math.sin(time * 0.25) * 3.0;
    const height = 24 + portraitFactor * 5.0 + Math.sin(time * 0.32) * 1.4;

    this.desiredCamPos.set(
      Math.sin(angle) * radius,
      height,
      12 + Math.cos(angle) * radius
    );
    this.desiredLookAt.set(
      Math.sin(angle * 0.5) * -4.0,
      2.4,
      10 + Math.cos(angle) * -4.0
    );

    const posAlpha = 1 - Math.exp(-safeDt * 4.5);
    const lookAlpha = 1 - Math.exp(-safeDt * 5.5);

    if (!this.cameraInitialized) {
      this.followCamPos.copy(this.desiredCamPos);
      this.currentLookAt.copy(this.desiredLookAt);
      this.currentCamUp.copy(this.worldUp);
      this.cameraInitialized = true;
    } else {
      this.followCamPos.lerp(this.desiredCamPos, posAlpha);
      this.currentLookAt.lerp(this.desiredLookAt, lookAlpha);
      this.currentCamUp.copy(this.worldUp);
    }

    this.camera.position.copy(this.followCamPos);
    this.camera.up.copy(this.currentCamUp);
    this.camera.lookAt(this.currentLookAt);

    const targetFov = 52 + portraitFactor * 8;
    const fovAlpha = 1 - Math.exp(-safeDt * 6.0);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, fovAlpha);
      this.camera.updateProjectionMatrix();
    }
  }

  public setBloomBoost(active: boolean): void {
    this.targetBloomStrength = active ? 0.42 : 0.22;
  }

  /**
   * Neon's Dramatic Bullet-Time Math Cutscene Camera Director.
   * Swoops down to a heroic close-up orbiting arc during slow-motion
   * combine/split/multiply/divide transformations, then smoothly hands back to chase camera.
   */
  public setCameraDramaFocus(
    targetPos: THREE.Vector3,
    targetForward: THREE.Vector3,
    progress: number,
    dt: number,
    sideSign: 1 | -1 = 1
  ): void {
    if (this.disposed) return;

    const p = THREE.MathUtils.clamp(progress, 0, 1);
    const portraitFactor = this.getPortraitFactor();

    const fwd = this.tempVecA.copy(targetForward);
    if (fwd.lengthSq() < 0.0001) {
      fwd.set(0, 0, 1);
    } else {
      fwd.normalize();
    }
    const right = this.tempVecB.set(-fwd.z, 0, fwd.x).normalize();

    // Bell-shaped envelope: ramps swiftly in (0..0.18), holds hero drama (0.18..0.82), returns smoothly (0.82..1.0)
    const enterT = THREE.MathUtils.smoothstep(p, 0, 0.20);
    const exitT = 1 - THREE.MathUtils.smoothstep(p, 0.80, 1.0);
    const dramaWeight = enterT * exitT;

    // Sweeping low-angle hero arc around the kart (-0.52 rad to +0.58 rad relative to behind-right/left)
    const sweepAngle = Math.PI + sideSign * THREE.MathUtils.lerp(-0.52, 0.58, p) * dramaWeight;
    const chaseRadius = 9.2 + portraitFactor * 3.8;
    const heroRadius = 7.2 + portraitFactor * 3.5;
    const radius = THREE.MathUtils.lerp(chaseRadius, heroRadius, dramaWeight);

    const chaseHeight = 4.5 + portraitFactor * 1.4;
    const heroHeight = 2.75 + portraitFactor * 0.95;
    const height = THREE.MathUtils.lerp(chaseHeight, heroHeight, dramaWeight);

    const fwdComp = Math.cos(sweepAngle) * radius;
    const sideComp = Math.sin(sweepAngle) * radius;

    this.desiredCamPos
      .copy(targetPos)
      .addScaledVector(fwd, fwdComp)
      .addScaledVector(right, sideComp);
    this.desiredCamPos.y += height;

    // Focus cleanly on the transforming Numberblock, kart & thrown-off/leaping friend arc
    const lookAhead = THREE.MathUtils.lerp(7.5 + portraitFactor * 1.5, 0.9, dramaWeight);
    const lookY = THREE.MathUtils.lerp(1.35 + portraitFactor * 0.25, 1.95, dramaWeight);

    this.desiredLookAt.copy(targetPos).addScaledVector(fwd, lookAhead);
    this.desiredLookAt.y += lookY;

    const safeDt = Math.min(Math.max(dt, 0.001), 0.1);
    const posAlpha = 1 - Math.exp(-safeDt * 12);
    const lookAlpha = 1 - Math.exp(-safeDt * 14);
    this.followCamPos.lerp(this.desiredCamPos, posAlpha);
    this.currentLookAt.lerp(this.desiredLookAt, lookAlpha);
    this.camera.position.copy(this.followCamPos);
    this.camera.up.set(0, 1, 0);
    this.currentCamUp.set(0, 1, 0);
    this.camera.lookAt(this.currentLookAt);

    // Telephoto cinema FOV zoom-in during peak transformation (dampened in Calm Camera)
    const baseFov = 58 + portraitFactor * 14;
    const heroFov = (this.calmCamera ? 53 : 46) + portraitFactor * 10;
    const targetFov = THREE.MathUtils.lerp(baseFov, heroFov, dramaWeight);
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, posAlpha);
      this.camera.updateProjectionMatrix();
    }
  }

  public render(): void {
    if (this.disposed || this.contextLost) return;
    if (this.ultraPipeline) {
      this.ultraPipeline.render();
    } else if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  public resize(): void {
    if (this.disposed) return;
    const width = Math.max(window.visualViewport?.width || window.innerWidth, 1);
    const height = Math.max(window.visualViewport?.height || window.innerHeight, 1);
    const dpr = this.getEffectivePixelRatio();
    this.camera.aspect = width / height;
    const portraitFactor = this.getPortraitFactor();
    const baseFov = 58 + portraitFactor * 14;
    this.camera.fov = baseFov;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    if (this.ultraPipeline) {
      this.ultraPipeline.resize(width, height);
      return;
    }
    if (this.composer) {
      this.composer.setSize(width, height, false);
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    SceneManager.activeInstances.delete(this);

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('webglcontextlost', this.handleContextLost, false);
    canvas.removeEventListener('webglcontextrestored', this.handleContextRestored, false);
    this.contextLostListeners.clear();
    this.contextRestoredListeners.clear();
    this.reducedMotionMedia?.removeEventListener?.('change', this.handleReducedMotionChange);
    this.reducedMotionMedia = null;
    this.terrainHeightProvider = null;
    this.cameraCollisionResolver = null;
    this.cameraObstacleGroup = null;

    if (this.ultraPipeline) {
      this.ultraPipeline.dispose();
      this.ultraPipeline = null;
    }

    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
      this.bloomEffect = null;
    }

    this.scene.environment = null;
    if (this.envRT) {
      this.envRT.dispose();
      this.envRT = null;
    }
    for (const rt of this.hdriEnvCache.values()) {
      rt.dispose();
    }
    this.hdriEnvCache.clear();

    const flareMat = this.sunFlareSprite.material;
    flareMat.map?.dispose();
    flareMat.dispose();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (obj.geometry && !AssetLibrary.isSharedAsset(obj.geometry)) {
          obj.geometry.dispose();
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m && typeof m.dispose === 'function' && !AssetLibrary.isSharedAsset(m)) {
            const anyMat = m as unknown as { map?: THREE.Texture | null };
            if (
              anyMat.map &&
              !AssetLibrary.isSharedAsset(anyMat.map) &&
              !anyMat.map.userData?.sharedCached
            ) {
              anyMat.map.dispose();
            }
            m.dispose();
          }
        }
      }
    });

    this.cloudPuffMesh = null;
    this.clouds = [];
    this.cloudPuffLocalMatrices = [];
    this.rainMesh = null;
    this.rainDrops = [];
    this.mountainRings = [];
    this.renderer.dispose();
  }
}
