import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.instasharp.app',
  appName: 'InstaSharp',
  webDir: 'dist',
  backgroundColor: '#070b14',
  android: {
    backgroundColor: '#070b14',
    allowMixedContent: false,
  },
  server: {
    androidScheme: 'https',
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: true,
      launchShowDuration: 600,
      backgroundColor: '#070b14',
      showSpinner: false,
      androidScaleType: 'CENTER_CROP',
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#070b14',
      overlaysWebView: false,
    },
  },
};

export default config;
