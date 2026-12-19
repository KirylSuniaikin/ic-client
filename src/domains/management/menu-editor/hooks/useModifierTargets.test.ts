import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import type React from "react";
import { createElement, StrictMode } from "react";
import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import "../../../../shared/i18n";

import { fetchModifierTargets } from "../../../../shared/api/modifierGroups";
import { MenuAdminApiError } from "../types";
import { makeModifierTargets } from "../modifierGroupFixtures.testutil";
import { useModifierTargets } from "./useModifierTargets";

jest.mock("../../../../shared/api/modifierGroups");

const mockFetch = jest.mocked(fetchModifierTargets);

beforeEach(() => {
    mockFetch.mockReset();
    mockFetch.mockResolvedValue(makeModifierTargets());
});

describe("useModifierTargets", () => {
    it("reads nothing until asked, then once", async () => {
        const { result } = renderHook(() => useModifierTargets());
        expect(mockFetch).not.toHaveBeenCalled();
        expect(result.current.status).toBe("idle");

        act(() => result.current.ensureLoaded());
        act(() => result.current.ensureLoaded());

        await waitFor(() => expect(result.current.status).toBe("ready"));
        expect(mockFetch).toHaveBeenCalledTimes(1);
        expect(result.current.targets?.categories).toHaveLength(2);
    });

    it("reads once when the asking effect runs twice under StrictMode", async () => {
        const wrapper = ({ children }: { children: ReactNode }): React.ReactElement => createElement(StrictMode, null, children);
        const { result } = renderHook(() => useModifierTargets(), { wrapper });

        act(() => result.current.ensureLoaded());
        act(() => result.current.ensureLoaded());

        await waitFor(() => expect(result.current.status).toBe("ready"));
        expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it("shows the server's message when the read fails, and reads again on reload", async () => {
        mockFetch.mockRejectedValueOnce(new MenuAdminApiError(500, null, "Targets are down"));
        const { result } = renderHook(() => useModifierTargets());
        act(() => result.current.ensureLoaded());
        await waitFor(() => expect(result.current.status).toBe("error"));
        expect(result.current.error).toBe("Targets are down");
        expect(result.current.targets).toBeNull();

        await act(async () => {
            await result.current.reload();
        });

        expect(result.current.status).toBe("ready");
        expect(result.current.error).toBeNull();
        expect(result.current.targets).not.toBeNull();
        expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it("does not read again after a failure when asked to ensure loaded", async () => {
        mockFetch.mockRejectedValueOnce(new Error("down"));
        const { result } = renderHook(() => useModifierTargets());
        act(() => result.current.ensureLoaded());
        await waitFor(() => expect(result.current.status).toBe("error"));

        act(() => result.current.ensureLoaded());

        expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it("keeps the targets already read when a later read fails", async () => {
        const { result } = renderHook(() => useModifierTargets());
        act(() => result.current.ensureLoaded());
        await waitFor(() => expect(result.current.status).toBe("ready"));
        mockFetch.mockRejectedValueOnce(new Error("down"));

        await act(async () => {
            await result.current.reload();
        });

        expect(result.current.status).toBe("error");
        expect(result.current.targets).not.toBeNull();
    });

    it("sets nothing after unmount", async () => {
        const errors = jest.spyOn(console, "error").mockImplementation(() => undefined);
        let release: (value: ReturnType<typeof makeModifierTargets>) => void = () => undefined;
        mockFetch.mockReturnValueOnce(new Promise(resolve => (release = resolve)));
        const { result, unmount } = renderHook(() => useModifierTargets());
        act(() => result.current.ensureLoaded());

        unmount();
        await act(async () => {
            release(makeModifierTargets());
        });

        expect(errors).not.toHaveBeenCalled();
        errors.mockRestore();
    });
});
