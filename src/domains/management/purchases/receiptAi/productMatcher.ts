import type { ProductTO } from "../../inventory/types";

/** Below this token-overlap (Jaccard) score a product is not considered a match. */
export const MATCH_THRESHOLD = 0.5;

// Unit words that receipts glue onto names ("Mozzarella 2kg", "Milk 1 L"). They describe the pack,
// not the product, so they must not lower the overlap with a catalogue name that lacks them.
const UNIT_WORDS = new Set([
    "kg", "kgs", "g", "gr", "gm", "mg", "l", "lt", "ltr", "litre", "liter", "ml", "cl",
    "pc", "pcs", "piece", "pieces", "pack", "pkt", "box", "bag", "tin", "can", "bottle", "unit", "units", "x",
]);

function singular(t: string): string {
    if (t.length > 4 && t.endsWith("oes")) return t.slice(0, -2); // tomatoes -> tomato
    return t.length > 3 && t.endsWith("s") && !t.endsWith("ss") ? t.slice(0, -1) : t;
}

/** Lowercases, drops punctuation and quantity/unit noise, and returns the meaningful tokens. */
export function tokenizeProductName(name: string): string[] {
    const cleaned = name
        .toLowerCase()
        // "2kg" / "500 g" / "1.5l" -> gone, as a number glued to (or followed by) a unit
        .replace(/\d+(?:[.,]\d+)?\s*(?:kgs?|gm?|gr|mg|l(?:tr?|itres?|iters?)?|ml|cl|pcs?|pieces?|packs?|pkt|box|x)\b/g, " ")
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim();
    if (cleaned === "") return [];
    return cleaned
        .split(/\s+/)
        .filter(t => !UNIT_WORDS.has(t))
        // crude singularisation so "tomatoes"/"tomato" and "olives"/"olive" overlap
        .map(singular);
}

/** Canonical comparable form of a name; two names with equal keys are an exact match. */
export function normalizeForMatch(name: string): string {
    return tokenizeProductName(name).join(" ");
}

/** Jaccard overlap of the two names' token sets, 1 for an exact normalised match, 0 for none. */
export function similarity(a: string, b: string): number {
    const ta = tokenizeProductName(a);
    const tb = tokenizeProductName(b);
    if (ta.length === 0 || tb.length === 0) return 0;
    if (ta.join(" ") === tb.join(" ")) return 1;
    const sa = new Set(ta);
    const sb = new Set(tb);
    let inter = 0;
    sa.forEach(t => { if (sb.has(t)) inter += 1; });
    const union = sa.size + sb.size - inter;
    return union === 0 ? 0 : inter / union;
}

/**
 * The catalogue product that best matches a name read off a receipt, or null when nothing reaches
 * the threshold. Ties go to the earlier product, which keeps the result deterministic.
 */
export function matchProduct(
    name: string,
    products: ProductTO[],
    threshold: number = MATCH_THRESHOLD,
): ProductTO | null {
    let best: ProductTO | null = null;
    let bestScore = 0;
    for (const p of products) {
        const score = similarity(name, p.name);
        if (score > bestScore) {
            best = p;
            bestScore = score;
        }
    }
    return bestScore >= threshold ? best : null;
}
