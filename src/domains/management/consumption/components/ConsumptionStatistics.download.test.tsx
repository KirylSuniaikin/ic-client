import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { StaffRoles } from "../../../auth/types";
import { ConsumptionStatistics } from "./ConsumptionStatistics";
import { downloadReportExport, fetchLatestConsumptionReport } from "../../../../shared/api/management";
import { downloadBlob } from "../../discipline/utils/downloadBlob";
import type { ConsumptionReportTO } from "../types";

jest.mock("../../../../shared/api/management");
jest.mock("../../discipline/utils/downloadBlob");
jest.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => false } }));
jest.mock("@mui/x-data-grid", () => ({ DataGrid: () => <div/> }));

const reportWith = (title: string): ConsumptionReportTO => ({
    id: 1, title, branchNo: 1, userId: 1, finalPrice: 1, consumptionProducts: [],
});
const file = { blob: new Blob(["x"]), filename: "nov-26-consumption.csv" };

async function renderCard(title: string, branchId: string, role: StaffRoles | null): Promise<void> {
    jest.mocked(fetchLatestConsumptionReport).mockResolvedValue(reportWith(title));
    render(<ConsumptionStatistics branchId={branchId} role={role}/>);
    await screen.findByText(title);
}

beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(downloadReportExport).mockResolvedValue(file);
});

describe("ConsumptionStatistics download icon", () => {
    it("downloads the title's month for the single selected branch without toggling the card", async () => {
        await renderCard("nov-26-consumption", "b1", StaffRoles.MANAGER);

        fireEvent.click(screen.getByRole("button", { name: "Download nov-26-consumption" }));

        await waitFor(() => expect(downloadBlob).toHaveBeenCalledWith(file.blob, file.filename));
        expect(downloadReportExport).toHaveBeenCalledWith("b1", "2026-11", ["CONSUMPTION"]);
        expect(screen.getByRole("button", { name: /^Expand / })).toBeTruthy();
    });

    it("is hidden when several branches are selected", async () => {
        await renderCard("nov-26-consumption", "b1,b2", StaffRoles.MANAGER);
        expect(screen.queryByRole("button", { name: /^Download/ })).toBeNull();
    });

    it("is hidden for an unparsable title", async () => {
        await renderCard("consumption", "b1", StaffRoles.MANAGER);
        expect(screen.queryByRole("button", { name: /^Download/ })).toBeNull();
    });

    it("is hidden below MANAGER", async () => {
        await renderCard("nov-26-consumption", "b1", StaffRoles.WORKSTATION);
        expect(screen.queryByRole("button", { name: /^Download/ })).toBeNull();
    });
});
