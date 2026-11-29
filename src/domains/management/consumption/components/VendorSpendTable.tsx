import React, {useEffect, useState} from "react";
import {ButtonBase, Table, TableBody, TableCell, TableHead, TableRow, Typography} from "@mui/material";
import {fetchVendorSpend} from "../../../../shared/api/management";
import {VendorSpendTO} from "../types";
import {SpendHistoryDialog} from "./SpendHistoryDialog";
import {monthYearLabel} from "../spendHistory";

type Props = {
    // Comma-joined branch ids; the caller passes every branch so the figures are business-wide.
    branchIds: string;
    onLoaded?: (data: VendorSpendTO) => void;
};

export function vendorSpendTotal(data: VendorSpendTO): number {
    return data.vendors.reduce((sum, v) => sum + v.spent, 0);
}

/** This month's purchase spend per vendor; pressing an amount opens that vendor's monthly history. */
export function VendorSpendTable({branchIds, onLoaded}: Props): JSX.Element {
    const [data, setData] = useState<VendorSpendTO | null>(null);
    const [err, setErr] = useState<string | null>(null);
    const [historyVendor, setHistoryVendor] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        setErr(null);
        fetchVendorSpend(branchIds)
            .then((r) => {
                if (cancelled) return;
                setData(r);
                onLoaded?.(r);
            })
            .catch((e: unknown) => {
                if (!cancelled) setErr(e instanceof Error ? e.message : "Failed to load");
            });
        return () => {
            cancelled = true;
        };
    }, [branchIds, onLoaded]);

    if (err) return <Typography color="error">{err}</Typography>;
    if (data === null) return <Typography color="text.secondary">Loading…</Typography>;
    if (data.vendors.length === 0) {
        return <Typography color="text.secondary">No purchases recorded in {monthYearLabel(data.month)}.</Typography>;
    }

    return (
        <>
            <Table size="small" data-testid="vendor-spend-table">
                <TableHead>
                    <TableRow>
                        <TableCell sx={{fontWeight: 600}}>Vendor</TableCell>
                        <TableCell sx={{fontWeight: 600}} align="right">Spent in {monthYearLabel(data.month)} (BD)</TableCell>
                    </TableRow>
                </TableHead>
                <TableBody>
                    {data.vendors.map((v) => (
                        <TableRow key={v.vendorName ?? "__none"}>
                            <TableCell>{v.vendorName ?? "No vendor"}</TableCell>
                            <TableCell align="right" sx={{fontVariantNumeric: "tabular-nums"}}>
                                {/* History is filtered by vendor name, and "" means every vendor there,
                                    so a vendor-less row has no history of its own to open. */}
                                {v.vendorName === null ? v.spent.toFixed(3) : (
                                    <ButtonBase
                                        onClick={() => setHistoryVendor(v.vendorName)}
                                        aria-label={`Show monthly spend of ${v.vendorName}`}
                                        sx={{fontWeight: 700, fontSize: "inherit", textDecoration: "underline dotted", textUnderlineOffset: 4}}
                                    >
                                        {v.spent.toFixed(3)}
                                    </ButtonBase>
                                )}
                            </TableCell>
                        </TableRow>
                    ))}
                    <TableRow>
                        <TableCell sx={{fontWeight: 700}}>Total</TableCell>
                        <TableCell align="right" sx={{fontWeight: 700, fontVariantNumeric: "tabular-nums"}}>
                            {vendorSpendTotal(data).toFixed(3)}
                        </TableCell>
                    </TableRow>
                </TableBody>
            </Table>
            <SpendHistoryDialog
                open={historyVendor !== null}
                onClose={() => setHistoryVendor(null)}
                branchId={branchIds}
                vendor={historyVendor ?? ""}
                product=""
            />
        </>
    );
}
