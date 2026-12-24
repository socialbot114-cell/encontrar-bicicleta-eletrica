import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.citybikes',
  appName: 'Encontrar Bicicleta Elétrica',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    // The background location plugin needs the legacy bridge: with the default one, location
    // updates stop reaching the WebView after a few minutes in the background.
    useLegacyBridge: true,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 2000,
      backgroundColor: "#0a0a0f",
      showSpinner: false,
      androidSplashResourceName: "splash",
    },
  },
};

export default config;
