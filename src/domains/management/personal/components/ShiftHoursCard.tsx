import { useMemo, useRef, useState } from "react";
import { Alert, Box, Button, Skeleton, Typography } from "@mui/material";
import ScheduleRoundedIcon from "@mui/icons-material/ScheduleRounded";
import { ensureMyCurrentShiftReport, getReports } from "../../../../shared/api/management";
import { logger } from "../../../../shared/utils/logger";
import { BRAND_RED } from "../../../../shared/utils/theme";
import { StaffRoles } from "../../../auth/types";
import type { IBranch } from "../../inventory/types";
import { ShiftTablePopup } from "../../shift/components/ShiftTablePopup";
import { currentShiftMonthPrefix, currentShiftReportTitle } from "../../shift/utils/shiftReportTitle";
import { formatHours, formatMonthName } from "../format";
import { useMyMonthHours } from "../hooks/useMyMonthHours";

type Props = {
    branch: IBranch;
    role: StaffRoles | null;
    staffId: number;
    username: string;
};

type PopupState = { mode: "new" | "edit"; shiftReportId?: number } | null;

// Card chrome from DESIGN.md. Hours only: no target and no progress bar. Owns the shift form it opens.
export default function ShiftHoursCard({ branch, role, staffId, username }: Props): JSX.Element {
    const { hours, loading, error, refresh } = useMyMonthHours(true);
    const [popup, setPopup] = useState<PopupState>(null);
    const [busy, setBusy] = useState<boolean>(false);
    const [startError, setStartError] = useState<string | null>(null);
    // `busy` alone cannot stop a double tap: both taps can land before React re-renders.
    const startInFlight = useRef<boolean>(false);
    // Stable identities: the popup's load effect depends on them, and a fresh object on every render
    // would restart a load that is still in flight.
    const ownScope = useMemo(
        () => (role === StaffRoles.COOK ? { staffId, username } : undefined),
        [role, staffId, username],
    );
    const prefillRow = useMemo(() => ({ staffId }), [staffId]);

    const handleAddShift = async (): Promise<void> => {
        if (startInFlight.current) return;
        startInFlight.current = true;
        setBusy(true);
        setStartError(null);
        try {
            if (role === StaffRoles.COOK) {
                const report = await ensureMyCurrentShiftReport();
                setPopup({ mode: "edit", shiftReportId: report.id });
            } else {
                const reports = await getReports({ branchId: branch.id, reportType: "SHIFT_REPORT" });
                // Manager-created reports use a different title scheme than the cook's shared one
                // ("dec-26-bh-adliya-mo"), so fall back to the earliest report of the month.
                const title = currentShiftReportTitle(branch.branchName);
                const prefix = currentShiftMonthPrefix();
                const current = reports.find(r => r.title === title)
                    ?? reports
                        .filter(r => r.title.toLowerCase().startsWith(prefix))
                        .reduce<typeof reports[number] | undefined>((a, r) => (a === undefined || r.id < a.id ? r : a), undefined);
                setPopup(current ? { mode: "edit", shiftReportId: current.id } : { mode: "new" });
            }
        } catch (err) {
            logger.error("Failed to start this month's shifts:", err);
            setStartError(err instanceof Error && err.message ? err.message : "Failed to start this month's shifts");
        } finally {
            startInFlight.current = false;
            setBusy(false);
        }
    };

    return (
        <Box
            data-testid="shift-hours-card"
            sx={{
                borderRadius: 4, border: "1px solid #f1eae4", bgcolor: "#ffffff",
                boxShadow: "0 2px 12px rgba(0,0,0,0.08)", p: 2,
            }}
        >
            <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
                <Box
                    sx={{
                        width: 48, height: 48, borderRadius: "50%", bgcolor: "#FCE9E9", color: BRAND_RED,
                        display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
                    }}
                >
                    <ScheduleRoundedIcon />
                </Box>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                    {hours === null && error === null && loading && (
                        <Box data-testid="shift-hours-skeleton">
                            <Skeleton variant="text" width="50%" />
                            <Skeleton variant="text" width="40%" height={36} />
                        </Box>
                    )}
                    {error !== null && (
                        <Box>
                            <Typography variant="body2" sx={{ color: "#8a807a" }}>Shifts</Typography>
                            <Typography role="alert" variant="body2" color="error">
                                {`Could not load your hours: ${error}`}
                            </Typography>
                        </Box>
                    )}
                    {hours !== null && error === null && (
                        <Box>
                            <Typography variant="body2" sx={{ color: "#8a807a" }}>
                                {`Shifts · ${formatMonthName(hours.periodStart.slice(0, 7))}`}
                            </Typography>
                            <Typography sx={{ color: "#3b352c", fontWeight: 800, fontSize: "1.5rem", lineHeight: 1.2 }}>
                                {formatHours(hours.totalHours)}
                            </Typography>
                        </Box>
                    )}
                </Box>
            </Box>
            {startError !== null && (
                <Alert severity="error" onClose={() => setStartError(null)} sx={{ mt: 1.5, borderRadius: 3 }}>
                    {startError}
                </Alert>
            )}
            <Button
                fullWidth
                variant="contained"
                disableElevation
                disabled={busy}
                onClick={() => { void handleAddShift(); }}
                sx={{ mt: 1.5, borderRadius: 3, textTransform: "none", fontWeight: 700, bgcolor: BRAND_RED, "&:hover": { bgcolor: "#c93d3e" } }}
            >
                {busy ? "Opening…" : "Add shift"}
            </Button>
            <ShiftTablePopup
                open={popup !== null}
                mode={popup?.mode ?? "new"}
                shiftReportId={popup?.shiftReportId}
                branch={branch}
                ownScope={ownScope}
                prefillRow={prefillRow}
                onSaved={refresh}
                onClose={() => setPopup(null)}
            />
        </Box>
    );
}
