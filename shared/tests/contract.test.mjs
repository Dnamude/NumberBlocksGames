import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { isMathematicallyTrue, resolveMathGate } from '../validate.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..', '..');

function loadJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT_DIR, rel), 'utf8'));
}

/**
 * Reference spaced-repetition mastery evaluator implementing shared/vectors/mastery.json policy.
 */
function simulateMastery(initial, events, policy) {
  const state = { ...initial };
  let nextReviewIntervalDays = policy.reviewIntervalsDays[0];
  let nextReviewDueDay = (state.lastPracticedDay ?? 0) + nextReviewIntervalDays;

  for (const ev of events) {
    const isNewSession = state.lastPracticedDay === null || ev.day > state.lastPracticedDay;
    state.attempts += 1;
    if (isNewSession) {
      state.distinctSessions += 1;
    }
    state.lastPracticedDay = ev.day;

    if (ev.correct) {
      state.correct += 1;
      state.streak += 1;
      if (state.attempts === 1) {
        state.masteryPct = policy.firstCorrectPct;
        state.reviewStage = 0;
      } else {
        const rawAcc = (state.correct / state.attempts) * 100;
        const sessionGain =
          state.distinctSessions === 1
            ? Math.min(policy.singleSessionCapPct, 40 + (state.correct - 1) * 7)
            : state.distinctSessions === 2
              ? Math.min(80, Math.round(rawAcc * 0.72))
              : Math.min(100, Math.round(rawAcc * 0.75 + Math.min(25, state.streak * 5)));
        state.masteryPct =
          state.distinctSessions < policy.sessionsRequiredForMastery
            ? Math.min(state.distinctSessions === 1 ? policy.singleSessionCapPct : 80, sessionGain)
            : Math.max(policy.masteryThresholdPct, sessionGain);
        if (isNewSession && state.distinctSessions >= 2) {
          state.reviewStage = Math.min(
            policy.reviewIntervalsDays.length - 1,
            state.distinctSessions - 1
          );
        }
      }
      nextReviewIntervalDays = policy.reviewIntervalsDays[state.reviewStage];
    } else {
      state.streak = 0;
      state.reviewStage = 0;
      if (state.attempts === 1) {
        state.masteryPct = policy.firstIncorrectPct;
      } else {
        const rawAcc = (state.correct / state.attempts) * 100;
        state.masteryPct = Math.max(policy.firstIncorrectPct, Math.min(75, Math.round(rawAcc * 0.85)));
      }
      nextReviewIntervalDays = policy.reviewIntervalsDays[0];
    }
    nextReviewDueDay = ev.day + nextReviewIntervalDays;
  }

  const isMastered =
    state.distinctSessions >= policy.sessionsRequiredForMastery &&
    state.masteryPct >= policy.masteryThresholdPct;

  return {
    ...state,
    isMastered,
    nextReviewIntervalDays,
    nextReviewDueDay,
  };
}

function evaluateOverdueMastery(state, evaluateAtDay, policy) {
  const intervalDays =
    policy.reviewIntervalsDays[Math.min(state.reviewStage, policy.reviewIntervalsDays.length - 1)];
  const dueDay = state.lastPracticedDay + intervalDays;
  const overdueDays = Math.max(0, evaluateAtDay - dueDay);
  const decayed = Math.max(
    policy.decayFloorPct,
    state.masteryPct - overdueDays * policy.overdueDecayPerDayPct
  );
  const needsReview = evaluateAtDay >= dueDay;
  return {
    overdueDays,
    effectiveMasteryPct: decayed,
    needsReview,
    isMastered: !needsReview && decayed >= policy.masteryThresholdPct,
  };
}

test('math-gates.json vectors all pass with zero false equations', () => {
  const data = loadJson('shared/vectors/math-gates.json');
  assert.ok(data.vectors.length >= 30);

  for (const vec of data.vectors) {
    const { op, left, operand, target } = vec.input;
    const actual = resolveMathGate(op, left, operand);
    assert.equal(actual.right, vec.expected.right, `${vec.id}: right`);
    assert.equal(actual.result, vec.expected.result, `${vec.id}: result`);
    assert.equal(actual.isValidEquation, vec.expected.isValidEquation, `${vec.id}: isValidEquation`);
    assert.equal(actual.equationText, vec.expected.equationText, `${vec.id}: equationText`);
    assert.equal(actual.nonMathReward, vec.expected.nonMathReward, `${vec.id}: nonMathReward`);

    if (actual.isValidEquation) {
      assert.ok(
        isMathematicallyTrue(op, left, actual.right, actual.result),
        `${vec.id} must be mathematically true: ${actual.equationText}`
      );
    }
    if (typeof target === 'number' && typeof vec.expected.hitTarget === 'boolean') {
      assert.equal(actual.isValidEquation && actual.result === target, vec.expected.hitTarget, `${vec.id}: hitTarget`);
    }
  }
});

test('exhaustive 4 x 20 x 20 math gate matrix never emits a false equation', () => {
  let validCount = 0;
  for (const op of ['+', '-', '×', '÷']) {
    for (let left = 1; left <= 20; left++) {
      for (let operand = 1; operand <= 20; operand++) {
        const res = resolveMathGate(op, left, operand);
        assert.ok(res.result >= 1 && res.result <= 20);
        if (res.isValidEquation) {
          validCount++;
          assert.ok(isMathematicallyTrue(op, left, res.right, res.result));
        } else {
          assert.equal(res.right, 0);
          assert.equal(res.nonMathReward, true);
          assert.equal(res.equationText, null);
        }
      }
    }
  }
  assert.ok(validCount > 0);
});

test('mastery.json spaced-repetition vectors satisfy policy invariants', () => {
  const data = loadJson('shared/vectors/mastery.json');
  const { policy, vectors } = data;

  for (const vec of vectors) {
    if (vec.events) {
      const actual = simulateMastery(vec.initialState, vec.events, policy);
      assert.equal(actual.attempts, vec.expected.attempts, `${vec.id}: attempts`);
      assert.equal(actual.correct, vec.expected.correct, `${vec.id}: correct`);
      assert.equal(actual.streak, vec.expected.streak, `${vec.id}: streak`);
      assert.equal(actual.distinctSessions, vec.expected.distinctSessions, `${vec.id}: distinctSessions`);
      assert.equal(actual.isMastered, vec.expected.isMastered, `${vec.id}: isMastered`);
      assert.equal(actual.nextReviewIntervalDays, vec.expected.nextReviewIntervalDays, `${vec.id}: nextReviewIntervalDays`);
      assert.equal(actual.nextReviewDueDay, vec.expected.nextReviewDueDay, `${vec.id}: nextReviewDueDay`);
      if (typeof vec.expected.masteryPct === 'number') {
        assert.equal(actual.masteryPct, vec.expected.masteryPct, `${vec.id}: masteryPct`);
      }
      if (typeof vec.expected.minMasteryPct === 'number') {
        assert.ok(actual.masteryPct >= vec.expected.minMasteryPct, `${vec.id}: minMasteryPct`);
      }
      if (typeof vec.expected.maxMasteryPct === 'number') {
        assert.ok(actual.masteryPct <= vec.expected.maxMasteryPct, `${vec.id}: maxMasteryPct`);
      }
    } else if (typeof vec.evaluateAtDay === 'number') {
      const actual = evaluateOverdueMastery(vec.initialState, vec.evaluateAtDay, policy);
      assert.deepEqual(actual, vec.expected, `${vec.id}: overdue evaluation`);
    } else if (vec.skillSnapshot) {
      const tuning = loadJson('shared/data/tuning.json');
      const priority = tuning.mathSkills.levelPriority[vec.skillSnapshot.educationLevel];
      let weakest = null;
      let lowestScore = Infinity;
      for (const skill of priority) {
        const entry = vec.skillSnapshot.skills[skill];
        if (!entry) continue;
        // Include unpracticed skills (attempts === 0) with score 0
        const score = entry.attempts === 0 ? 0 : entry.masteryPct;
        if (score < lowestScore) {
          lowestScore = score;
          weakest = skill;
        }
      }
      assert.equal(weakest, vec.expected.weakestSkill, `${vec.id}: weakestSkill`);
    }
  }
});

test('version alignment across package.json, electron/package.json, and shared contracts', () => {
  const rootPkg = loadJson('package.json');
  const electronPkg = loadJson('electron/package.json');
  const tuning = loadJson('shared/data/tuning.json');
  const assets = loadJson('shared/assets/manifest.json');

  assert.equal(rootPkg.version, '3.8.0');
  assert.equal(electronPkg.version, '3.8.0');
  assert.equal(tuning.appVersion, '3.8.0');
  assert.equal(assets.appVersion, '3.8.0');
});

test('shared asset manifest covers all 47 GLBs, 5 PBR sets, 3 HDRIs, and 66 voice clip IDs', () => {
  const assets = loadJson('shared/assets/manifest.json');
  assert.equal(assets.models.length, 47);
  assert.equal(assets.pbrTextures.length, 5);
  assert.equal(assets.hdris.length, 3);
  assert.equal(assets.voices.clips.length, 66);

  const chest = assets.models.find((m) => m.id === 'treasure_chest');
  assert.ok(chest?.preservePivots, 'treasure_chest must preserve hinge pivots');

  for (const surface of assets.pbrTextures) {
    const normalMap = surface.maps.find((m) => m.kind === 'normal');
    assert.ok(normalMap, `${surface.surface} must define a normal map`);
    assert.equal(normalMap.godotImportPreset.normalMap, 1);
    assert.equal(normalMap.godotImportPreset.mipmaps, true);
    assert.equal(normalMap.godotImportPreset.compressMode, 2);
    assert.equal(normalMap.godotImportPreset.detect3dCompressTo, 0);
  }
});
