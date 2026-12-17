import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { render, screen } from "@testing-library/react";
import {
    INERT_KEETA_ORDER_FEED,
    KeetaOrderFeedContext,
    useKeetaOrderFeedContext,
} from "./KeetaOrderFeedContext";
import { makeKeetaOrderFeed, makeKeetaOrderState } from "./keetaOrderFixtures.testutil";
import type { KeetaOrderFeed } from "./types";

function Consumer(): JSX.Element {
    const feed = useKeetaOrderFeedContext();
    return (
        <div data-testid="consumer" data-enabled={String(feed.enabled)} data-new-orders={feed.newOrders.length}>
            {String(feed.isOpenApiOrder(42))}
        </div>
    );
}

describe("INERT_KEETA_ORDER_FEED", () => {
    it("knows nothing about the integration and holds no order", () => {
        expect(INERT_KEETA_ORDER_FEED.enabled).toBeNull();
        expect(INERT_KEETA_ORDER_FEED.newOrders).toEqual([]);
    });

    it("finds no state, and calls no order Keeta's, whatever the id", () => {
        expect(INERT_KEETA_ORDER_FEED.stateForOrder(42)).toBeUndefined();
        expect(INERT_KEETA_ORDER_FEED.stateForOrder("42")).toBeUndefined();
        expect(INERT_KEETA_ORDER_FEED.isOpenApiOrder(42)).toBe(false);
    });

    it("applies nothing and hands back an unsubscribe that does nothing", () => {
        const unsubscribe = INERT_KEETA_ORDER_FEED.onPush(jest.fn());

        expect(() => INERT_KEETA_ORDER_FEED.applyState(makeKeetaOrderState())).not.toThrow();
        expect(() => unsubscribe()).not.toThrow();
    });
});

describe("useKeetaOrderFeedContext", () => {
    let feed: KeetaOrderFeed;

    beforeEach(() => {
        feed = makeKeetaOrderFeed({ newOrders: [makeKeetaOrderState()] });
    });

    it("answers the inert feed when there is no provider", () => {
        render(<Consumer />);

        const consumer = screen.getByTestId("consumer");
        expect(consumer.getAttribute("data-enabled")).toBe("null");
        expect(consumer.getAttribute("data-new-orders")).toBe("0");
        expect(consumer.textContent).toBe("false");
    });

    it("hands a consumer the feed it was provided", () => {
        render(
            <KeetaOrderFeedContext.Provider value={feed}>
                <Consumer />
            </KeetaOrderFeedContext.Provider>
        );

        const consumer = screen.getByTestId("consumer");
        expect(consumer.getAttribute("data-enabled")).toBe("true");
        expect(consumer.getAttribute("data-new-orders")).toBe("1");
        expect(consumer.textContent).toBe("true");
    });

    it("answers the inert feed when the provided value is undefined", () => {
        render(
            <KeetaOrderFeedContext.Provider value={undefined}>
                <Consumer />
            </KeetaOrderFeedContext.Provider>
        );

        const consumer = screen.getByTestId("consumer");
        expect(consumer.getAttribute("data-enabled")).toBe("null");
        expect(consumer.textContent).toBe("false");
    });
});
