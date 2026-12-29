// Dates on the Learn screens are the restaurant's, whatever zone the phone is set to.
const RESTAURANT_TIME_ZONE = "Asia/Bahrain";

/** `dd/MM/yyyy HH:mm`, 24 h, Western digits; an unparsable instant is returned unchanged. */
export function formatLearnDateTime(iso: string): string {
    const instant = new Date(iso);
    if (Number.isNaN(instant.getTime())) return iso;
    const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: RESTAURANT_TIME_ZONE,
        hourCycle: "h23",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
    }).formatToParts(instant);
    const pick = (type: Intl.DateTimeFormatPartTypes): string => parts.find((part) => part.type === type)?.value ?? "00";
    const hour = pick("hour") === "24" ? "00" : pick("hour");
    return `${pick("day")}/${pick("month")}/${pick("year")} ${hour}:${pick("minute")}`;
}

/** `dd/MM/yyyy` (the date part of `formatLearnDateTime`); an unparsable instant is returned unchanged. */
export function formatLearnDate(iso: string): string {
    const formatted = formatLearnDateTime(iso);
    return formatted === iso ? iso : formatted.slice(0, formatted.indexOf(" "));
}
