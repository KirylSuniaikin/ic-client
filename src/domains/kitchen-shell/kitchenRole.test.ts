import { describe, it, expect } from "@jest/globals";
import { isKitchenAllowedRole, KITCHEN_ALLOWED_ROLE } from "./kitchenRole";

describe("isKitchenAllowedRole", () => {
    it("allows WORKSTATION", () => {
        expect(KITCHEN_ALLOWED_ROLE).toBe("WORKSTATION");
        expect(isKitchenAllowedRole("WORKSTATION")).toBe(true);
    });

    it("allows null (not logged in)", () => {
        expect(isKitchenAllowedRole(null)).toBe(true);
    });

    it.each(["COOK", "MANAGER", "SUPER_MANAGER", "OWNER", "CONTENT_CREATOR", "workstation", ""])("rejects %p", (role) => {
        expect(isKitchenAllowedRole(role)).toBe(false);
    });
});
