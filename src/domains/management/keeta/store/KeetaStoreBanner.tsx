import * as React from "react";
import { Box } from "@mui/material";
import { KeetaStoreStatusCard } from "./KeetaStoreStatusCard";
import { useKeetaStoreState } from "./useKeetaStoreState";

interface KeetaStoreBannerProps {
    branchId: string;
}

/**
 * The Keeta store status above the orders, for everyone on the order screen: one card per Keeta shop of the
 * branch, kept current by the branch's keeta-store-state topic. It renders nothing while the branch has no
 * Keeta shop, the integration is off, or the list failed. Meant as the first item of the orders grid, across
 * all of its columns.
 */
export function KeetaStoreBanner({ branchId }: KeetaStoreBannerProps): React.JSX.Element | null {
    const { shops, replaceShop } = useKeetaStoreState(branchId);

    if (shops.length === 0) return null;

    return (
        <Box data-testid="keeta-store-banner" sx={{ gridColumn: "1 / -1", display: "grid", gap: 1 }}>
            {shops.map(shop => (
                <KeetaStoreStatusCard
                    key={shop.shopId}
                    shop={shop}
                    showShopName={shops.length > 1}
                    onChanged={state => {
                        if (state !== null) replaceShop(state);
                    }}
                />
            ))}
        </Box>
    );
}
