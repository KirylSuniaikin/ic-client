import { describe, it, expect } from "@jest/globals";
import { makeStore } from "../keetaFixtures.testutil";
import type { KeetaStoreActionResultTO, KeetaStoreStateTO } from "../types";
import { describeStoreActionResult, describeStoreBadge, storeConfirmCopy, storePillTone } from "./storeBadge";

function shop(overrides: Partial<KeetaStoreStateTO> = {}): KeetaStoreStateTO {
    return makeStore(overrides).state;
}

function result(overrides: Partial<KeetaStoreActionResultTO> = {}): KeetaStoreActionResultTO {
    return { outcome: "PAUSED", shopId: 101, ...overrides };
}

describe("describeStoreBadge: the rules of the chip", () => {
    it("reads our own pause as a red chip that offers Resume, naming who paused it and when", () => {
        const view = describeStoreBadge(
            shop({ pausedByUs: true, pausedBy: "amira", pausedAt: "2026-10-24T14:05:00", keetaOpen: false })
        );

        expect(view).toEqual({
            label: "Keeta paused by amira at 14:05",
            colour: "brand",
            outlined: false,
            action: "resume",
            tooltip: null,
        });
    });

    it("says 'a manager' when nobody is named, and leaves out the time when none is known", () => {
        const view = describeStoreBadge(shop({ pausedByUs: true, pausedBy: null, pausedAt: null }));

        expect(view.label).toBe("Keeta paused by a manager");
    });

    it("shows the time as Bahrain wall-clock, not shifted into the device's zone", () => {
        const view = describeStoreBadge(shop({ pausedByUs: true, pausedBy: "amira", pausedAt: "2026-10-24T23:05:00" }));

        expect(view.label).toBe("Keeta paused by amira at 23:05");
    });

    it("reads Keeta's own block as an outlined red chip that offers Resume, with a tooltip saying why", () => {
        const view = describeStoreBadge(shop({ platformOverride: true, keetaOpen: false }));

        expect(view).toEqual({
            label: "Keeta paused by Keeta (delivery blocked)",
            colour: "brand",
            outlined: true,
            action: "resume",
            tooltip:
                "Keeta stopped delivery orders itself, for example after an order was not accepted in time. Tap to resume.",
        });
    });

    it("reads an open shop as a green 'Keeta open' that offers Pause", () => {
        expect(describeStoreBadge(shop({ keetaOpen: true }))).toEqual({
            label: "Keeta open",
            colour: "success",
            outlined: false,
            action: "pause",
            tooltip: null,
        });
    });

    it("reads a closed shop as a grey 'Keeta closed' that offers Pause", () => {
        expect(describeStoreBadge(shop({ keetaOpen: false }))).toEqual({
            label: "Keeta closed",
            colour: "muted",
            outlined: false,
            action: "pause",
            tooltip: null,
        });
    });

    it("reads a status nobody has learned yet as a grey 'Keeta status unknown', which is not 'closed'", () => {
        expect(describeStoreBadge(shop({ keetaOpen: null }))).toEqual({
            label: "Keeta status unknown",
            colour: "muted",
            outlined: false,
            action: "pause",
            tooltip: null,
        });
    });
});

describe("describeStoreBadge: precedence", () => {
    it.each([true, false, null])("puts our own pause before Keeta's block and before an open state of %s", keetaOpen => {
        const view = describeStoreBadge(shop({ pausedByUs: true, platformOverride: true, keetaOpen }));

        expect(view.action).toBe("resume");
        expect(view.label).toContain("Keeta paused by");
        expect(view.outlined).toBe(false);
    });

    it.each([true, false, null])("puts Keeta's block before an open state of %s", keetaOpen => {
        const view = describeStoreBadge(shop({ platformOverride: true, keetaOpen }));

        expect(view.label).toBe("Keeta paused by Keeta (delivery blocked)");
        expect(view.tooltip).not.toBeNull();
    });
});

describe("describeStoreBadge: several shops", () => {
    it("prefixes the shop's name when the branch has more than one shop", () => {
        const view = describeStoreBadge(shop({ shopName: "IC Pizza Seef", keetaOpen: true }), true);

        expect(view.label).toBe("IC Pizza Seef: Keeta open");
    });

    it("prefixes every kind of chip, keeping the rest of the rule", () => {
        const view = describeStoreBadge(shop({ shopName: "IC Pizza Seef", platformOverride: true }), true);

        expect(view.label).toBe("IC Pizza Seef: Keeta paused by Keeta (delivery blocked)");
        expect(view.tooltip).not.toBeNull();
    });

    it.each([null, "", "   "])("calls a shop whose name is %j by its id", shopName => {
        const view = describeStoreBadge(shop({ shopId: 202, shopName, keetaOpen: true }), true);

        expect(view.label).toBe("Shop 202: Keeta open");
    });

    it("leaves the name out when the branch has one shop", () => {
        expect(describeStoreBadge(shop({ shopName: "IC Pizza Seef", keetaOpen: true })).label).toBe("Keeta open");
    });
});

describe("storePillTone", () => {
    it("is open only while Keeta is taking orders", () => {
        expect(storePillTone(shop({ keetaOpen: true }))).toBe("open");
    });

    it.each([
        ["paused by us", { pausedByUs: true, keetaOpen: true }],
        ["blocked by Keeta", { platformOverride: true, keetaOpen: true }],
        ["Keeta reports it closed", { keetaOpen: false }],
        ["Keeta's status is unknown", { keetaOpen: null }],
    ] as const)("is stopped when %s", (_case, overrides) => {
        expect(storePillTone(shop(overrides))).toBe("stopped");
    });
});

describe("storeConfirmCopy", () => {
    it("asks before resuming a shop Keeta paused, saying Keeta did it", () => {
        const copy = storeConfirmCopy("resume", shop({ shopName: "IC Pizza Seef", platformOverride: true }));

        expect(copy).toEqual({
            title: "Resume Keeta orders?",
            message:
                "Keeta starts sending new orders to IC Pizza Seef again. Keeta paused it itself, for example after an order was not accepted in time.",
            confirmLabel: "Resume Keeta",
        });
    });

    it("asks before pausing, naming the shop", () => {
        const copy = storeConfirmCopy("pause", shop({ shopName: "IC Pizza Seef" }));

        expect(copy).toEqual({
            title: "Pause Keeta orders?",
            message: "Keeta stops sending new orders to IC Pizza Seef until a manager resumes it.",
            confirmLabel: "Pause Keeta",
        });
    });

    it("asks before resuming, naming the shop and who paused it and when", () => {
        const copy = storeConfirmCopy(
            "resume",
            shop({ shopName: "IC Pizza Seef", pausedByUs: true, pausedBy: "amira", pausedAt: "2026-10-24T14:05:00" })
        );

        expect(copy).toEqual({
            title: "Resume Keeta orders?",
            message: "Keeta starts sending new orders to IC Pizza Seef again. Paused by amira on 2026-10-24 14:05.",
            confirmLabel: "Resume Keeta",
        });
    });

    it("leaves out what a resume cannot say: an unknown time, and says 'a manager' for an unknown name", () => {
        const copy = storeConfirmCopy("resume", shop({ pausedByUs: true, pausedBy: null, pausedAt: null }));

        expect(copy.message).toBe("Keeta starts sending new orders to IC Pizza Seef again. Paused by a manager.");
    });

    it("calls a shop with no name by its id", () => {
        const copy = storeConfirmCopy("pause", shop({ shopId: 202, shopName: null }));

        expect(copy.message).toBe("Keeta stops sending new orders to Shop 202 until a manager resumes it.");
    });
});

describe("describeStoreActionResult", () => {
    it.each([
        ["PAUSED", null],
        ["RESUMED", null],
        ["BUSY", "Another pause or resume is running. Try again in a moment."],
        ["DISABLED", "The Keeta integration is switched off."],
        ["NO_ACTIVE_TOKEN", "Keeta is not connected. Ask the owner to reconnect it."],
        ["SHOP_NOT_FOUND", "This Keeta shop is no longer linked to the branch."],
        ["SHOP_REMOVED", "This Keeta shop is no longer linked to the branch."],
        ["SHOP_NOT_MAPPED", "This Keeta shop is no longer linked to the branch."],
        ["KEETA_UNREACHABLE", "Keeta could not be reached. Try again."],
    ] as const)("%s is told as: %s", (outcome, text) => {
        expect(describeStoreActionResult(result({ outcome }))).toBe(text);
    });

    describe("KEETA_REJECTED", () => {
        it("gives Keeta's words and its code", () => {
            const refused = result({ outcome: "KEETA_REJECTED", keetaMessage: "Store is closed", keetaCode: 40001 });

            expect(describeStoreActionResult(refused)).toBe("Keeta refused: Store is closed (code 40001)");
        });

        it("gives the words alone when there is no code", () => {
            const refused = result({ outcome: "KEETA_REJECTED", keetaMessage: "Store is closed" });

            expect(describeStoreActionResult(refused)).toBe("Keeta refused: Store is closed");
        });

        it("gives the code alone when there are no words, a code of zero included", () => {
            expect(describeStoreActionResult(result({ outcome: "KEETA_REJECTED", keetaCode: 40001 }))).toBe(
                "Keeta refused (code 40001)"
            );
            expect(describeStoreActionResult(result({ outcome: "KEETA_REJECTED", keetaCode: 0 }))).toBe(
                "Keeta refused (code 0)"
            );
        });

        it("says only that Keeta refused when it gave neither, a blank message counting as none", () => {
            expect(describeStoreActionResult(result({ outcome: "KEETA_REJECTED" }))).toBe("Keeta refused");
            expect(describeStoreActionResult(result({ outcome: "KEETA_REJECTED", keetaMessage: "  " }))).toBe(
                "Keeta refused"
            );
        });
    });

    it("still says that nothing went through for an outcome this version does not know", () => {
        // The wire can carry an outcome a newer backend added, which the types cannot name.
        const fromNewerBackend: KeetaStoreActionResultTO = JSON.parse('{"outcome":"SOMETHING_NEW","shopId":101}');

        expect(describeStoreActionResult(fromNewerBackend)).toBe("Request failed");
    });
});
