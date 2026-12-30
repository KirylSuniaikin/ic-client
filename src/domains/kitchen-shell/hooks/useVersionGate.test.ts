import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { renderHook, act } from "@testing-library/react";
import { useVersionGate, VERSION_CHECK_THROTTLE_MS } from "./useVersionGate";
import type { AppVersionStatusResponse } from "../../../shared/api/appVersion";

const mockFetchStatus = jest.fn<Promise<AppVersionStatusResponse>, [AbortSignal | undefined]>();

jest.mock("../../../shared/api/appVersion", () => ({
    fetchAppVersionStatus: (signal?: AbortSignal) => mockFetchStatus(signal),
}));

let mockPlatform = "android";
jest.mock("@capacitor/core", () => ({
    Capacitor: { getPlatform: () => mockPlatform },
}));

const required: AppVersionStatusResponse = {
    status: "UPDATE_REQUIRED",
    latestVersion: "2.0.0",
    minSupportedVersion: "1.5.0",
    storeUrl: "https://play.google.com/x",
    iosStoreUrl: "https://apps.apple.com/app/id1",
    whatsNew: ["Faster printing"],
};

function fireVisible(): void {
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
    document.dispatchEvent(new Event("visibilitychange"));
}

beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    mockFetchStatus.mockReset();
    mockPlatform = "android";
});

afterEach(() => {
    jest.useRealTimers();
});

describe("useVersionGate", () => {
    it("does nothing when disabled", async () => {
        const { result } = renderHook(() => useVersionGate(false));
        await act(async () => {
            fireVisible();
        });
        expect(mockFetchStatus).not.toHaveBeenCalled();
        expect(result.current.status).toBeNull();
    });

    it("checks at mount and exposes the result with the Google Play link on Android", async () => {
        mockFetchStatus.mockResolvedValue(required);
        const { result } = renderHook(() => useVersionGate(true));
        await act(async () => {});
        expect(result.current).toEqual({
            status: "UPDATE_REQUIRED",
            latestVersion: "2.0.0",
            minSupportedVersion: "1.5.0",
            whatsNew: ["Faster printing"],
            storeUrl: "https://play.google.com/x",
        });
    });

    it("exposes the App Store link on iPhone", async () => {
        mockPlatform = "ios";
        mockFetchStatus.mockResolvedValue(required);
        const { result } = renderHook(() => useVersionGate(true));
        await act(async () => {});
        expect(result.current.storeUrl).toBe("https://apps.apple.com/app/id1");
    });

    it("exposes no link on iPhone when the server has no App Store link", async () => {
        mockPlatform = "ios";
        mockFetchStatus.mockResolvedValue({ ...required, iosStoreUrl: null });
        const { result } = renderHook(() => useVersionGate(true));
        await act(async () => {});
        expect(result.current.storeUrl).toBeNull();
    });

    it("fails open and keeps the previous status", async () => {
        const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
        mockFetchStatus.mockResolvedValueOnce(required);
        const { result } = renderHook(() => useVersionGate(true));
        await act(async () => {});

        mockFetchStatus.mockRejectedValueOnce(new Error("offline"));
        await act(async () => {
            jest.advanceTimersByTime(VERSION_CHECK_THROTTLE_MS + 1);
            fireVisible();
        });

        expect(result.current.status).toBe("UPDATE_REQUIRED");
        warn.mockRestore();
    });

    it("stays null when the first check fails", async () => {
        const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
        mockFetchStatus.mockRejectedValue(new Error("offline"));
        const { result } = renderHook(() => useVersionGate(true));
        await act(async () => {});
        expect(result.current.status).toBeNull();
        warn.mockRestore();
    });

    it("throttles to one check per 60 s and re-checks on visibilitychange after that", async () => {
        mockFetchStatus.mockResolvedValue({ ...required, status: "OK" });
        renderHook(() => useVersionGate(true));
        await act(async () => {});
        expect(mockFetchStatus).toHaveBeenCalledTimes(1);

        await act(async () => {
            fireVisible();
        });
        expect(mockFetchStatus).toHaveBeenCalledTimes(1);

        await act(async () => {
            jest.advanceTimersByTime(VERSION_CHECK_THROTTLE_MS + 1);
            fireVisible();
        });
        expect(mockFetchStatus).toHaveBeenCalledTimes(2);
    });

    it("keeps polling after UPDATE_REQUIRED and clears when the backend says OK", async () => {
        mockFetchStatus.mockResolvedValueOnce(required);
        const { result } = renderHook(() => useVersionGate(true));
        await act(async () => {});
        expect(result.current.status).toBe("UPDATE_REQUIRED");

        mockFetchStatus.mockResolvedValueOnce({ ...required, status: "OK" });
        await act(async () => {
            jest.advanceTimersByTime(VERSION_CHECK_THROTTLE_MS + 1);
            fireVisible();
        });
        expect(result.current.status).toBe("OK");
    });

    it("aborts the in-flight check on unmount without logging a failure", async () => {
        const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
        let captured: AbortSignal | undefined;
        mockFetchStatus.mockImplementation((signal) => {
            captured = signal;
            return new Promise<AppVersionStatusResponse>((_resolve, reject) => {
                signal?.addEventListener("abort", () => reject(new Error("aborted")));
            });
        });
        const { unmount } = renderHook(() => useVersionGate(true));
        await act(async () => {});
        expect(captured?.aborted).toBe(false);

        await act(async () => {
            unmount();
        });
        expect(captured?.aborted).toBe(true);
        expect(warn).not.toHaveBeenCalled();
        warn.mockRestore();
    });
});
