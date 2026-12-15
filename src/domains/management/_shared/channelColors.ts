/**
 * One home for the sales-channel colours, shared by the order cards on the POS board and the
 * Performance dashboard, so a manager who knows "orange is Talabat" from the board reads the
 * dashboard the same way.
 */

export type ChannelKey = "pickUp" | "delivery" | "talabat" | "keeta";

export const CHANNEL_KEYS: readonly ChannelKey[] = ["pickUp", "delivery", "talabat", "keeta"];

/** The Talabat order card's background. */
export const TALABAT_COLOR = "#fbad8e";
/** The Keeta order card's background. */
export const KEETA_COLOR = "#CDBA2E";

/** Dark stone: readable on every segment fill below, the white Pick Up one included. */
export const CHANNEL_TEXT_COLOR = "#1c1917";

export const CHANNEL_LABELS: Record<ChannelKey, string> = {
    pickUp: "Pick up",
    delivery: "Delivery (own couriers)",
    talabat: "Talabat",
    keeta: "Keeta",
};

/** Short names for places with little room (bar tooltips, the legend on a phone). */
export const CHANNEL_SHORT_LABELS: Record<ChannelKey, string> = {
    pickUp: "Pick up",
    delivery: "Delivery",
    talabat: "Talabat",
    keeta: "Keeta",
};

export type ChannelSwatch = {
    background: string;
    /** A CSS border, or undefined when the fill is visible on a white card by itself. */
    border?: string;
    /** A colour strong enough to be an accent line on a white card. */
    accent: string;
};

/**
 * Pick Up and Delivery cards are white on the board. White cannot be a bar segment on a white card,
 * so Pick Up keeps white with a hairline border and Delivery takes a light stone fill.
 */
export const CHANNEL_SWATCHES: Record<ChannelKey, ChannelSwatch> = {
    pickUp: {background: "#ffffff", border: "1px solid #d6d3d1", accent: "#d6d3d1"},
    delivery: {background: "#e7e5e4", accent: "#e7e5e4"},
    talabat: {background: TALABAT_COLOR, accent: TALABAT_COLOR},
    keeta: {background: KEETA_COLOR, accent: KEETA_COLOR},
};
