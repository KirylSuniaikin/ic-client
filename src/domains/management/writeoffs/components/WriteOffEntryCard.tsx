import * as React from "react";
import { Box, IconButton, Typography } from "@mui/material";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import { formatBahrainClock, formatBahrainDateTime } from "../../../../shared/utils/timeUtils";
import { formatWriteOffQuantity } from "../writeOffQuantity";
import type { WriteOffTO } from "../types";

type WriteOffEntryCardProps = {
    entry: WriteOffTO;
    /** OWNER sees every entry, so the card has to say when, who and where. */
    showOwnerDetails: boolean;
    onDeleteClick: (entry: WriteOffTO) => void;
};

const TEXT_PRIMARY = "#3b352c";
const TEXT_SECONDARY = "#8a807a";

export function WriteOffEntryCard({ entry, showOwnerDetails, onDeleteClick }: WriteOffEntryCardProps): React.JSX.Element {
    const time = showOwnerDetails
        ? formatBahrainDateTime(entry.recordedAt)
        : formatBahrainClock(entry.recordedAt);

    return (
        <Box
            data-testid={`write-off-card-${entry.id}`}
            sx={{ backgroundColor: "#fff", borderRadius: 4, border: "1px solid #f1eae4", p: 2 }}
        >
            <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1 }}>
                <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Box sx={{ display: "flex", alignItems: "baseline", gap: 1, flexWrap: "wrap" }}>
                        <Typography sx={{ fontWeight: 700, color: TEXT_PRIMARY }}>{entry.itemName}</Typography>
                        <Typography sx={{ fontWeight: 600, color: TEXT_PRIMARY }} data-testid="write-off-card-quantity">
                            {formatWriteOffQuantity(entry.quantity, entry.unit)}
                        </Typography>
                    </Box>
                    <Typography variant="body2" sx={{ color: TEXT_SECONDARY }}>
                        {entry.reasonLabel} · {time ?? "—"}
                    </Typography>
                    {showOwnerDetails && (
                        <Typography variant="body2" sx={{ color: TEXT_SECONDARY }} data-testid="write-off-card-owner-details">
                            {entry.inputerName ?? "—"} · {entry.branchName ?? "—"}
                        </Typography>
                    )}
                    {entry.note && (
                        <Typography variant="body2" sx={{ color: TEXT_PRIMARY, mt: 0.5, overflowWrap: "anywhere" }}>
                            {entry.note}
                        </Typography>
                    )}
                </Box>
                {entry.deletable && (
                    <IconButton
                        aria-label="Delete spoilage entry"
                        size="small"
                        onClick={() => onDeleteClick(entry)}
                        sx={{ color: TEXT_SECONDARY }}
                    >
                        <DeleteOutlineRoundedIcon fontSize="small" />
                    </IconButton>
                )}
            </Box>
        </Box>
    );
}
