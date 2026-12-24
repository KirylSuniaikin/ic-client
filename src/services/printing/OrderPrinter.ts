import type { Order } from "../../domains/order/types";
import { logger } from "../../shared/utils/logger";
import BluetoothPrinterService from "../BluetoothPrinterService";
import { getThisTabletPrints } from "./thisTabletPrints";

export interface OrderPrinter {
    printOrder(order: Order): Promise<boolean>;
}

export const bluetoothOrderPrinter: OrderPrinter = {
    printOrder: (order: Order): Promise<boolean> => BluetoothPrinterService.printOrder(order),
};

let orderPrinter: OrderPrinter = bluetoothOrderPrinter;

/** Seam for tests and for swapping in a cloud printer later. */
export function setOrderPrinter(printer: OrderPrinter): void {
    orderPrinter = printer;
}

/** false = skipped (this tablet does not print) or the print failed. */
export async function autoPrintOrder(order: Order): Promise<boolean> {
    if (!getThisTabletPrints()) {
        logger.debug("🖨️ Auto print skipped: this tablet is not the printing tablet");
        return false;
    }
    try {
        return await orderPrinter.printOrder(order);
    } catch (e) {
        logger.warn("⚠️ Auto print failed:", e);
        return false;
    }
}
