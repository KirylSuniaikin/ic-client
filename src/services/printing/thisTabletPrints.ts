import { isKitchenShell } from "../../shared/platform/kitchenShell";
import { logger } from "../../shared/utils/logger";

export const THIS_TABLET_PRINTS_STORAGE_KEY: string = "ic_this_tablet_prints";

export type ThisTabletPrintsListener = (enabled: boolean) => void;

const listeners = new Set<ThisTabletPrintsListener>();

// Only the bundled Kitchen shell defaults to OFF: web and the legacy live-URL APK keep printing
// exactly as before until someone stores an explicit choice.
function defaultValue(): boolean {
    return !isKitchenShell();
}

export function getThisTabletPrints(): boolean {
    try {
        const stored = window.localStorage.getItem(THIS_TABLET_PRINTS_STORAGE_KEY);
        if (stored === "true") return true;
        if (stored === "false") return false;
    } catch (e) {
        logger.warn("Could not read the 'this tablet prints' setting, using the default:", e);
    }
    return defaultValue();
}

export function setThisTabletPrints(enabled: boolean): void {
    try {
        window.localStorage.setItem(THIS_TABLET_PRINTS_STORAGE_KEY, enabled ? "true" : "false");
    } catch (e) {
        logger.warn("Could not persist the 'this tablet prints' setting:", e);
    }
    // Snapshot so a listener that unsubscribes itself does not disturb the iteration.
    for (const listener of Array.from(listeners)) {
        try {
            listener(enabled);
        } catch (e) {
            logger.error("'this tablet prints' listener failed:", e);
        }
    }
}

export function subscribeThisTabletPrints(listener: ThisTabletPrintsListener): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}
