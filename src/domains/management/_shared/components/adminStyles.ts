import type { SxProps, Theme } from "@mui/material";
import { BRAND_RED } from "../../../../shared/utils/theme";

// Page ground, card surface and hairline of the admin management screens (DESIGN.md, the same values
// AccountManagerScreen and ConfigComponent use).
export const ADMIN_PAGE_BG = "#fbfaf6";
export const ADMIN_HAIRLINE = "#f1eae4";
export const ADMIN_TEXT = "#3b352c";
export const ADMIN_TEXT_MUTED = "#8a807a";

// The admin controls' (AdminSwitch, AdminSegmentedControl) neutrals, reusing values already on screen: the
// rounded field's hover border, the dropdown / neutral button hover ground, and the pill tabs' border.
export const ADMIN_CONTROL_OFF = "#d3cec1";
export const ADMIN_CONTROL_HOVER = "#f7f5f0";
export const ADMIN_PILL_BORDER = "#e0e0e0";

/** `borderRadius: 4` is 16 px under the theme's x4 radius scale. */
export const ADMIN_CARD_SX = {
    bgcolor: "#fff",
    borderRadius: 4,
    border: `1px solid ${ADMIN_HAIRLINE}`,
    p: 2,
} satisfies SxProps<Theme>;

export const ADMIN_PILL_BUTTON_SX = {
    borderRadius: "999px",
    textTransform: "none",
    fontWeight: 700,
    px: 2.5,
} satisfies SxProps<Theme>;

export const ADMIN_PRIMARY_BUTTON_SX = {
    ...ADMIN_PILL_BUTTON_SX,
    bgcolor: BRAND_RED,
    "&:hover": { bgcolor: "#D0393A" },
} satisfies SxProps<Theme>;

/**
 * The height of the admin top bar's pill-shaped controls, the MUI size="small" outlined Selects (Branch, Workload).
 * In MUI 7.3.4 InputBase.js emits the small input's `paddingTop: 1` after OutlinedInput's `8.5px 14px` inset, so a
 * small outlined Select is 1px + a 1.4375em line + 8.5px tall (32.5 px at body1), not the 40 px MUI documents.
 * Kept in em so it tracks the font exactly as the select does. The round menu IconButton is not a pill and keeps its own 40 px.
 */
export const ADMIN_TOPBAR_CONTROL_HEIGHT = "calc(1.4375em + 9.5px)";
export const ADMIN_TOPBAR_CONTROL_RADIUS = "9999px";
export const ADMIN_TOPBAR_CONTROL_FONT_WEIGHT = 500;

/** A filled pill (e.g. the Keeta store pill) that must sit level with the top bar's Selects' outlines. */
export const ADMIN_TOPBAR_PILL_SX = {
    height: ADMIN_TOPBAR_CONTROL_HEIGHT,
    borderRadius: ADMIN_TOPBAR_CONTROL_RADIUS,
    typography: "body1", // the font MUI's InputBase uses
    fontWeight: ADMIN_TOPBAR_CONTROL_FONT_WEIGHT, // must come after `typography` so it wins
    px: 1.75, // 14 px: the small OutlinedInput's text inset
    boxSizing: "border-box",
} satisfies SxProps<Theme>;

/** The pill tab strip of ConfigComponent, so the admin tabs read as the same family. */
export const ADMIN_TABS_SX = {
    columnGap: 1,
    "& .MuiToggleButtonGroup-grouped": {
        border: "1px solid #e0e0e0",
        borderRadius: 999,
        margin: 0,
        "&:not(:first-of-type)": { marginLeft: 0, borderLeft: "1px solid #e0e0e0" },
    },
    "& .MuiToggleButton-root": { textTransform: "none", px: 2 },
    "& .MuiToggleButton-root.Mui-selected": {
        backgroundColor: BRAND_RED,
        color: "#fff",
        borderColor: BRAND_RED,
        "&:hover": { backgroundColor: "#D0393A", borderColor: "#D0393A" },
    },
} satisfies SxProps<Theme>;
