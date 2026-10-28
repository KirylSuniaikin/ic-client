// Assumed: a sheet that is closing keeps the store and the findings it showed until it has faded out (useLastShopId), instead of reading them from the live ids, which are already null.
import * as React from "react";
import { useEffect, useRef } from "react";
import { Alert, Box, Button, CircularProgress, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { ConfirmSheet } from "../../../_shared/components/ConfirmSheet";
import { ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import { useAggregators } from "../../hooks/useAggregators";
import { useKeetaLiveMenu } from "../../hooks/useKeetaLiveMenu";
import { AggregatorReviewSheet } from "./AggregatorReviewSheet";
import { AggregatorStoreRow } from "./AggregatorStoreRow";
import { KeetaLiveMenuSheet } from "./KeetaLiveMenuSheet";

/**
 * The store a sheet is about, kept after the sheet closes: the sheet still names its store and shows its
 * findings while it fades out, instead of emptying at the first frame.
 */
function useLastShopId(shopId: number | null): number | null {
    const last = useRef<number | null>(null);
    if (shopId !== null) last.current = shopId;
    return last.current;
}

/**
 * The owner's Keeta stores: when each was last synced, whether its menu is up to date, and the way to check
 * and send our menu to it. Reads the stores when it mounts, which a tab nobody has opened does not do. The
 * Keeta-off banner is the Keeta tab's, shown above every sub-tab.
 */
export function AggregatorsSection(): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const aggregators = useAggregators();
    const { overview, status, error, working, answers, reviewShopId, confirmShopId, sendError } = aggregators;
    const { ensureLoaded, reload, checkMenu, closeReview, askToSend, cancelSend, confirmSend } = aggregators;
    const reviewedShopId = useLastShopId(reviewShopId);
    const confirmedShopId = useLastShopId(confirmShopId);
    const live = useKeetaLiveMenu();
    const liveShopId = useLastShopId(live.shopId);

    useEffect(() => {
        ensureLoaded();
    }, [ensureLoaded]);

    const shops = overview?.shops ?? [];
    const shopLabel = (shopId: number): string =>
        shops.find(shop => shop.shopId === shopId)?.shopName ?? t("aggregators.shopId", { id: shopId });

    return (
        <Box data-testid="menu-aggregators">
            {status === "error" && error !== null && (
                <Alert
                    severity="error"
                    sx={{ mb: 1.5 }}
                    data-testid="menu-aggregators-error"
                    action={
                        <Button color="inherit" size="small" onClick={() => void reload()} data-testid="menu-aggregators-retry">
                            {t("common.retry")}
                        </Button>
                    }
                >
                    {t("aggregators.loadFailed", { error })}
                </Alert>
            )}
            {overview === null && (status === "idle" || status === "loading") && (
                <CircularProgress size={22} data-testid="menu-aggregators-loading" />
            )}
            {overview !== null && shops.length === 0 && (
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }} data-testid="menu-aggregators-empty">
                    {t("aggregators.empty")}
                </Typography>
            )}

            <Box sx={{ display: "grid", gap: 1 }}>
                {shops.map(shop => (
                    <AggregatorStoreRow
                        key={shop.shopId}
                        shop={shop}
                        label={shopLabel(shop.shopId)}
                        answers={answers[shop.shopId]}
                        working={working}
                        onCheck={() => void checkMenu(shop.shopId)}
                        onSend={() => askToSend(shop.shopId)}
                        onFetch={() => void live.fetchMenu(shop.shopId)}
                        fetching={live.loading && live.shopId === shop.shopId}
                        fetchDisabled={live.loading || overview?.keetaEnabled === false}
                    />
                ))}
            </Box>
            {shops.length > 0 && (
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED, mt: 1.5 }} data-testid="menu-aggregators-caption">
                    {t("aggregators.caption")}
                </Typography>
            )}

            <AggregatorReviewSheet
                open={reviewShopId !== null}
                shopLabel={reviewedShopId === null ? "" : shopLabel(reviewedShopId)}
                report={reviewedShopId === null ? null : answers[reviewedShopId]?.check ?? null}
                onClose={closeReview}
            />
            <KeetaLiveMenuSheet
                open={live.shopId !== null}
                shopLabel={liveShopId === null ? "" : shopLabel(liveShopId)}
                report={live.report}
                loading={live.loading}
                error={live.error}
                onRetry={live.retry}
                onClose={live.close}
            />
            <ConfirmSheet
                open={confirmShopId !== null}
                title={t("aggregators.confirm.title")}
                message={t("aggregators.confirm.message", { shop: confirmedShopId === null ? "" : shopLabel(confirmedShopId) })}
                confirmLabel={t("aggregators.send")}
                cancelLabel={t("common.cancel")}
                busy={working?.work === "send"}
                error={sendError}
                onConfirm={() => void confirmSend()}
                onCancel={cancelSend}
                testId="menu-aggregators-confirm"
            />
        </Box>
    );
}
