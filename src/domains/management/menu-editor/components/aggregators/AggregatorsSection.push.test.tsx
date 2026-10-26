import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { act, configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import { AggregatorsSection } from "./AggregatorsSection";
import { dryRunKeeta, fetchAggregators, pushKeeta } from "../../../../../shared/api/menuAdmin";
import { MenuAdminApiError } from "../../types";
import type { AggregatorsTO } from "../../types";
import type { KeetaSyncOutcome, KeetaSyncReportTO } from "../../../keeta/types";
import { makeAggregatorShop, makeAggregators } from "../../menuEditorFixtures.testutil";
import { makeIssue, makeSyncLog, makeSyncReport } from "../../../keeta/keetaFixtures.testutil";

jest.mock("../../../../../shared/api/menuAdmin");

// A sheet leaves on a real-time exit transition, and the gate runs this file beside hundreds of others.
configure({ asyncUtilTimeout: 5000 });
jest.setTimeout(20000);

const mockFetchAggregators = jest.mocked(fetchAggregators);
const mockDryRunKeeta = jest.mocked(dryRunKeeta);
const mockPushKeeta = jest.mocked(pushKeeta);

const SHOP_101 = makeAggregatorShop();
const SHOP_202 = makeAggregatorShop({ shopId: 202, shopName: "IC Pizza Riffa", branchId: "branch-b", branchName: "Riffa", lastSync: null, upToDate: null });
const BOTH_STORES = makeAggregators({ shops: [SHOP_101, SHOP_202] });

/** A DRY_RUN with no errors: the one answer that lets a store be sent. */
const CLEAN = makeSyncReport();
const INVALID_MENU = makeSyncReport({ valid: false, errors: [makeIssue()] });
const SUBMITTED = makeSyncReport({ outcome: "SUBMITTED", taskId: 777, syncId: 9, payload: null });

/** What a push can be refused with besides KEETA_REJECTED and DISABLED (tested on their own), and the words the row shows for it. */
const PUSH_REFUSALS: Array<[KeetaSyncOutcome, string]> = [
    ["INVALID", "Not sent: the data has errors that must be fixed first."],
    ["KEETA_UNREACHABLE", "Keeta could not be reached."],
    ["SHOP_NOT_MAPPED", "This shop is not linked to a branch yet."],
    ["BUSY", "Another menu, store or hours operation is running. Try again in a moment."],
];

/** What a push can fail with before it answers anything (the 500 is tested on its own), and the words the confirm shows for it. */
const PUSH_FAILURES: Array<[string, Error, string]> = [
    ["a 400", new MenuAdminApiError(400, null, "Give exactly one of shopId and branchId"), "Give exactly one of shopId and branchId"],
    ["a 401", new MenuAdminApiError(401, null, "Session expired"), "Session expired"],
    ["a 403", new MenuAdminApiError(403, null, "Forbidden"), "Forbidden"],
    ["a network failure", new TypeError("Failed to fetch"), "Failed to fetch"],
    ["a failure that carries no message", new Error(""), "Request failed"],
];

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
    let resolve: (value: T) => void = () => undefined;
    const promise = new Promise<T>(settle => {
        resolve = settle;
    });
    return { promise, resolve };
}

/** A press and a release on the dimmed area round the dialog: MUI counts a backdrop click only when both land there. */
function clickBackdrop(): void {
    // eslint-disable-next-line testing-library/no-node-access -- the backdrop is the dialog paper's container; no role or text reaches it
    const container = screen.getByRole("dialog").parentElement;
    if (container === null) throw new Error("the dialog has no container");
    fireEvent.mouseDown(container);
    fireEvent.click(container);
}

function textOf(testId: string): string {
    return screen.getByTestId(testId).textContent ?? "";
}

function buttonOf(testId: string): HTMLButtonElement {
    const element = screen.getByTestId(testId);
    if (!(element instanceof HTMLButtonElement)) throw new Error(`${testId} is not a button`);
    return element;
}

async function renderLoaded(): Promise<void> {
    render(<AggregatorsSection />);
    await screen.findByTestId("menu-aggregators-shop-101");
}

/** Checks a store and closes the review, as the owner does before sending. */
async function checkStore(shopId: number): Promise<void> {
    fireEvent.click(screen.getByTestId(`menu-aggregators-check-${shopId}`));
    await screen.findByTestId("menu-aggregators-verdict");
    fireEvent.click(screen.getByTestId("menu-aggregators-review-close"));
    await waitFor(() => expect(screen.queryByTestId("menu-aggregators-review")).toBeNull());
}

async function renderChecked(): Promise<void> {
    await renderLoaded();
    await checkStore(101);
}

/** Sends the store and waits for the confirm to show. */
async function openConfirm(shopId = 101): Promise<HTMLElement> {
    fireEvent.click(screen.getByTestId(`menu-aggregators-send-${shopId}`));
    return screen.findByTestId("menu-aggregators-confirm");
}

async function confirmSend(): Promise<void> {
    fireEvent.click(await screen.findByTestId("menu-aggregators-confirm-confirm"));
}

beforeEach(() => {
    mockFetchAggregators.mockResolvedValue(makeAggregators());
    mockDryRunKeeta.mockResolvedValue(CLEAN);
    mockPushKeeta.mockResolvedValue(SUBMITTED);
});

describe("AggregatorsSection: the gate on Send", () => {
    it("keeps Send disabled before any check", async () => {
        await renderLoaded();

        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(true);
        fireEvent.click(buttonOf("menu-aggregators-send-101"));
        expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull();
    });

    it("keeps Send disabled after a check that found errors", async () => {
        mockDryRunKeeta.mockResolvedValue(INVALID_MENU);

        await renderLoaded();
        await checkStore(101);

        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(true);
        fireEvent.click(buttonOf("menu-aggregators-send-101"));
        expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull();
        expect(mockPushKeeta).not.toHaveBeenCalled();
    });

    it("enables Send after a clean check", async () => {
        await renderChecked();

        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(false);
    });

    it("takes Send away again when the next check finds errors", async () => {
        await renderChecked();
        mockDryRunKeeta.mockResolvedValue(INVALID_MENU);

        await checkStore(101);

        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(true);
    });

    it("takes Send away when the next check fails outright, and says why on the row", async () => {
        await renderChecked();
        mockDryRunKeeta.mockRejectedValue(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));

        fireEvent.click(screen.getByTestId("menu-aggregators-check-101"));

        expect((await screen.findByTestId("menu-aggregators-shop-error-101")).textContent).toBe("Request failed (HTTP 500)");
        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(true);
        expect(screen.queryByTestId("menu-aggregators-review")).toBeNull();
    });

    it("takes Send away when the next check is refused, and words the refusal on the row", async () => {
        await renderChecked();
        mockDryRunKeeta.mockResolvedValue(makeSyncReport({ outcome: "BUSY", valid: false, counts: null, payload: null }));

        fireEvent.click(screen.getByTestId("menu-aggregators-check-101"));

        expect((await screen.findByTestId("menu-aggregators-check-result-101")).textContent)
            .toContain("Another menu, store or hours operation is running.");
        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(true);
        expect(screen.queryByTestId("menu-aggregators-review")).toBeNull();
    });

    it("takes Send away while the next check is out, and gives it back when that check is clean", async () => {
        await renderChecked();
        const next = deferred<KeetaSyncReportTO>();
        mockDryRunKeeta.mockReturnValue(next.promise);

        fireEvent.click(screen.getByTestId("menu-aggregators-check-101"));

        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(true);
        await act(async () => next.resolve(CLEAN));
        await screen.findByTestId("menu-aggregators-verdict");
        fireEvent.click(screen.getByTestId("menu-aggregators-review-close"));
        await waitFor(() => expect(buttonOf("menu-aggregators-send-101").disabled).toBe(false));
    });
});

describe("AggregatorsSection: confirming the send", () => {
    it("asks first, naming the store, and sends nothing when the owner cancels", async () => {
        await renderChecked();

        const confirm = await openConfirm();

        expect(confirm.textContent).toContain("Send the menu to Keeta?");
        expect(confirm.textContent).toContain("Keeta's menu for IC Pizza Al Hidd is replaced by ours as it is now: items, prices, options and photos.");
        expect(textOf("menu-aggregators-confirm-confirm")).toBe("Send to Keeta");
        expect(textOf("menu-aggregators-confirm-cancel")).toBe("Cancel");
        expect(mockPushKeeta).not.toHaveBeenCalled();
        fireEvent.click(screen.getByTestId("menu-aggregators-confirm-cancel"));
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
        expect(mockPushKeeta).not.toHaveBeenCalled();
        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(false);
    });

    it("keeps the store's name in the confirm while it fades out", async () => {
        await renderChecked();
        await openConfirm();

        fireEvent.click(screen.getByTestId("menu-aggregators-confirm-cancel"));

        // The first frame after Cancel: the sheet is closing, and still says which store it asked about.
        expect(textOf("menu-aggregators-confirm")).toContain("Keeta's menu for IC Pizza Al Hidd is replaced");
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
    });

    it("sends the store on Confirm, words Keeta's answer and the task, and shows the new sync after reading the stores again", async () => {
        const second = deferred<AggregatorsTO>();
        mockFetchAggregators.mockResolvedValueOnce(makeAggregators()).mockReturnValueOnce(second.promise);
        await renderChecked();
        await openConfirm();

        await confirmSend();

        const result = await screen.findByTestId("menu-aggregators-push-result-101");
        expect(mockPushKeeta).toHaveBeenCalledTimes(1);
        expect(mockPushKeeta).toHaveBeenCalledWith(101);
        expect(result.textContent).toContain("Sent to Keeta.");
        expect(result.textContent).toContain("Keeta task 777.");
        await waitFor(() => expect(mockFetchAggregators).toHaveBeenCalledTimes(2));
        // The row stays while the stores are read again, and Send is spent: the next send needs a new check.
        expect(textOf("menu-aggregators-last-sync-101")).toBe("Last sync 2026-10-22 20:00");
        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(true);
        const sent = makeSyncLog({ id: 2, state: "PENDING", requestedAt: "2026-10-23T09:15:00", resultAt: null });
        await act(async () => second.resolve(makeAggregators({ shops: [makeAggregatorShop({ lastSync: sent })] })));
        expect(textOf("menu-aggregators-last-sync-101")).toBe("Last sync 2026-10-23 09:15");
        expect(textOf("menu-aggregators-last-sync-state-101")).toBe("Waiting for Keeta");
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
        expect(textOf("menu-aggregators-push-result-101")).toContain("Sent to Keeta.");
    });

    it("shows no loader and no error while the stores are read again after the push: the rows stay", async () => {
        const second = deferred<AggregatorsTO>();
        mockFetchAggregators.mockResolvedValueOnce(makeAggregators()).mockReturnValueOnce(second.promise);
        await renderChecked();
        await openConfirm();

        await confirmSend();

        await screen.findByTestId("menu-aggregators-push-result-101");
        await waitFor(() => expect(mockFetchAggregators).toHaveBeenCalledTimes(2));
        expect(screen.queryByTestId("menu-aggregators-loading")).toBeNull();
        expect(screen.queryByTestId("menu-aggregators-error")).toBeNull();
        expect(screen.getByTestId("menu-aggregators-shop-101")).toBeTruthy();
        await act(async () => second.resolve(makeAggregators()));
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
    });

    it("keeps the stores and Keeta's answer on screen when reading the stores again fails, and Retry reads them", async () => {
        mockFetchAggregators
            .mockResolvedValueOnce(makeAggregators())
            .mockRejectedValueOnce(new MenuAdminApiError(503, null, "Service unavailable"));
        await renderChecked();
        await openConfirm();

        await confirmSend();

        expect((await screen.findByTestId("menu-aggregators-error")).textContent).toContain("Could not load the Keeta stores: Service unavailable");
        expect(screen.getByTestId("menu-aggregators-shop-101")).toBeTruthy();
        expect(textOf("menu-aggregators-push-result-101")).toContain("Sent to Keeta.");
        fireEvent.click(screen.getByTestId("menu-aggregators-retry"));
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-error")).toBeNull());
        expect(mockFetchAggregators).toHaveBeenCalledTimes(3);
        expect(screen.getByTestId("menu-aggregators-shop-101")).toBeTruthy();
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
    });

    it("words a push that was submitted without a task id as just sent", async () => {
        mockPushKeeta.mockResolvedValue(makeSyncReport({ outcome: "SUBMITTED", taskId: null, syncId: null, payload: null }));
        await renderChecked();
        await openConfirm();

        await confirmSend();

        const result = await screen.findByTestId("menu-aggregators-push-result-101");
        expect(result.textContent).toContain("Sent to Keeta.");
        expect(result.textContent).not.toContain("Keeta task");
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
    });

    it("calls a store without a name Shop 101 in the review and in the confirm", async () => {
        mockFetchAggregators.mockResolvedValue(makeAggregators({ shops: [makeAggregatorShop({ shopName: null })] }));
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-aggregators-check-101"));
        await screen.findByTestId("menu-aggregators-verdict");
        expect(textOf("menu-aggregators-review")).toContain("Menu check: Shop 101");
        fireEvent.click(screen.getByTestId("menu-aggregators-review-close"));
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-review")).toBeNull());

        const confirm = await openConfirm();

        expect(confirm.textContent).toContain("Keeta's menu for Shop 101 is replaced");
    });

    it("needs a new check before the store can be sent again", async () => {
        await renderChecked();
        await openConfirm();
        await confirmSend();
        await screen.findByTestId("menu-aggregators-push-result-101");
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(true);

        await checkStore(101);

        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(false);
        expect(screen.queryByTestId("menu-aggregators-push-result-101")).toBeNull();
    });

    it("shows Keeta's refusal in Keeta's own words, with its code, and spends the check", async () => {
        mockPushKeeta.mockResolvedValue(
            makeSyncReport({
                outcome: "KEETA_REJECTED",
                valid: false,
                counts: null,
                errors: [{ code: "KEETA_REJECTED", openItemCode: null, message: "Keeta refused the menu (code 107000711): Menu format invalid" }],
                payload: null,
            })
        );
        await renderChecked();
        await openConfirm();

        await confirmSend();

        const result = await screen.findByTestId("menu-aggregators-push-result-101");
        expect(result.textContent).toContain("Keeta refused the request.");
        expect(result.textContent).toContain("KEETA_REJECTED");
        expect(result.textContent).toContain("Keeta refused the menu (code 107000711): Menu format invalid");
        await waitFor(() => expect(mockFetchAggregators).toHaveBeenCalledTimes(2));
        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(true);
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
    });

    it.each(PUSH_REFUSALS)("words a push refused with %s, with its errors, and spends the check", async (outcome, words) => {
        mockPushKeeta.mockResolvedValue(
            makeSyncReport({ outcome, valid: false, counts: null, errors: [makeIssue({ code: outcome, openItemCode: null, message: "What the backend said" })], payload: null })
        );
        await renderChecked();
        await openConfirm();

        await confirmSend();

        const result = await screen.findByTestId("menu-aggregators-push-result-101");
        expect(result.textContent).toContain(words);
        expect(result.textContent).toContain("What the backend said");
        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(true);
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
    });

    it("says the integration is switched off, in words, when Keeta is off and a push is answered DISABLED", async () => {
        mockFetchAggregators.mockResolvedValue(makeAggregators({ keetaEnabled: false }));
        mockPushKeeta.mockResolvedValue(makeSyncReport({ outcome: "DISABLED", valid: false, counts: null, payload: null }));
        await renderChecked();
        await openConfirm();

        await confirmSend();

        expect((await screen.findByTestId("menu-aggregators-push-result-101")).textContent)
            .toContain("The Keeta integration is switched off, so nothing was sent.");
        expect(textOf("menu-aggregators-keeta-off")).toBe("Integration disabled — nothing is sent to Keeta");
    });

    it("keeps the confirm open with the message when the push fails outright, and Confirm tries again", async () => {
        mockPushKeeta.mockRejectedValueOnce(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));
        await renderChecked();
        await openConfirm();

        await confirmSend();

        expect((await screen.findByTestId("menu-aggregators-confirm-error")).textContent).toBe("Request failed (HTTP 500)");
        expect(screen.getByTestId("menu-aggregators-confirm")).toBeTruthy();
        expect(screen.queryByTestId("menu-aggregators-push-result-101")).toBeNull();
        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(false);
        expect(mockFetchAggregators).toHaveBeenCalledTimes(1);

        await confirmSend();

        expect((await screen.findByTestId("menu-aggregators-push-result-101")).textContent).toContain("Sent to Keeta.");
        expect(mockPushKeeta).toHaveBeenCalledTimes(2);
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
    });

    it.each(PUSH_FAILURES)("keeps the confirm open with the message of %s, and the store sendable", async (_kind, failure, words) => {
        mockPushKeeta.mockRejectedValue(failure);
        await renderChecked();
        await openConfirm();

        await confirmSend();

        expect((await screen.findByTestId("menu-aggregators-confirm-error")).textContent).toBe(words);
        expect(screen.getByTestId("menu-aggregators-confirm")).toBeTruthy();
        expect(screen.queryByTestId("menu-aggregators-push-result-101")).toBeNull();
        expect(buttonOf("menu-aggregators-confirm-confirm").disabled).toBe(false);
        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(false);
        expect(mockFetchAggregators).toHaveBeenCalledTimes(1);
    });

    it("clears the failure when the owner cancels, so the next confirm starts clean", async () => {
        mockPushKeeta.mockRejectedValueOnce(new Error("Failed to fetch"));
        await renderChecked();
        await openConfirm();
        await confirmSend();
        await screen.findByTestId("menu-aggregators-confirm-error");
        fireEvent.click(screen.getByTestId("menu-aggregators-confirm-cancel"));
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());

        await openConfirm();

        expect(screen.queryByTestId("menu-aggregators-confirm-error")).toBeNull();
    });

    it("sends one push for a double click on Confirm, and keeps every button waiting meanwhile", async () => {
        const push = deferred<KeetaSyncReportTO>();
        mockPushKeeta.mockReturnValue(push.promise);
        await renderChecked();
        await openConfirm();
        const confirm = await screen.findByTestId("menu-aggregators-confirm-confirm");

        fireEvent.click(confirm);
        fireEvent.click(confirm);

        expect(mockPushKeeta).toHaveBeenCalledTimes(1);
        expect(buttonOf("menu-aggregators-confirm-confirm").disabled).toBe(true);
        expect(buttonOf("menu-aggregators-confirm-cancel").disabled).toBe(true);
        expect(buttonOf("menu-aggregators-check-101").disabled).toBe(true);
        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(true);
        await act(async () => push.resolve(SUBMITTED));
        expect(await screen.findByTestId("menu-aggregators-push-result-101")).toBeTruthy();
    });

    it("ignores Escape while the push is out, and the confirm stays until Keeta answers", async () => {
        const push = deferred<KeetaSyncReportTO>();
        mockPushKeeta.mockReturnValue(push.promise);
        await renderChecked();
        await openConfirm();
        await confirmSend();

        fireEvent.keyDown(screen.getByTestId("menu-aggregators-confirm"), { key: "Escape", code: "Escape" });
        // Longer than the sheet's exit transition: a sheet that was closing would be gone by now.
        await act(async () => new Promise<void>(settle => setTimeout(settle, 400)));

        expect(screen.getByTestId("menu-aggregators-confirm")).toBeTruthy();
        await act(async () => push.resolve(SUBMITTED));
        expect(await screen.findByTestId("menu-aggregators-push-result-101")).toBeTruthy();
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
    });

    it("lets Escape cancel the confirm while nothing is out", async () => {
        await renderChecked();
        await openConfirm();

        fireEvent.keyDown(screen.getByTestId("menu-aggregators-confirm"), { key: "Escape", code: "Escape" });

        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
        expect(mockPushKeeta).not.toHaveBeenCalled();
    });

    it("ignores the backdrop and the header's Close while the push is out, and the confirm stays until Keeta answers", async () => {
        const push = deferred<KeetaSyncReportTO>();
        mockPushKeeta.mockReturnValue(push.promise);
        await renderChecked();
        await openConfirm();
        await confirmSend();

        clickBackdrop();
        fireEvent.click(within(screen.getByTestId("menu-aggregators-confirm")).getByLabelText("Close"));
        // Longer than the sheet's exit transition: a sheet that was closing would be gone by now.
        await act(async () => new Promise<void>(settle => setTimeout(settle, 400)));

        expect(screen.getByTestId("menu-aggregators-confirm")).toBeTruthy();
        expect(mockPushKeeta).toHaveBeenCalledTimes(1);
        await act(async () => push.resolve(SUBMITTED));
        expect(await screen.findByTestId("menu-aggregators-push-result-101")).toBeTruthy();
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
    });

    it("lets the backdrop cancel the confirm while nothing is out", async () => {
        await renderChecked();
        await openConfirm();

        clickBackdrop();

        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
        expect(mockPushKeeta).not.toHaveBeenCalled();
        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(false);
    });

    it("lets the header's Close cancel the confirm while nothing is out", async () => {
        await renderChecked();
        await openConfirm();

        fireEvent.click(within(screen.getByTestId("menu-aggregators-confirm")).getByLabelText("Close"));

        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
        expect(mockPushKeeta).not.toHaveBeenCalled();
        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(false);
    });
});

describe("AggregatorsSection: several stores", () => {
    beforeEach(() => {
        mockFetchAggregators.mockResolvedValue(BOTH_STORES);
    });

    it("checks the store whose button was pressed and enables only that store's Send", async () => {
        await renderLoaded();

        await checkStore(202);

        expect(mockDryRunKeeta).toHaveBeenCalledTimes(1);
        expect(mockDryRunKeeta).toHaveBeenCalledWith({ shopId: 202 });
        expect(buttonOf("menu-aggregators-send-202").disabled).toBe(false);
        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(true);
    });

    it("names the store the review is about", async () => {
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-aggregators-check-202"));

        await screen.findByTestId("menu-aggregators-verdict");
        expect(textOf("menu-aggregators-review")).toContain("Menu check: IC Pizza Riffa");
    });

    it("sends the store that was checked, and words the answer on that store's row only", async () => {
        await renderLoaded();
        await checkStore(202);

        const confirm = await openConfirm(202);
        expect(confirm.textContent).toContain("Keeta's menu for IC Pizza Riffa is replaced");
        await confirmSend();

        expect(await screen.findByTestId("menu-aggregators-push-result-202")).toBeTruthy();
        expect(mockPushKeeta).toHaveBeenCalledTimes(1);
        expect(mockPushKeeta).toHaveBeenCalledWith(202);
        expect(screen.queryByTestId("menu-aggregators-push-result-101")).toBeNull();
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
    });

    it("sends the store whose Send was pressed, not the store that was checked last", async () => {
        await renderLoaded();
        await checkStore(101);
        await checkStore(202);

        const confirm = await openConfirm(101);
        expect(confirm.textContent).toContain("Keeta's menu for IC Pizza Al Hidd is replaced");
        await confirmSend();

        expect(await screen.findByTestId("menu-aggregators-push-result-101")).toBeTruthy();
        expect(mockPushKeeta).toHaveBeenCalledTimes(1);
        expect(mockPushKeeta).toHaveBeenCalledWith(101);
        expect(screen.queryByTestId("menu-aggregators-push-result-202")).toBeNull();
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
        // The push spent 101's check only; 202's stands.
        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(true);
        expect(buttonOf("menu-aggregators-send-202").disabled).toBe(false);
    });

    it("words a failed check on that store's row only, and leaves the other store's clean check standing", async () => {
        await renderLoaded();
        await checkStore(101);
        mockDryRunKeeta.mockRejectedValue(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));

        fireEvent.click(screen.getByTestId("menu-aggregators-check-202"));

        expect((await screen.findByTestId("menu-aggregators-shop-error-202")).textContent).toBe("Request failed (HTTP 500)");
        expect(screen.queryByTestId("menu-aggregators-shop-error-101")).toBeNull();
        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(false);
        expect(buttonOf("menu-aggregators-send-202").disabled).toBe(true);
    });

    it("words a refused check on that store's row only, and opens no review", async () => {
        await renderLoaded();
        await checkStore(101);
        mockDryRunKeeta.mockResolvedValue(makeSyncReport({ outcome: "SHOP_NOT_MAPPED", valid: false, counts: null, payload: null }));

        fireEvent.click(screen.getByTestId("menu-aggregators-check-202"));

        expect((await screen.findByTestId("menu-aggregators-check-result-202")).textContent).toContain("This shop is not linked to a branch yet");
        expect(screen.queryByTestId("menu-aggregators-check-result-101")).toBeNull();
        expect(screen.queryByTestId("menu-aggregators-review")).toBeNull();
        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(false);
        expect(buttonOf("menu-aggregators-send-202").disabled).toBe(true);
    });

    it("keeps each store's check apart: checking one store leaves the other's Send as it was", async () => {
        await renderLoaded();
        await checkStore(101);
        await checkStore(202);

        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(false);
        expect(buttonOf("menu-aggregators-send-202").disabled).toBe(false);

        mockDryRunKeeta.mockResolvedValue(INVALID_MENU);
        await checkStore(101);

        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(true);
        expect(buttonOf("menu-aggregators-send-202").disabled).toBe(false);
    });

    it("makes every Check and Send wait while a check is out, with the spinner on the store being checked", async () => {
        await renderLoaded();
        await checkStore(202);
        const slow = deferred<KeetaSyncReportTO>();
        mockDryRunKeeta.mockReturnValue(slow.promise);

        fireEvent.click(screen.getByTestId("menu-aggregators-check-101"));

        expect(buttonOf("menu-aggregators-check-101").disabled).toBe(true);
        expect(buttonOf("menu-aggregators-check-202").disabled).toBe(true);
        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(true);
        expect(buttonOf("menu-aggregators-send-202").disabled).toBe(true);
        expect(within(buttonOf("menu-aggregators-check-101")).getByRole("progressbar")).toBeTruthy();
        expect(within(buttonOf("menu-aggregators-check-202")).queryByRole("progressbar")).toBeNull();
        fireEvent.click(screen.getByTestId("menu-aggregators-check-202"));
        expect(mockDryRunKeeta).toHaveBeenCalledTimes(2);
        await act(async () => slow.resolve(CLEAN));
        await screen.findByTestId("menu-aggregators-verdict");
        expect(buttonOf("menu-aggregators-check-202").disabled).toBe(false);
    });

    it("makes every Check and Send wait while a push is out", async () => {
        const push = deferred<KeetaSyncReportTO>();
        mockPushKeeta.mockReturnValue(push.promise);
        await renderLoaded();
        await checkStore(101);
        await checkStore(202);
        await openConfirm(202);
        await confirmSend();

        expect(buttonOf("menu-aggregators-check-101").disabled).toBe(true);
        expect(buttonOf("menu-aggregators-check-202").disabled).toBe(true);
        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(true);
        expect(buttonOf("menu-aggregators-send-202").disabled).toBe(true);
        await act(async () => push.resolve(SUBMITTED));
        await screen.findByTestId("menu-aggregators-push-result-202");
        expect(buttonOf("menu-aggregators-check-101").disabled).toBe(false);
        // The push spent 202's check only; 101's stands.
        expect(buttonOf("menu-aggregators-send-202").disabled).toBe(true);
        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(false);
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
    });
});
