import {Typography} from "@mui/material";
import {IManagementResponse} from "../types";
import ReportCardDownload from "../../_shared/components/ReportCardDownload";
import {ReportDeleteButton} from "../../_shared/components/ReportDeleteButton";
import {ReportListCard} from "../../_shared/components/ReportListCard";
import type {StaffRoles} from "../../../auth/types";

export type ReportCardProps = {
    report: IManagementResponse;
    onEditClick: () => void;
    branchId?: string;
    role?: StaffRoles | null;
    /** Given only to a caller who may delete the report: puts the bin on the card. */
    onDelete?: () => void;
};

export default function ReportCard({ report, onEditClick, branchId, role, onDelete }: ReportCardProps) {
    return (
        <ReportListCard
            name={report.title}
            onOpen={onEditClick}
            testId={`inventory-card-${report.id}`}
            title={
                <Typography variant="h6" sx={{ fontWeight: 700 }}>
                    {report.title}
                </Typography>
            }
            subheader={`Total: ${report.finalPrice} BHD`}
            actions={
                <>
                    {onDelete && <ReportDeleteButton name={report.title} onDelete={onDelete}/>}
                    <ReportCardDownload title={report.title} branchId={branchId ?? null} type="INVENTORY" role={role}/>
                </>
            }
        />
    )
}
