import type { SxProps, Theme } from "@mui/material";
import { ADMIN_HAIRLINE } from "../../../_shared/components/adminStyles";

/** A hairline between an element's direct children. */
export const ROW_HAIRLINES_SX = {
    "& > *:not(:last-child)": { borderBottom: `1px solid ${ADMIN_HAIRLINE}` },
} satisfies SxProps<Theme>;

/** One bordered container whose direct children are its rows, a hairline between them. */
export const ROW_LIST_SX = {
    bgcolor: "#fff",
    border: `1px solid ${ADMIN_HAIRLINE}`,
    borderRadius: 4,
    overflow: "hidden",
    minWidth: 0,
    ...ROW_HAIRLINES_SX,
} satisfies SxProps<Theme>;

/** The label around a row's switch: the switch is 24 px tall, the finger gets 40. */
export const SWITCH_TARGET_SX = {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 40,
    minWidth: 48,
    flexShrink: 0,
} satisfies SxProps<Theme>;
