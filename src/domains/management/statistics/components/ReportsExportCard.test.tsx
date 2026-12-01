import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { StaffRoles } from "../../../auth/types";
import { downloadReportExport } from "../../../../shared/api/management";
import type { ReportExportDownload } from "../../../../shared/api/management";
import { downloadBlob } from "../../discipline/utils/downloadBlob";
import { ReportsExportCard } from "./ReportsExportCard";

jest.mock("../../../../shared/api/management");
jest.mock("../../discipline/utils/downloadBlob");

// `mock` prefix lets the hoisted factory close over it; defaults to the web build.
let mockIsNativePlatform = false;
jest.mock("@capacitor/core", () => ({
    Capacitor: { isNativePlatform: () => mockIsNativePlatform },
}));

const mDownload = jest.mocked(downloadReportExport);
const mBlob = jest.mocked(downloadBlob);

function renderCard(role: StaffRoles | null = StaffRoles.MANAGER): ReturnType<typeof render> {
    return render(<ReportsExportCard branchId="branch-1" role={role}/>);
}

function downloadButton(): HTMLButtonElement {
    const button = screen.getByRole("button", { name: "Download" });
    if (!(button instanceof HTMLButtonElement)) throw new Error("Download is not a button");
    return button;
}

function monthInput(): HTMLInputElement {
    const input = screen.getByLabelText("Month");
    if (!(input instanceof HTMLInputElement)) throw new Error("Month is not an input");
    return input;
}

beforeEach(() => {
    jest.clearAllMocks();
    mockIsNativePlatform = false;
});

describe("ReportsExportCard", () => {
    describe("gating", () => {
        it.each([StaffRoles.MANAGER, StaffRoles.SUPER_MANAGER, StaffRoles.OWNER])("renders for %s", (role) => {
            renderCard(role);

            expect(screen.getByText("Download reports")).toBeTruthy();
        });

        it.each([StaffRoles.COOK, StaffRoles.SUPERVISOR, StaffRoles.REVIEWER, null])("renders nothing for %s", (role) => {
            const { container } = renderCard(role);

            expect(container.firstChild).toBeNull();
        });

        it("renders nothing in the native shell, even for an OWNER", () => {
            mockIsNativePlatform = true;

            const { container } = renderCard(StaffRoles.OWNER);

            expect(container.firstChild).toBeNull();
        });
    });

    describe("options", () => {
        it("offers Business stats to an OWNER, after the other four in order", () => {
            renderCard(StaffRoles.OWNER);

            const labels = screen.getAllByRole("checkbox").map((box) => box.closest("label")?.textContent);
            expect(labels).toEqual(["Shifts", "Consumption", "Purchase", "Accounting", "Business stats"]);
        });

        it.each([StaffRoles.SUPER_MANAGER, StaffRoles.MANAGER])("does not offer Business stats to %s", (role) => {
            renderCard(role);

            expect(screen.queryByLabelText("Business stats")).toBeNull();
            expect(screen.getAllByRole("checkbox")).toHaveLength(4);
        });

        it("starts with nothing checked", () => {
            renderCard(StaffRoles.OWNER);

            screen.getAllByRole("checkbox").forEach((box) => {
                expect(box instanceof HTMLInputElement && box.checked).toBe(false);
            });
        });
    });

    describe("month", () => {
        afterEach(() => {
            jest.useRealTimers();
        });

        it("defaults to the previous calendar month and caps at the current month", () => {
            jest.useFakeTimers();
            jest.setSystemTime(new Date(2026, 0, 15, 12, 0, 0));

            renderCard();

            expect(monthInput().value).toBe("2025-12");
            expect(monthInput().max).toBe("2026-01");
        });
    });

    describe("download button", () => {
        it("is disabled until a report is selected", () => {
            renderCard();

            expect(downloadButton().disabled).toBe(true);

            fireEvent.click(screen.getByLabelText("Shifts"));
            expect(downloadButton().disabled).toBe(false);

            fireEvent.click(screen.getByLabelText("Shifts"));
            expect(downloadButton().disabled).toBe(true);
        });

        it("is disabled while the month is not yyyy-MM", () => {
            renderCard();
            fireEvent.click(screen.getByLabelText("Shifts"));

            fireEvent.change(monthInput(), { target: { value: "" } });

            expect(downloadButton().disabled).toBe(true);
        });

        it("keeps the selection when the month changes", () => {
            renderCard();
            fireEvent.click(screen.getByLabelText("Purchase"));

            fireEvent.change(monthInput(), { target: { value: "2025-06" } });

            const purchase = screen.getByLabelText("Purchase");
            expect(purchase instanceof HTMLInputElement && purchase.checked).toBe(true);
        });

        it("keeps the selection when the branch changes", () => {
            const { rerender } = renderCard();
            fireEvent.click(screen.getByLabelText("Accounting"));

            rerender(<ReportsExportCard branchId="branch-2" role={StaffRoles.MANAGER}/>);

            const accounting = screen.getByLabelText("Accounting");
            expect(accounting instanceof HTMLInputElement && accounting.checked).toBe(true);
        });
    });

    it("requests the selection in canonical order and hands the blob to downloadBlob", async () => {
        const blob = new Blob(["PK"]);
        mDownload.mockResolvedValue({ blob, filename: "nov-26-reports.zip" });
        renderCard(StaffRoles.OWNER);
        fireEvent.change(monthInput(), { target: { value: "2026-11" } });
        fireEvent.click(screen.getByLabelText("Business stats"));
        fireEvent.click(screen.getByLabelText("Accounting"));
        fireEvent.click(screen.getByLabelText("Shifts"));

        fireEvent.click(downloadButton());

        await waitFor(() => expect(mBlob).toHaveBeenCalledWith(blob, "nov-26-reports.zip"));
        expect(mDownload).toHaveBeenCalledWith("branch-1", "2026-11", ["SHIFTS", "ACCOUNTING", "BUSINESS_STATS"]);
    });

    it("shows a spinner and disables the button while the download is pending", async () => {
        let resolve: (value: ReportExportDownload) => void = () => undefined;
        mDownload.mockReturnValue(new Promise<ReportExportDownload>((r) => { resolve = r; }));
        renderCard();
        fireEvent.click(screen.getByLabelText("Shifts"));

        fireEvent.click(downloadButton());

        await waitFor(() => expect(screen.getByRole("progressbar")).toBeTruthy());
        expect(downloadButton().disabled).toBe(true);

        resolve({ blob: new Blob(["x"]), filename: "nov-26-shifts.csv" });
        await waitFor(() => expect(screen.queryByRole("progressbar")).toBeNull());
        expect(downloadButton().disabled).toBe(false);
    });

    it("shows the error inline and re-enables the button when the download fails", async () => {
        mDownload.mockRejectedValue(new Error("Business stats are owner-only"));
        renderCard();
        fireEvent.click(screen.getByLabelText("Shifts"));

        fireEvent.click(downloadButton());

        const alert = await screen.findByRole("alert");
        expect(alert.textContent).toBe("Business stats are owner-only");
        expect(mBlob).not.toHaveBeenCalled();
        expect(downloadButton().disabled).toBe(false);
    });
});
