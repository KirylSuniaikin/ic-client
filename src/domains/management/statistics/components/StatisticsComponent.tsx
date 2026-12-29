import React, {useCallback, useEffect, useState} from 'react';
import {Box, Button, CircularProgress, useMediaQuery, useTheme} from '@mui/material';
import {ManagementTopBar} from "../../_shared/components/ManagementTopBar";
import {SectionTabs} from "../../_shared/components/SectionTabs";
import {ConsumptionStatistics} from "../../consumption/components/ConsumptionStatistics";
import {VendorSpendCard} from "../../consumption/components/VendorSpendCard";
import {DoughUsageTable} from "./DoughUsageTable";
import {ProductsTable} from "./ProductsTable";
import {VatReportCard} from "./VatReportCard";
import {ReportsExportCard} from "./ReportsExportCard";
import {StaffRoles, hasCityAccess} from "../../../auth/types";
import {StaffSummaryContent} from "../../shift/components/StaffSummaryContent";
import PrepPlanTable from "./PrepPlanTable";
import BusinessTab from "./business/BusinessTab";
import BusinessNotices from "./business/BusinessNotices";
import AnalyticsSwitcher, {isCardPick} from "./business/AnalyticsSwitcher";
import {GlobalStatsCard} from "./performance/GlobalStatsCard";
import type {AnalyticsPick} from "./business/AnalyticsSwitcher";
import CardDownloadButton from "../../_shared/components/CardDownloadButton";
import {downloadBusinessSheet} from "../../../../shared/api/management";
import PricingCostCardsSection from "./PricingCostCardsSection";
import MonthRangePickerPopover from "./business/MonthRangePickerPopover";
import {useBusinessStats} from "../hooks/useBusinessStats";
import {useBranchMonths} from "../hooks/useBranchMonths";
import {useNoticeDismissals} from "../hooks/useNoticeDismissals";
import {reportNotices} from "../utils/noticeIdentity";
import BranchMonthsOverview from "./business/BranchMonthsOverview";
import {metricDef} from "../utils/branchMonthsMath";
import {format} from "date-fns";
import type {ProductSettingsPatch} from "../hooks/useProductCatalog";
import type {ProductTO} from "../../inventory/types";
import {PerformanceTab} from "./tabs/PerformanceTab";
import {DeliveryTab} from "./tabs/DeliveryTab";
import {useStatistics} from "../hooks/useStatistics";
import {useDashboard} from "../hooks/useDashboard";
import {buildDashboardQuery} from "../utils/dashboardMath";
import type {DashboardQuery} from "../types";
import {DateRangePickerPopover} from "./performance/DateRangePickerPopover";
import {formatStatDate, formatStatRange} from "./performance/statsFormat";
import {BranchSelectorComponent} from "../../_shared/components/BranchSelectorComponent";
import {BranchMultiSelectComponent, renderSelectedLabel} from "../../_shared/components/BranchMultiSelectComponent";
import {useBranchScope, useMultiBranchScope} from "../../_shared/hooks/useBranchScope";
import CalendarTodayRoundedIcon from "@mui/icons-material/CalendarTodayRounded";
import {PICKER_PILL_SX} from "./pickerPill";
import type {IBranch} from "../../inventory/types";

interface StatisticsComponentProps {
    onClose: () => void;
    branchId: string;
    role: StaffRoles | null;
}

type StatsMode = "Performance" | "Business" | "Delivery" | "Consumption" | "Pricing" | "Reports" | "Shifts";

/** Analytics opens on six months: comparing one figure across months is the point of its overview. */
const BUSINESS_MONTHS_BACK = 5;

/**
 * The report card shown under the branch table for a figure that has one, so picking Spoilage or
 * Food cost % shows both the per-month figure and the card that explains it.
 */
function cardUnderTable(pick: AnalyticsPick): "spoilage" | "foodCost" | null {
    return pick === "spoilage" || pick === "foodCost" ? pick : null;
}

export default function StatisticsComponent({onClose, branchId, role}: StatisticsComponentProps): JSX.Element {
    // StatisticsComponent only receives a raw branchId string (not the full IBranch the
    // other adapted screens get from AdminHomePage), so the scope fallback is built here --
    // display fields are never read off it, only .id, since it's used only when no
    // ManagementBranchScopeProvider is mounted (see useBranchScope's graceful fallback).
    const fallbackBranch: IBranch = {id: branchId, externalId: branchId, branchNo: 0, branchName: "", locale: "", latitude: null, longitude: null};

    // One multi-select scope shared by Performance + Consumption (both render the same
    // filter-row control and Consumption's DoughUsageTable is fed by this same useStatistics
    // call), and one single-select scope shared by Reports + Shifts.
    const multiScope = useMultiBranchScope(fallbackBranch);
    const singleScope = useBranchScope(fallbackBranch);

    // Computed BEFORE useStatistics: it also decides whether get_statistics and the delivery
    // fetches are made at all -- /api/get_statistics and /api/management/delivery/** are both
    // MANAGER-and-up. Dough usage (Consumption) comes from its own endpoint for every role.
    // Performance, Delivery and Shifts share the same audience: a branch manager sees their own
    // branch's figures, a city-level role sees whichever branches they select.
    const canSeePerformance = role === StaffRoles.MANAGER || hasCityAccess(role);
    // Branch managers and city managers get the Dashboard and Pricing tabs only; every other tab
    // is OWNER's. The backend still lets them call the other statistics endpoints (D6), so this
    // is a UI narrowing, not a security gate.
    const isReducedStats = role === StaffRoles.MANAGER || role === StaffRoles.SUPER_MANAGER;

    const {
        loading,
        globalStats,
        rangeStats,
        sellStats,
        doughUsage,
        deliveryAvailability,
        deliveryStatsScope,
        deliveryHourly,
        deliveryEstimateAccuracy,
        deliverySkipReasons,
        deliveryChainScope,
        dateRange,
        setDateRange,
        compareSelection,
        setCompareSelection,
        refresh,
    } = useStatistics(multiScope.selected.map(b => b.id), canSeePerformance);

    // The dates the dashboard was last asked for. Set on Refresh only, like the rest of this
    // screen: the picker's own range moves on every click and must not refetch on each one.
    const [dashboardQuery, setDashboardQuery] = useState<DashboardQuery>(
        () => buildDashboardQuery(dateRange[0], compareSelection));
    const dashboard = useDashboard(multiScope.selected.map(b => b.id), dashboardQuery, canSeePerformance);
    const reloadDashboard = dashboard.reload;

    // Business Stats is the consolidated company P&L, owner withdrawals included, and it has no
    // branch dimension to scope it by -- so there is no version of it a branch manager could see
    // that is not the owner's full picture. Mirrors the OWNER-only SecurityConfig matcher; the
    // server is the real gate, this only keeps a tab nobody can use off the strip.
    const canSeeBusiness = role === StaffRoles.OWNER;

    // Same audience as canSeePerformance (MANAGER, SUPER_MANAGER, OWNER); named separately because it
    // gates a different section and the two may diverge later. Deliberately the same inline expression
    // style as canSeeBusiness/canSeePerformance in this file, not the equivalent isManagerRole() helper
    // in domains/auth/types.ts, to match this file's existing convention of inlining role checks.
    const canSeeCostCards = role === StaffRoles.MANAGER || hasCityAccess(role);
    const [mode, setMode] = useState<StatsMode>(canSeePerformance ? "Performance" : "Consumption");
    const theme = useTheme();
    const isPhone = useMediaQuery(theme.breakpoints.down("sm"));
    const [dateRangeAnchorEl, setDateRangeAnchorEl] = useState<HTMLElement | null>(null);
    const [monthRangeAnchorEl, setMonthRangeAnchorEl] = useState<HTMLElement | null>(null);

    // The Analytics tab (internally still "Business") loads nothing until it is first opened, and its
    // branch table comes from its own small endpoint. The full report (pivot, profit statement, stock
    // reconciliation for every month of the range) loads for a pick that reads it: Overview, which the
    // tab opens on, a report card, a figure only the profit statement has, or a figure with a card
    // under the table. Once loaded, each stays loaded.
    const [analyticsPick, setAnalyticsPick] = useState<AnalyticsPick>("overview");
    const [businessOpened, setBusinessOpened] = useState<boolean>(false);
    const [reportWanted, setReportWanted] = useState<boolean>(false);
    const onBusiness = mode === "Business" && canSeeBusiness;
    const pickIsCard = isCardPick(analyticsPick);
    // The all-time card is read from get_statistics, not the monthly report, so picking it must not
    // wake the heavy report request.
    const pickIsAllTime = analyticsPick === "allTime";
    const pickIsReportCard = pickIsCard && !pickIsAllTime;
    const tableMetric = pickIsCard ? null : analyticsPick;
    const needsReport = onBusiness && (pickIsReportCard
        || cardUnderTable(analyticsPick) !== null
        || (tableMetric !== null && !metricDef(tableMetric).perBranch));
    useEffect(() => {
        if (onBusiness) setBusinessOpened(true);
        if (needsReport) setReportWanted(true);
    }, [onBusiness, needsReport]);
    const loadsBusiness = canSeeBusiness && (businessOpened || onBusiness);
    const loadsReport = canSeeBusiness && (reportWanted || needsReport);
    const businessStats = useBusinessStats({enabled: loadsReport, monthsBack: BUSINESS_MONTHS_BACK});
    const branchMonths = useBranchMonths(
        format(businessStats.range.from, "yyyy-MM"), format(businessStats.range.to, "yyyy-MM"), loadsBusiness);
    const refreshBusinessStats = businessStats.refresh;
    // The hidden-notices list rides with the report: notices only exist once the report has loaded.
    const noticeDismissals = useNoticeDismissals(loadsReport);
    const exportFrom = format(businessStats.range.from, "yyyy-MM");
    const exportTo = format(businessStats.range.to, "yyyy-MM");
    // The whole range as one Excel workbook, one sheet per table, whatever is picked on screen.
    const downloadAnalytics = useCallback(async () => {
        const {blob} = await downloadBusinessSheet(exportFrom, exportTo);
        return {blob, filename: `IC-Pizza-Analytics-${exportFrom}-${exportTo}.xlsx`};
    }, [exportFrom, exportTo]);

    // products.unit is a costing input (the per-gram / per-ml division of a batch ingredient's
    // price), and the server drops its cached cost cards when it changes -- so the cost cards right
    // under the products table must refetch too, or they keep the old unit's figures on screen.
    const [costCardsRefreshKey, setCostCardsRefreshKey] = useState<number>(0);
    const handleProductSettingsSaved = useCallback((changed: ProductSettingsPatch): void => {
        if (changed.unit === undefined) return;
        setCostCardsRefreshKey(k => k + 1);
        // OWNER only, as with onCostSaved: the Business Stats endpoint 403s everyone else.
        if (loadsReport) void refreshBusinessStats();
    }, [loadsReport, refreshBusinessStats]);

    // The reverse of the above: a target price changed on a cost card belongs to a product, whose row
    // sits in the products table right above the cards.
    const [productSavedFromCards, setProductSavedFromCards] = useState<ProductTO | null>(null);

    const joinedConsumptionBranchIds = multiScope.selected.map(b => b.id).join(",");
    // Vendor spend is business-wide by request: every branch, whatever the branch selector says.
    const allBranchIds = multiScope.branches.map(b => b.id).join(",");

    /**
     * What the availability card pins in its header, so two readings of the same figure can be
     * told apart.
     *
     * The two halves come from different places on purpose. The DATES come from the hook, which
     * records the range it actually fetched with — the picker's own range runs ahead of the data
     * until Refresh is pressed. The BRANCHES come from the live selection, which cannot run ahead:
     * changing it refetches. `renderSelectedLabel` is the branch control's own wording, reused so
     * the header and the control above it cannot drift apart.
     */
    const availabilityScope = deliveryStatsScope === null ? null : {
        branches: renderSelectedLabel(multiScope.selected, multiScope.branches.length),
        range: formatStatRange(deliveryStatsScope.startDate, deliveryStatsScope.finishDate),
    };

    /**
     * The applied range behind the two chain-wide delivery cards.
     *
     * Same rule as `availabilityScope` and for the same reason — it comes from the range the hook
     * actually fetched with, never from the picker, which runs ahead of the data until Refresh is
     * pressed. It carries no branch half at all: those two endpoints are called without a branch
     * filter, so naming the selected branches beside their numbers would be a straight lie.
     */
    const deliveryChainRange = deliveryChainScope === null
        ? null
        : formatStatRange(deliveryChainScope.startDate, deliveryChainScope.finishDate);

    // On Analytics only the all-time card follows the picker. The branch table already has a row per
    // branch, and the report cards (KPI, P&L, expenses, channels) are the whole business, so the
    // picker is hidden there rather than imply it scopes what it does not.
    const analyticsFollowsBranches = onBusiness && pickIsAllTime;
    const showMultiBranchControl =
        (mode === "Performance" || mode === "Delivery" || mode === "Consumption" || analyticsFollowsBranches)
        && multiScope.canSwitch && role !== StaffRoles.MANAGER;
    const showSingleBranchControl = (mode === "Reports" || mode === "Shifts") && singleScope.canSwitch;
    // Delivery reads the same range as Performance -- both grids are fetched by the same
    // refresh, so hiding the picker on one of them would leave a range nobody could change.
    const showDateRangeButton = mode === "Performance" || mode === "Delivery";
    // Analytics takes a MONTH range instead of the day-grained
    // picker, because the report has no day grain at all. Its switcher sits beside the dates.
    const showMonthRangeButton = onBusiness;
    const showFilterRow = showMultiBranchControl || showSingleBranchControl
        || showDateRangeButton || showMonthRangeButton;

    return (
        <Box sx={{display: 'flex', flexDirection: 'column', height: '100dvh', overflow: 'hidden'}}>
            {(loading || (mode === "Business" && (businessStats.loading || branchMonths.loading))) && (
                <Box sx={{position: 'fixed', top: 64, right: 16, zIndex: 1500}}>
                    <CircularProgress size={24}/>
                </Box>
            )}

            <Box sx={{flexShrink: 0}}>
                <ManagementTopBar title="Statistics" onBack={onClose}/>
            </Box>

            <Box sx={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                p: 1,
                backgroundColor: "#fbfaf6"
            }}>
                <Box sx={{
                    px: 1, pb: 1,
                    flexShrink: 0,
                    backgroundColor: "#fbfaf6",
                    overflowX: 'auto',
                    whiteSpace: 'nowrap'
                }}>
                    <SectionTabs<StatsMode>
                        value={mode}
                        onChange={setMode}
                        ariaLabel="Statistics sections"
                        options={[
                            { value: "Performance", label: "Dashboard", visible: canSeePerformance },
                            { value: "Business", label: "Analytics", visible: canSeeBusiness },
                            // Same gate as Performance, and not a cosmetic one: every endpoint behind
                            // this tab is /api/management/delivery/**, which is MANAGER-and-up.
                            { value: "Delivery", label: "Delivery", visible: canSeePerformance && !isReducedStats },
                            { value: "Consumption", label: "Consumption", visible: !isReducedStats },
                            { value: "Pricing", label: "Pricing" },
                            { value: "Reports", label: "Reports", visible: !isReducedStats },
                            { value: "Shifts", label: "Shifts", visible: canSeePerformance && !isReducedStats },
                        ]}
                    />
                </Box>

                {showFilterRow && (
                    <Box sx={{
                        // Room for the outlined Branch label, which sits above the field's box.
                        px: 1, pt: 1.5, pb: 1,
                        flexShrink: 0,
                        backgroundColor: "#fbfaf6",
                        display: "flex",
                        alignItems: "center",
                        // On a phone the Analytics row is the dates and one dropdown, side by side.
                        flexWrap: onBusiness && isPhone ? "nowrap" : "wrap",
                        gap: 1,
                    }}>
                        {showMultiBranchControl && (
                            <BranchMultiSelectComponent
                                branches={multiScope.branches}
                                selected={multiScope.selected}
                                onSelectedChange={multiScope.setSelected}
                            />
                        )}
                        {showSingleBranchControl && (
                            <BranchSelectorComponent
                                branches={singleScope.branches}
                                selectedBranch={singleScope.branch}
                                onBranchChange={singleScope.setBranch}
                            />
                        )}
                        {showDateRangeButton && (
                            <>
                                <Button
                                    variant="outlined"
                                    size="small"
                                    startIcon={<CalendarTodayRoundedIcon sx={{fontSize: 16}}/>}
                                    onClick={(e) => setDateRangeAnchorEl(e.currentTarget)}
                                    sx={PICKER_PILL_SX}
                                >
                                    {formatStatDate(dateRange[0].startDate)} — {formatStatDate(dateRange[0].endDate)}
                                </Button>
                                <DateRangePickerPopover
                                    mode="range"
                                    id="date-range-popover"
                                    open={Boolean(dateRangeAnchorEl)}
                                    anchorEl={dateRangeAnchorEl}
                                    onClose={() => setDateRangeAnchorEl(null)}
                                    range={dateRange}
                                    onRangeChange={setDateRange}
                                    compare={{selection: compareSelection, onSelectionChange: setCompareSelection}}
                                    applyLabel="🔁 Refresh"
                                    onApply={() => {
                                        refresh();
                                        setDashboardQuery(buildDashboardQuery(dateRange[0], compareSelection));
                                        // Also reloads when the dates are unchanged: Refresh means "fetch again".
                                        reloadDashboard();
                                        setDateRangeAnchorEl(null);
                                    }}
                                />
                            </>
                        )}
                        {showMonthRangeButton && (
                            <>
                                <Button
                                    variant="outlined"
                                    size="small"
                                    startIcon={<CalendarTodayRoundedIcon sx={{fontSize: 16}}/>}
                                    onClick={(e) => setMonthRangeAnchorEl(e.currentTarget)}
                                    sx={isPhone
                                        ? {...PICKER_PILL_SX, height: 44, flex: "none", whiteSpace: "nowrap"}
                                        : PICKER_PILL_SX}
                                >
                                    {businessStats.rangeLabel}
                                </Button>
                                <MonthRangePickerPopover
                                    open={Boolean(monthRangeAnchorEl)}
                                    anchorEl={monthRangeAnchorEl}
                                    range={businessStats.range}
                                    onRangeChange={businessStats.setRange}
                                    onClose={() => setMonthRangeAnchorEl(null)}
                                    onApply={() => {
                                        // No explicit refresh call: the hook refetches when the
                                        // yyyy-MM keys change, so applying an unchanged range
                                        // correctly does nothing.
                                        setMonthRangeAnchorEl(null);
                                    }}
                                />
                                <AnalyticsSwitcher value={analyticsPick} onChange={setAnalyticsPick}/>
                            </>
                        )}
                    </Box>
                )}

                <Box sx={{
                    flex: 1,
                    overflowY: "auto",
                    overscrollBehaviorY: 'contain',
                    p: 1,
                    scrollbarWidth: "none",
                    "&::-webkit-scrollbar": {display: "none"},
                }}>
                    {mode === "Performance" && (
                        <PerformanceTab
                            dashboard={dashboard}
                            selectedBranchCount={multiScope.selected.length}
                            rangeStats={rangeStats}
                            sellStats={sellStats}
                        />
                    )}

                    {onBusiness && businessStats.data !== null && (
                        <BusinessNotices notices={reportNotices(businessStats.data)} dismissals={noticeDismissals}/>
                    )}
                    {onBusiness && tableMetric !== null && (
                        <BranchMonthsOverview
                            data={branchMonths.data}
                            loading={branchMonths.loading}
                            failed={branchMonths.failed}
                            metric={tableMetric}
                            actions={<CardDownloadButton cardName="Analytics as Excel" onDownload={downloadAnalytics}/>}
                            profitAndLoss={businessStats.data?.profitAndLoss ?? null}
                            profitAndLossLoading={businessStats.loading || !businessStats.loaded}
                        />
                    )}
                    {onBusiness && pickIsAllTime && (
                        <Box sx={{mt: 1}}>
                            <GlobalStatsCard stats={globalStats}/>
                        </Box>
                    )}
                    {onBusiness && pickIsReportCard && (
                        <Box sx={{display: "flex", justifyContent: "flex-end", mt: 1}}>
                            <CardDownloadButton cardName="Analytics as Excel" onDownload={downloadAnalytics}/>
                        </Box>
                    )}
                    {onBusiness && (pickIsReportCard || cardUnderTable(analyticsPick) !== null) && (
                        <Box sx={{mt: pickIsReportCard ? 0 : 1.5}}>
                            <BusinessTab
                                // Keyed by pick so each opens fresh rather than inheriting the last
                                // one's collapsed state.
                                key={analyticsPick}
                                view={pickIsReportCard ? analyticsPick : cardUnderTable(analyticsPick) ?? undefined}
                                data={businessStats.data}
                                // Until the first answer the report is still on its way, not missing.
                                loading={businessStats.loading || !businessStats.loaded}
                                onRefresh={businessStats.refresh}
                                channelSaving={businessStats.channelSaving}
                                channelErrors={businessStats.channelErrors}
                                channelSaveError={businessStats.channelSaveError}
                                onSaveChannelCell={businessStats.saveChannelCell}
                                onRevertChannelRow={businessStats.revertChannelRow}
                                onDismissChannelSaveError={businessStats.clearChannelSaveError}
                            />
                        </Box>
                    )}
                    {mode === "Delivery" && (
                        <DeliveryTab
                            hourly={deliveryHourly}
                            availability={deliveryAvailability}
                            availabilityScope={availabilityScope}
                            estimateAccuracy={deliveryEstimateAccuracy}
                            skipReasons={deliverySkipReasons}
                            chainRange={deliveryChainRange}
                            chainScope={deliveryChainScope}
                        />
                    )}
                    {mode === "Consumption" && (
                        <Box sx={{mt: 1}}>
                            <PrepPlanTable branchIds={multiScope.selected.map(b => b.id)}/>
                            <DoughUsageTable rows={doughUsage}/>
                            <Box sx={{mt: 1}}/>
                            <ConsumptionStatistics branchId={joinedConsumptionBranchIds} role={role}/>
                            <Box sx={{mt: 2}}/>
                            <VendorSpendCard branchIds={allBranchIds}/>
                        </Box>
                    )}
                    {mode === "Reports" && (
                        <>
                            <ReportsExportCard branchId={singleScope.branch.id} role={role}/>
                            <VatReportCard branchId={singleScope.branch.id}/>
                        </>
                    )}
                    {mode === "Pricing" && (
                        <>
                            <ProductsTable role={role} onSettingsSaved={handleProductSettingsSaved}
                                           savedProduct={productSavedFromCards}/>
                            {canSeeCostCards && (
                                <Box sx={{mt: 1}}>
                                    <PricingCostCardsSection
                                        onCostSaved={loadsReport ? businessStats.refresh : undefined}
                                        refreshKey={costCardsRefreshKey}
                                        onTargetPriceSaved={setProductSavedFromCards}
                                    />
                                </Box>
                            )}
                        </>
                    )}
                    {mode === "Shifts" && <StaffSummaryContent branchId={singleScope.branch.id} role={role}/>}
                </Box>
            </Box>
        </Box>
    );
}
