import '@fontsource/fredoka/500.css';
import '@fontsource/fredoka/600.css';
import '@fontsource/fredoka/700.css';
import '@fontsource/nunito/600.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import './ui/styles.css';
import { SoundEngine, VoiceEventRecord } from './audio/SoundEngine';
import { mathProgressStore } from './data/mathProgressStore';
import { DEFAULT_PARENT_SETTINGS } from './data/numberblocks';
import { AssetLibrary } from './engine/AssetLibrary';
import { GameSimulation } from './engine/GameSimulation';
import { InputRouter, isInteractiveControl } from './engine/InputRouter';
import { RallyKartRig } from './engine/RallyKartMesh';
import { SceneManager } from './engine/SceneManager';
import { RallyTrack } from './engine/TrackBuilder';
import { UltraWorldEnhancer } from './engine/UltraWorldEnhancer';
import { getDesktopBridge, IS_DESKTOP_EDITION } from './platform/capabilities';
import {
  ChildProfile,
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
    if (typeof merged.calmCamera !== 'boolean') {
      merged.calmCamera = DEFAULT_PARENT_SETTINGS.calmCamera;
    }
    if (merged.ageBand !== 'toddler' && merged.ageBand !== 'kid') {
      merged.ageBand = DEFAULT_PARENT_SETTINGS.ageBand;
    }
    if (typeof merged.leftHandedTouch !== 'boolean') {
      merged.leftHandedTouch = DEFAULT_PARENT_SETTINGS.leftHandedTouch;
    }
    if (typeof merged.driveThroughQuizzes !== 'boolean') {
      merged.driveThroughQuizzes = DEFAULT_PARENT_SETTINGS.driveThroughQuizzes;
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
      void AssetLibrary.loadModeAssets(mode);
    },
    onOpenGarage: () => {
      sound.unlock();
      sim?.openGarage();
      void AssetLibrary.loadModeAssets('garage');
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
      const targetMode = sim?.getMode() ?? 'count-cruise';
      void AssetLibrary.loadModeAssets(targetMode);
      sim?.startRace();
    },
    onBackToTitle: () => {
      sound.unlock();
      sim?.backToTitle();
    },
    onPlayAgain: () => {
      sound.unlock();
      const targetMode = sim?.getMode() ?? 'count-cruise';
      void AssetLibrary.loadModeAssets(targetMode);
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
    onSettingsOpenChange: (open) => {
      sim?.setPauseReason('settings', open);
    },
    onRacePauseResume: () => {
      sound.unlock();
      sim?.setPauseReason('user', false);
    },
    onRacePauseRestart: () => {
      sound.unlock();
      sim?.setPauseReason('user', false);
      sim?.startRace();
    },
    onRacePauseExitToMenu: () => {
      sound.unlock();
      sim?.setPauseReason('user', false);
      sim?.openGarage();
    },
    onDriftChange: (active) => {
      sound.unlock();
      sim?.setTouchInput({ drift: active });
    },
    onResetMasteryProgress: () => {
      sound.unlock();
      sim?.resetMasteryProgress();
    },
    onChildProfileChange: (profile: ChildProfile) => {
      sound.unlock();
      sim?.handleChildProfileChange(profile);
    },
    onExplorePauseChange: (paused) => {
      sim?.setPauseReason('user', paused);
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
  const inputRouter = new InputRouter();
  ui.setInputRouter(inputRouter);

  let disposed = false;
  sim = new GameSimulation(canvas, ui, sound, currentSettings) as SimWithExplore;
  sim.start();

  const sceneManager = sim.getSceneManager();

  // Fix B13: WebGL context loss / restoration handling with friendly notice & clean pause
  const unsubContextLost = sceneManager.onContextLost(() => {
    if (disposed) return;
    sim?.setPauseReason('hidden', true);
    sound.suspendForBackground();
    ui.showNotice(
      'Graphics paused briefly while your screen resets — hang tight!',
      'warn'
    );
  });
  const unsubContextRestored = sceneManager.onContextRestored(() => {
    if (disposed) return;
    if (!document.hidden) {
      sim?.setPauseReason('hidden', false);
      sound.resumeFromBackground();
    }
    SceneManager.applyLoadedHdrisToAll();
    RallyTrack.refreshAllActivePbrAndProps();
    UltraWorldEnhancer.refreshAllActivePbr();
    RallyKartRig.refreshAllActiveKarts();
    ui.showNotice('Graphics restored! Ready to keep rolling!', 'success');
  });

  // Fix B17: Pause cleanly and suspend audio whenever the tab/window is backgrounded
  const onVisibilityChange = (): void => {
    if (disposed || !sim) return;
    if (document.hidden) {
      sim.setPauseReason('hidden', true);
      sound.suspendForBackground();
    } else if (!sceneManager.isContextLost()) {
      sim.setPauseReason('hidden', false);
      sound.resumeFromBackground();
    }
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  // Non-blocking tiered AAA 3D asset loading + seamless hot-swap for already-active rigs
  let pendingHdriRefresh = false;
  let pendingPbrRefresh = false;
  let pendingModelRefresh = false;
  let upgradeFlushRaf: number | null = null;

  const scheduleUpgradeFlush = (): void => {
    if (upgradeFlushRaf !== null || disposed) return;
    upgradeFlushRaf = window.requestAnimationFrame(() => {
      upgradeFlushRaf = null;
      if (disposed) return;
      if (pendingHdriRefresh) {
        pendingHdriRefresh = false;
        SceneManager.applyLoadedHdrisToAll();
      }
      if (pendingPbrRefresh) {
        pendingPbrRefresh = false;
        RallyTrack.refreshAllActivePbrAndProps();
        UltraWorldEnhancer.refreshAllActivePbr();
      }
      if (pendingModelRefresh) {
        pendingModelRefresh = false;
        RallyTrack.refreshAllActivePbrAndProps();
        RallyKartRig.refreshAllActiveKarts();
      }
    });
  };

  const unsubAssetUpgraded = AssetLibrary.onAssetUpgraded((ev) => {
    if (disposed) return;
    if (ev.kind === 'hdri') pendingHdriRefresh = true;
    else if (ev.kind === 'pbr') pendingPbrRefresh = true;
    else if (ev.kind === 'model') pendingModelRefresh = true;
    if (pendingHdriRefresh || pendingPbrRefresh || pendingModelRefresh) {
      scheduleUpgradeFlush();
    }
  });

  const unsubAssetReady = AssetLibrary.onReady(() => {
    if (disposed) return;
    pendingHdriRefresh = true;
    pendingPbrRefresh = true;
    pendingModelRefresh = true;
    scheduleUpgradeFlush();
  });

  void AssetLibrary.preloadCritical();
  AssetLibrary.scheduleIdlePrefetch();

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

  const syncP2Keyboard = (): void => {
    if (!sim) return;
    sim.setCoopP2KeyboardInput({
      left: heldKeys.has('KeyJ'),
      right: heldKeys.has('KeyL'),
      forward: heldKeys.has('KeyI'),
      backward: heldKeys.has('KeyK'),
      jump: heldKeys.has('KeyU'),
    });
  };

  const onKeyDown = (e: KeyboardEvent): boolean | void => {
    if (!sim) return false;
    const screen = sim.getScreen();
    const isExplore = sim.isExploreMode();
    const puzzleOpen = isExplore && sim.isExplorePuzzleOpen();
    const morphPadOpen = isExplore && sim.isExploreMorphPadOpen();
    const worldMapOpen = isExplore && sim.isExploreWorldMapOpen();
    const interactiveTarget = isInteractiveControl(e.target);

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
          (!interactiveTarget && (e.code === 'Space' || e.code === 'Tab')))
      ) {
        e.preventDefault();
      }

      // Note: Explore puzzle digit keys (Digit1..Digit4) are owned exclusively by
      // ExploreUI's modal key handler on InputRouter (fixes B3 double-counting).

      // Drop-In 2P Co-Op Explore keyboard controls (IJKL movement + U hop/assist)
      if (
        screen === 'playing' &&
        !puzzleOpen &&
        !morphPadOpen &&
        !worldMapOpen &&
        (e.code === 'KeyI' ||
          e.code === 'KeyJ' ||
          e.code === 'KeyK' ||
          e.code === 'KeyL' ||
          e.code === 'KeyU')
      ) {
        syncP2Keyboard();
        return true;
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
          if (!interactiveTarget) {
            sim.setKeyboardInput({ jump: true, boost: false });
          }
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
          if (!interactiveTarget && !e.repeat && screen === 'playing') {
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
          if (!e.repeat) {
            if (screen === 'garage') {
              sim.backToTitle();
              return true;
            } else if (worldMapOpen) {
              sim.setExploreWorldMapOpen?.(false);
              return true;
            } else if (puzzleOpen) {
              sim.closeExplorePuzzle?.();
              return true;
            } else if (morphPadOpen) {
              sim.closeExploreMorphPad?.();
              return true;
            } else if (screen === 'playing' || screen === 'countdown') {
              sim.togglePause();
              return true;
            }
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
          if (e.code === 'Space' && interactiveTarget) {
            break;
          }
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
          if (!e.repeat) {
            if (screen === 'garage') {
              sim.backToTitle();
              return true;
            } else if (screen === 'playing' || screen === 'countdown') {
              sim.togglePause();
              return true;
            }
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
    return false;
  };

  const onKeyUp = (e: KeyboardEvent): void => {
    if (!sim) return;
    heldKeys.delete(e.code);
    const isExplore = sim.isExploreMode();

    if (
      e.code === 'KeyI' ||
      e.code === 'KeyJ' ||
      e.code === 'KeyK' ||
      e.code === 'KeyL' ||
      e.code === 'KeyU'
    ) {
      syncP2Keyboard();
    }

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

  // Direct 3D canvas tap & relative 1-finger swipe-to-steer / Explore virtual thumbstick
  let activePointerId: number | null = null;
  let pointerStartX = 0;
  let pointerStartY = 0;
  let dragAnchorX = 0;
  let dragAnchorY = 0;
  let dragAnchorLaneNorm = 0;
  let pointerStartTime = 0;
  let pointerDragging = false;

  const resetCanvasPointer = (): void => {
    if (activePointerId !== null) {
      try {
        if (canvas.hasPointerCapture?.(activePointerId)) {
          canvas.releasePointerCapture(activePointerId);
        }
      } catch {
        // Ignore release errors when pointer already disconnected
      }
    }
    activePointerId = null;
    pointerDragging = false;
    sim?.setTouchInput({ dragSteerX: null, dragMoveY: null, steerAnalog: 0 });
  };

  const onBlur = (): void => {
    heldKeys.clear();
    resetCanvasPointer();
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
    sim?.setCoopP2KeyboardInput({
      left: false,
      right: false,
      forward: false,
      backward: false,
      jump: false,
    });
    sim?.setTouchInput({ dragSteerX: null, dragMoveY: null, steerAnalog: 0, drift: false });
  };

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
    // Fix B11: Capture pointer so releasing outside the canvas never leaves steering stuck
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic PointerEvents without active pointer capture support
    }
  };

  const onCanvasPointerMove = (e: PointerEvent): void => {
    if (!sim || activePointerId !== e.pointerId) return;
    if (sim.getScreen() !== 'playing') return;

    if (sim.isExploreMode()) {
      if (sim.hasActiveExploreModal()) {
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

    resetCanvasPointer();

    if (e.type === 'pointerup' && !wasDragging && dist < 14 && duration < 350) {
      sim.handleCanvasTap(e.clientX, e.clientY);
    }
  };

  const onCanvasLostPointerCapture = (e: PointerEvent): void => {
    if (activePointerId === null || activePointerId === e.pointerId) {
      resetCanvasPointer();
    }
  };

  const onResize = (): void => {
    sim?.resize();
  };

  const unregisterMainKeys = inputRouter.registerKeyHandler(10, onKeyDown);

  canvas.addEventListener('pointerdown', onCanvasPointerDown);
  canvas.addEventListener('pointermove', onCanvasPointerMove);
  canvas.addEventListener('pointerup', onCanvasPointerEnd);
  canvas.addEventListener('pointercancel', onCanvasPointerEnd);
  canvas.addEventListener('lostpointercapture', onCanvasLostPointerCapture);

  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  window.visualViewport?.addEventListener('resize', onResize);

  const cleanupAll = (): void => {
    if (disposed) return;
    disposed = true;
    if (upgradeFlushRaf !== null) {
      window.cancelAnimationFrame(upgradeFlushRaf);
      upgradeFlushRaf = null;
    }
    unsubAssetUpgraded();
    unsubAssetReady();
    unsubContextLost();
    unsubContextRestored();
    unregisterMainKeys();
    inputRouter.dispose();
    document.removeEventListener('visibilitychange', onVisibilityChange);
    canvas.removeEventListener('pointerdown', onCanvasPointerDown);
    canvas.removeEventListener('pointermove', onCanvasPointerMove);
    canvas.removeEventListener('pointerup', onCanvasPointerEnd);
    canvas.removeEventListener('pointercancel', onCanvasPointerEnd);
    canvas.removeEventListener('lostpointercapture', onCanvasLostPointerCapture);
    for (const evt of unlockEvents) {
      window.removeEventListener(evt, unlockAudio, { capture: true });
    }
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('orientationchange', onResize);
    window.visualViewport?.removeEventListener('resize', onResize);
    window.removeEventListener('pagehide', onPageHide);
    sim?.dispose();
    ui.dispose();
    sound.dispose();
  };

  // Fix B14: Use pagehide (checking !e.persisted) instead of beforeunload so
  // cancelled navigations or bfcache restores never destroy the live WebGL session.
  const onPageHide = (e: PageTransitionEvent): void => {
    sim?.flushPersistentState();
    if (!e.persisted) {
      cleanupAll();
    }
  };
  window.addEventListener('pagehide', onPageHide);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
  bootstrap();
}
