import { jest, describe, it, expect, afterEach } from "@jest/globals";
import React from "react";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { Order } from "../../../order/types";
import { makeOrder, makeUnit } from "../testFixtures";

jest.mock("lottie-react", () => ({
    __esModule: true,
    default: (): null => null,
}));
jest.mock("../../../../shared/api/public");
jest.mock("../../../../shared/api/dispatcher");
jest.mock("../../../../shared/api/stations");

import HandoffStation from "./HandoffStation";

function board(id: string, isPaid: boolean): Order {
    return {
        id, order_no: 1, tel: "", customer_name: "", delivery_method: "Pick Up", payment_type: "Cash", address: "",
        notes: "", items: [], amount_paid: 1, order_type: "Pick Up", external_id: null, phone_number: "",
        order_created: new Date().toISOString(), status: "Ready", isPaid, branch_id: "b",
    };
}

function ready(orderId: number): ReturnType<typeof makeOrder> {
    return makeOrder({ orderId, orderNo: orderId, status: "Ready", units: [makeUnit({ unitId: orderId, stage: "DONE" })] });
}

describe("HandoffStation", () => {
    it("shows an empty state without tickets", () => {
        render(<HandoffStation tickets={[]} orders={[]} onPay={jest.fn()} onPickedUp={jest.fn()} />);
        expect(screen.getByTestId("handoff-empty")).toBeTruthy();
    });

    it("joins each ticket to its board order by id", () => {
        render(
            <MemoryRouter>
                <HandoffStation
                    tickets={[ready(100), ready(101)]}
                    orders={[board("100", true)]}
                    onPay={jest.fn()}
                    onPickedUp={jest.fn()}
                />
            </MemoryRouter>
        );
        expect(screen.getByTestId("handoff-card-100")).toBeTruthy();
        expect(screen.getAllByTestId("handoff-no-board-match")).toHaveLength(1);
    });

    describe.each([[true, "phone"], [false, "desktop"]])("layout (matchMedia=%s, %s)", matches => {
        afterEach(() => {
            Reflect.deleteProperty(window, "matchMedia");
        });

        it("renders every card in the grid", () => {
            Object.defineProperty(window, "matchMedia", {
                writable: true,
                configurable: true,
                value: (query: string) => ({
                    matches, media: query, onchange: null,
                    addListener: (): void => {}, removeListener: (): void => {},
                    addEventListener: (): void => {}, removeEventListener: (): void => {}, dispatchEvent: (): boolean => false,
                }),
            });
            render(
                <MemoryRouter>
                    <HandoffStation tickets={[ready(100), ready(101)]} orders={[board("100", true), board("101", false)]} onPay={jest.fn()} onPickedUp={jest.fn()} />
                </MemoryRouter>
            );
            expect(screen.getByTestId("handoff-card-100")).toBeTruthy();
            expect(screen.getByTestId("handoff-card-101")).toBeTruthy();
        });
    });
});
