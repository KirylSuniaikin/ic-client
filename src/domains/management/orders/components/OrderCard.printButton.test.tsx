import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { Order } from "../../../order/types";

jest.mock("lottie-react", () => ({
    __esModule: true,
    default: (): null => null,
}));
jest.mock("../../../../shared/api/public");
jest.mock("../../../../shared/api/dispatcher");

const mockPrintOrder = jest.fn<Promise<boolean>, [Order]>();
jest.mock("../../../../services/BluetoothPrinterService", () => ({
    __esModule: true,
    default: {
        printOrder: (order: Order): Promise<boolean> => mockPrintOrder(order),
        printOrderManually: (): Promise<boolean> => Promise.resolve(true),
    },
}));

const mockIsKitchenShell = jest.fn<boolean, []>();
jest.mock("../../../../shared/platform/kitchenShell", () => ({
    __esModule: true,
    isKitchenShell: (): boolean => mockIsKitchenShell(),
}));

import OrderCard from "./OrderCard";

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
        estimation: 15,
    };
}

function renderCard(order: Order): void {
    render(
        <MemoryRouter>
            <OrderCard order={order} onDeleteClick={jest.fn()} />
        </MemoryRouter>
    );
}

function clickPrint(): void {
    fireEvent.click(screen.getByTestId("PrintIcon"));
}

beforeEach(() => {
    mockPrintOrder.mockReset();
    mockPrintOrder.mockResolvedValue(true);
    mockIsKitchenShell.mockReset();
});

describe("OrderCard print button", () => {
    it("opens the print popup and does not print directly inside the Kitchen shell", () => {
        mockIsKitchenShell.mockReturnValue(true);
        renderCard(makeOrder());
        expect(screen.queryByTestId("print-order-sheet")).toBeNull();

        clickPrint();

        expect(screen.getByTestId("print-order-sheet")).toBeTruthy();
        expect(mockPrintOrder).not.toHaveBeenCalled();
    });

    it("prints directly and renders no popup on the web", () => {
        mockIsKitchenShell.mockReturnValue(false);
        const order = makeOrder();
        renderCard(order);

        clickPrint();

        expect(mockPrintOrder).toHaveBeenCalledTimes(1);
        expect(mockPrintOrder).toHaveBeenCalledWith(order);
        expect(screen.queryByTestId("print-order-sheet")).toBeNull();
    });

    it("says so when a direct print did not reach the printer", async () => {
        mockIsKitchenShell.mockReturnValue(false);
        mockPrintOrder.mockResolvedValue(false);
        renderCard(makeOrder());

        clickPrint();

        expect(await screen.findByText(/Could not print\. Print from IC Workstation/)).toBeTruthy();
    });

    it("shows no error after a direct print that worked", async () => {
        mockIsKitchenShell.mockReturnValue(false);
        renderCard(makeOrder());

        clickPrint();
        await waitFor(() => expect(mockPrintOrder).toHaveBeenCalledTimes(1));

        expect(screen.queryByText(/Could not print/)).toBeNull();
    });
});
