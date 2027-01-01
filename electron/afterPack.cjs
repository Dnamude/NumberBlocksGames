'use strict';

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

/**
 * macOS afterPack signing & notarization hook:
 * - Always clears stray extended attributes (`xattr -cr`) before verification.
 * - When `CSC_LINK` is configured (Developer ID certificate present in CI),
 *   preserves the real Developer ID hardened-runtime signature and optionally
 *   submits for Apple notarization when `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`,
 *   and `APPLE_TEAM_ID` are set.
 * - When `CSC_LINK` is absent (local developer or unsigned CI build), applies a
 *   clean ad-hoc signature (`codesign --sign -`) and verifies strictly.
 */
exports.default = async function afterPack(context) {
  if (process.platform !== 'darwin' || context.electronPlatformName !== 'darwin') {
    return;
  }

  const appFilename = `${context.packager.appInfo.productFilename}.app`;
  const appPath = path.join(context.appOutDir, appFilename);

  try {
    execFileSync('xattr', ['-cr', appPath], { stdio: 'inherit' });
  } catch {
    // Ignore if no extended attributes exist
  }

  const hasDeveloperIdCert = Boolean(process.env.CSC_LINK && process.env.CSC_LINK.trim());
  const hasNotarizeCreds = Boolean(
    process.env.APPLE_ID &&
      process.env.APPLE_APP_SPECIFIC_PASSWORD &&
      process.env.APPLE_TEAM_ID
  );

  if (hasDeveloperIdCert) {
    console.log(
      `[afterPack] Developer ID signing active (CSC_LINK detected); skipping ad-hoc re-sign for ${appPath}`
    );
    if (hasNotarizeCreds) {
      const tmpZip = path.join(os.tmpdir(), `nbr-notarize-${Date.now()}.zip`);
      try {
        console.log('[afterPack] Submitting signed macOS bundle to Apple notarytool...');
        execFileSync('ditto', ['-c', '-k', '--keepParent', appPath, tmpZip], { stdio: 'inherit' });
        execFileSync(
          'xcrun',
          [
            'notarytool',
            'submit',
            tmpZip,
            '--apple-id',
            process.env.APPLE_ID,
            '--password',
            process.env.APPLE_APP_SPECIFIC_PASSWORD,
            '--team-id',
            process.env.APPLE_TEAM_ID,
            '--wait',
          ],
          { stdio: 'inherit' }
        );
        execFileSync('xcrun', ['stapler', 'staple', appPath], { stdio: 'inherit' });
        console.log('[afterPack] Apple notarization & stapling succeeded.');
      } finally {
        fs.rmSync(tmpZip, { force: true });
      }
    } else {
      console.log(
        '[afterPack] APPLE_ID / APPLE_APP_SPECIFIC_PASSWORD / APPLE_TEAM_ID not all set; skipping notarization.'
      );
    }
    return;
  }

  console.log(`[afterPack] No CSC_LINK configured; ad-hoc signing macOS app bundle: ${appPath}`);
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', appPath], {
    stdio: 'inherit',
  });
  execFileSync('codesign', ['--verify', '--deep', '--strict', appPath], {
    stdio: 'inherit',
  });
};
