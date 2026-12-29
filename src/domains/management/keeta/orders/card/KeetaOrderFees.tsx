import * as React from "react";
import { useEffect, useState } from "react";
import { Box, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { fetchKeetaOrder } from "../../../../../shared/api/keetaOrders";
import { logger } from "../../../../../shared/utils/logger";
import { KeetaApiError } from "../../types";
import type { KeetaOrderFeesTO } from "../types";
import { InfoRow, InfoRows, InfoSectionTitle } from "../../../_shared/components/InfoRows";

/** The rows in the order staff read them: what the customer paid, then what Keeta keeps and pays us. */
const FEE_ROWS: ReadonlyArray<keyof KeetaOrderFeesTO> = [
    "productPrice",
    "discounts",
    "customerPaid",
    "commission",
    "activityFee",
    "payout",
];

type FeesLoad =
    | { kind: "loading" }
    | { kind: "loaded"; fees: KeetaOrderFeesTO }
    | { kind: "none" }
    | { kind: "failed" };

interface KeetaOrderFeesProps {
    /** Our `orders.id`. */
    orderId: number;
    /** "rows" draws the breakdown as a section of the history info window, label left and amount right. */
    layout?: "card" | "rows";
}

/**
 * Keeta's fee breakdown of an order. Only an Open-API Keeta order has one: a scraper Keeta order has no Keeta row,
 * the backend answers 404, and nothing is shown. It loads when it mounts, so mount it only where it is looked at.
 */
export function KeetaOrderFees({ orderId, layout = "card" }: KeetaOrderFeesProps): React.JSX.Element | null {
    const { t } = useTranslation("keetaAdmin");
    const [load, setLoad] = useState<FeesLoad>({ kind: "loading" });

    useEffect(() => {
        let active = true;
        setLoad({ kind: "loading" });
        (async () => {
            try {
                const state = await fetchKeetaOrder(orderId);
                if (active) setLoad(state?.fees ? { kind: "loaded", fees: state.fees } : { kind: "none" });
            } catch (error: unknown) {
                if (!active) return;
                if (error instanceof KeetaApiError && error.status === 404) {
                    setLoad({ kind: "none" });
                    return;
                }
                logger.warn("Keeta fees could not be loaded for order", orderId, error);
                setLoad({ kind: "failed" });
            }
        })();
        return () => {
            active = false;
        };
    }, [orderId]);

    if (load.kind === "loading" || load.kind === "none") return null;

    if (load.kind === "failed") {
        return (
            <Typography variant="body2" color="text.secondary" data-testid="keeta-fees-failed">
                {t("orderFees.failed")}
            </Typography>
        );
    }

    const rows = FEE_ROWS.filter(key => load.fees[key] !== null);
    if (rows.length === 0) return null;

    if (layout === "rows") {
        return (
            <Box data-testid="keeta-fees">
                <InfoSectionTitle>{t("orderFees.title")}</InfoSectionTitle>
                <InfoRows>
                    {rows.map(key => (
                        <InfoRow key={key} label={t(`orderFees.${key}`)} testId={`keeta-fee-${key}`}>
                            BD {load.fees[key]}
                        </InfoRow>
                    ))}
                </InfoRows>
            </Box>
        );
    }

    return (
        <Box data-testid="keeta-fees" sx={{ mt: 1 }}>
            <Typography variant="body2">
                <strong>{t("orderFees.title")}</strong>
            </Typography>
            {rows.map(key => (
                <Typography key={key} variant="body2" data-testid={`keeta-fee-${key}`}>
                    <strong>{t(`orderFees.${key}`)}:</strong> BD {load.fees[key]}
                </Typography>
            ))}
        </Box>
    );
}
