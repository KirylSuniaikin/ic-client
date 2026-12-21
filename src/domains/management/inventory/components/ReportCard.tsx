import {Typography} from "@mui/material";
import {IManagementResponse} from "../types";
import ReportCardDownload from "../../_shared/components/ReportCardDownload";
import {ReportListCard} from "../../_shared/components/ReportListCard";
import type {StaffRoles} from "../../../auth/types";

export type ReportCardProps = {
    report: IManagementResponse;
    onEditClick: () => void;
    branchId?: string;
    role?: StaffRoles | null;
};

export default function ReportCard({ report, onEditClick, branchId, role }: ReportCardProps) {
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
            actions={<ReportCardDownload title={report.title} branchId={branchId ?? null} type="INVENTORY" role={role}/>}
        />
    )
}
