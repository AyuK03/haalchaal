// Turns on push (Firebase Cloud Messaging) only when google-services.json is present:
// CI writes it from the GOOGLE_SERVICES_JSON secret. Without the file the app builds
// the same and push stays off, so a fork or a local build needs no Firebase project.
const fs = require('fs');
const path = require('path');

module.exports = function withGoogleServices(config) {
  if (!fs.existsSync(path.join(__dirname, '..', 'google-services.json'))) return config;
  return { ...config, android: { ...config.android, googleServicesFile: './google-services.json' } };
};
