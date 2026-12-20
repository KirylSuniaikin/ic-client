import * as React from "react";
import { Alert, Box, Chip, CircularProgress, MenuItem, TextField, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { branchDisplayName } from "../../../../branch/utils/branchDisplayName";
import { ROUNDED_FIELD_SX, roundedMenuProps } from "../../../_shared/components/roundedSelect";
import type { IBranch } from "../../../inventory/types";
import type { KeetaMappingFailure } from "../../hooks/useKeetaStatus";
import type { KeetaShopTO } from "../../types";
import { formatStamp, linkedBranchName } from "../../utils/keetaFormat";
import { KeetaCard } from "../KeetaCard";
import { KEETA_HAIRLINE, KEETA_TEXT, KEETA_TEXT_MUTED } from "../keetaStyles";

interface KeetaShopsCardProps {
    shops: KeetaShopTO[];
    branches: IBranch[];
    mappingShopId: number | null;
    mappingFailure: KeetaMappingFailure | null;
    onMap: (shopId: number, branchId: string) => void;
}

export function KeetaShopsCard({
    shops,
    branches,
    mappingShopId,
    mappingFailure,
    onMap,
}: KeetaShopsCardProps): React.JSX.Element {
    const { t, i18n } = useTranslation("keetaAdmin");
    const branchName = (branchId: string | null): string =>
        linkedBranchName(branches, branchId, i18n.language) ?? t("status.shops.notMapped");

    return (
        <KeetaCard title={t("status.shops.title")} subtitle={t("status.shops.hint")} testId="keeta-shops-card">
            {shops.length === 0 && (
                <Alert severity="info" data-testid="keeta-shops-empty">{t("status.shops.empty")}</Alert>
            )}
            <Box sx={{ display: "grid", gap: 1.5 }}>
                {shops.map(shop => {
                    const removed = Boolean(shop.removedAt);
                    const mapping = mappingShopId === shop.shopId;
                    const failure = mappingFailure !== null && mappingFailure.shopId === shop.shopId ? mappingFailure : null;
                    return (
                        <Box
                            key={shop.shopId}
                            data-testid={`keeta-shop-${shop.shopId}`}
                            sx={{ border: `1px solid ${KEETA_HAIRLINE}`, borderRadius: 3, p: 1.5 }}
                        >
                            <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                                <Typography sx={{ fontWeight: 700, color: KEETA_TEXT }}>
                                    {shop.name ?? t("status.shops.unnamed")}
                                </Typography>
                                <Typography variant="body2" sx={{ color: KEETA_TEXT_MUTED }}>
                                    {t("status.shops.shopId", { id: shop.shopId })}
                                </Typography>
                                {removed && <Chip size="small" color="warning" label={t("status.shops.removed")} />}
                            </Box>
                            <Typography variant="caption" sx={{ color: KEETA_TEXT_MUTED, display: "block", mb: 1 }}>
                                {t("status.shops.authorizedAt", { at: formatStamp(shop.authorizedAt) ?? t("common.none") })}
                                {removed ? ` · ${t("status.shops.removedAt", { at: formatStamp(shop.removedAt) ?? t("common.none") })}` : ""}
                            </Typography>
                            {removed ? (
                                <Typography variant="body2" data-testid={`keeta-shop-branch-text-${shop.shopId}`}>
                                    {t("status.shops.branch")}: {branchName(shop.branchId)}
                                </Typography>
                            ) : (
                                <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                                    <TextField
                                        select
                                        size="small"
                                        label={t("status.shops.branch")}
                                        value={shop.branchId !== null && branches.some(b => String(b.id) === shop.branchId) ? shop.branchId : ""}
                                        onChange={event => onMap(shop.shopId, event.target.value)}
                                        disabled={mapping}
                                        SelectProps={{ MenuProps: roundedMenuProps() }}
                                        InputLabelProps={{ shrink: true }}
                                        sx={{ minWidth: 240, ...ROUNDED_FIELD_SX }}
                                        data-testid={`keeta-shop-branch-${shop.shopId}`}
                                    >
                                        {branches.map(branch => (
                                            <MenuItem key={branch.id} value={String(branch.id)}>
                                                {branchDisplayName(branch, i18n.language)}
                                            </MenuItem>
                                        ))}
                                    </TextField>
                                    {mapping && <CircularProgress size={18} />}
                                    {shop.branchId === null && (
                                        <Typography variant="caption" sx={{ color: KEETA_TEXT_MUTED }}>
                                            {t("status.shops.notMapped")}
                                        </Typography>
                                    )}
                                </Box>
                            )}
                            {failure && (
                                <Alert severity="error" sx={{ mt: 1 }} data-testid={`keeta-shop-error-${shop.shopId}`}>
                                    {failure.message}
                                </Alert>
                            )}
                        </Box>
                    );
                })}
            </Box>
        </KeetaCard>
    );
}
