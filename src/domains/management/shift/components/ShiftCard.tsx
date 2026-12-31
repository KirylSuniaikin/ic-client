import {BaseShiftResponse} from "../types";
import {Typography} from "@mui/material";
import {ReportDeleteButton} from "../../_shared/components/ReportDeleteButton";
import {ReportListCard} from "../../_shared/components/ReportListCard";

type Props = {
    report: BaseShiftResponse
    onEditClick: (shift: BaseShiftResponse) => void
    /** Given only to a caller who may delete the report: puts the bin on the card. */
    onDelete?: () => void
}

export function ShiftCard({report, onEditClick, onDelete}: Props) {
    return (
        <ReportListCard
            name={report.title}
            onOpen={() => onEditClick(report)}
            testId={`shift-card-${report.id}`}
            title={
                <Typography variant="h6" sx={{ fontWeight: 700 }}>
                    {report.title}
                </Typography>
            }
            subheader={"Total: " + report.totalHours.toFixed(3) + " hrs"}
            actions={onDelete ? <ReportDeleteButton name={report.title} onDelete={onDelete}/> : undefined}
        />
    )
}
