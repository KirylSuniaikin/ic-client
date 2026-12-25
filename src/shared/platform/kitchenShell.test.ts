import { jest, describe, it, expect, afterEach } from "@jest/globals";
import { isKitchenShell } from "./kitchenShell";
import { KITCHEN_HOSTNAME } from "./kitchenApp";

let mockIsNativePlatform = false;

jest.mock("@capacitor/core", () => ({
    Capacitor: { isNativePlatform: () => mockIsNativePlatform },
}));

const originalLocation = window.location;

function setHostname(hostname: string): void {
    Object.defineProperty(window, "location", {
        writable: true,
        configurable: true,
        value: { hostname },
    });
}

afterEach(() => {
    Object.defineProperty(window, "location", {
        writable: true,
        configurable: true,
        value: originalLocation,
    });
    mockIsNativePlatform = false;
});

describe("isKitchenShell", () => {
    it("is false on web", () => {
        mockIsNativePlatform = false;
        setHostname("localhost");

        expect(isKitchenShell()).toBe(false);
    });

    it("is false on the website host even if the platform reports native false", () => {
        mockIsNativePlatform = false;
        setHostname(KITCHEN_HOSTNAME);

        expect(isKitchenShell()).toBe(false);
    });

    it("is false in the legacy live-URL APK (native, serves ic-pizza.com)", () => {
        mockIsNativePlatform = true;
        setHostname("ic-pizza.com");

        expect(isKitchenShell()).toBe(false);
    });

    it("is false for a generic Capacitor localhost hostname", () => {
        mockIsNativePlatform = true;
        setHostname("localhost");

        expect(isKitchenShell()).toBe(false);
    });

    it("is true in the bundled Kitchen shell", () => {
        mockIsNativePlatform = true;
        setHostname("kitchen.ic-pizza.com");

        expect(isKitchenShell()).toBe(true);
    });

    it("re-evaluates on every call", () => {
        mockIsNativePlatform = true;
        setHostname(KITCHEN_HOSTNAME);
        expect(isKitchenShell()).toBe(true);

        setHostname("ic-pizza.com");
        expect(isKitchenShell()).toBe(false);
    });
});
