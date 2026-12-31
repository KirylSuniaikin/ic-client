import { logger } from "../../../../shared/utils/logger";
import {useEffect, useMemo, useState} from "react";
import {IBranch, IManagementResponse, IUser} from "../types";
import {deleteReport, getReports, getBranchInfo, getUser} from "../../../../shared/api/management";
import {
    Alert,
    Box,
    CircularProgress, Container, Dialog, Stack, Typography
} from "@mui/material";
import ReportCard from "./ReportCard";
import {StaffRoles} from "../../../auth/types";
import * as React from "react";
import InventoryPopup from "./InventoryPopup";
import {ManagementTopBar} from "../../_shared/components/ManagementTopBar";
import {useIncrementalList} from "../../../../shared/hooks/useIncrementalList";
import {InfiniteScrollSentinel} from "../../../../shared/components/InfiniteScrollSentinel";
import {BranchSelectorComponent} from "../../_shared/components/BranchSelectorComponent";
import {useBranchScope} from "../../_shared/hooks/useBranchScope";
import {AddButton, AddFab, ADD_FAB_CLEARANCE} from "../../_shared/components/AddFab";
import {ConfirmNewReportSheet} from "../../_shared/components/ConfirmNewReportSheet";
import {ConfirmDeleteReportSheet} from "../../_shared/components/ConfirmDeleteReportSheet";
import {useNewReportGuard} from "../../_shared/hooks/useNewReportGuard";
import {useReportDelete} from "../../_shared/hooks/useReportDelete";
import {currentInventoryMonth, isReportOfMonth} from "../../_shared/utils/reportMonth";

type Props = {
    isOpen: boolean;
    onClose: () => void;
    branch: IBranch;
    user: IUser;
    role?: StaffRoles | null;
    /** False hides every way to start a new report; existing reports still open and save. */
    canCreate?: boolean;
};

export default function ManagementPage({isOpen, onClose, branch, user, role, canCreate = true}: Props) {
    const {branches, branch: scopedBranch, setBranch: setScopedBranch, canSwitch} = useBranchScope(branch);
    const [reports, setReports] = useState<IManagementResponse[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState<boolean>(true);
    const [inventoryPopup, setInventoryPopup] = useState<
        {
            open: boolean;
            mode: "new" | "edit";
            reportId?: number;
        }>
    ({open: false, mode: "new"});

    // The endpoint already returns newest first, so the first page IS the latest reports.
    const {visible: visibleReports, hasMore, sentinelRef} = useIncrementalList(reports, {
        resetKey: scopedBranch.id.toString(),
    });

    function handleCreateReportClick() {
        setInventoryPopup({open: true, mode: "new"});
    }

    const reportMonth = currentInventoryMonth();
    const newReportGuard = useNewReportGuard({
        reports,
        loading,
        isCurrentMonth: r => isReportOfMonth(r.title, reportMonth),
        monthLabel: reportMonth.label,
        getTitle: r => r.title,
        reportTypeLabel: "inventory",
        onCreate: handleCreateReportClick,
    });

    // OWNER only, like DELETE /api/reports/{id} behind it.
    const canDelete = role === StaffRoles.OWNER;
    const reportDelete = useReportDelete<IManagementResponse>({
        reportTypeLabel: "inventory",
        getTitle: r => r.title,
        deleteReport: r => deleteReport(r.id),
        onDeleted: r => setReports(prev => prev.filter(x => x.id !== r.id)),
        testId: "delete-inventory-report",
    });

    function handleEditClick(reportId: number) {
        setInventoryPopup({open: true, mode: "edit", reportId});
    }

    function handleCloseInventoryPopup() {
        setInventoryPopup(prev => ({...prev, open: false}));
    }

    function upsertReport(list: IManagementResponse[], next: IManagementResponse): IManagementResponse[] {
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
            try {
                const [baseManagementResponse] = await Promise.all([
                    getReports({ branchId: scopedBranch.id.toString(), reportType: 'INVENTORY' }),
                ]);
                if (alive) {
                    setReports(baseManagementResponse);
                }
            } catch (e: any) {
                if (alive) setError(e?.message ?? "Failed to load");
                logger.error(error);
            } finally {
                if (alive) setLoading(false);
            }
        })();
        return () => {
            alive = false;
        };
    }, [scopedBranch]);


    return (
        <>
            <Dialog fullScreen
                    open={isOpen}
                    onClose={onClose}
                    PaperProps={{
                        sx: {
                            backgroundColor: "#fbfaf6",
                        }
                    }}>
                <ManagementTopBar
                    title="Inventory"
                    onBack={onClose}
                    branchSelector={canSwitch ? (
                        <BranchSelectorComponent
                            branches={branches}
                            selectedBranch={scopedBranch}
                            onBranchChange={setScopedBranch}
                        />
                    ) : undefined}
                    actions={canCreate ? (
                        <AddButton ariaLabel="Add report" testId="add-inventory-report" onClick={newReportGuard.requestCreate} />
                    ) : undefined}
                />
                <Container maxWidth="lg" sx={{pt: 3, pb: canCreate ? ADD_FAB_CLEARANCE : 3, backgroundColor: "#fbfaf6"}}>
                    {loading ? (
                        <Box sx={{display: "grid", placeItems: "center", minHeight: 240}}>
                            <CircularProgress/>
                        </Box>
                    ) : reports.length === 0 ? (
                        <Box
                            sx={{
                                p: 3,
                                border: "1px dashed",
                                borderColor: "divider",
                                borderRadius: 2,
                                textAlign: "center",
                            }}
                        >
                            <Typography color="text.secondary">There are no reports</Typography>
                        </Box>
                    ) : (
                        <>
                            <Stack gap={2}>
                                {visibleReports.map((r) => (
                                    <Box key={r.id}>
                                        <ReportCard
                                            report={r}
                                            branchId={scopedBranch.id.toString()}
                                            role={role}
                                            onEditClick={() => handleEditClick(r.id)}
                                            onDelete={canDelete ? () => reportDelete.requestDelete(r) : undefined}
                                        />
                                    </Box>
                                ))}
                            </Stack>
                            {hasMore && <InfiniteScrollSentinel sentinelRef={sentinelRef} testId="inventory-scroll-sentinel" />}
                        </>
                    )}
                </Container>
                {canCreate && (
                    <AddFab ariaLabel="Add report" testId="add-inventory-report" onClick={newReportGuard.requestCreate} />
                )}
            </Dialog>
            <ConfirmNewReportSheet {...newReportGuard.sheetProps} />
            <ConfirmDeleteReportSheet {...reportDelete.sheetProps} />
            {inventoryPopup.open && (
                <InventoryPopup
                    open={inventoryPopup.open}
                    mode={inventoryPopup.mode}
                    reportId={inventoryPopup.reportId}
                    branch={scopedBranch}
                    author={user}
                    onClose={handleCloseInventoryPopup}
                    onSaved={(report) => {
                        setReports(prev => upsertReport(prev, report));
                    }}
                />
            )}

            {error && (
                <Alert severity="error">{error}</Alert>
            )}
        </>
    );
}