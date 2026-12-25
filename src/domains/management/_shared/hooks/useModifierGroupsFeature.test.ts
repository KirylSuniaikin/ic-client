import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { renderHook, waitFor } from "@testing-library/react";
import { fetchModifierGroupsFeature } from "../../../../shared/api/staffModifiers";
import { KeetaApiError } from "../../keeta/types";
import { resetModifierGroupsFeature, useModifierGroupsFeature } from "./useModifierGroupsFeature";

jest.mock("../../../../shared/api/staffModifiers");

const mockFetch = jest.mocked(fetchModifierGroupsFeature);

beforeEach(() => {
    resetModifierGroupsFeature();
    // The failure path logs a warning on purpose.
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
});

describe("useModifierGroupsFeature", () => {
    it.each([true, false])("is loading, then answers enabled %s", async enabled => {
        mockFetch.mockResolvedValue({ enabled });

        const { result } = renderHook(() => useModifierGroupsFeature());

        expect(result.current).toEqual({ loading: true, enabled: false });
        await waitFor(() => expect(result.current).toEqual({ loading: false, enabled }));
    });

    it("requests nothing while inactive, and asks once it becomes active", async () => {
        mockFetch.mockResolvedValue({ enabled: true });
        const { result, rerender } = renderHook(({ active }) => useModifierGroupsFeature(active), { initialProps: { active: false } });

        expect(result.current).toEqual({ loading: false, enabled: false });
        expect(mockFetch).not.toHaveBeenCalled();

        rerender({ active: true });

        await waitFor(() => expect(result.current.enabled).toBe(true));
        expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it("asks once for two readers, and not again after an answer", async () => {
        mockFetch.mockResolvedValue({ enabled: true });
        const first = renderHook(() => useModifierGroupsFeature());
        const second = renderHook(() => useModifierGroupsFeature());

        await waitFor(() => expect(first.result.current.enabled).toBe(true));
        await waitFor(() => expect(second.result.current.enabled).toBe(true));
        const later = renderHook(() => useModifierGroupsFeature());

        expect(later.result.current).toEqual({ loading: false, enabled: true });
        expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it.each([
        ["a 404", new KeetaApiError("Not Found", 404, null, null)],
        ["a network error", new TypeError("Failed to fetch")],
    ])("behaves as off after %s", async (_label, error) => {
        mockFetch.mockRejectedValue(error);

        const { result } = renderHook(() => useModifierGroupsFeature());

        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.enabled).toBe(false);
    });

    it("does not keep a failure: the next reader asks again", async () => {
        mockFetch.mockRejectedValueOnce(new KeetaApiError("boom", 500, null, null)).mockResolvedValue({ enabled: true });
        const first = renderHook(() => useModifierGroupsFeature());
        await waitFor(() => expect(first.result.current.loading).toBe(false));
        first.unmount();

        const second = renderHook(() => useModifierGroupsFeature());

        expect(second.result.current).toEqual({ loading: true, enabled: false });
        await waitFor(() => expect(second.result.current.enabled).toBe(true));
        expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    // Screens pick their panels from the first answer, so it must not change under them.
    it("keeps a failed reader off after another reader succeeds", async () => {
        mockFetch.mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValue({ enabled: true });
        const first = renderHook(() => useModifierGroupsFeature());
        await waitFor(() => expect(first.result.current.loading).toBe(false));
        const second = renderHook(() => useModifierGroupsFeature());
        await waitFor(() => expect(second.result.current.enabled).toBe(true));

        first.rerender();

        expect(first.result.current).toEqual({ loading: false, enabled: false });
        const third = renderHook(() => useModifierGroupsFeature());
        expect(third.result.current).toEqual({ loading: false, enabled: true });
        expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    // The nav drawer stays mounted and only turns active while it is open.
    it("asks again when the same reader turns active again after a failure", async () => {
        mockFetch.mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValue({ enabled: true });
        const { result, rerender } = renderHook(({ active }) => useModifierGroupsFeature(active), { initialProps: { active: true } });
        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current.enabled).toBe(false);

        rerender({ active: false });
        rerender({ active: true });

        await waitFor(() => expect(result.current).toEqual({ loading: false, enabled: true }));
        expect(mockFetch).toHaveBeenCalledTimes(2);
    });
});
