import { FamilyVoiceStore } from '../audio/FamilyVoiceStore';
import { getEducationLevelLabel } from '../data/exploreCurriculum';
import {
  MATH_SKILL_META,
  MATH_SKILL_ORDER,
  MAX_CHILD_PROFILES,
  mathProgressStore,
} from '../data/mathProgressStore';
import {
  ALL_NUMBERBLOCK_IDS,
  COURSE_LAYOUT_SPECS,
  NUMBERBLOCK_SPECS,
  NUMBER_WORDS,
  RACER_ABILITIES,
  detectPrefersReducedMotion,
} from '../data/numberblocks';
import { STICKER_CATALOG, STICKER_MAP, StickerStore } from '../data/stickers';
import { FAMILY_VOICE_SLOTS, FamilyVoiceSlot } from '../data/voiceManifest';
import type { InputRouter } from '../engine/InputRouter';
import { GamepadStatusInfo } from '../input/GamepadController';
import {
  DESKTOP_RELEASES_URL,
  IS_DESKTOP_EDITION,
  IS_ELECTRON_APP,
} from '../platform/capabilities';
import {
  AgeBand,
  AtmosphereTheme,
  CarSpeedSetting,
  ChildProfile,
  CountArchBehavior,
  CourseLayoutSetting,
  DesktopQualityTier,
  EducationLevel,
  ExploreBuddyCollisionMode,
  GameMode,
  GameScreen,
  HudState,
  InputState,
  MathEventPayload,
  MathProgressSummary,
  MathSkillKey,
  NumberblockId,
  ParentSettings,
  PitStopQuestion,
  PodiumResult,
  RaceLengthSetting,
  RaceMathOpsSetting,
  StickerId,
  WeatherSetting,
} from '../types/game';
import { ExploreUI } from './ExploreUI';

export interface UIHandlers {
  onSelectMode: (mode: GameMode) => void;
  onOpenGarage: () => void;
  onSelectRacer: (id: NumberblockId) => void;
  onCountRacerBlocks: (id: NumberblockId) => void;
  onCountRacerWheels?: (id: NumberblockId) => void;
  onStartRace: () => void;
  onBackToTitle: () => void;
  onPlayAgain: () => void;
  onPitStopAnswer: (choice: number) => void;
  onTapCountStep?: (step: number, total: number) => void;
  onTapCountComplete?: (total: number) => void;
  onPodiumTapNumber: (id: NumberblockId) => void;
  onSettingsChange: (settings: ParentSettings) => void;
  onSettingsOpenChange?: (open: boolean) => void;
  onRacePauseResume?: () => void;
  onRacePauseRestart?: () => void;
  onRacePauseExitToMenu?: () => void;
  onDriftChange?: (active: boolean) => void;
  onResetMasteryProgress?: () => void;
  onChildProfileChange?: (profile: ChildProfile) => void;
  onExplorePauseChange?: (paused: boolean) => void;
  onFamilyVoiceChanged?: () => void;
  onTestSound?: () => void;
  onUnlockAudio?: () => void;
  onTouchInput: (patch: Partial<InputState>) => void;
  onTriggerPower?: () => void;
  onPauseToggle: () => void;
  onConnectStadiaHid?: () => Promise<{ ok: boolean; message: string }>;
  onExploreToggleVehicle?: () => void;
  onExploreInteract?: () => void;
  onExploreSummonKart?: () => void;
  onExploreAnswerPuzzle?: (choice: number) => void;
  onExploreClosePuzzle?: () => void;
  onExploreMorphNumber?: (target: NumberblockId) => void;
  onExploreCloseMorphPad?: () => void;
  onExploreMorphMinimizedChange?: (minimized: boolean) => void;
  onExploreSetEducationLevel?: (level: EducationLevel) => void;
  onExploreOpenGarage?: () => void;
  onExploreSplit?: () => void;
  onExploreReshapeLayout?: (cols: number, rows: number) => void;
  onExploreSpeakPrompt?: () => void;
  onExploreSpeakNumber?: (num: number) => void;
  onExploreTriggerCountAlong?: () => void;
  onExploreToggleWorldMap?: (open?: boolean) => void;
  onExploreTeleport?: (targetId: string) => void;
  onResetIslandProgress?: () => void;
  onGetProgressSummary?: () => MathProgressSummary;
}

export type NoticeTone = 'info' | 'success' | 'warn' | 'error';

/**
 * Unified keyboard/gamepad focus manager for Settings drawer, Race Pause card,
 * Sticker modal, and Title/Garage buttons.
 */
class FocusManager {
  private currentEl: HTMLElement | null = null;

  public getCurrent(): HTMLElement | null {
    return this.currentEl;
  }

  public clear(): void {
    if (this.currentEl) {
      this.currentEl.classList.remove('gp-focused');
      this.currentEl = null;
    }
  }

  public setFocus(target: HTMLElement | null): void {
    if (this.currentEl && this.currentEl !== target) {
      this.currentEl.classList.remove('gp-focused');
    }
    this.currentEl = target;
    if (target) {
      target.classList.add('gp-focused');
      try {
        target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      } catch {
        // Ignore in non-layout environments
      }
      try {
        target.focus({ preventScroll: true });
      } catch {
        // Ignore focus restriction
      }
    }
  }

  public getFocusable(scope: HTMLElement): HTMLElement[] {
    const selector =
      'button:not([disabled]):not([hidden]), a[href]:not([hidden]), input:not([disabled]):not([hidden]), select:not([disabled]):not([hidden])';
    const raw = Array.from(scope.querySelectorAll<HTMLElement>(selector));
    return raw.filter((node) => {
      if (node.hidden) return false;
      if (node.classList.contains('is-hidden')) return false;
      if (node.getAttribute('aria-disabled') === 'true') return false;
      if (node.closest('[hidden]')) return false;
      const panel = node.closest('.nb-settings-panel');
      if (panel && !panel.classList.contains('is-active')) return false;
      const style = typeof window !== 'undefined' ? window.getComputedStyle(node) : null;
      if (style && (style.display === 'none' || style.visibility === 'hidden')) {
        return false;
      }
      return true;
    });
  }

  public focusFirst(scope: HTMLElement): boolean {
    const list = this.getFocusable(scope);
    if (list.length === 0) {
      this.clear();
      return false;
    }
    this.setFocus(list[0]);
    return true;
  }

  public move(
    scope: HTMLElement,
    dir: 'up' | 'down' | 'left' | 'right'
  ): boolean {
    const list = this.getFocusable(scope);
    if (list.length === 0) {
      this.clear();
      return false;
    }

    const curIdx = this.currentEl ? list.indexOf(this.currentEl) : -1;
    if (curIdx < 0) {
      this.setFocus(list[0]);
      return true;
    }

    const current = list[curIdx];

    // Left/Right adjusts range sliders directly for effortless gamepad tuning
    if (
      (dir === 'left' || dir === 'right') &&
      current instanceof HTMLInputElement &&
      current.type === 'range'
    ) {
      const step = Number(current.step) || 1;
      const min = Number(current.min) || 0;
      const max = Number(current.max) || 100;
      const curVal = Number(current.value) || 0;
      const nextVal = Math.max(
        min,
        Math.min(max, curVal + (dir === 'right' ? step : -step))
      );
      if (nextVal !== curVal) {
        current.value = String(nextVal);
        current.dispatchEvent(new Event('input', { bubbles: true }));
      }
      return true;
    }

    // Horizontal stepping inside grouped bars (segments, tabs, action rows)
    const groupSelector =
      '.nb-segment-group, .nb-settings-tabs, .nb-profile-cards, .nb-profile-avatar-stepper, .nb-progress-reset-actions, .nb-title-actions, .nb-mode-grid';
    const currentGroup = current.closest(groupSelector);

    if (dir === 'left' || dir === 'right') {
      const delta = dir === 'right' ? 1 : -1;
      if (currentGroup) {
        const groupItems = list.filter((item) => item.closest(groupSelector) === currentGroup);
        if (groupItems.length > 1) {
          const gIdx = groupItems.indexOf(current);
          const nextInGroup =
            groupItems[(gIdx + delta + groupItems.length) % groupItems.length];
          this.setFocus(nextInGroup);
          return true;
        }
      }
      const next = list[(curIdx + delta + list.length) % list.length];
      this.setFocus(next);
      return true;
    }

    // Up / Down jumps cleanly between rows instead of trapping inside a 4-button segment group
    const delta = dir === 'down' ? 1 : -1;
    let probe = curIdx;
    for (let stepCount = 0; stepCount < list.length; stepCount += 1) {
      probe = (probe + delta + list.length) % list.length;
      const candidate = list[probe];
      if (!currentGroup || candidate.closest(groupSelector) !== currentGroup) {
        // When entering a segment group vertically, land on its active button if present
        const candGroup = candidate.closest(groupSelector);
        if (candGroup) {
          const activeInGroup = list.find(
            (item) =>
              item.closest(groupSelector) === candGroup &&
              item.classList.contains('is-active')
          );
          if (activeInGroup) {
            this.setFocus(activeInGroup);
            return true;
          }
        }
        this.setFocus(candidate);
        return true;
      }
    }

    this.setFocus(list[(curIdx + delta + list.length) % list.length]);
    return true;
  }

  public activate(scope: HTMLElement): boolean {
    const list = this.getFocusable(scope);
    if (list.length === 0) return false;

    const target =
      this.currentEl && list.includes(this.currentEl) ? this.currentEl : list[0];
    this.setFocus(target);

    if (target instanceof HTMLInputElement && target.type === 'text') {
      target.focus();
      return true;
    }

    target.click();
    return true;
  }
}

export type SettingsTabId = 'race' | 'math' | 'world' | 'sound' | 'controls' | 'progress';

const TITLE_MODE_ORDER: GameMode[] = [
  'count-cruise',
  'rally-math',
  'times-share',
  'rebuild-rally',
  'explore',
];

const TITLE_LETTER_COLORS = [
  '#E53935',
  '#FB8C00',
  '#FDD835',
  '#43A047',
  '#29B6F6',
  '#7E57C2',
  '#EC407A',
  '#E53935',
  '#FB8C00',
  '#43A047',
  '#29B6F6',
];

const SVG_NS = 'http://www.w3.org/2000/svg';

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function createSvgIcon(
  viewBox: string,
  paths: Array<{ tag: 'path' | 'circle' | 'rect' | 'polygon'; attrs: Record<string, string> }>
): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('fill', 'none');
  svg.setAttribute('aria-hidden', 'true');
  for (const item of paths) {
    const shape = document.createElementNS(SVG_NS, item.tag);
    for (const [k, v] of Object.entries(item.attrs)) {
      shape.setAttribute(k, v);
    }
    svg.appendChild(shape);
  }
  return svg;
}

function createGearIcon(): SVGSVGElement {
  return createSvgIcon('0 0 24 24', [
    {
      tag: 'path',
      attrs: {
        d: 'M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z',
        stroke: 'currentColor',
        'stroke-width': '2.3',
      },
    },
    {
      tag: 'path',
      attrs: {
        d: 'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z',
        stroke: 'currentColor',
        'stroke-width': '2',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      },
    },
  ]);
}

function createHomeIcon(): SVGSVGElement {
  return createSvgIcon('0 0 24 24', [
    {
      tag: 'path',
      attrs: {
        d: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6h-5v6H4a1 1 0 0 1-1-1v-9.5Z',
        stroke: 'currentColor',
        'stroke-width': '2.3',
        'stroke-linejoin': 'round',
      },
    },
  ]);
}

function createArrowIcon(direction: 'left' | 'right'): SVGSVGElement {
  return createSvgIcon('0 0 24 24', [
    {
      tag: 'path',
      attrs: {
        d:
          direction === 'left'
            ? 'M15.5 4.5 8 12l7.5 7.5'
            : 'M8.5 4.5 16 12l-7.5 7.5',
        stroke: 'currentColor',
        'stroke-width': '3.4',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      },
    },
  ]);
}

function createStarIcon(className: string): SVGSVGElement {
  const svg = createSvgIcon('0 0 24 24', [
    {
      tag: 'path',
      attrs: {
        d: 'M12 2.4 14.95 8.38 21.55 9.34 16.77 14 17.9 20.57 12 17.47 6.1 20.57 7.23 14 2.45 9.34 9.05 8.38 12 2.4Z',
        fill: '#FFD54F',
        stroke: '#E65100',
        'stroke-width': '1.6',
        'stroke-linejoin': 'round',
      },
    },
  ]);
  svg.setAttribute('class', className);
  return svg;
}

function createWheelSvg(className?: string): SVGSVGElement {
  const svg = createSvgIcon('0 0 48 48', [
    {
      tag: 'circle',
      attrs: { cx: '24', cy: '24', r: '20', fill: '#263238', stroke: '#ffffff', 'stroke-width': '3' },
    },
    {
      tag: 'circle',
      attrs: { cx: '24', cy: '24', r: '11', fill: '#cfd8dc', stroke: '#90a4ae', 'stroke-width': '2' },
    },
    {
      tag: 'circle',
      attrs: { cx: '24', cy: '24', r: '4.5', fill: '#ffb300' },
    },
  ]);
  if (className) {
    svg.setAttribute('class', className);
  }
  return svg;
}

function createFlagSvg(className?: string): SVGSVGElement {
  const svg = createSvgIcon('0 0 24 24', [
    {
      tag: 'path',
      attrs: {
        d: 'M5 3v18',
        stroke: '#1b2a4a',
        'stroke-width': '2.4',
        'stroke-linecap': 'round',
      },
    },
    {
      tag: 'path',
      attrs: {
        d: 'M6 4h12l-1.8 4.5L18 13H6V4Z',
        fill: '#ffffff',
        stroke: '#1b2a4a',
        'stroke-width': '1.8',
        'stroke-linejoin': 'round',
      },
    },
    {
      tag: 'rect',
      attrs: { x: '6.8', y: '4.8', width: '3.2', height: '3.8', fill: '#1b2a4a' },
    },
    {
      tag: 'rect',
      attrs: { x: '13.2', y: '4.8', width: '3.2', height: '3.8', fill: '#1b2a4a' },
    },
    {
      tag: 'rect',
      attrs: { x: '10', y: '8.6', width: '3.2', height: '3.8', fill: '#1b2a4a' },
    },
  ]);
  if (className) {
    svg.setAttribute('class', className);
  }
  return svg;
}

function createLockSvg(className?: string): SVGSVGElement {
  const svg = createSvgIcon('0 0 24 24', [
    {
      tag: 'path',
      attrs: {
        d: 'M7.5 11V7.8a4.5 4.5 0 0 1 9 0V11',
        stroke: 'currentColor',
        'stroke-width': '2.2',
        'stroke-linecap': 'round',
      },
    },
    {
      tag: 'rect',
      attrs: {
        x: '5',
        y: '11',
        width: '14',
        height: '10',
        rx: '3',
        fill: 'currentColor',
        opacity: '0.18',
        stroke: 'currentColor',
        'stroke-width': '2',
      },
    },
    {
      tag: 'circle',
      attrs: { cx: '12', cy: '16', r: '1.5', fill: 'currentColor' },
    },
  ]);
  if (className) {
    svg.setAttribute('class', className);
  }
  return svg;
}

function createMicSvg(className?: string): SVGSVGElement {
  const svg = createSvgIcon('0 0 24 24', [
    {
      tag: 'rect',
      attrs: {
        x: '9',
        y: '3',
        width: '6',
        height: '11',
        rx: '3',
        fill: '#29B6F6',
        stroke: '#1b2a4a',
        'stroke-width': '1.8',
      },
    },
    {
      tag: 'path',
      attrs: {
        d: 'M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M8.5 21h7',
        stroke: '#1b2a4a',
        'stroke-width': '2',
        'stroke-linecap': 'round',
      },
    },
  ]);
  if (className) {
    svg.setAttribute('class', className);
  }
  return svg;
}

function createMagnetSvg(className?: string): SVGSVGElement {
  const svg = createSvgIcon('0 0 24 24', [
    {
      tag: 'path',
      attrs: {
        d: 'M6 4v7a6 6 0 0 0 12 0V4',
        stroke: '#E53935',
        'stroke-width': '4.2',
        'stroke-linecap': 'butt',
      },
    },
    {
      tag: 'rect',
      attrs: { x: '3.9', y: '3', width: '4.2', height: '3.4', rx: '1', fill: '#cfd8dc', stroke: '#1b2a4a', 'stroke-width': '1.1' },
    },
    {
      tag: 'rect',
      attrs: { x: '15.9', y: '3', width: '4.2', height: '3.4', rx: '1', fill: '#cfd8dc', stroke: '#1b2a4a', 'stroke-width': '1.1' },
    },
  ]);
  if (className) {
    svg.setAttribute('class', className);
  }
  return svg;
}

function createCloseIcon(): SVGSVGElement {
  return createSvgIcon('0 0 24 24', [
    {
      tag: 'path',
      attrs: {
        d: 'M6 6 18 18M18 6 6 18',
        stroke: 'currentColor',
        'stroke-width': '2.8',
        'stroke-linecap': 'round',
      },
    },
  ]);
}

function createDownloadIcon(className?: string): SVGSVGElement {
  const svg = createSvgIcon('0 0 24 24', [
    {
      tag: 'path',
      attrs: {
        d: 'M12 4v10m0 0-4-4m4 4 4-4M5 17.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-1.5',
        stroke: 'currentColor',
        'stroke-width': '2.2',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      },
    },
  ]);
  if (className) svg.setAttribute('class', className);
  return svg;
}

function createSunIcon(className?: string): SVGSVGElement {
  const svg = createSvgIcon('0 0 24 24', [
    {
      tag: 'circle',
      attrs: { cx: '12', cy: '12', r: '4.2', fill: 'currentColor' },
    },
    {
      tag: 'path',
      attrs: {
        d: 'M12 2.5v2.4M12 19.1v2.4M4.9 4.9l1.7 1.7M17.4 17.4l1.7 1.7M2.5 12h2.4M19.1 12h2.4M4.9 19.1l1.7-1.7M17.4 6.6l1.7-1.7',
        stroke: 'currentColor',
        'stroke-width': '2',
        'stroke-linecap': 'round',
      },
    },
  ]);
  if (className) svg.setAttribute('class', className);
  return svg;
}

function createSunsetIcon(className?: string): SVGSVGElement {
  const svg = createSvgIcon('0 0 24 24', [
    {
      tag: 'path',
      attrs: {
        d: 'M4 16h16M7 19.5h10',
        stroke: 'currentColor',
        'stroke-width': '2.1',
        'stroke-linecap': 'round',
      },
    },
    {
      tag: 'path',
      attrs: {
        d: 'M7.5 16a4.5 4.5 0 0 1 9 0',
        fill: 'currentColor',
      },
    },
    {
      tag: 'path',
      attrs: {
        d: 'M12 5.5V8M6.2 8.8l1.6 1.6M17.8 8.8l-1.6 1.6',
        stroke: 'currentColor',
        'stroke-width': '2',
        'stroke-linecap': 'round',
      },
    },
  ]);
  if (className) svg.setAttribute('class', className);
  return svg;
}

function createStarlightIcon(className?: string): SVGSVGElement {
  const svg = createSvgIcon('0 0 24 24', [
    {
      tag: 'path',
      attrs: {
        d: 'M14.8 4.2a7.5 7.5 0 1 0 5 11.7 6.3 6.3 0 0 1-5-11.7Z',
        fill: 'currentColor',
      },
    },
    {
      tag: 'path',
      attrs: {
        d: 'M18.5 5v3M17 6.5h3',
        stroke: 'currentColor',
        'stroke-width': '1.8',
        'stroke-linecap': 'round',
      },
    },
  ]);
  if (className) svg.setAttribute('class', className);
  return svg;
}

function createRebuildWrenchIcon(className?: string): SVGSVGElement {
  const svg = createSvgIcon('0 0 24 24', [
    {
      tag: 'rect',
      attrs: {
        x: '2.5',
        y: '12.5',
        width: '8.5',
        height: '8.5',
        rx: '2.2',
        fill: 'rgba(255,255,255,0.28)',
        stroke: 'currentColor',
        'stroke-width': '2',
      },
    },
    {
      tag: 'rect',
      attrs: {
        x: '13',
        y: '3',
        width: '8.5',
        height: '8.5',
        rx: '2.2',
        fill: 'rgba(255,255,255,0.22)',
        stroke: 'currentColor',
        'stroke-width': '2',
        'stroke-dasharray': '2.4 1.8',
      },
    },
    {
      tag: 'path',
      attrs: {
        d: 'M14.2 14.2 19.5 19.5M17.2 14v5.5M14.4 16.8h5.6',
        stroke: 'currentColor',
        'stroke-width': '2.2',
        'stroke-linecap': 'round',
      },
    },
  ]);
  if (className) svg.setAttribute('class', className);
  return svg;
}

function createCourseRoadIcon(className?: string): SVGSVGElement {
  const svg = createSvgIcon('0 0 24 24', [
    {
      tag: 'path',
      attrs: {
        d: 'M5 20C5 13 10 13 12 9.5C13.6 6.7 13.8 4.8 14 3.5',
        stroke: 'currentColor',
        'stroke-width': '2.4',
        'stroke-linecap': 'round',
      },
    },
    {
      tag: 'path',
      attrs: {
        d: 'M19 20C19 14.5 15.6 13.2 14.8 10.5C14.3 8.8 15.2 5.8 16.2 3.5',
        stroke: 'currentColor',
        'stroke-width': '2.4',
        'stroke-linecap': 'round',
      },
    },
    {
      tag: 'path',
      attrs: {
        d: 'M12 19.5v-2.2M12 14.3l1.2-2.2M14.4 8.5l.6-2',
        stroke: 'currentColor',
        'stroke-width': '2',
        'stroke-linecap': 'round',
      },
    },
  ]);
  if (className) svg.setAttribute('class', className);
  return svg;
}

function createLightningIcon(className?: string): SVGSVGElement {
  const svg = createSvgIcon('0 0 24 24', [
    {
      tag: 'path',
      attrs: {
        d: 'M13.5 2.5 5.5 13h5.5l-1.5 8.5 9-11.5H13l.5-7.5Z',
        fill: 'currentColor',
        stroke: 'currentColor',
        'stroke-width': '1.4',
        'stroke-linejoin': 'round',
      },
    },
  ]);
  if (className) svg.setAttribute('class', className);
  return svg;
}

function createShieldIcon(className?: string): SVGSVGElement {
  const svg = createSvgIcon('0 0 24 24', [
    {
      tag: 'path',
      attrs: {
        d: 'M12 2.8 4.8 5.8v5.5c0 4.6 3.1 8.8 7.2 10 4.1-1.2 7.2-5.4 7.2-10V5.8L12 2.8Z',
        fill: 'currentColor',
        stroke: 'currentColor',
        'stroke-width': '1.6',
        'stroke-linejoin': 'round',
      },
    },
    {
      tag: 'path',
      attrs: {
        d: 'M9 12.2 11.2 14.4 15.4 9.8',
        stroke: '#ffffff',
        'stroke-width': '2.2',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      },
    },
  ]);
  if (className) svg.setAttribute('class', className);
  return svg;
}

function createExploreCompassIcon(className?: string): SVGSVGElement {
  const svg = createSvgIcon('0 0 24 24', [
    {
      tag: 'circle',
      attrs: {
        cx: '12',
        cy: '12',
        r: '9',
        fill: 'rgba(255,255,255,0.2)',
        stroke: 'currentColor',
        'stroke-width': '2.1',
      },
    },
    {
      tag: 'polygon',
      attrs: {
        points: '15.8,8.2 13.3,13.3 8.2,15.8 10.7,10.7',
        fill: '#ffffff',
        stroke: 'currentColor',
        'stroke-width': '1.6',
        'stroke-linejoin': 'round',
      },
    },
    {
      tag: 'circle',
      attrs: {
        cx: '12',
        cy: '12',
        r: '1.3',
        fill: '#ffb300',
      },
    },
  ]);
  if (className) svg.setAttribute('class', className);
  return svg;
}

function createMinimizeIcon(className?: string): SVGSVGElement {
  const svg = createSvgIcon('0 0 24 24', [
    {
      tag: 'path',
      attrs: {
        d: 'M5 14h14',
        stroke: 'currentColor',
        'stroke-width': '2.8',
        'stroke-linecap': 'round',
      },
    },
  ]);
  if (className) svg.setAttribute('class', className);
  return svg;
}

function createRestoreIcon(className?: string): SVGSVGElement {
  const svg = createSvgIcon('0 0 24 24', [
    {
      tag: 'path',
      attrs: {
        d: 'M6 15l6-6 6 6',
        stroke: 'currentColor',
        'stroke-width': '2.8',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      },
    },
  ]);
  if (className) svg.setAttribute('class', className);
  return svg;
}

function formatOrdinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

const ALL_TWENTY_IDS: NumberblockId[] = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
  11, 12, 13, 14, 15, 16, 17, 18, 19, 20,
];

const FALLBACK_NUMBER_WORDS: Record<number, string> = {
  1: 'One',
  2: 'Two',
  3: 'Three',
  4: 'Four',
  5: 'Five',
  6: 'Six',
  7: 'Seven',
  8: 'Eight',
  9: 'Nine',
  10: 'Ten',
  11: 'Eleven',
  12: 'Twelve',
  13: 'Thirteen',
  14: 'Fourteen',
  15: 'Fifteen',
  16: 'Sixteen',
  17: 'Seventeen',
  18: 'Eighteen',
  19: 'Nineteen',
  20: 'Twenty',
};

const FALLBACK_COLORS: Record<number, string> = {
  11: '#FFFFFF',
  12: '#ECEFF1',
  13: '#FDD835',
  14: '#66BB6A',
  15: '#29B6F6',
  16: '#7E57C2',
  17: '#4FC3F7',
  18: '#EC407A',
  19: '#9E9E9E',
  20: '#FFA726',
};

function clampNumberblockId(n: number): NumberblockId {
  return Math.max(1, Math.min(20, Math.round(n))) as NumberblockId;
}

function getNumberWord(id: number): string {
  const clamped = clampNumberblockId(id);
  return NUMBER_WORDS[clamped] ?? FALLBACK_NUMBER_WORDS[clamped] ?? String(clamped);
}

function getNumberblockSpecSafe(id: number) {
  const clamped = clampNumberblockId(id);
  const direct = NUMBERBLOCK_SPECS[clamped];
  if (direct) return direct;
  const fallbackId = (((clamped - 1) % 10) + 1) as NumberblockId;
  const base = NUMBERBLOCK_SPECS[fallbackId] ?? NUMBERBLOCK_SPECS[1];
  const primaryColor = FALLBACK_COLORS[clamped] ?? base.primaryColor;
  const name = getNumberWord(clamped);
  return {
    ...base,
    id: clamped,
    name,
    primaryColor,
    carStyleName: `${clamped}-Wheel Racer`,
    catchphrase: `${name}! Ready to race!`,
  };
}

function getReadableBadgeTextColor(hex: string): string {
  const clean = hex.trim().replace('#', '');
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      return luminance > 0.72 ? '#1b2a4a' : '#ffffff';
    }
  }
  const normalized = hex.toLowerCase();
  if (normalized === '#ffffff' || normalized === '#fdd835') {
    return '#1b2a4a';
  }
  return '#ffffff';
}

function isRainbowSpec(id: number): boolean {
  return id === 7 || id === 17;
}

function isWhiteRedBorderSpec(id: number, primaryColor: string): boolean {
  return id === 10 || id === 11 || primaryColor.trim().toLowerCase() === '#ffffff';
}

function applyNumberblockBadgeStyle(elNode: HTMLElement, id: number): void {
  const spec = getNumberblockSpecSafe(id);
  if (id === 7) {
    elNode.style.background =
      'linear-gradient(135deg, #E53935, #FDD835, #29B6F6, #AB47BC)';
    elNode.style.color = '#ffffff';
    elNode.style.borderColor = '#ffffff';
    elNode.style.textShadow = '0 2px 0 rgba(0, 0, 0, 0.28)';
  } else if (id === 17) {
    elNode.style.background =
      'linear-gradient(135deg, #E53935 0%, #FB8C00 22%, #FDD835 45%, #43A047 68%, #29B6F6 100%)';
    elNode.style.color = '#ffffff';
    elNode.style.borderColor = '#ffffff';
    elNode.style.textShadow = '0 2px 0 rgba(0, 0, 0, 0.3)';
  } else if (isWhiteRedBorderSpec(id, spec.primaryColor)) {
    elNode.style.background = 'linear-gradient(180deg, #ffffff 0%, #ffebee 100%)';
    elNode.style.color = '#E53935';
    elNode.style.borderColor = '#E53935';
    elNode.style.textShadow = 'none';
  } else {
    elNode.style.background = spec.primaryColor;
    const textColor = getReadableBadgeTextColor(spec.primaryColor);
    elNode.style.color = textColor;
    elNode.style.borderColor = '#ffffff';
    elNode.style.textShadow =
      textColor === '#1b2a4a' ? 'none' : '0 2px 0 rgba(0, 0, 0, 0.25)';
  }
}

function renderMiniGrid(container: HTMLElement, id: NumberblockId): void {
  const spec = getNumberblockSpecSafe(id);
  container.replaceChildren();
  const cubeSize = spec.rows > 6 || spec.columns > 3 ? 6 : spec.rows > 4 ? 8 : 10;
  container.style.gridTemplateColumns = `repeat(${spec.columns}, ${cubeSize}px)`;

  // Render rows top-to-bottom so visual silhouette matches standing Numberblock
  const byRow = new Map<number, typeof spec.blocks>();
  for (const b of spec.blocks) {
    const arr = byRow.get(b.y) ?? [];
    arr.push(b);
    byRow.set(b.y, arr);
  }
  const sortedRows = Array.from(byRow.keys()).sort((a, b) => b - a);
  for (const r of sortedRows) {
    const rowBlocks = (byRow.get(r) ?? []).slice().sort((a, b) => a.x - b.x);
    for (const block of rowBlocks) {
      const cube = el('span', 'nb-mini-cube');
      cube.style.width = `${cubeSize}px`;
      cube.style.height = `${cubeSize}px`;
      cube.style.backgroundColor = block.color;
      if (block.borderColor) {
        cube.style.borderColor = block.borderColor;
        cube.style.borderWidth = cubeSize < 8 ? '1px' : '2px';
      }
      container.appendChild(cube);
    }
  }
}

export class UIManager {
  private readonly root: HTMLElement;
  private readonly handlers: UIHandlers;
  private settings: ParentSettings;

  private currentScreen: GameScreen = 'title';
  private selectedMode: GameMode = 'count-cruise';
  private selectedRacer: NumberblockId = 4;

  private readonly screens: Record<GameScreen, HTMLElement>;

  // Title elements
  private titleSubtitleEl!: HTMLElement;
  private modeCruiseCard!: HTMLButtonElement;
  private modeMathCard!: HTMLButtonElement;
  private modeTimesCard!: HTMLButtonElement;
  private modeRebuildCard!: HTMLButtonElement;
  private modeExploreCard!: HTMLButtonElement;
  private modeMathDescEl!: HTMLElement;
  private titleRaceOpsWrap!: HTMLElement;
  private titleRaceOpsButtons = new Map<RaceMathOpsSetting, HTMLButtonElement>();
  private titleEduBar!: HTMLElement;
  private titleEduButtons = new Map<EducationLevel, HTMLButtonElement>();
  private titleCourseButtons = new Map<CourseLayoutSetting, HTMLButtonElement>();
  private titleRacerChipNum!: HTMLElement;
  private titleRacerChipLabel!: HTMLElement;
  private playNowBtn!: HTMLButtonElement;
  private titleStickersCountEl!: HTMLElement;
  private titleGamepadBadgeEl!: HTMLElement;
  private hudDesktopHintEl!: HTMLElement;
  private exploreUi!: ExploreUI;

  // Game Controller (Stadia / Xbox / PS) Settings Card elements
  private connectStadiaHidHandler:
    | (() => Promise<{ ok: boolean; message: string }>)
    | null = null;
  private gamepadStatusBadgeEl!: HTMLElement;
  private gamepadLiveReadoutEl!: HTMLElement;
  private gamepadWebHidBtn!: HTMLButtonElement;
  private gamepadWebHidNoteEl!: HTMLElement;
  private lastGamepadStatusKey = '';
  private pitStopChoiceButtons: HTMLButtonElement[] = [];

  // Garage elements
  private garageNumBadge!: HTMLElement;
  private garageNameEl!: HTMLElement;
  private garageWheelPill!: HTMLElement;
  private garageCatchphraseEl!: HTMLElement;
  private garagePowerRow!: HTMLElement;
  private garagePowerTagEl!: HTMLElement;
  private garagePowerDescEl!: HTMLElement;
  private garageRebuildNoteEl!: HTMLElement;
  private garageCountPill!: HTMLElement;
  private garageCountStepEl!: HTMLElement;
  private garageCountOfEl!: HTMLElement;
  private garageTabLowBtn!: HTMLButtonElement;
  private garageTabHighBtn!: HTMLButtonElement;
  private activeGarageTab: '1-10' | '11-20' = '1-10';
  private racerTiles = new Map<NumberblockId, HTMLButtonElement>();

  // HUD elements
  private hudMiniGrid!: HTMLElement;
  private hudRacerNum!: HTMLElement;
  private hudRacerName!: HTMLElement;
  private hudRacerWheels!: HTMLElement;
  private hudRacerWheelsText!: HTMLElement;
  private hudPowerPill!: HTMLButtonElement;
  private hudPowerFill!: HTMLElement;
  private hudPowerIconWrap!: HTMLElement;
  private hudPowerIconBolt!: SVGSVGElement;
  private hudPowerIconShield!: SVGSVGElement;
  private hudPowerNameEl!: HTMLElement;
  private hudPowerStatusEl!: HTMLElement;
  private hudSlipstreamPill!: HTMLElement;
  private hudSlipstreamFill!: HTMLElement;
  private hudRebuildGoalWrap!: HTMLElement;
  private hudRebuildGoalPill!: HTMLElement;
  private hudRebuildStatusPill!: HTMLElement;
  private hudBlobsValue!: HTMLElement;
  private hudCountTrack!: HTMLElement;
  private hudCountPips!: HTMLElement;
  private hudCountSummary!: HTMLElement;
  private hudCountNodes: HTMLElement[] = [];
  private hudCountWindowStart = 1;
  private hudCountWindowTarget = 10;
  private hudRallyWrap!: HTMLElement;
  private hudPosPill!: HTMLElement;
  private hudTrackFill!: HTMLElement;
  private hudTrackKartDot!: HTMLElement;
  private hudCommentaryPill!: HTMLElement;
  private hudCommentaryText!: HTMLElement;
  private hudCountdownStamp!: HTMLElement;
  private hudCountPopup!: HTMLElement;
  private hudCountPopupNum!: HTMLElement;
  private hudCountPopupWord!: HTMLElement;
  private hudCountPopupDots!: HTMLElement;
  private hudMathBanner!: HTMLElement;
  private hudMathTitle!: HTMLElement;
  private hudMathEquation!: HTMLElement;
  private hudMathSubtitle!: HTMLElement;
  private hudForkBanner!: HTMLElement;
  private hudForkPrompt!: HTMLElement;
  private hudForkVisual!: HTMLElement;
  private hudTouchHint!: HTMLElement;
  private hudBottomEl!: HTMLElement;
  private hudCoopBadgeEl!: HTMLElement;
  private jumpTouchBtn!: HTMLButtonElement;
  private jumpBoostSub!: HTMLElement;
  private driftTouchBtn!: HTMLButtonElement;
  private driftTierSub!: HTMLElement;

  // Race Pause Overlay Card (B2)
  private racePauseBackdrop!: HTMLElement;
  private racePauseCard!: HTMLElement;
  private racePauseOpen = false;
  private racePauseCallbacks: {
    onResume?: () => void;
    onRestart?: () => void;
    onSettings?: () => void;
    onExitToMenu?: () => void;
  } = {};

  // Global Notice Toast (B18 voice warnings, B24 photo save errors, profile feedback)
  private noticeToastEl!: HTMLElement;
  private noticeToastTextEl!: HTMLElement;
  private noticeToastTimer: number | null = null;

  // InputRouter & Unified FocusManager
  private inputRouter: InputRouter | null = null;
  private readonly focusManager = new FocusManager();
  private settingsPausedFallback = false;
  private settingsOpenedFromExplorePause = false;
  private isCoarsePointer = false;
  private systemReducedMotion = false;

  // Cached HUD state for zero-thrash 20 Hz updates
  private lastHudNumber: NumberblockId | null = null;
  private lastHudBlobs = -1;
  private lastPowerSig = '';
  private lastSlipSig = '';
  private lastRebuildGoalSig = '';
  private lastCountTrackSig = '';
  private lastRallyPosSig = '';
  private lastTrackProgressBucket = -1;
  private lastKartDotColor = '';
  private lastBoostReady: boolean | null = null;
  private lastDriftTier: number = -1;
  private lastDriftCharging: boolean | null = null;
  private lastSpeedLinesActive: boolean | null = null;
  private lastIsExploreMode: boolean | null = null;
  private lastExploreActive: boolean | null = null;
  private lastRaceCoopActive: boolean | null = null;

  // Cinematic Drama Overlay & Turbo Speed Lines
  private speedLinesLayer!: HTMLElement;
  private dramaOverlay!: HTMLElement;
  private dramaSpotlight!: HTMLElement;
  private dramaCard!: HTMLElement;
  private dramaRibbon!: HTMLElement;
  private dramaEquation!: HTMLElement;
  private dramaDiagram!: HTMLElement;
  private dramaSubtitle!: HTMLElement;

  // Pit-Stop elements
  private pitStopCardEl!: HTMLElement;
  private pitStopPromptEl!: HTMLElement;
  private pitStopProgressPillEl!: HTMLElement;
  private pitStopVisualsEl!: HTMLElement;
  private pitStopChoicesEl!: HTMLElement;
  private pitStopFeedbackEl!: HTMLElement;
  private pitStopCleanups: Array<() => void> = [];

  // Podium elements
  private podiumStarsEl!: HTMLElement;
  private podiumOneBadge!: HTMLElement;
  private podiumTitleEl!: HTMLElement;
  private podiumNewStickersEl!: HTMLElement;
  private podiumStatsEl!: HTMLElement;
  private podiumTapLabelEl!: HTMLElement;
  private podiumTabLowBtn!: HTMLButtonElement;
  private podiumTabHighBtn!: HTMLButtonElement;
  private podiumNumberButtons = new Map<NumberblockId, HTMLButtonElement>();
  private activePodiumTab: '1-10' | '11-20' = '1-10';

  // Sticker Book Modal elements
  private stickerBackdrop!: HTMLElement;
  private stickerModalCountEl!: HTMLElement;
  private stickerGridEl!: HTMLElement;
  private unlockedStickers = new Set<StickerId>(new StickerStore().getUnlocked());

  // Settings drawer & Audio pill elements
  private settingsBackdrop!: HTMLElement;
  private settingsDrawerEl!: HTMLElement;
  private settingsMinBtn!: HTMLButtonElement;
  private settingsMinimized = false;
  private settingsBodyEl!: HTMLElement;
  private activeSettingsTab: SettingsTabId = 'race';
  private settingsTabButtons = new Map<SettingsTabId, HTMLButtonElement>();
  private settingsPanels = new Map<SettingsTabId, HTMLElement>();
  private audioUnlockPillEl!: HTMLButtonElement;
  private soundStatusPillEl!: HTMLElement;
  private isAudioCurrentlyBlocked = false;
  private toggleMusic!: HTMLButtonElement;
  private toggleSfx!: HTMLButtonElement;
  private toggleVoice!: HTMLButtonElement;
  private toggleFamilyVoice!: HTMLButtonElement;
  private toggleAutoSteer!: HTMLButtonElement;
  private togglePitStop!: HTMLButtonElement;
  private toggleDriveThroughQuizzes!: HTMLButtonElement;
  private toggleDramaticSlowMo!: HTMLButtonElement;
  private toggleSplitObstacles!: HTMLButtonElement;
  private toggleRacerAbilities!: HTMLButtonElement;
  private toggleCalmCamera!: HTMLButtonElement;
  private toggleLeftHandedTouch!: HTMLButtonElement;
  private segAgeBandButtons = new Map<AgeBand, HTMLButtonElement>();
  private magnetSlider!: HTMLInputElement;
  private magnetBadgeEl!: HTMLElement;
  private roamingOnesSlider!: HTMLInputElement;
  private roamingOnesBadgeEl!: HTMLElement;
  private exploreRoamingSlider!: HTMLInputElement;
  private exploreRoamingBadgeEl!: HTMLElement;
  private segExploreBuddyButtons = new Map<ExploreBuddyCollisionMode, HTMLButtonElement>();
  private toggleDesktopTouchControls: HTMLButtonElement | null = null;
  private segSpeedButtons = new Map<CarSpeedSetting, HTMLButtonElement>();
  private segLengthButtons = new Map<RaceLengthSetting, HTMLButtonElement>();
  private segCourseButtons = new Map<CourseLayoutSetting, HTMLButtonElement>();
  private segArchButtons = new Map<CountArchBehavior, HTMLButtonElement>();
  private segRaceOpsButtons = new Map<RaceMathOpsSetting, HTMLButtonElement>();
  private segAtmosphereButtons = new Map<AtmosphereTheme, HTMLButtonElement>();
  private segWeatherButtons = new Map<WeatherSetting, HTMLButtonElement>();
  private titleThemeButtons = new Map<AtmosphereTheme, HTMLButtonElement>();
  private segQualityButtons = new Map<DesktopQualityTier, HTMLButtonElement>();
  private segEduButtons = new Map<EducationLevel, HTMLButtonElement>();
  private segCount5!: HTMLButtonElement;
  private segCount10!: HTMLButtonElement;
  private segCount20!: HTMLButtonElement;

  // Progress Tab & Child Profile Switcher elements
  private profileListEl!: HTMLElement;
  private profileActiveHeaderBadge!: HTMLElement;
  private profileCreateWrapEl!: HTMLElement;
  private profileNameInputEl!: HTMLInputElement;
  private profileAvatarPreviewEl!: HTMLElement;
  private profileNewAvatar: NumberblockId = 1;
  private profileNewAgeBand: AgeBand = 'kid';
  private profileAgeBandBtns = new Map<AgeBand, HTMLButtonElement>();
  private progressSummarySolvedEl!: HTMLElement;
  private progressSummaryStarsEl!: HTMLElement;
  private progressSummaryQuestsEl!: HTMLElement;
  private progressSummaryPadsEl!: HTMLElement;
  private progressRecValueEl!: HTMLElement;
  private progressRecApplyBtn!: HTMLButtonElement;
  private progressRecommendedLevel: EducationLevel = 'builder-4-6';
  private progressSkillRows = new Map<
    MathSkillKey,
    {
      pctEl: HTMLElement;
      fillEl: HTMLElement;
      metaEl: HTMLElement;
      streakEl: HTMLElement;
      reviewBadgeEl: HTMLElement;
    }
  >();
  private progressResetBtn!: HTMLButtonElement;
  private progressResetConfirmWrap!: HTMLElement;
  private progressResetYesBtn!: HTMLButtonElement;
  private progressResetCancelBtn!: HTMLButtonElement;
  private progressResetStatusEl!: HTMLElement;
  private masteryResetBtn!: HTMLButtonElement;
  private masteryResetConfirmWrap!: HTMLElement;
  private masteryResetYesBtn!: HTMLButtonElement;
  private masteryResetCancelBtn!: HTMLButtonElement;
  private masteryResetStatusEl!: HTMLElement;

  // Family Voice Studio state & elements
  private readonly voiceStore = new FamilyVoiceStore();
  private recordedBlobs = new Map<string, Blob>();
  private voiceStudioContainer!: HTMLElement;
  private voiceStudioToggleBtn!: HTMLButtonElement;
  private voiceStudioCountBadge!: HTMLElement;
  private voiceStudioStatusEl!: HTMLElement;
  private voiceSlotControls = new Map<
    string,
    {
      row: HTMLElement;
      recBtn: HTMLButtonElement;
      playBtn: HTMLButtonElement;
      delBtn: HTMLButtonElement;
    }
  >();
  private voiceStudioExpanded = false;
  private activeRecording: {
    slotId: string;
    stop: () => Promise<Blob>;
    timeoutId: number;
  } | null = null;
  private voiceOperationBusy = false;
  private disposed = false;

  // Timers & active touch pointers
  private mathBannerTimer: number | null = null;
  private countPopupTimer: number | null = null;
  private commentaryTimer: number | null = null;
  private touchHintTimer: number | null = null;
  private lastCommentary = '';
  private readonly leftPointers = new Set<number>();
  private readonly rightPointers = new Set<number>();
  private readonly jumpPointers = new Set<number>();
  private readonly driftPointers = new Set<number>();
  private readonly cleanups: Array<() => void> = [];

  constructor(
    root: HTMLElement,
    initialSettings: ParentSettings,
    handlers: UIHandlers
  ) {
    this.root = root;
    this.settings = { ...initialSettings };
    this.handlers = handlers;

    this.bindMediaQueries();

    // Wire FamilyVoiceStore storage fallback warnings to visible toast (B18)
    const offVoiceWarn = this.voiceStore.onStorageWarning((msg) => {
      if (this.disposed) return;
      if (this.voiceStudioStatusEl) {
        this.setVoiceStudioStatus(msg, 'warn');
      }
      this.showNotice(msg, 'warn');
    });
    this.cleanups.push(offVoiceWarn);

    document.body.classList.toggle('nb-desktop-edition', IS_DESKTOP_EDITION);
    this.root.replaceChildren();

    const titleScreen = this.buildTitleScreen();
    const garageScreen = this.buildGarageScreen();
    const hudScreen = this.buildHudScreen();
    const pitStopScreen = this.buildPitStopScreen();
    const podiumScreen = this.buildPodiumScreen();
    const speedLinesLayer = this.buildSpeedLinesLayer();
    const dramaOverlay = this.buildDramaOverlay();
    const racePauseBackdrop = this.buildRacePauseOverlay();
    const settingsBackdrop = this.buildSettingsDrawer();
    const stickerBackdrop = this.buildStickerModal();
    const audioUnlockPill = this.buildAudioUnlockPill();
    const noticeToast = this.buildNoticeToast();

    // Countdown and Playing share the HUD container
    this.screens = {
      title: titleScreen,
      garage: garageScreen,
      countdown: hudScreen,
      playing: hudScreen,
      pitstop: pitStopScreen,
      podium: podiumScreen,
    };

    this.root.append(
      speedLinesLayer,
      titleScreen,
      garageScreen,
      hudScreen,
      dramaOverlay,
      pitStopScreen,
      podiumScreen,
      racePauseBackdrop,
      stickerBackdrop,
      settingsBackdrop,
      audioUnlockPill,
      noticeToast
    );

    this.exploreUi = new ExploreUI(this.root, {
      ...this.handlers,
      onExploreOpenSettings: (alreadyPaused = false) => {
        this.settingsOpenedFromExplorePause = alreadyPaused;
        this.openSettingsDrawer();
      },
    });

    this.setSelectedMode(this.selectedMode);
    this.setSelectedRacer(this.selectedRacer);
    this.updateSettings(this.settings);
    this.updateStickerBook(Array.from(this.unlockedStickers));
    this.setScreen('title');
    void this.refreshFamilyVoices();
  }

  private bindMediaQueries(): void {
    this.systemReducedMotion = detectPrefersReducedMotion();
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    try {
      const coarseMq = window.matchMedia('(pointer: coarse)');
      this.isCoarsePointer = coarseMq.matches;
      const onCoarseChange = (ev: MediaQueryListEvent): void => {
        this.isCoarsePointer = ev.matches;
        this.lastPowerSig = '';
      };
      if (typeof coarseMq.addEventListener === 'function') {
        coarseMq.addEventListener('change', onCoarseChange);
        this.cleanups.push(() => coarseMq.removeEventListener('change', onCoarseChange));
      }

      const motionMq = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.systemReducedMotion = motionMq.matches;
      const onMotionChange = (ev: MediaQueryListEvent): void => {
        this.systemReducedMotion = ev.matches;
        this.syncCalmCameraBodyClass();
      };
      if (typeof motionMq.addEventListener === 'function') {
        motionMq.addEventListener('change', onMotionChange);
        this.cleanups.push(() => motionMq.removeEventListener('change', onMotionChange));
      }
    } catch {
      // Ignore restricted matchMedia contexts
    }
  }

  private syncCalmCameraBodyClass(): void {
    const active = Boolean(this.settings.calmCamera || this.systemReducedMotion);
    document.body.classList.toggle('calm-camera', active);
  }

  public setInputRouter(router: InputRouter): void {
    if (this.disposed) return;
    this.inputRouter = router;
    this.exploreUi.attachInputRouter(router);

    // Sync any modals that may already be open onto the ModalStack
    if (this.racePauseOpen) {
      this.pushRacePauseModal();
    }
    if (this.isStickerModalOpen()) {
      this.inputRouter.pushModal('sticker-book', () => this.closeStickerModal());
    }
    if (this.isSettingsOpen()) {
      this.pushSettingsModal();
    }
  }

  private pushSettingsModal(): void {
    this.inputRouter?.pushModal(
      'settings-drawer',
      () => this.closeSettingsDrawer(),
      (e) => {
        if (e.code === 'ArrowUp') {
          e.preventDefault();
          return this.moveSettingsFocus('up');
        }
        if (e.code === 'ArrowDown') {
          e.preventDefault();
          return this.moveSettingsFocus('down');
        }
        if (e.code === 'ArrowLeft') {
          e.preventDefault();
          return this.moveSettingsFocus('left');
        }
        if (e.code === 'ArrowRight') {
          e.preventDefault();
          return this.moveSettingsFocus('right');
        }
        return false;
      }
    );
  }

  private pushRacePauseModal(): void {
    this.inputRouter?.pushModal(
      'race-pause',
      () => this.triggerRacePauseResume(),
      (e) => {
        if (e.code === 'ArrowUp' || e.code === 'ArrowLeft') {
          e.preventDefault();
          return this.moveSettingsFocus('up');
        }
        if (e.code === 'ArrowDown' || e.code === 'ArrowRight') {
          e.preventDefault();
          return this.moveSettingsFocus('down');
        }
        return false;
      }
    );
  }

  private triggerRacePauseResume(): void {
    const resumeCb = this.racePauseCallbacks.onResume ?? this.handlers.onRacePauseResume;
    this.setRacePaused(false);
    if (resumeCb) {
      resumeCb();
    } else {
      this.handlers.onPauseToggle();
    }
  }

  private buildRacePauseOverlay(): HTMLElement {
    const backdrop = el('div', 'nb-race-pause-backdrop race-pause-overlay');
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-label', 'Race Paused');
    backdrop.setAttribute('aria-hidden', 'true');
    this.racePauseBackdrop = backdrop;

    this.listen(backdrop, 'click', (e) => {
      if (e.target === backdrop) {
        this.triggerRacePauseResume();
      }
    });

    const card = el('div', 'nb-card nb-race-pause-card');
    this.racePauseCard = card;

    const head = el('div', 'nb-race-pause-head');
    const title = el('h2', 'nb-race-pause-title', 'Race Paused!');
    const closeBtn = el('button', 'nb-icon-btn nb-race-pause-close') as HTMLButtonElement;
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Resume Race');
    closeBtn.appendChild(createCloseIcon());
    this.listen(closeBtn, 'click', () => this.triggerRacePauseResume());
    head.append(title, closeBtn);

    const sub = el(
      'p',
      'nb-race-pause-sub',
      'Take a breather — your Numberblock is ready when you are!'
    );

    const actions = el('div', 'nb-race-pause-actions');

    const resumeBtn = el(
      'button',
      'nb-btn nb-btn--green nb-race-pause-btn',
      'Resume Race'
    ) as HTMLButtonElement;
    resumeBtn.type = 'button';
    this.listen(resumeBtn, 'click', () => this.triggerRacePauseResume());

    const settingsBtn = el(
      'button',
      'nb-btn nb-btn--sun nb-race-pause-btn',
      'Parent Settings'
    ) as HTMLButtonElement;
    settingsBtn.type = 'button';
    this.listen(settingsBtn, 'click', () => {
      if (this.racePauseCallbacks.onSettings) {
        this.racePauseCallbacks.onSettings();
      } else {
        this.openSettingsDrawer();
      }
    });

    const restartBtn = el(
      'button',
      'nb-btn nb-btn--orange nb-race-pause-btn',
      'Restart Race'
    ) as HTMLButtonElement;
    restartBtn.type = 'button';
    this.listen(restartBtn, 'click', () => {
      const restartCb =
        this.racePauseCallbacks.onRestart ??
        this.handlers.onRacePauseRestart ??
        this.handlers.onPlayAgain;
      this.setRacePaused(false);
      restartCb();
    });

    const garageBtn = el(
      'button',
      'nb-btn nb-btn--white nb-race-pause-btn',
      'Garage & Menu'
    ) as HTMLButtonElement;
    garageBtn.type = 'button';
    this.listen(garageBtn, 'click', () => {
      const exitCb =
        this.racePauseCallbacks.onExitToMenu ??
        this.handlers.onRacePauseExitToMenu ??
        this.handlers.onOpenGarage;
      this.setRacePaused(false);
      exitCb();
    });

    actions.append(resumeBtn, settingsBtn, restartBtn, garageBtn);
    card.append(head, sub, actions);
    backdrop.appendChild(card);
    return backdrop;
  }

  public isRacePaused(): boolean {
    return this.racePauseOpen;
  }

  public setRacePaused(
    paused: boolean,
    onResume?: () => void,
    onRestart?: () => void,
    onSettings?: () => void,
    onExitToMenu?: () => void
  ): void {
    if (this.disposed) return;
    if (paused) {
      this.racePauseCallbacks = {
        onResume: onResume ?? this.racePauseCallbacks.onResume,
        onRestart: onRestart ?? this.racePauseCallbacks.onRestart,
        onSettings: onSettings ?? this.racePauseCallbacks.onSettings,
        onExitToMenu: onExitToMenu ?? this.racePauseCallbacks.onExitToMenu,
      };
    } else {
      this.racePauseCallbacks = {};
    }

    if (this.racePauseOpen === paused) return;
    this.racePauseOpen = paused;
    this.racePauseBackdrop.classList.toggle('is-open', paused);
    this.racePauseBackdrop.setAttribute('aria-hidden', String(!paused));

    if (paused) {
      this.clearHeldTouchInputs();
      this.setSpeedLines(false);
      this.pushRacePauseModal();
      if (!this.isSettingsOpen()) {
        const primaryBtn = this.racePauseCard.querySelector<HTMLElement>(
          '.nb-race-pause-actions button'
        );
        this.focusManager.setFocus(primaryBtn);
      }
    } else {
      this.inputRouter?.popModal('race-pause');
      if (!this.isSettingsOpen()) {
        this.focusManager.clear();
      }
    }
  }

  private buildNoticeToast(): HTMLElement {
    const toast = el('div', 'nb-notice-toast');
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    toast.hidden = true;

    this.noticeToastTextEl = el('span', 'nb-notice-toast-text', '');
    const dismissBtn = el('button', 'nb-notice-toast-close') as HTMLButtonElement;
    dismissBtn.type = 'button';
    dismissBtn.setAttribute('aria-label', 'Dismiss Notification');
    dismissBtn.appendChild(createCloseIcon());
    this.listen(dismissBtn, 'click', () => this.hideNotice());

    toast.append(this.noticeToastTextEl, dismissBtn);
    this.noticeToastEl = toast;
    return toast;
  }

  public showNotice(message: string, tone: NoticeTone = 'info'): void {
    if (this.disposed || !this.noticeToastEl || !this.noticeToastTextEl) return;
    if (this.noticeToastTimer !== null) {
      window.clearTimeout(this.noticeToastTimer);
      this.noticeToastTimer = null;
    }

    this.noticeToastTextEl.textContent = message;
    this.noticeToastEl.setAttribute('role', tone === 'error' ? 'alert' : 'status');
    this.noticeToastEl.setAttribute(
      'aria-live',
      tone === 'error' ? 'assertive' : 'polite'
    );
    this.noticeToastEl.hidden = false;
    this.noticeToastEl.className = `nb-notice-toast is-${tone}`;
    void this.noticeToastEl.offsetWidth;
    this.noticeToastEl.classList.add('is-visible');

    const durationMs = tone === 'error' || tone === 'warn' ? 6000 : 3800;
    this.noticeToastTimer = window.setTimeout(() => {
      this.hideNotice();
    }, durationMs);
  }

  public hideNotice(): void {
    if (this.noticeToastTimer !== null) {
      window.clearTimeout(this.noticeToastTimer);
      this.noticeToastTimer = null;
    }
    if (this.noticeToastEl) {
      this.noticeToastEl.classList.remove('is-visible');
      this.noticeToastEl.hidden = true;
    }
  }

  /** Convenience helper for B24 failed 4K poster saves */
  public showPhotoSaveError(message?: string): void {
    this.showNotice(
      message?.trim() ||
        'Could not save 4K Poster image. Please check disk space or folder permissions.',
      'error'
    );
  }

  private getActiveFocusScope(): HTMLElement | null {
    if (this.isSettingsOpen() && !this.settingsMinimized) {
      return this.settingsDrawerEl;
    }
    if (this.racePauseOpen) {
      return this.racePauseCard;
    }
    if (this.isStickerModalOpen()) {
      return this.stickerBackdrop;
    }
    if (
      this.currentScreen === 'title' ||
      this.currentScreen === 'garage' ||
      this.currentScreen === 'podium'
    ) {
      return this.screens[this.currentScreen];
    }
    return null;
  }

  public moveSettingsFocus(dir: 'up' | 'down' | 'left' | 'right'): boolean {
    const scope = this.getActiveFocusScope();
    if (!scope) return false;
    return this.focusManager.move(scope, dir);
  }

  public activateSettingsFocus(): boolean {
    const scope = this.getActiveFocusScope();
    if (!scope) return false;
    return this.focusManager.activate(scope);
  }

  public clearGamepadFocus(): void {
    this.focusManager.clear();
  }

  // =========================================================================
  // Screen Builders
  // =========================================================================

  private buildTitleScreen(): HTMLElement {
    const screen = el('section', 'nb-screen nb-title-screen');
    screen.setAttribute('aria-label', 'Title Screen');

    // Top Stickers Pill (left) + Emblem (center) + Gear (right)
    const top = el('div', 'nb-title-top');

    const stickersWrap = el('div', 'nb-title-stickers-wrap');
    const stickersBtn = el(
      'button',
      'nb-btn nb-btn--sun nb-title-stickers-btn'
    ) as HTMLButtonElement;
    stickersBtn.type = 'button';
    stickersBtn.setAttribute('aria-label', 'Open Sticker Book');
    const stickerStar = createStarIcon('nb-title-stickers-star');
    const stickerText = el('span', 'nb-hide-xs', 'Stickers');
    this.titleStickersCountEl = el(
      'span',
      'nb-title-stickers-count',
      `0/${STICKER_CATALOG.length}`
    );
    stickersBtn.append(stickerStar, stickerText, this.titleStickersCountEl);
    this.listen(stickersBtn, 'click', () => this.openStickerModal());
    stickersWrap.appendChild(stickersBtn);

    const logoStack = el('div', 'nb-logo-stack');
    const wordRow = el('div', 'nb-logo-word-row nb-logo-words');
    const wordGroups = ['NUMBER', 'BLOCK'] as const;
    let letterIndex = 0;
    for (const groupWord of wordGroups) {
      const groupEl = el('div', 'nb-logo-word-group');
      for (let i = 0; i < groupWord.length; i += 1) {
        const letter = el('span', 'nb-logo-letter', groupWord[i]);
        const bg =
          TITLE_LETTER_COLORS[letterIndex % TITLE_LETTER_COLORS.length];
        letter.style.backgroundColor = bg;
        if (bg === '#FDD835') {
          letter.style.color = '#1b2a4a';
        }
        groupEl.appendChild(letter);
        letterIndex += 1;
      }
      wordRow.appendChild(groupEl);
    }

    const rallyRibbon = el('div', 'nb-logo-rally-ribbon', 'RALLY!');
    const initialCourse: CourseLayoutSetting =
      this.settings.courseLayout ?? 'grand-prix';
    const subtitle = el(
      'div',
      'nb-logo-subtitle nb-title-sub',
      COURSE_LAYOUT_SPECS[initialCourse]?.subtitle ??
        'Mount Numberland Pedal-Car Adventure'
    );
    this.titleSubtitleEl = subtitle;
    this.titleGamepadBadgeEl = el('div', 'nb-title-gamepad-badge');
    this.titleGamepadBadgeEl.setAttribute('role', 'status');
    this.titleGamepadBadgeEl.setAttribute('aria-live', 'polite');
    logoStack.append(wordRow, rallyRibbon, subtitle, this.titleGamepadBadgeEl);

    const gearWrap = el('div', 'nb-title-gear-wrap');
    if (!IS_ELECTRON_APP) {
      const downloadPill = el(
        'a',
        'nb-btn nb-btn--white nb-download-desktop-btn nb-title-download-pill'
      ) as HTMLAnchorElement;
      downloadPill.href = DESKTOP_RELEASES_URL;
      downloadPill.target = '_blank';
      downloadPill.rel = 'noopener noreferrer';
      downloadPill.setAttribute('aria-label', 'Download Desktop Ultra App');
      downloadPill.append(
        createDownloadIcon('nb-download-desktop-icon'),
        el('span', undefined, 'Desktop Ultra')
      );
      gearWrap.appendChild(downloadPill);
    }

    const gearBtn = el('button', 'nb-icon-btn') as HTMLButtonElement;
    gearBtn.type = 'button';
    gearBtn.setAttribute('aria-label', 'Parent Settings');
    gearBtn.appendChild(createGearIcon());
    this.listen(gearBtn, 'click', () => this.openSettingsDrawer());
    gearWrap.appendChild(gearBtn);

    top.append(stickersWrap, logoStack, gearWrap);

    // Bottom Mode Cards + Play Actions
    const bottom = el('div', 'nb-title-bottom');
    const modeGrid = el('div', 'nb-mode-grid');
    modeGrid.setAttribute('role', 'radiogroup');
    modeGrid.setAttribute('aria-label', 'Game Modes');

    this.modeCruiseCard = this.createModeCard(
      'count-cruise',
      'Count & Cruise',
      'Ages 2–4',
      'Drive through glowing numbers 1 to 10!',
      '1·2·3',
      'nb-mode-icon--cruise',
      'nb-mode-card--cruise'
    );
    this.modeMathCard = this.createModeCard(
      'rally-math',
      'Rally Math',
      'Ages 4–6',
      'Race all 10 cars with fun + and − magic!',
      '+ / −',
      'nb-mode-icon--math',
      'nb-mode-card--math'
    );
    this.modeMathDescEl = this.modeMathCard.querySelector('.nb-mode-desc') as HTMLElement;
    this.modeTimesCard = this.createModeCard(
      'times-share',
      'Times & Share',
      'Ages 5–8',
      'Multiply & divide up to 20!',
      '× / ÷',
      'nb-mode-icon--times',
      'nb-mode-card--times'
    );
    this.modeRebuildCard = this.createModeCard(
      'rebuild-rally',
      'Rebuild Rally',
      'Ages 4–7',
      'Dodge split-bumpers & rebuild your number!',
      createRebuildWrenchIcon('nb-mode-icon-svg'),
      'nb-mode-icon--rebuild',
      'nb-mode-card--rebuild'
    );
    this.modeExploreCard = this.createModeCard(
      'explore',
      'Explore Island',
      'Ages 2–8',
      'Hop out of your kart, walk around & learn math!',
      createExploreCompassIcon('nb-mode-icon-svg'),
      'nb-mode-icon--explore',
      'nb-mode-card--explore'
    );
    modeGrid.append(
      this.modeCruiseCard,
      this.modeMathCard,
      this.modeTimesCard,
      this.modeRebuildCard,
      this.modeExploreCard
    );

    this.listen(modeGrid, 'keydown', (e) => {
      if (
        e.key !== 'ArrowLeft' &&
        e.key !== 'ArrowRight' &&
        e.key !== 'ArrowUp' &&
        e.key !== 'ArrowDown'
      ) {
        return;
      }
      e.preventDefault();
      const delta = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1;
      const next = this.cycleMode(delta);
      const cardMap: Record<GameMode, HTMLButtonElement> = {
        'count-cruise': this.modeCruiseCard,
        'rally-math': this.modeMathCard,
        'times-share': this.modeTimesCard,
        'rebuild-rally': this.modeRebuildCard,
        explore: this.modeExploreCard,
      };
      cardMap[next]?.focus();
    });

    // Contextual Race Ops quick pill (visible only when Rally Math is selected)
    const raceOpsWrap = el('div', 'nb-title-race-ops');
    raceOpsWrap.setAttribute('role', 'group');
    raceOpsWrap.setAttribute('aria-label', 'Rally Math Operations');
    const raceOpsLabel = el('span', 'nb-title-race-ops-label', 'Race Math:');
    const raceOpsGroup = el('div', 'nb-title-race-ops-group');
    const raceOpsOptions: Array<{ value: RaceMathOpsSetting; label: string }> = [
      { value: 'add-sub', label: '+ & − Only' },
      { value: 'all-ops', label: '+ − × ÷ Mixed' },
    ];
    for (const opt of raceOpsOptions) {
      const btn = el('button', 'nb-title-race-ops-btn', opt.label) as HTMLButtonElement;
      btn.type = 'button';
      this.listen(btn, 'click', () => this.patchSetting({ raceMathOps: opt.value }));
      this.titleRaceOpsButtons.set(opt.value, btn);
      raceOpsGroup.appendChild(btn);
    }
    raceOpsWrap.append(raceOpsLabel, raceOpsGroup);
    this.titleRaceOpsWrap = raceOpsWrap;

    // Compact Live Education Level Pill Selector
    const eduBar = el('div', 'nb-title-edu-bar');
    eduBar.setAttribute('role', 'group');
    eduBar.setAttribute('aria-label', 'Explore Education Level');
    const eduLabel = el('span', 'nb-title-edu-label', 'Math Level:');
    const eduGroup = el('div', 'nb-title-edu-group');
    const titleEduOptions: Array<{
      value: EducationLevel;
      fullLabel: string;
      shortLabel: string;
    }> = [
      { value: 'explorer-2-4', fullLabel: 'Ages 2–4 Explorer', shortLabel: '2–4 Explorer' },
      { value: 'builder-4-6', fullLabel: 'Ages 4–6 Builder', shortLabel: '4–6 Builder' },
      { value: 'master-6-8', fullLabel: 'Ages 6–8 Master', shortLabel: '6–8 Master' },
    ];
    for (const opt of titleEduOptions) {
      const btn = el('button', 'nb-title-edu-btn') as HTMLButtonElement;
      btn.type = 'button';
      btn.append(
        el('span', 'nb-title-edu-full', opt.fullLabel),
        el('span', 'nb-title-edu-short', opt.shortLabel)
      );
      this.listen(btn, 'click', () =>
        this.patchSetting({ educationLevel: opt.value })
      );
      this.titleEduButtons.set(opt.value, btn);
      eduGroup.appendChild(btn);
    }
    eduBar.append(eduLabel, eduGroup);
    this.titleEduBar = eduBar;

    const actions = el('div', 'nb-title-actions');

    const pickRacerBtn = el(
      'button',
      'nb-btn nb-btn--white nb-btn-racer-pick'
    ) as HTMLButtonElement;
    pickRacerBtn.type = 'button';
    this.titleRacerChipNum = el('span', 'nb-racer-chip-num', '4');
    this.titleRacerChipLabel = el('span', undefined, 'Pick Your Racer!');
    pickRacerBtn.append(this.titleRacerChipNum, this.titleRacerChipLabel);
    this.listen(pickRacerBtn, 'click', () => this.handlers.onOpenGarage());

    const playNowBtn = el(
      'button',
      'nb-btn nb-btn--green nb-btn-play-now',
      'Start Race!'
    ) as HTMLButtonElement;
    playNowBtn.type = 'button';
    this.playNowBtn = playNowBtn;
    this.listen(playNowBtn, 'click', () => this.handlers.onStartRace());

    actions.append(pickRacerBtn, playNowBtn);

    const courseBar = el('div', 'nb-course-bar');
    courseBar.setAttribute('role', 'group');
    courseBar.setAttribute('aria-label', 'Course Track');
    const courseLeadIcon = el('span', 'nb-course-bar-lead');
    courseLeadIcon.appendChild(createCourseRoadIcon('nb-course-icon'));
    courseBar.appendChild(courseLeadIcon);

    const courseOptions: Array<{
      value: CourseLayoutSetting;
      fullLabel: string;
      shortLabel: string;
    }> = [
      { value: 'classic', fullLabel: 'Mount Numberland', shortLabel: 'Classic' },
      { value: 'grand-prix', fullLabel: 'Switchback GP', shortLabel: 'Grand Prix' },
      { value: 'coaster', fullLabel: 'Sky Coaster', shortLabel: 'Coaster' },
    ];
    for (const opt of courseOptions) {
      const btn = el('button', 'nb-course-pill-btn') as HTMLButtonElement;
      btn.type = 'button';
      btn.append(
        el('span', 'nb-course-label-full', opt.fullLabel),
        el('span', 'nb-course-label-short', opt.shortLabel)
      );
      this.listen(btn, 'click', () =>
        this.patchSetting({ courseLayout: opt.value })
      );
      this.titleCourseButtons.set(opt.value, btn);
      courseBar.appendChild(btn);
    }

    if (IS_DESKTOP_EDITION) {
      const themeBar = el('div', 'nb-theme-bar');
      themeBar.setAttribute('role', 'group');
      themeBar.setAttribute('aria-label', 'Atmosphere Theme');

      const themeOptions: Array<{
        value: AtmosphereTheme;
        label: string;
        icon: () => SVGSVGElement;
      }> = [
        { value: 'morning', label: 'Morning', icon: () => createSunIcon('nb-theme-icon') },
        { value: 'sunset', label: 'Sunset', icon: () => createSunsetIcon('nb-theme-icon') },
        { value: 'starlight', label: 'Starlight', icon: () => createStarlightIcon('nb-theme-icon') },
      ];

      for (const opt of themeOptions) {
        const btn = el('button', 'nb-theme-pill-btn') as HTMLButtonElement;
        btn.type = 'button';
        btn.append(opt.icon(), el('span', undefined, opt.label));
        this.listen(btn, 'click', () =>
          this.patchSetting({ atmosphereTheme: opt.value })
        );
        this.titleThemeButtons.set(opt.value, btn);
        themeBar.appendChild(btn);
      }

      const pillsRow = el('div', 'nb-title-pills-row');
      pillsRow.append(themeBar, courseBar, eduBar);
      bottom.append(modeGrid, pillsRow, raceOpsWrap, actions);
    } else {
      const pillsRow = el('div', 'nb-title-pills-row');
      pillsRow.append(courseBar, eduBar);
      bottom.append(modeGrid, pillsRow, raceOpsWrap, actions);
    }
    screen.append(top, bottom);

    return screen;
  }

  private createModeCard(
    mode: GameMode,
    title: string,
    ageLabel: string,
    description: string,
    iconContent: string | SVGSVGElement,
    iconClass: string,
    cardModifier: string
  ): HTMLButtonElement {
    const card = el('button', `nb-mode-card ${cardModifier}`) as HTMLButtonElement;
    card.type = 'button';
    card.dataset.mode = mode;
    card.setAttribute('role', 'radio');
    card.setAttribute('aria-checked', 'false');

    const icon = el('div', `nb-mode-icon ${iconClass}`);
    if (typeof iconContent === 'string') {
      icon.textContent = iconContent;
    } else {
      icon.appendChild(iconContent);
    }
    const textWrap = el('div', 'nb-mode-text');
    const head = el('div', 'nb-mode-head');
    const titleEl = el('span', 'nb-mode-title', title);
    const badge = el('span', 'nb-age-badge', ageLabel);
    head.append(titleEl, badge);

    const desc = el('p', 'nb-mode-desc', description);
    textWrap.append(head, desc);

    const check = el('span', 'nb-mode-check', '✓');
    card.append(icon, textWrap, check);

    this.listen(card, 'click', () => {
      this.setSelectedMode(mode);
      this.handlers.onSelectMode(mode);
    });

    return card;
  }

  private buildGarageScreen(): HTMLElement {
    const screen = el('section', 'nb-screen nb-garage-screen');
    screen.setAttribute('aria-label', '3D Numberblock Garage');

    const top = el('div', 'nb-garage-top');

    const backBtn = el(
      'button',
      'nb-btn nb-btn--white nb-garage-back-btn'
    ) as HTMLButtonElement;
    backBtn.type = 'button';
    backBtn.setAttribute('aria-label', 'Back to Title');
    backBtn.append(
      el('span', undefined, '←'),
      el('span', 'nb-hide-xs', ' Back')
    );
    this.listen(backBtn, 'click', () => this.handlers.onBackToTitle());

    const banner = el('div', 'nb-card nb-garage-banner');
    this.garageNumBadge = el('div', 'nb-garage-num-badge', '4');
    const info = el('div', 'nb-garage-info');
    const nameRow = el('div', 'nb-garage-name-row');
    this.garageNameEl = el('span', 'nb-garage-name', 'Four');
    this.garageWheelPill = el('span', 'nb-garage-wheel-pill', '4-wheel drive');
    nameRow.append(this.garageNameEl, this.garageWheelPill);
    this.garageCatchphraseEl = el(
      'div',
      'nb-garage-catchphrase',
      'Four! Four-wheel drive!'
    );
    this.garagePowerRow = el('div', 'nb-garage-power-row');
    this.garagePowerTagEl = el('span', 'nb-garage-power-tag');
    this.garagePowerDescEl = el('span', 'nb-garage-power-desc');
    this.garagePowerRow.append(this.garagePowerTagEl, this.garagePowerDescEl);
    info.append(nameRow, this.garageCatchphraseEl, this.garagePowerRow);
    banner.append(this.garageNumBadge, info);

    const topActions = el('div', 'nb-garage-top-actions');

    const countBtn = el(
      'button',
      'nb-btn nb-btn--sun nb-garage-count-btn'
    ) as HTMLButtonElement;
    countBtn.type = 'button';
    countBtn.setAttribute('aria-label', 'Count Blocks');
    const countLabel = el('span');
    countLabel.append('Count', el('span', 'nb-hide-xs', ' Blocks'), '!');
    countBtn.append(countLabel);
    this.listen(countBtn, 'click', () =>
      this.handlers.onCountRacerBlocks(this.selectedRacer)
    );

    const wheelsBtn = el(
      'button',
      'nb-btn nb-btn--white nb-garage-wheels-btn'
    ) as HTMLButtonElement;
    wheelsBtn.type = 'button';
    wheelsBtn.setAttribute('aria-label', 'Count Wheels');
    const wheelsIcon = el('span', 'nb-garage-wheels-icon');
    wheelsIcon.appendChild(createWheelSvg('nb-garage-wheels-svg'));
    const wheelsLabel = el('span', undefined, 'Wheels!');
    wheelsBtn.append(wheelsIcon, wheelsLabel);
    this.listen(wheelsBtn, 'click', () =>
      this.handlers.onCountRacerWheels?.(this.selectedRacer)
    );

    topActions.append(countBtn, wheelsBtn);
    top.append(backBtn, banner, topActions);

    // Floating Count Highlight Pill
    this.garageCountPill = el('div', 'nb-garage-count-pill');
    this.garageCountStepEl = el('span', 'nb-garage-count-step', '1');
    this.garageCountOfEl = el('span', 'nb-garage-count-of', 'of 4');
    this.garageCountPill.append(this.garageCountStepEl, this.garageCountOfEl);

    // Bottom 1..10 / 11..20 tabbed tile selector + giant RACE! button
    const bottom = el('div', 'nb-garage-bottom');
    const tray = el('div', 'nb-garage-tray');

    const tabs = el('div', 'nb-garage-tabs');
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', 'Numberblock Ranges');

    this.garageTabLowBtn = el(
      'button',
      'nb-garage-tab is-active',
      '1 – 10'
    ) as HTMLButtonElement;
    this.garageTabLowBtn.type = 'button';
    this.garageTabLowBtn.setAttribute('role', 'tab');
    this.garageTabLowBtn.setAttribute('aria-selected', 'true');
    this.listen(this.garageTabLowBtn, 'click', () => this.setGarageTab('1-10'));

    this.garageTabHighBtn = el(
      'button',
      'nb-garage-tab',
      '11 – 20'
    ) as HTMLButtonElement;
    this.garageTabHighBtn.type = 'button';
    this.garageTabHighBtn.setAttribute('role', 'tab');
    this.garageTabHighBtn.setAttribute('aria-selected', 'false');
    this.listen(this.garageTabHighBtn, 'click', () => this.setGarageTab('11-20'));
    tabs.append(this.garageTabLowBtn, this.garageTabHighBtn);

    const tabsRow = el('div', 'nb-garage-tabs-row');
    tabsRow.append(tabs);
    this.garageRebuildNoteEl = el(
      'span',
      'nb-garage-rebuild-note',
      'Pick 2–20 to split & rebuild!'
    );
    tabsRow.appendChild(this.garageRebuildNoteEl);

    const strip = el('div', 'nb-card nb-racer-strip');

    for (const id of ALL_TWENTY_IDS) {
      const spec = getNumberblockSpecSafe(id);
      const tile = el('button', 'nb-racer-tile') as HTMLButtonElement;
      tile.type = 'button';
      tile.setAttribute('aria-label', `Numberblock ${id} ${spec.name}`);
      applyNumberblockBadgeStyle(tile, id);

      const numSpan = el('span', 'nb-racer-tile-num', String(id));
      const nameSpan = el('span', 'nb-racer-tile-name', spec.name);
      tile.append(numSpan, nameSpan);

      this.listen(tile, 'click', () => {
        if (id === 1 && this.selectedMode === 'rebuild-rally') {
          return;
        }
        this.setSelectedRacer(id);
        this.handlers.onSelectRacer(id);
      });

      this.racerTiles.set(id, tile);
      strip.appendChild(tile);
    }

    tray.append(tabsRow, strip);

    const raceBtn = el(
      'button',
      'nb-btn nb-btn--green nb-garage-race-btn',
      'RACE!'
    ) as HTMLButtonElement;
    raceBtn.type = 'button';
    this.listen(raceBtn, 'click', () => this.handlers.onStartRace());

    bottom.append(tray, raceBtn);
    screen.append(top, this.garageCountPill, bottom);
    this.setGarageTab('1-10');

    return screen;
  }

  private setGarageTab(tab: '1-10' | '11-20'): void {
    this.activeGarageTab = tab;
    this.garageTabLowBtn.classList.toggle('is-active', tab === '1-10');
    this.garageTabLowBtn.setAttribute('aria-selected', String(tab === '1-10'));
    this.garageTabHighBtn.classList.toggle('is-active', tab === '11-20');
    this.garageTabHighBtn.setAttribute('aria-selected', String(tab === '11-20'));

    for (const [tileId, tile] of this.racerTiles.entries()) {
      const visible = tab === '1-10' ? tileId <= 10 : tileId > 10;
      tile.classList.toggle('is-hidden', !visible);
      tile.hidden = !visible;
    }
  }

  private buildHudScreen(): HTMLElement {
    const screen = el('section', 'nb-screen nb-hud-screen');
    screen.setAttribute('aria-label', 'In-Game HUD');

    // Top row
    const top = el('div', 'nb-hud-top');

    // Top-Left: Live Racer Badge + Numberblobs + In-Race Power Pill
    const left = el('div', 'nb-hud-left nb-hud-left-stack');
    const leftTopRow = el('div', 'nb-hud-left-row');
    const racerBadge = el('div', 'nb-card nb-racer-badge');
    this.hudMiniGrid = el('div', 'nb-mini-grid');
    const racerMeta = el('div', 'nb-racer-badge-meta');
    this.hudRacerNum = el('div', 'nb-racer-badge-num', '4');
    this.hudRacerName = el('div', 'nb-racer-badge-name', 'Four');
    this.hudRacerWheels = el('div', 'nb-racer-badge-wheels');
    this.hudRacerWheelsText = el('span', undefined, '4');
    this.hudRacerWheels.append(
      this.hudRacerWheelsText,
      createWheelSvg('nb-hud-wheel-svg')
    );
    racerMeta.append(this.hudRacerNum, this.hudRacerName, this.hudRacerWheels);
    racerBadge.append(this.hudMiniGrid, racerMeta);

    const blobsPill = el('div', 'nb-card nb-blobs-pill');
    const blobDot = el('span', 'nb-blob-dot');
    this.hudBlobsValue = el('span', 'nb-blobs-value', '0');
    blobsPill.append(blobDot, this.hudBlobsValue);

    this.hudRebuildGoalWrap = el('div', 'nb-card nb-rebuild-goal-card');
    this.hudRebuildGoalPill = el('span', 'nb-rebuild-goal-pill', 'GOAL: 10');
    this.hudRebuildStatusPill = el('span', 'nb-rebuild-status-pill is-ready', 'Full Power! ★');
    this.hudRebuildGoalWrap.append(this.hudRebuildGoalPill, this.hudRebuildStatusPill);

    leftTopRow.append(racerBadge, this.hudRebuildGoalWrap, blobsPill);

    this.hudPowerPill = el('button', 'nb-card nb-hud-power-pill') as HTMLButtonElement;
    this.hudPowerPill.type = 'button';
    this.hudPowerPill.id = 'hud-power-pill';
    this.hudPowerPill.setAttribute('aria-label', 'Activate Special Power');
    this.hudPowerFill = el('span', 'nb-hud-power-fill');
    this.hudPowerIconWrap = el('span', 'nb-hud-power-icon');
    this.hudPowerIconBolt = createLightningIcon('nb-hud-power-svg is-bolt');
    this.hudPowerIconShield = createShieldIcon('nb-hud-power-svg is-shield');
    this.hudPowerIconShield.style.display = 'none';
    this.hudPowerIconWrap.append(this.hudPowerIconBolt, this.hudPowerIconShield);
    this.hudPowerNameEl = el('span', 'nb-hud-power-name', '');
    this.hudPowerStatusEl = el('span', 'nb-hud-power-status', '');
    this.hudPowerPill.append(
      this.hudPowerFill,
      this.hudPowerIconWrap,
      this.hudPowerNameEl,
      this.hudPowerStatusEl
    );
    this.listen(this.hudPowerPill, 'click', (e) => {
      e.stopPropagation();
      this.handlers.onTriggerPower?.();
    });

    this.hudSlipstreamPill = el('div', 'nb-hud-slipstream-pill');
    this.hudSlipstreamFill = el('span', 'nb-hud-slipstream-fill');
    const slipLabel = el('span', 'nb-hud-slipstream-text', 'SLIPSTREAM!');
    this.hudSlipstreamPill.append(this.hudSlipstreamFill, slipLabel);

    const powerRow = el('div', 'nb-hud-power-row');
    powerRow.append(this.hudPowerPill, this.hudSlipstreamPill);

    left.append(leftTopRow, powerRow);

    // Top-Center: Count Track / Rally Progress + Commentary Pill
    const center = el('div', 'nb-hud-center');
    this.hudCountTrack = el('div', 'nb-card nb-count-track');
    this.hudCountPips = el('div', 'nb-count-pips');
    this.hudCountSummary = el('span', 'nb-count-summary', '0 / 10');
    this.hudCountTrack.append(this.hudCountPips, this.hudCountSummary);
    this.rebuildCountTrack(10);

    this.hudRallyWrap = el('div', 'nb-card nb-rally-progress-wrap');
    this.hudPosPill = el('span', 'nb-pos-pill', '1st / 10');
    const trackBar = el('div', 'nb-track-bar');
    this.hudTrackFill = el('div', 'nb-track-fill');
    this.hudTrackKartDot = el('div', 'nb-track-kart-dot');
    trackBar.append(this.hudTrackFill, this.hudTrackKartDot);
    const flag = el('span', 'nb-track-flag');
    flag.appendChild(createFlagSvg('nb-track-flag-svg'));
    this.hudRallyWrap.append(this.hudPosPill, trackBar, flag);

    this.hudCommentaryPill = el('div', 'nb-commentary-pill');
    const majorThreeTag = el('span', 'nb-major-three-tag', '3');
    this.hudCommentaryText = el('span', undefined, '');
    this.hudCommentaryPill.append(majorThreeTag, this.hudCommentaryText);

    center.append(
      this.hudCountTrack,
      this.hudRallyWrap,
      this.hudCommentaryPill
    );

    // Top-Right: Home & Settings Buttons
    const right = el('div', 'nb-hud-right');
    const homeBtn = el('button', 'nb-icon-btn') as HTMLButtonElement;
    homeBtn.type = 'button';
    homeBtn.setAttribute('aria-label', 'Back to Title');
    homeBtn.appendChild(createHomeIcon());
    this.listen(homeBtn, 'click', () => this.handlers.onBackToTitle());

    const settingsBtn = el('button', 'nb-icon-btn') as HTMLButtonElement;
    settingsBtn.type = 'button';
    settingsBtn.setAttribute('aria-label', 'Parent Settings');
    settingsBtn.appendChild(createGearIcon());
    this.listen(settingsBtn, 'click', () => {
      this.openSettingsDrawer();
    });

    this.hudCoopBadgeEl = el('span', 'coop-p2-badge nb-hud-coop-badge', '🎮 P2 Helper Active!');
    this.hudCoopBadgeEl.hidden = true;

    right.append(this.hudCoopBadgeEl, homeBtn, settingsBtn);

    top.append(left, center, right);

    // Center Non-Blocking Overlays
    const overlays = el('div', 'nb-hud-overlays');

    this.hudCountdownStamp = el('div', 'nb-countdown-stamp');

    this.hudCountPopup = el('div', 'nb-count-popup');
    this.hudCountPopupNum = el('div', 'nb-count-popup-num', '1');
    this.hudCountPopupWord = el('div', 'nb-count-popup-word', 'One!');
    this.hudCountPopupDots = el('div', 'nb-count-popup-dots');
    this.hudCountPopup.append(
      this.hudCountPopupNum,
      this.hudCountPopupWord,
      this.hudCountPopupDots
    );

    this.hudMathBanner = el('div', 'nb-math-banner');
    this.hudMathTitle = el('div', 'nb-math-title', 'Maths Magic!');
    this.hudMathEquation = el('div', 'nb-math-equation');
    this.hudMathSubtitle = el('div', 'nb-math-subtitle');
    this.hudMathBanner.append(
      this.hudMathTitle,
      this.hudMathEquation,
      this.hudMathSubtitle
    );

    this.hudForkBanner = el('div', 'nb-fork-banner');
    this.hudForkPrompt = el('div', 'nb-fork-prompt');
    this.hudForkVisual = el('div', 'nb-fork-visual');
    this.hudForkBanner.append(this.hudForkPrompt, this.hudForkVisual);

    overlays.append(
      this.hudCountdownStamp,
      this.hudCountPopup,
      this.hudMathBanner,
      this.hudForkBanner
    );

    // Bottom Touch Controls + Desktop Keyboard Hint
    const bottom = el('div', 'nb-hud-bottom');
    this.hudBottomEl = bottom;

    const steerPad = el('div', 'nb-steer-pad');
    const leftBtn = el('button', 'nb-touch-btn') as HTMLButtonElement;
    leftBtn.type = 'button';
    leftBtn.setAttribute('aria-label', 'Steer Left');
    leftBtn.appendChild(createArrowIcon('left'));

    const rightBtn = el('button', 'nb-touch-btn') as HTMLButtonElement;
    rightBtn.type = 'button';
    rightBtn.setAttribute('aria-label', 'Steer Right');
    rightBtn.appendChild(createArrowIcon('right'));

    this.bindHoldTouchButton(leftBtn, this.leftPointers, (active) => {
      this.handlers.onTouchInput({ left: active });
    });
    this.bindHoldTouchButton(rightBtn, this.rightPointers, (active) => {
      this.handlers.onTouchInput({ right: active });
    });
    steerPad.append(leftBtn, rightBtn);

    const desktopHint = el(
      'div',
      'nb-desktop-hint nb-kbd-hint',
      '← → Steer • SPACE Jump • SHIFT Drift • ESC Pause'
    );
    this.hudDesktopHintEl = desktopHint;

    this.hudTouchHint = el(
      'div',
      'nb-touch-hint',
      'Slide road to steer • Hold DRIFT in turns!'
    );

    const actionPad = el('div', 'nb-action-pad');

    this.driftTouchBtn = el(
      'button',
      'nb-touch-btn nb-drift-btn touch-drift-btn'
    ) as HTMLButtonElement;
    this.driftTouchBtn.type = 'button';
    this.driftTouchBtn.setAttribute('aria-label', 'Drift and Charge Mini-Turbo');
    const driftLabel = el('span', undefined, 'DRIFT');
    this.driftTierSub = el('span', 'nb-drift-sub', 'HOLD');
    this.driftTouchBtn.append(driftLabel, this.driftTierSub);
    this.bindHoldTouchButton(this.driftTouchBtn, this.driftPointers, (active) => {
      this.handlers.onTouchInput({ drift: active });
      this.handlers.onDriftChange?.(active);
    });

    this.jumpTouchBtn = el(
      'button',
      'nb-touch-btn nb-jump-btn'
    ) as HTMLButtonElement;
    this.jumpTouchBtn.type = 'button';
    this.jumpTouchBtn.setAttribute('aria-label', 'Jump and Boost');
    const jumpLabel = el('span', undefined, 'JUMP!');
    this.jumpBoostSub = el('span', 'nb-boost-sub', 'HOP');
    this.jumpTouchBtn.append(jumpLabel, this.jumpBoostSub);
    this.bindHoldTouchButton(this.jumpTouchBtn, this.jumpPointers, (active) => {
      this.handlers.onTouchInput({ jump: active, boost: active });
    });

    actionPad.append(this.driftTouchBtn, this.jumpTouchBtn);
    bottom.append(steerPad, desktopHint, actionPad);
    screen.append(top, overlays, this.hudTouchHint, bottom);

    return screen;
  }

  private buildSpeedLinesLayer(): HTMLElement {
    this.speedLinesLayer = el('div', 'nb-speed-lines');
    this.speedLinesLayer.setAttribute('aria-hidden', 'true');
    return this.speedLinesLayer;
  }

  private buildDramaOverlay(): HTMLElement {
    this.dramaOverlay = el('div', 'nb-drama-overlay');
    this.dramaOverlay.setAttribute('aria-hidden', 'true');

    this.dramaSpotlight = el('div', 'nb-drama-spotlight');
    const barTop = el('div', 'nb-drama-bar nb-drama-bar--top');
    const barBottom = el('div', 'nb-drama-bar nb-drama-bar--bottom');

    const stage = el('div', 'nb-drama-stage');
    this.dramaCard = el('div', 'nb-drama-card');
    this.dramaRibbon = el('div', 'nb-drama-ribbon', 'MATHS MAGIC!');
    this.dramaEquation = el('div', 'nb-drama-equation');
    this.dramaDiagram = el('div', 'nb-drama-diagram');
    this.dramaSubtitle = el('div', 'nb-drama-subtitle');

    this.dramaCard.append(
      this.dramaRibbon,
      this.dramaEquation,
      this.dramaDiagram,
      this.dramaSubtitle
    );
    stage.appendChild(this.dramaCard);

    this.dramaOverlay.append(
      this.dramaSpotlight,
      barTop,
      barBottom,
      stage
    );
    return this.dramaOverlay;
  }

  private rebuildCountTrack(target: number, windowStart = 1): void {
    this.hudCountPips.replaceChildren();
    this.hudCountNodes = [];
    this.hudCountWindowStart = windowStart;
    this.hudCountWindowTarget = target;

    const visibleCount = target > 10 ? 10 : target;
    const endNum = Math.min(target, windowStart + visibleCount - 1);
    for (let n = windowStart; n <= endNum; n += 1) {
      const node = el('span', 'nb-count-node', String(n));
      this.hudCountNodes.push(node);
      this.hudCountPips.appendChild(node);
    }
    this.hudCountTrack.classList.toggle('has-summary', target > 10);
    this.hudCountSummary.textContent = `0 / ${target}`;
  }

  private bindHoldTouchButton(
    btn: HTMLButtonElement,
    pointerSet: Set<number>,
    onChange: (active: boolean) => void
  ): void {
    const sync = (): void => {
      const active = pointerSet.size > 0;
      btn.classList.toggle('is-pressed', active);
      onChange(active);
    };

    this.listen(btn, 'pointerdown', (e) => {
      e.preventDefault();
      try {
        btn.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failures on synthetic events
      }
      pointerSet.add(e.pointerId);
      sync();
    });

    const release = (e: PointerEvent): void => {
      if (pointerSet.delete(e.pointerId)) {
        sync();
      }
    };

    this.listen(btn, 'pointerup', release);
    this.listen(btn, 'pointercancel', release);
    this.listen(btn, 'lostpointercapture', release);
  }

  private buildPitStopScreen(): HTMLElement {
    const screen = el('section', 'nb-screen nb-pitstop-screen');
    screen.setAttribute('aria-label', 'Pit-Stop Counting Challenge');

    const card = el('div', 'nb-card nb-pitstop-card');
    this.pitStopCardEl = card;

    const header = el('div', 'nb-pitstop-header');
    const tag = el('span', 'nb-major-three-tag', '3');
    const title = el('span', undefined, "Major Three's Pit-Stop Challenge!");
    header.append(tag, title);

    this.pitStopPromptEl = el('h2', 'nb-pitstop-prompt', 'Count the blocks!');
    this.pitStopProgressPillEl = el('div', 'nb-pitstop-progress-pill', 'Counted: 0');
    this.pitStopVisualsEl = el('div', 'nb-pitstop-visuals');
    this.pitStopChoicesEl = el('div', 'nb-pitstop-choices');
    this.pitStopFeedbackEl = el('div', 'nb-pitstop-feedback');

    card.append(
      header,
      this.pitStopPromptEl,
      this.pitStopProgressPillEl,
      this.pitStopVisualsEl,
      this.pitStopChoicesEl,
      this.pitStopFeedbackEl
    );
    screen.appendChild(card);
    return screen;
  }

  private buildPodiumScreen(): HTMLElement {
    const screen = el('section', 'nb-screen nb-podium-screen');
    screen.setAttribute('aria-label', 'Victory Trophy Podium');

    const card = el('div', 'nb-card nb-podium-card');
    this.podiumStarsEl = el('div', 'nb-podium-stars');
    this.podiumOneBadge = el(
      'div',
      'nb-podium-one-badge',
      'ONLY ONE CAN LIFT THE TROPHY!'
    );
    this.podiumTitleEl = el('h2', 'nb-podium-title', 'Hooray! Champion!');
    this.podiumNewStickersEl = el('div', 'nb-podium-new-stickers');
    this.podiumStatsEl = el('div', 'nb-podium-stats');

    const tapSection = el('div', 'nb-podium-tap-section');
    const tapHeader = el('div', 'nb-podium-tap-head');
    this.podiumTapLabelEl = el(
      'div',
      'nb-podium-tap-label',
      'Tap to Count 1–10!'
    );

    const podiumTabs = el('div', 'nb-garage-tabs nb-podium-tabs');
    this.podiumTabLowBtn = el(
      'button',
      'nb-garage-tab is-active',
      '1–10'
    ) as HTMLButtonElement;
    this.podiumTabLowBtn.type = 'button';
    this.listen(this.podiumTabLowBtn, 'click', () => this.setPodiumTab('1-10'));

    this.podiumTabHighBtn = el(
      'button',
      'nb-garage-tab',
      '11–20'
    ) as HTMLButtonElement;
    this.podiumTabHighBtn.type = 'button';
    this.listen(this.podiumTabHighBtn, 'click', () => this.setPodiumTab('11-20'));

    podiumTabs.append(this.podiumTabLowBtn, this.podiumTabHighBtn);
    tapHeader.append(this.podiumTapLabelEl, podiumTabs);

    const numbersRow = el('div', 'nb-podium-numbers-row');
    for (const id of ALL_TWENTY_IDS) {
      const spec = getNumberblockSpecSafe(id);
      const btn = el('button', 'nb-podium-num-btn', String(id)) as HTMLButtonElement;
      btn.type = 'button';
      btn.setAttribute('aria-label', `Count ${id} ${spec.name}`);
      applyNumberblockBadgeStyle(btn, id);
      this.listen(btn, 'click', () => this.handlers.onPodiumTapNumber(id));
      this.podiumNumberButtons.set(id, btn);
      numbersRow.appendChild(btn);
    }
    tapSection.append(tapHeader, numbersRow);
    this.setPodiumTab('1-10');

    const actions = el('div', 'nb-podium-actions');
    const playAgainBtn = el(
      'button',
      'nb-btn nb-btn--green',
      'Race Again!'
    ) as HTMLButtonElement;
    playAgainBtn.type = 'button';
    this.listen(playAgainBtn, 'click', () => this.handlers.onPlayAgain());

    const pickRacerBtn = el(
      'button',
      'nb-btn nb-btn--sun',
      'Pick Racer'
    ) as HTMLButtonElement;
    pickRacerBtn.type = 'button';
    this.listen(pickRacerBtn, 'click', () => this.handlers.onOpenGarage());

    const stickerBookBtn = el(
      'button',
      'nb-btn nb-btn--orange nb-podium-stickers-btn'
    ) as HTMLButtonElement;
    stickerBookBtn.type = 'button';
    stickerBookBtn.append(
      createStarIcon('nb-podium-stickers-star'),
      el('span', undefined, 'Sticker Book')
    );
    this.listen(stickerBookBtn, 'click', () => this.openStickerModal());

    const homeBtn = el(
      'button',
      'nb-btn nb-btn--white',
      'Title'
    ) as HTMLButtonElement;
    homeBtn.type = 'button';
    this.listen(homeBtn, 'click', () => this.handlers.onBackToTitle());

    actions.append(playAgainBtn, pickRacerBtn, stickerBookBtn, homeBtn);

    card.append(
      this.podiumStarsEl,
      this.podiumOneBadge,
      this.podiumTitleEl,
      this.podiumNewStickersEl,
      this.podiumStatsEl,
      tapSection,
      actions
    );
    screen.appendChild(card);
    return screen;
  }

  private buildStickerModal(): HTMLElement {
    this.stickerBackdrop = el('div', 'nb-sticker-backdrop');
    this.stickerBackdrop.setAttribute('role', 'dialog');
    this.stickerBackdrop.setAttribute('aria-modal', 'true');
    this.stickerBackdrop.setAttribute('aria-label', 'Sticker Book');

    this.listen(this.stickerBackdrop, 'click', (e) => {
      if (e.target === this.stickerBackdrop) {
        this.closeStickerModal();
      }
    });

    const modal = el('div', 'nb-card nb-sticker-modal');

    const head = el('div', 'nb-sticker-head');
    const titleWrap = el('div', 'nb-sticker-head-left');
    const titleIcon = createStarIcon('nb-sticker-head-star');
    const titleGroup = el('div', 'nb-sticker-head-text');
    const title = el('h2', 'nb-sticker-title', 'Sticker Book');
    this.stickerModalCountEl = el(
      'div',
      'nb-sticker-subtitle',
      `0 / ${STICKER_CATALOG.length} Stickers Collected`
    );
    titleGroup.append(title, this.stickerModalCountEl);
    titleWrap.append(titleIcon, titleGroup);

    const closeBtn = el('button', 'nb-icon-btn') as HTMLButtonElement;
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Close Sticker Book');
    closeBtn.appendChild(createCloseIcon());
    this.listen(closeBtn, 'click', () => this.closeStickerModal());

    head.append(titleWrap, closeBtn);

    this.stickerGridEl = el('div', 'nb-sticker-grid');
    modal.append(head, this.stickerGridEl);
    this.stickerBackdrop.appendChild(modal);
    return this.stickerBackdrop;
  }

  private openStickerModal(): void {
    this.renderStickerGrid();
    this.stickerBackdrop.classList.add('is-open');
    this.inputRouter?.pushModal('sticker-book', () => this.closeStickerModal());
  }

  public isStickerModalOpen(): boolean {
    return Boolean(this.stickerBackdrop?.classList.contains('is-open'));
  }

  public closeStickerModal(): void {
    this.stickerBackdrop.classList.remove('is-open');
    this.inputRouter?.popModal('sticker-book');
    this.focusManager.clear();
  }

  private renderStickerGrid(): void {
    this.stickerGridEl.replaceChildren();
    const total = STICKER_CATALOG.length;
    const unlockedCount = STICKER_CATALOG.filter((s) =>
      this.unlockedStickers.has(s.id)
    ).length;
    this.stickerModalCountEl.textContent = `${unlockedCount} / ${total} Stickers Collected`;

    for (const sticker of STICKER_CATALOG) {
      const unlocked = this.unlockedStickers.has(sticker.id);
      const card = el(
        'div',
        `nb-sticker-card ${unlocked ? 'is-unlocked' : 'is-locked'}`
      );

      const badge = el('div', 'nb-sticker-badge');
      if (unlocked) {
        badge.textContent = sticker.badgeText;
        badge.style.background =
          sticker.id === 'count-to-ten'
            ? '#ffffff'
            : `linear-gradient(155deg, ${sticker.color} 0%, ${sticker.accentColor} 100%)`;
        badge.style.color =
          sticker.id === 'count-to-ten'
            ? '#E53935'
            : getReadableBadgeTextColor(sticker.color);
        badge.style.borderColor =
          sticker.id === 'count-to-ten' ? '#E53935' : '#ffffff';
        card.style.borderColor = sticker.accentColor;
      } else {
        badge.textContent = '?';
      }

      let star: HTMLElement | SVGSVGElement;
      if (unlocked) {
        star = createStarIcon('nb-sticker-card-star');
      } else {
        const lockPill = el('span', 'nb-sticker-lock-pill');
        lockPill.appendChild(createLockSvg('nb-sticker-lock-svg'));
        star = lockPill;
      }

      const name = el('div', 'nb-sticker-card-title', sticker.title);
      const hint = el('div', 'nb-sticker-card-hint', sticker.subtitle);

      card.append(star, badge, name, hint);
      this.stickerGridEl.appendChild(card);
    }
  }

  private buildAudioUnlockPill(): HTMLButtonElement {
    const pill = el(
      'button',
      'nb-btn nb-btn--sun nb-audio-unlock-pill',
      '🔇 Tap / Click for Sound'
    ) as HTMLButtonElement;
    pill.type = 'button';
    pill.hidden = true;
    pill.setAttribute('aria-label', 'Enable game audio and play test chime');
    let lastTrigger = 0;
    const triggerUnlockAndChime = (): void => {
      const now = performance.now();
      if (now - lastTrigger < 350) return;
      lastTrigger = now;
      this.handlers.onUnlockAudio?.();
      this.handlers.onTestSound?.();
    };
    this.listen(pill, 'pointerdown', triggerUnlockAndChime);
    this.listen(pill, 'click', triggerUnlockAndChime);
    this.audioUnlockPillEl = pill;
    return pill;
  }

  public setAudioBlocked(blocked: boolean): void {
    this.isAudioCurrentlyBlocked = blocked;
    if (this.audioUnlockPillEl) {
      this.audioUnlockPillEl.hidden = !blocked;
      this.audioUnlockPillEl.classList.toggle('is-visible', blocked);
    }
    this.refreshSoundStatusUi();
  }

  private refreshSoundStatusUi(): void {
    if (!this.soundStatusPillEl) return;
    const anyOn =
      this.settings.musicEnabled ||
      this.settings.sfxEnabled ||
      this.settings.voiceEnabled;
    if (!anyOn) {
      this.soundStatusPillEl.textContent = 'All Audio Off';
      this.soundStatusPillEl.className = 'nb-sound-status-pill is-off';
    } else if (this.isAudioCurrentlyBlocked) {
      this.soundStatusPillEl.textContent = 'Locked (Tap Test)';
      this.soundStatusPillEl.className = 'nb-sound-status-pill is-blocked';
    } else {
      this.soundStatusPillEl.textContent = 'Sound Ready';
      this.soundStatusPillEl.className = 'nb-sound-status-pill is-ok';
    }
  }

  public setSettingsTab(tab: SettingsTabId): void {
    this.activeSettingsTab = tab;
    for (const [id, btn] of this.settingsTabButtons.entries()) {
      const active = id === tab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    }
    for (const [id, panel] of this.settingsPanels.entries()) {
      const active = id === tab;
      panel.classList.toggle('is-active', active);
      panel.hidden = !active;
    }
    if (tab === 'progress') {
      this.setProgressResetConfirmOpen(false);
      this.setMasteryResetConfirmOpen(false);
      this.refreshProfilesPanel();
      this.refreshProgressPanel();
    }
    if (this.settingsBodyEl) {
      this.settingsBodyEl.scrollTop = 0;
    }
    if (this.isSettingsOpen()) {
      const activeTabBtn = this.settingsTabButtons.get(tab) ?? null;
      if (this.focusManager.getCurrent()) {
        this.focusManager.setFocus(activeTabBtn);
      }
    }
  }

  public cycleSettingsTab(delta: 1 | -1): void {
    const order: SettingsTabId[] = ['race', 'math', 'world', 'sound', 'controls', 'progress'];
    const idx = Math.max(0, order.indexOf(this.activeSettingsTab));
    const next = order[(idx + delta + order.length) % order.length];
    this.setSettingsTab(next);
  }

  private buildSettingsDrawer(): HTMLElement {
    this.settingsBackdrop = el('div', 'nb-settings-backdrop');
    this.settingsBackdrop.setAttribute('role', 'dialog');
    this.settingsBackdrop.setAttribute('aria-modal', 'true');
    this.settingsBackdrop.setAttribute('aria-label', 'Parent Settings');

    this.listen(this.settingsBackdrop, 'click', (e) => {
      if (e.target === this.settingsBackdrop) {
        this.closeSettingsDrawer();
      }
    });

    const drawer = el('div', 'nb-card nb-settings-drawer');
    this.settingsDrawerEl = drawer;
    const head = el('div', 'nb-settings-head');
    const titleGroup = el('div', 'nb-settings-title-group');
    const title = el('h2', 'nb-settings-title', 'Parent Settings');
    this.profileActiveHeaderBadge = el('span', 'nb-settings-profile-pill', 'Player 1');
    titleGroup.append(title, this.profileActiveHeaderBadge);
    const headActions = el('div', 'nb-settings-head-actions');

    this.settingsMinBtn = el('button', 'nb-icon-btn nb-settings-min-btn') as HTMLButtonElement;
    this.settingsMinBtn.type = 'button';
    this.settingsMinBtn.setAttribute('aria-label', 'Minimize Parent Settings');
    this.settingsMinBtn.title = 'Minimize Window';
    this.settingsMinBtn.setAttribute('aria-expanded', 'true');
    this.settingsMinBtn.appendChild(createMinimizeIcon());
    this.listen(this.settingsMinBtn, 'click', (e) => {
      e.stopPropagation();
      this.setSettingsMinimized(!this.settingsMinimized);
    });

    const closeBtn = el('button', 'nb-icon-btn') as HTMLButtonElement;
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Close Parent Settings');
    closeBtn.appendChild(createCloseIcon());
    this.listen(closeBtn, 'click', (e) => {
      e.stopPropagation();
      this.closeSettingsDrawer();
    });

    this.listen(head, 'click', () => {
      if (this.settingsMinimized) {
        this.setSettingsMinimized(false);
      }
    });

    headActions.append(this.settingsMinBtn, closeBtn);
    head.append(titleGroup, headActions);
    drawer.appendChild(head);

    // Sticky 6-tab category selector
    const tabBar = el('div', 'nb-settings-tabs');
    tabBar.setAttribute('role', 'tablist');
    tabBar.setAttribute('aria-label', 'Settings Categories');

    const tabs: Array<{ id: SettingsTabId; label: string }> = [
      { id: 'race', label: 'Race' },
      { id: 'math', label: 'Math' },
      { id: 'world', label: 'World' },
      { id: 'sound', label: 'Sound' },
      { id: 'controls', label: 'Controls' },
      { id: 'progress', label: 'Progress' },
    ];

    this.settingsBodyEl = el('div', 'nb-settings-body');

    for (const t of tabs) {
      const btn = el('button', 'nb-settings-tab-btn', t.label) as HTMLButtonElement;
      btn.type = 'button';
      btn.setAttribute('role', 'tab');
      btn.setAttribute('data-settings-tab', t.id);
      this.listen(btn, 'click', () => this.setSettingsTab(t.id));
      this.settingsTabButtons.set(t.id, btn);
      tabBar.appendChild(btn);

      const panel = el('div', 'nb-settings-panel');
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('data-settings-panel', t.id);
      this.settingsPanels.set(t.id, panel);
      this.settingsBodyEl.appendChild(panel);
    }

    drawer.append(tabBar, this.settingsBodyEl);

    const racePanel = this.settingsPanels.get('race')!;
    const mathPanel = this.settingsPanels.get('math')!;
    const worldPanel = this.settingsPanels.get('world')!;
    const soundPanel = this.settingsPanels.get('sound')!;
    const controlsPanel = this.settingsPanels.get('controls')!;
    const progressPanel = this.settingsPanels.get('progress')!;

    // -----------------------------------------------------------------------
    // TAB 1: RACE & DRIVING
    // -----------------------------------------------------------------------
    const speedRow = el('div', 'nb-setting-row');
    const speedLabels = el('div', 'nb-setting-label-wrap');
    speedLabels.append(
      el('span', 'nb-setting-label', 'Car Speed'),
      el('span', 'nb-setting-hint', 'Slower pace for counting & bumps')
    );
    const speedSegGroup = el('div', 'nb-segment-group nb-segment-group--3');
    const speedOptions: Array<{ value: CarSpeedSetting; label: string }> = [
      { value: 'slow', label: 'Slow' },
      { value: 'normal', label: 'Normal' },
      { value: 'fast', label: 'Fast' },
    ];
    for (const opt of speedOptions) {
      const btn = el('button', 'nb-segment-btn', opt.label) as HTMLButtonElement;
      btn.type = 'button';
      this.listen(btn, 'click', () =>
        this.patchSetting({ carSpeed: opt.value })
      );
      this.segSpeedButtons.set(opt.value, btn);
      speedSegGroup.appendChild(btn);
    }
    speedRow.append(speedLabels, speedSegGroup);
    racePanel.appendChild(speedRow);

    const lengthRow = el('div', 'nb-setting-row');
    const lengthLabels = el('div', 'nb-setting-label-wrap');
    lengthLabels.append(
      el('span', 'nb-setting-label', 'Race Length'),
      el('span', 'nb-setting-hint', 'Applies on next race')
    );
    const lengthSegGroup = el('div', 'nb-segment-group nb-segment-group--3');
    const lengthOptions: Array<{ value: RaceLengthSetting; label: string }> = [
      { value: 'short', label: 'Short' },
      { value: 'medium', label: 'Medium' },
      { value: 'long', label: 'Long' },
    ];
    for (const opt of lengthOptions) {
      const btn = el('button', 'nb-segment-btn', opt.label) as HTMLButtonElement;
      btn.type = 'button';
      this.listen(btn, 'click', () =>
        this.patchSetting({ raceLength: opt.value })
      );
      this.segLengthButtons.set(opt.value, btn);
      lengthSegGroup.appendChild(btn);
    }
    lengthRow.append(lengthLabels, lengthSegGroup);
    racePanel.appendChild(lengthRow);

    this.toggleAutoSteer = this.addToggleRow(
      racePanel,
      'Toddler Auto-Steer Assist',
      'Gently guides kart along the road',
      () =>
        this.patchSetting({ autoSteerAssist: !this.settings.autoSteerAssist })
    );
    this.toggleRacerAbilities = this.addToggleRow(
      racePanel,
      'Car Powers & Abilities',
      'Each Numberblock gets a unique power! Turn off for equal-speed racing',
      () =>
        this.patchSetting({
          racerAbilities: !(this.settings.racerAbilities !== false),
        })
    );
    this.toggleDramaticSlowMo = this.addToggleRow(
      racePanel,
      'Dramatic Math Slow-Mo',
      'Cinematic slow-motion + voiceover on math',
      () =>
        this.patchSetting({ dramaticSlowMo: !this.settings.dramaticSlowMo })
    );

    // -----------------------------------------------------------------------
    // TAB 2: MATH & LEARNING
    // -----------------------------------------------------------------------
    const ageBandRow = el('div', 'nb-setting-row nb-setting-row--stacked');
    const ageBandLabels = el('div', 'nb-setting-label-wrap');
    ageBandLabels.append(
      el('span', 'nb-setting-label', 'Age Band & HUD Layout'),
      el(
        'span',
        'nb-setting-hint',
        'Ages 2–4 shows giant buttons & minimal HUD; Ages 4–6 shows tracked goal & stars'
      )
    );
    const ageBandSeg = el('div', 'nb-segment-group nb-segment-group--2');
    const ageBandOptions: Array<{ value: AgeBand; label: string }> = [
      { value: 'toddler', label: 'Ages 2–4 (Toddler)' },
      { value: 'kid', label: 'Ages 4–6 (Explorer)' },
    ];
    for (const opt of ageBandOptions) {
      const btn = el('button', 'nb-segment-btn', opt.label) as HTMLButtonElement;
      btn.type = 'button';
      this.listen(btn, 'click', () => {
        const activeProfile = mathProgressStore.getActiveProfile();
        mathProgressStore.updateProfile(activeProfile.id, { ageBand: opt.value });
        this.patchSetting({ ageBand: opt.value });
        this.refreshProfilesPanel();
      });
      this.segAgeBandButtons.set(opt.value, btn);
      ageBandSeg.appendChild(btn);
    }
    ageBandRow.append(ageBandLabels, ageBandSeg);
    mathPanel.appendChild(ageBandRow);

    const eduRow = el('div', 'nb-setting-row nb-setting-row--stacked');
    const eduLabels = el('div', 'nb-setting-label-wrap');
    eduLabels.append(
      el('span', 'nb-setting-label', 'Explore Math Level'),
      el('span', 'nb-setting-hint', 'Adjusts quest & puzzle difficulty on Explore Island')
    );
    const eduSegGroup = el('div', 'nb-segment-group nb-segment-group--3');
    const eduSettingOptions: Array<{ value: EducationLevel; label: string }> = [
      { value: 'explorer-2-4', label: 'Ages 2–4' },
      { value: 'builder-4-6', label: 'Ages 4–6' },
      { value: 'master-6-8', label: 'Ages 6–8' },
    ];
    for (const opt of eduSettingOptions) {
      const btn = el('button', 'nb-segment-btn', opt.label) as HTMLButtonElement;
      btn.type = 'button';
      this.listen(btn, 'click', () =>
        this.patchSetting({ educationLevel: opt.value })
      );
      this.segEduButtons.set(opt.value, btn);
      eduSegGroup.appendChild(btn);
    }
    eduRow.append(eduLabels, eduSegGroup);
    mathPanel.appendChild(eduRow);

    const goalRow = el('div', 'nb-setting-row');
    const goalLabels = el('div', 'nb-setting-label-wrap');
    goalLabels.append(
      el('span', 'nb-setting-label', 'Count Goal'),
      el('span', 'nb-setting-hint', 'For Count & Cruise mode')
    );
    const segGroup = el('div', 'nb-segment-group nb-segment-group--3');
    this.segCount5 = el('button', 'nb-segment-btn', '1–5') as HTMLButtonElement;
    this.segCount5.type = 'button';
    this.segCount10 = el('button', 'nb-segment-btn', '1–10') as HTMLButtonElement;
    this.segCount10.type = 'button';
    this.segCount20 = el('button', 'nb-segment-btn', '1–20') as HTMLButtonElement;
    this.segCount20.type = 'button';
    this.listen(this.segCount5, 'click', () =>
      this.patchSetting({ maxCountTarget: 5 })
    );
    this.listen(this.segCount10, 'click', () =>
      this.patchSetting({ maxCountTarget: 10 })
    );
    this.listen(this.segCount20, 'click', () =>
      this.patchSetting({ maxCountTarget: 20 })
    );
    segGroup.append(this.segCount5, this.segCount10, this.segCount20);
    goalRow.append(goalLabels, segGroup);
    mathPanel.appendChild(goalRow);

    const archRow = el('div', 'nb-setting-row nb-setting-row--stacked');
    const archLabels = el('div', 'nb-setting-label-wrap');
    archLabels.append(
      el('span', 'nb-setting-label', 'Counting Arches'),
      el('span', 'nb-setting-hint', 'Choose if numbered arches appear or change your car')
    );
    const archSegGroup = el('div', 'nb-segment-group nb-segment-group--4');
    const archOptions: Array<{ value: CountArchBehavior; label: string }> = [
      { value: 'off', label: 'Off' },
      { value: 'keep', label: 'Keep Car' },
      { value: 'step-up', label: 'Grow Only' },
      { value: 'transform', label: 'All Change' },
    ];
    for (const opt of archOptions) {
      const btn = el('button', 'nb-segment-btn', opt.label) as HTMLButtonElement;
      btn.type = 'button';
      this.listen(btn, 'click', () =>
        this.patchSetting({ countArchBehavior: opt.value })
      );
      this.segArchButtons.set(opt.value, btn);
      archSegGroup.appendChild(btn);
    }
    archRow.append(archLabels, archSegGroup);
    mathPanel.appendChild(archRow);

    const raceOpsRow = el('div', 'nb-setting-row nb-setting-row--stacked');
    const raceOpsLabels = el('div', 'nb-setting-label-wrap');
    raceOpsLabels.append(
      el('span', 'nb-setting-label', 'Race Mode Math Ops'),
      el('span', 'nb-setting-hint', 'Choose operations used on Rally Math gates')
    );
    const raceOpsSegGroup = el('div', 'nb-segment-group nb-segment-group--2');
    const raceOpsSettingOptions: Array<{ value: RaceMathOpsSetting; label: string }> = [
      { value: 'add-sub', label: '+ & − Only' },
      { value: 'all-ops', label: '+ − × ÷ Mixed' },
    ];
    for (const opt of raceOpsSettingOptions) {
      const btn = el('button', 'nb-segment-btn', opt.label) as HTMLButtonElement;
      btn.type = 'button';
      this.listen(btn, 'click', () =>
        this.patchSetting({ raceMathOps: opt.value })
      );
      this.segRaceOpsButtons.set(opt.value, btn);
      raceOpsSegGroup.appendChild(btn);
    }
    raceOpsRow.append(raceOpsLabels, raceOpsSegGroup);
    mathPanel.appendChild(raceOpsRow);

    const magnetRow = el('div', 'nb-setting-row nb-setting-row--stacked');
    const magnetHead = el('div', 'nb-setting-slider-head');
    const magnetLabels = el('div', 'nb-setting-label-wrap');
    const magnetLabel = el('span', 'nb-setting-label nb-setting-label--icon');
    magnetLabel.append(
      createMagnetSvg('nb-setting-inline-svg'),
      el('span', undefined, 'Number Magnetism')
    );
    magnetLabels.append(
      magnetLabel,
      el(
        'span',
        'nb-setting-hint',
        '0% = no magnetic pull (drive right to numbers); 100% = strong pull'
      )
    );
    this.magnetBadgeEl = el('span', 'nb-setting-value-pill', 'Medium (70%)');
    magnetHead.append(magnetLabels, this.magnetBadgeEl);

    this.magnetSlider = document.createElement('input');
    this.magnetSlider.type = 'range';
    this.magnetSlider.min = '0';
    this.magnetSlider.max = '100';
    this.magnetSlider.step = '5';
    this.magnetSlider.className = 'nb-setting-slider';
    this.magnetSlider.setAttribute('aria-label', 'Number Magnetism Strength');
    this.listen(this.magnetSlider, 'input', () => {
      const val = Math.max(0, Math.min(100, Math.round(Number(this.magnetSlider.value))));
      this.patchSetting({ numberMagnetStrength: val });
    });
    magnetRow.append(magnetHead, this.magnetSlider);
    mathPanel.appendChild(magnetRow);

    this.toggleSplitObstacles = this.addToggleRow(
      mathPanel,
      'Splitting Obstacles',
      'Hazard boulders that break blocks off (always on in Rebuild Rally)',
      () => this.patchSetting({ splitObstacles: !this.settings.splitObstacles })
    );

    const roamingRow = el('div', 'nb-setting-row nb-setting-row--stacked');
    const roamingHead = el('div', 'nb-setting-slider-head');
    const roamingLabels = el('div', 'nb-setting-label-wrap');
    roamingLabels.append(
      el('span', 'nb-setting-label', 'Roaming 1s on Road'),
      el(
        'span',
        'nb-setting-hint',
        'How many friendly roaming Numberblock 1s drive on the road'
      )
    );
    this.roamingOnesBadgeEl = el('span', 'nb-setting-value-pill', '3');
    roamingHead.append(roamingLabels, this.roamingOnesBadgeEl);

    this.roamingOnesSlider = document.createElement('input');
    this.roamingOnesSlider.type = 'range';
    this.roamingOnesSlider.min = '0';
    this.roamingOnesSlider.max = '8';
    this.roamingOnesSlider.step = '1';
    this.roamingOnesSlider.className = 'nb-setting-slider';
    this.roamingOnesSlider.setAttribute('aria-label', 'Roaming Numberblock 1s Count');
    this.listen(this.roamingOnesSlider, 'input', () => {
      const val = Math.max(0, Math.min(8, Math.round(Number(this.roamingOnesSlider.value))));
      this.patchSetting({ roamingOnesCount: val });
    });
    roamingRow.append(roamingHead, this.roamingOnesSlider);
    mathPanel.appendChild(roamingRow);

    const exploreRoamingRow = el('div', 'nb-setting-row nb-setting-row--stacked');
    const exploreRoamingHead = el('div', 'nb-setting-slider-head');
    const exploreRoamingLabels = el('div', 'nb-setting-label-wrap');
    exploreRoamingLabels.append(
      el('span', 'nb-setting-label', 'Wandering Numbers (Explore)'),
      el(
        'span',
        'nb-setting-hint',
        'How many friendly Numberblocks roam Numberland Island (0–20)'
      )
    );
    this.exploreRoamingBadgeEl = el('span', 'nb-setting-value-pill', '12');
    exploreRoamingHead.append(exploreRoamingLabels, this.exploreRoamingBadgeEl);

    this.exploreRoamingSlider = document.createElement('input');
    this.exploreRoamingSlider.type = 'range';
    this.exploreRoamingSlider.min = '0';
    this.exploreRoamingSlider.max = '20';
    this.exploreRoamingSlider.step = '1';
    this.exploreRoamingSlider.className = 'nb-setting-slider';
    this.exploreRoamingSlider.setAttribute(
      'aria-label',
      'Wandering Numbers in Explore'
    );
    this.listen(this.exploreRoamingSlider, 'input', () => {
      const val = Math.max(
        0,
        Math.min(20, Math.round(Number(this.exploreRoamingSlider.value)))
      );
      this.patchSetting({ exploreRoamingCount: val });
    });
    exploreRoamingRow.append(exploreRoamingHead, this.exploreRoamingSlider);
    mathPanel.appendChild(exploreRoamingRow);

    const exploreBumpRow = el('div', 'nb-setting-row nb-setting-row--stacked');
    const exploreBumpLabels = el('div', 'nb-setting-label-wrap');
    exploreBumpLabels.append(
      el('span', 'nb-setting-label', 'Explore Buddy Bumps'),
      el(
        'span',
        'nb-setting-hint',
        'What happens when you run into wandering numbers in Explore Island'
      )
    );
    const exploreBumpSeg = el('div', 'nb-segment-group nb-segment-group--4');
    const exploreBumpOptions: Array<{
      value: ExploreBuddyCollisionMode;
      label: string;
    }> = [
      { value: 'combine', label: 'Combine (+)' },
      { value: 'ask', label: 'Ask [E]' },
      { value: 'bounce', label: 'Bounce' },
      { value: 'wave', label: 'Wave Only' },
    ];
    for (const opt of exploreBumpOptions) {
      const btn = el('button', 'nb-segment-btn', opt.label) as HTMLButtonElement;
      btn.type = 'button';
      this.listen(btn, 'click', () =>
        this.patchSetting({ exploreBuddyCollision: opt.value })
      );
      this.segExploreBuddyButtons.set(opt.value, btn);
      exploreBumpSeg.appendChild(btn);
    }
    exploreBumpRow.append(exploreBumpLabels, exploreBumpSeg);
    mathPanel.appendChild(exploreBumpRow);

    this.togglePitStop = this.addToggleRow(
      mathPanel,
      'Pit-Stop Math Quizzes',
      'Fun counting stops mid-race',
      () => this.patchSetting({ pitStopQuizzes: !this.settings.pitStopQuizzes })
    );

    this.toggleDriveThroughQuizzes = this.addToggleRow(
      mathPanel,
      'Drive-Through Race Quizzes',
      'Answer on glowing road gates instead of full-screen modal stops',
      () =>
        this.patchSetting({
          driveThroughQuizzes: !(this.settings.driveThroughQuizzes !== false),
        })
    );

    // -----------------------------------------------------------------------
    // TAB 3: TRACK & WORLD
    // -----------------------------------------------------------------------
    const courseRow = el('div', 'nb-setting-row nb-setting-row--stacked');
    const courseLabels = el('div', 'nb-setting-label-wrap');
    courseLabels.append(
      el('span', 'nb-setting-label', 'Course Track'),
      el(
        'span',
        'nb-setting-hint',
        'Mount Numberland, Switchback GP, or Sky Coaster Hills'
      )
    );
    const courseSegGroup = el('div', 'nb-segment-group nb-segment-group--3');
    const courseSettingOptions: Array<{ value: CourseLayoutSetting; label: string }> = [
      { value: 'classic', label: 'Classic' },
      { value: 'grand-prix', label: 'Grand Prix' },
      { value: 'coaster', label: 'Coaster' },
    ];
    for (const opt of courseSettingOptions) {
      const btn = el('button', 'nb-segment-btn', opt.label) as HTMLButtonElement;
      btn.type = 'button';
      this.listen(btn, 'click', () =>
        this.patchSetting({ courseLayout: opt.value })
      );
      this.segCourseButtons.set(opt.value, btn);
      courseSegGroup.appendChild(btn);
    }
    courseRow.append(courseLabels, courseSegGroup);
    worldPanel.appendChild(courseRow);

    const atmosphereRow = el('div', 'nb-setting-row nb-setting-row--stacked');
    const atmosphereLabels = el('div', 'nb-setting-label-wrap');
    atmosphereLabels.append(
      el('span', 'nb-setting-label', 'Atmosphere Theme'),
      el('span', 'nb-setting-hint', 'Morning sun, golden Sunset, or Starlight GP')
    );
    const atmosphereSegGroup = el('div', 'nb-segment-group nb-segment-group--3');
    const atmosphereOptions: Array<{ value: AtmosphereTheme; label: string }> = [
      { value: 'morning', label: 'Morning' },
      { value: 'sunset', label: 'Sunset' },
      { value: 'starlight', label: 'Starlight' },
    ];
    for (const opt of atmosphereOptions) {
      const btn = el('button', 'nb-segment-btn', opt.label) as HTMLButtonElement;
      btn.type = 'button';
      this.listen(btn, 'click', () =>
        this.patchSetting({ atmosphereTheme: opt.value })
      );
      this.segAtmosphereButtons.set(opt.value, btn);
      atmosphereSegGroup.appendChild(btn);
    }
    atmosphereRow.append(atmosphereLabels, atmosphereSegGroup);
    worldPanel.appendChild(atmosphereRow);

    const weatherRow = el('div', 'nb-setting-row nb-setting-row--stacked');
    const weatherLabels = el('div', 'nb-setting-label-wrap');
    weatherLabels.append(
      el('span', 'nb-setting-label', 'Track Weather'),
      el('span', 'nb-setting-hint', 'Clear sunshine or wet sunshower road spray')
    );
    const weatherSegGroup = el('div', 'nb-segment-group nb-segment-group--2');
    const weatherOptions: Array<{ value: WeatherSetting; label: string }> = [
      { value: 'clear', label: 'Clear Sky' },
      { value: 'sunshower', label: 'Sunshower Wet Road' },
    ];
    for (const opt of weatherOptions) {
      const btn = el('button', 'nb-segment-btn', opt.label) as HTMLButtonElement;
      btn.type = 'button';
      this.listen(btn, 'click', () =>
        this.patchSetting({ weather: opt.value })
      );
      this.segWeatherButtons.set(opt.value, btn);
      weatherSegGroup.appendChild(btn);
    }
    weatherRow.append(weatherLabels, weatherSegGroup);
    worldPanel.appendChild(weatherRow);

    // -----------------------------------------------------------------------
    // TAB 4: SOUND & VOICES
    // -----------------------------------------------------------------------
    const soundCheckCard = el('div', 'nb-setting-row nb-setting-row--stacked nb-sound-test-card');
    const soundCheckHead = el('div', 'nb-sound-test-head');
    const soundCheckLabels = el('div', 'nb-setting-label-wrap');
    soundCheckLabels.append(
      el('span', 'nb-setting-label', 'Sound Check'),
      el('span', 'nb-setting-hint', 'Unlock browser audio & verify speakers')
    );
    this.soundStatusPillEl = el('span', 'nb-sound-status-pill is-ok', 'Sound Ready');
    soundCheckHead.append(soundCheckLabels, this.soundStatusPillEl);

    const testSoundBtn = el(
      'button',
      'nb-btn nb-btn--sun nb-sound-test-btn',
      '🔊 Test Sound'
    ) as HTMLButtonElement;
    testSoundBtn.type = 'button';
    this.listen(testSoundBtn, 'click', () => {
      this.handlers.onUnlockAudio?.();
      this.handlers.onTestSound?.();
    });
    soundCheckCard.append(soundCheckHead, testSoundBtn);
    soundPanel.appendChild(soundCheckCard);

    this.toggleMusic = this.addToggleRow(
      soundPanel,
      'Music',
      'Cheerful rally background tune',
      () => this.patchSetting({ musicEnabled: !this.settings.musicEnabled })
    );
    this.toggleSfx = this.addToggleRow(
      soundPanel,
      'Sound Effects',
      'Boings, chimes & kart zoom',
      () => this.patchSetting({ sfxEnabled: !this.settings.sfxEnabled })
    );
    this.toggleVoice = this.addToggleRow(
      soundPanel,
      'Spoken Voice',
      'Major Three & number counting',
      () => this.patchSetting({ voiceEnabled: !this.settings.voiceEnabled })
    );
    this.toggleFamilyVoice = this.addToggleRow(
      soundPanel,
      'Use Family Voice Pack',
      'Play recorded family voices first',
      () =>
        this.patchSetting({ useFamilyVoice: !this.settings.useFamilyVoice })
    );
    soundPanel.appendChild(this.buildFamilyVoiceStudio());

    // -----------------------------------------------------------------------
    // TAB 5: CONTROLS & DISPLAY
    // -----------------------------------------------------------------------
    const gpCard = el('div', 'nb-setting-row nb-setting-row--stacked nb-gamepad-card');
    const gpHead = el('div', 'nb-gamepad-card-head');
    const gpLabels = el('div', 'nb-setting-label-wrap');
    gpLabels.append(
      el('span', 'nb-setting-label', 'Game Controller (Stadia / Xbox / PS)'),
      el(
        'span',
        'nb-setting-hint',
        'Plug in USB-C or pair Bluetooth, then press any button to wake!'
      )
    );
    this.gamepadStatusBadgeEl = el('span', 'nb-gamepad-status-pill', 'Waiting...');
    gpHead.append(gpLabels, this.gamepadStatusBadgeEl);

    this.gamepadLiveReadoutEl = el(
      'div',
      'nb-gamepad-readout',
      'Menu: Stick/D-Pad Move • A Play • Y Garage • L1/R1 Tabs/Track • B Back'
    );

    this.gamepadWebHidBtn = el(
      'button',
      'nb-btn nb-btn--sun nb-gamepad-hid-btn',
      'Connect Stadia Controller (USB / WebHID)'
    ) as HTMLButtonElement;
    this.gamepadWebHidBtn.type = 'button';
    this.gamepadWebHidNoteEl = el('div', 'nb-gamepad-hid-note');
    this.listen(this.gamepadWebHidBtn, 'click', () => {
      const fn = this.connectStadiaHidHandler ?? this.handlers.onConnectStadiaHid;
      if (!fn) return;
      this.gamepadWebHidBtn.disabled = true;
      this.gamepadWebHidNoteEl.textContent = 'Select Google Stadia Controller in the browser prompt...';
      void fn()
        .then((res) => {
          this.gamepadWebHidNoteEl.textContent = res.message;
          this.gamepadWebHidNoteEl.classList.toggle('is-ok', res.ok);
        })
        .catch(() => {
          this.gamepadWebHidNoteEl.textContent = 'Could not link Stadia Controller.';
          this.gamepadWebHidNoteEl.classList.remove('is-ok');
        })
        .finally(() => {
          this.gamepadWebHidBtn.disabled = false;
        });
    });

    gpCard.append(
      gpHead,
      this.gamepadLiveReadoutEl,
      this.gamepadWebHidBtn,
      this.gamepadWebHidNoteEl
    );
    controlsPanel.appendChild(gpCard);

    // Graphics Quality: Balanced | High | Ultra (Exposed on both Web & Desktop!)
    const qualityRow = el('div', 'nb-setting-row nb-setting-row--stacked');
    const qualityLabels = el('div', 'nb-setting-label-wrap');
    qualityLabels.append(
      el('span', 'nb-setting-label', 'Graphics Quality'),
      el('span', 'nb-setting-hint', 'Balanced = fastest 60fps; High = crisp bloom; Ultra = max FX')
    );
    const qualitySegGroup = el('div', 'nb-segment-group nb-segment-group--3');
    const qualityOptions: Array<{ value: DesktopQualityTier; label: string }> = [
      { value: 'balanced', label: 'Balanced' },
      { value: 'high', label: 'High' },
      { value: 'ultra', label: 'Ultra' },
    ];
    for (const opt of qualityOptions) {
      const btn = el('button', 'nb-segment-btn', opt.label) as HTMLButtonElement;
      btn.type = 'button';
      this.listen(btn, 'click', () =>
        this.patchSetting({ desktopQuality: opt.value })
      );
      this.segQualityButtons.set(opt.value, btn);
      qualitySegGroup.appendChild(btn);
    }
    qualityRow.append(qualityLabels, qualitySegGroup);
    controlsPanel.appendChild(qualityRow);

    this.toggleCalmCamera = this.addToggleRow(
      controlsPanel,
      'Calm Camera / Reduced Motion',
      'Reduces camera shake, speed-line jitter & pulsing animations',
      () =>
        this.patchSetting({
          calmCamera: !Boolean(this.settings.calmCamera),
        })
    );

    this.toggleLeftHandedTouch = this.addToggleRow(
      controlsPanel,
      'Left-Handed Touch Controls',
      'Mirrors steering & Jump / Drift buttons on touchscreens',
      () =>
        this.patchSetting({
          leftHandedTouch: !Boolean(this.settings.leftHandedTouch),
        })
    );

    if (IS_DESKTOP_EDITION) {
      this.toggleDesktopTouchControls = this.addToggleRow(
        controlsPanel,
        'Show Touch Controls',
        'Show on-screen steering & jump buttons on desktop',
        () =>
          this.patchSetting({
            showTouchControlsOnDesktop: !this.settings.showTouchControlsOnDesktop,
          })
      );
    }

    if (!IS_ELECTRON_APP) {
      const downloadRow = el('div', 'nb-setting-row nb-setting-row--stacked');
      const dlLabels = el('div', 'nb-setting-label-wrap');
      dlLabels.append(
        el('span', 'nb-setting-label', 'Offline Desktop App'),
        el(
          'span',
          'nb-setting-hint',
          'Play offline with Desktop Ultra FX, Photo Studio & Gamepad rumble'
        )
      );
      const dlLink = el(
        'a',
        'nb-btn nb-btn--green nb-download-desktop-btn'
      ) as HTMLAnchorElement;
      dlLink.href = DESKTOP_RELEASES_URL;
      dlLink.target = '_blank';
      dlLink.rel = 'noopener noreferrer';
      dlLink.append(
        createDownloadIcon('nb-download-desktop-icon'),
        el('span', undefined, 'Download Desktop Ultra App')
      );
      downloadRow.append(dlLabels, dlLink);
      controlsPanel.appendChild(downloadRow);
    }

    // -----------------------------------------------------------------------
    // TAB 6: MATH & ISLAND PROGRESS + MULTI-CHILD PROFILES
    // -----------------------------------------------------------------------
    progressPanel.appendChild(this.buildProfileSwitcherCard());

    const summaryGrid = el('div', 'nb-progress-summary-grid');
    const makeSummaryStat = (
      label: string,
      modifier: string,
      initialVal: string
    ): HTMLElement => {
      const card = el('div', `nb-progress-stat-card ${modifier}`);
      const valEl = el('div', 'nb-progress-stat-val', initialVal);
      const lblEl = el('div', 'nb-progress-stat-lbl', label);
      card.append(valEl, lblEl);
      summaryGrid.appendChild(card);
      return valEl;
    };

    this.progressSummarySolvedEl = makeSummaryStat('Total Solved', 'is-solved', '0');
    this.progressSummaryStarsEl = makeSummaryStat('Island Stars', 'is-stars', '0');
    this.progressSummaryQuestsEl = makeSummaryStat('Quests Done', 'is-quests', '0');
    this.progressSummaryPadsEl = makeSummaryStat('Weight Pads Unlocked', 'is-pads', '0 / 4');
    progressPanel.appendChild(summaryGrid);

    // Recommended Education Level Card + Quick Apply
    const recCard = el('div', 'nb-setting-row nb-progress-rec-card');
    const recLabels = el('div', 'nb-setting-label-wrap');
    const recTitle = el('span', 'nb-setting-label', 'Recommended Level');
    this.progressRecValueEl = el(
      'span',
      'nb-setting-hint nb-progress-rec-val',
      'Builder (Ages 4–6)'
    );
    recLabels.append(recTitle, this.progressRecValueEl);

    this.progressRecApplyBtn = el(
      'button',
      'nb-btn nb-btn--sun nb-progress-apply-btn',
      'Apply Level'
    ) as HTMLButtonElement;
    this.progressRecApplyBtn.type = 'button';
    this.listen(this.progressRecApplyBtn, 'click', () => {
      const targetLevel = this.progressRecommendedLevel;
      this.patchSetting({ educationLevel: targetLevel });
      if (this.selectedMode === 'explore') {
        this.handlers.onExploreSetEducationLevel?.(targetLevel);
      }
      this.refreshProgressPanel();
    });
    recCard.append(recLabels, this.progressRecApplyBtn);
    progressPanel.appendChild(recCard);

    // 8 Math Skill Mastery Bars
    const skillsSection = el('div', 'nb-progress-skills-section');
    skillsSection.appendChild(
      el('div', 'nb-progress-section-title', 'Skill Mastery Tracker')
    );
    const skillsList = el('div', 'nb-progress-skills-list');

    for (const skillKey of MATH_SKILL_ORDER) {
      const meta = MATH_SKILL_META[skillKey];
      const card = el('div', 'nb-progress-skill-card');
      card.dataset.skill = skillKey;

      const topLine = el('div', 'nb-progress-skill-head');
      const nameWrap = el('div', 'nb-progress-skill-title-wrap');
      const nameEl = el('span', 'nb-progress-skill-name', meta.label);
      const agePill = el('span', 'nb-progress-age-pill', meta.ageBand);
      nameWrap.append(nameEl, agePill);

      const pctEl = el('span', 'nb-progress-pct-pill', '0%');
      topLine.append(nameWrap, pctEl);

      const track = el('div', 'nb-progress-bar-track');
      const fillEl = el('div', 'nb-progress-bar-fill');
      fillEl.style.width = '0%';
      fillEl.style.backgroundColor = meta.color;
      track.appendChild(fillEl);

      const footLine = el('div', 'nb-progress-skill-foot');
      const metaEl = el('span', 'nb-progress-attempts', '0 / 0 correct');
      const reviewBadgeEl = el('span', 'nb-progress-review-pill', 'Review Due');
      reviewBadgeEl.hidden = true;
      const streakEl = el('span', 'nb-progress-streak', 'Streak 0');
      footLine.append(metaEl, reviewBadgeEl, streakEl);

      card.append(topLine, track, footLine);
      skillsList.appendChild(card);
      this.progressSkillRows.set(skillKey, {
        pctEl,
        fillEl,
        metaEl,
        streakEl,
        reviewBadgeEl,
      });
    }
    skillsSection.appendChild(skillsList);
    progressPanel.appendChild(skillsSection);

    // Split Reset Actions (B19): Separate "Reset Island World" vs. "Reset Math Mastery"
    const resetCard = el('div', 'nb-setting-row nb-setting-row--stacked nb-progress-reset-card');
    const resetHead = el('div', 'nb-setting-label-wrap');
    resetHead.append(
      el('span', 'nb-setting-label', 'Reset Island World'),
      el(
        'span',
        'nb-setting-hint',
        'Resets ONLY Island stars, quests, chests & weight pads — keeps math mastery safe!'
      )
    );

    this.progressResetBtn = el(
      'button',
      'nb-btn nb-btn--orange nb-progress-reset-btn',
      'Reset Island World'
    ) as HTMLButtonElement;
    this.progressResetBtn.type = 'button';
    this.listen(this.progressResetBtn, 'click', () => {
      this.progressResetStatusEl.hidden = true;
      this.setProgressResetConfirmOpen(true);
    });

    this.progressResetConfirmWrap = el('div', 'nb-progress-reset-confirm');
    this.progressResetConfirmWrap.hidden = true;
    const confirmText = el(
      'span',
      'nb-progress-reset-warn',
      'Reset Explore Island progress? Math mastery will NOT be erased.'
    );
    const confirmBtns = el('div', 'nb-progress-reset-actions');

    this.progressResetYesBtn = el(
      'button',
      'nb-btn nb-btn--orange nb-progress-reset-yes',
      'Confirm Reset Island'
    ) as HTMLButtonElement;
    this.progressResetYesBtn.type = 'button';
    this.listen(this.progressResetYesBtn, 'click', () => {
      if (this.handlers.onResetIslandProgress) {
        this.handlers.onResetIslandProgress();
      } else {
        mathProgressStore.resetIslandProgress();
      }
      this.setProgressResetConfirmOpen(false);
      this.progressResetStatusEl.textContent =
        'Island world reset! Math mastery kept safe.';
      this.progressResetStatusEl.hidden = false;
      this.showNotice('Island world reset! Math mastery kept safe.', 'info');
      this.refreshProgressPanel();
    });

    this.progressResetCancelBtn = el(
      'button',
      'nb-btn nb-btn--white nb-progress-reset-cancel',
      'Cancel'
    ) as HTMLButtonElement;
    this.progressResetCancelBtn.type = 'button';
    this.listen(this.progressResetCancelBtn, 'click', () => {
      this.setProgressResetConfirmOpen(false);
    });

    confirmBtns.append(this.progressResetYesBtn, this.progressResetCancelBtn);
    this.progressResetConfirmWrap.append(confirmText, confirmBtns);

    this.progressResetStatusEl = el('div', 'nb-progress-reset-status', '');
    this.progressResetStatusEl.hidden = true;

    resetCard.append(
      resetHead,
      this.progressResetBtn,
      this.progressResetConfirmWrap,
      this.progressResetStatusEl
    );
    progressPanel.appendChild(resetCard);

    // Separate Card 2: Reset Math Mastery (B19)
    const masteryResetCard = el(
      'div',
      'nb-setting-row nb-setting-row--stacked nb-progress-reset-card nb-mastery-reset-card'
    );
    const masteryResetHead = el('div', 'nb-setting-label-wrap');
    masteryResetHead.append(
      el('span', 'nb-setting-label', 'Reset Math Mastery'),
      el(
        'span',
        'nb-setting-hint',
        'Resets ONLY skill mastery bars & attempts — keeps Island stars & unlocked realms!'
      )
    );

    this.masteryResetBtn = el(
      'button',
      'nb-btn nb-btn--white nb-progress-reset-btn nb-mastery-reset-btn',
      'Reset Math Mastery'
    ) as HTMLButtonElement;
    this.masteryResetBtn.type = 'button';
    this.listen(this.masteryResetBtn, 'click', () => {
      this.masteryResetStatusEl.hidden = true;
      this.setMasteryResetConfirmOpen(true);
    });

    this.masteryResetConfirmWrap = el('div', 'nb-progress-reset-confirm');
    this.masteryResetConfirmWrap.hidden = true;
    const masteryConfirmText = el(
      'span',
      'nb-progress-reset-warn',
      'Reset math skill mastery for this child? Island progress will stay intact.'
    );
    const masteryConfirmBtns = el('div', 'nb-progress-reset-actions');

    this.masteryResetYesBtn = el(
      'button',
      'nb-btn nb-btn--orange nb-progress-reset-yes',
      'Confirm Reset Mastery'
    ) as HTMLButtonElement;
    this.masteryResetYesBtn.type = 'button';
    this.listen(this.masteryResetYesBtn, 'click', () => {
      if (this.handlers.onResetMasteryProgress) {
        this.handlers.onResetMasteryProgress();
      } else {
        mathProgressStore.resetMasteryProgress();
      }
      this.setMasteryResetConfirmOpen(false);
      this.masteryResetStatusEl.textContent =
        'Math mastery reset! Island world kept safe.';
      this.masteryResetStatusEl.hidden = false;
      this.showNotice('Math mastery reset! Island world kept safe.', 'info');
      this.refreshProgressPanel();
    });

    this.masteryResetCancelBtn = el(
      'button',
      'nb-btn nb-btn--white nb-progress-reset-cancel',
      'Cancel'
    ) as HTMLButtonElement;
    this.masteryResetCancelBtn.type = 'button';
    this.listen(this.masteryResetCancelBtn, 'click', () => {
      this.setMasteryResetConfirmOpen(false);
    });

    masteryConfirmBtns.append(this.masteryResetYesBtn, this.masteryResetCancelBtn);
    this.masteryResetConfirmWrap.append(masteryConfirmText, masteryConfirmBtns);

    this.masteryResetStatusEl = el('div', 'nb-progress-reset-status', '');
    this.masteryResetStatusEl.hidden = true;

    masteryResetCard.append(
      masteryResetHead,
      this.masteryResetBtn,
      this.masteryResetConfirmWrap,
      this.masteryResetStatusEl
    );
    progressPanel.appendChild(masteryResetCard);

    this.setSettingsTab(this.activeSettingsTab);
    this.refreshSoundStatusUi();
    this.refreshProfilesPanel();
    this.refreshProgressPanel();

    this.settingsBackdrop.appendChild(drawer);
    return this.settingsBackdrop;
  }

  private buildProfileSwitcherCard(): HTMLElement {
    const card = el(
      'div',
      'nb-setting-row nb-setting-row--stacked profile-switcher nb-profile-switcher'
    );

    const head = el('div', 'nb-setting-label-wrap');
    head.append(
      el('span', 'nb-setting-label', 'Child Profiles (Up to 4)'),
      el(
        'span',
        'nb-setting-hint',
        'Each child gets their own math mastery, island world & age-band HUD'
      )
    );

    this.profileListEl = el('div', 'nb-profile-cards');
    // Delegated click handler on profile list (zero detached listeners!)
    this.listen(this.profileListEl, 'click', (e) => {
      const target = e.target as HTMLElement | null;
      const delBtn = target?.closest<HTMLButtonElement>('button[data-profile-delete]');
      if (delBtn && this.profileListEl.contains(delBtn)) {
        const delId = delBtn.dataset.profileDelete;
        if (delId && mathProgressStore.deleteProfile(delId)) {
          const nextActive = mathProgressStore.getActiveProfile();
          this.applyActiveChildProfile(nextActive, true);
          this.showNotice(`Profile removed. Active: ${nextActive.name}`, 'info');
        }
        return;
      }

      const pickBtn = target?.closest<HTMLButtonElement>('button[data-profile-id]');
      if (pickBtn && this.profileListEl.contains(pickBtn)) {
        const id = pickBtn.dataset.profileId;
        if (id && mathProgressStore.switchProfile(id)) {
          const switched = mathProgressStore.getActiveProfile();
          this.applyActiveChildProfile(switched, true);
          this.showNotice(`Switched to ${switched.name}!`, 'success');
        }
      }
    });

    // Add Child Profile Form (visible when < MAX_CHILD_PROFILES)
    this.profileCreateWrapEl = el('div', 'nb-profile-create-form');
    const createHead = el('div', 'nb-profile-create-title', '+ Add Child Profile');

    const nameLabel = el('label', 'nb-profile-field-label', 'Child Name');
    nameLabel.htmlFor = 'nb-profile-name-input';
    this.profileNameInputEl = document.createElement('input');
    this.profileNameInputEl.id = 'nb-profile-name-input';
    this.profileNameInputEl.type = 'text';
    this.profileNameInputEl.maxLength = 24;
    this.profileNameInputEl.placeholder = 'e.g. Maya or Leo';
    this.profileNameInputEl.className = 'nb-profile-name-input';
    this.profileNameInputEl.autocomplete = 'off';

    const avatarRow = el('div', 'nb-profile-avatar-row');
    const avatarLabel = el('span', 'nb-profile-field-label', 'Avatar Numberblock');
    const avatarStepper = el('div', 'nb-profile-avatar-stepper');

    const prevAvatarBtn = el('button', 'nb-btn nb-btn--white nb-profile-step-btn', '−') as HTMLButtonElement;
    prevAvatarBtn.type = 'button';
    prevAvatarBtn.setAttribute('aria-label', 'Previous Numberblock Avatar');
    this.profileAvatarPreviewEl = el('span', 'nb-profile-avatar-chip', '1');
    const nextAvatarBtn = el('button', 'nb-btn nb-btn--white nb-profile-step-btn', '+') as HTMLButtonElement;
    nextAvatarBtn.type = 'button';
    nextAvatarBtn.setAttribute('aria-label', 'Next Numberblock Avatar');

    const syncNewAvatarChip = (): void => {
      const spec = getNumberblockSpecSafe(this.profileNewAvatar);
      this.profileAvatarPreviewEl.textContent = `${this.profileNewAvatar} ${spec.name}`;
      applyNumberblockBadgeStyle(this.profileAvatarPreviewEl, this.profileNewAvatar);
    };
    this.listen(prevAvatarBtn, 'click', () => {
      this.profileNewAvatar = (((this.profileNewAvatar - 2 + 20) % 20) + 1) as NumberblockId;
      syncNewAvatarChip();
    });
    this.listen(nextAvatarBtn, 'click', () => {
      this.profileNewAvatar = ((this.profileNewAvatar % 20) + 1) as NumberblockId;
      syncNewAvatarChip();
    });
    syncNewAvatarChip();
    avatarStepper.append(prevAvatarBtn, this.profileAvatarPreviewEl, nextAvatarBtn);
    avatarRow.append(avatarLabel, avatarStepper);

    const bandSeg = el('div', 'nb-segment-group nb-segment-group--2');
    const bandOpts: Array<{ value: AgeBand; label: string }> = [
      { value: 'toddler', label: 'Ages 2–4' },
      { value: 'kid', label: 'Ages 4–6' },
    ];
    for (const opt of bandOpts) {
      const bBtn = el('button', 'nb-segment-btn', opt.label) as HTMLButtonElement;
      bBtn.type = 'button';
      this.listen(bBtn, 'click', () => {
        this.profileNewAgeBand = opt.value;
        for (const [val, node] of this.profileAgeBandBtns.entries()) {
          node.classList.toggle('is-active', val === opt.value);
          node.setAttribute('aria-pressed', String(val === opt.value));
        }
      });
      this.profileAgeBandBtns.set(opt.value, bBtn);
      bandSeg.appendChild(bBtn);
    }
    this.profileAgeBandBtns.get('kid')?.classList.add('is-active');
    this.profileAgeBandBtns.get('kid')?.setAttribute('aria-pressed', 'true');

    const createBtn = el(
      'button',
      'nb-btn nb-btn--green nb-profile-create-btn',
      'Add Child Profile'
    ) as HTMLButtonElement;
    createBtn.type = 'button';
    this.listen(createBtn, 'click', () => {
      const rawName = this.profileNameInputEl.value.trim();
      const created = mathProgressStore.createProfile(
        rawName || `Player ${mathProgressStore.getProfiles().length + 1}`,
        this.profileNewAvatar,
        this.profileNewAgeBand
      );
      if (!created) {
        this.showNotice(`Up to ${MAX_CHILD_PROFILES} child profiles are supported.`, 'warn');
        return;
      }
      this.profileNameInputEl.value = '';
      mathProgressStore.switchProfile(created.id);
      this.applyActiveChildProfile(created, true);
      this.showNotice(`Welcome, ${created.name}!`, 'success');
    });

    this.profileCreateWrapEl.append(
      createHead,
      nameLabel,
      this.profileNameInputEl,
      avatarRow,
      bandSeg,
      createBtn
    );

    card.append(head, this.profileListEl, this.profileCreateWrapEl);
    return card;
  }

  private applyActiveChildProfile(profile: ChildProfile, notifySettings: boolean): void {
    this.refreshProfilesPanel();
    this.refreshProgressPanel();
    if (notifySettings && this.settings.ageBand !== profile.ageBand) {
      this.patchSetting({ ageBand: profile.ageBand });
    } else {
      document.body.classList.toggle('hud-age-toddler', profile.ageBand === 'toddler');
      this.exploreUi?.setAgeBand(profile.ageBand);
    }
    this.handlers.onChildProfileChange?.(profile);
  }

  public refreshProfilesPanel(): void {
    if (!this.profileListEl) return;
    const profiles = mathProgressStore.getProfiles();
    const active = mathProgressStore.getActiveProfile();

    if (this.profileActiveHeaderBadge) {
      this.profileActiveHeaderBadge.textContent = `#${active.avatarNumber} ${active.name}`;
      applyNumberblockBadgeStyle(this.profileActiveHeaderBadge, active.avatarNumber);
    }

    this.profileListEl.replaceChildren();
    for (const p of profiles) {
      const isActive = p.id === active.id;
      const itemWrap = el(
        'div',
        `nb-profile-card-wrap${isActive ? ' is-active' : ''}`
      );

      const btn = el(
        'button',
        `nb-profile-card${isActive ? ' is-active' : ''}`
      ) as HTMLButtonElement;
      btn.type = 'button';
      btn.dataset.profileId = p.id;
      btn.setAttribute('aria-pressed', String(isActive));

      const avatar = el('span', 'nb-profile-card-avatar', String(p.avatarNumber));
      applyNumberblockBadgeStyle(avatar, p.avatarNumber);

      const meta = el('span', 'nb-profile-card-meta');
      const nameEl = el('span', 'nb-profile-card-name', p.name);
      const subEl = el(
        'span',
        'nb-profile-card-band',
        p.ageBand === 'toddler' ? 'Ages 2–4' : 'Ages 4–6'
      );
      meta.append(nameEl, subEl);

      btn.append(avatar, meta);
      if (isActive) {
        btn.appendChild(el('span', 'nb-profile-active-check', '✓'));
      }
      itemWrap.appendChild(btn);

      if (profiles.length > 1) {
        const delBtn = el('button', 'nb-profile-del-btn', '✕') as HTMLButtonElement;
        delBtn.type = 'button';
        delBtn.dataset.profileDelete = p.id;
        delBtn.setAttribute('aria-label', `Delete profile ${p.name}`);
        itemWrap.appendChild(delBtn);
      }

      this.profileListEl.appendChild(itemWrap);
    }

    if (this.profileCreateWrapEl) {
      this.profileCreateWrapEl.hidden = profiles.length >= MAX_CHILD_PROFILES;
    }
  }

  private buildFamilyVoiceStudio(): HTMLElement {
    const container = el('div', 'nb-voice-studio');
    this.voiceStudioContainer = container;

    const headerBtn = el(
      'button',
      'nb-voice-studio-toggle'
    ) as HTMLButtonElement;
    headerBtn.type = 'button';
    headerBtn.setAttribute('aria-expanded', 'false');

    const titleWrap = el('div', 'nb-voice-studio-title-wrap');
    const title = el('span', 'nb-setting-label nb-setting-label--icon');
    title.append(
      el('span', undefined, 'Family Voice Studio'),
      createMicSvg('nb-setting-inline-svg')
    );
    const hint = el(
      'span',
      'nb-setting-hint',
      'Record Mum, Dad, or sibling voices!'
    );
    titleWrap.append(title, hint);

    const rightMeta = el('div', 'nb-voice-studio-meta');
    this.voiceStudioCountBadge = el(
      'span',
      'nb-voice-count-badge',
      `0 / ${FAMILY_VOICE_SLOTS.length} recorded`
    );
    const chevron = el('span', 'nb-voice-chevron', '▾');
    rightMeta.append(this.voiceStudioCountBadge, chevron);

    headerBtn.append(titleWrap, rightMeta);
    this.voiceStudioToggleBtn = headerBtn;

    this.listen(headerBtn, 'click', () => {
      this.voiceStudioExpanded = !this.voiceStudioExpanded;
      container.classList.toggle('is-expanded', this.voiceStudioExpanded);
      headerBtn.setAttribute('aria-expanded', String(this.voiceStudioExpanded));
      if (this.voiceStudioExpanded) {
        void this.refreshFamilyVoices();
      }
    });

    const body = el('div', 'nb-voice-studio-body');
    this.voiceStudioStatusEl = el('div', 'nb-voice-studio-status');
    if (!FamilyVoiceStore.isRecordingSupported()) {
      this.setVoiceStudioStatus(
        'Microphone recording is not supported in this browser. Saved clips still play if present!',
        'warn'
      );
    } else {
      this.setVoiceStudioStatus(
        'Tap Record, speak clearly for up to 3.5s, then tap Stop!',
        'info'
      );
    }

    const grid = el('div', 'nb-voice-studio-grid');
    for (const slot of FAMILY_VOICE_SLOTS) {
      const row = el('div', 'nb-voice-slot');

      const chip = el('span', 'nb-voice-slot-chip', slot.label);
      if (slot.id === 'num_7') {
        chip.style.background =
          'linear-gradient(135deg, #E53935, #FDD835, #29B6F6, #AB47BC)';
      } else if (slot.id === 'num_10') {
        chip.style.background = '#ffffff';
        chip.style.color = '#E53935';
        chip.style.borderColor = '#E53935';
      } else {
        chip.style.background = slot.accentColor;
        chip.style.color = getReadableBadgeTextColor(slot.accentColor);
      }

      const prompt = el('span', 'nb-voice-slot-prompt', slot.promptText);

      const actions = el('div', 'nb-voice-slot-actions');

      const recBtn = el(
        'button',
        'nb-voice-btn nb-voice-btn--record',
        'Rec'
      ) as HTMLButtonElement;
      recBtn.type = 'button';
      recBtn.setAttribute('aria-label', `Record ${slot.promptText}`);
      recBtn.disabled = !FamilyVoiceStore.isRecordingSupported();
      this.listen(recBtn, 'click', () => {
        void this.handleRecordToggle(slot);
      });

      const playBtn = el(
        'button',
        'nb-voice-btn nb-voice-btn--play',
        '▶'
      ) as HTMLButtonElement;
      playBtn.type = 'button';
      playBtn.setAttribute('aria-label', `Play ${slot.promptText}`);
      playBtn.disabled = true;
      this.listen(playBtn, 'click', () => {
        void this.handlePlaySlot(slot.id);
      });

      const delBtn = el(
        'button',
        'nb-voice-btn nb-voice-btn--delete',
        '✕'
      ) as HTMLButtonElement;
      delBtn.type = 'button';
      delBtn.setAttribute('aria-label', `Delete ${slot.promptText}`);
      delBtn.disabled = true;
      this.listen(delBtn, 'click', () => {
        void this.handleDeleteSlot(slot.id);
      });

      actions.append(recBtn, playBtn, delBtn);
      row.append(chip, prompt, actions);
      grid.appendChild(row);
      this.voiceSlotControls.set(slot.id, { row, recBtn, playBtn, delBtn });
    }

    body.append(this.voiceStudioStatusEl, grid);
    container.append(headerBtn, body);
    return container;
  }

  private setVoiceStudioStatus(
    message: string,
    tone: 'info' | 'warn' | 'success' | 'recording'
  ): void {
    this.voiceStudioStatusEl.textContent = message;
    this.voiceStudioStatusEl.className = `nb-voice-studio-status is-${tone}`;
  }

  private async refreshFamilyVoices(): Promise<void> {
    try {
      const blobs = await this.voiceStore.loadAllBlobs();
      if (this.disposed) return;
      this.recordedBlobs = blobs;
      this.syncVoiceStudioUI();
    } catch {
      // Ignore storage read failures gracefully
    }
  }

  private syncVoiceStudioUI(): void {
    const total = FAMILY_VOICE_SLOTS.length;
    const count = FAMILY_VOICE_SLOTS.filter((s) =>
      this.recordedBlobs.has(s.id)
    ).length;
    this.voiceStudioCountBadge.textContent = `${count} / ${total} recorded`;
    this.voiceStudioCountBadge.classList.toggle('has-clips', count > 0);

    const micSupported = FamilyVoiceStore.isRecordingSupported();
    const recordingSlotId = this.activeRecording?.slotId ?? null;

    for (const slot of FAMILY_VOICE_SLOTS) {
      const ctrl = this.voiceSlotControls.get(slot.id);
      if (!ctrl) continue;
      const hasClip = this.recordedBlobs.has(slot.id);
      const isRec = recordingSlotId === slot.id;

      ctrl.row.classList.toggle('is-recorded', hasClip);
      ctrl.row.classList.toggle('is-recording', isRec);

      ctrl.recBtn.textContent = isRec ? 'Stop' : 'Rec';
      ctrl.recBtn.classList.toggle('is-recording', isRec);
      ctrl.recBtn.disabled = !micSupported || (recordingSlotId !== null && !isRec);

      ctrl.playBtn.disabled = !hasClip || recordingSlotId !== null;
      ctrl.delBtn.disabled = !hasClip || recordingSlotId !== null;
    }
  }

  private async handleRecordToggle(slot: FamilyVoiceSlot): Promise<void> {
    if (this.disposed || this.voiceOperationBusy) return;

    if (!FamilyVoiceStore.isRecordingSupported()) {
      this.setVoiceStudioStatus(
        'Microphone recording is not supported in this browser.',
        'warn'
      );
      return;
    }

    if (this.activeRecording && this.activeRecording.slotId === slot.id) {
      await this.stopActiveRecording(true);
      return;
    }

    if (this.activeRecording) {
      await this.stopActiveRecording(true);
    }

    this.voiceOperationBusy = true;
    this.setVoiceStudioStatus(
      `Recording "${slot.promptText}"... Tap Stop when done!`,
      'recording'
    );

    try {
      const session = await this.voiceStore.startRecording(3500);
      if (this.disposed || !this.settingsBackdrop.classList.contains('is-open')) {
        await session.stop().catch(() => undefined);
        return;
      }

      const timeoutId = window.setTimeout(() => {
        void this.stopActiveRecording(true);
      }, 3500);

      this.activeRecording = {
        slotId: slot.id,
        stop: session.stop,
        timeoutId,
      };
      this.syncVoiceStudioUI();
    } catch (err) {
      const msg =
        err instanceof Error ? `${err.name} ${err.message}`.toLowerCase() : '';
      if (
        msg.includes('notallowed') ||
        msg.includes('permission') ||
        msg.includes('denied')
      ) {
        this.setVoiceStudioStatus(
          'Microphone permission was denied. Allow mic access in your browser settings to record!',
          'warn'
        );
      } else {
        this.setVoiceStudioStatus(
          'Could not access microphone. Please check your device mic and try again.',
          'warn'
        );
      }
      this.syncVoiceStudioUI();
    } finally {
      this.voiceOperationBusy = false;
    }
  }

  private async stopActiveRecording(save: boolean): Promise<void> {
    const current = this.activeRecording;
    if (!current) return;

    this.activeRecording = null;
    window.clearTimeout(current.timeoutId);
    this.syncVoiceStudioUI();

    try {
      const blob = await current.stop();
      if (save && !this.disposed && blob.size > 0) {
        const result = await this.voiceStore.saveRecording(current.slotId, blob);
        this.recordedBlobs.set(current.slotId, blob);
        if (!result.persisted && result.warning) {
          this.setVoiceStudioStatus(result.warning, 'warn');
        } else {
          this.setVoiceStudioStatus(
            'Saved! Tap ▶ to preview or race to hear it!',
            'success'
          );
        }
        this.handlers.onFamilyVoiceChanged?.();
      } else if (!save) {
        this.setVoiceStudioStatus('Recording cancelled.', 'info');
      }
    } catch {
      if (save) {
        this.setVoiceStudioStatus(
          'Recording finished — tap Rec to try again.',
          'warn'
        );
      }
    } finally {
      if (!this.disposed) {
        this.syncVoiceStudioUI();
      }
    }
  }

  private async handlePlaySlot(slotId: string): Promise<void> {
    if (this.disposed || this.activeRecording) return;
    const blob = this.recordedBlobs.get(slotId);
    if (!blob) return;

    try {
      await this.voiceStore.previewBlob(blob);
    } catch {
      this.setVoiceStudioStatus(
        'Could not play back that recording.',
        'warn'
      );
    }
  }

  private async handleDeleteSlot(slotId: string): Promise<void> {
    if (this.disposed || this.activeRecording) return;

    try {
      await this.voiceStore.deleteRecording(slotId);
      this.recordedBlobs.delete(slotId);
      this.syncVoiceStudioUI();
      this.setVoiceStudioStatus('Recording deleted.', 'info');
      this.handlers.onFamilyVoiceChanged?.();
    } catch {
      this.setVoiceStudioStatus('Could not delete that recording.', 'warn');
    }
  }

  private addToggleRow(
    parent: HTMLElement,
    label: string,
    hint: string,
    onToggle: () => void,
    icon?: SVGSVGElement
  ): HTMLButtonElement {
    const row = el('div', 'nb-setting-row');
    const labelWrap = el('div', 'nb-setting-label-wrap');
    const labelEl = icon
      ? el('span', 'nb-setting-label nb-setting-label--icon')
      : el('span', 'nb-setting-label', label);
    if (icon) {
      labelEl.append(icon, el('span', undefined, label));
    }
    labelWrap.append(
      labelEl,
      el('span', 'nb-setting-hint', hint)
    );
    const toggle = el('button', 'nb-toggle') as HTMLButtonElement;
    toggle.type = 'button';
    toggle.setAttribute('aria-label', label);
    this.listen(toggle, 'click', onToggle);
    row.append(labelWrap, toggle);
    parent.appendChild(row);
    return toggle;
  }

  private patchSetting(patch: Partial<ParentSettings>): void {
    this.settings = { ...this.settings, ...patch };
    this.updateSettings(this.settings);
    this.handlers.onSettingsChange({ ...this.settings });
  }

  public isSettingsOpen(): boolean {
    return Boolean(this.settingsBackdrop?.classList.contains('is-open'));
  }

  public setSettingsMinimized(min: boolean): void {
    this.settingsMinimized = min;
    this.settingsBackdrop?.classList.toggle('is-minimized', min);
    this.settingsDrawerEl?.classList.toggle('is-minimized', min);
    if (this.settingsMinBtn) {
      this.settingsMinBtn.setAttribute(
        'aria-label',
        min ? 'Restore Parent Settings' : 'Minimize Parent Settings'
      );
      this.settingsMinBtn.title = min ? 'Restore Window' : 'Minimize Window';
      this.settingsMinBtn.setAttribute('aria-expanded', String(!min));
      this.settingsMinBtn.replaceChildren(min ? createRestoreIcon() : createMinimizeIcon());
    }
  }

  public openSettingsDrawer(): void {
    const wasOpen = this.settingsBackdrop.classList.contains('is-open');
    this.setSettingsMinimized(false);
    this.settingsBackdrop.classList.add('is-open');
    this.setProgressResetConfirmOpen(false);
    this.setMasteryResetConfirmOpen(false);
    this.refreshProfilesPanel();
    this.refreshProgressPanel();
    void this.refreshFamilyVoices();

    if (!wasOpen) {
      this.pushSettingsModal();
      if (this.handlers.onSettingsOpenChange) {
        this.handlers.onSettingsOpenChange(true);
      } else if (
        this.currentScreen === 'playing' ||
        this.currentScreen === 'countdown'
      ) {
        if (this.racePauseOpen) {
          this.settingsPausedFallback = false;
        } else if (this.settingsOpenedFromExplorePause) {
          this.settingsPausedFallback = true;
        } else {
          this.settingsPausedFallback = true;
          this.handlers.onPauseToggle();
        }
      }
      this.focusManager.focusFirst(this.settingsDrawerEl);
    }
  }

  public closeSettingsDrawer(): void {
    const wasOpen = this.settingsBackdrop.classList.contains('is-open');
    this.setSettingsMinimized(false);
    this.settingsBackdrop.classList.remove('is-open');
    this.setProgressResetConfirmOpen(false);
    this.setMasteryResetConfirmOpen(false);
    this.inputRouter?.popModal('settings-drawer');
    this.focusManager.clear();

    if (this.activeRecording) {
      void this.stopActiveRecording(false);
    }

    if (wasOpen) {
      if (this.handlers.onSettingsOpenChange) {
        this.handlers.onSettingsOpenChange(false);
      } else if (
        this.settingsPausedFallback &&
        (this.currentScreen === 'playing' || this.currentScreen === 'countdown')
      ) {
        this.handlers.onPauseToggle();
      }
      this.settingsPausedFallback = false;
      this.settingsOpenedFromExplorePause = false;
    }

    if (this.racePauseOpen) {
      const primaryBtn = this.racePauseCard.querySelector<HTMLElement>(
        '.nb-race-pause-actions button'
      );
      this.focusManager.setFocus(primaryBtn);
    }
  }

  private setProgressResetConfirmOpen(open: boolean): void {
    if (!this.progressResetBtn || !this.progressResetConfirmWrap) return;
    this.progressResetBtn.hidden = open;
    this.progressResetConfirmWrap.hidden = !open;
  }

  private setMasteryResetConfirmOpen(open: boolean): void {
    if (!this.masteryResetBtn || !this.masteryResetConfirmWrap) return;
    this.masteryResetBtn.hidden = open;
    this.masteryResetConfirmWrap.hidden = !open;
  }

  public refreshProgressPanel(): void {
    if (!this.progressSummarySolvedEl) return;
    const summary =
      this.handlers.onGetProgressSummary?.() ?? mathProgressStore.getSummary();

    this.progressSummarySolvedEl.textContent = String(summary.totalSolved);
    this.progressSummaryStarsEl.textContent = String(summary.islandSave?.stars ?? 0);
    this.progressSummaryQuestsEl.textContent = String(
      summary.islandSave?.completedQuestIds.length ?? 0
    );
    const padsCount = summary.islandSave?.activatedPadIds.length ?? 0;
    this.progressSummaryPadsEl.textContent = `${padsCount} / 4`;

    this.progressRecommendedLevel = summary.recommendedLevel;
    const recMeta = getEducationLevelLabel(summary.recommendedLevel);
    this.progressRecValueEl.textContent = `${recMeta.full} — ${recMeta.subtitle}`;

    const alreadyApplied = this.settings.educationLevel === summary.recommendedLevel;
    this.progressRecApplyBtn.disabled = alreadyApplied;
    this.progressRecApplyBtn.textContent = alreadyApplied ? 'Active ✓' : 'Apply Level';

    const dueSet = new Set(summary.dueReviewSkills ?? []);

    for (const skillKey of MATH_SKILL_ORDER) {
      const row = this.progressSkillRows.get(skillKey);
      if (!row) continue;
      const entry = summary.skills[skillKey];
      const pct = Math.max(0, Math.min(100, Math.round(entry?.masteryPct ?? 0)));
      const attempts = entry?.attempts ?? 0;
      const correct = entry?.correct ?? 0;
      const streak = entry?.streak ?? 0;
      const sessions = entry?.sessionsPassed ?? 0;

      row.pctEl.textContent = `${pct}%`;
      row.fillEl.style.width = `${pct}%`;
      row.metaEl.textContent =
        attempts === 0
          ? 'Not practiced yet'
          : `${correct} / ${attempts} correct • ${sessions}/3 sessions`;
      row.streakEl.textContent = `Streak ${streak}`;
      row.streakEl.classList.toggle('is-hot', streak >= 2);
      row.reviewBadgeEl.hidden = !dueSet.has(skillKey);
    }
  }

  public setConnectStadiaHidHandler(
    handler: () => Promise<{ ok: boolean; message: string }>
  ): void {
    this.connectStadiaHidHandler = handler;
  }

  public updateGamepadStatus(status: GamepadStatusInfo): void {
    const steerRounded = Math.round(status.steer * 100);
    const key = `${status.connected ? 1 : 0}|${status.deviceName}|${status.transport}|${status.mapping}|${steerRounded}|${status.lastActionLabel}|${status.webHidSupported ? 1 : 0}`;
    if (key === this.lastGamepadStatusKey) return;
    this.lastGamepadStatusKey = key;

    // 1. Subtle floating Title screen pill (hidden until a controller connects)
    if (this.titleGamepadBadgeEl) {
      this.titleGamepadBadgeEl.classList.toggle('is-connected', status.connected);
      if (status.connected) {
        const transportTag = status.transport === 'webhid' ? 'USB/HID' : 'Ready';
        this.titleGamepadBadgeEl.textContent = `🎮 ${status.deviceName} (${transportTag}) • D-Pad/Stick Move • A Play • Y Garage • L1/R1 Track`;
      } else {
        this.titleGamepadBadgeEl.textContent = '';
      }
    }

    // 2. Dynamic Race HUD bottom controls hint
    if (this.hudDesktopHintEl) {
      this.hudDesktopHintEl.textContent = status.connected
        ? '🎮 Stick/D-Pad Steer • A Jump • B/R2 Drift • Y/L1 Power • ≡ Pause'
        : '← → Steer • SPACE Jump';
    }

    // 3. Settings Drawer Game Controller status & live tester card
    if (this.gamepadStatusBadgeEl) {
      this.gamepadStatusBadgeEl.classList.toggle('is-connected', status.connected);
      if (status.connected) {
        const via = status.transport === 'webhid' ? 'WebHID' : 'Gamepad';
        this.gamepadStatusBadgeEl.textContent = `✓ ${status.deviceName} (${via})`;
      } else {
        this.gamepadStatusBadgeEl.textContent = 'Not Connected';
      }
    }

    if (this.gamepadLiveReadoutEl) {
      if (status.connected) {
        const steerPct = Math.round(status.steer * 100);
        const steerTxt =
          steerPct === 0 ? 'Center' : steerPct < 0 ? `Left ${Math.abs(steerPct)}%` : `Right ${steerPct}%`;
        this.gamepadLiveReadoutEl.textContent = `Live Test — Steer: ${steerTxt} • Last Input: ${status.lastActionLabel}`;
      } else {
        this.gamepadLiveReadoutEl.textContent =
          'Menu: Stick/D-Pad Move • A Play • Y Garage • L1/R1 Track • B Back';
      }
    }

    if (this.gamepadWebHidBtn) {
      this.gamepadWebHidBtn.style.display = status.webHidSupported ? '' : 'none';
      if (status.connected && status.transport === 'webhid') {
        this.gamepadWebHidBtn.textContent = 'Stadia Controller Linked (Switch Device)';
      } else {
        this.gamepadWebHidBtn.textContent = 'Connect Stadia Controller (USB / WebHID)';
      }
    }

    if (this.gamepadWebHidNoteEl && !status.webHidSupported && !status.connected) {
      this.gamepadWebHidNoteEl.textContent =
        'Tip: Plug in via USB-C or pair Stadia in Bluetooth mode & press any button. Chrome/Edge also support direct USB WebHID!';
    }
  }

  public setPitStopFocusIndex(index: number): void {
    for (let i = 0; i < this.pitStopChoiceButtons.length; i += 1) {
      const focused = i === index;
      this.pitStopChoiceButtons[i].classList.toggle('is-gp-focused', focused);
      this.pitStopChoiceButtons[i].classList.toggle('gp-focused', focused);
      this.pitStopChoiceButtons[i].setAttribute('aria-selected', String(focused));
    }
  }

  public triggerPitStopTapStep(): boolean {
    if (!this.pitStopVisualsEl) return false;
    const nextTap = this.pitStopVisualsEl.querySelector<HTMLButtonElement>(
      '.nb-pitstop-tap-item:not(.is-counted), .nb-pitstop-tf-slot.is-empty-tile'
    );
    if (nextTap) {
      nextTap.click();
      return true;
    }
    return false;
  }

  public cycleMode(dir: -1 | 1): GameMode {
    const idx = Math.max(0, TITLE_MODE_ORDER.indexOf(this.selectedMode));
    const next =
      TITLE_MODE_ORDER[(idx + dir + TITLE_MODE_ORDER.length) % TITLE_MODE_ORDER.length];
    this.setSelectedMode(next);
    this.handlers.onSelectMode(next);
    return next;
  }

  public cycleCourse(dir: -1 | 1): void {
    const order: CourseLayoutSetting[] = ['classic', 'grand-prix', 'coaster'];
    const idx = Math.max(0, order.indexOf(this.settings.courseLayout ?? 'grand-prix'));
    const next = order[(idx + dir + order.length) % order.length];
    this.patchSetting({ courseLayout: next });
  }

  // =========================================================================
  // Public API
  // =========================================================================

  public setScreen(screen: GameScreen): void {
    const prevScreen = this.currentScreen;
    this.currentScreen = screen;
    const activeNode = this.screens[screen];

    const uniqueNodes = new Set(Object.values(this.screens));
    for (const node of uniqueNodes) {
      const isCurrent = node === activeNode;
      node.classList.toggle('is-active', isCurrent);
      node.setAttribute('aria-hidden', String(!isCurrent));
    }

    const isPlayingHud = screen === 'playing' || screen === 'countdown';
    if (screen !== 'playing') {
      this.setSpeedLines(false);
    }
    if (!isPlayingHud) {
      this.setRacePaused(false);
      this.clearHeldTouchInputs();
      this.clearCommentaryToast();
      this.hideTouchHint();
      this.hideDramaCutscene();
      this.hideForkBanner();
      this.screens.playing.classList.remove('is-explore-mode');
      document.body.classList.remove('nb-explore-active');
      this.exploreUi.setVisible(false);
      this.lastIsExploreMode = false;
      this.lastExploreActive = false;
    } else {
      const isExplore = this.selectedMode === 'explore';
      this.screens.playing.classList.toggle('is-explore-mode', isExplore);
      this.lastIsExploreMode = isExplore;
      if (isExplore) {
        this.setRacePaused(false);
        this.hideTouchHint();
      } else {
        this.exploreUi.setVisible(false);
        document.body.classList.remove('nb-explore-active');
        this.lastExploreActive = false;
        if (screen === 'playing' && prevScreen !== 'playing') {
          this.showTouchHintBriefly();
        }
      }
    }
    if (!this.isSettingsOpen() && !this.racePauseOpen) {
      this.focusManager.clear();
    }
    if (screen !== 'garage') {
      this.updateGarageCountHighlight(null, getNumberblockSpecSafe(this.selectedRacer).id);
    }
  }

  public setSelectedMode(mode: GameMode): void {
    this.selectedMode = mode;
    const modeStates: Array<[HTMLButtonElement, GameMode]> = [
      [this.modeCruiseCard, 'count-cruise'],
      [this.modeMathCard, 'rally-math'],
      [this.modeTimesCard, 'times-share'],
      [this.modeRebuildCard, 'rebuild-rally'],
      [this.modeExploreCard, 'explore'],
    ];
    for (const [card, cardMode] of modeStates) {
      const active = mode === cardMode;
      card.classList.toggle('is-selected', active);
      card.setAttribute('aria-checked', String(active));
    }

    const isRallyMath = mode === 'rally-math';
    this.titleRaceOpsWrap.classList.toggle('is-visible', isRallyMath);

    const isExplore = mode === 'explore';
    this.titleEduBar?.classList.toggle('is-explore-focus', isExplore);
    if (this.playNowBtn) {
      this.playNowBtn.textContent = isExplore
        ? 'Explore Numberland!'
        : 'Start Race!';
    }

    const isRebuild = mode === 'rebuild-rally';
    this.garageRebuildNoteEl.classList.toggle('is-visible', isRebuild);

    const oneTile = this.racerTiles.get(1);
    if (oneTile) {
      oneTile.classList.toggle('is-disabled-rebuild', isRebuild);
      if (isRebuild) {
        oneTile.setAttribute('aria-disabled', 'true');
      } else {
        oneTile.removeAttribute('aria-disabled');
      }
    }

    // Update Title Racer label so Target vs Racer is crystal clear
    const spec = getNumberblockSpecSafe(this.selectedRacer);
    this.titleRacerChipLabel.textContent = isRebuild
      ? `Target: ${spec.name}`
      : `Racer: ${spec.name}`;
  }

  public setSelectedRacer(id: NumberblockId): void {
    this.selectedRacer = id;
    const spec = getNumberblockSpecSafe(id);

    // Title screen chip
    this.titleRacerChipNum.textContent = String(id);
    applyNumberblockBadgeStyle(this.titleRacerChipNum, id);
    this.titleRacerChipLabel.textContent =
      this.selectedMode === 'rebuild-rally'
        ? `Target: ${spec.name}`
        : `Racer: ${spec.name}`;

    // Garage top banner
    this.garageNumBadge.textContent = String(id);
    applyNumberblockBadgeStyle(this.garageNumBadge, id);

    this.garageNameEl.textContent = spec.name;
    this.garageWheelPill.textContent = spec.carStyleName;
    this.garageCatchphraseEl.textContent = spec.catchphrase;
    this.updateGaragePowerCard();

    // Auto-switch garage tab so the selected racer is always visible
    const targetTab = id > 10 ? '11-20' : '1-10';
    if (this.activeGarageTab !== targetTab) {
      this.setGarageTab(targetTab);
    }

    for (const [tileId, tile] of this.racerTiles.entries()) {
      tile.classList.toggle('is-selected', tileId === id);
    }
  }

  private updateGaragePowerCard(): void {
    if (!this.garagePowerRow) return;
    const abilitiesOn = this.settings.racerAbilities !== false;
    if (abilitiesOn) {
      const ability = RACER_ABILITIES[clampNumberblockId(this.selectedRacer)];
      this.garagePowerRow.classList.remove('is-off');
      this.garagePowerTagEl.textContent = `${ability.shortTag} • ${ability.name}`;
      this.garagePowerTagEl.style.background = ability.badgeColor;
      this.garagePowerTagEl.style.color = getReadableBadgeTextColor(
        ability.badgeColor
      );
      this.garagePowerTagEl.style.borderColor = '#ffffff';
      this.garagePowerDescEl.textContent = ability.description;
      this.garagePowerDescEl.hidden = false;
    } else {
      this.garagePowerRow.classList.add('is-off');
      this.garagePowerTagEl.textContent =
        'Equal-Speed Racing • Turn on Car Powers in Settings';
      this.garagePowerTagEl.style.background = '';
      this.garagePowerTagEl.style.color = '';
      this.garagePowerTagEl.style.borderColor = '';
      this.garagePowerDescEl.textContent = '';
      this.garagePowerDescEl.hidden = true;
    }
  }

  public updateGarageCountHighlight(step: number | null, total: number): void {
    if (step === null) {
      this.garageCountPill.classList.remove('is-visible');
      return;
    }
    this.garageCountStepEl.textContent = String(step);
    this.garageCountOfEl.textContent = `of ${total}`;
    this.garageCountPill.classList.remove('is-visible');
    void this.garageCountPill.offsetWidth;
    this.garageCountPill.classList.add('is-visible');
  }

  public showCountdown(label: string, accentColor: string): void {
    this.hudCountdownStamp.textContent = label;
    this.hudCountdownStamp.style.background = accentColor;
    this.hudCountdownStamp.style.color = getReadableBadgeTextColor(accentColor);
    this.hudCountdownStamp.classList.remove('is-visible');
    void this.hudCountdownStamp.offsetWidth;
    this.hudCountdownStamp.classList.add('is-visible');
  }

  public hideCountdown(): void {
    this.hudCountdownStamp.classList.remove('is-visible');
  }

  public updateHud(hud: HudState): void {
    const isExplore = hud.mode === 'explore';
    const exploreActive = isExplore && Boolean(hud.exploreHud?.active);
    if (isExplore !== this.lastIsExploreMode) {
      this.lastIsExploreMode = isExplore;
      this.screens.playing.classList.toggle('is-explore-mode', isExplore);
    }
    if (exploreActive !== this.lastExploreActive) {
      this.lastExploreActive = exploreActive;
      document.body.classList.toggle('nb-explore-active', exploreActive);
    }

    if (isExplore) {
      this.exploreUi.update(hud.exploreHud, this.settings, hud.activeGamepad);
      if (hud.exploreHud?.educationLevel && hud.exploreHud.educationLevel !== this.settings.educationLevel) {
        this.settings = { ...this.settings, educationLevel: hud.exploreHud.educationLevel };
        this.syncEducationButtons(hud.exploreHud.educationLevel);
      }

      if (this.lastPowerSig !== 'hidden') {
        this.lastPowerSig = 'hidden';
        this.hudPowerPill.classList.remove(
          'is-visible',
          'is-triggered',
          'has-shield',
          'is-ready'
        );
        this.hudPowerPill.style.setProperty('--power-pct', '0%');
      }
      if (this.lastSlipSig !== 'hidden') {
        this.lastSlipSig = 'hidden';
        this.hudSlipstreamPill.classList.remove('is-visible', 'is-active');
      }
      if (this.lastRebuildGoalSig !== 'hidden') {
        this.lastRebuildGoalSig = 'hidden';
        this.hudRebuildGoalWrap.classList.remove('is-visible');
      }
      if (this.lastCountTrackSig !== 'hidden') {
        this.lastCountTrackSig = 'hidden';
        this.hudCountTrack.style.display = 'none';
        this.hudRallyWrap.style.display = 'none';
        this.hudPosPill.style.display = 'none';
      }
      if (this.lastSpeedLinesActive !== false) {
        this.lastSpeedLinesActive = false;
        this.setSpeedLines(false);
      }
      this.clearHeldTouchInputs();

      const nextCommentary = hud.commentary.trim();
      if (!nextCommentary) {
        this.lastCommentary = '';
      } else if (nextCommentary !== this.lastCommentary) {
        this.showCommentaryToast(nextCommentary);
      }
      return;
    }

    this.exploreUi.setVisible(false);

    // Sync Race Pause card seamlessly if hud.isPaused is provided (never covers Settings or Photo Mode)
    if (hud.isPaused === false && this.racePauseOpen) {
      this.setRacePaused(false);
    } else if (
      hud.isPaused === true &&
      !hud.isPhotoMode &&
      !this.isSettingsOpen() &&
      !this.racePauseOpen &&
      (this.currentScreen === 'playing' || this.currentScreen === 'countdown')
    ) {
      this.setRacePaused(true);
    }

    // 2P Co-Op Helper Badge in Race HUD (diffed)
    const coopActive = Boolean(hud.coopP2Active);
    if (coopActive !== this.lastRaceCoopActive) {
      this.lastRaceCoopActive = coopActive;
      this.hudCoopBadgeEl.hidden = !coopActive;
    }

    // 1. Live Racer Badge — ONLY rebuild mini block tower when currentNumber changes!
    const spec = getNumberblockSpecSafe(hud.currentNumber);
    if (hud.currentNumber !== this.lastHudNumber) {
      this.lastHudNumber = hud.currentNumber;
      renderMiniGrid(this.hudMiniGrid, hud.currentNumber);
      this.hudRacerNum.textContent = String(hud.currentNumber);
      this.hudRacerName.textContent = spec.name;
      this.hudRacerWheelsText.textContent = String(hud.currentNumber);
    }

    if (hud.blobsCollected !== this.lastHudBlobs) {
      this.lastHudBlobs = hud.blobsCollected;
      this.hudBlobsValue.textContent = String(hud.blobsCollected);
    }

    // 2. Special Power Pill (diffed)
    const abilitiesEnabled = this.settings.racerAbilities !== false;
    const abilityName = hud.abilityName?.trim() ?? '';
    if (!abilitiesEnabled || !abilityName) {
      if (this.lastPowerSig !== 'off') {
        this.lastPowerSig = 'off';
        this.hudPowerPill.classList.remove(
          'is-visible',
          'is-triggered',
          'has-shield',
          'is-ready'
        );
        this.hudPowerPill.style.setProperty('--power-pct', '0%');
      }
    } else {
      const shieldActive = Boolean(hud.shieldActive);
      const triggered = Boolean(hud.abilityTriggered);
      const powerCharge = Math.max(0, Math.min(1, hud.activePowerCharge ?? 0));
      const powerPctInt = Math.round(powerCharge * 100);
      const powerReady = Boolean(hud.activePowerReady);
      const accent =
        hud.abilityColor && hud.abilityColor.trim().toLowerCase() !== '#ffffff'
          ? hud.abilityColor
          : '#29B6F6';
      const statusText = powerReady
        ? hud.activeGamepad
          ? 'POWER READY! (LB)'
          : this.isCoarsePointer
            ? 'TAP POWER!'
            : 'POWER READY! (E)'
        : hud.abilityStatus?.trim() || `${powerPctInt}%`;
      const powerSig = `${abilityName}|${shieldActive ? 1 : 0}|${triggered ? 1 : 0}|${powerPctInt}|${powerReady ? 1 : 0}|${accent}|${statusText}`;

      if (powerSig !== this.lastPowerSig) {
        this.lastPowerSig = powerSig;
        this.hudPowerPill.classList.add('is-visible');
        this.hudPowerPill.classList.toggle('is-triggered', triggered);
        this.hudPowerPill.classList.toggle('has-shield', shieldActive);
        this.hudPowerPill.classList.toggle('is-ready', powerReady);
        this.hudPowerPill.setAttribute('aria-disabled', String(!powerReady));
        this.hudPowerPill.style.setProperty('--power-pct', `${powerPctInt}%`);

        this.hudPowerIconBolt.style.display = shieldActive ? 'none' : 'block';
        this.hudPowerIconShield.style.display = shieldActive ? 'block' : 'none';

        this.hudPowerIconWrap.style.backgroundColor = accent;
        this.hudPowerIconWrap.style.color = getReadableBadgeTextColor(accent);

        this.hudPowerNameEl.textContent = abilityName;
        this.hudPowerStatusEl.textContent = statusText;
        this.hudPowerStatusEl.hidden = false;
      }
    }

    // 3. Slipstream Pill (diffed)
    const slipCharge = Math.max(0, Math.min(1, hud.slipstreamCharge ?? 0));
    const slipPctInt = Math.round(slipCharge * 100);
    const showSlipstream = Boolean(hud.isSlipstreaming) || slipCharge > 0.25;
    const slipSig = `${showSlipstream ? 1 : 0}|${hud.isSlipstreaming ? 1 : 0}|${slipPctInt}`;
    if (slipSig !== this.lastSlipSig) {
      this.lastSlipSig = slipSig;
      this.hudSlipstreamPill.classList.toggle('is-visible', showSlipstream);
      this.hudSlipstreamPill.classList.toggle('is-active', Boolean(hud.isSlipstreaming));
      this.hudSlipstreamPill.style.setProperty('--slip-pct', `${slipPctInt}%`);
    }

    // 4. Rebuild Goal Pill (diffed)
    const isCruiseWithArches =
      hud.mode === 'count-cruise' && this.settings.countArchBehavior !== 'off';
    const isRebuild = hud.mode === 'rebuild-rally';
    const hasRebuildGoal = Boolean(isRebuild && hud.targetNumber);
    const rebuildSig = hasRebuildGoal
      ? `1|${hud.targetNumber}|${hud.currentNumber}`
      : '0';
    if (rebuildSig !== this.lastRebuildGoalSig) {
      this.lastRebuildGoalSig = rebuildSig;
      this.hudRebuildGoalWrap.classList.toggle('is-visible', hasRebuildGoal);
      if (hasRebuildGoal && hud.targetNumber) {
        const targetNum = hud.targetNumber;
        this.hudRebuildGoalPill.textContent = `GOAL: ${targetNum}`;
        if (hud.currentNumber >= targetNum) {
          this.hudRebuildStatusPill.textContent = 'Full Power! ★';
          this.hudRebuildStatusPill.className = 'nb-rebuild-status-pill is-ready';
        } else {
          const missing = targetNum - hud.currentNumber;
          this.hudRebuildStatusPill.textContent = `Need +${missing}`;
          this.hudRebuildStatusPill.className = 'nb-rebuild-status-pill is-missing';
        }
      }
    }

    // 5. Count Track vs Rally Progress Bar (diffed)
    if (isCruiseWithArches) {
      const target = Math.max(1, hud.countTarget);
      const countSig = `cruise|${target}|${hud.countProgress}`;
      if (countSig !== this.lastCountTrackSig) {
        this.lastCountTrackSig = countSig;
        this.hudCountTrack.style.display = 'flex';
        this.hudRallyWrap.style.display = 'none';
        const windowStart = target > 10 && hud.countProgress >= 10 ? 11 : 1;
        if (
          this.hudCountWindowTarget !== target ||
          this.hudCountWindowStart !== windowStart
        ) {
          this.rebuildCountTrack(target, windowStart);
        }
        const clampedDone = Math.max(0, Math.min(target, hud.countProgress));
        this.hudCountSummary.textContent = `${clampedDone} / ${target}`;
        for (let i = 0; i < this.hudCountNodes.length; i += 1) {
          const num = (this.hudCountWindowStart + i) as NumberblockId;
          const node = this.hudCountNodes[i];
          const done = num <= hud.countProgress;
          const next = num === hud.countProgress + 1;
          node.classList.toggle('is-done', done);
          node.classList.toggle('is-next', next);

          if (done) {
            applyNumberblockBadgeStyle(node, num);
          } else {
            node.style.background = '';
            node.style.color = '';
            node.style.borderColor = '';
            node.style.textShadow = '';
          }
        }
      }
    } else {
      if (this.lastCountTrackSig !== 'rally') {
        this.lastCountTrackSig = 'rally';
        this.hudCountTrack.style.display = 'none';
        this.hudRallyWrap.style.display = 'flex';
      }

      const showPosPill =
        !isRebuild && !(hud.mode === 'count-cruise' && this.settings.countArchBehavior === 'off');
      const posSig = showPosPill ? `1|${hud.racePosition}|${hud.totalRacers}` : '0';
      if (posSig !== this.lastRallyPosSig) {
        this.lastRallyPosSig = posSig;
        this.hudPosPill.style.display = showPosPill ? '' : 'none';
        if (showPosPill) {
          this.hudPosPill.textContent = `${formatOrdinal(hud.racePosition)} / ${hud.totalRacers}`;
        }
      }

      const clampedProgress = Math.max(0, Math.min(1, hud.trackProgress));
      const progressBucket = Math.round(clampedProgress * 200);
      if (progressBucket !== this.lastTrackProgressBucket) {
        this.lastTrackProgressBucket = progressBucket;
        const pct = `${(progressBucket * 0.5).toFixed(1)}%`;
        this.hudTrackFill.style.width = pct;
        this.hudTrackKartDot.style.left = pct;
      }

      const dotColor = isWhiteRedBorderSpec(spec.id, spec.primaryColor)
        ? '#E53935'
        : spec.primaryColor;
      if (dotColor !== this.lastKartDotColor) {
        this.lastKartDotColor = dotColor;
        this.hudTrackKartDot.style.background = dotColor;
      }
    }

    const nextCommentary = hud.commentary.trim();
    if (!nextCommentary) {
      this.lastCommentary = '';
    } else if (nextCommentary !== this.lastCommentary) {
      this.showCommentaryToast(nextCommentary);
    }

    // 6. Jump & Drift Touch Buttons (diffed)
    const boostReady = hud.boostCharge >= 0.85;
    if (boostReady !== this.lastBoostReady) {
      this.lastBoostReady = boostReady;
      this.jumpTouchBtn.classList.toggle('is-boost-ready', boostReady);
      this.jumpBoostSub.textContent = boostReady ? 'BOOST!' : 'HOP';
    }

    const driftTier = hud.driftTier ?? 0;
    const driftCharging = (hud.driftCharge ?? 0) > 0.04;
    if (driftTier !== this.lastDriftTier || driftCharging !== this.lastDriftCharging) {
      this.lastDriftTier = driftTier;
      this.lastDriftCharging = driftCharging;
      this.driftTouchBtn.classList.toggle('is-tier-1', driftTier === 1);
      this.driftTouchBtn.classList.toggle('is-tier-2', driftTier === 2);
      this.driftTouchBtn.classList.toggle('is-tier-3', driftTier === 3);
      this.driftTouchBtn.classList.toggle('is-charging', driftCharging || driftTier > 0);
      this.driftTierSub.textContent =
        driftTier === 3
          ? 'GOLD!'
          : driftTier === 2
            ? 'SUPER!'
            : driftTier === 1
              ? 'MINI!'
              : driftCharging
                ? 'CHARGE'
                : 'HOLD';
    }

    const speedLinesActive =
      this.currentScreen === 'playing' &&
      Boolean(hud.isBoosting) &&
      !this.racePauseOpen;
    if (speedLinesActive !== this.lastSpeedLinesActive) {
      this.lastSpeedLinesActive = speedLinesActive;
      this.setSpeedLines(speedLinesActive);
    }
  }

  public showDramaCutscene(event: MathEventPayload): void {
    this.dramaRibbon.textContent = event.title;
    this.dramaSubtitle.textContent = event.subtitle;

    const accent =
      event.color.trim().toLowerCase() === '#ffffff' ? '#FFB300' : event.color;
    this.dramaCard.style.borderColor = accent;

    const opText = event.operator === '-' ? '−' : event.operator;

    this.dramaEquation.replaceChildren();
    const leftChip = this.createDramaChip(event.left, 'nb-drama-step-1');
    const opNode = el('span', 'nb-drama-op nb-drama-step-2', opText);
    const rightChip = this.createDramaChip(event.right, 'nb-drama-step-3');
    const eqNode = el('span', 'nb-drama-op nb-drama-step-eq', '=');
    const resultWrap = el('div', 'nb-drama-result-wrap nb-drama-step-result');
    const resultChip = this.createDramaChip(
      event.result,
      'nb-drama-chip--result'
    );
    const burst = el('span', 'nb-drama-result-burst', '★');
    resultWrap.append(burst, resultChip);

    this.dramaEquation.append(leftChip, opNode, rightChip, eqNode, resultWrap);

    this.renderDramaDiagram(event);

    this.dramaOverlay.classList.remove('is-active');
    void this.dramaOverlay.offsetWidth;
    this.dramaOverlay.classList.add('is-active');
    this.dramaOverlay.setAttribute('aria-hidden', 'false');
  }

  public hideDramaCutscene(): void {
    if (!this.dramaOverlay) return;
    this.dramaOverlay.classList.remove('is-active');
    this.dramaOverlay.setAttribute('aria-hidden', 'true');
  }

  public setSpeedLines(active: boolean): void {
    if (!this.speedLinesLayer) return;
    this.speedLinesLayer.classList.toggle('is-active', active);
  }

  private createDramaChip(value: number, extraClass?: string): HTMLElement {
    const chip = el(
      'span',
      extraClass ? `nb-drama-chip ${extraClass}` : 'nb-drama-chip',
      String(value)
    );
    applyNumberblockBadgeStyle(chip, clampNumberblockId(value));
    return chip;
  }

  private createDramaMiniBlock(colorSourceId: number, ghost = false): HTMLElement {
    const block = el(
      'span',
      ghost ? 'nb-drama-mini-block is-ghost' : 'nb-drama-mini-block'
    );
    const spec = getNumberblockSpecSafe(colorSourceId);
    const color =
      spec.primaryColor.toLowerCase() === '#ffffff'
        ? '#E53935'
        : spec.primaryColor;
    if (!ghost) {
      if (isRainbowSpec(spec.id)) {
        block.style.background =
          'linear-gradient(135deg, #E53935, #FDD835, #29B6F6, #AB47BC)';
      } else {
        block.style.backgroundColor = color;
      }
      if (isWhiteRedBorderSpec(spec.id, spec.primaryColor)) {
        block.style.backgroundColor = '#ffffff';
        block.style.borderColor = '#E53935';
      }
    } else {
      block.style.borderColor = color;
    }
    return block;
  }

  private styleTenFrameCell(
    cell: HTMLElement,
    colorSourceId: number,
    mode: 'solid' | 'pulse' | 'ghost' | 'empty',
    delayMs = 0
  ): void {
    if (mode === 'empty') {
      cell.className = 'nb-tenframe-cell is-empty';
      return;
    }
    const spec = getNumberblockSpecSafe(colorSourceId);
    const fallbackColor =
      spec.primaryColor.toLowerCase() === '#ffffff'
        ? '#E53935'
        : spec.primaryColor;

    if (mode === 'ghost') {
      cell.className = 'nb-tenframe-cell is-ghost-removed';
      cell.style.borderColor = fallbackColor;
      if (delayMs > 0) {
        cell.style.animationDelay = `${delayMs}ms`;
      }
      return;
    }

    cell.className =
      mode === 'pulse'
        ? 'nb-tenframe-cell is-filled is-added-pulse'
        : 'nb-tenframe-cell is-filled';
    if (isRainbowSpec(spec.id)) {
      cell.style.background =
        'linear-gradient(135deg, #E53935, #FDD835, #29B6F6, #AB47BC)';
      cell.style.borderColor = '#ffffff';
    } else if (isWhiteRedBorderSpec(spec.id, spec.primaryColor)) {
      cell.style.backgroundColor = '#ffffff';
      cell.style.borderColor = '#E53935';
    } else {
      cell.style.backgroundColor = fallbackColor;
      cell.style.borderColor = '#ffffff';
    }
    if (delayMs > 0) {
      cell.style.animationDelay = `${delayMs}ms`;
    }
  }

  private renderDramaDiagram(event: MathEventPayload): void {
    this.dramaDiagram.replaceChildren();
    const leftVal = Math.max(1, Math.min(20, Math.round(event.left)));
    const rightVal = Math.max(1, Math.min(20, Math.round(event.right)));
    const resultVal = Math.max(1, Math.min(20, Math.round(event.result)));

    if (event.operator === '×') {
      const groupCount = Math.min(10, rightVal);
      const perGroup = Math.min(10, leftVal);
      for (let g = 0; g < groupCount; g += 1) {
        const box = el('div', 'nb-math-group-box');
        box.style.animationDelay = `${280 + g * 55}ms`;
        for (let b = 0; b < perGroup; b += 1) {
          box.appendChild(this.createDramaMiniBlock(leftVal));
        }
        this.dramaDiagram.appendChild(box);
      }
    } else if (event.operator === '÷') {
      const teamCount = Math.min(10, rightVal);
      const perTeam = Math.min(10, resultVal);
      for (let t = 0; t < teamCount; t += 1) {
        const box = el('div', 'nb-math-group-box is-share');
        box.style.animationDelay = `${280 + t * 55}ms`;
        for (let b = 0; b < perTeam; b += 1) {
          box.appendChild(this.createDramaMiniBlock(resultVal));
        }
        this.dramaDiagram.appendChild(box);
      }
    } else {
      const twoFrames = Math.max(leftVal, resultVal) > 10;
      const frameCount = twoFrames ? 2 : 1;
      const wrap = el(
        'div',
        twoFrames ? 'nb-tenframe-pair is-dual' : 'nb-tenframe-pair'
      );

      for (let f = 0; f < frameCount; f += 1) {
        const tray = el(
          'div',
          twoFrames ? 'nb-tenframe-tray is-compact' : 'nb-tenframe-tray'
        );
        for (let i = 0; i < 10; i += 1) {
          const slotIdx = f * 10 + i;
          const cell = el('span', 'nb-tenframe-cell');
          if (event.operator === '-') {
            if (slotIdx < resultVal) {
              this.styleTenFrameCell(cell, resultVal, 'solid');
            } else if (slotIdx < resultVal + rightVal) {
              this.styleTenFrameCell(
                cell,
                rightVal,
                'ghost',
                220 + (slotIdx - resultVal) * 70
              );
            } else {
              this.styleTenFrameCell(cell, leftVal, 'empty');
            }
          } else {
            // '+' event: first A cells with A's color, next B cells pulse with B's color
            if (slotIdx < leftVal) {
              this.styleTenFrameCell(cell, leftVal, 'solid');
            } else if (slotIdx < leftVal + rightVal) {
              this.styleTenFrameCell(
                cell,
                rightVal,
                'pulse',
                220 + (slotIdx - leftVal) * 70
              );
            } else {
              this.styleTenFrameCell(cell, leftVal, 'empty');
            }
          }
          tray.appendChild(cell);
        }
        wrap.appendChild(tray);
      }
      this.dramaDiagram.appendChild(wrap);
    }
  }

  public showMathBanner(event: MathEventPayload): void {
    if (this.mathBannerTimer !== null) {
      window.clearTimeout(this.mathBannerTimer);
      this.mathBannerTimer = null;
    }

    this.hudMathTitle.textContent = event.title;
    this.hudMathSubtitle.textContent = event.subtitle;

    const opSymbol = event.operator === '-' ? '−' : event.operator;

    this.hudMathEquation.replaceChildren();
    this.hudMathEquation.append(
      this.createMathTermWithPips(event.left),
      el('span', 'nb-math-op', opSymbol),
      this.createMathTermWithPips(event.right),
      el('span', 'nb-math-op', '='),
      this.createMathTermWithPips(event.result)
    );

    this.hudMathBanner.style.borderColor = event.color;
    this.hudMathBanner.classList.remove('is-visible');
    void this.hudMathBanner.offsetWidth;
    this.hudMathBanner.classList.add('is-visible');

    this.mathBannerTimer = window.setTimeout(() => {
      this.hudMathBanner.classList.remove('is-visible');
      this.mathBannerTimer = null;
    }, 2800);
  }

  private createMathTermWithPips(value: number): HTMLElement {
    const term = el('div', 'nb-math-term');
    const chip = this.createMathChip(value);
    const pips = el('div', 'nb-math-pips');

    const clamped = clampNumberblockId(value);
    if (clamped > 10) {
      pips.classList.add('is-wide');
    }
    const spec = getNumberblockSpecSafe(clamped);
    for (let i = 0; i < clamped; i += 1) {
      const pip = el('span', 'nb-math-pip');
      const block = spec.blocks[i];
      const color = block ? block.color : spec.primaryColor;
      pip.style.backgroundColor = color;
      if (
        isWhiteRedBorderSpec(clamped, color) ||
        color.toLowerCase() === '#ffffff'
      ) {
        pip.style.borderColor = '#E53935';
      }
      pips.appendChild(pip);
    }

    term.append(chip, pips);
    return term;
  }

  private createMathChip(value: number): HTMLElement {
    const chip = el('span', 'nb-math-chip', String(value));
    applyNumberblockBadgeStyle(chip, clampNumberblockId(value));
    return chip;
  }

  public showCountPopup(num: number, word: string, color: string): void {
    if (this.countPopupTimer !== null) {
      window.clearTimeout(this.countPopupTimer);
      this.countPopupTimer = null;
    }

    const clamped = clampNumberblockId(num);
    const displayColor =
      color.toLowerCase() === '#ffffff' ? '#E53935' : color;

    this.hudCountPopupNum.textContent = String(num);
    this.hudCountPopupNum.style.color = displayColor;
    this.hudCountPopupWord.textContent = word;
    this.hudCountPopup.style.borderColor = displayColor;

    // Subitizing visual blocks: up to 5 per row so toddlers connect numeral <-> quantity
    this.hudCountPopupDots.replaceChildren();
    this.hudCountPopupDots.className = 'nb-count-popup-dots nb-count-popup-blocks';
    const cols = Math.min(5, clamped);
    this.hudCountPopupDots.style.gridTemplateColumns = `repeat(${cols}, auto)`;

    const spec = getNumberblockSpecSafe(clamped);
    for (let i = 0; i < clamped; i += 1) {
      const block = el(
        'span',
        clamped > 10 ? 'nb-count-popup-block is-compact' : 'nb-count-popup-block'
      );
      const blockSpec = spec?.blocks[i];
      const chipColor =
        isRainbowSpec(clamped) && blockSpec ? blockSpec.color : color;
      if (chipColor.toLowerCase() === '#ffffff') {
        block.style.backgroundColor = '#ffffff';
        block.style.borderColor = '#E53935';
      } else {
        block.style.backgroundColor = chipColor;
        block.style.borderColor = '#ffffff';
      }
      block.style.animationDelay = `${i * 35}ms`;
      this.hudCountPopupDots.appendChild(block);
    }

    this.hudCountPopup.classList.remove('is-visible');
    void this.hudCountPopup.offsetWidth;
    this.hudCountPopup.classList.add('is-visible');

    this.countPopupTimer = window.setTimeout(() => {
      this.hudCountPopup.classList.remove('is-visible');
      this.countPopupTimer = null;
    }, 1550);
  }

  public showPitStopQuiz(question: PitStopQuestion): void {
    this.clearPitStopListeners();

    this.pitStopPromptEl.textContent = question.prompt;
    this.pitStopFeedbackEl.className = 'nb-pitstop-feedback';
    this.pitStopFeedbackEl.textContent = '';

    const isTapCount = question.visualType === 'tap-count';
    const isTenFrame = question.visualType === 'ten-frame';
    const isRebuildBond = question.visualType === 'rebuild-bond';
    const total = Math.max(1, Math.min(20, Math.round(question.visualCount)));
    let countedSoFar = 0;
    let tapCompleted = false;

    this.pitStopCardEl.classList.toggle('is-tap-count', isTapCount);
    this.pitStopCardEl.classList.toggle('is-rebuild-bond', isRebuildBond);
    this.pitStopChoicesEl.style.display = isTapCount ? 'none' : '';

    // B5 — Display ONLY the running count before completion (never leak the target answer!)
    if (isTenFrame) {
      this.pitStopProgressPillEl.className =
        'nb-pitstop-progress-pill is-visible';
      this.pitStopProgressPillEl.textContent = 'Added: 0';
    } else if (isRebuildBond) {
      this.pitStopProgressPillEl.className =
        'nb-pitstop-progress-pill is-visible is-rebuild';
      this.pitStopProgressPillEl.textContent = 'Slots tapped: 0';
    } else {
      this.pitStopProgressPillEl.className = isTapCount
        ? 'nb-pitstop-progress-pill is-visible'
        : 'nb-pitstop-progress-pill is-visible is-aid';
      this.pitStopProgressPillEl.textContent = 'Counted: 0';
    }

    const registerTapItem = (
      btn: HTMLButtonElement,
      stampEl: HTMLElement
    ): void => {
      const onTap = (): void => {
        if (btn.dataset.counted === 'true') return;
        if (isTapCount && tapCompleted) return;

        btn.dataset.counted = 'true';
        countedSoFar += 1;
        btn.classList.add('is-counted');
        stampEl.textContent = String(countedSoFar);

        if (countedSoFar < total) {
          this.pitStopProgressPillEl.textContent = `Counted: ${countedSoFar}`;
        } else {
          this.pitStopProgressPillEl.textContent = `Counted: ${total}!`;
          this.pitStopProgressPillEl.classList.add('is-complete');
        }

        this.handlers.onTapCountStep?.(countedSoFar, total);

        if (isTapCount && countedSoFar === total) {
          tapCompleted = true;
          const word =
            NUMBER_WORDS[total as NumberblockId] ?? String(total);
          const celebration =
            total === 1
              ? `1 — ${word}! Super counting!`
              : `1..${total} — ${word}! Super counting!`;
          this.showPitStopFeedback(true, celebration);
          this.handlers.onTapCountComplete?.(total);
        }
      };

      btn.addEventListener('click', onTap);
      this.pitStopCleanups.push(() => btn.removeEventListener('click', onTap));
    };

    const makeTapBlock = (
      color: string,
      sizeClass: string,
      ariaLabel: string
    ): HTMLButtonElement => {
      const blockBtn = el(
        'button',
        `nb-pitstop-tap-item nb-pitstop-tap-item--block ${sizeClass}`
      ) as HTMLButtonElement;
      blockBtn.type = 'button';
      blockBtn.setAttribute('aria-label', ariaLabel);
      if (color.toLowerCase() === '#ffffff') {
        blockBtn.style.backgroundColor = '#ffffff';
        blockBtn.style.borderColor = '#E53935';
        blockBtn.style.color = '#E53935';
      } else {
        blockBtn.style.backgroundColor = color;
        blockBtn.style.color = getReadableBadgeTextColor(color);
      }
      const stamp = el('span', 'nb-pitstop-tap-stamp');
      blockBtn.appendChild(stamp);
      registerTapItem(blockBtn, stamp);
      return blockBtn;
    };

    const makeTapWheel = (
      sizeClass: string,
      ariaLabel: string
    ): HTMLButtonElement => {
      const wheelBtn = el(
        'button',
        `nb-pitstop-tap-item nb-pitstop-tap-item--wheel ${sizeClass}`
      ) as HTMLButtonElement;
      wheelBtn.type = 'button';
      wheelBtn.setAttribute('aria-label', ariaLabel);
      wheelBtn.appendChild(createWheelSvg());
      const stamp = el('span', 'nb-pitstop-tap-stamp');
      wheelBtn.appendChild(stamp);
      registerTapItem(wheelBtn, stamp);
      return wheelBtn;
    };

    this.pitStopVisualsEl.replaceChildren();
    this.pitStopVisualsEl.className = isTapCount
      ? 'nb-pitstop-visuals is-tap-count'
      : isTenFrame
        ? 'nb-pitstop-visuals is-ten-frame'
        : isRebuildBond
          ? 'nb-pitstop-visuals is-rebuild-bond'
          : 'nb-pitstop-visuals';

    if (isTapCount) {
      const itemKind = question.tapItemKind ?? 'blocks';
      const spec = NUMBERBLOCK_SPECS[total as NumberblockId];
      for (let i = 0; i < total; i += 1) {
        if (itemKind === 'wheels') {
          this.pitStopVisualsEl.appendChild(
            makeTapWheel('is-giant', `Wheel ${i + 1}`)
          );
        } else {
          const blockColor =
            total === 7 && spec?.blocks[i]
              ? spec.blocks[i].color
              : question.accentColor || spec?.primaryColor || '#29B6F6';
          this.pitStopVisualsEl.appendChild(
            makeTapBlock(blockColor, 'is-giant', `Block ${i + 1}`)
          );
        }
      }
    } else if (isTenFrame) {
      const targetTotal = Math.max(
        1,
        Math.min(20, Math.round(question.targetTotal ?? 10))
      );
      const filledCount = Math.max(
        0,
        Math.min(targetTotal, Math.round(question.filledCount ?? 0))
      );
      const remainingSlots = Math.max(0, targetTotal - filledCount);
      const frameCount = targetTotal > 10 ? 2 : 1;

      const filledSpec = getNumberblockSpecSafe(Math.max(1, filledCount));
      const addSpec = getNumberblockSpecSafe(
        Math.max(1, question.correctAnswer)
      );
      const lockedColor =
        question.accentColor || filledSpec.primaryColor || '#29B6F6';
      const addedColor =
        addSpec.primaryColor.toLowerCase() === '#ffffff'
          ? '#E53935'
          : addSpec.primaryColor;

      let tappedTenFrame = 0;
      let tenFrameSolved = false;

      const pair = el(
        'div',
        frameCount > 1 ? 'nb-pitstop-tenframe-pair is-dual' : 'nb-pitstop-tenframe-pair'
      );

      for (let f = 0; f < frameCount; f += 1) {
        const tray = el(
          'div',
          frameCount > 1
            ? 'nb-pitstop-tenframe-tray is-compact'
            : 'nb-pitstop-tenframe-tray'
        );
        for (let i = 0; i < 10; i += 1) {
          const slotIndex = f * 10 + i;
          if (slotIndex >= targetTotal) break;

          if (slotIndex < filledCount) {
            const lockedSlot = el('div', 'nb-pitstop-tf-slot is-locked');
            if (isRainbowSpec(filledCount) && filledSpec.blocks[slotIndex]) {
              lockedSlot.style.backgroundColor = filledSpec.blocks[slotIndex].color;
              lockedSlot.style.borderColor = '#ffffff';
            } else if (
              isWhiteRedBorderSpec(filledCount, lockedColor) ||
              lockedColor.toLowerCase() === '#ffffff'
            ) {
              lockedSlot.style.backgroundColor = '#ffffff';
              lockedSlot.style.borderColor = '#E53935';
            } else {
              lockedSlot.style.backgroundColor = lockedColor;
              lockedSlot.style.borderColor = '#ffffff';
            }
            tray.appendChild(lockedSlot);
          } else {
            const emptyBtn = el(
              'button',
              'nb-pitstop-tf-slot is-empty-tile'
            ) as HTMLButtonElement;
            emptyBtn.type = 'button';
            emptyBtn.setAttribute(
              'aria-label',
              `Fill empty slot ${slotIndex + 1}`
            );
            const stamp = el('span', 'nb-pitstop-tf-stamp');
            emptyBtn.appendChild(stamp);

            const onSlotTap = (): void => {
              if (tenFrameSolved || emptyBtn.dataset.filled === 'true') return;
              emptyBtn.dataset.filled = 'true';
              tappedTenFrame += 1;
              emptyBtn.classList.remove('is-empty-tile');
              emptyBtn.classList.add('is-filled-tap');
              emptyBtn.style.backgroundColor = addedColor;
              emptyBtn.style.color = getReadableBadgeTextColor(addedColor);
              stamp.textContent = String(tappedTenFrame);

              if (tappedTenFrame >= remainingSlots) {
                this.pitStopProgressPillEl.textContent = `Added: ${tappedTenFrame} / ${remainingSlots}!`;
                this.pitStopProgressPillEl.classList.add('is-complete');
              } else {
                this.pitStopProgressPillEl.textContent = `Added: ${tappedTenFrame}`;
                this.pitStopProgressPillEl.classList.remove('is-complete');
              }

              this.handlers.onTapCountStep?.(
                tappedTenFrame,
                question.correctAnswer
              );

              if (
                tappedTenFrame === remainingSlots ||
                tappedTenFrame === question.correctAnswer
              ) {
                tenFrameSolved = true;
                this.handlers.onPitStopAnswer(question.correctAnswer);
              }
            };

            emptyBtn.addEventListener('click', onSlotTap);
            this.pitStopCleanups.push(() =>
              emptyBtn.removeEventListener('click', onSlotTap)
            );
            tray.appendChild(emptyBtn);
          }
        }
        pair.appendChild(tray);
      }

      this.pitStopVisualsEl.appendChild(pair);
    } else if (isRebuildBond) {
      const targetTotal = Math.max(
        2,
        Math.min(20, Math.round(question.targetTotal ?? 10))
      );
      const filledCount = Math.max(
        1,
        Math.min(targetTotal - 1, Math.round(question.filledCount ?? 1))
      );
      const missingCount = Math.max(1, targetTotal - filledCount);
      const filledSpec = getNumberblockSpecSafe(filledCount);
      const addSpec = getNumberblockSpecSafe(missingCount);

      const solidColor =
        question.accentColor || filledSpec.primaryColor || '#29B6F6';
      const addedColor =
        addSpec.primaryColor.toLowerCase() === '#ffffff'
          ? '#E53935'
          : addSpec.primaryColor;

      // Mini summary equation header: filled + ? = target
      const bondHead = el('div', 'nb-rebuild-bond-head');
      bondHead.append(
        this.createMathChip(filledCount),
        el('span', 'nb-rebuild-bond-op', '+'),
        el('span', 'nb-rebuild-bond-qmark', '?'),
        el('span', 'nb-rebuild-bond-op', '='),
        this.createMathChip(targetTotal)
      );

      // Rebuild Block Frame (rows of 5, up to 4x5 for 20)
      const frame = el(
        'div',
        targetTotal > 10 ? 'nb-rebuild-frame is-compact' : 'nb-rebuild-frame'
      );
      let tappedMissing = 0;
      let rebuildSolved = false;

      for (let i = 0; i < targetTotal; i += 1) {
        if (i < filledCount) {
          const solidCell = el('div', 'nb-rebuild-slot is-solid');
          if (isRainbowSpec(filledCount) && filledSpec.blocks[i]) {
            solidCell.style.backgroundColor = filledSpec.blocks[i].color;
            solidCell.style.borderColor = '#ffffff';
          } else if (
            isWhiteRedBorderSpec(filledCount, solidColor) ||
            solidColor.toLowerCase() === '#ffffff'
          ) {
            solidCell.style.backgroundColor = '#ffffff';
            solidCell.style.borderColor = '#E53935';
          } else {
            solidCell.style.backgroundColor = solidColor;
            solidCell.style.borderColor = '#ffffff';
          }
          frame.appendChild(solidCell);
        } else {
          const slotBtn = el(
            'button',
            'nb-rebuild-slot is-missing-slot'
          ) as HTMLButtonElement;
          slotBtn.type = 'button';
          slotBtn.setAttribute(
            'aria-label',
            `Count missing block ${i - filledCount + 1}`
          );
          const hintSpan = el('span', 'nb-rebuild-slot-hint', '+?');
          const stampSpan = el('span', 'nb-rebuild-slot-stamp');
          slotBtn.append(hintSpan, stampSpan);

          const onSlotTap = (): void => {
            if (rebuildSolved || slotBtn.dataset.filled === 'true') return;
            slotBtn.dataset.filled = 'true';
            tappedMissing += 1;
            slotBtn.classList.remove('is-missing-slot');
            slotBtn.classList.add('is-rebuilt-lit');
            slotBtn.style.backgroundColor = addedColor;
            slotBtn.style.color = getReadableBadgeTextColor(addedColor);
            stampSpan.textContent = String(tappedMissing);

            if (tappedMissing >= missingCount) {
              this.pitStopProgressPillEl.textContent = `+${tappedMissing} / ${missingCount}! Rebuilt to ${targetTotal}!`;
              this.pitStopProgressPillEl.classList.add('is-complete');
            } else {
              this.pitStopProgressPillEl.textContent = `Slots tapped: ${tappedMissing}`;
              this.pitStopProgressPillEl.classList.remove('is-complete');
            }

            this.handlers.onTapCountStep?.(tappedMissing, missingCount);

            if (tappedMissing === missingCount) {
              rebuildSolved = true;
              this.handlers.onTapCountComplete?.(missingCount);
              this.handlers.onPitStopAnswer(question.correctAnswer);
            }
          };

          slotBtn.addEventListener('click', onSlotTap);
          this.pitStopCleanups.push(() =>
            slotBtn.removeEventListener('click', onSlotTap)
          );
          frame.appendChild(slotBtn);
        }
      }

      this.pitStopVisualsEl.append(bondHead, frame);
    } else if (
      question.visualType === 'equation' &&
      question.leftNum !== undefined &&
      question.rightNum !== undefined
    ) {
      const eqOp = question.operator === '-' ? '−' : question.operator ?? '+';
      const eq = el('div', 'nb-pitstop-eq-group');
      eq.append(
        this.createMathChip(question.leftNum),
        el('span', undefined, eqOp),
        this.createMathChip(question.rightNum),
        el('span', undefined, '='),
        el('span', undefined, '?')
      );
      this.pitStopVisualsEl.appendChild(eq);

      // Tactile counting aid row beneath the equation
      const aidsRow = el('div', 'nb-pitstop-eq-aids');
      const leftId = clampNumberblockId(question.leftNum);
      const rightId = clampNumberblockId(question.rightNum);
      const leftColor = getNumberblockSpecSafe(leftId).primaryColor;
      const rightColor = getNumberblockSpecSafe(rightId).primaryColor;

      if (question.operator === '-') {
        for (let i = 0; i < total; i += 1) {
          aidsRow.appendChild(
            makeTapBlock(leftColor, 'is-aid-sm', `Remaining block ${i + 1}`)
          );
        }
        for (let i = 0; i < question.rightNum; i += 1) {
          const ghost = el('span', 'nb-pitstop-aid-ghost', '−');
          aidsRow.appendChild(ghost);
        }
      } else if (question.operator === '×') {
        const groups = Math.min(10, Math.max(1, Math.round(question.rightNum)));
        const perGroup = Math.min(10, Math.max(1, Math.round(question.leftNum)));
        for (let g = 0; g < groups; g += 1) {
          const groupBox = el('div', 'nb-math-group-box is-pitstop');
          for (let b = 0; b < perGroup; b += 1) {
            groupBox.appendChild(
              makeTapBlock(leftColor, 'is-aid-sm', `Group ${g + 1} block ${b + 1}`)
            );
          }
          aidsRow.appendChild(groupBox);
        }
      } else if (question.operator === '÷') {
        const groups = Math.min(10, Math.max(1, Math.round(question.rightNum)));
        const perGroup = Math.max(1, Math.round(question.correctAnswer));
        for (let g = 0; g < groups; g += 1) {
          const groupBox = el('div', 'nb-math-group-box is-share is-pitstop');
          for (let b = 0; b < perGroup; b += 1) {
            groupBox.appendChild(
              makeTapBlock(leftColor, 'is-aid-sm', `Team ${g + 1} block ${b + 1}`)
            );
          }
          aidsRow.appendChild(groupBox);
        }
      } else {
        for (let i = 0; i < question.leftNum; i += 1) {
          aidsRow.appendChild(
            makeTapBlock(leftColor, 'is-aid-sm', `Left block ${i + 1}`)
          );
        }
        aidsRow.appendChild(el('span', 'nb-pitstop-aid-op', '+'));
        for (let i = 0; i < question.rightNum; i += 1) {
          aidsRow.appendChild(
            makeTapBlock(rightColor, 'is-aid-sm', `Right block ${i + 1}`)
          );
        }
      }
      this.pitStopVisualsEl.appendChild(aidsRow);
    } else if (question.visualType === 'count-wheels') {
      for (let i = 0; i < total; i += 1) {
        this.pitStopVisualsEl.appendChild(
          makeTapWheel('is-standard', `Wheel ${i + 1}`)
        );
      }
    } else {
      const spec = getNumberblockSpecSafe(total);
      for (let i = 0; i < total; i += 1) {
        const blockColor =
          isRainbowSpec(total) && spec?.blocks[i]
            ? spec.blocks[i].color
            : question.accentColor || '#29B6F6';
        this.pitStopVisualsEl.appendChild(
          makeTapBlock(blockColor, 'is-standard', `Block ${i + 1}`)
        );
      }
    }

    this.pitStopChoicesEl.replaceChildren();
    this.pitStopChoiceButtons = [];
    if (!isTapCount) {
      for (const choice of question.choices) {
        const btn = el(
          'button',
          isRebuildBond
            ? 'nb-btn nb-btn--sun nb-pitstop-choice-btn is-rebuild-choice'
            : 'nb-btn nb-btn--sun nb-pitstop-choice-btn'
        ) as HTMLButtonElement;
        btn.type = 'button';
        if (isRebuildBond) {
          const numEl = el('span', 'nb-rebuild-choice-num', String(choice));
          const stackEl = el('span', 'nb-rebuild-choice-stack');
          const choiceId = clampNumberblockId(choice);
          const choiceSpec = getNumberblockSpecSafe(choiceId);
          const stackColor =
            choiceSpec.primaryColor.toLowerCase() === '#ffffff'
              ? '#E53935'
              : choiceSpec.primaryColor;
          const previewCount = Math.min(10, Math.max(1, Math.round(choice)));
          const cols = previewCount > 5 ? 5 : previewCount;
          stackEl.style.gridTemplateColumns = `repeat(${cols}, 8px)`;
          for (let i = 0; i < previewCount; i += 1) {
            const mini = el('span', 'nb-rebuild-choice-cube');
            mini.style.backgroundColor =
              isRainbowSpec(choiceId) && choiceSpec.blocks[i]
                ? choiceSpec.blocks[i].color
                : stackColor;
            stackEl.appendChild(mini);
          }
          btn.append(numEl, stackEl);
        } else {
          btn.textContent = String(choice);
        }
        const onPick = (): void => this.handlers.onPitStopAnswer(choice);
        btn.addEventListener('click', onPick);
        this.pitStopCleanups.push(() => btn.removeEventListener('click', onPick));
        this.pitStopChoiceButtons.push(btn);
        this.pitStopChoicesEl.appendChild(btn);
      }
    }
  }

  public showPitStopFeedback(correct: boolean, message: string): void {
    this.pitStopFeedbackEl.textContent = message;
    this.pitStopFeedbackEl.className = `nb-pitstop-feedback ${
      correct ? 'is-correct' : 'is-wrong'
    }`;
  }

  public updateStickerBook(unlockedIds: StickerId[]): void {
    this.unlockedStickers = new Set(unlockedIds);
    const count = STICKER_CATALOG.filter((s) =>
      this.unlockedStickers.has(s.id)
    ).length;
    if (this.titleStickersCountEl) {
      this.titleStickersCountEl.textContent = `${count}/${STICKER_CATALOG.length}`;
    }
    if (this.stickerBackdrop?.classList.contains('is-open')) {
      this.renderStickerGrid();
    }
  }

  public showPodium(result: PodiumResult): void {
    this.podiumStarsEl.replaceChildren();
    for (let i = 1; i <= 3; i += 1) {
      const earned = i <= result.starsEarned;
      this.podiumStarsEl.appendChild(
        createStarIcon(earned ? 'nb-star-svg' : 'nb-star-svg is-dim')
      );
    }

    const showOneSurprise =
      result.isOneSurpriseWin || result.finisherNumber === 1;
    this.podiumOneBadge.classList.toggle('is-visible', showOneSurprise);

    const finisherName = getNumberWord(result.finisherNumber);
    if (showOneSurprise) {
      this.podiumTitleEl.textContent = `${finisherName} wins the Golden Trophy!`;
    } else if (result.mode === 'count-cruise') {
      this.podiumTitleEl.textContent = `Hooray! ${finisherName} counted to ${result.highestCount}!`;
    } else {
      this.podiumTitleEl.textContent = `${finisherName} finished ${formatOrdinal(
        result.place
      )}!`;
    }

    this.setPodiumTab(
      result.finisherNumber > 10 || result.highestCount > 10 ? '11-20' : '1-10'
    );

    this.podiumNewStickersEl.replaceChildren();
    const newlyUnlocked = result.newlyUnlockedStickers ?? [];
    if (newlyUnlocked.length > 0) {
      for (const id of newlyUnlocked) {
        this.unlockedStickers.add(id);
      }
      this.updateStickerBook(Array.from(this.unlockedStickers));

      const ribbonTitle = el(
        'div',
        'nb-podium-sticker-ribbon-title',
        '★ NEW STICKER UNLOCKED! ★'
      );
      const chipsRow = el('div', 'nb-podium-sticker-chips');
      for (const stickerId of newlyUnlocked) {
        const spec = STICKER_MAP[stickerId];
        if (!spec) continue;
        const chip = el('div', 'nb-podium-sticker-chip');
        const badge = el('span', 'nb-podium-sticker-chip-badge', spec.badgeText);
        badge.style.background =
          spec.id === 'count-to-ten'
            ? '#ffffff'
            : `linear-gradient(155deg, ${spec.color}, ${spec.accentColor})`;
        badge.style.color =
          spec.id === 'count-to-ten'
            ? '#E53935'
            : getReadableBadgeTextColor(spec.color);
        if (spec.id === 'count-to-ten') {
          badge.style.borderColor = '#E53935';
        }
        chip.append(badge, el('span', 'nb-podium-sticker-chip-name', spec.title));
        chipsRow.appendChild(chip);
      }
      this.podiumNewStickersEl.append(ribbonTitle, chipsRow);
      this.podiumNewStickersEl.classList.add('is-visible');
    } else {
      this.podiumNewStickersEl.classList.remove('is-visible');
    }

    this.podiumStatsEl.replaceChildren();
    if (result.mode === 'rebuild-rally') {
      this.podiumStatsEl.append(
        el('span', 'nb-stat-pill', `Rebuilt: ${result.rebuiltCount ?? 0}`),
        el('span', 'nb-stat-pill', `Perfect Dodges: ${result.perfectArches ?? 0}`),
        el('span', 'nb-stat-pill', `Blobs: ${result.blobsCollected}`)
      );
    } else {
      this.podiumStatsEl.append(
        el('span', 'nb-stat-pill', `Blobs: ${result.blobsCollected}`),
        result.mode === 'count-cruise'
          ? el('span', 'nb-stat-pill', `Counted: 1–${result.highestCount}`)
          : el('span', 'nb-stat-pill', `Math Magic: ${result.equationsSolved}`)
      );
    }
  }

  private setPodiumTab(tab: '1-10' | '11-20'): void {
    this.activePodiumTab = tab;
    this.podiumTabLowBtn.classList.toggle('is-active', tab === '1-10');
    this.podiumTabHighBtn.classList.toggle('is-active', tab === '11-20');
    this.podiumTapLabelEl.textContent =
      tab === '11-20' ? 'Tap to Count 11–20!' : 'Tap to Count 1–10!';
    for (const [id, btn] of this.podiumNumberButtons.entries()) {
      const visible = tab === '1-10' ? id <= 10 : id > 10;
      btn.classList.toggle('is-hidden', !visible);
      btn.hidden = !visible;
    }
  }

  public updateSettings(settings: ParentSettings): void {
    this.settings = { ...settings };
    this.setToggleState(this.toggleMusic, settings.musicEnabled);
    this.setToggleState(this.toggleSfx, settings.sfxEnabled);
    this.setToggleState(this.toggleVoice, settings.voiceEnabled);
    this.setToggleState(this.toggleFamilyVoice, settings.useFamilyVoice);
    this.setToggleState(this.toggleAutoSteer, settings.autoSteerAssist);
    this.setToggleState(this.togglePitStop, settings.pitStopQuizzes);
    if (this.toggleDriveThroughQuizzes) {
      this.setToggleState(
        this.toggleDriveThroughQuizzes,
        settings.driveThroughQuizzes !== false
      );
    }
    this.setToggleState(
      this.toggleDramaticSlowMo,
      Boolean(settings.dramaticSlowMo)
    );
    this.setToggleState(
      this.toggleSplitObstacles,
      settings.splitObstacles !== false
    );
    this.setToggleState(
      this.toggleRacerAbilities,
      settings.racerAbilities !== false
    );
    if (this.toggleCalmCamera) {
      this.setToggleState(this.toggleCalmCamera, Boolean(settings.calmCamera));
    }
    this.syncCalmCameraBodyClass();

    const leftHanded = Boolean(settings.leftHandedTouch);
    if (this.toggleLeftHandedTouch) {
      this.setToggleState(this.toggleLeftHandedTouch, leftHanded);
    }
    this.hudBottomEl?.classList.toggle('touch-left-handed', leftHanded);
    this.screens.playing?.classList.toggle('touch-left-handed', leftHanded);
    this.exploreUi?.setLeftHandedTouch(leftHanded);

    const activeAgeBand: AgeBand =
      settings.ageBand ??
      (settings.educationLevel === 'explorer-2-4' ? 'toddler' : 'kid');
    for (const [bandVal, btn] of this.segAgeBandButtons.entries()) {
      const isAct = activeAgeBand === bandVal;
      btn.classList.toggle('is-active', isAct);
      btn.setAttribute('aria-pressed', String(isAct));
    }
    document.body.classList.toggle('hud-age-toddler', activeAgeBand === 'toddler');
    this.exploreUi?.setAgeBand(activeAgeBand);

    const magnetStrength = Math.max(
      0,
      Math.min(100, Math.round(settings.numberMagnetStrength ?? 70))
    );
    this.magnetSlider.value = String(magnetStrength);
    let magnetTierLabel = `Off (0%)`;
    let magnetTierClass = 'is-off';
    if (magnetStrength > 75) {
      magnetTierLabel = `Strong (${magnetStrength}%)`;
      magnetTierClass = 'is-strong';
    } else if (magnetStrength > 35) {
      magnetTierLabel = `Medium (${magnetStrength}%)`;
      magnetTierClass = 'is-medium';
    } else if (magnetStrength >= 1) {
      magnetTierLabel = `Gentle (${magnetStrength}%)`;
      magnetTierClass = 'is-gentle';
    }
    this.magnetBadgeEl.textContent = magnetTierLabel;
    this.magnetBadgeEl.className = `nb-setting-value-pill ${magnetTierClass}`;

    const roamingOnes = Math.max(
      0,
      Math.min(8, Math.round(settings.roamingOnesCount ?? 3))
    );
    this.roamingOnesSlider.value = String(roamingOnes);
    this.roamingOnesBadgeEl.textContent =
      roamingOnes === 0
        ? '0 (None)'
        : roamingOnes === 8
          ? '8 (Party!)'
          : String(roamingOnes);
    this.roamingOnesBadgeEl.className =
      roamingOnes === 0
        ? 'nb-setting-value-pill is-off'
        : roamingOnes === 8
          ? 'nb-setting-value-pill is-strong'
          : 'nb-setting-value-pill is-medium';

    const exploreRoaming = Math.max(
      0,
      Math.min(20, Math.round(settings.exploreRoamingCount ?? 12))
    );
    this.exploreRoamingSlider.value = String(exploreRoaming);
    this.exploreRoamingBadgeEl.textContent =
      exploreRoaming === 0
        ? '0 (None)'
        : exploreRoaming >= 16
          ? `${exploreRoaming} (Busy!)`
          : String(exploreRoaming);
    this.exploreRoamingBadgeEl.className =
      exploreRoaming === 0
        ? 'nb-setting-value-pill is-off'
        : exploreRoaming >= 16
          ? 'nb-setting-value-pill is-strong'
          : 'nb-setting-value-pill is-medium';

    const buddyMode: ExploreBuddyCollisionMode =
      settings.exploreBuddyCollision ?? 'combine';
    for (const [modeVal, btn] of this.segExploreBuddyButtons.entries()) {
      const isAct = buddyMode === modeVal;
      btn.classList.toggle('is-active', isAct);
      btn.setAttribute('aria-pressed', String(isAct));
    }

    for (const [speedVal, btn] of this.segSpeedButtons.entries()) {
      btn.classList.toggle('is-active', settings.carSpeed === speedVal);
    }
    for (const [lenVal, btn] of this.segLengthButtons.entries()) {
      btn.classList.toggle('is-active', settings.raceLength === lenVal);
    }
    const courseLayout: CourseLayoutSetting =
      settings.courseLayout ?? 'grand-prix';
    for (const [layoutVal, btn] of this.segCourseButtons.entries()) {
      const isAct = courseLayout === layoutVal;
      btn.classList.toggle('is-active', isAct);
      btn.setAttribute('aria-pressed', String(isAct));
    }
    for (const [layoutVal, btn] of this.titleCourseButtons.entries()) {
      const isAct = courseLayout === layoutVal;
      btn.classList.toggle('is-active', isAct);
      btn.setAttribute('aria-pressed', String(isAct));
    }
    if (this.titleSubtitleEl) {
      this.titleSubtitleEl.textContent =
        COURSE_LAYOUT_SPECS[courseLayout]?.subtitle ??
        COURSE_LAYOUT_SPECS['grand-prix'].subtitle;
    }

    const archBehavior: CountArchBehavior = settings.countArchBehavior ?? 'keep';
    for (const [archVal, btn] of this.segArchButtons.entries()) {
      btn.classList.toggle('is-active', archBehavior === archVal);
    }

    const raceOps: RaceMathOpsSetting = settings.raceMathOps ?? 'add-sub';
    for (const [opVal, btn] of this.segRaceOpsButtons.entries()) {
      btn.classList.toggle('is-active', raceOps === opVal);
    }
    for (const [opVal, btn] of this.titleRaceOpsButtons.entries()) {
      const isAct = raceOps === opVal;
      btn.classList.toggle('is-active', isAct);
      btn.setAttribute('aria-pressed', String(isAct));
    }
    if (this.modeMathDescEl) {
      this.modeMathDescEl.textContent =
        raceOps === 'all-ops'
          ? 'Race all 10 cars with + − × ÷ magic!'
          : 'Race all 10 cars with fun + and − magic!';
    }

    this.segCount5.classList.toggle('is-active', settings.maxCountTarget === 5);
    this.segCount10.classList.toggle(
      'is-active',
      settings.maxCountTarget === 10
    );
    this.segCount20.classList.toggle(
      'is-active',
      settings.maxCountTarget === 20
    );

    const activeTheme: AtmosphereTheme = settings.atmosphereTheme ?? 'morning';
    for (const [themeVal, btn] of this.segAtmosphereButtons.entries()) {
      btn.classList.toggle('is-active', activeTheme === themeVal);
    }
    for (const [themeVal, btn] of this.titleThemeButtons.entries()) {
      const isAct = activeTheme === themeVal;
      btn.classList.toggle('is-active', isAct);
      btn.setAttribute('aria-pressed', String(isAct));
    }

    const activeWeather: WeatherSetting = settings.weather ?? 'clear';
    for (const [wVal, btn] of this.segWeatherButtons.entries()) {
      btn.classList.toggle('is-active', activeWeather === wVal);
    }

    this.updateGaragePowerCard();

    const activeEdu: EducationLevel = settings.educationLevel ?? 'builder-4-6';
    this.syncEducationButtons(activeEdu);

    const qualityTier: DesktopQualityTier =
      settings.desktopQuality ?? (IS_DESKTOP_EDITION ? 'ultra' : 'high');
    for (const [qVal, btn] of this.segQualityButtons.entries()) {
      btn.classList.toggle('is-active', qualityTier === qVal);
    }

    this.refreshSoundStatusUi();

    if (this.toggleDesktopTouchControls) {
      this.setToggleState(
        this.toggleDesktopTouchControls,
        Boolean(settings.showTouchControlsOnDesktop)
      );
    }

    const hudScreen = this.screens.playing;
    if (hudScreen) {
      hudScreen.classList.toggle(
        'nb-hide-touch-pads',
        IS_DESKTOP_EDITION && !settings.showTouchControlsOnDesktop
      );
    }

    if (this.activeSettingsTab === 'progress' && this.isSettingsOpen()) {
      this.refreshProgressPanel();
    }
  }

  private syncEducationButtons(activeEdu: EducationLevel): void {
    for (const [lvl, btn] of this.segEduButtons.entries()) {
      const act = activeEdu === lvl;
      btn.classList.toggle('is-active', act);
      btn.setAttribute('aria-pressed', String(act));
    }
    for (const [lvl, btn] of this.titleEduButtons.entries()) {
      const act = activeEdu === lvl;
      btn.classList.toggle('is-active', act);
      btn.setAttribute('aria-pressed', String(act));
    }
  }

  public showForkBanner(
    prompt: string,
    visualCount?: number,
    accentColor?: string
  ): void {
    this.hudForkPrompt.textContent = prompt;
    this.hudForkVisual.replaceChildren();

    const safeAccent =
      accentColor && accentColor.trim().toLowerCase() !== '#ffffff'
        ? accentColor
        : '#FFB300';
    this.hudForkBanner.style.borderColor = safeAccent;

    if (visualCount !== undefined && visualCount > 0) {
      const count = Math.max(1, Math.min(10, Math.round(visualCount)));
      const spec = getNumberblockSpecSafe(count);
      const dotColor =
        accentColor ??
        (spec.primaryColor.toLowerCase() === '#ffffff'
          ? '#E53935'
          : spec.primaryColor);

      const diceGrid = el('div', 'nb-fork-dice');
      if (count <= 6) {
        diceGrid.classList.add('is-die-3x3');
        const diceMaps: Record<number, number[]> = {
          1: [4],
          2: [0, 8],
          3: [0, 4, 8],
          4: [0, 2, 6, 8],
          5: [0, 2, 4, 6, 8],
          6: [0, 2, 3, 5, 6, 8],
        };
        const activeCells = new Set(diceMaps[count] ?? []);
        for (let i = 0; i < 9; i += 1) {
          const cell = el(
            'span',
            activeCells.has(i) ? 'nb-fork-dot is-on' : 'nb-fork-dot is-off'
          );
          if (activeCells.has(i)) {
            cell.style.backgroundColor =
              dotColor.toLowerCase() === '#ffffff' ? '#E53935' : dotColor;
          }
          diceGrid.appendChild(cell);
        }
      } else {
        diceGrid.classList.add('is-ten-dots');
        for (let i = 0; i < count; i += 1) {
          const dot = el('span', 'nb-fork-dot is-on');
          const c =
            isRainbowSpec(count) && spec.blocks[i]
              ? spec.blocks[i].color
              : dotColor;
          if (c.toLowerCase() === '#ffffff') {
            dot.style.backgroundColor = '#ffffff';
            dot.style.borderColor = '#E53935';
          } else {
            dot.style.backgroundColor = c;
          }
          diceGrid.appendChild(dot);
        }
      }
      this.hudForkVisual.appendChild(diceGrid);
      this.hudForkVisual.style.display = 'flex';
    } else {
      this.hudForkVisual.style.display = 'none';
    }

    this.hudForkBanner.classList.remove('is-visible');
    void this.hudForkBanner.offsetWidth;
    this.hudForkBanner.classList.add('is-visible');
  }

  public hideForkBanner(): void {
    if (!this.hudForkBanner) return;
    this.hudForkBanner.classList.remove('is-visible');
  }

  public dispose(): void {
    this.disposed = true;
    if (this.activeRecording) {
      void this.stopActiveRecording(false);
    }
    if (this.mathBannerTimer !== null) {
      window.clearTimeout(this.mathBannerTimer);
      this.mathBannerTimer = null;
    }
    if (this.countPopupTimer !== null) {
      window.clearTimeout(this.countPopupTimer);
      this.countPopupTimer = null;
    }
    this.hideTouchHint();
    this.hideNotice();
    this.clearCommentaryToast();
    this.hideDramaCutscene();
    this.hideForkBanner();
    this.setSpeedLines(false);
    this.setRacePaused(false);
    this.inputRouter?.popModal('settings-drawer');
    this.inputRouter?.popModal('sticker-book');
    this.inputRouter?.popModal('race-pause');
    this.inputRouter = null;
    this.focusManager.clear();
    this.clearPitStopListeners();
    this.clearHeldTouchInputs();
    document.body.classList.remove('nb-explore-active', 'calm-camera', 'hud-age-toddler');
    this.exploreUi?.dispose();
    for (const off of this.cleanups) {
      off();
    }
    this.cleanups.length = 0;
    this.segAgeBandButtons.clear();
    this.profileAgeBandBtns.clear();
    this.racerTiles.clear();
    this.podiumNumberButtons.clear();
    this.voiceSlotControls.clear();
    this.segSpeedButtons.clear();
    this.segLengthButtons.clear();
    this.segCourseButtons.clear();
    this.segArchButtons.clear();
    this.segRaceOpsButtons.clear();
    this.titleRaceOpsButtons.clear();
    this.titleEduButtons.clear();
    this.titleCourseButtons.clear();
    this.segAtmosphereButtons.clear();
    this.segWeatherButtons.clear();
    this.titleThemeButtons.clear();
    this.segQualityButtons.clear();
    this.segEduButtons.clear();
    this.settingsTabButtons.clear();
    this.settingsPanels.clear();
    this.progressSkillRows.clear();
    this.recordedBlobs.clear();
    this.root.replaceChildren();
  }

  // =========================================================================
  // Helpers
  // =========================================================================

  private clearPitStopListeners(): void {
    for (const off of this.pitStopCleanups) {
      off();
    }
    this.pitStopCleanups.length = 0;
  }

  private showTouchHintBriefly(): void {
    this.hideTouchHint();
    if (!this.hudTouchHint) return;
    this.hudTouchHint.classList.add('is-visible');
    this.touchHintTimer = window.setTimeout(() => {
      this.hudTouchHint.classList.remove('is-visible');
      this.touchHintTimer = null;
    }, 5000);
  }

  private hideTouchHint(): void {
    if (this.touchHintTimer !== null) {
      window.clearTimeout(this.touchHintTimer);
      this.touchHintTimer = null;
    }
    if (this.hudTouchHint) {
      this.hudTouchHint.classList.remove('is-visible');
    }
  }

  private showCommentaryToast(text: string): void {
    this.lastCommentary = text;
    this.hudCommentaryText.textContent = text;
    if (this.commentaryTimer !== null) {
      window.clearTimeout(this.commentaryTimer);
      this.commentaryTimer = null;
    }
    this.hudCommentaryPill.classList.remove('is-visible');
    void this.hudCommentaryPill.offsetWidth;
    this.hudCommentaryPill.classList.add('is-visible');
    this.commentaryTimer = window.setTimeout(() => {
      this.hudCommentaryPill.classList.remove('is-visible');
      this.commentaryTimer = null;
    }, 3000);
  }

  private clearCommentaryToast(): void {
    if (this.commentaryTimer !== null) {
      window.clearTimeout(this.commentaryTimer);
      this.commentaryTimer = null;
    }
    this.lastCommentary = '';
    if (this.hudCommentaryPill) {
      this.hudCommentaryPill.classList.remove('is-visible');
    }
  }

  private setToggleState(btn: HTMLButtonElement, on: boolean): void {
    btn.classList.toggle('is-on', on);
    btn.setAttribute('aria-pressed', String(on));
  }

  private clearHeldTouchInputs(): void {
    const hadDrift = this.driftPointers.size > 0;
    if (
      this.leftPointers.size > 0 ||
      this.rightPointers.size > 0 ||
      this.jumpPointers.size > 0 ||
      hadDrift
    ) {
      this.leftPointers.clear();
      this.rightPointers.clear();
      this.jumpPointers.clear();
      this.driftPointers.clear();
      this.driftTouchBtn?.classList.remove('is-pressed');
      this.jumpTouchBtn?.classList.remove('is-pressed');
      this.handlers.onTouchInput({
        left: false,
        right: false,
        jump: false,
        boost: false,
        drift: false,
      });
      if (hadDrift) {
        this.handlers.onDriftChange?.(false);
      }
    }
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
