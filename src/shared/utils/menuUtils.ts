// Assumed: only a missing numeric `id` or string `name` makes a snapshot category malformed (spec §7).
// Any other field of the wrong type takes its cautious value (no Arabic name, built-in, one size, no
// removal), so the section still renders and a bad row never switches on custom popup behaviour.
import type { MenuItem, Group, PublicMenuCategory } from '../../domains/menu/types';
import { logger } from './logger';

type MenuGroup = {
    name: string;
    category: string;
    is_best_seller: boolean;
    isAvailable: boolean;
    items: MenuItem[];
};

// The runtime shape of a groupAvailableItemsByName group (MenuGroup), seen through Group.
export type GroupWithMeta = Group & {
    category: string;
    is_best_seller: boolean;
    isAvailable: boolean;
};

// Today's section order, used when the snapshot carries no `categories` list (an older backend or
// a cached response). The owner's order from the snapshot replaces it whenever it is present.
export const DEFAULT_CATEGORY_ORDER: readonly string[] = [
    "Ramadan",
    "Baguette Pizzas",
    "Brick Pizzas",
    "Combo Deals",
    "Pizzas",
    "Sides",
    "Sauces",
    "Beverages",
];

// One list drives both MenuSections and the image preloader, so the two can never drift apart.
export type MenuSectionModel =
    | { kind: "bestsellers"; key: "bestsellers"; groups: GroupWithMeta[] }
    | { kind: "category"; key: string; name: string; category: PublicMenuCategory | null; groups: GroupWithMeta[] };

export function groupItemsByName(data: MenuItem[]): Group[] {
    if (!data || !Array.isArray(data)) {
        return [];
    }

    const map = new Map<string, MenuGroup>();

    data.forEach(item => {
        if (!map.has(item.name)) {
            map.set(item.name, {
                name: item.name,
                category: item.category,
                is_best_seller: item.is_best_seller,
                isAvailable: false,
                items: []
            });
        }
        const group = map.get(item.name)!;
        group.items.push(item);
        if (item.available) group.isAvailable = true;
    });

    // Cast is safe: MenuGroup is a structural superset of Group
    return Array.from(map.values()).filter(group => group.items.length > 0) as Group[];
}

export function groupAvailableItemsByName(data: MenuItem[], isAdmin?: boolean): Group[] {
    if (!data || !Array.isArray(data)) {
        return [];
    }

    const map = new Map<string, MenuGroup>();

    data.forEach(item => {
        if (!map.has(item.name)) {
            map.set(item.name, {
                name: item.name,
                category: item.category,
                is_best_seller: item.is_best_seller,
                isAvailable: isAdmin ? true : false,
                items: []
            });
        }
        const group = map.get(item.name)!;
        group.items.push(item);
        if (!item.available && isAdmin) {
            item.available = true;
        }
        if (item.available) group.isAvailable = true;
    });

    // Cast is safe: MenuGroup is a structural superset of Group
    return Array.from(map.values()).filter(group => group.items.length > 0) as Group[];
}

// The item a group is represented by on the menu card (its photo, price and name).
// MenuItemCardHorizontal and the image preloader MUST agree on this: the preloader warms the
// browser cache by URL, so picking a different item there would fetch a photo the card never
// renders and leave the card itself uncached.
export function pickDefaultItem(group: Group): MenuItem {
    return group.items.find(i => i.size === "S") || group.items[0];
}

// Photo URLs of the first `limit` cards in render order — the ones the customer sees first, and
// therefore the only ones worth blocking the loader on. Walks the same section list MenuSections
// paints top to bottom.
export function collectPreloadUrls(sections: readonly MenuSectionModel[], limit: number): string[] {
    const urls: string[] = [];

    for (const section of sections) {
        for (const group of section.groups) {
            if (urls.length >= limit) return urls;
            // Groups can repeat across sections (a bestseller also appears in its own category),
            // and an item may carry no photo at all — neither is worth a preload slot.
            const photo = pickDefaultItem(group)?.photo;
            if (photo && !urls.includes(photo)) urls.push(photo);
        }
    }

    return urls;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}

// Any field other than `id`/`name` of the wrong type takes its cautious value (see the note at the top).
function toPublicMenuCategory(entry: unknown): PublicMenuCategory | null {
    if (!isRecord(entry) || typeof entry.id !== "number" || typeof entry.name !== "string") return null;
    return {
        id: entry.id,
        name: entry.name,
        name_ar: typeof entry.name_ar === "string" ? entry.name_ar : null,
        built_in: typeof entry.built_in === "boolean" ? entry.built_in : true,
        sizes: entry.sizes === "SML" ? "SML" : "ONE",
        removable_shown: entry.removable_shown === true,
    };
}

/** The snapshot's `categories` list; null when the field is absent or not an array. */
export function readSnapshotCategories(raw: unknown): PublicMenuCategory[] | null {
    if (!Array.isArray(raw)) return null;
    const categories: PublicMenuCategory[] = [];
    for (const entry of raw) {
        const category = toPublicMenuCategory(entry);
        if (category) categories.push(category);
        else logger.warn("Dropped a malformed menu category from the snapshot:", entry);
    }
    return categories;
}

/**
 * The menu's sections, top to bottom. Best Sellers goes right after the first category of the
 * order BEFORE empty sections are dropped: that is the slot it has always had (2nd while Ramadan
 * has items, 1st otherwise), so the built-in menu renders exactly as it did.
 */
export function buildMenuSections(
    groups: GroupWithMeta[],
    categories: readonly PublicMenuCategory[] | null,
): MenuSectionModel[] {
    const fallback = categories === null || categories.length === 0;
    const order: { name: string; category: PublicMenuCategory | null }[] = fallback
        ? DEFAULT_CATEGORY_ORDER.map(name => ({ name, category: null }))
        : categories.map(category => ({ name: category.name, category }));

    const sections: MenuSectionModel[] = order.map(({ name, category }) => ({
        kind: "category",
        key: `category:${name}`,
        name,
        category,
        groups: groups.filter(group => group.category === name),
    }));

    sections.splice(Math.min(1, sections.length), 0, {
        kind: "bestsellers",
        key: "bestsellers",
        groups: groups.filter(group => group.is_best_seller === true),
    });

    if (fallback) {
        // Without a list, a category the default order does not know still gets a section, titled
        // with its raw name, so nothing on the menu vanishes.
        const seen = new Set(DEFAULT_CATEGORY_ORDER);
        for (const group of groups) {
            if (seen.has(group.category)) continue;
            seen.add(group.category);
            sections.push({
                kind: "category",
                key: `category:${group.category}`,
                name: group.category,
                category: null,
                groups: groups.filter(candidate => candidate.category === group.category),
            });
        }
    }

    return sections.filter(section => section.groups.length > 0);
}
