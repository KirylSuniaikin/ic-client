import { describe, it, expect, afterEach } from "@jest/globals";
import { act, render, screen } from "@testing-library/react";
import ScoreRing, { badgePosition } from "./ScoreRing";
import { ZONE_STYLE } from "../zone";
import type { DisciplineZone } from "../types";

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

const realRaf = window.requestAnimationFrame;
const realCaf = window.cancelAnimationFrame;

afterEach(() => {
    window.requestAnimationFrame = realRaf;
    window.cancelAnimationFrame = realCaf;
    Reflect.deleteProperty(window, "matchMedia");
});

const R = (210 - 16) / 2;
const C = 2 * Math.PI * R;

function arc(): HTMLElement {
    return screen.getByTestId("score-ring-arc");
}

describe("ScoreRing lg", () => {
    it("shows the final state at once under reduced motion", () => {
        stubReducedMotion(true);
        render(<ScoreRing score={80} zone="YELLOW" size="lg" />);

        expect(screen.getByTestId("score-ring-value").textContent).toBe("80");
        expect(Number(arc().getAttribute("stroke-dashoffset"))).toBeCloseTo(C * 0.2, 4);
        expect(screen.getByTestId("score-ring-badge")).toBeTruthy();
        expect(screen.getByText("Yellow zone")).toBeTruthy();
    });

    it("starts empty with no badge or label, and settles after the animation", () => {
        const queued: FrameRequestCallback[] = [];
        window.requestAnimationFrame = (cb: FrameRequestCallback): number => {
            queued.push(cb);
            return 1;
        };
        window.cancelAnimationFrame = (): void => {};
        render(<ScoreRing score={90} zone="GREEN" size="lg" />);

        expect(screen.getByTestId("score-ring-value").textContent).toBe("0");
        expect(Number(arc().getAttribute("stroke-dashoffset"))).toBeCloseTo(C, 4);
        expect(screen.queryByTestId("score-ring-badge")).toBeNull();
        expect(screen.queryByTestId("score-ring-label")).toBeNull();

        act(() => { queued[queued.length - 1](0); });
        act(() => { queued[queued.length - 1](1400); });

        expect(screen.getByTestId("score-ring-value").textContent).toBe("90");
        expect(screen.getByTestId("score-ring-badge")).toBeTruthy();
        expect(screen.getByTestId("score-ring-label").textContent).toBe("Green zone");
    });

    const ZONES: DisciplineZone[] = ["GREEN", "YELLOW", "ORANGE", "RED"];
    it.each(ZONES)("strokes the arc in the %s colour", (zone) => {
        stubReducedMotion(true);
        render(<ScoreRing score={50} zone={zone} size="lg" />);

        expect(arc().getAttribute("stroke")).toBe(ZONE_STYLE[zone].bg);
    });

    it("clamps the arc but prints the raw number", () => {
        stubReducedMotion(true);
        const { rerender } = render(<ScoreRing score={130} zone="GREEN" size="lg" />);
        expect(Number(arc().getAttribute("stroke-dashoffset"))).toBeCloseTo(0, 4);
        expect(screen.getByTestId("score-ring-value").textContent).toBe("130");

        rerender(<ScoreRing score={-12} zone="RED" size="lg" />);
        expect(Number(arc().getAttribute("stroke-dashoffset"))).toBeCloseTo(C, 4);
        expect(screen.getByTestId("score-ring-value").textContent).toBe("-12");
    });
});

describe("ScoreRing sm", () => {
    it("has the final arc, the number, and no badge or label", () => {
        render(<ScoreRing score={50} zone="ORANGE" size="sm" testId="r" />);
        const smC = 2 * Math.PI * ((40 - 4) / 2);

        expect(screen.getByTestId("r-value").textContent).toBe("50");
        expect(Number(screen.getByTestId("r-arc").getAttribute("stroke-dashoffset"))).toBeCloseTo(smC * 0.5, 4);
        expect(screen.queryByTestId("r-badge")).toBeNull();
        expect(screen.queryByTestId("r-label")).toBeNull();
    });

    it("transitions the arc normally and not under reduced motion", () => {
        const { unmount } = render(<ScoreRing score={50} zone="ORANGE" size="sm" testId="r" />);
        expect(screen.getByTestId("r-arc").getAttribute("style")).toContain("stroke-dashoffset 1.1s");
        unmount();

        stubReducedMotion(true);
        render(<ScoreRing score={50} zone="ORANGE" size="sm" testId="r" />);
        expect(screen.getByTestId("r-arc").getAttribute("style") ?? "").not.toContain("transition");
    });
});

describe("badgePosition", () => {
    // Badge is 36 px; the ring centre is 105 and the arc radius 97.
    it("puts the badge at the top centre for a full score", () => {
        const { left, top } = badgePosition(100);
        expect(left).toBeCloseTo(105 - 18, 4);
        expect(top).toBeCloseTo(105 - 97 - 18, 4);
    });

    it("puts the badge where the arc ends", () => {
        expect(badgePosition(25).left).toBeCloseTo(105 + 97 - 18, 4);
        expect(badgePosition(25).top).toBeCloseTo(105 - 18, 4);
        expect(badgePosition(50).top).toBeCloseTo(105 + 97 - 18, 4);
        expect(badgePosition(75).left).toBeCloseTo(105 - 97 - 18, 4);
    });

    it("clamps scores outside 0..100", () => {
        expect(badgePosition(140)).toEqual(badgePosition(100));
        expect(badgePosition(-5)).toEqual(badgePosition(0));
    });
});
