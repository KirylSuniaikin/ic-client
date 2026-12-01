import React from "react";
import {
    Alert, Card, CardContent, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tooltip, Typography
} from "@mui/material";
import type {InventoryCogs, InventoryCogsState, ProfitAndLoss} from "../../types";
import {formatBd} from "./businessFormat";

type Props = {
    months: InventoryCogs[];
    /** Source of the recipe COGS and the unexplained variance; matched to months by period. */
    profitAndLoss: ProfitAndLoss[];
};

/**
 * What the message says when a month cannot be computed.
 *
 * <p>Each names the document that is missing, because "no data" tells the owner nothing they can act
 * on and "0.000" would be an outright lie.
 */
const STATE_MESSAGES: Record<InventoryCogsState, string | null> = {
    OK: null,
    PARTIAL_BRANCHES: "Covers only part of the business",
    MISSING_OPENING: "No closing stock count for the previous month — there is no opening balance to work from",
    MISSING_ENDING: "No stock count for this month",
    MISSING_PURCHASES: "Nothing booked to Groceries or Packaging in the ledger this month",
    NO_DATA: "No stock counts and no goods spend recorded for this month",
};

function monthLabel(period: string): string {
    const [year, month] = period.split("-");
    return new Date(Number(year), Number(month) - 1, 1)
        .toLocaleDateString("en-US", {month: "short", year: "2-digit"});
}

/**
 * Inventory-movement COGS: opening + purchases − ending.
 *
 * <p>This is <strong>not</strong> the P&L's COGS line, though it is that line's source: the P&L takes
 * this figure less the staff meals, comps / marketing and in-kind write-offs, which have lines of
 * their own. The rows below break it into recipe COGS, the write-offs and the unexplained variance.
 *
 * <p>A month with a missing input shows an em dash and says which document is missing. It never
 * shows a zero: zero is a claim about the business, absence is a claim about the paperwork, and
 * printing the first when you mean the second turns unfiled invoices into a brilliant margin.
 */
/**
 * One labelled row of the statement, one cell per month.
 *
 * <p>Extracted because the rows are no longer a fixed list — the purchases breakdown is whatever
 * categories the ledger has — so they cannot all come out of one array literal any more.
 */
function SimpleRow(
    {label, pick, months, indent = false, hint, emphasis = false}: {
        label: string;
        pick: (m: InventoryCogs) => number | null;
        months: InventoryCogs[];
        indent?: boolean;
        hint?: string;
        emphasis?: boolean;
    }
): React.JSX.Element {
    return (
        <TableRow hover>
            <TableCell sx={{
                whiteSpace: 'nowrap',
                pl: indent ? 4 : undefined,
                color: indent ? '#8a807a' : undefined,
                fontWeight: emphasis ? 'bold' : undefined,
            }}>
                {hint ? (
                    <Tooltip title={hint}>
                        <span style={{borderBottom: '1px dotted #8a807a'}}>{label}</span>
                    </Tooltip>
                ) : label}
            </TableCell>
            {months.map(m => (
                <TableCell key={m.period} align="right"
                           sx={{whiteSpace: 'nowrap', fontWeight: emphasis ? 'bold' : undefined}}>
                    {pick(m) === null ? "—" : formatBd(pick(m))}
                </TableCell>
            ))}
        </TableRow>
    );
}

export default function InventoryCogsCard({months, profitAndLoss}: Props): React.JSX.Element {
    // A month with no P&L row prints an em dash rather than a zero.
    const pnlFor = (period: string): ProfitAndLoss | undefined =>
        profitAndLoss.find(p => p.period === period);

    // Every category the server sent, in every month on screen — no filtering on the amount.
    //
    // Hiding a category because it happened to be zero this month was wrong twice over: a month
    // with no packaging spend is a fact worth printing, and when every category was zero the rows
    // vanished entirely and the card showed a bare "Purchases" with nothing under it, which reads
    // as though the split were broken rather than as though nothing had been bought.
    //
    // The server has already decided what belongs here: only categories classified COGS_PURCHASES
    // reach this list at all, so anything in it has earned its row.
    //
    // `?? []` is not defensive noise: a backend that predates this field returns no
    // purchaseBreakdown at all, and reading .map off undefined takes the whole tab down with a
    // white screen. A card that quietly shows no breakdown against an old server is a much better
    // failure than one that removes the five cards next to it.
    const breakdownCategories = Array.from(new Set(
        months.flatMap(m => (m.purchaseBreakdown ?? []).map(l => l.categoryName))
    )).sort();

    const actionable = months.filter(m => m.movementCogs === null && !m.monthInProgress);

    return (
        <>
            {actionable.length > 0 && (
                <Alert severity="warning" sx={{mb: 2, borderRadius: 2}}>
                    {actionable.length} completed month{actionable.length === 1 ? "" : "s"} cannot
                    be computed. {actionable[0].missingReports.slice(0, 3).join("; ")}
                    {actionable[0].missingReports.length > 3 ? "; …" : ""}
                </Alert>
            )}

            <TableContainer sx={{overflowX: 'auto', WebkitOverflowScrolling: 'touch'}}>
                <Table size="small">
                    <TableHead>
                        <TableRow>
                            <TableCell sx={{fontWeight: 'bold'}}>Metric</TableCell>
                            {months.map(m => (
                                <TableCell key={m.period} align="right"
                                           sx={{fontWeight: 'bold', whiteSpace: 'nowrap'}}>
                                    {monthLabel(m.period)}
                                </TableCell>
                            ))}
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {/* The +/=/− prefixes carry the arithmetic, because without them the
                            indented breakdown reads as though Available were built from it.
                            Available is Opening + the WHOLE Purchases row; the indented lines are
                            a breakdown of that row and always add back up to it. */}
                        <SimpleRow label="Opening inventory" pick={m => m.openingInventory} months={months}/>
                        <SimpleRow label="+ Purchases" pick={m => m.purchases} months={months}/>

                        {/* Driven by the data, not a fixed Groceries/Packaging pair: these are
                            whatever accounting categories are classified COGS_PURCHASES. Classify a
                            new one that way and it appears here with no code change — and nothing
                            can fall between two hardcoded names and vanish. */}
                        {breakdownCategories.map(name => (
                            <SimpleRow
                                key={name}
                                // "Groceries Purchases", not "Groceries": the row is money spent on
                                // groceries this month, not a stock of them, and one word of
                                // context stops it reading as an inventory line next to the two
                                // that genuinely are.
                                label={`${name} Purchases`}
                                indent
                                months={months}
                                // ?? null covers both "no such line" and an explicit null amount
                                // (the category does not exist), and both print an em dash.
                                pick={m => (m.purchaseBreakdown ?? [])
                                    .find(l => l.categoryName === name)?.amount ?? null}
                            />
                        ))}

                        <SimpleRow label="= Available" pick={m => m.available} months={months}/>
                        <SimpleRow label="− Ending inventory" pick={m => m.endingInventory} months={months}/>

                        <TableRow>
                            <TableCell sx={{fontWeight: 'bold', whiteSpace: 'nowrap'}}>COGS</TableCell>
                            {months.map(m => (
                                <TableCell key={m.period} align="right"
                                           sx={{fontWeight: 'bold', whiteSpace: 'nowrap'}}>
                                    {m.movementCogs === null ? (
                                        <Tooltip title={
                                            m.monthInProgress
                                                ? "Month still in progress — the closing count is not due yet."
                                                : STATE_MESSAGES[m.state] ?? ""
                                        }>
                                            <span data-testid={`cogs-missing-${m.period}`}>—</span>
                                        </Tooltip>
                                    ) : formatBd(m.movementCogs)}
                                </TableCell>
                            ))}
                        </TableRow>

                        <TableRow>
                            <TableCell sx={{whiteSpace: 'nowrap'}}>COGS%</TableCell>
                            {months.map(m => (
                                <TableCell key={m.period} align="right" sx={{whiteSpace: 'nowrap'}}>
                                    {m.cogsPercentOfGrossRevenue === null
                                        ? "—"
                                        : `${m.cogsPercentOfGrossRevenue.toFixed(2)}%`}
                                </TableCell>
                            ))}
                        </TableRow>

                        <SimpleRow
                            label="Recipe COGS"
                            hint="What the recipe cards say the month's sales should have consumed. One part of the profit statement's COGS line, with spoilage and the unexplained variance."
                            pick={m => pnlFor(m.period)?.recipeCogs ?? null}
                            months={months}
                        />
                        {/* The variance below subtracts both write-off rows, so without them the
                            card no longer adds up on screen. Spoilage sits directly above the
                            variance at the owner's request: it is the recorded part of the waste the
                            variance is hunting for. `?? null` so an older server prints an em dash. */}
                        <SimpleRow
                            label="Staff food, comps & personal use"
                            hint="Staff meals, comps / marketing and withdrawals in kind recorded on POS, at cost. They left stock for a known reason, so they are taken out of the variance below."
                            pick={m => pnlFor(m.period)?.reconciliation.otherWriteOffs ?? null}
                            months={months}
                        />
                        <SimpleRow
                            label="Spoilage"
                            hint="Spoilage, cancelled orders and testing recorded on POS, at cost. Recorded waste, so it is taken out of the variance below."
                            pick={m => pnlFor(m.period)?.reconciliation.spoilage ?? null}
                            months={months}
                        />
                        <SimpleRow
                            label="Unexplained variance (waste / yield / theft)"
                            hint="Stock-movement COGS − recipe COGS − spoilage − staff food, comps & personal use. Positive means more was consumed than the recipes and the spoilage entry log account for."
                            emphasis
                            pick={m => pnlFor(m.period)?.reconciliation.unexplainedVariance ?? null}
                            months={months}
                        />
                        <TableRow>
                            <TableCell sx={{whiteSpace: 'nowrap', pl: 4}}>as % of gross revenue</TableCell>
                            {months.map(m => {
                                // == null, not === null: a backend that predates the rename sends no
                                // such field, and undefined.toFixed would take the card down.
                                const percent = pnlFor(m.period)?.reconciliation.variancePercentOfGrossRevenue;
                                return (
                                    <TableCell key={m.period} align="right" sx={{whiteSpace: 'nowrap'}}>
                                        {percent == null ? "—" : `${percent.toFixed(2)}%`}
                                    </TableCell>
                                );
                            })}
                        </TableRow>
                    </TableBody>
                </Table>
            </TableContainer>
        </>
    );
}
