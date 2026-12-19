import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import bluetoothPrinterService from "./BluetoothPrinterService";
import { THIS_TABLET_PRINTS_STORAGE_KEY, setThisTabletPrints } from "./printing/thisTabletPrints";
import type { Order } from "../domains/order/types";

// Manual one-off print + the connect-while-flipped-OFF fix. Own file because the plugin mock is
// hoisted per file; this one records calls and lets a test hold a connect/write callback back.
//
// `mock`-prefixed variables are the only out-of-scope references babel-plugin-jest-hoist allows.
const mockCalls: string[] = [];
const mockPending: { connect: Array<() => void>; write: Array<() => void> } = { connect: [], write: [] };
const mockBehaviour: { holdConnect: boolean; holdWrite: boolean; failWrite: boolean } = {
    holdConnect: false,
    holdWrite: false,
    failWrite: false,
};

jest.mock("cordova-plugin-bluetooth-serial", () => ({
    __esModule: true,
    default: {
        enable: (success: () => void): void => {
            mockCalls.push("enable");
            success();
        },
        connect: (_address: string, success: () => void): void => {
            mockCalls.push("connect");
            if (mockBehaviour.holdConnect) {
                mockPending.connect.push(success);
                return;
            }
            success();
        },
        disconnect: (success: () => void): void => {
            mockCalls.push("disconnect");
            success();
        },
        write: (_data: string, success: () => void, failure: (err: string) => void): void => {
            mockCalls.push("write");
            if (mockBehaviour.failWrite) {
                failure("write failed");
                return;
            }
            if (mockBehaviour.holdWrite) {
                mockPending.write.push(success);
                return;
            }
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

async function flush(): Promise<void> {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
}

beforeEach(() => {
    mockCalls.length = 0;
    mockPending.connect.length = 0;
    mockPending.write.length = 0;
    mockBehaviour.holdConnect = false;
    mockBehaviour.holdWrite = false;
    mockBehaviour.failWrite = false;
    window.cordova = {};
});

afterEach(() => {
    setThisTabletPrints(false);
    window.localStorage.removeItem(THIS_TABLET_PRINTS_STORAGE_KEY);
    window.cordova = undefined;
});

describe("printOrderManually — this tablet does NOT print", () => {
    beforeEach(() => {
        setThisTabletPrints(false);
        mockCalls.length = 0;
    });

    it("connects, writes and resolves true", async () => {
        await expect(bluetoothPrinterService.printOrderManually(buildOrder())).resolves.toBe(true);

        expect(mockCalls).toContain("connect");
        expect(mockCalls).toContain("write");
    });

    it("releases the link afterwards, so the next manual print connects again", async () => {
        await bluetoothPrinterService.printOrderManually(buildOrder());
        expect(mockCalls[mockCalls.length - 1]).toBe("disconnect");
        mockCalls.length = 0;

        await bluetoothPrinterService.printOrderManually(buildOrder());

        expect(mockCalls.filter((c) => c === "connect")).toHaveLength(1);
    });

    it("leaves printOrder() gated: false and no plugin call", async () => {
        await expect(bluetoothPrinterService.printOrder(buildOrder())).resolves.toBe(false);

        expect(mockCalls).toEqual([]);
    });

    it("never changes the stored setting", async () => {
        await bluetoothPrinterService.printOrderManually(buildOrder());

        expect(window.localStorage.getItem(THIS_TABLET_PRINTS_STORAGE_KEY)).toBe("false");
    });

    it("disconnects once, after both writes, when two manual prints overlap", async () => {
        mockBehaviour.holdWrite = true;

        const first = bluetoothPrinterService.printOrderManually(buildOrder());
        const second = bluetoothPrinterService.printOrderManually(buildOrder());
        await flush();
        mockBehaviour.holdWrite = false;
        mockPending.write.splice(0).forEach((done) => done());
        await expect(Promise.all([first, second])).resolves.toEqual([true, true]);

        expect(mockCalls.filter((c) => c === "disconnect")).toHaveLength(1);
        expect(mockCalls.lastIndexOf("write")).toBeLessThan(mockCalls.indexOf("disconnect"));
    });

    it("resolves false on a write failure and still releases the link", async () => {
        mockBehaviour.failWrite = true;

        await expect(bluetoothPrinterService.printOrderManually(buildOrder())).resolves.toBe(false);

        expect(mockCalls[mockCalls.length - 1]).toBe("disconnect");
    });

    it("resolves false without any plugin call when the native bridge is absent", async () => {
        window.cordova = undefined;

        await expect(bluetoothPrinterService.printOrderManually(buildOrder())).resolves.toBe(false);

        expect(mockCalls).toEqual([]);
    });
});

describe("printOrderManually — this tablet prints", () => {
    it("writes and does not disconnect afterwards", async () => {
        setThisTabletPrints(true);
        await flush();
        mockCalls.length = 0;

        await expect(bluetoothPrinterService.printOrderManually(buildOrder())).resolves.toBe(true);

        expect(mockCalls).toContain("write");
        expect(mockCalls).not.toContain("disconnect");
    });
});

describe("connect() while the setting is flipped OFF mid-connection", () => {
    it("disconnects on completion and does not treat the link as connected", async () => {
        // Turning the setting ON starts a connect on its own; hold that one in flight.
        mockBehaviour.holdConnect = true;
        setThisTabletPrints(true);
        await flush();
        expect(mockPending.connect).toHaveLength(1);
        setThisTabletPrints(false);
        await flush();
        mockCalls.length = 0;

        mockPending.connect.splice(0).forEach((done) => done());
        await flush();

        expect(mockCalls).toEqual(["disconnect"]);
        mockBehaviour.holdConnect = false;
        mockCalls.length = 0;
        // Not connected: a manual print has to open the link itself.
        await bluetoothPrinterService.printOrderManually(buildOrder());
        expect(mockCalls).toContain("connect");
    });

    it("keeps the connection when the setting stays ON", async () => {
        setThisTabletPrints(true);
        await flush();
        mockCalls.length = 0;
        mockBehaviour.holdConnect = true;

        const connecting = bluetoothPrinterService.connect();
        mockPending.connect.splice(0).forEach((done) => done());
        await connecting;

        expect(mockCalls).not.toContain("disconnect");
    });

    it("lets a manual print started while OFF keep its own connection", async () => {
        setThisTabletPrints(false);
        await flush();
        mockCalls.length = 0;
        mockBehaviour.holdConnect = true;

        const printing = bluetoothPrinterService.printOrderManually(buildOrder());
        await flush();
        mockPending.connect.splice(0).forEach((done) => done());

        await expect(printing).resolves.toBe(true);
        expect(mockCalls.indexOf("write")).toBeGreaterThan(mockCalls.indexOf("connect"));
        // The only disconnect is the release after the write, never one straight after connect.
        expect(mockCalls.indexOf("disconnect")).toBeGreaterThan(mockCalls.indexOf("write"));
    });
});
