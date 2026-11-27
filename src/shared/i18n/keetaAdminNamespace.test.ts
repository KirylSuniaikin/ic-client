// Pins the web-only `keetaAdmin` namespace registration: both locale bundles and the `ns` list. A
// namespace missing from `ns` silently 404s every lookup at runtime. Web-only on purpose: the mobile
// parity test byte-compares only the customer namespaces, so none of these keys belong there.
import { describe, it, expect } from "@jest/globals";
import { readFileSync } from "fs";
import { join } from "path";
import i18n, { resources } from "./index";
import enKeetaAdmin from "./locales/en/keetaAdmin.json";
import arKeetaAdmin from "./locales/ar/keetaAdmin.json";
import { KEETA_OUTCOMES, outcomeLabelKey } from "../../domains/management/keeta/utils/keetaFormat";
import { SYNC_COUNT_KEYS } from "../../domains/management/menu-editor/utils/aggregators";
import type {
    KeetaConnectionFailure,
    KeetaHoursOutcome,
    KeetaSyncOutcome,
} from "../../domains/management/keeta/types";

function keyTree(value: unknown, prefix = ""): string[] {
    if (typeof value !== "object" || value === null) return [prefix];
    return Object.entries(value).flatMap(([key, child]) => keyTree(child, prefix ? `${prefix}.${key}` : key));
}

// Records, not arrays: adding a member to one of the backend outcome unions fails `tsc` here until the
// new value is listed, and the tests below then insist it has a label in both languages.
const SYNC_OUTCOMES: Record<KeetaSyncOutcome, true> = {
    DRY_RUN: true,
    SUBMITTED: true,
    SHOP_NOT_FOUND: true,
    SHOP_REMOVED: true,
    SHOP_NOT_MAPPED: true,
    BRANCH_NOT_FOUND: true,
    INVALID: true,
    DISABLED: true,
    NO_ACTIVE_TOKEN: true,
    BUSY: true,
    KEETA_REJECTED: true,
    KEETA_UNREACHABLE: true,
};
const HOURS_OUTCOMES: Record<KeetaHoursOutcome, true> = {
    DRY_RUN: true,
    PUSHED: true,
    COMPARED: true,
    INVALID: true,
    CLOSED_WEEK: true,
    NO_SCHEDULE: true,
    SHOP_NOT_FOUND: true,
    SHOP_REMOVED: true,
    SHOP_NOT_MAPPED: true,
    DISABLED: true,
    NO_ACTIVE_TOKEN: true,
    BUSY: true,
    KEETA_REJECTED: true,
    KEETA_UNREACHABLE: true,
};
const CONNECTION_FAILURES: Record<KeetaConnectionFailure, true> = {
    DISABLED: true,
    NO_ACTIVE_TOKEN: true,
};

const EVERY_BACKEND_OUTCOME = [
    ...new Set([
        ...Object.keys(SYNC_OUTCOMES),
        ...Object.keys(HOURS_OUTCOMES),
        ...Object.keys(CONNECTION_FAILURES),
    ]),
];

function placeholders(text: unknown): string[] {
    return typeof text === "string" ? (text.match(/{{\w+}}/g) ?? []).sort() : [];
}

describe("i18n keetaAdmin namespace registration", () => {
    it("registers the keetaAdmin namespace in the English resource bundle", () => {
        expect(resources.en.keetaAdmin).toEqual(enKeetaAdmin);
    });

    it("registers the keetaAdmin namespace in the Arabic resource bundle", () => {
        expect(resources.ar.keetaAdmin).toEqual(arKeetaAdmin);
    });

    it("includes keetaAdmin in the list of namespaces i18next loads", () => {
        expect(i18n.options.ns).toContain("keetaAdmin");
    });

    it("keeps identical key trees in English and Arabic", () => {
        expect(keyTree(arKeetaAdmin).sort()).toEqual(keyTree(enKeetaAdmin).sort());
    });

    it("leaves no empty string in either language", () => {
        expect(keyTree(enKeetaAdmin).filter(key => i18n.getResource("en", "keetaAdmin", key) === "")).toEqual([]);
        expect(keyTree(arKeetaAdmin).filter(key => i18n.getResource("ar", "keetaAdmin", key) === "")).toEqual([]);
    });

    it("has one label for every outcome value the backend can answer", () => {
        expect(Object.keys(enKeetaAdmin.outcomes).sort()).toEqual([...KEETA_OUTCOMES, "UNKNOWN"].sort());
    });

    it.each([1101, 1102, 1201, 1202, 1301, 1302, 1303])("has a label for webhook event %i", eventId => {
        expect(Object.keys(enKeetaAdmin.events)).toContain(String(eventId));
    });

    it.each(EVERY_BACKEND_OUTCOME)("labels the backend outcome %s in both languages", outcome => {
        expect(outcomeLabelKey(outcome)).toBe(`outcomes.${outcome}`);
        expect(Object.keys(enKeetaAdmin.outcomes)).toContain(outcome);
        expect(Object.keys(arKeetaAdmin.outcomes)).toContain(outcome);
    });

    it("lists every backend outcome in KEETA_OUTCOMES, the set the formatter recognises", () => {
        expect([...KEETA_OUTCOMES].sort()).toEqual([...EVERY_BACKEND_OUTCOME].sort());
    });

    it("falls back to the Unexpected answer label for a value the web does not know", () => {
        expect(outcomeLabelKey("SOMETHING_NEW")).toBe("outcomes.UNKNOWN");
        expect(i18n.t("outcomes.UNKNOWN", { ns: "keetaAdmin", lng: "en", outcome: "SOMETHING_NEW" })).toBe("Unexpected answer: SOMETHING_NEW");
    });

    it("labels an unknown webhook event as Event N in English", () => {
        expect(i18n.t("events.unknown", { ns: "keetaAdmin", lng: "en", id: 9999 })).toBe("Event 9999");
    });

    it("keeps the same {{placeholders}} in every Arabic string as in its English twin", () => {
        const mismatched = keyTree(enKeetaAdmin).filter(
            key => placeholders(i18n.getResource("en", "keetaAdmin", key)).join() !== placeholders(i18n.getResource("ar", "keetaAdmin", key)).join()
        );

        expect(mismatched).toEqual([]);
    });

    it("keeps only the top-level keys, common keys and sync keys the Keeta screen still reads", () => {
        expect(Object.keys(enKeetaAdmin).sort()).toEqual(
            ["common", "days", "disabledBanner", "events", "keetaAnswer", "keetaAnswerNoCode", "modifiers", "outcomes", "status", "sync", "tabs", "title"].sort()
        );
        expect(Object.keys(enKeetaAdmin.common).sort()).toEqual(["cancel", "no", "none", "requestFailed", "retry", "yes"]);
        expect(Object.keys(enKeetaAdmin.sync).sort()).toEqual(["counts", "history", "review"]);
        expect(Object.keys(enKeetaAdmin.sync.review).sort()).toEqual(["errors", "fixErrors", "invalid", "valid", "warnings"]);
    });

    it("words SHOP_NOT_MAPPED as pointing to Status → Shops", () => {
        expect(enKeetaAdmin.outcomes.SHOP_NOT_MAPPED).toBe(
            "This shop is not linked to a branch yet. Link it to a branch under Status → Shops first."
        );
    });

    it("words the sub-tabs of the Keeta tab", () => {
        expect(enKeetaAdmin.tabs).toEqual({ status: "Status", menu: "Menu", modifiers: "Modifiers", history: "Sync history" });
        expect(arKeetaAdmin.tabs).toEqual({ status: "الحالة", menu: "القائمة", modifiers: "الخيارات الإضافية", history: "سجل المزامنة" });
    });
});

const MENU_EDITOR_ROOT = join(__dirname, "..", "..", "domains", "management", "menu-editor");
// The Aggregators components read Keeta's vocabulary through a second translator named `tKeeta`, so the menuAdmin
// wording scan (which matches `t("…")`) never takes a keetaAdmin key for a menuAdmin one. A key typed wrong here
// would show its raw name on screen, and the tests that read the screen look only at the strings they assert.
const TKEETA_FILES = ["components/aggregators/AggregatorReviewSheet.tsx"];
const LANGUAGES = ["en", "ar"] as const;

/** The keys a file names as plain strings in a `tKeeta("…")` call; keys built from a template literal are not found. */
function keysNamedThroughTKeeta(relativePath: string): string[] {
    const source = readFileSync(join(MENU_EDITOR_ROOT, relativePath), "utf8");
    return [...source.matchAll(/\btKeeta\(\s*"([^"$`]+)"/g)].map(match => match[1]);
}

describe("i18n keetaAdmin namespace: the words the Aggregators section borrows", () => {
    it.each(TKEETA_FILES)("finds in both languages every key %s names through tKeeta", file => {
        const keys = keysNamedThroughTKeeta(file);

        // A file that names no key would pass the check below by finding nothing, so the scan itself is held to account.
        expect(keys.length).toBeGreaterThan(0);
        for (const language of LANGUAGES) {
            expect(keys.filter(key => typeof i18n.getResource(language, "keetaAdmin", key) !== "string")).toEqual([]);
        }
    });

    it.each([...SYNC_COUNT_KEYS])("labels the sync count %s in both languages", key => {
        for (const language of LANGUAGES) {
            expect(typeof i18n.getResource(language, "keetaAdmin", `sync.counts.${key}`)).toBe("string");
        }
    });

    it("labels exactly the counts the review lists, no more and no fewer", () => {
        for (const bundle of [enKeetaAdmin, arKeetaAdmin]) {
            expect(Object.keys(bundle.sync.counts).sort()).toEqual([...SYNC_COUNT_KEYS].sort());
        }
    });
});

const MANAGEMENT_ROOT = join(__dirname, "..", "..", "domains", "management");
const KEETA_NAMESPACE_FILES = [
    "keeta/components/KeetaAggregatorTab.tsx",
    "aggregators/components/AggregatorsScreen.tsx",
    "keeta/components/modifiers/KeetaModifiersTab.tsx",
];

/**
 * The keetaAdmin keys a file names: `t("…")` calls where the file reads only that namespace (the screen reads
 * menuAdmin for its title, so it is held to its `labelKey`s alone), and the `labelKey` of an aggregator tab.
 */
function keysNamedInKeetaFile(relativePath: string): string[] {
    const source = readFileSync(join(MANAGEMENT_ROOT, relativePath), "utf8");
    const plain = relativePath.startsWith("keeta/")
        ? [...source.matchAll(/\bt\(\s*"([^"$`]+)"/g)].map(match => match[1])
        : [];
    const labelKeys = [...source.matchAll(/labelKey:\s*"([^"]+)"/g)].map(match => match[1]);
    return [...plain, ...labelKeys];
}

describe("i18n keetaAdmin namespace: the Keeta tab and the Aggregators screen", () => {
    it.each(KEETA_NAMESPACE_FILES)("finds in both languages every keetaAdmin key %s names", file => {
        const keys = keysNamedInKeetaFile(file);

        expect(keys.length).toBeGreaterThan(0);
        for (const language of LANGUAGES) {
            expect(keys.filter(key => typeof i18n.getResource(language, "keetaAdmin", key) !== "string")).toEqual([]);
        }
    });
});

// The English the Modifiers tab's tests assert, word for word (the Arabic waits for the owner's sign-off, so it is
// held to the parity checks above and not pinned here).
const MODIFIERS_W1_ENGLISH = {
    tabs: { modifiers: "Modifiers" },
    modifiers: {
        hint: "Choice groups and their options, as Keeta shows them. Changes reach Keeta when you Check and Send on the Menu tab.",
    },
};

describe("i18n keetaAdmin namespace: the Modifiers tab strings", () => {
    it("ships the English strings the Modifiers tab's tests assert word for word", () => {
        expect(enKeetaAdmin).toMatchObject(MODIFIERS_W1_ENGLISH);
    });
});
