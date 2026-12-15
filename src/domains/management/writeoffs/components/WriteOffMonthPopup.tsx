import * as React from "react";
import { useMemo } from "react";
import { Alert, Box, Button, Dialog, Skeleton, Stack } from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import { ManagementTopBar } from "../../_shared/components/ManagementTopBar";
import { BRAND_RED } from "../../../../shared/utils/theme";
import { TableFilterBar, TableTotal } from "../../_shared/components/TableFilterBar";
import type { TableFilterOption } from "../../_shared/components/TableFilterBar";
import { WriteOffReportTable } from "./WriteOffReportTable";
import { hasActiveFilter, NO_FILTERS, parseSortKey, sortChoices, sortKey, toReportRows } from "../writeOffReportRows";
import type { WriteOffFilterOption, WriteOffFilters, WriteOffSort } from "../writeOffReportRows";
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

function toOptions(options: WriteOffFilterOption[]): TableFilterOption[] {
    return options.map(o => ({ value: o.key, label: o.label }));
}

/** The bar picks one at a time: [] for "All", the one key otherwise. */
function single(value: string | null): string[] {
    return value === null ? [] : [value];
}

/**
 * One month's spoilage report as one flat table, like the sheet it replaced, under the same filter
 * bar as the Statistics tables (see {@link TableFilterBar}): an item search, Person and Reason, the
 * "N of M" count and Clear; on a phone a "Filter & sort" sheet with chips. The column headers sort.
 * The month's total, from MANAGER up, sits in the top bar as "Total X BD". The server filters,
 * sorts and totals; rows arrive a page at a time as the table is scrolled. The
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
    const filtered = hasActiveFilter(filters);
    const inputerOptions = useMemo(() => toOptions(report?.inputerOptions ?? []), [report?.inputerOptions]);
    const reasonOptions = useMemo(() => toOptions(report?.reasonOptions ?? []), [report?.reasonOptions]);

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
                        {showMoney && <TableTotal amount={report.totalCost ?? 0} />}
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
                    <>
                        {(rows.length > 0 || filtered) && (
                            <Box sx={{ mb: 1.5 }}>
                                <TableFilterBar
                                    search={filters.item}
                                    onSearchChange={item => onFiltersChange({ ...filters, item })}
                                    searchPlaceholder="Search item"
                                    filters={[
                                        { key: "inputer", label: "Person", value: filters.inputers[0] ?? null, options: inputerOptions },
                                        { key: "reason", label: "Reason", value: filters.reasons[0] ?? null, options: reasonOptions },
                                    ]}
                                    onFilterChange={(key, value) => onFiltersChange(key === "inputer"
                                        ? { ...filters, inputers: single(value) }
                                        : { ...filters, reasons: single(value) })}
                                    shown={rows.length}
                                    total={report.totalElements}
                                    sort={{
                                        value: sortKey(sort),
                                        choices: sortChoices(showMoney, sort),
                                        onChange: value => onSortChange(parseSortKey(value)),
                                    }}
                                    onClear={() => onFiltersChange(NO_FILTERS)}
                                />
                            </Box>
                        )}
                        <Box data-testid="write-off-report" aria-busy={loading} sx={{ opacity: loading ? 0.6 : 1 }}>
                            <WriteOffReportTable
                                rows={rows}
                                showMoney={showMoney}
                                filtered={filtered}
                                onDeleteClick={onDeleteClick}
                                onFiltersChange={onFiltersChange}
                                sort={sort}
                                onSortChange={onSortChange}
                                hasMore={entries.hasMore}
                                loadingMore={entries.loadingMore}
                                onLoadMore={entries.loadMore}
                            />
                        </Box>
                    </>
                )}
            </Box>
        </Dialog>
    );
}
