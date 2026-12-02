import * as React from "react";
import { Box, Chip, Stack, Typography } from "@mui/material";
import CollapsibleCard from "../../statistics/components/business/CollapsibleCard";
import { formatBd } from "../../statistics/components/business/businessFormat";
import { WriteOffEntryCard } from "./WriteOffEntryCard";
import type { WriteOffStaffGroupTO, WriteOffTO } from "../types";

type WriteOffStaffGroupCardProps = {
    group: WriteOffStaffGroupTO;
    onDeleteClick: (entry: WriteOffTO) => void;
    defaultExpanded?: boolean;
};

const TEXT_SECONDARY = "#8a807a";

function entryCountLabel(count: number): string {
    return count === 1 ? "1 entry" : `${count} entries`;
}

/**
 * One staff member in the manager view: name, entry count and period totals in the header, the
 * entries behind the expand. Reuses the Business tab's CollapsibleCard so the collapse behaves the
 * same everywhere; the totals go in its always-visible `badge` slot because a manager scans the
 * headers for who ate or binned the most — hiding them once a card is open would lose the comparison.
 */
export function WriteOffStaffGroupCard({ group, onDeleteClick, defaultExpanded = false }: WriteOffStaffGroupCardProps): React.JSX.Element {
    const name = group.name ?? "Unknown";
    const testKey = group.staffId ?? `name-${name}`;

    return (
        <Box data-testid={`write-off-staff-group-${testKey}`}>
            <CollapsibleCard
                title={name}
                defaultExpanded={defaultExpanded}
                badge={
                    <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
                        <Typography variant="body2" sx={{ color: TEXT_SECONDARY }} data-testid="write-off-staff-group-summary">
                            {entryCountLabel(group.entryCount)} · Total {formatBd(group.totalCost)} BD · Staff food {formatBd(group.staffFoodCost)} BD
                        </Typography>
                        {group.uncostedLines > 0 && (
                            <Chip
                                size="small"
                                color="warning"
                                variant="outlined"
                                label={`${group.uncostedLines} uncosted`}
                            />
                        )}
                    </Stack>
                }
            >
                <Stack gap={1.5}>
                    {group.entries.map(entry => (
                        <WriteOffEntryCard
                            key={entry.id}
                            entry={entry}
                            showOwnerDetails
                            onDeleteClick={onDeleteClick}
                        />
                    ))}
                </Stack>
            </CollapsibleCard>
        </Box>
    );
}
