import { COURSE_LAYOUT_SPECS } from '../data/numberblocks';
import { IS_DESKTOP_EDITION } from '../platform/capabilities';
import { AtmosphereTheme, CourseLayoutSetting, HudState } from '../types/game';

export interface DesktopHudHandlers {
  onTogglePhotoMode: () => void;
  onSavePhoto: () => void;
  onToggleFullscreen: () => void;
  onChangeAtmosphere: (theme: AtmosphereTheme) => void;
  onPhotoFovChange: (fov: number) => void;
  onPhotoBokehChange: (aperture: number) => void;
  onTogglePause?: () => void;
}

export interface MinimapPoint {
  x: number;
  z: number;
}

export interface MinimapMarker {
  x: number;
  z: number;
  kind: 'fork' | 'pitstop' | 'rebuild' | 'finish';
}

export interface MinimapRacerDot {
  id: number;
  x: number;
  z: number;
  color: string;
  isPlayer: boolean;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

const MINIMAP_W = 150;
const MINIMAP_H = 190;
const MINIMAP_PAD = 16;

// Speedometer arc geometry (240-degree sweep from 150deg to 390deg)
const SPEEDO_RADIUS = 50;
const SPEEDO_CIRCUMFERENCE = 2 * Math.PI * SPEEDO_RADIUS;
const SPEEDO_ARC_FRACTION = 240 / 360;
const SPEEDO_ARC_LEN = SPEEDO_CIRCUMFERENCE * SPEEDO_ARC_FRACTION;
const SPEEDO_MAX_KMH = 120;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string>
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, v);
  }
  return node;
}

function createCameraSvg(): SVGSVGElement {
  const svg = svgEl('svg', { viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true' });
  svg.append(
    svgEl('path', {
      d: 'M4 8.5A2.5 2.5 0 0 1 6.5 6h1.6l1.3-2h5.2l1.3 2h1.6A2.5 2.5 0 0 1 20 8.5v9A2.5 2.5 0 0 1 17.5 20h-11A2.5 2.5 0 0 1 4 17.5v-9Z',
      stroke: 'currentColor',
      'stroke-width': '2.1',
      'stroke-linejoin': 'round',
    }),
    svgEl('circle', {
      cx: '12',
      cy: '13',
      r: '3.6',
      stroke: 'currentColor',
      'stroke-width': '2.1',
    }),
    svgEl('circle', {
      cx: '17.2',
      cy: '9.4',
      r: '1',
      fill: 'currentColor',
    })
  );
  return svg;
}

function createFullscreenSvg(): SVGSVGElement {
  const svg = svgEl('svg', { viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true' });
  svg.append(
    svgEl('path', {
      d: 'M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15',
      stroke: 'currentColor',
      'stroke-width': '2.2',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    })
  );
  return svg;
}

function createSunSvg(): SVGSVGElement {
  const svg = svgEl('svg', { viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true' });
  svg.append(
    svgEl('circle', {
      cx: '12',
      cy: '12',
      r: '4.2',
      fill: 'currentColor',
    }),
    svgEl('path', {
      d: 'M12 2.5v2.4M12 19.1v2.4M4.9 4.9l1.7 1.7M17.4 17.4l1.7 1.7M2.5 12h2.4M19.1 12h2.4M4.9 19.1l1.7-1.7M17.4 6.6l1.7-1.7',
      stroke: 'currentColor',
      'stroke-width': '2',
      'stroke-linecap': 'round',
    })
  );
  return svg;
}

function createSunsetSvg(): SVGSVGElement {
  const svg = svgEl('svg', { viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true' });
  svg.append(
    svgEl('path', {
      d: 'M4 16h16M7 19.5h10',
      stroke: 'currentColor',
      'stroke-width': '2.1',
      'stroke-linecap': 'round',
    }),
    svgEl('path', {
      d: 'M7.5 16a4.5 4.5 0 0 1 9 0',
      fill: 'currentColor',
    }),
    svgEl('path', {
      d: 'M12 5.5V8M6.2 8.8l1.6 1.6M17.8 8.8l-1.6 1.6',
      stroke: 'currentColor',
      'stroke-width': '2',
      'stroke-linecap': 'round',
    })
  );
  return svg;
}

function createStarlightSvg(): SVGSVGElement {
  const svg = svgEl('svg', { viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true' });
  svg.append(
    svgEl('path', {
      d: 'M14.8 4.2a7.5 7.5 0 1 0 5 11.7 6.3 6.3 0 0 1-5-11.7Z',
      fill: 'currentColor',
    }),
    svgEl('path', {
      d: 'M18.5 5v3M17 6.5h3',
      stroke: 'currentColor',
      'stroke-width': '1.8',
      'stroke-linecap': 'round',
    })
  );
  return svg;
}

function createPlaySvg(): SVGSVGElement {
  const svg = svgEl('svg', { viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true' });
  svg.append(
    svgEl('path', {
      d: 'M7 5.5v13l11-6.5-11-6.5Z',
      fill: 'currentColor',
      stroke: 'currentColor',
      'stroke-width': '1.5',
      'stroke-linejoin': 'round',
    })
  );
  return svg;
}

function createCheckSvg(): SVGSVGElement {
  const svg = svgEl('svg', { viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true' });
  svg.append(
    svgEl('path', {
      d: 'M5 12.5 9.5 17 19 7',
      stroke: 'currentColor',
      'stroke-width': '2.6',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    })
  );
  return svg;
}

export class DesktopHud {
  private readonly root: HTMLElement;
  private readonly handlers: DesktopHudHandlers;
  private readonly mounted: boolean;

  private container: HTMLElement | null = null;
  private minimapCard: HTMLElement | null = null;
  private minimapTitleEl: HTMLElement | null = null;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private minimapCtx: CanvasRenderingContext2D | null = null;
  private minimapStaticCanvas: HTMLCanvasElement | null = null;
  private minimapStaticCtx: CanvasRenderingContext2D | null = null;
  private minimapStaticDirty = true;

  private speedoCard: HTMLElement | null = null;
  private speedoArcFill: SVGPathElement | null = null;
  private speedoValueEl: HTMLElement | null = null;
  private speedoBoostTag: HTMLElement | null = null;
  private driftTierBadgeEl: HTMLElement | null = null;
  private driftSegments: HTMLElement[] = [];
  private controlHintEl: HTMLElement | null = null;
  private pausePromptBtn: HTMLButtonElement | null = null;
  private pausePromptKeyEl: HTMLElement | null = null;
  private coopBadgeEl: HTMLElement | null = null;

  private actionsBar: HTMLElement | null = null;
  private photoBar: HTMLElement | null = null;
  private viewfinderOverlay: HTMLElement | null = null;
  private fovSlider: HTMLInputElement | null = null;
  private fovValueEl: HTMLElement | null = null;
  private bokehSlider: HTMLInputElement | null = null;
  private bokehValueEl: HTMLElement | null = null;
  private themeButtons = new Map<AtmosphereTheme, HTMLButtonElement>();

  private toastEl: HTMLElement | null = null;
  private toastTextEl: HTMLElement | null = null;
  private toastTimer: number | null = null;

  private trackPoints: MinimapPoint[] = [];
  private trackMarkers: MinimapMarker[] = [];
  private bounds = { minX: -50, maxX: 50, minZ: -50, maxZ: 50 };
  private lastPlayerPos: { x: number; z: number } | null = null;
  private playerHeadingRad = 0;

  private isVisible = false;
  private isPhotoMode = false;
  private currentTheme: AtmosphereTheme = 'morning';
  private currentCourseLayout: CourseLayoutSetting | null = null;
  private lastGamepadPrompt: boolean | null = null;
  private explicitCalmCamera: boolean | null = null;
  private systemReducedMotion = false;
  private lastCalmApplied: boolean | null = null;

  // Diffed HUD state caches (zero redundant DOM writes at 20 Hz)
  private lastSpeed = -1;
  private lastArcOffset = '';
  private lastBoosting: boolean | null = null;
  private lastDrifting: boolean | null = null;
  private lastSlipstreaming: boolean | null = null;
  private lastDriftTier = -1;
  private lastBoostTagKey = '';
  private lastDriftSegPcts: [number, number, number] = [-1, -1, -1];
  private lastPaused: boolean | null = null;
  private lastCoopActive: boolean | null = null;
  private disposed = false;
  private readonly cleanups: Array<() => void> = [];

  constructor(root: HTMLElement, handlers: DesktopHudHandlers) {
    this.root = root;
    this.handlers = handlers;
    this.mounted = IS_DESKTOP_EDITION;

    if (!this.mounted) {
      return;
    }

    this.bindReducedMotionListener();
    this.buildDom();
    this.syncCalmCameraClass();
  }

  private bindReducedMotionListener(): void {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    try {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.systemReducedMotion = mq.matches;
      const onChange = (ev: MediaQueryListEvent): void => {
        this.systemReducedMotion = ev.matches;
        this.syncCalmCameraClass();
      };
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', onChange);
        this.cleanups.push(() => mq.removeEventListener('change', onChange));
      }
    } catch {
      // Ignore restricted matchMedia contexts
    }
  }

  public setCalmCamera(calm: boolean): void {
    this.explicitCalmCamera = Boolean(calm);
    this.syncCalmCameraClass();
  }

  private syncCalmCameraClass(): void {
    if (!this.container) return;
    const bodyCalm =
      typeof document !== 'undefined' &&
      document.body.classList.contains('calm-camera');
    const active = Boolean(
      this.explicitCalmCamera === true ||
        (this.explicitCalmCamera === null && bodyCalm) ||
        this.systemReducedMotion
    );
    if (active !== this.lastCalmApplied) {
      this.lastCalmApplied = active;
      this.container.classList.toggle('calm-camera', active);
    }
  }

  private buildDom(): void {
    const container = el('div', 'nb-desktop-hud');
    container.setAttribute('aria-hidden', 'true');
    this.container = container;

    // 1. Bottom-Left: Live Mario Kart Spline Minimap (150x190)
    const minimapCard = el('div', 'nb-minimap-card');
    const minimapHead = el('div', 'nb-minimap-head');
    const minimapTitle = el('span', 'nb-minimap-title', 'COURSE MAP');
    this.minimapTitleEl = minimapTitle;
    minimapHead.appendChild(minimapTitle);

    const canvas = document.createElement('canvas');
    canvas.className = 'nb-minimap-canvas';
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = MINIMAP_W * dpr;
    canvas.height = MINIMAP_H * dpr;
    canvas.style.width = `${MINIMAP_W}px`;
    canvas.style.height = `${MINIMAP_H}px`;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.scale(dpr, dpr);
    }

    const staticCanvas = document.createElement('canvas');
    staticCanvas.width = MINIMAP_W * dpr;
    staticCanvas.height = MINIMAP_H * dpr;
    const staticCtx = staticCanvas.getContext('2d');
    if (staticCtx) {
      staticCtx.scale(dpr, dpr);
    }

    minimapCard.append(minimapHead, canvas);
    this.minimapCard = minimapCard;
    this.minimapCanvas = canvas;
    this.minimapCtx = ctx;
    this.minimapStaticCanvas = staticCanvas;
    this.minimapStaticCtx = staticCtx;
    this.minimapStaticDirty = true;

    // 2. Bottom-Right: Animated SVG Speedometer & 3-Tier Drift Mini-Turbo Arc + Hint Pill
    const speedoWrap = el('div', 'nb-speedo-wrap');
    const speedoCard = el('div', 'nb-speedo-card');

    const dialWrap = el('div', 'nb-speedo-dial');
    const svg = svgEl('svg', {
      viewBox: '0 0 128 128',
      class: 'nb-speedo-svg',
      'aria-hidden': 'true',
    });

    const defs = svgEl('defs', {});
    const grad = svgEl('linearGradient', {
      id: 'nb-speedo-grad',
      x1: '0%',
      y1: '100%',
      x2: '100%',
      y2: '0%',
    });
    grad.append(
      svgEl('stop', { offset: '0%', 'stop-color': '#29B6F6' }),
      svgEl('stop', { offset: '55%', 'stop-color': '#66BB6A' }),
      svgEl('stop', { offset: '82%', 'stop-color': '#FFD54F' }),
      svgEl('stop', { offset: '100%', 'stop-color': '#FF5252' })
    );
    defs.appendChild(grad);
    svg.appendChild(defs);

    const arcPathD = this.describeArc(64, 64, SPEEDO_RADIUS, 150, 390);
    const arcBg = svgEl('path', {
      d: arcPathD,
      class: 'nb-speedo-arc-bg',
    });
    const arcFill = svgEl('path', {
      d: arcPathD,
      class: 'nb-speedo-arc-fill',
      stroke: 'url(#nb-speedo-grad)',
      'stroke-dasharray': `${SPEEDO_ARC_LEN.toFixed(2)} ${SPEEDO_CIRCUMFERENCE.toFixed(2)}`,
      'stroke-dashoffset': SPEEDO_ARC_LEN.toFixed(2),
    });
    this.speedoArcFill = arcFill;

    // Crisp radial tick marks
    const ticksGroup = svgEl('g', { class: 'nb-speedo-ticks' });
    for (let i = 0; i <= 8; i += 1) {
      const deg = 150 + (i / 8) * 240;
      const rad = (deg * Math.PI) / 180;
      const rIn = i % 2 === 0 ? 39 : 41.5;
      const rOut = 45;
      ticksGroup.appendChild(
        svgEl('line', {
          x1: (64 + Math.cos(rad) * rIn).toFixed(1),
          y1: (64 + Math.sin(rad) * rIn).toFixed(1),
          x2: (64 + Math.cos(rad) * rOut).toFixed(1),
          y2: (64 + Math.sin(rad) * rOut).toFixed(1),
        })
      );
    }

    svg.append(arcBg, ticksGroup, arcFill);

    const readout = el('div', 'nb-speedo-readout');
    this.speedoValueEl = el('div', 'nb-speedo-value', '0');
    const unitEl = el('div', 'nb-speedo-unit', 'km/h');
    this.speedoBoostTag = el('div', 'nb-speedo-boost-tag', 'TURBO');
    readout.append(this.speedoValueEl, unitEl, this.speedoBoostTag);

    dialWrap.append(svg, readout);

    // 3-Tier Drift Mini-Turbo Arc Bar (Tier 1 Blue -> Tier 2 Orange -> Tier 3 Gold)
    const driftWrap = el('div', 'nb-drift-bar');
    const driftHead = el('div', 'nb-drift-head');
    const driftLabel = el('span', 'nb-drift-label', 'DRIFT MT');
    this.driftTierBadgeEl = el('span', 'nb-drift-tier-badge', '');
    this.driftTierBadgeEl.hidden = true;
    driftHead.append(driftLabel, this.driftTierBadgeEl);
    const driftSegs = el('div', 'nb-drift-segments');
    const tierClasses = ['is-tier-1', 'is-tier-2', 'is-tier-3'] as const;
    for (let i = 0; i < 3; i += 1) {
      const seg = el('div', `nb-drift-seg ${tierClasses[i]}`);
      const fill = el('div', 'nb-drift-seg-fill');
      seg.appendChild(fill);
      driftSegs.appendChild(seg);
      this.driftSegments.push(seg);
    }
    driftWrap.append(driftHead, driftSegs);

    speedoCard.append(dialWrap, driftWrap);
    this.speedoCard = speedoCard;

    this.controlHintEl = el(
      'div',
      'nb-console-hint-pill',
      'A/D Steer • SPACE Hop • SHIFT Drift • E Power • ESC Pause • P Photo'
    );

    speedoWrap.append(speedoCard, this.controlHintEl);

    // 3. Top-Right Quick Action Chips (2P Co-Op Badge + Pause Prompt + Photo Mode + Fullscreen)
    const actionsBar = el('div', 'nb-desktop-actions');

    const coopBadge = el('span', 'nb-desktop-coop-badge coop-p2-badge', '🎮 P2 Helper Active!');
    coopBadge.setAttribute('role', 'status');
    coopBadge.setAttribute('aria-live', 'polite');
    coopBadge.hidden = true;
    this.coopBadgeEl = coopBadge;

    const pauseBtn = el('button', 'nb-desktop-chip-btn nb-desktop-pause-prompt') as HTMLButtonElement;
    pauseBtn.type = 'button';
    pauseBtn.setAttribute('aria-label', 'Pause Race (Esc)');
    const pauseKey = el('span', 'nb-desktop-chip-key', 'ESC');
    this.pausePromptKeyEl = pauseKey;
    pauseBtn.append(el('span', undefined, 'Pause'), pauseKey);
    this.listen(pauseBtn, 'click', () => this.handlers.onTogglePause?.());
    this.pausePromptBtn = pauseBtn;

    const photoBtn = el('button', 'nb-desktop-chip-btn') as HTMLButtonElement;
    photoBtn.type = 'button';
    photoBtn.setAttribute('aria-label', 'Toggle Photo Mode (P)');
    photoBtn.append(createCameraSvg(), el('span', 'nb-desktop-chip-key', 'P'));
    this.listen(photoBtn, 'click', () => this.handlers.onTogglePhotoMode());

    const fsBtn = el('button', 'nb-desktop-chip-btn') as HTMLButtonElement;
    fsBtn.type = 'button';
    fsBtn.setAttribute('aria-label', 'Toggle Fullscreen (F11)');
    fsBtn.append(createFullscreenSvg(), el('span', 'nb-desktop-chip-key', 'F11'));
    this.listen(fsBtn, 'click', () => this.handlers.onToggleFullscreen());

    actionsBar.append(coopBadge, pauseBtn, photoBtn, fsBtn);
    this.actionsBar = actionsBar;

    // 4. Cinematic Photo Mode Studio Panel + Viewfinder
    const viewfinder = el('div', 'nb-photo-viewfinder');
    viewfinder.append(
      el('span', 'nb-vf-corner nb-vf-tl'),
      el('span', 'nb-vf-corner nb-vf-tr'),
      el('span', 'nb-vf-corner nb-vf-bl'),
      el('span', 'nb-vf-corner nb-vf-br')
    );
    const vfBadge = el('div', 'nb-photo-vf-badge');
    vfBadge.append(createCameraSvg(), el('span', undefined, 'PHOTO STUDIO'));
    viewfinder.appendChild(vfBadge);
    this.viewfinderOverlay = viewfinder;

    const photoBar = el('div', 'nb-photo-bar');

    // FOV Slider (25deg - 85deg)
    const fovGroup = el('div', 'nb-photo-control');
    const fovHead = el('div', 'nb-photo-control-head');
    fovHead.appendChild(el('span', 'nb-photo-label', 'LENS FOV'));
    this.fovValueEl = el('span', 'nb-photo-val', '58°');
    fovHead.appendChild(this.fovValueEl);

    const fovSlider = document.createElement('input');
    fovSlider.type = 'range';
    fovSlider.min = '25';
    fovSlider.max = '85';
    fovSlider.step = '1';
    fovSlider.value = '58';
    fovSlider.className = 'nb-photo-slider';
    fovSlider.setAttribute('aria-label', 'Camera Field of View');
    this.listen(fovSlider, 'input', () => {
      const val = Number(fovSlider.value);
      if (this.fovValueEl) this.fovValueEl.textContent = `${val}°`;
      this.handlers.onPhotoFovChange(val);
    });
    this.fovSlider = fovSlider;
    fovGroup.append(fovHead, fovSlider);

    // Bokeh Depth Blur Slider (0 - 100%)
    const bokehGroup = el('div', 'nb-photo-control');
    const bokehHead = el('div', 'nb-photo-control-head');
    bokehHead.appendChild(el('span', 'nb-photo-label', 'BOKEH BLUR'));
    this.bokehValueEl = el('span', 'nb-photo-val', '35%');
    bokehHead.appendChild(this.bokehValueEl);

    const bokehSlider = document.createElement('input');
    bokehSlider.type = 'range';
    bokehSlider.min = '0';
    bokehSlider.max = '100';
    bokehSlider.step = '1';
    bokehSlider.value = '35';
    bokehSlider.className = 'nb-photo-slider';
    bokehSlider.setAttribute('aria-label', 'Bokeh Depth Blur');
    this.listen(bokehSlider, 'input', () => {
      const val = Number(bokehSlider.value);
      if (this.bokehValueEl) this.bokehValueEl.textContent = `${val}%`;
      this.handlers.onPhotoBokehChange(val / 100);
    });
    this.bokehSlider = bokehSlider;
    bokehGroup.append(bokehHead, bokehSlider);

    // Time-of-Day Switcher (Morning | Sunset | Starlight)
    const themeGroup = el('div', 'nb-photo-theme-group');
    const themeOptions: Array<{
      id: AtmosphereTheme;
      label: string;
      icon: () => SVGSVGElement;
    }> = [
      { id: 'morning', label: 'Morning', icon: createSunSvg },
      { id: 'sunset', label: 'Sunset', icon: createSunsetSvg },
      { id: 'starlight', label: 'Starlight', icon: createStarlightSvg },
    ];
    for (const opt of themeOptions) {
      const btn = el('button', 'nb-photo-theme-btn') as HTMLButtonElement;
      btn.type = 'button';
      btn.append(opt.icon(), el('span', undefined, opt.label));
      this.listen(btn, 'click', () => {
        this.setActiveTheme(opt.id);
        this.handlers.onChangeAtmosphere(opt.id);
      });
      this.themeButtons.set(opt.id, btn);
      themeGroup.appendChild(btn);
    }

    // CTA Buttons: Snap Poster PNG + Resume (P)
    const ctaGroup = el('div', 'nb-photo-cta-group');
    const snapBtn = el('button', 'nb-btn nb-btn--green nb-photo-snap-btn') as HTMLButtonElement;
    snapBtn.type = 'button';
    snapBtn.append(createCameraSvg(), el('span', undefined, 'Snap Poster PNG'));
    this.listen(snapBtn, 'click', () => this.handlers.onSavePhoto());

    const resumeBtn = el('button', 'nb-btn nb-btn--white nb-photo-resume-btn') as HTMLButtonElement;
    resumeBtn.type = 'button';
    resumeBtn.append(createPlaySvg(), el('span', undefined, 'Resume (P)'));
    this.listen(resumeBtn, 'click', () => this.handlers.onTogglePhotoMode());

    ctaGroup.append(snapBtn, resumeBtn);

    photoBar.append(fovGroup, bokehGroup, themeGroup, ctaGroup);
    this.photoBar = photoBar;

    // Photo Saved Toast
    const toast = el('div', 'nb-photo-toast');
    toast.appendChild(createCheckSvg());
    this.toastTextEl = el('span', undefined, 'Poster saved!');
    toast.appendChild(this.toastTextEl);
    this.toastEl = toast;

    container.append(
      viewfinder,
      minimapCard,
      speedoWrap,
      actionsBar,
      photoBar,
      toast
    );

    this.root.appendChild(container);
    this.setActiveTheme(this.currentTheme);
    this.drawMinimap([]);
  }

  public setVisible(visible: boolean): void {
    if (!this.mounted || this.disposed || !this.container) return;
    this.isVisible = visible;
    this.container.classList.toggle('is-visible', visible);
    this.container.setAttribute('aria-hidden', String(!visible));
    if (!visible && this.isPhotoMode) {
      this.setPhotoMode(false);
    }
  }

  public setTrackOutline(
    points: Array<{ x: number; z: number }>,
    markers?: Array<{ x: number; z: number; kind: 'fork' | 'pitstop' | 'rebuild' | 'finish' }>
  ): void {
    if (!this.mounted || this.disposed) return;
    this.trackPoints = points.map((p) => ({ x: p.x, z: p.z }));
    this.trackMarkers = markers ? markers.map((m) => ({ ...m })) : [];

    if (this.trackPoints.length > 0) {
      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      for (const pt of this.trackPoints) {
        if (pt.x < minX) minX = pt.x;
        if (pt.x > maxX) maxX = pt.x;
        if (pt.z < minZ) minZ = pt.z;
        if (pt.z > maxZ) maxZ = pt.z;
      }
      // Ensure non-zero span so straight tracks still render cleanly
      if (maxX - minX < 10) {
        const midX = (minX + maxX) * 0.5;
        minX = midX - 20;
        maxX = midX + 20;
      }
      if (maxZ - minZ < 10) {
        const midZ = (minZ + maxZ) * 0.5;
        minZ = midZ - 20;
        maxZ = midZ + 20;
      }
      this.bounds = { minX, maxX, minZ, maxZ };
    }

    this.minimapStaticDirty = true;
    this.drawMinimap([]);
  }

  public update(hud: HudState): void {
    if (!this.mounted || this.disposed) return;

    this.syncCalmCameraClass();

    const speed = Math.max(0, Math.round(hud.speedKmh));
    if (speed !== this.lastSpeed) {
      this.lastSpeed = speed;
      if (this.speedoValueEl) {
        this.speedoValueEl.textContent = String(speed);
      }
      const frac = Math.max(0, Math.min(1, speed / SPEEDO_MAX_KMH));
      const offsetStr = (SPEEDO_ARC_LEN * (1 - frac)).toFixed(2);
      if (offsetStr !== this.lastArcOffset && this.speedoArcFill) {
        this.lastArcOffset = offsetStr;
        this.speedoArcFill.style.strokeDashoffset = offsetStr;
      }
    }

    const driftTier = hud.driftTier ?? 0;
    const driftCharge = Math.max(0, Math.min(1, hud.driftCharge ?? 0));
    const boosting = Boolean(hud.isBoosting);
    const drifting = driftTier > 0 || driftCharge > 0.04;
    const slipstreaming =
      Boolean(hud.isSlipstreaming) || (hud.slipstreamCharge ?? 0) > 0.25;

    if (this.speedoCard) {
      if (boosting !== this.lastBoosting) {
        this.lastBoosting = boosting;
        this.speedoCard.classList.toggle('is-boosting', boosting);
      }
      if (drifting !== this.lastDrifting) {
        this.lastDrifting = drifting;
        this.speedoCard.classList.toggle('is-drifting', drifting);
      }
      if (slipstreaming !== this.lastSlipstreaming) {
        this.lastSlipstreaming = slipstreaming;
        this.speedoCard.classList.toggle('is-slipstreaming', slipstreaming);
      }
      if (driftTier !== this.lastDriftTier) {
        this.speedoCard.dataset.driftTier = String(driftTier);
      }
    }

    // Drift Tier Badge (Tier 1 Blue / Tier 2 Orange / Tier 3 Gold)
    if (driftTier !== this.lastDriftTier) {
      this.lastDriftTier = driftTier;
      if (this.driftTierBadgeEl) {
        if (driftTier > 0) {
          this.driftTierBadgeEl.hidden = false;
          this.driftTierBadgeEl.textContent =
            driftTier === 3 ? 'TIER 3 GOLD!' : driftTier === 2 ? 'TIER 2' : 'TIER 1';
          this.driftTierBadgeEl.className = `nb-drift-tier-badge is-tier-${driftTier}`;
        } else {
          this.driftTierBadgeEl.hidden = true;
          this.driftTierBadgeEl.className = 'nb-drift-tier-badge';
        }
      }
    }

    const boostTagKey = boosting
      ? 'turbo'
      : slipstreaming
        ? 'slip'
        : driftTier > 0
          ? `tier-${driftTier}`
          : 'none';
    if (boostTagKey !== this.lastBoostTagKey && this.speedoBoostTag) {
      this.lastBoostTagKey = boostTagKey;
      if (boosting) {
        this.speedoBoostTag.textContent = 'TURBO!';
        this.speedoBoostTag.className = 'nb-speedo-boost-tag is-active is-turbo';
      } else if (slipstreaming) {
        this.speedoBoostTag.textContent = 'SLIPSTREAM';
        this.speedoBoostTag.className = 'nb-speedo-boost-tag is-active is-slipstream';
      } else if (driftTier === 3) {
        this.speedoBoostTag.textContent = 'GOLD MT!';
        this.speedoBoostTag.className = 'nb-speedo-boost-tag is-active is-tier-3';
      } else if (driftTier === 2) {
        this.speedoBoostTag.textContent = 'SUPER MT';
        this.speedoBoostTag.className = 'nb-speedo-boost-tag is-active is-tier-2';
      } else if (driftTier === 1) {
        this.speedoBoostTag.textContent = 'MINI MT';
        this.speedoBoostTag.className = 'nb-speedo-boost-tag is-active is-tier-1';
      } else {
        this.speedoBoostTag.textContent = '';
        this.speedoBoostTag.className = 'nb-speedo-boost-tag';
      }
    }

    // 3-tier segmented Drift Mini-Turbo charge bar (diffed per segment!)
    for (let i = 0; i < this.driftSegments.length; i += 1) {
      const seg = this.driftSegments[i];
      const fill = seg.firstElementChild as HTMLElement | null;
      const tierNum = i + 1;
      const active = driftTier >= tierNum;
      const segStart = i / 3;
      const segSpan = 1 / 3;
      const localFill = Math.max(0, Math.min(1, (driftCharge - segStart) / segSpan));
      const pct = Math.round((active ? 1 : localFill) * 100);
      if (pct !== this.lastDriftSegPcts[i]) {
        this.lastDriftSegPcts[i] = pct;
        seg.classList.toggle('is-lit', active);
        if (fill) {
          fill.style.width = `${pct}%`;
        }
      } else {
        const isLit = seg.classList.contains('is-lit');
        if (isLit !== active) {
          seg.classList.toggle('is-lit', active);
        }
      }
    }

    // Race Pause state & prompt chip (diffed)
    const isPaused = Boolean(hud.isPaused);
    if (isPaused !== this.lastPaused) {
      this.lastPaused = isPaused;
      this.container?.classList.toggle('is-paused', isPaused);
      if (this.pausePromptBtn) {
        this.pausePromptBtn.hidden = isPaused;
      }
    }

    // 2P Co-Op Helper Badge (diffed)
    const coopActive = Boolean(hud.coopP2Active);
    if (coopActive !== this.lastCoopActive) {
      this.lastCoopActive = coopActive;
      if (this.coopBadgeEl) {
        this.coopBadgeEl.hidden = !coopActive;
      }
    }

    const useGamepad = Boolean(hud.activeGamepad);
    if (this.lastGamepadPrompt !== useGamepad) {
      this.lastGamepadPrompt = useGamepad;
      if (this.controlHintEl) {
        this.controlHintEl.textContent = useGamepad
          ? 'L-Stick Steer • A Hop • RB/B Drift • LB/Y Power • ≡ Pause'
          : 'A/D Steer • SPACE Hop • SHIFT Drift • E Power • ESC Pause • P Photo';
      }
      if (this.pausePromptKeyEl) {
        this.pausePromptKeyEl.textContent = useGamepad ? '≡' : 'ESC';
      }
    }

    if (hud.courseLayout && hud.courseLayout !== this.currentCourseLayout) {
      this.currentCourseLayout = hud.courseLayout;
      if (this.minimapTitleEl) {
        this.minimapTitleEl.textContent =
          COURSE_LAYOUT_SPECS[hud.courseLayout].minimapTitle;
      }
    }

    if (hud.atmosphereTheme && hud.atmosphereTheme !== this.currentTheme) {
      this.setActiveTheme(hud.atmosphereTheme);
    }

    if (hud.isPhotoMode !== undefined && hud.isPhotoMode !== this.isPhotoMode) {
      this.setPhotoMode(hud.isPhotoMode);
    }
  }

  public updateMinimap(
    racers: Array<{ id: number; x: number; z: number; color: string; isPlayer: boolean }>
  ): void {
    if (!this.mounted || this.disposed) return;
    if (!this.isVisible || this.isPhotoMode) return;

    const player = racers.find((r) => r.isPlayer);
    if (player) {
      if (this.lastPlayerPos) {
        const dx = player.x - this.lastPlayerPos.x;
        const dz = player.z - this.lastPlayerPos.z;
        if (dx * dx + dz * dz > 0.04) {
          this.playerHeadingRad = Math.atan2(dx, dz);
        }
      }
      this.lastPlayerPos = { x: player.x, z: player.z };
    }

    this.drawMinimap(racers);
  }

  public setPhotoMode(
    active: boolean,
    fov?: number,
    bokeh?: number,
    theme?: AtmosphereTheme
  ): void {
    if (!this.mounted || this.disposed || !this.container) return;
    this.isPhotoMode = active;
    this.container.classList.toggle('is-photo-mode', active);
    document.body.classList.toggle('nb-photo-mode', active);

    if (fov !== undefined && this.fovSlider && this.fovValueEl) {
      const clampedFov = Math.round(Math.max(25, Math.min(85, fov)));
      this.fovSlider.value = String(clampedFov);
      this.fovValueEl.textContent = `${clampedFov}°`;
    }

    if (bokeh !== undefined && this.bokehSlider && this.bokehValueEl) {
      const pct = bokeh <= 1 ? Math.round(bokeh * 100) : Math.round(bokeh);
      const clampedPct = Math.max(0, Math.min(100, pct));
      this.bokehSlider.value = String(clampedPct);
      this.bokehValueEl.textContent = `${clampedPct}%`;
    }

    if (theme) {
      this.setActiveTheme(theme);
    }
  }

  public showPhotoSavedToast(label: string, tone: 'success' | 'error' = 'success'): void {
    if (!this.mounted || this.disposed || !this.toastEl || !this.toastTextEl) return;
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    this.toastTextEl.textContent = label;
    this.toastEl.classList.toggle('is-error', tone === 'error');
    this.toastEl.setAttribute('role', tone === 'error' ? 'alert' : 'status');
    this.toastEl.classList.remove('is-visible');
    void this.toastEl.offsetWidth;
    this.toastEl.classList.add('is-visible');
    this.toastTimer = window.setTimeout(() => {
      this.toastEl?.classList.remove('is-visible');
      this.toastTimer = null;
    }, tone === 'error' ? 5000 : 2800);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    document.body.classList.remove('nb-photo-mode');
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    for (const off of this.cleanups) {
      off();
    }
    this.cleanups.length = 0;
    this.themeButtons.clear();
    this.driftSegments = [];
    this.container?.remove();
    this.container = null;
    this.minimapCard = null;
    this.minimapTitleEl = null;
    this.minimapCanvas = null;
    this.minimapCtx = null;
    this.minimapStaticCanvas = null;
    this.minimapStaticCtx = null;
    this.currentCourseLayout = null;
    this.speedoCard = null;
    this.speedoArcFill = null;
    this.speedoValueEl = null;
    this.speedoBoostTag = null;
    this.driftTierBadgeEl = null;
    this.controlHintEl = null;
    this.pausePromptBtn = null;
    this.pausePromptKeyEl = null;
    this.coopBadgeEl = null;
    this.actionsBar = null;
    this.photoBar = null;
    this.viewfinderOverlay = null;
    this.fovSlider = null;
    this.fovValueEl = null;
    this.bokehSlider = null;
    this.bokehValueEl = null;
    this.toastEl = null;
    this.toastTextEl = null;
  }

  private setActiveTheme(theme: AtmosphereTheme): void {
    this.currentTheme = theme;
    for (const [id, btn] of this.themeButtons.entries()) {
      const active = id === theme;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
  }

  private projectToMinimap(x: number, z: number): { cx: number; cy: number } {
    const drawW = MINIMAP_W - MINIMAP_PAD * 2;
    const drawH = MINIMAP_H - 26 - MINIMAP_PAD * 2;
    const spanX = Math.max(1, this.bounds.maxX - this.bounds.minX);
    const spanZ = Math.max(1, this.bounds.maxZ - this.bounds.minZ);
    const scale = Math.min(drawW / spanX, drawH / spanZ);

    const offsetX = MINIMAP_PAD + (drawW - spanX * scale) * 0.5;
    const offsetY = 26 + MINIMAP_PAD + (drawH - spanZ * scale) * 0.5;

    const cx = offsetX + (x - this.bounds.minX) * scale;
    const cy = offsetY + (this.bounds.maxZ - z) * scale;
    return { cx, cy };
  }

  private renderStaticMinimapLayer(): void {
    const ctx = this.minimapStaticCtx;
    if (!ctx) return;

    ctx.clearRect(0, 0, MINIMAP_W, MINIMAP_H);

    // Draw spline track path once per course
    if (this.trackPoints.length >= 2) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const tracePath = (): void => {
        ctx.beginPath();
        for (let i = 0; i < this.trackPoints.length; i += 1) {
          const { cx, cy } = this.projectToMinimap(
            this.trackPoints[i].x,
            this.trackPoints[i].z
          );
          if (i === 0) ctx.moveTo(cx, cy);
          else ctx.lineTo(cx, cy);
        }
      };

      tracePath();
      ctx.strokeStyle = 'rgba(10, 18, 38, 0.85)';
      ctx.lineWidth = 10;
      ctx.stroke();

      tracePath();
      ctx.strokeStyle = 'rgba(205, 226, 255, 0.88)';
      ctx.lineWidth = 5;
      ctx.stroke();

      tracePath();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }

    // Draw track feature markers once per course
    for (const marker of this.trackMarkers) {
      const { cx, cy } = this.projectToMinimap(marker.x, marker.z);
      ctx.save();
      ctx.translate(cx, cy);
      if (marker.kind === 'finish') {
        ctx.fillStyle = '#FFD54F';
        ctx.strokeStyle = '#1B2A4A';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (marker.kind === 'pitstop') {
        ctx.fillStyle = '#FF9800';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, 0, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (marker.kind === 'rebuild') {
        ctx.fillStyle = '#FFB300';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.6;
        ctx.fillRect(-4, -4, 8, 8);
        ctx.strokeRect(-4, -4, 8, 8);
      } else {
        ctx.fillStyle = '#29B6F6';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.2;
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-3, -3, 6, 6);
        ctx.strokeRect(-3, -3, 6, 6);
      }
      ctx.restore();
    }

    this.minimapStaticDirty = false;
  }

  private drawMinimap(racers: MinimapRacerDot[]): void {
    const ctx = this.minimapCtx;
    if (!ctx) return;

    if (this.minimapStaticDirty) {
      this.renderStaticMinimapLayer();
    }

    ctx.clearRect(0, 0, MINIMAP_W, MINIMAP_H);
    if (this.minimapStaticCanvas) {
      ctx.drawImage(this.minimapStaticCanvas, 0, 0, MINIMAP_W, MINIMAP_H);
    }

    // Draw AI dots first, then player arrow on top
    const aiDots = racers.filter((r) => !r.isPlayer);
    for (const dot of aiDots) {
      const { cx, cy } = this.projectToMinimap(dot.x, dot.z);
      ctx.save();
      ctx.fillStyle = dot.color;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(cx, cy, 4.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    const player = racers.find((r) => r.isPlayer);
    if (player) {
      const { cx, cy } = this.projectToMinimap(player.x, player.z);
      ctx.save();
      ctx.translate(cx, cy);
      // Convert world heading (x, z) to canvas angle where +z points up (-y)
      ctx.rotate(this.playerHeadingRad);

      // Glow ring
      ctx.fillStyle = 'rgba(255, 213, 79, 0.36)';
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();

      // Player chevron arrow
      ctx.fillStyle = player.color.toLowerCase() === '#ffffff' ? '#E53935' : player.color;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(6.2, 6);
      ctx.lineTo(0, 3.2);
      ctx.lineTo(-6.2, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private describeArc(
    cx: number,
    cy: number,
    r: number,
    startDeg: number,
    endDeg: number
  ): string {
    const startRad = (startDeg * Math.PI) / 180;
    const endRad = (endDeg * Math.PI) / 180;
    const x1 = cx + r * Math.cos(startRad);
    const y1 = cy + r * Math.sin(startRad);
    const x2 = cx + r * Math.cos(endRad);
    const y2 = cy + r * Math.sin(endRad);
    const largeArc = endDeg - startDeg <= 180 ? '0' : '1';
    return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  }

  private listen<K extends keyof HTMLElementEventMap>(
    target: HTMLElement,
    type: K,
    handler: (ev: HTMLElementEventMap[K]) => void
  ): void {
    target.addEventListener(type, handler);
    this.cleanups.push(() => target.removeEventListener(type, handler));
  }
}
