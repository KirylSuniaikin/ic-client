type MaybeNew = { is_new?: boolean | null };

/**
 * Moves NEW-flagged rows to the front, keeping the catalog's own order inside each group.
 * Used for the extras row so a freshly launched extra (Crispy Crust) sits right after the
 * hardcoded Garlic Crust card instead of wherever the database happens to return it.
 */
export function newFirst<T extends MaybeNew>(items: readonly T[]): T[] {
    return [...items.filter(i => i.is_new), ...items.filter(i => !i.is_new)];
}
