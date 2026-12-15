import * as React from "react";
import {
    IconButton, Paper, Table, TableBody, TableCell, TableContainer, TableFooter, TableHead, TableRow, Typography,
} from "@mui/material";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import { formatBahrainDateTime } from "../../../../shared/utils/timeUtils";
import { formatBd } from "../../statistics/components/business/businessFormat";
import { formatWriteOffQuantity } from "../writeOffQuantity";
import {
    TABLE_BIN_SX, TABLE_CONTAINER_SX, TABLE_HEADER_CELL_SX, TABLE_MONEY_SX, TABLE_ROW_SX, TABLE_TOTAL_CELL_SX,
} from "../../_shared/components/tableChrome";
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

const NOWRAP = { whiteSpace: "nowrap" } as const;

/**
 * One month's spoilage entries as a single table in the sheet's column order, already filtered, in
 * the purchases table's look (see tableChrome). Scrolls sideways inside its own box rather than
 * widening the page on a phone.
 */
export function WriteOffReportTable({ rows, summary, showMoney, filtered, onDeleteClick }: WriteOffReportTableProps): React.JSX.Element {
    if (rows.length === 0) {
        return <Typography variant="body2" color="text.secondary" data-testid="write-off-empty">{filtered ? "No entries match the filters" : "No entries"}</Typography>;
    }

    return (
        <TableContainer component={Paper} elevation={0} sx={TABLE_CONTAINER_SX}>
            <Table size="small" stickyHeader aria-label="Spoilage entries" sx={{ "& td": { fontSize: "0.875rem" } }}>
                <TableHead>
                    <TableRow>
                        <TableCell sx={TABLE_HEADER_CELL_SX}>Item</TableCell>
                        <TableCell sx={TABLE_HEADER_CELL_SX}>Weight/Unit</TableCell>
                        <TableCell sx={TABLE_HEADER_CELL_SX}>Reason</TableCell>
                        <TableCell sx={TABLE_HEADER_CELL_SX}>Inputer name</TableCell>
                        <TableCell sx={TABLE_HEADER_CELL_SX}>Date</TableCell>
                        {showMoney && <TableCell align="right" sx={TABLE_HEADER_CELL_SX}>Cost (BD)</TableCell>}
                        <TableCell padding="checkbox" sx={TABLE_HEADER_CELL_SX} />
                    </TableRow>
                </TableHead>
                <TableBody>
                    {rows.map(({ entry, inputerName, cost }) => (
                        <TableRow key={entry.id} data-testid={`write-off-row-${entry.id}`} sx={TABLE_ROW_SX}>
                            <TableCell sx={{ fontWeight: 600 }}>{entry.itemName}</TableCell>
                            <TableCell sx={{ ...NOWRAP, fontVariantNumeric: "tabular-nums" }}>{formatWriteOffQuantity(entry.quantity, entry.unit)}</TableCell>
                            <TableCell>{entry.reasonLabel}</TableCell>
                            <TableCell>
                                {inputerName}
                                {entry.recordedByName && entry.recordedByName !== inputerName && (
                                    <Typography
                                        variant="caption"
                                        component="div"
                                        color="text.secondary"
                                        data-testid={`write-off-recorded-by-${entry.id}`}
                                    >
                                        by {entry.recordedByName}
                                    </Typography>
                                )}
                            </TableCell>
                            <TableCell sx={{ ...NOWRAP, color: "text.secondary" }}>{formatBahrainDateTime(entry.recordedAt) ?? "—"}</TableCell>
                            {showMoney && (
                                <TableCell align="right" sx={TABLE_MONEY_SX}>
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
                                        sx={TABLE_BIN_SX}
                                    >
                                        <DeleteOutlineIcon fontSize="small" />
                                    </IconButton>
                                )}
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
                {showMoney && (
                    <TableFooter>
                        <TableRow data-testid="write-off-total-row">
                            <TableCell colSpan={5} sx={TABLE_TOTAL_CELL_SX}>
                                Total
                            </TableCell>
                            <TableCell align="right" sx={TABLE_TOTAL_CELL_SX}>
                                {formatBd(summary.totalCost)}
                            </TableCell>
                            <TableCell padding="checkbox" sx={TABLE_TOTAL_CELL_SX} />
                        </TableRow>
                    </TableFooter>
                )}
            </Table>
        </TableContainer>
    );
}
