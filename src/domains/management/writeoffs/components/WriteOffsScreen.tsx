import * as React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Box, Container, Dialog, Skeleton, Stack, Typography } from "@mui/material";
import { AddButton, AddFab, ADD_FAB_CLEARANCE } from "../../_shared/components/AddFab";
import { BranchSelectorComponent } from "../../_shared/components/BranchSelectorComponent";
import { ManagementTopBar } from "../../_shared/components/ManagementTopBar";
import { ConfirmDeleteReportSheet } from "../../_shared/components/ConfirmDeleteReportSheet";
import { ConfirmNewReportSheet } from "../../_shared/components/ConfirmNewReportSheet";
import { useBranchScope } from "../../_shared/hooks/useBranchScope";
import { useNewReportGuard } from "../../_shared/hooks/useNewReportGuard";
import { useReportDelete } from "../../_shared/hooks/useReportDelete";
import { deleteWriteOffReport } from "../../../../shared/api/management";
import { logger } from "../../../../shared/utils/logger";
import { StaffRoles } from "../../../auth/types";
import type { IBranch } from "../../inventory/types";
import { useWriteOffs } from "../hooks/useWriteOffs";
import { useWriteOffMonths } from "../hooks/useWriteOffMonths";
import { useWriteOffReportEntries } from "../hooks/useWriteOffReportEntries";
import { toWriteOffMonths, toWriteOffReportCards, yearMonthLabel } from "../writeOffMonths";
import type { WriteOffMonth } from "../writeOffMonths";
import { NO_FILTERS, pruneFilters } from "../writeOffReportRows";
import type { WriteOffFilters, WriteOffSort } from "../writeOffReportRows";
import { WriteOffEntrySheet } from "./WriteOffEntrySheet";
import type { WriteOffDraft } from "./WriteOffEntrySheet";
import { WriteOffMonthCard } from "./WriteOffMonthCard";
import { WriteOffMonthPopup } from "./WriteOffMonthPopup";
import { DeleteWriteOffSheet } from "./DeleteWriteOffSheet";
import type { WriteOffReportRef, WriteOffTO } from "../types";

type WriteOffsScreenProps = {
    open: boolean;
    onClose: () => void;
    branch: IBranch;
    role: StaffRoles | null;
    /** "YYYY-MM": open straight on that month's newest report each time the screen opens. */
    initialMonth?: string | null;
};

/**
 * POS spoilage: what left stock without being sold. Like every report page: Add on the list creates
 * a report (asking first when the current month already has one), Add inside a report adds an entry.
 * Every role sees the same shape — one card per report of the selected branch — and a report opens
 * to one table of entries, filled by the server by role (the caller's own entries for everyone;
 * other staff and BD amounts from MANAGER).
 * Costing, the role split and every ownership / same-day rule live on the server.
 */
export function WriteOffsScreen({ open, onClose, branch, role, initialMonth }: WriteOffsScreenProps): React.JSX.Element {
    const { picker, error: pickerLoadError, clearError: clearPickerError, create, remove } = useWriteOffs(open);
    const { branches, branch: scopedBranch, setBranch: setScopedBranch, canSwitch } = useBranchScope(branch);
    const monthsState = useWriteOffMonths(open, scopedBranch.id);
    const months = useMemo(
        () => monthsState.reports !== null
            // An OWNER may delete any report; a manager only an empty one.
            ? toWriteOffReportCards(monthsState.reports, monthsState.currentMonth, role === StaffRoles.OWNER)
            : toWriteOffMonths(monthsState.months, monthsState.totals, monthsState.titles),
        [monthsState.reports, monthsState.currentMonth, monthsState.months, monthsState.totals, monthsState.titles, role],
    );
    const { currentMonth } = monthsState;
    const [selectedRef, setSelectedRef] = useState<WriteOffReportRef | null>(null);
    useEffect(() => {
        if (open && initialMonth) setSelectedRef(initialMonth);
    }, [open, initialMonth]);
    // By month, the newest report comes first. The current month opens even before it has a report:
    // its first entry creates one.
    const selectedMonth: WriteOffMonth | null = months.find(m => m.ref === selectedRef || m.yearMonth === selectedRef)
        ?? (selectedRef !== null && selectedRef === currentMonth
            ? { ref: currentMonth, yearMonth: currentMonth, title: monthsState.titles?.[currentMonth] ?? "", isCurrent: true, total: null, deletableId: null, empty: false }
            : null);
    const [filters, setFilters] = useState<WriteOffFilters>(NO_FILTERS);
    const [sort, setSort] = useState<WriteOffSort | null>(null);
    const reportState = useWriteOffReportEntries(open ? selectedRef : null, scopedBranch.id, filters, sort);

    // A person or reason with no entry left (deleted, or another month) drops out of the filter
    // rather than leaving an empty table nobody can explain.
    const options = reportState.report;
    useEffect(() => {
        if (options === null) return;
        setFilters(current => pruneFilters(current, options.inputerOptions, options.reasonOptions));
    }, [options]);

    const [entrySheetOpen, setEntrySheetOpen] = useState<boolean>(false);
    const [pendingDelete, setPendingDelete] = useState<WriteOffTO | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);

    const canRecord = picker !== null;
    // A cook records only staff food and reads a short list of their own, so the reason picker and
    // the report's filters are left out for them; the server enforces the reason.
    const isCook = role === StaffRoles.COOK;

    // The report exists as soon as it is created, so a double tap must not make two.
    const creatingRef = useRef<boolean>(false);
    const createReport = async (): Promise<void> => {
        if (creatingRef.current) return;
        creatingRef.current = true;
        setActionError(null);
        try {
            const created = await monthsState.createReport();
            setSelectedRef(created.reportId);
        } catch (err) {
            logger.error("Failed to create a spoilage report:", err);
            setActionError(`Could not create the report: ${err instanceof Error ? err.message : String(err)}`);
        } finally {
            creatingRef.current = false;
        }
    };
    const guard = useNewReportGuard({
        reports: months,
        loading: monthsState.loading,
        isCurrentMonth: m => m.isCurrent,
        monthLabel: currentMonth === null ? "" : yearMonthLabel(currentMonth),
        getTitle: m => m.title,
        reportTypeLabel: "spoilage",
        onCreate: () => { void createReport(); },
    });
    // Without the list nobody can tell whether this month already has a report.
    const listLoaded = currentMonth !== null;
    // A cook only adds entries; the month's report appears with the first one, or a manager creates it.
    const mayCreate = !isCook;

    const reportDelete = useReportDelete<WriteOffMonth>({
        reportTypeLabel: "spoilage",
        getTitle: m => m.title,
        isEmpty: m => m.empty,
        deleteReport: async m => {
            if (m.deletableId !== null) await deleteWriteOffReport(m.deletableId);
        },
        onDeleted: () => monthsState.reload(),
        // After a refusal too: it means the report is no longer as listed.
        onFailed: () => monthsState.reload(),
        testId: "delete-spoilage-report",
    });

    // Closing the month resets its filters and sort, so the next one opens unfiltered.
    const handleCloseMonth = (): void => {
        setSelectedRef(null);
        setFilters(NO_FILTERS);
        setSort(null);
    };

    const handleDismissError = (): void => {
        setActionError(null);
        clearPickerError();
        monthsState.clearError();
        reportState.clearError();
    };

    const handleSubmit = async (draft: WriteOffDraft): Promise<void> => {
        // Into the report on screen, not merely the month's newest. The branch comes with it.
        const reportId = reportState.report?.reportId ?? null;
        await create(reportId === null ? { ...draft, branchId: scopedBranch.id } : { ...draft, branchId: scopedBranch.id, reportId });
        setEntrySheetOpen(false);
        reportState.reload();
        monthsState.reload();
    };

    const handleConfirmDelete = async (entry: WriteOffTO): Promise<void> => {
        try {
            await remove(entry.id);
            reportState.reload();
            monthsState.reload();
        } catch (err) {
            logger.error("Failed to delete write-off:", err);
            setActionError(err instanceof Error ? err.message : String(err));
        } finally {
            setPendingDelete(null);
        }
    };

    const screenError = actionError ?? pickerLoadError ?? monthsState.error;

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
                    actions={mayCreate ? (
                        <AddButton
                            ariaLabel="Add report"
                            testId="add-spoilage-report"
                            onClick={guard.requestCreate}
                            disabled={!listLoaded}
                        />
                    ) : undefined}
                />

                <Container maxWidth="sm" sx={{ pt: 2, pb: ADD_FAB_CLEARANCE }}>
                    {screenError && (
                        <Alert severity="error" onClose={handleDismissError} sx={{ mb: 2, borderRadius: 3 }}>
                            {screenError}
                        </Alert>
                    )}

                    {monthsState.loading ? (
                        <Stack gap={1.5} data-testid="write-off-skeletons">
                            {[0, 1, 2].map(i => (
                                <Skeleton key={i} variant="rounded" height={72} sx={{ borderRadius: 4 }} />
                            ))}
                        </Stack>
                    ) : months.length === 0 && listLoaded ? (
                        <Box sx={{ mt: 2, p: 3, border: "1px dashed", borderColor: "divider", borderRadius: 2, textAlign: "center" }}>
                            <Typography color="text.secondary">No reports yet</Typography>
                        </Box>
                    ) : (
                        <Stack gap={1.5}>
                            {months.map(month => (
                                <WriteOffMonthCard
                                    key={month.ref}
                                    month={month}
                                    onOpen={m => setSelectedRef(m.ref)}
                                    canDownload={role === StaffRoles.OWNER}
                                    onDelete={reportDelete.requestDelete}
                                />
                            ))}
                        </Stack>
                    )}
                </Container>
                {mayCreate && listLoaded && (
                    <AddFab ariaLabel="Add report" testId="add-spoilage-report-fab" onClick={guard.requestCreate} />
                )}
            </Dialog>

            <ConfirmNewReportSheet {...guard.sheetProps} />
            <ConfirmDeleteReportSheet {...reportDelete.sheetProps} />

            <WriteOffMonthPopup
                month={selectedMonth}
                onClose={handleCloseMonth}
                entries={reportState}
                filters={filters}
                onFiltersChange={setFilters}
                sort={sort}
                onSortChange={setSort}
                error={actionError ?? pickerLoadError ?? reportState.error}
                onDismissError={handleDismissError}
                canAddEntry={selectedMonth?.isCurrent === true && canRecord}
                onAddEntry={() => setEntrySheetOpen(true)}
                onDeleteClick={setPendingDelete}
                showFilters={!isCook}
            />

            {picker !== null && (
                <WriteOffEntrySheet
                    open={entrySheetOpen}
                    onClose={() => setEntrySheetOpen(false)}
                    picker={picker}
                    onSubmit={handleSubmit}
                    fixedReason={isCook ? "STAFF_FOOD" : null}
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
