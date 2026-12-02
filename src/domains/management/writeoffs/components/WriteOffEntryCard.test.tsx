import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { WriteOffEntryCard } from "./WriteOffEntryCard";
import type { WriteOffTO } from "../types";

function makeEntry(overrides: Partial<WriteOffTO> = {}): WriteOffTO {
    return {
        id: 7,
        itemType: "PRODUCT",
        itemId: 41,
        itemName: "Mozzarella",
        quantity: 500,
        unit: "GRAMS",
        reason: "SPOILAGE",
        reasonLabel: "Spoilage",
        reasonGroup: "WASTE",
        note: "left out overnight",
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

function renderCard(entry: WriteOffTO, showOwnerDetails: boolean = false) {
    const onDeleteClick = jest.fn<void, [WriteOffTO]>();
    const { container } = render(
        <WriteOffEntryCard entry={entry} showOwnerDetails={showOwnerDetails} onDeleteClick={onDeleteClick} />
    );
    return { onDeleteClick, text: container.textContent ?? "" };
}

describe("WriteOffEntryCard", () => {
    it("shows the item, quantity with unit, reason label, note and HH:mm", () => {
        const { text } = renderCard(makeEntry());

        expect(text).toContain("Mozzarella");
        expect(screen.getByTestId("write-off-card-quantity").textContent).toBe("500 g");
        expect(text).toContain("Spoilage");
        expect(text).toContain("left out overnight");
        expect(text).toContain("13:05");
        expect(text).not.toContain("2026");
        expect(screen.queryByTestId("write-off-card-owner-details")).toBeNull();
    });

    it("adds date-time, inputer and branch when showing owner details", () => {
        const { text } = renderCard(makeEntry(), true);

        expect(text).toContain("1 Dec 2026, 13:05");
        expect(screen.getByTestId("write-off-card-owner-details").textContent).toBe("Ali · Hidd");
    });

    it("renders an em dash for a null inputer and branch", () => {
        renderCard(makeEntry({ inputerName: null, branchName: null }), true);

        expect(screen.getByTestId("write-off-card-owner-details").textContent).toBe("— · —");
    });

    it("renders an em dash for a null quantity", () => {
        renderCard(makeEntry({ quantity: null, source: "IMPORT" }), true);

        expect(screen.getByTestId("write-off-card-quantity").textContent).toBe("—");
    });

    it("omits the note when there is none", () => {
        const { text } = renderCard(makeEntry({ note: null }));

        expect(text).not.toContain("left out overnight");
    });

    it("shows the delete button only when deletable", () => {
        renderCard(makeEntry({ deletable: false }));

        expect(screen.queryByRole("button", { name: "Delete spoilage entry" })).toBeNull();
    });

    it("calls onDeleteClick with the entry when delete is clicked", () => {
        const entry = makeEntry();
        const { onDeleteClick } = renderCard(entry);

        fireEvent.click(screen.getByRole("button", { name: "Delete spoilage entry" }));

        expect(onDeleteClick).toHaveBeenCalledWith(entry);
    });

    it("never renders a BD amount", () => {
        const { text } = renderCard(makeEntry(), true);

        expect(text).not.toMatch(/BD|BHD/);
    });
});
