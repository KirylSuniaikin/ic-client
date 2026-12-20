// The report's info notices arrive as plain sentences ("60 write-off lines in this period could not
// be costed, …"). Hiding one for every owner needs a name for it that stays the same while its number
// moves, and the number itself, so the notice can come back when it grows.

export type NoticeIdentity = {
    /** Stable across counts and singular/plural wording: the sentence's first words, numbers taken out. */
    key: string;
    /** The number the notice opens with ("60 write-off lines" -> 60), or 0 when it opens with none. */
    count: number;
};

const NUMBER = /\d[\d,]*(?:\.\d+)?/;
// Only a number the notice opens with is its count: "pre Oct 2025" is a date, not a quantity.
const LEADING_NUMBER = /^\s*(\d[\d,]*)/;
const KEY_WORDS = 8;
// Verbs that flip with the number ("1 month has" / "2 months have").
const AGREEMENT = new Set(["is", "are", "has", "have", "was", "were"]);

function singular(word: string): string {
    if (word.endsWith("ies") && word.length > 4) return word.slice(0, -3) + "y";
    if (word.endsWith("s") && !word.endsWith("ss") && word.length > 3) return word.slice(0, -1);
    return word;
}

export function noticeIdentity(text: string): NoticeIdentity {
    const match = LEADING_NUMBER.exec(text);
    const count = match ? Number(match[1].replace(/,/g, "")) : 0;
    const words = text
        .toLowerCase()
        .replace(new RegExp(NUMBER.source, "g"), " ")
        .split(/[^a-z]+/)
        .filter(word => word.length > 0 && !AGREEMENT.has(word))
        .map(singular)
        .slice(0, KEY_WORDS);
    return {key: words.join("-") || "notice", count: Number.isFinite(count) ? count : 0};
}
