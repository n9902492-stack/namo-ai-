module.exports = ({ config }) => ({
  ...config,
  plugins: config.plugins.map(plugin =>
    Array.isArray(plugin) && plugin[0] === 'expo-build-properties'
      ? [plugin[0], { android: { usesCleartextTraffic: process.env.NEMO_ALLOW_HTTP === '1' } }]
      : plugin
  )
});
