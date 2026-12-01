import * as React from "react";
import { useEffect, useState } from "react";
import { Alert, Box, Button, Container, Dialog, Skeleton, Stack, Typography } from "@mui/material";
import DeleteSweepRoundedIcon from "@mui/icons-material/DeleteSweepRounded";
import CardDownloadButton from "../../_shared/components/CardDownloadButton";
import { ManagementTopBar } from "../../_shared/components/ManagementTopBar";
import { InfiniteScrollSentinel } from "../../../../shared/components/InfiniteScrollSentinel";
import { BRAND_RED } from "../../../../shared/utils/theme";
import { downloadBusinessSheet } from "../../../../shared/api/management";
import { logger } from "../../../../shared/utils/logger";
import { isManagerRole, StaffRoles } from "../../../auth/types";
import type { IBranch } from "../../inventory/types";
import ShiftDateRangeFields from "../../shift/components/ShiftDateRangeFields";
import type { ShiftDateRange } from "../../shift/types";
import { useWriteOffs } from "../hooks/useWriteOffs";
import { useWriteOffStaffView } from "../hooks/useWriteOffStaffView";
import { WriteOffEntrySheet } from "./WriteOffEntrySheet";
import type { WriteOffDraft } from "./WriteOffEntrySheet";
import { WriteOffEntryCard } from "./WriteOffEntryCard";
import { DeleteWriteOffSheet } from "./DeleteWriteOffSheet";
import { WriteOffStaffGroupCard } from "./WriteOffStaffGroupCard";
import type { WriteOffTO } from "../types";

type WriteOffsScreenProps = {
    open: boolean;
    onClose: () => void;
    branch: IBranch;
    role: StaffRoles | null;
};

/**
 * POS write-offs: what left stock without being sold. Two views:
 * - below MANAGER: the caller's own entries for the current business day, no BD values;
 * - MANAGER and above: every staff member's entries for a period, one collapsible card per staff
 *   member with their totals (incl. staff food) at cost.
 * Costing, the role split and every ownership / same-day rule live on the server — this screen
 * never computes the business day; the role only picks which view to ask for.
 */
export function WriteOffsScreen({ open, onClose, branch, role }: WriteOffsScreenProps): React.JSX.Element {
    const isManagerView = isManagerRole(role);
    const { picker, entries, loading, hasMore, error, clearError, loadMore, create, remove } =
        useWriteOffs(open, !isManagerView);
    // Null = the server's default window (business month to date); the one it used comes back on the view.
    const [range, setRange] = useState<ShiftDateRange | null>(null);
    const staffView = useWriteOffStaffView(open && isManagerView, branch.id, range);
    // OWNER only: the endpoint refuses everyone else. It exports whole months, business-wide, so
    // the file can be wider than the day range and branch on screen.
    const exportView = role === StaffRoles.OWNER ? staffView.view : null;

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

    const screenError = deleteError ?? error ?? staffView.error;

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
        await create({ ...draft, branchId: branch.id });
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
                    actions={
                        <Button
                            variant="contained"
                            disableElevation
                            onClick={openEntrySheet}
                            disabled={!canRecord}
                            sx={{ borderRadius: 4, textTransform: "none", fontWeight: 700, bgcolor: BRAND_RED }}
                        >
                            New spoilage entry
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
                        <>
                            <Box sx={{ mb: 2, display: "flex", alignItems: "center", gap: 1 }}>
                                <ShiftDateRangeFields
                                    value={range ?? (staffView.view ? { from: staffView.view.from, to: staffView.view.to } : null)}
                                    onChange={setRange}
                                    disabled={staffView.loading}
                                />
                                {exportView && (
                                    <CardDownloadButton
                                        cardName="spoilage entries report"
                                        onDownload={() => downloadBusinessSheet(
                                            exportView.from.slice(0, 7), exportView.to.slice(0, 7), ["WRITE_OFFS"],
                                        )}
                                    />
                                )}
                            </Box>
                            <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600, mb: 1.5 }}>
                                All staff
                            </Typography>
                            {staffView.loading && staffView.view === null ? (
                                <Stack gap={1.5} data-testid="write-off-skeletons">
                                    {[0, 1, 2].map(i => (
                                        <Skeleton key={i} variant="rounded" height={56} sx={{ borderRadius: 3 }} />
                                    ))}
                                </Stack>
                            ) : staffView.view !== null && staffView.view.staff.length === 0 ? (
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
                                    <Typography color="text.secondary">No spoilage entries in this period</Typography>
                                </Stack>
                            ) : (
                                <Box>
                                    {staffView.view?.staff.map(group => (
                                        <WriteOffStaffGroupCard
                                            key={group.staffId ?? `name-${group.name ?? ""}`}
                                            group={group}
                                            onDeleteClick={setPendingDelete}
                                        />
                                    ))}
                                </Box>
                            )}
                        </>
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
                                    <Stack gap={1.5}>
                                        {entries.map(entry => (
                                            <WriteOffEntryCard
                                                key={entry.id}
                                                entry={entry}
                                                showOwnerDetails={false}
                                                onDeleteClick={setPendingDelete}
                                            />
                                        ))}
                                    </Stack>
                                    {hasMore && <InfiniteScrollSentinel sentinelRef={setSentinel} testId="write-off-scroll-sentinel" />}
                                </>
                            )}
                        </>
                    )}
                </Container>
            </Dialog>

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
