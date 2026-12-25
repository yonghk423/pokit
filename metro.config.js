const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

config.resolver.resolveRequest = (context, moduleName, platform) => {
  // The browser alias in @noble/hashes 1.8 rewrites its exported "./crypto"
  // to the unexported "./crypto.js". Use the package's native/default export.
  if (moduleName === '@noble/hashes/crypto') {
    return context.resolveRequest(
      { ...context, mainFields: context.mainFields.filter(field => field !== 'browser') },
      moduleName,
      platform,
    );
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
