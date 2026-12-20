import * as React from "react";
import { Alert, Box, Button, CircularProgress } from "@mui/material";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import ErrorSnackbar from "../../../../../shared/components/ErrorSnackbar";
import type { KeetaTokenRefreshNotice, KeetaTokenRefreshState } from "../../hooks/useKeetaTokenRefresh";
import type { KeetaStatusTO } from "../../types";
import { formatStamp } from "../../utils/keetaFormat";
import { KeetaCard, KeetaFact, KeetaFactGrid } from "../KeetaCard";
import { KeetaOutcomeNotice } from "../KeetaOutcomeNotice";
import { KEETA_PILL_BUTTON_SX } from "../keetaStyles";

interface KeetaIntegrationCardProps {
    status: KeetaStatusTO;
    tokenRefresh: KeetaTokenRefreshState;
}

export function KeetaIntegrationCard({ status, tokenRefresh }: KeetaIntegrationCardProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const { token } = status;
    const none = t("common.none");
    const { running, secondsLeft, notice } = tokenRefresh;

    return (
        <KeetaCard
            title={t("status.integration.title")}
            testId="keeta-integration-card"
            actions={
                <Button
                    variant="outlined"
                    size="small"
                    disabled={running || secondsLeft > 0}
                    onClick={() => void tokenRefresh.run()}
                    startIcon={running ? <CircularProgress size={14} /> : undefined}
                    sx={KEETA_PILL_BUTTON_SX}
                    data-testid="keeta-token-refresh"
                >
                    {t("status.integration.refresh.button")}
                </Button>
            }
        >
            <KeetaFactGrid>
                <KeetaFact label={t("status.integration.integration")} testId="keeta-integration-enabled">
                    {status.enabled ? t("status.integration.on") : t("status.integration.off")}
                </KeetaFact>
                <KeetaFact label={t("status.integration.signatureMode")}>
                    {t(`status.integration.modes.${status.signatureMode}`)}
                </KeetaFact>
                <KeetaFact label={t("status.integration.ipCheckMode")}>
                    {t(`status.integration.modes.${status.ipCheckMode}`)}
                </KeetaFact>
                <KeetaFact label={t("status.integration.token")} testId="keeta-token-status">
                    {token.exists && token.status
                        ? t(`status.integration.tokenStatuses.${token.status}`)
                        : t("status.integration.noToken")}
                </KeetaFact>
                <KeetaFact label={t("status.integration.expiresAt")} testId="keeta-token-expiry">
                    {formatStamp(token.expiresAt) ?? none}
                </KeetaFact>
                <KeetaFact label={t("status.integration.lastRefreshAt")}>
                    {formatStamp(token.lastRefreshAt) ?? none}
                </KeetaFact>
            </KeetaFactGrid>
            {token.lastRefreshError && (
                <Alert severity="warning" sx={{ mt: 1.5 }} data-testid="keeta-token-error">
                    {t("status.integration.lastRefreshError", { error: token.lastRefreshError })}
                </Alert>
            )}
            <RefreshNotice notice={notice} secondsLeft={secondsLeft} />
            <ErrorSnackbar
                open={tokenRefresh.refreshedToastOpen}
                message={t("status.integration.refresh.success")}
                severity="success"
                handleClose={tokenRefresh.dismissToast}
            />
        </KeetaCard>
    );
}

function RefreshNotice({ notice, secondsLeft }: { notice: KeetaTokenRefreshNotice | null; secondsLeft: number }): React.JSX.Element | null {
    const { t } = useTranslation("keetaAdmin");
    if (notice === null) return null;
    if (notice.kind === "outcome") {
        return (
            <Box sx={{ mt: 1.5 }}>
                <KeetaOutcomeNotice outcome={notice.outcome} testId="keeta-token-refresh-outcome" />
            </Box>
        );
    }

    const warning = notice.kind === "cooldown" || notice.kind === "lockedByOther";
    return (
        <Alert severity={warning ? "warning" : "error"} sx={{ mt: 1.5, overflowWrap: "anywhere" }} data-testid="keeta-token-refresh-notice">
            {noticeText(notice, secondsLeft, t)}
        </Alert>
    );
}

function noticeText(notice: Exclude<KeetaTokenRefreshNotice, { kind: "outcome" }>, secondsLeft: number, t: TFunction<"keetaAdmin">): string {
    switch (notice.kind) {
        case "cooldown":
            return t("status.integration.refresh.cooldown", { seconds: secondsLeft });
        case "lockedByOther":
            return t("status.integration.refresh.lockedByOther");
        case "failed":
            return notice.error === null
                ? t("status.integration.refresh.failedNoDetail")
                : t("status.integration.refresh.failed", { error: notice.error });
        case "requestFailed":
            return t("status.integration.refresh.requestFailed", { error: notice.error });
        case "unreachable":
            return t("status.integration.refresh.unreachable");
    }
}
