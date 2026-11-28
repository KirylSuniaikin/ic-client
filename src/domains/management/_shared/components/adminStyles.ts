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
