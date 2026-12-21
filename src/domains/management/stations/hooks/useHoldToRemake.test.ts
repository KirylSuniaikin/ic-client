import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { renderHook, act } from "@testing-library/react";
import type { MouseEvent } from "react";
import { useHoldToRemake } from "./useHoldToRemake";

describe("useHoldToRemake", () => {
    beforeEach(() => { jest.useFakeTimers(); });
    afterEach(() => { jest.useRealTimers(); });

    it("fills in proportion to the time held", () => {
        const onComplete = jest.fn<void, []>();
        const { result } = renderHook(() => useHoldToRemake(onComplete, true));

        act(() => { result.current.handlers.onPointerDown(); });
        act(() => { jest.advanceTimersByTime(2500); });

        expect(result.current.progress).toBeCloseTo(0.5, 1);
        expect(onComplete).not.toHaveBeenCalled();
    });

    it("fires once at 5 s and resets the fill", () => {
        const onComplete = jest.fn<void, []>();
        const { result } = renderHook(() => useHoldToRemake(onComplete, true));

        act(() => { result.current.handlers.onPointerDown(); });
        act(() => { jest.advanceTimersByTime(5200); });

        expect(onComplete).toHaveBeenCalledTimes(1);
        expect(result.current.progress).toBe(0);
        expect(result.current.consumeCompletedHold()).toBe(true);
        expect(result.current.consumeCompletedHold()).toBe(false);
    });

    it("cancels with no call when released early", () => {
        const onComplete = jest.fn<void, []>();
        const { result } = renderHook(() => useHoldToRemake(onComplete, true));

        act(() => { result.current.handlers.onPointerDown(); });
        act(() => { jest.advanceTimersByTime(3000); });
        act(() => { result.current.handlers.onPointerUp(); });
        act(() => { jest.advanceTimersByTime(5000); });

        expect(onComplete).not.toHaveBeenCalled();
        expect(result.current.progress).toBe(0);
        expect(result.current.consumeCompletedHold()).toBe(false);
    });

    it("cancels a running hold when the line stops being active", () => {
        const onComplete = jest.fn<void, []>();
        const { result, rerender } = renderHook(({ enabled }) => useHoldToRemake(onComplete, enabled), { initialProps: { enabled: true } });

        act(() => { result.current.handlers.onPointerDown(); });
        act(() => { jest.advanceTimersByTime(2000); });
        rerender({ enabled: false });
        act(() => { jest.advanceTimersByTime(6000); });

        expect(onComplete).not.toHaveBeenCalled();
        expect(result.current.progress).toBe(0);
    });

    it("cancels when the pointer leaves the line", () => {
        const onComplete = jest.fn<void, []>();
        const { result } = renderHook(() => useHoldToRemake(onComplete, true));

        act(() => { result.current.handlers.onPointerDown(); });
        act(() => { jest.advanceTimersByTime(4000); });
        act(() => { result.current.handlers.onPointerLeave(); });
        act(() => { jest.advanceTimersByTime(5000); });

        expect(onComplete).not.toHaveBeenCalled();
    });

    it("does nothing when disabled", () => {
        const onComplete = jest.fn<void, []>();
        const { result } = renderHook(() => useHoldToRemake(onComplete, false));

        act(() => { result.current.handlers.onPointerDown(); });
        act(() => { jest.advanceTimersByTime(6000); });

        expect(onComplete).not.toHaveBeenCalled();
    });

    it("suppresses the context menu during the hold", () => {
        const { result } = renderHook(() => useHoldToRemake(jest.fn<void, []>(), true));
        const preventDefault = jest.fn<void, []>();

        // The handler reads only preventDefault, so a partial stub is enough.
        result.current.handlers.onContextMenu({ preventDefault } as unknown as MouseEvent<HTMLElement>);

        expect(preventDefault).toHaveBeenCalledTimes(1);
    });
});
