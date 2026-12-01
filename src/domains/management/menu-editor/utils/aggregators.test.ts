import { describe, it, expect } from "@jest/globals";
import {
    KEETA_BLOCKING_CODES,
    KEETA_PHOTO_WARNING_CODES,
    SYNC_COUNT_KEYS,
    isCleanDryRun,
    lastSyncStamp,
    liveMenuIsSame,
    liveProductsByCategory,
    menuIssueLines,
    photoNoteLines,
    photoResultLines,
    sendNoteLines,
    sendProblemLines,
} from "./aggregators";
import { makeLiveMenu } from "../menuEditorFixtures.testutil";
import type { KeetaLiveMenuDiffTO, KeetaLiveProductTO } from "../types";
import { makeIssue, makePhotoResult, makeSyncLog, makeSyncReport } from "../../keeta/keetaFixtures.testutil";
import type { KeetaMenuIssueTO, KeetaSyncCountsTO, KeetaSyncOutcome } from "../../keeta/types";

interface Refusal {
    outcome: KeetaSyncOutcome;
    valid: boolean;
}

const REFUSALS: Refusal[] = [
    { outcome: "SHOP_NOT_MAPPED", valid: false },
    { outcome: "BUSY", valid: false },
    { outcome: "INVALID", valid: false },
    // The outcome is what counts, not the flags: a refusal that lands with valid true is still no check.
    { outcome: "KEETA_REJECTED", valid: true },
    { outcome: "DISABLED", valid: true },
];

// A Record, not an array: adding a member to KeetaSyncCountsTO fails `tsc` here until it is listed, and the
// test below then insists SYNC_COUNT_KEYS lists it too (the review would silently leave Keeta's new count out).
const EVERY_COUNT_KEY: Record<keyof KeetaSyncCountsTO, true> = {
    categories: true,
    spus: true,
    groups: true,
    options: true,
    specialty: true,
    spusSoldOut: true,
    optionsSoldOut: true,
    excluded: true,
};

describe("SYNC_COUNT_KEYS", () => {
    it("lists every count Keeta answers with, once", () => {
        expect([...SYNC_COUNT_KEYS].sort()).toEqual(Object.keys(EVERY_COUNT_KEY).sort());
        expect(new Set(SYNC_COUNT_KEYS).size).toBe(SYNC_COUNT_KEYS.length);
    });

    it("lists them in the order the review shows them", () => {
        expect([...SYNC_COUNT_KEYS]).toEqual([
            "categories",
            "spus",
            "groups",
            "options",
            "specialty",
            "spusSoldOut",
            "optionsSoldOut",
            "excluded",
        ]);
    });

    it("names only keys that the default report really carries", () => {
        const counts = makeSyncReport().counts;

        expect(counts).not.toBeNull();
        for (const key of SYNC_COUNT_KEYS) {
            expect(typeof counts?.[key]).toBe("number");
        }
    });
});

describe("isCleanDryRun", () => {
    it("is true for a DRY_RUN that is valid and has no errors", () => {
        expect(isCleanDryRun(makeSyncReport())).toBe(true);
    });

    it("stays true when the clean menu has warnings: a warning is no reason to hold a send back", () => {
        expect(isCleanDryRun(makeSyncReport({ warnings: [makeIssue({ code: "PHOTO_SMALL" })] }))).toBe(true);
    });

    it("is false for an invalid DRY_RUN", () => {
        const invalid = makeSyncReport({ valid: false, errors: [makeIssue(), makeIssue({ code: "EMPTY_GROUP" })] });

        expect(isCleanDryRun(invalid)).toBe(false);
    });

    it("is false for a DRY_RUN that says valid but carries errors", () => {
        expect(isCleanDryRun(makeSyncReport({ valid: true, errors: [makeIssue()] }))).toBe(false);
    });

    it("is false for a DRY_RUN that is not valid even with no errors listed", () => {
        expect(isCleanDryRun(makeSyncReport({ valid: false, errors: [] }))).toBe(false);
    });

    it("is false for SUBMITTED, which is a push answer and never a check", () => {
        expect(isCleanDryRun(makeSyncReport({ outcome: "SUBMITTED", taskId: 777 }))).toBe(false);
    });

    it.each(REFUSALS)("is false for the refusal $outcome", ({ outcome, valid }) => {
        expect(isCleanDryRun(makeSyncReport({ outcome, valid, counts: null }))).toBe(false);
    });

    it("is false when there is no check at all", () => {
        expect(isCleanDryRun(null)).toBe(false);
        expect(isCleanDryRun(undefined)).toBe(false);
    });
});

describe("menuIssueLines", () => {
    it("shows each finding as its code, the Keeta code it is about and its message", () => {
        const lines = menuIssueLines([
            makeIssue({ code: "MISSING_PRICE", openItemCode: "spu-12", message: "Product has no Keeta price" }),
            makeIssue({ code: "EMPTY_GROUP", openItemCode: "grp-3", message: "Group has no options" }),
        ]);

        expect(lines).toEqual([
            { code: "MISSING_PRICE", where: "spu-12", message: "Product has no Keeta price" },
            { code: "EMPTY_GROUP", where: "grp-3", message: "Group has no options" },
        ]);
    });

    it("keeps where null for a finding about the whole menu", () => {
        const [line] = menuIssueLines([makeIssue({ openItemCode: null })]);

        expect(line.where).toBeNull();
    });

    it("keeps Keeta's order, and answers no lines for no findings", () => {
        const lines = menuIssueLines([makeIssue({ code: "B" }), makeIssue({ code: "A" })]);

        expect(lines.map(line => line.code)).toEqual(["B", "A"]);
        expect(menuIssueLines([])).toEqual([]);
    });

    it("does not touch the findings it was given", () => {
        const issues = [makeIssue()];

        menuIssueLines(issues);

        expect(issues).toEqual([makeIssue()]);
    });
});

describe("lastSyncStamp", () => {
    it("shows the request time as the server's own clock reads it", () => {
        expect(lastSyncStamp(makeSyncLog({ requestedAt: "2026-10-22T20:00:00", resultAt: "2026-10-22T20:01:00" }))).toBe(
            "2026-10-22 20:00"
        );
    });

    it("falls back to the result time for a result Keeta reported unasked", () => {
        expect(lastSyncStamp(makeSyncLog({ requestedAt: null, resultAt: "2026-10-23T08:44:00" }))).toBe("2026-10-23 08:44");
    });

    it("is null when neither time is known", () => {
        expect(lastSyncStamp(makeSyncLog({ requestedAt: null, resultAt: null }))).toBeNull();
    });

    it("shows a time it cannot read as it was received", () => {
        expect(lastSyncStamp(makeSyncLog({ requestedAt: "yesterday evening" }))).toBe("yesterday evening");
    });
});

describe("liveMenuIsSame", () => {
    const EMPTY = makeLiveMenu().diff as KeetaLiveMenuDiffTO;

    it("is true when every list of the diff is empty", () => {
        expect(liveMenuIsSame(EMPTY)).toBe(true);
    });

    it.each(Object.keys(EMPTY) as (keyof KeetaLiveMenuDiffTO)[])("is false when %s has an entry", key => {
        const diff = { ...EMPTY, [key]: [{ openItemCode: "x", name: "X" }] } as unknown as KeetaLiveMenuDiffTO;

        expect(liveMenuIsSame(diff)).toBe(false);
    });
});

describe("liveProductsByCategory", () => {
    const product = (code: string, categoryCodes: string[]): KeetaLiveProductTO => ({
        openItemCode: code,
        name: code,
        categoryCodes,
        onSale: true,
        skus: [],
    });

    it("keeps Keeta's order of categories and groups each product under the categories it names", () => {
        const report = makeLiveMenu({
            categories: [
                { openItemCode: "b", name: "B" },
                { openItemCode: "a", name: "A" },
            ],
            products: [product("p1", ["a"]), product("p2", ["b"]), product("p3", ["a", "b"])],
        });

        const groups = liveProductsByCategory(report);

        expect(groups.map(group => group.category?.openItemCode)).toEqual(["b", "a"]);
        expect(groups[0].products.map(p => p.openItemCode)).toEqual(["p2", "p3"]);
        expect(groups[1].products.map(p => p.openItemCode)).toEqual(["p1", "p3"]);
    });

    it("puts the products that name no listed category last, only when there are any", () => {
        const none = liveProductsByCategory(makeLiveMenu());
        const some = liveProductsByCategory(makeLiveMenu({ products: [...makeLiveMenu().products, product("p9", ["gone"]), product("p10", [])] }));

        expect(none.some(group => group.category === null)).toBe(false);
        expect(some[some.length - 1].category).toBeNull();
        expect(some[some.length - 1].products.map(p => p.openItemCode)).toEqual(["p9", "p10"]);
    });
});

describe("sendProblemLines", () => {
    it("maps a known code to its key with the item name and group id", () => {
        const issue = makeIssue({ code: "MISSING_PRICE", itemName: "BBQ Chicken Ranch Baguette Pizza", menuItemGroupId: 50 });

        expect(sendProblemLines([issue])).toEqual([
            { key: "aggregators.problems.MISSING_PRICE", name: "BBQ Chicken Ranch Baguette Pizza", code: "MISSING_PRICE", menuItemGroupId: 50 },
        ]);
    });

    it.each([...KEETA_BLOCKING_CODES])("maps the blocking code %s to its own sentence", code => {
        expect(sendProblemLines([makeIssue({ code })])[0].key).toBe(`aggregators.problems.${code}`);
    });

    it("maps an unknown code to problems.other, keeping the code for the data attribute", () => {
        const [line] = sendProblemLines([makeIssue({ code: "SOMETHING_NEW", itemName: "Pepsi" })]);

        expect(line.key).toBe("aggregators.problems.other");
        expect(line.code).toBe("SOMETHING_NEW");
        expect(line.name).toBe("Pepsi");
    });

    it("turns a missing itemName or menuItemGroupId into null", () => {
        // Parsed as the server sends it: rows written before the backend named its findings carry neither member.
        const legacy: KeetaMenuIssueTO = JSON.parse('{"code":"EMPTY_GROUP","openItemCode":"grp-3","message":"Group grp-3 is empty"}');
        const nulls = makeIssue({ itemName: null, menuItemGroupId: null });

        expect(sendProblemLines([legacy, nulls])).toEqual([
            { key: "aggregators.problems.EMPTY_GROUP", name: null, code: "EMPTY_GROUP", menuItemGroupId: null },
            { key: "aggregators.problems.MISSING_PRICE", name: null, code: "MISSING_PRICE", menuItemGroupId: null },
        ]);
    });

    it("keeps the order of the findings", () => {
        const lines = sendProblemLines([makeIssue({ itemName: "A" }), makeIssue({ code: "EMPTY_MENU", itemName: null })]);

        expect(lines.map(line => line.code)).toEqual(["MISSING_PRICE", "EMPTY_MENU"]);
    });
});

describe("sendNoteLines", () => {
    it("keeps the message verbatim with the item name", () => {
        const message = "Keeta answered 107000711: picture too small";

        expect(sendNoteLines([makeIssue({ code: "PICTURE_UPLOAD_FAILED", itemName: "Coca Cola", message })])).toEqual([
            { name: "Coca Cola", message, key: null, detail: null, outcome: null, code: null },
        ]);
    });

    it("turns a missing itemName into null", () => {
        const legacy: KeetaMenuIssueTO = JSON.parse('{"code":"X","openItemCode":null,"message":"Menu note"}');

        expect(sendNoteLines([legacy])).toEqual([{ name: null, message: "Menu note", key: null, detail: null, outcome: null, code: null }]);
    });
});

describe("photoResultLines", () => {
    it("orders failed, then uploaded, then unchanged, keeping the server's order within each", () => {
        const lines = photoResultLines([
            makePhotoResult({ productId: 1, itemName: "A", outcome: "UNCHANGED" }),
            makePhotoResult({ productId: 2, itemName: "B", outcome: "UPLOADED" }),
            makePhotoResult({ productId: 3, itemName: "C", outcome: "FAILED", reasonCode: "PHOTO_DOWNLOAD_FAILED" }),
            makePhotoResult({ productId: 4, itemName: "D", outcome: "UPLOADED" }),
            makePhotoResult({ productId: 5, itemName: "E", outcome: "FAILED", reasonCode: "PHOTO_TOO_LARGE" }),
            makePhotoResult({ productId: 6, itemName: "F", outcome: "UNCHANGED" }),
        ]);

        expect(lines.map(line => line.name)).toEqual(["C", "E", "B", "D", "A", "F"]);
    });

    it("maps each FAILED code to its photo note and an unknown one to other", () => {
        const failed = (reasonCode: string | null): string =>
            photoResultLines([makePhotoResult({ outcome: "FAILED", reasonCode, reason: "no separator" })])[0].key ?? "";

        for (const code of KEETA_PHOTO_WARNING_CODES) {
            expect(failed(code)).toBe(`aggregators.photoNotes.${code}`);
        }
        expect(failed("PHOTO_SOMETHING_NEW")).toBe("aggregators.photoNotes.other");
        expect(failed(null)).toBe("aggregators.photoNotes.other");
    });

    it("reads Keeta's words out of a rejected photo's reason", () => {
        const [line] = photoResultLines([
            makePhotoResult({ outcome: "FAILED", reasonCode: "PHOTO_UPLOAD_REJECTED", reason: "Keeta refused the photo (code 107000711): picture too small" }),
        ]);

        expect(line).toMatchObject({ key: "aggregators.photoNotes.rejectedWithReason", detail: "picture too small", outcome: "FAILED", code: "PHOTO_UPLOAD_REJECTED" });
    });

    it("words an enlarged upload with the small-source note", () => {
        const [small, plain] = photoResultLines([
            makePhotoResult({ outcome: "UPLOADED", reasonCode: "PHOTO_SOURCE_SMALL" }),
            makePhotoResult({ outcome: "UPLOADED", reasonCode: null }),
        ]);

        expect(small.key).toBe("aggregators.photoNotes.PHOTO_SOURCE_SMALL");
        expect(plain.key).toBe("aggregators.photoResults.reasons.UPLOADED");
    });

    it("words each UNCHANGED reason and falls back for an unknown one", () => {
        const unchanged = (reasonCode: string | null): string | null =>
            photoResultLines([makePhotoResult({ outcome: "UNCHANGED", reasonCode })])[0].key;

        for (const code of ["PHOTO_NONE", "PHOTO_NOT_A_LINK", "PHOTO_REMOVED", "PHOTO_UPLOADED_BY_HAND", "PHOTO_CHANGED_DURING_SEND"]) {
            expect(unchanged(code)).toBe(`aggregators.photoResults.reasons.${code}`);
        }
        expect(unchanged(null)).toBe("aggregators.photoResults.reasons.UNCHANGED");
        expect(unchanged("PHOTO_SOMETHING_NEW")).toBe("aggregators.photoResults.reasons.UNCHANGED");
    });

    it("marks photo-warning and build-warning lines with no outcome", () => {
        const [photo] = photoNoteLines([makeIssue({ code: "PHOTO_TOO_LARGE" })]);
        const [build] = sendNoteLines([makeIssue({ code: "X" })]);

        expect(photo.outcome).toBeNull();
        expect(build.outcome).toBeNull();
        expect(build.code).toBeNull();
    });
});

describe("photoNoteLines", () => {
    // The message has no "): ", so a rejected upload also lands on its own plain sentence here.
    it.each([...KEETA_PHOTO_WARNING_CODES])("maps the photo code %s to its own sentence", code => {
        const [line] = photoNoteLines([makeIssue({ code, itemName: "Coca Cola", message: "no separator here" })]);

        expect(line).toEqual({ name: "Coca Cola", message: "no separator here", key: `aggregators.photoNotes.${code}`,
            detail: null,
            outcome: null,
            code,
        });
    });

    it("quotes Keeta's own words for a rejected upload, trimmed and without Keeta's code", () => {
        const message = "Keeta refused the photo (code 107000711):   picture too small  ";

        expect(photoNoteLines([makeIssue({ code: "PHOTO_UPLOAD_REJECTED", itemName: "Coca Cola", message })])).toEqual([
            { name: "Coca Cola", message, key: "aggregators.photoNotes.rejectedWithReason", detail: "picture too small", outcome: null, code: "PHOTO_UPLOAD_REJECTED" },
        ]);
    });

    it.each([
        ["a null Keeta message", "Keeta refused the photo (code 5): null"],
        ["a blank Keeta message", "Keeta refused the photo (code 5): "],
        ["no separator", "oops"],
    ])("uses the plain rejected sentence for %s", (_label, message) => {
        const [line] = photoNoteLines([makeIssue({ code: "PHOTO_UPLOAD_REJECTED", message })]);

        expect(line.key).toBe("aggregators.photoNotes.PHOTO_UPLOAD_REJECTED");
        expect(line.detail).toBeNull();
    });

    it("maps an unknown code to photoNotes.other", () => {
        const [line] = photoNoteLines([makeIssue({ code: "PHOTO_SOMETHING_NEW", message: "x (code 1): y" })]);

        expect(line.key).toBe("aggregators.photoNotes.other");
        expect(line.detail).toBeNull();
    });

    it("passes itemName through and turns a missing one into null, keeping the order", () => {
        const missing: KeetaMenuIssueTO = JSON.parse('{"code":"PHOTO_TOO_LARGE","openItemCode":"spu-9","message":"too big"}');
        const lines = photoNoteLines([makeIssue({ code: "PHOTO_SOURCE_SMALL", itemName: "7Up" }), missing]);

        expect(lines.map(line => line.name)).toEqual(["7Up", null]);
        expect(lines.map(line => line.key)).toEqual(["aggregators.photoNotes.PHOTO_SOURCE_SMALL", "aggregators.photoNotes.PHOTO_TOO_LARGE"]);
    });
});
