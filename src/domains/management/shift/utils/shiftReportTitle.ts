// The "{mmm}-{yy}-" lead of every shift report title (cook- and manager-created alike), built from the
// Bahrain calendar date so a device in another timezone still matches the server's titles.
export function currentShiftMonthPrefix(now: Date = new Date()): string {
    const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: "Asia/Bahrain", month: "short", year: "2-digit",
    }).formatToParts(now);
    const month = parts.find(p => p.type === "month")?.value ?? "";
    const year = parts.find(p => p.type === "year")?.value ?? "";
    return `${month}-${year}-`.toLowerCase();
}

// Mirrors BE ShiftReportTitle.forDate: "{mmm}-{yy}-BH-{branchName}", lowercased.
export function currentShiftReportTitle(branchName: string, now: Date = new Date()): string {
    return `${currentShiftMonthPrefix(now)}BH-${branchName}`.toLowerCase();
}
