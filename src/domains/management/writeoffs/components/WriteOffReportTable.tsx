import * as React from "react";
import {
    IconButton, Paper, Table, TableBody, TableCell, TableContainer, TableFooter, TableHead, TableRow, Typography,
} from "@mui/material";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import { formatBahrainDateTime } from "../../../../shared/utils/timeUtils";
import { formatBd } from "../../statistics/components/business/businessFormat";
import { formatWriteOffQuantity } from "../writeOffQuantity";
import type { WriteOffReportRow, WriteOffRowsSummary } from "../writeOffReportRows";
import type { WriteOffTO } from "../types";

type WriteOffReportTableProps = {
    rows: WriteOffReportRow[];
    summary: WriteOffRowsSummary;
    /** MANAGER and above: adds the Cost column and the total row. */
    showMoney: boolean;
    /** True when a filter is set, so an empty table says why. */
    filtered: boolean;
    onDeleteClick: (entry: WriteOffTO) => void;
};

/**
 * One month's spoilage entries as a single table in the sheet's column order, already filtered.
 * Scrolls sideways inside its own box rather than widening the page on a phone.
 */
export function WriteOffReportTable({ rows, summary, showMoney, filtered, onDeleteClick }: WriteOffReportTableProps): React.JSX.Element {
    if (rows.length === 0) {
        return <Typography variant="body2" color="text.secondary" data-testid="write-off-empty">{filtered ? "No entries match the filters" : "No entries"}</Typography>;
    }

    return (
        <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 3, overflowX: "auto" }}>
            <Table size="small" stickyHeader aria-label="Spoilage entries">
                <TableHead>
                    <TableRow>
                        <TableCell>Item</TableCell>
                        <TableCell>Weight/Unit</TableCell>
                        <TableCell>Reason</TableCell>
                        <TableCell>Inputer name</TableCell>
                        <TableCell>Date</TableCell>
                        {showMoney && <TableCell align="right">Cost (BD)</TableCell>}
                        <TableCell padding="checkbox" />
                    </TableRow>
                </TableHead>
                <TableBody>
                    {rows.map(({ entry, inputerName, cost }) => (
                        <TableRow key={entry.id} hover data-testid={`write-off-row-${entry.id}`}>
                            <TableCell>{entry.itemName}</TableCell>
                            <TableCell sx={{ whiteSpace: "nowrap" }}>{formatWriteOffQuantity(entry.quantity, entry.unit)}</TableCell>
                            <TableCell>{entry.reasonLabel}</TableCell>
                            <TableCell>{inputerName}</TableCell>
                            <TableCell sx={{ whiteSpace: "nowrap" }}>{formatBahrainDateTime(entry.recordedAt) ?? "—"}</TableCell>
                            {showMoney && (
                                <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                                    {cost !== null ? formatBd(cost) : (
                                        <Typography component="span" variant="caption" color="warning.main">uncosted</Typography>
                                    )}
                                </TableCell>
                            )}
                            <TableCell padding="checkbox">
                                {entry.deletable && (
                                    <IconButton
                                        aria-label="Delete spoilage entry"
                                        size="small"
                                        onClick={() => onDeleteClick(entry)}
                                    >
                                        <DeleteOutlineRoundedIcon fontSize="small" />
                                    </IconButton>
                                )}
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
                {showMoney && (
                    <TableFooter>
                        <TableRow data-testid="write-off-total-row">
                            <TableCell colSpan={5} sx={{ fontWeight: 700, color: "text.primary", fontSize: "0.875rem" }}>
                                Total
                            </TableCell>
                            <TableCell align="right" sx={{ fontWeight: 700, color: "text.primary", fontSize: "0.875rem", whiteSpace: "nowrap" }}>
                                {formatBd(summary.totalCost)}
                            </TableCell>
                            <TableCell padding="checkbox" />
                        </TableRow>
                    </TableFooter>
                )}
            </Table>
        </TableContainer>
    );
}
