import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import "../../../../shared/i18n";

import { useKeetaProductList } from "./useKeetaProductList";
import {
    fetchKeetaCategories,
    fetchKeetaProduct,
    fetchKeetaProducts,
    replaceKeetaProductGroups,
    updateKeetaProduct,
} from "../../../../shared/api/keeta";
import { KeetaApiError } from "../types";
import type { KeetaProductSummaryTO, ProductUpdateRequest } from "../types";
import { makeKeetaCategory, makeProduct, makeProductSummary } from "../keetaCatalogFixtures.testutil";

jest.mock("../../../../shared/api/keeta");

const mockProducts = jest.mocked(fetchKeetaProducts);
const mockCategories = jest.mocked(fetchKeetaCategories);
const mockProduct = jest.mocked(fetchKeetaProduct);
const mockReplace = jest.mocked(replaceKeetaProductGroups);
const mockUpdate = jest.mocked(updateKeetaProduct);

const PIZZA = makeKeetaCategory({ id: 1 });
const MARGHERITA = makeProductSummary({ id: 12, displayName: "Margherita Medium" });
const PEPPERONI = makeProductSummary({ id: 11, displayName: "Pepperoni Medium" });

// A .ts file, so no JSX: the read-once assertion runs under StrictMode, whose effects run twice.
function strict({ children }: { children: React.ReactNode }): React.JSX.Element {
    return React.createElement(React.StrictMode, null, children);
}

describe("useKeetaProductList", () => {
    it("reads nothing until asked", () => {
        const { result } = renderHook(() => useKeetaProductList());

        expect(mockProducts).not.toHaveBeenCalled();
        expect(mockCategories).not.toHaveBeenCalled();
        expect(result.current.status).toBe("idle");
    });

    it("reads every product and the categories once, even from an effect run twice", async () => {
        mockProducts.mockResolvedValue([MARGHERITA, PEPPERONI]);
        mockCategories.mockResolvedValue([PIZZA]);
        const { result } = renderHook(
            () => {
                const list = useKeetaProductList();
                React.useEffect(() => list.ensureLoaded(), [list]);
                return list;
            },
            { wrapper: strict }
        );

        await waitFor(() => expect(result.current.status).toBe("ready"));
        expect(mockProducts).toHaveBeenCalledTimes(1);
        expect(mockProducts.mock.calls[0]).toEqual([]);
        expect(mockCategories).toHaveBeenCalledTimes(1);
        expect(result.current.products).toEqual([MARGHERITA, PEPPERONI]);
        expect(result.current.categories).toEqual([PIZZA]);
    });

    it("keeps the rows already read when a reload fails, and says why", async () => {
        mockProducts.mockResolvedValueOnce([MARGHERITA]).mockResolvedValueOnce([MARGHERITA]);
        mockCategories.mockResolvedValueOnce([PIZZA]).mockRejectedValueOnce(new KeetaApiError("Access Denied", 403));
        const { result } = renderHook(() => useKeetaProductList());

        await act(async () => result.current.reload());
        await act(async () => result.current.reload());

        expect(result.current.status).toBe("error");
        expect(result.current.error).toBe("Access Denied");
        expect(result.current.products).toEqual([MARGHERITA]);
        expect(result.current.categories).toEqual([PIZZA]);
    });

    it("keeps the latest answer when an earlier read answers last", async () => {
        let answerFirst: (rows: KeetaProductSummaryTO[]) => void = () => undefined;
        mockProducts
            .mockImplementationOnce(() => new Promise(resolve => {
                answerFirst = resolve;
            }))
            .mockResolvedValueOnce([PEPPERONI]);
        mockCategories.mockResolvedValue([PIZZA]);
        const { result } = renderHook(() => useKeetaProductList());

        let first: Promise<void> = Promise.resolve();
        act(() => {
            first = result.current.reload();
        });
        await act(async () => result.current.reload());
        await act(async () => {
            answerFirst([MARGHERITA]);
            await first;
        });

        expect(result.current.products).toEqual([PEPPERONI]);
    });

    it("reads one product and replaces its groups through the catalog API, rejecting with the refusal", async () => {
        const product = makeProduct({ id: 12 });
        mockProduct.mockResolvedValue(product);
        mockReplace.mockRejectedValue(new KeetaApiError("Not found", 404));
        const { result } = renderHook(() => useKeetaProductList());

        await expect(result.current.loadProduct(12)).resolves.toBe(product);
        await expect(result.current.replaceGroups(12, [3, 41])).rejects.toThrow("Not found");
        expect(mockProduct).toHaveBeenCalledWith(12);
        expect(mockReplace).toHaveBeenCalledWith(12, [3, 41]);
        expect(mockProducts).not.toHaveBeenCalled();
    });

    it("updates one product through the catalog API, answering the product and rejecting with the refusal", async () => {
        const request: ProductUpdateRequest = {
            categoryId: 2,
            name: null,
            nameAr: null,
            description: null,
            descriptionAr: null,
            keetaPrice: 3.9,
            isSpecialty: null,
            availableTime: null,
            allergens: [],
            enabled: true,
            spec: "Family",
            specAr: null,
        };
        const saved = makeProduct({ id: 12, spec: "Family", displaySpec: "Family" });
        mockUpdate.mockResolvedValueOnce(saved).mockRejectedValueOnce(new KeetaApiError("The size name is longer than 64 characters", 422));
        const { result } = renderHook(() => useKeetaProductList());

        await expect(result.current.updateProduct(12, request)).resolves.toBe(saved);
        await expect(result.current.updateProduct(12, request)).rejects.toThrow("The size name is longer than 64 characters");
        expect(mockUpdate).toHaveBeenCalledWith(12, request);
        expect(mockProducts).not.toHaveBeenCalled();
    });
});
