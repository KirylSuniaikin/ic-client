import { jest, describe, it, expect, beforeEach } from "@jest/globals";

let mockCrew = true;
let mockPlatform = "android";
let mockFirebaseConfigured = true;
jest.mock("./crewShell", () => ({ isCrewShell: () => mockCrew }));
jest.mock("@capacitor/core", () => ({
    Capacitor: { getPlatform: () => mockPlatform, isNativePlatform: () => true },
    registerPlugin: (name: string) => {
        if (name !== "CrewPush") throw new Error(`unexpected plugin ${name}`);
        return { isAvailable: () => Promise.resolve({ available: mockFirebaseConfigured }) };
    },
}));

type Listener = (event: unknown) => void;
const mockListeners = new Map<string, Listener>();
let mockAddListenerCalls = 0;
const mockCreateChannel = jest.fn<Promise<void>, [Record<string, unknown>]>();
const mockCheckPermissions = jest.fn<Promise<{ receive: string }>, []>();
const mockRequestPermissions = jest.fn<Promise<{ receive: string }>, []>();
const mockRegister = jest.fn<Promise<void>, []>();
const mockUnregister = jest.fn<Promise<void>, []>();
jest.mock("@capacitor/push-notifications", () => ({
    PushNotifications: {
        // Like the real Capacitor proxy, which treats every property as a native method.
        then: () => {
            throw new Error('"PushNotifications.then()" is not implemented on android');
        },
        addListener: (event: string, listener: Listener) => {
            mockAddListenerCalls += 1;
            mockListeners.set(event, listener);
            return Promise.resolve({ remove: () => Promise.resolve() });
        },
        createChannel: (c: Record<string, unknown>) => mockCreateChannel(c),
        checkPermissions: () => mockCheckPermissions(),
        requestPermissions: () => mockRequestPermissions(),
        register: () => mockRegister(),
        unregister: () => mockUnregister(),
    },
}));

let mockAccessToken: string | null = "access";
jest.mock("../auth/authToken", () => ({ getAuthToken: () => mockAccessToken }));

const mockPutToken = jest.fn<Promise<void>, [Record<string, unknown>]>();
const mockDeleteToken = jest.fn<Promise<void>, [string]>();
jest.mock("../api/management", () => ({
    registerStaffDeviceToken: (r: Record<string, unknown>) => mockPutToken(r),
    unregisterStaffDeviceToken: (t: string) => mockDeleteToken(t),
}));

jest.mock("../utils/logger", () => ({
    logger: { error: () => undefined, warn: () => undefined, info: () => undefined, debug: () => undefined },
}));

import {
    CREW_NOTIFICATION_CHANNEL_ID,
    getRegisteredDeviceToken,
    installCrewPushListeners,
    isInAppPath,
    registerCrewPushDevice,
    resetCrewPushForTests,
    setCrewNotificationNavigator,
    unregisterCrewPushDevice,
} from "./crewPush";
import { CREW_APP_VERSION } from "./crewApp";

async function flush(): Promise<void> {
    for (let i = 0; i < 10; i++) await Promise.resolve();
}

function emit(event: string, payload: unknown): void {
    const listener = mockListeners.get(event);
    if (!listener) throw new Error(`no listener for ${event}`);
    listener(payload);
}

function tap(data: unknown): void {
    emit("pushNotificationActionPerformed", { actionId: "tap", notification: { id: "1", data } });
}

beforeEach(() => {
    mockCrew = true;
    mockPlatform = "android";
    mockFirebaseConfigured = true;
    mockAccessToken = "access";
    mockListeners.clear();
    mockAddListenerCalls = 0;
    resetCrewPushForTests();
    mockCreateChannel.mockReset().mockResolvedValue(undefined);
    mockCheckPermissions.mockReset().mockResolvedValue({ receive: "granted" });
    mockRequestPermissions.mockReset().mockResolvedValue({ receive: "granted" });
    mockRegister.mockReset().mockResolvedValue(undefined);
    mockUnregister.mockReset().mockResolvedValue(undefined);
    mockPutToken.mockReset().mockResolvedValue(undefined);
    mockDeleteToken.mockReset().mockResolvedValue(undefined);
});

describe("registerCrewPushDevice", () => {
    it("does nothing outside IC Crew", async () => {
        mockCrew = false;
        await installCrewPushListeners();
        await registerCrewPushDevice();

        expect(mockListeners.size).toBe(0);
        expect(mockRegister).not.toHaveBeenCalled();
    });

    it("never calls the native register on Android without Firebase (it would crash the app)", async () => {
        mockFirebaseConfigured = false;
        await registerCrewPushDevice();

        expect(mockRegister).not.toHaveBeenCalled();
        expect(mockCreateChannel).not.toHaveBeenCalled();
        expect(mockCheckPermissions).not.toHaveBeenCalled();
    });

    it("creates the crew_default channel, asks for permission and registers on Android", async () => {
        mockCheckPermissions.mockResolvedValue({ receive: "prompt" });
        await registerCrewPushDevice();

        expect(mockCreateChannel).toHaveBeenCalledWith(expect.objectContaining({ id: CREW_NOTIFICATION_CHANNEL_ID }));
        expect(CREW_NOTIFICATION_CHANNEL_ID).toBe("crew_default");
        expect(mockRequestPermissions).toHaveBeenCalledTimes(1);
        expect(mockRegister).toHaveBeenCalledTimes(1);
    });

    it("does not register when permission is refused", async () => {
        mockCheckPermissions.mockResolvedValue({ receive: "prompt" });
        mockRequestPermissions.mockResolvedValue({ receive: "denied" });
        await registerCrewPushDevice();

        expect(mockRegister).not.toHaveBeenCalled();
    });

    it("sends the FCM token to the backend when it arrives", async () => {
        await registerCrewPushDevice();
        emit("registration", { value: "fcm-token" });
        await flush();

        expect(mockPutToken).toHaveBeenCalledWith({
            token: "fcm-token",
            platform: "android",
            provider: "fcm",
            appVersion: CREW_APP_VERSION,
        });
    });

    it("sends an APNs token on iPhone and creates no channel", async () => {
        mockPlatform = "ios";
        await registerCrewPushDevice();
        emit("registration", { value: "apns-token" });
        await flush();

        expect(mockCreateChannel).not.toHaveBeenCalled();
        expect(mockPutToken).toHaveBeenCalledWith(expect.objectContaining({ platform: "ios", provider: "apns" }));
    });

    it("drops a token that arrives while nobody is signed in", async () => {
        await registerCrewPushDevice();
        mockAccessToken = null;
        emit("registration", { value: "fcm-token" });
        await flush();

        expect(mockPutToken).not.toHaveBeenCalled();
    });
});

describe("unregisterCrewPushDevice", () => {
    it("remembers the token it sent, for the logout call", async () => {
        await registerCrewPushDevice();
        emit("registration", { value: "fcm-token" });
        await flush();

        expect(getRegisteredDeviceToken()).toBe("fcm-token");
        await unregisterCrewPushDevice({ removeOnServer: false });
        expect(getRegisteredDeviceToken()).toBeNull();
        expect(mockDeleteToken).not.toHaveBeenCalled();
        expect(mockUnregister).toHaveBeenCalledTimes(1);
    });

    it("deletes the registered token on the server when asked, then on the phone", async () => {
        await registerCrewPushDevice();
        emit("registration", { value: "fcm-token" });
        await flush();

        await unregisterCrewPushDevice({ removeOnServer: true });

        expect(mockDeleteToken).toHaveBeenCalledWith("fcm-token");
        expect(mockUnregister).toHaveBeenCalledTimes(1);
        expect(mockDeleteToken.mock.invocationCallOrder[0]).toBeLessThan(mockUnregister.mock.invocationCallOrder[0]);
    });

    it("still unregisters the phone when the server call fails, and never rejects", async () => {
        await registerCrewPushDevice();
        emit("registration", { value: "fcm-token" });
        await flush();
        mockDeleteToken.mockRejectedValue(new Error("offline"));

        await expect(unregisterCrewPushDevice({ removeOnServer: true })).resolves.toBeUndefined();
        expect(mockUnregister).toHaveBeenCalledTimes(1);
    });

    it("skips the native unregister on Android without Firebase", async () => {
        mockFirebaseConfigured = false;
        await unregisterCrewPushDevice({ removeOnServer: true });

        expect(mockDeleteToken).not.toHaveBeenCalled();
        expect(mockUnregister).not.toHaveBeenCalled();
    });
});

describe("notification taps", () => {
    it("opens data.path in the app", async () => {
        const navigate = jest.fn<void, [string]>();
        setCrewNotificationNavigator(navigate);
        await installCrewPushListeners();

        tap({ type: "salary_slip", path: "/admin?view=slips" });

        expect(navigate).toHaveBeenCalledWith("/admin?view=slips");
    });

    it("holds a tap that came before the router mounted", async () => {
        await installCrewPushListeners();
        tap({ type: "discipline", path: "/admin/discipline" });

        const navigate = jest.fn<void, [string]>();
        setCrewNotificationNavigator(navigate);

        expect(navigate).toHaveBeenCalledWith("/admin/discipline");
    });

    it.each([
        ["another site", "https://evil.example/x"],
        ["a protocol-relative url", "//evil.example/x"],
        ["a backslash trick", "/\\evil.example"],
        ["no path", undefined],
    ])("ignores %s", async (_label, path) => {
        const navigate = jest.fn<void, [string]>();
        setCrewNotificationNavigator(navigate);
        await installCrewPushListeners();

        tap({ type: "task", path });

        expect(navigate).not.toHaveBeenCalled();
    });

    it("installs the listeners once", async () => {
        await installCrewPushListeners();
        await registerCrewPushDevice();
        await installCrewPushListeners();

        expect(mockAddListenerCalls).toBe(3);
    });

    it("isInAppPath accepts only same-app paths", () => {
        expect(isInAppPath("/admin")).toBe(true);
        expect(isInAppPath("admin")).toBe(false);
        expect(isInAppPath(42)).toBe(false);
    });
});
