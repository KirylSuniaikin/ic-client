import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { act, render, screen, fireEvent, waitFor } from "@testing-library/react";
import { StaffRoles } from "../../../auth/types";
import { downloadReportExport } from "../../../../shared/api/management";
import type { ReportExportDownload } from "../../../../shared/api/management";
import { downloadBlob } from "../../discipline/utils/downloadBlob";
import { previousCalendarMonth } from "../reportExport";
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

function asButton(element: HTMLElement): HTMLButtonElement {
    if (!(element instanceof HTMLButtonElement)) throw new Error("not a button");
    return element;
}

// The CTA's label follows the selection, so it is found by that label.
function cta(name: string | RegExp): HTMLButtonElement {
    return asButton(screen.getByRole("button", { name }));
}

function chip(label: string): HTMLElement {
    return screen.getByRole("button", { name: label });
}

function chipLabels(): string[] {
    return screen.getAllByRole("button")
        .filter((button) => button.hasAttribute("aria-pressed"))
        .map((button) => button.textContent ?? "");
}

// Replaced by the error tests to prove nothing reaches window.alert.
const originalAlert = window.alert;

beforeEach(() => {
    jest.clearAllMocks();
    mockIsNativePlatform = false;
});

afterEach(() => {
    window.alert = originalAlert;
});

describe("ReportsExportCard", () => {
    describe("gating", () => {
        it.each([StaffRoles.MANAGER, StaffRoles.SUPER_MANAGER, StaffRoles.OWNER])("renders for %s", (role) => {
            renderCard(role);

            expect(screen.getByText("Download reports")).toBeTruthy();
            expect(screen.getByText("Monthly Excel workbooks for analysis, one sheet per report")).toBeTruthy();
        });

        it.each([StaffRoles.COOK, StaffRoles.WORKSTATION, StaffRoles.REVIEWER, null])("renders nothing for %s", (role) => {
            const { container } = renderCard(role);

            expect(container.firstChild).toBeNull();
        });

        it("renders nothing in the native shell, even for an OWNER", () => {
            mockIsNativePlatform = true;

            const { container } = renderCard(StaffRoles.OWNER);

            expect(container.firstChild).toBeNull();
        });
    });

    describe("report chips", () => {
        it("offers Business stats to an OWNER, after the other four in order", () => {
            renderCard(StaffRoles.OWNER);

            expect(chipLabels()).toEqual(["Shifts", "Consumption", "Purchase", "Accounting", "Business stats"]);
        });

        it.each([StaffRoles.SUPER_MANAGER, StaffRoles.MANAGER])("does not offer Business stats to %s", (role) => {
            renderCard(role);

            expect(screen.queryByRole("button", { name: "Business stats" })).toBeNull();
            expect(chipLabels()).toEqual(["Shifts", "Consumption", "Purchase", "Accounting"]);
        });

        it("renders no checkboxes and starts with nothing pressed", () => {
            renderCard(StaffRoles.OWNER);

            expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
            chipLabels().forEach((label) => {
                expect(chip(label).getAttribute("aria-pressed")).toBe("false");
            });
        });

        it("toggles a chip's pressed state on click", () => {
            renderCard();

            fireEvent.click(chip("Purchase"));
            expect(chip("Purchase").getAttribute("aria-pressed")).toBe("true");

            fireEvent.click(chip("Purchase"));
            expect(chip("Purchase").getAttribute("aria-pressed")).toBe("false");
        });

        it("All selects every visible report and None clears them", () => {
            renderCard(StaffRoles.SUPER_MANAGER);

            fireEvent.click(screen.getByRole("button", { name: "All" }));
            chipLabels().forEach((label) => {
                expect(chip(label).getAttribute("aria-pressed")).toBe("true");
            });
            expect(cta("Download 4 reports (Excel)").disabled).toBe(false);

            fireEvent.click(screen.getByRole("button", { name: "None" }));
            chipLabels().forEach((label) => {
                expect(chip(label).getAttribute("aria-pressed")).toBe("false");
            });
            expect(cta("Select reports").disabled).toBe(true);
        });
    });

    describe("CTA label", () => {
        it("reads Select reports and is disabled with nothing selected", () => {
            renderCard();

            expect(cta("Select reports").disabled).toBe(true);
        });

        it("names the one report selected", () => {
            renderCard();

            fireEvent.click(chip("Shifts"));

            expect(cta("Download Shifts").disabled).toBe(false);
        });

        it("counts two or more reports as one workbook", () => {
            renderCard();

            fireEvent.click(chip("Shifts"));
            fireEvent.click(chip("Accounting"));

            expect(cta("Download 2 reports (Excel)").disabled).toBe(false);
        });

        it("returns to disabled when the last report is unselected", () => {
            renderCard();

            fireEvent.click(chip("Shifts"));
            fireEvent.click(chip("Shifts"));

            expect(cta("Select reports").disabled).toBe(true);
        });
    });

    describe("month", () => {
        beforeEach(() => {
            jest.useFakeTimers();
            jest.setSystemTime(new Date(2026, 0, 15, 12, 0, 0));
        });

        afterEach(() => {
            jest.useRealTimers();
        });

        // Lets the popover's exit transition finish, so a closed popover is really gone.
        function flushTransitions(): void {
            act(() => {
                jest.runOnlyPendingTimers();
            });
        }

        it("renders no native month input and defaults to the previous calendar month", () => {
            const { container } = renderCard();

            expect(container.querySelector("input")).toBeNull();
            expect(screen.getByRole("button", { name: "Dec 2025" })).toBeTruthy();
        });

        it("picks a month in one click, closes the popover and updates the label", () => {
            renderCard();

            fireEvent.click(screen.getByRole("button", { name: "Dec 2025" }));
            fireEvent.click(screen.getByRole("button", { name: "Oct 2025" }));
            flushTransitions();

            expect(screen.queryByRole("button", { name: "Previous year" })).toBeNull();
            expect(screen.getByRole("button", { name: "Oct 2025" })).toBeTruthy();
        });

        it("disables months after the current one", () => {
            renderCard();

            fireEvent.click(screen.getByRole("button", { name: "Dec 2025" }));
            fireEvent.click(screen.getByRole("button", { name: "Next year" }));

            expect(asButton(screen.getByRole("button", { name: "Jan 2026" })).disabled).toBe(false);
            expect(asButton(screen.getByRole("button", { name: "Feb 2026" })).disabled).toBe(true);
            expect(asButton(screen.getByRole("button", { name: "Dec 2026" })).disabled).toBe(true);
        });

        it("keeps the selection when the month changes", () => {
            renderCard();
            fireEvent.click(chip("Purchase"));

            fireEvent.click(screen.getByRole("button", { name: "Dec 2025" }));
            fireEvent.click(screen.getByRole("button", { name: "Jun 2025" }));
            flushTransitions();

            expect(chip("Purchase").getAttribute("aria-pressed")).toBe("true");
        });

        it("requests the picked month", async () => {
            mDownload.mockResolvedValue({ blob: new Blob(["x"]), filename: "jun-25-shifts.xlsx" });
            renderCard();
            fireEvent.click(chip("Shifts"));
            fireEvent.click(screen.getByRole("button", { name: "Dec 2025" }));
            fireEvent.click(screen.getByRole("button", { name: "Jun 2025" }));
            flushTransitions();

            fireEvent.click(cta("Download Shifts"));

            await waitFor(() => expect(mBlob).toHaveBeenCalled());
            expect(mDownload).toHaveBeenCalledWith("branch-1", "2025-06", ["SHIFTS"]);
            await waitFor(() => expect(cta("Download Shifts").disabled).toBe(false));
        });
    });

    it("keeps the selection when the branch changes", () => {
        const { rerender } = renderCard();
        fireEvent.click(chip("Accounting"));

        rerender(<ReportsExportCard branchId="branch-2" role={StaffRoles.MANAGER}/>);

        expect(chip("Accounting").getAttribute("aria-pressed")).toBe("true");
    });

    it("requests the selection in canonical order and hands the blob to downloadBlob", async () => {
        const blob = new Blob(["PK"]);
        mDownload.mockResolvedValue({ blob, filename: "nov-26-reports.xlsx" });
        renderCard(StaffRoles.OWNER);
        fireEvent.click(chip("Business stats"));
        fireEvent.click(chip("Accounting"));
        fireEvent.click(chip("Shifts"));

        fireEvent.click(cta("Download 3 reports (Excel)"));

        await waitFor(() => expect(mBlob).toHaveBeenCalledWith(blob, "nov-26-reports.xlsx"));
        expect(mDownload).toHaveBeenCalledWith(
            "branch-1", previousCalendarMonth(new Date()), ["SHIFTS", "ACCOUNTING", "BUSINESS_STATS"],
        );
        await waitFor(() => expect(cta("Download 3 reports (Excel)").disabled).toBe(false));
    });

    it("shows a spinner and disables the button while the download is pending", async () => {
        let resolve: (value: ReportExportDownload) => void = () => undefined;
        mDownload.mockReturnValue(new Promise<ReportExportDownload>((r) => { resolve = r; }));
        renderCard();
        fireEvent.click(chip("Shifts"));

        fireEvent.click(cta("Download Shifts"));

        await waitFor(() => expect(screen.getByRole("progressbar")).toBeTruthy());
        expect(cta("Download Shifts").disabled).toBe(true);

        resolve({ blob: new Blob(["x"]), filename: "nov-26-shifts.xlsx" });
        await waitFor(() => expect(screen.queryByRole("progressbar")).toBeNull());
        expect(cta("Download Shifts").disabled).toBe(false);
    });

    it("shows the error inline and re-enables the button when the download fails", async () => {
        const alertSpy = jest.fn<void, [unknown?]>();
        window.alert = alertSpy;
        mDownload.mockRejectedValue(new Error("Business stats are owner-only"));
        renderCard();
        fireEvent.click(chip("Shifts"));

        fireEvent.click(cta("Download Shifts"));

        const alert = await screen.findByRole("alert");
        expect(alert.textContent).toBe("Business stats are owner-only");
        expect(mBlob).not.toHaveBeenCalled();
        expect(alertSpy).not.toHaveBeenCalled();
        expect(cta("Download Shifts").disabled).toBe(false);
    });
});
