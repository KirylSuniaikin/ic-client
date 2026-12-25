import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { render, screen } from "@testing-library/react";
import MyViolationSections from "./MyViolationSections";
import { makeRecord, makeViolation } from "../testFixtures";

jest.mock("../../../../shared/api/management");

// 2026-10-08 12:00 Bahrain.
const NOW = Date.parse("2026-10-08T12:00:00+03:00");

beforeEach(() => {
    jest.spyOn(Date, "now").mockReturnValue(NOW);
});

afterEach(() => {
    jest.restoreAllMocks();
});

const pendingViolation = (overrides = {}): ReturnType<typeof makeViolation> =>
    makeViolation({
        id: 8, status: "PENDING_EXPLANATION", explainedAt: null,
        explanationDueAt: "2026-10-09T12:00:00", ...overrides,
    });

describe("MyViolationSections", () => {
    it("shows the empty text and no other section for a clean record", () => {
        render(<MyViolationSections record={makeRecord()} onChanged={jest.fn()} showHistory />);

        expect(screen.getByText("Active violations")).toBeTruthy();
        expect(screen.getByText("No active violations")).toBeTruthy();
        expect(screen.queryByText("Awaiting your explanation")).toBeNull();
        expect(screen.queryByText("History")).toBeNull();
    });

    it("lists active violations with a Dispute affordance", () => {
        const record = makeRecord({ violations: [makeViolation({ id: 5 })] });
        render(<MyViolationSections record={record} onChanged={jest.fn()} showHistory={false} />);

        expect(screen.getByTestId("my-active-violation-5")).toBeTruthy();
        expect(screen.getByRole("button", { name: "Dispute" })).toBeTruthy();
    });

    it("shows pending violations with the explanation form while the window is open", () => {
        const record = makeRecord({ violations: [pendingViolation()] });
        render(<MyViolationSections record={record} onChanged={jest.fn()} showHistory />);

        expect(screen.getByText("Awaiting your explanation")).toBeTruthy();
        expect(screen.getByTestId("my-pending-violation-8")).toBeTruthy();
        expect(screen.getByLabelText("Your explanation")).toBeTruthy();
    });

    it("offers no explanation form once the window has closed", () => {
        const record = makeRecord({ violations: [pendingViolation({ explanationDueAt: "2026-10-07T12:00:00" })] });
        render(<MyViolationSections record={record} onChanged={jest.fn()} showHistory />);

        expect(screen.getByTestId("my-pending-violation-8")).toBeTruthy();
        expect(screen.queryByLabelText("Your explanation")).toBeNull();
    });

    it("renders History only when showHistory is set", () => {
        const record = makeRecord({ violations: [makeViolation({ id: 5 })] });
        const { rerender } = render(<MyViolationSections record={record} onChanged={jest.fn()} showHistory />);
        expect(screen.getByText("History")).toBeTruthy();
        expect(screen.getByTestId("my-history-violation-5")).toBeTruthy();

        rerender(<MyViolationSections record={record} onChanged={jest.fn()} showHistory={false} />);
        expect(screen.queryByText("History")).toBeNull();
        expect(screen.queryByTestId("my-history-violation-5")).toBeNull();
    });
});
