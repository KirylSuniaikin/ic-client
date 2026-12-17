// Assumed: a rider name of blanks counts as no name, and a status outside the five listed (including future ones) gets no chip.
export type RiderChipTone = "neutral" | "success" | "danger";

export interface RiderChip {
    label: string;
    tone: RiderChipTone;
}

/**
 * Keeta's 1006 delivery statuses that tell a cook something. 0 (created) and 10 (looking for a rider) say
 * nothing yet, so they, a missing status and any status Keeta adds later get no chip.
 */
const RIDER_CHIPS: ReadonlyMap<number, RiderChip> = new Map<number, RiderChip>([
    [20, { label: "Rider assigned", tone: "neutral" }],
    [25, { label: "Rider arrived", tone: "neutral" }],
    [30, { label: "Rider collected", tone: "neutral" }],
    [50, { label: "Delivered", tone: "success" }],
    [99, { label: "Delivery cancelled", tone: "danger" }],
]);

/** The chip for a rider status, with " · " and the rider's name when Keeta gave one; null when there is nothing to show. */
export function riderChipFor(riderStatus: number | null, riderName: string | null): RiderChip | null {
    if (riderStatus === null) return null;
    const chip = RIDER_CHIPS.get(riderStatus);
    if (chip === undefined) return null;
    const name = riderName?.trim() ?? "";
    return name.length > 0 ? { ...chip, label: `${chip.label} · ${name}` } : chip;
}
