import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { AccountingHomePage } from "./AccountingHomePage";
import { getAccountingReports } from "../../../../shared/api/management";
import { currentReportMonth } from "../../_shared/utils/reportMonth";
import { setPhone } from "../../purchases/components/testMedia";
import type { IBranch } from "../../inventory/types";
import type { AccountingReportSummary } from "../types";

jest.mock("../../../../shared/api/management");

jest.mock("./AccountingReportPopup", () => ({
    AccountingReportPopup: ({ mode }: { mode: "new" | "edit" }): JSX.Element => <div data-testid="accounting-popup" data-mode={mode} />,
}));

const branch: IBranch = {
    id: "branch-uuid", externalId: "ext-1", branchNo: 1, branchName: "Main", locale: "en", latitude: null, longitude: null,
};

function report(title: string, createdAt: string): AccountingReportSummary {
    return { id: 1, title, createdAt, version: 0, startBalance: null, totalIncome: 10, totalExpense: 5 };
}

const renderPage = (): void => {
    render(<AccountingHomePage open onClose={jest.fn()} branch={branch} />);
};

describe.each([["phone", true], ["PC", false]])("AccountingHomePage Add on a %s", (_label, phone) => {
    beforeEach(() => {
        jest.clearAllMocks();
        setPhone(phone);
    });

    afterEach(() => {
        Reflect.deleteProperty(window, "matchMedia");
    });

    it("shows exactly one Add: the floating + on a phone, the top-bar button on a PC", async () => {
        jest.mocked(getAccountingReports).mockResolvedValue([report("nov-20-bh-main", "2020-11-30T10:00:00")]);
        renderPage();

        await screen.findByText("nov-20-bh-main");
        const adds = screen.getAllByTestId("add-accounting-report");
        expect(adds).toHaveLength(1);
        expect(adds[0].classList.contains("MuiFab-root")).toBe(phone);
        expect(screen.queryByRole("button", { name: "New Report" })).toBeNull();

        fireEvent.click(adds[0]);
        expect(screen.getByTestId("accounting-popup").getAttribute("data-mode")).toBe("new");
    });

    it("asks before a second report for this month, and opens a new one on confirm", async () => {
        jest.mocked(getAccountingReports).mockResolvedValue([report(`${currentReportMonth().titlePrefix}bh-main`, "2026-12-01T10:00:00")]);
        renderPage();

        await screen.findByText(`${currentReportMonth().titlePrefix}bh-main`);
        fireEvent.click(screen.getByTestId("add-accounting-report"));

        expect(await screen.findByText("Create another report?")).toBeTruthy();
        expect(screen.queryByTestId("accounting-popup")).toBeNull();

        fireEvent.click(screen.getByRole("button", { name: "Create new report" }));
        expect(screen.getByTestId("accounting-popup").getAttribute("data-mode")).toBe("new");
    });
});
