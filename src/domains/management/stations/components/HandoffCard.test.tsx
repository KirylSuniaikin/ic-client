import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { Order } from "../../../order/types";
import { makeOrder as makeTicket, makeUnit } from "../testFixtures";

jest.mock("lottie-react", () => ({
    __esModule: true,
    default: (): null => null,
}));
jest.mock("../../../../shared/api/public");
jest.mock("../../../../shared/api/dispatcher");
jest.mock("../../../../shared/api/stations");

import * as publicApi from "../../../../shared/api/public";
import { dismissStationUnit } from "../../../../shared/api/stations";
import { DeliveryApiError } from "../../../delivery/types";
import { markHandedOverToCourier, markPartHandedOverToCourier } from "../../../../shared/api/dispatcher";
import HandoffCard from "./HandoffCard";
import { handOverLabel } from "../../orders/components/OrderCard";

const mockHandOver = jest.mocked(markHandedOverToCourier);
const mockHandOverPart = jest.mocked(markPartHandedOverToCourier);
const mockUpdateOrderStatus = jest.fn<Promise<void>, [unknown]>();
(publicApi as unknown as { updateOrderStatus: unknown }).updateOrderStatus = mockUpdateOrderStatus;

function boardOrder(overrides: Partial<Order> = {}): Order {
    return {
        id: "100",
        order_no: 7,
        tel: "55512345678",
        customer_name: "Zaphod Beeblebrox",
        delivery_method: "Pick Up",
        payment_type: "Cash",
        address: "",
        notes: "",
        items: [],
        amount_paid: 987.65,
        order_type: "Pick Up",
        external_id: null,
        phone_number: "55512345678",
        order_created: new Date().toISOString(),
        status: "Ready",
        isPaid: false,
        branch_id: "b",
        ...overrides,
    };
}

function ticket(orderType: string): ReturnType<typeof makeTicket> {
    return makeTicket({ orderType, status: "Ready", units: [makeUnit({ unitId: 1, stage: "DONE" })] });
}

const onPay = jest.fn<void, [Order]>();
const onPickedUp = jest.fn<void, [Order]>();

function renderCard(t: ReturnType<typeof makeTicket>, order: Order | undefined): void {
    render(
        <MemoryRouter>
            <HandoffCard ticket={t} order={order} onPay={onPay} onPickedUp={onPickedUp} />
        </MemoryRouter>
    );
}

function stubMatchMedia(matches: boolean): void {
    Object.defineProperty(window, "matchMedia", {
        writable: true,
        configurable: true,
        value: (query: string) => ({
            matches, media: query, onchange: null,
            addListener: (): void => {}, removeListener: (): void => {},
            addEventListener: (): void => {}, removeEventListener: (): void => {}, dispatchEvent: (): boolean => false,
        }),
    });
}

describe("HandoffCard", () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockUpdateOrderStatus.mockResolvedValue(undefined);
        mockHandOver.mockResolvedValue(undefined);
        mockHandOverPart.mockResolvedValue(undefined);
    });

    describe("pickup", () => {
        it("opens payment through onPay and keeps Picked up disabled while unpaid", () => {
            const o = boardOrder({ isPaid: false });
            renderCard(ticket("Pick Up"), o);
            expect((screen.getByRole("button", { name: "Picked up" }) as HTMLButtonElement).disabled).toBe(true);
            fireEvent.click(screen.getByRole("button", { name: "Pay" }));
            expect(onPay).toHaveBeenCalledWith(o);
        });

        it("marks the whole order Picked Up once paid", async () => {
            const o = boardOrder({ isPaid: true });
            renderCard(ticket("Pick Up"), o);
            expect((screen.getByRole("button", { name: "Pay" }) as HTMLButtonElement).disabled).toBe(true);
            fireEvent.click(screen.getByRole("button", { name: "Picked up" }));
            await waitFor(() => expect(onPickedUp).toHaveBeenCalledWith(o));
            expect(mockUpdateOrderStatus).toHaveBeenCalledWith({ orderId: "100", jahezOrderId: null, orderStatus: "Picked Up", reason: null });
        });

        it("shows an error and does not report picked up when the call fails", async () => {
            mockUpdateOrderStatus.mockRejectedValue(new Error("boom"));
            renderCard(ticket("Pick Up"), boardOrder({ isPaid: true }));
            fireEvent.click(screen.getByRole("button", { name: "Picked up" }));
            await screen.findByText(/Could not mark as picked up/);
            expect(onPickedUp).not.toHaveBeenCalled();
        });
    });

    describe("aggregator", () => {
        it.each(["Jahez", "Keeta", "Talabat", "TalabaT"])("%s: no Pay and Picked up enabled while unpaid", type => {
            renderCard(ticket(type), boardOrder({ order_type: type as Order["order_type"], isPaid: false }));
            expect(screen.queryByRole("button", { name: "Pay" })).toBeNull();
            expect((screen.getByRole("button", { name: "Picked up" }) as HTMLButtonElement).disabled).toBe(false);
        });
    });

    describe("no board match", () => {
        it("renders every control disabled", () => {
            renderCard(ticket("Pick Up"), undefined);
            expect(screen.getByTestId("handoff-no-board-match")).toBeTruthy();
            expect((screen.getByRole("button", { name: "Pay" }) as HTMLButtonElement).disabled).toBe(true);
            expect((screen.getByRole("button", { name: "Picked up" }) as HTMLButtonElement).disabled).toBe(true);
        });
    });

    describe("delivery", () => {
        it("has no Picked up and disables hand-over until a courier is assigned", () => {
            renderCard(ticket("Delivery"), boardOrder({ order_type: "Delivery", courier_assigned: false }));
            expect(screen.queryByRole("button", { name: "Picked up" })).toBeNull();
            expect((screen.getByRole("button", { name: "NO COURIER YET" }) as HTMLButtonElement).disabled).toBe(true);
        });

        it("hands the order to the courier after confirming", async () => {
            renderCard(ticket("Delivery"), boardOrder({ order_type: "Delivery", courier_assigned: true }));
            fireEvent.click(screen.getByRole("button", { name: "HANDED TO COURIER" }));
            fireEvent.click(await screen.findByRole("button", { name: "Confirm" }));
            await waitFor(() => expect(mockHandOver).toHaveBeenCalledWith(100));
            expect(onPickedUp).not.toHaveBeenCalled();
        });

        it("hands over one part of a split order with its courier name", async () => {
            const o = boardOrder({
                order_type: "Delivery",
                courier_assigned: true,
                partsTotal: 2,
                parts: [
                    { partId: 11, partIndex: 1, handedOver: false, courierName: "Ali" },
                    { partId: 12, partIndex: 2, handedOver: true },
                ],
            });
            renderCard(ticket("Delivery"), o);
            expect(screen.queryByRole("button", { name: "HANDED TO COURIER" })).toBeNull();
            fireEvent.click(screen.getByRole("button", { name: /HAND OVER PART 1\/2/ }));
            fireEvent.click(await screen.findByRole("button", { name: "Confirm" }));
            await waitFor(() => expect(mockHandOverPart).toHaveBeenCalledWith(11, "Ali"));
        });

        it("keeps the remaining split part enabled once the order is Out for delivery, with no Picked up", async () => {
            const t = makeTicket({ orderType: "Delivery", status: "Out for delivery", units: [makeUnit({ unitId: 1, stage: "DONE" })] });
            const o = boardOrder({
                order_type: "Delivery",
                status: "Out for delivery",
                courier_assigned: true,
                partsTotal: 2,
                parts: [
                    { partId: 11, partIndex: 1, handedOver: true },
                    { partId: 12, partIndex: 2, handedOver: false, courierName: "Sam" },
                ],
            });
            renderCard(t, o);
            expect(screen.queryByRole("button", { name: "Picked up" })).toBeNull();
            const btn = screen.getByRole("button", { name: /HAND OVER PART 2\/2/ }) as HTMLButtonElement;
            expect(btn.disabled).toBe(false);
            fireEvent.click(btn);
            fireEvent.click(await screen.findByRole("button", { name: "Confirm" }));
            await waitFor(() => expect(mockHandOverPart).toHaveBeenCalledWith(12, "Sam"));
        });

        it("keeps the single (non-split) delivery hand-over disabled at Out for delivery", () => {
            const t = makeTicket({ orderType: "Delivery", status: "Out for delivery", units: [makeUnit({ unitId: 1, stage: "DONE" })] });
            const o = boardOrder({ order_type: "Delivery", status: "Out for delivery", courier_assigned: true });
            renderCard(t, o);
            const btn = screen.getByRole("button", { name: handOverLabel(o) }) as HTMLButtonElement;
            expect(btn.disabled).toBe(true);
        });

        it("warns and disables every part while a courier is missing", () => {
            const o = boardOrder({
                order_type: "Delivery",
                courier_assigned: false,
                partsTotal: 2,
                parts: [
                    { partId: 11, partIndex: 1, handedOver: false },
                    { partId: 12, partIndex: 2, handedOver: false },
                ],
            });
            renderCard(ticket("Delivery"), o);
            expect(screen.getByText(/Every part needs its own courier/)).toBeTruthy();
            expect((screen.getByRole("button", { name: "HAND OVER PART 1/2" }) as HTMLButtonElement).disabled).toBe(true);
        });
    });

    describe.each([[true, "phone"], [false, "desktop"]])("layout (matchMedia=%s, %s)", matches => {
        it("renders the order number and lines without price or customer data", () => {
            stubMatchMedia(matches);
            renderCard(ticket("Pick Up"), boardOrder());
            expect(screen.getByTestId("handoff-card-no").textContent).toBe("#7");
            expect(screen.getByTestId("handoff-line-1")).toBeTruthy();
            expect(screen.queryByText(/12345678/)).toBeNull();
            expect(screen.queryByText(/Zaphod/)).toBeNull();
            expect(screen.queryByText(/987/)).toBeNull();
        });
    });

    describe("not fully packed tickets", () => {
        const removed = makeUnit({ unitId: 2, stage: "REMOVED", removedFromStage: "DONE", name: "Gone pizza" });
        const stillMaking = makeUnit({ unitId: 3, stage: "DOUGH", name: "Making pizza" });

        it.each(["Kitchen Phase", "Oven"])("status %s with a removed-from-DONE line keeps Picked up disabled", status => {
            const t = makeTicket({ orderType: "Pick Up", status, units: [makeUnit({ unitId: 1, stage: "DONE" }), removed] });
            renderCard(t, boardOrder({ isPaid: true }));
            expect((screen.getByRole("button", { name: "Picked up" }) as HTMLButtonElement).disabled).toBe(true);
        });

        it("Ready with a unit back at DOUGH keeps pickup disabled and draws that line as not finished", () => {
            const t = makeTicket({ orderType: "Pick Up", status: "Ready", units: [makeUnit({ unitId: 1, stage: "DONE" }), stillMaking, removed] });
            renderCard(t, boardOrder({ isPaid: true }));
            expect((screen.getByRole("button", { name: "Picked up" }) as HTMLButtonElement).disabled).toBe(true);
            expect(screen.getByTestId("handoff-line-3").getAttribute("data-finished")).toBe("false");
            expect(screen.getByTestId("handoff-line-1").getAttribute("data-finished")).toBe("true");
        });

        it("Ready with a unit back at DOUGH keeps an aggregator's Picked up disabled", () => {
            const t = makeTicket({ orderType: "Jahez", status: "Ready", units: [makeUnit({ unitId: 1, stage: "DONE" }), stillMaking, removed] });
            renderCard(t, boardOrder({ order_type: "Jahez", isPaid: false }));
            expect((screen.getByRole("button", { name: "Picked up" }) as HTMLButtonElement).disabled).toBe(true);
        });

        it("Ready with a unit back at DOUGH keeps the single delivery hand-over disabled", () => {
            const t = makeTicket({ orderType: "Delivery", status: "Ready", units: [makeUnit({ unitId: 1, stage: "DONE" }), stillMaking] });
            renderCard(t, boardOrder({ order_type: "Delivery", courier_assigned: true }));
            expect((screen.getByRole("button", { name: "HANDED TO COURIER" }) as HTMLButtonElement).disabled).toBe(true);
        });

        it("Ready with a unit back at DOUGH keeps split-part hand-over disabled", () => {
            const t = makeTicket({ orderType: "Delivery", status: "Ready", units: [makeUnit({ unitId: 1, stage: "DONE" }), stillMaking] });
            renderCard(t, boardOrder({
                order_type: "Delivery",
                courier_assigned: true,
                partsTotal: 2,
                parts: [
                    { partId: 11, partIndex: 1, handedOver: false },
                    { partId: 12, partIndex: 2, handedOver: false },
                ],
            }));
            expect((screen.getByRole("button", { name: "HAND OVER PART 1/2" }) as HTMLButtonElement).disabled).toBe(true);
        });

        it("stays armed when Ready with only removed lines besides DONE ones", () => {
            const t = makeTicket({ orderType: "Pick Up", status: "Ready", units: [makeUnit({ unitId: 1, stage: "DONE" }), removed] });
            renderCard(t, boardOrder({ isPaid: true }));
            expect((screen.getByRole("button", { name: "Picked up" }) as HTMLButtonElement).disabled).toBe(false);
        });
    });

    describe("removed lines", () => {
        const removedTicket = (): ReturnType<typeof makeTicket> => makeTicket({
            orderType: "Pick Up",
            status: "Ready",
            units: [makeUnit({ unitId: 1, stage: "DONE" }), makeUnit({ unitId: 2, stage: "REMOVED", removedFromStage: "DONE" })],
        });

        it("clears a removed line through the dismiss endpoint, even without a board match", async () => {
            jest.mocked(dismissStationUnit).mockResolvedValue(removedTicket());
            renderCard(removedTicket(), undefined);
            expect(screen.queryByTestId("handoff-line-dismiss-1")).toBeNull();
            fireEvent.click(screen.getByTestId("handoff-line-dismiss-2"));
            await waitFor(() => expect(dismissStationUnit).toHaveBeenCalledWith(2));
        });

        it("shows an error when clearing fails", async () => {
            jest.mocked(dismissStationUnit).mockRejectedValue(new Error("nope"));
            renderCard(removedTicket(), boardOrder());
            fireEvent.click(screen.getByTestId("handoff-line-dismiss-2"));
            await screen.findByText(/Could not clear the line/);
        });
    });

    describe("split part conflict", () => {
        it("on 409 does not claim the board is refreshing", async () => {
            mockHandOverPart.mockRejectedValue(new DeliveryApiError("conflict", 409));
            renderCard(ticket("Delivery"), boardOrder({
                order_type: "Delivery",
                courier_assigned: true,
                partsTotal: 2,
                parts: [
                    { partId: 11, partIndex: 1, handedOver: false, courierName: "Ali" },
                    { partId: 12, partIndex: 2, handedOver: true },
                ],
            }));
            fireEvent.click(screen.getByRole("button", { name: /HAND OVER PART 1\/2/ }));
            fireEvent.click(await screen.findByRole("button", { name: "Confirm" }));
            await screen.findByText(/changed on another device/);
            expect(screen.queryByText(/refreshing/)).toBeNull();
        });
    });

    describe("double tap", () => {
        it("disables Picked up while the request is in flight", async () => {
            let resolve: () => void = () => {};
            mockUpdateOrderStatus.mockReturnValue(new Promise<void>(r => { resolve = r; }));
            renderCard(ticket("Pick Up"), boardOrder({ isPaid: true }));
            const btn = screen.getByRole("button", { name: "Picked up" }) as HTMLButtonElement;
            fireEvent.click(btn);
            await waitFor(() => expect(btn.disabled).toBe(true));
            fireEvent.click(btn);
            expect(mockUpdateOrderStatus).toHaveBeenCalledTimes(1);
            resolve();
            await waitFor(() => expect(onPickedUp).toHaveBeenCalled());
        });
    });
});
