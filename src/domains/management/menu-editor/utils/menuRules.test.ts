import { describe, it, expect } from "@jest/globals";
import {
    CATEGORY_RULES,
    CREATABLE_CATEGORIES,
    MANUAL_COST_DECIMALS,
    MENU_CATEGORIES,
    NAME_MAX_LENGTH,
    OPTION_KEETA_DECIMALS,
    OUR_PRICE_DECIMALS,
    PIZZA_SIZES,
    RECIPE_AMOUNT_DECIMALS,
    blankToNull,
    cleanName,
    isMenuCategory,
    moneyError,
    nameError,
    parseDecimalText,
    parseMoney,
    ruleFor,
    sizeKey,
    sizesForNewItem,
    sortBySize,
} from "./menuRules";
import type { CategoryRule, MenuCategory } from "./menuRules";
import type { ItemSize } from "../types";

/** The contract's category table, written out a second time so a slip in the rules cannot also slip in the test. */
const CONTRACT_TABLE: Record<MenuCategory, CategoryRule> = {
    Pizzas: { labelKey: "categories.pizzas", sizes: "SML", creatable: true, hasRecipe: true, removableShown: true, keetaDecimals: 3 },
    "Brick Pizzas": { labelKey: "categories.brickPizzas", sizes: "ONE", creatable: true, hasRecipe: true, removableShown: true, keetaDecimals: 3 },
    "Baguette Pizzas": { labelKey: "categories.baguettePizzas", sizes: "ONE", creatable: true, hasRecipe: true, removableShown: true, keetaDecimals: 3 },
    "Combo Deals": { labelKey: "categories.comboDeals", sizes: "EXISTING", creatable: false, hasRecipe: false, removableShown: false, keetaDecimals: 3 },
    Sides: { labelKey: "categories.sides", sizes: "ONE", creatable: true, hasRecipe: true, removableShown: false, keetaDecimals: 3 },
    Sauces: { labelKey: "categories.sauces", sizes: "ONE", creatable: true, hasRecipe: true, removableShown: false, keetaDecimals: 2 },
    Beverages: { labelKey: "categories.beverages", sizes: "ONE", creatable: true, hasRecipe: true, removableShown: false, keetaDecimals: 3 },
    Ramadan: { labelKey: "categories.ramadan", sizes: "ONE", creatable: true, hasRecipe: true, removableShown: true, keetaDecimals: 3 },
};

describe("menuRules: the category table", () => {
    it("lists the eight categories in the contract's order", () => {
        expect([...MENU_CATEGORIES]).toEqual([
            "Pizzas",
            "Brick Pizzas",
            "Baguette Pizzas",
            "Combo Deals",
            "Sides",
            "Sauces",
            "Beverages",
            "Ramadan",
        ]);
    });

    it.each(MENU_CATEGORIES)("holds the contract's rules for %s", (category: MenuCategory) => {
        expect(CATEGORY_RULES[category]).toEqual(CONTRACT_TABLE[category]);
        expect(ruleFor(category)).toEqual(CONTRACT_TABLE[category]);
    });

    it("lets every category but Combo Deals be created, in the same order", () => {
        expect([...CREATABLE_CATEGORIES]).toEqual(MENU_CATEGORIES.filter(category => category !== "Combo Deals"));
    });

    it("recognises exactly the eight categories", () => {
        expect(MENU_CATEGORIES.every(category => isMenuCategory(category))).toBe(true);
        expect(isMenuCategory("pizzas")).toBe(false);
        expect(isMenuCategory("Desserts")).toBe(false);
        expect(isMenuCategory("")).toBe(false);
    });

    it("falls back to a cautious rule for a category the web does not know", () => {
        expect(ruleFor("Desserts")).toEqual({
            labelKey: null,
            sizes: "EXISTING",
            creatable: false,
            hasRecipe: true,
            removableShown: true,
            keetaDecimals: 2,
        });
    });
});

interface SizedRow {
    size: ItemSize;
    id: number;
}

describe("menuRules: sizes", () => {
    it("starts a new Pizzas item with S, M and L", () => {
        expect(sizesForNewItem("Pizzas")).toEqual(["S", "M", "L"]);
        expect([...PIZZA_SIZES]).toEqual(["S", "M", "L"]);
    });

    it.each(["Brick Pizzas", "Baguette Pizzas", "Sides", "Sauces", "Beverages", "Ramadan"] as const)(
        "starts a new %s item with the single null size",
        category => {
            expect(sizesForNewItem(category)).toEqual([null]);
        }
    );

    it("starts no sizes for a category whose sizes are whatever the stored item has", () => {
        expect(sizesForNewItem("Combo Deals")).toEqual([]);
    });

    it("hands out a fresh list each time", () => {
        const first = sizesForNewItem("Pizzas");
        first.pop();

        expect(sizesForNewItem("Pizzas")).toEqual(["S", "M", "L"]);
    });

    it.each([
        ["S", "S"],
        ["M", "M"],
        ["L", "L"],
        [null, "single"],
    ])("keys the size %s as %s", (size: ItemSize, key: string) => {
        expect(sizeKey(size)).toBe(key);
    });

    it("sorts S, M, L and then the null size", () => {
        const rows: SizedRow[] = [{ size: null, id: 1 }, { size: "L", id: 2 }, { size: "S", id: 3 }, { size: "M", id: 4 }];

        expect(sortBySize(rows).map(row => row.id)).toEqual([3, 4, 2, 1]);
    });

    it("leaves the rows it was given alone and keeps rows of one size in their order", () => {
        const rows: SizedRow[] = [{ size: "M", id: 1 }, { size: "S", id: 2 }, { size: "M", id: 3 }];

        const sorted = sortBySize(rows);

        expect(sorted.map(row => row.id)).toEqual([2, 1, 3]);
        expect(rows.map(row => row.id)).toEqual([1, 2, 3]);
    });
});

describe("menuRules: the limits the server holds", () => {
    it("names the decimals each figure may carry", () => {
        expect(OUR_PRICE_DECIMALS).toBe(2);
        expect(OPTION_KEETA_DECIMALS).toBe(2);
        expect(RECIPE_AMOUNT_DECIMALS).toBe(4);
        expect(MANUAL_COST_DECIMALS).toBe(3);
        expect(NAME_MAX_LENGTH).toBe(255);
    });
});

describe("menuRules: names", () => {
    it("trims a name and collapses its inner spaces", () => {
        expect(cleanName("  Truffle   Pizza ")).toBe("Truffle Pizza");
    });

    it("turns blank text into null and trims the rest", () => {
        expect(blankToNull("")).toBeNull();
        expect(blankToNull("   ")).toBeNull();
        expect(blankToNull("  Garlic butter ")).toBe("Garlic butter");
    });

    it("requires a name, whether empty or only spaces", () => {
        expect(nameError("")).toBe("required");
        expect(nameError("    ")).toBe("required");
    });

    it("accepts a name of 255 characters and refuses one of 256", () => {
        expect(nameError("a".repeat(255))).toBeNull();
        expect(nameError("a".repeat(256))).toBe("tooLong");
    });

    it("measures the name as it will be sent, cleaned", () => {
        // 255 letters with a doubled space inside is 256 characters typed and 255 sent.
        expect(nameError(`${"a".repeat(100)}  ${"b".repeat(154)}`)).toBeNull();
        expect(nameError(` ${"a".repeat(255)} `)).toBeNull();
    });
});

describe("menuRules: parseDecimalText", () => {
    it("reads an empty text, with or without spaces, as no figure", () => {
        expect(parseDecimalText("", 2)).toEqual({ kind: "empty" });
        expect(parseDecimalText("   ", 2)).toEqual({ kind: "empty" });
    });

    it.each([
        ["3.5", 3.5],
        ["3,5", 3.5],
        [" 3,5 ", 3.5],
        ["3", 3],
        ["0", 0],
        [".5", 0.5],
        ["3.", 3],
        ["3.50", 3.5],
        ["3.5000", 3.5],
        ["3.505", 3.505],
    ])("reads %j as %d when the limit allows three decimals", (text, value) => {
        expect(parseDecimalText(text, 3)).toEqual({ kind: "value", value });
    });

    it.each([
        ["12a", "notNumber"],
        ["a12", "notNumber"],
        ["1e3", "notNumber"],
        ["1,800.5", "notNumber"],
        ["1.2.3", "notNumber"],
        ["3 5", "notNumber"],
        ["+3", "notNumber"],
        ["0x10", "notNumber"],
        ["Infinity", "notNumber"],
        [".", "notNumber"],
        ["-", "notNumber"],
        ["3-5", "notNumber"],
        ["-1", "negative"],
        ["-0.5", "negative"],
    ])("refuses %j as %s", (text, problem) => {
        expect(parseDecimalText(text, 3)).toEqual({ kind: "invalid", problem });
    });

    it("counts decimals without the trailing zeros", () => {
        expect(parseDecimalText("3.50", 2)).toEqual({ kind: "value", value: 3.5 });
        expect(parseDecimalText("3.500000", 2)).toEqual({ kind: "value", value: 3.5 });
        expect(parseDecimalText("3.505", 2)).toEqual({ kind: "invalid", problem: "tooManyDecimals" });
        expect(parseDecimalText("3,505", 2)).toEqual({ kind: "invalid", problem: "tooManyDecimals" });
        expect(parseDecimalText("100", 0)).toEqual({ kind: "value", value: 100 });
        expect(parseDecimalText("100.5", 0)).toEqual({ kind: "invalid", problem: "tooManyDecimals" });
    });

    it("allows exactly the decimals of the limit", () => {
        expect(parseDecimalText("0.001", 3)).toEqual({ kind: "value", value: 0.001 });
        expect(parseDecimalText("0.0001", 3)).toEqual({ kind: "invalid", problem: "tooManyDecimals" });
        expect(parseDecimalText("0.0001", 4)).toEqual({ kind: "value", value: 0.0001 });
    });

    it("reads negative zero as zero", () => {
        const parsed = parseDecimalText("-0", 2);

        expect(parsed).toEqual({ kind: "value", value: 0 });
        expect(parsed.kind === "value" && Object.is(parsed.value, 0)).toBe(true);
    });
});

describe("menuRules: moneyError and parseMoney", () => {
    it("asks for a figure only when it is required", () => {
        expect(moneyError("", 2, true)).toBe("required");
        expect(moneyError("  ", 2, true)).toBe("required");
        expect(moneyError("", 2, false)).toBeNull();
    });

    it.each([
        ["3.5", 2, null],
        ["3,5", 2, null],
        ["3.50", 2, null],
        ["3.505", 2, "tooManyDecimals"],
        ["3.505", 3, null],
        ["1,800.5", 2, "notNumber"],
        ["12a", 2, "notNumber"],
        ["1e3", 2, "notNumber"],
        ["-1", 2, "negative"],
    ])("judges %j at %d decimals: %s", (text, decimals, expected) => {
        expect(moneyError(text, decimals, true)).toBe(expected);
        expect(moneyError(text, decimals, false)).toBe(expected);
    });

    it("parses a valid figure and reads an empty one as null", () => {
        expect(parseMoney("3,5")).toBe(3.5);
        expect(parseMoney(" 4.950 ")).toBe(4.95);
        expect(parseMoney("")).toBeNull();
        expect(parseMoney("   ")).toBeNull();
    });
});
