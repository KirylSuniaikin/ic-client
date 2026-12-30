import type { Order } from "../../../order/types";
import { NO_CUSTOMER_PHONE } from "../../../order/types";

/** The Talabat import writes the type in lower case ("talabat"); a hand-typed order says "Talabat". */
export function isTalabatOrder(order: Order): boolean {
    return String(order.order_type).toLowerCase() === "talabat";
}

function hasLinkedPhone(order: Order): boolean {
    return Boolean(order.phone_number) && order.phone_number !== NO_CUSTOMER_PHONE;
}

/** Keeta's own API masks the number with stars; the scraper then adds the real one when it can. */
function hasRealPhone(order: Order): boolean {
    return hasLinkedPhone(order) && !String(order.phone_number).includes("*");
}

/**
 * Who the order is for, as staff read it, or null when there is nobody to name. A Keeta order shows the
 * phone only when a real one is stored (not masked, not absent), otherwise the name alone, and nothing
 * when Keeta gave no name either. Jahez shows nothing, and a Talabat order only once the rider photo has
 * linked a customer.
 */
export function customerInfoText(order: Order): string | null {
    if (order.order_type === "Keeta") {
        const name = order.customer_name?.trim() || null;
        if (!hasRealPhone(order)) {
            return name;
        }
        return name ? `${name} (${order.phone_number})` : String(order.phone_number);
    }
    if (order.order_type === "Jahez" || (isTalabatOrder(order) && !hasLinkedPhone(order))) {
        return null;
    }
    return `${order.customer_name || "Rabotyaga"} (${order.phone_number})`;
}
