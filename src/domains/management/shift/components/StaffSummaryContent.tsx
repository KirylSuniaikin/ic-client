import React, {useEffect, useRef, useState} from "react";
import {
    Alert,
    Box,
    Button,
    CircularProgress,
    IconButton,
    Paper,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    TextField,
    Tooltip,
    Typography,
} from "@mui/material";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import TelegramIcon from "@mui/icons-material/Telegram";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import {isCrewShell} from "../../../../shared/platform/crewShell";
import {canSaveFiles, openFileInCrewShell} from "../../../../shared/platform/saveFile";
import dayjs from "dayjs";
import {downloadReportExport, downloadSalarySlip, getMonthlyShiftReport, getSalarySlipPreview, resendSalarySlip, resendSalarySlips} from "../../../../shared/api/management";
import type {SalarySlipResendResult} from "../../../../shared/api/management";
import CardDownloadButton from "../../_shared/components/CardDownloadButton";
import SalarySlipResendResultDialog from "./SalarySlipResendResultDialog";
import SalarySlipPopup from "./SalarySlipPopup";
import ShiftDateRangeFields from "./ShiftDateRangeFields";
import type {SalarySlipForm, ShiftDateRange} from "../types";
import ErrorSnackbar from "../../../../shared/components/ErrorSnackbar";
import {shortStaffName, staffDisplayName} from "../../../../shared/utils/staffName";
import {isManagerRole, StaffRoles} from "../../../auth/types";
import type {MonthlyShiftReport} from "../types";

type Props = {
    branchId: string;
    role: StaffRoles | null;
};

const pillSx = {
    bg: "rgba(0,0,0,0.06)",
    text: "#333",
};

const costPillSx = {
    bg: "rgba(52, 199, 89, 0.12)",
    text: "#008a00",
};

const overtimePillSx = {
    bg: "rgba(255, 59, 48, 0.12)",
    text: "#c41c00",
};

const COLUMN_HEADERS = ["Staff", "Role", "Total Hrs", "Penalty Hrs", "Total(Basic Salary + Allowance + OT)"];
// Not part of the total: what the staff member ate from stock (STAFF_FOOD write-offs), at cost.
const STAFF_FOOD_HEADER = "Staff food";

const DATE_RANGE_HINT = "Hours are summed by each shift's own date across all of this branch's shift reports, "
    + "so a single report card's total won't match. An overnight shift counts on the day it started. "
    + "Salary slips default to the pay cycle instead — their dates are shown in the slip.";

export function StaffSummaryContent({branchId, role}: Props): JSX.Element {
    const [yearMonth, setYearMonth] = useState<string>(dayjs().format("YYYY-MM"));
    // Null = let the backend pick its default window for the month; the one it used comes back on
    // the report, so the UI never has to compute it.
    const [range, setRange] = useState<ShiftDateRange | null>(null);
    const [report, setReport] = useState<MonthlyShiftReport | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    // Per-row pending state -- only the row whose slip is being generated disables its own button.
    const [downloadingStaffId, setDownloadingStaffId] = useState<number | null>(null);
    // The slip is confirmed before it downloads: open the popup on the previewed defaults, let the
    // owner check and correct them, then render exactly what they confirmed.
    const [slipStaffId, setSlipStaffId] = useState<number | null>(null);
    const [slipLabel, setSlipLabel] = useState("");
    const [slipForm, setSlipForm] = useState<SalarySlipForm | null>(null);
    const [slipLoading, setSlipLoading] = useState(false);
    const [slipError, setSlipError] = useState<string | null>(null);
    // Only the latest preview request may touch the popup: one still in flight when the popup
    // closes (or its dates change again) would otherwise land in whichever slip is open next.
    const slipRequestRef = useRef(0);
    // Manual Telegram resend: "all" while the batch runs, a staff id while a single row runs.
    const [resending, setResending] = useState<"all" | number | null>(null);
    const [resendResults, setResendResults] = useState<SalarySlipResendResult[] | null>(null);
    const [snackbarOpen, setSnackbarOpen] = useState(false);
    const [snackbarMessage, setSnackbarMessage] = useState("");

    // A non-OWNER's costs already arrive null from the backend, so the action would be
    // meaningless even before the 403 -- and on the Android WebView build (Capacitor) a blob
    // download silently does nothing, so the action is hidden there too rather than appearing
    // to work.
    const showSlipColumn = role === StaffRoles.OWNER && canSaveFiles();
    // Resend only asks the backend to deliver to the employee's own Telegram -- no blob download,
    // so it also works on the native build, and managers may use it (the backend pins them to
    // their own branch).
    const showResend = role === StaffRoles.OWNER || role === StaffRoles.SUPER_MANAGER || role === StaffRoles.MANAGER;
    const showActionsColumn = showSlipColumn || showResend;
    // Staff food is a write-off cost, not pay, so it follows the write-off money rule (MANAGER and
    // above) rather than the OWNER-only salary redaction.
    const showStaffFoodColumn = isManagerRole(role);
    // Same audience as Statistics -> Reports: the export endpoint refuses anyone below MANAGER.
    const showMonthExport = isManagerRole(role) && /^\d{4}-\d{2}$/.test(yearMonth);
    const columnCount = COLUMN_HEADERS.length + (showStaffFoodColumn ? 1 : 0) + (showActionsColumn ? 1 : 0);

    function slipErrorMessage(e: unknown): string {
        return e instanceof Error && e.message.endsWith("409")
            ? "Set this employee's payroll in Account Manager first."
            : e instanceof Error ? e.message : "Failed to generate salary slip";
    }

    // No range = the backend's pay-cycle default, which is what a row click wants; the popup passes
    // one only when the owner re-picks the slip's dates.
    async function handleOpenSlip(staffId: number, label: string, slipRange?: ShiftDateRange): Promise<void> {
        const requestId = ++slipRequestRef.current;
        setSlipStaffId(staffId);
        setSlipLabel(label);
        // A date change keeps the current slip up while the new window loads: the sheet's buttons
        // stay under the pointer, and a rejected range leaves the date fields there to correct.
        if (slipRange === undefined) setSlipForm(null);
        setSlipError(null);
        setSlipLoading(true);
        try {
            const form = await getSalarySlipPreview(staffId, yearMonth, slipRange);
            if (requestId === slipRequestRef.current) setSlipForm(form);
        } catch (e: unknown) {
            if (requestId === slipRequestRef.current) setSlipError(slipErrorMessage(e));
        } finally {
            if (requestId === slipRequestRef.current) setSlipLoading(false);
        }
    }

    function handleCloseSlip(): void {
        slipRequestRef.current++;
        setSlipStaffId(null);
        setSlipForm(null);
        setSlipError(null);
        setSlipLoading(false);
    }

    async function handleDownloadSlip(staffId: number, form: SalarySlipForm): Promise<void> {
        setDownloadingStaffId(staffId);
        try {
            const {blob, filename} = await downloadSalarySlip(staffId, yearMonth, form);
            if (isCrewShell()) {
                await openFileInCrewShell(blob, filename);
                handleCloseSlip();
                return;
            }
            const objectUrl = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = objectUrl;
            link.download = filename;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            // Object URLs are heap that never frees itself; on an all-day tablet shift these add up.
            URL.revokeObjectURL(objectUrl);
            handleCloseSlip();
        } catch (e: unknown) {
            setSnackbarMessage(slipErrorMessage(e));
            setSnackbarOpen(true);
        } finally {
            setDownloadingStaffId(null);
        }
    }

    // Telegram answers per employee, so the owner always gets a result popup -- also when the whole
    // request fails (network/403), which is reported as one failed entry rather than a snackbar.
    async function handleResend(target: "all" | {staffId: number; label: string}): Promise<void> {
        setResending(target === "all" ? "all" : target.staffId);
        try {
            const results = target === "all"
                ? await resendSalarySlips(yearMonth, branchId)
                : [await resendSalarySlip(target.staffId, yearMonth)];
            setResendResults(results);
        } catch (e: unknown) {
            setResendResults([{
                staffId: target === "all" ? 0 : target.staffId,
                employeeName: target === "all" ? "All employees" : target.label,
                status: "FAILED",
                message: slipErrorMessage(e),
            }]);
        } finally {
            setResending(null);
        }
    }

    useEffect(() => {
        let alive = true;
        (async () => {
            setLoading(true);
            setError(null);
            // Drop the previous report up front so its window never shows as this fetch's -- not
            // while loading, and not after a failure.
            setReport(null);
            try {
                const data = await getMonthlyShiftReport(branchId, yearMonth, range ?? undefined);
                if (alive) setReport(data);
            } catch (e: unknown) {
                if (alive) setError(e instanceof Error ? e.message : "Failed to load");
            } finally {
                if (alive) setLoading(false);
            }
        })();
        return () => {
            alive = false;
        };
    }, [branchId, yearMonth, range]);

    const rows = report?.summaries ?? [];
    // An older backend omits the window; show empty fields then rather than {from: undefined}.
    const reportWindow: ShiftDateRange | null = report?.periodStart && report?.periodEnd
        ? {from: report.periodStart, to: report.periodEnd}
        : null;

    return (
        <Box sx={{p: 2, backgroundColor: "#fff", minHeight: "100%"}}>
            <Stack direction="row" flexWrap="wrap" gap={1.5} alignItems="center" sx={{mb: 2}}>
                <TextField
                    type="month"
                    value={yearMonth}
                    onChange={(e) => {
                        setYearMonth(e.target.value);
                        setRange(null);
                    }}
                    size="small"
                    variant="outlined"
                    sx={{"& .MuiOutlinedInput-root": {borderRadius: 2}}}
                />
                {showMonthExport && (
                    <CardDownloadButton
                        cardName="shifts report"
                        onDownload={() => downloadReportExport(branchId, yearMonth, ["SHIFTS"])}
                    />
                )}
                <ShiftDateRangeFields
                    value={range ?? reportWindow}
                    onChange={setRange}
                    disabled={loading}
                />
                <Tooltip
                    title={DATE_RANGE_HINT}
                    // Keeps the hint as a description, so the icon's accessible name stays its
                    // titleAccess instead of the whole paragraph (see InfoHint).
                    describeChild
                    arrow
                    enterTouchDelay={0}
                    leaveTouchDelay={6000}
                >
                    <InfoOutlinedIcon
                        titleAccess="About these dates"
                        tabIndex={0}
                        sx={{fontSize: 18, color: "text.disabled", cursor: "pointer"}}
                    />
                </Tooltip>
                {showResend && (
                    <Tooltip title="Resend this month's salary slips to every employee's Telegram (e.g. if Telegram was down)">
                        <span>
                            <Button
                                size="small"
                                variant="outlined"
                                startIcon={resending === "all" ? <CircularProgress size={14}/> : <TelegramIcon fontSize="small"/>}
                                disabled={resending !== null}
                                onClick={() => void handleResend("all")}
                                sx={{borderRadius: 2, textTransform: "none", ml: "auto"}}
                            >
                                Resend all to Telegram
                            </Button>
                        </span>
                    </Tooltip>
                )}
            </Stack>

            {error && <Alert severity="error" sx={{mb: 2}}>{error}</Alert>}

            {loading ? (
                <Box sx={{display: "grid", placeItems: "center", minHeight: 200}}>
                    <CircularProgress/>
                </Box>
            ) : (
                <TableContainer
                    component={Paper}
                    elevation={0}
                    sx={{
                        borderRadius: 4,
                        overflowX: "auto",
                        WebkitOverflowScrolling: "touch",
                        border: "1px solid rgba(0,0,0,0.08)",
                    }}
                >
                    <Table size="small" aria-label="staff summary" sx={{minWidth: 480}}>
                        <TableHead sx={{bgcolor: "#fafafa"}}>
                            <TableRow>
                                {COLUMN_HEADERS.map((header) => (
                                    <TableCell key={header} sx={{fontWeight: "bold", color: "text.secondary"}}>{header}</TableCell>
                                ))}
                                {showStaffFoodColumn && (
                                    <TableCell sx={{fontWeight: "bold", color: "text.secondary"}}>{STAFF_FOOD_HEADER}</TableCell>
                                )}
                                {showActionsColumn && (
                                    <TableCell sx={{fontWeight: "bold", color: "text.secondary"}}/>
                                )}
                            </TableRow>
                        </TableHead>

                        <TableBody>
                            {rows.map((s, i) => {
                                const hasOvertime = (s.overtimeHours ?? 0) > 0;

                                return (
                                    <TableRow
                                        key={s.staffId ?? i}
                                        sx={{"&:last-child td, &:last-child th": {border: 0}}}
                                    >
                                        {/* Staff */}
                                        <TableCell sx={{color: "#333", fontSize: "0.9rem"}}>
                                            <Box>{shortStaffName(staffDisplayName(s))}</Box>
                                            <Typography variant="caption" sx={{color: "text.secondary"}}>
                                                {s.username}
                                            </Typography>
                                        </TableCell>

                                        {/* Role */}
                                        <TableCell>
                                            <Box sx={{
                                                backgroundColor: pillSx.bg,
                                                color: pillSx.text,
                                                py: 0.5,
                                                px: 1.5,
                                                borderRadius: 2,
                                                display: "inline-flex",
                                                fontWeight: "bold",
                                                fontSize: "0.85rem",
                                            }}>
                                                {s.role}
                                            </Box>
                                        </TableCell>

                                        {/* Total Hours */}
                                        <TableCell>
                                            <Box sx={{
                                                backgroundColor: pillSx.bg,
                                                color: pillSx.text,
                                                py: 0.5,
                                                px: 1.5,
                                                borderRadius: 2,
                                                display: "inline-flex",
                                                alignItems: "center",
                                                gap: 0.5,
                                                fontWeight: "bold",
                                                fontSize: "0.9rem",
                                            }}>
                                                {s.totalHours?.toFixed(2)}
                                                {hasOvertime && (
                                                    <Typography component="span" sx={{
                                                        fontSize: "0.78rem",
                                                        opacity: 0.75,
                                                        fontWeight: "normal"
                                                    }}>
                                                        ({s.regularHours?.toFixed(2)} + {s.overtimeHours?.toFixed(2)} OT)
                                                    </Typography>
                                                )}
                                            </Box>
                                        </TableCell>

                                        {/* Penalty Hours -- an older backend omits the field */}
                                        <TableCell>
                                            <Box sx={{
                                                backgroundColor: (s.penaltyHours ?? 0) > 0 ? overtimePillSx.bg : pillSx.bg,
                                                color: (s.penaltyHours ?? 0) > 0 ? overtimePillSx.text : pillSx.text,
                                                py: 0.5,
                                                px: 1.5,
                                                borderRadius: 2,
                                                display: "inline-flex",
                                                alignItems: "center",
                                                fontWeight: "bold",
                                                fontSize: "0.9rem",
                                            }}>
                                                {s.penaltyHours != null ? s.penaltyHours.toFixed(2) : "—"}
                                            </Box>
                                        </TableCell>

                                        {/* Total Salary */}
                                        <TableCell>
                                            <Box sx={{
                                                backgroundColor: s.totalSalary != null ? costPillSx.bg : pillSx.bg,
                                                color: s.totalSalary != null ? costPillSx.text : pillSx.text,
                                                py: 0.5,
                                                px: 1.5,
                                                borderRadius: 2,
                                                display: "inline-flex",
                                                alignItems: "center",
                                                gap: 0.5,
                                                fontWeight: "bold",
                                                fontSize: "0.9rem",
                                            }}>
                                                {s.totalSalary != null ? s.totalSalary.toFixed(3) : "—"}
                                                {/* basicSalary/allowance/totalSalary are backend-guaranteed all-or-nothing
                                                    (see backend "Null-payroll behavior": hasPayroll gates all three on
                                                    basicSalary != null), so `?.` on basicSalary/allowance here is safe,
                                                    not defensive. overtimeCost is NOT covered by that guarantee — it is
                                                    gated independently by pricePerHour != null, so a salaried staff member
                                                    without an hourly rate can have a non-null totalSalary but a null
                                                    overtimeCost. The backend folds that null into the total as zero via
                                                    nz(), so we mirror that with `?? 0` instead of `?.` for this term. */}
                                                {s.totalSalary != null && (
                                                    <Typography component="span" sx={{
                                                        fontSize: "0.78rem",
                                                        opacity: 0.75,
                                                        fontWeight: "normal"
                                                    }}>
                                                        ({s.basicSalary?.toFixed(3)} + {s.allowance?.toFixed(3)} + {(s.overtimeCost ?? 0).toFixed(3)} OT)
                                                    </Typography>
                                                )}
                                            </Box>
                                        </TableCell>

                                        {/* Staff food -- an older backend omits the field */}
                                        {showStaffFoodColumn && (
                                            <TableCell data-testid="staff-food-cell">
                                                <Box sx={{
                                                    backgroundColor: pillSx.bg,
                                                    color: pillSx.text,
                                                    py: 0.5,
                                                    px: 1.5,
                                                    borderRadius: 2,
                                                    display: "inline-flex",
                                                    alignItems: "center",
                                                    fontWeight: "bold",
                                                    fontSize: "0.9rem",
                                                }}>
                                                    {s.staffFoodCost != null ? s.staffFoodCost.toFixed(3) : "—"}
                                                </Box>
                                            </TableCell>
                                        )}

                                        {/* Salary slip */}
                                        {showActionsColumn && (
                                            <TableCell sx={{width: 80, pr: 1, whiteSpace: "nowrap"}}>
                                                {showResend && (
                                                <Tooltip title="Resend salary slip to this employee's Telegram">
                                                    <span>
                                                        <IconButton
                                                            size="small"
                                                            aria-label="Resend salary slip to Telegram"
                                                            disabled={resending !== null}
                                                            onClick={() => void handleResend({staffId: s.staffId, label: shortStaffName(staffDisplayName(s))})}
                                                            sx={{color: "rgba(0,0,0,0.3)", "&:hover": {color: "#229ED9"}}}
                                                        >
                                                            {resending === s.staffId
                                                                ? <CircularProgress size={16}/>
                                                                : <TelegramIcon fontSize="small"/>}
                                                        </IconButton>
                                                    </span>
                                                </Tooltip>
                                                )}
                                                {showSlipColumn && (
                                                <Tooltip title="Check and download salary slip">
                                                    <span>
                                                        <IconButton
                                                            size="small"
                                                            aria-label="Salary slip"
                                                            disabled={downloadingStaffId === s.staffId}
                                                            onClick={() => handleOpenSlip(s.staffId, shortStaffName(staffDisplayName(s)))}
                                                            sx={{color: "rgba(0,0,0,0.3)", "&:hover": {color: "#c41c00"}}}
                                                        >
                                                            <DescriptionOutlinedIcon fontSize="small"/>
                                                        </IconButton>
                                                    </span>
                                                </Tooltip>
                                                )}
                                            </TableCell>
                                        )}
                                    </TableRow>
                                );
                            })}

                            {rows.length === 0 && (
                                <TableRow>
                                    <TableCell
                                        colSpan={columnCount}
                                        align="center"
                                        sx={{py: 3, color: "text.secondary"}}
                                    >
                                        No data for this period
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </TableContainer>
            )}

            <SalarySlipPopup
                open={slipStaffId !== null}
                form={slipForm}
                employeeLabel={slipLabel}
                loading={slipLoading}
                submitting={downloadingStaffId !== null}
                error={slipError}
                onConfirm={(form) => {
                    if (slipStaffId !== null) void handleDownloadSlip(slipStaffId, form);
                }}
                onPeriodChange={(r) => {
                    if (slipStaffId !== null) void handleOpenSlip(slipStaffId, slipLabel, r);
                }}
                onClose={handleCloseSlip}
            />

            <SalarySlipResendResultDialog
                results={resendResults}
                onClose={() => setResendResults(null)}
            />

            <ErrorSnackbar
                open={snackbarOpen}
                message={snackbarMessage}
                severity="error"
                handleClose={() => setSnackbarOpen(false)}
            />
        </Box>
    );
}
