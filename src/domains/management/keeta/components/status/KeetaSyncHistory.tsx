import * as React from "react";
import { useState } from "react";
import { Alert, Box, Button, CircularProgress, Collapse, IconButton, Typography } from "@mui/material";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import { useTranslation } from "react-i18next";
import { useKeetaSyncHistory } from "../../hooks/useKeetaSyncHistory";
import type { KeetaShopTO, KeetaSyncErrorTO, KeetaSyncLogTO } from "../../types";
import { formatStamp } from "../../utils/keetaFormat";
import { KeetaCard } from "../KeetaCard";
import { KeetaIssueList } from "../KeetaIssueList";
import type { KeetaIssueLine } from "../KeetaIssueList";
import { KeetaSyncStateChip } from "../KeetaSyncStateChip";
import { KEETA_HAIRLINE, KEETA_TEXT, KEETA_TEXT_MUTED } from "../keetaStyles";

interface KeetaSyncHistoryProps {
    shops: KeetaShopTO[];
}

export function KeetaSyncHistory({ shops }: KeetaSyncHistoryProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const { entries, loading, error, reload } = useKeetaSyncHistory();
    // The status's name for a shop, else "Shop {id}".
    const shopLabel = (shopId: number): string =>
        shops.find(shop => shop.shopId === shopId)?.name ?? t("status.shops.shopId", { id: shopId });
    // Rows name their shop only when more than one shop is in play.
    const showShop = new Set([...shops.map(shop => shop.shopId), ...entries.map(entry => entry.shopId)]).size > 1;

    return (
        <KeetaCard
            title={t("sync.history.title")}
            testId="keeta-sync-history"
            sectionKey="syncHistory"
            actions={
                <IconButton size="small" onClick={() => void reload()} disabled={loading} aria-label={t("sync.history.reload")}>
                    {loading ? <CircularProgress size={18} /> : <RefreshRoundedIcon fontSize="small" />}
                </IconButton>
            }
        >
            {error && <Alert severity="error" data-testid="keeta-history-error">{error}</Alert>}
            {!error && !loading && entries.length === 0 && (
                <Typography variant="body2" data-testid="keeta-history-empty" sx={{ color: KEETA_TEXT_MUTED }}>
                    {t("sync.history.empty")}
                </Typography>
            )}
            <Box sx={{ display: "grid", gap: 1.5 }}>
                {entries.map(entry => (
                    <KeetaSyncHistoryRow key={entry.id} entry={entry} shopLabel={showShop ? shopLabel(entry.shopId) : null} />
                ))}
            </Box>
        </KeetaCard>
    );
}

// Picture errors have the same four fields plus the URL, so they pass as sync errors too.
function errorLines(errors: KeetaSyncErrorTO[], noCode: string): KeetaIssueLine[] {
    return errors.map(error => ({
        code: error.code === null ? noCode : String(error.code),
        where: error.openItemCode ?? error.name,
        message: error.message ?? "",
    }));
}

function KeetaSyncHistoryRow({ entry, shopLabel }: { entry: KeetaSyncLogTO; shopLabel: string | null }): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const [expanded, setExpanded] = useState(false);
    const none = t("common.none");
    const errorCount = entry.errorCount ?? entry.errors.length;
    const pictureErrorCount = entry.pictureErrorCount ?? entry.pictureErrors.length;
    const hasDetails = entry.errors.length > 0 || entry.pictureErrors.length > 0;

    return (
        <Box
            data-testid={`keeta-sync-${entry.id}`}
            sx={{ border: `1px solid ${KEETA_HAIRLINE}`, borderRadius: 3, p: 1.5 }}
        >
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                <KeetaSyncStateChip state={entry.state} testId={`keeta-sync-state-${entry.id}`} />
                {shopLabel !== null && (
                    <Typography variant="body2" data-testid={`keeta-sync-shop-${entry.id}`} sx={{ color: KEETA_TEXT_MUTED }}>
                        {shopLabel}
                    </Typography>
                )}
                <Typography variant="body2" sx={{ color: KEETA_TEXT }}>
                    {entry.requestedBy === null
                        ? t("sync.history.unsolicited")
                        : t("sync.history.requested", { who: entry.requestedBy, at: formatStamp(entry.requestedAt) ?? none })}
                </Typography>
            </Box>
            <Typography variant="body2" sx={{ color: KEETA_TEXT_MUTED, mt: 0.5 }}>
                {t("sync.history.counts", {
                    categories: entry.categoryCount ?? none,
                    products: entry.spuCount ?? none,
                    groups: entry.groupCount ?? none,
                    options: entry.optionCount ?? none,
                })}
            </Typography>
            <Typography variant="body2" sx={{ color: KEETA_TEXT_MUTED }}>
                {entry.resultAt
                    ? t("sync.history.result", { at: formatStamp(entry.resultAt) ?? none, errors: errorCount })
                    : t("sync.history.noResult")}
                {entry.pictureResultAt
                    ? ` · ${t("sync.history.pictureResult", { at: formatStamp(entry.pictureResultAt) ?? none, errors: pictureErrorCount })}`
                    : ""}
            </Typography>
            {hasDetails && (
                <>
                    <Button
                        size="small"
                        onClick={() => setExpanded(open => !open)}
                        sx={{ textTransform: "none", mt: 0.5, px: 0 }}
                        data-testid={`keeta-sync-toggle-${entry.id}`}
                    >
                        {expanded ? t("sync.history.hideErrors") : t("sync.history.showErrors")}
                    </Button>
                    <Collapse in={expanded} unmountOnExit>
                        {entry.errors.length > 0 && (
                            <>
                                <Typography variant="caption" sx={{ fontWeight: 700 }}>
                                    {t("sync.history.productErrors", { total: entry.errors.length })}
                                </Typography>
                                <KeetaIssueList issues={errorLines(entry.errors, none)} testId={`keeta-sync-errors-${entry.id}`} />
                            </>
                        )}
                        {entry.pictureErrors.length > 0 && (
                            <>
                                <Typography variant="caption" sx={{ fontWeight: 700, display: "block", mt: 1 }}>
                                    {t("sync.history.pictureErrors", { total: entry.pictureErrors.length })}
                                </Typography>
                                <KeetaIssueList issues={errorLines(entry.pictureErrors, none)} testId={`keeta-sync-picture-errors-${entry.id}`} />
                            </>
                        )}
                    </Collapse>
                </>
            )}
        </Box>
    );
}
