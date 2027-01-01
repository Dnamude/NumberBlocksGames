import { MathOperator, NumberblockId } from '../types/game';

export const MIN_NUMBERBLOCK = 1;
export const MAX_NUMBERBLOCK = 20;

export interface ResolvedMathOp {
  left: NumberblockId;
  op: MathOperator;
  /** Resolved operand; 0 means no true whole-number equation in 1..20 exists (show a non-maths reward instead). */
  right: number;
  result: NumberblockId;
  /** True iff right > 0 and the resulting equation is strictly mathematically true in 1..20. */
  valid: boolean;
  /** Alias matching shared/vectors/math-gates.json */
  isValidEquation: boolean;
  /** True when callers should grant a non-maths boost/celebration instead of showing an equation. */
  nonMathReward: boolean;
  /** Formatted exact equation string when valid, or null when invalid. */
  equationText: string | null;
}

export interface ResolvedMakeTargetOp extends ResolvedMathOp {
  target: NumberblockId;
  hitTarget: boolean;
  needed: number;
}

export function clampNumberblockValue(value: number): NumberblockId {
  return Math.max(
    MIN_NUMBERBLOCK,
    Math.min(MAX_NUMBERBLOCK, Math.round(Number.isFinite(value) ? value : 1))
  ) as NumberblockId;
}

/**
 * Pure math gate resolver guaranteeing 100% mathematically true whole-number
 * equations within 1..20. Exact parity with Godot's `MathOps.resolve()` and
 * `shared/vectors/math-gates.json`.
 *
 * When `right === 0` (`valid === false`), no valid equation can be formed
 * (e.g., 20 + n, 1 - n, 11 × 2, 7 ÷ 2) and callers should award a non-maths
 * turbo/celebration instead of displaying a clamped false equation.
 */
function makeResolvedResult(
  left: NumberblockId,
  op: MathOperator,
  right: number,
  result: NumberblockId
): ResolvedMathOp {
  const valid = right > 0;
  return {
    left,
    op,
    right,
    result,
    valid,
    isValidEquation: valid,
    nonMathReward: !valid,
    equationText: valid ? `${left} ${op} ${right} = ${result}` : null,
  };
}

export function resolveMathOp(
  op: MathOperator,
  left: number,
  operand: number
): ResolvedMathOp {
  const safeLeft = clampNumberblockValue(left);
  const safeOperand = Math.max(0, Math.round(Number.isFinite(operand) ? operand : 0));

  switch (op) {
    case '+': {
      const add = Math.max(0, Math.min(safeOperand, MAX_NUMBERBLOCK - safeLeft));
      return makeResolvedResult(safeLeft, op, add, (safeLeft + add) as NumberblockId);
    }

    case '-': {
      const sub = Math.max(0, Math.min(safeOperand, safeLeft - MIN_NUMBERBLOCK));
      return makeResolvedResult(safeLeft, op, sub, (safeLeft - sub) as NumberblockId);
    }

    case '×': {
      const startFactor = Math.min(safeOperand, MAX_NUMBERBLOCK);
      for (let f = startFactor; f >= 2; f--) {
        if (safeLeft * f <= MAX_NUMBERBLOCK) {
          return makeResolvedResult(safeLeft, op, f, (safeLeft * f) as NumberblockId);
        }
      }
      return makeResolvedResult(safeLeft, op, 0, safeLeft);
    }

    case '÷': {
      const startDivisor = Math.min(safeOperand, safeLeft);
      for (let d = startDivisor; d >= 2; d--) {
        if (safeLeft % d === 0) {
          const quotient = safeLeft / d;
          if (quotient >= MIN_NUMBERBLOCK && quotient <= MAX_NUMBERBLOCK) {
            return makeResolvedResult(safeLeft, op, d, quotient as NumberblockId);
          }
        }
      }
      return makeResolvedResult(safeLeft, op, 0, safeLeft);
    }
  }
}

/**
 * Resolves a "MAKE TARGET!" additive fork gate (e.g., Make 10 or Make 20),
 * matching `MathOps.resolve_make_target` and `shared/vectors/math-gates.json`.
 */
export function resolveMakeTarget(
  left: number,
  operand: number,
  target: number
): ResolvedMakeTargetOp {
  const safeLeft = clampNumberblockValue(left);
  const safeTarget = clampNumberblockValue(target);
  const base = resolveMathOp('+', safeLeft, operand);
  return {
    ...base,
    target: safeTarget,
    hitTarget: base.valid && base.result === safeTarget,
    needed: Math.max(0, safeTarget - safeLeft),
  };
}

/**
 * Verifies that an arithmetic equation is strictly true within whole numbers 1..20.
 */
export function isTrueMathEquation(
  op: MathOperator,
  left: number,
  right: number,
  result: number
): boolean {
  if (
    !Number.isInteger(left) ||
    !Number.isInteger(right) ||
    !Number.isInteger(result)
  ) {
    return false;
  }
  if (
    left < MIN_NUMBERBLOCK ||
    left > MAX_NUMBERBLOCK ||
    result < MIN_NUMBERBLOCK ||
    result > MAX_NUMBERBLOCK ||
    right <= 0
  ) {
    return false;
  }
  switch (op) {
    case '+':
      return left + right === result;
    case '-':
      return left - right === result;
    case '×':
      return right >= 2 && left * right === result;
    case '÷':
      return right >= 2 && left % right === 0 && left / right === result;
  }
}

function shuffleInPlace<T>(arr: T[], rng: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.max(0, Math.min(0.9999999, rng())) * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function computeWrongOperationCandidates(
  operation: string | undefined,
  left: number | undefined,
  right: number | undefined
): number[] {
  if (!operation || typeof left !== 'number' || typeof right !== 'number') {
    return [];
  }
  if (!Number.isFinite(left) || !Number.isFinite(right)) {
    return [];
  }

  const l = Math.round(left);
  const r = Math.round(right);
  const op = operation.trim();
  const candidates: number[] = [];

  if (op === '+') {
    // Common mistakes: subtracting instead of adding, multiplying small numbers, or repeating an operand
    candidates.push(Math.abs(l - r));
    if (l >= 2 && r >= 2) candidates.push(l * r);
  } else if (op === '-' || op === '−') {
    // Common mistakes: adding instead of subtracting, or off-by-one borrowing
    candidates.push(l + r);
  } else if (op === '×' || op === '*' || op.toLowerCase() === 'x') {
    // Classic multiplication misconceptions: adding instead of multiplying, or off by one group
    candidates.push(l + r);
    if (r > 1) candidates.push(l * (r - 1));
    candidates.push(l * (r + 1));
    if (l > 1) candidates.push((l - 1) * r);
  } else if (op === '÷' || op === '/') {
    // Classic division misconceptions: subtracting instead of dividing, or confusing divisor with quotient
    candidates.push(l - r);
    candidates.push(r);
  }

  return candidates;
}

/**
 * Generates 3 unique choices within [minVal, maxVal] with the correct answer placed
 * UNIFORMLY at random across slot 0, 1, or 2 (fixes audit defect B4).
 *
 * Distractors prioritize pedagogically meaningful mistakes:
 *   1) Wrong-operation mistakes (when operation, left, right are given)
 *   2) Off-by-one errors (correct ± 1)
 *   3) Off-by-two errors (correct ± 2)
 *   4) Nearby whole numbers within [minVal, maxVal]
 */
export function buildBalancedChoices(
  correct: number,
  minVal = MIN_NUMBERBLOCK,
  maxVal = MAX_NUMBERBLOCK,
  rng: () => number = Math.random,
  operation?: string,
  left?: number,
  right?: number
): number[] {
  const safeRng = (): number => {
    const v = rng();
    if (!Number.isFinite(v)) return 0;
    return Math.max(0, Math.min(0.9999999, v));
  };

  const lo = Math.round(Math.min(minVal, maxVal));
  const hi = Math.round(Math.max(minVal, maxVal));
  const ans = Math.max(lo, Math.min(hi, Math.round(correct)));

  // Handle degenerate ranges with fewer than 3 distinct integers gracefully
  const span = hi - lo + 1;
  if (span <= 1) {
    return [ans];
  }
  if (span === 2) {
    const other = ans === lo ? hi : lo;
    return safeRng() < 0.5 ? [ans, other] : [other, ans];
  }

  const isValidDistractor = (val: number, existing: Set<number>): boolean =>
    Number.isInteger(val) && val >= lo && val <= hi && val !== ans && !existing.has(val);

  const chosenDistractors: number[] = [];
  const used = new Set<number>([ans]);

  const pickFromTier = (tier: number[], maxToPick: number): void => {
    const filtered: number[] = [];
    const seenInTier = new Set<number>();
    for (const c of tier) {
      if (isValidDistractor(c, used) && !seenInTier.has(c)) {
        seenInTier.add(c);
        filtered.push(c);
      }
    }
    shuffleInPlace(filtered, safeRng);
    let picked = 0;
    for (const c of filtered) {
      if (chosenDistractors.length >= 2 || picked >= maxToPick) break;
      chosenDistractors.push(c);
      used.add(c);
      picked++;
    }
  };

  // Tier 0: Pedagogical wrong-operation distractor (at most 1 so the other stays close numerically)
  const wrongOps = computeWrongOperationCandidates(operation, left, right);
  if (wrongOps.length > 0 && safeRng() < 0.65) {
    pickFromTier(wrongOps, 1);
  }

  // Tier 1: Plausible off-by-one and off-by-two distractors
  // Mix ±1 and ±2 cleanly so we don't predictably bracket the answer (e.g. ans-1, ans, ans+1)
  const nearOffsets = shuffleInPlace([-1, 1, -2, 2], safeRng).map((d) => ans + d);
  // Ensure off-by-1 has strong priority while still mixing ±2 for variety
  const offByOne = shuffleInPlace([ans - 1, ans + 1], safeRng);
  const offByTwo = shuffleInPlace([ans - 2, ans + 2], safeRng);

  pickFromTier(offByOne, 1);
  if (chosenDistractors.length < 2) {
    pickFromTier([...offByTwo, ...offByOne, ...nearOffsets], 2 - chosenDistractors.length);
  }

  // Tier 2: Any remaining wrong-op candidates
  if (chosenDistractors.length < 2 && wrongOps.length > 0) {
    pickFromTier(wrongOps, 2 - chosenDistractors.length);
  }

  // Tier 3: Nearby offsets ±3..±5
  if (chosenDistractors.length < 2) {
    const midOffsets = [-3, 3, -4, 4, -5, 5].map((d) => ans + d);
    pickFromTier(midOffsets, 2 - chosenDistractors.length);
  }

  // Tier 4: Exhaustive fallback across [lo, hi]
  if (chosenDistractors.length < 2) {
    const remaining: number[] = [];
    for (let n = lo; n <= hi; n++) {
      if (isValidDistractor(n, used)) {
        remaining.push(n);
      }
    }
    pickFromTier(remaining, 2 - chosenDistractors.length);
  }

  // Uniformly assign correct answer to slot 0, 1, or 2 (exact 1/3 each, never sorted!)
  const answerSlot = Math.floor(safeRng() * 3);
  shuffleInPlace(chosenDistractors, safeRng);

  const result: number[] = [0, 0, 0];
  result[answerSlot] = ans;
  let dIdx = 0;
  for (let slot = 0; slot < 3; slot++) {
    if (slot === answerSlot) continue;
    result[slot] = chosenDistractors[dIdx++];
  }

  return result;
}
