import React, {useCallback, useMemo, useState} from "react";
import {Alert, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography} from "@mui/material";
import type {ChannelField, ChannelPerformanceMonth, ChannelPerformanceRow as ChannelRow} from "../../types";
import {CHANNEL_FIELD_LABELS, formatBd, growthOf, parseCellInput, shortMonthLabel} from "./businessFormat";
import GrowthBadge from "./GrowthBadge";
import {ChannelCell, PILL_TEXT_INSET} from "./ChannelPerformanceRow";
import {channelCellKey} from "../../hooks/useBusinessStats";
import ErrorSnackbar from "../../../../../shared/components/ErrorSnackbar";

type Props = {
    months: ChannelPerformanceMonth[];
    /** channelCellKeys with a save queued or in flight. */
    saving: ReadonlySet<string>;
    /** channelCellKeys whose last save failed, with why. */
    errors: ReadonlyMap<string, string>;
    onSaveCell: (period: string, channelKey: string, field: ChannelField, value: number | null) => void;
    onRevertRow: (period: string, channelKey: string) => void;
};

// Fixed widths, so a cell's content can never resize its column, and the months stay in reach of
// each other on a laptop instead of spreading across the whole card.
const CHANNEL_COLUMN_WIDTH = 132;
const MONTH_COLUMN_WIDTH = 124;
const TOTAL_COLUMN_WIDTH = 124;

const headSx = {fontWeight: "bold", whiteSpace: "nowrap"} as const;
const figureSx = {px: 1, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums"} as const;
const totalSx = {...figureSx, fontWeight: "bold"} as const;

type MetricKey = ChannelField | "netRevenue" | "commission";

type Metric = {
    key: MetricKey;
    label: string;
    /** Editable metrics are inputs in every cell; the rest are computed from them. */
    editable: boolean;
};

// Blocks stacked, months across — the same shape as Monthly expenses, so a channel's figure can be
// read against the same channel in the months before it.
const METRICS: Metric[] = [
    {key: "orders", label: "Orders", editable: true},
    {key: "grossRevenue", label: "Gross revenue", editable: true},
    {key: "appFees", label: "App fees", editable: true},
    {key: "netRevenue", label: "Net revenue", editable: false},
    {key: "commission", label: "Commission", editable: false},
];

function rowFigure(row: ChannelRow, key: MetricKey): number | null {
    switch (key) {
        case "orders": return row.effectiveOrders;
        case "grossRevenue": return row.effectiveGrossRevenue;
        case "appFees": return row.effectiveAppFees;
        case "netRevenue": return row.netRevenue;
        case "commission": return row.appCommissionPercent;
    }
}

function monthTotal(month: ChannelPerformanceMonth, key: MetricKey): number | null {
    switch (key) {
        case "orders": return month.totalOrders;
        case "grossRevenue": return month.totalGrossRevenue;
        case "appFees": return month.totalAppFees;
        case "netRevenue": return month.totalNetRevenue;
        case "commission": return null;
    }
}

function formatFigure(key: MetricKey, value: number | null): string {
    if (value === null) return "—";
    if (key === "orders") return String(value);
    if (key === "commission") return `${value.toFixed(1)}%`;
    return formatBd(value);
}

/** Sum over the months that have a figure; null when none does, so a dash never reads as a zero. */
function sumOf(values: (number | null)[]): number | null {
    const present = values.filter((v): v is number => v !== null);
    return present.length === 0 ? null : present.reduce((a, b) => a + b, 0);
}

/**
 * Channel performance, months across.
 *
 * <p>Orders and gross revenue are live from our own order records; app fees have no source but
 * this table. All three can be overridden, because the Keeta scraper and the Keeta manager portal
 * disagree and the human number has to win.
 *
 * <p>Every figure in the first three blocks is an input that is always there, so nothing changes
 * size between reading and editing. Every edited cell is tinted and says what the live figure was,
 * and an edit can be reverted — an override that hides its own origin cannot be reviewed, and one
 * that cannot be removed is a trap.
 */
export default function ChannelPerformanceCard(
    {months, saving, errors, onSaveCell, onRevertRow}: Props
): React.JSX.Element {
    const [inputError, setInputError] = useState<string | null>(null);

    // Newest month's channels first, then any channel only an older month had, so a channel that
    // stopped trading still keeps its row in the months it traded.
    const channels = useMemo(() => {
        const seen = new Map<string, string>();
        for (const month of [...months].reverse()) {
            for (const row of month.rows) {
                if (!seen.has(row.channelKey)) seen.set(row.channelKey, row.channelLabel);
            }
        }
        return Array.from(seen, ([key, label]) => ({key, label}));
    }, [months]);

    const handleCommitCell = useCallback((row: ChannelRow, field: ChannelField, raw: string): void => {
        const parsed = parseCellInput(raw, field === "orders");
        if (parsed.kind === "invalid") {
            // The input then shows the saved figure again, so the snackbar is the only place
            // that says what happened to what was typed.
            setInputError(`${row.channelLabel} ${CHANNEL_FIELD_LABELS[field]} (${shortMonthLabel(row.period)}): `
                + `“${raw.trim()}” ${parsed.reason} — nothing was saved.`);
            return;
        }
        onSaveCell(row.period, row.channelKey, field, parsed.value);
    }, [onSaveCell]);

    const handleRevert = useCallback((row: ChannelRow): void => {
        onRevertRow(row.period, row.channelKey);
    }, [onRevertRow]);

    // Enter saves and moves down the same column of the same block, the spreadsheet habit for
    // entering one fee per channel. Only focus moves here: the blur that follows is the one place
    // a save starts.
    const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLElement>): void => {
        if (e.key !== "Enter" || !(e.target instanceof HTMLInputElement)) return;
        const {field, period} = e.target.dataset;
        if (!field || !period) return;
        e.preventDefault();
        const column = Array.from(e.currentTarget.querySelectorAll<HTMLInputElement>(
            `input[data-field="${field}"][data-period="${period}"]`));
        const next = column[column.indexOf(e.target) + 1];
        if (next) next.focus();
        else e.target.blur();
    }, []);

    const hasOrders = months.some(m => m.rows.length > 0);
    if (months.length === 0 || !hasOrders) {
        return (
            <Typography variant="body2" sx={{color: '#8a807a'}}>
                No orders in this range yet.
            </Typography>
        );
    }

    const columnCount = months.length + 2;
    const tableWidth = CHANNEL_COLUMN_WIDTH + (months.length + 1) * MONTH_COLUMN_WIDTH;
    const feesMissing = months.some(m => m.appFeesMissing);

    const previousFigure = (index: number, channelKey: string, metric: Metric): number | null => {
        const row = index > 0 ? months[index - 1].rows.find(r => r.channelKey === channelKey) : undefined;
        return row ? rowFigure(row, metric.key) : null;
    };

    const renderCells = (channelKey: string, metric: Metric): React.JSX.Element[] => months.map((month, index) => {
        const row = month.rows.find(r => r.channelKey === channelKey);
        if (!row) {
            return <TableCell key={month.period} align="right" sx={{...figureSx, color: '#8a807a'}}>—</TableCell>;
        }
        if (metric.editable) {
            const field = metric.key as ChannelField;
            const cellKey = channelCellKey(row.period, row.channelKey, field);
            return (
                <ChannelCell
                    key={month.period}
                    row={row}
                    field={field}
                    previous={previousFigure(index, channelKey, metric)}
                    saving={saving.has(cellKey)}
                    error={errors.get(cellKey) ?? null}
                    onCommitCell={handleCommitCell}
                    onRevert={handleRevert}
                />
            );
        }
        return (
            <TableCell key={month.period} align="right" sx={figureSx}>
                {formatFigure(metric.key, rowFigure(row, metric.key))}
                <GrowthBadge
                    growth={growthOf(rowFigure(row, metric.key), previousFigure(index, channelKey, metric),
                        metric.key === "commission")}
                    lowerIsBetter={metric.key === "commission"}
                    testId={`growth-${metric.key}-${channelKey}-${month.period}`}/>
            </TableCell>
        );
    });

    // One channel's figure across the whole range. A commission over the range is fees over gross
    // for the months that have a fee, not an average of monthly percentages.
    const rowRangeTotal = (channelKey: string, metric: Metric): number | null => {
        const rows = months.map(m => m.rows.find(r => r.channelKey === channelKey) ?? null);
        if (metric.key === "commission") {
            const withFee = rows.filter((r): r is ChannelRow =>
                r !== null && r.effectiveAppFees !== null && r.effectiveGrossRevenue !== null);
            const gross = sumOf(withFee.map(r => r.effectiveGrossRevenue));
            const fees = sumOf(withFee.map(r => r.effectiveAppFees));
            return gross === null || fees === null || gross === 0 ? null : (fees / gross) * 100;
        }
        return sumOf(rows.map(r => (r ? rowFigure(r, metric.key) : null)));
    };

    return (
        <>
            <Typography variant="caption" component="p" sx={{color: '#8a807a', mb: 0.5}}>
                Figures in the boxes are editable · Enter saves and moves down · Esc cancels
            </Typography>

            <TableContainer sx={{overflowX: 'auto', WebkitOverflowScrolling: 'touch'}}>
                <Table size="small" sx={{tableLayout: 'fixed', width: tableWidth, minWidth: tableWidth}}>
                    <colgroup>
                        <col style={{width: CHANNEL_COLUMN_WIDTH}}/>
                        {months.map(m => <col key={m.period} style={{width: MONTH_COLUMN_WIDTH}}/>)}
                        <col style={{width: TOTAL_COLUMN_WIDTH}}/>
                    </colgroup>
                    <TableHead>
                        <TableRow>
                            <TableCell sx={headSx}>Channel</TableCell>
                            {months.map(m => (
                                <TableCell key={m.period} align="right" sx={{...headSx, pr: PILL_TEXT_INSET}}>
                                    {shortMonthLabel(m.period)}
                                </TableCell>
                            ))}
                            <TableCell align="right" sx={{...headSx, px: 1}}>Total</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody onKeyDown={handleKeyDown}>
                        {METRICS.map(metric => (
                            <React.Fragment key={metric.key}>
                                <TableRow>
                                    <TableCell colSpan={columnCount}
                                               sx={{backgroundColor: '#f1eae4', fontWeight: 'bold', color: '#3b352c',
                                                   borderBottom: 'none'}}>
                                        {metric.label}
                                    </TableCell>
                                </TableRow>
                                {channels.map(channel => (
                                    <TableRow key={channel.key} hover>
                                        <TableCell sx={{whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis"}}>
                                            {channel.label}
                                        </TableCell>
                                        {renderCells(channel.key, metric)}
                                        <TableCell align="right" sx={totalSx}>
                                            {formatFigure(metric.key, rowRangeTotal(channel.key, metric))}
                                        </TableCell>
                                    </TableRow>
                                ))}
                                {/* No total for commission: a percentage has no sum, and one blended
                                    figure per month would read as a channel. */}
                                {metric.key !== "commission" && (
                                    <TableRow>
                                        <TableCell sx={{fontWeight: 'bold'}}>Total</TableCell>
                                        {months.map((month, index) => (
                                            <TableCell key={month.period} align="right"
                                                       sx={{...totalSx, pr: PILL_TEXT_INSET}}>
                                                {formatFigure(metric.key, monthTotal(month, metric.key))}
                                                <GrowthBadge
                                                    growth={growthOf(monthTotal(month, metric.key),
                                                        index > 0 ? monthTotal(months[index - 1], metric.key) : null)}
                                                    lowerIsBetter={metric.key === "appFees"}
                                                    testId={`growth-${metric.key}-total-${month.period}`}/>
                                            </TableCell>
                                        ))}
                                        <TableCell align="right" sx={totalSx}>
                                            {formatFigure(metric.key, sumOf(months.map(m => monthTotal(m, metric.key))))}
                                        </TableCell>
                                    </TableRow>
                                )}
                            </React.Fragment>
                        ))}
                    </TableBody>
                </Table>
            </TableContainer>

            {/* Below the table, not above it: it comes and goes as fees are typed in, and
                above the rows it would move them under the pointer mid-entry. */}
            {feesMissing && (
                <Alert severity="warning" sx={{mt: 2, borderRadius: 2, maxWidth: 960}}>
                    A channel has revenue with no app fee entered, which overstates
                    profit. No channel is fee-free — even pick-up carries a card-gateway cut.
                </Alert>
            )}

            <ErrorSnackbar
                open={inputError !== null}
                severity="error"
                message={inputError ?? ""}
                handleClose={() => setInputError(null)}
                duration={6000}
            />
        </>
    );
}
