import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { renderHook, act, waitFor } from "@testing-library/react";
import type { StompSubscription, IMessage } from "@stomp/stompjs";

jest.mock("../../../../shared/api/socket");
// The manual mock in shared/api/__mocks__ keeps the real Error subclasses so instanceof checks work.
jest.mock("../../../../shared/api/stations");

import { connectSocket, socket } from "../../../../shared/api/socket";
import { fetchStationView, StationForbiddenError } from "../../../../shared/api/stations";
import { useStationView } from "./useStationView";
import type { UseStationViewResult } from "./useStationView";
import { makeOrder, makeUnit } from "../testFixtures";
import type { StationOrder, StationView } from "../types";

const mockConnectSocket = jest.mocked(connectSocket);
const mockSubscribe = jest.mocked(socket.subscribe);
const mockPublish = jest.mocked(socket.publish);
const mockFetchView = jest.mocked(fetchStationView);

type Handler = (frame: { body: string }) => void;

let handlers: Record<string, Handler>;
let onConnect: () => void;
let callLog: string[];
let unsubscribes: Array<() => void>;

function view(orders: StationOrder[], doughWidgetEnabled = true): StationView {
    return { branchId: "b1", generatedAt: "t", settings: { doughWidgetEnabled }, orders };
}

function sendStation(event: { type: "ORDER_CHANGED" | "ORDER_REMOVED"; orderId: number; revision: number; order: StationOrder | null; ackKey?: number }): void {
    handlers["/topic/b1/station-updates"]({
        body: JSON.stringify({ ackKey: event.ackKey ?? -event.revision, branchId: "b1", ...event }),
    });
}

beforeEach(() => {
    jest.clearAllMocks();
    handlers = {};
    callLog = [];
    unsubscribes = [];
    mockConnectSocket.mockImplementation((cb: () => void) => {
        onConnect = cb;
        cb();
        return jest.fn<void, []>();
    });
    // The frame handler only reads `body`, so the test frame is narrowed to that.
    mockSubscribe.mockImplementation((destination: string, cb: (frame: IMessage) => void): StompSubscription => {
        callLog.push(`subscribe:${destination}`);
        handlers[destination] = (frame) => cb(frame as unknown as IMessage); // hook only reads `body`
        const unsubscribe = jest.fn<void, []>();
        unsubscribes.push(unsubscribe);
        return { id: destination, unsubscribe };
    });
    mockFetchView.mockImplementation(async () => {
        callLog.push("fetch");
        return view([]);
    });
});

describe("useStationView — load and settings", () => {
    it("loads the view on mount and exposes the settings", async () => {
        mockFetchView.mockResolvedValue(view([makeOrder()], false));

        const { result } = renderHook(() => useStationView("b1", true));

        await waitFor(() => expect(result.current.orders).toHaveLength(1));
        expect(result.current.settings.doughWidgetEnabled).toBe(false);
        expect(result.current.loading).toBe(false);
    });

    it("does nothing while disabled", () => {
        renderHook(() => useStationView("b1", false));

        expect(mockConnectSocket).not.toHaveBeenCalled();
        expect(mockFetchView).not.toHaveBeenCalled();
    });

    it("reports an error when the load fails", async () => {
        mockFetchView.mockRejectedValue(new Error("boom"));

        const { result } = renderHook(() => useStationView("b1", true));

        await waitFor(() => expect(result.current.error).not.toBeNull());
        expect(result.current.loading).toBe(false);
    });
});

describe("useStationView — forbidden", () => {
    it("calls onForbidden once when the view load fails with a 403, and still sets the error", async () => {
        // The module is auto-mocked, so the hook's instanceof check sees this same mocked class.
        mockFetchView.mockRejectedValue(new StationForbiddenError("Load station view"));
        const onForbidden = jest.fn<void, []>();

        const { result } = renderHook(() => useStationView("b1", true, onForbidden));

        await waitFor(() => expect(result.current.error).not.toBeNull());
        expect(onForbidden).toHaveBeenCalledTimes(1);
    });

    it("does not call onForbidden for any other failure", async () => {
        mockFetchView.mockRejectedValue(new Error("boom"));
        const onForbidden = jest.fn<void, []>();

        const { result } = renderHook(() => useStationView("b1", true, onForbidden));

        await waitFor(() => expect(result.current.error).not.toBeNull());
        expect(onForbidden).not.toHaveBeenCalled();
    });
});

describe("useStationView — reconnect", () => {
    it("re-subscribes first and reloads second after a reconnect, never reloading on first connect", async () => {
        renderHook(() => useStationView("b1", true));
        await waitFor(() => expect(mockFetchView).toHaveBeenCalledTimes(1));
        callLog.length = 0;

        act(() => onConnect());

        await waitFor(() => expect(mockFetchView).toHaveBeenCalledTimes(2));
        const firstSubscribe = callLog.findIndex(c => c.startsWith("subscribe:"));
        const reload = callLog.indexOf("fetch");
        expect(firstSubscribe).toBeGreaterThanOrEqual(0);
        expect(firstSubscribe).toBeLessThan(reload);
    });

    it("unsubscribes the stale handles before subscribing again", async () => {
        renderHook(() => useStationView("b1", true));
        await waitFor(() => expect(mockFetchView).toHaveBeenCalled());
        const stale = [...unsubscribes];

        act(() => onConnect());

        stale.forEach(u => expect(u).toHaveBeenCalledTimes(1));
    });

    it("subscribes to the station topic and both order-lifecycle topics", async () => {
        renderHook(() => useStationView("b1", true));
        await waitFor(() => expect(mockFetchView).toHaveBeenCalled());

        expect(Object.keys(handlers).sort()).toEqual([
            "/topic/b1/order-cancelled",
            "/topic/b1/order-status-updated",
            "/topic/b1/station-updates",
        ]);
    });
});

describe("useStationView — frames", () => {
    it("applies a changed order and acks with the frame's ackKey", async () => {
        const { result } = renderHook(() => useStationView("b1", true));
        await waitFor(() => expect(result.current.loading).toBe(false));

        act(() => sendStation({ type: "ORDER_CHANGED", orderId: 100, revision: 3, order: makeOrder({ revision: 3 }) }));

        expect(result.current.orders).toHaveLength(1);
        expect(mockPublish).toHaveBeenCalledWith({ destination: "/app/orders/ack", body: JSON.stringify({ orderId: -3 }) });
    });

    it("ignores a stale frame with a lower revision", async () => {
        const { result } = renderHook(() => useStationView("b1", true));
        await waitFor(() => expect(result.current.loading).toBe(false));
        act(() => sendStation({ type: "ORDER_CHANGED", orderId: 100, revision: 5, order: makeOrder({ revision: 5, notes: "new" }) }));

        act(() => sendStation({ type: "ORDER_CHANGED", orderId: 100, revision: 4, order: makeOrder({ revision: 4, notes: "old" }) }));

        expect(result.current.orders[0].notes).toBe("new");
    });

    it("ignores a frame for an order after ORDER_REMOVED (tombstone)", async () => {
        const { result } = renderHook(() => useStationView("b1", true));
        await waitFor(() => expect(result.current.loading).toBe(false));
        act(() => sendStation({ type: "ORDER_CHANGED", orderId: 100, revision: 2, order: makeOrder({ revision: 2 }) }));

        act(() => sendStation({ type: "ORDER_REMOVED", orderId: 100, revision: 3, order: null }));
        act(() => sendStation({ type: "ORDER_CHANGED", orderId: 100, revision: 4, order: makeOrder({ revision: 4 }) }));

        expect(result.current.orders).toHaveLength(0);
    });

    it("clears tombstones on the next full reload", async () => {
        const { result } = renderHook(() => useStationView("b1", true));
        await waitFor(() => expect(result.current.loading).toBe(false));
        act(() => sendStation({ type: "ORDER_REMOVED", orderId: 100, revision: 3, order: null }));
        mockFetchView.mockResolvedValue(view([makeOrder({ revision: 9 })]));

        await act(async () => { await result.current.reload(); });
        act(() => sendStation({ type: "ORDER_CHANGED", orderId: 100, revision: 10, order: makeOrder({ revision: 10 }) }));

        expect(result.current.orders[0].revision).toBe(10);
    });

    it("does not let a retried older frame beat the removal revision after a reload", async () => {
        const { result } = renderHook(() => useStationView("b1", true));
        await waitFor(() => expect(result.current.loading).toBe(false));
        act(() => sendStation({ type: "ORDER_REMOVED", orderId: 100, revision: 8, order: null }));
        await act(async () => { await result.current.reload(); });

        act(() => sendStation({ type: "ORDER_CHANGED", orderId: 100, revision: 7, order: makeOrder({ revision: 7 }) }));

        expect(result.current.orders).toHaveLength(0);
    });

    it("keeps the newer in-memory order when a reload returns an older snapshot", async () => {
        const { result } = renderHook(() => useStationView("b1", true));
        await waitFor(() => expect(result.current.loading).toBe(false));
        act(() => sendStation({ type: "ORDER_CHANGED", orderId: 100, revision: 6, order: makeOrder({ revision: 6, notes: "fresh" }) }));
        mockFetchView.mockResolvedValue(view([makeOrder({ revision: 5, notes: "stale" })]));

        await act(async () => { await result.current.reload(); });

        expect(result.current.orders[0].notes).toBe("fresh");
    });

    it("drops orders the reload no longer returns", async () => {
        const { result } = renderHook(() => useStationView("b1", true));
        await waitFor(() => expect(result.current.loading).toBe(false));
        act(() => sendStation({ type: "ORDER_CHANGED", orderId: 100, revision: 2, order: makeOrder({ revision: 2 }) }));
        mockFetchView.mockResolvedValue(view([]));

        await act(async () => { await result.current.reload(); });

        expect(result.current.orders).toHaveLength(0);
    });

    it("survives an unreadable frame without acking it", async () => {
        const { result } = renderHook(() => useStationView("b1", true));
        await waitFor(() => expect(result.current.loading).toBe(false));

        act(() => handlers["/topic/b1/station-updates"]({ body: "{not json" }));

        expect(result.current.orders).toHaveLength(0);
        expect(mockPublish).not.toHaveBeenCalled();
    });
});

describe("useStationView — applyOrder (action results)", () => {
    it("applies an order with a higher revision and ignores one with a lower revision", async () => {
        const { result } = renderHook(() => useStationView("b1", true));
        await waitFor(() => expect(result.current.loading).toBe(false));

        act(() => result.current.applyOrder(makeOrder({ revision: 4, notes: "a" })));
        act(() => result.current.applyOrder(makeOrder({ revision: 3, notes: "b" })));

        expect(result.current.orders[0].notes).toBe("a");
    });
});

describe("useStationView — board lifecycle frames", () => {
    async function withOrder(): Promise<{ result: { current: UseStationViewResult } }> {
        const rendered = renderHook(() => useStationView("b1", true));
        await waitFor(() => expect(rendered.result.current.loading).toBe(false));
        act(() => sendStation({ type: "ORDER_CHANGED", orderId: 100, revision: 2, order: makeOrder({ revision: 2 }) }));
        return rendered;
    }

    it.each(["Picked Up", "Delivered", "Returned Undelivered"])(
        "drops the order when a status frame says %s",
        async status => {
            const { result } = await withOrder();

            act(() => handlers["/topic/b1/order-status-updated"]({ body: JSON.stringify({ orderId: "100", status }) }));

            expect(result.current.orders).toHaveLength(0);
        }
    );

    it("keeps the order on an Out for delivery frame until order-cancelled removes it (split parts)", async () => {
        const { result } = await withOrder();

        act(() => handlers["/topic/b1/order-status-updated"]({ body: JSON.stringify({ orderId: "100", status: "Out for delivery" }) }));
        expect(result.current.orders).toHaveLength(1);

        act(() => handlers["/topic/b1/order-cancelled"]({ body: JSON.stringify({ orderId: "100" }) }));
        expect(result.current.orders).toHaveLength(0);
    });

    it("keeps the dough widget off until a view has loaded", async () => {
        const { result } = renderHook(() => useStationView("b1", true));
        expect(result.current.settings.doughWidgetEnabled).toBe(false);
        await waitFor(() => expect(result.current.loading).toBe(false));
    });

    it("keeps the order on a live status frame", async () => {
        const { result } = await withOrder();

        act(() => handlers["/topic/b1/order-status-updated"]({ body: JSON.stringify({ orderId: "100", status: "Oven" }) }));

        expect(result.current.orders).toHaveLength(1);
    });

    it("drops the order on an order-cancelled frame, with an object or a bare id", async () => {
        const { result } = await withOrder();

        act(() => handlers["/topic/b1/order-cancelled"]({ body: JSON.stringify({ orderId: "100" }) }));
        expect(result.current.orders).toHaveLength(0);

        act(() => sendStation({ type: "ORDER_CHANGED", orderId: 100, revision: 3, order: makeOrder({ revision: 3 }) }));
        act(() => handlers["/topic/b1/order-cancelled"]({ body: "100" }));
        expect(result.current.orders).toHaveLength(0);
    });

    const cancelledWithRemovedLines = (revision: number): StationOrder =>
        makeOrder({ revision, status: "Cancelled", units: [makeUnit({ stage: "REMOVED", removedFromStage: "DOUGH" })] });

    it("keeps the crossed-out order when the station frame lands before the cancel frames", async () => {
        const { result } = await withOrder();

        act(() => sendStation({ type: "ORDER_CHANGED", orderId: 100, revision: 3, order: cancelledWithRemovedLines(3) }));
        act(() => handlers["/topic/b1/order-status-updated"]({ body: JSON.stringify({ orderId: "100", status: "Cancelled" }) }));
        act(() => handlers["/topic/b1/order-cancelled"]({ body: JSON.stringify({ orderId: "100" }) }));

        expect(result.current.orders).toHaveLength(1);
        expect(result.current.orders[0].units[0].stage).toBe("REMOVED");
    });

    it("shows the crossed-out order when the cancel frames land before the station frame", async () => {
        const { result } = await withOrder();

        act(() => handlers["/topic/b1/order-cancelled"]({ body: JSON.stringify({ orderId: "100" }) }));
        act(() => handlers["/topic/b1/order-status-updated"]({ body: JSON.stringify({ orderId: "100", status: "Cancelled" }) }));
        act(() => sendStation({ type: "ORDER_CHANGED", orderId: 100, revision: 3, order: cancelledWithRemovedLines(3) }));

        expect(result.current.orders).toHaveLength(1);
        expect(result.current.orders[0].units[0].stage).toBe("REMOVED");
    });

    it("does not ack board frames (useAdminOrders owns that ack)", async () => {
        await withOrder();
        mockPublish.mockClear();

        act(() => handlers["/topic/b1/order-cancelled"]({ body: JSON.stringify({ orderId: "100" }) }));

        expect(mockPublish).not.toHaveBeenCalled();
    });
});
