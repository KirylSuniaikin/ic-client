import { logger } from "../../../../shared/utils/logger";
import React, {useEffect, useState} from "react";
import {IBranch} from "../../inventory/types";
import {StaffRoles} from "../../../auth/types";
import {BaseShiftResponse} from "../types";
import {deleteReport, ensureMyCurrentShiftReport, getMyShiftReports, getReports} from "../../../../shared/api/management";
import {Alert, Box, Button, Container, Dialog, Stack, Typography} from "@mui/material";
import {LoadingIndicator} from "../../../../shared/components/LoadingIndicator";
import {ShiftCard} from "./ShiftCard";
import {ShiftTablePopup} from "./ShiftTablePopup";
import type {OwnShiftScope} from "./ShiftTablePopup";
import {ManagementTopBar} from "../../_shared/components/ManagementTopBar";
import {BranchSelectorComponent} from "../../_shared/components/BranchSelectorComponent";
import {useBranchScope} from "../../_shared/hooks/useBranchScope";
import {AddButton, AddFab, ADD_FAB_CLEARANCE} from "../../_shared/components/AddFab";
import {ConfirmNewReportSheet} from "../../_shared/components/ConfirmNewReportSheet";
import {ConfirmDeleteReportSheet} from "../../_shared/components/ConfirmDeleteReportSheet";
import {useNewReportGuard} from "../../_shared/hooks/useNewReportGuard";
import {useReportDelete} from "../../_shared/hooks/useReportDelete";
import {currentReportMonth, isReportOfMonth} from "../../_shared/utils/reportMonth";

type Props = {
    open: boolean;
    onClose: () => void;
    branch: IBranch;
    role?: StaffRoles | null;
    // Set only for a COOK's personal account: own rows, no branch switching, no manager actions.
    ownScope?: OwnShiftScope;
    /** YYYY-MM-DD from a "shifts missing" alert: opens that month's report once the list loads. */
    openMonthOf?: string;
}

// Noon in Bahrain, so the date's month is the same whatever the phone's time zone.
function reportMonthOfDate(date: string): ReturnType<typeof currentReportMonth> {
    return currentReportMonth(new Date(`${date}T12:00:00+03:00`));
}

export function ShiftHomePage({ open, onClose, branch, role, ownScope, openMonthOf }: Props) {
    const {branches, branch: scopedBranch, setBranch: setScopedBranch, canSwitch} = useBranchScope(branch);
    const [shiftReports, setShiftReports] = useState<BaseShiftResponse[]>([]);
    const [hasCurrentReport, setHasCurrentReport] = useState(false);
    const [starting, setStarting] = useState(false);
    const [startError, setStartError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [shiftTableOpen, setShiftTableOpen] = useState<{
        open: boolean,
        mode: "new" | "edit";
        shiftReportId?: number;
    }>({
        open: false,
        mode: "new",
    });

    function upsertReport(list: BaseShiftResponse[], next: BaseShiftResponse): BaseShiftResponse[] {
        const idx = list.findIndex(r => r.id === next.id);
        if (idx === -1) return [next, ...list];
        const copy = list.slice();
        copy[idx] = next;
        return copy;
    }

    useEffect(() => {
        let alive = true;
        (async () => {
            setLoading(true);
            setError(null);
            try{
                if (ownScope) {
                    const mine = await getMyShiftReports();
                    if (alive) {
                        setShiftReports(mine.map(r => ({id: r.id, title: r.title, branchNo: r.branchNo, totalHours: r.myTotalHours})));
                        setHasCurrentReport(mine.some(r => r.current));
                    }
                } else {
                    const [baseShiftResponse] = await Promise.all([
                        getReports({ branchId: scopedBranch.id.toString(), reportType: 'SHIFT_REPORT' }),
                    ]);
                    if (alive) {
                        setShiftReports(baseShiftResponse);
                    }
                }
            }
            catch (e: unknown) {
                const msg = e instanceof Error ? e.message : "Failed to load";
                if (alive) setError(msg);
                logger.error(msg);
            }
            finally {
                if (alive) setLoading(false);
            }
        })();
        return () => {alive = false;};
    }, [scopedBranch, ownScope]);

    function handleCreateShiftReportClick() {
        setShiftTableOpen({open: true, mode: "new"});
    }

    const reportMonth = currentReportMonth();
    const newReportGuard = useNewReportGuard({
        reports: shiftReports,
        loading,
        isCurrentMonth: r => isReportOfMonth(r.title, reportMonth),
        monthLabel: reportMonth.label,
        getTitle: r => r.title,
        reportTypeLabel: "shift",
        onCreate: handleCreateShiftReportClick,
    });

    // OWNER only, like DELETE /api/reports/{id} behind it; never in a personal account's own list.
    const canDelete = role === StaffRoles.OWNER && ownScope === undefined;
    const reportDelete = useReportDelete<BaseShiftResponse>({
        reportTypeLabel: "shift",
        getTitle: r => r.title,
        deleteReport: r => deleteReport(r.id),
        onDeleted: r => setShiftReports(prev => prev.filter(x => x.id !== r.id)),
        testId: "delete-shift-report",
    });

    async function handleStartThisMonth(): Promise<void> {
        setStarting(true);
        setStartError(null);
        try {
            const report = await ensureMyCurrentShiftReport();
            setShiftReports(prev => upsertReport(prev, {id: report.id, title: report.title, branchNo: report.branchNo, totalHours: report.myTotalHours}));
            setHasCurrentReport(true);
            setShiftTableOpen({open: true, mode: "edit", shiftReportId: report.id});
        } catch (e: unknown) {
            setStartError(e instanceof Error ? e.message : "Failed to start this month's shifts");
        } finally {
            setStarting(false);
        }
    }

    const showStartAction = ownScope !== undefined && !loading && !error && !hasCurrentReport;

    // One-shot: once handled, a later reload of the list must not reopen the report.
    const [monthLinkHandled, setMonthLinkHandled] = useState(openMonthOf === undefined);
    useEffect(() => {
        if (monthLinkHandled || loading || openMonthOf === undefined) return;
        setMonthLinkHandled(true);
        const month = reportMonthOfDate(openMonthOf);
        const report = shiftReports.find(r => isReportOfMonth(r.title, month));
        if (report) setShiftTableOpen({open: true, mode: "edit", shiftReportId: report.id});
    }, [monthLinkHandled, loading, openMonthOf, shiftReports]);

    function handleEditClick(id: number)  {
        setShiftTableOpen({open: true, mode: "edit", shiftReportId: id});
    }

    return (
        <>
            <Dialog fullScreen
                    open={open}
                    onClose={onClose}
                    PaperProps={{
                        sx:
                            {
                                backgroundColor: "#fbfaf6",
                            }
                    }}>
                <ManagementTopBar
                    title="Shifts"
                    onBack={onClose}
                    branchSelector={canSwitch && !ownScope ? (
                        <BranchSelectorComponent
                            branches={branches}
                            selectedBranch={scopedBranch}
                            onBranchChange={setScopedBranch}
                        />
                    ) : undefined}
                    actions={ownScope ? undefined : (
                        <AddButton ariaLabel="Add report" testId="add-shift-report" onClick={newReportGuard.requestCreate} />
                    )}
                />

                <Container maxWidth="sm" sx={{ mt: 2, pb: ownScope ? 3 : ADD_FAB_CLEARANCE }}>
                    {loading && <LoadingIndicator />}

                    {startError && (
                        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setStartError(null)}>{startError}</Alert>
                    )}

                    {showStartAction && (
                        <Button
                            variant="contained"
                            fullWidth
                            disabled={starting}
                            onClick={() => { void handleStartThisMonth(); }}
                            sx={{ borderRadius: 4, textTransform: "none", fontWeight: 700, bgcolor: "#E44B4C", mb: 2 }}
                        >
                            {starting ? "Starting..." : "Start this month's shifts"}
                        </Button>
                    )}

                    {error && !loading && (
                        <Box sx={{ p: 2 }}>
                            <Alert severity="error">{error}</Alert>
                        </Box>
                    )}

                    {!loading && !error && (shiftReports.length === 0 ? (
                        <Box
                            sx={{
                                mt: 2,
                                p: 3,
                                border: "1px dashed",
                                borderColor: "divider",
                                borderRadius: 2,
                                textAlign: "center",
                            }}
                        >
                            <Typography color="text.secondary">No reports yet</Typography>
                        </Box>
                    ) : (
                        <Stack gap={1.5} sx={{ pb: 2 }}>
                            {shiftReports.map((r) => (
                                <Box key={r.id}>
                                    <ShiftCard
                                        report={r}
                                        onEditClick={() => {handleEditClick(r.id)}}
                                        onDelete={canDelete ? () => reportDelete.requestDelete(r) : undefined}
                                    />
                                </Box>
                            ))}
                        </Stack>
                    ))}
                </Container>
                {!ownScope && (
                    <AddFab ariaLabel="Add report" testId="add-shift-report" onClick={newReportGuard.requestCreate} />
                )}
            </Dialog>
            <ConfirmNewReportSheet {...newReportGuard.sheetProps} />
            <ConfirmDeleteReportSheet {...reportDelete.sheetProps} />
            {shiftTableOpen.open===true &&
                <ShiftTablePopup
                    open={shiftTableOpen.open}
                    mode={shiftTableOpen.mode}
                    shiftReportId={shiftTableOpen?.shiftReportId}
                    branch={scopedBranch}
                    ownScope={ownScope}
                    onClose={() => setShiftTableOpen({mode: "new", open: false})}
                    onSaved={(report) => {
                        setShiftReports(prev => upsertReport(prev, report))}
                    }
                />
            }
        </>
    )
}
