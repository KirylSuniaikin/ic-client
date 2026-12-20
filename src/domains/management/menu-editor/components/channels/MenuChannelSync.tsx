import * as React from "react";
import { useCallback, useEffect, useState } from "react";
import { Alert, Box, Button, Chip, CircularProgress, Typography } from "@mui/material";
import SyncRoundedIcon from "@mui/icons-material/SyncRounded";
import { useTranslation } from "react-i18next";
import { ConfirmSheet } from "../../../_shared/components/ConfirmSheet";
import { ADMIN_HAIRLINE, ADMIN_PRIMARY_BUTTON_SX, ADMIN_TEXT, ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import { useAggregators } from "../../hooks/useAggregators";
import type { UseAggregatorsResult } from "../../hooks/useAggregators";
import { CHANNEL_CHIP_COLORS, keetaSyncState } from "../../utils/channels";
import type { ChannelKey, ChannelSyncState } from "../../utils/channels";
import { AggregatorShopResult } from "../aggregators/AggregatorStoreRow";

export interface UseMenuChannelSyncResult {
    aggregators: UseAggregatorsResult;
    /** The confirm sheet is open. */
    confirming: boolean;
    ask: () => void;
    cancel: () => void;
    confirm: () => Promise<void>;
}

/**
 * The Menu screen's Sync to channels: reads the channels' stores when the screen opens, and runs every store's
 * check-then-push on Confirm. The confirm stays open until every store has answered, or shows why one could not.
 */
export function useMenuChannelSync(): UseMenuChannelSyncResult {
    const aggregators = useAggregators();
    const { ensureLoaded, sendAll, working } = aggregators;
    const [confirming, setConfirming] = useState(false);

    useEffect(() => {
        ensureLoaded();
    }, [ensureLoaded]);

    const ask = useCallback((): void => setConfirming(true), []);
    const cancel = useCallback((): void => {
        // A push cannot be recalled: the confirm stays until the stores have answered.
        if (working !== null) return;
        setConfirming(false);
    }, [working]);
    const confirm = useCallback(async (): Promise<void> => {
        const answered = await sendAll();
        if (answered) setConfirming(false);
    }, [sendAll]);

    return { aggregators, confirming, ask, cancel, confirm };
}

interface ChannelRow {
    key: ChannelKey;
    name: string;
    state: ChannelSyncState;
    stores: number;
}

/** One entry per delivery channel. Only Keeta exists; a second channel adds an entry here and its own state. */
function useChannelRows(aggregators: UseAggregatorsResult): ChannelRow[] {
    const { t } = useTranslation("menuAdmin");
    return [
        {
            key: "keeta",
            name: t("channels.keeta"),
            state: keetaSyncState(aggregators.overview, aggregators.status),
            stores: aggregators.overview?.shops.length ?? 0,
        },
    ];
}

/** The Menu screen's top-bar button: checks and pushes our menu to every channel's stores. */
export function MenuSyncButton({ sync }: { sync: UseMenuChannelSyncResult }): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const { overview, working } = sync.aggregators;
    const nothingToSync = overview === null || overview.shops.length === 0;
    return (
        <Button
            variant="contained"
            disableElevation
            size="small"
            onClick={sync.ask}
            disabled={nothingToSync || working !== null}
            startIcon={working !== null ? <CircularProgress size={14} color="inherit" /> : <SyncRoundedIcon />}
            sx={{ ...ADMIN_PRIMARY_BUTTON_SX, whiteSpace: "nowrap" }}
            data-testid="menu-sync-channels"
        >
            {working !== null ? t("channels.syncing") : t("channels.sync")}
        </Button>
    );
}

/**
 * Under the Menu screen's top bar: one chip per channel ("Keeta: Up to date" / "Changes to send"), the stores'
 * answers to the newest sync, and the confirm sheet of the Sync button.
 */
export function MenuChannelStrip({ sync }: { sync: UseMenuChannelSyncResult }): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const { aggregators } = sync;
    const { overview, error, status, working, answers, sendError } = aggregators;
    const channels = useChannelRows(aggregators);
    const shops = overview?.shops ?? [];
    const answered = shops.filter(shop => answers[shop.shopId] !== undefined);
    const shopLabel = (shopId: number): string =>
        shops.find(shop => shop.shopId === shopId)?.shopName ?? t("aggregators.shopId", { id: shopId });
    const channelList = channels
        .filter(channel => channel.stores > 0)
        .map(channel =>
            channel.stores === 1
                ? t("channels.channelStore", { channel: channel.name })
                : t("channels.channelStores", { channel: channel.name, total: channel.stores })
        )
        .join(", ");
    const confirmLabel =
        working?.work === "check" ? t("aggregators.checking") : working?.work === "send" ? t("aggregators.sending") : t("channels.sync");

    return (
        <Box data-testid="menu-channel-strip" sx={{ mb: 2 }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }}>
                    {t("channels.label")}
                </Typography>
                {channels.map(channel => (
                    <Chip
                        key={channel.key}
                        size="small"
                        color={CHANNEL_CHIP_COLORS[channel.state]}
                        variant={channel.state === "upToDate" || channel.state === "changes" || channel.state === "neverSynced" ? "filled" : "outlined"}
                        label={t(`channels.state.${channel.state}`, { channel: channel.name })}
                        data-testid={`menu-channel-chip-${channel.key}`}
                        data-state={channel.state}
                    />
                ))}
            </Box>
            {status === "error" && error !== null && (
                <Alert
                    severity="error"
                    sx={{ mt: 1.5 }}
                    data-testid="menu-channel-error"
                    action={
                        <Button color="inherit" size="small" onClick={() => void aggregators.reload()} data-testid="menu-channel-retry">
                            {t("common.retry")}
                        </Button>
                    }
                >
                    {t("channels.loadFailed", { error })}
                </Alert>
            )}
            {answered.length > 0 && (
                <Box
                    data-testid="menu-sync-results"
                    sx={{ mt: 1.5, bgcolor: "#fff", border: `1px solid ${ADMIN_HAIRLINE}`, borderRadius: 3, p: 1.5, display: "grid", gap: 1.5 }}
                >
                    <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT }}>{t("channels.results")}</Typography>
                    {answered.map(shop => (
                        <Box key={shop.shopId} data-testid={`menu-sync-result-${shop.shopId}`}>
                            <Typography variant="body2" sx={{ fontWeight: 700, color: ADMIN_TEXT, wordBreak: "break-word" }}>
                                {t("channels.keeta")} · {shopLabel(shop.shopId)}
                            </Typography>
                            <AggregatorShopResult shopId={shop.shopId} answers={answers[shop.shopId]} />
                        </Box>
                    ))}
                </Box>
            )}
            <ConfirmSheet
                open={sync.confirming}
                title={t("channels.confirm.title")}
                message={t("channels.confirm.message", { channels: channelList })}
                confirmLabel={confirmLabel}
                cancelLabel={t("common.cancel")}
                busy={working !== null}
                error={sendError}
                onConfirm={() => void sync.confirm()}
                onCancel={sync.cancel}
                testId="menu-sync-confirm"
            />
        </Box>
    );
}
