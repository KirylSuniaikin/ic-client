import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import { KeetaOptionSheet } from "./KeetaOptionSheet";
import { useKeetaCatalog } from "../../hooks/useKeetaCatalog";
import { useKeetaGroups } from "../../hooks/useKeetaGroups";
import {
    createKeetaOption,
    fetchKeetaCategories,
    fetchKeetaGroups,
    fetchKeetaProducts,
    fetchKeetaSources,
    replaceKeetaOptionGroups,
    setKeetaOptionRelatedProduct,
    updateKeetaOption,
} from "../../../../../shared/api/keeta";
import { KeetaApiError } from "../../types";
import type { KeetaOptionTO } from "../../types";
import { makeCategory, makeGroup, makeProductSummary, makeSources } from "../../keetaCatalogFixtures.testutil";
import { makeOption } from "../../keetaGroupFixtures.testutil";

jest.mock("../../../../../shared/api/keeta");

const mockCategories = jest.mocked(fetchKeetaCategories);
const mockProducts = jest.mocked(fetchKeetaProducts);
const mockGroups = jest.mocked(fetchKeetaGroups);
const mockSources = jest.mocked(fetchKeetaSources);
const mockCreate = jest.mocked(createKeetaOption);
const mockUpdate = jest.mocked(updateKeetaOption);
const mockRelated = jest.mocked(setKeetaOptionRelatedProduct);
const mockNested = jest.mocked(replaceKeetaOptionGroups);

const EXTRAS = makeGroup({ id: 21, code: "grp-21", displayName: "Extras" });
const DOUGH = makeGroup({ id: 22, code: "grp-22", role: "DOUGH", displayName: "Choose your dough" });
const SAUCES = makeGroup({ id: 23, code: "grp-23", displayName: "Sauces" });
const DRINKS = makeCategory({ id: 2, code: "cat-2", name: "Drinks", displayName: "Drinks", sequence: 20 });
const COLA = makeProductSummary({ id: 31, code: "spu-31", categoryId: 2, displayName: "Cola" });
const PEPPERONI = makeProductSummary({ id: 11, categoryId: 1, displayName: "Pepperoni Medium" });
const MUSHROOMS = makeOption({ id: 90, groupId: 21, displayName: "Mushrooms", name: null, keetaPrice: 0.5 });

interface HarnessProps {
    option: KeetaOptionTO | null;
    offered?: KeetaOptionTO[];
    onChanged: () => void;
    onClose: () => void;
}

function Harness({ option, offered = [], onChanged, onClose }: HarnessProps): React.JSX.Element {
    const catalog = useKeetaCatalog();
    const actions = useKeetaGroups(catalog.reloadGroups);
    return (
        <KeetaOptionSheet open group={EXTRAS} option={option} offered={offered} catalog={catalog} actions={actions} onChanged={onChanged} onClose={onClose} />
    );
}

interface OpenResult {
    onChanged: () => void;
    onClose: () => void;
}

async function openSheet(option: KeetaOptionTO | null, offered: KeetaOptionTO[] = []): Promise<OpenResult> {
    const onChanged = jest.fn<void, []>();
    const onClose = jest.fn<void, []>();
    render(<Harness option={option} offered={offered} onChanged={onChanged} onClose={onClose} />);
    await screen.findByTestId("keeta-option-form");
    // The product list and the groups feed two of the pickers; wait for both before touching them.
    await waitFor(() => expect(mockProducts.mock.calls).toContainEqual([]));
    await waitFor(() => expect(mockGroups).toHaveBeenCalled());
    return { onChanged, onClose };
}

function input(testId: string): HTMLInputElement {
    return screen.getByTestId(testId) as HTMLInputElement;
}

function type(testId: string, value: string): void {
    fireEvent.change(screen.getByTestId(testId), { target: { value } });
}

function selectOf(testId: string): HTMLElement {
    return within(screen.getByTestId(testId)).getByRole("combobox");
}

async function choose(testId: string, name: string): Promise<void> {
    fireEvent.mouseDown(selectOf(testId));
    fireEvent.click(await screen.findByRole("option", { name }));
}

function save(): void {
    fireEvent.click(screen.getByTestId("keeta-option-save"));
}

function isDisabled(testId: string): boolean {
    return (screen.getByTestId(testId) as HTMLButtonElement).disabled;
}

beforeEach(() => {
    mockCategories.mockResolvedValue([makeCategory({ id: 1, displayName: "Pizza" }), DRINKS]);
    mockProducts.mockResolvedValue([PEPPERONI, COLA]);
    mockGroups.mockResolvedValue([EXTRAS, DOUGH, SAUCES]);
    mockSources.mockResolvedValue(
        makeSources({
            extras: [
                { id: 8, name: "Mushrooms", size: null },
                { id: 9, name: "Olives", size: null },
            ],
            toppings: [{ id: 3, name: "Ranch" }],
        })
    );
    mockCreate.mockResolvedValue(makeOption({ id: 95 }));
    mockUpdate.mockResolvedValue(MUSHROOMS);
    mockRelated.mockResolvedValue(MUSHROOMS);
    mockNested.mockResolvedValue(MUSHROOMS);
});

describe("KeetaOptionSheet: creating an option", () => {
    it("creates an option made from an extra, carrying the source with the price", async () => {
        const { onChanged, onClose } = await openSheet(null);

        await choose("keeta-option-source-kind", "Extra");
        await choose("keeta-option-source-item", "Olives");
        type("keeta-option-price", "0.50");
        save();

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockCreate).toHaveBeenCalledWith(21, { name: null, nameAr: null, keetaPrice: 0.5, source: { kind: "EXTRA", id: 9 } });
        expect(onChanged).toHaveBeenCalledTimes(1);
        expect(mockRelated).not.toHaveBeenCalled();
        expect(mockNested).not.toHaveBeenCalled();
    });

    it("creates a free option from its names, and cannot be saved without a name", async () => {
        const { onClose } = await openSheet(null);

        expect(isDisabled("keeta-option-save")).toBe(true);
        type("keeta-option-name", "  Chili flakes ");
        type("keeta-option-name-ar", "رقائق الفلفل");
        expect(isDisabled("keeta-option-save")).toBe(false);
        save();

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockCreate).toHaveBeenCalledWith(21, { name: "Chili flakes", nameAr: "رقائق الفلفل", keetaPrice: null, source: null });
    });

    it("lets a sourced option go without a name, since it takes the item's", async () => {
        await openSheet(null);

        await choose("keeta-option-source-kind", "Drizzle");

        expect(isDisabled("keeta-option-save")).toBe(true);
        await choose("keeta-option-source-item", "Ranch");
        expect(isDisabled("keeta-option-save")).toBe(false);
    });

    it("cannot be saved with a kind picked but no item chosen", async () => {
        await openSheet(null);

        await choose("keeta-option-source-kind", "Extra");
        type("keeta-option-name", "Mushrooms");

        expect(isDisabled("keeta-option-save")).toBe(true);
    });

    it("forgets the item chosen for one kind when another kind is picked", async () => {
        await openSheet(null);
        await choose("keeta-option-source-kind", "Extra");
        await choose("keeta-option-source-item", "Olives");

        await choose("keeta-option-source-kind", "Drizzle");

        expect(isDisabled("keeta-option-save")).toBe(true);
    });

    it("leaves out an item the group already offers", async () => {
        await openSheet(null, [makeOption({ id: 90, sourceKind: "EXTRA", sourceId: 8 })]);

        await choose("keeta-option-source-kind", "Extra");
        fireEvent.mouseDown(selectOf("keeta-option-source-item"));

        expect(await screen.findByRole("option", { name: "Olives" })).toBeTruthy();
        expect(screen.queryByRole("option", { name: "Mushrooms" })).toBeNull();
    });

    it("refuses a price with three decimals before asking the server", async () => {
        await openSheet(null);
        type("keeta-option-name", "Chili flakes");

        type("keeta-option-price", "0.125");

        expect(screen.getByTestId("keeta-option-form").textContent).toContain("Enter an amount such as 0.50, with up to 2 decimals.");
        expect(isDisabled("keeta-option-save")).toBe(true);
    });

    it("shows the server's refusal of a source the group has had and keeps the sheet open", async () => {
        mockCreate.mockRejectedValue(new KeetaApiError("The group already has the option opt-12 for this source, which was deleted", 409));
        const { onChanged, onClose } = await openSheet(null);
        await choose("keeta-option-source-kind", "Extra");
        await choose("keeta-option-source-item", "Olives");

        save();

        expect((await screen.findByTestId("keeta-option-error")).textContent).toContain("The group already has the option opt-12");
        expect(onClose).not.toHaveBeenCalled();
        expect(onChanged).not.toHaveBeenCalled();
    });
});

describe("KeetaOptionSheet: editing an option", () => {
    it("shows what the option is made from, which cannot change, and its inherited name as the placeholder", async () => {
        await openSheet(MUSHROOMS);

        expect(screen.getByTestId("keeta-option-made-from").textContent).toBe("Made from: Extra. This cannot be changed.");
        expect(screen.queryByTestId("keeta-option-source-kind")).toBeNull();
        expect(input("keeta-option-name").value).toBe("");
        expect(input("keeta-option-name-ar").value).toBe("");
        expect(input("keeta-option-name").placeholder).toBe("Mushrooms");
        expect(input("keeta-option-price").value).toBe("0.5");
    });

    it("sends the changed names and price, and nothing about the relation when it did not change", async () => {
        const { onChanged, onClose } = await openSheet(MUSHROOMS);

        type("keeta-option-name", "Button mushrooms");
        type("keeta-option-price", "0.75");
        save();

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockUpdate).toHaveBeenCalledWith(90, { name: "Button mushrooms", nameAr: null, keetaPrice: 0.75 });
        expect(mockRelated).not.toHaveBeenCalled();
        expect(mockNested).not.toHaveBeenCalled();
        expect(onChanged).toHaveBeenCalledTimes(1);
    });

    it("needs a name on a free option, and shows the server's refusal of a rename", async () => {
        mockUpdate.mockRejectedValue(new KeetaApiError("A name is required for an option", 422));
        await openSheet(makeOption({ id: 92, sourceKind: null, sourceId: null, name: "Chili flakes", displayName: "Chili flakes" }));

        type("keeta-option-name", "");
        expect(isDisabled("keeta-option-save")).toBe(true);
        type("keeta-option-name", "Chili");
        save();

        expect((await screen.findByTestId("keeta-option-error")).textContent).toContain("A name is required for an option");
    });
});

describe("KeetaOptionSheet: the related product", () => {
    it("binds the option to a product as a size by default and sends that SKU", async () => {
        const { onClose } = await openSheet(MUSHROOMS);

        await choose("keeta-option-related-product", "Cola · Drinks");
        save();

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockRelated).toHaveBeenCalledWith(90, { productId: 31, kind: "SKU" });
        expect(mockUpdate).not.toHaveBeenCalled();
    });

    it("binds the option as a whole product when SPU is picked", async () => {
        await openSheet(MUSHROOMS);

        await choose("keeta-option-related-product", "Cola · Drinks");
        fireEvent.click(screen.getByTestId("keeta-option-related-kind-spu"));
        save();

        await waitFor(() => expect(mockRelated).toHaveBeenCalledWith(90, { productId: 31, kind: "SPU" }));
    });

    it("clears the relation with no product and no kind", async () => {
        const bound = makeOption({ id: 90, relatedProductId: 31, relatedKind: "SKU", relatedProductName: "Cola" });
        const { onClose } = await openSheet(bound);
        expect(screen.getByTestId("keeta-option-related-kind-sku").getAttribute("aria-pressed")).toBe("true");

        await choose("keeta-option-related-product", "None");
        save();

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockRelated).toHaveBeenCalledWith(90, { productId: null, kind: null });
    });

    it("names the product an option is bound to even before the product list has arrived", async () => {
        mockProducts.mockReturnValue(new Promise(() => undefined));
        render(
            <Harness option={makeOption({ id: 90, relatedProductId: 77, relatedKind: "SPU", relatedProductName: "Old product" })} onChanged={jest.fn()} onClose={jest.fn()} />
        );

        await screen.findByTestId("keeta-option-form");

        expect(screen.getByTestId("keeta-option-related-product").textContent).toContain("Product 77");
    });

    it("shows why the products could not be read", async () => {
        mockProducts.mockRejectedValue(new KeetaApiError("Products unavailable", 500));
        render(<Harness option={MUSHROOMS} onChanged={jest.fn()} onClose={jest.fn()} />);

        expect((await screen.findByTestId("keeta-option-related-error")).textContent).toContain("Products unavailable");
    });

    it("shows the server's refusal of a SKU that would nest too deep and keeps the sheet open", async () => {
        mockRelated.mockRejectedValue(new KeetaApiError("The product's groups go deeper: that is more than two layers", 422));
        const { onClose } = await openSheet(MUSHROOMS);

        await choose("keeta-option-related-product", "Cola · Drinks");
        save();

        expect((await screen.findByTestId("keeta-option-error")).textContent).toContain("more than two layers");
        expect(onClose).not.toHaveBeenCalled();
    });
});

describe("KeetaOptionSheet: the nested groups", () => {
    function groupRows(): string[] {
        return screen.getAllByTestId(/^keeta-option-groups-row-\d+$/).map(row => row.textContent ?? "");
    }

    function groupHandle(id: number): HTMLButtonElement {
        const element = screen.getByTestId(`keeta-option-groups-row-${id}-handle`);
        if (!(element instanceof HTMLButtonElement)) throw new Error(`The handle of group ${id} is not a button`);
        return element;
    }

    it("saves the nested groups in the order they were arranged", async () => {
        const { onClose } = await openSheet(MUSHROOMS);

        await choose("keeta-option-groups-add", "Choose your dough (Dough)");
        await choose("keeta-option-groups-add", "Sauces (Custom)");
        fireEvent.keyDown(screen.getByTestId("keeta-option-groups-row-22-handle"), { key: "ArrowDown" });
        expect(groupRows()[0]).toContain("Sauces");
        save();

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockNested).toHaveBeenCalledWith(90, [23, 22]);
        expect(mockRelated).not.toHaveBeenCalled();
    });

    it("sends nothing for a move of the nested groups until Save is pressed", async () => {
        const { onClose } = await openSheet(MUSHROOMS);
        await choose("keeta-option-groups-add", "Choose your dough (Dough)");
        await choose("keeta-option-groups-add", "Sauces (Custom)");

        fireEvent.keyDown(groupHandle(22), { key: "ArrowDown" });

        expect(groupRows()[0]).toContain("Sauces");
        expect(mockNested).not.toHaveBeenCalled();
        expect(onClose).not.toHaveBeenCalled();
        save();
        await waitFor(() => expect(mockNested).toHaveBeenCalledWith(90, [23, 22]));
    });

    it("locks the handles of the nested groups while the save is running, so the order sent is the order saved", async () => {
        mockNested.mockImplementation(() => new Promise<KeetaOptionTO>(() => undefined));
        await openSheet(MUSHROOMS);
        await choose("keeta-option-groups-add", "Choose your dough (Dough)");
        await choose("keeta-option-groups-add", "Sauces (Custom)");

        save();

        await waitFor(() => expect(groupHandle(22).disabled).toBe(true));
        expect(groupHandle(23).disabled).toBe(true);
        fireEvent.keyDown(groupHandle(22), { key: "ArrowDown" });
        expect(groupRows()[0]).toContain("Choose your dough");
    });

    it("locks the handles of the nested groups together with Remove while the option is bound to a product", async () => {
        // The server never stores both a product and nested groups, but the sheet must hold the lock on data that has both.
        const both = makeOption({
            id: 90,
            relatedProductId: 31,
            relatedKind: "SKU",
            relatedProductName: "Cola",
            nestedGroups: [
                { groupId: 22, code: "grp-22", displayName: "Choose your dough", sequence: 10 },
                { groupId: 23, code: "grp-23", displayName: "Sauces", sequence: 20 },
            ],
        });

        await openSheet(both);

        expect(groupHandle(22).disabled).toBe(true);
        expect(groupHandle(23).disabled).toBe(true);
        expect(isDisabled("keeta-option-groups-remove-22")).toBe(true);
        fireEvent.keyDown(groupHandle(22), { key: "ArrowDown" });
        expect(groupRows()[0]).toContain("Choose your dough");
    });

    it("shows the groups an option opens now and removes one", async () => {
        const opening = makeOption({
            id: 90,
            nestedGroups: [
                { groupId: 22, code: "grp-22", displayName: "Choose your dough", sequence: 10 },
                { groupId: 23, code: "grp-23", displayName: "Sauces", sequence: 20 },
            ],
        });
        await openSheet(opening);
        expect(groupRows()).toEqual([expect.stringContaining("Choose your dough"), expect.stringContaining("Sauces")]);

        fireEvent.click(screen.getByTestId("keeta-option-groups-remove-22"));
        save();

        await waitFor(() => expect(mockNested).toHaveBeenCalledWith(90, [23]));
    });

    it("does not offer the group the option is in", async () => {
        await openSheet(MUSHROOMS);

        fireEvent.mouseDown(selectOf("keeta-option-groups-add"));

        expect(await screen.findByRole("option", { name: "Sauces (Custom)" })).toBeTruthy();
        expect(screen.queryByRole("option", { name: "Extras (Custom)" })).toBeNull();
    });
});

describe("KeetaOptionSheet: a related product or nested groups, never both", () => {
    const CLASH_WITH_GROUPS =
        "The option opens nested groups, and Keeta allows either nested groups or a related product, not both; remove the nested groups first";
    const CLASH_WITH_PRODUCT =
        "The option is bound to a product, and Keeta allows either a related product or nested groups, not both; clear the product first";

    it("blocks a related product while nested groups are chosen, in the server's words", async () => {
        const opening = makeOption({ id: 90, nestedGroups: [{ groupId: 22, code: "grp-22", displayName: "Choose your dough", sequence: 10 }] });
        await openSheet(opening);

        expect(screen.getByTestId("keeta-option-related-blocked").textContent).toBe(CLASH_WITH_GROUPS);
        expect(within(screen.getByTestId("keeta-option-related-product")).getByRole("combobox").getAttribute("aria-disabled")).toBe("true");
    });

    it("blocks nested groups while a related product is chosen, in the server's words", async () => {
        const bound = makeOption({ id: 90, relatedProductId: 31, relatedKind: "SKU", relatedProductName: "Cola" });
        await openSheet(bound);

        expect(screen.getByTestId("keeta-option-groups-blocked").textContent).toBe(CLASH_WITH_PRODUCT);
        expect(within(screen.getByTestId("keeta-option-groups-add")).getByRole("combobox").getAttribute("aria-disabled")).toBe("true");
    });

    it("blocks the nested groups as soon as a product is picked, and frees them when it is cleared", async () => {
        await openSheet(MUSHROOMS);
        expect(screen.queryByTestId("keeta-option-groups-blocked")).toBeNull();

        await choose("keeta-option-related-product", "Cola · Drinks");
        expect(screen.getByTestId("keeta-option-groups-blocked")).toBeTruthy();
        await choose("keeta-option-related-product", "None");

        expect(screen.queryByTestId("keeta-option-groups-blocked")).toBeNull();
    });

    it("blocks the product as soon as a group is added, and frees it when the group is removed", async () => {
        await openSheet(MUSHROOMS);
        expect(screen.queryByTestId("keeta-option-related-blocked")).toBeNull();

        await choose("keeta-option-groups-add", "Sauces (Custom)");
        expect(screen.getByTestId("keeta-option-related-blocked")).toBeTruthy();
        fireEvent.click(screen.getByTestId("keeta-option-groups-remove-23"));

        expect(screen.queryByTestId("keeta-option-related-blocked")).toBeNull();
    });

    it("clears the product before it sets nested groups, since the server checks what is stored", async () => {
        const bound = makeOption({ id: 90, relatedProductId: 31, relatedKind: "SKU", relatedProductName: "Cola" });
        const { onClose } = await openSheet(bound);

        await choose("keeta-option-related-product", "None");
        await choose("keeta-option-groups-add", "Sauces (Custom)");
        save();

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockRelated).toHaveBeenCalledWith(90, { productId: null, kind: null });
        expect(mockNested).toHaveBeenCalledWith(90, [23]);
        expect(mockRelated.mock.invocationCallOrder[0]).toBeLessThan(mockNested.mock.invocationCallOrder[0]);
    });

    it("clears the nested groups before it sets a product", async () => {
        const opening = makeOption({ id: 90, nestedGroups: [{ groupId: 23, code: "grp-23", displayName: "Sauces", sequence: 10 }] });
        const { onClose } = await openSheet(opening);

        fireEvent.click(screen.getByTestId("keeta-option-groups-remove-23"));
        await choose("keeta-option-related-product", "Cola · Drinks");
        save();

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockNested).toHaveBeenCalledWith(90, []);
        expect(mockRelated).toHaveBeenCalledWith(90, { productId: 31, kind: "SKU" });
        expect(mockNested.mock.invocationCallOrder[0]).toBeLessThan(mockRelated.mock.invocationCallOrder[0]);
    });
});

describe("KeetaOptionSheet: a save that only partly succeeds", () => {
    it("keeps the created option, says what was not saved, and retries only the rest", async () => {
        // What the server stored for the create: the draft had no price, so the answer has none.
        const created = makeOption({ id: 95, sourceKind: "EXTRA", sourceId: 9, displayName: "Olives", keetaPrice: null });
        mockCreate.mockResolvedValue(created);
        mockRelated.mockRejectedValueOnce(new KeetaApiError("The product offers the group this option is in", 422));
        mockRelated.mockResolvedValue({ ...created, relatedProductId: 31, relatedKind: "SKU" });
        const { onChanged, onClose } = await openSheet(null);
        await choose("keeta-option-source-kind", "Extra");
        await choose("keeta-option-source-item", "Olives");
        await choose("keeta-option-related-product", "Cola · Drinks");

        save();

        const alert = await screen.findByTestId("keeta-option-error");
        expect(alert.textContent).toContain("The option was saved, but its related product or nested groups were not");
        expect(alert.textContent).toContain("The product offers the group this option is in");
        expect(onChanged).toHaveBeenCalledTimes(1);
        expect(onClose).not.toHaveBeenCalled();
        expect(screen.getByTestId("keeta-option-made-from").textContent).toBe("Made from: Extra. This cannot be changed.");

        save();

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockCreate).toHaveBeenCalledTimes(1);
        expect(mockUpdate).not.toHaveBeenCalled();
        expect(mockRelated).toHaveBeenCalledTimes(2);
        expect(onChanged).toHaveBeenCalledTimes(2);
    });
});

describe("KeetaOptionSheet: the nested groups the server refuses", () => {
    it("shows the refusal of a third layer and keeps the sheet open without reporting a change", async () => {
        mockNested.mockRejectedValue(new KeetaApiError("Group 'Sauces' holds options that open groups of their own: that is more than two layers", 422));
        const { onChanged, onClose } = await openSheet(MUSHROOMS);

        await choose("keeta-option-groups-add", "Sauces (Custom)");
        save();

        expect((await screen.findByTestId("keeta-option-error")).textContent).toContain("more than two layers");
        expect(onClose).not.toHaveBeenCalled();
        expect(onChanged).not.toHaveBeenCalled();
        expect(mockRelated).not.toHaveBeenCalled();
    });

    it("keeps the groups the owner arranged after a refusal, ready for another try", async () => {
        mockNested.mockRejectedValueOnce(new KeetaApiError("Group 'Sauces' cannot be nested in itself", 422));
        mockNested.mockResolvedValue(MUSHROOMS);
        const { onClose } = await openSheet(MUSHROOMS);
        await choose("keeta-option-groups-add", "Sauces (Custom)");
        save();
        await screen.findByTestId("keeta-option-error");

        expect(screen.getAllByTestId(/^keeta-option-groups-row-\d+$/)).toHaveLength(1);
        save();

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockNested).toHaveBeenCalledTimes(2);
        expect(mockNested).toHaveBeenLastCalledWith(90, [23]);
    });
});

describe("KeetaOptionSheet: changing how an option is bound", () => {
    it("rebinds an option bound as a whole product to one size of it, without touching its names", async () => {
        const bound = makeOption({ id: 90, relatedProductId: 31, relatedKind: "SPU", relatedProductName: "Cola" });
        const { onClose } = await openSheet(bound);
        expect(screen.getByTestId("keeta-option-related-kind-spu").getAttribute("aria-pressed")).toBe("true");

        fireEvent.click(screen.getByTestId("keeta-option-related-kind-sku"));
        save();

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockRelated).toHaveBeenCalledWith(90, { productId: 31, kind: "SKU" });
        expect(mockUpdate).not.toHaveBeenCalled();
        expect(mockNested).not.toHaveBeenCalled();
    });

    it("writes nothing and closes when nothing was changed", async () => {
        const bound = makeOption({ id: 90, relatedProductId: 31, relatedKind: "SKU", relatedProductName: "Cola" });
        const { onChanged, onClose } = await openSheet(bound);

        save();

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockUpdate).not.toHaveBeenCalled();
        expect(mockRelated).not.toHaveBeenCalled();
        expect(mockNested).not.toHaveBeenCalled();
        expect(onChanged).not.toHaveBeenCalled();
    });
});

describe("KeetaOptionSheet: the sources an option can be made from", () => {
    beforeEach(() => {
        mockSources.mockResolvedValue(
            makeSources({
                extras: [{ id: 8, name: "Mushrooms", size: null }],
                toppings: [{ id: 3, name: "Ranch" }],
                components: [{ id: 4, name: "Basil", label: "Fresh basil", removable: true }],
            })
        );
    });

    it.each([
        ["Extra", "Mushrooms", { kind: "EXTRA", id: 8 }],
        ["Drizzle", "Ranch", { kind: "TOPPING", id: 3 }],
        ["Ingredient", "Fresh basil", { kind: "COMPONENT", id: 4 }],
        ["Menu item", "Tiramisu \u00b7 Desserts", { kind: "MENU_ITEM", id: 6 }],
    ])("creates an option of the %s kind and carries its source kind and id", async (kindLabel, itemLabel, source) => {
        const { onClose } = await openSheet(null);

        await choose("keeta-option-source-kind", kindLabel);
        await choose("keeta-option-source-item", itemLabel);
        save();

        await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
        expect(mockCreate).toHaveBeenCalledWith(21, { name: null, nameAr: null, keetaPrice: null, source });
    });

    it("never offers a built-in flag as something an owner can make an option from", async () => {
        await openSheet(null);

        fireEvent.mouseDown(selectOf("keeta-option-source-kind"));

        expect(await screen.findByRole("option", { name: "Extra" })).toBeTruthy();
        expect(screen.queryByRole("option", { name: "Built in" })).toBeNull();
    });

    it("says so when everything of a kind is already in the group", async () => {
        await openSheet(null, [makeOption({ id: 90, sourceKind: "TOPPING", sourceId: 3 })]);

        await choose("keeta-option-source-kind", "Drizzle");

        expect(screen.getByTestId("keeta-option-form").textContent).toContain("Everything of this kind is already in the group.");
        expect(isDisabled("keeta-option-save")).toBe(true);
    });
});
