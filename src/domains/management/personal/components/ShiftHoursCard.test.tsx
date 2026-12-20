import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ensureMyCurrentShiftReport, fetchMyMonthHours, getReports } from "../../../../shared/api/management";
import { StaffRoles } from "../../../auth/types";
import type { IBranch } from "../../inventory/types";
import type { BaseShiftResponse, MyShiftReportTO } from "../../shift/types";
import { currentShiftMonthPrefix, currentShiftReportTitle } from "../../shift/utils/shiftReportTitle";
import ShiftHoursCard from "./ShiftHoursCard";

jest.mock("../../../../shared/api/management");

type PopupProps = {
    open: boolean; mode: string; shiftReportId?: number;
    ownScope?: { staffId: number; username: string }; prefillRow?: { staffId: number };
    onSaved?: (report: BaseShiftResponse) => void;
};
jest.mock("../../shift/components/ShiftTablePopup", () => ({
    ShiftTablePopup: (props: PopupProps): JSX.Element | null =>
        props.open ? (
            <div
                data-testid="stub-shift-popup"
                data-mode={props.mode}
                data-report={props.shiftReportId ?? ""}
                data-own={props.ownScope ? `${props.ownScope.staffId}:${props.ownScope.username}` : ""}
                data-prefill={props.prefillRow?.staffId ?? ""}
            >
                <button onClick={() => props.onSaved?.({ id: 1, title: "t", branchNo: 1, totalHours: 1 })}>stub-save</button>
            </div>
        ) : null,
}));

const mockHours = jest.mocked(fetchMyMonthHours);
const mockEnsure = jest.mocked(ensureMyCurrentShiftReport);
const mockReports = jest.mocked(getReports);

const BRANCH: IBranch = {
    id: "b1", externalId: "e1", branchNo: 1, branchName: "Adliya", locale: "adl", latitude: null, longitude: null,
};

function renderCard(role: StaffRoles): void {
    render(<ShiftHoursCard branch={BRANCH} role={role} staffId={31} username="riley" />);
}

beforeEach(() => {
    jest.resetAllMocks();
    mockHours.mockResolvedValue({ periodStart: "2026-12-01", periodEnd: "2026-12-19", totalHours: 112 });
});

describe("ShiftHoursCard", () => {
    it("shows a skeleton while the hours load", () => {
        mockHours.mockReturnValue(new Promise(() => {}));

        renderCard(StaffRoles.COOK);

        expect(screen.getByTestId("shift-hours-skeleton")).toBeTruthy();
    });

    it("prints the month and the hours as a number only", async () => {
        renderCard(StaffRoles.COOK);

        expect(await screen.findByText("Shifts · December")).toBeTruthy();
        expect(screen.getByText("112 h")).toBeTruthy();
        expect(screen.queryByRole("progressbar")).toBeNull();
    });

    it("keeps Add shift usable when the hours fail", async () => {
        mockHours.mockRejectedValue(new Error("HTTP 500"));

        renderCard(StaffRoles.COOK);

        expect(await screen.findByText("Could not load your hours: HTTP 500")).toBeTruthy();
        expect((screen.getByRole("button", { name: "Add shift" }) as HTMLButtonElement).disabled).toBe(false);
    });

    it("COOK: ensures the current report, then opens it in own scope with a prefilled row", async () => {
        const report: MyShiftReportTO = { id: 7, title: "dec-26-bh-adliya", branchNo: 1, myTotalHours: 0, current: true, shifts: [] };
        mockEnsure.mockResolvedValue(report);

        renderCard(StaffRoles.COOK);
        fireEvent.click(await screen.findByRole("button", { name: "Add shift" }));

        const popup = await screen.findByTestId("stub-shift-popup");
        expect(popup.getAttribute("data-mode")).toBe("edit");
        expect(popup.getAttribute("data-report")).toBe("7");
        expect(popup.getAttribute("data-own")).toBe("31:riley");
        expect(popup.getAttribute("data-prefill")).toBe("31");
        expect(mockReports).not.toHaveBeenCalled();
    });

    it("MANAGER: opens the report whose title matches this month's", async () => {
        mockReports.mockResolvedValue([
            { id: 3, title: "jan-20-bh-adliya", branchNo: 1, totalHours: 0 },
            { id: 9, title: currentShiftReportTitle("Adliya"), branchNo: 1, totalHours: 0 },
        ]);

        renderCard(StaffRoles.MANAGER);
        fireEvent.click(await screen.findByRole("button", { name: "Add shift" }));

        const popup = await screen.findByTestId("stub-shift-popup");
        expect(mockReports).toHaveBeenCalledWith({ branchId: "b1", reportType: "SHIFT_REPORT" });
        expect(popup.getAttribute("data-mode")).toBe("edit");
        expect(popup.getAttribute("data-report")).toBe("9");
        expect(popup.getAttribute("data-own")).toBe("");
        expect(popup.getAttribute("data-prefill")).toBe("31");
    });

    it("MANAGER: finds a manager-created report (author-suffixed title) and picks the earliest of the month", async () => {
        const prefix = currentShiftMonthPrefix();
        mockReports.mockResolvedValue([
            { id: 12, title: `${prefix}bh-adliya-sa`, branchNo: 1, totalHours: 0 },
            { id: 8, title: `${prefix}bh-adliya-mo`, branchNo: 1, totalHours: 0 },
            { id: 3, title: "jan-20-bh-adliya-mo", branchNo: 1, totalHours: 0 },
        ]);

        renderCard(StaffRoles.MANAGER);
        fireEvent.click(await screen.findByRole("button", { name: "Add shift" }));

        const popup = await screen.findByTestId("stub-shift-popup");
        expect(popup.getAttribute("data-mode")).toBe("edit");
        expect(popup.getAttribute("data-report")).toBe("8");
    });

    it("MANAGER: prefers the cook's exact-title report over an earlier manager report", async () => {
        const prefix = currentShiftMonthPrefix();
        mockReports.mockResolvedValue([
            { id: 2, title: `${prefix}bh-adliya-mo`, branchNo: 1, totalHours: 0 },
            { id: 9, title: currentShiftReportTitle("Adliya"), branchNo: 1, totalHours: 0 },
        ]);

        renderCard(StaffRoles.MANAGER);
        fireEvent.click(await screen.findByRole("button", { name: "Add shift" }));

        expect((await screen.findByTestId("stub-shift-popup")).getAttribute("data-report")).toBe("9");
    });

    it("MANAGER: opens new mode when this month has no report", async () => {
        mockReports.mockResolvedValue([{ id: 3, title: "jan-20-bh-adliya", branchNo: 1, totalHours: 0 }]);

        renderCard(StaffRoles.MANAGER);
        fireEvent.click(await screen.findByRole("button", { name: "Add shift" }));

        const popup = await screen.findByTestId("stub-shift-popup");
        expect(popup.getAttribute("data-mode")).toBe("new");
        expect(popup.getAttribute("data-report")).toBe("");
        expect(popup.getAttribute("data-prefill")).toBe("31");
    });

    it("shows the error inline and opens nothing when the ensure fails", async () => {
        mockEnsure.mockRejectedValue(new Error("Response: 403"));

        renderCard(StaffRoles.COOK);
        fireEvent.click(await screen.findByRole("button", { name: "Add shift" }));

        expect(await screen.findByText("Response: 403")).toBeTruthy();
        expect(screen.queryByTestId("stub-shift-popup")).toBeNull();
    });

    it("ignores a repeated tap while busy", async () => {
        mockEnsure.mockReturnValue(new Promise(() => {}));

        renderCard(StaffRoles.COOK);
        const button = await screen.findByRole("button", { name: "Add shift" });
        fireEvent.click(button);
        fireEvent.click(button);

        await waitFor(() => expect(mockEnsure).toHaveBeenCalledTimes(1));
    });

    it("refreshes the hours after a save", async () => {
        mockEnsure.mockResolvedValue({ id: 7, title: "t", branchNo: 1, myTotalHours: 0, current: true, shifts: [] });

        renderCard(StaffRoles.COOK);
        fireEvent.click(await screen.findByRole("button", { name: "Add shift" }));
        fireEvent.click(await screen.findByRole("button", { name: "stub-save" }));

        await waitFor(() => expect(mockHours).toHaveBeenCalledTimes(2));
    });
});
