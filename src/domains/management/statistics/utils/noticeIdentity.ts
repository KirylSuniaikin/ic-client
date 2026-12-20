import type {BusinessNotice, BusinessStatsResponse} from "../types";

// The report's info notices come with a server key and count (noticeDetails). A server that predates
// them sends plain sentences only ("60 write-off lines in this period could not be costed, …"), and
// hiding one for every owner still needs a name that stays the same while its number moves, and the
// number itself, so the notice can come back when it grows. This derives both from the text.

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
// The server refuses any other key with a 400.
export const NOTICE_KEY_PATTERN = /^[a-z0-9][a-z0-9-]{0,99}$/;
const MAX_KEY_LENGTH = 100;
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
    const key = words.join("-").slice(0, MAX_KEY_LENGTH).replace(/-+$/, "");
    return {key: key || "notice", count: Number.isFinite(count) ? count : 0};
}

/** The report's notices with their keys: the server's when it sends them, else derived from the text. */
export function reportNotices(report: Pick<BusinessStatsResponse, "notices" | "noticeDetails">): BusinessNotice[] {
    if (report.noticeDetails) return report.noticeDetails;
    return report.notices.map(text => ({...noticeIdentity(text), text}));
}
