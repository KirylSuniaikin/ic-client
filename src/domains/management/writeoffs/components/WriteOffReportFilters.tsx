import * as React from "react";
import { Button, Stack, TextField } from "@mui/material";
import { BRAND_RED } from "../../../../shared/utils/theme";
import { TABLE_FILTER_FIELD_SX } from "../../_shared/components/tableChrome";
import { FILTER_ANY, hasActiveFilter, NO_FILTERS } from "../writeOffReportRows";
import type { WriteOffFilterOption, WriteOffFilters } from "../writeOffReportRows";

type WriteOffReportFiltersProps = {
    filters: WriteOffFilters;
    onChange: (filters: WriteOffFilters) => void;
    inputers: WriteOffFilterOption[];
    reasons: WriteOffFilterOption[];
};

/**
 * The column filters of the spoilage table, as in the sheet: inputer, reason and item. Shown from the
 * start on a PC and behind the search button in the top bar on a phone; what the filtered rows add up to is the table's
 * Total row, so filtering by a person shows what that person's entries cost.
 */
export function WriteOffReportFilters({
    filters, onChange, inputers, reasons,
}: WriteOffReportFiltersProps): React.JSX.Element {
    return (
        <Stack
            direction={{ xs: "column", sm: "row" }}
            gap={1.5}
            alignItems={{ sm: "center" }}
            sx={{ mb: 1.5 }}
            data-testid="write-off-filters"
        >
            <TextField
                select
                size="small"
                label="Inputer name"
                value={filters.inputer}
                onChange={event => onChange({ ...filters, inputer: event.target.value })}
                SelectProps={{ native: true }}
                InputLabelProps={{ shrink: true }}
                inputProps={{ "data-testid": "write-off-filter-inputer" }}
                sx={TABLE_FILTER_FIELD_SX}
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
                sx={TABLE_FILTER_FIELD_SX}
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
                sx={TABLE_FILTER_FIELD_SX}
            />
            {hasActiveFilter(filters) && (
                <Button size="small" onClick={() => onChange(NO_FILTERS)} sx={{ textTransform: "none", fontWeight: 700, color: BRAND_RED }}>
                    Clear filters
                </Button>
            )}
        </Stack>
    );
}
