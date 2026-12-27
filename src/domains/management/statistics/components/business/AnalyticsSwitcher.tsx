import React, {useState} from "react";
import {Box, Button, ButtonBase, Divider, ListSubheader, Menu, MenuItem, useMediaQuery, useTheme} from "@mui/material";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import {OVERVIEW_METRICS} from "../../utils/branchMonthsMath";
import type {OverviewMetric} from "../../utils/branchMonthsMath";

/** A report card shown full width in place of the branch table. */
export type AnalyticsCard = "overview" | "keyMetrics" | "pnl" | "expenses" | "channels" | "allTime";
/** What the Analytics tab shows: one figure across the branch table, or one report card. */
export type AnalyticsPick = OverviewMetric | AnalyticsCard;

type Option = {value: AnalyticsPick; label: string; menuLabel: string};

// First, in no group: the newest month at a glance, and what the tab opens on.
const OVERVIEW_OPTION: Option = {value: "overview", label: "Overview", menuLabel: "Overview"};
const TABLE_OPTIONS: Option[] = OVERVIEW_METRICS.map(m => ({value: m.key, label: m.label, menuLabel: m.label}));
const CARD_OPTIONS: Option[] = [
    {value: "keyMetrics", label: "KPI", menuLabel: "KPI"},
    {value: "pnl", label: "P&L", menuLabel: "Profit & loss"},
    {value: "expenses", label: "Expenses", menuLabel: "Expenses"},
    {value: "channels", label: "Channels & fees", menuLabel: "Channels & fees"},
    {value: "allTime", label: "All-time", menuLabel: "All-time stats"},
];

export function isCardPick(pick: AnalyticsPick): pick is AnalyticsCard {
    return [OVERVIEW_OPTION, ...CARD_OPTIONS].some(o => o.value === pick);
}

function labelOf(pick: AnalyticsPick): string {
    return [OVERVIEW_OPTION, ...TABLE_OPTIONS, ...CARD_OPTIONS].find(o => o.value === pick)?.menuLabel ?? "";
}

type Props = {
    value: AnalyticsPick;
    onChange: (pick: AnalyticsPick) => void;
};

function Pill({option, on, onPick}: {option: Option; on: boolean; onPick: () => void}): React.JSX.Element {
    return (
        <ButtonBase
            aria-pressed={on}
            aria-label={option.menuLabel}
            onClick={onPick}
            sx={{
                flex: "none", px: 1.75, height: 34, fontSize: 13, whiteSpace: "nowrap",
                fontWeight: on ? 700 : 500,
                color: on ? "#fff" : "text.primary",
                backgroundColor: on ? "#1c1917" : "transparent",
                borderRadius: "17px",
            }}
        >
            {option.label}
        </ButtonBase>
    );
}

/**
 * The Analytics tab's one switcher, on the date picker's row. On a tablet or desktop it is a row of
 * pills: Overview, then two groups (the branch table's figures, the report cards); on a phone, where there
 * is no room beside the dates, it folds into a dropdown in the same order.
 */
export default function AnalyticsSwitcher({value, onChange}: Props): React.JSX.Element {
    const theme = useTheme();
    const isPhone = useMediaQuery(theme.breakpoints.down("sm"));
    const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);

    if (isPhone) {
        const pick = (next: AnalyticsPick): void => {
            setAnchorEl(null);
            onChange(next);
        };
        const item = (o: Option): React.JSX.Element => {
            const on = o.value === value;
            return (
                <MenuItem
                    key={o.value}
                    role="menuitemradio"
                    aria-checked={on}
                    selected={on}
                    onClick={() => pick(o.value)}
                    sx={{minHeight: 44, fontSize: 15, fontWeight: on ? 600 : 500, justifyContent: "space-between", gap: 2}}
                >
                    {o.menuLabel}
                    {on && <CheckRoundedIcon fontSize="small" aria-hidden/>}
                </MenuItem>
            );
        };
        const subheader = (text: string): React.JSX.Element => (
            <ListSubheader
                sx={{
                    lineHeight: "32px", fontSize: 12, fontWeight: 600, color: "text.secondary",
                    textTransform: "uppercase", letterSpacing: ".04em",
                }}
            >
                {text}
            </ListSubheader>
        );
        return (
            <>
                <Button
                    aria-haspopup="menu"
                    aria-expanded={Boolean(anchorEl)}
                    aria-controls={anchorEl ? "analytics-switcher-menu" : undefined}
                    aria-label={`Showing ${labelOf(value)}. Change what to show`}
                    onClick={(e) => setAnchorEl(e.currentTarget)}
                    endIcon={<ExpandMoreRoundedIcon/>}
                    sx={{
                        flex: 1, minWidth: 0, height: 44, px: 1.75, borderRadius: "22px",
                        justifyContent: "space-between", textTransform: "none", fontSize: 14, fontWeight: 600,
                        color: "#fff", backgroundColor: "#1c1917",
                        "&:hover": {backgroundColor: "#292524"},
                    }}
                >
                    <Box component="span" sx={{overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap"}}>
                        {labelOf(value)}
                    </Box>
                </Button>
                <Menu
                    id="analytics-switcher-menu"
                    anchorEl={anchorEl}
                    open={Boolean(anchorEl)}
                    onClose={() => setAnchorEl(null)}
                    anchorOrigin={{vertical: "bottom", horizontal: "right"}}
                    transformOrigin={{vertical: "top", horizontal: "right"}}
                    slotProps={{
                        paper: {sx: {width: 240, borderRadius: 3.5, mt: 0.5}},
                        list: {"aria-label": "What to show"},
                    }}
                >
                    {item(OVERVIEW_OPTION)}
                    <Divider/>
                    {subheader("By branch")}
                    {TABLE_OPTIONS.map(item)}
                    <Divider/>
                    {subheader("Reports")}
                    {CARD_OPTIONS.map(item)}
                </Menu>
            </>
        );
    }

    const divider = <Box component="span" aria-hidden sx={{width: "1px", height: 22, backgroundColor: "#d6d3d1", mx: 1}}/>;

    return (
        <Box
            role="group"
            aria-label="What to show"
            sx={{
                display: "flex", flexWrap: "wrap", alignItems: "center", gap: "2px", p: "3px",
                border: "1px solid #d6d3d1", borderRadius: "20px", backgroundColor: "#fff",
            }}
        >
            <Pill option={OVERVIEW_OPTION} on={value === "overview"} onPick={() => onChange("overview")}/>
            {divider}
            {TABLE_OPTIONS.map(o => <Pill key={o.value} option={o} on={o.value === value} onPick={() => onChange(o.value)}/>)}
            {divider}
            {CARD_OPTIONS.map(o => <Pill key={o.value} option={o} on={o.value === value} onPick={() => onChange(o.value)}/>)}
        </Box>
    );
}
