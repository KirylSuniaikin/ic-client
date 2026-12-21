import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { renderHook, act } from "@testing-library/react";
import type { RenderHookResult } from "@testing-library/react";
import type { IMessage, StompHeaders, StompSubscription } from "@stomp/stompjs";
import type { Order } from "../../../../order/types";

// Factoryless jest.mock() — resolves to src/shared/api/__mocks__/socket.ts
jest.mock("../../../../../shared/api/socket");
// Factoryless jest.mock() — resolves to src/shared/api/__mocks__/public.ts
jest.mock("../../../../../shared/api/public");
// Factoryless jest.mock() — resolves to src/services/__mocks__/BluetoothPrinterService.ts
jest.mock("../../../../../services/BluetoothPrinterService");
// Factoryless jest.mock() — an automock of the API module; KeetaApiError comes from the types module
jest.mock("../../../../../shared/api/keetaOrders");

import { connectSocket, socket } from "../../../../../shared/api/socket";
import { getAllActiveOrders, getBaseAdminInfo } from "../../../../../shared/api/public";
import { fetchKeetaOrders } from "../../../../../shared/api/keetaOrders";
import BluetoothPrinterService from "../../../../../services/BluetoothPrinterService";
import { useAdminOrders } from "../../../orders/hooks/useAdminOrders";
import type { UseAdminOrdersResult } from "../../../orders/hooks/useAdminOrders";
import { logger } from "../../../../../shared/utils/logger";
import { KeetaApiError } from "../../types";
import { useKeetaOrderFeed } from "./useKeetaOrderFeed";
import { makeKeetaOrderPush, makeKeetaOrderState } from "../keetaOrderFixtures.testutil";
import type { KeetaOrderFeed } from "../types";

/**
 * The two halves of the dark launch, wired the way AdminHomePage wires them: the Keeta feed's `isOpenApiOrder`
 * is handed to the board's hook. Each half is tested alone elsewhere; what only a test of both can show is that
 * the board rings its old alert for an order the feed does not know (the scraper's Keeta orders, Jahez's, and
 * every order while the integration is off) and stays quiet for one the feed does.
 */

const mockConnectSocket = jest.mocked(connectSocket);
const mockSubscribe = jest.mocked(socket.subscribe);
const mockPublish = jest.mocked(socket.publish);
const mockGetBaseAdminInfo = jest.mocked(getBaseAdminInfo);
const mockGetAllActiveOrders = jest.mocked(getAllActiveOrders);
const mockPrintOrder = jest.mocked(BluetoothPrinterService.printOrder);
const mockFetchKeetaOrders = jest.mocked(fetchKeetaOrders);

const BOARD_TOPIC = "/topic/branch-1/orders";
const KEETA_TOPIC = "/topic/branch-1/keeta-orders";

interface Wired {
    feed: KeetaOrderFeed;
    board: UseAdminOrdersResult;
}

function makeSub(id: string): StompSubscription {
    return { id, unsubscribe: jest.fn<void, [StompHeaders?]>() };
}

// Minimal Order shape: the /orders handler reads only the id.
const boardOrder = (id: number): Order => ({ id, order_type: "Keeta" } as unknown as Order);

describe("the board's alert, with the Keeta feed wired to it", () => {
    const stopSound = jest.fn<void, []>();
    let handlers: Record<string, (msg: IMessage) => void>;

    beforeEach(() => {
        handlers = {};
        localStorage.clear();
        mockConnectSocket.mockImplementation((onConnect: () => void) => {
            onConnect();
            return jest.fn<void, []>();
        });
        mockSubscribe.mockImplementation((destination: string, callback: (msg: IMessage) => void) => {
            handlers[destination] = callback;
            return makeSub(destination);
        });
        mockGetBaseAdminInfo.mockResolvedValue(undefined);
        mockGetAllActiveOrders.mockResolvedValue([]);
        mockPrintOrder.mockResolvedValue(undefined);
        mockFetchKeetaOrders.mockResolvedValue([]);
        // The board logs every print it makes.
        jest.spyOn(logger, "debug").mockImplementation(() => undefined);
    });

    async function renderWired(): Promise<RenderHookResult<Wired, unknown>> {
        let view!: RenderHookResult<Wired, unknown>;
        await act(async () => {
            view = renderHook((): Wired => {
                const feed = useKeetaOrderFeed("branch-1");
                const board = useAdminOrders("branch-1", stopSound, true, true, feed.isOpenApiOrder);
                return { feed, board };
            });
        });
        return view;
    }

    function deliver(topic: string, body: unknown): void {
        act(() => {
            // Both hooks read `body` and nothing else of an IMessage.
            handlers[topic]({ body: JSON.stringify(body) } as unknown as IMessage);
        });
    }

    describe("while the integration is switched off (the list answers 409)", () => {
        beforeEach(() => {
            mockFetchKeetaOrders.mockRejectedValue(new KeetaApiError("The Keeta integration is switched off", 409));
        });

        it("reads the feed as off", async () => {
            const view = await renderWired();

            expect(view.result.current.feed.enabled).toBe(false);
            expect(view.result.current.feed.newOrders).toEqual([]);
        });

        it("still raises the old alert for a scraper Keeta order, as it did before this slice", async () => {
            const view = await renderWired();
            const order = boardOrder(7);

            deliver(BOARD_TOPIC, order);

            expect(view.result.current.board.alertOrder).toEqual(order);
            expect(view.result.current.board.orders).toHaveLength(1);
            expect(mockPrintOrder).toHaveBeenCalledWith(order);
        });
    });

    describe("while the integration is on", () => {
        it("adds, prints and acks an accepted Open-API order, and raises no alert, when the list had it", async () => {
            mockFetchKeetaOrders.mockResolvedValue([makeKeetaOrderState({ orderId: 42 })]);
            const view = await renderWired();
            const order = boardOrder(42);

            deliver(BOARD_TOPIC, order);

            expect(view.result.current.board.orders).toEqual([order]);
            expect(mockPrintOrder).toHaveBeenCalledWith(order);
            expect(mockPublish).toHaveBeenCalledWith({ destination: "/app/orders/ack", body: JSON.stringify({ orderId: 42 }) });
            expect(view.result.current.board.alertOrder).toBeNull();
        });

        it("raises no alert either when the feed learned of the order from its own topic", async () => {
            const view = await renderWired();
            deliver(KEETA_TOPIC, makeKeetaOrderPush({ event: "INGESTED", state: makeKeetaOrderState({ orderId: 42 }) }));

            deliver(BOARD_TOPIC, boardOrder(42));

            expect(view.result.current.board.orders).toHaveLength(1);
            expect(view.result.current.board.alertOrder).toBeNull();
        });

        it("keeps the alert for an order the feed does not know, such as a scraper's Keeta order", async () => {
            mockFetchKeetaOrders.mockResolvedValue([makeKeetaOrderState({ orderId: 42 })]);
            const view = await renderWired();
            const scraperOrder = boardOrder(43);

            deliver(BOARD_TOPIC, scraperOrder);

            expect(view.result.current.board.alertOrder).toEqual(scraperOrder);
        });
    });
});
