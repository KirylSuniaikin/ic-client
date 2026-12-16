import React, {useCallback, useState} from 'react';
import {Box, Button, CircularProgress} from '@mui/material';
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
import PricingCostCardsSection from "./PricingCostCardsSection";
import MonthRangePickerPopover from "./business/MonthRangePickerPopover";
import {useBusinessStats} from "../hooks/useBusinessStats";
import type {ProductSettingsPatch} from "../hooks/useProductCatalog";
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
    // Branch managers and city managers get the Performance tab only; every other tab is OWNER's.
    // The backend still lets them call the other statistics endpoints (D6), so this is a UI
    // narrowing, not a security gate. With a single tab there is nothing to switch, so no strip.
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
    const [dateRangeAnchorEl, setDateRangeAnchorEl] = useState<HTMLElement | null>(null);
    const [monthRangeAnchorEl, setMonthRangeAnchorEl] = useState<HTMLElement | null>(null);

    // Fetches on mount rather than on tab selection: the tab strip is cheap to switch and a
    // report that reloads every time the owner glances away is worse than one extra request.
    const businessStats = useBusinessStats();
    const refreshBusinessStats = businessStats.refresh;

    // products.unit is a costing input (the per-gram / per-ml division of a batch ingredient's
    // price), and the server drops its cached cost cards when it changes -- so the cost cards right
    // under the products table must refetch too, or they keep the old unit's figures on screen.
    const [costCardsRefreshKey, setCostCardsRefreshKey] = useState<number>(0);
    const handleProductSettingsSaved = useCallback((changed: ProductSettingsPatch): void => {
        if (changed.unit === undefined) return;
        setCostCardsRefreshKey(k => k + 1);
        // OWNER only, as with onCostSaved: the Business Stats endpoint 403s everyone else.
        if (role === StaffRoles.OWNER) void refreshBusinessStats();
    }, [role, refreshBusinessStats]);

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

    const showMultiBranchControl =
        (mode === "Performance" || mode === "Delivery" || mode === "Consumption") && multiScope.canSwitch
        && role !== StaffRoles.MANAGER;
    const showSingleBranchControl = (mode === "Reports" || mode === "Shifts") && singleScope.canSwitch;
    // Delivery reads the same range as Performance -- both grids are fetched by the same
    // refresh, so hiding the picker on one of them would leave a range nobody could change.
    const showDateRangeButton = mode === "Performance" || mode === "Delivery";
    // Business Stats deliberately opts into NO branch control: it is a business-level report, and a
    // branch selector on it would be a lie. It takes a MONTH range instead of the day-grained
    // picker, because the report has no day grain at all.
    const showMonthRangeButton = mode === "Business";
    const showFilterRow = showMultiBranchControl || showSingleBranchControl
        || showDateRangeButton || showMonthRangeButton;

    return (
        <Box sx={{display: 'flex', flexDirection: 'column', height: '100dvh', overflow: 'hidden'}}>
            {loading && (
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
                {!isReducedStats && (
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
                            { value: "Performance", label: "Performance", visible: canSeePerformance },
                            { value: "Business", label: "Business", visible: canSeeBusiness },
                            // Same gate as Performance, and not a cosmetic one: every endpoint behind
                            // this tab is /api/management/delivery/**, which is MANAGER-and-up.
                            { value: "Delivery", label: "Delivery", visible: canSeePerformance },
                            { value: "Consumption", label: "Consumption" },
                            { value: "Pricing", label: "Pricing" },
                            { value: "Reports", label: "Reports" },
                            { value: "Shifts", label: "Shifts", visible: canSeePerformance },
                        ]}
                    />
                </Box>
                )}

                {showFilterRow && (
                    <Box sx={{
                        // Room for the outlined Branch label, which sits above the field's box.
                        px: 1, pt: 1.5, pb: 1,
                        flexShrink: 0,
                        backgroundColor: "#fbfaf6",
                        display: "flex",
                        alignItems: "center",
                        flexWrap: "wrap",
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
                                    sx={PICKER_PILL_SX}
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
                            globalStats={globalStats}
                            sellStats={sellStats}
                        />
                    )}
                    {mode === "Business" && canSeeBusiness && (
                        <BusinessTab
                            data={businessStats.data}
                            loading={businessStats.loading}
                            onRefresh={businessStats.refresh}
                            channelSaving={businessStats.channelSaving}
                            channelErrors={businessStats.channelErrors}
                            channelSaveError={businessStats.channelSaveError}
                            onSaveChannelCell={businessStats.saveChannelCell}
                            onRevertChannelRow={businessStats.revertChannelRow}
                            onDismissChannelSaveError={businessStats.clearChannelSaveError}
                        />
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
                            <ProductsTable role={role} onSettingsSaved={handleProductSettingsSaved}/>
                            {canSeeCostCards && (
                                <Box sx={{mt: 1}}>
                                    <PricingCostCardsSection
                                        onCostSaved={role === StaffRoles.OWNER ? businessStats.refresh : undefined}
                                        refreshKey={costCardsRefreshKey}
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
