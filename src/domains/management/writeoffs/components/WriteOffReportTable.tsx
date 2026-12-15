import * as React from "react";
import { useEffect, useState } from "react";
import {
    Button, CircularProgress, IconButton, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography,
    useMediaQuery,
} from "@mui/material";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import { formatBahrainDateTime } from "../../../../shared/utils/timeUtils";
import { formatBd } from "../../statistics/components/business/businessFormat";
import { formatWriteOffQuantity } from "../writeOffQuantity";
import {
    TABLE_BIN_SX, TABLE_CONTAINER_SX, TABLE_HEADER_CELL_SX, TABLE_MONEY_SX, TABLE_ROW_SX,
} from "../../_shared/components/tableChrome";
import { ColumnHeaderFilter } from "../../accounting/components/ColumnHeaderFilter";
import type { HeaderSortState } from "../../accounting/components/ColumnHeaderFilter";
import theme, { BRAND_RED } from "../../../../shared/utils/theme";
import { NO_FILTERS, nextSort } from "../writeOffReportRows";
import type { WriteOffFilters, WriteOffReportRow, WriteOffSort, WriteOffSortColumn } from "../writeOffReportRows";
import type { WriteOffTO } from "../types";

type WriteOffReportTableProps = {
    rows: WriteOffReportRow[];
    /** MANAGER and above: adds the Cost column. The month's total sits in the top bar. */
    showMoney: boolean;
    /** True when a filter is set, so an empty table says why. */
    filtered: boolean;
    onDeleteClick: (entry: WriteOffTO) => void;
    onFiltersChange: (filters: WriteOffFilters) => void;
    sort: WriteOffSort | null;
    onSortChange: (sort: WriteOffSort | null) => void;
    /** More rows wait on the server; a row near the bottom asks for them when it scrolls into view. */
    hasMore: boolean;
    loadingMore: boolean;
    onLoadMore: () => void;
};

const NOWRAP = { whiteSpace: "nowrap" } as const;

/** Someone else typed the entry in for the inputer (a manager for a cook): worth a "by …" line. */
function recordedByOther(entry: WriteOffTO, inputerName: string): boolean {
    return Boolean(entry.recordedByName) && entry.recordedByName !== inputerName;
}

function firstName(fullName: string): string {
    return fullName.trim().split(/\s+/)[0] ?? fullName;
}

/**
 * The Inputer cell on a phone: one line cut with an ellipsis ("faisal by Salman"), since a full
 * "by Salman Jamal Abdulrahman …" stretched the column over the screen. Tapping it shows the whole
 * text; tapping again folds it back.
 */
function PhoneInputerCell({ entry, inputerName, expanded, onToggle }: {
    entry: WriteOffTO;
    inputerName: string;
    expanded: boolean;
    onToggle: () => void;
}): React.JSX.Element {
    const byOther = recordedByOther(entry, inputerName);
    const recordedBy = entry.recordedByName ?? "";
    return (
        <TableCell
            role="button"
            tabIndex={0}
            aria-expanded={expanded}
            aria-label={`Inputer: ${byOther ? `${inputerName} by ${recordedBy}` : inputerName}`}
            data-testid={`write-off-inputer-${entry.id}`}
            onClick={onToggle}
            onKeyDown={e => {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onToggle();
                }
            }}
            sx={{
                cursor: "pointer",
                maxWidth: expanded ? 200 : 130,
                ...(expanded ? {} : { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }),
            }}
        >
            {inputerName}
            {byOther && (
                <Typography
                    variant="caption"
                    component={expanded ? "div" : "span"}
                    color="text.secondary"
                    data-testid={`write-off-recorded-by-${entry.id}`}
                >
                    {expanded ? `by ${recordedBy}` : ` by ${firstName(recordedBy)}`}
                </Typography>
            )}
        </TableCell>
    );
}

/**
 * One month's spoilage entries as a single table in the sheet's column order, already filtered and
 * sorted by the server and loaded a page at a time as the bottom scrolls into view, in the
 * purchases table's look (see tableChrome). Every column header sorts on click (first direction,
 * the other, off); the filters sit in the filter bar above the table. Scrolls sideways inside its
 * own box on a phone, where the Inputer cell keeps to one line until tapped.
 */
export function WriteOffReportTable({
    rows, showMoney, filtered, onDeleteClick, onFiltersChange, sort, onSortChange, hasMore, loadingMore, onLoadMore,
}: WriteOffReportTableProps): React.JSX.Element {
    // A callback ref held in state: the table lives in a Dialog, whose portal mounts it a commit
    // later, so a useRef would still be null when the effect first runs.
    const [sentinel, setSentinel] = useState<HTMLElement | null>(null);
    const isPhone = useMediaQuery(theme.breakpoints.down("sm"));
    // Phone Inputer cells the user tapped open to their full text.
    const [expandedInputers, setExpandedInputers] = useState<ReadonlySet<number>>(new Set());
    const toggleInputer = (id: number): void => setExpandedInputers(current => {
        const next = new Set(current);
        if (next.has(id)) next.delete(id); else next.add(id);
        return next;
    });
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
                        <TableCell sx={TABLE_HEADER_CELL_SX}>{sortOnly("item", "Item")}</TableCell>
                        <TableCell sx={TABLE_HEADER_CELL_SX}>{sortOnly("quantity", "Weight/Unit")}</TableCell>
                        <TableCell sx={TABLE_HEADER_CELL_SX}>{sortOnly("reason", "Reason")}</TableCell>
                        <TableCell sx={TABLE_HEADER_CELL_SX}>{sortOnly("inputer", "Inputer name")}</TableCell>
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
                                    onClick={() => onFiltersChange(NO_FILTERS)}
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
                            {isPhone ? (
                                <PhoneInputerCell
                                    entry={entry}
                                    inputerName={inputerName}
                                    expanded={expandedInputers.has(entry.id)}
                                    onToggle={() => toggleInputer(entry.id)}
                                />
                            ) : (
                                <TableCell>
                                    {inputerName}
                                    {recordedByOther(entry, inputerName) && (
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
                            )}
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
            </Table>
        </TableContainer>
    );
}
