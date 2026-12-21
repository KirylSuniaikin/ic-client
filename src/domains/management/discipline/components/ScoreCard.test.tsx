import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react";
import ScoreCard from "./ScoreCard";
import { makeRecord } from "../testFixtures";
import { SCORE_COPY } from "../scoreCopy";
import type { ScoreCopy } from "../scoreCopy";
import type { UseStaffDisciplineResult } from "../hooks/useStaffDiscipline";

// Reduced motion: the ring is in its final state on the first render, so no frame loop is needed.
beforeEach(() => {
    Object.defineProperty(window, "matchMedia", {
        writable: true,
        configurable: true,
        value: (query: string) => ({
            matches: query.includes("prefers-reduced-motion"), media: query, onchange: null,
            addListener: (): void => {}, removeListener: (): void => {},
            addEventListener: (): void => {}, removeEventListener: (): void => {},
            dispatchEvent: (): boolean => false,
        }),
    });
});

function result(overrides: Partial<UseStaffDisciplineResult> = {}): UseStaffDisciplineResult {
    return { record: makeRecord({ score: 90, zone: "GREEN" }), loading: false, error: null, refresh: jest.fn(), ...overrides };
}

const COPY: ScoreCopy = {
    zoneHints: { GREEN: "Keep it up", YELLOW: "y", ORANGE: "o", RED: "r" },
    howScoringWorks: { title: "", body: "" },
};

describe("ScoreCard", () => {
    it("shows a skeleton and no number while loading with no record", () => {
        render(<ScoreCard discipline={result({ record: null, loading: true })} onOpen={jest.fn()} />);

        expect(screen.getByTestId("score-card-skeleton")).toBeTruthy();
        expect(screen.queryByTestId("score-ring")).toBeNull();
        expect(screen.queryByRole("button", { name: "Open score details" })).toBeNull();
    });

    it("shows an error with Retry and never a score", () => {
        const refresh = jest.fn();
        render(<ScoreCard discipline={result({ record: null, error: "HTTP 500", refresh })} onOpen={jest.fn()} />);

        expect(screen.getByRole("alert").textContent).toContain("HTTP 500");
        expect(screen.queryByTestId("score-ring")).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "Retry" }));
        expect(refresh).toHaveBeenCalledTimes(1);
    });

    it("shows the ring and zone label when loaded", () => {
        render(<ScoreCard discipline={result()} onOpen={jest.fn()} />);

        expect(screen.getByTestId("score-ring-value").textContent).toBe("90");
        expect(screen.getByText("Green zone")).toBeTruthy();
    });

    it("opens on click and on Enter / Space", () => {
        const onOpen = jest.fn();
        render(<ScoreCard discipline={result()} onOpen={onOpen} />);
        const card = screen.getByRole("button", { name: "Open score details" });

        fireEvent.click(card);
        fireEvent.keyDown(card, { key: "Enter" });
        fireEvent.keyDown(card, { key: " " });
        fireEvent.keyDown(card, { key: "a" });

        expect(onOpen).toHaveBeenCalledTimes(3);
    });

    it("hides the hint with the empty copy and shows it with a supplied copy", () => {
        const { rerender } = render(<ScoreCard discipline={result()} onOpen={jest.fn()} copy={SCORE_COPY} />);
        expect(screen.queryByText("Keep it up")).toBeNull();

        rerender(<ScoreCard discipline={result()} onOpen={jest.fn()} copy={COPY} />);
        expect(screen.getByText("Keep it up")).toBeTruthy();
    });
});
