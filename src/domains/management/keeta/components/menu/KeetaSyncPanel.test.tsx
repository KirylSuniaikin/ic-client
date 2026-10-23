import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "../../../../../shared/i18n";

import { KeetaSyncPanel } from "./KeetaSyncPanel";
import { ManagementBranchScopeProvider } from "../../../_shared/context/ManagementBranchScope";
import { fetchKeetaSyncs, syncKeetaMenu } from "../../../../../shared/api/keeta";
import { KeetaApiError } from "../../types";
import type { KeetaShopTO, KeetaSyncLogTO, KeetaSyncReportTO } from "../../types";
import {
    BRANCHES,
    BRANCH_ADLIYA_ID,
    BRANCH_SEEF_ID,
    makeIssue,
    makeShop,
    makeSyncLog,
    makeSyncReport,
} from "../../keetaFixtures.testutil";

jest.mock("../../../../../shared/api/keeta");

const mockSync = jest.mocked(syncKeetaMenu);
const mockHistory = jest.mocked(fetchKeetaSyncs);

const SHOP_SEEF = makeShop();
const SHOP_ADLIYA = makeShop({ shopId: 202, name: "IC Pizza Adliya", branchId: BRANCH_ADLIYA_ID });

function renderPanel(shops: KeetaShopTO[] = [SHOP_SEEF]): void {
    render(
        <ManagementBranchScopeProvider branches={BRANCHES} homeBranch={BRANCHES[0]}>
            <KeetaSyncPanel shops={shops} />
        </ManagementBranchScopeProvider>
    );
}

async function openReview(): Promise<void> {
    fireEvent.click(screen.getByTestId("keeta-sync-start"));
    await screen.findByTestId("keeta-sync-review");
    await screen.findByTestId("keeta-sync-verdict");
}

beforeEach(() => {
    mockSync.mockReset();
    mockHistory.mockReset();
    mockHistory.mockResolvedValue([]);
});

describe("KeetaSyncPanel: dry run, confirm, live", () => {
    it("checks the menu first, shows counts, errors and warnings, and sends nothing live yet", async () => {
        mockSync.mockResolvedValue(
            makeSyncReport({
                warnings: [makeIssue({ code: "SPECIALTY_CAPPED", openItemCode: null, message: "Only 15 products can be featured" })],
            })
        );
        renderPanel();

        await openReview();

        expect(mockSync).toHaveBeenCalledTimes(1);
        expect(mockSync).toHaveBeenCalledWith({ shopId: 101 }, true);
        expect(screen.getByTestId("keeta-sync-verdict").textContent).toContain("The menu passed every check.");
        expect(screen.getByTestId("keeta-sync-count-spus").textContent).toContain("31");
        expect(screen.getByTestId("keeta-sync-count-excluded").textContent).toContain("3");
        expect(screen.getByTestId("keeta-sync-warnings").textContent).toContain("SPECIALTY_CAPPED");
        expect(screen.getByTestId("keeta-sync-warnings").textContent).toContain("Only 15 products can be featured");
        expect((screen.getByTestId("keeta-sync-send") as HTMLButtonElement).disabled).toBe(false);
    });

    it("sends live only after the owner confirms, shows the task id, and reloads the history", async () => {
        mockSync
            .mockResolvedValueOnce(makeSyncReport())
            .mockResolvedValueOnce(makeSyncReport({ outcome: "SUBMITTED", taskId: 777, syncId: 9, payload: null }));
        renderPanel();
        await waitFor(() => expect(mockHistory).toHaveBeenCalledTimes(1));
        await openReview();

        fireEvent.click(screen.getByTestId("keeta-sync-send"));

        const result = await screen.findByTestId("keeta-sync-live-result");
        expect(mockSync).toHaveBeenLastCalledWith({ shopId: 101 }, false);
        expect(result.textContent).toContain("Sent to Keeta.");
        expect(result.textContent).toContain("Keeta task 777");
        await waitFor(() => expect(mockHistory).toHaveBeenCalledTimes(2));
        await waitFor(() => expect(screen.queryByTestId("keeta-sync-verdict")).toBeNull());
    });

    it("keeps Send disabled for an invalid menu and lists the errors", async () => {
        mockSync.mockResolvedValue(
            makeSyncReport({ valid: false, errors: [makeIssue(), makeIssue({ code: "EMPTY_GROUP", openItemCode: "grp-3", message: "Group has no options" })] })
        );
        renderPanel();

        await openReview();

        expect(screen.getByTestId("keeta-sync-verdict").textContent).toContain("The menu has 2 errors");
        expect(screen.getByTestId("keeta-sync-errors").textContent).toContain("MISSING_PRICE");
        expect(screen.getByTestId("keeta-sync-errors").textContent).toContain("spu-12");
        expect(screen.getByTestId("keeta-sync-errors").textContent).toContain("Group has no options");
        expect((screen.getByTestId("keeta-sync-send") as HTMLButtonElement).disabled).toBe(true);
        expect(screen.getByTestId("keeta-sync-blocked").textContent).toContain("Fix the errors above");
        fireEvent.click(screen.getByTestId("keeta-sync-send"));
        expect(mockSync).toHaveBeenCalledTimes(1);
    });

    it("sends nothing when the owner cancels the review", async () => {
        mockSync.mockResolvedValue(makeSyncReport());
        renderPanel();
        await openReview();

        fireEvent.click(screen.getByTestId("keeta-sync-cancel"));

        await waitFor(() => expect(screen.queryByTestId("keeta-sync-verdict")).toBeNull());
        expect(mockSync).toHaveBeenCalledTimes(1);
    });

    it("shows the backend's DISABLED answer to a live sync", async () => {
        mockSync
            .mockResolvedValueOnce(makeSyncReport())
            .mockResolvedValueOnce(makeSyncReport({ outcome: "DISABLED", valid: false, counts: null, payloadHash: null, payload: null }));
        renderPanel();
        await openReview();

        fireEvent.click(screen.getByTestId("keeta-sync-send"));

        expect((await screen.findByTestId("keeta-sync-live-result")).textContent)
            .toContain("The Keeta integration is switched off, so nothing was sent.");
    });

    it("shows Keeta's code and message when Keeta rejects the menu", async () => {
        mockSync
            .mockResolvedValueOnce(makeSyncReport())
            .mockResolvedValueOnce(
                makeSyncReport({
                    outcome: "KEETA_REJECTED",
                    valid: false,
                    errors: [{ code: "KEETA_107000711", openItemCode: null, message: "Menu format invalid" }],
                })
            );
        renderPanel();
        await openReview();

        fireEvent.click(screen.getByTestId("keeta-sync-send"));

        const result = await screen.findByTestId("keeta-sync-live-result");
        expect(result.textContent).toContain("Keeta refused the request.");
        expect(result.textContent).toContain("KEETA_107000711");
        expect(result.textContent).toContain("Menu format invalid");
    });

    it("shows a refusal at the dry run in words and offers no confirmation", async () => {
        mockSync.mockResolvedValue(makeSyncReport({ outcome: "SHOP_NOT_MAPPED", valid: false, counts: null, payload: null }));
        renderPanel();

        fireEvent.click(screen.getByTestId("keeta-sync-start"));

        expect((await screen.findByTestId("keeta-sync-refusal")).textContent).toContain("This shop is not linked to a branch yet");
        expect(screen.queryByTestId("keeta-sync-review")).toBeNull();
        expect(screen.queryByTestId("keeta-sync-send")).toBeNull();
    });

    it("shows the message of a request that failed outright", async () => {
        mockSync.mockRejectedValue(new KeetaApiError("Give exactly one of shopId and branchId", 400));
        renderPanel();

        fireEvent.click(screen.getByTestId("keeta-sync-start"));

        expect((await screen.findByTestId("keeta-sync-error")).textContent).toBe("Give exactly one of shopId and branchId");
    });

    it("sends one dry run for a double click", async () => {
        let finish: (value: KeetaSyncReportTO) => void = () => undefined;
        mockSync.mockReturnValue(new Promise(resolve => { finish = resolve; }));
        renderPanel();
        const start = screen.getByTestId("keeta-sync-start") as HTMLButtonElement;

        fireEvent.click(start);
        fireEvent.click(start);

        await waitFor(() => expect(start.disabled).toBe(true));
        expect(mockSync).toHaveBeenCalledTimes(1);
        finish(makeSyncReport());
        await screen.findByTestId("keeta-sync-verdict");
    });
});

describe("KeetaSyncPanel: target", () => {
    it("without a mapped shop can only check a branch and never send", async () => {
        mockSync.mockResolvedValue(makeSyncReport({ shopId: null }));
        renderPanel([makeShop({ branchId: null })]);

        expect(screen.getByTestId("keeta-sync-no-shop")).toBeTruthy();
        expect(screen.getByTestId("keeta-sync-start").textContent).toBe("Check menu");
        fireEvent.click(screen.getByTestId("keeta-sync-start"));
        await screen.findByTestId("keeta-sync-verdict");

        expect(mockSync).toHaveBeenCalledWith({ branchId: BRANCH_SEEF_ID }, true);
        expect((screen.getByTestId("keeta-sync-send") as HTMLButtonElement).disabled).toBe(true);
        expect(screen.getByTestId("keeta-sync-blocked").textContent).toContain("A live sync needs a Keeta shop linked to a branch");
    });

    it("lets the owner pick which branch to check when no shop is mapped", async () => {
        mockSync.mockResolvedValue(makeSyncReport({ shopId: null }));
        renderPanel([]);

        fireEvent.mouseDown(within(screen.getByTestId("keeta-sync-branch")).getByRole("combobox"));
        fireEvent.click(screen.getByRole("option", { name: "Adliya" }));
        fireEvent.click(screen.getByTestId("keeta-sync-start"));
        await screen.findByTestId("keeta-sync-verdict");

        expect(mockSync).toHaveBeenCalledWith({ branchId: BRANCH_ADLIYA_ID }, true);
    });

    it("ignores a removed shop and a shop with no branch", async () => {
        mockSync.mockResolvedValue(makeSyncReport({ shopId: 303 }));
        renderPanel([
            makeShop({ shopId: 101, removedAt: "2026-10-20T10:00:00" }),
            makeShop({ shopId: 202, branchId: null }),
            makeShop({ shopId: 303, name: "IC Pizza Juffair", branchId: BRANCH_ADLIYA_ID }),
        ]);

        fireEvent.click(screen.getByTestId("keeta-sync-start"));
        await screen.findByTestId("keeta-sync-verdict");

        expect(mockSync).toHaveBeenCalledWith({ shopId: 303 }, true);
        expect(screen.getByTestId("keeta-sync-target").textContent).toContain("IC Pizza Juffair (303) · Adliya");
    });

    it("offers a shop select when more than one shop can be synced, and follows the choice", async () => {
        mockSync.mockResolvedValue(makeSyncReport({ shopId: 202 }));
        renderPanel([SHOP_SEEF, SHOP_ADLIYA]);
        await waitFor(() => expect(mockHistory).toHaveBeenLastCalledWith(101, 20));

        fireEvent.mouseDown(within(screen.getByTestId("keeta-sync-shop")).getByRole("combobox"));
        fireEvent.click(screen.getByRole("option", { name: "IC Pizza Adliya (202) · Adliya" }));
        await waitFor(() => expect(mockHistory).toHaveBeenLastCalledWith(202, 20));
        fireEvent.click(screen.getByTestId("keeta-sync-start"));
        await screen.findByTestId("keeta-sync-verdict");

        expect(mockSync).toHaveBeenCalledWith({ shopId: 202 }, true);
    });
});

describe("KeetaSyncPanel: history", () => {
    it("shows state, who asked and when, counts and the result time", async () => {
        mockHistory.mockResolvedValue([makeSyncLog()]);
        renderPanel();

        const row = await screen.findByTestId("keeta-sync-1");
        expect(screen.getByTestId("keeta-sync-state-1").textContent).toBe("Completed");
        expect(row.textContent).toContain("Requested by owner at 2026-10-22 20:00");
        expect(row.textContent).toContain("4 categories · 31 products · 12 groups · 80 options");
        expect(row.textContent).toContain("Result received 2026-10-22 20:01, 0 product errors");
    });

    it("keeps errors and picture errors behind a toggle, then shows them with Keeta's codes", async () => {
        mockHistory.mockResolvedValue([
            makeSyncLog({
                state: "COMPLETED_WITH_ERRORS",
                errorCount: 1,
                errors: [{ openItemCode: "spu-12", name: "Margherita", code: 107000500, message: "Price missing" }],
                pictureResultAt: "2026-10-22T20:05:00",
                pictureErrorCount: 1,
                pictureErrors: [{ openItemCode: "spu-13", name: "Pepperoni", url: "https://img/x.jpg", code: 107000600, message: "Picture too small" }],
            }),
        ]);
        renderPanel();
        await screen.findByTestId("keeta-sync-1");
        expect(screen.queryByTestId("keeta-sync-errors-1")).toBeNull();

        fireEvent.click(screen.getByTestId("keeta-sync-toggle-1"));

        expect((await screen.findByTestId("keeta-sync-errors-1")).textContent).toContain("107000500");
        expect(screen.getByTestId("keeta-sync-errors-1").textContent).toContain("spu-12");
        expect(screen.getByTestId("keeta-sync-errors-1").textContent).toContain("Price missing");
        expect(screen.getByTestId("keeta-sync-picture-errors-1").textContent).toContain("Picture too small");
    });

    it("shows the namespace's placeholder for a Keeta error that came without a code", async () => {
        mockHistory.mockResolvedValue([
            makeSyncLog({
                state: "COMPLETED_WITH_ERRORS",
                errorCount: 1,
                errors: [{ openItemCode: "spu-12", name: "Margherita", code: null, message: "Price missing" }],
            }),
        ]);
        renderPanel();
        fireEvent.click(await screen.findByTestId("keeta-sync-toggle-1"));

        expect((await screen.findByTestId("keeta-sync-errors-1")).querySelector("strong")?.textContent).toBe("—");
    });

    it("words a history failure that carries no message from the namespace", async () => {
        mockHistory.mockRejectedValue("boom");
        renderPanel();

        expect((await screen.findByTestId("keeta-history-error")).textContent).toBe("Request failed");
    });

    it("says a result we did not ask for was reported by Keeta", async () => {
        mockHistory.mockResolvedValue([makeSyncLog({ state: "UNSOLICITED", requestedBy: null, requestedAt: null })]);
        renderPanel();

        const row = await screen.findByTestId("keeta-sync-1");
        expect(row.textContent).toContain("Keeta reported a result we did not request.");
    });

    it("says a pending sync is waiting for Keeta", async () => {
        mockHistory.mockResolvedValue([makeSyncLog({ state: "PENDING", resultAt: null, errorCount: null })]);
        renderPanel();

        const row = await screen.findByTestId("keeta-sync-1");
        expect(screen.getByTestId("keeta-sync-state-1").textContent).toBe("Waiting for Keeta");
        expect(row.textContent).toContain("Waiting for Keeta's result");
    });

    it("asks for the newest 20 of the target shop", async () => {
        renderPanel();

        await waitFor(() => expect(mockHistory).toHaveBeenCalledWith(101, 20));
        expect((await screen.findByTestId("keeta-history-empty")).textContent).toContain("No sync has been sent yet.");
    });

    it("shows a history that failed to load instead of an empty one", async () => {
        mockHistory.mockRejectedValue(new KeetaApiError("Access Denied", 403));
        renderPanel();

        expect((await screen.findByTestId("keeta-history-error")).textContent).toBe("Access Denied");
        expect(screen.queryByTestId("keeta-history-empty")).toBeNull();
    });

    it("asks for every shop's syncs when no shop is mapped, and names the shop on each row", async () => {
        mockHistory.mockResolvedValue([makeSyncLog({ shopId: 202 })]);
        renderPanel([]);

        await waitFor(() => expect(mockHistory).toHaveBeenCalledWith(undefined, 20));
        expect((await screen.findByTestId("keeta-sync-1")).textContent).toContain("Shop 202");
    });
});

describe("KeetaSyncPanel: the live step and its refusals", () => {
    it("sends one live request for a double click on Send, and holds Cancel while it runs", async () => {
        let finish: (value: KeetaSyncReportTO) => void = () => undefined;
        mockSync
            .mockResolvedValueOnce(makeSyncReport())
            .mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
        renderPanel();
        await openReview();
        const send = screen.getByTestId("keeta-sync-send") as HTMLButtonElement;

        fireEvent.click(send);
        fireEvent.click(send);

        await waitFor(() => expect(send.disabled).toBe(true));
        expect((screen.getByTestId("keeta-sync-cancel") as HTMLButtonElement).disabled).toBe(true);
        expect(mockSync).toHaveBeenCalledTimes(2);
        expect(mockSync).toHaveBeenLastCalledWith({ shopId: 101 }, false);
        finish(makeSyncReport({ outcome: "SUBMITTED", taskId: 5, payload: null }));
        await screen.findByTestId("keeta-sync-live-result");
    });

    // Pins that Escape does dismiss the review, so the "stays open" test below proves the sending guard.
    it("dismisses the review on Escape before anything is sent", async () => {
        mockSync.mockResolvedValue(makeSyncReport());
        renderPanel();
        await openReview();

        fireEvent.keyDown(screen.getByTestId("keeta-sync-review"), { key: "Escape" });

        await waitFor(() => expect(screen.queryByTestId("keeta-sync-verdict")).toBeNull());
        expect(mockSync).toHaveBeenCalledTimes(1);
    });

    it("keeps the review open when the sheet is dismissed while the live request is out", async () => {
        let finish: (value: KeetaSyncReportTO) => void = () => undefined;
        mockSync
            .mockResolvedValueOnce(makeSyncReport())
            .mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
        renderPanel();
        await openReview();
        fireEvent.click(screen.getByTestId("keeta-sync-send"));
        await waitFor(() => expect((screen.getByTestId("keeta-sync-send") as HTMLButtonElement).disabled).toBe(true));

        fireEvent.keyDown(screen.getByTestId("keeta-sync-review"), { key: "Escape" });

        expect(screen.getByTestId("keeta-sync-verdict")).toBeTruthy();
        finish(makeSyncReport({ outcome: "SUBMITTED", taskId: 5, payload: null }));
        await screen.findByTestId("keeta-sync-live-result");
    });

    it("shows a live sync that failed outright, closes the review, and still reloads the history", async () => {
        mockSync
            .mockResolvedValueOnce(makeSyncReport())
            .mockRejectedValueOnce(new KeetaApiError("Request failed (HTTP 500)", 500));
        renderPanel();
        await waitFor(() => expect(mockHistory).toHaveBeenCalledTimes(1));
        await openReview();

        fireEvent.click(screen.getByTestId("keeta-sync-send"));

        expect((await screen.findByTestId("keeta-sync-error")).textContent).toBe("Request failed (HTTP 500)");
        await waitFor(() => expect(screen.queryByTestId("keeta-sync-verdict")).toBeNull());
        await waitFor(() => expect(mockHistory).toHaveBeenCalledTimes(2));
        expect(screen.queryByTestId("keeta-sync-live-result")).toBeNull();
    });

    it("lists the errors of a menu the live sync found invalid", async () => {
        mockSync
            .mockResolvedValueOnce(makeSyncReport())
            .mockResolvedValueOnce(
                makeSyncReport({
                    outcome: "INVALID",
                    valid: false,
                    errors: [makeIssue({ code: "EMPTY_GROUP", openItemCode: "grp-3", message: "Group has no options" })],
                })
            );
        renderPanel();
        await openReview();

        fireEvent.click(screen.getByTestId("keeta-sync-send"));

        const result = await screen.findByTestId("keeta-sync-live-result");
        expect(result.textContent).toContain("Not sent: the data has errors that must be fixed first.");
        expect(result.textContent).toContain("EMPTY_GROUP");
        expect(result.textContent).toContain("grp-3");
        expect(result.textContent).toContain("Group has no options");
    });

    it.each([
        ["NO_ACTIVE_TOKEN", "There is no active Keeta authorization"],
        ["BUSY", "Another menu, store or hours operation is running"],
        ["SHOP_REMOVED", "This shop has left the authorized list"],
    ] as const)("shows the live %s answer in words", async (outcome, wording) => {
        mockSync
            .mockResolvedValueOnce(makeSyncReport())
            .mockResolvedValueOnce(makeSyncReport({ outcome, valid: false, counts: null, payload: null }));
        renderPanel();
        await openReview();

        fireEvent.click(screen.getByTestId("keeta-sync-send"));

        expect((await screen.findByTestId("keeta-sync-live-result")).textContent).toContain(wording);
    });

    it("shows a BUSY refusal at the dry run and offers no confirmation", async () => {
        mockSync.mockResolvedValue(makeSyncReport({ outcome: "BUSY", valid: false, counts: null, payload: null }));
        renderPanel();

        fireEvent.click(screen.getByTestId("keeta-sync-start"));

        expect((await screen.findByTestId("keeta-sync-refusal")).textContent).toContain("Another menu, store or hours operation is running");
        expect(screen.queryByTestId("keeta-sync-send")).toBeNull();
    });

    it("hides the last live answer as soon as a new check starts", async () => {
        let finish: (value: KeetaSyncReportTO) => void = () => undefined;
        mockSync
            .mockResolvedValueOnce(makeSyncReport())
            .mockResolvedValueOnce(makeSyncReport({ outcome: "SUBMITTED", taskId: 5, payload: null }))
            .mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
        renderPanel();
        await openReview();
        fireEvent.click(screen.getByTestId("keeta-sync-send"));
        await screen.findByTestId("keeta-sync-live-result");

        fireEvent.click(screen.getByTestId("keeta-sync-start"));

        await waitFor(() => expect(screen.queryByTestId("keeta-sync-live-result")).toBeNull());
        finish(makeSyncReport());
        await screen.findByTestId("keeta-sync-verdict");
    });

    it("offers no check at all when there is neither a shop nor a branch in scope", async () => {
        render(
            <ManagementBranchScopeProvider branches={[]} homeBranch={null}>
                <KeetaSyncPanel shops={[]} />
            </ManagementBranchScopeProvider>
        );
        await screen.findByTestId("keeta-history-empty");

        expect((screen.getByTestId("keeta-sync-start") as HTMLButtonElement).disabled).toBe(true);
        expect(screen.getByTestId("keeta-sync-no-shop")).toBeTruthy();
        expect(mockSync).not.toHaveBeenCalled();
    });

    it("says what a valid dry run found for a branch-only target, with the verdict and counts", async () => {
        mockSync.mockResolvedValue(makeSyncReport({ shopId: null }));
        renderPanel([]);

        fireEvent.click(screen.getByTestId("keeta-sync-start"));

        expect((await screen.findByTestId("keeta-sync-verdict")).textContent).toContain("The menu passed every check.");
        expect(screen.getByTestId("keeta-sync-count-categories").textContent).toContain("4");
    });
});

describe("KeetaSyncPanel: history follows the target", () => {
    it("shows only the rows of the shop that is selected now, even if an earlier read answers last", async () => {
        let answerFirst: (rows: KeetaSyncLogTO[]) => void = () => undefined;
        mockHistory
            .mockReturnValueOnce(new Promise(resolve => { answerFirst = resolve; }))
            .mockResolvedValueOnce([makeSyncLog({ id: 2, shopId: 202, requestedBy: "second-shop-owner" })]);
        renderPanel([SHOP_SEEF, SHOP_ADLIYA]);
        await waitFor(() => expect(mockHistory).toHaveBeenCalledWith(101, 20));

        fireEvent.mouseDown(within(screen.getByTestId("keeta-sync-shop")).getByRole("combobox"));
        fireEvent.click(screen.getByRole("option", { name: "IC Pizza Adliya (202) · Adliya" }));
        await screen.findByTestId("keeta-sync-2");

        // The slow read of the shop the owner already left lands last; async act flushes its update.
        await act(async () => {
            answerFirst([makeSyncLog({ id: 1, shopId: 101, requestedBy: "first-shop-owner" })]);
        });

        expect(mockHistory).toHaveBeenCalledTimes(2);
        expect(screen.queryByTestId("keeta-sync-1")).toBeNull();
        expect(screen.getByTestId("keeta-sync-2").textContent).toContain("second-shop-owner");
    });

    it("reads the history again from the reload button", async () => {
        renderPanel();
        // The button is disabled while a read is running, so wait for the first one to land.
        await screen.findByTestId("keeta-history-empty");
        expect(mockHistory).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByRole("button", { name: "Reload history" }));

        await waitFor(() => expect(mockHistory).toHaveBeenCalledTimes(2));
        expect(mockHistory).toHaveBeenLastCalledWith(101, 20);
    });

    it("clears a previous dry run when the owner picks another shop", async () => {
        mockSync.mockResolvedValue(makeSyncReport({ outcome: "SHOP_NOT_MAPPED", valid: false, counts: null, payload: null }));
        renderPanel([SHOP_SEEF, SHOP_ADLIYA]);
        fireEvent.click(screen.getByTestId("keeta-sync-start"));
        await screen.findByTestId("keeta-sync-refusal");

        fireEvent.mouseDown(within(screen.getByTestId("keeta-sync-shop")).getByRole("combobox"));
        fireEvent.click(screen.getByRole("option", { name: "IC Pizza Adliya (202) · Adliya" }));

        await waitFor(() => expect(screen.queryByTestId("keeta-sync-refusal")).toBeNull());
    });

    it("shows a picture-only result time and its errors for a sync whose pictures answered later", async () => {
        mockHistory.mockResolvedValue([
            makeSyncLog({ pictureResultAt: "2026-10-22T20:05:00", pictureErrorCount: 2, pictureErrors: [] }),
        ]);
        renderPanel();

        const row = await screen.findByTestId("keeta-sync-1");
        expect(row.textContent).toContain("pictures 2026-10-22 20:05, 2 errors");
        expect(screen.queryByTestId("keeta-sync-toggle-1")).toBeNull();
    });
});

