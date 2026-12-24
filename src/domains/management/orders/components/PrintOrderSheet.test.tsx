import React from "react";
import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { Order } from "../../../order/types";
import { logger } from "../../../../shared/utils/logger";
import { THIS_TABLET_PRINTS_STORAGE_KEY, getThisTabletPrints, setThisTabletPrints } from "../../../../services/printing/thisTabletPrints";
import { PRINT_ORDER_SHEET_COPY } from "./printOrderSheetCopy";

const mockPrintOrderManually = jest.fn<Promise<boolean>, [Order]>();

jest.mock("../../../../services/BluetoothPrinterService", () => ({
    __esModule: true,
    default: {
        printOrderManually: (order: Order): Promise<boolean> => mockPrintOrderManually(order),
    },
}));

import PrintOrderSheet from "./PrintOrderSheet";

function makeOrder(): Order {
    return {
        id: "1",
        order_no: 4821,
        tel: "12345678",
        customer_name: "Test Customer",
        delivery_method: "Pick Up",
        payment_type: "Cash",
        address: "",
        notes: "",
        items: [],
        amount_paid: 10,
        order_type: "Pick Up",
        external_id: null,
        phone_number: "12345678",
        order_created: new Date().toISOString(),
        status: "Kitchen Phase",
        isPaid: false,
        branch_id: "branch-1",
    };
}

// jsdom has no matchMedia, so MUI falls back to desktop unless a test installs one.
function stubMatchMedia(matches: boolean): void {
    Object.defineProperty(window, "matchMedia", {
        writable: true,
        configurable: true,
        value: (query: string) => ({
            matches,
            media: query,
            onchange: null,
            addListener: (): void => {},
            removeListener: (): void => {},
            addEventListener: (): void => {},
            removeEventListener: (): void => {},
            dispatchEvent: (): boolean => false,
        }),
    });
}

beforeEach(() => {
    mockPrintOrderManually.mockReset();
    setThisTabletPrints(false);
});

afterEach(() => {
    window.localStorage.removeItem(THIS_TABLET_PRINTS_STORAGE_KEY);
    Reflect.deleteProperty(window, "matchMedia");
    jest.restoreAllMocks();
});

describe("PRINT_ORDER_SHEET_COPY", () => {
    it("tells staff the first connected tablet prints and the failure line covers busy/out of range", () => {
        expect(PRINT_ORDER_SHEET_COPY.explanation).toBe(
            "The first tablet to connect to the printer prints new orders automatically. Turn this off on tablets that should never print."
        );
        expect(PRINT_ORDER_SHEET_COPY.explanation).toContain("first tablet");
        expect(PRINT_ORDER_SHEET_COPY.failed).toBe(
            "Could not print. The printer may be in use by another tablet, switched off or out of range. Check it, then try again."
        );
        expect(PRINT_ORDER_SHEET_COPY.failed).toContain("another tablet");
        expect(PRINT_ORDER_SHEET_COPY.failed).toContain("out of range");
    });
});

describe("PrintOrderSheet", () => {
    it("renders the title, order number, switch label, explanation and print button", () => {
        render(<PrintOrderSheet open order={makeOrder()} onClose={jest.fn()} />);

        expect(screen.getByText(PRINT_ORDER_SHEET_COPY.title)).toBeTruthy();
        expect(screen.getByText("#4821")).toBeTruthy();
        expect(screen.getByText(PRINT_ORDER_SHEET_COPY.switchLabel)).toBeTruthy();
        expect(screen.getByText(PRINT_ORDER_SHEET_COPY.explanation)).toBeTruthy();
        expect(screen.getByTestId("print-order-submit").textContent).toBe(PRINT_ORDER_SHEET_COPY.printButton);
    });

    it("mounts nothing while closed", () => {
        render(<PrintOrderSheet open={false} order={makeOrder()} onClose={jest.fn()} />);

        expect(screen.queryByTestId("print-order-submit")).toBeNull();
        expect(screen.queryByTestId("print-order-switch")).toBeNull();
    });

    it("writes the switch through to the stored setting", () => {
        render(<PrintOrderSheet open order={makeOrder()} onClose={jest.fn()} />);
        const checkbox = screen.getByRole("switch") as HTMLInputElement;
        expect(checkbox.checked).toBe(false);

        fireEvent.click(checkbox);

        expect(getThisTabletPrints()).toBe(true);
        expect((screen.getByRole("switch") as HTMLInputElement).checked).toBe(true);
    });

    it("calls printOrderManually with the order", async () => {
        mockPrintOrderManually.mockResolvedValue(true);
        const order = makeOrder();
        render(<PrintOrderSheet open order={order} onClose={jest.fn()} />);

        await act(async () => {
            fireEvent.click(screen.getByTestId("print-order-submit"));
        });

        expect(mockPrintOrderManually).toHaveBeenCalledWith(order);
        expect(screen.queryByTestId("print-order-error")).toBeNull();
    });

    it("disables the button and shows Printing… while the print is pending", async () => {
        let finish: (ok: boolean) => void = () => {};
        mockPrintOrderManually.mockReturnValue(new Promise<boolean>((resolve) => { finish = resolve; }));
        render(<PrintOrderSheet open order={makeOrder()} onClose={jest.fn()} />);

        fireEvent.click(screen.getByTestId("print-order-submit"));

        const button = screen.getByTestId("print-order-submit") as HTMLButtonElement;
        expect(button.disabled).toBe(true);
        expect(button.textContent).toBe(PRINT_ORDER_SHEET_COPY.printing);

        await act(async () => { finish(true); });

        expect((screen.getByTestId("print-order-submit") as HTMLButtonElement).disabled).toBe(false);
    });

    it("shows the failure line when the print resolves false", async () => {
        mockPrintOrderManually.mockResolvedValue(false);
        render(<PrintOrderSheet open order={makeOrder()} onClose={jest.fn()} />);

        await act(async () => {
            fireEvent.click(screen.getByTestId("print-order-submit"));
        });

        const alert = screen.getByTestId("print-order-error");
        expect(alert.getAttribute("role")).toBe("alert");
        expect(alert.textContent).toContain(PRINT_ORDER_SHEET_COPY.failed);
    });

    it("logs and shows the failure line when the print rejects", async () => {
        const errorSpy = jest.spyOn(logger, "error").mockImplementation(() => {});
        mockPrintOrderManually.mockRejectedValue(new Error("boom"));
        render(<PrintOrderSheet open order={makeOrder()} onClose={jest.fn()} />);

        await act(async () => {
            fireEvent.click(screen.getByTestId("print-order-submit"));
        });

        expect(errorSpy).toHaveBeenCalled();
        expect(screen.getByTestId("print-order-error")).toBeTruthy();
    });

    describe.each([
        ["a phone", true, ".MuiDrawer-root"],
        ["a desktop", false, ".MuiDialog-root"],
    ])("on %s", (_label, isPhone, shellSelector) => {
        it("shows the same controls in the matching shell", () => {
            stubMatchMedia(isPhone);

            render(<PrintOrderSheet open order={makeOrder()} onClose={jest.fn()} />);

            expect(document.querySelector(shellSelector)).toBeTruthy();
            expect(screen.getByRole("switch")).toBeTruthy();
            expect(screen.getByTestId("print-order-submit")).toBeTruthy();
        });
    });
});
