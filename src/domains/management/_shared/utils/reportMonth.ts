import { currentShiftMonthPrefix } from "../../shift/utils/shiftReportTitle";

// Same value as BE ReportTitles.INVENTORY_ROLLBACK_LAST_DAY; change them together.
const INVENTORY_ROLLBACK_LAST_DAY = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The month a report is filed under. */
export interface ReportMonth {
    /** The "{mmm}-{yy}-" lead of every report title, e.g. "dec-26-". */
    titlePrefix: string;
    /** The month for people, e.g. "December 2026". */
    label: string;
}

/** The month a report created now is filed under: the Bahrain calendar month. */
export function currentReportMonth(now: Date = new Date()): ReportMonth {
    return {
        titlePrefix: currentShiftMonthPrefix(now),
        label: new Intl.DateTimeFormat("en-US", {
            timeZone: "Asia/Bahrain", month: "long", year: "numeric",
        }).format(now),
    };
}

/**
 * Mirrors BE ReportTitles.inventoryMonth: a stock count taken on the 1st-3rd closes the previous
 * month, so its month is the one three days ago fell in.
 */
export function currentInventoryMonth(now: Date = new Date()): ReportMonth {
    return currentReportMonth(new Date(now.getTime() - INVENTORY_ROLLBACK_LAST_DAY * DAY_MS));
}

/**
 * Reads the month from the title, which the server composes for every report type. Not from
 * createdAt: shift list items have none, and it names the wrong month for a count taken on the 1st-3rd.
 */
export function isReportOfMonth(title: string, month: ReportMonth): boolean {
    return title.toLowerCase().startsWith(month.titlePrefix);
}
