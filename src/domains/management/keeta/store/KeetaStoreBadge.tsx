import * as React from "react";
import { useState } from "react";
import { Box, Chip, Tooltip } from "@mui/material";
import type { ChipProps } from "@mui/material";
import { pauseKeetaShop, resumeKeetaShop } from "../../../../shared/api/keetaStore";
import { isManagerRole } from "../../../auth/types";
import type { StaffRoles } from "../../../auth/types";
import { KeetaConfirmSheet } from "../components/menu/KeetaConfirmSheet";
import type { KeetaStoreStateTO } from "../types";
import { describeError } from "../utils/keetaFormat";
import { REQUEST_FAILED_TEXT, describeStoreActionResult, describeStoreBadge, storeConfirmCopy } from "./storeBadge";
import type { KeetaStoreAction, StoreBadgeColour } from "./storeBadge";
import { useKeetaStoreState } from "./useKeetaStoreState";

// The theme's primary is BRAND_RED (shared/utils/theme) and its success is the app's green, so the chip takes
// them from the theme, and MUI draws the hover and focus states of a clickable chip from the same palette.
const CHIP_COLOUR: Record<StoreBadgeColour, ChipProps["color"]> = {
    brand: "primary",
    success: "success",
    muted: "default",
};

// The top bar is shared with the workload dial and the menu button, which must stay reachable on a phone.
const CHIP_MAX_WIDTH = { xs: 160, sm: 360 };

/** The question being asked. It outlives `open`, so the sheet keeps its words while it fades out. */
interface SheetState {
    open: boolean;
    action: KeetaStoreAction;
    shop: KeetaStoreStateTO;
}

interface KeetaShopChipProps {
    shop: KeetaStoreStateTO;
    showShopName: boolean;
    onStateChange: (state: KeetaStoreStateTO) => void;
}

function KeetaShopChip({ shop, showShopName, onStateChange }: KeetaShopChipProps): React.JSX.Element {
    const [sheet, setSheet] = useState<SheetState | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const view = describeStoreBadge(shop, showShopName);

    const ask = (): void => {
        setError(null);
        setSheet({ open: true, action: view.action, shop });
    };

    const close = (): void => setSheet(asked => (asked === null ? asked : { ...asked, open: false }));

    const confirm = async (): Promise<void> => {
        if (sheet === null || busy) return;
        setBusy(true);
        setError(null);
        try {
            const send = sheet.action === "pause" ? pauseKeetaShop : resumeKeetaShop;
            const result = await send(sheet.shop.shopId);
            const refusal = describeStoreActionResult(result);
            if (refusal !== null) {
                setError(refusal);
                return;
            }
            // A success with no state still comes right: the push the change causes lists the shops again.
            if (result.state !== undefined) onStateChange(result.state);
            close();
        } catch (failure) {
            setError(describeError(failure, REQUEST_FAILED_TEXT));
        } finally {
            setBusy(false);
        }
    };

    const chip = (
        <Chip
            label={view.label}
            color={CHIP_COLOUR[view.colour]}
            variant={view.outlined ? "outlined" : "filled"}
            onClick={ask}
            sx={{
                maxWidth: CHIP_MAX_WIDTH,
                fontWeight: 600,
                ...(view.colour === "muted" ? { color: "text.secondary" } : {}),
            }}
            data-testid={`keeta-store-chip-${shop.shopId}`}
        />
    );
    const copy = sheet === null ? null : storeConfirmCopy(sheet.action, sheet.shop);

    return (
        <>
            {/* describeChild keeps the chip's own words as its name; the tooltip is its description. */}
            {view.tooltip === null ? chip : <Tooltip title={view.tooltip} describeChild arrow>{chip}</Tooltip>}
            {sheet !== null && copy !== null && (
                <KeetaConfirmSheet
                    open={sheet.open}
                    title={copy.title}
                    message={copy.message}
                    confirmLabel={copy.confirmLabel}
                    busy={busy}
                    error={error}
                    onConfirm={() => void confirm()}
                    onCancel={close}
                    testId={`keeta-store-sheet-${shop.shopId}`}
                />
            )}
        </>
    );
}

interface KeetaStoreBadgeProps {
    branchId: string;
    role: StaffRoles | null;
}

/**
 * The Keeta store badge of the admin top bar: one chip per Keeta shop of the selected branch, saying whether
 * Keeta is taking orders and who paused it, and a tap on it pauses or resumes the shop behind a confirm.
 *
 * Only for a manager, and only while the branch has a Keeta shop and the integration is on: for anyone else,
 * and whenever the shop list is empty or failed, it renders nothing and (for a non-manager) asks for nothing.
 */
export function KeetaStoreBadge({ branchId, role }: KeetaStoreBadgeProps): React.JSX.Element | null {
    const isManager = isManagerRole(role);
    const { shops, replaceShop } = useKeetaStoreState(isManager ? branchId : null);

    if (!isManager || shops.length === 0) return null;

    return (
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, minWidth: 0 }} data-testid="keeta-store-badge">
            {shops.map(shop => (
                <KeetaShopChip key={shop.shopId} shop={shop} showShopName={shops.length > 1} onStateChange={replaceShop} />
            ))}
        </Box>
    );
}
