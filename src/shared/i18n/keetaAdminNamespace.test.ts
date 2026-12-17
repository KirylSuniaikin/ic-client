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
    KeetaGroupRole,
    KeetaHoursOutcome,
    KeetaOptionSourceKind,
    KeetaSyncOutcome,
} from "../../domains/management/keeta/types";

function keyTree(value: unknown, prefix = ""): string[] {
    if (typeof value !== "object" || value === null) return [prefix];
    return Object.entries(value).flatMap(([key, child]) => keyTree(child, prefix ? `${prefix}.${key}` : key));
}

// i18next picks a plural form by the language's own rules: English has two (one, other), Arabic six. So the
// parity below compares the keys with their plural suffix folded away, and the forms are pinned separately.
const PLURAL_SUFFIX = /_(zero|one|two|few|many|other)$/;
const EN_PLURAL_FORMS = ["one", "other"];
const AR_PLURAL_FORMS = ["few", "many", "one", "other", "two", "zero"];

function foldedKeyTree(value: unknown): string[] {
    return [...new Set(keyTree(value).map(key => key.replace(PLURAL_SUFFIX, "")))].sort();
}

/** Each plural key's forms, by the key without its suffix. */
function pluralForms(value: unknown): Record<string, string[]> {
    const forms: Record<string, string[]> = {};
    for (const key of keyTree(value)) {
        const match = PLURAL_SUFFIX.exec(key);
        if (match === null) continue;
        const base = key.slice(0, match.index);
        forms[base] = [...(forms[base] ?? []), match[1]].sort();
    }
    return forms;
}

/** A key named in code resolves when it is a plain string, or a plural whose `other` form is one. */
function resolves(language: string, key: string): boolean {
    return (
        typeof i18n.getResource(language, "keetaAdmin", key) === "string" ||
        typeof i18n.getResource(language, "keetaAdmin", `${key}_other`) === "string"
    );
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
        expect(foldedKeyTree(arKeetaAdmin)).toEqual(foldedKeyTree(enKeetaAdmin));
    });

    it("gives every plural key each form its language needs: English one/other, Arabic all six", () => {
        const enForms = pluralForms(enKeetaAdmin);
        const arForms = pluralForms(arKeetaAdmin);

        expect(Object.keys(arForms).sort()).toEqual(Object.keys(enForms).sort());
        for (const base of Object.keys(enForms)) {
            expect(enForms[base]).toEqual(EN_PLURAL_FORMS);
            expect(arForms[base]).toEqual(AR_PLURAL_FORMS);
        }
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
            ["common", "days", "disabledBanner", "events", "keetaAnswer", "keetaAnswerNoCode", "modifiers", "orderFees", "outcomes", "status", "storePill", "sync", "tabs", "title"].sort()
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

// The Aggregators section no longer reads keetaAdmin words itself: its review sheet went with the one Send to Keeta
// button. The sync count labels it used are left in place (like sync.review), so they stay held to SYNC_COUNT_KEYS.
const LANGUAGES = ["en", "ar"] as const;

describe("i18n keetaAdmin namespace: the sync counts", () => {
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
    "keeta/components/modifiers/GroupList.tsx",
    "keeta/components/modifiers/GroupSheet.tsx",
    "keeta/components/modifiers/OptionList.tsx",
    "keeta/components/modifiers/OptionSheet.tsx",
    "keeta/hooks/useKeetaGroups.ts",
    "keeta/hooks/useKeetaOptionForm.ts",
    "keeta/components/modifiers/GroupLinkPicker.tsx",
    "keeta/components/modifiers/ProductList.tsx",
    "keeta/components/modifiers/ProductLinksSheet.tsx",
    "keeta/hooks/useKeetaProductList.ts",
    "keeta/components/modifiers/RelatedProductField.tsx",
    "keeta/components/modifiers/NestedGroupsField.tsx",
    "keeta/hooks/useKeetaStatuses.ts",
    "keeta/utils/keetaStatusText.ts",
    "keeta/components/modifiers/KeetaStatusPill.tsx",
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
            expect(keys.filter(key => !resolves(language, key))).toEqual([]);
        }
    });
});

// The English the Modifiers tab's tests assert, word for word (the Arabic waits for the owner's sign-off, so it is
// held to the parity checks above and not pinned here).
const MODIFIERS_W1_ENGLISH = {
    tabs: { modifiers: "Modifiers" },
    modifiers: {
        hint: "Choice groups and their options, as Keeta shows them. Changes reach Keeta when you press Send to Keeta on the Menu tab; the Sell on Keeta switches reach Keeta at once.",
    },
};

// The English the Sell on Keeta switches' tests assert, word for word.
const MODIFIERS_STATUS_ENGLISH = {
    modifiers: {
        options: {
            requiredSoldOut: "No option of this required group is on sale, so the products offering it are sold out on Keeta.",
        },
        status: {
            onSale: "On sale",
            soldOut: "Sold out",
            soldOutNotAvailable: "Sold out (not available at the branch)",
            soldOutRequiredGroup: "Sold out (a required choice has nothing on sale)",
            notOnKeeta: "Not on Keeta",
            notAvailableNote: "Not available at {{branches}}. The POS availability switch controls it; this switch can only keep it sold out.",
            requiredGroupNote: "A required choice group has no option on sale, so Keeta cannot sell it.",
            switchLabel: "Sell {{name}} on Keeta",
            loadFailed: "Could not read the Keeta statuses: {{error}}",
            toast: {
                soldOut: "Sold out on Keeta",
                onSale: "On sale on Keeta",
                staysSoldOut: "Saved. It stays sold out on Keeta because it is not available at {{branches}}.",
                staysSoldOutRequiredGroup: "Saved. It stays sold out on Keeta because a required choice group has nothing on sale.",
                requiredGroup: "This is the last option on sale in a required group, so these products go sold out on Keeta: {{products}}.",
                savedNotPushed: "Saved. It reaches Keeta at the next Send to Keeta.",
                notChangedOn: "Not changed on {{shop}}: {{why}}.",
                shop: "shop {{id}}",
                why: {
                    refused: "Keeta refused it: {{reason}}",
                    refusedBare: "Keeta refused it",
                    unreachable: "Keeta could not be reached",
                    busy: "another menu update was running",
                    notConnected: "Keeta is not connected",
                },
                busy: "Keeta is busy with another menu update, so nothing was changed. Try again in a minute.",
                notConnected: "Keeta is not connected, so nothing was changed. Reconnect it under Aggregators → Keeta → Status.",
                refused: "Keeta refused the change, so nothing was changed: {{reason}}",
                refusedBare: "Keeta refused the change, so nothing was changed.",
                unreachable: "Keeta could not be reached, so nothing was changed. Try again.",
                requestFailed: "Could not change the Keeta status: {{error}}",
            },
        },
    },
};

// The English the group and option tests assert, word for word.
const MODIFIERS_W2_ENGLISH = {
    modifiers: {
        save: "Save",
        delete: "Delete",
        create: "Create",
        builtFromMenu: "Built from your menu",
        lockedReason: "Built from your menu — follows the menu editor.",
        validation: {
            required: "Required",
            tooLong: "At most {{max}} characters",
            notNumber: "Enter an amount such as 0.50",
            negative: "Cannot be negative",
            tooManyDecimals: "At most {{decimals}} decimals",
        },
        roles: { CUSTOM: "Custom", REMOVE: "Remove ingredients" },
        groups: {
            title: "Choice groups",
            hint: "The option lists a product can offer, such as extras or a sauce choice. Open a group to edit its options and limits.",
            loadFailed: "Could not load the choice groups: {{error}}",
            empty: "No choice group yet.",
            custom: "Your groups",
            seeded: "Built from your menu",
            required: "Required",
            optional: "Optional",
            optionTotal: "Options: {{total}}",
            usedBy: "Used by: {{total}}",
            limitsAny: "Choose any number",
            limitsExactly: "Choose exactly {{min}}",
        },
        group: {
            addTitle: "Add choice group",
            editTitle: "Edit choice group",
            loadFailed: "Could not load the choice group: {{error}}",
            created: "The group is saved. Add its options below.",
            nameStandard: "Empty keeps the standard wording for this group.",
            minInvalid: "Enter a whole number, 0 or more.",
            maxInvalid: "Enter a whole number, 1 or more, or leave it empty.",
            requiredHint: "A minimum of 1 or more makes the group required: the customer must choose. 0 makes it optional.",
            lockedDelete: "This group is built from your menu, so it cannot be deleted here. Its names and limits can be changed.",
            emptyRequired: "This group is required but has no options yet. Send to Keeta will stop until it has one.",
            deleteTitle: "Delete choice group?",
            deleteUsed:
                "Products using it: {{products}}. Options opening it: {{options}}. Deleting “{{name}}” removes it from all of them, and it leaves the Keeta menu at the next send.",
            deleteUnused: "Nothing uses “{{name}}”. It leaves the Keeta menu at the next send.",
            usageFailed: "Could not check what uses this group: {{error}}",
        },
        options: {
            saveFirst: "Save the group first, then add its options.",
            empty: "This group has no options yet.",
            noPrice: "No Keeta price",
            price: "BD {{price}}",
            reorderLocked: "The order of ingredient-removal options follows the menu editor.",
            sourceKinds: { EXTRA: "Extra", FREE: "Keeta-only option" },
        },
        option: {
            addTitle: "Add option",
            editTitle: "Edit option",
            madeFromFixed: "Made from: {{kind}}. This cannot be changed.",
            nameInherited: "Empty keeps the wording taken from the item the option is made from.",
            priceLocked: "Follows the menu editor's Keeta price.",
            priceHint: "Up to 2 decimals. Empty means no price yet, and Send to Keeta will stop until it has one.",
            deleteTitle: "Delete option?",
            deleteMessage: "Delete “{{name}}”? It leaves the Keeta menu at the next send.",
        },
    },
};

// The English the product-link tests assert, word for word.
const MODIFIERS_W3_ENGLISH = {
    modifiers: {
        products: {
            title: "Products",
            hint: "Pick a Keeta product to choose which groups it offers, and in which order.",
            loadFailed: "Could not load the Keeta products: {{error}}",
            empty: "No Keeta product yet.",
            uncategorised: "No category",
        },
        productLinks: {
            title: "Choice groups offered",
            loadFailed: "Could not load the product: {{error}}",
            hint: "Customers see the groups in this order. Drag to change it.",
        },
        groupLinks: {
            empty: "No choice group is linked.",
            add: "Add a choice group",
            unknown: "Group {{id}}",
            remove: "Remove {{name}}",
            option: "{{name}} ({{role}})",
        },
    },
};

// The English the related-product and nested-group tests assert, word for word.
const MODIFIERS_W5_ENGLISH = {
    modifiers: {
        options: {
            boundTo: "Bound to {{name}} ({{kind}})",
            opens_one: "Opens 1 group",
            opens_other: "Opens {{count}} groups",
        },
        option: {
            relatedTitle: "Related product",
            relatedHint: "Binds the option to a product of the menu, such as the pizza or the drink of a combo.",
            relatedProduct: "Product",
            relatedNone: "None",
            relatedUnknown: "Product {{id}}",
            relatedLoadFailed: "Could not load the products: {{error}}",
            relatedBlocked:
                "The option opens nested groups, and Keeta allows either nested groups or a related product, not both; remove the nested groups first",
            kindSpu: "Whole product",
            kindSku: "One size",
            kindHintSpu: "Bound as the whole product.",
            kindHintSku: "Bound as one size of the product. The product's own choice groups come with it.",
            nestedTitle: "Nested groups",
            nestedHint: "Groups the customer sees once this option is chosen. Keeta allows two layers of choices.",
            nestedBlocked:
                "The option is bound to a product, and Keeta allows either a related product or nested groups, not both; clear the product first",
            nestedHiddenByProduct: "Remove the product to add nested groups instead.",
            relationFailed: "The option was saved, but its related product or nested groups were not: {{error}}",
        },
    },
};

// The English the size-name tests assert, word for word.
const MODIFIERS_W6_ENGLISH = {
    modifiers: {
        productSpec: {
            title: "Keeta size name",
            spec: "Size name",
            specAr: "Size name (Arabic)",
            hint: "Leave blank to show the size word.",
            shownNone: "Keeta shows no size name for this product.",
            shownEn: "Keeta shows “{{en}}”.",
            shownBoth: "Keeta shows “{{en}}” / “{{ar}}”.",
            noCategory: "This product has no Keeta category, so its size name cannot be changed here.",
            linksFailed: "The size name was saved, but the groups were not: {{error}}",
        },
    },
};

describe("i18n keetaAdmin namespace: the Modifiers tab strings", () => {
    it("ships the English strings the Modifiers tab's tests assert word for word", () => {
        expect(enKeetaAdmin).toMatchObject(MODIFIERS_W1_ENGLISH);
        expect(enKeetaAdmin).toMatchObject(MODIFIERS_STATUS_ENGLISH);
        expect(enKeetaAdmin).toMatchObject(MODIFIERS_W2_ENGLISH);
        expect(enKeetaAdmin).toMatchObject(MODIFIERS_W3_ENGLISH);
        expect(enKeetaAdmin).toMatchObject(MODIFIERS_W5_ENGLISH);
        expect(enKeetaAdmin).toMatchObject(MODIFIERS_W6_ENGLISH);
    });

    it("keeps Keeta's codes out of every option sheet string in both languages", () => {
        for (const bundle of [enKeetaAdmin, arKeetaAdmin]) {
            const jargon = Object.entries(bundle.modifiers.option).filter(([, text]) => /SPU|SKU|RELATION_CONFLICT|NESTING_TOO_DEEP/.test(String(text)));

            expect(jargon).toEqual([]);
        }
    });

    it("counts an option's nested groups in the plural form of the count", () => {
        const opens = (lng: string, count: number): string => i18n.t("modifiers.options.opens", { ns: "keetaAdmin", lng, count });

        expect(opens("en", 1)).toBe("Opens 1 group");
        expect(opens("en", 2)).toBe("Opens 2 groups");
        expect(opens("ar", 1)).toBe("يفتح مجموعة واحدة");
        expect(opens("ar", 2)).toBe("يفتح مجموعتين");
        expect(opens("ar", 3)).toBe("يفتح 3 مجموعات");
        expect(opens("ar", 11)).toBe("يفتح 11 مجموعة");
    });

    it("uses the Arabic zero and other forms for 0 and 100 nested groups", () => {
        const opens = (count: number): string => i18n.t("modifiers.options.opens", { ns: "keetaAdmin", lng: "ar", count });

        expect(opens(0)).toBe("لا يفتح أي مجموعة");
        expect(opens(100)).toBe("يفتح 100 مجموعة");
    });

    it("has a role label for every Keeta group role in both languages", () => {
        const roles: Record<KeetaGroupRole, true> = {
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
        for (const bundle of [enKeetaAdmin, arKeetaAdmin]) {
            expect(Object.keys(bundle.modifiers.roles).sort()).toEqual(Object.keys(roles).sort());
        }
    });

    it("has a source label for every option source kind, and for a free option, in both languages", () => {
        const kinds: Record<KeetaOptionSourceKind | "FREE", true> = { FLAG: true, EXTRA: true, TOPPING: true, COMPONENT: true, MENU_ITEM: true, FREE: true };
        for (const bundle of [enKeetaAdmin, arKeetaAdmin]) {
            expect(Object.keys(bundle.modifiers.options.sourceKinds).sort()).toEqual(Object.keys(kinds).sort());
        }
    });
});
