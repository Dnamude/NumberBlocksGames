import { NUMBERBLOCK_SPECS } from './numberblocks';
import {
  EducationLevel,
  ExploreNpcId,
  ExploreNpcSpec,
  ExplorePuzzle,
  ExploreRealmId,
  ExploreRealmShrineSpec,
  ExploreRealmSpec,
  ExploreVisualModel,
  ExploreWeightPadSpec,
  MathSkillKey,
  NumberblockId,
} from '../types/game';

export interface ExploreChestSpot {
  id: string;
  title: string;
  biomeName: string;
  worldX: number;
  worldZ: number;
  accentHex: string;
}

export interface ExploreRampSpec {
  id: string;
  x: number;
  z: number;
  yawRad: number;
  width: number;
  length: number;
  height: number;
}

export const EXPLORE_MORPH_PAD_POS = {
  x: 0,
  z: 30,
  radius: 5.5,
} as const;

export const EXPLORE_FOUNTAIN_POS = {
  x: 0,
  z: 0,
  radius: 7.5,
} as const;

export const EXPLORE_NPCS: ExploreNpcSpec[] = [
  {
    id: 'npc-one',
    numberId: 1,
    name: 'One',
    role: 'Arrival Guide',
    biomeName: 'Arrival Meadow',
    worldX: 8,
    worldZ: 68,
    facingRad: Math.atan2(-8, -68),
    accentHex: '#E53935',
  },
  {
    id: 'npc-three',
    numberId: 3,
    name: 'Three',
    role: 'Pattern Juggler',
    biomeName: 'Juggling Plaza',
    worldX: -46,
    worldZ: 52,
    facingRad: Math.atan2(46, -52),
    accentHex: '#FDD835',
  },
  {
    id: 'npc-four',
    numberId: 4,
    name: 'Four',
    role: 'Square Builder',
    biomeName: 'Square Square',
    worldX: 56,
    worldZ: 36,
    facingRad: Math.atan2(-56, -36),
    accentHex: '#43A047',
  },
  {
    id: 'npc-five',
    numberId: 5,
    name: 'Five',
    role: 'Starlight Rocker',
    biomeName: 'Starlight Stage',
    worldX: -64,
    worldZ: -10,
    facingRad: Math.atan2(64, 10),
    accentHex: '#29B6F6',
  },
  {
    id: 'npc-six',
    numberId: 6,
    name: 'Six',
    role: 'Dice Master',
    biomeName: 'Dice Meadow',
    worldX: 66,
    worldZ: -24,
    facingRad: Math.atan2(-66, 24),
    accentHex: '#7E57C2',
  },
  {
    id: 'npc-seven',
    numberId: 7,
    name: 'Seven',
    role: 'Rainbow Keeper',
    biomeName: 'Rainbow Overlook',
    worldX: -52,
    worldZ: -62,
    facingRad: Math.atan2(52, 62),
    accentHex: '#AB47BC',
  },
  {
    id: 'npc-ten',
    numberId: 10,
    name: 'Ten',
    role: 'Rocket Captain',
    biomeName: 'Rocket Ridge',
    worldX: 46,
    worldZ: -68,
    facingRad: Math.atan2(-46, 68),
    accentHex: '#E53935',
  },
  {
    id: 'npc-twelve',
    numberId: 12,
    name: 'Twelve',
    role: 'Array Gardener',
    biomeName: 'Rectangle Gardens',
    worldX: 0,
    worldZ: -76,
    facingRad: 0,
    accentHex: '#FB8C00',
  },
];

export const EXPLORE_CHEST_SPOTS: ExploreChestSpot[] = [
  {
    id: 'chest-meadow',
    title: 'Meadow Treasure',
    biomeName: 'Arrival Meadow',
    worldX: -8,
    worldZ: 72,
    accentHex: '#E53935',
  },
  {
    id: 'chest-square',
    title: 'Square Secret',
    biomeName: 'Square Square',
    worldX: 72,
    worldZ: 24,
    accentHex: '#43A047',
  },
  {
    id: 'chest-starlight',
    title: 'Starlight Vault',
    biomeName: 'Starlight Stage',
    worldX: -78,
    worldZ: 8,
    accentHex: '#29B6F6',
  },
  {
    id: 'chest-dice',
    title: 'Dice Cache',
    biomeName: 'Dice Meadow',
    worldX: 78,
    worldZ: -40,
    accentHex: '#7E57C2',
  },
  {
    id: 'chest-rainbow',
    title: 'Rainbow Prism',
    biomeName: 'Rainbow Overlook',
    worldX: -70,
    worldZ: -56,
    accentHex: '#AB47BC',
  },
  {
    id: 'chest-gardens',
    title: 'Garden Crown',
    biomeName: 'Rectangle Gardens',
    worldX: 12,
    worldZ: -82,
    accentHex: '#FB8C00',
  },
];

export const EXPLORE_RAMPS: ExploreRampSpec[] = [
  {
    id: 'ramp-se',
    x: 38.2,
    z: 38.2,
    yawRad: -Math.PI / 4,
    width: 6.5,
    length: 9.0,
    height: 2.1,
  },
  {
    id: 'ramp-sw',
    x: -38.2,
    z: 38.2,
    yawRad: (-3 * Math.PI) / 4,
    width: 6.5,
    length: 9.0,
    height: 2.1,
  },
  {
    id: 'ramp-nw',
    x: -38.2,
    z: -38.2,
    yawRad: (3 * Math.PI) / 4,
    width: 6.5,
    length: 9.0,
    height: 2.1,
  },
  {
    id: 'ramp-ne',
    x: 38.2,
    z: -38.2,
    yawRad: Math.PI / 4,
    width: 6.5,
    length: 9.0,
    height: 2.1,
  },
];

export const EXPLORE_WEIGHT_PADS: ExploreWeightPadSpec[] = [
  {
    id: 'pad-square',
    title: 'Square Courtyard Pad',
    rule: 'square',
    validNumbers: [4, 9, 16],
    districtId: 'npc-four',
    biomeName: 'Square Square',
    worldX: 26,
    worldZ: 28,
    radius: 4.0,
    accentHex: '#43A047',
    rewardXp: 45,
    rewardStars: 3,
    hintPrompt: "Stand here as a Square Number (4, 9, or 16) to build Four's Stone Bridge!",
    unlockMessage: 'Square Bridge Built! Cross Sparkle Brook!',
  },
  {
    id: 'pad-rainbow',
    title: 'Rainbow Overlook Pad',
    rule: 'exact',
    targetNumber: 7,
    validNumbers: [7],
    districtId: 'npc-seven',
    biomeName: 'Rainbow Overlook',
    worldX: -38,
    worldZ: -50,
    radius: 4.0,
    accentHex: '#EC407A',
    rewardXp: 50,
    rewardStars: 3,
    hintPrompt: 'Bring all 7 Rainbow colors (Number 7) to ignite the Rainbow Sky Bridge!',
    unlockMessage: 'Rainbow Sky Bridge Ignited!',
  },
  {
    id: 'pad-rocket',
    title: 'Ten Launch Pad',
    rule: 'exact',
    targetNumber: 10,
    validNumbers: [10],
    districtId: 'npc-ten',
    biomeName: 'Rocket Ridge',
    worldX: 36,
    worldZ: -54,
    radius: 4.0,
    accentHex: '#E53935',
    rewardXp: 55,
    rewardStars: 4,
    hintPrompt: 'Fuel the countdown! Stand here as Number 10 to launch the Rocket!',
    unlockMessage: '10-9-8... LIFTOFF!',
  },
  {
    id: 'pad-rectangle',
    title: 'Super Rectangle Pad',
    rule: 'exact',
    targetNumber: 12,
    validNumbers: [12],
    districtId: 'npc-twelve',
    biomeName: 'Rectangle Gardens',
    worldX: 0,
    worldZ: -60,
    radius: 4.0,
    accentHex: '#FB8C00',
    rewardXp: 60,
    rewardStars: 4,
    hintPrompt: 'Stand here as Super Rectangle 12 (2×6 or 3×4) to bloom Rectangle Conservatory!',
    unlockMessage: 'Rectangle Conservatory Bloomed!',
  },
];

interface RawRealmDef {
  id: ExploreRealmId;
  npcId: ExploreNpcId;
  numberId: NumberblockId;
  name: string;
  subtitle: string;
  focusSummary: string;
  angleDeg: number;
  accentHex: string;
  groundHex: string;
  shrines: [
    { id: string; title: string; topicTag: string },
    { id: string; title: string; topicTag: string },
    { id: string; title: string; topicTag: string },
  ];
}

const RAW_REALM_DEFS: RawRealmDef[] = [
  {
    id: 'realm-one',
    npcId: 'npc-one',
    numberId: 1,
    name: "One's Meadow Isle",
    subtitle: 'Golden Trophy Plaza & Step +1 Field',
    focusSummary: 'Counting One, +1 More, −1 Less & Multiplying by 1',
    angleDeg: 12,
    accentHex: '#E53935',
    groundHex: '#66BB6A',
    shrines: [
      { id: 'shrine-one-1', title: 'Trophy Identity Shrine', topicTag: 'Counting 1 & +1' },
      { id: 'shrine-one-2', title: 'Step-Back Meadow Shrine', topicTag: 'Take Away 1 (−1)' },
      { id: 'shrine-one-3', title: 'Many Ones Shrine', topicTag: 'Built of Ones' },
    ],
  },
  {
    id: 'realm-three',
    npcId: 'npc-three',
    numberId: 3,
    name: "Three's Circus Cove",
    subtitle: 'Big Top Ring & Skip-Count Hoops',
    focusSummary: 'Skip Counting by 3s, 3+3 Doubles & 3×3 Arrays',
    angleDeg: -45,
    accentHex: '#FDD835',
    groundHex: '#7CB342',
    shrines: [
      { id: 'shrine-three-1', title: 'Juggling Big Top Shrine', topicTag: 'Threes & 3×3' },
      { id: 'shrine-three-2', title: 'Skip-by-3s Hoop Shrine', topicTag: '3, 6, 9, 12 Pattern' },
      { id: 'shrine-three-3', title: 'Circus Fair-Share Shrine', topicTag: 'Divide & Bonds by 3' },
    ],
  },
  {
    id: 'realm-four',
    npcId: 'npc-four',
    numberId: 4,
    name: "Four's Square Fortress",
    subtitle: '2×2 Emerald Courtyard & Turrets',
    focusSummary: 'Square Numbers (2×2, 4×4), Double 4 & 4-Turret Sharing',
    angleDeg: 55,
    accentHex: '#43A047',
    groundHex: '#4CAF50',
    shrines: [
      { id: 'shrine-four-1', title: 'Corner Square Shrine', topicTag: 'Squares & Bonds with 4' },
      { id: 'shrine-four-2', title: 'Double Four Bastion', topicTag: '2+2, 4+4 & 16−4' },
      { id: 'shrine-four-3', title: 'Four-Turret Share Shrine', topicTag: 'Halving & ÷4 Sharing' },
    ],
  },
  {
    id: 'realm-five',
    npcId: 'npc-five',
    numberId: 5,
    name: "Five's Starlight Atoll",
    subtitle: 'Sky-Blue Concert Stage & 5-Frames',
    focusSummary: 'Bonds to 5, High-Five 5+5=10 & Skip Counting by 5s',
    angleDeg: -95,
    accentHex: '#29B6F6',
    groundHex: '#56C88A',
    shrines: [
      { id: 'shrine-five-1', title: 'Five-Star Stage Shrine', topicTag: '5-Frames & 3×5' },
      { id: 'shrine-five-2', title: 'High-Five Rock Shrine', topicTag: 'Count by 5s (5,10,15,20)' },
      { id: 'shrine-five-3', title: 'Star Pick Share Shrine', topicTag: '−5 & 15÷5 Fair Share' },
    ],
  },
  {
    id: 'realm-six',
    npcId: 'npc-six',
    numberId: 6,
    name: "Six's Dice Kingdom",
    subtitle: 'Spinning Indigo Die Monument & Game Plaza',
    focusSummary: 'Subitizing 6, Double Dice 6+6=12 & Sixes Multiplication',
    angleDeg: 105,
    accentHex: '#7E57C2',
    groundHex: '#5EBA7D',
    shrines: [
      { id: 'shrine-six-1', title: 'Lucky Six Monument', topicTag: 'Dice 6, 6+6 & 3×6' },
      { id: 'shrine-six-2', title: 'Dice Pairs Shrine', topicTag: '3+3, 4+2 & Bonds with 6' },
      { id: 'shrine-six-3', title: 'Six-Face Share Shrine', topicTag: '−6 & 12÷6 Fair Share' },
    ],
  },
  {
    id: 'realm-seven',
    npcId: 'npc-seven',
    numberId: 7,
    name: "Seven's Rainbow Sanctuary",
    subtitle: '7-Band Crystal Rainbow & Prism Glade',
    focusSummary: '7 Colors, 7+3 Bonds to 10 & Double Seven 7+7=14',
    angleDeg: -140,
    accentHex: '#AB47BC',
    groundHex: '#68BE74',
    shrines: [
      { id: 'shrine-seven-1', title: 'Rainbow Arch Shrine', topicTag: '7 Colors, 5+2 & 7+7' },
      { id: 'shrine-seven-2', title: 'Prism Bond Shrine', topicTag: '7+3=10 & 7+8=15' },
      { id: 'shrine-seven-3', title: 'Rainbow Horizon Shrine', topicTag: '10−7 & 17−7 Place Value' },
    ],
  },
  {
    id: 'realm-ten',
    npcId: 'npc-ten',
    numberId: 10,
    name: "Ten's Rocket Outpost",
    subtitle: 'Spaceport Launch Gantry & Fuel 10-Frames',
    focusSummary: 'Making 10, Two Tens = 20, Countdown Subtraction & 10+Ones',
    angleDeg: 145,
    accentHex: '#E53935',
    groundHex: '#72BD6B',
    shrines: [
      { id: 'shrine-ten-1', title: 'Ten-Frame Fuel Shrine', topicTag: 'Make 10 & 10+10=20' },
      { id: 'shrine-ten-2', title: 'Rocket Gantry Shrine', topicTag: '9+1, 10−4 & 10+6' },
      { id: 'shrine-ten-3', title: 'Twin Rocket Share Shrine', topicTag: '8+2=10 & 20÷2' },
    ],
  },
  {
    id: 'realm-twelve',
    npcId: 'npc-twelve',
    numberId: 12,
    name: "Twelve's Array Gardens",
    subtitle: 'Super-Rectangle Conservatory & Clock Garden',
    focusSummary: '10+2=12 Place Value, 3×4 & 2×6 Arrays & 12÷4 Gardens',
    angleDeg: 180,
    accentHex: '#FB8C00',
    groundHex: '#6EC26A',
    shrines: [
      { id: 'shrine-twelve-1', title: 'Rectangle Array Shrine', topicTag: '3×4 & 2×6 Super Shapes' },
      { id: 'shrine-twelve-2', title: 'Ten-and-Two Sun Shrine', topicTag: '10+2=12 & 12−5' },
      { id: 'shrine-twelve-3', title: 'Four-Bed Garden Shrine', topicTag: 'Half of 12 & 12÷4' },
    ],
  },
];

const SHRINE_SLOT_OFFSETS = [-1.05, 0, 1.05] as const;

export const EXPLORE_REALMS: ExploreRealmSpec[] = RAW_REALM_DEFS.map((raw) => {
  const angleRad = (raw.angleDeg * Math.PI) / 180;
  const sinA = Math.sin(angleRad);
  const cosA = Math.cos(angleRad);
  const centerX = Math.round(160 * sinA * 10) / 10;
  const centerZ = Math.round(160 * cosA * 10) / 10;
  const teleportX = Math.round((centerX - sinA * 17) * 10) / 10;
  const teleportZ = Math.round((centerZ - cosA * 17) * 10) / 10;
  return {
    id: raw.id,
    npcId: raw.npcId,
    numberId: raw.numberId,
    name: raw.name,
    subtitle: raw.subtitle,
    focusSummary: raw.focusSummary,
    centerX,
    centerZ,
    islandRadius: 35,
    playableRadius: 30.5,
    angleRad,
    bridgeStartR: 85,
    bridgeEndR: 131,
    teleportX,
    teleportZ,
    accentHex: raw.accentHex,
    groundHex: raw.groundHex,
  };
});

export const EXPLORE_REALM_BY_ID: Record<ExploreRealmId, ExploreRealmSpec> =
  Object.fromEntries(EXPLORE_REALMS.map((r) => [r.id, r])) as Record<
    ExploreRealmId,
    ExploreRealmSpec
  >;

export const EXPLORE_REALM_BY_NPC: Record<ExploreNpcId, ExploreRealmSpec> =
  Object.fromEntries(EXPLORE_REALMS.map((r) => [r.npcId, r])) as Record<
    ExploreNpcId,
    ExploreRealmSpec
  >;

export const EXPLORE_REALM_SHRINES: ExploreRealmShrineSpec[] = RAW_REALM_DEFS.flatMap(
  (raw) => {
    const realm = EXPLORE_REALM_BY_ID[raw.id];
    return raw.shrines.map((s, idx) => {
      const slotIndex = idx as 0 | 1 | 2;
      const a = realm.angleRad + SHRINE_SLOT_OFFSETS[slotIndex];
      const worldX = Math.round((realm.centerX + 16.0 * Math.sin(a)) * 100) / 100;
      const worldZ = Math.round((realm.centerZ + 16.0 * Math.cos(a)) * 100) / 100;
      return {
        id: s.id,
        realmId: realm.id,
        numberId: realm.numberId,
        slotIndex,
        title: s.title,
        topicTag: s.topicTag,
        worldX,
        worldZ,
        accentHex: realm.accentHex,
      };
    });
  }
);

export function doesNumberSatisfyPad(
  num: NumberblockId,
  pad: ExploreWeightPadSpec
): boolean {
  if (pad.validNumbers.includes(num)) {
    return true;
  }
  switch (pad.rule) {
    case 'exact':
      return pad.targetNumber !== undefined && num === pad.targetNumber;
    case 'square':
      return num === 4 || num === 9 || num === 16;
    case 'multiple-of-3':
      return num >= 3 && num % 3 === 0;
    default:
      return false;
  }
}

const COMPOSITE_LAYOUTS: Partial<
  Record<NumberblockId, Array<{ cols: number; rows: number }>>
> = {
  4: [
    { cols: 2, rows: 2 },
    { cols: 1, rows: 4 },
    { cols: 4, rows: 1 },
  ],
  6: [
    { cols: 2, rows: 3 },
    { cols: 3, rows: 2 },
    { cols: 1, rows: 6 },
  ],
  8: [
    { cols: 2, rows: 4 },
    { cols: 4, rows: 2 },
    { cols: 1, rows: 8 },
  ],
  9: [
    { cols: 3, rows: 3 },
    { cols: 1, rows: 9 },
    { cols: 9, rows: 1 },
  ],
  10: [
    { cols: 2, rows: 5 },
    { cols: 5, rows: 2 },
    { cols: 1, rows: 10 },
  ],
  12: [
    { cols: 3, rows: 4 },
    { cols: 4, rows: 3 },
    { cols: 2, rows: 6 },
    { cols: 6, rows: 2 },
  ],
  14: [
    { cols: 2, rows: 7 },
    { cols: 7, rows: 2 },
  ],
  15: [
    { cols: 3, rows: 5 },
    { cols: 5, rows: 3 },
  ],
  16: [
    { cols: 4, rows: 4 },
    { cols: 2, rows: 8 },
    { cols: 8, rows: 2 },
  ],
  18: [
    { cols: 3, rows: 6 },
    { cols: 6, rows: 3 },
    { cols: 2, rows: 9 },
    { cols: 9, rows: 2 },
  ],
  20: [
    { cols: 4, rows: 5 },
    { cols: 5, rows: 4 },
    { cols: 2, rows: 10 },
    { cols: 10, rows: 2 },
  ],
};

export function getCompositeLayoutsForNumber(
  id: NumberblockId
): Array<{ cols: number; rows: number }> {
  const n = Math.round(id);
  if (!Number.isFinite(n) || n <= 1) {
    return [];
  }
  const preset = COMPOSITE_LAYOUTS[n as NumberblockId];
  if (preset) {
    return preset
      .filter((l) => l.cols >= 1 && l.rows >= 1 && l.cols * l.rows === n)
      .map((l) => ({ cols: l.cols, rows: l.rows }));
  }
  return [{ cols: 1, rows: n }];
}

export function getBiomeNameForPos(x: number, z: number): string {
  const radialDist = Math.hypot(x, z);
  for (const realm of EXPLORE_REALMS) {
    if (Math.hypot(x - realm.centerX, z - realm.centerZ) <= realm.islandRadius + 2) {
      return realm.name;
    }
    const sinA = Math.sin(realm.angleRad);
    const cosA = Math.cos(realm.angleRad);
    const along = x * sinA + z * cosA;
    const across = Math.abs(-x * cosA + z * sinA);
    if (
      radialDist >= realm.bridgeStartR - 1 &&
      along >= realm.bridgeStartR - 1 &&
      along <= realm.bridgeEndR + 1 &&
      across <= 6.2
    ) {
      return `${realm.name} Bridge`;
    }
  }

  if (Math.hypot(x - EXPLORE_FOUNTAIN_POS.x, z - EXPLORE_FOUNTAIN_POS.z) <= 13) {
    return 'Number Fountain Plaza';
  }
  if (Math.hypot(x - EXPLORE_MORPH_PAD_POS.x, z - EXPLORE_MORPH_PAD_POS.z) <= 11) {
    return 'Shape-Shifter Pad';
  }

  let closestBiome = EXPLORE_NPCS[0].biomeName;
  let bestDistSq = Infinity;
  for (const npc of EXPLORE_NPCS) {
    const dx = x - npc.worldX;
    const dz = z - npc.worldZ;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      closestBiome = npc.biomeName;
    }
  }
  return closestBiome;
}

export function getEducationLevelLabel(level: EducationLevel): {
  short: string;
  full: string;
  ages: string;
  subtitle: string;
} {
  switch (level) {
    case 'explorer-2-4':
      return {
        short: 'Explorer',
        full: 'Explorer (Ages 2–4)',
        ages: 'Ages 2–4',
        subtitle: 'Counting 1–6, Dice Dots & Patterns',
      };
    case 'builder-4-6':
      return {
        short: 'Builder',
        full: 'Builder (Ages 4–6)',
        ages: 'Ages 4–6',
        subtitle: 'Add & Subtract to 10, Bonds & +2/+5',
      };
    case 'master-6-8':
      return {
        short: 'Master',
        full: 'Master (Ages 6–8)',
        ages: 'Ages 6–8',
        subtitle: 'Arrays, Fair Sharing, Place Value & Factors',
      };
  }
}

export function xpRequiredForLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(level));
  return 80 + (safeLevel - 1) * 45;
}

const EXPLORER_RANK_TITLES = [
  'Sprout Explorer',
  'Block Buddy',
  'Trailblazer',
  'Number Detective',
  'Array Architect',
  'Numberland Champion',
  'Grand Math Master',
] as const;

export function getExplorerRankTitle(level: number): string {
  const idx = Math.max(
    0,
    Math.min(EXPLORER_RANK_TITLES.length - 1, Math.floor(level) - 1)
  );
  return EXPLORER_RANK_TITLES[idx];
}

function buildOrderedChoices(
  correctChoice: number,
  candidates: number[],
  targetCount: 3 | 4 = 4
): number[] {
  const answer = Math.max(1, Math.round(correctChoice));
  const set = new Set<number>([answer]);

  for (const cand of candidates) {
    const rounded = Math.round(cand);
    if (Number.isFinite(rounded) && rounded >= 1) {
      set.add(rounded);
      if (set.size >= targetCount) break;
    }
  }

  let delta = 1;
  while (set.size < targetCount && delta < 30) {
    if (answer + delta >= 1) set.add(answer + delta);
    if (set.size >= targetCount) break;
    if (answer - delta >= 1) set.add(answer - delta);
    delta++;
  }

  return Array.from(set).sort((a, b) => a - b);
}

interface PuzzleTemplate {
  title: string;
  greeting: string;
  prompt: string;
  hint: string;
  celebration: string;
  xpReward: number;
  starReward: number;
  morphReward?: NumberblockId;
  visual: ExploreVisualModel;
  correctChoice: number;
  candidates: number[];
  choiceCount?: 3 | 4;
  skillTag: string;
  skillKey?: MathSkillKey;
}

function resolveSkillKey(tpl: PuzzleTemplate): MathSkillKey {
  if (tpl.skillKey) {
    return tpl.skillKey;
  }
  const tag = tpl.skillTag.toLowerCase();
  switch (tpl.visual.kind) {
    case 'counting':
      return 'counting';
    case 'subitize-dice':
      return 'subitizing';
    case 'ten-frame':
      return tag.includes('count') ? 'counting' : 'bonds-to-10';
    case 'number-bond':
      return 'bonds-to-10';
    case 'equation-blocks':
      return tag.includes('bond') ? 'bonds-to-10' : 'add-sub';
    case 'pattern':
      return 'patterns';
    case 'array-grid':
      return 'multiplication-arrays';
    case 'fair-share':
      return 'division-fair-share';
    case 'place-value':
      return 'place-value';
  }
}

function resolveInteractiveMeta(tpl: PuzzleTemplate): {
  interactiveMode: 'tap-fill' | 'fair-share-deal' | 'array-reshape' | 'choice';
  manipulativeTarget?: number;
} {
  const { visual, correctChoice } = tpl;
  if (
    visual.kind === 'ten-frame' ||
    visual.kind === 'number-bond' ||
    visual.kind === 'counting'
  ) {
    const total = visual.totalNum ?? visual.targetNum ?? correctChoice;
    if (total <= 12) {
      return {
        interactiveMode: 'tap-fill',
        manipulativeTarget: correctChoice,
      };
    }
  }
  if (visual.kind === 'fair-share') {
    return {
      interactiveMode: 'fair-share-deal',
      manipulativeTarget: correctChoice,
    };
  }
  if (visual.kind === 'array-grid') {
    return {
      interactiveMode: 'array-reshape',
      manipulativeTarget: correctChoice,
    };
  }
  return {
    interactiveMode: 'choice',
  };
}

const NPC_PUZZLES: Record<
  ExploreNpcId,
  Record<EducationLevel, PuzzleTemplate[]>
> = {
  'npc-one': {
    'explorer-2-4': [
      {
        title: 'Meadow Stepping Blocks',
        greeting: 'Hi friend! Welcome to Arrival Meadow! Let us count together!',
        prompt: 'Count the bright red blocks in the row. How many blocks are there?',
        hint: 'Touch each block one by one: 1, 2, 3!',
        celebration: 'Hooray! One, two, three — great counting!',
        xpReward: 25,
        starReward: 2,
        morphReward: 3,
        visual: { kind: 'counting', totalNum: 3, highlightNum: 3 },
        correctChoice: 3,
        candidates: [1, 2, 3, 4],
        skillTag: 'Counting 1–3',
      },
      {
        title: 'One Meets One',
        greeting: 'Oh look! One found another friendly block on the meadow path!',
        prompt: '1 block plus 1 more block makes how many blocks together?',
        hint: 'Hold up 1 finger, then 1 more finger — count them!',
        celebration: '1 + 1 = 2! Hello, Two!',
        xpReward: 25,
        starReward: 2,
        morphReward: 2,
        visual: { kind: 'counting', totalNum: 2, leftNum: 1, rightNum: 1 },
        correctChoice: 2,
        candidates: [1, 2, 3, 4],
        skillTag: 'N+1 Counting',
      },
    ],
    'builder-4-6': [
      {
        title: 'One Plus Four',
        greeting: 'Welcome back, Builder! Want to team up for some meadow math?',
        prompt: 'One joins Four for a high-five! What is 1 + 4?',
        hint: 'Start at 4 and jump 1 step bigger!',
        celebration: 'High five! 1 + 4 = 5!',
        xpReward: 35,
        starReward: 2,
        morphReward: 5,
        visual: {
          kind: 'equation-blocks',
          leftNum: 1,
          rightNum: 4,
          totalNum: 5,
        },
        correctChoice: 5,
        candidates: [4, 5, 6, 7],
        skillTag: 'Addition within 10',
      },
      {
        title: 'Bond to Ten',
        greeting: 'I want to reach all the way to Rocket Ten!',
        prompt: 'How many more blocks does One need to make 10? 1 + ? = 10',
        hint: 'Count backwards 1 step from 10!',
        celebration: 'Yes! 1 + 9 = 10 — blast off!',
        xpReward: 35,
        starReward: 2,
        morphReward: 10,
        visual: {
          kind: 'number-bond',
          totalNum: 10,
          leftNum: 1,
          parts: [1],
        },
        correctChoice: 9,
        candidates: [7, 8, 9, 10],
        skillTag: 'Number Bonds to 10',
      },
    ],
    'master-6-8': [
      {
        title: 'Ten and Three',
        greeting: 'Greetings, Math Master! Let us build big numbers with tens and ones!',
        prompt: '1 Ten-block and 3 Ones stand together. What number is 10 + 3?',
        hint: 'Put 1 in the tens place and 3 in the ones place!',
        celebration: 'Lucky Thirteen! 1 Ten + 3 Ones = 13!',
        xpReward: 45,
        starReward: 3,
        morphReward: 13,
        visual: {
          kind: 'place-value',
          leftNum: 10,
          rightNum: 3,
          totalNum: 13,
        },
        correctChoice: 13,
        candidates: [11, 12, 13, 14],
        skillTag: 'Place Value',
      },
      {
        title: 'Ten and Five',
        greeting: 'Step right up! Time for another place-value puzzle!',
        prompt: 'Combine 1 Ten and 5 Ones. Which Step-Squad number do you get?',
        hint: 'Count 10, then count 5 more: 11, 12, 13, 14, ...',
        celebration: 'Hush-hush! 10 + 5 = 15 — Super Step Squad!',
        xpReward: 45,
        starReward: 3,
        morphReward: 15,
        visual: {
          kind: 'place-value',
          leftNum: 10,
          rightNum: 5,
          totalNum: 15,
        },
        correctChoice: 15,
        candidates: [12, 14, 15, 16],
        skillTag: 'Place Value',
      },
    ],
  },

  'npc-three': {
    'explorer-2-4': [
      {
        title: 'Juggling Pattern',
        greeting: 'Look at me, 1, 2, 3! Can you spot my juggling pattern?',
        prompt: '1, 2, 3, 1, 2, ... Which number finishes the pattern?',
        hint: 'Say the rhythm out loud: 1, 2, 3 — 1, 2, ...!',
        celebration: 'Ta-da! Three finishes the juggling beat!',
        xpReward: 25,
        starReward: 2,
        morphReward: 3,
        visual: { kind: 'pattern', patternSeq: [1, 2, 3, 1, 2, null] },
        correctChoice: 3,
        candidates: [1, 2, 3, 4],
        skillTag: '1–3 Patterns',
      },
      {
        title: 'Three Juggling Balls',
        greeting: 'Whoosh! Up go my shiny golden juggling balls!',
        prompt: 'Count all the juggling balls in Three’s show!',
        hint: 'Point to each ball: one, two, three!',
        celebration: '1, 2, 3 — superstar juggler!',
        xpReward: 25,
        starReward: 2,
        morphReward: 3,
        visual: { kind: 'counting', totalNum: 3 },
        correctChoice: 3,
        candidates: [1, 2, 3, 5],
        skillTag: 'Counting 1–3',
      },
    ],
    'builder-4-6': [
      {
        title: 'Three-Step Juggle',
        greeting: 'Watch me skip-count by threes across Juggling Plaza!',
        prompt: 'Follow the +3 pattern: 3, 6, 9, ... What number leaps next?',
        hint: 'Add 3 more blocks onto 9: 10, 11, ...!',
        celebration: '3, 6, 9, 12! Super Rectangle rhythm!',
        xpReward: 35,
        starReward: 2,
        morphReward: 12,
        visual: { kind: 'pattern', patternSeq: [3, 6, 9, null] },
        correctChoice: 12,
        candidates: [10, 11, 12, 15],
        skillTag: 'Skip Pattern +3',
      },
      {
        title: 'Double-Dipper Three',
        greeting: 'Two Threes make a super double act!',
        prompt: 'Doubling magic! What is 3 + 3?',
        hint: 'Count 3 blocks, then 3 more blocks right beside them!',
        celebration: '3 + 3 = 6! Roll the dice!',
        xpReward: 35,
        starReward: 2,
        morphReward: 6,
        visual: { kind: 'equation-blocks', leftNum: 3, rightNum: 3, totalNum: 6 },
        correctChoice: 6,
        candidates: [4, 5, 6, 9],
        skillTag: 'Doubling',
      },
    ],
    'master-6-8': [
      {
        title: 'Three-by-Four Spotlight',
        greeting: 'Welcome to the grand stage! Let us multiply with arrays!',
        prompt: 'There are 3 rows with 4 blocks in each row. What is 3 × 4?',
        hint: 'Count by 4s three times: 4, 8, ...!',
        celebration: 'Bravo! 3 × 4 = 12!',
        xpReward: 45,
        starReward: 3,
        morphReward: 12,
        visual: { kind: 'array-grid', rows: 3, cols: 4, totalNum: 12 },
        correctChoice: 12,
        candidates: [7, 10, 12, 16],
        skillTag: 'Multiplication Arrays',
      },
      {
        title: 'Fair Juggle Share',
        greeting: 'Three friends want the exact same number of juggling stars!',
        prompt: 'Share 9 stars equally among 3 friends. What is 9 ÷ 3?',
        hint: '3 groups of what number make 9?',
        celebration: '3 each! 9 ÷ 3 = 3 — completely fair!',
        xpReward: 45,
        starReward: 3,
        morphReward: 9,
        visual: {
          kind: 'fair-share',
          totalNum: 9,
          rightNum: 3,
          leftNum: 3,
          parts: [3, 3, 3],
        },
        correctChoice: 3,
        candidates: [2, 3, 4, 6],
        skillTag: 'Fair Sharing Division',
      },
    ],
  },

  'npc-four': {
    'explorer-2-4': [
      {
        title: 'Square Corners',
        greeting: 'Hello! Welcome to Square Square — where everything is neat and square!',
        prompt: 'Count all the green blocks in Four’s 2×2 square!',
        hint: 'Two on the bottom, two on top: 1, 2, 3, 4!',
        celebration: 'Four blocks! 2 by 2 makes a friendly square!',
        xpReward: 25,
        starReward: 2,
        morphReward: 4,
        visual: { kind: 'counting', totalNum: 4 },
        correctChoice: 4,
        candidates: [2, 3, 4, 5],
        skillTag: 'Counting to 4',
      },
      {
        title: 'Four-Dot Square Tile',
        greeting: 'Look at this square floor tile! Can you spot how many dots?',
        prompt: 'How many dots sit on the four corners of the tile?',
        hint: 'Two on the left plus two on the right!',
        celebration: 'Four dots! Square-tastic!',
        xpReward: 25,
        starReward: 2,
        morphReward: 4,
        visual: { kind: 'subitize-dice', totalNum: 4 },
        correctChoice: 4,
        candidates: [3, 4, 5, 6],
        skillTag: 'Subitizing 1–6',
      },
    ],
    'builder-4-6': [
      {
        title: 'Square Bond to Ten',
        greeting: 'Four wants to build a 10-block bridge across Square Square!',
        prompt: 'We already placed 4 blocks. How many more to make 10? 4 + ? = 10',
        hint: 'Count on from 4 up to 10!',
        celebration: '4 + 6 = 10! That bridge is solid!',
        xpReward: 35,
        starReward: 2,
        morphReward: 6,
        visual: {
          kind: 'number-bond',
          totalNum: 10,
          leftNum: 4,
          parts: [4],
        },
        correctChoice: 6,
        candidates: [4, 5, 6, 7],
        skillTag: 'Number Bonds to 10',
      },
      {
        title: 'Four-Wheel Double',
        greeting: 'What happens when Four meets another Four?',
        prompt: 'Double Four! How many blocks is 4 + 4?',
        hint: 'Count 4, then 4 more: 5, 6, 7, ...!',
        celebration: '4 + 4 = 8! Octoblock to the rescue!',
        xpReward: 35,
        starReward: 2,
        morphReward: 8,
        visual: { kind: 'equation-blocks', leftNum: 4, rightNum: 4, totalNum: 8 },
        correctChoice: 8,
        candidates: [6, 7, 8, 10],
        skillTag: 'Doubling',
      },
    ],
    'master-6-8': [
      {
        title: 'Big Square Party',
        greeting: 'I love squares! Check out this super 4-by-4 square grid!',
        prompt: '4 rows with 4 blocks in every row! What is 4 × 4?',
        hint: 'Skip-count by 4s four times: 4, 8, 12, ...!',
        celebration: 'Square Party! 4 × 4 = 16!',
        xpReward: 45,
        starReward: 3,
        morphReward: 16,
        visual: { kind: 'array-grid', rows: 4, cols: 4, totalNum: 16 },
        correctChoice: 16,
        candidates: [8, 12, 16, 20],
        skillTag: 'Square Arrays',
      },
      {
        title: 'Four Equal Squads',
        greeting: 'Sixteen wants to split into 4 equal square teams!',
        prompt: 'Divide 16 blocks equally into 4 teams. What is 16 ÷ 4?',
        hint: 'Think: 4 × ? = 16!',
        celebration: '16 ÷ 4 = 4! Four teams of Four!',
        xpReward: 45,
        starReward: 3,
        morphReward: 4,
        visual: {
          kind: 'fair-share',
          totalNum: 16,
          rightNum: 4,
          leftNum: 4,
          parts: [4, 4, 4, 4],
        },
        correctChoice: 4,
        candidates: [3, 4, 5, 8],
        skillTag: 'Fair Sharing Division',
      },
    ],
  },

  'npc-five': {
    'explorer-2-4': [
      {
        title: 'High Five Frame',
        greeting: 'Hey rockstar! Welcome to Starlight Stage — give me a high five!',
        prompt: 'Count the bright blue blocks on the stage frame!',
        hint: 'Count every blue square: 1, 2, 3, 4, 5!',
        celebration: 'HIGH FIVE! Five rockin’ blocks!',
        xpReward: 25,
        starReward: 2,
        morphReward: 5,
        visual: { kind: 'ten-frame', leftNum: 5, targetNum: 5, totalNum: 5 },
        correctChoice: 5,
        candidates: [3, 4, 5, 6],
        skillTag: 'Five-Frame Counting',
      },
      {
        title: 'Four Plus Star',
        greeting: 'Almost showtime! Four blocks plus my top star block!',
        prompt: 'Count all 4 blue blocks and 1 more on top. How many in all?',
        hint: 'One bigger than 4 is...',
        celebration: '4 + 1 = 5! Let us rock and roll!',
        xpReward: 25,
        starReward: 2,
        morphReward: 5,
        visual: { kind: 'counting', totalNum: 5, leftNum: 4, rightNum: 1 },
        correctChoice: 5,
        candidates: [2, 4, 5, 6],
        skillTag: 'N+1 Counting',
      },
    ],
    'builder-4-6': [
      {
        title: 'Fill the Stage Ten-Frame',
        greeting: 'My ten-frame amplifier needs 10 lights to glow at full volume!',
        prompt: '6 lights are already on. How many empty spots left to make 10?',
        hint: 'Count the empty boxes in the 10-frame!',
        celebration: '6 + 4 = 10! Turn up the music!',
        xpReward: 35,
        starReward: 2,
        morphReward: 10,
        visual: {
          kind: 'ten-frame',
          leftNum: 6,
          targetNum: 10,
          totalNum: 10,
        },
        correctChoice: 4,
        candidates: [3, 4, 5, 6],
        skillTag: 'Ten-Frame Missing Addend',
      },
      {
        title: 'Rocking by Fives',
        greeting: 'Clap along to my +5 drumbeat across the stage!',
        prompt: '5, 10, 15, ... Which huge number hits the finale?',
        hint: 'Add 5 onto 15!',
        celebration: '5, 10, 15, 20! Standing ovation!',
        xpReward: 35,
        starReward: 2,
        morphReward: 20,
        visual: { kind: 'pattern', patternSeq: [5, 10, 15, null] },
        correctChoice: 20,
        candidates: [16, 18, 20, 25],
        skillTag: 'Skip Counting +5',
      },
    ],
    'master-6-8': [
      {
        title: 'Three-by-Five Spotlight',
        greeting: 'Check out my concert light grid — 3 rows of 5 spotlights!',
        prompt: 'How many spotlights shine in 3 rows of 5? 3 × 5 = ?',
        hint: 'Count by 5s three times: 5, 10, ...!',
        celebration: '3 × 5 = 15! Super Step-Squad spotlight!',
        xpReward: 45,
        starReward: 3,
        morphReward: 15,
        visual: { kind: 'array-grid', rows: 3, cols: 5, totalNum: 15 },
        correctChoice: 15,
        candidates: [10, 12, 15, 20],
        skillTag: 'Multiplication Arrays',
      },
      {
        title: 'Twenty Stars Shared',
        greeting: 'Five bandmates won 20 golden guitar picks!',
        prompt: 'Share 20 picks equally among 5 bandmates. What is 20 ÷ 5?',
        hint: '5 × ? = 20!',
        celebration: '20 ÷ 5 = 4 picks each! Encore!',
        xpReward: 45,
        starReward: 3,
        morphReward: 4,
        visual: {
          kind: 'fair-share',
          totalNum: 20,
          rightNum: 5,
          leftNum: 4,
          parts: [4, 4, 4, 4, 4],
        },
        correctChoice: 4,
        candidates: [3, 4, 5, 6],
        skillTag: 'Fair Sharing Division',
      },
    ],
  },

  'npc-six': {
    'explorer-2-4': [
      {
        title: 'Six-Dot Lucky Roll',
        greeting: 'Vroom vroom! Welcome to Dice Meadow — ready to roll?',
        prompt: 'Look at the dice face! How many white dots rolled up?',
        hint: 'Three dots on the left and three on the right!',
        celebration: 'Six! A top-score dice roll!',
        xpReward: 25,
        starReward: 2,
        morphReward: 6,
        visual: { kind: 'subitize-dice', totalNum: 6 },
        correctChoice: 6,
        candidates: [4, 5, 6],
        choiceCount: 3,
        skillTag: 'Dice Subitizing',
      },
      {
        title: 'Five-Dot Dice Roll',
        greeting: 'Ooh, another fast roll in the meadow!',
        prompt: 'How many dots are on this dice face?',
        hint: 'Four corners plus one right in the middle!',
        celebration: 'Five dots! Quick eyes!',
        xpReward: 25,
        starReward: 2,
        morphReward: 5,
        visual: { kind: 'subitize-dice', totalNum: 5 },
        correctChoice: 5,
        candidates: [3, 4, 5, 6],
        skillTag: 'Dice Subitizing',
      },
    ],
    'builder-4-6': [
      {
        title: 'Six Plus Two Roll',
        greeting: 'I rolled a 6 and a 2 on my purple dice!',
        prompt: 'Add them up! What is 6 + 2?',
        hint: 'Start at 6 and count 2 more: 7, ...!',
        celebration: '6 + 2 = 8! Octoblock speed!',
        xpReward: 35,
        starReward: 2,
        morphReward: 8,
        visual: { kind: 'equation-blocks', leftNum: 6, rightNum: 2, totalNum: 8 },
        correctChoice: 8,
        candidates: [6, 7, 8, 9],
        skillTag: 'Addition within 10',
      },
      {
        title: 'Roll Away Six',
        greeting: 'Let us try a dice subtraction challenge!',
        prompt: 'You have 9 blocks and roll away 6 of them. What is 9 − 6?',
        hint: 'What adds to 6 to make 9?',
        celebration: '9 − 6 = 3! Smooth move!',
        xpReward: 35,
        starReward: 2,
        morphReward: 3,
        visual: { kind: 'equation-blocks', leftNum: 9, rightNum: 6, totalNum: 3 },
        correctChoice: 3,
        candidates: [2, 3, 4, 5],
        skillTag: 'Subtraction within 10',
      },
    ],
    'master-6-8': [
      {
        title: 'Three Sixes Array',
        greeting: 'High rollers! Check out 3 rows of 6 purple dice blocks!',
        prompt: 'How many blocks are in 3 rows of 6? What is 3 × 6?',
        hint: '6 + 6 = 12, now add one more 6!',
        celebration: '3 × 6 = 18! Super speed-bolt racer!',
        xpReward: 45,
        starReward: 3,
        morphReward: 18,
        visual: { kind: 'array-grid', rows: 3, cols: 6, totalNum: 18 },
        correctChoice: 18,
        candidates: [12, 15, 18, 20],
        skillTag: 'Multiplication Arrays',
      },
      {
        title: 'Share Eighteen Fairly',
        greeting: 'Eighteen blocks are ready to pack into 3 equal dice trays!',
        prompt: 'Share 18 blocks into 3 trays. How many in each tray? 18 ÷ 3 = ?',
        hint: 'What times 3 equals 18?',
        celebration: '18 ÷ 3 = 6! Every tray gets a lucky Six!',
        xpReward: 45,
        starReward: 3,
        morphReward: 6,
        visual: {
          kind: 'fair-share',
          totalNum: 18,
          rightNum: 3,
          leftNum: 6,
          parts: [6, 6, 6],
        },
        correctChoice: 6,
        candidates: [4, 5, 6, 9],
        skillTag: 'Fair Sharing Division',
      },
    ],
  },

  'npc-seven': {
    'explorer-2-4': [
      {
        title: 'Six Rainbow Colors',
        greeting: 'Welcome to Rainbow Overlook! Look at all these bright colors!',
        prompt: 'Count the glowing rainbow blocks stacked up here!',
        hint: 'Count from bottom to top: 1, 2, 3, 4, 5, ...!',
        celebration: 'Six glowing colors! Almost the whole rainbow!',
        xpReward: 25,
        starReward: 2,
        morphReward: 6,
        visual: { kind: 'counting', totalNum: 6 },
        correctChoice: 6,
        candidates: [4, 5, 6, 7],
        skillTag: 'Counting 1–6',
      },
      {
        title: 'Rainbow Staircase',
        greeting: 'Each rainbow stripe steps up by one!',
        prompt: '1, 2, 3, 4, ... Which step comes next up the rainbow?',
        hint: 'What comes right after 4?',
        celebration: 'Five! Blue sky step!',
        xpReward: 25,
        starReward: 2,
        morphReward: 5,
        visual: { kind: 'pattern', patternSeq: [1, 2, 3, 4, null] },
        correctChoice: 5,
        candidates: [3, 5, 6, 7],
        skillTag: '1–5 Patterns',
      },
    ],
    'builder-4-6': [
      {
        title: 'Rainbow Ten-Frame',
        greeting: 'Seven rainbow colors fill part of my ten-frame!',
        prompt: '7 spaces are filled. How many empty spaces remain to reach 10?',
        hint: 'Count the open squares: 8, 9, 10!',
        celebration: '7 + 3 = 10! Rainbow power!',
        xpReward: 35,
        starReward: 2,
        morphReward: 7,
        visual: {
          kind: 'ten-frame',
          leftNum: 7,
          targetNum: 10,
          totalNum: 10,
        },
        correctChoice: 3,
        candidates: [2, 3, 4, 5],
        skillTag: 'Ten-Frame Missing Addend',
      },
      {
        title: 'Rainbow Take-Away',
        greeting: 'Ten blocks shine bright, then Seven steps out for a picnic!',
        prompt: 'If 7 blocks step away from 10, how many stay? 10 − 7 = ?',
        hint: 'Start at 7 and count up to 10!',
        celebration: '10 − 7 = 3! Lucky number bond!',
        xpReward: 35,
        starReward: 2,
        morphReward: 3,
        visual: { kind: 'equation-blocks', leftNum: 10, rightNum: 7, totalNum: 3 },
        correctChoice: 3,
        candidates: [2, 3, 4, 6],
        skillTag: 'Subtraction within 10',
      },
    ],
    'master-6-8': [
      {
        title: 'Ten and Seven Rainbow',
        greeting: 'Look! Ten teamed up with Seven’s rainbow!',
        prompt: '1 Ten plus 7 Ones paints which awesome artist Numberblock? 10 + 7 = ?',
        hint: '10 + 7 puts a 1 in tens and 7 in ones!',
        celebration: '10 + 7 = 17! Time to paint the town!',
        xpReward: 45,
        starReward: 3,
        morphReward: 17,
        visual: { kind: 'place-value', leftNum: 10, rightNum: 7, totalNum: 17 },
        correctChoice: 17,
        candidates: [14, 16, 17, 18],
        skillTag: 'Place Value',
      },
      {
        title: 'Double Rainbow Array',
        greeting: 'Two full Seven rainbows stand side by side!',
        prompt: '2 rows of 7 rainbow blocks! What is 2 × 7?',
        hint: 'Double 7: 7 + 7 = ?',
        celebration: '2 × 7 = 14! Extreme skateboard trick!',
        xpReward: 45,
        starReward: 3,
        morphReward: 14,
        visual: { kind: 'array-grid', rows: 2, cols: 7, totalNum: 14 },
        correctChoice: 14,
        candidates: [9, 12, 14, 16],
        skillTag: 'Doubling & Arrays',
      },
    ],
  },

  'npc-ten': {
    'explorer-2-4': [
      {
        title: 'Rocket Fuel Check',
        greeting: 'Captain Ten reporting! Help me count fuel blocks on the launch pad!',
        prompt: 'How many fuel blocks are loaded in the 5-frame?',
        hint: 'Count each block: 1, 2, 3, 4!',
        celebration: 'Four fuel blocks locked in!',
        xpReward: 25,
        starReward: 2,
        morphReward: 4,
        visual: { kind: 'ten-frame', leftNum: 4, targetNum: 5, totalNum: 4 },
        correctChoice: 4,
        candidates: [2, 3, 4, 5],
        skillTag: 'Counting to 4',
      },
      {
        title: 'Star Radar Scan',
        greeting: 'Beep-boop! My rocket radar spotted glowing stars!',
        prompt: 'How many star dots are flashing on the scanner?',
        hint: 'Count the two neat rows of 3 dots!',
        celebration: 'Six stars! Rocket radar ready!',
        xpReward: 25,
        starReward: 2,
        morphReward: 6,
        visual: { kind: 'subitize-dice', totalNum: 6 },
        correctChoice: 6,
        candidates: [4, 5, 6],
        choiceCount: 3,
        skillTag: 'Subitizing 1–6',
      },
    ],
    'builder-4-6': [
      {
        title: 'Rocket Booster Bond',
        greeting: 'All rockets need 10 power blocks for liftoff!',
        prompt: 'We have 8 power blocks. How many more do we need? 8 + ? = 10',
        hint: 'Count up from 8 to 10: 9, 10!',
        celebration: '8 + 2 = 10! Three, two, one... BLAST OFF!',
        xpReward: 35,
        starReward: 2,
        morphReward: 10,
        visual: {
          kind: 'number-bond',
          totalNum: 10,
          leftNum: 8,
          parts: [8],
        },
        correctChoice: 2,
        candidates: [1, 2, 3, 4],
        skillTag: 'Number Bonds to 10',
      },
      {
        title: 'Twin Five Boosters',
        greeting: 'Five and Five want to ignite the Rocket Car together!',
        prompt: 'Double Five! What is 5 + 5?',
        hint: 'Both hands together have how many fingers?',
        celebration: '5 + 5 = 10! Full rocket power!',
        xpReward: 35,
        starReward: 2,
        morphReward: 10,
        visual: { kind: 'equation-blocks', leftNum: 5, rightNum: 5, totalNum: 10 },
        correctChoice: 10,
        candidates: [8, 9, 10, 12],
        skillTag: 'Doubling to 10',
      },
    ],
    'master-6-8': [
      {
        title: 'Rocket Nineteen',
        greeting: 'Mission Control! Combine 1 Rocket Ten with 9 square blocks!',
        prompt: '1 Ten and 9 Ones — what number blasts off? 10 + 9 = ?',
        hint: 'One less than 20!',
        celebration: '10 + 9 = 19! Crazy-Shapes commander!',
        xpReward: 45,
        starReward: 3,
        morphReward: 19,
        visual: { kind: 'place-value', leftNum: 10, rightNum: 9, totalNum: 19 },
        correctChoice: 19,
        candidates: [16, 18, 19, 20],
        skillTag: 'Place Value',
      },
      {
        title: 'Twin Rocket Split',
        greeting: 'Twenty wants to split into 2 equal Rocket ships!',
        prompt: 'Divide 20 blocks equally into 2 rockets. What is 20 ÷ 2?',
        hint: 'Half of 20 is how many tens?',
        celebration: '20 ÷ 2 = 10! Two-Tens tango liftoff!',
        xpReward: 45,
        starReward: 3,
        morphReward: 20,
        visual: {
          kind: 'fair-share',
          totalNum: 20,
          rightNum: 2,
          leftNum: 10,
          parts: [10, 10],
        },
        correctChoice: 10,
        candidates: [5, 8, 10, 12],
        skillTag: 'Fair Sharing Division',
      },
    ],
  },

  'npc-twelve': {
    'explorer-2-4': [
      {
        title: 'Garden Stepping Stones',
        greeting: 'Breathe in, breathe out! Welcome to Rectangle Gardens!',
        prompt: 'Follow the alternating garden stones: 1, 2, 1, 2, ... What is next?',
        hint: 'It flips back and forth: 1, 2, 1, 2, ...!',
        celebration: 'One! Peaceful pattern master!',
        xpReward: 25,
        starReward: 2,
        morphReward: 2,
        visual: { kind: 'pattern', patternSeq: [1, 2, 1, 2, null] },
        correctChoice: 1,
        candidates: [1, 2, 3, 4],
        skillTag: 'AB Patterns',
      },
      {
        title: 'Sunny Flower Beds',
        greeting: 'Count the blooming flowers along my garden bed!',
        prompt: 'How many flowers are blooming in this patch?',
        hint: 'Count carefully: 1, 2, 3, 4, 5!',
        celebration: 'Five radiant flowers!',
        xpReward: 25,
        starReward: 2,
        morphReward: 5,
        visual: { kind: 'counting', totalNum: 5 },
        correctChoice: 5,
        candidates: [3, 4, 5, 6],
        skillTag: 'Counting 1–5',
      },
    ],
    'builder-4-6': [
      {
        title: 'Hop by Twos',
        greeting: 'Follow the even-number garden path with me!',
        prompt: 'Count by 2s: 2, 4, 6, 8, ... Which number blooms next?',
        hint: 'Add 2 onto 8!',
        celebration: '2, 4, 6, 8, 10! Garden path complete!',
        xpReward: 35,
        starReward: 2,
        morphReward: 10,
        visual: { kind: 'pattern', patternSeq: [2, 4, 6, 8, null] },
        correctChoice: 10,
        candidates: [9, 10, 11, 12],
        skillTag: 'Skip Counting +2',
      },
      {
        title: 'Two Sixes Make Twelve',
        greeting: 'Watch two Sixes meditate into a Super Rectangle!',
        prompt: 'What is 6 + 6?',
        hint: 'Think of two dice showing 6!',
        celebration: '6 + 6 = 12! Super Rectangle, meditate!',
        xpReward: 35,
        starReward: 2,
        morphReward: 12,
        visual: { kind: 'equation-blocks', leftNum: 6, rightNum: 6, totalNum: 12 },
        correctChoice: 12,
        candidates: [10, 11, 12, 14],
        skillTag: 'Doubling to 12',
      },
    ],
    'master-6-8': [
      {
        title: 'Super Rectangle Factor',
        greeting: 'Behold my 12-block rectangle arranged into 3 neat rows!',
        prompt: '12 blocks fill 3 equal rows. How many columns wide is each row? 12 = 3 × ?',
        hint: 'Skip-count by 3s until you hit 12!',
        celebration: '12 = 3 × 4! Super Rectangle power!',
        xpReward: 45,
        starReward: 3,
        morphReward: 12,
        visual: {
          kind: 'array-grid',
          rows: 3,
          cols: 4,
          totalNum: 12,
          highlightNum: 4,
        },
        correctChoice: 4,
        candidates: [2, 3, 4, 6],
        skillTag: 'Factor Pairs',
      },
      {
        title: 'Two-by-Six Flower Array',
        greeting: 'Look! Twelve just morphed into 2 long rows of 6 planters!',
        prompt: '2 rows with 6 planters in each row! What is 2 × 6?',
        hint: '6 + 6 = ?',
        celebration: '2 × 6 = 12! Super Rectangle arrays rule!',
        xpReward: 45,
        starReward: 3,
        morphReward: 12,
        visual: { kind: 'array-grid', rows: 2, cols: 6, totalNum: 12 },
        correctChoice: 12,
        candidates: [8, 10, 12, 16],
        skillTag: 'Multiplication Arrays',
      },
    ],
  },
};

const CHEST_PUZZLES: Record<EducationLevel, PuzzleTemplate[]> = {
  'explorer-2-4': [
    {
      title: 'Meadow Treasure Lock',
      greeting: 'You found a sparkly treasure chest in Arrival Meadow!',
      prompt: 'Count the 4 golden star coins to pop the lock!',
      hint: 'Count one by one: 1, 2, 3, 4!',
      celebration: 'Click! Four coins — treasure unlocked!',
      xpReward: 30,
      starReward: 2,
      morphReward: 2,
      visual: { kind: 'counting', totalNum: 4 },
      correctChoice: 4,
      candidates: [2, 3, 4, 5],
      skillTag: 'Counting 1–4',
    },
    {
      title: 'Square Secret Lock',
      greeting: 'A shiny green chest sits beside Square Square!',
      prompt: 'How many bright dots are on this treasure die?',
      hint: 'One, two, three in a neat diagonal!',
      celebration: 'Three dots! Open says Square Secret!',
      xpReward: 30,
      starReward: 2,
      morphReward: 3,
      visual: { kind: 'subitize-dice', totalNum: 3 },
      correctChoice: 3,
      candidates: [1, 2, 3, 4],
      skillTag: 'Subitizing 1–3',
    },
    {
      title: 'Starlight Vault Lock',
      greeting: 'A glowing blue chest hums near Starlight Stage!',
      prompt: 'Count the glowing stars in the 5-frame!',
      hint: 'Touch each glowing star: 1, 2, 3!',
      celebration: 'Three stars! Starlight Vault opens!',
      xpReward: 30,
      starReward: 2,
      morphReward: 5,
      visual: { kind: 'ten-frame', leftNum: 3, targetNum: 5, totalNum: 3 },
      correctChoice: 3,
      candidates: [2, 3, 4, 5],
      skillTag: 'Five-Frame Counting',
    },
    {
      title: 'Dice Cache Lock',
      greeting: 'You discovered a purple chest in Dice Meadow!',
      prompt: 'Spot the dice dots right away! How many dots?',
      hint: 'Just one pair: 1, 2!',
      celebration: 'Two dots! Lucky Dice Cache opened!',
      xpReward: 30,
      starReward: 2,
      morphReward: 6,
      visual: { kind: 'subitize-dice', totalNum: 2 },
      correctChoice: 2,
      candidates: [1, 2, 3, 4],
      skillTag: 'Subitizing 1–2',
    },
    {
      title: 'Rainbow Prism Lock',
      greeting: 'A shimmering prism chest sparkles at Rainbow Overlook!',
      prompt: 'Complete the color steps: 1, 2, 3, ... What comes next?',
      hint: 'Count up one more after 3!',
      celebration: 'Four! The Rainbow Prism bursts open!',
      xpReward: 30,
      starReward: 2,
      morphReward: 7,
      visual: { kind: 'pattern', patternSeq: [1, 2, 3, null] },
      correctChoice: 4,
      candidates: [2, 3, 4, 5],
      skillTag: 'Counting Sequence',
    },
    {
      title: 'Garden Crown Lock',
      greeting: 'A golden chest hides among the Rectangle Gardens!',
      prompt: 'Count all the shiny garden gems on the lid!',
      hint: 'Three on top and three below: 1, 2, 3, 4, 5, 6!',
      celebration: 'Six gems! Garden Crown unlocked!',
      xpReward: 30,
      starReward: 2,
      morphReward: 4,
      visual: { kind: 'counting', totalNum: 6 },
      correctChoice: 6,
      candidates: [4, 5, 6],
      choiceCount: 3,
      skillTag: 'Counting to 6',
    },
  ],

  'builder-4-6': [
    {
      title: 'Meadow Treasure Bond',
      greeting: 'Unlock Meadow Treasure with a Number Bond to 10!',
      prompt: '3 blocks are inside. How many more fill up 10? 3 + ? = 10',
      hint: 'Count up from 3 to 10!',
      celebration: '3 + 7 = 10! Rainbow treasure unlocked!',
      xpReward: 40,
      starReward: 3,
      morphReward: 7,
      visual: {
        kind: 'number-bond',
        totalNum: 10,
        leftNum: 3,
        parts: [3],
      },
      correctChoice: 7,
      candidates: [5, 6, 7, 8],
      skillTag: 'Number Bonds to 10',
    },
    {
      title: 'Square Secret Subtraction',
      greeting: 'Crack the Square Secret code!',
      prompt: 'Start with 8 blocks and take away 3. What is 8 − 3?',
      hint: 'Count down 3 from 8: 7, 6, ...!',
      celebration: '8 − 3 = 5! Square Secret opened!',
      xpReward: 40,
      starReward: 3,
      morphReward: 5,
      visual: { kind: 'equation-blocks', leftNum: 8, rightNum: 3, totalNum: 5 },
      correctChoice: 5,
      candidates: [4, 5, 6, 7],
      skillTag: 'Subtraction within 10',
    },
    {
      title: 'Starlight Vault Pattern',
      greeting: 'Follow the +2 rhythm lock on Starlight Vault!',
      prompt: '2, 4, 6, ... Which number unlocks the vault?',
      hint: 'Add 2 more onto 6!',
      celebration: '2, 4, 6, 8! Octoblock energy unlocked!',
      xpReward: 40,
      starReward: 3,
      morphReward: 8,
      visual: { kind: 'pattern', patternSeq: [2, 4, 6, null] },
      correctChoice: 8,
      candidates: [7, 8, 9, 10],
      skillTag: 'Skip Pattern +2',
    },
    {
      title: 'Dice Cache Addition',
      greeting: 'Add the two lucky rolls to open Dice Cache!',
      prompt: '5 blocks plus 4 blocks equals how many? 5 + 4 = ?',
      hint: 'One less than 10!',
      celebration: '5 + 4 = 9! Nine square blocks unlocked!',
      xpReward: 40,
      starReward: 3,
      morphReward: 9,
      visual: { kind: 'equation-blocks', leftNum: 5, rightNum: 4, totalNum: 9 },
      correctChoice: 9,
      candidates: [7, 8, 9, 10],
      skillTag: 'Addition within 10',
    },
    {
      title: 'Rainbow Prism Ten-Frame',
      greeting: 'Fill the other half of the Rainbow Ten-Frame!',
      prompt: '5 rainbow blocks are lit. How many more to make 10?',
      hint: 'Half of 10 is 5, so the other half is...',
      celebration: '5 + 5 = 10! Rainbow Prism glows bright!',
      xpReward: 40,
      starReward: 3,
      morphReward: 7,
      visual: {
        kind: 'ten-frame',
        leftNum: 5,
        targetNum: 10,
        totalNum: 10,
      },
      correctChoice: 5,
      candidates: [3, 4, 5, 6],
      skillTag: 'Ten-Frame Bonds',
    },
    {
      title: 'Garden Crown Sum',
      greeting: 'Solve the Garden Crown lock!',
      prompt: 'Seven plus Three blossoms! What is 7 + 3?',
      hint: 'Seven and Three always team up to make Ten!',
      celebration: '7 + 3 = 10! Crown jewels unlocked!',
      xpReward: 40,
      starReward: 3,
      morphReward: 10,
      visual: { kind: 'equation-blocks', leftNum: 7, rightNum: 3, totalNum: 10 },
      correctChoice: 10,
      candidates: [8, 9, 10, 11],
      skillTag: 'Number Bonds to 10',
    },
  ],

  'master-6-8': [
    {
      title: 'Meadow Eleven Vault',
      greeting: 'Crack the place-value lock on Meadow Treasure!',
      prompt: '1 Ten plus 1 One equals which football-loving Numberblock? 10 + 1 = ?',
      hint: 'Count one past 10!',
      celebration: '10 + 1 = 11! Goal! Treasure unlocked!',
      xpReward: 50,
      starReward: 3,
      morphReward: 11,
      visual: { kind: 'place-value', leftNum: 10, rightNum: 1, totalNum: 11 },
      correctChoice: 11,
      candidates: [10, 11, 12, 13],
      skillTag: 'Place Value',
    },
    {
      title: 'Square Secret 3×3',
      greeting: 'A neat 3-by-3 square seal protects this chest!',
      prompt: '3 rows of 3 blocks — what is 3 × 3?',
      hint: 'Count by 3s three times: 3, 6, ...!',
      celebration: '3 × 3 = 9! Square Secret unlocked!',
      xpReward: 50,
      starReward: 3,
      morphReward: 9,
      visual: { kind: 'array-grid', rows: 3, cols: 3, totalNum: 9 },
      correctChoice: 9,
      candidates: [6, 8, 9, 12],
      skillTag: 'Square Arrays',
    },
    {
      title: 'Starlight Fair Share',
      greeting: 'Share the 15 starlight crystals equally across 5 slots!',
      prompt: 'What is 15 ÷ 5?',
      hint: '5 × ? = 15!',
      celebration: '15 ÷ 5 = 3! Starlight Vault unlocked!',
      xpReward: 50,
      starReward: 3,
      morphReward: 15,
      visual: {
        kind: 'fair-share',
        totalNum: 15,
        rightNum: 5,
        leftNum: 3,
        parts: [3, 3, 3, 3, 3],
      },
      correctChoice: 3,
      candidates: [2, 3, 4, 5],
      skillTag: 'Fair Sharing Division',
    },
    {
      title: 'Dice Cache Factor Grid',
      greeting: 'Two rows of 6 lucky dice lock this chest!',
      prompt: 'What is 2 × 6?',
      hint: 'Double 6!',
      celebration: '2 × 6 = 12! Dice Cache unlocked!',
      xpReward: 50,
      starReward: 3,
      morphReward: 12,
      visual: { kind: 'array-grid', rows: 2, cols: 6, totalNum: 12 },
      correctChoice: 12,
      candidates: [8, 10, 12, 14],
      skillTag: 'Multiplication Arrays',
    },
    {
      title: 'Rainbow Eighteen Code',
      greeting: 'Combine 1 Ten and 8 Ones to unlock the Rainbow Prism!',
      prompt: 'What number is 10 + 8?',
      hint: '1 Ten and 8 Ones makes...',
      celebration: '10 + 8 = 18! Speed-bolt sparkle!',
      xpReward: 50,
      starReward: 3,
      morphReward: 18,
      visual: { kind: 'place-value', leftNum: 10, rightNum: 8, totalNum: 18 },
      correctChoice: 18,
      candidates: [15, 17, 18, 20],
      skillTag: 'Place Value',
    },
    {
      title: 'Garden Crown 4×5',
      greeting: 'The grand finale chest in Rectangle Gardens!',
      prompt: '4 rows of 5 golden blocks! What is 4 × 5?',
      hint: 'Count by 5s four times: 5, 10, 15, ...!',
      celebration: '4 × 5 = 20! Twenty Champion Crown unlocked!',
      xpReward: 50,
      starReward: 3,
      morphReward: 20,
      visual: { kind: 'array-grid', rows: 4, cols: 5, totalNum: 20 },
      correctChoice: 20,
      candidates: [12, 15, 18, 20],
      skillTag: 'Multiplication Arrays',
    },
  ],
};

export function generateNpcPuzzle(
  npcId: ExploreNpcId,
  level: EducationLevel,
  variantIndex = 0
): ExplorePuzzle {
  const spec = EXPLORE_NPCS.find((n) => n.id === npcId) ?? EXPLORE_NPCS[0];
  const pool = NPC_PUZZLES[npcId][level];
  const safeVariant =
    ((Math.round(variantIndex) % pool.length) + pool.length) % pool.length;
  const tpl = pool[safeVariant];
  const skillKey = resolveSkillKey(tpl);
  const interactive = resolveInteractiveMeta(tpl);

  return {
    id: `${npcId}-${level}-${safeVariant}`,
    title: tpl.title,
    npcId,
    speakerNumber: spec.numberId,
    speakerName: spec.name,
    greeting: tpl.greeting,
    prompt: tpl.prompt,
    hint: tpl.hint,
    celebration: tpl.celebration,
    xpReward: tpl.xpReward,
    starReward: tpl.starReward,
    morphReward: tpl.morphReward,
    visual: tpl.visual,
    choices: buildOrderedChoices(
      tpl.correctChoice,
      tpl.candidates,
      tpl.choiceCount ?? 4
    ),
    correctChoice: tpl.correctChoice,
    educationLevel: level,
    skillTag: tpl.skillTag,
    skillKey,
    interactiveMode: interactive.interactiveMode,
    ...(interactive.manipulativeTarget !== undefined
      ? { manipulativeTarget: interactive.manipulativeTarget }
      : {}),
  };
}

export function pickAdaptiveNpcPuzzle(
  npcId: ExploreNpcId,
  level: EducationLevel,
  variantIndex = 0,
  weakestSkill?: MathSkillKey | null
): ExplorePuzzle {
  const primary = generateNpcPuzzle(npcId, level, variantIndex);
  if (!weakestSkill || primary.skillKey === weakestSkill) {
    return primary;
  }
  const alternate = generateNpcPuzzle(npcId, level, variantIndex + 1);
  if (alternate.skillKey === weakestSkill) {
    return alternate;
  }
  return primary;
}

export function generateChestPuzzle(
  chestIndex: number,
  level: EducationLevel
): ExplorePuzzle {
  const safeIdx =
    ((Math.round(chestIndex) % EXPLORE_CHEST_SPOTS.length) +
      EXPLORE_CHEST_SPOTS.length) %
    EXPLORE_CHEST_SPOTS.length;
  const chestSpot = EXPLORE_CHEST_SPOTS[safeIdx];
  const chestSpeakers: NumberblockId[] = [1, 4, 5, 6, 7, 12];
  const speakerNumber = chestSpeakers[safeIdx] ?? 4;

  const pool = CHEST_PUZZLES[level];
  const tpl = pool[safeIdx % pool.length];
  const skillKey = resolveSkillKey(tpl);
  const interactive = resolveInteractiveMeta(tpl);

  return {
    id: `${chestSpot.id}-${level}`,
    title: tpl.title,
    npcId: 'chest',
    speakerNumber,
    speakerName: chestSpot.title,
    greeting: tpl.greeting,
    prompt: tpl.prompt,
    hint: tpl.hint,
    celebration: tpl.celebration,
    xpReward: tpl.xpReward,
    starReward: tpl.starReward,
    morphReward: tpl.morphReward,
    visual: tpl.visual,
    choices: buildOrderedChoices(
      tpl.correctChoice,
      tpl.candidates,
      tpl.choiceCount ?? 4
    ),
    correctChoice: tpl.correctChoice,
    educationLevel: level,
    skillTag: tpl.skillTag,
    skillKey,
    interactiveMode: interactive.interactiveMode,
    ...(interactive.manipulativeTarget !== undefined
      ? { manipulativeTarget: interactive.manipulativeTarget }
      : {}),
  };
}

const REALM_SHRINE_PUZZLES: Record<
  string,
  Record<EducationLevel, PuzzleTemplate>
> = {
  'shrine-one-1': {
    'explorer-2-4': {
      title: 'Count One!',
      greeting: 'Welcome to One\'s Meadow Isle! Look at the shiny single trophy block.',
      prompt: 'How many blocks make Number One?',
      hint: 'Just count the single red block: 1!',
      celebration: 'Yes! One single wonderful block!',
      xpReward: 40,
      starReward: 2,
      visual: { kind: 'counting', totalNum: 1 },
      correctChoice: 1,
      candidates: [1, 2, 3],
      choiceCount: 3,
      skillTag: 'Number 1 Identity',
      skillKey: 'counting',
    },
    'builder-4-6': {
      title: 'Add One More!',
      greeting: 'One loves helping other Numberblocks step up by +1!',
      prompt: 'What is 4 + 1 more?',
      hint: 'Start at 4 and jump 1 step forward: 4... 5!',
      celebration: '4 + 1 = 5! Adding 1 always gives the next number!',
      xpReward: 50,
      starReward: 3,
      visual: { kind: 'equation-blocks', leftNum: 4, rightNum: 1, totalNum: 5 },
      correctChoice: 5,
      candidates: [3, 4, 5, 6],
      skillTag: 'Add 1 (+1)',
      skillKey: 'add-sub',
    },
    'master-6-8': {
      title: 'One Times Nine',
      greeting: 'One’s Magic Mirror keeps any number just the same when you multiply by 1!',
      prompt: 'What is 1 row of 9 blocks (1 × 9)?',
      hint: '1 group of 9 blocks is still... 9!',
      celebration: '1 × 9 = 9! Multiplying by 1 keeps every number true!',
      xpReward: 65,
      starReward: 4,
      visual: { kind: 'array-grid', rows: 1, cols: 9, totalNum: 9 },
      correctChoice: 9,
      candidates: [1, 8, 9, 10],
      skillTag: 'Times One (×1)',
      skillKey: 'multiplication-arrays',
    },
  },
  'shrine-one-2': {
    'explorer-2-4': {
      title: 'Take Away One',
      greeting: 'Two is sharing a red block with One!',
      prompt: 'If 2 steps down by 1 (2 − 1), who is left?',
      hint: 'Cover 1 of the 2 blocks: 1 block left!',
      celebration: '2 − 1 = 1! Welcome back, One!',
      xpReward: 40,
      starReward: 2,
      visual: { kind: 'equation-blocks', leftNum: 2, rightNum: -1, totalNum: 1 },
      correctChoice: 1,
      candidates: [1, 2, 3],
      choiceCount: 3,
      skillTag: 'Subtract 1 (−1)',
      skillKey: 'add-sub',
    },
    'builder-4-6': {
      title: 'One Less Than Seven',
      greeting: 'Rainbow Seven bumped off just 1 block!',
      prompt: 'What is 7 − 1?',
      hint: 'Count backwards 1 step from 7: 7... 6!',
      celebration: '7 − 1 = 6! One less than Seven is Six!',
      xpReward: 50,
      starReward: 3,
      visual: { kind: 'equation-blocks', leftNum: 7, rightNum: -1, totalNum: 6 },
      correctChoice: 6,
      candidates: [5, 6, 7, 8],
      skillTag: 'Subtract 1 (−1)',
      skillKey: 'add-sub',
    },
    'master-6-8': {
      title: 'Step Back 1 from 15',
      greeting: 'Super-Hush-Five Fifteen drops down 1 block!',
      prompt: 'What is 15 − 1?',
      hint: 'One less than 15 takes away 1 One: 10 + 4!',
      celebration: '15 − 1 = 14! Skateboarding Fourteen!',
      xpReward: 65,
      starReward: 4,
      visual: { kind: 'equation-blocks', leftNum: 15, rightNum: -1, totalNum: 14 },
      correctChoice: 14,
      candidates: [13, 14, 15, 16],
      skillTag: 'Subtract 1 (−1)',
      skillKey: 'add-sub',
    },
  },
  'shrine-one-3': {
    'explorer-2-4': {
      title: 'One + One',
      greeting: 'Two friendly Ones meet in the sunflower meadow!',
      prompt: 'What is 1 + 1?',
      hint: 'Count both red blocks together: 1, 2!',
      celebration: '1 + 1 = 2! Another friend joins Numberland!',
      xpReward: 40,
      starReward: 2,
      visual: { kind: 'equation-blocks', leftNum: 1, rightNum: 1, totalNum: 2 },
      correctChoice: 2,
      candidates: [1, 2, 3],
      choiceCount: 3,
      skillTag: 'Adding Ones',
      skillKey: 'add-sub',
    },
    'builder-4-6': {
      title: 'One Step at a Time',
      greeting: 'Look at the glowing 1-2-3 staircase!',
      prompt: 'What number comes right after 1, 2, 3... + 1 more?',
      hint: '3 + 1 = ...!',
      celebration: '4! Every number grows when you add One!',
      xpReward: 50,
      starReward: 3,
      visual: { kind: 'pattern', patternSeq: [1, 2, 3, null] },
      correctChoice: 4,
      candidates: [2, 3, 4, 5],
      skillTag: 'Counting +1 Pattern',
      skillKey: 'patterns',
    },
    'master-6-8': {
      title: 'Made of Ten Ones',
      greeting: 'Even Big Ten is built out of single Ones stacked tall!',
      prompt: 'Nine already has 9 Ones! How many more 1-blocks make 10 (9 + ___ = 10)?',
      hint: '9 plus just 1 more makes 10!',
      celebration: '9 + 1 = 10! Just One more completes Ten!',
      xpReward: 65,
      starReward: 4,
      visual: { kind: 'ten-frame', leftNum: 9, rightNum: 0, targetNum: 10 },
      correctChoice: 1,
      candidates: [1, 2, 5, 10],
      skillTag: 'Counting by Ones',
      skillKey: 'bonds-to-10',
    },
  },

  'shrine-three-1': {
    'explorer-2-4': {
      title: 'Juggler\'s Three Balls',
      greeting: 'Look! Three juggles bright yellow circus balls!',
      prompt: 'Count the juggling balls! How many are there?',
      hint: 'Tap each cube: 1, 2, 3!',
      celebration: '1, 2, 3! Three! Me!',
      xpReward: 40,
      starReward: 2,
      visual: { kind: 'counting', totalNum: 3 },
      correctChoice: 3,
      candidates: [2, 3, 4],
      choiceCount: 3,
      skillTag: 'Counting 3',
      skillKey: 'counting',
    },
    'builder-4-6': {
      title: 'Double Three!',
      greeting: 'Two circus performers of 3 join on stage!',
      prompt: 'What is 3 + 3?',
      hint: 'Count 3 blocks and 3 more: 1, 2, 3... 4, 5, 6!',
      celebration: '3 + 3 = 6! Dice Master Six joins the show!',
      xpReward: 55,
      starReward: 3,
      visual: { kind: 'equation-blocks', leftNum: 3, rightNum: 3, totalNum: 6 },
      correctChoice: 6,
      candidates: [5, 6, 7, 9],
      skillTag: 'Add with 3',
      skillKey: 'add-sub',
    },
    'master-6-8': {
      title: 'Three Threes Array',
      greeting: 'Three rows of 3 circus hoops shine under the big top!',
      prompt: 'What is 3 × 3?',
      hint: 'Count by 3s three times: 3, 6, 9!',
      celebration: '3 × 3 = 9! A Super Square of Threes!',
      xpReward: 70,
      starReward: 4,
      visual: { kind: 'array-grid', rows: 3, cols: 3, totalNum: 9 },
      correctChoice: 9,
      candidates: [6, 8, 9, 12],
      skillTag: 'Threes Arrays',
      skillKey: 'multiplication-arrays',
    },
  },
  'shrine-three-2': {
    'explorer-2-4': {
      title: '1-2-3 Circus Steps',
      greeting: 'Step up the yellow circus stairs!',
      prompt: 'What number comes next: 1, 2, ___?',
      hint: 'Count: One, Two... Three!',
      celebration: '1, 2, 3! Everybody look at Three!',
      xpReward: 40,
      starReward: 2,
      visual: { kind: 'pattern', patternSeq: [1, 2, null] },
      correctChoice: 3,
      candidates: [2, 3, 4],
      choiceCount: 3,
      skillTag: 'Pattern to 3',
      skillKey: 'patterns',
    },
    'builder-4-6': {
      title: 'Skip Count by 3s',
      greeting: 'Look at Three’s juggling pattern: 3, 6, 9...!',
      prompt: 'Which number comes next when counting by 3s: 3, 6, 9, ___?',
      hint: 'Add 3 to 9: 9, 10, 11, 12!',
      celebration: '3, 6, 9, 12! Twelve leaps onto the stage!',
      xpReward: 55,
      starReward: 3,
      visual: { kind: 'pattern', patternSeq: [3, 6, 9, null] },
      correctChoice: 12,
      candidates: [10, 11, 12, 15],
      skillTag: 'Skip Count by 3s',
      skillKey: 'patterns',
    },
    'master-6-8': {
      title: 'Three-Step Rocket',
      greeting: 'Higher skip counting by 3s in Circus Cove!',
      prompt: 'What comes next: 6, 9, 12, ___?',
      hint: 'Add 3 to 12: 12 + 3 = 15!',
      celebration: '6, 9, 12, 15! Super skip counting!',
      xpReward: 70,
      starReward: 4,
      visual: { kind: 'pattern', patternSeq: [6, 9, 12, null] },
      correctChoice: 15,
      candidates: [13, 14, 15, 18],
      skillTag: 'Skip Count by 3s',
      skillKey: 'patterns',
    },
  },
  'shrine-three-3': {
    'explorer-2-4': {
      title: 'Make 3 Together',
      greeting: 'One wants to grow up to be Three!',
      prompt: '1 + ___ = 3? How many blocks does One need?',
      hint: 'Start at 1 and count to 3: 2, 3 -> that is 2 blocks!',
      celebration: '1 + 2 = 3! Yay!',
      xpReward: 45,
      starReward: 2,
      visual: { kind: 'number-bond', totalNum: 3, leftNum: 1 },
      correctChoice: 2,
      candidates: [1, 2, 3],
      choiceCount: 3,
      skillTag: 'Bonds to 3',
      skillKey: 'bonds-to-10',
    },
    'builder-4-6': {
      title: 'Take Away 3',
      greeting: 'Nine drops 3 yellow juggling blocks!',
      prompt: 'What is 9 − 3?',
      hint: 'Count back 3 steps from 9: 8, 7, 6!',
      celebration: '9 − 3 = 6! Six Dice Master!',
      xpReward: 55,
      starReward: 3,
      visual: { kind: 'equation-blocks', leftNum: 9, rightNum: -3, totalNum: 6 },
      correctChoice: 6,
      candidates: [3, 5, 6, 7],
      skillTag: 'Subtract 3 (−3)',
      skillKey: 'add-sub',
    },
    'master-6-8': {
      title: 'Share 9 Among 3 Rings',
      greeting: 'Three Circus Rings each get the exact same number of blocks!',
      prompt: 'Share 9 blocks equally into 3 rings (9 ÷ 3)!',
      hint: '3 + 3 + 3 = 9! Put 3 blocks in each ring.',
      celebration: '9 ÷ 3 = 3! Fair circus sharing!',
      xpReward: 70,
      starReward: 4,
      visual: { kind: 'fair-share', totalNum: 9, rightNum: 3, leftNum: 3, parts: [3, 3, 3] },
      correctChoice: 3,
      candidates: [2, 3, 4, 6],
      skillTag: 'Divide by 3',
      skillKey: 'division-fair-share',
    },
  },

  'shrine-four-1': {
    'explorer-2-4': {
      title: 'Square Four Tower',
      greeting: 'Four loves square shapes with 4 sturdy blocks!',
      prompt: 'Count Four’s green square blocks! How many in a 2 × 2 square?',
      hint: 'Count all 4 green corners: 1, 2, 3, 4!',
      celebration: '2 × 2 = 4! Four on the floor!',
      xpReward: 45,
      starReward: 2,
      visual: { kind: 'counting', totalNum: 4 },
      correctChoice: 4,
      candidates: [3, 4, 5],
      choiceCount: 3,
      skillTag: 'Square Four',
      skillKey: 'counting',
    },
    'builder-4-6': {
      title: 'Four Plus Six Bond',
      greeting: 'Four stands inside the 10-frame fort!',
      prompt: '4 + ___ = 10? How many more blocks fill the 10-frame?',
      hint: 'Tap the empty spots after 4 to count to 10!',
      celebration: '4 + 6 = 10! Square Fortress powered up!',
      xpReward: 55,
      starReward: 3,
      visual: { kind: 'ten-frame', leftNum: 4, targetNum: 10 },
      correctChoice: 6,
      candidates: [4, 5, 6, 7],
      skillTag: 'Bonds to 10 with 4',
      skillKey: 'bonds-to-10',
    },
    'master-6-8': {
      title: 'Super Square 4×4',
      greeting: 'Four builds a giant 4-by-4 courtyard of squares!',
      prompt: 'What is 4 × 4?',
      hint: 'Count by 4s four times: 4, 8, 12, 16!',
      celebration: '4 × 4 = 16! Sixteen is a Super Square Party!',
      xpReward: 70,
      starReward: 4,
      visual: { kind: 'array-grid', rows: 4, cols: 4, totalNum: 16 },
      correctChoice: 16,
      candidates: [8, 12, 16, 20],
      skillTag: 'Square Numbers',
      skillKey: 'multiplication-arrays',
    },
  },
  'shrine-four-2': {
    'explorer-2-4': {
      title: 'Double Two Makes Four',
      greeting: 'Two green teams of 2 march into Square Fortress!',
      prompt: 'What is 2 + 2?',
      hint: '2 blocks plus 2 more makes 4!',
      celebration: '2 + 2 = 4! A neat 2×2 square!',
      xpReward: 45,
      starReward: 2,
      visual: { kind: 'equation-blocks', leftNum: 2, rightNum: 2, totalNum: 4 },
      correctChoice: 4,
      candidates: [3, 4, 5],
      choiceCount: 3,
      skillTag: 'Doubles to 4',
      skillKey: 'add-sub',
    },
    'builder-4-6': {
      title: 'Double Four = Octoblock!',
      greeting: 'Two Numberblock Fours combine into a super hero!',
      prompt: 'What is 4 + 4?',
      hint: '4 plus 4 more is 8!',
      celebration: '4 + 4 = 8! Octoblock to the rescue!',
      xpReward: 55,
      starReward: 3,
      visual: { kind: 'equation-blocks', leftNum: 4, rightNum: 4, totalNum: 8 },
      correctChoice: 8,
      candidates: [6, 7, 8, 9],
      skillTag: 'Double Four',
      skillKey: 'add-sub',
    },
    'master-6-8': {
      title: 'Take Away 4 from 16',
      greeting: 'Sixteen opens a square gate by removing 4 blocks!',
      prompt: 'What is 16 − 4?',
      hint: 'Take away 4 from 16: 16, 15, 14, 13, 12!',
      celebration: '16 − 4 = 12! Twelve is 3 × 4!',
      xpReward: 70,
      starReward: 4,
      visual: { kind: 'equation-blocks', leftNum: 16, rightNum: -4, totalNum: 12 },
      correctChoice: 12,
      candidates: [10, 11, 12, 14],
      skillTag: 'Subtract 4 (−4)',
      skillKey: 'add-sub',
    },
  },
  'shrine-four-3': {
    'explorer-2-4': {
      title: 'Fill to Four!',
      greeting: 'Help build Four on the fortress wall!',
      prompt: '2 + ___ = 4? Tap empty spots to complete 4!',
      hint: 'Start at 2 and add 2 more to reach 4!',
      celebration: '2 + 2 = 4! Square perfection!',
      xpReward: 45,
      starReward: 2,
      visual: { kind: 'number-bond', totalNum: 4, leftNum: 2 },
      correctChoice: 2,
      candidates: [1, 2, 3],
      choiceCount: 3,
      skillTag: 'Bonds to 4',
      skillKey: 'bonds-to-10',
    },
    'builder-4-6': {
      title: 'Four Left Behind',
      greeting: 'Eight blocks split in half cleanly!',
      prompt: 'What is 8 − 4?',
      hint: 'Half of 8 is 4!',
      celebration: '8 − 4 = 4! Just Four left!',
      xpReward: 55,
      starReward: 3,
      visual: { kind: 'equation-blocks', leftNum: 8, rightNum: -4, totalNum: 4 },
      correctChoice: 4,
      candidates: [2, 3, 4, 6],
      skillTag: 'Subtract 4 (−4)',
      skillKey: 'add-sub',
    },
    'master-6-8': {
      title: 'Share 12 Into 4 Turrets',
      greeting: 'Four’s Castle has 4 corner turrets! Split 12 blocks fairly!',
      prompt: 'What is 12 ÷ 4?',
      hint: 'Deal 12 blocks equally across 4 turrets: 3 in each!',
      celebration: '12 ÷ 4 = 3! Every turret gets 3!',
      xpReward: 70,
      starReward: 4,
      visual: { kind: 'fair-share', totalNum: 12, rightNum: 4, leftNum: 3, parts: [3, 3, 3, 3] },
      correctChoice: 3,
      candidates: [2, 3, 4, 6],
      skillTag: 'Divide by 4',
      skillKey: 'division-fair-share',
    },
  },

  'shrine-five-1': {
    'explorer-2-4': {
      title: 'Five Star Fingers',
      greeting: 'Five waves her sky-blue 5-point hand! High five!',
      prompt: 'How many glowing star blocks make Number Five?',
      hint: 'Count them: 1, 2, 3, 4, 5!',
      celebration: '1, 2, 3, 4, 5! High five!',
      xpReward: 45,
      starReward: 2,
      visual: { kind: 'counting', totalNum: 5 },
      correctChoice: 5,
      candidates: [3, 4, 5],
      choiceCount: 3,
      skillTag: 'Counting to 5',
      skillKey: 'counting',
    },
    'builder-4-6': {
      title: 'Complete High Five!',
      greeting: 'We have 3 star blocks on stage, heading to 5!',
      prompt: '3 + ___ = 5? How many more blocks make 5?',
      hint: 'Start at 3 and count up: 4, 5 — that is 2 more!',
      celebration: '3 + 2 = 5! Rock star high five!',
      xpReward: 55,
      starReward: 3,
      visual: { kind: 'ten-frame', leftNum: 3, targetNum: 5 },
      correctChoice: 2,
      candidates: [1, 2, 3, 4],
      skillTag: 'Bonds to 5',
      skillKey: 'bonds-to-10',
    },
    'master-6-8': {
      title: 'Three Fives Band',
      greeting: 'Three rows of 5 guitar blocks rock the atoll!',
      prompt: 'What is 3 × 5?',
      hint: 'Count by 5s three times: 5, 10, 15!',
      celebration: '3 × 5 = 15! Super-Hush-Five Quartet!',
      xpReward: 70,
      starReward: 4,
      visual: { kind: 'array-grid', rows: 3, cols: 5, totalNum: 15 },
      correctChoice: 15,
      candidates: [10, 12, 15, 20],
      skillTag: 'Fives Multiplication',
      skillKey: 'multiplication-arrays',
    },
  },
  'shrine-five-2': {
    'explorer-2-4': {
      title: 'Four and One Make Five',
      greeting: 'Four steps onto the stage and One hops up beside him!',
      prompt: 'What is 4 + 1?',
      hint: '4 and 1 more makes 5!',
      celebration: '4 + 1 = 5! Five shines bright!',
      xpReward: 45,
      starReward: 2,
      visual: { kind: 'equation-blocks', leftNum: 4, rightNum: 1, totalNum: 5 },
      correctChoice: 5,
      candidates: [4, 5, 6],
      choiceCount: 3,
      skillTag: 'Adding to 5',
      skillKey: 'add-sub',
    },
    'builder-4-6': {
      title: 'Five Plus Five!',
      greeting: 'Two Fives give each other a gigantic double high-five!',
      prompt: 'What is 5 + 5?',
      hint: 'Two hands of 5 fingers make... 10!',
      celebration: '5 + 5 = 10! Double High Five = Ten!',
      xpReward: 55,
      starReward: 3,
      visual: { kind: 'equation-blocks', leftNum: 5, rightNum: 5, totalNum: 10 },
      correctChoice: 10,
      candidates: [8, 9, 10, 12],
      skillTag: '5 + 5 = 10',
      skillKey: 'bonds-to-10',
    },
    'master-6-8': {
      title: 'Count by Fives to 20',
      greeting: 'Follow the glowing star stepping stones: 5, 10, 15...!',
      prompt: 'What comes next when counting by 5s: 5, 10, 15, ___?',
      hint: '15 + 5 = 20!',
      celebration: '5, 10, 15, 20! Big Tango Twenty!',
      xpReward: 70,
      starReward: 4,
      visual: { kind: 'pattern', patternSeq: [5, 10, 15, null] },
      correctChoice: 20,
      candidates: [16, 18, 20, 25],
      skillTag: 'Skip Count by 5s',
      skillKey: 'patterns',
    },
  },
  'shrine-five-3': {
    'explorer-2-4': {
      title: 'Take Away One from Five',
      greeting: 'One guitar star hops down off Five’s stage!',
      prompt: 'What is 5 − 1?',
      hint: 'Start at 5 and step down 1!',
      celebration: '5 − 1 = 4!',
      xpReward: 45,
      starReward: 2,
      visual: { kind: 'equation-blocks', leftNum: 5, rightNum: -1, totalNum: 4 },
      correctChoice: 4,
      candidates: [3, 4, 5],
      choiceCount: 3,
      skillTag: 'Subtract from 5',
      skillKey: 'add-sub',
    },
    'builder-4-6': {
      title: 'Minus Five Star',
      greeting: 'Ten splits into two equal hands of 5!',
      prompt: 'What is 10 − 5?',
      hint: 'If 5 + 5 = 10, then 10 − 5 leaves... 5!',
      celebration: '10 − 5 = 5! High five!',
      xpReward: 55,
      starReward: 3,
      visual: { kind: 'equation-blocks', leftNum: 10, rightNum: -5, totalNum: 5 },
      correctChoice: 5,
      candidates: [4, 5, 6, 7],
      skillTag: 'Subtract 5 (−5)',
      skillKey: 'add-sub',
    },
    'master-6-8': {
      title: 'Share 15 Among 5 Fans',
      greeting: 'Fifteen shares 15 glowing star picks fairly with 5 fans!',
      prompt: 'What is 15 ÷ 5?',
      hint: 'Count by 5s to 15 (5, 10, 15) — 3 for each fan!',
      celebration: '15 ÷ 5 = 3! Every fan gets 3!',
      xpReward: 70,
      starReward: 4,
      visual: { kind: 'fair-share', totalNum: 15, rightNum: 5, leftNum: 3, parts: [3, 3, 3, 3, 3] },
      correctChoice: 3,
      candidates: [2, 3, 4, 5],
      skillTag: 'Divide by 5',
      skillKey: 'division-fair-share',
    },
  },

  'shrine-six-1': {
    'explorer-2-4': {
      title: 'Lucky Six Dice',
      greeting: 'Six loves rolling big indigo dice in Six’s Dice Kingdom!',
      prompt: 'Count the dots on this giant die! How many?',
      hint: 'Two columns of 3 dots: 1, 2, 3, 4, 5, 6!',
      celebration: 'Six! Roll the dice, twice as nice!',
      xpReward: 45,
      starReward: 2,
      visual: { kind: 'subitize-dice', totalNum: 6 },
      correctChoice: 6,
      candidates: [4, 5, 6],
      choiceCount: 3,
      skillTag: 'Subitize 6',
      skillKey: 'subitizing',
    },
    'builder-4-6': {
      title: 'Two Sixes Rolled!',
      greeting: 'Wow — double sixes rolled across Dice Plaza!',
      prompt: 'What is 6 + 6?',
      hint: 'Count both 6 dice: 6... 7, 8, 9, 10, 11, 12!',
      celebration: '6 + 6 = 12! Twelve is twice Six!',
      xpReward: 55,
      starReward: 3,
      visual: { kind: 'subitize-dice', leftNum: 6, rightNum: 6, totalNum: 12 },
      correctChoice: 12,
      candidates: [10, 11, 12, 14],
      skillTag: 'Double Six',
      skillKey: 'add-sub',
    },
    'master-6-8': {
      title: 'Six Times Three Array',
      greeting: 'Six lines up 3 rows of 6 lucky dice blocks!',
      prompt: 'What is 3 × 6?',
      hint: 'Count by 6s: 6, 12, 18!',
      celebration: '3 × 6 = 18! Super Speedy Eighteen!',
      xpReward: 70,
      starReward: 4,
      visual: { kind: 'array-grid', rows: 3, cols: 6, totalNum: 18 },
      correctChoice: 18,
      candidates: [12, 15, 18, 20],
      skillTag: 'Sixes Arrays',
      skillKey: 'multiplication-arrays',
    },
  },
  'shrine-six-2': {
    'explorer-2-4': {
      title: 'Two Threes Make Six',
      greeting: 'Pair two dice showing 3 dots each!',
      prompt: 'What is 3 + 3?',
      hint: '3 dots plus 3 dots = 6!',
      celebration: '3 + 3 = 6! Even number Six!',
      xpReward: 45,
      starReward: 2,
      visual: { kind: 'subitize-dice', leftNum: 3, rightNum: 3, totalNum: 6 },
      correctChoice: 6,
      candidates: [5, 6, 7],
      choiceCount: 3,
      skillTag: 'Two Threes = 6',
      skillKey: 'subitizing',
    },
    'builder-4-6': {
      title: 'Bonds to Six',
      greeting: 'We rolled a 4, and we want to reach 6!',
      prompt: '4 + ___ = 6?',
      hint: 'Count on from 4: 5, 6 -> 2 more!',
      celebration: '4 + 2 = 6! Lucky roll!',
      xpReward: 55,
      starReward: 3,
      visual: { kind: 'number-bond', totalNum: 6, leftNum: 4 },
      correctChoice: 2,
      candidates: [1, 2, 3, 4],
      skillTag: 'Bonds to 6',
      skillKey: 'bonds-to-10',
    },
    'master-6-8': {
      title: 'Six Plus Four Bond',
      greeting: 'Six hops onto the 10-frame board!',
      prompt: '6 + ___ = 10?',
      hint: 'Fill the remaining empty slots after 6: 4 slots!',
      celebration: '6 + 4 = 10! Perfect 10-frame roll!',
      xpReward: 70,
      starReward: 4,
      visual: { kind: 'ten-frame', leftNum: 6, targetNum: 10 },
      correctChoice: 4,
      candidates: [3, 4, 5, 6],
      skillTag: 'Bonds to 10 with 6',
      skillKey: 'bonds-to-10',
    },
  },
  'shrine-six-3': {
    'explorer-2-4': {
      title: 'Six Minus Two',
      greeting: 'Six rolls away 2 orange blocks!',
      prompt: 'What is 6 − 2?',
      hint: 'Count down 2 steps from 6: 5, 4!',
      celebration: '6 − 2 = 4!',
      xpReward: 45,
      starReward: 2,
      visual: { kind: 'equation-blocks', leftNum: 6, rightNum: -2, totalNum: 4 },
      correctChoice: 4,
      candidates: [3, 4, 5],
      choiceCount: 3,
      skillTag: 'Subtract from 6',
      skillKey: 'add-sub',
    },
    'builder-4-6': {
      title: 'Take Away Six',
      greeting: 'Eleven steps back by 6 blocks!',
      prompt: 'What is 11 − 6?',
      hint: '6 + 5 = 11, so 11 − 6 = 5!',
      celebration: '11 − 6 = 5! Five shines through!',
      xpReward: 55,
      starReward: 3,
      visual: { kind: 'equation-blocks', leftNum: 11, rightNum: -6, totalNum: 5 },
      correctChoice: 5,
      candidates: [4, 5, 6, 7],
      skillTag: 'Subtract 6 (−6)',
      skillKey: 'add-sub',
    },
    'master-6-8': {
      title: 'Share 12 Into 6 Dice',
      greeting: 'Put an equal number of gems on all 6 dice faces!',
      prompt: 'What is 12 ÷ 6?',
      hint: 'Split 12 evenly into 6 equal spots: 2 each!',
      celebration: '12 ÷ 6 = 2! Two on every die!',
      xpReward: 70,
      starReward: 4,
      visual: { kind: 'fair-share', totalNum: 12, rightNum: 6, leftNum: 2, parts: [2, 2, 2, 2, 2, 2] },
      correctChoice: 2,
      candidates: [2, 3, 4, 6],
      skillTag: 'Divide by 6',
      skillKey: 'division-fair-share',
    },
  },

  'shrine-seven-1': {
    'explorer-2-4': {
      title: 'Rainbow Seven Colors',
      greeting: 'Count all the bright rainbow blocks from Red to Violet!',
      prompt: 'How many blocks make Lucky Seven?',
      hint: 'Count every rainbow block: 1, 2, 3, 4, 5, 6, 7!',
      celebration: '7 rainbow colors make Lucky Seven!',
      xpReward: 45,
      starReward: 2,
      visual: { kind: 'counting', totalNum: 7 },
      correctChoice: 7,
      candidates: [5, 6, 7],
      choiceCount: 3,
      skillTag: 'Counting to 7',
      skillKey: 'counting',
    },
    'builder-4-6': {
      title: 'Build Rainbow Seven',
      greeting: 'Five blue blocks welcome Two orange blocks!',
      prompt: 'What is 5 + 2?',
      hint: '5... 6, 7!',
      celebration: '5 + 2 = 7! Lucky Rainbow Seven!',
      xpReward: 55,
      starReward: 3,
      visual: { kind: 'equation-blocks', leftNum: 5, rightNum: 2, totalNum: 7 },
      correctChoice: 7,
      candidates: [6, 7, 8, 9],
      skillTag: '5 + 2 = 7',
      skillKey: 'add-sub',
    },
    'master-6-8': {
      title: 'Double Seven Rainbow',
      greeting: 'Two Lucky Sevens form a double rainbow!',
      prompt: 'What is 7 + 7?',
      hint: 'Double 7 is 10 + 4 = 14!',
      celebration: '7 + 7 = 14! Extreme Double Rainbow Fourteen!',
      xpReward: 70,
      starReward: 4,
      visual: { kind: 'equation-blocks', leftNum: 7, rightNum: 7, totalNum: 14 },
      correctChoice: 14,
      candidates: [12, 13, 14, 15],
      skillTag: 'Double Seven',
      skillKey: 'add-sub',
    },
  },
  'shrine-seven-2': {
    'explorer-2-4': {
      title: 'Six Plus One Rainbow',
      greeting: 'Six adds one violet crown block to reach Seven!',
      prompt: 'What is 6 + 1?',
      hint: '6 and 1 more is 7!',
      celebration: '6 + 1 = 7!',
      xpReward: 45,
      starReward: 2,
      visual: { kind: 'equation-blocks', leftNum: 6, rightNum: 1, totalNum: 7 },
      correctChoice: 7,
      candidates: [6, 7, 8],
      choiceCount: 3,
      skillTag: 'Make 7',
      skillKey: 'add-sub',
    },
    'builder-4-6': {
      title: 'Seven Bond to Ten',
      greeting: 'Fill the rainbow 10-frame starting with 7 colors!',
      prompt: '7 + ___ = 10?',
      hint: 'Tap the 3 empty squares after 7 to fill 10!',
      celebration: '7 + 3 = 10! Rainbow Bond Champion!',
      xpReward: 55,
      starReward: 3,
      visual: { kind: 'ten-frame', leftNum: 7, targetNum: 10 },
      correctChoice: 3,
      candidates: [2, 3, 4, 5],
      skillTag: '7 + 3 = 10',
      skillKey: 'bonds-to-10',
    },
    'master-6-8': {
      title: 'Seven Plus Eight Bridge',
      greeting: 'Lucky Seven teams up with Octoblock Eight!',
      prompt: 'What is 7 + 8?',
      hint: '7 + 7 = 14, plus 1 more makes 15!',
      celebration: '7 + 8 = 15! Super-Hush-Five Fifteen!',
      xpReward: 70,
      starReward: 4,
      visual: { kind: 'equation-blocks', leftNum: 7, rightNum: 8, totalNum: 15 },
      correctChoice: 15,
      candidates: [13, 14, 15, 16],
      skillTag: 'Near-Doubles with 7',
      skillKey: 'add-sub',
    },
  },
  'shrine-seven-3': {
    'explorer-2-4': {
      title: 'Six Under Seven',
      greeting: 'Seven gently removes 1 rainbow crystal!',
      prompt: 'What is 7 − 1?',
      hint: 'Step back 1 from 7: 6!',
      celebration: '7 − 1 = 6!',
      xpReward: 45,
      starReward: 2,
      visual: { kind: 'equation-blocks', leftNum: 7, rightNum: -1, totalNum: 6 },
      correctChoice: 6,
      candidates: [5, 6, 7],
      choiceCount: 3,
      skillTag: 'Subtract from 7',
      skillKey: 'add-sub',
    },
    'builder-4-6': {
      title: 'Ten Take Away Seven',
      greeting: 'Ten lets Lucky Seven lead the rainbow parade!',
      prompt: 'What is 10 − 7?',
      hint: '7 + 3 = 10, so 10 − 7 leaves 3!',
      celebration: '10 − 7 = 3! Three pops out!',
      xpReward: 55,
      starReward: 3,
      visual: { kind: 'equation-blocks', leftNum: 10, rightNum: -7, totalNum: 3 },
      correctChoice: 3,
      candidates: [2, 3, 4, 5],
      skillTag: 'Subtract 7 (−7)',
      skillKey: 'add-sub',
    },
    'master-6-8': {
      title: 'Seventeen Minus Seven',
      greeting: 'Artistic Seventeen paints with a Ten and a Seven!',
      prompt: 'What is 17 − 7?',
      hint: 'Take away the 7 Ones from 10 + 7 -> just 10 left!',
      celebration: '17 − 7 = 10! Clean Place-Value Ten!',
      xpReward: 70,
      starReward: 4,
      visual: { kind: 'equation-blocks', leftNum: 17, rightNum: -7, totalNum: 10 },
      correctChoice: 10,
      candidates: [7, 10, 11, 14],
      skillTag: 'Subtract 7 from Teen',
      skillKey: 'place-value',
    },
  },

  'shrine-ten-1': {
    'explorer-2-4': {
      title: 'Count All Ten!',
      greeting: 'Ten fuels up her shiny red-bordered space rocket!',
      prompt: 'Ten has 5 fuel blocks loaded. How many more make 10 (5 + ___ = 10)?',
      hint: 'Tap the empty spots to fill 10: 1, 2, 3, 4, 5!',
      celebration: '5 + 5 = 10! Rocket ready!',
      xpReward: 45,
      starReward: 2,
      visual: { kind: 'ten-frame', leftNum: 5, targetNum: 10 },
      correctChoice: 5,
      candidates: [3, 4, 5],
      choiceCount: 3,
      skillTag: 'Make 10 Fuel',
      skillKey: 'bonds-to-10',
    },
    'builder-4-6': {
      title: 'Seven Needs Three for Ten',
      greeting: 'Load the last fuel cells into Ten’s Rocket!',
      prompt: '7 + ___ = 10?',
      hint: 'Count the empty slots: 1, 2, 3!',
      celebration: '7 + 3 = 10! Fuel tanks full!',
      xpReward: 55,
      starReward: 3,
      visual: { kind: 'ten-frame', leftNum: 7, targetNum: 10 },
      correctChoice: 3,
      candidates: [2, 3, 4, 5],
      skillTag: 'Bonds to 10',
      skillKey: 'bonds-to-10',
    },
    'master-6-8': {
      title: 'Two Tens Make Twenty!',
      greeting: 'Twin Rockets of 10 ignite side by side!',
      prompt: 'What is 10 + 10?',
      hint: '2 Tens and 0 Ones makes... 20!',
      celebration: '10 + 10 = 20! Twenty liftoff!',
      xpReward: 70,
      starReward: 4,
      visual: { kind: 'place-value', leftNum: 10, rightNum: 10, totalNum: 20 },
      correctChoice: 20,
      candidates: [15, 18, 20, 22],
      skillTag: 'Two Tens = 20',
      skillKey: 'place-value',
    },
  },
  'shrine-ten-2': {
    'explorer-2-4': {
      title: 'Nine Plus One Rocket',
      greeting: 'Nine sneezes right up to launch pad 10 with One’s help!',
      prompt: 'What is 9 + 1?',
      hint: '9... one more makes 10!',
      celebration: '9 + 1 = 10! Blast off!',
      xpReward: 45,
      starReward: 2,
      visual: { kind: 'equation-blocks', leftNum: 9, rightNum: 1, totalNum: 10 },
      correctChoice: 10,
      candidates: [8, 9, 10],
      choiceCount: 3,
      skillTag: '9 + 1 = 10',
      skillKey: 'add-sub',
    },
    'builder-4-6': {
      title: 'Countdown Subtract!',
      greeting: 'Ten stages a rocket booster separation!',
      prompt: 'What is 10 − 4?',
      hint: '6 + 4 = 10, so 10 − 4 = 6!',
      celebration: '10 − 4 = 6! Smooth stage separation!',
      xpReward: 55,
      starReward: 3,
      visual: { kind: 'equation-blocks', leftNum: 10, rightNum: -4, totalNum: 6 },
      correctChoice: 6,
      candidates: [4, 5, 6, 7],
      skillTag: 'Subtract from 10',
      skillKey: 'add-sub',
    },
    'master-6-8': {
      title: 'Ten + Six Place Value',
      greeting: 'Dock 1 Ten with 6 yellow-indigo cargo blocks!',
      prompt: 'What number is 10 + 6?',
      hint: '1 Ten and 6 Ones makes Sixteen (16)!',
      celebration: '10 + 6 = 16! Square Sixteen aboard!',
      xpReward: 70,
      starReward: 4,
      visual: { kind: 'place-value', leftNum: 10, rightNum: 6, totalNum: 16 },
      correctChoice: 16,
      candidates: [14, 15, 16, 17],
      skillTag: 'Place Value 10+6',
      skillKey: 'place-value',
    },
  },
  'shrine-ten-3': {
    'explorer-2-4': {
      title: 'Ten Countdown 10, 9, 8...',
      greeting: 'Check the launch bay 10-frame! 8 boosters are lit.',
      prompt: '8 + ___ = 10? How many more boosters do we need?',
      hint: 'Count the empty slots: 9, 10 — that is 2!',
      celebration: '8 + 2 = 10! Engines roaring!',
      xpReward: 45,
      starReward: 2,
      visual: { kind: 'ten-frame', leftNum: 8, targetNum: 10 },
      correctChoice: 2,
      candidates: [1, 2, 3],
      choiceCount: 3,
      skillTag: '8 + 2 = 10',
      skillKey: 'bonds-to-10',
    },
    'builder-4-6': {
      title: 'Ten Minus Three',
      greeting: 'Ten shares 3 fuel pods with Juggler Three!',
      prompt: 'What is 10 − 3?',
      hint: 'Count back 3 from 10: 9, 8, 7!',
      celebration: '10 − 3 = 7! Rainbow booster!',
      xpReward: 55,
      starReward: 3,
      visual: { kind: 'equation-blocks', leftNum: 10, rightNum: -3, totalNum: 7 },
      correctChoice: 7,
      candidates: [6, 7, 8, 9],
      skillTag: 'Subtract from 10',
      skillKey: 'add-sub',
    },
    'master-6-8': {
      title: 'Share 20 Between Two Rockets',
      greeting: 'Split 20 star fuel cells evenly into 2 twin rockets!',
      prompt: 'What is 20 ÷ 2?',
      hint: 'Half of 20 is 1 Ten = 10 in each rocket!',
      celebration: '20 ÷ 2 = 10! Both rockets loaded!',
      xpReward: 70,
      starReward: 4,
      visual: { kind: 'fair-share', totalNum: 20, rightNum: 2, leftNum: 10, parts: [10, 10] },
      correctChoice: 10,
      candidates: [5, 8, 10, 12],
      skillTag: 'Fair-Share Tens',
      skillKey: 'division-fair-share',
    },
  },

  'shrine-twelve-1': {
    'explorer-2-4': {
      title: 'Six + Six Garden',
      greeting: 'Twelve shows how two Sixes bloom together!',
      prompt: 'Count 3 blocks + 3 blocks in each garden bed! What is 3 + 3?',
      hint: 'Count both threes: 1, 2, 3, 4, 5, 6!',
      celebration: '3 + 3 = 6! Halfway to Twelve!',
      xpReward: 45,
      starReward: 2,
      visual: { kind: 'equation-blocks', leftNum: 3, rightNum: 3, totalNum: 6 },
      correctChoice: 6,
      candidates: [5, 6, 7],
      choiceCount: 3,
      skillTag: 'Doubles for Gardens',
      skillKey: 'add-sub',
    },
    'builder-4-6': {
      title: 'Twelve 3×4 Super Array',
      greeting: 'Twelve arranges 3 neat rows of 4 flower tiles!',
      prompt: 'How many flower blocks are in 3 rows of 4 (3 × 4)?',
      hint: 'Count by 4s three times: 4, 8, 12!',
      celebration: '3 × 4 = 12! I am a Super Rectangle!',
      xpReward: 60,
      starReward: 3,
      visual: { kind: 'array-grid', rows: 3, cols: 4, totalNum: 12 },
      correctChoice: 12,
      candidates: [8, 10, 12, 16],
      skillTag: 'Super Rectangle 3×4',
      skillKey: 'multiplication-arrays',
    },
    'master-6-8': {
      title: 'Two By Six Gardens',
      greeting: 'Reshape Twelve’s 12 flowers into 2 tall rows of 6!',
      prompt: 'What is 2 × 6?',
      hint: 'Same Super Rectangle 12 arranged as 2 × 6!',
      celebration: '2 × 6 = 12! Ray-tastic rectangle!',
      xpReward: 70,
      starReward: 4,
      visual: { kind: 'array-grid', rows: 2, cols: 6, totalNum: 12 },
      correctChoice: 12,
      candidates: [10, 12, 14, 16],
      skillTag: 'Super Rectangle 2×6',
      skillKey: 'multiplication-arrays',
    },
  },
  'shrine-twelve-2': {
    'explorer-2-4': {
      title: 'Add Two More!',
      greeting: 'Start with 4 blocks and grow 2 more flower buds!',
      prompt: 'What is 4 + 2?',
      hint: 'Count up 2 from 4: 5, 6!',
      celebration: '4 + 2 = 6!',
      xpReward: 45,
      starReward: 2,
      visual: { kind: 'equation-blocks', leftNum: 4, rightNum: 2, totalNum: 6 },
      correctChoice: 6,
      candidates: [5, 6, 7],
      choiceCount: 3,
      skillTag: 'Add 2 (+2)',
      skillKey: 'add-sub',
    },
    'builder-4-6': {
      title: 'Ten + Two Makes Twelve',
      greeting: 'Twelve is built from 1 Ten and 2 shiny orange Ones!',
      prompt: 'What is 10 + 2?',
      hint: '1 Ten and 2 Ones = 12!',
      celebration: '10 + 2 = 12! Super Rectangle Twelve!',
      xpReward: 60,
      starReward: 3,
      visual: { kind: 'place-value', leftNum: 10, rightNum: 2, totalNum: 12 },
      correctChoice: 12,
      candidates: [10, 11, 12, 14],
      skillTag: '10 + 2 = 12',
      skillKey: 'place-value',
    },
    'master-6-8': {
      title: 'Twelve Minus Five',
      greeting: 'Twelve sends 5 flower petals floating over the brook!',
      prompt: 'What is 12 − 5?',
      hint: '12 − 2 = 10, then 10 − 3 = 7!',
      celebration: '12 − 5 = 7! Seven blooms in the sun!',
      xpReward: 70,
      starReward: 4,
      visual: { kind: 'equation-blocks', leftNum: 12, rightNum: -5, totalNum: 7 },
      correctChoice: 7,
      candidates: [6, 7, 8, 9],
      skillTag: 'Subtract from 12',
      skillKey: 'add-sub',
    },
  },
  'shrine-twelve-3': {
    'explorer-2-4': {
      title: 'Grow to Twelve Pattern',
      greeting: 'Step up the sunny garden tiles by +2s!',
      prompt: 'What comes next: 2, 4, 6, ___?',
      hint: 'Count by 2s: 2, 4, 6, 8!',
      celebration: '2, 4, 6, 8! Octoblock garden!',
      xpReward: 45,
      starReward: 2,
      visual: { kind: 'pattern', patternSeq: [2, 4, 6, null] },
      correctChoice: 8,
      candidates: [7, 8, 9],
      choiceCount: 3,
      skillTag: 'Skip Count by 2s',
      skillKey: 'patterns',
    },
    'builder-4-6': {
      title: 'Half of Twelve',
      greeting: 'Split Twelve right down the middle (6 + ? = 12)!',
      prompt: 'What is 12 − 6?',
      hint: '6 + 6 = 12, so half of 12 is 6!',
      celebration: '12 − 6 = 6! Balanced symmetry!',
      xpReward: 60,
      starReward: 3,
      visual: { kind: 'equation-blocks', leftNum: 12, rightNum: -6, totalNum: 6 },
      correctChoice: 6,
      candidates: [4, 5, 6, 8],
      skillTag: 'Half of 12',
      skillKey: 'add-sub',
    },
    'master-6-8': {
      title: 'Share Twelve in 4 Beds',
      greeting: 'Plant all 12 flower blocks equally in 4 garden beds!',
      prompt: 'What is 12 ÷ 4?',
      hint: '4 rows of 3 make 12! Put 3 in every bed.',
      celebration: '12 ÷ 4 = 3! Every bed has 3 blooms!',
      xpReward: 70,
      starReward: 4,
      visual: { kind: 'fair-share', totalNum: 12, rightNum: 4, leftNum: 3, parts: [3, 3, 3, 3] },
      correctChoice: 3,
      candidates: [2, 3, 4, 6],
      skillTag: 'Divide 12 by 4',
      skillKey: 'division-fair-share',
    },
  },
};

export function generateRealmShrinePuzzle(
  shrineId: string,
  level: EducationLevel
): ExplorePuzzle {
  const shrine = EXPLORE_REALM_SHRINES.find((s) => s.id === shrineId) ?? EXPLORE_REALM_SHRINES[0];
  const realm = EXPLORE_REALM_BY_ID[shrine.realmId];
  const pool = REALM_SHRINE_PUZZLES[shrine.id] ?? REALM_SHRINE_PUZZLES['shrine-one-1'];
  const tpl = pool[level] ?? pool['builder-4-6'];
  const skillKey = resolveSkillKey(tpl);
  const interactive = resolveInteractiveMeta(tpl);

  return {
    id: `${shrine.id}-${level}`,
    title: tpl.title,
    npcId: 'shrine',
    realmId: realm.id,
    shrineId: shrine.id,
    speakerNumber: realm.numberId,
    speakerName: NUMBERBLOCK_SPECS[realm.numberId].name,
    greeting: tpl.greeting,
    prompt: tpl.prompt,
    hint: tpl.hint,
    celebration: tpl.celebration,
    xpReward: tpl.xpReward,
    starReward: tpl.starReward,
    morphReward: tpl.morphReward,
    visual: tpl.visual,
    choices: buildOrderedChoices(
      tpl.correctChoice,
      tpl.candidates,
      tpl.choiceCount ?? 4
    ),
    correctChoice: tpl.correctChoice,
    educationLevel: level,
    skillTag: tpl.skillTag,
    skillKey,
    interactiveMode: interactive.interactiveMode,
    ...(interactive.manipulativeTarget !== undefined
      ? { manipulativeTarget: interactive.manipulativeTarget }
      : {}),
  };
}
