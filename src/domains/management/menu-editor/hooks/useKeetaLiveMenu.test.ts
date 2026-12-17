import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { act, renderHook } from "@testing-library/react";
import "../../../../shared/i18n";

import { useKeetaLiveMenu } from "./useKeetaLiveMenu";
import { fetchKeetaLiveMenu } from "../../../../shared/api/menuAdmin";
import { MenuAdminApiError } from "../types";
import type { KeetaLiveMenuTO } from "../types";
import { makeLiveMenu } from "../menuEditorFixtures.testutil";

jest.mock("../../../../shared/api/menuAdmin");

const mockFetch = jest.mocked(fetchKeetaLiveMenu);

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
    let resolve: (value: T) => void = () => undefined;
    const promise = new Promise<T>(settle => {
        resolve = settle;
    });
    return { promise, resolve };
}

beforeEach(() => {
    mockFetch.mockResolvedValue(makeLiveMenu());
});

describe("useKeetaLiveMenu", () => {
    it("sets loading while the fetch is out, then the report", async () => {
        const held = deferred<KeetaLiveMenuTO>();
        mockFetch.mockReturnValueOnce(held.promise);
        const { result } = renderHook(() => useKeetaLiveMenu());

        act(() => {
            void result.current.fetchMenu(101);
        });

        expect(result.current).toMatchObject({ shopId: 101, loading: true, report: null, error: null });
        await act(async () => held.resolve(makeLiveMenu()));
        expect(result.current).toMatchObject({ shopId: 101, loading: false, error: null });
        expect(result.current.report?.outcome).toBe("FETCHED");
    });

    it("stores a refusal as the report", async () => {
        mockFetch.mockResolvedValueOnce(makeLiveMenu({ outcome: "KEETA_REJECTED", diff: null, counts: null }));
        const { result } = renderHook(() => useKeetaLiveMenu());

        await act(async () => result.current.fetchMenu(101));

        expect(result.current.report?.outcome).toBe("KEETA_REJECTED");
        expect(result.current.error).toBeNull();
    });

    it("stores the message of a throw", async () => {
        mockFetch.mockRejectedValueOnce(new MenuAdminApiError(500, null, "Boom"));
        const { result } = renderHook(() => useKeetaLiveMenu());

        await act(async () => result.current.fetchMenu(101));

        expect(result.current).toMatchObject({ error: "Boom", report: null, loading: false });
    });

    it("sends one request for a double call", async () => {
        const held = deferred<KeetaLiveMenuTO>();
        mockFetch.mockReturnValueOnce(held.promise);
        const { result } = renderHook(() => useKeetaLiveMenu());

        act(() => {
            void result.current.fetchMenu(101);
            void result.current.fetchMenu(202);
        });
        await act(async () => held.resolve(makeLiveMenu()));

        expect(mockFetch).toHaveBeenCalledTimes(1);
        expect(mockFetch).toHaveBeenCalledWith(101);
        expect(result.current.shopId).toBe(101);
    });

    it("refetches the same shop on retry", async () => {
        mockFetch.mockRejectedValueOnce(new Error("down"));
        const { result } = renderHook(() => useKeetaLiveMenu());
        await act(async () => result.current.fetchMenu(101));

        await act(async () => result.current.retry());

        expect(mockFetch).toHaveBeenCalledTimes(2);
        expect(mockFetch).toHaveBeenLastCalledWith(101);
        expect(result.current.error).toBeNull();
        expect(result.current.report).not.toBeNull();
    });

    it("keeps the report on close", async () => {
        const { result } = renderHook(() => useKeetaLiveMenu());
        await act(async () => result.current.fetchMenu(101));

        act(() => result.current.close());

        expect(result.current.shopId).toBeNull();
        expect(result.current.report).not.toBeNull();
    });

    it("sets nothing when the answer lands after unmount", async () => {
        const held = deferred<KeetaLiveMenuTO>();
        mockFetch.mockReturnValueOnce(held.promise);
        const errorLog = jest.spyOn(console, "error").mockImplementation(() => undefined);
        const { result, unmount } = renderHook(() => useKeetaLiveMenu());
        act(() => {
            void result.current.fetchMenu(101);
        });

        unmount();
        await act(async () => held.resolve(makeLiveMenu()));

        expect(errorLog).not.toHaveBeenCalled();
        errorLog.mockRestore();
    });

    it("keeps the actions the same functions across renders", async () => {
        const { result, rerender } = renderHook(() => useKeetaLiveMenu());
        const before = { fetchMenu: result.current.fetchMenu, retry: result.current.retry, close: result.current.close };

        await act(async () => result.current.fetchMenu(101));
        rerender();

        expect(result.current.fetchMenu).toBe(before.fetchMenu);
        expect(result.current.retry).toBe(before.retry);
        expect(result.current.close).toBe(before.close);
    });
});
