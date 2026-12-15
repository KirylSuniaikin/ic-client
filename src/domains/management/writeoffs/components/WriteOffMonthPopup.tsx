import * as React from "react";
import { useMemo, useState } from "react";
import { Alert, Box, Button, Dialog, Skeleton, Stack } from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import { ManagementTopBar } from "../../_shared/components/ManagementTopBar";
import { BRAND_RED } from "../../../../shared/utils/theme";
import { WriteOffReportTable } from "./WriteOffReportTable";
import {
    filterRows, hasActiveFilter, inputerOptions, NO_FILTERS, reasonOptions, sortRows, summariseRows, toReportRows,
} from "../writeOffReportRows";
import type { WriteOffFilters, WriteOffSort } from "../writeOffReportRows";
import type { WriteOffMonth } from "../writeOffMonths";
import type { WriteOffMonthReportTO, WriteOffTO } from "../types";

type WriteOffMonthPopupProps = {
    month: WriteOffMonth | null;
    onClose: () => void;
    report: WriteOffMonthReportTO | null;
    loading: boolean;
    error: string | null;
    onDismissError: () => void;
    /** Only the current month takes new entries and only once the item list is there. */
    canAddEntry: boolean;
    onAddEntry: () => void;
    onDeleteClick: (entry: WriteOffTO) => void;
};

/**
 * One month's spoilage report as one flat table, like the sheet it replaced. Filters and sorting sit
 * in the column headers (see {@link WriteOffReportTable}); a filtered header turns red and a
 * "Clear filters" button appears, so the table is never filtered by something out of sight. Closing
 * the month resets both. The server decides what the caller may see: their own entries
 * and the kitchen's for everyone, other people's entries and every BD amount from MANAGER up.
 * Filtering by a person shows what that person's entries cost. Full-screen and full-width like the
 * purchases table; on a phone the table scrolls inside its own box.
 */
export function WriteOffMonthPopup({
    month, onClose, report, loading, error, onDismissError, canAddEntry, onAddEntry, onDeleteClick,
}: WriteOffMonthPopupProps): React.JSX.Element {
    const [filters, setFilters] = useState<WriteOffFilters>(NO_FILTERS);
    const [sort, setSort] = useState<WriteOffSort | null>(null);
    const rows = useMemo(() => (report === null ? [] : toReportRows(report)), [report]);
    const inputers = useMemo(() => inputerOptions(rows), [rows]);
    const reasons = useMemo(() => reasonOptions(rows), [rows]);
    const showMoney = report !== null && report.showMoney;
    // A person or reason with no entry left (deleted, or another month) drops out of the filter
    // rather than leaving an empty table nobody can explain.
    const activeFilters = useMemo<WriteOffFilters>(() => ({
        inputers: filters.inputers.filter(key => inputers.some(option => option.key === key)),
        reasons: filters.reasons.filter(key => reasons.some(option => option.key === key)),
        item: filters.item,
    }), [filters, inputers, reasons]);
    const filteredRows = useMemo(() => filterRows(rows, activeFilters), [rows, activeFilters]);
    const visibleRows = useMemo(() => sortRows(filteredRows, sort), [filteredRows, sort]);
    const summary = useMemo(() => summariseRows(filteredRows, showMoney), [filteredRows, showMoney]);
    const filtered = hasActiveFilter(activeFilters);

    const handleClose = (): void => {
        setFilters(NO_FILTERS);
        setSort(null);
        onClose();
    };

    return (
        <Dialog
            fullScreen
            open={month !== null}
            onClose={handleClose}
            PaperProps={{ sx: { bgcolor: "background.default" } }}
        >
            <ManagementTopBar
                // The server names the report (dec-26-BH-HID-andrew); the bare month until it loads.
                title={report?.title || month?.title || ""}
                onBack={handleClose}
                actions={
                    <Stack direction="row" alignItems="center" gap={1}>
                        {canAddEntry && (
                            <Button
                                variant="outlined"
                                startIcon={<AddIcon />}
                                onClick={onAddEntry}
                                sx={{
                                    borderRadius: 4,
                                    textTransform: "none",
                                    fontWeight: 700,
                                    color: BRAND_RED,
                                    borderColor: BRAND_RED,
                                    "&:hover": { borderColor: BRAND_RED, bgcolor: `${BRAND_RED}14` },
                                }}
                            >
                                Add entry
                            </Button>
                        )}
                    </Stack>
                }
            />

            <Box sx={{ p: 2, pb: 4 }}>
                {error && (
                    <Alert severity="error" onClose={onDismissError} sx={{ mb: 2, borderRadius: 3 }}>
                        {error}
                    </Alert>
                )}

                {report === null ? (
                    loading && (
                        <Stack gap={1.5} data-testid="write-off-month-skeletons">
                            {[0, 1].map(i => (
                                <Skeleton key={i} variant="rounded" height={56} sx={{ borderRadius: 3 }} />
                            ))}
                        </Stack>
                    )
                ) : (
                    <Box data-testid="write-off-report">
                        {filtered && visibleRows.length > 0 && (
                            <Button
                                size="small"
                                onClick={() => setFilters(NO_FILTERS)}
                                sx={{ mb: 1, textTransform: "none", fontWeight: 700, color: BRAND_RED }}
                                data-testid="write-off-clear-filters"
                            >
                                Clear filters
                            </Button>
                        )}
                        <WriteOffReportTable
                            rows={visibleRows}
                            summary={summary}
                            showMoney={showMoney}
                            filtered={filtered}
                            onDeleteClick={onDeleteClick}
                            filters={activeFilters}
                            onFiltersChange={setFilters}
                            sort={sort}
                            onSortChange={setSort}
                            inputerOptions={inputers}
                            reasonOptions={reasons}
                        />
                    </Box>
                )}
            </Box>
        </Dialog>
    );
}
