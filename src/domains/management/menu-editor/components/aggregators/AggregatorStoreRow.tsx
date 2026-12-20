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
import { lastSyncStamp, menuIssueLines, photoNoteLines, photoResultLines, sendNoteLines, sendProblemLines } from "../../utils/aggregators";
import { KeetaSendNotes, KeetaSendProblems } from "./KeetaSendResult";

interface AggregatorStoreRowProps {
    shop: AggregatorShopTO;
    /** What the owner calls the store: its name, else "Shop {id}". */
    label: string;
    /** What the owner has done to this store this visit; undefined when nothing yet. */
    answers: AggregatorShopAnswers | undefined;
    /** The one request out for the whole section, or null. */
    working: AggregatorWorking | null;
    onSend: () => void;
    onFetch: () => void;
    /** A live-menu read is out, or Keeta is off. */
    fetchDisabled: boolean;
    /** This store's own live-menu read is out. */
    fetching: boolean;
}

/** One Keeta store: its branch, its last sync, whether it is up to date, Send and Fetch, and what the newest Send got. */
export function AggregatorStoreRow({ shop, label, answers, working, onSend, onFetch, fetchDisabled, fetching }: AggregatorStoreRowProps): React.JSX.Element {
    const { t } = useTranslation("menuAdmin");
    const { shopId, lastSync, upToDate } = shop;
    const busy = working !== null;
    const sending = working !== null && working.shopId === shopId;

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
                        variant="contained"
                        disableElevation
                        size="small"
                        disabled={busy}
                        onClick={onSend}
                        startIcon={sending ? <CircularProgress size={14} color="inherit" /> : undefined}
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

            <AggregatorShopResult shopId={shopId} answers={answers} />
        </Box>
    );
}

interface AggregatorShopResultProps {
    shopId: number;
    /** What the owner has done to this store this visit; undefined when nothing yet. */
    answers: AggregatorShopAnswers | undefined;
}

/**
 * What the newest Send (or Sync to channels) got for one store: the check's problems, Keeta's answer with its
 * notes, or the failure. Nothing when the store has no answer yet. Shared by the store row and the Menu screen's sync.
 */
export function AggregatorShopResult({ shopId, answers }: AggregatorShopResultProps): React.JSX.Element | null {
    const { t } = useTranslation("menuAdmin");
    const blocked = answers?.blocked ?? null;
    const push = answers?.push ?? null;
    const failure = answers?.error ?? null;
    // `?? []`: a backend without per-product photo results omits the member, and the photo warnings are then all there is.
    const photoResults = push?.photoResults ?? [];
    // Each FAILED result carries the same message as its photo warning, so listing both would name a product twice.
    const photoLines =
        push === null || push.outcome !== "SUBMITTED"
            ? []
            : photoResults.length > 0
              ? photoResultLines(photoResults)
              : photoNoteLines(push.photoWarnings);
    const noteLines = push !== null && push.outcome === "SUBMITTED" ? [...photoLines, ...sendNoteLines(push.warnings)] : [];

    if (blocked === null && push === null && failure === null) return null;
    return (
        <Box sx={{ display: "grid", gap: 1, mt: 1.5 }}>
            {blocked !== null &&
                (blocked.outcome === "DRY_RUN" ? (
                    <KeetaSendProblems lines={sendProblemLines(blocked.errors)} testId={`menu-aggregators-problems-${shopId}`} />
                ) : (
                    <KeetaOutcomeNotice
                        outcome={blocked.outcome}
                        issues={menuIssueLines(blocked.errors)}
                        testId={`menu-aggregators-check-result-${shopId}`}
                    />
                ))}
            {push !== null && push.outcome === "INVALID" && (
                <KeetaSendProblems lines={sendProblemLines(push.errors)} testId={`menu-aggregators-problems-${shopId}`} />
            )}
            {push !== null && push.outcome !== "INVALID" && (
                <KeetaOutcomeNotice
                    outcome={push.outcome}
                    detail={push.outcome === "SUBMITTED" && push.taskId !== null ? t("aggregators.submitted", { taskId: push.taskId }) : undefined}
                    issues={menuIssueLines(push.errors)}
                    testId={`menu-aggregators-push-result-${shopId}`}
                />
            )}
            {noteLines.length > 0 && (
                <KeetaSendNotes
                    lines={noteLines}
                    testId={`menu-aggregators-notes-${shopId}`}
                    toggleTestId={`menu-aggregators-notes-toggle-${shopId}`}
                />
            )}
            {failure !== null && (
                <Alert severity="error" data-testid={`menu-aggregators-shop-error-${shopId}`}>
                    {failure}
                </Alert>
            )}
        </Box>
    );
}
