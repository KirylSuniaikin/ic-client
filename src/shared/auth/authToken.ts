import type { SecureStoragePluginPlugin } from "capacitor-secure-storage-plugin";
import { getStaffShell } from "../platform/staffShell";
import { logger } from "../utils/logger";

export const AUTH_TOKEN_STORAGE_KEY: string = "jwt_token";
/** IC Crew only: the long-lived token that buys a new access token. Never kept in localStorage. */
export const REFRESH_TOKEN_STORAGE_KEY: string = "staff_refresh_token";
export const AUTH_TOKEN_INIT_TIMEOUT_MS: number = 5000;

// Secure mode = a bundled staff app (Kitchen, Crew) AND init has run. Anywhere else (web, the legacy live-URL APK, tests
// that mock the shell without init) every call goes straight to localStorage, exactly as before.
let initialised = false;
let cache: string | null = null;
let refreshCache: string | null = null;
let plugin: SecureStoragePluginPlugin | null = null;
let initPromise: Promise<void> | null = null;

// Writes are serialised so a remove can never overtake an earlier set.
let inFlight = 0;
let tail: Promise<void> = Promise.resolve();

function inSecureMode(): boolean {
    return initialised && getStaffShell() !== null;
}

function removeLegacyCopy(): void {
    localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
}

function requirePlugin(): SecureStoragePluginPlugin {
    if (!plugin) {
        throw new Error("Secure storage plugin is not available");
    }
    return plugin;
}

function enqueue(op: () => Promise<unknown>, onError: (error: unknown) => void): void {
    const run = (): Promise<void> => {
        try {
            return op().then(() => undefined, onError);
        } catch (error) {
            onError(error);
            return Promise.resolve();
        }
    };
    // Idle queue: dispatch the native call synchronously, because callers may reload the page
    // right after clearing, which wipes JS memory before a deferred call could run.
    const started = inFlight === 0 ? run() : tail.then(run);
    inFlight += 1;
    tail = started.then(() => {
        inFlight -= 1;
    });
}

export function getAuthToken(): string | null {
    if (inSecureMode()) {
        return cache;
    }
    return localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
}

export function setAuthToken(token: string): void {
    if (!inSecureMode()) {
        localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
        return;
    }
    cache = token;
    removeLegacyCopy();
    enqueue(
        () => requirePlugin().set({ key: AUTH_TOKEN_STORAGE_KEY, value: token }),
        (error) => logger.error("Failed to persist the auth token to secure storage", error)
    );
}

export function clearAuthToken(): void {
    if (!inSecureMode()) {
        localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
        return;
    }
    cache = null;
    removeLegacyCopy();
    enqueue(
        () => requirePlugin().remove({ key: AUTH_TOKEN_STORAGE_KEY }),
        // A missing key is the common benign cause: Android remove rejects for it.
        (error) => logger.warn("Failed to remove the auth token from secure storage", error)
    );
}

// Web and IC Workstation get no refresh token: Kitchen's workstation token never expires.
function holdsRefreshToken(): boolean {
    return inSecureMode() && getStaffShell() === "crew";
}

export function getRefreshToken(): string | null {
    return holdsRefreshToken() ? refreshCache : null;
}

/** A no-op outside IC Crew, so callers can pass whatever the login response carried. */
export function setRefreshToken(token: string): void {
    if (!holdsRefreshToken()) return;
    refreshCache = token;
    enqueue(
        () => requirePlugin().set({ key: REFRESH_TOKEN_STORAGE_KEY, value: token }),
        (error) => logger.error("Failed to persist the refresh token to secure storage", error)
    );
}

export function clearRefreshToken(): void {
    if (!holdsRefreshToken()) return;
    refreshCache = null;
    enqueue(
        () => requirePlugin().remove({ key: REFRESH_TOKEN_STORAGE_KEY }),
        (error) => logger.warn("Failed to remove the refresh token from secure storage", error)
    );
}

async function loadFromSecureStorage(isAbandoned: () => boolean): Promise<void> {
    try {
        const module = await import("capacitor-secure-storage-plugin");
        const loaded = module.SecureStoragePlugin;
        if (isAbandoned()) return;
        plugin = loaded;

        // keys() rather than matching a rejection message: the text differs per platform/version.
        const { value: storedKeys } = await loaded.keys();
        if (isAbandoned()) return;
        if (getStaffShell() === "crew" && storedKeys.includes(REFRESH_TOKEN_STORAGE_KEY)) {
            const { value } = await loaded.get({ key: REFRESH_TOKEN_STORAGE_KEY });
            if (isAbandoned()) return;
            refreshCache = value ? value : null;
        }
        const legacy = localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);

        if (storedKeys.includes(AUTH_TOKEN_STORAGE_KEY)) {
            const { value } = await loaded.get({ key: AUTH_TOKEN_STORAGE_KEY });
            if (isAbandoned()) return;
            cache = value ? value : null;
            if (legacy !== null) removeLegacyCopy();
            return;
        }

        if (legacy) {
            cache = legacy;
            try {
                await loaded.set({ key: AUTH_TOKEN_STORAGE_KEY, value: legacy });
                if (!isAbandoned()) removeLegacyCopy();
            } catch (error) {
                // Keep the localStorage copy so the next launch retries the migration.
                logger.error("Failed to migrate the auth token to secure storage", error);
            }
            return;
        }

        cache = null;
    } catch (error) {
        if (isAbandoned()) return;
        logger.error("Failed to load the auth token from secure storage", error);
        cache = null;
        refreshCache = null;
    }
}

export function initAuthTokenStorage(): Promise<void> {
    if (initPromise) return initPromise;

    if (getStaffShell() === null) {
        initPromise = Promise.resolve();
        return initPromise;
    }

    initPromise = new Promise<void>((resolve) => {
        let abandoned = false;
        let timer: ReturnType<typeof setTimeout> | undefined;

        const finish = (): void => {
            if (timer !== undefined) clearTimeout(timer);
            initialised = true;
            resolve();
        };

        timer = setTimeout(() => {
            if (abandoned) return;
            abandoned = true;
            logger.error("Timed out loading the auth token from secure storage");
            cache = null;
            refreshCache = null;
            timer = undefined;
            finish();
        }, AUTH_TOKEN_INIT_TIMEOUT_MS);

        void loadFromSecureStorage(() => abandoned).then(() => {
            if (abandoned) return;
            abandoned = true;
            finish();
        });
    });
    return initPromise;
}

export function resetAuthTokenStorageForTests(): void {
    initialised = false;
    cache = null;
    refreshCache = null;
    plugin = null;
    initPromise = null;
    inFlight = 0;
    tail = Promise.resolve();
}
