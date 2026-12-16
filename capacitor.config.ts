import type { CapacitorConfig } from '@capacitor/cli';

// Literals, not imports from src/shared/platform/kitchenApp.ts: this file is loaded by the
// Capacitor CLI outside CRA. kitchenApp.consistency.test.ts pins them to that module.
const config: CapacitorConfig = {
    appId: 'com.ic.kitchen',
    appName: 'IC Kitchen',
    webDir: 'build',
    server: {
        hostname: 'kitchen.ic-pizza.com',
        androidScheme: 'https',
    },
};

export default config;
