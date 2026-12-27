import type { SxProps, Theme } from "@mui/material";
import { ROUNDED_FIELD_SX } from "../../_shared/components/roundedSelect";

/**
 * MUI 7.3.4 emits the small input's `paddingTop: 1px` after the variant's own top padding (see
 * ADMIN_TOPBAR_CONTROL_HEIGHT), so the typed text of a size="small" field sits at the top of its box. These put the
 * variant's padding back for the menu editor's own fields only: the admin top bar's Selects are sized around the
 * current height, so the shared styles stay as they are. A selector from the field's root out-specifies the input's
 * own class.
 */
export const SMALL_OUTLINED_INPUT_CENTRED_SX = {
    // OutlinedInput's `8.5px 14px`.
    "& .MuiInputBase-inputSizeSmall": { paddingTop: "8.5px" },
} satisfies SxProps<Theme>;

export const SMALL_STANDARD_INPUT_CENTRED_SX = {
    // InputBase's `4px 0 5px`.
    "& .MuiInputBase-inputSizeSmall": { paddingTop: "4px" },
} satisfies SxProps<Theme>;

/** The pill field for a size="small" TextField whose text sits in the middle of the pill: 40 px tall, as MUI documents. */
export const ROUNDED_SMALL_FIELD_SX: SxProps<Theme> = { ...ROUNDED_FIELD_SX, ...SMALL_OUTLINED_INPUT_CENTRED_SX };

/** Orange text of a record that lacks something, such as an item without a recipe. */
export const WARNING_TEXT = "#b45309";
