import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { act, renderHook } from "@testing-library/react";
import "../../../../shared/i18n";

import { useKeetaTokenRefresh } from "./useKeetaTokenRefresh";
import { refreshKeetaToken } from "../../../../shared/api/keeta";
import type { KeetaRefreshTO } from "../types";

jest.mock("../../../../shared/api/keeta");

const mockRefresh = jest.mocked(refreshKeetaToken);

function setup(): { result: { current: ReturnType<typeof useKeetaTokenRefresh> }; unmount: () => void } {
    const reload = jest.fn<Promise<void>, []>().mockResolvedValue(undefined);
    return renderHook(() => useKeetaTokenRefresh(reload));
}

async function runWith(answer: KeetaRefreshTO): Promise<ReturnType<typeof setup>> {
    mockRefresh.mockResolvedValue(answer);
    const hook = setup();
    await act(async () => {
        await hook.result.current.run();
    });
    return hook;
}

beforeEach(() => {
    jest.useFakeTimers();
    mockRefresh.mockReset();
});

afterEach(() => {
    jest.useRealTimers();
});

describe("useKeetaTokenRefresh: the cooldown", () => {
    it("counts down every second and clears the notice at zero", async () => {
        const { result } = await runWith({ outcome: "RATE_LIMITED", retryAfterSeconds: 3 });

        expect(result.current.secondsLeft).toBe(3);
        expect(result.current.notice).toEqual({ kind: "cooldown" });

        act(() => {
            jest.advanceTimersByTime(1000);
        });
        expect(result.current.secondsLeft).toBe(2);

        act(() => {
            jest.advanceTimersByTime(2000);
        });
        expect(result.current.secondsLeft).toBe(0);
        expect(result.current.notice).toBeNull();
    });

    it("keeps a single interval when a new cooldown replaces an old one", async () => {
        const { result } = await runWith({ outcome: "RATE_LIMITED", retryAfterSeconds: 30 });
        mockRefresh.mockResolvedValue({ outcome: "RATE_LIMITED", retryAfterSeconds: 10 });

        await act(async () => {
            await result.current.run();
        });

        expect(result.current.secondsLeft).toBe(10);
        expect(jest.getTimerCount()).toBe(1);
    });

    it("clears the interval on unmount", async () => {
        const { unmount } = await runWith({ outcome: "RATE_LIMITED", retryAfterSeconds: 30 });

        unmount();

        expect(jest.getTimerCount()).toBe(0);
    });

    it("sets no state when the answer arrives after unmount", async () => {
        const errorSpy = jest.spyOn(console, "error").mockImplementation(() => undefined);
        let release: (answer: KeetaRefreshTO) => void = () => undefined;
        mockRefresh.mockReturnValue(new Promise<KeetaRefreshTO>(resolve => (release = resolve)));
        const { result, unmount } = setup();

        let pending: Promise<void> = Promise.resolve();
        act(() => {
            pending = result.current.run();
        });
        unmount();
        await act(async () => {
            release({ outcome: "RATE_LIMITED", retryAfterSeconds: 30 });
            await pending;
        });

        expect(jest.getTimerCount()).toBe(0);
        expect(errorSpy).not.toHaveBeenCalled();
        errorSpy.mockRestore();
    });

    it.each([
        ["0", 0, 60],
        ["a negative number", -5, 60],
        ["NaN", Number.NaN, 60],
        ["a missing value", undefined, 60],
        ["9999", 9999, 3600],
        ["a fraction", 2.2, 3],
    ])("clamps %s", async (_label, given, expected) => {
        const { result } = await runWith({ outcome: "RATE_LIMITED", retryAfterSeconds: given });

        expect(result.current.secondsLeft).toBe(expected);
    });
});

describe("useKeetaTokenRefresh: a second click", () => {
    it("sends one request while one is in flight", async () => {
        mockRefresh.mockReturnValue(new Promise<KeetaRefreshTO>(() => undefined));
        const { result } = setup();

        act(() => {
            void result.current.run();
            void result.current.run();
        });

        expect(mockRefresh).toHaveBeenCalledTimes(1);
        expect(result.current.running).toBe(true);
    });
});
