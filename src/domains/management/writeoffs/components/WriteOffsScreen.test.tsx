import { jest, describe, it, expect, beforeEach, beforeAll, afterEach } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { StaffRoles } from "../../../auth/types";
import type { IBranch } from "../../inventory/types";
import type { WriteOffMonthReportTO, WriteOffPickerTO, WriteOffTO } from "../types";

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

function makeReport(overrides: Partial<WriteOffMonthReportTO> = {}): WriteOffMonthReportTO {
    return {
        reportId: 11,
        month: "2026-12",
        from: "2026-12-01",
        to: "2026-12-31",
        showMoney: false,
        totalCost: null,
        uncostedLines: 0,
        entries: [makeEntry(1), makeEntry(2, { staffId: 4, inputerName: "Sara" })],
        entryCosts: {},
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
    await screen.findByTestId("write-off-report");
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

        it("shows each month's total to a manager when the server sends totals", async () => {
            mockFetchMonths.mockResolvedValue({ months: ["2026-12", "2026-10"], totals: { "2026-12": 0, "2026-10": 1063.636 } });

            renderScreen(StaffRoles.MANAGER);
            await waitForMonths();

            expect(screen.getByTestId("write-off-card-total-2026-10").textContent).toBe("1,063.636 BD");
            expect(screen.getByTestId("write-off-card-total-2026-12").textContent).toBe("0.000 BD");
        });

        it("shows no month totals when the server sends none", async () => {
            renderScreen(StaffRoles.COOK);
            await waitForMonths();

            expect(screen.queryByTestId(/^write-off-card-total-/)).toBeNull();
            expect(screen.queryByText(/BD/)).toBeNull();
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

    describe("report table", () => {
        const staffFood = { reason: "STAFF_FOOD", reasonLabel: "Staff Food", reasonGroup: "STAFF_MEALS" } as const;
        const managerReport = (): WriteOffMonthReportTO => makeReport({
            showMoney: true,
            totalCost: 21.84,
            uncostedLines: 1,
            entries: [
                makeEntry(1, { ...staffFood, itemName: "Margherita", recordedAt: "2026-12-04T10:00:00" }),
                makeEntry(2, { staffId: 8, inputerName: "Omar", recordedAt: "2026-12-03T10:00:00" }),
                makeEntry(3, { ...staffFood, staffId: 8, inputerName: "Omar", recordedAt: "2026-12-02T10:00:00" }),
                makeEntry(5, { recordedAt: "2026-12-02T09:00:00" }),
                makeEntry(4, { ...staffFood, staffId: 9, inputerName: "Lina", recordedAt: "2026-12-01T10:00:00" }),
                makeEntry(6, {
                    ...staffFood, staffId: 8, inputerName: "Omar",
                    costMissingReason: "PRODUCT_PRICE_MISSING", recordedAt: "2026-12-01T08:00:00",
                }),
            ],
            entryCosts: { "1": 12.34, "2": 3, "3": 3.5, "5": 2, "4": 1 },
        });

        const rowIds = (): (string | null)[] =>
            screen.queryAllByTestId(/^write-off-row-/).map(row => row.getAttribute("data-testid"));
        // The filters live in the column headers: a click opens the column's popover.
        const openHeader = (name: string): void => {
            fireEvent.click(screen.getByRole("button", { name }));
        };
        const closePopover = (): void => {
            const layers = screen.getAllByRole("presentation");
            fireEvent.keyDown(layers[layers.length - 1], { key: "Escape" });
        };
        /** The open checklist offers exactly these options. */
        const expectCheckboxes = (labels: string[]): void => {
            expect(screen.getAllByRole("checkbox")).toHaveLength(labels.length);
            labels.forEach(name => expect(screen.getByRole("checkbox", { name })).toBeTruthy());
        };
        const tick = (header: string, label: string): void => {
            openHeader(header);
            fireEvent.click(screen.getByRole("checkbox", { name: label }));
            closePopover();
        };
        const searchItem = (text: string): void => {
            openHeader("Filter by item");
            fireEvent.change(screen.getByRole("textbox", { name: "Search item" }), { target: { value: text } });
            closePopover();
        };
        const totalText = (): string | null => screen.getByTestId("write-off-total-row").textContent;

        it("gives a cook one table of the entries served, with no BD", async () => {
            await openCurrentMonth(StaffRoles.COOK);

            expect(rowIds()).toEqual(["write-off-row-2", "write-off-row-1"]);
            expect(screen.queryByTestId("write-off-summary")).toBeNull();
            expect(screen.queryByText(/BD/)).toBeNull();
            expect(screen.queryByRole("columnheader", { name: "Cost (BD)" })).toBeNull();
            expect(screen.queryByTestId("write-off-total-row")).toBeNull();
            expect(within(screen.getByTestId("write-off-row-2")).getByText("Sara")).toBeTruthy();
        });

        it("puts the item, reason and inputer filters in the column headers", async () => {
            await openCurrentMonth(StaffRoles.COOK);

            expect(screen.getByRole("button", { name: "Filter by item" })).toBeTruthy();
            expect(screen.getByRole("button", { name: "Filter by reason" })).toBeTruthy();
            expect(screen.getByRole("button", { name: "Filter by inputer" })).toBeTruthy();
            expect(screen.queryByRole("button", { name: "Show filters" })).toBeNull();
        });

        it("offers in the header checklists only the people and reasons the month has", async () => {
            stubMatchMedia(true);
            await openCurrentMonth(StaffRoles.COOK);

            openHeader("Filter by inputer");
            expectCheckboxes(["Ali", "Sara"]);
            closePopover();
            openHeader("Filter by reason");
            expectCheckboxes(["Spoilage"]);
        });

        it("gives a manager every entry newest first, costs and the month total", async () => {
            mockFetchReport.mockResolvedValue(managerReport());

            await openCurrentMonth(StaffRoles.MANAGER);

            expect(rowIds()).toEqual([
                "write-off-row-1", "write-off-row-2", "write-off-row-3", "write-off-row-5", "write-off-row-4", "write-off-row-6",
            ]);
            expect(screen.queryByTestId("write-off-summary")).toBeNull();
            expect(within(screen.getByTestId("write-off-row-1")).getByText("12.340")).toBeTruthy();
            expect(within(screen.getByTestId("write-off-row-6")).getByText("uncosted")).toBeTruthy();
            expect(within(screen.getByTestId("write-off-total-row")).getByText("21.840")).toBeTruthy();
        });

        it("shows what one person's entries cost when a manager filters by that person", async () => {
            mockFetchReport.mockResolvedValue(managerReport());
            await openCurrentMonth(StaffRoles.MANAGER);
            openHeader("Filter by inputer");
            expectCheckboxes(["Ali", "Lina", "Omar"]);
            closePopover();

            tick("Filter by inputer", "Omar");

            expect(rowIds()).toEqual(["write-off-row-2", "write-off-row-3", "write-off-row-6"]);
            expect(within(screen.getByTestId("write-off-total-row")).getByText("6.500")).toBeTruthy();
            expect(screen.getByRole("button", { name: "Filter by inputer" }).getAttribute("data-active")).toBe("true");
        });

        it("adds up several people picked in the inputer filter", async () => {
            mockFetchReport.mockResolvedValue(managerReport());
            await openCurrentMonth(StaffRoles.MANAGER);

            tick("Filter by inputer", "Omar");
            tick("Filter by inputer", "Lina");

            expect(rowIds()).toEqual(["write-off-row-2", "write-off-row-3", "write-off-row-4", "write-off-row-6"]);
            expect(totalText()).toContain("7.500");
        });

        it("stacks the reason and item filters on top of the person and clears them all at once", async () => {
            mockFetchReport.mockResolvedValue(managerReport());
            await openCurrentMonth(StaffRoles.MANAGER);

            tick("Filter by inputer", "Omar");
            tick("Filter by reason", "Staff Food");
            expect(rowIds()).toEqual(["write-off-row-3", "write-off-row-6"]);
            expect(totalText()).toContain("3.500");

            fireEvent.click(screen.getByTestId("write-off-clear-filters"));
            expect(rowIds()).toHaveLength(6);

            searchItem("margh");
            expect(rowIds()).toEqual(["write-off-row-1"]);

            searchItem("no such item");
            expect(rowIds()).toEqual([]);
            expect(screen.getByTestId("write-off-empty").textContent).toContain("No entries match the filters");
            // The headers stay, so the filter that emptied the table can still be changed.
            expect(screen.getByRole("button", { name: "Filter by item" })).toBeTruthy();

            fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
            expect(rowIds()).toHaveLength(6);
            expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull();
        });

        it("sorts by cost biggest first, then smallest first, then back to newest first, uncosted last", async () => {
            mockFetchReport.mockResolvedValue(managerReport());
            await openCurrentMonth(StaffRoles.MANAGER);

            openHeader("Cost (BD)");
            expect(rowIds()).toEqual([
                "write-off-row-1", "write-off-row-3", "write-off-row-2", "write-off-row-5", "write-off-row-4", "write-off-row-6",
            ]);
            openHeader("Cost (BD)");
            expect(rowIds()).toEqual([
                "write-off-row-4", "write-off-row-5", "write-off-row-2", "write-off-row-3", "write-off-row-1", "write-off-row-6",
            ]);
            expect(totalText()).toContain("21.840");
            openHeader("Cost (BD)");
            expect(rowIds()[0]).toBe("write-off-row-1");
            expect(rowIds()[5]).toBe("write-off-row-6");
        });

        it("sorts item names A to Z from the item header's popover", async () => {
            mockFetchReport.mockResolvedValue(managerReport());
            await openCurrentMonth(StaffRoles.MANAGER);

            openHeader("Filter by item");
            fireEvent.click(screen.getByTestId("sort-asc"));
            closePopover();

            expect(rowIds()[rowIds().length - 1]).toBe("write-off-row-1"); // "Margherita" after every "Item n"
        });

        it("says No entries when the month has none", async () => {
            mockFetchReport.mockResolvedValue(makeReport({ reportId: null, entries: [] }));

            await openCurrentMonth(StaffRoles.COOK);

            expect(screen.getByTestId("write-off-empty").textContent).toBe("No entries");
        });

        it("is headed with the report's server-built name, falling back to the month while it has none", async () => {
            mockFetchReport.mockResolvedValue(makeReport({ title: "dec-26-BH-HID-andrew" }));

            await openCurrentMonth(StaffRoles.COOK);

            expect(await screen.findByText("dec-26-BH-HID-andrew")).toBeTruthy();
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
            await waitFor(() => expect(mockFetchMonths).toHaveBeenCalledTimes(2));
        });

        it("is not offered in an older month", async () => {
            renderScreen();
            await waitForMonths();

            fireEvent.click(screen.getByTestId("write-off-month-2026-10"));
            await screen.findByTestId("write-off-report");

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
            mockFetchReport.mockResolvedValue(makeReport({ entries: [makeEntry(1, { deletable: false })] }));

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

        it("renders the report as one full-width table with the filters in its headers", async () => {
            stubMatchMedia(isPhone);
            await openCurrentMonth();

            const table = within(screen.getByTestId("write-off-report")).getByRole("table", { name: "Spoilage entries" });

            expect(table.closest(".MuiTableContainer-root")).toBeTruthy();
            expect(table.closest(".MuiContainer-root")).toBeNull();
            ["Weight/Unit", "Date"].forEach(name =>
                expect(within(table).getByRole("columnheader", { name })).toBeTruthy());
            ["Filter by item", "Filter by reason", "Filter by inputer"].forEach(name =>
                expect(within(table).getByRole("button", { name })).toBeTruthy());
        });
    });
});
