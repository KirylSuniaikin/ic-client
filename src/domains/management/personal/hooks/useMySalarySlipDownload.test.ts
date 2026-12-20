import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { act, renderHook } from "@testing-library/react";
import { downloadMySalarySlip } from "../../../../shared/api/management";
import { useMySalarySlipDownload } from "./useMySalarySlipDownload";

jest.mock("../../../../shared/api/management");

let mockIsNativePlatform = false;
jest.mock("@capacitor/core", () => ({
    Capacitor: { isNativePlatform: (): boolean => mockIsNativePlatform },
}));

const mockSaveBlob = jest.fn<void, [Blob, string]>();
jest.mock("../../discipline/utils/downloadBlob", () => ({
    downloadBlob: (blob: Blob, filename: string): void => mockSaveBlob(blob, filename),
}));

const mockDownload = jest.mocked(downloadMySalarySlip);

beforeEach(() => {
    mockDownload.mockReset();
    mockSaveBlob.mockReset();
    mockIsNativePlatform = false;
});

describe("useMySalarySlipDownload", () => {
    it("downloads the slip and saves the blob", async () => {
        const blob = new Blob(["pdf"]);
        mockDownload.mockResolvedValue({ blob, filename: "slip.pdf" });
        const { result } = renderHook(() => useMySalarySlipDownload());

        await act(async () => { await result.current.download("2026-11"); });

        expect(mockDownload).toHaveBeenCalledWith("2026-11");
        expect(mockSaveBlob).toHaveBeenCalledWith(blob, "slip.pdf");
        expect(result.current.downloading).toBeNull();
        expect(result.current.error).toBeNull();
    });

    it("exposes the friendly error on failure and clears it on the next attempt", async () => {
        mockDownload.mockRejectedValueOnce(new Error("boom"));
        const { result } = renderHook(() => useMySalarySlipDownload());

        await act(async () => { await result.current.download("2026-11"); });
        expect(result.current.error).toBe("Could not download the salary slip. Please try again.");
        expect(mockSaveBlob).not.toHaveBeenCalled();

        mockDownload.mockResolvedValueOnce({ blob: new Blob(["x"]), filename: "a.pdf" });
        await act(async () => { await result.current.download("2026-11"); });
        expect(result.current.error).toBeNull();
    });

    it("reports canDownload false in the Capacitor shell", () => {
        mockIsNativePlatform = true;
        const { result } = renderHook(() => useMySalarySlipDownload());

        expect(result.current.canDownload).toBe(false);
    });
});
