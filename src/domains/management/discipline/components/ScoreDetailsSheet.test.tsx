import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { submitExplanation } from "../../../../shared/api/management";
import ScoreDetailsSheet from "./ScoreDetailsSheet";
import { SHEET_Z_INDEX } from "../../_shared/components/ResponsiveSheet";
import { makeRecord, makeViolation } from "../testFixtures";
import { SCORE_COPY } from "../scoreCopy";
import type { ScoreCopy } from "../scoreCopy";
import type { UseStaffDisciplineResult } from "../hooks/useStaffDiscipline";
import type { DisciplineZone } from "../types";

jest.mock("../../../../shared/api/management");

const mockExplain = jest.mocked(submitExplanation);
const ZONES: DisciplineZone[] = ["GREEN", "YELLOW", "ORANGE", "RED"];
const NOW =Date.parse("2026-10-08T12:00:00+03:00");

// `phone` true -> (max-width) queries match, i.e. ResponsiveSheet renders its bottom Drawer.
// Reduced motion always matches so the ring is final on the first render.
function stubMatchMedia(phone: boolean): void {
    Object.defineProperty(window, "matchMedia", {
        writable: true,
        configurable: true,
        value: (query: string) => ({
            matches: query.includes("prefers-reduced-motion") || (phone && query.includes("max-width")),
            media: query, onchange: null,
            addListener: (): void => {}, removeListener: (): void => {},
            addEventListener: (): void => {}, removeEventListener: (): void => {},
            dispatchEvent: (): boolean => false,
        }),
    });
}

function result(overrides: Partial<UseStaffDisciplineResult> = {}): UseStaffDisciplineResult {
    return { record: makeRecord(), loading: false, error: null, refresh: jest.fn(), ...overrides };
}

beforeEach(() => {
    mockExplain.mockReset();
    jest.spyOn(Date, "now").mockReturnValue(NOW);
    stubMatchMedia(false);
});

afterEach(() => {
    jest.restoreAllMocks();
    Reflect.deleteProperty(window, "matchMedia");
});

describe("ScoreDetailsSheet", () => {
    it.each(ZONES)("highlights only the %s band", (zone) => {
        render(<ScoreDetailsSheet open onClose={jest.fn()} discipline={result({ record: makeRecord({ zone }) })} />);

        ZONES.forEach((z) => {
            expect(screen.getByTestId(`zone-band-${z}`).getAttribute("data-current")).toBe(String(z === zone));
        });
    });

    it("shows the four ranges and the title", () => {
        render(<ScoreDetailsSheet open onClose={jest.fn()} discipline={result()} />);

        expect(screen.getByText("Your score")).toBeTruthy();
        ["85+", "65-84", "41-64", "Below 41"].forEach((r) => expect(screen.getByText(r)).toBeTruthy());
    });

    it("lists active and pending violations but not History", () => {
        const record = makeRecord({
            violations: [
                makeViolation({ id: 5 }),
                makeViolation({ id: 8, status: "PENDING_EXPLANATION", explainedAt: null, explanationDueAt: "2026-10-09T12:00:00" }),
            ],
        });
        render(<ScoreDetailsSheet open onClose={jest.fn()} discipline={result({ record })} />);

        expect(screen.getByTestId("my-active-violation-5")).toBeTruthy();
        expect(screen.getByTestId("my-pending-violation-8")).toBeTruthy();
        expect(screen.queryByText("History")).toBeNull();
    });

    it("refreshes through discipline.refresh after an explanation is submitted", async () => {
        mockExplain.mockResolvedValue(undefined);
        const refresh = jest.fn();
        const record = makeRecord({
            violations: [
                makeViolation({ id: 8, status: "PENDING_EXPLANATION", explainedAt: null, explanationDueAt: "2026-10-09T12:00:00" }),
            ],
        });
        render(<ScoreDetailsSheet open onClose={jest.fn()} discipline={result({ record, refresh })} />);

        fireEvent.change(screen.getByLabelText("Your explanation"), { target: { value: "Traffic" } });
        fireEvent.click(screen.getByRole("button", { name: "Submit explanation" }));

        await waitFor(() => expect(refresh).toHaveBeenCalled());
        expect(mockExplain).toHaveBeenCalledWith(8, { text: "Traffic" });
    });

    it("hides the how-scoring row and hints with the empty copy", () => {
        render(<ScoreDetailsSheet open onClose={jest.fn()} discipline={result()} copy={SCORE_COPY} />);

        expect(screen.queryByText("How scoring works")).toBeNull();
        expect(screen.queryByText("Stay above 85")).toBeNull();
    });

    it("shows the hint and an expandable how-scoring row with a supplied copy", () => {
        const copy: ScoreCopy = {
            zoneHints: { GREEN: "Stay above 85", YELLOW: "", ORANGE: "", RED: "" },
            howScoringWorks: { title: "How scoring works", body: "Points are removed per violation." },
        };
        render(<ScoreDetailsSheet open onClose={jest.fn()} discipline={result()} copy={copy} />);

        expect(screen.getByText("Stay above 85")).toBeTruthy();
        expect(screen.queryByText("Points are removed per violation.")).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: "How scoring works" }));
        expect(screen.getByText("Points are removed per violation.")).toBeTruthy();
    });

    it("shows a spinner while loading and an alert on error", () => {
        const { rerender } = render(
            <ScoreDetailsSheet open onClose={jest.fn()} discipline={result({ record: null, loading: true })} />,
        );
        expect(screen.getByLabelText("Loading score")).toBeTruthy();

        rerender(<ScoreDetailsSheet open onClose={jest.fn()} discipline={result({ record: null, error: "HTTP 500" })} />);
        expect(screen.getByRole("alert").textContent).toContain("HTTP 500");
    });

    it("renders nothing while closed", () => {
        render(<ScoreDetailsSheet open={false} onClose={jest.fn()} discipline={result()} />);
        expect(screen.queryByTestId("score-details-sheet")).toBeNull();
    });

    it.each([
        ["a phone", true, ".MuiDrawer-root"],
        ["a desktop", false, ".MuiDialog-root"],
    ])("sits at the sheet z-index on %s", (_label, phone, selector) => {
        stubMatchMedia(phone);
        render(<ScoreDetailsSheet open onClose={jest.fn()} discipline={result()} />);

        const root = document.querySelector(selector);
        expect(root).not.toBeNull();
        expect(root && window.getComputedStyle(root).zIndex).toBe(String(SHEET_Z_INDEX));
    });
});
