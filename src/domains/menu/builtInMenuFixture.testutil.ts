// Assumed: one-size items carry `size: ""`, as the existing menu fixtures do (DetroitComboPopup.test,
// useCart.test); the `categories` rows are the W1 BUILT_IN_CATEGORIES fixture in the snapshot's
// snake_case shape, so the Arabic names are the backend's seed values and not a second copy.
import { BUILT_IN_CATEGORIES } from "../management/menu-editor/menuEditorFixtures.testutil";
import type { BaseAppInfoResponse } from "../order/types";
import type { MenuItem } from "./types";

/**
 * A storefront snapshot that touches every built-in category: the baseline the W3.0 markup test
 * pins, so that drawing sections from the snapshot's `categories` can be proved to change nothing
 * for the 8 built-ins.
 *
 * Covers a Pizzas S/M/L group, both combos (the Pizza Combo with its S/M/L rows), one Brick, one
 * Baguette and one Ramadan item, Sides, Sauces and Beverages, best sellers in two categories
 * (Pizzas and Brick Pizzas), one sold-out item (a side) and an Arabic name on every item. The
 * sauce and drink names are ones the checkout cross-sells by name, so the Brick popup shows its
 * Better Together row.
 */
export interface BuiltInMenuFixtureOptions {
    /** The snapshot's `categories` field: the 8 contract rows in the default order, or absent. */
    withCategories: boolean;
    /** Whether the Ramadan item is on the menu. */
    withRamadan: boolean;
}

/** The public snapshot's category row (`categories[]` in `GET /api/get_base_app_info`). */
interface SnapshotCategoryRow {
    id: number;
    name: string;
    name_ar: string | null;
    built_in: boolean;
    sizes: "SML" | "ONE";
    removable_shown: boolean;
}

function item(overrides: Partial<MenuItem> & Pick<MenuItem, "id" | "name" | "category" | "price">): MenuItem {
    return {
        available: true,
        description: "",
        is_best_seller: false,
        photo: `${overrides.name.toLowerCase().replace(/\s+/g, "-")}.png`,
        size: "",
        ...overrides,
    };
}

function pepperoni(id: number, size: string, price: number): MenuItem {
    return item({
        id, name: "Pepperoni", name_ar: "بيبروني", category: "Pizzas", size, price, is_best_seller: true,
        description: "Tomato sauce, mozzarella, pepperoni", description_ar: "صلصة طماطم، موزاريلا، بيبروني",
        photo: "pepperoni.png",
        recipe_components: [
            { id: 1, name: "Pepperoni", deletable: false },
            { id: 2, name: "Oregano", deletable: true },
        ],
    });
}

function pizzaCombo(id: number, size: string, price: number): MenuItem {
    return item({
        id, name: "Pizza Combo", name_ar: "كومبو البيتزا", category: "Combo Deals", size, price,
        description: "Pizza, sauce and a drink", description_ar: "بيتزا وصوص ومشروب", photo: "pizza-combo.png",
    });
}

const RAMADAN_ITEM: MenuItem = item({
    id: 1, name: "Ramadan Feast", name_ar: "وليمة رمضان", category: "Ramadan", price: 9,
    description: "Two pizzas, wedges and drinks", description_ar: "بيتزاتان وبطاطس ومشروبات",
});

const BASE_MENU: MenuItem[] = [
    item({
        id: 10, name: "Pepperoni Baguette", name_ar: "باغيت بيبروني", category: "Baguette Pizzas", price: 2.8,
        description: "Baguette with pepperoni", description_ar: "باغيت مع بيبروني",
    }),
    item({
        id: 20, name: "BBQ Chicken Ranch Detroit Brick", name_ar: "بريك ديترويت دجاج باربكيو رانش",
        category: "Brick Pizzas", price: 4.5, is_best_seller: true,
        description: "BBQ chicken, ranch, red onion", description_ar: "دجاج باربكيو، رانش، بصل أحمر",
        recipe_components: [
            { id: 21, name: "BBQ Chicken", deletable: false },
            { id: 22, name: "Red Onion", deletable: true, label: "Red onion", label_ar: "بصل أحمر" },
        ],
    }),
    pizzaCombo(30, "S", 5),
    pizzaCombo(31, "M", 6),
    pizzaCombo(32, "L", 7),
    item({
        id: 33, name: "Detroit Combo", name_ar: "كومبو ديترويت", category: "Combo Deals", price: 6.5,
        description: "Brick, sauce and a drink", description_ar: "بريك وصوص ومشروب",
    }),
    pepperoni(40, "S", 3),
    pepperoni(41, "M", 4),
    pepperoni(42, "L", 5),
    item({ id: 50, name: "Potato Wedges", name_ar: "بطاطس ودجز", category: "Sides", price: 1.5 }),
    item({ id: 51, name: "Garlic Bread", name_ar: "خبز بالثوم", category: "Sides", price: 1.2, available: false }),
    item({ id: 60, name: "Ranch Sauce", name_ar: "صوص رانش", category: "Sauces", price: 0.3 }),
    item({ id: 61, name: "Hot Honey Sauce", name_ar: "صوص العسل الحار", category: "Sauces", price: 0.3 }),
    item({ id: 70, name: "Coca Cola Zero", name_ar: "كوكا كولا زيرو", category: "Beverages", price: 0.5 }),
    item({ id: 71, name: "Water", name_ar: "ماء", category: "Beverages", price: 0.2 }),
];

const SNAPSHOT_CATEGORIES: SnapshotCategoryRow[] = BUILT_IN_CATEGORIES.map(category => ({
    id: category.id,
    name: category.category,
    name_ar: category.nameAr,
    built_in: category.builtIn,
    sizes: category.sizes,
    removable_shown: category.removableShown,
}));

/** The Brick and Ramadan names the markup test opens popups by. */
export const BUILT_IN_FIXTURE_NAMES = {
    brick: "BBQ Chicken Ranch Detroit Brick",
    ramadan: RAMADAN_ITEM.name,
} as const;

/** A fresh response per call: the storefront grouping mutates item rows in admin mode. */
export function builtInMenuFixture({ withCategories, withRamadan }: BuiltInMenuFixtureOptions): BaseAppInfoResponse {
    const menu = (withRamadan ? [RAMADAN_ITEM, ...BASE_MENU] : BASE_MENU).map(row => ({ ...row }));
    // Spread rather than written inline: `categories` is not on BaseAppInfoResponse until W3.1,
    // and this fixture must stay byte-identical through that phase.
    const categoriesField = withCategories
        ? { categories: SNAPSHOT_CATEGORIES.map(row => ({ ...row })) }
        : {};
    return {
        menu,
        extraIngr: [],
        toppings: [],
        isSDoughAvailable: true,
        userInfo: null,
        ...categoriesField,
    };
}
