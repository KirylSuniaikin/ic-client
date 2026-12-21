import {IBranch} from "../../inventory/types";
import React, {useEffect, useMemo, useRef, useState} from "react";
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";
import {BaseShiftResponse, MyShiftReportTO, ShiftEntryTO, ShiftRow, StaffOption} from "../types";
import {
    createShiftReport,
    editShiftReport,
    getMyShiftReport,
    getShiftReport,
    getStaffByBranch,
    saveMyShiftReport,
} from "../../../../shared/api/management";
import {
    Alert,
    Box,
    Button,
    CircularProgress,
    Dialog,
    IconButton,
    MenuItem,
    Paper,
    Select,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    TextField,
    Typography,
} from "@mui/material";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import {toShiftEntryPayload} from "../mappers/shiftMapper";
import {ManagementTopBar} from "../../_shared/components/ManagementTopBar";
import { AddButton, AddFab, ADD_FAB_CLEARANCE } from "../../_shared/components/AddFab";
import {TableFilterBar} from "../../_shared/components/TableFilterBar";
import {TABLE_CONTAINER_SX, TABLE_HEADER_CELL_SX, TABLE_ROW_SX} from "../../_shared/components/tableChrome";
import {ColumnHeaderFilter} from "../../accounting/components/ColumnHeaderFilter";
import type {HeaderSortState} from "../../accounting/components/ColumnHeaderFilter";
import {
    filterShiftRows,
    nextShiftSort,
    NO_SHIFT_FILTERS,
    parseShiftSortKey,
    SHIFT_SORT_CHOICES,
    shiftSortKey,
    sortShiftRows,
} from "../shiftRowView";
import type {ShiftFilters, ShiftSort, ShiftSortColumn} from "../shiftRowView";

dayjs.extend(customParseFormat);

// A COOK's personal account edits only its own rows of an existing report.
export type OwnShiftScope = { staffId: number; username: string };

// Prepend a row dated today for this person once the report has loaded (the home's "Add shift").
export type PrefillRow = { staffId: number };

type Props = {
    open: boolean;
    mode: "new" | "edit";
    shiftReportId?: number;
    branch: IBranch;
    onClose: () => void;
    onSaved?: (report: BaseShiftResponse) => void;
    ownScope?: OwnShiftScope;
    prefillRow?: PrefillRow;
};

const noUnderlineSx = {
    "& .MuiInput-underline:before": {borderBottom: "none"},
    "& .MuiInput-underline:after": {borderBottom: "none"},
    "& .MuiInput-underline:hover:not(.Mui-disabled):before": {borderBottom: "none"},
    "&:before": {borderBottom: "none"},
    "&:after": {borderBottom: "none"},
    "&:hover:not(.Mui-disabled):before": {borderBottom: "none"},
};

const pillSx = {
    bg: "rgba(0,0,0,0.06)",
    text: "#333",
};

function newRow(staffId: number | null = null): ShiftRow {
    return {
        id: `new-${Date.now()}-${Math.random()}`,
        shiftDate: dayjs().format("YYYY-MM-DD"),
        startTime: null,
        endTime: null,
        totalHours: null,
        staffId,
    };
}

function toRows(shifts: ShiftEntryTO[], keepServerIds: boolean): ShiftRow[] {
    return shifts.map((entry, i) => ({
        id: `r-${i}`,
        // "" keeps the date input controlled and the sort's localeCompare
        // safe; a dateless row sorts last.
        shiftDate: entry.shiftDate ?? "",
        startTime: entry.startTime ? entry.startTime.slice(0, 5) : null,
        endTime: entry.endTime ? entry.endTime.slice(0, 5) : null,
        totalHours: entry.totalHours,
        staffId: entry.staffId,
        // The diff save needs the id to update a kept row in place instead of re-creating it.
        ...(keepServerIds ? {serverId: entry.id} : {}),
    })).sort(byNewestFirst);
}

function toSummary(report: MyShiftReportTO): BaseShiftResponse {
    return {id: report.id, title: report.title, branchNo: report.branchNo, totalHours: report.myTotalHours};
}

/**
 * Newest first: a report holds a month of shifts, and the ones being entered are today's, so they
 * belong at the top rather than at the end of a long scroll. Applied ONCE when the report loads —
 * a live sort would make a row jump out from under the cursor the moment its date or start time
 * is edited. Array.prototype.sort is stable, so full ties keep the server's order; a missing start
 * time sorts last within its date.
 */
function byNewestFirst(a: ShiftRow, b: ShiftRow): number {
    return b.shiftDate.localeCompare(a.shiftDate)
        || (b.startTime ?? "").localeCompare(a.startTime ?? "");
}

// The sticky ManagementTopBar would cover a row scrolled flush to the top edge. The new row is the
// table's first, so centring it clamps to the top of the sheet, just below the bar.
function scrollRowIntoView(node: HTMLTableRowElement | null): void {
    node?.scrollIntoView({behavior: "smooth", block: "center"});
}

function calculateTotalHours(row: ShiftRow): ShiftRow {
    if (!row.startTime || !row.endTime) return {...row, totalHours: null};
    const start = dayjs(row.startTime, "HH:mm");
    const end = dayjs(row.endTime, "HH:mm");
    if (!start.isValid() || !end.isValid()) return {...row, totalHours: null};
    let diff = end.diff(start, "minute");
    if (diff < 0) diff += 24 * 60;
    return {...row, totalHours: Number((diff / 60).toFixed(3))};
}

export function ShiftTablePopup({open, mode, shiftReportId, branch, onSaved, onClose, ownScope, prefillRow}: Props) {
    const [title, setTitle] = useState("");
    const [rows, setRows] = useState<ShiftRow[]>([]);
    const [staffOptions, setStaffOptions] = useState<StaffOption[]>([]);
    const [saving, setSaving] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [loadFailed, setLoadFailed] = useState(false);
    const [creationTimeStamp, setCreationTimeStamp] = useState("");
    const [addedRowId, setAddedRowId] = useState<string | null>(null);
    const [filters, setFilters] = useState<ShiftFilters>(NO_SHIFT_FILTERS);
    const [sort, setSort] = useState<ShiftSort | null>(null);

    const prefillStaffId = prefillRow?.staffId ?? null;
    const isDataLoaded = useRef(false);
    // `saving` alone cannot stop a double tap: both taps can land before React re-renders the
    // disabled button. The backend serialises edits of one report, but nothing de-duplicates
    // creates, so a double tap in "new" mode makes two reports (and in edit mode sends a redundant
    // second write). The ref flips synchronously.
    const saveInFlight = useRef(false);

    const totalHours = useMemo(
        () => rows.reduce((acc, r) => acc + (r.totalHours ?? 0), 0),
        [rows]
    );

    const staffById = useMemo(() => new Map(staffOptions.map(s => [s.id, s])), [staffOptions]);
    // The Person filter offers whoever has a shift in this report, by name.
    const personOptions = useMemo(() => {
        const ids = new Set(rows.map(r => r.staffId).filter((id): id is number => id !== null));
        return staffOptions
            .filter(s => ids.has(s.id))
            .map(s => ({value: String(s.id), label: s.username}))
            .sort((a, b) => a.label.localeCompare(b.label));
    }, [rows, staffOptions]);
    const shownRows = useMemo(
        () => sortShiftRows(filterShiftRows(rows, filters, staffById), sort, staffById),
        [rows, filters, sort, staffById]
    );

    useEffect(() => {
        let cancelled = false;
        // The loaded rows, with today's row for the prefilled person on top (applied once per open:
        // isDataLoaded guards this whole effect).
        const setLoadedRows = (loaded: ShiftRow[]): void => {
            if (prefillStaffId === null) {
                setRows(loaded);
                return;
            }
            const row = newRow(prefillStaffId);
            setRows([row, ...loaded]);
            setAddedRowId(row.id);
        };
        if (!open) {
            isDataLoaded.current = false;
            // The next report opens unfiltered, in its own order.
            setFilters(NO_SHIFT_FILTERS);
            setSort(null);
            return;
        }
        if (!branch || isDataLoaded.current) return;

        (async () => {
            try {
                setError(null);
                setLoadFailed(false);
                setLoading(true);
                if (!ownScope) {
                    const staff = await getStaffByBranch(branch.id.toString());
                    if (!cancelled) setStaffOptions(staff);
                }

                if (mode === "new") {
                    if (!cancelled) {
                        const first = newRow(prefillStaffId);
                        setRows([first]);
                        if (prefillStaffId !== null) setAddedRowId(first.id);
                        // The server names the report on create ({mmm}-{yy}-{LOCALE}-{BRANCH}-{firstname}); nothing to compose here.
                        setTitle("");
                        isDataLoaded.current = true;
                    }
                } else {
                    if (shiftReportId === undefined) throw new Error("Shift report ID is required");
                    if (ownScope) {
                        const mine = await getMyShiftReport(shiftReportId);
                        if (!cancelled) {
                            setTitle(mine.title);
                            setLoadedRows(toRows(mine.shifts, true));
                            isDataLoaded.current = true;
                        }
                    } else {
                        const resp = await getShiftReport({id: shiftReportId});
                        if (!cancelled) {
                            setTitle(resp.title);
                            setCreationTimeStamp(resp.creationTimeStamp);
                            setLoadedRows(toRows(resp.shifts, false));
                            isDataLoaded.current = true;
                        }
                    }
                }
            } catch (e: unknown) {
                if (!cancelled) {
                    setError(e instanceof Error ? e.message : "Load failed");
                    setLoadFailed(true);
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [open, mode, shiftReportId, branch, ownScope, prefillStaffId]);

    function updateRow(id: string, patch: Partial<ShiftRow>) {
        setRows(prev =>
            prev.map(r => r.id !== id ? r : calculateTotalHours({...r, ...patch}))
        );
    }

    function deleteRow(id: string) {
        setRows(prev => prev.filter(r => r.id !== id));
    }

    function addRow(): void {
        const row = newRow(ownScope?.staffId ?? null);
        // Prepended, matching the newest-first order the report loads in.
        setRows(prev => [row, ...prev]);
        setAddedRowId(row.id);
    }

    const sortHeader = (column: ShiftSortColumn, label: string): React.JSX.Element => {
        const state: HeaderSortState = {dir: sort?.column === column ? sort.dir : null, priority: null, showBadge: false};
        return (
            <ColumnHeaderFilter
                label={label}
                testId={`shift-header-${column}`}
                sortState={state}
                onSort={() => setSort(current => nextShiftSort(current, column))}
            />
        );
    };

    const handleSave = async (): Promise<void> => {
        if (saveInFlight.current) return;
        if (rows.some(r => r.staffId === null)) {
            setError("All rows must have a contributor selected.");
            return;
        }
        saveInFlight.current = true;
        setSaving(true);
        setError(null);
        try {
            let report: BaseShiftResponse;
            if (ownScope) {
                if (shiftReportId === undefined) throw new Error("Shift report ID is required");
                // Diff save: a kept row carries its server id, a row added here carries none, and
                // a row deleted here is simply absent.
                const saved = await saveMyShiftReport(shiftReportId, {
                    shifts: rows.map(r => ({
                        ...(r.serverId !== undefined ? {id: r.serverId} : {}),
                        shiftDate: r.shiftDate,
                        startTime: r.startTime,
                        endTime: r.endTime,
                        totalHours: r.totalHours,
                        staffId: ownScope.staffId,
                    })),
                });
                // Adopt the response so a second save sends the same, stable ids.
                setRows(toRows(saved.shifts, true));
                report = toSummary(saved);
            } else {
                // Sent in on-screen order (newest first). Position carries no meaning to the backend,
                // which replaces the report's shifts wholesale and reads each one's own date.
                const rowsToSave = rows.map(toShiftEntryPayload);
                if (mode === "new") {
                    // No title: the server names every new report.
                    report = await createShiftReport({branchNo: branch.branchNo, totalHours, shifts: rowsToSave});
                } else {
                    report = await editShiftReport({id: shiftReportId!, title, branchNo: branch.branchNo, totalHours, creationTimeStamp, shifts: rowsToSave});
                }
            }
            onSaved?.(report);
            onClose();
        } catch (e: unknown) {
            setError(e instanceof Error ? e.message : "Save failed");
        } finally {
            saveInFlight.current = false;
            setSaving(false);
        }
    };

    return (
        <Dialog
            fullScreen
            open={open}
            onClose={onClose}
            sx={{"& .MuiDialog-paper": {backgroundColor: "#fbfaf6"}}}
        >
            <ManagementTopBar
                title={title || "New shift report"}
                onBack={onClose}
                actions={
                    <>
                        <AddButton ariaLabel="Add shift" onClick={addRow} />
                        <Button
                            variant="contained"
                            sx={{ bgcolor: "#E44B4C", "&:hover": { bgcolor: "#c93d3e" }, borderRadius: 4 }}
                            onClick={handleSave}
                            // An edit replaces the report's shifts wholesale, so saving the empty
                            // table a pending or failed load leaves behind would erase them all.
                            disabled={saving || loading || loadFailed}
                        >
                            {saving ? "Saving..." : "Save"}
                        </Button>
                    </>
                }
            />

            <Box sx={{p: 2, pb: ADD_FAB_CLEARANCE}}>
                {error && (
                    <Alert severity="error" sx={{mb: 2}} onClose={() => setError(null)}>
                        {error}
                    </Alert>
                )}

                {loading ? (
                    <Box sx={{display: "grid", placeItems: "center", minHeight: 200}}>
                        <CircularProgress/>
                    </Box>
                ) : (
                    <>
                    {rows.length > 0 && (
                        <Box sx={{mb: 1.5}}>
                            <TableFilterBar
                                search={filters.search}
                                onSearchChange={search => setFilters(f => ({...f, search}))}
                                searchPlaceholder="Search name"
                                filters={[{key: "person", label: "Person", multiple: true, values: filters.staffIds, options: personOptions}]}
                                onFilterChange={() => undefined}
                                onMultiFilterChange={(_, staffIds) => setFilters(f => ({...f, staffIds}))}
                                shown={shownRows.length}
                                total={rows.length}
                                sort={{
                                    value: shiftSortKey(sort),
                                    choices: SHIFT_SORT_CHOICES,
                                    onChange: value => setSort(parseShiftSortKey(value)),
                                }}
                                onClear={() => setFilters(NO_SHIFT_FILTERS)}
                            />
                        </Box>
                    )}
                    <TableContainer
                        component={Paper}
                        elevation={0}
                        sx={TABLE_CONTAINER_SX}
                    >
                        <Table size="small" aria-label="shift entries" sx={{minWidth: 620}}>
                            <TableHead>
                                <TableRow>
                                    <TableCell sx={TABLE_HEADER_CELL_SX}>{sortHeader("date", "Shift Date")}</TableCell>
                                    <TableCell sx={TABLE_HEADER_CELL_SX}>{sortHeader("name", "Name")}</TableCell>
                                    <TableCell sx={TABLE_HEADER_CELL_SX}>Start Time</TableCell>
                                    <TableCell sx={TABLE_HEADER_CELL_SX}>End Time</TableCell>
                                    <TableCell sx={TABLE_HEADER_CELL_SX}>{sortHeader("hours", "Total Hrs")}</TableCell>
                                    <TableCell sx={TABLE_HEADER_CELL_SX} />
                                </TableRow>
                            </TableHead>

                            <TableBody>
                                {shownRows.map((row) => (
                                    <TableRow
                                        key={row.id}
                                        ref={row.id === addedRowId ? scrollRowIntoView : undefined}
                                        sx={TABLE_ROW_SX}
                                    >
                                        {/* Shift Date */}
                                        <TableCell sx={{minWidth: 150}}>
                                            <TextField
                                                type="date"
                                                value={row.shiftDate}
                                                onChange={(e) => updateRow(row.id, {shiftDate: e.target.value})}
                                                size="small"
                                                variant="standard"
                                                sx={{width: 140, ...noUnderlineSx}}
                                            />
                                        </TableCell>

                                        {/* Contributor */}
                                        <TableCell sx={{minWidth: 190}}>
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
                                                {ownScope ? (
                                                    <Typography sx={{fontSize: "0.9rem", fontWeight: "bold", minWidth: 150}}>
                                                        {ownScope.username}
                                                    </Typography>
                                                ) : (
                                                <Select
                                                    displayEmpty
                                                    value={row.staffId ?? ""}
                                                    onChange={(e) => updateRow(row.id, {staffId: Number(e.target.value)})}
                                                    size="small"
                                                    variant="standard"
                                                    sx={{
                                                        fontSize: "0.9rem",
                                                        fontWeight: "bold",
                                                        color: pillSx.text,
                                                        minWidth: 150,
                                                        ...noUnderlineSx,
                                                    }}
                                                >
                                                    <MenuItem value="" disabled>
                                                        <Typography color="text.secondary" variant="body2">Select…</Typography>
                                                    </MenuItem>
                                                    {staffOptions.map((s) => (
                                                        <MenuItem key={s.id} value={s.id}>{s.username}</MenuItem>
                                                    ))}
                                                </Select>
                                                )}
                                            </Box>
                                        </TableCell>

                                        {/* Start Time */}
                                        <TableCell sx={{minWidth: 100}}>
                                            <TextField
                                                type="time"
                                                value={row.startTime ?? ""}
                                                onChange={(e) => updateRow(row.id, {startTime: e.target.value || null})}
                                                size="small"
                                                variant="standard"
                                                inputProps={{step: 300}}
                                                sx={{width: 120, ...noUnderlineSx}}
                                            />
                                        </TableCell>

                                        {/* End Time */}
                                        <TableCell sx={{minWidth: 100}}>
                                            <TextField
                                                type="time"
                                                value={row.endTime ?? ""}
                                                onChange={(e) => updateRow(row.id, {endTime: e.target.value || null})}
                                                size="small"
                                                variant="standard"
                                                inputProps={{step: 300}}
                                                sx={{width: 120, ...noUnderlineSx}}
                                            />
                                        </TableCell>

                                        {/* Total Hours */}
                                        <TableCell sx={{minWidth: 120}}>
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
                                                minWidth: 60,
                                            }}>
                                                {row.totalHours != null ? `${row.totalHours.toFixed(3)} h` : "—"}
                                            </Box>
                                        </TableCell>

                                        {/* Delete */}
                                        <TableCell sx={{width: 40, pr: 1}}>
                                            <IconButton
                                                size="small"
                                                onClick={() => deleteRow(row.id)}
                                                sx={{color: "rgba(0,0,0,0.3)", "&:hover": {color: "#c41c00"}}}
                                            >
                                                <DeleteOutlineRoundedIcon fontSize="small"/>
                                            </IconButton>
                                        </TableCell>
                                    </TableRow>
                                ))}

                                {rows.length > 0 && shownRows.length === 0 && (
                                    <TableRow data-testid="shift-no-match">
                                        <TableCell colSpan={6} align="center" sx={{py: 3, color: "text.secondary"}}>
                                            No shifts match the filters
                                        </TableCell>
                                    </TableRow>
                                )}
                                {rows.length === 0 && (
                                    <TableRow>
                                        <TableCell colSpan={6} align="center" sx={{py: 3, color: "text.secondary"}}>
                                            No entries yet — tap + to add one
                                        </TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </TableContainer>
                    </>
                )}
            </Box>

            <AddFab ariaLabel="Add shift" onClick={addRow} />
        </Dialog>
    );
}
