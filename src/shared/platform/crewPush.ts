import { Capacitor, registerPlugin } from "@capacitor/core";
import type { ActionPerformed, PushNotificationsPlugin, Token } from "@capacitor/push-notifications";
import { getAuthToken } from "../auth/authToken";
import {
    registerStaffDeviceToken,
    unregisterStaffDeviceToken,
    type StaffDevicePlatform,
    type StaffPushProvider,
} from "../api/management";
import { logger } from "../utils/logger";
import { CREW_APP_VERSION } from "./crewApp";
import { isCrewShell } from "./crewShell";

/** The backend sends every staff alert on this channel (CREW_PUSH_CONTRACT.md). */
export const CREW_NOTIFICATION_CHANNEL_ID: string = "crew_default";
const CREW_NOTIFICATION_CHANNEL_NAME: string = "IC Crew";
// Importance 4 = HIGH: the alert pops up on screen, as Telegram's did.
const HIGH_IMPORTANCE = 4;

interface CrewPushAvailabilityPlugin {
    isAvailable(): Promise<{ available: boolean }>;
}

export type CrewNotificationNavigator = (path: string) => void;

let listenersInstalled = false;
let navigator: CrewNotificationNavigator | null = null;
let pendingPath: string | null = null;
// The token this phone last sent to the backend, so sign-out can remove exactly that one.
let registeredToken: string | null = null;

// Loaded on first use: only IC Crew ever needs it, so the website never downloads it. Wrapped in an
// object because a Capacitor plugin is a proxy that answers every property, `then` included: resolving
// a promise with it directly makes the runtime call "PushNotifications.then()" and reject.
async function loadPushPlugin(): Promise<{ push: PushNotificationsPlugin }> {
    const module = await import("@capacitor/push-notifications");
    return { push: module.PushNotifications };
}

/**
 * Android without google-services.json has no Firebase, and the plugin's register() then throws on
 * the native side, which crashes the app. android-crew's CrewPushPlugin says whether Firebase is
 * configured. iOS talks to APNs directly and needs no such file.
 */
async function isPushAvailable(): Promise<boolean> {
    const platform = Capacitor.getPlatform();
    if (platform === "ios") return true;
    if (platform !== "android") return false;
    try {
        const { available } = await registerPlugin<CrewPushAvailabilityPlugin>("CrewPush").isAvailable();
        return available;
    } catch (error) {
        logger.warn("Could not tell whether push notifications are configured", error);
        return false;
    }
}

function devicePlatform(): StaffDevicePlatform {
    return Capacitor.getPlatform() === "ios" ? "ios" : "android";
}

function pushProvider(platform: StaffDevicePlatform): StaffPushProvider {
    return platform === "ios" ? "apns" : "fcm";
}

/** Only a path inside this app: a notification must never send the WebView to another site. */
export function isInAppPath(value: unknown): value is string {
    return typeof value === "string"
        && value.startsWith("/")
        && !value.startsWith("//")
        && !value.includes("\\");
}

function openPath(path: string): void {
    if (navigator) {
        navigator(path);
        return;
    }
    // Tapped before the app finished starting: the router picks it up when it mounts.
    pendingPath = path;
}

function handleTap(action: ActionPerformed): void {
    const data: unknown = action.notification.data;
    const path: unknown = typeof data === "object" && data !== null && "path" in data ? data.path : undefined;
    if (!isInAppPath(path)) {
        logger.warn("Ignoring a notification tap without a valid in-app path");
        return;
    }
    openPath(path);
}

async function sendToken(token: Token): Promise<void> {
    // FCM can hand over a new token at any moment; only a signed-in person owns it.
    if (getAuthToken() === null) return;
    const platform = devicePlatform();
    try {
        await registerStaffDeviceToken({
            token: token.value,
            platform,
            provider: pushProvider(platform),
            appVersion: CREW_APP_VERSION,
        });
        registeredToken = token.value;
    } catch (error) {
        // Telegram stays the fallback for this person until the next start retries.
        logger.error("Failed to send the device token", error);
    }
}

/**
 * Listens for notification taps and new device tokens. Called once at start-up, before sign-in, so
 * a tap that launched the app is not missed: the plugin holds that event until a listener exists.
 */
export async function installCrewPushListeners(): Promise<void> {
    if (!isCrewShell() || listenersInstalled) return;
    listenersInstalled = true;
    try {
        const { push } = await loadPushPlugin();
        await push.addListener("pushNotificationActionPerformed", handleTap);
        await push.addListener("registration", (token: Token) => {
            void sendToken(token);
        });
        await push.addListener("registrationError", (error: { error: string }) => {
            logger.error("Push registration failed", error.error);
        });
    } catch (error) {
        listenersInstalled = false;
        logger.error("Failed to install the push notification listeners", error);
    }
}

/**
 * Signed-in IC Crew only: asks for notification permission (Android 13+ and iOS show a prompt) and
 * registers this phone. The token arrives through the "registration" listener.
 */
export async function registerCrewPushDevice(): Promise<void> {
    if (!isCrewShell()) return;
    if (!(await isPushAvailable())) {
        logger.info("Push notifications are not configured in this build");
        return;
    }
    try {
        const { push } = await loadPushPlugin();
        await installCrewPushListeners();
        if (devicePlatform() === "android") {
            await push.createChannel({
                id: CREW_NOTIFICATION_CHANNEL_ID,
                name: CREW_NOTIFICATION_CHANNEL_NAME,
                importance: HIGH_IMPORTANCE,
            });
        }
        let permission = await push.checkPermissions();
        if (permission.receive === "prompt" || permission.receive === "prompt-with-rationale") {
            permission = await push.requestPermissions();
        }
        if (permission.receive !== "granted") {
            logger.info("Notification permission was not granted");
            return;
        }
        await push.register();
    } catch (error) {
        logger.error("Failed to register for push notifications", error);
    }
}

/** The token this phone last sent to the backend, so sign-out can name exactly that one. */
export function getRegisteredDeviceToken(): string | null {
    return registeredToken;
}

export type UnregisterOptions = {
    /**
     * DELETE the token with the access token. Only needed when sign-out has no refresh token to
     * hand it to: the staff logout call removes the device token it is given, even after the access
     * token has expired.
     */
    removeOnServer: boolean;
};

/** Sign-out: stops this person's alerts reaching the phone. Never rejects: a failure must not keep anyone signed in. */
export async function unregisterCrewPushDevice(options: UnregisterOptions): Promise<void> {
    if (!isCrewShell()) return;
    const token = registeredToken;
    registeredToken = null;
    if (options.removeOnServer && token !== null) {
        try {
            await unregisterStaffDeviceToken(token);
        } catch (error) {
            logger.warn("Failed to remove the device token from the server", error);
        }
    }
    if (!(await isPushAvailable())) return;
    try {
        const { push } = await loadPushPlugin();
        await push.unregister();
    } catch (error) {
        logger.warn("Failed to unregister push notifications on the phone", error);
    }
}

/** Mounted by the router: opens tapped notifications in-app. Returns the cleanup. */
export function setCrewNotificationNavigator(next: CrewNotificationNavigator): () => void {
    navigator = next;
    if (pendingPath !== null) {
        const path = pendingPath;
        pendingPath = null;
        next(path);
    }
    return () => {
        if (navigator === next) navigator = null;
    };
}

export function resetCrewPushForTests(): void {
    listenersInstalled = false;
    navigator = null;
    pendingPath = null;
    registeredToken = null;
}
