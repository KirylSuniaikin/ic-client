import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import ManagementPage from "./InventoryPage";
import { deleteReport, getReports } from "../../../../shared/api/management";
import { setPhone } from "../../purchases/components/testMedia";
import { StaffRoles } from "../../../auth/types";
import type { IBranch, IManagementResponse, IUser } from "../types";

jest.mock("../../../../shared/api/management");

jest.mock("./InventoryPopup", () => ({
    __esModule: true,
    default: (): JSX.Element => <div data-testid="editor" />,
}));

const branch: IBranch = {
    id: "branch-uuid", externalId: "ext-1", branchNo: 1, branchName: "Main", locale: "en", latitude: null, longitude: null,
};
const user: IUser = { id: 7, userName: "owner" };

function report(id: number, title: string): IManagementResponse {
    return { id, title, type: "INVENTORY", createdAt: "2026-12-30T10:00:00", branchNo: 1, userName: "owner", finalPrice: 12 };
}

function mockList(): void {
    // `as never`: the mock is typed as one of getReports' overloads (shift), not this report type.
    jest.mocked(getReports).mockResolvedValue([report(7, "dec-26-bh-main"), report(4, "nov-26-bh-main")] as never);
}

function renderPage(role: StaffRoles): void {
    render(<ManagementPage isOpen onClose={jest.fn()} branch={branch} user={user} role={role} />);
}

describe.each([["phone", true], ["PC", false]])("deleting inventory report on a %s", (_label, phone) => {
    beforeEach(() => {
        jest.clearAllMocks();
        setPhone(phone);
        mockList();
        jest.mocked(deleteReport).mockResolvedValue(undefined);
    });

    afterEach(() => {
        Reflect.deleteProperty(window, "matchMedia");
    });

    it("puts a bin on every card for an OWNER", async () => {
        renderPage(StaffRoles.OWNER);

        expect(await screen.findByRole("button", { name: "Delete dec-26-bh-main" })).toBeTruthy();
        expect(screen.getByRole("button", { name: "Delete nov-26-bh-main" })).toBeTruthy();
    });

    it.each([StaffRoles.SUPER_MANAGER, StaffRoles.MANAGER])("shows no bin to a %s", async role => {
        renderPage(role);

        await screen.findByTestId("inventory-card-7");
        expect(screen.queryByRole("button", { name: /^Delete / })).toBeNull();
    });

    it("asks first, naming the report, then deletes it by id and drops its card without opening it", async () => {
        renderPage(StaffRoles.OWNER);

        fireEvent.click(await screen.findByRole("button", { name: "Delete dec-26-bh-main" }));
        expect(await screen.findByText("Delete this inventory report?")).toBeTruthy();
        expect(screen.getByText("dec-26-bh-main and everything in it will be deleted for good.")).toBeTruthy();
        expect(deleteReport).not.toHaveBeenCalled();
        fireEvent.click(screen.getByTestId("delete-inventory-report-confirm"));

        await waitFor(() => expect(screen.queryByTestId("inventory-card-7")).toBeNull());
        expect(deleteReport).toHaveBeenCalledTimes(1);
        expect(deleteReport).toHaveBeenCalledWith(7);
        expect(screen.getByTestId("inventory-card-4")).toBeTruthy();
        await waitFor(() => expect(screen.queryByText("Delete this inventory report?")).toBeNull());
        expect(screen.queryByTestId("editor")).toBeNull();
    });

    it("deletes nothing on Cancel", async () => {
        renderPage(StaffRoles.OWNER);

        fireEvent.click(await screen.findByRole("button", { name: "Delete dec-26-bh-main" }));
        fireEvent.click(await screen.findByTestId("delete-inventory-report-cancel"));

        expect(deleteReport).not.toHaveBeenCalled();
        expect(screen.getByTestId("inventory-card-7")).toBeTruthy();
    });

    it("shows the server's refusal on the sheet and keeps the card", async () => {
        jest.mocked(deleteReport).mockRejectedValue(new Error("you don't have permission to change this"));
        renderPage(StaffRoles.OWNER);

        fireEvent.click(await screen.findByRole("button", { name: "Delete dec-26-bh-main" }));
        fireEvent.click(await screen.findByTestId("delete-inventory-report-confirm"));

        expect((await screen.findByTestId("delete-inventory-report-error")).textContent).toContain("permission");
        expect(screen.getByTestId("inventory-card-7")).toBeTruthy();
    });
});
