import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { ShiftHomePage } from "./ShiftHomePage";
import { getReports } from "../../../../shared/api/management";
import { currentShiftMonthPrefix } from "../utils/shiftReportTitle";
import { setPhone } from "../../purchases/components/testMedia";
import type { IBranch } from "../../inventory/types";
import type { BaseShiftResponse } from "../types";

jest.mock("../../../../shared/api/management");

jest.mock("./ShiftTablePopup", () => ({
    ShiftTablePopup: ({ mode }: { mode: "new" | "edit" }): JSX.Element => <div data-testid="shift-table-popup" data-mode={mode} />,
}));

const BRANCH: IBranch = {
    id: "branch-a", externalId: "A", branchNo: 1, branchName: "Al Hidd", locale: "en", latitude: null, longitude: null,
};

function report(title: string): BaseShiftResponse {
    return { id: 3, title, branchNo: 1, totalHours: 10 };
}

function renderPage(): void {
    render(<ShiftHomePage open onClose={jest.fn()} branch={BRANCH} />);
}

describe.each([["phone", true], ["PC", false]])("ShiftHomePage Add on a %s", (_label, phone) => {
    beforeEach(() => {
        jest.clearAllMocks();
        setPhone(phone);
    });

    afterEach(() => {
        Reflect.deleteProperty(window, "matchMedia");
    });

    it("shows exactly one Add: the floating + on a phone, the top-bar button on a PC", async () => {
        jest.mocked(getReports).mockResolvedValue([report("jan-20-bh-al hidd")]);
        renderPage();

        await screen.findByText("jan-20-bh-al hidd");
        const adds = screen.getAllByTestId("add-shift-report");
        expect(adds).toHaveLength(1);
        expect(adds[0].classList.contains("MuiFab-root")).toBe(phone);

        fireEvent.click(adds[0]);
        expect(screen.getByTestId("shift-table-popup").getAttribute("data-mode")).toBe("new");
    });

    it("asks before a second report for this month (read from the title), and opens a new one on confirm", async () => {
        const title = `${currentShiftMonthPrefix()}bh-al hidd`;
        jest.mocked(getReports).mockResolvedValue([report(title)]);
        renderPage();

        await screen.findByText(title);
        fireEvent.click(screen.getByTestId("add-shift-report"));

        expect(await screen.findByText("Create another report?")).toBeTruthy();
        expect(screen.queryByTestId("shift-table-popup")).toBeNull();

        fireEvent.click(screen.getByRole("button", { name: "Create new report" }));
        expect(screen.getByTestId("shift-table-popup").getAttribute("data-mode")).toBe("new");
    });
});
