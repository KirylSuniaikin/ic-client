import * as React from "react";
import { Box, Button, Typography } from "@mui/material";
import { KeetaCard } from "../components/KeetaCard";
import { KeetaConfirmSheet } from "../components/KeetaConfirmSheet";
import { KEETA_PILL_BUTTON_SX, KEETA_PRIMARY_BUTTON_SX, KEETA_TEXT, KEETA_TEXT_MUTED } from "../components/keetaStyles";
import type { KeetaStoreStateTO } from "../types";
import { describeStoreBadge, storeConfirmCopy } from "./storeBadge";
import type { StoreBadgeColour } from "./storeBadge";
import { useKeetaStoreAction } from "./useKeetaStoreAction";

// The dot beside the status line: the theme's brand red, its green, or a quiet grey.
const DOT_COLOUR: Record<StoreBadgeColour, string> = {
    brand: "primary.main",
    success: "success.main",
    muted: "text.disabled",
};

interface KeetaStoreStatusCardProps {
    shop: KeetaStoreStateTO;
    /** True when there is more than one shop, so each card says which it is. */
    showShopName: boolean;
    /**
     * Called after Keeta took a pause or a resume, with the state Keeta's answer carried (null when it carried
     * none), so the caller shows it or reads the status again.
     */
    onChanged: (state: KeetaStoreStateTO | null) => void;
}

/**
 * Whether Keeta is sending a shop orders right now, and the one button that pauses or resumes it, behind a
 * confirm, in Aggregators → Keeta → Status for the owner. The top bar's pill (KeetaStorePills) asks the same
 * question through the same hook (useKeetaStoreAction). The rules (what the shop's state says and which action
 * it offers) are in storeBadge.ts.
 */
export function KeetaStoreStatusCard({ shop, showShopName, onChanged }: KeetaStoreStatusCardProps): React.JSX.Element {
    const { ask, sheet } = useKeetaStoreAction(onChanged);
    const view = describeStoreBadge(shop, showShopName);
    const offer = storeConfirmCopy(view.action, shop);
    const id = shop.shopId;

    return (
        <KeetaCard
            title="Keeta orders"
            testId={`keeta-store-control-${id}`}
            actions={
                <Button
                    variant={view.action === "resume" ? "contained" : "outlined"}
                    disableElevation
                    size="small"
                    onClick={() => ask(shop)}
                    sx={view.action === "resume" ? KEETA_PRIMARY_BUTTON_SX : KEETA_PILL_BUTTON_SX}
                    data-testid={`keeta-store-action-${id}`}
                >
                    {offer.confirmLabel}
                </Button>
            }
        >
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                <Box
                    aria-hidden
                    sx={{ width: 10, height: 10, borderRadius: "50%", flexShrink: 0, bgcolor: DOT_COLOUR[view.colour] }}
                />
                <Typography sx={{ fontWeight: 700, color: KEETA_TEXT }} data-testid={`keeta-store-status-${id}`}>
                    {view.label}
                </Typography>
            </Box>
            {view.tooltip !== null && (
                <Typography variant="body2" sx={{ mt: 0.5, color: KEETA_TEXT_MUTED }} data-testid={`keeta-store-note-${id}`}>
                    {view.tooltip}
                </Typography>
            )}
            {sheet !== null && <KeetaConfirmSheet {...sheet} testId={`keeta-store-sheet-${id}`} />}
        </KeetaCard>
    );
}
