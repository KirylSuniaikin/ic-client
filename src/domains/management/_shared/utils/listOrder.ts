/** A copy of `items` with the one at `index` swapped with its neighbour; unchanged when there is none. */
export function moveItem<T>(items: readonly T[], index: number, delta: -1 | 1): T[] {
    const target = index + delta;
    const next = [...items];
    if (index < 0 || index >= items.length || target < 0 || target >= items.length) return next;
    [next[index], next[target]] = [next[target], next[index]];
    return next;
}

function isIndexOf(items: readonly unknown[], index: number): boolean {
    return Number.isInteger(index) && index >= 0 && index < items.length;
}

/**
 * A copy of `items` with the one at `from` moved to `to`, the rows between shifting by one; unchanged when
 * either index is out of range. A drop can move a row several places, which `moveItem` (a swap) cannot.
 */
export function moveItemTo<T>(items: readonly T[], from: number, to: number): T[] {
    const next = [...items];
    if (!isIndexOf(items, from) || !isIndexOf(items, to)) return next;
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    return next;
}

/** `items` in the order of `ids`; null unless `ids` names exactly the ids of `items`, each once. */
export function orderByIds<T>(items: readonly T[], ids: readonly number[], getId: (item: T) => number): T[] | null {
    if (ids.length !== items.length) return null;
    const indexById = new Map<number, number>();
    items.forEach((item, index) => indexById.set(getId(item), index));
    const ordered: T[] = [];
    for (const id of ids) {
        const index = indexById.get(id);
        // Unknown, or already placed: the ids do not name the items.
        if (index === undefined) return null;
        indexById.delete(id);
        ordered.push(items[index]);
    }
    return ordered;
}

export function sameIds(first: readonly number[], second: readonly number[]): boolean {
    return first.length === second.length && first.every((id, index) => id === second[index]);
}
