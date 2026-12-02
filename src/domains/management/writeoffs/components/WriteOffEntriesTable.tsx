import * as React from "react";
import { IconButton, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow } from "@mui/material";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import { formatBahrainClock } from "../../../../shared/utils/timeUtils";
import { formatWriteOffQuantity } from "../writeOffQuantity";
import type { WriteOffTO } from "../types";

type WriteOffEntriesTableProps = {
    entries: WriteOffTO[];
    onDeleteClick: (entry: WriteOffTO) => void;
};

/** A cook's own entries for today: a plain table, no per-staff cards and no BD values. */
export function WriteOffEntriesTable({ entries, onDeleteClick }: WriteOffEntriesTableProps): React.JSX.Element {
    return (
        <TableContainer component={Paper} variant="outlined" sx={{ borderRadius: 3 }}>
            <Table size="small" aria-label="Spoilage entries">
                <TableHead>
                    <TableRow>
                        <TableCell>Item</TableCell>
                        <TableCell>Quantity</TableCell>
                        <TableCell>Reason</TableCell>
                        <TableCell>Time</TableCell>
                        <TableCell padding="checkbox" />
                    </TableRow>
                </TableHead>
                <TableBody>
                    {entries.map(entry => (
                        <TableRow key={entry.id} data-testid={`write-off-row-${entry.id}`}>
                            <TableCell>{entry.itemName}</TableCell>
                            <TableCell>{formatWriteOffQuantity(entry.quantity, entry.unit)}</TableCell>
                            <TableCell>{entry.reasonLabel}</TableCell>
                            <TableCell>{formatBahrainClock(entry.recordedAt) ?? "—"}</TableCell>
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
