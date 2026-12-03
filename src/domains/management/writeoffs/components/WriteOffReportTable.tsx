import * as React from "react";
import { IconButton, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from "@mui/material";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import { formatBahrainDateTime } from "../../../../shared/utils/timeUtils";
import { formatWriteOffQuantity } from "../writeOffQuantity";
import type { WriteOffTO } from "../types";

type WriteOffReportTableProps = {
    entries: WriteOffTO[];
    /** Shop entries are everyone's, so they need to say who recorded them. */
    showWho: boolean;
    onDeleteClick: (entry: WriteOffTO) => void;
};

/** The entries of one report card. Scrolls sideways inside its own box rather than widening the page on a phone. */
export function WriteOffReportTable({ entries, showWho, onDeleteClick }: WriteOffReportTableProps): React.JSX.Element {
    if (entries.length === 0) {
        return <Typography variant="body2" color="text.secondary">No entries</Typography>;
    }

    return (
        <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 3, overflowX: "auto" }}>
            <Table size="small" aria-label="Spoilage entries">
                <TableHead>
                    <TableRow>
                        <TableCell>Item</TableCell>
                        <TableCell>Quantity</TableCell>
                        <TableCell>Reason</TableCell>
                        {showWho && <TableCell>Who</TableCell>}
                        <TableCell>Date/time</TableCell>
                        <TableCell padding="checkbox" />
                    </TableRow>
                </TableHead>
                <TableBody>
                    {entries.map(entry => (
                        <TableRow key={entry.id} data-testid={`write-off-row-${entry.id}`}>
                            <TableCell>{entry.itemName}</TableCell>
                            <TableCell sx={{ whiteSpace: "nowrap" }}>{formatWriteOffQuantity(entry.quantity, entry.unit)}</TableCell>
                            <TableCell>{entry.reasonLabel}</TableCell>
                            {showWho && <TableCell>{entry.inputerName ?? "—"}</TableCell>}
                            <TableCell sx={{ whiteSpace: "nowrap" }}>{formatBahrainDateTime(entry.recordedAt) ?? "—"}</TableCell>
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
            </Table>
        </TableContainer>
    );
}
