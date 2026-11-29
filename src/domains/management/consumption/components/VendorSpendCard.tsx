import React, {useCallback, useState} from "react";
import CollapsibleCard from "../../statistics/components/business/CollapsibleCard";
import {VendorSpendTable, vendorSpendTotal} from "./VendorSpendTable";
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
            summary={data ? `${vendorSpendTotal(data).toFixed(3)} BD this month` : undefined}
            info="This month's purchase invoices across all branches, grouped by vendor. Press an amount to see that vendor's last six months."
            defaultExpanded
        >
            <VendorSpendTable branchIds={branchIds} onLoaded={handleLoaded}/>
        </CollapsibleCard>
    );
}
