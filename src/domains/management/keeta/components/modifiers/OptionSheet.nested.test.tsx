import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React, { useEffect } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import { GroupSheet } from "./GroupSheet";
import { useKeetaGroupList, useKeetaGroups } from "../../hooks/useKeetaGroups";
import { useKeetaProductList } from "../../hooks/useKeetaProductList";
import { MenuNoticeProvider } from "../../../menu-editor/context/MenuNoticeContext";
import {
    createKeetaOption,
    fetchKeetaCategories,
    fetchKeetaGroup,
    fetchKeetaGroups,
    fetchKeetaProducts,
    replaceKeetaOptionGroups,
    setKeetaOptionRelatedProduct,
    updateKeetaOption,
} from "../../../../../shared/api/keeta";
import { KeetaApiError } from "../../types";
import type { KeetaGroupDetailTO, KeetaGroupSummaryTO, KeetaLinkedGroupTO, KeetaOptionTO } from "../../types";
import { makeGroup, makeKeetaCategory, makeProductSummary } from "../../keetaCatalogFixtures.testutil";
import { makeGroupDetail, makeOption } from "../../keetaGroupFixtures.testutil";

jest.mock("../../../../../shared/api/keeta");

const mockGroups = jest.mocked(fetchKeetaGroups);
const mockGroup = jest.mocked(fetchKeetaGroup);
const mockProducts = jest.mocked(fetchKeetaProducts);
const mockCategories = jest.mocked(fetchKeetaCategories);
const mockRelated = jest.mocked(setKeetaOptionRelatedProduct);
const mockNested = jest.mocked(replaceKeetaOptionGroups);
const mockUpdateOption = jest.mocked(updateKeetaOption);
const mockCreateOption = jest.mocked(createKeetaOption);

const SAUCE = makeGroup({ id: 41, code: "grp-41", role: "CUSTOM", name: "Sauce choice", displayName: "Sauce choice", minNumber: 0, maxNumber: 1 });
const DIPS = makeGroup({ id: 42, code: "grp-42", role: "CUSTOM", name: "Dips", displayName: "Dips" });
const EXTRAS = makeGroup({ id: 3, code: "grp-3", role: "EXTRAS_M", displayName: "Extras" });
const DOUGH = makeGroup({ id: 8, code: "grp-8", role: "DOUGH", displayName: "Dough" });
const COMBO = makeGroup({ id: 60, code: "grp-60", role: "COMBO_PIZZA_M", displayName: "Choose your pizza" });

const PIZZA = makeKeetaCategory({ id: 1, displayName: "Pizza" });
const MARGHERITA = makeProductSummary({ id: 12, code: "spu-12", displayName: "Margherita M", categoryId: 1 });

function linked(group: KeetaGroupSummaryTO, sequence: number): KeetaLinkedGroupTO {
    return { groupId: group.id, code: group.code, displayName: group.displayName, sequence };
}

const GARLIC = makeOption({ id: 501, groupId: 41, code: "opt-501", sourceKind: null, sourceId: null, name: "Garlic mayo", displayName: "Garlic mayo", keetaPrice: 0.2 });
const BOUND = { ...GARLIC, relatedProductId: 12, relatedKind: "SKU" as const, relatedProductName: "Margherita M" };
const OPENING = { ...GARLIC, nestedGroups: [linked(EXTRAS, 1)] };
const COMBO_MARGHERITA = makeOption({
    id: 601,
    groupId: 60,
    code: "opt-601",
    sourceKind: "MENU_ITEM",
    displayName: "Margherita",
    keetaPrice: 0,
    nestedGroups: [linked(DOUGH, 1), linked(DIPS, 2)],
});

const TOO_DEEP = "That would make more than two layers of groups, and Keeta allows two";
const NESTED_CONFLICT =
    "The option opens nested groups, and Keeta allows either nested groups or a related product, not both; remove the nested groups first";
const CONTAINS_ITSELF = "The product offers the group this option is in, so the option would contain itself";
const RELATION_FAILED = "The option was saved, but its related product or nested groups were not: ";
const NESTED_HIDDEN = "Remove the product to add nested groups instead.";

let details: Record<number, KeetaGroupDetailTO>;

function sauceWith(option: KeetaOptionTO): void {
    details[41] = makeGroupDetail({ group: SAUCE, options: [option] });
}

function Harness({ group }: { group: KeetaGroupSummaryTO }): React.JSX.Element {
    const list = useKeetaGroupList();
    const actions = useKeetaGroups(list.reload);
    const products = useKeetaProductList();
    const { ensureLoaded } = list;
    // The group list is on screen behind the sheet in the app, so the picker has every group to offer.
    useEffect(() => ensureLoaded(), [ensureLoaded]);
    return (
        <MenuNoticeProvider>
            <GroupSheet open group={group} groups={list} products={products} actions={actions} onClose={() => undefined} />
        </MenuNoticeProvider>
    );
}

async function openOption(group: KeetaGroupSummaryTO, optionId: number): Promise<void> {
    render(<Harness group={group} />);
    fireEvent.click(await screen.findByTestId(`keeta-option-open-${optionId}`));
    await screen.findByTestId("keeta-option-form");
    await waitFor(() => expect(mockProducts).toHaveBeenCalledTimes(1));
}

function relatedSelect(): HTMLElement {
    return within(screen.getByTestId("keeta-option-related-product")).getByRole("combobox");
}

function nestedSelect(): HTMLElement {
    return within(screen.getByTestId("keeta-option-groups-add")).getByRole("combobox");
}

async function chooseProduct(name: string): Promise<void> {
    fireEvent.mouseDown(relatedSelect());
    fireEvent.click(await screen.findByRole("option", { name }));
}

async function addNested(name: RegExp): Promise<void> {
    fireEvent.mouseDown(nestedSelect());
    fireEvent.click(await screen.findByRole("option", { name }));
}

function save(): void {
    fireEvent.click(screen.getByTestId("keeta-option-save"));
}

beforeEach(() => {
    details = {
        41: makeGroupDetail({ group: SAUCE, options: [GARLIC] }),
        60: makeGroupDetail({ group: COMBO, options: [COMBO_MARGHERITA] }),
    };
    mockGroups.mockResolvedValue([SAUCE, DIPS, EXTRAS, DOUGH, COMBO]);
    mockGroup.mockImplementation(async id => details[id]);
    mockProducts.mockResolvedValue([MARGHERITA]);
    mockCategories.mockResolvedValue([PIZZA]);
});

describe("OptionSheet: binding a related product", () => {
    it("binds the option to a product as a size, then the row says so", async () => {
        mockRelated.mockImplementation(async () => {
            sauceWith(BOUND);
            return BOUND;
        });
        await openOption(SAUCE, 501);
        expect(screen.queryByTestId("keeta-option-groups-blocked")).toBeNull();

        await chooseProduct("Margherita M · Pizza");
        fireEvent.click(screen.getByTestId("keeta-option-related-kind-sku"));

        expect(screen.getByTestId("keeta-option-related-kind-sku").getAttribute("aria-pressed")).toBe("true");
        expect(screen.getByTestId("keeta-option-groups-hidden").textContent).toBe(NESTED_HIDDEN);
        save();

        await waitFor(() => expect(mockRelated).toHaveBeenCalledWith(501, { productId: 12, kind: "SKU" }));
        expect(mockNested).not.toHaveBeenCalled();
        expect(mockUpdateOption).not.toHaveBeenCalled();
        expect((await screen.findByTestId("keeta-option-related-501")).textContent).toBe("Bound to Margherita M (SKU)");
    });

    it("binds it as a whole product when SPU is picked", async () => {
        mockRelated.mockResolvedValue({ ...BOUND, relatedKind: "SPU" });
        await openOption(SAUCE, 501);

        await chooseProduct("Margherita M · Pizza");
        fireEvent.click(screen.getByTestId("keeta-option-related-kind-spu"));
        save();

        await waitFor(() => expect(mockRelated).toHaveBeenCalledWith(501, { productId: 12, kind: "SPU" }));
    });

    it("unbinds it with None, which sends no product and no kind", async () => {
        sauceWith(BOUND);
        mockRelated.mockResolvedValue(GARLIC);
        await openOption(SAUCE, 501);
        expect(screen.getByTestId("keeta-option-groups-hidden")).toBeTruthy();

        await chooseProduct("None");
        expect(screen.queryByTestId("keeta-option-groups-hidden")).toBeNull();
        save();

        await waitFor(() => expect(mockRelated).toHaveBeenCalledWith(501, { productId: null, kind: null }));
    });
});

describe("OptionSheet: the nested groups block next to a related product", () => {
    it("hides the nested groups block and shows the muted line when a product is chosen", async () => {
        await openOption(SAUCE, 501);
        expect(screen.getByTestId("keeta-option-groups")).toBeTruthy();
        expect(screen.queryByTestId("keeta-option-groups-hidden")).toBeNull();

        await chooseProduct("Margherita M · Pizza");

        expect(screen.getByTestId("keeta-option-groups-hidden").textContent).toBe(NESTED_HIDDEN);
        expect(screen.queryByTestId("keeta-option-groups")).toBeNull();
        expect(screen.queryByTestId("keeta-option-groups-add")).toBeNull();
        expect(screen.queryByTestId("keeta-option-groups-blocked")).toBeNull();
        expect(screen.queryByText("Nested groups")).toBeNull();
    });

    it("shows the nested groups block again when the product is cleared", async () => {
        sauceWith(BOUND);
        await openOption(SAUCE, 501);
        expect(screen.queryByTestId("keeta-option-groups")).toBeNull();

        await chooseProduct("None");

        expect(screen.queryByTestId("keeta-option-groups-hidden")).toBeNull();
        expect(screen.getByTestId("keeta-option-groups")).toBeTruthy();
        expect(screen.queryByTestId("keeta-option-groups-blocked")).toBeNull();
        expect(nestedSelect().getAttribute("aria-disabled")).toBeNull();
    });

    it("keeps both blocks for an option that has a product and nested groups", async () => {
        sauceWith({ ...BOUND, nestedGroups: [linked(EXTRAS, 1)] });
        await openOption(SAUCE, 501);

        expect(screen.queryByTestId("keeta-option-groups-hidden")).toBeNull();
        expect(screen.getByTestId("keeta-option-groups-row-3")).toBeTruthy();
        expect(screen.getByTestId("keeta-option-groups-remove-3")).toBeTruthy();
        expect(screen.getByTestId("keeta-option-groups-blocked")).toBeTruthy();
        expect(screen.getByTestId("keeta-option-related-blocked")).toBeTruthy();
    });

    it("labels the segments Whole product and One size, and the sheet shows no Keeta jargon", async () => {
        await openOption(SAUCE, 501);
        await chooseProduct("Margherita M · Pizza");

        expect(screen.getByTestId("keeta-option-related-kind-spu").textContent).toBe("Whole product");
        expect(screen.getByTestId("keeta-option-related-kind-sku").textContent).toBe("One size");
        expect(screen.getByTestId("keeta-option-form").textContent).not.toMatch(/SPU|SKU|RELATION_CONFLICT|NESTING_TOO_DEEP/);
    });

    it("shows no Keeta jargon on an option without a product, where the nested groups hint is visible", async () => {
        await openOption(SAUCE, 501);

        expect(screen.getByText("Groups the customer sees once this option is chosen. Keeta allows two layers of choices.")).toBeTruthy();
        expect(screen.getByTestId("keeta-option-form").textContent).not.toMatch(/SPU|SKU|RELATION_CONFLICT|NESTING_TOO_DEEP/);
    });

    it("still saves One size as a SKU binding", async () => {
        mockRelated.mockResolvedValue(BOUND);
        await openOption(SAUCE, 501);
        await chooseProduct("Margherita M · Pizza");
        fireEvent.click(screen.getByTestId("keeta-option-related-kind-spu"));
        fireEvent.click(screen.getByTestId("keeta-option-related-kind-sku"));
        save();

        await waitFor(() => expect(mockRelated).toHaveBeenCalledWith(501, { productId: 12, kind: "SKU" }));
    });
});

describe("OptionSheet: nested groups", () => {
    it("places the nested-groups hint below the picker, spaced from it", async () => {
        await openOption(SAUCE, 501);

        const picker = screen.getByTestId("keeta-option-groups");
        const hint = screen.getByText(/^Groups the customer sees once this option is chosen\./);

        expect(picker.compareDocumentPosition(hint) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(window.getComputedStyle(hint).marginTop).toBe("6px");
    });

    it("attaches a group, never offering the option's own, and blocks the related product meanwhile", async () => {
        mockNested.mockImplementation(async () => {
            sauceWith(OPENING);
            return OPENING;
        });
        await openOption(SAUCE, 501);
        expect(screen.queryByTestId("keeta-option-related-blocked")).toBeNull();

        fireEvent.mouseDown(nestedSelect());
        expect(screen.queryByRole("option", { name: /^Sauce choice/ })).toBeNull();
        fireEvent.click(await screen.findByRole("option", { name: /^Extras/ }));

        expect(screen.getByTestId("keeta-option-groups-row-3")).toBeTruthy();
        expect(screen.getByTestId("keeta-option-related-blocked").textContent).toBe(NESTED_CONFLICT);
        expect(relatedSelect().getAttribute("aria-disabled")).toBe("true");
        save();

        await waitFor(() => expect(mockNested).toHaveBeenCalledWith(501, [3]));
        expect(mockRelated).not.toHaveBeenCalled();
        expect((await screen.findByTestId("keeta-option-nested-501")).textContent).toBe("Opens 1 group");
    });

    it("detaches a group, which sends an empty list", async () => {
        sauceWith(OPENING);
        mockNested.mockResolvedValue(GARLIC);
        await openOption(SAUCE, 501);

        fireEvent.click(screen.getByTestId("keeta-option-groups-remove-3"));
        save();

        await waitFor(() => expect(mockNested).toHaveBeenCalledWith(501, []));
    });
});

describe("OptionSheet: switching between a product and nested groups in one save", () => {
    it("clears the nested groups before it binds the product", async () => {
        sauceWith(OPENING);
        mockNested.mockResolvedValue(GARLIC);
        mockRelated.mockResolvedValue(BOUND);
        await openOption(SAUCE, 501);

        fireEvent.click(screen.getByTestId("keeta-option-groups-remove-3"));
        await chooseProduct("Margherita M · Pizza");
        save();

        await waitFor(() => expect(mockRelated).toHaveBeenCalledWith(501, { productId: 12, kind: "SKU" }));
        expect(mockNested).toHaveBeenCalledWith(501, []);
        expect(mockNested.mock.invocationCallOrder[0]).toBeLessThan(mockRelated.mock.invocationCallOrder[0]);
    });

    it("clears the product before it attaches the nested groups", async () => {
        sauceWith(BOUND);
        mockRelated.mockResolvedValue(GARLIC);
        mockNested.mockResolvedValue(OPENING);
        await openOption(SAUCE, 501);

        await chooseProduct("None");
        await addNested(/^Extras/);
        save();

        await waitFor(() => expect(mockNested).toHaveBeenCalledWith(501, [3]));
        expect(mockRelated).toHaveBeenCalledWith(501, { productId: null, kind: null });
        expect(mockRelated.mock.invocationCallOrder[0]).toBeLessThan(mockNested.mock.invocationCallOrder[0]);
    });
});

describe("OptionSheet: the server's refusals", () => {
    it("shows a third layer refused after the rename was saved, prefixed with what was saved", async () => {
        mockUpdateOption.mockResolvedValue({ ...GARLIC, name: "Aioli", displayName: "Aioli" });
        mockNested.mockRejectedValue(new KeetaApiError(TOO_DEEP, 422));
        await openOption(SAUCE, 501);

        fireEvent.change(screen.getByTestId("keeta-option-name"), { target: { value: "Aioli" } });
        await addNested(/^Extras/);
        save();

        expect((await screen.findByTestId("keeta-option-error")).textContent).toBe(`${RELATION_FAILED}${TOO_DEEP}`);
        expect(screen.getByTestId("keeta-option-form")).toBeTruthy();
        expect(screen.getByTestId("keeta-option-groups-row-3")).toBeTruthy();
    });

    it("shows the either-or refusal verbatim when nothing was written yet", async () => {
        mockRelated.mockRejectedValue(new KeetaApiError(NESTED_CONFLICT, 409));
        await openOption(SAUCE, 501);

        await chooseProduct("Margherita M · Pizza");
        save();

        expect((await screen.findByTestId("keeta-option-error")).textContent).toBe(NESTED_CONFLICT);
        expect(mockUpdateOption).not.toHaveBeenCalled();
    });

    it("shows a size that would contain its own option as the bare server text", async () => {
        mockRelated.mockRejectedValue(new KeetaApiError(CONTAINS_ITSELF, 422));
        await openOption(SAUCE, 501);

        await chooseProduct("Margherita M · Pizza");
        save();

        expect((await screen.findByTestId("keeta-option-error")).textContent).toBe(CONTAINS_ITSELF);
    });
});

describe("OptionSheet: nested links built from the menu (K2)", () => {
    it("locks the seeded group a seeded option opens, and frees the owner's group under it", async () => {
        mockNested.mockResolvedValue({ ...COMBO_MARGHERITA, nestedGroups: [linked(DOUGH, 1)] });
        render(<Harness group={COMBO} />);
        expect((await screen.findByTestId("keeta-option-nested-601")).textContent).toBe("Opens 2 groups");
        fireEvent.click(screen.getByTestId("keeta-option-open-601"));
        await screen.findByTestId("keeta-option-form");

        expect(screen.getByTestId("keeta-option-groups-locked-8")).toBeTruthy();
        expect(screen.queryByTestId("keeta-option-groups-remove-8")).toBeNull();
        expect(screen.getByTestId("keeta-option-groups-lock-hint").textContent).toBe("Built from your menu — follows the menu editor.");
        expect(screen.queryByTestId("keeta-option-groups-locked-42")).toBeNull();

        fireEvent.click(screen.getByTestId("keeta-option-groups-remove-42"));
        save();

        await waitFor(() => expect(mockNested).toHaveBeenCalledWith(601, [8]));
    });
});

describe("OptionSheet: the products to bind to", () => {
    it("says why the products could not be read", async () => {
        mockProducts.mockRejectedValue(new KeetaApiError("Service unavailable", 503));
        await openOption(SAUCE, 501);

        expect((await screen.findByTestId("keeta-option-related-error")).textContent).toBe("Could not load the products: Service unavailable");
    });

    it("names a bound product missing from the list by its id", async () => {
        sauceWith({ ...BOUND, relatedProductId: 99, relatedProductName: null });
        await openOption(SAUCE, 501);

        expect(relatedSelect().textContent).toBe("Product 99");
    });
});

describe("OptionSheet: retrying a new option after a refused step", () => {
    it("creates the option once, and the retry only binds it", async () => {
        // Stored exactly as typed (no price), so the retry has no basics left to write.
        const created = { ...GARLIC, id: 503, code: "opt-503", keetaPrice: null };
        mockCreateOption.mockImplementation(async () => {
            details[41] = makeGroupDetail({ group: SAUCE, options: [GARLIC, created] });
            return created;
        });
        mockRelated.mockRejectedValueOnce(new KeetaApiError("Keeta product 12 not found", 404));
        render(<Harness group={SAUCE} />);
        fireEvent.click(await screen.findByTestId("keeta-option-add"));
        await screen.findByTestId("keeta-option-form");
        await waitFor(() => expect(mockProducts).toHaveBeenCalledTimes(1));

        fireEvent.change(screen.getByTestId("keeta-option-name"), { target: { value: "Garlic mayo" } });
        await chooseProduct("Margherita M · Pizza");
        save();

        expect((await screen.findByTestId("keeta-option-error")).textContent).toBe(`${RELATION_FAILED}Keeta product 12 not found`);
        // The partial save re-reads the group behind the sheet; the open form must survive it.
        expect(await screen.findByTestId("keeta-option-row-503")).toBeTruthy();
        expect(screen.getByTestId("keeta-option-form")).toBeTruthy();

        mockRelated.mockResolvedValue({ ...created, relatedProductId: 12, relatedKind: "SKU", relatedProductName: "Margherita M" });
        save();

        await waitFor(() => expect(mockRelated).toHaveBeenCalledTimes(2));
        expect(mockRelated).toHaveBeenLastCalledWith(503, { productId: 12, kind: "SKU" });
        expect(mockCreateOption).toHaveBeenCalledTimes(1);
        expect(mockUpdateOption).not.toHaveBeenCalled();
    });
});

describe("OptionSheet: the option row chips", () => {
    it("shows neither chip for an option bound to nothing and opening nothing", async () => {
        render(<Harness group={SAUCE} />);

        await screen.findByTestId("keeta-option-row-501");

        expect(screen.queryByTestId("keeta-option-related-501")).toBeNull();
        expect(screen.queryByTestId("keeta-option-nested-501")).toBeNull();
    });

    it("keeps a long Arabic name wrapping, with the new chips on a line that wraps", async () => {
        const longAr = "صلصة الثوم المحضرة يوميًا بزيت الزيتون والليمون الطازج ".repeat(4).trim();
        sauceWith({ ...BOUND, displayNameAr: longAr, relatedProductName: "مارغريتا وسط" });
        render(<Harness group={SAUCE} />);

        const chip = await screen.findByTestId("keeta-option-related-501");
        const nameAr = within(screen.getByTestId("keeta-option-row-501")).getByText(longAr);

        expect(chip.textContent).toBe("Bound to مارغريتا وسط (SKU)");
        expect(window.getComputedStyle(nameAr).wordBreak).toBe("break-word");
        // eslint-disable-next-line testing-library/no-node-access -- the chips' flex line carries the wrap and has no test id of its own
        const chipLine = chip.parentElement;
        if (chipLine === null) throw new Error("the chip has no line around it");
        expect(window.getComputedStyle(chipLine).flexWrap).toBe("wrap");
    });
});
