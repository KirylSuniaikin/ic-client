/** A copy of `items` with the one at `index` swapped with its neighbour; unchanged when there is none. */
export function moveItem<T>(items: readonly T[], index: number, delta: -1 | 1): T[] {
    const target = index + delta;
    const next = [...items];
    if (index < 0 || index >= items.length || target < 0 || target >= items.length) return next;
    [next[index], next[target]] = [next[target], next[index]];
    return next;
}

export function sameIds(first: readonly number[], second: readonly number[]): boolean {
    return first.length === second.length && first.every((id, index) => id === second[index]);
}
