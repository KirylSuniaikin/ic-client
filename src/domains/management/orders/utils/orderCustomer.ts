import type { Order } from "../../../order/types";
import { NO_CUSTOMER_PHONE } from "../../../order/types";

/** The Talabat import writes the type in lower case ("talabat"); a hand-typed order says "Talabat". */
export function isTalabatOrder(order: Order): boolean {
    return String(order.order_type).toLowerCase() === "talabat";
}

function hasLinkedPhone(order: Order): boolean {
    return Boolean(order.phone_number) && order.phone_number !== NO_CUSTOMER_PHONE;
}

/**
 * Who the order is for, as staff read it, or null when there is nobody to name. Keeta gives no real
 * customer phone (masked or absent), so a Keeta order shows the name alone, and nothing when Keeta gave
 * no name. Jahez shows nothing, and a Talabat order only once the rider photo has linked a customer.
 */
export function customerInfoText(order: Order): string | null {
    if (order.order_type === "Keeta") {
        return order.customer_name?.trim() ? order.customer_name : null;
    }
    if (order.order_type === "Jahez" || (isTalabatOrder(order) && !hasLinkedPhone(order))) {
        return null;
    }
    return `${order.customer_name || "Rabotyaga"} (${order.phone_number})`;
}
