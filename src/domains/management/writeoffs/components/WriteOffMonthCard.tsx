import * as React from "react";
import { IconButton, Typography } from "@mui/material";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import CardDownloadButton from "../../_shared/components/CardDownloadButton";
import { ReportListCard } from "../../_shared/components/ReportListCard";
import { downloadBusinessSheet } from "../../../../shared/api/management";
import { formatBd } from "../../statistics/components/business/businessFormat";
import type { WriteOffMonth } from "../writeOffMonths";

type WriteOffMonthCardProps = {
    month: WriteOffMonth;
    onOpen: (month: WriteOffMonth) => void;
    /** OWNER only: the export endpoint refuses everyone else. */
    canDownload: boolean;
    /** Asked for from the bin icon, shown only on an empty report the caller may delete. */
    onDelete: (month: WriteOffMonth) => void;
};

/**
 * One spoilage report, shaped like the other report cards: the whole card opens it,
 * download icon on the card. Titled with the report's name (dec-26-bh-al-hidd). The report's total
 * at cost sits beside it when the caller may see money.
 */
export function WriteOffMonthCard({ month, onOpen, canDownload, onDelete }: WriteOffMonthCardProps): React.JSX.Element {
    return (
        <ReportListCard
            name={month.title}
            onOpen={() => onOpen(month)}
            testId={`write-off-month-${month.ref}`}
            title={
                <Typography variant="h6" noWrap sx={{ fontWeight: 700 }}>
                    {month.title}
                </Typography>
            }
            actions={
                <>
                    {month.total !== null && (
                        <Typography
                            component="span"
                            data-testid={`write-off-card-total-${month.ref}`}
                            sx={{ fontWeight: 700, mr: 1, whiteSpace: "nowrap" }}
                        >
                            {formatBd(month.total)} BD
                        </Typography>
                    )}
                    {month.deletableId !== null && (
                        <IconButton
                            size="small"
                            aria-label={`Delete ${month.title}`}
                            onClick={e => { e.stopPropagation(); onDelete(month); }}
                        >
                            <DeleteOutlineRoundedIcon fontSize="small" />
                        </IconButton>
                    )}
                    {canDownload && (
                        <CardDownloadButton
                            cardName={month.title}
                            onDownload={() => downloadBusinessSheet(month.yearMonth, month.yearMonth, ["WRITE_OFFS"])}
                        />
                    )}
                </>
            }
        />
    );
}
