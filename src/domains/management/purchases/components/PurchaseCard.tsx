import {BasePurchaseResponse} from "../types";
import {Chip, Stack, Typography} from "@mui/material";
import dayjs from "dayjs";
import ReportCardDownload from "../../_shared/components/ReportCardDownload";
import {ReportDeleteButton} from "../../_shared/components/ReportDeleteButton";
import {ReportListCard} from "../../_shared/components/ReportListCard";
import type {StaffRoles} from "../../../auth/types";

export type PurchaseCardProps = {
    report: BasePurchaseResponse;
    onEditClick: () => void;
    branchId?: string;
    role?: StaffRoles | null;
    /** Given only to a caller who may delete the report: puts the bin on the card. */
    onDelete?: () => void;
};

export function PurchaseCard({ report, onEditClick, branchId, role, onDelete }: PurchaseCardProps) {
    const unpaidCount = report.unpaidCount ?? 0;

    const created = report.createdAt ? dayjs(report.createdAt) : null;
    const createdLabel = created && created.isValid() ? created.format("DD.MM.YYYY") : null;

    return (
        <ReportListCard
            name={report.title}
            onOpen={onEditClick}
            testId={`purchase-card-${report.id}`}
            title={
                <Stack direction="row" alignItems="center" gap={1} sx={{ minWidth: 0 }}>
                    <Typography variant="h6" sx={{ fontWeight: 700, minWidth: 0 }}>
                        {report.title}
                    </Typography>
                    {/* Nothing is rendered at zero — a permanent "Unpaid 0" would train
                        everyone to stop reading the badge. */}
                    {unpaidCount > 0 && (
                        <Chip
                            size="small"
                            color="warning"
                            variant="outlined"
                            data-testid={`unpaid-badge-${report.id}`}
                            label={`Unpaid ${unpaidCount} · ${Number(report.unpaidAmount ?? 0).toFixed(3)}`}
                            sx={{ fontWeight: 700, flexShrink: 0 }}
                        />
                    )}
                </Stack>
            }
            subheader={
                // 3dp, because the unpaid chip directly above it is 3dp — two different
                // precisions on one card read as two different kinds of number.
                <Stack direction="row" alignItems="baseline" gap={1} sx={{ minWidth: 0 }}>
                    <Typography variant="body2" sx={{ fontWeight: 700, color: "text.primary" }}>
                        {Number(report.finalPrice ?? 0).toFixed(3)} BHD
                    </Typography>
                    {createdLabel && (
                        <Typography variant="caption" color="text.secondary">
                            {createdLabel}
                        </Typography>
                    )}
                </Stack>
            }
            actions={
                <>
                    {onDelete && <ReportDeleteButton name={report.title} onDelete={onDelete}/>}
                    <ReportCardDownload title={report.title} branchId={branchId ?? null} type="PURCHASE" role={role}/>
                </>
            }
        />
    )
}