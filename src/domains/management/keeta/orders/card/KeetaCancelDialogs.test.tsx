import { jest, describe, it, expect } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react";
import type { KeetaCancelRequest } from "../types";
import { KeetaCancelDialogs } from "./KeetaCancelDialogs";
import type { KeetaCancel } from "./useKeetaCancel";

const MANAGER_ONLY = "Only a manager can cancel a Keeta order";

/** The state of the cancel flow as a test wants it; every action is a spy the test can look at. */
function makeCancel(overrides: Partial<KeetaCancel> = {}): KeetaCancel {
    return {
        sheetOpen: false,
        busy: false,
        error: null,
        managerOnlyShown: false,
        begin: jest.fn<void, []>(),
        confirm: jest.fn<void, [KeetaCancelRequest]>(),
        closeSheet: jest.fn<void, []>(),
        dismissManagerOnly: jest.fn<void, []>(),
        ...overrides,
    };
}

describe("KeetaCancelDialogs", () => {
    describe("with nothing to ask or say", () => {
        it("shows neither the reason sheet nor the manager-only notice", () => {
            render(<KeetaCancelDialogs cancel={makeCancel()} orderNumber="1234" />);

            expect(screen.queryByTestId("keeta-cancel-sheet")).toBeNull();
            expect(screen.queryByText(MANAGER_ONLY)).toBeNull();
        });
    });

    describe("the reason sheet", () => {
        it("is titled with the order's number and confirms with Cancel order", () => {
            render(<KeetaCancelDialogs cancel={makeCancel({ sheetOpen: true })} orderNumber="0042" />);

            expect(screen.getByTestId("keeta-cancel-sheet").textContent).toContain("Cancel Keeta order #0042");
            expect(screen.getByTestId("keeta-cancel-sheet-confirm").textContent).toBe("Cancel order");
        });

        it("hands the chosen reason to confirm", () => {
            const cancel = makeCancel({ sheetOpen: true });
            render(<KeetaCancelDialogs cancel={cancel} orderNumber="1234" />);

            fireEvent.click(screen.getByLabelText("Staff shortage"));
            fireEvent.click(screen.getByTestId("keeta-cancel-sheet-confirm"));

            expect(cancel.confirm).toHaveBeenCalledTimes(1);
            expect(cancel.confirm).toHaveBeenCalledWith({ cancelCode: 500003 });
        });

        it("closes through closeSheet", () => {
            const cancel = makeCancel({ sheetOpen: true });
            render(<KeetaCancelDialogs cancel={cancel} orderNumber="1234" />);

            fireEvent.click(screen.getByRole("button", { name: "Close" }));

            expect(cancel.closeSheet).toHaveBeenCalledTimes(1);
        });

        it("shows the error it is given inside the sheet", () => {
            const cancel = makeCancel({ sheetOpen: true, error: "Keeta refused: Too late (code 4091)" });
            render(<KeetaCancelDialogs cancel={cancel} orderNumber="1234" />);

            expect(screen.getByTestId("keeta-cancel-sheet-error").textContent).toBe("Keeta refused: Too late (code 4091)");
        });

        it("does not close while the cancel is with Keeta", () => {
            const cancel = makeCancel({ sheetOpen: true, busy: true });
            render(<KeetaCancelDialogs cancel={cancel} orderNumber="1234" />);

            fireEvent.click(screen.getByRole("button", { name: "Close" }));

            expect(cancel.closeSheet).not.toHaveBeenCalled();
        });

        it("stays shut while only the manager-only notice is up", () => {
            render(<KeetaCancelDialogs cancel={makeCancel({ managerOnlyShown: true })} orderNumber="1234" />);

            expect(screen.queryByTestId("keeta-cancel-sheet")).toBeNull();
        });
    });

    describe("the manager-only notice", () => {
        it("tells whoever is not a manager that only a manager can cancel", () => {
            render(<KeetaCancelDialogs cancel={makeCancel({ managerOnlyShown: true })} orderNumber="1234" />);

            expect(screen.getByText(MANAGER_ONLY)).toBeTruthy();
        });

        it("goes away through dismissManagerOnly when it is closed", () => {
            const cancel = makeCancel({ managerOnlyShown: true });
            render(<KeetaCancelDialogs cancel={cancel} orderNumber="1234" />);

            fireEvent.click(screen.getByRole("button", { name: "Close" }));

            expect(cancel.dismissManagerOnly).toHaveBeenCalledTimes(1);
        });
    });
});
