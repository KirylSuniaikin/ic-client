// Pins the web-only `keetaAdmin` namespace registration: both locale bundles and the `ns` list. A
// namespace missing from `ns` silently 404s every lookup at runtime. Web-only on purpose: the mobile
// parity test byte-compares only the customer namespaces, so none of these keys belong there.
import { describe, it, expect } from "@jest/globals";
import i18n, { resources } from "./index";
import enKeetaAdmin from "./locales/en/keetaAdmin.json";
import arKeetaAdmin from "./locales/ar/keetaAdmin.json";
import { KEETA_OUTCOMES, outcomeLabelKey } from "../../domains/management/keeta/utils/keetaFormat";
import { KEETA_ALLERGENS } from "../../domains/management/keeta/types";
import type {
    KeetaConnectionFailure,
    KeetaGroupRole,
    KeetaHoursOutcome,
    KeetaPhotoOutcome,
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
const PHOTO_OUTCOME_SET: Record<KeetaPhotoOutcome, true> = {
    UPLOADED: true,
    UNCHANGED: true,
    DISABLED: true,
    NO_SHOP: true,
    SHOP_NOT_FOUND: true,
    SHOP_REMOVED: true,
    NO_ACTIVE_TOKEN: true,
    KEETA_REJECTED: true,
    KEETA_UNREACHABLE: true,
};
const PHOTO_OUTCOMES = Object.keys(PHOTO_OUTCOME_SET);
const GROUP_ROLES: Record<KeetaGroupRole, true> = {
    EXTRAS_S: true,
    EXTRAS_M: true,
    EXTRAS_L: true,
    DRIZZLE: true,
    DOUGH: true,
    GARLIC: true,
    CHERRY: true,
    REMOVE: true,
    BETTER_TOGETHER: true,
    COMBO_PIZZA_S: true,
    COMBO_PIZZA_M: true,
    COMBO_PIZZA_L: true,
    COMBO_BRICK: true,
    COMBO_DRINK: true,
    COMBO_SAUCE: true,
    CUSTOM: true,
};

const EVERY_BACKEND_OUTCOME = [
    ...new Set([
        ...Object.keys(SYNC_OUTCOMES),
        ...Object.keys(HOURS_OUTCOMES),
        ...Object.keys(CONNECTION_FAILURES),
        ...PHOTO_OUTCOMES,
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

    it.each(Object.keys(GROUP_ROLES))("labels the choice group role %s in both languages", role => {
        expect(Object.keys(enKeetaAdmin.catalog.roles)).toContain(role);
        expect(Object.keys(arKeetaAdmin.catalog.roles)).toContain(role);
    });

    it.each([...KEETA_ALLERGENS])("labels the allergen %s in both languages", allergen => {
        expect(Object.keys(enKeetaAdmin.catalog.allergens)).toContain(allergen);
        expect(Object.keys(arKeetaAdmin.catalog.allergens)).toContain(allergen);
    });
});
