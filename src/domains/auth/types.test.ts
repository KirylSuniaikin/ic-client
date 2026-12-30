import { describe, it, expect } from "@jest/globals";
import { StaffRoles, hasCityAccess, isManagerRole } from "./types";

describe("StaffRoles", () => {
    it("is exactly the seven supported roles", () => {
        const roles: string[] = Object.values(StaffRoles);
        expect([...roles].sort()).toEqual(
            ["COOK", "MANAGER", "SUPER_MANAGER", "OWNER", "REVIEWER", "WORKSTATION", "CONTENT_CREATOR"].sort()
        );
    });
});

describe("hasCityAccess", () => {
    it.each([StaffRoles.SUPER_MANAGER, StaffRoles.OWNER])("is true for %s", role => {
        expect(hasCityAccess(role)).toBe(true);
    });

    it.each([StaffRoles.COOK, StaffRoles.MANAGER, StaffRoles.REVIEWER, StaffRoles.WORKSTATION, StaffRoles.CONTENT_CREATOR, null])(
        "is false for %s",
        role => {
            expect(hasCityAccess(role)).toBe(false);
        }
    );
});

describe("isManagerRole", () => {
    it.each([StaffRoles.MANAGER, StaffRoles.SUPER_MANAGER, StaffRoles.OWNER])("is true for %s", role => {
        expect(isManagerRole(role)).toBe(true);
    });

    it.each([StaffRoles.COOK, StaffRoles.REVIEWER, StaffRoles.WORKSTATION, StaffRoles.CONTENT_CREATOR, null])("is false for %s", role => {
        expect(isManagerRole(role)).toBe(false);
    });
});
