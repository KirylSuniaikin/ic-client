import React, {useEffect, useMemo, useState} from "react";
import {fetchLatestConsumptionReport} from "../../../../shared/api/management";
import {ConsumptionProductTO, ConsumptionReportTO} from "../types";
import {SpendHistoryDialog} from "./SpendHistoryDialog";
import CollapsibleCard from "../../statistics/components/business/CollapsibleCard";
import {CONSUMPTION_SORTS, distinctVendors, filterRows, NO_VENDOR, Row, sortRows, summarizeRows} from "../consumptionRows";
import type {ConsumptionSort} from "../consumptionRows";
import {DataGrid, GridColDef, GridSortModel} from "@mui/x-data-grid";
import { getDaysInMonth } from "date-fns";
import ReportCardDownload from "../../_shared/components/ReportCardDownload";
import {parseYearMonthFromTitle} from "../../statistics/reportExport";
import type {StaffRoles} from "../../../auth/types";
import {Box, ButtonBase, Chip, Typography, useMediaQuery} from "@mui/material";
import theme from "../../../../shared/utils/theme";
import {TableFilterBar, TableTotal} from "../../_shared/components/TableFilterBar";

type Props = {
    branchId: string;
    role?: StaffRoles | null;
}

function countMondays(year: number, month1to12: number): number {
    let count = 0;
    const days = getDaysInMonth(new Date(year, month1to12 - 1, 1));
    for (let d = 1; d <= days; d++) {
        const w = new Date(year, month1to12 - 1, d).getDay(); // 0..6, Mon=1
        if (w === 1) count++;
    }
    return count;
}

export function ConsumptionStatistics({branchId, role}: Props) {
    const [report, setReport] = useState<ConsumptionReportTO | null>(null);
    const [loading, setLoading] = useState(true);
    const [err, setErr] = useState<string | null>(null);
    const [nameQuery, setNameQuery] = useState("");
    const [vendorFilter, setVendorFilter] = useState("");
    const [sortModel, setSortModel] = useState<GridSortModel>([]);
    const isPhone = useMediaQuery(theme.breakpoints.down("sm"));
    // product "" = the whole filtered selection; vendor "" = every vendor.
    const [history, setHistory] = useState<{vendor: string; product: string} | null>(null);


    useEffect(() => {
        setLoading(true);
        (async () => {
            try {
                const r = await fetchLatestConsumptionReport(branchId.toString());
                setReport(r);
            } catch (e: any) {
                setErr(e?.message ?? "Failed to load");
            } finally {
                setLoading(false);
            }
        })();
    }, [branchId]);

    const meta = useMemo(() => {
        if (!report) return null;
        const parsed = parseYearMonthFromTitle(report.title);
        if (!parsed) return null;
        const days = getDaysInMonth(new Date(parsed.year, parsed.month - 1, 1));
        const mondays = countMondays(parsed.year, parsed.month);
        const shifts = Math.max(1, days - mondays);
        return { ...parsed, days, mondays, shifts };
    }, [report]);

    const rows = useMemo<Row[]>(() => {
        if (!report) return [];
        const shifts = meta?.shifts ?? 30;
        return (report.consumptionProducts ?? [])
            .map<Row>((p: ConsumptionProductTO, idx) => {
                const usage = p.quantity ?? 0;
                const spent = p.spent ?? 0;
                return {
                    id: idx,
                    name: p.productName,
                    vendor: p.vendorName ?? "",
                    spent,
                    usage,
                    usagePerWeek: usage / 4.3,
                    usagePerShift: usage / shifts,
                };
            })
            .sort((a, b) => b.spent - a.spent);
    }, [report, meta]);

    const vendors = useMemo(() => distinctVendors(rows), [rows]);
    const visibleRows = useMemo(() => filterRows(rows, nameQuery, vendorFilter), [rows, nameQuery, vendorFilter]);
    const summary = useMemo(() => summarizeRows(visibleRows), [visibleRows]);
    // The grid sorts by its headers; the phone list and the sheet's "Sort by" read the same model,
    // so switching layouts keeps the order. No model = the report's own order, biggest spend first.
    const sort: ConsumptionSort = CONSUMPTION_SORTS.find(c => c.value === sortModel[0]?.field)?.value ?? "spent";
    const phoneRows = useMemo(() => sortRows(visibleRows, sort), [visibleRows, sort]);
    const vendorOptions = useMemo(
        () => [...vendors.map(v => ({value: v, label: v})), {value: NO_VENDOR, label: "No vendor"}],
        [vendors],
    );
    const openHistory = (): void => setHistory({vendor: vendorFilter === NO_VENDOR ? "" : vendorFilter, product: ""});

    const money = (p: {value?: unknown}) => (p.value as number).toFixed(3);
    const columns: GridColDef<Row>[] = [
        { field: "name", headerName: "Name", flex: 1, minWidth: 200 },
        {
            field: "vendor", headerName: "Vendor", width: 180,
            renderCell: (p) => p.value ? <Chip label={p.value as string} size="small" variant="outlined" /> : <Typography color="text.disabled">—</Typography>,
        },
        { field: "spent", headerName: "Spent (BD)", width: 130, type: "number", renderCell: (p) => (
                <ButtonBase
                    onClick={() => setHistory({vendor: "", product: p.row.name})}
                    aria-label={`Show purchase history of ${p.row.name}`}
                    sx={{fontWeight: 700, fontSize: "inherit", textDecoration: "underline dotted", textUnderlineOffset: 4}}
                >
                    {money(p)}
                </ButtonBase>
            ),
        },
        { field: "usage", headerName: "Usage", width: 110, type: "number", renderCell: money },
        { field: "usagePerWeek", headerName: "Usage / Week", width: 140, type: "number", renderCell: money },
        { field: "usagePerShift", headerName: "Usage / Shift", width: 140, type: "number", renderCell: money },
    ];

    return (
        <CollapsibleCard
            title={report?.title ?? "Consumption"}
            cropTitle
            // Shut, the card is just its name, download and expand: the total (which opens the
            // spend history) waits inside, so the header fits one line on a phone.
            action={report && (
                <Box sx={{display: "flex", alignItems: "center", gap: 0.5}}>
                    {/* branchId is comma-joined when several branches are selected; the export takes one. */}
                    <ReportCardDownload
                        title={report.title}
                        branchId={branchId.includes(",") ? null : branchId}
                        type="CONSUMPTION"
                        role={role}
                    />
                </Box>
            )}
        >
            <Box sx={{ pb: 2, display: "flex", flexDirection: "column", gap: 1.5 }}>
                {report?.missingBranches && report.missingBranches.length > 0 && (
                    <Typography variant="caption" color="error">
                        No report for this month from: {report.missingBranches.join(", ")} — totals below are partial.
                    </Typography>
                )}
                {report && (
                    <Box sx={{display: "flex", justifyContent: "flex-end", mt: -0.5}}>
                        <TableTotal amount={summary.total} onClick={openHistory} ariaLabel="Show 6 month purchase history"/>
                    </Box>
                )}
                <TableFilterBar
                    search={nameQuery}
                    onSearchChange={setNameQuery}
                    searchPlaceholder="Search product"
                    filters={[{key: "vendor", label: "Vendor", value: vendorFilter || null, options: vendorOptions}]}
                    onFilterChange={(_, value) => setVendorFilter(value ?? "")}
                    shown={summary.count}
                    total={rows.length}
                    sort={{
                        value: sort,
                        choices: CONSUMPTION_SORTS,
                        onChange: (value) => {
                            const picked = CONSUMPTION_SORTS.find(c => c.value === value);
                            if (picked) setSortModel([{field: picked.value, sort: picked.value === "name" ? "asc" : "desc"}]);
                        },
                    }}
                    onClear={() => { setNameQuery(""); setVendorFilter(""); }}
                />
            </Box>
            {isPhone ? (
                <Box data-testid="consumption-list" sx={{borderTop: 1, borderColor: "divider"}}>
                    {phoneRows.map(r => (
                        <Box key={r.id} sx={{display: "flex", justifyContent: "space-between", gap: 1, py: 1.25, borderBottom: 1, borderColor: "divider"}}>
                            <Box sx={{minWidth: 0}}>
                                <Typography sx={{fontWeight: 700, fontSize: 14}}>{r.name}</Typography>
                                <Typography variant="caption" color="text.secondary">
                                    {[r.vendor || null, `usage ${r.usage.toFixed(3)}`, `${r.usagePerWeek.toFixed(1)} / week`, `${r.usagePerShift.toFixed(1)} / shift`]
                                        .filter(Boolean).join(" · ")}
                                </Typography>
                            </Box>
                            <ButtonBase
                                onClick={() => setHistory({vendor: "", product: r.name})}
                                aria-label={`Show purchase history of ${r.name}`}
                                sx={{fontWeight: 700, fontSize: 14, whiteSpace: "nowrap", alignSelf: "flex-start", textDecoration: "underline dotted", textUnderlineOffset: 4}}
                            >
                                {r.spent.toFixed(3)}
                            </ButtonBase>
                        </Box>
                    ))}
                </Box>
            ) : (
            <Box sx={{ height: 560, width: "100%" }}>
                <DataGrid
                    rows={visibleRows}
                    columns={columns}
                    loading={loading}
                    rowHeight={46}
                    disableRowSelectionOnClick
                    disableColumnFilter
                    disableColumnMenu
                    sortModel={sortModel}
                    onSortModelChange={setSortModel}
                    pageSizeOptions={[10, 25, 50]}
                    initialState={{ pagination: { paginationModel: { pageSize: 25 } } }}
                    sx={{
                        border: 0,
                        borderTop: 1,
                        borderColor: "divider",
                        "& .MuiDataGrid-columnSeparator": { display: "none" },
                        "& .MuiDataGrid-columnHeaders": { borderColor: "divider" },
                        "& .MuiDataGrid-columnHeaderTitle": {
                            fontSize: 12, fontWeight: 600, textTransform: "uppercase", letterSpacing: 0.4, color: "text.secondary",
                        },
                        "& .MuiDataGrid-cell": { borderColor: "divider", fontVariantNumeric: "tabular-nums" },
                        "& .MuiDataGrid-cell:focus, & .MuiDataGrid-cell:focus-within": { outline: "none" },
                        "& .MuiDataGrid-footerContainer": { borderColor: "divider" },
                    }}
                />
            </Box>
            )}
            {err && <Typography color="error" sx={{ pt: 2 }}>{err}</Typography>}
            <SpendHistoryDialog
                open={history !== null}
                onClose={() => setHistory(null)}
                branchId={branchId}
                vendor={history?.vendor ?? ""}
                product={history?.product ?? ""}
            />
        </CollapsibleCard>
    );
}
