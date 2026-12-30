const fs = require("node:fs");
const path = require("node:path");
const appJson = require("./app.json");

/**
 * Firebase Auth native membutuhkan google-services.json (di-gitignore).
 * Unduh dari Firebase Console untuk paket com.dockkey.app + SHA-1 rilis.
 * Set DOCKKEY_REQUIRE_FIREBASE=1 agar build gagal bila file belum ada.
 */
module.exports = () => {
  const isPreview = process.env.APP_VARIANT === "preview";
  const googleServicesPath = path.join(__dirname, "google-services.json");
  const hasGoogleServices = fs.existsSync(googleServicesPath);
  const expo = appJson.expo;
  const plugins = [...(expo.plugins ?? [])];

  if (hasGoogleServices) {
    plugins.push("@react-native-firebase/app", "@react-native-firebase/auth");
  } else if (process.env.DOCKKEY_REQUIRE_FIREBASE === "1") {
    throw new Error(
      "DOCKKEY_REQUIRE_FIREBASE=1 tetapi apps/mobile/google-services.json tidak ada. Unduh dari Firebase Console (Android com.dockkey.app)."
    );
  }

  return {
    ...expo,
    name: isPreview ? "DockKey Preview" : expo.name,
    scheme: isPreview ? "dockkey-preview" : expo.scheme,
    android: {
      ...expo.android,
      ...(hasGoogleServices ? { googleServicesFile: "./google-services.json" } : {})
    },
    plugins
  };
};
