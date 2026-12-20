import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { act, configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import i18n from "../../../../../shared/i18n";

import { AggregatorsSection } from "./AggregatorsSection";
import { dryRunKeeta, fetchAggregators, pushKeeta } from "../../../../../shared/api/menuAdmin";
import { MenuAdminApiError } from "../../types";
import type { AggregatorsTO } from "../../types";
import type { KeetaSyncOutcome, KeetaSyncReportTO } from "../../../keeta/types";
import { makeAggregatorShop, makeAggregators } from "../../menuEditorFixtures.testutil";
import { makeIssue, makePhotoResult, makeSyncLog, makeSyncReport } from "../../../keeta/keetaFixtures.testutil";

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

/** A DRY_RUN with no errors: the one check after which the Send pushes. */
const CLEAN = makeSyncReport();
const BLOCKED_MENU = makeSyncReport({ valid: false, errors: [makeIssue({ itemName: "Margherita" })] });
const SUBMITTED = makeSyncReport({ outcome: "SUBMITTED", taskId: 777, syncId: 9, payload: null });

/** What a push can be refused with besides INVALID, KEETA_REJECTED and DISABLED (tested on their own), and the words the row shows for it. */
const PUSH_REFUSALS: Array<[KeetaSyncOutcome, string]> = [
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

/** Presses Send on the store and waits for the confirm to show. */
async function openConfirm(shopId = 101): Promise<HTMLElement> {
    fireEvent.click(screen.getByTestId(`menu-aggregators-send-${shopId}`));
    return screen.findByTestId("menu-aggregators-confirm");
}

/** Presses Confirm inside act: the check answers in a microtask and moves the Send on to the push by itself. */
async function confirmSend(): Promise<void> {
    const confirm = await screen.findByTestId("menu-aggregators-confirm-confirm");
    await act(async () => {
        fireEvent.click(confirm);
    });
}

/** Send, then Confirm, then wait for the push answer and the confirm to leave. */
async function sendAndSettle(shopId = 101): Promise<HTMLElement> {
    await openConfirm(shopId);
    await confirmSend();
    const result = await screen.findByTestId(`menu-aggregators-push-result-${shopId}`);
    await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
    return result;
}

beforeEach(() => {
    mockFetchAggregators.mockResolvedValue(makeAggregators());
    mockDryRunKeeta.mockResolvedValue(CLEAN);
    mockPushKeeta.mockResolvedValue(SUBMITTED);
});

describe("AggregatorsSection: asking to send", () => {
    it("offers Send before any check, asks first naming the store, and calls nothing when the owner cancels", async () => {
        await renderLoaded();
        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(false);

        const confirm = await openConfirm();

        expect(confirm.textContent).toContain("Send the menu to Keeta?");
        expect(confirm.textContent).toContain(
            "The menu is checked first, and nothing is sent if something is wrong. If it passes, Keeta's menu for IC Pizza Al Hidd is replaced by ours as it is now: items, prices, options and photos."
        );
        expect(textOf("menu-aggregators-confirm-confirm")).toBe("Send to Keeta");
        expect(textOf("menu-aggregators-confirm-cancel")).toBe("Cancel");
        fireEvent.click(screen.getByTestId("menu-aggregators-confirm-cancel"));
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
        expect(mockDryRunKeeta).not.toHaveBeenCalled();
        expect(mockPushKeeta).not.toHaveBeenCalled();
        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(false);
    });

    it("keeps the store's name in the confirm while it fades out", async () => {
        await renderLoaded();
        await openConfirm();

        fireEvent.click(screen.getByTestId("menu-aggregators-confirm-cancel"));

        // The first frame after Cancel: the sheet is closing, and still says which store it asked about.
        expect(textOf("menu-aggregators-confirm")).toContain("Keeta's menu for IC Pizza Al Hidd is replaced");
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
    });

    it("calls a store without a name Shop 101 in the confirm", async () => {
        mockFetchAggregators.mockResolvedValue(makeAggregators({ shops: [makeAggregatorShop({ shopName: null })] }));
        await renderLoaded();

        const confirm = await openConfirm();

        expect(confirm.textContent).toContain("Keeta's menu for Shop 101 is replaced");
    });
});

describe("AggregatorsSection: confirming the send", () => {
    it("Send → Confirm shows Checking the menu… then Sending…, then the success notice with the task id", async () => {
        const check = deferred<KeetaSyncReportTO>();
        const push = deferred<KeetaSyncReportTO>();
        mockDryRunKeeta.mockReturnValue(check.promise);
        mockPushKeeta.mockReturnValue(push.promise);
        await renderLoaded();
        await openConfirm();

        await confirmSend();

        expect(textOf("menu-aggregators-confirm-confirm")).toBe("Checking the menu…");
        expect(buttonOf("menu-aggregators-confirm-confirm").disabled).toBe(true);
        expect(mockDryRunKeeta).toHaveBeenCalledWith({ shopId: 101 });
        expect(mockPushKeeta).not.toHaveBeenCalled();
        await act(async () => check.resolve(CLEAN));
        expect(textOf("menu-aggregators-confirm-confirm")).toBe("Sending…");
        expect(buttonOf("menu-aggregators-confirm-confirm").disabled).toBe(true);
        expect(mockPushKeeta).toHaveBeenCalledTimes(1);
        expect(mockPushKeeta).toHaveBeenCalledWith(101);
        await act(async () => push.resolve(SUBMITTED));

        const result = await screen.findByTestId("menu-aggregators-push-result-101");
        expect(result.textContent).toContain("Sent to Keeta.");
        expect(result.textContent).toContain("Keeta task 777.");
        expect(mockDryRunKeeta).toHaveBeenCalledTimes(1);
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
    });

    it("runs the check before the push, once each", async () => {
        const calls: string[] = [];
        mockDryRunKeeta.mockImplementation(async () => {
            calls.push("dry-run");
            return CLEAN;
        });
        mockPushKeeta.mockImplementation(async () => {
            calls.push("push");
            return SUBMITTED;
        });
        await renderLoaded();

        await sendAndSettle();

        expect(calls).toEqual(["dry-run", "push"]);
    });

    it("shows the new sync after reading the stores again, and the store can be sent again at once", async () => {
        const second = deferred<AggregatorsTO>();
        mockFetchAggregators.mockResolvedValueOnce(makeAggregators()).mockReturnValueOnce(second.promise);
        await renderLoaded();

        await sendAndSettle();

        await waitFor(() => expect(mockFetchAggregators).toHaveBeenCalledTimes(2));
        // The row stays while the stores are read again.
        expect(textOf("menu-aggregators-last-sync-101")).toBe("Last sync 2026-10-22 20:00");
        expect(screen.queryByTestId("menu-aggregators-loading")).toBeNull();
        expect(screen.queryByTestId("menu-aggregators-error")).toBeNull();
        const sent = makeSyncLog({ id: 2, state: "PENDING", requestedAt: "2026-10-23T09:15:00", resultAt: null });
        await act(async () => second.resolve(makeAggregators({ shops: [makeAggregatorShop({ lastSync: sent })] })));
        expect(textOf("menu-aggregators-last-sync-101")).toBe("Last sync 2026-10-23 09:15");
        expect(textOf("menu-aggregators-last-sync-state-101")).toBe("Waiting for Keeta");
        expect(textOf("menu-aggregators-push-result-101")).toContain("Sent to Keeta.");
        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(false);
    });

    it("keeps the stores and Keeta's answer on screen when reading the stores again fails, and Retry reads them", async () => {
        mockFetchAggregators
            .mockResolvedValueOnce(makeAggregators())
            .mockRejectedValueOnce(new MenuAdminApiError(503, null, "Service unavailable"));
        await renderLoaded();
        await openConfirm();

        await confirmSend();

        expect((await screen.findByTestId("menu-aggregators-error")).textContent).toContain("Could not load the Keeta stores: Service unavailable");
        expect(screen.getByTestId("menu-aggregators-shop-101")).toBeTruthy();
        expect(textOf("menu-aggregators-push-result-101")).toContain("Sent to Keeta.");
        fireEvent.click(screen.getByTestId("menu-aggregators-retry"));
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-error")).toBeNull());
        expect(mockFetchAggregators).toHaveBeenCalledTimes(3);
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
    });

    it("words a push that was submitted without a task id as just sent", async () => {
        mockPushKeeta.mockResolvedValue(makeSyncReport({ outcome: "SUBMITTED", taskId: null, syncId: null, payload: null }));
        await renderLoaded();

        const result = await sendAndSettle();

        expect(result.textContent).toContain("Sent to Keeta.");
        expect(result.textContent).not.toContain("Keeta task");
    });

    it("push warnings are collapsed behind \"Show notes (2)\" and toggle open and closed", async () => {
        mockPushKeeta.mockResolvedValue(
            makeSyncReport({
                outcome: "SUBMITTED",
                taskId: 777,
                payload: null,
                warnings: [
                    makeIssue({ code: "PICTURE_UPLOAD_FAILED", message: "Keeta answered 107000711: picture too small", itemName: "Coca Cola", menuItemGroupId: 12 }),
                    makeIssue({ code: "PICTURE_SMALL", message: "source image was small, enlarged", itemName: null, menuItemGroupId: null }),
                ],
            })
        );
        await renderLoaded();

        await sendAndSettle();

        const toggle = buttonOf("menu-aggregators-notes-toggle-101");
        expect(toggle.textContent).toBe("Show notes (2)");
        expect(toggle.getAttribute("aria-expanded")).toBe("false");
        expect(screen.queryByTestId("menu-aggregators-notes-101")).toBeNull();
        expect(textOf("menu-aggregators-shop-101")).not.toContain("107000711");

        fireEvent.click(toggle);

        const notes = await screen.findByTestId("menu-aggregators-notes-101");
        expect(within(notes).getAllByRole("listitem").map(line => line.textContent)).toEqual([
            "Coca Cola — Keeta answered 107000711: picture too small",
            "source image was small, enlarged",
        ]);
        expect(textOf("menu-aggregators-notes-toggle-101")).toBe("Hide notes");
        expect(within(notes).getByText("Coca Cola").tagName).toBe("STRONG");

        fireEvent.click(toggle);

        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-notes-101")).toBeNull());
        expect(textOf("menu-aggregators-notes-toggle-101")).toBe("Show notes (2)");
    });

    describe("photo warnings", () => {
        const REJECTED = makeIssue({
            code: "PHOTO_UPLOAD_REJECTED",
            openItemCode: "spu-31",
            message: "Keeta refused the photo (code 107000711): picture too small",
            itemName: "Coca Cola",
            menuItemGroupId: 31,
        });
        const DOWNLOAD_FAILED = makeIssue({ code: "PHOTO_DOWNLOAD_FAILED", message: "HTTP 404", itemName: "Margherita", menuItemGroupId: 12 });
        const UNKNOWN = makeIssue({ code: "PHOTO_SOMETHING_NEW", message: "new thing", itemName: null, menuItemGroupId: 40 });
        const BUILD_WARNINGS = [
            makeIssue({ code: "PICTURE_SMALL", message: "Build note one", itemName: "Pepsi", menuItemGroupId: 7 }),
            makeIssue({ code: "PICTURE_SMALL", message: "Build note two", itemName: null, menuItemGroupId: null }),
        ];

        function submittedWith(photoWarnings: KeetaSyncReportTO["photoWarnings"], warnings: KeetaSyncReportTO["warnings"] = []): KeetaSyncReportTO {
            return makeSyncReport({ outcome: "SUBMITTED", taskId: 777, payload: null, warnings, photoWarnings });
        }

        async function openNotes(): Promise<HTMLElement> {
            fireEvent.click(buttonOf("menu-aggregators-notes-toggle-101"));
            return screen.findByTestId("menu-aggregators-notes-101");
        }

        function lineTexts(notes: HTMLElement): string[] {
            return within(notes).getAllByRole("listitem").map(line => line.textContent ?? "");
        }

        it("shows the notes toggle for photo warnings alone, counting them", async () => {
            mockPushKeeta.mockResolvedValue(submittedWith([REJECTED, DOWNLOAD_FAILED]));
            await renderLoaded();

            await sendAndSettle();

            expect(textOf("menu-aggregators-notes-toggle-101")).toBe("Show notes (2)");
        });

        it("counts both lists and lists the photo sentences first, then the build warnings verbatim", async () => {
            mockPushKeeta.mockResolvedValue(submittedWith([DOWNLOAD_FAILED], BUILD_WARNINGS));
            await renderLoaded();
            await sendAndSettle();

            expect(textOf("menu-aggregators-notes-toggle-101")).toBe("Show notes (3)");
            const notes = await openNotes();

            expect(lineTexts(notes)).toEqual([
                "Margherita — Its photo could not be downloaded, so the photo on Keeta was not changed.",
                "Pepsi — Build note one",
                "Build note two",
            ]);
            expect(within(notes).getByText("Margherita").tagName).toBe("STRONG");
        });

        it("quotes Keeta's words for a rejected photo, never the code, and names an unnamed product", async () => {
            mockPushKeeta.mockResolvedValue(submittedWith([REJECTED, UNKNOWN]));
            await renderLoaded();
            await sendAndSettle();

            const notes = await openNotes();

            expect(lineTexts(notes)).toEqual([
                "Coca Cola — Keeta refused its photo: \"picture too small\". The photo on Keeta was not changed.",
                "An entry — Something went wrong with its photo, so the photo on Keeta may not have changed.",
            ]);
            expect(within(notes).getByText("Coca Cola").tagName).toBe("STRONG");
            expect(within(notes).getByText("An entry").tagName).toBe("STRONG");
            for (const text of lineTexts(notes)) {
                expect(text).not.toContain("PHOTO_");
                expect(text).not.toContain("107000711");
            }
        });

        it("shows no notes for photo warnings on a push that did not go through (INVALID)", async () => {
            mockPushKeeta.mockResolvedValue(
                makeSyncReport({
                    outcome: "INVALID",
                    valid: false,
                    counts: null,
                    errors: [makeIssue({ code: "NEGATIVE_PRICE", openItemCode: "spu-9", itemName: "Garlic Bread", menuItemGroupId: 9 })],
                    payload: null,
                    photoWarnings: [REJECTED, DOWNLOAD_FAILED],
                })
            );
            await renderLoaded();
            await openConfirm();

            await confirmSend();

            await screen.findByTestId("menu-aggregators-problems-101");
            await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
            expect(screen.queryByTestId("menu-aggregators-notes-toggle-101")).toBeNull();
        });

        describe("in Arabic", () => {
            afterEach(async () => {
                await act(async () => {
                    await i18n.changeLanguage("en");
                });
            });

            it("shows the Arabic sentence with the product name as sent", async () => {
                await act(async () => {
                    await i18n.changeLanguage("ar");
                });
                mockPushKeeta.mockResolvedValue(submittedWith([DOWNLOAD_FAILED]));
                await renderLoaded();
                await sendAndSettle();

                const notes = await openNotes();

                expect(lineTexts(notes)).toEqual(["Margherita — تعذّر تنزيل صورته، لذلك لم تتغيّر صورته في كيتا."]);
            });
        });
    });

    describe("photo results", () => {
        const FAILED = makePhotoResult({
            productId: 31,
            itemName: "Coca Cola",
            outcome: "FAILED",
            reasonCode: "PHOTO_UPLOAD_REJECTED",
            reason: "Keeta refused the photo (code 107000711): picture too small",
        });
        const UPLOADED = makePhotoResult({ productId: 12, itemName: "Margherita", outcome: "UPLOADED" });
        const UNCHANGED = makePhotoResult({ productId: 40, itemName: "Pepsi", outcome: "UNCHANGED" });
        const NOT_AN_IMAGE = makePhotoResult({ productId: 50, itemName: "BBQ Baguette", outcome: "FAILED", reasonCode: "PHOTO_NOT_AN_IMAGE", reason: "HTML" });
        const NOT_FOUND = makePhotoResult({ productId: 51, itemName: "Garlic Bread", outcome: "FAILED", reasonCode: "PHOTO_NOT_FOUND", reason: "gone" });
        const WARNING = makeIssue({ code: "PHOTO_DOWNLOAD_FAILED", message: "HTTP 404", itemName: "Margherita", menuItemGroupId: 12 });

        function submittedWithResults(
            photoResults: KeetaSyncReportTO["photoResults"],
            photoWarnings: KeetaSyncReportTO["photoWarnings"] = [],
            warnings: KeetaSyncReportTO["warnings"] = []
        ): KeetaSyncReportTO {
            return makeSyncReport({ outcome: "SUBMITTED", taskId: 777, payload: null, photoResults, photoWarnings, warnings });
        }

        async function openNotes(): Promise<HTMLElement> {
            fireEvent.click(buttonOf("menu-aggregators-notes-toggle-101"));
            return screen.findByTestId("menu-aggregators-notes-101");
        }

        function lineTexts(notes: HTMLElement): string[] {
            return within(notes).getAllByRole("listitem").map(line => line.textContent ?? "");
        }

        it("lists one line per product, failed first", async () => {
            mockPushKeeta.mockResolvedValue(submittedWithResults([UNCHANGED, UPLOADED, FAILED]));
            await renderLoaded();
            await sendAndSettle();

            const notes = await openNotes();

            expect(lineTexts(notes)).toEqual([
                "Coca Cola — Failed: Keeta refused its photo: \"picture too small\". The photo on Keeta was not changed.",
                "Margherita — Uploaded: The new photo is on Keeta.",
                "Pepsi — Unchanged: The photo on Keeta is already up to date.",
            ]);
            for (const text of lineTexts(notes)) {
                expect(text).not.toContain("PHOTO_");
                expect(text).not.toContain("107000711");
            }
        });

        it("lists the results instead of the photo warnings, so no product appears twice", async () => {
            mockPushKeeta.mockResolvedValue(
                submittedWithResults([makePhotoResult({ itemName: "Margherita", outcome: "FAILED", reasonCode: "PHOTO_DOWNLOAD_FAILED" })], [WARNING])
            );
            await renderLoaded();
            await sendAndSettle();

            const notes = await openNotes();

            expect(lineTexts(notes)).toEqual([
                "Margherita — Failed: Its photo could not be downloaded, so the photo on Keeta was not changed.",
            ]);
        });

        it("falls back to the photo warnings when there are no results", async () => {
            mockPushKeeta.mockResolvedValue(submittedWithResults([], [WARNING]));
            await renderLoaded();
            await sendAndSettle();

            const notes = await openNotes();

            expect(lineTexts(notes)).toEqual(["Margherita — Its photo could not be downloaded, so the photo on Keeta was not changed."]);
        });

        it("falls back to the photo warnings when the backend sends no photoResults member at all", async () => {
            // A backend without per-product photo results leaves the member out of the JSON.
            const legacy: KeetaSyncReportTO = JSON.parse(JSON.stringify({ ...submittedWithResults([], [WARNING]), photoResults: undefined }));
            mockPushKeeta.mockResolvedValue(legacy);
            await renderLoaded();
            await sendAndSettle();

            const notes = await openNotes();

            expect(lineTexts(notes)).toEqual(["Margherita — Its photo could not be downloaded, so the photo on Keeta was not changed."]);
        });

        it("counts the result lines in the notes toggle", async () => {
            mockPushKeeta.mockResolvedValue(
                submittedWithResults([FAILED, UPLOADED, UNCHANGED], [], [makeIssue({ code: "PICTURE_SMALL", message: "Build note", itemName: null, menuItemGroupId: null })])
            );
            await renderLoaded();

            await sendAndSettle();

            expect(textOf("menu-aggregators-notes-toggle-101")).toBe("Show notes (4)");
        });

        it("words the web-page and not-found failures", async () => {
            mockPushKeeta.mockResolvedValue(submittedWithResults([NOT_AN_IMAGE, NOT_FOUND]));
            await renderLoaded();
            await sendAndSettle();

            const notes = await openNotes();

            expect(lineTexts(notes)).toEqual([
                "BBQ Baguette — Failed: Its photo link returned a web page, not an image, so the photo on Keeta was not changed.",
                "Garlic Bread — Failed: Its photo was not found in our menu photos, so the photo on Keeta was not changed.",
            ]);
        });

        describe("in Arabic", () => {
            afterEach(async () => {
                await act(async () => {
                    await i18n.changeLanguage("en");
                });
            });

            it("shows the Arabic outcome word and sentence", async () => {
                await act(async () => {
                    await i18n.changeLanguage("ar");
                });
                mockPushKeeta.mockResolvedValue(submittedWithResults([UPLOADED]));
                await renderLoaded();
                await sendAndSettle();

                const notes = await openNotes();

                expect(lineTexts(notes)).toEqual(["Margherita — تم الرفع: الصورة الجديدة موجودة على كيتا."]);
            });
        });
    });

    it("shows no notes toggle for a push without warnings", async () => {
        await renderLoaded();

        await sendAndSettle();

        expect(screen.queryByTestId("menu-aggregators-notes-toggle-101")).toBeNull();
    });

    it("a push refusal (KEETA_REJECTED) shows the outcome notice as before", async () => {
        mockPushKeeta.mockResolvedValue(
            makeSyncReport({
                outcome: "KEETA_REJECTED",
                valid: false,
                counts: null,
                errors: [makeIssue({ code: "KEETA_REJECTED", openItemCode: null, message: "Keeta refused the menu (code 107000711): Menu format invalid", itemName: null, menuItemGroupId: null })],
                payload: null,
            })
        );
        await renderLoaded();

        const result = await sendAndSettle();

        expect(result.textContent).toContain("Keeta refused the request.");
        expect(result.textContent).toContain("KEETA_REJECTED");
        expect(result.textContent).toContain("Keeta refused the menu (code 107000711): Menu format invalid");
        expect(screen.queryByTestId("menu-aggregators-problems-101")).toBeNull();
        await waitFor(() => expect(mockFetchAggregators).toHaveBeenCalledTimes(2));
        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(false);
    });

    it.each(PUSH_REFUSALS)("words a push refused with %s, with its errors", async (outcome, words) => {
        mockPushKeeta.mockResolvedValue(
            makeSyncReport({ outcome, valid: false, counts: null, errors: [makeIssue({ code: outcome, openItemCode: null, message: "What the backend said" })], payload: null })
        );
        await renderLoaded();

        const result = await sendAndSettle();

        expect(result.textContent).toContain(words);
        expect(result.textContent).toContain("What the backend said");
    });

    it("lists a push answered INVALID (the menu changed after the check) as problems that name the product", async () => {
        mockPushKeeta.mockResolvedValue(
            makeSyncReport({
                outcome: "INVALID",
                valid: false,
                counts: null,
                errors: [makeIssue({ code: "NEGATIVE_PRICE", openItemCode: "spu-9", itemName: "Garlic Bread", menuItemGroupId: 9 })],
                payload: null,
            })
        );
        await renderLoaded();
        await openConfirm();

        await confirmSend();

        const problems = await screen.findByTestId("menu-aggregators-problems-101");
        // The confirm leaves on its own; until then the modal hides the row from the accessibility tree.
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
        expect(within(problems).getAllByRole("listitem").map(line => line.textContent)).toEqual(["Garlic Bread has a negative Keeta price."]);
        expect(problems.textContent).not.toContain("NEGATIVE_PRICE");
        expect(screen.queryByTestId("menu-aggregators-push-result-101")).toBeNull();
    });

    it("says the integration is switched off, in words, when Keeta is off and the push is answered DISABLED", async () => {
        mockFetchAggregators.mockResolvedValue(makeAggregators({ keetaEnabled: false }));
        mockPushKeeta.mockResolvedValue(makeSyncReport({ outcome: "DISABLED", valid: false, counts: null, payload: null }));
        await renderLoaded();

        const result = await sendAndSettle();

        expect(mockDryRunKeeta).toHaveBeenCalledWith({ shopId: 101 });
        expect(result.textContent).toContain("The Keeta integration is switched off, so nothing was sent.");
        expect(screen.queryByTestId("menu-aggregators-keeta-off")).toBeNull();
    });

    it("keeps the confirm open with the message when the push fails outright, and Confirm repeats both calls", async () => {
        mockPushKeeta.mockRejectedValueOnce(new MenuAdminApiError(500, null, "Request failed (HTTP 500)"));
        await renderLoaded();
        await openConfirm();

        await confirmSend();

        expect((await screen.findByTestId("menu-aggregators-confirm-error")).textContent).toBe("Request failed (HTTP 500)");
        expect(screen.getByTestId("menu-aggregators-confirm")).toBeTruthy();
        expect(textOf("menu-aggregators-confirm-confirm")).toBe("Send to Keeta");
        expect(screen.queryByTestId("menu-aggregators-push-result-101")).toBeNull();
        expect(mockFetchAggregators).toHaveBeenCalledTimes(1);

        await confirmSend();

        expect((await screen.findByTestId("menu-aggregators-push-result-101")).textContent).toContain("Sent to Keeta.");
        expect(mockDryRunKeeta).toHaveBeenCalledTimes(2);
        expect(mockPushKeeta).toHaveBeenCalledTimes(2);
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
    });

    it.each(PUSH_FAILURES)("keeps the confirm open with the message of %s, and the store sendable", async (_kind, failure, words) => {
        mockPushKeeta.mockRejectedValue(failure);
        await renderLoaded();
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
        await renderLoaded();
        await openConfirm();
        await confirmSend();
        await screen.findByTestId("menu-aggregators-confirm-error");
        fireEvent.click(screen.getByTestId("menu-aggregators-confirm-cancel"));
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());

        await openConfirm();

        expect(screen.queryByTestId("menu-aggregators-confirm-error")).toBeNull();
    });

    it("sends one check and one push for a double click on Confirm, and keeps every button waiting meanwhile", async () => {
        const check = deferred<KeetaSyncReportTO>();
        mockDryRunKeeta.mockReturnValue(check.promise);
        await renderLoaded();
        await openConfirm();
        const confirm = await screen.findByTestId("menu-aggregators-confirm-confirm");

        fireEvent.click(confirm);
        fireEvent.click(confirm);

        expect(mockDryRunKeeta).toHaveBeenCalledTimes(1);
        expect(buttonOf("menu-aggregators-confirm-confirm").disabled).toBe(true);
        expect(buttonOf("menu-aggregators-confirm-cancel").disabled).toBe(true);
        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(true);
        await act(async () => check.resolve(CLEAN));
        expect(await screen.findByTestId("menu-aggregators-push-result-101")).toBeTruthy();
        expect(mockPushKeeta).toHaveBeenCalledTimes(1);
    });

    it.each([
        ["the check", "dry run"],
        ["the push", "push"],
    ])("ignores Escape while %s is out, and the confirm stays until it answers", async (_phase, which) => {
        const held = deferred<KeetaSyncReportTO>();
        if (which === "dry run") mockDryRunKeeta.mockReturnValue(held.promise);
        else mockPushKeeta.mockReturnValue(held.promise);
        await renderLoaded();
        await openConfirm();
        await confirmSend();
        await waitFor(() => expect(buttonOf("menu-aggregators-confirm-confirm").disabled).toBe(true));
        if (which === "push") await waitFor(() => expect(mockPushKeeta).toHaveBeenCalledTimes(1));

        fireEvent.keyDown(screen.getByTestId("menu-aggregators-confirm"), { key: "Escape", code: "Escape" });
        // Longer than the sheet's exit transition: a sheet that was closing would be gone by now.
        await act(async () => new Promise<void>(settle => setTimeout(settle, 400)));

        expect(screen.getByTestId("menu-aggregators-confirm")).toBeTruthy();
        await act(async () => held.resolve(which === "dry run" ? CLEAN : SUBMITTED));
        expect(await screen.findByTestId("menu-aggregators-push-result-101")).toBeTruthy();
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
    });

    it("lets Escape cancel the confirm while nothing is out", async () => {
        await renderLoaded();
        await openConfirm();

        fireEvent.keyDown(screen.getByTestId("menu-aggregators-confirm"), { key: "Escape", code: "Escape" });

        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
        expect(mockDryRunKeeta).not.toHaveBeenCalled();
        expect(mockPushKeeta).not.toHaveBeenCalled();
    });

    it("ignores the backdrop and the header's Close while the Send is out, and the confirm stays until Keeta answers", async () => {
        const push = deferred<KeetaSyncReportTO>();
        mockPushKeeta.mockReturnValue(push.promise);
        await renderLoaded();
        await openConfirm();
        await confirmSend();
        await waitFor(() => expect(mockPushKeeta).toHaveBeenCalledTimes(1));

        clickBackdrop();
        fireEvent.click(within(screen.getByTestId("menu-aggregators-confirm")).getByLabelText("Close"));
        // Longer than the sheet's exit transition: a sheet that was closing would be gone by now.
        await act(async () => new Promise<void>(settle => setTimeout(settle, 400)));

        expect(screen.getByTestId("menu-aggregators-confirm")).toBeTruthy();
        await act(async () => push.resolve(SUBMITTED));
        expect(await screen.findByTestId("menu-aggregators-push-result-101")).toBeTruthy();
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
    });

    it("lets the backdrop cancel the confirm while nothing is out", async () => {
        await renderLoaded();
        await openConfirm();

        clickBackdrop();

        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
        expect(mockPushKeeta).not.toHaveBeenCalled();
        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(false);
    });

    it("lets the header's Close cancel the confirm while nothing is out", async () => {
        await renderLoaded();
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

    it("checks and sends the store whose Send was pressed, and words the answer on that store's row only", async () => {
        await renderLoaded();

        const confirm = await openConfirm(202);
        expect(confirm.textContent).toContain("Keeta's menu for IC Pizza Riffa is replaced");
        await confirmSend();

        expect(await screen.findByTestId("menu-aggregators-push-result-202")).toBeTruthy();
        expect(mockDryRunKeeta).toHaveBeenCalledWith({ shopId: 202 });
        expect(mockPushKeeta).toHaveBeenCalledTimes(1);
        expect(mockPushKeeta).toHaveBeenCalledWith(202);
        expect(screen.queryByTestId("menu-aggregators-push-result-101")).toBeNull();
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
    });

    it("lists a stopped Send on that store's row only, and leaves the other store's answer standing", async () => {
        await renderLoaded();
        await sendAndSettle(101);
        mockDryRunKeeta.mockResolvedValue(BLOCKED_MENU);

        await openConfirm(202);
        await confirmSend();

        expect(await screen.findByTestId("menu-aggregators-problems-202")).toBeTruthy();
        expect(screen.queryByTestId("menu-aggregators-problems-101")).toBeNull();
        expect(textOf("menu-aggregators-push-result-101")).toContain("Sent to Keeta.");
        expect(mockPushKeeta).toHaveBeenCalledTimes(1);
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
    });

    it("makes every Send wait while a Send is out, with the spinner on the store being sent", async () => {
        const push = deferred<KeetaSyncReportTO>();
        mockPushKeeta.mockReturnValue(push.promise);
        await renderLoaded();
        await openConfirm(202);
        await confirmSend();
        await waitFor(() => expect(mockPushKeeta).toHaveBeenCalledTimes(1));

        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(true);
        expect(buttonOf("menu-aggregators-send-202").disabled).toBe(true);
        // hidden: the open confirm hides the rows from the accessibility tree while the Send is out.
        expect(within(buttonOf("menu-aggregators-send-202")).getByRole("progressbar", { hidden: true })).toBeTruthy();
        expect(within(buttonOf("menu-aggregators-send-101")).queryByRole("progressbar", { hidden: true })).toBeNull();
        await act(async () => push.resolve(SUBMITTED));
        await screen.findByTestId("menu-aggregators-push-result-202");
        expect(buttonOf("menu-aggregators-send-101").disabled).toBe(false);
        expect(buttonOf("menu-aggregators-send-202").disabled).toBe(false);
        await waitFor(() => expect(screen.queryByTestId("menu-aggregators-confirm")).toBeNull());
    });
});
