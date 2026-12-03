import * as React from "react";
import { Box, Chip } from "@mui/material";
import CollapsibleCard from "../../statistics/components/business/CollapsibleCard";
import { formatBd } from "../../statistics/components/business/businessFormat";
import { WriteOffReportTable } from "./WriteOffReportTable";
import type { WriteOffReportGroupTO, WriteOffTO } from "../types";

type WriteOffReportGroupCardProps = {
    name: string;
    group: WriteOffReportGroupTO;
    testId: string;
    showWho?: boolean;
    defaultExpanded?: boolean;
    onDeleteClick: (entry: WriteOffTO) => void;
};

function entryCountLabel(count: number): string {
    return count === 1 ? "1 entry" : `${count} entries`;
}

/**
 * One card of a month report: name + amount in the header, the entries table behind the expand.
 * A null total means the caller is below MANAGER, who never sees BD — the count stands in for it.
 */
export function WriteOffReportGroupCard({
    name, group, testId, showWho = false, defaultExpanded = false, onDeleteClick,
}: WriteOffReportGroupCardProps): React.JSX.Element {
    const figure = group.totalCost !== null ? `${formatBd(group.totalCost)} BD` : entryCountLabel(group.entryCount);

    return (
        <Box data-testid={testId}>
            <CollapsibleCard
                title={`${name} · ${figure}`}
                defaultExpanded={defaultExpanded}
                badge={group.uncostedLines > 0 ? (
                    <Chip size="small" color="warning" variant="outlined" label={`${group.uncostedLines} uncosted`} />
                ) : undefined}
            >
                <WriteOffReportTable entries={group.entries} showWho={showWho} onDeleteClick={onDeleteClick} />
            </CollapsibleCard>
        </Box>
    );
}
