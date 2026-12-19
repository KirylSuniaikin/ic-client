import React, {useMemo} from "react";
import {Box, ButtonBase, Card, Typography, useMediaQuery, useTheme} from "@mui/material";
import CardDownloadButton from "../../../_shared/components/CardDownloadButton";
import type {CardDownload} from "../../../_shared/components/CardDownloadButton";
import InfoHint from "./InfoHint";
import {StatSkeleton} from "../performance/statPlaceholders";
import {formatBd, shortMonthLabel} from "./businessFormat";
import {
    OVERVIEW_METRICS, branchRows, businessRow, formatChange, formatMetric, metricDef, overviewCsv,
} from "../../utils/branchMonthsMath";
import type {Change, OverviewMetric, OverviewRow} from "../../utils/branchMonthsMath";
import type {BranchMonthsResponse, ProfitAndLoss} from "../../types";

type Props = {
    data: BranchMonthsResponse | null;
    loading: boolean;
    failed: boolean;
    metric: OverviewMetric;
    onMetricChange: (metric: OverviewMetric) => void;
    /** The profit statement's months, for the two business-wide figures. Null until it has loaded. */
    profitAndLoss: ProfitAndLoss[] | null;
    profitAndLossLoading: boolean;
};

const OUTLINE = "1px solid rgba(0,0,0,0.08)";
const HEADER_BG = "#f7f6f2";
const GOOD = "#166534";
const BAD = "#b42318";
const FLAT = "#78716c";

function changeColor(change: Change): string {
    if (change.good === null) return FLAT;
    return change.good ? GOOD : BAD;
}

function sinceLabel(since: string | null): string {
    if (!since) return "—";
    const [y, m] = since.split("-");
    return new Date(Number(y), Number(m) - 1, 1).toLocaleDateString("en-US", {month: "short", year: "numeric"});
}

function Tile({label, value}: {label: string; value: string}): React.JSX.Element {
    return (
        <Card elevation={0} sx={{border: OUTLINE, borderRadius: 3.5, px: 2, py: 1.5, minWidth: 0}}>
            <Typography sx={{fontSize: 12, fontWeight: 600, color: "text.secondary"}} noWrap>{label}</Typography>
            <Typography sx={{fontSize: {xs: 17, sm: 20}, fontWeight: 700, mt: 0.25, fontVariantNumeric: "tabular-nums"}} noWrap>
                {value}
            </Typography>
        </Card>
    );
}

/**
 * The Business overview: one figure for every branch across the months of the range, each month
 * with its change from the month before, and the business's all-time totals above it.
 *
 * <p>Orders, revenue and spoilage are split by branch. Food cost and net profit exist only in the
 * business-wide accounts, so they show one row and say so rather than pretend to a split.
 */
export default function BranchMonthsOverview({
    data, loading, failed, metric, onMetricChange, profitAndLoss, profitAndLossLoading,
}: Props): React.JSX.Element {
    const theme = useTheme();
    const isPhone = useMediaQuery(theme.breakpoints.down("sm"));
    const def = metricDef(metric);

    const rows: OverviewRow[] | null = useMemo(() => {
        if (data === null) return null;
        if (def.perBranch) return branchRows(data, metric);
        if (profitAndLoss === null) return null;
        return [businessRow(data.months, profitAndLoss, metric)];
    }, [data, def.perBranch, metric, profitAndLoss]);

    const showTotal = rows !== null && rows.some(r => r.total !== null);
    const showShare = rows !== null && rows.some(r => r.share !== null);
    const waiting = (loading && data === null) || (!def.perBranch && profitAndLoss === null && profitAndLossLoading);

    const download = async (): Promise<CardDownload> => {
        if (rows === null || data === null) throw new Error("Nothing to download yet");
        const csv = overviewCsv(rows, data.months, def);
        const name = `business-${metric}-${data.months[0]}-${data.months[data.months.length - 1]}.csv`;
        // The BOM makes Excel read the arrows and the dash as UTF-8.
        return {blob: new Blob(["\ufeff" + csv], {type: "text/csv;charset=utf-8"}), filename: name};
    };

    const allTime = data?.allTime;
    const allTimeAvg = allTime && allTime.orders > 0 ? allTime.grossRevenue / allTime.orders : null;

    return (
        <Box sx={{mt: 1}} data-testid="business-overview">
            <Box sx={{display: "grid", gridTemplateColumns: {xs: "1fr 1fr", md: "repeat(4, 1fr)"}, gap: 1.5, mb: 1.5}}>
                <Tile label="All-time revenue" value={allTime ? `${formatBd(allTime.grossRevenue)} BHD` : "—"}/>
                <Tile label="All-time orders" value={allTime ? allTime.orders.toLocaleString("en-US") : "—"}/>
                <Tile label="All-time avg order" value={allTimeAvg === null ? "—" : `${formatBd(allTimeAvg)} BHD`}/>
                <Tile label="Open since" value={sinceLabel(allTime?.since ?? null)}/>
            </Box>

            <Box sx={{display: "flex", alignItems: "center", gap: 1, mb: 1.5}}>
                <Box
                    role="radiogroup"
                    aria-label="Figure to show"
                    sx={{
                        display: "flex", flex: "0 1 auto", minWidth: 0, overflowX: "auto", scrollbarWidth: "none",
                        "&::-webkit-scrollbar": {display: "none"},
                        border: "1px solid #d6d3d1", borderRadius: "17px", backgroundColor: "#fff",
                    }}
                >
                    {OVERVIEW_METRICS.map(m => {
                        const on = m.key === metric;
                        return (
                            <ButtonBase
                                key={m.key}
                                role="radio"
                                aria-checked={on}
                                onClick={() => onMetricChange(m.key)}
                                sx={{
                                    flex: "none", px: 1.75, height: 34, fontSize: 13, whiteSpace: "nowrap",
                                    fontWeight: on ? 700 : 500,
                                    color: on ? "#fff" : "text.primary",
                                    backgroundColor: on ? "#1c1917" : "transparent",
                                    borderRadius: "17px",
                                }}
                            >
                                {m.label}
                            </ButtonBase>
                        );
                    })}
                </Box>
                <Box sx={{flex: 1}}/>
                {!isPhone && (
                    <Typography sx={{fontSize: 12.5, color: "text.secondary", whiteSpace: "nowrap"}}>
                        ▲▼ vs previous month
                    </Typography>
                )}
                <InfoHint
                    label="the overview table"
                    text={<>
                        The big number is that month. The small line under it is the change from the
                        month before, for the same branch; the bottom row compares all branches
                        together. Green is the better direction, so for spoilage and food cost a drop
                        is green. Food cost % moves in percentage points. A month with nothing before
                        it to compare with shows no change.
                        <br/><br/>
                        Orders and revenue are counted from our own order records with the same rules
                        as the rest of Business, and months run 05:00 to 05:00. Figures edited by hand
                        in Channels &amp; fees are not split by branch, so they do not show here.
                        Food cost and net profit come from the business-wide accounts and cannot be
                        split by branch.
                    </>}
                />
                {rows !== null && <CardDownloadButton cardName="Overview" onDownload={download}/>}
            </Box>

            {waiting ? (
                <Card elevation={0} sx={{border: OUTLINE, borderRadius: 3.5, p: 2}}><StatSkeleton lines={5}/></Card>
            ) : rows === null || data === null ? (
                <Card elevation={0} sx={{border: OUTLINE, borderRadius: 3.5, p: 2}}>
                    <Typography variant="body2" sx={{color: "#8a807a"}} data-testid="business-overview-error">
                        {failed || def.perBranch ? "The overview could not be loaded." : "The profit statement could not be loaded."}
                    </Typography>
                </Card>
            ) : (
                <Card elevation={0} sx={{border: OUTLINE, borderRadius: 3.5, overflowX: "auto", WebkitOverflowScrolling: "touch"}}>
                    <Box
                        component="table"
                        aria-label={def.heading}
                        sx={{
                            borderCollapse: "separate", borderSpacing: 0, width: "100%", fontSize: 13,
                            fontVariantNumeric: "tabular-nums",
                            "& th, & td": {textAlign: "right", px: 1.5, whiteSpace: "nowrap"},
                            "& th": {
                                py: 1.1, fontSize: 12, fontWeight: 600, color: "text.secondary",
                                backgroundColor: HEADER_BG, borderBottom: "1px solid #e0ddd6",
                            },
                            "& td": {py: 1, borderBottom: "1px solid #eeece8", backgroundColor: "#fff", verticalAlign: "top"},
                            "& tr:last-of-type td": {borderBottom: 0},
                            "& th:first-of-type, & td:first-of-type": {
                                textAlign: "left", position: "sticky", left: 0, zIndex: 1,
                                maxWidth: {xs: 110, sm: 220}, overflow: "hidden", textOverflow: "ellipsis",
                            },
                        }}
                    >
                        <thead>
                            <tr>
                                <th scope="col">{isPhone ? def.label : def.heading}</th>
                                {data.months.map(period => <th key={period} scope="col">{shortMonthLabel(period)}</th>)}
                                {showTotal && <th scope="col" style={{backgroundColor: "#efece6"}}>{def.additive ? "Total" : "Average"}</th>}
                                {showShare && <th scope="col">Share</th>}
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map(row => {
                                const rowBg = row.summary ? "#faf8f4" : "#fff";
                                return (
                                    <tr key={row.key} data-testid={`overview-row-${row.key}`}>
                                        <Box component="td" sx={{fontWeight: row.summary ? 700 : 600, backgroundColor: `${rowBg} !important`}}>
                                            {row.name}
                                        </Box>
                                        {row.cells.map(cell => (
                                            <Box component="td" key={cell.period} sx={{backgroundColor: `${rowBg} !important`}}>
                                                <Box component="span" sx={{display: "block", fontWeight: row.summary ? 700 : 600}}>
                                                    {formatMetric(cell.value, def)}
                                                </Box>
                                                <Box
                                                    component="span"
                                                    data-testid={`overview-change-${row.key}-${cell.period}`}
                                                    sx={{
                                                        display: "block", minHeight: 16, mt: 0.25, fontSize: 11.5, fontWeight: 600,
                                                        color: cell.change ? changeColor(cell.change) : FLAT,
                                                    }}
                                                >
                                                    {formatChange(cell.change)}
                                                </Box>
                                            </Box>
                                        ))}
                                        {showTotal && (
                                            <Box component="td" sx={{fontWeight: 700, backgroundColor: `${row.summary ? "#efece6" : "#faf8f4"} !important`}}>
                                                {formatMetric(row.total, def)}
                                            </Box>
                                        )}
                                        {showShare && (
                                            <Box component="td" sx={{backgroundColor: `${rowBg} !important`, fontWeight: row.summary ? 700 : 400}}>
                                                {row.share === null ? "—" : `${Math.round(row.share)}%`}
                                            </Box>
                                        )}
                                    </tr>
                                );
                            })}
                        </tbody>
                    </Box>
                </Card>
            )}

            {!def.perBranch && rows !== null && (
                <Typography sx={{fontSize: 12, color: "text.secondary", mt: 1, px: 0.5}} data-testid="overview-business-wide-note">
                    Not split by branch: {def.label.toLowerCase()} comes from the business-wide accounts.
                </Typography>
            )}
            {isPhone && rows !== null && (
                <Typography sx={{fontSize: 12, color: "text.secondary", mt: 1, px: 0.5}}>
                    Swipe the table for more months. ▲▼ vs previous month.
                </Typography>
            )}
        </Box>
    );
}
