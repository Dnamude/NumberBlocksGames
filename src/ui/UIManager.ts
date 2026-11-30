import { FamilyVoiceStore } from '../audio/FamilyVoiceStore';
import {
  ALL_NUMBERBLOCK_IDS,
  NUMBERBLOCK_SPECS,
  NUMBER_WORDS,
} from '../data/numberblocks';
import { STICKER_CATALOG, STICKER_MAP, StickerStore } from '../data/stickers';
import { FAMILY_VOICE_SLOTS, FamilyVoiceSlot } from '../data/voiceManifest';
import {
  CarSpeedSetting,
  GameMode,
  GameScreen,
  HudState,
  InputState,
  MathEventPayload,
  NumberblockId,
  ParentSettings,
  PitStopQuestion,
  PodiumResult,
  RaceLengthSetting,
  StickerId,
} from '../types/game';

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
  onFamilyVoiceChanged?: () => void;
  onTouchInput: (patch: Partial<InputState>) => void;
  onPauseToggle: () => void;
}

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

function createWheelSvg(): SVGSVGElement {
  return createSvgIcon('0 0 48 48', [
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

function getReadableBadgeTextColor(hex: string): string {
  const normalized = hex.toLowerCase();
  if (normalized === '#ffffff' || normalized === '#fdd835') {
    return '#1b2a4a';
  }
  return '#ffffff';
}

function renderMiniGrid(container: HTMLElement, id: NumberblockId): void {
  const spec = NUMBERBLOCK_SPECS[id];
  container.replaceChildren();
  container.style.gridTemplateColumns = `repeat(${spec.columns}, 10px)`;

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
      cube.style.backgroundColor = block.color;
      if (block.borderColor) {
        cube.style.borderColor = block.borderColor;
        cube.style.borderWidth = '2px';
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
  private modeCruiseCard!: HTMLButtonElement;
  private modeMathCard!: HTMLButtonElement;
  private titleRacerChipNum!: HTMLElement;
  private titleRacerChipLabel!: HTMLElement;
  private titleStickersCountEl!: HTMLElement;

  // Garage elements
  private garageNumBadge!: HTMLElement;
  private garageNameEl!: HTMLElement;
  private garageWheelPill!: HTMLElement;
  private garageCatchphraseEl!: HTMLElement;
  private garageCountPill!: HTMLElement;
  private garageCountStepEl!: HTMLElement;
  private garageCountOfEl!: HTMLElement;
  private racerTiles = new Map<NumberblockId, HTMLButtonElement>();

  // HUD elements
  private hudMiniGrid!: HTMLElement;
  private hudRacerNum!: HTMLElement;
  private hudRacerName!: HTMLElement;
  private hudRacerWheels!: HTMLElement;
  private hudBlobsValue!: HTMLElement;
  private hudCountTrack!: HTMLElement;
  private hudCountPips!: HTMLElement;
  private hudCountSummary!: HTMLElement;
  private hudCountNodes: HTMLElement[] = [];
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
  private hudTouchHint!: HTMLElement;
  private jumpTouchBtn!: HTMLButtonElement;
  private jumpBoostSub!: HTMLElement;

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

  // Sticker Book Modal elements
  private stickerBackdrop!: HTMLElement;
  private stickerModalCountEl!: HTMLElement;
  private stickerGridEl!: HTMLElement;
  private unlockedStickers = new Set<StickerId>(new StickerStore().getUnlocked());

  // Settings drawer elements
  private settingsBackdrop!: HTMLElement;
  private toggleMusic!: HTMLButtonElement;
  private toggleSfx!: HTMLButtonElement;
  private toggleVoice!: HTMLButtonElement;
  private toggleFamilyVoice!: HTMLButtonElement;
  private toggleAutoSteer!: HTMLButtonElement;
  private togglePitStop!: HTMLButtonElement;
  private segSpeedButtons = new Map<CarSpeedSetting, HTMLButtonElement>();
  private segLengthButtons = new Map<RaceLengthSetting, HTMLButtonElement>();
  private segCount5!: HTMLButtonElement;
  private segCount10!: HTMLButtonElement;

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
  private readonly cleanups: Array<() => void> = [];

  constructor(
    root: HTMLElement,
    initialSettings: ParentSettings,
    handlers: UIHandlers
  ) {
    this.root = root;
    this.settings = { ...initialSettings };
    this.handlers = handlers;

    this.root.replaceChildren();

    const titleScreen = this.buildTitleScreen();
    const garageScreen = this.buildGarageScreen();
    const hudScreen = this.buildHudScreen();
    const pitStopScreen = this.buildPitStopScreen();
    const podiumScreen = this.buildPodiumScreen();
    const settingsBackdrop = this.buildSettingsDrawer();
    const stickerBackdrop = this.buildStickerModal();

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
      titleScreen,
      garageScreen,
      hudScreen,
      pitStopScreen,
      podiumScreen,
      stickerBackdrop,
      settingsBackdrop
    );

    this.setSelectedMode(this.selectedMode);
    this.setSelectedRacer(this.selectedRacer);
    this.updateSettings(this.settings);
    this.updateStickerBook(Array.from(this.unlockedStickers));
    this.setScreen('title');
    void this.refreshFamilyVoices();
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
    const subtitle = el(
      'div',
      'nb-logo-subtitle nb-title-sub',
      'Mount Numberland Pedal-Car Adventure'
    );
    logoStack.append(wordRow, rallyRibbon, subtitle);

    const gearWrap = el('div', 'nb-title-gear-wrap');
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
    modeGrid.append(this.modeCruiseCard, this.modeMathCard);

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
      'PLAY NOW!'
    ) as HTMLButtonElement;
    playNowBtn.type = 'button';
    this.listen(playNowBtn, 'click', () => this.handlers.onStartRace());

    actions.append(pickRacerBtn, playNowBtn);
    bottom.append(modeGrid, actions);
    screen.append(top, bottom);

    return screen;
  }

  private createModeCard(
    mode: GameMode,
    title: string,
    ageLabel: string,
    description: string,
    iconText: string,
    iconClass: string,
    cardModifier: string
  ): HTMLButtonElement {
    const card = el('button', `nb-mode-card ${cardModifier}`) as HTMLButtonElement;
    card.type = 'button';

    const icon = el('div', `nb-mode-icon ${iconClass}`, iconText);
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
    info.append(nameRow, this.garageCatchphraseEl);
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
    const wheelsIcon = el('span', 'nb-garage-wheels-icon', '🛞');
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

    // Bottom 1..10 tile selector + giant RACE! button
    const bottom = el('div', 'nb-garage-bottom');
    const strip = el('div', 'nb-card nb-racer-strip');

    for (const id of ALL_NUMBERBLOCK_IDS) {
      const spec = NUMBERBLOCK_SPECS[id];
      const tile = el('button', 'nb-racer-tile') as HTMLButtonElement;
      tile.type = 'button';
      tile.setAttribute('aria-label', `Numberblock ${id} ${spec.name}`);

      if (id === 7) {
        tile.style.background =
          'linear-gradient(180deg, #E53935 0%, #FDD835 45%, #29B6F6 75%, #AB47BC 100%)';
      } else if (id === 10) {
        tile.style.background = 'linear-gradient(180deg, #ffffff 0%, #ffebee 100%)';
        tile.style.borderColor = '#E53935';
        tile.style.color = '#E53935';
        tile.style.textShadow = 'none';
      } else {
        tile.style.background = spec.primaryColor;
        tile.style.color = getReadableBadgeTextColor(spec.primaryColor);
        if (id === 3) {
          tile.style.textShadow = 'none';
        }
      }

      const numSpan = el('span', 'nb-racer-tile-num', String(id));
      const nameSpan = el('span', 'nb-racer-tile-name', spec.name);
      tile.append(numSpan, nameSpan);

      this.listen(tile, 'click', () => {
        this.setSelectedRacer(id);
        this.handlers.onSelectRacer(id);
      });

      this.racerTiles.set(id, tile);
      strip.appendChild(tile);
    }

    const raceBtn = el(
      'button',
      'nb-btn nb-btn--green nb-garage-race-btn',
      'RACE!'
    ) as HTMLButtonElement;
    raceBtn.type = 'button';
    this.listen(raceBtn, 'click', () => this.handlers.onStartRace());

    bottom.append(strip, raceBtn);
    screen.append(top, this.garageCountPill, bottom);

    return screen;
  }

  private buildHudScreen(): HTMLElement {
    const screen = el('section', 'nb-screen nb-hud-screen');
    screen.setAttribute('aria-label', 'In-Game HUD');

    // Top row
    const top = el('div', 'nb-hud-top');

    // Top-Left: Live Racer Badge + Numberblobs
    const left = el('div', 'nb-hud-left');
    const racerBadge = el('div', 'nb-card nb-racer-badge');
    this.hudMiniGrid = el('div', 'nb-mini-grid');
    const racerMeta = el('div', 'nb-racer-badge-meta');
    this.hudRacerNum = el('div', 'nb-racer-badge-num', '4');
    this.hudRacerName = el('div', 'nb-racer-badge-name', 'Four');
    this.hudRacerWheels = el('div', 'nb-racer-badge-wheels', '4 🛞');
    racerMeta.append(this.hudRacerNum, this.hudRacerName, this.hudRacerWheels);
    racerBadge.append(this.hudMiniGrid, racerMeta);

    const blobsPill = el('div', 'nb-card nb-blobs-pill');
    const blobDot = el('span', 'nb-blob-dot');
    this.hudBlobsValue = el('span', 'nb-blobs-value', '0');
    blobsPill.append(blobDot, this.hudBlobsValue);
    left.append(racerBadge, blobsPill);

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
    const flag = el('span', 'nb-track-flag', '🏁');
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
      this.handlers.onPauseToggle();
      this.openSettingsDrawer();
    });
    right.append(homeBtn, settingsBtn);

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

    overlays.append(
      this.hudCountdownStamp,
      this.hudCountPopup,
      this.hudMathBanner
    );

    // Bottom Touch Controls + Desktop Keyboard Hint
    const bottom = el('div', 'nb-hud-bottom');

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
      '← → Steer • SPACE Jump'
    );

    this.hudTouchHint = el(
      'div',
      'nb-touch-hint',
      'Slide road to steer • Tap blobs!'
    );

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

    bottom.append(steerPad, desktopHint, this.jumpTouchBtn);
    screen.append(top, overlays, this.hudTouchHint, bottom);

    return screen;
  }

  private rebuildCountTrack(target: number): void {
    this.hudCountPips.replaceChildren();
    this.hudCountNodes = [];
    for (let n = 1; n <= target; n += 1) {
      const node = el('span', 'nb-count-node', String(n));
      this.hudCountNodes.push(node);
      this.hudCountPips.appendChild(node);
    }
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
    this.pitStopProgressPillEl = el('div', 'nb-pitstop-progress-pill', '0 / 1');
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
    const tapLabel = el(
      'div',
      'nb-podium-tap-label',
      'Tap to Count 1–10!'
    );
    const numbersRow = el('div', 'nb-podium-numbers-row');
    for (const id of ALL_NUMBERBLOCK_IDS) {
      const spec = NUMBERBLOCK_SPECS[id];
      const btn = el('button', 'nb-podium-num-btn', String(id)) as HTMLButtonElement;
      btn.type = 'button';
      btn.setAttribute('aria-label', `Count ${id} ${spec.name}`);
      if (id === 7) {
        btn.style.background =
          'linear-gradient(135deg, #E53935, #FDD835, #29B6F6, #AB47BC)';
      } else if (id === 10) {
        btn.style.background = '#ffffff';
        btn.style.color = '#E53935';
        btn.style.borderColor = '#E53935';
        btn.style.textShadow = 'none';
      } else {
        btn.style.background = spec.primaryColor;
        btn.style.color = getReadableBadgeTextColor(spec.primaryColor);
        if (id === 3) {
          btn.style.textShadow = 'none';
        }
      }
      this.listen(btn, 'click', () => this.handlers.onPodiumTapNumber(id));
      numbersRow.appendChild(btn);
    }
    tapSection.append(tapLabel, numbersRow);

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
  }

  private closeStickerModal(): void {
    this.stickerBackdrop.classList.remove('is-open');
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

      const star = unlocked
        ? createStarIcon('nb-sticker-card-star')
        : el('span', 'nb-sticker-lock-pill', '🔒');

      const name = el('div', 'nb-sticker-card-title', sticker.title);
      const hint = el('div', 'nb-sticker-card-hint', sticker.subtitle);

      card.append(star, badge, name, hint);
      this.stickerGridEl.appendChild(card);
    }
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
    const head = el('div', 'nb-settings-head');
    const title = el('h2', 'nb-settings-title', 'Parent Settings');
    const closeBtn = el('button', 'nb-icon-btn') as HTMLButtonElement;
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Close Parent Settings');
    closeBtn.appendChild(createCloseIcon());
    this.listen(closeBtn, 'click', () => this.closeSettingsDrawer());
    head.append(title, closeBtn);
    drawer.appendChild(head);

    this.toggleMusic = this.addToggleRow(
      drawer,
      'Music',
      'Cheerful rally background tune',
      () => this.patchSetting({ musicEnabled: !this.settings.musicEnabled })
    );
    this.toggleSfx = this.addToggleRow(
      drawer,
      'Sound Effects',
      'Boings, chimes & kart zoom',
      () => this.patchSetting({ sfxEnabled: !this.settings.sfxEnabled })
    );
    this.toggleVoice = this.addToggleRow(
      drawer,
      'Spoken Voice',
      'Major Three & number counting',
      () => this.patchSetting({ voiceEnabled: !this.settings.voiceEnabled })
    );
    this.toggleFamilyVoice = this.addToggleRow(
      drawer,
      'Use Family Voice Pack',
      'Play recorded family voices first',
      () =>
        this.patchSetting({ useFamilyVoice: !this.settings.useFamilyVoice })
    );

    drawer.appendChild(this.buildFamilyVoiceStudio());

    this.toggleAutoSteer = this.addToggleRow(
      drawer,
      'Toddler Auto-Steer Assist',
      'Gently guides kart along the road',
      () =>
        this.patchSetting({ autoSteerAssist: !this.settings.autoSteerAssist })
    );
    this.togglePitStop = this.addToggleRow(
      drawer,
      'Pit-Stop Math Quizzes',
      'Fun counting stops mid-race',
      () => this.patchSetting({ pitStopQuizzes: !this.settings.pitStopQuizzes })
    );

    // Car Speed: Slow | Normal | Fast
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
    drawer.appendChild(speedRow);

    // Race Length: Short | Medium | Long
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
    drawer.appendChild(lengthRow);

    // Count Goal 1-5 vs 1-10
    const goalRow = el('div', 'nb-setting-row');
    const goalLabels = el('div', 'nb-setting-label-wrap');
    goalLabels.append(
      el('span', 'nb-setting-label', 'Count Goal'),
      el('span', 'nb-setting-hint', 'For Count & Cruise mode')
    );
    const segGroup = el('div', 'nb-segment-group');
    this.segCount5 = el('button', 'nb-segment-btn', '1–5') as HTMLButtonElement;
    this.segCount5.type = 'button';
    this.segCount10 = el(
      'button',
      'nb-segment-btn',
      '1–10'
    ) as HTMLButtonElement;
    this.segCount10.type = 'button';
    this.listen(this.segCount5, 'click', () =>
      this.patchSetting({ maxCountTarget: 5 })
    );
    this.listen(this.segCount10, 'click', () =>
      this.patchSetting({ maxCountTarget: 10 })
    );
    segGroup.append(this.segCount5, this.segCount10);
    goalRow.append(goalLabels, segGroup);
    drawer.appendChild(goalRow);

    this.settingsBackdrop.appendChild(drawer);
    return this.settingsBackdrop;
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
    const title = el('span', 'nb-setting-label', 'Family Voice Studio 🎙️');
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
        await this.voiceStore.saveRecording(current.slotId, blob);
        this.recordedBlobs.set(current.slotId, blob);
        this.setVoiceStudioStatus(
          'Saved! Tap ▶ to preview or race to hear it!',
          'success'
        );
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
    onToggle: () => void
  ): HTMLButtonElement {
    const row = el('div', 'nb-setting-row');
    const labelWrap = el('div', 'nb-setting-label-wrap');
    labelWrap.append(
      el('span', 'nb-setting-label', label),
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

  private openSettingsDrawer(): void {
    this.settingsBackdrop.classList.add('is-open');
    void this.refreshFamilyVoices();
  }

  private closeSettingsDrawer(): void {
    const wasOpen = this.settingsBackdrop.classList.contains('is-open');
    this.settingsBackdrop.classList.remove('is-open');
    if (this.activeRecording) {
      void this.stopActiveRecording(false);
    }
    if (
      wasOpen &&
      (this.currentScreen === 'playing' || this.currentScreen === 'countdown')
    ) {
      this.handlers.onPauseToggle();
    }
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

    if (screen !== 'playing' && screen !== 'countdown') {
      this.clearHeldTouchInputs();
      this.clearCommentaryToast();
      this.hideTouchHint();
    } else if (screen === 'playing' && prevScreen !== 'playing') {
      this.showTouchHintBriefly();
    }
    if (screen !== 'garage') {
      this.updateGarageCountHighlight(null, NUMBERBLOCK_SPECS[this.selectedRacer].id);
    }
  }

  public setSelectedMode(mode: GameMode): void {
    this.selectedMode = mode;
    this.modeCruiseCard.classList.toggle('is-selected', mode === 'count-cruise');
    this.modeMathCard.classList.toggle('is-selected', mode === 'rally-math');
  }

  public setSelectedRacer(id: NumberblockId): void {
    this.selectedRacer = id;
    const spec = NUMBERBLOCK_SPECS[id];

    // Title screen chip
    this.titleRacerChipNum.textContent = String(id);
    this.titleRacerChipNum.style.background =
      id === 7
        ? 'linear-gradient(135deg, #E53935, #FDD835, #29B6F6)'
        : spec.primaryColor;
    this.titleRacerChipNum.style.color =
      id === 10 ? '#E53935' : getReadableBadgeTextColor(spec.primaryColor);
    this.titleRacerChipNum.style.borderColor = id === 10 ? '#E53935' : '#ffffff';
    this.titleRacerChipLabel.textContent = `Racer: ${spec.name}`;

    // Garage top banner
    this.garageNumBadge.textContent = String(id);
    this.garageNumBadge.style.background =
      id === 7
        ? 'linear-gradient(135deg, #E53935, #FDD835, #29B6F6, #AB47BC)'
        : spec.primaryColor;
    this.garageNumBadge.style.color =
      id === 10 ? '#E53935' : getReadableBadgeTextColor(spec.primaryColor);
    this.garageNumBadge.style.borderColor = id === 10 ? '#E53935' : '#ffffff';

    this.garageNameEl.textContent = spec.name;
    this.garageWheelPill.textContent = spec.carStyleName;
    this.garageCatchphraseEl.textContent = spec.catchphrase;

    for (const [tileId, tile] of this.racerTiles.entries()) {
      tile.classList.toggle('is-selected', tileId === id);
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
    const spec = NUMBERBLOCK_SPECS[hud.currentNumber];
    renderMiniGrid(this.hudMiniGrid, hud.currentNumber);
    this.hudRacerNum.textContent = String(hud.currentNumber);
    this.hudRacerName.textContent = spec.name;
    this.hudRacerWheels.textContent = `${hud.currentNumber} 🛞`;
    this.hudBlobsValue.textContent = String(hud.blobsCollected);

    const isCruise = hud.mode === 'count-cruise';
    this.hudCountTrack.style.display = isCruise ? 'flex' : 'none';
    this.hudRallyWrap.style.display = isCruise ? 'none' : 'flex';

    if (isCruise) {
      const target = Math.max(1, hud.countTarget);
      if (this.hudCountNodes.length !== target) {
        this.rebuildCountTrack(target);
      }
      const clampedDone = Math.max(0, Math.min(target, hud.countProgress));
      this.hudCountSummary.textContent = `${clampedDone} / ${target}`;
      for (let i = 0; i < this.hudCountNodes.length; i += 1) {
        const num = (i + 1) as NumberblockId;
        const node = this.hudCountNodes[i];
        const done = num <= hud.countProgress;
        const next = num === hud.countProgress + 1;
        node.classList.toggle('is-done', done);
        node.classList.toggle('is-next', next);

        if (done) {
          const nodeSpec = NUMBERBLOCK_SPECS[num] ?? spec;
          node.style.background =
            num === 7
              ? 'linear-gradient(135deg, #E53935, #FDD835, #29B6F6, #AB47BC)'
              : nodeSpec.primaryColor;
          node.style.color =
            num === 10
              ? '#E53935'
              : getReadableBadgeTextColor(nodeSpec.primaryColor);
          node.style.borderColor = num === 10 ? '#E53935' : '#ffffff';
        } else {
          node.style.background = '';
          node.style.color = '';
          node.style.borderColor = '';
        }
      }
    } else {
      const clampedProgress = Math.max(0, Math.min(1, hud.trackProgress));
      const pct = `${(clampedProgress * 100).toFixed(1)}%`;
      this.hudPosPill.textContent = `${formatOrdinal(hud.racePosition)} / ${hud.totalRacers}`;
      this.hudTrackFill.style.width = pct;
      this.hudTrackKartDot.style.left = pct;
      this.hudTrackKartDot.style.background =
        spec.id === 10 ? '#E53935' : spec.primaryColor;
    }

    const nextCommentary = hud.commentary.trim();
    if (!nextCommentary) {
      this.lastCommentary = '';
    } else if (nextCommentary !== this.lastCommentary) {
      this.showCommentaryToast(nextCommentary);
    }

    const boostReady = hud.boostCharge >= 0.85;
    this.jumpTouchBtn.classList.toggle('is-boost-ready', boostReady);
    this.jumpBoostSub.textContent = boostReady ? 'BOOST!' : 'HOP';
  }

  public showMathBanner(event: MathEventPayload): void {
    if (this.mathBannerTimer !== null) {
      window.clearTimeout(this.mathBannerTimer);
      this.mathBannerTimer = null;
    }

    this.hudMathTitle.textContent = event.title;
    this.hudMathSubtitle.textContent = event.subtitle;

    this.hudMathEquation.replaceChildren();
    this.hudMathEquation.append(
      this.createMathTermWithPips(event.left),
      el('span', 'nb-math-op', event.operator === '-' ? '−' : '+'),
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

    const clamped = Math.max(1, Math.min(10, Math.round(value))) as NumberblockId;
    const spec = NUMBERBLOCK_SPECS[clamped];
    for (let i = 0; i < clamped; i += 1) {
      const pip = el('span', 'nb-math-pip');
      const block = spec.blocks[i];
      const color = block ? block.color : spec.primaryColor;
      pip.style.backgroundColor = color;
      if (clamped === 10 || color.toLowerCase() === '#ffffff') {
        pip.style.borderColor = '#E53935';
      }
      pips.appendChild(pip);
    }

    term.append(chip, pips);
    return term;
  }

  private createMathChip(value: number): HTMLElement {
    const chip = el('span', 'nb-math-chip', String(value));
    const clamped = Math.max(1, Math.min(10, Math.round(value))) as NumberblockId;
    const spec = NUMBERBLOCK_SPECS[clamped];
    if (clamped === 7) {
      chip.style.background =
        'linear-gradient(135deg, #E53935, #FDD835, #29B6F6, #AB47BC)';
    } else if (clamped === 10) {
      chip.style.background = '#ffffff';
      chip.style.color = '#E53935';
      chip.style.borderColor = '#E53935';
      chip.style.textShadow = 'none';
    } else {
      chip.style.background = spec.primaryColor;
      chip.style.color = getReadableBadgeTextColor(spec.primaryColor);
      if (clamped === 3) {
        chip.style.textShadow = 'none';
      }
    }
    return chip;
  }

  public showCountPopup(num: number, word: string, color: string): void {
    if (this.countPopupTimer !== null) {
      window.clearTimeout(this.countPopupTimer);
      this.countPopupTimer = null;
    }

    const clamped = Math.max(1, Math.min(10, Math.round(num))) as NumberblockId;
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

    const spec = NUMBERBLOCK_SPECS[clamped];
    for (let i = 0; i < clamped; i += 1) {
      const block = el('span', 'nb-count-popup-block');
      const blockSpec = spec?.blocks[i];
      const chipColor =
        clamped === 7 && blockSpec ? blockSpec.color : color;
      if (chipColor.toLowerCase() === '#ffffff') {
        block.style.backgroundColor = '#ffffff';
        block.style.borderColor = '#E53935';
      } else {
        block.style.backgroundColor = chipColor;
        block.style.borderColor = '#ffffff';
      }
      block.style.animationDelay = `${i * 45}ms`;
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
    const total = Math.max(1, Math.min(10, Math.round(question.visualCount)));
    let countedSoFar = 0;
    let tapCompleted = false;

    this.pitStopCardEl.classList.toggle('is-tap-count', isTapCount);
    this.pitStopChoicesEl.style.display = isTapCount ? 'none' : '';

    this.pitStopProgressPillEl.className = isTapCount
      ? 'nb-pitstop-progress-pill is-visible'
      : 'nb-pitstop-progress-pill is-visible is-aid';
    this.pitStopProgressPillEl.textContent = isTapCount
      ? `0 / ${total}`
      : `Tap to count: 0 / ${total}`;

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

        if (isTapCount) {
          if (countedSoFar < total) {
            this.pitStopProgressPillEl.textContent = `${countedSoFar} / ${total}`;
          } else {
            this.pitStopProgressPillEl.textContent = `${total}!`;
            this.pitStopProgressPillEl.classList.add('is-complete');
          }
        } else {
          this.pitStopProgressPillEl.textContent =
            countedSoFar >= total
              ? `Counted: ${countedSoFar}!`
              : `Tap to count: ${countedSoFar} / ${total}`;
          if (countedSoFar >= total) {
            this.pitStopProgressPillEl.classList.add('is-complete');
          }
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
    } else if (
      question.visualType === 'equation' &&
      question.leftNum !== undefined &&
      question.rightNum !== undefined
    ) {
      const eq = el('div', 'nb-pitstop-eq-group');
      eq.append(
        this.createMathChip(question.leftNum),
        el('span', undefined, question.operator === '-' ? '−' : '+'),
        this.createMathChip(question.rightNum),
        el('span', undefined, '='),
        el('span', undefined, '?')
      );
      this.pitStopVisualsEl.appendChild(eq);

      // Tactile counting aid row beneath the equation
      const aidsRow = el('div', 'nb-pitstop-eq-aids');
      const leftId = Math.max(
        1,
        Math.min(10, Math.round(question.leftNum))
      ) as NumberblockId;
      const rightId = Math.max(
        1,
        Math.min(10, Math.round(question.rightNum))
      ) as NumberblockId;
      const leftColor = NUMBERBLOCK_SPECS[leftId].primaryColor;
      const rightColor = NUMBERBLOCK_SPECS[rightId].primaryColor;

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
      const spec = NUMBERBLOCK_SPECS[total as NumberblockId];
      for (let i = 0; i < total; i += 1) {
        const blockColor =
          total === 7 && spec?.blocks[i]
            ? spec.blocks[i].color
            : question.accentColor || '#29B6F6';
        this.pitStopVisualsEl.appendChild(
          makeTapBlock(blockColor, 'is-standard', `Block ${i + 1}`)
        );
      }
    }

    this.pitStopChoicesEl.replaceChildren();
    if (!isTapCount) {
      for (const choice of question.choices) {
        const btn = el(
          'button',
          'nb-btn nb-btn--sun nb-pitstop-choice-btn',
          String(choice)
        ) as HTMLButtonElement;
        btn.type = 'button';
        const onPick = (): void => this.handlers.onPitStopAnswer(choice);
        btn.addEventListener('click', onPick);
        this.pitStopCleanups.push(() => btn.removeEventListener('click', onPick));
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

    const finisherName = NUMBER_WORDS[result.finisherNumber];
    if (showOneSurprise) {
      this.podiumTitleEl.textContent = `${finisherName} wins the Golden Trophy!`;
    } else if (result.mode === 'count-cruise') {
      this.podiumTitleEl.textContent = `Hooray! ${finisherName} counted to ${result.highestCount}!`;
    } else {
      this.podiumTitleEl.textContent = `${finisherName} finished ${formatOrdinal(
        result.place
      )}!`;
    }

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
    this.podiumStatsEl.append(
      el('span', 'nb-stat-pill', `Blobs: ${result.blobsCollected}`),
      result.mode === 'count-cruise'
        ? el('span', 'nb-stat-pill', `Counted: 1–${result.highestCount}`)
        : el('span', 'nb-stat-pill', `Math Magic: ${result.equationsSolved}`)
    );
  }

  public updateSettings(settings: ParentSettings): void {
    this.settings = { ...settings };
    this.setToggleState(this.toggleMusic, settings.musicEnabled);
    this.setToggleState(this.toggleSfx, settings.sfxEnabled);
    this.setToggleState(this.toggleVoice, settings.voiceEnabled);
    this.setToggleState(this.toggleFamilyVoice, settings.useFamilyVoice);
    this.setToggleState(this.toggleAutoSteer, settings.autoSteerAssist);
    this.setToggleState(this.togglePitStop, settings.pitStopQuizzes);

    for (const [speedVal, btn] of this.segSpeedButtons.entries()) {
      btn.classList.toggle('is-active', settings.carSpeed === speedVal);
    }
    for (const [lenVal, btn] of this.segLengthButtons.entries()) {
      btn.classList.toggle('is-active', settings.raceLength === lenVal);
    }

    this.segCount5.classList.toggle('is-active', settings.maxCountTarget === 5);
    this.segCount10.classList.toggle(
      'is-active',
      settings.maxCountTarget === 10
    );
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
    this.clearCommentaryToast();
    this.clearPitStopListeners();
    this.clearHeldTouchInputs();
    for (const off of this.cleanups) {
      off();
    }
    this.cleanups.length = 0;
    this.racerTiles.clear();
    this.voiceSlotControls.clear();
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
    if (
      this.leftPointers.size > 0 ||
      this.rightPointers.size > 0 ||
      this.jumpPointers.size > 0
    ) {
      this.leftPointers.clear();
      this.rightPointers.clear();
      this.jumpPointers.clear();
      this.handlers.onTouchInput({ left: false, right: false, jump: false, boost: false });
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
