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
        it("shows Keeta's own number for the order, as one piece of text", () => {
            renderDetails({ seqNoStr: "29330101" });

            expect(screen.getByText("Keeta ref 29330101")).toBeTruthy();
        });

        it("is left out when Keeta gave none", () => {
            renderDetails({ seqNoStr: null, riderStatus: 20 });

            expect(screen.queryByTestId("keeta-reference")).toBeNull();
            expect(screen.getByTestId("keeta-rider-chip")).toBeTruthy();
        });

        it("is left out when Keeta gave a blank one", () => {
            renderDetails({ seqNoStr: "  ", riderStatus: 20 });

            expect(screen.queryByTestId("keeta-reference")).toBeNull();
        });
    });

    describe("the row", () => {
        it("holds the chip and the reference together", () => {
            renderDetails({ riderStatus: 30, riderName: "Ali", seqNoStr: "29330101" });

            const row = screen.getByTestId("keeta-card-details");
            expect(row.textContent).toBe("Rider collected · AliKeeta ref 29330101");
        });

        it("is not rendered when Keeta has told us neither", () => {
            const { container } = renderDetails({ riderStatus: 10, seqNoStr: null });

            expect(container.firstChild).toBeNull();
        });
    });
});
