import React from "react";
import {Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tooltip, Typography} from "@mui/material";
import type {Kpi, KpiBlock} from "../../types";
import {formatBd, growthOf, shortMonthLabel} from "./businessFormat";
import GrowthBadge from "./GrowthBadge";

type Props = {
    blocks: KpiBlock[];
};

// KPIs where a rise is the bad direction, so the growth line is not painted green for it.
const LOWER_IS_BETTER = new Set(["foodCost", "primeCost", "primeCostPercent", "debtEquity"]);

function formatValue(kpi: Kpi): string {
    if (kpi.value === null) return "—";
    if (kpi.unit === "%") return `${kpi.value.toFixed(2)}%`;
    if (kpi.unit === "x") return `${kpi.value.toFixed(2)}x`;
    if (kpi.unit === "BD") return `${formatBd(kpi.value)} BHD`;
    return String(kpi.value);
}

/**
 * The KPIs as a table: one row per KPI, one column per month in the range, oldest to newest — the
 * same shape as the Monthly expenses and Profit & loss tables, so a month can be read against the
 * ones before it without opening anything else.
 *
 * <p>A KPI that could not be computed renders an em dash with the reason on hover — never a zero.
 * "0% margin" and "we cannot tell you the margin" look identical on a dashboard and mean opposite
 * things, and only one of them is ever true.
 */
export default function KpiBlockCard({blocks}: Props): React.JSX.Element {
    if (blocks.length === 0) {
        return (
            <Typography variant="body2" sx={{color: '#8a807a'}}>
                No months in this range.
            </Typography>
        );
    }

    const kpisByPeriod = new Map<string, Map<string, Kpi>>(
        blocks.map(block => [
            block.period,
            new Map(block.kpis.map(kpi => [kpi.key, kpi])),
        ]));

    // Row order and labels come from the newest month that has the KPI, so a KPI added in a later
    // month still gets a row and an older month simply shows a dash for it.
    const rows: Kpi[] = [];
    const seen = new Set<string>();
    for (const block of [...blocks].reverse()) {
        for (const kpi of kpisByPeriod.get(block.period)?.values() ?? []) {
            if (!seen.has(kpi.key)) {
                seen.add(kpi.key);
                rows.push(kpi);
            }
        }
    }
    const latest = blocks[blocks.length - 1];
    const order = new Map(latest.kpis.map((kpi, i) => [kpi.key, i]));
    rows.sort((a, b) => (order.get(a.key) ?? Number.MAX_SAFE_INTEGER) - (order.get(b.key) ?? Number.MAX_SAFE_INTEGER));

    return (
        <TableContainer sx={{overflowX: 'auto', WebkitOverflowScrolling: 'touch'}}>
            <Table size="small">
                <TableHead>
                    <TableRow>
                        <TableCell sx={{fontWeight: 'bold'}}>KPI</TableCell>
                        {blocks.map(block => (
                            <TableCell key={block.period} align="right" sx={{fontWeight: 'bold', whiteSpace: 'nowrap'}}>
                                {shortMonthLabel(block.period)}
                            </TableCell>
                        ))}
                    </TableRow>
                </TableHead>
                <TableBody>
                    {rows.map(row => (
                        <TableRow key={row.key} hover data-testid={`kpi-${row.key}`}>
                            <TableCell sx={{whiteSpace: 'nowrap'}}>
                                {row.label}
                                {/* The divisor lives here so a constant can never hide inside a KPI
                                    again -- the spreadsheet divided daily orders by a fixed 26. */}
                                {row.detail && (
                                    <Typography variant="caption" sx={{color: '#8a807a', display: 'block'}}>
                                        {row.detail}
                                    </Typography>
                                )}
                            </TableCell>
                            {blocks.map((block, index) => {
                                const kpi = kpisByPeriod.get(block.period)?.get(row.key);
                                const value = kpi ? formatValue(kpi) : "—";
                                const missing = !kpi || kpi.value === null;
                                // Previous month in the range, not the server's previousValue, so the
                                // growth always compares the two figures printed side by side.
                                const before = index > 0 ? kpisByPeriod.get(blocks[index - 1].period)?.get(row.key) : undefined;
                                const growth = kpi && before
                                    ? growthOf(kpi.value, before.value, kpi.unit === "%")
                                    : null;
                                return (
                                    <TableCell
                                        key={block.period}
                                        align="right"
                                        data-testid={`kpi-${row.key}-${block.period}`}
                                        sx={{
                                            whiteSpace: 'nowrap',
                                            fontVariantNumeric: 'tabular-nums',
                                            fontWeight: block === latest ? 'bold' : undefined,
                                            color: missing ? '#8a807a' : '#3b352c',
                                        }}
                                    >
                                        <Tooltip title={kpi?.unavailableReason ?? ""}>
                                            <span>{value}</span>
                                        </Tooltip>
                                        <GrowthBadge growth={growth}
                                                     lowerIsBetter={LOWER_IS_BETTER.has(row.key)}
                                                     testId={`kpi-${row.key}-${block.period}-growth`}/>
                                    </TableCell>
                                );
                            })}
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </TableContainer>
    );
}
