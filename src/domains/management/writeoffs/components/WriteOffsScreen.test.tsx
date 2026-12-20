import { jest, describe, it, expect, beforeEach, beforeAll, afterEach } from "@jest/globals";
import React from "react";
import { act, render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { StaffRoles } from "../../../auth/types";
import type { IBranch } from "../../inventory/types";
import type { WriteOffEntriesQuery, WriteOffPickerTO, WriteOffReportEntriesTO, WriteOffTO } from "../types";

// Factoryless jest.mock() — resolves to src/shared/api/__mocks__/management.ts
jest.mock("../../../../shared/api/management");

import {
    createWriteOff,
    deleteWriteOff,
    downloadBusinessSheet,
    fetchWriteOffMonths,
    fetchWriteOffPicker,
    fetchWriteOffReportEntries,
} from "../../../../shared/api/management";
import { WriteOffsScreen } from "./WriteOffsScreen";
import { ManagementBranchScopeProvider } from "../../_shared/context/ManagementBranchScope";
import { closeSheetList, openSheetList, pickSheetOption, sheetOverviewShown } from "../../_shared/components/filterSheetTestHelpers";

const mockFetchPicker = jest.mocked(fetchWriteOffPicker);
const mockFetchMonths = jest.mocked(fetchWriteOffMonths);
const mockFetchReport = jest.mocked(fetchWriteOffReportEntries);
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

function makeReport(overrides: Partial<WriteOffReportEntriesTO> = {}): WriteOffReportEntriesTO {
    return {
        reportId: 11,
        month: "2026-12",
        from: "2026-12-01",
        to: "2026-12-31",
        showMoney: false,
        entries: [makeEntry(2, { staffId: 4, inputerName: "Sara" }), makeEntry(1)],
        entryCosts: {},
        page: 0,
        size: 50,
        totalElements: 2,
        hasMore: false,
        totalCost: null,
        uncostedLines: 0,
        inputerOptions: [{ key: "staff-3", label: "Ali" }, { key: "staff-4", label: "Sara" }],
        reasonOptions: [{ key: "SPOILAGE", label: "Spoilage" }],
        ...overrides,
    };
}

/** What the table last asked the server for. */
function lastQuery(): WriteOffEntriesQuery {
    const calls = mockFetchReport.mock.calls;
    return calls[calls.length - 1][2];
}

const FIRST_PAGE = { page: 0, size: 50 };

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

        it("titles each card with the report name the server sends, the bare month where it sends none", async () => {
            mockFetchMonths.mockResolvedValue({ months: ["2026-12", "2026-10"], titles: { "2026-12": "dec-26-bh-al-hidd" } });

            renderScreen();
            await waitForMonths();

            expect(screen.getByText("dec-26-bh-al-hidd")).toBeTruthy();
            expect(screen.getByText("oct-26")).toBeTruthy();
            expect(screen.queryByText("dec-26")).toBeNull();
        });

        it("opens a month from anywhere on its card, by click or by Enter, with a chevron and no edit button", async () => {
            renderScreen();
            await waitForMonths();

            const card = screen.getByRole("button", { name: "Open oct-26" });
            expect(within(card).getByTestId("ChevronRightRoundedIcon")).toBeTruthy();
            expect(within(card).queryByRole("button", { name: /edit/i })).toBeNull();
            fireEvent.keyDown(card, { key: "Enter" });
            await screen.findByTestId("write-off-report");

            expect(mockFetchReport).toHaveBeenCalledWith("branch-uuid", "2026-10", expect.objectContaining(FIRST_PAGE));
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
            // The download is the icon's own: it does not open the month under it.
            expect(mockFetchReport).not.toHaveBeenCalled();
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

            expect(mockFetchReport).toHaveBeenCalledWith("branch-uuid", "2026-12", expect.objectContaining(FIRST_PAGE));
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
        const OPTIONS = {
            inputerOptions: [
                { key: "staff-3", label: "Ali" }, { key: "staff-9", label: "Lina" }, { key: "staff-8", label: "Omar" },
            ],
            reasonOptions: [{ key: "SPOILAGE", label: "Spoilage" }, { key: "STAFF_FOOD", label: "Staff Food" }],
        };
        const managerReport = (): WriteOffReportEntriesTO => makeReport({
            showMoney: true,
            totalCost: 21.84,
            uncostedLines: 1,
            totalElements: 6,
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
            ...OPTIONS,
        });
        /** The server's answer for Omar's entries: what the table shows once that filter is sent. */
        const omarReport = (): WriteOffReportEntriesTO => makeReport({
            showMoney: true,
            totalCost: 6.5,
            uncostedLines: 1,
            totalElements: 3,
            entries: managerReport().entries.filter(e => e.staffId === 8),
            entryCosts: { "2": 3, "3": 3.5 },
            ...OPTIONS,
        });

        const rowIds = (): (string | null)[] =>
            screen.queryAllByTestId(/^write-off-row-/).map(row => row.getAttribute("data-testid"));
        // Column headers sort on click.
        const clickHeader = (name: string): void => {
            fireEvent.click(screen.getByRole("button", { name }));
        };
        /** The filters are pills in the bar above the table: "+ Person" opens a menu of the month's people. */
        const openPill = (label: string): void => {
            fireEvent.click(screen.getByRole("button", { name: new RegExp(`^(Filter by ${label}|${label}: )`) }));
        };
        /** "All", then the ticks the open pill menu offers. */
        const menuOptions = (): string[] => [...screen.getAllByRole("menuitem"), ...screen.getAllByRole("menuitemcheckbox")]
            .map(item => item.textContent ?? "");
        const closeMenu = async (): Promise<void> => {
            fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
            await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
        };
        /** Ticks one option in a pill's menu (which stays open for more), then closes it. */
        const pick = async (label: string, option: string): Promise<void> => {
            openPill(label);
            fireEvent.click(screen.getByRole("menuitemcheckbox", { name: option }));
            await closeMenu();
        };
        const searchItem = (text: string): void => {
            fireEvent.change(screen.getByRole("textbox", { name: "Search item" }), { target: { value: text } });
        };
        it("gives a cook one table of the entries served, in the server's order, with no BD", async () => {
            await openCurrentMonth(StaffRoles.COOK);

            expect(rowIds()).toEqual(["write-off-row-2", "write-off-row-1"]);
            expect(lastQuery()).toEqual({ ...FIRST_PAGE, sort: null, inputers: [], reasons: [], item: "" });
            expect(screen.queryByText(/BD/)).toBeNull();
            expect(screen.queryByRole("columnheader", { name: "Cost (BD)" })).toBeNull();
            expect(screen.queryByTestId("write-off-total-row")).toBeNull();
            expect(within(screen.getByTestId("write-off-row-2")).getByText("Sara")).toBeTruthy();
        });

        it("puts an item search and Person and Reason pills above the table, with the count, and no filters in the headers", async () => {
            mockFetchReport.mockResolvedValue(makeReport({ hasMore: true, totalElements: 9 }));
            await openCurrentMonth(StaffRoles.MANAGER);

            expect(screen.getByRole("textbox", { name: "Search item" })).toBeTruthy();
            expect(screen.getByRole("button", { name: "Filter by Person" }).textContent).toBe("+ Person");
            expect(screen.getByRole("button", { name: "Filter by Reason" }).textContent).toBe("+ Reason");
            expect(screen.getByTestId("table-filter-count").textContent).toBe("2 of 9");
            expect(screen.queryByRole("button", { name: "Clear" })).toBeNull();
            expect(screen.queryByRole("button", { name: "Filter & sort" })).toBeNull();
            ["Filter by item", "Filter by reason", "Filter by inputer"].forEach(name =>
                expect(screen.queryByRole("button", { name })).toBeNull());
        });

        it("gives a cook no filter bar: no item search, no Person or Reason pill, no count", async () => {
            mockFetchReport.mockResolvedValue(makeReport({ hasMore: true, totalElements: 9 }));
            await openCurrentMonth(StaffRoles.COOK);

            expect(rowIds()).toEqual(["write-off-row-2", "write-off-row-1"]);
            expect(screen.queryByRole("textbox", { name: "Search item" })).toBeNull();
            expect(screen.queryByRole("button", { name: "Filter by Person" })).toBeNull();
            expect(screen.queryByRole("button", { name: "Filter by Reason" })).toBeNull();
            expect(screen.queryByTestId("table-filter-count")).toBeNull();
            expect(lastQuery()).toEqual({ ...FIRST_PAGE, sort: null, inputers: [], reasons: [], item: "" });
        });

        it("still lets a cook sort by a column header", async () => {
            await openCurrentMonth(StaffRoles.COOK);

            fireEvent.click(screen.getByRole("button", { name: "Item" }));

            await waitFor(() => expect(lastQuery()).toEqual(expect.objectContaining({ sort: { column: "item", dir: "asc" } })));
        });

        it("offers in the pills the whole month's people and reasons, not only the loaded rows", async () => {
            mockFetchReport.mockResolvedValue(makeReport({ inputerOptions: [...makeReport().inputerOptions, { key: "name-Zed", label: "Zed" }] }));
            await openCurrentMonth(StaffRoles.MANAGER);

            openPill("Person");
            expect(menuOptions()).toEqual(["All", "Ali", "Sara", "Zed"]);
            await closeMenu();
            openPill("Reason");
            expect(menuOptions()).toEqual(["All", "Spoilage"]);
        });

        it("gives a manager the entries, costs and the server's month total", async () => {
            mockFetchReport.mockResolvedValue(managerReport());

            await openCurrentMonth(StaffRoles.MANAGER);

            expect(rowIds()).toEqual([
                "write-off-row-1", "write-off-row-2", "write-off-row-3", "write-off-row-5", "write-off-row-4", "write-off-row-6",
            ]);
            expect(within(screen.getByTestId("write-off-row-1")).getByText("12.340")).toBeTruthy();
            expect(within(screen.getByTestId("write-off-row-6")).getByText("uncosted")).toBeTruthy();
            // One total, in the top bar, and no total row under the table.
            expect(screen.getAllByTestId("table-total").map(t => t.textContent)).toEqual(["21.840 BD"]);
            expect(within(screen.getByRole("banner")).getByTestId("table-total")).toBeTruthy();
            expect(screen.queryByTestId("write-off-total-row")).toBeNull();
            expect(screen.getByTestId("table-filter-count").textContent).toBe("6 of 6");
        });

        it("shows a cook no total in the top bar", async () => {
            await openCurrentMonth(StaffRoles.COOK);

            expect(screen.queryByTestId("table-total")).toBeNull();
        });

        it("asks the server for one person's entries from the first page and shows their total", async () => {
            mockFetchReport.mockResolvedValue(managerReport());
            await openCurrentMonth(StaffRoles.MANAGER);
            mockFetchReport.mockResolvedValue(omarReport());

            await pick("Person", "Omar");

            await waitFor(() => expect(rowIds()).toEqual(["write-off-row-2", "write-off-row-3", "write-off-row-6"]));
            expect(lastQuery()).toEqual(expect.objectContaining({ ...FIRST_PAGE, inputers: ["staff-8"] }));
            expect(screen.getByTestId("table-total").textContent).toBe("6.500 BD");
            expect(screen.getByRole("button", { name: "Person: Omar" })).toBeTruthy();
            expect(screen.getByTestId("table-filter-count").textContent).toBe("3 of 3");
        });

        it("stacks the filters in one request and clears them all at once", async () => {
            mockFetchReport.mockResolvedValue(managerReport());
            await openCurrentMonth(StaffRoles.MANAGER);

            await pick("Person", "Omar");
            await pick("Person", "Lina");
            await pick("Reason", "Staff Food");
            await waitFor(() => expect(lastQuery()).toEqual(expect.objectContaining({
                ...FIRST_PAGE, inputers: ["staff-8", "staff-9"], reasons: ["STAFF_FOOD"],
            })));
            expect(screen.getByRole("button", { name: "Person: Omar, Lina" }).textContent).toBe("Person · 2");

            fireEvent.click(screen.getByRole("button", { name: "Clear" }));
            await waitFor(() => expect(lastQuery()).toEqual(expect.objectContaining({ inputers: [], reasons: [], item: "" })));
            expect(screen.getByRole("button", { name: "Filter by Person" })).toBeTruthy();
        });

        it("sends the item search after a pause in typing", async () => {
            mockFetchReport.mockResolvedValue(managerReport());
            await openCurrentMonth(StaffRoles.MANAGER);
            const callsBefore = mockFetchReport.mock.calls.length;

            searchItem("margh");

            expect(mockFetchReport.mock.calls.length).toBe(callsBefore);
            await waitFor(() => expect(lastQuery()).toEqual(expect.objectContaining({ ...FIRST_PAGE, item: "margh" })));
        });

        it("keeps the headers and offers Clear filters when nothing matches", async () => {
            mockFetchReport.mockResolvedValue(managerReport());
            await openCurrentMonth(StaffRoles.MANAGER);
            mockFetchReport.mockResolvedValue(makeReport({ ...OPTIONS, showMoney: true, totalCost: 0, entries: [], totalElements: 0 }));

            await pick("Reason", "Spoilage");

            await waitFor(() => expect(rowIds()).toEqual([]));
            expect(screen.getByTestId("write-off-empty").textContent).toContain("No entries match the filters");
            expect(screen.getByRole("textbox", { name: "Search item" })).toBeTruthy();
            expect(screen.getByRole("button", { name: "Item" })).toBeTruthy();

            mockFetchReport.mockResolvedValue(managerReport());
            fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
            await waitFor(() => expect(rowIds()).toHaveLength(6));
            expect(screen.queryByRole("button", { name: "Clear filters" })).toBeNull();
        });

        it("drops a picked person the month no longer has", async () => {
            mockFetchReport.mockResolvedValue(managerReport());
            await openCurrentMonth(StaffRoles.MANAGER);
            mockFetchReport.mockResolvedValue(makeReport({
                ...omarReport(), inputerOptions: OPTIONS.inputerOptions.filter(o => o.key !== "staff-8"),
            }));

            await pick("Person", "Omar");

            await waitFor(() => expect(lastQuery().inputers).toEqual([]));
        });

        it("asks the server to sort by cost biggest first, then smallest first, then newest first again", async () => {
            mockFetchReport.mockResolvedValue(managerReport());
            await openCurrentMonth(StaffRoles.MANAGER);

            clickHeader("Cost (BD)");
            await waitFor(() => expect(lastQuery()).toEqual(expect.objectContaining({ ...FIRST_PAGE, sort: { column: "cost", dir: "desc" } })));
            clickHeader("Cost (BD)");
            await waitFor(() => expect(lastQuery().sort).toEqual({ column: "cost", dir: "asc" }));
            clickHeader("Cost (BD)");
            await waitFor(() => expect(lastQuery().sort).toBeNull());
        });

        it.each([
            ["Item", "item", "asc"],
            ["Reason", "reason", "asc"],
            ["Inputer name", "inputer", "asc"],
            ["Weight/Unit", "quantity", "desc"],
        ] as const)("sorts by %s from its column header", async (header, column, dir) => {
            mockFetchReport.mockResolvedValue(managerReport());
            await openCurrentMonth(StaffRoles.MANAGER);

            clickHeader(header);

            await waitFor(() => expect(lastQuery().sort).toEqual({ column, dir }));
        });

        it("says No entries when the month has none", async () => {
            mockFetchReport.mockResolvedValue(makeReport({ reportId: null, entries: [], totalElements: 0 }));

            await openCurrentMonth(StaffRoles.COOK);

            expect(screen.getByTestId("write-off-empty").textContent).toBe("No entries");
            expect(screen.queryByRole("textbox", { name: "Search item" })).toBeNull();
        });

        it("opens the next month unfiltered after a filtered one is closed", async () => {
            mockFetchReport.mockResolvedValue(managerReport());
            await openCurrentMonth(StaffRoles.MANAGER);
            await pick("Person", "Omar");
            await waitFor(() => expect(lastQuery().inputers).toEqual(["staff-8"]));

            fireEvent.click(screen.getByRole("button", { name: "back" }));
            fireEvent.click(await screen.findByTestId("write-off-month-2026-10"));

            await waitFor(() => expect(mockFetchReport).toHaveBeenLastCalledWith(
                "branch-uuid", "2026-10", expect.objectContaining({ inputers: [], sort: null })));
        });

        it("is headed with the report's server-built name, falling back to the month while it has none", async () => {
            mockFetchReport.mockResolvedValue(makeReport({ title: "dec-26-BH-HID" }));

            await openCurrentMonth(StaffRoles.COOK);

            expect(await screen.findByText("dec-26-BH-HID")).toBeTruthy();
        });
    });

    describe("infinite scroll", () => {
        let observerCallback: IntersectionObserverCallback | null = null;
        let observed: Element[] = [];

        class FakeIntersectionObserver implements IntersectionObserver {
            readonly root: Element | Document | null = null;
            readonly rootMargin: string = "";
            readonly thresholds: ReadonlyArray<number> = [];

            constructor(callback: IntersectionObserverCallback) {
                observerCallback = callback;
            }

            observe = (target: Element): void => { observed.push(target); };
            unobserve = (): void => undefined;
            disconnect = (): void => { observed = []; };
            takeRecords = (): IntersectionObserverEntry[] => [];
        }

        const scrollToBottom = (): void => {
            act(() => {
                observerCallback?.(
                    observed.map(target => ({ isIntersecting: true, target }) as IntersectionObserverEntry),
                    {} as IntersectionObserver,
                );
            });
        };

        beforeEach(() => {
            observerCallback = null;
            observed = [];
            (global as unknown as { IntersectionObserver: unknown }).IntersectionObserver = FakeIntersectionObserver;
        });

        afterEach(() => {
            Reflect.deleteProperty(global, "IntersectionObserver");
        });

        it("loads the next page when the row near the bottom scrolls into view, then stops", async () => {
            mockFetchReport.mockResolvedValueOnce(makeReport({ hasMore: true, totalElements: 3 }));
            let finishPage: (page: WriteOffReportEntriesTO) => void = () => undefined;
            mockFetchReport.mockReturnValueOnce(new Promise(resolve => { finishPage = resolve; }));
            await openCurrentMonth();
            expect(observed).toEqual([screen.getByTestId("write-off-load-more")]);

            scrollToBottom();

            expect(lastQuery()).toEqual(expect.objectContaining({ page: 1, size: 50 }));
            expect(screen.getByLabelText("Loading more entries")).toBeTruthy();
            await act(async () => finishPage(makeReport({ page: 1, entries: [makeEntry(7)], totalElements: 3 })));
            expect(screen.queryAllByTestId(/^write-off-row-/).map(r => r.getAttribute("data-testid")))
                .toEqual(["write-off-row-2", "write-off-row-1", "write-off-row-7"]);
            expect(screen.queryByTestId("write-off-load-more")).toBeNull();
            expect(mockFetchReport).toHaveBeenCalledTimes(2);
        });

        it("offers no load-more row when the first page is the whole month", async () => {
            await openCurrentMonth();

            expect(screen.queryByTestId("write-off-load-more")).toBeNull();
            expect(observed).toEqual([]);
        });
    });

    describe("Add entry", () => {
        it("shows in the current month and records into the selected branch, then reloads the report", async () => {
            mockCreate.mockResolvedValue(makeEntry(9));
            await openCurrentMonth(StaffRoles.MANAGER);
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
            await waitFor(() => expect(mockFetchReport).toHaveBeenCalledWith("branch-uuid", "2026-12", expect.objectContaining({ page: 0 })));
            await waitFor(() => expect(mockFetchMonths).toHaveBeenCalledTimes(2));
        });

        it("asks a cook for no reason and records the entry as staff food", async () => {
            mockCreate.mockResolvedValue(makeEntry(9));
            await openCurrentMonth(StaffRoles.COOK);

            fireEvent.click(screen.getByRole("button", { name: "Add entry" }));
            const sheet = await screen.findByTestId("write-off-entry-sheet");
            expect(within(sheet).queryByTestId("write-off-reason")).toBeNull();
            fireEvent.keyDown(within(sheet).getByTestId("write-off-item-input"), { key: "ArrowDown" });
            fireEvent.click(screen.getByRole("option", { name: "Mozzarella" }));
            fireEvent.change(within(sheet).getByTestId("write-off-quantity"), { target: { value: "311" } });
            fireEvent.click(within(sheet).getByTestId("write-off-save"));

            await waitFor(() => expect(mockCreate).toHaveBeenCalledWith({
                itemType: "PRODUCT", itemId: 41, quantity: 311, reason: "STAFF_FOOD", note: null, branchId: "branch-uuid",
            }));
        });

        it("is an Add button in the top bar on a PC, not a floating +", async () => {
            await openCurrentMonth();

            const add = screen.getByRole("button", { name: "Add entry" });
            expect(add.textContent).toBe("Add");
            expect(add.closest("header")).not.toBeNull();
            expect(document.querySelector(".MuiFab-root")).toBeNull();
        });

        it("is not offered in an older month", async () => {
            renderScreen();
            await waitForMonths();

            fireEvent.click(screen.getByTestId("write-off-month-2026-10"));
            await screen.findByTestId("write-off-report");

            expect(mockFetchReport).toHaveBeenCalledWith("branch-uuid", "2026-10", expect.objectContaining(FIRST_PAGE));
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
            expect(lastQuery()).toEqual(expect.objectContaining(FIRST_PAGE));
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

    describe("filter bar on a phone", () => {
        const managerReport = (): WriteOffReportEntriesTO => makeReport({
            showMoney: true,
            totalCost: 4.5,
            entryCosts: { "1": 2, "2": 2.5 },
            reasonOptions: [{ key: "SPOILAGE", label: "Spoilage" }, { key: "TESTING", label: "Testing" }],
        });

        beforeEach(() => {
            stubMatchMedia(true);
        });

        it("shows the search, a Filter & sort button and the count, no pills, and the total in the top bar", async () => {
            mockFetchReport.mockResolvedValue(managerReport());
            await openCurrentMonth(StaffRoles.MANAGER);

            expect(screen.getByRole("textbox", { name: "Search item" })).toBeTruthy();
            expect(screen.getByRole("button", { name: "Filter & sort" })).toBeTruthy();
            expect(screen.queryByRole("button", { name: "Filter by Person" })).toBeNull();
            expect(screen.getByTestId("table-filter-count").textContent).toBe("2 of 2");
            expect(screen.getAllByTestId("table-total").map(t => t.textContent)).toEqual(["4.500 BD"]);
        });

        it("shows the bare total in the top bar, without the Total label", async () => {
            mockFetchReport.mockResolvedValue(managerReport());
            await openCurrentMonth(StaffRoles.MANAGER);

            const total = screen.getByTestId("table-total");
            expect(total.closest("header")).toBeTruthy();
            expect(within(total.closest("header") as HTMLElement).queryByText("Total")).toBeNull();
        });

        it("keeps the Inputer cell to one line, 'by' with a first name, and shows it in full when tapped", async () => {
            mockFetchReport.mockResolvedValue(makeReport({
                entries: [makeEntry(1, { inputerName: "faisal", recordedByName: "Salman Jamal Abdulrahman Mahmeed Almahmood" })],
                totalElements: 1,
            }));
            await openCurrentMonth();

            const cell = screen.getByTestId("write-off-inputer-1");
            expect(cell.textContent).toBe("faisal by Salman");
            expect(cell.getAttribute("aria-expanded")).toBe("false");
            expect(cell.style.whiteSpace === "nowrap" || getComputedStyle(cell).whiteSpace === "nowrap").toBe(true);

            fireEvent.click(cell);
            expect(cell.getAttribute("aria-expanded")).toBe("true");
            expect(screen.getByTestId("write-off-recorded-by-1").textContent).toBe("by Salman Jamal Abdulrahman Mahmeed Almahmood");

            fireEvent.keyDown(cell, { key: "Enter" });
            expect(cell.getAttribute("aria-expanded")).toBe("false");
            expect(cell.textContent).toBe("faisal by Salman");
        });

        it("offers the server's sorts in Sort by, with Cost for a manager", async () => {
            mockFetchReport.mockResolvedValue(managerReport());
            await openCurrentMonth(StaffRoles.MANAGER);

            fireEvent.click(screen.getByRole("button", { name: "Filter & sort" }));
            expect(openSheetList("Sort by")).toEqual([
                "Newest first", "Item, A → Z", "Weight, high → low", "Reason, A → Z", "Person, A → Z", "Cost, high → low", "Oldest first",
            ]);
            pickSheetOption("Cost, high → low");

            await waitFor(() => expect(lastQuery()).toEqual(expect.objectContaining({ ...FIRST_PAGE, sort: { column: "cost", dir: "desc" } })));
        });

        it("offers no Cost sort when the report carries no money", async () => {
            await openCurrentMonth(StaffRoles.MANAGER);

            fireEvent.click(screen.getByRole("button", { name: "Filter & sort" }));

            expect(openSheetList("Sort by")).not.toContain("Cost, high → low");
        });

        it("filters by person and reason from the sheet, shows them as chips and clears them all", async () => {
            mockFetchReport.mockResolvedValue(managerReport());
            await openCurrentMonth(StaffRoles.MANAGER);

            fireEvent.click(screen.getByRole("button", { name: "Filter & sort" }));
            expect(openSheetList("Person")).toEqual(["All", "Ali", "Sara"]);
            // Several people at once: the list stays open for more ticks.
            pickSheetOption("Sara");
            pickSheetOption("Ali");
            closeSheetList();
            openSheetList("Reason");
            pickSheetOption("Testing");
            closeSheetList();
            await waitFor(() => expect(lastQuery()).toEqual(expect.objectContaining({
                ...FIRST_PAGE, inputers: ["staff-4", "staff-3"], reasons: ["TESTING"],
            })));
            fireEvent.click(screen.getByRole("button", { name: /^Show \d+ rows?$/ }));
            await waitFor(() => expect(sheetOverviewShown()).toBe(false));

            expect(screen.getByRole("button", { name: "Filter & sort · 2" })).toBeTruthy();
            ["Sara", "Ali", "Testing"].forEach(name => expect(screen.getByRole("button", { name })).toBeTruthy());

            // A chip drops just its own pick.
            const saraChip = screen.getByRole("button", { name: "Sara" });
            fireEvent.click(within(saraChip).getByTestId("CancelIcon"));
            await waitFor(() => expect(lastQuery().inputers).toEqual(["staff-3"]));

            fireEvent.click(screen.getByRole("button", { name: "Clear all" }));
            await waitFor(() => expect(lastQuery()).toEqual(expect.objectContaining({ inputers: [], reasons: [], item: "" })));
            expect(screen.queryByRole("button", { name: "Clear all" })).toBeNull();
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

        it("titles the top bar on one line, cut with an ellipsis", async () => {
            stubMatchMedia(isPhone);
            mockFetchReport.mockResolvedValue(makeReport({ title: "dec-26-bh-al-hidd" }));
            await openCurrentMonth();

            const title = await screen.findByRole("heading", { name: "dec-26-bh-al-hidd" });
            expect(title.classList.contains("MuiTypography-noWrap")).toBe(true);
        });

        it("renders the report as one full-width table whose headers sort", async () => {
            stubMatchMedia(isPhone);
            await openCurrentMonth(StaffRoles.MANAGER);

            const table = within(screen.getByTestId("write-off-report")).getByRole("table", { name: "Spoilage entries" });

            expect(table.closest(".MuiTableContainer-root")).toBeTruthy();
            expect(table.closest(".MuiContainer-root")).toBeNull();
            ["Item", "Weight/Unit", "Reason", "Inputer name", "Date"].forEach(name =>
                expect(within(table).getByRole("button", { name })).toBeTruthy());
            expect(screen.getByRole("textbox", { name: "Search item" })).toBeTruthy();
        });

        it("gives a cook the sortable table with no filter bar and no Filter & sort button", async () => {
            stubMatchMedia(isPhone);
            await openCurrentMonth(StaffRoles.COOK);

            const table = within(screen.getByTestId("write-off-report")).getByRole("table", { name: "Spoilage entries" });

            ["Item", "Weight/Unit", "Reason", "Inputer name", "Date"].forEach(name =>
                expect(within(table).getByRole("button", { name })).toBeTruthy());
            expect(screen.queryByRole("textbox", { name: "Search item" })).toBeNull();
            expect(screen.queryByRole("button", { name: /^Filter & sort/ })).toBeNull();
        });

        it("opens a cook's entry sheet in the right shell without a Reason field", async () => {
            stubMatchMedia(isPhone);
            await openCurrentMonth(StaffRoles.COOK);

            fireEvent.click(screen.getByRole("button", { name: "Add entry" }));
            const sheet = await screen.findByTestId("write-off-entry-sheet");

            expect(sheet.closest(sheetSelector)).toBeTruthy();
            expect(within(sheet).queryByTestId("write-off-reason")).toBeNull();
            expect(within(sheet).getByTestId("write-off-item-input")).toBeTruthy();
        });
    });

    // Mirrors useAdminBranchInit: COOK and MANAGER get a one-element branch list, the city-level
    // roles get several, and useBranchScope shows the switcher only for the latter.
    describe("branch switcher", () => {
        const otherBranch: IBranch = { ...branch, id: "branch-2", externalId: "ext-2", branchNo: 2, branchName: "Second" };

        describe.each([
            ["a phone", true],
            ["a desktop", false],
        ])("on %s", (_name, isPhone) => {
            it.each([
                [StaffRoles.COOK, [branch], false],
                [StaffRoles.MANAGER, [branch], false],
                [StaffRoles.SUPER_MANAGER, [branch, otherBranch], true],
                [StaffRoles.OWNER, [branch, otherBranch], true],
            ])("for %s with a branch list %j shows the switcher: %s", async (role, branches, expected) => {
                stubMatchMedia(isPhone);
                render(
                    <ManagementBranchScopeProvider branches={branches} homeBranch={branch}>
                        <WriteOffsScreen open onClose={jest.fn<void, []>()} branch={branch} role={role} />
                    </ManagementBranchScopeProvider>
                );
                await waitForMonths();

                expect(screen.queryAllByText("Branch").length > 0).toBe(expected);
            });
        });
    });
});
