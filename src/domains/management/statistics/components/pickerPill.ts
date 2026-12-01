import type {SxProps, Theme} from "@mui/material";
import {BRAND_RED} from "../../../../shared/utils/theme";

// The outlined pill every Statistics date/month trigger wears, so the filter row and the report
// cards open their calendars from the same control.
export const PICKER_PILL_SX = {
    borderRadius: "9999px",
    textTransform: "none",
    fontWeight: 600,
    px: 1.75,
    height: 40,
    color: "text.primary",
    backgroundColor: "#fff",
    borderColor: "#e0e0e0",
    "&:hover": {borderColor: BRAND_RED, backgroundColor: "#fff"},
} satisfies SxProps<Theme>;
