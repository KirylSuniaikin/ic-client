import React, {useState} from "react";
import {Box, CircularProgress, IconButton, TableCell, Tooltip} from "@mui/material";
import {alpha} from "@mui/material/styles";
import ErrorOutlineRoundedIcon from "@mui/icons-material/ErrorOutlineRounded";
import RestartAltRoundedIcon from "@mui/icons-material/RestartAltRounded";
import type {ChannelField, ChannelPerformanceRow as ChannelRow} from "../../types";
import {DecimalCellInput} from "../../../../../shared/components/DecimalCellInput";
import {fmt3} from "../../../../../shared/utils/decimalUtils";
import {BRAND_RED} from "../../../../../shared/utils/theme";
import {CHANNEL_FIELD_LABELS, formatBd, growthOf, shortMonthLabel} from "./businessFormat";
import GrowthBadge from "./GrowthBadge";

type Props = {
    row: ChannelRow;
    field: ChannelField;
    /** The same channel's figure the month before, for the growth line; null when it has none. */
    previous: number | null;
    saving: boolean;
    error: string | null;
    onCommitCell: (row: ChannelRow, field: ChannelField, raw: string) => void;
    onRevert: (row: ChannelRow) => void;
};

/** An overridden cell is tinted so an edited figure never passes for a measured one. */
export const OVERRIDDEN_BG = alpha(BRAND_RED, 0.08);

// The admin's "you can type here" look, as on the inventory count's quantity pill.
const PILL_BG = "rgba(0,0,0,0.06)";

/**
 * The cell's right padding (8px) plus the pill's (6px): where a header or total must end to line up
 * with the figures typed in the pills above it.
 */
export const PILL_TEXT_INSET = "14px";

// The pill fills its fixed-width column and the gutter is always reserved, so a spinner or an
// error glyph appearing never moves a figure or resizes a column under the pointer.
const pillSx = {
    display: "flex",
    alignItems: "center",
    gap: 0.5,
    width: "100%",
    boxSizing: "border-box",
    px: 0.75,
    py: 0.25,
    borderRadius: 2,
} as const;

// A box-shadow, not a border, so focus cannot change the pill's size either.
const FOCUS_RING = `0 0 0 2px ${alpha(BRAND_RED, 0.35)}`;

const gutterSx = {
    flex: "0 0 14px",
    height: 14,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
} as const;

const inputSx = {
    flex: 1,
    minWidth: 0,
    "& .MuiInput-underline:before": {borderBottom: "none"},
    "& .MuiInput-underline:after": {borderBottom: "none"},
    "& .MuiInput-underline:hover:not(.Mui-disabled):before": {borderBottom: "none"},
    "& input": {
        textAlign: "right",
        fontSize: "0.875rem",
        fontWeight: 500,
        fontVariantNumeric: "tabular-nums",
        color: "#3b352c",
        padding: 0,
    },
} as const;

// The whole pill reads as the input, so a click on its padding or status gutter must not be a dead
// spot. preventDefault keeps that mousedown from blurring the input it is about to focus.
function focusPillInput(e: React.MouseEvent<HTMLElement>): void {
    if (e.target instanceof HTMLInputElement) return;
    // The revert button lives in the pill's gutter; pressing it must not pull focus into the input,
    // where the figure would stay frozen on the draft instead of showing the reverted one.
    if (e.target instanceof Element && e.target.closest("button")) return;
    e.preventDefault();
    e.currentTarget.querySelector("input")?.focus();
}

function liveFigure(row: ChannelRow, field: ChannelField): string | null {
    if (field === "orders") return row.generatedOrders === null ? "—" : String(row.generatedOrders);
    if (field === "grossRevenue") return formatBd(row.generatedGrossRevenue);
    // App fees have no source but this table, so there is no "from orders" figure to show.
    return null;
}

function effectiveValue(row: ChannelRow, field: ChannelField): number | null {
    if (field === "orders") return row.effectiveOrders;
    if (field === "grossRevenue") return row.effectiveGrossRevenue;
    return row.effectiveAppFees;
}

function isOverridden(row: ChannelRow, field: ChannelField): boolean {
    if (field === "orders") return row.overrideOrders !== null;
    if (field === "grossRevenue") return row.overrideGrossRevenue !== null;
    return row.overrideAppFees !== null;
}

/**
 * One editable figure: one channel, one month, one field. The channel table is a pivot — months
 * across — so a cell is the unit that has to stay put, not a row.
 *
 * <p>Memoized on its own props, so a save elsewhere — or the PATCH answer replacing a month —
 * leaves it alone. Requires `onCommitCell` and `onRevert` to be stable.
 */
function ChannelCellInner(
    {row, field, previous, saving, error, onCommitCell, onRevert}: Props
): React.JSX.Element {
    const value = effectiveValue(row, field);
    const overridden = isOverridden(row, field);
    // Shown exactly as it is edited: no thousands separators, because the parser reads a comma as
    // the decimal point, so they would have to be stripped on focus and the figure would slide
    // sideways under the caret the moment editing starts.
    const shown = value === null ? "" : field === "orders" ? String(value) : fmt3(value);
    const live = liveFigure(row, field);
    const editedBy = `Edited${row.updatedByName ? ` by ${row.updatedByName}` : ""}`;
    const month = shortMonthLabel(row.period);
    // Held in state rather than styled with :focus-within, which jsdom's selector engine throws on
    // — and a thrown stylesheet match breaks every later test that reads a computed style.
    const [focused, setFocused] = useState<boolean>(false);
    // The app fee is not part of a revert, so only the two figures that come from orders offer it.
    const canRevert = overridden && !saving && !error && field !== "appFees";

    return (
        <TableCell align="right"
                   data-testid={`cell-${field}-${row.channelKey}-${row.period}`}
                   sx={{px: 1, py: 0.5}}>
            <Box
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                onMouseDown={focusPillInput}
                sx={{
                    ...pillSx,
                    backgroundColor: overridden ? OVERRIDDEN_BG : PILL_BG,
                    boxShadow: focused ? FOCUS_RING : "none",
                }}
            >
                <Box sx={gutterSx}>
                    {saving ? (
                        <CircularProgress size={10} aria-label={`Saving ${CHANNEL_FIELD_LABELS[field]}`}/>
                    ) : error ? (
                        <Tooltip title={error} describeChild disableInteractive>
                            <ErrorOutlineRoundedIcon
                                titleAccess={`Not saved: ${CHANNEL_FIELD_LABELS[field]}`}
                                sx={{fontSize: 14, color: BRAND_RED}}
                            />
                        </Tooltip>
                    ) : canRevert ? (
                        <Tooltip title="Revert orders and gross revenue to the figures from orders. The app fee is kept."
                                 disableInteractive>
                            <IconButton
                                size="small"
                                aria-label={`Revert ${row.channelLabel} ${month}`}
                                // Out of the tab order: Tab walks the figures, and a revert is a
                                // deliberate click rather than a stop on the way down a column.
                                tabIndex={-1}
                                onClick={() => onRevert(row)}
                                sx={{p: 0}}
                            >
                                <RestartAltRoundedIcon sx={{fontSize: 14}}/>
                            </IconButton>
                        </Tooltip>
                    ) : null}
                </Box>
                {/* Not on focus: while typing, a tooltip would sit over the cell below — the one
                    Enter is about to move to. */}
                <Tooltip
                    title={overridden ? (live === null ? editedBy : `${editedBy} · from orders: ${live}`) : ""}
                    describeChild
                    disableFocusListener
                    disableInteractive
                >
                    <Box sx={{flex: 1, minWidth: 0, display: "flex"}}>
                        <DecimalCellInput
                            value={shown}
                            placeholder="—"
                            selectOnFocus
                            cancelOnEscape
                            commitOnlyIfEdited
                            onCommit={raw => onCommitCell(row, field, raw)}
                            inputProps={{
                                "aria-label": `${CHANNEL_FIELD_LABELS[field]} ${row.channelLabel} ${month}`,
                                "data-field": field,
                                "data-period": row.period,
                            }}
                            sx={inputSx}
                        />
                    </Box>
                </Tooltip>
            </Box>
            {/* Padded like the pill's text so the growth lines up under the figure, not the gutter. */}
            <Box sx={{pr: 0.75}}>
                <GrowthBadge growth={growthOf(value, previous)}
                             lowerIsBetter={field === "appFees"}
                             testId={`growth-${field}-${row.channelKey}-${row.period}`}/>
            </Box>
        </TableCell>
    );
}

export const ChannelCell = React.memo(ChannelCellInner);
