import { describe, it, expect } from "@jest/globals";
import { render, screen } from "@testing-library/react";
import { KeetaCardDetails } from "./KeetaCardDetails";
import { makeKeetaOrderState } from "../keetaOrderFixtures.testutil";
import type { KeetaOrderStateTO } from "../types";

function renderDetails(overrides: Partial<KeetaOrderStateTO>): ReturnType<typeof render> {
    return render(<KeetaCardDetails state={makeKeetaOrderState({ state: "ACCEPTED", lines: null, ...overrides })} />);
}

describe("KeetaCardDetails", () => {
    describe("the rider chip", () => {
        it.each([
            [20, "Rider assigned"],
            [25, "Rider arrived"],
            [30, "Rider collected"],
            [50, "Delivered"],
            [99, "Delivery cancelled"],
        ])("shows status %i as %s", (riderStatus, label) => {
            renderDetails({ riderStatus, riderName: null });

            expect(screen.getByTestId("keeta-rider-chip").textContent).toBe(label);
        });

        it("follows the label with a dot and the rider's name", () => {
            renderDetails({ riderStatus: 20, riderName: "Ali" });

            expect(screen.getByTestId("keeta-rider-chip").textContent).toBe("Rider assigned · Ali");
        });

        it.each([[null], [0], [10]])("is not shown for status %s", riderStatus => {
            renderDetails({ riderStatus, riderName: "Ali" });

            expect(screen.queryByTestId("keeta-rider-chip")).toBeNull();
        });
    });

    describe("Keeta's reference", () => {
        it("never shows Keeta's reference, even when Keeta gave one", () => {
            renderDetails({ seqNoStr: "29330101", riderStatus: 20 });

            expect(screen.queryByText(/Keeta ref/)).toBeNull();
            expect(screen.queryByText(/29330101/)).toBeNull();
            expect(screen.queryByTestId("keeta-reference")).toBeNull();
            expect(screen.getByTestId("keeta-rider-chip")).toBeTruthy();
        });
    });

    describe("the row", () => {
        it("holds only the rider chip", () => {
            renderDetails({ riderStatus: 30, riderName: "Ali", seqNoStr: "29330101" });

            const row = screen.getByTestId("keeta-card-details");
            expect(row.textContent).toBe("Rider collected · Ali");
        });

        it("renders nothing when there is no rider news, even with a reference", () => {
            const { container } = renderDetails({ riderStatus: 10, seqNoStr: "29330101" });

            expect(container.firstChild).toBeNull();
        });

        it("renders nothing for a rider status it does not know, so the info block gets no empty row", () => {
            const { container } = renderDetails({ riderStatus: 77, riderName: "Ali", seqNoStr: "29330101" });

            expect(container.firstChild).toBeNull();
        });

        it("renders nothing when Keeta has told us nothing", () => {
            const { container } = renderDetails({ riderStatus: null, seqNoStr: null });

            expect(container.firstChild).toBeNull();
        });
    });
});
