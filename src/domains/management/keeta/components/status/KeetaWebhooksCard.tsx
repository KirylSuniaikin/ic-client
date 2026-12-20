import * as React from "react";
import { Box, Chip, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import type { KeetaEventReceiptTO, KeetaInboxStatus } from "../../types";
import { formatStamp, webhookEventLabelKey } from "../../utils/keetaFormat";
import { KeetaCard } from "../KeetaCard";
import { KEETA_HAIRLINE, KEETA_TEXT, KEETA_TEXT_MUTED } from "../keetaStyles";

const INBOX_STATUSES: KeetaInboxStatus[] = ["RECEIVED", "PROCESSED", "IGNORED", "FAILED"];

interface KeetaWebhooksCardProps {
    lastReceivedByEvent: KeetaEventReceiptTO[];
    inboxCounts: Record<KeetaInboxStatus, number>;
}

export function KeetaWebhooksCard({ lastReceivedByEvent, inboxCounts }: KeetaWebhooksCardProps): React.JSX.Element {
    const { t } = useTranslation("keetaAdmin");
    const events = [...lastReceivedByEvent].sort((a, b) => a.eventId - b.eventId);

    return (
        <KeetaCard title={t("status.webhooks.title")} testId="keeta-webhooks-card">
            <Typography variant="caption" sx={{ color: KEETA_TEXT_MUTED, display: "block", mb: 0.5 }}>
                {t("status.webhooks.lastReceived")}
            </Typography>
            {events.length === 0 ? (
                <Typography variant="body2" data-testid="keeta-webhooks-empty" sx={{ color: KEETA_TEXT_MUTED, mb: 1.5 }}>
                    {t("status.webhooks.none")}
                </Typography>
            ) : (
                <Box component="ul" sx={{ m: 0, mb: 1.5, p: 0, listStyle: "none" }}>
                    {events.map(event => (
                        <Box
                            component="li"
                            key={event.eventId}
                            data-testid={`keeta-webhook-${event.eventId}`}
                            sx={{
                                display: "flex",
                                justifyContent: "space-between",
                                gap: 1,
                                py: 0.75,
                                borderBottom: `1px solid ${KEETA_HAIRLINE}`,
                            }}
                        >
                            <Typography variant="body2" sx={{ color: KEETA_TEXT }}>
                                {t(webhookEventLabelKey(event.eventId), { id: event.eventId })}
                            </Typography>
                            <Typography variant="body2" sx={{ color: KEETA_TEXT_MUTED }}>
                                {formatStamp(event.receivedAt) ?? t("common.none")}
                            </Typography>
                        </Box>
                    ))}
                </Box>
            )}
            <Typography variant="caption" sx={{ color: KEETA_TEXT_MUTED, display: "block", mb: 0.5 }}>
                {t("status.webhooks.inbox")}
            </Typography>
            <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                {INBOX_STATUSES.map(inboxStatus => {
                    const count = inboxCounts[inboxStatus] ?? 0;
                    return (
                        <Chip
                            key={inboxStatus}
                            size="small"
                            color={inboxStatus === "FAILED" && count > 0 ? "error" : "default"}
                            label={t("status.webhooks.inboxCount", {
                                status: t(`status.webhooks.inboxStatuses.${inboxStatus}`),
                                total: count,
                            })}
                            data-testid={`keeta-inbox-${inboxStatus}`}
                        />
                    );
                })}
            </Box>
        </KeetaCard>
    );
}
