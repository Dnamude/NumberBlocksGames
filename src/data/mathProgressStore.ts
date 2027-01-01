import {
  AgeBand,
  ChildProfile,
  EducationLevel,
  ExploreNpcId,
  ExploreSaveData,
  MathProgressSummary,
  MathSkillKey,
  NumberblockId,
  SkillMasteryEntry,
} from '../types/game';

export const PROGRESS_SCHEMA_VERSION = 2;
export const MAX_CHILD_PROFILES = 4;

const PROGRESS_STORAGE_KEY = 'numberblock-rally-progress-v1';
const PROGRESS_BACKUP_KEY = 'nbr_progress_backup';
const PROFILES_STORAGE_KEY = 'nbr_profiles_v2';
const DEFAULT_PROFILE_ID = 'default';
const MS_PER_DAY = 86_400_000;
const REVIEW_INTERVAL_DAYS = [1, 3, 7] as const;
const SINGLE_SESSION_CAP_PCT = 65;
const TWO_SESSION_CAP_PCT = 80;
const MASTERY_THRESHOLD_PCT = 85;
const SESSIONS_REQUIRED_FOR_MASTERY = 3;
const OVERDUE_DECAY_PER_DAY_PCT = 3;
const OVERDUE_DECAY_FLOOR_PCT = 25;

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

function getLocalStorageSafe(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
      const candidate = (globalThis as unknown as { localStorage?: Storage }).localStorage;
      if (candidate && typeof candidate.getItem === 'function') {
        return candidate;
      }
    }
  } catch {
    // Restricted storage context
  }
  return null;
}

function toSessionDayKey(timestampMs: number): string {
  const safeTs = Number.isFinite(timestampMs) && timestampMs > 0 ? timestampMs : Date.now();
  return new Date(safeTs).toISOString().slice(0, 10);
}

function createEmptySkillEntry(): SkillMasteryEntry {
  return {
    attempts: 0,
    correct: 0,
    streak: 0,
    lastPracticedAt: 0,
    masteryPct: 0,
    sessionsPassed: 0,
    distinctSessionDays: [],
    nextReviewAt: 0,
    reviewIntervalDays: 0,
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

function createDefaultProfile(): ChildProfile {
  return {
    id: DEFAULT_PROFILE_ID,
    name: 'Player 1',
    avatarNumber: 4,
    ageBand: 'kid',
    createdAt: Date.now(),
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

function cloneSkillEntry(entry: SkillMasteryEntry): SkillMasteryEntry {
  return {
    ...entry,
    distinctSessionDays: [...(entry.distinctSessionDays ?? [])],
  };
}

function clampAvatarNumber(n: unknown): NumberblockId {
  const rounded = Math.round(Number(n) || 4);
  return Math.max(1, Math.min(20, rounded)) as NumberblockId;
}

function sanitizeAgeBand(raw: unknown): AgeBand {
  return raw === 'toddler' ? 'toddler' : 'kid';
}

interface StoredProgressPayload {
  schemaVersion: number;
  skills: Record<MathSkillKey, SkillMasteryEntry>;
  totalSolved: number;
  totalAttempts: number;
  islandSave: ExploreSaveData | null;
}

interface StoredProfilesIndex {
  schemaVersion: number;
  activeProfileId: string;
  profiles: ChildProfile[];
}

function getProfileStorageKeys(profileId: string): { primary: string; backup: string } {
  if (profileId === DEFAULT_PROFILE_ID) {
    return {
      primary: PROGRESS_STORAGE_KEY,
      backup: PROGRESS_BACKUP_KEY,
    };
  }
  return {
    primary: `nbr_progress_v2_${profileId}`,
    backup: `${PROGRESS_BACKUP_KEY}_${profileId}`,
  };
}

function parseProgressPayload(raw: string): StoredProgressPayload | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null;
  }

  const obj = parsed as Partial<StoredProgressPayload>;
  // Require at least one recognized structural field so corrupt/unrelated JSON is rejected
  const hasKnownShape =
    (obj.skills !== undefined && typeof obj.skills === 'object' && obj.skills !== null && !Array.isArray(obj.skills)) ||
    typeof obj.schemaVersion === 'number' ||
    typeof obj.totalAttempts === 'number' ||
    typeof obj.totalSolved === 'number' ||
    (obj.islandSave !== undefined && (obj.islandSave === null || typeof obj.islandSave === 'object'));

  if (!hasKnownShape) {
    return null;
  }

  const defaults = createDefaultSkills();
  if (obj.skills && typeof obj.skills === 'object' && !Array.isArray(obj.skills)) {
    for (const key of MATH_SKILL_ORDER) {
      const src = obj.skills[key];
      if (src && typeof src === 'object') {
        const attempts = Math.max(0, Math.round(Number(src.attempts) || 0));
        const correct = Math.max(0, Math.min(attempts, Math.round(Number(src.correct) || 0)));
        const streak = Math.max(0, Math.round(Number(src.streak) || 0));
        const lastPracticedAt = Math.max(0, Number(src.lastPracticedAt) || 0);
        const rawDays = sanitizeStringArray(src.distinctSessionDays)
          .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));
        const uniqueDays = Array.from(new Set(rawDays)).sort();
        if (uniqueDays.length === 0 && correct > 0 && lastPracticedAt > 0) {
          uniqueDays.push(toSessionDayKey(lastPracticedAt));
        }
        const sessionsPassed = Math.max(
          uniqueDays.length,
          Math.max(0, Math.round(Number(src.sessionsPassed) || 0))
        );
        const reviewIntervalDays =
          typeof src.reviewIntervalDays === 'number' && Number.isFinite(src.reviewIntervalDays)
            ? Math.max(0, Math.round(src.reviewIntervalDays))
            : sessionsPassed >= 3
              ? REVIEW_INTERVAL_DAYS[2]
              : sessionsPassed === 2
                ? REVIEW_INTERVAL_DAYS[1]
                : sessionsPassed === 1
                  ? REVIEW_INTERVAL_DAYS[0]
                  : 0;
        const nextReviewAt =
          typeof src.nextReviewAt === 'number' && Number.isFinite(src.nextReviewAt)
            ? Math.max(0, src.nextReviewAt)
            : lastPracticedAt > 0 && reviewIntervalDays > 0
              ? lastPracticedAt + reviewIntervalDays * MS_PER_DAY
              : 0;
        const masteryPct =
          typeof src.masteryPct === 'number' && Number.isFinite(src.masteryPct)
            ? Math.max(0, Math.min(100, Math.round(src.masteryPct)))
            : attempts > 0
              ? Math.round((correct / attempts) * 100)
              : 0;

        defaults[key] = {
          attempts,
          correct,
          streak,
          lastPracticedAt,
          masteryPct,
          sessionsPassed,
          distinctSessionDays: uniqueDays,
          nextReviewAt,
          reviewIntervalDays,
        };
      }
    }
  }

  let islandSave: ExploreSaveData | null = null;
  if (obj.islandSave && typeof obj.islandSave === 'object' && !Array.isArray(obj.islandSave)) {
    const s = obj.islandSave;
    islandSave = {
      xp: Math.max(0, Math.round(Number(s.xp) || 0)),
      explorerLevel: Math.max(1, Math.round(Number(s.explorerLevel) || 1)),
      stars: Math.max(0, Math.round(Number(s.stars) || 0)),
      befriendedNpcs: sanitizeStringArray(s.befriendedNpcs) as ExploreNpcId[],
      completedQuestIds: sanitizeStringArray(s.completedQuestIds),
      openedChestIds: sanitizeStringArray(s.openedChestIds),
      activatedPadIds: sanitizeStringArray(s.activatedPadIds),
      transformedDistrictIds: sanitizeStringArray(s.transformedDistrictIds),
      collectedBlobIds: sanitizeStringArray(s.collectedBlobIds),
      lastNumberId: clampAvatarNumber(s.lastNumberId),
      unlockedRealmIds: sanitizeStringArray(
        s.unlockedRealmIds
      ) as ExploreSaveData['unlockedRealmIds'],
      completedShrineIds: sanitizeStringArray(s.completedShrineIds),
      askedQuestionIds: sanitizeAskedQuestionIds(s.askedQuestionIds),
      activatedRealmPads: sanitizeStringArray(s.activatedRealmPads),
      openedRealmChests: sanitizeStringArray(s.openedRealmChests),
    };
  }

  const totalSolved = Math.max(0, Math.round(Number(obj.totalSolved) || 0));
  const totalAttempts = Math.max(totalSolved, Math.round(Number(obj.totalAttempts) || 0));

  return {
    schemaVersion: PROGRESS_SCHEMA_VERSION,
    skills: defaults,
    totalSolved,
    totalAttempts,
    islandSave,
  };
}

export class MathProgressStore {
  private profiles: ChildProfile[] = [createDefaultProfile()];
  private activeProfileId: string = DEFAULT_PROFILE_ID;

  private skills: Record<MathSkillKey, SkillMasteryEntry> = createDefaultSkills();
  private totalSolved = 0;
  private totalAttempts = 0;
  private islandSave: ExploreSaveData | null = null;
  private recoveredFromBackup = false;
  private readonly listeners = new Set<() => void>();

  constructor() {
    this.loadProfilesIndex();
    this.loadActiveProfileData();
  }

  public didRecoverFromBackup(): boolean {
    return this.recoveredFromBackup;
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notifyListeners(): void {
    for (const cb of Array.from(this.listeners)) {
      try {
        cb();
      } catch {
        // Isolate subscriber errors
      }
    }
  }

  // =========================================================================
  // Multi-Child Profiles (up to 4 isolated namespaces)
  // =========================================================================

  public getProfiles(): ChildProfile[] {
    return this.profiles.map((p) => ({ ...p }));
  }

  public getActiveProfileId(): string {
    return this.activeProfileId;
  }

  public getActiveProfile(): ChildProfile {
    const found = this.profiles.find((p) => p.id === this.activeProfileId) ?? this.profiles[0];
    return { ...found };
  }

  public createProfile(
    name: string,
    avatarNumber: NumberblockId = 1,
    ageBand: AgeBand = 'kid'
  ): ChildProfile | null {
    if (this.profiles.length >= MAX_CHILD_PROFILES) {
      return null;
    }
    const cleanName = name.trim().slice(0, 24) || `Player ${this.profiles.length + 1}`;
    const id = `child_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const profile: ChildProfile = {
      id,
      name: cleanName,
      avatarNumber: clampAvatarNumber(avatarNumber),
      ageBand: sanitizeAgeBand(ageBand),
      createdAt: Date.now(),
    };
    this.profiles.push(profile);
    this.saveProfilesIndex();
    this.notifyListeners();
    return { ...profile };
  }

  public updateProfile(
    id: string,
    patch: Partial<Pick<ChildProfile, 'name' | 'avatarNumber' | 'ageBand'>>
  ): ChildProfile | null {
    const target = this.profiles.find((p) => p.id === id);
    if (!target) return null;
    if (typeof patch.name === 'string') {
      const trimmed = patch.name.trim().slice(0, 24);
      if (trimmed) target.name = trimmed;
    }
    if (patch.avatarNumber !== undefined) {
      target.avatarNumber = clampAvatarNumber(patch.avatarNumber);
    }
    if (patch.ageBand !== undefined) {
      target.ageBand = sanitizeAgeBand(patch.ageBand);
    }
    this.saveProfilesIndex();
    this.notifyListeners();
    return { ...target };
  }

  public switchProfile(id: string): boolean {
    const exists = this.profiles.some((p) => p.id === id);
    if (!exists) return false;
    if (this.activeProfileId === id) return true;
    this.activeProfileId = id;
    this.saveProfilesIndex();
    this.loadActiveProfileData();
    this.notifyListeners();
    return true;
  }

  public deleteProfile(id: string): boolean {
    if (this.profiles.length <= 1) {
      return false;
    }
    const idx = this.profiles.findIndex((p) => p.id === id);
    if (idx < 0) return false;

    this.profiles.splice(idx, 1);

    const storage = getLocalStorageSafe();
    if (storage) {
      try {
        const keys = getProfileStorageKeys(id);
        storage.removeItem(keys.primary);
        storage.removeItem(keys.backup);
      } catch {
        // Ignore storage errors
      }
    }

    if (this.activeProfileId === id) {
      this.activeProfileId = this.profiles[0].id;
      this.loadActiveProfileData();
    }
    this.saveProfilesIndex();
    this.notifyListeners();
    return true;
  }

  private loadProfilesIndex(): void {
    const storage = getLocalStorageSafe();
    if (!storage) {
      this.profiles = [createDefaultProfile()];
      this.activeProfileId = DEFAULT_PROFILE_ID;
      return;
    }

    try {
      const raw = storage.getItem(PROFILES_STORAGE_KEY);
      if (!raw) {
        this.profiles = [createDefaultProfile()];
        this.activeProfileId = DEFAULT_PROFILE_ID;
        return;
      }
      const parsed = JSON.parse(raw) as Partial<StoredProfilesIndex>;
      if (parsed && Array.isArray(parsed.profiles) && parsed.profiles.length > 0) {
        const validProfiles: ChildProfile[] = [];
        const seenIds = new Set<string>();
        for (const p of parsed.profiles) {
          if (
            p &&
            typeof p === 'object' &&
            typeof p.id === 'string' &&
            p.id.trim().length > 0 &&
            !seenIds.has(p.id)
          ) {
            seenIds.add(p.id);
            validProfiles.push({
              id: p.id,
              name:
                typeof p.name === 'string' && p.name.trim()
                  ? p.name.trim().slice(0, 24)
                  : `Player ${validProfiles.length + 1}`,
              avatarNumber: clampAvatarNumber(p.avatarNumber),
              ageBand: sanitizeAgeBand(p.ageBand),
              createdAt: Math.max(0, Number(p.createdAt) || Date.now()),
            });
            if (validProfiles.length >= MAX_CHILD_PROFILES) break;
          }
        }
        if (validProfiles.length > 0) {
          this.profiles = validProfiles;
          this.activeProfileId =
            typeof parsed.activeProfileId === 'string' &&
            validProfiles.some((p) => p.id === parsed.activeProfileId)
              ? parsed.activeProfileId
              : validProfiles[0].id;
          return;
        }
      }
    } catch {
      // Corrupt profile index falls back cleanly to default profile
    }

    this.profiles = [createDefaultProfile()];
    this.activeProfileId = DEFAULT_PROFILE_ID;
  }

  private saveProfilesIndex(): void {
    const storage = getLocalStorageSafe();
    if (!storage) return;
    try {
      const payload: StoredProfilesIndex = {
        schemaVersion: PROGRESS_SCHEMA_VERSION,
        activeProfileId: this.activeProfileId,
        profiles: this.profiles,
      };
      storage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota/security errors
    }
  }

  // =========================================================================
  // Safe Versioned Load & Save with Backup Recovery (B20)
  // =========================================================================

  /** Reloads the active profile from storage (helpful for tests & recovery verification). */
  public reloadFromStorage(): void {
    this.loadProfilesIndex();
    this.loadActiveProfileData();
  }

  private loadActiveProfileData(): void {
    this.skills = createDefaultSkills();
    this.totalSolved = 0;
    this.totalAttempts = 0;
    this.islandSave = null;
    this.recoveredFromBackup = false;

    const storage = getLocalStorageSafe();
    if (!storage) return;

    const { primary, backup } = getProfileStorageKeys(this.activeProfileId);

    try {
      const rawPrimary = storage.getItem(primary);
      if (rawPrimary !== null) {
        const parsedPrimary = parseProgressPayload(rawPrimary);
        if (parsedPrimary) {
          this.applyPayload(parsedPrimary);
          return;
        }
      }

      // Primary missing or corrupt -> attempt backup recovery before falling back to defaults!
      const rawBackup = storage.getItem(backup);
      if (rawBackup !== null) {
        const parsedBackup = parseProgressPayload(rawBackup);
        if (parsedBackup) {
          this.applyPayload(parsedBackup);
          this.recoveredFromBackup = true;
          // Self-heal primary storage from verified backup
          try {
            storage.setItem(primary, JSON.stringify(parsedBackup));
          } catch {
            // Ignore heal write errors
          }
        }
      }
    } catch {
      // Ignore storage read failures in restricted contexts
    }
  }

  private applyPayload(payload: StoredProgressPayload): void {
    this.skills = payload.skills;
    this.totalSolved = payload.totalSolved;
    this.totalAttempts = payload.totalAttempts;
    this.islandSave = payload.islandSave;
  }

  private save(): void {
    const storage = getLocalStorageSafe();
    if (!storage) return;

    const payload: StoredProgressPayload = {
      schemaVersion: PROGRESS_SCHEMA_VERSION,
      skills: this.skills,
      totalSolved: this.totalSolved,
      totalAttempts: this.totalAttempts,
      islandSave: this.islandSave,
    };

    try {
      const serialized = JSON.stringify(payload);
      const { primary, backup } = getProfileStorageKeys(this.activeProfileId);
      // Always write backup copy alongside primary on every valid save (B20)
      storage.setItem(primary, serialized);
      storage.setItem(backup, serialized);
    } catch {
      // Ignore storage quota/security errors
    }
  }

  // =========================================================================
  // Spaced-Repetition Mastery Engine
  // =========================================================================

  /**
   * Records a math attempt for a skill using spaced-repetition mastery rules:
   * - Single initial correct answer starts at 40% (not 85%).
   * - Reaching mastered (>= 85%) requires success across at least 3 distinct sessions.
   * - Schedules spaced review intervals of 1, 3, and 7 days via `nextReviewAt`.
   */
  public recordAttempt(
    skillKey: MathSkillKey,
    correct: boolean,
    nowMs = Date.now()
  ): void {
    const cur = this.skills[skillKey] ?? createEmptySkillEntry();
    const attempts = cur.attempts + 1;
    const right = cur.correct + (correct ? 1 : 0);
    const streak = correct ? cur.streak + 1 : 0;
    const rawAcc = attempts > 0 ? (right / attempts) * 100 : 0;

    const dayKey = toSessionDayKey(nowMs);
    const distinctSessionDays = [...(cur.distinctSessionDays ?? [])];
    let sessionsPassed = Math.max(cur.sessionsPassed ?? 0, distinctSessionDays.length);

    if (correct) {
      if (!distinctSessionDays.includes(dayKey)) {
        distinctSessionDays.push(dayKey);
        distinctSessionDays.sort();
        if (distinctSessionDays.length > 30) {
          distinctSessionDays.splice(0, distinctSessionDays.length - 30);
        }
        sessionsPassed = Math.max(sessionsPassed + 1, distinctSessionDays.length);
      } else if (sessionsPassed === 0) {
        sessionsPassed = 1;
      }
    }

    // Spaced review scheduling (1, 3, 7 days)
    let reviewIntervalDays: number;
    if (correct) {
      if (sessionsPassed >= 3) {
        reviewIntervalDays = REVIEW_INTERVAL_DAYS[2]; // 7 days
      } else if (sessionsPassed === 2) {
        reviewIntervalDays = REVIEW_INTERVAL_DAYS[1]; // 3 days
      } else {
        reviewIntervalDays = REVIEW_INTERVAL_DAYS[0]; // 1 day
      }
    } else {
      reviewIntervalDays = REVIEW_INTERVAL_DAYS[0]; // Review again in 1 day after a miss
    }
    const nextReviewAt = nowMs + reviewIntervalDays * MS_PER_DAY;

    // Multi-session mastery progression
    let masteryPct: number;
    if (attempts === 1) {
      masteryPct = correct ? 40 : 15;
    } else if (correct) {
      const sessionBonus = Math.min(3, sessionsPassed) * 14;
      const streakBonus = Math.min(30, streak * 10);
      const blended = Math.round(rawAcc * 0.62 + Math.min(100, 28 + sessionBonus + streakBonus) * 0.38);
      if (sessionsPassed <= 1) {
        // Session 1 cannot exceed 65% (requires 3 separate sessions for >= 85% mastery)
        const session1Progress = Math.min(
          SINGLE_SESSION_CAP_PCT,
          Math.max(cur.masteryPct + 8, Math.round(rawAcc * 0.65))
        );
        masteryPct = Math.min(
          SINGLE_SESSION_CAP_PCT,
          Math.max(40, Math.min(blended, session1Progress))
        );
      } else if (sessionsPassed === 2) {
        // Session 2 climbs cleanly into 65..80%, still below the 85% mastered threshold
        const session2Progress = Math.min(
          TWO_SESSION_CAP_PCT,
          Math.max(cur.masteryPct + 12, blended)
        );
        masteryPct = Math.min(TWO_SESSION_CAP_PCT, Math.max(65, session2Progress));
      } else {
        // Session 3+: eligible to reach mastered (>= 85%) and climb up to 100%
        const uncapped = Math.min(100, Math.max(cur.masteryPct + 10, blended));
        masteryPct = rawAcc >= 75 && streak >= 1 ? Math.max(MASTERY_THRESHOLD_PCT, uncapped) : uncapped;
      }
    } else {
      // Gentle drop on miss without erasing long-term progress; drops below mastery (<= 75%)
      const decayed = Math.round(rawAcc * 0.78);
      const stepDown = Math.max(10, cur.masteryPct - 15);
      masteryPct = Math.max(10, Math.min(75, stepDown, Math.max(decayed, cur.masteryPct - 20)));
      if (sessionsPassed <= 1) {
        masteryPct = Math.min(masteryPct, SINGLE_SESSION_CAP_PCT);
      } else if (sessionsPassed === 2) {
        masteryPct = Math.min(masteryPct, TWO_SESSION_CAP_PCT);
      }
    }

    this.skills[skillKey] = {
      attempts,
      correct: right,
      streak,
      lastPracticedAt: nowMs,
      masteryPct: Math.max(0, Math.min(100, masteryPct)),
      sessionsPassed,
      distinctSessionDays,
      nextReviewAt,
      reviewIntervalDays,
    };
    this.totalAttempts += 1;
    if (correct) {
      this.totalSolved += 1;
    }
    this.save();
    this.notifyListeners();
  }

  public getSkillMastery(skillKey: MathSkillKey): SkillMasteryEntry {
    return cloneSkillEntry(this.skills[skillKey] ?? createEmptySkillEntry());
  }

  /**
   * Computes time-decayed effective mastery per `shared/vectors/mastery.json`
   * (3% per overdue day down to a gentle 25% floor so learners never feel reset to 0).
   */
  public getEffectiveMastery(
    skillKey: MathSkillKey,
    nowMs = Date.now()
  ): {
    effectiveMasteryPct: number;
    overdueDays: number;
    needsReview: boolean;
    isMastered: boolean;
  } {
    const entry = this.skills[skillKey];
    if (!entry || entry.attempts === 0) {
      return {
        effectiveMasteryPct: 0,
        overdueDays: 0,
        needsReview: true,
        isMastered: false,
      };
    }

    const nextReviewAt = entry.nextReviewAt ?? 0;
    const overdueDays =
      nextReviewAt > 0 && nowMs > nextReviewAt
        ? Math.floor((nowMs - nextReviewAt) / MS_PER_DAY)
        : 0;
    const needsReview = nextReviewAt > 0 && nowMs >= nextReviewAt;

    let effectiveMasteryPct = entry.masteryPct;
    if (overdueDays > 0 && effectiveMasteryPct > OVERDUE_DECAY_FLOOR_PCT) {
      effectiveMasteryPct = Math.max(
        OVERDUE_DECAY_FLOOR_PCT,
        effectiveMasteryPct - overdueDays * OVERDUE_DECAY_PER_DAY_PCT
      );
    }

    const isMastered =
      effectiveMasteryPct >= MASTERY_THRESHOLD_PCT &&
      (entry.sessionsPassed ?? 0) >= SESSIONS_REQUIRED_FOR_MASTERY &&
      !needsReview;

    return {
      effectiveMasteryPct,
      overdueDays,
      needsReview,
      isMastered,
    };
  }

  public isSkillMastered(skillKey: MathSkillKey, nowMs = Date.now()): boolean {
    return this.getEffectiveMastery(skillKey, nowMs).isMastered;
  }

  public getDueReviewSkills(nowMs = Date.now()): MathSkillKey[] {
    const due: MathSkillKey[] = [];
    for (const key of MATH_SKILL_ORDER) {
      const entry = this.skills[key];
      if (!entry || entry.attempts === 0) continue;
      if (entry.nextReviewAt && entry.nextReviewAt > 0 && nowMs >= entry.nextReviewAt) {
        due.push(key);
      }
    }
    return due;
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

  /**
   * Picks the highest-priority skill to reinforce for the given education level,
   * INCLUDING unpracticed skills (`attempts === 0`) and skills due for spaced review
   * so learning gaps always surface.
   */
  public getWeakestSkill(
    level: EducationLevel,
    nowMs = Date.now()
  ): MathSkillKey | null {
    const candidates = LEVEL_SKILL_PRIORITY[level] ?? MATH_SKILL_ORDER;
    let bestKey: MathSkillKey | null = null;
    let bestScore = Infinity;

    for (const key of candidates) {
      const entry = this.skills[key];
      if (!entry) continue;

      if (entry.attempts === 0) {
        // Unpracticed skills surface cleanly as learning gaps (priority score 25)
        const unpracticedScore = 25;
        if (unpracticedScore < bestScore) {
          bestScore = unpracticedScore;
          bestKey = key;
        }
        continue;
      }

      const effective = this.getEffectiveMastery(key, nowMs);
      if (effective.isMastered && !effective.needsReview) {
        continue;
      }

      const reviewUrgency = effective.needsReview ? -22 : 0;
      const streakBuffer = entry.streak >= 2 ? 12 : 0;
      const score = effective.effectiveMasteryPct + streakBuffer + reviewUrgency;
      if (score < bestScore) {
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
    this.notifyListeners();
  }

  public saveExploreState(save: ExploreSaveData): void {
    this.saveIslandState(save);
  }

  /**
   * Resets ONLY Explore island exploration state without wiping math mastery (fixes B19).
   */
  public resetIslandProgress(): void {
    this.islandSave = null;
    this.save();
    this.notifyListeners();
  }

  /**
   * Resets ONLY math skill mastery & attempt counts without wiping island exploration (fixes B19).
   */
  public resetMasteryProgress(): void {
    this.skills = createDefaultSkills();
    this.totalSolved = 0;
    this.totalAttempts = 0;
    this.save();
    this.notifyListeners();
  }

  /**
   * Explicit combined reset of both island progress and math mastery.
   */
  public resetAll(): void {
    this.islandSave = null;
    this.skills = createDefaultSkills();
    this.totalSolved = 0;
    this.totalAttempts = 0;
    this.save();
    this.notifyListeners();
  }

  /**
   * Legacy alias preserved for backwards compatibility; now safely delegates to
   * `resetIslandProgress()` so resetting the island never silently destroys math mastery (B19).
   */
  public resetIslandSave(): void {
    this.resetIslandProgress();
  }

  public getSummary(nowMs = Date.now()): MathProgressSummary {
    const clonedSkills = createDefaultSkills();
    for (const key of MATH_SKILL_ORDER) {
      clonedSkills[key] = cloneSkillEntry(this.skills[key]);
    }
    return {
      skills: clonedSkills,
      totalSolved: this.totalSolved,
      totalAttempts: this.totalAttempts,
      recommendedLevel: this.getRecommendedEducationLevel(),
      islandSave: this.loadIslandSave(),
      activeProfileId: this.activeProfileId,
      dueReviewSkills: this.getDueReviewSkills(nowMs),
    };
  }
}

export const mathProgressStore = new MathProgressStore();
