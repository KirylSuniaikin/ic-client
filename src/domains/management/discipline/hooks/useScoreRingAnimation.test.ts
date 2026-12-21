import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { act, renderHook } from "@testing-library/react";
import { useScoreRingAnimation } from "./useScoreRingAnimation";

type FrameCb = (now: number) => void;
let queue: Map<number, FrameCb>;
let nextId: number;
const cancelSpy = jest.fn<void, [number]>();
const rafMock = jest.fn<number, [FrameRequestCallback]>();
const realRaf = window.requestAnimationFrame;
const realCaf = window.cancelAnimationFrame;

// Runs every queued frame with the given timestamp.
function flushFrame(now: number): void {
    const pending = Array.from(queue.entries());
    queue.clear();
    act(() => pending.forEach(([, cb]) => cb(now)));
}

function stubReducedMotion(matches: boolean): void {
    Object.defineProperty(window, "matchMedia", {
        writable: true,
        configurable: true,
        value: (query: string) => ({
            matches, media: query, onchange: null,
            addListener: (): void => {}, removeListener: (): void => {},
            addEventListener: (): void => {}, removeEventListener: (): void => {},
            dispatchEvent: (): boolean => false,
        }),
    });
}

beforeEach(() => {
    queue = new Map();
    nextId = 1;
    cancelSpy.mockReset();
    rafMock.mockReset();
    rafMock.mockImplementation((cb) => {
        const id = nextId++;
        queue.set(id, cb);
        return id;
    });
    window.requestAnimationFrame = rafMock;
    window.cancelAnimationFrame = (id: number): void => {
        cancelSpy(id);
        queue.delete(id);
    };
});

afterEach(() => {
    window.requestAnimationFrame = realRaf;
    window.cancelAnimationFrame = realCaf;
    Reflect.deleteProperty(window, "matchMedia");
});

describe("useScoreRingAnimation", () => {
    it("starts at zero, mid-way at 700 ms and settled at 1400 ms", () => {
        const { result } = renderHook(() => useScoreRingAnimation(80, true));
        expect(result.current).toEqual({ eased: 0, displayScore: 0, settled: false });

        flushFrame(1000); // start
        flushFrame(1700); // t = 0.5 -> eased 0.875
        expect(result.current.eased).toBeCloseTo(0.875, 5);
        expect(result.current.displayScore).toBe(70);
        expect(result.current.settled).toBe(false);

        flushFrame(2400);
        expect(result.current).toEqual({ eased: 1, displayScore: 80, settled: true });
        expect(queue.size).toBe(0);
    });

    it("counts a negative score down to its raw value", () => {
        const { result } = renderHook(() => useScoreRingAnimation(-10, true));
        flushFrame(0);
        flushFrame(1400);
        expect(result.current.displayScore).toBe(-10);
    });

    it("is already settled on the first render under reduced motion, with no frame loop", () => {
        stubReducedMotion(true);
        const { result } = renderHook(() => useScoreRingAnimation(80, true));

        expect(result.current).toEqual({ eased: 1, displayScore: 80, settled: true });
        expect(rafMock).not.toHaveBeenCalled();
    });

    it("is settled without a loop when animate is false", () => {
        const { result } = renderHook(() => useScoreRingAnimation(55, false));

        expect(result.current.settled).toBe(true);
        expect(rafMock).not.toHaveBeenCalled();
    });

    it("cancels the pending frame on unmount", () => {
        const { unmount } = renderHook(() => useScoreRingAnimation(80, true));
        unmount();

        expect(cancelSpy).toHaveBeenCalled();
    });

    it("does not replay when the score changes after settling", () => {
        const { result, rerender } = renderHook(({ s }) => useScoreRingAnimation(s, true), {
            initialProps: { s: 80 },
        });
        flushFrame(0);
        flushFrame(1400);
        const callsBefore = rafMock.mock.calls.length;

        rerender({ s: 60 });

        expect(result.current).toEqual({ eased: 1, displayScore: 60, settled: true });
        expect(rafMock.mock.calls.length).toBe(callsBefore);
    });
});
