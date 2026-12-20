import { formatExternalId } from "../../../orders/components/OrderCard";

/**
 * The number staff say aloud for a Keeta order: "#" and the last four characters of Keeta's order id, leading
 * zeros kept (D5, D5a). The one place the intake reaches into OrderCard for it, so the card, the sheet and the
 * notice cannot disagree.
 */
export function keetaNumber(orderViewId: string): string {
    return `#${formatExternalId(orderViewId)}`;
}
