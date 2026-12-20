import * as React from "react";
import { Alert, Button, Chip, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { ADMIN_TEXT_MUTED } from "../../../_shared/components/adminStyles";
import type { UseKeetaStatusesResult } from "../../hooks/useKeetaStatuses";
import type { KeetaOptionStatusTO, KeetaProductStatusTO } from "../../types";

type KeetaRowStatus = KeetaProductStatusTO | KeetaOptionStatusTO;

function labelKey(status: KeetaRowStatus): string {
    if (status.keetaStatus === "ON_SALE") return "modifiers.status.onSale";
    if (status.keetaStatus === "NOT_ON_KEETA") return "modifiers.status.notOnKeeta";
    if (status.soldOutReason === "NOT_AVAILABLE_AT_BRANCH") return "modifiers.status.soldOutNotAvailable";
    if (status.soldOutReason === "REQUIRED_GROUP") return "modifiers.status.soldOutRequiredGroup";
    return "modifiers.status.soldOut";
}

/** The effective Keeta status of a row; the switch beside it shows the owner's own setting. */
export function KeetaStatusPill({ status, testId }: { status: KeetaRowStatus; testId: string }): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const color = status.keetaStatus === "ON_SALE" ? "success" : status.keetaStatus === "SOLD_OUT" ? "warning" : "default";
    return (
        <Chip
            size="small"
            color={color}
            variant={status.keetaStatus === "NOT_ON_KEETA" ? "outlined" : "filled"}
            label={t(labelKey(status))}
            data-testid={testId}
            data-keeta-status={status.keetaStatus}
            data-sold-out-reason={status.soldOutReason ?? ""}
            sx={{ maxWidth: "100%", height: "auto", "& .MuiChip-label": { whiteSpace: "normal", py: 0.25 } }}
        />
    );
}

/** Says why a row is sold out when the owner's switch alone cannot change it; nothing otherwise. */
export function KeetaStatusNote({ status, testId }: { status: KeetaRowStatus; testId: string }): React.JSX.Element | null {
    const { t } = useTranslation("keetaAdmin");
    if (status.keetaStatus !== "SOLD_OUT") return null;
    let text: string | null = null;
    if (status.soldOutReason === "NOT_AVAILABLE_AT_BRANCH") {
        const branches = status.unavailableAt.map(branch => branch.branchName ?? branch.branchId).join(", ");
        text = t("modifiers.status.notAvailableNote", { branches });
    } else if (status.soldOutReason === "REQUIRED_GROUP") {
        text = t("modifiers.status.requiredGroupNote");
    }
    if (text === null) return null;
    return (
        <Typography variant="caption" sx={{ display: "block", mt: 0.5, color: ADMIN_TEXT_MUTED, overflowWrap: "anywhere" }} data-testid={testId}>
            {text}
        </Typography>
    );
}

/** Shown above the rows when the statuses could not be read; the rows then show no pill or switch. */
export function KeetaStatusesAlert({ store }: { store: UseKeetaStatusesResult }): React.JSX.Element | null {
    const { t } = useTranslation("keetaAdmin");
    if (store.status !== "error" || store.error === null) return null;
    return (
        <Alert
            severity="error"
            sx={{ mb: 1.5 }}
            data-testid="keeta-statuses-error"
            action={
                <Button color="inherit" size="small" onClick={() => void store.reload()} data-testid="keeta-statuses-retry">
                    {t("common.retry")}
                </Button>
            }
        >
            {t("modifiers.status.loadFailed", { error: store.error })}
        </Alert>
    );
}
