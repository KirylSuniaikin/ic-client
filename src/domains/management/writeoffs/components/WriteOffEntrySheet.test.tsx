import { jest, describe, it, expect, beforeAll } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { WriteOffEntrySheet } from "./WriteOffEntrySheet";
import type { WriteOffDraft } from "./WriteOffEntrySheet";
import type { WriteOffPickerItem, WriteOffPickerTO } from "../types";

function makeItem(overrides: Partial<WriteOffPickerItem>): WriteOffPickerItem {
    return {
        itemType: "PRODUCT",
        itemId: 1,
        displayName: "Item",
        category: null,
        unit: "GRAMS",
        ...overrides,
    };
}

function makePicker(): WriteOffPickerTO {
    return {
        items: [
            makeItem({ itemType: "MENU_ITEM", itemId: 10, displayName: "Pepperoni Pizza Medium", category: "Pizza", unit: "PIECES" }),
            makeItem({ itemType: "COMPONENT", itemId: 20, displayName: "Ranch Sauce", unit: "GRAMS" }),
            makeItem({ itemType: "PRODUCT", itemId: 30, displayName: "Milk", unit: "ML" }),
            makeItem({ itemType: "PRODUCT", itemId: 31, displayName: "Mozzarella", unit: "GRAMS" }),
            makeItem({ itemType: "PRODUCT", itemId: 32, displayName: "Ranch Sauce", unit: null }),
        ],
        reasons: [
            { reason: "SPOILAGE", label: "Spoilage", group: "WASTE" },
            { reason: "STAFF_FOOD", label: "Staff Food", group: "STAFF_MEALS" },
            { reason: "FRIENDS", label: "Friends", group: "OWNER_WITHDRAWAL_IN_KIND" },
        ],
    };
}

function renderSheet(onSubmit = jest.fn<Promise<void>, [WriteOffDraft]>().mockResolvedValue(undefined)) {
    render(<WriteOffEntrySheet open onClose={jest.fn<void, []>()} picker={makePicker()} onSubmit={onSubmit} />);
    return { onSubmit };
}

function itemInput(): HTMLInputElement {
    const input = screen.getByTestId("write-off-item-input");
    if (!(input instanceof HTMLInputElement)) throw new Error("item is not an input");
    return input;
}

function quantityInput(): HTMLInputElement {
    const input = screen.getByTestId("write-off-quantity");
    if (!(input instanceof HTMLInputElement)) throw new Error("quantity is not an input");
    return input;
}

function noteInput(): HTMLTextAreaElement {
    const input = screen.getByTestId("write-off-note");
    if (!(input instanceof HTMLTextAreaElement)) throw new Error("note is not a textarea");
    return input;
}

function saveButton(): HTMLButtonElement {
    // The testid lands on the <button> itself, whose `disabled` is what the tests read.
    const button = screen.getByTestId("write-off-save");
    if (!(button instanceof HTMLButtonElement)) throw new Error("save is not a button");
    return button;
}

function reasonCombobox(): HTMLElement {
    return within(screen.getByTestId("write-off-reason")).getByRole("combobox");
}

function openItemList(): void {
    fireEvent.keyDown(itemInput(), { key: "ArrowDown" });
}

function pickItem(name: RegExp): void {
    fireEvent.change(itemInput(), { target: { value: "" } });
    openItemList();
    fireEvent.click(screen.getByRole("option", { name }));
}

function pickReason(label: string): void {
    fireEvent.mouseDown(reasonCombobox());
    fireEvent.click(screen.getByRole("option", { name: label }));
}

function typeQuantity(value: string): void {
    fireEvent.change(quantityInput(), { target: { value } });
}

function fillValidGramsForm(): void {
    pickItem(/^Mozzarella$/);
    typeQuantity("311");
    pickReason("Spoilage");
}

beforeAll(() => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("WriteOffEntrySheet", () => {
    describe("item picker", () => {
        it("filters the items by any part of the name, ignoring case", () => {
            renderSheet();

            itemInput().focus();
            fireEvent.change(itemInput(), { target: { value: "ZZAR" } });

            const names = screen.getAllByRole("option").map(o => o.textContent);
            expect(names).toEqual(["Mozzarella"]);
        });

        it("lists the three group headings in server order", () => {
            renderSheet();

            openItemList();

            const text = screen.getByRole("listbox").textContent ?? "";
            expect(text.indexOf("Menu items")).toBeGreaterThanOrEqual(0);
            expect(text.indexOf("Menu items")).toBeLessThan(text.indexOf("Components"));
            expect(text.indexOf("Components")).toBeLessThan(text.indexOf("Products"));
        });

        it("lists the same name under two types as two options", () => {
            renderSheet();

            openItemList();

            expect(screen.getAllByRole("option", { name: "Ranch Sauce" })).toHaveLength(2);
        });

        it("shows a menu item's category as a secondary line", () => {
            renderSheet();

            openItemList();

            expect(screen.getByRole("option", { name: /Pepperoni Pizza Medium/ }).textContent).toContain("Pizza");
        });

        it("filters options by typed text, case-insensitively", () => {
            renderSheet();
            itemInput().focus();

            fireEvent.change(itemInput(), { target: { value: "MOZZ" } });

            expect(screen.getAllByRole("option").map(o => o.textContent)).toEqual(["Mozzarella"]);
        });
    });

    describe("quantity", () => {
        it("is disabled until an item is chosen", () => {
            renderSheet();

            expect(quantityInput().disabled).toBe(true);
        });

        it("shows g, the grams helper and a numeric keyboard for a GRAMS product", () => {
            renderSheet();

            pickItem(/^Mozzarella$/);

            expect(quantityInput().disabled).toBe(false);
            expect(screen.getByText("g")).toBeTruthy();
            expect(screen.getByText("Whole grams — 1 kg is 1000 g")).toBeTruthy();
            expect(quantityInput().getAttribute("inputmode")).toBe("numeric");
        });

        it("shows ml and the millilitres helper for an ML product", () => {
            renderSheet();

            pickItem(/^Milk$/);

            expect(screen.getByText("ml")).toBeTruthy();
            expect(screen.getByText("Whole millilitres — 1 L is 1000 ml")).toBeTruthy();
        });

        it("shows pcs and a decimal keyboard for a menu item", () => {
            renderSheet();

            pickItem(/Pepperoni Pizza Medium/);

            expect(screen.getByText("pcs")).toBeTruthy();
            expect(quantityInput().getAttribute("inputmode")).toBe("decimal");
        });

        it("rejects the decimal point for a GRAMS item, so 0.311 stays 0", () => {
            renderSheet();
            pickItem(/^Mozzarella$/);
            pickReason("Spoilage");

            for (const keystroke of ["0", "0.", "0.3", "0.31", "0.311"]) typeQuantity(keystroke);

            expect(quantityInput().value).toBe("0");
            expect(saveButton().disabled).toBe(true);
        });

        it("rejects an eighth integer digit", () => {
            renderSheet();
            pickItem(/^Mozzarella$/);

            typeQuantity("1234567");
            typeQuantity("12345678");

            expect(quantityInput().value).toBe("1234567");
        });

        it("shows no unit and the no-cost hint for a unit-less product", () => {
            renderSheet();

            openItemList();
            // Options keep server order, so the PRODUCT "Ranch Sauce" is the second of the two.
            fireEvent.click(screen.getAllByRole("option", { name: "Ranch Sauce" })[1]);

            expect(screen.getByText("no unit")).toBeTruthy();
            expect(screen.getByText("This product has no unit set — it will be saved without a cost")).toBeTruthy();
        });

        it("clears the quantity when the item changes", () => {
            renderSheet();
            pickItem(/Pepperoni Pizza Medium/);
            typeQuantity("2");

            pickItem(/^Mozzarella$/);

            expect(quantityInput().value).toBe("");
        });
    });

    describe("reason", () => {
        it("lists the reasons in picker order by label", () => {
            renderSheet();

            fireEvent.mouseDown(reasonCombobox());

            expect(screen.getAllByRole("option").map(o => o.textContent)).toEqual(["Spoilage", "Staff Food", "Friends"]);
        });
    });

    describe("save", () => {
        it("stays disabled until item, quantity and reason are all set", () => {
            renderSheet();
            expect(saveButton().disabled).toBe(true);

            pickItem(/^Mozzarella$/);
            expect(saveButton().disabled).toBe(true);

            typeQuantity("311");
            expect(saveButton().disabled).toBe(true);

            pickReason("Spoilage");
            expect(saveButton().disabled).toBe(false);
        });

        it("submits the draft with quantity 311 and a trimmed note", async () => {
            const { onSubmit } = renderSheet();
            fillValidGramsForm();
            fireEvent.change(noteInput(), { target: { value: "  left out  " } });

            fireEvent.click(saveButton());

            await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
            expect(onSubmit.mock.calls[0][0]).toEqual({
                itemType: "PRODUCT",
                itemId: 31,
                quantity: 311,
                reason: "SPOILAGE",
                note: "left out",
            });
        });

        it("sends a whitespace-only note as null", async () => {
            const { onSubmit } = renderSheet();
            pickItem(/Pepperoni Pizza Medium/);
            typeQuantity("2");
            pickReason("Staff Food");
            fireEvent.change(noteInput(), { target: { value: "   " } });

            fireEvent.click(saveButton());

            await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
            expect(onSubmit.mock.calls[0][0]).toEqual({
                itemType: "MENU_ITEM",
                itemId: 10,
                quantity: 2,
                reason: "STAFF_FOOD",
                note: null,
            });
        });

        it("caps the note at 500 characters", () => {
            renderSheet();

            expect(noteInput().maxLength).toBe(500);
        });

        it("shows the rejection in the Alert and keeps every field", async () => {
            const onSubmit = jest.fn<Promise<void>, [WriteOffDraft]>()
                .mockRejectedValue(new Error("it no longer exists — reload the page"));
            renderSheet(onSubmit);
            fillValidGramsForm();
            fireEvent.change(noteInput(), { target: { value: "bin" } });

            fireEvent.click(saveButton());

            expect((await screen.findByTestId("write-off-entry-error")).textContent)
                .toContain("it no longer exists — reload the page");
            expect(itemInput().value).toBe("Mozzarella");
            expect(quantityInput().value).toBe("311");
            expect(reasonCombobox().textContent).toBe("Spoilage");
            expect(noteInput().value).toBe("bin");
            expect(saveButton().disabled).toBe(false);
        });

        it("reads Saving… and is disabled while the save is pending", async () => {
            let resolveSave: () => void = () => undefined;
            const onSubmit = jest.fn<Promise<void>, [WriteOffDraft]>().mockReturnValue(
                new Promise<void>(resolve => { resolveSave = resolve; })
            );
            renderSheet(onSubmit);
            fillValidGramsForm();

            fireEvent.click(saveButton());

            await waitFor(() => expect(saveButton().textContent).toBe("Saving…"));
            expect(saveButton().disabled).toBe(true);
            fireEvent.click(saveButton());
            expect(onSubmit).toHaveBeenCalledTimes(1);

            resolveSave();
            await waitFor(() => expect(saveButton().textContent).toBe("Save spoilage entry"));
        });
    });
});
