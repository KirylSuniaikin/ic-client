import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import i18n from "../../../../../shared/i18n";

import { ProductList } from "./ProductList";
import { KeetaStatusProvider } from "../../context/KeetaStatusContext";
import { useKeetaGroupList } from "../../hooks/useKeetaGroups";
import { useKeetaProductList } from "../../hooks/useKeetaProductList";
import { MenuNoticeProvider } from "../../../menu-editor/context/MenuNoticeContext";
import {
    fetchKeetaCategories,
    fetchKeetaGroups,
    fetchKeetaProduct,
    fetchKeetaProducts,
    fetchKeetaStatuses,
    setKeetaProductStatus,
} from "../../../../../shared/api/keeta";
import { KeetaApiError } from "../../types";
import type { KeetaStatusChangeTO } from "../../types";
import {
    makeGroup,
    makeKeetaCategory,
    makeProduct,
    makeProductStatus,
    makeProductSummary,
    makeShopPush,
    makeStatusChange,
    makeStatuses,
} from "../../keetaCatalogFixtures.testutil";

jest.mock("../../../../../shared/api/keeta");

const mockStatuses = jest.mocked(fetchKeetaStatuses);
const mockSet = jest.mocked(setKeetaProductStatus);

const MARGHERITA = makeProductSummary({ id: 12, code: "spu-12", categoryId: 1, displayName: "Margherita Medium" });
const PEPPERONI = makeProductSummary({ id: 11, code: "spu-11", categoryId: 1, displayName: "Pepperoni Medium" });
const COLA = makeProductSummary({ id: 13, code: "spu-13", categoryId: 1, displayName: "Cola" });
const CAKE = makeProductSummary({ id: 14, code: "spu-14", categoryId: 1, displayName: "Cake" });

const ON_SALE = makeProductStatus({ productId: 12, code: "spu-12", enabled: true });
const SWITCHED_OFF = makeProductStatus({ productId: 11, code: "spu-11", enabled: false, keetaStatus: "SOLD_OUT", soldOutReason: "SWITCHED_OFF" });
const NOT_AVAILABLE = makeProductStatus({
    productId: 13,
    code: "spu-13",
    enabled: true,
    keetaStatus: "SOLD_OUT",
    soldOutReason: "NOT_AVAILABLE_AT_BRANCH",
    unavailableAt: [{ branchId: "branch-b", branchName: "Seef" }],
});
const NOT_ON_KEETA = makeProductStatus({ productId: 14, code: "spu-14", enabled: true, keetaStatus: "NOT_ON_KEETA" });

function Harness(): React.JSX.Element {
    const products = useKeetaProductList();
    const groups = useKeetaGroupList();
    return (
        <MenuNoticeProvider>
            <KeetaStatusProvider>
                <ProductList products={products} groups={groups} />
            </KeetaStatusProvider>
        </MenuNoticeProvider>
    );
}

function switchOf(id: number): HTMLInputElement {
    const input = screen.getByTestId(`keeta-product-switch-${id}`);
    if (!(input instanceof HTMLInputElement)) throw new Error("the switch is not an input");
    return input;
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
    let resolve: (value: T) => void = () => undefined;
    const promise = new Promise<T>(done => {
        resolve = done;
    });
    return { promise, resolve };
}

async function renderLoaded(): Promise<void> {
    render(<Harness />);
    await screen.findByTestId("keeta-product-status-12");
}

beforeEach(() => {
    window.localStorage.clear();
    jest.mocked(fetchKeetaProducts).mockResolvedValue([MARGHERITA, PEPPERONI, COLA, CAKE]);
    jest.mocked(fetchKeetaCategories).mockResolvedValue([makeKeetaCategory({ id: 1, displayName: "Pizza" })]);
    jest.mocked(fetchKeetaGroups).mockResolvedValue([makeGroup({ id: 41 })]);
    jest.mocked(fetchKeetaProduct).mockResolvedValue(makeProduct({ ...MARGHERITA, groups: [] }));
    mockStatuses.mockResolvedValue(makeStatuses({ products: [ON_SALE, SWITCHED_OFF, NOT_AVAILABLE, NOT_ON_KEETA] }));
    mockSet.mockReset();
});

describe("ProductList: the Sell on Keeta switches", () => {
    it("shows On sale and an on switch for a product on sale", async () => {
        await renderLoaded();

        expect(screen.getByTestId("keeta-product-status-12").textContent).toBe("On sale");
        expect(switchOf(12).checked).toBe(true);
        expect(screen.queryByTestId("keeta-product-status-note-12")).toBeNull();
    });

    it("shows Sold out and an off switch for a product switched off", async () => {
        await renderLoaded();

        expect(screen.getByTestId("keeta-product-status-11").textContent).toBe("Sold out");
        expect(switchOf(11).checked).toBe(false);
    });

    it("shows Sold out (not available at the branch) with the branch and the POS note, switch still usable", async () => {
        await renderLoaded();

        expect(screen.getByTestId("keeta-product-status-13").textContent).toBe("Sold out (not available at the branch)");
        expect(screen.getByTestId("keeta-product-status-note-13").textContent).toContain("Seef");
        expect(screen.getByTestId("keeta-product-status-note-13").textContent).toContain("POS availability switch");
        expect(switchOf(13).disabled).toBe(false);
        expect(switchOf(13).checked).toBe(true);
    });

    it("shows Not on Keeta", async () => {
        await renderLoaded();

        expect(screen.getByTestId("keeta-product-status-14").textContent).toBe("Not on Keeta");
    });

    it("shows neither pill nor switch for a product without a status", async () => {
        mockStatuses.mockResolvedValue(makeStatuses({ products: [ON_SALE] }));
        await renderLoaded();

        expect(screen.queryByTestId("keeta-product-status-11")).toBeNull();
        expect(screen.queryByTestId("keeta-product-switch-11")).toBeNull();
    });

    it("turns a product sold out on Keeta and toasts it", async () => {
        const off = makeProductStatus({ productId: 12, enabled: false, keetaStatus: "SOLD_OUT", soldOutReason: "SWITCHED_OFF" });
        mockSet.mockResolvedValue(makeStatusChange({ enabled: false, product: off }));
        await renderLoaded();

        fireEvent.click(switchOf(12));

        await screen.findByText("Sold out on Keeta");
        expect(mockSet).toHaveBeenCalledWith(12, false);
        await waitFor(() => expect(screen.getByTestId("keeta-product-status-12").textContent).toBe("Sold out"));
        expect(switchOf(12).checked).toBe(false);
        expect(screen.getByText("Sold out on Keeta").closest(".MuiAlert-root")?.className).toContain("MuiAlert-filledSuccess");
    });

    it("rolls back and toasts Keeta's reason when Keeta refuses", async () => {
        mockSet.mockResolvedValue(
            makeStatusChange({
                outcome: "FAILED",
                enabled: true,
                product: ON_SALE,
                shops: [makeShopPush({ outcome: "REFUSED", keetaMessage: "Status cannot be changed during review" })],
            })
        );
        await renderLoaded();

        fireEvent.click(switchOf(12));

        const toast = await screen.findByText("Keeta refused the change, so nothing was changed: Status cannot be changed during review");
        expect(toast.closest(".MuiAlert-root")?.className).toContain("MuiAlert-filledError");
        await waitFor(() => expect(switchOf(12).disabled).toBe(false));
        expect(switchOf(12).checked).toBe(true);
    });

    it("rolls back and toasts the busy sentence on BUSY", async () => {
        mockSet.mockResolvedValue(makeStatusChange({ outcome: "BUSY", enabled: true, product: ON_SALE, shops: [] }));
        await renderLoaded();

        fireEvent.click(switchOf(12));

        await screen.findByText("Keeta is busy with another menu update, so nothing was changed. Try again in a minute.");
        await waitFor(() => expect(switchOf(12).checked).toBe(true));
    });

    it("rolls back and says why when the request itself fails", async () => {
        mockSet.mockRejectedValue(new KeetaApiError("No Keeta product 12", 404));
        await renderLoaded();

        fireEvent.click(switchOf(12));

        await screen.findByText("Could not change the Keeta status: No Keeta product 12");
        await waitFor(() => expect(switchOf(12).disabled).toBe(false));
        expect(switchOf(12).checked).toBe(true);
    });

    it("keeps the switch and toasts the next-Send sentence", async () => {
        const off = makeProductStatus({ productId: 12, enabled: false, keetaStatus: "NOT_ON_KEETA" });
        mockSet.mockResolvedValue(makeStatusChange({ outcome: "SAVED_NOT_PUSHED", enabled: false, product: off, shops: [] }));
        await renderLoaded();

        fireEvent.click(switchOf(12));

        await screen.findByText("Saved. It reaches Keeta at the next Send to Keeta.");
        await waitFor(() => expect(switchOf(12).checked).toBe(false));
        expect(screen.getByTestId("keeta-product-status-12").textContent).toBe("Not on Keeta");
    });

    it("disables the switch while the change is out, showing the asked value", async () => {
        const answer = deferred<KeetaStatusChangeTO>();
        mockSet.mockReturnValue(answer.promise);
        await renderLoaded();

        fireEvent.click(switchOf(12));

        await waitFor(() => expect(switchOf(12).disabled).toBe(true));
        expect(switchOf(12).checked).toBe(false);
        fireEvent.click(switchOf(12));
        expect(mockSet).toHaveBeenCalledTimes(1);
        await act(async () => answer.resolve(makeStatusChange({ outcome: "BUSY", enabled: true, product: ON_SALE })));
        await waitFor(() => expect(switchOf(12).disabled).toBe(false));
    });

    it("opens the product sheet from the row, never from the switch", async () => {
        mockSet.mockResolvedValue(makeStatusChange({ outcome: "BUSY", enabled: true, product: ON_SALE }));
        await renderLoaded();

        fireEvent.click(switchOf(12));
        await screen.findByText(/Keeta is busy/);
        expect(jest.mocked(fetchKeetaProduct)).not.toHaveBeenCalled();

        fireEvent.click(screen.getByTestId("keeta-product-open-12"));
        await waitFor(() => expect(jest.mocked(fetchKeetaProduct)).toHaveBeenCalledWith(12));
    });

    it("shows the statuses error with Retry and no switches", async () => {
        mockStatuses.mockRejectedValueOnce(new KeetaApiError("Down", 500));
        render(<Harness />);

        expect((await screen.findByTestId("keeta-statuses-error")).textContent).toContain("Could not read the Keeta statuses: Down");
        await screen.findByTestId("keeta-product-row-12");
        expect(screen.queryByTestId("keeta-product-switch-12")).toBeNull();

        fireEvent.click(screen.getByTestId("keeta-statuses-retry"));

        await screen.findByTestId("keeta-product-status-12");
        expect(screen.queryByTestId("keeta-statuses-error")).toBeNull();
    });

    describe("in Arabic", () => {
        afterEach(async () => {
            await act(async () => {
                await i18n.changeLanguage("en");
            });
        });

        it("words the pill and the toast in Arabic", async () => {
            await act(async () => {
                await i18n.changeLanguage("ar");
            });
            const off = makeProductStatus({ productId: 12, enabled: false, keetaStatus: "SOLD_OUT", soldOutReason: "SWITCHED_OFF" });
            mockSet.mockResolvedValue(makeStatusChange({ enabled: false, product: off }));
            await renderLoaded();
            expect(screen.getByTestId("keeta-product-status-12").textContent).toBe("متاح للبيع");

            fireEvent.click(switchOf(12));

            await screen.findByText("نفد على كيتا");
            expect(screen.getByTestId("keeta-product-status-13").textContent).toBe("نفد (غير متاح في الفرع)");
        });
    });
});
