import { Capacitor } from "@capacitor/core";
import { KITCHEN_HOSTNAME } from "./kitchenApp";

/**
 * true ONLY inside the bundled IC Workstation shell: a Capacitor native platform whose WebView
 * hostname is KITCHEN_HOSTNAME. false on web AND in the legacy live-URL APK (com.ic.app2),
 * which is native but serves https://ic-pizza.com. Evaluated on every call (never cached).
 */
export function isKitchenShell(): boolean {
    if (typeof window === "undefined") {
        return false;
    }
    return Capacitor.isNativePlatform() && window.location.hostname === KITCHEN_HOSTNAME;
}
