import React, {useMemo, useState} from "react";
import {Box, Table, TableBody, TableCell, TableHead, TableRow, TableSortLabel, Typography} from "@mui/material";
import {alpha} from "@mui/material/styles";
import {BRAND_RED} from "../../../../../shared/utils/theme";
import {formatBd} from "../business/businessFormat";
import {formatPrepTime} from "../performance/statsFormat";
import {TrendChip} from "../performance/TrendChip";
import {useStatsLayout} from "../../hooks/useStatsLayout";
import {
    formatShare,
    noCourierShare,
    relativeChange,
    sortByValue,
    visibleChannelKeys,
    worstIndices,
    type SortDirection,
} from "../../utils/dashboardMath";
import type {DashboardBranch, DashboardChannels, DeliveryAvailabilityStats} from "../../types";
import {ChannelLegend, ChannelMixBar} from "./ChannelMixBar";
import {DASHBOARD_CARD_SX, MissingValue, TEXT_PRIMARY, TEXT_SECONDARY} from "./DashboardTile";

type BranchRow = {
    id: string;
    name: string;
    revenue: number;
    previousRevenue: number;
    revenueChange: number | null;
    orders: number;
    aov: number | null;
    channels: DashboardChannels;
    newCustomers: number;
    noCourier: number | null;
    prepSeconds: number | null;
};

type ColumnKey = "name" | "revenue" | "change" | "orders" | "aov" | "mix" | "newCustomers" | "noCourier" | "prep";

type Column = {
    key: ColumnKey;
    label: string;
    /** Absent for columns that cannot be sorted or ranked (the channel mix). */
    value?: (row: BranchRow) => number | string | null;
    /** Absent for columns with no worst (the branch name). */
    higherIsBetter?: boolean;
    render: (row: BranchRow, noCourierReason: string) => React.ReactNode;
};

const COLUMNS: Column[] = [
    {key: "name", label: "Branch", value: row => row.name, render: row => row.name},
    {
        key: "revenue", label: "Revenue", value: row => row.revenue, higherIsBetter: true,
        render: row => `${formatBd(row.revenue)} BD`,
    },
    {
        key: "change", label: "vs previous", value: row => row.revenueChange, higherIsBetter: true,
        render: row => row.revenueChange === null && row.previousRevenue === 0 && row.revenue === 0
            ? <MissingValue reason="No revenue in either period"/>
            : <TrendChip current={row.revenue} previous={row.previousRevenue}/>,
    },
    {key: "orders", label: "Orders", value: row => row.orders, higherIsBetter: true, render: row => row.orders},
    {
        key: "aov", label: "AOV", value: row => row.aov, higherIsBetter: true,
        render: row => row.aov === null ? <MissingValue reason="No orders in this period"/> : `${formatBd(row.aov)} BD`,
    },
    {key: "mix", label: "Channel mix", render: () => null},
    {
        key: "newCustomers", label: "New customers", value: row => row.newCustomers, higherIsBetter: true,
        render: row => row.newCustomers,
    },
    {
        key: "noCourier", label: "No courier", value: row => row.noCourier, higherIsBetter: false,
        render: (row, reason) => row.noCourier === null ? <MissingValue reason={reason}/> : formatShare(row.noCourier),
    },
    {
        key: "prep", label: "Prep", value: row => row.prepSeconds, higherIsBetter: false,
        render: row => row.prepSeconds === null
            ? <MissingValue reason="No prep times were recorded in this period"/>
            : formatPrepTime(row.prepSeconds),
    },
];

// Nominal widths the bar is drawn at; they only decide which order counts fit inside a segment.
const TABLE_BAR_WIDTH_PX = 220;
const CARD_BAR_WIDTH_PX = 280;

function toRow(branch: DashboardBranch, availability: DeliveryAvailabilityStats | null | undefined): BranchRow {
    return {
        id: branch.branchId,
        name: branch.branchName,
        revenue: branch.current.revenue,
        previousRevenue: branch.previous.revenue,
        revenueChange: relativeChange(branch.current.revenue, branch.previous.revenue),
        orders: branch.current.orders,
        aov: branch.current.averageOrderValue,
        channels: branch.current.channels,
        newCustomers: branch.current.newCustomers,
        noCourier: noCourierShare(availability ?? null),
        prepSeconds: branch.current.averagePrepSeconds,
    };
}

/** The ids of the branches holding each column's worst value, computed once over every row. */
function worstByColumn(rows: BranchRow[]): Map<ColumnKey, Set<string>> {
    const result = new Map<ColumnKey, Set<string>>();
    for (const column of COLUMNS) {
        if (column.value === undefined || column.higherIsBetter === undefined) continue;
        const valueOf = column.value;
        const values = rows.map(row => {
            const value = valueOf(row);
            return typeof value === "number" ? value : null;
        });
        const indices = worstIndices(values, column.higherIsBetter);
        result.set(column.key, new Set(Array.from(indices).map(index => rows[index].id)));
    }
    return result;
}

const WORST_SX = {color: BRAND_RED, fontWeight: 700, backgroundColor: alpha(BRAND_RED, 0.08)};

type Sort = {key: ColumnKey; direction: SortDirection} | null;

type Props = {
    branches: DashboardBranch[];
    availabilityByBranch: Record<string, DeliveryAvailabilityStats | null>;
    /** Why a branch's no-courier figure is missing, when it is. */
    noCourierReason: string;
};

/**
 * One row per selected branch, so the branches can be read against each other. The worst value in
 * each column is red; clicking a header sorts by it. On a phone the table becomes one card per
 * branch with the same figures, because eight columns do not fit across a phone.
 */
export function BranchesComparison({branches, availabilityByBranch, noCourierReason}: Props): JSX.Element {
    const isPhone = useStatsLayout() === "mobile";
    const [sort, setSort] = useState<Sort>(null);

    const rows = useMemo(
        () => branches.map(branch => toRow(branch, availabilityByBranch[branch.branchId])),
        [branches, availabilityByBranch],
    );
    const worst = useMemo(() => worstByColumn(rows), [rows]);
    const legendChannels = useMemo(() => visibleChannelKeys(rows.map(row => row.channels)), [rows]);

    const sortedRows = useMemo(() => {
        if (sort === null) return rows;
        const column = COLUMNS.find(c => c.key === sort.key);
        if (column?.value === undefined) return rows;
        return sortByValue(rows, column.value, sort.direction);
    }, [rows, sort]);

    const onSort = (key: ColumnKey): void => {
        setSort(prev => {
            if (prev?.key === key) return {key, direction: prev.direction === "asc" ? "desc" : "asc"};
            // Names read A→Z first; figures read biggest first.
            return {key, direction: key === "name" ? "asc" : "desc"};
        });
    };

    const isWorst = (key: ColumnKey, row: BranchRow): boolean => worst.get(key)?.has(row.id) ?? false;

    if (isPhone) {
        return (
            <Box data-testid="branches-cards">
                <Box sx={{mb: 1}}><ChannelLegend channels={legendChannels}/></Box>
                {sortedRows.map(row => (
                    <Box key={row.id} data-testid={`branch-card-${row.id}`} sx={{...DASHBOARD_CARD_SX, p: 1.5, mb: 1}}>
                        <Typography variant="subtitle2" fontWeight="bold" sx={{color: TEXT_PRIMARY, mb: 1}}>
                            {row.name}
                        </Typography>
                        <Box sx={{display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1, mb: 1}}>
                            {COLUMNS.filter(c => c.key !== "name" && c.key !== "mix").map(column => (
                                <Box
                                    key={column.key}
                                    data-worst={isWorst(column.key, row) ? "true" : undefined}
                                    sx={{borderRadius: 1, px: 0.5, ...(isWorst(column.key, row) ? WORST_SX : {})}}
                                >
                                    <Typography variant="caption" sx={{color: TEXT_SECONDARY, display: "block"}}>
                                        {column.label}
                                    </Typography>
                                    <Typography variant="body2" component="div" sx={{fontWeight: 600, color: "inherit"}}>
                                        {column.render(row, noCourierReason)}
                                    </Typography>
                                </Box>
                            ))}
                        </Box>
                        <ChannelMixBar channels={row.channels} barWidthPx={CARD_BAR_WIDTH_PX}/>
                    </Box>
                ))}
            </Box>
        );
    }

    return (
        <Box data-testid="branches-table" sx={{...DASHBOARD_CARD_SX, p: 1.5}}>
            <Box sx={{display: "flex", justifyContent: "flex-end", mb: 1}}><ChannelLegend channels={legendChannels}/></Box>
            <Box sx={{overflowX: "auto"}}>
                <Table size="small">
                    <TableHead>
                        <TableRow>
                            {COLUMNS.map(column => (
                                <TableCell
                                    key={column.key}
                                    sortDirection={sort?.key === column.key ? sort.direction : false}
                                    sx={{fontWeight: 700, color: TEXT_SECONDARY, whiteSpace: "nowrap",
                                        minWidth: column.key === "mix" ? TABLE_BAR_WIDTH_PX : undefined}}
                                >
                                    {column.value === undefined ? column.label : (
                                        <TableSortLabel
                                            active={sort?.key === column.key}
                                            direction={sort?.key === column.key ? sort.direction : "desc"}
                                            onClick={() => onSort(column.key)}
                                        >
                                            {column.label}
                                        </TableSortLabel>
                                    )}
                                </TableCell>
                            ))}
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {sortedRows.map(row => (
                            <TableRow key={row.id} data-testid={`branch-row-${row.id}`}>
                                {COLUMNS.map(column => (
                                    <TableCell
                                        key={column.key}
                                        data-testid={`branch-cell-${row.id}-${column.key}`}
                                        data-worst={isWorst(column.key, row) ? "true" : undefined}
                                        sx={{
                                            whiteSpace: "nowrap",
                                            color: TEXT_PRIMARY,
                                            fontWeight: column.key === "name" ? 700 : 400,
                                            ...(isWorst(column.key, row) ? WORST_SX : {}),
                                        }}
                                    >
                                        {column.key === "mix"
                                            ? <ChannelMixBar channels={row.channels} barWidthPx={TABLE_BAR_WIDTH_PX}/>
                                            : column.render(row, noCourierReason)}
                                    </TableCell>
                                ))}
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </Box>
        </Box>
    );
}
