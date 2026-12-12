import {
  EXPLORE_NPCS,
  getEducationLevelLabel,
} from '../data/exploreCurriculum';
import {
  ALL_NUMBERBLOCK_IDS,
  NUMBERBLOCK_SPECS,
  NUMBER_WORDS,
} from '../data/numberblocks';
import {
  EducationLevel,
  ExploreHudState,
  ExploreMinimapMarker,
  ExplorePromptAction,
  ExplorePuzzle,
  ExploreQuestToast,
  ExploreVisualModel,
  NumberblockId,
  ParentSettings,
} from '../types/game';
import type { UIHandlers } from './UIManager';

export interface ExploreUIHandlers extends UIHandlers {
  onExploreOpenSettings?: (alreadyPaused?: boolean) => void;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

const EDUCATION_LEVEL_OPTIONS: Array<{
  value: EducationLevel;
  label: string;
  shortLabel: string;
  titleLabel: string;
}> = [
  {
    value: 'explorer-2-4',
    label: 'Ages 2–4',
    shortLabel: '2–4',
    titleLabel: 'Ages 2–4 Explorer',
  },
  {
    value: 'builder-4-6',
    label: 'Ages 4–6',
    shortLabel: '4–6',
    titleLabel: 'Ages 4–6 Builder',
  },
  {
    value: 'master-6-8',
    label: 'Ages 6–8',
    shortLabel: '6–8',
    titleLabel: 'Ages 6–8 Master',
  },
];

const EXPLORE_NPC_ROLE_MAP: Record<string, string> = {
  ...Object.fromEntries(EXPLORE_NPCS.map((n) => [n.id, n.role])),
  chest: 'Treasure Chest',
  morph: 'Magic Morph Pad',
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

export function getExploreEducationLabel(level: EducationLevel): string {
  return getEducationLevelLabel(level).full;
}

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

function clampNbId(n: number): NumberblockId {
  return Math.max(1, Math.min(20, Math.round(n))) as NumberblockId;
}

function getNbSpecSafe(id: number) {
  const clamped = clampNbId(id);
  const direct = NUMBERBLOCK_SPECS[clamped];
  if (direct) return direct;
  const fallbackId = (((clamped - 1) % 10) + 1) as NumberblockId;
  const base = NUMBERBLOCK_SPECS[fallbackId] ?? NUMBERBLOCK_SPECS[1];
  const primaryColor = FALLBACK_COLORS[clamped] ?? base.primaryColor;
  const name = NUMBER_WORDS[clamped] ?? String(clamped);
  return {
    ...base,
    id: clamped,
    name,
    primaryColor,
  };
}

function getReadableText(hex: string): string {
  const clean = hex.trim().replace('#', '');
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      return lum > 0.72 ? '#1b2a4a' : '#ffffff';
    }
  }
  return '#ffffff';
}

function isRainbowId(id: number): boolean {
  return id === 7 || id === 17;
}

function isWhiteRedId(id: number, hex: string): boolean {
  return id === 10 || id === 11 || hex.trim().toLowerCase() === '#ffffff';
}

function applyNbBadgeStyle(node: HTMLElement, id: number): void {
  const spec = getNbSpecSafe(id);
  if (id === 7) {
    node.style.background =
      'linear-gradient(135deg, #E53935, #FDD835, #29B6F6, #AB47BC)';
    node.style.color = '#ffffff';
    node.style.borderColor = '#ffffff';
    node.style.textShadow = '0 2px 0 rgba(0, 0, 0, 0.28)';
  } else if (id === 17) {
    node.style.background =
      'linear-gradient(135deg, #E53935 0%, #FB8C00 22%, #FDD835 45%, #43A047 68%, #29B6F6 100%)';
    node.style.color = '#ffffff';
    node.style.borderColor = '#ffffff';
    node.style.textShadow = '0 2px 0 rgba(0, 0, 0, 0.3)';
  } else if (isWhiteRedId(id, spec.primaryColor)) {
    node.style.background = 'linear-gradient(180deg, #ffffff 0%, #ffebee 100%)';
    node.style.color = '#E53935';
    node.style.borderColor = '#E53935';
    node.style.textShadow = 'none';
  } else {
    node.style.background = spec.primaryColor;
    const txt = getReadableText(spec.primaryColor);
    node.style.color = txt;
    node.style.borderColor = '#ffffff';
    node.style.textShadow = txt === '#1b2a4a' ? 'none' : '0 2px 0 rgba(0, 0, 0, 0.25)';
  }
}

function getBlockFillColor(id: number, index: number): string {
  const spec = getNbSpecSafe(id);
  if (isRainbowId(id) && spec.blocks[index]) {
    return spec.blocks[index].color;
  }
  const b = spec.blocks[index];
  if (b && b.color) return b.color;
  return spec.primaryColor;
}

function renderMiniBlockTower(container: HTMLElement, id: NumberblockId, maxCube = 8): void {
  const spec = getNbSpecSafe(id);
  container.replaceChildren();
  const cubeSize =
    spec.rows > 6 || spec.columns > 3
      ? Math.max(4, maxCube - 3)
      : spec.rows > 4
        ? Math.max(5, maxCube - 2)
        : maxCube;
  container.style.gridTemplateColumns = `repeat(${spec.columns}, ${cubeSize}px)`;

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
        cube.style.borderWidth = cubeSize < 7 ? '1px' : '1.5px';
      }
      container.appendChild(cube);
    }
  }
}

// ============================================================================
// Crisp SVG Icons
// ============================================================================

function createStarSvg(className?: string): SVGSVGElement {
  const svg = svgEl('svg', {
    viewBox: '0 0 24 24',
    fill: 'none',
    'aria-hidden': 'true',
    ...(className ? { class: className } : {}),
  });
  svg.appendChild(
    svgEl('path', {
      d: 'M12 2.4 14.95 8.38 21.55 9.34 16.77 14 17.9 20.57 12 17.47 6.1 20.57 7.23 14 2.45 9.34 9.05 8.38 12 2.4Z',
      fill: '#FFD54F',
      stroke: '#E65100',
      'stroke-width': '1.8',
      'stroke-linejoin': 'round',
    })
  );
  return svg;
}

function createQuestScrollSvg(className?: string): SVGSVGElement {
  const svg = svgEl('svg', {
    viewBox: '0 0 24 24',
    fill: 'none',
    'aria-hidden': 'true',
    ...(className ? { class: className } : {}),
  });
  svg.append(
    svgEl('path', {
      d: 'M5 4v16',
      stroke: '#5E35B1',
      'stroke-width': '2.4',
      'stroke-linecap': 'round',
    }),
    svgEl('path', {
      d: 'M6 4.5h11.5l-2.2 4 2.2 4H6v-8Z',
      fill: '#AB47BC',
      stroke: '#4A148C',
      'stroke-width': '1.6',
      'stroke-linejoin': 'round',
    })
  );
  return svg;
}

function createChestSvg(className?: string): SVGSVGElement {
  const svg = svgEl('svg', {
    viewBox: '0 0 24 24',
    fill: 'none',
    'aria-hidden': 'true',
    ...(className ? { class: className } : {}),
  });
  svg.append(
    svgEl('rect', {
      x: '3.5',
      y: '6.5',
      width: '17',
      height: '13',
      rx: '3',
      fill: '#FFB300',
      stroke: '#8D4E00',
      'stroke-width': '1.8',
    }),
    svgEl('path', {
      d: 'M3.5 11h17',
      stroke: '#8D4E00',
      'stroke-width': '1.8',
    }),
    svgEl('rect', {
      x: '10.2',
      y: '9.3',
      width: '3.6',
      height: '4.2',
      rx: '1',
      fill: '#FFF8E1',
      stroke: '#8D4E00',
      'stroke-width': '1.4',
    })
  );
  return svg;
}

function createPinSvg(className?: string): SVGSVGElement {
  const svg = svgEl('svg', {
    viewBox: '0 0 24 24',
    fill: 'none',
    'aria-hidden': 'true',
    ...(className ? { class: className } : {}),
  });
  svg.append(
    svgEl('path', {
      d: 'M12 21s6.5-5.8 6.5-11a6.5 6.5 0 1 0-13 0c0 5.2 6.5 11 6.5 11Z',
      fill: '#26A69A',
      stroke: '#00695C',
      'stroke-width': '1.8',
      'stroke-linejoin': 'round',
    }),
    svgEl('circle', { cx: '12', cy: '10', r: '2.4', fill: '#FFFFFF' })
  );
  return svg;
}

function createGaragePickSvg(): SVGSVGElement {
  const svg = svgEl('svg', { viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true' });
  svg.append(
    svgEl('rect', { x: '3.5', y: '12.5', width: '7.5', height: '7.5', rx: '2', fill: '#E53935', stroke: 'currentColor', 'stroke-width': '1.6' }),
    svgEl('rect', { x: '13', y: '12.5', width: '7.5', height: '7.5', rx: '2', fill: '#43A047', stroke: 'currentColor', 'stroke-width': '1.6' }),
    svgEl('rect', { x: '8.2', y: '4', width: '7.5', height: '7.5', rx: '2', fill: '#FDD835', stroke: 'currentColor', 'stroke-width': '1.6' })
  );
  return svg;
}

function createGearSvg(): SVGSVGElement {
  const svg = svgEl('svg', { viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true' });
  svg.append(
    svgEl('path', {
      d: 'M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z',
      stroke: 'currentColor',
      'stroke-width': '2.2',
    }),
    svgEl('path', {
      d: 'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z',
      stroke: 'currentColor',
      'stroke-width': '1.9',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    })
  );
  return svg;
}

function createPauseSvg(): SVGSVGElement {
  const svg = svgEl('svg', { viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true' });
  svg.append(
    svgEl('rect', { x: '6', y: '5', width: '4.2', height: '14', rx: '1.6', fill: 'currentColor' }),
    svgEl('rect', { x: '13.8', y: '5', width: '4.2', height: '14', rx: '1.6', fill: 'currentColor' })
  );
  return svg;
}

function createHomeSvg(): SVGSVGElement {
  const svg = svgEl('svg', { viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true' });
  svg.appendChild(
    svgEl('path', {
      d: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6h-5v6H4a1 1 0 0 1-1-1v-9.5Z',
      stroke: 'currentColor',
      'stroke-width': '2.2',
      'stroke-linejoin': 'round',
    })
  );
  return svg;
}

function createCloseSvg(): SVGSVGElement {
  const svg = svgEl('svg', { viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true' });
  svg.appendChild(
    svgEl('path', {
      d: 'M6 6 18 18M18 6 6 18',
      stroke: 'currentColor',
      'stroke-width': '2.8',
      'stroke-linecap': 'round',
    })
  );
  return svg;
}

function createKartSvg(className?: string): SVGSVGElement {
  const svg = svgEl('svg', {
    viewBox: '0 0 24 24',
    fill: 'none',
    'aria-hidden': 'true',
    ...(className ? { class: className } : {}),
  });
  svg.append(
    svgEl('path', {
      d: 'M4 13.5 6.5 9h7l2.5 4.5h3.2a1.8 1.8 0 0 1 1.8 1.8v1.2H3v-1.5A1.5 1.5 0 0 1 4 13.5Z',
      fill: 'currentColor',
      opacity: '0.25',
      stroke: 'currentColor',
      'stroke-width': '1.9',
      'stroke-linejoin': 'round',
    }),
    svgEl('circle', { cx: '7.2', cy: '17.2', r: '2.5', fill: '#1b2a4a', stroke: '#ffffff', 'stroke-width': '1.4' }),
    svgEl('circle', { cx: '16.8', cy: '17.2', r: '2.5', fill: '#1b2a4a', stroke: '#ffffff', 'stroke-width': '1.4' })
  );
  return svg;
}

function createWalkSvg(className?: string): SVGSVGElement {
  const svg = svgEl('svg', {
    viewBox: '0 0 24 24',
    fill: 'none',
    'aria-hidden': 'true',
    ...(className ? { class: className } : {}),
  });
  svg.append(
    svgEl('circle', { cx: '13', cy: '5.5', r: '2.2', fill: 'currentColor' }),
    svgEl('path', {
      d: 'M10 10.2 12.6 9l2.4 3.2 2.8 1.2M12.2 12.6l-2.6 5.2M12.4 13.2l3.4 4.8M9.5 10.5l-2.8 2.4',
      stroke: 'currentColor',
      'stroke-width': '2.1',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    })
  );
  return svg;
}

function createPromptActionSvg(kind: ExplorePromptAction['kind']): SVGSVGElement {
  switch (kind) {
    case 'hop-in':
    case 'hop-out':
      return createKartSvg('nb-explore-prompt-svg');
    case 'open-chest':
      return createChestSvg('nb-explore-prompt-svg');
    case 'morph-pad':
      return createGaragePickSvg();
    case 'talk-npc':
    case 'fountain':
    case 'ramp':
    default:
      return createStarSvg('nb-explore-prompt-svg');
  }
}

// ============================================================================
// ExploreUI Class
// ============================================================================

export class ExploreUI {
  private readonly root: HTMLElement;
  private readonly handlers: ExploreUIHandlers;

  private container!: HTMLElement;

  // Top-Left Profile & Progression Card
  private profileBadgeEl!: HTMLElement;
  private profileMiniTowerEl!: HTMLElement;
  private profileNumEl!: HTMLElement;
  private profileNameEl!: HTMLElement;
  private profileLevelEl!: HTMLElement;
  private profileRankEl!: HTMLElement;
  private profileXpFillEl!: HTMLElement;
  private profileXpTextEl!: HTMLElement;
  private statStarsEl!: HTMLElement;
  private statQuestsEl!: HTMLElement;
  private statChestsEl!: HTMLElement;
  private statBlobsEl!: HTMLElement;
  private biomeTextEl!: HTMLElement;

  // Top-Right Minimap, Edu Level Toggle & Utility Buttons
  private topRightEl!: HTMLElement;
  private eduToggleButtons = new Map<EducationLevel, HTMLButtonElement>();
  private minimapCanvas!: HTMLCanvasElement;
  private minimapCtx: CanvasRenderingContext2D | null = null;
  private minimapSizePx = 124;

  // Floating Quest Reward Toast
  private toastEl!: HTMLElement;
  private toastTitleEl!: HTMLElement;
  private toastSubtitleEl!: HTMLElement;
  private toastRewardsEl!: HTMLElement;
  private lastToastId = '';

  // Bottom Proximity Action Pill, Quick Dock & Virtual Thumbstick
  private promptBtn!: HTMLButtonElement;
  private promptKeyEl!: HTMLElement;
  private promptIconWrapEl!: HTMLElement;
  private promptLabelEl!: HTMLElement;
  private vehicleBtn!: HTMLButtonElement;
  private vehicleIconWrapEl!: HTMLElement;
  private vehicleStateEl!: HTMLElement;
  private vehicleActionEl!: HTMLElement;
  private summonBtn!: HTMLButtonElement;
  private summonDistEl!: HTMLElement;
  private kbdHintEl!: HTMLElement;

  // Touch Thumbstick & Hop Button
  private stickBaseEl!: HTMLElement;
  private stickKnobEl!: HTMLElement;
  private hopBtn!: HTMLButtonElement;
  private stickPointerId: number | null = null;
  private readonly hopPointers = new Set<number>();

  // Interactive Math RPG Dialogue & Puzzle Modal
  private puzzleBackdrop!: HTMLElement;
  private puzzleCard!: HTMLElement;
  private puzzleSpeakerBadge!: HTMLElement;
  private puzzleSpeakerTower!: HTMLElement;
  private puzzleSpeakerNum!: HTMLElement;
  private puzzleSpeakerNameEl!: HTMLElement;
  private puzzleSpeakerRoleEl!: HTMLElement;
  private puzzleSkillTagEl!: HTMLElement;
  private puzzleEduButtons = new Map<EducationLevel, HTMLButtonElement>();
  private puzzleGreetingEl!: HTMLElement;
  private puzzlePromptEl!: HTMLElement;
  private puzzleVisualStageEl!: HTMLElement;
  private puzzleFeedbackEl!: HTMLElement;
  private puzzleCelebBannerEl!: HTMLElement;
  private puzzleCelebTextEl!: HTMLElement;
  private puzzleCelebRewardsEl!: HTMLElement;
  private puzzleChoicesEl!: HTMLElement;
  private puzzleChoiceBtns: HTMLButtonElement[] = [];
  private puzzleKeepExploringBtn!: HTMLButtonElement;
  private renderedPuzzleSignature = '';
  private renderedPuzzleSolved: boolean | null = null;
  private renderedPuzzleFeedback: string | null = null;

  // Magic Morph Pad Modal (1..20)
  private morphBackdrop!: HTMLElement;
  private morphCurrentBadgeEl!: HTMLElement;
  private morphGridEl!: HTMLElement;
  private morphTileButtons = new Map<NumberblockId, HTMLButtonElement>();

  // Pause Quick Overlay
  private pauseBackdrop!: HTMLElement;
  private pauseOpen = false;

  private isVisible = false;
  private puzzleOpen = false;
  private morphOpen = false;
  private disposed = false;
  private lastHud: ExploreHudState | null = null;
  private readonly cleanups: Array<() => void> = [];

  constructor(root: HTMLElement, handlers: ExploreUIHandlers) {
    this.root = root;
    this.handlers = handlers;

    this.buildDom();
    this.bindGlobalKeys();
    this.setVisible(false);
  }

  private buildDom(): void {
    const container = el('div', 'nb-explore-root');
    container.setAttribute('aria-hidden', 'true');
    this.container = container;

    // -----------------------------------------------------------------------
    // 1. Top Row: Explorer Profile Card (left) + Minimap & Edu Toggle (right)
    // -----------------------------------------------------------------------
    const topRow = el('div', 'nb-explore-top');

    // Left: Explorer Profile & Progression
    const profileCard = el('div', 'nb-card nb-explore-profile');

    const profileHead = el('div', 'nb-explore-profile-head');
    this.profileBadgeEl = el('div', 'nb-explore-nb-badge');
    this.profileMiniTowerEl = el('div', 'nb-mini-grid nb-explore-mini-tower');
    this.profileNumEl = el('span', 'nb-explore-nb-num', '4');
    this.profileBadgeEl.append(this.profileMiniTowerEl, this.profileNumEl);

    const profileMeta = el('div', 'nb-explore-profile-meta');
    const nameLvRow = el('div', 'nb-explore-name-row');
    this.profileNameEl = el('span', 'nb-explore-nb-name', 'Four');
    this.profileLevelEl = el('span', 'nb-explore-lv-pill', 'Lv.1');
    this.profileRankEl = el('span', 'nb-explore-rank-text', 'Sprout Explorer');
    nameLvRow.append(this.profileNameEl, this.profileLevelEl, this.profileRankEl);

    const xpRow = el('div', 'nb-explore-xp-row');
    const xpTrack = el('div', 'nb-explore-xp-track');
    this.profileXpFillEl = el('div', 'nb-explore-xp-fill');
    xpTrack.appendChild(this.profileXpFillEl);
    this.profileXpTextEl = el('span', 'nb-explore-xp-text', '0/50 XP');
    xpRow.append(xpTrack, this.profileXpTextEl);

    profileMeta.append(nameLvRow, xpRow);
    profileHead.append(this.profileBadgeEl, profileMeta);

    const statsRow = el('div', 'nb-explore-stats-row');

    const starChip = el('span', 'nb-explore-stat-chip is-stars');
    this.statStarsEl = el('span', undefined, '0');
    starChip.append(createStarSvg('nb-explore-stat-svg'), this.statStarsEl);

    const questChip = el('span', 'nb-explore-stat-chip is-quests');
    this.statQuestsEl = el('span', undefined, '0/8');
    questChip.append(createQuestScrollSvg('nb-explore-stat-svg'), this.statQuestsEl);

    const chestChip = el('span', 'nb-explore-stat-chip is-chests');
    this.statChestsEl = el('span', undefined, '0/6');
    chestChip.append(createChestSvg('nb-explore-stat-svg'), this.statChestsEl);

    const blobChip = el('span', 'nb-explore-stat-chip is-blobs');
    const blobDot = el('span', 'nb-explore-blob-dot');
    this.statBlobsEl = el('span', undefined, '0/24');
    blobChip.append(blobDot, this.statBlobsEl);

    const biomePill = el('span', 'nb-explore-biome-pill');
    this.biomeTextEl = el('span', undefined, 'Arrival Meadow');
    biomePill.append(createPinSvg('nb-explore-stat-svg'), this.biomeTextEl);

    statsRow.append(starChip, questChip, chestChip, blobChip, biomePill);
    profileCard.append(profileHead, statsRow);

    // Right: Utility Icons + Live Edu Toggle + Minimap Radar
    const topRight = el('div', 'nb-explore-top-right');
    this.topRightEl = topRight;

    const topRightControls = el('div', 'nb-explore-top-controls');

    // Live 3-way Education Level Toggle
    const eduGroup = el('div', 'nb-explore-edu-toggle');
    eduGroup.setAttribute('role', 'group');
    eduGroup.setAttribute('aria-label', 'Education Level');
    for (const opt of EDUCATION_LEVEL_OPTIONS) {
      const btn = el('button', 'nb-explore-edu-btn') as HTMLButtonElement;
      btn.type = 'button';
      const meta = getEducationLevelLabel(opt.value);
      btn.setAttribute('aria-label', meta.full);
      btn.title = `${meta.full} — ${meta.subtitle}`;
      btn.append(
        el('span', 'nb-explore-edu-full', opt.label),
        el('span', 'nb-explore-edu-short', opt.shortLabel)
      );
      this.listen(btn, 'click', () => {
        this.handlers.onExploreSetEducationLevel?.(opt.value);
      });
      this.eduToggleButtons.set(opt.value, btn);
      eduGroup.appendChild(btn);
    }

    // Utility Icons: Pick/Garage, Home, Settings, Pause
    const utilityRow = el('div', 'nb-explore-utility-row');

    const pickBtn = el('button', 'nb-icon-btn nb-explore-util-btn') as HTMLButtonElement;
    pickBtn.type = 'button';
    pickBtn.setAttribute('aria-label', 'Pick Numberblock or Morph');
    pickBtn.title = 'Pick Numberblock';
    pickBtn.appendChild(createGaragePickSvg());
    this.listen(pickBtn, 'click', () => this.handlers.onExploreOpenGarage?.());

    const homeBtn = el(
      'button',
      'nb-icon-btn nb-explore-util-btn nb-explore-home-util'
    ) as HTMLButtonElement;
    homeBtn.type = 'button';
    homeBtn.setAttribute('aria-label', 'Back to Title');
    homeBtn.title = 'Title Screen';
    homeBtn.appendChild(createHomeSvg());
    this.listen(homeBtn, 'click', () => this.handlers.onBackToTitle());

    const settingsBtn = el('button', 'nb-icon-btn nb-explore-util-btn') as HTMLButtonElement;
    settingsBtn.type = 'button';
    settingsBtn.setAttribute('aria-label', 'Parent Settings');
    settingsBtn.title = 'Parent Settings';
    settingsBtn.appendChild(createGearSvg());
    this.listen(settingsBtn, 'click', () => {
      if (this.handlers.onExploreOpenSettings) {
        this.handlers.onExploreOpenSettings();
      } else {
        this.handlers.onPauseToggle();
      }
    });

    const pauseBtn = el('button', 'nb-icon-btn nb-explore-util-btn') as HTMLButtonElement;
    pauseBtn.type = 'button';
    pauseBtn.setAttribute('aria-label', 'Pause');
    pauseBtn.title = 'Pause';
    pauseBtn.appendChild(createPauseSvg());
    this.listen(pauseBtn, 'click', () => {
      this.togglePauseOverlay(true);
    });

    utilityRow.append(pickBtn, homeBtn, settingsBtn, pauseBtn);
    topRightControls.append(eduGroup, utilityRow);

    // Island Minimap Radar
    const minimapWrap = el('div', 'nb-explore-minimap-wrap');
    this.minimapCanvas = document.createElement('canvas');
    this.minimapCanvas.className = 'nb-explore-minimap-canvas';
    this.minimapCtx = this.minimapCanvas.getContext('2d');
    this.syncMinimapCanvasResolution();
    const northBadge = el('span', 'nb-explore-minimap-n', 'N');
    minimapWrap.append(this.minimapCanvas, northBadge);

    topRight.append(topRightControls, minimapWrap);
    topRow.append(profileCard, topRight);

    // -----------------------------------------------------------------------
    // 2. Floating Quest Reward Toast Banner (Top-Center)
    // -----------------------------------------------------------------------
    this.toastEl = el('div', 'nb-explore-toast');
    this.toastEl.setAttribute('role', 'status');
    this.toastEl.setAttribute('aria-live', 'polite');
    const toastIcon = el('span', 'nb-explore-toast-icon');
    toastIcon.appendChild(createStarSvg('nb-explore-toast-star'));
    const toastBody = el('div', 'nb-explore-toast-body');
    this.toastTitleEl = el('div', 'nb-explore-toast-title', '');
    this.toastSubtitleEl = el('div', 'nb-explore-toast-sub', '');
    toastBody.append(this.toastTitleEl, this.toastSubtitleEl);
    this.toastRewardsEl = el('div', 'nb-explore-toast-rewards');
    this.toastEl.append(toastIcon, toastBody, this.toastRewardsEl);

    // -----------------------------------------------------------------------
    // 3. Bottom-Center Contextual Prompt + Quick Dock + Virtual Thumbstick
    // -----------------------------------------------------------------------
    const bottomArea = el('div', 'nb-explore-bottom');

    // Contextual Proximity Action Pill
    this.promptBtn = el('button', 'nb-explore-prompt-pill') as HTMLButtonElement;
    this.promptBtn.type = 'button';
    this.promptBtn.hidden = true;
    this.promptKeyEl = el('span', 'nb-explore-prompt-key', 'E');
    this.promptIconWrapEl = el('span', 'nb-explore-prompt-icon');
    this.promptLabelEl = el('span', 'nb-explore-prompt-label', 'Interact');
    this.promptBtn.append(this.promptKeyEl, this.promptIconWrapEl, this.promptLabelEl);
    this.listen(this.promptBtn, 'click', () => {
      this.handlers.onExploreInteract?.();
    });

    const controlsRow = el('div', 'nb-explore-controls-row');

    // Touch Virtual Thumbstick (Bottom-Left)
    const stickWrap = el('div', 'nb-explore-stick-wrap');
    this.stickBaseEl = el('div', 'nb-explore-stick-base');
    this.stickBaseEl.setAttribute('aria-label', 'Move Thumbstick');
    this.stickKnobEl = el('div', 'nb-explore-stick-knob');
    this.stickBaseEl.appendChild(this.stickKnobEl);
    stickWrap.appendChild(this.stickBaseEl);
    this.bindVirtualThumbstick();

    // Persistent Quick-Action Pills (Bottom-Center)
    const quickDock = el('div', 'nb-explore-quick-dock');

    this.vehicleBtn = el('button', 'nb-explore-dock-btn is-vehicle') as HTMLButtonElement;
    this.vehicleBtn.type = 'button';
    this.vehicleIconWrapEl = el('span', 'nb-explore-dock-icon');
    const vehicleTextCol = el('span', 'nb-explore-dock-text');
    this.vehicleStateEl = el('span', 'nb-explore-dock-state', 'On Foot');
    this.vehicleActionEl = el('span', 'nb-explore-dock-action', 'Hop in Kart');
    vehicleTextCol.append(this.vehicleStateEl, this.vehicleActionEl);
    const vehicleKey = el('span', 'nb-explore-dock-key', 'F');
    this.vehicleBtn.append(this.vehicleIconWrapEl, vehicleTextCol, vehicleKey);
    this.listen(this.vehicleBtn, 'click', () => {
      this.handlers.onExploreToggleVehicle?.();
    });

    this.summonBtn = el('button', 'nb-explore-dock-btn is-summon') as HTMLButtonElement;
    this.summonBtn.type = 'button';
    const summonIcon = el('span', 'nb-explore-dock-icon');
    summonIcon.appendChild(createKartSvg('nb-explore-dock-svg'));
    const summonTextCol = el('span', 'nb-explore-dock-text');
    summonTextCol.appendChild(el('span', 'nb-explore-dock-action', 'Summon Kart'));
    this.summonDistEl = el('span', 'nb-explore-dock-state', '12m away');
    summonTextCol.appendChild(this.summonDistEl);
    const summonKey = el('span', 'nb-explore-dock-key', 'C');
    this.summonBtn.append(summonIcon, summonTextCol, summonKey);
    this.listen(this.summonBtn, 'click', () => {
      this.handlers.onExploreSummonKart?.();
    });

    quickDock.append(this.vehicleBtn, this.summonBtn);

    // Touch Hop Button (Bottom-Right)
    this.hopBtn = el('button', 'nb-explore-hop-btn', 'HOP!') as HTMLButtonElement;
    this.hopBtn.type = 'button';
    this.hopBtn.setAttribute('aria-label', 'Jump or Hop');
    this.bindHopButton();

    controlsRow.append(stickWrap, quickDock, this.hopBtn);

    this.kbdHintEl = el(
      'div',
      'nb-explore-kbd-hint',
      'WASD / Arrows Move • SPACE Hop • E Talk / Open • F Walk / Drive • C Summon Kart'
    );

    bottomArea.append(this.promptBtn, controlsRow, this.kbdHintEl);

    // -----------------------------------------------------------------------
    // 4. Interactive Math RPG Dialogue & Puzzle Modal
    // -----------------------------------------------------------------------
    this.puzzleBackdrop = el('div', 'nb-explore-modal-backdrop');
    this.puzzleBackdrop.setAttribute('role', 'dialog');
    this.puzzleBackdrop.setAttribute('aria-modal', 'true');
    this.puzzleBackdrop.setAttribute('aria-label', 'Numberland Math Quest');

    this.puzzleCard = el('div', 'nb-card nb-explore-puzzle-card');

    const modalHead = el('div', 'nb-explore-modal-head');
    const speakerWrap = el('div', 'nb-explore-speaker-wrap');
    this.puzzleSpeakerBadge = el('div', 'nb-explore-speaker-badge');
    this.puzzleSpeakerTower = el('div', 'nb-mini-grid nb-explore-speaker-tower');
    this.puzzleSpeakerNum = el('span', 'nb-explore-speaker-num', '4');
    this.puzzleSpeakerBadge.append(this.puzzleSpeakerTower, this.puzzleSpeakerNum);

    const speakerInfo = el('div', 'nb-explore-speaker-info');
    const speakerNameRow = el('div', 'nb-explore-speaker-name-row');
    this.puzzleSpeakerNameEl = el('span', 'nb-explore-speaker-name', 'Four');
    this.puzzleSkillTagEl = el('span', 'nb-explore-skill-tag', 'Counting');
    speakerNameRow.append(this.puzzleSpeakerNameEl, this.puzzleSkillTagEl);
    this.puzzleSpeakerRoleEl = el('div', 'nb-explore-speaker-role', 'Square Ranger');
    speakerInfo.append(speakerNameRow, this.puzzleSpeakerRoleEl);
    speakerWrap.append(this.puzzleSpeakerBadge, speakerInfo);

    const modalHeadRight = el('div', 'nb-explore-modal-head-right');
    const modalEduGroup = el('div', 'nb-explore-modal-edu');
    modalEduGroup.setAttribute('role', 'group');
    modalEduGroup.setAttribute('aria-label', 'Puzzle Difficulty');
    for (const opt of EDUCATION_LEVEL_OPTIONS) {
      const btn = el('button', 'nb-explore-modal-edu-btn', opt.shortLabel) as HTMLButtonElement;
      btn.type = 'button';
      btn.setAttribute('aria-label', opt.titleLabel);
      this.listen(btn, 'click', () => {
        this.handlers.onExploreSetEducationLevel?.(opt.value);
      });
      this.puzzleEduButtons.set(opt.value, btn);
      modalEduGroup.appendChild(btn);
    }

    const closePuzzleBtn = el('button', 'nb-icon-btn nb-explore-close-btn') as HTMLButtonElement;
    closePuzzleBtn.type = 'button';
    closePuzzleBtn.setAttribute('aria-label', 'Close Dialogue');
    closePuzzleBtn.appendChild(createCloseSvg());
    this.listen(closePuzzleBtn, 'click', () => {
      this.handlers.onExploreClosePuzzle?.();
    });

    modalHeadRight.append(modalEduGroup, closePuzzleBtn);
    modalHead.append(speakerWrap, modalHeadRight);

    this.puzzleGreetingEl = el('div', 'nb-explore-greeting', '');
    this.puzzlePromptEl = el('h2', 'nb-explore-prompt-q', '');
    this.puzzleVisualStageEl = el('div', 'nb-explore-visual-stage');

    this.puzzleFeedbackEl = el('div', 'nb-explore-puzzle-feedback');
    this.puzzleFeedbackEl.hidden = true;

    this.puzzleCelebBannerEl = el('div', 'nb-explore-celeb-banner');
    this.puzzleCelebBannerEl.hidden = true;
    this.puzzleCelebTextEl = el('div', 'nb-explore-celeb-text', '');
    this.puzzleCelebRewardsEl = el('div', 'nb-explore-celeb-rewards');
    this.puzzleKeepExploringBtn = el(
      'button',
      'nb-btn nb-btn--green nb-explore-keep-btn',
      'Keep Exploring!'
    ) as HTMLButtonElement;
    this.puzzleKeepExploringBtn.type = 'button';
    this.listen(this.puzzleKeepExploringBtn, 'click', () => {
      this.handlers.onExploreClosePuzzle?.();
    });
    this.puzzleCelebBannerEl.append(
      this.puzzleCelebTextEl,
      this.puzzleCelebRewardsEl,
      this.puzzleKeepExploringBtn
    );

    this.puzzleChoicesEl = el('div', 'nb-explore-choices');

    this.puzzleCard.append(
      modalHead,
      this.puzzleGreetingEl,
      this.puzzlePromptEl,
      this.puzzleVisualStageEl,
      this.puzzleFeedbackEl,
      this.puzzleCelebBannerEl,
      this.puzzleChoicesEl
    );
    this.puzzleBackdrop.appendChild(this.puzzleCard);

    // -----------------------------------------------------------------------
    // 5. Magic Morph Pad Modal (1–20 Grid)
    // -----------------------------------------------------------------------
    this.morphBackdrop = el('div', 'nb-explore-modal-backdrop');
    this.morphBackdrop.setAttribute('role', 'dialog');
    this.morphBackdrop.setAttribute('aria-modal', 'true');
    this.morphBackdrop.setAttribute('aria-label', 'Magic Morph Pad');
    this.listen(this.morphBackdrop, 'click', (e) => {
      if (e.target === this.morphBackdrop) {
        this.handlers.onExploreCloseMorphPad?.();
      }
    });

    const morphCard = el('div', 'nb-card nb-explore-morph-card');
    const morphHead = el('div', 'nb-explore-modal-head');
    const morphTitleWrap = el('div', 'nb-explore-morph-title-wrap');
    this.morphCurrentBadgeEl = el('span', 'nb-explore-morph-current', '4');
    const morphTitleText = el('div', 'nb-explore-morph-title-text');
    morphTitleText.append(
      el('h2', 'nb-explore-morph-title', 'Magic Morph Pad'),
      el('div', 'nb-explore-morph-sub', 'Tap any Numberblock 1–20 to transform!')
    );
    morphTitleWrap.append(this.morphCurrentBadgeEl, morphTitleText);

    const closeMorphBtn = el('button', 'nb-icon-btn nb-explore-close-btn') as HTMLButtonElement;
    closeMorphBtn.type = 'button';
    closeMorphBtn.setAttribute('aria-label', 'Close Morph Pad');
    closeMorphBtn.appendChild(createCloseSvg());
    this.listen(closeMorphBtn, 'click', () => {
      this.handlers.onExploreCloseMorphPad?.();
    });
    morphHead.append(morphTitleWrap, closeMorphBtn);

    this.morphGridEl = el('div', 'nb-explore-morph-grid');
    for (const id of ALL_NUMBERBLOCK_IDS) {
      const spec = getNbSpecSafe(id);
      const tile = el('button', 'nb-explore-morph-tile') as HTMLButtonElement;
      tile.type = 'button';
      tile.setAttribute('aria-label', `Morph into Numberblock ${id} ${spec.name}`);
      applyNbBadgeStyle(tile, id);
      tile.append(
        el('span', 'nb-explore-morph-num', String(id)),
        el('span', 'nb-explore-morph-word', spec.name)
      );
      this.listen(tile, 'click', () => {
        this.handlers.onExploreMorphNumber?.(id);
      });
      this.morphTileButtons.set(id, tile);
      this.morphGridEl.appendChild(tile);
    }

    morphCard.append(morphHead, this.morphGridEl);
    this.morphBackdrop.appendChild(morphCard);

    // -----------------------------------------------------------------------
    // 6. Pause Quick Overlay (Resume / Pick Numberblock / Settings / Title)
    // -----------------------------------------------------------------------
    this.pauseBackdrop = el('div', 'nb-explore-modal-backdrop');
    this.pauseBackdrop.setAttribute('role', 'dialog');
    this.pauseBackdrop.setAttribute('aria-modal', 'true');
    this.pauseBackdrop.setAttribute('aria-label', 'Explore Paused');
    this.listen(this.pauseBackdrop, 'click', (e) => {
      if (e.target === this.pauseBackdrop) {
        this.togglePauseOverlay(false);
      }
    });

    const pauseCard = el('div', 'nb-card nb-explore-pause-card');
    pauseCard.append(
      el('h2', 'nb-explore-pause-title', 'Adventure Paused'),
      el('p', 'nb-explore-pause-sub', 'Take a breather or pick a new Numberblock buddy!')
    );
    const pauseActions = el('div', 'nb-explore-pause-actions');

    const resumeBtn = el(
      'button',
      'nb-btn nb-btn--green nb-explore-pause-btn',
      'Keep Exploring!'
    ) as HTMLButtonElement;
    resumeBtn.type = 'button';
    this.listen(resumeBtn, 'click', () => this.togglePauseOverlay(false));

    const garageBtn = el(
      'button',
      'nb-btn nb-btn--sun nb-explore-pause-btn',
      'Pick Numberblock'
    ) as HTMLButtonElement;
    garageBtn.type = 'button';
    this.listen(garageBtn, 'click', () => {
      this.togglePauseOverlay(false);
      this.handlers.onExploreOpenGarage?.();
    });

    const pauseSettingsBtn = el(
      'button',
      'nb-btn nb-btn--white nb-explore-pause-btn',
      'Parent Settings'
    ) as HTMLButtonElement;
    pauseSettingsBtn.type = 'button';
    this.listen(pauseSettingsBtn, 'click', () => {
      this.pauseOpen = false;
      this.pauseBackdrop.classList.remove('is-open');
      if (this.handlers.onExploreOpenSettings) {
        this.handlers.onExploreOpenSettings(true);
      }
    });

    const titleBtn = el(
      'button',
      'nb-btn nb-btn--white nb-explore-pause-btn',
      'Back to Title'
    ) as HTMLButtonElement;
    titleBtn.type = 'button';
    this.listen(titleBtn, 'click', () => {
      this.pauseOpen = false;
      this.pauseBackdrop.classList.remove('is-open');
      this.handlers.onBackToTitle();
    });

    pauseActions.append(resumeBtn, garageBtn, pauseSettingsBtn, titleBtn);
    pauseCard.appendChild(pauseActions);
    this.pauseBackdrop.appendChild(pauseCard);

    container.append(
      topRow,
      this.toastEl,
      bottomArea,
      this.puzzleBackdrop,
      this.morphBackdrop,
      this.pauseBackdrop
    );
    this.root.appendChild(container);
  }

  private togglePauseOverlay(open: boolean): void {
    if (this.disposed || this.pauseOpen === open) return;
    this.pauseOpen = open;
    this.pauseBackdrop.classList.toggle('is-open', open);
    this.handlers.onPauseToggle();
  }

  private bindGlobalKeys(): void {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (this.disposed || !this.isVisible) return;

      if (e.code === 'Escape') {
        if (this.puzzleOpen) {
          e.preventDefault();
          this.handlers.onExploreClosePuzzle?.();
          return;
        }
        if (this.morphOpen) {
          e.preventDefault();
          this.handlers.onExploreCloseMorphPad?.();
          return;
        }
        if (this.pauseOpen) {
          e.preventDefault();
          this.togglePauseOverlay(false);
          return;
        }
      }

      if (this.puzzleOpen && !this.lastHud?.puzzleSolved) {
        const digitMap: Record<string, number> = {
          Digit1: 0,
          Digit2: 1,
          Digit3: 2,
          Digit4: 3,
        };
        const idx = digitMap[e.code];
        if (idx !== undefined && this.puzzleChoiceBtns[idx]) {
          e.preventDefault();
          this.puzzleChoiceBtns[idx].click();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    this.cleanups.push(() => window.removeEventListener('keydown', onKeyDown));
  }

  private bindVirtualThumbstick(): void {
    const updateFromPointer = (clientX: number, clientY: number): void => {
      const rect = this.stickBaseEl.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const maxRadius = Math.max(24, rect.width * 0.36);

      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxRadius && dist > 0.001) {
        const scale = maxRadius / dist;
        dx *= scale;
        dy *= scale;
      }

      this.stickKnobEl.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;

      const rawX = dx / maxRadius;
      const rawY = -dy / maxRadius; // +1 = up/forward, -1 = down/back
      const dz = 0.08;
      const steerAnalog =
        Math.abs(rawX) <= dz ? 0 : Math.max(-1, Math.min(1, rawX));
      const moveAnalogY =
        Math.abs(rawY) <= dz ? 0 : Math.max(-1, Math.min(1, rawY));

      this.handlers.onTouchInput({ steerAnalog, moveAnalogY });
    };

    const resetStick = (): void => {
      this.stickPointerId = null;
      this.stickBaseEl.classList.remove('is-active');
      this.stickKnobEl.style.transform = 'translate3d(0px, 0px, 0)';
      this.handlers.onTouchInput({ steerAnalog: 0, moveAnalogY: 0 });
    };

    this.listen(this.stickBaseEl, 'pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (this.stickPointerId !== null) return;
      this.stickPointerId = e.pointerId;
      try {
        this.stickBaseEl.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failure on synthetic events
      }
      this.stickBaseEl.classList.add('is-active');
      updateFromPointer(e.clientX, e.clientY);
    });

    this.listen(this.stickBaseEl, 'pointermove', (e) => {
      if (this.stickPointerId !== e.pointerId) return;
      e.preventDefault();
      updateFromPointer(e.clientX, e.clientY);
    });

    const onEnd = (e: PointerEvent): void => {
      if (this.stickPointerId !== e.pointerId) return;
      resetStick();
    };

    this.listen(this.stickBaseEl, 'pointerup', onEnd);
    this.listen(this.stickBaseEl, 'pointercancel', onEnd);
    this.listen(this.stickBaseEl, 'lostpointercapture', onEnd);
  }

  private bindHopButton(): void {
    const sync = (): void => {
      const active = this.hopPointers.size > 0;
      this.hopBtn.classList.toggle('is-pressed', active);
      this.handlers.onTouchInput({ jump: active, boost: active });
    };

    this.listen(this.hopBtn, 'pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        this.hopBtn.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failure
      }
      this.hopPointers.add(e.pointerId);
      sync();
    });

    const release = (e: PointerEvent): void => {
      if (this.hopPointers.delete(e.pointerId)) {
        sync();
      }
    };

    this.listen(this.hopBtn, 'pointerup', release);
    this.listen(this.hopBtn, 'pointercancel', release);
    this.listen(this.hopBtn, 'lostpointercapture', release);
  }

  public clearTouchHold(): void {
    let changed = false;
    if (this.stickPointerId !== null) {
      this.stickPointerId = null;
      this.stickBaseEl.classList.remove('is-active');
      this.stickKnobEl.style.transform = 'translate3d(0px, 0px, 0)';
      changed = true;
    }
    if (this.hopPointers.size > 0) {
      this.hopPointers.clear();
      this.hopBtn.classList.remove('is-pressed');
      changed = true;
    }
    if (changed) {
      this.handlers.onTouchInput({
        steerAnalog: 0,
        moveAnalogY: 0,
        jump: false,
        boost: false,
      });
    }
  }

  public setVisible(visible: boolean): void {
    if (this.disposed) return;
    if (this.isVisible === visible) return;
    this.isVisible = visible;
    this.container.classList.toggle('is-active', visible);
    this.container.setAttribute('aria-hidden', String(!visible));
    if (!visible) {
      this.clearTouchHold();
      this.puzzleOpen = false;
      this.morphOpen = false;
      this.pauseOpen = false;
      this.puzzleBackdrop.classList.remove('is-open');
      this.morphBackdrop.classList.remove('is-open');
      this.pauseBackdrop.classList.remove('is-open');
    } else {
      this.syncMinimapCanvasResolution();
    }
  }

  public update(
    exploreHud: ExploreHudState | null | undefined,
    settings: ParentSettings,
    activeGamepad = false
  ): void {
    if (this.disposed) return;

    const shouldShow = Boolean(exploreHud?.active);
    this.setVisible(shouldShow);
    if (!shouldShow || !exploreHud) return;

    this.lastHud = exploreHud;

    this.container.classList.toggle(
      'is-show-touch',
      Boolean(settings.showTouchControlsOnDesktop)
    );
    this.container.classList.toggle('has-gamepad', Boolean(activeGamepad));
    this.container.classList.toggle(
      'has-desktop-actions',
      Boolean(this.root.querySelector('.nb-desktop-hud.is-visible'))
    );

    // 1. Update Top-Left Profile Card
    const playerSpec = getNbSpecSafe(exploreHud.playerNumberId);
    renderMiniBlockTower(this.profileMiniTowerEl, exploreHud.playerNumberId, 7);
    this.profileNumEl.textContent = String(exploreHud.playerNumberId);
    applyNbBadgeStyle(this.profileBadgeEl, exploreHud.playerNumberId);
    this.profileNameEl.textContent = playerSpec.name;
    this.profileLevelEl.textContent = `Lv.${exploreHud.explorerLevel}`;
    this.profileRankEl.textContent = exploreHud.explorerRankTitle;

    const xpReq = Math.max(1, exploreHud.xpForNextLevel);
    const xpCur = Math.max(0, Math.min(xpReq, exploreHud.xpIntoLevel));
    const xpPct = Math.round((xpCur / xpReq) * 100);
    this.profileXpFillEl.style.width = `${xpPct}%`;
    this.profileXpTextEl.textContent = `${xpCur}/${xpReq} XP`;

    this.statStarsEl.textContent = String(exploreHud.stars);
    this.statQuestsEl.textContent = `${exploreHud.questsCompleted}/${exploreHud.questsTotal}`;
    this.statChestsEl.textContent = `${exploreHud.chestsOpened}/${exploreHud.chestsTotal}`;
    this.statBlobsEl.textContent = `${exploreHud.blobsCollected}/${exploreHud.blobsTotal}`;
    this.biomeTextEl.textContent = exploreHud.biomeName;

    // 2. Sync Live Education Level Toggle Pills (Top-Right & In-Modal)
    for (const [lvl, btn] of this.eduToggleButtons.entries()) {
      const act = exploreHud.educationLevel === lvl;
      btn.classList.toggle('is-active', act);
      btn.setAttribute('aria-pressed', String(act));
    }
    for (const [lvl, btn] of this.puzzleEduButtons.entries()) {
      const act = exploreHud.educationLevel === lvl;
      btn.classList.toggle('is-active', act);
      btn.setAttribute('aria-pressed', String(act));
    }

    // 3. Redraw Island Minimap Radar
    this.syncMinimapCanvasResolution();
    this.drawIslandMinimap(exploreHud);

    // 4. Floating Quest Toast Banner
    this.updateToast(exploreHud.recentToast);

    // 5. Contextual Proximity Action Pill & Bottom Quick Dock
    if (exploreHud.activePrompt && !exploreHud.activePuzzle && !exploreHud.morphPadOpen) {
      this.promptBtn.hidden = false;
      this.promptBtn.dataset.kind = exploreHud.activePrompt.kind;
      const isTouch =
        typeof window !== 'undefined' &&
        Boolean(window.matchMedia?.('(pointer: coarse)').matches);
      this.promptKeyEl.textContent = activeGamepad
        ? 'A'
        : isTouch
          ? 'TAP'
          : exploreHud.activePrompt.keyHint || 'E';
      this.promptLabelEl.textContent = exploreHud.activePrompt.label;
      this.promptIconWrapEl.replaceChildren(
        createPromptActionSvg(exploreHud.activePrompt.kind)
      );
    } else {
      this.promptBtn.hidden = true;
    }

    this.vehicleBtn.classList.toggle('is-on-foot', exploreHud.onFoot);
    this.vehicleBtn.classList.toggle('is-driving', !exploreHud.onFoot);
    this.vehicleIconWrapEl.replaceChildren(
      exploreHud.onFoot
        ? createWalkSvg('nb-explore-dock-svg')
        : createKartSvg('nb-explore-dock-svg')
    );
    this.vehicleStateEl.textContent = exploreHud.onFoot ? 'On Foot' : 'Driving Kart';
    this.vehicleActionEl.textContent = exploreHud.onFoot
      ? 'Hop in Kart'
      : 'Get Out & Walk';

    this.summonBtn.hidden = !exploreHud.onFoot;
    if (exploreHud.onFoot) {
      const dist = Math.max(0, Math.round(exploreHud.kartDistanceMeters));
      this.summonDistEl.textContent = dist <= 2 ? 'Right here!' : `${dist}m away`;
    }

    // 6. Dialogue & Puzzle Modal
    this.updatePuzzleModal(exploreHud);

    // 7. Magic Morph Pad Modal
    this.updateMorphModal(exploreHud);
  }

  private updateToast(toast: ExploreQuestToast | null): void {
    if (!toast) {
      this.toastEl.classList.remove('is-visible');
      this.lastToastId = '';
      return;
    }

    this.toastTitleEl.textContent = toast.title;
    this.toastSubtitleEl.textContent = toast.subtitle;
    this.toastEl.style.borderColor =
      toast.accentHex.trim().toLowerCase() === '#ffffff'
        ? '#FFB300'
        : toast.accentHex;

    this.toastRewardsEl.replaceChildren();
    if (toast.xp > 0) {
      this.toastRewardsEl.appendChild(
        el('span', 'nb-explore-toast-pill is-xp', `+${toast.xp} XP`)
      );
    }
    if (toast.stars > 0) {
      this.toastRewardsEl.appendChild(
        el('span', 'nb-explore-toast-pill is-star', `+${toast.stars} ★`)
      );
    }

    if (toast.id !== this.lastToastId) {
      this.lastToastId = toast.id;
      this.toastEl.classList.remove('is-visible');
      void this.toastEl.offsetWidth;
    }
    this.toastEl.classList.add('is-visible');
  }

  private updatePuzzleModal(hud: ExploreHudState): void {
    const puzzle = hud.activePuzzle;
    if (!puzzle) {
      if (this.puzzleOpen) {
        this.puzzleOpen = false;
        this.puzzleBackdrop.classList.remove('is-open');
        this.renderedPuzzleSignature = '';
        this.renderedPuzzleSolved = null;
        this.renderedPuzzleFeedback = null;
      }
      return;
    }

    if (!this.puzzleOpen) {
      this.puzzleOpen = true;
      this.clearTouchHold();
      this.puzzleBackdrop.classList.add('is-open');
    }

    const sig = `${puzzle.id}|${puzzle.educationLevel}|${puzzle.prompt}|${puzzle.choices.join(',')}`;
    if (sig !== this.renderedPuzzleSignature) {
      this.renderedPuzzleSignature = sig;
      this.renderedPuzzleSolved = null;
      this.renderedPuzzleFeedback = null;
      this.renderPuzzleContent(puzzle);
    }

    // Update attempt feedback / celebration banner
    if (hud.puzzleSolved) {
      if (this.renderedPuzzleSolved !== true) {
        this.renderedPuzzleSolved = true;
        this.puzzleFeedbackEl.hidden = true;
        this.puzzleCelebBannerEl.hidden = false;
        this.puzzleCelebTextEl.textContent = puzzle.celebration;

        this.puzzleCelebRewardsEl.replaceChildren(
          el('span', 'nb-explore-celeb-pill is-xp', `+${puzzle.xpReward} XP`),
          el('span', 'nb-explore-celeb-pill is-star', `+${puzzle.starReward} ★`)
        );
        if (puzzle.morphReward) {
          const rewardName =
            NUMBER_WORDS[puzzle.morphReward] ?? String(puzzle.morphReward);
          this.puzzleCelebRewardsEl.appendChild(
            el(
              'span',
              'nb-explore-celeb-pill is-morph',
              `Morph: ${puzzle.morphReward} ${rewardName}!`
            )
          );
        }

        for (let i = 0; i < this.puzzleChoiceBtns.length; i += 1) {
          const btn = this.puzzleChoiceBtns[i];
          const val = puzzle.choices[i];
          btn.disabled = true;
          btn.classList.toggle('is-correct', val === puzzle.correctChoice);
          btn.classList.toggle('is-dimmed', val !== puzzle.correctChoice);
        }
      }
    } else {
      this.renderedPuzzleSolved = false;
      this.puzzleCelebBannerEl.hidden = true;

      const feedbackMsg =
        hud.puzzleFeedback ??
        (hud.puzzleAttempts > 0 ? puzzle.hint : null);
      if (feedbackMsg !== this.renderedPuzzleFeedback) {
        this.renderedPuzzleFeedback = feedbackMsg;
        if (feedbackMsg) {
          this.puzzleFeedbackEl.textContent = feedbackMsg;
          this.puzzleFeedbackEl.hidden = false;
          this.puzzleFeedbackEl.classList.remove('is-shake');
          void this.puzzleFeedbackEl.offsetWidth;
          this.puzzleFeedbackEl.classList.add('is-shake');
        } else {
          this.puzzleFeedbackEl.hidden = true;
        }
      }
    }
  }

  private renderPuzzleContent(puzzle: ExplorePuzzle): void {
    const speakerId = clampNbId(puzzle.speakerNumber);
    const speakerSpec = getNbSpecSafe(speakerId);
    renderMiniBlockTower(this.puzzleSpeakerTower, speakerId, 6);
    this.puzzleSpeakerNum.textContent = String(speakerId);
    applyNbBadgeStyle(this.puzzleSpeakerBadge, speakerId);
    this.puzzleSpeakerNameEl.textContent = puzzle.speakerName || speakerSpec.name;

    const npcRole = puzzle.npcId ? EXPLORE_NPC_ROLE_MAP[puzzle.npcId] : undefined;
    this.puzzleSpeakerRoleEl.textContent = npcRole
      ? `${npcRole} • ${puzzle.title}`
      : puzzle.title;
    this.puzzleSkillTagEl.textContent = puzzle.skillTag;

    const cardBorder =
      speakerSpec.primaryColor.toLowerCase() === '#ffffff'
        ? '#E53935'
        : speakerSpec.primaryColor;
    this.puzzleCard.style.borderColor = cardBorder;

    this.puzzleGreetingEl.textContent = puzzle.greeting;
    this.puzzleGreetingEl.hidden = !puzzle.greeting.trim();
    this.puzzlePromptEl.textContent = puzzle.prompt;

    this.renderVisualMathWidget(puzzle.visual, puzzle);

    this.puzzleChoicesEl.replaceChildren();
    this.puzzleChoiceBtns = [];
    puzzle.choices.forEach((choice, idx) => {
      const btn = el('button', 'nb-btn nb-explore-choice-btn') as HTMLButtonElement;
      btn.type = 'button';
      const choiceId = clampNbId(choice);
      applyNbBadgeStyle(btn, choiceId);

      const keyHint = el('span', 'nb-explore-choice-key', String(idx + 1));
      const valSpan = el('span', 'nb-explore-choice-val', String(choice));
      btn.append(keyHint, valSpan);

      this.listen(btn, 'click', () => {
        if (this.lastHud?.puzzleSolved) return;
        this.handlers.onExploreAnswerPuzzle?.(choice);
      });
      this.puzzleChoiceBtns.push(btn);
      this.puzzleChoicesEl.appendChild(btn);
    });
  }

  private renderVisualMathWidget(
    visual: ExploreVisualModel,
    puzzle: ExplorePuzzle
  ): void {
    this.puzzleVisualStageEl.replaceChildren();
    this.puzzleVisualStageEl.dataset.kind = visual.kind;

    switch (visual.kind) {
      case 'counting': {
        const count = Math.max(
          1,
          Math.min(
            20,
            Math.round(
              visual.totalNum ??
                visual.targetNum ??
                visual.leftNum ??
                visual.highlightNum ??
                puzzle.speakerNumber
            )
          )
        );
        const wrap = el('div', 'nb-vis-counting');
        const grid = el('div', count > 10 ? 'nb-vis-cubes-grid is-wide' : 'nb-vis-cubes-grid');
        grid.style.gridTemplateColumns = `repeat(${Math.min(count > 10 ? 5 : 5, count)}, auto)`;

        const tapNote = el('div', 'nb-vis-caption', 'Tap each cube to count!');
        for (let i = 0; i < count; i += 1) {
          const cube = el('button', 'nb-vis-cube is-tappable') as HTMLButtonElement;
          cube.type = 'button';
          cube.setAttribute('aria-label', `Cube ${i + 1}`);
          const fill = getBlockFillColor(count, i);
          cube.style.backgroundColor = fill;
          if (fill.toLowerCase() === '#ffffff') {
            cube.style.borderColor = '#E53935';
            cube.style.color = '#E53935';
          } else {
            cube.style.color = getReadableText(fill);
          }
          cube.textContent = String(i + 1);
          cube.style.animationDelay = `${i * 35}ms`;
          cube.addEventListener('click', () => {
            cube.classList.toggle('is-counted');
          });
          grid.appendChild(cube);
        }
        wrap.append(grid, tapNote);
        this.puzzleVisualStageEl.appendChild(wrap);
        break;
      }

      case 'subitize-dice': {
        const count = Math.max(
          1,
          Math.min(
            12,
            Math.round(visual.totalNum ?? visual.targetNum ?? visual.leftNum ?? 5)
          )
        );
        const diceMaps: Record<number, number[]> = {
          1: [4],
          2: [0, 8],
          3: [0, 4, 8],
          4: [0, 2, 6, 8],
          5: [0, 2, 4, 6, 8],
          6: [0, 2, 3, 5, 6, 8],
        };
        const wrap = el('div', 'nb-vis-dice-row');
        const diceValues: number[] =
          visual.leftNum && visual.rightNum
            ? [
                Math.max(1, Math.min(6, Math.round(visual.leftNum))),
                Math.max(1, Math.min(6, Math.round(visual.rightNum))),
              ]
            : count <= 6
              ? [count]
              : [6, Math.max(1, Math.min(6, count - 6))];

        for (const dieVal of diceValues) {
          const die = el('div', 'nb-vis-die');
          const spec = getNbSpecSafe(dieVal);
          const pipColor =
            spec.primaryColor.toLowerCase() === '#ffffff'
              ? '#E53935'
              : spec.primaryColor;
          const active = new Set(diceMaps[dieVal] ?? []);
          for (let i = 0; i < 9; i += 1) {
            const cell = el(
              'span',
              active.has(i) ? 'nb-vis-pip is-on' : 'nb-vis-pip is-off'
            );
            if (active.has(i)) {
              cell.style.backgroundColor = pipColor;
            }
            die.appendChild(cell);
          }
          wrap.appendChild(die);
        }
        this.puzzleVisualStageEl.appendChild(wrap);
        break;
      }

      case 'ten-frame': {
        const targetCap = Math.max(
          1,
          Math.min(20, Math.round(visual.targetNum ?? visual.totalNum ?? 10))
        );
        const isFiveFrame = targetCap <= 5;
        const frames = targetCap > 10 ? 2 : 1;
        const cellsPerFrame = isFiveFrame ? 5 : 10;
        const filled = Math.max(
          0,
          Math.min(frames * cellsPerFrame, Math.round(visual.leftNum ?? visual.highlightNum ?? 6))
        );
        const added = Math.max(
          0,
          Math.min(frames * cellsPerFrame - filled, Math.round(visual.rightNum ?? 0))
        );
        const primarySpec = getNbSpecSafe(Math.max(1, filled));
        const primaryColor =
          primarySpec.primaryColor.toLowerCase() === '#ffffff'
            ? '#E53935'
            : primarySpec.primaryColor;
        const addedSpec = getNbSpecSafe(Math.max(1, added || 1));
        const addedColor =
          addedSpec.primaryColor.toLowerCase() === '#ffffff'
            ? '#FB8C00'
            : addedSpec.primaryColor;

        const pair = el('div', frames > 1 ? 'nb-vis-tf-pair is-dual' : 'nb-vis-tf-pair');
        for (let f = 0; f < frames; f += 1) {
          const trayClass = isFiveFrame
            ? 'nb-vis-tf-tray is-five'
            : frames > 1
              ? 'nb-vis-tf-tray is-compact'
              : 'nb-vis-tf-tray';
          const tray = el('div', trayClass);
          for (let i = 0; i < cellsPerFrame; i += 1) {
            const idx = f * cellsPerFrame + i;
            const cell = el('span', 'nb-vis-tf-cell');
            if (idx < filled) {
              cell.classList.add('is-filled');
              cell.style.backgroundColor = isRainbowId(filled)
                ? getBlockFillColor(filled, idx)
                : primaryColor;
            } else if (idx < filled + added) {
              cell.classList.add('is-added');
              cell.style.backgroundColor = addedColor;
            } else {
              cell.classList.add('is-empty');
            }
            tray.appendChild(cell);
          }
          pair.appendChild(tray);
        }
        this.puzzleVisualStageEl.appendChild(pair);
        break;
      }

      case 'number-bond': {
        const parts = visual.parts ?? [];
        const hasTotal = visual.totalNum !== undefined && visual.totalNum > 0;
        const leftVal = visual.leftNum ?? parts[0];
        const rightVal = visual.rightNum ?? parts[1];
        const totalLabel = hasTotal ? String(visual.totalNum) : '?';
        const leftLabel = leftVal !== undefined ? String(leftVal) : '?';
        const rightLabel = rightVal !== undefined ? String(rightVal) : '?';

        const bond = el('div', 'nb-vis-bond');
        const svgLines = svgEl('svg', {
          viewBox: '0 0 220 68',
          class: 'nb-vis-bond-lines',
          'aria-hidden': 'true',
        });
        svgLines.append(
          svgEl('line', {
            x1: '110',
            y1: '10',
            x2: '52',
            y2: '60',
            stroke: '#90B4E8',
            'stroke-width': '5',
            'stroke-linecap': 'round',
          }),
          svgEl('line', {
            x1: '110',
            y1: '10',
            x2: '168',
            y2: '60',
            stroke: '#90B4E8',
            'stroke-width': '5',
            'stroke-linecap': 'round',
          })
        );

        const makeBondNode = (label: string, val?: number): HTMLElement => {
          const node = el(
            'div',
            label === '?' ? 'nb-vis-bond-node is-mystery' : 'nb-vis-bond-node',
            label
          );
          if (label !== '?' && val !== undefined) {
            applyNbBadgeStyle(node, clampNbId(val));
          }
          return node;
        };

        const topNode = makeBondNode(totalLabel, visual.totalNum);
        topNode.classList.add('is-whole');
        const bottomRow = el('div', 'nb-vis-bond-parts');
        bottomRow.append(
          makeBondNode(leftLabel, leftVal),
          el('span', 'nb-vis-bond-plus', '+'),
          makeBondNode(rightLabel, rightVal)
        );
        bond.append(topNode, svgLines, bottomRow);
        this.puzzleVisualStageEl.appendChild(bond);
        break;
      }

      case 'equation-blocks': {
        const left = Math.max(1, Math.min(20, Math.round(visual.leftNum ?? visual.parts?.[0] ?? 3)));
        const right = Math.max(1, Math.min(20, Math.round(visual.rightNum ?? visual.parts?.[1] ?? 2)));
        const promptLower = puzzle.prompt.toLowerCase();
        const op: '+' | '−' | '×' | '÷' =
          promptLower.includes('×') || promptLower.includes('times') || promptLower.includes('groups of')
            ? '×'
            : promptLower.includes('÷') || promptLower.includes('share')
              ? '÷'
              : promptLower.includes('−') ||
                  promptLower.includes(' - ') ||
                  promptLower.includes('take away') ||
                  promptLower.includes('left') ||
                  promptLower.includes('minus')
                ? '−'
                : '+';

        const eqWrap = el('div', 'nb-vis-eq-wrap');
        const makeGroup = (val: number, faded = false): HTMLElement => {
          const box = el('div', faded ? 'nb-vis-eq-group is-faded' : 'nb-vis-eq-group');
          const chip = el('span', 'nb-vis-eq-chip', String(val));
          applyNbBadgeStyle(chip, clampNbId(val));
          const cubes = el('div', 'nb-vis-eq-cubes');
          const shown = Math.min(10, val);
          for (let i = 0; i < shown; i += 1) {
            const c = el('span', faded ? 'nb-vis-mini-cube is-ghost' : 'nb-vis-mini-cube');
            const fill = getBlockFillColor(val, i);
            if (!faded) {
              c.style.backgroundColor = fill;
              if (fill.toLowerCase() === '#ffffff') c.style.borderColor = '#E53935';
            }
            cubes.appendChild(c);
          }
          box.append(chip, cubes);
          return box;
        };

        eqWrap.append(
          makeGroup(left),
          el('span', 'nb-vis-eq-op', op),
          makeGroup(right, op === '−'),
          el('span', 'nb-vis-eq-op', '='),
          el('span', 'nb-vis-eq-qmark', '?')
        );
        this.puzzleVisualStageEl.appendChild(eqWrap);
        break;
      }

      case 'pattern': {
        const seq = visual.patternSeq ?? [2, 4, null, 8];
        const row = el('div', 'nb-vis-pattern');
        seq.forEach((item, idx) => {
          if (idx > 0) {
            row.appendChild(el('span', 'nb-vis-pattern-arrow', '→'));
          }
          if (item === null) {
            row.appendChild(el('span', 'nb-vis-stone is-mystery', '?'));
          } else {
            const stone = el('span', 'nb-vis-stone', String(item));
            applyNbBadgeStyle(stone, clampNbId(item));
            row.appendChild(stone);
          }
        });
        this.puzzleVisualStageEl.appendChild(row);
        break;
      }

      case 'array-grid': {
        const rows = Math.max(1, Math.min(6, Math.round(visual.rows ?? visual.leftNum ?? 3)));
        const cols = Math.max(1, Math.min(10, Math.round(visual.cols ?? visual.rightNum ?? 4)));
        const total = clampNbId(rows * cols);

        const wrap = el('div', 'nb-vis-array-wrap');
        const dims = el('div', 'nb-vis-array-dims', `${rows} rows × ${cols} across`);
        const grid = el('div', 'nb-vis-array-grid');
        grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
        for (let r = 0; r < rows; r += 1) {
          for (let c = 0; c < cols; c += 1) {
            const cell = el('span', 'nb-vis-array-cell');
            const fill = getBlockFillColor(total, r * cols + c);
            cell.style.backgroundColor = fill;
            if (fill.toLowerCase() === '#ffffff') {
              cell.style.borderColor = '#E53935';
            }
            grid.appendChild(cell);
          }
        }
        wrap.append(dims, grid);
        this.puzzleVisualStageEl.appendChild(wrap);
        break;
      }

      case 'fair-share': {
        const total = Math.max(2, Math.min(20, Math.round(visual.totalNum ?? visual.leftNum ?? 8)));
        const groups = Math.max(2, Math.min(6, Math.round(visual.rightNum ?? visual.cols ?? 2)));
        const perGroup = Math.max(1, Math.floor(total / groups));

        const wrap = el('div', 'nb-vis-share-wrap');
        const head = el('div', 'nb-vis-caption', `${total} blocks shared into ${groups} equal baskets`);
        const baskets = el('div', 'nb-vis-share-baskets');
        for (let g = 0; g < groups; g += 1) {
          const basket = el('div', 'nb-vis-share-basket');
          const basketLabel = el('span', 'nb-vis-basket-tag', `Team ${g + 1}`);
          const cubes = el('div', 'nb-vis-basket-cubes');
          for (let b = 0; b < perGroup; b += 1) {
            const cube = el('span', 'nb-vis-mini-cube');
            const fill = getBlockFillColor(total, g * perGroup + b);
            cube.style.backgroundColor = fill;
            if (fill.toLowerCase() === '#ffffff') cube.style.borderColor = '#E53935';
            cubes.appendChild(cube);
          }
          basket.append(basketLabel, cubes);
          baskets.appendChild(basket);
        }
        wrap.append(head, baskets);
        this.puzzleVisualStageEl.appendChild(wrap);
        break;
      }

      case 'place-value': {
        const val = Math.max(
          1,
          Math.min(20, Math.round(visual.totalNum ?? visual.targetNum ?? visual.leftNum ?? 14))
        );
        const tens = Math.floor(val / 10);
        const ones = val % 10;

        const mat = el('div', 'nb-vis-pv-mat');

        const tensCol = el('div', 'nb-vis-pv-col');
        tensCol.appendChild(el('div', 'nb-vis-pv-heading', 'Tens'));
        const rodsRow = el('div', 'nb-vis-pv-items');
        if (tens === 0) {
          rodsRow.appendChild(el('span', 'nb-vis-pv-none', '0'));
        } else {
          for (let t = 0; t < tens; t += 1) {
            const rod = el('div', 'nb-vis-ten-rod');
            for (let i = 0; i < 10; i += 1) {
              rod.appendChild(el('span', 'nb-vis-rod-cube'));
            }
            rodsRow.appendChild(rod);
          }
        }
        tensCol.appendChild(rodsRow);

        const onesCol = el('div', 'nb-vis-pv-col');
        onesCol.appendChild(el('div', 'nb-vis-pv-heading', 'Ones'));
        const onesRow = el('div', 'nb-vis-pv-ones-grid');
        if (ones === 0) {
          onesRow.appendChild(el('span', 'nb-vis-pv-none', '0'));
        } else {
          const oneFill = getNbSpecSafe(ones).primaryColor;
          for (let o = 0; o < ones; o += 1) {
            const cube = el('span', 'nb-vis-pv-one-cube');
            cube.style.backgroundColor =
              isRainbowId(ones) ? getBlockFillColor(ones, o) : oneFill;
            if (cube.style.backgroundColor.toLowerCase() === 'rgb(255, 255, 255)') {
              cube.style.borderColor = '#E53935';
            }
            onesRow.appendChild(cube);
          }
        }
        onesCol.appendChild(onesRow);

        mat.append(tensCol, onesCol);
        this.puzzleVisualStageEl.appendChild(mat);
        break;
      }
    }
  }

  private updateMorphModal(hud: ExploreHudState): void {
    const open = Boolean(hud.morphPadOpen);
    if (this.morphOpen !== open) {
      this.morphOpen = open;
      this.morphBackdrop.classList.toggle('is-open', open);
      if (open) {
        this.clearTouchHold();
      }
    }
    if (!open) return;

    this.morphCurrentBadgeEl.textContent = String(hud.playerNumberId);
    applyNbBadgeStyle(this.morphCurrentBadgeEl, hud.playerNumberId);

    for (const [id, tile] of this.morphTileButtons.entries()) {
      tile.classList.toggle('is-active', id === hud.playerNumberId);
    }
  }

  private syncMinimapCanvasResolution(): void {
    const isCompact =
      typeof window !== 'undefined' && window.innerWidth <= 640;
    const size = isCompact ? 88 : 124;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(size * dpr);
    if (
      this.minimapSizePx !== size ||
      this.minimapCanvas.width !== targetW ||
      this.minimapCanvas.height !== targetW
    ) {
      this.minimapSizePx = size;
      this.minimapCanvas.width = targetW;
      this.minimapCanvas.height = targetW;
      this.minimapCanvas.style.width = `${size}px`;
      this.minimapCanvas.style.height = `${size}px`;
      const ctx = this.minimapCanvas.getContext('2d');
      this.minimapCtx = ctx;
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    }
  }

  private drawIslandMinimap(hud: ExploreHudState): void {
    const ctx = this.minimapCtx;
    if (!ctx) return;

    const size = this.minimapSizePx;
    const half = size * 0.5;
    ctx.clearRect(0, 0, size, size);

    // Compute world bounds from markers (with generous minimum island radius)
    let minX = -115;
    let maxX = 115;
    let minZ = -115;
    let maxZ = 115;
    for (const m of hud.markers) {
      if (m.x < minX) minX = m.x - 18;
      if (m.x > maxX) maxX = m.x + 18;
      if (m.z < minZ) minZ = m.z - 18;
      if (m.z > maxZ) maxZ = m.z + 18;
    }
    const span = Math.max(maxX - minX, maxZ - minZ, 220);
    const pad = size * 0.1;
    const scale = (size - pad * 2) / span;
    const midX = (minX + maxX) * 0.5;
    const midZ = (minZ + maxZ) * 0.5;

    const proj = (x: number, z: number): { cx: number; cy: number } => ({
      cx: half + (x - midX) * scale,
      cy: half + (z - midZ) * scale,
    });

    // 1. Ocean backdrop + subtle radar ring
    ctx.save();
    ctx.fillStyle = '#0f2847';
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(129, 212, 250, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(half, half, half - 4, 0, Math.PI * 2);
    ctx.stroke();

    // 2. Island silhouette (lush green landmass centered at origin)
    const center = proj(0, 0);
    const islandR = Math.min(half - 8, 108 * scale);
    ctx.fillStyle = '#388e3c';
    ctx.strokeStyle = '#ffe082';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(center.cx, center.cy, islandR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner meadow highlight
    ctx.fillStyle = 'rgba(102, 187, 106, 0.55)';
    ctx.beginPath();
    ctx.arc(center.cx, center.cy, islandR * 0.78, 0, Math.PI * 2);
    ctx.fill();

    // 3. Ring road + cross plaza avenues
    const ringR = islandR * 0.68;
    ctx.strokeStyle = 'rgba(232, 240, 254, 0.55)';
    ctx.lineWidth = size >= 110 ? 5 : 3.5;
    ctx.beginPath();
    ctx.arc(center.cx, center.cy, ringR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = size >= 110 ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(center.cx - ringR, center.cy);
    ctx.lineTo(center.cx + ringR, center.cy);
    ctx.moveTo(center.cx, center.cy - ringR);
    ctx.lineTo(center.cx, center.cy + ringR);
    ctx.stroke();

    // Center Fountain Plaza landmark
    ctx.fillStyle = '#29B6F6';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(center.cx, center.cy, size >= 110 ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 4. Markers (blobs -> chests/morph/fountain -> NPCs -> parked kart -> player)
    const drawMarker = (m: ExploreMinimapMarker): void => {
      const { cx, cy } = proj(m.x, m.z);
      ctx.save();
      ctx.translate(cx, cy);
      if (m.kind === 'blob') {
        if (!m.completed) {
          ctx.fillStyle = '#FF9800';
          ctx.beginPath();
          ctx.arc(0, 0, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (m.kind === 'fountain') {
        ctx.fillStyle = '#4FC3F7';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(0, 0, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (m.kind === 'morph') {
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#AB47BC';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.fillRect(-3.6, -3.6, 7.2, 7.2);
        ctx.strokeRect(-3.6, -3.6, 7.2, 7.2);
      } else if (m.kind === 'chest') {
        ctx.fillStyle = m.completed ? 'rgba(200, 210, 224, 0.55)' : '#FFB300';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.fillRect(-3, -2.5, 6, 5);
        ctx.strokeRect(-3, -2.5, 6, 5);
      } else if (m.kind === 'npc') {
        const done = Boolean(m.completed);
        ctx.fillStyle = done ? '#66BB6A' : '#FFD54F';
        ctx.strokeStyle = done ? '#ffffff' : '#1b2a4a';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, size >= 110 ? 4.8 : 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (done) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(-2, 0.2);
          ctx.lineTo(-0.4, 1.8);
          ctx.lineTo(2.4, -1.6);
          ctx.stroke();
        }
      } else if (m.kind === 'kart') {
        ctx.fillStyle = '#29B6F6';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.fillRect(-4.5, -3, 9, 6);
        ctx.strokeRect(-4.5, -3, 9, 6);
      }
      ctx.restore();
    };

    const order: Record<ExploreMinimapMarker['kind'], number> = {
      blob: 1,
      fountain: 2,
      chest: 3,
      morph: 4,
      npc: 5,
      kart: 6,
      player: 7,
    };
    const sorted = hud.markers
      .filter((m) => m.kind !== 'player')
      .slice()
      .sort((a, b) => order[a.kind] - order[b.kind]);
    for (const m of sorted) {
      drawMarker(m);
    }

    // Also render parked kart if onFoot and not explicitly duplicated in markers
    const hasKartMarker = hud.markers.some((m) => m.kind === 'kart');
    if (hud.onFoot && !hasKartMarker) {
      drawMarker({
        id: 'parked-kart',
        kind: 'kart',
        x: hud.kartParkedX,
        z: hud.kartParkedZ,
      });
    }

    // 5. Directional Player Arrow on top
    const playerCoord = proj(hud.worldX, hud.worldZ);
    ctx.save();
    ctx.translate(playerCoord.cx, playerCoord.cy);
    ctx.rotate(Math.PI - hud.headingRad);

    ctx.fillStyle = 'rgba(255, 213, 79, 0.42)';
    ctx.beginPath();
    ctx.arc(0, 0, size >= 110 ? 9 : 7, 0, Math.PI * 2);
    ctx.fill();

    const pSpec = getNbSpecSafe(hud.playerNumberId);
    ctx.fillStyle =
      pSpec.primaryColor.toLowerCase() === '#ffffff' ? '#E53935' : pSpec.primaryColor;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    const r = size >= 110 ? 6.8 : 5.4;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r * 0.78, r * 0.75);
    ctx.lineTo(0, r * 0.35);
    ctx.lineTo(-r * 0.78, r * 0.75);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clearTouchHold();
    for (const off of this.cleanups) {
      off();
    }
    this.cleanups.length = 0;
    this.eduToggleButtons.clear();
    this.puzzleEduButtons.clear();
    this.morphTileButtons.clear();
    this.puzzleChoiceBtns = [];
    this.container?.remove();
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
