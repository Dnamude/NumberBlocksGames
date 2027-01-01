import './_ts-loader.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

const { PauseController } = await import('../src/engine/PauseController.ts');
const {
  InputRouter,
  ModalStack,
  isInteractiveControl,
  isEditableFormControl,
} = await import('../src/engine/InputRouter.ts');

function makeKeyEvent(code, opts = {}) {
  let defaultPrevented = false;
  let propagationStopped = false;
  return {
    code,
    key: opts.key ?? (code === 'Space' ? ' ' : code),
    repeat: Boolean(opts.repeat),
    target: opts.target ?? null,
    preventDefault() {
      defaultPrevented = true;
    },
    stopPropagation() {
      propagationStopped = true;
    },
    get defaultPrevented() {
      return defaultPrevented;
    },
    get propagationStopped() {
      return propagationStopped;
    },
  };
}

function makeMockElement(tagName, attrs = {}) {
  return {
    tagName,
    isContentEditable: Boolean(attrs.isContentEditable),
    getAttribute(name) {
      return attrs[name] ?? null;
    },
  };
}

/**
 * Models the integrated Race & Explore × ModalStack × PauseController harness
 * matching UIManager + ExploreUI + main.ts + GameSimulation.
 */
function createUiHarness(initialMode) {
  const pause = new PauseController();
  const router = new InputRouter({ target: null, autoAttach: false });

  let mode = initialMode;
  const openState = {
    settings: false,
    racePause: false,
    explorePause: false,
    worldMap: false,
    puzzle: false,
    morph: false,
    stickerBook: false,
  };
  const puzzleAnswers = [];
  const gameplayEvents = [];
  const puzzleChoices = [4, 7, 10];

  const openSettings = () => {
    openState.settings = true;
    pause.setReason('settings', true);
    router.pushModal('settings-drawer', () => closeSettings());
  };
  const closeSettings = () => {
    if (!openState.settings) return;
    openState.settings = false;
    router.popModal('settings-drawer');
    pause.setReason('settings', false);
  };

  const openRacePause = () => {
    openState.racePause = true;
    pause.setReason('user', true);
    router.pushModal('race-pause', () => closeRacePause());
  };
  const closeRacePause = () => {
    if (!openState.racePause) return;
    openState.racePause = false;
    router.popModal('race-pause');
    pause.setReason('user', false);
  };

  const openExplorePause = () => {
    openState.explorePause = true;
    pause.setReason('user', true);
    router.pushModal('explore-pause', () => closeExplorePause());
  };
  const closeExplorePause = () => {
    if (!openState.explorePause) return;
    openState.explorePause = false;
    router.popModal('explore-pause');
    pause.setReason('user', false);
  };

  const openWorldMap = () => {
    openState.worldMap = true;
    router.pushModal('explore-worldmap', () => closeWorldMap());
  };
  const closeWorldMap = () => {
    if (!openState.worldMap) return;
    openState.worldMap = false;
    router.popModal('explore-worldmap');
  };

  const openPuzzle = () => {
    openState.puzzle = true;
    router.pushModal(
      'explore-puzzle',
      () => closePuzzle(),
      (e) => {
        const idxMap = { Digit1: 0, Digit2: 1, Digit3: 2 };
        const idx = idxMap[e.code];
        if (idx !== undefined && !e.repeat) {
          e.preventDefault();
          puzzleAnswers.push(puzzleChoices[idx]);
          return true;
        }
        return false;
      }
    );
  };
  const closePuzzle = () => {
    if (!openState.puzzle) return;
    openState.puzzle = false;
    router.popModal('explore-puzzle');
  };

  const openMorph = () => {
    openState.morph = true;
    router.pushModal('explore-morph', () => closeMorph());
  };
  const closeMorph = () => {
    if (!openState.morph) return;
    openState.morph = false;
    router.popModal('explore-morph');
  };

  const openStickerBook = () => {
    openState.stickerBook = true;
    router.pushModal('sticker-book', () => closeStickerBook());
  };
  const closeStickerBook = () => {
    if (!openState.stickerBook) return;
    openState.stickerBook = false;
    router.popModal('sticker-book');
  };

  const toggleUserPause = () => {
    if (mode === 'race') {
      if (pause.hasReason('user')) closeRacePause();
      else openRacePause();
    } else {
      if (pause.hasReason('user')) closeExplorePause();
      else openExplorePause();
    }
  };

  // Gameplay handler at priority 10 (mirrors main.ts)
  router.registerKeyHandler(10, (e) => {
    gameplayEvents.push(e.code);
    if (e.code === 'Escape' && !e.repeat) {
      toggleUserPause();
      return true;
    }
    if (e.code === 'Space') {
      e.preventDefault();
      return true;
    }
    return false;
  });

  // Simulated Gamepad Start press (mirrors GameSimulation.handleControllerNavigation)
  const pressStart = () => {
    if (openState.stickerBook) {
      closeStickerBook();
      return;
    }
    if (openState.settings) {
      closeSettings();
      return;
    }
    if (mode === 'race' && openState.racePause) {
      closeRacePause();
      return;
    }
    toggleUserPause();
  };

  return {
    pause,
    router,
    openState,
    puzzleAnswers,
    gameplayEvents,
    setMode: (m) => {
      mode = m;
    },
    openSettings,
    closeSettings,
    openRacePause,
    closeRacePause,
    openExplorePause,
    closeExplorePause,
    openWorldMap,
    closeWorldMap,
    openPuzzle,
    closePuzzle,
    openMorph,
    closeMorph,
    openStickerBook,
    closeStickerBook,
    pressStart,
    pressKey: (code, opts) => router.handleKeyDown(makeKeyEvent(code, opts)),
  };
}

describe('PauseController & InputRouter ModalStack Matrix (B1, B2, B3)', () => {
  it('PauseController maintains orthogonal pause reasons without inversion (B2)', () => {
    const pc = new PauseController();
    const history = [];
    const unsub = pc.subscribe((paused, reasons) => {
      history.push({ paused, reasons: Array.from(reasons).sort() });
    });

    assert.equal(pc.isPaused(), false);

    // Open settings while unpaused -> pauses, closing resumes
    pc.setReason('settings', true);
    assert.equal(pc.isPaused(), true);
    assert.equal(pc.hasReason('settings'), true);
    pc.setReason('settings', false);
    assert.equal(pc.isPaused(), false);

    // Pause explicitly, then open & close settings -> MUST stay paused!
    pc.toggleUserPause();
    assert.equal(pc.isPaused(), true);
    pc.setReason('settings', true);
    assert.deepEqual(pc.getReasons().sort(), ['settings', 'user']);
    pc.setReason('settings', false);
    assert.equal(pc.isPaused(), true, 'Closing settings must NOT unpause explicit user pause');
    assert.equal(pc.hasReason('user'), true);

    // Background tab ('hidden') stacks cleanly with 'user'
    pc.setReason('hidden', true);
    pc.toggleUserPause(); // user unpauses while hidden
    assert.equal(pc.isPaused(), true, 'Game must stay paused while tab is hidden');
    pc.setReason('hidden', false);
    assert.equal(pc.isPaused(), false);

    // Idempotent duplicate add/remove emits no extra notifications
    const lenBefore = history.length;
    assert.equal(pc.removeReason('photo'), false);
    assert.equal(history.length, lenBefore);

    unsub();
    pc.dispose();
  });

  it('Explore Escape closes World Map, Puzzle, and Morph modals WITHOUT freezing Explore (B1)', () => {
    const h = createUiHarness('explore');

    for (const [modalName, openFn] of [
      ['worldMap', h.openWorldMap],
      ['puzzle', h.openPuzzle],
      ['morph', h.openMorph],
    ]) {
      openFn();
      assert.equal(h.openState[modalName], true);
      assert.equal(h.pause.isPaused(), false);

      const consumed = h.pressKey('Escape');
      assert.equal(consumed, true, `Escape should be consumed by ${modalName}`);
      assert.equal(h.openState[modalName], false, `${modalName} should close on Escape`);
      assert.equal(
        h.pause.isPaused(),
        false,
        `Closing ${modalName} via Escape must NEVER freeze Explore (B1)`
      );
      assert.equal(h.gameplayEvents.length, 0, 'Gameplay handler must not receive consumed Escape');
    }
  });

  it('Race & Explore full modal stack matrix: Esc, Start, and Click close LIFO without pause inversion (B1 & B2)', () => {
    // Race: playing -> Esc -> Race Pause -> open Settings -> Esc closes Settings ONLY -> Race Pause stays paused -> Esc resumes!
    const race = createUiHarness('race');
    race.pressKey('Escape');
    assert.equal(race.openState.racePause, true);
    assert.equal(race.pause.isPaused(), true);

    race.openSettings();
    assert.deepEqual(race.router.getModalIds(), ['race-pause', 'settings-drawer']);
    assert.equal(race.pause.isPaused(), true);

    // First Esc pops settings-drawer ONLY
    race.pressKey('Escape');
    assert.equal(race.openState.settings, false);
    assert.equal(race.openState.racePause, true);
    assert.equal(race.pause.isPaused(), true, 'Race Pause must remain active after closing Settings');

    // Second Esc pops race-pause and resumes
    race.pressKey('Escape');
    assert.equal(race.openState.racePause, false);
    assert.equal(race.pause.isPaused(), false);

    // Race: Start opens Race Pause -> open Settings -> Start closes Settings -> Start closes Race Pause
    race.pressStart();
    assert.equal(race.openState.racePause, true);
    assert.equal(race.pause.isPaused(), true);
    race.openSettings();
    race.pressStart();
    assert.equal(race.openState.settings, false);
    assert.equal(race.openState.racePause, true);
    assert.equal(race.pause.isPaused(), true);
    race.pressStart();
    assert.equal(race.openState.racePause, false);
    assert.equal(race.pause.isPaused(), false);

    // Race: Click-to-close Settings directly from unpaused race leaves race running
    race.openSettings();
    assert.equal(race.pause.isPaused(), true);
    race.closeSettings();
    assert.equal(race.pause.isPaused(), false);
    assert.equal(race.router.hasOpenModal(), false);

    // Explore: World Map -> Settings -> Sticker Book stacked LIFO pop
    const explore = createUiHarness('explore');
    explore.openWorldMap();
    explore.openSettings();
    explore.openStickerBook();
    assert.deepEqual(explore.router.getModalIds(), [
      'explore-worldmap',
      'settings-drawer',
      'sticker-book',
    ]);
    assert.equal(explore.pause.isPaused(), true);

    explore.pressKey('Escape');
    assert.equal(explore.openState.stickerBook, false);
    assert.equal(explore.openState.settings, true);
    assert.equal(explore.pause.isPaused(), true);

    explore.pressKey('Escape');
    assert.equal(explore.openState.settings, false);
    assert.equal(explore.openState.worldMap, true);
    assert.equal(explore.pause.isPaused(), false);

    explore.pressKey('Escape');
    assert.equal(explore.openState.worldMap, false);
    assert.equal(explore.pause.isPaused(), false);

    // Explore: Escape with no modal open -> opens Explore Pause -> second Escape resumes cleanly
    explore.pressKey('Escape');
    assert.equal(explore.openState.explorePause, true);
    assert.equal(explore.pause.isPaused(), true);
    explore.pressKey('Escape');
    assert.equal(explore.openState.explorePause, false);
    assert.equal(explore.pause.isPaused(), false);
  });

  it('Explore Puzzle digit keys submit ONCE without duplicate main.ts propagation (B3)', () => {
    const h = createUiHarness('explore');
    h.openPuzzle();

    const consumed = h.pressKey('Digit2');
    assert.equal(consumed, true);
    assert.deepEqual(h.puzzleAnswers, [7], 'Digit2 must submit exactly once');
    assert.equal(
      h.gameplayEvents.length,
      0,
      'Lower-priority gameplay handler must NEVER receive consumed puzzle digit keys'
    );

    // Key repeat must NOT double-submit
    h.pressKey('Digit2', { repeat: true });
    assert.deepEqual(h.puzzleAnswers, [7]);
  });

  it('preserves native keyboard accessibility for focused buttons, links, inputs, and selects', () => {
    const h = createUiHarness('race');
    const btn = makeMockElement('BUTTON');
    const input = makeMockElement('INPUT');
    const select = makeMockElement('SELECT');
    const textarea = makeMockElement('TEXTAREA');
    const roleBtn = makeMockElement('DIV', { role: 'button' });

    assert.equal(isInteractiveControl(btn), true);
    assert.equal(isInteractiveControl(roleBtn), true);
    assert.equal(isEditableFormControl(input), true);
    assert.equal(isEditableFormControl(select), true);
    assert.equal(isEditableFormControl(textarea), true);

    // Space and Tab on a focused button must NOT be swallowed by gameplay handler
    const spaceEvt = makeKeyEvent('Space', { target: btn });
    assert.equal(h.router.handleKeyDown(spaceEvt), false);
    assert.equal(spaceEvt.defaultPrevented, false);

    const tabEvt = makeKeyEvent('Tab', { target: btn });
    assert.equal(h.router.handleKeyDown(tabEvt), false);
    assert.equal(tabEvt.defaultPrevented, false);

    // Typing inside <input> must NOT trigger gameplay shortcuts
    const keyEvt = makeKeyEvent('KeyE', { target: input });
    assert.equal(h.router.handleKeyDown(keyEvt), false);
    assert.equal(h.gameplayEvents.length, 0);

    // Escape MUST still close the top modal even when a button or input inside it has focus
    h.openSettings();
    const escInsideInput = makeKeyEvent('Escape', { target: input });
    assert.equal(h.router.handleKeyDown(escInsideInput), true);
    assert.equal(h.openState.settings, false);
    assert.equal(h.pause.isPaused(), false);
  });

  it('ModalStack push deduplicates by id and re-promotes to top cleanly', () => {
    const stack = new ModalStack();
    stack.pushModal('a', () => {});
    stack.pushModal('b', () => {});
    stack.pushModal('a', () => {});
    assert.deepEqual(stack.getModalIds(), ['b', 'a']);
    assert.equal(stack.topModal()?.id, 'a');
    assert.equal(stack.popModal('b')?.id, 'b');
    assert.deepEqual(stack.getModalIds(), ['a']);
  });
});
