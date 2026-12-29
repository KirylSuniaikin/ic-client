import { describe, it, expect } from "@jest/globals";
import { StaffRoles } from "../auth/types";
import { canOpenLearn } from "./learnAccess";

describe("canOpenLearn", () => {
    it.each([StaffRoles.COOK, StaffRoles.MANAGER, StaffRoles.SUPER_MANAGER, StaffRoles.OWNER])(
        "lets %s open Learn",
        (role) => {
            expect(canOpenLearn(role)).toBe(true);
        }
    );

    // The kitchen tablet is shared by a shift and the reviewer is not a staff member: neither has lessons of its own.
    it.each([StaffRoles.WORKSTATION, StaffRoles.REVIEWER, null])("keeps %s out of Learn", (role) => {
        expect(canOpenLearn(role)).toBe(false);
    });
});
