/**
 * Phrases Keeta adds to almost every order on its own. They say nothing the kitchen can act on,
 * so the order card hides them and shows only what the customer actually wrote.
 * Compared case-insensitively, ignoring a trailing full stop.
 */
const KEETA_DEFAULT_NOTE_PARTS = [
    "Need cutlery",
    "Please contact me when the item is out of stock",
    "Please cancel the order if the item is out of stock",
    "Please check the number of cutlery selected by the customer",
];

const normalize = (part: string) => part.trim().replace(/\.+$/, "").trim().toLowerCase();

const DEFAULTS = new Set(KEETA_DEFAULT_NOTE_PARTS.map(normalize));

/** The notes without Keeta's automatic phrases; an empty string when nothing else is left. */
export function visibleOrderNotes(notes: string | null | undefined): string {
    if (!notes) return "";
    return notes
        .split(";")
        .map(part => part.trim())
        .filter(part => part.length > 0 && !DEFAULTS.has(normalize(part)))
        .join("; ");
}
