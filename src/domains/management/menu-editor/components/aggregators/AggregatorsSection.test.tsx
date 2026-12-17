import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { act, configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { alertClasses } from "@mui/material/Alert";
import { chipClasses } from "@mui/material/Chip";
import i18n from "../../../../../shared/i18n";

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

/** What a dry run can fail with before it answers anything, and the words the confirm shows for it. */
const CHECK_FAILURES: Array<[string, Error, string]> = [
    ["a 400", new MenuAdminApiError(400, null, "Give exactly one of shopId and branchId"), "Give exactly one of shopId and branchId"],
    ["a 401", new MenuAdminApiError(401, null, "Session expired"), "Session expired"],
    ["a 403", new MenuAdminApiError(403, null, "Forbidden"), "Forbidden"],
    ["a 500", new MenuAdminApiError(500, null, "Request failed (HTTP 500)"), "Request failed (HTTP 500)"],
    ["a network failure", new TypeError("Failed to fetch"), "Failed to fetch"],
    ["a failure that carries no message", new Error(""), "Request failed"],
];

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

    it("shows no Keeta-off banner of its own, with Send still enabled, while Keeta is off", async () => {
        mockFetchAggregators.mockResolvedValue(makeAggregators({ keetaEnabled: false }));

        await renderLoaded();

        expect(screen.queryByTestId("menu-aggregators-keeta-off")).toBeNull();
        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(false);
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
        expect(textOf("menu-aggregators-empty")).toBe("No Keeta store is linked yet. Link one to a branch under Channels → Keeta → Shops.");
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

        expect(textOf("menu-aggregators-caption")).toBe("Keeta's answer appears under Sync history.");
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

    it("a store row offers Send to Keeta and Fetch Keeta menu and no Check", async () => {
        mockFetchAggregators.mockResolvedValue(makeAggregators({ shops: [SHOP_101, SHOP_202] }));

        await renderLoaded();

        expect(textOf("menu-aggregators-shop-name-202")).toBe("IC Pizza Riffa");
        expect(textOf("menu-aggregators-shop-branch-202")).toBe("Riffa");
        for (const shopId of [101, 202]) {
            const row = screen.getByTestId(`menu-aggregators-shop-${shopId}`);
            expect(within(row).getAllByRole("button").map(button => button.textContent)).toEqual(["Send to Keeta", "Fetch Keeta menu"]);
            expect(buttonOf(`menu-aggregators-send-${shopId}`).disabled).toBe(false);
        }
        expect(screen.queryAllByTestId(/^menu-aggregators-check-\d+$/)).toHaveLength(0);
        expect(screen.getAllByTestId("menu-aggregators-caption")).toHaveLength(1);
    });
});

/** Opens the confirm for the store and presses Confirm (inside act: the check answers in a microtask), as the owner does to send. */
async function sendStore(shopId = 101): Promise<void> {
    fireEvent.click(screen.getByTestId(`menu-aggregators-send-${shopId}`));
    const confirm = await screen.findByTestId("menu-aggregators-confirm-confirm");
    await act(async () => {
        fireEvent.click(confirm);
    });
}

/** A DRY_RUN with blocking findings, as the backend names them since B1. */
const BLOCKED_MENU = makeSyncReport({
    valid: false,
    errors: [
        makeIssue({ code: "MISSING_PRICE", openItemCode: "spu-50", message: "Product spu-50 has no Keeta price", itemName: "BBQ Chicken Ranch Baguette Pizza", menuItemGroupId: 50 }),
        makeIssue({ code: "EMPTY_GROUP", openItemCode: "grp-3", message: "Group grp-3 has no options", itemName: "Sauces", menuItemGroupId: null }),
    ],
    warnings: [makeIssue({ code: "SPECIALTY_CAPPED", openItemCode: null, message: "Only 15 products can be featured", itemName: null, menuItemGroupId: null })],
});

describe("AggregatorsSection: a Send that stops at the check", () => {
    it("a failed check lists \"BBQ Chicken Ranch Baguette Pizza has no Keeta price.\" with data attributes and no code text", async () => {
        mockDryRunKeeta.mockResolvedValue(BLOCKED_MENU);
        await renderLoaded();

        await sendStore();

        const problems = await screen.findByTestId("menu-aggregators-problems-101");
        // The confirm leaves on its own; until then the modal hides the row from the accessibility tree.
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
        expect(mockDryRunKeeta).toHaveBeenCalledTimes(1);
        expect(mockDryRunKeeta).toHaveBeenCalledWith({ shopId: 101 });
        expect(mockPushKeeta).not.toHaveBeenCalled();
        expect(problems.classList.contains(alertClasses.colorError)).toBe(true);
        expect(problems.textContent).toContain("Nothing was sent. Fix these first:");
        const lines = within(problems).getAllByRole("listitem");
        expect(lines.map(line => line.textContent)).toEqual([
            "BBQ Chicken Ranch Baguette Pizza has no Keeta price.",
            "The choice group Sauces has no options.",
        ]);
        expect(lines[0].getAttribute("data-issue-code")).toBe("MISSING_PRICE");
        expect(lines[0].getAttribute("data-menu-item-group-id")).toBe("50");
        expect(lines[1].getAttribute("data-issue-code")).toBe("EMPTY_GROUP");
        expect(lines[1].getAttribute("data-menu-item-group-id")).toBe("");
        for (const code of ["MISSING_PRICE", "EMPTY_GROUP", "spu-50", "grp-3", "SPECIALTY_CAPPED"]) {
            expect(problems.textContent).not.toContain(code);
        }
        // The dry run's warnings stop nothing, so a Send that stopped does not list them.
        expect(textOf("menu-aggregators-shop-101")).not.toContain("Only 15 products can be featured");
    });

    it("names a finding without a name An entry, and a code the web does not know with the general sentence", async () => {
        mockDryRunKeeta.mockResolvedValue(
            makeSyncReport({
                valid: false,
                errors: [
                    makeIssue({ code: "MISSING_PRICE", itemName: null, menuItemGroupId: null }),
                    makeIssue({ code: "SOMETHING_NEW", itemName: "Pepsi", menuItemGroupId: 7 }),
                    makeIssue({ code: "EMPTY_MENU", itemName: null, menuItemGroupId: null }),
                ],
            })
        );
        await renderLoaded();

        await sendStore();

        const problems = await screen.findByTestId("menu-aggregators-problems-101");
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
        const lines = within(problems).getAllByRole("listitem");
        expect(lines.map(line => line.textContent)).toEqual([
            "An entry has no Keeta price.",
            "Pepsi: Keeta would refuse this.",
            "The menu has no products, so sending it would empty the menu on Keeta.",
        ]);
        expect(lines[1].getAttribute("data-issue-code")).toBe("SOMETHING_NEW");
        expect(lines[1].getAttribute("data-menu-item-group-id")).toBe("7");
    });

    it("leaves the store sendable after a check that stopped the Send, and the next Send clears the problems", async () => {
        mockDryRunKeeta.mockResolvedValueOnce(BLOCKED_MENU);
        await renderLoaded();
        await sendStore();
        await screen.findByTestId("menu-aggregators-problems-101");
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(false);

        await sendStore();

        expect(await screen.findByTestId("menu-aggregators-push-result-101")).toBeTruthy();
        expect(screen.queryByTestId("menu-aggregators-problems-101")).toBeNull();
        expect(mockDryRunKeeta).toHaveBeenCalledTimes(2);
        expect(mockPushKeeta).toHaveBeenCalledTimes(1);
    });

    it("words a check refused with SHOP_NOT_MAPPED on the row and pushes nothing", async () => {
        mockDryRunKeeta.mockResolvedValue(makeSyncReport({ outcome: "SHOP_NOT_MAPPED", valid: false, counts: null, payload: null }));
        await renderLoaded();

        await sendStore();

        expect((await screen.findByTestId("menu-aggregators-check-result-101")).textContent).toContain("This shop is not linked to a branch yet");
        expect(screen.queryByTestId("menu-aggregators-problems-101")).toBeNull();
        expect(mockPushKeeta).not.toHaveBeenCalled();
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
    });

    it.each(CHECK_REFUSALS)("words a check refused with %s on the row and pushes nothing", async (outcome, words) => {
        mockDryRunKeeta.mockResolvedValue(makeSyncReport({ outcome, valid: false, counts: null, payload: null }));
        await renderLoaded();

        await sendStore();

        expect((await screen.findByTestId("menu-aggregators-check-result-101")).textContent).toContain(words);
        expect(mockPushKeeta).not.toHaveBeenCalled();
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
    });

    it("lists the findings of a check that was refused with errors, as the outcome notice does today", async () => {
        mockDryRunKeeta.mockResolvedValue(makeSyncReport({ outcome: "INVALID", valid: false, counts: null, errors: [makeIssue()] }));
        await renderLoaded();

        await sendStore();

        const result = await screen.findByTestId("menu-aggregators-check-result-101");
        expect(result.textContent).toContain("Not sent: the data has errors that must be fixed first.");
        expect(result.textContent).toContain("Product has no Keeta price");
        expect(mockPushKeeta).not.toHaveBeenCalled();
    });

    it("says Unexpected answer for a check outcome the web does not know", async () => {
        // The wire can carry a value the types do not list; parsing JSON is how it arrives.
        const unknown: KeetaSyncReportTO = JSON.parse(JSON.stringify({ ...makeSyncReport(), outcome: "SOMETHING_NEW", valid: false }));
        mockDryRunKeeta.mockResolvedValue(unknown);
        await renderLoaded();

        await sendStore();

        expect((await screen.findByTestId("menu-aggregators-check-result-101")).textContent).toContain("Unexpected answer: SOMETHING_NEW");
        expect(mockPushKeeta).not.toHaveBeenCalled();
    });

    it.each(CHECK_FAILURES)("keeps the confirm open with the message of a check that failed with %s, and pushes nothing", async (_kind, failure, words) => {
        mockDryRunKeeta.mockRejectedValue(failure);
        await renderLoaded();

        await sendStore();

        expect((await screen.findByTestId("menu-aggregators-confirm-error")).textContent).toBe(words);
        expect(screen.getByTestId("menu-aggregators-confirm")).toBeTruthy();
        expect(buttonOf("menu-aggregators-confirm-confirm").disabled).toBe(false);
        expect(screen.queryByTestId("menu-aggregators-shop-error-101")).toBeNull();
        expect(screen.queryByTestId("menu-aggregators-check-result-101")).toBeNull();
        expect(mockPushKeeta).not.toHaveBeenCalled();
    });

    it("shows a 14 px spinner on the Send of the store being sent while its check is out", async () => {
        const check = deferred<KeetaSyncReportTO>();
        mockDryRunKeeta.mockReturnValue(check.promise);
        await renderLoaded();
        expect(within(buttonOf("menu-aggregators-send-101")).queryByRole("progressbar")).toBeNull();

        await sendStore();

        // hidden: the open confirm hides the row from the accessibility tree while the check is out.
        expect(within(buttonOf("menu-aggregators-send-101")).getByRole("progressbar", { hidden: true }).style.width).toBe("14px");
        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(true);
        await act(async () => check.resolve(BLOCKED_MENU));
        await screen.findByTestId("menu-aggregators-problems-101");
        expect(within(buttonOf("menu-aggregators-send-101")).queryByRole("progressbar", { hidden: true })).toBeNull();
    });

    describe("in Arabic", () => {
        afterEach(async () => {
            await act(async () => {
                await i18n.changeLanguage("en");
            });
        });

        it("in Arabic the problems list renders the Arabic sentence with the name", async () => {
            await act(async () => {
                await i18n.changeLanguage("ar");
            });
            mockDryRunKeeta.mockResolvedValue(BLOCKED_MENU);
            await renderLoaded();

            await sendStore();

            const problems = await screen.findByTestId("menu-aggregators-problems-101");
            await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
            expect(problems.textContent).toContain("لم يُرسَل شيء. أصلح ما يلي أولًا:");
            expect(within(problems).getAllByRole("listitem")[0].textContent).toBe("BBQ Chicken Ranch Baguette Pizza ليس له سعر في كيتا.");
            expect(problems.textContent).not.toContain("MISSING_PRICE");
        });
    });
});

