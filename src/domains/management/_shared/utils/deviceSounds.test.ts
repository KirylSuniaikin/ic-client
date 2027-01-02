import { jest, describe, it, expect, afterEach } from "@jest/globals";
import { act, renderHook } from "@testing-library/react";
import { CLOSING_REMINDER_STORAGE_KEY, ORDER_SOUND_STORAGE_KEY, closingReminderSound, orderSound } from "./deviceSounds";

afterEach(() => {
    act(() => { orderSound.setMuted(false); closingReminderSound.setMuted(false); });
    jest.restoreAllMocks();
});

describe("deviceSounds", () => {
    it("is on until this device mutes it, and remembers the choice in local storage", () => {
        expect(orderSound.isMuted()).toBe(false);

        orderSound.setMuted(true);
        expect(orderSound.isMuted()).toBe(true);
        expect(window.localStorage.getItem(ORDER_SOUND_STORAGE_KEY)).toBe("true");

        orderSound.setMuted(false);
        expect(orderSound.isMuted()).toBe(false);
        expect(window.localStorage.getItem(ORDER_SOUND_STORAGE_KEY)).toBeNull();
    });

    it("tells a mounted hook about the change at once", () => {
        const { result } = renderHook(() => orderSound.useMuted());
        expect(result.current).toBe(false);

        act(() => orderSound.setMuted(true));
        expect(result.current).toBe(true);
    });

    it("follows a change made in another tab of the same device", () => {
        const { result } = renderHook(() => orderSound.useMuted());

        act(() => {
            window.localStorage.setItem(ORDER_SOUND_STORAGE_KEY, "true");
            window.dispatchEvent(new StorageEvent("storage", { key: ORDER_SOUND_STORAGE_KEY }));
        });
        expect(result.current).toBe(true);
    });

    it("keeps the choice for the session when storage cannot be written", () => {
        jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
        jest.spyOn(console, "warn").mockImplementation(() => {});

        orderSound.setMuted(true);
        expect(orderSound.isMuted()).toBe(true);
    });

    it("keeps the closing reminder apart from the order sound", () => {
        closingReminderSound.setMuted(true);

        expect(closingReminderSound.isMuted()).toBe(true);
        expect(orderSound.isMuted()).toBe(false);
        expect(window.localStorage.getItem(CLOSING_REMINDER_STORAGE_KEY)).toBe("true");
        expect(window.localStorage.getItem(ORDER_SOUND_STORAGE_KEY)).toBeNull();
    });
});
