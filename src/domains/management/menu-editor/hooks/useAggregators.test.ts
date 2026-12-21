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
import type { KeetaSyncOutcome, KeetaSyncReportTO, KeetaSyncTarget } from "../../keeta/types";
/** The store a check was asked for; the menu's sync always names stores, never branches. */
function shopOf(target: KeetaSyncTarget): number | null {
    return "shopId" in target ? target.shopId : null;
}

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

/** A DRY_RUN that is valid and has no errors: the one check after which a Send pushes. */
const CLEAN = makeSyncReport();
/** A DRY_RUN with errors: the Send stops there. */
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

const STABLE_ACTIONS: Array<keyof UseAggregatorsResult> = ["ensureLoaded", "reload", "askToSend", "cancelSend", "confirmSend", "sendAll"];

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

/** The hook with the confirm open for a store. */
async function renderAsking(shopId = 101): Promise<View> {
    const view = await renderLoaded();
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

describe("useAggregators: asking to send", () => {
    it("askToSend opens the confirm without a prior check", async () => {
        const { result } = await renderLoaded();

        act(() => result.current.askToSend(101));

        expect(result.current.confirmShopId).toBe(101);
        expect(result.current.sendError).toBeNull();
        expect(mockDryRunKeeta).not.toHaveBeenCalled();
        expect(mockPushKeeta).not.toHaveBeenCalled();
    });

    it("opens the confirm again after a Send that stopped at the check", async () => {
        mockDryRunKeeta.mockResolvedValue(INVALID);
        const { result } = await renderAsking();
        await act(async () => result.current.confirmSend());

        act(() => result.current.askToSend(101));

        expect(result.current.confirmShopId).toBe(101);
    });

    it("opens the confirm again after a Send that went through", async () => {
        const { result } = await renderAsking();
        await act(async () => result.current.confirmSend());

        act(() => result.current.askToSend(101));

        expect(result.current.confirmShopId).toBe(101);
    });

    it("clears the words of an earlier failed Send when it opens the confirm again", async () => {
        mockPushKeeta.mockRejectedValue(new Error("Failed to fetch"));
        const { result } = await renderAsking();
        await act(async () => result.current.confirmSend());
        expect(result.current.sendError).toBe("Failed to fetch");
        act(() => result.current.cancelSend());

        act(() => result.current.askToSend(101));

        expect(result.current.sendError).toBeNull();
        expect(result.current.confirmShopId).toBe(101);
    });

    it("is ignored while a Send is out, even for another store", async () => {
        const check = deferred<KeetaSyncReportTO>();
        mockDryRunKeeta.mockReturnValue(check.promise);
        const { result } = await renderAsking(101);
        act(() => {
            void result.current.confirmSend();
        });

        act(() => result.current.askToSend(202));

        expect(result.current.confirmShopId).toBe(101);
        await act(async () => check.resolve(CLEAN));
        expect(result.current.confirmShopId).toBeNull();
    });
});

describe("useAggregators: confirming the send", () => {
    it("does nothing while no confirm is open", async () => {
        const { result } = await renderLoaded();

        await act(async () => result.current.confirmSend());

        expect(mockDryRunKeeta).not.toHaveBeenCalled();
        expect(mockPushKeeta).not.toHaveBeenCalled();
        expect(result.current.answers).toEqual({});
    });

    it("confirmSend runs the dry run then the push when the check is clean", async () => {
        const calls: string[] = [];
        mockDryRunKeeta.mockImplementation(async () => {
            calls.push("dry-run");
            return CLEAN;
        });
        mockPushKeeta.mockImplementation(async () => {
            calls.push("push");
            return SUBMITTED;
        });
        const { result } = await renderAsking();

        await act(async () => result.current.confirmSend());

        expect(calls).toEqual(["dry-run", "push"]);
        expect(mockDryRunKeeta).toHaveBeenCalledWith({ shopId: 101 });
        expect(mockPushKeeta).toHaveBeenCalledWith(101);
    });

    it("pushes even when the clean check carries warnings: a warning stops nothing", async () => {
        mockDryRunKeeta.mockResolvedValue(makeSyncReport({ warnings: [makeIssue({ code: "SPECIALTY_CAPPED" })] }));
        const { result } = await renderAsking();

        await act(async () => result.current.confirmSend());

        expect(mockPushKeeta).toHaveBeenCalledTimes(1);
    });

    it("stores the push answer and reloads the overview after SUBMITTED", async () => {
        const { result } = await renderAsking();
        expect(mockFetchAggregators).toHaveBeenCalledTimes(1);

        await act(async () => result.current.confirmSend());

        expect(result.current.answers[101]).toEqual({ blocked: null, push: SUBMITTED, error: null });
        expect(result.current.confirmShopId).toBeNull();
        expect(result.current.sendError).toBeNull();
        expect(result.current.working).toBeNull();
        expect(mockFetchAggregators).toHaveBeenCalledTimes(2);
        expect(result.current.status).toBe("ready");
    });

    it("confirmSend pushes nothing and stores the report as blocked when the dry run has errors", async () => {
        mockDryRunKeeta.mockResolvedValue(INVALID);
        const { result } = await renderAsking();

        await act(async () => result.current.confirmSend());

        expect(mockPushKeeta).not.toHaveBeenCalled();
        expect(result.current.answers[101]).toEqual({ blocked: INVALID, push: null, error: null });
        expect(result.current.confirmShopId).toBeNull();
        expect(result.current.working).toBeNull();
        // Nothing was sent, so the overview has nothing new to say.
        expect(mockFetchAggregators).toHaveBeenCalledTimes(1);
    });

    it("pushes nothing after a DRY_RUN that says valid but lists errors", async () => {
        const contradictory = makeSyncReport({ valid: true, errors: [makeIssue()] });
        mockDryRunKeeta.mockResolvedValue(contradictory);
        const { result } = await renderAsking();

        await act(async () => result.current.confirmSend());

        expect(mockPushKeeta).not.toHaveBeenCalled();
        expect(result.current.answers[101].blocked).toEqual(contradictory);
    });

    it("confirmSend pushes nothing when the dry run is refused (BUSY)", async () => {
        const busy = makeSyncReport({ outcome: "BUSY", valid: false, counts: null });
        mockDryRunKeeta.mockResolvedValue(busy);
        const { result } = await renderAsking();

        await act(async () => result.current.confirmSend());

        expect(mockPushKeeta).not.toHaveBeenCalled();
        expect(result.current.answers[101]).toEqual({ blocked: busy, push: null, error: null });
        expect(result.current.confirmShopId).toBeNull();
    });

    it.each([...CHECK_REFUSALS, "SHOP_NOT_MAPPED" as const])("pushes nothing when the dry run is refused with %s, and keeps the refusal as blocked", async outcome => {
        const refusal = outcome === "SHOP_NOT_MAPPED" ? NOT_MAPPED : makeSyncReport({ outcome, valid: false, counts: null, errors: [makeIssue({ code: outcome, openItemCode: null })] });
        mockDryRunKeeta.mockResolvedValue(refusal);
        const { result } = await renderAsking();

        await act(async () => result.current.confirmSend());

        expect(mockPushKeeta).not.toHaveBeenCalled();
        expect(result.current.answers[101]).toEqual({ blocked: refusal, push: null, error: null });
        expect(result.current.working).toBeNull();
    });

    it("keeps the confirm open with the error when the dry run request fails", async () => {
        mockDryRunKeeta.mockRejectedValue(new MenuAdminApiError(400, null, "Give a shopId or a branchId"));
        const { result } = await renderAsking();

        await act(async () => result.current.confirmSend());

        expect(result.current.sendError).toBe("Give a shopId or a branchId");
        expect(result.current.confirmShopId).toBe(101);
        expect(result.current.working).toBeNull();
        expect(result.current.answers).toEqual({});
        expect(mockPushKeeta).not.toHaveBeenCalled();
    });

    it("keeps the confirm open with the error when the push request fails", async () => {
        mockPushKeeta.mockRejectedValue(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));
        const { result } = await renderAsking();

        await act(async () => result.current.confirmSend());

        expect(result.current.sendError).toBe("Request failed (HTTP 500)");
        expect(result.current.confirmShopId).toBe(101);
        expect(result.current.working).toBeNull();
        expect(result.current.answers).toEqual({});
        expect(mockFetchAggregators).toHaveBeenCalledTimes(1);
    });

    it("leaves earlier answers as they were when a later Send fails outright", async () => {
        const { result } = await renderAsking();
        await act(async () => result.current.confirmSend());
        act(() => result.current.askToSend(101));
        mockPushKeeta.mockRejectedValue(new Error("Failed to fetch"));
        const before = result.current.answers;

        await act(async () => result.current.confirmSend());

        expect(result.current.answers).toBe(before);
        expect(result.current.answers[101].push).toEqual(SUBMITTED);
    });

    it("words a failure with no message with the shared fallback", async () => {
        mockDryRunKeeta.mockRejectedValue(new Error(""));
        const { result } = await renderAsking();

        await act(async () => result.current.confirmSend());

        expect(result.current.sendError).toBe("Request failed");
    });

    it("repeats both calls on Confirm after a push that failed outright, clearing the words while they are out", async () => {
        mockPushKeeta.mockRejectedValueOnce(new Error("Failed to fetch"));
        const { result } = await renderAsking();
        await act(async () => result.current.confirmSend());
        expect(result.current.sendError).toBe("Failed to fetch");
        const check = deferred<KeetaSyncReportTO>();
        mockDryRunKeeta.mockReturnValue(check.promise);

        let sending: Promise<void> = Promise.resolve();
        act(() => {
            sending = result.current.confirmSend();
        });

        expect(result.current.sendError).toBeNull();
        expect(result.current.confirmShopId).toBe(101);
        await act(async () => {
            check.resolve(CLEAN);
            await sending;
        });
        expect(mockDryRunKeeta).toHaveBeenCalledTimes(2);
        expect(mockPushKeeta).toHaveBeenCalledTimes(2);
        expect(result.current.answers[101].push).toEqual(SUBMITTED);
        expect(result.current.confirmShopId).toBeNull();
    });

    it("replaces a blocked answer with the push answer on the next Send", async () => {
        mockDryRunKeeta.mockResolvedValueOnce(INVALID);
        const { result } = await renderAsking();
        await act(async () => result.current.confirmSend());
        act(() => result.current.askToSend(101));

        await act(async () => result.current.confirmSend());

        expect(result.current.answers[101]).toEqual({ blocked: null, push: SUBMITTED, error: null });
    });

    it.each(PUSH_REFUSALS)("stores a push answered with %s like any answer: the confirm closes and the overview is read again", async outcome => {
        const refusal = makeSyncReport({
            outcome,
            valid: false,
            counts: null,
            errors: [makeIssue({ code: outcome, openItemCode: null, message: "Keeta refused the menu (code 40012): Price is invalid" })],
        });
        mockPushKeeta.mockResolvedValue(refusal);
        const { result } = await renderAsking();

        await act(async () => result.current.confirmSend());

        expect(result.current.answers[101]).toEqual({ blocked: null, push: refusal, error: null });
        expect(result.current.confirmShopId).toBeNull();
        expect(result.current.sendError).toBeNull();
        expect(mockFetchAggregators).toHaveBeenCalledTimes(2);
    });

    it("working.work is check during the dry run and send during the push", async () => {
        const check = deferred<KeetaSyncReportTO>();
        const push = deferred<KeetaSyncReportTO>();
        mockDryRunKeeta.mockReturnValue(check.promise);
        mockPushKeeta.mockReturnValue(push.promise);
        const { result } = await renderAsking(202);

        let sending: Promise<void> = Promise.resolve();
        act(() => {
            sending = result.current.confirmSend();
        });

        expect(result.current.working).toEqual({ shopId: 202, work: "check" });
        await act(async () => check.resolve(CLEAN));
        expect(result.current.working).toEqual({ shopId: 202, work: "send" });
        expect(result.current.confirmShopId).toBe(202);
        await act(async () => {
            push.resolve(SUBMITTED);
            await sending;
        });
        expect(result.current.working).toBeNull();
        expect(result.current.confirmShopId).toBeNull();
    });

    it("keeps the stores on screen while the overview is read again after the push", async () => {
        const { result } = await renderAsking();
        const reread = deferred<AggregatorsTO>();
        mockFetchAggregators.mockReturnValue(reread.promise);

        await act(async () => result.current.confirmSend());

        expect(result.current.status).toBe("loading");
        expect(shopIds(result.current)).toEqual([101, 202]);
        expect(result.current.working).toBeNull();
        await act(async () => reread.resolve(makeAggregators({ shops: [makeAggregatorShop({ upToDate: false }), SHOP_202] })));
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

    it("sends one check and one push when Confirm is pressed twice before React renders", async () => {
        const check = deferred<KeetaSyncReportTO>();
        mockDryRunKeeta.mockReturnValue(check.promise);
        const { result } = await renderAsking();

        act(() => {
            void result.current.confirmSend();
            void result.current.confirmSend();
        });

        expect(mockDryRunKeeta).toHaveBeenCalledTimes(1);
        await act(async () => check.resolve(CLEAN));
        expect(mockPushKeeta).toHaveBeenCalledTimes(1);
    });

    it("ignores a check that answers after the hook is gone, and pushes nothing on its strength", async () => {
        const consoleError = jest.spyOn(console, "error").mockImplementation(() => undefined);
        const check = deferred<KeetaSyncReportTO>();
        mockDryRunKeeta.mockReturnValue(check.promise);
        const { result, unmount } = await renderAsking();
        act(() => {
            void result.current.confirmSend();
        });
        unmount();

        await act(async () => check.resolve(CLEAN));

        expect(mockPushKeeta).not.toHaveBeenCalled();
        expect(consoleError).not.toHaveBeenCalled();
    });

    it.each([
        ["answers", "resolve"],
        ["fails", "reject"],
    ])("ignores a push that %s after the hook is gone", async (_kind, how) => {
        const consoleError = jest.spyOn(console, "error").mockImplementation(() => undefined);
        const push = deferred<KeetaSyncReportTO>();
        mockPushKeeta.mockReturnValue(push.promise);
        const { result, unmount } = await renderAsking();
        act(() => {
            void result.current.confirmSend();
        });
        await waitFor(() => expect(mockPushKeeta).toHaveBeenCalledTimes(1));
        unmount();

        await act(async () => (how === "resolve" ? push.resolve(SUBMITTED) : push.reject(new Error("Failed to fetch"))));

        expect(consoleError).not.toHaveBeenCalled();
        expect(mockFetchAggregators).toHaveBeenCalledTimes(1);
    });
});

describe("useAggregators: cancelling the confirm", () => {
    it("closes the confirm and sends nothing", async () => {
        const { result } = await renderAsking();

        act(() => result.current.cancelSend());

        expect(result.current.confirmShopId).toBeNull();
        expect(mockDryRunKeeta).not.toHaveBeenCalled();
        expect(mockPushKeeta).not.toHaveBeenCalled();
    });

    it("clears the words of a failed Send", async () => {
        mockPushKeeta.mockRejectedValue(new Error("Failed to fetch"));
        const { result } = await renderAsking();
        await act(async () => result.current.confirmSend());

        act(() => result.current.cancelSend());

        expect(result.current.sendError).toBeNull();
        expect(result.current.confirmShopId).toBeNull();
    });

    it("cancelSend and a second confirmSend are ignored while either call is out", async () => {
        const check = deferred<KeetaSyncReportTO>();
        const push = deferred<KeetaSyncReportTO>();
        mockDryRunKeeta.mockReturnValue(check.promise);
        mockPushKeeta.mockReturnValue(push.promise);
        const { result } = await renderAsking();
        let sending: Promise<void> = Promise.resolve();
        act(() => {
            sending = result.current.confirmSend();
        });

        act(() => result.current.cancelSend());
        await act(async () => result.current.confirmSend());

        expect(result.current.confirmShopId).toBe(101);
        expect(result.current.working).toEqual({ shopId: 101, work: "check" });
        expect(mockDryRunKeeta).toHaveBeenCalledTimes(1);
        await act(async () => check.resolve(CLEAN));

        act(() => result.current.cancelSend());
        await act(async () => result.current.confirmSend());

        expect(result.current.confirmShopId).toBe(101);
        expect(result.current.working).toEqual({ shopId: 101, work: "send" });
        expect(mockDryRunKeeta).toHaveBeenCalledTimes(1);
        expect(mockPushKeeta).toHaveBeenCalledTimes(1);
        await act(async () => {
            push.resolve(SUBMITTED);
            await sending;
        });
        expect(result.current.confirmShopId).toBeNull();
        expect(result.current.answers[101].push).toEqual(SUBMITTED);
    });

    it("does nothing when no confirm is open", async () => {
        const { result } = await renderLoaded();

        act(() => result.current.cancelSend());

        expect(result.current.confirmShopId).toBeNull();
    });
});

describe("useAggregators: several stores", () => {
    it("keeps each store's answers apart and sends the store the confirm asked about", async () => {
        mockDryRunKeeta.mockResolvedValueOnce(INVALID);
        const { result } = await renderAsking(101);
        await act(async () => result.current.confirmSend());
        act(() => result.current.askToSend(202));

        await act(async () => result.current.confirmSend());

        expect(mockDryRunKeeta).toHaveBeenNthCalledWith(1, { shopId: 101 });
        expect(mockDryRunKeeta).toHaveBeenNthCalledWith(2, { shopId: 202 });
        expect(mockPushKeeta).toHaveBeenCalledTimes(1);
        expect(mockPushKeeta).toHaveBeenCalledWith(202);
        expect(result.current.answers[101]).toEqual({ blocked: INVALID, push: null, error: null });
        expect(result.current.answers[202]).toEqual({ blocked: null, push: SUBMITTED, error: null });
    });
});

describe("useAggregators: Keeta switched off", () => {
    it("still runs the check, and keeps the DISABLED answer the push gets", async () => {
        const disabled = makeSyncReport({ outcome: "DISABLED", valid: false, counts: null });
        mockFetchAggregators.mockResolvedValue(makeAggregators({ keetaEnabled: false, shops: [SHOP_101] }));
        mockPushKeeta.mockResolvedValue(disabled);
        const { result } = await renderAsking();

        await act(async () => result.current.confirmSend());

        expect(mockDryRunKeeta).toHaveBeenCalledWith({ shopId: 101 });
        expect(mockPushKeeta).toHaveBeenCalledWith(101);
        expect(result.current.answers[101]).toEqual({ blocked: null, push: disabled, error: null });
        expect(result.current.confirmShopId).toBeNull();
    });
});

describe("useAggregators: stability", () => {
    it("keeps its actions the same functions across renders, reads and sends", async () => {
        const { result, rerender } = await renderLoaded();
        const before = result.current;

        rerender();
        await act(async () => result.current.reload());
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
            const { result } = await renderAsking();
            const before = result.current;

            await act(async () => {
                await i18n.changeLanguage("ar");
            });
            mockDryRunKeeta.mockRejectedValue(new Error(""));
            await act(async () => result.current.confirmSend());

            for (const name of STABLE_ACTIONS) {
                expect(result.current[name]).toBe(before[name]);
            }
            expect(result.current.sendError).toBe("فشل الطلب");
        });
    });
});

describe("useAggregators: Sync to channels (sendAll)", () => {
    beforeEach(() => {
        mockFetchAggregators.mockResolvedValue(BOTH_SHOPS);
    });

    async function renderBoth(): Promise<View> {
        const view = renderHook(() => useAggregators());
        act(() => view.result.current.ensureLoaded());
        await waitFor(() => expect(shopIds(view.result.current)).toEqual([101, 202]));
        return view;
    }

    it("checks and pushes every store in the overview's order, one after another, and answers true", async () => {
        mockDryRunKeeta.mockImplementation(async target => makeSyncReport({ shopId: shopOf(target) ?? undefined }));
        mockPushKeeta.mockImplementation(async shopId => ({ ...SUBMITTED, shopId }));
        const view = await renderBoth();

        let answered = false;
        await act(async () => {
            answered = await view.result.current.sendAll();
        });

        expect(answered).toBe(true);
        expect(mockDryRunKeeta.mock.calls.map(([target]) => shopOf(target))).toEqual([101, 202]);
        expect(mockPushKeeta.mock.calls.map(([shopId]) => shopId)).toEqual([101, 202]);
        expect(view.result.current.answers[101]?.push?.shopId).toBe(101);
        expect(view.result.current.answers[202]?.push?.shopId).toBe(202);
        expect(view.result.current.working).toBeNull();
        expect(view.result.current.sendError).toBeNull();
    });

    it("does not push a store whose check is not clean, and still syncs the next one", async () => {
        mockDryRunKeeta.mockImplementation(async target => (shopOf(target) === 101 ? INVALID : makeSyncReport({ shopId: shopOf(target) ?? undefined })));
        mockPushKeeta.mockResolvedValue(SUBMITTED);
        const view = await renderBoth();

        let answered = false;
        await act(async () => {
            answered = await view.result.current.sendAll();
        });

        expect(answered).toBe(true);
        expect(view.result.current.answers[101]?.blocked).toBe(INVALID);
        expect(mockPushKeeta.mock.calls.map(([shopId]) => shopId)).toEqual([202]);
    });

    it("stops at a request that fails outright, answers false, and says why", async () => {
        mockDryRunKeeta.mockRejectedValue(new MenuAdminApiError(503, null, "Request failed (HTTP 503)"));
        const view = await renderBoth();

        let answered = true;
        await act(async () => {
            answered = await view.result.current.sendAll();
        });

        expect(answered).toBe(false);
        expect(mockDryRunKeeta).toHaveBeenCalledTimes(1);
        expect(mockPushKeeta).not.toHaveBeenCalled();
        expect(view.result.current.sendError).toContain("Request failed (HTTP 503)");
        expect(view.result.current.working).toBeNull();
    });

    it("marks the store being worked on while the sync is out, and refuses a second sync meanwhile", async () => {
        const check = deferred<KeetaSyncReportTO>();
        mockDryRunKeeta.mockReturnValueOnce(check.promise).mockResolvedValue(INVALID);
        const view = await renderBoth();

        let first: Promise<boolean> = Promise.resolve(false);
        act(() => {
            first = view.result.current.sendAll();
        });
        expect(view.result.current.working).toEqual({ shopId: 101, work: "check" });
        let second = true;
        await act(async () => {
            second = await view.result.current.sendAll();
        });
        expect(second).toBe(false);

        await act(async () => {
            check.resolve(INVALID);
            await first;
        });
        expect(mockDryRunKeeta).toHaveBeenCalledTimes(2);
        expect(view.result.current.working).toBeNull();
    });

    it("answers true and sends nothing while no store is known", async () => {
        const view = renderHook(() => useAggregators());

        let answered = false;
        await act(async () => {
            answered = await view.result.current.sendAll();
        });

        expect(answered).toBe(true);
        expect(mockDryRunKeeta).not.toHaveBeenCalled();
    });
});
