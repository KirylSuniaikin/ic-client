import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { downloadMySalarySlip, fetchMySalarySlips } from "../../../../shared/api/management";
import LatestSalarySlipCard from "./LatestSalarySlipCard";

jest.mock("../../../../shared/api/management");

let mockIsNativePlatform = false;
jest.mock("@capacitor/core", () => ({
    Capacitor: { isNativePlatform: (): boolean => mockIsNativePlatform },
}));

const mockSaveBlob = jest.fn<void, [Blob, string]>();
jest.mock("../../discipline/utils/downloadBlob", () => ({
    downloadBlob: (blob: Blob, filename: string): void => mockSaveBlob(blob, filename),
}));

const mockFetch = jest.mocked(fetchMySalarySlips);
const mockDownload = jest.mocked(downloadMySalarySlip);

beforeEach(() => {
    mockFetch.mockReset();
    mockDownload.mockReset();
    mockSaveBlob.mockReset();
    mockIsNativePlatform = false;
});

describe("LatestSalarySlipCard", () => {
    it("renders nothing while loading", () => {
        mockFetch.mockReturnValue(new Promise(() => {}));

        const { container } = render(<LatestSalarySlipCard />);

        expect(container.firstChild).toBeNull();
    });

    it("is hidden when no slip was issued", async () => {
        mockFetch.mockResolvedValue([]);

        const { container } = render(<LatestSalarySlipCard />);

        await waitFor(() => expect(mockFetch).toHaveBeenCalled());
        await waitFor(() => expect(container.firstChild).toBeNull());
    });

    it("picks the slip issued last, whatever order the server sends", async () => {
        mockFetch.mockResolvedValue([
            { yearMonth: "2026-10", issuedAt: "2026-11-02T10:00:00Z" },
            { yearMonth: "2026-11", issuedAt: "2026-12-01T10:00:00Z" },
            { yearMonth: "2026-09", issuedAt: "2026-10-02T10:00:00Z" },
        ]);

        render(<LatestSalarySlipCard />);

        expect(await screen.findByText("November 2026")).toBeTruthy();
        expect(screen.getByText("Issued Dec 1, 2026")).toBeTruthy();
        expect(screen.queryByText("October 2026")).toBeNull();
    });

    it("downloads the latest slip", async () => {
        mockFetch.mockResolvedValue([{ yearMonth: "2026-11", issuedAt: "2026-12-01T10:00:00Z" }]);
        const blob = new Blob(["pdf"]);
        mockDownload.mockResolvedValue({ blob, filename: "slip.pdf" });

        render(<LatestSalarySlipCard />);
        fireEvent.click(await screen.findByRole("button", { name: "Download November 2026 salary slip" }));

        await waitFor(() => expect(mockSaveBlob).toHaveBeenCalledWith(blob, "slip.pdf"));
        expect(mockDownload).toHaveBeenCalledWith("2026-11");
    });

    it("shows the friendly error when the download fails", async () => {
        mockFetch.mockResolvedValue([{ yearMonth: "2026-11", issuedAt: "2026-12-01T10:00:00Z" }]);
        mockDownload.mockRejectedValue(new Error("boom"));

        render(<LatestSalarySlipCard />);
        fireEvent.click(await screen.findByRole("button", { name: /Download November 2026/ }));

        expect((await screen.findByRole("alert")).textContent).toBe("Could not download the salary slip. Please try again.");
    });

    it("has no Download button in the Capacitor shell", async () => {
        mockIsNativePlatform = true;
        mockFetch.mockResolvedValue([{ yearMonth: "2026-11", issuedAt: "2026-12-01T10:00:00Z" }]);

        render(<LatestSalarySlipCard />);

        await screen.findByText("November 2026");
        expect(screen.queryByRole("button", { name: /Download/ })).toBeNull();
    });

    it("opens the all-slips sheet", async () => {
        mockFetch.mockResolvedValue([{ yearMonth: "2026-11", issuedAt: "2026-12-01T10:00:00Z" }]);

        render(<LatestSalarySlipCard />);
        fireEvent.click(await screen.findByRole("button", { name: "All slips ›" }));

        expect(await screen.findByTestId("my-salary-slips-sheet")).toBeTruthy();
    });

    it("shows an inline error and stays visible when the load fails", async () => {
        mockFetch.mockRejectedValue(new Error("HTTP 500"));

        render(<LatestSalarySlipCard />);

        expect((await screen.findByRole("alert")).textContent).toBe("Could not load salary slips: HTTP 500");
        expect(screen.getByTestId("latest-salary-slip-card")).toBeTruthy();
    });
});
