import React, {useMemo} from "react";
import {DataGrid, GridColDef} from "@mui/x-data-grid";
import {
    GRAMS_BY_TYPE,
    makeTotalsDynamic,
} from "../../dough/mappers/doughMapper";
import dayjs from "dayjs";
import {Typography} from "@mui/material";
import CollapsibleCard from "./business/CollapsibleCard";
import {formatStockAmount} from "../../../../shared/utils/unitFormat";
import {DoughUsageRow, DoughUsageTO} from "../types";

type Props = {
    rows: DoughUsageTO[];
};

export function DoughUsageTable({rows}: Props) {
    const dateKeys = useMemo(() => {
        if (!rows || rows.length === 0) return [];
        // Only days some dough was used: an all-zero day is just a column of dashes.
        const used = new Set(rows.flatMap(r => r.history.filter(h => (h.quantity ?? 0) > 0).map(h => h.date)));
        return rows[0].history
            .map(h => h.date)
            .filter(date => used.has(date))
            .sort((a, b) => a.localeCompare(b));
    }, [rows]);

    const flatData = useMemo<DoughUsageRow[]>(() => {
        return (rows || []).map((r) => {
            const row: DoughUsageRow = {
                id: r.doughType,
                doughType: r.doughType,
            };
            r.history.forEach((h) => {
                row[h.date] = h.quantity;
            });
            return row;
        });
    }, [rows]);

    const totalsByDate = useMemo<Record<string, number>>(() => {
        const totals: Record<string, number> = {};
        for (const date of dateKeys) {
            totals[date] = flatData.reduce((sum, r) => {
                const gramsPerUnit = GRAMS_BY_TYPE[r.doughType] ?? 0;
                const count = (r[date] as number) ?? 0;
                return sum + count * gramsPerUnit;
            }, 0);
        }
        return totals;
    }, [flatData, dateKeys]);

    const dataWithTotal = useMemo(() => {
        if (!flatData.length) return [];
        const totalRow = makeTotalsDynamic(flatData, dateKeys);
        return [...flatData, totalRow];
    }, [flatData, dateKeys]);

    const renderQtyCell = (dateKey: string): GridColDef<DoughUsageRow>["renderCell"] => {
        return (params) => {
            const row = params.row;
            if (row.isTotal) return;

            const count = Number(row[dateKey] ?? 0);
            if (count === 0) return <span style={{ opacity: 0.3 }}>-</span>;

            const gramsPerUnit = GRAMS_BY_TYPE[row.doughType] ?? 0;
            const grams = Math.round(count * gramsPerUnit);
            const totalGramsDay = totalsByDate[dateKey] || 0;

            const pct = totalGramsDay > 0
                ? ((grams / totalGramsDay) * 100).toFixed(1)
                : "0.0";

            return (
                <span>
                    {count} <span style={{ opacity: 0.6, fontSize: "0.85em" }}>({formatStockAmount(grams, "GRAMS", 2)}, {pct}%)</span>
                </span>
            );
        };
    };

    const formatHeader = (dateStr: string) => {
        const d = dayjs(dateStr);
        return `${d.format("dddd")} (${d.format("DD.MM")})`;
    };

    const columns = useMemo<GridColDef<DoughUsageRow>[]>(() => [
        { field: "doughType", headerName: "Dough type", width: 160, frozen: true },
        ...dateKeys.map((dateStr) => ({
            field: dateStr,
            headerName: formatHeader(dateStr),
            minWidth: 180,
            flex: 1,
            sortable: false,
            filterable: false,
            renderCell: (p) =>
                p.row.isTotal
                    ? <b>{formatStockAmount((p.value as number) ?? 0, "GRAMS", 2)}</b>
                    : renderQtyCell(dateStr)(p),
        })),
    ], [dateKeys, totalsByDate]);

    return (
        <CollapsibleCard title="Dough Usage">
            {dateKeys.length === 0 ? (
                <Typography variant="body2" color="text.secondary" data-testid="dough-usage-empty" sx={{py: 1}}>
                    No dough used yet.
                </Typography>
            ) : (
            <DataGrid
                rows={dataWithTotal}
                getRowId={(r) => r.doughType}
                columns={columns}
                hideFooter
                disableRowSelectionOnClick
                sx={{
                    borderRadius: 3,
                    pt: 1,
                    "& .MuiDataGrid-columnHeaders": { fontWeight: 700 },
                    "& .MuiDataGrid-row:hover": { backgroundColor: "action.hover" },
                }}
            />
            )}
        </CollapsibleCard>
    );
}