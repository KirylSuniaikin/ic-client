import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import type { MenuItem, Group, PublicMenuCategory } from "../../domains/menu/types";
import {
    groupItemsByName,
    groupAvailableItemsByName,
    pickDefaultItem,
    collectPreloadUrls,
    buildMenuSections,
    readSnapshotCategories,
    DEFAULT_CATEGORY_ORDER,
} from "./menuUtils";
import type { MenuSectionModel } from "./menuUtils";

// GroupWithMeta matches the internal MenuGroup shape returned at runtime,
// which is a superset of Group (cast in the source via `as Group[]`).
type GroupWithMeta = Group & {
    category: string;
    is_best_seller: boolean;
    isAvailable: boolean;
};

const makeItem = (
    id: number,
    name: string,
    category: string,
    available: boolean,
    is_best_seller = false
): MenuItem =>
    ({
        id,
        name,
        category,
        available,
        is_best_seller,
        photo: "",
        price: 10,
        size: "M",
        description: "",
    } satisfies MenuItem);

describe("groupItemsByName", () => {
    describe("empty / invalid input", () => {
        it("returns [] for an empty array", () => {
            expect(groupItemsByName([])).toEqual([]);
        });

        it("returns [] for null input", () => {
            // Null guard: tests the runtime fallback branch for non-array input.
            expect(groupItemsByName(null as unknown as MenuItem[])).toEqual([]);
        });

        it("returns [] for undefined input", () => {
            // Undefined guard: tests the runtime fallback branch for non-array input.
            expect(groupItemsByName(undefined as unknown as MenuItem[])).toEqual([]);
        });
    });

    describe("grouping logic", () => {
        it("groups items with the same name into one Group", () => {
            const items = [
                makeItem(1, "Margherita", "Pizzas", true),
                makeItem(2, "Margherita", "Pizzas", false),
            ];

            const result = groupItemsByName(items);

            expect(result).toHaveLength(1);
            expect(result[0].name).toBe("Margherita");
            expect(result[0].items).toHaveLength(2);
        });

        it("creates separate groups for items with different names", () => {
            const items = [
                makeItem(1, "Margherita", "Pizzas", true),
                makeItem(2, "Pepperoni", "Pizzas", true),
            ];

            const result = groupItemsByName(items);

            expect(result).toHaveLength(2);
        });

        it("marks group isAvailable=true when at least one item is available", () => {
            const items = [
                makeItem(1, "Margherita", "Pizzas", false),
                makeItem(2, "Margherita", "Pizzas", true),
            ];

            // Runtime objects carry isAvailable even though Group type doesn't expose it.
            const group = groupItemsByName(items)[0] as GroupWithMeta;

            expect(group.isAvailable).toBe(true);
        });

        it("marks group isAvailable=false when no items are available", () => {
            const items = [
                makeItem(1, "Margherita", "Pizzas", false),
                makeItem(2, "Margherita", "Pizzas", false),
            ];

            const group = groupItemsByName(items)[0] as GroupWithMeta;

            expect(group.isAvailable).toBe(false);
        });

        it("includes unavailable items (does not filter them out)", () => {
            const items = [makeItem(1, "Margherita", "Pizzas", false)];

            const result = groupItemsByName(items);

            expect(result).toHaveLength(1);
            expect(result[0].items).toHaveLength(1);
        });

        it("all items in a group belong to the same name key", () => {
            const items = [
                makeItem(1, "Pepperoni", "Pizzas", true),
                makeItem(2, "Margherita", "Pizzas", true),
                makeItem(3, "Pepperoni", "Pizzas", false),
            ];

            const result = groupItemsByName(items);
            const pepperoni = result.find(g => g.name === "Pepperoni");

            expect(pepperoni?.items).toHaveLength(2);
        });
    });
});

describe("groupAvailableItemsByName", () => {
    it("returns [] for an empty array", () => {
        expect(groupAvailableItemsByName([])).toEqual([]);
    });

    it("groups items with the same name into one group", () => {
        const items = [
            makeItem(1, "Margherita", "Pizzas", false),
            makeItem(2, "Margherita", "Pizzas", true),
        ];

        const result = groupAvailableItemsByName(items);

        expect(result).toHaveLength(1);
        expect(result[0].items).toHaveLength(2);
    });

    it("returns all named groups regardless of availability", () => {
        const items = [
            makeItem(1, "Margherita", "Pizzas", false),
            makeItem(2, "Pepperoni", "Pizzas", false),
        ];

        const result = groupAvailableItemsByName(items);

        expect(result).toHaveLength(2);
    });

    it("marks group isAvailable=true when at least one item is available", () => {
        const items = [
            makeItem(1, "Pepperoni", "Pizzas", false),
            makeItem(2, "Pepperoni", "Pizzas", true),
        ];

        const group = groupAvailableItemsByName(items)[0] as GroupWithMeta;

        expect(group.isAvailable).toBe(true);
    });
});

const makeGroup = (
    name: string,
    category: string,
    is_best_seller = false,
    photo = "",
): GroupWithMeta => ({
    name,
    category,
    is_best_seller,
    isAvailable: true,
    items: [{ ...makeItem(1, name, category, true, is_best_seller), photo }],
});

const category = (id: number, name: string, overrides: Partial<PublicMenuCategory> = {}): PublicMenuCategory => ({
    id, name, name_ar: null, built_in: true, sizes: "ONE", removable_shown: false, ...overrides,
});

/** Today's 8 as the snapshot lists them, in the default order. */
const BUILT_IN_LIST: PublicMenuCategory[] = DEFAULT_CATEGORY_ORDER.map((name, index) => category(index + 1, name));

/** Each section as "Best Sellers" or its category name, with its group names. */
function outline(sections: MenuSectionModel[]): [string, string[]][] {
    return sections.map(section => [
        section.kind === "bestsellers" ? "Best Sellers" : section.name,
        section.groups.map(group => group.name),
    ]);
}

/** One group per built-in category, plus best sellers in Pizzas and Brick Pizzas. */
const ALL_BUILT_IN: GroupWithMeta[] = [
    makeGroup("Iftar Box", "Ramadan"),
    makeGroup("Pepperoni Baguette", "Baguette Pizzas"),
    makeGroup("BBQ Brick", "Brick Pizzas", true),
    makeGroup("Pizza Combo", "Combo Deals"),
    makeGroup("Pepperoni", "Pizzas", true),
    makeGroup("Wedges", "Sides"),
    makeGroup("Ranch", "Sauces"),
    makeGroup("Water", "Beverages"),
];

const TODAY_WITH_RAMADAN: [string, string[]][] = [
    ["Ramadan", ["Iftar Box"]],
    ["Best Sellers", ["BBQ Brick", "Pepperoni"]],
    ["Baguette Pizzas", ["Pepperoni Baguette"]],
    ["Brick Pizzas", ["BBQ Brick"]],
    ["Combo Deals", ["Pizza Combo"]],
    ["Pizzas", ["Pepperoni"]],
    ["Sides", ["Wedges"]],
    ["Sauces", ["Ranch"]],
    ["Beverages", ["Water"]],
];

describe("buildMenuSections", () => {
    let warn: ReturnType<typeof jest.spyOn>;

    beforeEach(() => {
        warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    });

    afterEach(() => {
        warn.mockRestore();
    });

    describe.each([
        ["the snapshot lists the default 8", BUILT_IN_LIST],
        ["the snapshot has no list", null],
    ])("when %s", (_label, categories) => {
        it("reproduces today's order, Best Sellers 2nd while Ramadan has items", () => {
            expect(outline(buildMenuSections(ALL_BUILT_IN, categories))).toEqual(TODAY_WITH_RAMADAN);
        });

        it("puts Best Sellers 1st when Ramadan has no items", () => {
            const withoutRamadan = ALL_BUILT_IN.filter(group => group.category !== "Ramadan");

            expect(outline(buildMenuSections(withoutRamadan, categories))).toEqual(TODAY_WITH_RAMADAN.slice(1));
        });
    });

    it("puts Best Sellers right after the owner's first category", () => {
        const ownerOrder = [category(5, "Pizzas"), ...BUILT_IN_LIST.filter(entry => entry.name !== "Pizzas")];

        const names = outline(buildMenuSections(ALL_BUILT_IN, ownerOrder)).map(([name]) => name);

        expect(names.slice(0, 3)).toEqual(["Pizzas", "Best Sellers", "Ramadan"]);
    });

    it("renders a custom category where the list puts it, carrying its snapshot entry", () => {
        const wraps = category(9, "Wraps", { built_in: false, sizes: "SML", removable_shown: true });
        const list = [...BUILT_IN_LIST.slice(0, 5), wraps, ...BUILT_IN_LIST.slice(5)];

        const sections = buildMenuSections([...ALL_BUILT_IN, makeGroup("Chicken Wrap", "Wraps")], list);

        expect(outline(sections).map(([name]) => name)).toEqual([
            "Ramadan", "Best Sellers", "Baguette Pizzas", "Brick Pizzas", "Combo Deals", "Pizzas", "Wraps",
            "Sides", "Sauces", "Beverages",
        ]);
        const wrapsSection = sections.find(section => section.kind === "category" && section.name === "Wraps");
        expect(wrapsSection?.kind === "category" && wrapsSection.category).toEqual(wraps);
    });

    it("gives an unlisted category no section while a list is present, but keeps its best seller", () => {
        const sections = buildMenuSections([...ALL_BUILT_IN, makeGroup("Old Bowl", "Bowls", true)], BUILT_IN_LIST);

        expect(outline(sections).map(([name]) => name)).not.toContain("Bowls");
        expect(outline(sections)[1]).toEqual(["Best Sellers", ["BBQ Brick", "Pepperoni", "Old Bowl"]]);
    });

    it("appends an unknown category under its raw name when there is no list", () => {
        const sections = buildMenuSections(
            [makeGroup("Chicken Wrap", "Wraps"), ...ALL_BUILT_IN, makeGroup("Poke", "Bowls"), makeGroup("Veggie Wrap", "Wraps")],
            null,
        );

        expect(outline(sections).slice(-2)).toEqual([["Wraps", ["Chicken Wrap", "Veggie Wrap"]], ["Bowls", ["Poke"]]]);
        const appended = sections[sections.length - 1];
        expect(appended.kind === "category" && appended.category).toBeNull();
    });

    it("treats an empty list like no list", () => {
        expect(outline(buildMenuSections(ALL_BUILT_IN, []))).toEqual(TODAY_WITH_RAMADAN);
    });

    it("drops empty sections", () => {
        expect(outline(buildMenuSections([makeGroup("Water", "Beverages")], BUILT_IN_LIST))).toEqual([
            ["Beverages", ["Water"]],
        ]);
    });
});

describe("readSnapshotCategories", () => {
    let warn: ReturnType<typeof jest.spyOn>;

    beforeEach(() => {
        warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    });

    afterEach(() => {
        warn.mockRestore();
    });

    it("returns null when the field is absent or not an array", () => {
        expect(readSnapshotCategories(undefined)).toBeNull();
        expect(readSnapshotCategories({ id: 1, name: "Pizzas" })).toBeNull();
        expect(readSnapshotCategories("Pizzas")).toBeNull();
    });

    it("keeps well-formed entries in order", () => {
        const wraps = category(9, "Wraps", { name_ar: "لفائف", built_in: false, sizes: "SML", removable_shown: true });

        expect(readSnapshotCategories([BUILT_IN_LIST[0], wraps])).toEqual([BUILT_IN_LIST[0], wraps]);
    });

    it("drops an entry without a numeric id or a string name, and warns", () => {
        const result = readSnapshotCategories([
            { id: "9", name: "Wraps" },
            { id: 10 },
            null,
            BUILT_IN_LIST[0],
        ]);

        expect(result).toEqual([BUILT_IN_LIST[0]]);
        expect(warn).toHaveBeenCalledTimes(3);
    });

    it("gives the other fields their cautious values when they are the wrong type", () => {
        expect(readSnapshotCategories([{ id: 9, name: "Wraps", name_ar: 5, built_in: "no", sizes: "XL" }])).toEqual([
            { id: 9, name: "Wraps", name_ar: null, built_in: true, sizes: "ONE", removable_shown: false },
        ]);
    });
});

describe("pickDefaultItem", () => {
    const sized = (name: string, size: string, photo = ""): MenuItem =>
        ({ ...makeItem(1, name, "Pizzas", true), size, photo } satisfies MenuItem);

    it("prefers the S-size item, whatever its position", () => {
        const group = { name: "Pepperoni", items: [sized("Pepperoni", "L"), sized("Pepperoni", "S")] } as Group;

        expect(pickDefaultItem(group).size).toBe("S");
    });

    it("falls back to the first item when there is no S size", () => {
        const group = { name: "Pepperoni", items: [sized("Pepperoni", "M"), sized("Pepperoni", "L")] } as Group;

        expect(pickDefaultItem(group).size).toBe("M");
    });
});

describe("collectPreloadUrls", () => {
    it("returns [] when there is no menu yet", () => {
        expect(collectPreloadUrls(buildMenuSections([], null), 6)).toEqual([]);
    });

    it("follows the sections' order, owner order and Best Sellers included", () => {
        const ownerOrder = [category(9, "Wraps", { built_in: false }), category(5, "Pizzas"), category(1, "Ramadan")];
        const groups = [
            makeGroup("Iftar Box", "Ramadan", false, "/r.webp"),
            makeGroup("Pepperoni", "Pizzas", false, "/p.webp"),
            makeGroup("Margherita", "Pizzas", true, "/b.webp"),
            makeGroup("Chicken Wrap", "Wraps", false, "/w.webp"),
        ];

        const urls = collectPreloadUrls(buildMenuSections(groups, ownerOrder), 6);

        // Wraps, then Best Sellers (Margherita), then Pizzas (Margherita already queued), then Ramadan.
        expect(urls).toEqual(["/w.webp", "/b.webp", "/p.webp", "/r.webp"]);
    });

    it("stops at the limit", () => {
        const sections = buildMenuSections([
            makeGroup("A", "Pizzas", false, "/a.webp"),
            makeGroup("B", "Pizzas", false, "/b.webp"),
            makeGroup("C", "Pizzas", false, "/c.webp"),
        ], null);

        expect(collectPreloadUrls(sections, 2)).toEqual(["/a.webp", "/b.webp"]);
    });

    it("does not spend a slot on a photo already queued", () => {
        // A bestseller is listed both in Best Sellers and in its own category.
        const sections = buildMenuSections([makeGroup("Margherita", "Pizzas", true, "/m.webp")], null);

        expect(collectPreloadUrls(sections, 6)).toEqual(["/m.webp"]);
    });

    it("skips items with no photo", () => {
        const sections = buildMenuSections([
            makeGroup("A", "Pizzas", false, ""),
            makeGroup("B", "Pizzas", false, "/b.webp"),
        ], null);

        expect(collectPreloadUrls(sections, 6)).toEqual(["/b.webp"]);
    });
});
