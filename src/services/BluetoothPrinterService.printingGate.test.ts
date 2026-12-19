import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import bluetoothPrinterService from "./BluetoothPrinterService";
import { THIS_TABLET_PRINTS_STORAGE_KEY, setThisTabletPrints } from "./printing/thisTabletPrints";
import type { Order } from "../domains/order/types";

// "This tablet prints" gating of the Bluetooth singleton (K2). Lives in its own file, like
// BluetoothPrinterService.cordovaAbsent.test.ts, because the plugin mock is hoisted per file and
// this suite needs one that records every native call. A non-printing tablet must never open
// the SPP link, so the assertions are on which plugin functions were (not) reached.
//
// `mock`-prefixed arrays are the one out-of-scope reference babel-plugin-jest-hoist allows in a
// factory (see BluetoothPrinterService.test.ts).
const mockCalls: string[] = [];

jest.mock("cordova-plugin-bluetooth-serial", () => ({
    __esModule: true,
    default: {
        enable: (success: () => void): void => {
            mockCalls.push("enable");
            success();
        },
        connect: (_address: string, success: () => void): void => {
            mockCalls.push("connect");
            success();
        },
        disconnect: (success: () => void): void => {
            mockCalls.push("disconnect");
            success();
        },
        write: (_data: string, success: () => void): void => {
            mockCalls.push("write");
            success();
        },
        isConnected: (success: () => void): void => {
            mockCalls.push("isConnected");
            success();
        },
        list: (success: (devices: unknown[]) => void): void => success([]),
    },
}));

function buildOrder(): Order {
    return {
        id: "order-1",
        order_no: 42,
        tel: "12345678",
        customer_name: "Test Customer",
        delivery_method: "Pick Up",
        payment_type: "Card",
        address: "",
        notes: "",
        items: [],
        amount_paid: 10,
        order_type: "Pick Up",
        external_id: null,
        phone_number: "12345678",
        order_created: "2026-07-22T12:00:00Z",
        status: "Kitchen Phase",
        isPaid: true,
        branch_id: "branch-1",
    };
}

// The flip handler is async (init -> connect -> monitor); the mocked plugin calls back
// synchronously, so one macrotask turn drains it.
async function flush(): Promise<void> {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
}

// For tests on fake timers, where flush()'s setTimeout would never fire.
async function flushMicrotasks(): Promise<void> {
    for (let i = 0; i < 20; i++) {
        await Promise.resolve();
    }
}

beforeEach(() => {
    mockCalls.length = 0;
    window.cordova = {};
});

afterEach(() => {
    // Stops any monitor timer a flip to ON started.
    setThisTabletPrints(false);
    jest.useRealTimers();
    window.localStorage.removeItem(THIS_TABLET_PRINTS_STORAGE_KEY);
    window.cordova = undefined;
});

describe("BluetoothPrinterService — this tablet does NOT print", () => {
    beforeEach(() => {
        window.localStorage.setItem(THIS_TABLET_PRINTS_STORAGE_KEY, "false");
    });

    it("init() opens nothing", async () => {
        await bluetoothPrinterService.init();

        expect(mockCalls).not.toContain("enable");
    });

    it("connect() opens no SPP connection", async () => {
        await bluetoothPrinterService.connect();

        expect(mockCalls).not.toContain("connect");
    });

    it("startConnectionMonitor() starts no timer", () => {
        jest.useFakeTimers();

        bluetoothPrinterService.startConnectionMonitor(1000);
        jest.advanceTimersByTime(3000);

        expect(mockCalls).not.toContain("isConnected");
        jest.useRealTimers();
    });

    it("printOrder() resolves false without touching the plugin", async () => {
        await expect(bluetoothPrinterService.printOrder(buildOrder())).resolves.toBe(false);

        expect(mockCalls).toEqual([]);
    });

    it("printVatReport() resolves false without touching the plugin", async () => {
        await expect(bluetoothPrinterService.printVatReport("VAT")).resolves.toBe(false);

        expect(mockCalls).toEqual([]);
    });
});

describe("BluetoothPrinterService — this tablet prints", () => {
    beforeEach(() => {
        window.localStorage.setItem(THIS_TABLET_PRINTS_STORAGE_KEY, "true");
    });

    it("init() and connect() reach the plugin", async () => {
        await bluetoothPrinterService.init();
        await bluetoothPrinterService.connect();

        expect(mockCalls).toEqual(["enable", "connect"]);
    });

    it("printOrder() connects and writes", async () => {
        await expect(bluetoothPrinterService.printOrder(buildOrder())).resolves.toBe(true);

        expect(mockCalls).toContain("write");
    });
});

describe("BluetoothPrinterService — flipping the setting", () => {
    it("flip to ON runs init, connect and starts the monitor", async () => {
        setThisTabletPrints(false);
        mockCalls.length = 0;
        jest.useFakeTimers();

        setThisTabletPrints(true);
        await flushMicrotasks();

        expect(mockCalls).toEqual(["enable", "connect"]);
        expect(jest.getTimerCount()).toBe(1);

        mockCalls.length = 0;
        jest.advanceTimersByTime(60_000);
        await flushMicrotasks();

        expect(mockCalls).toEqual(["isConnected"]);
        expect(jest.getTimerCount()).toBe(1);
    });

    it("flip to OFF stops the monitor and disconnects", async () => {
        setThisTabletPrints(true);
        await flush();
        mockCalls.length = 0;

        setThisTabletPrints(false);
        await flush();

        expect(mockCalls).toEqual(["disconnect"]);
    });

    it("after a flip to OFF the monitor no longer polls", async () => {
        jest.useFakeTimers();
        setThisTabletPrints(true);
        await flushMicrotasks();
        expect(jest.getTimerCount()).toBe(1);

        setThisTabletPrints(false);
        await flushMicrotasks();
        mockCalls.length = 0;
        jest.advanceTimersByTime(10 * 60_000);
        await flushMicrotasks();

        expect(jest.getTimerCount()).toBe(0);
        expect(mockCalls).not.toContain("isConnected");
    });

    it("flip to OFF without a native bridge makes no plugin call", async () => {
        setThisTabletPrints(true);
        await flush();
        window.cordova = undefined;
        mockCalls.length = 0;

        setThisTabletPrints(false);
        await flush();

        expect(mockCalls).toEqual([]);
    });
});
