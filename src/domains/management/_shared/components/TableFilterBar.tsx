import * as React from "react";
import { useState } from "react";
import {
    Box,
    Button,
    Chip,
    InputAdornment,
    Menu,
    MenuItem,
    TextField,
    Typography,
    useMediaQuery,
} from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import TuneRoundedIcon from "@mui/icons-material/TuneRounded";
import ArrowDropDownRoundedIcon from "@mui/icons-material/ArrowDropDownRounded";
import theme, { BRAND_RED } from "../../../../shared/utils/theme";
import ResponsiveSheet, { SHEET_MENU_PROPS } from "./ResponsiveSheet";

export interface TableFilterOption {
    value: string;
    label: string;
}

export interface TableFilter {
    key: string;
    /** The column it narrows, e.g. "Vendor". */
    label: string;
    /** The chosen option's value; null while the filter is off. */
    value: string | null;
    options: ReadonlyArray<TableFilterOption>;
}

export interface TableSortChoice {
    value: string;
    label: string;
}

export interface TableFilterBarProps {
    search: string;
    onSearchChange: (search: string) => void;
    searchPlaceholder: string;
    filters: ReadonlyArray<TableFilter>;
    onFilterChange: (key: string, value: string | null) => void;
    /** Rows shown and rows in the table, for "6 of 87". */
    shown: number;
    total: number;
    /** Offered in the phone sheet; on a PC the column headers sort. */
    sort?: {
        value: string;
        choices: ReadonlyArray<TableSortChoice>;
        onChange: (value: string) => void;
    };
    onClear: () => void;
}

const PILL_SX = {
    height: 34,
    borderRadius: 999,
    px: 1.5,
    textTransform: "none",
    fontWeight: 500,
    fontSize: 13,
    whiteSpace: "nowrap",
    flex: "none",
} as const;

function optionLabel(filter: TableFilter): string | null {
    return filter.options.find(o => o.value === filter.value)?.label ?? null;
}

/** One header filter on a PC: dashed "+ Vendor" while off, red "Vendor: Gulf Dairy" while on. */
function FilterPill({ filter, onChange }: { filter: TableFilter; onChange: (value: string | null) => void }): React.JSX.Element {
    const [anchor, setAnchor] = useState<HTMLElement | null>(null);
    const chosen = optionLabel(filter);
    const pick = (value: string | null): void => {
        setAnchor(null);
        onChange(value);
    };

    return (
        <>
            <Button
                onClick={e => setAnchor(e.currentTarget)}
                aria-haspopup="menu"
                aria-label={chosen ? `${filter.label}: ${chosen}` : `Filter by ${filter.label}`}
                endIcon={chosen ? <ArrowDropDownRoundedIcon /> : undefined}
                sx={chosen
                    ? { ...PILL_SX, border: `2px solid ${BRAND_RED}`, bgcolor: "#fdecec", color: "#9b1c1c", "&:hover": { bgcolor: "#fbdcdc" } }
                    : { ...PILL_SX, border: "1px dashed #a8a29e", bgcolor: "#fff", color: "#44403c" }}
            >
                {chosen ? `${filter.label}: ${chosen}` : `+ ${filter.label}`}
            </Button>
            <Menu anchorEl={anchor} open={anchor !== null} onClose={() => setAnchor(null)}
                  slotProps={{ paper: { sx: { borderRadius: 3, maxHeight: 360 } } }}>
                <MenuItem selected={filter.value === null} onClick={() => pick(null)}>All</MenuItem>
                {filter.options.map(o => (
                    <MenuItem key={o.value} selected={o.value === filter.value} onClick={() => pick(o.value)}>{o.label}</MenuItem>
                ))}
            </Menu>
        </>
    );
}

/**
 * The search, filters and count above a management table, one pattern for every table. On a PC the
 * filters are pills in one row and the column headers sort; on a phone they move into a "Filter &
 * sort" sheet and the chosen ones show as chips. The table's total is not here: it sits in the
 * card or top bar header, where it is seen without scrolling.
 */
export function TableFilterBar({
    search, onSearchChange, searchPlaceholder, filters, onFilterChange, shown, total, sort, onClear,
}: TableFilterBarProps): React.JSX.Element {
    const isPhone = useMediaQuery(theme.breakpoints.down("sm"));
    const [sheetOpen, setSheetOpen] = useState<boolean>(false);
    const active = filters.filter(f => f.value !== null);
    const anything = active.length > 0 || search.trim() !== "";

    const searchField = (
        <TextField
            size="small"
            value={search}
            placeholder={searchPlaceholder}
            onChange={e => onSearchChange(e.target.value)}
            inputProps={{ "aria-label": searchPlaceholder }}
            InputProps={{
                startAdornment: (
                    <InputAdornment position="start"><SearchIcon sx={{ color: "text.disabled", fontSize: 18 }} /></InputAdornment>
                ),
            }}
            sx={{
                width: isPhone ? "100%" : 220,
                flex: "none",
                "& .MuiOutlinedInput-root": { borderRadius: 999, bgcolor: "#fff", height: isPhone ? 38 : 34, fontSize: 13 },
            }}
        />
    );
    const count = (
        <Typography variant="body2" color="text.secondary" data-testid="table-filter-count" sx={{ whiteSpace: "nowrap" }}>
            <Box component="b" sx={{ color: "text.primary" }}>{shown}</Box> of {total}
        </Typography>
    );
    const clear = anything && (
        <Button onClick={onClear} size="small"
                sx={{ textTransform: "none", fontWeight: 600, color: "#B3261E", minWidth: 0, whiteSpace: "nowrap" }}>
            {isPhone ? "Clear all" : "Clear"}
        </Button>
    );

    if (!isPhone) {
        return (
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                {searchField}
                {filters.map(f => (
                    <FilterPill key={f.key} filter={f} onChange={value => onFilterChange(f.key, value)} />
                ))}
                <Box sx={{ ml: "auto", display: "flex", alignItems: "center", gap: 1.5 }}>
                    {count}
                    {clear}
                </Box>
            </Box>
        );
    }

    return (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
            {searchField}
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, overflowX: "auto", pb: 0.25 }}>
                <Button
                    onClick={() => setSheetOpen(true)}
                    startIcon={<TuneRoundedIcon />}
                    sx={{ ...PILL_SX, bgcolor: "#1c1917", color: "#fff", fontWeight: 600, "&:hover": { bgcolor: "#292524" } }}
                >
                    {active.length > 0 ? `Filter & sort · ${active.length}` : "Filter & sort"}
                </Button>
                {active.map(f => (
                    <Chip key={f.key} label={optionLabel(f)} onDelete={() => onFilterChange(f.key, null)}
                          sx={{ height: 34, borderRadius: 999, bgcolor: "#fdecec", color: "#9b1c1c", fontWeight: 500, flex: "none" }} />
                ))}
            </Box>
            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", minHeight: 30 }}>
                {count}
                {clear}
            </Box>
            <ResponsiveSheet open={sheetOpen} onClose={() => setSheetOpen(false)} title="Filter & sort">
                <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
                    {sort && (
                        <TextField select size="small" label="Sort by" value={sort.value}
                                   onChange={e => sort.onChange(e.target.value)}
                                   SelectProps={{ MenuProps: SHEET_MENU_PROPS }}>
                            {sort.choices.map(c => <MenuItem key={c.value} value={c.value}>{c.label}</MenuItem>)}
                        </TextField>
                    )}
                    {filters.map(f => (
                        <TextField key={f.key} select size="small" label={f.label} value={f.value ?? ""}
                                   onChange={e => onFilterChange(f.key, e.target.value === "" ? null : e.target.value)}
                                   SelectProps={{ MenuProps: SHEET_MENU_PROPS, displayEmpty: true }}
                                   InputLabelProps={{ shrink: true }}>
                            <MenuItem value="">All</MenuItem>
                            {f.options.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                        </TextField>
                    ))}
                    <Button variant="contained" onClick={() => setSheetOpen(false)}
                            sx={{ borderRadius: 999, textTransform: "none", fontWeight: 700, bgcolor: BRAND_RED, "&:hover": { bgcolor: "#D0393A" } }}>
                        Show {shown} {shown === 1 ? "row" : "rows"}
                    </Button>
                </Box>
            </ResponsiveSheet>
        </Box>
    );
}

/** The table's total for its header: "Total 1,284.600 BD". Pressable when it opens a breakdown. */
export function TableTotal({ amount, unit = "BD", onClick, ariaLabel }: {
    amount: number;
    unit?: string;
    onClick?: () => void;
    ariaLabel?: string;
}): React.JSX.Element {
    const figure = (
        <Box sx={{ display: "flex", alignItems: "baseline", gap: 0.75, whiteSpace: "nowrap" }}>
            <Typography variant="body2" color="text.secondary">Total</Typography>
            <Typography data-testid="table-total" sx={{
                fontWeight: 700, fontSize: 18, fontVariantNumeric: "tabular-nums",
                ...(onClick ? { textDecoration: "underline dotted", textUnderlineOffset: 4 } : {}),
            }}>
                {amount.toFixed(3)} <Box component="span" sx={{ fontSize: 13, fontWeight: 500, color: "text.secondary" }}>{unit}</Box>
            </Typography>
        </Box>
    );
    if (!onClick) return figure;
    return (
        <Button onClick={onClick} aria-label={ariaLabel} sx={{ textTransform: "none", color: "inherit", px: 1, borderRadius: 2 }}>
            {figure}
        </Button>
    );
}
