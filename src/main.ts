import './ui/styles.css';
import { SoundEngine } from './audio/SoundEngine';
import { DEFAULT_PARENT_SETTINGS } from './data/numberblocks';
import { AssetLibrary } from './engine/AssetLibrary';
import { GameSimulation } from './engine/GameSimulation';
import { RallyKartRig } from './engine/RallyKartMesh';
import { SceneManager } from './engine/SceneManager';
import { RallyTrack } from './engine/TrackBuilder';
import { UltraWorldEnhancer } from './engine/UltraWorldEnhancer';
import { getDesktopBridge, IS_DESKTOP_EDITION } from './platform/capabilities';
import { GameMode, GameScreen, NumberblockId, ParentSettings } from './types/game';
import { UIManager } from './ui/UIManager';

declare global {
  interface Window {
    __NUMBERBLOCK_RALLY__?: {
      getScreen: () => GameScreen;
      getMode: () => GameMode;
      getSelectedRacer: () => NumberblockId;
    };
  }
}

const SETTINGS_STORAGE_KEY = 'numberblock-rally-settings-v1';

function loadSavedSettings(): ParentSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PARENT_SETTINGS };
    const rawParsed = JSON.parse(raw) as (Partial<ParentSettings> & { numberMagnet?: boolean }) | null;
    if (!rawParsed || typeof rawParsed !== 'object') {
      return { ...DEFAULT_PARENT_SETTINGS };
    }

    let magnetStrength = DEFAULT_PARENT_SETTINGS.numberMagnetStrength;
    if (typeof rawParsed.numberMagnetStrength === 'number' && Number.isFinite(rawParsed.numberMagnetStrength)) {
      magnetStrength = Math.max(0, Math.min(100, Math.round(rawParsed.numberMagnetStrength)));
    } else if (typeof rawParsed.numberMagnet === 'boolean') {
      magnetStrength = rawParsed.numberMagnet ? 70 : 0;
    }

    const roamingCount =
      typeof rawParsed.roamingOnesCount === 'number' && Number.isFinite(rawParsed.roamingOnesCount)
        ? Math.max(0, Math.min(8, Math.round(rawParsed.roamingOnesCount)))
        : DEFAULT_PARENT_SETTINGS.roamingOnesCount;

    const merged: ParentSettings = {
      ...DEFAULT_PARENT_SETTINGS,
      ...rawParsed,
      numberMagnetStrength: magnetStrength,
      roamingOnesCount: roamingCount,
      splitObstacles:
        typeof rawParsed.splitObstacles === 'boolean'
          ? rawParsed.splitObstacles
          : DEFAULT_PARENT_SETTINGS.splitObstacles,
      raceMathOps:
        rawParsed.raceMathOps === 'add-sub' || rawParsed.raceMathOps === 'all-ops'
          ? rawParsed.raceMathOps
          : DEFAULT_PARENT_SETTINGS.raceMathOps,
      courseLayout:
        rawParsed.courseLayout === 'classic' ||
        rawParsed.courseLayout === 'grand-prix' ||
        rawParsed.courseLayout === 'coaster'
          ? rawParsed.courseLayout
          : DEFAULT_PARENT_SETTINGS.courseLayout,
      racerAbilities:
        typeof rawParsed.racerAbilities === 'boolean'
          ? rawParsed.racerAbilities
          : DEFAULT_PARENT_SETTINGS.racerAbilities,
      countArchBehavior:
        rawParsed.countArchBehavior === 'off' ||
        rawParsed.countArchBehavior === 'keep' ||
        rawParsed.countArchBehavior === 'step-up' ||
        rawParsed.countArchBehavior === 'transform'
          ? rawParsed.countArchBehavior
          : DEFAULT_PARENT_SETTINGS.countArchBehavior,
      weather:
        rawParsed.weather === 'clear' || rawParsed.weather === 'sunshower'
          ? rawParsed.weather
          : DEFAULT_PARENT_SETTINGS.weather,
    };
    if (
      merged.maxCountTarget !== 5 &&
      merged.maxCountTarget !== 10 &&
      merged.maxCountTarget !== 20
    ) {
      merged.maxCountTarget = DEFAULT_PARENT_SETTINGS.maxCountTarget;
    }
    if (typeof merged.dramaticSlowMo !== 'boolean') {
      merged.dramaticSlowMo = DEFAULT_PARENT_SETTINGS.dramaticSlowMo;
    }
    if (merged.carSpeed !== 'slow' && merged.carSpeed !== 'normal' && merged.carSpeed !== 'fast') {
      merged.carSpeed = DEFAULT_PARENT_SETTINGS.carSpeed;
    }
    if (
      merged.raceLength !== 'short' &&
      merged.raceLength !== 'medium' &&
      merged.raceLength !== 'long'
    ) {
      merged.raceLength = DEFAULT_PARENT_SETTINGS.raceLength;
    }
    if (
      merged.atmosphereTheme !== 'morning' &&
      merged.atmosphereTheme !== 'sunset' &&
      merged.atmosphereTheme !== 'starlight'
    ) {
      merged.atmosphereTheme = DEFAULT_PARENT_SETTINGS.atmosphereTheme;
    }
    if (
      merged.desktopQuality !== 'ultra' &&
      merged.desktopQuality !== 'high' &&
      merged.desktopQuality !== 'balanced'
    ) {
      merged.desktopQuality = DEFAULT_PARENT_SETTINGS.desktopQuality;
    }
    if (typeof merged.showTouchControlsOnDesktop !== 'boolean') {
      merged.showTouchControlsOnDesktop = DEFAULT_PARENT_SETTINGS.showTouchControlsOnDesktop;
    }
    return merged;
  } catch {
    return { ...DEFAULT_PARENT_SETTINGS };
  }
}

function saveSettings(settings: ParentSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota or Safari private mode errors
  }
}

function bootstrap(): void {
  const canvas = document.getElementById('game-canvas');
  const uiRoot = document.getElementById('ui-root');

  if (!(canvas instanceof HTMLCanvasElement) || !(uiRoot instanceof HTMLElement)) {
    throw new Error('Numberblock Rally: Missing #game-canvas or #ui-root element.');
  }

  let currentSettings: ParentSettings = loadSavedSettings();
  const sound = new SoundEngine(currentSettings);
  let sim: GameSimulation | null = null;

  const ui = new UIManager(uiRoot, currentSettings, {
    onSelectMode: (mode) => {
      sound.unlock();
      sim?.setMode(mode);
    },
    onOpenGarage: () => {
      sound.unlock();
      sim?.openGarage();
    },
    onSelectRacer: (id) => {
      sound.unlock();
      sim?.selectRacer(id);
    },
    onCountRacerBlocks: (id) => {
      sound.unlock();
      sim?.startGarageBlockCount(id);
    },
    onCountRacerWheels: (id) => {
      sound.unlock();
      sim?.startGarageWheelCount(id);
    },
    onStartRace: () => {
      sound.unlock();
      sim?.startRace();
    },
    onBackToTitle: () => {
      sound.unlock();
      sim?.backToTitle();
    },
    onPlayAgain: () => {
      sound.unlock();
      sim?.startRace();
    },
    onPitStopAnswer: (choice) => {
      sound.unlock();
      sim?.handlePitStopAnswer(choice);
    },
    onTapCountStep: (step, total) => {
      sound.unlock();
      sim?.handleTapCountStep(step, total);
    },
    onTapCountComplete: (total) => {
      sound.unlock();
      sim?.handleTapCountComplete(total);
    },
    onPodiumTapNumber: (id) => {
      sound.unlock();
      sim?.celebratePodiumNumber(id);
    },
    onSettingsChange: (nextSettings) => {
      sound.unlock();
      currentSettings = { ...nextSettings };
      saveSettings(currentSettings);
      sim?.updateSettings(currentSettings);
    },
    onFamilyVoiceChanged: () => {
      void sound.reloadFamilyVoices();
    },
    onTestSound: () => {
      sound.playTestChime();
    },
    onUnlockAudio: () => {
      sound.unlock();
    },
    onTouchInput: (patch) => {
      sound.unlock();
      sim?.setTouchInput(patch);
    },
    onTriggerPower: () => {
      sound.unlock();
      sim?.triggerActivePower();
    },
    onPauseToggle: () => {
      sim?.togglePause();
    },
  });

  let disposed = false;
  sim = new GameSimulation(canvas, ui, sound, currentSettings);
  sim.start();

  // Non-blocking AAA 3D asset preloading (procedural fallbacks render frame 0 instantly!)
  void AssetLibrary.preloadAll();
  AssetLibrary.onReady(() => {
    if (disposed) return;
    SceneManager.applyLoadedHdrisToAll();
    RallyTrack.refreshAllActivePbrAndProps();
    UltraWorldEnhancer.refreshAllActivePbr();
    const screen = sim?.getScreen();
    if (screen === 'title' || screen === 'garage') {
      RallyKartRig.refreshAllActiveKarts();
    }
  });

  // Lightweight QA / debug inspection hook
  window.__NUMBERBLOCK_RALLY__ = {
    getScreen: () => sim?.getScreen() ?? 'title',
    getMode: () => sim?.getMode() ?? 'count-cruise',
    getSelectedRacer: () => sim?.getSelectedRacer() ?? 4,
  };

  // Unlock Web Audio on first user interaction across desktop, touch & Safari
  const unlockAudio = (): void => {
    sound.unlock();
  };
  const unlockEvents = ['pointerdown', 'click', 'touchstart', 'touchend', 'keydown'] as const;
  for (const evt of unlockEvents) {
    window.addEventListener(evt, unlockAudio, { capture: true, passive: true });
  }

  const toggleFullscreen = async (): Promise<void> => {
    const bridge = getDesktopBridge();
    if (bridge) {
      await bridge.toggleFullscreen().catch(() => false);
      return;
    }
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen?.();
      } else {
        await document.exitFullscreen?.();
      }
    } catch {
      // Ignore browser fullscreen permission restrictions
    }
  };

  const triggerPhotoModeHook = (): void => {
    const photoSim = sim as unknown as { togglePhotoMode?: () => void } | null;
    photoSim?.togglePhotoMode?.();
  };

  // Global keyboard controls (steering, jumping, drift, photo mode, fullscreen, garage quick-select 1..9 & 0->10, Escape)
  const onKeyDown = (e: KeyboardEvent): void => {
    if (!sim) return;
    const screen = sim.getScreen();

    switch (e.code) {
      case 'ArrowLeft':
      case 'KeyA':
        sim.setKeyboardInput({ left: true });
        break;
      case 'ArrowRight':
      case 'KeyD':
        sim.setKeyboardInput({ right: true });
        break;
      case 'Space':
      case 'ArrowUp':
      case 'KeyW':
        if (screen === 'playing' || screen === 'countdown') {
          e.preventDefault();
        }
        sim.setKeyboardInput({ jump: true, boost: true });
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        sim.setKeyboardInput({ drift: true });
        break;
      case 'KeyE':
      case 'KeyF':
        if (screen === 'playing' || screen === 'countdown') {
          e.preventDefault();
        }
        sim.setKeyboardInput({ power: true });
        break;
      case 'KeyP':
        if (IS_DESKTOP_EDITION && !e.repeat && (screen === 'playing' || screen === 'countdown')) {
          e.preventDefault();
          triggerPhotoModeHook();
        }
        break;
      case 'F11':
        if (!e.repeat) {
          e.preventDefault();
          void toggleFullscreen();
        }
        break;
      case 'Escape':
        if (screen === 'garage') {
          sim.backToTitle();
        } else if (screen === 'playing' || screen === 'countdown') {
          sim.togglePause();
        }
        break;
      default:
        break;
    }

    if (screen === 'garage') {
      const digitMap: Record<string, NumberblockId> = {
        Digit1: 1,
        Digit2: 2,
        Digit3: 3,
        Digit4: 4,
        Digit5: 5,
        Digit6: 6,
        Digit7: 7,
        Digit8: 8,
        Digit9: 9,
        Digit0: 10,
      };
      const picked = digitMap[e.code];
      if (picked !== undefined) {
        sim.selectRacer(picked);
      }
    }
  };

  const onKeyUp = (e: KeyboardEvent): void => {
    if (!sim) return;
    switch (e.code) {
      case 'ArrowLeft':
      case 'KeyA':
        sim.setKeyboardInput({ left: false });
        break;
      case 'ArrowRight':
      case 'KeyD':
        sim.setKeyboardInput({ right: false });
        break;
      case 'Space':
      case 'ArrowUp':
      case 'KeyW':
        sim.setKeyboardInput({ jump: false, boost: false });
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        sim.setKeyboardInput({ drift: false });
        break;
      case 'KeyE':
      case 'KeyF':
        sim.setKeyboardInput({ power: false });
        break;
      default:
        break;
    }
  };

  const onBlur = (): void => {
    sim?.setKeyboardInput({
      left: false,
      right: false,
      jump: false,
      boost: false,
      drift: false,
      power: false,
      steerAnalog: 0,
    });
    sim?.setTouchInput({ dragSteerX: null });
  };

  // Direct 3D canvas tap & 1-finger drag-to-steer for Ages 2-4 tactile play
  let activePointerId: number | null = null;
  let pointerStartX = 0;
  let pointerStartY = 0;
  let pointerStartTime = 0;
  let pointerDragging = false;

  const mapPointerToDragSteer = (clientX: number): number => {
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(1, rect.width || window.innerWidth);
    const norm = ((clientX - rect.left) / width) * 2 - 1;
    return Math.max(-1, Math.min(1, norm));
  };

  const onCanvasPointerDown = (e: PointerEvent): void => {
    sound.unlock();
    if (!sim || activePointerId !== null) return;
    activePointerId = e.pointerId;
    pointerStartX = e.clientX;
    pointerStartY = e.clientY;
    pointerStartTime = performance.now();
    pointerDragging = false;
  };

  const onCanvasPointerMove = (e: PointerEvent): void => {
    if (!sim || activePointerId !== e.pointerId) return;
    if (sim.getScreen() !== 'playing') return;

    const dx = e.clientX - pointerStartX;
    if (!pointerDragging && Math.abs(dx) > 12) {
      pointerDragging = true;
    }
    if (pointerDragging) {
      sim.setTouchInput({ dragSteerX: mapPointerToDragSteer(e.clientX) });
    }
  };

  const onCanvasPointerEnd = (e: PointerEvent): void => {
    if (!sim || activePointerId !== e.pointerId) return;
    const dx = e.clientX - pointerStartX;
    const dy = e.clientY - pointerStartY;
    const dist = Math.hypot(dx, dy);
    const duration = performance.now() - pointerStartTime;
    const wasDragging = pointerDragging;

    activePointerId = null;
    pointerDragging = false;
    sim.setTouchInput({ dragSteerX: null });

    if (e.type === 'pointerup' && !wasDragging && dist < 14 && duration < 350) {
      sim.handleCanvasTap(e.clientX, e.clientY);
    }
  };

  const onResize = (): void => {
    sim?.resize();
  };

  canvas.addEventListener('pointerdown', onCanvasPointerDown);
  canvas.addEventListener('pointermove', onCanvasPointerMove);
  canvas.addEventListener('pointerup', onCanvasPointerEnd);
  canvas.addEventListener('pointercancel', onCanvasPointerEnd);

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  window.visualViewport?.addEventListener('resize', onResize);

  window.addEventListener('beforeunload', () => {
    disposed = true;
    canvas.removeEventListener('pointerdown', onCanvasPointerDown);
    canvas.removeEventListener('pointermove', onCanvasPointerMove);
    canvas.removeEventListener('pointerup', onCanvasPointerEnd);
    canvas.removeEventListener('pointercancel', onCanvasPointerEnd);
    for (const evt of unlockEvents) {
      window.removeEventListener(evt, unlockAudio, { capture: true });
    }
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('orientationchange', onResize);
    window.visualViewport?.removeEventListener('resize', onResize);
    sim?.dispose();
    ui.dispose();
    sound.dispose();
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
  bootstrap();
}
