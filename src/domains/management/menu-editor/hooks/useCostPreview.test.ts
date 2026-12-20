import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { StrictMode } from "react";
import { act, renderHook } from "@testing-library/react";
import "../../../../shared/i18n";

import { COST_PREVIEW_DEBOUNCE_MS, useCostPreview } from "./useCostPreview";
import type { UseCostPreviewResult } from "./useCostPreview";
import { previewMenuCost } from "../../../../shared/api/menuAdmin";
import { MenuAdminApiError } from "../types";
import type { CostPreviewRequest, CostPreviewResponse } from "../types";
import { makeCostLine, makeCostSummary } from "../menuEditorFixtures.testutil";

jest.mock("../../../../shared/api/menuAdmin");

const mockPreview = jest.mocked(previewMenuCost);

function requestWith(price: number | null, amount = 90): CostPreviewRequest {
    return { sizes: [{ key: "S", price, keetaPrice: 3.9, lines: [{ componentId: 7, amount }] }] };
}

/** An answer that can be told apart from another by its total cost. */
function answerWith(totalCost: number): CostPreviewResponse {
    return { sizes: [{ key: "S", lines: [makeCostLine()], summary: makeCostSummary({ totalCost }) }] };
}

interface Props {
    request: CostPreviewRequest | null;
    version: number;
}

function setup(request: CostPreviewRequest | null, version = 0) {
    return renderHook(({ request: asked, version: listVersion }: Props) => useCostPreview(asked, listVersion), {
        initialProps: { request, version },
    });
}

/** Like `setup`, but keeps what every render returned, so a test can look at a render that no effect has touched yet. */
function setupRecording(request: CostPreviewRequest | null) {
    const renders: UseCostPreviewResult[] = [];
    const initialProps: Props = { request, version: 0 };
    const view = renderHook(
        ({ request: asked, version: listVersion }: Props) => {
            const state = useCostPreview(asked, listVersion);
            renders.push(state);
            return state;
        },
        { initialProps }
    );
    return { ...view, renders };
}

async function advance(milliseconds: number): Promise<void> {
    await act(async () => {
        jest.advanceTimersByTime(milliseconds);
    });
}

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void; reject: (failure: unknown) => void } {
    let resolve: (value: T) => void = () => undefined;
    let reject: (failure: unknown) => void = () => undefined;
    const promise = new Promise<T>((settle, fail) => {
        resolve = settle;
        reject = fail;
    });
    return { promise, resolve, reject };
}

async function settle<T>(pending: { promise: Promise<T>; resolve: (value: T) => void }, value: T): Promise<void> {
    await act(async () => {
        pending.resolve(value);
        await pending.promise;
    });
}

/** Fails a request that is on its way, inside the act the update it causes needs. */
async function refuse<T>(pending: { promise: Promise<T>; reject: (failure: unknown) => void }, failure: unknown): Promise<void> {
    await act(async () => {
        pending.reject(failure);
        await pending.promise.catch(() => undefined);
    });
}

beforeEach(() => {
    jest.useFakeTimers();
    mockPreview.mockResolvedValue(answerWith(0.9));
});

afterEach(() => {
    jest.useRealTimers();
});

describe("useCostPreview: the delay", () => {
    it("asks nothing before the delay has passed, then asks once with the request", async () => {
        setup(requestWith(3.5));

        await advance(COST_PREVIEW_DEBOUNCE_MS - 1);
        expect(mockPreview).not.toHaveBeenCalled();
        await advance(1);

        expect(mockPreview).toHaveBeenCalledTimes(1);
        expect(mockPreview).toHaveBeenCalledWith(requestWith(3.5));
    });

    it("waits 400 ms, the delay the editor has promised", () => {
        expect(COST_PREVIEW_DEBOUNCE_MS).toBe(400);
    });

    it("asks once, with the latest request, when it changes twice within the delay", async () => {
        const { rerender } = setup(requestWith(3.5));
        await advance(150);
        rerender({ request: requestWith(3.6), version: 0 });
        await advance(150);
        rerender({ request: requestWith(3.7), version: 0 });

        await advance(COST_PREVIEW_DEBOUNCE_MS - 1);
        expect(mockPreview).not.toHaveBeenCalled();
        await advance(1);

        expect(mockPreview).toHaveBeenCalledTimes(1);
        expect(mockPreview).toHaveBeenCalledWith(requestWith(3.7));
    });

    it("counts the delay from the last change, however long the typing went on", async () => {
        const { rerender } = setup(requestWith(3.5));
        for (const price of [3.6, 3.7, 3.8, 3.9]) {
            await advance(300);
            rerender({ request: requestWith(price), version: 0 });
        }
        expect(mockPreview).not.toHaveBeenCalled();

        await advance(COST_PREVIEW_DEBOUNCE_MS);

        expect(mockPreview).toHaveBeenCalledTimes(1);
        expect(mockPreview).toHaveBeenCalledWith(requestWith(3.9));
    });

    it("does not start the delay again for a new object that says the same", async () => {
        const { rerender } = setup(requestWith(3.5));
        await advance(300);

        rerender({ request: requestWith(3.5), version: 0 });
        await advance(100);

        expect(mockPreview).toHaveBeenCalledTimes(1);
        await advance(COST_PREVIEW_DEBOUNCE_MS * 2);
        expect(mockPreview).toHaveBeenCalledTimes(1);
    });
});

describe("useCostPreview: the answer", () => {
    it("starts with nothing and says it is loading from the first moment a request is asked", () => {
        const { result } = setup(requestWith(3.5));

        expect(result.current.result).toBeNull();
        expect(result.current.loading).toBe(true);
        expect(result.current.error).toBeNull();
    });

    it("keeps loading through the delay and while the request is out, and stops when the answer lands", async () => {
        const pending = deferred<CostPreviewResponse>();
        mockPreview.mockReturnValue(pending.promise);
        const { result } = setup(requestWith(3.5));

        await advance(COST_PREVIEW_DEBOUNCE_MS - 1);
        expect(result.current.loading).toBe(true);
        await advance(1);
        expect(result.current.loading).toBe(true);
        await settle(pending, answerWith(0.9));

        expect(result.current.loading).toBe(false);
        expect(result.current.result).toEqual(answerWith(0.9));
        expect(result.current.error).toBeNull();
    });

    it("keeps the figures on screen, still loading, while the next answer is on its way", async () => {
        const { result, rerender } = setup(requestWith(3.5));
        await advance(COST_PREVIEW_DEBOUNCE_MS);
        expect(result.current.result).toEqual(answerWith(0.9));
        const next = deferred<CostPreviewResponse>();
        mockPreview.mockReturnValue(next.promise);

        rerender({ request: requestWith(3.6), version: 0 });
        expect(result.current.result).toEqual(answerWith(0.9));
        expect(result.current.loading).toBe(true);
        await advance(COST_PREVIEW_DEBOUNCE_MS);
        expect(result.current.result).toEqual(answerWith(0.9));
        expect(result.current.loading).toBe(true);
        await settle(next, answerWith(1.2));

        expect(result.current.result).toEqual(answerWith(1.2));
        expect(result.current.loading).toBe(false);
    });

    it("ignores an answer that arrives after the answer to a newer request", async () => {
        const first = deferred<CostPreviewResponse>();
        const second = deferred<CostPreviewResponse>();
        mockPreview.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
        const { result, rerender } = setup(requestWith(3.5));
        await advance(COST_PREVIEW_DEBOUNCE_MS);
        rerender({ request: requestWith(3.6), version: 0 });
        await advance(COST_PREVIEW_DEBOUNCE_MS);
        expect(mockPreview).toHaveBeenCalledTimes(2);

        await settle(second, answerWith(2));
        await settle(first, answerWith(1));

        expect(result.current.result).toEqual(answerWith(2));
        expect(result.current.loading).toBe(false);
    });

    it("ignores an answer to an earlier request that arrives while a newer one is out", async () => {
        const first = deferred<CostPreviewResponse>();
        const second = deferred<CostPreviewResponse>();
        mockPreview.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
        const { result, rerender } = setup(requestWith(3.5));
        await advance(COST_PREVIEW_DEBOUNCE_MS);
        rerender({ request: requestWith(3.6), version: 0 });
        await advance(COST_PREVIEW_DEBOUNCE_MS);

        await settle(first, answerWith(1));

        expect(result.current.result).toBeNull();
        expect(result.current.loading).toBe(true);
        await settle(second, answerWith(2));
        expect(result.current.result).toEqual(answerWith(2));
    });

    it("lets the answer to the latest request that was sent land, but keeps loading while a newer one waits out the delay", async () => {
        const first = deferred<CostPreviewResponse>();
        mockPreview.mockReturnValueOnce(first.promise);
        const { result, rerender } = setup(requestWith(3.5));
        await advance(COST_PREVIEW_DEBOUNCE_MS);
        rerender({ request: requestWith(3.6), version: 0 });

        await settle(first, answerWith(1));

        expect(result.current.result).toEqual(answerWith(1));
        expect(result.current.loading).toBe(true);
        await advance(COST_PREVIEW_DEBOUNCE_MS);
        expect(mockPreview).toHaveBeenCalledTimes(2);
        expect(result.current.loading).toBe(false);
    });

    it("asks again when the ingredient list changed under an unchanged request", async () => {
        const { rerender } = setup(requestWith(3.5), 0);
        await advance(COST_PREVIEW_DEBOUNCE_MS);
        expect(mockPreview).toHaveBeenCalledTimes(1);

        rerender({ request: requestWith(3.5), version: 1 });
        await advance(COST_PREVIEW_DEBOUNCE_MS);

        expect(mockPreview).toHaveBeenCalledTimes(2);
        expect(mockPreview.mock.calls[1][0]).toEqual(requestWith(3.5));
    });
});

describe("useCostPreview: nothing to cost", () => {
    it("asks nothing, shows nothing and is not loading for a null request", async () => {
        const { result } = setup(null);

        await advance(COST_PREVIEW_DEBOUNCE_MS * 3);

        expect(mockPreview).not.toHaveBeenCalled();
        expect(result.current).toMatchObject({ result: null, loading: false, error: null });
    });

    it("clears the figures at once when the request goes away, and asks nothing for it", async () => {
        const { result, rerender } = setup(requestWith(3.5));
        await advance(COST_PREVIEW_DEBOUNCE_MS);
        expect(result.current.result).not.toBeNull();

        rerender({ request: null, version: 0 });

        expect(result.current).toMatchObject({ result: null, loading: false, error: null });
        await advance(COST_PREVIEW_DEBOUNCE_MS * 3);
        expect(mockPreview).toHaveBeenCalledTimes(1);
    });

    it("shows no stale figures even in the very render after the request went away, before an effect has cleared them", async () => {
        const { renders, rerender } = setupRecording(requestWith(3.5));
        await advance(COST_PREVIEW_DEBOUNCE_MS);
        expect(renders[renders.length - 1].result).toEqual(answerWith(0.9));
        renders.length = 0;

        rerender({ request: null, version: 0 });

        expect(renders[0]).toMatchObject({ result: null, loading: false, error: null });
    });

    it("shows no stale error even in the very render after the request went away", async () => {
        mockPreview.mockRejectedValue(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));
        const { renders, rerender } = setupRecording(requestWith(3.5));
        await advance(COST_PREVIEW_DEBOUNCE_MS);
        expect(renders[renders.length - 1].error).toBe("Request failed (HTTP 500)");
        renders.length = 0;

        rerender({ request: null, version: 0 });

        expect(renders[0]).toMatchObject({ result: null, loading: false, error: null });
    });

    it("cancels a request that was still waiting out the delay", async () => {
        const { rerender } = setup(requestWith(3.5));
        await advance(200);

        rerender({ request: null, version: 0 });
        await advance(COST_PREVIEW_DEBOUNCE_MS * 2);

        expect(mockPreview).not.toHaveBeenCalled();
    });

    it("drops the answer to a request that was on its way when the request went away", async () => {
        const pending = deferred<CostPreviewResponse>();
        mockPreview.mockReturnValue(pending.promise);
        const { result, rerender } = setup(requestWith(3.5));
        await advance(COST_PREVIEW_DEBOUNCE_MS);

        rerender({ request: null, version: 0 });
        await settle(pending, answerWith(1));

        expect(result.current).toMatchObject({ result: null, loading: false });
    });

    it("does not let that late answer surface when another request comes: the new one starts from nothing", async () => {
        const late = deferred<CostPreviewResponse>();
        mockPreview.mockReturnValueOnce(late.promise);
        const { result, rerender } = setup(requestWith(3.5));
        await advance(COST_PREVIEW_DEBOUNCE_MS);
        rerender({ request: null, version: 0 });
        await settle(late, answerWith(1));
        mockPreview.mockReturnValue(new Promise(() => undefined));

        rerender({ request: requestWith(3.6), version: 0 });

        expect(result.current.result).toBeNull();
        expect(result.current.loading).toBe(true);
    });

    it("does not let a late failure surface when another request comes: the new one starts without an error", async () => {
        const late = deferred<CostPreviewResponse>();
        mockPreview.mockReturnValueOnce(late.promise);
        const { result, rerender } = setup(requestWith(3.5));
        await advance(COST_PREVIEW_DEBOUNCE_MS);
        rerender({ request: null, version: 0 });
        await refuse(late, new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));
        mockPreview.mockReturnValue(new Promise(() => undefined));

        rerender({ request: requestWith(3.6), version: 0 });

        expect(result.current).toMatchObject({ result: null, error: null, loading: true });
    });

    it("starts from nothing again when a request comes back: the old figures do not return", async () => {
        const { result, rerender } = setup(requestWith(3.5));
        await advance(COST_PREVIEW_DEBOUNCE_MS);
        rerender({ request: null, version: 0 });
        mockPreview.mockReturnValue(new Promise(() => undefined));

        rerender({ request: requestWith(3.5), version: 0 });

        expect(result.current.result).toBeNull();
        expect(result.current.loading).toBe(true);
    });
});

describe("useCostPreview: a failure", () => {
    it("shows the server's words and keeps the figures that were on screen", async () => {
        const { result, rerender } = setup(requestWith(3.5));
        await advance(COST_PREVIEW_DEBOUNCE_MS);
        mockPreview.mockRejectedValue(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));

        rerender({ request: requestWith(3.6), version: 0 });
        await advance(COST_PREVIEW_DEBOUNCE_MS);

        expect(result.current.error).toBe("Request failed (HTTP 500)");
        expect(result.current.result).toEqual(answerWith(0.9));
        expect(result.current.loading).toBe(false);
    });

    it("shows nothing but the error when the first request fails", async () => {
        mockPreview.mockRejectedValue(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));
        const { result } = setup(requestWith(3.5));

        await advance(COST_PREVIEW_DEBOUNCE_MS);

        expect(result.current).toMatchObject({ result: null, loading: false, error: "Request failed (HTTP 500)" });
    });

    it("ignores the failure of a request that a newer one has replaced, and lets the newer answer land clean", async () => {
        const first = deferred<CostPreviewResponse>();
        const second = deferred<CostPreviewResponse>();
        mockPreview.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
        const { result, rerender } = setup(requestWith(3.5));
        await advance(COST_PREVIEW_DEBOUNCE_MS);
        rerender({ request: requestWith(3.6), version: 0 });
        await advance(COST_PREVIEW_DEBOUNCE_MS);
        expect(mockPreview).toHaveBeenCalledTimes(2);

        await refuse(first, new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));

        expect(result.current.error).toBeNull();
        expect(result.current.loading).toBe(true);
        await settle(second, answerWith(2));
        expect(result.current).toMatchObject({ result: answerWith(2), error: null, loading: false });
    });

    it("falls back to the generic wording for a failure that carries none", async () => {
        mockPreview.mockRejectedValue(new Error(""));
        const { result } = setup(requestWith(3.5));

        await advance(COST_PREVIEW_DEBOUNCE_MS);

        expect(result.current.error).toBe("Request failed");
    });

    it("sends the current request at once on retry, and clears the error", async () => {
        mockPreview.mockRejectedValueOnce(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));
        const { result } = setup(requestWith(3.5));
        await advance(COST_PREVIEW_DEBOUNCE_MS);
        expect(result.current.error).not.toBeNull();
        expect(mockPreview).toHaveBeenCalledTimes(1);

        await act(async () => {
            result.current.retry();
        });

        expect(mockPreview).toHaveBeenCalledTimes(2);
        expect(mockPreview).toHaveBeenLastCalledWith(requestWith(3.5));
        expect(result.current).toMatchObject({ error: null, loading: false, result: answerWith(0.9) });
    });

    it("says it is loading again while a retry is out", async () => {
        mockPreview.mockRejectedValueOnce(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));
        const { result } = setup(requestWith(3.5));
        await advance(COST_PREVIEW_DEBOUNCE_MS);
        const pending = deferred<CostPreviewResponse>();
        mockPreview.mockReturnValue(pending.promise);

        act(() => result.current.retry());

        expect(result.current.loading).toBe(true);
        expect(result.current.error).toBeNull();
        await settle(pending, answerWith(1));
        expect(result.current.loading).toBe(false);
    });

    it("sends the request on retry without waiting out the delay, and not a second time after it", async () => {
        const { result } = setup(requestWith(3.5));
        await advance(100);

        await act(async () => {
            result.current.retry();
        });
        await advance(COST_PREVIEW_DEBOUNCE_MS * 2);

        expect(mockPreview).toHaveBeenCalledTimes(1);
    });

    it("does nothing on retry when there is nothing to cost", async () => {
        const { result } = setup(null);

        await act(async () => {
            result.current.retry();
        });

        expect(mockPreview).not.toHaveBeenCalled();
    });

    it("keeps the same retry function across renders, so a button holding it is not rebuilt", async () => {
        const { result, rerender } = setup(requestWith(3.5));
        const first = result.current.retry;

        rerender({ request: requestWith(3.6), version: 0 });
        await advance(COST_PREVIEW_DEBOUNCE_MS);

        expect(result.current.retry).toBe(first);
    });
});

// The app root renders under React.StrictMode, which mounts, unmounts and mounts again every component in development.
describe("useCostPreview: React.StrictMode", () => {
    it("asks once, and lets the answer land, although every effect runs twice", async () => {
        const { result } = renderHook(() => useCostPreview(requestWith(3.5), 0), { wrapper: StrictMode });

        await advance(COST_PREVIEW_DEBOUNCE_MS);

        expect(mockPreview).toHaveBeenCalledTimes(1);
        expect(result.current).toMatchObject({ result: answerWith(0.9), loading: false, error: null });
    });

    it("still drops the answer of a request that finishes after it really unmounted", async () => {
        const pending = deferred<CostPreviewResponse>();
        mockPreview.mockReturnValue(pending.promise);
        const errors = jest.spyOn(console, "error").mockImplementation(() => undefined);
        const { unmount } = renderHook(() => useCostPreview(requestWith(3.5), 0), { wrapper: StrictMode });
        await advance(COST_PREVIEW_DEBOUNCE_MS);

        unmount();
        await settle(pending, answerWith(1));

        expect(errors).not.toHaveBeenCalled();
        errors.mockRestore();
    });
});

describe("useCostPreview: the editor closing", () => {
    it("sends nothing for a request still waiting out the delay when it unmounts", async () => {
        const { unmount } = setup(requestWith(3.5));
        await advance(200);

        unmount();
        await advance(COST_PREVIEW_DEBOUNCE_MS * 2);

        expect(mockPreview).not.toHaveBeenCalled();
    });

    it("drops the answer of a request that finishes after it unmounted", async () => {
        const pending = deferred<CostPreviewResponse>();
        mockPreview.mockReturnValue(pending.promise);
        const errors = jest.spyOn(console, "error").mockImplementation(() => undefined);
        const { unmount } = setup(requestWith(3.5));
        await advance(COST_PREVIEW_DEBOUNCE_MS);

        unmount();
        await settle(pending, answerWith(1));

        expect(errors).not.toHaveBeenCalled();
        errors.mockRestore();
    });
});
