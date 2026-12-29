import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import type { Order } from "../domains/order/types";

// Bounded connect + quiet reconnect backoff (KC1). Own file because the plugin mock is hoisted per
// file and this suite needs connect/isConnected that a test can fail or hold back. Every test
// loads a FRESH service (jest.resetModules) so the singleton's failure streak never leaks between
// tests; all timing runs on fake timers.
//
// `mock`-prefixed variables are the only out-of-scope references babel-plugin-jest-hoist allows.
type Callbacks = { success: () => void; failure: (err: string) => void };
const mockCalls: string[] = [];
const mockPendingConnect: Callbacks[] = [];
const mockPendingProbe: Callbacks[] = [];
const mockLastConnect: { failure: (err: string) => void } = { failure: () => undefined };
const mockBehaviour: { connect: "success" | "fail" | "hang"; probe: "ok" | "fail" | "hang" } = {
    connect: "success",
    probe: "ok",
};

jest.mock("cordova-plugin-bluetooth-serial", () => ({
    __esModule: true,
    default: {
        enable: (success: () => void): void => {
            mockCalls.push("enable");
            success();
        },
        connect: (_address: string, success: () => void, failure: (err: string) => void): void => {
            mockCalls.push("connect");
            mockLastConnect.failure = failure;
            if (mockBehaviour.connect === "hang") {
                mockPendingConnect.push({ success, failure });
            } else if (mockBehaviour.connect === "fail") {
                failure("connection refused");
            } else {
                success();
            }
        },
        disconnect: (success: () => void): void => {
            mockCalls.push("disconnect");
            success();
        },
        write: (_data: string, success: () => void): void => {
            mockCalls.push("write");
            success();
        },
        isConnected: (success: () => void, failure: (err: string) => void): void => {
            mockCalls.push("isConnected");
            if (mockBehaviour.probe === "hang") {
                mockPendingProbe.push({ success, failure });
            } else if (mockBehaviour.probe === "fail") {
                failure("not connected");
            } else {
                success();
            }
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

async function flushMicrotasks(): Promise<void> {
    for (let i = 0; i < 30; i++) {
        await Promise.resolve();
    }
}

async function advance(ms: number): Promise<void> {
    jest.advanceTimersByTime(ms);
    await flushMicrotasks();
}

function count(name: string): number {
    return mockCalls.filter((c) => c === name).length;
}

interface Loaded {
    service: typeof import("./BluetoothPrinterService").default;
    setThisTabletPrints: typeof import("./printing/thisTabletPrints").setThisTabletPrints;
    logger: typeof import("../shared/utils/logger").logger;
}

async function load(): Promise<Loaded> {
    jest.resetModules();
    const service = (await import("./BluetoothPrinterService")).default;
    const { setThisTabletPrints } = await import("./printing/thisTabletPrints");
    const { logger } = await import("../shared/utils/logger");
    return { service, setThisTabletPrints, logger };
}

function unavailableWarnings(warn: { mock: { calls: unknown[][] } }): unknown[][] {
    return warn.mock.calls.filter(
        (args) => typeof args[0] === "string" && args[0].includes("Printer unavailable")
    );
}

let loaded: Loaded;

beforeEach(async () => {
    jest.useFakeTimers();
    mockCalls.length = 0;
    mockPendingConnect.length = 0;
    mockPendingProbe.length = 0;
    mockBehaviour.connect = "success";
    mockBehaviour.probe = "ok";
    window.cordova = {};
    window.localStorage.setItem("ic_this_tablet_prints", "true");
    jest.spyOn(Math, "random").mockReturnValue(0.5);
    loaded = await load();
});

afterEach(() => {
    jest.restoreAllMocks();
    // Stops any monitor timer and releases the link.
    loaded.setThisTabletPrints(false);
    window.localStorage.removeItem("ic_this_tablet_prints");
    window.cordova = undefined;
    jest.useRealTimers();
});

describe("single in-flight connect", () => {
    it("shares one native connect between overlapping connect() and print calls", async () => {
        mockBehaviour.connect = "hang";

        const first = loaded.service.connect();
        const print = loaded.service.printOrder(buildOrder());
        const second = loaded.service.connect();
        await flushMicrotasks();
        expect(count("connect")).toBe(1);

        mockPendingConnect[0].success();
        await Promise.all([first, second]);

        await expect(print).resolves.toBe(true);
        expect(count("connect")).toBe(1);
        expect(count("write")).toBe(1);
    });
});

describe("connect timeout", () => {
    it("resolves printOrder false after the timeout, without writing, and does not block later calls", async () => {
        mockBehaviour.connect = "hang";
        jest.spyOn(loaded.logger, "warn").mockImplementation(() => undefined);

        const print = loaded.service.printOrder(buildOrder());
        await advance(20_000);

        await expect(print).resolves.toBe(false);
        expect(count("write")).toBe(0);

        mockBehaviour.connect = "success";
        await expect(loaded.service.printOrder(buildOrder())).resolves.toBe(true);
        expect(count("connect")).toBe(2);
    });

    it("honours a late native success when the tablet still prints", async () => {
        mockBehaviour.connect = "hang";
        jest.spyOn(loaded.logger, "warn").mockImplementation(() => undefined);

        const print = loaded.service.printOrder(buildOrder());
        await advance(20_000);
        await print;

        mockPendingConnect[0].success();
        await expect(loaded.service.printOrder(buildOrder())).resolves.toBe(true);

        expect(count("connect")).toBe(1);
    });

    it("releases a late native success when the tablet no longer prints", async () => {
        mockBehaviour.connect = "hang";
        jest.spyOn(loaded.logger, "warn").mockImplementation(() => undefined);

        const print = loaded.service.printOrder(buildOrder());
        await advance(20_000);
        await print;
        window.localStorage.setItem("ic_this_tablet_prints", "false");
        mockCalls.length = 0;

        mockPendingConnect[0].success();

        expect(mockCalls).toEqual(["disconnect"]);
    });
});

describe("a link that drops after connecting", () => {
    it("reconnects before writing when the plugin reported the drop", async () => {
        jest.spyOn(loaded.logger, "warn").mockImplementation(() => undefined);
        await loaded.service.connect();
        mockLastConnect.failure("Device connection was lost");

        await expect(loaded.service.printOrder(buildOrder())).resolves.toBe(true);

        expect(count("connect")).toBe(2);
        expect(mockCalls.lastIndexOf("connect")).toBeLessThan(mockCalls.indexOf("write"));
    });

    it("reconnects before writing when only the radio knows the link is gone", async () => {
        await loaded.service.connect();
        mockBehaviour.probe = "fail";

        await expect(loaded.service.printOrderManually(buildOrder())).resolves.toBe(true);

        expect(count("connect")).toBe(2);
        expect(count("write")).toBe(1);
    });

    it("reports a failed print instead of success when the printer does not come back", async () => {
        jest.spyOn(loaded.logger, "warn").mockImplementation(() => undefined);
        await loaded.service.connect();
        mockBehaviour.probe = "fail";
        mockBehaviour.connect = "fail";

        await expect(loaded.service.printOrderManually(buildOrder())).resolves.toBe(false);

        expect(count("write")).toBe(0);
    });
});

describe("quiet failure logging", () => {
    it("warns once per streak, never errors, and never writes to a dead link", async () => {
        mockBehaviour.connect = "fail";
        const warn = jest.spyOn(loaded.logger, "warn").mockImplementation(() => undefined);
        const error = jest.spyOn(loaded.logger, "error").mockImplementation(() => undefined);
        jest.spyOn(loaded.logger, "debug").mockImplementation(() => undefined);

        for (let i = 0; i < 4; i++) {
            await expect(loaded.service.printOrder(buildOrder())).resolves.toBe(false);
        }

        expect(unavailableWarnings(warn)).toHaveLength(1);
        expect(error).not.toHaveBeenCalled();
        expect(count("write")).toBe(0);
        expect(count("connect")).toBe(4);
    });

    it("logs a single info line when the printer comes back", async () => {
        const info = jest.spyOn(loaded.logger, "info").mockImplementation(() => undefined);
        jest.spyOn(loaded.logger, "warn").mockImplementation(() => undefined);
        mockBehaviour.connect = "fail";
        await loaded.service.printOrder(buildOrder());

        mockBehaviour.connect = "success";
        await expect(loaded.service.printOrder(buildOrder())).resolves.toBe(true);

        expect(info).toHaveBeenCalledTimes(1);
        expect(info).toHaveBeenCalledWith("🖨️ Printer reconnected");
    });

    it("skips printVatReport without writing when the printer is unavailable", async () => {
        mockBehaviour.connect = "fail";
        jest.spyOn(loaded.logger, "warn").mockImplementation(() => undefined);

        await expect(loaded.service.printVatReport("VAT")).resolves.toBe(false);

        expect(count("write")).toBe(0);
    });
});

describe("monitor backoff", () => {
    it("follows 15s, 30s, 60s after failures, then returns to the healthy interval on success", async () => {
        mockBehaviour.connect = "fail";
        mockBehaviour.probe = "fail";
        jest.spyOn(loaded.logger, "warn").mockImplementation(() => undefined);

        loaded.setThisTabletPrints(true);
        await flushMicrotasks();
        expect(count("connect")).toBe(1);
        expect(jest.getTimerCount()).toBe(1);

        await advance(14_999);
        expect(count("connect")).toBe(1);
        await advance(1);
        expect(count("connect")).toBe(2);
        expect(jest.getTimerCount()).toBe(1);

        await advance(29_999);
        expect(count("connect")).toBe(2);
        await advance(1);
        expect(count("connect")).toBe(3);

        await advance(59_999);
        expect(count("connect")).toBe(3);
        await advance(1);
        expect(count("connect")).toBe(4);

        // Recovered: the tick that reconnects resets the streak.
        mockBehaviour.connect = "success";
        await advance(120_000);
        expect(count("connect")).toBe(5);
        expect(jest.getTimerCount()).toBe(1);

        mockBehaviour.probe = "ok";
        mockCalls.length = 0;
        await advance(59_999);
        expect(count("isConnected")).toBe(0);
        await advance(1);
        expect(count("isConnected")).toBe(1);
    });

    it("caps the delay at 300s", async () => {
        mockBehaviour.connect = "fail";
        mockBehaviour.probe = "fail";
        jest.spyOn(loaded.logger, "warn").mockImplementation(() => undefined);
        loaded.setThisTabletPrints(true);
        await flushMicrotasks();

        for (const delay of [15_000, 30_000, 60_000, 120_000, 300_000]) {
            await advance(delay);
        }
        const before = count("connect");
        await advance(299_999);
        expect(count("connect")).toBe(before);
        await advance(1);
        expect(count("connect")).toBe(before + 1);
    });

    it("does not reschedule a tick that was running when the setting flipped OFF", async () => {
        mockBehaviour.probe = "hang";
        loaded.setThisTabletPrints(true);
        await flushMicrotasks();
        await advance(60_000);
        expect(mockPendingProbe).toHaveLength(1);

        loaded.setThisTabletPrints(false);
        mockPendingProbe[0].failure("not connected");
        await flushMicrotasks();

        expect(jest.getTimerCount()).toBe(0);
        expect(count("connect")).toBe(1);
    });

    it("never keeps more than one pending monitor timer", async () => {
        loaded.setThisTabletPrints(true);
        await flushMicrotasks();
        loaded.service.startConnectionMonitor();
        loaded.service.startConnectionMonitor(1000);

        expect(jest.getTimerCount()).toBe(1);
    });
});

describe("flip to ON", () => {
    it("resets the failure streak and connects immediately", async () => {
        mockBehaviour.connect = "fail";
        jest.spyOn(loaded.logger, "warn").mockImplementation(() => undefined);
        for (let i = 0; i < 3; i++) {
            await loaded.service.printOrder(buildOrder());
        }
        mockBehaviour.connect = "success";
        mockCalls.length = 0;

        loaded.setThisTabletPrints(true);
        await flushMicrotasks();

        expect(mockCalls).toEqual(["enable", "connect"]);
        // Streak is back to 0, so the first tick is on the healthy interval.
        await advance(59_999);
        expect(count("isConnected")).toBe(0);
        await advance(1);
        expect(count("isConnected")).toBe(1);
    });

    it("restarts the backoff from the first step when the connect after the flip still fails", async () => {
        mockBehaviour.connect = "fail";
        mockBehaviour.probe = "fail";
        jest.spyOn(loaded.logger, "warn").mockImplementation(() => undefined);
        for (let i = 0; i < 3; i++) {
            await loaded.service.printOrder(buildOrder());
        }
        mockCalls.length = 0;

        loaded.setThisTabletPrints(true);
        await flushMicrotasks();
        expect(count("connect")).toBe(1);

        // Reset: this failure is streak 1 (15 s). Carried over it would be streak 4 (120 s).
        await advance(14_999);
        expect(count("connect")).toBe(1);
        await advance(1);
        expect(count("connect")).toBe(2);
    });
});

describe("startPrinting", () => {
    it("catches a rejection instead of leaving it unhandled", async () => {
        const warn = jest.spyOn(loaded.logger, "warn").mockImplementation(() => undefined);
        jest.spyOn(loaded.logger, "debug").mockImplementation(() => {
            throw new Error("boom");
        });

        loaded.setThisTabletPrints(true);
        await flushMicrotasks();

        expect(warn).toHaveBeenCalledWith("Starting the printer failed:", expect.any(Error));
    });
});
