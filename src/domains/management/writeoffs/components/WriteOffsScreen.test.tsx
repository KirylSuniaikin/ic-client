import { jest, describe, it, expect, beforeEach, beforeAll, afterEach } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { StaffRoles } from "../../../auth/types";
import type { IBranch } from "../../inventory/types";
import type { WriteOffMonthReportTO, WriteOffPickerTO, WriteOffReportGroupTO, WriteOffTO } from "../types";

// Factoryless jest.mock() — resolves to src/shared/api/__mocks__/management.ts
jest.mock("../../../../shared/api/management");

import {
    createWriteOff,
    deleteWriteOff,
    downloadBusinessSheet,
    fetchWriteOffMonths,
    fetchWriteOffPicker,
    fetchWriteOffReport,
} from "../../../../shared/api/management";
import { WriteOffsScreen } from "./WriteOffsScreen";

const mockFetchPicker = jest.mocked(fetchWriteOffPicker);
const mockFetchMonths = jest.mocked(fetchWriteOffMonths);
const mockFetchReport = jest.mocked(fetchWriteOffReport);
const mockCreate = jest.mocked(createWriteOff);
const mockDelete = jest.mocked(deleteWriteOff);
const mockDownload = jest.mocked(downloadBusinessSheet);

const branch: IBranch = {
    id: "branch-uuid",
    externalId: "ext-1",
    branchNo: 1,
    branchName: "Main",
    locale: "en",
    latitude: null,
    longitude: null,
};

function makeEntry(id: number, overrides: Partial<WriteOffTO> = {}): WriteOffTO {
    return {
        id,
        itemType: "PRODUCT",
        itemId: 41,
        itemName: `Item ${id}`,
        quantity: 500,
        unit: "GRAMS",
        reason: "SPOILAGE",
        reasonLabel: "Spoilage",
        reasonGroup: "WASTE",
        note: null,
        branchId: branch.id,
        branchName: "Main",
        staffId: 3,
        inputerName: "Ali",
        source: "MANUAL",
        recordedAt: "2026-12-01T13:05:00",
        createdAt: "2026-12-01T13:05:00",
        costMissingReason: null,
        deletable: true,
        ...overrides,
    };
}

function makeGroup(overrides: Partial<WriteOffReportGroupTO> = {}): WriteOffReportGroupTO {
    const entries = overrides.entries ?? [];
    return { staffId: 3, name: "Ali", entryCount: entries.length, totalCost: null, uncostedLines: 0, entries, ...overrides };
}

function makeReport(overrides: Partial<WriteOffMonthReportTO> = {}): WriteOffMonthReportTO {
    return {
        month: "2026-12",
        from: "2026-12-01",
        to: "2026-12-31",
        me: makeGroup({ entries: [makeEntry(1)] }),
        shop: makeGroup({ staffId: null, name: null, entries: [makeEntry(2, { inputerName: "Sara" })] }),
        others: [],
        ...overrides,
    };
}

function makePicker(): WriteOffPickerTO {
    return {
        items: [{ itemType: "PRODUCT", itemId: 41, displayName: "Mozzarella", category: null, unit: "GRAMS" }],
        reasons: [{ reason: "SPOILAGE", label: "Spoilage", group: "WASTE" }],
    };
}

function stubMatchMedia(isPhone: boolean): void {
    Object.defineProperty(window, "matchMedia", {
        writable: true,
        configurable: true,
        value: (query: string) => ({
            matches: isPhone,
            media: query,
            onchange: null,
            addListener: (): void => {},
            removeListener: (): void => {},
            addEventListener: (): void => {},
            removeEventListener: (): void => {},
            dispatchEvent: (): boolean => false,
        }),
    });
}

function renderScreen(role: StaffRoles | null = StaffRoles.COOK) {
    return render(<WriteOffsScreen open onClose={jest.fn<void, []>()} branch={branch} role={role} />);
}

async function waitForMonths(): Promise<void> {
    await waitFor(() => expect(screen.queryByTestId("write-off-skeletons")).toBeNull());
}

function addButton(): HTMLButtonElement {
    const button = screen.getByRole("button", { name: "Add" });
    if (!(button instanceof HTMLButtonElement)) throw new Error("not a button");
    return button;
}

async function openCurrentMonth(role: StaffRoles | null = StaffRoles.COOK): Promise<void> {
    renderScreen(role);
    await waitForMonths();
    await waitFor(() => expect(addButton().disabled).toBe(false));
    fireEvent.click(addButton());
    await screen.findByTestId("write-off-card-me");
}

beforeAll(() => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
    Reflect.deleteProperty(window, "matchMedia");
});

describe("WriteOffsScreen", () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockFetchPicker.mockResolvedValue(makePicker());
        mockFetchMonths.mockResolvedValue({ months: ["2026-12", "2026-10"] });
        mockFetchReport.mockResolvedValue(makeReport());
    });

    describe("month list", () => {
        it("shows skeletons while the months load", () => {
            mockFetchMonths.mockReturnValue(new Promise(() => {}));

            renderScreen();

            expect(screen.getByTestId("write-off-skeletons")).toBeTruthy();
        });

        it("lists only the months the server returns, newest first, titled like a report", async () => {
            renderScreen();
            await waitForMonths();

            const cards = screen.getAllByTestId(/^write-off-month-/);
            expect(cards.map(c => c.getAttribute("data-testid"))).toEqual(["write-off-month-2026-12", "write-off-month-2026-10"]);
            expect(screen.getByText("dec-26")).toBeTruthy();
            expect(screen.getByText("oct-26")).toBeTruthy();
            expect(screen.queryByText("nov-26")).toBeNull();
            expect(mockFetchMonths).toHaveBeenCalledWith("branch-uuid");
        });

        it("shows the same list to a cook as to a manager", async () => {
            renderScreen(StaffRoles.COOK);
            await waitForMonths();

            expect(screen.getAllByTestId(/^write-off-month-/)).toHaveLength(2);
            expect(screen.queryByText("Today")).toBeNull();
        });

        it("shows the load error when the months fail", async () => {
            mockFetchMonths.mockRejectedValue(new Error("HTTP 500"));

            renderScreen();

            expect((await screen.findByRole("alert")).textContent).toContain("Could not load spoilage reports: HTTP 500");
        });

        it("shows the item-list error when the picker fails and keeps Add entry away", async () => {
            mockFetchPicker.mockRejectedValue(new Error("HTTP 500"));

            await openCurrentMonth();

            expect(screen.getByRole("alert").textContent).toContain("Could not load the item list: HTTP 500");
            expect(screen.queryByRole("button", { name: "Add entry" })).toBeNull();
        });
    });

    describe("download icon", () => {
        it("is on each month card for the OWNER", async () => {
            renderScreen(StaffRoles.OWNER);
            await waitForMonths();

            expect(screen.getAllByRole("button", { name: /^Download/ })).toHaveLength(2);
            fireEvent.click(screen.getByRole("button", { name: "Download dec-26" }));
            await waitFor(() => expect(mockDownload).toHaveBeenCalledWith("2026-12", "2026-12", ["WRITE_OFFS"]));
        });

        it.each([StaffRoles.COOK, StaffRoles.MANAGER, StaffRoles.SUPER_MANAGER])("is absent for %s", async role => {
            renderScreen(role);
            await waitForMonths();

            expect(screen.queryByRole("button", { name: /^Download/ })).toBeNull();
        });
    });

    describe("Add", () => {
        it("is the topbar button and opens the current month's report for the selected branch", async () => {
            await openCurrentMonth();

            expect(mockFetchReport).toHaveBeenCalledWith("branch-uuid", "2026-12");
            expect(screen.queryByRole("button", { name: "New spoilage entry" })).toBeNull();
        });

        it("is disabled until the months have loaded", () => {
            mockFetchMonths.mockReturnValue(new Promise(() => {}));

            renderScreen();

            expect(addButton().disabled).toBe(true);
        });
    });

    describe("report cards", () => {
        it("gives a cook exactly Me (open) then Shop spoilage (closed), with counts and no BD", async () => {
            await openCurrentMonth(StaffRoles.COOK);

            const cards = screen.getAllByTestId(/^write-off-card-/);
            expect(cards.map(c => c.getAttribute("data-testid"))).toEqual(["write-off-card-me", "write-off-card-shop"]);
            expect(screen.getByText("Me · 1 entry")).toBeTruthy();
            expect(screen.getByText("Shop spoilage · 1 entry")).toBeTruthy();
            expect(screen.queryByText(/BD/)).toBeNull();
            expect(screen.getByTestId("write-off-row-1")).toBeTruthy();
            expect(screen.queryByTestId("write-off-row-2")).toBeNull();
        });

        it("gives a manager Me, Shop spoilage, then every other staff card, collapsed, with amounts", async () => {
            mockFetchReport.mockResolvedValue(makeReport({
                me: makeGroup({ totalCost: 12.34, entries: [makeEntry(1)] }),
                shop: makeGroup({ staffId: null, name: null, totalCost: 5, entries: [makeEntry(2)] }),
                others: [
                    makeGroup({ staffId: 8, name: "Omar", totalCost: 3.5, uncostedLines: 2, entries: [makeEntry(3)] }),
                    makeGroup({ staffId: 9, name: "Lina", totalCost: 1, entries: [makeEntry(4)] }),
                ],
            }));

            await openCurrentMonth(StaffRoles.MANAGER);

            const cards = screen.getAllByTestId(/^write-off-card-/);
            expect(cards.map(c => c.getAttribute("data-testid"))).toEqual([
                "write-off-card-me", "write-off-card-shop", "write-off-card-staff-8", "write-off-card-staff-9",
            ]);
            expect(screen.getByText("Me · 12.340 BD")).toBeTruthy();
            expect(screen.getByText("Shop spoilage · 5.000 BD")).toBeTruthy();
            expect(screen.getByText("Omar · 3.500 BD")).toBeTruthy();
            expect(screen.getByText("2 uncosted")).toBeTruthy();
            expect(screen.getByTestId("write-off-row-1")).toBeTruthy();
            expect(screen.queryByTestId("write-off-row-2")).toBeNull();
            expect(screen.queryByTestId("write-off-row-3")).toBeNull();
        });

        it("expands the shop card to a table with a Who column", async () => {
            await openCurrentMonth();

            fireEvent.click(screen.getByRole("button", { name: "Expand Shop spoilage · 1 entry" }));

            const row = await screen.findByTestId("write-off-row-2");
            expect(within(row).getByText("Sara")).toBeTruthy();
            expect(screen.getAllByRole("columnheader", { name: "Who" })).toHaveLength(1);
        });
    });

    describe("Add entry", () => {
        it("shows in the current month and records into the selected branch, then reloads the report", async () => {
            mockCreate.mockResolvedValue(makeEntry(9));
            await openCurrentMonth();
            mockFetchReport.mockClear();

            fireEvent.click(screen.getByRole("button", { name: "Add entry" }));
            const sheet = await screen.findByTestId("write-off-entry-sheet");
            fireEvent.keyDown(within(sheet).getByTestId("write-off-item-input"), { key: "ArrowDown" });
            fireEvent.click(screen.getByRole("option", { name: "Mozzarella" }));
            fireEvent.change(within(sheet).getByTestId("write-off-quantity"), { target: { value: "311" } });
            fireEvent.mouseDown(within(within(sheet).getByTestId("write-off-reason")).getByRole("combobox"));
            fireEvent.click(screen.getByRole("option", { name: "Spoilage" }));
            fireEvent.click(within(sheet).getByTestId("write-off-save"));

            await waitFor(() => expect(mockCreate).toHaveBeenCalledWith({
                itemType: "PRODUCT", itemId: 41, quantity: 311, reason: "SPOILAGE", note: null, branchId: "branch-uuid",
            }));
            await waitFor(() => expect(screen.queryByTestId("write-off-entry-sheet")).toBeNull());
            await waitFor(() => expect(mockFetchReport).toHaveBeenCalledWith("branch-uuid", "2026-12"));
        });

        it("is not offered in an older month", async () => {
            renderScreen();
            await waitForMonths();

            fireEvent.click(screen.getByTestId("write-off-month-2026-10"));
            await screen.findByTestId("write-off-card-me");

            expect(mockFetchReport).toHaveBeenCalledWith("branch-uuid", "2026-10");
            expect(screen.queryByRole("button", { name: "Add entry" })).toBeNull();
        });
    });

    describe("delete", () => {
        it("deletes after confirmation and reloads the report", async () => {
            mockDelete.mockResolvedValue(undefined);
            await openCurrentMonth();
            mockFetchReport.mockClear();

            fireEvent.click(within(screen.getByTestId("write-off-row-1")).getByRole("button", { name: "Delete spoilage entry" }));
            const sheet = await screen.findByTestId("delete-write-off-sheet");
            fireEvent.click(within(sheet).getByRole("button", { name: "Delete" }));

            await waitFor(() => expect(mockDelete).toHaveBeenCalledWith(1));
            await waitFor(() => expect(mockFetchReport).toHaveBeenCalledTimes(1));
        });

        it("keeps the row and shows the alert when delete is refused", async () => {
            mockDelete.mockRejectedValue(new Error("you don't have permission to change this"));
            await openCurrentMonth();

            fireEvent.click(within(screen.getByTestId("write-off-row-1")).getByRole("button", { name: "Delete spoilage entry" }));
            fireEvent.click(within(await screen.findByTestId("delete-write-off-sheet")).getByRole("button", { name: "Delete" }));

            await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("you don't have permission to change this"));
            expect(screen.getByTestId("write-off-row-1")).toBeTruthy();
        });

        it("offers no delete icon on a row that is not deletable", async () => {
            mockFetchReport.mockResolvedValue(makeReport({ me: makeGroup({ entries: [makeEntry(1, { deletable: false })] }) }));

            await openCurrentMonth();

            expect(within(screen.getByTestId("write-off-row-1")).queryByRole("button", { name: "Delete spoilage entry" })).toBeNull();
        });
    });

    describe.each([
        ["a desktop", false, ".MuiDialog-root"],
        ["a phone", true, ".MuiDrawer-root"],
    ])("on %s", (_name, isPhone, sheetSelector) => {
        it("keeps Add entry visible and opens the entry sheet in the right shell", async () => {
            stubMatchMedia(isPhone);
            await openCurrentMonth();

            fireEvent.click(screen.getByRole("button", { name: "Add entry" }));
            const sheet = await screen.findByTestId("write-off-entry-sheet");

            expect(sheet.closest(sheetSelector)).toBeTruthy();
        });

        it("opens the delete confirmation in the right shell", async () => {
            stubMatchMedia(isPhone);
            await openCurrentMonth();

            fireEvent.click(within(screen.getByTestId("write-off-row-1")).getByRole("button", { name: "Delete spoilage entry" }));
            const sheet = await screen.findByTestId("delete-write-off-sheet");

            expect(sheet.closest(sheetSelector)).toBeTruthy();
        });

        it("renders the report as a table inside a centred container", async () => {
            stubMatchMedia(isPhone);
            await openCurrentMonth();

            const table = within(screen.getByTestId("write-off-card-me")).getByRole("table", { name: "Spoilage entries" });

            expect(table.closest(".MuiTableContainer-root")).toBeTruthy();
            expect(table.closest(".MuiContainer-maxWidthMd")).toBeTruthy();
            ["Item", "Quantity", "Reason", "Date/time"].forEach(name =>
                expect(within(table).getByRole("columnheader", { name })).toBeTruthy());
        });
    });
});
