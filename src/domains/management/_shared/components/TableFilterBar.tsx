import * as React from "react";
import { useState } from "react";
import {
    Box,
    Button,
    ButtonBase,
    Checkbox,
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
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import ChevronLeftRoundedIcon from "@mui/icons-material/ChevronLeftRounded";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import CheckBoxRoundedIcon from "@mui/icons-material/CheckBoxRounded";
import CheckBoxOutlineBlankRoundedIcon from "@mui/icons-material/CheckBoxOutlineBlankRounded";
import theme, { BRAND_RED } from "../../../../shared/utils/theme";
import ResponsiveSheet from "./ResponsiveSheet";

export interface TableFilterOption {
    value: string;
    label: string;
}

interface TableFilterBase {
    key: string;
    /** The column it narrows, e.g. "Vendor". */
    label: string;
    options: ReadonlyArray<TableFilterOption>;
}

/** Picks one option; reported through `onFilterChange`. */
export interface TableSingleFilter extends TableFilterBase {
    multiple?: false;
    /** The chosen option's value; null while the filter is off. */
    value: string | null;
}

/** Ticks any number of options; reported through `onMultiFilterChange`. An empty list is off. */
export interface TableMultiFilter extends TableFilterBase {
    multiple: true;
    values: ReadonlyArray<string>;
}

export type TableFilter = TableSingleFilter | TableMultiFilter;

export interface TableSortChoice {
    value: string;
    label: string;
}

export interface TableFilterBarProps {
    search: string;
    onSearchChange: (search: string) => void;
    searchPlaceholder: string;
    filters: ReadonlyArray<TableFilter>;
    /** A single-pick filter changed; null is "All". */
    onFilterChange: (key: string, value: string | null) => void;
    /** A multi-pick filter changed; [] is "All". Needed only when a filter is `multiple`. */
    onMultiFilterChange?: (key: string, values: string[]) => void;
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
    /** Phone only: a small control placed right after the Filter & sort button (e.g. Purchases' expand toggle). */
    phoneAction?: React.ReactNode;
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

function labelOf(filter: TableFilter, value: string): string {
    return filter.options.find(o => o.value === value)?.label ?? value;
}

/** The values a filter has picked, in either shape; [] while it is off. */
function pickedValues(filter: TableFilter): ReadonlyArray<string> {
    if (filter.multiple === true) return filter.values;
    return filter.value === null ? [] : [filter.value];
}

function isActive(filter: TableFilter): boolean {
    return pickedValues(filter).length > 0;
}

/** What a filter's pill says it picked: the option's name, or "· 3" for several. Null while off. */
function chosenText(filter: TableFilter): { full: string; short: string } | null {
    const picked = pickedValues(filter);
    if (picked.length === 0) return null;
    if (picked.length === 1) {
        const text = `${filter.label}: ${labelOf(filter, picked[0])}`;
        return { full: text, short: text };
    }
    return {
        full: `${filter.label}: ${picked.map(v => labelOf(filter, v)).join(", ")}`,
        short: `${filter.label} · ${picked.length}`,
    };
}

function toggled(list: ReadonlyArray<string>, value: string): string[] {
    return list.includes(value) ? list.filter(v => v !== value) : [...list, value];
}

/**
 * One header filter on a PC: dashed "+ Vendor" while off, red "Vendor: Gulf Dairy" while on. A
 * multi-pick filter ticks options in a menu that stays open, and reads "Person · 2" for several.
 */
function FilterPill({ filter, onChange, onMultiChange }: {
    filter: TableFilter;
    onChange: (value: string | null) => void;
    onMultiChange: (values: string[]) => void;
}): React.JSX.Element {
    const [anchor, setAnchor] = useState<HTMLElement | null>(null);
    const chosen = chosenText(filter);
    const pick = (value: string | null): void => {
        if (filter.multiple === true) {
            onMultiChange(value === null ? [] : toggled(filter.values, value));
            if (value === null) setAnchor(null);
            return;
        }
        setAnchor(null);
        onChange(value);
    };
    const picked = pickedValues(filter);

    return (
        <>
            <Button
                onClick={e => setAnchor(e.currentTarget)}
                aria-haspopup="menu"
                aria-label={chosen ? chosen.full : `Filter by ${filter.label}`}
                endIcon={chosen ? <ArrowDropDownRoundedIcon /> : undefined}
                sx={chosen
                    ? { ...PILL_SX, border: `2px solid ${BRAND_RED}`, bgcolor: "#fdecec", color: "#9b1c1c", "&:hover": { bgcolor: "#fbdcdc" } }
                    : { ...PILL_SX, border: "1px dashed #a8a29e", bgcolor: "#fff", color: "#44403c" }}
            >
                {chosen ? chosen.short : `+ ${filter.label}`}
            </Button>
            <Menu anchorEl={anchor} open={anchor !== null} onClose={() => setAnchor(null)}
                  slotProps={{ paper: { sx: { borderRadius: 3, maxHeight: 360 } } }}>
                <MenuItem selected={picked.length === 0} onClick={() => pick(null)}>All</MenuItem>
                {filter.options.map(o => filter.multiple === true ? (
                    <MenuItem key={o.value} role="menuitemcheckbox" aria-checked={picked.includes(o.value)}
                              onClick={() => pick(o.value)} sx={{ pl: 0.5 }}>
                        <Checkbox size="small" checked={picked.includes(o.value)} tabIndex={-1} disableRipple
                                  inputProps={{ "aria-hidden": true }}
                                  sx={{ py: 0, "&.Mui-checked": { color: BRAND_RED } }} />
                        {o.label}
                    </MenuItem>
                ) : (
                    <MenuItem key={o.value} selected={o.value === filter.value} onClick={() => pick(o.value)}>{o.label}</MenuItem>
                ))}
            </Menu>
        </>
    );
}

const SORT_PICKER = "\u0000sort";

/** One line of the phone sheet's overview: "Vendor   Gulf Dairy  ›", opening that filter's list. */
function SheetRow({ label, value, active = false, onClick }: {
    label: string;
    value: string;
    active?: boolean;
    onClick: () => void;
}): React.JSX.Element {
    return (
        <ButtonBase onClick={onClick} aria-label={`${label}: ${value}`}
                    sx={{
                        width: "100%", display: "flex", alignItems: "center", gap: 1.5, px: 2, minHeight: 52,
                        textAlign: "left", "&:not(:last-of-type)": { borderBottom: "1px solid #ece9e4" },
                    }}>
            <Typography sx={{ fontWeight: 600, fontSize: 15, flex: "none" }}>{label}</Typography>
            <Typography sx={{
                ml: "auto", minWidth: 0, fontSize: 14, color: active ? "#9b1c1c" : "text.secondary",
                fontWeight: active ? 600 : 400, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
            }}>
                {value}
            </Typography>
            <ChevronRightRoundedIcon sx={{ color: "text.disabled", flex: "none" }} />
        </ButtonBase>
    );
}

/**
 * A filter's or the sort's choices inside the phone sheet, in place of a dropdown: big tap rows,
 * ticks for a multi-pick filter, a check for a single pick. "All" (when offered) clears the filter.
 */
function OptionList({ options, picked, multiple, allLabel, onPick, onBack }: {
    options: ReadonlyArray<{ value: string; label: string }>;
    picked: ReadonlyArray<string>;
    multiple: boolean;
    /** Offered as the first row, picking null. Omit for the sort, which is never off. */
    allLabel?: string;
    onPick: (value: string | null) => void;
    onBack: () => void;
}): React.JSX.Element {
    const row = (key: string, label: string, checked: boolean, value: string | null): React.JSX.Element => (
        <ButtonBase key={key} onClick={() => onPick(value)}
                    role={multiple ? "menuitemcheckbox" : "menuitemradio"} aria-checked={checked}
                    sx={{
                        width: "100%", display: "flex", alignItems: "center", gap: 1.5, px: 1.5, minHeight: 48,
                        textAlign: "left", borderRadius: 2, bgcolor: checked ? "#fdecec" : "transparent",
                    }}>
            {multiple && value !== null ? (
                checked
                    ? <CheckBoxRoundedIcon sx={{ color: BRAND_RED }} />
                    : <CheckBoxOutlineBlankRoundedIcon sx={{ color: "#a8a29e" }} />
            ) : null}
            <Typography sx={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: checked ? 600 : 400, color: checked ? "#9b1c1c" : "text.primary" }}>
                {label}
            </Typography>
            {!multiple || value === null ? (checked && <CheckRoundedIcon sx={{ color: BRAND_RED }} />) : null}
        </ButtonBase>
    );
    return (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
            <Button onClick={onBack} startIcon={<ChevronLeftRoundedIcon />}
                    sx={{ alignSelf: "flex-start", textTransform: "none", fontWeight: 600, color: "text.secondary", ml: -1, mt: -1.5 }}>
                Filter & sort
            </Button>
            <Box role="menu" sx={{ display: "flex", flexDirection: "column", gap: 0.25 }}>
                {allLabel !== undefined && row("__all", allLabel, picked.length === 0, null)}
                {options.map(o => row(o.value, o.label, picked.includes(o.value), o.value))}
            </Box>
            {multiple && (
                <Button variant="contained" onClick={onBack}
                        sx={{ borderRadius: 999, textTransform: "none", fontWeight: 700, bgcolor: BRAND_RED, "&:hover": { bgcolor: "#D0393A" } }}>
                    Done
                </Button>
            )}
        </Box>
    );
}

/**
 * The search, filters and count above a management table, one pattern for every table. On a PC the
 * filters are pills in one row and the column headers sort; on a phone they move into a "Filter &
 * sort" sheet and the chosen ones show as chips. The table's total is not here: it sits in the
 * card or top bar header, where it is seen without scrolling.
 */
export function TableFilterBar({
    search, onSearchChange, searchPlaceholder, filters, onFilterChange, onMultiFilterChange, shown, total, sort, onClear, phoneAction,
}: TableFilterBarProps): React.JSX.Element {
    const isPhone = useMediaQuery(theme.breakpoints.down("sm"));
    const [sheetOpen, setSheetOpen] = useState<boolean>(false);
    // Which list the sheet shows: null for the overview, SORT_PICKER, or a filter's key.
    const [picker, setPicker] = useState<string | null>(null);
    const pickerFilter = picker === null ? null : filters.find(f => f.key === picker) ?? null;
    const pickerTitle = pickerFilter !== null ? pickerFilter.label : picker === SORT_PICKER ? "Sort by" : "Filter & sort";
    const closeSheet = (): void => {
        setSheetOpen(false);
        setPicker(null);
    };
    const active = filters.filter(isActive);
    const changeMulti = (key: string, values: string[]): void => onMultiFilterChange?.(key, values);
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
                    <FilterPill key={f.key} filter={f}
                                onChange={value => onFilterChange(f.key, value)}
                                onMultiChange={values => changeMulti(f.key, values)} />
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
                {phoneAction}
                {active.flatMap(f => pickedValues(f).map(value => (
                    <Chip key={`${f.key}:${value}`} label={labelOf(f, value)}
                          onDelete={() => f.multiple === true
                              ? changeMulti(f.key, f.values.filter(v => v !== value))
                              : onFilterChange(f.key, null)}
                          sx={{ height: 34, borderRadius: 999, bgcolor: "#fdecec", color: "#9b1c1c", fontWeight: 500, flex: "none" }} />
                )))}
                <Box sx={{ ml: "auto", pl: 0.5, display: "flex", alignItems: "center", gap: 0.5, flex: "none" }}>
                    {count}
                    {clear}
                </Box>
            </Box>
            <ResponsiveSheet open={sheetOpen} onClose={closeSheet} title={pickerTitle}>
                {pickerFilter !== null ? (
                    <OptionList
                        options={pickerFilter.options}
                        picked={pickedValues(pickerFilter)}
                        multiple={pickerFilter.multiple === true}
                        allLabel="All"
                        onBack={() => setPicker(null)}
                        onPick={value => {
                            if (pickerFilter.multiple === true) {
                                changeMulti(pickerFilter.key, value === null ? [] : toggled(pickerFilter.values, value));
                                return;
                            }
                            onFilterChange(pickerFilter.key, value);
                            setPicker(null);
                        }}
                    />
                ) : picker === SORT_PICKER && sort ? (
                    <OptionList
                        options={sort.choices}
                        picked={[sort.value]}
                        multiple={false}
                        onBack={() => setPicker(null)}
                        onPick={value => {
                            if (value !== null) sort.onChange(value);
                            setPicker(null);
                        }}
                    />
                ) : (
                    <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
                        <Box sx={{ border: "1px solid #ece9e4", borderRadius: 3, overflow: "hidden" }}>
                            {sort && (
                                <SheetRow label="Sort by"
                                          value={sort.choices.find(c => c.value === sort.value)?.label ?? ""}
                                          onClick={() => setPicker(SORT_PICKER)} />
                            )}
                            {filters.map(f => (
                                <SheetRow key={f.key} label={f.label}
                                          value={pickedValues(f).length === 0 ? "All" : pickedValues(f).map(v => labelOf(f, v)).join(", ")}
                                          active={isActive(f)}
                                          onClick={() => setPicker(f.key)} />
                            ))}
                        </Box>
                        <Button variant="contained" onClick={closeSheet}
                                sx={{ borderRadius: 999, textTransform: "none", fontWeight: 700, bgcolor: BRAND_RED, "&:hover": { bgcolor: "#D0393A" } }}>
                            Show {shown} {shown === 1 ? "row" : "rows"}
                        </Button>
                    </Box>
                )}
            </ResponsiveSheet>
        </Box>
    );
}

/**
 * The table's total for its header: "Total 1,284.600 BD". Pressable when it opens a breakdown.
 * `hideLabel` drops the word "Total" (a report's top bar on a phone, where room is short).
 */
export function TableTotal({ amount, unit = "BD", onClick, ariaLabel, hideLabel = false }: {
    amount: number;
    unit?: string;
    onClick?: () => void;
    ariaLabel?: string;
    hideLabel?: boolean;
}): React.JSX.Element {
    const figure = (
        <Box sx={{ display: "flex", alignItems: "baseline", gap: 0.75, whiteSpace: "nowrap", flex: "none" }}>
            {!hideLabel && <Typography variant="body2" color="text.secondary">Total</Typography>}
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
