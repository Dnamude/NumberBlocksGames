import {
  EXPLORE_NPCS,
  EXPLORE_REALMS,
  getEducationLevelLabel,
} from '../data/exploreCurriculum';
import {
  ALL_NUMBERBLOCK_IDS,
  NUMBERBLOCK_SPECS,
  NUMBER_WORDS,
} from '../data/numberblocks';
import type { InputRouter } from '../engine/InputRouter';
import {
  AgeBand,
  EducationLevel,
  ExploreHudState,
  ExploreMinimapMarker,
  ExplorePromptAction,
  ExplorePuzzle,
  ExploreQuestToast,
  ExploreTeleportPoint,
  ExploreVisualModel,
  NumberblockId,
  ParentSettings,
} from '../types/game';
import type { UIHandlers } from './UIManager';

export interface ExploreUIHandlers extends UIHandlers {
  onExploreOpenSettings?: (alreadyPaused?: boolean) => void;
  onExplorePauseChange?: (paused: boolean) => void;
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
  shrine: 'Realm Shrine',
  'realm-host': 'Realm Host',
  'realm-chest': 'Realm Treasure',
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

function createMapSvg(className?: string): SVGSVGElement {
  const svg = svgEl('svg', {
    viewBox: '0 0 24 24',
    fill: 'none',
    'aria-hidden': 'true',
    ...(className ? { class: className } : {}),
  });
  svg.append(
    svgEl('path', {
      d: 'M3 6.2 9 3.6l6 2.6 6-2.6v14.2l-6 2.6-6-2.6-6 2.6V6.2Z',
      fill: '#E0F2FE',
      stroke: '#0284C7',
      'stroke-width': '1.8',
      'stroke-linejoin': 'round',
    }),
    svgEl('path', {
      d: 'M9 3.6v14.2M15 6.2v14.2',
      stroke: '#0369A1',
      'stroke-width': '1.6',
      'stroke-linecap': 'round',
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

function createMinimizeSvg(): SVGSVGElement {
  const svg = svgEl('svg', { viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true' });
  svg.appendChild(
    svgEl('path', {
      d: 'M5 14h14',
      stroke: 'currentColor',
      'stroke-width': '2.8',
      'stroke-linecap': 'round',
    })
  );
  return svg;
}

function createRestoreSvg(): SVGSVGElement {
  const svg = svgEl('svg', { viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true' });
  svg.appendChild(
    svgEl('path', {
      d: 'M6 15l6-6 6 6',
      stroke: 'currentColor',
      'stroke-width': '2.8',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    })
  );
  return svg;
}

function createEyeSvg(): SVGSVGElement {
  const svg = svgEl('svg', { viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true' });
  svg.append(
    svgEl('path', {
      d: 'M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5-9.5-6.5-9.5-6.5Z',
      stroke: 'currentColor',
      'stroke-width': '2.2',
      'stroke-linejoin': 'round',
    }),
    svgEl('circle', {
      cx: '12',
      cy: '12',
      r: '3.2',
      fill: 'currentColor',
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

function createSplitSvg(className?: string): SVGSVGElement {
  const svg = svgEl('svg', {
    viewBox: '0 0 24 24',
    fill: 'none',
    'aria-hidden': 'true',
    ...(className ? { class: className } : {}),
  });
  svg.append(
    svgEl('rect', {
      x: '3',
      y: '6.5',
      width: '7',
      height: '11',
      rx: '2',
      fill: '#FFB300',
      stroke: 'currentColor',
      'stroke-width': '1.8',
    }),
    svgEl('rect', {
      x: '14',
      y: '6.5',
      width: '7',
      height: '11',
      rx: '2',
      fill: '#29B6F6',
      stroke: 'currentColor',
      'stroke-width': '1.8',
    }),
    svgEl('path', {
      d: 'M12 3.5v17',
      stroke: '#E53935',
      'stroke-width': '2',
      'stroke-linecap': 'round',
      'stroke-dasharray': '2.5 2.5',
    })
  );
  return svg;
}

function createReshapeSvg(className?: string): SVGSVGElement {
  const svg = svgEl('svg', {
    viewBox: '0 0 24 24',
    fill: 'none',
    'aria-hidden': 'true',
    ...(className ? { class: className } : {}),
  });
  svg.append(
    svgEl('rect', { x: '3.5', y: '4', width: '7', height: '7', rx: '1.8', fill: '#AB47BC', stroke: 'currentColor', 'stroke-width': '1.6' }),
    svgEl('rect', { x: '13.5', y: '4', width: '7', height: '7', rx: '1.8', fill: '#FB8C00', stroke: 'currentColor', 'stroke-width': '1.6' }),
    svgEl('rect', { x: '3.5', y: '13', width: '7', height: '7', rx: '1.8', fill: '#43A047', stroke: 'currentColor', 'stroke-width': '1.6' }),
    svgEl('rect', { x: '13.5', y: '13', width: '7', height: '7', rx: '1.8', fill: '#29B6F6', stroke: 'currentColor', 'stroke-width': '1.6' })
  );
  return svg;
}

function createSpeakerSvg(className?: string): SVGSVGElement {
  const svg = svgEl('svg', {
    viewBox: '0 0 24 24',
    fill: 'none',
    'aria-hidden': 'true',
    ...(className ? { class: className } : {}),
  });
  svg.append(
    svgEl('path', {
      d: 'M4.5 9.5h4l5-4v13l-5-4h-4v-5Z',
      fill: 'currentColor',
      stroke: 'currentColor',
      'stroke-width': '1.6',
      'stroke-linejoin': 'round',
    }),
    svgEl('path', {
      d: 'M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12',
      stroke: 'currentColor',
      'stroke-width': '2.1',
      'stroke-linecap': 'round',
    })
  );
  return svg;
}

function getFactorLayoutsForNumber(
  n: number,
  preferCols?: number,
  preferRows?: number
): Array<{ cols: number; rows: number }> {
  const target = Math.max(1, Math.min(20, Math.round(n)));
  const nonTrivial: Array<{ cols: number; rows: number }> = [];
  const all: Array<{ cols: number; rows: number }> = [];

  for (let cols = 1; cols <= target; cols += 1) {
    if (target % cols !== 0) continue;
    const rows = target / cols;
    all.push({ cols, rows });
    if (cols >= 2 && rows >= 2) {
      nonTrivial.push({ cols, rows });
    }
  }

  const chosen = nonTrivial.length >= 2 ? nonTrivial : all;
  if (
    preferCols &&
    preferRows &&
    preferCols * preferRows === target &&
    !chosen.some((l) => l.cols === preferCols && l.rows === preferRows)
  ) {
    chosen.push({ cols: preferCols, rows: preferRows });
    chosen.sort((a, b) => a.cols - b.cols);
  }
  return chosen;
}

function createPromptActionSvg(kind: ExplorePromptAction['kind']): SVGSVGElement {
  switch (kind) {
    case 'hop-in':
    case 'hop-out':
      return createKartSvg('nb-explore-prompt-svg');
    case 'open-chest':
    case 'open-realm-chest':
      return createChestSvg('nb-explore-prompt-svg');
    case 'morph-pad':
      return createGaragePickSvg();
    case 'weight-pad':
      return createReshapeSvg('nb-explore-prompt-svg');
    case 'combine-buddy':
      return createSplitSvg('nb-explore-prompt-svg');
    case 'solve-shrine':
      return createStarSvg('nb-explore-prompt-svg');
    case 'locked-realm':
      return createMapSvg('nb-explore-prompt-svg');
    case 'talk-npc':
    case 'talk-realm-host':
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
  private goalBadgeEl!: HTMLElement;
  private goalBadgeIconEl!: HTMLElement;
  private goalBadgeTextEl!: HTMLElement;
  private coopBadgeEl!: HTMLElement;
  private coopBadgeTextEl!: HTMLElement;
  private statStarsEl!: HTMLElement;
  private statQuestsEl!: HTMLElement;
  private statChestsEl!: HTMLElement;
  private statBlobsEl!: HTMLElement;
  private statPadsEl!: HTMLElement;
  private statDistrictsEl!: HTMLElement;
  private biomeTextEl!: HTMLElement;

  // Top-Right Minimap, Edu Level Toggle & Utility Buttons
  private topRightEl!: HTMLElement;
  private eduToggleButtons = new Map<EducationLevel, HTMLButtonElement>();
  private minimapCanvas!: HTMLCanvasElement;
  private minimapCtx: CanvasRenderingContext2D | null = null;
  private minimapStaticCanvas: HTMLCanvasElement | null = null;
  private minimapStaticCtx: CanvasRenderingContext2D | null = null;
  private minimapStaticKey = '';
  private minimapSizePx = 124;

  // Floating Quest Reward Toast & Weight Pad Feedback
  private toastEl!: HTMLElement;
  private toastTitleEl!: HTMLElement;
  private toastSubtitleEl!: HTMLElement;
  private toastRewardsEl!: HTMLElement;
  private lastToastId = '';
  private padFeedbackEl!: HTMLElement;
  private lastPadFeedback = '';

  // Bottom Proximity Action Pill, Quick Dock & Virtual Thumbstick
  private controlsRowEl!: HTMLElement;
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
  private splitBtn!: HTMLButtonElement;
  private reshapeBtn!: HTMLButtonElement;
  private reshapeStateEl!: HTMLElement;
  private kbdHintEl!: HTMLElement;

  // Touch Thumbstick & Hop Button
  private stickBaseEl!: HTMLElement;
  private stickKnobEl!: HTMLElement;
  private hopBtn!: HTMLButtonElement;
  private stickPointerId: number | null = null;
  private readonly hopPointers = new Set<number>();

  // Interactive Math RPG Lower-Third Dialogue & Puzzle Dock
  private puzzleBackdrop!: HTMLElement;
  private puzzleCard!: HTMLElement;
  private puzzleSpeakerBadge!: HTMLElement;
  private puzzleSpeakerTower!: HTMLElement;
  private puzzleSpeakerNum!: HTMLElement;
  private puzzleSpeakerNameEl!: HTMLElement;
  private puzzleSpeakerRoleEl!: HTMLElement;
  private puzzleSkillTagEl!: HTMLElement;
  private puzzleSpeakBtn!: HTMLButtonElement;
  private puzzleEduButtons = new Map<EducationLevel, HTMLButtonElement>();
  private puzzleGreetingEl!: HTMLElement;
  private puzzlePromptEl!: HTMLElement;
  private puzzleVisualStageEl!: HTMLElement;
  private puzzleCountAlongBtn!: HTMLButtonElement;
  private puzzleCountAlongPill!: HTMLElement;
  private puzzleFeedbackEl!: HTMLElement;
  private puzzleCelebBannerEl!: HTMLElement;
  private puzzleCelebTextEl!: HTMLElement;
  private puzzleCelebRewardsEl!: HTMLElement;
  private puzzleChoicesEl!: HTMLElement;
  private puzzleChoiceBtns: HTMLButtonElement[] = [];
  private puzzleKeepExploringBtn!: HTMLButtonElement;
  private currentSpeakerId: NumberblockId = 4;
  private activePuzzleData: ExplorePuzzle | null = null;
  private wrongChoicesForPuzzle = new Set<number>();
  private puzzleSubmittedLocked = false;
  private lastPuzzleSubmitMs = 0;
  private lastPuzzleFocusIndex: number | null = null;
  private exploreKeyboardFocusIndex: number | null = null;
  private manipulativeControls: HTMLButtonElement[] = [];
  private renderedPuzzleSignature = '';
  private lastPuzzleId = '';
  private renderedPuzzleSolved: boolean | null = null;
  private renderedPuzzleFeedback: string | null = null;
  private lastCountAlongKey = '';
  private puzzleMinimizeBtn!: HTMLButtonElement;
  private puzzleMinSummaryEl!: HTMLElement;
  private puzzleMinimized = false;

  // Magic Morph Pad Modal (1..20)
  private morphBackdrop!: HTMLElement;
  private morphCard!: HTMLElement;
  private morphSubEl!: HTMLElement;
  private morphCurrentBadgeEl!: HTMLElement;
  private morphGridEl!: HTMLElement;
  private morphTileButtons = new Map<NumberblockId, HTMLButtonElement>();
  private morphLayoutsSectionEl!: HTMLElement;
  private morphLayoutsRowEl!: HTMLElement;
  private morphMinimizeBtn!: HTMLButtonElement;
  private morphMinimized = false;
  private lastMorphKey = '';

  // Pause Quick Overlay
  private pauseBackdrop!: HTMLElement;
  private pauseCard!: HTMLElement;
  private pauseStatsEl!: HTMLElement;
  private pauseMinimizeBtn!: HTMLButtonElement;
  private pauseMinimized = false;
  private pauseOpen = false;

  // HUD Clean-View Toggle & World Map
  private mapUtilBtn!: HTMLButtonElement;
  private hudToggleBtn!: HTMLButtonElement;
  private hudToggleLabelEl!: HTMLElement;
  private hudMinimized = false;

  // Overhead World Map Overlay
  private worldMapBackdrop!: HTMLElement;
  private worldMapCanvas!: HTMLCanvasElement;
  private worldMapCtx: CanvasRenderingContext2D | null = null;
  private worldMapPointsCache: ExploreTeleportPoint[] = [];
  private worldMapSubtitleEl!: HTMLElement;
  private worldMapDetailTitleEl!: HTMLElement;
  private worldMapDetailSubEl!: HTMLElement;
  private worldMapActionBtn!: HTMLButtonElement;
  private worldMapListEl!: HTMLElement;
  private worldMapOpen = false;
  private selectedTeleportId: string | null = null;
  private worldMapHitTargets: Array<{ id: string; x: number; y: number; r: number }> = [];
  private lastWorldMapListSig = '';

  // InputRouter, Age Band, Viewport Caching & HUD Diff State
  private inputRouter: InputRouter | null = null;
  private unregisterRouterKeyHandler: (() => void) | null = null;
  private legacyWindowKeyHandler: ((e: KeyboardEvent) => void) | null = null;
  private ageBand: AgeBand = 'kid';
  private leftHandedTouch = false;
  private isCoarsePointer = false;
  private isCompactViewport = false;
  private desktopHudEl: HTMLElement | null = null;
  private lastDesktopActionsVisible: boolean | null = null;
  private lastShowTouch: boolean | null = null;
  private lastActiveGamepad: boolean | null = null;
  private lastPlayerNumberId: NumberblockId | null = null;
  private lastLevelRankKey = '';
  private lastXpKey = '';
  private lastStatsKey = '';
  private lastGoalKey = '';
  private lastEduLevel: EducationLevel | null = null;
  private lastPromptSig = '';
  private lastPromptKind: ExplorePromptAction['kind'] | null = null;
  private lastOnFoot: boolean | null = null;
  private lastSummonText = '';
  private lastCanSplit: boolean | null = null;
  private lastReshapeKey = '';
  private lastCoopKey = '';

  private isVisible = false;
  private puzzleOpen = false;
  private morphOpen = false;
  private disposed = false;
  private lastHud: ExploreHudState | null = null;
  private readonly cleanups: Array<() => void> = [];

  constructor(root: HTMLElement, handlers: ExploreUIHandlers) {
    this.root = root;
    this.handlers = handlers;

    this.bindViewportListeners();
    this.buildDom();
    this.bindGlobalKeys();
    this.setAgeBand('kid');
    this.setVisible(false);
  }

  private bindViewportListeners(): void {
    if (typeof window === 'undefined') return;
    this.isCompactViewport = window.innerWidth <= 640;

    const onResize = (): void => {
      if (this.disposed) return;
      const compact = window.innerWidth <= 640;
      if (compact !== this.isCompactViewport) {
        this.isCompactViewport = compact;
        this.minimapStaticKey = '';
      }
      if (this.isVisible && this.minimapCanvas) {
        this.syncMinimapCanvasResolution();
      }
    };
    window.addEventListener('resize', onResize, { passive: true });
    this.cleanups.push(() => window.removeEventListener('resize', onResize));

    if (typeof window.matchMedia === 'function') {
      try {
        const coarseMq = window.matchMedia('(pointer: coarse)');
        this.isCoarsePointer = coarseMq.matches;
        const onCoarseChange = (ev: MediaQueryListEvent): void => {
          this.isCoarsePointer = ev.matches;
          this.lastPromptSig = '';
        };
        if (typeof coarseMq.addEventListener === 'function') {
          coarseMq.addEventListener('change', onCoarseChange);
          this.cleanups.push(() => coarseMq.removeEventListener('change', onCoarseChange));
        }
      } catch {
        // Ignore restricted matchMedia contexts
      }
    }
  }

  public setAgeBand(band: AgeBand): void {
    this.ageBand = band === 'toddler' ? 'toddler' : 'kid';
    if (this.container) {
      this.container.classList.toggle('hud-age-toddler', this.ageBand === 'toddler');
      this.container.classList.toggle('hud-age-kid', this.ageBand === 'kid');
    }
  }

  public setLeftHandedTouch(enabled: boolean): void {
    this.leftHandedTouch = Boolean(enabled);
    this.container?.classList.toggle('touch-left-handed', this.leftHandedTouch);
    this.controlsRowEl?.classList.toggle('touch-left-handed', this.leftHandedTouch);
  }

  public setExplorePuzzleFocusIndex(index: number | null): void {
    this.exploreKeyboardFocusIndex = index;
    if (this.lastHud) {
      this.syncPuzzleFocusHighlight(this.lastHud);
    }
  }

  public attachInputRouter(router: InputRouter): void {
    if (this.disposed) return;
    if (this.inputRouter === router) return;

    // Detach any legacy direct window keydown listener so only one router owns window keydown (B1 & B3)
    if (this.legacyWindowKeyHandler && typeof window !== 'undefined') {
      window.removeEventListener('keydown', this.legacyWindowKeyHandler);
      this.legacyWindowKeyHandler = null;
    }
    this.unregisterRouterKeyHandler?.();
    this.unregisterRouterKeyHandler = null;

    this.inputRouter = router;
    this.unregisterRouterKeyHandler = router.registerKeyHandler(45, (e) =>
      this.handleExploreGlobalKey(e)
    );

    // Sync any currently open modals onto the router's ModalStack
    if (this.pauseOpen) this.syncModalRegistration('explore-pause', true);
    if (this.morphOpen) this.syncModalRegistration('explore-morph', true);
    if (this.puzzleOpen) this.syncModalRegistration('explore-puzzle', true);
    if (this.worldMapOpen) this.syncModalRegistration('explore-worldmap', true);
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

    // Visual Goal Badge (prominent in Toddler & Kid age-adaptive HUD)
    this.goalBadgeEl = el('div', 'nb-explore-goal-badge');
    this.goalBadgeIconEl = el('span', 'nb-explore-goal-icon');
    this.goalBadgeIconEl.appendChild(createStarSvg('nb-explore-goal-svg'));
    this.goalBadgeTextEl = el('span', 'nb-explore-goal-text', '0 ★ • Find a Friend!');
    this.goalBadgeEl.append(this.goalBadgeIconEl, this.goalBadgeTextEl);

    profileMeta.append(nameLvRow, xpRow, this.goalBadgeEl);
    profileHead.append(this.profileBadgeEl, profileMeta);

    // 2P Co-Op Helper Badge (visible only when coopP2Active is true)
    this.coopBadgeEl = el('div', 'coop-p2-badge nb-coop-p2-badge');
    this.coopBadgeEl.setAttribute('role', 'status');
    this.coopBadgeEl.setAttribute('aria-live', 'polite');
    this.coopBadgeEl.hidden = true;
    this.coopBadgeTextEl = el('span', undefined, 'P2 Helper Active!');
    this.coopBadgeEl.appendChild(this.coopBadgeTextEl);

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

    const padsChip = el('span', 'nb-explore-stat-chip is-pads');
    this.statPadsEl = el('span', undefined, 'Pads 0/4');
    padsChip.appendChild(this.statPadsEl);

    const districtsChip = el('span', 'nb-explore-stat-chip is-districts');
    this.statDistrictsEl = el('span', undefined, 'Districts 0/6');
    districtsChip.appendChild(this.statDistrictsEl);

    const biomePill = el('span', 'nb-explore-biome-pill');
    this.biomeTextEl = el('span', undefined, 'Arrival Meadow');
    biomePill.append(createPinSvg('nb-explore-stat-svg'), this.biomeTextEl);

    statsRow.append(
      starChip,
      questChip,
      chestChip,
      blobChip,
      padsChip,
      districtsChip,
      biomePill
    );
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

    // Utility Icons: World Map, Pick/Garage, Home, Settings, Pause, Hide UI
    const utilityRow = el('div', 'nb-explore-utility-row');

    this.mapUtilBtn = el(
      'button',
      'nb-icon-btn nb-explore-util-btn nb-explore-map-util'
    ) as HTMLButtonElement;
    this.mapUtilBtn.type = 'button';
    this.mapUtilBtn.setAttribute('aria-label', 'Open Overhead World Map');
    this.mapUtilBtn.title = 'World Map & Fast Travel [Tab]';
    this.mapUtilBtn.appendChild(createMapSvg());
    this.listen(this.mapUtilBtn, 'click', () => this.handlers.onExploreToggleWorldMap?.());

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

    this.hudToggleBtn = el(
      'button',
      'nb-icon-btn nb-explore-util-btn nb-explore-hud-toggle-btn'
    ) as HTMLButtonElement;
    this.hudToggleBtn.type = 'button';
    this.hudToggleBtn.setAttribute('aria-label', 'Hide HUD Panels');
    this.hudToggleBtn.setAttribute('aria-pressed', 'false');
    this.hudToggleBtn.title = 'Minimize HUD Panels [H]';
    this.hudToggleLabelEl = el('span', 'nb-explore-hud-toggle-lbl', 'Show UI');
    this.hudToggleBtn.append(createEyeSvg(), this.hudToggleLabelEl);
    this.listen(this.hudToggleBtn, 'click', () => {
      this.setHudMinimized(!this.hudMinimized);
    });

    utilityRow.append(this.mapUtilBtn, pickBtn, homeBtn, settingsBtn, pauseBtn, this.hudToggleBtn);
    topRightControls.append(eduGroup, utilityRow);

    // Clickable Island Minimap Radar -> Opens Overhead World Map & Teleport
    const minimapWrap = el('div', 'nb-explore-minimap-wrap');
    minimapWrap.setAttribute('role', 'button');
    minimapWrap.tabIndex = 0;
    minimapWrap.setAttribute('aria-label', 'Open Overhead World Map & Fast Travel');
    minimapWrap.title = 'Click for Overhead World Map & Teleport [Tab]';
    this.minimapCanvas = document.createElement('canvas');
    this.minimapCanvas.className = 'nb-explore-minimap-canvas';
    this.minimapCtx = this.minimapCanvas.getContext('2d');
    this.syncMinimapCanvasResolution();
    const northBadge = el('span', 'nb-explore-minimap-n', 'N');
    const mapBadge = el('span', 'nb-explore-minimap-badge', 'MAP');
    minimapWrap.append(this.minimapCanvas, northBadge, mapBadge);
    this.listen(minimapWrap, 'click', () => {
      this.handlers.onExploreToggleWorldMap?.(true);
    });
    this.listen(minimapWrap, 'keydown', (e) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        this.handlers.onExploreToggleWorldMap?.(true);
      }
    });

    topRight.append(topRightControls, minimapWrap);
    topRow.append(profileCard, this.coopBadgeEl, topRight);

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

    // Weight Pad Feedback Warning Toast (above bottom action pill)
    this.padFeedbackEl = el('div', 'nb-explore-pad-feedback', '');
    this.padFeedbackEl.setAttribute('role', 'status');
    this.padFeedbackEl.setAttribute('aria-live', 'polite');
    this.padFeedbackEl.hidden = true;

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
    this.controlsRowEl = controlsRow;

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

    this.splitBtn = el('button', 'nb-explore-dock-btn is-split') as HTMLButtonElement;
    this.splitBtn.type = 'button';
    this.splitBtn.hidden = true;
    const splitIcon = el('span', 'nb-explore-dock-icon');
    splitIcon.appendChild(createSplitSvg('nb-explore-dock-svg'));
    const splitTextCol = el('span', 'nb-explore-dock-text');
    splitTextCol.append(
      el('span', 'nb-explore-dock-action', 'Split'),
      el('span', 'nb-explore-dock-state', 'Halve Block')
    );
    const splitKey = el('span', 'nb-explore-dock-key', 'X');
    this.splitBtn.append(splitIcon, splitTextCol, splitKey);
    this.listen(this.splitBtn, 'click', () => {
      this.handlers.onExploreSplit?.();
    });

    this.reshapeBtn = el('button', 'nb-explore-dock-btn is-reshape') as HTMLButtonElement;
    this.reshapeBtn.type = 'button';
    this.reshapeBtn.hidden = true;
    const reshapeIcon = el('span', 'nb-explore-dock-icon');
    reshapeIcon.appendChild(createReshapeSvg('nb-explore-dock-svg'));
    const reshapeTextCol = el('span', 'nb-explore-dock-text');
    reshapeTextCol.appendChild(el('span', 'nb-explore-dock-action', 'Reshape'));
    this.reshapeStateEl = el('span', 'nb-explore-dock-state', '3×4');
    reshapeTextCol.appendChild(this.reshapeStateEl);
    const reshapeKey = el('span', 'nb-explore-dock-key', 'V');
    this.reshapeBtn.append(reshapeIcon, reshapeTextCol, reshapeKey);
    this.listen(this.reshapeBtn, 'click', () => {
      const layouts = this.lastHud?.availableLayouts ?? [];
      if (layouts.length <= 1) return;
      const curCols = this.lastHud?.activeLayoutCols;
      const curRows = this.lastHud?.activeLayoutRows;
      const curIdx = layouts.findIndex(
        (l) => l.cols === curCols && l.rows === curRows
      );
      const next = layouts[(curIdx + 1) % layouts.length];
      this.handlers.onExploreReshapeLayout?.(next.cols, next.rows);
    });

    quickDock.append(this.vehicleBtn, this.summonBtn, this.splitBtn, this.reshapeBtn);

    // Touch Hop Button (Bottom-Right)
    this.hopBtn = el('button', 'nb-explore-hop-btn', 'HOP!') as HTMLButtonElement;
    this.hopBtn.type = 'button';
    this.hopBtn.setAttribute('aria-label', 'Jump or Hop');
    this.bindHopButton();

    controlsRow.append(stickWrap, quickDock, this.hopBtn);

    this.kbdHintEl = el(
      'div',
      'nb-explore-kbd-hint',
      'WASD / Arrows Move • SPACE Hop • E Talk / Open • F Walk / Drive • C Summon • X Split • V Reshape • TAB World Map • M Minimize • H Hide UI'
    );

    bottomArea.append(this.padFeedbackEl, this.promptBtn, controlsRow, this.kbdHintEl);

    // -----------------------------------------------------------------------
    // 4. Unblurred Lower-Third RPG Dialogue Dock
    // -----------------------------------------------------------------------
    this.puzzleBackdrop = el('div', 'nb-explore-dialogue-dock');
    this.puzzleBackdrop.setAttribute('role', 'dialog');
    this.puzzleBackdrop.setAttribute('aria-modal', 'true');
    this.puzzleBackdrop.setAttribute('aria-label', 'Numberland Math Quest');

    this.puzzleCard = el('div', 'nb-card nb-explore-puzzle-card');

    const modalHead = el('div', 'nb-explore-modal-head');
    const speakerWrap = el('div', 'nb-explore-speaker-wrap');
    this.listen(speakerWrap, 'click', () => {
      if (this.puzzleMinimized) {
        this.setPuzzleMinimized(false);
      }
    });
    this.puzzleSpeakerBadge = el('button', 'nb-explore-speaker-badge') as HTMLButtonElement;
    (this.puzzleSpeakerBadge as HTMLButtonElement).type = 'button';
    this.puzzleSpeakerBadge.setAttribute('aria-label', 'Hear Speaker Number');
    this.puzzleSpeakerTower = el('div', 'nb-mini-grid nb-explore-speaker-tower');
    this.puzzleSpeakerNum = el('span', 'nb-explore-speaker-num', '4');
    this.puzzleSpeakerBadge.append(this.puzzleSpeakerTower, this.puzzleSpeakerNum);
    this.listen(this.puzzleSpeakerBadge, 'click', (e) => {
      if (this.puzzleMinimized) {
        e.stopPropagation();
        this.setPuzzleMinimized(false);
        return;
      }
      this.handlers.onExploreSpeakNumber?.(this.currentSpeakerId);
    });

    const speakerInfo = el('div', 'nb-explore-speaker-info');
    const speakerNameRow = el('div', 'nb-explore-speaker-name-row');
    this.puzzleSpeakerNameEl = el('span', 'nb-explore-speaker-name', 'Four');
    this.puzzleSkillTagEl = el('span', 'nb-explore-skill-tag', 'Counting');
    speakerNameRow.append(this.puzzleSpeakerNameEl, this.puzzleSkillTagEl);
    this.puzzleSpeakerRoleEl = el('div', 'nb-explore-speaker-role', 'Square Ranger');
    this.puzzleMinSummaryEl = el('span', 'nb-explore-min-summary', '');
    speakerInfo.append(speakerNameRow, this.puzzleSpeakerRoleEl, this.puzzleMinSummaryEl);
    speakerWrap.append(this.puzzleSpeakerBadge, speakerInfo);

    const modalHeadRight = el('div', 'nb-explore-modal-head-right');

    this.puzzleSpeakBtn = el(
      'button',
      'nb-icon-btn nb-explore-speak-btn'
    ) as HTMLButtonElement;
    this.puzzleSpeakBtn.type = 'button';
    this.puzzleSpeakBtn.setAttribute('aria-label', 'Read Question Aloud');
    this.puzzleSpeakBtn.title = 'Read Question Aloud';
    this.puzzleSpeakBtn.append(
      createSpeakerSvg('nb-explore-speak-svg'),
      el('span', 'nb-explore-speak-label', '🔊')
    );
    this.listen(this.puzzleSpeakBtn, 'click', () => {
      this.handlers.onExploreSpeakPrompt?.();
    });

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

    this.puzzleMinimizeBtn = el(
      'button',
      'nb-icon-btn nb-explore-minimize-btn'
    ) as HTMLButtonElement;
    this.puzzleMinimizeBtn.type = 'button';
    this.puzzleMinimizeBtn.setAttribute('aria-label', 'Minimize Window');
    this.puzzleMinimizeBtn.setAttribute('aria-expanded', 'true');
    this.puzzleMinimizeBtn.title = 'Minimize Window [M]';
    this.puzzleMinimizeBtn.appendChild(createMinimizeSvg());
    this.listen(this.puzzleMinimizeBtn, 'click', (e) => {
      e.stopPropagation();
      this.setPuzzleMinimized(!this.puzzleMinimized);
    });

    const closePuzzleBtn = el('button', 'nb-icon-btn nb-explore-close-btn') as HTMLButtonElement;
    closePuzzleBtn.type = 'button';
    closePuzzleBtn.setAttribute('aria-label', 'Close Dialogue');
    closePuzzleBtn.appendChild(createCloseSvg());
    this.listen(closePuzzleBtn, 'click', (e) => {
      e.stopPropagation();
      this.setPuzzleMinimized(false);
      this.handlers.onExploreClosePuzzle?.();
    });

    modalHeadRight.append(
      this.puzzleSpeakBtn,
      modalEduGroup,
      this.puzzleMinimizeBtn,
      closePuzzleBtn
    );
    modalHead.append(speakerWrap, modalHeadRight);

    this.puzzleGreetingEl = el('div', 'nb-explore-greeting', '');
    this.puzzlePromptEl = el('h2', 'nb-explore-prompt-q', '');
    this.puzzleVisualStageEl = el('div', 'nb-explore-visual-stage');

    const scaffoldRow = el('div', 'nb-explore-scaffold-row');
    this.puzzleCountAlongBtn = el(
      'button',
      'nb-btn nb-btn--sun nb-explore-count-along-btn',
      'Count With Me! 🔊'
    ) as HTMLButtonElement;
    this.puzzleCountAlongBtn.type = 'button';
    this.listen(this.puzzleCountAlongBtn, 'click', () => {
      this.handlers.onExploreTriggerCountAlong?.();
    });
    this.puzzleCountAlongPill = el('span', 'nb-explore-count-along-pill', '');
    this.puzzleCountAlongPill.hidden = true;
    scaffoldRow.append(this.puzzleCountAlongBtn, this.puzzleCountAlongPill);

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
      this.setPuzzleMinimized(false);
      this.handlers.onExploreClosePuzzle?.();
    });
    this.puzzleCelebBannerEl.append(
      this.puzzleCelebTextEl,
      this.puzzleCelebRewardsEl,
      this.puzzleKeepExploringBtn
    );

    this.puzzleChoicesEl = el('div', 'nb-explore-choices');
    this.puzzleChoicesEl.setAttribute('role', 'listbox');
    this.puzzleChoicesEl.setAttribute('aria-label', 'Answer Choices');
    // Single delegated listener on puzzleChoicesEl prevents detached button listener leaks (B12)
    this.listen(this.puzzleChoicesEl, 'click', (e) => {
      const target = e.target as HTMLElement | null;
      const btn = target?.closest<HTMLButtonElement>('button[data-choice-value]');
      if (!btn || !this.puzzleChoicesEl.contains(btn) || btn.disabled) return;
      const val = Number(btn.dataset.choiceValue);
      if (!Number.isFinite(val)) return;
      this.handlePuzzleChoiceSelection(val, btn);
    });

    this.puzzleCard.append(
      modalHead,
      this.puzzleGreetingEl,
      this.puzzlePromptEl,
      this.puzzleVisualStageEl,
      scaffoldRow,
      this.puzzleFeedbackEl,
      this.puzzleCelebBannerEl,
      this.puzzleChoicesEl
    );
    this.puzzleBackdrop.appendChild(this.puzzleCard);

    // -----------------------------------------------------------------------
    // 5. Non-Blacking Magic Morph Pad Dock (1–20 Grid)
    // -----------------------------------------------------------------------
    this.morphBackdrop = el('div', 'nb-explore-dialogue-dock nb-explore-morph-dock');
    this.morphBackdrop.setAttribute('role', 'dialog');
    this.morphBackdrop.setAttribute('aria-modal', 'false');
    this.morphBackdrop.setAttribute('aria-label', 'Magic Morph Pad');

    const morphCard = el('div', 'nb-card nb-explore-morph-card');
    this.morphCard = morphCard;
    const morphHead = el('div', 'nb-explore-modal-head');
    const morphTitleWrap = el('div', 'nb-explore-morph-title-wrap');
    this.listen(morphTitleWrap, 'click', () => {
      if (this.morphMinimized) {
        this.setMorphMinimized(false);
      }
    });
    this.morphCurrentBadgeEl = el('span', 'nb-explore-morph-current', '4');
    const morphTitleText = el('div', 'nb-explore-morph-title-text');
    this.morphSubEl = el(
      'div',
      'nb-explore-morph-sub',
      'Tap any Numberblock 1–20 to transform!'
    );
    morphTitleText.append(
      el('h2', 'nb-explore-morph-title', 'Magic Morph Pad'),
      this.morphSubEl
    );
    morphTitleWrap.append(this.morphCurrentBadgeEl, morphTitleText);

    const morphHeadRight = el('div', 'nb-explore-modal-head-right');
    this.morphMinimizeBtn = el(
      'button',
      'nb-icon-btn nb-explore-minimize-btn'
    ) as HTMLButtonElement;
    this.morphMinimizeBtn.type = 'button';
    this.morphMinimizeBtn.setAttribute('aria-label', 'Minimize Morph Pad');
    this.morphMinimizeBtn.setAttribute('aria-expanded', 'true');
    this.morphMinimizeBtn.title = 'Minimize Morph Pad [M]';
    this.morphMinimizeBtn.appendChild(createMinimizeSvg());
    this.listen(this.morphMinimizeBtn, 'click', (e) => {
      e.stopPropagation();
      this.setMorphMinimized(!this.morphMinimized);
    });

    const closeMorphBtn = el('button', 'nb-icon-btn nb-explore-close-btn') as HTMLButtonElement;
    closeMorphBtn.type = 'button';
    closeMorphBtn.setAttribute('aria-label', 'Close Morph Pad');
    closeMorphBtn.appendChild(createCloseSvg());
    this.listen(closeMorphBtn, 'click', (e) => {
      e.stopPropagation();
      this.setMorphMinimized(false);
      this.handlers.onExploreCloseMorphPad?.();
    });
    morphHeadRight.append(this.morphMinimizeBtn, closeMorphBtn);
    morphHead.append(morphTitleWrap, morphHeadRight);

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

    this.morphLayoutsSectionEl = el('div', 'nb-explore-morph-layouts');
    this.morphLayoutsSectionEl.hidden = true;
    this.morphLayoutsSectionEl.appendChild(
      el('div', 'nb-explore-morph-layouts-title', 'Super Rectangle Shapes')
    );
    this.morphLayoutsRowEl = el('div', 'nb-explore-morph-layouts-row');
    this.morphLayoutsSectionEl.appendChild(this.morphLayoutsRowEl);

    morphCard.append(morphHead, this.morphGridEl, this.morphLayoutsSectionEl);
    this.morphBackdrop.appendChild(morphCard);

    // -----------------------------------------------------------------------
    // 6. Pause Quick Overlay (Resume / Pick Numberblock / Settings / Title)
    // -----------------------------------------------------------------------
    this.pauseBackdrop = el('div', 'nb-explore-modal-backdrop');
    this.pauseBackdrop.setAttribute('role', 'dialog');
    this.pauseBackdrop.setAttribute('aria-modal', 'true');
    this.pauseBackdrop.setAttribute('aria-label', 'Explore Paused');
    this.listen(this.pauseBackdrop, 'click', (e) => {
      if (e.target === this.pauseBackdrop && !this.pauseMinimized) {
        this.togglePauseOverlay(false);
      }
    });

    const pauseCard = el('div', 'nb-card nb-explore-pause-card');
    this.pauseCard = pauseCard;
    const pauseHead = el('div', 'nb-explore-modal-head nb-explore-pause-head');
    this.listen(pauseHead, 'click', () => {
      if (this.pauseMinimized) {
        this.setPauseMinimized(false);
      }
    });
    const pauseTitle = el('h2', 'nb-explore-pause-title', 'Adventure Paused');
    const pauseHeadRight = el('div', 'nb-explore-modal-head-right');

    this.pauseMinimizeBtn = el(
      'button',
      'nb-icon-btn nb-explore-minimize-btn'
    ) as HTMLButtonElement;
    this.pauseMinimizeBtn.type = 'button';
    this.pauseMinimizeBtn.setAttribute('aria-label', 'Minimize Pause Overlay');
    this.pauseMinimizeBtn.setAttribute('aria-expanded', 'true');
    this.pauseMinimizeBtn.title = 'Minimize Pause [M]';
    this.pauseMinimizeBtn.appendChild(createMinimizeSvg());
    this.listen(this.pauseMinimizeBtn, 'click', (e) => {
      e.stopPropagation();
      this.setPauseMinimized(!this.pauseMinimized);
    });

    const pauseCloseBtn = el('button', 'nb-icon-btn nb-explore-close-btn') as HTMLButtonElement;
    pauseCloseBtn.type = 'button';
    pauseCloseBtn.setAttribute('aria-label', 'Resume Adventure');
    pauseCloseBtn.appendChild(createCloseSvg());
    this.listen(pauseCloseBtn, 'click', (e) => {
      e.stopPropagation();
      this.togglePauseOverlay(false);
    });

    pauseHeadRight.append(this.pauseMinimizeBtn, pauseCloseBtn);
    pauseHead.append(pauseTitle, pauseHeadRight);

    pauseCard.append(
      pauseHead,
      el('p', 'nb-explore-pause-sub', 'Take a breather or pick a new Numberblock buddy!')
    );
    this.pauseStatsEl = el('div', 'nb-explore-pause-stats');
    pauseCard.appendChild(this.pauseStatsEl);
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
      this.setPauseMinimized(false);
      this.pauseOpen = false;
      this.pauseBackdrop.classList.remove('is-open');
      this.syncModalRegistration('explore-pause', false);
      if (this.handlers.onExplorePauseChange) {
        this.handlers.onExplorePauseChange(false);
      }
      if (this.handlers.onExploreOpenSettings) {
        this.handlers.onExploreOpenSettings(!this.handlers.onExplorePauseChange);
      }
    });

    const titleBtn = el(
      'button',
      'nb-btn nb-btn--white nb-explore-pause-btn',
      'Back to Title'
    ) as HTMLButtonElement;
    titleBtn.type = 'button';
    this.listen(titleBtn, 'click', () => {
      this.setPauseMinimized(false);
      this.pauseOpen = false;
      this.pauseBackdrop.classList.remove('is-open');
      this.syncModalRegistration('explore-pause', false);
      if (this.handlers.onExplorePauseChange) {
        this.handlers.onExplorePauseChange(false);
      }
      this.handlers.onBackToTitle();
    });

    pauseActions.append(resumeBtn, garageBtn, pauseSettingsBtn, titleBtn);
    pauseCard.appendChild(pauseActions);
    this.pauseBackdrop.appendChild(pauseCard);

    this.buildWorldMapOverlay();

    container.append(
      topRow,
      this.toastEl,
      bottomArea,
      this.puzzleBackdrop,
      this.morphBackdrop,
      this.pauseBackdrop,
      this.worldMapBackdrop
    );
    this.root.appendChild(container);
  }

  private buildWorldMapOverlay(): void {
    this.worldMapBackdrop = el('div', 'nb-explore-worldmap-backdrop');
    this.worldMapBackdrop.setAttribute('role', 'dialog');
    this.worldMapBackdrop.setAttribute('aria-modal', 'true');
    this.worldMapBackdrop.setAttribute('aria-label', 'Numberland Archipelago World Map');
    this.listen(this.worldMapBackdrop, 'click', (e) => {
      if (e.target === this.worldMapBackdrop) {
        this.handlers.onExploreToggleWorldMap?.(false);
      }
    });

    const card = el('div', 'nb-card nb-explore-worldmap-card');
    this.listen(card, 'click', (e) => e.stopPropagation());

    const head = el('div', 'nb-worldmap-head');
    const titleCol = el('div', 'nb-worldmap-title-col');
    const titleEl = el('h2', 'nb-worldmap-title', 'Numberland World Map');
    this.worldMapSubtitleEl = el(
      'p',
      'nb-worldmap-sub',
      '0/8 Realms Unlocked • 0/24 Shrines Solved'
    );
    titleCol.append(titleEl, this.worldMapSubtitleEl);

    const closeBtn = el(
      'button',
      'nb-icon-btn nb-worldmap-close-btn'
    ) as HTMLButtonElement;
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Close World Map');
    closeBtn.title = 'Close Map [Tab / Esc]';
    closeBtn.appendChild(createCloseSvg());
    this.listen(closeBtn, 'click', (e) => {
      e.stopPropagation();
      this.handlers.onExploreToggleWorldMap?.(false);
    });
    head.append(titleCol, closeBtn);

    const body = el('div', 'nb-worldmap-body');
    const stageCol = el('div', 'nb-worldmap-stage-col');

    const canvasWrap = el('div', 'nb-worldmap-canvas-wrap');
    this.worldMapCanvas = document.createElement('canvas');
    this.worldMapCanvas.className = 'nb-worldmap-canvas';
    this.worldMapCanvas.setAttribute('aria-label', 'Interactive Numberland Archipelago Map');
    this.worldMapCtx = this.worldMapCanvas.getContext('2d');
    this.listen(this.worldMapCanvas, 'click', (e) => {
      const hitId = this.hitTestWorldMapPoint(e.clientX, e.clientY);
      if (!hitId) return;
      this.selectedTeleportId = hitId;
      if (this.lastHud) {
        this.updateWorldMapModal(this.lastHud);
      }
    });
    this.listen(this.worldMapCanvas, 'dblclick', (e) => {
      const hitId = this.hitTestWorldMapPoint(e.clientX, e.clientY);
      if (!hitId) return;
      this.selectedTeleportId = hitId;
      this.handlers.onExploreTeleport?.(hitId);
    });
    canvasWrap.appendChild(this.worldMapCanvas);

    const footer = el('div', 'nb-worldmap-footer');
    const detailMeta = el('div', 'nb-worldmap-detail-meta');
    this.worldMapDetailTitleEl = el('div', 'nb-worldmap-detail-title', 'Select a Destination');
    this.worldMapDetailSubEl = el(
      'div',
      'nb-worldmap-detail-sub',
      'Tap any island, friend, or shrine to view or teleport!'
    );
    detailMeta.append(this.worldMapDetailTitleEl, this.worldMapDetailSubEl);

    this.worldMapActionBtn = el(
      'button',
      'nb-btn nb-btn--green nb-worldmap-go-btn',
      'Teleport Here!'
    ) as HTMLButtonElement;
    this.worldMapActionBtn.type = 'button';
    this.listen(this.worldMapActionBtn, 'click', () => {
      const targetId = this.worldMapActionBtn.dataset.teleportTarget;
      if (targetId) {
        this.handlers.onExploreTeleport?.(targetId);
      }
    });
    footer.append(detailMeta, this.worldMapActionBtn);

    stageCol.append(canvasWrap, footer);
    this.worldMapListEl = el('div', 'nb-worldmap-list-col');
    // Single delegated listener prevents detached teleport button leaks on directory rebuilds
    this.listen(this.worldMapListEl, 'click', (e) => {
      const target = e.target as HTMLElement | null;
      const btn = target?.closest<HTMLButtonElement>('button[data-teleport-id]');
      if (!btn || !this.worldMapListEl.contains(btn)) return;
      const ptId = btn.dataset.teleportId;
      if (!ptId) return;
      this.selectedTeleportId = ptId;
      const pt = this.worldMapPointsCache.find((p) => p.id === ptId);
      if (pt && !pt.unlocked) {
        if (this.lastHud) {
          this.updateWorldMapModal(this.lastHud);
        }
        return;
      }
      this.handlers.onExploreTeleport?.(ptId);
    });
    body.append(stageCol, this.worldMapListEl);

    card.append(head, body);
    this.worldMapBackdrop.appendChild(card);
  }

  public setPuzzleMinimized(min: boolean): void {
    this.puzzleMinimized = min;
    this.puzzleBackdrop?.classList.toggle('is-minimized', min);
    this.puzzleCard?.classList.toggle('is-minimized', min);
    if (this.puzzleMinimizeBtn) {
      this.puzzleMinimizeBtn.setAttribute(
        'aria-label',
        min ? 'Restore Window' : 'Minimize Window'
      );
      this.puzzleMinimizeBtn.setAttribute('aria-expanded', String(!min));
      this.puzzleMinimizeBtn.title = min ? 'Restore Window [M]' : 'Minimize Window [M]';
      this.puzzleMinimizeBtn.replaceChildren(min ? createRestoreSvg() : createMinimizeSvg());
    }
  }

  public setMorphMinimized(min: boolean): void {
    const changed = this.morphMinimized !== min;
    this.morphMinimized = min;
    this.morphBackdrop?.classList.toggle('is-minimized', min);
    this.morphCard?.classList.toggle('is-minimized', min);
    if (this.morphMinimizeBtn) {
      this.morphMinimizeBtn.setAttribute(
        'aria-label',
        min ? 'Restore Morph Pad' : 'Minimize Morph Pad'
      );
      this.morphMinimizeBtn.setAttribute('aria-expanded', String(!min));
      this.morphMinimizeBtn.title = min ? 'Restore Morph Pad [M]' : 'Minimize Morph Pad [M]';
      this.morphMinimizeBtn.replaceChildren(min ? createRestoreSvg() : createMinimizeSvg());
    }
    if (changed) {
      this.handlers.onExploreMorphMinimizedChange?.(min);
    }
  }

  public setPauseMinimized(min: boolean): void {
    this.pauseMinimized = min;
    this.pauseBackdrop?.classList.toggle('is-minimized', min);
    this.pauseCard?.classList.toggle('is-minimized', min);
    if (this.pauseMinimizeBtn) {
      this.pauseMinimizeBtn.setAttribute(
        'aria-label',
        min ? 'Restore Pause Overlay' : 'Minimize Pause Overlay'
      );
      this.pauseMinimizeBtn.setAttribute('aria-expanded', String(!min));
      this.pauseMinimizeBtn.title = min ? 'Restore Pause [M]' : 'Minimize Pause [M]';
      this.pauseMinimizeBtn.replaceChildren(min ? createRestoreSvg() : createMinimizeSvg());
    }
  }

  public setHudMinimized(min: boolean): void {
    this.hudMinimized = min;
    this.container?.classList.toggle('is-hud-minimized', min);
    if (this.hudToggleBtn) {
      this.hudToggleBtn.setAttribute(
        'aria-label',
        min ? 'Show HUD Panels' : 'Hide HUD Panels'
      );
      this.hudToggleBtn.setAttribute('aria-pressed', String(min));
      this.hudToggleBtn.title = min ? 'Show HUD Panels [H]' : 'Minimize HUD Panels [H]';
    }
  }

  public isPauseOverlayOpen(): boolean {
    return this.pauseOpen;
  }

  public togglePauseOverlay(open: boolean): void {
    if (this.disposed || this.pauseOpen === open) return;
    this.setPauseMinimized(false);
    this.pauseOpen = open;
    this.pauseBackdrop.classList.toggle('is-open', open);
    this.syncModalRegistration('explore-pause', open);
    this.container?.classList.toggle(
      'has-dialogue-open',
      this.puzzleOpen || this.morphOpen || this.pauseOpen || this.worldMapOpen
    );
    if (this.handlers.onExplorePauseChange) {
      this.handlers.onExplorePauseChange(open);
    } else {
      this.handlers.onPauseToggle();
    }
  }

  private syncModalRegistration(
    modalId: 'explore-worldmap' | 'explore-puzzle' | 'explore-morph' | 'explore-pause',
    open: boolean
  ): void {
    if (!this.inputRouter) return;
    if (!open) {
      this.inputRouter.popModal(modalId);
      return;
    }

    if (modalId === 'explore-worldmap') {
      this.inputRouter.pushModal(modalId, () => {
        this.handlers.onExploreToggleWorldMap?.(false);
      });
    } else if (modalId === 'explore-puzzle') {
      this.inputRouter.pushModal(
        modalId,
        () => {
          this.setPuzzleMinimized(false);
          this.handlers.onExploreClosePuzzle?.();
        },
        (e) => this.handleExplorePuzzleModalKey(e)
      );
    } else if (modalId === 'explore-morph') {
      this.inputRouter.pushModal(
        modalId,
        () => {
          this.setMorphMinimized(false);
          this.handlers.onExploreCloseMorphPad?.();
        },
        (e) => {
          if (e.code === 'KeyM' && !e.repeat) {
            e.preventDefault();
            this.setMorphMinimized(!this.morphMinimized);
            return true;
          }
          return false;
        }
      );
    } else if (modalId === 'explore-pause') {
      this.inputRouter.pushModal(
        modalId,
        () => {
          this.togglePauseOverlay(false);
        },
        (e) => {
          if (e.code === 'KeyM' && !e.repeat) {
            e.preventDefault();
            this.setPauseMinimized(!this.pauseMinimized);
            return true;
          }
          return false;
        }
      );
    }
  }

  private handleExplorePuzzleModalKey(e: KeyboardEvent): boolean {
    if (this.disposed || !this.isVisible || !this.puzzleOpen) return false;
    if (e.code === 'KeyM' && !e.repeat) {
      e.preventDefault();
      this.setPuzzleMinimized(!this.puzzleMinimized);
      return true;
    }

    if (this.puzzleMinimized || this.lastHud?.puzzleSolved || this.puzzleSubmittedLocked) {
      return false;
    }

    const digitMap: Record<string, number> = {
      Digit1: 0,
      Digit2: 1,
      Digit3: 2,
      Digit4: 3,
    };
    const idx = digitMap[e.code];
    if (idx !== undefined && !e.repeat) {
      const btn = this.puzzleChoiceBtns[idx];
      if (btn && !btn.disabled) {
        e.preventDefault();
        const val = Number(btn.dataset.choiceValue);
        if (Number.isFinite(val)) {
          this.handlePuzzleChoiceSelection(val, btn);
        }
        return true;
      }
    }

    if (
      (e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown') &&
      this.puzzleChoiceBtns.length > 0
    ) {
      e.preventDefault();
      const len = this.puzzleChoiceBtns.length;
      const base =
        this.exploreKeyboardFocusIndex ??
        this.lastHud?.explorePuzzleFocusIndex ??
        0;
      const delta = e.code === 'ArrowLeft' || e.code === 'ArrowUp' ? -1 : 1;
      const next = (base + delta + len) % len;
      this.exploreKeyboardFocusIndex = next;
      if (this.lastHud) {
        this.syncPuzzleFocusHighlight(this.lastHud);
      }
      return true;
    }

    if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat) {
      const focusedIdx =
        this.exploreKeyboardFocusIndex ?? this.lastHud?.explorePuzzleFocusIndex ?? null;
      if (focusedIdx !== null && this.puzzleChoiceBtns[focusedIdx]) {
        const btn = this.puzzleChoiceBtns[focusedIdx];
        if (!btn.disabled) {
          e.preventDefault();
          const val = Number(btn.dataset.choiceValue);
          if (Number.isFinite(val)) {
            this.handlePuzzleChoiceSelection(val, btn);
          }
          return true;
        }
      }
    }

    return false;
  }

  private handleExploreGlobalKey(e: KeyboardEvent): boolean {
    if (this.disposed || !this.isVisible) return false;

    const targetEl = e.target as HTMLElement | null;
    const targetTag = targetEl?.tagName ?? '';
    const typing =
      targetTag === 'INPUT' ||
      targetTag === 'TEXTAREA' ||
      targetTag === 'SELECT' ||
      Boolean(targetEl?.isContentEditable);

    if (!typing && e.code === 'KeyM' && !e.repeat) {
      if (this.puzzleOpen) {
        e.preventDefault();
        this.setPuzzleMinimized(!this.puzzleMinimized);
        return true;
      }
      if (this.morphOpen) {
        e.preventDefault();
        this.setMorphMinimized(!this.morphMinimized);
        return true;
      }
      if (this.pauseOpen) {
        e.preventDefault();
        this.setPauseMinimized(!this.pauseMinimized);
        return true;
      }
    }

    if (!typing && e.code === 'KeyH' && !e.repeat) {
      e.preventDefault();
      this.setHudMinimized(!this.hudMinimized);
      return true;
    }

    return false;
  }

  private bindGlobalKeys(): void {
    // Fallback listener used ONLY until attachInputRouter(router) is called.
    // Stops immediate propagation on consumed Esc / digit keys so main.ts never double-fires (B1 & B3).
    const onKeyDown = (e: KeyboardEvent): void => {
      if (this.disposed || !this.isVisible || this.inputRouter) return;

      const targetEl = e.target as HTMLElement | null;
      const targetTag = targetEl?.tagName ?? '';
      const typing =
        targetTag === 'INPUT' ||
        targetTag === 'TEXTAREA' ||
        targetTag === 'SELECT' ||
        Boolean(targetEl?.isContentEditable);

      if (e.code === 'Escape') {
        if (this.worldMapOpen) {
          e.preventDefault();
          e.stopImmediatePropagation();
          this.handlers.onExploreToggleWorldMap?.(false);
          return;
        }
        if (this.puzzleOpen) {
          e.preventDefault();
          e.stopImmediatePropagation();
          this.setPuzzleMinimized(false);
          this.handlers.onExploreClosePuzzle?.();
          return;
        }
        if (this.morphOpen) {
          e.preventDefault();
          e.stopImmediatePropagation();
          this.setMorphMinimized(false);
          this.handlers.onExploreCloseMorphPad?.();
          return;
        }
        if (this.pauseOpen) {
          e.preventDefault();
          e.stopImmediatePropagation();
          this.togglePauseOverlay(false);
          return;
        }
      }

      if (!typing && this.handleExploreGlobalKey(e)) {
        e.stopImmediatePropagation();
        return;
      }

      if (!typing && this.puzzleOpen && this.handleExplorePuzzleModalKey(e)) {
        e.stopImmediatePropagation();
      }
    };

    this.legacyWindowKeyHandler = onKeyDown;
    window.addEventListener('keydown', onKeyDown);
    this.cleanups.push(() => {
      if (this.legacyWindowKeyHandler) {
        window.removeEventListener('keydown', this.legacyWindowKeyHandler);
        this.legacyWindowKeyHandler = null;
      }
    });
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
      this.worldMapOpen = false;
      this.syncModalRegistration('explore-worldmap', false);
      this.syncModalRegistration('explore-puzzle', false);
      this.syncModalRegistration('explore-morph', false);
      this.syncModalRegistration('explore-pause', false);
      this.lastPuzzleId = '';
      this.activePuzzleData = null;
      this.puzzleSubmittedLocked = false;
      this.lastPuzzleFocusIndex = null;
      this.exploreKeyboardFocusIndex = null;
      this.setPuzzleMinimized(false);
      this.setMorphMinimized(false);
      this.setPauseMinimized(false);
      this.setHudMinimized(false);
      this.puzzleBackdrop.classList.remove('is-open');
      this.morphBackdrop.classList.remove('is-open');
      this.pauseBackdrop.classList.remove('is-open');
      this.worldMapBackdrop.classList.remove('is-open');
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

    // Sync age-adaptive HUD band & left-handed touch layout (only writes on change)
    const stateAgeBand = (exploreHud as ExploreHudState & { ageBand?: AgeBand }).ageBand;
    const effectiveAgeBand: AgeBand =
      stateAgeBand ??
      settings.ageBand ??
      (exploreHud.educationLevel === 'explorer-2-4' ? 'toddler' : this.ageBand);
    if (effectiveAgeBand !== this.ageBand) {
      this.setAgeBand(effectiveAgeBand);
    }

    const wantLeftHanded = Boolean(settings.leftHandedTouch);
    if (wantLeftHanded !== this.leftHandedTouch) {
      this.setLeftHandedTouch(wantLeftHanded);
    }

    const showTouch = Boolean(settings.showTouchControlsOnDesktop);
    if (showTouch !== this.lastShowTouch) {
      this.lastShowTouch = showTouch;
      this.container.classList.toggle('is-show-touch', showTouch);
    }

    const gpActive = Boolean(activeGamepad);
    if (gpActive !== this.lastActiveGamepad) {
      this.lastActiveGamepad = gpActive;
      this.container.classList.toggle('has-gamepad', gpActive);
    }

    if (!this.desktopHudEl) {
      this.desktopHudEl = this.root.querySelector<HTMLElement>('.nb-desktop-hud');
    }
    const desktopVisible = Boolean(this.desktopHudEl?.classList.contains('is-visible'));
    if (desktopVisible !== this.lastDesktopActionsVisible) {
      this.lastDesktopActionsVisible = desktopVisible;
      this.container.classList.toggle('has-desktop-actions', desktopVisible);
    }

    // 1. Update Top-Left Profile Card (diffed so 20 Hz ticks never rebuild unchanged DOM!)
    if (exploreHud.playerNumberId !== this.lastPlayerNumberId) {
      this.lastPlayerNumberId = exploreHud.playerNumberId;
      const playerSpec = getNbSpecSafe(exploreHud.playerNumberId);
      renderMiniBlockTower(this.profileMiniTowerEl, exploreHud.playerNumberId, 7);
      this.profileNumEl.textContent = String(exploreHud.playerNumberId);
      applyNbBadgeStyle(this.profileBadgeEl, exploreHud.playerNumberId);
      this.profileNameEl.textContent = playerSpec.name;
    }

    const levelRankKey = `${exploreHud.explorerLevel}|${exploreHud.explorerRankTitle}`;
    if (levelRankKey !== this.lastLevelRankKey) {
      this.lastLevelRankKey = levelRankKey;
      this.profileLevelEl.textContent = `Lv.${exploreHud.explorerLevel}`;
      this.profileRankEl.textContent = exploreHud.explorerRankTitle;
    }

    const xpReq = Math.max(1, exploreHud.xpForNextLevel);
    const xpCur = Math.max(0, Math.min(xpReq, exploreHud.xpIntoLevel));
    const xpKey = `${xpCur}|${xpReq}`;
    if (xpKey !== this.lastXpKey) {
      this.lastXpKey = xpKey;
      const xpPct = Math.round((xpCur / xpReq) * 100);
      this.profileXpFillEl.style.width = `${xpPct}%`;
      this.profileXpTextEl.textContent = `${xpCur}/${xpReq} XP`;
    }

    const padsDone = exploreHud.padsActivated ?? 0;
    const padsTotal = exploreHud.padsTotal ?? 4;
    const districtsDone = exploreHud.transformedDistrictIds?.length ?? 0;
    const statsKey = `${exploreHud.stars}|${exploreHud.questsCompleted}/${exploreHud.questsTotal}|${exploreHud.chestsOpened}/${exploreHud.chestsTotal}|${exploreHud.blobsCollected}/${exploreHud.blobsTotal}|${padsDone}/${padsTotal}|${districtsDone}|${exploreHud.biomeName}`;
    if (statsKey !== this.lastStatsKey) {
      this.lastStatsKey = statsKey;
      this.statStarsEl.textContent = String(exploreHud.stars);
      this.statQuestsEl.textContent = `${exploreHud.questsCompleted}/${exploreHud.questsTotal}`;
      this.statChestsEl.textContent = `${exploreHud.chestsOpened}/${exploreHud.chestsTotal}`;
      this.statBlobsEl.textContent = `${exploreHud.blobsCollected}/${exploreHud.blobsTotal}`;
      this.statPadsEl.textContent = `Pads ${padsDone}/${padsTotal}`;
      this.statDistrictsEl.textContent = `Districts ${districtsDone}/6`;
      this.biomeTextEl.textContent = exploreHud.biomeName;
      this.refreshPauseBookStats(exploreHud);
    }

    // Visual Goal Badge (Toddler: huge star count + joyful cue; Kid: stars + tracked goal)
    const goalText =
      this.ageBand === 'toddler'
        ? `${exploreHud.stars} ★`
        : exploreHud.questsCompleted < exploreHud.questsTotal
          ? `★ ${exploreHud.stars} • Friends ${exploreHud.questsCompleted}/${exploreHud.questsTotal}`
          : `★ ${exploreHud.stars} • Shrines ${exploreHud.shrinesSolved}/${exploreHud.shrinesTotal}`;
    const goalKey = `${this.ageBand}|${goalText}`;
    if (goalKey !== this.lastGoalKey) {
      this.lastGoalKey = goalKey;
      this.goalBadgeTextEl.textContent = goalText;
    }

    // 1b. 2P Co-Op Helper Badge (diffed)
    const coopActive = Boolean(exploreHud.coopP2Active);
    const coopKey = `${coopActive ? 1 : 0}|${exploreHud.p2NumberId ?? ''}`;
    if (coopKey !== this.lastCoopKey) {
      this.lastCoopKey = coopKey;
      this.coopBadgeEl.hidden = !coopActive;
      this.coopBadgeEl.classList.toggle('is-active', coopActive);
      if (coopActive) {
        const p2Label = exploreHud.p2NumberId
          ? `🎮 P2 Helper #${exploreHud.p2NumberId} Active!`
          : '🎮 P2 Helper Active!';
        this.coopBadgeTextEl.textContent = p2Label;
      }
    }

    // 2. Sync Live Education Level Toggle Pills (only on change)
    if (exploreHud.educationLevel !== this.lastEduLevel) {
      this.lastEduLevel = exploreHud.educationLevel;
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
    }

    // 3. Redraw Island Minimap Radar (cached static offscreen canvas + dynamic player/P2 dots)
    this.drawIslandMinimap(exploreHud);

    // 4. Floating Quest Toast Banner & Weight Pad Feedback
    this.updateToast(exploreHud.recentToast);

    const padFeedback = exploreHud.padFeedback?.trim() ?? '';
    if (padFeedback !== this.lastPadFeedback) {
      this.lastPadFeedback = padFeedback;
      if (padFeedback) {
        this.padFeedbackEl.textContent = padFeedback;
        this.padFeedbackEl.hidden = false;
        this.padFeedbackEl.classList.remove('is-pop');
        void this.padFeedbackEl.offsetWidth;
        this.padFeedbackEl.classList.add('is-pop', 'is-visible');
      } else {
        this.padFeedbackEl.hidden = true;
        this.padFeedbackEl.classList.remove('is-visible');
      }
    }

    // 5. Contextual Proximity Action Pill & Bottom Quick Dock (diffed — no 20 Hz SVG churn!)
    const showPrompt = Boolean(
      exploreHud.activePrompt &&
        !exploreHud.activePuzzle &&
        !exploreHud.morphPadOpen &&
        !exploreHud.worldMapOpen
    );
    const promptKeyText = showPrompt
      ? activeGamepad
        ? 'A'
        : this.isCoarsePointer
          ? 'TAP'
          : exploreHud.activePrompt!.keyHint || 'E'
      : '';
    const promptSig = showPrompt
      ? `1|${exploreHud.activePrompt!.kind}|${exploreHud.activePrompt!.label}|${promptKeyText}`
      : '0';
    if (promptSig !== this.lastPromptSig) {
      this.lastPromptSig = promptSig;
      if (showPrompt && exploreHud.activePrompt) {
        this.promptBtn.hidden = false;
        this.promptBtn.dataset.kind = exploreHud.activePrompt.kind;
        this.promptKeyEl.textContent = promptKeyText;
        this.promptLabelEl.textContent = exploreHud.activePrompt.label;
        if (this.lastPromptKind !== exploreHud.activePrompt.kind) {
          this.lastPromptKind = exploreHud.activePrompt.kind;
          this.promptIconWrapEl.replaceChildren(
            createPromptActionSvg(exploreHud.activePrompt.kind)
          );
        }
      } else {
        this.promptBtn.hidden = true;
      }
    }

    if (exploreHud.onFoot !== this.lastOnFoot) {
      this.lastOnFoot = exploreHud.onFoot;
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
    }

    if (exploreHud.onFoot) {
      const dist = Math.max(0, Math.round(exploreHud.kartDistanceMeters));
      const summonTxt = dist <= 2 ? 'Right here!' : `${dist}m away`;
      if (summonTxt !== this.lastSummonText) {
        this.lastSummonText = summonTxt;
        this.summonDistEl.textContent = summonTxt;
      }
    }

    const canSplit = Boolean(exploreHud.canSplit);
    if (canSplit !== this.lastCanSplit) {
      this.lastCanSplit = canSplit;
      this.splitBtn.hidden = !canSplit;
    }

    const layouts = exploreHud.availableLayouts ?? [];
    const hasLayouts = layouts.length > 1;
    const reshapeKey = hasLayouts
      ? `1|${exploreHud.activeLayoutCols ?? layouts[0].cols}×${exploreHud.activeLayoutRows ?? layouts[0].rows}`
      : '0';
    if (reshapeKey !== this.lastReshapeKey) {
      this.lastReshapeKey = reshapeKey;
      this.reshapeBtn.hidden = !hasLayouts;
      if (hasLayouts) {
        const cols = exploreHud.activeLayoutCols ?? layouts[0].cols;
        const rows = exploreHud.activeLayoutRows ?? layouts[0].rows;
        this.reshapeStateEl.textContent = `${cols}×${rows}`;
      }
    }

    // 6. Dialogue & Puzzle Dock
    this.updatePuzzleModal(exploreHud);

    // 7. Magic Morph Pad Modal
    this.updateMorphModal(exploreHud);

    // 7b. Overhead World Map Overlay
    const wantMapOpen = Boolean(exploreHud.worldMapOpen);
    if (wantMapOpen !== this.worldMapOpen) {
      this.worldMapOpen = wantMapOpen;
      this.worldMapBackdrop.classList.toggle('is-open', wantMapOpen);
      this.syncModalRegistration('explore-worldmap', wantMapOpen);
      if (wantMapOpen) {
        this.clearTouchHold();
      }
    }
    if (wantMapOpen) {
      this.updateWorldMapModal(exploreHud);
    }

    this.container.classList.toggle(
      'has-dialogue-open',
      this.puzzleOpen || this.morphOpen || this.pauseOpen || this.worldMapOpen
    );
  }

  private refreshPauseBookStats(hud: ExploreHudState): void {
    if (!this.pauseStatsEl) return;
    const items: Array<[string, string]> = [
      ['Level', `Lv.${hud.explorerLevel} ${hud.explorerRankTitle}`],
      ['Stars', `${hud.stars} ★`],
      ['Friends', `${hud.questsCompleted}/${hud.questsTotal}`],
      ['Shrines', `${hud.shrinesSolved ?? 0}/${hud.shrinesTotal ?? 24}`],
      ['Chests', `${hud.chestsOpened}/${hud.chestsTotal}`],
      ['Blobs', `${hud.blobsCollected}/${hud.blobsTotal}`],
      ['Pads', `${hud.padsActivated ?? 0}/${hud.padsTotal ?? 4}`],
      ['Place', hud.biomeName],
    ];
    this.pauseStatsEl.replaceChildren();
    for (const [label, value] of items) {
      const cell = el('div', 'nb-explore-pause-stat');
      cell.append(
        el('span', 'nb-explore-pause-stat-lbl', label),
        el('span', 'nb-explore-pause-stat-val', value)
      );
      this.pauseStatsEl.appendChild(cell);
    }
  }

  private updateToast(toast: ExploreQuestToast | null): void {
    if (!toast) {
      if (this.lastToastId) {
        this.toastEl.classList.remove('is-visible');
        this.lastToastId = '';
      }
      return;
    }

    if (toast.id === this.lastToastId) {
      return;
    }

    this.lastToastId = toast.id;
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

    this.toastEl.classList.remove('is-visible');
    void this.toastEl.offsetWidth;
    this.toastEl.classList.add('is-visible');
  }

  private handlePuzzleChoiceSelection(choice: number, btn?: HTMLButtonElement): void {
    const puzzle = this.activePuzzleData;
    if (
      this.disposed ||
      !puzzle ||
      this.puzzleSubmittedLocked ||
      this.lastHud?.puzzleSolved
    ) {
      return;
    }
    if (this.wrongChoicesForPuzzle.has(choice)) {
      return;
    }

    const now = performance.now();
    if (now - this.lastPuzzleSubmitMs < 240) {
      return;
    }
    this.lastPuzzleSubmitMs = now;

    if (choice === puzzle.correctChoice) {
      // Lock all choices immediately until the next question renders (B3)
      this.puzzleSubmittedLocked = true;
      for (const choiceBtn of this.puzzleChoiceBtns) {
        choiceBtn.disabled = true;
      }
    } else {
      // Lock this wrong choice button so double-clicks / duplicate keystrokes never double-count (B3)
      this.wrongChoicesForPuzzle.add(choice);
      if (btn) {
        btn.disabled = true;
        btn.classList.add('is-hint-dim');
      }
    }

    this.handlers.onExploreAnswerPuzzle?.(choice);
  }

  private syncPuzzleFocusHighlight(hud: ExploreHudState): void {
    const btns = this.puzzleChoiceBtns;
    if (btns.length === 0) {
      this.lastPuzzleFocusIndex = null;
      return;
    }

    if (!hud.activePuzzle || hud.puzzleSolved) {
      if (this.lastPuzzleFocusIndex !== null) {
        this.lastPuzzleFocusIndex = null;
        for (const btn of btns) {
          btn.classList.remove('gp-focused', 'is-gp-focused');
          btn.setAttribute('aria-selected', 'false');
        }
      }
      return;
    }

    const rawIdx =
      typeof hud.explorePuzzleFocusIndex === 'number'
        ? hud.explorePuzzleFocusIndex
        : this.exploreKeyboardFocusIndex;
    const focusIdx =
      rawIdx !== null && Number.isFinite(rawIdx)
        ? Math.max(0, Math.min(btns.length - 1, Math.round(rawIdx)))
        : null;

    if (focusIdx === this.lastPuzzleFocusIndex) {
      return;
    }
    this.lastPuzzleFocusIndex = focusIdx;

    for (let i = 0; i < btns.length; i += 1) {
      const focused = focusIdx !== null && i === focusIdx;
      btns[i].classList.toggle('gp-focused', focused);
      btns[i].classList.toggle('is-gp-focused', focused);
      btns[i].setAttribute('aria-selected', String(focused));
    }

    if (focusIdx !== null && btns[focusIdx]) {
      try {
        btns[focusIdx].scrollIntoView({ block: 'nearest', inline: 'nearest' });
      } catch {
        // Ignore in headless/non-layout environments
      }
    }
  }

  private updatePuzzleModal(hud: ExploreHudState): void {
    const puzzle = hud.activePuzzle;
    if (!puzzle) {
      if (this.puzzleOpen || this.puzzleMinimized || this.lastPuzzleId) {
        this.puzzleOpen = false;
        this.lastPuzzleId = '';
        this.activePuzzleData = null;
        this.puzzleSubmittedLocked = false;
        this.lastPuzzleFocusIndex = null;
        this.exploreKeyboardFocusIndex = null;
        this.lastCountAlongKey = '';
        this.setPuzzleMinimized(false);
        this.puzzleBackdrop.classList.remove('is-open');
        this.syncModalRegistration('explore-puzzle', false);
        this.renderedPuzzleSignature = '';
        this.renderedPuzzleSolved = null;
        this.renderedPuzzleFeedback = null;
        this.wrongChoicesForPuzzle.clear();
        this.manipulativeControls = [];
      }
      return;
    }

    if (!this.puzzleOpen) {
      this.puzzleOpen = true;
      this.clearTouchHold();
      this.puzzleBackdrop.classList.add('is-open');
      this.syncModalRegistration('explore-puzzle', true);
    }

    if (puzzle.id !== this.lastPuzzleId) {
      this.lastPuzzleId = puzzle.id;
      this.setPuzzleMinimized(false);
    }

    const sig = `${puzzle.id}|${puzzle.educationLevel}|${puzzle.prompt}|${puzzle.choices.join(',')}|${puzzle.interactiveMode ?? ''}`;
    if (sig !== this.renderedPuzzleSignature) {
      this.renderedPuzzleSignature = sig;
      this.activePuzzleData = puzzle;
      this.puzzleSubmittedLocked = false;
      this.lastPuzzleFocusIndex = null;
      this.exploreKeyboardFocusIndex = null;
      this.lastCountAlongKey = '';
      this.renderedPuzzleSolved = null;
      this.renderedPuzzleFeedback = null;
      this.wrongChoicesForPuzzle.clear();
      this.manipulativeControls = [];
      this.renderPuzzleContent(puzzle);
    }

    // Update Count-Along Scaffolding Button & Visual Sequential Highlights (diffed!)
    const countActive = Boolean(hud.countAlongActive && !hud.puzzleSolved);
    const countStep = Math.max(0, Math.round(hud.countAlongStep ?? 0));
    const countTotal = Math.max(0, Math.round(hud.countAlongTotal ?? 0));
    const countAlongKey = `${hud.puzzleSolved ? 1 : 0}|${countActive ? 1 : 0}|${countStep}|${countTotal}`;
    if (countAlongKey !== this.lastCountAlongKey) {
      this.lastCountAlongKey = countAlongKey;
      this.puzzleCountAlongBtn.hidden = Boolean(hud.puzzleSolved);
      this.puzzleCountAlongBtn.classList.toggle('is-active', countActive);
      this.puzzleCountAlongBtn.textContent =
        countActive && countTotal > 0
          ? `Counting ${countStep}/${countTotal}... 🔊`
          : 'Count With Me! 🔊';
      this.puzzleCountAlongPill.hidden = !countActive;
      if (countActive && countTotal > 0) {
        this.puzzleCountAlongPill.textContent = `${countStep} of ${countTotal}`;
      }
      this.syncCountAlongVisualHighlights(puzzle, countActive, countStep, countTotal);
    }

    // Update attempt feedback / celebration banner
    if (hud.puzzleSolved) {
      if (this.renderedPuzzleSolved !== true) {
        this.renderedPuzzleSolved = true;
        this.puzzleSubmittedLocked = true;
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
          btn.classList.remove('is-hint-dim', 'gp-focused', 'is-gp-focused');
          btn.setAttribute('aria-selected', 'false');
          btn.classList.toggle('is-correct', val === puzzle.correctChoice);
          btn.classList.toggle('is-dimmed', val !== puzzle.correctChoice);
        }
        for (const ctrl of this.manipulativeControls) {
          ctrl.disabled = true;
        }
      }
    } else {
      if (this.renderedPuzzleSolved !== false) {
        this.renderedPuzzleSolved = false;
        this.puzzleCelebBannerEl.hidden = true;
      }

      for (let i = 0; i < this.puzzleChoiceBtns.length; i += 1) {
        const btn = this.puzzleChoiceBtns[i];
        const val = puzzle.choices[i];
        const isWrong = this.wrongChoicesForPuzzle.has(val);
        btn.classList.toggle('is-hint-dim', isWrong);
        if (isWrong || this.puzzleSubmittedLocked) {
          btn.disabled = true;
        }
      }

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

    // Visible Gamepad / Keyboard Focus on Explore Puzzle Choices (B9)
    this.syncPuzzleFocusHighlight(hud);
  }

  private syncCountAlongVisualHighlights(
    puzzle: ExplorePuzzle,
    active: boolean,
    step: number,
    total: number
  ): void {
    const allStepNodes = Array.from(
      this.puzzleVisualStageEl.querySelectorAll<HTMLElement>('[data-count-step]')
    );
    const missingNodes = Array.from(
      this.puzzleVisualStageEl.querySelectorAll<HTMLElement>('[data-count-missing-step]')
    );
    const remainNodes = Array.from(
      this.puzzleVisualStageEl.querySelectorAll<HTMLElement>('[data-count-remain-step]')
    );

    let attr: 'countStep' | 'countMissingStep' | 'countRemainStep' = 'countStep';
    let targetNodes = allStepNodes;

    if (
      puzzle.visual.kind === 'ten-frame' &&
      (puzzle.visual.leftNum ?? 0) > 0 &&
      missingNodes.length > 0 &&
      total > 0 &&
      total === missingNodes.length
    ) {
      attr = 'countMissingStep';
      targetNodes = missingNodes;
    } else if (
      puzzle.visual.kind === 'equation-blocks' &&
      remainNodes.length > 0 &&
      total > 0 &&
      total === remainNodes.length
    ) {
      attr = 'countRemainStep';
      targetNodes = remainNodes;
    }

    for (const node of allStepNodes) {
      node.classList.remove('is-count-active', 'is-count-passed');
    }
    for (const node of missingNodes) {
      node.classList.remove('is-count-active', 'is-count-passed');
    }
    for (const node of remainNodes) {
      node.classList.remove('is-count-active', 'is-count-passed');
    }

    if (!active || step <= 0) return;

    for (const node of targetNodes) {
      const n = Number(node.dataset[attr] ?? 0);
      if (n <= 0) continue;
      node.classList.toggle('is-count-active', n === step);
      node.classList.toggle('is-count-passed', n < step);
    }
  }

  private renderPuzzleContent(puzzle: ExplorePuzzle): void {
    const speakerId = clampNbId(puzzle.speakerNumber);
    this.currentSpeakerId = speakerId;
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
    this.puzzleMinSummaryEl.textContent = puzzle.prompt;

    this.renderVisualMathWidget(puzzle.visual, puzzle);

    this.puzzleChoicesEl.replaceChildren();
    this.puzzleChoiceBtns = [];
    puzzle.choices.forEach((choice, idx) => {
      const btn = el('button', 'nb-btn nb-explore-choice-btn') as HTMLButtonElement;
      btn.type = 'button';
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', 'false');
      btn.dataset.choiceIndex = String(idx);
      btn.dataset.choiceValue = String(choice);
      const choiceId = clampNbId(choice);
      applyNbBadgeStyle(btn, choiceId);

      const keyHint = el('span', 'nb-explore-choice-key', String(idx + 1));
      const valSpan = el('span', 'nb-explore-choice-val', String(choice));
      btn.append(keyHint, valSpan);

      // Handled via single event delegation on this.puzzleChoicesEl (fixes B12 detached listener leak!)
      this.puzzleChoiceBtns.push(btn);
      this.puzzleChoicesEl.appendChild(btn);
    });
  }

  private renderVisualMathWidget(
    visual: ExploreVisualModel,
    puzzle: ExplorePuzzle
  ): void {
    this.puzzleVisualStageEl.replaceChildren();
    this.manipulativeControls = [];
    this.puzzleVisualStageEl.dataset.kind = visual.kind;
    this.puzzleVisualStageEl.dataset.interactiveMode =
      puzzle.interactiveMode ?? 'choice';

    // Interactive Manipulatives (Wave 4)
    if (puzzle.interactiveMode === 'tap-fill') {
      const handled = this.renderTapFillManipulative(visual, puzzle);
      if (handled) return;
    } else if (puzzle.interactiveMode === 'fair-share-deal') {
      this.renderFairShareManipulative(visual, puzzle);
      return;
    } else if (puzzle.interactiveMode === 'array-reshape') {
      this.renderArrayReshapeManipulative(visual, puzzle);
      return;
    }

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
        grid.style.gridTemplateColumns = `repeat(${Math.min(5, count)}, auto)`;

        const tapNote = el('div', 'nb-vis-caption', 'Tap each cube to count & hear it!');
        for (let i = 0; i < count; i += 1) {
          const cube = el('button', 'nb-vis-cube is-tappable') as HTMLButtonElement;
          cube.type = 'button';
          cube.dataset.countStep = String(i + 1);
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
            this.handlers.onExploreSpeakNumber?.(i + 1);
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

        let pipCounter = 0;
        for (const dieVal of diceValues) {
          const die = el('button', 'nb-vis-die is-clickable') as HTMLButtonElement;
          die.type = 'button';
          die.setAttribute('aria-label', `Dice showing ${dieVal}`);
          const spec = getNbSpecSafe(dieVal);
          const pipColor =
            spec.primaryColor.toLowerCase() === '#ffffff'
              ? '#E53935'
              : spec.primaryColor;
          const active = new Set(diceMaps[dieVal] ?? []);
          for (let i = 0; i < 9; i += 1) {
            const isOn = active.has(i);
            const cell = el(
              'span',
              isOn ? 'nb-vis-pip is-on' : 'nb-vis-pip is-off'
            );
            if (isOn) {
              pipCounter += 1;
              cell.dataset.countStep = String(pipCounter);
              cell.style.backgroundColor = pipColor;
            }
            die.appendChild(cell);
          }
          die.addEventListener('click', () => {
            this.handlers.onExploreSpeakNumber?.(dieVal);
          });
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
        const promptLower = puzzle.prompt.toLowerCase();
        const isCountingOnly =
          puzzle.skillKey === 'counting' ||
          (visual.totalNum !== undefined &&
            visual.leftNum !== undefined &&
            visual.totalNum === visual.leftNum &&
            !promptLower.includes('?') &&
            !promptLower.includes('___') &&
            !promptLower.includes('more') &&
            !promptLower.includes('empty') &&
            !promptLower.includes('left to'));
        const isMissingAddend =
          !isCountingOnly &&
          filled > 0 &&
          targetCap > filled &&
          puzzle.correctChoice === targetCap - filled;
        const added = isMissingAddend
          ? 0
          : Math.max(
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
            if (idx < filled) {
              const cell = el('button', 'nb-vis-tf-cell is-filled is-clickable') as HTMLButtonElement;
              cell.type = 'button';
              cell.dataset.countStep = String(idx + 1);
              cell.setAttribute('aria-label', `Block ${idx + 1}`);
              cell.style.backgroundColor = isRainbowId(filled)
                ? getBlockFillColor(filled, idx)
                : primaryColor;
              cell.addEventListener('click', () => {
                this.handlers.onExploreSpeakNumber?.(idx + 1);
              });
              tray.appendChild(cell);
            } else if (idx < filled + added) {
              const cell = el('button', 'nb-vis-tf-cell is-added is-clickable') as HTMLButtonElement;
              cell.type = 'button';
              cell.dataset.countStep = String(idx + 1);
              cell.dataset.countMissingStep = String(idx - filled + 1);
              cell.setAttribute('aria-label', `Added block ${idx - filled + 1}`);
              cell.style.backgroundColor = addedColor;
              cell.addEventListener('click', () => {
                this.handlers.onExploreSpeakNumber?.(idx + 1);
              });
              tray.appendChild(cell);
            } else {
              const cell = el('span', 'nb-vis-tf-cell is-empty');
              cell.dataset.countStep = String(idx + 1);
              cell.dataset.countMissingStep = String(idx - filled + 1);
              if (isMissingAddend && idx < targetCap) {
                cell.textContent = '?';
                cell.style.display = 'inline-flex';
                cell.style.alignItems = 'center';
                cell.style.justifyContent = 'center';
                cell.style.fontWeight = '800';
                cell.style.color = '#e65100';
              }
              tray.appendChild(cell);
            }
          }
          pair.appendChild(tray);
        }
        this.puzzleVisualStageEl.appendChild(pair);
        break;
      }

      case 'number-bond': {
        const bond = this.createNumberBondTree(visual, puzzle);
        this.puzzleVisualStageEl.appendChild(bond);
        break;
      }

      case 'equation-blocks': {
        const left = Math.max(1, Math.min(20, Math.round(visual.leftNum ?? visual.parts?.[0] ?? 3)));
        const right = Math.max(1, Math.min(20, Math.abs(Math.round(visual.rightNum ?? visual.parts?.[1] ?? 2))));
        const promptLower = puzzle.prompt.toLowerCase();
        const op: '+' | '−' | '×' | '÷' =
          visual.op === '-'
            ? '−'
            : visual.op === '+' || visual.op === '×' || visual.op === '÷'
              ? visual.op
              : promptLower.includes('×') || promptLower.includes('times') || promptLower.includes('groups of')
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
        let stepCounter = 0;
        const remainTarget = op === '−' ? Math.max(0, left - right) : 0;

        const buildCubeEl = (val: number, idx: number, faded: boolean, isLeft: boolean): HTMLElement => {
          const isStruck = isLeft && op === '−' && idx >= remainTarget;
          const isGhost = faded || isStruck;
          const c = el('span', isGhost ? 'nb-vis-mini-cube is-ghost' : 'nb-vis-mini-cube');
          if (isStruck) {
            c.style.borderColor = '#ef5350';
            c.style.backgroundColor = 'rgba(239, 83, 80, 0.16)';
            c.style.opacity = '0.55';
            c.style.display = 'inline-flex';
            c.style.alignItems = 'center';
            c.style.justifyContent = 'center';
            c.style.fontSize = '10px';
            c.style.lineHeight = '1';
            c.style.fontWeight = '900';
            c.style.color = '#c62828';
            c.textContent = '×';
            c.setAttribute('aria-label', 'Taken away block');
          } else if (!faded) {
            stepCounter += 1;
            c.dataset.countStep = String(stepCounter);
            if (isLeft && op === '−' && idx < remainTarget) {
              c.dataset.countRemainStep = String(idx + 1);
            }
            const fill = getBlockFillColor(val, idx);
            c.style.backgroundColor = fill;
            if (fill.toLowerCase() === '#ffffff') c.style.borderColor = '#E53935';
          }
          return c;
        };

        const makeGroup = (val: number, faded = false, isLeft = false): HTMLElement => {
          const box = el('button', faded ? 'nb-vis-eq-group is-faded is-clickable' : 'nb-vis-eq-group is-clickable') as HTMLButtonElement;
          box.type = 'button';
          box.setAttribute('aria-label', `Number ${val}`);
          const chip = el('span', 'nb-vis-eq-chip', String(val));
          applyNbBadgeStyle(chip, clampNbId(val));
          const cubes = el('div', 'nb-vis-eq-cubes');
          if (val > 10) {
            cubes.style.maxWidth = 'none';
            cubes.style.flexDirection = 'column';
            cubes.style.alignItems = 'center';
            cubes.style.gap = '4px';

            const tenRod = el('div', 'nb-vis-eq-ten-rod');
            tenRod.style.display = 'grid';
            tenRod.style.gridTemplateColumns = 'repeat(5, 13px)';
            tenRod.style.gap = '2.5px';
            tenRod.style.padding = '3px';
            tenRod.style.borderRadius = '6px';
            tenRod.style.border = '2px solid #E53935';
            tenRod.style.backgroundColor = 'rgba(255, 235, 238, 0.55)';
            tenRod.style.boxShadow = '0 0 0 1px rgba(255, 179, 0, 0.5)';

            const onesWrap = el('div', 'nb-vis-eq-ones');
            onesWrap.style.display = 'grid';
            onesWrap.style.gridTemplateColumns = `repeat(${Math.min(5, val - 10)}, 13px)`;
            onesWrap.style.gap = '2.5px';
            onesWrap.style.justifyContent = 'center';

            for (let i = 0; i < val; i += 1) {
              const cubeEl = buildCubeEl(val, i, faded, isLeft);
              if (i < 10) {
                tenRod.appendChild(cubeEl);
              } else {
                onesWrap.appendChild(cubeEl);
              }
            }
            cubes.append(tenRod, onesWrap);
          } else {
            for (let i = 0; i < val; i += 1) {
              cubes.appendChild(buildCubeEl(val, i, faded, isLeft));
            }
          }
          box.append(chip, cubes);
          box.addEventListener('click', () => {
            this.handlers.onExploreSpeakNumber?.(val);
          });
          return box;
        };

        eqWrap.append(
          makeGroup(left, false, true),
          el('span', 'nb-vis-eq-op', op),
          makeGroup(right, op === '−', false),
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
            const mystery = el('span', 'nb-vis-stone is-mystery', '?');
            mystery.dataset.countStep = String(idx + 1);
            row.appendChild(mystery);
          } else {
            const stone = el('button', 'nb-vis-stone is-clickable', String(item)) as HTMLButtonElement;
            stone.type = 'button';
            stone.dataset.countStep = String(idx + 1);
            stone.setAttribute('aria-label', `Number ${item}`);
            applyNbBadgeStyle(stone, clampNbId(item));
            stone.addEventListener('click', () => {
              this.handlers.onExploreSpeakNumber?.(item);
            });
            row.appendChild(stone);
          }
        });
        this.puzzleVisualStageEl.appendChild(row);
        break;
      }

      case 'array-grid': {
        const rows = Math.max(1, Math.min(10, Math.round(visual.rows ?? visual.leftNum ?? 3)));
        const cols = Math.max(1, Math.min(10, Math.round(visual.cols ?? visual.rightNum ?? 4)));
        const product = rows * cols;
        const total = clampNbId(product);
        const promptLower = puzzle.prompt.toLowerCase();
        const askColFactor =
          puzzle.correctChoice !== product &&
          puzzle.correctChoice === cols &&
          (promptLower.includes('× ?') ||
            promptLower.includes('× ___') ||
            promptLower.includes('column') ||
            promptLower.includes('across') ||
            promptLower.includes('each row') ||
            promptLower.includes('per row'));
        const askRowFactor =
          puzzle.correctChoice !== product &&
          puzzle.correctChoice === rows &&
          !askColFactor &&
          (promptLower.includes('? ×') ||
            promptLower.includes('___ ×') ||
            promptLower.includes('how many rows'));
        const isMissingFactor =
          askColFactor ||
          askRowFactor ||
          (puzzle.correctChoice !== product &&
            (puzzle.correctChoice === cols || puzzle.correctChoice === rows));

        const dimsLabel = askRowFactor
          ? `? rows × ${cols} columns = ${product}`
          : isMissingFactor
            ? `${rows} rows × ? columns = ${product}`
            : `${rows} rows × ${cols} across`;

        const wrap = el('div', 'nb-vis-array-wrap');
        const dims = el('button', 'nb-vis-array-dims is-clickable', dimsLabel) as HTMLButtonElement;
        dims.type = 'button';
        dims.addEventListener('click', () => {
          if (puzzle.correctChoice !== product) {
            this.handlers.onExploreSpeakNumber?.(product);
          } else {
            this.handlers.onExploreSpeakNumber?.(rows);
          }
        });
        const grid = el('div', 'nb-vis-array-grid');
        grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
        if (cols >= 8 || rows > 6) {
          grid.classList.add('is-compact');
          grid.style.gap = '3px';
        }
        for (let r = 0; r < rows; r += 1) {
          for (let c = 0; c < cols; c += 1) {
            const cellIdx = r * cols + c;
            const cell = el('button', 'nb-vis-array-cell is-clickable') as HTMLButtonElement;
            cell.type = 'button';
            cell.dataset.countStep = String(cellIdx + 1);
            cell.setAttribute('aria-label', `Block ${cellIdx + 1}`);
            if (cols >= 8 || rows > 6) {
              cell.style.width = '18px';
              cell.style.height = '18px';
            }
            const fill = getBlockFillColor(total, cellIdx);
            cell.style.backgroundColor = fill;
            if (fill.toLowerCase() === '#ffffff') {
              cell.style.borderColor = '#E53935';
            }
            cell.addEventListener('click', () => {
              this.handlers.onExploreSpeakNumber?.(cellIdx + 1);
            });
            grid.appendChild(cell);
          }
        }
        wrap.append(dims, grid);
        this.puzzleVisualStageEl.appendChild(wrap);
        break;
      }

      case 'fair-share': {
        const groups = Math.max(2, Math.min(6, Math.round(visual.rightNum ?? visual.rows ?? visual.cols ?? 2)));
        const rawDividend =
          visual.leftNum !== undefined && visual.leftNum >= groups
            ? visual.leftNum
            : visual.totalNum ?? visual.leftNum;
        const total = Math.max(groups, Math.min(24, Math.round(visual.totalNum ?? rawDividend ?? groups * 2)));
        const perGroup = Math.max(1, Math.floor(total / groups));

        const wrap = el('div', 'nb-vis-share-wrap');
        const head = el('div', 'nb-vis-caption', `${total} blocks shared into ${groups} equal baskets`);
        const baskets = el('div', 'nb-vis-share-baskets');
        for (let g = 0; g < groups; g += 1) {
          const basket = el('button', 'nb-vis-share-basket is-clickable') as HTMLButtonElement;
          basket.type = 'button';
          basket.setAttribute('aria-label', `Team ${g + 1} with ${perGroup} blocks`);
          const basketLabel = el('span', 'nb-vis-basket-tag', `Team ${g + 1}`);
          const cubes = el('div', 'nb-vis-basket-cubes');
          for (let b = 0; b < perGroup; b += 1) {
            const stepIdx = g * perGroup + b;
            const cube = el('span', 'nb-vis-mini-cube');
            cube.dataset.countStep = String(stepIdx + 1);
            const fill = getBlockFillColor(clampNbId(total), stepIdx);
            cube.style.backgroundColor = fill;
            if (fill.toLowerCase() === '#ffffff') cube.style.borderColor = '#E53935';
            cubes.appendChild(cube);
          }
          basket.append(basketLabel, cubes);
          basket.addEventListener('click', () => {
            this.handlers.onExploreSpeakNumber?.(perGroup);
          });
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

        const tensCol = el('button', 'nb-vis-pv-col is-clickable') as HTMLButtonElement;
        tensCol.type = 'button';
        tensCol.setAttribute('aria-label', `${tens * 10} in Tens`);
        tensCol.appendChild(el('div', 'nb-vis-pv-heading', 'Tens'));
        const rodsRow = el('div', 'nb-vis-pv-items');
        let pvStep = 0;
        if (tens === 0) {
          rodsRow.appendChild(el('span', 'nb-vis-pv-none', '0'));
        } else {
          for (let t = 0; t < tens; t += 1) {
            const rod = el('div', 'nb-vis-ten-rod');
            for (let i = 0; i < 10; i += 1) {
              pvStep += 1;
              const rc = el('span', 'nb-vis-rod-cube');
              rc.dataset.countStep = String(pvStep);
              rod.appendChild(rc);
            }
            rodsRow.appendChild(rod);
          }
        }
        tensCol.appendChild(rodsRow);
        tensCol.addEventListener('click', () => {
          this.handlers.onExploreSpeakNumber?.(tens > 0 ? tens * 10 : 1);
        });

        const onesCol = el('button', 'nb-vis-pv-col is-clickable') as HTMLButtonElement;
        onesCol.type = 'button';
        onesCol.setAttribute('aria-label', `${ones} Ones`);
        onesCol.appendChild(el('div', 'nb-vis-pv-heading', 'Ones'));
        const onesRow = el('div', 'nb-vis-pv-ones-grid');
        if (ones === 0) {
          onesRow.appendChild(el('span', 'nb-vis-pv-none', '0'));
        } else {
          const oneFill = getNbSpecSafe(ones).primaryColor;
          for (let o = 0; o < ones; o += 1) {
            pvStep += 1;
            const cube = el('span', 'nb-vis-pv-one-cube');
            cube.dataset.countStep = String(pvStep);
            cube.style.backgroundColor =
              isRainbowId(ones) ? getBlockFillColor(ones, o) : oneFill;
            if (oneFill.toLowerCase() === '#ffffff' && !isRainbowId(ones)) {
              cube.style.borderColor = '#E53935';
            }
            onesRow.appendChild(cube);
          }
        }
        onesCol.appendChild(onesRow);
        onesCol.addEventListener('click', () => {
          this.handlers.onExploreSpeakNumber?.(ones > 0 ? ones : 1);
        });

        mat.append(tensCol, onesCol);
        this.puzzleVisualStageEl.appendChild(mat);
        break;
      }
    }
  }

  private createNumberBondTree(visual: ExploreVisualModel, puzzle?: ExplorePuzzle): HTMLElement {
    const parts = visual.parts ?? [];
    const promptAsksMissing = puzzle
      ? puzzle.prompt.includes('?') ||
        puzzle.prompt.includes('___') ||
        /how many more|need|missing/i.test(puzzle.prompt)
      : false;
    const rawTotal = visual.totalNum;
    const leftVal = visual.leftNum ?? parts[0];
    const rawRight = visual.rightNum ?? parts[1];
    const hideTotalAsAnswer =
      rawTotal !== undefined &&
      puzzle !== undefined &&
      rawTotal === puzzle.correctChoice &&
      leftVal !== undefined &&
      rawRight !== undefined &&
      promptAsksMissing;
    const hideRightAsAnswer =
      rawRight !== undefined &&
      puzzle !== undefined &&
      rawRight === puzzle.correctChoice &&
      rawTotal !== undefined &&
      leftVal !== undefined &&
      promptAsksMissing;
    const effectiveTotal = hideTotalAsAnswer ? undefined : rawTotal;
    const rightVal = hideRightAsAnswer ? undefined : rawRight;
    const hasTotal = effectiveTotal !== undefined && effectiveTotal > 0;
    const totalLabel = hasTotal ? String(effectiveTotal) : '?';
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
      if (label !== '?' && val !== undefined) {
        const node = el('button', 'nb-vis-bond-node is-clickable', label) as HTMLButtonElement;
        node.type = 'button';
        node.setAttribute('aria-label', `Number ${val}`);
        applyNbBadgeStyle(node, clampNbId(val));
        node.addEventListener('click', () => {
          this.handlers.onExploreSpeakNumber?.(val);
        });
        return node;
      }
      return el('div', 'nb-vis-bond-node is-mystery', label);
    };

    const topNode = makeBondNode(totalLabel, effectiveTotal);
    topNode.classList.add('is-whole');
    const bottomRow = el('div', 'nb-vis-bond-parts');
    bottomRow.append(
      makeBondNode(leftLabel, leftVal),
      el('span', 'nb-vis-bond-plus', '+'),
      makeBondNode(rightLabel, rightVal)
    );
    bond.append(topNode, svgLines, bottomRow);
    return bond;
  }

  private renderTapFillManipulative(
    visual: ExploreVisualModel,
    puzzle: ExplorePuzzle
  ): boolean {
    const isBond = visual.kind === 'number-bond';
    const isTenFrame = visual.kind === 'ten-frame';
    const isCounting = visual.kind === 'counting';

    const rawCap = Math.max(
      1,
      Math.min(
        20,
        Math.round(
          visual.targetNum ??
            visual.totalNum ??
            puzzle.correctChoice ??
            10
        )
      )
    );
    const rawStart = Math.max(
      0,
      Math.round(visual.leftNum ?? (isBond ? visual.parts?.[0] ?? 0 : 0))
    );

    const promptLower = puzzle.prompt.toLowerCase();
    const looksLikeCountingOnly =
      isCounting ||
      puzzle.skillKey === 'counting' ||
      (visual.totalNum !== undefined &&
        visual.leftNum !== undefined &&
        visual.totalNum === visual.leftNum &&
        !promptLower.includes('?') &&
        !promptLower.includes('___') &&
        !promptLower.includes('more') &&
        !promptLower.includes('empty') &&
        !promptLower.includes('left to'));

    const isMissingAddend =
      !looksLikeCountingOnly &&
      rawStart > 0 &&
      rawCap > rawStart &&
      puzzle.correctChoice === rawCap - rawStart;

    const filledStart = isMissingAddend ? rawStart : 0;
    const totalSlots = isMissingAddend
      ? rawCap
      : Math.max(
          puzzle.correctChoice,
          Math.min(20, rawCap <= 5 && puzzle.correctChoice <= 5 ? 5 : Math.max(10, rawCap))
        );

    const interactiveCount = totalSlots - filledStart;
    if (interactiveCount <= 0) {
      return false;
    }

    const wrap = el('div', 'nb-manip-wrap nb-manip-tap-fill');
    if (isBond) {
      wrap.appendChild(this.createNumberBondTree(visual, puzzle));
    } else if (!isMissingAddend) {
      // Show the reference blocks to count above the interactive builder tray
      const refCount = Math.max(
        1,
        Math.min(
          20,
          Math.round(visual.totalNum ?? visual.leftNum ?? puzzle.correctChoice)
        )
      );
      const refRow = el('div', 'nb-manip-ref-row');
      for (let i = 0; i < refCount; i += 1) {
        const refCube = el('button', 'nb-manip-ref-cube is-clickable') as HTMLButtonElement;
        refCube.type = 'button';
        refCube.dataset.countStep = String(i + 1);
        refCube.setAttribute('aria-label', `Reference block ${i + 1}`);
        const fill = getBlockFillColor(refCount, i);
        refCube.style.backgroundColor = fill;
        if (fill.toLowerCase() === '#ffffff') {
          refCube.style.borderColor = '#E53935';
          refCube.style.color = '#E53935';
        } else {
          refCube.style.color = getReadableText(fill);
        }
        refCube.textContent = String(i + 1);
        refCube.addEventListener('click', () => {
          refCube.classList.toggle('is-counted');
          this.handlers.onExploreSpeakNumber?.(i + 1);
        });
        refRow.appendChild(refCube);
      }
      wrap.appendChild(refRow);
    }

    const primarySpec = getNbSpecSafe(Math.max(1, filledStart));
    const primaryColor =
      primarySpec.primaryColor.toLowerCase() === '#ffffff'
        ? '#E53935'
        : primarySpec.primaryColor;

    const addSpec = getNbSpecSafe(Math.max(1, puzzle.correctChoice));
    const userCubeColor =
      addSpec.primaryColor.toLowerCase() === '#ffffff'
        ? '#FB8C00'
        : addSpec.primaryColor;

    const slotPlaced = new Array<boolean>(interactiveCount).fill(false);
    const slotButtons: HTMLButtonElement[] = [];

    const counterPill = el('span', 'nb-manip-counter', 'Added: 0');
    const checkBtn = el(
      'button',
      'nb-btn nb-btn--green nb-manip-check-btn',
      'Check Blocks!'
    ) as HTMLButtonElement;
    checkBtn.type = 'button';

    const syncPlacedState = (): void => {
      let running = 0;
      for (let r = 0; r < slotButtons.length; r += 1) {
        const btn = slotButtons[r];
        const placed = slotPlaced[r];
        btn.classList.toggle('is-placed', placed);
        btn.classList.toggle('is-empty', !placed);
        if (placed) {
          running += 1;
          btn.style.backgroundColor = userCubeColor;
          btn.style.color = getReadableText(userCubeColor);
          btn.textContent = String(running);
        } else {
          btn.style.backgroundColor = '';
          btn.style.color = '';
          btn.textContent = '+';
        }
      }
      counterPill.textContent = `Added: ${running}`;
      counterPill.classList.toggle('has-items', running > 0);
    };

    const useTenFrameTrays =
      isTenFrame || totalSlots === 5 || totalSlots === 10 || totalSlots === 20;

    if (useTenFrameTrays) {
      const isFiveFrame = totalSlots <= 5;
      const frames = totalSlots > 10 ? 2 : 1;
      const cellsPerFrame = isFiveFrame ? 5 : 10;
      const pair = el('div', frames > 1 ? 'nb-vis-tf-pair is-dual' : 'nb-vis-tf-pair');

      for (let f = 0; f < frames; f += 1) {
        const trayClass = isFiveFrame
          ? 'nb-vis-tf-tray is-five nb-manip-tf-tray'
          : frames > 1
            ? 'nb-vis-tf-tray is-compact nb-manip-tf-tray'
            : 'nb-vis-tf-tray nb-manip-tf-tray';
        const tray = el('div', trayClass);

        for (let i = 0; i < cellsPerFrame; i += 1) {
          const idx = f * cellsPerFrame + i;
          if (idx >= totalSlots) break;

          if (idx < filledStart) {
            const lockedBtn = el(
              'button',
              'nb-vis-tf-cell is-filled nb-manip-static-cell'
            ) as HTMLButtonElement;
            lockedBtn.type = 'button';
            lockedBtn.dataset.countStep = String(idx + 1);
            lockedBtn.setAttribute('aria-label', `Block ${idx + 1}`);
            lockedBtn.style.backgroundColor = isRainbowId(filledStart)
              ? getBlockFillColor(filledStart, idx)
              : primaryColor;
            lockedBtn.addEventListener('click', () => {
              this.handlers.onExploreSpeakNumber?.(idx + 1);
            });
            tray.appendChild(lockedBtn);
          } else {
            const relIdx = idx - filledStart;
            const slotBtn = el(
              'button',
              'nb-vis-tf-cell is-empty nb-manip-slot'
            ) as HTMLButtonElement;
            slotBtn.type = 'button';
            slotBtn.textContent = '+';
            slotBtn.dataset.countStep = String(idx + 1);
            slotBtn.dataset.countMissingStep = String(relIdx + 1);
            slotBtn.setAttribute('aria-label', `Slot ${idx + 1}`);
            slotBtn.addEventListener('click', () => {
              if (this.lastHud?.puzzleSolved) return;
              slotPlaced[relIdx] = !slotPlaced[relIdx];
              syncPlacedState();
              if (slotPlaced[relIdx]) {
                const countNow = slotPlaced.filter(Boolean).length;
                this.handlers.onExploreSpeakNumber?.(countNow);
              }
            });
            slotButtons.push(slotBtn);
            this.manipulativeControls.push(slotBtn);
            tray.appendChild(slotBtn);
          }
        }
        pair.appendChild(tray);
      }
      wrap.appendChild(pair);
    } else {
      const grid = el('div', 'nb-manip-slots-grid');
      const cols = Math.min(5, totalSlots);
      grid.style.gridTemplateColumns = `repeat(${cols}, auto)`;

      for (let idx = 0; idx < totalSlots; idx += 1) {
        if (idx < filledStart) {
          const lockedBtn = el(
            'button',
            'nb-manip-static-cell nb-manip-slot-cube'
          ) as HTMLButtonElement;
          lockedBtn.type = 'button';
          lockedBtn.dataset.countStep = String(idx + 1);
          lockedBtn.setAttribute('aria-label', `Block ${idx + 1}`);
          lockedBtn.style.backgroundColor = isRainbowId(filledStart)
            ? getBlockFillColor(filledStart, idx)
            : primaryColor;
          lockedBtn.textContent = String(idx + 1);
          lockedBtn.style.color = getReadableText(lockedBtn.style.backgroundColor);
          lockedBtn.addEventListener('click', () => {
            this.handlers.onExploreSpeakNumber?.(idx + 1);
          });
          grid.appendChild(lockedBtn);
        } else {
          const relIdx = idx - filledStart;
          const slotBtn = el(
            'button',
            'nb-manip-slot nb-manip-slot-cube is-empty'
          ) as HTMLButtonElement;
          slotBtn.type = 'button';
          slotBtn.textContent = '+';
          slotBtn.dataset.countStep = String(idx + 1);
          slotBtn.dataset.countMissingStep = String(relIdx + 1);
          slotBtn.setAttribute('aria-label', `Slot ${idx + 1}`);
          slotBtn.addEventListener('click', () => {
            if (this.lastHud?.puzzleSolved) return;
            slotPlaced[relIdx] = !slotPlaced[relIdx];
            syncPlacedState();
            if (slotPlaced[relIdx]) {
              const countNow = slotPlaced.filter(Boolean).length;
              this.handlers.onExploreSpeakNumber?.(countNow);
            }
          });
          slotButtons.push(slotBtn);
          this.manipulativeControls.push(slotBtn);
          grid.appendChild(slotBtn);
        }
      }
      wrap.appendChild(grid);
    }

    checkBtn.addEventListener('click', () => {
      if (this.lastHud?.puzzleSolved) return;
      const userAddedCount = slotPlaced.filter(Boolean).length;
      if (userAddedCount === puzzle.correctChoice) {
        this.handlers.onExploreAnswerPuzzle?.(puzzle.correctChoice);
      } else {
        this.handlers.onExploreAnswerPuzzle?.(userAddedCount);
      }
    });
    this.manipulativeControls.push(checkBtn);

    const toolbar = el('div', 'nb-manip-toolbar');
    toolbar.append(counterPill, checkBtn);
    wrap.appendChild(toolbar);

    this.puzzleVisualStageEl.appendChild(wrap);
    return true;
  }

  private renderFairShareManipulative(
    visual: ExploreVisualModel,
    puzzle: ExplorePuzzle
  ): void {
    const basketCount = Math.max(
      2,
      Math.min(6, Math.round(visual.rightNum ?? visual.rows ?? visual.cols ?? 2))
    );
    const rawLeft = visual.leftNum;
    const rawTotal = visual.totalNum;
    const safeDividend =
      rawLeft !== undefined && rawLeft >= basketCount
        ? rawLeft
        : rawTotal !== undefined && rawTotal >= basketCount
          ? rawTotal
          : rawLeft ?? rawTotal ?? basketCount * 2;
    const totalPool = Math.max(basketCount, Math.min(24, Math.round(safeDividend)));

    const basketCounts = new Array<number>(basketCount).fill(0);

    const wrap = el('div', 'nb-manip-wrap nb-manip-share');
    const poolHead = el('div', 'nb-manip-pool-head');
    const poolCounter = el('span', 'nb-manip-counter', `Pool: ${totalPool} left`);
    const poolCubes = el('div', 'nb-manip-pool-cubes');
    poolHead.append(poolCounter, poolCubes);

    const basketsRow = el('div', 'nb-manip-baskets-row');
    const basketBtns: HTMLButtonElement[] = [];
    const basketCubesEls: HTMLElement[] = [];
    const basketCountBadges: HTMLElement[] = [];

    const syncShareUi = (): void => {
      const dealt = basketCounts.reduce((acc, v) => acc + v, 0);
      const remaining = Math.max(0, totalPool - dealt);

      poolCounter.textContent = `Pool: ${remaining} left`;
      poolCounter.classList.toggle('has-items', remaining === 0);

      poolCubes.replaceChildren();
      for (let i = 0; i < remaining; i += 1) {
        const c = el('span', 'nb-vis-mini-cube nb-manip-pool-cube');
        c.dataset.countStep = String(dealt + i + 1);
        const fill = getBlockFillColor(Math.min(20, totalPool), i);
        c.style.backgroundColor = fill;
        if (fill.toLowerCase() === '#ffffff') c.style.borderColor = '#E53935';
        poolCubes.appendChild(c);
      }

      let stepIdx = 0;
      for (let g = 0; g < basketCount; g += 1) {
        const count = basketCounts[g];
        basketCountBadges[g].textContent = String(count);
        basketBtns[g].classList.toggle('has-cubes', count > 0);
        const cubesHost = basketCubesEls[g];
        cubesHost.replaceChildren();
        for (let b = 0; b < count; b += 1) {
          stepIdx += 1;
          const cube = el('span', 'nb-vis-mini-cube nb-manip-dealt-cube');
          cube.dataset.countStep = String(stepIdx);
          const fill = getBlockFillColor(Math.min(20, totalPool), stepIdx - 1);
          cube.style.backgroundColor = fill;
          if (fill.toLowerCase() === '#ffffff') cube.style.borderColor = '#E53935';
          cubesHost.appendChild(cube);
        }
      }

      if (
        this.lastHud?.activePuzzle &&
        this.lastHud.countAlongActive &&
        !this.lastHud.puzzleSolved
      ) {
        this.syncCountAlongVisualHighlights(
          this.lastHud.activePuzzle,
          true,
          Math.max(0, Math.round(this.lastHud.countAlongStep ?? 0)),
          Math.max(0, Math.round(this.lastHud.countAlongTotal ?? 0))
        );
      }
    };

    for (let g = 0; g < basketCount; g += 1) {
      const basketBtn = el('button', 'nb-manip-basket') as HTMLButtonElement;
      basketBtn.type = 'button';
      basketBtn.setAttribute('aria-label', `Deal to Team ${g + 1}`);

      const head = el('div', 'nb-manip-basket-head');
      const tag = el('span', 'nb-vis-basket-tag', `Team ${g + 1}`);
      const countBadge = el('span', 'nb-manip-basket-count', '0');
      head.append(tag, countBadge);

      const cubesHost = el('div', 'nb-vis-basket-cubes');
      basketBtn.append(head, cubesHost);

      basketBtn.addEventListener('click', () => {
        if (this.lastHud?.puzzleSolved) return;
        const dealt = basketCounts.reduce((acc, v) => acc + v, 0);
        if (dealt < totalPool) {
          basketCounts[g] += 1;
          syncShareUi();
          this.handlers.onExploreSpeakNumber?.(basketCounts[g]);
        } else if (basketCounts[g] > 0) {
          basketCounts[g] -= 1;
          syncShareUi();
        }
      });

      basketBtns.push(basketBtn);
      basketCubesEls.push(cubesHost);
      basketCountBadges.push(countBadge);
      this.manipulativeControls.push(basketBtn);
      basketsRow.appendChild(basketBtn);
    }

    const dealBtn = el(
      'button',
      'nb-btn nb-btn--sun nb-manip-deal-btn',
      'Deal Evenly'
    ) as HTMLButtonElement;
    dealBtn.type = 'button';
    dealBtn.addEventListener('click', () => {
      if (this.lastHud?.puzzleSolved) return;
      const base = Math.floor(totalPool / basketCount);
      const rem = totalPool % basketCount;
      for (let g = 0; g < basketCount; g += 1) {
        basketCounts[g] = base + (g < rem ? 1 : 0);
      }
      syncShareUi();
      if (base > 0) {
        this.handlers.onExploreSpeakNumber?.(base);
      }
    });

    const resetBtn = el(
      'button',
      'nb-btn nb-btn--white nb-manip-reset-btn',
      'Reset'
    ) as HTMLButtonElement;
    resetBtn.type = 'button';
    resetBtn.addEventListener('click', () => {
      if (this.lastHud?.puzzleSolved) return;
      basketCounts.fill(0);
      syncShareUi();
    });

    const checkBtn = el(
      'button',
      'nb-btn nb-btn--green nb-manip-check-btn',
      'Check Baskets!'
    ) as HTMLButtonElement;
    checkBtn.type = 'button';
    checkBtn.addEventListener('click', () => {
      if (this.lastHud?.puzzleSolved) return;
      const dealt = basketCounts.reduce((acc, v) => acc + v, 0);
      const remaining = totalPool - dealt;
      const first = basketCounts[0];
      const allEqual = first > 0 && basketCounts.every((c) => c === first);
      if (remaining === 0 && allEqual) {
        this.handlers.onExploreAnswerPuzzle?.(first);
      } else {
        const wrongSubmit = first !== puzzle.correctChoice ? first : 0;
        this.handlers.onExploreAnswerPuzzle?.(wrongSubmit);
      }
    });

    this.manipulativeControls.push(dealBtn, resetBtn, checkBtn);

    const toolbar = el('div', 'nb-manip-toolbar');
    toolbar.append(dealBtn, resetBtn, checkBtn);

    wrap.append(poolHead, basketsRow, toolbar);
    syncShareUi();
    this.puzzleVisualStageEl.appendChild(wrap);
  }

  private renderArrayReshapeManipulative(
    visual: ExploreVisualModel,
    puzzle: ExplorePuzzle
  ): void {
    const total = Math.max(
      1,
      Math.min(
        20,
        Math.round(
          visual.totalNum ??
            ((visual.rows ?? 3) * (visual.cols ?? 4))
        )
      )
    );
    let activeRows = Math.max(1, Math.min(10, Math.round(visual.rows ?? visual.leftNum ?? 3)));
    let activeCols = Math.max(
      1,
      Math.min(
        10,
        Math.round(visual.cols ?? visual.rightNum ?? Math.max(1, Math.round(total / activeRows)))
      )
    );
    if (activeRows * activeCols !== total) {
      activeRows = Math.max(1, Math.floor(Math.sqrt(total)));
      while (total % activeRows !== 0 && activeRows > 1) activeRows -= 1;
      activeCols = Math.max(1, Math.round(total / activeRows));
    }

    const promptLower = puzzle.prompt.toLowerCase();
    const askColFactor =
      puzzle.correctChoice !== total &&
      puzzle.correctChoice === activeCols &&
      (promptLower.includes('× ?') ||
        promptLower.includes('× ___') ||
        promptLower.includes('column') ||
        promptLower.includes('across') ||
        promptLower.includes('each row') ||
        promptLower.includes('per row'));
    const askRowFactor =
      puzzle.correctChoice !== total &&
      puzzle.correctChoice === activeRows &&
      !askColFactor &&
      (promptLower.includes('? ×') ||
        promptLower.includes('___ ×') ||
        promptLower.includes('how many rows'));
    const isMissingFactor =
      askColFactor ||
      askRowFactor ||
      (puzzle.correctChoice !== total &&
        (puzzle.correctChoice === activeCols || puzzle.correctChoice === activeRows));

    const layouts = getFactorLayoutsForNumber(total, activeCols, activeRows);

    const wrap = el('div', 'nb-vis-array-wrap nb-manip-array-wrap');
    const dimsBtn = el('button', 'nb-vis-array-dims is-clickable') as HTMLButtonElement;
    dimsBtn.type = 'button';
    dimsBtn.addEventListener('click', () => {
      if (puzzle.correctChoice !== total) {
        this.handlers.onExploreSpeakNumber?.(total);
      } else {
        this.handlers.onExploreSpeakNumber?.(activeRows);
      }
    });

    const grid = el('div', 'nb-vis-array-grid is-glow-array');
    const factorsRow = el('div', 'nb-manip-factors-row');
    const factorBtns: Array<{ cols: number; rows: number; btn: HTMLButtonElement }> = [];

    const renderGrid = (): void => {
      if (askRowFactor) {
        dimsBtn.textContent = `? rows × ${activeCols} columns = ${total}`;
      } else if (isMissingFactor) {
        dimsBtn.textContent = `${activeRows} rows × ? columns = ${total}`;
      } else {
        dimsBtn.textContent = `${activeRows} rows × ${activeCols} across = ?`;
      }
      grid.replaceChildren();
      grid.style.gridTemplateColumns = `repeat(${activeCols}, 1fr)`;
      const compact = activeRows > 6 || activeCols >= 8;
      grid.classList.toggle('is-compact', compact);
      grid.style.gap = compact ? '3px' : '';

      for (let r = 0; r < activeRows; r += 1) {
        for (let c = 0; c < activeCols; c += 1) {
          const cellIdx = r * activeCols + c;
          const cell = el('button', 'nb-vis-array-cell is-clickable') as HTMLButtonElement;
          cell.type = 'button';
          cell.dataset.countStep = String(cellIdx + 1);
          cell.setAttribute('aria-label', `Array block ${cellIdx + 1}`);
          if (compact) {
            cell.style.width = '18px';
            cell.style.height = '18px';
          }
          const fill = getBlockFillColor(clampNbId(total), cellIdx);
          cell.style.backgroundColor = fill;
          if (fill.toLowerCase() === '#ffffff') {
            cell.style.borderColor = '#E53935';
          }
          cell.addEventListener('click', () => {
            this.handlers.onExploreSpeakNumber?.(cellIdx + 1);
          });
          grid.appendChild(cell);
        }
      }

      for (const item of factorBtns) {
        const active = item.cols === activeCols && item.rows === activeRows;
        item.btn.classList.toggle('is-active', active);
        item.btn.setAttribute('aria-pressed', String(active));
      }

      if (
        this.lastHud?.activePuzzle &&
        this.lastHud.countAlongActive &&
        !this.lastHud.puzzleSolved
      ) {
        this.syncCountAlongVisualHighlights(
          this.lastHud.activePuzzle,
          true,
          Math.max(0, Math.round(this.lastHud.countAlongStep ?? 0)),
          Math.max(0, Math.round(this.lastHud.countAlongTotal ?? 0))
        );
      }
    };

    if (!isMissingFactor) {
      for (const layout of layouts) {
        const fBtn = el(
          'button',
          'nb-btn nb-btn--white nb-manip-factor-btn',
          `${layout.cols}×${layout.rows}`
        ) as HTMLButtonElement;
        fBtn.type = 'button';
        fBtn.setAttribute('aria-label', `Reshape to ${layout.cols} by ${layout.rows}`);
        fBtn.addEventListener('click', () => {
          activeCols = layout.cols;
          activeRows = layout.rows;
          renderGrid();
          this.handlers.onExploreReshapeLayout?.(layout.cols, layout.rows);
        });
        factorBtns.push({ cols: layout.cols, rows: layout.rows, btn: fBtn });
        factorsRow.appendChild(fBtn);
      }
    } else {
      factorsRow.hidden = true;
    }

    renderGrid();
    wrap.append(dimsBtn, grid, factorsRow);
    this.puzzleVisualStageEl.appendChild(wrap);
  }

  private updateMorphModal(hud: ExploreHudState): void {
    const open = Boolean(hud.morphPadOpen);
    if (this.morphOpen !== open) {
      this.morphOpen = open;
      this.morphBackdrop.classList.toggle('is-open', open);
      this.syncModalRegistration('explore-morph', open);
      this.setMorphMinimized(false);
      this.lastMorphKey = '';
      if (open) {
        this.clearTouchHold();
      }
    }
    if (!open) return;

    const layouts = hud.availableLayouts ?? [];
    const morphKey = `${hud.playerNumberId}|${hud.activeLayoutCols ?? ''}|${hud.activeLayoutRows ?? ''}|${layouts.map((l) => `${l.cols}x${l.rows}`).join(',')}`;
    if (morphKey === this.lastMorphKey) {
      return;
    }
    this.lastMorphKey = morphKey;

    this.morphCurrentBadgeEl.textContent = String(hud.playerNumberId);
    applyNbBadgeStyle(this.morphCurrentBadgeEl, hud.playerNumberId);

    for (const [id, tile] of this.morphTileButtons.entries()) {
      tile.classList.toggle('is-active', id === hud.playerNumberId);
    }

    if (layouts.length > 1) {
      this.morphLayoutsSectionEl.hidden = false;
      this.morphLayoutsRowEl.replaceChildren();
      for (const layout of layouts) {
        const isCurrent =
          layout.cols === hud.activeLayoutCols &&
          layout.rows === hud.activeLayoutRows;
        const btn = el(
          'button',
          `nb-btn nb-btn--white nb-explore-morph-layout-btn ${isCurrent ? 'is-active' : ''}`,
          `${layout.cols}×${layout.rows}`
        ) as HTMLButtonElement;
        btn.type = 'button';
        btn.setAttribute('aria-pressed', String(isCurrent));
        btn.addEventListener('click', () => {
          this.handlers.onExploreReshapeLayout?.(layout.cols, layout.rows);
        });
        this.morphLayoutsRowEl.appendChild(btn);
      }
    } else {
      this.morphLayoutsSectionEl.hidden = true;
    }
  }

  private syncMinimapCanvasResolution(): void {
    const size = this.isCompactViewport ? 88 : 124;
    const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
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

      if (!this.minimapStaticCanvas) {
        this.minimapStaticCanvas = document.createElement('canvas');
      }
      this.minimapStaticCanvas.width = targetW;
      this.minimapStaticCanvas.height = targetW;
      const staticCtx = this.minimapStaticCanvas.getContext('2d');
      this.minimapStaticCtx = staticCtx;
      if (staticCtx) {
        staticCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      this.minimapStaticKey = '';
    }
  }

  private buildStaticMinimapKey(
    hud: ExploreHudState,
    size: number,
    extent: number
  ): string {
    const realms = (hud.unlockedRealmIds ?? []).join(',');
    const solvedCount = hud.completedShrineIds?.length ?? 0;
    let markerSig = '';
    for (let i = 0; i < hud.markers.length; i += 1) {
      const m = hud.markers[i];
      if (m.kind === 'player' || m.kind === 'kart') continue;
      markerSig += `${m.id}:${m.completed ? 1 : 0}:${m.unlocked ? 1 : 0};`;
    }
    return `${size}|${extent}|${realms}|${solvedCount}|${markerSig}`;
  }

  private renderStaticMinimapLayer(
    hud: ExploreHudState,
    size: number,
    extent: number
  ): void {
    if (!this.minimapStaticCanvas) {
      this.minimapStaticCanvas = document.createElement('canvas');
      const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
      this.minimapStaticCanvas.width = Math.round(size * dpr);
      this.minimapStaticCanvas.height = Math.round(size * dpr);
      this.minimapStaticCtx = this.minimapStaticCanvas.getContext('2d');
      this.minimapStaticCtx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    const ctx = this.minimapStaticCtx;
    if (!ctx) return;

    const half = size * 0.5;
    ctx.clearRect(0, 0, size, size);

    const unlockedSet = new Set(hud.unlockedRealmIds ?? []);
    const solvedSet = new Set(hud.completedShrineIds ?? []);
    const span = extent * 2;
    const pad = size * 0.08;
    const scale = (size - pad * 2) / span;

    const proj = (x: number, z: number): { cx: number; cy: number } => ({
      cx: half + x * scale,
      cy: half + z * scale,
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

    // 1b. Satellite Realm Causeway Bridges & Islands
    const center = proj(0, 0);
    for (const realm of EXPLORE_REALMS) {
      const unlocked = unlockedSet.has(realm.id);
      const sinA = Math.sin(realm.angleRad);
      const cosA = Math.cos(realm.angleRad);
      if (unlocked) {
        const bStart = proj(sinA * realm.bridgeStartR, cosA * realm.bridgeStartR);
        const bEnd = proj(sinA * realm.bridgeEndR, cosA * realm.bridgeEndR);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(bStart.cx, bStart.cy);
        ctx.lineTo(bEnd.cx, bEnd.cy);
        ctx.stroke();
        ctx.strokeStyle =
          realm.accentHex.toLowerCase() === '#ffffff' ? '#ffd54f' : realm.accentHex;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(bStart.cx, bStart.cy);
        ctx.lineTo(bEnd.cx, bEnd.cy);
        ctx.stroke();

        const rc = proj(realm.centerX, realm.centerZ);
        const satR = Math.max(8, realm.islandRadius * scale);
        ctx.fillStyle = realm.groundHex;
        ctx.strokeStyle = '#ffe082';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(rc.cx, rc.cy, satR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (unlockedSet.size === 0) {
        const s0 = proj(sinA * 86, cosA * 86);
        const s1 = proj(sinA * 95, cosA * 95);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(s0.cx, s0.cy);
        ctx.lineTo(s1.cx, s1.cy);
        ctx.stroke();
      }
    }

    // 2. Hub Island silhouette
    const islandR = Math.min(half - 8, 100 * scale);
    ctx.fillStyle = '#388e3c';
    ctx.strokeStyle = '#ffe082';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(center.cx, center.cy, islandR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(102, 187, 106, 0.55)';
    ctx.beginPath();
    ctx.arc(center.cx, center.cy, islandR * 0.78, 0, Math.PI * 2);
    ctx.fill();

    // 3. Ring road + cross plaza avenues
    const ringR = islandR * 0.62;
    ctx.strokeStyle = 'rgba(232, 240, 254, 0.55)';
    ctx.lineWidth = size >= 110 && unlockedSet.size === 0 ? 4.5 : 2.8;
    ctx.beginPath();
    ctx.arc(center.cx, center.cy, ringR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = size >= 110 && unlockedSet.size === 0 ? 2.5 : 1.6;
    ctx.beginPath();
    ctx.moveTo(center.cx - ringR, center.cy);
    ctx.lineTo(center.cx + ringR, center.cy);
    ctx.moveTo(center.cx, center.cy - ringR);
    ctx.lineTo(center.cx, center.cy + ringR);
    ctx.stroke();

    // Center Fountain Plaza landmark
    ctx.fillStyle = '#29B6F6';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(center.cx, center.cy, unlockedSet.size > 0 ? 3.2 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 4. Static world markers (cached on offscreen layer)
    const dotScale = unlockedSet.size > 0 ? 0.78 : 1.0;
    const order: Record<ExploreMinimapMarker['kind'], number> = {
      blob: 1,
      realm: 2,
      fountain: 3,
      chest: 4,
      'realm-chest': 4,
      pad: 5,
      shrine: 6,
      morph: 7,
      npc: 8,
      'realm-host': 8,
      kart: 9,
      player: 10,
    };
    const sorted = hud.markers
      .filter((m) => m.kind !== 'player' && m.kind !== 'kart')
      .slice()
      .sort((a, b) => order[a.kind] - order[b.kind]);

    for (const m of sorted) {
      const { cx, cy } = proj(m.x, m.z);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(dotScale, dotScale);
      if (m.kind === 'blob') {
        if (!m.completed) {
          ctx.fillStyle = '#FF9800';
          ctx.beginPath();
          ctx.arc(0, 0, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (m.kind === 'realm') {
        if (m.unlocked && m.completed) {
          ctx.fillStyle = '#10B981';
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      } else if (m.kind === 'shrine') {
        const done = solvedSet.has(m.id) || Boolean(m.completed);
        ctx.fillStyle = done ? '#10B981' : '#FFD54F';
        ctx.strokeStyle = done ? '#ffffff' : '#1b2a4a';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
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
      } else if (m.kind === 'pad') {
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = m.completed ? '#00E5FF' : '#FFCA28';
        ctx.strokeStyle = m.completed ? '#ffffff' : '#1b2a4a';
        ctx.lineWidth = 1.5;
        ctx.fillRect(-3.8, -3.8, 7.6, 7.6);
        ctx.strokeRect(-3.8, -3.8, 7.6, 7.6);
      } else if (m.kind === 'chest' || m.kind === 'realm-chest') {
        ctx.fillStyle = m.completed ? 'rgba(200, 210, 224, 0.55)' : '#FFB300';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.fillRect(-3, -2.5, 6, 5);
        ctx.strokeRect(-3, -2.5, 6, 5);
      } else if (m.kind === 'npc' || m.kind === 'realm-host') {
        const done = Boolean(m.completed);
        ctx.fillStyle = done ? '#66BB6A' : m.kind === 'realm-host' ? '#FFCA28' : '#FFD54F';
        ctx.strokeStyle = done ? '#ffffff' : '#1b2a4a';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, size >= 110 ? 4.8 : 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.restore();
  }

  private drawIslandMinimap(hud: ExploreHudState): void {
    const ctx = this.minimapCtx;
    if (!ctx) return;

    const size = this.minimapSizePx;
    const half = size * 0.5;
    const hasUnlockedRealms = (hud.unlockedRealmIds?.length ?? 0) > 0;
    const baseExtent = hasUnlockedRealms ? 236 : 115;
    const maxCoord = Math.max(Math.abs(hud.worldX) + 26, Math.abs(hud.worldZ) + 26);
    // Bucket beyond baseExtent in 24m steps so static cache stays warm during normal exploration
    const extent =
      maxCoord <= baseExtent
        ? baseExtent
        : Math.ceil(maxCoord / 24) * 24;

    const staticKey = this.buildStaticMinimapKey(hud, size, extent);
    if (staticKey !== this.minimapStaticKey || !this.minimapStaticCanvas) {
      this.minimapStaticKey = staticKey;
      this.renderStaticMinimapLayer(hud, size, extent);
    }

    ctx.clearRect(0, 0, size, size);
    if (this.minimapStaticCanvas) {
      ctx.drawImage(this.minimapStaticCanvas, 0, 0, size, size);
    }

    const span = extent * 2;
    const pad = size * 0.08;
    const scale = (size - pad * 2) / span;
    const dotScale = hasUnlockedRealms ? 0.78 : 1.0;

    const proj = (x: number, z: number): { cx: number; cy: number } => ({
      cx: half + x * scale,
      cy: half + z * scale,
    });

    // Dynamic Layer: Parked Kart
    const kartMarker = hud.markers.find((m) => m.kind === 'kart');
    if (kartMarker || hud.onFoot) {
      const kx = kartMarker ? kartMarker.x : hud.kartParkedX;
      const kz = kartMarker ? kartMarker.z : hud.kartParkedZ;
      const kc = proj(kx, kz);
      ctx.save();
      ctx.translate(kc.cx, kc.cy);
      ctx.scale(dotScale, dotScale);
      ctx.fillStyle = '#29B6F6';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.fillRect(-4.5, -3, 9, 6);
      ctx.strokeRect(-4.5, -3, 9, 6);
      ctx.restore();
    }

    // Dynamic Layer: 2P Co-Op Helper Dot
    if (
      hud.coopP2Active &&
      typeof hud.p2WorldX === 'number' &&
      typeof hud.p2WorldZ === 'number'
    ) {
      const p2Coord = proj(hud.p2WorldX, hud.p2WorldZ);
      const p2Spec = hud.p2NumberId ? getNbSpecSafe(hud.p2NumberId) : null;
      ctx.save();
      ctx.translate(p2Coord.cx, p2Coord.cy);
      ctx.fillStyle = 'rgba(41, 182, 246, 0.35)';
      ctx.beginPath();
      ctx.arc(0, 0, size >= 110 ? 7.5 : 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle =
        p2Spec && p2Spec.primaryColor.toLowerCase() !== '#ffffff'
          ? p2Spec.primaryColor
          : '#29B6F6';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, size >= 110 ? 4.4 : 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Dynamic Layer: Directional Player Arrow on top
    const playerCoord = proj(hud.worldX, hud.worldZ);
    ctx.save();
    ctx.translate(playerCoord.cx, playerCoord.cy);
    ctx.rotate(Math.PI - hud.headingRad);

    ctx.fillStyle = 'rgba(255, 213, 79, 0.45)';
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
  }

  private updateWorldMapModal(hud: ExploreHudState): void {
    const unlockedCount = (hud.unlockedRealmIds ?? []).length;
    const shrinesSolved = hud.shrinesSolved ?? 0;
    const shrinesTotal = hud.shrinesTotal ?? 24;
    this.worldMapSubtitleEl.textContent = `${unlockedCount}/8 Realms Unlocked • ${shrinesSolved}/${shrinesTotal} Shrines Solved`;

    const points = hud.teleportPoints ?? [];
    this.worldMapPointsCache = points;
    const listSig = points
      .map(
        (p) =>
          `${p.id}:${p.unlocked ? 1 : 0}:${p.completed ? 1 : 0}:${p.completedCount ?? ''}`
      )
      .join('|');

    if (listSig !== this.lastWorldMapListSig) {
      this.lastWorldMapListSig = listSig;
      this.rebuildWorldMapDirectory(points);
    }

    if (!this.selectedTeleportId || !points.some((p) => p.id === this.selectedTeleportId)) {
      const firstUnlockedRealm = points.find((p) => p.kind === 'realm' && p.unlocked);
      this.selectedTeleportId = firstUnlockedRealm?.id ?? points[0]?.id ?? null;
    }

    const itemBtns = this.worldMapListEl.querySelectorAll<HTMLElement>('[data-teleport-id]');
    itemBtns.forEach((btn) => {
      btn.classList.toggle('is-selected', btn.dataset.teleportId === this.selectedTeleportId);
    });

    this.syncWorldMapSelectionUi(points);
    this.drawWorldMapCanvas(hud, points);
  }

  private rebuildWorldMapDirectory(points: ExploreTeleportPoint[]): void {
    this.worldMapListEl.replaceChildren();

    const makePillStyle = (pill: HTMLElement, numId?: NumberblockId, accent?: string): void => {
      if (numId) {
        applyNbBadgeStyle(pill, numId);
      } else {
        const bg = accent ?? '#29B6F6';
        pill.style.background = bg;
        pill.style.color = getReadableText(bg);
        pill.style.borderColor = '#ffffff';
      }
    };

    const hubHeader = el('div', 'nb-worldmap-sec-title', 'Hub Island & Friends');
    const hubGrid = el('div', 'nb-worldmap-grid');
    const hubPoints = points.filter((p) => p.kind === 'hub' || p.kind === 'npc');
    for (const pt of hubPoints) {
      const btn = el('button', 'nb-worldmap-item') as HTMLButtonElement;
      btn.type = 'button';
      btn.dataset.teleportId = pt.id;
      const pill = el(
        'span',
        'nb-worldmap-num-pill',
        pt.numberId ? String(pt.numberId) : pt.kind === 'hub' ? '★' : '?'
      );
      makePillStyle(pill, pt.numberId, pt.accentHex);
      const meta = el('span', 'nb-worldmap-item-meta');
      meta.append(
        el('span', 'nb-worldmap-item-label', pt.label),
        el('span', 'nb-worldmap-item-sub', pt.completed ? '✓ Helped!' : pt.subtitle)
      );
      btn.append(pill, meta);
      hubGrid.appendChild(btn);
    }

    const realmsHeader = el('div', 'nb-worldmap-sec-title', 'Numberblock Archipelago (8 Realms)');
    this.worldMapListEl.append(hubHeader, hubGrid, realmsHeader);

    for (const realm of EXPLORE_REALMS) {
      const realmPt = points.find((p) => p.id === realm.id);
      if (!realmPt) continue;
      const stack = el('div', 'nb-worldmap-realm-stack');
      const rBtn = el(
        'button',
        `nb-worldmap-item${realmPt.unlocked ? '' : ' is-locked'}`
      ) as HTMLButtonElement;
      rBtn.type = 'button';
      rBtn.dataset.teleportId = realmPt.id;
      const rPill = el('span', 'nb-worldmap-num-pill', String(realm.numberId));
      makePillStyle(rPill, realm.numberId, realm.accentHex);
      const statusText = realmPt.unlocked
        ? `${realmPt.completedCount ?? 0}/${realmPt.totalCount ?? 3} ★ Shrines • Tap to Warp`
        : `🔒 Help #${realm.numberId} on Hub first`;
      const meta = el('span', 'nb-worldmap-item-meta');
      meta.append(
        el('span', 'nb-worldmap-item-label', realmPt.label),
        el('span', 'nb-worldmap-item-sub', statusText)
      );
      rBtn.append(rPill, meta);
      stack.appendChild(rBtn);

      if (realmPt.unlocked) {
        const shrineRow = el('div', 'nb-worldmap-shrine-row');
        const shrines = points.filter((p) => p.kind === 'shrine' && p.realmId === realm.id);
        for (const sh of shrines) {
          const sBtn = el(
            'button',
            `nb-worldmap-shrine-btn${sh.completed ? ' is-done' : ''}`
          ) as HTMLButtonElement;
          sBtn.type = 'button';
          sBtn.dataset.teleportId = sh.id;
          if (sh.completed) {
            sBtn.style.flexDirection = 'column';
            sBtn.style.gap = '2px';
            const titleLine = el('span', undefined, `✓ ${sh.label.replace(' Shrine', '')}`);
            const subLine = el('span', 'nb-worldmap-shrine-sub', '✓ Solved • New Q');
            sBtn.append(titleLine, subLine);
            sBtn.title = `${sh.label} (${sh.subtitle}) — ✓ Solved • Tap for New Q`;
          } else {
            sBtn.textContent = `★ ${sh.label.replace(' Shrine', '')}`;
            sBtn.title = `${sh.label} (${sh.subtitle})`;
          }
          shrineRow.appendChild(sBtn);
        }
        stack.appendChild(shrineRow);

        const extras = points.filter(
          (p) =>
            p.realmId === realm.id &&
            (p.kind === 'realm-host' || p.kind === 'realm-chest' || p.kind === 'pad')
        );
        if (extras.length > 0) {
          const extraRow = el('div', 'nb-worldmap-shrine-row');
          for (const ex of extras) {
            const eBtn = el(
              'button',
              `nb-worldmap-shrine-btn${ex.completed ? ' is-done' : ''}`
            ) as HTMLButtonElement;
            eBtn.type = 'button';
            eBtn.dataset.teleportId = ex.id;
            const icon = ex.completed
              ? '✓'
              : ex.kind === 'realm-chest'
                ? '🎁'
                : ex.kind === 'pad'
                  ? '◆'
                  : '💬';
            eBtn.textContent = `${icon} ${ex.label}`;
            eBtn.title = `${ex.label} (${ex.subtitle})`;
            extraRow.appendChild(eBtn);
          }
          stack.appendChild(extraRow);
        }
      }

      this.worldMapListEl.appendChild(stack);
    }
  }

  private syncWorldMapSelectionUi(points: ExploreTeleportPoint[]): void {
    const pt = points.find((p) => p.id === this.selectedTeleportId) ?? null;
    if (!pt) {
      this.worldMapDetailTitleEl.textContent = 'Select a Destination';
      this.worldMapDetailSubEl.textContent = 'Tap any island, friend, or shrine to view or teleport!';
      this.worldMapActionBtn.disabled = true;
      this.worldMapActionBtn.className = 'nb-btn nb-btn--green nb-worldmap-go-btn';
      this.worldMapActionBtn.textContent = 'Select Point';
      this.worldMapActionBtn.dataset.teleportTarget = '';
      return;
    }

    if (pt.unlocked) {
      this.worldMapDetailTitleEl.textContent = pt.label;
      this.worldMapDetailSubEl.textContent =
        pt.kind === 'shrine' && pt.completed
          ? `${pt.subtitle} • ✓ Solved • Tap for New Q`
          : pt.subtitle;
      this.worldMapActionBtn.disabled = false;
      this.worldMapActionBtn.className = 'nb-btn nb-btn--green nb-worldmap-go-btn';
      this.worldMapActionBtn.textContent =
        pt.kind === 'shrine' && pt.completed ? 'Warp for New Q!' : 'Teleport Here!';
      this.worldMapActionBtn.dataset.teleportTarget = pt.id;
    } else {
      this.worldMapDetailTitleEl.textContent = `🔒 ${pt.label}`;
      this.worldMapDetailSubEl.textContent =
        pt.lockedHint ?? 'Help that Numberblock on Hub Island first!';
      this.worldMapActionBtn.disabled = !pt.unlockNpcTeleportId;
      this.worldMapActionBtn.className = 'nb-btn nb-btn--sun nb-worldmap-go-btn';
      this.worldMapActionBtn.textContent = pt.numberId
        ? `Go Help #${pt.numberId} on Hub`
        : 'Go to Hub Island';
      this.worldMapActionBtn.dataset.teleportTarget = pt.unlockNpcTeleportId ?? 'hub-welcome';
    }
  }

  private drawWorldMapCanvas(
    hud: ExploreHudState,
    points: ExploreTeleportPoint[]
  ): void {
    const canvas = this.worldMapCanvas;
    const size = 600;
    const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
    const targetPx = Math.round(size * dpr);
    if (canvas.width !== targetPx || canvas.height !== targetPx) {
      canvas.width = targetPx;
      canvas.height = targetPx;
      this.worldMapCtx = canvas.getContext('2d');
    }
    const ctx = this.worldMapCtx ?? canvas.getContext('2d');
    if (!ctx) return;
    this.worldMapCtx = ctx;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const half = size * 0.5;
    const worldSpan = 476;
    const pad = 20;
    const scale = (size - pad * 2) / worldSpan;
    const proj = (x: number, z: number): { cx: number; cy: number } => ({
      cx: half + x * scale,
      cy: half + z * scale,
    });

    this.worldMapHitTargets = [];
    const unlockedSet = new Set(hud.unlockedRealmIds ?? []);
    const solvedSet = new Set(hud.completedShrineIds ?? []);

    // 1. Ocean Radial Backdrop & Compass Ring
    const grad = ctx.createRadialGradient(half, half, 30, half, half, half);
    grad.addColorStop(0, '#1e6499');
    grad.addColorStop(0.6, '#13406d');
    grad.addColorStop(1, '#0b2140');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(186, 230, 253, 0.2)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(half, half, 178 * scale, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.font = '800 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', half, 12);
    ctx.fillText('S', half, size - 12);
    ctx.fillText('W', 12, half);
    ctx.fillText('E', size - 12, half);

    // 2. Causeway Bridges (Locked Dashed vs Unlocked Glowing)
    for (const realm of EXPLORE_REALMS) {
      const unlocked = unlockedSet.has(realm.id);
      const sinA = Math.sin(realm.angleRad);
      const cosA = Math.cos(realm.angleRad);
      const sPt = proj(sinA * realm.bridgeStartR, cosA * realm.bridgeStartR);
      const ePt = proj(sinA * realm.bridgeEndR, cosA * realm.bridgeEndR);
      if (unlocked) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 11;
        ctx.beginPath();
        ctx.moveTo(sPt.cx, sPt.cy);
        ctx.lineTo(ePt.cx, ePt.cy);
        ctx.stroke();

        ctx.strokeStyle =
          realm.accentHex.toLowerCase() === '#ffffff' ? '#ffd54f' : realm.accentHex;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(sPt.cx, sPt.cy);
        ctx.lineTo(ePt.cx, ePt.cy);
        ctx.stroke();
      } else {
        ctx.save();
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(sPt.cx, sPt.cy);
        ctx.lineTo(ePt.cx, ePt.cy);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 3. Hub Island + Ring Road + Fountain
    const center = proj(0, 0);
    const hubR = 96 * scale;
    ctx.fillStyle = '#FDE68A';
    ctx.beginPath();
    ctx.arc(center.cx, center.cy, hubR + 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#4ADE80';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(center.cx, center.cy, hubR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(241, 245, 249, 0.72)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(center.cx, center.cy, 54 * scale, 0, Math.PI * 2);
    ctx.stroke();

    // 4. Satellite Realm Islands
    for (const realm of EXPLORE_REALMS) {
      const unlocked = unlockedSet.has(realm.id);
      const rc = proj(realm.centerX, realm.centerZ);
      const satR = realm.islandRadius * scale;
      const isSelected = this.selectedTeleportId === realm.id;

      ctx.save();
      if (unlocked) {
        ctx.fillStyle = '#FDE68A';
        ctx.beginPath();
        ctx.arc(rc.cx, rc.cy, satR + 3, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = realm.groundHex;
        ctx.strokeStyle = isSelected ? '#F59E0B' : '#ffffff';
        ctx.lineWidth = isSelected ? 4 : 2.2;
        ctx.beginPath();
        ctx.arc(rc.cx, rc.cy, satR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(30, 58, 95, 0.76)';
        ctx.strokeStyle = isSelected ? '#F59E0B' : 'rgba(148, 163, 184, 0.65)';
        ctx.lineWidth = isSelected ? 3.5 : 2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(rc.cx, rc.cy, satR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Realm Number Pill
      const spec = getNbSpecSafe(realm.numberId);
      ctx.fillStyle = unlocked ? spec.primaryColor : '#334155';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(rc.cx, rc.cy, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = unlocked ? getReadableText(spec.primaryColor) : '#cbd5e1';
      ctx.font = '800 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(unlocked ? String(realm.numberId) : `🔒${realm.numberId}`, rc.cx, rc.cy + 0.5);

      // Realm Name Ribbon below island
      ctx.fillStyle = unlocked ? 'rgba(15, 23, 42, 0.85)' : 'rgba(15, 23, 42, 0.65)';
      ctx.font = '700 10px sans-serif';
      const labelTxt = realm.name;
      const textW = ctx.measureText(labelTxt).width + 10;
      const ly = rc.cy + satR + 11;
      ctx.fillRect(rc.cx - textW * 0.5, ly - 8, textW, 16);
      ctx.fillStyle = unlocked ? '#ffffff' : '#94a3b8';
      ctx.fillText(labelTxt, rc.cx, ly);
      ctx.restore();

      this.worldMapHitTargets.push({
        id: realm.id,
        x: rc.cx,
        y: rc.cy,
        r: satR * 0.75,
      });
    }

    // 5. Shrines, Hosts, Chests, Pads & Hub Landmarks/NPCs
    for (const pt of points) {
      if (pt.kind === 'realm') continue;
      if (
        (pt.kind === 'shrine' ||
          pt.kind === 'realm-host' ||
          pt.kind === 'realm-chest' ||
          pt.kind === 'pad') &&
        !pt.unlocked
      ) {
        continue;
      }
      const p = proj(pt.x, pt.z);
      const isSelected = this.selectedTeleportId === pt.id;
      const r =
        pt.kind === 'shrine'
          ? 8.5
          : pt.kind === 'npc' || pt.kind === 'realm-host'
            ? 10.5
            : 8;

      ctx.save();
      if (isSelected) {
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.cx, p.cy, r + 4, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (pt.kind === 'shrine') {
        const done = solvedSet.has(pt.id) || Boolean(pt.completed);
        ctx.fillStyle = done ? '#10B981' : '#FFD54F';
        ctx.strokeStyle = done ? '#ffffff' : '#1b2a4a';
        ctx.lineWidth = done ? 2 : 1.6;
        ctx.beginPath();
        ctx.arc(p.cx, p.cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = done ? '#ffffff' : '#0f172a';
        ctx.font = '800 9px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(done ? '✓' : '★', p.cx, p.cy + 0.5);
      } else if ((pt.kind === 'npc' || pt.kind === 'realm-host') && pt.numberId) {
        const spec = getNbSpecSafe(pt.numberId);
        ctx.fillStyle = spec.primaryColor;
        ctx.strokeStyle = pt.completed ? '#10B981' : '#ffffff';
        ctx.lineWidth = pt.completed ? 2.8 : 2;
        ctx.beginPath();
        ctx.arc(p.cx, p.cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = getReadableText(spec.primaryColor);
        ctx.font = '800 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(pt.numberId), p.cx, p.cy + 0.5);
      } else if (pt.kind === 'realm-chest') {
        ctx.fillStyle = pt.completed ? '#94a3b8' : '#FFB300';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.fillRect(p.cx - 6, p.cy - 5, 12, 10);
        ctx.strokeRect(p.cx - 6, p.cy - 5, 12, 10);
      } else if (pt.kind === 'pad') {
        ctx.save();
        ctx.translate(p.cx, p.cy);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = pt.completed ? '#00E5FF' : '#FFCA28';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.fillRect(-5.5, -5.5, 11, 11);
        ctx.strokeRect(-5.5, -5.5, 11, 11);
        ctx.restore();
      } else {
        ctx.fillStyle = pt.accentHex ?? '#29B6F6';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.cx, p.cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();

      this.worldMapHitTargets.push({ id: pt.id, x: p.cx, y: p.cy, r: r + 4 });
    }

    // 6. Parked Kart Marker
    if (hud.onFoot) {
      const kp = proj(hud.kartParkedX, hud.kartParkedZ);
      ctx.fillStyle = '#29B6F6';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.fillRect(kp.cx - 6, kp.cy - 4, 12, 8);
      ctx.strokeRect(kp.cx - 6, kp.cy - 4, 12, 8);
    }

    // 6b. 2P Co-Op Helper Marker on World Map
    if (
      hud.coopP2Active &&
      typeof hud.p2WorldX === 'number' &&
      typeof hud.p2WorldZ === 'number'
    ) {
      const p2p = proj(hud.p2WorldX, hud.p2WorldZ);
      const p2Spec = hud.p2NumberId ? getNbSpecSafe(hud.p2NumberId) : null;
      ctx.save();
      ctx.translate(p2p.cx, p2p.cy);
      ctx.fillStyle = 'rgba(41, 182, 246, 0.34)';
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle =
        p2Spec && p2Spec.primaryColor.toLowerCase() !== '#ffffff'
          ? p2Spec.primaryColor
          : '#29B6F6';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-12, -21, 24, 12);
      ctx.fillStyle = '#81d4fa';
      ctx.font = '800 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('P2', 0, -15);
      ctx.restore();
    }

    // 7. Live Player Arrow + "YOU" Tag
    const pp = proj(hud.worldX, hud.worldZ);
    const pulse = 15 + Math.sin(performance.now() * 0.006) * 3;
    ctx.save();
    ctx.translate(pp.cx, pp.cy);

    ctx.fillStyle = 'rgba(255, 213, 79, 0.36)';
    ctx.beginPath();
    ctx.arc(0, 0, pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.rotate(Math.PI - hud.headingRad);
    const pSpec = getNbSpecSafe(hud.playerNumberId);
    ctx.fillStyle =
      pSpec.primaryColor.toLowerCase() === '#ffffff' ? '#E53935' : pSpec.primaryColor;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(8.5, 8);
    ctx.lineTo(0, 4);
    ctx.lineTo(-8.5, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-16, -24, 32, 13);
    ctx.strokeStyle = '#ffd54f';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(-16, -24, 32, 13);
    ctx.fillStyle = '#ffd54f';
    ctx.font = '800 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('YOU', 0, -17.5);
    ctx.restore();

    ctx.restore();
  }

  private hitTestWorldMapPoint(clientX: number, clientY: number): string | null {
    const rect = this.worldMapCanvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = ((clientX - rect.left) / rect.width) * 600;
    const y = ((clientY - rect.top) / rect.height) * 600;
    let bestId: string | null = null;
    let bestDist = Infinity;
    for (let i = this.worldMapHitTargets.length - 1; i >= 0; i--) {
      const ht = this.worldMapHitTargets[i];
      const d = Math.hypot(x - ht.x, y - ht.y);
      if (d <= ht.r + 7 && d < bestDist) {
        bestDist = d;
        bestId = ht.id;
      }
    }
    return bestId;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clearTouchHold();
    this.syncModalRegistration('explore-worldmap', false);
    this.syncModalRegistration('explore-puzzle', false);
    this.syncModalRegistration('explore-morph', false);
    this.syncModalRegistration('explore-pause', false);
    this.unregisterRouterKeyHandler?.();
    this.unregisterRouterKeyHandler = null;
    this.inputRouter = null;
    if (this.legacyWindowKeyHandler && typeof window !== 'undefined') {
      window.removeEventListener('keydown', this.legacyWindowKeyHandler);
      this.legacyWindowKeyHandler = null;
    }
    for (const off of this.cleanups) {
      off();
    }
    this.cleanups.length = 0;
    this.eduToggleButtons.clear();
    this.puzzleEduButtons.clear();
    this.morphTileButtons.clear();
    this.puzzleChoiceBtns = [];
    this.manipulativeControls = [];
    this.wrongChoicesForPuzzle.clear();
    this.worldMapHitTargets = [];
    this.worldMapPointsCache = [];
    this.minimapStaticCanvas = null;
    this.minimapStaticCtx = null;
    this.worldMapOpen = false;
    this.selectedTeleportId = null;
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
