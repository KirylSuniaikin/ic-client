import { describe, it, expect, beforeEach, jest } from "@jest/globals";
import { act, renderHook } from "@testing-library/react";
import { fetchLearningHome } from "../api";
import { LearningApiError } from "../types";
import { makeHome } from "../learningFixtures.testutil";
import { useLearningHome } from "./useLearningHome";

jest.mock("../api");
const home = jest.mocked(fetchLearningHome);

beforeEach(() => {
    jest.resetAllMocks();
});

describe("useLearningHome refetch", () => {
    it("keeps the cached home when a refetch fails with a transient error", async () => {
        home.mockResolvedValueOnce(makeHome());
        const { result } = renderHook(() => useLearningHome("MINE"));
        await act(async () => undefined);
        home.mockRejectedValueOnce(new LearningApiError(500, "boom", null, "x"));

        await act(async () => result.current.reload());

        expect(result.current.home).not.toBeNull();
    });

    it("drops the cached home when the feature is turned off", async () => {
        home.mockResolvedValueOnce(makeHome());
        const { result } = renderHook(() => useLearningHome("MINE"));
        await act(async () => undefined);
        home.mockRejectedValueOnce(new LearningApiError(403, "feature_not_enabled", null, "x"));

        await act(async () => result.current.reload());

        expect(result.current.home).toBeNull();
        expect(result.current.error?.code).toBe("feature_not_enabled");
    });
});
