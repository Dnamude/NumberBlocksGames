import './_ts-loader.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

class MemoryStorage {
  constructor() {
    this.map = new Map();
  }
  get length() {
    return this.map.size;
  }
  clear() {
    this.map.clear();
  }
  getItem(key) {
    return this.map.has(key) ? this.map.get(key) : null;
  }
  setItem(key, value) {
    this.map.set(String(key), String(value));
  }
  removeItem(key) {
    this.map.delete(key);
  }
  key(index) {
    return Array.from(this.map.keys())[index] ?? null;
  }
}

const mockStorage = new MemoryStorage();
Object.defineProperty(globalThis, 'localStorage', {
  value: mockStorage,
  configurable: true,
  writable: true,
});

const {
  MathProgressStore,
  MAX_CHILD_PROFILES,
} = await import('../src/data/mathProgressStore.ts');

const masteryVectorsDoc = JSON.parse(
  fs.readFileSync(path.join(ROOT_DIR, 'shared', 'vectors', 'mastery.json'), 'utf8')
);

const DAY_MS = 86_400_000;
const BASE_TS = Date.UTC(2026, 0, 1, 12, 0, 0); // 2026-01-01T12:00:00Z
const dayTs = (dayOffset) => BASE_TS + dayOffset * DAY_MS;

function makeSampleIslandSave() {
  return {
    xp: 420,
    explorerLevel: 4,
    stars: 9,
    befriendedNpcs: ['one', 'four'],
    completedQuestIds: ['q1'],
    openedChestIds: ['c1'],
    activatedPadIds: ['p1'],
    transformedDistrictIds: ['d1'],
    collectedBlobIds: ['b1', 'b2'],
    lastNumberId: 6,
    unlockedRealmIds: ['meadow-1'],
    completedShrineIds: ['s1'],
    askedQuestionIds: { one: ['one-builder-4-6-v0'] },
    activatedRealmPads: [],
    openedRealmChests: [],
  };
}

describe('MathProgressStore (src/data/mathProgressStore.ts)', () => {
  beforeEach(() => {
    mockStorage.clear();
  });

  it('implements evidence-based spaced-repetition progression matching shared/vectors/mastery.json', () => {
    assert.equal(masteryVectorsDoc.policy.firstCorrectPct, 40);
    assert.equal(masteryVectorsDoc.policy.singleSessionCapPct, 65);
    assert.equal(masteryVectorsDoc.policy.sessionsRequiredForMastery, 3);

    // 1. First correct starts at 40% (never 85%) with 1-day review
    const store1 = new MathProgressStore();
    store1.recordAttempt('counting', true, dayTs(0));
    const after1 = store1.getSkillMastery('counting');
    assert.equal(after1.attempts, 1);
    assert.equal(after1.correct, 1);
    assert.equal(after1.streak, 1);
    assert.equal(after1.masteryPct, 40);
    assert.equal(after1.reviewIntervalDays, 1);
    assert.equal(after1.nextReviewAt, dayTs(1));
    assert.equal(store1.isSkillMastered('counting', dayTs(0)), false);

    // 2. First incorrect starts at 15% with streak 0 and 1-day review
    store1.recordAttempt('subitizing', false, dayTs(0));
    const firstWrong = store1.getSkillMastery('subitizing');
    assert.equal(firstWrong.masteryPct, 15);
    assert.equal(firstWrong.streak, 0);
    assert.equal(firstWrong.reviewIntervalDays, 1);
    assert.equal(store1.isSkillMastered('subitizing', dayTs(0)), false);

    // 3. Same-session cramming (5 correct on Day 0) capped <= 65% and NOT mastered
    mockStorage.clear();
    const cramStore = new MathProgressStore();
    for (let i = 0; i < 5; i++) {
      cramStore.recordAttempt('add-sub', true, dayTs(0) + i * 60_000);
    }
    const crammed = cramStore.getSkillMastery('add-sub');
    assert.equal(crammed.attempts, 5);
    assert.equal(crammed.sessionsPassed, 1);
    assert.ok(crammed.masteryPct <= 65, `Expected <= 65%, got ${crammed.masteryPct}%`);
    assert.equal(crammed.reviewIntervalDays, 1);
    assert.equal(cramStore.isSkillMastered('add-sub', dayTs(0)), false);

    // 4. Two spaced sessions (Day 0, Day 1) -> 65..80%, 3-day review, still not mastered
    mockStorage.clear();
    const spacedStore = new MathProgressStore();
    spacedStore.recordAttempt('bonds-to-10', true, dayTs(0));
    spacedStore.recordAttempt('bonds-to-10', true, dayTs(1));
    const s2 = spacedStore.getSkillMastery('bonds-to-10');
    assert.equal(s2.sessionsPassed, 2);
    assert.ok(s2.masteryPct >= 65 && s2.masteryPct <= 80, `Got ${s2.masteryPct}%`);
    assert.equal(s2.reviewIntervalDays, 3);
    assert.equal(s2.nextReviewAt, dayTs(4));
    assert.equal(spacedStore.isSkillMastered('bonds-to-10', dayTs(1)), false);

    // 5. Third spaced session (Day 4) -> mastered (>= 85%) & 7-day review interval
    spacedStore.recordAttempt('bonds-to-10', true, dayTs(4));
    const s3 = spacedStore.getSkillMastery('bonds-to-10');
    assert.equal(s3.sessionsPassed, 3);
    assert.ok(s3.masteryPct >= 85, `Expected >= 85%, got ${s3.masteryPct}%`);
    assert.equal(s3.reviewIntervalDays, 7);
    assert.equal(s3.nextReviewAt, dayTs(11));
    assert.equal(spacedStore.isSkillMastered('bonds-to-10', dayTs(5)), true);

    // 6. Overdue decay (3%/day) and gentle 25% decay floor
    const overdue5 = spacedStore.getEffectiveMastery('bonds-to-10', dayTs(16));
    assert.equal(overdue5.overdueDays, 5);
    assert.equal(overdue5.effectiveMasteryPct, Math.max(25, s3.masteryPct - 15));
    assert.equal(overdue5.needsReview, true);
    assert.equal(overdue5.isMastered, false);

    const overdue60 = spacedStore.getEffectiveMastery('bonds-to-10', dayTs(71));
    assert.equal(overdue60.effectiveMasteryPct, 25);
    assert.equal(overdue60.needsReview, true);
    assert.equal(overdue60.isMastered, false);

    // 7. Miss after mastery drops mastery <= 75%, resets streak, pulls review to 1 day
    spacedStore.recordAttempt('bonds-to-10', false, dayTs(11));
    const afterMiss = spacedStore.getSkillMastery('bonds-to-10');
    assert.equal(afterMiss.streak, 0);
    assert.ok(afterMiss.masteryPct <= 75, `Expected <= 75%, got ${afterMiss.masteryPct}%`);
    assert.equal(afterMiss.reviewIntervalDays, 1);
    assert.equal(spacedStore.isSkillMastered('bonds-to-10', dayTs(11)), false);
  });

  it('surfaces unpracticed skills in getWeakestSkill instead of ignoring them', () => {
    const store = new MathProgressStore();
    // Practice every builder-4-6 skill EXCEPT 'add-sub'
    for (const skill of ['bonds-to-10', 'patterns', 'subitizing']) {
      store.recordAttempt(skill, true, dayTs(0));
      store.recordAttempt(skill, true, dayTs(1));
      store.recordAttempt(skill, true, dayTs(4));
    }

    const weakest = store.getWeakestSkill('builder-4-6', dayTs(5));
    assert.equal(weakest, 'add-sub');
  });

  it('separates island reset from math mastery reset (B19)', () => {
    const store = new MathProgressStore();
    store.saveIslandState(makeSampleIslandSave());
    store.recordAttempt('counting', true, dayTs(0));
    store.recordAttempt('add-sub', true, dayTs(0));

    // Resetting Explore Island MUST preserve math mastery
    store.resetIslandProgress();
    assert.equal(store.loadIslandSave(), null);
    assert.equal(store.getSkillMastery('counting').attempts, 1);
    assert.equal(store.getSummary().totalSolved, 2);

    // Legacy resetIslandSave alias MUST ALSO preserve math mastery
    store.saveIslandState(makeSampleIslandSave());
    store.resetIslandSave();
    assert.equal(store.loadIslandSave(), null);
    assert.equal(store.getSkillMastery('counting').attempts, 1);

    // Resetting Math Mastery MUST preserve Explore Island save
    store.saveIslandState(makeSampleIslandSave());
    store.resetMasteryProgress();
    assert.equal(store.getSkillMastery('counting').attempts, 0);
    assert.equal(store.getSummary().totalAttempts, 0);
    assert.equal(store.loadIslandSave()?.xp, 420);
    assert.deepEqual(store.loadIslandSave()?.befriendedNpcs, ['one', 'four']);
  });

  it('recovers automatically from corrupt primary JSON using nbr_progress_backup (B20)', () => {
    const writer = new MathProgressStore();
    writer.saveIslandState(makeSampleIslandSave());
    writer.recordAttempt('multiplication-arrays', true, dayTs(0));
    writer.recordAttempt('multiplication-arrays', true, dayTs(1));

    // Confirm backup key was written alongside primary
    assert.ok(mockStorage.getItem('numberblock-rally-progress-v1'));
    assert.ok(mockStorage.getItem('nbr_progress_backup'));

    // Corrupt primary storage with truncated/invalid JSON
    mockStorage.setItem('numberblock-rally-progress-v1', '{"schemaVersion":2,CORRUPT!!!');

    const recovered = new MathProgressStore();
    assert.equal(recovered.didRecoverFromBackup(), true);
    assert.equal(recovered.getSkillMastery('multiplication-arrays').attempts, 2);
    assert.equal(recovered.loadIslandSave()?.xp, 420);

    // Primary storage should have been self-healed to valid JSON
    const healed = JSON.parse(mockStorage.getItem('numberblock-rally-progress-v1'));
    assert.equal(healed.skills['multiplication-arrays'].attempts, 2);

    // Also test structurally invalid JSON ('[]')
    mockStorage.setItem('numberblock-rally-progress-v1', '[]');
    recovered.reloadFromStorage();
    assert.equal(recovered.didRecoverFromBackup(), true);
    assert.equal(recovered.getSkillMastery('multiplication-arrays').attempts, 2);
  });

  it('isolates up to 4 child profiles cleanly across storage keys', () => {
    const store = new MathProgressStore();
    assert.equal(MAX_CHILD_PROFILES, 4);
    assert.equal(store.getProfiles().length, 1);

    const p1Id = store.getActiveProfileId();
    store.recordAttempt('counting', true, dayTs(0));
    store.saveIslandState(makeSampleIslandSave());

    const p2 = store.createProfile('Mia', 7, 'toddler');
    const p3 = store.createProfile('Leo', 10, 'kid');
    const p4 = store.createProfile('Ava', 12, 'kid');
    assert.ok(p2 && p3 && p4);
    assert.equal(store.getProfiles().length, 4);

    // 5th profile must be rejected
    assert.equal(store.createProfile('Extra', 1, 'kid'), null);

    // Switch to Mia — completely clean state isolated from Player 1
    assert.equal(store.switchProfile(p2.id), true);
    assert.equal(store.getSkillMastery('counting').attempts, 0);
    assert.equal(store.loadIslandSave(), null);

    store.recordAttempt('patterns', true, dayTs(0));
    assert.equal(store.getSkillMastery('patterns').attempts, 1);

    // Switch back to Player 1 — original data intact, Mia's data not leaked
    assert.equal(store.switchProfile(p1Id), true);
    assert.equal(store.getSkillMastery('counting').attempts, 1);
    assert.equal(store.getSkillMastery('patterns').attempts, 0);
    assert.equal(store.loadIslandSave()?.xp, 420);

    // Deleting Mia removes her profile cleanly; cannot delete last remaining profile
    assert.equal(store.deleteProfile(p2.id), true);
    assert.equal(store.deleteProfile(p3.id), true);
    assert.equal(store.deleteProfile(p4.id), true);
    assert.equal(store.getProfiles().length, 1);
    assert.equal(store.deleteProfile(p1Id), false);
  });
});
