import { useCallback, useEffect, useRef, useState } from "react";
import type { MouseEvent } from "react";

export const REMAKE_HOLD_MS = 5000;
const TICK_MS = 50;

export type HoldHandlers = {
    onPointerDown: () => void;
    onPointerUp: () => void;
    onPointerLeave: () => void;
    onPointerCancel: () => void;
    onContextMenu: (e: MouseEvent<HTMLElement>) => void;
};

export type UseHoldToRemakeResult = {
    /** 0..1, proportional to the time held. */
    progress: number;
    handlers: HoldHandlers;
    /** True when the press that just ended completed the hold, so its trailing click must not also advance the unit. */
    consumeCompletedHold: () => boolean;
};

/** Pointer hold that fires `onComplete` after `durationMs`; releasing or leaving earlier cancels with no call. */
export function useHoldToRemake(onComplete: () => void, enabled: boolean, durationMs: number = REMAKE_HOLD_MS): UseHoldToRemakeResult {
    const [progress, setProgress] = useState<number>(0);
    const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const startedAtRef = useRef<number>(0);
    const completedRef = useRef<boolean>(false);
    const onCompleteRef = useRef<() => void>(onComplete);
    onCompleteRef.current = onComplete;

    const stop = useCallback((): void => {
        if (timerRef.current !== null) {
            clearInterval(timerRef.current);
            timerRef.current = null;
        }
        setProgress(0);
    }, []);

    const start = useCallback((): void => {
        if (!enabled || timerRef.current !== null) return;
        completedRef.current = false;
        startedAtRef.current = Date.now();
        timerRef.current = setInterval(() => {
            const elapsed = Date.now() - startedAtRef.current;
            if (elapsed >= durationMs) {
                completedRef.current = true;
                stop();
                onCompleteRef.current();
                return;
            }
            setProgress(elapsed / durationMs);
        }, TICK_MS);
    }, [enabled, durationMs, stop]);

    useEffect(() => stop, [stop]);

    // The pointer handlers are detached once the line stops being active, so a running hold
    // would no longer see the release and must not complete against a line that moved on.
    useEffect(() => {
        if (!enabled) stop();
    }, [enabled, stop]);

    const handlers: HoldHandlers = {
        onPointerDown: start,
        onPointerUp: stop,
        onPointerLeave: stop,
        onPointerCancel: stop,
        // A long press opens the browser context menu on touch screens, which would cancel the hold.
        onContextMenu: (e): void => e.preventDefault(),
    };

    const consumeCompletedHold = useCallback((): boolean => {
        const was = completedRef.current;
        completedRef.current = false;
        return was;
    }, []);

    return { progress, handlers, consumeCompletedHold };
}
