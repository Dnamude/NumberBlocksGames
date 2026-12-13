import {
  EducationLevel,
  ExploreNpcId,
  ExploreSaveData,
  MathProgressSummary,
  MathSkillKey,
  NumberblockId,
  SkillMasteryEntry,
} from '../types/game';

const PROGRESS_STORAGE_KEY = 'numberblock-rally-progress-v1';

export const MATH_SKILL_ORDER: MathSkillKey[] = [
  'counting',
  'subitizing',
  'bonds-to-10',
  'add-sub',
  'patterns',
  'multiplication-arrays',
  'division-fair-share',
  'place-value',
];

export const MATH_SKILL_META: Record<
  MathSkillKey,
  { label: string; ageBand: string; color: string }
> = {
  counting: {
    label: 'Counting 1–20',
    ageBand: 'Ages 2–4',
    color: '#E53935',
  },
  subitizing: {
    label: 'Subitizing & Dice',
    ageBand: 'Ages 2–5',
    color: '#FB8C00',
  },
  'bonds-to-10': {
    label: 'Bonds to 10 & Ten-Frames',
    ageBand: 'Ages 4–6',
    color: '#FDD835',
  },
  'add-sub': {
    label: 'Addition & Subtraction',
    ageBand: 'Ages 4–6',
    color: '#43A047',
  },
  patterns: {
    label: 'Number Patterns & Skip Counting',
    ageBand: 'Ages 3–6',
    color: '#29B6F6',
  },
  'multiplication-arrays': {
    label: 'Arrays & Multiplication',
    ageBand: 'Ages 6–8',
    color: '#7E57C2',
  },
  'division-fair-share': {
    label: 'Fair-Share Division',
    ageBand: 'Ages 6–8',
    color: '#EC407A',
  },
  'place-value': {
    label: 'Place Value (Tens & Ones)',
    ageBand: 'Ages 6–8',
    color: '#26A69A',
  },
};

const LEVEL_SKILL_PRIORITY: Record<EducationLevel, MathSkillKey[]> = {
  'explorer-2-4': ['counting', 'subitizing', 'patterns', 'add-sub'],
  'builder-4-6': ['bonds-to-10', 'add-sub', 'patterns', 'subitizing'],
  'master-6-8': ['multiplication-arrays', 'division-fair-share', 'place-value', 'bonds-to-10'],
};

function createEmptySkillEntry(): SkillMasteryEntry {
  return {
    attempts: 0,
    correct: 0,
    streak: 0,
    lastPracticedAt: 0,
    masteryPct: 0,
  };
}

function createDefaultSkills(): Record<MathSkillKey, SkillMasteryEntry> {
  return {
    counting: createEmptySkillEntry(),
    subitizing: createEmptySkillEntry(),
    'bonds-to-10': createEmptySkillEntry(),
    'add-sub': createEmptySkillEntry(),
    patterns: createEmptySkillEntry(),
    'multiplication-arrays': createEmptySkillEntry(),
    'division-fair-share': createEmptySkillEntry(),
    'place-value': createEmptySkillEntry(),
  };
}

function sanitizeStringArray(raw: unknown): string[] {
  return Array.isArray(raw)
    ? raw.filter((x): x is string => typeof x === 'string')
    : [];
}

function sanitizeAskedQuestionIds(raw: unknown): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return out;
  }
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof key === 'string' && Array.isArray(val)) {
      out[key] = val.filter((x): x is string => typeof x === 'string');
    }
  }
  return out;
}

function cloneAskedQuestionIds(
  src?: Record<string, string[]>
): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  if (!src) return out;
  for (const [key, val] of Object.entries(src)) {
    if (Array.isArray(val)) {
      out[key] = [...val];
    }
  }
  return out;
}

interface StoredProgressPayload {
  skills: Record<MathSkillKey, SkillMasteryEntry>;
  totalSolved: number;
  totalAttempts: number;
  islandSave: ExploreSaveData | null;
}

export class MathProgressStore {
  private skills: Record<MathSkillKey, SkillMasteryEntry> = createDefaultSkills();
  private totalSolved = 0;
  private totalAttempts = 0;
  private islandSave: ExploreSaveData | null = null;

  constructor() {
    this.load();
  }

  private load(): void {
    try {
      const raw = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<StoredProgressPayload>;
      if (parsed && typeof parsed === 'object') {
        const defaults = createDefaultSkills();
        if (parsed.skills && typeof parsed.skills === 'object') {
          for (const key of MATH_SKILL_ORDER) {
            const src = parsed.skills[key];
            if (src && typeof src === 'object') {
              const attempts = Math.max(0, Math.round(Number(src.attempts) || 0));
              const correct = Math.max(0, Math.min(attempts, Math.round(Number(src.correct) || 0)));
              const streak = Math.max(0, Math.round(Number(src.streak) || 0));
              const lastPracticedAt = Math.max(0, Number(src.lastPracticedAt) || 0);
              const masteryPct =
                typeof src.masteryPct === 'number'
                  ? Math.max(0, Math.min(100, Math.round(src.masteryPct)))
                  : attempts > 0
                    ? Math.round((correct / attempts) * 100)
                    : 0;
              defaults[key] = { attempts, correct, streak, lastPracticedAt, masteryPct };
            }
          }
        }
        this.skills = defaults;
        this.totalSolved = Math.max(0, Math.round(Number(parsed.totalSolved) || 0));
        this.totalAttempts = Math.max(this.totalSolved, Math.round(Number(parsed.totalAttempts) || 0));
        if (parsed.islandSave && typeof parsed.islandSave === 'object') {
          const s = parsed.islandSave;
          this.islandSave = {
            xp: Math.max(0, Math.round(Number(s.xp) || 0)),
            explorerLevel: Math.max(1, Math.round(Number(s.explorerLevel) || 1)),
            stars: Math.max(0, Math.round(Number(s.stars) || 0)),
            befriendedNpcs: sanitizeStringArray(s.befriendedNpcs) as ExploreNpcId[],
            completedQuestIds: sanitizeStringArray(s.completedQuestIds),
            openedChestIds: sanitizeStringArray(s.openedChestIds),
            activatedPadIds: sanitizeStringArray(s.activatedPadIds),
            transformedDistrictIds: sanitizeStringArray(s.transformedDistrictIds),
            collectedBlobIds: sanitizeStringArray(s.collectedBlobIds),
            lastNumberId: Math.max(
              1,
              Math.min(20, Math.round(Number(s.lastNumberId) || 4))
            ) as NumberblockId,
            unlockedRealmIds: sanitizeStringArray(
              s.unlockedRealmIds
            ) as ExploreSaveData['unlockedRealmIds'],
            completedShrineIds: sanitizeStringArray(s.completedShrineIds),
            askedQuestionIds: sanitizeAskedQuestionIds(s.askedQuestionIds),
            activatedRealmPads: sanitizeStringArray(s.activatedRealmPads),
            openedRealmChests: sanitizeStringArray(s.openedRealmChests),
          };
        }
      }
    } catch {
      // Ignore storage read failures in restricted contexts
    }
  }

  private save(): void {
    try {
      const payload: StoredProgressPayload = {
        skills: this.skills,
        totalSolved: this.totalSolved,
        totalAttempts: this.totalAttempts,
        islandSave: this.islandSave,
      };
      window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota/security errors
    }
  }

  public recordAttempt(skillKey: MathSkillKey, correct: boolean): void {
    const cur = this.skills[skillKey] ?? createEmptySkillEntry();
    const attempts = cur.attempts + 1;
    const right = cur.correct + (correct ? 1 : 0);
    const streak = correct ? cur.streak + 1 : 0;
    const rawAcc = attempts > 0 ? (right / attempts) * 100 : 0;
    // Blend raw accuracy with recency/streak confidence so mastered streaks reach 100 cleanly
    const targetPct = correct
      ? Math.min(100, Math.round(rawAcc * 0.72 + Math.min(100, 65 + streak * 10) * 0.28))
      : Math.max(10, Math.round(rawAcc * 0.85));
    const masteryPct =
      attempts === 1 ? (correct ? 85 : 25) : Math.max(0, Math.min(100, targetPct));

    this.skills[skillKey] = {
      attempts,
      correct: right,
      streak,
      lastPracticedAt: Date.now(),
      masteryPct,
    };
    this.totalAttempts += 1;
    if (correct) {
      this.totalSolved += 1;
    }
    this.save();
  }

  public getSkillMastery(skillKey: MathSkillKey): SkillMasteryEntry {
    return { ...(this.skills[skillKey] ?? createEmptySkillEntry()) };
  }

  public getRecommendedEducationLevel(): EducationLevel {
    const builderAvg =
      (this.skills['bonds-to-10'].masteryPct +
        this.skills['add-sub'].masteryPct +
        this.skills.patterns.masteryPct) /
      3;
    const explorerAvg =
      (this.skills.counting.masteryPct + this.skills.subitizing.masteryPct) / 2;
    const hasBuilderPractice =
      this.skills['bonds-to-10'].attempts + this.skills['add-sub'].attempts >= 3;
    const hasExplorerPractice =
      this.skills.counting.attempts + this.skills.subitizing.attempts >= 2;

    if (hasBuilderPractice && builderAvg >= 78) {
      return 'master-6-8';
    }
    if (hasExplorerPractice && explorerAvg >= 68) {
      return 'builder-4-6';
    }
    if (this.totalAttempts === 0) {
      return 'builder-4-6';
    }
    if (explorerAvg < 55 && hasExplorerPractice) {
      return 'explorer-2-4';
    }
    return 'builder-4-6';
  }

  public getWeakestSkill(level: EducationLevel): MathSkillKey | null {
    const candidates = LEVEL_SKILL_PRIORITY[level] ?? MATH_SKILL_ORDER;
    let bestKey: MathSkillKey | null = null;
    let bestScore = Infinity;

    for (const key of candidates) {
      const entry = this.skills[key];
      if (!entry) continue;
      // Only prioritize after at least 1 attempt so unplayed skills cycle naturally
      if (entry.attempts === 0) continue;
      const score = entry.masteryPct + (entry.streak >= 2 ? 18 : 0);
      if (score < bestScore && entry.masteryPct < 82) {
        bestScore = score;
        bestKey = key;
      }
    }
    return bestKey;
  }

  public loadIslandSave(): ExploreSaveData | null {
    if (!this.islandSave) return null;
    return {
      ...this.islandSave,
      befriendedNpcs: [...this.islandSave.befriendedNpcs],
      completedQuestIds: [...this.islandSave.completedQuestIds],
      openedChestIds: [...this.islandSave.openedChestIds],
      activatedPadIds: [...this.islandSave.activatedPadIds],
      transformedDistrictIds: [...this.islandSave.transformedDistrictIds],
      collectedBlobIds: [...this.islandSave.collectedBlobIds],
      unlockedRealmIds: [...(this.islandSave.unlockedRealmIds ?? [])],
      completedShrineIds: [...(this.islandSave.completedShrineIds ?? [])],
      askedQuestionIds: cloneAskedQuestionIds(this.islandSave.askedQuestionIds),
      activatedRealmPads: [...(this.islandSave.activatedRealmPads ?? [])],
      openedRealmChests: [...(this.islandSave.openedRealmChests ?? [])],
    };
  }

  public loadExploreState(): ExploreSaveData | null {
    return this.loadIslandSave();
  }

  public saveIslandState(save: ExploreSaveData): void {
    this.islandSave = {
      ...save,
      befriendedNpcs: [...save.befriendedNpcs],
      completedQuestIds: [...save.completedQuestIds],
      openedChestIds: [...save.openedChestIds],
      activatedPadIds: [...save.activatedPadIds],
      transformedDistrictIds: [...save.transformedDistrictIds],
      collectedBlobIds: [...save.collectedBlobIds],
      unlockedRealmIds: [...(save.unlockedRealmIds ?? [])],
      completedShrineIds: [...(save.completedShrineIds ?? [])],
      askedQuestionIds: cloneAskedQuestionIds(save.askedQuestionIds),
      activatedRealmPads: [...(save.activatedRealmPads ?? [])],
      openedRealmChests: [...(save.openedRealmChests ?? [])],
    };
    this.save();
  }

  public saveExploreState(save: ExploreSaveData): void {
    this.saveIslandState(save);
  }

  public resetIslandSave(): void {
    this.islandSave = null;
    this.skills = createDefaultSkills();
    this.totalSolved = 0;
    this.totalAttempts = 0;
    this.save();
  }

  public getSummary(): MathProgressSummary {
    const clonedSkills = createDefaultSkills();
    for (const key of MATH_SKILL_ORDER) {
      clonedSkills[key] = { ...this.skills[key] };
    }
    return {
      skills: clonedSkills,
      totalSolved: this.totalSolved,
      totalAttempts: this.totalAttempts,
      recommendedLevel: this.getRecommendedEducationLevel(),
      islandSave: this.loadIslandSave(),
    };
  }
}

export const mathProgressStore = new MathProgressStore();
