import { StickerId, StickerSpec } from '../types/game';

const STORAGE_KEY = 'numberblock-rally-stickers-v1';

export const STICKER_CATALOG: StickerSpec[] = [
  {
    id: 'first-rally',
    title: 'Rally Rookie',
    subtitle: 'Finished your first Numberblock Rally!',
    badgeText: '1ST',
    color: '#29B6F6',
    accentColor: '#0277BD',
  },
  {
    id: 'count-to-five',
    title: 'High Five Counter',
    subtitle: 'Counted all the way up to 5!',
    badgeText: '5',
    color: '#29B6F6',
    accentColor: '#E53935',
  },
  {
    id: 'count-to-ten',
    title: 'Ten Out of Ten!',
    subtitle: 'Counted every number from 1 to 10!',
    badgeText: '10',
    color: '#FFFFFF',
    accentColor: '#E53935',
  },
  {
    id: 'four-wheel-drive',
    title: 'Four-Wheel Drive',
    subtitle: 'Raced with square buddy Four!',
    badgeText: '4',
    color: '#43A047',
    accentColor: '#1B5E20',
  },
  {
    id: 'friend-combiner',
    title: 'Maths Magic Pal',
    subtitle: 'Bumped friends to ADD blocks together!',
    badgeText: '+',
    color: '#AB47BC',
    accentColor: '#6A1B9A',
  },
  {
    id: 'ramp-jumper',
    title: 'Sky Hopper',
    subtitle: 'Leapt high off a wooden rally ramp!',
    badgeText: '★',
    color: '#FFB300',
    accentColor: '#E65100',
  },
  {
    id: 'blob-collector',
    title: 'Numberblob Pal',
    subtitle: 'Collected 10+ cheerful Numberblobs!',
    badgeText: '●',
    color: '#FB8C00',
    accentColor: '#E65100',
  },
  {
    id: 'double-dipper-hero',
    title: 'Double-Dipper Ace',
    subtitle: 'Conquered the famous Double-Dipper!',
    badgeText: '3+3',
    color: '#FDD835',
    accentColor: '#E53935',
  },
  {
    id: 'one-lifts-trophy',
    title: 'Only One!',
    subtitle: 'Lifted the golden trophy as One!',
    badgeText: '1',
    color: '#E53935',
    accentColor: '#FFD54F',
  },
  {
    id: 'ten-rocket-star',
    title: 'Rocket Ten',
    subtitle: 'Zoomed with 10 rocket wheels!',
    badgeText: '10★',
    color: '#EC407A',
    accentColor: '#880E4F',
  },
  {
    id: 'super-rectangle-twelve',
    title: 'Super Rectangle!',
    subtitle: 'Multiplied or shared with Twelve!',
    badgeText: '12',
    color: '#FB8C00',
    accentColor: '#E53935',
  },
  {
    id: 'twenty-champion',
    title: 'Twenty Champion',
    subtitle: 'Reached all the way to Twenty!',
    badgeText: '20',
    color: '#FFCC80',
    accentColor: '#E65100',
  },
  {
    id: 'rebuild-hero',
    title: 'Rebuild Hero',
    subtitle: 'Rebuilt your Numberblock at a Repair Arch!',
    badgeText: '+?',
    color: '#FF9800',
    accentColor: '#E65100',
  },
  {
    id: 'perfect-dodger',
    title: 'Perfect Dodger',
    subtitle: 'Cleared a Rebuild Arch with all blocks intact!',
    badgeText: '★!',
    color: '#26A69A',
    accentColor: '#00695C',
  },
  {
    id: 'numberland-explorer',
    title: 'Numberland Explorer',
    subtitle: 'Visited Numberland Island and befriended a Numberblock!',
    badgeText: '🗺️',
    color: '#29B6F6',
    accentColor: '#0277BD',
  },
  {
    id: 'quest-hero',
    title: 'Quest Hero',
    subtitle: 'Completed 5 Math RPG Quests across Numberland!',
    badgeText: '👑',
    color: '#AB47BC',
    accentColor: '#6A1B9A',
  },
  {
    id: 'pad-master',
    title: 'Weight Pad Master',
    subtitle: 'Unlocked a Numberland Weight Pad with the exact right Numberblock!',
    badgeText: '⚖️',
    color: '#26C6DA',
    accentColor: '#00838F',
  },
  {
    id: 'super-shaper',
    title: 'Super Rectangle Shaper',
    subtitle: 'Reshaped a composite Numberblock into a new array!',
    badgeText: '🔲',
    color: '#FF7043',
    accentColor: '#D84315',
  },
  {
    id: 'world-builder',
    title: 'Numberland World Builder',
    subtitle: 'Transformed 3 Numberland districts in 3D!',
    badgeText: '🏗️',
    color: '#66BB6A',
    accentColor: '#2E7D32',
  },
];

export const STICKER_MAP: Record<StickerId, StickerSpec> = STICKER_CATALOG.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<StickerId, StickerSpec>
);

export class StickerStore {
  private unlocked: Set<StickerId>;

  constructor() {
    this.unlocked = new Set<StickerId>();
    this.load();
  }

  private load(): void {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const id of parsed) {
          if (typeof id === 'string' && id in STICKER_MAP) {
            this.unlocked.add(id as StickerId);
          }
        }
      }
    } catch {
      // Ignore storage failures (e.g. private browsing)
    }
  }

  private save(): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(this.unlocked)));
    } catch {
      // Ignore storage failures
    }
  }

  public getUnlocked(): StickerId[] {
    return Array.from(this.unlocked);
  }

  public isUnlocked(id: StickerId): boolean {
    return this.unlocked.has(id);
  }

  public unlock(id: StickerId): boolean {
    if (this.unlocked.has(id)) return false;
    this.unlocked.add(id);
    this.save();
    return true;
  }

  public unlockMany(ids: StickerId[]): StickerId[] {
    const newlyUnlocked: StickerId[] = [];
    for (const id of ids) {
      if (!this.unlocked.has(id)) {
        this.unlocked.add(id);
        newlyUnlocked.push(id);
      }
    }
    if (newlyUnlocked.length > 0) {
      this.save();
    }
    return newlyUnlocked;
  }
}
