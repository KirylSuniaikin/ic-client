import { hydrateOrderItemsForEdit } from "../../../menu/utils/hydrateOrderItems";
import type { OrderVersion } from "../../../order/types";
import { diffOrderLines } from "../components/orderEdit/diffOrderLines";
import type { OrderLineChange } from "../components/orderEdit/diffOrderLines";
import { describeOrderLine } from "../components/orderEdit/orderLineDisplay";

/** A total as the versions list prints it; an order can be stored without one. */
export function formatVersionTotal(total: number | null): string {
    return total === null ? "—" : total.toFixed(2);
}

function changeText(verb: string, change: OrderLineChange): string {
    return `${verb} ${change.quantity}x ${describeOrderLine(change.item).title}`;
}

/**
 * What an edit did, in the words a manager would use: "Removed 1x Cola · 9.40 → 8.60". Lines are
 * compared the way the edit popup compares them, so a line whose options changed reads as the old
 * line removed and the new one added. Empty when the edit changed none of what a version stores.
 */
export function describeVersionChange(previous: OrderVersion, current: OrderVersion): string {
    const diff = diffOrderLines(hydrateOrderItemsForEdit(previous.items), hydrateOrderItemsForEdit(current.items));
    const parts = [
        ...diff.removed.map(change => changeText("Removed", change)),
        ...diff.added.map(change => changeText("Added", change)),
    ];
    if (previous.total !== current.total) {
        parts.push(`${formatVersionTotal(previous.total)} → ${formatVersionTotal(current.total)}`);
    }
    if (previous.payment_type !== current.payment_type && previous.payment_type && current.payment_type) {
        parts.push(`${previous.payment_type} → ${current.payment_type}`);
    }
    return parts.join(" · ");
}
