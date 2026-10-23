import * as React from "react";
import { Alert } from "@mui/material";
import { useTranslation } from "react-i18next";
import type { KeetaStatusTO } from "../../types";
import { formatStamp } from "../../utils/keetaFormat";
import { KeetaCard, KeetaFact, KeetaFactGrid } from "../KeetaCard";

export function KeetaIntegrationCard({ status }: { status: KeetaStatusTO }): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const { token } = status;
    const none = t("common.none");

    return (
        <KeetaCard title={t("status.integration.title")} testId="keeta-integration-card">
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
        </KeetaCard>
    );
}
