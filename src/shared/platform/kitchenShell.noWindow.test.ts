/**
 * @jest-environment node
 */
import { jest, describe, it, expect } from "@jest/globals";
import { isKitchenShell } from "./kitchenShell";

// Split from kitchenShell.test.ts: jsdom's `window` cannot be removed, so the no-window guard
// needs the node environment.
jest.mock("@capacitor/core", () => ({
    Capacitor: { isNativePlatform: () => true },
}));

describe("isKitchenShell without a window", () => {
    it("is false and does not throw", () => {
        expect(typeof window).toBe("undefined");
        expect(isKitchenShell()).toBe(false);
    });
});
