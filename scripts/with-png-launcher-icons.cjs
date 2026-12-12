const fs = require('node:fs');
const path = require('node:path');
const { withFinalizedMod } = require('expo/config-plugins');

// Expo generates PNG data for launcher resources but gives the files a WebP extension.
function correctLauncherExtensions(root) {
  const res = path.join(root, 'android/app/src/main/res');
  for (const dir of fs.readdirSync(res).filter(name => name.startsWith('mipmap-'))) {
    for (const name of fs.readdirSync(path.join(res, dir))) {
      if (!/^ic_launcher(?:_round|_foreground)?\.webp$/.test(name)) continue;
      const file = path.join(res, dir, name);
      if (fs.readFileSync(file).readUInt32BE(0) !== 0x89504e47) {
        throw new Error('Expected PNG launcher image: ' + file);
      }
      fs.renameSync(file, file.replace(/\.webp$/, '.png'));
    }
  }
}

module.exports = config => withFinalizedMod(config, ['android', mod => {
  correctLauncherExtensions(mod.modRequest.projectRoot);
  return mod;
}]);
module.exports.correctLauncherExtensions = correctLauncherExtensions;
