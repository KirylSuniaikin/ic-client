import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { getVatStats } from "../../../../shared/api/management";
import { logger } from "../../../../shared/utils/logger";
import { VatReportCard, formatVatPeriod } from "./VatReportCard";

jest.mock("../../../../shared/api/management");

const mGetVatStats = jest.mocked(getVatStats);
// Replaced by the error test to prove nothing reaches window.alert.
const originalAlert = window.alert;

// The default range is read once, at mount, so only the render needs the fixed clock; the
// fetches run on real timers.
function renderCardOn(now: Date, branchId: string = "branch-1"): void {
    jest.useFakeTimers();
    jest.setSystemTime(now);
    render(<VatReportCard branchId={branchId}/>);
    jest.useRealTimers();
}

function getReportButton(): HTMLButtonElement {
    const button = screen.getByRole("button", { name: "Get report" });
    if (!(button instanceof HTMLButtonElement)) throw new Error("Get report is not a button");
    return button;
}

function summaryValue(label: string): string {
    const summary = screen.getByTestId("vat-report-summary");
    const row = within(summary).getByText(label).parentElement;
    return row?.lastElementChild?.textContent ?? "";
}

beforeEach(() => {
    jest.clearAllMocks();
});

afterEach(() => {
    jest.useRealTimers();
    window.alert = originalAlert;
});

describe("formatVatPeriod", () => {
    it("writes the year once inside one year", () => {
        expect(formatVatPeriod(new Date(2026, 10, 1), new Date(2026, 10, 30))).toBe("1 Nov — 30 Nov 2026");
    });

    it("writes both years when the range crosses one", () => {
        expect(formatVatPeriod(new Date(2025, 11, 20), new Date(2026, 0, 5))).toBe("20 Dec 2025 — 5 Jan 2026");
    });

    it("writes a single day once", () => {
        expect(formatVatPeriod(new Date(2026, 10, 1), new Date(2026, 10, 1, 23, 59))).toBe("1 Nov 2026");
    });
});

describe("VatReportCard", () => {
    it("renders the shell header and no native date inputs", () => {
        renderCardOn(new Date(2026, 10, 30, 12, 0));

        expect(screen.getByText("VAT report")).toBeTruthy();
        expect(screen.getByText("Net, VAT and gross for a period")).toBeTruthy();
        expect(document.querySelector("input[type='date']")).toBeNull();
    });

    it("defaults to the first of the current month through today", () => {
        renderCardOn(new Date(2026, 10, 30, 12, 0));

        expect(screen.getByRole("button", { name: "1 Nov — 30 Nov 2026" })).toBeTruthy();
    });

    it("requests the range as yyyy-MM-dd for the branch and renders the summary", async () => {
        mGetVatStats.mockResolvedValue({ totalOrders: 42, totalRevenue: 110, branchName: "Seef" });
        renderCardOn(new Date(2026, 10, 30, 12, 0));

        fireEvent.click(getReportButton());

        await screen.findByTestId("vat-report-summary");
        expect(mGetVatStats).toHaveBeenCalledWith({
            branchId: "branch-1", fromDate: "2026-11-01", toDate: "2026-11-30",
        });
        expect(summaryValue("Branch")).toBe("Seef");
        expect(summaryValue("Period")).toBe("1 Nov — 30 Nov 2026");
        expect(summaryValue("Orders")).toBe("42");
        expect(summaryValue("Net")).toBe("100.000 BD");
        expect(summaryValue("VAT (10%)")).toBe("10.000 BD");
        expect(summaryValue("Grand total")).toBe("110.000 BD");
        expect(screen.queryByText("REPORT PREVIEW")).toBeNull();
    });

    it("shows a spinner and disables the button while the report is loading", async () => {
        let resolve: (value: { totalOrders: number; totalRevenue: number; branchName: string }) => void = () => undefined;
        mGetVatStats.mockReturnValue(new Promise((r) => { resolve = r; }));
        renderCardOn(new Date(2026, 10, 30, 12, 0));

        fireEvent.click(getReportButton());

        await waitFor(() => expect(screen.getByRole("progressbar")).toBeTruthy());
        expect(getReportButton().disabled).toBe(true);

        resolve({ totalOrders: 1, totalRevenue: 11, branchName: "Seef" });
        await waitFor(() => expect(screen.queryByRole("progressbar")).toBeNull());
        expect(getReportButton().disabled).toBe(false);
    });

    it("shows the error inline, not in a window alert, when the request fails", async () => {
        const alertSpy = jest.fn<void, [unknown?]>();
        window.alert = alertSpy;
        const errorSpy = jest.spyOn(logger, "error").mockImplementation(() => undefined);
        mGetVatStats.mockRejectedValue(new Error("Response: 500"));
        renderCardOn(new Date(2026, 10, 30, 12, 0));

        fireEvent.click(getReportButton());

        const alert = await screen.findByRole("alert");
        expect(alert.textContent).toBe("Couldn't generate the report. Please try again.");
        expect(alertSpy).not.toHaveBeenCalled();
        expect(errorSpy).toHaveBeenCalled();
        expect(screen.queryByTestId("vat-report-summary")).toBeNull();
        await waitFor(() => expect(getReportButton().disabled).toBe(false));
        errorSpy.mockRestore();
    });
});
