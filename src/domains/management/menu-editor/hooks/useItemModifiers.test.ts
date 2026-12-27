import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import type React from "react";
import { createElement, StrictMode } from "react";
import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import "../../../../shared/i18n";

import { fetchItemModifiers, fetchModifierGroups, previewItemModifiersUpdate, updateItemModifiers } from "../../../../shared/api/modifierGroups";
import { CONVERTED_GROUPS, makeDryRun, makeItemModifiers } from "../modifierGroupFixtures.testutil";
import { MenuAdminApiError } from "../types";
import { useItemModifiers } from "./useItemModifiers";

jest.mock("../../../../shared/api/modifierGroups");

const mockFetch = jest.mocked(fetchItemModifiers);
const mockGroups = jest.mocked(fetchModifierGroups);
const mockPreview = jest.mocked(previewItemModifiersUpdate);
const mockUpdate = jest.mocked(updateItemModifiers);

beforeEach(() => {
    jest.resetAllMocks();
    mockFetch.mockResolvedValue(makeItemModifiers());
    mockGroups.mockResolvedValue(CONVERTED_GROUPS);
});

describe("useItemModifiers", () => {
    it("reads the item once on mount, with no branch", async () => {
        const { result } = renderHook(() => useItemModifiers(10));

        await waitFor(() => expect(result.current.status).toBe("ready"));
        expect(mockFetch).toHaveBeenCalledTimes(1);
        expect(mockFetch).toHaveBeenCalledWith(10);
        expect(result.current.data?.name).toBe("Pepperoni");
    });

    it("reads once under StrictMode", async () => {
        const wrapper = ({ children }: { children: ReactNode }): React.ReactElement => createElement(StrictMode, null, children);
        const { result } = renderHook(() => useItemModifiers(10), { wrapper });

        await waitFor(() => expect(result.current.status).toBe("ready"));
        expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it("shows the server's message on a failed read, and reads again on reload", async () => {
        mockFetch.mockRejectedValueOnce(new MenuAdminApiError(500, null, "Item read is down"));
        const { result } = renderHook(() => useItemModifiers(10));

        await waitFor(() => expect(result.current.status).toBe("error"));
        expect(result.current.error).toBe("Item read is down");
        expect(result.current.data).toBeNull();

        await act(async () => {
            await result.current.reload();
        });

        expect(result.current.status).toBe("ready");
        expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it("reads the group list only when asked, and only once", async () => {
        const { result } = renderHook(() => useItemModifiers(10));
        await waitFor(() => expect(result.current.status).toBe("ready"));
        expect(mockGroups).not.toHaveBeenCalled();

        await act(async () => {
            await Promise.all([result.current.ensureGroups(), result.current.ensureGroups()]);
        });

        expect(mockGroups).toHaveBeenCalledTimes(1);
        expect(mockGroups).toHaveBeenCalledWith(false);
        expect(result.current.groups).toHaveLength(5);
    });

    it("keeps the refusal of a failed group list and reads again when asked again", async () => {
        mockGroups.mockRejectedValueOnce(new MenuAdminApiError(500, null, "Groups are down"));
        const { result } = renderHook(() => useItemModifiers(10));
        await waitFor(() => expect(result.current.status).toBe("ready"));

        let first: unknown = "unset";
        await act(async () => {
            first = await result.current.ensureGroups();
        });
        expect(first).toBeNull();
        expect(result.current.groupsError).toBe("Groups are down");

        await act(async () => {
            await result.current.ensureGroups();
        });
        expect(result.current.groups).toHaveLength(5);
        expect(result.current.groupsError).toBeNull();
    });

    it("previews and saves through the item's id, and keeps the answer of a save", async () => {
        const answer = makeItemModifiers({ name: "Pepperoni saved" });
        mockPreview.mockResolvedValue(makeDryRun());
        mockUpdate.mockResolvedValue(answer);
        const { result } = renderHook(() => useItemModifiers(10));
        await waitFor(() => expect(result.current.status).toBe("ready"));
        const request = { overrides: [], itemGroupIds: [3] };

        await act(async () => {
            await result.current.preview(request);
            await result.current.save(request);
        });

        expect(mockPreview).toHaveBeenCalledWith(10, request);
        expect(mockUpdate).toHaveBeenCalledWith(10, request);
        expect(result.current.data?.name).toBe("Pepperoni saved");
    });
});
