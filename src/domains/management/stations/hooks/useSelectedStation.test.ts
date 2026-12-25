import { describe, it, expect, beforeEach } from "@jest/globals";
import { renderHook, act } from "@testing-library/react";
import { STATION_STORAGE_KEY, useSelectedStation } from "./useSelectedStation";

describe("useSelectedStation", () => {
    beforeEach(() => {
        localStorage.clear();
    });

    it("defaults to DOUGH when nothing is stored", () => {
        const { result } = renderHook(() => useSelectedStation());

        expect(result.current[0]).toBe("DOUGH");
    });

    it("falls back to DOUGH for an invalid stored value", () => {
        localStorage.setItem(STATION_STORAGE_KEY, "OVEN");

        const { result } = renderHook(() => useSelectedStation());

        expect(result.current[0]).toBe("DOUGH");
    });

    it("restores a stored station", () => {
        localStorage.setItem(STATION_STORAGE_KEY, "PACKING");

        const { result } = renderHook(() => useSelectedStation());

        expect(result.current[0]).toBe("PACKING");
    });

    it("persists a new choice under kitchenStation and survives a remount", () => {
        const first = renderHook(() => useSelectedStation());

        act(() => first.result.current[1]("HANDOFF"));

        expect(first.result.current[0]).toBe("HANDOFF");
        expect(localStorage.getItem("kitchenStation")).toBe("HANDOFF");
        const second = renderHook(() => useSelectedStation());
        expect(second.result.current[0]).toBe("HANDOFF");
    });
});
