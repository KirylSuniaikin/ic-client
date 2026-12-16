import {BaseShiftResponse} from "../types";
import {Typography} from "@mui/material";
import {ReportListCard} from "../../_shared/components/ReportListCard";

type Props = {
    report: BaseShiftResponse
    onEditClick: (shift: BaseShiftResponse) => void
}

export function ShiftCard({report, onEditClick}: Props) {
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
        />
    )
}
