// Assumed: a zero write-off row prints "-0.000" (FR10's `-m.waste`), exactly as the existing cost rows do at zero; never an em dash.
import React from "react";
import {
    Box, Card, CardContent, Divider, Table, TableBody, TableCell, TableContainer, TableHead,
    TableRow, Tooltip, Typography
} from "@mui/material";
import type {ProfitAndLoss} from "../../types";
import {formatBd} from "./businessFormat";
import InfoHint from "./InfoHint";

type Props = {
    months: ProfitAndLoss[];
};

type Row = {
    label: string;
    pick: (m: ProfitAndLoss) => number | null;
    emphasis?: boolean;
    indent?: boolean;
    subItem?: boolean;   // "of which" row: already inside the line above it (I1)
    hint?: string;
    // Marks a month's figure as an estimate, beside the value rather than instead of it.
    estimated?: (m: ProfitAndLoss) => boolean;
};

const COGS_ESTIMATED_FLAG = "COGS_ESTIMATED_NO_STOCK_COUNT";

function isCogsEstimated(m: ProfitAndLoss): boolean {
    return m.flags.includes(COGS_ESTIMATED_FLAG);
}

function monthLabel(period: string): string {
    const [year, month] = period.split("-");
    return new Date(Number(year), Number(month) - 1, 1)
        .toLocaleDateString("en-US", {month: "short", year: "2-digit"});
}

const STATEMENT: Row[] = [
    {label: "Gross revenue", pick: m => m.grossRevenue},
    {label: "App fees", pick: m => -m.appFees, indent: true},
    {label: "Net revenue", pick: m => m.netRevenue, emphasis: true},
    // The actual cost of goods consumed, then its three parts as a breakdown. Waste is one of those
    // parts now, never a second deduction.
    {
        label: "Cost of goods sold", pick: m => -m.cogs, indent: true,
        estimated: isCogsEstimated,
        hint: "The actual cost of goods consumed: stock movement (opening + purchases − closing) less the staff meals, comps / marketing and in-kind write-offs, which have lines of their own below. Not cash. Without a stock count it is an estimate: recipe COGS + spoilage, with no variance.",
    },
    {
        label: "of which recipe COGS", pick: m => -m.recipeCogs, subItem: true,
        hint: "What the recipe cards say the month's sales should have consumed.",
    },
    {
        label: "of which spoilage (write-offs)", pick: m => -m.waste, subItem: true,
        hint: "Spoilage, cancelled orders and testing recorded on POS, valued at cost.",
    },
    {
        label: "of which unexplained variance",
        pick: m => m.reconciliation.unexplainedVariance === null ? null : -m.reconciliation.unexplainedVariance,
        subItem: true,
        hint: "Stock that left beyond the recipes and every recorded write-off: unrecorded waste, over-portioning, theft or a miscount. Negative when stock was found. An em dash when the month has no stock count — it is never guessed.",
    },
    {label: "Gross profit", pick: m => m.grossProfit, emphasis: true},
    {
        label: "Operating expenses", pick: m => -m.operatingExpenses, indent: true,
        hint: "Operating-expense ledger spend plus the staff meals and comps / marketing write-offs below, so it is higher than the Monthly expenses OPEX total by exactly those two rows.",
    },
    // "Of which" rows: already inside operating expenses, so they carry its sign and are styled as
    // a breakdown — separate subtraction rows would read as a second deduction.
    {
        label: "of which staff meals (write-offs)", pick: m => -m.staffMeals, subItem: true,
        hint: "Staff food recorded on POS, valued at cost. Already inside operating expenses, and also counted as labour in the Labour cost and Prime cost metrics.",
    },
    {
        label: "of which comps / marketing (write-offs)", pick: m => -m.compsMarketing, subItem: true,
        hint: "Business expenses, marketing and kitchen-manual items recorded on POS, valued at cost. Already inside operating expenses.",
    },
    {
        label: "N/A", pick: m => -m.notApplicable, indent: true,
        hint: "Spend in the N/A category. Subtracted above operating profit, but not part of operating expenses.",
    },
    {label: "Operating profit (EBITDA)", pick: m => m.operatingProfit, emphasis: true},
    {label: "Capital expenditure", pick: m => -m.capex, indent: true},
    {label: "Financing & interest", pick: m => -m.financing, indent: true},
    {label: "Owner withdrawals", pick: m => -m.ownerWithdrawals, indent: true},
    {
        label: "of which in kind (write-offs)", pick: m => -m.ownerWithdrawalsInKind, subItem: true,
        hint: "Personal, family and friends use recorded on POS, valued at cost. Already inside owner withdrawals.",
    },
    {label: "Adjustments", pick: m => m.adjustments, indent: true},
    {label: "Net profit", pick: m => m.netProfit, emphasis: true},
    {
        label: "Unclassified (in no total above)", pick: m => m.unclassified, indent: true,
        hint: "Spend whose category has no P&L class. Shown here so it cannot silently disappear.",
    },
];

const RECONCILIATION: Row[] = [
    {label: "Groceries & packaging in the ledger", pick: m => m.reconciliation.ledgerCogsPurchases},
    {label: "Purchases per invoices", pick: m => m.reconciliation.invoicePurchases},
    {
        label: "Ledger vs invoices", pick: m => m.reconciliation.ledgerVsInvoices, indent: true,
        hint: "Non-zero means one of the two systems is missing entries. This is the row that proves no grocery money left the report unaccounted for.",
    },
    {label: "Opening inventory", pick: m => m.reconciliation.openingInventory},
    {label: "Closing inventory", pick: m => m.reconciliation.endingInventory},
    {label: "COGS from stock movement", pick: m => m.reconciliation.movementCogs},
    {label: "COGS from recipes (part of COGS above)", pick: m => m.reconciliation.recipeCogs},
    // Without this row the memo no longer adds up: net cash movement adds the write-offs back.
    // `?? null` so a server that predates the field prints an em dash rather than crashing.
    {
        label: "Recorded write-offs (at cost)", pick: m => m.reconciliation.recordedWriteOffs ?? null,
        hint: "Everything written off on POS this month, valued at cost. Not cash, so it is added back in net cash movement.",
    },
    {
        label: "Net cash movement", pick: m => m.reconciliation.netCashMovement, emphasis: true,
        hint: "Net profit + stock-movement COGS − purchases (without a stock count: + recipe COGS + recorded write-offs). What the bank balance actually moved by, since neither COGS nor write-offs here are cash.",
    },
];

/**
 * The profit statement, months across.
 *
 * <p>The reconciliation memo sits inside this card rather than beside it, below a divider. In its
 * own card it would be scrolled past; here it is structurally part of reading the statement — which
 * matters, because COGS is measured from stock rather than paid, so the Net Profit line above is no
 * longer a cash figure.
 */
export default function ProfitAndLossCard({months}: Props): React.JSX.Element {
    const renderRow = (row: Row): React.JSX.Element => (
        <TableRow key={row.label} hover>
            <TableCell sx={{
                whiteSpace: 'nowrap',
                pl: row.subItem ? 6 : row.indent ? 4 : 2,
                fontWeight: row.emphasis ? 'bold' : 400,
                color: row.subItem ? '#8a807a' : undefined,
            }}>
                {row.hint ? (
                    <Tooltip title={row.hint}>
                        <span style={{borderBottom: '1px dotted #8a807a'}}>{row.label}</span>
                    </Tooltip>
                ) : row.label}
            </TableCell>
            {months.map(m => {
                const value = row.pick(m);
                return (
                    <TableCell key={m.period} align="right"
                               sx={{
                                   whiteSpace: 'nowrap',
                                   fontWeight: row.emphasis ? 'bold' : 400,
                                   color: row.subItem ? '#8a807a' : undefined,
                               }}>
                        {value === null ? "—" : formatBd(value)}
                        {row.estimated?.(m) && (
                            <Typography component="span" variant="caption"
                                        sx={{ml: 0.5, color: '#8a807a'}}>est.</Typography>
                        )}
                    </TableCell>
                );
            })}
        </TableRow>
    );

    return (
        <>
            <TableContainer sx={{overflowX: 'auto', WebkitOverflowScrolling: 'touch'}}>
                <Table size="small">
                    <TableHead>
                        <TableRow>
                            <TableCell sx={{fontWeight: 'bold'}}/>
                            {months.map(m => (
                                <TableCell key={m.period} align="right"
                                           sx={{fontWeight: 'bold', whiteSpace: 'nowrap'}}>
                                    {monthLabel(m.period)}
                                </TableCell>
                            ))}
                        </TableRow>
                    </TableHead>
                    <TableBody>{STATEMENT.map(renderRow)}</TableBody>
                </Table>
            </TableContainer>

            {/* Per month, because only some months in a range may lack a stock count. */}
            {months.some(isCogsEstimated) && (
                <Box sx={{mt: 1, display: 'flex', alignItems: 'center', gap: 0.5}}>
                    <InfoHint label="estimated COGS" text="These months have no complete stock count, so their cost of goods sold is recipe COGS + spoilage only. The unexplained variance cannot be measured and is left out rather than guessed, so COGS may be understated and gross and net profit overstated."/>
                    <Typography variant="caption" sx={{color: '#8a807a'}}>
                        COGS is an estimate for {months.filter(isCogsEstimated).map(m => monthLabel(m.period)).join(", ")} — no stock count, variance not included
                    </Typography>
                </Box>
            )}

            <Divider sx={{my: 2}}/>

            <Typography variant="subtitle2" fontWeight="bold" sx={{mb: 1}}>
                COGS reconciliation — memo
            </Typography>

            <TableContainer sx={{overflowX: 'auto', WebkitOverflowScrolling: 'touch'}}>
                <Table size="small">
                    <TableBody>
                        {RECONCILIATION.map(renderRow)}
                    </TableBody>
                </Table>
            </TableContainer>

            {/* Kept as an icon rather than dropped: an em dash with no explanation reads as a
                bug. It only appears when there IS an em dash to explain. */}
            {months.some(m => !m.reconciliation.complete) && (
                <Box sx={{mt: 1, display: 'flex', alignItems: 'center', gap: 0.5}}>
                    <InfoHint label="incomplete months" text="Months showing an em dash are missing a stock count or a purchase report. No variance is computed from an input that does not exist."/>
                    <Typography variant="caption" sx={{color: '#8a807a'}}>
                        Some months are incomplete
                    </Typography>
                </Box>
            )}

            {/* An uncosted line is counted but adds nothing, so the write-off rows above read lower
                than what actually left stock. Same caption pattern as the one above. */}
            {months.some(m => m.flags.includes("WRITE_OFFS_UNCOSTED")) && (
                <Box sx={{mt: 1, display: 'flex', alignItems: 'center', gap: 0.5}}>
                    <InfoHint label="uncosted write-offs" text="Some write-off lines in these months could not be costed. They add nothing to the spoilage, staff meals, comps / marketing and in-kind rows, so those rows are understated. See the Write-offs card."/>
                    <Typography variant="caption" sx={{color: '#8a807a'}}>
                        Some write-offs could not be costed
                    </Typography>
                </Box>
            )}
        </>
    );
}
