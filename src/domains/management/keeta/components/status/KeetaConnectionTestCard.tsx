import * as React from "react";
import { Alert, Box, Button, CircularProgress, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import type { KeetaConnectionTestState } from "../../hooks/useKeetaStatus";
import type { KeetaConnectionTestTO } from "../../types";
import { formatStamp } from "../../utils/keetaFormat";
import { KeetaCard } from "../KeetaCard";
import { KeetaOutcomeNotice } from "../KeetaOutcomeNotice";
import { KEETA_PILL_BUTTON_SX } from "../keetaStyles";

interface KeetaConnectionTestCardProps {
    test: KeetaConnectionTestState;
    onRun: () => void;
}

export function KeetaConnectionTestCard({ test, onRun }: KeetaConnectionTestCardProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");

    return (
        <KeetaCard
            title={t("status.connection.title")}
            subtitle={t("status.connection.hint")}
            testId="keeta-connection-card"
            actions={
                <Button
                    variant="outlined"
                    size="small"
                    disabled={test.running}
                    onClick={onRun}
                    startIcon={test.running ? <CircularProgress size={14} /> : undefined}
                    sx={KEETA_PILL_BUTTON_SX}
                    data-testid="keeta-connection-run"
                >
                    {t("status.connection.run")}
                </Button>
            }
        >
            {test.error && <Alert severity="error" data-testid="keeta-connection-error">{test.error}</Alert>}
            {test.result && <ConnectionResult result={test.result} />}
        </KeetaCard>
    );
}

function ConnectionResult({ result }: { result: KeetaConnectionTestTO }): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");

    if (result.failure) {
        return <KeetaOutcomeNotice outcome={result.failure} testId="keeta-connection-refusal" />;
    }

    return (
        <Box data-testid="keeta-connection-result" sx={{ display: "grid", gap: 1 }}>
            <Alert severity={result.ok ? "success" : "error"}>
                {result.ok ? t("status.connection.passed") : t("status.connection.failed")}
                {result.checkedAt ? ` · ${formatStamp(result.checkedAt)}` : ""}
            </Alert>
            {result.resources && (
                <Alert severity={result.resources.ok ? "success" : "error"} data-testid="keeta-connection-resources">
                    {result.resources.ok
                        ? t("status.connection.resourcesOk", {
                            brandId: result.resources.brandId,
                            shopCount: result.resources.shopCount ?? 0,
                        })
                        : t("status.connection.resourcesFailed")}
                    <KeetaAnswer code={result.resources.keetaCode} message={result.resources.keetaMessage} />
                </Alert>
            )}
            {(result.shops ?? []).map(shop => (
                <Alert
                    key={shop.shopId}
                    severity={shop.ok ? "success" : "error"}
                    data-testid={`keeta-connection-shop-${shop.shopId}`}
                >
                    {shop.ok
                        ? t("status.connection.shopOk", {
                            name: shop.name ?? shop.shopId,
                            status: shop.status === null ? t("common.none") : t(`status.keetaStatuses.${shop.status}`, { defaultValue: String(shop.status) }),
                        })
                        : t("status.connection.shopFailed", { name: shop.name ?? shop.shopId })}
                    <KeetaAnswer code={shop.keetaCode} message={shop.keetaMessage} />
                </Alert>
            ))}
        </Box>
    );
}

/** Keeta's own code and message under a check, so a failure is never just "failed". */
function KeetaAnswer({ code, message }: { code: number | null; message: string | null }): React.JSX.Element | null {
    const { t } = useTranslation("keetaAdmin");
    if (!message) return null;
    return (
        <Typography variant="caption" component="div" sx={{ display: "block", opacity: 0.85 }}>
            {code === null ? t("keetaAnswerNoCode", { message }) : t("keetaAnswer", { code, message })}
        </Typography>
    );
}
