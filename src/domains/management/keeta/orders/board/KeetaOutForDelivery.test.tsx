import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { IMessage, StompSubscription } from "@stomp/stompjs";

// Reaches OrderCard, whose order-edit popup imports PizzaLoader; lottie-web obtains a real 2D canvas
// context at import time, which jsdom does not provide.
jest.mock("lottie-react", () => ({
    __esModule: true,
    default: (): null => null,
}));

jest.mock("../../../../../shared/api/public");
jest.mock("../../../../../shared/api/socket");
jest.mock("../../../../../shared/api/keetaOrders");
jest.mock("../../../../auth/context/AuthProvider");

import { getHistory } from "../../../../../shared/api/public";
import { fetchKeetaOrder } from "../../../../../shared/api/keetaOrders";
import { connectSocket, socket } from "../../../../../shared/api/socket";
import { useAuth } from "../../../../auth/context/AuthProvider";
import type { Order } from "../../../../order/types";
import { KeetaOrderFeedContext } from "../KeetaOrderFeedContext";
import { makeKeetaOrderFeed, makeKeetaOrderState } from "../keetaOrderFixtures.testutil";
import { KeetaOutForDelivery } from "./KeetaOutForDelivery";

function makeOrder(overrides: Partial<Order> = {}): Order {
    return {
        id: "42",
        order_no: 101,
        tel: "",
        customer_name: "Test Customer",
        delivery_method: "Pick Up",
        payment_type: "Card",
        address: "",
        notes: "",
        items: [],
        amount_paid: 9.48,
        order_type: "Keeta",
        external_id: "756823555550101",
        phone_number: "",
        order_created: "2026-10-23T12:00:00",
        status: "Picked Up",
        isPaid: true,
        branch_id: "branch-1",
        estimation: 15,
        ...overrides,
    };
}

describe("KeetaOutForDelivery", () => {
    let deliver: (status: string) => Promise<void>;

    beforeEach(() => {
        // 13:00 in Bahrain, an hour after the order.
        jest.spyOn(Date, "now").mockReturnValue(Date.parse("2026-10-23T10:00:00Z"));
        jest.mocked(useAuth).mockReturnValue({ role: null } as ReturnType<typeof useAuth>);
        jest.mocked(fetchKeetaOrder).mockResolvedValue(makeKeetaOrderState());
        jest.mocked(connectSocket).mockImplementation((onConnect: () => void) => {
            onConnect();
            return () => undefined;
        });
        jest.mocked(socket.subscribe).mockImplementation(((_topic: string, onFrame: (frame: IMessage) => void): StompSubscription => {
            deliver = async status => act(async () => onFrame({ body: JSON.stringify({ orderId: 42, status }) } as unknown as IMessage));
            return { id: "status", unsubscribe: () => undefined };
        }) as typeof socket.subscribe);
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    const board = (onTheRoad: number[]) => (
        <MemoryRouter>
            <KeetaOrderFeedContext.Provider value={makeKeetaOrderFeed({
                newOrders: onTheRoad.map(orderId => makeKeetaOrderState({ orderId, state: "PICKED_UP" })),
            })}>
                <KeetaOutForDelivery branchId="branch-1" onDeleteClick={() => undefined} />
            </KeetaOrderFeedContext.Provider>
        </MemoryRouter>
    );

    it("shows an order once it is picked up and drops it once Keeta reports it delivered", async () => {
        jest.mocked(getHistory).mockResolvedValue({ orders: [], hasMore: false });
        const { rerender } = render(board([42]));
        await act(async () => undefined);
        expect(screen.queryByTestId("keeta-out-for-delivery")).toBeNull();

        jest.mocked(getHistory).mockResolvedValue({ orders: [makeOrder()], hasMore: false });
        await deliver("Picked Up");
        expect(screen.getByTestId("keeta-out-for-delivery")).toBeTruthy();
        expect(screen.getByTestId("keeta-order-status").textContent).toBe("Status: Out for delivery");

        rerender(board([]));
        expect(screen.queryByTestId("keeta-out-for-delivery")).toBeNull();
        expect(screen.queryByTestId("keeta-order-status")).toBeNull();
    });

    it("leaves out other channels, delivered orders and orders from an earlier day", async () => {
        jest.mocked(getHistory).mockResolvedValue({
            orders: [
                makeOrder({ order_type: "Pick Up" }),
                makeOrder({ status: "Delivered" }),
                makeOrder({ order_created: "2026-10-22T12:00:00" }),
            ],
            hasMore: false,
        });

        render(board([42]));
        await act(async () => undefined);

        expect(screen.queryByTestId("keeta-out-for-delivery")).toBeNull();
    });
});
