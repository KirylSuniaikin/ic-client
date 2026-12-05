import * as React from "react";
import { Button, Chip, Stack, TextField, Typography } from "@mui/material";
import { formatBd } from "../../statistics/components/business/businessFormat";
import { FILTER_ANY, hasActiveFilter, NO_FILTERS } from "../writeOffReportRows";
import type { WriteOffFilterOption, WriteOffFilters, WriteOffRowsSummary } from "../writeOffReportRows";

type WriteOffReportFiltersProps = {
    filters: WriteOffFilters;
    onChange: (filters: WriteOffFilters) => void;
    inputers: WriteOffFilterOption[];
    reasons: WriteOffFilterOption[];
    /** What the filtered rows add up to. */
    summary: WriteOffRowsSummary;
};

function entryCountLabel(count: number): string {
    return count === 1 ? "1 entry" : `${count} entries`;
}

/**
 * The column filters of the spoilage table, as in the sheet: inputer, reason and item. Under them,
 * what the filtered rows add up to; the BD amount only when the server served costs (MANAGER and
 * above), so filtering by a person shows what that person's entries cost.
 */
export function WriteOffReportFilters({
    filters, onChange, inputers, reasons, summary,
}: WriteOffReportFiltersProps): React.JSX.Element {
    return (
        <Stack gap={1.5} sx={{ mb: 1.5 }}>
            <Stack direction={{ xs: "column", sm: "row" }} gap={1.5} alignItems={{ sm: "center" }}>
                <TextField
                    select
                    size="small"
                    label="Inputer name"
                    value={filters.inputer}
                    onChange={event => onChange({ ...filters, inputer: event.target.value })}
                    SelectProps={{ native: true }}
                    InputLabelProps={{ shrink: true }}
                    inputProps={{ "data-testid": "write-off-filter-inputer" }}
                    sx={{ minWidth: 180, bgcolor: "#fff" }}
                >
                    <option value={FILTER_ANY}>Everyone</option>
                    {inputers.map(option => <option key={option.key} value={option.key}>{option.label}</option>)}
                </TextField>
                <TextField
                    select
                    size="small"
                    label="Reason"
                    value={filters.reason}
                    onChange={event => onChange({ ...filters, reason: event.target.value })}
                    SelectProps={{ native: true }}
                    InputLabelProps={{ shrink: true }}
                    inputProps={{ "data-testid": "write-off-filter-reason" }}
                    sx={{ minWidth: 180, bgcolor: "#fff" }}
                >
                    <option value={FILTER_ANY}>All reasons</option>
                    {reasons.map(option => <option key={option.key} value={option.key}>{option.label}</option>)}
                </TextField>
                <TextField
                    size="small"
                    label="Item"
                    placeholder="Search item"
                    value={filters.item}
                    onChange={event => onChange({ ...filters, item: event.target.value })}
                    InputLabelProps={{ shrink: true }}
                    inputProps={{ "data-testid": "write-off-filter-item" }}
                    sx={{ minWidth: 180, bgcolor: "#fff" }}
                />
                {hasActiveFilter(filters) && (
                    <Button size="small" onClick={() => onChange(NO_FILTERS)} sx={{ textTransform: "none" }}>
                        Clear filters
                    </Button>
                )}
            </Stack>

            <Stack direction="row" alignItems="center" flexWrap="wrap" columnGap={1.5} rowGap={0.5} data-testid="write-off-summary">
                <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                    {summary.totalCost !== null
                        ? `${entryCountLabel(summary.entryCount)} · ${formatBd(summary.totalCost)} BD`
                        : entryCountLabel(summary.entryCount)}
                </Typography>
                {summary.uncostedLines > 0 && (
                    <Chip size="small" color="warning" variant="outlined" label={`${summary.uncostedLines} uncosted`} />
                )}
            </Stack>
        </Stack>
    );
}
