import type { KeetaCategoryTO, KeetaProductSummaryTO } from "../types";

/** Case-insensitive, trimmed substring match on displayName, displayNameAr and code; a blank query matches all. */
export function matchesProductQuery(
    product: Pick<KeetaProductSummaryTO, "displayName" | "displayNameAr" | "code">,
    query: string
): boolean {
    const needle = query.trim().toLowerCase();
    if (needle.length === 0) return true;
    return [product.displayName, product.displayNameAr, product.code].some(
        text => text !== null && text.toLowerCase().includes(needle)
    );
}

export interface ProductSection {
    /** Null for the products whose category is unknown, listed last. */
    category: KeetaCategoryTO | null;
    products: KeetaProductSummaryTO[];
}

function compareCategories(a: KeetaCategoryTO, b: KeetaCategoryTO): number {
    // A category with no sequence has no place Keeta gave it, so it goes after the ones that have one.
    const aSequence = a.sequence ?? Number.POSITIVE_INFINITY;
    const bSequence = b.sequence ?? Number.POSITIVE_INFINITY;
    if (aSequence !== bSequence) return aSequence < bSequence ? -1 : 1;
    return a.id - b.id;
}

/**
 * The products grouped under their categories, in Keeta's category order; each category's products keep the
 * server's order. Categories without products are left out.
 */
export function productSections(
    products: readonly KeetaProductSummaryTO[],
    categories: readonly KeetaCategoryTO[]
): ProductSection[] {
    const known = new Set(categories.map(category => category.id));
    const sections: ProductSection[] = [...categories]
        .sort(compareCategories)
        .map(category => ({ category, products: products.filter(product => product.categoryId === category.id) }))
        .filter(section => section.products.length > 0);
    const uncategorised = products.filter(product => product.categoryId === null || !known.has(product.categoryId));
    if (uncategorised.length > 0) sections.push({ category: null, products: uncategorised });
    return sections;
}
