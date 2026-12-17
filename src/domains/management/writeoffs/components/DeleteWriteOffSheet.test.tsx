import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { DeleteWriteOffSheet } from "./DeleteWriteOffSheet";
import type { WriteOffTO } from "../types";

function makeEntry(overrides: Partial<WriteOffTO> = {}): WriteOffTO {
    return {
        id: 7,
        itemType: "MENU_ITEM",
        itemId: 10,
        itemName: "Pepperoni Pizza Medium",
        quantity: 2,
        unit: "PIECES",
        reason: "STAFF_FOOD",
        reasonLabel: "Staff Food",
        reasonGroup: "STAFF_MEALS",
        note: null,
        branchId: "branch-1",
        branchName: "Hidd",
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

function renderSheet(entry: WriteOffTO | null) {
    const onCancel = jest.fn<void, []>();
    const onConfirm = jest.fn<Promise<void>, [WriteOffTO]>().mockResolvedValue(undefined);
    render(<DeleteWriteOffSheet entry={entry} onCancel={onCancel} onConfirm={onConfirm} />);
    return { onCancel, onConfirm };
}

describe("DeleteWriteOffSheet", () => {
    it("shows the question, item name and quantity when an entry is set", () => {
        renderSheet(makeEntry());

        expect(screen.getByText("Delete this spoilage entry?")).toBeTruthy();
        expect(screen.getByText("Pepperoni Pizza Medium · 2 pcs")).toBeTruthy();
    });

    it("renders nothing when entry is null", () => {
        renderSheet(null);

        expect(screen.queryByTestId("delete-write-off-sheet")).toBeNull();
        expect(screen.queryByText("Delete this spoilage entry?")).toBeNull();
    });

    it("calls onCancel when Cancel is clicked", () => {
        const { onCancel, onConfirm } = renderSheet(makeEntry());

        fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

        expect(onCancel).toHaveBeenCalledTimes(1);
        expect(onConfirm).not.toHaveBeenCalled();
    });

    it("calls onConfirm with the entry when Delete is clicked", async () => {
        const entry = makeEntry();
        const { onConfirm } = renderSheet(entry);

        fireEvent.click(screen.getByRole("button", { name: "Delete" }));

        await waitFor(() => expect(onConfirm).toHaveBeenCalledWith(entry));
    });
});
