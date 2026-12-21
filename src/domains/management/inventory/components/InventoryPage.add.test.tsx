import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import ManagementPage from "./InventoryPage";
import { getReports } from "../../../../shared/api/management";
import { currentInventoryMonth } from "../../_shared/utils/reportMonth";
import { setPhone } from "../../purchases/components/testMedia";
import { StaffRoles } from "../../../auth/types";
import type { IBranch, IManagementResponse, IUser } from "../types";

jest.mock("../../../../shared/api/management");

jest.mock("./InventoryPopup", () => ({
    __esModule: true,
    default: ({ mode }: { mode: "new" | "edit" }): JSX.Element => <div data-testid="inventory-popup" data-mode={mode} />,
}));

const branch: IBranch = {
    id: "branch-uuid", externalId: "ext-1", branchNo: 1, branchName: "Main", locale: "en", latitude: null, longitude: null,
};
const user: IUser = { id: 7, userName: "manager" };

function report(title: string, createdAt: string): IManagementResponse {
    return { id: 41, title, finalPrice: 12, createdAt } as IManagementResponse;
}

function renderPage(canCreate?: boolean): void {
    render(<ManagementPage isOpen onClose={jest.fn()} branch={branch} user={user} role={StaffRoles.MANAGER} canCreate={canCreate} />);
}

describe.each([["phone", true], ["PC", false]])("InventoryPage Add on a %s", (_label, phone) => {
    beforeEach(() => {
        jest.clearAllMocks();
        setPhone(phone);
    });

    afterEach(() => {
        Reflect.deleteProperty(window, "matchMedia");
    });

    it("shows exactly one Add: the floating + on a phone, the top-bar button on a PC", async () => {
        jest.mocked(getReports).mockResolvedValue([report("nov-20-bh-main", "2020-11-30T10:00:00")] as never);
        renderPage();

        await screen.findByText("nov-20-bh-main");
        const adds = screen.getAllByTestId("add-inventory-report");
        expect(adds).toHaveLength(1);
        expect(adds[0].classList.contains("MuiFab-root")).toBe(phone);

        fireEvent.click(adds[0]);
        expect(screen.getByTestId("inventory-popup").getAttribute("data-mode")).toBe("new");
    });

    it("asks before a second report for this month, and opens a new one on confirm", async () => {
        jest.mocked(getReports).mockResolvedValue([report(`${currentInventoryMonth().titlePrefix}bh-main`, "2026-12-01T10:00:00")] as never);
        renderPage();

        await screen.findByText(`${currentInventoryMonth().titlePrefix}bh-main`);
        fireEvent.click(screen.getByTestId("add-inventory-report"));

        expect(await screen.findByText("Create another report?")).toBeTruthy();
        expect(screen.queryByTestId("inventory-popup")).toBeNull();

        fireEvent.click(screen.getByRole("button", { name: "Create new report" }));
        expect(screen.getByTestId("inventory-popup").getAttribute("data-mode")).toBe("new");
    });

    describe("on 3 January, when a count still closes December", () => {
        beforeEach(() => {
            jest.useFakeTimers("modern");
            jest.setSystemTime(new Date("2027-01-03T10:00:00Z"));
        });

        afterEach(() => {
            jest.useRealTimers();
        });

        it("asks about the December report and names December", async () => {
            jest.mocked(getReports).mockResolvedValue([report("dec-26-bh-main", "2026-12-30T10:00:00")] as never);
            renderPage();

            await screen.findByText("dec-26-bh-main");
            fireEvent.click(screen.getByTestId("add-inventory-report"));

            expect(await screen.findByText(
                "There is already an inventory report for December 2026: dec-26-bh-main. Create a new one anyway?",
            )).toBeTruthy();
        });
    });

    it("offers no Add at all when the role cannot create", async () => {
        jest.mocked(getReports).mockResolvedValue([report("nov-20-bh-main", "2020-11-30T10:00:00")] as never);
        renderPage(false);

        await screen.findByText("nov-20-bh-main");
        expect(screen.queryByTestId("add-inventory-report")).toBeNull();
    });
});
