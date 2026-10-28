import * as React from "react";
import { Alert, Box, Button, Chip, CircularProgress, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import {
    ADMIN_HAIRLINE,
    ADMIN_PILL_BUTTON_SX,
    ADMIN_PRIMARY_BUTTON_SX,
    ADMIN_TEXT,
    ADMIN_TEXT_MUTED,
} from "../../../_shared/components/adminStyles";
import { KeetaOutcomeNotice } from "../../../keeta/components/KeetaOutcomeNotice";
import { KeetaSyncStateChip } from "../../../keeta/components/KeetaSyncStateChip";
import type { AggregatorShopAnswers, AggregatorWorking } from "../../hooks/useAggregators";
import type { AggregatorShopTO } from "../../types";
import { isCleanDryRun, lastSyncStamp, menuIssueLines } from "../../utils/aggregators";

interface AggregatorStoreRowProps {
    shop: AggregatorShopTO;
    /** What the owner calls the store: its name, else "Shop {id}". */
    label: string;
    /** What the owner has done to this store this visit; undefined when nothing yet. */
    answers: AggregatorShopAnswers | undefined;
    /** The one request out for the whole section, or null. */
    working: AggregatorWorking | null;
    onCheck: () => void;
    onSend: () => void;
    onFetch: () => void;
    /** A live-menu read is out, or Keeta is off. */
    fetchDisabled: boolean;
    /** This store's own live-menu read is out. */
    fetching: boolean;
}

/** One Keeta store: its branch, its last sync, whether it is up to date, Check, Send and Fetch, and what Keeta last answered. */
export function AggregatorStoreRow({ shop, label, answers, working, onCheck, onSend, onFetch, fetchDisabled, fetching }: AggregatorStoreRowProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const { shopId, lastSync, upToDate } = shop;
    const check = answers?.check ?? null;
    // A DRY_RUN went to the review sheet, so the row words only a check that was refused.
    const refusal = check !== null && check.outcome !== "DRY_RUN" ? check : null;
    const push = answers?.push ?? null;
    const failure = answers?.error ?? null;
    const busy = working !== null;
    const checking = working !== null && working.shopId === shopId && working.work === "check";

    return (
        <Box
            data-testid={`menu-aggregators-shop-${shopId}`}
            sx={{ border: `1px solid ${ADMIN_HAIRLINE}`, borderRadius: 3, p: 1.5 }}
        >
            <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
                <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                    <Typography sx={{ fontWeight: 700, color: ADMIN_TEXT, wordBreak: "break-word" }} data-testid={`menu-aggregators-shop-name-${shopId}`}>
                        {label}
                    </Typography>
                    <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }} data-testid={`menu-aggregators-shop-branch-${shopId}`}>
                        {shop.branchName ?? t("aggregators.noBranch")}
                    </Typography>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, flexWrap: "wrap", mt: 0.5 }}>
                        <Typography variant="body2" sx={{ color: ADMIN_TEXT_MUTED }} data-testid={`menu-aggregators-last-sync-${shopId}`}>
                            {lastSync === null
                                ? t("aggregators.neverSynced")
                                : t("aggregators.lastSync", { at: lastSyncStamp(lastSync) ?? t("common.none") })}
                        </Typography>
                        {lastSync !== null && (
                            <KeetaSyncStateChip state={lastSync.state} testId={`menu-aggregators-last-sync-state-${shopId}`} />
                        )}
                        {upToDate !== null && (
                            <Chip
                                size="small"
                                color={upToDate ? "success" : "warning"}
                                label={upToDate ? t("aggregators.upToDate") : t("aggregators.notUpToDate")}
                                data-testid={`menu-aggregators-up-to-date-${shopId}`}
                            />
                        )}
                    </Box>
                </Box>
                <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                    <Button
                        variant="outlined"
                        size="small"
                        disabled={busy}
                        onClick={onCheck}
                        startIcon={checking ? <CircularProgress size={14} /> : undefined}
                        sx={ADMIN_PILL_BUTTON_SX}
                        data-testid={`menu-aggregators-check-${shopId}`}
                    >
                        {t("aggregators.check")}
                    </Button>
                    <Button
                        variant="contained"
                        disableElevation
                        size="small"
                        disabled={busy || !isCleanDryRun(check)}
                        onClick={onSend}
                        sx={ADMIN_PRIMARY_BUTTON_SX}
                        data-testid={`menu-aggregators-send-${shopId}`}
                    >
                        {t("aggregators.send")}
                    </Button>
                    <Button
                        variant="outlined"
                        size="small"
                        disabled={fetchDisabled}
                        onClick={onFetch}
                        startIcon={fetching ? <CircularProgress size={14} /> : undefined}
                        sx={ADMIN_PILL_BUTTON_SX}
                        data-testid={`menu-aggregators-fetch-${shopId}`}
                    >
                        {t("aggregators.fetch")}
                    </Button>
                </Box>
            </Box>

            {(refusal !== null || push !== null || failure !== null) && (
                <Box sx={{ display: "grid", gap: 1, mt: 1.5 }}>
                    {refusal !== null && (
                        <KeetaOutcomeNotice
                            outcome={refusal.outcome}
                            issues={menuIssueLines(refusal.errors)}
                            testId={`menu-aggregators-check-result-${shopId}`}
                        />
                    )}
                    {push !== null && (
                        <KeetaOutcomeNotice
                            outcome={push.outcome}
                            detail={push.outcome === "SUBMITTED" && push.taskId !== null ? t("aggregators.submitted", { taskId: push.taskId }) : undefined}
                            issues={menuIssueLines(push.errors)}
                            testId={`menu-aggregators-push-result-${shopId}`}
                        />
                    )}
                    {failure !== null && (
                        <Alert severity="error" data-testid={`menu-aggregators-shop-error-${shopId}`}>
                            {failure}
                        </Alert>
                    )}
                </Box>
            )}
        </Box>
    );
}
