import type { ReportExportType } from "./types";

export interface ReportExportOption {
    type: ReportExportType;
    label: string;
    slug: string;
    ownerOnly: boolean;
}

// The array order is the canonical order: the backend writes ZIP entries in it, and requests send it.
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
        const option = REPORT_EXPORT_OPTIONS.find((candidate) => candidate.type === distinct[0]);
        if (option) return `${prefix}-${option.slug}.csv`;
    }
    return `${prefix}-reports.zip`;
}
