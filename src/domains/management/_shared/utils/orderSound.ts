import { useSyncExternalStore } from "react";
import { logger } from "../../../../shared/utils/logger";

export const ORDER_SOUND_STORAGE_KEY = "orderSoundMuted";
const MUTED = "true";

const listeners = new Set<() => void>();
// Held in memory too, so the choice still applies for this session when storage is blocked.
let muted: boolean | null = null;

function readStored(): boolean {
    try {
        return window.localStorage.getItem(ORDER_SOUND_STORAGE_KEY) === MUTED;
    } catch (err) {
        logger.warn("Order sound: local storage unreadable, the sound stays on:", err);
        return false;
    }
}

/** Whether this device keeps quiet when an order arrives. Off unless staff muted it here. */
export function isOrderSoundMuted(): boolean {
    if (muted === null) muted = readStored();
    return muted;
}

/** Remembered on this device only: a kitchen with several tablets mutes all but one. */
export function setOrderSoundMuted(next: boolean): void {
    muted = next;
    try {
        if (next) window.localStorage.setItem(ORDER_SOUND_STORAGE_KEY, MUTED);
        else window.localStorage.removeItem(ORDER_SOUND_STORAGE_KEY);
    } catch (err) {
        logger.warn("Order sound: local storage unwritable, the choice lasts until reload:", err);
    }
    listeners.forEach(listener => listener());
}

function onStorage(event: StorageEvent): void {
    if (event.key !== null && event.key !== ORDER_SOUND_STORAGE_KEY) return;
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

/** Follows the switch live, so muting takes effect without a reload. */
export function useOrderSoundMuted(): boolean {
    return useSyncExternalStore(subscribe, isOrderSoundMuted);
}
