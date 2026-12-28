import type { CapacitorConfig } from '@capacitor/cli';

// Two apps from one web build. `npx cap sync android` prepares IC Workstation;
// `APP_SHELL=crew npx cap sync android` prepares IC Crew.
//
// Literals, not imports from src/shared/platform: this file is loaded by the Capacitor CLI
// outside CRA. kitchenApp.consistency.test.ts and crewApp.consistency.test.ts pin them.

// Android 15+ draws apps under the system bars; without this the top bar hides behind them.
const adjustMarginsForEdgeToEdge = 'auto';

const kitchen: CapacitorConfig = {
    appId: 'com.ic.kitchen',
    appName: 'IC Workstation',
    webDir: 'build',
    android: {
        adjustMarginsForEdgeToEdge,
        // Pinned so plugins added for IC Crew (push notifications) never land in the kitchen tablets' app.
        includePlugins: ['capacitor-secure-storage-plugin', 'cordova-plugin-bluetooth-serial'],
    },
    server: {
        hostname: 'kitchen.ic-pizza.com',
        androidScheme: 'https',
    },
};

const crew: CapacitorConfig = {
    appId: 'com.ic.crew',
    appName: 'IC Crew',
    webDir: 'build',
    android: {
        path: 'android-crew',
        adjustMarginsForEdgeToEdge,
        // No printer plugin: it would bring Bluetooth and location permissions to staff phones.
        includePlugins: ['capacitor-secure-storage-plugin', '@capacitor/push-notifications'],
    },
    ios: {
        path: 'ios-crew',
        // Keeps the page out from under the iPhone's status bar and home indicator; without it
        // the top bar sits behind the clock and the notch.
        contentInset: 'always',
        // Shown behind those two strips: the colour of the app's own top bar.
        backgroundColor: '#FBFAF6',
        includePlugins: ['capacitor-secure-storage-plugin', '@capacitor/push-notifications'],
    },
    server: {
        hostname: 'crew.ic-pizza.com',
        androidScheme: 'https',
    },
    plugins: {
        // iOS only: also show an alert that arrives while the app is open.
        PushNotifications: { presentationOptions: ['badge', 'sound', 'alert'] },
    },
};

const config: CapacitorConfig = process.env.APP_SHELL === 'crew' ? crew : kitchen;

export default config;
