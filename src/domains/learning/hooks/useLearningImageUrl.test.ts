import { describe, it, expect, jest } from "@jest/globals";
import { act, renderHook, waitFor } from "@testing-library/react";
import { isDirectMediaUrl, useLearningImageUrl } from "./useLearningImageUrl";

const CDN = "https://media.ic-pizza.com/ic-pizza/learn/lessons/a/step-1.jpg";

describe("isDirectMediaUrl", () => {
    it.each([CDN, "http://localhost:9000/x.jpg", "HTTPS://media.ic-pizza.com/x.mp4"])("takes %s as it is", (path) => {
        expect(isDirectMediaUrl(path)).toBe(true);
    });

    it.each(["/api/platform/learning/images/abc", "ic-pizza/learn/x.jpg", ""])("treats %s as an API path", (path) => {
        expect(isDirectMediaUrl(path)).toBe(false);
    });
});

describe("useLearningImageUrl", () => {
    it("shows a CDN address directly, without a session fetch", () => {
        const fetchImage = jest.fn((_path: string): Promise<Blob> => Promise.resolve(new Blob()));

        const { result } = renderHook(() => useLearningImageUrl(CDN, fetchImage));

        expect(result.current.url).toBe(CDN);
        expect(fetchImage).not.toHaveBeenCalled();
    });

    it("drops a CDN address that fails to load, and takes the next one", () => {
        const fetchImage = jest.fn((_path: string): Promise<Blob> => Promise.resolve(new Blob()));
        const { result, rerender } = renderHook(({ path }) => useLearningImageUrl(path, fetchImage), {
            initialProps: { path: CDN },
        });

        act(() => result.current.onError());
        expect(result.current.url).toBeNull();

        rerender({ path: `${CDN}?v=2` });
        expect(result.current.url).toBe(`${CDN}?v=2`);
    });

    it("fetches an API path with the session and shows the object URL", async () => {
        const createObjectURL = jest.fn((_blob: Blob): string => "blob:lesson-picture");
        const revokeObjectURL = jest.fn((_url: string): void => undefined);
        Object.defineProperty(URL, "createObjectURL", { configurable: true, value: createObjectURL });
        Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: revokeObjectURL });
        const fetchImage = jest.fn((_path: string): Promise<Blob> => Promise.resolve(new Blob(["x"])));

        const { result, unmount } = renderHook(() => useLearningImageUrl("/api/platform/learning/images/abc", fetchImage));

        await waitFor(() => expect(result.current.url).toBe("blob:lesson-picture"));
        expect(fetchImage).toHaveBeenCalledWith("/api/platform/learning/images/abc");
        unmount();
        expect(revokeObjectURL).toHaveBeenCalledWith("blob:lesson-picture");
    });

    it("has no address without a path", () => {
        const fetchImage = jest.fn((_path: string): Promise<Blob> => Promise.resolve(new Blob()));

        const { result } = renderHook(() => useLearningImageUrl(null, fetchImage));

        expect(result.current.url).toBeNull();
        expect(fetchImage).not.toHaveBeenCalled();
    });
});
