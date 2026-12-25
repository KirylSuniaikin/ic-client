import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { downloadMySalarySlip, fetchMySalarySlips } from "../../../../shared/api/management";
import MySalarySlipsSheet from "./MySalarySlipsSheet";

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

const SLIPS = [
    { yearMonth: "2026-11", issuedAt: "2026-12-01T10:00:00Z" },
    { yearMonth: "2026-10", issuedAt: "2026-11-02T10:00:00Z" },
];

// jsdom has no matchMedia, so useMediaQuery reads false (= desktop) unless a test installs one.
function stubMatchMedia(matches: boolean): void {
    Object.defineProperty(window, "matchMedia", {
        writable: true,
        configurable: true,
        value: (query: string) => ({
            matches, media: query, onchange: null,
            addListener: (): void => {}, removeListener: (): void => {},
            addEventListener: (): void => {}, removeEventListener: (): void => {},
            dispatchEvent: (): boolean => false,
        }),
    });
}

beforeEach(() => {
    mockIsNativePlatform = false;
    mockFetch.mockReset();
    mockDownload.mockReset();
    mockSaveBlob.mockReset();
});

afterEach(() => {
    Reflect.deleteProperty(window, "matchMedia");
});

describe("MySalarySlipsSheet", () => {
    it("fetches nothing while closed", () => {
        render(<MySalarySlipsSheet open={false} onClose={jest.fn()} />);

        expect(mockFetch).not.toHaveBeenCalled();
    });

    it("lists the issued slips as month labels, in the order given", async () => {
        mockFetch.mockResolvedValue(SLIPS);
        render(<MySalarySlipsSheet open onClose={jest.fn()} />);

        expect(await screen.findByText("November 2026")).toBeTruthy();
        expect(screen.getByText("October 2026")).toBeTruthy();
        expect(screen.getAllByText(/^Issued /)).toHaveLength(2);
    });

    it("shows a loading indicator while fetching", () => {
        mockFetch.mockReturnValue(new Promise(() => undefined));
        render(<MySalarySlipsSheet open onClose={jest.fn()} />);

        expect(screen.getByRole("progressbar")).toBeTruthy();
        expect(screen.queryByText("No salary slips yet")).toBeNull();
    });

    it("shows the empty message for an empty list", async () => {
        mockFetch.mockResolvedValue([]);
        render(<MySalarySlipsSheet open onClose={jest.fn()} />);

        expect(await screen.findByText("No salary slips yet")).toBeTruthy();
        expect(screen.queryByRole("alert")).toBeNull();
    });

    it("shows a real fetch error instead of the empty message", async () => {
        mockFetch.mockRejectedValue(new Error("HTTP 500"));
        render(<MySalarySlipsSheet open onClose={jest.fn()} />);

        expect((await screen.findByRole("alert")).textContent).toContain("HTTP 500");
        expect(screen.queryByText("No salary slips yet")).toBeNull();
    });

    it("downloads the chosen month and saves it under the server filename", async () => {
        mockFetch.mockResolvedValue(SLIPS);
        const blob = new Blob(["%PDF-"], { type: "application/pdf" });
        mockDownload.mockResolvedValue({ blob, filename: "Salary_Slip_Casey_Nov2026.pdf" });
        render(<MySalarySlipsSheet open onClose={jest.fn()} />);

        fireEvent.click(await screen.findByRole("button", { name: "Download November 2026 salary slip" }));

        await waitFor(() => expect(mockSaveBlob).toHaveBeenCalledWith(blob, "Salary_Slip_Casey_Nov2026.pdf"));
        expect(mockDownload).toHaveBeenCalledWith("2026-11");
    });

    it("shows an error and saves nothing when the download fails", async () => {
        mockFetch.mockResolvedValue(SLIPS);
        mockDownload.mockRejectedValue(new Error("HTTP 404"));
        jest.spyOn(console, "error").mockImplementation(() => undefined);
        render(<MySalarySlipsSheet open onClose={jest.fn()} />);

        fireEvent.click(await screen.findByRole("button", { name: "Download November 2026 salary slip" }));

        expect((await screen.findByRole("alert")).textContent).toContain("Could not download");
        expect(mockSaveBlob).not.toHaveBeenCalled();
    });

    it("hides the download buttons inside the Capacitor native shell but still lists the months", async () => {
        mockIsNativePlatform = true;
        mockFetch.mockResolvedValue(SLIPS);
        render(<MySalarySlipsSheet open onClose={jest.fn()} />);

        expect(await screen.findByText("November 2026")).toBeTruthy();
        expect(screen.queryByRole("button", { name: /Download/ })).toBeNull();
    });

    it("renders a centred dialog on desktop and a bottom sheet on a phone", async () => {
        mockFetch.mockResolvedValue(SLIPS);
        stubMatchMedia(false);
        const desktop = render(<MySalarySlipsSheet open onClose={jest.fn()} />);
        expect(document.querySelector(".MuiDialog-root")).toBeTruthy();
        expect(await screen.findByText("November 2026")).toBeTruthy();
        desktop.unmount();

        stubMatchMedia(true);
        render(<MySalarySlipsSheet open onClose={jest.fn()} />);
        expect(document.querySelector(".MuiDrawer-paperAnchorBottom")).toBeTruthy();
        expect(await screen.findByText("November 2026")).toBeTruthy();
    });
    describe("opened from a notification (openMonth)", () => {
        const blob = new Blob(["%PDF-"], { type: "application/pdf" });

        it("opens that month's slip once the list has it, and marks its row", async () => {
            mockFetch.mockResolvedValue(SLIPS);
            mockDownload.mockResolvedValue({ blob, filename: "Salary_Slip_Casey_Oct2026.pdf" });
            render(<MySalarySlipsSheet open onClose={jest.fn()} openMonth="2026-10" />);

            await waitFor(() => expect(mockSaveBlob).toHaveBeenCalledWith(blob, "Salary_Slip_Casey_Oct2026.pdf"));
            expect(mockDownload).toHaveBeenCalledTimes(1);
            expect(mockDownload).toHaveBeenCalledWith("2026-10");
            expect(screen.getByTestId("my-salary-slip-2026-10").dataset.linked).toBe("true");
            expect(screen.getByTestId("my-salary-slip-2026-11").dataset.linked).toBeUndefined();
        });

        it("does not open it again on a re-render", async () => {
            mockFetch.mockResolvedValue(SLIPS);
            mockDownload.mockResolvedValue({ blob, filename: "a.pdf" });
            const { rerender } = render(<MySalarySlipsSheet open onClose={jest.fn()} openMonth="2026-10" />);
            await waitFor(() => expect(mockSaveBlob).toHaveBeenCalled());

            rerender(<MySalarySlipsSheet open onClose={jest.fn()} openMonth="2026-10" />);

            expect(mockDownload).toHaveBeenCalledTimes(1);
        });

        it("falls back to the plain list when that month was not issued", async () => {
            mockFetch.mockResolvedValue(SLIPS);
            render(<MySalarySlipsSheet open onClose={jest.fn()} openMonth="2025-01" />);

            expect(await screen.findByText("November 2026")).toBeTruthy();
            expect(mockDownload).not.toHaveBeenCalled();
            expect(document.querySelector("[data-linked]")).toBeNull();
        });

        it("only marks the row where a file cannot be opened", async () => {
            mockIsNativePlatform = true;
            mockFetch.mockResolvedValue(SLIPS);
            render(<MySalarySlipsSheet open onClose={jest.fn()} openMonth="2026-10" />);

            expect(await screen.findByText("October 2026")).toBeTruthy();
            expect(screen.getByTestId("my-salary-slip-2026-10").dataset.linked).toBe("true");
            expect(mockDownload).not.toHaveBeenCalled();
        });
    });
});
