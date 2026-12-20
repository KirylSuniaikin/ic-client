import { describe, it, expect } from "@jest/globals";
import { StaffRoles } from "../../../auth/types";
import type { MonthlyShiftReport, StaffShiftSummary } from "../../shift/types";
import type { StaffAdminTO } from "../../staff/types";
import { buildTeamRows, formatTeamHours, sortTeamRowsLowestFirst, type TeamRow } from "./teamRows";

function makeStaff(id: number, overrides: Partial<StaffAdminTO> = {}): StaffAdminTO {
    return {
        id, username: `user${id}`, fullName: `Person ${id}`, role: StaffRoles.COOK, branchId: "b1",
        pricePerHour: null, enabled: true, cprNumber: null, basicSalary: null, housingAllowance: null,
        transportAllowance: null, telegramConnected: false, ...overrides,
    };
}

function makeSummary(staffId: number, totalHours: number): StaffShiftSummary {
    return {
        staffId, username: `user${staffId}`, fullName: null, role: "COOK", pricePerHour: null,
        regularHours: totalHours, overtimeHours: 0, totalHours, penaltyHours: 0, regularCost: null,
        overtimeCost: null, totalCost: null, basicSalary: null, allowance: null, totalSalary: null,
    };
}

function makeReport(summaries: StaffShiftSummary[]): MonthlyShiftReport {
    return { yearMonth: "2026-12", branchNo: 1, periodStart: "2026-12-01", periodEnd: "2026-12-31", summaries };
}

describe("sortTeamRowsLowestFirst", () => {
    const rowsOf = (scores: Array<[string, number | null]>): TeamRow[] =>
        scores.map(([name, score], i) => ({
            staffId: i + 1, name, role: StaffRoles.COOK, score, zone: score === null ? null : "GREEN",
            hours: 0, staff: makeStaff(i + 1),
        }));

    it("should order by ascending score with unscored people last", () => {
        const sorted = sortTeamRowsLowestFirst(rowsOf([["A", null], ["B", 90], ["C", 40]]));

        expect(sorted.map((r) => r.name)).toEqual(["C", "B", "A"]);
    });

    it("should break ties by name", () => {
        const sorted = sortTeamRowsLowestFirst(rowsOf([["Zed", 50], ["Amy", 50]]));

        expect(sorted.map((r) => r.name)).toEqual(["Amy", "Zed"]);
    });

    it("should fall back to name when every score is null", () => {
        const sorted = sortTeamRowsLowestFirst(rowsOf([["Zed", null], ["Amy", null]]));

        expect(sorted.map((r) => r.name)).toEqual(["Amy", "Zed"]);
    });

    it("should return a new array and leave the input untouched", () => {
        const input = rowsOf([["B", 90], ["C", 40]]);

        const sorted = sortTeamRowsLowestFirst(input);

        expect(sorted).not.toBe(input);
        expect(input.map((r) => r.name)).toEqual(["B", "C"]);
    });
});

describe("buildTeamRows", () => {
    it("should join score and hours onto each person", () => {
        const rows = buildTeamRows(
            [makeStaff(1)],
            [{ staffId: 1, score: 85, zone: "GREEN" }],
            makeReport([makeSummary(1, 12.5)]),
        );

        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({ staffId: 1, name: "Person 1", score: 85, zone: "GREEN", hours: 12.5 });
    });

    it("should show 0 hours when a person has no shifts", () => {
        const rows = buildTeamRows([makeStaff(1)], [], makeReport([]));

        expect(rows[0].hours).toBe(0);
        expect(formatTeamHours(rows[0].hours)).toBe("0 h");
    });

    it("should leave the score null when the roster has none", () => {
        const rows = buildTeamRows([makeStaff(1)], [], null);

        expect(rows[0].score).toBeNull();
        expect(rows[0].zone).toBeNull();
    });

    it("should exclude workstation accounts and deactivated people", () => {
        const rows = buildTeamRows(
            [makeStaff(1, { role: StaffRoles.WORKSTATION }), makeStaff(2, { enabled: false }), makeStaff(3)],
            [],
            null,
        );

        expect(rows.map((r) => r.staffId)).toEqual([3]);
    });

    it("should fall back to the username and sort by name", () => {
        const rows = buildTeamRows(
            [makeStaff(1, { fullName: "Zed" }), makeStaff(2, { fullName: null, username: "amy" })],
            [],
            null,
        );

        expect(rows.map((r) => r.name)).toEqual(["amy", "Zed"]);
    });

    it("should not carry any pay field on the row", () => {
        const rows = buildTeamRows([makeStaff(1, { pricePerHour: 3, basicSalary: 500 })], [], null);

        expect(Object.keys(rows[0])).not.toEqual(expect.arrayContaining(["pricePerHour", "basicSalary"]));
    });
});
