// Pins the web-only `menuAdmin` namespace registration: both locale bundles and the `ns` list. A
// namespace missing from `ns` silently 404s every lookup at runtime. Web-only on purpose: the mobile
// parity test byte-compares only the customer namespaces, so none of these keys belong there.
import { describe, it, expect, afterEach } from "@jest/globals";
import { readFileSync } from "fs";
import { join } from "path";
import i18n, { enI18n, resources } from "./index";
import enMenuAdmin from "./locales/en/menuAdmin.json";
import arMenuAdmin from "./locales/ar/menuAdmin.json";
import { MEASURE_UNITS } from "../utils/unitFormat";
import {
    COST_SOURCES,
    COST_WARNING_CODES,
    costBasisKey,
    costSourceLabelKey,
    costWarningLabelKey,
    sizeLabelKey,
    unitLabelKey,
    unitNameKey,
} from "../../domains/management/menu-editor/utils/menuLabels";
import { KEETA_BLOCKING_CODES, KEETA_PHOTO_WARNING_CODES } from "../../domains/management/menu-editor/utils/aggregators";
import { BUILT_IN_TRAITS, MENU_CATEGORIES } from "../../domains/management/menu-editor/utils/menuRules";
import type { ItemSize } from "../../domains/management/menu-editor/types";

function keyTree(value: unknown, prefix = ""): string[] {
    if (typeof value !== "object" || value === null) return [prefix];
    return Object.entries(value).flatMap(([key, child]) => keyTree(child, prefix ? `${prefix}.${key}` : key));
}

function placeholders(text: unknown): string[] {
    return typeof text === "string" ? (text.match(/{{\w+}}/g) ?? []).sort() : [];
}

// The strings the namespace ships with. They are matched as a subset because later phases add keys to
// these files; editing or removing one of these strings still fails, which the key-tree and
// placeholder checks below cannot see (a typo in an Arabic label keeps both trees identical).
const SPECIFIED_ENGLISH = {
    sections: {
        items: "Items",
        extras: "Extras & drizzles",
        ingredients: "Ingredients",
    },
    screens: {
        aggregators: "Channels",
        menu: "Menu",
    },
    notices: {
        created: "{{name}} created",
        saved: "{{name}} saved",
        archived: "{{name}} archived",
        restored: "{{name}} restored",
        deleted: "{{name}} deleted",
    },
    common: {
        save: "Save",
        cancel: "Cancel",
        delete: "Delete",
        archive: "Archive",
        restore: "Restore",
        close: "Close",
        retry: "Retry",
        requestFailed: "Request failed",
        dragHandle: "Move {{name}}: drag, or use the arrow keys",
    },
};
const SPECIFIED_ARABIC = {
    sections: {
        items: "الأصناف",
        extras: "الإضافات ورشّات الصوص",
        ingredients: "المكوّنات",
    },
    screens: {
        aggregators: "القنوات",
        menu: "القائمة",
    },
    notices: {
        created: "تم إنشاء {{name}}",
        saved: "تم حفظ {{name}}",
        archived: "تمت أرشفة {{name}}",
        restored: "تمت استعادة {{name}}",
        deleted: "تم حذف {{name}}",
    },
    common: {
        save: "حفظ",
        cancel: "إلغاء",
        delete: "حذف",
        archive: "أرشفة",
        restore: "استعادة",
        close: "إغلاق",
        retry: "إعادة المحاولة",
        requestFailed: "فشل الطلب",
        dragHandle: "نقل {{name}}: اسحب، أو استخدم مفاتيح الأسهم",
    },
};

describe("i18n menuAdmin namespace registration", () => {
    it("registers the menuAdmin namespace in the English resource bundle", () => {
        expect(resources.en.menuAdmin).toEqual(enMenuAdmin);
    });

    it("registers the menuAdmin namespace in the Arabic resource bundle", () => {
        expect(resources.ar.menuAdmin).toEqual(arMenuAdmin);
    });

    it("includes menuAdmin in the list of namespaces i18next loads", () => {
        expect(i18n.options.ns).toContain("menuAdmin");
    });

    it("ships the English section titles and shared labels word for word", () => {
        expect(enMenuAdmin).toMatchObject(SPECIFIED_ENGLISH);
    });

    it("ships the Arabic section titles and shared labels word for word", () => {
        expect(arMenuAdmin).toMatchObject(SPECIFIED_ARABIC);
    });

    it("keeps identical key trees in English and Arabic", () => {
        expect(keyTree(arMenuAdmin).sort()).toEqual(keyTree(enMenuAdmin).sort());
    });

    it("leaves no empty string in either language", () => {
        expect(keyTree(enMenuAdmin).filter(key => i18n.getResource("en", "menuAdmin", key) === "")).toEqual([]);
        expect(keyTree(arMenuAdmin).filter(key => i18n.getResource("ar", "menuAdmin", key) === "")).toEqual([]);
    });

    it("keeps the same {{placeholders}} in every Arabic string as in its English twin", () => {
        const mismatched = keyTree(enMenuAdmin).filter(
            key => placeholders(i18n.getResource("en", "menuAdmin", key)).join() !== placeholders(i18n.getResource("ar", "menuAdmin", key)).join()
        );

        expect(mismatched).toEqual([]);
    });

    it("resolves a section title in English and in Arabic", () => {
        expect(i18n.t("sections.items", { ns: "menuAdmin", lng: "en" })).toBe("Items");
        expect(i18n.t("sections.items", { ns: "menuAdmin", lng: "ar" })).toBe("الأصناف");
    });

    it("interpolates the item name into the drag handle label", () => {
        expect(i18n.t("common.dragHandle", { ns: "menuAdmin", lng: "en", name: "Pepperoni" })).toBe("Move Pepperoni: drag, or use the arrow keys");
    });

    it("interpolates the item name into the Arabic drag handle label", () => {
        expect(i18n.t("common.dragHandle", { ns: "menuAdmin", lng: "ar", name: "Pepperoni" })).toBe("نقل Pepperoni: اسحب، أو استخدم مفاتيح الأسهم");
    });
});

const RECIPE_EDITOR_GROUPS = ["recipes", "itemRecipe", "preps", "prep"] as const;

describe("i18n menuAdmin namespace: the recipe editor strings", () => {
    it("titles the two new sections in both languages", () => {
        expect(enMenuAdmin.sections).toMatchObject({ recipes: "Recipes", preps: "Prep products" });
        expect(arMenuAdmin.sections).toMatchObject({ recipes: "الوصفات", preps: "المنتجات المحضّرة" });
    });

    it.each(RECIPE_EDITOR_GROUPS)("words every %s string in Arabic, not with a copy of the English", group => {
        const keys = keyTree(enMenuAdmin[group], group);

        expect(keys.length).toBeGreaterThan(0);
        expect(keys.filter(key => !/[\u0600-\u06FF]/.test(String(i18n.getResource("ar", "menuAdmin", key))))).toEqual([]);
    });
});

describe("i18n menuAdmin locale files", () => {
    // Later phases add keys by hand; one canonical layout keeps their diffs to the keys they touch.
    it.each(["en", "ar"])("stores the %s file as 2-space indented JSON that ends in one newline", language => {
        const raw = readFileSync(join(__dirname, "locales", language, "menuAdmin.json"), "utf8");
        const parsed: unknown = JSON.parse(raw);

        expect(raw).toBe(`${JSON.stringify(parsed, null, 2)}\n`);
    });
});

describe("i18n menuAdmin namespace through the English-pinned staff instance", () => {
    afterEach(async () => {
        await i18n.changeLanguage("en");
    });

    it("answers in English from the shared store while the app language is Arabic", async () => {
        await i18n.changeLanguage("ar");

        expect(i18n.t("sections.items", { ns: "menuAdmin" })).toBe("الأصناف");
        expect(enI18n.t("sections.items", { ns: "menuAdmin" })).toBe("Items");
    });
});

// The English the Phase B tests assert, word for word (the Arabic wording waits for the owner's sign-off, so it
// is held to parity above and not pinned here).
const PHASE_B_ENGLISH = {
    common: {
        add: "Add",
        edit: "Edit",
        none: "—",
        discard: "Discard",
        keepEditing: "Keep editing",
        showArchived: "Show archived",
        archived: "Archived",
    },
    validation: {
        required: "Required.",
        tooLong: "Use at most {{max}} characters.",
        notNumber: "Enter a number, such as 3.5.",
        negative: "Cannot be below 0.",
        tooManyDecimals: "Use at most {{decimals}} decimals.",
        notPositive: "Must be more than 0.",
        fixFields: "Fix the highlighted fields first.",
    },
    ingredients: {
        add: "Add ingredient",
        empty: "No ingredients yet.",
        loadFailed: "Could not load the ingredients: {{error}}",
        usedIn: "Recipe lines: {{total}}",
        noProduct: "No inventory product",
        unitCost: "{{cost}} BD per {{unit}}",
    },
    ingredient: {
        addTitle: "Add ingredient",
        editTitle: "Edit ingredient",
        renameWarning: "Kitchen tickets and past orders show this name, so they change too.",
        noLink: "No link",
        unitMismatch: "The product is measured in {{productUnit}}, this ingredient in {{unit}}: the cost will not compare.",
        manualCost: "Manual cost (BD {{basis}})",
        perUnitHint: "= {{cost}} BD per {{unit}}",
        batchNote: "Costed from its batch recipe: the product and the manual cost are not used while it has one.",
        deleteMessage: "Delete “{{name}}”? This cannot be undone.",
    },
    sizes: { S: "S", M: "M", L: "L", single: "One size" },
    units: { GRAMS: "g", ML: "ml", PIECES: "pcs" },
    unitNames: { GRAMS: "Grams", ML: "Millilitres", PIECES: "Pieces" },
    costBasis: { GRAMS: "per kg", ML: "per litre", PIECES: "per piece" },
    costSources: { BATCH: "Batch recipe", PRODUCT: "Inventory product", MANUAL: "Manual cost", MISSING: "No cost" },
    costWarnings: {
        COMPONENT_COST_MISSING: "No cost",
        PRODUCT_LINKED_WITHOUT_PRICE: "Product never bought",
        BATCH_YIELD_MISSING: "Batch yield missing",
        COST_CYCLE: "Batch recipe loops",
        UNIT_MISMATCH: "Unit mismatch",
        SUSPICIOUS_UNIT_COST: "Unit cost looks wrong",
    },
    categories: {
        all: "All",
        pizzas: "Pizzas",
        brickPizzas: "Brick Pizzas",
        baguettePizzas: "Baguette Pizzas",
        comboDeals: "Combo Deals",
        sides: "Sides",
        sauces: "Sauces",
        beverages: "Beverages",
        ramadan: "Ramadan",
    },
};

const LANGUAGES = ["en", "ar"] as const;
const SIZE_VALUES: ItemSize[] = ["S", "M", "L", null];

/** Every label key the enum helpers can answer, so a value added to an enum fails here until it has a label. */
function nonNull(keys: Array<string | null>): string[] {
    return keys.filter((key): key is string => key !== null);
}

// The built-in traits overlay is the only place a category label key lives; a custom category shows its own name.
const CATEGORY_LABEL_KEYS = ["categories.all", ...MENU_CATEGORIES.map(category => BUILT_IN_TRAITS[category].labelKey)];
const SIZE_LABEL_KEYS = SIZE_VALUES.map(sizeLabelKey);
const UNIT_LABEL_KEYS = nonNull(MEASURE_UNITS.flatMap(unit => [unitLabelKey(unit), unitNameKey(unit), costBasisKey(unit)]));
const COST_SOURCE_LABEL_KEYS = nonNull(COST_SOURCES.map(costSourceLabelKey));
const WARNING_LABEL_KEYS = nonNull(COST_WARNING_CODES.map(costWarningLabelKey));

function labelOf(language: string, key: string): unknown {
    return i18n.getResource(language, "menuAdmin", key);
}

describe("i18n menuAdmin namespace: the Phase B strings", () => {
    it("ships the English strings the editor's tests assert word for word", () => {
        expect(enMenuAdmin).toMatchObject(PHASE_B_ENGLISH);
    });

    it("interpolates a unit cost into the ingredient list line", () => {
        expect(i18n.t("ingredients.unitCost", { ns: "menuAdmin", lng: "en", cost: "0.002500", unit: "g" })).toBe("0.002500 BD per g");
        expect(i18n.t("ingredient.perUnitHint", { ns: "menuAdmin", lng: "en", cost: "0.004500", unit: "g" })).toBe("= 0.004500 BD per g");
    });

    it("interpolates the limits into the validation messages in both languages", () => {
        expect(i18n.t("validation.tooLong", { ns: "menuAdmin", lng: "en", max: 255 })).toBe("Use at most 255 characters.");
        expect(i18n.t("validation.tooManyDecimals", { ns: "menuAdmin", lng: "en", decimals: 3 })).toBe("Use at most 3 decimals.");
        expect(i18n.t("validation.tooLong", { ns: "menuAdmin", lng: "ar", max: 255 })).toContain("255");
        expect(i18n.t("validation.tooManyDecimals", { ns: "menuAdmin", lng: "ar", decimals: 3 })).toContain("3");
    });

    it("keeps the plural-free wording the key-tree parity needs: no i18next plural suffixes", () => {
        expect(keyTree(enMenuAdmin).filter(key => /_(one|two|few|many|other|zero|plural)$/.test(key))).toEqual([]);
    });
});

describe("i18n menuAdmin namespace: enum labels", () => {
    it.each(CATEGORY_LABEL_KEYS)("labels the category key %s in both languages", key => {
        for (const language of LANGUAGES) {
            expect(typeof labelOf(language, key)).toBe("string");
        }
    });

    it.each(SIZE_LABEL_KEYS)("labels the size key %s in both languages", key => {
        for (const language of LANGUAGES) {
            expect(typeof labelOf(language, key)).toBe("string");
        }
    });

    it.each(UNIT_LABEL_KEYS)("labels the unit key %s in both languages", key => {
        for (const language of LANGUAGES) {
            expect(typeof labelOf(language, key)).toBe("string");
        }
    });

    it.each(COST_SOURCE_LABEL_KEYS)("labels the cost source key %s in both languages", key => {
        for (const language of LANGUAGES) {
            expect(typeof labelOf(language, key)).toBe("string");
        }
    });

    it.each(WARNING_LABEL_KEYS)("labels the warning key %s in both languages", key => {
        for (const language of LANGUAGES) {
            expect(typeof labelOf(language, key)).toBe("string");
        }
    });

    it("labels exactly the categories, sizes, units, sources and warning codes the helpers know", () => {
        for (const bundle of [enMenuAdmin, arMenuAdmin]) {
            expect(Object.keys(bundle.categories).sort()).toEqual(CATEGORY_LABEL_KEYS.map(key => key.replace("categories.", "")).sort());
            expect(Object.keys(bundle.sizes).sort()).toEqual(SIZE_LABEL_KEYS.map(key => key.replace("sizes.", "")).sort());
            expect(Object.keys(bundle.units).sort()).toEqual([...MEASURE_UNITS].sort());
            expect(Object.keys(bundle.unitNames).sort()).toEqual([...MEASURE_UNITS].sort());
            expect(Object.keys(bundle.costBasis).sort()).toEqual([...MEASURE_UNITS].sort());
            expect(Object.keys(bundle.costSources).sort()).toEqual([...COST_SOURCES].sort());
            expect(Object.keys(bundle.costWarnings).sort()).toEqual([...COST_WARNING_CODES].sort());
        }
    });

    it("has no label for a value the web does not know, so the caller shows it raw", () => {
        expect(costSourceLabelKey("SPREADSHEET")).toBeNull();
        expect(costWarningLabelKey("SOMETHING_NEW")).toBeNull();
        expect(unitLabelKey("KG")).toBeNull();
    });
});

// The English the recipe grid and cost panel tests assert, as the spec words it (the Arabic is held to the parity
// checks above, like every other string).
const PHASE_E_ENGLISH = {
    recipe: {
        mayRemove: "Customer may remove",
        shown: "Shown to customer",
        mayRemoveLabel: "Customer may remove {{name}}",
        shownLabel: "Show {{name}} to customers",
        moreLabel: "Options for {{name}}",
        remove: "Remove ingredient",
        markRemovable: "can be removed",
        markHidden: "hidden",
        amountLabel: "{{name}}, {{size}}",
        add: "Add ingredient",
        create: "Create “{{name}}”…",
        flagsHidden: "Customers add these in one tap and never see removal options, so there are no switches here.",
        comboNote: "Combo deals have no recipe: their cost comes from the items the customer picks.",
        rowEmpty: "Enter an amount for at least one size, or remove the ingredient.",
    },
    cost: {
        line: "Cost, BD",
        incomplete: "Incomplete",
        showLines: "Lines ({{total}})",
        unitCost: "{{cost}} BD per {{unit}}",
        unitCostNoUnit: "{{cost}} BD",
        empty: "Add ingredients to see the cost.",
        sizeEmpty: "No ingredients in this size.",
        noRecipe: "No recipe, so no cost to show.",
        loadFailed: "Could not work out the cost: {{error}}",
        openIngredient: "Open ingredient",
    },
};

const MENU_EDITOR_ROOT = join(__dirname, "..", "..", "domains", "management", "menu-editor");
// The files of Phase E that ask the namespace for words. A key typed wrong in one of them shows its raw name on
// screen, and the tests that read the screen only look at the strings they assert.
const PHASE_E_WORDING_FILES = [
    "components/recipe/RecipeGrid.tsx",
    "components/recipe/CostPanel.tsx",
    "components/items/ItemEditor.tsx",
    "hooks/useCostPreview.ts",
    "hooks/useItemForm.ts",
    "components/MenuEditorScreen.tsx",
];

// Names its notice keys through a template literal, so the scan finds none today; it still guards a plain key added later.
const KEYLESS_WORDING_FILES = ["context/MenuNoticeContext.tsx"];

/** The keys a file names as plain strings in a `t("…")` call; keys built from a template literal are not found. */
function keysNamedIn(relativePath: string): string[] {
    const source = readFileSync(join(MENU_EDITOR_ROOT, relativePath), "utf8");
    return [...source.matchAll(/\bt\(\s*"([^"$`]+)"/g)].map(match => match[1]);
}

describe("i18n menuAdmin namespace: the notices", () => {
    const KINDS = ["created", "saved", "archived", "restored", "deleted"] as const;

    it("names the item in every notice, in both languages", () => {
        for (const language of LANGUAGES) {
            for (const kind of KINDS) {
                expect(i18n.t(`notices.${kind}`, { ns: "menuAdmin", lng: language, name: "Pepperoni" })).toContain("Pepperoni");
            }
        }
        expect(i18n.t("notices.saved", { ns: "menuAdmin", lng: "en", name: "Pepperoni" })).toBe("Pepperoni saved");
    });

    it("keeps the old inline item notices out of both bundles", () => {
        for (const bundle of [enMenuAdmin, arMenuAdmin]) {
            expect(bundle.item).not.toHaveProperty("saved");
            expect(bundle.item).not.toHaveProperty("created");
        }
    });
});

describe("i18n menuAdmin namespace: the Phase E strings", () => {
    it("ships the English strings the recipe grid and cost panel tests assert word for word", () => {
        expect(enMenuAdmin).toMatchObject(PHASE_E_ENGLISH);
    });

    it("interpolates the names, sizes and counts of the recipe and cost wording", () => {
        expect(i18n.t("recipe.create", { ns: "menuAdmin", lng: "en", name: "Truffle oil" })).toBe("Create “Truffle oil”…");
        expect(i18n.t("recipe.amountLabel", { ns: "menuAdmin", lng: "en", name: "Mozzarella", size: "S" })).toBe("Mozzarella, S");
        expect(i18n.t("recipe.mayRemoveLabel", { ns: "menuAdmin", lng: "en", name: "Pepperoni" })).toBe("Customer may remove Pepperoni");
        expect(i18n.t("cost.showLines", { ns: "menuAdmin", lng: "en", total: 3 })).toBe("Lines (3)");
        expect(i18n.t("cost.unitCost", { ns: "menuAdmin", lng: "en", cost: "0.002500", unit: "g" })).toBe("0.002500 BD per g");
    });

    it("interpolates the same values into the Arabic wording", () => {
        expect(i18n.t("recipe.create", { ns: "menuAdmin", lng: "ar", name: "Truffle oil" })).toContain("Truffle oil");
        expect(i18n.t("recipe.amountLabel", { ns: "menuAdmin", lng: "ar", name: "Mozzarella", size: "S" })).toMatch(/Mozzarella.*S/);
        expect(i18n.t("cost.showLines", { ns: "menuAdmin", lng: "ar", total: 3 })).toContain("3");
    });

    it("writes the unit cost of an ingredient without a unit with the currency word of the one with a unit, in each language", () => {
        expect(i18n.t("cost.unitCostNoUnit", { ns: "menuAdmin", lng: "en", cost: "0.200000" })).toBe("0.200000 BD");
        expect(i18n.t("cost.unitCostNoUnit", { ns: "menuAdmin", lng: "ar", cost: "0.200000" })).toBe("0.200000 د.ب");
        for (const language of LANGUAGES) {
            const currency = language === "en" ? "BD" : "د.ب";
            expect(i18n.t("cost.unitCost", { ns: "menuAdmin", lng: language, cost: "0.200000", unit: "g" })).toContain(currency);
            expect(i18n.t("cost.unitCostNoUnit", { ns: "menuAdmin", lng: language, cost: "0.200000" })).toContain(currency);
        }
    });

    it("names no interpolation value count in either language, which i18next would read as a plural (correction 11)", () => {
        for (const language of LANGUAGES) {
            const bundle = language === "en" ? enMenuAdmin : arMenuAdmin;
            expect(keyTree(bundle).filter(key => placeholders(labelOf(language, key)).includes("{{count}}"))).toEqual([]);
        }
    });

    it.each(PHASE_E_WORDING_FILES)("finds in both languages every key %s names", file => {
        const keys = keysNamedIn(file);

        // A file that names no key would pass the check below by finding nothing, so the scan itself is held to account.
        expect(keys.length).toBeGreaterThan(0);
        for (const language of LANGUAGES) {
            expect(keys.filter(key => typeof labelOf(language, key) !== "string")).toEqual([]);
        }
    });

    it.each(KEYLESS_WORDING_FILES)("finds in both languages every plain key %s names", file => {
        const keys = keysNamedIn(file);

        for (const language of LANGUAGES) {
            expect(keys.filter(key => typeof labelOf(language, key) !== "string")).toEqual([]);
        }
    });
});

// The English the Aggregators section's tests assert, word for word (the Arabic wording waits for the owner's
// sign-off, so it is held to the parity checks above and not pinned here).
const PHASE_P5_ENGLISH = {
    aggregators: {
        loadFailed: "Could not load the Keeta stores: {{error}}",
        empty: "No Keeta store is linked yet. Link one to a branch under Channels → Keeta → Shops.",
        shopId: "Shop {{id}}",
        noBranch: "Not linked to a branch",
        lastSync: "Last sync {{at}}",
        neverSynced: "No sync yet",
        upToDate: "Up to date",
        notUpToDate: "Changes not sent",
        send: "Send to Keeta",
        submitted: "Keeta task {{taskId}}.",
        caption: "Keeta's answer appears under Sync history.",
        checking: "Checking the menu…",
        sending: "Sending…",
        confirm: {
            title: "Send the menu to Keeta?",
            message:
                "The menu is checked first, and nothing is sent if something is wrong. If it passes, Keeta's menu for {{shop}} is replaced by ours as it is now: items, prices, options and photos.",
        },
        problems: {
            title: "Nothing was sent. Fix these first:",
            unnamed: "An entry",
            MISSING_PRICE: "{{name}} has no Keeta price.",
            other: "{{name}}: Keeta would refuse this.",
        },
        notes: {
            show: "Show notes ({{total}})",
            hide: "Hide notes",
        },
    },
};

// Whole-menu findings are about no one product, so their sentence names none.
const WHOLE_MENU_CODES = ["EMPTY_MENU", "TOO_MANY_CATEGORIES", "TOO_MANY_SPUS", "TOO_MANY_SPECIALTY", "TOO_MANY_GROUPS", "TOO_MANY_OPTIONS"];

// The files of the Aggregators section that ask this namespace for words. Keeta's own words are read there through
// `tKeeta`, which this scan does not match, and are checked in keetaAdminNamespace.test.ts.
const PHASE_P5_WORDING_FILES = [
    "components/aggregators/AggregatorsSection.tsx",
    "components/aggregators/AggregatorStoreRow.tsx",
    "components/aggregators/KeetaSendResult.tsx",
    "hooks/useAggregators.ts",
    "components/aggregators/KeetaLiveMenuSheet.tsx",
    "hooks/useKeetaLiveMenu.ts",
];

// The English the Fetch Keeta menu sheet's tests assert, word for word (the Arabic waits for the owner's sign-off).
const PHASE_FETCH_ENGLISH = {
    aggregators: {
        fetch: "Fetch Keeta menu",
        live: {
            title: "Keeta's menu: {{shop}}",
            fetchedAt: "Read from Keeta at {{at}}",
            followNote: "An item saved in the last few minutes may not be compared yet.",
            loadFailed: "Could not read Keeta's menu: {{error}}",
            counts: {
                keetaCategories: "Categories on Keeta",
                keetaProducts: "Products on Keeta",
                keetaProductsSoldOut: "Sold out on Keeta",
                ourCategories: "Our categories",
                ourProducts: "Our products",
                ourProductsSoldOut: "Ours sold out",
            },
            same: "Keeta's menu matches ours.",
            groups: {
                onlyOnKeeta: "Only on Keeta: removed at the next send",
                onlyOurs: "Only ours: added at the next send",
                price: "Different price",
                name: "Different name",
                status: "Different status",
                categoriesOnlyOnKeeta: "Categories only on Keeta",
                categoriesOnlyOurs: "Categories only ours",
            },
            priceLine: "Keeta {{keeta}} · ours {{ours}}",
            nameLine: 'Keeta "{{keeta}}" · ours "{{ours}}"',
            statusLine: "Keeta {{keeta}} · ours {{ours}}",
            onSale: "On sale",
            soldOut: "Sold out",
            missing: "none",
            liveMenu: "Keeta's live menu",
            noCategory: "No category",
        },
    },
};

// The English the Categories section's tests assert, word for word (the Arabic wording waits for the owner's
// sign-off, so it is held to the parity checks above and not pinned here). Nothing is added under the top-level
// `categories`, which holds the category labels only: "labels exactly the categories" above proves it.
const CATEGORIES_W1_ENGLISH = {
    sections: { categories: "Categories" },
    categoryList: {
        add: "Add category",
        loadFailed: "Could not load the categories: {{error}}",
        builtIn: "Built-in",
        builtInHint: "Built-in categories can be moved but not renamed or deleted.",
        items: "Items: {{items}}",
    },
    category: {
        addTitle: "Add category",
        editTitle: "Edit category",
        name: "Name",
        nameAr: "Name (Arabic)",
        sizes: "Sizes",
        sizesSml: "S, M, L",
        removable: "Customers may remove ingredients",
        removableOn: "Ingredients removable",
        removableOff: "No ingredient removal",
        fixedHint: "Sizes and ingredient removal cannot be changed after the category is created.",
        renameWarning: "Its items move with it, and Keeta shows the new name after the next send.",
        create: "Create",
        deleteTitle: "Delete category?",
        deleteMessage: "Delete “{{name}}”? It leaves the menu, and Keeta drops it at the next send. Its name cannot be used again.",
    },
};

// The files of the Categories section that ask this namespace for words.
const CATEGORIES_W1_WORDING_FILES = [
    "components/categories/CategoriesSection.tsx",
    "components/categories/CategorySheet.tsx",
    "components/MenuEditorSections.tsx",
    "hooks/useMenuCategories.ts",
    "hooks/useCategoryForm.ts",
];

describe("i18n menuAdmin namespace: the Categories strings", () => {
    it("ships the English strings the Categories section's tests assert word for word", () => {
        expect(enMenuAdmin).toMatchObject(CATEGORIES_W1_ENGLISH);
    });

    it("interpolates the item count, the error and the name in both languages", () => {
        expect(i18n.t("categoryList.items", { ns: "menuAdmin", lng: "en", items: 2 })).toBe("Items: 2");
        expect(i18n.t("categoryList.loadFailed", { ns: "menuAdmin", lng: "en", error: "Request failed (HTTP 500)" })).toBe(
            "Could not load the categories: Request failed (HTTP 500)"
        );
        expect(i18n.t("category.deleteMessage", { ns: "menuAdmin", lng: "en", name: "Wraps" })).toBe(
            "Delete “Wraps”? It leaves the menu, and Keeta drops it at the next send. Its name cannot be used again."
        );
        expect(i18n.t("categoryList.items", { ns: "menuAdmin", lng: "ar", items: 2 })).toContain("2");
        expect(i18n.t("category.deleteMessage", { ns: "menuAdmin", lng: "ar", name: "Wraps" })).toContain("Wraps");
    });

    it.each(CATEGORIES_W1_WORDING_FILES)("finds in both languages every key %s names", file => {
        const keys = keysNamedIn(file);

        // A file that names no key would pass the check below by finding nothing, so the scan itself is held to account.
        expect(keys.length).toBeGreaterThan(0);
        for (const language of LANGUAGES) {
            expect(keys.filter(key => typeof labelOf(language, key) !== "string")).toEqual([]);
        }
    });
});

// The English the item editor's tests assert for a custom category, word for word (the Arabic waits for the
// owner's sign-off).
const CATEGORIES_W2_ENGLISH = {
    recipe: {
        flagsHiddenCustom: "Customers cannot remove ingredients from items in this category, so there are no switches here.",
    },
};

// The files of the item editor that name a key for the first time in W2.
const CATEGORIES_W2_WORDING_FILES = ["components/items/ItemsSection.tsx", "components/recipe/RecipeGrid.tsx"];

describe("i18n menuAdmin namespace: the item editor's category strings", () => {
    it("ships the English strings the item editor's tests assert word for word", () => {
        expect(enMenuAdmin).toMatchObject(CATEGORIES_W2_ENGLISH);
    });

    it("keeps the built-in wording for the built-in categories beside the custom one", () => {
        expect(enMenuAdmin.recipe.flagsHidden).toBe(PHASE_E_ENGLISH.recipe.flagsHidden);
        expect(typeof arMenuAdmin.recipe.flagsHiddenCustom).toBe("string");
    });

    it.each(CATEGORIES_W2_WORDING_FILES)("finds in both languages every key %s names", file => {
        const keys = keysNamedIn(file);

        expect(keys).toEqual(expect.arrayContaining(file.endsWith("ItemsSection.tsx") ? ["categoryList.loadFailed"] : ["recipe.flagsHiddenCustom"]));
        for (const language of LANGUAGES) {
            expect(keys.filter(key => typeof labelOf(language, key) !== "string")).toEqual([]);
        }
    });
});

describe("i18n menuAdmin namespace: the Fetch Keeta menu strings", () => {
    it("ships the English strings the live menu sheet's tests assert word for word", () => {
        expect(enMenuAdmin).toMatchObject(PHASE_FETCH_ENGLISH);
    });
});

describe("i18n menuAdmin namespace: the Aggregators strings", () => {
    it("ships the English strings the Aggregators section's tests assert word for word", () => {
        expect(enMenuAdmin).toMatchObject(PHASE_P5_ENGLISH);
    });

    it("interpolates the store, the time, the task and the error into the English wording", () => {
        expect(i18n.t("aggregators.shopId", { ns: "menuAdmin", lng: "en", id: 101 })).toBe("Shop 101");
        expect(i18n.t("aggregators.lastSync", { ns: "menuAdmin", lng: "en", at: "2026-10-22 20:00" })).toBe("Last sync 2026-10-22 20:00");
        expect(i18n.t("aggregators.submitted", { ns: "menuAdmin", lng: "en", taskId: 777 })).toBe("Keeta task 777.");
        expect(i18n.t("aggregators.loadFailed", { ns: "menuAdmin", lng: "en", error: "Request failed (HTTP 500)" })).toBe(
            "Could not load the Keeta stores: Request failed (HTTP 500)"
        );
        expect(i18n.t("aggregators.confirm.message", { ns: "menuAdmin", lng: "en", shop: "IC Pizza Al Hidd" })).toBe(
            "The menu is checked first, and nothing is sent if something is wrong. If it passes, Keeta's menu for IC Pizza Al Hidd is replaced by ours as it is now: items, prices, options and photos."
        );
        expect(i18n.t("aggregators.problems.MISSING_PRICE", { ns: "menuAdmin", lng: "en", name: "Pepperoni" })).toBe("Pepperoni has no Keeta price.");
        expect(i18n.t("aggregators.notes.show", { ns: "menuAdmin", lng: "en", total: 2 })).toBe("Show notes (2)");
    });

    it.each([...KEETA_BLOCKING_CODES, "other"])("words the Send problem %s in both languages, naming the product unless it is about the whole menu", code => {
        for (const language of LANGUAGES) {
            const sentence = i18n.t(`aggregators.problems.${code}`, { ns: "menuAdmin", lng: language, name: "Pepperoni" });

            expect(typeof labelOf(language, `aggregators.problems.${code}`)).toBe("string");
            if (WHOLE_MENU_CODES.includes(code)) {
                expect(sentence).not.toContain("Pepperoni");
            } else {
                expect(sentence).toContain("Pepperoni");
            }
            // The owner reads sentences, never Keeta's code.
            expect(sentence).not.toContain(code);
        }
    });

    it("has the problems title and the unnamed fallback in both languages", () => {
        for (const language of LANGUAGES) {
            expect(typeof labelOf(language, "aggregators.problems.title")).toBe("string");
            expect(typeof labelOf(language, "aggregators.problems.unnamed")).toBe("string");
        }
    });

    it("words exactly the blocking codes, plus the title, the fallback and other, in both languages", () => {
        const expected = [...KEETA_BLOCKING_CODES, "other", "title", "unnamed"].sort();

        expect(Object.keys(enMenuAdmin.aggregators.problems).sort()).toEqual(expected);
        expect(Object.keys(arMenuAdmin.aggregators.problems).sort()).toEqual(expected);
    });

    it("no longer ships the removed Check and review wording", () => {
        expect(enMenuAdmin.aggregators).not.toHaveProperty("check");
        expect(enMenuAdmin.aggregators).not.toHaveProperty("review");
        expect(arMenuAdmin.aggregators).not.toHaveProperty("check");
        expect(arMenuAdmin.aggregators).not.toHaveProperty("review");
    });

    it("interpolates the same values into the Arabic wording", () => {
        expect(i18n.t("aggregators.shopId", { ns: "menuAdmin", lng: "ar", id: 101 })).toContain("101");
        expect(i18n.t("aggregators.lastSync", { ns: "menuAdmin", lng: "ar", at: "2026-10-22 20:00" })).toContain("2026-10-22 20:00");
        expect(i18n.t("aggregators.submitted", { ns: "menuAdmin", lng: "ar", taskId: 777 })).toContain("777");
        expect(i18n.t("aggregators.loadFailed", { ns: "menuAdmin", lng: "ar", error: "Request failed (HTTP 500)" })).toContain("Request failed (HTTP 500)");
        expect(i18n.t("aggregators.confirm.message", { ns: "menuAdmin", lng: "ar", shop: "IC Pizza Al Hidd" })).toContain("IC Pizza Al Hidd");
        expect(i18n.t("aggregators.notes.show", { ns: "menuAdmin", lng: "ar", total: 2 })).toContain("2");
    });

    it.each(PHASE_P5_WORDING_FILES)("finds in both languages every key %s names", file => {
        const keys = keysNamedIn(file);

        // A file that names no key would pass the check below by finding nothing, so the scan itself is held to account.
        expect(keys.length).toBeGreaterThan(0);
        for (const language of LANGUAGES) {
            expect(keys.filter(key => typeof labelOf(language, key) !== "string")).toEqual([]);
        }
    });
});

// The English the Keeta selling time card and sheet's tests assert, word for word (the Arabic waits for the owner's
// sign-off). The day names come from keetaAdmin `days.*` through `tKeeta`, which the scan below does not match.
const KEETA_TIME_W4_ENGLISH = {
    item: {
        keetaTime: {
            title: "Keeta selling time",
            hint: "When Keeta sells this item. Every size gets the same time; it reaches Keeta at the next Send.",
            loadFailed: "Could not read the Keeta selling time: {{error}}",
            noProduct:
                "This item has no Keeta product yet, so its Keeta selling time cannot be set. The product is made from the saved item: right after a save while Keeta is switched on, or at the next Check.",
            allDay: "Same as working hours",
            weekly: "Weekly hours",
            summaryCustom: "Custom hours: {{days}} days",
            summaryCustomOne: "Custom hours: 1 day",
            summaryRanges: "Custom dates",
            editAria: "Edit Keeta selling time",
            notSold: "Not sold",
            dateRanges: "Sold only in date ranges, set outside this screen:",
            range: "{{start}} to {{end}}",
            openEnded: "From {{start}}",
            rangesReplace: "Choose Same as working hours or Weekly hours to replace them.",
            mixed: "The sizes have different selling times; this shows the first size's. Saving sets every size to the same time.",
            weeklyHint: "A day with no period is not sold. A period cannot pass midnight: split it in two. An end of 24:00 is sent as 23:59.",
            to: "to",
            startLabel: "{{day}}, start",
            endLabel: "{{day}}, end",
            addPeriod: "Add period",
            removePeriod: "Remove this period",
            noticeName: "Keeta selling time of {{name}}",
            errors: {
                INVALID_TIME: "{{day}}: “{{value}}” is not a time. Use HH:mm, for example 09:00.",
                END_NOT_AFTER_START: "{{day}}: the end must be later than the start. Split a window that passes midnight in two.",
            },
        },
    },
};

// The files of the Keeta selling time card that ask this namespace for words.
const KEETA_TIME_W4_WORDING_FILES = [
    "components/items/ItemKeetaTimeCard.tsx",
    "components/items/KeetaSellingTimeSheet.tsx",
    "hooks/useKeetaSellingTimeForm.ts",
];

describe("i18n menuAdmin namespace: the Keeta selling time strings", () => {
    it("ships the English strings the selling time tests assert word for word", () => {
        expect(enMenuAdmin).toMatchObject(KEETA_TIME_W4_ENGLISH);
    });

    it("words each conversion problem the client checks, in both languages", () => {
        for (const language of LANGUAGES) {
            for (const problem of ["INVALID_TIME", "END_NOT_AFTER_START"]) {
                expect(typeof labelOf(language, `item.keetaTime.errors.${problem}`)).toBe("string");
            }
        }
        expect(i18n.t("item.keetaTime.errors.INVALID_TIME", { ns: "menuAdmin", lng: "en", day: "Monday", value: "noon" })).toBe(
            "Monday: “noon” is not a time. Use HH:mm, for example 09:00."
        );
        expect(i18n.t("item.keetaTime.errors.INVALID_TIME", { ns: "menuAdmin", lng: "ar", day: "Monday", value: "noon" })).toMatch(/Monday.*noon/);
    });

    it("interpolates the item's name into the notice name in both languages", () => {
        expect(i18n.t("item.keetaTime.noticeName", { ns: "menuAdmin", lng: "en", name: "Pepperoni" })).toBe("Keeta selling time of Pepperoni");
        expect(i18n.t("item.keetaTime.noticeName", { ns: "menuAdmin", lng: "ar", name: "Pepperoni" })).toContain("Pepperoni");
    });

    it.each(KEETA_TIME_W4_WORDING_FILES)("finds in both languages every key %s names", file => {
        const keys = keysNamedIn(file);

        // A file that names no key would pass the check below by finding nothing, so the scan itself is held to account.
        expect(keys.length).toBeGreaterThan(0);
        for (const language of LANGUAGES) {
            expect(keys.filter(key => typeof labelOf(language, key) !== "string")).toEqual([]);
        }
    });
});

const PHOTO_W1_ENGLISH = {
    photo: {
        remove: "Delete photo",
        hint: "JPEG, PNG or WebP, up to 2 MB. Keeta wants at least 600 × 450. Keeta shows photos in 4:3; we'll add white edges.",
        deleteConfirm: {
            title: "Delete photo?",
            message: "The photo is removed when you save. You can upload a new one any time.",
            messageBuiltIn:
                "The photo is removed when you save. The website may keep showing the built-in photo matched by name, but Keeta gets no photo.",
            confirm: "Delete photo",
        },
    },
};

describe("the photo field strings", () => {
    it("ships the English strings the photo field's tests assert word for word", () => {
        expect(enMenuAdmin).toMatchObject(PHOTO_W1_ENGLISH);
    });

    it("finds in both languages every key the photo field names", () => {
        const keys = keysNamedIn("components/MenuPhotoField.tsx");

        expect(keys.length).toBeGreaterThan(0);
        for (const language of LANGUAGES) {
            expect(keys.filter(key => typeof labelOf(language, key) !== "string")).toEqual([]);
        }
    });
});

const PHOTO_W2_ENGLISH = {
    aggregators: {
        photoNotes: {
            PHOTO_UNSUPPORTED_FORMAT: "Its photo is not a JPEG, PNG or WebP, so the photo on Keeta was not changed.",
            PHOTO_NOT_AN_IMAGE: "Its photo link returned a web page, not an image, so the photo on Keeta was not changed.",
            PHOTO_NOT_FOUND: "Its photo was not found in our menu photos, so the photo on Keeta was not changed.",
        },
        photoResults: {
            outcome: { UPLOADED: "Uploaded", UNCHANGED: "Unchanged", FAILED: "Failed" },
            reasons: {
                UPLOADED: "The new photo is on Keeta.",
                UNCHANGED: "The photo on Keeta is already up to date.",
                PHOTO_NONE: "No photo is set on the menu item.",
                PHOTO_NOT_A_LINK: "The menu item's photo is not a web address, so it cannot be sent.",
                PHOTO_REMOVED: "The photo was removed on purpose, so Keeta is sent no photo.",
                PHOTO_UPLOADED_BY_HAND: "The photo uploaded by hand in the Keeta catalog is kept.",
                PHOTO_CHANGED_DURING_SEND: "The product changed while sending; the next Send prepares its photo.",
            },
        },
    },
};

describe("the Send photo result strings", () => {
    it("ships the English strings the Send notes' tests assert word for word", () => {
        expect(enMenuAdmin).toMatchObject(PHOTO_W2_ENGLISH);
    });

    it.each(KEETA_PHOTO_WARNING_CODES)("words the photo warning code %s under photoNotes in both languages", code => {
        for (const language of LANGUAGES) {
            expect(typeof labelOf(language, `aggregators.photoNotes.${code}`)).toBe("string");
        }
    });
});

// The English the Groups panel's tests assert, word for word (the Arabic waits for the owner's sign-off).
const MODIFIER_GROUPS_W2_ENGLISH = {
    modifiers: { tabs: { modifierGroups: "Groups" } },
    modifierGroups: {
        search: "Search group or item",
        reorder: "Reorder",
        done: "Done",
        empty: "No groups yet.",
        loadFailed: "Could not load the groups: {{error}}",
        rule: {
            optional: "Optional",
            optionalUpTo: "Optional, up to {{max}}",
            requiredChoose: "Must pick {{min}}",
            requiredAtLeast: "Must pick {{min}} or more",
            requiredRange: "Must pick {{min}} to {{max}}",
            perOption: "up to {{n}} of each",
        },
        appliesTo: {
            none: "Not attached to anything",
            oneItem: "1 item",
            items: "{{n}} items",
            more: "{{n}} more",
        },
        chip: { keetaOnly: "Keeta only", off: "Off" },
    },
};

const MODIFIER_GROUPS_W2_WORDING_FILES = [
    "components/modifier-groups/ModifierGroupsPanel.tsx",
    "components/modifier-groups/ModifierGroupRow.tsx",
    "hooks/useModifierGroups.ts",
];

// Keys the text helper returns (never a plain t("…") call, so the file scan cannot see them).
const MODIFIER_GROUPS_W2_BUILT_KEYS = [
    "modifierGroups.rule.optional",
    "modifierGroups.rule.optionalUpTo",
    "modifierGroups.rule.requiredChoose",
    "modifierGroups.rule.requiredAtLeast",
    "modifierGroups.rule.requiredRange",
    "modifierGroups.rule.perOption",
    "modifierGroups.appliesTo.none",
    "modifierGroups.appliesTo.oneItem",
    "modifierGroups.appliesTo.items",
    "modifierGroups.appliesTo.more",
];

describe("i18n menuAdmin namespace: the Groups panel strings", () => {
    it("ships the English strings the Groups panel's tests assert word for word", () => {
        expect(enMenuAdmin).toMatchObject(MODIFIER_GROUPS_W2_ENGLISH);
    });

    it("interpolates the limits, the names and the error in both languages", () => {
        expect(i18n.t("modifierGroups.rule.requiredRange", { ns: "menuAdmin", lng: "en", min: 1, max: 3 })).toBe("Must pick 1 to 3");
        expect(i18n.t("modifierGroups.appliesTo.items", { ns: "menuAdmin", lng: "en", n: 2 })).toBe("2 items");
        expect(i18n.t("modifierGroups.loadFailed", { ns: "menuAdmin", lng: "en", error: "Request failed (HTTP 500)" })).toBe(
            "Could not load the groups: Request failed (HTTP 500)"
        );
        expect(i18n.t("modifierGroups.rule.requiredRange", { ns: "menuAdmin", lng: "ar", min: 1, max: 3 })).toMatch(/1.*3/);
        expect(i18n.t("modifierGroups.appliesTo.more", { ns: "menuAdmin", lng: "ar", n: 2 })).toContain("2");
        expect(i18n.t("modifierGroups.loadFailed", { ns: "menuAdmin", lng: "ar", error: "boom" })).toContain("boom");
    });

    it.each(MODIFIER_GROUPS_W2_BUILT_KEYS)("words the helper's key %s in both languages", key => {
        for (const language of LANGUAGES) {
            expect(typeof labelOf(language, key)).toBe("string");
        }
    });

    it.each(MODIFIER_GROUPS_W2_WORDING_FILES)("finds in both languages every key %s names", file => {
        const keys = keysNamedIn(file);

        expect(keys.length).toBeGreaterThan(0);
        for (const language of LANGUAGES) {
            expect(keys.filter(key => typeof labelOf(language, key) !== "string")).toEqual([]);
        }
    });
});

// The English the Group sheet's first half asserts, word for word (the Arabic waits for the owner's sign-off).
const MODIFIER_GROUPS_W3A_ENGLISH = {
    modifierGroups: { sheet: { translate: "Translate", translating: "Translating…" } },
};

const MODIFIER_GROUPS_W3A_WORDING_FILES = [
    "components/modifier-groups/TranslateButton.tsx",
    "hooks/useDryRunConfirm.ts",
    "hooks/useModifierTargets.ts",
];

describe("i18n menuAdmin namespace: the Group sheet strings, part 1", () => {
    it("ships the English strings the translate button's tests assert word for word", () => {
        expect(enMenuAdmin).toMatchObject(MODIFIER_GROUPS_W3A_ENGLISH);
    });

    it.each(MODIFIER_GROUPS_W3A_WORDING_FILES)("finds in both languages every key %s names", file => {
        const keys = keysNamedIn(file);

        expect(keys.length).toBeGreaterThan(0);
        for (const language of LANGUAGES) {
            expect(keys.filter(key => typeof labelOf(language, key) !== "string")).toEqual([]);
        }
    });
});

// The English the Group sheet asserts, word for word (the Arabic waits for the owner's sign-off).
const MODIFIER_GROUPS_W3B_ENGLISH = {
    modifierGroups: {
        sheet: {
            addTitle: "Add group",
            editTitle: "Edit group",
            rule: "Customer picks",
            ruleRequired: "Must pick",
            appliesTo: "Sold with",
            name: "Name",
            nameAr: "Name (Arabic)",
            loadFailed: "Could not load the group: {{error}}",
            noLimit: "No limit",
            pricingOne: "One price",
            pricingPerSize: "Price per size",
            addCategory: "Add category",
            addItem: "Add item",
            removeAttachment: "Remove {{name}}",
            noOptions: "No options yet.",
            defaultChip: "Default",
            archiveMessage: "Archive “{{name}}”? It stops applying where it is attached. You can restore it later.",
        },
        warn: { title: "Save these changes?", confirm: "Save anyway", back: "Go back" },
        validation: { sizeNeeded: "Keep at least one size." },
    },
};

const MODIFIER_GROUPS_W3B_WORDING_FILES = [
    "components/modifier-groups/ModifierGroupSheet.tsx",
    "components/modifier-groups/NameFields.tsx",
    "components/modifier-groups/NamePencil.tsx",
    "components/modifier-groups/DiscardSheet.tsx",
    "components/modifier-groups/GroupAppliesToField.tsx",
    "components/modifier-groups/GroupOptionList.tsx",
    "hooks/useModifierGroupForm.ts",
];

// Keys the sheet builds at run time (a template literal or a variable), which the file scan cannot see.
const MODIFIER_GROUPS_W3B_BUILT_KEYS = [
    "modifierGroups.locked.system",
    "modifierGroups.locked.legacy",
    "modifierGroups.locked.remove",
    "modifierGroups.validation.minNeeded",
    "modifierGroups.validation.maxBelowMin",
    "modifierGroups.validation.maxBelowOne",
    "modifierGroups.validation.perOptionBelowOne",
    "modifierGroups.validation.perOptionAboveMax",
    "modifierGroups.validation.sizeNeeded",
];

describe("i18n menuAdmin namespace: the Group sheet strings, part 2", () => {
    it("ships the English strings the Group sheet's tests assert word for word", () => {
        expect(enMenuAdmin).toMatchObject(MODIFIER_GROUPS_W3B_ENGLISH);
    });

    it("interpolates the group name and the error in both languages", () => {
        expect(i18n.t("modifierGroups.sheet.removeAttachment", { ns: "menuAdmin", lng: "en", name: "Drinks" })).toBe("Remove Drinks");
        expect(i18n.t("modifierGroups.sheet.removeAttachment", { ns: "menuAdmin", lng: "ar", name: "Drinks" })).toContain("Drinks");
        expect(i18n.t("modifierGroups.sheet.archiveMessage", { ns: "menuAdmin", lng: "ar", name: "Sauces" })).toContain("Sauces");
        expect(i18n.t("modifierGroups.sheet.loadFailed", { ns: "menuAdmin", lng: "ar", error: "boom" })).toContain("boom");
    });

    it.each(MODIFIER_GROUPS_W3B_BUILT_KEYS)("words the sheet's key %s in both languages", key => {
        for (const language of LANGUAGES) {
            expect(typeof labelOf(language, key)).toBe("string");
        }
    });

    it.each(MODIFIER_GROUPS_W3B_WORDING_FILES)("finds in both languages every key %s names", file => {
        const keys = keysNamedIn(file);

        expect(keys.length).toBeGreaterThan(0);
        for (const language of LANGUAGES) {
            expect(keys.filter(key => typeof labelOf(language, key) !== "string")).toEqual([]);
        }
    });
});

// The English the Option sheet asserts, word for word (the Arabic waits for the owner's sign-off).
const MODIFIER_GROUPS_W4A_ENGLISH = {
    modifierGroups: {
        option: {
            addTitle: "Add option",
            editTitle: "Edit option",
            bd: "BD",
            someBranches: "Some branches",
            isNew: "Show a NEW badge",
            isDefault: "Selected by default",
            priceSingle: "Price",
            archiveMessage: "Archive “{{name}}”? It is no longer offered in its group. You can restore it later.",
            validation: { sizeNeeded: "Offer at least one size.", defaultsAboveMax: "That would be more defaults than the group allows." },
        },
    },
};

const MODIFIER_GROUPS_W4A_WORDING_FILES = [
    "components/modifier-groups/ModifierOptionSheet.tsx",
    "components/modifier-groups/OptionPriceFields.tsx",
    "hooks/useModifierOptionForm.ts",
];

describe("i18n menuAdmin namespace: the Option sheet strings", () => {
    it("ships the English strings the Option sheet's tests assert word for word", () => {
        expect(enMenuAdmin).toMatchObject(MODIFIER_GROUPS_W4A_ENGLISH);
    });

    it("interpolates the option name and the size in both languages", () => {
        expect(i18n.t("modifierGroups.option.archiveMessage", { ns: "menuAdmin", lng: "ar", name: "Ranch" })).toContain("Ranch");
        expect(i18n.t("modifierGroups.option.restoreMessage", { ns: "menuAdmin", lng: "ar", name: "Ranch" })).toContain("Ranch");
        expect(i18n.t("modifierGroups.option.priceLabel", { ns: "menuAdmin", lng: "en", size: "M" })).toBe("Our price, M");
        expect(i18n.t("modifierGroups.option.keetaLabel", { ns: "menuAdmin", lng: "ar", size: "M" })).toContain("M");
        expect(i18n.t("modifierGroups.option.offeredLabel", { ns: "menuAdmin", lng: "ar", size: "M" })).toContain("M");
    });

    it.each(MODIFIER_GROUPS_W4A_WORDING_FILES)("finds in both languages every key %s names", file => {
        const keys = keysNamedIn(file);

        expect(keys.length).toBeGreaterThan(0);
        for (const language of LANGUAGES) {
            expect(keys.filter(key => typeof labelOf(language, key) !== "string")).toEqual([]);
        }
    });
});

// The English the item modifiers sheet asserts, word for word (the Arabic waits for the owner's sign-off).
const MODIFIER_GROUPS_W5A_ENGLISH = {
    modifierGroups: {
        itemSheet: {
            changed: "Changed",
            min: "At least",
            max: "At most",
            resetGroup: "Undo changes",
            resetAll: "Undo all changes",
            validation: {
                minAbove: "Enter a whole number, 0 or more.",
                maxBelowMin: "The most cannot be below the least.",
                maxBelowOne: "Enter a whole number, 1 or more.",
            },
        },
    },
};

const MODIFIER_GROUPS_W5A_WORDING_FILES = [
    "components/modifier-groups/ItemModifiersSheet.tsx",
    "components/modifier-groups/ItemGroupOverrideCard.tsx",
    "components/modifier-groups/ItemGroupRow.tsx",
    "components/modifier-groups/ChangedMark.tsx",
    "hooks/useItemModifiers.ts",
];

describe("i18n menuAdmin namespace: the item modifiers sheet strings", () => {
    it("ships the English strings the tests assert word for word", () => {
        expect(enMenuAdmin).toMatchObject(MODIFIER_GROUPS_W5A_ENGLISH);
    });

    it("interpolates the option name and the load error in both languages", () => {
        expect(i18n.t("modifierGroups.itemSheet.optionVisible", { ns: "menuAdmin", lng: "en", name: "Ranch" })).toBe("Offered for this item: Ranch");
        expect(i18n.t("modifierGroups.itemSheet.optionVisible", { ns: "menuAdmin", lng: "ar", name: "Ranch" })).toContain("Ranch");
        expect(i18n.t("modifierGroups.itemSheet.loadFailed", { ns: "menuAdmin", lng: "ar", error: "boom" })).toContain("boom");
    });

    it.each(MODIFIER_GROUPS_W5A_WORDING_FILES)("finds in both languages every key %s names", file => {
        const keys = keysNamedIn(file);

        expect(keys.length).toBeGreaterThan(0);
        for (const language of LANGUAGES) {
            expect(keys.filter(key => typeof labelOf(language, key) !== "string")).toEqual([]);
        }
    });
});

// The English the Option sheet's recipe and branch parts assert, word for word (the Arabic waits for the owner's sign-off).
const MODIFIER_GROUPS_W4B_ENGLISH = {
    modifierGroups: {
        option: {
            recipe: "Recipe",
            recipeAdd: "Add ingredient",
            branches: "Available at",
            branchesAll: "All branches",
            branchesOnCreate: "A new option starts on at every branch.",
            validation: {
                recipeDuplicate: "This ingredient is already in the recipe.",
                recipeAmount: "Enter an amount above 0, with up to {{decimals}} decimals.",
                recipeSizeNeeded: "Enter an amount for every size.",
            },
        },
    },
};

const MODIFIER_GROUPS_W4B_WORDING_FILES = [
    "components/modifier-groups/OptionRecipeField.tsx",
    "components/modifier-groups/OptionBranchSwitches.tsx",
    "components/modifier-groups/ModifierOptionSheet.tsx",
    "hooks/useModifierOptionForm.ts",
];

describe("i18n menuAdmin namespace: the Option sheet's recipe and branch strings", () => {
    it("ships the English strings the tests assert word for word", () => {
        expect(enMenuAdmin).toMatchObject(MODIFIER_GROUPS_W4B_ENGLISH);
    });

    it("interpolates the names, the size and the decimals in both languages", () => {
        expect(i18n.t("modifierGroups.option.recipeAmountLabel", { ns: "menuAdmin", lng: "en", name: "Cheese", size: "M" })).toBe("Cheese, amount for M");
        expect(i18n.t("modifierGroups.option.recipeAmountLabel", { ns: "menuAdmin", lng: "ar", name: "Cheese", size: "M" })).toContain("Cheese");
        expect(i18n.t("modifierGroups.option.recipeRemove", { ns: "menuAdmin", lng: "ar", name: "Cheese" })).toContain("Cheese");
        expect(i18n.t("modifierGroups.option.validation.recipeAmount", { ns: "menuAdmin", lng: "ar", decimals: 4 })).toContain("4");
        expect(i18n.t("modifierGroups.option.branchSaveFailed", { ns: "menuAdmin", lng: "ar", error: "boom" })).toContain("boom");
    });

    it.each(MODIFIER_GROUPS_W4B_WORDING_FILES)("finds in both languages every key %s names", file => {
        const keys = keysNamedIn(file);

        expect(keys.length).toBeGreaterThan(0);
        for (const language of LANGUAGES) {
            expect(keys.filter(key => typeof labelOf(language, key) !== "string")).toEqual([]);
        }
    });
});

// The English the Items picker and the item editor's entry assert, word for word (the Arabic waits for the owner's sign-off).
const MODIFIER_GROUPS_W5B_ENGLISH = {
    modifierGroups: {
        itemsPicker: {
            button: "Items",
            title: "Modifiers by item",
            search: "Search items",
            empty: "No items match.",
            groupCount: "Groups: {{n}}",
        },
    },
    item: {
        modifiers: {
            ourChannels: "Our channels",
            editGroups: "Edit modifier groups",
            saveFirst: "Save the item first, then its modifier groups can be edited.",
        },
    },
};

const MODIFIER_GROUPS_W5B_WORDING_FILES = [
    "components/modifier-groups/ItemsPicker.tsx",
    "components/modifier-groups/ModifierGroupsPanel.tsx",
    "components/items/ItemModifiersCard.tsx",
];

describe("i18n menuAdmin namespace: the Items picker and the item editor's entry strings", () => {
    it("ships the English strings the tests assert word for word", () => {
        expect(enMenuAdmin).toMatchObject(MODIFIER_GROUPS_W5B_ENGLISH);
    });

    it("interpolates the group count and the load error in both languages", () => {
        expect(i18n.t("modifierGroups.itemsPicker.groupCount", { ns: "menuAdmin", lng: "en", n: 5 })).toBe("Groups: 5");
        expect(i18n.t("modifierGroups.itemsPicker.groupCount", { ns: "menuAdmin", lng: "ar", n: 5 })).toContain("5");
        expect(i18n.t("modifierGroups.itemsPicker.loadFailed", { ns: "menuAdmin", lng: "ar", error: "boom" })).toContain("boom");
    });

    it.each(MODIFIER_GROUPS_W5B_WORDING_FILES)("finds in both languages every key %s names", file => {
        const keys = keysNamedIn(file);

        expect(keys.length).toBeGreaterThan(0);
        for (const language of LANGUAGES) {
            expect(keys.filter(key => typeof labelOf(language, key) !== "string")).toEqual([]);
        }
    });
});

// The English the per-branch Config Modifiers block asserts, word for word (the Arabic waits for the owner's sign-off).
const MODIFIER_AVAILABILITY_W7_ENGLISH = {
    modifierAvailability: {
        allBranches: "Applies to all branches",
        appliesToBranch: "Applies to {{branch}}",
        allBranchesSwitch: "All branches",
        confirmTitle: "Save these changes?",
        confirmSave: "Save anyway",
        confirmBack: "Go back",
        previewFailed: "Could not check the changes, nothing was saved: {{error}}",
    },
};

const MODIFIER_AVAILABILITY_W7_WORDING_FILES = [
    "../config/components/ModifiersAvailabilitySection.tsx",
    "../config/components/ConfigComponent.tsx",
    "../config/hooks/useModifierAvailability.ts",
    "../config/components/LegacyModifiersAvailabilitySection.tsx",
    "../config/hooks/useLegacyModifierAvailability.ts",
];

describe("i18n menuAdmin namespace: the per-branch Config Modifiers strings", () => {
    it("ships the English strings the tests assert word for word", () => {
        expect(enMenuAdmin).toMatchObject(MODIFIER_AVAILABILITY_W7_ENGLISH);
    });

    it("interpolates the branch and the error in both languages", () => {
        expect(i18n.t("modifierAvailability.appliesToBranch", { ns: "menuAdmin", lng: "en", branch: "Al Hidd" })).toBe("Applies to Al Hidd");
        expect(i18n.t("modifierAvailability.appliesToBranch", { ns: "menuAdmin", lng: "ar", branch: "Al Hidd" })).toContain("Al Hidd");
        expect(i18n.t("modifierAvailability.previewFailed", { ns: "menuAdmin", lng: "ar", error: "boom" })).toContain("boom");
    });

    it.each(MODIFIER_AVAILABILITY_W7_WORDING_FILES)("finds in both languages every key %s names", file => {
        const keys = keysNamedIn(file).filter(key => key.startsWith("modifierAvailability."));

        expect(keys.length).toBeGreaterThan(0);
        for (const language of LANGUAGES) {
            expect(keys.filter(key => typeof labelOf(language, key) !== "string")).toEqual([]);
        }
    });
});
