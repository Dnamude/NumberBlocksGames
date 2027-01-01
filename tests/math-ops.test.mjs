import './_ts-loader.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const {
  MIN_NUMBERBLOCK,
  MAX_NUMBERBLOCK,
  resolveMathOp,
  resolveMakeTarget,
  isTrueMathEquation,
  buildBalancedChoices,
} = await import('../src/data/mathOps.ts');

const mathVectorsDoc = JSON.parse(
  fs.readFileSync(path.join(ROOT_DIR, 'shared', 'vectors', 'math-gates.json'), 'utf8')
);

function createMulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('MathOps (src/data/mathOps.ts)', () => {
  it('matches all 37 shared/vectors/math-gates.json vectors with 100% parity', () => {
    assert.ok(Array.isArray(mathVectorsDoc.vectors));
    assert.equal(mathVectorsDoc.vectors.length, 37);

    for (const vec of mathVectorsDoc.vectors) {
      const { op, left, operand, target } = vec.input;
      if (typeof target === 'number') {
        const res = resolveMakeTarget(left, operand, target);
        assert.equal(res.right, vec.expected.right, `${vec.id}: right mismatch`);
        assert.equal(res.result, vec.expected.result, `${vec.id}: result mismatch`);
        assert.equal(
          res.isValidEquation,
          vec.expected.isValidEquation,
          `${vec.id}: isValidEquation mismatch`
        );
        assert.equal(
          res.nonMathReward,
          vec.expected.nonMathReward,
          `${vec.id}: nonMathReward mismatch`
        );
        assert.equal(res.equationText, vec.expected.equationText, `${vec.id}: equationText mismatch`);
        if (typeof vec.expected.hitTarget === 'boolean') {
          assert.equal(res.hitTarget, vec.expected.hitTarget, `${vec.id}: hitTarget mismatch`);
        }
        if (res.valid) {
          assert.equal(
            isTrueMathEquation('+', res.left, res.right, res.result),
            true,
            `${vec.id}: equation must be mathematically true`
          );
        }
      } else {
        const res = resolveMathOp(op, left, operand);
        assert.equal(res.right, vec.expected.right, `${vec.id}: right mismatch`);
        assert.equal(res.result, vec.expected.result, `${vec.id}: result mismatch`);
        assert.equal(
          res.isValidEquation,
          vec.expected.isValidEquation,
          `${vec.id}: isValidEquation mismatch`
        );
        assert.equal(
          res.nonMathReward,
          vec.expected.nonMathReward,
          `${vec.id}: nonMathReward mismatch`
        );
        assert.equal(res.equationText, vec.expected.equationText, `${vec.id}: equationText mismatch`);
        if (res.valid) {
          assert.equal(
            isTrueMathEquation(op, res.left, res.right, res.result),
            true,
            `${vec.id}: equation must be mathematically true`
          );
        }
      }
    }

    // Explicit resolveMakeTarget verification (exact hit, miss, and clamped overflow)
    const hit10 = resolveMakeTarget(6, 4, 10);
    assert.equal(hit10.valid, true);
    assert.equal(hit10.hitTarget, true);
    assert.equal(hit10.equationText, '6 + 4 = 10');

    const miss10 = resolveMakeTarget(6, 3, 10);
    assert.equal(miss10.valid, true);
    assert.equal(miss10.hitTarget, false);
    assert.equal(miss10.needed, 4);

    const clamp20 = resolveMakeTarget(18, 5, 20);
    assert.equal(clamp20.valid, true);
    assert.equal(clamp20.right, 2);
    assert.equal(clamp20.result, 20);
    assert.equal(clamp20.hitTarget, true);
    assert.equal(clamp20.equationText, '18 + 2 = 20');
  });

  it('produces 100% mathematically true equations across the exhaustive 1,600-combination matrix', () => {
    const ops = ['+', '-', '×', '÷'];
    let totalChecked = 0;
    let validCount = 0;

    for (const op of ops) {
      for (let left = MIN_NUMBERBLOCK; left <= MAX_NUMBERBLOCK; left++) {
        for (let operand = MIN_NUMBERBLOCK; operand <= MAX_NUMBERBLOCK; operand++) {
          totalChecked++;
          const res = resolveMathOp(op, left, operand);

          assert.equal(res.left, left);
          assert.equal(res.op, op);
          assert.ok(
            Number.isInteger(res.result) &&
              res.result >= MIN_NUMBERBLOCK &&
              res.result <= MAX_NUMBERBLOCK,
            `${left} ${op} ${operand}: result ${res.result} out of 1..20`
          );

          if (res.valid) {
            validCount++;
            assert.equal(res.isValidEquation, true);
            assert.equal(res.nonMathReward, false);
            assert.ok(res.right > 0);
            assert.equal(
              isTrueMathEquation(op, res.left, res.right, res.result),
              true,
              `${left} ${op} ${operand} resolved to false equation ${res.equationText}`
            );
            assert.equal(res.equationText, `${res.left} ${op} ${res.right} = ${res.result}`);
          } else {
            assert.equal(res.isValidEquation, false);
            assert.equal(res.nonMathReward, true);
            assert.equal(res.right, 0);
            assert.equal(res.result, left);
            assert.equal(res.equationText, null);

            // Prove no valid equation existed in the allowed operand range
            if (op === '+') {
              assert.equal(left, MAX_NUMBERBLOCK);
            } else if (op === '-') {
              assert.equal(left, MIN_NUMBERBLOCK);
            } else if (op === '×') {
              for (let f = Math.min(operand, MAX_NUMBERBLOCK); f >= 2; f--) {
                assert.ok(left * f > MAX_NUMBERBLOCK);
              }
            } else if (op === '÷') {
              for (let d = Math.min(operand, left); d >= 2; d--) {
                assert.notEqual(left % d, 0);
              }
            }
          }
        }
      }
    }

    assert.equal(totalChecked, 1600);
    assert.ok(validCount > 800, `Expected substantial valid equations, got ${validCount}`);
  });

  it('distributes buildBalancedChoices answers uniformly (~33.3% ± 3% per slot) across 10,000 generated questions with zero duplicates', () => {
    const rng = createMulberry32(0x2026cafe);
    const slotCounts = [0, 0, 0];
    const TRIALS = 10_000;
    const ops = ['+', '-', '×', '÷'];

    for (let i = 0; i < TRIALS; i++) {
      const op = ops[i % ops.length];
      let minVal = 1;
      let maxVal = 20;
      let left = 1 + Math.floor(rng() * 10);
      let right = 1 + Math.floor(rng() * 10);
      let correct = 1;

      if (op === '+') {
        maxVal = i % 3 === 0 ? 10 : 20;
        left = 1 + Math.floor(rng() * Math.max(1, maxVal - 1));
        right = 1 + Math.floor(rng() * Math.max(1, maxVal - left));
        correct = left + right;
      } else if (op === '-') {
        maxVal = i % 3 === 0 ? 10 : 20;
        left = 2 + Math.floor(rng() * (maxVal - 1));
        right = 1 + Math.floor(rng() * (left - 1));
        correct = left - right;
      } else if (op === '×') {
        left = 1 + Math.floor(rng() * 5);
        right = 2 + Math.floor(rng() * Math.max(1, Math.floor(20 / left) - 1));
        correct = Math.min(20, left * right);
      } else {
        right = 2 + Math.floor(rng() * 4);
        correct = 1 + Math.floor(rng() * Math.floor(20 / right));
        left = correct * right;
      }

      const choices = buildBalancedChoices(correct, minVal, maxVal, rng, op, left, right);
      assert.equal(choices.length, 3, `Trial ${i}: expected 3 choices`);
      assert.equal(new Set(choices).size, 3, `Trial ${i}: duplicate choices ${JSON.stringify(choices)}`);

      for (const c of choices) {
        assert.ok(Number.isInteger(c), `Trial ${i}: non-integer choice ${c}`);
        assert.ok(
          c >= minVal && c <= maxVal,
          `Trial ${i}: choice ${c} out of bounds [${minVal}, ${maxVal}]`
        );
      }

      const answerSlot = choices.indexOf(correct);
      assert.ok(
        answerSlot >= 0 && answerSlot <= 2,
        `Trial ${i}: correct answer ${correct} missing from ${JSON.stringify(choices)}`
      );
      slotCounts[answerSlot]++;
    }

    for (let slot = 0; slot < 3; slot++) {
      const pct = (slotCounts[slot] / TRIALS) * 100;
      assert.ok(
        pct >= 30.33 && pct <= 36.33,
        `Slot ${slot} bias detected: ${pct.toFixed(2)}% (counts=${JSON.stringify(slotCounts)})`
      );
    }
  });

  it('handles edge bounds and degenerate ranges safely in buildBalancedChoices', () => {
    const rng = createMulberry32(42);
    assert.deepEqual(buildBalancedChoices(5, 5, 5, rng), [5]);

    const twoRange = buildBalancedChoices(1, 1, 2, rng);
    assert.equal(twoRange.length, 2);
    assert.equal(new Set(twoRange).size, 2);
    assert.ok(twoRange.includes(1) && twoRange.includes(2));

    for (const edgeAns of [1, 2, 19, 20]) {
      const choices = buildBalancedChoices(edgeAns, 1, 20, rng, '+', 1, edgeAns - 1);
      assert.equal(choices.length, 3);
      assert.equal(new Set(choices).size, 3);
      assert.ok(choices.includes(edgeAns));
      assert.ok(choices.every((c) => c >= 1 && c <= 20));
    }
  });
});
