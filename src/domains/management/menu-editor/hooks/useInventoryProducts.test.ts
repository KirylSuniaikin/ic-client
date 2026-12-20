import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { act, renderHook, waitFor } from "@testing-library/react";
import "../../../../shared/i18n";

import { useInventoryProducts } from "./useInventoryProducts";
import { fetchProducts } from "../../../../shared/api/management";
import type { ProductTO } from "../../inventory/types";

jest.mock("../../../../shared/api/management");

const mockFetchProducts = jest.mocked(fetchProducts);

function makeProduct(overrides: Partial<ProductTO> = {}): ProductTO {
    return {
        id: 70,
        name: "Mozzarella block",
        targetPrice: 4.5,
        price: 4.5,
        isInventory: true,
        isPurchasable: true,
        isBundle: false,
        topVendor: null,
        unit: "GRAMS",
        ...overrides,
    };
}

const MOZZARELLA = makeProduct();
const PAPER_CUPS = makeProduct({ id: 71, name: "Paper cups", price: null, unit: "PIECES" });

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
    let resolve: (value: T) => void = () => undefined;
    const promise = new Promise<T>(settle => {
        resolve = settle;
    });
    return { promise, resolve };
}

beforeEach(() => {
    mockFetchProducts.mockResolvedValue([MOZZARELLA, PAPER_CUPS]);
});

describe("useInventoryProducts: the read at mount", () => {
    it("is loading from the first render and reads the products once", async () => {
        const { result } = renderHook(() => useInventoryProducts());

        expect(result.current.loading).toBe(true);
        expect(result.current.products).toEqual([]);
        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.products).toEqual([MOZZARELLA, PAPER_CUPS]);
        expect(result.current.error).toBeNull();
        expect(mockFetchProducts).toHaveBeenCalledTimes(1);
    });

    it("does not read again when the component re-renders", async () => {
        const { result, rerender } = renderHook(() => useInventoryProducts());
        await waitFor(() => expect(result.current.loading).toBe(false));

        rerender();
        rerender();

        expect(mockFetchProducts).toHaveBeenCalledTimes(1);
    });

    it("reads once more for every new mount", async () => {
        const { result, unmount } = renderHook(() => useInventoryProducts());
        await waitFor(() => expect(result.current.loading).toBe(false));
        unmount();

        const { result: remounted } = renderHook(() => useInventoryProducts());
        await waitFor(() => expect(remounted.current.loading).toBe(false));

        expect(mockFetchProducts).toHaveBeenCalledTimes(2);
    });
});

describe("useInventoryProducts: a read that fails", () => {
    it("hands over the failure's own words, with nothing loading and no products", async () => {
        mockFetchProducts.mockRejectedValue(new Error("Response: 500"));

        const { result } = renderHook(() => useInventoryProducts());

        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.error).toBe("Response: 500");
        expect(result.current.products).toEqual([]);
    });

    it("words a failure that carries no message with the shared fallback", async () => {
        mockFetchProducts.mockRejectedValue(new Error(""));

        const { result } = renderHook(() => useInventoryProducts());

        await waitFor(() => expect(result.current.error).toBe("Request failed"));
    });
});

describe("useInventoryProducts: reload, for Retry", () => {
    it("clears the error, loads again and hands over the products", async () => {
        mockFetchProducts.mockRejectedValueOnce(new Error("Response: 500"));
        const { result } = renderHook(() => useInventoryProducts());
        await waitFor(() => expect(result.current.error).toBe("Response: 500"));
        const retry = deferred<ProductTO[]>();
        mockFetchProducts.mockReturnValueOnce(retry.promise);

        let reading: Promise<void> = Promise.resolve();
        act(() => {
            reading = result.current.reload();
        });

        expect(result.current.error).toBeNull();
        expect(result.current.loading).toBe(true);
        await act(async () => {
            retry.resolve([MOZZARELLA]);
            await reading;
        });
        expect(result.current.products).toEqual([MOZZARELLA]);
        expect(result.current.loading).toBe(false);
        expect(mockFetchProducts).toHaveBeenCalledTimes(2);
    });

    it("keeps the products it already has when a later read fails", async () => {
        const { result } = renderHook(() => useInventoryProducts());
        await waitFor(() => expect(result.current.products).toHaveLength(2));
        mockFetchProducts.mockRejectedValue(new Error("Response: 503"));

        await act(async () => result.current.reload());

        expect(result.current.error).toBe("Response: 503");
        expect(result.current.products).toEqual([MOZZARELLA, PAPER_CUPS]);
        expect(result.current.loading).toBe(false);
    });

    it("drops the answer of an earlier read that lands after a later one", async () => {
        const slow = deferred<ProductTO[]>();
        mockFetchProducts.mockReturnValueOnce(slow.promise);
        mockFetchProducts.mockResolvedValueOnce([PAPER_CUPS]);
        const { result } = renderHook(() => useInventoryProducts());
        await act(async () => result.current.reload());
        expect(result.current.products).toEqual([PAPER_CUPS]);

        await act(async () => slow.resolve([MOZZARELLA]));

        expect(result.current.products).toEqual([PAPER_CUPS]);
        expect(result.current.loading).toBe(false);
    });

    it("keeps its reload the same function across renders, so a Retry button does not churn", async () => {
        const { result, rerender } = renderHook(() => useInventoryProducts());
        await waitFor(() => expect(result.current.loading).toBe(false));
        const before = result.current.reload;

        rerender();

        expect(result.current.reload).toBe(before);
    });
});
