// Mirrors the POS side of the Keeta Open API orders (KeetaOrderTOs) field for field: the staff list
// (GET /api/keeta/orders), the action answers, and the /topic/{branchId}/keeta-orders message.
// Timestamps are LocalDateTime strings in Bahrain time, no zone. Ids that exceed what JavaScript holds
// exactly (Keeta's 15 to 16 digit order id) are strings.

export const KEETA_ORDER_STATES = ["NEW", "ACCEPTED", "PICKED_UP", "DELIVERED", "REJECTED", "CANCELLED"] as const;
export type KeetaOrderState = (typeof KEETA_ORDER_STATES)[number];

export type KeetaOrderActionType = "CONFIRM" | "CANCEL" | "PREPARE";

export const KEETA_ORDER_PUSH_EVENTS = [
    "INGESTED",
    "ACCEPTED",
    "AUTO_ACCEPTED",
    "ACCEPT_FAILED",
    "REJECTED",
    "CANCELLED",
    "CANCELLED_BY_KEETA",
    "CANCEL_IGNORED",
    "CANCEL_FAILED",
    "PREPARE_FAILED",
    "RIDER",
    "RIDER_CANCELLED",
    "DELIVERED",
    "REFUND",
] as const;
export type KeetaOrderPushEvent = (typeof KEETA_ORDER_PUSH_EVENTS)[number];

export type KeetaOrderActionOutcome =
    | "DONE"
    | "ALREADY_DONE"
    | "IN_PROGRESS"
    | "RETRYING"
    | "KEETA_REJECTED"
    | "NOT_FOUND"
    | "INVALID_REQUEST"
    | "INVALID_STATE"
    | "DISABLED"
    | "NO_ACTIVE_TOKEN";

export interface KeetaOrderComboLineTO {
    name: string;
    size: string;
    quantity: number;
    description: string;
    note: string | null;
    noteTranslated: string | null;
    isThinDough: boolean;
    isGarlicCrust: boolean;
    unmapped: boolean;
}

export interface KeetaOrderLineTO extends KeetaOrderComboLineTO {
    comboItems: KeetaOrderComboLineTO[];
}

export interface KeetaLastActionTO {
    action: KeetaOrderActionType;
    status: "PENDING" | "IN_FLIGHT" | "SUCCEEDED" | "FAILED";
    outcome: KeetaOrderActionOutcome | null;
    keetaCode: number | null;
    keetaMessage: string | null;
    attempts: number;
    requestedBy: string | null;
    requestedAt: string;
    completedAt: string | null;
}

export interface KeetaLatestRefundTO {
    afterSaleOrderId: string;
    status: number;
    amount: string | null;
    currency: string | null;
    reason: string | null;
}

export interface KeetaOrderStateTO {
    /** Our `orders.id`; null once the order has been rejected or cancelled. */
    orderId: number | null;
    /** Keeta's order id: the key of an order in the feed, always present. */
    orderViewId: string;
    orderNo: number;
    seqNoStr: string | null;
    shopId: number;
    branchId: string | null;
    state: KeetaOrderState;
    keetaStatus: number | null;
    orderedAt: string | null;
    receivedAt: string;
    confirmDeadline: string | null;
    autoAcceptAt: string | null;
    acceptedAt: string | null;
    acceptedBy: string | null;
    acceptedAuto: boolean;
    riderStatus: number | null;
    riderName: string | null;
    riderStatusAt: string | null;
    unmappedLines: number;
    totalsMismatch: boolean;
    pendingAction: KeetaOrderActionType | null;
    lastAction: KeetaLastActionTO | null;
    latestRefund: KeetaLatestRefundTO | null;
    /** BHD as decimal text, at the order's own money scale ("9.480"); null when no amount is known. */
    total: string | null;
    /** What was ordered; non-null only while the order is NEW and still has its order row. */
    lines: KeetaOrderLineTO[] | null;
    /** Keeta's fee breakdown; null only from a backend older than the field. */
    fees: KeetaOrderFeesTO | null;
}

/**
 * Keeta's fee breakdown of one order. Each amount is BHD as decimal text at the order's money scale ("1.422"),
 * null when Keeta did not send it. Customer side from Keeta's `customerFee`, ours from its `merchantFee`.
 */
export interface KeetaOrderFeesTO {
    /** `customerFee.productPrice`: the products at the customer's price. */
    productPrice: string | null;
    /** `customerFee.discounts`. */
    discounts: string | null;
    /** `customerFee.payTotal`: everything the customer paid, delivery included. */
    customerPaid: string | null;
    /** `merchantFee.productPrice`: the products at our price. */
    merchantProductPrice: string | null;
    /** `merchantFee.brokerage`: Keeta's commission. */
    commission: string | null;
    /** `merchantFee.activityFee`: our share of promotions. */
    activityFee: string | null;
    /** `merchantFee.total`: what Keeta pays us for the order. */
    payout: string | null;
}

export interface KeetaOrderPushTO {
    event: KeetaOrderPushEvent;
    message: string | null;
    state: KeetaOrderStateTO;
}

/** 500000 is Keeta's "other" and needs a reason; the rest are its fixed reasons. */
export type KeetaCancelCode = 500000 | 500001 | 500002 | 500003;

/** Body of a reject or a cancel. */
export interface KeetaCancelRequest {
    cancelCode: KeetaCancelCode;
    /** Only for 500000, at most 255 characters. */
    reason?: string;
}

export interface KeetaOrderActionResultTO {
    outcome: KeetaOrderActionOutcome;
    /** Our `orders.id`, as the request named it. */
    orderId: number;
    action: KeetaOrderActionType;
    keetaCode: number | null;
    keetaMessage: string | null;
    /** The order after the attempt; null when the order is gone or was never Keeta's. */
    state: KeetaOrderStateTO | null;
}

export type KeetaOrderPushListener = (push: KeetaOrderPushTO) => void;

export interface KeetaOrderFeed {
    /** null until the first list answer; false when the list answered 409 (integration off). */
    enabled: boolean | null;
    /** Orders at NEW, oldest first (receivedAt, then orderViewId). */
    newOrders: KeetaOrderStateTO[];
    /** The live Open-API state of one of our orders.id values, compared as strings. */
    stateForOrder: (orderId: string | number) => KeetaOrderStateTO | undefined;
    isOpenApiOrder: (orderId: string | number) => boolean;
    /** Applies a state an action endpoint returned, with the same rules as a push; no listener is called. */
    applyState: (state: KeetaOrderStateTO) => void;
    /** Registers a push listener; returns its unsubscribe. */
    onPush: (listener: KeetaOrderPushListener) => () => void;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isOneOf<T extends string>(options: readonly T[], value: unknown): value is T {
    return typeof value === "string" && options.some(option => option === value);
}

/**
 * A shallow guard for a frame of the keeta-orders topic: the event is one we know, the message is text or
 * null, and the state is a record with Keeta's order id as text and a state we know. The rest of the state
 * is trusted to be what the backend's record says it is, so a frame that passes can be applied without
 * every field being re-checked.
 */
export function isKeetaOrderPush(value: unknown): value is KeetaOrderPushTO {
    if (!isRecord(value)) return false;
    const { event, message, state } = value;
    if (!isOneOf(KEETA_ORDER_PUSH_EVENTS, event)) return false;
    if (message !== null && typeof message !== "string") return false;
    return isRecord(state) && typeof state.orderViewId === "string" && isOneOf(KEETA_ORDER_STATES, state.state);
}
