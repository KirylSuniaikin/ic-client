import { jest, describe, it, expect } from "@jest/globals";
import { act, renderHook } from "@testing-library/react";

// Reaches OrderCard, whose order-edit popup imports PizzaLoader; lottie-web obtains a real 2D canvas
// context at import time, which jsdom does not provide.
jest.mock("lottie-react", () => ({
    __esModule: true,
    default: (): null => null,
}));

// Factoryless jest.mock(): an automock of the API module. These tests are about the calls the hook must not make,
// which the panel's disabled buttons keep from ever being asked for.
jest.mock("../../../../../shared/api/keetaOrders");

import { acceptKeetaOrder, rejectKeetaOrder } from "../../../../../shared/api/keetaOrders";
import { makeKeetaOrderFeed, makeKeetaOrderState } from "../keetaOrderFixtures.testutil";
import { useKeetaIntake } from "./useKeetaIntake";

const mockAccept = jest.mocked(acceptKeetaOrder);
const mockReject = jest.mocked(rejectKeetaOrder);

// A New state whose row is gone: its endpoints take our order id, so there is nothing to call.
const WITHOUT_ORDER_ID = makeKeetaOrderState({ orderId: null });
const WITH_ORDER_ID = makeKeetaOrderState({ orderId: 42 });

describe("useKeetaIntake: an order without an order id", () => {
    it("opens no reject sheet for it", () => {
        const feed = makeKeetaOrderFeed({ newOrders: [WITHOUT_ORDER_ID] });
        const { result } = renderHook(() => useKeetaIntake(feed.newOrders, feed.applyState, feed.onPush));

        act(() => result.current.openReject(WITHOUT_ORDER_ID));

        expect(result.current.sheet).toBeNull();
    });

    it("asks Keeta nothing when told to accept it, and is not left busy", async () => {
        const feed = makeKeetaOrderFeed({ newOrders: [WITHOUT_ORDER_ID] });
        const { result } = renderHook(() => useKeetaIntake(feed.newOrders, feed.applyState, feed.onPush));

        await act(async () => {
            await result.current.accept(WITHOUT_ORDER_ID);
        });

        expect(mockAccept).not.toHaveBeenCalled();
        expect(result.current.busy.size).toBe(0);
        expect(result.current.failures.size).toBe(0);
        expect(feed.applyState).not.toHaveBeenCalled();
    });
});

describe("useKeetaIntake: without a reject sheet", () => {
    it("starts with none", () => {
        const feed = makeKeetaOrderFeed({ newOrders: [WITH_ORDER_ID] });

        const { result } = renderHook(() => useKeetaIntake(feed.newOrders, feed.applyState, feed.onPush));

        expect(result.current.sheet).toBeNull();
    });

    it("stays without one when asked to close", () => {
        const feed = makeKeetaOrderFeed({ newOrders: [WITH_ORDER_ID] });
        const { result } = renderHook(() => useKeetaIntake(feed.newOrders, feed.applyState, feed.onPush));

        act(() => result.current.closeReject());

        expect(result.current.sheet).toBeNull();
    });

    it("asks Keeta nothing when asked to confirm a reject", async () => {
        const feed = makeKeetaOrderFeed({ newOrders: [WITH_ORDER_ID] });
        const { result } = renderHook(() => useKeetaIntake(feed.newOrders, feed.applyState, feed.onPush));

        await act(async () => {
            await result.current.confirmReject({ cancelCode: 500001 });
        });

        expect(mockReject).not.toHaveBeenCalled();
        expect(feed.applyState).not.toHaveBeenCalled();
    });

    it("asks Keeta nothing when asked to confirm after the sheet was closed", async () => {
        const feed = makeKeetaOrderFeed({ newOrders: [WITH_ORDER_ID] });
        const { result } = renderHook(() => useKeetaIntake(feed.newOrders, feed.applyState, feed.onPush));
        act(() => result.current.openReject(WITH_ORDER_ID));
        expect(result.current.sheet).toEqual({ orderViewId: WITH_ORDER_ID.orderViewId, orderId: 42, open: true, error: null });
        act(() => result.current.closeReject());

        await act(async () => {
            await result.current.confirmReject({ cancelCode: 500001 });
        });

        expect(result.current.sheet?.open).toBe(false);
        expect(mockReject).not.toHaveBeenCalled();
    });
});
