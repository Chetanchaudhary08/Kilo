module.exports = function (api) {
  api.cache(true);
  return {
    // babel-preset-expo (SDK 54) adds the react-native-worklets/reanimated plugin automatically.
    presets: [['babel-preset-expo', { jsxImportSource: 'nativewind' }], 'nativewind/babel'],
  };
};
