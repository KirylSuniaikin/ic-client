import * as React from "react";
import { useMemo } from "react";
import { Alert, Box, Button, Dialog, Skeleton, Stack } from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import { ManagementTopBar } from "../../_shared/components/ManagementTopBar";
import { BRAND_RED } from "../../../../shared/utils/theme";
import { WriteOffReportTable } from "./WriteOffReportTable";
import { hasActiveFilter, NO_FILTERS, toReportRows } from "../writeOffReportRows";
import type { WriteOffFilters, WriteOffRowsSummary, WriteOffSort } from "../writeOffReportRows";
import type { WriteOffMonth } from "../writeOffMonths";
import type { UseWriteOffReportEntriesResult } from "../hooks/useWriteOffReportEntries";
import type { WriteOffTO } from "../types";

type WriteOffMonthPopupProps = {
    month: WriteOffMonth | null;
    onClose: () => void;
    /** The month's entries as loaded so far, with the server's totals and filter options. */
    entries: UseWriteOffReportEntriesResult;
    filters: WriteOffFilters;
    onFiltersChange: (filters: WriteOffFilters) => void;
    sort: WriteOffSort | null;
    onSortChange: (sort: WriteOffSort | null) => void;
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
 * "Clear filters" button appears, so the table is never filtered by something out of sight. The
 * server filters, sorts and totals; rows arrive a page at a time as the table is scrolled. The
 * server decides what the caller may see: their own entries and the kitchen's for everyone, other
 * people's entries and every BD amount from MANAGER up. Filtering by a person shows what that
 * person's entries cost. Full-screen and full-width like the purchases table; on a phone the table
 * scrolls inside its own box.
 */
export function WriteOffMonthPopup({
    month, onClose, entries, filters, onFiltersChange, sort, onSortChange,
    error, onDismissError, canAddEntry, onAddEntry, onDeleteClick,
}: WriteOffMonthPopupProps): React.JSX.Element {
    const { report, loading } = entries;
    const rows = useMemo(
        () => toReportRows({ entries: entries.entries, entryCosts: entries.entryCosts }),
        [entries.entries, entries.entryCosts],
    );
    const showMoney = report !== null && report.showMoney;
    const summary = useMemo<WriteOffRowsSummary>(() => ({
        entryCount: report?.totalElements ?? 0,
        totalCost: showMoney ? report?.totalCost ?? 0 : null,
        uncostedLines: report?.uncostedLines ?? 0,
    }), [report, showMoney]);
    const filtered = hasActiveFilter(filters);

    return (
        <Dialog
            fullScreen
            open={month !== null}
            onClose={onClose}
            PaperProps={{ sx: { bgcolor: "background.default" } }}
        >
            <ManagementTopBar
                // The server names the report (dec-26-BH-HID); the bare month until it loads.
                title={report?.title || month?.title || ""}
                onBack={onClose}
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
                    <Box data-testid="write-off-report" aria-busy={loading} sx={{ opacity: loading ? 0.6 : 1 }}>
                        {filtered && rows.length > 0 && (
                            <Button
                                size="small"
                                onClick={() => onFiltersChange(NO_FILTERS)}
                                sx={{ mb: 1, textTransform: "none", fontWeight: 700, color: BRAND_RED }}
                                data-testid="write-off-clear-filters"
                            >
                                Clear filters
                            </Button>
                        )}
                        <WriteOffReportTable
                            rows={rows}
                            summary={summary}
                            showMoney={showMoney}
                            filtered={filtered}
                            onDeleteClick={onDeleteClick}
                            filters={filters}
                            onFiltersChange={onFiltersChange}
                            sort={sort}
                            onSortChange={onSortChange}
                            inputerOptions={report.inputerOptions}
                            reasonOptions={report.reasonOptions}
                            hasMore={entries.hasMore}
                            loadingMore={entries.loadingMore}
                            onLoadMore={entries.loadMore}
                        />
                    </Box>
                )}
            </Box>
        </Dialog>
    );
}
