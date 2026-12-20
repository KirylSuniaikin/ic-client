import dayjs from "dayjs";

// Two decimals is the backend's precision; trailing zeros are dropped so 8 reads "8 h", not "8.00 h".
export function formatHours(hours: number): string {
    return `${Number(hours.toFixed(2))} h`;
}

// Both bounds come straight from the response; this only changes how they are printed.
export function formatPeriodRange(periodStart: string, periodEnd: string): string {
    const start = dayjs(periodStart);
    const end = dayjs(periodEnd);
    if (!start.isValid() || !end.isValid()) return `${periodStart} – ${periodEnd}`;
    return `${start.format("D MMM")} – ${end.format("D MMM YYYY")}`;
}

// "2026-11" -> "November 2026". Anything unparseable is returned as-is rather than blanked.
export function formatMonthLabel(yearMonth: string): string {
    const [year, month] = yearMonth.split("-").map(Number);
    if (!year || !month) return yearMonth;
    return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-US", {
        month: "long", year: "numeric", timeZone: "UTC",
    });
}

// "2026-11" -> "November": the card titles name the month only, the year is implied.
export function formatMonthName(yearMonth: string): string {
    const [year, month] = yearMonth.split("-").map(Number);
    if (!year || !month) return yearMonth;
    return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });
}

export function formatIssuedLabel(issuedAt: string): string {
    const date = new Date(issuedAt);
    return Number.isNaN(date.getTime())
        ? ""
        : `Issued ${date.toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })}`;
}
