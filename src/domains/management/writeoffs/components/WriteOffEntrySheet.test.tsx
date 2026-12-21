import { jest, describe, it, expect, beforeAll } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { WriteOffEntrySheet, resolveForWhom } from "./WriteOffEntrySheet";
import type { WriteOffDraft } from "./WriteOffEntrySheet";
import type { WriteOffPersonOption, WriteOffPickerItem, WriteOffPickerTO } from "../types";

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
            makeItem({ itemType: "PRODUCT", itemId: 32, displayName: "Ranch Sauce", unit: "GRAMS" }),
            makeItem({ itemType: "PRODUCT", itemId: 33, displayName: "Vinegar", unit: null }),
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
        it("lists the three group headings in server order", () => {
            renderSheet();

            openItemList();

            const text = screen.getByRole("listbox").textContent ?? "";
            expect(text.indexOf("Menu items")).toBeGreaterThanOrEqual(0);
            expect(text.indexOf("Menu items")).toBeLessThan(text.indexOf("Components"));
            expect(text.indexOf("Components")).toBeLessThan(text.indexOf("Products"));
        });

        it("lists a name once when it is both a component and a product, keeping the component", () => {
            renderSheet();

            openItemList();

            expect(screen.getAllByRole("option", { name: "Ranch Sauce" })).toHaveLength(1);
            expect(screen.getByRole("listbox").textContent).toContain("Components");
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
            expect(screen.queryByText(/1 kg is 1000 g/)).toBeNull();
            expect(quantityInput().getAttribute("inputmode")).toBe("numeric");
        });

        it("shows ml and the millilitres helper for an ML product", () => {
            renderSheet();

            pickItem(/^Milk$/);

            expect(screen.getByText("ml")).toBeTruthy();
            expect(screen.queryByText(/1 L is 1000 ml/)).toBeNull();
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

            pickItem(/^Vinegar$/);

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

const PEOPLE: WriteOffPersonOption[] = [
    { staffId: 7, name: "Ahmed Ali", branchName: "Riffa" },
    { staffId: 8, name: "Sara Khan", branchName: "Riffa" },
];

function renderManagerSheet(onSubmit = jest.fn<Promise<void>, [WriteOffDraft]>().mockResolvedValue(undefined)) {
    render(
        <WriteOffEntrySheet
            open
            onClose={jest.fn<void, []>()}
            picker={{ ...makePicker(), people: PEOPLE }}
            onSubmit={onSubmit}
        />,
    );
    return { onSubmit };
}

function forWhomInput(): HTMLInputElement {
    const input = screen.getByTestId("write-off-for-whom");
    if (!(input instanceof HTMLInputElement)) throw new Error("for-whom is not an input");
    return input;
}

describe("WriteOffEntrySheet — for whom (MANAGER and above)", () => {
    it("is not shown when the server sends no people list", () => {
        renderSheet();
        expect(screen.queryByTestId("write-off-for-whom")).toBeNull();
    });

    it("puts the hint in the placeholder, with no helper text under the field", () => {
        renderManagerSheet();

        expect(forWhomInput().getAttribute("placeholder")).toBe("Empty = you. Pick staff or type a name");
        expect(screen.queryByText(/Leave empty for yourself/)).toBeNull();
    });

    it("books to the manager themselves when left empty", async () => {
        const { onSubmit } = renderManagerSheet();
        fillValidGramsForm();

        fireEvent.click(saveButton());

        await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
        expect(onSubmit.mock.calls[0][0]).toMatchObject({ forStaffId: null, forName: null });
    });

    it("sends the picked staff member's id", async () => {
        const { onSubmit } = renderManagerSheet();
        fillValidGramsForm();
        fireEvent.keyDown(forWhomInput(), { key: "ArrowDown" });
        fireEvent.click(screen.getByRole("option", { name: /Sara Khan/ }));

        fireEvent.click(saveButton());

        await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
        expect(onSubmit.mock.calls[0][0]).toMatchObject({ forStaffId: 8, forName: null });
    });

    it("sends a typed name for someone with no account", async () => {
        const { onSubmit } = renderManagerSheet();
        fillValidGramsForm();
        fireEvent.change(forWhomInput(), { target: { value: "  Investor Yousif " } });

        fireEvent.click(saveButton());

        await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
        expect(onSubmit.mock.calls[0][0]).toMatchObject({ forStaffId: null, forName: "Investor Yousif" });
    });

    it("caps a typed name at 100 characters", () => {
        renderManagerSheet();
        expect(forWhomInput().maxLength).toBe(100);
    });
});

describe("WriteOffEntrySheet with a fixed reason (a cook)", () => {
    function renderCookSheet() {
        const onSubmit = jest.fn<Promise<void>, [WriteOffDraft]>().mockResolvedValue(undefined);
        render(
            <WriteOffEntrySheet open onClose={jest.fn<void, []>()} picker={makePicker()} onSubmit={onSubmit} fixedReason="STAFF_FOOD" />,
        );
        return { onSubmit };
    }

    it("shows no Reason field", () => {
        renderCookSheet();

        expect(screen.queryByTestId("write-off-reason")).toBeNull();
        expect(screen.queryByLabelText("Reason")).toBeNull();
    });

    it("can be saved with only an item and a quantity, and sends staff food", async () => {
        const { onSubmit } = renderCookSheet();
        pickItem(/^Mozzarella$/);
        typeQuantity("311");

        expect(saveButton().disabled).toBe(false);
        fireEvent.click(saveButton());

        await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
        expect(onSubmit.mock.calls[0][0]).toEqual({
            itemType: "PRODUCT", itemId: 31, quantity: 311, reason: "STAFF_FOOD", note: null,
        });
    });
});

describe("WriteOffEntrySheet without a fixed reason (a manager)", () => {
    it("shows the Reason field and keeps Save disabled until one is picked", () => {
        renderSheet();
        pickItem(/^Mozzarella$/);
        typeQuantity("311");

        expect(screen.getByTestId("write-off-reason")).toBeTruthy();
        expect(saveButton().disabled).toBe(true);
        pickReason("Spoilage");
        expect(saveButton().disabled).toBe(false);
    });
});

describe("resolveForWhom", () => {
    it("matches a typed name to the one staff member with that name, any case", () => {
        expect(resolveForWhom(" ahmed ali ", PEOPLE)).toEqual({ forStaffId: 7, forName: null });
    });

    it("keeps a typed name as a name when two staff members share it", () => {
        const twins = [...PEOPLE, { staffId: 9, name: "Ahmed Ali", branchName: "Muharraq" }];
        expect(resolveForWhom("Ahmed Ali", twins)).toEqual({ forStaffId: null, forName: "Ahmed Ali" });
    });

    it("treats a blank name as nobody", () => {
        expect(resolveForWhom("   ", PEOPLE)).toEqual({ forStaffId: null, forName: null });
    });
});
