import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.tahafirat.liravo',
  appName: 'Liravo',
  webDir: 'dist',
  server: {
    iosScheme: 'capacitor',
    androidScheme: 'https',
    cleartext: false,
  },
  ios: {
    contentInset: 'never',
    backgroundColor: '#F7F5F0',
    allowsLinkPreview: false,
    preferredContentMode: 'mobile',
  },
  plugins: {
    StatusBar: {
      overlaysWebView: true,
      style: 'DEFAULT',
    },
  },
};

export default config;
