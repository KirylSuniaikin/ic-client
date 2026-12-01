import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { StaffRoles } from "../../../auth/types";
import type { IBranch } from "../../inventory/types";
import type { WriteOffPickerTO, WriteOffStaffGroupTO, WriteOffStaffViewTO, WriteOffTO } from "../types";

// Factoryless jest.mock() — resolves to src/shared/api/__mocks__/management.ts
jest.mock("../../../../shared/api/management");

import {
    deleteWriteOff,
    downloadBusinessSheet,
    fetchWriteOffPicker,
    fetchWriteOffs,
    fetchWriteOffsByStaff,
} from "../../../../shared/api/management";
import { WriteOffsScreen } from "./WriteOffsScreen";

const mockFetchPicker = jest.mocked(fetchWriteOffPicker);
const mockFetchWriteOffs = jest.mocked(fetchWriteOffs);
const mockFetchByStaff = jest.mocked(fetchWriteOffsByStaff);
const mockDelete = jest.mocked(deleteWriteOff);
const mockDownloadBusinessSheet = jest.mocked(downloadBusinessSheet);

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
        reason: "STAFF_FOOD",
        reasonLabel: "Staff Food",
        reasonGroup: "STAFF_MEALS",
        note: null,
        branchId: branch.id,
        branchName: "Main",
        staffId: 3,
        inputerName: "Ali",
        source: "MANUAL",
        recordedAt: "2026-12-01T13:05:00",
        createdAt: "2026-12-01T13:05:00",
        costMissingReason: null,
        deletable: false,
        ...overrides,
    };
}

function makeGroup(overrides: Partial<WriteOffStaffGroupTO> = {}): WriteOffStaffGroupTO {
    return {
        staffId: 3,
        name: "Ali Hasan",
        entryCount: 2,
        totalCost: 4.5,
        staffFoodCost: 1.25,
        uncostedLines: 0,
        entries: [makeEntry(1), makeEntry(2)],
        ...overrides,
    };
}

function makeView(staff: WriteOffStaffGroupTO[]): WriteOffStaffViewTO {
    return { from: "2026-12-01", to: "2026-12-15", staff };
}

function makePicker(): WriteOffPickerTO {
    return {
        items: [{ itemType: "PRODUCT", itemId: 41, displayName: "Mozzarella", category: null, unit: "GRAMS" }],
        reasons: [{ reason: "SPOILAGE", label: "Spoilage", group: "WASTE" }],
    };
}

function renderScreen(role: StaffRoles) {
    return render(<WriteOffsScreen open onClose={jest.fn<void, []>()} branch={branch} role={role} />);
}

async function waitForLoaded(): Promise<void> {
    await waitFor(() => expect(screen.queryByTestId("write-off-skeletons")).toBeNull());
}

function input(testId: string): HTMLInputElement {
    const node = screen.getByTestId(testId).querySelector("input");
    if (!(node instanceof HTMLInputElement)) throw new Error(`No input in ${testId}`);
    return node;
}

beforeAll(() => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("WriteOffsScreen manager view", () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockFetchByStaff.mockReset();
        mockFetchPicker.mockResolvedValue(makePicker());
    });

    it.each([StaffRoles.MANAGER, StaffRoles.SUPER_MANAGER, StaffRoles.OWNER])(
        "asks %s for the per-staff view of the current branch, never the paged own list",
        async (role: StaffRoles) => {
            mockFetchByStaff.mockResolvedValue(makeView([]));

            renderScreen(role);
            await waitForLoaded();

            expect(mockFetchByStaff).toHaveBeenCalledWith("branch-uuid", undefined);
            expect(mockFetchWriteOffs).not.toHaveBeenCalled();
        });

    it("does not ask a COOK for the per-staff view", async () => {
        mockFetchWriteOffs.mockResolvedValue({ items: [], page: 0, size: 50, totalElements: 0 });

        renderScreen(StaffRoles.COOK);
        await waitForLoaded();

        expect(mockFetchByStaff).not.toHaveBeenCalled();
        expect(screen.queryByText("All staff")).toBeNull();
    });

    it("renders one card per staff member with name, entry count, total and staff food", async () => {
        mockFetchByStaff.mockResolvedValue(makeView([
            makeGroup(),
            makeGroup({ staffId: 7, name: "Sara", entryCount: 1, totalCost: 0.5, staffFoodCost: 0, entries: [makeEntry(5)] }),
        ]));

        renderScreen(StaffRoles.MANAGER);
        await waitForLoaded();

        expect(screen.getByText("All staff")).toBeTruthy();
        const ali = screen.getByTestId("write-off-staff-group-3");
        expect(within(ali).getByText("Ali Hasan")).toBeTruthy();
        expect(within(ali).getByTestId("write-off-staff-group-summary").textContent)
            .toBe("2 entries · Total 4.500 BD · Staff food 1.250 BD");
        expect(within(screen.getByTestId("write-off-staff-group-7")).getByTestId("write-off-staff-group-summary").textContent)
            .toBe("1 entry · Total 0.500 BD · Staff food 0.000 BD");
    });

    it("keeps a card's entries hidden until it is expanded", async () => {
        mockFetchByStaff.mockResolvedValue(makeView([makeGroup()]));
        renderScreen(StaffRoles.MANAGER);
        await waitForLoaded();
        expect(screen.queryByTestId("write-off-card-1")).toBeNull();

        fireEvent.click(screen.getByRole("button", { name: "Expand Ali Hasan" }));

        expect(await screen.findByTestId("write-off-card-1")).toBeTruthy();
        expect(screen.getByTestId("write-off-card-2")).toBeTruthy();
    });

    it("shows the window the server used in the From/To fields", async () => {
        mockFetchByStaff.mockResolvedValue(makeView([]));

        renderScreen(StaffRoles.MANAGER);
        await waitForLoaded();

        await waitFor(() => expect(input("shift-range-from").value).toBe("2026-12-01"));
        expect(input("shift-range-to").value).toBe("2026-12-15");
    });

    it("re-asks for the view with the picked range", async () => {
        mockFetchByStaff.mockResolvedValue(makeView([]));
        renderScreen(StaffRoles.MANAGER);
        await waitForLoaded();
        await waitFor(() => expect(input("shift-range-from").value).toBe("2026-12-01"));

        fireEvent.change(input("shift-range-from"), { target: { value: "2026-11-01" } });

        await waitFor(() => expect(mockFetchByStaff).toHaveBeenLastCalledWith(
            "branch-uuid", { from: "2026-11-01", to: "2026-12-15" }));
    });

    it("shows the empty state when nobody wrote anything off in the period", async () => {
        mockFetchByStaff.mockResolvedValue(makeView([]));

        renderScreen(StaffRoles.MANAGER);
        await waitForLoaded();

        expect(screen.getByText("No spoilage entries in this period")).toBeTruthy();
    });

    it("flags a card whose staff member has uncosted lines", async () => {
        mockFetchByStaff.mockResolvedValue(makeView([makeGroup({ uncostedLines: 2 })]));

        renderScreen(StaffRoles.MANAGER);
        await waitForLoaded();

        expect(within(screen.getByTestId("write-off-staff-group-3")).getByText("2 uncosted")).toBeTruthy();
    });

    it("shows a dismissible error when the view fails to load", async () => {
        mockFetchByStaff.mockRejectedValue(new Error("HTTP 403"));
        renderScreen(StaffRoles.MANAGER);

        await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Could not load spoilage entries: HTTP 403"));
        fireEvent.click(within(screen.getByRole("alert")).getByRole("button", { name: "Close" }));

        await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    });

    it("re-reads the view after a delete so the card totals stay server-computed", async () => {
        mockFetchByStaff.mockResolvedValueOnce(makeView([makeGroup({ entries: [makeEntry(1, { deletable: true })], entryCount: 1 })]));
        mockFetchByStaff.mockResolvedValueOnce(makeView([]));
        mockDelete.mockResolvedValue(undefined);
        renderScreen(StaffRoles.MANAGER);
        await waitForLoaded();
        fireEvent.click(screen.getByRole("button", { name: "Expand Ali Hasan" }));

        fireEvent.click(within(await screen.findByTestId("write-off-card-1")).getByRole("button", { name: "Delete spoilage entry" }));
        fireEvent.click(within(await screen.findByTestId("delete-write-off-sheet")).getByRole("button", { name: "Delete" }));

        await waitFor(() => expect(mockFetchByStaff).toHaveBeenCalledTimes(2));
        expect(mockDelete).toHaveBeenCalledWith(1);
        expect(await screen.findByText("No spoilage entries in this period")).toBeTruthy();
    });
});

describe("WriteOffsScreen sheet export", () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockFetchByStaff.mockReset();
        mockFetchPicker.mockResolvedValue(makePicker());
        mockFetchByStaff.mockResolvedValue(makeView([makeGroup()]));
        mockDownloadBusinessSheet.mockResolvedValue({ blob: new Blob(["PK"]), filename: "Dec-26-spoilage.xlsx" });
    });

    it("lets the OWNER download the WRITE_OFFS tab for the months of the range on screen", async () => {
        renderScreen(StaffRoles.OWNER);
        await waitForLoaded();

        fireEvent.click(screen.getByRole("button", { name: "Download spoilage entries report" }));

        await waitFor(() => expect(mockDownloadBusinessSheet).toHaveBeenCalledWith("2026-12", "2026-12", ["WRITE_OFFS"]));
    });

    it.each([StaffRoles.MANAGER, StaffRoles.SUPER_MANAGER])("hides the button from %s (endpoint is owner-only)", async (role: StaffRoles) => {
        renderScreen(role);
        await waitForLoaded();

        expect(screen.queryByRole("button", { name: "Download spoilage entries report" })).toBeNull();
    });
});
