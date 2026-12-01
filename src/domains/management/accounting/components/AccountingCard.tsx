import { AccountingReportSummary } from "../types";
import ReportCardDownload from "../../_shared/components/ReportCardDownload";
import type { StaffRoles } from "../../../auth/types";
import { Button, Card, CardHeader, Stack, Typography } from "@mui/material";

const BRAND = "#E44B4C";

export type AccountingCardProps = {
    report: AccountingReportSummary;
    onEditClick: () => void;
    branchId?: string;
    role?: StaffRoles | null;
};

export function AccountingCard({ report, onEditClick, branchId, role }: AccountingCardProps): JSX.Element {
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
        <Card key={report.id} variant="outlined" sx={{ borderRadius: 4, borderColor: "snow" }}>
            <CardHeader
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
                action={
                    <Stack direction="row" alignItems="center" gap={0.5}>
                        <ReportCardDownload title={report.title} branchId={branchId ?? null} type="ACCOUNTING" role={role}/>
                        <Button
                            size="small"
                            variant="outlined"
                            onClick={() => onEditClick()}
                            sx={{
                                borderRadius: 4,
                                borderWidth: 1,
                                textTransform: "none",
                                fontWeight: 700,
                                px: 2,
                                borderColor: BRAND,
                                color: BRAND,
                                "&:hover": { borderColor: BRAND, backgroundColor: `${BRAND}14` },
                            }}
                        >
                            Edit
                        </Button>
                    </Stack>
                }
                sx={{
                    alignItems: "center",
                    "& .MuiCardHeader-action": { alignSelf: "center" },
                }}
            />
        </Card>
    );
}
