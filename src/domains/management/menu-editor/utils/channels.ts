import type { AggregatorsTO, LoadStatus } from "../types";

/** The delivery channels the Menu screen syncs to. Keeta only today; Talabat would be a second entry. */
export type ChannelKey = "keeta";

/** Where a channel's menu stands against ours, as one chip. */
export type ChannelSyncState = "loading" | "error" | "off" | "noStore" | "changes" | "neverSynced" | "upToDate" | "unknown";

export type ChannelChipColor = "default" | "success" | "warning" | "error";

export const CHANNEL_CHIP_COLORS: Record<ChannelSyncState, ChannelChipColor> = {
    loading: "default",
    error: "error",
    off: "default",
    noStore: "default",
    changes: "warning",
    neverSynced: "warning",
    upToDate: "success",
    unknown: "default",
};

/**
 * Keeta's state from the stores overview. One store with changes makes the whole channel "Changes to send": Sync
 * pushes every store at once. A store never synced counts the same way. "Up to date" needs every store to say so;
 * a store the backend cannot judge (upToDate null) after an earlier sync leaves the channel "Not known".
 */
export function keetaSyncState(overview: AggregatorsTO | null, status: LoadStatus): ChannelSyncState {
    if (overview === null) return status === "error" ? "error" : "loading";
    if (!overview.keetaEnabled) return "off";
    const { shops } = overview;
    if (shops.length === 0) return "noStore";
    if (shops.some(shop => shop.upToDate === false)) return "changes";
    if (shops.some(shop => shop.lastSync === null)) return "neverSynced";
    if (shops.every(shop => shop.upToDate === true)) return "upToDate";
    return "unknown";
}
