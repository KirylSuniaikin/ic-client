import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";

let mockInShell = true;
jest.mock("../platform/kitchenShell", () => ({
    isKitchenShell: () => mockInShell,
}));

const mockKeys = jest.fn<Promise<{ value: string[] }>, []>();
const mockGet = jest.fn<Promise<{ value: string }>, [{ key: string }]>();
const mockSet = jest.fn<Promise<{ value: boolean }>, [{ key: string; value: string }]>();
const mockRemove = jest.fn<Promise<{ value: boolean }>, [{ key: string }]>();
// Counts factory evaluations: the factory only runs when the module is actually imported.
let mockPluginEvaluations = 0;
const mockPluginFactory = () => {
    mockPluginEvaluations += 1;
    return {
        SecureStoragePlugin: {
            keys: () => mockKeys(),
            get: (o: { key: string }) => mockGet(o),
            set: (o: { key: string; value: string }) => mockSet(o),
            remove: (o: { key: string }) => mockRemove(o),
        },
    };
};
jest.mock("capacitor-secure-storage-plugin", () => mockPluginFactory());

const mockLoggerError = jest.fn<void, unknown[]>();
const mockLoggerWarn = jest.fn<void, unknown[]>();
jest.mock("../utils/logger", () => ({
    logger: {
        error: (...a: unknown[]) => mockLoggerError(...a),
        warn: (...a: unknown[]) => mockLoggerWarn(...a),
        info: () => undefined,
        debug: () => undefined,
    },
}));

import {
    AUTH_TOKEN_INIT_TIMEOUT_MS,
    clearAuthToken,
    getAuthToken,
    initAuthTokenStorage,
    resetAuthTokenStorageForTests,
    setAuthToken,
} from "./authToken";

const SECRET = "secret-token-value";

function loggedArgsContainToken(): boolean {
    return [...mockLoggerError.mock.calls, ...mockLoggerWarn.mock.calls].some((args) =>
        args.some((a) => typeof a === "string" && a.includes(SECRET))
    );
}

async function flush(): Promise<void> {
    for (let i = 0; i < 10; i++) await Promise.resolve();
}

beforeEach(() => {
    mockInShell = true;
    localStorage.clear();
    resetAuthTokenStorageForTests();
    mockKeys.mockReset().mockResolvedValue({ value: [] });
    mockGet.mockReset();
    mockSet.mockReset().mockResolvedValue({ value: true });
    mockRemove.mockReset().mockResolvedValue({ value: true });
    mockLoggerError.mockReset();
    mockLoggerWarn.mockReset();
});

afterEach(() => {
    jest.useRealTimers();
});

describe("outside an initialised shell", () => {
    it("uses only localStorage on web and never imports the plugin", async () => {
        mockInShell = false;
        // Fresh registry so earlier tests' imports of the plugin don't mask a stray import here.
        jest.resetModules();
        mockPluginEvaluations = 0;
        // Cast: jest.requireActual returns unknown in this jest typing; the module shape is known.
        const fresh = jest.requireActual("./authToken") as typeof import("./authToken");
        await fresh.initAuthTokenStorage();
        fresh.setAuthToken("a");
        expect(localStorage.getItem("jwt_token")).toBe("a");
        expect(fresh.getAuthToken()).toBe("a");
        fresh.clearAuthToken();
        expect(fresh.getAuthToken()).toBeNull();
        expect(mockPluginEvaluations).toBe(0);
        expect(mockKeys).not.toHaveBeenCalled();
        expect(mockSet).not.toHaveBeenCalled();
        expect(mockRemove).not.toHaveBeenCalled();
    });

    it("uses localStorage when the shell is mocked but init never ran", () => {
        localStorage.setItem("jwt_token", "legacy");
        expect(getAuthToken()).toBe("legacy");
        setAuthToken("b");
        expect(localStorage.getItem("jwt_token")).toBe("b");
        clearAuthToken();
        expect(localStorage.getItem("jwt_token")).toBeNull();
        expect(mockSet).not.toHaveBeenCalled();
        expect(mockRemove).not.toHaveBeenCalled();
    });
});

describe("init in the shell", () => {
    it("returns a stored plugin value synchronously", async () => {
        mockKeys.mockResolvedValue({ value: ["jwt_token"] });
        mockGet.mockResolvedValue({ value: "stored" });
        await initAuthTokenStorage();
        expect(getAuthToken()).toBe("stored");
    });

    it("treats an empty stored value as no token", async () => {
        mockKeys.mockResolvedValue({ value: ["jwt_token"] });
        mockGet.mockResolvedValue({ value: "" });
        await initAuthTokenStorage();
        expect(getAuthToken()).toBeNull();
    });

    it("migrates a legacy token and removes the localStorage copy", async () => {
        localStorage.setItem("jwt_token", "legacy");
        await initAuthTokenStorage();
        expect(mockSet).toHaveBeenCalledWith({ key: "jwt_token", value: "legacy" });
        expect(localStorage.getItem("jwt_token")).toBeNull();
        expect(getAuthToken()).toBe("legacy");
    });

    it("lets the plugin value win and empties localStorage", async () => {
        localStorage.setItem("jwt_token", "legacy");
        mockKeys.mockResolvedValue({ value: ["jwt_token"] });
        mockGet.mockResolvedValue({ value: "plugin" });
        await initAuthTokenStorage();
        expect(getAuthToken()).toBe("plugin");
        expect(localStorage.getItem("jwt_token")).toBeNull();
        expect(mockSet).not.toHaveBeenCalled();
    });

    it("gives null and logs nothing for a missing key", async () => {
        await initAuthTokenStorage();
        expect(getAuthToken()).toBeNull();
        expect(mockGet).not.toHaveBeenCalled();
        expect(mockLoggerError).not.toHaveBeenCalled();
        expect(mockLoggerWarn).not.toHaveBeenCalled();
    });

    it("keeps the localStorage copy and the cache when the migration set fails", async () => {
        localStorage.setItem("jwt_token", SECRET);
        mockSet.mockRejectedValue(new Error("boom"));
        await initAuthTokenStorage();
        expect(localStorage.getItem("jwt_token")).toBe(SECRET);
        expect(getAuthToken()).toBe(SECRET);
        expect(mockLoggerError).toHaveBeenCalled();
        expect(loggedArgsContainToken()).toBe(false);
    });

    it("degrades to null when keys() rejects, leaving the legacy value", async () => {
        localStorage.setItem("jwt_token", "legacy");
        mockKeys.mockRejectedValue(new Error("native"));
        await initAuthTokenStorage();
        expect(getAuthToken()).toBeNull();
        expect(mockLoggerError).toHaveBeenCalled();
        expect(localStorage.getItem("jwt_token")).toBe("legacy");
    });

    it("degrades to null when get() rejects for a listed key and does not delete legacy", async () => {
        localStorage.setItem("jwt_token", "legacy");
        mockKeys.mockResolvedValue({ value: ["jwt_token"] });
        mockGet.mockRejectedValue(new Error("decrypt"));
        await initAuthTokenStorage();
        expect(getAuthToken()).toBeNull();
        expect(mockLoggerError).toHaveBeenCalled();
        expect(localStorage.getItem("jwt_token")).toBe("legacy");
    });

    it("is memory-only after a failed init: a set still clears a stale legacy copy", async () => {
        localStorage.setItem("jwt_token", "stale");
        mockKeys.mockRejectedValue(new Error("native"));
        await initAuthTokenStorage();
        setAuthToken("fresh");
        expect(getAuthToken()).toBe("fresh");
        expect(localStorage.getItem("jwt_token")).toBeNull();
        expect(mockSet).toHaveBeenCalledWith({ key: "jwt_token", value: "fresh" });
    });

    it("resolves after the timeout, leaves legacy untouched and ignores a late result", async () => {
        jest.useFakeTimers();
        localStorage.setItem("jwt_token", "legacy");
        let release: (v: { value: string[] }) => void = () => undefined;
        mockKeys.mockReturnValue(new Promise((r) => { release = r; }));
        mockGet.mockResolvedValue({ value: "late" });
        const p = initAuthTokenStorage();
        await flush();
        jest.advanceTimersByTime(AUTH_TOKEN_INIT_TIMEOUT_MS);
        await p;
        expect(getAuthToken()).toBeNull();
        expect(mockLoggerError).toHaveBeenCalled();
        expect(localStorage.getItem("jwt_token")).toBe("legacy");
        // A late keys() with no stored key would otherwise trigger a migration of the legacy value.
        release({ value: [] });
        await flush();
        expect(localStorage.getItem("jwt_token")).toBe("legacy");
        expect(mockSet).not.toHaveBeenCalled();
        expect(getAuthToken()).toBeNull();
        setAuthToken("after");
        expect(getAuthToken()).toBe("after");
        expect(mockGet).not.toHaveBeenCalled();
    });

    it("degrades to null when the plugin import fails, and later writes fail softly", async () => {
        jest.resetModules();
        jest.doMock("capacitor-secure-storage-plugin", () => {
            throw new Error("module failed to load");
        });
        try {
            // Cast: jest.requireActual returns unknown in this jest typing; the module shape is known.
            const fresh = jest.requireActual("./authToken") as typeof import("./authToken");
            localStorage.setItem("jwt_token", SECRET);
            await expect(fresh.initAuthTokenStorage()).resolves.toBeUndefined();
            expect(fresh.getAuthToken()).toBeNull();
            expect(mockLoggerError).toHaveBeenCalled();
            expect(loggedArgsContainToken()).toBe(false);
            expect(localStorage.getItem("jwt_token")).toBe(SECRET);

            mockLoggerError.mockReset();
            expect(() => fresh.setAuthToken("fresh")).not.toThrow();
            await flush();
            expect(fresh.getAuthToken()).toBe("fresh");
            expect(localStorage.getItem("jwt_token")).toBeNull();
            expect(mockLoggerError).toHaveBeenCalled();
            expect(loggedArgsContainToken()).toBe(false);
        } finally {
            jest.doMock("capacitor-secure-storage-plugin", () => mockPluginFactory());
            jest.resetModules();
        }
    });

    it("is idempotent and never rejects", async () => {
        mockKeys.mockRejectedValue(new Error("x"));
        const a = initAuthTokenStorage();
        const b = initAuthTokenStorage();
        expect(a).toBe(b);
        await expect(a).resolves.toBeUndefined();
    });
});

describe("secure mode writes", () => {
    beforeEach(async () => {
        await initAuthTokenStorage();
    });

    it("set updates the cache and dispatches the plugin call synchronously, never writing localStorage", () => {
        localStorage.setItem("jwt_token", "legacy");
        setAuthToken("new");
        expect(getAuthToken()).toBe("new");
        expect(mockSet).toHaveBeenCalledTimes(1);
        expect(localStorage.getItem("jwt_token")).toBeNull();
    });

    it("clear empties the cache", () => {
        setAuthToken("x");
        clearAuthToken();
        expect(getAuthToken()).toBeNull();
    });

    it("clear issues remove synchronously when idle", () => {
        clearAuthToken();
        expect(mockRemove).toHaveBeenCalledWith({ key: "jwt_token" });
    });

    it("a remove never overtakes an earlier set", async () => {
        let finishSet: (v: { value: boolean }) => void = () => undefined;
        mockSet.mockReturnValue(new Promise((r) => { finishSet = r; }));
        setAuthToken("x");
        clearAuthToken();
        expect(mockRemove).not.toHaveBeenCalled();
        finishSet({ value: true });
        await flush();
        expect(mockRemove).toHaveBeenCalledTimes(1);
    });

    it("logs a rejected set via logger.error without the token, and the chain continues", async () => {
        mockSet.mockRejectedValueOnce(new Error("disk"));
        setAuthToken(SECRET);
        clearAuthToken();
        await flush();
        expect(mockLoggerError).toHaveBeenCalled();
        expect(mockRemove).toHaveBeenCalled();
        expect(getAuthToken()).toBeNull();
        expect(loggedArgsContainToken()).toBe(false);
    });

    it("logs a rejected remove via logger.warn and does not throw", async () => {
        mockRemove.mockRejectedValueOnce(new Error("Item with given key does not exist"));
        expect(() => clearAuthToken()).not.toThrow();
        await flush();
        expect(mockLoggerWarn).toHaveBeenCalled();
    });
});
