import * as React from "react";
import { Card, CardHeader } from "@mui/material";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import CardDownloadButton from "../../_shared/components/CardDownloadButton";
import { downloadBusinessSheet } from "../../../../shared/api/management";
import type { WriteOffMonth } from "../writeOffMonths";

type WriteOffMonthCardProps = {
    month: WriteOffMonth;
    onOpen: (month: WriteOffMonth) => void;
    /** OWNER only: the export endpoint refuses everyone else. */
    canDownload: boolean;
};

/** One existing month of spoilage, shaped like a purchase report card: tap to open, download icon on the card. */
export function WriteOffMonthCard({ month, onOpen, canDownload }: WriteOffMonthCardProps): React.JSX.Element {
    return (
        <Card
            variant="outlined"
            data-testid={`write-off-month-${month.yearMonth}`}
            onClick={() => onOpen(month)}
            sx={{ borderRadius: 4, borderColor: "divider", cursor: "pointer" }}
        >
            <CardHeader
                title={month.title}
                titleTypographyProps={{ variant: "h6", sx: { fontWeight: 700 } }}
                action={
                    <>
                        {canDownload && (
                            <CardDownloadButton
                                cardName={month.title}
                                onDownload={() => downloadBusinessSheet(month.yearMonth, month.yearMonth, ["WRITE_OFFS"])}
                            />
                        )}
                        <ChevronRightRoundedIcon sx={{ color: "text.disabled", verticalAlign: "middle" }} />
                    </>
                }
                sx={{ alignItems: "center", "& .MuiCardHeader-action": { alignSelf: "center", m: 0 } }}
            />
        </Card>
    );
}
