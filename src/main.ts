import './ui/styles.css';
import { SoundEngine, VoiceEventRecord } from './audio/SoundEngine';
import { mathProgressStore } from './data/mathProgressStore';
import { DEFAULT_PARENT_SETTINGS } from './data/numberblocks';
import { AssetLibrary } from './engine/AssetLibrary';
import { GameSimulation } from './engine/GameSimulation';
import { RallyKartRig } from './engine/RallyKartMesh';
import { SceneManager } from './engine/SceneManager';
import { RallyTrack } from './engine/TrackBuilder';
import { UltraWorldEnhancer } from './engine/UltraWorldEnhancer';
import { getDesktopBridge, IS_DESKTOP_EDITION } from './platform/capabilities';
import {
  EducationLevel,
  ExploreHudState,
  GameMode,
  GameScreen,
  MathProgressSummary,
  NumberblockId,
  ParentSettings,
} from './types/game';
import { UIHandlers, UIManager } from './ui/UIManager';

type SimWithExplore = GameSimulation & {
  getPlayerNormalizedLane?: () => number;
  getExploreState?: () => ExploreHudState | null;
  toggleExploreVehicle?: () => void;
  triggerExploreInteract?: () => void;
  summonExploreKart?: () => void;
  answerExplorePuzzle?: (choice: number) => void;
  closeExplorePuzzle?: () => void;
  morphExploreNumber?: (target: NumberblockId) => void;
  closeExploreMorphPad?: () => void;
  setExploreMorphMinimized?: (minimized: boolean) => void;
  setExploreEducationLevel?: (level: EducationLevel) => void;
  splitExploreNumber?: () => void;
  cycleExploreSuperRectangle?: () => void;
  setExploreLayout?: (cols: number, rows: number) => void;
  speakExplorePuzzlePrompt?: () => void;
  speakExploreNumber?: (num: number) => void;
  triggerExploreCountAlong?: () => void;
  setExploreWorldMapOpen?: (open: boolean) => void;
  toggleExploreWorldMap?: () => void;
  teleportExploreTo?: (targetId: string) => boolean;
  resetExploreProgress?: () => void;
  getProgressSummary?: () => MathProgressSummary;
};

type UIHandlersWithExplore = UIHandlers & {
  onExploreToggleVehicle?: () => void;
  onExploreInteract?: () => void;
  onExploreSummonKart?: () => void;
  onExploreAnswerPuzzle?: (choice: number) => void;
  onExploreClosePuzzle?: () => void;
  onExploreMorphNumber?: (target: NumberblockId) => void;
  onExploreCloseMorphPad?: () => void;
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
};

declare global {
  interface Window {
    __NUMBERBLOCK_RALLY__?: {
      getScreen: () => GameScreen;
      getMode: () => GameMode;
      getSelectedRacer: () => NumberblockId;
      getPlayerLane: () => number;
      getExploreState: () => ExploreHudState | null;
      getProgressSummary: () => MathProgressSummary | null;
      getLastVoiceEvent?: () => VoiceEventRecord | null;
      toggleWorldMap?: (open?: boolean) => void;
      teleportExplore?: (targetId: string) => boolean;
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
    if (
      merged.educationLevel !== 'explorer-2-4' &&
      merged.educationLevel !== 'builder-4-6' &&
      merged.educationLevel !== 'master-6-8'
    ) {
      merged.educationLevel = DEFAULT_PARENT_SETTINGS.educationLevel;
    }
    merged.exploreRoamingCount =
      typeof rawParsed.exploreRoamingCount === 'number' &&
      Number.isFinite(rawParsed.exploreRoamingCount)
        ? Math.max(0, Math.min(20, Math.round(rawParsed.exploreRoamingCount)))
        : DEFAULT_PARENT_SETTINGS.exploreRoamingCount;
    if (
      merged.exploreBuddyCollision !== 'combine' &&
      merged.exploreBuddyCollision !== 'ask' &&
      merged.exploreBuddyCollision !== 'bounce' &&
      merged.exploreBuddyCollision !== 'wave'
    ) {
      merged.exploreBuddyCollision = DEFAULT_PARENT_SETTINGS.exploreBuddyCollision;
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
  let sim: SimWithExplore | null = null;

  const uiHandlers: UIHandlersWithExplore = {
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
      sound.unlock();
      sim?.togglePause();
    },
    onExploreToggleVehicle: () => {
      sound.unlock();
      sim?.toggleExploreVehicle?.();
    },
    onExploreInteract: () => {
      sound.unlock();
      sim?.triggerExploreInteract?.();
    },
    onExploreSummonKart: () => {
      sound.unlock();
      sim?.summonExploreKart?.();
    },
    onExploreAnswerPuzzle: (choice) => {
      sound.unlock();
      sim?.answerExplorePuzzle?.(choice);
    },
    onExploreClosePuzzle: () => {
      sound.unlock();
      sim?.closeExplorePuzzle?.();
    },
    onExploreMorphNumber: (target) => {
      sound.unlock();
      sim?.morphExploreNumber?.(target);
    },
    onExploreCloseMorphPad: () => {
      sound.unlock();
      sim?.closeExploreMorphPad?.();
    },
    onExploreMorphMinimizedChange: (minimized) => {
      sim?.setExploreMorphMinimized?.(minimized);
    },
    onExploreSetEducationLevel: (level) => {
      sound.unlock();
      currentSettings = { ...currentSettings, educationLevel: level };
      saveSettings(currentSettings);
      sim?.updateSettings(currentSettings);
      sim?.setExploreEducationLevel?.(level);
    },
    onExploreOpenGarage: () => {
      sound.unlock();
      sim?.openGarage();
    },
    onExploreSplit: () => {
      sound.unlock();
      sim?.splitExploreNumber?.();
    },
    onExploreReshapeLayout: (cols, rows) => {
      sound.unlock();
      sim?.setExploreLayout?.(cols, rows);
    },
    onExploreSpeakPrompt: () => {
      sound.unlock();
      sim?.speakExplorePuzzlePrompt?.();
    },
    onExploreSpeakNumber: (num) => {
      sound.unlock();
      sim?.speakExploreNumber?.(num);
    },
    onExploreTriggerCountAlong: () => {
      sound.unlock();
      sim?.triggerExploreCountAlong?.();
    },
    onExploreToggleWorldMap: (open) => {
      sound.unlock();
      if (open === undefined) {
        sim?.toggleExploreWorldMap?.();
      } else {
        sim?.setExploreWorldMapOpen?.(open);
      }
    },
    onExploreTeleport: (targetId) => {
      sound.unlock();
      sim?.teleportExploreTo?.(targetId);
    },
    onResetIslandProgress: () => {
      sound.unlock();
      sim?.resetExploreProgress?.();
    },
    onGetProgressSummary: () =>
      sim?.getProgressSummary?.() ?? mathProgressStore.getSummary(),
  };

  const ui = new UIManager(uiRoot, currentSettings, uiHandlers);

  let disposed = false;
  sim = new GameSimulation(canvas, ui, sound, currentSettings) as SimWithExplore;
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
    getPlayerLane: () => sim?.getPlayerNormalizedLane?.() ?? 0,
    getExploreState: () => sim?.getExploreState?.() ?? null,
    getProgressSummary: () => sim?.getProgressSummary?.() ?? null,
    getLastVoiceEvent: () => sound.getLastVoiceEvent(),
    toggleWorldMap: (open) => {
      if (open === undefined) {
        sim?.toggleExploreWorldMap?.();
      } else {
        sim?.setExploreWorldMapOpen?.(open);
      }
    },
    teleportExplore: (targetId) => sim?.teleportExploreTo?.(targetId) ?? false,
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

  // Global keyboard controls (steering, Explore movement/actions, jumping, drift, photo mode, fullscreen, garage quick-select 1..9 & 0->10, Escape)
  const heldKeys = new Set<string>();

  const computeMoveAnalogY = (): number => {
    const fwd = heldKeys.has('ArrowUp') || heldKeys.has('KeyW');
    const back = heldKeys.has('ArrowDown') || heldKeys.has('KeyS');
    return (fwd ? 1 : 0) + (back ? -1 : 0);
  };

  const computeMorphStep = (): -1 | 0 | 1 => {
    const down = heldKeys.has('KeyQ');
    const up = heldKeys.has('KeyR');
    if (down && !up) return -1;
    if (up && !down) return 1;
    return 0;
  };

  const onKeyDown = (e: KeyboardEvent): void => {
    if (!sim) return;
    const screen = sim.getScreen();
    const isExplore = sim.getMode() === 'explore';
    const exploreState = isExplore ? (sim.getExploreState?.() ?? null) : null;
    const puzzleOpen = Boolean(exploreState?.activePuzzle);
    const morphPadOpen = Boolean(exploreState?.morphPadOpen);
    const worldMapOpen = Boolean(exploreState?.worldMapOpen);

    heldKeys.add(e.code);

    if (isExplore) {
      if (
        (screen === 'playing' || screen === 'countdown') &&
        (e.code === 'ArrowUp' ||
          e.code === 'ArrowDown' ||
          e.code === 'ArrowLeft' ||
          e.code === 'ArrowRight' ||
          e.code === 'KeyW' ||
          e.code === 'KeyS' ||
          e.code === 'Space' ||
          e.code === 'Tab')
      ) {
        e.preventDefault();
      }

      if (puzzleOpen && !e.repeat && screen === 'playing') {
        const choiceDigitMap: Record<string, number> = {
          Digit1: 0,
          Digit2: 1,
          Digit3: 2,
          Digit4: 3,
        };
        const choiceIdx = choiceDigitMap[e.code];
        if (choiceIdx !== undefined) {
          const choice = exploreState?.activePuzzle?.choices[choiceIdx];
          if (choice !== undefined) {
            e.preventDefault();
            sim.answerExplorePuzzle?.(choice);
            return;
          }
        }
      }

      switch (e.code) {
        case 'ArrowLeft':
        case 'KeyA':
        case 'ArrowRight':
        case 'KeyD':
        case 'ArrowUp':
        case 'KeyW':
        case 'ArrowDown':
        case 'KeyS':
          sim.setKeyboardInput({
            left: heldKeys.has('ArrowLeft') || heldKeys.has('KeyA'),
            right: heldKeys.has('ArrowRight') || heldKeys.has('KeyD'),
            forward: heldKeys.has('ArrowUp') || heldKeys.has('KeyW'),
            backward: heldKeys.has('ArrowDown') || heldKeys.has('KeyS'),
            moveAnalogY: computeMoveAnalogY(),
          });
          break;
        case 'Space':
          sim.setKeyboardInput({ jump: true, boost: false });
          break;
        case 'ShiftLeft':
        case 'ShiftRight':
          sim.setKeyboardInput({ drift: true });
          break;
        case 'KeyE':
        case 'KeyF':
          if (!e.repeat && screen === 'playing') {
            e.preventDefault();
            sim.triggerExploreInteract?.();
          }
          break;
        case 'KeyC':
          if (!e.repeat && screen === 'playing') {
            e.preventDefault();
            sim.summonExploreKart?.();
          }
          break;
        case 'KeyX':
          if (!e.repeat && screen === 'playing' && !puzzleOpen && !morphPadOpen && !worldMapOpen) {
            e.preventDefault();
            sim.splitExploreNumber?.();
          }
          break;
        case 'KeyV':
          if (!e.repeat && screen === 'playing') {
            e.preventDefault();
            sim.cycleExploreSuperRectangle?.();
          }
          break;
        case 'Tab':
          if (!e.repeat && screen === 'playing') {
            e.preventDefault();
            sim.toggleExploreWorldMap?.();
          }
          break;
        case 'KeyQ':
        case 'KeyR':
          sim.setKeyboardInput({ morphStep: computeMorphStep() });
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
          } else if (worldMapOpen) {
            sim.setExploreWorldMapOpen?.(false);
          } else if (puzzleOpen) {
            sim.closeExplorePuzzle?.();
          } else if (morphPadOpen) {
            sim.closeExploreMorphPad?.();
          } else if (screen === 'playing' || screen === 'countdown') {
            sim.togglePause();
          }
          break;
        default:
          break;
      }
    } else {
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
    heldKeys.delete(e.code);
    const isExplore = sim.getMode() === 'explore';

    if (isExplore) {
      switch (e.code) {
        case 'ArrowLeft':
        case 'KeyA':
        case 'ArrowRight':
        case 'KeyD':
        case 'ArrowUp':
        case 'KeyW':
        case 'ArrowDown':
        case 'KeyS':
          sim.setKeyboardInput({
            left: heldKeys.has('ArrowLeft') || heldKeys.has('KeyA'),
            right: heldKeys.has('ArrowRight') || heldKeys.has('KeyD'),
            forward: heldKeys.has('ArrowUp') || heldKeys.has('KeyW'),
            backward: heldKeys.has('ArrowDown') || heldKeys.has('KeyS'),
            moveAnalogY: computeMoveAnalogY(),
          });
          break;
        case 'Space':
          sim.setKeyboardInput({ jump: false, boost: false });
          break;
        case 'ShiftLeft':
        case 'ShiftRight':
          sim.setKeyboardInput({
            drift: heldKeys.has('ShiftLeft') || heldKeys.has('ShiftRight'),
          });
          break;
        case 'KeyE':
        case 'KeyF':
          sim.setKeyboardInput({ power: false });
          break;
        case 'KeyQ':
        case 'KeyR':
          sim.setKeyboardInput({ morphStep: computeMorphStep() });
          break;
        default:
          break;
      }
      return;
    }

    switch (e.code) {
      case 'ArrowLeft':
      case 'KeyA':
        sim.setKeyboardInput({
          left: heldKeys.has('ArrowLeft') || heldKeys.has('KeyA'),
        });
        break;
      case 'ArrowRight':
      case 'KeyD':
        sim.setKeyboardInput({
          right: heldKeys.has('ArrowRight') || heldKeys.has('KeyD'),
        });
        break;
      case 'Space':
      case 'ArrowUp':
      case 'KeyW': {
        const heldJump =
          heldKeys.has('Space') || heldKeys.has('ArrowUp') || heldKeys.has('KeyW');
        sim.setKeyboardInput({
          jump: heldJump,
          boost: heldJump,
          forward: false,
          moveAnalogY: 0,
        });
        break;
      }
      case 'ArrowDown':
      case 'KeyS':
        sim.setKeyboardInput({ backward: false, moveAnalogY: 0 });
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        sim.setKeyboardInput({
          drift: heldKeys.has('ShiftLeft') || heldKeys.has('ShiftRight'),
        });
        break;
      case 'KeyE':
      case 'KeyF':
        sim.setKeyboardInput({
          power: heldKeys.has('KeyE') || heldKeys.has('KeyF'),
        });
        break;
      case 'KeyQ':
      case 'KeyR':
        sim.setKeyboardInput({ morphStep: 0 });
        break;
      default:
        break;
    }
  };

  const onBlur = (): void => {
    heldKeys.clear();
    sim?.setKeyboardInput({
      left: false,
      right: false,
      forward: false,
      backward: false,
      moveAnalogY: 0,
      jump: false,
      boost: false,
      drift: false,
      power: false,
      interact: false,
      summonKart: false,
      morphStep: 0,
      steerAnalog: 0,
    });
    sim?.setTouchInput({ dragSteerX: null, dragMoveY: null, steerAnalog: 0 });
  };

  // Direct 3D canvas tap & relative 1-finger swipe-to-steer / Explore virtual thumbstick
  let activePointerId: number | null = null;
  let pointerStartX = 0;
  let pointerStartY = 0;
  let dragAnchorX = 0;
  let dragAnchorY = 0;
  let dragAnchorLaneNorm = 0;
  let pointerStartTime = 0;
  let pointerDragging = false;

  const onCanvasPointerDown = (e: PointerEvent): void => {
    sound.unlock();
    if (!sim || activePointerId !== null) return;
    activePointerId = e.pointerId;
    pointerStartX = e.clientX;
    pointerStartY = e.clientY;
    dragAnchorX = e.clientX;
    dragAnchorY = e.clientY;
    dragAnchorLaneNorm = sim.getPlayerNormalizedLane?.() ?? 0;
    pointerStartTime = performance.now();
    pointerDragging = false;
  };

  const onCanvasPointerMove = (e: PointerEvent): void => {
    if (!sim || activePointerId !== e.pointerId) return;
    if (sim.getScreen() !== 'playing') return;

    if (sim.getMode() === 'explore') {
      const exploreState = sim.getExploreState?.();
      if (exploreState && (exploreState.activePuzzle || exploreState.morphPadOpen)) {
        if (pointerDragging) {
          pointerDragging = false;
          sim.setTouchInput({ dragSteerX: null, dragMoveY: null, steerAnalog: 0 });
        }
        return;
      }

      const dx = e.clientX - dragAnchorX;
      const dy = e.clientY - dragAnchorY;
      if (!pointerDragging && Math.hypot(dx, dy) > 12) {
        pointerDragging = true;
      }
      if (pointerDragging) {
        const steerAnalog = Math.max(-1, Math.min(1, dx / 90));
        const dragMoveY = Math.max(-1, Math.min(1, -dy / 90));
        sim.setTouchInput({ steerAnalog, dragMoveY });
      }
      return;
    }

    if (!pointerDragging && Math.abs(e.clientX - pointerStartX) > 10) {
      pointerDragging = true;
      dragAnchorLaneNorm = sim.getPlayerNormalizedLane?.() ?? dragAnchorLaneNorm;
    }
    if (pointerDragging) {
      const rect = canvas.getBoundingClientRect();
      const dragSpan = Math.max(
        150,
        Math.min((rect.width || window.innerWidth) * 0.48, 360)
      );
      let rawTarget = dragAnchorLaneNorm + (e.clientX - dragAnchorX) / dragSpan;
      if (rawTarget > 1) {
        dragAnchorX = e.clientX;
        dragAnchorLaneNorm = 1;
        rawTarget = 1;
      } else if (rawTarget < -1) {
        dragAnchorX = e.clientX;
        dragAnchorLaneNorm = -1;
        rawTarget = -1;
      }
      sim.setTouchInput({ dragSteerX: Math.max(-1, Math.min(1, rawTarget)) });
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
    sim.setTouchInput({ dragSteerX: null, dragMoveY: null, steerAnalog: 0 });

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
