import { AccountingReportSummary } from "../types";
import ReportCardDownload from "../../_shared/components/ReportCardDownload";
import { ReportDeleteButton } from "../../_shared/components/ReportDeleteButton";
import { ReportListCard } from "../../_shared/components/ReportListCard";
import type { StaffRoles } from "../../../auth/types";
import { Stack, Typography } from "@mui/material";

export type AccountingCardProps = {
    report: AccountingReportSummary;
    onEditClick: () => void;
    branchId?: string;
    role?: StaffRoles | null;
    /** Given only to a caller who may delete the report: puts the bin on the card. */
    onDelete?: () => void;
};

export function AccountingCard({ report, onEditClick, branchId, role, onDelete }: AccountingCardProps): JSX.Element {
    // What an owner wants off this card is where the month started, not when somebody pressed
    // "create" — the creation date is an audit detail nobody reads. The server sends startBalance
    // only to an OWNER, and only reports created since the column exists have one, so a null here
    // means either "not yours to see" or "never recorded"; both fall back to the date rather than
    // to a zero, which would be a claim.
    const created = new Date(report.createdAt).toLocaleDateString();
    const subtitle = report.startBalance !== null
        ? `Opening balance: ${report.startBalance} BHD`
        : created;

    return (
        <ReportListCard
            name={report.title}
            onOpen={onEditClick}
            testId={`accounting-card-${report.id}`}
            title={
                <Typography variant="h6" sx={{ fontWeight: 700 }}>
                    {report.title}
                </Typography>
            }
            subheader={
                <Stack direction="column" gap={0.25}>
                    <Typography variant="body2" color="text.secondary">
                        {subtitle}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                        Income: {report.totalIncome} BHD · Expense: {report.totalExpense} BHD
                    </Typography>
                </Stack>
            }
            actions={
                <>
                    {onDelete && <ReportDeleteButton name={report.title} onDelete={onDelete} />}
                    <ReportCardDownload title={report.title} branchId={branchId ?? null} type="ACCOUNTING" role={role}/>
                </>
            }
        />
    );
}
