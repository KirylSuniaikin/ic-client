import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { act, configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { alertClasses } from "@mui/material/Alert";
import { chipClasses } from "@mui/material/Chip";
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
const SHOP_202 = makeAggregatorShop({ shopId: 202, shopName: "IC Pizza Riffa", branchId: "branch-b", branchName: "Riffa" });

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
    let resolve: (value: T) => void = () => undefined;
    const promise = new Promise<T>(settle => {
        resolve = settle;
    });
    return { promise, resolve };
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

/** What a dry run can be refused with, and the words the row shows for it. */
const CHECK_REFUSALS: Array<[KeetaSyncOutcome, string]> = [
    ["BUSY", "Another menu, store or hours operation is running. Try again in a moment."],
    ["SHOP_REMOVED", "This shop has left the authorized list, so nothing can be sent for it."],
    ["SHOP_NOT_FOUND", "This shop is not among the authorized Keeta shops."],
    ["NO_ACTIVE_TOKEN", "There is no active Keeta authorization. Authorize the brand in Keeta first."],
];

/** What a dry run can fail with before it answers anything (the 400 is tested on its own), and the words the row shows for it. */
const CHECK_FAILURES: Array<[string, Error, string]> = [
    ["a 401", new MenuAdminApiError(401, null, "Session expired"), "Session expired"],
    ["a 403", new MenuAdminApiError(403, null, "Forbidden"), "Forbidden"],
    ["a 500", new MenuAdminApiError(500, null, "Request failed (HTTP 500)"), "Request failed (HTTP 500)"],
    ["a network failure", new TypeError("Failed to fetch"), "Failed to fetch"],
    ["a failure that carries no message", new Error(""), "Request failed"],
];

/** A check answered with errors: the review opens, and the store may not be sent. */
const INVALID_MENU = makeSyncReport({
    valid: false,
    errors: [makeIssue(), makeIssue({ code: "EMPTY_GROUP", openItemCode: "grp-3", message: "Group has no options" })],
});

beforeEach(() => {
    mockFetchAggregators.mockResolvedValue(makeAggregators());
    mockDryRunKeeta.mockResolvedValue(makeSyncReport());
    mockPushKeeta.mockResolvedValue(makeSyncReport({ outcome: "SUBMITTED", taskId: 777, syncId: 9, payload: null }));
});

describe("AggregatorsSection: reading the stores", () => {
    it("shows the loader while the first read is out, then the store", async () => {
        const read = deferred<AggregatorsTO>();
        mockFetchAggregators.mockReturnValue(read.promise);

        render(<AggregatorsSection />);

        expect(screen.getByTestId("menu-aggregators-loading")).toBeTruthy();
        expect(screen.queryByTestId("menu-aggregators-shop-101")).toBeNull();
        await act(async () => read.resolve(makeAggregators()));
        expect(screen.getByTestId("menu-aggregators-shop-101")).toBeTruthy();
        expect(screen.queryByTestId("menu-aggregators-loading")).toBeNull();
        expect(mockFetchAggregators).toHaveBeenCalledTimes(1);
    });

    it("shows a 22 px loader while the first read is out", () => {
        mockFetchAggregators.mockReturnValue(deferred<AggregatorsTO>().promise);

        render(<AggregatorsSection />);

        expect(screen.getByTestId("menu-aggregators-loading").style.width).toBe("22px");
    });

    it("shows the server's words and Retry when the read fails, then the store after Retry", async () => {
        mockFetchAggregators.mockRejectedValueOnce(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));

        render(<AggregatorsSection />);

        const error = await screen.findByTestId("menu-aggregators-error");
        expect(error.textContent).toContain("Could not load the Keeta stores: Request failed (HTTP 500)");
        expect(screen.queryByTestId("menu-aggregators-loading")).toBeNull();
        expect(screen.queryByTestId("menu-aggregators-shop-101")).toBeNull();
        expect(screen.queryByTestId("menu-aggregators-empty")).toBeNull();
        fireEvent.click(screen.getByTestId("menu-aggregators-retry"));
        expect(await screen.findByTestId("menu-aggregators-shop-101")).toBeTruthy();
        expect(screen.queryByTestId("menu-aggregators-error")).toBeNull();
        expect(mockFetchAggregators).toHaveBeenCalledTimes(2);
    });

    it("shows the loader again while Retry reads", async () => {
        mockFetchAggregators.mockRejectedValueOnce(new Error("Failed to fetch"));
        render(<AggregatorsSection />);
        await screen.findByTestId("menu-aggregators-error");
        const retry = deferred<AggregatorsTO>();
        mockFetchAggregators.mockReturnValue(retry.promise);

        fireEvent.click(screen.getByTestId("menu-aggregators-retry"));

        expect(screen.getByTestId("menu-aggregators-loading")).toBeTruthy();
        expect(screen.queryByTestId("menu-aggregators-error")).toBeNull();
        await act(async () => retry.resolve(makeAggregators()));
        expect(screen.getByTestId("menu-aggregators-shop-101")).toBeTruthy();
    });

    it("shows the Keeta-off banner word for word, with Check still enabled", async () => {
        mockFetchAggregators.mockResolvedValue(makeAggregators({ keetaEnabled: false }));

        await renderLoaded();

        expect(textOf("menu-aggregators-keeta-off")).toBe("Integration disabled — nothing is sent to Keeta");
        expect(buttonOf("menu-aggregators-check-101").disabled).toBe(false);
    });

    it("shows no banner while Keeta is on", async () => {
        await renderLoaded();

        expect(screen.queryByTestId("menu-aggregators-keeta-off")).toBeNull();
    });

    it("shows the Keeta-off banner as a warning", async () => {
        mockFetchAggregators.mockResolvedValue(makeAggregators({ keetaEnabled: false }));

        await renderLoaded();

        expect(screen.getByTestId("menu-aggregators-keeta-off").classList.contains(alertClasses.colorWarning)).toBe(true);
    });

    it("shows a failed read as an error", async () => {
        mockFetchAggregators.mockRejectedValueOnce(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));

        render(<AggregatorsSection />);

        expect((await screen.findByTestId("menu-aggregators-error")).classList.contains(alertClasses.colorError)).toBe(true);
    });

    it("shows the empty text, and no caption, when no store is linked", async () => {
        mockFetchAggregators.mockResolvedValue(makeAggregators({ shops: [] }));

        render(<AggregatorsSection />);

        expect(await screen.findByTestId("menu-aggregators-empty")).toBeTruthy();
        expect(textOf("menu-aggregators-empty")).toBe("No Keeta store is linked yet. Link one to a branch in Keeta → Shops.");
        expect(screen.queryByTestId("menu-aggregators-caption")).toBeNull();
        expect(screen.queryByTestId("menu-aggregators-loading")).toBeNull();
    });

    it("lists the stores in the order the server gave", async () => {
        mockFetchAggregators.mockResolvedValue(makeAggregators({ shops: [SHOP_202, SHOP_101] }));

        render(<AggregatorsSection />);

        await screen.findByTestId("menu-aggregators-shop-101");
        const rows = screen.getAllByTestId(/^menu-aggregators-shop-\d+$/);
        expect(rows.map(row => row.getAttribute("data-testid"))).toEqual(["menu-aggregators-shop-202", "menu-aggregators-shop-101"]);
    });

    it("shows the caption word for word under the stores", async () => {
        await renderLoaded();

        expect(textOf("menu-aggregators-caption")).toBe("Keeta's answer appears in Keeta → Sync history.");
    });
});

describe("AggregatorsSection: a store's row", () => {
    it("shows its name, its branch, its last sync and how that went, and that it is up to date", async () => {
        await renderLoaded();

        expect(textOf("menu-aggregators-shop-name-101")).toBe("IC Pizza Al Hidd");
        expect(textOf("menu-aggregators-shop-branch-101")).toBe("Al Hidd");
        expect(textOf("menu-aggregators-last-sync-101")).toBe("Last sync 2026-10-22 20:00");
        expect(textOf("menu-aggregators-last-sync-state-101")).toBe("Completed");
        expect(textOf("menu-aggregators-up-to-date-101")).toBe("Up to date");
    });

    it("says the changes are not sent when the menu is not up to date", async () => {
        mockFetchAggregators.mockResolvedValue(makeAggregators({ shops: [makeAggregatorShop({ upToDate: false })] }));

        await renderLoaded();

        expect(textOf("menu-aggregators-up-to-date-101")).toBe("Changes not sent");
    });

    it.each([
        [true, "Up to date", chipClasses.colorSuccess],
        [false, "Changes not sent", chipClasses.colorWarning],
    ] as const)("shows upToDate %s as the chip %s in its own colour", async (upToDate, label, colorClass) => {
        mockFetchAggregators.mockResolvedValue(makeAggregators({ shops: [makeAggregatorShop({ upToDate })] }));

        await renderLoaded();

        const chip = screen.getByTestId("menu-aggregators-up-to-date-101");
        expect(chip.textContent).toBe(label);
        expect(chip.classList.contains(colorClass)).toBe(true);
        expect(chip.classList.contains(chipClasses.sizeSmall)).toBe(true);
    });

    it("says nothing about being up to date when the backend cannot tell", async () => {
        mockFetchAggregators.mockResolvedValue(makeAggregators({ shops: [makeAggregatorShop({ upToDate: null })] }));

        await renderLoaded();

        expect(screen.queryByTestId("menu-aggregators-up-to-date-101")).toBeNull();
        expect(textOf("menu-aggregators-last-sync-101")).toBe("Last sync 2026-10-22 20:00");
    });

    it("says No sync yet, with no state, for a store that was never synced", async () => {
        mockFetchAggregators.mockResolvedValue(makeAggregators({ shops: [makeAggregatorShop({ lastSync: null, upToDate: null })] }));

        await renderLoaded();

        expect(textOf("menu-aggregators-last-sync-101")).toBe("No sync yet");
        expect(screen.queryByTestId("menu-aggregators-last-sync-state-101")).toBeNull();
    });

    it("names a store without a name Shop 101, and one without a branch Not linked to a branch", async () => {
        mockFetchAggregators.mockResolvedValue(
            makeAggregators({ shops: [makeAggregatorShop({ shopName: null, branchId: null, branchName: null })] })
        );

        await renderLoaded();

        expect(textOf("menu-aggregators-shop-name-101")).toBe("Shop 101");
        expect(textOf("menu-aggregators-shop-branch-101")).toBe("Not linked to a branch");
    });

    it("falls back to the result time for a sync nobody requested, and shows its state", async () => {
        const reported = makeSyncLog({ state: "UNSOLICITED", requestedBy: null, requestedAt: null, resultAt: "2026-10-23T08:44:00" });
        mockFetchAggregators.mockResolvedValue(makeAggregators({ shops: [makeAggregatorShop({ lastSync: reported })] }));

        await renderLoaded();

        expect(textOf("menu-aggregators-last-sync-101")).toBe("Last sync 2026-10-23 08:44");
        expect(textOf("menu-aggregators-last-sync-state-101")).toBe("Reported by Keeta");
    });

    it("says Last sync — with its state when the sync has neither time", async () => {
        const untimed = makeSyncLog({ state: "PENDING", requestedAt: null, resultAt: null });
        mockFetchAggregators.mockResolvedValue(makeAggregators({ shops: [makeAggregatorShop({ lastSync: untimed })] }));

        await renderLoaded();

        expect(textOf("menu-aggregators-last-sync-101")).toBe("Last sync —");
        expect(textOf("menu-aggregators-last-sync-state-101")).toBe("Waiting for Keeta");
    });

    it("shows one row for each store, each with its own Check and Send", async () => {
        mockFetchAggregators.mockResolvedValue(makeAggregators({ shops: [SHOP_101, SHOP_202] }));

        await renderLoaded();

        expect(textOf("menu-aggregators-shop-name-202")).toBe("IC Pizza Riffa");
        expect(textOf("menu-aggregators-shop-branch-202")).toBe("Riffa");
        expect(textOf("menu-aggregators-check-101")).toBe("Check menu");
        expect(textOf("menu-aggregators-send-202")).toBe("Send to Keeta");
        expect(screen.getAllByTestId(/^menu-aggregators-check-\d+$/)).toHaveLength(2);
        expect(screen.getAllByTestId("menu-aggregators-caption")).toHaveLength(1);
    });
});

describe("AggregatorsSection: checking the menu", () => {
    it("checks the store by its id and opens the review with the verdict, the counts and a warning, sending nothing", async () => {
        mockDryRunKeeta.mockResolvedValue(
            makeSyncReport({
                warnings: [makeIssue({ code: "SPECIALTY_CAPPED", openItemCode: null, message: "Only 15 products can be featured" })],
            })
        );
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-aggregators-check-101"));

        expect((await screen.findByTestId("menu-aggregators-verdict")).textContent).toBe("The menu passed every check.");
        expect(mockDryRunKeeta).toHaveBeenCalledTimes(1);
        expect(mockDryRunKeeta).toHaveBeenCalledWith({ shopId: 101 });
        expect(textOf("menu-aggregators-review")).toContain("Menu check: IC Pizza Al Hidd");
        expect(textOf("menu-aggregators-count-spus")).toContain("Products");
        expect(textOf("menu-aggregators-count-spus")).toContain("31");
        expect(textOf("menu-aggregators-warnings")).toContain("SPECIALTY_CAPPED");
        expect(textOf("menu-aggregators-warnings")).toContain("Only 15 products can be featured");
        expect(textOf("menu-aggregators-review")).toContain("Warnings (1)");
        expect(screen.queryByTestId("menu-aggregators-errors")).toBeNull();
        expect(screen.queryByTestId("menu-aggregators-fix")).toBeNull();
        expect(mockPushKeeta).not.toHaveBeenCalled();
    });

    it("lists Keeta's counts in the order the review reads them, each with its label", async () => {
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-aggregators-check-101"));

        await screen.findByTestId("menu-aggregators-counts");
        const counts = within(screen.getByTestId("menu-aggregators-counts")).getAllByTestId(/^menu-aggregators-count-/);
        expect(counts.map(count => count.textContent)).toEqual([
            "Categories4",
            "Products31",
            "Choice groups12",
            "Options80",
            "Featured5",
            "Products sold out2",
            "Options sold out1",
            "Left out (not offered)3",
        ]);
    });

    it("leaves the counts out of a review that carries none", async () => {
        mockDryRunKeeta.mockResolvedValue(makeSyncReport({ counts: null }));
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-aggregators-check-101"));

        await screen.findByTestId("menu-aggregators-verdict");
        expect(screen.queryByTestId("menu-aggregators-counts")).toBeNull();
    });

    it("shows an invalid menu's errors and the fix hint, and after Close the store still cannot be sent", async () => {
        mockDryRunKeeta.mockResolvedValue(INVALID_MENU);
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-aggregators-check-101"));

        const verdict = await screen.findByTestId("menu-aggregators-verdict");
        expect(verdict.textContent).toContain("The menu has 2 errors. It cannot be sent until they are fixed.");
        expect(textOf("menu-aggregators-review")).toContain("Errors (2)");
        expect(textOf("menu-aggregators-errors")).toContain("MISSING_PRICE");
        expect(textOf("menu-aggregators-errors")).toContain("spu-12");
        expect(textOf("menu-aggregators-errors")).toContain("Product has no Keeta price");
        expect(textOf("menu-aggregators-errors")).toContain("EMPTY_GROUP");
        expect(textOf("menu-aggregators-errors")).toContain("Group has no options");
        expect(textOf("menu-aggregators-fix")).toBe("Fix the errors above, then check the menu again.");
        fireEvent.click(screen.getByTestId("menu-aggregators-review-close"));
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-review")).toBeNull());
        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(true);
        expect(mockPushKeeta).not.toHaveBeenCalled();
    });

    it("keeps the review's words in view while the sheet fades out", async () => {
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-aggregators-check-101"));
        await screen.findByTestId("menu-aggregators-verdict");

        fireEvent.click(screen.getByTestId("menu-aggregators-review-close"));

        // The first frame after Close: the sheet is closing, and still says which store it checked and what it found.
        expect(textOf("menu-aggregators-review")).toContain("Menu check: IC Pizza Al Hidd");
        expect(textOf("menu-aggregators-verdict")).toBe("The menu passed every check.");
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-review")).toBeNull());
    });

    it("closes the review from its header too", async () => {
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-aggregators-check-101"));
        await screen.findByTestId("menu-aggregators-verdict");

        fireEvent.click(within(screen.getByTestId("menu-aggregators-review")).getByLabelText("Close"));

        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-review")).toBeNull());
    });

    it("words a check refused with SHOP_NOT_MAPPED on the row, opens no review and keeps Send disabled", async () => {
        mockDryRunKeeta.mockResolvedValue(makeSyncReport({ outcome: "SHOP_NOT_MAPPED", valid: false, counts: null, payload: null }));
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-aggregators-check-101"));

        expect((await screen.findByTestId("menu-aggregators-check-result-101")).textContent).toContain("This shop is not linked to a branch yet");
        expect(screen.queryByTestId("menu-aggregators-review")).toBeNull();
        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(true);
    });

    it.each(CHECK_REFUSALS)("words a check refused with %s on the row, opens no review and keeps Send disabled", async (outcome, words) => {
        mockDryRunKeeta.mockResolvedValue(makeSyncReport({ outcome, valid: false, counts: null, payload: null }));
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-aggregators-check-101"));

        expect((await screen.findByTestId("menu-aggregators-check-result-101")).textContent).toContain(words);
        expect(screen.queryByTestId("menu-aggregators-review")).toBeNull();
        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(true);
    });

    it("lists the findings of a check that was refused with errors", async () => {
        mockDryRunKeeta.mockResolvedValue(makeSyncReport({ outcome: "INVALID", valid: false, counts: null, errors: [makeIssue()] }));
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-aggregators-check-101"));

        const result = await screen.findByTestId("menu-aggregators-check-result-101");
        expect(result.textContent).toContain("Not sent: the data has errors that must be fixed first.");
        expect(result.textContent).toContain("MISSING_PRICE");
        expect(result.textContent).toContain("spu-12");
        expect(result.textContent).toContain("Product has no Keeta price");
    });

    it("says Unexpected answer for an outcome the web does not know", async () => {
        // The wire can carry a value the types do not list; parsing JSON is how it arrives.
        const unknown: KeetaSyncReportTO = JSON.parse(JSON.stringify({ ...makeSyncReport(), outcome: "SOMETHING_NEW", valid: false }));
        mockDryRunKeeta.mockResolvedValue(unknown);
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-aggregators-check-101"));

        expect((await screen.findByTestId("menu-aggregators-check-result-101")).textContent).toContain("Unexpected answer: SOMETHING_NEW");
        expect(screen.queryByTestId("menu-aggregators-review")).toBeNull();
    });

    it("shows the message of a check that failed outright on the row", async () => {
        mockDryRunKeeta.mockRejectedValue(new MenuAdminApiError(400, null, "Give exactly one of shopId and branchId"));
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-aggregators-check-101"));

        expect((await screen.findByTestId("menu-aggregators-shop-error-101")).textContent).toBe("Give exactly one of shopId and branchId");
        expect(screen.queryByTestId("menu-aggregators-review")).toBeNull();
        expect(buttonOf("menu-aggregators-check-101").disabled).toBe(false);
    });

    it.each(CHECK_FAILURES)("shows the message of %s on the row, opens no review and keeps Send disabled", async (_kind, failure, words) => {
        mockDryRunKeeta.mockRejectedValue(failure);
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-aggregators-check-101"));

        const failureAlert = await screen.findByTestId("menu-aggregators-shop-error-101");
        expect(failureAlert.textContent).toBe(words);
        expect(failureAlert.classList.contains(alertClasses.colorError)).toBe(true);
        expect(screen.queryByTestId("menu-aggregators-review")).toBeNull();
        expect(screen.queryByTestId("menu-aggregators-check-result-101")).toBeNull();
        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(true);
        expect(buttonOf("menu-aggregators-check-101").disabled).toBe(false);
    });

    it("words the check of a store that is not linked to a branch, opens no review and keeps Send disabled", async () => {
        mockFetchAggregators.mockResolvedValue(makeAggregators({ shops: [makeAggregatorShop({ branchId: null, branchName: null })] }));
        mockDryRunKeeta.mockResolvedValue(makeSyncReport({ outcome: "SHOP_NOT_MAPPED", valid: false, counts: null, payload: null }));
        await renderLoaded();
        expect(textOf("menu-aggregators-shop-branch-101")).toBe("Not linked to a branch");

        fireEvent.click(screen.getByTestId("menu-aggregators-check-101"));

        expect((await screen.findByTestId("menu-aggregators-check-result-101")).textContent).toContain("This shop is not linked to a branch yet");
        expect(textOf("menu-aggregators-shop-branch-101")).toBe("Not linked to a branch");
        expect(screen.queryByTestId("menu-aggregators-review")).toBeNull();
        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(true);
    });

    it("shows only the verdict and the counts for a menu with nothing to report", async () => {
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-aggregators-check-101"));

        expect((await screen.findByTestId("menu-aggregators-verdict")).textContent).toBe("The menu passed every check.");
        expect(screen.getByTestId("menu-aggregators-counts")).toBeTruthy();
        expect(screen.queryByTestId("menu-aggregators-errors")).toBeNull();
        expect(screen.queryByTestId("menu-aggregators-warnings")).toBeNull();
        expect(screen.queryByTestId("menu-aggregators-fix")).toBeNull();
        // An empty list renders nothing, so its heading is what would show a section with nothing in it.
        expect(textOf("menu-aggregators-review")).not.toContain("Errors (");
        expect(textOf("menu-aggregators-review")).not.toContain("Warnings (");
    });

    it.each([
        ["warnings alone", "Warnings (1)", "Errors (", makeSyncReport({ warnings: [makeIssue({ code: "SPECIALTY_CAPPED", openItemCode: null, message: "Only 15 products can be featured" })] })],
        ["errors alone", "Errors (2)", "Warnings (", INVALID_MENU],
    ])("heads only the lists it has: a review with %s shows %s and no %s heading", async (_kind, shown, hidden, report) => {
        mockDryRunKeeta.mockResolvedValue(report);
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-aggregators-check-101"));

        await screen.findByTestId("menu-aggregators-verdict");
        expect(textOf("menu-aggregators-review")).toContain(shown);
        expect(textOf("menu-aggregators-review")).not.toContain(hidden);
    });

    it("shows the verdict of a clean menu as a success, and of an invalid menu as an error", async () => {
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-aggregators-check-101"));
        const clean = await screen.findByTestId("menu-aggregators-verdict");
        expect(clean.classList.contains(alertClasses.colorSuccess)).toBe(true);
        expect(clean.classList.contains(alertClasses.colorError)).toBe(false);
        fireEvent.click(screen.getByTestId("menu-aggregators-review-close"));
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-review")).toBeNull());
        mockDryRunKeeta.mockResolvedValue(INVALID_MENU);

        fireEvent.click(screen.getByTestId("menu-aggregators-check-101"));

        const invalid = await screen.findByTestId("menu-aggregators-verdict");
        expect(invalid.classList.contains(alertClasses.colorError)).toBe(true);
        expect(invalid.classList.contains(alertClasses.colorSuccess)).toBe(false);
    });

    it("lists the warnings beside the errors of an invalid menu, each under its own heading", async () => {
        const warning = makeIssue({ code: "SPECIALTY_CAPPED", openItemCode: null, message: "Only 15 products can be featured" });
        mockDryRunKeeta.mockResolvedValue(makeSyncReport({ valid: false, errors: INVALID_MENU.errors, warnings: [warning] }));
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-aggregators-check-101"));

        await screen.findByTestId("menu-aggregators-verdict");
        expect(textOf("menu-aggregators-review")).toContain("Errors (2)");
        expect(textOf("menu-aggregators-review")).toContain("Warnings (1)");
        expect(textOf("menu-aggregators-errors")).toContain("MISSING_PRICE");
        expect(textOf("menu-aggregators-errors")).not.toContain("SPECIALTY_CAPPED");
        expect(textOf("menu-aggregators-warnings")).toContain("SPECIALTY_CAPPED");
        expect(textOf("menu-aggregators-warnings")).not.toContain("MISSING_PRICE");
        expect(screen.getByTestId("menu-aggregators-fix")).toBeTruthy();
    });

    it("opens the review as a dialog no wider than 560 px", async () => {
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-aggregators-check-101"));

        await screen.findByTestId("menu-aggregators-review");
        expect(window.getComputedStyle(screen.getByRole("dialog")).maxWidth).toBe("560px");
    });

    it("offers Close and nothing else in the review: Send is on the store's row, not in the review", async () => {
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-aggregators-check-101"));

        const review = await screen.findByTestId("menu-aggregators-review");
        expect(within(review).queryByText("Send to Keeta")).toBeNull();
        const buttons = within(review).getAllByRole("button");
        // The sheet header's icon button is also named Close; the footer's Close is the one the section pins by test id.
        expect(buttons.map(button => button.getAttribute("aria-label") ?? button.getAttribute("data-testid"))).toEqual([
            "Close",
            "menu-aggregators-review-close",
        ]);
        expect(textOf("menu-aggregators-review-close")).toBe("Close");
    });

    it("clears the words of an earlier check as soon as the next one starts", async () => {
        mockDryRunKeeta.mockRejectedValueOnce(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));
        await renderLoaded();
        fireEvent.click(screen.getByTestId("menu-aggregators-check-101"));
        await screen.findByTestId("menu-aggregators-shop-error-101");

        fireEvent.click(screen.getByTestId("menu-aggregators-check-101"));

        expect(screen.queryByTestId("menu-aggregators-shop-error-101")).toBeNull();
        expect(await screen.findByTestId("menu-aggregators-verdict")).toBeTruthy();
        expect(mockDryRunKeeta).toHaveBeenCalledTimes(2);
    });

    it("shows a 14 px spinner on the Check of the store being checked while its check is out", async () => {
        const check = deferred<KeetaSyncReportTO>();
        mockDryRunKeeta.mockReturnValue(check.promise);
        await renderLoaded();

        fireEvent.click(screen.getByTestId("menu-aggregators-check-101"));

        expect(within(buttonOf("menu-aggregators-check-101")).getByRole("progressbar").style.width).toBe("14px");
        await act(async () => check.resolve(makeSyncReport()));
        await screen.findByTestId("menu-aggregators-verdict");
    });

    it("sends one dry run for a double click on Check, and shows a spinner on it meanwhile", async () => {
        const check = deferred<KeetaSyncReportTO>();
        mockDryRunKeeta.mockReturnValue(check.promise);
        await renderLoaded();
        const button = buttonOf("menu-aggregators-check-101");
        expect(within(button).queryByRole("progressbar")).toBeNull();

        fireEvent.click(button);
        fireEvent.click(button);

        expect(mockDryRunKeeta).toHaveBeenCalledTimes(1);
        expect(button.disabled).toBe(true);
        expect(within(button).getByRole("progressbar")).toBeTruthy();
        await act(async () => check.resolve(makeSyncReport()));
        expect(await screen.findByTestId("menu-aggregators-verdict")).toBeTruthy();
        expect(button.disabled).toBe(false);
        expect(within(button).queryByRole("progressbar")).toBeNull();
    });
});
