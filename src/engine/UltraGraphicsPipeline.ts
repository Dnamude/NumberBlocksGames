import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { DesktopQualityTier } from '../platform/capabilities';

/**
 * Custom GTAOPass subclass that respects transparent decals, contact-shadow planes,
 * floating numberling sprites, particles, and `userData.skipAO = true` so AO never
 * stamps opaque black rectangles onto the road or around Numberblock heads.
 */
class DesktopGTAOPass extends GTAOPass {
  private readonly desktopVisibilityCache = new Map<THREE.Object3D, boolean>();

  public override overrideVisibility(): void {
    this.desktopVisibilityCache.clear();
    this.scene.traverse((object: THREE.Object3D) => {
      let skip =
        (object as THREE.Points).isPoints ||
        (object as THREE.Line).isLine ||
        (object as THREE.Sprite).isSprite ||
        Boolean(object.userData?.skipAO);

      if (!skip && (object as THREE.Mesh).isMesh) {
        const mesh = object as THREE.Mesh;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (
            m &&
            (m.transparent ||
              m.depthWrite === false ||
              m.opacity < 1.0 ||
              ((m as THREE.MeshPhysicalMaterial).transmission ?? 0) > 0)
          ) {
            skip = true;
            break;
          }
        }
      }

      if (skip) {
        this.desktopVisibilityCache.set(object, object.visible);
        object.visible = false;
      }
    });
  }

  public override restoreVisibility(): void {
    for (const [object, prevVisible] of this.desktopVisibilityCache) {
      object.visible = prevVisible;
    }
    this.desktopVisibilityCache.clear();
  }

  public getDepthTexture(): THREE.DepthTexture | null {
    const internal = this as unknown as {
      normalRenderTarget?: THREE.WebGLRenderTarget | null;
    };
    return internal.normalRenderTarget?.depthTexture ?? null;
  }

  public override dispose(): void {
    super.dispose();
    const internal = this as unknown as {
      blendMaterial?: THREE.Material | null;
    };
    if (internal.blendMaterial) {
      internal.blendMaterial.dispose();
      internal.blendMaterial = null;
    }
  }
}

const VolumetricSunShaftShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    tDepth: { value: null as THREE.Texture | null },
    uSunScreenPos: { value: new THREE.Vector2(0.75, 0.78) },
    uSunColor: { value: new THREE.Color('#FFE6A3') },
    uIntensity: { value: 0.24 },
    uAspect: { value: 16 / 9 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform sampler2D tDepth;
    uniform vec2 uSunScreenPos;
    uniform vec3 uSunColor;
    uniform float uIntensity;
    uniform float uAspect;
    varying vec2 vUv;

    float interleavedGradientNoise(vec2 p) {
      vec3 magic = vec3(0.06711056, 0.00583715, 52.9829189);
      return fract(magic.z * fract(dot(p, magic.xy)));
    }

    void main() {
      vec4 base = texture2D(tDiffuse, vUv);
      if (uIntensity <= 0.001) {
        gl_FragColor = base;
        return;
      }

      vec2 delta = (vUv - uSunScreenPos);
      vec2 aspectDelta = vec2(delta.x * uAspect, delta.y);
      float sunDist = length(aspectDelta);
      // Graceful radial falloff so rays feel luminous near sun & fade smoothly off-axis
      float radialMask = exp(-sunDist * 1.45);
      if (radialMask < 0.01) {
        gl_FragColor = base;
        return;
      }

      const int SAMPLES = 18;
      vec2 stepUv = delta * (0.78 / float(SAMPLES));
      float jitter = interleavedGradientNoise(gl_FragCoord.xy);
      vec2 sampleUv = vUv - stepUv * jitter;

      float illuminationDecay = 1.0;
      float accum = 0.0;
      for (int i = 0; i < SAMPLES; i++) {
        sampleUv -= stepUv;
        vec2 clampedUv = clamp(sampleUv, vec2(0.001), vec2(0.999));
        float d = texture2D(tDepth, clampedUv).r;
        // Sky pixels sit at far plane depth (~0.9995..1.0); foreground silhouettes occlude shafts!
        float isSky = smoothstep(0.9985, 0.9999, d);
        accum += isSky * illuminationDecay;
        illuminationDecay *= 0.91;
      }

      float shaft = (accum / float(SAMPLES)) * radialMask * uIntensity;
      vec3 finalCol = base.rgb + uSunColor * shaft;
      gl_FragColor = vec4(finalCol, base.a);
    }
  `,
};

const DesktopCinemaShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    tDepth: { value: null as THREE.Texture | null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uBoostFactor: { value: 0.0 },
    uVignetteStrength: { value: 0.14 },
    uSaturation: { value: 1.16 },
    uFocusDist: { value: 12.0 },
    uBokehAperture: { value: 0.0 },
    uCameraNear: { value: 0.3 },
    uCameraFar: { value: 1400.0 },
    uHasDepth: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform sampler2D tDepth;
    uniform vec2 uResolution;
    uniform float uBoostFactor;
    uniform float uVignetteStrength;
    uniform float uSaturation;
    uniform float uFocusDist;
    uniform float uBokehAperture;
    uniform float uCameraNear;
    uniform float uCameraFar;
    uniform float uHasDepth;
    varying vec2 vUv;

    float linearizeDepth(float depthSample) {
      float z = depthSample * 2.0 - 1.0;
      return (2.0 * uCameraNear * uCameraFar) / max(0.0001, (uCameraFar + uCameraNear - z * (uCameraFar - uCameraNear)));
    }

    void main() {
      vec2 centered = vUv - vec2(0.5);
      float distFromCenter = length(centered);
      vec3 col = texture2D(tDiffuse, vUv).rgb;

      // 1. Optional 1-Pass Vogel Disk-Bokeh Depth-of-Field (Dramatic Slow-Mo & Photo Mode!)
      if (uBokehAperture > 0.01 && uHasDepth > 0.5) {
        float rawD = texture2D(tDepth, vUv).r;
        float linD = linearizeDepth(rawD);
        float coc = clamp(abs(linD - uFocusDist) / max(uFocusDist * 1.15, 6.0), 0.0, 1.0);
        // Protect hero subject near focus plane so Numberblock stays tack-sharp
        coc = smoothstep(0.18, 1.0, coc) * uBokehAperture;
        if (coc > 0.02) {
          vec2 texel = (1.0 / max(uResolution, vec2(1.0))) * (coc * 9.5);
          vec3 blurSum = col;
          float weightSum = 1.0;
          const float GOLDEN_ANGLE = 2.39996323;
          for (int i = 1; i <= 12; i++) {
            float fi = float(i);
            float r = sqrt(fi / 12.0);
            float theta = fi * GOLDEN_ANGLE;
            vec2 off = vec2(cos(theta), sin(theta)) * r * texel;
            vec3 sCol = texture2D(tDiffuse, clamp(vUv + off, vec2(0.002), vec2(0.998))).rgb;
            blurSum += sCol;
            weightSum += 1.0;
          }
          col = blurSum / weightSum;
        }
      }

      // 2. High-Speed Radial Boost Blur + Subtle Peripheral Chromatic Aberration (0% at normal speed!)
      if (uBoostFactor > 0.01) {
        float edgeMask = smoothstep(0.16, 0.72, distFromCenter) * uBoostFactor;
        vec2 dir = centered * (0.014 * edgeMask);
        vec3 rb1 = texture2D(tDiffuse, clamp(vUv - dir * 0.5, vec2(0.001), vec2(0.999))).rgb;
        vec3 rb2 = texture2D(tDiffuse, clamp(vUv - dir * 1.0, vec2(0.001), vec2(0.999))).rgb;
        col = mix(col, (col + rb1 + rb2) / 3.0, edgeMask * 0.65);

        // Crisp subtle lens dispersion strictly at screen periphery during turbo boost
        vec2 caOff = centered * (0.0045 * edgeMask);
        float rCh = texture2D(tDiffuse, clamp(vUv + caOff, vec2(0.001), vec2(0.999))).r;
        float bCh = texture2D(tDiffuse, clamp(vUv - caOff, vec2(0.001), vec2(0.999))).b;
        col.r = mix(col.r, rCh, 0.55);
        col.b = mix(col.b, bCh, 0.55);
      }

      // 3. Subtle Pixar Chroma Lift (~1.16) after AgX so primary Numberblock colors stay toy-vivid
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = clamp(mix(vec3(luma), col, uSaturation), 0.0, 1.0);

      // 4. Subtle Pixar Cinema Vignette
      float vig = smoothstep(0.52, 1.18, distFromCenter * 1.45);
      col *= (1.0 - vig * uVignetteStrength);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

const FRAME_TIME_RING_SIZE = 60;
const MIN_DYNAMIC_RES_SCALE = 0.60;
const MAX_DYNAMIC_RES_SCALE = 1.00;
const EVAL_INTERVAL_FRAMES = 20;

/**
 * Unconstrained Desktop GPU Multi-Pass Post-Processing Pipeline:
 * RenderPass -> DesktopGTAOPass (Ultra/High, strictly capped <= 1440x900)
 * -> VolumetricSunShaftPass -> Selective HDR UnrealBloomPass -> OutputPass (AgX)
 * -> DesktopCinemaPass (Bokeh DoF + Boost FX + 1.16 Saturation Lift + Vignette)
 * Includes dynamic resolution scaling (0.60..1.00) driven by a rolling P95 frame-time buffer.
 */
export class UltraGraphicsPipeline {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;

  private composer: EffectComposer;
  private renderPass: RenderPass;
  private gtaoPass: DesktopGTAOPass | null = null;
  private sunShaftPass: ShaderPass;
  private bloomPass: UnrealBloomPass;
  private outputPass: OutputPass;
  private cinemaPass: ShaderPass;

  private qualityTier: DesktopQualityTier;
  private width: number;
  private height: number;
  private disposed = false;

  // Rolling 95th-percentile frame-time ring buffer for Dynamic Resolution Scaling (0.60..1.00)
  private readonly frameTimeRing = new Float32Array(FRAME_TIME_RING_SIZE);
  private readonly frameTimeScratch = new Float32Array(FRAME_TIME_RING_SIZE);
  private frameTimeHead = 0;
  private frameTimeCount = 0;
  private lastRenderTimeMs = 0;
  private externalFrameRecorded = false;
  private dynamicResEnabled = true;
  private dynamicResScale = 1.0;
  private evalFrameCounter = 0;
  private consecutiveSlowWindows = 0;
  private consecutiveFastWindows = 0;
  private cooldownWindows = 0;
  private lastP95Ms = 16.67;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    width: number,
    height: number,
    initialTier: DesktopQualityTier
  ) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.qualityTier = initialTier;

    const isWebGL2 = renderer.capabilities.isWebGL2;
    const composerDpr = this.getComposerDpr(initialTier);
    const msaaSamples = isWebGL2 ? (initialTier === 'ultra' ? 4 : initialTier === 'high' ? 2 : 0) : 0;

    const rt = new THREE.WebGLRenderTarget(
      Math.max(1, Math.floor(this.width * composerDpr)),
      Math.max(1, Math.floor(this.height * composerDpr)),
      {
        type: THREE.HalfFloatType,
        samples: msaaSamples,
      }
    );

    this.composer = new EffectComposer(renderer, rt);

    // Pass 1: Scene HDR Render
    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);

    // Pass 2: Safe Screen-Space Ground-Truth Ambient Occlusion (Ultra/High tier, sharing DepthTexture!)
    try {
      const gtaoScale = initialTier === 'ultra' ? 0.65 : 0.5;
      const gtaoW = Math.min(1440, Math.max(64, Math.floor(this.width * gtaoScale)));
      const gtaoH = Math.min(900, Math.max(64, Math.floor(this.height * gtaoScale)));
      const gtao = new DesktopGTAOPass(scene, camera, gtaoW, gtaoH);
      gtao.output = GTAOPass.OUTPUT.Default;
      gtao.blendIntensity = 0.46;
      gtao.updateGtaoMaterial({
        radius: 0.85,
        distanceExponent: 1.8,
        thickness: 1.0,
        scale: 1.12,
        samples: 12,
        distanceFallOff: 1.0,
        screenSpaceRadius: false,
      });
      gtao.updatePdMaterial({
        lumaPhi: 10,
        depthPhi: 2,
        normalPhi: 3,
        radius: 4,
        radiusExponent: 1,
        rings: 2,
        samples: 8,
      });
      this.gtaoPass = gtao;
      this.composer.addPass(gtao);
    } catch {
      this.gtaoPass = null;
    }

    // Pass 3: Volumetric Crepuscular Sun Shafts (linear HDR, reuses GTAO depthTexture!)
    this.sunShaftPass = new ShaderPass(VolumetricSunShaftShader);
    this.composer.addPass(this.sunShaftPass);

    // Pass 4: Selective HDR UnrealBloomPass (strictly > 1.28 so white blocks & sky stay razor-sharp!)
    const bloomW = Math.max(64, Math.floor(this.width * 0.5));
    const bloomH = Math.max(64, Math.floor(this.height * 0.5));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(bloomW, bloomH),
      0.24,
      0.34,
      1.28
    );
    this.composer.addPass(this.bloomPass);

    // Pass 5: AgX Tone Mapping & Linear -> sRGB Output
    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    // Pass 6: Combined Cinema Pass (Bokeh DoF + Boost Radial Blur/CA + 1.16 Saturation Lift + Vignette)
    this.cinemaPass = new ShaderPass(DesktopCinemaShader);
    this.cinemaPass.uniforms.uCameraNear.value = camera.near;
    this.cinemaPass.uniforms.uCameraFar.value = camera.far;
    this.composer.addPass(this.cinemaPass);

    // Unified pass sizing via applyQualityTier -> resizePasses guarantees GTAO never runs at native 2x DPR!
    this.applyQualityTier(initialTier);
  }

  private getComposerDpr(tier: DesktopQualityTier): number {
    const nativeDpr = window.devicePixelRatio || 1;
    if (tier === 'ultra') return Math.min(nativeDpr, 2);
    if (tier === 'high') return Math.min(nativeDpr, 1.5);
    return Math.min(nativeDpr, 1.25);
  }

  private syncDepthBindings(): void {
    const depthTex = this.gtaoPass?.enabled ? this.gtaoPass.getDepthTexture() : null;
    this.sunShaftPass.uniforms.tDepth.value = depthTex;
    this.cinemaPass.uniforms.tDepth.value = depthTex;
    this.cinemaPass.uniforms.uHasDepth.value = depthTex ? 1.0 : 0.0;
    if (!depthTex) {
      this.sunShaftPass.enabled = false;
    }
  }

  /**
   * Single unified pass-sizing path invoked by constructor, applyQualityTier(),
   * resize(), and dynamic resolution scaling so GTAO and Bloom ALWAYS stay bounded
   * (GTAO <= 1440x900) and never inflate to full native retina resolution.
   */
  private resizePasses(width: number, height: number): void {
    if (this.disposed) return;
    const safeW = Math.max(1, width);
    const safeH = Math.max(1, height);
    this.width = safeW;
    this.height = safeH;

    const baseDpr = this.getComposerDpr(this.qualityTier);
    const effectiveDpr = Math.max(0.5, baseDpr * this.dynamicResScale);

    // Note: EffectComposer.setSize propagates full (w * dpr, h * dpr) to every pass,
    // so we MUST immediately re-clamp GTAO and Bloom right after composer.setSize().
    this.composer.setPixelRatio(effectiveDpr);
    this.composer.setSize(safeW, safeH);

    if (this.gtaoPass) {
      const gtaoScale = (this.qualityTier === 'ultra' ? 0.65 : 0.5) * this.dynamicResScale;
      const gtaoW = Math.min(1440, Math.max(64, Math.floor(safeW * gtaoScale)));
      const gtaoH = Math.min(900, Math.max(64, Math.floor(safeH * gtaoScale)));
      this.gtaoPass.setSize(gtaoW, gtaoH);
    }

    const bloomScale = (this.qualityTier === 'ultra' ? 0.5 : 0.35) * this.dynamicResScale;
    this.bloomPass.setSize(
      Math.max(64, Math.floor(safeW * bloomScale)),
      Math.max(64, Math.floor(safeH * bloomScale))
    );

    this.sunShaftPass.uniforms.uAspect.value = safeW / safeH;
    this.cinemaPass.uniforms.uResolution.value.set(
      Math.max(1, Math.floor(safeW * effectiveDpr)),
      Math.max(1, Math.floor(safeH * effectiveDpr))
    );
    this.cinemaPass.uniforms.uCameraNear.value = this.camera.near;
    this.cinemaPass.uniforms.uCameraFar.value = this.camera.far;
    this.syncDepthBindings();
  }

  public applyQualityTier(tier: DesktopQualityTier): void {
    this.qualityTier = tier;

    if (this.gtaoPass) {
      this.gtaoPass.enabled = tier === 'ultra' || tier === 'high';
      this.gtaoPass.blendIntensity = tier === 'ultra' ? 0.46 : 0.34;
    }

    this.sunShaftPass.enabled = (tier === 'ultra' || tier === 'high') && Boolean(this.gtaoPass);
    this.cinemaPass.enabled = true;

    // Reset dynamic resolution cleanly when user explicitly changes quality tier
    this.dynamicResScale = 1.0;
    this.consecutiveSlowWindows = 0;
    this.consecutiveFastWindows = 0;
    this.cooldownWindows = 1;

    this.resizePasses(this.width, this.height);
  }

  public getQualityTier(): DesktopQualityTier {
    return this.qualityTier;
  }

  public setBloomStrength(strength: number): void {
    this.bloomPass.strength = strength;
  }

  public getBloomStrength(): number {
    return this.bloomPass.strength;
  }

  public setSaturation(saturation: number): void {
    this.cinemaPass.uniforms.uSaturation.value = THREE.MathUtils.clamp(saturation, 0.5, 1.6);
  }

  public getSaturation(): number {
    return this.cinemaPass.uniforms.uSaturation.value as number;
  }

  public setDynamicResolutionEnabled(enabled: boolean): void {
    this.dynamicResEnabled = enabled;
    if (!enabled && this.dynamicResScale !== 1.0) {
      this.dynamicResScale = 1.0;
      this.resizePasses(this.width, this.height);
    }
  }

  public getDynamicResolutionScale(): number {
    return this.dynamicResScale;
  }

  public getLastP95FrameTimeMs(): number {
    return this.lastP95Ms;
  }

  /**
   * Feeds a measured frame duration (ms) into the rolling 95th-percentile ring buffer
   * driving Dynamic Resolution Scaling (0.60..1.00) with hysteresis.
   */
  public recordFrameTime(ms: number): void {
    if (this.disposed || !Number.isFinite(ms)) return;
    this.externalFrameRecorded = true;
    // Ignore anomalous pauses (tab switch, modal, breakpoint) or sub-ms bursts
    if (ms < 1.0 || ms > 120.0) return;

    this.frameTimeRing[this.frameTimeHead] = ms;
    this.frameTimeHead = (this.frameTimeHead + 1) % FRAME_TIME_RING_SIZE;
    if (this.frameTimeCount < FRAME_TIME_RING_SIZE) {
      this.frameTimeCount++;
    }

    if (!this.dynamicResEnabled || this.frameTimeCount < 30) return;

    this.evalFrameCounter++;
    if (this.evalFrameCounter < EVAL_INTERVAL_FRAMES) return;
    this.evalFrameCounter = 0;

    // Copy active ring entries to scratch buffer and sort in-place (zero allocation)
    const n = this.frameTimeCount;
    for (let i = 0; i < n; i++) {
      this.frameTimeScratch[i] = this.frameTimeRing[i];
    }
    const view = this.frameTimeScratch.subarray(0, n);
    view.sort();
    const p95Idx = Math.min(n - 1, Math.floor(n * 0.95));
    const p95 = view[p95Idx];
    this.lastP95Ms = p95;

    if (this.cooldownWindows > 0) {
      this.cooldownWindows--;
      return;
    }

    // Hysteresis bands around 60 fps (16.67 ms):
    // Step down if p95 > 19.2 ms for 2 consecutive windows; step up if p95 < 13.8 ms for 4 consecutive windows
    if (p95 > 19.2) {
      this.consecutiveSlowWindows++;
      this.consecutiveFastWindows = 0;
      if (this.consecutiveSlowWindows >= 2 && this.dynamicResScale > MIN_DYNAMIC_RES_SCALE) {
        const drop = p95 > 24.5 ? 0.08 : 0.05;
        const nextScale = Math.max(
          MIN_DYNAMIC_RES_SCALE,
          Math.round((this.dynamicResScale - drop) * 100) / 100
        );
        if (nextScale !== this.dynamicResScale) {
          this.dynamicResScale = nextScale;
          this.consecutiveSlowWindows = 0;
          this.cooldownWindows = 2;
          this.resizePasses(this.width, this.height);
        }
      }
    } else if (p95 < 13.8) {
      this.consecutiveFastWindows++;
      this.consecutiveSlowWindows = 0;
      if (this.consecutiveFastWindows >= 4 && this.dynamicResScale < MAX_DYNAMIC_RES_SCALE) {
        const nextScale = Math.min(
          MAX_DYNAMIC_RES_SCALE,
          Math.round((this.dynamicResScale + 0.04) * 100) / 100
        );
        if (nextScale !== this.dynamicResScale) {
          this.dynamicResScale = nextScale;
          this.consecutiveFastWindows = 0;
          this.cooldownWindows = 3;
          this.resizePasses(this.width, this.height);
        }
      }
    } else {
      // Inside deadband (13.8..19.2 ms): hold steady with zero oscillation
      this.consecutiveSlowWindows = 0;
      this.consecutiveFastWindows = 0;
    }
  }

  public setSunScreen(uvX: number, uvY: number, intensity: number, colorHex: string): void {
    this.sunShaftPass.uniforms.uSunScreenPos.value.set(uvX, uvY);
    const tierScale = this.qualityTier === 'ultra' ? 1.0 : this.qualityTier === 'high' ? 0.72 : 0.0;
    this.sunShaftPass.uniforms.uIntensity.value = Math.max(0, intensity * tierScale);
    this.sunShaftPass.uniforms.uSunColor.value.set(colorHex);
  }

  public setCinemaParams(boostFactor: number, focusDist: number, bokehAperture: number): void {
    this.cinemaPass.uniforms.uBoostFactor.value = THREE.MathUtils.clamp(boostFactor, 0, 1);
    this.cinemaPass.uniforms.uFocusDist.value = Math.max(2, focusDist);
    const allowBokeh = this.qualityTier !== 'balanced' && Boolean(this.gtaoPass?.enabled);
    this.cinemaPass.uniforms.uBokehAperture.value = allowBokeh
      ? THREE.MathUtils.clamp(bokehAperture, 0, 1)
      : 0;
  }

  public resize(width: number, height: number): void {
    if (this.disposed) return;
    this.resizePasses(width, height);
  }

  public render(): void {
    if (this.disposed) return;

    const now = performance.now();
    if (!this.externalFrameRecorded && this.lastRenderTimeMs > 0) {
      this.recordFrameTime(now - this.lastRenderTimeMs);
    }
    this.lastRenderTimeMs = now;
    this.externalFrameRecorded = false;

    this.composer.render();
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.gtaoPass?.dispose();
    this.gtaoPass = null;
    this.sunShaftPass.dispose();
    this.bloomPass.dispose();
    this.outputPass.dispose();
    this.cinemaPass.dispose();
    this.composer.dispose();
    void this.renderer;
    void this.scene;
    void this.camera;
    void this.renderPass;
  }
}
