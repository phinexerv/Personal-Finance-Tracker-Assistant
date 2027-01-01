import type { CapacitorConfig } from '@capacitor/cli';

const LIVE_WEB_URL =
  process.env.CAPACITOR_SERVER_URL?.trim() ||
  'https://personal-finance-tracker-assistant.vercel.app';

const config: CapacitorConfig = {
  appId: 'id.financefleur.app',
  appName: 'Finance Fleur',
  webDir: 'capacitor-shell',
  server: {
    url: LIVE_WEB_URL,
    cleartext: false,
    errorPath: 'offline.html',
    allowNavigation: [
      'personal-finance-tracker-assistant.vercel.app',
      '*.vercel.app',
      'accounts.google.com',
      '*.google.com',
    ],
  },
  android: {
    backgroundColor: '#070912',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
