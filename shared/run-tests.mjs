#!/usr/bin/env node
/**
 * Cross-suite test runner using Node 22 built-in `node:test`.
 * Discovers all `*.test.{mjs,js,ts}` files under `shared/tests/` and `tests/`.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

function collectTestFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTestFiles(full));
    } else if (entry.isFile() && /\.test\.(mjs|js|ts)$/i.test(entry.name)) {
      results.push(full);
    }
  }
  return results.sort();
}

const files = [
  ...collectTestFiles(path.join(ROOT_DIR, 'shared', 'tests')),
  ...collectTestFiles(path.join(ROOT_DIR, 'tests')),
];

if (files.length === 0) {
  console.error('[test] No test files found in shared/tests/ or tests/.');
  process.exit(1);
}

const hasTsTests = files.some((f) => f.endsWith('.ts'));
const nodeArgs = hasTsTests
  ? ['--experimental-strip-types', '--test', ...files]
  : ['--test', ...files];

const result = spawnSync(process.execPath, nodeArgs, {
  cwd: ROOT_DIR,
  stdio: 'inherit',
});

process.exit(result.status ?? 1);
