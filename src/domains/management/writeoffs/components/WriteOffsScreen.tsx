import * as React from "react";
import { useEffect, useMemo, useState } from "react";
import { Alert, Button, Container, Dialog, Skeleton, Stack, Typography } from "@mui/material";
import DeleteSweepRoundedIcon from "@mui/icons-material/DeleteSweepRounded";
import { BranchSelectorComponent } from "../../_shared/components/BranchSelectorComponent";
import { ManagementTopBar } from "../../_shared/components/ManagementTopBar";
import { useBranchScope } from "../../_shared/hooks/useBranchScope";
import { InfiniteScrollSentinel } from "../../../../shared/components/InfiniteScrollSentinel";
import { BRAND_RED } from "../../../../shared/utils/theme";
import { logger } from "../../../../shared/utils/logger";
import { useAuth } from "../../../auth/context/AuthProvider";
import { isManagerRole, StaffRoles } from "../../../auth/types";
import type { IBranch } from "../../inventory/types";
import { useWriteOffs } from "../hooks/useWriteOffs";
import { useWriteOffStaffView } from "../hooks/useWriteOffStaffView";
import { listWriteOffMonths, monthDateRange } from "../writeOffMonths";
import type { WriteOffMonth } from "../writeOffMonths";
import { WriteOffEntrySheet } from "./WriteOffEntrySheet";
import type { WriteOffDraft } from "./WriteOffEntrySheet";
import { WriteOffEntriesTable } from "./WriteOffEntriesTable";
import { WriteOffMonthCard } from "./WriteOffMonthCard";
import { WriteOffMonthPopup } from "./WriteOffMonthPopup";
import { DeleteWriteOffSheet } from "./DeleteWriteOffSheet";
import type { WriteOffTO } from "../types";

type WriteOffsScreenProps = {
    open: boolean;
    onClose: () => void;
    branch: IBranch;
    role: StaffRoles | null;
};

/**
 * POS spoilage: what left stock without being sold. Two views:
 * - below MANAGER: a table of the caller's own entries for the current business day, no BD values;
 * - MANAGER and above: one card per month (like the Purchase reports); a month opens to one
 *   collapsible card per staff member with their totals (incl. staff food) at cost.
 * Costing, the role split and every ownership / same-day rule live on the server — this screen
 * never computes the business day; the role only picks which view to ask for.
 */
export function WriteOffsScreen({ open, onClose, branch, role }: WriteOffsScreenProps): React.JSX.Element {
    const isManagerView = isManagerRole(role);
    const { picker, entries, loading, hasMore, error, clearError, loadMore, create, remove } =
        useWriteOffs(open, !isManagerView);
    const { userId } = useAuth();
    const { branches, branch: scopedBranch, setBranch: setScopedBranch, canSwitch } = useBranchScope(branch);
    const months = useMemo(() => listWriteOffMonths(new Date()), []);
    const [selectedMonth, setSelectedMonth] = useState<WriteOffMonth | null>(null);
    const staffView = useWriteOffStaffView(
        open && isManagerView && selectedMonth !== null,
        scopedBranch.id,
        selectedMonth ? monthDateRange(selectedMonth.yearMonth) : null,
    );

    const [entrySheetOpen, setEntrySheetOpen] = useState<boolean>(false);
    const [pendingDelete, setPendingDelete] = useState<WriteOffTO | null>(null);
    const [deleteError, setDeleteError] = useState<string | null>(null);

    // Callback ref held in state: the Dialog mounts its children on a second commit, so a useRef
    // would still be null when this effect first runs and the observer would never attach.
    const [sentinel, setSentinel] = useState<HTMLElement | null>(null);

    useEffect(() => {
        if (!open || loading || !hasMore || error || !sentinel) return;

        const observer = new IntersectionObserver(observed => {
            if (observed.some(entry => entry.isIntersecting)) loadMore();
        });
        observer.observe(sentinel);

        return () => observer.disconnect();
    }, [open, loading, hasMore, error, sentinel, loadMore]);

    const screenError = deleteError ?? error;

    const handleDismissError = (): void => {
        setDeleteError(null);
        clearError();
        staffView.clearError();
    };

    // The manager view's totals are computed server-side, so a change re-reads the view rather than
    // patching a card locally.
    const refreshManagerView = (): void => {
        if (isManagerView) staffView.reload();
    };

    const handleSubmit = async (draft: WriteOffDraft): Promise<void> => {
        await create({ ...draft, branchId: scopedBranch.id });
        setEntrySheetOpen(false);
        refreshManagerView();
    };

    const handleConfirmDelete = async (entry: WriteOffTO): Promise<void> => {
        try {
            await remove(entry.id);
            refreshManagerView();
        } catch (err) {
            logger.error("Failed to delete write-off:", err);
            setDeleteError(err instanceof Error ? err.message : String(err));
        } finally {
            setPendingDelete(null);
        }
    };

    const openEntrySheet = (): void => setEntrySheetOpen(true);
    const canRecord = picker !== null;

    return (
        <>
            <Dialog
                fullScreen
                open={open}
                onClose={onClose}
                PaperProps={{ sx: { backgroundColor: "#fbfaf6" } }}
            >
                <ManagementTopBar
                    title="Spoilage"
                    onBack={onClose}
                    branchSelector={canSwitch ? (
                        <BranchSelectorComponent
                            branches={branches}
                            selectedBranch={scopedBranch}
                            onBranchChange={setScopedBranch}
                        />
                    ) : undefined}
                    actions={
                        <Button
                            variant="contained"
                            disableElevation
                            onClick={openEntrySheet}
                            disabled={!canRecord}
                            sx={{ borderRadius: 4, textTransform: "none", fontWeight: 700, bgcolor: BRAND_RED }}
                        >
                            New spoilage report
                        </Button>
                    }
                />

                <Container maxWidth="sm" sx={{ pt: 2, pb: 4 }}>
                    {screenError && (
                        <Alert severity="error" onClose={handleDismissError} sx={{ mb: 2, borderRadius: 3 }}>
                            {screenError}
                        </Alert>
                    )}

                    {isManagerView ? (
                        <Stack gap={1.5}>
                            {months.map(month => (
                                <WriteOffMonthCard
                                    key={month.yearMonth}
                                    month={month}
                                    onOpen={setSelectedMonth}
                                    canDownload={role === StaffRoles.OWNER}
                                />
                            ))}
                        </Stack>
                    ) : (
                        <>
                            <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600, mb: 1.5 }}>
                                Today
                            </Typography>

                            {loading ? (
                                <Stack gap={1.5} data-testid="write-off-skeletons">
                                    {[0, 1, 2].map(i => (
                                        <Skeleton key={i} variant="rounded" height={72} sx={{ borderRadius: 4 }} />
                                    ))}
                                </Stack>
                            ) : entries.length === 0 ? (
                                <Stack
                                    alignItems="center"
                                    gap={1}
                                    sx={{
                                        mt: 4,
                                        p: 4,
                                        border: "1px dashed",
                                        borderColor: "divider",
                                        borderRadius: 4,
                                        textAlign: "center",
                                    }}
                                >
                                    <DeleteSweepRoundedIcon sx={{ fontSize: 40, color: "text.disabled" }} />
                                    <Typography color="text.secondary">
                                        No spoilage entries today
                                    </Typography>
                                    <Button
                                        onClick={openEntrySheet}
                                        disabled={!canRecord}
                                        sx={{ textTransform: "none", fontWeight: 700, color: BRAND_RED }}
                                    >
                                        Record one
                                    </Button>
                                </Stack>
                            ) : (
                                <>
                                    <WriteOffEntriesTable entries={entries} onDeleteClick={setPendingDelete} />
                                    {hasMore && <InfiniteScrollSentinel sentinelRef={setSentinel} testId="write-off-scroll-sentinel" />}
                                </>
                            )}
                        </>
                    )}
                </Container>
            </Dialog>

            {isManagerView && (
                <WriteOffMonthPopup
                    month={selectedMonth}
                    onClose={() => setSelectedMonth(null)}
                    view={staffView.view}
                    loading={staffView.loading}
                    error={deleteError ?? staffView.error}
                    onDismissError={handleDismissError}
                    currentStaffId={userId ?? null}
                    onAddEntry={openEntrySheet}
                    canRecord={canRecord}
                    onDeleteClick={setPendingDelete}
                />
            )}

            {picker !== null && (
                <WriteOffEntrySheet
                    open={entrySheetOpen}
                    onClose={() => setEntrySheetOpen(false)}
                    picker={picker}
                    onSubmit={handleSubmit}
                />
            )}

            <DeleteWriteOffSheet
                entry={pendingDelete}
                onCancel={() => setPendingDelete(null)}
                onConfirm={handleConfirmDelete}
            />
        </>
    );
}
