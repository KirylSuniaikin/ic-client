import React, {useMemo, useState} from "react";
import { canSaveFiles } from "../../../../shared/platform/saveFile";
import {Box, Button, Chip, CircularProgress, Typography} from "@mui/material";
import type {SxProps, Theme} from "@mui/material";
import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";
import CalendarTodayRoundedIcon from "@mui/icons-material/CalendarTodayRounded";
import {StaffRoles, hasCityAccess} from "../../../auth/types";
import {downloadReportExport} from "../../../../shared/api/management";
import {downloadBlob} from "../../discipline/utils/downloadBlob";
import {BRAND_RED} from "../../../../shared/utils/theme";
import type {ReportExportOption} from "../reportExport";
import type {ReportExportType} from "../types";
import {
    REPORT_EXPORT_OPTIONS, currentCalendarMonth, inCanonicalOrder, isYearMonth, previousCalendarMonth,
} from "../reportExport";
import MonthRangePickerPopover from "./business/MonthRangePickerPopover";
import type {MonthRange} from "./business/MonthRangePickerPopover";
import {PICKER_PILL_SX} from "./pickerPill";
import {REPORT_CTA_SX, ReportCardShell, ReportInlineError} from "./reports/ReportCardShell";

export interface ReportsExportCardProps {
    branchId: string;
    role: StaffRoles | null;
}

// The Statistics tab strip's toggle, as a standalone chip.
function chipSx(selected: boolean): SxProps<Theme> {
    return {
        borderRadius: 999,
        border: "1px solid",
        borderColor: selected ? BRAND_RED : "#e0e0e0",
        backgroundColor: selected ? BRAND_RED : "#fff",
        color: selected ? "#fff" : "text.primary",
        fontWeight: 500,
        "&:hover, &.MuiChip-clickable:hover": {
            backgroundColor: selected ? "#d23c3d" : "#f3efe9",
            borderColor: selected ? "#d23c3d" : "#e0e0e0",
        },
        "&.Mui-focusVisible": {backgroundColor: selected ? "#d23c3d" : "#f3efe9"},
    };
}

const TEXT_LINK_SX = {
    minWidth: 0,
    px: 0.5,
    textTransform: "none",
    fontWeight: 600,
    color: BRAND_RED,
} satisfies SxProps<Theme>;

function yearMonthToDate(yearMonth: string): Date {
    const [year, month] = yearMonth.split("-").map(Number);
    return new Date(year, month - 1, 1);
}

function monthLabel(yearMonth: string): string {
    return yearMonthToDate(yearMonth).toLocaleDateString("en-US", {month: "short", year: "numeric"});
}

function ctaLabel(selected: ReadonlySet<ReportExportType>, options: ReadonlyArray<ReportExportOption>): string {
    if (selected.size === 0) return "Select reports";
    if (selected.size === 1) {
        const option = options.find((candidate) => selected.has(candidate.type));
        return option ? `Download ${option.label}` : "Download 1 report";
    }
    return `Download ${selected.size} reports (Excel)`;
}

// The gate lives in an outer component so the body's hooks are never called conditionally.
export function ReportsExportCard(props: ReportsExportCardProps): JSX.Element | null {
    const canExport = props.role === StaffRoles.MANAGER || hasCityAccess(props.role);
    // The native shell cannot save a blob download (see DisciplinaryDocumentActions).
    if (!canExport || !canSaveFiles()) return null;
    return <ReportsExportCardBody {...props}/>;
}

function ReportsExportCardBody({branchId, role}: ReportsExportCardProps): JSX.Element {
    const [month, setMonth] = useState<string>(() => previousCalendarMonth(new Date()));
    const [selected, setSelected] = useState<Set<ReportExportType>>(() => new Set());
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [monthAnchorEl, setMonthAnchorEl] = useState<HTMLElement | null>(null);

    const options = REPORT_EXPORT_OPTIONS.filter((option) => !option.ownerOnly || role === StaffRoles.OWNER);
    const canDownload = selected.size > 0 && isYearMonth(month) && !busy;
    // Memoised: the picker re-centres its year whenever range.to changes identity.
    const monthRange = useMemo((): MonthRange => {
        const date = yearMonthToDate(month);
        return {from: date, to: date};
    }, [month]);

    const toggle = (type: ReportExportType): void => {
        setSelected((prev) => {
            const next = new Set(prev);
            if (next.has(type)) next.delete(type);
            else next.add(type);
            return next;
        });
    };

    const handleMonthChange = (range: MonthRange): void => {
        const picked = currentCalendarMonth(range.from);
        // The picker disables future months; this keeps the cap even if one slips through.
        if (picked <= currentCalendarMonth(new Date())) setMonth(picked);
    };

    const handleDownload = async (): Promise<void> => {
        setBusy(true);
        setError(null);
        try {
            const {blob, filename} = await downloadReportExport(branchId, month, inCanonicalOrder(selected));
            await downloadBlob(blob, filename);
        } catch (e: unknown) {
            setError(e instanceof Error ? e.message : "Something went wrong");
        } finally {
            setBusy(false);
        }
    };

    return (
        <ReportCardShell
            icon={<DownloadRoundedIcon fontSize="small"/>}
            title="Download reports"
            subtitle="Monthly Excel workbooks for analysis, one sheet per report"
        >
            <Button
                variant="outlined"
                size="small"
                startIcon={<CalendarTodayRoundedIcon sx={{fontSize: 16}}/>}
                onClick={(e) => setMonthAnchorEl(e.currentTarget)}
                sx={PICKER_PILL_SX}
            >
                {monthLabel(month)}
            </Button>
            <MonthRangePickerPopover
                single
                open={Boolean(monthAnchorEl)}
                anchorEl={monthAnchorEl}
                range={monthRange}
                onRangeChange={handleMonthChange}
                onClose={() => setMonthAnchorEl(null)}
                onApply={() => setMonthAnchorEl(null)}
            />

            <Box sx={{display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1, mt: 2}}>
                {options.map((option) => {
                    const isSelected = selected.has(option.type);
                    return (
                        <Chip
                            key={option.type}
                            label={option.label}
                            clickable
                            aria-pressed={isSelected}
                            onClick={() => toggle(option.type)}
                            sx={chipSx(isSelected)}
                        />
                    );
                })}
                <Box sx={{display: "flex", alignItems: "center"}}>
                    <Button
                        size="small"
                        variant="text"
                        onClick={() => setSelected(new Set(options.map((option) => option.type)))}
                        sx={TEXT_LINK_SX}
                    >
                        All
                    </Button>
                    <Typography component="span" variant="body2" sx={{color: "#8a807a"}} aria-hidden>·</Typography>
                    <Button
                        size="small"
                        variant="text"
                        onClick={() => setSelected(new Set())}
                        sx={TEXT_LINK_SX}
                    >
                        None
                    </Button>
                </Box>
            </Box>

            <Button
                variant="contained"
                fullWidth
                onClick={() => void handleDownload()}
                disabled={!canDownload}
                startIcon={busy ? <CircularProgress size={20} color="inherit"/> : undefined}
                sx={{...REPORT_CTA_SX, mt: 2}}
            >
                {ctaLabel(selected, options)}
            </Button>
            {error && <ReportInlineError message={error}/>}
        </ReportCardShell>
    );
}
