
const IS_DEV = process.env.APP_VARIANT === "development";

module.exports = ({ config }) => {
  const plugins = (config.plugins ?? []).map((plugin) => {
    if (plugin === "expo-build-properties") {
      return IS_DEV
        ? [
            "expo-build-properties",
            {
              android: {
                usesCleartextTraffic: true,
              },
            },
          ]
        : plugin;
    }

    return plugin;
  });

  return {
    ...config,

    name: IS_DEV ? "BookLingo Dev" : "BookLingo",
    scheme: IS_DEV ? "myapp-dev" : config.scheme,

    android: {
      ...config.android,
      package: IS_DEV
        ? "com.stasstoun.bookreader.dev"
        : "com.stasstoun.bookreader",
    },

    plugins,

    extra: {
      ...config.extra,

      apiUrl: IS_DEV
        ? "http://192.168.0.103:8000/api"
        : "https://bookreader-lht1.onrender.com/api",
    },
  };
};
