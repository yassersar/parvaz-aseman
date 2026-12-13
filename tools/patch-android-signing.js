/* Adds a release signing config to android/app/build.gradle after `npx cap add android`.
 * Values come from environment variables so no secret is stored in the repo:
 *   KEYSTORE_PATH, KEYSTORE_PASSWORD, KEY_ALIAS, KEY_PASSWORD
 * Usage: node tools/patch-android-signing.js
 */
'use strict';

var fs = require('fs');
var path = require('path');

var gradlePath = path.join(__dirname, '..', 'android', 'app', 'build.gradle');

if (!fs.existsSync(gradlePath)) {
  console.error('android/app/build.gradle not found. Run `npx cap add android` first.');
  process.exit(1);
}

var src = fs.readFileSync(gradlePath, 'utf8');

if (src.indexOf('parvazRelease') !== -1) {
  console.log('Signing config already present. Nothing to do.');
  process.exit(0);
}

var signingBlock = [
  '    signingConfigs {',
  '        parvazRelease {',
  '            storeFile file(System.getenv("KEYSTORE_PATH") ?: "../../release.keystore")',
  '            storePassword System.getenv("KEYSTORE_PASSWORD") ?: ""',
  '            keyAlias System.getenv("KEY_ALIAS") ?: ""',
  '            keyPassword System.getenv("KEY_PASSWORD") ?: ""',
  '        }',
  '    }',
  '',
  '    buildTypes {'
].join('\n');

if (src.indexOf('    buildTypes {') === -1) {
  console.error('Could not find buildTypes block in build.gradle.');
  process.exit(1);
}

src = src.replace('    buildTypes {', signingBlock);

src = src.replace(/release\s*\{/, 'release {\n            signingConfig signingConfigs.parvazRelease');

fs.writeFileSync(gradlePath, src);
console.log('Patched android/app/build.gradle with release signing config.');
