import './_ts-loader.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

const { getAllCuratedExplorePuzzles } = await import('../src/data/exploreCurriculum.ts');
const { MATH_SKILL_ORDER } = await import('../src/data/mathProgressStore.ts');

const VALID_SKILLS = new Set(MATH_SKILL_ORDER);
const VALID_LEVELS = new Set(['explorer-2-4', 'builder-4-6', 'master-6-8']);

function createMulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleChoices(choices, rng) {
  const arr = [...choices];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

describe('Explore Curriculum Integrity Audit (src/data/exploreCurriculum.ts)', () => {
  it('audits all 594 curated Explore puzzles for valid choices, non-empty prompts, and valid skillKeys', () => {
    const puzzles = getAllCuratedExplorePuzzles();
    assert.ok(
      puzzles.length >= 594,
      `Expected >= 594 curated Explore puzzles, found ${puzzles.length}`
    );

    const seenIds = new Set();
    const skillsCovered = new Set();
    const levelsCovered = new Set();

    for (const p of puzzles) {
      assert.ok(typeof p.id === 'string' && p.id.trim().length > 0, 'Missing puzzle id');
      assert.equal(seenIds.has(p.id), false, `Duplicate curated puzzle id: ${p.id}`);
      seenIds.add(p.id);

      assert.ok(
        typeof p.prompt === 'string' && p.prompt.trim().length > 0,
        `${p.id}: empty prompt`
      );
      assert.ok(
        typeof p.greeting === 'string' && p.greeting.trim().length > 0,
        `${p.id}: empty greeting`
      );
      assert.ok(
        typeof p.hint === 'string' && p.hint.trim().length > 0,
        `${p.id}: empty hint`
      );
      assert.ok(
        typeof p.celebration === 'string' && p.celebration.trim().length > 0,
        `${p.id}: empty celebration`
      );
      assert.ok(
        typeof p.speakerName === 'string' && p.speakerName.trim().length > 0,
        `${p.id}: empty speakerName`
      );
      assert.ok(
        Number.isInteger(p.speakerNumber) && p.speakerNumber >= 1 && p.speakerNumber <= 20,
        `${p.id}: invalid speakerNumber ${p.speakerNumber}`
      );
      assert.ok(
        VALID_LEVELS.has(p.educationLevel),
        `${p.id}: invalid educationLevel ${p.educationLevel}`
      );
      levelsCovered.add(p.educationLevel);

      assert.ok(VALID_SKILLS.has(p.skillKey), `${p.id}: invalid skillKey ${p.skillKey}`);
      skillsCovered.add(p.skillKey);

      assert.ok(
        Array.isArray(p.choices) && p.choices.length >= 3 && p.choices.length <= 4,
        `${p.id}: choices length ${p.choices?.length} out of expected 3..4`
      );
      assert.equal(
        new Set(p.choices).size,
        p.choices.length,
        `${p.id}: duplicate choices ${JSON.stringify(p.choices)}`
      );
      for (const c of p.choices) {
        assert.ok(
          Number.isInteger(c) && Number.isFinite(c) && c >= 1,
          `${p.id}: invalid choice ${c}`
        );
      }

      const answerSlot = p.choices.indexOf(p.correctChoice);
      assert.ok(
        answerSlot >= 0,
        `${p.id}: correctChoice ${p.correctChoice} missing from choices ${JSON.stringify(p.choices)}`
      );

      // Curated template choices are emitted cleanly in ascending numerical order
      for (let i = 1; i < p.choices.length; i++) {
        assert.ok(
          p.choices[i] > p.choices[i - 1],
          `${p.id}: expected strictly ascending curated choices, got ${JSON.stringify(p.choices)}`
        );
      }
    }

    assert.equal(levelsCovered.size, 3, 'All 3 education levels must be covered');
    for (const skill of MATH_SKILL_ORDER) {
      assert.ok(skillsCovered.has(skill), `Curriculum missing coverage for skill '${skill}'`);
    }
  });

  it('produces balanced answer slot positions across all 594 puzzles when shuffled for presentation', () => {
    const puzzles = getAllCuratedExplorePuzzles();
    const rng = createMulberry32(0x1234abcd);
    const slotCounts3 = [0, 0, 0];
    const slotCounts4 = [0, 0, 0, 0];
    let total3 = 0;
    let total4 = 0;

    // 10 presentation passes over all 594 curated puzzles (= 5,940 presentations)
    for (let pass = 0; pass < 10; pass++) {
      for (const p of puzzles) {
        const presented = shuffleChoices(p.choices, rng);
        const slot = presented.indexOf(p.correctChoice);
        assert.ok(slot >= 0, `${p.id}: answer lost during shuffle`);
        if (presented.length === 3) {
          slotCounts3[slot]++;
          total3++;
        } else if (presented.length === 4) {
          slotCounts4[slot]++;
          total4++;
        }
      }
    }

    assert.ok(total3 > 0 && total4 > 0);
    for (let s = 0; s < 3; s++) {
      const pct = (slotCounts3[s] / total3) * 100;
      assert.ok(
        pct >= 30 && pct <= 36.7,
        `3-choice presented slot ${s} unbalanced: ${pct.toFixed(2)}%`
      );
    }
    for (let s = 0; s < 4; s++) {
      const pct = (slotCounts4[s] / total4) * 100;
      assert.ok(
        pct >= 22 && pct <= 28,
        `4-choice presented slot ${s} unbalanced: ${pct.toFixed(2)}%`
      );
    }
  });
});
