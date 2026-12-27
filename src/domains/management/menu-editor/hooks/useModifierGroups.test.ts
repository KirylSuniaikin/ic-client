import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import type React from "react";
import { createElement, StrictMode } from "react";
import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import "../../../../shared/i18n";

import { fetchModifierGroups, reorderModifierGroups } from "../../../../shared/api/modifierGroups";
import { MenuAdminApiError } from "../types";
import { makeModifierGroupSummary } from "../modifierGroupFixtures.testutil";
import { useModifierGroups } from "./useModifierGroups";

jest.mock("../../../../shared/api/modifierGroups");

const mockFetch = jest.mocked(fetchModifierGroups);
const mockReorder = jest.mocked(reorderModifierGroups);

const DOUGH = makeModifierGroupSummary({ id: 1, name: "Dough", priority: 10 });
const EXTRAS = makeModifierGroupSummary({ id: 3, name: "Extras", priority: 30 });
const DRIZZLES = makeModifierGroupSummary({ id: 4, name: "Drizzles", priority: 30 });
const OLD = makeModifierGroupSummary({ id: 9, name: "Old", priority: 90, archived: true });

function ids(rows: { id: number }[]): number[] {
    return rows.map(row => row.id);
}

beforeEach(() => {
    mockFetch.mockImplementation(async (includeArchived: boolean) => (includeArchived ? [OLD, DRIZZLES, EXTRAS, DOUGH] : [DRIZZLES, EXTRAS, DOUGH]));
});

describe("useModifierGroups: reading", () => {
    it("reads nothing until asked, then once, in priority then id order", async () => {
        const { result } = renderHook(() => useModifierGroups());
        expect(mockFetch).not.toHaveBeenCalled();
        expect(result.current.status).toBe("idle");

        act(() => result.current.ensureLoaded());
        act(() => result.current.ensureLoaded());

        await waitFor(() => expect(result.current.status).toBe("ready"));
        expect(mockFetch).toHaveBeenCalledTimes(1);
        expect(mockFetch).toHaveBeenCalledWith(false);
        expect(ids(result.current.groups)).toEqual([1, 3, 4]);
    });

    it("reads once when the asking effect runs twice under StrictMode", async () => {
        const wrapper = ({ children }: { children: ReactNode }): React.ReactElement => createElement(StrictMode, null, children);
        const { result } = renderHook(() => useModifierGroups(), { wrapper });

        act(() => result.current.ensureLoaded());
        act(() => result.current.ensureLoaded());

        await waitFor(() => expect(result.current.status).toBe("ready"));
        expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it("reads again with archived rows when the switch is turned on, keeping the rows meanwhile", async () => {
        const { result } = renderHook(() => useModifierGroups());
        act(() => result.current.ensureLoaded());
        await waitFor(() => expect(result.current.status).toBe("ready"));

        act(() => result.current.setIncludeArchived(true));

        expect(result.current.includeArchived).toBe(true);
        expect(ids(result.current.groups)).toEqual([1, 3, 4]);
        await waitFor(() => expect(ids(result.current.groups)).toEqual([1, 3, 4, 9]));
        expect(mockFetch).toHaveBeenLastCalledWith(true);
    });

    it("keeps the rows already read when a refresh fails, and shows the message", async () => {
        const { result } = renderHook(() => useModifierGroups());
        act(() => result.current.ensureLoaded());
        await waitFor(() => expect(result.current.status).toBe("ready"));
        mockFetch.mockRejectedValue(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));

        await act(() => result.current.reload());

        expect(result.current.status).toBe("error");
        expect(result.current.error).toBe("Request failed (HTTP 500)");
        expect(ids(result.current.groups)).toEqual([1, 3, 4]);
    });
});

describe("useModifierGroups: patch", () => {
    it("adds a new row and replaces an existing one, in order", async () => {
        const { result } = renderHook(() => useModifierGroups());
        act(() => result.current.ensureLoaded());
        await waitFor(() => expect(result.current.status).toBe("ready"));

        act(() => result.current.patch(makeModifierGroupSummary({ id: 7, name: "Sauces", priority: 20 })));
        act(() => result.current.patch({ ...EXTRAS, name: "Extras!" }));

        expect(ids(result.current.groups)).toEqual([1, 7, 3, 4]);
        expect(result.current.groups.find(group => group.id === 3)?.name).toBe("Extras!");
    });

    it("removes an archived row from a list that hides archived rows, and keeps it in one that shows them", async () => {
        const { result } = renderHook(() => useModifierGroups());
        act(() => result.current.ensureLoaded());
        await waitFor(() => expect(result.current.status).toBe("ready"));

        act(() => result.current.patch({ ...EXTRAS, archived: true }));
        expect(ids(result.current.groups)).toEqual([1, 4]);

        act(() => result.current.setIncludeArchived(true));
        await waitFor(() => expect(ids(result.current.groups)).toEqual([1, 3, 4, 9]));
        act(() => result.current.patch({ ...DOUGH, archived: true }));
        expect(result.current.groups.find(group => group.id === 1)?.archived).toBe(true);
    });
});

describe("useModifierGroups: reorder", () => {
    it("shows the server's order", async () => {
        const { result } = renderHook(() => useModifierGroups());
        act(() => result.current.ensureLoaded());
        await waitFor(() => expect(result.current.status).toBe("ready"));
        mockReorder.mockResolvedValue([
            { ...EXTRAS, priority: 10 },
            { ...DOUGH, priority: 20 },
            { ...DRIZZLES, priority: 30 },
        ]);

        await act(() => result.current.reorder([3, 1, 4]));

        expect(mockReorder).toHaveBeenCalledWith([3, 1, 4]);
        expect(ids(result.current.groups)).toEqual([3, 1, 4]);
    });

    it("rejects with the refusal and reads the list again on STALE_LIST", async () => {
        const { result } = renderHook(() => useModifierGroups());
        act(() => result.current.ensureLoaded());
        await waitFor(() => expect(result.current.status).toBe("ready"));
        const refusal = new MenuAdminApiError(409, "STALE_LIST", "The list changed");
        mockReorder.mockRejectedValue(refusal);

        await act(async () => {
            await expect(result.current.reorder([3, 1, 4])).rejects.toBe(refusal);
        });

        await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(2));
    });

    it("rejects without reading again on any other refusal", async () => {
        const { result } = renderHook(() => useModifierGroups());
        act(() => result.current.ensureLoaded());
        await waitFor(() => expect(result.current.status).toBe("ready"));
        mockReorder.mockRejectedValue(new MenuAdminApiError(422, "INVALID", "Not every group"));

        await act(async () => {
            await expect(result.current.reorder([3, 1])).rejects.toBeInstanceOf(MenuAdminApiError);
        });

        expect(mockFetch).toHaveBeenCalledTimes(1);
    });
});
