import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { ACCOUNT_TYPE_STORAGE_KEY, readStoredAccountType, storeAccountType } from "./accountType";

describe("accountType storage", () => {
    beforeEach(() => {
        localStorage.clear();
    });

    it("uses the key shipped yesterday", () => {
        expect(ACCOUNT_TYPE_STORAGE_KEY).toBe("login_account_type");
    });

    it("returns null when nothing is stored", () => {
        expect(readStoredAccountType()).toBeNull();
    });

    it("returns null for a garbage stored value", () => {
        localStorage.setItem(ACCOUNT_TYPE_STORAGE_KEY, "nonsense");
        expect(readStoredAccountType()).toBeNull();
    });

    it("round-trips a stored choice", () => {
        storeAccountType("WORKSTATION");
        expect(readStoredAccountType()).toBe("WORKSTATION");
        storeAccountType("PERSONAL");
        expect(readStoredAccountType()).toBe("PERSONAL");
    });

    it("returns null and does not throw when localStorage is unavailable", () => {
        const getSpy = jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
            throw new Error("blocked");
        });
        const setSpy = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new Error("blocked");
        });
        try {
            expect(readStoredAccountType()).toBeNull();
            expect(() => storeAccountType("WORKSTATION")).not.toThrow();
        } finally {
            getSpy.mockRestore();
            setSpy.mockRestore();
        }
    });
});
