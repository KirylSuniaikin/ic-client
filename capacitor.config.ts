import type { CapacitorConfig } from '@capacitor/cli';

// Literals, not imports from src/shared/platform/kitchenApp.ts: this file is loaded by the
// Capacitor CLI outside CRA. kitchenApp.consistency.test.ts pins them to that module.
const config: CapacitorConfig = {
    appId: 'com.ic.kitchen',
    appName: 'IC Kitchen',
    webDir: 'build',
    android: {
        // Android 15+ draws apps under the system bars; without this the top bar hides behind them.
        adjustMarginsForEdgeToEdge: 'auto',
    },
    server: {
        hostname: 'kitchen.ic-pizza.com',
        androidScheme: 'https',
    },
};

export default config;
