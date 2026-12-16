import React from "react";
import {
    Alert, Divider, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tooltip, Typography
} from "@mui/material";
import type {WriteOffMonth, WriteOffReasonTotal, WriteOffReport} from "../../types";
import type {WriteOffReasonGroup} from "../../../writeoffs/types";
import {formatWriteOffQuantity} from "../../../writeoffs/writeOffQuantity";
import {formatBd, shortMonthLabel, WRITE_OFF_GROUP_LABELS, WRITE_OFF_GROUPS} from "./businessFormat";

type Props = { report: WriteOffReport };

// Read straight off the payload: the client sums nothing, so a group figure here cannot disagree
// with the P&L line the server fed it into.
const GROUP_AMOUNT: Record<WriteOffReasonGroup, (m: WriteOffMonth) => number> = {
    WASTE: m => m.waste,
    STAFF_MEALS: m => m.staffMeals,
    COMPS_MARKETING: m => m.compsMarketing,
    OWNER_WITHDRAWAL_IN_KIND: m => m.ownerWithdrawalsInKind,
};

const plural = (n: number): string => n === 1 ? "" : "s";

/**
 * Follows a figure that leaves uncosted lines out. The figure itself stays: it is a real, understated
 * number, not a missing one, so replacing it with an em dash would hide what WAS costed.
 */
function UncostedMarker({testId, count}: { testId: string; count: number }): React.JSX.Element {
    return (
        <Tooltip title={`${count} line${plural(count)} could not be costed and ${count === 1 ? "is" : "are"} not in this figure`}>
            <span data-testid={testId} style={{marginLeft: 4, cursor: 'help'}}>⚠</span>
        </Tooltip>
    );
}

function SectionHeading({children}: { children: React.ReactNode }): React.JSX.Element {
    return (
        <Typography variant="subtitle2" fontWeight="bold" sx={{mb: 1}}>
            {children}
        </Typography>
    );
}

function Caption({children}: { children: React.ReactNode }): React.JSX.Element {
    return (
        <Typography variant="caption" sx={{display: 'block', color: '#8a807a'}}>
            {children}
        </Typography>
    );
}

// Never wrap: a row that wraps stops being comparable across months (see MonthlyExpensesPivotCard).
const tableContainerSx: React.CSSProperties = {overflowX: 'auto', WebkitOverflowScrolling: 'touch'};
const cellSx: React.CSSProperties = {whiteSpace: 'nowrap'};
const headSx: React.CSSProperties = {fontWeight: 'bold', whiteSpace: 'nowrap'};

function MonthlyTable({months}: { months: WriteOffMonth[] }): React.JSX.Element {
    // The server always sends all ten reasons in enum order, so the first month fixes the row order.
    const reasons = months[0]?.byReason ?? [];

    const reasonCell = (month: WriteOffMonth, reason: WriteOffReasonTotal): React.JSX.Element => {
        // Absent only in a malformed payload: formatBd(undefined) prints an em dash instead of crashing.
        const entry = month.byReason.find(r => r.reason === reason.reason);
        return (
            <TableCell key={month.period} align="right" sx={cellSx}>
                {formatBd(entry?.total)}
                {entry !== undefined && entry.uncostedLines > 0 && (
                    <UncostedMarker testId={`writeoff-uncosted-${month.period}-${reason.reason}`}
                                    count={entry.uncostedLines}/>
                )}
            </TableCell>
        );
    };

    return (
        <TableContainer sx={tableContainerSx}>
            <Table size="small">
                <TableHead>
                    <TableRow>
                        <TableCell sx={headSx}>Reason</TableCell>
                        {months.map(m => (
                            <TableCell key={m.period} align="right" sx={headSx}>
                                {shortMonthLabel(m.period)}
                            </TableCell>
                        ))}
                    </TableRow>
                </TableHead>
                <TableBody>
                    {WRITE_OFF_GROUPS.map(group => (
                        <React.Fragment key={group}>
                            <TableRow>
                                <TableCell sx={{...headSx, backgroundColor: '#f1eae4', color: '#3b352c'}}>
                                    {WRITE_OFF_GROUP_LABELS[group]}
                                </TableCell>
                                {months.map(m => (
                                    <TableCell key={m.period} align="right"
                                               sx={{...headSx, backgroundColor: '#f1eae4', color: '#3b352c'}}>
                                        {formatBd(GROUP_AMOUNT[group](m))}
                                    </TableCell>
                                ))}
                            </TableRow>
                            {reasons.filter(r => r.group === group).map(reason => (
                                <TableRow key={reason.reason} hover>
                                    <TableCell sx={{...cellSx, pl: 4}}>{reason.label}</TableCell>
                                    {months.map(m => reasonCell(m, reason))}
                                </TableRow>
                            ))}
                        </React.Fragment>
                    ))}
                    <TableRow>
                        <TableCell sx={headSx}>Total</TableCell>
                        {months.map(m => (
                            <TableCell key={m.period} align="right" sx={headSx}>
                                {formatBd(m.total)}
                                {m.uncostedLines > 0 && (
                                    <UncostedMarker testId={`writeoff-uncosted-${m.period}-TOTAL`} count={m.uncostedLines}/>
                                )}
                            </TableCell>
                        ))}
                    </TableRow>
                </TableBody>
            </Table>
        </TableContainer>
    );
}

function TopItemsTable({report}: Props): React.JSX.Element {
    if (report.topItems.length === 0) {
        return <Typography variant="body2" sx={{color: '#8a807a'}}>No costed spoilage entries in this range.</Typography>;
    }
    return (
        <TableContainer sx={tableContainerSx}>
            <Table size="small">
                <TableHead>
                    <TableRow>
                        <TableCell sx={headSx}>Item</TableCell>
                        <TableCell align="right" sx={headSx}>Quantity</TableCell>
                        <TableCell align="right" sx={headSx}>Lines</TableCell>
                        <TableCell align="right" sx={headSx}>Cost (BHD)</TableCell>
                    </TableRow>
                </TableHead>
                <TableBody>
                    {report.topItems.map(item => (
                        <TableRow key={`${item.itemType}-${item.itemId ?? item.itemName}-${item.unit ?? "none"}`} hover>
                            <TableCell sx={cellSx}>
                                {item.itemName}
                                {item.uncostedLines > 0 && <Caption>+{item.uncostedLines} uncosted</Caption>}
                            </TableCell>
                            <TableCell align="right" sx={cellSx}>{formatWriteOffQuantity(item.quantity, item.unit)}</TableCell>
                            <TableCell align="right" sx={cellSx}>{item.lines}</TableCell>
                            <TableCell align="right" sx={cellSx}>{formatBd(item.totalCost)}</TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </TableContainer>
    );
}

function ByStaffTable({report}: Props): React.JSX.Element {
    if (report.byStaff.length === 0) {
        return <Typography variant="body2" sx={{color: '#8a807a'}}>No spoilage entries in this range.</Typography>;
    }
    return (
        <TableContainer sx={tableContainerSx}>
            <Table size="small">
                <TableHead>
                    <TableRow>
                        <TableCell sx={headSx}>Name</TableCell>
                        <TableCell align="right" sx={headSx}>Lines</TableCell>
                        <TableCell align="right" sx={headSx}>Cost (BHD)</TableCell>
                    </TableRow>
                </TableHead>
                <TableBody>
                    {report.byStaff.map(staff => (
                        <TableRow key={staff.staffId !== null ? `staff-${staff.staffId}` : `name-${staff.name}`} hover>
                            <TableCell sx={cellSx}>
                                {staff.name}
                                {/* A name typed on the paper sheet; it may match a staff member's
                                    name and still be a separate row. */}
                                {staff.staffId === null && <Caption>not linked to a staff account</Caption>}
                                {staff.uncostedLines > 0 && <Caption>+{staff.uncostedLines} uncosted</Caption>}
                            </TableCell>
                            <TableCell align="right" sx={cellSx}>{staff.lines}</TableCell>
                            <TableCell align="right" sx={cellSx}>{formatBd(staff.totalCost)}</TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </TableContainer>
    );
}

/**
 * What left stock without being sold, valued at cost: by reason months across, then the range's
 * top items and who recorded them.
 *
 * <p>The card renders only what the server sent. Every group figure also feeds a P&L line, and a
 * client-side sum that rounded differently would make the two cards disagree.
 */
export default function WriteOffsCard({report}: Props): React.JSX.Element {
    if (report.months.every(m => m.lines === 0)) {
        return (
            <Typography variant="body2" sx={{color: '#8a807a'}}>
                No spoilage entries recorded in this range.
            </Typography>
        );
    }

    return (
        <>
            {report.uncostedLines > 0 && (
                <Alert severity="warning" sx={{mb: 2, borderRadius: 2}}>
                    {report.uncostedLines} spoilage entry line{plural(report.uncostedLines)} in this range could
                    not be costed. They are counted but add nothing to any BHD figure, so these totals — and
                    the P&L lines they feed — are understated.
                </Alert>
            )}

            <SectionHeading>Monthly totals</SectionHeading>
            <MonthlyTable months={report.months}/>

            <Divider sx={{my: 2}}/>
            <SectionHeading>Top items by cost — whole range</SectionHeading>
            <TopItemsTable report={report}/>

            <Divider sx={{my: 2}}/>
            <SectionHeading>By staff member — whole range</SectionHeading>
            <ByStaffTable report={report}/>
        </>
    );
}
