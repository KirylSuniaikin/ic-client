import * as React from "react";
import { useMemo, useState } from "react";
import { Alert, Box, Button, Dialog, IconButton, Skeleton, Stack, useMediaQuery } from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { ManagementTopBar } from "../../_shared/components/ManagementTopBar";
import theme, { BRAND_RED } from "../../../../shared/utils/theme";
import { WriteOffReportFilters } from "./WriteOffReportFilters";
import { WriteOffReportTable } from "./WriteOffReportTable";
import {
    filterRows, hasActiveFilter, inputerOptions, NO_FILTERS, reasonOptions, summariseRows, toReportRows,
} from "../writeOffReportRows";
import type { WriteOffFilters } from "../writeOffReportRows";
import type { WriteOffMonth } from "../writeOffMonths";
import type { WriteOffMonthReportTO, WriteOffTO } from "../types";

type WriteOffMonthPopupProps = {
    month: WriteOffMonth | null;
    onClose: () => void;
    report: WriteOffMonthReportTO | null;
    loading: boolean;
    error: string | null;
    onDismissError: () => void;
    /** Only the current month takes new entries and only once the item list is there. */
    canAddEntry: boolean;
    onAddEntry: () => void;
    onDeleteClick: (entry: WriteOffTO) => void;
};

/**
 * One month's spoilage report as one flat table, like the sheet it replaced, with column filters
 * (inputer, reason, item): open from the start on a PC, behind the search button in the top bar on a
 * phone where they would push the table off the screen. Hiding the filters clears them, so the table is
 * never filtered by something out of sight. The server decides what the caller may see: their own entries
 * and the kitchen's for everyone, other people's entries and every BD amount from MANAGER up.
 * Filtering by a person shows what that person's entries cost. Full-screen and full-width like the
 * purchases table; on a phone the table scrolls inside its own box.
 */
export function WriteOffMonthPopup({
    month, onClose, report, loading, error, onDismissError, canAddEntry, onAddEntry, onDeleteClick,
}: WriteOffMonthPopupProps): React.JSX.Element {
    const [filters, setFilters] = useState<WriteOffFilters>(NO_FILTERS);
    const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
    // null until the search button is used: then the screen size decides, so a phone that first
    // renders as wide (useMediaQuery settles after mount) still starts with the filters hidden.
    const [filtersToggled, setFiltersToggled] = useState<boolean | null>(null);
    const filtersOpen = filtersToggled ?? !isMobile;
    const rows = useMemo(() => (report === null ? [] : toReportRows(report)), [report]);
    const inputers = useMemo(() => inputerOptions(rows), [rows]);
    const reasons = useMemo(() => reasonOptions(rows), [rows]);
    const showMoney = report !== null && report.showMoney;
    // A person or reason with no entry left (deleted, or another month) falls back to "everything"
    // rather than an empty table nobody can explain.
    const activeFilters = useMemo<WriteOffFilters>(() => ({
        inputer: inputers.some(option => option.key === filters.inputer) ? filters.inputer : NO_FILTERS.inputer,
        reason: reasons.some(option => option.key === filters.reason) ? filters.reason : NO_FILTERS.reason,
        item: filters.item,
    }), [filters, inputers, reasons]);
    const visibleRows = useMemo(() => filterRows(rows, activeFilters), [rows, activeFilters]);
    const summary = useMemo(() => summariseRows(visibleRows, showMoney), [visibleRows, showMoney]);

    const toggleFilters = (): void => {
        if (filtersOpen) setFilters(NO_FILTERS);
        setFiltersToggled(!filtersOpen);
    };
    const handleClose = (): void => {
        setFilters(NO_FILTERS);
        setFiltersToggled(null);
        onClose();
    };

    return (
        <Dialog
            fullScreen
            open={month !== null}
            onClose={handleClose}
            PaperProps={{ sx: { bgcolor: "background.default" } }}
        >
            <ManagementTopBar
                title={month?.title ?? ""}
                onBack={handleClose}
                actions={
                    <Stack direction="row" alignItems="center" gap={1}>
                        {report !== null && (
                            <IconButton
                                aria-label={filtersOpen ? "Hide filters" : "Show filters"}
                                aria-pressed={filtersOpen}
                                onClick={toggleFilters}
                                sx={filtersOpen ? { bgcolor: "action.selected" } : undefined}
                            >
                                <SearchRoundedIcon />
                            </IconButton>
                        )}
                        {canAddEntry && (
                            <Button
                                variant="outlined"
                                startIcon={<AddIcon />}
                                onClick={onAddEntry}
                                sx={{
                                    borderRadius: 4,
                                    textTransform: "none",
                                    fontWeight: 700,
                                    color: BRAND_RED,
                                    borderColor: BRAND_RED,
                                    "&:hover": { borderColor: BRAND_RED, bgcolor: `${BRAND_RED}14` },
                                }}
                            >
                                Add entry
                            </Button>
                        )}
                    </Stack>
                }
            />

            <Box sx={{ p: 2, pb: 4 }}>
                {error && (
                    <Alert severity="error" onClose={onDismissError} sx={{ mb: 2, borderRadius: 3 }}>
                        {error}
                    </Alert>
                )}

                {report === null ? (
                    loading && (
                        <Stack gap={1.5} data-testid="write-off-month-skeletons">
                            {[0, 1].map(i => (
                                <Skeleton key={i} variant="rounded" height={56} sx={{ borderRadius: 3 }} />
                            ))}
                        </Stack>
                    )
                ) : (
                    <Box data-testid="write-off-report">
                        {filtersOpen && (
                            <WriteOffReportFilters
                                filters={activeFilters}
                                onChange={setFilters}
                                inputers={inputers}
                                reasons={reasons}
                            />
                        )}
                        <WriteOffReportTable
                            rows={visibleRows}
                            summary={summary}
                            showMoney={showMoney}
                            filtered={hasActiveFilter(activeFilters)}
                            onDeleteClick={onDeleteClick}
                        />
                    </Box>
                )}
            </Box>
        </Dialog>
    );
}
