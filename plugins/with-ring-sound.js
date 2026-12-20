// Copies Saathi's ring (assets/sounds/saathi_ring.ogg) into the generated Android
// project on every prebuild, as res/raw/saathi_ring: the call channel's sound.
const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

module.exports = function withRingSound(config) {
  return withDangerousMod(config, [
    'android',
    async (cfg) => {
      const dir = path.join(cfg.modRequest.platformProjectRoot, 'app/src/main/res/raw');
      fs.mkdirSync(dir, { recursive: true });
      fs.copyFileSync(path.join(cfg.modRequest.projectRoot, 'assets/sounds/saathi_ring.ogg'), path.join(dir, 'saathi_ring.ogg'));
      return cfg;
    },
  ]);
};
