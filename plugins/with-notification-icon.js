// Copies the status-bar icon (white silhouette, assets/notification/) into the
// generated Android project on every prebuild, as drawable ic_stat_saathi.
const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

const DENSITIES = ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi'];

module.exports = function withNotificationIcon(config) {
  return withDangerousMod(config, [
    'android',
    async (cfg) => {
      const res = path.join(cfg.modRequest.platformProjectRoot, 'app/src/main/res');
      for (const d of DENSITIES) {
        const src = path.join(cfg.modRequest.projectRoot, 'assets/notification', `drawable-${d}`, 'ic_stat_saathi.png');
        const dir = path.join(res, `drawable-${d}`);
        fs.mkdirSync(dir, { recursive: true });
        fs.copyFileSync(src, path.join(dir, 'ic_stat_saathi.png'));
      }
      return cfg;
    },
  ]);
};
