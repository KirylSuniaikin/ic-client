import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import "../../../../../shared/i18n";

import { KeetaLiveMenuSheet } from "./KeetaLiveMenuSheet";
import type { KeetaLiveMenuTO } from "../../types";
import { makeLiveMenu } from "../../menuEditorFixtures.testutil";
import { hintTextOf } from "../menuHint.testutil";
import { makeIssue } from "../../../keeta/keetaFixtures.testutil";

const EMPTY_DIFF = makeLiveMenu().diff as NonNullable<KeetaLiveMenuTO["diff"]>;

function renderSheet(props: Partial<React.ComponentProps<typeof KeetaLiveMenuSheet>> = {}): { onClose: ReturnType<typeof jest.fn>; onRetry: ReturnType<typeof jest.fn> } {
    const onClose = jest.fn();
    const onRetry = jest.fn();
    render(
        <KeetaLiveMenuSheet
            open
            shopLabel="IC Pizza Al Hidd"
            report={makeLiveMenu()}
            loading={false}
            error={null}
            onRetry={onRetry}
            onClose={onClose}
            {...props}
        />
    );
    return { onClose, onRetry };
}

function textOf(testId: string): string {
    return screen.getByTestId(testId).textContent ?? "";
}

describe("KeetaLiveMenuSheet", () => {
    it("shows the loader while a fetch is out", () => {
        renderSheet({ loading: true, report: null });

        expect(screen.getByTestId("menu-live-loading")).toBeTruthy();
        expect(screen.queryByTestId("menu-live-counts")).toBeNull();
    });

    it("shows the error with Retry", () => {
        const { onRetry } = renderSheet({ report: null, error: "Boom" });

        expect(textOf("menu-live-error")).toContain("Could not read Keeta's menu: Boom");
        fireEvent.click(screen.getByTestId("menu-live-retry"));
        expect(onRetry).toHaveBeenCalledTimes(1);
    });

    it("words a refusal with Keeta's own words", () => {
        renderSheet({
            report: makeLiveMenu({
                outcome: "KEETA_REJECTED",
                counts: null,
                diff: null,
                categories: [],
                products: [],
                errors: [makeIssue({ code: "KEETA_REJECTED", openItemCode: null, message: "Keeta refused the menu read (code 1150002): shop not authorized" })],
            }),
        });

        expect(textOf("menu-live-refusal")).toContain("Keeta refused the request.");
        expect(textOf("menu-live-refusal")).toContain("shop not authorized");
        expect(screen.queryByTestId("menu-live-counts")).toBeNull();
    });

    it("shows the title, the fetched-at line and the six counts", async () => {
        renderSheet();

        expect(screen.getByText("Keeta's menu: IC Pizza Al Hidd")).toBeTruthy();
        expect(textOf("menu-live-fetched-at")).toContain("Read from Keeta at 2026-10-27");
        expect(await hintTextOf("menu-live-follow-hint")).toBe("An item saved in the last few minutes may not be compared yet.");
        expect(textOf("menu-live-count-keetaCategories")).toContain("Categories on Keeta");
        expect(textOf("menu-live-count-keetaProducts")).toContain("Products on Keeta");
        expect(textOf("menu-live-count-keetaProductsSoldOut")).toContain("Sold out on Keeta");
        expect(textOf("menu-live-count-ourCategories")).toContain("Our categories");
        expect(textOf("menu-live-count-ourProducts")).toContain("Our products");
        expect(textOf("menu-live-count-ourProductsSoldOut")).toContain("Ours sold out");
    });

    it("says the menus match when the diff is empty", () => {
        renderSheet();

        expect(textOf("menu-live-same")).toBe("Keeta's menu matches ours.");
        expect(screen.queryByTestId("menu-live-group-price")).toBeNull();
    });

    it("lists each group with its heading and lines", () => {
        renderSheet({
            report: makeLiveMenu({
                diff: {
                    ...EMPTY_DIFF,
                    onlyOnKeeta: [{ openItemCode: "spu-9", name: "Old Pizza" }, { openItemCode: null, name: "Mystery" }, { openItemCode: "spu-8", name: null }],
                    onlyOurs: [{ openItemCode: "spu-2", name: "Margherita" }],
                    priceDifferences: [
                        { spuOpenItemCode: "spu-1", skuOpenItemCode: "sku-1-M", name: "Pepperoni", spec: "Medium", keetaPrice: 4.5, ourPrice: 4.19 },
                        { spuOpenItemCode: "spu-3", skuOpenItemCode: "sku-3", name: "Cola", spec: null, keetaPrice: null, ourPrice: 1 },
                    ],
                    nameDifferences: [{ openItemCode: "spu-1", keetaName: "Pepperoni", ourName: "Pepperoni Deluxe" }],
                    statusDifferences: [{ openItemCode: "spu-1", name: "Pepperoni", keetaOnSale: false, ourOnSale: true }],
                    categoriesOnlyOnKeeta: [{ openItemCode: "c1", name: "Old" }],
                    categoriesOnlyOurs: [{ openItemCode: "c2", name: "New" }],
                },
            }),
        });

        expect(screen.queryByTestId("menu-live-same")).toBeNull();
        expect(textOf("menu-live-group-onlyOnKeeta")).toContain("Only on Keeta: removed at the next send (3)");
        expect(textOf("menu-live-group-onlyOnKeeta")).toContain("Mystery");
        expect(textOf("menu-live-group-onlyOnKeeta")).toContain("spu-8");
        expect(textOf("menu-live-group-onlyOurs")).toContain("Only ours: added at the next send (1)");
        expect(textOf("menu-live-group-price")).toContain("Pepperoni Medium: Keeta 4.500 · ours 4.190");
        expect(textOf("menu-live-group-price")).toContain("Cola: Keeta none · ours 1.000");
        expect(textOf("menu-live-group-name")).toContain('Keeta "Pepperoni" · ours "Pepperoni Deluxe"');
        expect(textOf("menu-live-group-status")).toContain("Pepperoni: Keeta Sold out · ours On sale");
        expect(textOf("menu-live-group-categoriesOnlyOnKeeta")).toContain("Old");
        expect(textOf("menu-live-group-categoriesOnlyOurs")).toContain("New");
    });

    it("lists the live menu by category with No category last", () => {
        renderSheet({
            report: makeLiveMenu({
                products: [
                    { openItemCode: "spu-1", name: "Pepperoni", categoryCodes: ["cat-pizzas"], onSale: true, skus: [{ openItemCode: "s", spec: "Medium", price: 4.5 }] },
                    { openItemCode: "spu-7", name: "Stray", categoryCodes: [], onSale: false, skus: [] },
                ],
            }),
        });

        expect(textOf("menu-live-category-0")).toContain("Pizzas");
        expect(textOf("menu-live-product-0")).toContain("Pepperoni: Medium 4.500");
        expect(textOf("menu-live-product-0")).toContain("On sale");
        expect(textOf("menu-live-category-1")).toContain("No category");
        expect(textOf("menu-live-product-1")).toContain("Stray");
        expect(textOf("menu-live-product-1")).toContain("Sold out");
    });

    it("calls onClose from Close", () => {
        const { onClose } = renderSheet();

        fireEvent.click(screen.getByTestId("menu-live-close"));

        expect(onClose).toHaveBeenCalledTimes(1);
    });
});
