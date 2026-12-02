import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { WriteOffStaffGroupCard } from "./WriteOffStaffGroupCard";
import type { WriteOffStaffGroupTO, WriteOffTO } from "../types";

function makeEntry(id: number): WriteOffTO {
    return {
        id, itemType: "PRODUCT", itemId: 41, itemName: `Item ${id}`, quantity: 1, unit: "PIECES",
        reason: "STAFF_FOOD", reasonLabel: "Staff Food", reasonGroup: "STAFF_MEALS", note: null,
        branchId: "branch-uuid", branchName: "Main", staffId: null, inputerName: "Fatima", source: "IMPORT",
        recordedAt: "2026-11-10T12:00:00", createdAt: "2026-11-10T12:00:00", costMissingReason: null,
        deletable: true,
    };
}

function makeGroup(overrides: Partial<WriteOffStaffGroupTO> = {}): WriteOffStaffGroupTO {
    return {
        staffId: null, name: "Fatima", entryCount: 1, totalCost: 0.75, staffFoodCost: 0.75,
        uncostedLines: 0, entries: [makeEntry(1)], ...overrides,
    };
}

describe("WriteOffStaffGroupCard", () => {
    it("keys an unlinked inputer's card by name and shows no uncosted chip when every line is costed", () => {
        render(<WriteOffStaffGroupCard group={makeGroup()} onDeleteClick={jest.fn<void, [WriteOffTO]>()}/>);

        const card = screen.getByTestId("write-off-staff-group-name-Fatima");
        expect(within(card).getByText("Fatima")).toBeTruthy();
        expect(within(card).queryByText(/uncosted/)).toBeNull();
    });

    it("falls back to Unknown when the group has no name", () => {
        render(<WriteOffStaffGroupCard group={makeGroup({ name: null })} onDeleteClick={jest.fn<void, [WriteOffTO]>()}/>);

        expect(screen.getByText("Unknown")).toBeTruthy();
    });

    it("keeps the totals visible after the card is expanded", () => {
        render(<WriteOffStaffGroupCard group={makeGroup()} onDeleteClick={jest.fn<void, [WriteOffTO]>()}/>);

        fireEvent.click(screen.getByRole("button", { name: "Expand Fatima" }));

        expect(screen.getByTestId("write-off-staff-group-summary").textContent)
            .toBe("1 entry · Total 0.750 BD · Staff food 0.750 BD");
        expect(screen.getByTestId("write-off-card-1")).toBeTruthy();
    });

    it("hands the entry to onDeleteClick when its delete icon is pressed", () => {
        const onDeleteClick = jest.fn<void, [WriteOffTO]>();
        render(<WriteOffStaffGroupCard group={makeGroup()} onDeleteClick={onDeleteClick}/>);
        fireEvent.click(screen.getByRole("button", { name: "Expand Fatima" }));

        fireEvent.click(screen.getByRole("button", { name: "Delete spoilage entry" }));

        expect(onDeleteClick).toHaveBeenCalledWith(makeEntry(1));
    });
});

describe("WriteOffStaffGroupCard defaultExpanded", () => {
    it("opens expanded when asked and stays collapsed by default", () => {
        const { unmount } = render(<WriteOffStaffGroupCard group={makeGroup()} onDeleteClick={jest.fn<void, [WriteOffTO]>()}/>);
        expect(screen.queryByTestId("write-off-card-1")).toBeNull();
        unmount();

        render(<WriteOffStaffGroupCard group={makeGroup()} onDeleteClick={jest.fn<void, [WriteOffTO]>()} defaultExpanded/>);
        expect(screen.getByTestId("write-off-card-1")).toBeTruthy();
    });
});
