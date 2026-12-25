import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import type { Order } from "../../domains/order/types";
import { logger } from "../../shared/utils/logger";
import BluetoothPrinterService from "../BluetoothPrinterService";
import { THIS_TABLET_PRINTS_STORAGE_KEY } from "./thisTabletPrints";
import { autoPrintOrder, bluetoothOrderPrinter, setOrderPrinter } from "./OrderPrinter";
import type { OrderPrinter } from "./OrderPrinter";

// Factoryless jest.mock() — resolves to src/services/__mocks__/BluetoothPrinterService.ts
jest.mock("../BluetoothPrinterService");

const mockServicePrintOrder = jest.mocked(BluetoothPrinterService.printOrder);
const order = { id: 1 } as unknown as Order;

// Return type left to inference: jest.Mock<…> must never be annotated (no @types/jest).
function fakePrinter(result: boolean) {
    const print = jest.fn<Promise<boolean>, [Order]>().mockResolvedValue(result);
    const printer: OrderPrinter = { printOrder: print };
    return { printer, print };
}

beforeEach(() => {
    window.localStorage.setItem(THIS_TABLET_PRINTS_STORAGE_KEY, "true");
});

afterEach(() => {
    setOrderPrinter(bluetoothOrderPrinter);
    window.localStorage.removeItem(THIS_TABLET_PRINTS_STORAGE_KEY);
    jest.restoreAllMocks();
});

describe("autoPrintOrder", () => {
    it("skips the printer and resolves false when this tablet does not print", async () => {
        window.localStorage.setItem(THIS_TABLET_PRINTS_STORAGE_KEY, "false");
        const { printer, print } = fakePrinter(true);
        setOrderPrinter(printer);

        await expect(autoPrintOrder(order)).resolves.toBe(false);

        expect(print).not.toHaveBeenCalled();
    });

    it("delegates to the printer and propagates its result when ON", async () => {
        const { printer, print } = fakePrinter(true);
        setOrderPrinter(printer);

        await expect(autoPrintOrder(order)).resolves.toBe(true);

        expect(print).toHaveBeenCalledWith(order);
    });

    it("propagates a false result from the printer", async () => {
        setOrderPrinter(fakePrinter(false).printer);

        await expect(autoPrintOrder(order)).resolves.toBe(false);
    });

    it("setOrderPrinter swaps the implementation", async () => {
        const first = fakePrinter(true);
        const second = fakePrinter(true);
        setOrderPrinter(first.printer);
        setOrderPrinter(second.printer);

        await autoPrintOrder(order);

        expect(first.print).not.toHaveBeenCalled();
        expect(second.print).toHaveBeenCalledTimes(1);
    });

    it("resolves false and logs a warning when the print throws", async () => {
        const warnSpy = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
        setOrderPrinter({ printOrder: () => Promise.reject(new Error("printer on fire")) });

        await expect(autoPrintOrder(order)).resolves.toBe(false);

        expect(warnSpy).toHaveBeenCalled();
    });
});

describe("bluetoothOrderPrinter", () => {
    it("delegates to the Bluetooth singleton", async () => {
        mockServicePrintOrder.mockResolvedValue(undefined);

        await bluetoothOrderPrinter.printOrder(order);

        expect(mockServicePrintOrder).toHaveBeenCalledWith(order);
    });
});
