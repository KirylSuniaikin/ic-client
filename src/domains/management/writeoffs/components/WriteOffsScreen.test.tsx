import { jest, describe, it, expect, beforeEach, beforeAll } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent, waitFor, within, act } from "@testing-library/react";
import { StaffRoles } from "../../../auth/types";
import type { IBranch } from "../../inventory/types";
import type { WriteOffPageTO, WriteOffPickerTO, WriteOffTO } from "../types";

// Factoryless jest.mock() — resolves to src/shared/api/__mocks__/management.ts
jest.mock("../../../../shared/api/management");

import {
    createWriteOff,
    deleteWriteOff,
    fetchWriteOffPicker,
    fetchWriteOffs,
} from "../../../../shared/api/management";
import { WriteOffsScreen } from "./WriteOffsScreen";

const mockFetchPicker = jest.mocked(fetchWriteOffPicker);
const mockFetchWriteOffs = jest.mocked(fetchWriteOffs);
const mockCreate = jest.mocked(createWriteOff);
const mockDelete = jest.mocked(deleteWriteOff);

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

function makePicker(): WriteOffPickerTO {
    return {
        items: [{ itemType: "PRODUCT", itemId: 41, displayName: "Mozzarella", category: null, unit: "GRAMS" }],
        reasons: [{ reason: "SPOILAGE", label: "Spoilage", group: "WASTE" }],
    };
}

function makePage(entries: WriteOffTO[], totalElements: number, page: number = 0): WriteOffPageTO {
    return { items: entries, page, size: 50, totalElements };
}

// IntersectionObserver is not implemented in jsdom; the fake captures the callback so a test can
// fire it to simulate the sentinel scrolling into view.
let capturedObserverCallback: IntersectionObserverCallback | null = null;

class FakeIntersectionObserver implements IntersectionObserver {
    readonly root: Element | Document | null = null;
    readonly rootMargin: string = "";
    readonly thresholds: ReadonlyArray<number> = [];

    constructor(callback: IntersectionObserverCallback) {
        capturedObserverCallback = callback;
    }

    observe: (target: Element) => void = () => undefined;
    unobserve: (target: Element) => void = () => undefined;
    disconnect: () => void = () => undefined;
    takeRecords: () => IntersectionObserverEntry[] = () => [];
}

function renderScreen(role: StaffRoles | null = StaffRoles.COOK) {
    return render(<WriteOffsScreen open onClose={jest.fn<void, []>()} branch={branch} role={role} />);
}

function newWriteOffButton(): HTMLButtonElement {
    const button = screen.getByRole("button", { name: "New spoilage report" });
    if (!(button instanceof HTMLButtonElement)) throw new Error("not a button");
    return button;
}

async function waitForLoaded(): Promise<void> {
    await waitFor(() => expect(screen.queryByTestId("write-off-skeletons")).toBeNull());
}

beforeAll(() => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("WriteOffsScreen", () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockFetchWriteOffs.mockReset();
        capturedObserverCallback = null;
        // Install the fake for every test (jsdom has no IntersectionObserver).
        (global as unknown as { IntersectionObserver: typeof IntersectionObserver }).IntersectionObserver =
            FakeIntersectionObserver as unknown as typeof IntersectionObserver;
        mockFetchPicker.mockResolvedValue(makePicker());
    });

    it("shows skeletons while loading", () => {
        mockFetchPicker.mockReturnValue(new Promise<WriteOffPickerTO>(() => {}));
        mockFetchWriteOffs.mockReturnValue(new Promise<WriteOffPageTO>(() => {}));

        renderScreen();

        expect(screen.getByTestId("write-off-skeletons")).toBeTruthy();
    });

    it("shows the non-owner heading and empty state for a COOK", async () => {
        mockFetchWriteOffs.mockResolvedValue(makePage([], 0));

        renderScreen(StaffRoles.COOK);
        await waitForLoaded();

        expect(screen.getByText("Today")).toBeTruthy();
        expect(screen.getByText("No spoilage entries today")).toBeTruthy();
        expect(screen.getByRole("button", { name: "Record one" })).toBeTruthy();
    });

    it("disables New spoilage report and shows the item-list error when the picker fails", async () => {
        mockFetchPicker.mockRejectedValue(new Error("HTTP 500"));
        mockFetchWriteOffs.mockResolvedValue(makePage([makeEntry(1)], 1));

        renderScreen();
        await waitForLoaded();

        expect(newWriteOffButton().disabled).toBe(true);
        expect(screen.getByRole("alert").textContent).toContain("Could not load the item list: HTTP 500");
        expect(screen.getByTestId("write-off-row-1")).toBeTruthy();
    });

    it("creates a spoilage entry for the selected branch and shows it first", async () => {
        mockFetchWriteOffs.mockResolvedValue(makePage([makeEntry(1)], 1));
        mockCreate.mockResolvedValue(makeEntry(9, { itemName: "Mozzarella", quantity: 311 }));
        renderScreen();
        await waitForLoaded();

        fireEvent.click(newWriteOffButton());
        const sheet = await screen.findByTestId("write-off-entry-sheet");
        const itemInput = within(sheet).getByTestId("write-off-item-input");
        fireEvent.keyDown(itemInput, { key: "ArrowDown" });
        fireEvent.click(screen.getByRole("option", { name: "Mozzarella" }));
        fireEvent.change(within(sheet).getByTestId("write-off-quantity"), { target: { value: "311" } });
        fireEvent.mouseDown(within(within(sheet).getByTestId("write-off-reason")).getByRole("combobox"));
        fireEvent.click(screen.getByRole("option", { name: "Spoilage" }));
        fireEvent.click(within(sheet).getByTestId("write-off-save"));

        await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
        expect(mockCreate).toHaveBeenCalledWith({
            itemType: "PRODUCT",
            itemId: 41,
            quantity: 311,
            reason: "SPOILAGE",
            note: null,
            branchId: "branch-uuid",
        });
        await waitFor(() => expect(screen.queryByTestId("write-off-entry-sheet")).toBeNull());
        const cards = screen.getAllByTestId(/^write-off-row-\d+$/);
        expect(cards.map(c => c.getAttribute("data-testid"))).toEqual(["write-off-row-9", "write-off-row-1"]);
    });

    it("deletes a spoilage entry after confirmation and removes its row", async () => {
        mockFetchWriteOffs.mockResolvedValue(makePage([makeEntry(1), makeEntry(2)], 2));
        mockDelete.mockResolvedValue(undefined);
        renderScreen();
        await waitForLoaded();

        fireEvent.click(within(screen.getByTestId("write-off-row-1")).getByRole("button", { name: "Delete spoilage entry" }));
        const sheet = await screen.findByTestId("delete-write-off-sheet");
        fireEvent.click(within(sheet).getByRole("button", { name: "Delete" }));

        await waitFor(() => expect(screen.queryByTestId("write-off-row-1")).toBeNull());
        expect(mockDelete).toHaveBeenCalledWith(1);
        expect(screen.getByTestId("write-off-row-2")).toBeTruthy();
    });

    it("keeps the row and shows the screen alert when delete is refused", async () => {
        mockFetchWriteOffs.mockResolvedValue(makePage([makeEntry(1)], 1));
        mockDelete.mockRejectedValue(new Error("you don't have permission to change this"));
        renderScreen();
        await waitForLoaded();

        fireEvent.click(screen.getByRole("button", { name: "Delete spoilage entry" }));
        fireEvent.click(within(await screen.findByTestId("delete-write-off-sheet")).getByRole("button", { name: "Delete" }));

        await waitFor(() => expect(screen.getByRole("alert").textContent)
            .toContain("you don't have permission to change this"));
        expect(screen.getByTestId("write-off-row-1")).toBeTruthy();
        await waitFor(() => expect(screen.queryByTestId("delete-write-off-sheet")).toBeNull());
    });

    it("renders no sentinel when every entry is loaded", async () => {
        mockFetchWriteOffs.mockResolvedValue(makePage([makeEntry(1)], 1));

        renderScreen();
        await waitForLoaded();

        expect(screen.queryByTestId("write-off-scroll-sentinel")).toBeNull();
    });

    it("loads the next page when the sentinel scrolls into view", async () => {
        mockFetchWriteOffs.mockResolvedValueOnce(makePage([makeEntry(1)], 2));
        mockFetchWriteOffs.mockResolvedValueOnce(makePage([makeEntry(2)], 2, 1));
        renderScreen();
        await waitForLoaded();
        expect(screen.getByTestId("write-off-scroll-sentinel")).toBeTruthy();
        await waitFor(() => expect(capturedObserverCallback).not.toBeNull());

        act(() => {
            capturedObserverCallback!(
                [{ isIntersecting: true } as IntersectionObserverEntry],
                {} as IntersectionObserver
            );
        });

        await waitFor(() => expect(screen.getByTestId("write-off-row-2")).toBeTruthy());
        expect(mockFetchWriteOffs).toHaveBeenLastCalledWith(1, 50);
        expect(screen.queryByTestId("write-off-scroll-sentinel")).toBeNull();
    });

    it("titles the bar Spoilage and closes from its back action", async () => {
        mockFetchWriteOffs.mockResolvedValue(makePage([], 0));
        const onClose = jest.fn<void, []>();
        render(<WriteOffsScreen open onClose={onClose} branch={branch} role={StaffRoles.COOK} />);
        await waitForLoaded();

        fireEvent.click(screen.getByRole("button", { name: "back" }));

        expect(screen.getByText("Spoilage")).toBeTruthy();
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("opens the entry sheet from the empty state's Record one button", async () => {
        mockFetchWriteOffs.mockResolvedValue(makePage([], 0));
        renderScreen();
        await waitForLoaded();

        fireEvent.click(screen.getByRole("button", { name: "Record one" }));

        expect(await screen.findByTestId("write-off-entry-sheet")).toBeTruthy();
    });

    it("disables Record one when the picker fails", async () => {
        mockFetchPicker.mockRejectedValue(new Error("HTTP 500"));
        mockFetchWriteOffs.mockResolvedValue(makePage([], 0));

        renderScreen();
        await waitForLoaded();

        const recordOne = screen.getByRole("button", { name: "Record one" });
        expect(recordOne instanceof HTMLButtonElement && recordOne.disabled).toBe(true);
    });

    it("shows a dismissible list error when the list fails", async () => {
        mockFetchWriteOffs.mockRejectedValue(new Error("HTTP 503"));
        renderScreen();
        await waitForLoaded();
        expect(screen.getByRole("alert").textContent).toContain("Could not load spoilage entries: HTTP 503");

        fireEvent.click(within(screen.getByRole("alert")).getByRole("button", { name: "Close" }));

        await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    });

    it("keeps the sheet open with the error when the create is refused", async () => {
        mockFetchWriteOffs.mockResolvedValue(makePage([makeEntry(1)], 1));
        mockCreate.mockRejectedValue(new Error("it no longer exists — reload the page"));
        renderScreen();
        await waitForLoaded();

        fireEvent.click(newWriteOffButton());
        const sheet = await screen.findByTestId("write-off-entry-sheet");
        fireEvent.keyDown(within(sheet).getByTestId("write-off-item-input"), { key: "ArrowDown" });
        fireEvent.click(screen.getByRole("option", { name: "Mozzarella" }));
        fireEvent.change(within(sheet).getByTestId("write-off-quantity"), { target: { value: "311" } });
        fireEvent.mouseDown(within(within(sheet).getByTestId("write-off-reason")).getByRole("combobox"));
        fireEvent.click(screen.getByRole("option", { name: "Spoilage" }));
        fireEvent.click(within(sheet).getByTestId("write-off-save"));

        expect((await screen.findByTestId("write-off-entry-error")).textContent)
            .toContain("it no longer exists — reload the page");
        expect(screen.getByTestId("write-off-entry-sheet")).toBeTruthy();
        const quantity = within(sheet).getByTestId("write-off-quantity");
        expect(quantity instanceof HTMLInputElement && quantity.value).toBe("311");
        expect(screen.getAllByTestId(/^write-off-row-\d+$/)).toHaveLength(1);
    });

    it("does not delete when the confirmation is cancelled", async () => {
        mockFetchWriteOffs.mockResolvedValue(makePage([makeEntry(1)], 1));
        renderScreen();
        await waitForLoaded();

        fireEvent.click(screen.getByRole("button", { name: "Delete spoilage entry" }));
        fireEvent.click(within(await screen.findByTestId("delete-write-off-sheet")).getByRole("button", { name: "Cancel" }));

        await waitFor(() => expect(screen.queryByTestId("delete-write-off-sheet")).toBeNull());
        expect(mockDelete).not.toHaveBeenCalled();
        expect(screen.getByTestId("write-off-row-1")).toBeTruthy();
    });

    it("shows a delete icon only on deletable rows", async () => {
        mockFetchWriteOffs.mockResolvedValue(makePage([makeEntry(1), makeEntry(2, { deletable: false })], 2));
        renderScreen();
        await waitForLoaded();

        expect(within(screen.getByTestId("write-off-row-1")).queryByRole("button", { name: "Delete spoilage entry" })).toBeTruthy();
        expect(within(screen.getByTestId("write-off-row-2")).queryByRole("button", { name: "Delete spoilage entry" })).toBeNull();
    });

    // The manager view (MANAGER and above) lives in WriteOffsScreen.managerView.test.tsx.
    it.each([StaffRoles.COOK, StaffRoles.SUPERVISOR])("shows %s only the clock, with no owner details", async (role: StaffRoles) => {
        mockFetchWriteOffs.mockResolvedValue(makePage([makeEntry(1)], 1));

        renderScreen(role);
        await waitForLoaded();

        expect(screen.getByTestId("write-off-row-1").textContent).not.toContain("2026");
    });

    it("shows a COOK a plain table of their entries and no staff or month cards", async () => {
        mockFetchWriteOffs.mockResolvedValue(makePage([makeEntry(1, { itemName: "Mozzarella" })], 1));

        renderScreen(StaffRoles.COOK);
        await waitForLoaded();

        const table = screen.getByRole("table", { name: "Spoilage entries" });
        expect(within(table).getAllByRole("columnheader").map(h => h.textContent))
            .toEqual(["Item", "Quantity", "Reason", "Time", ""]);
        expect(within(screen.getByTestId("write-off-row-1")).getByText("Mozzarella")).toBeTruthy();
        expect(screen.queryByTestId(/^write-off-staff-group-/)).toBeNull();
        expect(screen.queryByTestId(/^write-off-month-/)).toBeNull();
        expect(screen.getByRole("button", { name: "New spoilage report" })).toBeTruthy();
    });

    it("offers no branch selector when the user has a single branch", async () => {
        mockFetchWriteOffs.mockResolvedValue(makePage([], 0));

        renderScreen(StaffRoles.COOK);
        await waitForLoaded();

        expect(screen.queryByLabelText("Branch")).toBeNull();
    });
});
