import { jest, describe, it, expect, afterEach } from "@jest/globals";
import { isCrewShell } from "./crewShell";
import { getStaffShell } from "./staffShell";

let mockIsNativePlatform = false;

jest.mock("@capacitor/core", () => ({
    Capacitor: { isNativePlatform: () => mockIsNativePlatform },
}));

const originalLocation = window.location;

function setShell(native: boolean, hostname: string): void {
    mockIsNativePlatform = native;
    Object.defineProperty(window, "location", { writable: true, configurable: true, value: { hostname } });
}

afterEach(() => {
    setShell(false, "localhost");
    Object.defineProperty(window, "location", { writable: true, configurable: true, value: originalLocation });
});

describe("getStaffShell", () => {
    it.each([
        ["website", false, "ic-pizza.com", null],
        ["Crew's address opened in a browser", false, "crew.ic-pizza.com", null],
        ["legacy live-URL APK", true, "ic-pizza.com", null],
        ["IC Workstation", true, "kitchen.ic-pizza.com", "kitchen"],
        ["IC Crew", true, "crew.ic-pizza.com", "crew"],
    ])("%s", (_name, native, hostname, expected) => {
        setShell(native as boolean, hostname as string);

        expect(getStaffShell()).toBe(expected);
        expect(isCrewShell()).toBe(expected === "crew");
    });
});
