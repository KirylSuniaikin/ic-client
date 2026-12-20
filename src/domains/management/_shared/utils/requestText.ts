/**
 * The message of whatever a hook caught; an API error already carries the owner-readable one.
 * `fallback` is the translated wording (`common.requestFailed`) for a throw that carries no message.
 */
export function describeError(error: unknown, fallback: string): string {
    if (error instanceof Error && error.message.length > 0) return error.message;
    return fallback;
}

/**
 * The count a card shows after its title: `total` when rows are listed, or when the list has loaded
 * without error. Otherwise undefined, so the card shows no count: a list that is still being read, or
 * could not be, must not claim "(0)".
 */
export function knownCount(total: number, loading: boolean, failed: boolean): number | undefined {
    return total > 0 || (!loading && !failed) ? total : undefined;
}
