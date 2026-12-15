import * as React from "react";
import { Typography } from "@mui/material";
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
};

/**
 * One existing month of spoilage, shaped like the other report cards: the whole card opens it,
 * download icon on the card. Titled with the report's name (dec-26-bh-al-hidd). The month's total
 * at cost sits beside it when the caller may see money.
 */
export function WriteOffMonthCard({ month, onOpen, canDownload }: WriteOffMonthCardProps): React.JSX.Element {
    return (
        <ReportListCard
            name={month.title}
            onOpen={() => onOpen(month)}
            testId={`write-off-month-${month.yearMonth}`}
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
                            data-testid={`write-off-card-total-${month.yearMonth}`}
                            sx={{ fontWeight: 700, mr: 1, whiteSpace: "nowrap" }}
                        >
                            {formatBd(month.total)} BD
                        </Typography>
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
