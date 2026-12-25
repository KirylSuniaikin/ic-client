import { jest, describe, it, expect } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react";
import ViolationsSummaryCard from "./ViolationsSummaryCard";
import { makeRecord, makeViolation } from "../testFixtures";
import { BRAND_RED } from "../../../../shared/utils/theme";
import { ZONE_STYLE } from "../zone";

const active = (id: number): ReturnType<typeof makeViolation> => makeViolation({ id });
const pending = (id: number): ReturnType<typeof makeViolation> =>
    makeViolation({ id, status: "PENDING_EXPLANATION", explainedAt: null });

describe("ViolationsSummaryCard", () => {
    it("renders nothing without a record", () => {
        const { container } = render(<ViolationsSummaryCard record={null} onOpen={jest.fn()} />);
        expect(container.firstChild).toBeNull();
    });

    it("renders nothing when nothing is active or pending", () => {
        const record = makeRecord({
            violations: [makeViolation({ id: 1, status: "CANCELLED" }), makeViolation({ id: 2, expired: true })],
        });
        const { container } = render(<ViolationsSummaryCard record={record} onOpen={jest.fn()} />);
        expect(container.firstChild).toBeNull();
    });

    it("uses the singular at one violation and has no pending line", () => {
        render(<ViolationsSummaryCard record={makeRecord({ violations: [active(1)] })} onOpen={jest.fn()} />);

        expect(screen.getByText("1 active violation")).toBeTruthy();
        expect(screen.queryByText(/waiting for your explanation/)).toBeNull();
    });

    it("counts active plus pending, plural, with the pending line", () => {
        const record = makeRecord({ violations: [active(1), active(2), pending(3)] });
        render(<ViolationsSummaryCard record={record} onOpen={jest.fn()} />);

        expect(screen.getByText("3 active violations")).toBeTruthy();
        expect(screen.getByText("1 waiting for your explanation")).toBeTruthy();
    });

    it("is red when an explanation is awaited and amber otherwise", () => {
        const { rerender } = render(
            <ViolationsSummaryCard record={makeRecord({ violations: [pending(3)] })} onOpen={jest.fn()} />,
        );
        expect(screen.getByTestId("violations-summary-card").getAttribute("data-accent")).toBe(BRAND_RED);

        rerender(<ViolationsSummaryCard record={makeRecord({ violations: [active(1)] })} onOpen={jest.fn()} />);
        expect(screen.getByTestId("violations-summary-card").getAttribute("data-accent")).toBe(ZONE_STYLE.YELLOW.bg);
    });

    it("opens on click, Enter and Space", () => {
        const onOpen = jest.fn();
        render(<ViolationsSummaryCard record={makeRecord({ violations: [active(1)] })} onOpen={onOpen} />);
        const card = screen.getByTestId("violations-summary-card");

        fireEvent.click(card);
        fireEvent.keyDown(card, { key: "Enter" });
        fireEvent.keyDown(card, { key: " " });

        expect(onOpen).toHaveBeenCalledTimes(3);
    });
});
