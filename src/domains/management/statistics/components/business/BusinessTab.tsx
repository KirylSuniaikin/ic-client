import React, {useState} from "react";
import {Alert, Box, Card, CardContent, Chip, Typography} from "@mui/material";
import CategoryClassificationDrawer from "./CategoryClassificationDrawer";
import MonthlyExpensesPivotCard from "./MonthlyExpensesPivotCard";
import InventoryCogsCard from "./InventoryCogsCard";
import ChannelPerformanceCard from "./ChannelPerformanceCard";
import KpiBlockCard from "./KpiBlockCard";
import ProfitAndLossCard from "./ProfitAndLossCard";
import CollapsibleCard from "./CollapsibleCard";
import WriteOffsCard from "./WriteOffsCard";
import CardDownloadButton from "../../../_shared/components/CardDownloadButton";
import PricingCostCardsSection from "../PricingCostCardsSection";
import {useBusinessCategories} from "../../hooks/useBusinessCategories";
import type {CategoryClassificationPatch} from "../../hooks/useBusinessCategories";
import {formatBd, isLedgerIncomeBlock} from "./businessFormat";
import {StatSkeleton} from "../performance/statPlaceholders";
import {BRAND_RED} from "../../../../../shared/utils/theme";
import {downloadBusinessSheet} from "../../../../../shared/api/management";
import ErrorSnackbar from "../../../../../shared/components/ErrorSnackbar";
import type {BusinessExportSection, BusinessStatsResponse, ChannelField} from "../../types";

type Props = {
    data: BusinessStatsResponse | null;
    loading: boolean;
    onRefresh: () => Promise<void>;
    channelSaving: ReadonlySet<string>;
    channelErrors: ReadonlyMap<string, string>;
    channelSaveError: string | null;
    onSaveChannelCell: (period: string, channelKey: string, field: ChannelField, value: number | null) => void;
    onRevertChannelRow: (period: string, channelKey: string) => void;
    onDismissChannelSaveError: () => void;
};

/**
 * The owner's business-level monthly report.
 *
 * <p>Classification sits at the top because it gates everything below it: the pivot, and later the
 * profit statement, read {@code pnl_class} through a join, so unclassified spend is money the report
 * can show but cannot place.
 *
 * <p>The month range lives in {@code StatisticsComponent}'s filter row rather than here, so it sits
 * alongside the other tabs' controls instead of inventing a second place to change scope.
 */

function monthLabel(period: string | undefined): string {
    if (!period) return "";
    const [y, m] = period.split("-");
    return new Date(Number(y), Number(m) - 1, 1)
        .toLocaleDateString("en-US", {month: "long", year: "numeric"});
}

export default function BusinessTab({
                                        data, loading, onRefresh, channelSaving, channelErrors, channelSaveError,
                                        onSaveChannelCell, onRevertChannelRow, onDismissChannelSaveError,
                                    }: Props): React.JSX.Element {
    const {
        categories, savingIds: classifyingIds, saveError: classifyError, clearSaveError: clearClassifyError, classify,
    } = useBusinessCategories();
    const [drawerOpen, setDrawerOpen] = useState<boolean>(false);

    // The month range on screen is the report's own, so a file always matches the figures beside it.
    const exportButton = (cardName: string, sections?: ReadonlyArray<BusinessExportSection>): React.ReactNode => {
        const months = data?.months ?? [];
        if (months.length === 0) return undefined;
        return (
            <CardDownloadButton
                cardName={cardName}
                onDownload={() => downloadBusinessSheet(months[0], months[months.length - 1], sections)}
            />
        );
    };

    // A card that shows nothing while shut just forces you to open all six, so each carries the
    // one number you would have opened it for.
    const latestPnl = data?.profitAndLoss[data.profitAndLoss.length - 1];
    const pnlSummary = latestPnl
        ? `net profit ${formatBd(latestPnl.netProfit)} BHD in ${monthLabel(latestPnl.period)}`
        : undefined;
    const noChannels = (data?.channels ?? []).every(m => m.rows.length === 0);
    const feesMissing = (data?.channels ?? []).some(m => m.appFeesMissing);
    const channelSummary = noChannels
        ? "no orders in this range yet"
        : `${data?.channels[data.channels.length - 1]?.rows.length ?? 0} channels`;
    const blockedMonths = (data?.inventoryCogs ?? [])
        .filter(m => m.movementCogs === null && !m.monthInProgress).length;
    const inventorySummary = blockedMonths > 0
        ? `${blockedMonths} month${blockedMonths === 1 ? "" : "s"} missing a count`
        : "complete";
    const pivotBlocks = data?.expensePivot.blocks ?? [];
    const expenseBlockCount = pivotBlocks.filter(block => !isLedgerIncomeBlock(block)).length;

    // The unclassified count and total used to be computed here for the setup card at the top.
    // The badge that replaced it takes both straight from the report's own pivot, which is the
    // figure that actually matters -- spend in the months on screen, not lifetime.

    // A classification change rewrites every month of the report, so the figures below have to be
    // refetched -- the server evicts its cache on the write, but this client still holds the old
    // payload. The refetch is not awaited: the row is saved and unlocked once the PATCH answers, and
    // a full report recompute must not hold the drawer.
    const handleClassify = async (id: number, patch: CategoryClassificationPatch): Promise<void> => {
        if (await classify(id, patch)) void onRefresh();
    };

    return (
        <Box sx={{mt: 1}}>
            {/* The two setup cards that used to sit here -- "Category classification" and
                "Ingredient costs" -- are gone on purpose. They were a permanent banner about data
                entry on a screen whose job is to report, and they said "all good" far more often
                than they said anything useful.

                Nothing was lost: each warning now rides as a badge on the report it actually
                affects (unclassified spend on Monthly expenses, uncosted ingredients on Menu cost
                cards), where it is next to the number it distorts, and each badge opens the same
                drawer. A clean report now means there is nothing to say. */}

            {loading && data === null ? (
                <Card sx={{borderRadius: 3, boxShadow: 3, mb: 2}}>
                    <CardContent><StatSkeleton lines={6}/></CardContent>
                </Card>
            ) : data === null ? (
                <Card sx={{borderRadius: 3, boxShadow: 3, mb: 2}}>
                    <CardContent>
                        <Typography variant="body2" sx={{color: '#8a807a'}}>
                            The report could not be loaded.
                        </Typography>
                    </CardContent>
                </Card>
            ) : (
                <>
                    <Box sx={{display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 0.5, mb: 1}}>
                        <Typography variant="body2" sx={{color: '#8a807a'}}>Download full business report</Typography>
                        {exportButton("full business report")}
                    </Box>

                    {data.notices.map(notice => (
                        <Alert key={notice} severity="info" sx={{mb: 2, borderRadius: 2}}>
                            {notice}
                        </Alert>
                    ))}

                    <CollapsibleCard title="📊 Key metrics" defaultExpanded
                                     action={exportButton("Key metrics", ["KPI"])}
                                     info="Every metric is business-wide, all branches summed. A metric showing an em dash is missing an input rather than reading zero — hover it for the reason. Margins divide by net revenue (gross revenue less app fees); food cost, COGS and labour divide by gross revenue. Food cost is the actual COGS from the profit statement (stock movement less staff meals, comps and in-kind write-offs); the recipe-card figure beside it is what the recipes predict, and the gap is spoilage plus the unexplained variance. Without a stock count food cost and prime cost show an em dash rather than an estimate. Direct orders are pick-up and our own delivery. Trading days are the days with a shift opening or any order, counted rather than assumed. Prime cost is the actual COGS plus labour (staff meals included once, in labour), and its percentage divides by gross revenue."
                                     summary={monthLabel(data.months[data.months.length - 1])}>
                        <KpiBlockCard blocks={data.kpi}/>
                    </CollapsibleCard>

                    {/* Above the profit statement on purpose: the P&L takes its revenue from here,
                        edits included, so this is where a wrong revenue figure gets corrected. */}
                    <CollapsibleCard
                        title="🛵 Channel performance"
                        action={exportButton("Channel performance", ["CHANNELS"])}
                        summary={channelSummary}
                        info={<>
                            Orders and gross revenue are live from our own order records, counted
                            for the whole business. A Pick Up order counts once it has been picked
                            up. The Performance tab also counts orders still open and only the
                            branches selected there, so its figures can differ from these.
                            <br/><br/>
                            App fees have no other source — they are whatever you enter here. Every
                            figure in a box can be edited. An edited figure is tinted and replaces
                            the live one until you revert it; hover it to see what the orders say.
                            Revert puts orders and gross revenue back and keeps the app fee.
                        </>}
                        badge={feesMissing ? <Chip label="⚠ app fees missing" color="warning"/> : undefined}
                    >
                        <ChannelPerformanceCard
                            months={data.channels}
                            saving={channelSaving}
                            errors={channelErrors}
                            onSaveCell={onSaveChannelCell}
                            onRevertRow={onRevertChannelRow}
                        />
                    </CollapsibleCard>

                    <CollapsibleCard
                        title="📈 Profit &amp; loss"
                        action={exportButton("Profit and loss", ["PNL"])}
                        summary={pnlSummary}
                        info="Net profit is a cash view with two exceptions: COGS is the actual cost of goods consumed, measured from stock counts (recipe COGS + spoilage + unexplained variance), not cash, and write-offs are valued at cost, not cash. A month without a stock count shows an estimated COGS without the variance. To reconcile to cash see net cash movement in the memo below the statement. There is no depreciation — capital expenditure is expensed in the month of purchase. N/A is subtracted before operating profit, but is not part of operating expenses."
                    >
                        <ProfitAndLossCard months={data.profitAndLoss}/>
                    </CollapsibleCard>

                    <CollapsibleCard
                        title="🧾 Monthly expenses"
                        action={exportButton("Monthly expenses", ["EXPENSES"])}
                        summary={`${expenseBlockCount} blocks`}
                        info="Every ledger entry in the range apart from ledger business income (REVENUE class), which this screen does not show, grouped by its category's P&L class. Groceries and packaging appear here but are deliberately kept out of operating expenses — they reach the statement through COGS. Spend in an unclassified category is shown and counted in no total."
                        badge={data.expensePivot.unclassifiedCategoryCount > 0
                            ? <Chip
                                label={`⚠ ${data.expensePivot.unclassifiedCategoryCount} unclassified · ${formatBd(data.expensePivot.unclassifiedTotal)} BHD`}
                                onClick={() => setDrawerOpen(true)}
                                sx={{backgroundColor: BRAND_RED, color: '#fff', fontWeight: 'bold'}}/>
                            : undefined}
                    >
                        <MonthlyExpensesPivotCard
                            pivot={data.expensePivot}
                            onClassify={() => setDrawerOpen(true)}
                        />
                    </CollapsibleCard>

                    <CollapsibleCard
                        title="📦 Inventory COGS"
                        action={exportButton("Inventory COGS", ["INVENTORY_COGS"])}
                        summary={inventorySummary}
                        info="Opening + purchases − closing stock, across the whole business. Measured from stock counts. The profit statement's COGS line is this figure less the staff meals, comps / marketing and in-kind write-offs, which have lines of their own there. Purchases is split by what was bought; the split always adds back up to the total. Recipe COGS is what the recipe cards predict; the unexplained variance is stock-movement COGS minus it and minus the recorded write-offs."
                    >
                        <InventoryCogsCard months={data.inventoryCogs} profitAndLoss={data.profitAndLoss}/>
                        <Box sx={{mt: 1}}>
                            <PricingCostCardsSection
                                onCostSaved={onRefresh}
                                action={exportButton("Menu cost cards", ["COST_CARDS"])}
                            />
                        </Box>
                    </CollapsibleCard>

                    {/* Guarded for the same reason as InventoryCogsCard's `?? []`: a server that
                        predates write-offs sends no such field, and one missing section must not
                        white-screen the five cards above it. */}
                    {data.writeOffs && (
                        <CollapsibleCard
                            title="🗑️ Write-offs"
                        action={exportButton("Write-offs", ["WRITE_OFFS"])}
                            summary={`${formatBd(data.writeOffs.total)} BHD written off`}
                            info="Items that left stock without being sold, as recorded on POS (and imported from the Spoilage sheet), valued at cost when they were recorded. Business-wide; months run 05:00 to 05:00 like the rest of the business day. Waste (spoilage) is part of COGS; staff meals and comps / marketing are inside operating expenses and taken out of COGS so nothing is counted twice; personal, family and friends use is inside owner withdrawals. A line that could not be costed is counted but adds nothing to any total. Top items and staff cover the whole range."
                            badge={data.writeOffs.uncostedLines > 0
                                ? <Chip label={`⚠ ${data.writeOffs.uncostedLines} uncosted`} color="warning"/>
                                : undefined}
                        >
                            <WriteOffsCard report={data.writeOffs}/>
                        </CollapsibleCard>
                    )}
                </>
            )}

            <CategoryClassificationDrawer
                open={drawerOpen}
                categories={categories}
                savingIds={classifyingIds}
                saveError={classifyError}
                onDismissSaveError={clearClassifyError}
                onClose={() => setDrawerOpen(false)}
                onChange={(id, patch) => void handleClassify(id, patch)}
            />

            <ErrorSnackbar
                open={channelSaveError !== null}
                severity="error"
                message={channelSaveError ?? ""}
                handleClose={onDismissChannelSaveError}
                duration={6000}
            />
        </Box>
    );
}
