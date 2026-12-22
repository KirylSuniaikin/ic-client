import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { render, screen } from "@testing-library/react";
import { ShiftHomePage } from "./ShiftHomePage";
import { getReports } from "../../../../shared/api/management";
import type { IBranch } from "../../inventory/types";
import type { BaseShiftResponse } from "../types";

jest.mock("../../../../shared/api/management");

jest.mock("./ShiftTablePopup", () => ({
    ShiftTablePopup: ({ mode, shiftReportId }: { mode: "new" | "edit"; shiftReportId?: number }): JSX.Element => (
        <div data-testid="shift-table-popup" data-mode={mode} data-report-id={String(shiftReportId ?? "")} />
    ),
}));

const BRANCH: IBranch = {
    id: "branch-a", externalId: "A", branchNo: 1, branchName: "Al Hidd", locale: "en", latitude: null, longitude: null,
};

const REPORTS: BaseShiftResponse[] = [
    { id: 11, title: "dec-26-bh-al hidd", branchNo: 1, totalHours: 10 },
    { id: 10, title: "nov-26-bh-al hidd", branchNo: 1, totalHours: 90 },
];

// A "shifts missing" alert opens the Shifts page at the report of the day the shifts are missing.
describe("ShiftHomePage openMonthOf", () => {
    beforeEach(() => {
        jest.clearAllMocks();
        jest.mocked(getReports).mockResolvedValue(REPORTS);
    });

    it("opens the report of the date's month for editing", async () => {
        render(<ShiftHomePage open onClose={jest.fn()} branch={BRANCH} openMonthOf="2026-11-30" />);

        const popup = await screen.findByTestId("shift-table-popup");
        expect(popup.getAttribute("data-mode")).toBe("edit");
        expect(popup.getAttribute("data-report-id")).toBe("10");
    });

    it("stays on the list when that month has no report", async () => {
        render(<ShiftHomePage open onClose={jest.fn()} branch={BRANCH} openMonthOf="2026-08-02" />);

        await screen.findByText("dec-26-bh-al hidd");
        expect(screen.queryByTestId("shift-table-popup")).toBeNull();
    });

    it("opens nothing without a date", async () => {
        render(<ShiftHomePage open onClose={jest.fn()} branch={BRANCH} />);

        await screen.findByText("dec-26-bh-al hidd");
        expect(screen.queryByTestId("shift-table-popup")).toBeNull();
    });
});
