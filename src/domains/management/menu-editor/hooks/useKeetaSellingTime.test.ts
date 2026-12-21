import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import * as React from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import "../../../../shared/i18n";

import { useKeetaSellingTime } from "./useKeetaSellingTime";
import { fetchKeetaItemAvailableTime, setKeetaItemAvailableTime } from "../../../../shared/api/keeta";
import { KeetaApiError } from "../../keeta/types";
import type { KeetaAvailableTimeTO } from "../../keeta/types";
import { makeItemAvailableTime } from "../../keeta/keetaCatalogFixtures.testutil";

jest.mock("../../../../shared/api/keeta");

const mockFetch = jest.mocked(fetchKeetaItemAvailableTime);
const mockSet = jest.mocked(setKeetaItemAvailableTime);

const WEEKLY: KeetaAvailableTimeTO = { code: 1, values: ["09:00-17:00", "", "", "", "", "", ""] };

// A .ts file, so no JSX: the read-once assertion runs under StrictMode, whose effects run twice.
function strict({ children }: { children: React.ReactNode }): React.ReactElement {
    return React.createElement(React.StrictMode, null, children);
}

beforeEach(() => {
    mockFetch.mockResolvedValue(makeItemAvailableTime());
    mockSet.mockImplementation(async (groupId, availableTime) => makeItemAvailableTime({ groupId, availableTime }));
});

describe("useKeetaSellingTime", () => {
    it("reads the group once, StrictMode too, and is ready with the answer", async () => {
        const { result } = renderHook(() => useKeetaSellingTime(10), { wrapper: strict });

        expect(result.current.status).toBe("loading");
        await waitFor(() => expect(result.current.status).toBe("ready"));

        expect(mockFetch).toHaveBeenCalledTimes(1);
        expect(mockFetch).toHaveBeenCalledWith(10);
        expect(result.current.value).toEqual(makeItemAvailableTime());
        expect(result.current.error).toBeNull();
    });

    it("stays idle and asks nothing when there is no group", () => {
        const { result } = renderHook(() => useKeetaSellingTime(null), { wrapper: strict });

        expect(result.current.status).toBe("idle");
        expect(result.current.value).toBeNull();
        expect(mockFetch).not.toHaveBeenCalled();
    });

    it("gives the failure's message, and reads again on retry", async () => {
        mockFetch.mockRejectedValueOnce(new KeetaApiError("The menu item group 10 was not found", 404));
        const { result } = renderHook(() => useKeetaSellingTime(10));
        await waitFor(() => expect(result.current.status).toBe("error"));
        expect(result.current.error).toBe("The menu item group 10 was not found");

        act(() => result.current.retry());

        await waitFor(() => expect(result.current.status).toBe("ready"));
        expect(mockFetch).toHaveBeenCalledTimes(2);
        expect(result.current.error).toBeNull();
    });

    it("takes the answer of a save as the value", async () => {
        const { result } = renderHook(() => useKeetaSellingTime(10));
        await waitFor(() => expect(result.current.status).toBe("ready"));

        let answer: unknown;
        await act(async () => {
            answer = await result.current.save(WEEKLY);
        });

        expect(mockSet).toHaveBeenCalledWith(10, WEEKLY);
        expect(answer).toEqual(makeItemAvailableTime({ availableTime: WEEKLY }));
        expect(result.current.value?.availableTime).toEqual(WEEKLY);
    });

    it("rejects a refused save with the API error untouched and keeps the value", async () => {
        const refusal = new KeetaApiError("Monday has periods that overlap", 422);
        mockSet.mockRejectedValueOnce(refusal);
        const { result } = renderHook(() => useKeetaSellingTime(10));
        await waitFor(() => expect(result.current.status).toBe("ready"));

        let caught: unknown;
        await act(async () => {
            try {
                await result.current.save(WEEKLY);
            } catch (failure) {
                caught = failure;
            }
        });

        expect(caught).toBe(refusal);
        expect(result.current.value).toEqual(makeItemAvailableTime());
        expect(result.current.status).toBe("ready");
    });
});
