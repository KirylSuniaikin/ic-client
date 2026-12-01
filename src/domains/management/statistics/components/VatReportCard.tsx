import React, {useState} from "react";
import {Box, Button, CircularProgress, Divider, Typography} from "@mui/material";
import PercentRoundedIcon from "@mui/icons-material/PercentRounded";
import CalendarTodayRoundedIcon from "@mui/icons-material/CalendarTodayRounded";
import {endOfDay, format, isSameDay, isSameYear, startOfDay, startOfMonth} from "date-fns";
import {logger} from "../../../../shared/utils/logger";
import {getVatStats} from "../../../../shared/api/management";
import {splitGrossVat} from "../../../../shared/utils/decimalUtils";
import {BRAND_RED} from "../../../../shared/utils/theme";
import type {DateRangeState} from "../types";
import {DateRangePickerPopover} from "./performance/DateRangePickerPopover";
import {PICKER_PILL_SX} from "./pickerPill";
import {REPORT_CTA_SX, ReportCardShell, ReportInlineError} from "./reports/ReportCardShell";

type Stats = {
    totalOrders: number;
    totalRevenue: number;
    branchName: string;
}

type VatReport = {
    stats: Stats;
    period: string;
}

const API_DATE = "yyyy-MM-dd";

/** "1 Nov — 30 Nov 2026"; the year is written once unless the range crosses one. */
export function formatVatPeriod(start: Date, end: Date): string {
    if (isSameDay(start, end)) return format(end, "d MMM yyyy");
    const startFormat = isSameYear(start, end) ? "d MMM" : "d MMM yyyy";
    return `${format(start, startFormat)} — ${format(end, "d MMM yyyy")}`;
}

function defaultRange(): DateRangeState[] {
    const today = new Date();
    return [{startDate: startOfMonth(today), endDate: endOfDay(today), key: "selection"}];
}

function SummaryRow({label, value}: { label: string; value: string }): JSX.Element {
    return (
        <Box sx={{display: "flex", justifyContent: "space-between", gap: 2, py: 0.5}}>
            <Typography variant="body2" sx={{color: "#8a807a"}}>{label}</Typography>
            <Typography variant="body2" sx={{color: "#3b352c", fontWeight: 600, textAlign: "right"}}>
                {value}
            </Typography>
        </Box>
    );
}

export function VatReportCard({branchId}: { branchId: string }): JSX.Element {
    const [range, setRange] = useState<DateRangeState[]>(defaultRange);
    const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
    const [loading, setLoading] = useState(false);
    const [report, setReport] = useState<VatReport | null>(null);
    const [error, setError] = useState<string | null>(null);

    const {startDate, endDate} = range[0];

    const handleGenerateReport = async (): Promise<void> => {
        if (!branchId) return;
        setLoading(true);
        setError(null);

        try {
            const stats: Stats = await getVatStats({
                branchId,
                fromDate: format(startOfDay(startDate), API_DATE),
                toDate: format(startOfDay(endDate), API_DATE),
            });
            setReport({stats, period: formatVatPeriod(startDate, endDate)});
        } catch (e: unknown) {
            logger.error("Failed to generate report:", e);
            setReport(null);
            setError("Couldn't generate the report. Please try again.");
        } finally {
            setLoading(false);
        }
    };

    const vat = report ? splitGrossVat(report.stats.totalRevenue) : null;

    return (
        <ReportCardShell
            icon={<PercentRoundedIcon fontSize="small"/>}
            title="VAT report"
            subtitle="Net, VAT and gross for a period"
        >
            <Button
                variant="outlined"
                size="small"
                startIcon={<CalendarTodayRoundedIcon sx={{fontSize: 16}}/>}
                onClick={(e) => setAnchorEl(e.currentTarget)}
                sx={PICKER_PILL_SX}
            >
                {formatVatPeriod(startDate, endDate)}
            </Button>
            <DateRangePickerPopover
                mode="range"
                id="vat-report-range-popover"
                open={Boolean(anchorEl)}
                anchorEl={anchorEl}
                onClose={() => setAnchorEl(null)}
                range={range}
                onRangeChange={setRange}
                applyLabel="Apply"
                onApply={() => setAnchorEl(null)}
            />

            <Button
                variant="contained"
                fullWidth
                onClick={() => void handleGenerateReport()}
                disabled={loading || !branchId}
                startIcon={loading ? <CircularProgress size={20} color="inherit"/> : undefined}
                sx={{...REPORT_CTA_SX, mt: 2}}
            >
                Get report
            </Button>
            {error && <ReportInlineError message={error}/>}

            {report && vat && (
                <Box data-testid="vat-report-summary" sx={{mt: 2, pt: 1.5, borderTop: "1px solid #f1eae4"}}>
                    <SummaryRow label="Branch" value={report.stats.branchName}/>
                    <SummaryRow label="Period" value={report.period}/>
                    <SummaryRow label="Orders" value={String(report.stats.totalOrders)}/>
                    <SummaryRow label="Net" value={`${vat.net.toFixed(3)} BD`}/>
                    <SummaryRow label="VAT (10%)" value={`${vat.vat.toFixed(3)} BD`}/>
                    <Divider sx={{my: 1, borderColor: "#f1eae4"}}/>
                    <Box sx={{display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 2}}>
                        <Typography variant="subtitle1" sx={{color: "#3b352c", fontWeight: 700}}>
                            Grand total
                        </Typography>
                        <Typography variant="h6" sx={{color: BRAND_RED, fontWeight: 700}}>
                            {vat.grand.toFixed(3)} BD
                        </Typography>
                    </Box>
                </Box>
            )}
        </ReportCardShell>
    );
}
