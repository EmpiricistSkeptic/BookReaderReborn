
const IS_DEV = process.env.APP_VARIANT === "development";

const GOOGLE_WEB_CLIENT_ID = IS_DEV
  ? "810125388845-8h7497k526cp1nh6nmnht7us0l6ofgf1.apps.googleusercontent.com"
  : "934443580761-9vimh8meluioj28kq3n2smjsjkcoe4uh.apps.googleusercontent.com";

module.exports = ({ config }) => {
  const plugins = (config.plugins ?? []).map((plugin) => {
    const pluginName = Array.isArray(plugin) ? plugin[0] : plugin;

    if (pluginName === "react-native-nitro-auth") {
      const pluginOptions = Array.isArray(plugin) ? plugin[1] ?? {} : {};

      return [
        "react-native-nitro-auth",
        {
          ...pluginOptions,
          android: {
            ...(pluginOptions.android ?? {}),
            googleClientId: GOOGLE_WEB_CLIENT_ID,
          },
        },
      ];
    }

    if (pluginName === "expo-build-properties") {
      const pluginOptions = Array.isArray(plugin) ? plugin[1] ?? {} : {};

      return [
        "expo-build-properties",
        {
          ...pluginOptions,
          android: {
            ...(pluginOptions.android ?? {}),
            ...(IS_DEV
              ? {
                  usesCleartextTraffic: true,
                }
              : {}),
          },
        },
      ];
    }

    return plugin;
  });

  const hasSecureStorePlugin = plugins.some(
    (plugin) =>
      plugin === "expo-secure-store" ||
      (Array.isArray(plugin) && plugin[0] === "expo-secure-store")
  );

  if (!hasSecureStorePlugin) {
    plugins.push([
      "expo-secure-store",
      {
        configureAndroidBackup: true,
      },
    ]);
  }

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
