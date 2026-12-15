import * as React from "react";
import { useEffect, useState } from "react";
import {
    Button, CircularProgress, IconButton, Paper, Table, TableBody, TableCell, TableContainer, TableFooter, TableHead, TableRow, Typography,
} from "@mui/material";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import { formatBahrainDateTime } from "../../../../shared/utils/timeUtils";
import { formatBd } from "../../statistics/components/business/businessFormat";
import { formatWriteOffQuantity } from "../writeOffQuantity";
import {
    TABLE_BIN_SX, TABLE_CONTAINER_SX, TABLE_HEADER_CELL_SX, TABLE_MONEY_SX, TABLE_ROW_SX, TABLE_TOTAL_CELL_SX,
} from "../../_shared/components/tableChrome";
import { ColumnHeaderFilter } from "../../accounting/components/ColumnHeaderFilter";
import type { HeaderSortState } from "../../accounting/components/ColumnHeaderFilter";
import { MultiSelectFilterPopover } from "../../accounting/components/MultiSelectFilterPopover";
import { TextFilterPopover } from "../../accounting/components/TextFilterPopover";
import { BRAND_RED } from "../../../../shared/utils/theme";
import { nextSort, selectSortDir } from "../writeOffReportRows";
import type {
    WriteOffFilterOption, WriteOffFilters, WriteOffReportRow, WriteOffRowsSummary, WriteOffSort, WriteOffSortColumn,
} from "../writeOffReportRows";
import type { WriteOffTO } from "../types";

type WriteOffReportTableProps = {
    rows: WriteOffReportRow[];
    summary: WriteOffRowsSummary;
    /** MANAGER and above: adds the Cost column and the total row. */
    showMoney: boolean;
    /** True when a filter is set, so an empty table says why. */
    filtered: boolean;
    onDeleteClick: (entry: WriteOffTO) => void;
    filters: WriteOffFilters;
    onFiltersChange: (filters: WriteOffFilters) => void;
    sort: WriteOffSort | null;
    onSortChange: (sort: WriteOffSort | null) => void;
    /** What the Inputer and Reason header filters offer: everything in the month, not only what is shown. */
    inputerOptions: WriteOffFilterOption[];
    reasonOptions: WriteOffFilterOption[];
    /** More rows wait on the server; a row near the bottom asks for them when it scrolls into view. */
    hasMore: boolean;
    loadingMore: boolean;
    onLoadMore: () => void;
};

function toggled(list: string[], value: string): string[] {
    return list.includes(value) ? list.filter(v => v !== value) : [...list, value];
}

const NOWRAP = { whiteSpace: "nowrap" } as const;

/**
 * One month's spoilage entries as a single table in the sheet's column order, already filtered and
 * sorted by the server and loaded a page at a time as the bottom scrolls into view, in the
 * purchases table's look (see tableChrome). Filters and sorting live in the column
 * headers, as in the accounting report: Item opens a name search, Reason and Inputer a checklist,
 * and Weight/Unit, Date and Cost sort on click. Scrolls sideways inside its own box on a phone.
 */
export function WriteOffReportTable({
    rows, summary, showMoney, filtered, onDeleteClick,
    filters, onFiltersChange, sort, onSortChange, inputerOptions, reasonOptions, hasMore, loadingMore, onLoadMore,
}: WriteOffReportTableProps): React.JSX.Element {
    // A callback ref held in state: the table lives in a Dialog, whose portal mounts it a commit
    // later, so a useRef would still be null when the effect first runs.
    const [sentinel, setSentinel] = useState<HTMLElement | null>(null);
    const rowCount = rows.length;

    useEffect(() => {
        if (sentinel === null || !hasMore || loadingMore) return;
        // jsdom and very old WebViews have none; the list then simply stays at what is loaded.
        if (typeof IntersectionObserver === "undefined") return;
        // The implicit root (the viewport) clips through every scrolling ancestor, so this works in
        // the dialog's scroll box and on a phone alike. Re-created per batch: an observer reports
        // on its first look, so a sentinel still in view after a short page asks again.
        const observer = new IntersectionObserver(
            entries => {
                if (entries.some(entry => entry.isIntersecting)) onLoadMore();
            },
            { rootMargin: "200px" },
        );
        observer.observe(sentinel);
        return () => observer.disconnect();
    }, [sentinel, hasMore, loadingMore, rowCount, onLoadMore]);

    if (rows.length === 0 && !filtered) {
        return <Typography variant="body2" color="text.secondary" data-testid="write-off-empty">No entries</Typography>;
    }

    const sortState = (column: WriteOffSortColumn): HeaderSortState => ({
        dir: sort !== null && sort.column === column ? sort.dir : null,
        priority: null,
        showBadge: false,
    });
    const popoverSort = (column: WriteOffSortColumn) => ({
        dir: sortState(column).dir,
        onSelect: (dir: "asc" | "desc") => onSortChange(selectSortDir(sort, column, dir)),
    });
    const sortOnly = (column: WriteOffSortColumn, label: string): React.JSX.Element => (
        <ColumnHeaderFilter
            label={label}
            testId={`write-off-header-${column}`}
            sortState={sortState(column)}
            onSort={() => onSortChange(nextSort(sort, column))}
        />
    );
    const columnCount = showMoney ? 7 : 6;

    return (
        <TableContainer component={Paper} elevation={0} sx={TABLE_CONTAINER_SX}>
            <Table size="small" stickyHeader aria-label="Spoilage entries" sx={{ "& td": { fontSize: "0.875rem" } }}>
                <TableHead>
                    <TableRow>
                        <TableCell sx={TABLE_HEADER_CELL_SX}>
                            <ColumnHeaderFilter
                                label="Item"
                                testId="write-off-header-item"
                                sortState={sortState("item")}
                                filter={{
                                    active: filters.item.trim() !== "",
                                    ariaLabel: "Filter by item",
                                    testId: "write-off-header-item",
                                    children: popover => (
                                        <TextFilterPopover
                                            {...popover}
                                            value={filters.item}
                                            onChange={item => onFiltersChange({ ...filters, item })}
                                            ariaLabel="Search item"
                                            sort={popoverSort("item")}
                                        />
                                    ),
                                }}
                            />
                        </TableCell>
                        <TableCell sx={TABLE_HEADER_CELL_SX}>{sortOnly("quantity", "Weight/Unit")}</TableCell>
                        <TableCell sx={TABLE_HEADER_CELL_SX}>
                            <ColumnHeaderFilter
                                label="Reason"
                                testId="write-off-header-reason"
                                sortState={sortState("reason")}
                                filter={{
                                    active: filters.reasons.length > 0,
                                    ariaLabel: "Filter by reason",
                                    testId: "write-off-header-reason",
                                    children: popover => (
                                        <MultiSelectFilterPopover<string>
                                            {...popover}
                                            options={reasonOptions.map(o => ({ value: o.key, label: o.label }))}
                                            selected={filters.reasons}
                                            onToggle={reason => onFiltersChange({ ...filters, reasons: toggled(filters.reasons, reason) })}
                                            sort={popoverSort("reason")}
                                        />
                                    ),
                                }}
                            />
                        </TableCell>
                        <TableCell sx={TABLE_HEADER_CELL_SX}>
                            <ColumnHeaderFilter
                                label="Inputer name"
                                testId="write-off-header-inputer"
                                sortState={sortState("inputer")}
                                filter={{
                                    active: filters.inputers.length > 0,
                                    ariaLabel: "Filter by inputer",
                                    testId: "write-off-header-inputer",
                                    children: popover => (
                                        <MultiSelectFilterPopover<string>
                                            {...popover}
                                            options={inputerOptions.map(o => ({ value: o.key, label: o.label }))}
                                            selected={filters.inputers}
                                            onToggle={key => onFiltersChange({ ...filters, inputers: toggled(filters.inputers, key) })}
                                            searchable
                                            sort={popoverSort("inputer")}
                                        />
                                    ),
                                }}
                            />
                        </TableCell>
                        <TableCell sx={TABLE_HEADER_CELL_SX}>{sortOnly("date", "Date")}</TableCell>
                        {showMoney && (
                            <TableCell align="right" sx={TABLE_HEADER_CELL_SX}>{sortOnly("cost", "Cost (BD)")}</TableCell>
                        )}
                        <TableCell padding="checkbox" sx={TABLE_HEADER_CELL_SX} />
                    </TableRow>
                </TableHead>
                <TableBody>
                    {rows.length === 0 && (
                        <TableRow data-testid="write-off-empty">
                            <TableCell colSpan={columnCount} sx={{ color: "text.secondary" }}>
                                No entries match the filters
                                <Button
                                    size="small"
                                    onClick={() => onFiltersChange({ inputers: [], reasons: [], item: "" })}
                                    sx={{ ml: 1, textTransform: "none", fontWeight: 700, color: BRAND_RED }}
                                >
                                    Clear filters
                                </Button>
                            </TableCell>
                        </TableRow>
                    )}
                    {rows.map(({ entry, inputerName, cost }) => (
                        <TableRow key={entry.id} data-testid={`write-off-row-${entry.id}`} sx={TABLE_ROW_SX}>
                            <TableCell sx={{ fontWeight: 600 }}>{entry.itemName}</TableCell>
                            <TableCell sx={{ ...NOWRAP, fontVariantNumeric: "tabular-nums" }}>{formatWriteOffQuantity(entry.quantity, entry.unit)}</TableCell>
                            <TableCell>{entry.reasonLabel}</TableCell>
                            <TableCell>
                                {inputerName}
                                {entry.recordedByName && entry.recordedByName !== inputerName && (
                                    <Typography
                                        variant="caption"
                                        component="div"
                                        color="text.secondary"
                                        data-testid={`write-off-recorded-by-${entry.id}`}
                                    >
                                        by {entry.recordedByName}
                                    </Typography>
                                )}
                            </TableCell>
                            <TableCell sx={{ ...NOWRAP, color: "text.secondary" }}>{formatBahrainDateTime(entry.recordedAt) ?? "—"}</TableCell>
                            {showMoney && (
                                <TableCell align="right" sx={TABLE_MONEY_SX}>
                                    {cost !== null ? formatBd(cost) : (
                                        <Typography component="span" variant="caption" color="warning.main">uncosted</Typography>
                                    )}
                                </TableCell>
                            )}
                            <TableCell padding="checkbox">
                                {entry.deletable && (
                                    <IconButton
                                        aria-label="Delete spoilage entry"
                                        size="small"
                                        onClick={() => onDeleteClick(entry)}
                                        sx={TABLE_BIN_SX}
                                    >
                                        <DeleteOutlineIcon fontSize="small" />
                                    </IconButton>
                                )}
                            </TableCell>
                        </TableRow>
                    ))}
                    {hasMore && (
                        <TableRow ref={setSentinel} data-testid="write-off-load-more">
                            <TableCell colSpan={columnCount} align="center" sx={{ color: "text.secondary", py: 1.5 }}>
                                {loadingMore && <CircularProgress size={18} aria-label="Loading more entries" />}
                            </TableCell>
                        </TableRow>
                    )}
                </TableBody>
                {showMoney && (
                    <TableFooter>
                        <TableRow data-testid="write-off-total-row">
                            <TableCell colSpan={5} sx={TABLE_TOTAL_CELL_SX}>
                                Total
                            </TableCell>
                            <TableCell align="right" sx={TABLE_TOTAL_CELL_SX}>
                                {formatBd(summary.totalCost)}
                            </TableCell>
                            <TableCell padding="checkbox" sx={TABLE_TOTAL_CELL_SX} />
                        </TableRow>
                    </TableFooter>
                )}
            </Table>
        </TableContainer>
    );
}
