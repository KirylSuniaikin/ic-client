import * as React from "react";
import { Box } from "@mui/material";
import { useKeetaCatalog } from "../../hooks/useKeetaCatalog";
import type { KeetaStatusTO } from "../../types";
import { KeetaCategoryList } from "./KeetaCategoryList";
import { KeetaGroupManager } from "./KeetaGroupManager";
import { KeetaProductList } from "./KeetaProductList";
import { KeetaSyncPanel } from "./KeetaSyncPanel";

/** The Menu tab: the catalog editors (categories, products, choice groups), then the sync panel that sends what they changed. */
export function KeetaMenuTab({ status }: { status: KeetaStatusTO }): React.JSX.Element {
    const catalog = useKeetaCatalog();
    return (
        <Box data-testid="keeta-menu-tab" sx={{ display: "grid", gap: 2 }}>
            <KeetaCategoryList catalog={catalog} />
            <KeetaProductList catalog={catalog} />
            <KeetaGroupManager catalog={catalog} />
            <KeetaSyncPanel shops={status.shops} />
        </Box>
    );
}
