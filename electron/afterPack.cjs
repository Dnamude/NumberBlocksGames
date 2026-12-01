'use strict';

const { execFileSync } = require('node:child_process');
const path = require('node:path');

exports.default = async function afterPack(context) {
  if (process.platform !== 'darwin' || context.electronPlatformName !== 'darwin') {
    return;
  }

  const appFilename = `${context.packager.appInfo.productFilename}.app`;
  const appPath = path.join(context.appOutDir, appFilename);

  console.log(`[afterPack] Ad-hoc signing macOS app bundle: ${appPath}`);
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', appPath], {
    stdio: 'inherit',
  });
};
