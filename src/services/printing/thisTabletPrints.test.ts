import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import {
    THIS_TABLET_PRINTS_STORAGE_KEY,
    getThisTabletPrints,
    setThisTabletPrints,
    subscribeThisTabletPrints,
} from "./thisTabletPrints";
import { logger } from "../../shared/utils/logger";

let mockIsKitchenShell = false;
jest.mock("../../shared/platform/kitchenShell", () => ({
    isKitchenShell: () => mockIsKitchenShell,
}));

beforeEach(() => {
    mockIsKitchenShell = false;
    window.localStorage.removeItem(THIS_TABLET_PRINTS_STORAGE_KEY);
});

afterEach(() => {
    jest.restoreAllMocks();
    window.localStorage.removeItem(THIS_TABLET_PRINTS_STORAGE_KEY);
});

describe("getThisTabletPrints — default", () => {
    it("is ON on web / the legacy APK (not the Kitchen shell)", () => {
        expect(getThisTabletPrints()).toBe(true);
    });

    it("is ON in the Kitchen shell too: the first tablet to connect prints", () => {
        mockIsKitchenShell = true;
        expect(getThisTabletPrints()).toBe(true);
    });
});

describe("getThisTabletPrints — stored value", () => {
    it("a stored 'true' wins in the Kitchen shell", () => {
        mockIsKitchenShell = true;
        window.localStorage.setItem(THIS_TABLET_PRINTS_STORAGE_KEY, "true");
        expect(getThisTabletPrints()).toBe(true);
    });

    it.each([false, true])("a stored 'false' wins (Kitchen shell: %s)", (inShell) => {
        mockIsKitchenShell = inShell;
        window.localStorage.setItem(THIS_TABLET_PRINTS_STORAGE_KEY, "false");
        expect(getThisTabletPrints()).toBe(false);
    });

    it.each([false, true])("treats a malformed value as absent, so ON (Kitchen shell: %s)", (inShell) => {
        mockIsKitchenShell = inShell;
        window.localStorage.setItem(THIS_TABLET_PRINTS_STORAGE_KEY, "yes");
        expect(getThisTabletPrints()).toBe(true);
    });

    it("falls back to the default and warns when localStorage throws on read", () => {
        const warnSpy = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
        jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
            throw new Error("storage denied");
        });

        expect(getThisTabletPrints()).toBe(true);
        expect(warnSpy).toHaveBeenCalled();
    });
});

describe("setThisTabletPrints", () => {
    it("persists the value", () => {
        setThisTabletPrints(false);
        expect(window.localStorage.getItem(THIS_TABLET_PRINTS_STORAGE_KEY)).toBe("false");
        setThisTabletPrints(true);
        expect(window.localStorage.getItem(THIS_TABLET_PRINTS_STORAGE_KEY)).toBe("true");
    });

    it("notifies subscribers with the new value", () => {
        const listener = jest.fn<void, [boolean]>();
        const unsubscribe = subscribeThisTabletPrints(listener);

        setThisTabletPrints(false);

        expect(listener).toHaveBeenCalledWith(false);
        unsubscribe();
    });

    it("stops notifying after unsubscribe", () => {
        const listener = jest.fn<void, [boolean]>();
        const unsubscribe = subscribeThisTabletPrints(listener);
        unsubscribe();

        setThisTabletPrints(true);

        expect(listener).not.toHaveBeenCalled();
    });

    it("a throwing listener does not block the others", () => {
        const errorSpy = jest.spyOn(logger, "error").mockImplementation(() => undefined);
        const bad = jest.fn<void, [boolean]>(() => {
            throw new Error("boom");
        });
        const good = jest.fn<void, [boolean]>();
        const offBad = subscribeThisTabletPrints(bad);
        const offGood = subscribeThisTabletPrints(good);

        setThisTabletPrints(true);

        expect(good).toHaveBeenCalledWith(true);
        expect(errorSpy).toHaveBeenCalled();
        offBad();
        offGood();
    });

    it("still notifies in-memory subscribers and warns when localStorage throws on write", () => {
        const warnSpy = jest.spyOn(logger, "warn").mockImplementation(() => undefined);
        jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new Error("quota");
        });
        const listener = jest.fn<void, [boolean]>();
        const unsubscribe = subscribeThisTabletPrints(listener);

        setThisTabletPrints(true);

        expect(warnSpy).toHaveBeenCalled();
        expect(listener).toHaveBeenCalledWith(true);
        unsubscribe();
    });
});
