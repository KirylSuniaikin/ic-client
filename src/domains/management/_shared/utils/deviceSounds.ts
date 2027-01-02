import { useSyncExternalStore } from "react";
import { logger } from "../../../../shared/utils/logger";

export const ORDER_SOUND_STORAGE_KEY = "orderSoundMuted";
export const CLOSING_REMINDER_STORAGE_KEY = "closingReminderMuted";
const MUTED = "true";

export type DeviceSound = {
    isMuted: () => boolean;
    setMuted: (next: boolean) => void;
    /** Follows the switch live, so muting takes effect without a reload. */
    useMuted: () => boolean;
};

/**
 * One sound of this device that staff can switch off in Config. Remembered on the device only, not on
 * the branch or the account: a kitchen with several tablets mutes all but one. On unless muted here.
 */
function createDeviceSound(storageKey: string): DeviceSound {
    const listeners = new Set<() => void>();
    // Held in memory too, so the choice still applies for this session when storage is blocked.
    let muted: boolean | null = null;

    function readStored(): boolean {
        try {
            return window.localStorage.getItem(storageKey) === MUTED;
        } catch (err) {
            logger.warn(`Sound "${storageKey}": local storage unreadable, the sound stays on:`, err);
            return false;
        }
    }

    function isMuted(): boolean {
        if (muted === null) muted = readStored();
        return muted;
    }

    function setMuted(next: boolean): void {
        muted = next;
        try {
            if (next) window.localStorage.setItem(storageKey, MUTED);
            else window.localStorage.removeItem(storageKey);
        } catch (err) {
            logger.warn(`Sound "${storageKey}": local storage unwritable, the choice lasts until reload:`, err);
        }
        listeners.forEach(listener => listener());
    }

    function onStorage(event: StorageEvent): void {
        if (event.key !== null && event.key !== storageKey) return;
        muted = readStored();
        listeners.forEach(listener => listener());
    }

    function subscribe(listener: () => void): () => void {
        if (listeners.size === 0) window.addEventListener("storage", onStorage);
        listeners.add(listener);
        return () => {
            listeners.delete(listener);
            if (listeners.size === 0) window.removeEventListener("storage", onStorage);
        };
    }

    return { isMuted, setMuted, useMuted: () => useSyncExternalStore(subscribe, isMuted) };
}

/** New orders, edited orders and Keeta orders waiting for Accept. */
export const orderSound = createDeviceSound(ORDER_SOUND_STORAGE_KEY);
/** The reminder two hours before closing. */
export const closingReminderSound = createDeviceSound(CLOSING_REMINDER_STORAGE_KEY);
