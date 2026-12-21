import { useEffect, useState } from "react";
import { useMediaQuery } from "@mui/material";

export const SCORE_RING_DURATION_MS = 1400;

export type ScoreRingAnimation = {
    /** 0..1 eased fill factor; multiply by the target arc fraction. */
    eased: number;
    /** Number to print in the centre: the raw score scaled by `eased`. */
    displayScore: number;
    /** True once the fill is finished (immediately when not animating). */
    settled: boolean;
};

const easeOutCubic = (t: number): number => 1 - Math.pow(1 - t, 3);

/**
 * Drives the one-off fill + count-up of the large ring. The loop is bound to mount only: a later
 * `score` change (after a refresh) re-renders in the final state and never replays.
 */
export function useScoreRingAnimation(score: number, animate: boolean): ScoreRingAnimation {
    // noSsr: read the media query on the FIRST render so reduced motion never flashes the 0 state.
    const reduceMotion = useMediaQuery("(prefers-reduced-motion: reduce)", { noSsr: true });
    const shouldAnimate = animate && !reduceMotion;
    const [progress, setProgress] = useState<number>(shouldAnimate ? 0 : 1);

    useEffect(() => {
        if (!shouldAnimate) {
            setProgress(1);
            return undefined;
        }
        let frame = 0;
        let startedAt: number | null = null;
        const tick = (now: number): void => {
            if (startedAt === null) startedAt = now;
            const t = Math.min(1, (now - startedAt) / SCORE_RING_DURATION_MS);
            setProgress(t);
            if (t < 1) frame = window.requestAnimationFrame(tick);
        };
        frame = window.requestAnimationFrame(tick);
        return (): void => window.cancelAnimationFrame(frame);
    }, [shouldAnimate]);

    const eased = easeOutCubic(progress);
    return { eased, displayScore: Math.round(score * eased), settled: progress >= 1 };
}
