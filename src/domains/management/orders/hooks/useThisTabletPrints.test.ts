import { describe, it, expect, afterEach } from "@jest/globals";
import { renderHook, act } from "@testing-library/react";
import { useThisTabletPrints } from "./useThisTabletPrints";
import {
    THIS_TABLET_PRINTS_STORAGE_KEY,
    setThisTabletPrints,
} from "../../../../services/printing/thisTabletPrints";

afterEach(() => {
    window.localStorage.removeItem(THIS_TABLET_PRINTS_STORAGE_KEY);
});

describe("useThisTabletPrints", () => {
    it("defaults to ON when nothing is stored", () => {
        const { result } = renderHook(() => useThisTabletPrints());

        expect(result.current[0]).toBe(true);
    });

    it("starts from the stored value", () => {
        window.localStorage.setItem(THIS_TABLET_PRINTS_STORAGE_KEY, "false");

        const { result } = renderHook(() => useThisTabletPrints());

        expect(result.current[0]).toBe(false);
    });

    it("reflects the setter returned by the hook", () => {
        window.localStorage.setItem(THIS_TABLET_PRINTS_STORAGE_KEY, "false");
        const { result } = renderHook(() => useThisTabletPrints());

        act(() => result.current[1](true));

        expect(result.current[0]).toBe(true);
    });

    it("reflects a change made elsewhere through the store", () => {
        window.localStorage.setItem(THIS_TABLET_PRINTS_STORAGE_KEY, "true");
        const { result } = renderHook(() => useThisTabletPrints());

        act(() => setThisTabletPrints(false));

        expect(result.current[0]).toBe(false);
    });

    it("unsubscribes on unmount", () => {
        window.localStorage.setItem(THIS_TABLET_PRINTS_STORAGE_KEY, "true");
        const { result, unmount } = renderHook(() => useThisTabletPrints());
        unmount();

        // No update-after-unmount warning/throw, and the stored value still changes.
        setThisTabletPrints(false);

        expect(window.localStorage.getItem(THIS_TABLET_PRINTS_STORAGE_KEY)).toBe("false");
        expect(result.current[0]).toBe(true);
    });
});
