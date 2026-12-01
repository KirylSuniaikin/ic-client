import {Button, Card, CardHeader, Stack, Typography} from "@mui/material";
import {IManagementResponse} from "../types";
import ReportCardDownload from "../../_shared/components/ReportCardDownload";
import type {StaffRoles} from "../../../auth/types";

export type ReportCardProps = {
    report: IManagementResponse;
    onEditClick: () => void;
    branchId?: string;
    role?: StaffRoles | null;
};

const BRAND = "#E44B4C";

export default function ReportCard({ report, onEditClick, branchId, role }: ReportCardProps) {
    return (
    <Card key={report.id} variant="outlined" sx={{ borderRadius: 4, borderColor: "snow" }}>
        <CardHeader
            title={
                <Typography variant="h6" sx={{ fontWeight: 700 }}>
                    {report.title}
                </Typography>
            }
            subheader={`Total: ${report.finalPrice} BHD`}
            action={
                <Stack direction="row" alignItems="center" gap={0.5}>
                    <ReportCardDownload title={report.title} branchId={branchId ?? null} type="INVENTORY" role={role}/>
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
    )
}