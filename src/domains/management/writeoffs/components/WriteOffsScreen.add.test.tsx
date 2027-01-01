import { jest, describe, it, expect, beforeEach, beforeAll, afterEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { StaffRoles } from "../../../auth/types";
import type { IBranch } from "../../inventory/types";
import type { WriteOffMonthsTO, WriteOffReportEntriesTO, WriteOffTO } from "../types";

jest.mock("../../../../shared/api/management");

import {
    createWriteOff,
    createWriteOffReport,
    deleteWriteOffReport,
    fetchWriteOffMonths,
    fetchWriteOffPicker,
    fetchWriteOffReportEntries,
} from "../../../../shared/api/management";
import { WriteOffsScreen } from "./WriteOffsScreen";

const mockMonths = jest.mocked(fetchWriteOffMonths);
const mockReport = jest.mocked(fetchWriteOffReportEntries);
const mockCreateReport = jest.mocked(createWriteOffReport);
const mockDeleteReport = jest.mocked(deleteWriteOffReport);
const mockCreateEntry = jest.mocked(createWriteOff);

const branch: IBranch = {
    id: "branch-uuid", externalId: "ext-1", branchNo: 1, branchName: "Main", locale: "en",
    latitude: null, longitude: null,
};

const DEC = { reportId: 9, month: "2026-12", title: "dec-26-bh-main", totalCost: 4.75, entryCount: 3 };
const DEC_2 = { reportId: 12, month: "2026-12", title: "dec-26-bh-main (2)", totalCost: 0, entryCount: 0 };
const NOV = { reportId: 5, month: "2026-11", title: "nov-26-bh-main", totalCost: 1, entryCount: 1 };

function months(reports: NonNullable<WriteOffMonthsTO["reports"]>): WriteOffMonthsTO {
    return { months: ["2026-12", "2026-11"], titles: { "2026-12": "dec-26-bh-main" }, currentMonth: "2026-12", reports };
}

function entriesOf(reportId: number | null, title: string): WriteOffReportEntriesTO {
    return {
        reportId, month: "2026-12", from: "2026-12-01", to: "2026-12-31", showMoney: false,
        entries: [], entryCosts: {}, page: 0, size: 50, totalElements: 0, hasMore: false,
        totalCost: null, uncostedLines: 0, inputerOptions: [], reasonOptions: [], title,
    };
}

function setWidth(width: number): void {
    Object.defineProperty(window, "matchMedia", {
        writable: true,
        configurable: true,
        value: (query: string) => {
            const max = /max-width:\s*([\d.]+)px/.exec(query);
            const min = /min-width:\s*([\d.]+)px/.exec(query);
            return {
                matches: (max === null || width <= Number(max[1])) && (min === null || width >= Number(min[1])),
                media: query, onchange: null,
                addListener: (): void => {}, removeListener: (): void => {},
                addEventListener: (): void => {}, removeEventListener: (): void => {},
                dispatchEvent: (): boolean => false,
            };
        },
    });
}

async function renderList(role: StaffRoles = StaffRoles.MANAGER, initialMonth?: string): Promise<void> {
    render(<WriteOffsScreen open onClose={jest.fn<void, []>()} branch={branch} role={role} initialMonth={initialMonth} />);
    await waitFor(() => expect(screen.queryByTestId("write-off-skeletons")).toBeNull());
}

async function addEntry(): Promise<void> {
    fireEvent.click(await screen.findByRole("button", { name: "Add entry" }));
    const sheet = await screen.findByTestId("write-off-entry-sheet");
    fireEvent.keyDown(within(sheet).getByTestId("write-off-item-input"), { key: "ArrowDown" });
    fireEvent.click(screen.getByRole("option", { name: "Mozzarella" }));
    fireEvent.change(within(sheet).getByTestId("write-off-quantity"), { target: { value: "311" } });
    fireEvent.click(within(sheet).getByTestId("write-off-save"));
    await waitFor(() => expect(mockCreateEntry).toHaveBeenCalledTimes(1));
}

beforeAll(() => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
    Reflect.deleteProperty(window, "matchMedia");
});

beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(fetchWriteOffPicker).mockResolvedValue({
        items: [{ itemType: "PRODUCT", itemId: 41, displayName: "Mozzarella", category: null, unit: "GRAMS" }],
        reasons: [],
    });
    mockMonths.mockResolvedValue(months([DEC, NOV]));
    mockReport.mockResolvedValue(entriesOf(12, DEC_2.title));
    mockCreateReport.mockResolvedValue(DEC_2);
    mockCreateEntry.mockResolvedValue({ id: 1 } as WriteOffTO);
});

describe.each([
    ["phone", 375, "add-spoilage-report-fab", "add-spoilage-report"],
    ["PC", 1280, "add-spoilage-report", "add-spoilage-report-fab"],
])("spoilage list Add on a %s", (_device, width, shown, hidden) => {
    beforeEach(() => setWidth(width));

    it("shows one Add, in its place for the device", async () => {
        await renderList();

        expect(screen.getByTestId(shown)).toBeTruthy();
        expect(screen.queryByTestId(hidden)).toBeNull();
    });

    it("offers a cook no new report, only an entry inside this month's", async () => {
        await renderList(StaffRoles.COOK);

        expect(screen.getByTestId("write-off-month-9")).toBeTruthy();
        expect(screen.queryByTestId(shown)).toBeNull();
        expect(screen.queryByTestId(hidden)).toBeNull();
        fireEvent.click(screen.getByTestId("write-off-month-9"));
        expect(await screen.findByRole("button", { name: "Add entry" })).toBeTruthy();
    });

    it("asks first when this month has a report, and Cancel creates nothing", async () => {
        await renderList();

        fireEvent.click(screen.getByTestId(shown));
        expect(await screen.findByText(
            "There is already a spoilage report for December 2026: dec-26-bh-main. Create a new one anyway?")).toBeTruthy();
        fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

        await waitFor(() => expect(screen.queryByText("Create another report?")).toBeNull());
        expect(mockCreateReport).not.toHaveBeenCalled();
    });

    it("creates and opens the new report once confirmed", async () => {
        await renderList();

        fireEvent.click(screen.getByTestId(shown));
        fireEvent.click(await screen.findByRole("button", { name: "Create new report" }));

        await screen.findByTestId("write-off-report");
        expect(mockCreateReport).toHaveBeenCalledTimes(1);
        expect(mockCreateReport).toHaveBeenCalledWith("branch-uuid");
        expect(mockReport).toHaveBeenLastCalledWith("branch-uuid", 12, expect.anything());
    });

    it("creates straight away when only past months have reports", async () => {
        mockMonths.mockResolvedValue(months([NOV]));
        await renderList();

        fireEvent.click(screen.getByTestId(shown));

        await screen.findByTestId("write-off-report");
        expect(mockCreateReport).toHaveBeenCalledTimes(1);
        expect(screen.queryByText("Create another report?")).toBeNull();
    });

    it("adds an entry, not a report, inside a report", async () => {
        await renderList(StaffRoles.COOK);
        mockReport.mockResolvedValue(entriesOf(9, DEC.title));
        fireEvent.click(screen.getByTestId("write-off-month-9"));

        await addEntry();

        expect(mockCreateEntry).toHaveBeenCalledWith(expect.objectContaining({ reportId: 9, branchId: "branch-uuid" }));
        expect(mockCreateReport).not.toHaveBeenCalled();
    });
});

describe.each([["phone", 375], ["PC", 1280]])("deleting a spoilage report on a %s", (_device, width) => {
    beforeEach(() => {
        setWidth(width);
        mockMonths.mockResolvedValue(months([DEC_2, DEC, NOV]));
        mockDeleteReport.mockResolvedValue(undefined);
    });

    it("is offered on the empty report only, and deletes after confirming without opening it", async () => {
        await renderList();
        expect(screen.getAllByRole("button", { name: /^Delete / })).toHaveLength(1);

        fireEvent.click(screen.getByRole("button", { name: "Delete dec-26-bh-main (2)" }));
        expect(await screen.findByText("dec-26-bh-main (2) is empty and will be deleted for good.")).toBeTruthy();
        mockMonths.mockResolvedValue(months([DEC, NOV]));
        fireEvent.click(screen.getByTestId("delete-spoilage-report-confirm"));

        await waitFor(() => expect(screen.queryByTestId("write-off-month-12")).toBeNull());
        expect(mockDeleteReport).toHaveBeenCalledWith(12);
        expect(mockReport).not.toHaveBeenCalled();
    });

    it("deletes nothing on Cancel", async () => {
        await renderList();
        fireEvent.click(screen.getByRole("button", { name: "Delete dec-26-bh-main (2)" }));
        fireEvent.click(await screen.findByTestId("delete-spoilage-report-cancel"));

        expect(mockDeleteReport).not.toHaveBeenCalled();
    });

    it("shows the server's refusal on the sheet", async () => {
        mockDeleteReport.mockRejectedValue(new Error("This report has entries, so it can't be deleted"));
        await renderList();
        fireEvent.click(screen.getByRole("button", { name: "Delete dec-26-bh-main (2)" }));
        fireEvent.click(await screen.findByTestId("delete-spoilage-report-confirm"));

        expect((await screen.findByTestId("delete-spoilage-report-error")).textContent).toContain("has entries");
    });

    it("names the type in the question and says an empty report is empty", async () => {
        await renderList();
        fireEvent.click(screen.getByRole("button", { name: "Delete dec-26-bh-main (2)" }));

        expect(await screen.findByText("Delete this spoilage report?")).toBeTruthy();
        expect(screen.getByText("dec-26-bh-main (2) is empty and will be deleted for good.")).toBeTruthy();
    });

    it("gives an OWNER the bin on every report, also ones with entries", async () => {
        await renderList(StaffRoles.OWNER);

        expect(screen.getAllByRole("button", { name: /^Delete / }).map(b => b.getAttribute("aria-label")))
            .toEqual(["Delete dec-26-bh-main (2)", "Delete dec-26-bh-main", "Delete nov-26-bh-main"]);
    });

    it("warns an OWNER that a report with entries loses them, then deletes it by id without opening it", async () => {
        await renderList(StaffRoles.OWNER);

        fireEvent.click(screen.getByRole("button", { name: "Delete dec-26-bh-main" }));
        expect(await screen.findByText("dec-26-bh-main and everything in it will be deleted for good.")).toBeTruthy();
        mockMonths.mockResolvedValue(months([DEC_2, NOV]));
        fireEvent.click(screen.getByTestId("delete-spoilage-report-confirm"));

        await waitFor(() => expect(screen.queryByTestId("write-off-month-9")).toBeNull());
        expect(mockDeleteReport).toHaveBeenCalledTimes(1);
        expect(mockDeleteReport).toHaveBeenCalledWith(9);
        expect(mockReport).not.toHaveBeenCalled();
    });

    it("keeps the card when an OWNER's delete fails", async () => {
        mockDeleteReport.mockRejectedValue(new Error("the server had a problem — try again in a minute"));
        await renderList(StaffRoles.OWNER);
        fireEvent.click(screen.getByRole("button", { name: "Delete dec-26-bh-main" }));
        fireEvent.click(await screen.findByTestId("delete-spoilage-report-confirm"));

        expect((await screen.findByTestId("delete-spoilage-report-error")).textContent).toContain("try again");
        expect(screen.getByTestId("write-off-month-9")).toBeTruthy();
    });

    it("is never offered to a cook, whose list carries no counts", async () => {
        mockMonths.mockResolvedValue(months([DEC_2, NOV].map(r => ({ ...r, totalCost: null, entryCount: null }))));
        await renderList(StaffRoles.COOK);

        expect(screen.queryByRole("button", { name: /^Delete / })).toBeNull();
    });
});

describe("several spoilage reports in one month", () => {
    it("shows a card for each and opens the one tapped", async () => {
        mockMonths.mockResolvedValue(months([DEC_2, DEC, NOV]));
        await renderList();

        expect(screen.getAllByTestId(/^write-off-month-/).map(c => c.getAttribute("data-testid")))
            .toEqual(["write-off-month-12", "write-off-month-9", "write-off-month-5"]);
        fireEvent.click(screen.getByTestId("write-off-month-9"));

        await waitFor(() => expect(mockReport).toHaveBeenLastCalledWith("branch-uuid", 9, expect.anything()));
    });

    it("sends one request for a double tap on Add", async () => {
        mockMonths.mockResolvedValue(months([]));
        mockCreateReport.mockReturnValue(new Promise(() => {}));
        await renderList();
        expect(screen.getByText("No reports yet")).toBeTruthy();

        fireEvent.click(screen.getByTestId("add-spoilage-report"));
        fireEvent.click(screen.getByTestId("add-spoilage-report"));

        expect(mockCreateReport).toHaveBeenCalledTimes(1);
    });

    it("says so when the report could not be created", async () => {
        mockMonths.mockResolvedValue(months([]));
        mockCreateReport.mockRejectedValue(new Error("HTTP 500"));
        await renderList();

        fireEvent.click(screen.getByTestId("add-spoilage-report"));

        expect((await screen.findByRole("alert")).textContent).toContain("Could not create the report: HTTP 500");
        expect(screen.queryByTestId("write-off-report")).toBeNull();
    });

    it("cannot create while the list failed to load, since the month may already have a report", async () => {
        mockMonths.mockRejectedValue(new Error("HTTP 500"));
        await renderList();
        await screen.findByRole("alert");

        expect(screen.getByTestId("add-spoilage-report")).toHaveProperty("disabled", true);
    });
});

it("a cook's home opens the current month before it has a report, and the first entry names none", async () => {
    mockMonths.mockResolvedValue(months([NOV]));
    mockReport.mockResolvedValue(entriesOf(null, "dec-26-bh-main"));
    await renderList(StaffRoles.COOK, "2026-12");
    await screen.findByTestId("write-off-report");
    expect(mockReport).toHaveBeenLastCalledWith("branch-uuid", "2026-12", expect.anything());

    await addEntry();

    expect(mockCreateEntry.mock.calls[0][0]).not.toHaveProperty("reportId");
});
