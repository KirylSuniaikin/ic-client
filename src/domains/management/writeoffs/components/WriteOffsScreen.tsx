import * as React from "react";
import { useEffect, useMemo, useState } from "react";
import { Alert, Button, Container, Dialog, Skeleton, Stack } from "@mui/material";
import { BranchSelectorComponent } from "../../_shared/components/BranchSelectorComponent";
import { ManagementTopBar } from "../../_shared/components/ManagementTopBar";
import { useBranchScope } from "../../_shared/hooks/useBranchScope";
import { BRAND_RED } from "../../../../shared/utils/theme";
import { logger } from "../../../../shared/utils/logger";
import { StaffRoles } from "../../../auth/types";
import type { IBranch } from "../../inventory/types";
import { useWriteOffs } from "../hooks/useWriteOffs";
import { useWriteOffMonths } from "../hooks/useWriteOffMonths";
import { useWriteOffReportEntries } from "../hooks/useWriteOffReportEntries";
import { toWriteOffMonths } from "../writeOffMonths";
import { NO_FILTERS, pruneFilters } from "../writeOffReportRows";
import type { WriteOffFilters, WriteOffSort } from "../writeOffReportRows";
import { WriteOffEntrySheet } from "./WriteOffEntrySheet";
import type { WriteOffDraft } from "./WriteOffEntrySheet";
import { WriteOffMonthCard } from "./WriteOffMonthCard";
import { WriteOffMonthPopup } from "./WriteOffMonthPopup";
import { DeleteWriteOffSheet } from "./DeleteWriteOffSheet";
import type { WriteOffTO } from "../types";

type WriteOffsScreenProps = {
    open: boolean;
    onClose: () => void;
    branch: IBranch;
    role: StaffRoles | null;
    /** "YYYY-MM": open straight on that month's report each time the screen opens. */
    initialMonth?: string | null;
};

/**
 * POS spoilage: what left stock without being sold. Every role sees the same shape — one card per
 * month that has entries for the selected branch — and a month opens to one table of entries with
 * a person filter, filled by the server by role (the caller's own entries and the kitchen's for
 * everyone; other staff and BD amounts from MANAGER).
 * Costing, the role split and every ownership / same-day rule live on the server; the only thing
 * decided here is that new entries go into the current month, the newest in the months list.
 */
export function WriteOffsScreen({ open, onClose, branch, role, initialMonth }: WriteOffsScreenProps): React.JSX.Element {
    const { picker, error: pickerLoadError, clearError: clearPickerError, create, remove } = useWriteOffs(open);
    const { branches, branch: scopedBranch, setBranch: setScopedBranch, canSwitch } = useBranchScope(branch);
    const monthsState = useWriteOffMonths(open, scopedBranch.id);
    const months = useMemo(
        () => toWriteOffMonths(monthsState.months, monthsState.totals, monthsState.titles),
        [monthsState.months, monthsState.totals, monthsState.titles],
    );
    const [selectedYearMonth, setSelectedYearMonth] = useState<string | null>(null);
    useEffect(() => {
        if (open && initialMonth) setSelectedYearMonth(initialMonth);
    }, [open, initialMonth]);
    const selectedMonth = months.find(m => m.yearMonth === selectedYearMonth) ?? null;
    const [filters, setFilters] = useState<WriteOffFilters>(NO_FILTERS);
    const [sort, setSort] = useState<WriteOffSort | null>(null);
    const reportState = useWriteOffReportEntries(open ? selectedYearMonth : null, scopedBranch.id, filters, sort);

    // A person or reason with no entry left (deleted, or another month) drops out of the filter
    // rather than leaving an empty table nobody can explain.
    const options = reportState.report;
    useEffect(() => {
        if (options === null) return;
        setFilters(current => pruneFilters(current, options.inputerOptions, options.reasonOptions));
    }, [options]);

    const [entrySheetOpen, setEntrySheetOpen] = useState<boolean>(false);
    const [pendingDelete, setPendingDelete] = useState<WriteOffTO | null>(null);
    const [deleteError, setDeleteError] = useState<string | null>(null);

    const canRecord = picker !== null;
    // A cook records only staff food and reads a short list of their own, so the reason picker and
    // the report's filters are left out for them; the server enforces the reason.
    const isCook = role === StaffRoles.COOK;
    const currentMonth = months.find(m => m.isCurrent) ?? null;

    // Closing the month resets its filters and sort, so the next one opens unfiltered.
    const handleCloseMonth = (): void => {
        setSelectedYearMonth(null);
        setFilters(NO_FILTERS);
        setSort(null);
    };

    const handleDismissError = (): void => {
        setDeleteError(null);
        clearPickerError();
        monthsState.clearError();
        reportState.clearError();
    };

    const handleSubmit = async (draft: WriteOffDraft): Promise<void> => {
        await create({ ...draft, branchId: scopedBranch.id });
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
            setDeleteError(err instanceof Error ? err.message : String(err));
        } finally {
            setPendingDelete(null);
        }
    };

    const screenError = deleteError ?? pickerLoadError ?? monthsState.error;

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
                            onClick={() => setSelectedYearMonth(currentMonth?.yearMonth ?? null)}
                            disabled={currentMonth === null}
                            sx={{ borderRadius: 4, textTransform: "none", fontWeight: 700, bgcolor: BRAND_RED }}
                        >
                            Add
                        </Button>
                    }
                />

                <Container maxWidth="sm" sx={{ pt: 2, pb: 4 }}>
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
                    ) : (
                        <Stack gap={1.5}>
                            {months.map(month => (
                                <WriteOffMonthCard
                                    key={month.yearMonth}
                                    month={month}
                                    onOpen={m => setSelectedYearMonth(m.yearMonth)}
                                    canDownload={role === StaffRoles.OWNER}
                                />
                            ))}
                        </Stack>
                    )}
                </Container>
            </Dialog>

            <WriteOffMonthPopup
                month={selectedMonth}
                onClose={handleCloseMonth}
                entries={reportState}
                filters={filters}
                onFiltersChange={setFilters}
                sort={sort}
                onSortChange={setSort}
                error={deleteError ?? pickerLoadError ?? reportState.error}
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
