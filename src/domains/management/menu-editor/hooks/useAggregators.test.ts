import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import { createElement, StrictMode, useEffect } from "react";
import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { RenderHookResult } from "@testing-library/react";
import i18n from "../../../../shared/i18n";

import { useAggregators } from "./useAggregators";
import type { UseAggregatorsResult } from "./useAggregators";
import { dryRunKeeta, fetchAggregators, pushKeeta } from "../../../../shared/api/menuAdmin";
import { MenuAdminApiError } from "../types";
import type { AggregatorsTO } from "../types";
import type { KeetaSyncOutcome, KeetaSyncReportTO } from "../../keeta/types";
import { makeAggregatorShop, makeAggregators } from "../menuEditorFixtures.testutil";
import { makeIssue, makeSyncReport } from "../../keeta/keetaFixtures.testutil";

jest.mock("../../../../shared/api/menuAdmin");

const mockFetchAggregators = jest.mocked(fetchAggregators);
const mockDryRunKeeta = jest.mocked(dryRunKeeta);
const mockPushKeeta = jest.mocked(pushKeeta);

type View = RenderHookResult<UseAggregatorsResult, unknown>;

const SHOP_101 = makeAggregatorShop();
const SHOP_202 = makeAggregatorShop({ shopId: 202, shopName: "IC Pizza Riffa", branchId: "branch-b", branchName: "Riffa" });
const BOTH_SHOPS = makeAggregators({ shops: [SHOP_101, SHOP_202] });

/** A DRY_RUN that is valid and has no errors: the one answer that lets a store be sent. */
const CLEAN = makeSyncReport();
/** A DRY_RUN with errors: it opens the review, but never lets the store be sent. */
const INVALID = makeSyncReport({ valid: false, errors: [makeIssue(), makeIssue({ code: "EMPTY_GROUP", openItemCode: "grp-3" })] });
const SUBMITTED = makeSyncReport({ outcome: "SUBMITTED", taskId: 777, payload: null });
const NOT_MAPPED = makeSyncReport({ outcome: "SHOP_NOT_MAPPED", valid: false, counts: null });

/** What a push can be answered with besides SUBMITTED. */
const PUSH_REFUSALS: KeetaSyncOutcome[] = ["DISABLED", "INVALID", "KEETA_REJECTED", "KEETA_UNREACHABLE", "SHOP_NOT_MAPPED", "BUSY"];

/** What a dry run can be refused with besides SHOP_NOT_MAPPED (tested on its own); DISABLED is a push answer only. */
const CHECK_REFUSALS: KeetaSyncOutcome[] = [
    "BUSY",
    "SHOP_REMOVED",
    "SHOP_NOT_FOUND",
    "BRANCH_NOT_FOUND",
    "NO_ACTIVE_TOKEN",
    "INVALID",
    "KEETA_REJECTED",
    "KEETA_UNREACHABLE",
];

const STABLE_ACTIONS: Array<keyof UseAggregatorsResult> = [
    "ensureLoaded",
    "reload",
    "checkMenu",
    "closeReview",
    "askToSend",
    "cancelSend",
    "confirmSend",
];

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void; reject: (failure: unknown) => void } {
    let resolve: (value: T) => void = () => undefined;
    let reject: (failure: unknown) => void = () => undefined;
    const promise = new Promise<T>((settle, fail) => {
        resolve = settle;
        reject = fail;
    });
    return { promise, resolve, reject };
}

/** The hook with the overview read, as the section leaves it once its card has opened. */
async function renderLoaded(): Promise<View> {
    const view = renderHook(() => useAggregators());
    act(() => view.result.current.ensureLoaded());
    await waitFor(() => expect(view.result.current.status).toBe("ready"));
    return view;
}

/** The hook with one store checked (clean, unless a test set another answer), so the owner may ask to send it. */
async function renderChecked(shopId = 101): Promise<View> {
    const view = await renderLoaded();
    await act(async () => view.result.current.checkMenu(shopId));
    return view;
}

/** The hook with the confirm open for a store whose check was clean. */
async function renderAsking(shopId = 101): Promise<View> {
    const view = await renderChecked(shopId);
    act(() => view.result.current.askToSend(shopId));
    return view;
}

function shopIds(aggregators: UseAggregatorsResult): number[] {
    return (aggregators.overview?.shops ?? []).map(shop => shop.shopId);
}

beforeEach(() => {
    mockFetchAggregators.mockResolvedValue(BOTH_SHOPS);
    mockDryRunKeeta.mockResolvedValue(CLEAN);
    mockPushKeeta.mockResolvedValue(SUBMITTED);
});

afterEach(() => {
    jest.restoreAllMocks();
});

describe("useAggregators: reading the overview", () => {
    it("requests nothing until the section asks", () => {
        const { result } = renderHook(() => useAggregators());

        expect(result.current.status).toBe("idle");
        expect(result.current.overview).toBeNull();
        expect(result.current.error).toBeNull();
        expect(result.current.working).toBeNull();
        expect(result.current.answers).toEqual({});
        expect(result.current.reviewShopId).toBeNull();
        expect(result.current.confirmShopId).toBeNull();
        expect(result.current.sendError).toBeNull();
        expect(mockFetchAggregators).not.toHaveBeenCalled();
        expect(mockDryRunKeeta).not.toHaveBeenCalled();
        expect(mockPushKeeta).not.toHaveBeenCalled();
    });

    it("reads the overview when asked, and holds it as the server gave it", async () => {
        const { result } = await renderLoaded();

        expect(mockFetchAggregators).toHaveBeenCalledTimes(1);
        expect(result.current.overview).toEqual(BOTH_SHOPS);
        expect(shopIds(result.current)).toEqual([101, 202]);
        expect(result.current.error).toBeNull();
    });

    it("shows the status loading, and no overview, while the first read is out", async () => {
        const read = deferred<AggregatorsTO>();
        mockFetchAggregators.mockReturnValue(read.promise);
        const { result } = renderHook(() => useAggregators());

        act(() => result.current.ensureLoaded());

        expect(result.current.status).toBe("loading");
        expect(result.current.overview).toBeNull();
        await act(async () => read.resolve(BOTH_SHOPS));
        expect(result.current.status).toBe("ready");
        expect(result.current.overview).toEqual(BOTH_SHOPS);
    });

    it("reads once however often it is asked", async () => {
        const { result } = renderHook(() => useAggregators());

        act(() => {
            result.current.ensureLoaded();
            result.current.ensureLoaded();
        });
        await waitFor(() => expect(result.current.status).toBe("ready"));
        act(() => result.current.ensureLoaded());

        expect(mockFetchAggregators).toHaveBeenCalledTimes(1);
    });

    it("reads once when an effect that asks runs twice, as StrictMode makes it", async () => {
        const view = renderHook(
            () => {
                const aggregators = useAggregators();
                const { ensureLoaded } = aggregators;
                useEffect(() => {
                    ensureLoaded();
                }, [ensureLoaded]);
                return aggregators;
            },
            { wrapper: ({ children }: { children: ReactNode }) => createElement(StrictMode, null, children) }
        );

        await waitFor(() => expect(view.result.current.status).toBe("ready"));

        expect(mockFetchAggregators).toHaveBeenCalledTimes(1);
        // The read started before StrictMode's simulated unmount still lands after its remount.
        expect(view.result.current.overview).toEqual(BOTH_SHOPS);
    });

    it("reads again on reload, keeping the stores on screen meanwhile", async () => {
        const { result } = await renderLoaded();
        const second = deferred<AggregatorsTO>();
        mockFetchAggregators.mockReturnValue(second.promise);

        let reloading: Promise<void> = Promise.resolve();
        act(() => {
            reloading = result.current.reload();
        });

        expect(result.current.status).toBe("loading");
        expect(shopIds(result.current)).toEqual([101, 202]);
        await act(async () => {
            second.resolve(makeAggregators({ shops: [SHOP_202] }));
            await reloading;
        });
        expect(shopIds(result.current)).toEqual([202]);
        expect(result.current.status).toBe("ready");
        expect(mockFetchAggregators).toHaveBeenCalledTimes(2);
    });

    it("sets the error and keeps the stores when a read fails", async () => {
        const { result } = await renderLoaded();
        mockFetchAggregators.mockRejectedValue(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));

        await act(async () => result.current.reload());

        expect(result.current.status).toBe("error");
        expect(result.current.error).toBe("Request failed (HTTP 500)");
        expect(shopIds(result.current)).toEqual([101, 202]);
    });

    it("shows the words of a first read that fails, with no overview", async () => {
        mockFetchAggregators.mockRejectedValue(new MenuAdminApiError(403, null, "Forbidden"));
        const { result } = renderHook(() => useAggregators());

        act(() => result.current.ensureLoaded());
        await waitFor(() => expect(result.current.status).toBe("error"));

        expect(result.current.error).toBe("Forbidden");
        expect(result.current.overview).toBeNull();
    });

    it("does not read again for ensureLoaded after a failed first read, only on reload, which clears the error", async () => {
        mockFetchAggregators.mockRejectedValueOnce(new Error("Failed to fetch"));
        const { result } = renderHook(() => useAggregators());
        act(() => result.current.ensureLoaded());
        await waitFor(() => expect(result.current.status).toBe("error"));
        expect(result.current.error).toBe("Failed to fetch");

        act(() => result.current.ensureLoaded());
        expect(mockFetchAggregators).toHaveBeenCalledTimes(1);
        await act(async () => result.current.reload());

        expect(result.current.status).toBe("ready");
        expect(result.current.error).toBeNull();
        expect(shopIds(result.current)).toEqual([101, 202]);
    });

    it("clears the error as soon as a new read starts", async () => {
        mockFetchAggregators.mockRejectedValueOnce(new Error("Failed to fetch"));
        const { result } = renderHook(() => useAggregators());
        act(() => result.current.ensureLoaded());
        await waitFor(() => expect(result.current.error).toBe("Failed to fetch"));
        const second = deferred<AggregatorsTO>();
        mockFetchAggregators.mockReturnValue(second.promise);

        act(() => {
            void result.current.reload();
        });

        expect(result.current.status).toBe("loading");
        expect(result.current.error).toBeNull();
        await act(async () => second.resolve(BOTH_SHOPS));
    });

    it("words a failure that carries no message with the shared fallback", async () => {
        mockFetchAggregators.mockRejectedValue(new Error(""));
        const { result } = renderHook(() => useAggregators());

        await act(async () => result.current.reload());

        expect(result.current.error).toBe("Request failed");
    });

    it("drops the answer of an earlier read that lands after a later one", async () => {
        const slow = deferred<AggregatorsTO>();
        mockFetchAggregators.mockReturnValueOnce(slow.promise);
        mockFetchAggregators.mockResolvedValueOnce(makeAggregators({ shops: [SHOP_202] }));
        const { result } = renderHook(() => useAggregators());
        act(() => result.current.ensureLoaded());
        await act(async () => result.current.reload());
        expect(shopIds(result.current)).toEqual([202]);

        await act(async () => slow.resolve(BOTH_SHOPS));

        expect(shopIds(result.current)).toEqual([202]);
        expect(result.current.status).toBe("ready");
    });

    it("drops the failure of an earlier read that lands after a later one", async () => {
        const slow = deferred<AggregatorsTO>();
        mockFetchAggregators.mockReturnValueOnce(slow.promise);
        mockFetchAggregators.mockResolvedValueOnce(makeAggregators({ shops: [SHOP_202] }));
        const { result } = renderHook(() => useAggregators());
        act(() => result.current.ensureLoaded());
        await act(async () => result.current.reload());

        await act(async () => slow.reject(new Error("Failed to fetch")));

        expect(result.current.error).toBeNull();
        expect(result.current.status).toBe("ready");
        expect(shopIds(result.current)).toEqual([202]);
    });

    it("ignores an answer that lands after the hook is gone", async () => {
        const consoleError = jest.spyOn(console, "error").mockImplementation(() => undefined);
        const read = deferred<AggregatorsTO>();
        mockFetchAggregators.mockReturnValue(read.promise);
        const { result, unmount } = renderHook(() => useAggregators());
        act(() => result.current.ensureLoaded());
        unmount();

        await act(async () => read.resolve(BOTH_SHOPS));

        expect(consoleError).not.toHaveBeenCalled();
    });

    it("ignores a failure that lands after the hook is gone", async () => {
        const consoleError = jest.spyOn(console, "error").mockImplementation(() => undefined);
        const read = deferred<AggregatorsTO>();
        mockFetchAggregators.mockReturnValue(read.promise);
        const { result, unmount } = renderHook(() => useAggregators());
        act(() => result.current.ensureLoaded());
        unmount();

        await act(async () => read.reject(new Error("Failed to fetch")));

        expect(consoleError).not.toHaveBeenCalled();
    });
});

describe("useAggregators: checking a store", () => {
    it("runs a dry run of that store, by its id", async () => {
        const { result } = await renderLoaded();

        await act(async () => result.current.checkMenu(101));

        expect(mockDryRunKeeta).toHaveBeenCalledTimes(1);
        expect(mockDryRunKeeta).toHaveBeenCalledWith({ shopId: 101 });
        expect(mockPushKeeta).not.toHaveBeenCalled();
    });

    it("stores a DRY_RUN as the store's check and opens the review for that store", async () => {
        const { result } = await renderLoaded();

        await act(async () => result.current.checkMenu(101));

        expect(result.current.answers[101]).toEqual({ check: CLEAN, push: null, error: null });
        expect(result.current.reviewShopId).toBe(101);
        expect(result.current.working).toBeNull();
    });

    it("opens the review for a DRY_RUN that found errors too, since the owner reads them there", async () => {
        mockDryRunKeeta.mockResolvedValue(INVALID);
        const { result } = await renderLoaded();

        await act(async () => result.current.checkMenu(101));

        expect(result.current.answers[101].check).toEqual(INVALID);
        expect(result.current.reviewShopId).toBe(101);
    });

    it("stores a refusal as the check and opens no review", async () => {
        mockDryRunKeeta.mockResolvedValue(NOT_MAPPED);
        const { result } = await renderLoaded();

        await act(async () => result.current.checkMenu(101));

        expect(result.current.answers[101]).toEqual({ check: NOT_MAPPED, push: null, error: null });
        expect(result.current.reviewShopId).toBeNull();
        expect(result.current.working).toBeNull();
    });

    it.each(CHECK_REFUSALS)("stores a check refused with %s as the check, opens no review and keeps the store from being sent", async outcome => {
        // Listing an error makes it no review either: INVALID and Keeta's refusals carry errors, and only a DRY_RUN opens the review.
        const refusal = makeSyncReport({ outcome, valid: false, counts: null, errors: [makeIssue({ code: outcome, openItemCode: null })] });
        mockDryRunKeeta.mockResolvedValue(refusal);
        const { result } = await renderLoaded();

        await act(async () => result.current.checkMenu(101));

        expect(result.current.answers[101]).toEqual({ check: refusal, push: null, error: null });
        expect(result.current.reviewShopId).toBeNull();
        expect(result.current.working).toBeNull();
        act(() => result.current.askToSend(101));
        expect(result.current.confirmShopId).toBeNull();
    });

    it("stores a check that fails outright as the store's error, in the server's words", async () => {
        mockDryRunKeeta.mockRejectedValue(new MenuAdminApiError(400, null, "Give a shopId or a branchId"));
        const { result } = await renderLoaded();

        await act(async () => result.current.checkMenu(101));

        expect(result.current.answers[101]).toEqual({ check: null, push: null, error: "Give a shopId or a branchId" });
        expect(result.current.reviewShopId).toBeNull();
        expect(result.current.working).toBeNull();
    });

    it("words a check that fails with no message with the shared fallback", async () => {
        mockDryRunKeeta.mockRejectedValue(new Error(""));
        const { result } = await renderLoaded();

        await act(async () => result.current.checkMenu(101));

        expect(result.current.answers[101].error).toBe("Request failed");
    });

    it("says which store is being checked while the request is out, and frees the section after", async () => {
        const check = deferred<KeetaSyncReportTO>();
        mockDryRunKeeta.mockReturnValue(check.promise);
        const { result } = await renderLoaded();

        let checking: Promise<void> = Promise.resolve();
        act(() => {
            checking = result.current.checkMenu(202);
        });

        expect(result.current.working).toEqual({ shopId: 202, work: "check" });
        await act(async () => {
            check.resolve(CLEAN);
            await checking;
        });
        expect(result.current.working).toBeNull();
    });

    it("sends one request when the same store is checked twice before React renders", async () => {
        const check = deferred<KeetaSyncReportTO>();
        mockDryRunKeeta.mockReturnValue(check.promise);
        const { result } = await renderLoaded();

        act(() => {
            void result.current.checkMenu(101);
            void result.current.checkMenu(101);
        });

        expect(mockDryRunKeeta).toHaveBeenCalledTimes(1);
        await act(async () => check.resolve(CLEAN));
    });

    it("sends nothing for another store while a check is out: one request at a time for the whole section", async () => {
        const check = deferred<KeetaSyncReportTO>();
        mockDryRunKeeta.mockReturnValue(check.promise);
        const { result } = await renderLoaded();
        act(() => {
            void result.current.checkMenu(101);
        });

        await act(async () => result.current.checkMenu(202));

        expect(mockDryRunKeeta).toHaveBeenCalledTimes(1);
        expect(mockDryRunKeeta).toHaveBeenCalledWith({ shopId: 101 });
        expect(result.current.answers[202]).toBeUndefined();
        await act(async () => check.resolve(CLEAN));
    });

    it("sends nothing while a push is out: a push and a check share the one request at a time", async () => {
        const push = deferred<KeetaSyncReportTO>();
        mockPushKeeta.mockReturnValue(push.promise);
        const { result } = await renderAsking(101);
        act(() => {
            void result.current.confirmSend();
        });

        await act(async () => result.current.checkMenu(202));

        expect(mockDryRunKeeta).toHaveBeenCalledTimes(1);
        expect(result.current.answers[202]).toBeUndefined();
        expect(result.current.working).toEqual({ shopId: 101, work: "send" });
        await act(async () => push.resolve(SUBMITTED));
    });

    it("can check again once the request is done, and shows the newest answer", async () => {
        const { result } = await renderLoaded();
        await act(async () => result.current.checkMenu(101));
        mockDryRunKeeta.mockResolvedValue(INVALID);

        await act(async () => result.current.checkMenu(101));

        expect(mockDryRunKeeta).toHaveBeenCalledTimes(2);
        expect(result.current.answers[101].check).toEqual(INVALID);
    });

    it("clears that store's earlier check, push answer and error the moment a new check starts, and closes the review", async () => {
        const { result } = await renderChecked();
        expect(result.current.reviewShopId).toBe(101);
        const check = deferred<KeetaSyncReportTO>();
        mockDryRunKeeta.mockReturnValue(check.promise);

        act(() => {
            void result.current.checkMenu(101);
        });

        expect(result.current.answers[101]).toEqual({ check: null, push: null, error: null });
        expect(result.current.reviewShopId).toBeNull();
        await act(async () => check.resolve(CLEAN));
    });

    it("clears a push answer when the store is checked again", async () => {
        const { result } = await renderAsking();
        await act(async () => result.current.confirmSend());
        expect(result.current.answers[101].push).toEqual(SUBMITTED);

        await act(async () => result.current.checkMenu(101));

        expect(result.current.answers[101]).toEqual({ check: CLEAN, push: null, error: null });
    });

    it("clears an error when the store is checked again", async () => {
        mockDryRunKeeta.mockRejectedValueOnce(new Error("Failed to fetch"));
        const { result } = await renderLoaded();
        await act(async () => result.current.checkMenu(101));
        expect(result.current.answers[101].error).toBe("Failed to fetch");

        await act(async () => result.current.checkMenu(101));

        expect(result.current.answers[101]).toEqual({ check: CLEAN, push: null, error: null });
    });

    it("leaves another store's answers alone", async () => {
        const { result } = await renderChecked(101);
        mockDryRunKeeta.mockResolvedValue(NOT_MAPPED);

        await act(async () => result.current.checkMenu(202));

        expect(result.current.answers[101]).toEqual({ check: CLEAN, push: null, error: null });
        expect(result.current.answers[202]).toEqual({ check: NOT_MAPPED, push: null, error: null });
        expect(result.current.reviewShopId).toBeNull();
    });

    it("moves the review to the store checked last", async () => {
        const { result } = await renderChecked(101);

        await act(async () => result.current.checkMenu(202));

        expect(result.current.reviewShopId).toBe(202);
    });

    it("closes the review but keeps the check, and with it the right to send", async () => {
        const { result } = await renderChecked();
        expect(result.current.reviewShopId).toBe(101);

        act(() => result.current.closeReview());

        expect(result.current.reviewShopId).toBeNull();
        expect(result.current.answers[101].check).toEqual(CLEAN);
        act(() => result.current.askToSend(101));
        expect(result.current.confirmShopId).toBe(101);
    });

    it("ignores a check that answers after the hook is gone", async () => {
        const consoleError = jest.spyOn(console, "error").mockImplementation(() => undefined);
        const check = deferred<KeetaSyncReportTO>();
        mockDryRunKeeta.mockReturnValue(check.promise);
        const { result, unmount } = await renderLoaded();
        act(() => {
            void result.current.checkMenu(101);
        });
        unmount();

        await act(async () => check.resolve(CLEAN));

        expect(consoleError).not.toHaveBeenCalled();
    });

    it("keeps nothing of a check that answers after the hook is gone: no store can be sent on its strength", async () => {
        const check = deferred<KeetaSyncReportTO>();
        mockDryRunKeeta.mockReturnValue(check.promise);
        const { result, unmount } = await renderLoaded();
        act(() => {
            void result.current.checkMenu(101);
        });
        unmount();
        await act(async () => check.resolve(CLEAN));

        // The actions outlive the hook. Had the late clean check been kept, asking and confirming would push store 101.
        act(() => result.current.askToSend(101));
        await act(async () => result.current.confirmSend());

        expect(mockPushKeeta).not.toHaveBeenCalled();
    });

    it("ignores a check that fails after the hook is gone", async () => {
        const consoleError = jest.spyOn(console, "error").mockImplementation(() => undefined);
        const check = deferred<KeetaSyncReportTO>();
        mockDryRunKeeta.mockReturnValue(check.promise);
        const { result, unmount } = await renderLoaded();
        act(() => {
            void result.current.checkMenu(101);
        });
        unmount();

        await act(async () => check.reject(new Error("Failed to fetch")));

        expect(consoleError).not.toHaveBeenCalled();
    });
});

describe("useAggregators: asking to send", () => {
    it("is ignored for a store that was never checked", async () => {
        const { result } = await renderLoaded();

        act(() => result.current.askToSend(101));

        expect(result.current.confirmShopId).toBeNull();
    });

    it("is ignored after a check that found errors", async () => {
        mockDryRunKeeta.mockResolvedValue(INVALID);
        const { result } = await renderChecked();

        act(() => result.current.askToSend(101));

        expect(result.current.confirmShopId).toBeNull();
        expect(result.current.reviewShopId).toBe(101);
    });

    it("is ignored after a DRY_RUN that says valid but lists errors", async () => {
        mockDryRunKeeta.mockResolvedValue(makeSyncReport({ valid: true, errors: [makeIssue()] }));
        const { result } = await renderChecked();

        act(() => result.current.askToSend(101));

        expect(result.current.confirmShopId).toBeNull();
    });

    it("is ignored after a check that was refused", async () => {
        mockDryRunKeeta.mockResolvedValue(NOT_MAPPED);
        const { result } = await renderChecked();

        act(() => result.current.askToSend(101));

        expect(result.current.confirmShopId).toBeNull();
    });

    it("is ignored after a check that failed outright", async () => {
        mockDryRunKeeta.mockRejectedValue(new Error("Failed to fetch"));
        const { result } = await renderChecked();

        act(() => result.current.askToSend(101));

        expect(result.current.confirmShopId).toBeNull();
    });

    it("is ignored for a store whose check is another store's", async () => {
        const { result } = await renderChecked(101);

        act(() => result.current.askToSend(202));

        expect(result.current.confirmShopId).toBeNull();
    });

    it("is ignored while a request is out, even for a store with a clean check", async () => {
        const { result } = await renderChecked(101);
        const check = deferred<KeetaSyncReportTO>();
        mockDryRunKeeta.mockReturnValue(check.promise);
        act(() => {
            void result.current.checkMenu(202);
        });

        act(() => result.current.askToSend(101));

        expect(result.current.confirmShopId).toBeNull();
        await act(async () => check.resolve(CLEAN));
        act(() => result.current.askToSend(101));
        expect(result.current.confirmShopId).toBe(101);
    });

    it("is ignored while the push is out, even for another store with a clean check", async () => {
        const push = deferred<KeetaSyncReportTO>();
        mockPushKeeta.mockReturnValue(push.promise);
        const { result } = await renderLoaded();
        await act(async () => result.current.checkMenu(101));
        await act(async () => result.current.checkMenu(202));
        act(() => result.current.askToSend(101));
        act(() => {
            void result.current.confirmSend();
        });

        act(() => result.current.askToSend(202));

        expect(result.current.confirmShopId).toBe(101);
        await act(async () => push.resolve(SUBMITTED));
        expect(result.current.confirmShopId).toBeNull();
    });

    it("opens the confirm for the store, closes the review and sends nothing", async () => {
        const { result } = await renderChecked();
        expect(result.current.reviewShopId).toBe(101);

        act(() => result.current.askToSend(101));

        expect(result.current.confirmShopId).toBe(101);
        expect(result.current.reviewShopId).toBeNull();
        expect(result.current.sendError).toBeNull();
        expect(mockPushKeeta).not.toHaveBeenCalled();
    });

    it("clears the words of an earlier failed push when it opens the confirm again", async () => {
        mockPushKeeta.mockRejectedValue(new Error("Failed to fetch"));
        const { result } = await renderAsking();
        await act(async () => result.current.confirmSend());
        expect(result.current.sendError).toBe("Failed to fetch");

        act(() => result.current.askToSend(101));

        expect(result.current.sendError).toBeNull();
        expect(result.current.confirmShopId).toBe(101);
    });
});

describe("useAggregators: sending a store", () => {
    it("does nothing while no confirm is open", async () => {
        const { result } = await renderChecked();

        await act(async () => result.current.confirmSend());

        expect(mockPushKeeta).not.toHaveBeenCalled();
        expect(result.current.answers[101]).toEqual({ check: CLEAN, push: null, error: null });
    });

    it("pushes the store the confirm asked about, by its id", async () => {
        const { result } = await renderAsking();

        await act(async () => result.current.confirmSend());

        expect(mockPushKeeta).toHaveBeenCalledTimes(1);
        expect(mockPushKeeta).toHaveBeenCalledWith(101);
        expect(mockDryRunKeeta).toHaveBeenCalledTimes(1);
    });

    it("stores the answer, spends the check, closes the confirm and reads the overview again", async () => {
        const { result } = await renderAsking();
        expect(mockFetchAggregators).toHaveBeenCalledTimes(1);

        await act(async () => result.current.confirmSend());

        expect(result.current.answers[101]).toEqual({ check: null, push: SUBMITTED, error: null });
        expect(result.current.confirmShopId).toBeNull();
        expect(result.current.sendError).toBeNull();
        expect(result.current.working).toBeNull();
        expect(mockFetchAggregators).toHaveBeenCalledTimes(2);
        expect(result.current.status).toBe("ready");
    });

    it("puts the store behind the gate again: it must be checked before it can be sent twice", async () => {
        const { result } = await renderAsking();
        await act(async () => result.current.confirmSend());

        act(() => result.current.askToSend(101));

        expect(result.current.confirmShopId).toBeNull();
        await act(async () => result.current.checkMenu(101));
        act(() => result.current.askToSend(101));
        expect(result.current.confirmShopId).toBe(101);
    });

    it("says that the store is being sent while the push is out", async () => {
        const push = deferred<KeetaSyncReportTO>();
        mockPushKeeta.mockReturnValue(push.promise);
        const { result } = await renderAsking();

        let sending: Promise<void> = Promise.resolve();
        act(() => {
            sending = result.current.confirmSend();
        });

        expect(result.current.working).toEqual({ shopId: 101, work: "send" });
        expect(result.current.confirmShopId).toBe(101);
        await act(async () => {
            push.resolve(SUBMITTED);
            await sending;
        });
        expect(result.current.working).toBeNull();
        expect(result.current.confirmShopId).toBeNull();
    });

    it("sends one push when Confirm is pressed twice before React renders", async () => {
        const push = deferred<KeetaSyncReportTO>();
        mockPushKeeta.mockReturnValue(push.promise);
        const { result } = await renderAsking();

        act(() => {
            void result.current.confirmSend();
            void result.current.confirmSend();
        });

        expect(mockPushKeeta).toHaveBeenCalledTimes(1);
        await act(async () => push.resolve(SUBMITTED));
    });

    it("does nothing while another request is out", async () => {
        const { result } = await renderAsking(101);
        const check = deferred<KeetaSyncReportTO>();
        mockDryRunKeeta.mockReturnValue(check.promise);
        act(() => {
            void result.current.checkMenu(202);
        });

        await act(async () => result.current.confirmSend());

        expect(mockPushKeeta).not.toHaveBeenCalled();
        expect(result.current.confirmShopId).toBe(101);
        await act(async () => check.resolve(CLEAN));
    });

    it("keeps the stores on screen while the overview is read again after the push", async () => {
        const { result } = await renderAsking();
        const reread = deferred<AggregatorsTO>();
        mockFetchAggregators.mockReturnValue(reread.promise);

        await act(async () => result.current.confirmSend());

        // The push has answered and the confirm is closed; only the overview read is still out.
        expect(result.current.status).toBe("loading");
        expect(shopIds(result.current)).toEqual([101, 202]);
        expect(result.current.working).toBeNull();
        expect(result.current.answers[101].push).toEqual(SUBMITTED);
        await act(async () => reread.resolve(makeAggregators({ shops: [makeAggregatorShop({ upToDate: false }), SHOP_202] })));
        expect(result.current.status).toBe("ready");
        expect(result.current.overview?.shops[0].upToDate).toBe(false);
    });

    it("keeps the answer and the stores when the overview read after the push fails", async () => {
        const { result } = await renderAsking();
        mockFetchAggregators.mockRejectedValue(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));

        await act(async () => result.current.confirmSend());
        await waitFor(() => expect(result.current.status).toBe("error"));

        expect(result.current.error).toBe("Request failed (HTTP 500)");
        expect(shopIds(result.current)).toEqual([101, 202]);
        expect(result.current.answers[101].push).toEqual(SUBMITTED);
        expect(result.current.sendError).toBeNull();
    });

    it.each(PUSH_REFUSALS)(
        "stores a push answered with %s like any answer: the gate resets, the confirm closes and the overview is read again",
        async outcome => {
            const refusal = makeSyncReport({
                outcome,
                valid: false,
                counts: null,
                errors: [makeIssue({ code: outcome, openItemCode: null, message: "Keeta refused the menu (code 40012): Price is invalid" })],
            });
            mockPushKeeta.mockResolvedValue(refusal);
            const { result } = await renderAsking();

            await act(async () => result.current.confirmSend());

            expect(result.current.answers[101]).toEqual({ check: null, push: refusal, error: null });
            expect(result.current.confirmShopId).toBeNull();
            expect(result.current.sendError).toBeNull();
            expect(mockFetchAggregators).toHaveBeenCalledTimes(2);
            act(() => result.current.askToSend(101));
            expect(result.current.confirmShopId).toBeNull();
        }
    );

    it("keeps the confirm open, with the words, when the push fails outright", async () => {
        mockPushKeeta.mockRejectedValue(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));
        const { result } = await renderAsking();

        await act(async () => result.current.confirmSend());

        expect(result.current.sendError).toBe("Request failed (HTTP 500)");
        expect(result.current.confirmShopId).toBe(101);
        expect(result.current.working).toBeNull();
        expect(mockFetchAggregators).toHaveBeenCalledTimes(1);
    });

    it("leaves the answers as they were, the check included, when the push fails outright", async () => {
        mockPushKeeta.mockRejectedValue(new Error("Failed to fetch"));
        const { result } = await renderAsking();
        const before = result.current.answers;

        await act(async () => result.current.confirmSend());

        expect(result.current.answers).toBe(before);
        expect(result.current.answers[101]).toEqual({ check: CLEAN, push: null, error: null });
    });

    it("words a push that fails with no message with the shared fallback", async () => {
        mockPushKeeta.mockRejectedValue(new Error(""));
        const { result } = await renderAsking();

        await act(async () => result.current.confirmSend());

        expect(result.current.sendError).toBe("Request failed");
    });

    it("sends again on Confirm after a push that failed outright, clearing the words while it is out", async () => {
        mockPushKeeta.mockRejectedValueOnce(new Error("Failed to fetch"));
        const { result } = await renderAsking();
        await act(async () => result.current.confirmSend());
        expect(result.current.sendError).toBe("Failed to fetch");
        const push = deferred<KeetaSyncReportTO>();
        mockPushKeeta.mockReturnValue(push.promise);

        let sending: Promise<void> = Promise.resolve();
        act(() => {
            sending = result.current.confirmSend();
        });

        expect(result.current.sendError).toBeNull();
        expect(result.current.confirmShopId).toBe(101);
        await act(async () => {
            push.resolve(SUBMITTED);
            await sending;
        });
        expect(mockPushKeeta).toHaveBeenCalledTimes(2);
        expect(mockPushKeeta).toHaveBeenLastCalledWith(101);
        expect(result.current.answers[101].push).toEqual(SUBMITTED);
        expect(result.current.confirmShopId).toBeNull();
        expect(result.current.sendError).toBeNull();
    });

    it("keeps the right to send after a push that failed outright, even once the confirm is cancelled", async () => {
        mockPushKeeta.mockRejectedValue(new Error("Failed to fetch"));
        const { result } = await renderAsking();
        await act(async () => result.current.confirmSend());

        act(() => result.current.cancelSend());
        act(() => result.current.askToSend(101));

        expect(result.current.confirmShopId).toBe(101);
        expect(result.current.sendError).toBeNull();
    });

    it("ignores a push that answers after the hook is gone", async () => {
        const consoleError = jest.spyOn(console, "error").mockImplementation(() => undefined);
        const push = deferred<KeetaSyncReportTO>();
        mockPushKeeta.mockReturnValue(push.promise);
        const { result, unmount } = await renderAsking();
        act(() => {
            void result.current.confirmSend();
        });
        unmount();

        await act(async () => push.resolve(SUBMITTED));

        expect(consoleError).not.toHaveBeenCalled();
        expect(mockFetchAggregators).toHaveBeenCalledTimes(1);
    });

    it("ignores a push that fails after the hook is gone", async () => {
        const consoleError = jest.spyOn(console, "error").mockImplementation(() => undefined);
        const push = deferred<KeetaSyncReportTO>();
        mockPushKeeta.mockReturnValue(push.promise);
        const { result, unmount } = await renderAsking();
        act(() => {
            void result.current.confirmSend();
        });
        unmount();

        await act(async () => push.reject(new Error("Failed to fetch")));

        expect(consoleError).not.toHaveBeenCalled();
    });
});

describe("useAggregators: cancelling the confirm", () => {
    it("closes the confirm and sends nothing", async () => {
        const { result } = await renderAsking();

        act(() => result.current.cancelSend());

        expect(result.current.confirmShopId).toBeNull();
        expect(mockPushKeeta).not.toHaveBeenCalled();
    });

    it("clears the words of a failed push", async () => {
        mockPushKeeta.mockRejectedValue(new Error("Failed to fetch"));
        const { result } = await renderAsking();
        await act(async () => result.current.confirmSend());

        act(() => result.current.cancelSend());

        expect(result.current.sendError).toBeNull();
        expect(result.current.confirmShopId).toBeNull();
    });

    it("keeps the check, so the owner may ask again without checking again", async () => {
        const { result } = await renderAsking();

        act(() => result.current.cancelSend());

        expect(result.current.answers[101].check).toEqual(CLEAN);
        act(() => result.current.askToSend(101));
        expect(result.current.confirmShopId).toBe(101);
        expect(mockDryRunKeeta).toHaveBeenCalledTimes(1);
    });

    it("is ignored while the push is out: it cannot be recalled", async () => {
        const push = deferred<KeetaSyncReportTO>();
        mockPushKeeta.mockReturnValue(push.promise);
        const { result } = await renderAsking();
        let sending: Promise<void> = Promise.resolve();
        act(() => {
            sending = result.current.confirmSend();
        });

        act(() => result.current.cancelSend());

        expect(result.current.confirmShopId).toBe(101);
        expect(result.current.working).toEqual({ shopId: 101, work: "send" });
        await act(async () => {
            push.resolve(SUBMITTED);
            await sending;
        });
        expect(result.current.confirmShopId).toBeNull();
        expect(result.current.answers[101].push).toEqual(SUBMITTED);
    });

    it("closes the confirm while a check is out: only a push cannot be recalled", async () => {
        const { result } = await renderAsking(101);
        const check = deferred<KeetaSyncReportTO>();
        mockDryRunKeeta.mockReturnValue(check.promise);
        act(() => {
            void result.current.checkMenu(202);
        });

        act(() => result.current.cancelSend());

        expect(result.current.confirmShopId).toBeNull();
        await act(async () => check.resolve(CLEAN));
    });

    it("does nothing when no confirm is open", async () => {
        const { result } = await renderChecked();

        act(() => result.current.cancelSend());

        expect(result.current.confirmShopId).toBeNull();
        expect(result.current.answers[101].check).toEqual(CLEAN);
    });
});

describe("useAggregators: several stores", () => {
    it("keeps each store's answers apart and sends the store the confirm asked about", async () => {
        const { result } = await renderLoaded();
        await act(async () => result.current.checkMenu(101));
        await act(async () => result.current.checkMenu(202));
        expect(result.current.answers[101].check).toEqual(CLEAN);
        expect(result.current.answers[202].check).toEqual(CLEAN);
        act(() => result.current.askToSend(202));

        await act(async () => result.current.confirmSend());

        expect(mockPushKeeta).toHaveBeenCalledTimes(1);
        expect(mockPushKeeta).toHaveBeenCalledWith(202);
        expect(result.current.answers[202]).toEqual({ check: null, push: SUBMITTED, error: null });
        // Store 101 was not sent, so its check, and its right to be sent, stand.
        expect(result.current.answers[101]).toEqual({ check: CLEAN, push: null, error: null });
        act(() => result.current.askToSend(101));
        expect(result.current.confirmShopId).toBe(101);
    });

    it("lets only the checked store be sent", async () => {
        const { result } = await renderChecked(202);

        act(() => result.current.askToSend(101));
        expect(result.current.confirmShopId).toBeNull();
        act(() => result.current.askToSend(202));
        expect(result.current.confirmShopId).toBe(202);
    });
});

describe("useAggregators: Keeta switched off", () => {
    const KEETA_OFF = makeAggregators({ keetaEnabled: false, shops: [SHOP_101] });

    it("still checks a store and opens the review: a dry run works with Keeta off", async () => {
        mockFetchAggregators.mockResolvedValue(KEETA_OFF);
        const { result } = await renderLoaded();

        await act(async () => result.current.checkMenu(101));

        expect(result.current.overview?.keetaEnabled).toBe(false);
        expect(mockDryRunKeeta).toHaveBeenCalledWith({ shopId: 101 });
        expect(result.current.answers[101].check).toEqual(CLEAN);
        expect(result.current.reviewShopId).toBe(101);
    });

    it("lets a cleanly checked store be sent, and keeps the DISABLED answer the push gets", async () => {
        const disabled = makeSyncReport({ outcome: "DISABLED", valid: false, counts: null });
        mockFetchAggregators.mockResolvedValue(KEETA_OFF);
        mockPushKeeta.mockResolvedValue(disabled);
        const { result } = await renderAsking();

        await act(async () => result.current.confirmSend());

        expect(mockPushKeeta).toHaveBeenCalledWith(101);
        expect(result.current.answers[101]).toEqual({ check: null, push: disabled, error: null });
        expect(result.current.confirmShopId).toBeNull();
    });
});

describe("useAggregators: stability", () => {
    it("keeps its actions the same functions across renders, reads, checks and sends", async () => {
        const { result, rerender } = await renderLoaded();
        const before = result.current;

        rerender();
        await act(async () => result.current.reload());
        await act(async () => result.current.checkMenu(101));
        act(() => result.current.closeReview());
        act(() => result.current.askToSend(101));
        act(() => result.current.cancelSend());
        act(() => result.current.askToSend(101));
        await act(async () => result.current.confirmSend());

        for (const name of STABLE_ACTIONS) {
            expect(result.current[name]).toBe(before[name]);
        }
    });

    it("keeps its result the same object when a render changes nothing", async () => {
        const { result, rerender } = await renderLoaded();
        const before = result.current;

        rerender();

        expect(result.current).toBe(before);
    });

    describe("when the language changes", () => {
        // Inside act: the hook is still mounted here (Testing Library unmounts it after this hook has run).
        afterEach(async () => {
            await act(async () => {
                await i18n.changeLanguage("en");
            });
        });

        it("keeps its actions, and words a later failure in the new language", async () => {
            const { result } = await renderLoaded();
            const before = result.current;

            await act(async () => {
                await i18n.changeLanguage("ar");
            });
            mockDryRunKeeta.mockRejectedValue(new Error(""));
            await act(async () => result.current.checkMenu(101));

            for (const name of STABLE_ACTIONS) {
                expect(result.current[name]).toBe(before[name]);
            }
            expect(result.current.answers[101].error).toBe("فشل الطلب");
        });
    });
});
