import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

jest.mock("../../../../shared/api/management");

// The editor has its own tests; here only what the page hands it is under test.
jest.mock("./ShiftTablePopup", () => ({
    ShiftTablePopup: ({ shiftReportId, ownScope }: { shiftReportId?: number; ownScope?: { staffId: number } }): JSX.Element => (
        <div data-testid="shift-table-popup" data-report-id={shiftReportId} data-own-staff={ownScope?.staffId} />
    ),
}));

import { ensureMyCurrentShiftReport, getMyShiftReports, getReports, getStaffByBranch } from "../../../../shared/api/management";
import { ShiftHomePage } from "./ShiftHomePage";
import type { IBranch } from "../../inventory/types";
import type { MyShiftReportSummaryTO, MyShiftReportTO } from "../types";

const mockMyReports = jest.mocked(getMyShiftReports);
const mockEnsure = jest.mocked(ensureMyCurrentShiftReport);

const BRANCH: IBranch = {
    id: "branch-a", externalId: "A", branchNo: 1, branchName: "Al Hidd", locale: "en", latitude: null, longitude: null,
};
const OWN = { staffId: 31, username: "riley.cook" };

function summary(overrides: Partial<MyShiftReportSummaryTO>): MyShiftReportSummaryTO {
    return { id: 5, title: "oct-26-bh-al hidd", branchNo: 1, myTotalHours: 12.5, current: false, ...overrides };
}

function renderOwn(): void {
    render(<ShiftHomePage open onClose={jest.fn()} branch={BRANCH} ownScope={OWN} />);
}

const startButton = (): HTMLElement | null => screen.queryByRole("button", { name: /Start this month's shifts|Starting/ });

beforeEach(() => {
    jest.resetAllMocks();
});

describe("ShiftHomePage own scope", () => {
    it("lists only the cook's own reports with their own totals and never loads the branch list", async () => {
        mockMyReports.mockResolvedValue([summary({ id: 8, title: "nov-26-bh-al hidd", current: true })]);

        renderOwn();

        expect(await screen.findByText("nov-26-bh-al hidd")).toBeTruthy();
        expect(screen.getByText("Total: 12.500 hrs")).toBeTruthy();
        expect(jest.mocked(getReports)).not.toHaveBeenCalled();
        expect(jest.mocked(getStaffByBranch)).not.toHaveBeenCalled();
    });

    it("has no manager New Report button and no branch selector", async () => {
        mockMyReports.mockResolvedValue([summary({ current: true })]);

        renderOwn();

        await screen.findByText("oct-26-bh-al hidd");
        expect(screen.queryByRole("button", { name: "New Report" })).toBeNull();
        expect(screen.queryByRole("combobox")).toBeNull();
    });

    it("offers to start this month's shifts only when no report is current", async () => {
        mockMyReports.mockResolvedValue([summary({ current: false })]);

        renderOwn();

        expect(await screen.findByRole("button", { name: "Start this month's shifts" })).toBeTruthy();
    });

    it("hides the start action when a current report exists", async () => {
        mockMyReports.mockResolvedValue([summary({ id: 8, current: true })]);

        renderOwn();

        await screen.findByText("oct-26-bh-al hidd");
        expect(startButton()).toBeNull();
    });

    it("creates the month's report once, opens the editor on it and lists it", async () => {
        mockMyReports.mockResolvedValue([]);
        const created: MyShiftReportTO = { id: 21, title: "nov-26-bh-al hidd", branchNo: 1, myTotalHours: 0, current: true, shifts: [] };
        mockEnsure.mockResolvedValue(created);
        renderOwn();

        fireEvent.click(await screen.findByRole("button", { name: "Start this month's shifts" }));

        const popup = await screen.findByTestId("shift-table-popup");
        expect(popup.getAttribute("data-report-id")).toBe("21");
        expect(popup.getAttribute("data-own-staff")).toBe("31");
        expect(mockEnsure).toHaveBeenCalledTimes(1);
        expect(screen.getByText("nov-26-bh-al hidd")).toBeTruthy();
        expect(startButton()).toBeNull();
    });

    it("disables the action while the request is in flight", async () => {
        mockMyReports.mockResolvedValue([]);
        mockEnsure.mockReturnValue(new Promise(() => undefined));
        renderOwn();

        fireEvent.click(await screen.findByRole("button", { name: "Start this month's shifts" }));

        await waitFor(() => expect((screen.getByRole("button", { name: "Starting..." }) as HTMLButtonElement).disabled).toBe(true));
    });

    it("shows the error and keeps the action available when creating fails", async () => {
        mockMyReports.mockResolvedValue([]);
        mockEnsure.mockRejectedValue(new Error("Response: 403"));
        renderOwn();

        fireEvent.click(await screen.findByRole("button", { name: "Start this month's shifts" }));

        expect(await screen.findByText("Response: 403")).toBeTruthy();
        expect(screen.getByRole("button", { name: "Start this month's shifts" })).toBeTruthy();
        expect(screen.queryByTestId("shift-table-popup")).toBeNull();
    });

    it("opens the editor on an existing report in own scope", async () => {
        mockMyReports.mockResolvedValue([summary({ id: 8, current: true })]);
        renderOwn();

        fireEvent.click(await screen.findByRole("button", { name: "Open oct-26-bh-al hidd" }));

        const popup = await screen.findByTestId("shift-table-popup");
        expect(popup.getAttribute("data-report-id")).toBe("8");
        expect(popup.getAttribute("data-own-staff")).toBe("31");
    });
});
