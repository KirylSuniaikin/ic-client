import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import { GroupProductsField } from "./GroupProductsField";
import { useGroupProductLinks } from "../../hooks/useGroupProductLinks";
import type { UseGroupProductLinksResult } from "../../hooks/useGroupProductLinks";
import type { UseKeetaGroupsResult } from "../../hooks/useKeetaGroups";
import type { UseKeetaProductListResult } from "../../hooks/useKeetaProductList";
import type { KeetaGroupSummaryTO, KeetaGroupUsageTO, KeetaProductSummaryTO } from "../../types";
import { makeGroup, makeKeetaCategory, makeProductSummary } from "../../keetaCatalogFixtures.testutil";
import { makeUsage } from "../../keetaGroupFixtures.testutil";

const PIZZA = makeKeetaCategory({ id: 1, code: "cat-1", displayName: "Pizza", sequence: 20 });
const DRINKS = makeKeetaCategory({ id: 2, code: "cat-2", displayName: "Drinks", sequence: 10 });

// Menu-built (menuItemId set) unless said otherwise.
const PEPPERONI = makeProductSummary({ id: 11, code: "spu-11", categoryId: 1, displayName: "Pepperoni Medium", displayNameAr: "بيبروني وسط" });
const MARGHERITA = makeProductSummary({ id: 12, code: "spu-12", categoryId: 1, displayName: "Margherita Medium", displayNameAr: "مارغريتا وسط" });
const COLA = makeProductSummary({ id: 21, code: "spu-21", categoryId: 2, displayName: "Coca Cola", displayNameAr: "كوكا كولا" });
const KEETA_ONLY = makeProductSummary({ id: 30, code: "keeta-box", menuItemId: null, categoryId: null, displayName: "Party box", displayNameAr: "صندوق الحفلة" });
const ALL = [PEPPERONI, MARGHERITA, COLA, KEETA_ONLY];

const SEEDED = makeGroup({ id: 3, code: "grp-3", role: "EXTRAS_M", displayName: "Extras" });
const CUSTOM = makeGroup({ id: 41, code: "grp-41", role: "CUSTOM", name: "Sauce choice", displayName: "Sauce choice" });

function productList(products: KeetaProductSummaryTO[] = ALL): UseKeetaProductListResult {
    const unused = (): Promise<never> => Promise.reject(new Error("not used here"));
    return {
        products,
        categories: [PIZZA, DRINKS],
        status: "ready",
        error: null,
        ensureLoaded: () => undefined,
        reload: () => Promise.resolve(),
        loadProduct: unused,
        replaceGroups: unused,
        updateProduct: unused,
    };
}

function groupActions(usage: KeetaGroupUsageTO): UseKeetaGroupsResult {
    const unused = (): Promise<never> => Promise.reject(new Error("not used here"));
    return {
        loadGroup: unused,
        createGroup: unused,
        updateGroup: unused,
        loadUsage: () => Promise.resolve(usage),
        replaceGroupProducts: unused,
        deleteGroup: unused,
        createOption: unused,
        updateOption: unused,
        reorderOptions: unused,
        deleteOption: unused,
        setRelatedProduct: unused,
        replaceNestedGroups: unused,
    };
}

// Exposes the draft, so a test can read what the field wrote without a Save.
let latest: UseGroupProductLinksResult | null = null;

function Harness({ group, actions, products }: { group: KeetaGroupSummaryTO; actions: UseKeetaGroupsResult; products: UseKeetaProductListResult }): React.JSX.Element {
    const links = useGroupProductLinks(group.id, actions);
    latest = links;
    return <GroupProductsField group={group} products={products} links={links} disabled={false} />;
}

function linked(): readonly number[] {
    if (latest === null) throw new Error("the harness has not rendered");
    return latest.linkedIds;
}

async function renderField(
    group: KeetaGroupSummaryTO,
    usageIds: { id: number; code: string; displayName: string | null }[],
    products: KeetaProductSummaryTO[] = ALL
): Promise<void> {
    const actions = groupActions(makeUsage({ groupId: group.id, products: usageIds }));
    render(<Harness group={group} actions={actions} products={productList(products)} />);
    await screen.findByTestId("keeta-group-products-picker");
}

function ref(product: KeetaProductSummaryTO): { id: number; code: string; displayName: string | null } {
    return { id: product.id, code: product.code, displayName: product.displayName };
}

function picker(): HTMLInputElement {
    const element = screen.getByTestId("keeta-group-products-picker");
    if (!(element instanceof HTMLInputElement)) throw new Error("the picker is not an input");
    return element;
}

function openPicker(): HTMLElement {
    fireEvent.mouseDown(picker());
    return screen.getByRole("listbox");
}

function optionNames(listbox: HTMLElement): string[] {
    return within(listbox)
        .getAllByRole("option")
        .map(option => option.querySelector("p, span")?.textContent ?? "");
}

describe("GroupProductsField", () => {
    it("lists the linked products as chips in category order", async () => {
        await renderField(CUSTOM, [ref(KEETA_ONLY), ref(PEPPERONI), ref(COLA)]);

        const chips = within(screen.getByTestId("keeta-group-products-chips"));
        const ids = chips.getAllByTestId(/^keeta-group-products-chip-/).map(chip => chip.getAttribute("data-testid"));
        // Drinks (sequence 10) before Pizza (20), the uncategorised last.
        expect(ids).toEqual(["keeta-group-products-chip-21", "keeta-group-products-chip-11", "keeta-group-products-chip-30"]);
        expect(screen.getByTestId("keeta-group-products").textContent).toContain("Products that offer this group (3)");
    });

    it("locks a saved link between a seeded group and a menu-built product, with the reason in a tooltip", async () => {
        await renderField(SEEDED, [ref(PEPPERONI), ref(KEETA_ONLY)]);

        const locked = screen.getByTestId("keeta-group-products-chip-11");
        expect(locked.getAttribute("data-locked")).toBe("true");
        expect(locked.querySelector("svg[data-testid='keeta-group-products-locked-11']")).not.toBeNull();
        expect(screen.queryByTestId("keeta-group-products-remove-11")).toBeNull();
        // A Keeta-only product's link is never locked (K2).
        expect(screen.getByTestId("keeta-group-products-remove-30")).toBeTruthy();

        fireEvent.mouseOver(locked);
        expect((await screen.findByRole("tooltip")).textContent).toBe("Built from your menu — follows the menu editor.");
    });

    it("locks nothing on a custom group", async () => {
        await renderField(CUSTOM, [ref(PEPPERONI), ref(MARGHERITA)]);

        expect(screen.getByTestId("keeta-group-products-remove-11")).toBeTruthy();
        expect(screen.getByTestId("keeta-group-products-remove-12")).toBeTruthy();
        expect(screen.getByTestId("keeta-group-products-chip-11").getAttribute("data-locked")).toBeNull();
    });

    it("lets a link added in this session be removed before Save", async () => {
        await renderField(SEEDED, [ref(PEPPERONI)]);

        fireEvent.click(within(openPicker()).getByText("Margherita Medium"));
        expect(linked()).toEqual([11, 12]);
        expect(screen.getByTestId("keeta-group-products-chip-12").getAttribute("data-locked")).toBeNull();

        fireEvent.click(screen.getByTestId("keeta-group-products-remove-12"));

        expect(linked()).toEqual([11]);
        expect(screen.queryByTestId("keeta-group-products-chip-12")).toBeNull();
    });

    it("adds a product picked from the list", async () => {
        await renderField(CUSTOM, [ref(PEPPERONI)]);

        fireEvent.click(within(openPicker()).getByText("Coca Cola"));

        expect(linked()).toEqual([11, 21]);
        expect(screen.getByTestId("keeta-group-products-chip-21").textContent).toContain("Coca Cola");
        // The list stays open for the next pick.
        expect(screen.getByRole("listbox")).toBeTruthy();
    });

    it("groups the list under category headings", async () => {
        await renderField(CUSTOM, []);

        const listbox = openPicker();
        const headings = Array.from(listbox.querySelectorAll(".MuiAutocomplete-groupLabel")).map(label => label.textContent);

        expect(headings).toEqual(["Drinks", "Pizza", "No category"]);
        expect(optionNames(listbox)).toEqual(["Coca Cola", "Pepperoni Medium", "Margherita Medium", "Party box"]);
    });

    it("filters the list by English name, Arabic name and code", async () => {
        await renderField(CUSTOM, []);
        openPicker();

        fireEvent.change(picker(), { target: { value: "margh" } });
        expect(optionNames(screen.getByRole("listbox"))).toEqual(["Margherita Medium"]);

        fireEvent.change(picker(), { target: { value: "كوكا" } });
        expect(optionNames(screen.getByRole("listbox"))).toEqual(["Coca Cola"]);

        fireEvent.change(picker(), { target: { value: "KEETA-BOX" } });
        expect(optionNames(screen.getByRole("listbox"))).toEqual(["Party box"]);
    });

    it("says nothing matches", async () => {
        await renderField(CUSTOM, []);
        openPicker();

        fireEvent.change(picker(), { target: { value: "  sushi " } });

        await waitFor(() => expect(document.querySelector(".MuiAutocomplete-noOptions")?.textContent).toBe("No product matches “sushi”."));
    });

    it("never removes a locked link with Backspace", async () => {
        await renderField(SEEDED, [ref(PEPPERONI)]);

        fireEvent.keyDown(picker(), { key: "Backspace" });

        expect(linked()).toEqual([11]);
        expect(screen.getByTestId("keeta-group-products-chip-11")).toBeTruthy();
    });

    it("shows a product the list no longer knows as a removable chip", async () => {
        await renderField(SEEDED, [{ id: 99, code: "spu-99", displayName: "Withdrawn pizza" }, ref(PEPPERONI)]);

        const chip = screen.getByTestId("keeta-group-products-chip-99");
        expect(chip.textContent).toContain("Withdrawn pizza");
        // Unknown ids go after the known ones.
        const ids = within(screen.getByTestId("keeta-group-products-chips"))
            .getAllByTestId(/^keeta-group-products-chip-/)
            .map(element => element.getAttribute("data-testid"));
        expect(ids).toEqual(["keeta-group-products-chip-11", "keeta-group-products-chip-99"]);

        // Picking another product keeps the unknown one.
        fireEvent.click(within(openPicker()).getByText("Coca Cola"));
        expect(linked()).toEqual([99, 11, 21]);

        fireEvent.click(screen.getByTestId("keeta-group-products-remove-99"));
        expect(linked()).toEqual([11, 21]);
    });

    it("shows the empty line when no product offers the group", async () => {
        await renderField(CUSTOM, []);

        expect(screen.getByTestId("keeta-group-products-empty").textContent).toBe("No product offers this group yet.");
        expect(screen.queryByTestId("keeta-group-products-chips")).toBeNull();
    });

    it("disables a locked product in the list, so a tap cannot unlink it", async () => {
        await renderField(SEEDED, [ref(PEPPERONI)]);

        const option = within(openPicker()).getByText("Pepperoni Medium").closest("li");

        expect(option?.getAttribute("aria-disabled")).toBe("true");
        expect(option?.getAttribute("aria-selected")).toBe("true");
    });

    it("marks a locked chip with its own locked testid", async () => {
        await renderField(SEEDED, [ref(PEPPERONI), ref(KEETA_ONLY)]);

        expect(screen.getByTestId("keeta-group-products-locked-11")).toBeTruthy();
        expect(screen.queryByTestId("keeta-group-products-locked-30")).toBeNull();
    });

    it("disables the picker when there are no products to offer", async () => {
        await renderField(CUSTOM, [], []);

        expect(picker().disabled).toBe(true);
        expect(screen.getByTestId("keeta-group-products-empty")).toBeTruthy();
    });

    it("shows the product list's read failure with a retry", async () => {
        const actions = groupActions(makeUsage({ groupId: CUSTOM.id, products: [] }));
        const reload = jest.fn<Promise<void>, []>().mockResolvedValue(undefined);
        const failed: UseKeetaProductListResult = { ...productList(), status: "error", error: "Access Denied", products: [], reload };
        render(<Harness group={CUSTOM} actions={actions} products={failed} />);

        const alert = await screen.findByTestId("keeta-group-products-load-error");
        expect(alert.textContent).toContain("Access Denied");
        expect(screen.queryByTestId("keeta-group-products-picker")).toBeNull();

        fireEvent.click(within(alert).getByRole("button"));

        expect(reload).toHaveBeenCalledTimes(1);
    });

    it("waits for both reads before offering anything", () => {
        const actions = groupActions(makeUsage({ groupId: CUSTOM.id, products: [] }));
        const loading: UseKeetaProductListResult = { ...productList(), status: "loading", products: [] };
        const ensureLoaded = jest.fn<void, []>();
        render(<Harness group={CUSTOM} actions={actions} products={{ ...loading, ensureLoaded }} />);

        expect(screen.getByTestId("keeta-group-products-loading")).toBeTruthy();
        expect(screen.queryByTestId("keeta-group-products-picker")).toBeNull();
        expect(ensureLoaded).toHaveBeenCalled();
    });
});
