import { logger } from "../../../../shared/utils/logger";
import { useEffect, useState } from "react";
import { IBranch } from "../../inventory/types";
import {
    AccountingPopupState,
    AccountingReportSummary,
    AccountingReportTO,
} from "../types";
import { deleteReport, getAccountingReports } from "../../../../shared/api/management";
import { AccountingReportPopup } from "./AccountingReportPopup";
import {
    Alert,
    Box,
    CircularProgress,
    Container,
    Dialog,
    Stack,
    Typography,
} from "@mui/material";
import { AccountingCard } from "./AccountingCard";
import { StaffRoles } from "../../../auth/types";
import { ManagementTopBar } from "../../_shared/components/ManagementTopBar";
import { useIncrementalList } from "../../../../shared/hooks/useIncrementalList";
import { InfiniteScrollSentinel } from "../../../../shared/components/InfiniteScrollSentinel";
import { AddButton, AddFab, ADD_FAB_CLEARANCE } from "../../_shared/components/AddFab";
import { ConfirmNewReportSheet } from "../../_shared/components/ConfirmNewReportSheet";
import { ConfirmDeleteReportSheet } from "../../_shared/components/ConfirmDeleteReportSheet";
import { useNewReportGuard } from "../../_shared/hooks/useNewReportGuard";
import { useReportDelete } from "../../_shared/hooks/useReportDelete";
import { currentReportMonth, isReportOfMonth } from "../../_shared/utils/reportMonth";

type Props = {
    open: boolean;
    onClose: () => void;
    branch: IBranch;
    role?: StaffRoles | null;
};

export function AccountingHomePage({ open, onClose, branch, role }: Props): JSX.Element {
    const [reports, setReports] = useState<AccountingReportSummary[]>([]);
    const [loading, setLoading] = useState<boolean>(true);
    const [error, setError] = useState<string | null>(null);
    const [accountingPopup, setAccountingPopup] = useState<AccountingPopupState>({ open: false });

    // The endpoint already returns newest first, so the first page IS the latest reports.
    const { visible: visibleReports, hasMore, sentinelRef } = useIncrementalList(reports, {
        resetKey: branch.id.toString(),
    });

    useEffect(() => {
        let alive = true;
        (async () => {
            setLoading(true);
            setError(null);
            try {
                const data = await getAccountingReports(branch.id.toString());
                if (alive) {
                    setReports(data);
                }
            } catch (e: unknown) {
                const msg = e instanceof Error ? e.message : "Failed to load";
                if (alive) setError(msg);
                logger.error(msg);
            } finally {
                if (alive) setLoading(false);
            }
        })();
        return () => {
            alive = false;
        };
    }, [branch]);

    function handleCreateClick(): void {
        setAccountingPopup({ open: true, mode: "new" });
    }

    const reportMonth = currentReportMonth();
    const newReportGuard = useNewReportGuard({
        reports,
        loading,
        isCurrentMonth: r => isReportOfMonth(r.title, reportMonth),
        monthLabel: reportMonth.label,
        getTitle: r => r.title,
        reportTypeLabel: "accounting",
        onCreate: handleCreateClick,
    });

    // OWNER only, like DELETE /api/reports/{id} behind it.
    const canDelete = role === StaffRoles.OWNER;
    const reportDelete = useReportDelete<AccountingReportSummary>({
        reportTypeLabel: "accounting",
        getTitle: r => r.title,
        deleteReport: r => deleteReport(r.id),
        onDeleted: r => setReports(prev => prev.filter(x => x.id !== r.id)),
        testId: "delete-accounting-report",
    });

    function handleEditClick(id: number): void {
        setAccountingPopup({ open: true, mode: "edit", reportId: id });
    }

    function upsertReport(list: AccountingReportSummary[], next: AccountingReportTO): AccountingReportSummary[] {
        const summary: AccountingReportSummary = {
            id: next.id,
            title: next.title,
            createdAt: next.createdAt,
            version: next.version,
            // Carried over from the saved report rather than left null: the detail response applies
            // the same OWNER gate, so a card that has just been saved shows its opening balance
            // straight away instead of flipping back to the creation date until the next reload.
            startBalance: next.startBalance,
            totalIncome: next.entries.filter(e => e.type === "CREDIT").reduce((s, e) => s + e.amount, 0),
            totalExpense: next.entries.filter(e => e.type === "DEBIT").reduce((s, e) => s + e.amount, 0),
        };
        const idx = list.findIndex(r => r.id === summary.id);
        if (idx === -1) return [summary, ...list];
        const copy = list.slice();
        copy[idx] = summary;
        return copy;
    }

    return (
        <>
            <Dialog
                fullScreen
                open={open}
                onClose={onClose}
                PaperProps={{ sx: { backgroundColor: "#fbfaf6" } }}
            >
                <ManagementTopBar
                    title="Accounting"
                    onBack={onClose}
                    actions={<AddButton ariaLabel="Add report" testId="add-accounting-report" onClick={newReportGuard.requestCreate} />}
                />

                <Container maxWidth="sm" sx={{ mt: 2, pb: ADD_FAB_CLEARANCE }}>
                    {loading && (
                        <Box sx={{ display: "grid", placeItems: "center", minHeight: 240 }}>
                            <CircularProgress />
                        </Box>
                    )}

                    {error && !loading && (
                        <Box sx={{ p: 2 }}>
                            <Alert severity="error">{error}</Alert>
                        </Box>
                    )}

                    {!loading && !error && reports.length === 0 && (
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
                            <Typography color="text.secondary">No accounting reports yet</Typography>
                        </Box>
                    )}

                    {!loading && !error && reports.length > 0 && (
                        <>
                            <Stack gap={1.5} sx={{ pb: 2 }}>
                                {visibleReports.map((r) => (
                                    <Box key={r.id}>
                                        <AccountingCard
                                            report={r}
                                            branchId={branch.id.toString()}
                                            role={role}
                                            onEditClick={() => handleEditClick(r.id)}
                                            onDelete={canDelete ? () => reportDelete.requestDelete(r) : undefined}
                                        />
                                    </Box>
                                ))}
                            </Stack>
                            {hasMore && <InfiniteScrollSentinel sentinelRef={sentinelRef} testId="accounting-scroll-sentinel" />}
                        </>
                    )}
                </Container>
                <AddFab ariaLabel="Add report" testId="add-accounting-report" onClick={newReportGuard.requestCreate} />
            </Dialog>

            <ConfirmNewReportSheet {...newReportGuard.sheetProps} />
            <ConfirmDeleteReportSheet {...reportDelete.sheetProps} />

            {accountingPopup.open && (
                <AccountingReportPopup
                    open={accountingPopup.open}
                    mode={accountingPopup.mode ?? "new"}
                    reportId={accountingPopup.mode === "edit" ? accountingPopup.reportId : undefined}
                    branch={branch}
                    onClose={() => setAccountingPopup({ open: false })}
                    // Refresh only — the popup decides when to dismiss itself, because a save that
                    // succeeded but could not upload a photo has to stay open to say so.
                    onSaved={(report) => setReports((prev) => upsertReport(prev, report))}
                />
            )}
        </>
    );
}
