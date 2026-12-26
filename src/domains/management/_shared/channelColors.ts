/**
 * One home for the sales-channel colours, shared by the order cards on the POS board and the
 * statistics, so a manager who knows "orange is Talabat" from the board reads the dashboard the
 * same way. Pick Up (brand red) and Delivery (blue) are the stats colours only: on the board those
 * two order cards stay white.
 */

export type ChannelKey = "pickUp" | "delivery" | "talabat" | "keeta" | "jahez";

export const CHANNEL_KEYS: readonly ChannelKey[] = ["pickUp", "delivery", "talabat", "keeta", "jahez"];

/** The Talabat order card's background. */
export const TALABAT_COLOR = "#fbad8e";
/** The Keeta order card's background. */
export const KEETA_COLOR = "#CDBA2E";
/** Pick Up in charts and tables: the brand red. */
export const PICK_UP_COLOR = "#E44B4C";
/** Delivery (own couriers) in charts and tables. */
export const DELIVERY_COLOR = "#3F7CAC";

/** Jahez in charts and tables. Not its brand red, which would read as Pick Up. */
export const JAHEZ_COLOR = "#7B5EA7";

/** Dark stone: the label colour on the light Talabat and Keeta fills. */
export const CHANNEL_TEXT_COLOR = "#1c1917";

export const CHANNEL_LABELS: Record<ChannelKey, string> = {
    pickUp: "Pick up",
    delivery: "Delivery (own couriers)",
    talabat: "Talabat",
    keeta: "Keeta",
    jahez: "Jahez",
};

/** Short names for places with little room (bar tooltips, the legend on a phone). */
export const CHANNEL_SHORT_LABELS: Record<ChannelKey, string> = {
    pickUp: "Pick up",
    delivery: "Delivery",
    talabat: "Talabat",
    keeta: "Keeta",
    jahez: "Jahez",
};

export type ChannelSwatch = {
    background: string;
    /** A CSS border, or undefined when the fill is visible on a white card by itself. */
    border?: string;
    /** A colour strong enough to be an accent line on a white card. */
    accent: string;
    /** A label drawn on the fill: white on the dark red, blue and purple, dark stone on the light ones. */
    text: string;
};

export const CHANNEL_SWATCHES: Record<ChannelKey, ChannelSwatch> = {
    pickUp: {background: PICK_UP_COLOR, accent: PICK_UP_COLOR, text: "#ffffff"},
    delivery: {background: DELIVERY_COLOR, accent: DELIVERY_COLOR, text: "#ffffff"},
    talabat: {background: TALABAT_COLOR, accent: TALABAT_COLOR, text: CHANNEL_TEXT_COLOR},
    keeta: {background: KEETA_COLOR, accent: KEETA_COLOR, text: CHANNEL_TEXT_COLOR},
    jahez: {background: JAHEZ_COLOR, accent: JAHEZ_COLOR, text: "#ffffff"},
};
