import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import ManagementPage from "./InventoryPage";
import { getReports } from "../../../../shared/api/management";
import { StaffRoles } from "../../../auth/types";
import type { IBranch, IManagementResponse, IUser } from "../types";

jest.mock("../../../../shared/api/management");

// Stands in for the report editor (its own suites cover it); only which mode it was opened in matters.
jest.mock("./InventoryPopup", () => ({
    __esModule: true,
    default: ({ mode, reportId }: { mode: "new" | "edit"; reportId?: number }): JSX.Element => (
        <div data-testid="inventory-popup" data-mode={mode} data-report-id={reportId ?? ""} />
    ),
}));

const branch: IBranch = {
    id: "branch-uuid", externalId: "ext-1", branchNo: 1, branchName: "Main", locale: "en", latitude: null, longitude: null,
};
const user: IUser = { id: 7, userName: "kitchen-tablet" };
const report: IManagementResponse = {
    id: 41, title: "dec-26-report", finalPrice: 12, createdAt: "2026-12-01T10:00:00",
} as IManagementResponse;

function renderPage(canCreate?: boolean): void {
    render(
        <ManagementPage isOpen onClose={jest.fn()} branch={branch} user={user}
            role={StaffRoles.WORKSTATION} canCreate={canCreate} />,
    );
}

describe("InventoryPage canCreate", () => {
    const originalWidth = window.innerWidth;

    beforeEach(() => {
        jest.clearAllMocks();
        // getReports is overloaded and jest.mocked types the mock by its last (SHIFT_REPORT) overload.
        jest.mocked(getReports).mockResolvedValue([report] as never);
    });

    afterEach(() => {
        window.innerWidth = originalWidth;
    });

    it.each([375, 1280])("hides the New Report button when creating is not allowed, at width %i", async width => {
        window.innerWidth = width;
        renderPage(false);

        await screen.findByText("dec-26-report");

        expect(screen.queryByRole("button", { name: "New Report" })).toBeNull();
        expect(screen.queryByTestId("inventory-popup")).toBeNull();
    });

    it("still opens an existing report for editing when creating is not allowed", async () => {
        renderPage(false);

        fireEvent.click(await screen.findByText("dec-26-report"));

        const popup = screen.getByTestId("inventory-popup");
        expect(popup.getAttribute("data-mode")).toBe("edit");
        expect(popup.getAttribute("data-report-id")).toBe("41");
    });

    it("offers no way to create from the empty state when creating is not allowed", async () => {
        jest.mocked(getReports).mockResolvedValue([]);
        renderPage(false);

        await screen.findByText("There are no reports");

        expect(screen.queryByRole("button", { name: "New Report" })).toBeNull();
    });

    it.each([375, 1280])("keeps the New Report button by default, at width %i", async width => {
        window.innerWidth = width;
        renderPage();

        fireEvent.click(await screen.findByRole("button", { name: "New Report" }));

        expect(screen.getByTestId("inventory-popup").getAttribute("data-mode")).toBe("new");
    });
});
