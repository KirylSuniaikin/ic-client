import type { ReportExportType } from "./types";

export interface ReportExportOption {
    type: ReportExportType;
    label: string;
    slug: string;
    ownerOnly: boolean;
}

// The array order is the canonical order: the backend writes the workbook's sheets in it, and requests send it.
export const REPORT_EXPORT_OPTIONS: ReadonlyArray<ReportExportOption> = [
    { type: "SHIFTS", label: "Shifts", slug: "shifts", ownerOnly: false },
    { type: "CONSUMPTION", label: "Consumption", slug: "consumption", ownerOnly: false },
    { type: "PURCHASE", label: "Purchase", slug: "purchase", ownerOnly: false },
    { type: "ACCOUNTING", label: "Accounting", slug: "accounting", ownerOnly: false },
    { type: "BUSINESS_STATS", label: "Business stats", slug: "business-stats", ownerOnly: true },
];

// Fixed English names so the fallback filename matches the backend's regardless of browser locale.
const MONTH_ABBREVIATIONS: ReadonlyArray<string> = [
    "jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec",
];

export interface ParsedReportMonth { year: number; month: number }

// A report is titled "<mon>-<yy>…" (nov-26); mirrors the backend's Titles.parseYearMonthPrefix.
export function parseYearMonthFromTitle(title: string): ParsedReportMonth | null {
    const match = title.trim().toLowerCase().match(/^([a-z]{3})-(\d{2})/);
    if (!match) return null;
    const month = MONTH_ABBREVIATIONS.indexOf(match[1]) + 1;
    if (month <= 0) return null;
    return { year: 2000 + parseInt(match[2], 10), month };
}

export function titleToYearMonth(title: string): string | null {
    const parsed = parseYearMonthFromTitle(title);
    return parsed ? formatYearMonth(parsed.year, parsed.month - 1) : null;
}

const YEAR_MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export function isYearMonth(value: string): boolean {
    return YEAR_MONTH_PATTERN.test(value);
}

function formatYearMonth(year: number, monthIndex: number): string {
    return `${String(year).padStart(4, "0")}-${String(monthIndex + 1).padStart(2, "0")}`;
}

export function previousCalendarMonth(now: Date): string {
    const monthIndex = now.getMonth();
    return monthIndex === 0
        ? formatYearMonth(now.getFullYear() - 1, 11)
        : formatYearMonth(now.getFullYear(), monthIndex - 1);
}

export function currentCalendarMonth(now: Date): string {
    return formatYearMonth(now.getFullYear(), now.getMonth());
}

export function toMonthPrefix(yearMonth: string): string {
    const [year, month] = yearMonth.split("-");
    return `${MONTH_ABBREVIATIONS[Number(month) - 1]}-${year.slice(-2)}`;
}

export function inCanonicalOrder(selected: ReadonlySet<ReportExportType>): ReportExportType[] {
    return REPORT_EXPORT_OPTIONS
        .filter((option) => selected.has(option.type))
        .map((option) => option.type);
}

export function reportExportFallbackFilename(
    yearMonth: string, reports: ReadonlyArray<ReportExportType>,
): string {
    const prefix = toMonthPrefix(yearMonth);
    const distinct = Array.from(new Set(reports));
    if (distinct.length === 1) {
        // Card-only types (INVENTORY) have no picker option; their slug is the lower-cased type.
        const option = REPORT_EXPORT_OPTIONS.find((candidate) => candidate.type === distinct[0]);
        return `${prefix}-${option?.slug ?? distinct[0].toLowerCase()}.xlsx`;
    }
    return `${prefix}-reports.xlsx`;
}
