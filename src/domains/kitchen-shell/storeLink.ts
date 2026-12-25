import { Capacitor } from "@capacitor/core";

export type StoreKind = "google-play" | "app-store";

export function getStoreKind(): StoreKind {
    return Capacitor.getPlatform() === "ios" ? "app-store" : "google-play";
}

interface StoreLinks {
    storeUrl: string | null;
    iosStoreUrl: string | null;
}

/**
 * The store page for this device, or null. Never falls back to the other store: an iPhone cannot
 * install from Google Play. The server sends "" for a link that is not configured yet.
 */
export function pickStoreUrl(links: StoreLinks): string | null {
    const url = getStoreKind() === "app-store" ? links.iosStoreUrl : links.storeUrl;
    return isHttpsUrl(url) ? url : null;
}

export function isHttpsUrl(value: string | null): value is string {
    if (!value) return false;
    try {
        return new URL(value).protocol === "https:";
    } catch (error) {
        // An unparsable URL from the backend simply means "no store link".
        return false;
    }
}
