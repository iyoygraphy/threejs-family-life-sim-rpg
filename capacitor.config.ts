/**
 * Capacitor offline Android configuration for Rumah Aizah.
 * Bundles the built offline Vite web game (dist/) directly inside the Android APK
 * with zero internet dependency, landscape screen lock, and minimal permissions.
 */
const config = {
  appId: 'com.keluarga.rumahaizah',
  appName: 'Rumah Aizah',
  webDir: 'dist',
  bundledWebRuntime: false,
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
    backgroundColor: '#231915',
  },
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
};

export default config;
