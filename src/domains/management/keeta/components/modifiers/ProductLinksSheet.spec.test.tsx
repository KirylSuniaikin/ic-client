import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React, { useEffect, useState } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import i18n from "../../../../../shared/i18n";

import { ProductLinksSheet } from "./ProductLinksSheet";
import { useKeetaGroupList } from "../../hooks/useKeetaGroups";
import { useKeetaProductList } from "../../hooks/useKeetaProductList";
import { MenuNoticeContext } from "../../../menu-editor/context/MenuNoticeContext";
import type { MenuNotice } from "../../../menu-editor/context/MenuNoticeContext";
import { fetchKeetaGroups, fetchKeetaProduct, replaceKeetaProductGroups, updateKeetaProduct } from "../../../../../shared/api/keeta";
import { KeetaApiError } from "../../types";
import type { KeetaLinkedGroupTO, KeetaProductTO, ProductUpdateRequest } from "../../types";
import { makeGroup, makeProduct, makeProductSummary } from "../../keetaCatalogFixtures.testutil";

jest.mock("../../../../../shared/api/keeta");

const mockGroups = jest.mocked(fetchKeetaGroups);
const mockProduct = jest.mocked(fetchKeetaProduct);
const mockReplace = jest.mocked(replaceKeetaProductGroups);
const mockUpdate = jest.mocked(updateKeetaProduct);

const SAUCE = makeGroup({ id: 41, code: "grp-41", role: "CUSTOM", displayName: "Sauce choice" });
const EXTRAS = makeGroup({ id: 3, code: "grp-3", role: "EXTRAS_M", displayName: "Extras medium" });
const BETTER = makeGroup({ id: 9, code: "grp-9", role: "BETTER_TOGETHER", displayName: "Better together" });

function linked(...ids: number[]): KeetaLinkedGroupTO[] {
    return ids.map((groupId, index) => ({ groupId, code: `grp-${groupId}`, displayName: null, sequence: index }));
}

const SUMMARY = makeProductSummary({ id: 12, code: "spu-12", menuItemId: 5, categoryId: 2, displayName: "Margherita Medium" });
// Every member the full replace must send back is set to something other than the fixture's default.
const MARGHERITA: KeetaProductTO = makeProduct({
    ...SUMMARY,
    name: "Margherita",
    nameAr: "مارغريتا",
    description: "Tomato and mozzarella",
    descriptionAr: "طماطم وموزاريلا",
    keetaPrice: 3.9,
    isSpecialty: null,
    availableTime: { code: 1, values: ["11:00-15:00", "", "", "", "", "", ""] },
    allergens: ["Milk"],
    enabled: false,
    groups: linked(3, 9),
    spec: null,
    specAr: null,
    displaySpec: "Medium",
    displaySpecAr: "وسط",
});
const STORED_SPEC: KeetaProductTO = { ...MARGHERITA, spec: "Family", specAr: "عائلي", displaySpec: "Family", displaySpecAr: "عائلي" };

const FULL_REQUEST: ProductUpdateRequest = {
    categoryId: 2,
    name: "Margherita",
    nameAr: "مارغريتا",
    description: "Tomato and mozzarella",
    descriptionAr: "طماطم وموزاريلا",
    keetaPrice: 3.9,
    isSpecialty: null,
    availableTime: { code: 1, values: ["11:00-15:00", "", "", "", "", "", ""] },
    allergens: ["Milk"],
    enabled: false,
    spec: "Family",
    specAr: "عائلي",
};

const notify = jest.fn<void, [MenuNotice]>();

function Harness(): React.JSX.Element {
    const products = useKeetaProductList();
    const groups = useKeetaGroupList();
    const [open, setOpen] = useState(true);
    const { ensureLoaded } = groups;
    useEffect(() => ensureLoaded(), [ensureLoaded]);
    return (
        <MenuNoticeContext.Provider value={notify}>
            <ProductLinksSheet open={open} product={SUMMARY} products={products} groups={groups} onClose={() => setOpen(false)} />
        </MenuNoticeContext.Provider>
    );
}

async function openSheet(product: KeetaProductTO = MARGHERITA): Promise<void> {
    mockProduct.mockResolvedValue(product);
    render(<Harness />);
    await screen.findByTestId("keeta-product-spec-block");
}

function specInput(): HTMLElement {
    return screen.getByTestId("keeta-product-spec");
}

function specArInput(): HTMLElement {
    return screen.getByTestId("keeta-product-spec-ar");
}

function typeSpec(spec: string, specAr: string): void {
    fireEvent.change(specInput(), { target: { value: spec } });
    fireEvent.change(specArInput(), { target: { value: specAr } });
}

function save(): void {
    fireEvent.click(screen.getByTestId("keeta-product-links-save"));
}

async function addSauce(): Promise<void> {
    fireEvent.mouseDown(within(screen.getByTestId("keeta-product-groups-add")).getByRole("combobox"));
    fireEvent.click(await screen.findByRole("option", { name: "Sauce choice (Custom)" }));
}

async function sheetClosed(): Promise<void> {
    await waitFor(() => expect(screen.queryByTestId("keeta-product-links-sheet")).toBeNull());
}

beforeEach(() => {
    mockGroups.mockResolvedValue([SAUCE, EXTRAS, BETTER]);
});

describe("ProductLinksSheet: the Keeta size name, reading", () => {
    it("shows the stored size names in the fields, below the group picker", async () => {
        await openSheet(STORED_SPEC);

        expect(specInput()).toHaveProperty("value", "Family");
        expect(specArInput()).toHaveProperty("value", "عائلي");
        expect(screen.getByTestId("keeta-product-spec-block").textContent).toContain("Keeta size name");
        expect(screen.getByTestId("keeta-product-spec-block").textContent).toContain("Leave blank to show the size word.");
        const picker = screen.getByTestId("keeta-product-groups");
        expect(picker.compareDocumentPosition(screen.getByTestId("keeta-product-spec-block")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it.each([
        ["no size name", { displaySpec: null, displaySpecAr: null }, "Keeta shows no size name for this product."],
        ["an English one only", { displaySpec: "Medium", displaySpecAr: null }, "Keeta shows “Medium”."],
        ["both", { displaySpec: "Medium", displaySpecAr: "وسط" }, "Keeta shows “Medium” / “وسط”."],
    ])("says what Keeta shows when it is sent %s", async (_label, shown, text) => {
        await openSheet({ ...MARGHERITA, ...shown });

        expect(screen.getByTestId("keeta-product-spec-shown").textContent).toBe(text);
    });

    it("isolates the Arabic size name in a <bdi>, so the closing quote and full stop stay after it", async () => {
        await openSheet({ ...MARGHERITA, displaySpec: "Medium", displaySpecAr: "وسط" });

        const shown = screen.getByTestId("keeta-product-spec-shown");
        const arabic = within(shown).getByTestId("keeta-product-spec-shown-ar");
        expect(arabic.tagName).toBe("BDI");
        expect(arabic.textContent).toBe("وسط");
        expect(shown.innerHTML).toBe('Keeta shows “Medium” / “<bdi data-testid="keeta-product-spec-shown-ar">وسط</bdi>”.');
    });

    it("isolates the Arabic size name in the Arabic sentence too", async () => {
        await i18n.changeLanguage("ar");
        try {
            await openSheet({ ...MARGHERITA, displaySpec: "Medium", displaySpecAr: "وسط" });

            expect(screen.getByTestId("keeta-product-spec-shown").textContent).toBe("تعرض كيتا «Medium» / «وسط».");
            expect(screen.getByTestId("keeta-product-spec-shown-ar").textContent).toBe("وسط");
        } finally {
            await i18n.changeLanguage("en");
        }
    });

    it("puts no <bdi> in the sentence when there is no Arabic size name", async () => {
        await openSheet({ ...MARGHERITA, displaySpec: "Medium", displaySpecAr: null });

        expect(screen.queryByTestId("keeta-product-spec-shown-ar")).toBeNull();
    });

    it("leaves the same gap under the size-name heading as a section caption in the option sheet", async () => {
        await openSheet();

        expect(window.getComputedStyle(screen.getByTestId("keeta-product-spec-title")).marginBottom).toBe("8px");
    });

    it("offers the size word as the placeholder of an inherited name only", async () => {
        await openSheet({ ...MARGHERITA, spec: null, specAr: "عائلي", displaySpec: "Medium", displaySpecAr: "عائلي" });

        expect(specInput()).toHaveProperty("placeholder", "Medium");
        expect(specArInput()).toHaveProperty("placeholder", "");
    });

    it("shows the size word in both empty fields when no size name is stored", async () => {
        await openSheet();

        expect(specInput()).toHaveProperty("value", "");
        expect(specArInput()).toHaveProperty("value", "");
        expect(specInput()).toHaveProperty("placeholder", "Medium");
        expect(specArInput()).toHaveProperty("placeholder", "وسط");
    });

    it("spaces the shown caption below the fields, wrapping long text, with the hint after it", async () => {
        await openSheet();

        const shown = screen.getByTestId("keeta-product-spec-shown");
        const hint = screen.getByText("Leave blank to show the size word.");

        expect(specArInput().compareDocumentPosition(shown) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(shown.compareDocumentPosition(hint) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(window.getComputedStyle(shown).marginTop).toBe("6px");
        expect(window.getComputedStyle(shown).wordBreak).toBe("break-word");
    });
});

describe("ProductLinksSheet: the Keeta size name, saving", () => {
    it("sends the whole product with the new size name once, not the links, and closes with a notice", async () => {
        mockUpdate.mockResolvedValue(STORED_SPEC);
        await openSheet();

        typeSpec("Family", "عائلي");
        save();

        await sheetClosed();
        expect(mockUpdate).toHaveBeenCalledTimes(1);
        expect(mockUpdate).toHaveBeenCalledWith(12, FULL_REQUEST);
        expect(mockReplace).not.toHaveBeenCalled();
        expect(notify).toHaveBeenCalledWith({ kind: "saved", name: "Margherita Medium", warnings: [] });
    });

    it("sends a cleared size name as null", async () => {
        mockUpdate.mockResolvedValue(MARGHERITA);
        await openSheet(STORED_SPEC);

        typeSpec("", "  ");
        save();

        await sheetClosed();
        expect(mockUpdate).toHaveBeenCalledWith(12, { ...FULL_REQUEST, spec: null, specAr: null });
    });

    it("refuses 65 characters once Save is tried, and sends nothing", async () => {
        await openSheet();

        typeSpec("a".repeat(65), "");
        expect(screen.queryByText("At most 64 characters")).toBeNull();
        save();

        expect(await screen.findByText("At most 64 characters")).toBeTruthy();
        expect(screen.getByTestId("keeta-product-links-sheet")).toBeTruthy();
        expect(mockUpdate).not.toHaveBeenCalled();
        expect(mockReplace).not.toHaveBeenCalled();
    });

    it("shows a refused size name word for word, stays open and does not send the links", async () => {
        const message = "The size name is longer than 64 characters";
        mockUpdate.mockRejectedValue(new KeetaApiError(message, 422));
        await openSheet();

        typeSpec("Family", "");
        await addSauce();
        save();

        expect((await screen.findByTestId("keeta-product-links-error")).textContent).toBe(message);
        expect(screen.getByTestId("keeta-product-links-sheet")).toBeTruthy();
        expect(mockReplace).not.toHaveBeenCalled();
        expect(notify).not.toHaveBeenCalled();
    });

    it("saves the size name before the links, and after a links refusal resends only the links", async () => {
        const calls: string[] = [];
        mockUpdate.mockImplementation(() => {
            calls.push("update");
            return Promise.resolve(STORED_SPEC);
        });
        mockReplace.mockImplementationOnce(() => {
            calls.push("replace");
            return Promise.reject(new KeetaApiError("Group 41 is gone", 409));
        });
        await openSheet();

        typeSpec("Family", "عائلي");
        await addSauce();
        save();

        expect((await screen.findByTestId("keeta-product-links-error")).textContent).toBe(
            "The size name was saved, but the groups were not: Group 41 is gone"
        );
        expect(calls).toEqual(["update", "replace"]);
        expect(mockUpdate).toHaveBeenCalledWith(12, FULL_REQUEST);

        mockReplace.mockResolvedValue({ ...STORED_SPEC, groups: linked(3, 9, 41) });
        save();

        await sheetClosed();
        expect(mockReplace).toHaveBeenCalledTimes(2);
        expect(mockReplace).toHaveBeenLastCalledWith(12, [3, 9, 41]);
        expect(mockUpdate).toHaveBeenCalledTimes(1);
    });

    it("sends nothing when neither the size name nor the links changed", async () => {
        await openSheet(STORED_SPEC);

        typeSpec(" Family ", "عائلي");
        save();

        await sheetClosed();
        expect(mockUpdate).not.toHaveBeenCalled();
        expect(mockReplace).not.toHaveBeenCalled();
        expect(notify).not.toHaveBeenCalled();
    });

    it("disables the size name of a product with no category, with the reason, and still saves a link change", async () => {
        mockReplace.mockResolvedValue({ ...MARGHERITA, categoryId: null, groups: linked(3, 9, 41) });
        await openSheet({ ...MARGHERITA, categoryId: null });

        expect(specInput()).toHaveProperty("disabled", true);
        expect(specArInput()).toHaveProperty("disabled", true);
        expect(screen.getByTestId("keeta-product-spec-no-category").textContent).toBe(
            "This product has no Keeta category, so its size name cannot be changed here."
        );
        await addSauce();
        save();

        await sheetClosed();
        expect(mockReplace).toHaveBeenCalledWith(12, [3, 9, 41]);
        expect(mockUpdate).not.toHaveBeenCalled();
    });
});
