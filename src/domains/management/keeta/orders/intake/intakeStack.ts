import type { KeetaOrderStateTO } from "../types";

/**
 * Oldest arrival first, the order the feed lists New orders in: by when the POS received the order, then by
 * Keeta's order id (all digits, so a shorter id is the smaller one before the characters are compared).
 * Repeated here, not read off the feed's array, because the sound has to name the newest order by this rule
 * whatever order the list reaches the panel in.
 */
export function compareByArrival(a: KeetaOrderStateTO, b: KeetaOrderStateTO): number {
    if (a.receivedAt !== b.receivedAt) return a.receivedAt < b.receivedAt ? -1 : 1;
    if (a.orderViewId.length !== b.orderViewId.length) return a.orderViewId.length - b.orderViewId.length;
    if (a.orderViewId === b.orderViewId) return 0;
    return a.orderViewId < b.orderViewId ? -1 : 1;
}

export function oldestFirst(orders: readonly KeetaOrderStateTO[]): KeetaOrderStateTO[] {
    return [...orders].sort(compareByArrival);
}

/** The New order that arrived last, or null for an empty stack: the order whose arrival the sound announces. */
export function newestOf(orders: readonly KeetaOrderStateTO[]): KeetaOrderStateTO | null {
    return orders.reduce<KeetaOrderStateTO | null>(
        (newest, order) => (newest === null || compareByArrival(order, newest) > 0 ? order : newest),
        null
    );
}
