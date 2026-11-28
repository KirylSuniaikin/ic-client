import * as React from "react";
import { Box, ButtonBase, Tooltip } from "@mui/material";
import type { SxProps, Theme } from "@mui/material/styles";
import { useTranslation } from "react-i18next";
import { StaffRoles } from "../../../auth/types";
import { KeetaConfirmSheet } from "../components/KeetaConfirmSheet";
import type { KeetaStoreStateTO } from "../types";
import { describeStoreBadge, storePillTone } from "./storeBadge";
import type { StorePillTone } from "./storeBadge";
import { useKeetaStoreAction } from "./useKeetaStoreAction";
import { useKeetaStoreState } from "./useKeetaStoreState";

const PILL_ROLES: ReadonlySet<StaffRoles> = new Set([
    StaffRoles.COOK,
    StaffRoles.SUPERVISOR,
    StaffRoles.MANAGER,
    StaffRoles.SUPER_MANAGER,
    StaffRoles.OWNER,
]);

/** COOK, SUPERVISOR, MANAGER, SUPER_MANAGER, OWNER. Not REVIEWER, not COURIER (absent from the web enum), not null. */
export function canSeeKeetaStorePill(role: StaffRoles | null): boolean {
    return role !== null && PILL_ROLES.has(role);
}

const TONE_PALETTE: Record<StorePillTone, "success" | "primary"> = {
    open: "success",
    stopped: "primary",
};

function pillSx(tone: StorePillTone): SxProps<Theme> {
    const palette = TONE_PALETTE[tone];
    return {
        display: "inline-flex",
        alignItems: "center",
        gap: 0.75,
        flexShrink: 0,
        whiteSpace: "nowrap",
        height: 28,
        px: 1.25,
        borderRadius: "999px",
        bgcolor: `${palette}.main`,
        color: "#fff",
        fontSize: "0.8rem",
        fontWeight: 700,
        lineHeight: 1,
        transition: "background-color 150ms",
        "&:hover": { bgcolor: `${palette}.dark` },
        "&.Mui-focusVisible": {
            outline: "2px solid",
            outlineColor: (theme: Theme) => theme.palette[palette].main,
            outlineOffset: 2,
        },
    };
}

interface KeetaStorePillProps {
    shop: KeetaStoreStateTO;
    showShopName: boolean;
    onChanged: (state: KeetaStoreStateTO | null) => void;
}

function KeetaStorePill({ shop, showShopName, onChanged }: KeetaStorePillProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const { ask, sheet } = useKeetaStoreAction(onChanged);
    const view = describeStoreBadge(shop, showShopName);
    const tone = storePillTone(shop);
    const id = shop.shopId;

    const title = (
        <>
            <Box>{view.label}</Box>
            {view.tooltip !== null && <Box sx={{ mt: 0.5 }}>{view.tooltip}</Box>}
        </>
    );

    return (
        <>
            <Tooltip title={title} arrow placement="bottom">
                <ButtonBase
                    focusRipple
                    onClick={() => ask(shop)}
                    aria-label={t("storePill.ariaLabel", { status: view.label })}
                    aria-haspopup="dialog"
                    data-testid={`keeta-store-pill-${id}`}
                    data-tone={tone}
                    sx={pillSx(tone)}
                >
                    <Box aria-hidden sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: "#fff", flexShrink: 0 }} />
                    {t("storePill.label")}
                </ButtonBase>
            </Tooltip>
            {sheet !== null && <KeetaConfirmSheet {...sheet} testId={`keeta-store-pill-sheet-${id}`} />}
        </>
    );
}

interface KeetaStorePillsProps {
    /** Null renders nothing and reads nothing (a phone, or a role that may not read the shop list). */
    branchId: string | null;
}

/**
 * Whether Keeta is taking orders, as one small pill per Keeta shop of the branch in the admin top bar: green
 * while Keeta takes orders, red otherwise. A tap asks to pause or resume through the same confirm as the Status
 * tab's card. Renders nothing while the branch has no Keeta shop, the integration is off, or the list failed.
 */
export function KeetaStorePills({ branchId }: KeetaStorePillsProps): React.JSX.Element | null {
    const { shops, replaceShop } = useKeetaStoreState(branchId);

    if (shops.length === 0) return null;

    const onChanged = (state: KeetaStoreStateTO | null): void => {
        if (state !== null) replaceShop(state);
    };

    return (
        <Box data-testid="keeta-store-pills" sx={{ display: "flex", alignItems: "center", gap: 0.75, flexShrink: 0 }}>
            {shops.map(shop => (
                <KeetaStorePill key={shop.shopId} shop={shop} showShopName={shops.length > 1} onChanged={onChanged} />
            ))}
        </Box>
    );
}
