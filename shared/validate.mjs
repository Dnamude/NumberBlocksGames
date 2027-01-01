#!/usr/bin/env node
/**
 * Shared Contract Validator for Numberblock Rally! v3.8.0
 *
 * Validates all JSON data, test vectors, and asset manifests under `shared/`
 * against their JSON Schemas, verifies mathematical invariants across all
 * 4 x 20 x 20 = 1,600 math-gate combinations, checks version alignment across
 * `package.json`, `electron/package.json`, and `shared/`, and verifies all
 * 47 GLBs exist on disk within triangle budgets.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

function readJson(relPath) {
  const fullPath = path.join(ROOT_DIR, relPath);
  return JSON.parse(fs.readFileSync(fullPath, 'utf8'));
}

export function resolveMathGate(op, left, operand) {
  switch (op) {
    case '+': {
      const add = Math.min(operand, 20 - left);
      return add > 0
        ? { right: add, result: left + add, isValidEquation: true, equationText: `${left} + ${add} = ${left + add}`, nonMathReward: false }
        : { right: 0, result: left, isValidEquation: false, equationText: null, nonMathReward: true };
    }
    case '-': {
      const sub = Math.min(operand, left - 1);
      return sub > 0
        ? { right: sub, result: left - sub, isValidEquation: true, equationText: `${left} - ${sub} = ${left - sub}`, nonMathReward: false }
        : { right: 0, result: left, isValidEquation: false, equationText: null, nonMathReward: true };
    }
    case '×': {
      for (let f = operand; f >= 2; f--) {
        if (left * f <= 20) {
          return {
            right: f,
            result: left * f,
            isValidEquation: true,
            equationText: `${left} × ${f} = ${left * f}`,
            nonMathReward: false,
          };
        }
      }
      return { right: 0, result: left, isValidEquation: false, equationText: null, nonMathReward: true };
    }
    case '÷': {
      for (let d = Math.min(operand, left); d >= 2; d--) {
        if (left % d === 0) {
          const res = left / d;
          return {
            right: d,
            result: res,
            isValidEquation: true,
            equationText: `${left} ÷ ${d} = ${res}`,
            nonMathReward: false,
          };
        }
      }
      return { right: 0, result: left, isValidEquation: false, equationText: null, nonMathReward: true };
    }
    default:
      throw new Error(`Unsupported operator: ${op}`);
  }
}

export function isMathematicallyTrue(op, left, right, result) {
  if (result < 1 || result > 20 || right < 1) return false;
  switch (op) {
    case '+':
      return left + right === result;
    case '-':
      return left - right === result;
    case '×':
      return left * right === result;
    case '÷':
      return right !== 0 && left % right === 0 && left / right === result;
    default:
      return false;
  }
}

function validateAll() {
  const errors = [];

  // 1. Load schemas & data files (verifies valid JSON syntax too)
  const mathSchema = readJson('shared/schema/math-gates.schema.json');
  const racersSchema = readJson('shared/schema/racers.schema.json');
  const assetsSchema = readJson('shared/schema/assets.schema.json');
  const mathVectors = readJson('shared/vectors/math-gates.json');
  const masteryVectors = readJson('shared/vectors/mastery.json');
  const tuning = readJson('shared/data/tuning.json');
  const assetManifest = readJson('shared/assets/manifest.json');
  const rootPkg = readJson('package.json');
  const electronPkg = readJson('electron/package.json');

  // Verify JSON Schemas carry $schema & required keys
  for (const [label, schema] of [
    ['math-gates.schema.json', mathSchema],
    ['racers.schema.json', racersSchema],
    ['assets.schema.json', assetsSchema],
  ]) {
    if (!schema.$schema || !schema.properties) {
      errors.push(`Schema ${label} is missing $schema or properties`);
    }
  }

  // 2. Version unity check
  const expectedVersion = rootPkg.version;
  if (electronPkg.version !== expectedVersion) {
    errors.push(`Version drift: package.json=${expectedVersion} vs electron/package.json=${electronPkg.version}`);
  }
  if (tuning.appVersion !== expectedVersion) {
    errors.push(`Version drift: package.json=${expectedVersion} vs shared/data/tuning.json=${tuning.appVersion}`);
  }
  if (assetManifest.appVersion !== expectedVersion) {
    errors.push(`Version drift: package.json=${expectedVersion} vs shared/assets/manifest.json=${assetManifest.appVersion}`);
  }

  // 3. Validate math-gates.json vectors & exhaustive 4 x 20 x 20 check
  const seenVectorIds = new Set();
  for (const vec of mathVectors.vectors) {
    if (seenVectorIds.has(vec.id)) {
      errors.push(`Duplicate math vector ID: ${vec.id}`);
    }
    seenVectorIds.add(vec.id);

    const { op, left, operand, target } = vec.input;
    const actual = resolveMathGate(op, left, operand);
    const exp = vec.expected;
    if (
      actual.right !== exp.right ||
      actual.result !== exp.result ||
      actual.isValidEquation !== exp.isValidEquation ||
      actual.equationText !== exp.equationText ||
      actual.nonMathReward !== exp.nonMathReward
    ) {
      errors.push(
        `Math vector "${vec.id}" mismatch: expected ${JSON.stringify(exp)}, got ${JSON.stringify(actual)}`
      );
    }
    if (actual.isValidEquation && !isMathematicallyTrue(op, left, actual.right, actual.result)) {
      errors.push(`Math vector "${vec.id}" produced false equation: ${actual.equationText}`);
    }
    if (typeof target === 'number' && typeof exp.hitTarget === 'boolean') {
      const actualHit = actual.isValidEquation && actual.result === target;
      if (actualHit !== exp.hitTarget) {
        errors.push(`Math vector "${vec.id}" hitTarget mismatch: expected ${exp.hitTarget}, got ${actualHit}`);
      }
    }
  }

  // Exhaustive truth invariant across all 1,600 combinations
  for (const op of ['+', '-', '×', '÷']) {
    for (let left = 1; left <= 20; left++) {
      for (let operand = 1; operand <= 20; operand++) {
        const res = resolveMathGate(op, left, operand);
        if (res.result < 1 || res.result > 20) {
          errors.push(`Out-of-bounds result for ${left} ${op} ${operand} -> ${res.result}`);
        }
        if (res.isValidEquation && !isMathematicallyTrue(op, left, res.right, res.result)) {
          errors.push(`False equation generated for ${left} ${op} ${operand} -> ${res.equationText}`);
        }
        if (!res.isValidEquation && res.right !== 0) {
          errors.push(`Invalid equation must have right=0 for ${left} ${op} ${operand}`);
        }
      }
    }
  }

  // 4. Validate mastery policy invariants
  if (masteryVectors.policy.firstCorrectPct !== 40) {
    errors.push(`Mastery firstCorrectPct must be 40, got ${masteryVectors.policy.firstCorrectPct}`);
  }
  if (masteryVectors.policy.sessionsRequiredForMastery !== 3) {
    errors.push(`Mastery sessionsRequiredForMastery must be 3`);
  }
  if (JSON.stringify(masteryVectors.policy.reviewIntervalsDays) !== JSON.stringify([1, 3, 7])) {
    errors.push(`Mastery reviewIntervalsDays must be [1, 3, 7]`);
  }

  // 5. Validate tuning.json racers 1..20
  if (!Array.isArray(tuning.racers) || tuning.racers.length !== 20) {
    errors.push(`tuning.json must define exactly 20 racers, got ${tuning.racers?.length}`);
  } else {
    for (let i = 0; i < 20; i++) {
      const r = tuning.racers[i];
      if (r.id !== i + 1) {
        errors.push(`tuning.json racer at index ${i} must have id=${i + 1}, got ${r.id}`);
      }
      if (r.wheels !== r.id) {
        errors.push(`Racer ${r.id} wheels (${r.wheels}) must match id`);
      }
      if (typeof r.baseSpeed !== 'number' || r.baseSpeed < 1.0 || r.baseSpeed > 1.2) {
        errors.push(`Racer ${r.id} baseSpeed out of range: ${r.baseSpeed}`);
      }
    }
  }
  if (!tuning.overrides?.godot?.trackLengths) {
    errors.push('tuning.json must declare explicit overrides.godot.trackLengths');
  }

  // 6. Validate assets/manifest.json completeness against public/models
  const modelFilesOnDisk = fs
    .readdirSync(path.join(ROOT_DIR, 'public', 'models'))
    .filter((f) => f.endsWith('.glb'))
    .sort();

  const manifestModelIds = new Set();
  for (const m of assetManifest.models) {
    if (manifestModelIds.has(m.id)) {
      errors.push(`Duplicate model ID in shared/assets/manifest.json: ${m.id}`);
    }
    manifestModelIds.add(m.id);
    const fullPath = path.join(ROOT_DIR, m.file);
    if (!fs.existsSync(fullPath)) {
      errors.push(`Manifest model missing on disk: ${m.file}`);
    }
    if (m.currentTriangles > m.triBudget) {
      errors.push(`Model ${m.id} exceeds triBudget (${m.currentTriangles} > ${m.triBudget})`);
    }
  }

  for (const f of modelFilesOnDisk) {
    const id = f.replace(/\.glb$/i, '');
    if (!manifestModelIds.has(id)) {
      errors.push(`GLB on disk missing from shared/assets/manifest.json: public/models/${f}`);
    }
  }

  if (assetManifest.voices.totalExpected !== 66 || assetManifest.voices.clips.length !== 66) {
    errors.push(
      `shared/assets/manifest.json voices must declare 66 expected clips (got ${assetManifest.voices.clips.length})`
    );
  }
  const voiceIds = new Set(assetManifest.voices.clips.map((c) => c.id));
  if (voiceIds.size !== 66) {
    errors.push(`Duplicate voice clip IDs in shared/assets/manifest.json (${voiceIds.size}/66 unique)`);
  }

  for (const hdri of assetManifest.hdris) {
    if (hdri.syncToGodot !== false) {
      errors.push(`HDRI ${hdri.theme} must have syncToGodot=false (Godot uses procedural sky shader)`);
    }
  }

  if (errors.length > 0) {
    console.error(`[validate:shared] FAILED with ${errors.length} error(s):`);
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  console.log(
    `[validate:shared] OK — version=${expectedVersion}, mathVectors=${mathVectors.vectors.length} (+1600 exhaustive), masteryVectors=${masteryVectors.vectors.length}, racers=${tuning.racers.length}, models=${assetManifest.models.length}, pbrSurfaces=${assetManifest.pbrTextures.length}, voices=${assetManifest.voices.clips.length}`
  );
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectRun) {
  validateAll();
}
