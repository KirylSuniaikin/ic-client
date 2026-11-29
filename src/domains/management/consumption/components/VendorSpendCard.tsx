import React, {useCallback, useState} from "react";
import CollapsibleCard from "../../statistics/components/business/CollapsibleCard";
import {VendorSpendTable, vendorSpendTotal} from "./VendorSpendTable";
import {monthYearLabel} from "../spendHistory";
import {VendorSpendTO} from "../types";

type Props = {
    branchIds: string;
};

export function VendorSpendCard({branchIds}: Props): JSX.Element {
    const [data, setData] = useState<VendorSpendTO | null>(null);
    const handleLoaded = useCallback((loaded: VendorSpendTO) => setData(loaded), []);

    return (
        <CollapsibleCard
            title="Spend by vendor"
            summary={data ? `${monthYearLabel(data.month)}: ${vendorSpendTotal(data).toFixed(3)} BD` : undefined}
            info="Purchase invoices dated in the current calendar month, all branches combined, grouped by vendor. The Consumption card can differ: it covers the latest report's month and only the selected branches. Press an amount to see that vendor's last six months."
        >
            <VendorSpendTable branchIds={branchIds} onLoaded={handleLoaded}/>
        </CollapsibleCard>
    );
}
