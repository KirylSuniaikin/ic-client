import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React, { useEffect, useState } from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import { ProductLinksSheet } from "./ProductLinksSheet";
import { useKeetaGroupList } from "../../hooks/useKeetaGroups";
import { useKeetaProductList } from "../../hooks/useKeetaProductList";
import { MenuNoticeContext } from "../../../menu-editor/context/MenuNoticeContext";
import type { MenuNotice } from "../../../menu-editor/context/MenuNoticeContext";
import { fetchKeetaGroups, fetchKeetaProduct, replaceKeetaProductGroups } from "../../../../../shared/api/keeta";
import { KeetaApiError } from "../../types";
import type { KeetaGroupSummaryTO, KeetaLinkedGroupTO, KeetaProductSummaryTO, KeetaProductTO } from "../../types";
import { makeGroup, makeProduct, makeProductSummary } from "../../keetaCatalogFixtures.testutil";
import { hintTextOf } from "../../../menu-editor/components/menuHint.testutil";

jest.mock("../../../../../shared/api/keeta");

const mockGroups = jest.mocked(fetchKeetaGroups);
const mockProduct = jest.mocked(fetchKeetaProduct);
const mockReplace = jest.mocked(replaceKeetaProductGroups);

const SAUCE = makeGroup({ id: 41, code: "grp-41", role: "CUSTOM", displayName: "Sauce choice" });
const EXTRAS = makeGroup({ id: 3, code: "grp-3", role: "EXTRAS_M", displayName: "Extras medium" });
const BETTER = makeGroup({ id: 9, code: "grp-9", role: "BETTER_TOGETHER", displayName: "Better together" });
const REMOVE = makeGroup({ id: 7, code: "grp-7", role: "REMOVE", displayName: "Remove toppings" });

function linked(...ids: number[]): KeetaLinkedGroupTO[] {
    return ids.map((groupId, index) => ({ groupId, code: `grp-${groupId}`, displayName: null, sequence: index }));
}

// Built from the menu (menuItemId 5) and offering two seeded groups.
const MARGHERITA_SUMMARY = makeProductSummary({ id: 12, code: "spu-12", menuItemId: 5, displayName: "Margherita Medium" });
const MARGHERITA: KeetaProductTO = makeProduct({ ...MARGHERITA_SUMMARY, groups: linked(3, 9) });
// A product made on Keeta alone.
const KEETA_ONLY_SUMMARY = makeProductSummary({ id: 80, code: "spu-80", menuItemId: null, displayName: "Keeta special" });
const KEETA_ONLY: KeetaProductTO = makeProduct({ ...KEETA_ONLY_SUMMARY, groups: linked(3, 9) });

const notify = jest.fn<void, [MenuNotice]>();

function Harness({ product }: { product: KeetaProductSummaryTO }): React.JSX.Element {
    const products = useKeetaProductList();
    const groups = useKeetaGroupList();
    const [open, setOpen] = useState(true);
    const { ensureLoaded } = groups;
    useEffect(() => ensureLoaded(), [ensureLoaded]);
    return (
        <MenuNoticeContext.Provider value={notify}>
            <ProductLinksSheet open={open} product={product} products={products} groups={groups} onClose={() => setOpen(false)} />
        </MenuNoticeContext.Provider>
    );
}

async function openSheet(product: KeetaProductSummaryTO = MARGHERITA_SUMMARY): Promise<void> {
    render(<Harness product={product} />);
    await screen.findByTestId("keeta-product-groups");
}

function addSelect(): HTMLElement {
    return within(screen.getByTestId("keeta-product-groups-add")).getByRole("combobox");
}

async function addGroup(optionName: string): Promise<void> {
    fireEvent.mouseDown(addSelect());
    fireEvent.click(await screen.findByRole("option", { name: optionName }));
}

function linkedRowIds(): string[] {
    return screen.getAllByTestId(/^keeta-product-groups-row-\d+$/).map(row => row.getAttribute("data-testid") ?? "");
}

beforeEach(() => {
    mockGroups.mockResolvedValue([SAUCE, EXTRAS, BETTER, REMOVE]);
    mockProduct.mockImplementation(id => Promise.resolve(id === KEETA_ONLY.id ? KEETA_ONLY : MARGHERITA));
});

describe("ProductLinksSheet: reading", () => {
    it("shows the product's linked groups in order, under the product's name", async () => {
        await openSheet();

        expect(mockProduct).toHaveBeenCalledWith(12);
        expect(linkedRowIds()).toEqual(["keeta-product-groups-row-3", "keeta-product-groups-row-9"]);
        const sheet = screen.getByTestId("keeta-product-links-sheet");
        expect(sheet.textContent).toContain("Choice groups offered");
        expect(sheet.textContent).toContain("Margherita Medium");
        expect(await hintTextOf("keeta-product-links-hint")).toBe("Customers see the groups in this order. Drag to change it.");
    });

    it("shows the loader while the product is read", async () => {
        mockProduct.mockImplementation(() => new Promise(() => undefined));
        render(<Harness product={MARGHERITA_SUMMARY} />);
        // The groups answer; the product never does.
        await act(async () => undefined);

        expect(mockGroups).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId("keeta-product-links-loading")).toBeTruthy();
        expect(screen.queryByTestId("keeta-product-groups")).toBeNull();
    });

    it("shows why the product could not be read", async () => {
        mockProduct.mockRejectedValue(new KeetaApiError("Keeta product 12 not found", 404));
        render(<Harness product={MARGHERITA_SUMMARY} />);

        expect((await screen.findByTestId("keeta-product-links-load-error")).textContent).toBe(
            "Could not load the product: Keeta product 12 not found"
        );
        expect(screen.queryByTestId("keeta-product-groups")).toBeNull();
    });

    it("waits for the groups before offering the links, so a seeded link never shows as removable", async () => {
        let answerGroups: (rows: KeetaGroupSummaryTO[]) => void = () => undefined;
        mockGroups.mockImplementation(() => new Promise(resolve => {
            answerGroups = resolve;
        }));
        render(<Harness product={MARGHERITA_SUMMARY} />);
        await act(async () => undefined);

        expect(mockProduct).toHaveBeenCalledWith(12);
        expect(screen.getByTestId("keeta-product-links-loading")).toBeTruthy();
        expect(screen.queryByTestId("keeta-product-groups")).toBeNull();
        expect(screen.queryByTestId("keeta-product-groups-remove-3")).toBeNull();
        await act(async () => answerGroups([SAUCE, EXTRAS, BETTER, REMOVE]));

        expect(screen.queryByTestId("keeta-product-links-loading")).toBeNull();
        expect(screen.getByTestId("keeta-product-groups-locked-3")).toBeTruthy();
        expect(screen.queryByTestId("keeta-product-groups-remove-3")).toBeNull();
    });

    it("offers no link to edit when the groups could not be read, since it cannot tell which are locked", async () => {
        mockGroups.mockRejectedValue(new KeetaApiError("Access Denied", 403));
        render(<Harness product={MARGHERITA_SUMMARY} />);

        expect((await screen.findByTestId("keeta-product-links-load-error")).textContent).toBe(
            "Could not load the choice groups: Access Denied"
        );
        expect(screen.queryByTestId("keeta-product-groups")).toBeNull();
        expect(screen.queryByTestId("keeta-product-links-save")).toBeNull();
    });
});

describe("ProductLinksSheet: link, unlink, reorder", () => {
    it("links a custom group at the end, sends the whole list, closes, notifies and reads the groups again", async () => {
        mockReplace.mockResolvedValue({ ...MARGHERITA, groups: linked(3, 9, 41) });
        await openSheet();
        expect(mockGroups).toHaveBeenCalledTimes(1);

        await addGroup("Sauce choice (Custom)");
        fireEvent.click(screen.getByTestId("keeta-product-links-save"));

        await waitFor(() => expect(screen.queryByTestId("keeta-product-links-sheet")).toBeNull());
        expect(mockReplace).toHaveBeenCalledWith(12, [3, 9, 41]);
        expect(mockReplace).toHaveBeenCalledTimes(1);
        await waitFor(() => expect(mockGroups).toHaveBeenCalledTimes(2));
        expect(notify).toHaveBeenCalledWith({ kind: "saved", name: "Margherita Medium", warnings: [] });
    });

    it("unlinks a custom group", async () => {
        mockProduct.mockResolvedValue({ ...MARGHERITA, groups: linked(3, 9, 41) });
        mockReplace.mockResolvedValue(MARGHERITA);
        await openSheet();

        fireEvent.click(screen.getByTestId("keeta-product-groups-remove-41"));
        fireEvent.click(screen.getByTestId("keeta-product-links-save"));

        await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(12, [3, 9]));
    });

    it("moves a group up with the arrow key and sends the new order", async () => {
        mockReplace.mockResolvedValue({ ...MARGHERITA, groups: linked(3, 41, 9) });
        await openSheet();
        await addGroup("Sauce choice (Custom)");

        fireEvent.keyDown(screen.getByTestId("keeta-product-groups-row-41-handle"), { key: "ArrowUp" });
        expect(linkedRowIds()).toEqual(["keeta-product-groups-row-3", "keeta-product-groups-row-41", "keeta-product-groups-row-9"]);
        fireEvent.click(screen.getByTestId("keeta-product-links-save"));

        await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(12, [3, 41, 9]));
    });

    it("sends nothing and closes when nothing changed", async () => {
        await openSheet();

        fireEvent.click(screen.getByTestId("keeta-product-links-save"));

        await waitFor(() => expect(screen.queryByTestId("keeta-product-links-sheet")).toBeNull());
        expect(mockReplace).not.toHaveBeenCalled();
        expect(notify).not.toHaveBeenCalled();
    });

    it("sends nothing when a move is moved back", async () => {
        await openSheet();

        fireEvent.keyDown(screen.getByTestId("keeta-product-groups-row-3-handle"), { key: "ArrowDown" });
        fireEvent.keyDown(screen.getByTestId("keeta-product-groups-row-3-handle"), { key: "ArrowUp" });
        fireEvent.click(screen.getByTestId("keeta-product-links-save"));

        await waitFor(() => expect(screen.queryByTestId("keeta-product-links-sheet")).toBeNull());
        expect(mockReplace).not.toHaveBeenCalled();
    });

    it("sends one request for a double click on Save", async () => {
        let answer: (product: KeetaProductTO) => void = () => undefined;
        mockReplace.mockImplementation(() => new Promise(resolve => {
            answer = resolve;
        }));
        await openSheet();
        await addGroup("Sauce choice (Custom)");

        fireEvent.click(screen.getByTestId("keeta-product-links-save"));
        fireEvent.click(screen.getByTestId("keeta-product-links-save"));
        await act(async () => answer(MARGHERITA));

        expect(mockReplace).toHaveBeenCalledTimes(1);
    });

    it("shows a refusal word for word and stays open", async () => {
        const message = "Keeta product 12 not found";
        mockReplace.mockRejectedValue(new KeetaApiError(message, 404));
        await openSheet();
        await addGroup("Sauce choice (Custom)");

        fireEvent.click(screen.getByTestId("keeta-product-links-save"));

        expect((await screen.findByTestId("keeta-product-links-error")).textContent).toBe(message);
        expect(screen.getByTestId("keeta-product-links-sheet")).toBeTruthy();
        expect((screen.getByTestId("keeta-product-links-save") as HTMLButtonElement).disabled).toBe(false);
        expect(notify).not.toHaveBeenCalled();
        expect(mockGroups).toHaveBeenCalledTimes(1);
    });

    it("closes on Cancel and sends nothing", async () => {
        await openSheet();
        await addGroup("Sauce choice (Custom)");

        fireEvent.click(screen.getByTestId("keeta-product-links-cancel"));

        await waitFor(() => expect(screen.queryByTestId("keeta-product-links-sheet")).toBeNull());
        expect(mockReplace).not.toHaveBeenCalled();
    });
});

describe("ProductLinksSheet: seeded links (K2)", () => {
    it("locks the seeded groups of a product built from the menu, with the reason once", async () => {
        await openSheet();

        expect(screen.getByTestId("keeta-product-groups-locked-3").textContent).toBe("Built from your menu");
        expect(screen.getByTestId("keeta-product-groups-locked-9")).toBeTruthy();
        expect(screen.queryByTestId("keeta-product-groups-remove-3")).toBeNull();
        expect(screen.queryByTestId("keeta-product-groups-remove-9")).toBeNull();
        expect(screen.getAllByTestId("keeta-product-groups-lock-hint")).toHaveLength(1);
        expect(await hintTextOf("keeta-product-groups-lock-hint")).toBe("Built from your menu — follows the menu editor.");
    });

    it("leaves a linked custom group free on a product built from the menu", async () => {
        await openSheet();
        await addGroup("Sauce choice (Custom)");

        expect(screen.queryByTestId("keeta-product-groups-locked-41")).toBeNull();
        expect(screen.getByTestId("keeta-product-groups-remove-41")).toBeTruthy();
    });

    it("lets the seeded groups of a Keeta-only product be removed", async () => {
        mockReplace.mockResolvedValue({ ...KEETA_ONLY, groups: linked(9) });
        await openSheet(KEETA_ONLY_SUMMARY);

        expect(screen.queryByTestId("keeta-product-groups-locked-3")).toBeNull();
        expect(screen.queryByTestId("keeta-product-groups-lock-hint")).toBeNull();
        fireEvent.click(screen.getByTestId("keeta-product-groups-remove-3"));
        fireEvent.click(screen.getByTestId("keeta-product-links-save"));

        await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(80, [9]));
    });

    it("lets a linked group that is no longer in the list be removed, named by its id", async () => {
        mockProduct.mockResolvedValue({ ...MARGHERITA, groups: linked(3, 99) });
        mockReplace.mockResolvedValue({ ...MARGHERITA, groups: linked(3) });
        await openSheet();

        expect(screen.getByTestId("keeta-product-groups-row-99").textContent).toContain("Group 99");
        expect(screen.queryByTestId("keeta-product-groups-locked-99")).toBeNull();
        fireEvent.click(screen.getByTestId("keeta-product-groups-remove-99"));
        fireEvent.click(screen.getByTestId("keeta-product-links-save"));

        await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(12, [3]));
    });
});
