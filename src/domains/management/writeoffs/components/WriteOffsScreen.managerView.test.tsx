import { jest, describe, it, expect, beforeEach, afterEach, beforeAll } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { StaffRoles } from "../../../auth/types";
import type { IBranch } from "../../inventory/types";
import type { WriteOffPickerTO, WriteOffStaffGroupTO, WriteOffStaffViewTO, WriteOffTO } from "../types";

// Factoryless jest.mock() — resolves to src/shared/api/__mocks__/management.ts
jest.mock("../../../../shared/api/management");
const mockUseAuth = jest.fn<{ userId: number | null }, []>();
jest.mock("../../../auth/context/AuthProvider", () => ({
    useAuth: () => mockUseAuth(),
}));
import { ManagementBranchScopeProvider } from "../../_shared/context/ManagementBranchScope";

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
    return { from: "2026-12-01", to: "2026-12-31", staff };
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

async function openMonth(testId: string = "write-off-month-2026-12"): Promise<void> {
    fireEvent.click(screen.getByTestId(testId));
    await waitFor(() => expect(screen.queryByTestId("write-off-month-skeletons")).toBeNull());
}

beforeAll(() => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("WriteOffsScreen manager view", () => {
    beforeEach(() => {
        jest.clearAllMocks();
        jest.useFakeTimers("modern");
        jest.setSystemTime(new Date(2026, 11, 2));
        mockFetchByStaff.mockReset();
        mockFetchPicker.mockResolvedValue(makePicker());
        mockUseAuth.mockReturnValue({ userId: 3 });
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    it.each([StaffRoles.MANAGER, StaffRoles.SUPER_MANAGER, StaffRoles.OWNER])(
        "lists %s the months newest first, titled like reports, without fetching anything yet",
        async (role: StaffRoles) => {
            renderScreen(role);

            const cards = await screen.findAllByTestId(/^write-off-month-\d{4}-\d{2}$/);
            expect(cards).toHaveLength(14);
            expect(cards[0].textContent).toContain("dec-26");
            expect(cards[1].textContent).toContain("nov-26");
            expect(cards[13].textContent).toContain("nov-25");
            expect(mockFetchByStaff).not.toHaveBeenCalled();
            expect(mockFetchWriteOffs).not.toHaveBeenCalled();
        });

    it("opens a month for the whole month on the current branch, with a back action", async () => {
        mockFetchByStaff.mockResolvedValue(makeView([]));
        renderScreen(StaffRoles.MANAGER);

        await openMonth();

        expect(mockFetchByStaff).toHaveBeenCalledWith("branch-uuid", { from: "2026-12-01", to: "2026-12-31" });
        expect(screen.getByText("No spoilage entries in this month")).toBeTruthy();
        fireEvent.click(screen.getAllByRole("button", { name: "back" })[0]);
        await waitFor(() => expect(screen.queryByText("No spoilage entries in this month")).toBeNull());
    });

    it("offers an Add entry button inside an opened month that opens the entry sheet", async () => {
        mockFetchByStaff.mockResolvedValue(makeView([]));
        renderScreen(StaffRoles.MANAGER);
        await openMonth();

        fireEvent.click(await screen.findByRole("button", { name: "Add entry" }));

        expect(await screen.findByTestId("write-off-entry-sheet")).toBeTruthy();
    });

    it("renders one card per staff member with name, entry count, total and staff food", async () => {
        mockUseAuth.mockReturnValue({ userId: null });
        mockFetchByStaff.mockResolvedValue(makeView([
            makeGroup(),
            makeGroup({ staffId: 7, name: "Sara", entryCount: 1, totalCost: 0.5, staffFoodCost: 0, entries: [makeEntry(5)] }),
        ]));
        renderScreen(StaffRoles.MANAGER);

        await openMonth();

        const ali = screen.getByTestId("write-off-staff-group-3");
        expect(within(ali).getByText("Ali Hasan")).toBeTruthy();
        expect(within(ali).getByTestId("write-off-staff-group-summary").textContent)
            .toBe("2 entries · Total 4.500 BD · Staff food 1.250 BD");
        expect(within(screen.getByTestId("write-off-staff-group-7")).getByTestId("write-off-staff-group-summary").textContent)
            .toBe("1 entry · Total 0.500 BD · Staff food 0.000 BD");
    });

    it("puts the signed-in user's own card first and expanded, the rest collapsed in server order", async () => {
        mockUseAuth.mockReturnValue({ userId: 7 });
        mockFetchByStaff.mockResolvedValue(makeView([
            makeGroup(),
            makeGroup({ staffId: 9, name: "Zed", entries: [makeEntry(8)] }),
            makeGroup({ staffId: 7, name: "Sara", entryCount: 1, entries: [makeEntry(5)] }),
        ]));
        renderScreen(StaffRoles.MANAGER);

        await openMonth();

        const ids = screen.getAllByTestId(/^write-off-staff-group-\d+$/).map(c => c.getAttribute("data-testid"));
        expect(ids).toEqual(["write-off-staff-group-7", "write-off-staff-group-3", "write-off-staff-group-9"]);
        expect(screen.getByRole("button", { name: "Collapse Sara" })).toBeTruthy();
        expect(screen.getByTestId("write-off-card-5")).toBeTruthy();
        expect(screen.getByRole("button", { name: "Expand Ali Hasan" })).toBeTruthy();
        expect(screen.getByRole("button", { name: "Expand Zed" })).toBeTruthy();
    });

    it("shows no own card when the user has no entries that month", async () => {
        mockUseAuth.mockReturnValue({ userId: 99 });
        mockFetchByStaff.mockResolvedValue(makeView([makeGroup()]));
        renderScreen(StaffRoles.MANAGER);

        await openMonth();

        expect(screen.getAllByTestId(/^write-off-staff-group-\d+$/)).toHaveLength(1);
        expect(screen.getByRole("button", { name: "Expand Ali Hasan" })).toBeTruthy();
    });

    it("keeps another staff member's entries hidden until their card is expanded", async () => {
        mockUseAuth.mockReturnValue({ userId: 99 });
        mockFetchByStaff.mockResolvedValue(makeView([makeGroup()]));
        renderScreen(StaffRoles.MANAGER);
        await openMonth();
        expect(screen.queryByTestId("write-off-card-1")).toBeNull();

        fireEvent.click(screen.getByRole("button", { name: "Expand Ali Hasan" }));

        expect(await screen.findByTestId("write-off-card-1")).toBeTruthy();
        expect(screen.getByTestId("write-off-card-2")).toBeTruthy();
    });

    it("flags a card whose staff member has uncosted lines", async () => {
        mockFetchByStaff.mockResolvedValue(makeView([makeGroup({ uncostedLines: 2 })]));
        renderScreen(StaffRoles.MANAGER);

        await openMonth();

        expect(within(screen.getByTestId("write-off-staff-group-3")).getByText("2 uncosted")).toBeTruthy();
    });

    it("shows a dismissible error when the view fails to load", async () => {
        mockFetchByStaff.mockRejectedValue(new Error("HTTP 403"));
        renderScreen(StaffRoles.MANAGER);
        fireEvent.click(screen.getByTestId("write-off-month-2026-12"));

        await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Could not load spoilage entries: HTTP 403"));
        fireEvent.click(within(screen.getByRole("alert")).getByRole("button", { name: "Close" }));

        await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    });

    it("re-reads the month after a delete so the card totals stay server-computed", async () => {
        mockUseAuth.mockReturnValue({ userId: 3 });
        mockFetchByStaff.mockResolvedValueOnce(makeView([makeGroup({ entries: [makeEntry(1, { deletable: true })], entryCount: 1 })]));
        mockFetchByStaff.mockResolvedValueOnce(makeView([]));
        mockDelete.mockResolvedValue(undefined);
        renderScreen(StaffRoles.MANAGER);
        await openMonth();

        fireEvent.click(within(await screen.findByTestId("write-off-card-1")).getByRole("button", { name: "Delete spoilage entry" }));
        fireEvent.click(within(await screen.findByTestId("delete-write-off-sheet")).getByRole("button", { name: "Delete" }));

        await waitFor(() => expect(mockFetchByStaff).toHaveBeenCalledTimes(2));
        expect(mockDelete).toHaveBeenCalledWith(1);
        expect(await screen.findByText("No spoilage entries in this month")).toBeTruthy();
    });

    it("lets a branch-switching manager pick a branch, which drives the by-staff request", async () => {
        const other: IBranch = { ...branch, id: "other-uuid", branchName: "Riffa" };
        mockFetchByStaff.mockResolvedValue(makeView([]));
        render(
            <ManagementBranchScopeProvider branches={[branch, other]} homeBranch={branch}>
                <WriteOffsScreen open onClose={jest.fn<void, []>()} branch={branch} role={StaffRoles.SUPER_MANAGER} />
            </ManagementBranchScopeProvider>
        );

        fireEvent.mouseDown(screen.getByRole("combobox"));
        fireEvent.click(await screen.findByRole("option", { name: "Riffa" }));
        fireEvent.click(screen.getByTestId("write-off-month-2026-12"));

        await waitFor(() => expect(mockFetchByStaff).toHaveBeenCalledWith("other-uuid", { from: "2026-12-01", to: "2026-12-31" }));
    });

    it("offers no branch selector for a single-branch manager", () => {
        renderScreen(StaffRoles.MANAGER);

        expect(screen.queryByRole("combobox")).toBeNull();
    });
});

describe("WriteOffsScreen month export", () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockFetchByStaff.mockReset();
        mockFetchPicker.mockResolvedValue(makePicker());
        mockUseAuth.mockReturnValue({ userId: 3 });
        mockDownloadBusinessSheet.mockResolvedValue({ blob: new Blob(["PK"]), filename: "Dec-26-spoilage.xlsx" });
    });

    it("gives the OWNER a download icon on each month card for that month's WRITE_OFFS tab", async () => {
        renderScreen(StaffRoles.OWNER);

        fireEvent.click(await screen.findByRole("button", { name: "Download nov-26" }));

        await waitFor(() => expect(mockDownloadBusinessSheet).toHaveBeenCalledWith("2026-11", "2026-11", ["WRITE_OFFS"]));
        expect(mockFetchByStaff).not.toHaveBeenCalled();
    });

    it.each([StaffRoles.MANAGER, StaffRoles.SUPER_MANAGER])("hides the icons from %s (endpoint is owner-only)", async (role: StaffRoles) => {
        renderScreen(role);

        await screen.findByTestId("write-off-month-2026-12");
        expect(screen.queryByRole("button", { name: /^Download / })).toBeNull();
    });
});
