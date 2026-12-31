import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { renderHook, act } from "@testing-library/react";
import type { RenderHookResult } from "@testing-library/react";
import type { StompSubscription, StompHeaders, IMessage } from "@stomp/stompjs";
import type { AdminBaseInfo, Order } from "../../../order/types";
import type { UseAdminOrdersResult } from "./useAdminOrders";

// Factoryless jest.mock() — resolves to src/shared/api/__mocks__/socket.ts
jest.mock("../../../../shared/api/socket");
// Factoryless jest.mock() — resolves to src/shared/api/__mocks__/public.ts
jest.mock("../../../../shared/api/public");
// Factoryless jest.mock() — resolves to src/services/__mocks__/BluetoothPrinterService.ts
jest.mock("../../../../services/BluetoothPrinterService");

import { connectSocket, socket } from "../../../../shared/api/socket";
import { getBaseAdminInfo, getAllActiveOrders } from "../../../../shared/api/public";
import { useAdminOrders } from "./useAdminOrders";
import BluetoothPrinterService from "../../../../services/BluetoothPrinterService";
import { logger } from "../../../../shared/utils/logger";
import { THIS_TABLET_PRINTS_STORAGE_KEY } from "../../../../services/printing/thisTabletPrints";

const mockConnectSocket = jest.mocked(connectSocket);
const mockSubscribe = jest.mocked(socket.subscribe);
const mockGetBaseAdminInfo = jest.mocked(getBaseAdminInfo);
const mockGetAllActiveOrders = jest.mocked(getAllActiveOrders);
const mockPrintOrder = jest.mocked(BluetoothPrinterService.printOrder);

// Builds a minimal StompSubscription whose unsubscribe method can be spied on.
function makeSub(id: string): StompSubscription {
    return {
        id,
        // jest.fn<void, [StompHeaders?]> satisfies (headers?: StompHeaders) => void
        unsubscribe: jest.fn<void, [StompHeaders?]>(),
    };
}

describe("useAdminOrders — subscription lifecycle", () => {
    const stopSound = jest.fn<void, []>();
    let capturedSubs: StompSubscription[];

    beforeEach(() => {
        capturedSubs = [];

        // Simulate instant connection: call onConnect synchronously, return an unregister fn
        mockConnectSocket.mockImplementation((onConnect: () => void) => {
            onConnect();
            return jest.fn<void, []>();
        });

        mockSubscribe.mockImplementation(() => {
            const sub = makeSub(`sub-${capturedSubs.length}`);
            capturedSubs.push(sub);
            return sub;
        });

        // Return undefined so the .then(response => { if (!response) return }) branch exits early
        mockGetBaseAdminInfo.mockResolvedValue(undefined);
        mockGetAllActiveOrders.mockResolvedValue([]);
    });

    afterEach(() => {
        jest.clearAllMocks();
        capturedSubs = [];
    });

    it("registers exactly 10 STOMP subscriptions when branchId is provided", async () => {
        await act(async () => {
            renderHook(() => useAdminOrders("branch-1", stopSound));
        });

        expect(capturedSubs).toHaveLength(10);
    });

    it("unsubscribes all 10 subscription handles on unmount — no leak", async () => {
        let unmount!: () => void;

        await act(async () => {
            ({ unmount } = renderHook(() => useAdminOrders("branch-1", stopSound)));
        });

        unmount();

        capturedSubs.forEach(sub => {
            expect(sub.unsubscribe).toHaveBeenCalledTimes(1);
        });
    });

    it("makes no subscriptions when branchId is null", async () => {
        await act(async () => {
            renderHook(() => useAdminOrders(null, stopSound));
        });

        expect(capturedSubs).toHaveLength(0);
    });

    it("does not call connectSocket when branchId is null", async () => {
        await act(async () => {
            renderHook(() => useAdminOrders(null, stopSound));
        });

        expect(mockConnectSocket).not.toHaveBeenCalled();
    });
});

describe("useAdminOrders — enabled flag", () => {
    const stopSound = jest.fn<void, []>();
    let capturedSubs: StompSubscription[];

    beforeEach(() => {
        capturedSubs = [];

        mockConnectSocket.mockImplementation((onConnect: () => void) => {
            onConnect();
            return jest.fn<void, []>();
        });

        mockSubscribe.mockImplementation(() => {
            const sub = makeSub(`sub-${capturedSubs.length}`);
            capturedSubs.push(sub);
            return sub;
        });

        mockGetBaseAdminInfo.mockResolvedValue(undefined);
        mockGetAllActiveOrders.mockResolvedValue([]);
    });

    afterEach(() => {
        jest.clearAllMocks();
        capturedSubs = [];
    });

    it("registers 0 STOMP subscriptions when enabled is false", async () => {
        await act(async () => {
            renderHook(() => useAdminOrders("branch-1", stopSound, false));
        });

        expect(capturedSubs).toHaveLength(0);
        expect(mockConnectSocket).not.toHaveBeenCalled();
        expect(mockGetAllActiveOrders).not.toHaveBeenCalled();
        expect(mockGetBaseAdminInfo).not.toHaveBeenCalled();
    });

    it("loading is false immediately when enabled is false", async () => {
        let view!: RenderHookResult<UseAdminOrdersResult, unknown>;
        await act(async () => {
            view = renderHook(() => useAdminOrders("branch-1", stopSound, false));
        });

        expect(view.result.current.loading).toBe(false);
    });

    it("still registers 10 STOMP subscriptions and starts loading when enabled defaults to true", async () => {
        await act(async () => {
            renderHook(() => useAdminOrders("branch-1", stopSound));
        });

        expect(capturedSubs).toHaveLength(10);
    });
});

describe("useAdminOrders — resync on reconnect", () => {
    const stopSound = jest.fn<void, []>();

    beforeEach(() => {
        mockSubscribe.mockImplementation(() => makeSub("s"));
        mockGetBaseAdminInfo.mockResolvedValue(undefined);
        mockGetAllActiveOrders.mockResolvedValue([]);
    });

    afterEach(() => {
        jest.clearAllMocks();
    });

    it("does not re-fetch the order list on the first connect", async () => {
        // onConnect fires once (first connect) — the initial [branchId] effect already loaded
        mockConnectSocket.mockImplementation((onConnect: () => void) => {
            onConnect();
            return jest.fn<void, []>();
        });

        await act(async () => {
            renderHook(() => useAdminOrders("branch-1", stopSound));
        });

        expect(mockGetAllActiveOrders).toHaveBeenCalledTimes(1);
    });

    it("re-fetches the full order list on a reconnect", async () => {
        let onConnect!: () => void;
        mockConnectSocket.mockImplementation((cb: () => void) => {
            onConnect = cb;
            cb(); // first connect — skips resync
            return jest.fn<void, []>();
        });

        await act(async () => {
            renderHook(() => useAdminOrders("branch-1", stopSound));
        });

        await act(async () => {
            onConnect(); // simulate a reconnect — should re-hydrate the board
        });

        expect(mockGetAllActiveOrders).toHaveBeenCalledTimes(2);
    });
});

describe("useAdminOrders — forward-only status guard", () => {
    const stopSound = jest.fn<void, []>();
    const STATUS_TOPIC = "/topic/branch-1/order-status-updated";
    let handlers: Record<string, (msg: IMessage) => void>;

    // Minimal Order shape; only id/status are read by the status handler. Cast through
    // unknown — building a full Order is unnecessary for these transition assertions.
    const orderWith = (id: number, status: string): Order =>
        ({ id, status } as unknown as Order);

    const sendStatus = (id: number, status: string): void => {
        // Only .body is read by the handler; cast the partial frame to IMessage.
        handlers[STATUS_TOPIC]({ body: JSON.stringify({ orderId: id, status }) } as unknown as IMessage);
    };

    beforeEach(() => {
        handlers = {};
        mockConnectSocket.mockImplementation((onConnect: () => void) => {
            onConnect();
            return jest.fn<void, []>();
        });
        mockSubscribe.mockImplementation((destination: string, cb: (msg: IMessage) => void) => {
            handlers[destination] = cb;
            return makeSub(destination);
        });
        mockGetBaseAdminInfo.mockResolvedValue(undefined);
    });

    afterEach(() => {
        jest.clearAllMocks();
    });

    it("ignores a stale 'Oven' frame that arrives after 'Ready'", async () => {
        mockGetAllActiveOrders.mockResolvedValue([orderWith(7, "Ready")]);
        let view!: RenderHookResult<UseAdminOrdersResult, unknown>;
        await act(async () => {
            view = renderHook(() => useAdminOrders("branch-1", stopSound));
        });

        act(() => sendStatus(7, "Oven"));

        expect(view.result.current.orders[0].status).toBe("Ready");
    });

    it("applies a forward 'Ready' frame over 'Oven'", async () => {
        mockGetAllActiveOrders.mockResolvedValue([orderWith(7, "Oven")]);
        let view!: RenderHookResult<UseAdminOrdersResult, unknown>;
        await act(async () => {
            view = renderHook(() => useAdminOrders("branch-1", stopSound));
        });

        act(() => sendStatus(7, "Ready"));

        expect(view.result.current.orders[0].status).toBe("Ready");
    });

    async function boardWith(status: string): Promise<RenderHookResult<UseAdminOrdersResult, unknown>> {
        mockGetAllActiveOrders.mockResolvedValue([orderWith(7, status)]);
        let view!: RenderHookResult<UseAdminOrdersResult, unknown>;
        await act(async () => {
            view = renderHook(() => useAdminOrders("branch-1", stopSound));
        });
        return view;
    }

    /**
     * The delivery ladder EXTENDS the pickup one instead of branching away from it — a courier
     * collects the food ("Picked Up", CourierDeliveryService.markPickedUp) and the order only
     * THEN goes "Out for delivery". The two used to share rank 3 here, on the claim that they
     * were mutually-exclusive branches out of "Ready".
     */
    it("treats 'Out for delivery' as forward progress from 'Ready'", async () => {
        const view = await boardWith("Ready");

        act(() => sendStatus(7, "Out for delivery"));

        expect(view.result.current.orders[0].status).toBe("Out for delivery");
    });

    it("ignores a stale 'Ready' frame that arrives after 'Out for delivery'", async () => {
        const view = await boardWith("Out for delivery");

        act(() => sendStatus(7, "Ready"));

        expect(view.result.current.orders[0].status).toBe("Out for delivery");
    });

    it("takes a Keeta order off the board when Keeta reports it delivered without a pick-up", async () => {
        mockGetAllActiveOrders.mockResolvedValue([{ ...orderWith(7, "Ready"), order_type: "Keeta" }, orderWith(8, "Ready")]);
        let view!: RenderHookResult<UseAdminOrdersResult, unknown>;
        await act(async () => {
            view = renderHook(() => useAdminOrders("branch-1", stopSound));
        });

        act(() => sendStatus(7, "Delivered"));

        expect(view.result.current.orders.map(order => String(order.id))).toEqual(["8"]);
    });

    it("applies 'Delivered' over 'Out for delivery'", async () => {
        const view = await boardWith("Out for delivery");

        act(() => sendStatus(7, "Delivered"));

        expect(view.result.current.orders[0].status).toBe("Delivered");
    });

    /**
     * "Delivered" and "Returned Undelivered" are terminal SIBLINGS: different endings, neither
     * further along than the other. "Returned Undelivered" was unranked, so a late "Delivered"
     * frame overwrote a card that had already come back to the branch.
     */
    it("does not let a late 'Delivered' frame overwrite 'Returned Undelivered'", async () => {
        const view = await boardWith("Returned Undelivered");

        act(() => sendStatus(7, "Delivered"));

        expect(view.result.current.orders[0].status).toBe("Returned Undelivered");
    });

    it("does not let a late 'Returned Undelivered' frame overwrite 'Delivered'", async () => {
        const view = await boardWith("Delivered");

        act(() => sendStatus(7, "Returned Undelivered"));

        expect(view.result.current.orders[0].status).toBe("Delivered");
    });

    /** Unknown statuses fall through and are applied — the guard ranks, it does not whitelist. */
    it("applies an unranked status such as 'Cancelled'", async () => {
        const view = await boardWith("Ready");

        act(() => sendStatus(7, "Cancelled"));

        expect(view.result.current.orders[0].status).toBe("Cancelled");
    });
});

describe("useAdminOrders — order removal does not silence an unrelated alarm", () => {
    const CANCELLED_TOPIC = "/topic/branch-1/order-cancelled";
    let handlers: Record<string, (msg: IMessage) => void>;

    const orderWith = (id: number, status: string): Order =>
        ({ id, status } as unknown as Order);

    const sendCancelled = (id: number): void => {
        handlers[CANCELLED_TOPIC]({ body: JSON.stringify({ orderId: id }) } as unknown as IMessage);
    };

    beforeEach(() => {
        handlers = {};
        mockConnectSocket.mockImplementation((onConnect: () => void) => {
            onConnect();
            return jest.fn<void, []>();
        });
        mockSubscribe.mockImplementation((destination: string, cb: (msg: IMessage) => void) => {
            handlers[destination] = cb;
            return makeSub(destination);
        });
        mockGetBaseAdminInfo.mockResolvedValue(undefined);
    });

    afterEach(() => {
        jest.clearAllMocks();
    });

    it("removes the cancelled order from the board", async () => {
        // Deleting an order pushes here, which is why no tenth subscription was needed.
        mockGetAllActiveOrders.mockResolvedValue([orderWith(7, "Kitchen Phase")]);
        const stopSound = jest.fn<void, []>();
        let view!: RenderHookResult<UseAdminOrdersResult, unknown>;
        await act(async () => {
            view = renderHook(() => useAdminOrders("branch-1", stopSound));
        });

        act(() => sendCancelled(7));

        expect(view.result.current.orders).toHaveLength(0);
    });

    it("does not stop the alarm when a different order is removed", async () => {
        // The handler used to call stopSound unconditionally. Now that ordinary deletes push
        // here too, that would silence a live alarm for another order.
        mockGetAllActiveOrders.mockResolvedValue([orderWith(7, "Kitchen Phase"), orderWith(8, "Kitchen Phase")]);
        const stopSound = jest.fn<void, []>();
        await act(async () => {
            renderHook(() => useAdminOrders("branch-1", stopSound));
        });

        act(() => sendCancelled(8));

        expect(stopSound).not.toHaveBeenCalled();
    });
});

// Keeta used to be skipped here (Keeta's own app printed the ticket). That stopped, so Keeta
// orders now auto-print like every other channel.
describe("useAdminOrders — auto-print", () => {
    const stopSound = jest.fn<void, []>();
    const NEW_ORDER_TOPIC = "/topic/branch-1/orders";
    const ORDER_UPDATES_TOPIC = "/topic/branch-1/order-updates";
    let handlers: Record<string, (msg: IMessage) => void>;

    // Minimal Order shape; only id/order_type matter here.
    const orderWith = (id: number, orderType: string): Order =>
        ({ id, order_type: orderType } as unknown as Order);

    const sendFrame = (topic: string, order: Order): void => {
        handlers[topic]({ body: JSON.stringify(order) } as unknown as IMessage);
    };

    beforeEach(() => {
        handlers = {};
        mockConnectSocket.mockImplementation((onConnect: () => void) => {
            onConnect();
            return jest.fn<void, []>();
        });
        mockSubscribe.mockImplementation((destination: string, cb: (msg: IMessage) => void) => {
            handlers[destination] = cb;
            return makeSub(destination);
        });
        mockGetBaseAdminInfo.mockResolvedValue(undefined);
        mockGetAllActiveOrders.mockResolvedValue([]);
        // react-scripts' jest config sets resetMocks: true, which wipes the __mocks__
        // file's default mockResolvedValue before every test — restore it here.
        mockPrintOrder.mockResolvedValue(undefined);
    });

    afterEach(() => {
        jest.clearAllMocks();
    });

    it.each([
        [NEW_ORDER_TOPIC, "Keeta"],
        [NEW_ORDER_TOPIC, "Pick Up"],
        [ORDER_UPDATES_TOPIC, "Keeta"],
        [ORDER_UPDATES_TOPIC, "Pick Up"],
    ])("prints an order arriving on %s with order type %s", async (topic, orderType) => {
        await act(async () => {
            renderHook(() => useAdminOrders("branch-1", stopSound));
        });
        const order = orderWith(1, orderType);

        act(() => sendFrame(topic, order));

        expect(mockPrintOrder).toHaveBeenCalledTimes(1);
        expect(mockPrintOrder).toHaveBeenCalledWith(order);
    });

    it.each([NEW_ORDER_TOPIC, ORDER_UPDATES_TOPIC])(
        "neither prints nor raises the alarm for an order on %s when printAndAlert is false",
        async topic => {
            const { result } = renderHook(() => useAdminOrders("branch-1", stopSound, true, false));
            await act(async () => {});
            const order = orderWith(2, "Pick Up");

            act(() => sendFrame(topic, order));

            expect(mockPrintOrder).not.toHaveBeenCalled();
            expect(result.current.alertOrder).toBeNull();
        }
    );
});

// An Open-API Keeta order has its own panel and its own sound on every tab. When the accepted order reaches
// this board with the normal create frame, the board still adds and prints the card, but its old alert
// (the ExternalOrderAlert popup and a looping sound) would ring a second time for an order already handled.
describe("useAdminOrders — the board's alert for an order the Keeta feed knows", () => {
    const stopSound = jest.fn<void, []>();
    const NEW_ORDER_TOPIC = "/topic/branch-1/orders";
    const mockPublish = jest.mocked(socket.publish);
    let handlers: Record<string, (msg: IMessage) => void>;

    // Minimal Order shape; only id/order_type matter to the /orders handler.
    const orderWith = (id: number): Order => ({ id, order_type: "Keeta" } as unknown as Order);

    const sendOrder = (order: Order): void => {
        handlers[NEW_ORDER_TOPIC]({ body: JSON.stringify(order) } as unknown as IMessage);
    };

    beforeEach(() => {
        handlers = {};
        localStorage.clear();
        mockConnectSocket.mockImplementation((onConnect: () => void) => {
            onConnect();
            return jest.fn<void, []>();
        });
        mockSubscribe.mockImplementation((destination: string, cb: (msg: IMessage) => void) => {
            handlers[destination] = cb;
            return makeSub(destination);
        });
        mockGetBaseAdminInfo.mockResolvedValue(undefined);
        mockGetAllActiveOrders.mockResolvedValue([]);
        mockPrintOrder.mockResolvedValue(undefined);
    });

    afterEach(() => {
        localStorage.clear();
        jest.clearAllMocks();
    });

    async function renderBoard(
        isKeetaOpenApiOrder?: (orderId: string) => boolean
    ): Promise<RenderHookResult<UseAdminOrdersResult, unknown>> {
        let view!: RenderHookResult<UseAdminOrdersResult, unknown>;
        await act(async () => {
            view = renderHook(() => useAdminOrders("branch-1", stopSound, true, true, isKeetaOpenApiOrder));
        });
        return view;
    }

    it("adds the card, prints it and acks it, but raises no alert, for an order the predicate names", async () => {
        const isKeetaOrder = jest.fn((orderId: string) => orderId === "1");
        const view = await renderBoard(isKeetaOrder);
        const order = orderWith(1);

        act(() => sendOrder(order));

        expect(view.result.current.orders).toHaveLength(1);
        expect(mockPrintOrder).toHaveBeenCalledWith(order);
        expect(mockPublish).toHaveBeenCalledWith({ destination: "/app/orders/ack", body: JSON.stringify({ orderId: 1 }) });
        expect(view.result.current.alertOrder).toBeNull();
        expect(isKeetaOrder).toHaveBeenCalledWith("1");
    });

    it("raises the alert for an order the predicate does not name", async () => {
        const view = await renderBoard(orderId => orderId === "1");
        const order = orderWith(2);

        act(() => sendOrder(order));

        expect(view.result.current.orders).toHaveLength(1);
        expect(view.result.current.alertOrder).toEqual(order);
    });

    it("raises the alert for every order when no predicate is given, as it always did", async () => {
        const view = await renderBoard();
        const order = orderWith(1);

        act(() => sendOrder(order));

        expect(view.result.current.alertOrder).toEqual(order);
    });

    it("uses the predicate of the latest render, not the one it was first given", async () => {
        let isKeetaOrder = (_orderId: string): boolean => false;
        let view!: RenderHookResult<UseAdminOrdersResult, unknown>;
        await act(async () => {
            view = renderHook(() => useAdminOrders("branch-1", stopSound, true, true, isKeetaOrder));
        });
        isKeetaOrder = (orderId: string): boolean => orderId === "1";
        view.rerender();

        act(() => sendOrder(orderWith(1)));
        act(() => sendOrder(orderWith(2)));

        expect(view.result.current.alertOrder).toEqual(orderWith(2));
    });

    it("leaves the suppression list as it handled it, and raises no alert, for a suppressed order the predicate names", async () => {
        localStorage.setItem("suppressSoundIds", JSON.stringify(["1", "9"]));
        const view = await renderBoard(orderId => orderId === "1");

        act(() => sendOrder(orderWith(1)));

        expect(JSON.parse(localStorage.getItem("suppressSoundIds") ?? "[]")).toEqual(["9"]);
        expect(view.result.current.alertOrder).toBeNull();
        expect(view.result.current.orders).toHaveLength(1);
    });

    it("does not ask the predicate about an order that is already on the board", async () => {
        mockGetAllActiveOrders.mockResolvedValue([orderWith(1)]);
        const isKeetaOrder = jest.fn((_orderId: string) => false);
        const view = await renderBoard(isKeetaOrder);

        act(() => sendOrder(orderWith(1)));

        expect(isKeetaOrder).not.toHaveBeenCalled();
        expect(view.result.current.alertOrder).toBeNull();
    });
});

// K2: only a tablet with "this tablet prints" ON auto-prints. On web the default is ON, so the
// OFF case stores an explicit "false".
describe("useAdminOrders — auto-print follows 'this tablet prints'", () => {
    const stopSound = jest.fn<void, []>();
    const NEW_ORDER_TOPIC = "/topic/branch-1/orders";
    const ORDER_UPDATES_TOPIC = "/topic/branch-1/order-updates";
    let handlers: Record<string, (msg: IMessage) => void>;

    const order = { id: 1, order_type: "Pick Up" } as unknown as Order;

    beforeEach(() => {
        handlers = {};
        mockConnectSocket.mockImplementation((onConnect: () => void) => {
            onConnect();
            return jest.fn<void, []>();
        });
        mockSubscribe.mockImplementation((destination: string, cb: (msg: IMessage) => void) => {
            handlers[destination] = cb;
            return makeSub(destination);
        });
        mockGetBaseAdminInfo.mockResolvedValue(undefined);
        mockGetAllActiveOrders.mockResolvedValue([]);
        mockPrintOrder.mockResolvedValue(undefined);
    });

    afterEach(() => {
        window.localStorage.removeItem(THIS_TABLET_PRINTS_STORAGE_KEY);
        jest.clearAllMocks();
    });

    it.each([NEW_ORDER_TOPIC, ORDER_UPDATES_TOPIC])("does not print an order arriving on %s when the setting is OFF", async (topic) => {
        window.localStorage.setItem(THIS_TABLET_PRINTS_STORAGE_KEY, "false");
        await act(async () => {
            renderHook(() => useAdminOrders("branch-1", stopSound));
        });

        // Block body: the handler is async, and returning its promise makes act() go async un-awaited.
        act(() => {
            handlers[topic]({ body: JSON.stringify(order) } as unknown as IMessage);
        });

        expect(mockPrintOrder).not.toHaveBeenCalled();
    });

    it.each([NEW_ORDER_TOPIC, ORDER_UPDATES_TOPIC])("prints an order arriving on %s when the setting is ON", async (topic) => {
        window.localStorage.setItem(THIS_TABLET_PRINTS_STORAGE_KEY, "true");
        await act(async () => {
            renderHook(() => useAdminOrders("branch-1", stopSound));
        });

        act(() => {
            handlers[topic]({ body: JSON.stringify(order) } as unknown as IMessage);
        });

        expect(mockPrintOrder).toHaveBeenCalledTimes(1);
    });

    it.each([NEW_ORDER_TOPIC, ORDER_UPDATES_TOPIC])("prints an order arriving on %s when nothing is stored (default ON)", async (topic) => {
        await act(async () => {
            renderHook(() => useAdminOrders("branch-1", stopSound));
        });

        act(() => {
            handlers[topic]({ body: JSON.stringify(order) } as unknown as IMessage);
        });

        expect(mockPrintOrder).toHaveBeenCalledTimes(1);
    });
});

/**
 * The two delivery facts the kitchen could not previously learn on its own: that a rider is
 * standing at the pass, and that the order has a rider at all. Both ride the branch's existing
 * /delivery-alert channel — the same one that already carries NO_COURIER_AVAILABLE,
 * PICKUP_OVERDUE and GEOFENCE_WARNING — so the board has to pick its own two types out of a
 * shared union and ignore the rest.
 */
describe("useAdminOrders — delivery alerts", () => {
    const stopSound = jest.fn<void, []>();
    const DELIVERY_ALERT_TOPIC = "/topic/branch-1/delivery-alert";
    let handlers: Record<string, (msg: IMessage) => void>;

    // Minimal Order shape; only id/courier_at_kitchen are read by this handler.
    const deliveryOrder = (id: number): Order =>
        ({ id, order_type: "Delivery", courier_assigned: false, courier_at_kitchen: false } as unknown as Order);

    const sendAlert = (payload: unknown): void => {
        handlers[DELIVERY_ALERT_TOPIC]({ body: JSON.stringify(payload) } as unknown as IMessage);
    };

    async function boardWith(orders: Order[]): Promise<RenderHookResult<UseAdminOrdersResult, unknown>> {
        mockGetAllActiveOrders.mockResolvedValue(orders);
        let view!: RenderHookResult<UseAdminOrdersResult, unknown>;
        await act(async () => {
            view = renderHook(() => useAdminOrders("branch-1", stopSound));
        });
        return view;
    }

    beforeEach(() => {
        handlers = {};
        mockConnectSocket.mockImplementation((onConnect: () => void) => {
            onConnect();
            return jest.fn<void, []>();
        });
        mockSubscribe.mockImplementation((destination: string, cb: (msg: IMessage) => void) => {
            handlers[destination] = cb;
            return makeSub(destination);
        });
        mockGetBaseAdminInfo.mockResolvedValue(undefined);
    });

    afterEach(() => {
        jest.clearAllMocks();
    });

    // Guards the subscription itself: delete the socket.subscribe call in the hook and this is
    // the assertion that goes red first, before any of the behaviour below can even run.
    it("subscribes to the branch's delivery-alert topic", async () => {
        await boardWith([]);

        expect(mockSubscribe).toHaveBeenCalledWith(DELIVERY_ALERT_TOPIC, expect.any(Function));
    });

    it("flips courier_at_kitchen on the order the rider is waiting for", async () => {
        const view = await boardWith([deliveryOrder(7)]);

        act(() => sendAlert({ type: "COURIER_AT_KITCHEN", orderId: 7 }));

        expect(view.result.current.orders[0].courier_at_kitchen).toBe(true);
    });

    it("leaves every other card on the board alone", async () => {
        const view = await boardWith([deliveryOrder(7), deliveryOrder(8)]);

        act(() => sendAlert({ type: "COURIER_AT_KITCHEN", orderId: 7 }));

        expect(view.result.current.orders[1].courier_at_kitchen).toBe(false);
    });

    // The channel is shared with the dispatcher's own alerts; a board that reacted to all of them
    // would mark a card "courier here" the moment a rider was declared UNavailable for it.
    it("ignores the dispatcher's own alert types on the same channel", async () => {
        const view = await boardWith([deliveryOrder(7)]);

        act(() => sendAlert({ type: "NO_COURIER_AVAILABLE", orderId: 7 }));

        expect(view.result.current.orders[0].courier_at_kitchen).toBe(false);
        // NO_COURIER_AVAILABLE is the exact OPPOSITE of an assignment, so a filter widened to
        // COURIER_ASSIGNED must not start letting it through: that would enable hand-over on the
        // one order the engine has just said has nobody to hand to.
        expect(view.result.current.orders[0].courier_assigned).toBe(false);
    });

    /**
     * The OrderEvents ACK map is keyed by orderId ALONE, and this topic has no retry behind it —
     * an ack published from here would cancel a genuinely pending order push for the same order.
     */
    it("never acks — that map is keyed by orderId and belongs to another topic", async () => {
        await boardWith([deliveryOrder(7)]);

        act(() => sendAlert({ type: "COURIER_AT_KITCHEN", orderId: 7 }));

        expect(jest.mocked(socket.publish)).not.toHaveBeenCalled();
    });

    // The server only ever stamps courierAtKitchenAt and never clears it, so a duplicate or late
    // frame must be a no-op rather than something the board has to rank-guard.
    it("is idempotent under a repeated frame", async () => {
        const view = await boardWith([deliveryOrder(7)]);

        act(() => sendAlert({ type: "COURIER_AT_KITCHEN", orderId: 7 }));
        act(() => sendAlert({ type: "COURIER_AT_KITCHEN", orderId: 7 }));

        expect(view.result.current.orders[0].courier_at_kitchen).toBe(true);
    });

    /**
     * The bug the COURIER_ASSIGNED frame exists for: `courier_assigned` had no live push at all,
     * so a tablet open since before the assignment sat on a disabled hand-over button
     * indefinitely — the REST fetch that would have corrected it only runs on mount or on a
     * reconnect resync.
     */
    it("flips courier_assigned on the order that just gained a rider", async () => {
        const view = await boardWith([deliveryOrder(7)]);

        act(() => sendAlert({ type: "COURIER_ASSIGNED", orderId: 7 }));

        expect(view.result.current.orders[0].courier_assigned).toBe(true);
    });

    it("leaves every other card's courier_assigned alone", async () => {
        const view = await boardWith([deliveryOrder(7), deliveryOrder(8)]);

        act(() => sendAlert({ type: "COURIER_ASSIGNED", orderId: 7 }));

        expect(view.result.current.orders[1].courier_assigned).toBe(false);
    });

    /**
     * The two facts must never be conflated. `courier_assigned` gates the hand-over button (it
     * mirrors the condition the endpoint 409s on) and `courier_at_kitchen` is only the badge, so
     * an assignment must not enable the hand-over AND claim the rider is standing at the pass —
     * nor may an arrival enable a hand-over the server would refuse.
     */
    it("does not also claim the rider has arrived when one is merely assigned", async () => {
        const view = await boardWith([deliveryOrder(7)]);

        act(() => sendAlert({ type: "COURIER_ASSIGNED", orderId: 7 }));

        expect(view.result.current.orders[0].courier_at_kitchen).toBe(false);
    });

    it("does not treat an arrival as an assignment", async () => {
        const view = await boardWith([deliveryOrder(7)]);

        act(() => sendAlert({ type: "COURIER_AT_KITCHEN", orderId: 7 }));

        expect(view.result.current.orders[0].courier_assigned).toBe(false);
    });

    // Same reasoning as the arrival frame: the release that would set this back to false is
    // published to the courier's own topic, so nothing on this channel can contradict a repeat.
    it("is idempotent under a repeated assignment frame", async () => {
        const view = await boardWith([deliveryOrder(7)]);

        act(() => sendAlert({ type: "COURIER_ASSIGNED", orderId: 7 }));
        act(() => sendAlert({ type: "COURIER_ASSIGNED", orderId: 7 }));

        expect(view.result.current.orders[0].courier_assigned).toBe(true);
    });

    it("never acks an assignment frame either", async () => {
        await boardWith([deliveryOrder(7)]);

        act(() => sendAlert({ type: "COURIER_ASSIGNED", orderId: 7 }));

        expect(jest.mocked(socket.publish)).not.toHaveBeenCalled();
    });

    /**
     * Courier-capacity Phase 5 (task-spec.md §5.7/§11): the premature hand-over button fix. A
     * split order's part 1 getting a courier used to enable hand-over immediately, even though
     * part 2 still had nobody — the backend now says so explicitly via `allPartsAssigned`.
     */
    describe("allPartsAssigned (courier-capacity Phase 5)", () => {
        it("does NOT set courier_assigned when allPartsAssigned is false", async () => {
            const view = await boardWith([deliveryOrder(7)]);

            act(() => sendAlert({ type: "COURIER_ASSIGNED", orderId: 7, allPartsAssigned: false }));

            expect(view.result.current.orders[0].courier_assigned).toBe(false);
        });

        it("sets courier_assigned when allPartsAssigned is explicitly true", async () => {
            const view = await boardWith([deliveryOrder(7)]);

            act(() => sendAlert({ type: "COURIER_ASSIGNED", orderId: 7, allPartsAssigned: true }));

            expect(view.result.current.orders[0].courier_assigned).toBe(true);
        });

        // Legacy safety: an old backend build (or a single-part order, byte-identical to today)
        // never sends the field at all — treated as true, not as false.
        it("sets courier_assigned when allPartsAssigned is omitted entirely", async () => {
            const view = await boardWith([deliveryOrder(7)]);

            act(() => sendAlert({ type: "COURIER_ASSIGNED", orderId: 7 }));

            expect(view.result.current.orders[0].courier_assigned).toBe(true);
        });

        it("does not flip courier_at_kitchen when a part is still unassigned", async () => {
            const view = await boardWith([deliveryOrder(7)]);

            act(() => sendAlert({ type: "COURIER_ASSIGNED", orderId: 7, allPartsAssigned: false }));

            expect(view.result.current.orders[0].courier_at_kitchen).toBe(false);
        });

        it("does not clear an already-true courier_assigned when a later sibling frame arrives false", async () => {
            const view = await boardWith([deliveryOrder(7)]);

            act(() => sendAlert({ type: "COURIER_ASSIGNED", orderId: 7, allPartsAssigned: true }));
            act(() => sendAlert({ type: "COURIER_ASSIGNED", orderId: 7, allPartsAssigned: false }));

            expect(view.result.current.orders[0].courier_assigned).toBe(true);
        });
    });
});

/**
 * T7: a newly assigned rider's name is not in the COURIER_ASSIGNED frame, so a frame for an order
 * that is already split re-reads that one order's parts from REST.
 */
describe("useAdminOrders — split assignment refresh (T7)", () => {
    const stopSound = jest.fn<void, []>();
    const TOPIC = "/topic/branch-1/delivery-alert";
    let handlers: Record<string, (msg: IMessage) => void>;

    const splitOrder = (id: number, parts: Order["parts"], courierAssigned = false): Order =>
        ({ id, order_type: "Delivery", partsTotal: 2, parts, courier_assigned: courierAssigned, status: "Ready" } as unknown as Order);
    const plainOrder = (id: number): Order =>
        ({ id, order_type: "Delivery", partsTotal: 1, courier_assigned: false, status: "Ready" } as unknown as Order);

    const sendAssigned = (orderId: number): void => {
        handlers[TOPIC]({ body: JSON.stringify({ type: "COURIER_ASSIGNED", orderId }) } as unknown as IMessage);
    };

    async function boardWith(orders: Order[]): Promise<RenderHookResult<UseAdminOrdersResult, unknown>> {
        mockGetAllActiveOrders.mockResolvedValue(orders);
        let view!: RenderHookResult<UseAdminOrdersResult, unknown>;
        await act(async () => {
            view = renderHook(() => useAdminOrders("branch-1", stopSound));
        });
        return view;
    }

    beforeEach(() => {
        handlers = {};
        mockConnectSocket.mockImplementation((onConnect: () => void) => {
            onConnect();
            return jest.fn<void, []>();
        });
        mockSubscribe.mockImplementation((destination: string, cb: (msg: IMessage) => void) => {
            handlers[destination] = cb;
            return makeSub(destination);
        });
        mockGetBaseAdminInfo.mockResolvedValue(undefined);
    });

    afterEach(() => {
        jest.restoreAllMocks();
        jest.clearAllMocks();
    });

    it("refetches and patches only that order's parts and courier_assigned for a split order", async () => {
        const stale = [{ partId: 1, partIndex: 1, handedOver: false, courierName: "Ali" },
            { partId: 2, partIndex: 2, handedOver: false, courierName: null }];
        const view = await boardWith([splitOrder(7, stale), splitOrder(8, stale)]);
        const fresh = [{ partId: 1, partIndex: 1, handedOver: false, courierName: "Ali" },
            { partId: 2, partIndex: 2, handedOver: false, courierName: "Sara" }];
        mockGetAllActiveOrders.mockClear();
        mockGetAllActiveOrders.mockResolvedValue([
            { ...splitOrder(7, fresh, true), status: "Oven" } as unknown as Order,
            splitOrder(8, fresh, true),
        ]);

        await act(async () => { sendAssigned(7); });

        expect(mockGetAllActiveOrders).toHaveBeenCalledTimes(1);
        const [o7, o8] = view.result.current.orders;
        expect(o7.parts).toEqual(fresh);
        expect(o7.courier_assigned).toBe(true);
        // Only the two named fields move: the refetched status is not adopted.
        expect(o7.status).toBe("Ready");
        // The other order is untouched by the refresh.
        expect(o8.parts).toEqual(stale);
        expect(o8.courier_assigned).toBe(false);
    });

    it("does not refetch for a non-split order", async () => {
        await boardWith([plainOrder(7)]);
        mockGetAllActiveOrders.mockClear();

        await act(async () => { sendAssigned(7); });

        expect(mockGetAllActiveOrders).not.toHaveBeenCalled();
    });

    it("logs a failed refetch and leaves state unchanged", async () => {
        const parts = [{ partId: 1, partIndex: 1, handedOver: false, courierName: "Ali" },
            { partId: 2, partIndex: 2, handedOver: false, courierName: "Sara" }];
        const view = await boardWith([splitOrder(7, parts, false)]);
        const errorSpy = jest.spyOn(logger, "error").mockImplementation(() => undefined);
        mockGetAllActiveOrders.mockRejectedValue(new Error("network down"));

        await act(async () => { sendAssigned(7); });

        expect(errorSpy).toHaveBeenCalled();
        expect(view.result.current.orders[0].parts).toEqual(parts);
    });

    it("does nothing when the order is gone from the refetched board", async () => {
        const parts = [{ partId: 1, partIndex: 1, handedOver: false, courierName: "Ali" },
            { partId: 2, partIndex: 2, handedOver: false, courierName: "Sara" }];
        const view = await boardWith([splitOrder(7, parts, false)]);
        mockGetAllActiveOrders.mockResolvedValue([]);

        await act(async () => { sendAssigned(7); });

        expect(view.result.current.orders).toHaveLength(1);
        expect(view.result.current.orders[0].parts).toEqual(parts);
    });

    it("exposes refreshOrderParts for the card's 409 path", async () => {
        const stale = [{ partId: 1, partIndex: 1, handedOver: false, courierName: "Ali" },
            { partId: 2, partIndex: 2, handedOver: false, courierName: "Sara" }];
        const view = await boardWith([splitOrder(7, stale, true)]);
        const fresh = [{ partId: 1, partIndex: 1, handedOver: false, courierName: "Omar" },
            { partId: 2, partIndex: 2, handedOver: false, courierName: "Sara" }];
        mockGetAllActiveOrders.mockResolvedValue([splitOrder(7, fresh, true)]);

        await act(async () => { await view.result.current.refreshOrderParts("7"); });

        expect(view.result.current.orders[0].parts).toEqual(fresh);
    });
});

describe("useAdminOrders — printAndAlert flag", () => {
    const stopSound = jest.fn<void, []>();
    let handlers: Record<string, (msg: IMessage) => void>;

    // Only .body is read by the handlers; cast the partial frame to IMessage.
    const frame = (body: object): IMessage => ({ body: JSON.stringify(body) } as unknown as IMessage);

    beforeEach(() => {
        handlers = {};
        mockConnectSocket.mockImplementation((onConnect: () => void) => {
            onConnect();
            return jest.fn<void, []>();
        });
        mockSubscribe.mockImplementation((destination: string, cb: (msg: IMessage) => void) => {
            handlers[destination] = cb;
            return makeSub(destination);
        });
        mockGetBaseAdminInfo.mockResolvedValue(undefined);
        mockGetAllActiveOrders.mockResolvedValue([]);
        mockPrintOrder.mockResolvedValue(undefined);
    });

    afterEach(() => {
        jest.clearAllMocks();
    });

    it("prints and raises the alert for a new order by default", async () => {
        let view!: RenderHookResult<UseAdminOrdersResult, unknown>;
        await act(async () => {
            view = renderHook(() => useAdminOrders("branch-1", stopSound));
        });

        await act(async () => { await handlers["/topic/branch-1/orders"](frame({ id: 5 })); });

        expect(mockPrintOrder).toHaveBeenCalledTimes(1);
        expect(view.result.current.alertOrder).not.toBeNull();
    });

    it("still adds the order but neither prints nor alerts when printAndAlert is false", async () => {
        let view!: RenderHookResult<UseAdminOrdersResult, unknown>;
        await act(async () => {
            view = renderHook(() => useAdminOrders("branch-1", stopSound, true, false));
        });

        await act(async () => { await handlers["/topic/branch-1/orders"](frame({ id: 5 })); });

        expect(view.result.current.orders).toHaveLength(1);
        expect(mockPrintOrder).not.toHaveBeenCalled();
        expect(view.result.current.alertOrder).toBeNull();
    });

    it("neither prints nor raises the edited-order alert on an update when printAndAlert is false", async () => {
        let view!: RenderHookResult<UseAdminOrdersResult, unknown>;
        await act(async () => {
            view = renderHook(() => useAdminOrders("branch-1", stopSound, true, false));
        });

        await act(async () => { await handlers["/topic/branch-1/order-updates"](frame({ id: 5 })); });

        expect(mockPrintOrder).not.toHaveBeenCalled();
        expect(view.result.current.editedOrder).toBeNull();
    });

    it("publishes no ack when printAndAlert is false, but still acks by default", async () => {
        await act(async () => { renderHook(() => useAdminOrders("branch-1", stopSound, true, false)); });
        await act(async () => { await handlers["/topic/branch-1/orders"](frame({ id: 5 })); });
        await act(async () => { handlers["/topic/branch-1/order-status-updated"](frame({ orderId: 5, status: "Oven" })); });
        expect(jest.mocked(socket.publish)).not.toHaveBeenCalled();

        await act(async () => { renderHook(() => useAdminOrders("branch-1", stopSound)); });
        await act(async () => { await handlers["/topic/branch-1/orders"](frame({ id: 6 })); });
        expect(jest.mocked(socket.publish)).toHaveBeenCalledWith(expect.objectContaining({ destination: "/app/orders/ack" }));
    });
});

/**
 * The shift buttons (eventStage / cashStage) used to be set once on mount and then only by the
 * /admin-base-info topic. STOMP topics are not durable, so a tablet that was asleep or offline
 * when a shift was opened kept offering "Open shift" until someone reloaded it, and staff opened
 * the same shift twice. These pin every other way the stage is now re-read.
 */
describe("useAdminOrders — shift stage refresh", () => {
    const stopSound = jest.fn<void, []>();
    const BASE_INFO_TOPIC = "/topic/branch-1/admin-base-info";
    let handlers: Record<string, (msg: IMessage) => void>;
    let onConnect!: () => void;

    // The server reports the LAST step done; the hook turns it into the NEXT step to offer.
    const baseInfo = (checklistStage: string, cashStage: string): AdminBaseInfo =>
        ({ branchId: "branch-1", level: "IDLE", checklistStage, cashStage } as unknown as AdminBaseInfo);
    const SHIFT_CLOSED = baseInfo("CLOSE_SHIFT_EVENT", "CLOSE_SHIFT_CASH_CHECK");
    const SHIFT_OPEN = baseInfo("OPEN_SHIFT_EVENT", "OPEN_SHIFT_CASH_CHECK");

    const setVisibility = (state: "visible" | "hidden"): void => {
        Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
        document.dispatchEvent(new Event("visibilitychange"));
    };

    async function mountWith(info: AdminBaseInfo, enabled = true): Promise<RenderHookResult<UseAdminOrdersResult, unknown>> {
        mockGetBaseAdminInfo.mockResolvedValue(info);
        let view!: RenderHookResult<UseAdminOrdersResult, unknown>;
        await act(async () => {
            view = renderHook(() => useAdminOrders("branch-1", stopSound, enabled));
        });
        return view;
    }

    beforeEach(() => {
        handlers = {};
        mockConnectSocket.mockImplementation((cb: () => void) => {
            onConnect = cb;
            cb();
            return jest.fn<void, []>();
        });
        mockSubscribe.mockImplementation((destination: string, cb: (msg: IMessage) => void) => {
            handlers[destination] = cb;
            return makeSub(destination);
        });
        mockGetAllActiveOrders.mockResolvedValue([]);
    });

    afterEach(() => {
        setVisibility("visible");
        jest.clearAllMocks();
    });

    it("offers 'close shift' on mount when the server says the shift is open", async () => {
        const view = await mountWith(SHIFT_OPEN);

        expect(view.result.current.eventStage).toBe("CLOSE_SHIFT_EVENT");
        expect(view.result.current.cashStage).toBe("CLOSE_SHIFT_CASH_CHECK");
    });

    it("offers no step at all until the server has answered, and none when the read fails", async () => {
        const view = await mountWith(SHIFT_OPEN, false);
        expect(view.result.current.eventStage).toBeUndefined();
        expect(view.result.current.cashStage).toBeUndefined();

        mockGetBaseAdminInfo.mockRejectedValue(new Error("offline"));
        await act(async () => {
            await view.result.current.refreshBaseInfo();
        });
        expect(view.result.current.eventStage).toBeUndefined();
    });

    it("forgets the stage when the branch changes, until the new branch's is read", async () => {
        mockGetBaseAdminInfo.mockResolvedValue(SHIFT_OPEN);
        const view = renderHook(({ branch }) => useAdminOrders(branch, stopSound, false),
            { initialProps: { branch: "branch-1" } });
        await act(async () => {
            await view.result.current.refreshBaseInfo();
        });
        expect(view.result.current.eventStage).toBe("CLOSE_SHIFT_EVENT");

        view.rerender({ branch: "branch-2" });
        expect(view.result.current.eventStage).toBeUndefined();
        expect(view.result.current.cashStage).toBeUndefined();
    });

    it("re-reads the stage when refreshBaseInfo is called, with no socket frame", async () => {
        const view = await mountWith(SHIFT_CLOSED);
        expect(view.result.current.eventStage).toBe("OPEN_SHIFT_EVENT");
        mockGetBaseAdminInfo.mockResolvedValue(SHIFT_OPEN);

        await act(async () => {
            await view.result.current.refreshBaseInfo();
        });

        expect(view.result.current.eventStage).toBe("CLOSE_SHIFT_EVENT");
        expect(view.result.current.cashStage).toBe("CLOSE_SHIFT_CASH_CHECK");
    });

    it("re-reads the stage on a socket reconnect", async () => {
        const view = await mountWith(SHIFT_CLOSED);
        mockGetBaseAdminInfo.mockResolvedValue(SHIFT_OPEN);

        await act(async () => {
            onConnect();
        });

        expect(mockGetBaseAdminInfo).toHaveBeenCalledTimes(2);
        expect(view.result.current.eventStage).toBe("CLOSE_SHIFT_EVENT");
    });

    it("reads the stage once, not twice, on the first connect", async () => {
        await mountWith(SHIFT_CLOSED);

        expect(mockGetBaseAdminInfo).toHaveBeenCalledTimes(1);
    });

    it("re-reads the stage when the page becomes visible again", async () => {
        const view = await mountWith(SHIFT_CLOSED);
        mockGetBaseAdminInfo.mockResolvedValue(SHIFT_OPEN);

        await act(async () => {
            setVisibility("visible");
        });

        expect(mockGetBaseAdminInfo).toHaveBeenCalledTimes(2);
        expect(view.result.current.eventStage).toBe("CLOSE_SHIFT_EVENT");
    });

    it("does not read the stage when the page is hidden", async () => {
        await mountWith(SHIFT_CLOSED);

        await act(async () => {
            setVisibility("hidden");
        });

        expect(mockGetBaseAdminInfo).toHaveBeenCalledTimes(1);
    });

    it("stops listening for visibility changes after unmount", async () => {
        const view = await mountWith(SHIFT_CLOSED);
        view.unmount();

        await act(async () => {
            setVisibility("visible");
        });

        expect(mockGetBaseAdminInfo).toHaveBeenCalledTimes(1);
    });

    it("does not read the stage on visibility change while disabled", async () => {
        await mountWith(SHIFT_CLOSED, false);

        await act(async () => {
            setVisibility("visible");
        });

        expect(mockGetBaseAdminInfo).not.toHaveBeenCalled();
    });

    it("keeps the stage from a live frame over an older REST answer that lands after it", async () => {
        const view = await mountWith(SHIFT_CLOSED);
        let answer!: (info: AdminBaseInfo) => void;
        mockGetBaseAdminInfo.mockReturnValue(new Promise<AdminBaseInfo>(resolve => { answer = resolve; }));

        let pending!: Promise<void>;
        act(() => {
            pending = view.result.current.refreshBaseInfo();
        });
        act(() => {
            handlers[BASE_INFO_TOPIC]({ body: JSON.stringify(SHIFT_OPEN) } as unknown as IMessage);
        });
        await act(async () => {
            answer(SHIFT_CLOSED);
            await pending;
        });

        expect(view.result.current.eventStage).toBe("CLOSE_SHIFT_EVENT");
    });

    it("keeps the current stage when the read fails", async () => {
        const view = await mountWith(SHIFT_OPEN);
        mockGetBaseAdminInfo.mockResolvedValue(undefined);

        await act(async () => {
            await view.result.current.refreshBaseInfo();
        });

        expect(view.result.current.eventStage).toBe("CLOSE_SHIFT_EVENT");
    });
});
