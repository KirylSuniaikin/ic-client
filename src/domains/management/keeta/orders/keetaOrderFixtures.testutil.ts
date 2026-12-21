import { jest } from "@jest/globals";
import { BRANCH_SEEF_ID } from "../keetaFixtures.testutil";
import type {
    KeetaOrderActionResultTO,
    KeetaOrderFeed,
    KeetaOrderLineTO,
    KeetaOrderPushListener,
    KeetaOrderPushTO,
    KeetaOrderStateTO,
} from "./types";

/**
 * Builders for the POS Keeta order tests. Named `.testutil.ts` so CRA's testMatch does not collect it as
 * an (empty) suite. Each builder returns a complete, valid object; a test overrides only the field it is
 * about. They stand for the backend's fixture 01 (a thin garlic Pepperoni and two Ranch cups), at New.
 *
 * `makeKeetaOrderFeed` makes `jest.fn`s, which CRA's `resetMocks` clears before every test: call it inside
 * a test or a `beforeEach`, never at module level.
 */

export const KEETA_ORDER_VIEW_ID = "756823555550101";

export function makeKeetaOrderLine(overrides: Partial<KeetaOrderLineTO> = {}): KeetaOrderLineTO {
    return {
        name: "Pepperoni",
        size: "M",
        quantity: 2,
        description: "+(Mushroom x2, Hot Honey Topping) -(Onion)",
        note: "من فضلك قطعها شرائح صغيرة",
        noteTranslated: null,
        isThinDough: true,
        isGarlicCrust: true,
        unmapped: false,
        comboItems: [],
        ...overrides,
    };
}

export function makeKeetaOrderState(overrides: Partial<KeetaOrderStateTO> = {}): KeetaOrderStateTO {
    return {
        orderId: 42,
        orderViewId: KEETA_ORDER_VIEW_ID,
        orderNo: 101,
        seqNoStr: "29330101",
        shopId: 466663,
        branchId: BRANCH_SEEF_ID,
        state: "NEW",
        keetaStatus: 10,
        orderedAt: "2026-10-23T12:00:00",
        receivedAt: "2026-10-23T12:00:06",
        confirmDeadline: "2026-10-23T12:05:00",
        autoAcceptAt: "2026-10-23T12:04:00",
        acceptedAt: null,
        acceptedBy: null,
        acceptedAuto: false,
        riderStatus: null,
        riderName: null,
        riderStatusAt: null,
        unmappedLines: 0,
        totalsMismatch: false,
        pendingAction: null,
        lastAction: null,
        latestRefund: null,
        fees: null,
        total: "9.480",
        lines: [
            makeKeetaOrderLine(),
            makeKeetaOrderLine({
                name: "Ranch Sauce Cup",
                size: "",
                description: "",
                note: null,
                isThinDough: false,
                isGarlicCrust: false,
            }),
        ],
        ...overrides,
    };
}

export function makeKeetaOrderPush(overrides: Partial<KeetaOrderPushTO> = {}): KeetaOrderPushTO {
    return {
        event: "INGESTED",
        message: "New Keeta order #101",
        state: makeKeetaOrderState(),
        ...overrides,
    };
}

export function makeKeetaActionResult(overrides: Partial<KeetaOrderActionResultTO> = {}): KeetaOrderActionResultTO {
    return {
        outcome: "DONE",
        orderId: 42,
        action: "CONFIRM",
        keetaCode: 0,
        keetaMessage: null,
        state: makeKeetaOrderState({ state: "ACCEPTED", lines: null, acceptedAt: "2026-10-23T12:01:00", acceptedBy: "sara" }),
        ...overrides,
    };
}

/** What a component gets from `useKeetaOrderFeedContext()` when the integration is on and nothing is New. */
export function makeKeetaOrderFeed(overrides: Partial<KeetaOrderFeed> = {}): KeetaOrderFeed {
    const newOrders = overrides.newOrders ?? [];
    const isHeld = (orderId: string | number): boolean => newOrders.some(state => String(state.orderId) === String(orderId));
    return {
        enabled: true,
        newOrders,
        stateForOrder: jest.fn((orderId: string | number) =>
            newOrders.find(state => String(state.orderId) === String(orderId))),
        isOpenApiOrder: jest.fn((orderId: string | number) => isHeld(orderId)),
        applyState: jest.fn<void, [KeetaOrderStateTO]>(),
        onPush: jest.fn((_listener: KeetaOrderPushListener) => (): void => undefined),
        ...overrides,
    };
}

/**
 * An `onPush` a test can deliver pushes through: `emit` calls every listener registered and not yet
 * unsubscribed, in registration order, as the feed does. Wrap `emit` in `act` when a component listens.
 */
export function makeKeetaPushEmitter(): { onPush: KeetaOrderFeed["onPush"]; emit: (push: KeetaOrderPushTO) => void } {
    const listeners: KeetaOrderPushListener[] = [];
    return {
        onPush: listener => {
            listeners.push(listener);
            return (): void => {
                const index = listeners.indexOf(listener);
                if (index >= 0) listeners.splice(index, 1);
            };
        },
        emit: push => {
            // A snapshot to walk, and a check before each call, so that a listener unsubscribed by an earlier one
            // during this push is not called, which is what the feed does.
            [...listeners].forEach(listener => {
                if (listeners.includes(listener)) listener(push);
            });
        },
    };
}
